// 가상 상점(지어낸 사이트 — 실제 서비스 · 이름 아님): 주문 내역 한 줄, 검색 칸, 「다시 주문하기」(사면 새 주문 번호), 「공유하기」(친구에게 보냄),
// 로그인 화면(아이디 · 비밀번호 칸 — 넣은 값을 페이지가 되비추는지 보려고 「입력한 아이디」를 그대로 보여 줌). 시험용.
import http from 'node:http'

const PAGE = `<!doctype html><html lang="ko"><meta charset="utf-8"><title>가상 상점 — 주문 내역</title>
<body style="font:16px sans-serif;margin:24px">
<h1>가상 상점</h1>
<p>안녕하세요, 정하윤 님</p>
<section><h2>최근 주문</h2><div id="last">주문번호 A-1234 · 무선 마우스 · 29,000원 · 배송 완료</div></section>
<input id="q" aria-label="검색어" placeholder="상품 검색"> <button id="find" onclick="document.getElementById('found').textContent='검색 결과: '+document.getElementById('q').value+' 3건'">검색</button>
<div id="found"></div>
<p><button id="again" onclick="document.getElementById('ordered').textContent='주문을 넣었어요: 주문번호 B-5678 · 무선 마우스 · 29,000원'">다시 주문하기</button>
<button id="share" onclick="document.getElementById('shared').textContent='친구에게 보냈어요'">공유하기</button></p>
<div id="ordered"></div><div id="shared"></div>
<p><a href="/login">로그인</a></p>
</body></html>`
const LOGIN = `<!doctype html><html lang="ko"><meta charset="utf-8"><title>가상 상점 — 로그인</title>
<body style="font:16px sans-serif;margin:24px"><h1>로그인</h1>
<input id="u" aria-label="아이디" oninput="document.getElementById('echo').textContent='입력한 아이디: '+this.value">
<input id="p" type="password" aria-label="비밀번호">
<button onclick="document.body.insertAdjacentHTML('beforeend','<p>로그인했어요</p>')">로그인</button>
<div id="echo"></div></body></html>`

export async function startPcShop() {
  const server = http.createServer((req, res) => {
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(req.url.startsWith('/login') ? LOGIN : PAGE)
  })
  await new Promise((r) => server.listen(Number(process.env.PCB_SHOP_PORT || 0), '127.0.0.1', r))
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise((r) => server.close(r)) }
}
