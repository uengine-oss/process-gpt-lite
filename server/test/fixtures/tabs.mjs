// 한 사람의 브라우저 작업 여러 개가 탭으로 함께 도는 시험용 사이트(test/browser-parallel-tabs.test.js). 이름 · 글은 지어낸 것이고, 밖으로 나가는
// 요청은 없다. 요청마다 언제 들어와 언제 끝났는지 적는다(hits).
//   /page/<이름>       제목 「탭 시험 <이름>」 · 「받기」 단추(그 이름의 파일을 받음) · 「새 탭」 링크(target=_blank → /pop/<이름>) ·
//                      「지우기」 단추(누르면 /did/<이름> 요청 — 눌렸는지 hits 로 본다)
//   /slow/<이름>?ms=   ms 뒤에야 답하는 페이지(두 작업이 그 사이에 겹치는지)
//   /file/<이름>.txt   내려받는 파일(attachment)
//   /pop/<이름>        새 탭으로 열리는 페이지, 「닫기」 단추가 창을 닫는다
//   /login             signed 쿠키가 없으면 「로그인해 주세요」와 로그인 칸 · 「로그인」 단추(화면 맨 위 전체 — 누르면 쿠키를 심고 같은 주소로),
//                      있으면 「환영합니다」
import http from 'node:http'

const html = (title, body) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${title}</title></head><body style="margin:0;font:16px sans-serif">${body}</body></html>`

export async function startTabs() {
  const hits = []
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x')
    const hit = { path: u.pathname, at: Date.now(), end: 0, cookie: req.headers.cookie || '' }
    hits.push(hit)
    const send = (status, type, body, headers = {}) => { hit.end = Date.now(); res.writeHead(status, { 'Content-Type': type, 'Cache-Control': 'no-store', ...headers }); res.end(body) }
    let m
    if ((m = /^\/page\/([\w-]+)$/.exec(u.pathname))) {
      return send(200, 'text/html; charset=utf-8', html(`탭 시험 ${m[1]}`, `<h1>탭 시험 ${m[1]}</h1><p>이 페이지는 ${m[1]} 작업의 것이다.</p>
<a href="/file/${m[1]}.txt" download>받기</a> <a href="/pop/${m[1]}" target="_blank">새 탭</a>
<button onclick="fetch('/did/${m[1]}')">지우기</button>`))
    }
    if ((m = /^\/slow\/([\w-]+)$/.exec(u.pathname))) {
      const ms = Math.min(Number(u.searchParams.get('ms')) || 1000, 10000)
      return setTimeout(() => send(200, 'text/html; charset=utf-8', html(`느린 ${m[1]}`, `<h1>느린 페이지 ${m[1]}</h1><p>${ms} ms 뒤에 왔다.</p>`)), ms)
    }
    if ((m = /^\/file\/([\w-]+)\.txt$/.exec(u.pathname))) {
      return send(200, 'text/plain; charset=utf-8', `file of ${m[1]}\n`, { 'Content-Disposition': `attachment; filename="${m[1]}.txt"` })
    }
    if ((m = /^\/pop\/([\w-]+)$/.exec(u.pathname))) {
      return send(200, 'text/html; charset=utf-8', html(`팝업 ${m[1]}`, `<h1>팝업 ${m[1]}</h1><button onclick="window.close()">닫기</button>`))
    }
    if (/^\/did\//.test(u.pathname)) return send(200, 'text/plain', 'ok')
    if (u.pathname === '/login') {
      if (/(^|;\s*)signed=1/.test(req.headers.cookie || '')) return send(200, 'text/html; charset=utf-8', html('가상 서비스', '<h1>환영합니다</h1><p>가상 서비스의 내 작업 공간이다.</p>'))
      return send(200, 'text/html; charset=utf-8', html('가상 서비스 로그인', `<button id="go" style="display:block;width:100%;height:300px;font-size:28px"
  onclick="document.cookie='signed=1; path=/'; location.replace('/login')">로그인</button>
<h1>로그인해 주세요</h1><form onsubmit="event.preventDefault()"><input name="email" type="email" placeholder="이메일"> <input name="password" type="password" placeholder="비밀번호"></form>`))
    }
    send(404, 'text/plain', 'no')
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  const url = `http://127.0.0.1:${server.address().port}`
  return { url, hits, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(() => r()) }) }
}
