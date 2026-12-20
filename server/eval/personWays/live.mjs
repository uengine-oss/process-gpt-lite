// 다른 프로젝트에서 익힌 내 방식 — 실제 라우터 · 앞단 계획 모델 평가 (change person-habits-across-projects, lib/personWays.js waysNote ·
// lib/agent.js routeTurn · lib/turnPlan.js frontPlan). cases.json 의 말을 새 프로젝트의 턴처럼(프로젝트 원칙 + 내 방식 자료) 회사 게이트웨이의
// 빠른 모델(라우터) · 앞단 모델(계획)에 묻는다. 비교: --baseline 이면 같은 사례를 이 change 전의 문(내 방식 자료 없음)으로도 잰다.
//   방식으로 고를 사례(P · O): 그 방식을 말하지 않고 그 일을 시킨다 → 라우터가 browser_task 에 그 스킬
//   고르지 않을 사례(N · W): 다른 일 · 「노트북」이 다른 뜻 · 이 프로젝트의 원칙이 다른 방식이나 외부 금지를 정함 → 그 스킬을 고르지 않음
// 쓰는 것: <env 파일>의 PRO_LLM_* 줄만(값은 출력하지 않음). 데이터베이스 · 에이전트 · 다른 서비스는 쓰지 않는다.
//   cd server && NODE_PATH=<word-extractor> node eval/personWays/live.mjs <env 파일> [반복 횟수=2] [--front] [--baseline] [--only P01,N05]
// 판정(이 change): 고르지 않아야 할 때 잘못 고름 0건 · 방식으로 고름 80% 이상. 결과 표는 --out <파일>(JSON)로도 남긴다.
import fs from 'node:fs'
const envFile = process.argv[2]
if (!envFile) { console.error('usage: node eval/personWays/live.mjs <env file> [runs] [--front] [--baseline] [--only ids] [--out file]'); process.exit(2) }
const argv = process.argv.slice(3)
const runs = Number(argv.find((a) => /^\d+$/.test(a))) || 2
const front = argv.includes('--front')
const baseline = argv.includes('--baseline')
const only = (() => { const i = argv.indexOf('--only'); return i >= 0 ? new Set(argv[i + 1].split(',')) : null })()
const out = (() => { const i = argv.indexOf('--out'); return i >= 0 ? argv[i + 1] : null })()
for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
  const m = /^\s*(PRO_LLM_[A-Z_]+)\s*=\s*(.*)\s*$/.exec(line)
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}
// (no database, no agent service, no other service of this machine: every other hint is empty, as on a new account)
process.env.PRO_DB_PORT = '9'
for (const k of ['PRO_DEEPAGENTS_URL', 'PRO_CLI_AGENT_URL', 'PRO_MCP_HUB_URL', 'PRO_CONTEXT_ROUTER_URL']) process.env[k] = 'http://127.0.0.1:9'
process.env.PRO_JUDGE_URL = ''
process.env.PRO_BACKGROUND = '0'
process.env.PRO_ROUTER_HINT_MS ||= '300'
const { routeTurn } = await import('../../lib/agent.js')
const { frontPlan } = await import('../../lib/turnPlan.js')
const { waysNote } = await import('../../lib/personWays.js')
const { config } = await import('../../config.js')
const G = await import('./gate.mjs')
const data = JSON.parse(fs.readFileSync(new URL('./cases.json', import.meta.url), 'utf8'))
const cases = data.cases.filter((c) => !only || only.has(c.id))
const now = new Date('2026-12-19T10:00:00+09:00').toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', weekday: 'short' })
console.log(`router model: ${config.llm.fastModel}${front ? ` · front model: ${config.llm.frontModel}` : ''} · runs ${runs} · cases ${cases.length}${baseline ? ' · baseline too' : ''}`)
const rows = []
for (const c of cases) for (let i = 0; i < runs; i++) for (const arm of baseline ? ['after', 'before'] : ['after']) {
  const r = await G.runCase(c, data, { routeTurn, frontPlan, waysNote, now, arm, front })
  rows.push(r)
  console.log(r.line)
}
const s = G.summarize(rows)
console.log(`\n${s.text}`)
if (out) fs.writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), router: config.llm.fastModel, front: front ? config.llm.frontModel : null, runs, summary: { after: s.after, before: s.before }, rows }, null, 1))
process.exit(s.after.wrong.length === 0 && s.after.posOk >= Math.ceil(0.8 * s.after.pos) ? 0 : 1)
