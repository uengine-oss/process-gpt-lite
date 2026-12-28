// 정기 작업 나누기: 제공 · 구독 · 주기 변경 요청 · 팀 보드 (change team-shared-jobs, spec shared-team-jobs).
//   · 제공 · 구독 · 내 작업 멈춤은 본인이 누를 때만 일어난다.
//   · 보는 사람이 범위 밖이면 있다는 것도 알리지 않는다(404). 범위는 부를 때마다 조직도로 다시 본다.
//   · 구독자에게 가는 것은 결과 글과 결과 파일뿐이다. 할 일 원문 · 다른 대화 · 로그인 · 경로는 가지 않는다(clean).
//   · 새 엔진도 실행 기록도 없다: 있던 예약이 한 번 돌고, 그 결과를 읽어 나눈다(deliver.js).
import { config } from '../../config.js'
import { q, pool } from '../supa.js'
import { L, asUser } from '../lang.js'
import { notifyUser } from '../notify.js'
import { emit } from '../bus.js'
import { orgOf, relation, personName, teamName, peopleInScope } from '../context/org.js'
import { fingerprint, workOf } from '../scheduleLogins.js'
import { nextRun, changeCron, ontoTimer } from '../scheduler.js'
import { subscriptionConversationId } from '../ownConversations.js'
import { cleanShared } from '../hidePaths.js'
import { creditsOf } from '../plans/catalog.js'
import * as S from './store.js'
import * as J from './judge.js'
import { REACHES, inReach, whyNot, personalTools, validCron, contribution, clip } from './rules.js'

const { JobError } = S
const gone = () => new JobError(404, 'gone', L('공유한 작업을 찾지 못했어요. 팀 화면에서 볼 수 있는 작업을 확인해 주세요.', "Not found. Sharing ended, or it isn't open to you."))
export const TEAM_URL = '/team-activity'
export const shareUrl = (id) => `${TEAM_URL}?job=${id}`
export const subUrl = (shareId, userId) => `/chat/c/${subscriptionConversationId(shareId, userId)}`

// 나눌 수 없는 까닭의 말
export const WHY = {
  process: () => L('업무를 시작하기만 하는 작업이라 공유할 결과 글이 없어요.', 'This task starts a process, so there is no result text to share.'),
  timer: () => L('회사 업무가 자동으로 시작되도록 정한 예약이라 공유할 수 없어요.', "This is a timer on the company process map and can't be shared."),
  once: () => L('한 번만 실행하는 작업이라 공유할 수 없어요.', 'This task runs only once.'),
  project: () => L('결과를 프로젝트에 올리는 작업이라 여기서는 공유할 수 없어요. 프로젝트 구성원은 그곳에서 결과를 볼 수 있어요.', "This task posts to a project, so it can't be shared here."),
  account: () => L('내 계정으로 사이트에 로그인하는 작업이라 나만 볼 자료가 결과에 섞일 수 있어 공유할 수 없어요.', "This task signs in with your account, so it can't be shared."),
  personal: () => L('메일·일정 같은 개인 자료를 읽는 작업으로 보여 공유할 수 없어요.', "This task seems to read your personal account or data, so it can't be shared."),
  used: () => L('최근 다섯 번 실행 중 내 메일이나 연결한 개인 계정의 자료를 읽은 적이 있어 공유할 수 없어요. 개인 자료를 읽지 않도록 작업을 고친 뒤 다섯 번 실행하고 다시 시도해 주세요.', "One of the last five runs read your mail or another personal account, so this task can't be shared. Change the task so it doesn't, let it run five times, then try again."),
  unchecked: () => L('개인 자료를 읽는 작업인지 지금 확인하지 못해 공유하지 않았어요. 잠시 뒤에 다시 눌러 주세요.', "We couldn't check whether this task reads personal data, so it wasn't shared. Try again in a moment."),
  paused: () => L('일시정지한 작업이에요. 다시 시작한 뒤에 공유해 주세요.', 'This task is paused. Turn it back on, then share it.'),
}
const refuse = (why) => new JobError(409, why, WHY[why]())

