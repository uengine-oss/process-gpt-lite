// 산출물 더미의 프로젝트 계획 · 파일의 공유는 메뉴로 (스펙 openspec/specs/chat-artifacts 「프로젝트 방의 더미에는 계획도 있다」 · 「파일의 공유는
// 파일의 메뉴에 있다」, 화면 ArtifactStack.vue · ProjectPlanView.vue · ArtifactList.vue · FileItemMenu.vue · Message.vue · holdMenu.js · 순수 규칙
// src/artifactScope.js pilePlan · pileName · planSections). 2026-12-02 사용자 — 휴대폰 사진(「이 프로젝트의 산출물 19개」 격자):
//   「프로젝트 내에서 프로젝트 계획을 볼 수 있는 부분이 필요한데, 여기 산출물 열기를 했을 때 거기에 프로젝트 계획 보기 같은 게 있으면 같이 볼 수
//    있을 것 같아. 산출물 및 계획 뭐 이런 식으로 아이콘 줄어들었을 때 그 조그만한 다이얼로그 부분에는 그렇게 표시해주면 좋겠네.」
//   「그리고 지금 공유 버튼을 위해 가지고 팀원에게 공유하는 저 아이콘들, 뭐 대화방에도 있고 산출물 여기에도 있고, 저기 그 사람 아이콘 저거는 다
//    없애줘. 다 없애고 우클릭, 그러니까 모바일에서는 길게 클릭했을 때 나오는 컨텍스트 메뉴로 다 바꾸자.」
//   F-SPL-01 휴대폰 390(밝은 · 어두운): 프로젝트 방의 더미 이름 「산출물 · 계획」 → 펼치면 계획 카드(목적) 위, 파일 격자 아래 → 계획 카드 → 같은
//            상자 안에서 계획 전체(목적 · 쓰는 도구 · 만들 것 · 지킬 것 · 정한 것 · 최근 바뀐 것, 긴 글은 접혀 넘치지 않음) → 「산출물 19」로 돌아옴 →
//            「고치기 · 바뀐 기록」은 상자를 닫고 계획 시트(바뀐 기록)를 연다 · 옆으로 밀리지 않음
//   F-SPL-02 PC 1280(밝은 · 어두운): 입력창 옆 더미도 「산출물 · 계획」 · 계획 보기 · 키보드(계획 카드 → Enter → 「산출물」 단추에 초점 → Esc 는
//            상자를 닫지 않고 파일로 돌아와 계획 카드에 초점, 「‹ 산출물」 Enter 도 같음, 파일에서 Esc 면 닫힘) · 1600 의 오른쪽 목록 맨 위 「프로젝트 계획」
//            → 계획 시트
//   F-SPL-03 채팅 화면은 그대로: 더미 이름 「산출물」, 파일 몇 개는 부채꼴, 계획 카드 없음
//   F-SPL-04 영어 화면: 「Outputs · Plan」 · 「Project plan」 · 계획의 칸 이름 · 「Edit · History」, 이 기능의 말이 한국어로 남지 않음
//   F-SPL-05 PC 1280: 더미 · 채팅 카드 · 오른쪽 목록 어디에도 사람 아이콘(「… 공유」) 없음 · 「모두 공유」는 그대로 · 더미의 파일을 오른쪽 클릭 →
//            파일 메뉴(열기 · 팀원에게 공유 · 폴더) → 「팀원에게 공유」 → 상자는 닫히고 「팀원에게 공유」 창 · 채팅 카드를 오른쪽 클릭해도 같은 창 ·
//            Shift+F10 으로도 메뉴(첫 항목에 초점, Esc 면 그 파일로 초점이 돌아옴 — 메뉴가 열린 뒤 브라우저가 보내는 contextmenu 는 막힘, PR 검토 1) ·
//            메뉴 키(브라우저가 contextmenu 로 보냄)는 그 길로 한 번 열리고 keydown 으로는 열리지 않음 · 파일의 「⋯」(Tab · 포인터로 보임 → Enter →
//            메뉴 → Esc 면 「⋯」로 초점, 검토 2) · 같은 파일의 메뉴를 다시 열어도 폴더 판정을 다시 묻지 않음(검토 4) · 오른쪽 목록의 행도 오른쪽 클릭 ·
//            「⋯」로 같은 메뉴
//   F-SPL-06 휴대폰 390(어두운 · 밝은): 사람 아이콘 없음 · 더미의 파일을 길게 누르면(글자 선택 없이, 파일이 열리지 않고) 아래 시트의 파일 메뉴 →
//            「팀원에게 공유」 창 · 채팅의 파일 카드를 길게 눌러도 같은 창 · 휴대폰의 「⋯」은 자리를 차지하지 않고 손가락이 닿지 않음
//   F-SPL-07 휴대폰을 옆으로(844×390, PR 검토 6): 펼친 상자 · 읽는 계획의 「‹ 산출물」 · 「고치기 · 바뀐 기록」이 화면 안
// 2026-12-04 녹화(오른쪽 「산출물 3」의 첫 줄 「프로젝트 계획」): 「여기 산출물이라고 표현하기 보다는 프로젝트 원칙? 이런식으로 가는게 좋을 것 같고」 —
// 사람이 보는 이름은 「프로젝트 원칙」(더미 이름 「산출물 · 원칙」, 영어 「Outputs · Principles」 · 「Project principles」), 산출물이 아니다:
//   F-SPL-08 1600 · 390: 오른쪽 칸 맨 위에 「프로젝트 원칙」 무리(목적 한 줄) — 그 아래 줄을 긋고 「산출물 19」(파일만, 원칙은 목록의 행이 아님) ·
//            방 맨 위 칩도 「프로젝트 원칙」 · 휴대폰 더미의 수 19 · 「산출물 · 원칙」 · 상자의 「프로젝트 원칙」 카드 아래 줄을 긋고 「이 프로젝트의 산출물
//            19개」, 카드는 파일 칸이 아님 · 「프로젝트 계획」이라는 말은 어디에도 없음
// 자기 스택(lib/localStack.js: 회사 stack-plan-ui 의 BFF + Vite, 빈 포트 9101 · 5501 부터)을 띄우고 지운다. 모델 · 에이전트는 부르지 않는다
// (폴더 판정은 닿지 않는 주소 — 메뉴는 「폴더 고르기」만). 사람은 지어낸 이름이다(정하윤 · 서하린 · 윤가람).
//   cd e2e && npx playwright test --project=feature tests/feature/stack-plan-share-menu.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/chat-artifacts/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const WIDE = { viewport: { width: 1600, height: 900 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'stack-plan-ui'

