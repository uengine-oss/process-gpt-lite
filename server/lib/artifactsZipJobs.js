// 「모두 내려받기」 as a job: the server makes the zip in a temporary folder of its own, the browser takes it by a signed address that lasts
// a short while (change openspec/changes/download-all-large-fix — 2026-12-10 19:17 운영 태블릿: 산출물 59개 · 동영상 셋 → 「내려받지 못했어요 —
// 연결을 확인하고 다시 시도해 주세요.」; spec chat-artifacts 「산출물을 한꺼번에 zip 하나로 내려받는다」). The page never holds the bundle: it asks
// for a job, asks how it goes (a tab put away asks again when it is back), and hands the address to the browser's own download (Range: a
// download cut short goes on where it stopped).
//   preparing   the cards checked as opening them is (lib/artifactsZip.js sourcesOf — lib/fileCards.js cardsFor) and their sizes counted
//   queued      waiting for a zip's place on this server (PRO_KEPT_ZIPS_AT_ONCE, with the kept files' zip) and its temporary space
//               (PRO_ARTIFACTS_ZIP_SPACE_MB) — first come, first made; PRO_ARTIFACTS_ZIP_QUEUE waiting at most (409 busy past it)
//   collecting  each file read whole into the job's folder and its size checked (N/M); one that fails is read once more, then left out
//               and named — never an empty or a part of a file in the zip
//   zipping     the zip written from those copies (lib/folders/seats.js zipOut — the kept files' zip's stream, names, STORE) (%)
//   ready       the zip on this server's disk until PRO_ARTIFACTS_ZIP_KEEP_MINUTES pass (and whatever is being sent is done); its address
//               signed (company · job · person · until) with a key of its own drawn from the server's secret
//   failed      why, said (too-big · none · disk) — its folder gone at once
// One person makes one job at a time on a server: the same one asked again (its cards, name, folder) is that job; another is 409 mine.
// What a job knows lives in this process and its file on this server's disk — the Lite server runs as one (process-gpt-k8s: replicas 1,
// /data ReadWriteOnce); design.md 「여러 사용자 · 여러 대일 때」 says what changes with more. Nothing here writes a person's or a file's name
// to the log: a failure is logged by its step, its place in the job, its card id, its source's kind and its bytes.
import crypto from 'node:crypto'
import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import { config } from '../config.js'
import { L } from './lang.js'
import { makeTemp, dropTemp } from './tempDirs.js'
import * as AZ from './artifactsZip.js'
import * as ML from './team/mediaLink.js'

const MB = 1024 * 1024
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const fail = (status, message, why) => Object.assign(new Error(message), { status, ...(why ? { why } : {}) })
const setting = (name, d) => { const v = Number(process.env[name]); return process.env[name] !== undefined && process.env[name] !== '' && Number.isFinite(v) && v > 0 ? v : d }
// (read each time: a test sets them)
export const zipMaxMb = () => setting('PRO_ARTIFACTS_ZIP_MAX_MB', 1024)
export const spaceMb = () => setting('PRO_ARTIFACTS_ZIP_SPACE_MB', 2048)
export const keepMs = () => setting('PRO_ARTIFACTS_ZIP_KEEP_MINUTES', 15) * 60_000
export const queueMax = () => Math.floor(setting('PRO_ARTIFACTS_ZIP_QUEUE', 20))
export const PREFIX = 'pro-azip-'
// how many times a file is read before it is left out; how many are read at once while collecting
export const TRIES = 2
export const READ_AT_ONCE = 3
// how long a ready job's file may stay while a download of it is still going (after its time has passed); how long one may wait its turn
const SENDING_GRACE_MS = 3600_000
export const QUEUE_WAIT_MS = 10 * 60_000
const BUILDING = new Set(['preparing', 'queued', 'collecting', 'zipping'])

const jobs = new Map()   // id → job
const queue = []         // jobs waiting for a place, first come first
let timer = null
const T = () => String(config.tenantId || '')

