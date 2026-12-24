// 늦게 뜨는 메뉴가 있는 작은 사이트(시험용, 지어낸 것 — 어느 실제 사이트도 아니다): 「도구」를 누르면 목록이 열리고, 「더보기」를 누르면
// 하위 목록이 열린다. 하위 목록의 「Deep Research」는 ?ms= 밀리초 뒤에 나타난다(애니메이션 · 늦게 불러오는 항목 — 2026-12-20 Gemini 녹화).
// ?never=1: 끝내 나타나지 않는다. 항목을 고르면 「선택됨: Deep Research」가 화면에 선다.
import http from 'node:http'

const PAGE = `<!doctype html><html lang="ko"><meta charset="utf-8"><title>가상 대화 도우미</title>
<body style="font:14px sans-serif;margin:24px">
<h1>가상 대화 도우미</h1>
<div id="chosen">선택 없음</div>
<textarea aria-label="질문 입력" placeholder="무엇이든 물어보세요"></textarea>
<button id="tools" aria-haspopup="menu" aria-expanded="false" onclick="openTools()">도구</button>
<div id="menu" role="menu" style="display:none;border:1px solid #ccc;padding:6px;width:220px">
  <button role="menuitem" onclick="pick('이미지 만들기')">이미지 만들기</button><br>
  <button role="menuitem" onclick="pick('Canvas')">Canvas</button><br>
  <button role="menuitem" id="more" onclick="openMore()">더보기</button>
  <div id="sub" role="menu" style="display:none;border-top:1px solid #eee;margin-top:6px"></div>
</div>
<script>
const q = new URLSearchParams(location.search)
const ms = Number(q.get('ms') || 800), never = q.get('never') === '1'
function openTools(){ document.getElementById('menu').style.display='block'; document.getElementById('tools').setAttribute('aria-expanded','true') }
function pick(name){ document.getElementById('chosen').textContent='선택됨: '+name; document.getElementById('menu').style.display='none' }
function openMore(){
  const sub = document.getElementById('sub'); sub.style.display='block'
  sub.innerHTML = '<button role="menuitem" onclick="pick(\\'Guided Learning\\')">Guided Learning</button>'
  if (!never) setTimeout(() => { sub.insertAdjacentHTML('beforeend', '<br><button role="menuitem" onclick="pick(\\'Deep Research\\')">Deep Research</button>') }, ms)
}
</script></body></html>`

export async function startLateMenu() {
  const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(PAGE) })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r) }) }
}