const INTENT = '가나정밀 1차 교육 과정을 설계하고, 회차마다 실습 자료와 평가지를 만들어 담당자 확인을 받은 뒤 고객사에 보낸다'
const PLAN = {
  v: 1, intent: INTENT,
  deliverables: [{ text: '회차별 교육안(MD)' }, { text: '실습 데이터 엑셀' }, { text: '평가지 PDF' }],
  tools: [{ name: 'NotebookLM', kind: 'browser_skill', ref: 'notebooklm', how: '교육안을 소스로 넣고 슬라이드 · 오디오 개요를 만든다' }, { name: '사내 위키', kind: 'service', ref: '', how: '' }],
  constraints: [{ text: '고객사 실명 · 연락처는 자료에 넣지 않는다(가명 처리, 시연 자료와 외부 공유 문서 모두 — 담당자 확인 전에는 고객사로 보내지 않는다)', pinned: true }],
  decisions: [{ text: '1차는 데이터 분석 실무 8회차, 회차당 3시간' }],
}
// 19 files, as the photo had: documents, sheets, slides, a sound
const NAMES = ['1회차_교육안.md', '2회차_교육안.md', '3회차_교육안.md', '4회차_교육안.md', '5회차_교육안.md', '6회차_교육안.md', '7회차_교육안.md', '8회차_교육안.md',
  '실습데이터_매출.xlsx', '실습데이터_재고.xlsx', '평가지_1차.pdf', '평가지_2차.pdf', '과정소개.pptx', '오리엔테이션.pptx', '오디오개요_1회차.wav',
  '강사안내.md', '준비물.txt', '일정표.xlsx', '수료기준.md']
const TYPES = { md: 'text/markdown', xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', pdf: 'application/pdf',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation', wav: 'audio/wav', txt: 'text/plain' }
const typeOf = (n) => TYPES[n.split('.').pop()] || 'application/octet-stream'

let S, HY, SH, GR, MAIN, ROOM
const CHAT_FILES = ['출장 숙소.xlsx', '지도 메모.md']

async function attach(who, name, body) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/attachments`, { method: 'POST', headers: { Authorization: `Bearer ${who.token}`, 'Content-Type': typeOf(name), 'X-File-Name': encodeURIComponent(name) }, body })
  if (!r.ok) throw new Error(`attach ${name}: ${r.status} ${await r.text()}`)
  return r.json()
}

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM) || 9101, webFrom: Number(process.env.RT_WEB_FROM) || 5501, env: {
    PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_MEMENTO_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
  } })
  console.log(`[stack-plan] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  HY = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '정하윤')
  SH = await S.person(`pro-rt-${TENANT}-b@uengine.org`, '서하린')
  GR = await S.person(`pro-rt-${TENANT}-c@uengine.org`, '윤가람')
  for (const p of [HY, SH, GR]) await S.join(p)
  await S.api(HY.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  // 정하윤's project room: its plan (two rows — the newest is the plan, the older one its history) and 19 files
  ;[ROOM] = await S.q(`with t as (insert into pro_threads (user_id, kind, title) values ($1, 'project', '가나정밀 교육 과정') returning *), p as (insert into pro_projects(id, kind, tenant_id) select id, kind, '${TENANT}' from t) select * from t`, [HY.id])
  await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1, 'user', 'text', $2, now() - interval '40 minutes')`, [ROOM.id, { text: '가나정밀 1차 교육 과정 자료를 회차별로 만들어 줘' }])
  await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1, 'system', 'note', $2, now() - interval '30 minutes')`, [ROOM.id,
    { projectNote: { ...PLAN, decisions: [], editedBy: 'assistant', change: { kind: 'backfill', by: 'assistant', at: new Date(Date.now() - 30 * 60_000).toISOString(), text: `프로젝트 원칙을 채웠어요: ${INTENT.slice(0, 30)}` } } }])
  await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1, 'system', 'note', $2, now() - interval '5 minutes')`, [ROOM.id,
    { projectNote: { ...PLAN, editedBy: 'assistant', change: { kind: 'update', by: 'assistant', at: new Date(Date.now() - 5 * 60_000).toISOString(), text: '원칙에 넣었어요: 1차는 데이터 분석 실무 8회차, 회차당 3시간' } } }])
  let i = NAMES.length
  for (const name of NAMES) {
    const up = await attach(HY, name, `# ${name}\n\n가나정밀 1차 교육 과정 자료\n`)
    await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1, 'agent', 'file', $2, now() - make_interval(secs => $3))`, [ROOM.id, { name: up.name || name, url: up.url, type: typeOf(name) }, 60 + i * 10])
    i -= 1
  }
  // his main chat: two files (the chat's pile has no plan)
  ;[MAIN] = await S.api(HY.token, '/threads')
  await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1, 'user', 'text', $2, now() - interval '3 minutes')`, [MAIN.id, { text: '출장 숙소 정리해 줘' }])
  for (const name of CHAT_FILES) {
    const up = await attach(HY, name, `# ${name}\n`)
    await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1, 'agent', 'file', $2, now() - interval '2 minutes')`, [MAIN.id, { name: up.name || name, url: up.url, type: typeOf(name) }])
  }
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  for (const p of [HY, SH, GR].filter(Boolean)) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [p.id]).catch(() => {})
    await S.q('delete from pro_thread_folders where thread_id in (select id from pro_threads where user_id=$1)', [p.id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
    const keys = (await S.q(`select name from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`pgpt-pro/${p.id}/`]).catch(() => [])).map((r) => r.name)
    if (keys.length) await S.q(`delete from storage.objects where bucket_id='files' and name = any($1)`, [keys]).catch(() => {})
  }
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

