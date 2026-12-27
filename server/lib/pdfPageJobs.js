// Picture-PDF page reads as jobs: the app server puts a job in and waits; a work pod takes it, draws the pages and has the company's model write
// them out (lib/pdfPages.js readPdfPages). 사용자 결정 2026-12-12 (change agent-ocr-transcribe, ADR design.md 결정 6): 「작업 파드로 — 상태는 공유
// 저장소, 무거운 일은 KEDA 작업 파드 + 웜 풀, 임대」. The same pattern Lite already uses for work several servers share (lib/driveSyncWorker.js:
// rows claimed with `for update skip locked` and a lease, a claim lock so a company's cap holds across servers) and the platform scales its work
// pods by (process-gpt-k8s keda/: a KEDA ScaledObject counting open rows with its postgresql trigger, min 1 = the warm pool).
//   the job       pro_pdf_page_jobs (server/sql/086): company · person · key (person · the file's bytes · the pages asked — the same read is one
//                 job) · status queued → running → done | failed · the PDF's copy in the private bucket (jobs/pdf-pages/<company>/<id>.pdf,
//                 removed when the job ends) · the work pod holding it and its lease · the result (the readPdfPages answer)
//   the app       readPdfPagesQueued: refuses at once past a person's line (PRO_PDF_PAGES_PER_PERSON queued + running) or the whole queue
//                 (PRO_PDF_PAGES_QUEUE) — 「busy」, 30 s; else puts the job in (or finds the same one, waiting or kept) and waits up to
//                 PDF_PAGES.callMs (an agent's MCP call is cut at 300 s). Not done by then: 「아직 읽는 중」 — the same call a little later
//                 gets the kept result (PRO_PDF_PAGES_KEEP_MINUTES) without a second read
//   the worker    startPdfPageWorker: every PRO_PDF_PAGES_TICK_MS, while this process has a free place (PRO_PDF_PAGES_PARALLEL — the per-server
//                 guard, lib/slots.js), claims one queued job (or a running one whose lease ran out, once more) under the claim lock, not past
//                 PRO_PDF_PAGES_PER_COMPANY running in its company; its lease (90 s) is renewed every 30 s while it works. In production
//                 the work pods run it (server/workers/pdfPages.js, a Deployment scaled by KEDA) and the app server does not
//                 (PRO_PDF_PAGES_WORKER=off); a single install (Docker, a development server) runs it in its own server process.
//   the sweep     at most once a minute, where jobs are put in and where they are taken: a running job whose lease ran out twice, and a job
//                 nobody took for 30 minutes, fail; finished ones are removed after the keep time; the PDF copies of all of them go.
//   kept results  only a read with pages read is kept (done); a read whose model answered no page fails (unread) — the next call reads again
// Which companies a process serves (lib/tenant.js): behind the gateway all of them; else its own — a test or development server never
// takes another one's jobs. Nothing here logs a person's or a file's name.
import crypto from 'node:crypto'
import os from 'node:os'
import { config } from '../config.js'
import { q, pool, admin } from './supa.js'
import { L, lang, withLang, asUser } from './lang.js'
import { carriedRun, carryRun, jobOf } from './usage.js'
import * as P from './privateStore.js'
import { slots } from './slots.js'
import { readPdfPages, pickPages, PDF_PAGES } from './pdfPages.js'
import { step } from './modelTrace.js'

const num = (name, d) => { const raw = process.env[name]; const v = Number(raw); return raw !== undefined && raw !== '' && Number.isFinite(v) && v >= 0 ? v : d }
// (read each time: a test sets them)
// whether the column is there (server/sql/104): asked until it is, then never again
let traceThere = false
const hasTrace = async () => traceThere || (traceThere = await q("select 1 from information_schema.columns where table_schema = current_schema() and table_name = 'pro_pdf_page_jobs' and column_name = 'trace'").then((r) => r.length > 0, () => false))

