// 에이전트가 만든 조사 보고서(.md) 카드 열기 — 보고서를 쓴 서버와 여는 서버가 다를 때(change generated-report-handoff, 2026-12-22 녹화
// 00:45~01:24 「생성했다고 한 보고서가 열리지 않는다」). 스펙 specs/chat-artifacts GR-01 · GR-02 · GR-03.
//   F-GR-01 PC 1280: 이 서버의 작업 공간에 보고서가 있으면 카드는 원래대로 그 대화의 작업실에서 연다(주소를 카드에 남기지 않음, 요청은 preferRoom=1)
//   F-GR-02 PC 1280: 작업 공간에는 없고 대화방 저장소에만 있는 보고서 — 「보기 전용」 이음오피스로 그 내용이 열린다. 서명 주소(5분)는 카드에
//           남지 않고 공개 사본도 만들지 않는다
//   F-GR-03 PC 1280: 어디에도 없는 보고서 — 「파일을 열지 못했어요. 파일이 작업 공간에 더 이상 없어요.」, 작업실 · 편집기는 열리지 않음.
//           카드 주인이 아닌 사람은 같은 카드를 열 수 없다(404, 저장소를 읽지 않음)
//   F-GR-04 휴대폰 390(밝은 · 밤): 저장소에만 있는 보고서가 「보기 전용」으로 열리고 화면 밖으로 넘치지 않는다
// 실제 Lite 화면 + 자기 스택(lib/localStack.js: 테넌트 generated-report-handoff, 8941~ · 5341~) + 이 시험이 띄운 이음오피스(lib/officeHost.js,
// 5440~). 모델 · deepagents 없음 — 카드는 에이전트가 남긴 모양 그대로(주소 없이 /workspace/.bpmn/<방>/<이름>.md) DB 에 넣는다. 저장소 보관본은
// deepagents 가 턴 끝에 올리는 자리(skills/<회사>/<방>/<경로>)에 그대로 올린다. 사람 · 회사는 지어낸 것이다(윤가람 · 정하윤, 가나정밀).
//   cd e2e && npx playwright test --project=feature tests/feature/generated-report-handoff.spec.js
//   GRH_SHOTS=<폴더> — 사진을 둘 곳(기본 openspec/changes/generated-report-handoff/e2e)
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { startOfficeHost } from '../../lib/officeHost.js'