// 개인 계정의 도구 이름: 연결(구글 · 슬랙 · 깃허브 · 노션)과 메일. 브라우저와 유튜브 검색은 공개 자료다(로그인은 whyNot 의 account 가 본다)
let names = null
export async function personalNames() {
  if (names) return names
  const [{ CONNECTORS }, { MAIL_TOOL }] = await Promise.all([import('../../mcp/connectors.js'), import('../../mcp/mail.js')])
  names = [...CONNECTORS.filter((c) => !['browser', 'youtube'].includes(c.name)).flatMap((c) => c.tools.map((t) => t.name)), MAIL_TOOL].filter(Boolean)
  return names
}
export const clean = (text) => cleanShared(String(text || '')).trim()

// 이 예약을 지금 공유할 수 있나: 정해진 규칙 → 최근 실행이 쓴 도구 → (check 면) 모델 판정
export async function eligible(s, { check = false, call } = {}) {
  const why = whyNot(s, { room: await S.roomOf(s) }) || (s.paused ? 'paused' : null)
  if (why) return why
  const runs = await q(`select r.result, m.content from pro_mission_runs r left join pro_messages m on m.id::text = r.result->>'said' where r.schedule_id = $1 order by r.started_at desc limit 5`, [s.id])
  if (personalTools(runs.flatMap(S.toolsOf), await personalNames()).length) return 'used'
  if (!check) return null
  const p = await J.isPersonal(s.user_id, { name: s.name, work: workOf(s), params: s.skill ? { skill: s.skill, ...s.params } : s.params }, { call })
  return p === null ? 'unchecked' : p ? 'personal' : null
}

// ── 보기 ──────────────────────────────────────────────────────────────
export const viewerOf = async (me) => ({ org: await orgOf(S.T()), id: String(me.id) })
export const canSee = (v, h) => h.user_id === v.id || inReach(relation(v.org, v.id, h.user_id), h.reach)
// 제공자가 아직 회사 사람인가
export const providerHere = (org, h) => org.people.has(h.user_id)
const iso = (t) => (t ? new Date(t).toISOString() : null)

// 나누는 결과의 모양. 개인 도구를 쓴 실행의 결과는 보이지 않는다
export async function resultOut(run, { full = false } = {}) {
  if (!run || !S.toolsKnown(run) || personalTools(S.toolsOf(run), await personalNames()).length) return null
  const text = clean(run.content?.text)
  return text ? { id: run.id, at: iso(run.finished_at || run.started_at), text: full ? text : clip(text, 220) } : null
}

function giveOf(c) {
  return { subscribers: c.subscribers, delivered: c.delivered, saved_runs: c.saved_runs, saved_credits: creditsOf(c.saved_usd), unmeasured: c.unmeasured }
}
async function shareOut(v, h, { subs, rows, asks, full = false }) {
  const mine = h.user_id === v.id
  const own = subs.find((x) => x.user_id === v.id)
  const kept = own?.paused_schedule ? await S.ownSchedule(v.id, own.paused_schedule) : null
  const live = h.state === 'on' && h.s
  const [run] = live ? await S.resultsOf(h.schedule_id, { since: h.open_from, limit: 1 }) : []
  const [last] = live ? await q('select status from pro_mission_runs where schedule_id = $1 order by started_at desc limit 1', [h.schedule_id]) : []
  return {
    id: h.id, title: h.title, about: h.about, reach: h.reach, state: h.state, reason: h.reason || null, since: iso(h.created_at), mine,
    provider: { id: h.user_id, name: personName(v.org, h.user_id), team: teamName(v.org, h.user_id) },
    cron: h.s?.cron || null, paused: !!h.s?.paused, next_run: live && !h.s.paused ? iso(nextRun(h.s.cron)) : null, last_failed: last?.status === 'failed',
    local: h.s?.agent?.orch === 'cliagents', last: await resultOut(run, { full }),
    give: giveOf(contribution({ subscribers: subs.length, rows })),
    ...(mine ? { schedule_id: h.schedule_id, subscribers: subs.map((x) => ({ id: x.user_id, name: personName(v.org, x.user_id) })) } : {}),
    subscribed: own ? { since: iso(own.created_at), paused_schedule: kept?.paused ? kept.id : null, paused_name: kept?.paused ? kept.name : null, url: subUrl(h.id, v.id) } : null,
    asks: asks.filter((a) => mine || a.user_id === v.id).map((a) => ({ id: a.id, cron: a.cron, at: iso(a.created_at), mine: a.user_id === v.id, name: personName(v.org, a.user_id) })),
  }
}
async function withRows(v, list, opts) {
  const ids = list.map((h) => h.id)
  const [subs, rows, asks] = await Promise.all([S.subsOf(ids), S.deliveriesOf(ids), S.asksOf(ids)])
  return Promise.all(list.map((h) => shareOut(v, h, { ...opts, subs: subs.filter((x) => x.share_id === h.id), rows: rows.filter((x) => x.share_id === h.id), asks: asks.filter((x) => x.share_id === h.id) })))
}