export const JOBS = () => ({
  perPerson: num('PRO_PDF_PAGES_PER_PERSON', 2),
  perCompany: num('PRO_PDF_PAGES_PER_COMPANY', 4),
  queueMax: num('PRO_PDF_PAGES_QUEUE', 50),
  parallel: num('PRO_PDF_PAGES_PARALLEL', 2),
  tickMs: num('PRO_PDF_PAGES_TICK_MS', 1000),
  keepMs: num('PRO_PDF_PAGES_KEEP_MINUTES', 30) * 60_000,
  leaseMs: num('PRO_PDF_PAGES_LEASE_MS', 90_000),
  beatMs: num('PRO_PDF_PAGES_BEAT_MS', 30_000),
  waitMs: num('PRO_PDF_PAGES_WAIT_MS', PDF_PAGES.callMs),
  pollMs: 500,
  staleMs: 30 * 60_000,
})
export const workerOn = () => String(process.env.PRO_PDF_PAGES_WORKER || 'on').toLowerCase() !== 'off'
export const WORKER_ID = `${os.hostname()}:${process.pid}:${crypto.randomBytes(3).toString('hex')}`
const T = () => config.tenantId
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const busy = (message) => Object.assign(new Error(message), { status: 429, code: 'busy', expose: true, retry_after_s: 30 })
export const jobKey = (userId, buf, pages) => crypto.createHash('sha256').update(`${userId}\n${pages}\n`).update(buf).digest('hex')
export const objectKey = (tenant, id) => `jobs/pdf-pages/${P.seg(tenant)}/${id}.pdf`
// the companies this process takes jobs of: null = all (behind the gateway — the work pods)
async function served() {
  if (config.tenantFromHeader) return null
  const { tenants } = await import('./tenant.js')
  return tenants()
}
async function dropObject(key) {
  if (!key || !P.safeKey(key)) return
  await admin.storage.from(P.BUCKET).remove([key]).catch((e) => console.warn('[pdf-pages] remove copy', String(e?.message || e).slice(0, 80)))
}

// the table is there (server/sql/086) — asked again a minute later when it was not
let known = { at: 0, missing: true }
export async function tableMissing() {
  if (Date.now() - known.at < 60_000) return known.missing
  const [r] = await q(`select to_regclass('public.pro_pdf_page_jobs') is null as missing`).catch(() => [{ missing: true }])
  known = { at: Date.now(), missing: !!r?.missing }
  return known.missing
}

// ---------- the app: put a job in, wait for it ----------
// what the agent is told when the pages were not read (a failed job, no jobs table, no page reader): look at them itself
export const unreadNote = (why) => L(`그림으로 된 PDF 의 쪽을 읽지 못했어요(${why}). 작업 공간에 받아 view_pages 로 쪽을 직접 보세요.`,
  `The pages of this picture PDF could not be read (${why}). Download it to the workspace and look at its pages with view_pages.`)
const LIVE = `status in ('queued','running')`
export async function enqueue(userId, buf, { total, pages = '', why = '' } = {}) {
  pickPages(pages, total) // (pages that are not there: refused here, before anything is put in)
  const spec = String(pages ?? '').replaceAll(' ', '')
  const key = jobKey(userId, buf, spec)
  const J = JOBS()
  const kept = `(${LIVE} or (status='done' and finished_at > now() - make_interval(secs => $3)))`
  const [same] = await q(`select * from pro_pdf_page_jobs where tenant_id=$1 and job_key=$2 and ${kept} order by created_at desc limit 1`, [T(), key, J.keepMs / 1000])
  if (same) return same
  // (the line is counted after the sweep: a job nobody took, or one whose pod is gone, does not hold a person's place for ever — wherever
  // jobs are put in, also on an app server that takes none)
  await sweep().catch((e) => console.warn('[pdf-pages] sweep', String(e.message || e).slice(0, 80)))
  const [{ mine, all }] = await q(`select count(*) filter (where tenant_id=$1 and user_id=$2)::int as mine, count(*)::int as all from pro_pdf_page_jobs where ${LIVE}`, [T(), userId])
  if (mine >= J.perPerson) throw busy(L(`이 사람의 그림 PDF 읽기가 이미 ${mine}개 진행 중이에요. 그것이 끝난 뒤(30초쯤 뒤) 다시 불러 주세요.`, `${mine} picture-PDF reads of this person are already under way. Call again once they are done (in about 30 seconds).`))
  if (all >= J.queueMax) throw busy(L('지금 그림 PDF 를 읽는 일이 많아 줄이 찼어요. 30초쯤 뒤 다시 불러 주세요.', 'The line of picture-PDF reads is full right now. Call again in about 30 seconds.'))
  const id = crypto.randomUUID()
  const okey = objectKey(T(), id)
  await P.put(okey, buf, 'application/pdf')
  try {
    // (trace: the run this read is part of, for the record of calls — lib/modelTrace.js; without the column, server/sql/104, it is a run of its own)
    const trace = (await hasTrace()) ? carryRun() : null
    const [row] = await q(`insert into pro_pdf_page_jobs (id, tenant_id, user_id, job_key, total, pages, why, lang, object_key${trace ? ', trace' : ''})
                           values ($1,$2,$3,$4,$5,$6,$7,$8,$9${trace ? ',$10' : ''}) on conflict (tenant_id, job_key) where ${LIVE} do nothing returning *`,
    [id, T(), userId, key, Number(total) || 1, spec, String(why || '').slice(0, 300), lang(), okey, ...(trace ? [trace] : [])])
    if (row) return row
    // (the same read was put in meanwhile — by another screen or server: that one)
    await dropObject(okey)
    const [other] = await q(`select * from pro_pdf_page_jobs where tenant_id=$1 and job_key=$2 and ${LIVE} limit 1`, [T(), key])
    return other
  } catch (e) { await dropObject(okey); throw e }
}