async function open(browser, who, opts, { theme = 'light', lang = 'ko' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th, lg]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', lg)
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    // (the phone's one-time 「길게 누르면 …」 hint: seen — it is not this test's)
    localStorage.setItem('pgl-hold-hint', '1')
    // (a project's files newest first, as this test reads them — they show as folders from the start now: change
    // project-folder-view-handover, its own test e2e/tests/feature/project-folder-handover.spec.js)
    localStorage.setItem('pgl-artifact-view', 'recent')
  }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
const pile = (p) => p.locator('.astack [data-test="pile"]')
const box = (p) => p.locator('.astack [data-test="pile-box"]')
const tile = (p, name) => p.locator(`.astack [data-test="pile-item"][data-file="${name}"]`).locator('button.cell, button.fopen')
const tileMore = (p, name) => p.locator(`.astack [data-test="pile-item"][data-file="${name}"] [data-test="file-more"]`)
const opacity = (loc) => loc.evaluate((el) => Number(getComputedStyle(el).opacity))
// a contextmenu sent where the browser would send it (a menu key, Windows' Shift+F10 after the key): was it cancelled?
const contextMenuAt = (loc) => loc.evaluate((el) => !el.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2 })))
const keydownAt = (loc, key) => loc.evaluate((el, k) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true })), key)
const card = (p, name) => p.locator(`[data-test="file-card"][data-file="${name}"]`)
const menu = (p) => p.locator('[data-test="file-menu"]')
const picker = (p) => p.getByRole('dialog', { name: '팀원에게 공유' })
const closePicker = async (p) => { await picker(p).locator('button.x').click(); await expect(picker(p)).toHaveCount(0) }
// every share-to-teammate person icon (team/ShareButton.vue's 「<파일> 공유」) outside a document editor's toolbar
const personIcons = (p) => p.locator('button[aria-label$=" 공유"]:not(.tb)')
const inView = async (loc, p) => {
  const b = await loc.boundingBox()
  const v = p.viewportSize()
  expect(b, 'on screen').toBeTruthy()
  expect(b.x).toBeGreaterThanOrEqual(-0.5)
  expect(b.x + b.width).toBeLessThanOrEqual(v.width + 0.5)
  expect(b.y).toBeGreaterThanOrEqual(-0.5)
  expect(b.y + b.height).toBeLessThanOrEqual(v.height + 0.5)
  return b
}
// nothing inside wider than its box (a long item wraps)
const fits = (loc) => loc.evaluate((el) => [...el.querySelectorAll('*')].every((n) => n.scrollWidth <= n.clientWidth + 1 || getComputedStyle(n).overflowX === 'hidden' || n.clientWidth === 0))
const focused = (loc) => loc.evaluate((el) => el === document.activeElement || el.contains(document.activeElement))
async function toRoom(p) {
  await p.goto(`/projects/${ROOM.id}`)
  await expect(pile(p)).toBeVisible({ timeout: 30000 })
  await expect(p.locator('.astack .count')).toHaveText(String(NAMES.length))
  // (the plan comes with the room's plan chip — ProjectNote.vue)
  await expect(p.locator('[data-test="pile-name"]')).toHaveText('산출물 · 원칙', { timeout: 15000 })
}
async function openPile(p) {
  await pile(p).click({ force: true })
  await expect(box(p)).toBeVisible()
  await calm(p)
}
// a real touch through the browser's input pipeline (Playwright has no long press) — as context-menu-actions.spec.js does
async function press(p, el, ms = 700) {
  let b = await el.boundingBox()
  for (let i = 0; i < 20; i++) {
    await p.waitForTimeout(120)
    const n = await el.boundingBox()
    if (n && b && Math.abs(n.y - b.y) < 1 && Math.abs(n.x - b.x) < 1) break
    b = n
  }
  const x = b.x + Math.min(b.width / 2, 60), y = b.y + b.height / 2
  await expect.poll(() => el.evaluate((node, [px, py]) => node.contains(document.elementFromPoint(px, py)), [x, y]), { timeout: 5000 }).toBe(true)
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await p.waitForTimeout(ms)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach().catch(() => {})
}
const nothingOpened = async (p) => { await p.waitForTimeout(700); await expect(p.locator('[data-test="office-sheet"], [data-test="media-viewer"]')).toHaveCount(0) }
const noSelection = (p) => p.evaluate(() => String(window.getSelection() || '').trim())

