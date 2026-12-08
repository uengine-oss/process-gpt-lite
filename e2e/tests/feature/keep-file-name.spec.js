// 고친 파일 · 새 판은 원래 파일 이름으로 (변경 openspec/changes/keep-file-name-on-edit, 스펙 openspec/specs/chat-artifacts · file-download).
// 2026-12-08 사용자: 사람이 올린 PDF 를 에이전트가 고치거나 새 판으로 만들면 결과 카드와 내려받은 파일 이름이 저장소의 uuid(「1896fd42-….pdf」)였다.
// 운영처럼 에이전트의 작업 공간이 이 서버에 없을 때(첨부가 주소로 감 — PGPT_ROOT 를 services/ 없는 시험 폴더로), 맥락 라우터를 거치는 채팅 턴.
//   F-KN-01 PC 1280(밝은): 「가나정밀 납품 공문.pdf」를 붙이고 「이 공문에 단가 반영해 줘」 → 턴 글에 이름 · 주소 · 받을 자리 짝과 이름 규칙 →
//           운영에서 본 에이전트(대역: 주소 끝 이름 <uuid>.pdf 로 받아 그 이름으로 고친 판을 둠)여도 결과 카드는 「가나정밀 납품 공문.pdf」,
//           열어서 「내려받기」 → 받은 파일 이름도 같고 바이트는 고친 판
//   F-KN-02 다음 턴(첨부 없이 「단가 하나 더 반영해 줘」): 앞 턴의 주소로 다시 받아 고친 판 → 같은 이름의 새 카드(새 판), 내려받으면 새 바이트
//   F-KN-03 안내를 따르는 에이전트(대역: 「받을 자리」에 받아 같은 이름으로 산출물 폴더에 저장): 카드 이름 그대로 · 사람 칸의 첨부 카드는 하나
//   F-KN-04 휴대폰 390px 밝은 · 밤: 카드 이름이 원래 이름, 눌러 열고 「내려받기」 → 같은 이름, 화면이 옆으로 넘치지 않음
//   F-KN-05 공유 폴더에서 받는 파일(괄호 · 작은따옴표가 든 한글 이름): Content-Disposition 에 ASCII filename 과 RFC 5987 filename* 둘 다,
//           filename* 를 풀면 그 이름, 브라우저가 받는 이름도 같음
// 실제 이음오피스 편집기(lib/officeHost.js — RT_OFFICE_HOST_DIR), 자기 스택(lib/localStack.js: 회사 keep-file-name, BFF 9191 · Vite 5591 부터 빈 포트),
// 가짜 deepagents 겸 가짜 맥락 라우터(이 파일 — 에이전트 대역). 모델 없음. 회사 · 사람 이름은 지어낸 것이다(가나정밀 · 윤가람).
//   cd e2e && npx playwright test --project=feature tests/feature/keep-file-name.spec.js
//   RT_KN_PORTS=<BFF>,<Vite>,<office host>,<fakes> (기본 9191,5591,5420,9196)
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { startStack, freePort, REPO, SERVER } from '../../lib/localStack.js'
import { startOfficeHost, officeHostDir } from '../../lib/officeHost.js'

