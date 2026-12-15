// The app's browser for the person's own CLI — Claude Code · Codex on their PC, a chat run (change local-agent-browser-mcp, 2026-12-14).
// The person (recording 2026-12-14 20:23:55): 「클로드 코드 로컬, 일렉트론 모드에서 클로드 코드를 실행했을 때 브라우저를 접근을 못한다 …
// MCP 로 이걸 얘가 제공해 주면 되거든. 이 일렉트론이 MCP 로 이 브라우저를 접근하는 뭔가를 전달해 주고, 클로드 코드가 열리는 그 공간에 MCP 설정을
// … 넣어가지고 동작을 시키면 될 것 같아.」
//
// The CLI drives the browser one action at a time through the desktop app's MCP server (desktop/src/mcp — browser_open · browser_look ·
// browser_click …). Each call comes here with the run's tool token (pcTools.js — that person, that device, that chat run while it is on) and
// is handed to a browser task of lib/browser.js AS ITS MODEL (a pilot — browser.js askModel): what the model would be given (the page as read,
// its picture, what came of the last action) goes back to the CLI's call, and the CLI's next call is the task's next action. Nothing else of
// the task changes. It is a task an agent started (lib/agentBrowser.js startTask), its caller being the run's own chat and the person's own
// words to that run:
//   - where it runs is where the person's browser tasks run (their PC's app browser by that PC's 「브라우저 작업」 setting own · all · off, else
//     this server's — lib/browserRemote.js routeOf), and a task an agent started never opens the PC's own network;
//   - its card in the chat shows its live screen, 「이 PC에서 보기」 and 「직접 제어」 (the person watches and takes over there);
//   - a saved sign-in is filled from the vault on the page and never comes back to the CLI (the page's read marks the field filled only);
//   - every action goes through the same gates: buying or paying, sending or sharing, deleting, and typing on a site the person's words do
//     not name wait for their approval on the card (paying always) — the CLI's call waits too, and is told when the person said no;
//   - a run whose words name no site only reads public pages, in a browser of its own (as the server agent's browser_task).
// One task per run at a time; it ends when the CLI says it is done (browser_done), when the person stops it on its card, when the run is
// over, or after the CLI has not used it for a while (IDLE_MS) — the browser is not held for nothing.
// The pilot lives in this server's memory, beside the task and the desktop's link it runs over (the same as lib/agentBrowser.js's tasks).
import crypto from 'node:crypto'
import { q } from '../supa.js'
import { L } from '../lang.js'
import * as AB from '../agentBrowser.js'
import * as B from '../browser.js'

const err = (status, message, code = null) => Object.assign(new Error(message), { status, ...(code ? { code } : {}) })
// a call waits at most this long for what came of its action (an approval card may take the person longer: the CLI looks again)
export const WAIT_MS = () => Math.max(1000, Math.min(Number(process.env.PRO_PC_BROWSER_WAIT_MS) || 240_000, 240_000))
// the CLI has not used its browser for this long: the task ends (its card says so) — the person's browser is not held for nothing
export const IDLE_MS = () => Math.max(5000, Number(process.env.PRO_PC_BROWSER_IDLE_MS) || 5 * 60_000)
const CHECK_MS = () => Math.max(500, Math.min(30_000, Math.floor(IDLE_MS() / 4)))

// The MCP tools (desktop/src/mcp/tools.js BROWSER_TOOLS) → the browser task's own actions (lib/browser.js TOOLS)
export const ACTIONS = {
  browser_open: 'goto', browser_click: 'click', browser_type: 'type', browser_scroll: 'scroll', browser_fill_saved: 'fill_secret',
  browser_wait: 'wait_for_page', browser_ask_person: 'need_user', browser_ask_code: 'need_secret', browser_save_pdf: 'save_pdf', browser_done: 'finish',
}
export const NAMES = [...Object.keys(ACTIONS), 'browser_look']
// the arguments each action takes (the rest is left out — the CLI's call never sets what only the server sets)
const ARGS = {
  goto: ['url'], click: ['i', 'file_name'], type: ['i', 'text', 'enter'], scroll: ['dy', 'i'], fill_secret: ['i', 'field'],
  wait_for_page: ['minutes', 'until_text', 'gone_text'], need_user: ['reason', 'options', 'need'], need_secret: ['i', 'label'], save_pdf: ['name'], finish: ['summary'],
}
const pick = (a, keys) => Object.fromEntries(keys.filter((k) => a?.[k] !== undefined && a[k] !== null).map((k) => [k, a[k]]))
const deferred = () => { let resolve; const promise = new Promise((r) => { resolve = r }); return { promise, resolve } }