for (const theme of ['light', 'dark']) {
  test(`F-SPL-01 휴대폰 390(${theme === 'light' ? '밝은' : '어두운'}): 「산출물 · 원칙」 → 원칙 카드 → 상자 안의 계획 → 돌아오기 → 「고치기 · 바뀐 기록」은 계획 시트`, async ({ browser }) => {
    const p = await open(browser, HY, PHONE, { theme })
    await toRoom(p)
    await noSideScroll(p)
    await inView(p.locator('.astack'), p)
    await shot(p, `f-spl-01-phone-pile-${theme}`)
    // open: the plan's card over the files (its purpose), the files' caption and grid under it
    await openPile(p)
    const b = box(p)
    await expect(b).toHaveAttribute('data-view', 'files')
    const planCard = b.locator('[data-test="pile-plan"]')
    await expect(planCard).toContainText('프로젝트 원칙')
    await expect(planCard.locator('[data-test="pile-plan-intent"]')).toHaveText(INTENT)
    await expect(b.locator('.cap')).toContainText(`이 프로젝트의 산출물 ${NAMES.length}개`)
    await expect(b.locator('[data-test="pile-item"]')).toHaveCount(NAMES.length)
    expect((await planCard.boundingBox()).y).toBeLessThan((await b.locator('.cells').boundingBox()).y)
    await inView(b, p)
    await noSideScroll(p)
    await shot(p, `f-spl-01-phone-box-${theme}`)
    // the plan, in the same box: every part of it, the long item wrapped (nothing wider than the box)
    await planCard.click()
    await expect(b).toHaveAttribute('data-view', 'plan')
    const view = b.locator('[data-test="plan-view"]')
    await expect(view.locator('[data-test="plan-view-intent"]')).toContainText(INTENT)
    await expect(view.locator('[data-test="plan-view-tool"]')).toHaveCount(2)
    await expect(view.locator('[data-test="plan-view-tool"]').first()).toContainText('NotebookLM')
    await expect(view.locator('[data-test="plan-view-tool"]').first()).toContainText('교육안을 소스로 넣고 슬라이드 · 오디오 개요를 만든다')
    await expect(view.locator('[data-test="plan-view-deliverables"] li')).toHaveText(['회차별 교육안(MD)', '실습 데이터 엑셀', '평가지 PDF'])
    await expect(view.locator('[data-test="plan-view-constraints"] li')).toHaveText([PLAN.constraints[0].text])
    await expect(view.locator('[data-test="plan-view-decisions"] li')).toHaveText(['1차는 데이터 분석 실무 8회차, 회차당 3시간'])
    await expect(view.locator('h4')).toHaveText(['목적', '쓰는 도구', '만들 것', '지킬 것', '정한 것'])
    await expect(view.locator('[data-test="plan-view-last"]')).toContainText('최근 바뀐 것 · AI ·')
    await expect(view.locator('[data-test="plan-view-last"]')).toContainText('원칙에 넣었어요: 1차는 데이터 분석 실무 8회차, 회차당 3시간')
    expect(await fits(view)).toBe(true)
    // (the long item takes more than one line — read whole, not cut)
    const li = view.locator('[data-test="plan-view-constraints"] li')
    expect((await li.boundingBox()).height).toBeGreaterThan(30)
    await inView(b, p)
    await inView(b.locator('[data-test="pile-plan-edit"]'), p)
    await noSideScroll(p)
    await shot(p, `f-spl-01-phone-plan-${theme}`)
    // (the end of it: scrolled inside the box)
    await view.locator('[data-test="plan-view-last"]').scrollIntoViewIfNeeded()
    await shot(p, `f-spl-01-phone-plan-end-${theme}`)
    // back to the files
    await b.locator('[data-test="pile-plan-back"]').click()
    await expect(b).toHaveAttribute('data-view', 'files')
    await expect(b.locator('[data-test="pile-item"]')).toHaveCount(NAMES.length)
    // 「고치기 · 바뀐 기록」: the box goes, the plan sheet comes — its history there (where it is changed and gone back)
    await planCard.click()
    await expect(b.locator('[data-test="pile-plan-edit"]')).toHaveText('고치기 · 바뀐 기록')
    await b.locator('[data-test="pile-plan-edit"]').click()
    await expect(box(p)).toHaveCount(0)
    const sheet = p.locator('[data-testid="project-plan-sheet"]')
    await expect(sheet).toBeVisible()
    await expect(sheet.locator('[data-testid="plan-intent"]')).toHaveValue(INTENT)
    await expect(sheet.locator('[data-testid="plan-history-item"]')).toHaveCount(2)
    await inView(sheet.locator('[data-testid="plan-save"]'), p)
    await noSideScroll(p)
    await shot(p, `f-spl-01-phone-sheet-${theme}`)
    await sheet.locator('[data-testid="plan-close"]').click()
    await expect(sheet).toHaveCount(0)
    // opened again: the files first
    await openPile(p)
    await expect(box(p)).toHaveAttribute('data-view', 'files')
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}

for (const theme of ['light', 'dark']) {
  test(`F-SPL-02 PC 1280(${theme === 'light' ? '밝은' : '어두운'}): 입력창 옆 더미도 「산출물 · 원칙」 · 원칙 보기 · 키보드 · 1600 의 오른쪽 목록 맨 위 「프로젝트 원칙」`, async ({ browser }) => {
    const p = await open(browser, HY, DESK, { theme })
    await toRoom(p)
    await shot(p, `f-spl-02-desk-pile-${theme}`)
    await openPile(p)
    const b = box(p)
    await inView(b, p)
    await shot(p, `f-spl-02-desk-box-${theme}`)
    // the keyboard: the plan's card → Enter → the plan, the focus on 「산출물 19」 → Enter → the files, the focus back on the card
    const planCard = b.locator('[data-test="pile-plan"]')
    await planCard.focus()
    await p.keyboard.press('Enter')
    await expect(b).toHaveAttribute('data-view', 'plan')
    await expect(b.locator('[data-test="pile-plan-back"]')).toHaveText(`산출물 ${NAMES.length}`)
    expect(await focused(b.locator('[data-test="pile-plan-back"]'))).toBe(true)
    await inView(b, p)
    expect(await fits(b.locator('[data-test="plan-view"]'))).toBe(true)
    await shot(p, `f-spl-02-desk-plan-${theme}`)
    // Esc while reading the plan: back to the files (the box stays), the focus on the card
    await p.keyboard.press('Escape')
    await expect(box(p)).toBeVisible()
    await expect(b).toHaveAttribute('data-view', 'files')
    expect(await focused(planCard)).toBe(true)
    // 「‹ 산출물 19」 by Enter: the same
    await p.keyboard.press('Enter')
    await expect(b).toHaveAttribute('data-view', 'plan')
    await p.keyboard.press('Enter')
    await expect(b).toHaveAttribute('data-view', 'files')
    expect(await focused(planCard)).toBe(true)
    // Esc on the files closes the box
    await p.keyboard.press('Escape')
    await expect(box(p)).toHaveCount(0)
    expect(p.errors).toEqual([])
    await p.context().close()
    // 1600 (Home's column and the files' list fit): the list has the plan at its top — pressed, the plan sheet
    const w = await open(browser, HY, WIDE, { theme })
    await w.goto(`/projects/${ROOM.id}`)
    const list = w.locator('[data-testid="artifact-list"]')
    await expect(list).toBeVisible({ timeout: 30000 })
    const row = list.locator('[data-testid="artifact-plan"]')
    await expect(list.locator('[data-testid="principles-head"]')).toHaveText('프로젝트 원칙', { timeout: 15000 })
    await expect(row).toContainText(INTENT.slice(0, 20))
    await shot(w, `f-spl-02-wide-list-${theme}`)
    await row.click()
    await expect(w.locator('[data-testid="project-plan-sheet"]')).toBeVisible()
    await shot(w, `f-spl-02-wide-sheet-${theme}`)
    expect(w.errors).toEqual([])
    await w.context().close()
  })
}

test('F-SPL-03 채팅 화면은 그대로 — 더미 이름 「산출물」, 파일 몇 개는 부채꼴, 계획 카드 없음', async ({ browser }) => {
  for (const [opts, name] of [[PHONE, 'phone'], [DESK, 'desk']]) {
    const p = await open(browser, HY, opts)
    await p.goto('/chat')
    if (name === 'phone') await p.locator('.seg button').filter({ hasText: /^(채팅|Chat)$/ }).click()
    await expect(pile(p)).toBeVisible({ timeout: 30000 })
    await expect(p.locator('[data-test="pile-name"]')).toHaveText('산출물')
    await pile(p).click({ force: true })
    await expect(p.locator('.astack .fitem')).toHaveCount(CHAT_FILES.length)
    await expect(box(p)).toHaveCount(0)
    await expect(p.locator('[data-test="pile-plan"]')).toHaveCount(0)
    await shot(p, `f-spl-03-chat-fan-${name}`)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-SPL-04 영어 화면 — 「Outputs · Principles」 · 「Project principles」 · 칸 이름 · 「Edit · History」, 이 기능의 말이 한국어로 남지 않음', async ({ browser }) => {
  const p = await open(browser, HY, PHONE, { theme: 'light', lang: 'en' })
  await p.goto(`/projects/${ROOM.id}`)
  await expect(p.locator('[data-test="pile-name"]')).toHaveText('Outputs · Principles', { timeout: 30000 })
  await openPile(p)
  const b = box(p)
  await expect(b.locator('[data-test="pile-plan"] b')).toHaveText('Project principles')
  await b.locator('[data-test="pile-plan"]').click()
  await expect(b.locator('[data-test="plan-view"] h4')).toHaveText(['Purpose', 'Tools used', 'Deliverables', 'Keep to', 'Decided'])
  await expect(b.locator('[data-test="pile-plan-back"]')).toHaveText(`Outputs ${NAMES.length}`)
  await expect(b.locator('[data-test="pile-plan-edit"]')).toHaveText('Edit · History')
  await expect(b.locator('[data-test="plan-view-last"] .lh')).toContainText('Latest change · AI ·')
  await expect(b.locator('[data-test="plan-view-tool"]').first()).toContainText('Server browser:')
  await shot(p, 'f-spl-04-phone-plan-english')
  const ours = ['산출물 · 원칙', '프로젝트 원칙', '원칙 보기', '목적', '쓰는 도구', '만들 것', '지킬 것', '정한 것', '최근 바뀐 것', '고치기 · 바뀐 기록', '직접 적기', '아직 비어 있어요',
    '아직 비어 있어요. 대화가 이어지면 AI가 채우고, 직접 적을 수도 있어요.', '서버 브라우저:']
  expect(await p.evaluate((o) => (window.osI18n?.missing?.() || []).filter((s) => o.includes(s.trim()) || /^산출물 \d+$/.test(s.trim()) || /프로젝트 원칙 (펼치기|접기)$/.test(s.trim())), ours)).toEqual([])
  expect(await pile(p).getAttribute('aria-label')).toBe(`${NAMES.length} outputs of this project · project principles Collapse`)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-SPL-05 PC 1280: 사람 아이콘 없음 · 「모두 공유」 그대로 · 더미의 파일 · 채팅 카드 · 목록의 행을 오른쪽 클릭 → 「팀원에게 공유」 창 · Shift+F10', async ({ browser }) => {
  const p = await open(browser, HY, DESK, { theme: 'light' })
  await toRoom(p)
  // the chat's file cards — a row of the turn's grouped card (FileGroupRow.vue) and a card of its own (the sound — Message.vue): no person icon
  // (hovered too), the ⋯ with the pointer
  const g = card(p, '2회차_교육안.md')
  await g.scrollIntoViewIfNeeded()
  await g.locator('button.file').hover()
  await expect(personIcons(p)).toHaveCount(0)
  await expect(g.locator('[data-test="file-more"]')).toBeVisible()
  const c = card(p, '오디오개요_1회차.wav')
  await c.scrollIntoViewIfNeeded()
  await c.locator('button.file').hover()
  await expect(personIcons(p)).toHaveCount(0)
  await expect(c.locator('[data-test="file-more"]')).toBeVisible()
  await shot(p, 'f-spl-05-desk-cards-no-icons')
  // the pile's tiles: no person icon, 「모두 공유」 kept
  await openPile(p)
  await tile(p, '평가지_1차.pdf').hover()
  await expect(personIcons(p)).toHaveCount(0)
  await expect(box(p).locator('[data-test="pile-share-all"]')).toHaveText('모두 공유')
  await shot(p, 'f-spl-05-desk-no-icons')
  // right-click a tile: the file's menu, not the browser's — and the box stays under it
  await tile(p, '평가지_1차.pdf').click({ button: 'right' })
  const m = menu(p)
  await expect(m).toBeVisible()
  await expect(m.locator('.sub')).toHaveText('평가지_1차.pdf')
  await expect(m.locator('[data-test="file-menu-open"]')).toBeVisible()
  await expect(m.locator('[data-test="file-menu-share"]')).toContainText('팀원에게 공유')
  await expect(m.locator('[data-test="file-menu-filing"]')).toBeVisible()
  await expect(box(p)).toBeVisible()
  await shot(p, 'f-spl-05-desk-tile-menu')
  // 팀원에게 공유: the share picker — the box goes, as 「모두 공유」 does
  await m.locator('[data-test="file-menu-share"]').click()
  await expect(m).toHaveCount(0)
  await expect(picker(p)).toBeVisible()
  await expect(box(p)).toHaveCount(0)
  await expect(picker(p).locator('.row').filter({ hasText: '서하린' })).toBeVisible({ timeout: 15000 })
  await shot(p, 'f-spl-05-desk-picker')
  await closePicker(p)
  // the keyboard: a tile focused, Shift+F10 — the menu, its first item focused; Esc — the focus back on the tile
  await openPile(p)
  const t = tile(p, '실습데이터_매출.xlsx')
  await t.focus()
  await p.keyboard.press('Shift+F10')
  await expect(m).toBeVisible()
  await expect(m.locator('.sub')).toHaveText('실습데이터_매출.xlsx')
  expect(await focused(m.locator('[data-test="file-menu-open"]'))).toBe(true)
  // (review 1) the browser's own menu for the same keys does not come on top: a contextmenu sent right after — to what has the focus then,
  // inside the menu — is cancelled, and no second menu opens
  expect(await contextMenuAt(p.locator(':focus'))).toBe(true)
  await expect(m).toHaveCount(1)
  await p.keyboard.press('Escape')
  await expect(m).toHaveCount(0)
  expect(await focused(t)).toBe(true)
  await expect(box(p)).toBeVisible()
  // the menu key: no menu from its keydown — browsers send it as a contextmenu to the focused tile, and that opens the menu once
  await keydownAt(t, 'ContextMenu')
  await p.waitForTimeout(300)
  await expect(m).toHaveCount(0)
  expect(await contextMenuAt(t)).toBe(true)
  await expect(m).toHaveCount(1)
  await expect(m.locator('.sub')).toHaveText('실습데이터_매출.xlsx')
  await p.keyboard.press('Escape')
  await expect(m).toHaveCount(0)
  expect(await focused(t)).toBe(true)
  // (review 2) the tile's ⋯: Tab from the tile — shown, labelled — Enter: the same menu; Esc: the focus back on the ⋯
  const tm = tileMore(p, '실습데이터_매출.xlsx')
  await expect(tm).toHaveAttribute('aria-label', '실습데이터_매출.xlsx 메뉴 열기')
  await expect(tm).toHaveAttribute('aria-haspopup', 'dialog')
  await expect(t).toHaveAttribute('aria-keyshortcuts', 'Shift+F10')
  expect(await opacity(tm)).toBe(0)
  await p.keyboard.press('Tab')
  expect(await focused(tm)).toBe(true)
  await expect.poll(() => opacity(tm)).toBe(1)
  await shot(p, 'f-spl-05-desk-tile-more')
  await p.keyboard.press('Enter')
  await expect(m.locator('.sub')).toHaveText('실습데이터_매출.xlsx')
  await p.keyboard.press('Escape')
  await expect(m).toHaveCount(0)
  expect(await focused(tm)).toBe(true)
  // (review 4) the same file's menu opened again asks the folder judge nothing more
  const asked = []
  p.on('request', (r) => { if (r.url().includes('/api/filing/suggest')) asked.push(r.url()) })
  const f = tile(p, '일정표.xlsx')
  for (let i = 0; i < 3; i++) {
    await f.click({ button: 'right' })
    await expect(m.locator('.sub')).toHaveText('일정표.xlsx')
    await expect(m.locator('[data-test="file-menu-finding"]')).toHaveCount(0, { timeout: 15000 })
    await p.keyboard.press('Escape')
    await expect(m).toHaveCount(0)
  }
  expect(asked.length).toBeLessThanOrEqual(1)
  await p.keyboard.press('Escape')
  await expect(box(p)).toHaveCount(0)
  // the chat's file cards, right-clicked: the same menu, the same picker
  for (const [el, name] of [[c, '오디오개요_1회차.wav'], [g, '2회차_교육안.md']]) {
    await el.locator('button.file').click({ button: 'right' })
    await expect(m.locator('.sub')).toHaveText(name)
    await m.locator('[data-test="file-menu-share"]').click()
    await expect(picker(p)).toBeVisible()
    await expect(picker(p).locator('.files')).toHaveText(name)
    await closePicker(p)
  }
  expect(p.errors).toEqual([])
  await p.context().close()
  // the right column's list (1600): no person icon on a row, right-clicked the same menu
  const w = await open(browser, HY, WIDE, { theme: 'dark' })
  await w.goto(`/projects/${ROOM.id}`)
  const list = w.locator('[data-testid="artifact-list"]')
  await expect(list).toBeVisible({ timeout: 30000 })
  const r = list.locator('[data-testid="artifact-row"][data-file="일정표.xlsx"]')
  // (the plan's row comes with the plan and moves the rows down: hovered after it, the pointer is on this row)
  await expect(list.locator('[data-testid="artifact-plan"]')).toBeVisible({ timeout: 15000 })
  await r.hover()
  await expect(personIcons(w)).toHaveCount(0)
  // its ⋯ with the pointer (review 2), the same menu
  const rm = list.locator('[data-testid="artifact-drag"][data-file="일정표.xlsx"] [data-testid="artifact-more"]')
  await expect.poll(() => opacity(rm)).toBe(1)
  await expect(r).toHaveAttribute('aria-keyshortcuts', 'Shift+F10')
  await rm.click()
  await expect(menu(w).locator('.sub')).toHaveText('일정표.xlsx')
  await w.keyboard.press('Escape')
  await expect(menu(w)).toHaveCount(0)
  expect(await focused(rm)).toBe(true)
  await r.click({ button: 'right' })
  await expect(menu(w).locator('.sub')).toHaveText('일정표.xlsx')
  await expect(menu(w).locator('[data-test="file-menu-share"]')).toContainText('팀원에게 공유')
  await shot(w, 'f-spl-05-wide-row-menu-dark')
  await menu(w).locator('[data-test="file-menu-share"]').click()
  await expect(picker(w)).toBeVisible()
  expect(w.errors).toEqual([])
  await w.context().close()
})

// (dark first: it looks; light then shares from a chat card too)
for (const theme of ['dark', 'light']) {
  test(`F-SPL-06 휴대폰 390(${theme === 'light' ? '밝은' : '어두운'}): 사람 아이콘 없음 · 더미의 파일 · 채팅 카드를 길게 누르면 파일 메뉴 → 「팀원에게 공유」 창`, async ({ browser }) => {
    const p = await open(browser, HY, PHONE, { theme })
    await toRoom(p)
    await expect(personIcons(p)).toHaveCount(0)
    await openPile(p)
    await expect(personIcons(p)).toHaveCount(0)
    // (a phone's ⋯: no room and no touch — but there for a screen reader and a keyboard)
    const pm = tileMore(p, '과정소개.pptx')
    await expect(pm).toHaveCount(1)
    expect((await pm.boundingBox()).width).toBeLessThanOrEqual(1)
    expect(await pm.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none')
    await shot(p, `f-spl-06-phone-no-icons-${theme}`)
    // a long press on a tile: its menu from the bottom — no text selected, nothing opened
    await press(p, tile(p, '과정소개.pptx'))
    const m = menu(p)
    await expect(m).toBeVisible()
    await expect(m.locator('.sub')).toHaveText('과정소개.pptx')
    await nothingOpened(p)
    expect(await noSelection(p)).toBe('')
    const mb = await inView(m, p)
    expect(mb.y + mb.height).toBeGreaterThan(844 - 2)
    for (const it of await m.getByRole('menuitem').all()) await inView(it, p)
    await noSideScroll(p)
    await shot(p, `f-spl-06-phone-tile-menu-${theme}`)
    await m.locator('[data-test="file-menu-share"]').click()
    await expect(picker(p)).toBeVisible()
    await expect(box(p)).toHaveCount(0)
    await noSideScroll(p)
    await shot(p, `f-spl-06-phone-picker-${theme}`)
    await closePicker(p)
    if (theme === 'light') {
      // a chat file card, held: the same menu, the same picker
      for (const name of ['오디오개요_1회차.wav', '1회차_교육안.md']) {
        const c = card(p, name)
        await c.evaluate((el) => el.scrollIntoView({ block: 'center' }))
        await press(p, c.locator('button.file'))
        await expect(m.locator('.sub')).toHaveText(name)
        await nothingOpened(p)
        expect(await noSelection(p)).toBe('')
        await m.locator('[data-test="file-menu-share"]').click()
        await expect(picker(p)).toBeVisible()
        await expect(picker(p).locator('.files')).toHaveText(name)
        await shot(p, `f-spl-06-phone-card-picker-${name.endsWith('.wav') ? 'card' : 'row'}-light`)
        await closePicker(p)
      }
    }
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}

test('F-SPL-07 휴대폰을 옆으로(844×390): 펼친 상자 · 읽는 계획의 「‹ 산출물」 · 「고치기 · 바뀐 기록」이 화면 안', async ({ browser }) => {
  const p = await open(browser, HY, { ...PHONE, viewport: { width: 844, height: 390 } }, { theme: 'dark' })
  await toRoom(p)
  await openPile(p)
  const b = box(p)
  const top = (await b.boundingBox()).y
  expect(top).toBeGreaterThanOrEqual(0)
  await inView(b.locator('[data-test="pile-plan"]'), p)
  await shot(p, 'f-spl-07-landscape-box')
  await b.locator('[data-test="pile-plan"]').click()
  await expect(b).toHaveAttribute('data-view', 'plan')
  await inView(b, p)
  await inView(b.locator('[data-test="pile-plan-back"]'), p)
  await inView(b.locator('[data-test="pile-plan-edit"]'), p)
  // (the plan scrolls inside its box)
  await b.locator('[data-test="plan-view-last"]').scrollIntoViewIfNeeded()
  await inView(b.locator('[data-test="pile-plan-back"]'), p)
  await noSideScroll(p)
  await shot(p, 'f-spl-07-landscape-plan')
  expect(p.errors).toEqual([])
  await p.context().close()
})

// 2026-12-04 녹화: 「지금 보면 프로젝트 계획이나 이런게 있는데, 여기 산출물이라고 표현하기 보다는 프로젝트 원칙? 이런식으로 가는게 좋을 것 같고」
// (spec chat-artifacts 「프로젝트 원칙은 산출물이 아니다」)
test('F-SPL-08 프로젝트 원칙은 산출물이 아니다 — 1600: 「프로젝트 원칙」 무리 아래 줄을 긋고 「산출물 19」(파일만) · 390: 더미 19 · 「산출물 · 원칙」 · 원칙 카드 아래 「이 프로젝트의 산출물 19개」', async ({ browser }) => {
  const y = async (l) => (await l.boundingBox()).y
  for (const theme of ['light', 'dark']) {
    // the wide page: the right column — the principles first, a group of their own, then the outputs (the files alone)
    const w = await open(browser, HY, WIDE, { theme })
    await w.goto(`/projects/${ROOM.id}`)
    const list = w.locator('[data-testid="artifact-list"]')
    await expect(list).toBeVisible({ timeout: 30000 })
    const head = list.locator('[data-testid="principles-head"]')
    await expect(head).toHaveText('프로젝트 원칙', { timeout: 15000 })
    const row = list.locator('[data-testid="artifact-plan"]')
    await expect(row.locator('[data-testid="artifact-plan-intent"]')).toHaveText(INTENT)
    const outs = list.locator('[data-testid="outputs-head"]')
    await expect(outs.locator('.title')).toHaveText('산출물')
    await expect(list.locator('[data-testid="artifact-count"]')).toHaveText(String(NAMES.length))
    await expect(list).toHaveAttribute('aria-label', `이 프로젝트의 산출물 ${NAMES.length}개`)
    // top to bottom: 「프로젝트 원칙」 · its row · (a hairline) 「산출물 19」 · the files — the principles are no row of the files
    expect(await y(head)).toBeLessThan(await y(row))
    expect(await y(row)).toBeLessThan(await y(outs))
    expect(await y(outs)).toBeLessThan(await y(list.locator('[data-testid="artifact-row"]').first()))
    expect(await outs.evaluate((el) => parseFloat(getComputedStyle(el).borderTopWidth))).toBeGreaterThan(0)
    await expect(list.locator('.rows [data-testid="artifact-plan"]')).toHaveCount(0)
    await expect(list.locator('[data-testid="artifact-row"]')).toHaveCount(NAMES.length)
    await expect(list).not.toContainText('프로젝트 계획')
    // the room's chip at its top: the same name
    await expect(w.getByTestId('project-plan-chip')).toContainText('프로젝트 원칙')
    await expect(w.getByTestId('project-plan-chip')).not.toContainText('계획')
    await noSideScroll(w)
    await shot(w, `f-spl-08-wide-principles-${theme}`)
    // pressed: the sheet, by the same name
    await row.click()
    const sheet = w.locator('[data-testid="project-plan-sheet"]')
    await expect(sheet.locator('h2')).toHaveText('프로젝트 원칙')
    await expect(sheet).toHaveAttribute('aria-label', '프로젝트 원칙')
    await expect(sheet.locator('.foot-note')).toContainText('원칙을 고쳐도')
    expect(w.errors).toEqual([])
    await w.context().close()

    // a phone: the pile counts the files alone, its name 「산출물 · 원칙」; open, the principles' card over a hairline and the files' caption
    const p = await open(browser, HY, PHONE, { theme })
    await toRoom(p)
    await expect(pile(p)).toHaveAttribute('aria-label', `이 프로젝트의 산출물 ${NAMES.length}개 · 프로젝트 원칙 펼치기`)
    await shot(p, `f-spl-08-phone-pile-${theme}`)
    await openPile(p)
    const b = box(p)
    const planCard = b.locator('[data-test="pile-plan"]')
    await expect(planCard.locator('b')).toHaveText('프로젝트 원칙')
    const cap = b.locator('[data-test="pile-outputs"]')
    await expect(cap).toContainText(`이 프로젝트의 산출물 ${NAMES.length}개`)
    expect(await y(planCard)).toBeLessThan(await y(cap))
    expect(await cap.evaluate((el) => parseFloat(getComputedStyle(el).borderTopWidth))).toBeGreaterThan(0)
    await expect(b.locator('[data-test="pile-item"]')).toHaveCount(NAMES.length)
    await expect(b.locator('[data-test="pile-item"] [data-test="pile-plan"]')).toHaveCount(0)
    await expect(b).not.toContainText('프로젝트 계획')
    await inView(b, p)
    await noSideScroll(p)
    await shot(p, `f-spl-08-phone-box-${theme}`)
    // read in the box: its title the same
    await planCard.click()
    await expect(b.locator('.ptitle')).toHaveText('프로젝트 원칙')
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})
