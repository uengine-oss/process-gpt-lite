// 파일 메뉴의 「내 산출물 목록에서 삭제」 · 「내 산출물 목록에 복원」 (change openspec/changes/artifact-list-remove, 스펙 specs/chat-artifacts
// 「내 산출물 목록에서 파일을 삭제하고 복원한다」). 2026-12-22 태블릿 녹화: 「산출물을 삭제하는 버튼이 없어. 삭제하는 메뉴가 없다」.
// 지우는 것은 이 기기의 내 목록(브라우저 localStorage 의 카드 ID)뿐이다 — 대화 · 원본 파일 · 서버 행 · 다른 사람의 목록은 그대로다.
//   F-ALR-01 PC 1440(오른쪽 목록): 오른쪽 클릭 → 「내 산출물 목록에서 삭제」 → 확인 화면(취소에 초점) → 취소하면 그대로 → 확정하면 목록에서 빠지고
//            채팅 카드는 남음 → 새로고침해도 빠져 있음 → 채팅 카드의 메뉴 「내 산출물 목록에 복원」 → 같은 카드가 다시(새 행 없음)
//   F-ALR-02 같은 경로의 두 판: 최신 카드를 빼도 지난 판이 대신 나타나지 않음, 그 뒤에 만든 새 판은 보임 · 확인 단계에서 새 판이 오면 빼지 않고 까닭을 알림
//   F-ALR-03 방 · 계정 나누기: 채팅에서 뺀 파일이 프로젝트 방 · 다른 사람(정하윤)의 목록에는 그대로, 돌아오면 여전히 빠져 있음
//   F-ALR-04 저장소가 거절: 「목록 변경을 저장하지 못했어요 …」 · 목록에서 빼지 않음
//   F-ALR-05 PC 1280 밤 테마: 더미(부채꼴)의 파일을 오른쪽 클릭으로 빼고 채팅 카드에서 복원
//   F-ALR-06 휴대폰 390(밝은 · 밤) · 태블릿 1024(터치): 더미(부채꼴)의 파일을 길게 눌러 빼고, 채팅 카드를 길게 눌러 복원
//   F-ALR-08 프로젝트의 두 주제: 주제 B 에서 고친 파일을 프로젝트 전체에서 빼면 주제 A 에도 그 지난 판이 없음 · 주제 A 의 카드에서 복원하면 어디서나 돌아옴
//   F-ALR-07 (folder-menu-mention.spec.js — 그 파일의 프로젝트 · 폴더를 쓴다): 뺀 파일도 폴더 맡기기 · 폴더로 AI에게 묻기에는 그대로
// 항목은 메뉴의 맨 아래, 「지식에 정리」 다음의 가는 줄 아래에 있다(그 위 항목의 순서는 스펙 「파일 공유는 파일 메뉴에 있다」 그대로 — F-ALR-01).
// 자기 스택(lib/localStack.js: 회사 artifact-list-remove 의 BFF + Vite, 빈 포트)을 띄우고 지운다. 모델 · 에이전트는 부르지 않는다(닿지 않는 주소).
// 파일 카드와 저장소 객체는 이 파일이 넣는다. 사람 · 회사는 지어낸 것이다(윤가람 · 정하윤, 가나정밀).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run alr-e2e -- npx playwright test --project=feature tests/feature/artifact-list-remove.spec.js
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial', timeout: 600_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ channel: 'chromium', actionTimeout: 60_000, navigationTimeout: 120_000 })
const SHOTS = path.join(REPO, 'openspec/changes/artifact-list-remove/e2e')
const WIDE = { viewport: { width: 1440, height: 900 }, locale: 'ko-KR' }
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const TABLET = { viewport: { width: 1024, height: 768 }, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'artifact-list-remove'
const KEY_PREFIX = 'pgl-artifacts-removed:'
let S, GARAM, HAYUN, admin
const keys = []
const threads = {}

async function put(name, data) {
  admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin
  const key = `e2e-${TENANT}/${Date.now().toString(36)}-${keys.length}.${name.split('.').pop()}`
  const { error } = await admin.storage.from('files').upload(key, Buffer.from(data), { upsert: true, contentType: 'application/octet-stream' })
  if (error) throw error
  keys.push(key)
  return `${(await import(path.join(REPO, 'server/config.js'))).config.supabaseUrl}/storage/v1/object/public/files/${key}`
}
let tick = 0
async function msg(threadId, role, kind, content, agoSecs = null) {
  const [r] = await S.q(`insert into pro_messages (thread_id, role, kind, content, created_at) values ($1,$2,$3,$4, now() - make_interval(secs => $5)) returning id::text as id`,
    [threadId, role, kind, content, agoSecs ?? 3600 - (tick++) * 2])
  return r.id
}
const DOCS = { '납품 회의 안건.md': '# 납품 회의 안건\n\n1. 12월 납기\n', '견적 비교 초안.md': '# 견적 비교 (초안)\n', '견적 비교 최종.md': '# 견적 비교 (최종)\n', '현장 사진 목록.md': '# 현장 사진\n' }
const PLAN = '/workspace/가나정밀/납품 일정표.md'
// one person's chat, as the agent left it: an ask, an answer with four documents (one grouped card), then two editions of one file
// (the same path), each its own turn
async function seedChat(who) {
  const t = threads[who.id] || ([threads[who.id]] = await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','채팅') returning id::text as id`, [who.id]))[0]
  await S.q('delete from pro_messages where thread_id=$1', [t.id])
  const ids = {}
  await msg(t.id, 'user', 'text', { text: '다음 주 가나정밀 납품 회의 자료 정리해 줘' })
  await msg(t.id, 'agent', 'text', { text: '회의 자료를 정리했어요.' })
  for (const [name, data] of Object.entries(DOCS)) ids[name] = await msg(t.id, 'agent', 'file', { name, url: await put(name, data) })
  await msg(t.id, 'user', 'text', { text: '납품 일정표도 만들어 줘' })
  ids.plan1 = await msg(t.id, 'agent', 'file', { name: '납품 일정표.md', path: PLAN, url: await put('납품 일정표.md', '# 납품 일정표 (1판)\n') })
  await msg(t.id, 'user', 'text', { text: '2호기 납기를 하루 당겨서 다시 써 줘' })
  ids.plan2 = await msg(t.id, 'agent', 'file', { name: '납품 일정표.md', path: PLAN, url: await put('납품 일정표.md', '# 납품 일정표 (2판)\n') })
  return { thread: t.id, ids }
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: 19700, webFrom: 19712, env: {
    PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE,
    PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
  } })
  console.log(`[artifact-list-remove] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  GARAM = await again(() => S.person(`pro-rt-${TENANT}-e2e-a@uengine.org`, '윤가람'))
  HAYUN = await again(() => S.person(`pro-rt-${TENANT}-e2e-b@uengine.org`, '정하윤'))
  for (const p of [GARAM, HAYUN]) await again(() => S.join(p))
  // (a run that stopped half way left its rooms: the person's chat is their first thread — start from none)
  for (const p of [GARAM, HAYUN]) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [p.id])
    await S.q('delete from pro_threads where user_id=$1', [p.id])
  }
  await seedChat(GARAM)
  // (the first page of a fresh Vite takes a while: its dependencies)
  const w = await open(browser, GARAM, WIDE)
  await w.goto('/chat', { timeout: 300_000 })
  await w.locator('textarea').first().waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  if (keys.length) await admin?.storage.from('files').remove(keys).catch(() => {})
  for (const p of [GARAM, HAYUN].filter(Boolean)) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [p.id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
    await S.q(`delete from context_threads where tenant_id=$1 and (user_id=$2 or user_id like $3)`, [TENANT, p.id, `${p.id}/project/%`]).catch(() => {})
    await S.q('delete from pro_profile where user_id=$1', [p.id]).catch(() => {})
  }
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

// a browser signed in as `who` — the session is put in only once, so a test can sign in as another person in the same browser
// (the same localStorage) and come back
async function open(browser, who, opts, { theme = 'light', refuse = false } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th, no, prefix]) => {
    if (window.top !== window) return
    if (!localStorage.getItem('pgpt-pro-session')) localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    localStorage.setItem('pgl-artifact-view', 'recent')
    // a browser that refuses to keep this preference (a full or locked storage)
    if (no) {
      const set = Storage.prototype.setItem
      Storage.prototype.setItem = function (k, v) { if (String(k).startsWith(prefix)) throw new DOMException('quota', 'QuotaExceededError'); return set.call(this, k, v) }
    }
  }, [JSON.stringify(who.session), theme, refuse, KEY_PREFIX])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
async function longPress(p, el, ms = 750) {
  await el.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await calm(p)
  // the fan spreads out with a stagger: wait until the item stops moving and is the one under the finger
  let x, y
  for (let i = 0; i < 40; i++) {
    const a = await el.boundingBox()
    await p.waitForTimeout(150)
    const b = await el.boundingBox()
    x = b.x + Math.min(b.width / 2, 40); y = b.y + b.height / 2
    const still = a && Math.abs(a.x - b.x) < 0.5 && Math.abs(a.y - b.y) < 0.5
    const hit = await el.evaluate((e, [px, py]) => e.contains(document.elementFromPoint(px, py)), [x, y])
    if (still && hit) break
  }
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await p.waitForTimeout(ms)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach().catch(() => {})
}
const row = (p, name) => p.locator(`[data-testid="artifact-row"][data-file="${name}"]`)
const rows = (p) => p.getByTestId('artifact-row')
const count = (p) => p.getByTestId('artifact-count').first()
const card = (p, name) => p.locator(`[data-test="file-card"][data-file="${name}"]`)
const cardBtn = (p, name) => card(p, name).locator('button[data-hold-tap]').first()
const menu = (p) => p.locator('[data-test="file-menu"]')
const stored = (p) => p.evaluate((prefix) => Object.fromEntries(Object.keys(localStorage).filter((k) => k.startsWith(prefix)).map((k) => [k, localStorage.getItem(k)])), KEY_PREFIX)
const messagesOf = async (thread) => (await S.q('select count(*)::int n from pro_messages where thread_id=$1', [thread]))[0].n
async function chat(p, url = '/chat') {
  await p.goto(url)
  await expect(p.locator('textarea').first()).toBeVisible({ timeout: 60_000 })
  // (a phone opens on Home: its 「채팅」 tab)
  const first = card(p, '견적 비교 초안.md')
  await first.waitFor({ timeout: 8_000 }).catch(() => {})
  if (!(await first.isVisible())) await p.getByText('채팅', { exact: true }).first().click()
  await expect(first).toBeVisible({ timeout: 60_000 })
}

test('F-ALR-01 PC 1440: 오른쪽 목록 → 확인(취소에 초점) → 취소 · 삭제 → 새로고침해도 빠짐 → 채팅 카드에서 복원(새 행 없음)', async ({ browser }) => {
  const { thread, ids } = await seedChat(GARAM)
  const p = await open(browser, GARAM, WIDE)
  await chat(p)
  const NAME = '견적 비교 초안.md'
  await expect(p.getByTestId('artifact-list')).toBeVisible()
  // five files: four documents and the newest edition of the schedule (the older one is the same file)
  await expect(count(p)).toHaveText('5')
  await expect(row(p, '납품 일정표.md')).toHaveCount(1)
  const before = await messagesOf(thread)
  await shot(p, 'f-alr-01a-list-1440')
  await row(p, NAME).click({ button: 'right' })
  await expect(menu(p)).toBeVisible()
  const remove = menu(p).locator('[data-test="file-menu-remove"]')
  await expect(remove).toContainText('내 산출물 목록에서 삭제')
  await expect(remove).toContainText('이 기기에서만 목록에서 빼요')
  await expect(menu(p).locator('[data-test="file-menu-restore"]')).toHaveCount(0)
  // the menu's last item, under a line after 「지식에 정리」 — the items above keep their order (spec chat-artifacts 「파일 공유는 파일 메뉴에 있다」)
  await expect(menu(p).locator('[role="menu"] > [role="menuitem"] b')).toHaveText(['열기', '언급하기', '팀원에게 공유', '내려받기', '다른 앱으로 보내기', '프로젝트로 시작', '여러 개 고르기'])
  await expect(menu(p).locator('[role="menuitem"]').last()).toHaveAttribute('data-test', 'file-menu-remove')
  await expect(menu(p).locator('[data-test="file-menu-filing"] ~ [data-test="file-menu-list"]')).toHaveCount(1)
  await shot(p, 'f-alr-01b-menu-1440')
  await remove.click()
  // the confirm step: which file, what changes (only my list on this device), where to restore — the focus on 취소
  await expect(menu(p)).toHaveAttribute('data-step', 'remove')
  await expect(menu(p).locator('h2')).toHaveText('내 산출물 목록에서 삭제할까요?')
  await expect(menu(p).locator('.sub')).toHaveText(NAME)
  await expect(menu(p).locator('.removal')).toContainText('이 기기의 내 목록에서만 사라져요. 대화와 원본 파일, 다른 사람의 목록은 그대로예요.')
  await expect(menu(p).locator('.removal')).toContainText('대화의 파일 메뉴에서 다시 복원할 수 있어요.')
  await expect(menu(p).locator('[data-test="file-menu-remove-cancel"]')).toBeFocused()
  await shot(p, 'f-alr-01c-confirm-1440')
  // 취소: back to the menu, nothing changed
  await menu(p).locator('[data-test="file-menu-remove-cancel"]').click()
  await expect(menu(p)).toHaveAttribute('data-step', 'menu')
  await menu(p).locator('[data-test="file-menu-close"]').click()
  await expect(menu(p)).toHaveCount(0)
  await expect(row(p, NAME)).toHaveCount(1)
  await expect(count(p)).toHaveText('5')
  expect(await stored(p)).toEqual({})
  // 목록에서 삭제
  await row(p, NAME).click({ button: 'right' })
  await menu(p).locator('[data-test="file-menu-remove"]').click()
  await menu(p).locator('[data-test="file-menu-remove-confirm"]').click()
  await expect(menu(p)).toHaveCount(0)
  await expect(row(p, NAME)).toHaveCount(0)
  await expect(count(p)).toHaveText('4')
  // the chat keeps its card; the server keeps every row
  await expect(card(p, NAME)).toBeVisible()
  expect(await messagesOf(thread)).toBe(before)
  // what this device keeps: the card's ID under (person, room) — no name, no path
  const kept = await stored(p)
  expect(Object.keys(kept)).toEqual([KEY_PREFIX + JSON.stringify([GARAM.id, thread])])
  expect(JSON.parse(Object.values(kept)[0])).toEqual([ids[NAME]])
  expect(Object.values(kept)[0]).not.toContain('견적')
  await shot(p, 'f-alr-01d-removed-1440')
  // after a reload too
  await p.reload()
  await expect(card(p, NAME)).toBeVisible({ timeout: 60_000 })
  await expect(count(p)).toHaveText('4')
  await expect(row(p, NAME)).toHaveCount(0)
  // the chat card's menu restores it
  await cardBtn(p, NAME).click({ button: 'right' })
  await expect(menu(p)).toBeVisible()
  const restore = menu(p).locator('[data-test="file-menu-restore"]')
  await expect(restore).toContainText('내 산출물 목록에 복원')
  await expect(restore).toContainText('이 기기에서 다시 표시해요')
  await expect(menu(p).locator('[data-test="file-menu-remove"]')).toHaveCount(0)
  await expect(menu(p).locator('[role="menuitem"]').last()).toHaveAttribute('data-test', 'file-menu-restore')
  await shot(p, 'f-alr-01e-restore-menu-1440')
  await restore.click()
  await expect(menu(p)).toHaveCount(0)
  await expect(row(p, NAME)).toHaveCount(1)
  await expect(count(p)).toHaveText('5')
  expect(await stored(p)).toEqual({})
  expect(await messagesOf(thread)).toBe(before)
  await shot(p, 'f-alr-01f-restored-1440')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-ALR-02 같은 경로의 두 판: 최신 카드를 빼도 지난 판이 나타나지 않고, 그 뒤의 새 판은 보임', async ({ browser }) => {
  const { thread, ids } = await seedChat(GARAM)
  const p = await open(browser, GARAM, WIDE)
  await chat(p)
  const NAME = '납품 일정표.md'
  // both editions are cards in the chat, the list has the newest only
  await expect(card(p, NAME)).toHaveCount(2)
  await expect(row(p, NAME)).toHaveCount(1)
  await row(p, NAME).click({ button: 'right' })
  await menu(p).locator('[data-test="file-menu-remove"]').click()
  await menu(p).locator('[data-test="file-menu-remove-confirm"]').click()
  await expect(row(p, NAME)).toHaveCount(0)
  await expect(count(p)).toHaveText('4')
  // the newest card is the one kept away
  expect(JSON.parse(Object.values(await stored(p))[0])).toEqual([ids.plan2])
  await p.reload()
  await expect(card(p, NAME)).toHaveCount(2, { timeout: 60_000 })
  await expect(row(p, NAME)).toHaveCount(0)
  // the agent writes a third edition: a new card, shown
  await msg(thread, 'agent', 'file', { name: NAME, path: PLAN, url: await put(NAME, '# 납품 일정표 (3판)\n') }, 0)
  await p.reload()
  await expect(card(p, NAME)).toHaveCount(3, { timeout: 60_000 })
  await expect(row(p, NAME)).toHaveCount(1)
  await expect(count(p)).toHaveText('5')
  await shot(p, 'f-alr-02-new-edition-1440')
  // the confirm step open on this newest edition, a fourth arrives (what the server's live line brings) before 「목록에서 삭제」:
  // the card is no longer the list's file — nothing is taken out, and it says why (not the storage message)
  await row(p, NAME).click({ button: 'right' })
  await menu(p).locator('[data-test="file-menu-remove"]').click()
  await expect(menu(p).locator('[data-test="file-menu-remove-confirm"]')).toBeVisible()
  const id4 = await msg(thread, 'agent', 'file', { name: NAME, path: PLAN, url: await put(NAME, '# 납품 일정표 (4판)\n') }, 0)
  const [m4] = await S.q(`select * from pro_messages where id = $1`, [id4])
  const live = Object.fromEntries(Object.entries(m4).map(([k, v]) => [k, v instanceof Date ? v.toISOString() : v]))
  await p.evaluate((d) => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app').onEvent('message', d), live)
  await expect(card(p, NAME)).toHaveCount(4)
  await menu(p).locator('[data-test="file-menu-remove-confirm"]').click()
  await expect(menu(p).locator('[data-test="file-menu-removal-error"]')).toHaveText('그사이 목록이 바뀌어서 빼지 않았어요. 메뉴를 다시 열어 주세요.')
  expect(JSON.parse(Object.values(await stored(p))[0])).toEqual([ids.plan2])
  await shot(p, 'f-alr-02b-list-changed-1440')
  await menu(p).locator('[data-test="file-menu-close"]').click()
  await expect(row(p, NAME)).toHaveCount(1)
  await expect(count(p)).toHaveText('5')
  // the edition taken out is an older card now: not in the list, so its menu has neither item (the new edition is the list's)
  await card(p, NAME).nth(1).locator('button[data-hold-tap]').first().click({ button: 'right' })
  await expect(menu(p)).toBeVisible()
  await expect(menu(p).locator('[data-test="file-menu-restore"], [data-test="file-menu-remove"]')).toHaveCount(0)
  await menu(p).locator('[data-test="file-menu-close"]').click()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-ALR-03 방 · 계정: 채팅에서 뺀 파일이 프로젝트 방 · 정하윤의 목록에는 그대로, 돌아오면 여전히 빠짐', async ({ browser }) => {
  const NAME = '현장 사진 목록.md'
  await seedChat(GARAM)
  await seedChat(HAYUN)
  // 윤가람's project room with the same document
  const [room] = await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'project','가나정밀 납품 준비') returning id::text as id`, [GARAM.id])
  await msg(room.id, 'user', 'text', { text: '납품 준비 자료 모아 줘' })
  await msg(room.id, 'agent', 'file', { name: NAME, url: await put(NAME, '# 현장 사진\n') })
  await msg(room.id, 'agent', 'file', { name: '포장 기준.md', url: await put('포장 기준.md', '# 포장 기준\n') })
  try {
    const p = await open(browser, GARAM, WIDE)
    await chat(p)
    await row(p, NAME).click({ button: 'right' })
    await menu(p).locator('[data-test="file-menu-remove"]').click()
    await menu(p).locator('[data-test="file-menu-remove-confirm"]').click()
    await expect(row(p, NAME)).toHaveCount(0)
    // another room of the same person: its list is its own
    await p.goto(`/projects/${room.id}`)
    await expect(p.getByTestId('artifact-list')).toHaveAttribute('data-scope', 'project', { timeout: 60_000 })
    await expect(row(p, NAME)).toHaveCount(1)
    await expect(row(p, '포장 기준.md')).toHaveCount(1)
    await shot(p, 'f-alr-03a-project-room-1440')
    // another person in the same browser: 정하윤 sees all her files
    await p.evaluate((s) => localStorage.setItem('pgpt-pro-session', s), JSON.stringify(HAYUN.session))
    await chat(p)
    await expect(count(p)).toHaveText('5')
    await expect(row(p, NAME)).toHaveCount(1)
    await shot(p, 'f-alr-03b-other-person-1440')
    // back as 윤가람: still out of her chat's list
    await p.evaluate((s) => localStorage.setItem('pgpt-pro-session', s), JSON.stringify(GARAM.session))
    await chat(p)
    await expect(count(p)).toHaveText('4')
    await expect(row(p, NAME)).toHaveCount(0)
    expect(Object.keys(await stored(p))).toHaveLength(1)
    expect(p.errors).toEqual([])
    await p.context().close()
  } finally {
    await S.q('delete from pro_messages where thread_id=$1', [room.id])
    await S.q('delete from pro_threads where id=$1', [room.id])
  }
})

