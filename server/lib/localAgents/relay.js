// Relayed terminals (lib/localAgents, design docs/local-agents/design.md §5.10): the screen of a CLI that runs in a PTY on someone's
// computer, brought here over that desktop's own link (hub.js) and served to every viewer — web, phone, the owner's own window —
// through agent-share's protocol, the one WorkroomTerminal.vue speaks (input · resize out; session · output · exit in; the scrollback
// replayed on attach, so a second viewer sees the same screen).
//   · Only the CLI's owner (the person whose desktop runs it) types into it: anyone else's input frames are dropped here.
//   · Not tied to a process step: a session has a kind and a ref ('step' → a pro_local_jobs row); a kind says who may open one and who
//     may watch it (registerKind). A developer's session in a repo can be another kind.
//   · The server keeps a screen model per session (@xterm/headless fed by the relayed bytes): screenOf() answers "what is on the screen
//     now" (a watcher can spot a selection prompt the way a tmux watcher reads its pane).
//   · Hook events (the CLI's own --settings hooks) and watched files reach here the same way, and are given to listeners (events).
//   · The conversation (design §5.11): the CLI's own records, as small items the desktop reads from its session jsonl · rollout
//     (desktop/src/runner/transcript.js) — kept here per session within the same kind of bounds as the bytes, replayed to a viewer of the
//     「대화」 view, and what the CLI asks (a permission, a choice) answered by its owner only (answer → the keys, on the desktop).
//   · A viewer may come before the terminal is open (the run card shows as soon as the run is sent): it waits here for it (pending).
//   · What the CLI waits for before its first message (design §5.13 — a phone showed only 「CLI 가 시작하기를 기다려요」 while Claude Code
//     sat on its first-run theme choice, 2026-11-29): when the terminal is open, the run's first message has not been taken, and its
//     output has been quiet for a moment (waitQuietMs), the screen as it is now goes to the model (startWait.js — once per distinct
//     screen, at most waitJudgeMax a session, never while output flows) and every viewer gets {type: 'wait', wait: {lines, explain, key,
//     at}} — the screen's lines, the model's line, the key it recommends (only when sure) — until the first message is taken or the
//     CLI ends (wait: null). The trigger is the session's shape only; what the screen means is the model's. The key on the card is pressed by
//     the owner, as any key (input). A screen that asks the person to grant something (trust, tools, permissions, a key, an account, terms, a
//     payment, deleting, sending — the model's 'consent') gets no recommended key: the person reads it and chooses.
//   · The server chooses by itself only there, before the first message, on a screen that informs or picks a look (change local-agent-no-stall,
//     2026-12-29 — a step's run waited for hours on the theme choice): autoPress below — the model names one of the screen's own lines, sure
//     (waitAutoSure), the highlight is seen on that line, then Enter; once per screen, waitAutoMax a session (0: never), and what was
//     chosen and why goes into the conversation. Everything else — unsure, a failed judge, a screen that did not move — is the person's.
//   · A turn that has been quiet for stallQuietMs without a question the CLI told about: the screen is read (stallJudgeMax a session) and shown
//     as a wait (wait.mid) — nothing is ever pressed there.
//   · What the run waits for from its person — a question of the CLI, or such a screen — is S.need, told to the session's kind (needs: the
//     card says it; needNotify: a notice after needNotifyMs, once per wait).
//     Budgets: the screen text the model reads is capped (WAIT_TEXT_LINES × WAIT_TEXT_COLS); model calls per session (waitJudgeMax), and
//     an hour per person, per company (tenant) and for this server process (waitUserHour · waitTenantHour · waitAllHour — in memory, per
//     process, like the sessions themselves; 0 turns one off); a call is charged only when a model can answer; only the newest session of
//     a run is read (and is still the newest when its reading comes back). Over a budget: the screen and the keys, no line, and the card
//     says why (wait.limited).
//     pending in this session (term-open pending: false — 0.2.12: a run attached again after a restart) is not read at all.
// One server process holds them in memory (like hub.js presence); a step's last screen and its conversation are kept on its job when the
// session ends — the screen as it was at the last turn's end (term-keep), not the one the CLI leaves when it is closed. (The startup wait
// rides on that same per-process session state — the design principle of openspec/config.yaml (D-1129-07) says what changes when the
// relay runs on several servers: the session's owner server by a lease, viewers forwarded to it; nothing here adds state of its own
// across processes.)
import crypto from 'node:crypto'
import { EventEmitter } from 'node:events'
import { createRequire } from 'node:module'
import { WebSocketServer } from 'ws'
import { withTenant } from '../tenant.js'
import { L } from '../lang.js'
import { maskShapes } from '../folders/secrets.js'

let Headless = null
try { Headless = createRequire(import.meta.url)('@xterm/headless').Terminal } catch (e) { console.warn('[local-agents] no screen model: @xterm/headless did not load —', e.message.split('\n')[0]) }

const SCROLLBACK = 400 * 1024
const HOOKS_KEPT = 100
const TX_KINDS = new Set(['user', 'text', 'thinking', 'tool', 'result', 'note', 'turn', 'ask', 'ask-done'])
const ITEM_MAX = 64 * 1024
const PARK_MS = 10 * 60_000
const FILE_MAX = 256 * 1024
const TICKET_MS = 60_000
// how long a session stays in memory once its CLI ended (viewers that are on keep its screen; later ones get the job's kept screen —
// a kind's stored()), and once its desktop went away without coming back
// how much of a session's conversation is kept (items · bytes; the oldest go first)
// the startup wait (below): how long the output must be quiet, how many model readings a session gets, how sure a key must be to be
// recommended
const limits = { keepMs: Number(process.env.PRO_LOCAL_TERM_KEEP_MS || 10 * 60_000), detachMs: Number(process.env.PRO_LOCAL_TERM_DETACH_MS || 60 * 60_000),
  txItems: Number(process.env.PRO_LOCAL_TX_ITEMS || 2000), txBytes: Number(process.env.PRO_LOCAL_TX_BYTES || 1536 * 1024),
  waitQuietMs: Number(process.env.PRO_LOCAL_WAIT_QUIET_MS || 2000), waitJudgeMax: Number(process.env.PRO_LOCAL_WAIT_JUDGE_MAX || 6),
  waitSure: Number(process.env.PRO_LOCAL_WAIT_SURE || 0.7), waitUserHour: Number(process.env.PRO_LOCAL_WAIT_USER_HOUR || 30),
  waitAutoMax: Number(process.env.PRO_LOCAL_WAIT_AUTO_MAX || 4), waitAutoSure: Number(process.env.PRO_LOCAL_WAIT_AUTO_SURE || 0.8), handsMs: 60_000, waitMoveMs: 1500, waitAfterMs: 4000,
  stallQuietMs: Number(process.env.PRO_LOCAL_STALL_QUIET_MS || 30_000), stallJudgeMax: Number(process.env.PRO_LOCAL_STALL_JUDGE_MAX || 6),
  needNotifyMs: Number(process.env.PRO_LOCAL_NEED_NOTIFY_MS || 15_000),
  waitTenantHour: Number(process.env.PRO_LOCAL_WAIT_TENANT_HOUR || 100), waitAllHour: Number(process.env.PRO_LOCAL_WAIT_ALL_HOUR || 1000) }