// What the loop gives its model (lib/browser.js drive): …, the action's result (role tool), the page as read (JSON + hints), its picture.
// → {result, snap (the page as read — JSON text), hint, image (base64 JPEG) , at}
export function observe(messages = []) {
  let image = '', page = '', result = null
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i]
    if (!m) continue
    if (m.role === 'user' && Array.isArray(m.content)) {
      if (!image && !page) { const u = m.content.find((x) => x?.type === 'image_url')?.image_url?.url || ''; image = String(u).replace(/^data:image\/[a-z]+;base64,/, '') }
      continue
    }
    if (m.role === 'user' && typeof m.content === 'string' && !page && m.content.startsWith('{')) { page = m.content; continue }
    if (m.role === 'tool') { if (page) result = String(m.content ?? ''); break }
    if (m.role === 'assistant' || m.role === 'system') break
  }
  const n = page.indexOf('\n')
  return { result, snap: n < 0 ? page : page.slice(0, n), hint: n < 0 ? '' : page.slice(n + 1).trim(), image, at: Date.now() }
}

// One run's browser task, driven by its CLI. The loop asks (next) and waits; the CLI acts (act) and waits for what came of it.
export class Pilot {
  // idleText · offText: the card's words when it ends because the CLI went quiet · the run is over (made in the call's language)
  // line: the card's live line while it waits for the CLI's next action
  constructor({ idleMs = IDLE_MS(), checkMs = CHECK_MS(), stillOn = async () => true, idleText = 'idle', offText = 'the run is over', line = '' } = {}) {
    Object.assign(this, { idleMs, checkMs, stillOn, idleText, offText, line })
    this.parked = null    // the loop waiting for the next action: {resolve}
    this.inflight = null  // the action handed to the loop, not seen through yet: {name, args, promise, resolve}
    this.queued = null    // an action that came while the loop was busy (reading the page, judging, asking the person)
    this.obs = null       // the page as the loop last read it
    this.over = null      // the task's end: its result
    this.ending = ''      // the end asked for (idle · the run over): given at the loop's next ask
    this.lastCall = Date.now()
    this.n = 0
  }
  // (lib/browser.js askModel) what came of the last action and the page now go to the call that gave it; the loop then waits for the next
  next(messages) {
    this.obs = observe(messages)
    const a = this.inflight
    if (a) { this.inflight = null; a.resolve({ kind: 'page', ...this.obs }) }
    if (this.ending) return Promise.resolve(this.hand({ name: 'finish', args: { summary: this.ending } }))
    if (this.queued) { const x = this.queued; this.queued = null; return Promise.resolve(this.hand(x)) }
    return new Promise((resolve) => { this.parked = { resolve }; this.arm() })
  }
  // an action as a model's answer (one tool call)
  hand(a) {
    if (a.resolve) this.inflight = a
    const id = `pilot_${++this.n}_${crypto.randomBytes(3).toString('hex')}`
    return { role: 'assistant', content: null, tool_calls: [{ id, type: 'function', function: { name: a.name, arguments: JSON.stringify(a.args || {}) } }] }
  }
  // the CLI's action → {kind: 'page', result, snap, hint, image} once the loop has read the page after it, {kind: 'over'} when the task ended,
  // {kind: 'busy'} while an action of its own is still under way
  act(name, args = {}) {
    this.lastCall = Date.now()
    if (this.over) return Promise.resolve({ kind: 'over' })
    if (this.inflight || this.queued) return Promise.resolve({ kind: 'busy' })
    const a = { name, args, ...deferred() }
    if (this.parked) { const p = this.parked; this.parked = null; this.disarm(); p.resolve(this.hand(a)) } else this.queued = a
    return a.promise
  }
  // the action under way (its answer), or null — a look without acting waits for it
  pending() { this.lastCall = Date.now(); return (this.inflight || this.queued)?.promise || null }
  // the task is asked to end (idle, the run over): it finishes with these words at the loop's next ask
  end(summary) {
    if (this.over || this.ending) return
    this.ending = String(summary || '').trim() || 'done'
    if (this.parked) { const p = this.parked; this.parked = null; this.disarm(); p.resolve(this.hand({ name: 'finish', args: { summary: this.ending } })) }
  }
  // the task ended (its run settled): every call waiting hears so
  settle(result) {
    this.over = result || { state: 'failed', summary: '' }
    this.disarm()
    for (const a of [this.inflight, this.queued]) a?.resolve({ kind: 'over' })
    this.inflight = this.queued = this.parked = null
  }
  // while the loop waits: the CLI gone quiet for idleMs, or its run over → the end
  arm() {
    this.disarm()
    this.timer = setTimeout(async () => {
      this.timer = null
      if (!this.parked) return
      const quiet = Date.now() - this.lastCall >= this.idleMs
      const on = quiet ? true : await Promise.resolve(this.stillOn()).catch(() => true)
      if (!this.parked) return
      if (quiet || !on) this.end(quiet ? this.idleText : this.offText)
      else this.arm()
    }, this.checkMs)
    this.timer.unref?.()
  }
  disarm() { if (this.timer) { clearTimeout(this.timer); this.timer = null } }
}

