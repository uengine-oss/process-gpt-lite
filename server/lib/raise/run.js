// Raising a run under way, on the server that runs the turn (change raise-model-and-learn, design 결정 1 · 2):
//   watch    a turn that can be raised is known here while its stream is open; a raise written by any server is found within 2 s (poke: at once)
//   stopRun  the tools under way get up to 30 s (not a browser wait — its task goes on), then the agent service's run is stopped and its
//            stream cut; the browser tasks are left running, and the turn itself is not marked stopped
//   settle   what it did outside is read; when there is any the person chooses, the turn kept alive meanwhile (10 minutes at most, or until
//            they say something new in that conversation) → how the turn goes on: up · stay · close · stopped
//   sweep    raises whose server is gone are closed and said in the room, never sent again by themselves
import { L } from '../lang.js'
import * as TP from '../turnPlan.js'
import { addMessage } from '../store.js'
import { hiddenLists } from '../agentMeta.js'
import { behind } from '../turns.js'
import * as S from './store.js'
import { check } from './access.js'
import { outwardOf, mergeOutward, isBrowserWait, unsettled } from './outward.js'

export const TOOL_WAIT_MS = 30_000
export const CHOOSE_MS = 10 * 60_000
const POLL_MS = 2000
const GRACE_MS = 1500
const sleep = (ms) => new Promise((r) => { const t = setTimeout(r, ms); t.unref?.() })

const live = new Map() // turn id → {turn, start}
const held = new Set() // run ids of the raises this server carries
let polling = null, beating = null

// start: called once the turn's raise is taken. → stop watching
export function watch(turn, start) {
  live.set(turn.id, { turn, start })
  polling ||= setInterval(() => {
    S.asked([...live.keys()]).then((rows) => Promise.all(rows.map(poke))).catch((e) => console.warn('[raise] poll', e.message))
  }, POLL_MS)
  polling.unref?.()
  return () => { live.delete(turn.id); if (!live.size) { clearInterval(polling); polling = null } }
}
function hold(row) {
  held.add(row.run_id)
  beating ||= setInterval(() => { if (held.size) S.beat([...held]).catch(() => {}) }, S.BEAT_MS)
  beating.unref?.()
}
export const localTurn = (id) => live.get(id)?.turn || null

// a raise asked of a turn running here: taken once. → whether it is here
export async function poke(row) {
  const e = live.get(row.target)
  if (!e) return false
  const { turn } = e
  const mine = String(turn.userId) === String(row.user_id) && String(turn.threadId) === String(row.thread_id) && turn.rung === row.from_rung
  if (!mine || turn.raise || turn.stopped || turn.finished) { await S.move(row, ['asked'], 'closed', { reason: mine ? 'late' : 'stale', counted: false, note: null }); return true }
  // (which conversation and message it is about is known here, not to the server that wrote it: kept, so a raise lost with this server can be
  // raised again from its place — sweep)
  const conv = turn.conv && !String(turn.conv).startsWith('none:') ? String(turn.conv) : null
  const taken = await S.move(row, ['asked'], 'taken', { note: null, conv: conv || row.conv, said_id: turn.msgId || row.said_id })
  if (!taken) return true
  hold(taken)
  turn.raise = { row: taken, note: String(row.note || '').slice(0, 1000), cutAt: 0 }
  TP.raise(turn, { state: 'raising', id: row.run_id, to: row.to_rung })
  Promise.resolve(e.start()).catch((err) => console.warn('[raise] stop', err.message))
  return true
}

export async function stopRun({ turn, openTools, cut, stop, waitMs = TOOL_WAIT_MS }) {
  const until = Date.now() + waitMs
  const over = () => turn.stopped || turn.finished || cut.signal.aborted || turn.raise?.ended
  while (!over() && openTools.some((t) => !isBrowserWait(t.tool)) && Date.now() < until) await sleep(100)
  if (over()) return
  turn.raise.cutAt = Date.now()
  noteTools(turn.raise.row, unsettled(turn.ran).map((x) => x.tool))
  // (the run's own stop first, so its conversation is free for the next request; a slow answer does not hold the stream open)
  const stopped = stop()
  await Promise.race([stopped, sleep(GRACE_MS)])
  cut.abort()
  turn.raise.stopping = stopped.catch(() => false)
}

const why = {
  timeout: () => L('10분 동안 고르지 않아 올리기를 닫았어요. 여기까지 한 일이에요.', 'You did not choose within 10 minutes, so the raise was closed. This is what was done so far.'),
  said: () => L('새 메시지가 와서 올리기를 닫았어요. 여기까지 한 일이에요.', 'A new message came, so the raise was closed. This is what was done so far.'),
  tools_over: () => L('다시 하지 않게 막아 둘 도구가 너무 많아 올리지 못했어요. 여기까지 한 일이에요.', 'Too many tools would have to be held back, so it was not raised. This is what was done so far.'),
}