// ---------- the space a job holds on this server's disk ----------
// building: twice what it puts in (the files read and the zip being written); ready: its zip
export const spaceUsed = () => [...jobs.values()].reduce((n, j) => n + (j.reserved || 0), 0)
const fits = (want) => spaceUsed() + want <= spaceMb() * MB
// the most one job may hold: what one zip may be, and half of the space (a job building holds twice)
const maxBytes = () => Math.min(zipMaxMb() * MB, Math.floor((spaceMb() * MB) / 2))
const maxText = () => (zipMaxMb() * MB <= Math.floor((spaceMb() * MB) / 2) ? `${zipMaxMb()} MB` : `${Math.floor(spaceMb() / 2)} MB`)

// ---------- the log line of a failure (no names, no contents) ----------
export function logFail(job, step, x = {}) {
  const bits = [`[artifacts] zip job ${String(job?.id || '').slice(0, 8)} ${step}`]
  if (x.i != null) bits.push(`${x.i + 1}/${x.n}`)
  if (x.card) bits.push(`card ${x.card}`)
  if (x.kind) bits.push(x.kind)
  if (x.size != null) bits.push(`${x.got ?? 0}/${x.size} B`)
  bits.push(String(x.code || 'error'))
  console.warn(bits.join(' '))
}
const codeOf = (e) => e?.code || (e?.status ? `HTTP ${e.status}` : e?.name) || 'error'

// ---------- the signed address (lib/team/mediaLink.js — the messenger's previews' signing, under a key of this use's own) ----------
let linkKeyOf = null
const key = () => (linkKeyOf ||= ML.linkKey(config.serviceKey, 'pgpt-lite/artifacts-zip/v1'))
export function signLink(job, { k = key() } = {}) {
  const s = ML.signLink({ key: k, tenant: job.tenant, id: job.id, userId: job.user, exp: Math.ceil(job.until / 1000) })
  return `/artifacts/zip/jobs/${job.id}/file?u=${s.u}&exp=${s.exp}&sig=${s.sig}`
}
// → {v: 'ok', job} | {v: 'bad'} (not signed so) | {v: 'expired'} (its time passed, or the job is not here any more) — the address as it
// came (id, u, exp, sig), in this company
export function checkLink(id, q = {}, { tenant = T(), k = key(), now = Date.now() } = {}) {
  const v = ML.verifyLink({ key: k, tenant, id: String(id || ''), u: q.u, exp: q.exp, sig: q.sig, now, maxAheadS: Math.ceil(keepMs() / 1000) + 120 })
  if (v !== 'ok') return { v }
  const job = jobs.get(String(id))
  if (!job || job.tenant !== tenant || job.user !== String(q.u).toLowerCase() || job.state !== 'ready') return { v: 'expired' }
  return { v: 'ok', job }
}

// ---------- what a person sees ----------
const NAMES_SHOWN = 20
export function viewOf(job) {
  return {
    id: job.id, state: job.state, name: job.name, done: job.done, total: job.total, percent: job.percent,
    count: job.count, skipped: job.skipped, skippedNames: job.skippedNames.slice(0, NAMES_SHOWN), bytes: job.bytes,
    ...(job.state === 'queued' ? { position: queue.indexOf(job) + 1 } : {}),
    ...(job.state === 'ready' ? { url: signLink(job), size: job.size, expiresAt: new Date(job.until).toISOString() } : {}),
    ...(job.state === 'failed' ? { error: job.error, why: job.why } : {}),
  }
}
// a job of this person in this company, or 404 (another's, or not on this server)
function mine(user, id) {
  const job = jobs.get(String(id || ''))
  if (!job || job.tenant !== T() || job.user !== String(user?.id || '').toLowerCase()) throw fail(404, L('내려받기 파일을 찾지 못했어요. 다시 시도해 주세요.', "Couldn't find that download. Please try again."), 'gone')
  return job
}
export const jobView = (user, id) => viewOf(mine(user, id))