test('F-ALR-04 저장소가 거절하면 실패를 알리고 목록에서 빼지 않음', async ({ browser }) => {
  await seedChat(GARAM)
  const p = await open(browser, GARAM, WIDE, { refuse: true })
  await chat(p)
  const NAME = '견적 비교 최종.md'
  await row(p, NAME).click({ button: 'right' })
  await menu(p).locator('[data-test="file-menu-remove"]').click()
  await menu(p).locator('[data-test="file-menu-remove-confirm"]').click()
  await expect(menu(p).getByRole('alert')).toHaveText('목록 변경을 저장하지 못했어요. 기기 저장 공간과 파일을 확인해 주세요.')
  await expect(menu(p)).toHaveAttribute('data-step', 'remove')
  await expect(row(p, NAME)).toHaveCount(1)
  await expect(count(p)).toHaveText('5')
  await shot(p, 'f-alr-04-storage-refused-1440')
  // 취소 takes the message away
  await menu(p).locator('[data-test="file-menu-remove-cancel"]').click()
  await expect(menu(p).getByRole('alert')).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-ALR-05 PC 1280 밤 테마: 더미의 부채꼴에서 오른쪽 클릭으로 빼고 채팅 카드에서 복원', async ({ browser }) => {
  await seedChat(GARAM)
  const p = await open(browser, GARAM, DESK, { theme: 'dark' })
  await chat(p)
  await expect(p.locator('html')).toHaveAttribute('data-theme', 'dark')
  const NAME = '납품 회의 안건.md'
  // 1280 beside Home's column: the pile (no room for the list) — five files open as a fan over the chat
  await expect(p.getByTestId('artifact-list')).toHaveCount(0)
  const items = p.locator('[data-test="pile-item"]')
  const fanned = (name) => p.locator(`[data-test="pile-item"][data-file="${name}"] [data-hold-tap]`)
  const fan = async () => { if (!(await items.count())) await p.locator('[data-test="pile"]').click({ force: true }) }
  await fan()
  await expect(items).toHaveCount(5)
  await fanned(NAME).click({ button: 'right' })
  await expect(menu(p)).toBeVisible()
  await shot(p, 'f-alr-05a-pile-menu-1280-dark')
  await menu(p).locator('[data-test="file-menu-remove"]').click()
  await expect(menu(p).locator('[data-test="file-menu-remove-cancel"]')).toBeFocused()
  await shot(p, 'f-alr-05b-confirm-1280-dark')
  await menu(p).locator('[data-test="file-menu-remove-confirm"]').click()
  await expect(menu(p)).toHaveCount(0)
  await expect(p.locator('[data-test="pile"]')).toHaveAttribute('aria-label', /채팅의 산출물 4개/)
  await fan()
  await expect(items).toHaveCount(4)
  await expect(fanned(NAME)).toHaveCount(0)
  await shot(p, 'f-alr-05c-removed-1280-dark')
  // fold the fan, then the card in the chat
  await p.locator('[data-test="pile"]').click({ force: true })
  await expect(items).toHaveCount(0)
  await cardBtn(p, NAME).click({ button: 'right' })
  await menu(p).locator('[data-test="file-menu-restore"]').click()
  await expect(menu(p)).toHaveCount(0)
  await expect(p.locator('[data-test="pile"]')).toHaveAttribute('aria-label', /채팅의 산출물 5개/)
  await fan()
  await expect(items).toHaveCount(5)
  expect(p.errors).toEqual([])
  await p.context().close()
})