// 팀 보드: 이 범위의 사람이 나누는 작업(보는 사람에게 열린 것만) + 내가 나누는 것 · 구독한 것 + 사람마다의 기여
export async function board(me, scope = 'team') {
  if (!REACHES.includes(scope)) throw new JobError(400, 'scope', `scope: ${REACHES.join('|')}`)
  const v = await viewerOf(me)
  const inOrg = v.org.people.has(v.id)
  const all = (await S.shares()).filter((h) => canSee(v, h))
  const subs = await S.subsOf(all.map((h) => h.id))
  const people = new Set(peopleInScope(v.org, v.id, scope).map((p) => String(p.id)))
  const list = all.filter((h) => h.user_id === v.id || people.has(h.user_id) || subs.some((x) => x.share_id === h.id && x.user_id === v.id))
  const jobs = await withRows(v, list)
  jobs.sort((a, b) => Number(!!b.asks.length && b.mine) - Number(!!a.asks.length && a.mine) || String(b.last?.at || '').localeCompare(String(a.last?.at || '')) || b.since.localeCompare(a.since))
  const givers = new Map()
  for (const j of jobs) {
    const g = givers.get(j.provider.id) || { ...j.provider, jobs: 0, subscribers: 0, delivered: 0, saved_runs: 0, saved_credits: 0, unmeasured: 0 }
    g.jobs++
    for (const k of ['subscribers', 'delivered', 'saved_runs', 'saved_credits', 'unmeasured']) g[k] += j.give[k]
    givers.set(j.provider.id, g)
  }
  const offers = await import('./offers.js').then((O) => O.openOffers(me)).catch((e) => { console.warn('[team-jobs] offers', e.message); return [] })
  return { scope, in_org: inOrg, jobs, givers: [...givers.values()], offers }
}

async function seen(me, id) {
  const v = await viewerOf(me)
  const h = await S.shareById(id)
  if (!h || h.state === 'ended' || !canSee(v, h)) throw gone()
  return { v, h }
}
export async function detail(me, id) {
  const { v, h } = await seen(me, id)
  const [out] = await withRows(v, [h], { full: true })
  const runs = h.state === 'on' && h.s ? await S.resultsOf(h.schedule_id, { since: h.open_from, limit: 5 }) : []
  out.results = (await Promise.all(runs.map((r) => resultOut(r, { full: true })))).filter(Boolean)
  // 구독하면서 멈출 수 있는 내 예약(돌고 있는 것) — 판정이 같은 일이라고 한 것이 먼저
  if (!out.mine) {
    const mine = (await q(`select id, name, cron from pro_schedules where user_id::text = $1 and coalesce(tenant_id, $2) = $2 and not coalesce(paused, false) and process_id is null and not (coalesce(state, '{}'::jsonb) ? 'once') order by created_at desc`, [v.id, S.T()]))
    const like = new Set((await q(`select schedule_id::text as id from pro_job_offers where tenant_id = $1 and user_id = $2 and other_key = $3`, [S.T(), v.id, String(h.schedule_id)])).map((r) => r.id))
    out.my_tasks = mine.map((s) => ({ id: s.id, name: s.name, cron: s.cron, like: like.has(String(s.id)) })).sort((a, b) => Number(b.like) - Number(a.like))
  }
  return out
}

