// 문서 창 머리줄의 닫기(×) · 이름은 어떤 폭 · 어떤 배지 조합에서도 보인다 (change office-close-always-visible, 스펙 openspec/specs/office-live-edit
// 「문서 창 머리줄은 어떤 폭에서도 닫기와 이름을 보여 준다」 · openspec/specs/craft-apps 같은 이름의 요구사항).
// 2026-12-08 사용자: 「닫기 버튼이 없다.」 — 태블릿(CSS 폭 약 1000px)에서 채팅 옆에 연 PDF 문서 창의 머리줄에 「PDF · 연결 끊김 · 대화와
// 연결됨 · 새 판으로 고쳐요 · ↓ · 공유 · ↑ · 최대화 · 전체 화면」만 보이고 닫기와 파일 이름이 없었다. 머리줄의 칸이 모두 flex: none 이고 창이
// overflow: hidden 이라 끝의 닫기가 잘리고, 줄어드는 칸은 이름뿐이라 이름이 0폭이 됐다. 고친 뒤: 실제 넘침을 재서(src/useBarFit.js) 덜 중요한
// 것부터 줄인다(src/barFit.js — 장식 → 배지 짧은 글 → 대화 배지 점 → 단추 글자 → 「더 보기(⋯)」 → 저장 배지 점).
//   F-OC-01 사용자 상황 그대로: 태블릿 1000(터치) · 채팅 옆 PDF · 실제 이음오피스 PDF 편집기 · 편집기 연결이 끊김(「연결 끊김」) · 대화와
//           연결됨 · 새 판으로 고쳐요 → 닫기 · 이름이 머리줄 안, 누르면 창이 닫힘
//   F-OC-02 같은 배지 조합(PDF · 연결 끊김 · 새 판으로)을 폭 360 · 390 · 520 · 650 · 768 · 1000 · 1280 · 1600 마다 — 닫기를 눌러 닫히는 것까지 폭마다
//   F-OC-03 워드(가리키기 단추 · 대화와 연결됨) × 저장 상태 6가지(없음 · 저장 안 됨 · 저장하는 중… · 저장했어요/저장하지 못했어요 · 연결 끊김) × 폭
//   F-OC-04 연결 배지: AI가 고치는 중 · 다시 연결하는 중… · 연결 안 됨 · 다시 연결 × 폭
//   F-OC-05 보기 전용 · 자동 저장 × 폭
//   F-OC-06 슬라이드(터치 — 슬라이드 목록 · 리본 단추) × 폭
//   F-OC-07 「더 보기(⋯)」: 접힌 단추가 손가락 크기의 줄로, 고르면 그 일을 하고 닫힘 · Esc(초점은 ⋯ 로) · 바깥 누르기로 닫힘 · ↓ 로 다음 줄,
//           휴대폰 390 에서도 저장 배지는 「저장 안 됨」을 글로 보인다
//   F-OC-08 밤 테마 태블릿 1000 · 휴대폰 390: 머리줄은 밝은 그대로, 닫기 · 이름 보임
//   F-OC-09 ArtCraft(CADCraft) 창의 머리줄: 대화와 연결됨 · 저장 안 됨 × 폭, 닫기로 닫힘
// 폭마다: 닫기 상자가 머리줄 안 · 화면 안, 그 가운데를 누르면 닫기(다른 것에 가리지 않음), 이름 폭 > 0(몇 글자), 머리줄 넘침 없음(scrollWidth ≤
// clientWidth), 보이는 칸이 모두 머리줄 안, 줄인 순서(단추가 아이콘이면 대화 배지는 점 · 저장 배지는 짧은 글, ⋯ 에 무엇이 있으면 단추는 모두
// 아이콘, 저장 배지가 점이면 접을 수 있는 단추는 모두 ⋯ 에).
// 자기 스택(lib/localStack.js — 회사 office-close-…, BFF 8931 · Vite 5431 부터 빈 포트). 편집기는 F-OC-01 만 실제 이음오피스(lib/officeHost.js,
// 5441 부터 — 없으면 건너뜀), 나머지는 시험용 편집기 페이지(이 파일의 STUB — 이음오피스와 같은 postMessage 로 ready · closed · saved ·
// save-failed · agent 를 보냄). 모델 · deepagents 는 부르지 않는다. 사람은 지어낸 이름(윤가람), 회사는 지어낸 가나정밀.
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/office-close-always-visible.spec.js
import { test, expect } from '@playwright/test'
import crypto from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { startStack, freePort, REPO } from '../../lib/localStack.js'
import { startOfficeHost, officeHostDir } from '../../lib/officeHost.js'

test.describe.configure({ mode: 'serial', timeout: 300_000 })
test.use({ channel: 'chromium' })