export function setLimits(next = {}) { const was = { ...limits }; Object.assign(limits, next); return was }
const SID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const events = new EventEmitter() // 'open' · 'hook' · 'files' · 'exit' — ({tenant, sid, kind, ref, userId, …})
events.setMaxListeners(50)
const sessions = new Map() // `${tenant}:${sid}` → session
const kinds = new Map()    // kind → { open(link, ref), view(user, ref), opened(S), exit(S), stored(ref), pending(ref), needs(S, need), needNotify(S, need) }
const parked = new Map()   // `${tenant}:${kind}:${ref}` → Set of {ws, t, streams} — viewers that came before the terminal
export function registerKind(kind, spec) { kinds.set(kind, spec) }

const keyOf = (tenant, sid) => `${tenant}:${sid}`
const send = (ws, m) => { if (ws.readyState === 1) ws.send(JSON.stringify(m)) }
// to every viewer — or only to those who follow that stream ('term': the bytes · 'tx': the conversation)
const broadcast = (S, m, stream = null) => { for (const ws of S.viewers) if (!stream || ws.streams?.has(stream)) send(ws, m) }

export const get = (tenant, sid) => sessions.get(keyOf(tenant, String(sid || ''))) || null
// the newest session of a kind's ref (a step's run: its job id)
export function find(tenant, kind, ref) {
  let best = null
  for (const S of sessions.values()) if (S.tenant === tenant && S.kind === kind && S.ref === String(ref) && (!best || S.openedAt > best.openedAt)) best = S
  return best
}

// ---------- what a desktop sends ----------
const RELAY = new Set(['term-open', 'pty', 'term-session', 'term-exit', 'hook', 'files', 'tx', 'term-keep', 'answer-failed'])
export const handles = (msg) => RELAY.has(msg?.type)
export async function receive(link, msg) {
  const sid = String(msg.sid || '')
  if (!SID.test(sid)) return
  let S = get(link.tenant, sid)
  if (msg.type === 'term-open') {
    const kind = String(msg.kind || '')
    const spec = kinds.get(kind)
    const ref = String(msg.ref || '').slice(0, 200)
    // (the kind may answer { mask: true } — a chat run the server handed over, change my-pc-handoff: its conversation items come in with
    // key and token shapes out of sight)
    const allowed = spec ? await spec.open(link, ref).catch(() => false) : false
    if (!allowed) { console.warn(`[local-agents] ${link.name}: a terminal of kind ${kind} it may not open`); return }
    if (S && S.userId !== link.userId) return
    const fresh = !S
    if (!S) {
      S = { tenant: link.tenant, sid, kind, ref, userId: link.userId, deviceId: link.id, deviceName: link.name, agent: String(msg.agent || '').slice(0, 20),
        cli: msg.cli ? String(msg.cli).slice(0, 100) : null, cols: clamp(msg.cols, 20, 400, 100), rows: clamp(msg.rows, 5, 200, 30), buf: '', viewers: new Set(),
        screen: null, hooks: [], files: new Map(), exited: false, code: null, dropped: 0, inputs: 0, openedAt: Date.now(), tx: [], txBytes: 0, asks: new Map(), kept: null,
        took: false, wait: null, waitSeen: new Map(), waitCalls: 0, quietTimer: null, autoDone: new Set(), autoCount: 0, turnOn: false, stallCalls: 0, stallSeen: new Map(),
        waitId: null, need: null, needTimer: null, mask: !!allowed?.mask }
      if (Headless) S.screen = new Headless({ cols: S.cols, rows: S.rows, scrollback: 2000, allowProposedApi: true })
      sessions.set(keyOf(S.tenant, sid), S)
    }
    S.link = link
    S.detached = false
    clearTimeout(S.dropTimer)
    // (a restarted server, or a link that came back: the desktop sends its screen so far)
    if (typeof msg.replay === 'string' && msg.replay && !S.buf) feed(S, msg.replay, false)
    if (msg.exited) S.exited = true
    // (a desktop that says no first message is pending — a run attached again to a session that took it: nothing to wait for; an older
    // desktop says nothing — read as before)
    if (msg.pending === false) taken(S)
    armWait(S)
    if (fresh) {
      // (viewers that came before the terminal was open: served now)
      const k = `${S.tenant}:${S.kind}:${S.ref}`
      for (const v of parked.get(k) || []) { clearTimeout(v.timer); v.ws.off('message', v.onMsg); v.ws.off('close', v.onClose); if (v.ws.readyState === 1) serve(v.ws, v.t, S, null, v.streams) }
      parked.delete(k)
      await spec.opened?.(S).catch((e) => console.warn('[local-agents] opened', e.message)); events.emit('open', view(S))
    }
    broadcast(S, { type: 'attached' })
    return
  }
  if (!S || S.userId !== link.userId || S.deviceId !== link.id) return
  S.link = link
  if (msg.type === 'pty') { if (typeof msg.data === 'string') feed(S, msg.data, true); return }
  if (msg.type === 'term-session') { S.cli = msg.cli ? String(msg.cli).slice(0, 100) : S.cli; return }
  if (msg.type === 'tx') {
    const added = pushTx(S, msg.items, { replay: !!msg.replay })
    if (added.length) broadcast(S, { type: 'tx', items: added }, 'tx')
    if (!S.took && added.some((it) => tookMessage(S, it))) taken(S)
    // (its records go on, or the turn ended: it does not wait on that screen any more)
    if (added.length && S.wait?.mid) setWait(S, null)
    needChanged(S)
    if (S.took) armWait(S)
    return
  }
  // the screen to keep (a turn ended; the run is about to close the CLI): a snapshot of the screen model as it is now
  if (msg.type === 'term-keep') { await flushed(S); S.kept = { data: snapshot(S), cols: S.cols, rows: S.rows, at: Date.now() }; return }
  if (msg.type === 'answer-failed') { broadcast(S, { type: 'answer-failed', ask: String(msg.ask || '').slice(0, 60), reason: String(msg.reason || '').slice(0, 40) }); return }
  if (msg.type === 'term-exit') {
    S.exited = true
    S.code = Number.isFinite(msg.code) ? msg.code : null
    S.asks.clear()
    S.turnOn = false
    taken(S)
    needChanged(S)
    // (the screen a viewer keeps is the one kept at the last turn's end — the CLI clears its own on its way out)
    if (S.kept) {
      await flushed(S)
      S.buf = S.kept.data
      try { S.screen?.reset(); S.screen?.write(S.buf) } catch { /* fine */ }
      broadcast(S, { type: 'output', data: S.buf, replay: true }, 'term')
    }
    broadcast(S, { type: 'exit', code: S.code })
    await kinds.get(S.kind)?.exit?.(S).catch((e) => console.warn('[local-agents] term exit', e.message))
    events.emit('exit', { ...view(S), code: S.code })
    later(S, limits.keepMs)
    return
  }
  if (msg.type === 'hook') {
    const h = { event: String(msg.event || '').slice(0, 40), data: msg.data && typeof msg.data === 'object' ? msg.data : {}, at: new Date().toISOString() }
    S.hooks.push(h)
    if (S.hooks.length > HOOKS_KEPT) S.hooks.splice(0, S.hooks.length - HOOKS_KEPT)
    // (Claude Code took a message: no history replays a hook)
    if (h.event === 'UserPromptSubmit') { taken(S); S.turnOn = true; armWait(S) }
    else if (h.event === 'Stop' || h.event === 'StopFailure') S.turnOn = false
    events.emit('hook', { ...view(S), ...h })
    return
  }
  if (msg.type === 'files') {
    const changed = []
    for (const f of (Array.isArray(msg.files) ? msg.files : []).slice(0, 200)) {
      const p = String(f?.path || '').replace(/\\/g, '/')
      if (!p || p.startsWith('/') || p.split('/').includes('..')) continue
      if (f.deleted) S.files.delete(p)
      else S.files.set(p, { content: typeof f.content === 'string' ? f.content.slice(0, FILE_MAX) : null, size: Number(f.size) || 0, mtime: Number(f.mtime) || 0, at: Date.now() })
      changed.push(p)
    }
    if (changed.length) events.emit('files', { ...view(S), paths: changed })
  }
}
function feed(S, data, live) {
  S.buf = (S.buf + data).slice(-SCROLLBACK)
  S.screen?.write(data)
  if (live) { broadcast(S, { type: 'output', data }, 'term'); if (S.wait?.mid) setWait(S, null); armWait(S) }
}