// 내 예약의 나누기 상태(예약 상세 · 제안 카드)
export async function ofSchedule(me, scheduleId) {
  const s = await S.ownSchedule(me.id, scheduleId)
  if (!s) throw gone()
  const h = await S.shareOf(s.id)
  if (h) return { share: (await withRows(await viewerOf(me), [h]))[0] }
  const why = await eligible(s)
  const v = await viewerOf(me)
  return { share: null, name: s.name, can: !why && v.org.people.has(v.id), why: why ? WHY[why]() : v.org.people.has(v.id) ? null : L('조직도에 등록되어 있지 않아 공유할 수 없어요. 관리자에게 등록을 요청해 주세요.', "You're not in the org chart, so you can't share.") }
}

// ── 제공 ──────────────────────────────────────────────────────────────
const reachOf = (r) => { if (!REACHES.includes(r)) throw new JobError(400, 'reach', L('공개 범위를 골라 주세요.', 'Choose who to share with.')); return r }
export async function share(me, { scheduleId, reach = 'team', title, about } = {}, { call } = {}) {
  reachOf(reach)
  const s = await S.ownSchedule(me.id, scheduleId)
  if (!s) throw gone()
  const v = await viewerOf(me)
  if (!v.org.people.has(v.id)) throw new JobError(409, 'org', L('조직도에 등록되어 있지 않아 공유할 수 없어요. 관리자에게 등록을 요청해 주세요.', "You're not in the org chart, so you can't share."))
  const name = clip(clean(title || s.name), 80)
  if (!name) throw new JobError(400, 'title', L('작업 이름을 적어 주세요.', 'Enter a name for the task.'))
  const why = await eligible(s, { check: true, call })
  if (why) throw refuse(why)
  const [h] = await q(`insert into pro_job_shares (tenant_id, schedule_id, user_id, reach, title, about, fp) select $1, s.id, $3, $4, $5, $6, $7 from pro_schedules s where s.id = $2 and not coalesce(s.paused, false)
      on conflict (schedule_id) where state <> 'ended' do nothing returning id`, [S.T(), s.id, v.id, reach, name, clip(clean(about), 160), fingerprint(s)])
  if (!h) { const was = await S.shareOf(s.id); if (!was) throw gone(); return detail(me, was.id) }
  await q(`update pro_job_offers set state = 'done' where tenant_id = $1 and user_id = $2 and schedule_id = $3 and kind = 'share' and state = 'shown'`, [S.T(), v.id, s.id])
  changed(v.org)
  return detail(me, h.id)
}
const ownShare = async (me, id) => { const h = await S.shareById(id); if (!h || h.user_id !== String(me.id) || h.state === 'ended') throw gone(); return h }
export async function edit(me, id, { reach, title, about } = {}) {
  const h = await ownShare(me, id)
  const name = title === undefined ? h.title : clip(clean(title), 80)
  if (!name) throw new JobError(400, 'title', L('작업 이름을 적어 주세요.', 'Enter a name for the task.'))
  await q(`update pro_job_shares set reach = $2, title = $3, about = $4 where id = $1 and state <> 'ended'`, [id, reach === undefined ? h.reach : reachOf(reach), name, about === undefined ? h.about : clip(clean(about), 160)])
  await settle(id)
  changed((await viewerOf(me)).org)
  return detail(me, id)
}
// 멈춘 나누기를 다시: 바뀐 내용으로 다시 확인한다. 이제부터 시작하는 실행만 나간다(멈춘 동안의 결과는 확인받은 적이 없다)
export async function resume(me, id, { call } = {}) {
  const h = await ownShare(me, id)
  if (!h.s) throw gone()
  const s = await S.ownSchedule(me.id, h.schedule_id)
  const why = await eligible(s, { check: true, call })
  if (why) throw refuse(why)
  const [won] = await q(`update pro_job_shares set state = 'on', reason = null, fp = $2, open_from = now() where id = $1 and state = 'held' returning id`, [id, fingerprint(s)])
  if (won) await news(h, await S.subsOf([h.id]), 'back')
  return detail(me, id)
}
export async function stop(me, id) {
  const h = await ownShare(me, id)
  await end(h, 'provider')
  return { ok: true }
}