// ran: the turn's tool calls so far; before: what earlier parts of this work left outside; hide: the lists the turn already has; browser:
// whether a browser task of this turn still runs → {go: 'up'|'stay'|'close'|'stopped', rung?, from?, locked, out, note, text?, why?}
export async function settle({ turn, user, threadId, ran, before = [], hide = null, browser = false, chooseMs = CHOOSE_MS, untoldMs = S.UNTOLD_MS, read = outwardOf, may = check }) {
  const R = turn.raise
  let row = R.row
  // (the run is over before the next request goes to its conversation)
  await Promise.race([R.stopping, sleep(20_000)])
  const out = mergeOutward(before, await read(ran))
  const close = async (reason) => { await S.move(row, ['taken', 'choosing'], 'closed', { reason, counted: false }); release(row); return { go: 'close', why: why[reason](), out, locked: [] } }
  if (turn.stopped) { await end(row, 'stopped', { counted: false }); return { go: 'stopped', out } }
  let choice = 'keep'
  if (out.length) {
    const asked = await S.move(row, ['taken'], 'choosing', { tools: out })
    if (!asked) return { go: 'stopped', out }
    row = R.row = asked
    TP.raise(turn, { state: 'choosing', id: row.run_id, to: row.to_rung, tools: out })
    const since = new Date(), conv = turn.conv && !String(turn.conv).startsWith('none:') ? String(turn.conv) : null, until = Date.now() + chooseMs
    for (;;) {
      const now = await S.read(row.tenant_id, row.user_id, row.run_id).catch(() => null)
      if (now?.choice) { choice = now.choice; break }
      if (turn.stopped || turn.abort.signal.aborted) { await end(row, 'stopped', { counted: false }); return { go: 'stopped', out } }
      if (Date.now() >= until) return close('timeout')
      const after = behind(turn)
      if (conv && after.some((x) => x.conv === conv)) return close('said')
      if (await S.saidSince(row, conv, since, { untoldMs, elsewhere: after.length > 0 && after.every((x) => x.conv && x.conv !== conv) }).catch(() => false)) return close('said')
      await sleep(Math.min(1000, Math.max(50, chooseMs / 10)))
    }
  }
  // (chosen, on whichever screen: the card goes on)
  if (out.length) TP.raise(turn, { state: 'raising', id: row.run_id, to: row.to_rung })
  const locked = [...(choice === 'reuse' ? [] : out.map((o) => o.tool)), ...(browser ? ['browser_task'] : [])]
  if (locked.length && hiddenLists({ ...(hide || {}), tools: [...(hide?.tools || []), ...locked] }).over) return close('tools_over')
  const stay = async (reason, text) => { await S.move(row, ['taken', 'choosing'], 'closed', { reason, counted: false }); release(row); return { go: 'stay', locked, out, note: '', text } }
  if (choice === 'stay') return stay('stay', '')
  // (asked again right before the call: the seat, the usage and the rung may have changed while the person chose)
  const ok = await may({ user, threadId, from: row.from_rung, to: row.to_rung, external: true }).catch((e) => ({ error: e }))
  if (ok.error) return stay(ok.error.code || 'unread', ok.error.message)
  const running = await S.move(row, ['taken', 'choosing'], 'running')
  if (!running) return { go: 'stopped', out }
  R.row = running
  return { go: 'up', rung: ok.rung, from: ok.from, locked, out, note: R.note, row: running }
}

// the names of the tools a raised work may have used outside, kept on its record as they are called: all that is left of it when its server is
// lost (sweep)
export function noteTools(row, names) {
  if (!row || !names.length) return
  row.names ||= new Set((Array.isArray(row.tools) ? row.tools : []).map((t) => t.tool))
  const n = row.names.size
  for (const x of names) row.names.add(x)
  if (row.names.size === n) return
  S.setTools(row, [...row.names].slice(0, 60).map((tool) => ({ tool, state: 'unknown' }))).catch(() => {})
}
export function release(row) { held.delete(row?.run_id) }
export const carry = (row) => hold(row)
// the end of one record (only once: a record already ended stays as it is)
export async function end(row, state, { reason = null, counted } = {}) {
  release(row)
  return S.move(row, S.OPEN, state, { reason, note: null, ...(counted === undefined ? {} : { counted }) }).catch((e) => { console.warn('[raise] end', e.message); return null })
}

// raises whose server went away: said in the room once (whichever server gets the row), with the button to raise again — nothing is sent by
// itself, for no one knows what the lost run had done
export async function sweep() {
  for (const row of await S.takeStale()) {
    if (!row.thread_id || !row.said_id) continue
    const known = Array.isArray(row.tools) ? row.tools : null
    await addMessage(row.user_id, row.thread_id, 'agent', 'text', { text: L('올리다가 멈췄어요. 서버가 다시 시작돼 이어서 하지 못했어요. 다시 올리거나 새로 요청해 주세요.', 'The raise stopped partway: the server restarted. Raise it again, or ask anew.'),
      stopped: true, raiseLost: true, ...(row.conv ? { conv: row.conv } : {}),
      // (the tools the lost run had called, by name — noteTools: whether they went through is not known, so a raise from here asks first)
      raise: { rung: row.from_rung, by: String(row.user_id), said: String(row.said_id), out: (known || []).map((t) => ({ tool: String(t.tool), state: 'unknown' })) } })
      .catch((e) => console.warn('[raise] lost', e.message))
  }
}
export const _test = { live, held }