test.use({ channel: 'chromium' })
test.describe.configure({ mode: 'serial', timeout: 300_000 })
const TENANT = 'generated-report-handoff'
const SHOTS = process.env.GRH_SHOTS || path.join(REPO, 'openspec/changes/generated-report-handoff/e2e')
const DESK = { viewport: { width: 1280, height: 720 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const { PGPT_ROOT } = await import(path.join(REPO, 'server/lib/paths.js'))
const WORKSPACE = path.join(PGPT_ROOT, 'services/deepagents/workspace', TENANT)
const REPORT = (title) => [`# ${title}`, '', '## 요약', '', '- 가나정밀 협력사 세 곳의 납기 지연은 평균 4.2일이다.', '- 원인은 금형 교체 대기와 검사 일정 겹침이다.', '',
  '## 다음 할 일', '', '1. 금형 교체 일정을 주간 회의에서 함께 본다.', '2. 검사 일정은 이틀 앞당긴다.', ''].join('\n')

// a room folder's file in storage, where deepagents leaves it at the end of a turn (server lib/roomStore.js roomPrefix)
const SAFE = /^[A-Za-z0-9_/!\-.*'() &$@=;:+,?]*$/
const seg = (s) => (SAFE.test(s) && !s.startsWith('__u8__') ? s : `__u8__${Buffer.from(s, 'utf8').toString('base64url')}`)
let admin
const keyOf = (room, name) => `skills/${TENANT}/${room}/${seg(name)}`
async function storeInRoom(room, name, body) {
  admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin
  const { error } = await admin.storage.from('files').upload(keyOf(room, name), Buffer.from(body), { upsert: true, contentType: 'text/markdown' })
  if (error) throw new Error(`storage: ${error.message}`)
}
function writeLocal(room, name, body) {
  const at = path.join(WORKSPACE, '.bpmn', room, name)
  fs.mkdirSync(path.dirname(at), { recursive: true })
  fs.writeFileSync(at, body)
}

let S, host, GARAM, HAYUN, MAIN
async function photo(page, testInfo, name) {
  fs.mkdirSync(SHOTS, { recursive: true })
  const file = path.join(SHOTS, `${name}.png`)
  await page.screenshot({ path: file })
  await testInfo.attach(name, { path: file, contentType: 'image/png' })
}
async function open(browser, who, opts = DESK, { dark = false } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, d]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgl-lang', 'ko')
    if (d) localStorage.setItem('pgpt-pro-theme', 'dark')
  }, [JSON.stringify(who.session), dark])
  const page = await ctx.newPage()
  page.errors = []
  page.on('pageerror', (e) => page.errors.push(String(e?.message || e)))
  page.opens = []
  page.on('request', (r) => { if (/\/open-file(\?|$)/.test(r.url())) page.opens.push(new URL(r.url()).search) })
  page.alerts = []
  page.on('dialog', (d) => { page.alerts.push(d.message()); d.accept().catch(() => {}) })
  return page
}
// a fresh main chat: the request, the answer and the report card the agent left (no address — the editor's publish failed at the turn's end)
async function seed(name) {
  await S.q('delete from pro_messages where thread_id=$1', [MAIN])
  let t = Date.now() - 4000
  const add = async (role, kind, content) => (await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,$2,$3,$4, to_timestamp($5/1000.0)) returning *`,
    [MAIN, role, kind, content, t += 1000]))[0]
  await add('user', 'text', { text: '가나정밀 협력사 납기 지연 원인을 조사해서 보고서로 정리해 줘' })
  await add('agent', 'text', { text: `조사한 내용을 「${name}」로 정리했어요.` })
  return add('agent', 'file', { name, path: `/workspace/.bpmn/${MAIN}/${name}`, ext: 'md' })
}
const cardIn = (page, name) => page.locator(`[data-test="file-card"][data-file="${name}"]`).first()
async function toChat(page) {
  await page.goto('/chat')
  await page.locator('button, a').filter({ hasText: /^채팅$/ }).first().click().catch(() => {})
}
// the sheet has come in (its opening veil gone, the slide-in over) before a photo
async function settle(page) {
  await expect(page.locator('[data-testid="oef-opening"]')).toHaveCount(0, { timeout: 30_000 })
  await page.waitForTimeout(1200)
}
const publicCopies = async () => (await S.q(`select count(*)::int as n from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`pgpt-pro/${GARAM.id}/`]))[0].n

test.beforeAll(async () => {
  test.setTimeout(600_000)
  host = await startOfficeHost({ from: 5440 })
  S = await startStack({ tenant: TENANT, apiFrom: 8941, webFrom: 5341, officeTarget: host.url, env: {
    PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'none', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '',
    PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
  } })
  console.log(`[generated-report-handoff] BFF ${S.apiPort} · web ${S.webPort} · office ${host.port}`)
  GARAM = await S.person('pro-rt-grh-garam@uengine.org', '윤가람')
  HAYUN = await S.person('pro-rt-grh-hayun@uengine.org', '정하윤')
  for (const p of [GARAM, HAYUN]) await S.join(p)
  const threads = await S.api(GARAM.token, '/threads')
  MAIN = (threads.find?.((t) => t.kind === 'main') || threads[0] || {}).id
  if (!MAIN) {
    const [t] = await S.q(`select id from pro_threads where user_id=$1 and kind='chat' order by created_at limit 1`, [GARAM.id])
    MAIN = t.id
  }
  fs.rmSync(WORKSPACE, { recursive: true, force: true })
})
test.afterAll(async () => {
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    const keys = (await S.q(`select name from storage.objects where bucket_id='files' and (starts_with(name, $1) or starts_with(name, $2) or starts_with(name, $3))`,
      [`skills/${TENANT}/`, `pgpt-pro/${GARAM?.id}/`, `pgpt-pro/${HAYUN?.id}/`]).catch(() => [])).map((r) => r.name)
    if (keys.length) { admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin; await admin.storage.from('files').remove(keys).catch(() => {}) }
    fs.rmSync(WORKSPACE, { recursive: true, force: true })
    for (const p of [GARAM, HAYUN].filter(Boolean)) {
      await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
      await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, p.id]).catch(() => {})
      await S.q('delete from pro_profile where user_id=$1', [p.id]).catch(() => {})
    }
    await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
    await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
    await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
    await S.stop()
  }
  if (host) await host.stop()
})

