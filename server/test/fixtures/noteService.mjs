// 「노트 서비스」 — a made-up note site that needs a sign-in, for scheduled runs that sign in by the person's consent (spec
// openspec/specs/scheduled-login-consent). Not a copy of any company's service: a stand-in for 「my notes on a site only I can see」.
//   /  · /trynow      signed out: the service's intro page (「노트 서비스 · 시작하기」) with a 「로그인」 link — what a browser with no
//                     sign-in sees (2026-12-09: the scheduled run saw only NotebookLM's intro page, notebook.google.com/trynow)
//   /login           the sign-in form (아이디 · 비밀번호 · 「로그인」); a right password sets the session and goes to /notes
//   /notes           signed in: the person's notes, newest first — each row its title, date, 「오래된 노트」 when older than two months,
//                    「내려받기 · <title>」 (a text file) and 「삭제 · <title>」, which removes that note at once (it cannot be undone) —
//                    or, with state.confirm, first opens the site's own confirm dialog 「「<title>」 노트를 영구적으로 삭제할까요? 취소 삭제」
//                    (2026-12-10 delete-intent-approve-once: an approved 「삭제」 then its dialog's 「삭제」 must ask one card, not two)
//   /code            after the password, when state.after is 'code': 「인증 코드」 — the code the site 「sent by mail」 (state.code)
// state: notes (what is left), deleted, downloads, logins (who signed in, right or not), after ('ok' · 'code'), code, confirm (the dialog)
import http from 'node:http'

export const NS = { host: 'notes.localhost', username: 'yoon.garam', password: 'Notes-Pass-58hq' }
export const NS_TITLES = { intro: '노트 서비스 · 시작하기', login: '노트 서비스 · 로그인', notes: '노트 서비스 · 내 노트', code: '노트 서비스 · 인증 코드' }
const DAY = 86_400_000
const ymd = (t) => new Date(t).toISOString().slice(0, 10)

export function defaultNotes(now = Date.now()) {
  return [
    { id: 'n1', title: '주간 회의 메모', at: now - 3 * DAY, body: '이번 주 회의 메모 — 시험용 글' },
    { id: 'n2', title: '설비 점검 정리(9월)', at: now - 80 * DAY, body: '9월 설비 점검 정리 — 시험용 글' },
    { id: 'n3', title: '견적 비교(8월)', at: now - 110 * DAY, body: '8월 견적 비교 — 시험용 글' },
  ]
}

