// 열어 둔 PDF 에 반영 · 에이전트가 이음오피스로 직접 열기 (2026-12-07 휴대폰 녹화 두 편 — 「이음 오피스로 열어서 해」에 「… 「이음 오피스로
// 열기」를 선택해 여시면 됩니다」, PDF 를 열어 둔 채 단가표 그림을 붙이고 「여기에 반영해」에 브라우저). 사용자: 「서버 사이드에서 그냥 알아서 PDF
// 수정이 벌어지거나 그게 여의치 않다면 그 이음 오피스를 순간 열어서 알아서 편집을 해줘도 되지」. 스펙 openspec/specs/office-live-edit,
// 변경 openspec/changes/open-doc-apply-in-office.
//   F-OAP-01 390px 휴대폰: 방에 PDF 카드, 아무것도 열지 않은 채 「이음 오피스로 열어서 단가를 고쳐 줘」 → 턴 처음부터 이음오피스 도구(office_open ·
//            office_live_*) → 에이전트가 office_open → 보낸 화면의 편집기에 그 PDF 가 열림(사람에게 열라고 하지 않음) → 결과의 address 로 받아
//            작업실에서 고친 같은 이름의 새 판 → 띠 「AI가 이 문서의 새 판을 만들었어요」
//   F-OAP-02 PC: PDF 를 열어 둔 채 단가표 그림을 붙이고 「여기에 반영해 줘」 → 에이전트 안내는 열린 PDF 를 서버에서 고치는 길(office_open ·
//            PyMuPDF · 같은 이름) · 브라우저 금지, 첨부는 경로로 → office_open 은 이미 열린 문서를 다시 열지 않음 → 새 판 · 띠, 브라우저 작업 카드 없음
//   F-OAP-03 390px 휴대폰(12-08, 데모 녹화에서 찾은 결함 — 「이대로 반영해 줘」를 거듭): 첫 반영의 새 판으로 바꾼 뒤 입력 단추(다이얼)로 다시 반영 →
//            에이전트가 이름으로 office_open 을 불러도(사람의 PDF 와 첫 새 판이 같은 이름) 거절 없이 사람이 열어 둔 첫 새 판을 받고(그 판의 card id ·
//            「새 판 1」), 그 판을 고친 둘째 새 판 → 띠와 답 말풍선이 겹치지 않음(밝게 · 밤 한 장씩) → 「이 판으로 바꾸기」로 둘째 새 판이 편집기에
// 실제 이음오피스 편집기(office-host 를 이 시험이 따로 띄움 — RT_OFFICE_HOST_DIR, lib/officeHost.js), 자기 스택(lib/localStack.js: 테넌트
// open-doc-apply, 8975~ · 5375~), 가짜 deepagents 겸 가짜 맥락 라우터(이 파일 — 실제 Lite 의 /mcp/ieumoffice-live-editor 를 사용자 토큰과
// X-Conversation-Id 로 부름). 모델 없음. 사람 이름은 지어낸 것이다(윤다온).
//   RT_OFFICE_HOST_DIR=/path/to/process-gpt-office-host  cd e2e && npx playwright test --project=feature tests/feature/open-doc-apply-in-office.spec.js
//   RT_OAP_PORTS=<BFF>,<Vite>,<office host>,<fakes> — where this run's servers start (default 8975,5375,5415,8980)
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, freePort, REPO, SERVER } from '../../lib/localStack.js'
import { startOfficeHost, officeHostDir } from '../../lib/officeHost.js'
import { PNG } from '../../lib/seed.js'

