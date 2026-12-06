// 프로젝트 · 대화 지우기 — 휴지통 (스펙 openspec/specs/project-thread-delete, 서버 lib/roomTrash.js · routes/roomTrash.js, 화면 RoomTrash.vue ·
// ProjectList.vue · ThreadList.vue). 2026-12-05 사용자: 「프로젝트나 채팅 쓰레드를 삭제할 방법? Hark.com 가서 ui모방」.
//   F-PD-01 1280(밝은): 프로젝트 줄에 포인터 → 「…」 → 메뉴 「삭제」 → 확인 창(무엇이 어디로 가는지) → 「취소」는 그대로 → 「삭제」 → 목록에서 빠지고 아래 알림 →
//           「되돌리기」 → 목록으로 돌아옴
//   F-PD-02 1280(밝은): 열어 둔 프로젝트를 오른쪽 클릭으로 지우면 화면이 프로젝트 첫 화면으로 · 지운 프로젝트에는 말을 보낼 수 없음(409) · 「휴지통」에서
//           「되돌리기」 · 다시 지우고 「영구 삭제」(한 번 더 확인) → 휴지통 · DB 에서 사라짐
//   F-PD-03 휴대폰 390(밝은): 채팅의 대화 목록 → 줄을 길게 누르면 아래에서 메뉴(「프로젝트로 옮기기」 · 「삭제」) → 「삭제」 → 확인 → 그 대화와 메시지가
//           목록 · 전체 대화에서 빠짐 → 알림의 「되돌리기」 → 다시 그 대화로
//   F-PD-04 1280(어두운): 예약 작업이 결과를 쓰는 프로젝트는 확인 창에서 까닭과 함께 거절 · 예약 작업 대화에는 「…」 · 메뉴가 없음
//   F-PD-05 휴대폰 390(어두운): 프로젝트 줄을 길게 누르면 메뉴 → 지움 → 프로젝트 목록 아래 「휴지통」에 대화와 프로젝트가 최근 것부터
//   F-PD-06 휴대폰 390 · 1280: 다른 사람(윤서진)이 주인이고 정하윤이 함께하는 프로젝트(「윤서진님의 프로젝트」)의 메뉴에는 「삭제」가 없고
//           「프로젝트에서 나가기」 하나 — 길게 누르기 · 「…」 · 오른쪽 단추 · 키보드 모두 같음, 내 프로젝트는 그대로 「삭제」 → 확인 창(무엇이
//           빠지고 프로젝트는 주인에게 남음) → 「취소」는 그대로 → 「나가기」 → 열어 둔 화면은 `/projects` 로, 목록에서 빠지고 「…에서 나왔어요」,
//           프로젝트는 주인에게 그대로(PR #216 의 나가기 길 — DELETE /threads/:id/members/:me)
// 자기 스택(lib/localStack.js: 회사 thread-delete-ui 의 BFF + Vite, 빈 포트)을 띄우고 지운다. 모델 · 에이전트는 부르지 않는다(가짜 주소).
// 사람 · 회사는 지어낸 것이다(정하윤 · 윤서진, 가나정밀).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-thread-delete.spec.js
import { test, expect } from '@playwright/test'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/project-thread-delete/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'thread-delete-ui'
const sfx = crypto.randomBytes(3).toString('hex')
const CONV = { A: `pd-a-${sfx}`, B: `pd-b-${sfx}`, C: `pd-c-${sfx}` }
const TITLE = { A: '가나정밀 교육 요청 조사', B: '주간 회의록 정리', C: '견적 비교' }
const SCHED = { id: `pd-s-${sfx}`, title: '매주 월요일 매출 요약' }
const SHARED_TITLE = '연간 계약 검토'
let S, HY, MAIN, SJ, SHARED
const P = {}

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: 8871, webFrom: 5271, env: {
    PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '',
    PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
  } })
  console.log(`[thread-delete] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  HY = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '정하윤')
  await S.join(HY)
  await S.api(HY.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  ;[MAIN] = await S.api(HY.token, '/threads')
  let s = 0
  const at = () => new Date(Date.now() - 3600_000 + (s += 5) * 1000).toISOString()
  const ins = (tid, role, kind, content) => S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,$2,$3,$4,$5)`, [tid, role, kind, content, at()])
  const ctx = (k, action = 'continue') => ({ conversationId: CONV[k], action, title: TITLE[k] })
  await ins(MAIN.id, 'user', 'text', { text: '받은 메일의 1차 교육 요청을 조사해 줘' })
  await ins(MAIN.id, 'agent', 'doc', { text: '# 데이터 분석 실무 교육안\n\n요청 메일의 1차 교육(3일)을 기준으로 정리했어요.', context: ctx('A', 'new') })
  await ins(MAIN.id, 'user', 'text', { text: '이번 주 회의록 정리해 줘' })
  await ins(MAIN.id, 'agent', 'text', { text: '회의록을 정리했어요. 결정 3건, 할 일 5건이에요.', context: ctx('B', 'new') })
  await ins(MAIN.id, 'user', 'text', { text: '교육안 2일차를 더 자세히 써 줘' })
  await ins(MAIN.id, 'agent', 'text', { text: '2일차 실습을 세 단계로 나눴어요. 데이터 불러오기, 차트 만들기, 대시보드 묶기예요.', context: ctx('A') })
  await ins(MAIN.id, 'user', 'text', { text: '견적 세 곳 비교해 줘' })
  await ins(MAIN.id, 'agent', 'text', { text: '세 곳의 견적을 표로 비교했어요. 가나정밀이 가장 낮아요.', context: ctx('C', 'new') })
  for (const n of [1, 2]) await ins(MAIN.id, 'agent', 'text', { text: `${n}주차 매출 요약이에요. 지난주보다 ${n * 3}% 늘었어요.`, context: { conversationId: SCHED.id, action: 'aside', kind: 'schedule', title: SCHED.title } })
  await S.q(`insert into context_threads(tenant_id,user_id,conversation_id,title,summary,gist,kind,turns,updated_at) values ($1,$2,$3,$4,'','','schedule',2,now())`, [TENANT, HY.id, SCHED.id, SCHED.title])
  for (const k of Object.keys(CONV)) {
    await S.q(`insert into context_threads(tenant_id,user_id,conversation_id,title,summary,gist,kind,turns,updated_at) values ($1,$2,$3,$4,$5,'','conversation',2,now() - make_interval(mins => $6))`,
      [TENANT, HY.id, CONV[k], TITLE[k], `최근 요청: ${TITLE[k]}\n최근 답: …`, { A: 5, B: 30, C: 60 }[k]])
  }
  const proj = async (title, min) => (await S.q(`insert into pro_threads(user_id,kind,title,updated_at) values ($1,'project',$2,now() - make_interval(mins => $3)) returning *`, [HY.id, title, min]))[0]
  P.edu = await proj('가나정밀 1차 교육', 5)
  P.quote = await proj('견적 모음', 10)
  P.report = await proj('월간 보고', 20)
  P.old = await proj('지난 분기 정리', 30)
  await ins(P.edu.id, 'user', 'text', { text: '교육 일정 잡아 줘' })
  await ins(P.edu.id, 'agent', 'text', { text: '3월 첫 주로 잡았어요. 강사 두 명이 번갈아 맡아요.' })
  await ins(P.quote.id, 'agent', 'text', { text: '견적 세 건을 모았어요.' })
  // a scheduled task whose runs go to 「월간 보고」 (F-PD-04)
  await S.q(`insert into pro_schedules(user_id,name,cron,prompt,thread_id) values ($1,'월말 보고 정리','0 9 1 * *','보고 정리',$2)`, [HY.id, P.report.id])
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  // (F-PD-06: 윤서진's project 정하윤 was in, and what inviting made — the members' rows, the invitation's notice, the project's group room)
  await S.q('delete from pro_project_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from chats where id in (select id from chat_rooms where tenant_id=$1)', [TENANT]).catch(() => {})
  await S.q('delete from chat_rooms where tenant_id=$1', [TENANT]).catch(() => {})
  for (const who of [HY, SJ].filter(Boolean)) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [who.id]).catch(() => {})
    await S.q('delete from pro_schedules where user_id=$1', [who.id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [who.id]).catch(() => {})
  }
  if (SJ) await S.q('delete from pro_profile where user_id=$1', [SJ.id]).catch(() => {})
  await S.q('delete from context_threads where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

async function open(browser, who, opts, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
async function longPress(p, el, ms = 700) {
  let b = await el.boundingBox()
  for (let i = 0; i < 20; i++) {
    await p.waitForTimeout(120)
    const n = await el.boundingBox()
    if (n && b && Math.abs(n.y - b.y) < 1 && Math.abs(n.x - b.x) < 1) break
    b = n
  }
  const x = b.x + Math.min(b.width / 2, 80), y = b.y + b.height / 2
  await expect.poll(() => el.evaluate((node, [px, py]) => node.contains(document.elementFromPoint(px, py)), [x, y]), { timeout: 5000 }).toBe(true)
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await p.waitForTimeout(ms)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach().catch(() => {})
}
const plist = (p) => p.locator('aside.plist')
const projectRow = (p, id) => plist(p).locator('.rowwrap').filter({ has: p.locator(`[data-project="${id}"]`) })
const menu = (p) => p.getByTestId('row-menu')
const confirmSheet = (p) => p.getByTestId('trash-confirm')
const toast = (p) => p.getByTestId('trash-undo')
const tlist = (p) => p.getByTestId('thread-list')
const kindOf = async (id) => (await S.q('select kind from pro_threads where id=$1', [id]))[0]?.kind || null
const projectIds = async () => (await S.api(HY.token, '/threads?kind=project')).map((t) => t.id)
const chatConvs = async () => (await S.api(HY.token, '/conversations')).map((c) => c.id)

test('F-PD-01 1280: 프로젝트 줄의 「…」 → 「삭제」 → 확인 → 목록에서 빠짐 → 「되돌리기」', async ({ browser }) => {
  const p = await open(browser, HY, DESK)
  await p.goto('/projects')
  const row = projectRow(p, P.quote.id)
  await expect(row).toBeVisible({ timeout: 30000 })
  // 「…」 shows when the pointer is on the row
  const more = row.getByTestId('project-more')
  expect(Number(await more.evaluate((el) => getComputedStyle(el).opacity))).toBe(0)
  // (hovered again while polling: a list still settling under a busy machine can move the row from under the pointer)
  await expect.poll(async () => { await row.hover(); return more.evaluate((el) => Number(getComputedStyle(el).opacity)) }, { timeout: 15000 }).toBe(1)
  await more.click()
  await expect(menu(p)).toBeVisible()
  await expect(p.getByTestId('row-menu-delete')).toHaveText('삭제')
  await expect(p.getByTestId('row-menu-move')).toHaveCount(0)
  await shot(p, 'f-pd-01-project-menu')
  await p.getByTestId('row-menu-delete').click()
  await expect(confirmSheet(p)).toBeVisible()
  await expect(confirmSheet(p)).toContainText('프로젝트를 지울까요?')
  await expect(p.getByTestId('trash-confirm-body')).toContainText('「견적 모음」')
  await expect(p.getByTestId('trash-confirm-body')).toContainText('휴지통에서 언제든 되돌릴 수 있어요')
  await shot(p, 'f-pd-01-project-confirm')
  // 취소: nothing happens
  await p.getByTestId('trash-confirm-cancel').click()
  await expect(confirmSheet(p)).toHaveCount(0)
  await expect(row).toBeVisible()
  expect(await kindOf(P.quote.id)).toBe('project')
  // 삭제
  await expect.poll(async () => { await row.hover(); return more.evaluate((el) => Number(getComputedStyle(el).opacity)) }, { timeout: 15000 }).toBe(1)
  await more.click()
  await p.getByTestId('row-menu-delete').click()
  await p.getByTestId('trash-confirm-ok').click()
  await expect(confirmSheet(p)).toHaveCount(0)
  await expect(projectRow(p, P.quote.id)).toHaveCount(0)
  await expect(toast(p)).toContainText('「견적 모음」 프로젝트를 지웠어요')
  expect(await kindOf(P.quote.id)).toBe('project_trash')
  expect(await projectIds()).not.toContain(P.quote.id)
  await shot(p, 'f-pd-01-project-deleted-toast')
  // 되돌리기
  await p.getByTestId('trash-undo-restore').click()
  await expect(projectRow(p, P.quote.id)).toBeVisible()
  await expect(toast(p)).toHaveCount(0)
  expect(await kindOf(P.quote.id)).toBe('project')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PD-02 1280: 열어 둔 프로젝트를 지우면 첫 화면으로 · 휴지통에서 되돌리기 · 영구 삭제', async ({ browser }) => {
  const p = await open(browser, HY, DESK)
  await p.goto(`/projects/${P.edu.id}`)
  await expect(p.getByText('3월 첫 주로 잡았어요.')).toBeVisible({ timeout: 30000 })
  // a right-click on the row: the row's menu, not the browser's
  await projectRow(p, P.edu.id).locator('.item').click({ button: 'right' })
  await expect(menu(p)).toBeVisible()
  await p.getByTestId('row-menu-delete').click()
  await p.getByTestId('trash-confirm-ok').click()
  await expect.poll(() => new URL(p.url()).pathname).toBe('/projects')
  await expect(projectRow(p, P.edu.id)).toHaveCount(0)
  // nothing more is asked in it
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/threads/${P.edu.id}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${HY.token}` }, body: JSON.stringify({ text: '이어서 해 줘' }) })
  expect(r.status).toBe(409)
  expect((await r.json()).code).toBe('trashed')
  // the trash: under the project list
  await p.getByTestId('trash-undo-close').click()
  await plist(p).getByTestId('project-trash-open').click()
  const trash = p.getByTestId('trash-sheet')
  await expect(trash).toBeVisible()
  const trow = trash.locator(`[data-testid="trash-row"][data-id="${P.edu.id}"]`)
  await expect(trow).toContainText('가나정밀 1차 교육')
  await expect(trow.getByTestId('trash-row-meta')).toContainText('프로젝트 ·')
  await expect(trow.getByTestId('trash-row-meta')).toContainText('지움')
  await shot(p, 'f-pd-02-trash')
  await trow.getByTestId('trash-restore').click()
  await expect(trow).toHaveCount(0)
  await p.getByTestId('trash-close').click()
  await expect(projectRow(p, P.edu.id)).toBeVisible()
  await projectRow(p, P.edu.id).locator('.item').click()
  await expect(p.getByText('3월 첫 주로 잡았어요.')).toBeVisible({ timeout: 15000 })
  // delete 「지난 분기 정리」 for good: trash, then 「영구 삭제」 with its own confirm
  await projectRow(p, P.old.id).locator('.item').click({ button: 'right' })
  await p.getByTestId('row-menu-delete').click()
  await p.getByTestId('trash-confirm-ok').click()
  await expect(projectRow(p, P.old.id)).toHaveCount(0)
  await plist(p).getByTestId('project-trash-open').click()
  const orow = p.getByTestId('trash-sheet').locator(`[data-testid="trash-row"][data-id="${P.old.id}"]`)
  await orow.getByTestId('trash-purge').click()
  await expect(confirmSheet(p)).toHaveAttribute('data-mode', 'purge')
  await expect(confirmSheet(p)).toContainText('영구 삭제할까요?')
  await expect(p.getByTestId('trash-confirm-body')).toContainText('되돌릴 수 없어요')
  await shot(p, 'f-pd-02-purge-confirm')
  await p.getByTestId('trash-confirm-ok').click()
  await expect(orow).toHaveCount(0)
  expect(await kindOf(P.old.id)).toBe(null)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PD-03 휴대폰 390: 대화 목록에서 길게 누르기 → 「삭제」 → 채팅에서 빠짐 → 「되돌리기」', async ({ browser }) => {
  const p = await open(browser, HY, PHONE)
  await p.goto('/chat')
  await p.locator('.seg button').filter({ hasText: /^(채팅|Chat)$/ }).click()
  await expect(p.getByText('세 곳의 견적을 표로 비교했어요. 가나정밀이 가장 낮아요.')).toBeVisible({ timeout: 30000 })
  await p.getByTestId('cbar').getByTestId('cbar-pill').click({ timeout: 30000 })
  await p.getByTestId('cbar').getByTestId('cbar-open-list').click()
  await expect(tlist(p)).toBeVisible()
  await expect(tlist(p).getByTestId('thread-move-hint')).toHaveText('길게 누르면 옮기거나 지울 수 있어요.')
  const row = tlist(p).locator('.rowwrap').filter({ has: p.locator(`[data-conv="${CONV.C}"]`) })
  // (the 「…」 button takes no room and no touch on a phone — the row is held instead)
  expect(await row.getByTestId('thread-more').evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none')
  await longPress(p, row.getByTestId('thread-row'))
  await expect(menu(p)).toBeVisible({ timeout: 15000 })
  await expect(menu(p)).toContainText(TITLE.C)
  await expect(p.getByTestId('row-menu-move')).toBeVisible()
  await expect(p.getByTestId('row-menu-delete')).toBeVisible()
  // a sheet from the bottom
  const box = await menu(p).boundingBox()
  expect(box.y + box.height).toBeGreaterThan(844 - 4)
  await shot(p, 'f-pd-03-thread-hold-menu')
  await p.getByTestId('row-menu-delete').click()
  await expect(confirmSheet(p)).toContainText('대화를 지울까요?')
  await expect(p.getByTestId('trash-confirm-body')).toContainText('메시지 2개')
  await shot(p, 'f-pd-03-thread-confirm')
  await p.getByTestId('trash-confirm-ok').click()
  await expect(row).toHaveCount(0)
  expect(await chatConvs()).not.toContain(CONV.C)
  await expect(toast(p)).toContainText('「견적 비교」 대화를 지웠어요')
  // gone from the whole chat too
  await tlist(p).getByTestId('thread-all').click()
  await expect(p.getByText('세 곳의 견적을 표로 비교했어요. 가나정밀이 가장 낮아요.')).toHaveCount(0)
  await expect(p.getByText('회의록을 정리했어요. 결정 3건, 할 일 5건이에요.')).toBeVisible()
  await shot(p, 'f-pd-03-thread-deleted-toast')
  await p.getByTestId('trash-undo-restore').click()
  await expect(p.getByText('세 곳의 견적을 표로 비교했어요. 가나정밀이 가장 낮아요.')).toBeVisible({ timeout: 15000 })
  await expect.poll(chatConvs).toContain(CONV.C)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PD-04 1280(어두운): 예약 작업이 결과를 쓰는 프로젝트는 거절 · 예약 작업 대화에는 메뉴가 없음', async ({ browser }) => {
  const p = await open(browser, HY, DESK, { theme: 'dark' })
  await p.goto('/projects')
  const row = projectRow(p, P.report.id)
  await expect(row).toBeVisible({ timeout: 30000 })
  await row.locator('.item').click({ button: 'right' })
  await p.getByTestId('row-menu-delete').click()
  await p.getByTestId('trash-confirm-ok').click()
  await expect(p.getByTestId('trash-confirm-error')).toContainText('「월말 보고 정리」')
  await expect(p.getByTestId('trash-confirm-error')).toContainText('먼저 멈추거나 지워 주세요')
  await shot(p, 'f-pd-04-refused-scheduled-dark')
  await p.getByTestId('trash-confirm-cancel').click()
  await expect(row).toBeVisible()
  expect(await kindOf(P.report.id)).toBe('project')
  // the chat's list: the scheduled task's conversation has no 「…」, and its right-click is the browser's own
  await p.goto('/chat')
  await p.getByTestId('cbar').getByTestId('cbar-pill').click({ timeout: 30000 })
  await p.getByTestId('cbar').getByTestId('cbar-open-list').click()
  const srow = tlist(p).locator('.rowwrap').filter({ has: p.locator(`[data-conv="${SCHED.id}"]`) })
  await expect(srow).toBeVisible()
  await expect(srow.getByTestId('thread-more')).toHaveCount(0)
  await srow.getByTestId('thread-row').click({ button: 'right' })
  await p.waitForTimeout(400)
  await expect(menu(p)).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PD-05 휴대폰 390(어두운): 프로젝트 줄을 길게 눌러 지우고 「휴지통」에서 최근 것부터 봄', async ({ browser }) => {
  // a conversation in the trash first (the API — F-PD-03 covers its screen)
  await S.api(HY.token, `/conversations/${encodeURIComponent(CONV.B)}/trash`, { method: 'POST' })
  const p = await open(browser, HY, PHONE, { theme: 'dark' })
  await p.goto('/projects')
  const row = projectRow(p, P.quote.id)
  await expect(row).toBeVisible({ timeout: 30000 })
  await longPress(p, row.locator('.item'))
  await expect(menu(p)).toBeVisible({ timeout: 15000 })
  await expect(menu(p)).toContainText('견적 모음')
  await shot(p, 'f-pd-05-project-hold-menu-dark')
  await p.getByTestId('row-menu-delete').click()
  await p.getByTestId('trash-confirm-ok').click()
  await expect(row).toHaveCount(0)
  await p.getByTestId('trash-undo-close').click()
  await plist(p).getByTestId('project-trash-open').click()
  const rows = p.getByTestId('trash-sheet').getByTestId('trash-row')
  await expect(rows).toHaveCount(2)
  // newest first: the project just deleted, then the conversation
  await expect(rows.nth(0)).toHaveAttribute('data-id', P.quote.id)
  await expect(rows.nth(1)).toHaveAttribute('data-id', CONV.B)
  await expect(rows.nth(1).getByTestId('trash-row-meta')).toContainText('메시지 2개')
  await shot(p, 'f-pd-05-trash-phone-dark')
  // both back
  await rows.nth(1).getByTestId('trash-restore').click()
  await expect(rows).toHaveCount(1)
  await rows.nth(0).getByTestId('trash-restore').click()
  await expect(p.getByTestId('trash-empty')).toBeVisible()
  expect(await chatConvs()).toContain(CONV.B)
  expect(await projectIds()).toContain(P.quote.id)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PD-06 390 · 1280: 남이 주인인 프로젝트에는 「삭제」가 없고 「프로젝트에서 나가기」 → 목록에서 빠짐 · 프로젝트는 주인에게', async ({ browser }) => {
  // 윤서진's project; she invites 정하윤, who accepts (PR #216 — server lib/projectMembers.js)
  SJ = await S.person(`pro-rt-${TENANT}-b@uengine.org`, '윤서진')
  await S.join(SJ)
  ;[SHARED] = await S.q(`insert into pro_threads(user_id,kind,title,updated_at) values ($1,'project',$2,now() - interval '1 minute') returning *`, [SJ.id, SHARED_TITLE])
  await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent','text',$2,now() - interval '1 minute')`, [SHARED.id, { text: '계약 조항 열두 개를 검토했어요. 바꿀 곳은 세 군데예요.' }])
  await S.api(SJ.token, `/threads/${SHARED.id}/members`, { method: 'POST', body: { userIds: [HY.id] } })
  await S.api(HY.token, `/threads/${SHARED.id}/members/answer`, { method: 'POST', body: { choice: 'accept' } })
  expect(await projectIds()).toContain(SHARED.id)
  const stateOf = async () => (await S.q('select state from pro_project_members where thread_id=$1 and user_id=$2', [SHARED.id, HY.id]))[0]?.state

  // ---- 390: a long press opens the sheet — 「프로젝트에서 나가기」 and no 「삭제」 ----
  const m = await open(browser, HY, PHONE)
  await m.goto('/projects')
  const mrow = projectRow(m, SHARED.id)
  await expect(mrow).toBeVisible({ timeout: 30000 })
  await expect(mrow.locator('[data-test="project-shared-badge"]')).toContainText('윤서진님의 프로젝트')
  await longPress(m, mrow.locator('.item'))
  await expect(menu(m)).toBeVisible({ timeout: 15000 })
  await expect(menu(m)).toContainText(SHARED_TITLE)
  await expect(m.getByTestId('row-menu-leave')).toHaveText('프로젝트에서 나가기')
  await expect(m.getByTestId('row-menu-delete')).toHaveCount(0)
  const box = await menu(m).boundingBox()
  expect(box.y + box.height).toBeGreaterThan(844 - 4)
  await shot(m, 'f-pd-06-shared-hold-menu')
  await m.getByTestId('row-menu-leave').click()
  await expect(confirmSheet(m)).toHaveAttribute('data-mode', 'leave')
  await expect(confirmSheet(m)).toContainText('프로젝트에서 나갈까요?')
  await shot(m, 'f-pd-06-leave-confirm-phone')
  await m.getByTestId('trash-confirm-cancel').click()
  await expect(confirmSheet(m)).toHaveCount(0)
  await expect(mrow).toBeVisible()
  // my own project's long press still has 「삭제」
  await longPress(m, projectRow(m, P.edu.id).locator('.item'))
  await expect(m.getByTestId('row-menu-delete')).toBeVisible({ timeout: 15000 })
  await expect(m.getByTestId('row-menu-leave')).toHaveCount(0)
  expect(m.errors).toEqual([])
  await m.context().close()
  expect(await stateOf()).toBe('accepted')

  // ---- 1280: the 「…」 · a right-click · the keyboard — the same menu ----
  const p = await open(browser, HY, DESK)
  await p.goto(`/projects/${SHARED.id}`)
  await expect(p.getByText('계약 조항 열두 개를 검토했어요. 바꿀 곳은 세 군데예요.')).toBeVisible({ timeout: 30000 })
  const row = projectRow(p, SHARED.id)
  const more = row.getByTestId('project-more')
  await expect.poll(async () => { await row.hover(); return more.evaluate((el) => Number(getComputedStyle(el).opacity)) }, { timeout: 15000 }).toBe(1)
  await more.click()
  await expect(menu(p)).toBeVisible()
  await expect(p.getByTestId('row-menu-leave')).toHaveText('프로젝트에서 나가기')
  await expect(p.getByTestId('row-menu-delete')).toHaveCount(0)
  // (the menu's first item takes the focus — Esc closes it)
  await expect(p.getByTestId('row-menu-leave')).toBeFocused()
  await shot(p, 'f-pd-06-shared-menu')
  await p.keyboard.press('Escape')
  await expect(menu(p)).toHaveCount(0)
  await row.locator('.item').click({ button: 'right' })
  await expect(p.getByTestId('row-menu-leave')).toBeVisible()
  await expect(p.getByTestId('row-menu-delete')).toHaveCount(0)
  await p.keyboard.press('Escape')
  await expect(menu(p)).toHaveCount(0)
  await more.focus()
  await p.keyboard.press('Enter')
  await expect(p.getByTestId('row-menu-leave')).toBeFocused()
  await expect(p.getByTestId('row-menu-delete')).toHaveCount(0)
  await p.keyboard.press('Escape')
  // my own project: 「삭제」, no 「나가기」
  await projectRow(p, P.edu.id).locator('.item').click({ button: 'right' })
  await expect(p.getByTestId('row-menu-delete')).toBeVisible()
  await expect(p.getByTestId('row-menu-leave')).toHaveCount(0)
  await p.keyboard.press('Escape')
  await expect(menu(p)).toHaveCount(0)

  // ---- 「나가기」: the confirm sheet says what goes and what stays ----
  await row.locator('.item').click({ button: 'right' })
  await p.getByTestId('row-menu-leave').click()
  await expect(confirmSheet(p)).toHaveAttribute('data-mode', 'leave')
  await expect(confirmSheet(p)).toContainText('프로젝트에서 나갈까요?')
  await expect(p.getByTestId('trash-confirm-body')).toContainText(`「${SHARED_TITLE}」 프로젝트가 내 목록에서 빠지고`)
  await expect(p.getByTestId('trash-confirm-body')).toContainText('프로젝트는 윤서진 님에게 그대로 남아요')
  await expect(p.getByTestId('trash-confirm-ok')).toHaveText('나가기')
  await shot(p, 'f-pd-06-leave-confirm')
  await p.getByTestId('trash-confirm-cancel').click()
  await expect(confirmSheet(p)).toHaveCount(0)
  await expect(row).toBeVisible()
  expect(await stateOf()).toBe('accepted')
  await row.locator('.item').click({ button: 'right' })
  await p.getByTestId('row-menu-leave').click()
  await p.getByTestId('trash-confirm-ok').click()
  await expect(confirmSheet(p)).toHaveCount(0)
  await expect.poll(() => new URL(p.url()).pathname).toBe('/projects')
  await expect(projectRow(p, SHARED.id)).toHaveCount(0)
  await expect(p.getByTestId('chat-notice')).toContainText(`「${SHARED_TITLE}」 프로젝트에서 나왔어요`)
  // nothing went to a trash: no toast with 「되돌리기」, and the project is still 윤서진's
  await expect(toast(p)).toHaveCount(0)
  await shot(p, 'f-pd-06-left-notice')
  expect(await stateOf()).toBe('left')
  expect(await projectIds()).not.toContain(SHARED.id)
  expect(await kindOf(SHARED.id)).toBe('project')
  expect((await S.api(SJ.token, '/threads?kind=project')).map((t) => t.id)).toContain(SHARED.id)
  expect(p.errors).toEqual([])
  await p.context().close()
})