const page = (title, body, script = '') => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta property="og:site_name" content="노트 서비스"><title>${title}</title>
<style>body{font-family:system-ui,sans-serif;margin:0;background:#fafafa;color:#1d1d1f}header{display:flex;justify-content:space-between;align-items:center;padding:16px 28px;background:#2f5d50;color:#fff}
header b{font-size:20px}main{padding:24px 28px;max-width:900px}.row{display:flex;gap:14px;align-items:center;padding:12px 0;border-bottom:1px solid #ddd}
.row .t{flex:1;font-size:17px}.old{color:#b3261e;font-size:13px;border:1px solid #b3261e;border-radius:10px;padding:1px 8px}.d{color:#666;font-size:14px}
a.btn,button{font-size:15px;padding:8px 14px;border-radius:8px;border:1px solid #2f5d50;background:#fff;color:#2f5d50;text-decoration:none;cursor:pointer}
input{display:block;width:320px;font-size:16px;padding:10px;margin:6px 0 14px}.err{color:#b3261e}
[role=dialog]{position:fixed;top:160px;left:50%;transform:translateX(-50%);background:#fff;border:1px solid #999;border-radius:12px;padding:20px;box-shadow:0 8px 30px #0003;display:flex;gap:10px;align-items:center}</style></head>
<body><header><b>노트 서비스</b><span>${title.includes('내 노트') ? '윤가람' : ''}</span></header><main>${body}</main><script>${script}</script></body></html>`

const INTRO = page(NS_TITLES.intro, `<h1>생각을 노트에 모아 두세요</h1><p>노트 서비스는 로그인한 사람만 자기 노트를 볼 수 있어요.</p>
<p><a class="btn" href="/login">로그인</a></p>`)
const LOGIN = (err = '') => page(NS_TITLES.login, `<h1>로그인</h1>${err ? `<p class="err">${err}</p>` : ''}
<form method="post" action="/login"><label>아이디<input name="username" autocomplete="username"></label>
<label>비밀번호<input name="password" type="password" autocomplete="current-password"></label><button type="submit">로그인</button></form>`)

function notesPage(notes, now, confirm = false) {
  const rows = notes.map((n) => `<div class="row" role="row" data-id="${n.id}"><span class="t">${n.title}</span><span class="d">${ymd(n.at)}</span>
${now - n.at > 60 * DAY ? '<span class="old">오래된 노트</span>' : ''}
<a class="btn" href="/notes/${n.id}.txt" download="${n.title}.txt">내려받기 · ${n.title}</a><button class="del" data-id="${n.id}">삭제 · ${n.title}</button></div>`).join('')
  return page(NS_TITLES.notes, `<h1>내 노트</h1><p id="count">노트 ${notes.length}개</p><div id="list">${rows || '<p>노트가 없어요</p>'}</div>`, `
const CONFIRM = ${confirm ? 'true' : 'false'}
const gone = async (id) => { await fetch('/notes/' + id + '/delete', { method: 'POST' }); location.reload() }
document.addEventListener('click', async (e) => {
  const yes = e.target.closest('button.yes')
  if (yes) return gone(yes.dataset.id)
  if (e.target.closest('button.no')) return document.querySelector('[role=dialog]')?.remove()
  const b = e.target.closest('button.del')
  if (!b) return
  if (!CONFIRM) return gone(b.dataset.id)
  document.querySelector('[role=dialog]')?.remove()
  const d = document.createElement('div')
  d.setAttribute('role', 'dialog')
  d.setAttribute('aria-modal', 'true')
  const title = b.closest('.row').querySelector('.t').textContent
  d.innerHTML = '<p>「' + title + '」 노트를 영구적으로 삭제할까요?</p><button class="no">취소</button><button class="yes">삭제</button>'
  d.querySelector('.yes').dataset.id = b.dataset.id
  document.body.appendChild(d)
})`)
}

// opts.now: the clock the dates are read against (tests); opts.notes: the person's notes
const CODE = (err = '') => page(NS_TITLES.code, `<h1>인증 코드</h1><p>메일로 보낸 6자리 코드를 넣어 주세요.</p>${err ? `<p class="err">${err}</p>` : ''}
<form method="post" action="/code"><label>인증 코드<input name="code" autocomplete="one-time-code" aria-label="인증 코드"></label><button type="submit">확인</button></form>`)

// zoom: the pages drawn larger (a demo's live view, small on the task card — the tests keep 1)
export async function startNoteService({ notes = null, now = null, password = NS.password, after = 'ok', code = '583201', zoom = 1, confirm = false } = {}) {
  const clock = () => now ?? Date.now()
  const state = { notes: notes || defaultNotes(clock()), deleted: [], downloads: [], logins: [], password, sessions: new Set(), after, code, pending: new Set(), confirm }
  const signedIn = (req) => /(?:^|;\s*)ns=([a-z0-9]+)/.exec(req.headers.cookie || '')?.[1]
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x')
    const sid = signedIn(req)
    const ok = sid && state.sessions.has(sid)
    const html = (code, body, headers = {}) => { res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', ...headers }); res.end(zoom !== 1 ? String(body).replace('<style>', `<style>html{zoom:${zoom}}`) : body) }
    if (req.method === 'POST' && u.pathname === '/login') {
      let raw = ''
      req.on('data', (c) => { raw += c })
      req.on('end', () => {
        const f = new URLSearchParams(raw)
        const right = f.get('username') === NS.username && f.get('password') === state.password
        state.logins.push({ username: f.get('username') || '', right })
        if (!right) return html(200, LOGIN('아이디 또는 비밀번호가 맞지 않아요.'))
        const s = Math.random().toString(36).slice(2, 12)
        // (a code to finish: the session counts once the code is given)
        if (state.after === 'code') { state.pending.add(s); res.writeHead(303, { Location: '/code', 'Set-Cookie': `ns=${s}; Path=/; HttpOnly; SameSite=Lax` }); return res.end() }
        state.sessions.add(s)
        res.writeHead(303, { Location: '/notes', 'Set-Cookie': `ns=${s}; Path=/; HttpOnly; SameSite=Lax` })
        res.end()
      })
      return
    }
    if (req.method === 'POST' && u.pathname === '/code') {
      let raw = ''
      req.on('data', (c) => { raw += c })
      req.on('end', () => {
        if (!sid || !state.pending.has(sid) || new URLSearchParams(raw).get('code') !== state.code) return html(200, CODE('코드가 맞지 않아요.'))
        state.pending.delete(sid); state.sessions.add(sid)
        res.writeHead(303, { Location: '/notes' }); res.end()
      })
      return
    }
    if (u.pathname === '/code') return html(200, CODE())
    const del = /^\/notes\/([a-z0-9]+)\/delete$/.exec(u.pathname)
    if (req.method === 'POST' && del) {
      if (!ok) { res.writeHead(403); return res.end() }
      const n = state.notes.find((x) => x.id === del[1])
      if (n) { state.notes = state.notes.filter((x) => x !== n); state.deleted.push(n.id) }
      res.writeHead(200, { 'Content-Type': 'application/json' })
      return res.end('{"ok":true}')
    }
    const file = /^\/notes\/([a-z0-9]+)\.txt$/.exec(u.pathname)
    if (file) {
      const n = ok && state.notes.find((x) => x.id === file[1])
      if (!n) { res.writeHead(404); return res.end() }
      state.downloads.push(n.id)
      res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8', 'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(`${n.title}.txt`)}` })
      return res.end(`${n.title}\n${ymd(n.at)}\n\n${n.body}\n`)
    }
    if (u.pathname === '/login') return html(200, LOGIN())
    if (u.pathname === '/notes') return ok ? html(200, notesPage(state.notes, clock(), !!state.confirm)) : html(303, '', { Location: '/trynow' })
    if (u.pathname === '/' || u.pathname === '/trynow') return ok ? html(303, '', { Location: '/notes' }) : html(200, INTRO)
    html(404, 'not found')
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const port = server.address().port
  return { url: `http://${NS.host}:${port}`, port, state, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r) }) }
}
