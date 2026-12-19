// 말로 정한 알림 등급 (change notification-urgency-levels — 2026-12-19 피드백 「말로 주기적임무등을 줄때 (예약) 그 상황에 대한 알람을 긴급
// 등으로 말로 설정하면 그렇게 설정되어야한다」). The real router (lib/agent.js routeTurn, the fast model through the company's gateway) reads
// each sentence of cases.json: a new routine or a skill's mission with the level said → schedule_task with that `alarm` (kept as said —
// lib/alarms.js afterSchedule, the judge not asked); nothing said → no `alarm` (the judge reads the words, as before); an existing routine's
// level said later → set_schedule_alarm with that `level`; other words → not set_schedule_alarm. The person's schedules and skills are
// listed as production lists them (scheduleCatalogHint · skillHint's words). Only the PRO_LLM_* values are taken from the env file given
// (never printed); no database is used. --judge: for a new routine the router gave no level, the judge (lib/alarms.js decideAlarm, the same
// fast model) is asked too and its level shown — what the routine would end with.
//   cd server && NODE_PATH=<word-extractor 가 있는 node_modules> node eval/alarmSpoken/live.mjs <env file> [runs] [--judge]
// Writes openspec/specs/strong-alarm/e2e/results/alarm-spoken-eval.json.
import fs from 'node:fs'
const envFile = process.argv[2]
const runs = Number(process.argv[3]) || 2
const withJudge = process.argv.includes('--judge')
for (const line of fs.readFileSync(envFile, 'utf8').split('\n')) {
  const m = /^\s*(PRO_LLM_[A-Z_]+)\s*=\s*(.*)\s*$/.exec(line)
  if (m) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '')
}
// (no database, no agent service, no other service of this machine)
process.env.PRO_DB_PORT = '9'
for (const k of ['PRO_DEEPAGENTS_URL', 'PRO_CLI_AGENT_URL', 'PRO_JUDGE_URL', 'PRO_MCP_HUB_URL', 'PRO_CONTEXT_ROUTER_URL']) process.env[k] = 'http://127.0.0.1:9'
process.env.PRO_JUDGE_URL = ''
process.env.PRO_BACKGROUND = '0'
process.env.PRO_ROUTER_HINT_MS ||= '300'
const { routeTurn } = await import('../../lib/agent.js')
const { chat } = await import('../../lib/llm.js')
const { withLang } = await import('../../lib/lang.js')
const { decideAlarm, saidLevel } = await import('../../lib/alarms.js')
const cases = JSON.parse(fs.readFileSync(new URL('./cases.json', import.meta.url), 'utf8'))
const HINT = {
  ko: '\n내 예약 작업(지금 한 번 실행은 run_schedule_now, 알림 등급 바꾸기는 set_schedule_alarm — 새 예약이 아님): 9f3a2c71 노트 정리 / 4b8e0d12 쇼핑몰 서버 점검',
  en: '\nMy scheduled tasks (run one now with run_schedule_now, change how one tells me with set_schedule_alarm — not a new schedule): 9f3a2c71 Note cleanup / 4b8e0d12 Shop server check',
}
const SKILLS = { ko: '\n사용 가능한 스킬(주기 작업에 쓸 수 있음): youtube-digest — 유튜브 채널의 새 영상을 찾아 요약한다', en: '\nAvailable skills (usable for recurring tasks): youtube-digest — finds a YouTube channel\'s new videos and summarises them' }
const user = { id: '00000000-0000-4000-8000-000000000002', email: 'eval@example.test' }
const now = new Date('2026-12-19T09:00:00+09:00').toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })

let pass = 0, total = 0
const rows = []
for (const c of cases) {
  const lang = c.lang === 'en' ? 'en' : 'ko'
  const call = (o) => chat({ ...o, messages: [{ ...o.messages[0], content: o.messages[0].content + HINT[lang] + SKILLS[lang] }, ...o.messages.slice(1)] })
  for (let i = 0; i < runs; i++) {
    const r = await withLang(lang, () => routeTurn({ user, session: { access_token: '' }, hist: [...(c.before || []), { role: 'user', content: c.said }], now, call }))
      .catch((e) => ({ error: e.message }))
    const got = r?.error ? `error: ${r.error.slice(0, 60)}` : r?.call?.function?.name || 'DELEGATE'
    const a = r?.args || {}
    let ok, detail = ''
    if (c.not) { ok = got !== c.not }
    else if (c.want === 'schedule_task') {
      const said = a.alarm ?? null
      ok = got === 'schedule_task' && said === c.alarm && (!c.skill || a.skill === c.skill)
      detail = ` alarm=${said ?? '-'}${c.skill ? ` skill=${a.skill ?? '-'}` : ''}`
      if (withJudge && got === 'schedule_task' && !said) {
        const d = await withLang(lang, () => decideAlarm({ text: c.said, name: a.name, prompt: a.prompt, lang }))
        detail += ` · judge=${d.level}(${d.p?.toFixed?.(2) ?? d.p})`
      }
      detail += ` → kept ${saidLevel(said) || (c.alarm === null ? 'judge' : 'normal')}`
    } else {
      ok = got === c.want && a.level === c.level
      detail = ` level=${a.level ?? '-'} schedule=${a.schedule ?? '-'}`
    }
    total++; if (ok) pass++
    rows.push({ ok, said: c.said, got, args: a, want: c.want || `not ${c.not}`, alarm: c.alarm, level: c.level, line: `${ok ? 'PASS' : 'FAIL'} · ${c.said} → ${got}${detail} (want ${c.want || `not ${c.not}`}${c.alarm !== undefined ? ` alarm=${c.alarm ?? '-'}` : ''}${c.level ? ` level=${c.level}` : ''})` })
  }
}
console.log(rows.map((r) => r.line).join('\n'))
console.log(`alarm spoken: ${pass}/${total}`)
const out = new URL('../../../openspec/specs/strong-alarm/e2e/results/alarm-spoken-eval.json', import.meta.url)
fs.writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), model: process.env.PRO_LLM_FAST_MODEL || null, runs, pass, total, rows: rows.map(({ line, ...r }) => r) }, null, 1))
process.exit(0)
