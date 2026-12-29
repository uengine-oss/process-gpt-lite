// Thin client for the pgpt-pro server (proxied at /api by Vite).
import { forgetAllUnsent } from './sendQueue.js'
import { BASE } from './base.js'
import { forgetPlaces } from './shareTarget.js'
import { sessionStore, spendMoved } from './sessionStore.js'

// the sign-in: the page's localStorage in a browser, the desktop app's sealed store in the app (src/sessionStore.js)
export const auth = {
  get() { try { return JSON.parse(sessionStore.read() || 'null') } catch { return null } },
  set(v) { sessionStore.write(JSON.stringify(v)) },
  clear() { sessionStore.remove() },
}
// who is signed in here: the session token's subject (the person's id) — what a kept place, a waiting share and a messenger draft
// belong to (src/shareTarget.js), read without asking the server
export const sessionUser = () => sub(auth.get()?.session?.access_token || '') || null

// Behind the ProcessGPT gateway (<tenant>.process-gpt.io/lite) the person is already signed in to
// ProcessGPT, which keeps its Supabase tokens in access_token/refresh_token cookies on .process-gpt.io
// (the same handoff the /wms app uses). Take them when there is no session here or it belongs to
// someone else; a pair that was already refused is not taken again (no sign-in loop).
const HOST_FAILED = 'pgpt-pro-host-session-failed'
const storeOf = (k) => { try { return window[k] } catch { return null } }
const cookie = (k) => decodeURIComponent((document.cookie.match(new RegExp(`(?:^|; )${k}=([^;]*)`)) || [])[1] || '')
const sub = (jwt) => { try { return JSON.parse(atob(jwt.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub } catch { return null } }
export function adoptHostSession() {
  const access_token = cookie('access_token'), refresh_token = cookie('refresh_token')
  if (!access_token || !refresh_token) return false
  try { if (sessionStorage.getItem(HOST_FAILED) === refresh_token) return false } catch { /* ignore */ }
  const mine = auth.get()?.session?.access_token
  if (mine && sub(mine) === sub(access_token)) return false
  // (another person's session from here on: this device forgets the last one's places, waiting share and unsent words)
  if (mine) { forgetPlaces(storeOf('localStorage'), storeOf('sessionStorage')); forgetAllUnsent(storeOf('localStorage')) }
  auth.set({ session: { access_token, refresh_token }, host: true })
  return true
}

export async function refreshToken() {
  // a token taken from ProcessGPT is kept fresh by ProcessGPT: take its newer pair rather than
  // spending the shared refresh token here (rotation would sign the other tab out)
  if (auth.get()?.host) {
    const access_token = cookie('access_token'), refresh_token = cookie('refresh_token')
    if (access_token && access_token !== auth.get().session.access_token) {
      auth.set({ session: { access_token, refresh_token }, host: true })
      return true
    }
  }
  const s = auth.get()
  if (!s?.session?.refresh_token) return false
  const r = await fetch(BASE + '/api/auth/refresh', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh_token: s.session.refresh_token }),
  }).catch(() => null)
  // a busy or restarting server is not a refused session: null = unknown, the person stays signed in
  if (!r || r.status >= 500) return null
  const j = await r.json()
  if (!j.access_token) return false
  // (a new pair: the one a moved sign-in brought is spent — src/sessionStore.js spendMoved)
  const { spend: _spent, ...kept } = s
  auth.set({ ...kept, session: { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at } })
  return true
}
// (desktop: a sign-in that was in the page's storage moved to the app's sealed store — renewed until it goes through, so the pair the
// storage held is spent; one taken from ProcessGPT is ProcessGPT's to renew)
spendMoved({ auth, refresh: refreshToken, moved: sessionStore.moved })

