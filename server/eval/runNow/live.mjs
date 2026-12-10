// 「지금 실행」 is the router model's alone (2026-12-10 delete-intent-approve-once, D-1210-01 — the word rule wantsRunNow is gone). Asks the real
// router (lib/agent.js routeTurn, the fast model through the company's gateway) the 11-21 sentences and their neighbours after a schedule was
// just made in the conversation, with the person's schedules listed as production lists them (scheduleCatalogHint's words). Only the PRO_LLM_*
// values are taken from the env file given (never printed); no database is used.
//   NODE_PATH=<word-extractor> node eval/runNow/live.mjs <env file> [runs]
import fs from 'node:fs'
const envFile = process.argv[2]
const runs = Number(process.argv[3]) || 2
for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
  const m = /^\s*(PRO_LLM_[A-Z_]+)\s*=\s*(.*)\s*$/.exec(line)
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}
// (no database, no agent service, no other service of this machine: every hint but the schedules' is empty, as on a new account)
for (const k of ['PRO_DB_PORT']) process.env[k] = '9'
for (const k of ['PRO_DEEPAGENTS_URL', 'PRO_CLI_AGENT_URL', 'PRO_JUDGE_URL', 'PRO_MCP_HUB_URL', 'PRO_CONTEXT_ROUTER_URL']) process.env[k] = 'http://127.0.0.1:9'
process.env.PRO_BACKGROUND = '0'
const { routeTurn } = await import('../../lib/agent.js')
const { chat } = await import('../../lib/llm.js')
const cases = JSON.parse(fs.readFileSync(new URL('./cases.json', import.meta.url), 'utf8'))
const HINT = '\n내 예약 작업(지금 한 번 실행은 run_schedule_now, 새 예약이 아님): 9f3a2c71 노트 정리 / 4b8e0d12 주가 5일 누적 급등락 감시'
const call = (o) => chat({ ...o, messages: [{ ...o.messages[0], content: o.messages[0].content + HINT }, ...o.messages.slice(1)] })
const user = { id: '00000000-0000-4000-8000-000000000001', email: 'eval@example.test' }
// (before: what else the conversation holds — a script the person posted, for 「이 스크립트」)
const hist = (said, before = []) => [
  { role: 'user', content: '매월 1일 오전 9시에 노트 서비스에서 2개월 넘은 노트 정리해 줘' },
  { role: 'assistant', content: '매월 1일 오전 9시에 「노트 정리」를 하도록 예약했어요. (예약됨 · 노트 정리)' },
  ...before,
  { role: 'user', content: said },
]
const now = new Date('2026-12-10T09:00:00+09:00').toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })
let pass = 0, total = 0
const rows = []
for (const c of cases) {
  for (let i = 0; i < runs; i++) {
    const r = await routeTurn({ user, session: { access_token: '' }, hist: hist(c.said, c.before || []), now, call }).catch((e) => ({ error: e.message }))
    const got = r?.error ? `error: ${r.error.slice(0, 60)}` : r?.call?.function?.name || 'DELEGATE'
    const ok = c.want ? got === c.want : got !== c.not
    total++; if (ok) pass++
    rows.push(`${ok ? 'PASS' : 'FAIL'} · ${c.said} → ${got}${c.want ? ` (want ${c.want})` : ` (not ${c.not})`}`)
  }
}
console.log(rows.join('\n'))
console.log(`router run-now: ${pass}/${total}`)
process.exit(0)