// → the job's answer (done), { failed } or { pending } once `until` comes
export async function waitFor(id, { until, pollMs = JOBS().pollMs } = {}) {
  for (;;) {
    const [r] = await q('select status, result, error from pro_pdf_page_jobs where id=$1', [id])
    if (!r) return { failed: 'gone' }
    if (r.status === 'done') return r.result
    if (r.status === 'failed') return { failed: r.error || 'failed' }
    if (Date.now() + pollMs > until) return { pending: true, status: r.status }
    await sleep(pollMs)
  }
}

// chat_file_read · folder_read: a picture PDF's pages as text, read by a work pod. who: the person (their line). Throws when the table is
// not there (the caller answers as before — no text); the person's line and a full queue are 「busy」 (expose).
export async function readPdfPagesQueued(buf, { total, pages = '', why = '', who } = {}) {
  if (await tableMissing()) throw new Error('pdf page jobs: table missing (server/sql/086)')
  const t0 = Date.now()
  const job = await enqueue(who, buf, { total, pages, why })
  const r = await waitFor(job.id, { until: t0 + JOBS().waitMs })
  console.log(`[pdf-pages] job=${String(job.id).slice(0, 8)} ${r?.pending ? `still ${r.status}` : r?.failed ? `failed ${r.failed}` : 'done'} ${Date.now() - t0} ms`)
  if (r?.pending) {
    return { pending: true, job: job.id, pages_total: total, read_pages: [],
      note: L('쪽을 읽는 일이 아직 줄에 있거나 진행 중이에요(작업 파드). 1분쯤 뒤 같은 파일 · 같은 pages 로 다시 부르면 그 결과를 받아요 — 같은 읽기를 다시 하지 않아요.',
        'The page read is still in line or under way (a work pod). Call again with the same file and pages in about a minute to get its result — it is not read twice.') }
  }
  if (r?.failed) {
    return { failed: r.failed, pages_total: total, read_pages: [], note: unreadNote(r.failed) }
  }
  return r
}