// A token for a URL that is not retried on 401 (the office editor's socket): refreshed first when
// it has under two minutes left, since an expired one fails every editor call silently.
export async function freshToken() {
  const s = auth.get()?.session
  if (!s?.access_token) return ''
  let exp = Number(s.expires_at) || 0
  if (!exp) try { exp = JSON.parse(atob(s.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).exp } catch { /* opaque */ }
  if (exp && exp * 1000 - Date.now() < 120000) await refreshToken().catch(() => false)
  return auth.get()?.session?.access_token || ''
}

// A file attached in chat, sent as-is (no JSON, no base64) — the server keeps it where the agent
// can read it and returns {name, size, type, path, url}.
// signal: an AbortSignal — the chip taken away (a share put somewhere else) stops the upload
export async function uploadAttachment(file, { signal } = {}) {
  const go = () => fetch(BASE + '/api/attachments', {
    method: 'POST', body: file, signal,
    headers: { 'Content-Type': file.type || 'application/octet-stream', 'X-File-Name': encodeURIComponent(file.name), Authorization: `Bearer ${auth.get()?.session?.access_token || ''}` },
  })
  let r = await go()
  if (r.status === 401 && await refreshToken()) r = await go()
  if (!r.ok) throw new Error(r.status === 413 ? '50MB 보다 큰 파일은 올릴 수 없어요.' : '올리지 못했어요.')
  return r.json()
}

// a file as the body of a call of ours (its bytes, no JSON) → the answer
export async function sendFile(path, file) {
  const go = () => fetch(`${BASE}/api${path}`, { method: 'POST', body: file, headers: { 'Content-Type': 'application/octet-stream', Authorization: `Bearer ${auth.get()?.session?.access_token || ''}` } })
  let r = await go()
  if (r.status === 401 && await refreshToken()) r = await go()
  const j = await r.json().catch(() => null)
  if (!r.ok) throw Object.assign(new Error(r.status === 413 ? '20MB 보다 큰 파일은 읽을 수 없어요.' : j?.error || '올리지 못했어요.'), { status: r.status })
  return j
}

// A file sent from the computer in the messenger (POST /api/team/uploads → my file card {id, name, size, type}), with how much has
// gone (onProgress(0..1)): XHR, because fetch says nothing about an upload's progress. The body goes as octet-stream with the type in
// X-File-Type (a .json file is not taken by the server's JSON parser). abort: the returned promise's .abort().
export function uploadTeamFile(file, onProgress = () => {}) {
  let xhr
  const go = () => new Promise((resolve, reject) => {
    xhr = new XMLHttpRequest()
    xhr.open('POST', BASE + '/api/team/uploads')
    xhr.setRequestHeader('Content-Type', 'application/octet-stream')
    xhr.setRequestHeader('X-File-Name', encodeURIComponent(file.name))
    xhr.setRequestHeader('X-File-Type', file.type || '')
    xhr.setRequestHeader('Authorization', `Bearer ${auth.get()?.session?.access_token || ''}`)
    xhr.upload.onprogress = (e) => { if (e.lengthComputable) onProgress(e.loaded / e.total) }
    xhr.onload = () => resolve(xhr)
    xhr.onerror = () => reject(new Error('보내지 못했어요. 연결을 확인해 주세요.'))
    xhr.onabort = () => reject(Object.assign(new Error('취소했어요.'), { aborted: true }))
    xhr.send(file)
  })
  const job = (async () => {
    let r = await go()
    if (r.status === 401 && await refreshToken()) r = await go()
    let body = null
    try { body = JSON.parse(r.responseText) } catch { /* not JSON */ }
    if (r.status < 200 || r.status >= 300) throw new Error(r.status === 413 ? '50MB 보다 큰 파일은 보낼 수 없어요.' : body?.error || '올리지 못했어요.')
    onProgress(1)
    return body
  })()
  job.abort = () => xhr?.abort()
  return job
}

// an HTML page where an API answer was expected (the media type, or a body that is a document)
export const htmlPage = (r, text) => /\bhtml\b/i.test(r.headers?.get?.('content-type') || '') || /^\s*<(!doctype|html)\b/i.test(String(text || ''))

export async function api(path, { method = 'GET', body, raw, signal } = {}) {
  const go = () => fetch(`${BASE}/api${path}`, {
    method,
    ...(signal ? { signal } : {}),
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${auth.get()?.session?.access_token || ''}` },
    body: body ? JSON.stringify(body) : undefined,
  })
  let r = await go()
  // the server could not check the sign-in (X-Auth-Retry): wait and ask again, never a reason to sign out
  for (let i = 0; r.status === 503 && r.headers.get('X-Auth-Retry') && i < 4; i++) {
    await new Promise((ok) => setTimeout(ok, 1500 * (i + 1)))
    r = await go()
  }
  if (r.status === 401) {
    const renewed = await refreshToken()
    if (renewed) r = await go()
    else if (renewed === null) throw new Error('server busy')
  }
  if (r.status === 401) {
    if (auth.get()?.host) try { sessionStorage.setItem(HOST_FAILED, auth.get().session.refresh_token) } catch { /* ignore */ }
    auth.clear(); location.href = BASE + '/login'; throw new Error('unauthorized')
  }
  if (raw) return r
  // a long answer (server lib/longJson.js: 200 committed early so a proxy does not cut it, X-Long-Json) carries its error in
  // the body: {"error", "status" ≥ 400} is the failure it would have been
  if (r.ok && r.headers.get('X-Long-Json')) {
    const j = await r.json()
    if (j && typeof j === 'object' && !Array.isArray(j) && j.error && Number(j.status) >= 400) {
      throw Object.assign(new Error(withDetail(j)), { status: Number(j.status), ...(j.conflicts ? { conflicts: j.conflicts } : {}), ...(j.code ? { code: j.code } : {}) })
    }
    return j
  }
  if (!r.ok) {
    // a JSON error body ({error}) shows its message, not the raw JSON
    const t = await r.text()
    let m = t, extra = {}
    // (a refusal that says where something went or who is concerned — 409 moved {place}, confirm_members {members}: the caller follows it)
    try { const j = JSON.parse(t); m = j.error ? withDetail(j) : t; if (j.conflicts) extra = { conflicts: j.conflicts }; if (j.code) { extra.code = j.code; extra.data = j } if (j.place) extra.place = j.place; if (j.members) extra.members = j.members; if (typeof j.purpose === 'string') extra.purpose = j.purpose } catch { /* plain text */ }
    // an error page made by something in front of the server (Cloudflare's 502 page, a proxy's): its markup
    // is no message — say the server did not answer, with the status (2026-11-23: the Telegram card showed HTML)
    if (m === t && htmlPage(r, t)) m = `서버가 응답하지 못했어요 (${r.status}). 잠시 후 다시 시도해 주세요.`
    throw Object.assign(new Error(String(m).slice(0, 300)), { status: r.status, ...extra })
  }
  return r.json()
}

// an unexpected failure's first line, which the server gives an administrator of the company only (admin_detail — server lib/routeErrors.js): shown after
// the plain message, so the person who can act on it sees what failed — 「처리하지 못했어요. (42703 column … does not exist)」
function withDetail(j) {
  const base = String(j.error)
  return (j.admin_detail ? `${base} (${String(j.admin_detail)})` : base).slice(0, 300)
}

// POST that streams SSE events back: onEvent(type, data)
// POST that streams SSE events back: onEvent(type, data). A failure says whether the server took the request (accepted):
//   false — no answer at all (no connection, aborted), an error status, or a 200 that is not an event stream (a proxy's page in front):
//           the message was not taken and may be sent again (src/sendQueue.js)
//   true  — the stream broke after the server took it: its answer still arrives as live events — never sent again
// onAccepted() is called the moment the server has taken it (its event stream began), long before the answer is written.
// Before 2026-11-27 an error status was read as an empty stream and the message vanished without a word (recording 07:03).
export async function stream(path, body, onEvent, { onAccepted, signal } = {}) {
  let r
  try { r = await api(path, { method: 'POST', body, raw: true, signal }) } catch (e) {
    throw Object.assign(e, { accepted: false, ...(e?.name === 'AbortError' ? { aborted: true } : {}), ...(e?.message === 'unauthorized' ? { unauthorized: true } : {}) })
  }
  const sse = /text\/event-stream/i.test(r.headers.get('content-type') || '')
  if (!r.ok || !sse) {
    const t = await r.text().catch(() => '')
    let m = t
    let j = null
    try { j = JSON.parse(t); m = j.error || t } catch { /* plain text */ }
    if (m === t && (!t || htmlPage(r, t))) m = `서버가 응답하지 못했어요 (${r.status}).`
    // (a refusal that says where the conversation went — 409 moved {place}: the store follows it there)
    throw Object.assign(new Error(String(m).slice(0, 300)), { status: r.ok ? 0 : r.status, accepted: false, ...(r.ok ? { proxyPage: true } : {}),
      ...(j?.code ? { code: j.code } : {}), ...(j?.place ? { place: j.place } : {}) })
  }
  onAccepted?.()
  const reader = r.body.getReader()
  const dec = new TextDecoder()
  let buf = ''
  for (;;) {
    let got
    try { got = await reader.read() } catch (e) { throw Object.assign(e, { accepted: true }) }
    const { done, value } = got
    if (done) break
    buf += dec.decode(value, { stream: true })
    const chunks = buf.split('\n\n')
    buf = chunks.pop()
    for (const c of chunks) {
      const ev = /^event: (.*)$/m.exec(c)?.[1]
      const data = /^data: (.*)$/m.exec(c)?.[1]
      if (ev && data) onEvent(ev, JSON.parse(data))
    }
  }
}

const EVENT_TYPES = ['message', 'thread', 'action', 'panel', 'panel.deleted', 'panelapp', 'panelapp.rows', 'panelapp.deleted', 'panelapp.changed', 'status', 'browser.frame', 'browser.click', 'process', 'mission', 'notifications', 'agenda', 'team', 'meeting', 'local_presence',
  // a step's run on someone's desktop (server lib/localAgents/steps.js note): its card on Home and the instance page, live — what it waits
  // for, its last line, its link gone or back
  'local_run',
  // a chat turn while it runs: its plan, stage, to-dos, steps and notes (server lib/turnPlan.js — the plan card and the progress panel), and a
  // to-do active for long (turn.notice — its line in the panel and the pill's amber dot)
  'turn.start', 'turn.plan', 'turn.stage', 'turn.todos', 'turn.step', 'turn.note', 'turn.call', 'turn.notice', 'turn.raise', 'turn.end',
  // a project's plan changed (server lib/projectNote.js — an automatic update, 계획에 넣기, an undo): its chip and sheet load it again
  'projectNote',
  // tasks shared with the team (server lib/teamJobs): one shared, taken back, subscribed to, asked about, or with a new result
  'team-jobs',
  // a conversation of the chat moved into a project, or back (server lib/conversationMove.js): every screen of the person follows
  'conversation.moved', 'conversation.unmoved',
  // a project's people changed — invited, joined, left, taken out (server lib/projectMembers.js): its faces load again; gone: out of my list
  'project.members',
  // a project's working copies changed — made, worked on, asked to merge, merged, discarded (server lib/projectForks.js): its list loads again
  'project.forks',
  // a project's milestones changed — filled, updated after a turn, said in the room, an undo (server lib/projectMilestones.js): the panel
  // loads them again (ProjectMilestones.vue)
  'projectMilestones',
  // a project's goals changed — set, a checkpoint confirmed, found after a turn, an undo (server lib/projectGoals.js): the panel and the sheet
  // load them again (ProjectGoals.vue · ProjectGoalsSheet.vue)
  'projectGoals',
  // the agent opened a file of this conversation in the office panel (server lib/officeOpen.js office_open): the screen that asked opens it
  'office.open']
// Live events over SSE; if the stream never says hello (a proxy in front holding it back, as
// Cloudflare quick tunnels do), the same events come by long polling instead.
// One stream per page, however many ask for it: the chat (app.js boot) and the team messenger (stores/team.js boot — a messenger
// docked beside the folder screen, where the chat never booted, still gets its messages and the AI's answers live).
let shared = null
export function events(handler) {
  if (shared) { shared.add(handler); return () => shared?.delete(handler) }
  const handlers = (shared = new Set([handler]))
  // every event is also re-broadcast on the window, so a store that is not app.js (stores/team.js)
  // can listen without a second stream
  const onEvent = (t, d) => { for (const h of handlers) h(t, d); try { window.dispatchEvent(new CustomEvent('pgpt:event', { detail: { type: t, data: d } })) } catch { /* old browser */ } }
  let es, stopped = false, polling = false
  // a connection after the first one (a reconnect, or long polling after a stream): events sent meanwhile were not seen — the
  // handlers are told ('reconnect'), so what they keep live (the running turns' cards) is read again
  let connected = 0
  const tok = () => encodeURIComponent(auth.get()?.session?.access_token || '')
  async function pollLoop(after) {
    polling = true
    while (!stopped) {
      try {
        // the first call has no position: the server starts from now
        const r = await fetch(`${BASE}/api/events/poll?${after == null ? '' : `after=${after}&`}token=${tok()}`)
        // (a refresh that does not succeed waits before asking again: a 401 loop must not hammer the server)
        if (r.status === 401) { const ok = await refreshToken().catch(() => null); if (!ok) await new Promise((w) => setTimeout(w, 3000)); continue }
        const j = await r.json()
        for (const e of j.events) if (EVENT_TYPES.includes(e.type)) onEvent(e.type, e.data)
        after = j.seq
      } catch { await new Promise((ok) => setTimeout(ok, 3000)) }
    }
  }
  // Each connection looks after itself only (2026-12-03, M-1203-08): the 5 s "no hello → long polling" timer of a connection that
  // failed (a deploy restart: the old server's stream errors, a new one opens 3 s later) used to close whatever `es` was by then —
  // the new, healthy stream — and leave the page on long polling until reload. Now a connection that errored drops its timer, and a
  // timer only acts on its own connection while it is still the current one.
  // A stream that keeps failing before its hello is not a restart but something in between that cuts it (a proxy or antivirus
  // that drops text/event-stream): after FAILS_NEVER failures in a row on a page whose stream never worked, or FAILS_AFTER on a
  // page whose stream did work (a deploy restart takes well under that), the events come by long polling.
  // A page whose stream has said hello before keeps reopening the stream (a deploy restart: Recreate, image pull, readiness —
  // minutes, not seconds), backing off 3 s → 15 s; only a page whose stream never worked falls back to long polling.
  const FAILS_NEVER = 3
  let everHello = false, fails = 0
  const toPolling = () => { if (connected++ > 0) onEvent('reconnect', {}); pollLoop(null) }
  const retryMs = () => (everHello ? Math.min(3000 * 2 ** Math.max(0, fails - 1), 15000) : 3000)
  const reopen = (mine) => setTimeout(async () => {
    // (a refresh that fails — a 4xx page that is not JSON — must not leave the page without a connection)
    await refreshToken().catch(() => null)
    if (!polling && !stopped && es === mine) open()
  }, retryMs())
  const open = () => {
    const mine = new EventSource(`${BASE}/api/events?token=${tok()}&lang=${document.documentElement.lang === 'en' ? 'en' : 'ko'}`)
    es = mine
    let hello = false
    const fallback = setTimeout(() => {
      if (hello || stopped || polling || es !== mine) return
      mine.close()
      // a stream that worked before and now hangs without a hello (the new server not ready yet): open it again
      if (everHello) { fails++; reopen(mine); return }
      toPolling()
    }, 5000)
    mine.addEventListener('hello', () => { hello = true; everHello = true; fails = 0; clearTimeout(fallback); if (connected++ > 0) onEvent('reconnect', {}) })
    for (const t of EVENT_TYPES) mine.addEventListener(t, (e) => onEvent(t, JSON.parse(e.data)))
    mine.onerror = () => {
      clearTimeout(fallback)
      mine.close()
      if (polling || stopped || es !== mine) return
      if (!hello) fails++
      if (!everHello && fails >= FAILS_NEVER) return toPolling()
      reopen(mine)
    }
  }
  open()
  return () => { handlers.delete(handler); if (!handlers.size) { stopped = true; es?.close(); shared = null } }
}
