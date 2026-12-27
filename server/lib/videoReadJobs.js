// Reading an attached video (lib/videoRead.js) as a job, the way a picture PDF's pages are read (lib/pdfPageJobs.js — 사용자 결정 2026-12-12:
// 「작업 파드로 — 상태는 공유 저장소, 무거운 일은 KEDA 작업 파드 + 웜 풀, 임대」; change video-attachment-upload): the app server puts it in
// pro_video_read_jobs (server/sql/099) and waits; a worker claims it under a lock and a lease, and writes what it is doing (stage) and the answer.
//   who runs it   the worker pods of the PDF pages (server/workers/pdfPages.js) once speech-to-text is set there too — a pod without it would
//                 read every video deaf, so it takes none — and this server's own process unless PRO_VIDEO_READ_WORKER=off. Not switched by
//                 PRO_PDF_PAGES_WORKER: where the app server's is off and the pods have no speech-to-text yet, nobody would read
//   caps, shared  a person's videos are read one after another and at most PER_PERSON are in line (past it: 「busy」 at once); a company's
//                 running ones at most PRO_VIDEO_READ_PER_COMPANY; a process PRO_VIDEO_READ_AT_ONCE
//   in line       said in the chat's progress line (「앞의 영상 읽기가 끝나길 기다리는 중」) · nobody took it for a minute: 「읽을 서버를 준비하는 중」
//   a dead worker its lease (90 s, renewed every 30 s) runs out and the job is taken once more, then fails
// Without the table (the SQL not run yet) the app server reads it itself, one a person and AT_ONCE a server. Nothing here logs a name.
import crypto from 'node:crypto'
import os from 'node:os'
import { config } from '../config.js'
import { q, pool } from './supa.js'
import { L, lang, withLang, asUser } from './lang.js'
import { carriedRun, carryRun, jobOf } from './usage.js'
import { slots } from './slots.js'
import { transcribeConfigured } from './meetings/transcribe.js'
import * as V from './videoRead.js'

const num = (name, d) => { const v = Number(process.env[name]); return process.env[name] && Number.isFinite(v) && v > 0 ? v : d }
export const JOBS = () => ({ perPerson: num('PRO_VIDEO_READ_PER_PERSON', 3), perCompany: num('PRO_VIDEO_READ_PER_COMPANY', 4), queue: num('PRO_VIDEO_READ_QUEUE', 100), parallel: V.LIMITS().atOnce,
  tickMs: num('PRO_VIDEO_READ_TICK_MS', 1000), leaseMs: num('PRO_VIDEO_READ_LEASE_MS', 90_000), beatMs: num('PRO_VIDEO_READ_BEAT_MS', 30_000),
  turnMs: num('PRO_VIDEO_READ_TURN_MS', 15 * 60_000), toolMs: 240_000, staleMs: 30 * 60_000, keepMs: 30 * 60_000, pollMs: 500 })
export const workerOn = () => String(process.env.PRO_VIDEO_READ_WORKER || 'on').toLowerCase() !== 'off'
// (a work pod: it hears, or it was told to)
export const podReads = () => workerOn() && (transcribeConfigured() || !!process.env.PRO_VIDEO_READ_WORKER)
const WORKER_ID = `${os.hostname()}:${process.pid}:${crypto.randomBytes(3).toString('hex')}`
const LIVE = `status in ('queued','running')`
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const fail = (code, message, status = 400) => Object.assign(new Error(message), { code, status, expose: true })
const T = () => config.tenantId
async function served() {
  if (config.tenantFromHeader) return null
  return (await import('./tenant.js')).tenants()
}
let known = { at: 0, missing: true }
export async function tableMissing() {
  if (Date.now() - known.at < 60_000) return known.missing
  const [r] = await q(`select to_regclass('public.pro_video_read_jobs') is null as missing`).catch(() => [{ missing: true }])
  known = { at: Date.now(), missing: !!r?.missing }
  return known.missing
}
const busy = (n) => fail('busy', L(`읽고 있거나 기다리는 영상이 이미 ${n}개예요. 하나가 끝난 뒤 다시 해 주세요.`, `${n} of your videos are already being read or in line. Try again once one is done.`), 429)

const here = slots()
async function readHere(user, f, opts) {
  const place = here.take(user.id, { perUser: 1, atOnce: JOBS().parallel })
  if (place.refused) throw busy(place.mine || JOBS().parallel)
  try { return await V.readVideo(user, f, opts) } finally { place.release() }
}