// ---------- making one ----------
// body: {ids, name, under} → {job: its view, again: the same job already being made}; deps (tests): sources (sourcesOf's answer without a
// database), open (a source's bytes), check (cardsFor's answer: the ids the person may open)
export async function startJob(user, body = {}, { deps = {} } = {}) {
  const SE = await import('./folders/seats.js')
  const ids = [...new Set((Array.isArray(body.ids) ? body.ids : []).map((x) => String(x || '').toLowerCase()).filter((x) => UUID.test(x)))]
  if (!ids.length) throw fail(400, L('내려받을 산출물을 골라 주세요.', 'Choose the outputs to download.'))
  const { filesMax } = SE.zipLimits()
  if (ids.length > filesMax) {
    throw fail(413, L(`산출물이 ${filesMax.toLocaleString('ko-KR')}개를 넘어 한 번에 내려받을 수 있는 개수 한도를 넘었어요. 폴더별로 나눠 내려받아 주세요.`,
      `There are more than ${filesMax.toLocaleString('en-US')} outputs, more than can be downloaded at once. Download them folder by folder.`), 'too-big')
  }
  const me = String(user?.id || '').toLowerCase()
  const tenant = T()
  const under = String(body.under || '').replace(/\\/g, '/').split('/').filter((s) => s && s !== '.').join('/')
  const name = AZ.zipName(body.name)
  const jobKey = crypto.createHash('sha256').update(JSON.stringify([tenant, me, ids, name, under])).digest('hex')
  const going = [...jobs.values()].find((j) => j.tenant === tenant && j.user === me && BUILDING.has(j.state))
  if (going) {
    if (going.key === jobKey) return { job: viewOf(going), again: true }
    throw fail(409, L('이미 내려받기 파일을 만들고 있어요. 그 내려받기가 끝난 뒤 다시 시도해 주세요.', 'A download is already being made for you. Try again once it is done.'), 'mine')
  }
  // (who may open none of them learns nothing more — as opening one: 404)
  const may = deps.check ? await deps.check(user, ids) : await (await import('./fileCards.js')).cardsFor(user, ids)
  if (!may.size) throw fail(404, L('내려받을 수 있는 산출물이 없어요.', 'There are no outputs you can download.'), 'none')
  if (queue.length >= queueMax()) throw SE.zipsBusy()
  const job = { id: crypto.randomUUID(), key: jobKey, tenant, user: me, ids, name, under, state: 'preparing', done: 0, total: 0, percent: 0,
    count: 0, skipped: 0, skippedNames: [], bytes: 0, size: 0, reserved: 0, sending: 0, at: Date.now(), until: 0, dir: null, file: null,
    error: '', why: '', release: null, deps }
  // (a person holds one zip on this server: the one made before goes now — or once what is being sent of it is done)
  for (const j of jobs.values()) if (j.tenant === tenant && j.user === me && j.state === 'ready') j.until = Math.min(j.until, Date.now())
  sweepJobs()
  jobs.set(job.id, job)
  ensureSweep()
  // (the work goes on after this request — in its company and language, which it keeps)
  prepare(job, user).catch((e) => failJob(job, e))
  return { job: viewOf(job), again: false }
}

async function prepare(job, user) {
  const got = job.deps.sources ? await job.deps.sources(user, job.ids, job.under) : await AZ.sourcesOf(user, job.ids, job.under)
  // (the cards the person may not open are not among them, nor counted — sourcesOf)
  job.skipped = got.skipped
  job.skippedNames = [...(got.skippedNames || [])]
  job.entries = got.entries
  if (!got.entries.length) throw fail(404, L('내려받을 수 있는 산출물이 없어요.', 'There are no outputs you can download.'), 'none')
  const SE = await import('./folders/seats.js')
  const max = maxBytes()
  const big = got.entries.find((e) => e.size > max)
  if (big) {
    throw fail(413, L(`「${big.name}」 파일의 크기가 ${SE.mbText(big.size)}로, 한 번에 내려받을 수 있는 한도(${maxText()})를 넘었어요. 폴더별로 나눠 내려받거나 큰 파일은 따로 내려받아 주세요.`,
      `"${big.name}" is ${SE.mbText(big.size)}, more than can be downloaded at once (${maxText()}). Download folder by folder, or that file on its own.`), 'too-big')
  }
  job.bytes = got.entries.reduce((n, e) => n + e.size, 0)
  if (job.bytes > max) {
    throw fail(413, L(`산출물의 전체 크기가 ${SE.mbText(job.bytes)}로, 한 번에 내려받을 수 있는 한도(${maxText()})를 넘었어요. 폴더별로 나눠 내려받거나 큰 파일은 따로 내려받아 주세요.`,
      `The outputs come to ${SE.mbText(job.bytes)}, more than can be downloaded at once (${maxText()}). Download folder by folder, or the large files on their own.`), 'too-big')
  }
  job.total = got.entries.length
  job.state = 'queued'
  job.queuedAt = Date.now()
  queue.push(job)
  pump()
}

