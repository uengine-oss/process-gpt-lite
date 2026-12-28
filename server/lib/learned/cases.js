// What learning reads and keeps in the database (change learn-from-raised-model · sql/106): the cases a way is written from, what this person may
// see of the company's skills and processes, how many times the company learned today, and which ways one run opened together. The deciding and
// the testing are study.js.
//
// Whose: a case is its person's alone — no other person's reading, test or screen gets it, also after the way itself was shared. It goes with the
// answer it was taken from (foreign key); the way stays, but with no case left its text is not rewritten any more (study.js 「untested」).
import { config } from '../../config.js'
import { pool, q } from '../supa.js'
import { L } from '../lang.js'
import * as SK from '../folders/skills.js'
import * as SF from '../folders/skillForks.js'
import * as S from '../folders/service.js'
import * as G from '../folders/git.js'
import { companySkills } from '../skillFinder.js'
import { listHabits, whenText } from '../followups.js'
import { listDefinitions } from '../processes.js'
import * as PW from '../personWays.js'
import { dayOf } from '../raise/store.js'
import * as D from './draft.js'
import * as ST from './study.js'

const T = () => config.tenantId
export const KEEP = { apart: 20, seen: 4 } // cases with no way read at once · cases a way already handled, kept with it to test with

// the ways of a person that are in use: private, not resting, not put away → rows {skill, version, links, slug, description, repo_path, default_branch}
// also: one that may be resting (the way a job was done with, being learned again)
export const liveWays = (userId, also = null) => q(`select w.skill, w.version, w.links, w.paused, w.last_used_at, f.slug, f.description, f.repo_path, f.default_branch from pro_learned_ways w
    join pro_skill_visibility v on v.tenant_id=w.tenant_id and v.skill_name=w.skill and v.visibility='private' and v.author_id::text=w.user_id
    join pro_folders f on f.tenant_id=w.tenant_id and f.kind='skill' and f.settings->>'skill_name'=w.skill and ${S.notTrashed('f')}
    where w.tenant_id=$1 and w.user_id=$2 and w.removed_at is null and (not w.paused or w.skill=$3) order by w.created_at`, [T(), String(userId), also])