test.use({ channel: 'chromium' })
test.describe.configure({ mode: 'serial' })
const TENANT = 'keep-file-name'
const SHOTS = path.join(REPO, 'openspec/specs/chat-artifacts/e2e/results')
const [API_FROM, WEB_FROM, HOST_FROM, FAKE_FROM] = (process.env.RT_KN_PORTS || '9191,5591,5420,9196').split(',').map(Number)
const DESK = { viewport: { width: 1280, height: 800 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const NAME = '가나정밀 납품 공문.pdf'
const ASK = '이 공문에 단가 반영해 줘'
let S, host, fake, GR, fakeRoot

// a one-page PDF with lines of text (offsets counted, so the viewer takes it)
function PDF(lines) {
  const stream = lines.map((t, i) => `BT /F1 18 Tf 72 ${760 - i * 28} Td (${t}) Tj ET`).join('\n')
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  let out = '%PDF-1.4\n'
  const offs = []
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const x = out.length
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}
const HEAD = 'Gana Precision - delivery notice'
const ORIGINAL = PDF([HEAD, 'Item: bracket A-12, 400 ea', 'Unit price: (to be set)'])
const EDIT1 = PDF([HEAD, 'Item: bracket A-12, 400 ea', 'Unit price: KRW 12,500'])
const EDIT2 = PDF([HEAD, 'Item: bracket A-12, 400 ea', 'Unit price: KRW 12,500', 'Delivery: KRW 30,000'])

// ---- the fake deepagents and context router (the agent's stand-in) ----
// mode naive: what production showed — the attachment downloaded by its address and kept under the address's last part (<uuid>.pdf), the edit
//   saved under that name in the conversation's folder
// mode follow: what the turn's words now say — the attachment taken in at its 「받을 자리」 (its own name), the edit saved under that name
const agent = { bodies: [], mode: 'naive', address: null, outputs: new Map(), n: 0, fails: [] }
const sse = (res, obj, ev) => res.write(`${ev ? `event: ${ev}\n` : ''}data: ${JSON.stringify(obj)}\n\n`)
// the agent reads the address and the place off the attachment's line (machine text the server wrote — not a person's words)
const addressIn = (message) => /(https?:\/\/\S+\/att\/[0-9a-f-]{36}\.pdf)/.exec(message)?.[1]
const placeIn = (message) => /받을 자리 "([^"]+)"/.exec(message)?.[1]
function stored(res, conv, name, bytes) {
  const url = `http://127.0.0.1:${fake.port}/out/${++agent.n}`
  agent.outputs.set(`/out/${agent.n}`, bytes)
  const p = `/workspace/.bpmn/${conv}/${name}`
  sse(res, { type: 'file_artifact', path: p, name, ext: 'pdf' })
  sse(res, { type: 'file_artifact', path: p, name, ext: 'pdf', url })
}
async function agentTurn(body, res) {
  const conv = body.conversation_id || `conv-${Date.now()}`
  const say = (t) => sse(res, { type: 'token', content: t })
  try {
    const address = addressIn(body.message) || agent.address
    if (!address) { say('첨부를 찾지 못했어요.'); return }
    agent.address = address
    // as on its pod: the file at that address (the real storage)
    const r = await fetch(address)
    if (r.status !== 200) throw new Error(`받기 ${r.status}`)
    const got = Buffer.from(await r.arrayBuffer())
    if (!got.equals(ORIGINAL)) agent.fails.push('the attachment was not the uploaded file')
    const keyName = address.split('/').pop()
    const place = placeIn(body.message)
    const name = agent.mode === 'follow' ? place.split('/').pop() : keyName
    const bytes = agent.bodies.length > 1 && agent.mode === 'naive' && !addressIn(body.message) ? EDIT2 : EDIT1
    stored(res, conv, name, bytes)
    say(bytes === EDIT2 ? '운송비 한 줄도 더 반영했어요.' : '공문의 단가 칸에 12,500원을 반영했어요.')
  } catch (e) {
    agent.fails.push(e.message)
    say(`(가짜 에이전트 오류: ${e.message})`)
  } finally { res.end() }
}
function startFake(port) {
  const srv = http.createServer((req, res) => {
    if (req.method === 'GET' && req.url.startsWith('/out/')) {
      const b = agent.outputs.get(req.url)
      if (!b) { res.writeHead(404); return res.end() }
      res.writeHead(200, { 'content-type': 'application/pdf', 'content-length': b.length })
      return res.end(b)
    }
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', async () => {
      if (!req.url.endsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.endsWith('/chat/stop') ? '{"stopped":false}' : '{}') }
      let body = {}
      try { body = JSON.parse(raw) } catch { /* not json */ }
      res.writeHead(200, { 'content-type': 'text/event-stream' })
      const conv = body.conversation_id || `conv-kn-${Date.now()}`
      // the router keeps the conversation the chat names, or opens one (a chat's turns go through it: files by address only)
      if (body.metadata?.auto_route) sse(res, { conversation_id: conv, routing: { action: body.conversation_id ? 'continue' : 'new', conversation_id: conv, context: { title: '납품 공문' } } }, 'metadata')
      else sse(res, { conversation_id: conv }, 'metadata')
      agent.bodies.push(body)
      return agentTurn({ ...body, conversation_id: conv }, res)
    })
  })
  return new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => { srv.port = port; ok(srv) }))
}

