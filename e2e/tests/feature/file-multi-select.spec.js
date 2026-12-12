// 파일 여러 개 고르기 — 고른 파일로 새 프로젝트 · 다른 프로젝트로 보내기 · 팀원에게 공유 · 내려받기, 파일 메뉴의 「프로젝트로 시작」
// (change openspec/changes/file-multi-select, spec specs/file-multi-select · chat-to-project). 2026-12-11 휴대폰 녹화: 「이 몇 개를 내가 선택해가지고
// 요것만 가지고 새로운 프로젝트를 시작하고 싶을 수가 있어 … 여러 개를 선택한 다음에 이걸 길게 다시 눌러가지고 프로젝트로 전송한다든지 새 프로젝트로 하기,
// 팀원에게 보내는다든지」 · 「얘는 … 프로젝트로 시작이 나오는데 파일은 왜 이게 안 나오는 건지」.
//   F-FMS-01 휴대폰 390: 길게 누르면 메뉴 그대로 · 「여러 개 고르기」 → 체크 · 띠, 메뉴를 그냥 닫으면 고르지 않음
//   F-FMS-02 PC 1280: 포인터를 올리면 체크 칸 · 누르면 고르기 · Shift 범위
//   F-FMS-03 휴대폰: 더하기 · 빼기 · aria-pressed · 상태 글
//   F-FMS-04 휴대폰 밤: 고른 카드를 다시 길게 누르면 묶음 메뉴 · 안 고른 카드는 먼저 골라짐
//   F-FMS-05 휴대폰 360 · 390(밝은 · 밤) · PC 1280: 띠 배치 · 글자 · 옆 스크롤 없음 · 맨 아래 카드 · 하나 남으면 「⋯」
//   F-FMS-06 휴대폰: 산출물 상자에서 고르기 · 띠를 눌러도 상자 유지 · 「팀원에게 공유」
//   F-FMS-07 끝내기: 뒤로 가기(주소 그대로 · 입력창 글 그대로) · × 뒤의 뒤로 가기 · Esc · 탭 옮기기
//   F-FMS-08 휴대폰: 두 파일로 「새 프로젝트로」 → 카드(가져갈 파일) · 같은 묶음은 같은 카드 · 만들기 → 사본 2개
//   F-FMS-09 PC: 파일 메뉴의 「프로젝트로 시작」
//   F-FMS-10 PC: 「프로젝트로 보내기」 — 함께 보는 사람 확인 · 칩 · 다시 보내면 「이미 있어요」 · 정하윤도 연다
//   F-FMS-11 PC: 「내려받기」(zip) · 비공개가 섞인 「팀원에게 공유」
// 자기 스택(lib/localStack.js: 회사 file-multi-select 의 BFF + Vite, 빈 포트)을 띄우고 지운다. 모델 · 에이전트는 없다(닿지 않는 주소 — 카드의 이름은
// 첫 파일 이름). 파일 카드와 저장소 객체는 이 파일이 넣는다. 사람 · 회사는 지어낸 것이다(윤가람 · 정하윤, 가나정밀).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/file-multi-select.spec.js
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial', timeout: 600_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
const JSZip = createRequire(path.join(REPO, 'server/package.json'))('jszip')
const SHOTS = path.join(REPO, 'openspec/specs/file-multi-select/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
// the cases the unit test walks too (server/test/fileSend.test.js FMS-U-02)
const CASES = JSON.parse(fs.readFileSync(path.join(REPO, 'server/test/file-multi-select-cases.json'), 'utf8'))
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'file-multi-select'
let S, GARAM, HAYUN, PRJ, PLAN, MEMO, CHAT, admin
const keys = []
const ids = {}

async function call(who, method, p, body) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method, headers: { Authorization: `Bearer ${who.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text()
  let j = t
  try { j = JSON.parse(t) } catch { /* text */ }
  return { status: r.status, body: j }
}
async function put(name, data) {
  admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin
  const key = `e2e-${TENANT}/${Date.now().toString(36)}-${keys.length}.${name.split('.').pop()}`
  const { error } = await admin.storage.from('files').upload(key, Buffer.from(data), { upsert: true, contentType: 'application/octet-stream' })
  if (error) throw error
  keys.push(key)
  return `${(await import(path.join(REPO, 'server/config.js'))).config.supabaseUrl}/storage/v1/object/public/files/${key}`
}
let tick = 0
async function msg(threadId, role, kind, content) {
  const [r] = await S.q(`insert into pro_messages (thread_id, role, kind, content, created_at) values ($1,$2,$3,$4, now() - make_interval(secs => $5)) returning id`, [threadId, role, kind, content, 3600 - (tick++) * 2])
  return r.id
}
const FILES = { '슬라이드_요약.pdf': '%PDF-1.4 현금자판기 슬라이드', '오디오_요약.m4a': 'AUDIO-현금자판기', '원고.md': '# 현금자판기 부업 원고\n' }
const CHAT_FILES = { '회의록.md': '# 회의록\n', '견적서_가나정밀.md': '# 견적서\n', '일정표.md': '# 일정표\n', '체크리스트.md': '# 체크리스트\n' }

test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: 8870, webFrom: 5270, env: {
    PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE,
    PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_PROJECT_OFFERS_PER_MIN: '200', PRO_FILE_SEND_PER_MIN: '200',
  } })
  console.log(`[file-multi-select] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  GARAM = await again(() => S.person(`pro-fms-${TENANT}-owner@uengine.org`, '윤가람'))
  HAYUN = await again(() => S.person(`pro-fms-${TENANT}-hayun@uengine.org`, '정하윤'))
  for (const p of [GARAM, HAYUN]) await again(() => S.join(p))
  // the chat (its first thread is the person's chat): a turn's four documents (one grouped card), a mail's attachment (a private card)
  ;[CHAT] = await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','채팅') returning *`, [GARAM.id])
  await msg(CHAT.id, 'user', 'text', { text: '가나정밀 미팅 자료 정리해 줘' })
  await msg(CHAT.id, 'agent', 'text', { text: '미팅 자료 네 가지를 정리했어요.' })
  for (const [name, data] of Object.entries(CHAT_FILES)) ids[name] = await msg(CHAT.id, 'agent', 'file', { name, url: await put(name, data) })
  await msg(CHAT.id, 'user', 'text', { text: '받은 견적 첨부도 보여 줘' })
  ids['첨부_견적.pdf'] = await msg(CHAT.id, 'agent', 'file', { name: '첨부_견적.pdf', private: { key: `mail/${TENANT}/${GARAM.id}/x/0/y/attachment.pdf`, owner: GARAM.id } })
  // the project of the recording: an answer and three files
  PRJ = (await call(GARAM, 'POST', '/threads', { text: '현금자판기 부업 자료' })).body
  await msg(PRJ.id, 'user', 'text', { text: '이 영상 자료를 슬라이드와 오디오로 요약해 줘' })
  await msg(PRJ.id, 'agent', 'text', { text: '유튜브 영상으로 NotebookLM에서 한국어 슬라이드 자료와 오디오 요약을 만들었어요. 두 파일 모두 채팅에 파일 카드로 올렸어요.' })
  for (const [name, data] of Object.entries(FILES)) ids[name] = await msg(PRJ.id, 'agent', 'file', { name, url: await put(name, data) })
  // the projects to send to: 「강의 기획」 (정하윤 in it) and 「개인 메모」
  PLAN = (await call(GARAM, 'POST', '/threads', { text: '강의 기획' })).body
  MEMO = (await call(GARAM, 'POST', '/threads', { text: '개인 메모' })).body
  await S.q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [PLAN.id, HAYUN.id, GARAM.id, TENANT])
  // (the projects the files came from are older than the ones they go to — 「강의 기획」 first in the list)
  await S.q(`update pro_threads set updated_at = now() - interval '1 hour' where id=$1`, [PRJ.id])
  const w = await open(browser, GARAM, DESK)
  await w.goto(`/projects/${PRJ.id}`, { timeout: 300_000 })
  await w.locator('textarea').first().waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin
  const copies = []
  for (const p of [GARAM, HAYUN].filter(Boolean)) {
    const { data } = await admin.storage.from('files').list(`pgpt-pro/${p.id}`, { limit: 1000 }).catch(() => ({ data: [] }))
    for (const o of data || []) if (o.name && o.id) copies.push(`pgpt-pro/${p.id}/${o.name}`)
  }
  if (keys.length || copies.length) await admin.storage.from('files').remove([...keys, ...copies]).catch(() => {})
  for (const p of [GARAM, HAYUN].filter(Boolean)) {
    await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
    await S.q(`delete from context_threads where tenant_id=$1 and (user_id=$2 or user_id like $3)`, [TENANT, p.id, `${p.id}/project/%`]).catch(() => {})
    await S.q('delete from pro_profile where user_id=$1', [p.id]).catch(() => {})
  }
  await S.q('delete from pro_project_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

async function open(browser, who, opts, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, acceptDownloads: true })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    localStorage.setItem('pgl-artifact-view', 'recent')
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
const inside = async (p, loc) => { const b = await loc.boundingBox(); const w = await p.evaluate(() => window.innerWidth); expect(b.x).toBeGreaterThanOrEqual(-1); expect(b.x + b.width).toBeLessThanOrEqual(w + 1) }
async function longPress(p, el, ms = 700) {
  await el.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await calm(p)
  const b = await el.boundingBox()
  const x = b.x + Math.min(b.width / 2, 60), y = b.y + b.height / 2
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await p.waitForTimeout(ms)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach().catch(() => {})
}
const cardBtn = (p, name) => p.locator(`.filerow[data-file="${name}"] button.file, .frow[data-file="${name}"] button.file`).first()
const bar = (p) => p.locator('[data-test="pick-bar"]')
const count = (p) => p.locator('[data-test="pick-count"]')
const fileMenu = (p) => p.locator('[data-test="file-menu"]')
async function room(p, id = PRJ.id) {
  await p.goto(`/projects/${id}`)
  await expect(cardBtn(p, '원고.md')).toBeVisible({ timeout: 120_000 })
  await calm(p)
}
async function startPhone(p, name = '슬라이드_요약.pdf') {
  await longPress(p, cardBtn(p, name))
  await expect(fileMenu(p)).toBeVisible()
  await fileMenu(p).locator('[data-test="file-menu-pick"]').click()
  await expect(bar(p)).toBeVisible()
}
const pickedNames = (p) => p.locator('[data-pick-host][data-picked]').evaluateAll((els) => [...new Set(els.map((e) => e.closest('[data-file]')?.dataset.file))].sort())

test('F-FMS-01 휴대폰 390: 길게 누르면 메뉴 그대로 · 「여러 개 고르기」 → 체크 · 띠', async ({ browser }) => {
  const p = await open(browser, GARAM, PHONE)
  await room(p)
  await longPress(p, cardBtn(p, '슬라이드_요약.pdf'))
  const menu = fileMenu(p)
  await expect(menu).toBeVisible()
  await expect(menu.locator('[role="menu"] > [role="menuitem"]')).toHaveText([/^열기/, /^언급하기/, /^팀원에게 공유/, /^내려받기/, /^다른 앱으로 보내기/, /^프로젝트로 시작/, /^여러 개 고르기/])
  await expect(menu.locator('[data-test="file-menu-pick"]')).toContainText('이 파일을 고르고, 다른 파일이나 글을 눌러 더 골라요')
  for (const it of await menu.locator('[role="menuitem"]').all()) await inside(p, it)
  await shot(p, 'f-fms-01-menu-phone-390')
  // closed as it is: not picking, the card opens as before
  await menu.locator('[data-test="file-menu-close"]').click()
  await expect(menu).toHaveCount(0)
  await expect(bar(p)).toHaveCount(0)
  await expect(p.locator('[data-test="pick-mark"].on')).toHaveCount(0)
  await startPhone(p)
  await expect(count(p)).toHaveText('1개 골랐어요')
  await expect(bar(p)).toContainText('파일을 누르면 더 고르거나 빼요')
  expect(await pickedNames(p)).toEqual(['슬라이드_요약.pdf'])
  // every file shows its mark — the picked one filled
  await expect(p.locator('.filerow [data-test="pick-mark"].on')).toHaveCount(3)
  await expect(p.locator('.filerow [data-test="pick-mark"][data-picked]')).toHaveCount(1)
  // the composer is put away (kept), the bar in its place
  await expect(p.locator('.composer textarea')).toBeHidden()
  await noSideScroll(p)
  await shot(p, 'f-fms-01-picking-phone-390')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FMS-02 PC 1280: 포인터를 올리면 체크 칸 · 누르면 고르기 · Shift 범위', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK)
  await room(p)
  const md = cardBtn(p, '원고.md')
  const mark = md.locator('[data-test="pick-mark"]')
  await p.mouse.move(5, 5)
  await expect(mark).toBeHidden()
  await md.hover()
  await expect(mark).toBeVisible()
  await shot(p, 'f-fms-02-hover-1280')
  await mark.click()
  await expect(bar(p)).toBeVisible()
  await expect(count(p)).toHaveText('1개 골랐어요')
  // (the press on the mark did not open the file)
  await expect(p.locator('[data-test="office-sheet"], .officesheet')).toHaveCount(0)
  await cardBtn(p, '슬라이드_요약.pdf').click({ modifiers: ['Shift'] })
  await expect(count(p)).toHaveText('3개 골랐어요')
  expect(await pickedNames(p)).toEqual(['슬라이드_요약.pdf', '오디오_요약.m4a', '원고.md'])
  await expect(md).toHaveAttribute('aria-pressed', 'true')
  await shot(p, 'f-fms-02-range-1280')
  await p.keyboard.press('Escape')
  await expect(bar(p)).toHaveCount(0)
  await expect(md).not.toHaveAttribute('aria-pressed', /.*/)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FMS-03 · F-FMS-04 휴대폰: 더하기 · 빼기 · 다시 길게 누르면 묶음 메뉴(밤)', async ({ browser }) => {
  const p = await open(browser, GARAM, PHONE, { theme: 'dark' })
  await room(p)
  await startPhone(p)
  // a tap adds (the file does not open), a tap again takes it out
  await cardBtn(p, '오디오_요약.m4a').tap()
  await expect(count(p)).toHaveText('2개 골랐어요')
  await cardBtn(p, '슬라이드_요약.pdf').tap()
  await expect(count(p)).toHaveText('1개 골랐어요')
  await expect(cardBtn(p, '오디오_요약.m4a')).toHaveAttribute('aria-pressed', 'true')
  await expect(cardBtn(p, '슬라이드_요약.pdf')).toHaveAttribute('aria-pressed', 'false')
  await expect(count(p)).toHaveAttribute('role', 'status')
  await cardBtn(p, '슬라이드_요약.pdf').tap()
  await expect(count(p)).toHaveText('2개 골랐어요')
  // held again: the picked files' menu, not the file's
  await longPress(p, cardBtn(p, '오디오_요약.m4a'))
  const menu = p.locator('[data-test="pick-menu"]')
  await expect(menu).toBeVisible()
  await expect(fileMenu(p)).toHaveCount(0)
  await expect(menu.locator('h2')).toHaveText('고른 파일 2개')
  await expect(menu.locator('[role="menuitem"]')).toHaveText([/^새 프로젝트로 시작/, /^프로젝트로 보내기/, /^팀원에게 공유/, /^내려받기/, /^고르기 끝내기/])
  for (const it of await menu.locator('[role="menuitem"]').all()) await inside(p, it)
  await shot(p, 'f-fms-04-bulk-menu-phone-390-dark')
  await menu.locator('[data-test="pick-menu-close"]').click()
  // held on one not picked: picked first
  await longPress(p, cardBtn(p, '원고.md'))
  await expect(menu.locator('h2')).toHaveText('고른 파일 3개')
  await menu.locator('[data-test="pick-menu-stop"]').click()
  await expect(bar(p)).toHaveCount(0)
  await expect(p.locator('.composer textarea')).toBeVisible()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FMS-05 띠 배치(사례 JSON bars): 휴대폰 360 · 390(밝은 · 밤) · PC 1280 · 하나 남으면 「⋯」', async ({ browser }) => {
  for (const c of CASES.bars) {
    const opts = c.touch ? { ...PHONE, viewport: { width: c.w, height: c.h } } : { ...DESK, viewport: { width: c.w, height: c.h } }
    const tag = c.id, theme = c.theme
    const p = await open(browser, GARAM, opts, { theme })
    await room(p)
    if (opts.hasTouch) {
      await startPhone(p)
      await cardBtn(p, '원고.md').tap()
    } else {
      await cardBtn(p, '원고.md').hover()
      await cardBtn(p, '원고.md').locator('[data-test="pick-mark"]').click()
      await cardBtn(p, '슬라이드_요약.pdf').click()
    }
    await expect(count(p)).toHaveText('2개 골랐어요')
    const b = bar(p)
    for (const t of ['pick-new-project', 'pick-to-project', 'pick-share', 'pick-download']) {
      const a = b.locator(`[data-test="${t}"]`)
      await inside(p, a)
      // (its words whole: not cut, not over the next)
      expect(await a.evaluate((e) => { const s = e.querySelector('span'); return s.scrollWidth <= s.clientWidth + 1 })).toBe(true)
    }
    await noSideScroll(p)
    // the bar is where the composer was: the last card ends above it
    const last = await p.locator('.filerow').last().boundingBox()
    const bb = await b.boundingBox()
    await p.evaluate(() => { const s = document.querySelector('.msgs'); s.scrollTop = s.scrollHeight })
    await calm(p)
    expect((await p.locator('.filerow').last().boundingBox()).y + last.height).toBeLessThanOrEqual((await b.boundingBox()).y + 1)
    // its rows: a phone's two (×, how many, ⋯ — then the four actions), one on a wide screen
    const tops = await b.evaluate((e) => [e.querySelector('.top').getBoundingClientRect().top, e.querySelector('.acts').getBoundingClientRect().top])
    expect(Math.abs(tops[1] - tops[0]) > 20 ? 2 : 1, `${c.id} rows`).toBe(c.rows)
    if (!opts.hasTouch) expect(bb.height).toBeLessThan(90)
    await shot(p, `f-fms-05-bar-${tag}`)
    // one left: its own menu from the bar
    await (opts.hasTouch ? cardBtn(p, '원고.md').tap() : cardBtn(p, '원고.md').click())
    await expect(count(p)).toHaveText('1개 골랐어요')
    await b.locator('[data-test="pick-more"]').click()
    await expect(fileMenu(p)).toBeVisible()
    await expect(fileMenu(p).locator('.sub')).toHaveText('슬라이드_요약.pdf')
    await expect(fileMenu(p).locator('[data-test="file-menu-pick"]')).toHaveCount(0)
    await fileMenu(p).locator('[data-test="file-menu-close"]').click()
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-FMS-06 휴대폰: 산출물 상자에서 고르기 · 띠를 눌러도 상자 유지 · 「팀원에게 공유」', async ({ browser }) => {
  const p = await open(browser, GARAM, PHONE)
  await room(p)
  await p.locator('[data-test="pile"]').click({ force: true })
  const box = p.locator('[data-test="pile-box"]')
  await expect(box).toBeVisible()
  const tile = (name) => box.locator(`[data-test="pile-item"][data-file="${name}"] button.cell`)
  await longPress(p, tile('원고.md'))
  await fileMenu(p).locator('[data-test="file-menu-pick"]').click()
  await expect(bar(p)).toBeVisible()
  await expect(box).toBeVisible()
  await tile('슬라이드_요약.pdf').tap()
  await expect(count(p)).toHaveText('2개 골랐어요')
  await expect(tile('원고.md')).toHaveAttribute('aria-pressed', 'true')
  // (the same file in the chat behind is picked too)
  await expect(p.locator('.filerow[data-file="원고.md"] [data-test="pick-mark"][data-picked]')).toHaveCount(1)
  // pressing the bar keeps the box
  await count(p).tap()
  await expect(box).toBeVisible()
  await shot(p, 'f-fms-06-box-phone-390')
  await bar(p).locator('[data-test="pick-share"]').tap()
  await expect(box).toHaveCount(0)
  const share = p.getByRole('dialog', { name: '팀원에게 공유' })
  await expect(share).toBeVisible()
  await expect(share.locator('p.files')).toHaveText(/원고\.md/)
  await expect(share.locator('p.files')).toHaveText(/슬라이드_요약\.pdf/)
  await expect(bar(p)).toHaveCount(0)
  await shot(p, 'f-fms-06-share-phone-390')
  await share.getByRole('button', { name: '닫기' }).click()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FMS-07 끝내기: 뒤로 가기 · × 뒤의 뒤로 가기 · Esc · 탭 옮기기', async ({ browser }) => {
  const p = await open(browser, GARAM, PHONE)
  await p.goto('/chat')
  await room(p)
  const ta = p.locator('.composer textarea')
  await ta.fill('이 자료로 정리해 줘')
  await startPhone(p)
  await cardBtn(p, '원고.md').tap()
  const url = p.url()
  await p.goBack()
  await expect(bar(p)).toHaveCount(0)
  expect(p.url()).toBe(url)
  await expect(ta).toBeVisible()
  await expect(ta).toHaveValue('이 자료로 정리해 줘')
  await expect(p.locator('[data-test="pick-mark"].on')).toHaveCount(0)
  // ended with ×: one back goes to the page before (not a back that does nothing)
  await startPhone(p)
  await bar(p).locator('[data-test="pick-close"]').tap()
  await expect(bar(p)).toHaveCount(0)
  await p.waitForTimeout(400)
  await p.goBack()
  await expect(p).toHaveURL(/\/chat$/)
  await p.context().close()
  // a computer: Esc; another tab
  const d = await open(browser, GARAM, DESK)
  await room(d)
  await cardBtn(d, '원고.md').hover()
  await cardBtn(d, '원고.md').locator('[data-test="pick-mark"]').click()
  await expect(bar(d)).toBeVisible()
  await d.keyboard.press('Escape')
  await expect(bar(d)).toHaveCount(0)
  await cardBtn(d, '원고.md').hover()
  await cardBtn(d, '원고.md').locator('[data-test="pick-mark"]').click()
  await expect(bar(d)).toBeVisible()
  await d.goto(`/projects/${MEMO.id}`)
  await expect(bar(d)).toHaveCount(0)
  expect(d.errors).toEqual([])
  await d.context().close()
})

test('F-FMS-08 휴대폰: 두 파일로 「새 프로젝트로」 → 카드 · 같은 묶음은 같은 카드 · 만들기 → 사본', async ({ browser }) => {
  const p = await open(browser, GARAM, PHONE)
  await room(p)
  await startPhone(p)
  await cardBtn(p, '오디오_요약.m4a').tap()
  await bar(p).locator('[data-test="pick-new-project"]').tap()
  const offer = p.locator('[data-test="project-offer"][data-state="offered"]').last()
  await expect(offer).toBeVisible({ timeout: 60_000 })
  await expect(bar(p)).toHaveCount(0)
  await expect(offer.locator('[data-test="offer-files"]')).toContainText('슬라이드_요약.pdf')
  await expect(offer.locator('[data-test="offer-files"]')).toContainText('오디오_요약.m4a')
  await expect(offer.locator('[data-test="offer-files"]')).toContainText('사본으로 들어가요 · 원래 파일은 그대로예요')
  await expect(offer.locator('[data-test="offer-doc"]')).toHaveCount(0)
  await offer.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await shot(p, 'f-fms-08-card-phone-390')
  const first = await offer.evaluate((e) => e.closest('.row')?.dataset.id)
  // the same two again (before 「만들기」): the same card
  await startPhone(p, '오디오_요약.m4a')
  await cardBtn(p, '슬라이드_요약.pdf').tap()
  await bar(p).locator('[data-test="pick-new-project"]').tap()
  await expect(bar(p)).toHaveCount(0)
  await expect(p.locator('[data-test="project-offer"]')).toHaveCount(1)
  expect(await p.locator('[data-test="project-offer"]').evaluate((e) => e.closest('.row')?.dataset.id)).toBe(first)
  await offer.locator('[data-test="offer-title"]').fill('현금자판기 강의 영상')
  await offer.locator('[data-test="offer-make"]').tap()
  const done = p.locator('[data-test="offer-made"]')
  await expect(done).toBeVisible({ timeout: 60_000 })
  await expect(p.locator('[data-test="offer-files-made"]')).toHaveText('파일 2개를 담았어요')
  await done.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await shot(p, 'f-fms-08-made-phone-390')
  const pid = await done.getAttribute('data-project')
  const copies = await S.q(`select content from pro_messages where thread_id=$1 and kind='file'`, [pid])
  expect(copies.map((c) => c.content.name).sort()).toEqual(['슬라이드_요약.pdf', '오디오_요약.m4a'])
  for (const c of copies) {
    expect(await (await fetch(c.content.url)).text()).toBe(FILES[c.content.name])
    expect([ids['슬라이드_요약.pdf'], ids['오디오_요약.m4a']]).toContain(c.content.fromChat.messageId)
  }
  // the originals stay
  expect((await S.q(`select count(*)::int n from pro_messages where thread_id=$1 and kind='file'`, [PRJ.id]))[0].n).toBe(3)
  await done.locator('[data-test="offer-open"]').tap()
  await expect(cardBtn(p, '오디오_요약.m4a')).toBeVisible({ timeout: 60_000 })
  await shot(p, 'f-fms-08-project-phone-390')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FMS-09 PC: 파일 메뉴의 「프로젝트로 시작」', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK)
  await room(p)
  await cardBtn(p, '원고.md').click({ button: 'right' })
  const menu = fileMenu(p)
  await expect(menu).toBeVisible()
  const item = menu.locator('[data-test="file-menu-project"]')
  await expect(item).toContainText('이 파일을 담아 새 프로젝트를 만들어요')
  await shot(p, 'f-fms-09-menu-1280')
  await item.click()
  await expect(menu).toHaveCount(0, { timeout: 60_000 })
  const offer = p.locator('[data-test="project-offer"][data-state="offered"]').last()
  await expect(offer).toBeVisible()
  await expect(offer.locator('[data-test="offer-files"]')).toContainText('원고.md')
  await expect(offer.locator('[data-test="offer-title"]')).toHaveValue('원고')
  await shot(p, 'f-fms-09-card-1280')
  await offer.locator('[data-test="offer-no"]').click()
  await expect(p.locator('[data-test="project-offer"][data-state="declined"]').last()).toBeVisible()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FMS-10 PC: 「프로젝트로 보내기」 — 함께 보는 사람 확인 · 칩 · 다시 보내면 이미 있어요 · 정하윤도 본다', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK)
  await p.goto('/chat')
  // (the turn's four documents are one grouped card: its rows are picked as the cards are)
  const row = (name) => p.locator(`.frow[data-file="${name}"] button.file`)
  await expect(row('회의록.md')).toBeVisible({ timeout: 120_000 })
  await calm(p)
  await row('회의록.md').hover()
  await row('회의록.md').locator('[data-test="pick-mark"]').click()
  await row('견적서_가나정밀.md').click()
  await expect(count(p)).toHaveText('2개 골랐어요')
  await bar(p).locator('[data-test="pick-to-project"]').click()
  const sheet = p.locator('[data-test="send-project"]')
  await expect(sheet).toBeVisible()
  const opts = sheet.locator('[data-test="send-project-option"]')
  await expect(opts.first()).toBeVisible()
  await expect(sheet.locator(`[data-test="send-project-option"][data-project="${PLAN.id}"]`)).toContainText('함께 보는 사람 1명')
  await expect(sheet.locator(`[data-test="send-project-option"][data-project="${MEMO.id}"]`)).toContainText('나만 보는 프로젝트')
  await shot(p, 'f-fms-10-pick-1280')
  await sheet.locator(`[data-test="send-project-option"][data-project="${PLAN.id}"]`).click()
  await expect(sheet.locator('[data-test="send-project-head"]')).toHaveText('「강의 기획」으로 파일 2개를 보내요')
  await expect(sheet.locator('[data-test="send-project-people"]')).toContainText('정하윤')
  await expect(sheet.locator('[data-test="send-project-people"]')).toContainText('이 사람들도 이 파일을 보게 돼요')
  await expect(sheet.locator('[data-test="send-project-go"]')).toBeDisabled()
  await sheet.locator('[data-test="send-project-ok"]').check()
  await shot(p, 'f-fms-10-confirm-1280')
  await sheet.locator('[data-test="send-project-go"]').click()
  await expect(sheet).toHaveCount(0)
  await expect(p.locator('[data-testid="chat-notice"]')).toHaveText('「강의 기획」 프로젝트로 파일 2개를 보냈어요')
  await expect(bar(p)).toHaveCount(0)
  await shot(p, 'f-fms-10-sent-1280')
  // again: nothing more, 「이미 있어요」
  await row('회의록.md').hover()
  await row('회의록.md').locator('[data-test="pick-mark"]').click()
  await row('견적서_가나정밀.md').click()
  await bar(p).locator('[data-test="pick-to-project"]').click()
  await sheet.locator(`[data-test="send-project-option"][data-project="${PLAN.id}"]`).click()
  await sheet.locator('[data-test="send-project-ok"]').check()
  await sheet.locator('[data-test="send-project-go"]').click()
  await expect(p.locator('[data-testid="chat-notice"]')).toHaveText('2개는 이미 있어요')
  // in the project: the chip and the two copies — and 정하윤 opens them
  await p.goto(`/projects/${PLAN.id}`)
  await expect(p.locator('[data-test="from-chat"]')).toContainText('채팅에서 파일 2개를 가져왔어요')
  await expect(cardBtn(p, '회의록.md')).toBeVisible()
  await expect(cardBtn(p, '견적서_가나정밀.md')).toBeVisible()
  await shot(p, 'f-fms-10-project-1280')
  const copies = await S.q(`select content from pro_messages where thread_id=$1 and kind='file'`, [PLAN.id])
  expect(copies.length).toBe(2)
  for (const c of copies) expect(await (await fetch(c.content.url)).text()).toBe(CHAT_FILES[c.content.name])
  // 정하윤 (in the project) reads them in its room — the room's messages as her page gets them
  const seen = await call(HAYUN, 'GET', `/threads/${PLAN.id}/messages`)
  expect(seen.status).toBe(200)
  expect(seen.body.filter((m) => m.kind === 'file').map((m) => m.content.name).sort()).toEqual(['견적서_가나정밀.md', '회의록.md'])
  // (HTTP: without the tick, 409 with who; another's project, 404)
  const no = await call(GARAM, 'POST', '/files/to-project', { ids: [ids['일정표.md']], project: PLAN.id })
  expect(no.status).toBe(409)
  expect(no.body.code).toBe('confirm_members')
  expect(no.body.members.map((m) => m.name)).toEqual(['정하윤'])
  expect((await call(HAYUN, 'POST', '/files/to-project', { ids: [ids['일정표.md']], project: PLAN.id, membersOk: true })).status).toBe(404)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FMS-11 PC: 「내려받기」(zip) · 비공개가 섞인 「팀원에게 공유」', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK)
  await room(p)
  await cardBtn(p, '원고.md').hover()
  await cardBtn(p, '원고.md').locator('[data-test="pick-mark"]').click()
  await cardBtn(p, '슬라이드_요약.pdf').click({ modifiers: ['Shift'] })
  await expect(count(p)).toHaveText('3개 골랐어요')
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 120_000 }), bar(p).locator('[data-test="pick-download"]').click()])
  expect(dl.suggestedFilename()).toBe('고른 파일 3개.zip')
  const z = await JSZip.loadAsync(fs.readFileSync(await dl.path()))
  const got = {}
  for (const f of Object.values(z.files).filter((f) => !f.dir)) got[f.name] = await f.async('string')
  expect(got).toEqual(FILES)
  await expect(bar(p)).toHaveCount(0)
  await expect(p.locator('[data-testid="chat-notice"]')).toBeVisible()
  await shot(p, 'f-fms-11-download-1280')
  expect(p.context().pages().length).toBe(1)
  // the chat: a document and the mail's attachment (private) — the share takes the document only
  await p.goto('/chat')
  const row = p.locator('.frow[data-file="일정표.md"] button.file')
  await expect(row).toBeVisible({ timeout: 120_000 })
  await row.hover()
  await row.locator('[data-test="pick-mark"]').click()
  await cardBtn(p, '첨부_견적.pdf').click()
  await expect(count(p)).toHaveText('2개 골랐어요')
  await expect(bar(p).locator('[data-test="pick-new-project"]')).not.toHaveAttribute('aria-disabled', 'true')
  await bar(p).locator('[data-test="pick-share"]').click()
  const share = p.getByRole('dialog', { name: '팀원에게 공유' })
  await expect(share).toBeVisible()
  await expect(share.locator('p.files')).toHaveText('일정표.md')
  await expect(p.locator('[data-testid="chat-notice"]')).toHaveText('1개는 공유할 수 없어 뺐어요')
  await shot(p, 'f-fms-11-share-private-1280')
  await share.getByRole('button', { name: '닫기' }).click()
  // the private one alone: no project, no share — said on the buttons
  await cardBtn(p, '첨부_견적.pdf').hover()
  await cardBtn(p, '첨부_견적.pdf').locator('[data-test="pick-mark"]').click()
  for (const t of ['pick-new-project', 'pick-to-project', 'pick-share']) {
    await expect(bar(p).locator(`[data-test="${t}"]`)).toHaveAttribute('aria-disabled', 'true')
    await expect(bar(p).locator(`[data-test="${t}"]`)).toHaveAttribute('title', '비공개 파일이라 할 수 없어요')
  }
  await expect(bar(p).locator('[data-test="pick-download"]')).not.toHaveAttribute('aria-disabled', 'true')
  expect(p.errors).toEqual([])
  await p.context().close()
})