// ---------- what the CLI waits for before its first message ----------
// The run's first message is taken when the CLI says it took a message in this session: a turn began (its hook — Claude Code's
// UserPromptSubmit, Codex's user_message — as a 'turn' item or the hook itself), the desktop marked the item as the run's first, or a
// person's message newer than the terminal (a resumed session's history comes first — its messages are older; a minute for the clocks)
const HISTORY_MS = 60_000
const tookMessage = (S, it) => (it.t === 'turn' && it.state === 'start')
  || (it.t === 'user' && !it.cmd && (it.first || !(Date.parse(it.at) < S.openedAt - HISTORY_MS)))
// what reads the screen (tests put a fake here): fn → {key, p, explain} | null — given spend(): one more model call charged to the budgets
// (false: over a budget — a second question is not asked); ready(): a model can answer (no budget is charged otherwise)
export const waitJudge = { pick: async (a) => (await import('./startWait.js')).pickOnScreen(a), stall: async (a) => (await import('./startWait.js')).judgeStall(a),
  fn: async (a) => (await import('./startWait.js')).judgeScreen(a), ready: async () => (await import('./startWait.js')).ready() }
const WAIT_KEYS = new Set(['enter', 'up', 'down', 'esc', 'tab', '1', '2', '3', '4', 'y', 'n'])
// what the model reads of the screen: its last lines, each cut (a screen is small; this bounds what one reading sends)
const WAIT_TEXT_LINES = 60
const WAIT_TEXT_COLS = 200
const shownWait = (w) => (w ? { lines: w.lines, explain: w.explain, key: w.key, consent: !!w.consent, limited: !!w.limited, ...(w.mid ? { mid: true } : {}), ...(w.tried ? { tried: true } : {}), at: w.at } : null)
function setWait(S, w) {
  if (!w && !S.wait) return
  // (the first message was taken meanwhile: nothing more is shown)
  if (w && S.took && !w.mid) return
  // (one wait of the person however many screens it goes through: one notice)
  // (a turn's screen its person is moving through goes away and comes back: still the same wait)
  if (w && !S.wait && !(w.mid && Date.now() - (S.midEnd || 0) < 60_000)) S.waitId = crypto.randomUUID()
  if (S.wait?.mid && !w) S.midEnd = Date.now()
  S.wait = w
  broadcast(S, { type: 'wait', wait: shownWait(w) })
  needChanged(S)
}
// ---------- what the run waits for from its person ----------
// → {id, kind: 'ask' | 'screen', ask, explain, mid} or null: the oldest question the CLI told about, else the screen it stops at
function needOf(S) {
  if (S.exited) return null
  const ask = S.asks.values().next().value
  if (ask) return { id: `ask:${ask.id}`, kind: 'ask', ask }
  if (S.wait) return { id: `screen:${S.waitId}`, kind: 'screen', explain: S.wait.explain || null, mid: !!S.wait.mid }
  return null
}
const tell = (S, what, need) => Promise.resolve().then(() => withTenant(S.tenant, () => kinds.get(S.kind)?.[what]?.(S, need))).catch((e) => console.warn(`[local-agents] ${what}`, e.message))
function needChanged(S) {
  const need = needOf(S)
  const was = S.need
  if (need?.id === was?.id && need?.explain === was?.explain) return
  S.need = need
  if (need?.id !== was?.id) {
    clearTimeout(S.needTimer)
    S.needTimer = null
    if (need && limits.needNotifyMs > 0) {
      // (its person is at it — a key in the last while: asked again later, not dropped — they may leave after one key)
      const later = () => {
        S.needTimer = setTimeout(() => {
          S.needTimer = null
          if (S.need?.id !== need.id || S.exited) return
          if (S.detached || Date.now() - (S.inputAt || 0) < limits.needNotifyMs) return later()
          tell(S, 'needNotify', S.need)
        }, limits.needNotifyMs)
        S.needTimer.unref?.()
      }
      later()
    }
  }
  tell(S, 'needs', need)
}
// the first message was taken (or the CLI ended): no more waiting, no more readings
function taken(S) {
  S.took = true
  clearTimeout(S.quietTimer)
  S.quietTimer = null
  setWait(S, null)
}
// output came (or the terminal opened): the screen is read once it has been quiet for waitQuietMs — not while it keeps changing. In a turn: only
// when it has been quiet for stallQuietMs (a CLI at work keeps its screen moving) and no question of it is open
function armWait(S) {
  if (S.exited) return
  if (S.took) {
    clearTimeout(S.quietTimer)
    S.quietTimer = null
    if (!S.turnOn || S.asks.size || S.wait || !(limits.stallQuietMs > 0)) return
    S.quietTimer = setTimeout(() => { S.quietTimer = null; readStall(S).catch((e) => console.warn('[local-agents] quiet turn', e.message)) },
      Date.now() - (S.midEnd || 0) < 60_000 ? Math.min(limits.stallQuietMs, limits.waitQuietMs) : limits.stallQuietMs)
    S.quietTimer.unref?.()
    return
  }
  clearTimeout(S.quietTimer)
  S.quietTimer = setTimeout(() => { S.quietTimer = null; readWait(S).catch((e) => console.warn('[local-agents] startup wait', e.message)) }, limits.waitQuietMs)
  S.quietTimer.unref?.()
}
// the visible rows as plain text: trailing spaces and the blank rows around them dropped
function screenText(S) {
  // (key and token shapes are out of sight before the text goes anywhere — the model, the card)
  const lines = (screenOf(S)?.lines || []).map((l) => maskShapes(String(l || '').replace(/\s+$/, '')).text)
  while (lines.length && !lines[0].trim()) lines.shift()
  while (lines.length && !lines.at(-1).trim()) lines.pop()
  return lines
}
const hashOf = (lines) => crypto.createHash('sha1').update(lines.join('\n')).digest('hex')
// Model calls an hour, per person, per company and for this server process — fixed windows in memory (per process, as the sessions are:
// several servers would each count their own). A limit of 0 is no limit.
const budgets = { all: { from: 0, n: 0 }, tenants: new Map(), users: new Map() }
function spendReading(S) {
  const now = Date.now()
  const fresh = (b) => { if (now - b.from >= 3600_000) { b.from = now; b.n = 0 } return b }
  const of = (map, k) => {
    if (map.size > 10_000) for (const [x, b] of map) if (now - b.from >= 3600_000) map.delete(x)
    return fresh(map.get(k) || map.set(k, { from: now, n: 0 }).get(k))
  }
  const all = fresh(budgets.all)
  const tenant = of(budgets.tenants, S.tenant)
  const mine = of(budgets.users, `${S.tenant}:${S.userId}`)
  const over = (b, max) => max > 0 && b.n >= max
  if (over(all, limits.waitAllHour) || over(tenant, limits.waitTenantHour) || over(mine, limits.waitUserHour)) return false
  all.n++
  tenant.n++
  mine.n++
  return true
}
const live = (S) => !S.took && !S.exited && !S.detached && sessions.get(keyOf(S.tenant, S.sid)) === S
// (and still its run's newest session — an older one of the same run is on its way out)
const current = (S) => live(S) && find(S.tenant, S.kind, S.ref) === S
async function readWait(S) {
  if (!current(S)) return
  // (one reading at a time: a screen that changed meanwhile is read when this one is done)
  if (S.waitBusy) { S.waitAgain = true; return }
  S.waitBusy = true
  try { await readScreen(S) } finally {
    S.waitBusy = false
    if (S.waitAgain) { S.waitAgain = false; if (!S.quietTimer) armWait(S) }
  }
}
async function readScreen(S) {
  await flushed(S)
  const lines = screenText(S)
  if (!lines.length) return
  const hash = hashOf(lines)
  if (S.wait?.hash === hash) return
  let j = S.waitSeen.get(hash)
  let limited = false
  if (j === undefined) {
    // (no model to ask: nothing is charged — the screen and the keys)
    const ready = await Promise.resolve(waitJudge.ready?.() ?? true).catch(() => false)
    if (!ready) j = null
    else if ((limits.waitJudgeMax > 0 && S.waitCalls >= limits.waitJudgeMax) || !spendReading(S)) limited = true
    else {
      S.waitCalls++
      const text = lines.slice(-WAIT_TEXT_LINES).map((l) => l.slice(0, WAIT_TEXT_COLS)).join('\n')
      // (a second question in the same reading — startWait.js's check for a screen that asks to grant something — is charged to the hourly
      // budgets too; spend() says whether it may be asked)
      const spend = () => spendReading(S)
      try { j = await waitJudge.fn({ text, agent: S.agent, userId: S.userId, tenant: S.tenant, spend, sure: limits.waitSure }) } catch (e) { console.warn('[local-agents] startup wait judge', e.message); j = null }
    }
    if (!limited) S.waitSeen.set(hash, j)
    if (!current(S)) return
    // the screen moved on while the model read it: this reading is kept for that screen, and the screen as it is now is read next
    await flushed(S)
    if (hashOf(screenText(S)) !== hash) { S.waitAgain = true; return }
  }
  // (the first message may have been taken, the CLI gone or a newer session of the run opened, while the screen was flushed or read: checked
  // again right before it is shown)
  if (!current(S)) return
  const p = Number(j?.p) || 0
  const sure = p >= limits.waitSure
  // (the model is sure it waits for no key — still starting, working, or its own message box: nothing to show)
  if (j?.key === 'none' && sure) { setWait(S, null); return }
  // (a screen that asks the person to grant something: no key is recommended — they read it and choose)
  let consent = j?.key === 'consent' && sure
  let key = !consent && WAIT_KEYS.has(j?.key) && sure ? j.key : null
  let explain = j?.explain || null
  let tried = false
  // a screen that only informs or picks a look: the server goes on by itself (the person hears of it in the conversation)
  if (key && j.checked === 'not') {
    const done = await autoPress(S, lines, hash)
    if (done.pressed) return
    if (!current(S)) return
    if (done.person) { consent = true; key = null; explain = done.why || explain }
    tried = !!done.tried
    if (tried) S.autoFailed = true
    // (the highlight moved, or the screen changed on its own meanwhile: read as it is now)
    if (hashOf(screenText(S)) !== hash) { S.waitAgain = true; if (!tried) return }
  }
  setWait(S, { lines: lines.slice(-40).map((l) => l.slice(0, 400)), explain: explain ? String(explain).slice(0, 240) : null,
    key, consent, limited, tried, at: new Date().toISOString(), hash })
}
export const waitOf = (S) => shownWait(S?.wait)

