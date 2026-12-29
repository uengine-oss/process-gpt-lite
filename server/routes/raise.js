// 「더 높은 모델로」 (change raise-model-and-learn, spec raise-model): the person raises work of their own — a turn under way or their
// conversation's last answer — to a higher rung of the company's ladder. Every check is here on the server; the page only shows them.
//   GET  /api/raise                     the ladder for this person, how many are left today
//   POST /api/threads/:id/raise         {turnId | msgId, from?, to?, note?, external?, choice?} → 202 {id} · 409 external | outward (asked first)
//   GET  /api/raise/:id                 where one raise stands (another server may be the one doing it)
//   POST /api/raise/:id/choice          {choice: keep | reuse | stay} while it waits for the person
import { Router } from 'express'
import { config } from '../config.js'
import { q } from '../lib/supa.js'
import { L } from '../lib/lang.js'
import { hiddenLists } from '../lib/agentMeta.js'
import * as S from '../lib/raise/store.js'
import * as RR from '../lib/raise/run.js'
import { untold } from '../lib/turnPlan.js'
import { ladderFor } from '../lib/raise/ladder.js'
import { check, RaiseError, overText } from '../lib/raise/access.js'

const UUID = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const str = (x) => (typeof x === 'string' ? x : '')

// the answer, when it is this person's and still the last word of its conversation; else throws
export async function answerToRaise({ userId, threadId, msgId }) {
  const [m] = await q('select * from pro_messages where id=$1 and thread_id=$2', [msgId, threadId])
  const r = m?.content?.raise
  if (!m || m.role !== 'agent' || !r?.said) throw new RaiseError(404, 'none', L('올릴 수 있는 답이 아니에요.', 'This answer cannot be raised.'))
  if (String(r.by) !== String(userId)) throw new RaiseError(403, 'not_yours', L('내가 시킨 일만 올릴 수 있어요.', 'You can only raise work you asked for.'))
  const conv = String(m.content.conv || '')
  const [said] = await q(`select * from pro_messages where id=$1 and thread_id=$2 and role='user'`, [String(r.said), threadId])
  if (!conv || !said) throw new RaiseError(404, 'none', L('올릴 수 있는 답이 아니에요.', 'This answer cannot be raised.'))
  // (a message whose conversation is not known yet may be this one's: it counts while its turn is finding out, or when it has only just come —
  // that turn may be another server's. One answered without an agent never gets a conversation: it does not take the button away for good)
  const [later] = await q(`select 1 from pro_messages where thread_id=$1 and created_at > $2 and id <> $3
      and (content->>'conv' = $4 or (content->>'conv' is null and (role='agent' or id::text = any($5) or created_at > now() - make_interval(secs => $6))))
      and (role='user' or (role='agent' and kind in ('text','doc') and content ? 'raise')) limit 1`, [threadId, m.created_at, m.id, conv, untold(threadId), S.UNTOLD_MS / 1000])
  if (later) throw new RaiseError(409, 'not_last', L('이 대화의 마지막 답에서만 올릴 수 있어요.', 'Only the last answer of a conversation can be raised.'))
  return { msg: m, said, conv }
}

