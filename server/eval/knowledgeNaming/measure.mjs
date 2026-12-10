// 「폴더」를 「지식」으로(change folders-to-knowledge · 스펙 knowledge-naming)의 판정을 실제 모델로 잰다.
//   KNW-E-01 지식 고치기 판정(lib/folders/threadFolders.js readFolderEdit — 스킬 folder-edit-request): 같은 말을 「지식」 · 「폴더」 두 꼴로 —
//            두 꼴의 판정이 같은지, 기대(edit · other)와 맞는지
//   KNW-E-03 이름으로 가리킨 지식 → 고치기 판정까지 이어 본 턴이 가는 곳(지식의 변경안 작업 · 채팅)
//   KNW-E-02 이름으로 가리킨 지식(lib/folders/work.js namedFolder)과 패널 앱 둘 지식(lib/panelApps/service.js chooseTarget): 고른 것 · 확신 ·
//            걸린 시간, 기대와 맞는지
// 사례(cases.json)는 스펙만 보고 썼다(판정 질문 · 보기 글에는 넣지 않음). 회사 · 사람 · 고객 이름은 지어낸 것이다.
// 키는 KN_EVAL_ENV 의 .env 에서 PRO_LLM_* 만 읽고 출력하지 않는다. 판정 서버(context-router)는 쓰지 않는다(운영처럼 빠른 모델).
//   cd server && KN_EVAL_ENV=<.env> node eval/knowledgeNaming/measure.mjs [--n 1] [--out <file.json>] [--only E,N,P]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : '')
const N = Number(opt('--n')) > 0 ? Number(opt('--n')) : 1
const OUT = opt('--out')
const ONLY = new Set((opt('--only') || 'E,N,P').split(','))
if (process.env.KN_EVAL_ENV) {
  const env = Object.fromEntries(fs.readFileSync(process.env.KN_EVAL_ENV, 'utf8').split('\n')
    .filter((l) => /^PRO_LLM_(BASE_URL|API_KEY|MODEL|FAST_MODEL)=/.test(l))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')] }))
  Object.assign(process.env, env)
}
process.env.PRO_JUDGE_URL = ''
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_CONTEXT_ROUTER_URL = ''
const { readFolderEdit } = await import('../../lib/folders/threadFolders.js')
const { namedFolder } = await import('../../lib/folders/work.js')
const { chooseTarget } = await import('../../lib/panelApps/service.js')
const { withLang } = await import('../../lib/lang.js')
const { config } = await import('../../config.js')

const C = JSON.parse(fs.readFileSync(path.join(HERE, 'cases.json'), 'utf8'))
const inLang = (c, fn) => (c.lang === 'en' ? withLang('en', fn) : fn())
const rows = []
const ms = { E: [], N: [], P: [] }

if (ONLY.has('E')) for (const c of C.edit) for (let k = 0; k < N; k++) {
  const got = []
  for (const text of c.texts) {
    const t0 = Date.now()
    const r = await inLang(c, () => readFolderEdit({ folder: { name: c.folder }, text })).catch((e) => ({ error: e.message }))
    const t = Date.now() - t0
    ms.E.push(t)
    got.push({ text, pick: r == null ? 'no judgment' : r.error ? `error: ${r.error}` : r.edit ? 'edit' : 'other', p: r?.p ?? null, by: r?.by ?? null, ms: t })
  }
  const same = got[0].pick === got[1].pick
  const ok = same && got.every((g) => g.pick === c.expect)
  rows.push({ set: 'KNW-E-01', id: c.id, run: k + 1, expect: c.expect, got, same, ok })
  console.log(`${ok ? '✔' : '✖'} ${c.id}#${k + 1} expect ${c.expect} · 지식 → ${got[0].pick} (${got[0].p}, ${got[0].ms} ms) · 폴더 → ${got[1].pick} (${got[1].p}, ${got[1].ms} ms)${same ? '' : ' · 두 꼴이 다름'}`)
}
if (ONLY.has('N')) for (const c of C.named) for (let k = 0; k < N; k++) {
  const t0 = Date.now()
  let seen = null, tried = false, error = null
  const { judge } = await import('../../lib/judge.js')
  const spy = async (a) => { tried = true; try { const d = await judge(a); seen = d; return d } catch (e) { error = e.message; throw e } }
  const f = await inLang(c, () => namedFolder(c.text, C.knowledge, { judges: { judge: spy } })).catch(() => null)
  const t = Date.now() - t0
  if (seen) ms.N.push(t)
  const pick = f?.slug || 'none'
  const top = seen ? Object.entries(seen.probabilities).sort((x, y) => y[1] - x[1])[0] : null
  // (a failed judgment is not a right answer, even where 「none」 was expected)
  const ok = pick === c.expect && !error
  // the whole path as a chat turn takes it (KNW-E-03): a knowledge named → the edit judgment (folder-edit-request) on it → its change
  // work, else the chat — every case here is an edit request of the named knowledge or a remark about something else
  let final = 'chat'
  if (f) { const r = await inLang(c, () => readFolderEdit({ folder: { name: f.name }, text: c.text })).catch(() => null); final = !r || r.edit ? `edit:${f.slug}` : 'chat' }
  const expectFinal = c.expect === 'none' ? 'chat' : `edit:${c.expect}`
  rows.push({ set: 'KNW-E-02 named', id: c.id, run: k + 1, text: c.text, expect: c.expect, pick, asked: tried, error, top, ms: t, ok, final, expectFinal, finalOk: final === expectFinal })
  console.log(`${ok ? '✔' : '✖'} ${c.id}#${k + 1} expect ${c.expect} · got ${pick}${seen ? ` (${top?.[0]} ${Number(top?.[1] || 0).toFixed(2)}, ${t} ms)` : error ? ` (no judgment: ${error})` : ' (not asked — no name shared)'} · 턴이 가는 곳 ${final}${final === expectFinal ? '' : ` ✖(기대 ${expectFinal})`}`)
}
if (ONLY.has('P')) for (const c of C.panel) for (let k = 0; k < N; k++) {
  const t0 = Date.now()
  let seen = null, tried = false, error = null
  const { judge } = await import('../../lib/judge.js')
  const spy = async (a) => { tried = true; try { const d = await judge(a); seen = d; return d } catch (e) { error = e.message; throw e } }
  const f = await inLang(c, () => chooseTarget(C.panelKnowledge, { text: c.text, title: c.title, judges: { judge: spy } })).catch(() => null)
  const t = Date.now() - t0
  if (seen) ms.P.push(t)
  const pick = f?.slug || 'new'
  const top = seen ? Object.entries(seen.probabilities).sort((x, y) => y[1] - x[1])[0] : null
  const ok = pick === c.expect && !error
  rows.push({ set: 'KNW-E-02 panel', id: c.id, run: k + 1, text: c.text, expect: c.expect, pick, asked: tried, error, top, ms: t, ok })
  console.log(`${ok ? '✔' : '✖'} ${c.id}#${k + 1} expect ${c.expect} · got ${pick}${seen ? ` (${top?.[0]} ${Number(top?.[1] || 0).toFixed(2)}, ${t} ms)` : error ? ` (no judgment: ${error})` : ' (not asked — no name shared)'}`)
}

const pct = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(s.length * p))] : null }
const sum = (set) => { const r = rows.filter((x) => x.set.startsWith(set)); return { n: r.length, ok: r.filter((x) => x.ok).length } }
const summary = {
  model: config.llm.fastModel, at: new Date().toISOString(), runs: N,
  'KNW-E-01': { ...sum('KNW-E-01'), sameBothForms: rows.filter((x) => x.set === 'KNW-E-01' && x.same).length, p50: pct(ms.E, 0.5), p95: pct(ms.E, 0.95) },
  'KNW-E-02 named': { ...sum('KNW-E-02 named'), p50: pct(ms.N, 0.5), p95: pct(ms.N, 0.95) },
  'KNW-E-03 turn path': { n: rows.filter((x) => x.set === 'KNW-E-02 named').length, ok: rows.filter((x) => x.set === 'KNW-E-02 named' && x.finalOk).length },
  'KNW-E-02 panel': { ...sum('KNW-E-02 panel'), p50: pct(ms.P, 0.5), p95: pct(ms.P, 0.95) },
}
console.log(JSON.stringify(summary, null, 1))
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ summary, rows }, null, 1))