test.use({ channel: 'chromium' })
test.describe.configure({ mode: 'serial' })
const TENANT = 'open-doc-apply'
const SHOTS = path.join(REPO, 'openspec/specs/office-live-edit/e2e/results')
const [API_FROM, WEB_FROM, HOST_FROM, FAKE_FROM] = (process.env.RT_OAP_PORTS || '8975,5375,5415,8980').split(',').map(Number)
const DESK = { viewport: { width: 1280, height: 800 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NAME = '공문.pdf'
let S, host, fake, DO

// a one-page PDF (ASCII words, Helvetica) with its cross-reference table — what the PDF editor renders
function PDF(line) {
  const objs = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    null,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
  ]
  const stream = `BT /F1 14 Tf 72 760 Td (${line}) Tj ET`
  objs[3] = `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`
  let out = '%PDF-1.4\n'
  const at = []
  objs.forEach((o, i) => { at.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const xref = out.length
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${at.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}
const BEFORE = PDF('Rate: 1,000 per case')
const AFTER = PDF('Rate: 1,200 per case')
const AFTER2 = PDF('Rate: 1,300 per case')

// ---- the fake deepagents and context router ----
const { PGPT_ROOT } = await import(path.join(SERVER, 'lib/paths.js'))
const workspace = () => path.join(PGPT_ROOT, 'services/deepagents/workspace', TENANT)
const agent = { bodies: [], calls: [], lists: [], reads: [], mode: 'open', out: null }
const textOf = (r) => (r?.content || []).filter((c) => c.type === 'text').map((c) => c.text).join('\n')
async function relay(jwt, conv, method, params) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/mcp/ieumoffice-live-editor`, {
    method: 'POST', headers: { Authorization: `Bearer ${jwt}`, 'X-Conversation-Id': conv, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  })
  const t = await r.text()
  let b
  try { b = JSON.parse(t) } catch { b = JSON.parse(/^data: (.*)$/m.exec(t)[1]) }
  return b
}
async function call(jwt, conv, name, args = {}) {
  const b = await relay(jwt, conv, 'tools/call', { name, arguments: args })
  const result = b.result || { isError: true, content: [{ type: 'text', text: JSON.stringify(b.error) }] }
  agent.calls.push({ name, args, result })
  return result
}
const sse = (res, obj, ev) => res.write(`${ev ? `event: ${ev}\n` : ''}data: ${JSON.stringify(obj)}\n\n`)
// a file in the agent's workroom, told as deepagents tells one (file_artifact)
function workroomFile(res, conv, name, body) {
  const at = path.join(workspace(), '.bpmn', conv, name)
  fs.mkdirSync(path.dirname(at), { recursive: true })
  fs.writeFileSync(at, body)
  sse(res, { type: 'file_artifact', name, path: `/workspace/.bpmn/${conv}/${name}`, ext: name.split('.').pop() })
}
// the agent as its hints and office_open's answer say: open the room's PDF itself, read it from the address, keep the change as a new version
async function agentTurn(body, res) {
  const conv = body.conversation_id || `conv-${Date.now()}`
  sse(res, { conversation_id: conv }, 'metadata')
  const jwt = body.user_jwt
  const keep = setInterval(() => res.write(': waiting\n\n'), 2000)
  const say = (t) => sse(res, { type: 'token', content: t })
  try {
    agent.lists.push((await relay(jwt, conv, 'tools/list', {})).result?.tools?.map((t) => t.name) || [])
    const opened = await call(jwt, conv, 'office_open', { file: NAME })
    if (opened.isError) { say(`열지 못했어요: ${textOf(opened)}`); return }
    const out = JSON.parse(textOf(opened))
    // the file, read where the card's address says (the conversation's own file — never a browser)
    const bytes = Buffer.from(await (await fetch(out.address)).arrayBuffer())
    agent.read = bytes.subarray(0, 8).toString('latin1')
    agent.reads.push(bytes.toString('latin1'))
    // (a test may hold the agent here — the editor the agent opened, photographed before its new version comes)
    if (agent.gate) await agent.gate
    // (what this turn writes: the test's version — a second apply writes another)
    const { bytes: made = AFTER, rate = '1,200' } = agent.out || {}
    workroomFile(res, conv, NAME, made)
    say(`'${NAME}' 의 단가를 ${rate} 으로 고친 새 판을 만들었어요. 열린 편집기에서 「이 판으로 바꾸기」로 볼 수 있어요.`)
  } catch (e) {
    say(`(가짜 에이전트 오류: ${e.message})`)
  } finally { clearInterval(keep); res.end() }
}
function startFake(port) {
  const srv = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', async () => {
      if (!req.url.endsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.endsWith('/chat/stop') ? '{"stopped":false}' : '{}') }
      let body = {}
      try { body = JSON.parse(raw) } catch { /* not json */ }
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      if (body.metadata?.auto_route) {
        const conv = body.conversation_id || 'conv-oap'
        sse(res, { conversation_id: conv, routing: { action: 'continue', conversation_id: conv, context: { title: '공문 단가' } } }, 'metadata')
        agent.bodies.push(body)
        return agentTurn({ ...body, conversation_id: conv }, res)
      }
      agent.bodies.push(body)
      return agentTurn(body, res)
    })
  })
  return new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => ok(srv)))
}

// ---- the page ----
async function page(browser, who, opts = DESK, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const shot = async (p, name) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const composer = (p) => p.locator('[data-test="chat-composer"]').last()
const badge = (p) => p.locator('.oef [data-testid=oef-live]')
const cards = (p, name) => p.locator('.row.r-agent button.file', { hasText: name })
const band = (p) => p.locator('[data-test=doc-new-version]')

// the person's main chat: the PDF posted earlier (a card of theirs), an answer about it
async function seed(who) {
  const main = (await S.api(who.token, '/threads'))[0]
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/attachments`, { method: 'POST', headers: { Authorization: `Bearer ${who.token}`, 'Content-Type': 'application/pdf', 'X-File-Name': encodeURIComponent(NAME) }, body: BEFORE })
  expect(r.status).toBe(200)
  const up = await r.json()
  let t = Date.now() - 10_000
  const add = (role, kind, content) => S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,$2,$3,$4, to_timestamp($5/1000.0)) returning id`, [main.id, role, kind, content, t += 1000])
  await add('user', 'text', { text: '이 공문 받아 둬' })
  const [file] = await add('user', 'file', { name: NAME, url: up.url, size: BEFORE.length, type: 'application/pdf' })
  await add('agent', 'text', { text: '공문을 받았어요.', context: { title: '공문 단가', action: 'new', conversationId: 'conv-oap' } })
  return { main, url: up.url, card: file.id }
}
const tasksOf = (threadId) => S.q(`select id from pro_messages where thread_id=$1 and kind='task'`, [threadId])

test.beforeAll(async () => {
  test.setTimeout(240_000)
  test.skip(!officeHostDir(), '빌드된 office-host 가 없음 (RT_OFFICE_HOST_DIR — 그 저장소 README §9)')
  fs.mkdirSync(SHOTS, { recursive: true })
  host = await startOfficeHost({ from: HOST_FROM })
  const fp = freePort(FAKE_FROM, 4)
  fake = await startFake(fp)
  S = await startStack({ tenant: TENANT, apiFrom: API_FROM, webFrom: WEB_FROM, officeTarget: host.url,
    env: { PRO_OFFICE_HOST_URL: host.url, PRO_DEEPAGENTS_URL: `http://127.0.0.1:${fp}`, PRO_CONTEXT_ROUTER_URL: `http://127.0.0.1:${fp}`, PRO_COMPLETION_URL: 'http://127.0.0.1:9', PRO_STREAM_IDLE_MS: '120000' } })
  DO = await S.person('pro-rt-open-doc-apply-do@uengine.org', '윤다온')
  await S.join(DO)
})
test.afterAll(async () => {
  if (S) {
    await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [DO?.id]).catch(() => {})
    await S.q(`delete from context_threads where user_id=$1`, [DO?.id]).catch(() => {})
    await S.stop()
  }
  await new Promise((ok) => (fake ? fake.close(ok) : ok()))
  await host?.stop()
  fs.rmSync(workspace(), { recursive: true, force: true })
})
const fresh = (mode) => { agent.mode = mode; agent.bodies.length = 0; agent.calls.length = 0; agent.lists.length = 0; agent.reads.length = 0; agent.read = null; agent.gate = null; agent.out = null }