async function together(fn) {
  const c = await pool.connect()
  try { await c.query('begin'); const r = await fn(c); await c.query('commit'); return r } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}
// ── 구독 ──────────────────────────────────────────────────────────────
export async function subscribe(me, id, { pauseSchedule = null } = {}) {
  const { v, h } = await seen(me, id)
  if (h.user_id === v.id) throw new JobError(409, 'own', L('내가 공유한 작업은 구독할 수 없어요. 다른 사람이 공유한 작업을 골라 주세요.', "You can't subscribe to a task you share. Pick one someone else shares."))
  if (h.state !== 'on') throw new JobError(409, 'held', L('공유한 사람의 확인이 끝나면 구독할 수 있어요. 확인이 끝난 뒤 다시 시도해 주세요.', "You can subscribe once the person who shares it has checked it. Try again after that."))
  let mine = null
  if (pauseSchedule) { mine = await S.ownSchedule(v.id, pauseSchedule); if (!mine) throw gone() }
  // 구독과 내 작업 멈춤은 함께 되거나 함께 안 된다: 멈추기만 하고 끝나면 「다시 시작」할 자리가 없다
  const stopped = await together(async (c) => {
    // (공유 줄을 잡고 다시 본다: 그사이 끝난 공유에 구독이 남지 않게)
    if (!(await c.query(`select 1 from pro_job_shares where id = $1 and state = 'on' for share`, [h.id])).rows.length) throw gone()
    await c.query(`insert into pro_job_subs (tenant_id, share_id, user_id) values ($1, $2, $3) on conflict (share_id, user_id) where ended_at is null do nothing`, [S.T(), h.id, v.id])
    if (!mine) return false
    // (이미 멈춰 둔 작업은 이 구독이 멈춘 것이 아니다 — 끊을 때 다시 켜지 않고, 아낀 것으로도 세지 않는다)
    const p = (await c.query('update pro_schedules set paused = true where id = $1 and user_id::text = $2 and not coalesce(paused, false) returning id', [mine.id, v.id])).rows[0]
    if (p) await c.query('update pro_job_subs set paused_schedule = $3 where share_id = $1 and user_id = $2 and ended_at is null', [h.id, v.id, mine.id])
    return !!p
  })
  if (stopped) { ontoTimer(mine.id); await settleOfSchedule(mine.id) }
  await q(`update pro_job_offers set state = 'done' where tenant_id = $1 and user_id = $2 and other_key = $3 and state = 'shown'`, [S.T(), v.id, String(h.schedule_id)])
  emit(h.user_id, 'team-jobs', {}); emit(v.id, 'team-jobs', {})
  return detail(me, id)
}
// 구독은 그대로 두고 내 작업만 다시 켠다(제공자가 멈췄거나 확인하는 동안에도 내 일이 비지 않게)
export async function resumeMine(me, id) {
  if (!S.isId(id)) throw gone()
  const [x] = await q(`select * from pro_job_subs where tenant_id = $1 and share_id = $2 and user_id = $3 and paused_schedule is not null order by (ended_at is null) desc, created_at desc limit 1`, [S.T(), id, String(me.id)])
  if (!x) throw gone()
  const resumed = await turnOn(me.id, x.paused_schedule)
  await q('update pro_job_subs set paused_schedule = null where id = $1', [x.id])
  emit(String(me.id), 'team-jobs', {})
  return { ok: true, resumed }
}
const turnOn = async (userId, scheduleId) => {
  if (!scheduleId) return false
  const [s] = await q(`update pro_schedules set paused = false where id = $1 and user_id::text = $2 and coalesce(paused, false) returning id`, [scheduleId, String(userId)])
  if (s) { ontoTimer(s.id); await settleOfSchedule(s.id) }
  return !!s
}
// 끊기. 범위에서 빠졌거나 나누기가 끝난 뒤에도 내 작업은 다시 켤 수 있다
export async function unsubscribe(me, id, { resumeMine = false } = {}) {
  if (!S.isId(id)) throw gone()
  const [x] = await q(`select * from pro_job_subs where tenant_id = $1 and share_id = $2 and user_id = $3 order by (ended_at is null) desc, created_at desc limit 1`, [S.T(), id, String(me.id)])
  if (!x) throw gone()
  // 끊기와 내 작업 켜기는 함께 되거나 함께 안 된다
  const resumed = await together(async (c) => {
    await c.query(`update pro_job_subs set ended_at = now(), reason = 'subscriber' where id = $1 and ended_at is null`, [x.id])
    await c.query(`update pro_job_asks set state = 'void', decided_at = now() where share_id = $1 and user_id = $2 and state = 'asked'`, [id, String(me.id)])
    if (!resumeMine || !x.paused_schedule) return false
    return !!(await c.query('update pro_schedules set paused = false where id = $1 and user_id::text = $2 and coalesce(paused, false) returning id', [x.paused_schedule, String(me.id)])).rows.length
  })
  if (resumed) { ontoTimer(x.paused_schedule); await settleOfSchedule(x.paused_schedule) }
  const h = await S.shareById(id)
  if (h) emit(h.user_id, 'team-jobs', {})
  emit(String(me.id), 'team-jobs', {})
  return { ok: true, resumed }
}
// 끝난 구독 때문에 멈춰 있는 내 작업(팀 보드 · 알림에서 다시 켠다). 이제 볼 수 없는 공유의 이름은 주지 않는다
export async function waitingMine(me) {
  const v = await viewerOf(me)
  return (await waitingRows(me)).map(({ owner, reach, ...w }) => (canSee(v, { user_id: owner, reach }) ? w : { ...w, title: null }))
}
const waitingRows = (me) => q(`select distinct on (s.id) x.share_id, s.id as schedule_id, s.name, h.title, h.user_id as owner, h.reach from pro_job_subs x join pro_job_shares h on h.id = x.share_id join pro_schedules s on s.id = x.paused_schedule
    where x.tenant_id = $1 and x.user_id = $2 and coalesce(s.paused, false) and (x.ended_at is not null and x.reason <> 'subscriber' or x.ended_at is null and (h.state = 'held' or h.told_paused))
      and not exists (select 1 from pro_job_subs y join pro_job_shares g on g.id = y.share_id where y.paused_schedule = s.id and y.ended_at is null and g.state = 'on' and not g.told_paused)
    order by s.id, x.created_at desc`, [S.T(), String(me.id)])

