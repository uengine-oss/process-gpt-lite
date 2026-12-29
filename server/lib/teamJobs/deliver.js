// 정기 작업의 결과를 구독자에게 보낸다. 실행이 끝난 서버가 바로 보내고, 그때 못 보낸 것은 스위퍼가 하루 안에 보낸다.
// 한 실행은 한 구독에 한 번만 간다: 전달 줄(pro_job_deliveries 의 기본 키)과 구독자의 메시지를 한 트랜잭션에 넣는다 — 서버 둘이 같이 해도 하나만 남는다.
import { q, pool, eachTenant } from '../supa.js'
import { emit } from '../bus.js'
import { asUser, L } from '../lang.js'
import { mainThread, emitToRoom } from '../store.js'
import { notifyUser } from '../notify.js'
import { listOwn, subscriptionConversationId, scheduleConversationId, aside } from '../ownConversations.js'
import { orgOf, personName } from '../context/org.js'
import * as S from './store.js'
import * as SV from './service.js'
import { personalTools, wouldHaveRun, brief } from './rules.js'
import { measure } from './cost.js'

// 결과 파일의 한도: 앱 서버가 메모리에 한 벌만 올리고(구독자에게는 차례로 사본을 만든다) 넘는 것은 빼고 받는 사람에게 알린다
export const FILES = 10, FILE_MB = 30, ALL_MB = 60, MB = 1048576

// 그 실행이 올린 결과 파일의 사본을 받는 사람 것으로 만든다. 비공개 카드(메일 첨부 등)는 있다는 것도
// 알리지 않고 뺀다 — 원본 주소 · 경로는 주지 않는다. → {files, left: 한도를 넘거나 읽지 못해 뺀 수}
async function filesOf(run, provider) {
  const conv = run.content?.context?.conversationId || run.content?.conv
  if (!conv) return { files: [], left: 0 }
  const rows = await q(`select id, content from pro_messages where thread_id = $1 and role = 'agent' and kind = 'file' and created_at between $2 and $3::timestamptz + interval '1 minute'
      and (content->'context'->>'conversationId' = $4 or content->>'conv' = $4) order by created_at limit 200`, [run.thread_id, run.started_at, run.finished_at, conv])
  const open = rows.filter((r) => !r.content?.private && !r.content?.copyGone)
  if (!open.length) return { files: [], left: 0 }
  const [FC, AZ] = await Promise.all([import('../fileCards.js'), import('../artifactsZip.js')])
  const cards = await FC.cardsFor({ id: provider }, open.map((r) => r.id))
  const out = []
  let room = ALL_MB * MB
  for (const r of open) {
    if (out.length >= FILES) break
    try {
      const src = await FC.cardSource({ id: provider }, cards.get(String(r.id).toLowerCase()))
      const size = src && await AZ.sizeOf(src)
      if (!size || size > Math.min(FILE_MB * MB, room)) continue
      const parts = []
      for await (const c of await AZ.openOf(src, size)) parts.push(Buffer.from(c))
      out.push({ name: String(r.content.name || 'file'), type: r.content.type, buf: Buffer.concat(parts) })
      room -= size
    } catch (e) { console.warn('[team-jobs] file', e.message) }
  }
  return { files: out, left: open.length - out.length }
}
async function copyTo(userId, files) {
  const { publishBuffer } = await import('../office.js')
  const out = []
  for (const f of files) {
    try { const p = await publishBuffer(userId, f.name, f.buf); out.push({ name: f.name, url: p.url, ext: p.ext, ...(f.type ? { type: f.type } : {}) }) } catch (e) { console.warn('[team-jobs] file copy', e.message) }
  }
  return out
}

