// Live co-editing: an ArtCraft app open in the person's page (CraftEditorFrame) is the document the
// agent edits. The page opens a websocket here (one-time ticket, same origin) and says what is open;
// for that (user, app) this server listens on a random 127.0.0.1 port and speaks the app's control
// protocol (newline-delimited JSON, docs/control-protocol.md of each app) to the app's own CLI
// bridge (`<app>-cli mcp --connect/--bridge 127.0.0.1:PORT`, started by mcp/craft.js). Each request
// line goes to the page, which runs it on the app in the iframe (window.<app>.request) and sends
// the reply back. When the page closes the app, craft.js falls back to its headless session.
//
// Who may talk to the port: only the CLI process craft.js started for this live session — the
// peer's socket must belong to that pid (lsof), the port is loopback-only and new per session, and
// PhotoCraft/FilmCraft also get a per-session random token (in the CLI's environment, never argv).
import net from 'node:net'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { EventEmitter } from 'node:events'
import express from 'express'
import { WebSocketServer } from 'ws'
import { sameOrigin, originWhy, refuse } from './workroom.js'

// how each app's CLI reaches a running app, and how its control port authenticates
export const LIVE_APPS = {
  photocraft: { title: 'PhotoCraft', args: (port) => ['--bridge', `127.0.0.1:${port}`], env: 'PHOTOCRAFT_CONTROL_TOKEN', auth: 'first' },
  vectorcraft: { title: 'VectorCraft', args: (port) => ['--connect', `127.0.0.1:${port}`], auth: 'none' },
  // filmcraft-cli 0.12 sends no token yet (newer ones put it on every line): a token, when sent, must match
  filmcraft: { title: 'FilmCraft', args: (port) => ['--bridge', `127.0.0.1:${port}`], env: 'FILMCRAFT_CONTROL_TOKEN', auth: 'each-if-sent' },
  // newer cadcraft-cli reads the token from `cadcraft-control-<port>.token` in $XDG_RUNTIME_DIR and sends it on
  // every line: each session gets its own owner-only folder with that file (never the person's ~/.cache).
  // cadcraft-cli 0.8.0 sends none yet, so (as for FilmCraft) a token, when sent, must match
  cadcraft: { title: 'CADCraft', args: (port) => ['--connect', `127.0.0.1:${port}`], tokenFile: (port) => `cadcraft-control-${port}.token`, auth: 'each-if-sent' },
  // soundcraft-cli 0.12 sends no token: the pid check alone guards the port
  soundcraft: { title: 'SoundCraft', args: (port) => ['--connect', String(port)], auth: 'none' },
  // IeumOffice (office-host) has its own live sessions and MCP (office_live_*, mcp/office.js): here it is
  // only "what is open" for the agent's context, no control port
  ieumoffice: { title: '이음오피스', presence: true },
}
const OFFICE_KIND = { docs: '워드', sheets: '엑셀', slides: '파워포인트', pdf: 'PDF', hwp: '한글', markdown: '마크다운', html: 'HTML', mindmap: '마인드맵' }
const CALL_MS = 58_000 // under the CLIs' own 55–60 s waits, so their error is the one the agent sees
const MAX_LINE = 4 * 1024 * 1024
const MAX_CONN = 4

const lives = new Map() // `${app}:${userId}` → live
export const liveEvents = new EventEmitter() // 'closed' (live)