// One more way in use — made, turned on, brought back: counted and changed with the person's others held out meanwhile, so that two at once, on two
// servers, don't both pass the last place. → what change(client) returned, or null when there is no place
export async function takePlace(userId, skill, change) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    await c.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`learned:${T()}:${userId}`])
    const { rows: [{ n }] } = await c.query(`select count(*)::int as n from pro_learned_ways w left join pro_skill_visibility v on v.tenant_id=w.tenant_id and v.skill_name=w.skill
      where w.tenant_id=$1 and w.user_id=$2 and w.skill<>$3 and w.removed_at is null and not w.paused and coalesce(v.visibility, 'private')='private'
      and not exists (select 1 from pro_folders f where f.tenant_id=w.tenant_id and f.kind='skill' and f.settings->>'skill_name'=w.skill and not (${S.notTrashed('f')}))`, [T(), String(userId), skill])
    if (n >= ST.LIMITS.live) { await c.query('rollback'); return null }
    const r = await change(c)
    await c.query('commit')
    return { r }
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}
// What a learning or a save puts down at its end, only while the draft is still its own (state, and the count its start was given — ways.js 「whose
// it is」): looked at and written in one transaction, so one taken over by another server meanwhile leaves the draft and the cases alone.
// (the answer's row first, as deleting that answer takes them.) → what write(db) returned, or null when it is no longer its own
export async function whileMine(d, state, write) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    await c.query('select 1 from pro_messages where id=$1 for key share', [d.msg_id])
    const { rows } = await c.query('select 1 from pro_learned_drafts where tenant_id=$1 and msg_id=$2 and state=$3 and tries=$4 for update', [T(), d.msg_id, state, d.tries])
    const r = rows.length ? await write((sql, args) => c.query(sql, args).then((x) => x.rows)) : null
    await c.query('commit')
    return r
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}
const caseOf = (r) => ({ id: r.id, skill: r.skill, situation: r.situation, must: r.must, solved: r.solved, hidden: r.hidden, base: r.base, at: r.created_at })
export const casesOf = async (userId, skill = null) => (await q(`select * from pro_learned_cases where tenant_id=$1 and user_id=$2 and ($3::text is null or skill=$3) order by created_at`, [T(), String(userId), skill])).map(caseOf)
// everything the decision reads, only what this person sees → study.js have. (light: no company, habit or process — for the test of a changed text)
export async function haveOf(user, { except = null, light = false, also = null } = {}) {
  const [rows, all] = await Promise.all([liveWays(user.id, also), casesOf(user.id)]), cases = all.filter((c) => c.id !== except)
  const ways = await Promise.all(rows.map(async (w) => ({ skill: w.skill, version: w.version, links: w.links, paused: w.paused, ...D.fieldsFrom((await G.show(w.repo_path, w.default_branch, 'SKILL.md')).toString('utf8')), cases: cases.filter((c) => c.skill === w.skill) })))
  const mine = new Set((await q('select skill from pro_learned_ways where tenant_id=$1 and user_id=$2', [T(), String(user.id)])).map((r) => r.skill))
  const have = { ways, apart: cases.filter((c) => !c.skill).slice(-KEEP.apart), ofCompany: cases.filter((c) => c.skill && !ways.some((w) => w.skill === c.skill)) }
  if (light) return have
  const hidden = new Set((await q(`select skill_name from pro_skill_visibility where tenant_id=$1 and visibility='private'`, [T()])).map((r) => r.skill_name))
  const shared = new Set((await q(`select w.skill from pro_learned_ways w join pro_skill_visibility v on v.tenant_id=w.tenant_id and v.skill_name=w.skill and v.visibility='tenant' where w.tenant_id=$1 and w.user_id=$2`, [T(), String(user.id)])).map((r) => r.skill))
  const [skills, habits, browser, processes] = await Promise.all([companySkills(user, { max: 1000 }), listHabits(user.id), PW.list(user.id).catch(() => ({ habits: [] })), listDefinitions()])
  return { ...have, company: skills.filter((s) => !hidden.has(s.name) && (!mine.has(s.name) || shared.has(s.name))).map((s) => ({ skill: s.name, description: s.description })),
    habits: [...habits.filter((h) => h.state === 'on').map((h) => ({ name: h.action, description: whenText(h.event_cls) })), ...(browser.habits || []).filter((h) => h.all).map((h) => ({ name: h.text, description: h.site }))],
    processes: processes.map(({ id, name, description }) => ({ id, name, description })) }
}
// a company skill's text as this person's runs follow it: their fork in use, else the company's
export async function skillText(user, skill) {
  const f = await SK.ensureSkillFolder(skill)
  if (!f || !(await SK.runAccess(f, user))) throw Object.assign(new Error(L('이 스킬은 지금 쓸 수 없어요.', "This skill can't be used right now.")), { status: 403, code: 'no_access' })
  const fork = (await SF.inUse(user, { max: 50 })).find((x) => x.skill === skill)
  return { text: (await G.show(f.repo_path, fork?.branch || f.default_branch, 'SKILL.md')).toString('utf8'), fork: !!fork }
}
// (what a text for a company skill was tested against: the skill as this person follows it, and their cases of it)
export const forkSha = (text, have, skill) => ST.sha(text, ...(have.ofCompany || []).filter((c) => c.skill === skill).map((c) => c.id).sort())