// ---- the page ----
async function page(browser, opts = DESK, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, acceptDownloads: true })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    try { localStorage.removeItem('pgl-messenger-dock') } catch { /* none */ }
  }, [JSON.stringify(GR.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const agentCards = (p) => p.locator('.row.r-agent [data-test="file-card"]')
const agentCard = (p, name = NAME) => p.locator(`.row.r-agent [data-test="file-card"][data-file="${name}"] button.file`)
const oef = (p) => p.locator('.oef')
const note = (p) => p.locator('[data-test="download-note"]')
async function download(p, button, { tap = false } = {}) {
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60_000 }), tap ? button.tap() : button.click()])
  const file = await dl.path()
  return { name: dl.suggestedFilename(), buf: fs.readFileSync(file) }
}
async function openChat(p, { phone = false } = {}) {
  await p.goto('/chat')
  if (phone) await p.locator('header.top .seg button', { hasText: '채팅' }).click()
}
async function fresh(mode) {
  agent.mode = mode; agent.bodies.length = 0; agent.address = null; agent.fails.length = 0
  const [main] = await S.api(GR.token, '/threads')
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
  await S.q('delete from context_threads where user_id=$1', [GR.id]).catch(() => {})
  return main
}
// the person attaches the PDF in the chat and asks
async function attachAndAsk(p, text = ASK) {
  const composer = p.locator('[data-test="chat-composer"]').last()
  const ta = composer.locator('textarea')
  await ta.waitFor()
  await composer.locator('input[type=file]').setInputFiles({ name: NAME, mimeType: 'application/pdf', buffer: ORIGINAL })
  await expect(composer.locator(`[data-test="chat-attachment"][data-file="${NAME}"]`)).toHaveAttribute('data-state', 'ready', { timeout: 20_000 })
  await ta.fill(text)
  await ta.press('Enter')
}
async function ask(p, text) {
  const ta = p.locator('[data-test="chat-composer"]').last().locator('textarea')
  await ta.fill(text)
  await ta.press('Enter')
}
const agentFileCards = async (threadId) => (await S.q(`select content from pro_messages where thread_id=$1 and kind='file' and role='agent' order by created_at`, [threadId])).map((r) => r.content)