test('F-OAP-01 휴대폰: 「이음 오피스로 열어서」 → 에이전트가 그 PDF 를 보낸 화면의 편집기에 직접 열고, 서버에서 고친 같은 이름의 새 판이 띠로', async ({ browser }) => {
  fresh('open')
  const { main, url } = await seed(DO)
  const p = await page(browser, DO, PHONE)
  await p.goto('/chat')
  await p.locator('header.top .seg button', { hasText: '채팅' }).click()
  await expect(p.locator('.oef iframe.frm')).toHaveCount(0)
  let release
  agent.gate = new Promise((r) => { release = r })
  const ta = composer(p).locator('textarea')
  await ta.fill('이음 오피스로 열어서 단가를 1,200 으로 고쳐 줘')
  await ta.press('Enter')
  await expect.poll(() => agent.bodies.length, { timeout: 30_000 }).toBe(1)
  // a room with a document: the office tools from the turn's start (office-host's editing ones and office_open)
  await expect.poll(() => agent.lists.length, { timeout: 30_000 }).toBe(1)
  expect(agent.lists[0]).toEqual(expect.arrayContaining(['office_open', 'office_live_documents', 'office_read_document']))
  // the agent opened it: the screen that asked shows that PDF in the editor — nobody was asked to open it
  await expect(p.locator('.oef iframe.frm')).toHaveAttribute('src', /\/office\/pdf\/\?src=/, { timeout: 30_000 })
  // (the editor opens while office_open still waits for the screen to show it: its answer comes a moment later)
  await expect.poll(() => agent.calls.find((c) => c.name === 'office_open'), { timeout: 30_000 }).toBeTruthy()
  const opened = agent.calls.find((c) => c.name === 'office_open')
  expect(opened.result.isError, textOf(opened.result)).toBeFalsy()
  const out = JSON.parse(textOf(opened.result))
  expect(out).toMatchObject({ opened: true, file: NAME, editor: 'pdf', edit: 'new_version', address: url })
  expect(out.next).toContain('서버(작업실)에서 고쳐 같은 이름의 새 판으로 두세요')
  expect(out.next).toContain('PyMuPDF')
  await expect.poll(() => agent.read, { timeout: 15_000 }).toBe('%PDF-1.4')
  // (the editor's page drawn — the shot before the agent's new version comes)
  await p.waitForTimeout(2500)
  await shot(p, 'oap01-1-phone-agent-opened-pdf')
  release()
  // the new version of the same file, and the band on the open editor
  await expect(cards(p, NAME)).toHaveCount(1, { timeout: 30_000 })
  await expect(band(p)).toBeVisible({ timeout: 15_000 })
  await expect(band(p)).toContainText('AI가 이 문서의 새 판을 만들었어요')
  await shot(p, 'oap01-2-phone-new-version-band')
  const answer = await S.q(`select content from pro_messages where thread_id=$1 and role='agent' and kind='text' order by created_at desc limit 1`, [main.id])
  expect(answer[0].content.text).not.toMatch(/여시면 됩니다|열어 주세요|열어 달라/)
  expect(await tasksOf(main.id)).toHaveLength(0)
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-OAP-02 PC: PDF 를 열어 둔 채 단가표 그림을 붙이고 「여기에 반영해 줘」 → 열린 PDF 를 서버에서 고친 새 판, 브라우저 없이', async ({ browser }) => {
  fresh('apply')
  const { main, card } = await seed(DO)
  const p = await page(browser, DO)
  await p.goto('/chat')
  await p.locator('button.file', { hasText: NAME }).first().click()
  await expect(p.locator('.oef iframe.frm')).toHaveAttribute('src', /\/office\/pdf\/\?src=/)
  await expect(badge(p)).toHaveText('대화와 연결됨 · 새 판으로 고쳐요', { timeout: 60_000 })
  const src = await p.locator('.oef iframe.frm').getAttribute('src')
  await composer(p).locator('input[type=file]').setInputFiles({ name: 'image.png', mimeType: 'image/png', buffer: PNG(320, 120, [240, 240, 240]) })
  await expect(composer(p).locator('[data-test="chat-attachment"][data-file="image.png"]')).toHaveAttribute('data-state', 'ready', { timeout: 20_000 })
  const ta = composer(p).locator('textarea')
  await ta.fill('여기에 반영해 줘')
  await ta.press('Enter')
  await expect.poll(() => agent.bodies.length, { timeout: 30_000 }).toBe(1)
  const msg = String(agent.bodies[0].message)
  // the open PDF: changed on the server as a new version of the same file — the way to its bytes, PyMuPDF, no browser
  expect(msg).toContain(`이음오피스 PDF 편집기에서 '${NAME}' 을 열어 두었어요`)
  // (12-08: by the card the open PDF was opened from — files of one name may be several versions; F-OAP-03)
  expect(msg).toContain(`사람이 지금 열어 둔 판은 card:${card} 예요`)
  expect(msg).toContain(`office_open 에 'card:${card}' 를 주어 그 판의 읽을 주소(address)를 받고`)
  expect(msg).toContain('PDF 는 PyMuPDF')
  expect(msg).toContain('이 문서와 이 대화의 파일 · 첨부는 브라우저(browser_task)로 열지 마세요')
  // the picture: where this stack's agent shares the disk, its workspace copy; else a picture the model looks at ([InputData] images, last)
  if (/\/workspace\/uploads\/[^ ]+\/image\.png \(image\.png\)/.test(msg)) expect(msg).not.toContain('[InputData]')
  else expect(JSON.parse(/\n\[InputData\]\n(\{.*\})$/.exec(msg)[1]).images).toHaveLength(1)
  // office_open on the document already open: its address, and the editor not opened again
  await expect.poll(() => agent.calls.find((c) => c.name === 'office_open')?.result, { timeout: 30_000 }).toBeTruthy()
  expect(JSON.parse(textOf(agent.calls.find((c) => c.name === 'office_open').result))).toMatchObject({ opened: true, edit: 'new_version' })
  await expect(band(p)).toBeVisible({ timeout: 30_000 })
  expect(await p.locator('.oef iframe.frm').getAttribute('src')).toBe(src)
  await shot(p, 'oap02-1-pc-open-pdf-new-version')
  // the same screen in the night theme (the app's own theme switch — the store's setTheme), then back
  const theme = (t) => p.evaluate((t) => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('sky').setTheme(t), t)
  await theme('dark')
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'dark')
  await shot(p, 'oap02-2-pc-dark-new-version')
  await theme('light')
  // switching to it: the edited PDF in the editor
  await p.locator('[data-test=doc-new-version-use]').click()
  await expect(band(p)).toHaveCount(0, { timeout: 30_000 })
  expect(await p.locator('.oef iframe.frm').getAttribute('src')).not.toBe(src)
  await p.waitForTimeout(2500)
  await shot(p, 'oap02-3-pc-switched-to-new-version')
  expect(await tasksOf(main.id)).toHaveLength(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-OAP-03 휴대폰: 같은 문서에 두 번 반영 → 둘째 반영은 열어 둔 첫 새 판을 고쳐 둘째 새 판이 열리고, 띠와 답 말풍선은 겹치지 않는다', async ({ browser }) => {
  test.setTimeout(240_000)
  fresh('twice')
  const { main, card } = await seed(DO)
  const p = await page(browser, DO, PHONE)
  await p.goto('/chat')
  await p.locator('header.top .seg button', { hasText: '채팅' }).click()
  const frame = () => p.locator('.oef iframe.frm').getAttribute('src')
  // (the bytes the editor shows: its src parameter, read as the page reads it)
  const shown = async () => {
    const src = new URL(await frame(), S.web).searchParams.get('src')
    return Buffer.from(await (await fetch(new URL(src, S.web))).arrayBuffer()).toString('latin1')
  }
  const newest = async () => (await S.q(`select id, content from pro_messages where thread_id=$1 and kind='file' order by created_at desc limit 1`, [main.id]))[0]
  // the first apply (as F-OAP-01): the agent opens the PDF, its new version 1 — and the person switches to it
  const ta = composer(p).locator('textarea')
  await ta.fill('이음 오피스로 열어서 단가를 1,200 으로 고쳐 줘')
  await ta.press('Enter')
  await expect(band(p)).toBeVisible({ timeout: 60_000 })
  const v1 = await newest()
  expect([v1.content.name, v1.id === card]).toEqual([NAME, false])
  const s0 = await frame()
  await p.locator('[data-test=doc-new-version-use]').click()
  await expect(band(p)).toHaveCount(0, { timeout: 30_000 })
  await expect.poll(frame, { timeout: 30_000 }).not.toBe(s0)
  const s1 = await frame()
  expect(await shown()).toContain('Rate: 1,200 per case')
  // the second apply, from the editor's own input (the dial) — 「이대로 반영해 줘」 again, on the version now open
  agent.out = { bytes: AFTER2, rate: '1,300' }
  await p.waitForTimeout(1500)
  await p.locator('.clo .dial').click()
  const ta2 = p.locator('.clo .band textarea')
  await ta2.fill('이대로 한 번 더 반영해 줘 — 단가는 1,300')
  await ta2.press('Enter')
  await expect.poll(() => agent.bodies.length, { timeout: 30_000 }).toBe(2)
  // the hint names the version on the screen by its card (not the workroom copy of that name)
  expect(String(agent.bodies[1].message)).toContain(`사람이 지금 열어 둔 판은 card:${v1.id} 예요`)
  // office_open by the name both share: no refusal — the version the person has open, said which it is
  await expect.poll(() => agent.calls.filter((c) => c.name === 'office_open').length, { timeout: 30_000 }).toBe(2)
  const second = agent.calls.filter((c) => c.name === 'office_open')[1]
  expect(second.result.isError, textOf(second.result)).toBeFalsy()
  const out = JSON.parse(textOf(second.result))
  expect(out).toMatchObject({ opened: true, file: NAME, editor: 'pdf', edit: 'new_version', card: `card:${v1.id}`, version: '새 판 1' })
  expect(out.next).toMatch(/^같은 이름의 판이 2개라 사람이 지금 열어 둔 판\(새 판 1 · card:[0-9a-f-]{36}\)을 열었어요/)
  // the editor was not opened again, and the agent read that version (1,200) from its address
  expect(await frame()).toBe(s1)
  await expect.poll(() => agent.reads.length, { timeout: 15_000 }).toBe(2)
  expect(agent.reads[1]).toContain('Rate: 1,200 per case')
  // its new version 2: the band again, and the answer's bubble above it — not over it
  await expect(band(p)).toBeVisible({ timeout: 30_000 })
  const v2 = await newest()
  expect([v2.content.name, v2.id !== v1.id]).toEqual([NAME, true])
  const bubble = p.locator('.clo .reply')
  await expect(bubble).toBeVisible({ timeout: 15_000 })
  await expect(bubble).toContainText('1,300')
  const clear = async () => {
    const [a, b] = [await bubble.boundingBox(), await band(p).boundingBox()]
    return a.y + a.height <= b.y || b.y + b.height <= a.y || a.x + a.width <= b.x || b.x + b.width <= a.x
  }
  await expect.poll(clear, { timeout: 5_000 }).toBe(true)
  // the band beside the dial, not under it, and its words on one line at 390
  const [bandBox, dialBox, words] = [await band(p).boundingBox(), await p.locator('.clo .dial').boundingBox(), await band(p).locator('.vt').boundingBox()]
  expect(bandBox.x + bandBox.width).toBeLessThanOrEqual(dialBox.x)
  expect(words.height).toBeLessThan(24)
  await shot(p, 'oap03-1-phone-second-version-band')
  const theme = (t) => p.evaluate((t) => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('sky').setTheme(t), t)
  await theme('dark')
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'dark')
  expect(await clear()).toBe(true)
  await shot(p, 'oap03-2-phone-dark-second-version-band')
  await theme('light')
  // switching to it: the second new version in the editor (1,300)
  await p.locator('[data-test=doc-new-version-use]').click()
  await expect(band(p)).toHaveCount(0, { timeout: 30_000 })
  await expect.poll(frame, { timeout: 30_000 }).not.toBe(s1)
  expect(await frame()).not.toBe(s0)
  expect(await shown()).toContain('Rate: 1,300 per case')
  await p.waitForTimeout(2500)
  await shot(p, 'oap03-3-phone-second-version-open')
  expect(await tasksOf(main.id)).toHaveLength(0)
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  expect(p.errors).toEqual([])
  await p.context().close()
})
