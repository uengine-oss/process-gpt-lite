// HTTP routes for process definitions, instances, work items and files.
import express from 'express'
import crypto from 'node:crypto'
import { config } from '../config.js'
import { L } from '../lib/lang.js'
import { q, admin } from '../lib/supa.js'
import * as proc from '../lib/processes.js'
import { hiddenTodos, hideTodo } from '../lib/homeCards.js'
import * as engine from '../lib/engine.js'
import { updateMessage } from '../lib/store.js'
import { saveGenerated, installGeneratedSkills } from '../lib/generated.js'
import { markOpened } from '../lib/improve/signal.js'
import { retryNow } from '../lib/stepRetry.js'
import { NAMES } from '../lib/boards/permits.js'
import { linkInstance } from '../lib/folders/threadFolders.js'

export function processRoutes(auth) {
  const r = express.Router()

  r.get('/processes', auth, async (req, res) => res.json(await proc.listDefinitions(req.query.q)))
  r.get('/processes/:id', auth, async (req, res) => {
    const d = await proc.getDefinition(req.params.id)
    if (!d) return res.status(404).end()
    const RF = await import('../lib/stepUi/refs.js')
    res.json(d.startForm ? { ...d, startForm: RF.withRefs(d.startForm, await RF.startRefs(req.user, d)) } : d)
  })
  r.get('/processes/:id/bpmn', auth, async (req, res) => {
    const xml = await proc.getBpmn(req.params.id)
    return xml ? res.type('application/xml').send(xml) : res.status(404).end()
  })
  // does what is written meet the step's completion criteria — before a start, before a hand-in (change start-fills-first-step — lib/stepCheck.js)
  const checked = (fn) => async (req, res) => {
    try { res.json({ check: await fn(req) }) } catch (e) { console.warn('[check]', e.message); res.status(e.status || 500).json({ error: e.message, ...(e.code && e.status ? { code: e.code } : {}) }) }
  }
  r.post('/processes/:id/start/check', auth, checked(async (req) => (await import('../lib/firstStep.js')).checkDefStart(req.user, req.params.id, req.body?.values || {})))
  r.post('/todos/:id/check', auth, checked((req) => engine.checkTodo({ me: req.user, todoId: req.params.id, values: req.body?.values || {}, a2ui: req.body?.a2ui || null })))
  r.post('/processes/:id/start', auth, async (req, res) => {
    try {
      const out = await engine.startProcess({ me: req.user, session: req.session, defId: req.params.id, values: req.body.values || {}, messageId: req.body.messageId, check: typeof req.body.check === 'string' ? req.body.check : null })
      // started from a project with a folder: its agent steps work on the project's variation (lib/folders/threadFolders.js)
      await linkInstance(req.user.id, req.body.messageId, out?.instId).catch((e) => console.warn('[start] project folder', e.message))
      // started inside a project (its conversation's process card, or a board filtered by it — projectId): the case hangs on that project
      // (lib/boards/projects.js — change process-board-first-workitem-view)
      const project = await import('../lib/boards/projects.js').then((PJ) => PJ.linkStarted(req.user, { instId: out?.instId, projectId: req.body.projectId, messageId: req.body.messageId })).catch(() => null)
      res.json(project ? { ...out, project } : out)
    } catch (e) { console.warn('[start]', e.message); res.status(e.status || 500).json({ error: e.message, ...(e.code && e.status ? { code: e.code } : {}) }) }
  })

  r.get('/instances', auth, async (req, res) => res.json(await proc.listInstances({ userEmail: req.user.email, userId: req.user.id, status: req.query.status })))
  r.get('/instances/:id', auth, async (req, res) => {
    if (!(await proc.canSeeInstance(req.params.id, req.user))) return res.status(403).json({ error: '이 프로세스를 볼 권한이 없어요.' })
    const d = await proc.getInstance(req.params.id, req.user)
    if (!d) return res.status(404).end()
    // one conversation per instance and person, created on first view (or by a mail / schedule that started it);
    // its work folder when a mail started it and the person may open it (lib/mailWork.js — the page's 「작업 폴더」)
    // its steps run by a CLI agent on the assignee's desktop (lib/localAgents): waiting, running, done — the page's 「로컬 에이전트」
    // (the three read at once — one after another they held the page's first paint: 2026-12-25 PO recording, the page blank for 3 · 4 seconds)
    const [workFolder, localRuns, threadId] = await Promise.all([
      import('../lib/mailWork.js').then((W) => W.folderView(req.params.id, req.user)).catch((e) => { console.warn('[instances] work folder', e.message); return null }),
      import('../lib/localAgents/steps.js').then((L) => L.instanceView(req.params.id, req.user)).catch((e) => { console.warn('[instances] local runs', e.message); return [] }),
      engine.instanceThread(req.user.id, req.params.id, d.inst.display_name || d.inst.proc_inst_name || d.def?.name),
    ])
    // rooms of this case still titled with a stand-in take the engine's name once it has one (lib/instanceName.js — not waited for)
    import('../lib/instanceName.js').then((N) => N.retitleThreads(d.inst, d.def)).catch((e) => console.warn('[instances] rooms', e.message))
    res.json({ ...d, workFolder, localRuns, threadId })
  })

  // (a work item put away from Home is marked, not left out: Home hides it, everything else still lists it)
  r.get('/todos', auth, async (req, res) => {
    const [list, hidden] = await Promise.all([proc.myTodos(req.user), hiddenTodos(req.user.id)])
    res.json(list.map((t) => (hidden.has(String(t.id)) ? { ...t, home_hidden: true } : t)))
  })
  // Home is notifications: a work item's card can be put away; the work item stays mine (루틴 lists it)
  r.post('/todos/:id/dismiss', auth, async (req, res) => {
    const t = (await proc.myTodos(req.user)).find((x) => String(x.id) === String(req.params.id))
    if (!t) return res.status(404).end()
    await hideTodo(req.user.id, t.id, t.activity_name)
    res.json({ ok: true })
  })
  // a work item — its words, draft and activity — is read by whoever may see its case (lib/processes.js readableTodo: 404 · 403)
  const seen = (fn) => async (req, res) => {
    try { await proc.readableTodo(req.params.id, req.user); await fn(req, res) } catch (e) {
      if (!e.status) console.warn('[todos]', e.message)
      if (!res.headersSent) res.status(e.status || 500).json({ error: e.status ? e.message : L('할 일을 읽지 못했어요.', "The work item couldn't be read."), ...(e.code ? { code: e.code } : {}) })
    }
  }
  r.get('/todos/:id', auth, seen(async (req, res) => {
    const d = await proc.getTodo(req.params.id, { ui: true, me: req.user })
    if (!d) return res.status(404).end()
    // the assignee opening the item is when the person started on it (lib/improve/signal.js)
    markOpened(d.todo, req.user).catch((e) => console.warn('[improve] opened', e.message))
    // the file the step leaves, on the chat's card as on the work screen (lib/boards/deliverable.js — change process-board-case-flow D11)
    if (d.uiPlain && d.may) {
      const { docOfTodo } = await import('../lib/boards/deliverable.js')
      const doc = docOfTodo(d)
      if (doc) Object.assign(d, { doc, may: { ...d.may, document: { ...d.may.decide, label: NAMES.document() } } })
    }
    res.json(d)
  }))
  // save a generated definition (deepagents process_result) the way the process-gpt UI's save button does
  r.post('/drafts/:msgId/save', auth, async (req, res) => {
    const [m] = await q(`select m.* from pro_messages m join pro_threads t on t.id=m.thread_id where m.id=$1 and t.user_id=$2 and m.kind='process_draft'`, [req.params.msgId, req.user.id])
    if (!m) return res.status(404).end()
    try {
      const saved = await saveGenerated(m.content.contract, m.content.workDir)
      // the generation's own skills, so its agent steps find them (lib/generated.js)
      saved.skills_installed = await installGeneratedSkills(m.content.workDir, { jwt: req.session?.access_token, ownerId: req.user.id }).catch((e) => { console.warn('[save-generated] skills', e.message); return [] })
      await updateMessage(req.user.id, m.id, { state: 'saved', defId: saved.proc_def_id, saved })
      res.json(saved)
    } catch (e) {
      console.warn('[save-generated]', e.message)
      res.status(500).json({ error: e.message })
    }
  })

  // Home action → the instance page, where the form is (no card in the chat)
  r.post('/todos/:id/open', auth, seen(async (req, res) => res.json({ instId: (await proc.readableTodo(req.params.id, req.user)).proc_inst_id })))
  // What an agent did on a step: process-gpt's events log (tool calls, shell commands, notices).
  r.get('/todos/:id/events', auth, seen(async (req, res) => {
    const rows = await q(`select timestamp, event_type, crew_type, data from events where todo_id=$1 order by timestamp asc, id asc limit 800`, [req.params.id])
    res.json(rows)
  }))

  // 「다시 시도」 on an agent step that stopped on an error (lib/stepRetry.js)
  r.post('/todos/:id/retry', auth, async (req, res) => {
    try { res.json(await retryNow(req.user, req.params.id, proc.canSeeInstance)) }
    catch (e) { res.status(e.status || 500).json({ error: e.message }) }
  })

  r.post('/todos/:id/submit', auth, async (req, res) => {
    try {
      res.json(await engine.submitTodo({ me: req.user, session: req.session, todoId: req.params.id, values: req.body.values || {}, messageId: req.body.messageId, a2ui: req.body.a2ui || null, check: typeof req.body.check === 'string' ? req.body.check : null,
        decision: req.body.decision && typeof req.body.decision === 'object' ? { to: String(req.body.decision.to || '').slice(0, 300), reason: String(req.body.decision.reason || '').slice(0, 1000) } : null }))
    } catch (e) { console.warn('[submit]', e.message); res.status(e.status || 500).json({ error: e.message, ...(e.code ? { code: e.code } : {}) }) }
  })

  // form file fields: data URL in, public storage URL out
  r.post('/files', auth, async (req, res) => {
    const { name, type, data } = req.body
    const buf = Buffer.from(String(data).split(',')[1] || '', 'base64')
    if (buf.length > 20 * 1024 * 1024) return res.status(413).json({ error: 'too large' })
    const key = `${config.tenantId}/pgpt-pro/${req.user.id}/${crypto.randomUUID()}-${String(name || 'file').replace(/[^\w.-]/g, '_')}` // (storage keys are ASCII; the name goes beside the address)
    const { error } = await admin.storage.from('files').upload(key, buf, { contentType: type || 'application/octet-stream' })
    if (error) return res.status(500).json({ error: error.message })
    const { data: pub } = admin.storage.from('files').getPublicUrl(key)
    res.json({ name, url: pub.publicUrl, path: key, size: buf.length, type })
  })

  return r
}