test.beforeAll(async () => {
  test.setTimeout(240_000)
  test.skip(!officeHostDir(), '빌드된 office-host 가 없음 (RT_OFFICE_HOST_DIR — 그 저장소 README §9)')
  fs.mkdirSync(SHOTS, { recursive: true })
  // production: the agent's workspace is not on this server — process-gpt's .env for the dev keys, no services/ beside it
  const { PGPT_ROOT } = await import(path.join(SERVER, 'lib/paths.js'))
  fakeRoot = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-kn-root-'))
  if (fs.existsSync(path.join(PGPT_ROOT, '.env'))) fs.symlinkSync(path.join(PGPT_ROOT, '.env'), path.join(fakeRoot, '.env'))
  host = await startOfficeHost({ from: HOST_FROM })
  fake = await startFake(freePort(FAKE_FROM, 4))
  S = await startStack({ tenant: TENANT, apiFrom: API_FROM, webFrom: WEB_FROM, officeTarget: host.url,
    env: { PGPT_ROOT: fakeRoot, PRO_OFFICE_HOST_URL: host.url, PRO_DEEPAGENTS_URL: `http://127.0.0.1:${fake.port}`, PRO_CONTEXT_ROUTER_URL: `http://127.0.0.1:${fake.port}`,
      PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_JUDGE_URL: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_STREAM_IDLE_MS: '120000' } })
  GR = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  await S.join(GR)
})
async function cleanData() {
  if (!GR) return
  const { admin } = await import(path.join(SERVER, 'lib/supa.js'))
  for (const dir of [`pgpt-pro/${GR.id}/att`, `pgpt-pro/${GR.id}`, `pgpt-pro/${GR.id}/ws`]) {
    const l = await admin.storage.from('files').list(dir, { limit: 1000 }).catch(() => ({ data: [] }))
    const keys = (l.data || []).filter((o) => o.id).map((o) => `${dir}/${o.name}`)
    if (keys.length) await admin.storage.from('files').remove(keys).catch(() => {})
  }
  await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [GR.id]).catch(() => {})
  await S.q('delete from context_threads where user_id=$1', [GR.id]).catch(() => {})
}
test.afterAll(async () => {
  if (S) {
    await cleanData().catch(() => {})
    await S.q('delete from pro_folders where tenant_id=$1', [TENANT]).catch(() => {})
    await S.stop()
  }
  await new Promise((ok) => (fake ? fake.close(ok) : ok()))
  await host?.stop()
  if (fakeRoot) fs.rmSync(fakeRoot, { recursive: true, force: true })
})