// ---------- the server's own choice on such a screen ----------
// a menu's highlight, as the terminals here draw it: a pointer in front of the line (inside a box's side, when it has one). Shape only.
const POINTER = /^[\s│┃|]*[❯›▸▶►➤]\s*/u
const unpointed = (l) => String(l || '').replace(POINTER, '').replace(/^[\s│┃|]+/u, '').replace(/[\s│┃|]+$/u, '')
const pointedAt = (lines) => { const at = lines.reduce((a, l, i) => (POINTER.test(l) && unpointed(l) ? [...a, i] : a), []); return at.length === 1 ? at[0] : -1 }
const pause = (ms) => new Promise((r) => setTimeout(r, ms))
const now = async (S) => { await flushed(S); return screenText(S) }
async function changed(S, was, ms) {
  for (const until = Date.now() + ms; Date.now() < until;) { await pause(40); if (!current(S)) return true; if (hashOf(await now(S)) !== was) return true }
  return false
}
// → {pressed} · {person, why} (the model left it to them) · {tried} (keys went in, the screen did not go on) · {} (not pressed: no budget, unsure,
// no judge, the screen is not one whose highlight can be seen)
async function autoPress(S, lines, hash) {
  // (only a desktop that checks such a key itself — before the first message, no question open: hello caps.autoKeys, 0.2.15)
  if (!S.link?.caps?.autoKeys) return {}
  // (its person pressed a key in the last while: they are at it — the desktop would not put it in either)
  if (Date.now() - (S.inputAt || 0) < limits.handsMs) return {}
  if (!S.screen || !(limits.waitAutoMax > 0) || S.autoCount >= limits.waitAutoMax || S.asks.size) return {}
  // (the same screen again after a choice: it did not go on — the person's)
  if (S.autoDone.has(hash)) return { tried: true }
  // (it could not go on from an earlier screen: the next ones are the person's too — a key is recommended)
  if (S.autoFailed) return {}
  if (!spendReading(S)) return {}
  const from = Math.max(0, lines.length - WAIT_TEXT_LINES)
  const inputs = S.inputs
  let j = null
  try { j = await waitJudge.pick({ lines: lines.slice(from).map((l) => l.slice(0, WAIT_TEXT_COLS)), agent: S.agent, userId: S.userId, tenant: S.tenant }) } catch (e) { console.warn('[local-agents] startup choice', e.message) }
  if (!j || !(Number(j.p) >= limits.waitAutoSure)) return {}
  if (j.person) return { person: true, why: j.why }
  // still that screen, still before the first message, and its person has not taken over
  const mine = async () => current(S) && !S.asks.size && S.inputs === inputs
  let cur = await now(S)
  if (!(await mine()) || hashOf(cur) !== hash) return {}
  const press = (data) => !!S.link?.send({ type: 'pty-input', sid: S.sid, data, byId: S.userId, auto: true })
  const target = Number.isInteger(j.line) ? from + j.line : -1
  const label = target >= 0 ? unpointed(cur[target]) : ''
  let at = pointedAt(cur)
  // (Enter alone only where nothing is highlighted: with a menu it would take whatever is)
  if (target < 0 ? !(j.enter && !cur.some((l) => POINTER.test(l))) : at < 0 || !label) return {}
  S.autoDone.add(hash)
  S.autoCount++
  for (let i = 0; target >= 0 && at !== target; i++) {
    if (i >= 12 || !press(target > at ? '\x1b[B' : '\x1b[A')) return { tried: i > 0 }
    const was = at
    await changed(S, hashOf(cur), limits.waitMoveMs)
    cur = await now(S)
    at = pointedAt(cur)
    // (the pointer has to come nearer each time, and the choice still be where it was)
    if (!(await mine()) || at < 0 || Math.abs(target - at) >= Math.abs(target - was) || unpointed(cur[target]) !== label) return { tried: true }
  }
  const before = hashOf(cur)
  S.autoDone.add(before)
  if (!press('\r')) return { tried: true }
  if (!(await changed(S, before, limits.waitAfterMs))) return { tried: true }
  await noteAuto(S, label, j.why)
  return { pressed: true }
}
// what was chosen and why, in the run's conversation (its owner's language)
async function noteAuto(S, label, why) {
  const { asUser } = await import('../lang.js')
  const text = () => [label ? L(`시작 화면에서 「${label.slice(0, 80)}」 항목을 자동으로 골랐어요`, `Chose “${label.slice(0, 80)}” on a start-up screen automatically`)
    : L('시작 안내 화면에서 자동으로 Enter를 눌러 넘겼어요', 'Went past a start-up notice automatically with Enter'), String(why || '').slice(0, 160)].filter(Boolean).join(' — ')
  const said = await asUser(S.userId, async () => text()).catch(() => text())
  const added = pushTx(S, [{ id: `auto-${crypto.randomUUID()}`, t: 'note', kind: 'auto', at: new Date().toISOString(), text: said }])
  if (added.length) broadcast(S, { type: 'tx', items: added }, 'tx')
}

