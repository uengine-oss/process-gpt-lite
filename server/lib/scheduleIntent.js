// Chat words about a scheduled task that already exists (2026-11-21 phone review):
//   "곧바로 하나 정도 한번 실행해 봐" — run it now, once: the router model's run_schedule_now (lib/agent.js). The word rule that read it here
//   first (wantsRunNow) is gone (2026-12-10 D-1210-01 — the meaning of the person's words is a model's, never a regular expression's).
//   "급등락이 감지되면 내 텔레그램 봇으로 알려줘" — send that task's alerts to Telegram too.
// Pure: which of the person's tasks they are about.

// Telegram: off · alerts (a task's results) · send (this answer, now)
// (null — the router's: "텔레그램 봇 만드는 방법 알려줘" is a question, "매일 아침 텔레그램 채널 요약해서 알려줘" a new schedule)
const HOW_TO = /방법|어떻게|뭐야|무엇|란\s|이란|\bhow\b|\bwhat\b/i
const NEW_JOB = /매일|매주|매달|매시|마다|정기|아침|저녁|\d+\s*시(?!간)|\b(every|daily|weekly)\b/i
export function telegramIntent(text) {
  const t = String(text || '')
  if (!/텔레그램|telegram|텔레\s*봇/i.test(t)) return null
  if (HOW_TO.test(t) || /채널|그룹|channel|group/i.test(t)) return null
  if (/(알림|보내|알려)[^.?!\n]{0,12}(끄|꺼|그만|멈춰|해제|중지|말아)|\b(stop|turn off|disable)\b/i.test(t)) return 'off'
  if (/연결|등록|붙여|설정|\bconnect\b|\bset ?up\b/i.test(t) && !/(알려|보내)/.test(t)) return 'connect'
  if (/(이거|이것|방금|위|이\s*결과|결과|답|내용)[^.?!\n]{0,12}(보내|전달|공유)|\b(send|forward) (this|it|that)\b/i.test(t)) return 'send'
  if (NEW_JOB.test(t)) return null
  // a condition on a task's result, said with "tell me / send me": that task's alerts ("감지되면 … 알려줘")
  const tell = /(알려|알림|보내|받|전달)|\b(notify|alert|send|tell)\b/i.test(t)
  if (tell && (/(되면|하면|있으면|생기면|오면|넘으면|때마다|때는|경우|감지|급등|급락|변동|알림)/.test(t) || /\b(when|whenever|if)\b/i.test(t))) return 'alerts'
  if (tell && /(으로|로)\s*(도\s*)?(알려|보내|받)/.test(t)) return 'alerts'
  return null
}

// the scheduled task a message is about: one it names, else the one this conversation set up or ran
// last (a 「예약됨」 chip or a run's divider carries its id), else (only = true) the only one the person has.
// "바로 실행해 줘" may be about a process to start: running a task takes its name or a recent mention.
export function pickSchedule(schedules, text, recentIds = [], { only = true } = {}) {
  const list = (schedules || []).filter((s) => s && s.id)
  if (!list.length) return null
  const t = String(text || '').replace(/\s+/g, '')
  const named = list.filter((s) => s.name && s.name.replace(/\s+/g, '').length >= 4 && t.includes(s.name.replace(/\s+/g, '')))
  if (named.length) return named[0]
  for (const id of recentIds) {
    const s = list.find((x) => x.id === id)
    if (s) return s
  }
  if (!only) return null
  const active = list.filter((s) => !s.paused)
  return active.length === 1 ? active[0] : null
}

// schedule ids in a conversation's rows, newest first (store.history rows: { kind, content })
export function recentScheduleIds(rows) {
  const ids = []
  for (const r of [...(rows || [])].reverse()) {
    const id = r?.content?.scheduleId
    if (id && !ids.includes(id)) ids.push(id)
  }
  return ids
}

// where a task's results go besides the chat (pro_schedules.state.channels)
export const channelsOf = (s) => (Array.isArray(s?.state?.channels) ? s.state.channels : [])
export const sendsToTelegram = (s) => channelsOf(s).includes('telegram')
