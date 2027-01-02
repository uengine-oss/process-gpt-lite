// 준비(prep) — a project milestone coming up gets the preparation that fits what it is (2026-12-17 사용자: 「이게 이 출장에만 특화되면 안되고
// 일반화 되어서 적용되어야함」 — change milestone-trip-reminders, spec agenda-reminders 「프로젝트 마일스톤의 준비」, design 2).
// A trip is one case: its things to prepare are a place to stay and transport. A delivery, a presentation, a contract … get theirs the same way.
// What a milestone is and what it needs is the model's to read (skill agenda-reminders prompts/prep.md · prep.en.md) — never a kind, a word
// list or a pattern here; this file only checks the answer's shape and counts. Nobody sets anything for it (2026-12-17 사용자: 「복잡하게
// 개인설정을 하지 않아도 상식차원에서 챙겨주면된다」 — no preparation choices kept per person: what to look for, and what a good result is,
// is common sense the skill's prompts carry — a stay near the station or the venue, a carrier and papers for a delivery).
//   prepRules  — the skill's rules.prep (judges · timeoutMs · retryMin · tries · maxItems)
//   prepInput  — what the model reads: the milestone and its project
//   parsePrep  — the answer's shape → {needed, topic, items: [{label, look}]} or null (not an answer)
//   judgePrepOwed — after the minute's sync (lib/agenda/fire.js): the milestones whose preparation is owed (new, or renamed), a few at a time,
//                claimed so two servers never judge one; then the people's cards (lib/agenda/milestones.js prepCards)
import { config } from '../../config.js'
import { q } from '../supa.js'
import { emit } from '../bus.js'
import { L, withLang, langOf } from '../lang.js'
import { fromSkill } from '../modelTrace.js'

export const PREP_DEFAULTS = { on: true, judges: 3, timeoutMs: 20000, retryMin: 10, tries: 3, maxItems: 4 }
const T = () => config.tenantId
const clean = (s, n = 200) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)

export const prepRules = (sk) => ({ ...PREP_DEFAULTS, ...(sk?.rules?.prep || {}) })

// ---------- what the model reads (pure) ----------
const kindWords = (type) => (type === 'due' ? L('마감(그날까지 끝냄)', 'deadline (finished by that day)') : L('일정(그날 열림)', 'event (takes place that day)'))
export function prepInput(src, { project = '' } = {}) {
  const days = src.end && src.end !== src.date ? `${src.date} ~ ${src.end}` : src.date
  return [
    `${L('마일스톤', 'Milestone')}: ${clean(src.title, 120)}`,
    `${L('종류', 'Kind')}: ${kindWords(src.type)}`,
    `${L('날짜', 'Days')}: ${days}`,
    `${L('프로젝트', 'Project')}: ${clean(project, 120) || L('(이름 없음)', '(no name)')}`,
  ].join('\n')
}

// the answer's shape only — no word in it decides anything. → {needed, topic, items} or null (not an answer: asked again later)
export function parsePrep(j, rules = PREP_DEFAULTS) {
  if (!j || typeof j !== 'object' || typeof j.prep !== 'boolean') return null
  const max = Math.max(1, Math.min(8, Number(rules.maxItems) || PREP_DEFAULTS.maxItems))
  const items = (Array.isArray(j.items) ? j.items : []).map((x) => ({
    label: clean(x?.label, 24), look: clean(x?.look, 120),
  })).filter((x) => x.label).slice(0, max)
  const needed = j.prep && items.length > 0
  return { needed, topic: needed ? clean(j.topic, 20) || L('준비', 'Prep') : '', items: needed ? items : [] }
}