// ---------- a turn gone quiet on a screen the CLI told nothing about ----------
const inTurn = (S) => S.took && S.turnOn && !S.asks.size && !S.wait && !S.exited && !S.detached && sessions.get(keyOf(S.tenant, S.sid)) === S && find(S.tenant, S.kind, S.ref) === S
async function readStall(S) {
  if (!inTurn(S) || !S.screen) return
  // (a reading is under way: this one comes after it — the screen may not move again to ask for it)
  if (S.stallBusy) { S.stallAgain = true; return }
  S.stallBusy = true
  try {
    const lines = await now(S)
    if (!lines.length || !inTurn(S)) return
    const hash = hashOf(lines)
    let j = S.stallSeen.get(hash)
    if (j === undefined) {
      if (!(await Promise.resolve(waitJudge.ready?.() ?? true).catch(() => false))) return
      if (S.stallCalls >= limits.stallJudgeMax || !spendReading(S)) return
      S.stallCalls++
      try { j = await waitJudge.stall({ text: lines.slice(-WAIT_TEXT_LINES).map((l) => l.slice(0, WAIT_TEXT_COLS)).join('\n'), agent: S.agent, userId: S.userId, tenant: S.tenant }) } catch (e) { console.warn('[local-agents] quiet turn judge', e.message); j = null }
      // (no answer: asked again after another quiet while — the screen stands still, so nothing else would ask; stallJudgeMax bounds it)
      if (j) S.stallSeen.set(hash, j)
      else S.stallAgain = true
    }
    if (!j?.waits || !(Number(j.p) >= limits.waitSure) || !inTurn(S) || hashOf(await now(S)) !== hash) return
    setWait(S, { lines: lines.slice(-40).map((l) => l.slice(0, 400)), explain: j.explain ? String(j.explain).slice(0, 240) : null, key: null, consent: true, limited: false, mid: true, at: new Date().toISOString(), hash })
  } finally {
    S.stallBusy = false
    if (S.stallAgain) { S.stallAgain = false; if (!S.quietTimer) armWait(S) }
  }
}