// ---------- the app: put it in, wait ----------
export async function enqueue(user, src, name) {
  const J = JOBS()
  await sweep().catch((e) => console.warn('[video-read] sweep', String(e.message || e).slice(0, 80)))
  const key = `${src.owner}/${src.id}/${lang()}`
  const live = async () => (await q(`select * from pro_video_read_jobs where tenant_id=$1 and job_key=$2 and ${LIVE} limit 1`, [T(), key]))[0]
  const same = await live()
  if (same) return same
  // (counted and put in under this person's lock: two pages, or two servers, at once are not both the third)
  const c = await pool.connect()
  let row
  try {
    await c.query('begin')
    await c.query(`select pg_advisory_xact_lock(hashtext('pgl-video-read-put'), hashtext($1))`, [`${T()}/${user.id}`])
    const { rows: [{ n }] } = await c.query(`select count(*)::int as n from pro_video_read_jobs where tenant_id=$1 and user_id=$2 and ${LIVE}`, [T(), user.id])
    if (n >= J.perPerson) throw busy(n)
    // (all companies' together: past it nobody waits in a line that would not end)
    const { rows: [{ all }] } = await c.query(`select count(*)::int as all from pro_video_read_jobs where ${LIVE}`)
    if (all >= J.queue) throw fail('busy', L('지금 읽을 영상이 많이 밀려 있어요. 잠시 뒤 다시 해 주세요.', 'Many videos are waiting to be read right now. Try again in a while.'), 429)
    row = (await c.query(`insert into pro_video_read_jobs (tenant_id, user_id, job_key, source, lang) values ($1,$2,$3,$4,$5)
                         on conflict (tenant_id, job_key) where ${LIVE} do nothing returning *`, [T(), user.id, key, { ...src, name, trace: carryRun() || undefined }, lang()])).rows[0]
    await c.query('commit')
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
  return row || await live() || enqueue(user, src, name)
}
// readVideo's answer. waitMs: how long the caller waits (a chat turn long, an agent's tool call under its 300 s — then 「pending」: asked
// again, the same reading's answer)
export async function readQueued(user, f, { onStage = () => {}, signal, waitMs = JOBS().toolMs } = {}) {
  const src = V.uploadOf(user, f)
  if (!src || await tableMissing()) return readHere(user, f, { onStage, signal })
  const kept = await V.keptReading(src)
  if (kept) return kept
  // one that ended after its caller stopped waiting (「pending」): its answer, once — even one with a part missing, which is not kept
  const [over] = await q(`update pro_video_read_jobs set stage='given' where id = (select id from pro_video_read_jobs where tenant_id=$1 and job_key=$2 and status='done'
                          and stage is distinct from 'given' order by finished_at desc limit 1) returning result`, [T(), `${src.owner}/${src.id}/${lang()}`])
  if (over) return over.result
  const job = await enqueue(user, src, String(f.name || 'video').slice(0, 120))
  const t0 = Date.now()
  for (;;) {
    if (signal?.aborted) {
      // (stopped by the person: one nobody has taken yet goes out of the line; one under way ends by itself and is kept for the next time)
      await q(`delete from pro_video_read_jobs where id=$1 and status='queued'`, [job.id]).catch(() => {})
      signal.throwIfAborted()
    }
    const [r] = await q(`select status, stage, result, error, created_at < now() - interval '60 seconds' as late,
                         exists (select 1 from pro_video_read_jobs o where o.tenant_id=j.tenant_id and o.user_id=j.user_id and o.status='running' and o.id<>j.id) as behind
                         from pro_video_read_jobs j where id=$1`, [job.id])
    if (r?.status === 'done') { await q(`update pro_video_read_jobs set stage='given' where id=$1`, [job.id]).catch(() => {}); return r.result }
    // (another one waiting for the same video stopped and took it out of the line: put in again)
    if (!r && waitMs > 0) return readQueued(user, f, { onStage, signal, waitMs: waitMs - (Date.now() - t0) })
    if (!r || r.status === 'failed') throw r?.error?.message ? fail(r.error.code, r.error.message) : fail('worker', L('영상을 읽던 일이 도중에 멈췄어요.', 'The reading of the video stopped partway.'), 503)
    if (r.status === 'running') { if (r.stage) onStage(r.stage) } else {
      onStage(r.behind ? L('앞의 영상 읽기가 끝나길 기다리는 중', 'Waiting for the video ahead') : r.late ? L('영상을 읽을 서버를 준비하는 중', 'Getting a server ready to read the video') : L('영상을 읽을 차례를 기다리는 중', 'Waiting to read the video'))
    }
    if (Date.now() - t0 > waitMs) throw fail('pending', L('영상을 아직 읽고 있어요. 1분쯤 뒤 같은 file 로 다시 부르면 그 결과를 받아요 — 같은 영상을 두 번 읽지 않아요.', 'The video is still being read. Call again with the same file in about a minute to get its result; it is not read twice.'), 503)
    await sleep(JOBS().pollMs)
  }
}

// ---------- the worker ----------
export async function claim(tenants) {
  const J = JOBS()
  const c = await pool.connect()
  try {
    await c.query('begin')
    await c.query(`select pg_advisory_xact_lock(hashtext('pgl-video-read-claim'))`)
    const { rows } = await c.query(`
      with run as (select tenant_id, user_id from pro_video_read_jobs where status='running' and lease_until > now()),
      cand as (
        select j.id from pro_video_read_jobs j
         where (j.status='queued' or (j.status='running' and j.lease_until <= now() and j.attempts < 2))
           and ($2::text[] is null or j.tenant_id = any($2::text[]))
           and (select count(*) from run where run.tenant_id=j.tenant_id) < $1
           and not exists (select 1 from run where run.tenant_id=j.tenant_id and run.user_id=j.user_id)
         order by j.created_at limit 1 for update of j skip locked)
      update pro_video_read_jobs j set status='running', worker=$3, lease_until=now() + make_interval(secs => $4), attempts=j.attempts + 1, started_at=coalesce(j.started_at, now())
        from cand where j.id=cand.id returning j.*`, [J.perCompany, tenants, WORKER_ID, J.leaseMs / 1000])
    await c.query('commit')
    return rows[0] || null
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}
export async function runJob(job, { read = V.readVideo } = {}) {
  const J = JOBS()
  const mine = (set, args = []) => q(`update pro_video_read_jobs set ${set} where id=$1 and worker=$2 and status='running'`, [job.id, WORKER_ID, ...args])
  const beat = setInterval(() => mine(`lease_until=now() + make_interval(secs => $3)`, [J.leaseMs / 1000]).catch((e) => console.warn('[video-read] beat', String(e.message).slice(0, 80))), J.beatMs)
  beat.unref?.()
  try {
    const { withTenant } = await import('./tenant.js')
    const result = await withTenant(job.tenant_id, () => asUser(job.user_id, () => withLang(job.lang || 'ko', () => read({ id: job.user_id }, job.source,
      { onStage: (t) => mine('stage=$3', [t]).catch(() => {}) })), { ...jobOf('video_read'), run: carriedRun(job.source?.trace) }))
    await mine(`status='done', result=$3, finished_at=now(), lease_until=null`, [result])
    return { done: true }
  } catch (e) {
    if (!e.expose) console.warn('[video-read] job failed', e.code || e.name, String(e.message || '').slice(0, 160))
    await mine(`status='failed', error=$3, finished_at=now(), lease_until=null`, [e.expose ? { code: String(e.code || 'failed'), message: e.message } : { code: 'worker' }]).catch(() => {})
    return { failed: true }
  } finally { clearInterval(beat) }
}
let lastSweep = 0
export async function sweep({ force = false } = {}) {
  if (!force && Date.now() - lastSweep < 60_000) return
  lastSweep = Date.now()
  const J = JOBS(), tenants = await served()
  const scope = `($1::text[] is null or tenant_id = any($1::text[]))`
  await q(`update pro_video_read_jobs set status='failed', error='{"code":"lease"}', finished_at=now(), lease_until=null where ${scope} and status='running' and lease_until <= now() and attempts >= 2`, [tenants])
  await q(`update pro_video_read_jobs set status='failed', error='{"code":"no-worker"}', finished_at=now() where ${scope} and status='queued' and created_at < now() - make_interval(secs => $2)`, [tenants, J.staleMs / 1000])
  await q(`delete from pro_video_read_jobs where ${scope} and status in ('done','failed') and finished_at < now() - make_interval(secs => $2)`, [tenants, J.keepMs / 1000])
}
const places = slots()
let timer = null, stopping = false, ticking = false
export async function tick(opts = {}) {
  if (stopping || ticking) return
  ticking = true
  try {
    if (await tableMissing()) return
    const tenants = await served()
    while (!stopping) {
      const place = places.take('worker', { perUser: Infinity, atOnce: JOBS().parallel })
      if (place.refused) break
      let job = null
      try { job = await claim(tenants) } catch (e) { place.release(); throw e }
      if (!job) { place.release(); break }
      runJob(job, opts).finally(() => place.release())
    }
    await sweep()
  } catch (e) { console.warn('[video-read] worker', String(e.message || e).slice(0, 120)) } finally { ticking = false }
}
export function startVideoReadWorker({ keepAlive = false } = {}) {
  if (timer) return
  stopping = false
  timer = setInterval(tick, Math.max(100, JOBS().tickMs))
  if (!keepAlive) timer.unref?.()
  tick()
  console.log(`[video-read] worker ${WORKER_ID} on — ${JOBS().parallel} at a time`)
}
export async function stopVideoReadWorker({ graceMs = 25_000 } = {}) {
  stopping = true
  clearInterval(timer)
  timer = null
  const until = Date.now() + graceMs
  while (places.stats().all > 0 && Date.now() < until) await sleep(200)
  return places.stats()
}
