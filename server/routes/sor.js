// HTTP routes of the company's data (회사 자료 — lib/sor). What each person may see or do is asked in lib/sor/access.js, every time.
import express from 'express'
import * as S from '../lib/sor/index.js'
import * as CD from '../lib/companyData.js'
import { L } from '../lib/sor/say.js'

export function sorRoutes(auth) {
  const r = express.Router()
  const fail = (req, res, e) => {
    if (!e.status) console.warn('[company data]', req.method, req.path, e.code || '', e.message)
    if (!res.headersSent) res.status(e.status || 500).json({ error: e.status ? e.message : L('지금은 처리하지 못했어요. 잠시 뒤에 다시 해 주세요.', "This couldn't be done now. Try again shortly."), ...(e.code && e.status ? { code: e.code } : {}), ...(e.clash ? { clash: e.clash } : {}), ...(e.problems ? { problems: e.problems } : {}), ...(e.token ? { token: e.token } : {}) })
  }
  const h = (fn) => async (req, res) => { try { await S.assertReady(); res.json(await fn(req)) } catch (e) { fail(req, res, e) } }
  // an answer that comes as it is made: one JSON a line ({phase} … {answer} | {error, code}). It stops when the screen goes away
  const flow = (fn) => async (req, res) => {
    const gone = new AbortController(), line = (x) => { if (!res.writableEnded && !gone.signal.aborted) res.write(`${JSON.stringify(x)}\n`) }
    res.on('close', () => { if (!res.writableEnded) gone.abort() })
    try {
      await S.assertReady()
      res.set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' }); res.flushHeaders()
      let last = ''
      line({ answer: await fn(req, { signal: gone.signal, live: (now) => { const x = typeof now === 'string' ? { phase: now } : now, s = JSON.stringify(x); if (s !== last) { last = s; line(x) } } }) })
    } catch (e) {
      if (gone.signal.aborted) return
      if (!res.headersSent) return fail(req, res, e)
      if (!e.status) console.warn('[company data]', req.method, req.path, e.code || '', e.message)
      line({ error: e.status ? e.message : L('지금은 답을 만들지 못했어요. 잠시 뒤에 다시 해 주세요.', "The answer couldn't be made now. Try again shortly."), ...(e.code && e.status ? { code: e.code } : {}) })
    } finally { if (res.headersSent && !res.writableEnded) res.end() }
  }
  const me = (q) => ({ id: q.user.id, name: q.user.name, email: q.user.email, jwt: q.session.access_token })
  const b = (q) => q.body || {}, c = (q) => (typeof q.query.c === 'string' && q.query.c ? q.query.c : null)
  const file = express.raw({ type: () => true, limit: '20mb' })
  r.get('/data', auth, h((q) => S.model(me(q))))
  // the structure
  r.post('/data/talk', auth, h((q) => S.talk.talk(me(q), b(q))))
  r.post('/data/preview', auth, h((q) => S.preview(me(q), b(q))))
  r.post('/data/apply', auth, h((q) => S.apply(me(q), b(q))))
  r.post('/data/suggest', auth, h((q) => S.suggest(me(q), b(q))))
  r.get('/data/keeping', auth, h((q) => S.keeping(me(q))))
  r.get('/data/changes', auth, h((q) => S.changes(me(q))))
  r.get('/data/changes/:id', auth, h((q) => S.change(me(q), q.params.id)))
  r.post('/data/changes/:id/decide', auth, h((q) => S.decide(me(q), q.params.id, b(q))))
  r.post('/data/changes/:id/undo', auth, h((q) => S.undo(me(q), q.params.id, b(q))))
  // the processes that keep data
  r.get('/data/processes/candidates', auth, h((q) => S.candidates(me(q))))
  r.post('/data/processes/propose', auth, h((q) => S.propose(me(q), { kind: b(q).kind, key: b(q).key })))
  r.post('/data/processes', auth, h((q) => S.confirm(me(q), b(q))))
  r.get('/data/processes/:id', auth, h((q) => S.binding(me(q), q.params.id)))
  r.put('/data/processes/:id/state', auth, h((q) => S.setState(me(q), q.params.id, b(q))))
  // where a table's columns come from, and changing that
  r.get('/data/tables/:t/source', auth, h((q) => S.source.of(me(q), q.params.t)))
  r.get('/data/tables/:t/moved', auth, h((q) => S.source.moved(me(q), q.params.t)))
  r.post('/data/source/preview', auth, h((q) => S.source.preview(me(q), b(q))))
  r.post('/data/source', auth, h((q) => S.source.change(me(q), b(q))))
  r.post('/data/source/suggest', auth, h((q) => S.source.suggest(me(q), b(q))))
  // the rows people took out of it
  r.get('/data/tables/:t/taken', auth, h((q) => S.putback.taken(me(q), q.params.t)))
  r.post('/data/tables/:t/back', auth, h((q) => S.putback.back(me(q), q.params.t, b(q).row)))
  r.put('/data/tables/:t/owner', auth, h((q) => S.setOwner(me(q), q.params.t, b(q))))
  // rows
  r.get('/data/tables/:t/rows', auth, h((q) => S.rows.list(me(q), c(q), q.params.t, { search: String(q.query.search || ''), page: q.query.page, sort: q.query.sort, dir: q.query.dir, by: q.query.by, row: q.query.row, open: q.query.open === '1' })))
  r.post('/data/tables/:t/rows', auth, h((q) => S.rows.add(me(q), c(q), q.params.t, b(q))))
  r.get('/data/tables/:t/pick', auth, h((q) => S.pick(me(q), q.params.t, { connection: c(q), search: String(q.query.search || ''), ids: q.query.ids ? String(q.query.ids).split(',') : null })))
  r.get('/data/tables/:t/made', auth, h((q) => S.madeBy(me(q), { case: q.query.case, table: q.params.t })))
  r.get('/data/tables/:t/rows/:id', auth, h((q) => S.rows.get(me(q), c(q), q.params.t, q.params.id)))
  r.put('/data/tables/:t/rows/:id', auth, h((q) => S.rows.edit(me(q), c(q), q.params.t, q.params.id, b(q))))
  r.delete('/data/tables/:t/rows/:id', auth, h((q) => S.rows.remove(me(q), c(q), q.params.t, q.params.id)))
  r.get('/data/tables/:t/rows/:id/history', auth, h((q) => S.rows.history(me(q), c(q), q.params.t, q.params.id)))
  r.post('/data/tables/:t/rows/:id/erase', auth, h((q) => S.rows.erase(me(q), c(q), q.params.t, q.params.id, b(q))))
  r.post('/data/tables/:t/names', auth, h((q) => S.namesToMatch(me(q), { table: q.params.t, column: b(q).column, into: b(q).into })))
  // excel
  r.get('/data/tables/:t/sheet.xlsx', auth, async (q, res) => { try { await S.assertReady(); const x = await S.sheet.download(me(q), c(q), q.params.t); res.setHeader('Content-Type', x.mime); res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(x.name)}`); res.send(x.buf) } catch (e) { fail(q, res, e) } })
  r.post('/data/tables/:t/sheet', auth, h((q) => S.sheet.open(me(q), c(q), q.params.t)))
  r.post('/data/tables/:t/sheet-saved', auth, h((q) => S.sheet.saved(me(q), c(q), q.params.t, b(q))))
  r.post('/data/tables/:t/sheet-settle', auth, h((q) => S.sheet.settle(me(q), c(q), q.params.t, b(q))))
  r.post('/data/tables/:t/import-look', auth, file, h((q) => S.sheet.look(me(q), q.params.t, q.body)))
  r.post('/data/tables/:t/import', auth, file, h((q) => S.sheet.bring(me(q), q.params.t, q.body, { map: JSON.parse(String(q.query.map || '{}')), go: q.query.go === '1', twice: q.query.twice })))
  // to check
  r.get('/data/issues', auth, h((q) => S.issues.list(me(q), { process: q.query.process || null, table: q.query.table || null })))
  r.post('/data/issues/:id', auth, h((q) => S.issues.answer(me(q), q.params.id, b(q))))
  // statistics
  r.post('/data/ask', auth, flow((q, on) => S.ask(me(q), { text: b(q).text, scope: b(q).scope, history: b(q).history, about: b(q).about }, on)))
  const again = (q, on) => S.stats.again(me(q), { plan: b(q).plan, connection: b(q).connection || null, question: b(q).question || null, saved: b(q).saved || null }, on)
  r.post('/data/stats/run', auth, (q, res) => (String(q.headers.accept || '').includes('application/x-ndjson') ? flow(again)(q, res) : h(async () => { const a = await again(q, {}); if (a.kind === 'busy') throw Object.assign(new Error(a.message), { status: 503, code: 'busy' }); return a.result })(q, res)))
  r.get('/data/stats', auth, h((q) => S.saved.list(me(q))))
  r.post('/data/stats', auth, h((q) => S.saved.save(me(q), { name: b(q).name, plan: b(q).plan, connection: b(q).connection || null })))
  r.delete('/data/stats/:id', auth, h((q) => S.saved.putAway(me(q), q.params.id)))
  r.post('/data/stats/:id/back', auth, h((q) => S.saved.bring(me(q), q.params.id)))
  // the tables gathered from the originals each time they are looked at
  r.get('/data/gathered', auth, h((q) => S.gather.list(me(q))))
  r.post('/data/gathered/preview', auth, h((q) => S.gather.preview(me(q), b(q))))
  r.post('/data/gathered', auth, h((q) => S.gather.make(me(q), b(q))))
  r.get('/data/gathered/:id', auth, h((q) => S.gather.rows(me(q), q.params.id, { page: q.query.page, search: String(q.query.search || '') })))
  r.put('/data/gathered/:id', auth, h((q) => S.gather.rename(me(q), q.params.id, b(q))))
  r.delete('/data/gathered/:id', auth, h((q) => S.saved.putAway(me(q), q.params.id)))
  r.post('/data/gathered/:id/restore', auth, h((q) => S.saved.bring(me(q), q.params.id)))
  r.put('/data/gathered/:id/value', auth, h((q) => S.gather.edit(me(q), q.params.id, b(q))))
  r.get('/data/gathered/:id/history', auth, h((q) => S.gather.history(me(q), q.params.id, { case: q.query.case, column: q.query.column })))
  for (const what of ['settle', 'undo', 'erase']) r.post(`/data/gathered/:id/${what}`, auth, h((q) => S.gather[what](me(q), q.params.id, b(q))))
  r.get('/data/gathered/:id/taken', auth, h((q) => S.gather.taken(me(q), q.params.id)))
  r.post('/data/gathered/:id/back', auth, h((q) => S.gather.back(me(q), q.params.id, b(q).case)))
  r.post('/data/gathered/:id/raise-preview', auth, h((q) => S.gather.raisePreview(me(q), q.params.id, b(q))))
  r.post('/data/gathered/:id/raise', auth, h((q) => S.gather.raise(me(q), q.params.id, b(q))))
  // what to ask, and what I asked
  r.get('/data/hints', auth, h((q) => S.hints.forUser(me(q), { process: typeof q.query.process === 'string' && q.query.process ? q.query.process : null })))
  r.get('/data/questions', auth, h(async (q) => ({ list: await S.questions.mine(me(q)) })))
  // what is being read for a question: stopped, or read once more by the same plan
  r.post('/data/questions/:id/stop', auth, h((q) => S.reading.stop(me(q), q.params.id)))
  r.post('/data/questions/:id/read', auth, flow((q, on) => CD.redo(me(q), q.params.id, { ...on, message: b(q).message || null })))
  // asked in a room where not all of it may be told: what I may see, into my own chat
  r.post('/data/questions/:id/alone', auth, flow((q, on) => CD.alone(me(q), q.params.id, on)))
  r.delete('/data/questions/:id', auth, h((q) => S.questions.forget(me(q), q.params.id)))
  r.delete('/data/questions', auth, h((q) => S.questions.forgetAll(me(q))))
  // databases of the company's own
  r.post('/data/connections/look', auth, h((q) => S.outside.look(me(q), b(q))))
  r.post('/data/connections', auth, h((q) => S.outside.connect(me(q), b(q))))
  r.put('/data/connections/:id', auth, h((q) => S.outside.describe(me(q), q.params.id, b(q))))
  r.delete('/data/connections/:id', auth, h((q) => S.outside.disconnect(me(q), q.params.id)))
  return r
}