// room(user, id) → the room this person may be in, or null · start({user, session, threadId, raise}) → runs the turn (lib/agent.js runTurn)
export function raiseRoutes(auth, { room, start, takeMs = S.TAKE_MS }) {
  const router = Router()
  const say = (res, e) => {
    if (e instanceof RaiseError) return res.status(e.status).json({ error: e.message, code: e.code, ...e.data })
    console.warn('[raise]', e.message)
    return res.status(e.code === '42703' || e.code === '42P01' ? 503 : 500).json({ error: L('올리지 못했어요. 잠시 뒤에 다시 눌러 주세요.', "Couldn't raise it. Please try again in a moment."), code: 'failed' })
  }
  router.get('/api/raise', auth, async (req, res) => {
    res.set('Cache-Control', 'no-store')
    try {
      const l = await ladderFor(config.tenantId, req.user.id)
      if (!l.on) return res.json({ enabled: false })
      const used = await S.usedToday(config.tenantId, req.user.id)
      res.json({ enabled: true, rungs: l.rungs.map(({ model: _m, tier: _t, ...r }) => r), left: Math.max(0, l.dayLimit - used), limit: l.dayLimit, resetsAt: S.nextDay(), learn: l.learn === true })
    } catch (e) { console.warn('[raise] ladder', e.message); res.json({ enabled: false, unread: true }) }
  })

  router.post('/api/threads/:id/raise', auth, async (req, res) => {
    const userId = req.user.id, b = req.body || {}
    try {
      const t = UUID.test(req.params.id) ? await room(req.user, req.params.id) : null
      if (!t) return res.status(404).end()
      const turnId = UUID.test(str(b.turnId)) ? b.turnId : null, msgId = !turnId && UUID.test(str(b.msgId)) ? b.msgId : null
      if (!turnId && !msgId) return res.status(400).json({ error: L('무엇을 올릴지 알 수 없어요.', 'Nothing to raise.') })
      const note = str(b.note).trim().slice(0, 1000), to = str(b.to) || null, external = b.external === true
      const over = (l) => new RaiseError(429, 'over', overText(), { resetsAt: S.nextDay(), limit: l.dayLimit })
      const claimed = (c, l) => {
        if (c.over) throw over(l)
        // (pressed twice, or on two screens: the same one)
        if (c.busy) { res.status(202).json({ id: c.busy.user_id === String(userId) ? c.busy.run_id : null, state: c.busy.state, already: true }); return null }
        return c.row
      }
      if (turnId) {
        const here = RR.localTurn(turnId)
        if (here && (String(here.userId) !== String(userId) || String(here.threadId) !== String(t.id))) throw new RaiseError(403, 'not_yours', L('내가 시킨 일만 올릴 수 있어요.', 'You can only raise work you asked for.'))
        const from = here?.rung || str(b.from) || null
        const { ladder, rung, from: at } = await check({ user: req.user, threadId: t.id, from, to, external })
        // (whose turn it is, when another server runs it: that server checks again as it takes it — lib/raise/run.js poke; said_id only when it is
        // this person's message)
        const saidId = here?.msgId || (UUID.test(str(b.saidId)) ? (await q(`select id from pro_messages where id=$1 and thread_id=$2 and role='user' and coalesce(content->'by'->>'id', $3) = $3`, [b.saidId, t.id, String(userId)]))[0]?.id : null) || null
        const row = claimed(await S.claim({ userId, threadId: t.id, target: turnId, saidId, conv: here?.conv || null, from: at.key, to: rung.key, note, limit: ladder.dayLimit }), ladder)
        if (!row) return
        res.status(202).json({ id: row.run_id, state: 'asked', to: rung.key })
        if (!(await RR.poke(row))) setTimeout(() => { S.move(row, ['asked'], 'closed', { reason: 'late', counted: false, note: null }).catch(() => {}) }, takeMs).unref?.()
        return
      }
      const { msg, said, conv } = await answerToRaise({ userId, threadId: t.id, msgId })
      const { ladder, rung, from } = await check({ user: req.user, threadId: t.id, from: msg.content.raise.rung, to, external, again: !!note })
      const out = Array.isArray(msg.content.raise.out) ? msg.content.raise.out : []
      const choice = ['keep', 'reuse'].includes(b.choice) ? b.choice : null
      if (out.length && !choice) throw new RaiseError(409, 'outward', L('이미 바깥에 한 일이 있어요.', 'Some work was already done outside.'), { tools: out, rung: rung.key })
      const lock = choice === 'reuse' ? [] : out.map((o) => String(o.tool))
      if (lock.length && hiddenLists({ tools: lock }).over) throw new RaiseError(409, 'tools_over', L('다시 하지 않게 막아 둘 도구가 너무 많아 올리지 못해요.', 'Too many tools would have to be held back, so this cannot be raised.'))
      const row = claimed(await S.claim({ userId, threadId: t.id, target: String(msg.id), saidId: said.id, conv, from: from.key, to: rung.key, choice, tools: out, limit: ladder.dayLimit, state: 'running' }), ladder)
      if (!row) return
      RR.carry(row)
      res.status(202).json({ id: row.run_id, state: 'running', to: rung.key })
      start({ user: req.user, session: req.session, threadId: t.id, row, raise: { msg, said, conv, raised: { up: true, finished: true, id: row.run_id, of: msg.id, key: rung.key, name: rung.name, model: rung.model, from: { key: from.key }, lock, out, note } } })
        .catch((e) => console.warn('[raise] run', e.message))
        .finally(() => RR.end(row, 'failed', { reason: 'broken' }))
    } catch (e) { if (!res.headersSent) say(res, e); else console.warn('[raise]', e.message) }
  })

  router.get('/api/raise/:id', auth, async (req, res) => {
    if (!UUID.test(req.params.id)) return res.status(404).end()
    const r = await S.read(config.tenantId, req.user.id, req.params.id).catch(() => null)
    if (!r) return res.status(404).end()
    res.set('Cache-Control', 'no-store').json({ id: r.run_id, state: r.state, reason: r.reason, to: r.to_rung, target: r.target, ...(r.state === 'choosing' ? { tools: r.tools || [] } : {}) })
  })
  router.post('/api/raise/:id/choice', auth, async (req, res) => {
    const choice = str(req.body?.choice)
    if (!UUID.test(req.params.id) || !['keep', 'reuse', 'stay'].includes(choice)) return res.status(400).end()
    // (the first choice counts: a second tap, or another screen's, changes nothing)
    const [r] = await q(`update pro_model_retry set choice=$4 where tenant_id=$1 and user_id=$2 and run_id=$3 and job='raise' and state='choosing' and choice is null returning run_id`, [config.tenantId, String(req.user.id), req.params.id, choice]).catch(() => [])
    return r ? res.json({ ok: true }) : res.status(409).json({ error: L('이미 정했거나 끝난 올리기예요.', 'Already chosen, or over.') })
  })
  return router
}