test('F-GR-01 PC: 이 서버의 작업 공간에 있는 보고서는 원래대로 그 대화의 작업실에서 연다', async ({ browser }, testInfo) => {
  const name = '협력사 납기 조사 보고서.md'
  writeLocal(MAIN, name, REPORT('협력사 납기 조사 보고서'))
  const card = await seed(name)
  const page = await open(browser, GARAM)
  await toChat(page)
  const c = cardIn(page, name)
  await expect(c).toBeVisible({ timeout: 30_000 })
  await expect(c).toContainText('눌러서 열기')
  await photo(page, testInfo, 'grh-f01-pc-card')
  await c.click()
  await expect(page).toHaveURL(new RegExp(`/workroom/chat/${MAIN}\\?open=`), { timeout: 20_000 })
  await expect(page.locator('[data-test="workroom-error"]')).toHaveCount(0)
  await expect(page.getByText('금형 교체 대기와 검사 일정 겹침').first()).toBeVisible({ timeout: 20_000 })
  await photo(page, testInfo, 'grh-f01-pc-workroom')
  expect(page.opens).toEqual(['?preferRoom=1'])
  // the card keeps no address (nothing was published for this opening)
  const [row] = await S.q('select content from pro_messages where id=$1', [card.id])
  expect(row.content.url).toBeUndefined()
  expect(await publicCopies()).toBe(0)
  expect(page.errors).toEqual([])
  await page.context().close()
  fs.rmSync(path.join(WORKSPACE, '.bpmn', MAIN), { recursive: true, force: true })
})