// ---------- the runs' tasks ----------
const runs = new Map() // job id → {pilot, rec, taskId, agent, last}
export const _runs = runs // (tests)

// Esc on the run card also withdraws an outstanding browser approval.
// The CLI session stays alive. A card still being created is cancelled on arrival.
export function interrupt(jobId, userId) {
  const cur = runs.get(String(jobId))
  if (!cur || cur.userId !== String(userId) || cur.pilot.over || cur.finishing) return
  cur.interrupted = true
  if (cur.taskId) B.cancel(cur.userId, cur.taskId)
}

// Reserve before using any words. A crash or failed final write leaves the job
// read-only, even on another process. Only the owner can release its reservation.
async function reserve(job) {
  const key = crypto.randomUUID()
  const [row] = await q(`update pro_local_jobs set chat = jsonb_set(coalesce(chat,'{}'), '{browserGuard}', to_jsonb($2::text))
    where id=$1 and chat->>'browserGuard' is null returning chat->>'browserStoppedAt' as cutoff`, [job.id, key])
  if (!row) return null
  return {
    cutoff: Number(row.cutoff || 0),
    async release(at) {
      try {
        const [saved] = await q(`update pro_local_jobs set chat = case when $3::bigint is null then chat - 'browserGuard'
          else jsonb_set(chat - 'browserGuard', '{browserStoppedAt}', to_jsonb(greatest($3::bigint, coalesce((chat->>'browserStoppedAt')::bigint,0)))) end
          where id=$1 and chat->>'browserGuard'=$2 returning id`, [job.id, key, at])
        if (saved) return
      } catch { /* keep the durable guard */ }
      console.warn('[pc-browser] could not release browser guard; keeping run read-only')
    },
  }
}

// the person's words to this run — what they typed themselves into the chat for it (chat.js send: its first message and the ones that went
// into it since), as an agent's browser task counts them (lib/agentBrowser.js — the person's typed words only): never what the CLI was given
// besides (a hand-over's goal, the room's part, the links of attached files), never Lite's own filler for a message of files only (filler),
// and only words of the last PENDING_MS (30 minutes) — the last three of them, newest last
export function runWords(job, now = Date.now()) {
  const stopped = Number(job?.chat?.browserStoppedAt || 0)
  const list = (Array.isArray(job?.chat?.messages) ? job.chat.messages : [])
    .filter((m) => {
      const at = Date.parse(m?.at || '')
      return String(m?.typed || '').trim() && !m.filler && at > stopped && at <= now && now - at <= AB.PENDING_MS()
    })
  const last = list.at(-1) || null
  return { said: list.slice(-3).map((m) => String(m.typed).trim()).join('\n\n').slice(0, 4000), msgId: last?.id || null }
}
// the caller of the task (lib/agentBrowser.js resolveCaller's shape): the run's chat, and the person's request there — their words to this
// run. With no words of theirs (a run nobody typed into) nobody is there: it only reads
export function callerOfRun(job) {
  const { said, msgId } = runWords(job)
  const threadId = job?.thread_id ? String(job.thread_id) : null
  return said ? { threadId, turn: null, how: 'thread', request: { msgId, said } } : { threadId, turn: null, how: 'thread', why: "no words of the person's in this run" }
}
const AGENT = { 'claude-code': 'Claude Code', codex: 'Codex' }
const agentName = (job) => AGENT[job?.agent] || 'CLI'

