// 말로 정한 알림 등급 (change notification-urgency-levels — 2026-12-19 피드백 「말로 주기적임무등을 줄때 (예약) 그 상황에 대한 알람을 긴급
// 등으로 말로 설정하면 그렇게 설정되어야한다」). The real router (lib/agent.js routeTurn, the fast model through the company's gateway) reads
// each sentence of cases.json: a new routine or a skill's mission with the level said → schedule_task with that `alarm` (kept as said —
// lib/alarms.js afterSchedule, the judge not asked); nothing said → no `alarm` (the judge reads the words, as before); an existing routine's
// level said later → set_schedule_alarm with that `level`; other words → not set_schedule_alarm. The person's schedules and skills are
// listed as production lists them (scheduleCatalogHint · skillHint's words). Only the PRO_LLM_* values are taken from the env file given
// (never printed); no database is used. --judge: for a new routine the router gave no level, the judge (lib/alarms.js decideAlarm, the same
// fast model) is asked too and its level shown — what the routine would end with.
// --baseline: the same sentences through origin/main's router request — this change's router additions taken out of what is sent (the
// `alarm` argument of schedule_task, the set_schedule_alarm tool, the schedule line's words for it; everything else the router sends is
// main's), to tell what the router did before this change. Scored by the tool picked only (main has no level to read): a case that wants
// set_schedule_alarm is 「n/a」 there.
// As production (lib/agent.js settleAlarmTool): a set_schedule_alarm changes a listed task only when it names it exactly AND the reading
// beside (lib/alarms.js confirmChange — the same fast model) says the words change that task; otherwise the words are read again with
// schedule_task alone — a new task then counts as schedule_task (「reasked」 in the row) — and failing that, the conversation's own task
// (a case with `before`: the task it made), confirmed the same way; anything else changes nothing (「unsure」 · 「none」).
// A WRONG CHANGE — an existing task changed where the case wants anything but that change of that task (want ≠ set_schedule_alarm, or
// another task than `task`) — is counted apart and fails the run: it must be 0.
// A row's got is the tool, DELEGATE (the router answered with no tool), or FALLBACK (the router gave no answer in time and the turn went to
// the agent — lib/agent.js routeTurn null).
//   cd server && NODE_PATH=<word-extractor 가 있는 node_modules> node eval/alarmSpoken/live.mjs <env file> [runs] [--judge] [--baseline]
// Writes openspec/specs/strong-alarm/e2e/results/alarm-spoken-eval.json (--baseline: alarm-spoken-eval-baseline.json).
import fs from 'node:fs'
const envFile = process.argv[2]
const runs = Number(process.argv[3]) || 2
const withJudge = process.argv.includes('--judge')
const baseline = process.argv.includes('--baseline')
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
const { routeTurn, settleAlarmTool, REASK } = await import('../../lib/agent.js')
const { chat } = await import('../../lib/llm.js')
const { withLang } = await import('../../lib/lang.js')
const { decideAlarm, saidLevel, confirmChange } = await import('../../lib/alarms.js')
const { oddsOf } = await import('../../lib/decide.js')
// (--baseline: the odds reading the router asks when it is slow — lib/agent.js toolWanted — with origin/main's words for 「a tool」 too)
const MAIN_TOOL_LABEL = (label) => String(label)
  .replace('예약(정해진 때 · 되풀이해 할 일, 그 결과를 어떻게 받을지 — 알림 없이 목록에만 두기까지 — 함께 말해도)', '예약')
  .replace(' (work to do at a time or repeatedly, even with how to be told about it — or no alert at all)', '')