// ---------- the conversation ----------
// items from the desktop (transcript.js · session.js): checked for shape and size, kept within the bounds (the oldest go first), what the
// CLI asks followed (an ask is open until its ask-done) → the items added
export function pushTx(S, items, { replay = false } = {}) {
  if (!S || !Array.isArray(items)) return []
  if (S.mask) items = items.map(maskItem)
  // (a desktop that announces its session again sends all it has: only what this server does not have yet is taken)
  const have = replay && S.tx.length ? new Set(S.tx.map((x) => x.id)) : null
  const added = []
  for (const raw of items.slice(0, 1000)) {
    if (!raw || typeof raw !== 'object' || !TX_KINDS.has(raw.t)) continue
    const it = { ...raw, id: String(raw.id || '').slice(0, 120) }
    if (!it.id || have?.has(it.id)) continue
    const size = Buffer.byteLength(JSON.stringify(it))
    if (size > ITEM_MAX) continue
    it._n = size
    S.tx.push(it)
    S.txBytes += size
    added.push(it)
    if (it.t === 'ask' && it.ask?.id) S.asks.set(String(it.ask.id), it.ask)
    else if (it.t === 'ask-done') S.asks.delete(String(it.ask || ''))
    else if (it.t === 'turn') S.turnOn = it.state === 'start'
  }
  while (S.tx.length > limits.txItems || S.txBytes > limits.txBytes) S.txBytes -= S.tx.shift()._n || 0
  return added.map(bare)
}
const bare = ({ _n, ...it }) => it
// an item's words with key and token shapes out of sight (lib/folders/secrets.js maskShapes — formats only), every string in it
function maskItem(it) {
  const walk = (v, d = 0) => (typeof v === 'string' ? maskShapes(v).text : d > 6 || !v || typeof v !== 'object' ? v
    : Array.isArray(v) ? v.map((x) => walk(x, d + 1)) : Object.fromEntries(Object.entries(v).map(([k, x]) => [k, k === 'id' || k === 't' ? x : walk(x, d + 1)])))
  return walk(it)
}
export const txOf = (S) => (S ? S.tx.map(bare) : [])
export const asksOf = (S) => (S ? [...S.asks.values()] : [])
// the conversation to keep with a finished run: the newest items within bytes
export function txToKeep(S, bytes = 512 * 1024) {
  const out = []
  let n = 0
  for (let i = (S?.tx.length || 0) - 1; i >= 0; i--) { n += S.tx[i]._n || 0; if (n > bytes) break; out.unshift(bare(S.tx[i])) }
  return out
}

// The screen as it is now, as bytes a terminal can be given again (the last 300 lines of the screen model, with their colours and
// attributes) — what a run keeps as its last screen. (Without a screen model: the tail of the bytes.)
const sgr = (c) => {
  const p = []
  if (c.isBold()) p.push(1)
  if (c.isDim()) p.push(2)
  if (c.isItalic()) p.push(3)
  if (c.isUnderline()) p.push(4)
  if (c.isInverse()) p.push(7)
  const col = (rgb, pal, v, base, bright, ext) => { if (rgb) p.push(`${ext};2;${(v >> 16) & 255};${(v >> 8) & 255};${v & 255}`); else if (pal) p.push(v < 8 ? base + v : v < 16 ? bright + v - 8 : `${ext};5;${v}`) }
  col(c.isFgRGB(), c.isFgPalette(), c.getFgColor(), 30, 90, 38)
  col(c.isBgRGB(), c.isBgPalette(), c.getBgColor(), 40, 100, 48)
  return p.length ? `;${p.join(';')}` : ''
}
export function snapshot(S, lines = 300) {
  if (!S?.screen) return String(S?.buf || '').slice(-64 * 1024)
  const b = S.screen.buffer.active
  let last = b.length - 1
  while (last > 0 && !(b.getLine(last)?.translateToString(true) || '').trim()) last--
  const first = Math.max(0, last - lines + 1)
  const rows = []
  let cell
  for (let y = first; y <= last; y++) {
    const line = b.getLine(y)
    if (!line) continue
    let row = ''
    let prev = ''
    for (let x = 0; x < line.length; x++) {
      cell = line.getCell(x, cell)
      if (!cell || cell.getWidth() === 0) continue
      const a = sgr(cell)
      if (a !== prev) { row += `\x1b[0${a}m`; prev = a }
      row += cell.getChars() || ' '
    }
    const wrapsOn = !!b.getLine(y + 1)?.isWrapped
    if (!wrapsOn && !prev) row = row.replace(/ +$/, '')
    rows.push({ row: `${row}${prev ? '\x1b[0m' : ''}`, wrapsOn })
  }
  let out = ''
  for (const r of rows) out += r.row + (r.wrapsOn ? '' : '\r\n')
  // (at most 64 KB, cut at a line)
  while (out.length > 64 * 1024 && out.includes('\r\n')) out = out.slice(out.indexOf('\r\n') + 2)
  return out.replace(/(\r\n)+$/, '')
}
const clamp = (v, lo, hi, d) => (Number.isFinite(Number(v)) ? Math.max(lo, Math.min(hi, Number(v) | 0)) : d)
const view = (S) => ({ tenant: S.tenant, sid: S.sid, kind: S.kind, ref: S.ref, userId: S.userId, agent: S.agent, cli: S.cli })