// ---------- judging the owed ones (after the minute's sync) ----------
// a plan's prep column: null — owed; {state: 'judging', at, tries} — claimed by a server; {state: 'failed', at, tries} — no answer, asked
// again after retryMin (at most tries); {state: 'done', version, needed, topic, items, by, at} — judged on that version of the plan
async function claim(rules, now, limit) {
  return q(`update pro_agenda_items i set prep = jsonb_build_object('state', 'judging', 'at', $2::timestamptz, 'tries', coalesce((i.prep->>'tries')::int, 0) + 1)
            where i.id in (select id from pro_agenda_items where tenant_id=$1 and source_kind='project' and status in ('active', 'changed')
                             -- (a milestone already past is not asked about — no card would come of it; the sync's same two days)
                             and (all_day_date is null or all_day_date + 2 >= ($2::timestamptz at time zone 'UTC')::date)
                             and (prep is null or (prep->>'state' in ('judging', 'failed') and coalesce((prep->>'tries')::int, 0) < $4
                                  and (prep->>'at')::timestamptz < $2::timestamptz - make_interval(mins => $3)))
                           order by updated_at limit $5 for update skip locked)
            returning i.id, i.version, i.source, i.participants, i.dismissed_by, i.tz, i.status, to_char(i.all_day_date, 'YYYY-MM-DD') as all_day, i.prep`,
  [T(), new Date(now), Number(rules.retryMin) || PREP_DEFAULTS.retryMin, Number(rules.tries) || PREP_DEFAULTS.tries, limit])
}

// deps (tests): {ask(system, user, opts) → JSON — the model; default lib/llm.js chatJson}
export async function judgePrepOwed({ now = new Date(), deps = {} } = {}) {
  if (process.env.PRO_AGENDA_PREP === '0') return []
  const sk = await (await import('./read.js')).agendaSkill()
  const rules = prepRules(sk)
  if (rules.on === false) return []
  const rows = await claim(rules, now, Math.max(1, Number(rules.judges) || PREP_DEFAULTS.judges)).catch((e) => {
    if (e.code === '42703' || e.code === '42P01') return [] // (no prep column yet — SQL 089 not run: the trip cards of mail and rooms go on)
    throw e
  })
  const ask = deps.ask || (await import('../llm.js')).chatJson
  const out = []
  for (const r of rows) {
    const src = r.source || {}
    const [t] = await q('select title, user_id from pro_threads where id=$1', [src.project]).catch(() => [])
    // (the project owner's language: the card's words are written once for the plan)
    const lang = t?.user_id ? await langOf(t.user_id).catch(() => 'ko') : 'ko'
    const en = lang === 'en'
    let j = null, why = ''
    try {
      j = await withLang(lang, async () => parsePrep(await ask(sk.prompts?.[en ? 'prep.en' : 'prep'] || sk.prompts?.prep || '',
        prepInput(src, { project: t?.title || '' }), { timeoutMs: rules.timeoutMs, temperature: 0, prompt: fromSkill(sk, en && sk.prompts?.['prep.en'] ? 'prep.en' : 'prep') }), rules))
    } catch (e) { why = String(e.message).slice(0, 120) }
    if (!j) {
      await q(`update pro_agenda_items set prep = prep || jsonb_build_object('state', 'failed', 'why', $3::text) where id=$1 and version=$2 and prep->>'state'='judging'`,
        [r.id, r.version, why || 'not an answer'])
      console.warn('[agenda] prep', r.id, why || 'not an answer')
      out.push({ item: r.id, state: 'failed' })
      continue
    }
    const prep = { state: 'done', version: r.version, needed: j.needed, topic: j.topic, items: j.items, lang, at: new Date(now).toISOString() }
    // (only onto the version it was judged on: a rename meanwhile owes it again)
    const [kept] = await q(`update pro_agenda_items set prep=$3 where id=$1 and version=$2 and prep->>'state'='judging' returning id`, [r.id, r.version, prep])
    if (!kept) continue
    const M = await import('./milestones.js')
    const users = await M.prepCards({ id: r.id, version: r.version, source: src, participants: r.participants.map(String), dismissedBy: (r.dismissed_by || []).map(String),
      tz: r.tz, prep }, { now })
    for (const u of users) emit(u, 'agenda', {})
    out.push({ item: r.id, state: prep.needed ? 'prep' : 'none', topic: prep.topic, items: prep.items.length })
  }
  return out
}
