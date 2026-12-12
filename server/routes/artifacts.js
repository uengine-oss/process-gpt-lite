// HTTP routes for downloading a view's files (lib/artifactsZip.js — change openspec/changes/artifacts-download-all; as a job,
// lib/artifactsZipJobs.js — change openspec/changes/download-all-large-fix):
//   POST /artifacts/zip/jobs        {ids, name, under?}  → 202 {id, state, …} (200: the same one already being made) · 400 · 404 none ·
//                                                          413 too-big · 409 busy | mine
//   GET  /artifacts/zip/jobs/:id                          → its state (preparing · queued · collecting · zipping · ready (url) · failed) —
//                                                          its person's only (404)
//   GET  /artifacts/zip/jobs/:id/file?u&exp&sig            (no sign-in token: the address is signed) → application/zip, Range 206 ·
//                                                          403 not signed so · 410 its time passed or gone
//   POST /artifacts/zip     {ids, name, under?}  → application/zip as it is made (X-Zip-Count · X-Zip-Skipped · X-Zip-Bytes) — the page
//                                                   before the job (a tab open when this was deployed); or {error, why}
//   GET  /artifacts/:id/raw (?token= as well)    → one card's file, under the name the page shows
// Every request checks the person's access to each card the way opening it does (lib/fileCards.js cardsFor · cardFor). Nothing here
// writes a file's name to the log.
import express from 'express'
import { pipeline } from 'node:stream'
import fs from 'node:fs'
import * as AZ from '../lib/artifactsZip.js'
import * as JZ from '../lib/artifactsZipJobs.js'
import { rangeOf } from './zip.js'
import { L } from '../lib/lang.js'
import { contentDisposition } from '../lib/fileNames.js'

const refuse = (res, e) => {
  if (!e.status) console.warn('[artifacts] zip', e.code || e.name || 'error')
  res.status(e.status || 500).json({ error: e.status ? e.message : L('내려받기 파일을 만들지 못했어요. 잠시 후 다시 시도해 주세요.', "Couldn't make the download. Please try again in a moment."), ...(e.why ? { why: e.why } : {}) })
}
// (one who stops reading for two minutes gives the download up — its files are closed then, as the kept files' zip — routes/folders.js)
const IDLE_MS = 120_000
// (a download cut short says where: the bytes sent of how many — so a receiver gone, a reader stopped for two minutes and a file that failed
// can be told apart in the log)
function send(res, stream, what, total = 0) {
  let sent = 0
  stream.on('data', (c) => { sent += c.length })
  res.setTimeout(IDLE_MS, () => { console.warn(`[artifacts] ${what} send: nothing read for ${IDLE_MS / 1000} s · ${sent}/${total || '?'} B`); res.destroy() })
  pipeline(stream, res, (e) => {
    if (!e) return
    console.warn(`[artifacts] ${what} send: ${e.code === 'ERR_STREAM_PREMATURE_CLOSE' ? 'the receiver went away' : e.code || e.name || 'error'} · ${sent}/${total || '?'} B`)
  })
}

export function artifactRoutes(auth) {
  const r = express.Router()
  // (a download the browser takes itself — a file larger than the page holds — carries the sign-in in its address, as a folder's raw file)
  const tokenAuth = (req, res, next) => { if (!req.headers.authorization && req.query.token) req.headers.authorization = `Bearer ${req.query.token}`; next() }
  r.post('/artifacts/zip', auth, async (req, res) => {
    let z
    try { z = await AZ.artifactsZip(req.user, req.body || {}) } catch (e) { return refuse(res, e) }
    res.setHeader('Content-Type', 'application/zip')
    res.setHeader('Content-Disposition', contentDisposition(z.name))
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Zip-Count', String(z.count))
    res.setHeader('X-Zip-Skipped', String(z.skipped))
    res.setHeader('X-Zip-Bytes', String(z.bytes))
    res.setHeader('Access-Control-Expose-Headers', 'X-Zip-Count, X-Zip-Skipped, X-Zip-Bytes, Content-Disposition')
    send(res, z.stream, 'zip', z.bytes)
  })
  // the job: made on this server, taken by the browser itself (the page never holds it)
  r.post('/artifacts/zip/jobs', auth, async (req, res) => {
    try {
      const { job, again } = await JZ.startJob(req.user, req.body || {})
      res.status(again ? 200 : 202).json(job)
    } catch (e) { refuse(res, e) }
  })
  r.get('/artifacts/zip/jobs/:id', auth, (req, res) => {
    try { res.setHeader('Cache-Control', 'no-store'); res.json(JZ.jobView(req.user, req.params.id)) } catch (e) { refuse(res, e) }
  })
  r.get('/artifacts/zip/jobs/:id/file', (req, res) => {
    let v = { v: 'bad' }
    try { v = JZ.checkLink(req.params.id, req.query) } catch { /* no key: refused */ }
    if (v.v !== 'ok') {
      return res.status(v.v === 'expired' ? 410 : 403).json(v.v === 'expired'
        ? { error: L('내려받기 주소가 만료됐어요. 「모두 내려받기」를 다시 눌러 주세요.', 'This download address has expired. Press "Download all" again.'), why: 'expired' }
        : { error: L('주소가 맞지 않아요.', "This address isn't valid."), why: 'bad' })
    }
    const f = JZ.takeFile(v.job)
    res.on('close', f.done)
    res.setHeader('Content-Type', 'application/zip')
    res.setHeader('Content-Disposition', contentDisposition(f.name))
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    res.setHeader('Accept-Ranges', 'bytes')
    const rg = rangeOf(req.headers.range, f.size)
    if (rg === 'bad') { res.status(416).setHeader('Content-Range', `bytes */${f.size}`); return res.end() }
    if (rg) { res.status(206).setHeader('Content-Range', `bytes ${rg.start}-${rg.end}/${f.size}`); res.setHeader('Content-Length', String(rg.end - rg.start + 1)) } else res.setHeader('Content-Length', String(f.size))
    const body = fs.createReadStream(f.file, rg ? { start: rg.start, end: rg.end } : {})
    pipeline(body, res, (e) => { if (e && e.code !== 'ERR_STREAM_PREMATURE_CLOSE') JZ.logFail(v.job, 'send', { code: e.code || e.name }) })
  })
  r.get('/artifacts/:id/raw', tokenAuth, auth, async (req, res) => {
    let f
    try { f = await AZ.artifactFile(req.user, req.params.id) } catch (e) { return refuse(res, e) }
    let body
    try { body = await f.open() } catch (e) { return refuse(res, e) }
    res.setHeader('Content-Type', 'application/octet-stream')
    res.setHeader('Content-Length', String(f.size))
    res.setHeader('Content-Disposition', contentDisposition(f.name))
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'no-referrer')
    send(res, body, 'raw', f.size)
  })
  return r
}