export function liveFor(userId, app) { return lives.get(`${app}:${userId}`) || null }
// what the person has open right now (the newest live app), for the agent's context
export function liveOpen(userId) {
  let best = null
  for (const l of lives.values()) if (l.userId === userId && (!best || l.since > best.since)) best = l
  return best ? { app: best.app, title: LIVE_APPS[best.app].title, file: best.file, editor: best.editor || null } : null
}
// the document the page says is open (a chat message's openDoc), for when its live link is down:
// the same shape as liveOpen, so the turn still edits it in place — office_live_* go through
// office-host's own sessions and do not need this server's socket
export function openDocOf(x) {
  if (!x || x.app !== 'ieumoffice') return null
  const file = String(x.file || x.name || '').slice(0, 200)
  // (which card it was opened from and its address without the query — a signed one's signature is never kept: what tells this document
  // apart from another of the same name — lib/routeContexts.js docLinkOf)
  const msgId = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(x.msgId || '')) ? String(x.msgId) : null
  const url = /^https?:\/\//.test(String(x.url || '')) ? String(x.url).split(/[?#]/)[0].slice(0, 500) : null
  // (which opening of it the page has — the office host lists it with the live session: the same file open on a PC and a phone is two)
  const opening = /^[\w-]{1,80}$/.test(String(x.opening || '')) ? String(x.opening) : null
  return file ? { app: 'ieumoffice', title: LIVE_APPS.ieumoffice.title, file, editor: OFFICE_KIND[x.editor] ? x.editor : null, fromPage: true, ...(msgId ? { msgId } : {}), ...(url ? { url } : {}), ...(opening ? { opening } : {}) } : null
}

// The editors the agent edits in place, in front of the person (office-host's live sessions — office_live_*): 워드, 엑셀, 한글 and, since
// 2026-12-05, 마크다운 (a .md in the rich view; a .txt opens as plain text there, with no live session). Kept the same as the page's
// (src/editorKinds.js LIVE_EDIT — server/test/openDocLive.test.js checks both). The others get a new version of the file instead.
export const LIVE_EDIT = new Set(['docs', 'sheets', 'hwp', 'markdown'])
/** whether the agent edits this open document in place */
export function liveEditable(open) {
  if (!open || open.app !== 'ieumoffice' || !LIVE_EDIT.has(open.editor)) return false
  return !(open.editor === 'markdown' && /\.txt$/i.test(String(open.file || '')))
}

/** the same document by its file name (a card's or a workroom file's vs. the open one's; folders and case aside) */
export function sameDocName(a, b) {
  const base = (x) => String(x || '').split(/[\\/]/).pop().normalize('NFC').trim().toLowerCase()
  return !!base(a) && base(a) === base(b)
}

/** The message's own open document first (the page it was sent from — its opening), else what the person has open right now (the newest
 *  live link): a person with the same file open on a PC and a phone gets the edit in the editor they asked from. */
export function openForTurn(fromMessage, liveNow) {
  if (fromMessage && liveNow && liveNow.app === fromMessage.app && liveNow.file === fromMessage.file) return { ...liveNow, ...fromMessage, fromPage: false }
  return fromMessage || liveNow || null
}

// ---- tickets (spent on use, a minute to live) ----
const tickets = new Map()
function issueTicket(user) {
  for (const [k, v] of tickets) if (v.until < Date.now()) tickets.delete(k)
  const t = crypto.randomBytes(24).toString('base64url')
  tickets.set(t, { userId: user.id, until: Date.now() + 60_000 })
  return t
}
function spendTicket(t) {
  const v = tickets.get(t)
  tickets.delete(t)
  return v && v.until > Date.now() ? v : null
}

export function craftLiveRoutes(auth) {
  const r = express.Router()
  r.post('/craft/live/ticket', auth, (req, res) => res.json({ ticket: issueTicket(req.user) }))
  return r
}

// ---- the peer check: is this TCP connection's other end a socket of one of these pids? ----
// macOS keeps lsof in /usr/sbin, Debian (the Docker image) in /usr/bin
const LSOF = ['/usr/sbin/lsof', '/usr/bin/lsof'].find((p) => fs.existsSync(p)) || 'lsof'
function ownedBy(pids, localPort, remotePort) {
  if (!pids.size) return Promise.resolve(false)
  return new Promise((resolve) => {
    execFile(LSOF,['-nP', '-a', '-p', [...pids].join(','), '-iTCP', '-sTCP:ESTABLISHED', '-Fn'], { timeout: 3000 }, (err, out) => {
      if (err && !out) return resolve(false)
      const want = `n127.0.0.1:${remotePort}->127.0.0.1:${localPort}`
      resolve(String(out).split('\n').some((l) => l.trim() === want))
    })
  })
}
const sameToken = (a, b) => typeof a === 'string' && a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b))

