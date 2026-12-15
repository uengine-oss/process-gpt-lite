'use strict'
// A run's terminal straight between this app's window and the PTY its runner holds (change local-agent-run-view — the 2026-12-14
// recording: 「터미널이 엄청 느리던데 … 로컬에 있는 거라서 이렇게 느릴 이유가 없는데, 서버를 갔다 오나? … 서버에 보내는 건 따로 보내는 거고, 이
// 로컬에서 보는 건 곧바로」). Before, the person's own window showed their own CLI through the server: a key went page → server → this app's
// link → PTY, its echo PTY → link (gathered 40 ms) → server → page — two round trips to the server for every key. Now, for the runs of
// this computer, the window (the run card's 「터미널」 — src/components/LocalTerminal.vue) attaches here:
//   attach(jobId)  → {token, replay, cols, rows, exited} | null — the screen so far (the session's own bytes), then every chunk the PTY
//                    writes, as it writes it ('pgl:term:event' {token, type: 'data', data}), and {type: 'exit', code} when the CLI ends
//   input(token, data)  what the owner typed → the PTY (the runner's typeInto: the run that waits after its turn hears its person)
//   detach(token)
// The server still gets the same bytes from the runner over its link, for every other viewer (a phone, a teammate) — that stream is
// untouched. The window's size, the 「대화」, what the CLI waits for and the run's state still come from the server.
// Who: only the chosen server's own pages in the app's main window (the caller's check — main.js fromServerPage), only the runs of this
// app's runner (the server checks its owner against the current sign-in on every attach), only while
// the CLI is on. A view is tied to the page that attached it: a page that goes (reload, another address, closed) lets go of its views.

// how much of the screen so far a view starts with (the runner keeps more — session.js SCROLLBACK)
const REPLAY_MAX = 400 * 1024

// The bearer stays in main. Never use a renderer-provided URL, session or proof of ownership.
// One response authorizes just this pending attach. An old server, timeout or unsealed login uses the relay.
async function requestGrant({ server, session, pair, jobId, sid, userId, fetch }) {
  if (!session || !userId || !sid || !pair?.deviceId || pair.userId !== userId || !/^[0-9a-f-]{36}$/i.test(jobId)) return null
  const url = new URL(server)
  url.pathname = url.pathname.replace(/\/+$/, '') + '/api/local-agents/jobs/' + jobId + '/term/local'
  url.search = url.hash = ''
  const response = await fetch(url.href, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
    headers: { Authorization: 'Bearer ' + session, 'Content-Type': 'application/json' },
    body: JSON.stringify({ deviceId: pair.deviceId, sid }),
  })
  if (!response.ok) return null
  const grant = await response.json()
  return grant?.jobId === jobId && grant.userId === userId && grant.sid === sid && grant.deviceId === pair.deviceId &&
    typeof grant.token === 'string' && grant.token ? grant.token : null
}

// ipc: {handle(channel, fn), on(channel, fn)} (electron's ipcMain) · runner: () => the app's runner (runner/runner.js) or null ·
// allowed(event) → whether the sender may (main.js fromServerPage) · schedule: how chunks are gathered before they go (tests: synchronous)
function createLocalTerm({ ipc, runner, allowed, authorize, schedule = setImmediate }) {
  let epoch = 0
  const views = new Map() // token → {S, x, wc, off}
  const hooked = new WeakSet() // the pages whose going lets go of their views
  const event = (v, m) => { if (!v.wc.isDestroyed?.()) { try { v.wc.send('pgl:term:event', m) } catch { /* the page went */ } } }
  function drop(token, why = null) {
    const v = views.get(token)
    if (!v) return
    views.delete(token)
    v.off()
    if (why) event(v, { token, type: why.type, ...(why.code !== undefined ? { code: why.code } : {}) })
  }
  ipc.handle('pgl:term:attach', async (e, jobId) => {
    if (!allowed(e)) return null
    const r = runner()
    const found = r?.localView?.(String(jobId || '').slice(0, 80))
    if (!found) return null
    const { S, x } = found
    const at = epoch
    const frame = e.senderFrame
    let token
    try {
      token = await authorize(e, jobId, S.id, r.user?.id)
      if (!token || at !== epoch || !allowed(e) || frame !== e.sender.mainFrame || r !== runner() ||
          r.localView(jobId)?.S !== S || views.has(token)) return null
    } catch { return null }
    const wc = e.sender
    // (what the PTY writes in one go reaches the page as one message — a chunk that comes on its own goes on the next turn of the loop)
    let out = ''
    let queued = false
    const go = () => { queued = false; if (out && views.has(token)) { const data = out; out = ''; event(v, { token, type: 'data', data }) } }
    const onData = (d) => { out += d; if (!queued) { queued = true; schedule(go) } }
    const onExit = ({ code } = {}) => { go(); drop(token, { type: 'exit', code: code ?? null }) }
    S.on('data', onData)
    S.on('exit', onExit)
    const v = { S, x, wc, off: () => { S.off('data', onData); S.off('exit', onExit) } }
    views.set(token, v)
    // (the page loads anew, goes to another address or its renderer goes: its views go with it — a move inside the app keeps them, the card
    // detaches its own when it goes)
    if (!hooked.has(wc) && typeof wc.on === 'function') {
      hooked.add(wc)
      const gone = () => { for (const [t, w] of views) if (w.wc === wc) drop(t) }
      for (const ev of ['did-navigate', 'render-process-gone', 'destroyed']) wc.on(ev, gone)
    }
    return { token, replay: String(S.buf || '').slice(-REPLAY_MAX), cols: S.cols, rows: S.rows, exited: !!S.exited, agent: S.agent }
  })
  ipc.on('pgl:term:input', (e, token, data) => {
    if (!allowed(e)) return
    const v = views.get(String(token || ''))
    if (!v || v.wc !== e.sender || typeof data !== 'string' || !data) return
    runner()?.typeInto?.(v.x, data)
  })
  ipc.on('pgl:term:detach', (e, token) => {
    const v = views.get(String(token || ''))
    if (v && v.wc === e.sender) drop(String(token))
  })
  return {
    // the runner stopped (signed out, another person, another server): every view is told and let go
    stopAll() { epoch++; for (const token of [...views.keys()]) drop(token, { type: 'gone' }) },
    size: () => views.size,
  }
}

module.exports = { createLocalTerm, requestGrant, REPLAY_MAX }
