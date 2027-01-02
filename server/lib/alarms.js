// 강력 알람 (strong alarm): a routine's notice that, on the Android app, rings full screen over the lock screen until the person presses
// 「받음」 — for what is costly to miss and time-critical (a sharp drop of a stock being watched, a server down). Each routine has an alarm
// level: 'normal' (the usual notice, the default) or 'strong', kept as pro_schedules.state.alarm = 'strong' (absent: normal).
//   decideAlarm   — the level a routine was asked for, read by a model (lib/judge.js) from the person's words and the routine: strong (the
//                   words ask for it), ask (missing it would be costly but the person did not say — the chat asks with two buttons), or
//                   normal. The criteria are the skill alarm-level (skills/alarm-level: SKILL.md, prompts/*.md, rules.json; a company's own
//                   copy wins — lib/skillPack.js). No judgment (no judge, an error, unsure) → normal, nothing said.
//   afterSchedule — what the chat gets right after 「예약됨」: a chip saying it is a strong alarm, or the question; nothing for normal.
//                   A level the person said themselves wins (2026-12-19 feedback 「말로 … 알람을 긴급 등으로 말로 설정하면 그렇게 설정되어야
//                   한다」): the router model reads it from their words into schedule_task's `alarm` argument (lib/agent.js) — that level is
//                   kept as said and the judge is not asked; the judge reads the words only when the person said nothing about it
//   changeAlarm   — the person's words about a routine that already exists (the router's set_schedule_alarm: 「그 알림 … 로 바꿔」)
//   setAlarm      — the person's choice (POST /api/schedules/:id/alarm, the routine screen's 「알림 등급」), own routines only
// A run of a strong routine that has something to say writes a notice of type 'alarm_strong' (lib/missions.js runPromptSchedule); the
// Android app raises it (src/androidAlarm.js), and its 「받음」 is POST /api/notifications/:id/dismiss.
import { q } from './supa.js'
import { L } from './lang.js'
import { judge as askJudge, judgeAvailable } from './judge.js'
import { choose } from './decide.js'
import { skillPack } from './skillPack.js'
import { addMessage } from './store.js'
import { fromSkill } from './modelTrace.js'

export const SKILL = 'alarm-level'
// 알림 급함 등급 (change notification-urgency-levels): 아주 긴급 · 보통 · 참고 — 'strong' is the older name of urgent (the chat's chips, the
// routine screen's switch, saved routines): still taken, and still how urgent is kept (state.alarm = 'strong')
export const LEVELS = ['urgent', 'normal', 'info', 'strong']
export const NOTICE_TYPE = 'alarm_strong'
// strongMin: the weight 'strong' needs; infoMin: the weight 'info' needs; askMin: what 'strong' and 'ask' need together for the question
// (rules.json may change each)
// changeMin: the weight 「바꾸기」 needs before an existing routine's level is changed (confirmChange); changeTimeoutMs · changeJsonTimeoutMs:
// its log-probability reading's wait, and the JSON answer's when the model gives no log-probabilities
export const DEFAULTS = { strongMin: 0.7, infoMin: 0.7, askMin: 0.6, timeoutMs: 8000, textChars: 600, changeMin: 0.8, changeTimeoutMs: 4000, changeJsonTimeoutMs: 8000 }
// what the model picks among (the chat's question is not a level of its own: it ends as one of the levels)
const LEVELS_JUDGED = ['strong', 'ask', 'normal', 'info']

/** a routine's level: 'strong' (아주 긴급 — rings until 「받음」), 'info' (참고 — Home's list only) or 'normal' */
export const alarmOf = (s) => (s?.state?.alarm === 'strong' || s?.state?.alarm === 'urgent' ? 'strong' : s?.state?.alarm === 'info' ? 'info' : 'normal')
/** the same as a notice level (lib/noticeLevels.js): urgent · normal · info */
export const urgencyOfRoutine = (s) => ({ strong: 'urgent', info: 'info' })[alarmOf(s)] || 'normal'

/** sets (urgent · strong · info) or removes (normal) state.alarm of the person's own routine → the level as asked, or null when it is not theirs.
 * A process's schedule has no level of its own (its notices are its steps') — 400, as the chat's words say (changeAlarm) */
export async function setAlarm(userId, scheduleId, level, { query = q } = {}) {
  if (!LEVELS.includes(level)) throw Object.assign(new Error('level must be urgent, normal or info'), { status: 400 })
  const keep = level === 'urgent' || level === 'strong' ? 'strong' : level === 'info' ? 'info' : null
  const sql = keep
    ? `update pro_schedules set state = coalesce(state,'{}'::jsonb) || jsonb_build_object('alarm',$3::text) where id=$1 and user_id=$2 and process_id is null returning id`
    : `update pro_schedules set state = coalesce(state,'{}'::jsonb) - 'alarm' where id=$1 and user_id=$2 and process_id is null returning id`
  const rows = await query(sql, keep ? [scheduleId, userId, keep] : [scheduleId, userId])
  if (rows?.length) return level
  const [proc] = await query(`select process_id from pro_schedules where id=$1 and user_id=$2 and process_id is not null`, [scheduleId, userId])
  if (proc) throw Object.assign(new Error("a process's schedule has no notice level of its own"), { status: 400 })
  return null
}