function startLive(userId, app, file, ws) {
  const live = {
    id: crypto.randomBytes(8).toString('hex'), userId, app, file, ws, since: Date.now(),
    token: crypto.randomBytes(32).toString('hex'), pids: new Set(), port: 0,
    seq: 0, pending: new Map(), conns: new Set(), closed: false,
  }
  // craft.js registers the pid of the CLI it started for this session
  live.allowPid = (pid) => { if (pid) live.pids.add(pid) }
  live.cliEnv = () => {
    const a = LIVE_APPS[app]
    if (a.tokenFile) {
      if (!live.dir) {
        live.dir = fs.mkdtempSync(path.join(os.tmpdir(), `pgpt-${app}-live-`))
        fs.chmodSync(live.dir, 0o700)
        fs.writeFileSync(path.join(live.dir, a.tokenFile(live.port)), live.token, { mode: 0o600 })
      }
      return { XDG_RUNTIME_DIR: live.dir }
    }
    return a.env ? { [a.env]: live.token } : {}
  }
  live.cliArgs = () => LIVE_APPS[app].args(live.port)
  if (LIVE_APPS[app].presence) {
    live.ready = Promise.resolve()
    live.close = () => {
      if (live.closed) return
      live.closed = true
      if (lives.get(`${app}:${userId}`) === live) lives.delete(`${app}:${userId}`)
      try { liveEvents.emit('closed', live) } catch (e) { console.warn('[craft-live]', e.message) }
    }
    return live
  }

  live.server = net.createServer((sock) => serve(live, sock))
  live.server.maxConnections = MAX_CONN
  live.ready = new Promise((resolve, reject) => {
    live.server.once('error', reject)
    live.server.listen(0, '127.0.0.1', () => { live.port = live.server.address().port; resolve() })
  })
  live.close = () => {
    if (live.closed) return
    live.closed = true
    if (lives.get(`${app}:${userId}`) === live) lives.delete(`${app}:${userId}`)
    for (const p of live.pending.values()) { clearTimeout(p.timer); if (p.sock) reply(p.sock, { id: p.id, ok: false, error: 'the app was closed in the page' }); else p.resolve?.({ error: 'the app was closed in the page' }) }
    live.pending.clear()
    for (const s of live.conns) s.destroy()
    live.server.close()
    if (live.dir) fs.rm(live.dir, { recursive: true, force: true }, () => {})
    try { liveEvents.emit('closed', live) } catch (e) { console.warn('[craft-live]', e.message) }
  }
  return live
}

function reply(sock, obj) { if (!sock.destroyed) sock.write(JSON.stringify(obj) + '\n') }

async function serve(live, sock) {
  const a = LIVE_APPS[live.app]
  const loop = /^(127\.0\.0\.1|::ffff:127\.0\.0\.1)$/.test(sock.remoteAddress || '')
  // the pid may be registered a moment after the CLI starts: give it a little while
  let mine = false
  for (let i = 0; loop && i < 10 && !mine; i++) {
    mine = await ownedBy(live.pids, live.port, sock.remotePort)
    if (!mine) await new Promise((r) => setTimeout(r, 200))
  }
  if (!mine || live.closed) {
    console.warn(`[craft-live] refused a connection to ${live.app} of user=${live.userId.slice(0, 8)} (not its CLI)`)
    return sock.destroy()
  }
  live.conns.add(sock)
  sock.on('close', () => live.conns.delete(sock))
  sock.on('error', () => {})
  let authed = a.auth !== 'first'
  let buf = ''
  sock.setEncoding('utf8')
  sock.on('data', (chunk) => {
    buf += chunk
    if (buf.length > MAX_LINE) { reply(sock, { ok: false, error: 'line too long, closing the connection' }); return sock.destroy() }
    let i
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i).trim()
      buf = buf.slice(i + 1)
      if (!line) continue
      let m
      try { m = JSON.parse(line) } catch { reply(sock, { ok: false, error: 'not JSON, closing the connection' }); return sock.destroy() }
      if (!m || typeof m !== 'object' || typeof m.method !== 'string') { reply(sock, { ok: false, error: 'no method, closing the connection' }); return sock.destroy() }
      if (a.auth === 'first' && !authed) {
        if (m.method !== 'auth' || !sameToken(m.params?.token, live.token)) { reply(sock, { id: m.id, ok: false, error: 'unauthorized' }); return sock.destroy() }
        authed = true
        reply(sock, { id: m.id, ok: true, result: { authenticated: true } })
        continue
      }
      if (a.auth === 'first' && m.method === 'auth') { reply(sock, { id: m.id, ok: false, error: 'already authenticated' }); continue }
      if ((a.auth === 'each' || (a.auth === 'each-if-sent' && m.token != null)) && !sameToken(m.token, live.token)) { reply(sock, { id: m.id, ok: false, error: 'unauthorized' }); return sock.destroy() }
      forward(live, sock, m)
    }
  })
}

