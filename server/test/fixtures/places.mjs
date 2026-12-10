// 지어낸 조사용 시험 사이트(change web-answer-evidence): 진짜 서비스 · 진짜 가게 · 진짜 사람은 없다. 사진은 이 파일이 그리는 SVG 그림이다.
//   /search?q=…   「가나지도」 — 회사 「가나정밀」 근처 식당 네 곳의 카드(그림 · 이름 · 별점 · 대표 메뉴 · 영업 시간 · 걸어서 몇 분)와 지도
//   /place/1…4    가게 한 곳 — 큰 그림, 메뉴판(표), 영업 시간, 주소(지어낸 것)
//   /compare      「가나몰」 — 레이저 거리계 두 제품(지어낸 이름)의 그림 · 값 표
//   /review/2     「다온 RM-80」 사용기(지어낸 글)
// 시험(server/test/webEvidence.test.js · e2e/tests/feature/web-answer-evidence.spec.js)과 데모 녹화가 같이 쓴다.
import http from 'node:http'

export const PLACES = [
  { id: 1, name: '가나 수제버거', kind: '수제버거', star: '4.6', reviews: '312', menu: '수제버거 11,000원', hours: '11:00~20:00', walk: '도보 4분', color: '#f4a340',
    board: [['수제버거', '11,000원'], ['치즈버거', '12,000원'], ['감자튀김', '4,000원'], ['점심 세트(버거+음료)', '13,500원']], addr: '가나시 정밀로 12, 1층' },
  { id: 2, name: '다온 돈카츠', kind: '돈카츠 · 우동', star: '4.4', reviews: '127', menu: '등심돈카츠 10,500원', hours: '11:30~21:00', walk: '도보 3분', color: '#c9772e',
    board: [['등심돈카츠', '10,500원'], ['치즈돈카츠', '12,500원'], ['냉우동', '8,500원']], addr: '가나시 정밀로 20, 2층' },
  { id: 3, name: '라온 국수', kind: '국수', star: '4.3', reviews: '98', menu: '잔치국수 7,000원', hours: '10:30~15:00 (주말 휴무)', walk: '도보 6분', color: '#e8d6a8',
    board: [['잔치국수', '7,000원'], ['비빔국수', '8,000원'], ['김밥', '3,500원']], addr: '가나시 마루길 3' },
  { id: 4, name: '마루 한정식', kind: '한정식', star: '4.1', reviews: '64', menu: '점심 정식 15,000원', hours: '11:30~14:30', walk: '도보 8분', color: '#8bb174',
    board: [['점심 정식', '15,000원'], ['불고기 정식', '18,000원']], addr: '가나시 마루길 17, 3층' },
]