// the skill: rules (thresholds), the criteria the model reads (prompts/judge.md), the question and its options (prompts/question.md,
// prompts/option-*.md) — the bundled copy, or the company's own
export async function alarmSkill() {
  const s = await skillPack(SKILL)
  return { ...s, rules: { ...DEFAULTS, ...s.rules } }
}

/** a level the person said (the router's argument: urgent · normal · info — the older 'strong' too) → the routine's own name for it
 * ('strong' · 'normal' · 'info'), or null (nothing said, or not a level) */
export const saidLevel = (v) => (v === 'urgent' || v === 'strong' ? 'strong' : v === 'info' || v === 'normal' ? v : null)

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

/** the probabilities → the level: strong when it alone holds strongMin; info (참고) when it alone holds infoMin; ask when strong and ask
 * together hold askMin; normal otherwise */
export function levelOf(probabilities, rules = DEFAULTS) {
  const p = probabilities || {}
  const w = (k) => (Number.isFinite(Number(p[k])) ? Number(p[k]) : 0)
  if (w('strong') >= rules.strongMin) return { level: 'strong', p: w('strong') }
  if (w('info') >= (rules.infoMin ?? DEFAULTS.infoMin)) return { level: 'info', p: w('info') }
  if (w('strong') + w('ask') >= rules.askMin) return { level: 'ask', p: w('strong') + w('ask') }
  return { level: 'normal', p: w('normal') }
}

/** the routine's level as the model reads it → { level: 'strong'|'normal'|'ask', p, via } (no judgment → normal) */
export async function decideAlarm({ text = '', name = '', prompt = '', lang = '' } = {}, { judgeFn = askJudge, available = judgeAvailable, pack = null } = {}) {
  try {
    if (!available()) return { level: 'normal', p: 0, via: 'none' }
    const skill = pack || await alarmSkill()
    const rules = { ...DEFAULTS, ...skill.rules }
    const asked = judgeInput({ text, name, prompt, lang }, skill)
    const j = await judgeFn({ ...asked, timeoutMs: rules.timeoutMs, prompt: fromSkill(skill, 'judge', { template: [skill.prompts?.judge, asked.question, ...asked.options.map((o) => o.label)].join('\n') }), words: true })
    return { ...levelOf(j?.probabilities, rules), via: j?.via || 'judge' }
  } catch (e) {
    console.warn('[alarm] judge', e.message)
    return { level: 'normal', p: 0, via: 'error' }
  }
}

/** the chip the chat gets for a level (none for normal); changed: the person changed an existing routine's level by their words */
export function chipFor(level, s, { changed = false } = {}) {
  if (changed) {
    if (level === 'strong') return { icon: 'bell', text: L(`아주 긴급으로 바꿨어요 · 받을 때까지 울려요 · ${s.name}`, `Now urgent · rings until you tap Got it · ${s.name}`), scheduleId: s.id, alarm: 'strong' }
    if (level === 'info') return { icon: 'bell', text: L(`참고로 바꿨어요 · 소리 없이 Home 목록에만 · ${s.name}`, `Now for reference · on Home's list, without a sound · ${s.name}`), scheduleId: s.id, alarm: 'info' }
    return { icon: 'bell', text: L(`보통 알림으로 바꿨어요 · ${s.name}`, `Now a normal notification · ${s.name}`), scheduleId: s.id, alarm: 'normal' }
  }
  if (level === 'strong') return { icon: 'bell', text: L(`강력 알람 · 받을 때까지 울려요 · ${s.name}`, `Strong alarm · rings until you tap Got it · ${s.name}`), scheduleId: s.id, alarm: 'strong' }
  if (level === 'ask') return { icon: 'bell', text: L(`이 알림, 받을 때까지 울리는 강력 알람으로 할까요? · ${s.name}`, `Make this a strong alarm that rings until you tap Got it? · ${s.name}`), scheduleId: s.id, alarmAsk: true }
  if (level === 'info') return { icon: 'bell', text: L(`참고 알림 · 소리 없이 Home 목록에만 · ${s.name}`, `For reference · on Home's list, without a sound · ${s.name}`), scheduleId: s.id, alarm: 'info' }
  return null
}