function forward(live, sock, m) {
  if (live.ws.readyState !== 1) return reply(sock, { id: m.id, ok: false, error: 'the page is not connected' })
  const seq = ++live.seq
  const timer = setTimeout(() => {
    live.pending.delete(seq)
    reply(sock, { id: m.id, ok: false, error: 'timeout: no reply from the page in 58s — the command may still apply' })
  }, CALL_MS)
  live.pending.set(seq, { sock, id: m.id, timer, method: m.method })
  console.log(`[craft-live] ${live.app}.${m.method}${m.method === 'engine.execute' ? ` ${m.params?.command || ''}` : ''} user=${live.userId.slice(0, 8)}`)
  live.ws.send(JSON.stringify({ type: 'call', id: seq, method: m.method, params: m.params ?? {} }))
}

// a request from this server itself to the app open in the page (lib/review.js: before/after captures,
// a corrective recolour) — the same channel the CLI bridge uses, answered by the page
export function pageCall(live, method, params = {}, timeoutMs = 30_000) {
  if (!live?.ws || live.ws.readyState !== 1 || LIVE_APPS[live.app]?.presence) return Promise.reject(new Error('no live app'))
  const seq = ++live.seq
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => { live.pending.delete(seq); reject(new Error(`${method}: no reply`)) }, timeoutMs)
    live.pending.set(seq, { timer, method, resolve: (m) => (m.error != null ? reject(new Error(String(m.error))) : resolve(m.result ?? null)) })
    live.ws.send(JSON.stringify({ type: 'call', id: seq, method, params }))
  })
}

export function attachCraftLive(server) {
  const wss = new WebSocketServer({ noServer: true, maxPayload: 64 * 1024 * 1024 })
  server.on('upgrade', (req, socket, head) => {
    const url = new URL(req.url, 'http://x')
    if (url.pathname !== '/api/craft/live') return
    // (accepted and closed with 44xx and the reason: a gateway in front hides an HTTP refusal — workroom.js refuse)
    const deny = (code, reason) => refuse(wss, req, socket, head, code, reason)
    if (!sameOrigin(req)) return deny(4403, originWhy(req))
    const ticket = spendTicket(String(url.searchParams.get('ticket') || ''))
    if (!ticket) return deny(4401, '연결 표가 없거나 만료됐어요')
    wss.handleUpgrade(req, socket, head, (ws) => {
      let live = null
      const ping = setInterval(() => { if (ws.readyState === 1) ws.ping() }, 25_000)
      ws.on('message', async (raw) => {
        let m
        try { m = JSON.parse(raw) } catch { return }
        if (m.type === 'open' && !live && LIVE_APPS[m.app]) {
          // the newest page wins: a second tab with the same app takes the session over
          liveFor(ticket.userId, m.app)?.close()
          live = startLive(ticket.userId, m.app, String(m.file || '').slice(0, 200), ws)
          if (m.editor && OFFICE_KIND[m.editor]) live.editor = m.editor
          lives.set(`${m.app}:${ticket.userId}`, live)
          try { await live.ready } catch (e) { ws.send(JSON.stringify({ type: 'error', message: e.message })); return ws.close() }
          ws.send(JSON.stringify({ type: 'live', app: m.app }))
          console.log(`[craft-live] ${m.app} open '${live.file}' user=${ticket.userId.slice(0, 8)} port=${live.port}`)
        } else if (m.type === 'file' && live) {
          live.file = String(m.file || '').slice(0, 200)
        } else if (m.type === 'reply' && live) {
          const p = live.pending.get(m.id)
          if (!p) return
          live.pending.delete(m.id)
          clearTimeout(p.timer)
          if (p.resolve) return p.resolve(m)
          reply(p.sock, m.error != null ? { id: p.id, ok: false, error: String(m.error) } : { id: p.id, ok: true, result: m.result ?? null })
        }
      })
      ws.on('close', () => {
        clearInterval(ping)
        if (live) console.log(`[craft-live] ${live.app} closed user=${live.userId.slice(0, 8)}`)
        live?.close()
      })
    })
  })
}