for (const [label, opts, theme, tag] of [['휴대폰 390', PHONE, 'light', 'phone-390'], ['휴대폰 390 밤', PHONE, 'dark', 'phone-390-dark'], ['태블릿 1024', TABLET, 'light', 'tablet-1024']]) {
  test(`F-ALR-06 ${label}: 더미에서 파일을 길게 눌러 빼고, 채팅 카드를 길게 눌러 복원`, async ({ browser }) => {
    await seedChat(GARAM)
    const p = await open(browser, GARAM, opts, { theme })
    await chat(p)
    const NAME = '견적 비교 초안.md'
    // five files: the pile opens as a fan (more open as a box — the same items)
    const items = p.locator('[data-test="pile-item"]')
    const fanned = (name) => p.locator(`[data-test="pile-item"][data-file="${name}"] [data-hold-tap]`)
    const pile = p.locator('[data-test="pile"]')
    const fan = async () => { if (!(await items.count())) await pile.tap({ force: true }) }
    await fan()
    await expect(items).toHaveCount(5)
    await longPress(p, fanned(NAME))
    await expect(menu(p)).toBeVisible()
    // the bottom item is whole in view without sliding the menu (tablet 1024×768 too: the dialog may be up to 86% of the height)
    await expect(menu(p).locator('[data-test="file-menu-remove"]')).toBeInViewport({ ratio: 1 })
    await noSideScroll(p)
    await shot(p, `f-alr-06a-hold-menu-${tag}`)
    await menu(p).locator('[data-test="file-menu-remove"]').tap()
    await expect(menu(p)).toHaveAttribute('data-step', 'remove')
    await expect(menu(p).locator('[data-test="file-menu-remove-confirm"]')).toBeInViewport()
    await noSideScroll(p)
    await shot(p, `f-alr-06b-confirm-${tag}`)
    await menu(p).locator('[data-test="file-menu-remove-confirm"]').tap()
    await expect(menu(p)).toHaveCount(0)
    await expect(pile).toHaveAttribute('aria-label', /채팅의 산출물 4개/)
    await fan()
    await expect(items).toHaveCount(4)
    await expect(fanned(NAME)).toHaveCount(0)
    await shot(p, `f-alr-06c-removed-${tag}`)
    // fold the pile, hold the card in the chat: 복원
    if (await items.count()) await pile.tap({ force: true })
    await expect(items).toHaveCount(0)
    await longPress(p, cardBtn(p, NAME))
    await expect(menu(p).locator('[data-test="file-menu-restore"]')).toBeVisible()
    await menu(p).locator('[data-test="file-menu-restore"]').tap()
    await expect(menu(p)).toHaveCount(0)
    await expect(pile).toHaveAttribute('aria-label', /채팅의 산출물 5개/)
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}

test('F-ALR-08 프로젝트의 두 주제: 주제 B 에서 고친 파일을 프로젝트에서 빼면 주제 A 에도 지난 판이 없고, 주제 A 의 카드에서 복원', async ({ browser }) => {
  const NAME = '출하 일정표.md'
  const MEMO = '포장 메모.md'
  const [room] = await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'project','가나정밀 출하 준비') returning id::text as id`, [GARAM.id])
  const stamp = Date.now().toString(36)
  const A = `alr-a-${stamp}`
  const B = `alr-b-${stamp}`
  const scope = `${GARAM.id}/project/${room.id}`
  for (const [c, title] of [[A, '출하 일정'], [B, '2호기 납기 조정']]) {
    await S.q(`insert into context_threads(tenant_id,user_id,conversation_id,title,summary,gist,kind,turns) values ($1,$2,$3,$4,'','','conversation',1)`, [TENANT, scope, c, title])
  }
  // the project's folder files (projectFile — lib/agent.js): 일정표 made in sub-topic A, changed in sub-topic B; the memo only in A
  // (an answer carries its sub-topic — the router's call, content.conv: src/projectTopics.js topicOf)
  const folderCard = async (name, text, conv) => msg(room.id, 'agent', 'file', { name, path: `/workspace/.bpmn/${room.id}/folders/f1/${name}`, projectFile: { folder: 'f1', path: name }, url: await put(name, text), conv })
  await msg(room.id, 'user', 'text', { text: '출하 일정표 만들어 줘', conv: A })
  await folderCard(NAME, '# 출하 일정표 (1판)\n', A)
  await folderCard(MEMO, '# 포장 메모\n', A)
  await msg(room.id, 'user', 'text', { text: '2호기 납기를 하루 당겨서 일정표를 고쳐 줘', conv: B })
  const b2 = await folderCard(NAME, '# 출하 일정표 (2판)\n', B)
  try {
    const p = await open(browser, GARAM, WIDE)
    const list = (scope) => expect(p.getByTestId('artifact-list')).toHaveAttribute('data-scope', scope, { timeout: 60_000 })
    await p.goto(`/projects/${room.id}`)
    await list('project')
    await expect(row(p, NAME)).toHaveCount(1)
    await expect(row(p, MEMO)).toHaveCount(1)
    // the whole project's list: the file's row is B's newest card — taken out
    await row(p, NAME).click({ button: 'right' })
    await menu(p).locator('[data-test="file-menu-remove"]').click()
    await menu(p).locator('[data-test="file-menu-remove-confirm"]').click()
    await expect(row(p, NAME)).toHaveCount(0)
    expect(JSON.parse(Object.values(await stored(p))[0])).toEqual([b2])
    // sub-topic A: its own older card of the file does not show in its place; the memo does
    await p.goto(`/projects/${room.id}/t/${A}`)
    await list('topic')
    await expect(row(p, MEMO)).toHaveCount(1)
    await expect(row(p, NAME)).toHaveCount(0)
    await shot(p, 'f-alr-08a-topic-without-file-1440')
    // A's card in its chat: 「복원」 (a file of A's list the list does not show) — it is back, in A and in the whole project
    await cardBtn(p, NAME).click({ button: 'right' })
    await expect(menu(p).locator('[data-test="file-menu-restore"]')).toBeVisible()
    await shot(p, 'f-alr-08b-topic-card-restore-1440')
    await menu(p).locator('[data-test="file-menu-restore"]').click()
    await expect(row(p, NAME)).toHaveCount(1)
    expect(await stored(p)).toEqual({})
    await p.goto(`/projects/${room.id}`)
    await list('project')
    await expect(row(p, NAME)).toHaveCount(1)
    expect(p.errors).toEqual([])
    await p.context().close()
  } finally {
    await S.q('delete from pro_messages where thread_id=$1', [room.id])
    await S.q('delete from pro_threads where id=$1', [room.id])
    await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, scope])
  }
})