// ---------- the cases ----------
export async function putCase(user, msgId, c, db = q) {
  const [r] = await db(`insert into pro_learned_cases (tenant_id, user_id, msg_id, situation, must, solved) values ($1,$2,$3,$4,$5::jsonb,$6::jsonb)
    on conflict (tenant_id, msg_id) where msg_id is not null do update set situation=excluded.situation, must=excluded.must, solved=excluded.solved, hidden=false, base=null returning *`,
  [T(), String(user.id), msgId, c.situation, JSON.stringify(c.must), JSON.stringify(c.solved)])
  return caseOf(r)
}
// a case the way handled as it is: kept with it to test with, at most a few — the rest teach nothing and are let go
export async function keepSeen(user, id, skill, base, db = q) {
  const [r] = await db(`update pro_learned_cases set skill=$4, hidden=true, base=$5::jsonb where tenant_id=$1 and user_id=$2 and id=$3
    and (select count(*) from pro_learned_cases x where x.tenant_id=$1 and x.user_id=$2 and x.skill=$4 and x.hidden) < ${KEEP.seen} returning id`, [T(), String(user.id), id, skill, JSON.stringify(base)])
  if (!r) await dropCase(user, id, db)
}
// the way was kept: its new cases are its own, and what each came to with this text is the next change's 「before」
export async function settleCases(user, skill, ids, { body, base = {}, fresh = null }, db = q) {
  if (ids.length) await db(`update pro_learned_cases set skill=$4, hidden=false where tenant_id=$1 and user_id=$2 and id = any($3)`, [T(), String(user.id), ids, skill])
  for (const [id, ok] of Object.entries(base)) await db('update pro_learned_cases set base=$4::jsonb where tenant_id=$1 and user_id=$2 and id=$3', [T(), String(user.id), id === 'fresh' ? fresh : id, JSON.stringify({ sha: ST.sha(body), ok })])
}
export const dropCase = async (user, id, db = q) => (await db('delete from pro_learned_cases where tenant_id=$1 and user_id=$2 and id=$3 returning id', [T(), String(user.id), id])).length > 0

// ---------- how much a day ----------
// one person at most a third of the company's day, so that one can't use it all up
export const shareOf = (limit) => Math.max(1, Math.ceil(limit / ST.LIMITS.share))
// (the day is the install's calendar — raising's too, PRO_TZ — not the database's)
// one conditional row for the company and the day: however many servers ask at once, no more than the limit (and the person's share) gets a yes
export async function takeDay(limit, userId, day = dayOf()) {
  const [r] = await q(`insert into pro_learned_days as d (tenant_id, day, jobs, people) values ($1, $5::date, 1, jsonb_build_object($3::text, 1)) on conflict (tenant_id, day)
    do update set jobs = d.jobs + 1, people = d.people || jsonb_build_object($3::text, coalesce((d.people->>$3)::int, 0) + 1) where d.jobs < $2 and coalesce((d.people->>$3)::int, 0) < $4 returning jobs`, [T(), limit, String(userId), shareOf(limit), day])
  return !!r
}
export const spentCalls = (n, day = dayOf()) => q('insert into pro_learned_days as d (tenant_id, day, calls) values ($1, $3::date, $2) on conflict (tenant_id, day) do update set calls = d.calls + excluded.calls', [T(), n || 0, day])
export const today = async (userId = null, day = dayOf()) => (await q('select jobs, calls, coalesce((people->>$2)::int, 0) as mine from pro_learned_days where tenant_id=$1 and day=$3::date', [T(), String(userId || ''), day]))[0] || { jobs: 0, calls: 0, mine: 0 }

// ---------- opened together ----------
export const noteRead = (user, run, skill) => q('insert into pro_learned_reads (tenant_id, user_id, run_id, skill) values ($1,$2,$3,$4) on conflict do nothing', [T(), String(user.id), run, skill])
export const pairOf = (a, b) => [a, b].sort()
export async function found(userId, a, b, times, db = q) {
  const [x, y] = pairOf(a, b)
  await db(`insert into pro_learned_links (tenant_id, user_id, a, b, times) values ($1,$2,$3,$4,$5) on conflict do nothing`, [T(), String(userId), x, y, times])
}
// pairs both in use, opened in one run three times or more, that no way ties yet and that were never proposed (counting only: whether they need a
// guide is the model's reading)
export const findPairs = () => q(`insert into pro_learned_links (tenant_id, user_id, a, b, times)
    select r.tenant_id, r.user_id, r.skill, s.skill, count(distinct r.run_id) from pro_learned_reads r join pro_learned_reads s on s.tenant_id=r.tenant_id and s.run_id=r.run_id and s.user_id=r.user_id and s.skill collate "C" > r.skill collate "C"
      join pro_learned_ways x on x.tenant_id=r.tenant_id and x.skill=r.skill and x.user_id=r.user_id and x.removed_at is null and not x.paused and x.links is null
      join pro_learned_ways y on y.tenant_id=r.tenant_id and y.skill=s.skill and y.user_id=r.user_id and y.removed_at is null and not y.paused and y.links is null
    where r.tenant_id=$1 and not exists (select 1 from pro_learned_ways g where g.tenant_id=r.tenant_id and g.user_id=r.user_id and g.removed_at is null and g.links @> array[r.skill, s.skill])
    group by 1,2,3,4 having count(distinct r.run_id) >= ${ST.LIMITS.together} on conflict do nothing`, [T()])