const mainJudge = (state, question, options, o) => oddsOf(state, question, options.map((x) => (x.key === 'tool' ? { ...x, label: MAIN_TOOL_LABEL(x.label) } : x)), o)
const cases = JSON.parse(fs.readFileSync(new URL('./cases.json', import.meta.url), 'utf8'))
const HINT = baseline ? {
  // (origin/main's scheduleCatalogHint words)
  ko: '\n내 예약 작업(지금 한 번 실행은 run_schedule_now, 새 예약이 아님): 9f3a2c71 노트 정리 / 4b8e0d12 쇼핑몰 서버 점검',
  en: '\nMy scheduled tasks (run one now with run_schedule_now, not a new schedule): 9f3a2c71 Note cleanup / 4b8e0d12 Shop server check',
} : {
  ko: '\n내 예약 작업(지금 한 번 실행은 run_schedule_now, 알림 등급 바꾸기는 set_schedule_alarm — 새 예약이 아님): 9f3a2c71 노트 정리 / 4b8e0d12 쇼핑몰 서버 점검',
  en: '\nMy scheduled tasks (run one now with run_schedule_now, change how one tells me with set_schedule_alarm — not a new schedule): 9f3a2c71 Note cleanup / 4b8e0d12 Shop server check',
}
// (--baseline: origin/main's tools — no set_schedule_alarm, no alarm argument; the tool descriptions this change sharpened are main's too)
const MAIN_DESC = {
  schedule_task: 'User wants something NEW done repeatedly or at a time (매일, 매주, 30분마다, 장중에, 내일 아침…). NOT for running a task that is already scheduled (listed in the system message) right now — that is run_schedule_now.',
}
const mainTools = (tools) => (tools || []).filter((t) => t.function?.name !== 'set_schedule_alarm').map((t) => {
  if (t.function?.name !== 'schedule_task') return t
  const { alarm, ...props } = t.function.parameters.properties
  return { ...t, function: { ...t.function, description: MAIN_DESC.schedule_task, parameters: { ...t.function.parameters, properties: props } } }
})
const SKILLS = { ko: '\n사용 가능한 스킬(주기 작업에 쓸 수 있음): youtube-digest — 유튜브 채널의 새 영상을 찾아 요약한다', en: '\nAvailable skills (usable for recurring tasks): youtube-digest — finds a YouTube channel\'s new videos and summarises them' }
// (the tasks the schedule line lists, as production's list holds them)
const TASKS = {
  // (노트 정리 was made 아주 긴급 some time ago — 「다시 보통으로」 is about it; the server check was just made, at its default)
  ko: [{ id: '9f3a2c71-0000-4000-8000-000000000001', name: '노트 정리', prompt: '노트 서비스에서 2개월 넘은 노트 정리', state: { alarm: 'strong' } }, { id: '4b8e0d12-0000-4000-8000-000000000002', name: '쇼핑몰 서버 점검', prompt: '매일 아침 9시에 쇼핑몰 서버 상태 점검', state: {} }],
  en: [{ id: '9f3a2c71-0000-4000-8000-000000000001', name: 'Note cleanup', prompt: 'clean up notes older than two months', state: { alarm: 'strong' } }, { id: '4b8e0d12-0000-4000-8000-000000000002', name: 'Shop server check', prompt: 'check the shop server every morning at 9', state: {} }],
}
const user = { id: '00000000-0000-4000-8000-000000000002', email: 'eval@example.test' }
const now = new Date('2026-12-19T09:00:00+09:00').toLocaleString('ko-KR', { timeZone: 'Asia/Seoul' })

