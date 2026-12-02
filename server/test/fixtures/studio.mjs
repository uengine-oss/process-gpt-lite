// 오래 걸려 만들어지는 파일을 받는 작은 사이트: 생성을 누르면 몇 초 뒤 다운로드가 생긴다. 파일 올리기 칸도 있다. 시험용.
import http from 'node:http'

const PAGE = `<!doctype html><html lang="ko"><meta charset="utf-8"><title>스튜디오</title><body>
<h1>스튜디오</h1>
<div id="src">소스 0개</div>
<input id="file" type="file" aria-label="파일 업로드" onchange="document.getElementById('src').textContent='소스 1개: '+this.files[0].name">
<button id="pick" onclick="document.getElementById('file').click()">파일 고르기</button>
<input id="title" aria-label="제목" placeholder="제목">
<button id="go" onclick="start()">생성</button>
<div id="nlm"><div id="src2">소스 0개</div>
<button id="nlmup" onclick="pickNlm()">파일 업로드</button>
<button id="nlmfield" onclick="fieldNlm()">파일 칸 열기</button>
<button id="route" onclick="toProfile()">내 정보</button></div>
<div id="state">대기</div><div id="done"></div>
<script>
// NotebookLM 처럼: 파일 칸이 페이지에 없고, 누를 때 숨은 칸을 만들어 그 칸을 누른다(파일 고르는 창) — 「파일 칸 열기」는 칸만 만들고 창은 열지 않는다
function nlmField(){ const f=document.createElement('input'); f.type='file'; f.accept='.pdf'; f.style.display='none';
  f.onchange=()=>{ document.getElementById('src2').textContent='소스 1개: '+f.files[0].name }; document.body.appendChild(f); return f }
function pickNlm(){ nlmField().click() }
function fieldNlm(){ nlmField() }
// 한 페이지짜리 사이트의 경로 바꾸기: 같은 문서에서 다른 화면(내 정보)으로 가고, 그 화면에 사진 칸 하나가 생긴다
function toProfile(){ history.pushState({}, '', '/profile'); const f=document.createElement('input'); f.type='file'; f.setAttribute('aria-label','사진'); document.body.appendChild(f) }
function start(){ const s=document.getElementById('state'); s.textContent='생성 중'; const wait=Number(new URLSearchParams(location.search).get('ms')||1000);
  setTimeout(()=>{ s.textContent='완료'; document.getElementById('done').innerHTML='<a id="dl" href="/report.pdf" download="오디오 보고서.pdf">다운로드</a>' }, wait) }
</script></body></html>`

export async function startStudio() {
  const server = http.createServer((req, res) => {
    if (req.url.startsWith('/report.pdf')) { res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Disposition': 'attachment' }); return res.end('%PDF-1.4 studio test') }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); res.end(PAGE)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${server.address().port}/`, close: () => new Promise((r) => server.close(r)) }
}
