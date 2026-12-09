// HTTP routes for a ZIP opened as a folder (lib/zipFolder.js — change openspec/changes/zip-as-folder). Every request checks the person's
// access to the original (the mail's attachment, the file card, the shared folder's file) the way the original's own routes do.
//   POST /zip/list    {from}        → {name, size, count, total, encrypted, skipped, limits, entries: [{path, dir?, size?, why?}]}
//   POST /zip/link    {from, path}  → {name, path, size, url, download, textTooLarge?}   signed addresses of GET /zip/raw (15 minutes)
//   POST /zip/editor  {from, path}  → {name, path, url}                                 a signed storage address an editor opens (10 minutes)
//   GET  /zip/raw     ?f&e&u&exp[&d]&sig   (no sign-in token)                          the entry's bytes — checked again every time
// Nothing here writes an archive's or an entry's name to the log.
import express from 'express'
import fs from 'node:fs'
import * as ZF from '../lib/zipFolder.js'
import { asTenantOf } from '../lib/tenant.js'
import { L } from '../lib/lang.js'
import { contentDisposition } from '../lib/fileNames.js'

const send = (res, p) => p.then((x) => res.json(x)).catch((e) => {
  if (!e.status) console.warn('[zip]', e.code || e.name || 'error')
  res.status(e.status || 500).json({ error: e.status ? e.message : L('압축 파일을 열지 못했어요. 잠시 후 다시 시도해 주세요.', "Couldn't open the archive. Please try again in a moment."), ...(e.code && typeof e.code === 'string' ? { code: e.code } : {}) })
})

// one byte range of a file this long (a player seeks; Safari plays only so) → {start, end} | 'bad' | null (the whole)
export function rangeOf(h, size) {
  const m = /^bytes=(\d*)-(\d*)$/.exec(String(h || '').trim())
  if (!m || (!m[1] && !m[2])) return null
  let start = m[1] ? Number(m[1]) : Math.max(0, size - Number(m[2]))
  let end = m[1] && m[2] ? Math.min(Number(m[2]), size - 1) : size - 1
  if (!m[1]) end = size - 1
  return start <= end && start < size ? { start, end } : 'bad'
}

export function zipRoutes(auth) {
  const r = express.Router()
  r.post('/zip/list', auth, (req, res) => send(res, ZF.list(req.user, req.body?.from)))
  r.post('/zip/link', auth, (req, res) => send(res, ZF.link(req.user, req.body?.from, req.body?.path)))
  r.post('/zip/editor', auth, (req, res) => send(res, ZF.editor(req.user, req.body?.from, req.body?.path)))
  r.get('/zip/raw', (req, res) => {
    let v = { v: 'bad' }
    try { v = ZF.checkLink(req.query) } catch { /* no key: refused */ }
    if (v.v !== 'ok') return res.status(v.v === 'expired' ? 401 : 403).json({ error: v.v === 'expired' ? L('주소가 만료됐어요. 다시 열어 주세요.', 'This address has expired. Please open it again.') : L('주소가 맞지 않아요.', "This address isn't valid.") })
    // (a valid signature only says who asks — the original's access check follows, for that person, in their company)
    const u = String(req.query.u).toLowerCase()
    return asTenantOf(u, async () => {
      let f = null
      try {
        f = await ZF.rawOf({ id: u }, v.from, v.path)
        res.setHeader('Content-Type', f.type)
        res.setHeader('X-Content-Type-Options', 'nosniff')
        // (nothing in it runs on this origin — an SVG opened by itself draws, its script does not)
        res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'")
        const inline = !v.download && /^(image|audio|video)\//.test(f.type)
        res.setHeader('Content-Disposition', contentDisposition(f.name, { inline }))
        res.setHeader('Cache-Control', 'private, max-age=60')
        res.setHeader('Referrer-Policy', 'no-referrer')
        let body
        if (f.file) {
          res.setHeader('Accept-Ranges', 'bytes')
          const rg = rangeOf(req.headers.range, f.size)
          if (rg === 'bad') { res.status(416).setHeader('Content-Range', `bytes */${f.size}`); return res.end() }
          if (rg) { res.status(206).setHeader('Content-Range', `bytes ${rg.start}-${rg.end}/${f.size}`); res.setHeader('Content-Length', String(rg.end - rg.start + 1)) } else res.setHeader('Content-Length', String(f.size))
          body = fs.createReadStream(f.file, rg ? { start: rg.start, end: rg.end } : {})
        } else {
          // (a large entry, unpacked as it goes: no length promised beforehand — a damaged one stops the response)
          body = await f.stream()
        }
        await new Promise((ok) => { body.on('error', () => { res.destroy(); ok() }); res.on('close', () => { body.destroy(); ok() }); body.pipe(res) })
      } catch (e) {
        if (!e.status) console.warn('[zip] raw', e.code || e.name || 'error')
        if (!res.headersSent) res.status(e.status || 500).json({ error: e.status ? e.message : L('파일을 가져오지 못했어요.', "Couldn't fetch the file."), ...(typeof e.code === 'string' ? { code: e.code } : {}) })
        else res.destroy()
      } finally { f?.release?.() }
    })
  })
  return r
}
