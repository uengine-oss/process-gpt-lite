// The person's Google connection as Settings, a sheet panel and the page a connection comes back to show it (spec google-connect
// 「Google 연결은 로그인한 계정으로 한 번에」):
//   GET /api/auth/google/status → { enabled, connected, email, loginEmail, other, read, write, notice }
//     email: the connected Google account · loginEmail: the signed-in (SSO) address · other: they differ (notice: what to say)
// Only the person's own; made from what the vault already keeps (lib/sheetPanels/gsheet.js googleStatus) — no token, nothing stored.
import express from 'express'
import { googleStatus } from '../lib/sheetPanels/gsheet.js'

export function googleAccountRoutes(auth) {
  const r = express.Router()
  r.get('/auth/google/status', auth, async (req, res) => {
    res.set('Cache-Control', 'no-store')
    try { res.json(await googleStatus(req.user.id, req.user.email)) } catch (e) {
      console.warn('[google status]', e.code || e.name)
      res.status(500).json({ error: 'status unavailable' })
    }
  })
  return r
}