let retry = null
// the first in the queue starts when a zip's place and its space are free (first come first — a large one is not passed by smaller ones)
async function pump() {
  const SE = await import('./folders/seats.js')
  while (queue.length) {
    const job = queue[0]
    if (job.state !== 'queued') { queue.shift(); continue }
    if (!fits(job.bytes * 2)) return
    const release = SE.takeZipSlot()
    // (a kept files' zip holds the place: looked at again in a moment)
    if (!release) { if (!retry) { retry = setTimeout(() => { retry = null; wake() }, 1000); retry.unref?.() } return }
    queue.shift()
    job.release = release
    job.reserved = job.bytes * 2
    build(job).catch((e) => failJob(job, e))
  }
}
// (a place freed elsewhere — a kept files' zip done, a job done or gone)
export function wake() { pump().catch(() => {}) }

async function build(job) {
  const SE = await import('./folders/seats.js')
  const open = job.deps.open || AZ.openOf
  job.dir = await makeTemp(PREFIX)
  await fsp.mkdir(path.join(job.dir, 'f'))
  job.state = 'collecting'
  // collecting: each file read whole into the folder (its size checked by its source's stream — a git object, a storage object, a file
  // read up to the size counted — and here again)
  const kept = new Array(job.entries.length).fill(null)
  let next = 0
  const readOne = async (i) => {
    const e = job.entries[i]
    const to = path.join(job.dir, 'f', String(i))
    for (let t = 0; t < TRIES; t++) {
      let got = 0
      try {
        const count = new Transform({ transform(c, _e, cb) { got += c.length; if (got > e.size) return cb(Object.assign(new Error('more than its size'), { code: 'ZIP_SOURCE_CHANGED' })); cb(null, c) } })
        await pipeline(await open(e.src, e.size), count, fs.createWriteStream(to))
        if (got !== e.size) throw Object.assign(new Error('not its size'), { code: 'ZIP_SOURCE_CHANGED' })
        return to
      } catch (err) {
        logFail(job, 'collect', { i, n: job.entries.length, card: e.id, kind: e.src?.kind, got, size: e.size, code: codeOf(err) })
        await fsp.rm(to, { force: true }).catch(() => {})
        if (job.state === 'failed') return null
        if (t + 1 < TRIES) await new Promise((r) => setTimeout(r, 500))
      }
    }
    return null
  }
  const worker = async () => {
    for (let i = next++; i < job.entries.length; i = next++) {
      if (job.state === 'failed') return
      const at = await readOne(i)
      if (at) kept[i] = { ...job.entries[i], at }
      else { job.skipped++; job.skippedNames.push(job.entries[i].name) }
      job.done++
    }
  }
  await Promise.all(Array.from({ length: Math.min(READ_AT_ONCE, job.entries.length) }, worker))
  if (job.state === 'failed') return
  const ready = kept.filter(Boolean)
  if (!ready.length) throw fail(404, L('내려받을 수 있는 산출물이 없어요.', 'There are no outputs you can download.'), 'none')
  // zipping: the copies, each opened only when the zip comes to it and gone once it is written in
  job.state = 'zipping'
  job.count = ready.length
  const inBytes = ready.reduce((n, e) => n + e.size, 0)
  const plan = AZ.zipPlan(ready)
  // (each copy goes once the zip has read it whole — the space it held is the zip's now)
  const files = plan.map((e) => ({ rel: e.rel, store: AZ.stored(e.rel), open: () => {
    const s = SE.lazyFile(e.at, e.size)
    s.once('end', () => { fsp.rm(e.at, { force: true }).catch(() => {}) })
    s.once('error', (err) => logFail(job, 'zip', { card: e.id, kind: 'copy', size: e.size, code: codeOf(err) }))
    return s
  } }))
  job.file = path.join(job.dir, 'out.zip')
  const out = await SE.zipOut(files, { slot: job.release })
  // (how far: the zip written against what goes in — a compressed one is smaller, so it stops at 99 until it is all written)
  let written = 0
  const count = new Transform({ transform(c, _e, cb) { written += c.length; job.percent = inBytes ? Math.min(99, Math.floor((written * 100) / inBytes)) : 99; cb(null, c) } })
  try {
    await pipeline(out, count, fs.createWriteStream(job.file))
  } catch (err) {
    logFail(job, 'zip', { got: written, size: inBytes, code: codeOf(err) })
    throw fail(500, L('서버의 임시 자리에 내려받기 파일을 쓰지 못했어요. 잠시 후 다시 시도해 주세요.', "Couldn't write the download on the server. Please try again in a moment."), 'disk')
  }
  if (job.state === 'failed') return
  job.size = (await fsp.stat(job.file)).size
  job.percent = 100
  job.reserved = job.size
  job.until = Date.now() + keepMs()
  job.state = 'ready'
  job.release?.()
  job.release = null
  await fsp.rm(path.join(job.dir, 'f'), { recursive: true, force: true }).catch(() => {})
  if (job.skipped) console.log(`[artifacts] zip job ${job.id.slice(0, 8)} ready · ${job.count} in · ${job.skipped} left out`)
  wake()
}