// a drawing standing in for a photo of the dish (no real picture of a real place)
const FOOD = {
  1: `<rect width="240" height="150" fill="#fbe3c0"/><ellipse cx="120" cy="58" rx="70" ry="34" fill="#e3a04a"/><rect x="48" y="66" width="144" height="16" rx="8" fill="#5a8f3c"/>
      <rect x="44" y="80" width="152" height="18" rx="9" fill="#7a3e1d"/><rect x="50" y="96" width="140" height="10" rx="5" fill="#f2c94c"/><path d="M52 108h136a10 10 0 0 1-10 16H62a10 10 0 0 1-10-16z" fill="#e3a04a"/>
      <g fill="#fff6e0"><ellipse cx="96" cy="44" rx="4" ry="2"/><ellipse cx="124" cy="38" rx="4" ry="2"/><ellipse cx="146" cy="48" rx="4" ry="2"/></g>`,
  2: `<rect width="240" height="150" fill="#f6e7d2"/><ellipse cx="120" cy="82" rx="96" ry="52" fill="#fff"/><g transform="rotate(-8 120 80)"><rect x="52" y="58" width="128" height="44" rx="14" fill="#c9772e"/>
      <g stroke="#9c5a1e" stroke-width="3"><line x1="80" y1="60" x2="76" y2="100"/><line x1="108" y1="60" x2="104" y2="100"/><line x1="136" y1="60" x2="132" y2="100"/><line x1="160" y1="60" x2="156" y2="100"/></g></g>
      <ellipse cx="176" cy="104" rx="26" ry="14" fill="#9ccc65"/>`,
  3: `<rect width="240" height="150" fill="#e9f1f7"/><path d="M40 62h160a80 70 0 0 1-160 0z" fill="#3d6e8f"/><ellipse cx="120" cy="62" rx="80" ry="16" fill="#f3e6c4"/>
      <g stroke="#e0c98f" stroke-width="3" fill="none"><path d="M60 60q20 8 40 0t40 0t40 0"/><path d="M66 66q20 8 40 0t40 0t30 0"/></g><circle cx="148" cy="56" r="7" fill="#f2c94c"/><rect x="88" y="52" width="22" height="6" fill="#6aa84f"/>`,
  4: `<rect width="240" height="150" fill="#efe8dc"/><rect x="24" y="28" width="192" height="100" rx="12" fill="#7b4b2a"/>
      <g fill="#fff"><circle cx="64" cy="58" r="16"/><circle cx="120" cy="58" r="16"/><circle cx="176" cy="58" r="16"/><circle cx="64" cy="100" r="16"/><circle cx="120" cy="100" r="16"/><circle cx="176" cy="100" r="16"/></g>
      <g><circle cx="64" cy="58" r="9" fill="#e06666"/><circle cx="120" cy="58" r="9" fill="#93c47d"/><circle cx="176" cy="58" r="9" fill="#f6b26b"/><circle cx="64" cy="100" r="9" fill="#ffd966"/><circle cx="120" cy="100" r="9" fill="#cc4125"/><circle cx="176" cy="100" r="9" fill="#a2c4c9"/></g>`,
}
const pic = (id, w = 240, h = 150) => `<svg class="ph" viewBox="0 0 240 150" width="${w}" height="${h}" role="img" aria-label="음식 그림">${FOOD[id]}</svg>`
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c])