/** right after a routine is made (lib/agent.js schedule_task — a prompt routine or a skill's mission): its level, and the chip for it →
 * { level, chip, via }. said: the level the person said (the router's `alarm` argument) — kept as said, the judge not asked; otherwise the
 * judge reads the words */
export async function afterSchedule({ userId, threadId, s, text, lang = '', said = null }, { decide = decideAlarm, set = setAlarm, add = addMessage } = {}) {
  const spoken = saidLevel(said)
  const d = spoken ? { level: spoken, p: 1, via: 'said' } : await decide({ text, name: s?.name, prompt: s?.prompt, lang })
  if ((d.level === 'strong' || d.level === 'info') && !(await set(userId, s.id, d.level))) return { level: 'normal', chip: null, via: d.via }
  const chip = chipFor(d.level, s)
  if (chip) await add(userId, threadId, 'agent', 'chip', chip)
  return { level: d.level, chip, via: d.via }
}

/** before an existing routine's level is changed by words (the router's set_schedule_alarm — lib/agent.js settleAlarmTool): do these words
 * ask to change THIS routine's level, or do they say new work? Read beside, by the first token's probability (lib/decide.js choose —
 * the JSON answer when the model gives none), with the skill alarm-level's criteria (prompts/change-*.md, rules changeMin). → { change:
 * true (at changeMin or above) | false (new work, or unsure) | null (no reading: an error, too slow), p, via }. Real-model eval r4: the
 * router named an existing task's exact id for 「every morning at 9 check our server and alert me as urgent …」 — a new task */
const LEVEL_WORD = { strong: '아주 긴급', urgent: '아주 긴급', info: '참고', normal: '보통' }
export async function confirmChange({ text, task, level = '', recent = false, lang = '' }, { pick = choose, pack = null } = {}) {
  try {
    const skill = pack || await alarmSkill()
    const rules = { ...DEFAULTS, ...skill.rules }
    const P = skill.prompts || {}
    const state = [P['change-judge'] || '', '---', `사람이 한 말: «${clip(text, rules.textChars)}»`,
      `이미 있는 예약: «${clip(task?.name, 120)}»${task?.prompt ? ` — 하는 일: «${clip(task.prompt, 300)}»` : ''}`,
      `그 예약의 지금 세기: ${LEVEL_WORD[alarmOf(task)] || '보통'}`, level ? `라우터가 읽은 바꿀 세기: ${LEVEL_WORD[level] || level}` : '',
      `이 대화에서 그 예약을 방금 만들었거나 돌렸다: ${recent ? '예' : '아니오'}`, lang ? `사람의 언어: ${lang}` : ''].filter(Boolean).join('\n')
    const options = [{ key: 'change', label: clip(P['change-option-change'] || 'change', 400) }, { key: 'new', label: clip(P['change-option-new'] || 'new', 400) }]
    const r = await pick(state, clip(P['change-question'] || '', 300), options, { timeoutMs: rules.changeTimeoutMs, jsonTimeoutMs: rules.changeJsonTimeoutMs, prompt: fromSkill(skill, 'change-judge', { template: [P['change-judge'], P['change-question'], ...options.map((o) => o.label)].join('\n') }), words: true })
    const p = !r ? 0 : Number.isFinite(Number(r.probabilities?.change)) ? Number(r.probabilities.change) : r.choice === 'new' ? 1 - Number(r.confidence ?? 1) : Number(r.confidence ?? 0)
    const out = !r ? { change: null, p: 0, via: 'none' } : { change: p >= rules.changeMin, p, via: r.strategy || 'judge' }
    console.log(`[alarm] change 「${clip(task?.name, 30)}」? ${out.change === null ? 'no reading' : out.change ? 'yes' : 'no'} ${p.toFixed(2)} (min ${rules.changeMin}) via ${out.via}`)
    return out
  } catch (e) {
    console.warn('[alarm] confirm change', e.message)
    return { change: null, p: 0, via: 'error' }
  }
}

/** the person's words change an existing routine's level (the router's set_schedule_alarm) → { level } (null: not changed — said in the chat).
 * A process's schedule has no level of its own (its notices are its steps' — lib/missions.js runProcessSchedule) */
export async function changeAlarm({ userId, threadId, s, level }, { set = setAlarm, add = addMessage } = {}) {
  const lv = saidLevel(level)
  if (!s || !lv) return { level: null }
  if (s.process_id) {
    await add(userId, threadId, 'agent', 'text', { text: L(`「${s.name}」은 프로세스를 시작하는 예약이라 알림 등급이 따로 없어요. 프로세스의 단계가 알려요.`,
      `「${s.name}」 starts a process, so it has no notice level of its own — the process's steps tell you.`) })
    return { level: null }
  }
  if (!(await set(userId, s.id, lv))) return { level: null }
  await add(userId, threadId, 'agent', 'chip', chipFor(lv, s, { changed: true }))
  return { level: lv }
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
