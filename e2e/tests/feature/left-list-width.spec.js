// 프로젝트 · 프로세스 목록은 휴대폰과 넓은 화면 사이 폭에서도 왼쪽에 (스펙 openspec/specs/left-list-width, 화면 views/MainView.vue ·
// src/leftColumn.js · components/ProjectList.vue · RoutineList.vue). 2026-12-08 사용자(태블릿 가로, CSS 폭 약 1000px — 녹화 27초):
// 「와이드 모드 태블릿 모드 사이즈에서 지금 프로젝트에 대해서 왼쪽에 프로젝트 목록이 아예 나오지 않는 문제가 있어요. 이거를 이렇게 세로로
// 만들어보면 여기가 잘 나오거든요. … 선택도 잘 되고요.」 — 펜으로 왼쪽에 세로 목록 기둥을 그리고 내용을 오른쪽으로 미는 화살표를 그렸다.
// 원인: 휴대폰(창 ≤ 760, 목록은 페이지 하나)과 넓은 페이지(> 1000, 옆 칸 420px) 사이에는 목록의 자리가 없었다(leftColumnPlace 'none',
// MainView 의 ProjectList · RoutineList 는 wide 를 요구). #240(home-dock-tablet-width)이 Home 만 고친 같은 빈틈이다.
//   F-LLT-01 사용자 상황 그대로: 가로 태블릿 1000 · 터치 · 「프로젝트」 → 왼쪽에 좁은 기둥(300px), 안내 · 입력창은 그 오른쪽 → 프로젝트를
//            누르면 열리고 대화는 기둥 오른쪽 · Home 단추와 겹치지 않음
//   F-LLT-02 「프로세스」(지도 없는 회사: 진행 목록) — 같은 기둥, 고르면 그 프로세스 화면이 기둥 오른쪽에
//   F-LLT-03 폭마다(1024 · 1000 · 900 · 800 가로, 768 세로) × 프로젝트 · 프로세스: 목록이 화면 안에 보이고 고르면 열린다
//   F-LLT-04 돌리기: 1000 → 768 → 1000 → 390 → 1000 — 고른 프로젝트는 그대로, 자리만 다시
//   F-LLT-05 너무 좁으면: 태블릿 1000 에 문서를 옆에 열면 목록은 접히고 머리줄의 「프로젝트」 단추 → 채팅 위 패널 → 고르면 열리고 접힘
//   F-LLT-06 PC 1280 에 메신저를 붙여 둠(페이지 868): 좁은 기둥 · 메신저와 겹치지 않음
//   F-LLT-07 회귀: PC 1280 은 옆 칸 420px 그대로, 휴대폰 390 은 목록 페이지 그대로
//   F-LLT-08 밤 테마(태블릿 1000): 기둥의 글이 밝게 읽힌다
// 자기 스택(lib/localStack.js: 회사 left-list-ui 의 BFF + Vite, 8951 · 5351 부터 빈 포트 — RT_API_FROM · RT_WEB_FROM)을 띄우고 지운다. 모델 ·
// 에이전트 · 오피스 호스트 · 회사 지도(Ontological)는 부르지 않는다. 사람 · 회사는 지어낸 것(윤가람 · 가나정밀).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/left-list-width.spec.js
import { test, expect } from '@playwright/test'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { XLSX, MIME } from '../../lib/seed.js'

const TENANT = 'left-list-ui'
const NOWHERE = 'http://127.0.0.1:9'
const SHOTS = path.join(REPO, 'openspec/specs/left-list-width/e2e/results')
// the top bar's height (TopBar .top)
const TOP = 68
// the column's widths (src/leftColumn.js LEFT_W · SLIM_W)
const WIDE_COL = 420
const SLIM_COL = 300
const HEIGHT = { 390: 844, 768: 1024, 800: 500, 900: 600, 1000: 750, 1024: 768, 1280: 800 }
// a phone (≤ 760), a tablet (a finger, no hover) or a PC
const deviceAt = (w, h = HEIGHT[w] || 800) => (w <= 1024 ? { viewport: { width: w, height: h }, hasTouch: true, isMobile: true } : { viewport: { width: w, height: h } })
// where the list lies with no document: a phone's page of its own, the slim column (a tablet), the column beside the chat (a wide page)
const placeAt = (pageW) => (pageW <= 760 ? 'page' : pageW <= 1000 ? 'slim' : 'column')
const PROJECTS = ['가나정밀 브래킷 300개 견적', '가나정밀 3분기 납품 일정', '2공장 품질 회의 준비', '출하 검사 보고서 정리', '알루미늄 판재 구매 요청']
const ROUTINES = ['출하 검사 · 가나정밀 브래킷', '구매 요청 승인 · 알루미늄 판재', '견적 검토 · 브래킷 300개']
test.use({ channel: 'chromium' })
test.describe.configure({ mode: 'serial' })