// a desktop went away: its terminals stay (the screen so far), marked detached until it is back — or dropped when it is not back in a while
export function linkGone(link) {
  for (const S of sessions.values()) if (S.link === link && !S.exited) { S.detached = true; broadcast(S, { type: 'detached' }); later(S, limits.detachMs) }
}

// a session out of memory: its screen model disposed, its viewers closed (a viewer that comes later opens the kept screen)
function later(S, ms) {
  clearTimeout(S.dropTimer)
  S.dropTimer = setTimeout(() => drop(S), ms)
  S.dropTimer.unref?.()
}
function drop(S) {
  if (sessions.get(keyOf(S.tenant, S.sid)) !== S) return
  sessions.delete(keyOf(S.tenant, S.sid))
  clearTimeout(S.quietTimer)
  clearTimeout(S.needTimer)
  // (its desktop is gone: the CLI may still stand at that screen — the notice stays until the run ends or its terminal is back)
  if (S.need && !S.detached) { S.need = null; tell(S, 'needs', null) }
  S.took = true
  for (const ws of S.viewers) try { ws.close(1000, 'ended') } catch { /* gone */ }
  S.viewers.clear()
  try { S.screen?.dispose() } catch { /* fine */ }
  S.screen = null
  S.buf = ''
  S.tx = []
  S.txBytes = 0
  S.asks.clear()
  S.kept = null
}

// the screen model has parsed every byte so far (it parses asynchronously)
export const flushed = (S) => new Promise((resolve) => { if (S?.screen) S.screen.write('', resolve); else resolve() })
// "what is on the screen now": the visible rows of the screen model (after flushed) (or, without one, the tail of the scrollback without escapes)
export function screenOf(S) {
  if (!S) return null
  if (S.screen) {
    const b = S.screen.buffer.active
    const lines = []
    for (let y = 0; y < S.rows; y++) lines.push(b.getLine(b.viewportY + y)?.translateToString(true) ?? '')
    return { cols: S.cols, rows: S.rows, cursor: { x: b.cursorX, y: b.cursorY }, lines, exited: S.exited }
  }
  // eslint-disable-next-line no-control-regex
  const plain = S.buf.slice(-8000).replace(/\x1b\[[0-9;?>]*[ -/]*[@-~]/g, '').replace(/\x1b\][^\x07]*(\x07|\x1b\\)/g, '').replace(/\r/g, '')
  return { cols: S.cols, rows: S.rows, cursor: null, lines: plain.split('\n').slice(-S.rows), exited: S.exited }
}
export const hooksOf = (S) => (S ? S.hooks.slice() : [])
export const filesOf = (S) => (S ? Object.fromEntries(S.files) : {})
export const stats = (S) => (S ? { viewers: S.viewers.size, inputs: S.inputs, dropped: S.dropped, bytes: S.buf.length, exited: S.exited, detached: !!S.detached,
  items: S.tx.length, itemBytes: S.txBytes, asks: S.asks.size, kept: !!S.kept, took: !!S.took, waiting: !!S.wait, waitReadings: S.waitCalls, autoPicks: S.autoCount } : null)

// ---------- input from a viewer ----------
// only the owner's reaches the desktop; anyone else's is dropped (counted)
export function input(S, userId, data) {
  if (!S || typeof data !== 'string' || !data) return false
  if (String(userId) !== S.userId || S.exited) { S.dropped++; return false }
  S.inputs++
  S.inputAt = Date.now()
  return !!S.link?.send({ type: 'pty-input', sid: S.sid, data: data.slice(0, 64 * 1024), byId: S.userId })
}
// the owner's answer to what the CLI asks — only theirs, only while that ask is open; the desktop turns it into the keys (prompts.js)
// → true · 'forbidden' · 'closed' · 'offline'
export function answer(S, userId, askId, value, { by = '' } = {}) {
  if (!S || String(userId) !== S.userId || S.exited) { if (S) S.dropped++; return 'forbidden' }
  const id = String(askId || '')
  if (!S.asks.has(id)) return 'closed'
  return S.link?.send({ type: 'pty-answer', sid: S.sid, ask: id, answer: value, byId: S.userId, by: String(by || '').slice(0, 60) }) ? true : 'offline'
}
export function resize(S, userId, cols, rows) {
  if (!S || String(userId) !== S.userId || S.exited) return false
  const c = clamp(cols, 20, 400, S.cols), r = clamp(rows, 5, 200, S.rows)
  if (c === S.cols && r === S.rows) return true
  S.cols = c; S.rows = r
  try { S.screen?.resize(c, r) } catch { /* fine */ }
  S.link?.send({ type: 'pty-resize', sid: S.sid, cols: c, rows: r })
  broadcast(S, { type: 'size', cols: c, rows: r })
  return true
}

// ---------- viewers ----------
// A viewer opens with a one-time ticket the page fetched a moment before (signed in, allowed to see that kind's ref) — the sign-in
// token never goes into a websocket address (as the workroom's terminals).
const tickets = new Map()
export function issueTicket(user, { kind, ref, tenant }) {
  for (const [k, v] of tickets) if (v.until < Date.now()) tickets.delete(k)
  const t = crypto.randomBytes(24).toString('base64url')
  tickets.set(t, { userId: String(user.id), kind, ref: String(ref), tenant, until: Date.now() + TICKET_MS })
  return t
}
function spend(t) { const v = tickets.get(t); tickets.delete(t); return v && v.until > Date.now() ? v : null }