async function sendOne({ h, x, run, text, files, left, name }) {
  const conv = { conversationId: subscriptionConversationId(h.id, x.user_id), title: h.title, kind: 'subscription' }
  const [had] = await q('select 1 from pro_job_deliveries where run_id = $1 and sub_id = $2', [run.id, x.id])
  if (had) return false
  const copies = await copyTo(x.user_id, files)
  const lost = left + files.length - copies.length
  const body = lost ? `${text}\n\n${L(`결과 파일 ${lost}개는 한도(최대 ${FILES}개, 파일 하나당 ${FILE_MB}MB, 전체 ${ALL_MB}MB)를 넘었거나 파일을 읽지 못해 보내지 못했어요. 필요하면 이 작업을 공유한 ${name}님에게 파일을 보내 달라고 요청해 주세요.`, `Result files not sent: ${lost}. They were over the limit (${FILES} files, ${FILE_MB} MB each, ${ALL_MB} MB in all) or could not be read. If you need them, ask ${name}, who shares this task.`)}` : text
  // 구독자가 멈춘 자기 작업이 지난번에 센 뒤로 돌았을 때에만 한 번 아낀 것으로 센다
  let saved = false
  if (x.paused_schedule) {
    const [mine] = await q('select cron from pro_schedules where id = $1 and user_id::text = $2 and coalesce(paused, false)', [x.paused_schedule, x.user_id])
    const [last] = await q('select max(run_from) as at from pro_job_deliveries where sub_id = $1 and saved', [x.id])
    saved = !!mine && wouldHaveRun(mine.cron, last?.at || x.created_at, run.started_at)
  }
  const thread = (await mainThread(x.user_id)).id
  const c = await pool.connect()
  let sent = null
  try {
    await c.query('begin')
    // (구독이 그사이 끝났으면 보내지 않는다: 이 줄을 잡은 채로 넣는다)
    const live = (await c.query('select 1 from pro_job_subs s join pro_job_shares h on h.id = s.share_id where s.id = $1 and s.ended_at is null and h.state = \'on\' for share of s, h', [x.id])).rows.length
    const won = live && (await c.query(`insert into pro_job_deliveries (run_id, sub_id, share_id, tenant_id, saved, run_from, run_to) values ($1, $2, $3, $4, $5, $6, $7) on conflict do nothing returning run_id`,
      [run.id, x.id, h.id, S.T(), saved, run.started_at, run.finished_at])).rows.length
    if (won) {
      const put = async (role, kind, content, i) => (await c.query(`insert into pro_messages (thread_id, role, kind, content, created_at) values ($1, $2, $3, $4, clock_timestamp() + ($5 || ' milliseconds')::interval) returning *`, [thread, role, kind, content, i])).rows[0]
      const tag = aside(conv)
      sent = [await put('system', 'divider', { text: h.title, ...aside(conv, { named: true }) }, 0),
        await put('agent', 'text', { text: body, subscription: { share: h.id, provider: name }, ...tag }, 1)]
      for (const f of copies) sent.push(await put('agent', 'file', { ...f, ...tag }, sent.length))
      await c.query('update pro_job_deliveries set message_id = $3 where run_id = $1 and sub_id = $2', [run.id, x.id, sent[1].id])
      await c.query('update pro_threads set updated_at = now() where id = $1', [thread])
    }
    await c.query('commit')
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
  if (!sent) return false
  for (const m of sent) await emitToRoom(x.user_id, thread, 'message', m)
  await listOwn(x.user_id, conv, L(`${name}님이 공유하는 정기 작업`, `A scheduled task ${name} shares`), text).catch((e) => console.warn('[team-jobs] list', e.message))
  emit(x.user_id, 'team-jobs', {})
  // 홈에는 작업마다 최신 결과 하나만 남긴다
  const url = SV.subUrl(h.id, x.user_id)
  await q(`update notifications set is_checked = true where tenant_id = $1 and user_id = $2 and url = $3 and type = 'job_result' and coalesce(is_checked, false) = false`, [S.T(), x.user_id, url])
  await notifyUser(x.user_id, { type: 'job_result', title: h.title, text: brief(text, 300), url })
  return true
}

/** 이 실행의 결과를 지금 구독자들에게 보낸다 → 보낸 수. 권한은 보낼 때마다 다시 본다 */
export async function deliver(scheduleId, runId) {
  const had = await S.shareOf(scheduleId)
  if (!had) return 0
  const h = await SV.settle(had.id)
  if (!h) return 0
  // 알릴 것이 없던 실행도 본다: 개인 자료를 읽기 시작한 작업은 결과가 나오기 전에 멈춘다
  const [ran] = await q(`select result from pro_mission_runs where id = $1 and schedule_id = $2 and status = 'done' and trigger in ('cron', 'retry') and started_at >= $3`, [runId, scheduleId, h.open_from])
  if (!ran) return 0
  const [run] = await S.resultsOf(scheduleId, { since: h.open_from, runId })
  if (personalTools(S.toolsOf(run || ran), await SV.personalNames()).length) { await SV.hold(h, 'personal'); return 0 }
  if (!run || !S.toolsKnown(run)) return 0
  const text = SV.clean(run.content?.text)
  const subs = (await S.subsOf([h.id])).filter((x) => new Date(x.created_at) <= new Date(run.finished_at || run.started_at))
  if (!text || !subs.length) return 0
  const org = await orgOf(S.T())
  const { files, left } = await filesOf(run, h.user_id)
  let n = 0
  for (const x of subs) {
    if (!SV.canSee({ org, id: x.user_id }, h)) continue
    try { if (await asUser(x.user_id, () => sendOne({ h, x, run, text, files, left, name: personName(org, h.user_id) }))) n++ } catch (e) { console.warn('[team-jobs] deliver', e.message) }
  }
  return n
}

// 정해진 때의 실행이 끝난 뒤(lib/missions.js): 보내고, 비슷한 일이 있는지 본다
export async function afterRun(scheduleId, runId) {
  await deliver(scheduleId, runId)
  const [run] = await S.resultsOf(scheduleId, { since: new Date(0), runId })
  if (run) await (await import('./offers.js')).look(scheduleId)
}

// 하루 안에 보내지 못한 것, 바뀐 사정, 비용
export async function sweep() {
  for (const { id } of await q(`select id from pro_job_shares where tenant_id = $1 and state <> 'ended'`, [S.T()])) await SV.settle(id).catch((e) => console.warn('[team-jobs] settle', e.message))
  const late = await q(`select distinct r.id, r.schedule_id, r.started_at from pro_job_shares h join pro_mission_runs r on r.schedule_id = h.schedule_id and r.status = 'done' and r.trigger in ('cron', 'retry') and r.result ? 'said' and r.result ? 'tools'
        and r.started_at >= h.open_from and r.finished_at between now() - interval '1 day' and now() - interval '1 minute'
      join pro_job_subs x on x.share_id = h.id and x.ended_at is null and x.created_at <= r.finished_at
      where h.tenant_id = $1 and h.state = 'on' and not exists (select 1 from pro_job_deliveries d where d.run_id = r.id and d.sub_id = x.id) order by r.started_at limit 50`, [S.T()])
  for (const r of late) await deliver(r.schedule_id, r.id).catch((e) => console.warn('[team-jobs] late', e.message))
}
// 판정의 답과 하루 수는 다시 쓰지 않을 만큼 지나면 지운다(전달 기록은 기여의 근거라 공유와 함께 남는다)
export async function tidy() {
  await q(`delete from pro_job_matches where at < now() - interval '180 days'`)
  await q(`delete from pro_job_judge_days where day < current_date - 30`)
}
// 서버가 여럿이면 잠금을 잡은 하나만 돈다(겹쳐 돌아도 결과는 같다: 같은 조회를 되풀이하지 않으려는 것)
export async function sweepAll() {
  const c = await pool.connect()
  try {
    if (!(await c.query('select pg_try_advisory_lock(hashtext($1)) as ok', ['pro-team-jobs-sweep'])).rows[0]?.ok) return
    try { await sweepOnce() } finally { await c.query('select pg_advisory_unlock(hashtext($1))', ['pro-team-jobs-sweep']) }
  } finally { c.release() }
}
async function sweepOnce() {
  await eachTenant(() => sweep().catch((e) => console.warn('[team-jobs] sweep', e.message)))
  await tidy().catch((e) => console.warn('[team-jobs] tidy', e.message))
  await measure().catch((e) => console.warn('[team-jobs] cost', e.message))
}