let firstUrl
test('F-KN-01 PC: 붙인 PDF 를 고쳐 달라고 하면 결과 카드 · 내려받은 파일 이름이 원래 이름(에이전트가 주소 끝 이름으로 받아 고쳐도)', async ({ browser }) => {
  test.setTimeout(240_000)
  const main = await fresh('naive')
  const p = await page(browser)
  await openChat(p)
  await attachAndAsk(p)
  await expect.poll(() => agent.bodies.length, { timeout: 30_000 }).toBe(1)
  const msg = String(agent.bodies[0].message)
  // the turn's words: the name with its address and the place to take it in at (its own name, in a folder of its upload id)
  const address = addressIn(msg)
  expect(address, msg.slice(-1500)).toMatch(new RegExp(`/storage/v1/object/public/files/pgpt-pro/${GR.id}/att/[0-9a-f-]{36}\\.pdf$`))
  const id = address.split('/').pop().replace(/\.pdf$/, '')
  expect(msg).toContain(`${NAME} — 주소 ${address} → 받을 자리 "/workspace/uploads/${GR.id}/${id}/${NAME}"`)
  expect(msg).toContain('주소 끝의 이름(<uuid>.<확장자>)은 저장소 키라서 파일 이름이 아니에요')
  expect(msg).toContain('결과 파일도 원래 이름 그대로')
  // the person's own card: the attachment
  await expect(p.locator(`.row.r-user [data-test="file-card"][data-file="${NAME}"]`)).toBeVisible({ timeout: 20_000 })
  // the agent's result: one card under the attachment's own name (it wrote <uuid>.pdf), never the key
  await expect(agentCard(p)).toHaveCount(1, { timeout: 60_000 })
  await expect(p.locator('.row.r-agent .bubble.agent').filter({ hasText: '12,500원을 반영했어요' })).toBeVisible({ timeout: 30_000 })
  await expect(agentCards(p)).toHaveCount(1)
  await expect(p.locator(`[data-test="file-card"][data-file="${id}.pdf"]`)).toHaveCount(0)
  await expect(p.locator('.row.r-agent').filter({ hasText: id })).toHaveCount(0)
  const [c] = await agentFileCards(main.id)
  expect(c.name).toBe(NAME)
  expect(c.url).not.toBe(address)
  firstUrl = c.url
  expect(agent.fails).toEqual([])
  await shot(p, 'kn01-1-card-original-name')
  // opened, 「내려받기」: the same name, the edited bytes
  await agentCard(p).click()
  await expect(oef(p).locator('iframe.frm')).toHaveAttribute('src', /\/office\/pdf\/\?src=/, { timeout: 30_000 })
  await expect(p.locator('[data-testid="oef-opening"]')).toHaveCount(0, { timeout: 90_000 })
  await p.waitForTimeout(1500)
  const btn = oef(p).locator('[data-testid="oef-download"]')
  const got = await download(p, btn)
  expect(got.name).toBe(NAME)
  expect(got.buf.equals(EDIT1)).toBe(true)
  await expect(note(p)).toHaveText(`내려받았어요 · ${NAME}`)
  await shot(p, 'kn01-2-downloaded-original-name')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-KN-02 다음 턴(첨부 없이)에 또 고치면 같은 이름의 새 카드(새 판) — 내려받으면 새 판', async ({ browser }) => {
  test.setTimeout(180_000)
  const [main] = await S.api(GR.token, '/threads')
  const p = await page(browser)
  await openChat(p)
  await expect(agentCard(p)).toHaveCount(1, { timeout: 30_000 })
  await ask(p, '운송비 3만 원도 넣어 줘')
  await expect.poll(() => agent.bodies.length, { timeout: 30_000 }).toBe(2)
  // (no attachment this turn: the agent takes the earlier address again and saves under its last part once more)
  expect(addressIn(String(agent.bodies[1].message))).toBeUndefined()
  await expect(agentCard(p)).toHaveCount(2, { timeout: 60_000 })
  await expect(agentCards(p)).toHaveCount(2)
  const cards = await agentFileCards(main.id)
  expect(cards.map((c) => c.name)).toEqual([NAME, NAME])
  expect(cards[1].url).not.toBe(firstUrl)
  await expect(p.locator('.row.r-agent .bubble.agent').filter({ hasText: '운송비 한 줄도 더 반영했어요' })).toBeVisible({ timeout: 30_000 })
  await shot(p, 'kn02-1-new-version-same-name')
  await agentCard(p).last().click()
  await expect(oef(p).locator('iframe.frm')).toHaveAttribute('src', /\/office\/pdf\/\?src=/, { timeout: 30_000 })
  await expect(p.locator('[data-testid="oef-opening"]')).toHaveCount(0, { timeout: 90_000 })
  await p.waitForTimeout(1500)
  const got = await download(p, oef(p).locator('[data-testid="oef-download"]'))
  expect(got.name).toBe(NAME)
  expect(got.buf.equals(EDIT2)).toBe(true)
  expect(agent.fails).toEqual([])
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-KN-03 안내를 따르는 에이전트(받을 자리에 받아 같은 이름으로 저장) — 카드 이름 그대로', async ({ browser }) => {
  test.setTimeout(180_000)
  const main = await fresh('follow')
  const p = await page(browser)
  await openChat(p)
  await attachAndAsk(p)
  await expect.poll(() => agent.bodies.length, { timeout: 30_000 }).toBe(1)
  expect(placeIn(String(agent.bodies[0].message))).toMatch(new RegExp(`^/workspace/uploads/${GR.id}/[0-9a-f-]{36}/${NAME}$`))
  await expect(agentCard(p)).toHaveCount(1, { timeout: 60_000 })
  await expect(agentCards(p)).toHaveCount(1)
  await expect(p.locator(`.row.r-user [data-test="file-card"][data-file="${NAME}"]`)).toHaveCount(1)
  expect((await agentFileCards(main.id)).map((c) => c.name)).toEqual([NAME])
  expect(agent.fails).toEqual([])
  expect(p.errors).toEqual([])
  await p.context().close()
})