// ---------- what the CLI is told ----------
const ELEMENTS = 'The page as read: els are its numbered elements (pass i to browser_click, browser_type, browser_scroll, browser_fill_saved); a filled secret field shows only that it is filled.'
function pageText(o, { image = false } = {}) {
  const lines = []
  if (o.result != null) lines.push(`Result: ${o.result}`)
  if (o.snap) lines.push(ELEMENTS, o.snap)
  if (o.hint) lines.push(o.hint)
  if (image && o.image) lines.push('(A picture of the page as it looks now comes with this answer.)')
  return lines.join('\n\n')
}
const READ_ONLY = (why) => `This browser task only reads public pages, in a browser of its own with no sign-ins of the person's (it does not sign in, post, send, delete, buy, book or change settings)${why ? ` — ${why}` : ''}. To work on a site as the person, they name that site in their message to you; do not try another way.`
const GUIDE = {
  busy: 'Your previous browser action is still under way — it may be waiting for the person\'s approval on the browser card in the chat. Call browser_look to wait for what came of it before acting again.',
  none: 'No browser task is open in this run. Call browser_open with a web address first.',
  asking: (live) => `The browser is asking the person on its card in the chat right now${live?.question ? `: "${live.question}"` : ''}${live?.options?.length ? ` (options: ${live.options.join(' / ')})` : ''}. Do not ask them the same thing yourself — call browser_look to wait for their answer, or tell them in one line that the browser card needs them.`,
  running: 'The action is still going on (the page is slow, or the task waits in line behind another browser task of the person\'s). Call browser_look to wait for it.',
  queued: 'The task waits in line behind another browser task of the person\'s. Call browser_look to wait for it.',
}
function overText(cur) {
  const r = cur.pilot.over || {}
  const state = r.state || 'failed'
  const why = String(r.reason || '').trim()
  const head = state === 'cancelled'
    ? 'The browser task was stopped (the person stopped it on its card, or the run ended). Do not open it again unless the person asks you to.'
    : state === 'done' ? 'The browser task is over.' : `The browser task ended: ${state}.`
  const out = [head, String(r.summary || r.brief || '').trim(), why && why !== r.summary ? `Why: ${why}` : '', 'Its card in the chat shows what it did. To use the browser again, call browser_open.']
  return out.filter(Boolean).join('\n')
}
// what the CLI gets: {text, image?, isError?, state, task_id}
function answer(cur, r, { image = false } = {}) {
  if (r?.kind === 'page') return { text: pageText(r, { image }), ...(image && r.image ? { image: r.image } : {}), state: 'page', task_id: cur.taskId }
  if (r?.kind === 'busy') return { text: GUIDE.busy, state: 'busy', task_id: cur.taskId }
  if (cur.pilot.over?.state === 'refused') return { text: cur.pilot.over.summary, isError: true, state: 'refused' }
  if (r?.kind === 'over' || cur.pilot.over) return { text: overText(cur), state: cur.pilot.over?.state || 'over', task_id: cur.taskId }
  // the wait ran out: how it stands
  // A concurrent look can time out while startTask is still resolving the caller, before a card exists.
  if (!cur.rec) return { text: GUIDE.running, state: 'running', task_id: cur.taskId }
  const live = (cur.stateOf || B.taskState)(cur.rec.userId, cur.taskId)
  if (live?.state === 'waiting_for_person') return { text: GUIDE.asking(live), state: 'waiting_for_person', task_id: cur.taskId }
  return { text: live?.state === 'queued' ? GUIDE.queued : GUIDE.running, state: live?.state || 'running', task_id: cur.taskId }
}
// (a run whose task ended keeps it this long for its CLI's next call to hear how it ended — then it goes, heard or not)
const KEEP_MS = 10 * 60_000
const within = (p, ms) => new Promise((resolve) => { const t = setTimeout(() => resolve(null), ms); t.unref?.(); p.then((v) => { clearTimeout(t); resolve(v) }, () => { clearTimeout(t); resolve(null) }) })

