// 파일 하나를 보는 바깥 링크의 경로(lib/shareLinks.js — change openspec/changes/file-share-external-link, 스펙 file-share-link):
//   POST   /share-links                 {messageId}   (the sender) → {id, url, path, expiresAt, created, name, text, viewers} · 404 · 400 · 429 · 503
//   GET    /share-links/:id/viewers                   (the sender) → {viewers} · 404 anyone else
//   DELETE /share-links/:id                           (the sender) → {id, revoked} · 404 anyone else (again: no error)
//   GET    /share-links/t/:token                      (nobody signed in) → {name, kind, mode, from, expiresAt} · 404 gone (one body for every kind)
//   POST   /share-links/t/:token/open    [{again}]    (signed in, whoever) → {name, kind, mode, size, from, expiresAt, mine, raw, download}
//                                                      (again: true — the page renewing its addresses: not counted as an open)
//                                                      · 428 age: the age is not confirmed yet — nothing recorded
//   POST   /share-links/t/:token/age       {year}     (signed in, whoever) → {confirmed} · 403 under-age (nothing kept) · 400 year · 404
//   GET    /share-links/:id/raw?u&exp[&inline=1]&sig  (no token: the address is signed) → the bytes, Range 206 · 403 altered · 401 expired · 404
// The link page's routes are the address's company's (a signed-in person of another company does not move them — tenantMiddleware would, on a
// host-named install) and sign the person in by their token only: no team, no membership, no /api/me (the guest is put nowhere).
import express from 'express'
import { pipeline } from 'node:stream'
import { L } from '../lib/lang.js'
import { userFromJwt } from '../lib/supa.js'
import { multiTenant, hostTenant, withTenant } from '../lib/tenant.js'
import { contentDisposition } from '../lib/fileNames.js'
import * as SL from '../lib/shareLinks.js'
import * as AZ from '../lib/artifactsZip.js'
import { rangeOf } from './zip.js'

const refuse = (res, e) => {
  if (!(e instanceof SL.LinkError) && !e.status) console.warn('[share-links]', e.code || e.name || 'error', String(e.message || '').slice(0, 120))
  if (res.headersSent) return void res.destroy()
  res.status(e.status || 500).json({ error: e.status ? e.message : L('처리하지 못했어요.', "I couldn't do that."), ...(e.code ? { code: e.code } : {}) })
}
const h = (fn) => async (req, res) => {
  try {
    const out = await fn(req, res)
    if (out !== undefined && !res.headersSent) res.json(out)
  } catch (e) { refuse(res, e) }
}
// (nothing here is cached by anyone in between, and the address — the link's value in it — goes nowhere as a Referer)
const quiet = (req, res, next) => { res.setHeader('Cache-Control', 'no-store'); res.setHeader('Referrer-Policy', 'no-referrer'); next() }
// the address's company (multiTenant: host names); behind the gateway its X-Tenant-Id is already the address's
const here = (req, res, next) => (multiTenant() ? withTenant(hostTenant(req), next) : next())
// signed in by the token alone — whose account it is, nothing more
async function signedIn(req, res, next) {
  const jwt = String(req.headers.authorization || '').replace(/^Bearer /, '')
  let u
  try { u = jwt && await userFromJwt(jwt, { unavailable: true }) } catch { return res.status(503).set('X-Auth-Retry', '1').json({ error: 'auth unavailable' }) }
  if (!u) return res.status(401).json({ error: 'unauthorized' })
  const { displayName } = await import('../lib/people.js')
  const { q } = await import('../lib/supa.js')
  const [p] = await q('select name from pro_profile where user_id=$1', [u.id]).catch(() => [])
  req.viewer = { id: u.id, email: u.email || '', name: displayName({ profileName: p?.name, email: u.email, metaName: u.user_metadata?.name, metaFullName: u.user_metadata?.full_name }) }
  next()
}
// where the link's page is: this page's own address (the company's, behind the gateway) — lib/googleConnect.js pageBase
async function baseOf(req) {
  const G = await import('../lib/googleConnect.js')
  const origin = req.headers.origin || (() => { try { return new URL(String(req.headers.referer || '')).origin } catch { return '' } })()
  return G.pageBase(origin) || G.pageBase()
}

export function shareLinkRoutes(auth) {
  const r = express.Router()
  // the sender
  r.post('/share-links', quiet, auth, h(async (req) => SL.create(req.user, req.body?.messageId, { base: await baseOf(req) })))
  r.get('/share-links/:id/viewers', quiet, auth, h((req) => SL.viewers(req.user, req.params.id)))
  r.delete('/share-links/:id', quiet, auth, h((req) => SL.revoke(req.user, req.params.id)))
  // whoever has the link
  r.get('/share-links/t/:token', quiet, here, h((req) => SL.peek(req.params.token)))
  // the year of birth before a first look (만 14세 이상 — the onboarding's rule): kept, or 403 under-age with nothing kept
  r.post('/share-links/t/:token/age', quiet, here, signedIn, h((req) => SL.confirmAge(req.viewer, req.params.token, req.body?.year)))
  r.post('/share-links/t/:token/open', quiet, here, signedIn, h((req) => SL.open(req.viewer, req.params.token, { again: req.body?.again === true })))
  r.get('/share-links/:id/raw', here, async (req, res) => {
    let v = 'bad'
    try { v = SL.checkRaw(req.params.id, req.query) } catch { /* no key: refused */ }
    res.setHeader('Referrer-Policy', 'no-referrer')
    if (v !== 'ok') return res.status(v === 'expired' ? 401 : 403).json({ error: v === 'expired' ? L('주소가 만료됐어요. 다시 열어 주세요.', 'This address has expired. Please open it again.') : L('주소가 맞지 않아요.', "This address isn't valid.") })
    let f
    try { f = await SL.bytes(req.params.id) } catch (e) { return refuse(res, e) }
    const rg = rangeOf(req.headers.range, f.size)
    if (rg === 'bad') { res.status(416).setHeader('Content-Range', `bytes */${f.size}`); return res.end() }
    let body
    try { body = await AZ.openOf(f.src, f.size, rg || null) } catch (e) { return refuse(res, e) }
    // inline=1: what the page shows in place (a picture · a sound · a video) or opens in its own tab (a PDF — the browser's viewer; lib/apiHeaders.js
    // leaves those types unsandboxed, every other one is a sandboxed inert document); text is read by the page as text; anything else is a download
    const inline = req.query.inline === '1' && ['image', 'audio', 'video', 'pdf', 'text'].includes(f.view.mode)
    res.status(rg ? 206 : 200)
    res.setHeader('Content-Type', f.view.type)
    res.setHeader('Accept-Ranges', 'bytes')
    if (rg) { res.setHeader('Content-Range', `bytes ${rg.start}-${rg.end}/${f.size}`); res.setHeader('Content-Length', String(rg.end - rg.start + 1)) } else res.setHeader('Content-Length', String(f.size))
    res.setHeader('Content-Disposition', contentDisposition(f.name, { inline }))
    // (never kept: a link turned off shows nothing more, not even from the browser's cache)
    res.setHeader('Cache-Control', 'private, no-store')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    pipeline(body, res, (e) => { if (e && e.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.warn('[share-links] raw send', e.code || e.name || 'error') })
  })
  return r
}