let S = null
let GR = null
let xlsx = null
const pid = {}
const iid = {}
test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM || 8951), webFrom: Number(process.env.RT_WEB_FROM || 5351), env: {
    PRO_LLM_BASE_URL: NOWHERE + '/v1', PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_MEMENTO_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
  } })
  console.log(`[left-list] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  GR = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  await S.join(GR)
  await S.api(GR.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  await seed()
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  if (GR) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [GR.id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [GR.id]).catch(() => {})
    await S.q('delete from pro_actions where user_id=$1', [GR.id]).catch(() => {})
  }
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

// projects with a short talk each, and three classic process instances of mine (one waiting on me) — as the server would have left them
async function seed() {
  let t = Date.now() - 3_600_000
  for (const title of PROJECTS) {
    const [r] = await S.q(`insert into pro_threads (user_id, kind, title, updated_at) values ($1,'project',$2, to_timestamp($3/1000.0)) returning id`, [GR.id, title, t += 60_000])
    pid[title] = r.id
    await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'user','text',$2, to_timestamp($3/1000.0))`, [r.id, { text: `「${title}」 진행 상황을 정리해 줘` }, t])
    await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'agent','text',$2, to_timestamp($3/1000.0))`, [r.id, { text: `「${title}」 진행 상황을 세 줄로 정리했어요.\n\n- 담당: 정하윤\n- 다음 단계: 검토 회의\n- 마감: 12월 19일` }, t + 1000])
  }
  const DEF = `rt_llt_${crypto.randomBytes(3).toString('hex')}`
  const def = { activities: [{ id: 'check', name: '출하 검사', role: '품질 담당', type: 'userTask' }], events: [{ id: 'start', type: 'startEvent' }, { id: 'end', type: 'endEvent' }],
    gateways: [], roles: [{ name: '품질 담당' }], sequences: [{ id: 's1', source: 'start', target: 'check' }, { id: 's2', source: 'check', target: 'end' }] }
  await S.q(`insert into proc_def (id, name, definition, type, tenant_id, isdeleted) values ($1,$2,$3,'bpmn',$4,false)`, [DEF, '납품 검사', def, TENANT])
  for (const [i, name] of ROUTINES.entries()) {
    const inst = `${DEF}.${crypto.randomUUID()}`
    iid[name] = inst
    await S.q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, status, current_activity_ids, participants, tenant_id, start_date, updated_at)
               values ($1,$2,$3,'RUNNING',$4,$5,$6, now() - make_interval(mins => $7), now() - make_interval(mins => $7))`, [inst, name, DEF, ['check'], [GR.id], TENANT, 30 + i * 10])
    if (i === 0) {
      await S.q(`insert into todolist (id, tenant_id, user_id, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, start_date)
                 values (gen_random_uuid(),$1,$2,$3,$3,$4,'check','출하 검사','IN_PROGRESS', now())`, [TENANT, GR.id, inst, DEF])
    }
  }
  // a document to open beside the page
  const buf = await XLSX([['주차', '품목', '수량'], ['1주', '브래킷 A', 120], ['2주', '브래킷 B', 80], ['3주', '커버 플레이트', 200]])
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/attachments`, { method: 'POST', body: buf,
    headers: { Authorization: `Bearer ${GR.token}`, 'Content-Type': MIME.xlsx, 'X-File-Name': encodeURIComponent('가나정밀 납품 일정.xlsx') } })
  if (!r.ok) throw new Error(`upload: ${r.status} ${await r.text()}`)
  xlsx = await r.json()
}

async function open(browser, opts, { theme = 'light', dock = null } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, locale: 'ko-KR' })
  await ctx.addInitScript(([s, th, d]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    localStorage.setItem('pgl-chat-thread-list', '0')
    if (d) localStorage.setItem('pgl-messenger-dock', JSON.stringify({ dock: d, width: 400 }))
  }, [JSON.stringify(GR.session), theme, dock])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const LIST = { projects: 'aside.plist', routines: 'aside.rlist' }
const list = (p, kind) => p.locator(LIST[kind])
const tab = (p, id) => p.locator(`header.top nav.seg button[data-tab="${id}"]`)
// a finger on a tab's middle (on a tablet 768 · 800 「프로세스」 used to lie half under 「메시지」 and this pressed its left end — fixed by
// header-tabs-no-overlap, header-tabs.spec.js)
const tapTab = (p, id) => tab(p, id).tap()
const homeBtn = (p) => p.locator('header.top button.home')
const fold = (p) => p.locator('[data-testid="left-fold"]')
const sheet = (p) => p.locator('[data-test="office-sheet"] .sheet')
const row = (p, kind, name) => (kind === 'projects' ? list(p, kind).locator(`button.item[data-project="${pid[name]}"]`) : list(p, kind).locator(`button.item[data-inst="${iid[name]}"]`))
const store = (p, fn, arg) => p.evaluate(([f, a]) => {
  const app = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app')
  // eslint-disable-next-line no-new-func
  return new Function('app', 'a', `return (${f})(app, a)`)(app, a)
}, [String(fn), arg])
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
async function shot(p, name) {
  await p.waitForFunction(() => !document.querySelector('[class*="-enter-active"], [class*="-leave-active"]'), null, { timeout: 5000 }).catch(() => {})
  await calm(p)
  await p.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
const overlap = (a, b) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5

// The list is on the screen where it should be: drawn, its box inside the window and taller than nothing, its rows under the top bar and
// pressable (the point in a row's middle is the row's); beside the chat (slim · column) the chat starts right of it
async function seen(p, kind, w, h, place) {
  const l = list(p, kind)
  await expect(l, `${w}px: ${kind} 목록이 그려진다`).toHaveCount(1, { timeout: 15_000 })
  await expect(l).toBeVisible()
  await calm(p)
  const b = await l.boundingBox()
  expect(b.x, `${w}px: 목록 왼쪽이 화면 안`).toBeGreaterThanOrEqual(-0.5)
  expect(b.x + b.width, `${w}px: 목록 오른쪽이 화면 안`).toBeLessThanOrEqual(w + 0.5)
  expect(b.y + b.height, `${w}px: 목록 아래가 화면 안`).toBeLessThanOrEqual(h + 0.5)
  expect(b.height, `${w}px: 목록 높이`).toBeGreaterThan(0)
  if (place === 'slim') { await expect(l).toHaveClass(/\bslim\b/); expect(Math.round(b.width)).toBe(SLIM_COL) }
  if (place === 'column') { await expect(l).not.toHaveClass(/\b(slim|over|mobile)\b/); expect(Math.round(b.width)).toBe(WIDE_COL) }
  if (place === 'page') await expect(l).toHaveClass(/\bmobile\b/)
  if (place === 'over') { await expect(l).toHaveClass(/\bover\b/); expect(b.y).toBeGreaterThanOrEqual(TOP) }
  const first = l.locator('button.item').nth(kind === 'projects' ? 1 : 0)
  await expect(first).toBeVisible()
  const r = await first.boundingBox()
  expect(r.y, `${w}px: 첫 줄이 머리줄 아래`).toBeGreaterThanOrEqual(TOP)
  expect(r.x + r.width, `${w}px: 첫 줄이 화면 안`).toBeLessThanOrEqual(w + 0.5)
  const hit = await p.evaluate(([x, y, sel]) => !!document.elementFromPoint(x, y)?.closest(sel), [r.x + Math.min(r.width / 2, 60), r.y + r.height / 2, LIST[kind]])
  expect(hit, `${w}px: 첫 줄을 누르면 목록이 받는다`).toBe(true)
  if (place === 'slim' || place === 'column') {
    const c = await p.locator('.center').boundingBox()
    expect(c.x, `${w}px: 내용은 목록 오른쪽`).toBeGreaterThanOrEqual(b.x + b.width - 0.5)
  }
  return b
}
// a project picked: its room opens (its address, its row marked, its talk on screen right of the list)
async function picked(p, kind, name, b = null) {
  if (kind === 'projects') {
    await expect(p).toHaveURL(new RegExp(`/projects/${pid[name]}(\\?[^/]*)?$`))
    await expect(p.getByText(`「${name}」 진행 상황을 세 줄로 정리했어요.`).first()).toBeVisible({ timeout: 20_000 })
  } else {
    await expect(p).toHaveURL(new RegExp(`/routines/${encodeURIComponent(iid[name]).replace(/\./g, '\\.')}$`))
    await expect(p.locator('[data-test="instance-card"]')).toBeVisible({ timeout: 20_000 })
  }
  if (b) {
    const msg = kind === 'projects' ? p.getByText(`「${name}」 진행 상황을 세 줄로 정리했어요.`).first() : p.locator('[data-test="instance-card"]')
    const m = await msg.boundingBox()
    expect(m.x, '고른 것의 내용은 목록 오른쪽').toBeGreaterThanOrEqual(b.x + b.width - 0.5)
  }
}
async function openDoc(p) {
  await store(p, (app, a) => app.setOfficeDoc(a), { url: xlsx.url, name: '가나정밀 납품 일정.xlsx' })
  await expect(p.locator('[data-test="office-sheet"]')).toHaveClass(/\bside\b/, { timeout: 20_000 })
  await expect(sheet(p)).toBeVisible()
}

test('F-LLT-01 사용자 상황 그대로 — 가로 태블릿 1000 · 터치: 「프로젝트」 → 왼쪽에 300px 기둥, 안내 · 입력창은 오른쪽, 누르면 열림 · Home 과 겹치지 않음', async ({ browser }) => {
  const w = 1000, h = HEIGHT[w]
  const p = await open(browser, deviceAt(w))
  await p.goto('/chat')
  await expect(tab(p, 'project')).toBeVisible({ timeout: 30_000 })
  // the person's press
  await tapTab(p, 'project')
  await expect(p).toHaveURL(/\/projects$/)
  const b = await seen(p, 'projects', w, h, 'slim')
  // the line about projects and the new project's composer are right of the column, not under it
  const np = await p.getByText('프로젝트는 장기적인 작업과', { exact: false }).first().boundingBox()
  expect(np.x, '안내는 목록 오른쪽').toBeGreaterThanOrEqual(b.x + b.width)
  const box = await p.locator('.center textarea, .center [contenteditable="true"]').first().boundingBox()
  expect(box.x, '입력창은 목록 오른쪽').toBeGreaterThanOrEqual(b.x + b.width)
  expect(box.x + box.width, '입력창이 화면 안').toBeLessThanOrEqual(w + 0.5)
  for (const name of PROJECTS) await expect(row(p, 'projects', name)).toBeVisible()
  // (nothing folded here: the top bar has no list button)
  await expect(fold(p)).toHaveCount(0)
  await shot(p, 'llt-01-tablet-1000-projects')
  // a project picked with a finger: it opens right of the column, its row marked
  await row(p, 'projects', '가나정밀 3분기 납품 일정').tap()
  await picked(p, 'projects', '가나정밀 3분기 납품 일정', b)
  await expect(row(p, 'projects', '가나정밀 3분기 납품 일정')).toHaveClass(/\bon\b/)
  await seen(p, 'projects', w, h, 'slim')
  await shot(p, 'llt-01-tablet-1000-picked')
  // another one
  await row(p, 'projects', '2공장 품질 회의 준비').tap()
  await picked(p, 'projects', '2공장 품질 회의 준비', b)
  // Home (#240): from a project the round button goes to the chat — no list there, Home over the chat when opened; never both
  await homeBtn(p).tap()
  await expect(p).toHaveURL(/\/chat$/)
  await expect(list(p, 'projects')).toHaveCount(0)
  if ((await homeBtn(p).getAttribute('aria-label')) === 'Home 펼치기') await homeBtn(p).tap()
  await expect(p.locator('.content > aside.dock')).toHaveClass(/\bover\b/)
  await expect(list(p, 'projects')).toHaveCount(0)
  await tapTab(p, 'project')
  await seen(p, 'projects', w, h, 'slim')
  await expect(p.locator('.content > aside.dock')).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-LLT-02 「프로세스」(지도 없는 회사) — 가로 태블릿 1000: 진행 목록이 같은 기둥에, 고르면 그 프로세스 화면이 오른쪽에', async ({ browser }) => {
  const w = 1000, h = HEIGHT[w]
  const p = await open(browser, deviceAt(w))
  await p.goto('/chat')
  await expect(tab(p, 'routine')).toBeVisible({ timeout: 30_000 })
  await tapTab(p, 'routine')
  // (「프로세스」 opens the process boards — the instances' list is the link on them)
  await expect(p).toHaveURL(/\/boards$/)
  await p.getByTestId('board-hub-list').tap()
  await expect(p).toHaveURL(/\/routines$/)
  const b = await seen(p, 'routines', w, h, 'slim')
  for (const name of ROUTINES) await expect(row(p, 'routines', name)).toBeVisible()
  const np = await p.getByText('프로세스는 정해진 절차를', { exact: false }).first().boundingBox()
  expect(np.x, '안내는 목록 오른쪽').toBeGreaterThanOrEqual(b.x + b.width)
  await shot(p, 'llt-02-tablet-1000-routines')
  await row(p, 'routines', ROUTINES[0]).tap()
  await picked(p, 'routines', ROUTINES[0], b)
  await expect(row(p, 'routines', ROUTINES[0])).toHaveClass(/\bon\b/)
  await shot(p, 'llt-02-tablet-1000-routine-picked')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-LLT-03 폭마다 — 1024 · 1000 · 900 · 800 가로, 768 세로 × 프로젝트 · 프로세스: 목록이 화면 안에 보이고 고르면 열린다', async ({ browser }) => {
  for (const w of [1024, 1000, 900, 800, 768]) {
    const h = HEIGHT[w]
    const p = await open(browser, deviceAt(w))
    await p.goto('/chat')
    await expect(tab(p, 'project')).toBeVisible({ timeout: 30_000 })
    await tapTab(p, 'project')
    let b = await seen(p, 'projects', w, h, placeAt(w))
    await shot(p, `llt-03-${w}-projects`)
    await row(p, 'projects', PROJECTS[0]).tap()
    await picked(p, 'projects', PROJECTS[0], b)
    await seen(p, 'projects', w, h, placeAt(w))
    await shot(p, `llt-03-${w}-project-picked`)
    await tapTab(p, 'routine')
    await p.getByTestId('board-hub-list').tap()
    b = await seen(p, 'routines', w, h, placeAt(w))
    await row(p, 'routines', ROUTINES[1]).tap()
    await picked(p, 'routines', ROUTINES[1], b)
    await shot(p, `llt-03-${w}-routine-picked`)
    expect(p.errors, `${w}px`).toEqual([])
    await p.context().close()
  }
})

test('F-LLT-04 돌리기 — 1000 → 768 → 1000 → 390 → 1000: 고른 프로젝트는 그대로, 자리만 다시 정한다', async ({ browser }) => {
  const p = await open(browser, deviceAt(1000))
  await p.goto('/projects')
  await seen(p, 'projects', 1000, HEIGHT[1000], 'slim')
  const name = '출하 검사 보고서 정리'
  await row(p, 'projects', name).tap()
  await picked(p, 'projects', name)
  for (const [w, h] of [[768, 1024], [1000, 750], [390, 844], [1000, 750]]) {
    await p.setViewportSize({ width: w, height: h })
    await expect(p, `${w}px: 같은 프로젝트`).toHaveURL(new RegExp(`/projects/${pid[name]}$`))
    await expect(p.getByText(`「${name}」 진행 상황을 세 줄로 정리했어요.`).first()).toBeVisible()
    if (w <= 760) {
      // a phone: the project's chat in full, its list a page of its own behind ≡
      await expect(list(p, 'projects')).toHaveCount(0)
      await expect(p.locator('header.top button.home[aria-label="프로젝트 목록"]')).toBeVisible()
    } else {
      const b = await seen(p, 'projects', w, h, 'slim')
      await expect(row(p, 'projects', name)).toHaveClass(/\bon\b/)
      await picked(p, 'projects', name, b)
    }
    await shot(p, `llt-04-turn-${w}`)
  }
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-LLT-05 너무 좁으면 — 가로 태블릿 1000 에 문서를 옆에 열면 목록은 접히고, 머리줄의 「프로젝트」 단추로 채팅 위에 펼쳐 고르면 열린다', async ({ browser }) => {
  const w = 1000, h = HEIGHT[w]
  const p = await open(browser, deviceAt(w))
  await p.goto(`/projects/${pid[PROJECTS[1]]}`)
  await picked(p, 'projects', PROJECTS[1])
  await seen(p, 'projects', w, h, 'slim')
  await openDoc(p)
  // the page holds the slim column, the chat and the document side by side no more: folded, its button beside Home
  await expect(list(p, 'projects')).toHaveCount(0)
  await expect(fold(p)).toBeVisible()
  await expect(fold(p)).toHaveAttribute('aria-label', '프로젝트 목록 펼치기')
  await shot(p, 'llt-05-doc-1000-folded')
  await fold(p).tap()
  const b = await seen(p, 'projects', w, h, 'over')
  expect(overlap(b, await sheet(p).boundingBox()), '목록과 문서').toBe(false)
  await shot(p, 'llt-05-doc-1000-over')
  await row(p, 'projects', PROJECTS[3]).tap()
  await expect(p).toHaveURL(new RegExp(`/projects/${pid[PROJECTS[3]]}$`))
  await expect(list(p, 'projects'), '고르면 다시 접힘').toHaveCount(0)
  await expect(fold(p)).toBeVisible()
  // its button again puts it away, and so does Esc
  await fold(p).tap()
  await expect(list(p, 'projects')).toHaveClass(/\bover\b/)
  await expect(fold(p)).toHaveAttribute('aria-label', '프로젝트 목록 접기')
  await fold(p).tap()
  await expect(list(p, 'projects')).toHaveCount(0)
  await fold(p).tap()
  await expect(list(p, 'projects')).toHaveClass(/\bover\b/)
  await p.keyboard.press('Escape')
  await expect(list(p, 'projects')).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-LLT-06 PC 1280 에 메신저를 붙여 둠(페이지 868) — 프로젝트 목록은 좁은 기둥, 메신저와 겹치지 않음', async ({ browser }) => {
  const w = 1280, h = 800
  const p = await open(browser, deviceAt(w, h), { dock: 'right' })
  await p.goto('/projects')
  await expect(tab(p, 'project')).toBeVisible({ timeout: 30_000 })
  await p.locator('button.msg-btn').click()
  const m = p.locator('[data-test="messenger"]')
  await expect(m).toHaveAttribute('data-dock', 'right', { timeout: 20_000 })
  const b = await seen(p, 'projects', w, h, 'slim')
  await calm(p)
  expect(overlap(b, await m.boundingBox()), '목록과 메신저').toBe(false)
  await row(p, 'projects', PROJECTS[2]).click()
  await picked(p, 'projects', PROJECTS[2], b)
  await shot(p, 'llt-06-messenger-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-LLT-07 회귀 — PC 1280 은 옆 칸 420px, 휴대폰 390 은 목록 페이지 그대로', async ({ browser }) => {
  let p = await open(browser, deviceAt(1280))
  await p.goto('/projects')
  let b = await seen(p, 'projects', 1280, 800, 'column')
  await row(p, 'projects', PROJECTS[0]).click()
  await picked(p, 'projects', PROJECTS[0], b)
  await shot(p, 'llt-07-pc-1280')
  await p.goto('/routines')
  b = await seen(p, 'routines', 1280, 800, 'column')
  expect(p.errors).toEqual([])
  await p.context().close()
  p = await open(browser, deviceAt(390))
  await p.goto('/chat')
  await expect(tab(p, 'project')).toBeVisible({ timeout: 30_000 })
  await tapTab(p, 'project')
  b = await seen(p, 'projects', 390, 844, 'page')
  expect(Math.round(b.width)).toBe(390)
  await shot(p, 'llt-07-phone-390')
  await row(p, 'projects', PROJECTS[0]).tap()
  await picked(p, 'projects', PROJECTS[0])
  await expect(list(p, 'projects')).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-LLT-08 밤 테마 — 가로 태블릿 1000: 기둥의 글이 밝게 읽힌다', async ({ browser }) => {
  const w = 1000, h = HEIGHT[w]
  const p = await open(browser, deviceAt(w), { theme: 'dark' })
  await p.goto(`/projects/${pid[PROJECTS[1]]}?hour=22`)
  await picked(p, 'projects', PROJECTS[1])
  expect(await p.evaluate(() => document.documentElement.dataset.theme)).toBe('dark')
  await seen(p, 'projects', w, h, 'slim')
  const color = await row(p, 'projects', PROJECTS[1]).evaluate((el) => getComputedStyle(el).color)
  const [r, g, bl] = (color.match(/\d+(\.\d+)?/g) || []).map(Number)
  expect((r + g + bl) / 3, `고른 줄의 글 색 ${color}`).toBeGreaterThan(150)
  await shot(p, 'llt-08-dark-tablet-1000')
  expect(p.errors).toEqual([])
  await p.context().close()
})
