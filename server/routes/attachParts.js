// A chat attachment sent in parts (lib/bigUpload.js — change video-attachment-upload), each request a few MB:
//   POST   /attachments/parts              {name, size, type} → {id, part, parts, have: []}
//   GET    /attachments/parts/:id          → {part, parts, size, have: [n, …]}      a cut upload goes on from here
//   PUT    /attachments/parts/:id/:n       the part's bytes (n from 1) — sent again, it is the same part
//   POST   /attachments/parts/:id/finish   → the attachment (as POST /attachments answers); 409 {missing} while parts are not here
//   DELETE /attachments/parts/:id          the upload given up: its parts are removed
//   GET    /attachments/video/:id/raw      ?u&exp&sig  a long video's bytes by its signed address (Range: a player seeks)
import express from 'express'
import { pipeline } from 'node:stream'
import * as B from '../lib/bigUpload.js'
import { asTenantOf } from '../lib/tenant.js'
import { L } from '../lib/lang.js'
import { contentDisposition } from '../lib/fileNames.js'
import { rangeOf } from './zip.js'

const refuse = (res, e) => {
  if (!e.status || e.status >= 500) console.warn('[big-upload]', e.code || e.name || 'error', String(e.message || '').slice(0, 120))
  if (res.headersSent) return res.destroy()
  res.status(e.status || 500).json({ error: e.expose ? e.message : L('올리지 못했어요. 잠시 뒤 다시 해 주세요.', 'It could not be uploaded. Try again in a moment.'), ...(e.missing ? { missing: e.missing } : {}) })
}
const answer = (fn) => async (req, res) => { try { res.json(await fn(req)) } catch (e) { refuse(res, e) } }

export function attachPartRoutes(auth) {
  const r = express.Router()
  r.post('/attachments/parts', auth, answer((req) => B.start(req.user, req.body || {})))
  r.get('/attachments/parts/:id', auth, answer((req) => B.status(req.user, req.params.id)))
  r.put('/attachments/parts/:id/:n', auth, express.raw({ type: () => true, limit: B.PART }), answer((req) => B.putPart(req.user, req.params.id, req.params.n, req.body)))
  r.post('/attachments/parts/:id/finish', auth, answer((req) => B.finish(req.user, req.params.id)))
  r.delete('/attachments/parts/:id', auth, answer((req) => B.cancel(req.user, req.params.id)))
  r.get('/attachments/video/:id/raw', (req, res) => asTenantOf(String(req.query.u || ''), async () => {
    try {
      const ok = B.linkOk(req.params.id, req.query)
      if (ok !== 'ok') return res.status(ok === 'expired' ? 401 : 403).json({ error: ok === 'expired' ? L('주소가 만료됐어요. 다시 열어 주세요.', 'This address has expired. Please open it again.') : L('주소가 맞지 않아요.', "This address isn't valid.") })
      const f = await B.about(req.query.u, req.params.id)
      const rg = rangeOf(req.headers.range, f.size)
      if (rg === 'bad') return res.status(416).setHeader('Content-Range', `bytes */${f.size}`).end()
      res.setHeader('Content-Type', f.type)
      res.setHeader('X-Content-Type-Options', 'nosniff')
      res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'")
      res.setHeader('Content-Disposition', contentDisposition(f.name, { inline: true }))
      res.setHeader('Cache-Control', 'private, max-age=60')
      res.setHeader('Referrer-Policy', 'no-referrer')
      res.setHeader('Accept-Ranges', 'bytes')
      if (rg) res.status(206).setHeader('Content-Range', `bytes ${rg.start}-${rg.end}/${f.size}`)
      res.setHeader('Content-Length', String(rg ? rg.end - rg.start + 1 : f.size))
      pipeline(B.stream(req.query.u, req.params.id, f.size, rg || null), res, (e) => { if (e && e.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.warn('[big-upload] raw', e.code || e.name) })
    } catch (e) { refuse(res, e) }
  }))
  return r
}