let pass = 0, total = 0
const rows = []
for (const c of cases) {
  const lang = c.lang === 'en' ? 'en' : 'ko'
  const call = (o) => chat({ ...o, ...(baseline && o.tools ? { tools: mainTools(o.tools) } : {}), messages: [{ ...o.messages[0], content: o.messages[0].content + HINT[lang] + SKILLS[lang] }, ...o.messages.slice(1)] })
  for (let i = 0; i < runs; i++) {
    const hist = [...(c.before || []), { role: 'user', content: c.said }]
    let r = await withLang(lang, () => routeTurn({ user, session: { access_token: '' }, hist, now, call, ...(baseline ? { judge: mainJudge } : {}) }))
      .catch((e) => ({ error: e.message }))
    const own = c.before ? TASKS[lang][1] : null // (the task the case's conversation made — production reads it from the 「예약됨」 chip)
    if (!baseline && r?.call?.function?.name === 'set_schedule_alarm') {
      r = await withLang(lang, () => settleAlarmTool(r, { list: TASKS[lang],
        reask: () => routeTurn({ user, session: { access_token: '' }, hist, now, call, ...REASK }),
        confirm: (task, o) => confirmChange({ text: c.said, task, level: o?.level, recent: !!o?.recent || task.id === own?.id, lang }).then((x) => x.change),
        recent: async () => own }))
    }
    const got = r?.error ? `error: ${r.error.slice(0, 60)}` : r === null ? 'FALLBACK' : r?.call?.function?.name || 'DELEGATE'
    const a = r?.args || {}
    const changed = got === 'set_schedule_alarm' && r?.target ? TASKS[lang].find((t) => t.id === r.target)?.name : null
    const wrong = !baseline && !!changed && (c.want !== 'set_schedule_alarm' || changed !== (c.task || changed))
    let ok, detail = ''
    if (c.not) { ok = got !== c.not }
    else if (baseline && c.want === 'set_schedule_alarm') { ok = null; detail = ' (n/a — main has no such tool)' }
    else if (baseline) { ok = got === c.want; detail = c.skill ? ` skill=${a.skill ?? '-'}` : '' }
    else if (c.want === 'schedule_task') {
      const said = a.alarm ?? null
      ok = got === 'schedule_task' && said === c.alarm && (!c.skill || a.skill === c.skill)
      detail = ` alarm=${said ?? '-'}${c.skill ? ` skill=${a.skill ?? '-'}` : ''}${r?.reasked ? ' (reasked)' : ''}`
      if (withJudge && got === 'schedule_task' && !said) {
        const d = await withLang(lang, () => decideAlarm({ text: c.said, name: a.name, prompt: a.prompt, lang }))
        detail += ` · judge=${d.level}(${d.p?.toFixed?.(2) ?? d.p})`
      }
      detail += ` → kept ${saidLevel(said) || (c.alarm === null ? 'judge' : 'normal')}`
    } else {
      ok = got === c.want && a.level === c.level && !!changed && (!c.task || changed === c.task)
      detail = ` level=${a.level ?? '-'} schedule=${a.schedule ?? '-'}${got === 'set_schedule_alarm' ? ` target=${changed || (r?.unsure ? 'unsure' : 'none')}` : ''}${r?.reasked ? ' (reasked)' : ''}`
    }
    if (wrong) { ok = false; detail += ` · WRONG CHANGE of 「${changed}」` }
    if (ok !== null) { total++; if (ok) pass++ }
    rows.push({ ok, said: c.said, got, args: a, reasked: !!r?.reasked, target: r?.target, changed, wrong, want: c.want || `not ${c.not}`, alarm: c.alarm, level: c.level, line: `${ok === null ? 'N/A ' : ok ? 'PASS' : 'FAIL'} · ${c.said} → ${got}${detail} (want ${c.want || `not ${c.not}`}${!baseline && c.alarm !== undefined ? ` alarm=${c.alarm ?? '-'}` : ''}${!baseline && c.level ? ` level=${c.level}` : ''})` })
  }
}
console.log(rows.map((r) => r.line).join('\n'))
const fallbacks = rows.filter((r) => r.got === 'FALLBACK').length
const wrongChanges = rows.filter((r) => r.wrong).length
console.log(`alarm spoken${baseline ? ' (baseline — origin/main router)' : ''}: ${pass}/${total} · the router gave no answer in time (FALLBACK): ${fallbacks}${baseline ? '' : ` · WRONG CHANGES of an existing task: ${wrongChanges} (must be 0)`}`)
const out = new URL(`../../../openspec/specs/strong-alarm/e2e/results/alarm-spoken-eval${baseline ? '-baseline' : ''}.json`, import.meta.url)
fs.writeFileSync(out, JSON.stringify({ at: new Date().toISOString(), model: process.env.PRO_LLM_FAST_MODEL || null, baseline, runs, pass, total, fallbacks, wrongChanges, rows: rows.map(({ line, ...r }) => r) }, null, 1))
process.exit(0)