// ── 주기 변경 요청 ─────────────────────────────────────────────────────
export async function ask(me, id, { cron } = {}) {
  const { v, h } = await seen(me, id)
  const [x] = await S.subsOf([h.id]).then((r) => r.filter((y) => y.user_id === v.id))
  if (!x) throw new JobError(409, 'not_subscribed', L('구독한 뒤에 실행 주기 변경을 요청할 수 있어요.', 'Subscribe first, then ask.'))
  const want = String(cron || '').trim().replace(/\s+/g, ' ')
  if (!validCron(want)) throw new JobError(400, 'cron', L('선택한 실행 주기를 확인하지 못했어요. 다시 골라 주세요.', 'Choose the schedule again.'))
  if (want === h.s?.cron) throw new JobError(409, 'same', L('현재와 같은 실행 주기예요. 다른 주기를 골라 주세요.', "That's the current schedule."))
  await q(`insert into pro_job_asks (tenant_id, share_id, user_id, cron, cron_from) values ($1, $2, $3, $4, $5) on conflict (share_id, user_id) where state = 'asked' do update set cron = excluded.cron, cron_from = excluded.cron_from, created_at = now()`, [S.T(), h.id, v.id, want, h.s.cron])
  await tell(h.user_id, () => ({ type: 'job_ask', title: L(`실행 주기 변경 요청 · ${h.title}`, `Schedule change request · ${h.title}`),
    text: L(`${personName(v.org, v.id)}님이 실행 주기를 바꿔 달라고 요청했어요.`, `${personName(v.org, v.id)} asked to change how often it runs.`), url: shareUrl(h.id) }))
  emit(h.user_id, 'team-jobs', {})
  return detail(me, id)
}
export async function decide(me, askId, { accept } = {}, { change = changeCron } = {}) {
  if (!S.isId(askId) || typeof accept !== 'boolean') throw gone()
  const [a] = await q('select a.* from pro_job_asks a where a.tenant_id = $1 and a.id = $2', [S.T(), askId])
  if (!a) throw gone()
  const h = await ownShare(me, a.share_id)
  if (!h.s) throw gone()
  await settle(h.id) // (범위에서 빠진 사람의 요청이면 여기서 닫혀 아래에서 409 가 된다)
  // 답 · 예약의 주기 · 그 시각에 부르는 pg_cron 등록이 한 트랜잭션이다: 중간에 실패하면 모두 전과 같고 요청이 남아 다시 수락할 수 있다
  const moved = await together(async (c) => {
    const won = (await c.query(`update pro_job_asks set state = $2, decided_at = now() where id = $1 and state = 'asked' returning id`, [a.id, accept ? 'accepted' : 'declined'])).rows.length
    if (!won) throw new JobError(409, 'answered', L('다른 화면에서 이미 답한 요청이에요. 다시 열어 확인해 주세요.', 'This request was already answered.'))
    if (!accept) return false
    // 요청한 때의 주기에서만 바꾼다. 그사이 바뀐 주기를 옛 주기를 보고 한 요청으로 덮지 않고, 그 요청은 닫는다
    if (!(await change(me.id, h.schedule_id, a.cron, a.cron_from, async (sql, p) => (await c.query(sql, p)).rows))) { await c.query(`update pro_job_asks set state = 'void' where id = $1`, [a.id]); return true }
    // 남은 다른 사람의 요청은 지난 주기를 보고 한 것이다: 닫는다. 새 주기는 구독자 모두에게 알리므로 다시 요청할 수 있다
    await c.query(`update pro_job_asks set state = 'void', decided_at = now() where share_id = $1 and state = 'asked'`, [h.id])
    return false
  })
  if (moved) { emit(h.user_id, 'team-jobs', {}); emit(a.user_id, 'team-jobs', {}); throw new JobError(409, 'moved', L('그사이 작업이 바뀌었어요. 다시 열어 주세요.', 'The task changed meanwhile. Open it again.')) }
  const v = await viewerOf(me)
  const subs = await S.subsOf([h.id])
  for (const x of subs) emit(x.user_id, 'team-jobs', {})
  for (const x of accept ? subs : subs.filter((y) => y.user_id === a.user_id)) {
    if (!canSee({ org: v.org, id: x.user_id }, h)) continue
    await tell(x.user_id, () => ({ type: 'job_news', title: h.title, text: accept ? L('실행 주기가 바뀌었어요. 이제 새 주기로 결과를 받아요.', 'The schedule changed. You now get results on the new schedule.')
      : L('공유한 사람이 실행 주기 변경 요청을 거절했어요. 현재 주기대로 결과를 받아요.', 'The person who shares it declined the new schedule. You get results on the current one.'), url: shareUrl(h.id) }))
  }
  return detail(me, h.id)
}

