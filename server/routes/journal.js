// The run journal, read by its person (lib/runJournal.js — 2026-12-01 「시스템 내에도 뭔가 로그를 남겨서 포스트모템이 가능하도록 해봐」):
//   GET /api/journal?task=<browser task card id>   one task: where it ran, each action and its time, stalls, what it asked, how it ended —
//                                                  and the agent's calls that named it
//   GET /api/journal?thread=<thread id>            a chat: its agent turns, its browser tasks and the Lite tools its agent called
//   GET /api/journal?source=route            a company administrator's own rows of unexpected route errors (lib/routeErrors.js)
//   &since=<ISO>                                   from that time on, the same moment included (a card that is still running asks again and drops what it has)
// Only the signed-in person's own rows — anyone else gets an empty list, never another person's.
import express from 'express'
import * as journal from '../lib/runJournal.js'

export function journalRoutes(auth) {
  const r = express.Router()
  r.get('/journal', auth, async (req, res) => {
    const task = typeof req.query.task === 'string' ? req.query.task.slice(0, 80) : null
    const thread = typeof req.query.thread === 'string' ? req.query.thread.slice(0, 80) : null
    // ?source=route — a route's unexpected errors (lib/routeErrors.js): their first line is an administrator's to read (their own rows)
    const route = req.query.source === 'route'
    if (!task && !thread && !route) return res.status(400).json({ error: 'task, thread or source=route' })
    try {
      if (route && !task && !thread) {
        const { isAdmin } = await import('../lib/ontology/service.js')
        if (!(await isAdmin(req.user).catch(() => false))) return res.status(403).json({ error: 'administrators only' })
      }
      res.json({ rows: await journal.read({ userId: req.user.id, taskId: task, threadId: thread, source: route ? 'route' : null, since: typeof req.query.since === 'string' ? req.query.since : null, limit: route ? 200 : undefined }) })
    } catch (e) { console.warn('[journal] read', e.message); res.status(500).json({ error: 'journal unavailable' }) }
  })
  return r
}