// ---------- the worker: claim, read, answer ----------
// one job, under the claim lock: queued first by age (or running with its lease run out, tried once), and not past its company's cap
export async function claim(tenants) {
  const J = JOBS()
  const c = await pool.connect()
  try {
    await c.query('begin')
    await c.query(`select pg_advisory_xact_lock(hashtext('pgl-pdf-pages-claim'))`)
    const { rows } = await c.query(`
      with run as (select tenant_id, count(*)::int as n from pro_pdf_page_jobs where status='running' and lease_until > now() group by tenant_id),
      cand as (
        select j.id from pro_pdf_page_jobs j left join run on run.tenant_id = j.tenant_id
         where (j.status='queued' or (j.status='running' and j.lease_until <= now() and j.attempts < 2))
           and coalesce(run.n, 0) < $1 and ($2::text[] is null or j.tenant_id = any($2::text[]))
         order by j.created_at limit 1
         for update of j skip locked)
      update pro_pdf_page_jobs j set status='running', worker=$3, lease_until=now() + make_interval(secs => $4), attempts=j.attempts + 1,
             started_at=coalesce(j.started_at, now())
        from cand where j.id = cand.id returning j.*`, [J.perCompany, tenants, WORKER_ID, J.leaseMs / 1000])
    await c.query('commit')
    return rows[0] || null
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}

const codeOf = (e) => (e?.code && typeof e.code === 'string' && !e.code.startsWith('E') ? e.code : e?.status === 410 ? 'copy-gone' : 'worker')
export async function runJob(job, { read = readPdfPages } = {}) {
  const J = JOBS()
  const beat = setInterval(() => {
    q(`update pro_pdf_page_jobs set lease_until=now() + make_interval(secs => $3) where id=$1 and worker=$2 and status='running'`, [job.id, WORKER_ID, J.leaseMs / 1000])
      .catch((e) => console.warn('[pdf-pages] beat', String(e.message).slice(0, 80)))
  }, J.beatMs)
  beat.unref?.()
  const t0 = Date.now()
  try {
    const { buf } = await P.bytes(job.object_key)
    // (in the job's company — a person of several companies behind the gateway has no one company of their own — as the person: their
    // company's model, keys and usage, the language the job was asked in)
    const { withTenant } = await import('./tenant.js')
    const result = await withTenant(job.tenant_id, () => asUser(job.user_id, () => withLang(job.lang || 'ko', () => step('pdf/read', () => read(buf, { total: job.total, pages: job.pages, why: job.why }))), { ...jobOf('pdf_pages'), run: carriedRun(job.trace) }))
    // (no page read — the model answered none: a failure, never a result kept for the next call to get again)
    if (!result?.read_pages?.length) throw Object.assign(new Error('no page was read'), { code: 'unread' })
    await q(`update pro_pdf_page_jobs set status='done', result=$3, finished_at=now(), lease_until=null where id=$1 and worker=$2`, [job.id, WORKER_ID, result])
    console.log(`[pdf-pages] worker job=${String(job.id).slice(0, 8)} done read=${result?.read_pages?.length ?? 0}/${job.total} ${Date.now() - t0} ms`)
    return { done: true }
  } catch (e) {
    console.warn(`[pdf-pages] worker job=${String(job.id).slice(0, 8)} failed ${codeOf(e)} ${String(e.message || '').slice(0, 120)}`)
    await q(`update pro_pdf_page_jobs set status='failed', error=$3, finished_at=now(), lease_until=null where id=$1 and worker=$2`, [job.id, WORKER_ID, codeOf(e)]).catch(() => {})
    return { failed: codeOf(e) }
  } finally {
    clearInterval(beat)
    await dropObject(job.object_key)
  }
}

let lastSweep = 0
export async function sweep({ force = false } = {}) {
  if (!force && Date.now() - lastSweep < 60_000) return
  lastSweep = Date.now()
  const J = JOBS()
  const tenants = await served()
  const scope = `($1::text[] is null or tenant_id = any($1::text[]))`
  const dead = await q(`update pro_pdf_page_jobs set status='failed', error='lease', finished_at=now(), lease_until=null
                         where ${scope} and status='running' and lease_until <= now() and attempts >= 2 returning object_key`, [tenants])
  const stale = await q(`update pro_pdf_page_jobs set status='failed', error='no-worker', finished_at=now()
                          where ${scope} and status='queued' and created_at < now() - make_interval(secs => $2) returning object_key`, [tenants, J.staleMs / 1000])
  await q(`delete from pro_pdf_page_jobs where ${scope} and status in ('done','failed') and finished_at < now() - make_interval(secs => $2)`, [tenants, J.keepMs / 1000])
  for (const r of [...dead, ...stale]) await dropObject(r.object_key)
}

// the loop: while this process has a free place, one job at a time is claimed and run
const places = slots()
export const workerStats = () => places.stats()
let timer = null
let stopping = false
let ticking = false
export async function tick({ read } = {}) {
  if (stopping || ticking) return
  ticking = true
  try {
    if (await tableMissing()) return
    const tenants = await served()
    for (;;) {
      if (stopping) break
      const place = places.take('worker', { perUser: Infinity, atOnce: JOBS().parallel })
      if (place.refused) break
      let job = null
      try { job = await claim(tenants) } catch (e) { place.release(); throw e }
      if (!job) { place.release(); break }
      runJob(job, { read }).finally(() => place.release())
    }
    await sweep()
  } catch (e) {
    console.warn('[pdf-pages] worker', String(e.message || e).slice(0, 120))
  } finally { ticking = false }
}
// keepAlive: a worker-only process (server/workers/pdfPages.js) — its timer keeps it running
export function startPdfPageWorker({ tickMs = JOBS().tickMs, keepAlive = false, read } = {}) {
  if (timer) return
  stopping = false
  timer = setInterval(() => tick({ read }), Math.max(100, tickMs))
  if (!keepAlive) timer.unref?.()
  tick({ read })
  console.log(`[pdf-pages] worker ${WORKER_ID} on — ${JOBS().parallel} at a time`)
}
// stop claiming; wait for the jobs under way (up to graceMs) — a job left behind is taken again after its lease
export async function stopPdfPageWorker({ graceMs = 25_000 } = {}) {
  stopping = true
  clearInterval(timer)
  timer = null
  const until = Date.now() + graceMs
  while (places.stats().all > 0 && Date.now() < until) await sleep(200)
  return places.stats()
}