// one to work on, for one server; one whose server went away is taken again, twice at most. One of a person with no learning left today waits,
// and does not hold up the others; so does one with a way resting, or with no place left for a guide
export const claimLink = async (limit, day = dayOf()) => (await q(`update pro_learned_links set state='making', tries=tries+1, updated_at=now() where id = (select id from pro_learned_links l
    where tenant_id=$1 and not exists (select 1 from pro_learned_days d where d.tenant_id=l.tenant_id and d.day=$5::date and (d.jobs >= $2 or coalesce((d.people->>l.user_id)::int, 0) >= $3))
    and (select count(*) from pro_learned_ways w where w.tenant_id=l.tenant_id and w.user_id=l.user_id and w.skill in (l.a, l.b) and w.removed_at is null and not w.paused) = 2
    and (select count(*) from pro_learned_ways w where w.tenant_id=l.tenant_id and w.user_id=l.user_id and w.removed_at is null and not w.paused) < $4 and tries < 3 and (state='found' or (state='making' and updated_at < now() - interval '10 minutes')) order by created_at limit 1 for update skip locked) returning *`, [T(), limit, shareOf(limit), ST.LIMITS.live, day]))[0] || null
// (tries: only while the claim that was given this count still holds it)
export const setLink = async (id, from, set, tries = null) => {
  const cols = Object.keys(set)
  return (await q(`update pro_learned_links set updated_at=now()${cols.map((k, i) => `, ${k}=$${i + 5}${k === 'checked' ? '::jsonb' : ''}`).join('')} where tenant_id=$1 and id=$2 and state=$3 and ($4::int is null or tries=$4) returning *`, [T(), id, from, tries, ...cols.map((k) => (k === 'checked' ? JSON.stringify(set[k]) : set[k]))]))[0] || null
}

// (one company) what has outlived the records' keeping: reads, the days' counts, cases no way took or that went to a company skill, cases of a way put
// away that long ago, and the words of guides never answered (the pair stays, so it is not proposed again)
export async function sweep() {
  const old = (at) => `${at} < now() - make_interval(days => coalesce((select retention_days from pro_model_retry_settings where tenant_id=$1), 90))`
  await q(`delete from pro_learned_reads where tenant_id=$1 and ${old('created_at')}`, [T()])
  await q(`delete from pro_learned_cases c where c.tenant_id=$1 and ((not exists (select 1 from pro_learned_ways w where w.tenant_id=c.tenant_id and w.skill=c.skill and w.user_id=c.user_id) and ${old('c.created_at')}) or exists (select 1 from pro_learned_ways w where w.tenant_id=c.tenant_id and w.skill=c.skill and w.user_id=c.user_id and w.removed_at is not null and ${old('w.removed_at')}))`, [T()])
  await q(`delete from pro_learned_days where tenant_id=$1 and ${old('day')}`, [T()])
  await q(`update pro_learned_links set state='expired', name=null, description=null, body=null, why=null, checked=null where tenant_id=$1 and state in ('ready','failed') and ${old('updated_at')}`, [T()])
  // (a guide whose keeping was cut short: it is there already, or it is offered again — keepNew goes on with a half-made one)
  await q(`update pro_learned_links l set updated_at=now(), skill=g.skill, state=case when g.skill is null then 'ready' else 'saved' end
    from pro_learned_links x left join pro_learned_ways g on g.tenant_id=x.tenant_id and g.user_id=x.user_id and g.links = array[x.a, x.b] and g.versions <> '[]'::jsonb
    where l.id=x.id and x.tenant_id=$1 and x.state='saved' and x.skill is null and x.updated_at < now() - interval '10 minutes'`, [T()])
  await findPairs()
}