export function attach(server, { path = '/api/local-agents/term' } = {}) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 256 * 1024 })
  server.on('upgrade', async (req, socket, head) => {
    let url
    try { url = new URL(req.url, 'http://x') } catch { return }
    if (url.pathname !== path && !url.pathname.endsWith(path)) return
    const W = await import('../workroom.js')
    const deny = (code, reason) => W.refuse(wss, req, socket, head, code, reason)
    if (!W.sameOrigin(req)) return deny(4403, W.originWhy(req))
    const t = spend(String(url.searchParams.get('ticket') || ''))
    if (!t) return deny(4401, L('터미널 연결 표가 없거나 만료됐어요', 'The terminal ticket is missing or expired'))
    // what the viewer follows: the terminal's bytes, the conversation, or both (more can be asked for on the socket — subscribe)
    const streams = streamsOf(url.searchParams.get('streams'))
    const S = find(t.tenant, t.kind, t.ref)
    const stored = S ? null : await Promise.resolve().then(() => withTenant(t.tenant, () => kinds.get(t.kind)?.stored?.(t.ref))).catch(() => null)
    if (!S && !stored) {
      // a run sent to its desktop that has not opened its terminal yet: the viewer waits for it (the card shows the run at once)
      const pending = await Promise.resolve().then(() => withTenant(t.tenant, () => kinds.get(t.kind)?.pending?.(t.ref))).catch(() => false)
      if (!pending) return deny(4404, L('아직 이 실행의 터미널이 없어요', 'This run has no terminal yet'))
      return wss.handleUpgrade(req, socket, head, (ws) => park(ws, t, streams))
    }
    wss.handleUpgrade(req, socket, head, (ws) => serve(ws, t, S, stored, streams))
  })
  return wss
}
const streamsOf = (v) => { const s = new Set(String(v || 'term').split(',').map((x) => x.trim()).filter((x) => x === 'term' || x === 'tx')); return s.size ? s : new Set(['term']) }
function park(ws, t, streams) {
  const k = `${t.tenant}:${t.kind}:${t.ref}`
  const v = { ws, t, streams }
  if (!parked.has(k)) parked.set(k, new Set())
  parked.get(k).add(v)
  send(ws, { type: 'waiting' })
  v.timer = setTimeout(() => { try { ws.close(1000, 'no terminal') } catch { /* gone */ } }, PARK_MS)
  v.timer.unref?.()
  v.onMsg = (raw) => { try { const m = JSON.parse(raw); if (m.type === 'subscribe') for (const x of streamsOf((m.streams || []).join(','))) v.streams.add(x) } catch { /* not json */ } }
  v.onClose = () => { clearTimeout(v.timer); parked.get(k)?.delete(v); if (!parked.get(k)?.size) parked.delete(k) }
  ws.on('message', v.onMsg)
  ws.on('close', v.onClose)
}
// what a viewer is sent of a stream when it starts following it: the screen so far · the conversation so far
function replay(ws, S, stored, stream) {
  if (stream === 'term') { const buf = S ? S.buf : stored?.buf; if (buf) send(ws, { type: 'output', data: buf, replay: true }) }
  if (stream === 'tx') send(ws, { type: 'tx', items: S ? txOf(S) : (Array.isArray(stored?.tx) ? stored.tx : []), replay: true })
}
function serve(ws, t, S, stored, streams = new Set(['term'])) {
  ws.streams = new Set(streams)
  if (!S) {
    // the run ended before this server's restart (or it left memory): its last screen and its conversation, read only
    send(ws, { type: 'session', mode: 'local', owner: false, live: false, cols: stored.cols || 100, rows: stored.rows || 30, agent: stored.agent || null })
    for (const x of ws.streams) replay(ws, null, stored, x)
    send(ws, { type: 'exit', code: null })
    ws.on('message', (raw) => { try { const m = JSON.parse(raw); if (m.type === 'subscribe') for (const x of streamsOf((m.streams || []).join(','))) if (!ws.streams.has(x) || m.replay) { ws.streams.add(x); replay(ws, null, stored, x) } } catch { /* not json */ } })
    return
  }
  const owner = t.userId === S.userId
  S.viewers.add(ws)
  send(ws, { type: 'session', mode: 'local', owner, live: !S.exited, detached: !!S.detached, cols: S.cols, rows: S.rows, agent: S.agent, device: S.deviceName })
  for (const x of ws.streams) replay(ws, S, null, x)
  // (what the CLI waits for before its first message: a viewer that comes later sees it too)
  if (S.wait) send(ws, { type: 'wait', wait: shownWait(S.wait) })
  if (S.exited) send(ws, { type: 'exit', code: S.code })
  // (a viewer that resized the CLI — its owner's 「전체 화면」, LocalTerminal full — gives the size back when it goes: the size from before
  // its first resize, unless someone changed it since. A page reload or a phone tab its OS dropped never sends it back itself)
  let back = null, mine = null
  ws.on('message', (raw) => {
    let m
    try { m = JSON.parse(raw) } catch { return }
    if (m.type === 'input') input(S, t.userId, m.data)
    else if (m.type === 'resize') {
      const was = { cols: S.cols, rows: S.rows }
      if (resize(S, t.userId, m.cols, m.rows) && (S.cols !== was.cols || S.rows !== was.rows)) {
        back = back || was
        mine = { cols: S.cols, rows: S.rows }
        if (back.cols === S.cols && back.rows === S.rows) back = mine = null
      }
    }
    // (a view that shows now follows its stream from the start; replay: a view mounted again gets it again)
    else if (m.type === 'subscribe') for (const x of streamsOf((m.streams || []).join(','))) if (!ws.streams.has(x) || m.replay) { ws.streams.add(x); replay(ws, S, null, x) }
  })
  ws.on('close', () => {
    S.viewers.delete(ws)
    if (back && mine && !S.exited && S.cols === mine.cols && S.rows === mine.rows) resize(S, S.userId, back.cols, back.rows)
  })
}

// (tests)
export function reset() {
  budgets.all = { from: 0, n: 0 }
  budgets.tenants.clear()
  budgets.users.clear()
  for (const S of [...sessions.values()]) { clearTimeout(S.dropTimer); drop(S) }
  sessions.clear(); tickets.clear()
  for (const set of parked.values()) for (const v of set) { clearTimeout(v.timer); try { v.ws.close() } catch { /* gone */ } }
  parked.clear()
}
