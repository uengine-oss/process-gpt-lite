// ArtCraft 판정(lib/craftIntent.js readCraft)을 실제 모델로 잰다 — 이 말이 이 채팅의 ArtCraft 앱으로 지금 만들거나 고치라는 말인가(어느 앱),
// 다른 웹 서비스 · 사이트가 하게 하라는 말인가, 정해진 때마다 되풀이하라는 말인가, 그 밖인가. 사례(cases.json)마다 실제 판정(lib/judge.js —
// 판정 서버 없이 빠른 모델)을 부르고 고른 것 · 점수 · 걸린 시간 · 턴이 갈 곳(lib/craftIntent.js toAgent: agent | router)을 적는다.
// 사례는 기능 명세(proposal)만 보고 썼다(판정의 질문 · 보기 글에는 넣지 않음). 회사와 사람 이름은 지어낸 것이다(가나정밀 · 윤가람).
// 키는 CI_EVAL_ENV 의 .env 에서 PRO_LLM_* 만 읽고 출력하지 않는다.
//   cd server && CI_EVAL_ENV=<.env> node eval/craftIntent/measure.mjs [--n 3] [--out <file.json>] [--only C-01,W-01]
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const args = process.argv.slice(2)
const opt = (k) => (args.includes(k) ? args[args.indexOf(k) + 1] : '')
const N = Number(opt('--n')) > 0 ? Number(opt('--n')) : 1
const OUT = opt('--out')
const ONLY = opt('--only') ? new Set(opt('--only').split(',')) : null
if (process.env.CI_EVAL_ENV) {
  const env = Object.fromEntries(fs.readFileSync(process.env.CI_EVAL_ENV, 'utf8').split('\n')
    .filter((l) => /^PRO_LLM_(BASE_URL|API_KEY|MODEL|FAST_MODEL)=/.test(l))
    .map((l) => { const i = l.indexOf('='); return [l.slice(0, i), l.slice(i + 1).trim().replace(/^["']|["']$/g, '')] }))
  Object.assign(process.env, env)
}
// the LLM, not a judge server (production behind the gateway has none)
process.env.PRO_JUDGE_URL = ''
process.env.PRO_LLM_KEYS = 'off'
const { readCraft, toAgent, CRAFT_BAR } = await import('../../lib/craftIntent.js')
const { withLang } = await import('../../lib/lang.js')
const { config } = await import('../../config.js')

const cases = JSON.parse(fs.readFileSync(path.join(HERE, 'cases.json'), 'utf8')).filter((c) => !ONLY || ONLY.has(c.id))
const rows = []
for (const c of cases) {
  for (let k = 0; k < N; k++) {
    const run = () => readCraft({ text: c.text, open: c.open || null, files: (c.files || []).map((name) => ({ name })), recent: c.recent || [] })
    const r = c.lang === 'en' ? await withLang('en', run) : await run()
    const pick = r.by === 'none' ? 'none' : r.recurring ? 'schedule' : r.app || r.target
    const route = toAgent(r, { open: !!c.open }) ? 'agent' : 'router'
    const ok = c.expect.includes(pick) && r.score >= CRAFT_BAR && route === c.route
    rows.push({ id: c.id, run: k + 1, text: c.text, expect: c.expect, pick, score: Math.round(r.score * 100) / 100, route, expectRoute: c.route, ms: r.ms, error: r.error, ok })
    console.log(`${ok ? '✔' : '✖'} ${c.id}#${k + 1} expect ${c.expect.join('|')}→${c.route} · got ${pick} ${r.score.toFixed(2)}→${route}${r.error ? ` (no judgment: ${r.error})` : ''} · ${r.ms} ms`)
  }
}
const pass = rows.filter((r) => r.ok).length
const routed = rows.filter((r) => r.route === r.expectRoute).length
const ms = rows.map((r) => r.ms || 0).sort((a, b) => a - b)
const med = ms[Math.floor(ms.length / 2)]
console.log(`\nmodel ${config.llm.fastModel} · ${cases.length} cases × ${N} · ${pass}/${rows.length} as expected (pick at the bar ${CRAFT_BAR} and route) · route ${routed}/${rows.length} · median ${med} ms · max ${ms.at(-1)} ms`)
if (OUT) fs.writeFileSync(OUT, JSON.stringify({ model: config.llm.fastModel, at: new Date().toISOString(), bar: CRAFT_BAR, cases: cases.length, runs: N, pass, routed, total: rows.length, medianMs: med, maxMs: ms.at(-1), rows }, null, 1))
