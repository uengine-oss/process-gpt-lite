// 완료 기준 확인 — 단계를 내기 전에 내용이 완료 기준(체크포인트)을 채우는지 모델이 본다 (change start-fills-first-step, design.md D4).
// PO 12-27: 완료 기준을 사람이 하나하나 체크하지 않는다. 채운 것은 표시되고, 모자란 것은 까닭과 함께 보인다 — 고치거나, 까닭을 보고 그대로 낸다.
//   - 보는 모델은 에이전트 단계의 결과를 보는 것과 같다(ontology/run.js checkCheckpoints — {met, unmet, notes}). 낱말 규칙은 없다.
//   - 모델이 답하지 못하면 failed: 화면은 전처럼 사람이 모두 체크하게 한다. 서버는 어느 쪽도 막지 않는다(전과 같다 — 화면이 묻는다).
//   - 확인한 것은 서버의 말이므로 도장(seal)을 찍어 화면에 준다. 낼 때 돌아온 것만, 같은 자리 · 같은 내용일 때만 결과에 남는다: 고쳐 쓴 글에 앞 글의
//     확인이 붙거나, 화면이 지어낸 확인이 남지 않는다. 서버가 여러 대여도 표가 필요 없다.
import crypto from 'node:crypto'
import { config } from '../config.js'
import { listOf } from './ontology/checkpoints.js'

export const CHECK_MS = 25_000
const TTL_S = 24 * 3600
const key = () => {
  if (!config.serviceKey) throw new Error('no secret to seal the check with')
  return crypto.createHmac('sha256', String(config.serviceKey)).update('pgpt-lite/step-check/v1').digest()
}
const mac = (body) => crypto.createHmac('sha256', key()).update(`sc1.${body}`).digest('base64url')
const hash = (x) => crypto.createHash('sha256').update(JSON.stringify(x)).digest('base64url').slice(0, 22)

const blank = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)
const isFile = (v) => v && typeof v === 'object' && !Array.isArray(v) && typeof v.url === 'string'
const word = (v) => (Array.isArray(v) ? v.map(word).filter(Boolean).join(', ') : v && typeof v === 'object' ? String(v.name ?? v.label ?? '') : typeof v === 'boolean' ? (v ? '예' : '아니요') : String(v ?? '')).trim()
// (what is kept beside the values — the press, the ticks, an earlier check — is not what was written)
const BESIDE = new Set(['a2ui', 'checkpointsChecked', 'checkpointCheck', 'doneCheck', 'checkpoints', 'documentVersions'])
// what a step is handed in with, as words: each field by its name, once; the files by name, and where they are (an edited document is a new copy at
// a new address — the seal of the one before does not fit it). fields: [{key, name|text}]
export function saidOf(values = {}, fields = []) {
  const names = new Map(fields.map((f) => [f.key, f.name || f.text || f.key]))
  const whole = String(values.result ?? '').trim()
  const lines = [], files = []
  for (const [k, v] of Object.entries(values || {})) {
    if (BESIDE.has(k) || k === 'result' || blank(v)) continue
    for (const x of Array.isArray(v) ? v : [v]) if (isFile(x)) files.push({ name: String(x.name || 'file'), size: x.size, url: x.url })
    if (isFile(v) || (Array.isArray(v) && v.every(isFile))) continue
    const line = `${names.get(k) || k}: ${word(v)}`
    // (「result」 of a step with items of its own already says each — index.js handIn)
    if (word(v) && !whole.includes(line)) lines.push(line)
  }
  return { text: [whole, ...lines].filter(Boolean).join('\n'), files }
}

// → {met, unmet, notes, failed?, seal?} | null (the step has no completion criteria). at: where it is handed in ('todo:<id>' · 'start:<process>|<step>')
// read: the values' file was looked at as this person's or the step's own (stepUi withFile) — its words are read too; else only its name
export async function checkOf({ at, checkpoints, values, fields = [], judge = null, read: open = false, timeoutMs = CHECK_MS }) {
  const items = listOf(checkpoints)
  if (!items.length) return null
  const { text, files } = saidOf(values, fields)
  const read = judge || (await import('./ontology/run.js')).checkCheckpoints
  const file = open ? Object.values(values || {}).flat().find((v) => isFile(v)) || null : null
  // (the limit holds for the whole look — reading the file too)
  let timer
  const late = new Promise((ok) => { timer = setTimeout(ok, timeoutMs + 500, { failed: true }) })
  const r = await Promise.race([read(items, { result: text, ...(file ? { document: file } : {}) }, { files: files.length ? files : null, timeoutMs }), late]).finally(() => clearTimeout(timer))
  if (r?.failed) return { met: [], unmet: items, notes: {}, failed: true }
  const out = { met: r.met, unmet: r.unmet, notes: r.notes }
  return { ...out, seal: seal(at, { text, files }, out) }
}
function seal(at, said, check) {
  const body = Buffer.from(JSON.stringify({ t: String(config.tenantId || ''), at, h: hash(said), c: check, exp: Math.floor(Date.now() / 1000) + TTL_S })).toString('base64url')
  return `sc1.${body}.${mac(body)}`
}
// the check a hand-in brings back → {met, unmet, notes} | null (none · altered · of another step · of other words than the ones handed in)
export function opened(token, { at, values, fields = [] }) {
  const m = /^sc1\.([A-Za-z0-9_-]{10,200000})\.([A-Za-z0-9_-]{43})$/.exec(String(token || ''))
  if (!m) return null
  try {
    if (!crypto.timingSafeEqual(Buffer.from(mac(m[1])), Buffer.from(m[2]))) return null
    const b = JSON.parse(Buffer.from(m[1], 'base64url').toString())
    return b.t === String(config.tenantId || '') && b.at === at && b.exp > Date.now() / 1000 && b.h === hash(saidOf(values, fields)) ? b.c : null
  } catch { return null }
}
// the values with what was checked beside them: the check · what stands ticked (what it met, and what the person ticked)
export function withCheck(values, check, checkpoints = []) {
  if (!check) return values
  const all = listOf(checkpoints), mine = Array.isArray(values.checkpointsChecked) ? values.checkpointsChecked : []
  return { ...values, checkpointCheck: check, checkpointsChecked: all.filter((c) => check.met.includes(c) || mine.includes(c)) }
}