for (const theme of ['light', 'dark']) {
  test(`F-KN-04 휴대폰 390px (${theme === 'light' ? '밝은' : '밤'}): 카드 이름 · 내려받은 이름이 원래 이름, 옆으로 넘치지 않음`, async ({ browser }) => {
    test.setTimeout(180_000)
    if (theme === 'light') {
      // a turn from the phone too (the production agent's way: <uuid>.pdf)
      await fresh('naive')
    }
    const p = await page(browser, PHONE, { theme })
    await openChat(p, { phone: true })
    if (theme === 'light') {
      await attachAndAsk(p)
      await expect.poll(() => agent.bodies.length, { timeout: 30_000 }).toBe(1)
    }
    await expect(agentCard(p)).toHaveCount(1, { timeout: 60_000 })
    await expect(agentCards(p)).toHaveCount(1)
    await agentCard(p).scrollIntoViewIfNeeded()
    await expect(agentCard(p)).toContainText('가나정밀 납품 공문')
    expect(await noOverflow(p)).toBe(true)
    await shot(p, `kn04-phone-${theme}-card`)
    await agentCard(p).tap()
    await expect(oef(p).locator('iframe.frm')).toHaveAttribute('src', /\/office\/pdf\/\?src=/, { timeout: 30_000 })
    await expect(p.locator('[data-testid="oef-opening"]')).toHaveCount(0, { timeout: 90_000 })
    await p.waitForTimeout(1500)
    const got = await download(p, oef(p).locator('[data-testid="oef-download"]'), { tap: true })
    expect(got.name).toBe(NAME)
    expect(got.buf.equals(EDIT1)).toBe(true)
    expect(await noOverflow(p)).toBe(true)
    await shot(p, `kn04-phone-${theme}-downloaded`)
    expect(agent.fails).toEqual([])
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}

test('F-KN-05 공유 폴더에서 받는 파일: ASCII filename 과 RFC 5987 filename* 둘 다, 브라우저가 받는 이름은 그 이름', async ({ browser }) => {
  const FILE = "가나정밀 납품 공문(최종) '24.pdf"
  await S.q('delete from pro_folders where tenant_id=$1', [TENANT])
  const f = await S.api(GR.token, '/folders', { method: 'POST', body: { name: '납품 문서', description: '이름 시험' } })
  const put = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/${f.slug}/files?path=${encodeURIComponent(FILE)}`, { method: 'POST', body: EDIT1, headers: { Authorization: `Bearer ${GR.token}`, 'Content-Type': 'application/pdf' } })
  expect(put.status, await put.text()).toBe(200)
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/${f.slug}/raw?path=${encodeURIComponent(FILE)}&download=1`, { headers: { Authorization: `Bearer ${GR.token}` } })
  expect(r.status).toBe(200)
  const cd = r.headers.get('content-disposition')
  // the ASCII fallback (no quote, no non-ASCII), then filename* with every character outside RFC 5987's attr-char escaped — ( ) ' too
  expect(cd).toMatch(/^attachment; filename="[\x20-\x7e]*"; filename\*=UTF-8''[A-Za-z0-9%!#$&+\-.^_`|~]+$/)
  expect(cd).not.toMatch(/filename\*=UTF-8''[^;]*[()' ]/)
  expect(decodeURIComponent(/filename\*=UTF-8''(.+)$/.exec(cd)[1])).toBe(FILE)
  expect(Buffer.from(await r.arrayBuffer()).equals(EDIT1)).toBe(true)
  // the browser itself, from that header (the folder's own link: ?token= — no name of ours in between)
  const p = await page(browser)
  await p.goto('/chat')
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 30_000 }), p.evaluate(([u]) => {
    const a = document.createElement('a')
    a.href = u
    document.body.appendChild(a); a.click(); a.remove()
  }, [`/api/folders/${f.slug}/raw?path=${encodeURIComponent(FILE)}&download=1&token=${encodeURIComponent(GR.token)}`])])
  const got = { name: dl.suggestedFilename(), buf: fs.readFileSync(await dl.path()) }
  expect(got.name).toBe(FILE)
  expect(got.buf.equals(EDIT1)).toBe(true)
  await p.context().close()
})