const STYLE = `<style>
*{box-sizing:border-box} body{margin:0;font:14px/1.45 -apple-system,'Apple SD Gothic Neo','Noto Sans KR',sans-serif;color:#1d1d1f;background:#f2f3f5}
header{height:64px;display:flex;align-items:center;gap:14px;padding:0 20px;background:#fff;border-bottom:1px solid #e3e5e8}
header b{font-size:20px;color:#1e6fd9} header input{flex:1;max-width:520px;height:38px;border:1px solid #cfd4da;border-radius:19px;padding:0 16px;font-size:14px}
.wrap{display:flex;height:calc(100vh - 64px)} .list{width:470px;overflow:auto;padding:10px 12px;background:#fff;border-right:1px solid #e3e5e8}
.list h2{margin:4px 6px 8px;font-size:13px;color:#6b7280;font-weight:600}
a.card{display:flex;gap:12px;padding:10px;margin-bottom:8px;border-radius:12px;border:1px solid #eceef1;color:inherit;text-decoration:none;background:#fff}
a.card:hover{background:#f7f9fc} a.card .ph{flex:none;border-radius:10px;width:136px;height:96px} .meta{min-width:0;display:flex;flex-direction:column;gap:2px}
.meta b{font-size:16px} .meta .k{color:#6b7280;font-size:12.5px} .star{color:#e8590c;font-weight:600} .meta .row{font-size:13px}
.map{flex:1;position:relative;background:#e8efe3} .map svg{position:absolute;inset:0;width:100%;height:100%}
main.place{max-width:880px;margin:18px auto;background:#fff;border-radius:16px;padding:20px 24px;display:grid;grid-template-columns:300px 1fr;gap:22px}
main.place .ph{width:300px;height:188px;border-radius:12px} table{border-collapse:collapse;width:100%} td,th{padding:7px 10px;border-bottom:1px solid #eceef1;text-align:left}
td.p{text-align:right;font-weight:600} .board{grid-column:1 / -1}
.cmp{max-width:980px;margin:18px auto;display:grid;grid-template-columns:1fr 1fr;gap:16px} .prod{background:#fff;border-radius:16px;padding:16px 18px}
.prod svg{width:100%;height:150px;border-radius:12px;background:#f4f6fb} .prod h3{margin:10px 0 6px;font-size:18px} .price{font-size:20px;font-weight:700;color:#d6336c}
.note{grid-column:1 / -1;color:#6b7280;font-size:12.5px;text-align:center}
article.rv{max-width:760px;margin:18px auto;background:#fff;border-radius:16px;padding:20px 26px} article.rv p{font-size:15px}
</style>`
const page = (title, body, q = '', shop = false) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${esc(title)}</title>${STYLE}</head><body>
<header><b${shop ? ' style="color:#d6336c"' : ''}>${shop ? '가나몰' : '가나지도'}</b><input aria-label="검색" value="${esc(q)}" placeholder="${shop ? '상품 검색' : '장소 · 주소 검색'}"><span style="color:#9aa1a9;font-size:12px">${shop ? '시험용 쇼핑몰(지어낸 제품)' : '시험용 지도(지어낸 곳)'}</span></header>${body}</body></html>`

const card = (p) => `<a class="card" href="/place/${p.id}" data-place="${p.id}">${pic(p.id, 136, 96)}<div class="meta"><b>${esc(p.name)}</b><span class="k">${esc(p.kind)}</span>
  <span class="row"><span class="star">별점 ${p.star}</span> · 리뷰 ${p.reviews}</span><span class="row">대표 메뉴 ${esc(p.menu)}</span>
  <span class="row">영업 ${esc(p.hours)} · 가나정밀에서 ${esc(p.walk)}</span></div></a>`
const MAP = `<svg viewBox="0 0 800 736" preserveAspectRatio="xMidYMid slice" aria-label="지도"><rect width="800" height="736" fill="#e8efe3"/>
  <g stroke="#fff" stroke-width="22"><path d="M0 300H800"/><path d="M360 0V736"/><path d="M0 560L800 470"/></g><g stroke="#f6d77a" stroke-width="10"><path d="M0 300H800"/></g>
  <rect x="300" y="240" width="120" height="44" rx="8" fill="#1e6fd9"/><text x="360" y="268" fill="#fff" font-size="16" text-anchor="middle">가나정밀</text>
  ${[[460, 220, 1], [400, 360, 2], [240, 420, 3], [560, 520, 4]].map(([x, y, n]) => `<g><circle cx="${x}" cy="${y}" r="16" fill="#e8590c"/><text x="${x}" y="${y + 5}" fill="#fff" font-size="15" text-anchor="middle">${n}</text></g>`).join('')}</svg>`

const search = (q) => page(`${q || '검색'} - 가나지도`, `<div class="wrap"><section class="list"><h2>「${esc(q)}」 검색 결과 ${PLACES.length}곳</h2>${PLACES.map(card).join('')}</section><div class="map">${MAP}</div></div>`, q)
const place = (p) => page(`${p.name} - 가나지도`, `<main class="place">${pic(p.id, 300, 188)}<div><h1 style="margin:0 0 6px;font-size:24px">${esc(p.name)}</h1>
  <div class="k" style="color:#6b7280">${esc(p.kind)}</div><p><span class="star">별점 ${p.star}</span> · 리뷰 ${p.reviews}</p><p>영업 ${esc(p.hours)}<br>주소 ${esc(p.addr)}<br>가나정밀에서 ${esc(p.walk)}</p>
  <a href="/search?q=${encodeURIComponent('가나정밀 근처 점심')}">← 목록</a></div>
  <section class="board"><h2 style="font-size:16px;margin:0 0 6px">메뉴</h2><table aria-label="메뉴판">${p.board.map(([n, v]) => `<tr><td>${esc(n)}</td><td class="p">${esc(v)}</td></tr>`).join('')}</table></section></main>`, p.name)

export const PRODUCTS = [
  { id: 1, name: '가나 LD-50', price: '89,000원', range: '최대 50m', acc: '±2mm', battery: 'AAA 2개', weight: '120g', star: '4.5' },
  { id: 2, name: '다온 RM-80', price: '129,000원', range: '최대 80m', acc: '±1.5mm', battery: '충전식(USB-C)', weight: '150g', star: '4.7' },
]
const DEVICE = (c) => `<svg viewBox="0 0 300 150" aria-label="제품 그림"><rect x="96" y="18" width="108" height="118" rx="16" fill="${c}"/><rect x="112" y="32" width="76" height="40" rx="6" fill="#d8f3e6"/>
  <text x="150" y="58" font-size="16" text-anchor="middle" fill="#1d1d1f">12.48m</text><circle cx="150" cy="104" r="14" fill="#fff"/><circle cx="214" cy="40" r="5" fill="#e03131"/><path d="M218 40H296" stroke="#e03131" stroke-width="2" stroke-dasharray="4 4"/></svg>`
const compare = () => page('레이저 거리계 비교 - 가나몰', `<div class="cmp">${PRODUCTS.map((p) => `<section class="prod" data-product="${p.id}">${DEVICE(p.id === 1 ? '#ffb84d' : '#4dabf7')}
  <h3>${esc(p.name)}</h3><div class="price">${esc(p.price)}</div><table aria-label="${esc(p.name)} 사양"><tr><th>측정 거리</th><td>${esc(p.range)}</td></tr><tr><th>정확도</th><td>${esc(p.acc)}</td></tr>
  <tr><th>전원</th><td>${esc(p.battery)}</td></tr><tr><th>무게</th><td>${esc(p.weight)}</td></tr><tr><th>별점</th><td>${esc(p.star)}</td></tr></table>
  <p><a href="/review/${p.id}">사용기 보기</a></p></section>`).join('')}<p class="note">시험용 쇼핑몰(지어낸 제품)</p></div>`, '레이저 거리계', true)
const review = (p) => page(`${p.name} 사용기 - 가나몰`, `<article class="rv"><h1 style="font-size:22px">${esc(p.name)} 석 달 사용기</h1><p>현장에서 석 달 썼습니다. 배터리는 ${esc(p.battery)}이고, 한 번 충전으로 약 3,000회 잽니다.
  햇빛 아래 30m 이상은 조준이 어렵습니다. 무게 ${esc(p.weight)}로 주머니에 들어갑니다.</p><p>별점 ${esc(p.star)} — 지어낸 사용기입니다.</p></article>`, p.name, true)

export function startPlaces({ port = 0 } = {}) {
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x')
    const send = (html, code = 200) => { res.writeHead(code, { 'content-type': 'text/html; charset=utf-8' }); res.end(html) }
    if (u.pathname === '/' || u.pathname === '/search') return send(search(u.searchParams.get('q') || '가나정밀 근처 점심'))
    const m = /^\/place\/(\d)$/.exec(u.pathname)
    if (m && PLACES[m[1] - 1]) return send(place(PLACES[m[1] - 1]))
    if (u.pathname === '/compare') return send(compare())
    const r = /^\/review\/(\d)$/.exec(u.pathname)
    if (r && PRODUCTS[r[1] - 1]) return send(review(PRODUCTS[r[1] - 1]))
    send(page('없음', '<p style="padding:20px">없는 페이지</p>'), 404)
  })
  return new Promise((ok) => srv.listen(port, '127.0.0.1', () => {
    const url = `http://127.0.0.1:${srv.address().port}`
    ok({ url, port: srv.address().port, close: () => new Promise((done) => { srv.closeAllConnections?.(); srv.close(done) }) })
  }))
}

// (by hand: node test/fixtures/places.mjs — prints its address and stays up)
if (import.meta.url === `file://${process.argv[1]}`) startPlaces({ port: Number(process.env.PORT) || 0 }).then((s) => console.log(s.url))