// A document the agent cannot edit where it is open (PDF, 파워포인트, HTML, 마인드맵, a .txt): it is changed on the server — in the agent's
// workroom — and kept as a new version of the same file (its card; the open editor offers 「이 판으로 바꾸기」). 2026-12-07 recording: a PDF
// open beside the chat with a rate table attached got a browser task instead, and the hint said 「작업실의 그 파일을 고치고」 for a file
// that was never in the workroom (an upload is in storage only, where the agent runs on other machines). The way there: its address from
// office_open (lib/officeOpen.js — the conversation's own file, never a web page), the edit in the workroom, saved under the same name.
// For a PDF the ways PyMuPDF has for each kind of edit (checked 2026-12-07 with PyMuPDF 1.26: Korean text by insert_htmlbox, a table with
// css borders) — the agent's own tools, not a rule here.
// card: the card the open document was opened from (its msgId — the version on the person's screen). 2026-12-08: a second 「이대로 반영해
// 줘」 on the same PDF — the person's file and the first new version share the name, so office_open by name is ambiguous, and a workroom
// copy of that name may be another version than the one on the screen. With the card, the version on the screen is the one fetched.
export function newVersionWay(file, editor, { card = null } = {}) {
  const name = String(file || '').split(/[\\/]/).pop() || '문서'
  const handle = /^[0-9a-f-]{36}$/i.test(String(card || '')) ? `card:${card}` : null
  return (handle
    ? `사람이 지금 열어 둔 판은 ${handle} 예요 — 같은 이름의 판이 여럿일 수 있으니 작업실의 '${name}' 대신 office_open 에 '${handle}' 를 주어 그 판의 읽을 주소(address)를 받고, 그 주소에서 작업실로 내려받아(예: curl -sSL -o '${name}' '<address>') 고치세요. `
    : `작업실에 '${name}' 이 없으면 office_open 에 '${name}' 을 주어 읽을 주소(address)를 받고, 그 주소에서 작업실로 내려받아(예: curl -sSL -o '${name}' '<address>') 고치세요. `) +
    (editor === 'pdf'
      ? 'PDF 는 PyMuPDF(import pymupdf — 없으면 pip install pymupdf)로 고쳐요: 글 바꾸기는 page.search_for 로 자리를 찾아 add_redact_annot 뒤 apply_redactions 로 지우고 그 자리에 insert_htmlbox 로 새 글을, ' +
        '표(단가표 등)는 insert_htmlbox 에 <table> 과 css(th,td{border:1px solid #000})를 주어 그 자리나 새 쪽(new_page)에, 그림은 insert_image, ' +
        '쪽 더하기 · 지우기 · 돌리기 · 순서는 insert_pdf · delete_page · set_rotation · select, 강조 · 메모는 add_highlight_annot · add_text_annot 로 하세요. ' +
        '고친 쪽은 그림으로 떠서(get_pixmap) 글자가 깨지지 않았는지 직접 보세요. '
      : '') +
    `다 고치면 작업실에 같은 이름('${name}')으로 저장하세요(다른 이름의 사본은 만들지 마세요). `
}