// ---------- a call ----------
// ctx: pcTools.access's {user, device, job} — the run's own (its token checked, its device linked, the run on). body: {tool, args}
// deps (tests): start — lib/agentBrowser.js startTask; run — lib/browser.js runBrowserTask; stillOn — whether the run is on; waitMs;
// allowed — whether the run's desktop gives the browser tools; taskState — lib/browser.js taskState
export async function call(ctx, body = {}, deps = {}) {
  const tool = String(body?.tool || '')
  const args = body?.args && typeof body.args === 'object' ? body.args : {}
  if (!NAMES.includes(tool)) throw err(400, `unknown browser tool: ${tool}`, 'tool')
  // (the server's own check, not the app's alone: only a run on a desktop that said it gives the browser tools — caps liteBrowser, as
  // pcTools.forRun told the run)
  if (!(await (deps.allowed || browserAllowed)(ctx))) throw err(403, "this run was not given the app's browser", 'no_browser')
  const job = ctx.job
  const id = String(job.id)
  let cur = runs.get(id)
  // (a task that ended: told once to the call that comes next; then the run has none)
  if (cur?.pilot.over && cur.told) { runs.delete(id); cur = null }
  const waitMs = deps.waitMs || WAIT_MS()
  if (tool === 'browser_open' && !cur) return start(ctx, args, deps)
  if (!cur) return { text: GUIDE.none, state: 'none', isError: true }
  // The card may already show the end while the DB write is still in flight.
  // Never serve a cached page or enqueue another action during that interval.
  if (cur.finishing || cur.interrupted || cur.pilot.ending || cur.rec?.stopped) {
    const settled = await within(cur.finished.promise, waitMs)
    if (!settled) return { text: GUIDE.running, state: 'running', task_id: cur.taskId }
  }
  if (cur.pilot.over) { cur.told = true; return answer(cur, { kind: 'over' }) }
  if (tool === 'browser_look') {
    const p = cur.pilot.pending()
    const r = p ? await within(p, waitMs) : cur.pilot.obs ? { kind: 'page', ...cur.pilot.obs } : null
    if (r?.kind === 'over') cur.told = true
    return answer(cur, r, { image: args.screenshot !== false })
  }
  const name = ACTIONS[tool]
  const a = pick(args, ARGS[name] || [])
  if (name === 'goto' && !/^https?:\/\//i.test(String(a.url || ''))) return { text: 'browser_open takes a web address (http or https).', isError: true, state: 'refused' }
  const r = await within(cur.pilot.act(name, a), waitMs)
  if (r?.kind === 'over') cur.told = true
  return answer(cur, r, { image: name === 'goto' ? args.screenshot !== false : args.screenshot === true })
}

// the run's desktop said it gives the browser tools (its hello's caps — kept by devices.js capsOf)
async function browserAllowed(ctx) {
  const [d] = await q('select caps from pro_local_devices where id=$1', [ctx.device?.id])
  return d?.caps?.liteBrowser === true
}

// The run's first browser_open: a task of the agent's (lib/agentBrowser.js startTask — its caller the run's chat and the person's words to it)
// with this pilot as its model; the call answers with the page it opened
async function start(ctx, args, deps) {
  const job = ctx.job
  const url = String(args.url || '').trim()
  if (!/^https?:\/\//i.test(url)) return { text: 'browser_open takes a web address (http or https).', isError: true, state: 'refused' }
  const who = agentName(job)
  const purpose = String(args.purpose || '').replace(/\s+/g, ' ').trim().slice(0, 200)
  // (the card's title: the goal's first line — no plan is made for a task its CLI drives. Under it the person's own words to the run: what
  // the task may buy is read from its goal (lib/browser.js purchaseGate — the CLI's purpose, as the server agent's goal, or what they asked);
  // whether it then asks first is read from their words alone, as for any task an agent started)
  const stillOn = deps.stillOn || (async () => { const [j] = await q('select state from pro_local_jobs where id=$1', [job.id]); return !!j && ['offered', 'running'].includes(j.state) })
  const pilot = new Pilot({ stillOn, ...(deps.idleMs ? { idleMs: deps.idleMs, checkMs: deps.checkMs || Math.max(50, Math.floor(deps.idleMs / 4)) } : {}),
    idleText: L(`${who} 가 한동안 브라우저를 쓰지 않아 작업을 마쳤어요.`, `${who} had not used the browser for a while, so the task ended.`),
    offText: L('실행이 끝나 브라우저 작업도 마쳤어요.', 'The run ended, so the browser task ended too.'),
    line: L(`${who} 의 다음 동작을 기다리는 중`, `Waiting for ${who}'s next action`) })
  // (the open itself is the first action: the loop's first read of the page answers it)
  const first = { name: 'open', args: { url }, ...deferred() }
  pilot.inflight = first
  const cur = { pilot, userId: String(ctx.user.id), finished: deferred(), rec: null, taskId: null, agent: job.agent, told: false, stateOf: deps.taskState || null }
  runs.set(String(job.id), cur)
  const runTask = deps.run || B.runBrowserTask
  let taskId = null
  const run = (a) => runTask({ ...a, onCard: (cid) => {
    taskId = String(cid)
    cur.taskId = taskId
    B.pilotTask(cid, pilot)
    a.onCard?.(cid)
    if (cur.interrupted) B.cancel(cur.userId, taskId)
  } })
  let rec, guard
  // A normal completion consumes only the input that was already available
  // at open. Words sent during this task can still start the next one.
  const openedAt = Date.now()
  try {
    guard = await (deps.reserve || reserve)(job)
    const source = { ...job, chat: guard ? { ...job.chat, browserStoppedAt: guard.cutoff } : {} }
    const { said } = runWords(source)
    const goal = `${who} · ${L('내 PC', 'My PC')} — ${purpose || L('브라우저에서 하는 일', 'work in the browser')}${said ? `\n\n${L('사람이 이 실행에 맡긴 말', "The person's words to this run")}:\n${said}` : ''}`
    rec = await (deps.start || AB.startTask)({ user: ctx.user, conv: job.chat?.conv || null, jwt: '', goal, startUrl: url }, { run, callerOf: async () => callerOfRun(source) })
  } catch (e) {
    await guard?.release(cur.interrupted ? Date.now() : null)
    cur.finished.resolve(true)
    runs.delete(String(job.id))
    if (taskId) B.pilotTask(taskId, null)
    // (startTask's refusals are written for an agent: they say what to do next)
    const text = String(e?.message || e)
    // Release any browser_look already waiting for the same first page.
    pilot.settle({ state: 'refused', summary: text })
    return answer(cur, { kind: 'over' })
  }
  cur.rec = rec
  cur.taskId = cur.taskId || String(rec.id)
  const done = async (r) => {
    cur.finishing = true
    const stopped = cur.interrupted || rec.stopped || r?.state === 'cancelled' || r?.state === 'stopped'
    await guard?.release(stopped ? Date.now() : openedAt)
    pilot.settle(r)
    cur.finished.resolve(true)
    if (cur.taskId) B.pilotTask(cur.taskId, null)
    // (the page's picture is not kept with an ended task; the run's entry goes after a while if no call comes to hear the end)
    if (pilot.obs) pilot.obs.image = ''
    const t = setTimeout(() => { if (runs.get(String(job.id)) === cur) runs.delete(String(job.id)) }, deps.keepMs || KEEP_MS)
    t.unref?.()
  }
  Promise.resolve(rec.run).then(done, (e) => done({ state: 'failed', summary: String(e?.message || e), reason: String(e?.message || e) }))
  const r = await within(first.promise, deps.waitMs || WAIT_MS())
  if (r?.kind === 'over') cur.told = true
  const out = answer(cur, r, { image: args.screenshot !== false })
  // (a task that only reads: why, once — as the server agent's browser_task says it, lib/agentBrowser.js readOnlyWhy)
  if (!rec.attended) {
    out.text = `${READ_ONLY(rec.readOnlyWhy)}\n\n${out.text}`
    out.read_only = true
  }
  console.log(`[pc-browser] ${who} run ${String(job.id).slice(0, 8)} opened ${(() => { try { return new URL(url).host } catch { return '-' } })()} → task ${String(cur.taskId).slice(0, 8)} ${rec.attended ? 'attended' : `read only (${rec.readOnlyWhy || '-'})`}`)
  return out
}