function failJob(job, e) {
  if (job.state === 'failed' || job.state === 'ready') return
  if (!e?.status) logFail(job, job.state === 'zipping' ? 'zip' : job.state === 'collecting' ? 'collect' : 'prepare', { code: codeOf(e) })
  job.state = 'failed'
  job.error = e?.status ? e.message : L('내려받기 파일을 만들지 못했어요. 잠시 후 다시 시도해 주세요.', "Couldn't make the download. Please try again in a moment.")
  job.why = e?.why || 'error'
  job.until = Date.now() + keepMs()
  job.reserved = 0
  job.release?.()
  job.release = null
  const i = queue.indexOf(job)
  if (i >= 0) queue.splice(i, 1)
  if (job.dir) { dropTemp(job.dir).catch(() => {}); job.dir = null }
  wake()
}

// ---------- the file, by its address ----------
// → {job, file, size, name} for the route to send, counted as being sent until done() — a job whose time has passed while it is sent is
// removed once that is over
export function takeFile(job) {
  job.sending++
  let over = false
  return { file: job.file, size: job.size, name: job.name, done: () => { if (over) return; over = true; job.sending--; if (job.until <= Date.now() && !job.sending) sweepJobs() } }
}

// ---------- tidying ----------
// ready jobs past their time (none being sent — or long past it), failed ones past theirs: their folders and their records go
export function sweepJobs(now = Date.now()) {
  let n = 0
  for (const job of [...jobs.values()]) {
    // (a job that waited its longest without its turn: said so — the page offers to try again)
    if (job.state === 'queued' && job.queuedAt + QUEUE_WAIT_MS <= now) {
      failJob(job, fail(409, L('서버가 바빠 10분 안에 차례가 오지 않았어요. 잠시 후 다시 시도해 주세요.', "The server was too busy to get to it within 10 minutes. Please try again in a moment."), 'busy'))
      continue
    }
    if (BUILDING.has(job.state)) continue
    if (job.until > now) continue
    if (job.state === 'ready' && job.sending > 0 && job.until + SENDING_GRACE_MS > now) continue
    jobs.delete(job.id)
    job.reserved = 0
    if (job.dir) { dropTemp(job.dir).catch(() => {}); job.dir = null }
    n++
  }
  if (n) wake()
  return n
}
function ensureSweep() {
  if (timer) return
  timer = setInterval(() => sweepJobs(), 30_000)
  timer.unref?.()
}

// (tests) every job, and a clean slate
export const jobsNow = () => [...jobs.values()]
export const queued = () => [...queue]
export async function resetJobs() {
  for (const j of jobs.values()) { j.release?.(); if (j.dir) await dropTemp(j.dir) }
  jobs.clear()
  queue.length = 0
  clearInterval(timer)
  timer = null
}