// what the agent is told while an app is open in the page (lib/agent.js delegate)
const LIVE_TOOLS = {
  photocraft: 'photocraft_doc_inspect 로 레이어를 확인하고, photocraft_command_run(예: 글자 레이어 색·내용 바꾸기, 새 글자 레이어)으로 고치세요. ' +
    // line art (a CAD render, a diagram): a luminance map (gradientMap) sends strokes as dark as the background
    // into the background — the plan's red furniture vanished. Colour by distance from the background instead.
    '선 그림·도면처럼 바탕 위에 선이 그려진 그림의 색을 문서 색조에 맞출 때는 밝기로 바꾸는 gradientMap·hueSaturation 을 쓰지 말고(바탕과 밝기가 비슷한 선이 사라져요) 바탕색을 기준으로 칠하세요: ' +
    'photocraft_command_batch steps=[{"id":"select.magicWand","params":{"x":3,"y":3,"tolerance":14,"contiguous":false,"antiAlias":false}},{"id":"edit.fill","params":{"contents":"color","color":"<바탕색, 예 #eef5fc>"}},{"id":"select.inverse"},{"id":"select.modify.expand","params":{"radius":1}},{"id":"edit.fill","params":{"contents":"color","color":"<선 색, 예 #1f3a6e>"}},{"id":"select.deselect"}]. ' +
    '다시 조정하라고 하면 먼저 select.all → edit.fillHistory 로 원래 그림으로 되돌린 뒤 select.deselect 하고 같은 순서로 새 색을 칠하세요',
  vectorcraft: 'vectorcraft_inspect 계열로 객체를 확인하고, vectorcraft_add_text·vectorcraft_set_paint·vectorcraft_command_run 으로 고치세요',
  filmcraft: 'filmcraft_project_inspect·filmcraft_sequence_inspect 로 확인하고 filmcraft_command_run 으로 고치세요(file.newProject·가져오기 금지, 자막 글꼴은 웹에도 있는 NanumGothic)',
  cadcraft: 'cadcraft_inspect_drawing·cadcraft_find_text·cadcraft_query_entities 로 확인하고, cadcraft_command_line·cadcraft_script·cadcraft_execute 로 고친 뒤 cadcraft_render 로 직접 보세요(cadcraft_new_drawing·cadcraft_open 금지)',
  soundcraft: 'soundcraft_inspect_session 으로 트랙·클립을 확인하고, soundcraft_execute·soundcraft_batch(soundcraft_list_commands 의 명령: mix.volume·mix.pan·track.rename·track.new 등)로 고치세요(soundcraft_new_session·soundcraft_open_session 금지)',
}
export function liveHint(open) {
  if (!open) return ''
  if (open.app === 'ieumoffice') {
    const kind = OFFICE_KIND[open.editor] || '문서'
    const editable = liveEditable(open)
    const mention = '사용자가 문서에서 가리킨 대상(@표 N, @이미지 N, @문단, @범위)이 메시지 끝에 붙어 오면 바로 그 대상만 고치세요(표 번호·행·열·범위가 적혀 있어요). ' +
      '사용자가 문서에서 골라 둔 부분(선택)이 붙어 오면 요청은 그 부분에 대한 것이에요: 골라 둔 글(text)과 그 자리(blockIndex~blockEnd, 표면 range, 엑셀은 cells)만 고치세요 — "이 부분" · "여기" 는 앞 턴의 결과물이 아니라 그 골라 둔 부분이에요. '
    const done = '도구 결과가 오류이거나 바뀐 곳이 없다고 하면 고쳤다고 말하지 말고, 다른 대상으로 다시 해 보거나 고치지 못했다고 그대로 알리세요. '
    // (the same file open in two places — a PC and a phone, two tabs: the session of the page this message came from)
    const which = open.opening ? `같은 파일이 여러 곳에 열려 있으면 office_live_documents 목록에서 opening 이 '${open.opening}' 인 세션이 이 메시지를 보낸 화면이에요 — 그 세션만 고치세요. ` : ''
    // (the turn's own workroom may hold a copy of the same file — an earlier turn wrote it: never that copy, the editor is the document)
    const notCopy = `작업실(작업 폴더)에 같은 이름의 파일이 있어도 그 사본을 고치거나 새로 쓰지 마세요 — 열린 편집기가 그 문서예요(사본을 고치면 열린 화면은 그대로이고 새 판 카드만 생겨요). `
    return `\n\n(사용자가 지금 이음오피스 ${kind} 편집기에서 '${open.file || '문서'}' 을 열어 두었어요. 이 메시지는 그 열린 문서에 대한 것이에요. ` +
      (editable
        ? `office_live_documents 로 그 문서의 session_id 를 찾고 office_live_read 로 지금 내용을 읽은 뒤, 사람이 보는 화면에서 바로 고치세요: ` + which + notCopy +
          // (the page said what is open, but the editor may not be reachable: no new file in its place)
          `office_live_documents 도구가 없거나 그 목록에 이 문서가 없으면 편집기와 연결되지 않은 것이에요 — 새 문서를 만들지 말고(파일·다운로드 링크도 금지), "편집기와 연결되지 않아 열린 문서를 바로 고치지 못했어요" 라고 먼저 알린 뒤 넣을 내용을 답 안에 글로만 보여 주세요. ` +
          mention + done + (open.editor === 'markdown'
            ? `마크다운은 office_live_read 가 블록 번호 목차("번호 | 종류 | 앞부분")와 편집 연산 설명서를 줘요(from_block~to_block 을 주면 그 블록의 마크다운 원문도). ` +
              `고칠 때는 office_live_apply_ops 에 그 설명서의 연산을 보내세요: 글 일부는 replaceText {"op":"replaceText","target":{"start":N,"end":M},"find":"…","replace":"…"}, ` +
              `링크는 setLink {"op":"setLink","target":{"start":N,"end":M},"find":"링크를 걸 글","href":"https://…"}(골라 둔 목록 항목마다 find 로 하나씩), 굵게 등은 setStyle, ` +
              `블록 통째는 replaceBlocks {"target":{"start":N,"end":M},"markdown":"…"}, 새 블록은 insertContent {"after":N,"markdown":"…"}, 표 구조는 editTable. ` +
              `target 은 번호로만 주세요("selection" 은 사람이 지금 고른 곳이라 쓰지 마세요). 골라 둔 부분이 있으면 그 blockIndex~blockEnd 가 target 이에요. ` +
              `번호로 고치기 전에는 꼭 office_live_read 로 읽으세요: 그 사이 사람이 그 블록을 고쳤으면 편집기가 고치지 않고 알려 주니, 다시 읽고 지금 번호로 고치세요. ` +
              `고친 곳은 사람 화면에서 잠깐 노랗게 보이고, 사람은 되돌리기(⌘Z)로 되돌릴 수 있어요. `
            : open.editor === 'hwp'
            ? `한글은 표를 office_live_hwp_table(action read·fill·add_rows·remove_rows, 표·행·열 번호는 1부터, add_rows 뒤에는 새 줄을 fill 로 채우기), 글은 office_live_hwp_text(replace·insert)로 고치세요. 합계·소계 칸이 있으면 숫자를 다시 계산해 함께 고치세요. 그림은 이 도구로 고치지 않아요(그림 편집은 포토크래프트가 맡아요). `
            : open.editor === 'docs'
            ? `골라 둔 부분이 표 칸이면(선택의 kind 가 table) 칸 서식은 office_live_apply_ops 의 setTableCellFormat 으로 그 칸만 고치세요: ` +
              `[{"op":"setTableCellFormat","target":{"nodeType":"table","blockIndexes":[선택의 blockIndex]},"range":선택의 range(0부터 센 행·열 그대로),"vAlign":"center"}] — 세로 정렬은 vAlign(top·center·bottom), 칸 색은 fill, 테두리는 borders. ` +
              // (production 11-25: the agent also zeroed the paragraph spacing on the selection's from/to — one cell of ten)
              `세로 정렬은 vAlign 하나면 돼요: 편집기가 칸 높이는 그대로 두고 칸 안 문단의 위아래 간격을 옮겨 글을 그 자리에 놓아요(문단 간격을 따로 바꾸지 마세요). ` +
              `칸 안 글의 가로 정렬·글꼴은 setParagraphFormat·setFont 를 선택의 textRanges 마다 하나씩, target {"blockIndexes":[blockIndex],"range":{"from":textRanges 의 from,"to":textRanges 의 to}} 로 보내세요 — textRanges 는 골라 둔 칸을 행마다 덮고, 선택의 from·to 는 첫 칸 하나만 가리켜요. 표가 아닌 선택은 선택의 from·to 를 그대로 쓰세요. ` +
              `결과에 verified 가 오면 문서에서 확인된 것이고, 서식이 문서에 나타나지 않았다는 오류가 오면 그 이유(칸·문단)를 office_live_read 로 보고 고치세요. ` +
              `글 일부(표 칸 안의 글 포함)를 바꿀 때는 서식이 그대로 남는 office_live_apply_ops 의 findReplace 연산([{"op":"findReplace","find":"…","replace":"…"}])을 먼저 쓰세요. ` +
              `문단 하나를 통째로 바꿀 때만 office_live_replace 에 match_text(바꿀 블록에 든 글)를 주세요(블록 번호는 앞 변경에 밀려요, 표 블록은 통째로 바꾸지 마세요). ` +
              `새 문단은 office_live_write(after_block_index 로 위치 지정), 그 밖의 서식은 office_live_apply_ops(연산은 office_guide). `
            : `셀 값은 office_live_apply_ops 의 set_cell, 수식은 set_formula(수식을 type:"text" 로 쓰지 마세요), 행을 더할 때는 insert_rows 로 끼운 뒤(뒤 주소가 밀려요) 값·수식을 넣고 합계 범위를 넓히세요. 이미 있는 표 서식은 바꾸지 마세요(연산은 office_guide xlsx 참고). `)
        // (2026-12-05: 「읽고 답하라」 here and the work folder's 「그 자리에서 고치라」 together — the agent edited its workroom copy, a new card
        // came, and it made up 「열려 있는 편집 화면에는 바로 반영되지 않을 수 있어요」. Now it is said what happens: a new version of the same
        // file, which the person can switch the open editor to)
        : `이 형식은 열린 화면을 바로 고치는 도구가 없어요. 고쳐 달라고 하면 같은 이름의 파일을 새 판으로 고쳐 두세요(작업실의 그 파일을 고치고, 다른 이름의 사본은 만들지 마세요): ` +
          `그 판은 대화에 파일 카드로 오고, 열린 편집기 위에 「AI가 이 문서의 새 판을 만들었어요 · 이 판으로 바꾸기」가 떠요. 답에서는 새 판을 만들었고 열린 편집기에서 「이 판으로 바꾸기」로 볼 수 있다고 그대로 알리세요. ` +
          // (2026-12-07: the file was never in the workroom, and the agent went to a browser — the way to the file and how to edit it)
          newVersionWay(open.file, open.editor, { card: open.msgId || null }) +
          `묻기만 하면 내용을 읽어(office_read_document — file_url 은 office_open 의 address) 답하세요. `) +
      // (2026-12-07: a browser task read pages instead of editing the open PDF — this document and this chat's files are not web pages)
      `이 문서와 이 대화의 파일 · 첨부는 브라우저(browser_task)로 열지 마세요 — 첨부는 이 메시지에 적힌 경로나 함께 실린 이미지로 직접 읽으세요. ` +
      (editable ? `새 문서를 만들거나 파일로 내려받지 말고, 저장은 사용자가 해요(office_live_save 를 부르지 마세요). 다 고치면 무엇을 바꿨는지 짧게 답하세요.)`
        : `저장은 사용자가 해요(office_live_save 를 부르지 마세요). 다 고치면 무엇을 바꿨는지 짧게 답하세요.)`)
  }
  return `\n\n(사용자가 지금 ${open.title} 에서 '${open.file || '문서'}' 을 열어 두었어요. ${open.app}_ 도구는 그 화면에 바로 적용돼요. ` +
    `새 문서를 만들거나 다른 파일을 열지 말고 열린 문서를 그대로 고치세요: ${LIVE_TOOLS[open.app]}. 저장은 사용자가 해요(doc_save·save_file·export 를 부르지 마세요). 다 고치면 무엇을 바꿨는지 짧게 답하세요.)`
}
