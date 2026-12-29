// 회사 자료 화면이 함께 쓰는 것: 부르기 · 종류의 이름 · 값 적기. 서버 routes/sor.js
import { ref, reactive } from 'vue'
import { api, auth, refreshToken } from '../../api.js'
import { BASE } from '../../base.js'
import { call } from '../board/boardApi.js'
export { call }

export const KIND = { text: '글', longtext: '긴 글', email: '메일', phone: '전화', number: '숫자', money: '금액', date: '날짜', datetime: '날짜와 시각', choice: '고르기', checkbox: '예 · 아니오', person: '사람', ref: '다른 테이블의 행', file: '파일', other: '그 밖' }
export const SEE = { team: '팀 전체', case: '그 건에 함께한 사람', roles: '정한 역할', managers: '관리하는 사람만' }
export const q = (o) => { const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false)).toString(); return s ? `?${s}` : '' }
const digits = (v) => { const [i, d] = String(v).split('.'); return i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d && !/^0+$/.test(d) ? `.${d.replace(/0+$/, '')}` : '') }
export const numText = (v) => (v === null || v === undefined || v === '' ? '' : digits(v))
export const when = (t) => (t ? new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '')
// a value as a cell shows it. refs: {열: {names}} · people: {id: {name}}
export function shown(c, v, refs = {}) {
  if (v === '' || v === null || v === undefined) return ''
  if (c.kind === 'ref' || c.ref) return refs[c.id]?.names?.[v] || '(볼 수 없는 자료)'
  switch (c.kind) {
    case 'number': return numText(v) + (c.unit ? ` ${c.unit}` : '')
    case 'money': return numText(v) + (c.unit ? ` ${c.unit}` : '')
    case 'checkbox': return v ? '예' : '아니오'
    case 'choice': return c.choices?.find((x) => x.value === v)?.label ?? String(v)
    case 'datetime': return new Date(v).toLocaleString('ko-KR', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
    case 'person': return folk.value[v]?.name || '(이름을 모르는 사람)'
    case 'file': return v.name || ''
    default: return String(v)
  }
}
// what a cell shows is somebody's data, not the app's words
export const ours = (c, v, refs = {}) => !(c.kind === 'checkbox' || (c.kind === 'ref' && !refs[c.id]?.names?.[v]) || (c.kind === 'person' && !folk.value[v]))
export const folk = ref({})
let asked = null
export const needFolk = () => (asked ||= api('/people').then((r) => { folk.value = r || {} }).catch(() => { asked = null }))
// a file's address comes from a step's answer: only a web address or one of ours is opened
export const fileUrl = (v) => (/^(https?:\/\/|\/(?!\/))/i.test(v?.url || '') ? v.url : '')
export const linkTo = (t, row = null) => ({ path: `/data/${encodeURIComponent(t.id)}${row ? `/${encodeURIComponent(row)}` : ''}`, query: t.outside && t.connection ? { c: t.connection } : {} })

// ---------- asking (server POST /data/ask · /data/stats/run · /data/questions/:id/read): the answer comes as lines of JSON — {phase} … {answer} | {error} ----------
// phase: plan · wait · count, and while the originals are read line {ahead, id} · read {done, total, id}
export async function lines(path, body, { signal, onPhase = () => {} } = {}) {
  const go = () => fetch(`${BASE}/api${path}`, { method: 'POST', signal, body: JSON.stringify(body || {}), headers: { 'Content-Type': 'application/json', Accept: 'application/x-ndjson', Authorization: `Bearer ${auth.get()?.session?.access_token || ''}` } })
  let r = await go()
  if (r.status === 401 && await refreshToken()) r = await go()
  if (!r.ok) { const j = await r.json().catch(() => null); throw Object.assign(new Error(j?.error || LOST), { status: r.status }) }
  const reader = r.body.getReader(), dec = new TextDecoder()
  let buf = '', out = null
  const take = (l) => { if (!l.trim()) return; const x = JSON.parse(l); if (x.error) throw Object.assign(new Error(x.error), { code: x.code }); if (x.phase) onPhase(x); if (x.answer) out = x.answer }
  for (;;) {
    const { done, value } = await reader.read()
    buf += done ? dec.decode() : dec.decode(value, { stream: true })
    const ls = buf.split('\n'); buf = ls.pop()
    ls.forEach(take)
    if (done) break
  }
  take(buf)
  if (!out) throw new Error(LOST)
  return out
}
const LOST = '답을 받지 못했어요. 잠시 뒤 다시 해 주세요.', ASK = '/data/ask', RUN = '/data/stats/run'
export const stopReading = (id) => call(`/data/questions/${encodeURIComponent(id)}/stop`, { method: 'POST' })
// what is being waited for, in words
export const waitText = (phase, at) => (phase === 'wait' ? '차례를 기다리고 있어요' : phase === 'line' ? `앞의 물음을 읽고 있어요 · 앞에 ${at?.ahead || 0}개` : phase === 'read' ? (at?.total ? `원본을 읽고 있어요 · ${at.total}건 가운데 ${at.done}건 읽었어요` : '원본을 읽고 있어요') : phase === 'count' ? '세는 중…' : '찾는 중…')
// one question or saved statistic on the screen: what it is waiting for, then its answer. A new go() gives up the one before it; while it
// waits, or when it fails, no number is there — neither 0 nor the last one
export function counting(answer = null) {
  let ctl = null, last = null
  const s = reactive({ phase: '', at: null, answer, err: '', left: false, asked: false, held: false, halting: false,
    ask: (body) => go(ASK, body), run: (body) => go(RUN, body),
    // the originals once more by the same plan · counting again goes by the plan: the sentence is not read by the model again
    again: () => { const a = s.answer; return a?.id && ['stopped', 'failed', 'reading'].includes(a.kind) ? go(`/data/questions/${encodeURIComponent(a.id)}/read`, {}, a) : a?.plan ? go(RUN, { plan: a.plan, connection: a.connection ?? null, question: a.id ?? null }) : last && go(...last) },
    // (held: in line behind the other cards of this screen — again() starts it)
    hold: (body) => { last = [RUN, body]; Object.assign(s, { phase: 'wait', held: true }) },
    // (a reading stopped by a person ends with 「멈췄어요」, which the server says; anything else is simply left)
    halt: () => { if (!['line', 'read'].includes(s.phase) || !s.at?.id) return s.stop(); if (s.halting) return null; s.halting = true; return stopReading(s.at.id).catch(() => s.stop()) },
    stop: () => { if (!s.phase) return; ctl?.abort(); ctl = null; Object.assign(s, { phase: '', held: false, left: true, halting: false }) } })
  async function go(path, body, was = null) {
    ctl?.abort(); last = [path, body, was]
    const mine = ctl = new AbortController()
    Object.assign(s, { phase: path === RUN ? 'count' : 'plan', at: null, answer: null, err: '', left: false, held: false, asked: path !== RUN, halting: false })
    let a = null
    try { a = await lines(path, body, { signal: mine.signal, onPhase: (p) => { if (ctl === mine) { s.phase = p.phase; s.at = p } } }) } catch (e) { if (ctl === mine) s.err = e.name === 'TypeError' || e.name === 'SyntaxError' ? LOST : e.message }
    if (ctl !== mine) return null
    // (read once more: where it was asked is as it was)
    if (a && was) a = { ...['said', 'scope', 'where', 'name', 'more'].reduce((o, k) => (was[k] === undefined ? o : { ...o, [k]: was[k] }), {}), ...a }
    ctl = null; s.phase = ''; s.halting = false; s.answer = a
    return a
  }
  return s
}
