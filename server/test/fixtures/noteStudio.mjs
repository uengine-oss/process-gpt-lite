// A made-up notebook like NotebookLM's, for the tests and the demo of change browser-download-names (no real service, no real names —
// 가나정밀 is a made-up company). Its studio panel holds two finished items, each with a more_vert menu (공유 · 이름 바꾸기 · 다운로드), and its
// 「다운로드」 hands the file over the way the real one did on 2026-12-09: the slides as 「download.pdf」 (Content-Disposition), the audio
// overview with no name at all (an octet stream at …/download — the browser calls it 「download」).
//   /            the notebook 「가나정밀 공정 개선 노트」
//   /?named=1    the same, but the slides come under a name of their own: 「가나정밀_공정개선_슬라이드_v3.pdf」
// startNoteStudio({ pdf, m4a }) — the bytes it hands over (Buffers) → { url, hits: [paths downloaded], close() }
import http from 'node:http'

export const NOTEBOOK = '가나정밀 공정 개선 노트'
export const OWN_NAME = '가나정밀_공정개선_슬라이드_v3.pdf'

const PAGE = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${NOTEBOOK} - 노트 스튜디오</title>
<style>
body{margin:0;display:flex;gap:16px;font:15px/1.5 -apple-system,'Apple SD Gothic Neo',sans-serif;color:#202124;background:#f8f9fa}
section,main,aside{background:#fff;border-radius:16px;margin:16px 0;padding:16px}
section{width:220px;margin-left:16px} main{flex:1} aside{width:300px;margin-right:16px}
h2{font-size:15px;margin:0 0 12px;color:#5f6368} h1{font-size:24px;margin:8px 0 12px}
.src{padding:8px 10px;border-radius:10px;background:#f1f3f4;font-size:14px}
.item{display:flex;align-items:center;gap:10px;padding:10px;border-radius:12px;background:#f1f3f4;margin:8px 0}
.item b{display:block;font-size:14px} .item small{color:#5f6368} .item .tx{flex:1}
.mv{border:0;background:none;font:12px monospace;color:#5f6368;cursor:pointer;padding:6px}
[role=menu]{position:fixed;right:40px;top:200px;background:#fff;border-radius:12px;box-shadow:0 4px 18px rgba(0,0,0,.2);padding:8px;display:flex;flex-direction:column;min-width:160px}
[role=menu] button{border:0;background:none;text-align:left;padding:10px 14px;font:15px sans-serif;cursor:pointer;border-radius:8px}
[role=menu] button:hover{background:#f1f3f4}
</style></head><body>
<section><h2>출처</h2><div class="src">3분기 라인 점검 메모.pdf</div></section>
<main><h1>${NOTEBOOK}</h1><p>소스 1개 · 2026. 12. 9.</p>
<p>3분기 라인 점검 메모를 바탕으로 용접 라인의 불량 원인과 개선 순서를 정리한 노트입니다. 이 노트와 회사 이름은 시험용으로 지어낸 것입니다.</p></main>
<aside><h2>스튜디오</h2>
<div class="item"><span>🗂</span><span class="tx"><b>슬라이드 자료</b><small>${NOTEBOOK} · 소스 1개</small></span><button class="mv" data-item="slides">more_vert</button></div>
<div class="item"><span>🎧</span><span class="tx"><b>오디오 오버뷰</b><small>딥 다이브 · 3분</small></span><button class="mv" data-item="audio">more_vert</button></div>
</aside>
<script>
let open = null
function closeMenu(){ document.querySelector('[role=menu]')?.remove(); open = null }
function take(path){ const a = document.createElement('a'); a.href = path; document.body.appendChild(a); a.click(); a.remove() }
document.addEventListener('click', (e) => {
  const mv = e.target.closest('.mv')
  if (mv) {
    closeMenu(); open = mv.dataset.item
    const m = document.createElement('div'); m.setAttribute('role', 'menu')
    m.innerHTML = '<button>공유</button><button>이름 바꾸기</button><button data-dl>다운로드</button>'
    m.style.top = (mv.getBoundingClientRect().bottom + 6) + 'px'
    document.body.appendChild(m); e.stopPropagation(); return
  }
  const b = e.target.closest('[role=menu] button')
  if (b) { const which = open; closeMenu(); if (b.hasAttribute('data-dl')) take(which === 'slides' ? '/dl/slides' + location.search : '/dl/audio/download'); return }
  if (!e.target.closest('[role=menu]')) closeMenu()
})
</script></body></html>`

export async function startNoteStudio({ pdf, m4a }) {
  const hits = []
  const server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x')
    if (u.pathname === '/dl/slides') {
      hits.push(u.pathname)
      const name = u.searchParams.has('named') ? OWN_NAME : 'download.pdf'
      res.writeHead(200, { 'Content-Type': 'application/pdf', 'Content-Length': pdf.length,
        'Content-Disposition': `attachment; filename="${/^[\x20-\x7e]*$/.test(name) ? name : 'download.pdf'}"; filename*=UTF-8''${encodeURIComponent(name)}` })
      return res.end(pdf)
    }
    if (u.pathname === '/dl/audio/download') {
      hits.push(u.pathname)
      res.writeHead(200, { 'Content-Type': 'application/octet-stream', 'Content-Length': m4a.length, 'Content-Disposition': 'attachment' })
      return res.end(m4a)
    }
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' })
    res.end(PAGE)
  })
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${server.address().port}/`, hits, close: () => new Promise((r) => { server.closeAllConnections?.(); server.close(r) }) }
}
