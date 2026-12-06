// 강력 알람 (strong alarm): a routine's notice that, on the Android app, rings full screen over the lock screen until the person presses
// 「받음」 — for what is costly to miss and time-critical (a sharp drop of a stock being watched, a server down). Each routine has an alarm
// level: 'normal' (the usual notice, the default) or 'strong', kept as pro_schedules.state.alarm = 'strong' (absent: normal).
//   decideAlarm   — the level a routine was asked for, read by a model (lib/judge.js) from the person's words and the routine: strong (the
//                   words ask for it), ask (missing it would be costly but the person did not say — the chat asks with two buttons), or
//                   normal. The criteria are the skill alarm-level (skills/alarm-level: SKILL.md, prompts/*.md, rules.json; a company's own
//                   copy wins — lib/skillPack.js). No judgment (no judge, an error, unsure) → normal, nothing said.
//   afterSchedule — what the chat gets right after 「예약됨」: a chip saying it is a strong alarm, or the question; nothing for normal
//   setAlarm      — the person's choice (POST /api/schedules/:id/alarm), own routines only
// A run of a strong routine that has something to say writes a notice of type 'alarm_strong' (lib/missions.js runPromptSchedule); the
// Android app raises it (src/androidAlarm.js), and its 「받음」 is POST /api/notifications/:id/dismiss.
import { q } from './supa.js'
import { L } from './lang.js'
import { judge as askJudge, judgeAvailable } from './judge.js'
import { skillPack } from './skillPack.js'
import { addMessage } from './store.js'

export const SKILL = 'alarm-level'
export const LEVELS = ['normal', 'strong']
export const NOTICE_TYPE = 'alarm_strong'
// strongMin: the weight 'strong' needs; askMin: what 'strong' and 'ask' need together for the question (rules.json may change both)
export const DEFAULTS = { strongMin: 0.7, askMin: 0.6, timeoutMs: 8000, textChars: 600 }
// what the model picks among (the chat's question is not a level of its own: it ends as one of LEVELS)
const LEVELS_JUDGED = ['strong', 'ask', 'normal']

/** a routine's level: 'strong' or 'normal' */
export const alarmOf = (s) => (s?.state?.alarm === 'strong' ? 'strong' : 'normal')

/** sets (strong) or removes (normal) state.alarm of the person's own routine → the level, or null when it is not theirs */
export async function setAlarm(userId, scheduleId, level, { query = q } = {}) {
  if (!LEVELS.includes(level)) throw Object.assign(new Error('level must be strong or normal'), { status: 400 })
  const sql = level === 'strong'
    ? `update pro_schedules set state = coalesce(state,'{}'::jsonb) || jsonb_build_object('alarm','strong') where id=$1 and user_id=$2 returning id`
    : `update pro_schedules set state = coalesce(state,'{}'::jsonb) - 'alarm' where id=$1 and user_id=$2 returning id`
  const rows = await query(sql, [scheduleId, userId])
  return rows?.length ? level : null
}

// the skill: rules (thresholds), the criteria the model reads (prompts/judge.md), the question and its options (prompts/question.md,
// prompts/option-*.md) — the bundled copy, or the company's own
export async function alarmSkill() {
  const s = await skillPack(SKILL)
  return { ...s, rules: { ...DEFAULTS, ...s.rules } }
}

const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

/** the judge's input: the criteria, then the routine as the person asked for it */
export function judgeInput({ text, name, prompt, lang }, pack) {
  const P = pack.prompts || {}
  const n = pack.rules?.textChars || DEFAULTS.textChars
  const state = [P.judge || '', '---', `사람이 한 말: «${clip(text, n)}»`, `루틴 이름: «${clip(name, 120)}»`, `루틴이 할 일: «${clip(prompt, n)}»`,
    lang ? `사람의 언어: ${lang}` : ''].filter(Boolean).join('\n')
  const options = LEVELS_JUDGED.map((key) => ({ key, label: clip(P[`option-${key}`] || key, 400) }))
  return { state, question: clip(P.question || '', 300), options }
}

/** the probabilities → the level: strong when it alone holds strongMin; ask when strong and ask together hold askMin; normal otherwise */
export function levelOf(probabilities, rules = DEFAULTS) {
  const p = probabilities || {}
  const w = (k) => (Number.isFinite(Number(p[k])) ? Number(p[k]) : 0)
  if (w('strong') >= rules.strongMin) return { level: 'strong', p: w('strong') }
  if (w('strong') + w('ask') >= rules.askMin) return { level: 'ask', p: w('strong') + w('ask') }
  return { level: 'normal', p: w('normal') }
}

/** the routine's level as the model reads it → { level: 'strong'|'normal'|'ask', p, via } (no judgment → normal) */
export async function decideAlarm({ text = '', name = '', prompt = '', lang = '' } = {}, { judgeFn = askJudge, available = judgeAvailable, pack = null } = {}) {
  try {
    if (!available()) return { level: 'normal', p: 0, via: 'none' }
    const skill = pack || await alarmSkill()
    const rules = { ...DEFAULTS, ...skill.rules }
    const j = await judgeFn({ ...judgeInput({ text, name, prompt, lang }, skill), timeoutMs: rules.timeoutMs })
    return { ...levelOf(j?.probabilities, rules), via: j?.via || 'judge' }
  } catch (e) {
    console.warn('[alarm] judge', e.message)
    return { level: 'normal', p: 0, via: 'error' }
  }
}

/** the chip the chat gets for a level (none for normal) */
export function chipFor(level, s) {
  if (level === 'strong') return { icon: 'bell', text: L(`강력 알람 · 받을 때까지 울려요 · ${s.name}`, `Strong alarm · rings until you tap Got it · ${s.name}`), scheduleId: s.id, alarm: 'strong' }
  if (level === 'ask') return { icon: 'bell', text: L(`이 알림, 받을 때까지 울리는 강력 알람으로 할까요? · ${s.name}`, `Make this a strong alarm that rings until you tap Got it? · ${s.name}`), scheduleId: s.id, alarmAsk: true }
  return null
}

/** right after a plain prompt routine is made (lib/agent.js schedule_task): its level, and the chip for it → { level, chip } */
export async function afterSchedule({ userId, threadId, s, text, lang = '' }, { decide = decideAlarm, set = setAlarm, add = addMessage } = {}) {
  const d = await decide({ text, name: s?.name, prompt: s?.prompt, lang })
  if (d.level === 'strong' && !(await set(userId, s.id, 'strong'))) return { level: 'normal', chip: null }
  const chip = chipFor(d.level, s)
  if (chip) await add(userId, threadId, 'agent', 'chip', chip)
  return { level: d.level, chip }
}

/** 「강력 알람 시험」: three a minute for one person (the same keeper as 「시험 알림 보내기」, a key of its own) */
export async function testSlot(userId) {
  const { testSlot: slot } = await import('./webpush.js')
  return slot(`alarm:${userId}`)
}

/** one alarm_strong notice for me now (POST /api/alarms/test) → its id */
export async function sendTest(userId) {
  const { notifyUser } = await import('./notify.js')
  return notifyUser(userId, { type: NOTICE_TYPE, title: L('강력 알람 시험', 'Strong alarm test'),
    text: L('강력 알람은 이렇게 울려요. 받음을 누르면 멈춰요.', 'This is how a strong alarm rings. Tap Got it to stop it.'), url: '/settings' })
}