test('F-GR-02 PC: 저장소에만 있는 보고서는 「보기 전용」 이음오피스로 그 내용이 열리고, 주소는 카드에 남지 않는다', async ({ browser }, testInfo) => {
  const name = '협력사 납기 조사 보고서.md'
  await storeInRoom(MAIN, name, REPORT('협력사 납기 조사 보고서'))
  const card = await seed(name)
  const page = await open(browser, GARAM)
  const answers = []
  page.on('response', async (r) => { if (/\/open-file(\?|$)/.test(r.url())) answers.push({ status: r.status(), body: await r.json().catch(() => null) }) })
  await toChat(page)
  const c = cardIn(page, name)
  await expect(c).toBeVisible({ timeout: 30_000 })
  await photo(page, testInfo, 'grh-f02-pc-card')
  await c.click()
  const sheet = page.locator('[data-test="office-sheet"]')
  await expect(sheet).toBeVisible({ timeout: 30_000 })
  await expect(sheet.locator('.badge.ro')).toHaveText('보기 전용')
  await expect(sheet.getByTestId('oef-name')).toHaveText(name)
  const frame = page.frameLocator('[data-test="office-sheet"] iframe').first()
  await expect(frame.getByText('금형 교체 대기와 검사 일정 겹침').first()).toBeVisible({ timeout: 60_000 })
  await expect(page).not.toHaveURL(/\/workroom\//)
  await settle(page)
  await photo(page, testInfo, 'grh-f02-pc-readonly')
  expect(page.opens).toEqual(['?preferRoom=1'])
  expect(answers[0].status).toBe(200)
  expect(answers[0].body.roomPreview).toBe(true)
  expect(answers[0].body.url).toMatch(/\/storage\/v1\/object\/sign\/files\//)
  const src = await page.locator('[data-test="office-sheet"] iframe').first().getAttribute('src')
  expect(src).toContain('readonly=1')
  // the signed address lives only in this opening: not on the card, and no public copy was made
  const [row] = await S.q('select content from pro_messages where id=$1', [card.id])
  expect(row.content.url).toBeUndefined()
  expect(await publicCopies()).toBe(0)
  expect(page.alerts).toEqual([])
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-GR-03 PC: 어디에도 없는 보고서는 열었다고 하지 않고 까닭을 말한다 — 다른 사람은 그 카드를 열 수 없다', async ({ browser }, testInfo) => {
  const name = '지난주 납기 메모.md'
  const card = await seed(name)
  // someone else's card: 404 before any storage read
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/messages/${card.id}/open-file?preferRoom=1`, { method: 'POST', headers: { Authorization: `Bearer ${HAYUN.token}` } })
  expect(r.status).toBe(404)
  const page = await open(browser, GARAM)
  await toChat(page)
  const c = cardIn(page, name)
  await expect(c).toBeVisible({ timeout: 30_000 })
  await c.click()
  await expect.poll(() => page.alerts.length, { timeout: 20_000 }).toBe(1)
  expect(page.alerts[0]).toBe('파일을 열지 못했어요. 파일이 작업 공간에 더 이상 없어요.')
  await expect(page).not.toHaveURL(/\/workroom\//)
  await expect(page.locator('[data-test="office-sheet"]')).toHaveCount(0)
  // what the alert said, on the page for the photo (a native alert is not in a screenshot)
  await page.evaluate((t) => { const d = document.createElement('div'); d.id = '__said'; d.textContent = `알림: ${t}`; d.style.cssText = 'position:fixed;left:50%;top:12px;transform:translateX(-50%);z-index:99999;padding:10px 18px;border-radius:12px;background:#222;color:#fff;font:600 14px sans-serif'; document.body.appendChild(d) }, page.alerts[0])
  await photo(page, testInfo, 'grh-f03-pc-missing')
  const [row] = await S.q('select content from pro_messages where id=$1', [card.id])
  expect(row.content.url).toBeUndefined()
  expect(page.errors).toEqual([])
  await page.context().close()
})

for (const dark of [false, true]) {
  test(`F-GR-04 휴대폰 390${dark ? ' 밤' : ''}: 저장소에만 있는 보고서가 「보기 전용」으로 열리고 넘치지 않는다`, async ({ browser }, testInfo) => {
    const name = '협력사 납기 조사 보고서.md'
    await storeInRoom(MAIN, name, REPORT('협력사 납기 조사 보고서'))
    await seed(name)
    const page = await open(browser, GARAM, PHONE, { dark })
    await toChat(page)
    const c = cardIn(page, name)
    await expect(c).toBeVisible({ timeout: 30_000 })
    await c.scrollIntoViewIfNeeded()
    await photo(page, testInfo, `grh-f04-phone${dark ? '-dark' : ''}-card`)
    await c.click()
    const sheet = page.locator('[data-test="office-sheet"]')
    await expect(sheet).toBeVisible({ timeout: 30_000 })
    await expect(sheet.locator('.badge.ro')).toHaveText('보기 전용')
    const frame = page.frameLocator('[data-test="office-sheet"] iframe').first()
    await expect(frame.getByText('금형 교체 대기와 검사 일정 겹침').first()).toBeVisible({ timeout: 60_000 })
    const box = await sheet.locator('[data-test="office-sheet-panel"]').boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(-1)
    expect(box.x + box.width).toBeLessThanOrEqual(391)
    await settle(page)
    await photo(page, testInfo, `grh-f04-phone${dark ? '-dark' : ''}-readonly`)
    expect(page.alerts).toEqual([])
    expect(page.errors).toEqual([])
    await page.context().close()
  })
}