// ── 바뀐 것을 맞추기 ───────────────────────────────────────────────────
const tell = (userId, make) => asUser(userId, () => notifyUser(userId, make())).catch((e) => console.warn('[team-jobs] notify', e.message))
const changed = (org) => { for (const p of org.people.keys()) emit(p, 'team-jobs', {}) }
const mineAgain = (x) => (x.paused_schedule ? L(' 일시정지해 둔 내 작업은 팀 화면에서 다시 시작할 수 있어요.', ' You can turn your paused task back on in Team.') : '')
const NEWS = {
  ended: (h, x) => L(`「${h.title}」 공유가 끝났어요. 받은 결과는 남아 있어요.`, `Sharing of "${h.title}" ended. Results you received stay.`) + mineAgain(x),
  held: (h, x) => L(`「${h.title}」의 내용이 바뀌어 공유한 사람의 확인이 필요해요. 확인할 때까지 새 결과가 오지 않아요.`, `"${h.title}" changed, so the person who shares it needs to check it. No new results until then.`) + mineAgain(x),
  paused: (h, x) => L(`공유한 사람이 「${h.title}」 작업을 일시정지했어요. 다시 시작할 때까지 새 결과가 오지 않아요.`, `"${h.title}" was paused by the person who shares it. No new results until it starts again.`) + mineAgain(x),
  back: (h) => L(`「${h.title}」 작업이 다시 시작됐어요.`, `"${h.title}" is running again.`),
}
async function news(h, subs, kind) {
  for (const x of subs) { emit(x.user_id, 'team-jobs', {}); await tell(x.user_id, () => ({ type: 'job_news', title: h.title, text: NEWS[kind](h, x), url: TEAM_URL })) }
}
// 나누기를 끝낸다: 살아 있던 구독과 요청도 함께(한 트랜잭션) 끝난다. 상태를 바꾼 쪽만 알린다
async function end(h, reason) {
  const subs = await together(async (c) => {
    if (!(await c.query(`update pro_job_shares set state = 'ended', reason = $2, ended_at = now() where id = $1 and state <> 'ended' returning id`, [h.id, reason])).rows.length) return null
    await c.query(`update pro_job_asks set state = 'void', decided_at = now() where share_id = $1 and state = 'asked'`, [h.id])
    return (await c.query('update pro_job_subs set ended_at = now(), reason = $2 where share_id = $1 and ended_at is null returning *', [h.id, `share_${reason}`])).rows
  })
  if (!subs) return false
  await news(h, subs, 'ended')
  changed(await orgOf(S.T()))
  return true
}
export async function hold(h, reason) {
  if (!(await S.setState(h.id, ['on'], 'held', reason))) return false
  emit(h.user_id, 'team-jobs', {})
  await tell(h.user_id, () => ({ type: 'job_news', title: L(`공유를 일시정지했어요 · ${h.title}`, `Sharing paused · ${h.title}`), text: reason === 'changed'
    ? L('작업 내용이 바뀌었어요. 팀 화면에서 확인하면 공유를 다시 시작해요.', 'The task changed. Check it in Team to share it again.')
    : L('이번 실행에서 내 개인 계정의 자료를 읽어 구독자에게 결과를 보내지 않았어요. 팀 화면에서 확인해 주세요.', 'This run read data from your personal account, so its result was not sent. Check it in Team.'), url: shareUrl(h.id) }))
  await news(h, await S.subsOf([h.id]), 'held')
  return true
}
// 제공 하나를 지금 사정에 맞춘다: 예약이 지워졌나 · 제공자가 떠났나 · 하는 일이 바뀌었나 · 멈췄나 · 구독자가 범위 밖으로 나갔나. 여러 번 불러도 같다
export async function settle(id) {
  const h = await S.shareById(id)
  if (!h || h.state === 'ended') return null
  const org = await orgOf(S.T())
  if (!org.people.size) return h.state === 'on' && h.s ? h : null   // 조직도를 읽지 못한 때에 모두 끝내지 않는다(보낼 때는 canSee 가 막는다)
  if (!h.s) { await end(h, 'deleted'); return null }
  if (!providerHere(org, h)) { await end(h, 'left'); return null }
  for (const x of await S.subsOf([h.id])) {
    if (canSee({ org, id: x.user_id }, h)) continue
    const out = await together(async (c) => {
      await c.query(`update pro_job_asks set state = 'void', decided_at = now() where share_id = $1 and user_id = $2 and state = 'asked'`, [h.id, x.user_id])
      return (await c.query(`update pro_job_subs set ended_at = now(), reason = 'reach' where id = $1 and ended_at is null returning id`, [x.id])).rows.length
    })
    if (!out) continue
    await news(h, [x], 'ended')
  }
  if (h.state === 'on' && (fingerprint(h.s) !== h.fp || whyNot(h.s, { room: await S.roomOf(h.s) }))) { await hold(h, 'changed'); return null }
  const paused = !!h.s.paused
  if (paused !== h.told_paused) {
    const [won] = await q('update pro_job_shares set told_paused = $2 where id = $1 and told_paused <> $2 returning id', [h.id, paused])
    if (won && h.state === 'on') await news(h, await S.subsOf([h.id]), paused ? 'paused' : 'back')
  }
  return h.state === 'on' ? h : null
}
export async function settleOfSchedule(scheduleId) {
  const [h] = await q(`select id from pro_job_shares where tenant_id = $1 and schedule_id::text = $2 and state <> 'ended'`, [S.T(), String(scheduleId)])
  if (h) await settle(h.id)
}