const RUN = crypto.randomBytes(3).toString('hex')
const TENANT = `office-close-${RUN}`
const SHOTS = path.join(REPO, 'openspec/specs/office-live-edit/e2e/results')
const NOWHERE = 'http://127.0.0.1:9'
const WIDTHS = [360, 390, 520, 650, 768, 1000, 1280, 1600]
const H = 820
const forms = [] // what each header gave way to, width by width (oc-forms.json)

// 지어낸 문서들(가나정밀)
const PDF_NAME = '가나정밀 납품 공문.pdf'
const DOCX_NAME = '가나정밀 품질 점검표.docx'
const PPTX_NAME = '가나정밀 공정 개선 보고.pptx'
const DXF_NAME = '가나정밀 브래킷 도면.dxf'

// a one-page PDF with a line of text (offsets counted, so a viewer takes it)
function PDF(text) {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  const stream = `BT /F1 18 Tf 72 760 Td (${text}) Tj ET`
  objs[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  let out = '%PDF-1.4\n'
  const at = []
  objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const xref = out.length
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}

// The test's IeumOffice page: the editor's own messages to the frame (ready on load; closed · saved · save-failed · agent when the test says —
// window.__send), its 저장 button (on once something is typed; pressed, it does not answer: 「저장하는 중…」 — unless the test set window.__onSave), a page of the document
const STUB = `<!doctype html><html><head><meta charset="utf-8"><title>문서 편집기(시험용)</title></head>
<body style="margin:0;font:14px/1.6 -apple-system,'Apple SD Gothic Neo',sans-serif;background:#e9ebef;color:#1d1d1f">
<div id="root"><div class="ribbon-collapsible ribbon-collapsed"><div class="ribbon-tabs" style="display:flex;gap:14px;align-items:center;padding:7px 12px;background:#2b2f36;color:#e8eaed;font-size:13px">
<button class="qa-btn" aria-label="저장 (⌘S)" disabled style="font:inherit;color:inherit;background:#3b414a;border:0;border-radius:6px;padding:3px 10px">저장</button><span>홈</span><span>삽입</span><span>보기</span></div></div>
<div id="doc" contenteditable="true" style="margin:22px auto;max-width:560px;min-height:420px;padding:34px 40px;background:#fff;box-shadow:0 1px 6px rgba(0,0,0,.16);outline:0">
<h3 style="margin:0 0 14px">가나정밀 납품 공문</h3><p>수신: 구매팀<br>제목: 12월 납품 일정 안내</p><p>12월 둘째 주에 브래킷 1,200개를 납품합니다. 검사 성적서는 납품일에 함께 보내 드립니다.</p><p style="text-align:right">가나정밀 윤가람 드림</p></div>
<div class="status-bar" style="padding:4px 12px;font-size:12px;color:#5f6368"><div class="status-left"><span class="status-item">슬라이드 1/3</span></div></div></div>
<script>
const btn = document.querySelector('.qa-btn')
document.getElementById('doc').addEventListener('input', () => { btn.disabled = false })
// (the test may have it answer a press: window.__onSave — its own word, a moment later, and nothing new to save after it)
btn.addEventListener('click', () => { const a = window.__onSave; if (a) setTimeout(() => { btn.disabled = true; window.__send(a) }, 300) })
window.__send = (m) => parent.postMessage(Object.assign({ source: 'ieum-office' }, m), '*')
window.__send({ type: 'ready', editor: location.pathname.split('/').filter(Boolean).pop() })
</script></body></html>`
// The test's CADCraft page: its bridge (cadcraft:ready → the frame sends the drawing; cadcraft:dirty) and its page API (the live link)
const CAD_STUB = `<!doctype html><html><head><meta charset="utf-8"><title>CADCraft(시험용)</title></head>
<body style="margin:0;background:#1b1f24;color:#c3c8cf;font:13px sans-serif"><canvas width="600" height="400" style="display:block;margin:30px auto;background:#22282f"></canvas>
<script>
window.cadcraft = { request: async () => ({ ok: true }) }
window.__dirty = (d) => parent.postMessage({ type: 'cadcraft:dirty', dirty: d }, location.origin)
parent.postMessage({ type: 'cadcraft:ready' }, location.origin)
</script></body></html>`

// Between Vite and the real editor host: a relay that can drop the editor's connection (what Cloudflare did in production — 「연결 끊김」)
function relay(target) {
  const socks = new Set()
  const t = new URL(target)
  const server = net.createServer((c) => {
    const s = net.connect(Number(t.port), t.hostname)
    const pair = { c, s }
    socks.add(pair)
    const end = () => { c.destroy(); s.destroy(); socks.delete(pair) }
    c.on('data', (d) => s.write(d))
    s.on('data', (d) => c.write(d))
    for (const x of [c, s]) { x.on('error', end); x.on('close', end) }
  })
  return new Promise((resolve) => {
    const port = freePort(5451)
    server.listen(port, '127.0.0.1', () => resolve({
      url: `http://127.0.0.1:${port}`,
      dropAll() { for (const p of [...socks]) { p.c.destroy(); p.s.destroy() } },
      close: () => new Promise((r) => { for (const p of [...socks]) { p.c.destroy(); p.s.destroy() } server.close(r) }),
    }))
  })
}

let S, host, R, ME, mainId
const cards = {}
async function rawPost(token, p, buf, headers) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method: 'POST', body: buf, headers: { Authorization: `Bearer ${token}`, ...headers } })
  const t = await r.text()
  if (!r.ok) throw new Error(`POST ${p} → ${r.status} ${t.slice(0, 200)}`)
  return JSON.parse(t)
}
// a file card the agent left in my main chat → {id, name, url}
async function fileCard(name, bytes, type) {
  const a = await rawPost(ME.token, '/attachments', bytes, { 'Content-Type': type, 'X-File-Name': encodeURIComponent(name) })
  const [m] = await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1, 'agent', 'file', $2) returning id`, [mainId, { name, url: a.url, type }])
  return { id: m.id, name, url: a.url }
}

test.beforeAll(async () => {
  fs.mkdirSync(SHOTS, { recursive: true })
  if (officeHostDir()) {
    host = await startOfficeHost({ from: Number(process.env.RT_OFFICE_FROM) || 5441 }).catch((e) => { console.warn(`[office-close] 이음오피스 호스트 없이: ${e.message}`); return null })
    if (host) R = await relay(host.url)
  }
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM) || 8931, webFrom: Number(process.env.RT_WEB_FROM) || 5431, ...(R ? { officeTarget: R.url } : {}),
    env: { ...(host ? { PRO_OFFICE_HOST_URL: host.url } : {}), PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_MEMENTO_URL: NOWHERE,
      PRO_MCP_HUB_URL: NOWHERE, PRO_JUDGE_URL: '', PRO_ONTOLOGY_BOLT_URL: '' } })
  ME = await S.person(`pro-rt-oc-${RUN}@uengine.org`, '윤가람')
  await S.join(ME)
  const [main] = await S.api(ME.token, '/threads')
  mainId = main.id
  const DOCX = fs.readFileSync(path.join(REPO, 'e2e/fixtures/Moonlight Coffee Store 2 proposal.docx'))
  cards.pdf = await fileCard(PDF_NAME, PDF('Delivery notice - test'), 'application/pdf')
  cards.docx = await fileCard(DOCX_NAME, DOCX, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
  cards.pptx = await fileCard(PPTX_NAME, Buffer.from('PK test deck'), 'application/vnd.openxmlformats-officedocument.presentationml.presentation')
  cards.dxf = await fileCard(DXF_NAME, Buffer.from(['0', 'SECTION', '2', 'ENTITIES', '0', 'LINE', '8', '0', '10', '0', '20', '0', '11', '100', '21', '50', '0', 'ENDSEC', '0', 'EOF'].join('\n')), 'application/dxf')
})
test.afterAll(async () => {
  fs.writeFileSync(path.join(SHOTS, 'oc-forms.json'), `${JSON.stringify(forms, null, 1)}\n`)
  if (S) {
    // everything this file made: my chat's cards and files, my account (a test account of this run's own company)
    const { admin } = await import(path.join(REPO, 'server/lib/supa.js'))
    for (const dir of [`pgpt-pro/${ME?.id}/att`, `pgpt-pro/${ME?.id}/copies`]) {
      const l = await admin.storage.from('files').list(dir, { limit: 1000 }).catch(() => ({ data: [] }))
      if (l.data?.length) await admin.storage.from('files').remove(l.data.map((o) => `${dir}/${o.name}`)).catch(() => {})
    }
    if (ME) {
      await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [ME.id]).catch(() => {})
      await S.q('delete from pro_threads where user_id=$1', [ME.id]).catch(() => {})
      await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
      await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
      await S.q('delete from auth.users where email=$1', [ME.email]).catch(() => {})
    }
    await S.stop()
  }
  await R?.close()
  await host?.stop()
})

const DESK = { viewport: { width: 1280, height: H }, locale: 'ko-KR' }
const TABLET = { viewport: { width: 1000, height: H }, locale: 'ko-KR', hasTouch: true }
async function page(browser, opts = DESK, { theme = 'light', stub = true } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    try { localStorage.removeItem('pgl-messenger-dock') } catch { /* none */ }
  }, [JSON.stringify(ME.session), theme])
  if (stub) await ctx.route(/\/office\/[a-z]+\/\?/, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: STUB }))
  await ctx.route(/\/craft\/cadcraft\//, (r) => r.fulfill({ contentType: 'text/html; charset=utf-8', body: CAD_STUB }))
  // (this stack serves no ArtCraft app — the Docker lite profile has none: /api/config says CADCraft is here, its page is CAD_STUB)
  await ctx.route(/\/api\/config(\?|$)/, async (r) => {
    const res = await r.fetch()
    const j = await res.json().catch(() => ({}))
    r.fulfill({ response: res, json: { ...j, craft: { ...(j.craft || {}), cadcraft: { web: true, cli: false } } } })
  })
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  p.on('dialog', (d) => d.dismiss().catch(() => {}))
  return p
}
const card = (p, name) => p.locator(`[data-test="file-card"][data-file="${name}"] button.file`).last()
const oef = (p) => p.locator('.oef')
const frameOf = (p) => p.frames().find((f) => /\/office\/[a-z]+\//.test(f.url()))
const send = (p, m) => frameOf(p).evaluate((x) => window.__send(x), m)
async function openCard(p, name, sel = '.oef') {
  if (!/\/chat/.test(p.url())) await p.goto('/chat')
  await card(p, name).scrollIntoViewIfNeeded()
  await card(p, name).click()
  await expect(p.locator(`${sel} .bar`)).toBeVisible({ timeout: 30_000 })
  if (sel === '.oef') await expect(p.locator('[data-testid="oef-opening"]')).toHaveCount(0, { timeout: 60_000 })
}
// every transition and animation of the page has run (the panel growing, the chat sliding), then two frames
const settle = async (p) => {
  await p.evaluate(() => Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))))
  await p.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))))
}
async function resize(p, w) {
  await p.setViewportSize({ width: w, height: H })
  await settle(p)
}
// the header as drawn: its box, 닫기's box and whether its middle is 닫기 itself, the name, what each item gave way to
const barState = (p, sel) => p.evaluate((sel) => {
  const bar = document.querySelector(`${sel} .bar`)
  if (!bar) return null
  const box = (el) => { const b = el.getBoundingClientRect(); return { l: b.left, r: b.right, t: b.top, b: b.bottom, w: b.width, h: b.height } }
  const close = bar.querySelector('[data-fit-close]')
  const name = bar.querySelector('[data-fit="name"]')
  const c = box(close)
  const hit = document.elementFromPoint(c.l + c.w / 2, c.t + c.h / 2)
  const forms = {}
  for (const el of bar.querySelectorAll('[data-fit]')) {
    const id = el.getAttribute('data-fit')
    if (id !== 'name') forms[id] = ([...el.classList].find((k) => k.startsWith('fit-')) || 'fit-full').slice(4)
  }
  const shown = [...bar.children].filter((el) => getComputedStyle(el).display !== 'none')
    .map((el) => ({ what: el.getAttribute('data-fit') || (el.hasAttribute('data-fit-close') ? 'close' : el.hasAttribute('data-fit-more') ? 'more' : String(el.className?.baseVal ?? el.className).split(' ')[0]), ...box(el) }))
  const save = bar.querySelector('[data-testid$="-save"]')
  return { bar: box(bar), close: c, closeHit: !!hit && close.contains(hit), name: { w: box(name).w, natural: name.scrollWidth, text: name.textContent.trim() },
    scroll: bar.scrollWidth, client: bar.clientWidth, vw: innerWidth, forms, more: !!bar.querySelector('[data-fit-more]'), shown, state: save?.getAttribute('data-state') || '',
    measured: bar.__barFit ? { width: bar.__barFit.width, gap: bar.__barFit.gap, fixed: bar.__barFit.fixed, more: bar.__barFit.more, items: bar.__barFit.items, step: bar.__barFit.plan.step } : null }
}, sel)
const BADGES = ['live', 'link', 'save', 'auto', 'warn']
const CHAT = ['live', 'link'] // the link to the chat
const SAVES = ['save', 'auto', 'warn'] // how the person's work is saved
const BUTTONS = ['download', 'share', 'mention', 'thumbs', 'ribbon', 'maximize', 'fullscreen']
const FOLDS = ['mention', 'thumbs', 'ribbon', 'maximize', 'fullscreen']
// the order things gave way (src/barFit.js BAR_STEPS): decorations → the badges short → the chat link's dot → the buttons' words → ⋯ →
// the save's dot last. So: a button as its icon → the chat link is a dot and the save says it short; anything in ⋯ → no button keeps its
// words; the save as its dot → everything that folds is in ⋯; a badge made shorter → the decorations are gone
function orderBroken(f) {
  const has = (ids, form) => ids.filter((id) => f[id] === form)
  const chatNotDot = CHAT.filter((id) => id in f && f[id] !== 'dot')
  const saveFull = ['save', 'warn'].filter((id) => id in f && f[id] === 'full')
  const buttonsFull = has(BUTTONS, 'full')
  if (has(BUTTONS, 'menu').length && buttonsFull.length) return `⋯ 에 접혔는데 단추 ${buttonsFull} 가 글자 그대로`
  if ((has(BUTTONS, 'icon').length || has(BUTTONS, 'menu').length) && (chatNotDot.length || saveFull.length)) return `단추 글자를 뗐는데 배지 ${[...chatNotDot, ...saveFull]} 가 그대로`
  if (has(SAVES, 'dot').length && FOLDS.some((id) => id in f && f[id] !== 'menu')) return `저장 배지가 점인데 ⋯ 에 접지 않은 단추 ${FOLDS.filter((id) => id in f && f[id] !== 'menu')}`
  if (BADGES.some((id) => id in f && f[id] !== 'full') && ['logo', 'app'].some((id) => id in f && f[id] !== 'hide')) return '배지를 줄였는데 장식이 그대로'
  return ''
}
function expectFits(s, label) {
  expect(s, `${label}: 머리줄`).toBeTruthy()
  expect(s.close.l, `${label}: 닫기 왼쪽이 머리줄 안`).toBeGreaterThanOrEqual(s.bar.l - 0.5)
  expect(s.close.r, `${label}: 닫기 오른쪽이 머리줄 안`).toBeLessThanOrEqual(s.bar.r + 0.5)
  expect(s.close.r, `${label}: 닫기가 화면 안`).toBeLessThanOrEqual(s.vw + 0.5)
  expect(s.close.w, `${label}: 닫기 크기`).toBeGreaterThanOrEqual(28)
  expect(s.closeHit, `${label}: 닫기 가운데를 누르면 닫기(가리는 것 없음)`).toBe(true)
  expect(s.name.w, `${label}: 이름 폭`).toBeGreaterThan(0)
  expect(s.name.w, `${label}: 이름이 몇 글자는 보임 (${s.name.text})`).toBeGreaterThanOrEqual(Math.min(s.name.natural, 60) - 1)
  expect(s.scroll, `${label}: 머리줄 넘침 없음`).toBeLessThanOrEqual(s.client + 1)
  for (const v of s.shown) expect(v.r, `${label}: ${v.what} 가 머리줄 안`).toBeLessThanOrEqual(s.bar.r + 0.5)
  expect(orderBroken(s.forms), `${label}: 줄인 순서 ${JSON.stringify(s.forms)}`).toBe('')
}
// every width: the header fits; `again` brings back a state that does not last (AI가 고치는 중: 4 s)
async function sweep(p, label, { sel = '.oef', widths = WIDTHS, again = null } = {}) {
  const seen = []
  for (const w of widths) {
    await resize(p, w)
    if (again) { await again(); await settle(p) }
    const s = await barState(p, sel)
    forms.push({ test: label, width: w, sheet: Math.round(s?.bar.w || 0), state: s?.state, more: s?.more, forms: s?.forms, measured: s?.measured })
    expectFits(s, `${label} @${w}`)
    seen.push(s)
  }
  return seen
}
async function pressClose(p, sel = '.oef') {
  await p.locator(`${sel} [data-fit-close]`).click()
  // (edits not saved: the frame asks first — 저장하지 않고 닫기)
  const ask = p.locator('[data-testid="oef-ask-discard"]')
  if (await ask.isVisible().catch(() => false)) await ask.click()
  await expect(p.locator(sel)).toHaveCount(0, { timeout: 10_000 })
}
const shot = async (p, name) => { await settle(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const liveBadge = (p) => p.locator('.oef [data-testid="oef-live"]')

test('F-OC-01 사용자 상황 그대로: 태블릿 1000 · 채팅 옆 PDF(실제 편집기) · 연결 끊김 · 새 판으로 고쳐요 → 닫기 · 이름이 보이고 닫힌다', async ({ browser }) => {
  test.skip(!host, '이음오피스 호스트가 없음 (빌드된 office-host — lib/officeHost.js)')
  const p = await page(browser, TABLET, { stub: false })
  expect(await p.evaluate(() => matchMedia('(pointer: coarse)').matches)).toBe(true)
  await openCard(p, PDF_NAME)
  await expect(oef(p).locator('iframe.frm')).toHaveAttribute('src', /\/office\/pdf\/\?/)
  await expect(liveBadge(p)).toHaveAttribute('data-inplace', '0', { timeout: 30_000 })
  await p.waitForTimeout(2000)
  // the editor's connection to its host drops (production: Cloudflare) — the page says 'closed'
  R.dropAll()
  await expect(p.locator('[data-testid="oef-save"]')).toHaveAttribute('data-state', 'gone', { timeout: 20_000 })
  await settle(p)
  const s = await barState(p, '.oef')
  forms.push({ test: 'F-OC-01', width: 1000, sheet: Math.round(s.bar.w), state: s.state, more: s.more, forms: s.forms, measured: s.measured })
  expectFits(s, 'F-OC-01 태블릿 1000')
  await expect(p.locator('.oef [data-testid="oef-name"]')).toHaveText(PDF_NAME)
  await expect(p.locator('.oef [data-fit-close]')).toBeInViewport({ ratio: 1 })
  // the state the person acts on is still in words: 「연결 끊김」 (the chat link is its dot, the ribbon its icon)
  await expect(p.locator('.oef [data-testid="oef-save"] .t-short')).toBeVisible()
  await expect(p.locator('.oef [data-testid="oef-save"] .t-short')).toHaveText('연결 끊김')
  // the chat badge drawn as its dot (or short words) keeps its words in the page — what other tests and readers of the text see
  expect(['dot', 'short']).toContain(s.forms.live)
  await expect(liveBadge(p)).toHaveText('대화와 연결됨 · 새 판으로 고쳐요')
  await shot(p, 'oc01-tablet-1000-pdf-gone-later')
  await pressClose(p)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-OC-02 PDF · 연결 끊김 · 새 판으로 고쳐요: 폭 360~1600 마다 닫기 · 이름이 보이고, 눌러서 닫힌다', async ({ browser }) => {
  const p = await page(browser)
  for (const w of WIDTHS) {
    await resize(p, Math.max(w, 1000))
    await openCard(p, PDF_NAME)
    await expect(liveBadge(p)).toHaveAttribute('data-inplace', '0', { timeout: 30_000 })
    await send(p, { type: 'closed' })
    await expect(p.locator('[data-testid="oef-save"]')).toHaveAttribute('data-state', 'gone')
    await sweep(p, 'F-OC-02', { widths: [w] })
    if (w === 1280) await shot(p, 'oc02-pc-1280-pdf-gone-later')
    if (w === 1000) await shot(p, 'oc02-tablet-1000-pdf-gone-later')
    if (w === 390) await shot(p, 'oc02-phone-390-pdf-gone-later')
    await pressClose(p)
  }
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-OC-03 워드(가리키기 · 대화와 연결됨) × 저장 상태 6가지 × 폭: 닫기 · 이름이 보인다', async ({ browser }) => {
  const p = await page(browser)
  const states = [
    ['없음', async () => {}],
    ['저장 안 됨', async () => { await frameOf(p).locator('#doc').click(); await p.keyboard.type(' 고침'); await expect(p.locator('[data-testid="oef-save"]')).toHaveAttribute('data-state', 'edited') }],
    ['저장하는 중', async () => {
      await frameOf(p).locator('#doc').click(); await p.keyboard.type(' 고침')
      await frameOf(p).locator('.qa-btn').click()
      await expect(p.locator('[data-testid="oef-save"]')).toHaveAttribute('data-state', 'saving')
    }],
    ['저장했어요', async () => {
      await send(p, { type: 'saved', url: cards.docx.url, name: DOCX_NAME })
      await expect(p.locator('[data-testid="oef-save"]')).toHaveAttribute('data-state', /saved|failed/, { timeout: 30_000 })
    }],
    ['저장하지 못했어요', async () => { await send(p, { type: 'save-failed', error: '시험: 저장소가 거절함' }); await expect(p.locator('[data-testid="oef-save"]')).toHaveAttribute('data-state', 'failed') }],
    ['연결 끊김', async () => { await send(p, { type: 'closed' }); await expect(p.locator('[data-testid="oef-save"]')).toHaveAttribute('data-state', 'gone') }],
  ]
  for (const [what, make] of states) {
    await resize(p, 1280)
    await openCard(p, DOCX_NAME)
    await expect(liveBadge(p)).toHaveAttribute('data-inplace', '1', { timeout: 30_000 })
    await expect(p.locator('.oef [data-testid="oef-mention"]')).toBeVisible()
    await make()
    await sweep(p, `F-OC-03 ${what}`)
    if (what === '저장하는 중') await shot(p, 'oc03-pc-1600-docx-saving')
    await resize(p, 390)
    await pressClose(p)
  }
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-OC-04 연결 배지(AI가 고치는 중 · 다시 연결하는 중… · 연결 안 됨) × 폭: 닫기 · 이름이 보인다', async ({ browser }) => {
  const p = await page(browser)
  // AI가 고치는 중 (lasts 4 s after each of the editor's agent messages: sent again at every width)
  await resize(p, 1280)
  await openCard(p, PDF_NAME)
  await expect(liveBadge(p)).toBeVisible({ timeout: 30_000 })
  const busy = async () => { await send(p, { type: 'agent', action: 'write', text: '표를 채우는 중' }); await expect(liveBadge(p)).toHaveClass(/\bbusy\b/) }
  await sweep(p, 'F-OC-04 AI가 고치는 중', { again: busy })
  await resize(p, 1280)
  await pressClose(p)
  // 다시 연결하는 중… : the live link joined, then dropped — joining again does not get through
  let hold = false
  const socks = []
  await p.routeWebSocket(/\/api\/craft\/live/, (ws) => { if (!hold) socks.push(ws.connectToServer() && ws) })
  await openCard(p, DOCX_NAME)
  await expect(liveBadge(p)).toBeVisible({ timeout: 30_000 })
  hold = true
  for (const ws of socks) await ws.close().catch(() => {})
  await expect(p.locator('.oef [data-testid="oef-relinking"]')).toBeVisible({ timeout: 20_000 })
  await sweep(p, 'F-OC-04 다시 연결하는 중')
  await resize(p, 1280)
  await pressClose(p)
  await p.unrouteAll({ behavior: 'ignoreErrors' })
  // 연결 안 됨 · 다시 연결: the link's ticket is refused three times
  await p.route('**/api/craft/live/ticket', (r) => r.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"시험: 거절"}' }))
  await openCard(p, DOCX_NAME)
  await expect(p.locator('.oef [data-testid="oef-linkfail"]')).toBeVisible({ timeout: 40_000 })
  await send(p, { type: 'save-failed', error: '시험' })
  await sweep(p, 'F-OC-04 연결 안 됨 + 저장하지 못했어요')
  await resize(p, 1280)
  await pressClose(p)
  expect(p.errors).toEqual([])
  await p.context().close()
})

// the app's store (pinia): a document opened as a folder preview (read-only) or a shared folder's file this person edits (자동 저장)
const openAs = (p, doc) => p.evaluate((d) => { document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app').officeDoc = d }, doc)
test('F-OC-05 보기 전용 · 자동 저장 × 폭: 닫기 · 이름이 보인다', async ({ browser }) => {
  const p = await page(browser)
  await resize(p, 1280)
  await p.goto('/chat')
  await openAs(p, { url: cards.pdf.url, name: PDF_NAME, readOnly: true })
  await expect(p.locator('.oef .badge.ro')).toHaveText('보기 전용', { timeout: 30_000 })
  await sweep(p, 'F-OC-05 보기 전용')
  await pressClose(p)
  await resize(p, 1280)
  await openAs(p, { url: cards.docx.url, name: DOCX_NAME, folder: { editable: true, slug: 'ganajeongmil-quality', name: '가나정밀 품질' } })
  await expect(p.locator('.oef .badge.auto')).toBeVisible({ timeout: 30_000 })
  // (its saves — the one after a pause, the one before closing — are answered: the same bytes, nothing to post)
  await frameOf(p).evaluate(() => { window.__onSave = { type: 'saved', unchanged: true } })
  await frameOf(p).locator('#doc').click()
  await p.keyboard.type(' 고침')
  await expect(p.locator('.oef .badge.auto')).toContainText(/고치는 중|저장하는 중/)
  await sweep(p, 'F-OC-05 자동 저장')
  await pressClose(p)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-OC-06 슬라이드(터치 — 슬라이드 목록 · 리본) × 폭: 닫기 · 이름이 보인다', async ({ browser }) => {
  const p = await page(browser, TABLET)
  await openCard(p, PPTX_NAME)
  await expect(p.locator('.oef [data-testid="oef-thumbs"]')).toHaveCount(1, { timeout: 30_000 })
  await expect(liveBadge(p)).toBeVisible({ timeout: 30_000 })
  await frameOf(p).locator('#doc').click()
  await p.keyboard.type(' 고침')
  await sweep(p, 'F-OC-06 슬라이드')
  await resize(p, 1000)
  await pressClose(p)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-OC-07 「더 보기(⋯)」: 접힌 단추가 손가락 크기의 줄로 — 고르면 그 일, Esc · 바깥 누르기로 닫힘', async ({ browser }) => {
  const p = await page(browser, { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' })
  await p.goto('/chat')
  await p.locator('header.top .seg button', { hasText: '채팅' }).click().catch(() => {})
  await openCard(p, DOCX_NAME)
  await expect(liveBadge(p)).toBeVisible({ timeout: 30_000 })
  await frameOf(p).locator('#doc').click()
  await p.keyboard.type(' 고침')
  await settle(p)
  const more = p.locator('.oef [data-testid="oef-more"]')
  await expect(more).toBeVisible()
  expectFits(await barState(p, '.oef'), 'F-OC-07 390')
  // (the save says it in words still — 「저장 안 됨」 — while the buttons are folded: it is what the person acts on)
  await expect(p.locator('.oef [data-testid="oef-save"] .t-short')).toBeVisible()
  await expect(p.locator('.oef [data-testid="oef-save"] .t-short')).toHaveText('저장 안 됨')
  const menu = p.locator('[data-testid="oef-more-menu"]')
  // a press opens it: the folded buttons as rows, 44px or taller
  await more.tap()
  await expect(menu).toBeVisible()
  const rows = menu.locator('[role="menuitem"]')
  const n = await rows.count()
  expect(n).toBeGreaterThan(0)
  for (let i = 0; i < n; i++) expect((await rows.nth(i).boundingBox()).height, `줄 ${i} 높이`).toBeGreaterThanOrEqual(44)
  const box = await menu.boundingBox()
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(390.5)
  await shot(p, 'oc07-phone-390-more-menu')
  // ↓ goes to the next row
  await expect(rows.first()).toBeFocused()
  if (n > 1) { await p.keyboard.press('ArrowDown'); await expect(rows.nth(1)).toBeFocused() }
  // Esc closes it, focus back on ⋯
  await p.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(more).toBeFocused()
  await expect(oef(p)).toHaveCount(1)
  // a press on the document closes it (and does nothing else)
  await more.tap()
  await expect(menu).toBeVisible()
  await p.mouse.click(195, 600)
  await expect(menu).toHaveCount(0)
  // a row does what its button does: 리본 펴기 (the header's ribbon button follows)
  await more.tap()
  const ribbonRow = p.locator('[data-testid="oef-more-menu-ribbon"]')
  if (await ribbonRow.count()) {
    await expect(ribbonRow).toHaveText(/리본 펴기/)
    await ribbonRow.tap()
    await expect(menu).toHaveCount(0)
    await expect(p.locator('.oef [data-testid="oef-ribbon"]')).toHaveAttribute('title', /리본 접기/)
  } else {
    // (가리키기 is folded first when the ribbon still fits)
    const row = rows.first()
    await row.tap()
    await expect(menu).toHaveCount(0)
  }
  await pressClose(p)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-OC-08 밤 테마 · 태블릿 1000 · 휴대폰 390: 머리줄은 밝은 그대로, 닫기 · 이름이 보인다', async ({ browser }) => {
  const p = await page(browser, TABLET, { theme: 'dark' })
  await openCard(p, PDF_NAME)
  await expect(liveBadge(p)).toBeVisible({ timeout: 30_000 })
  await send(p, { type: 'closed' })
  await expect(p.locator('[data-testid="oef-save"]')).toHaveAttribute('data-state', 'gone')
  expect(await p.evaluate(() => document.documentElement.dataset.theme)).toBe('dark')
  await sweep(p, 'F-OC-08 밤', { widths: [1000] })
  expect(await p.evaluate(() => getComputedStyle(document.querySelector('.oef .bar')).backgroundColor)).toBe('rgb(255, 255, 255)')
  await shot(p, 'oc08-dark-tablet-1000-pdf')
  await sweep(p, 'F-OC-08 밤', { widths: [390] })
  await shot(p, 'oc08-dark-phone-390-pdf')
  await pressClose(p)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-OC-09 ArtCraft(CADCraft) 머리줄: 대화와 연결됨 · 저장 안 됨 × 폭, 닫기로 닫힌다', async ({ browser }) => {
  const p = await page(browser)
  await openCard(p, DXF_NAME, '.cef')
  await expect(p.locator('.cef .badge.live')).toBeVisible({ timeout: 30_000 })
  const cad = p.frames().find((f) => f.url().includes('/craft/cadcraft/'))
  await cad.evaluate(() => window.__dirty(true))
  await expect(p.locator('.cef .badge.warn')).toContainText('저장 안 됨')
  await sweep(p, 'F-OC-09 CADCraft', { sel: '.cef' })
  // short words come from data-short: the badges' text in the page stays the long words
  await expect(p.locator('.cef .badge.live')).toHaveText('대화와 연결됨')
  await expect(p.locator('.cef .badge.warn')).toHaveText(/^저장 안 됨 · /)
  await resize(p, 768)
  await shot(p, 'oc09-craft-768-live-unsaved')
  await pressClose(p, '.cef')
  expect(p.errors).toEqual([])
  await p.context().close()
})
