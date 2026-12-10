// HTTP routes for downloading a view's files (lib/artifactsZip.js — change openspec/changes/artifacts-download-all):
//   POST /artifacts/zip     {ids, name, under?}  → application/zip (X-Zip-Count · X-Zip-Skipped · X-Zip-Bytes), or {error, why} — 400 · 404 none ·
//                                                   413 too-big · 409 busy | mine
//   GET  /artifacts/:id/raw (?token= as well)    → one card's file, under the name the page shows
// Every request checks the person's access to each card the way opening it does (lib/fileCards.js cardsFor · cardFor). Nothing here
// writes a file's name to the log.
import express from 'express'
import { pipeline } from 'node:stream'
import * as AZ from '../lib/artifactsZip.js'
import { L } from '../lib/lang.js'
import { contentDisposition } from '../lib/fileNames.js'

const refuse = (res, e) => {
  if (!e.status) console.warn('[artifacts] zip', e.code || e.name || 'error')
  res.status(e.status || 500).json({ error: e.status ? e.message : L('내려받기 파일을 만들지 못했어요. 잠시 후 다시 시도해 주세요.', "Couldn't make the download. Please try again in a moment."), ...(e.why ? { why: e.why } : {}) })
}
// (one who stops reading for two minutes gives the download up — its files are closed then, as the kept files' zip — routes/folders.js)
const IDLE_MS = 120_000
function send(res, stream, what) {
  res.setTimeout(IDLE_MS, () => res.destroy())
  pipeline(stream, res, (e) => { if (e && e.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.warn(`[artifacts] ${what}`, e.code || e.message) })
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
    send(res, z.stream, 'zip')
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
    send(res, body, 'raw')
  })
  return r
}
