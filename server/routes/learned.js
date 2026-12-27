// Learned ways (change learn-from-raised-model, spec learned-ways): the person's own only.
//   POST /api/learned/answers/:msgId          {answer: good | no}
//   GET · POST /api/learned/answers/:msgId/draft      the draft · make it
//   POST /api/learned/answers/:msgId/save     {name, description, body}
//   GET  /api/learned/ways · /ways/:skill?v=  ·  POST /ways/:skill {do: rest | resume | remove | restore | keep | version, v, msgId}
//   GET  /ways/:skill/cases · DELETE /cases/:id        the cases a way is written from
//   POST /links/:id {keep}                    a guide above two ways: keep it or not
//   GET  /api/admin/learned                   the company's sums (administrators)
import { Router } from 'express'
import { L } from '../lib/lang.js'
import * as W from '../lib/learned/ways.js'

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
export function learnedRoutes(auth, { isAdmin, retentionDays = async () => 90, ask, saveMs = 8000 } = {}) {
  const r = Router()
  const h = (fn) => async (req, res) => {
    res.set('Cache-Control', 'no-store')
    try {
      if (req.params.msgId && !UUID.test(req.params.msgId)) return res.status(404).end()
      res.json(await fn(req))
    } catch (e) {
      if (!e.status) console.warn('[learned]', e.message)
      res.status(e.status || (e.code === '42P01' || e.code === '42703' ? 503 : 500)).json({ error: e.status ? e.message : L('지금은 할 수 없어요. 잠시 뒤에 다시 해 주세요.', "Can't do this right now. Please try again in a moment."), code: e.status ? e.code : 'failed', ...(e.data || {}) })
    }
  }
  const at = '/api/learned/answers/:msgId'
  r.post(at, auth, h((req) => W.answer(req.user, req.params.msgId, req.body?.answer === 'good' ? 'good' : 'no')))
  r.get(`${at}/draft`, auth, h(async (req) => (await W.draftOf(req.user, req.params.msgId)) || { state: 'none' }))
  r.post(`${at}/draft`, auth, h(async (req) => ({ state: (await W.makeDraft(req.user, req.params.msgId, { ask })).state })))
  // (a text the person changed is tested again on every case: that may outlast a request, and then the page asks for the draft as it does while it is made)
  r.post(`${at}/save`, auth, h((req) => {
    const done = W.save(req.user, req.params.msgId, req.body || {}, { ask })
    done.catch(() => {})
    let t
    return Promise.race([done, new Promise((ok) => { t = setTimeout(() => ok({ state: 'saving' }), saveMs) })]).finally(() => clearTimeout(t))
  }))
  r.get('/api/learned/ways', auth, h(async (req) => ({ on: await W.learnOn(), days: await retentionDays(), ways: await W.listWays(req.user), links: await W.listLinks(req.user), loose: await W.looseCases(req.user), today: await W.usage(req.user) })))
  r.get('/api/learned/ways/:skill/cases', auth, h((req) => W.wayCases(req.user, req.params.skill)))
  const id = (req) => { if (!UUID.test(req.params.id)) throw Object.assign(new Error('not found'), { status: 404 }); return req.params.id }
  r.delete('/api/learned/cases/:id', auth, h((req) => W.dropCase(req.user, id(req))))
  r.post('/api/learned/links/:id', auth, h((req) => W.answerLink(req.user, id(req), req.body?.keep === true)))
  r.get('/api/learned/ways/:skill', auth, h((req) => W.wayText(req.user, req.params.skill, req.query.v || null)))
  r.post('/api/learned/ways/:skill', auth, h((req) => W.act(req.user, req.params.skill, String(req.body?.do || ''), req.body?.v, UUID.test(String(req.body?.msgId || '')) ? req.body.msgId : null)))
  r.get('/api/admin/learned', auth, h(async (req) => {
    if (!(await isAdmin(req.user).catch(() => false))) throw Object.assign(new Error(L('회사 관리자만 볼 수 있어요.', 'Only company administrators can see this.')), { status: 403 })
    return { days: await retentionDays(), ...(await W.totals()), today: await W.usage() }
  }))
  return r
}
