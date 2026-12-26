// 프로젝트 패널 — 원칙 · 마일스톤 · 사람은 접히고, 산출물이 남는 높이를 차지한다(변경 openspec/changes/project-panel-files-room, 스펙
// specs/chat-artifacts 「프로젝트 패널의 원칙 · 마일스톤 · 사람은 접히고 산출물이 남는 높이를 쓴다」, 화면 ArtifactList.vue ·
// ProjectMilestones.vue · ProjectMembers.vue · src/panelFolds.js). 2026-12-08 녹화: 「이 산출물 패널 보면 이게 너무 좁아, 이거 너무 작아 …
// 이런 걸 좀 접을 수 있게 하면 좋을까? … 이 산출물 폴더를 좀 크게」 — PC 넓은 화면의 프로젝트 방에서 오른쪽 패널의 산출물이 한두 줄만 보였다.
// 오른쪽 목록은 왼쪽 칸(420) + 목록(300) + 채팅(592) = 1312px 이상에서만 보인다 — 1280 폭은 묶음 상자(F-PPF-08). 낮은 노트북 화면은 1440×800 으로 잰다.
//   F-PPF-01 1440×800 프로젝트 방(원칙 · 마일스톤 2 · 사람 3 · 산출물 36): 산출물이 6줄 이상 보인다 — 1440×900 · 1728×1117 의 줄 수도 잰다
//            (고치기 전 코드에서는 실패한다: 패널의 세 칸이 늘 펼쳐져 산출물이 한 줄도 다 보이지 않음)
//   F-PPF-02 사람 머리를 누르면 펼쳐지고(사람 줄 · 안내 글), 다시 누르면 「사람 3」과 얼굴로 접힌다 — 접힌 칸의 내용은 읽히지 않는다
//   F-PPF-03 새로고침해도 사람이 고른 접힘(사람 펼침 · 원칙 접힘)이 그대로다
//   F-PPF-04 「크게 보기」: 셋이 한꺼번에 접히고 산출물 줄이 는다 → 다시 누르면 누르기 전 그대로
//   F-PPF-05 키보드: Tab 으로 머리 · ⓘ · 「크게 보기」에 가서 Enter 로 접고 편다
//   F-PPF-06 1728×1117: 기본값 그대로(원칙 · 마일스톤 펼침, 사람 접힘), 아무것도 저절로 접히지 않고 산출물이 넉넉히 보인다
//   F-PPF-07 밤 테마 1440×800: 접힌 머리의 요약이 한 줄로 잘리고 패널 밖으로 넘치지 않는다
//   F-PPF-08 PC 1280×800 · 휴대폰 390 묶음 상자: 같은 머리로 접히고 펼쳐진다(사람은 처음에 접힘, 「초대」는 그대로) · 옆으로 넘치지 않는다 · 상자의
//            원칙 카드 · 파일 그대로
//   F-PPF-09 1440×800: 저절로 접힌 마일스톤을 사람이 펼치면 다시 접히지 않고, 대신 원칙이 접힌다(산출물은 둘 다 펼쳐 둘 때보다 많이 보인다)
// 자기 스택(lib/localStack.js — 회사 panel-files-room 의 BFF + Vite, 8860~ · 5260~ 의 빈 곳)을 띄우고 지운다. 모델 · 에이전트는 부르지 않는다
// (방 · 원칙 · 마일스톤 · 사람 · 파일 카드를 DB 에 바로 넣는다). 사람 · 회사는 지어낸 것이다(윤가람 · 정하윤 · 백도현, 가나정밀).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run panel-files -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-panel-files-room.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial', timeout: 300_000 })
test.use({ actionTimeout: 30_000, navigationTimeout: 120_000 })
const SHOTS = path.join(REPO, 'openspec/specs/chat-artifacts/e2e/results')
const at = (width, height) => ({ viewport: { width, height }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' })
// (the list beside the chat needs 420 + 300 + 592 = 1312 px: a laptop's short page is 1440×800 — 1280 shows the pile)
const D800 = at(1440, 800)
const P1280 = at(1280, 800)
const D900 = at(1440, 900)
const D1117 = at(1728, 1117)
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'panel-files-room'
const PORTS = [Number(process.env.RT_API_FROM) || 8860, Number(process.env.RT_WEB_FROM) || 5260]
const TITLE = '가나정밀 설비 점검'
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const DAY = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)

// the project's files: three folders and the rest at the top — 29 rows at the top of the folder view, 36 files
const FOLDERS = { 점검표: ['라인1 점검표.xlsx', '라인2 점검표.xlsx', '프레스 점검표.xlsx', '컨베이어 점검표.xlsx'], 사진: ['유압 게이지.png', '벨트 장력.png', '배전반.png'], 보고서: ['1차 보고서 초안.docx', '1차 보고서.pdf', '개선안 요약.md'] }
const TOP = ['설비 목록.xlsx', '점검 일정.md', '안전 수칙.pdf', '라인1 배치도.png', '라인2 배치도.png', '유압 점검 기록.md', '모터 진동 측정.xlsx', '부품 교체 이력.xlsx',
  '견적서.hwp', '계약서 사본.pdf', '회의록 12-01.md', '회의록 12-04.md', '회의록 12-07.md', '현장 사진 목록.md', '설비 사양서.pdf', '점검 체크리스트.docx', '개선 제안.pptx',
  '예산안.xlsx', '작업 지시서.docx', '협력사 연락처.md', '소모품 목록.xlsx', '윤활유 사양.pdf', '정비 매뉴얼.pdf', '교육 자료.pptx', '설문 결과.xlsx', '최종 점검 요약.md']
const FILES = [...Object.entries(FOLDERS).flatMap(([dir, names]) => names.map((n) => ({ name: n, path: `${dir}/${n}` }))), ...TOP.map((n) => ({ name: n }))]
const PLAN = { v: 1, intent: '가나정밀 라인1 · 라인2 설비 점검 결과를 보고서와 개선안으로 정리한다', deliverables: [{ text: '1차 점검 보고서' }, { text: '라인2 개선안' }], tools: [], constraints: [], decisions: [] }

let S, GARAM, HAYUN, DOHYUN, PRJ
test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: PORTS[0], webFrom: PORTS[1], env: {
    PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE,
    PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_TZ: 'Asia/Seoul',
  } })
  console.log(`[${TENANT}] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  GARAM = await S.person(`pro-rt-ppf-${TENANT}-a@uengine.org`, '윤가람')
  HAYUN = await S.person(`pro-rt-ppf-${TENANT}-b@uengine.org`, '정하윤')
  DOHYUN = await S.person(`pro-rt-ppf-${TENANT}-c@uengine.org`, '백도현')
  for (const p of [GARAM, HAYUN, DOHYUN]) await S.join(p)
  await S.api(GARAM.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  // the room: its principles, two milestones, three people (one invited, not answered), 36 files over the last days
  ;[{ id: PRJ }] = await S.q(`with t as (insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning id, kind) insert into pro_projects(id,kind,tenant_id) select id, kind, $3 from t returning id`, [GARAM.id, TITLE, TENANT])
  await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'user','text',$2)`, [PRJ, { text: '라인1 · 라인2 점검 자료를 정리해 줘' }])
  await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'system','note',$2)`, [PRJ, { projectNote: { ...PLAN, editedBy: 'assistant' } }])
  const ms = [{ title: '1차 점검 보고서 납품', date: DAY(10), kind: 'due' }, { title: '라인2 개선안 검토', date: DAY(13), end: DAY(15), kind: 'event' }]
    .map((it, i) => ({ id: (0xb0000000 + i).toString(16), by: 'person', at: new Date().toISOString(), ...it }))
  await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'system','note',$2)`, [PRJ, { projectMilestones: { v: 1, items: ms, editedBy: 'person', updatedAt: new Date().toISOString() } }])
  await S.q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4), ($1,$5,'invited',$3,$4)`, [PRJ, HAYUN.id, GARAM.id, TENANT, DOHYUN.id])
  for (const [i, f] of FILES.entries()) {
    await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent','file',$2, now() - ($3 || ' hours')::interval)`,
      [PRJ, { name: f.name, ...(f.path ? { path: f.path } : {}), type: 'application/octet-stream' }, String((FILES.length - i) * 5)])
  }
  // (a fresh stack compiles the app the first time: warmed once)
  const w = await open(browser, D800)
  await w.goto(`/projects/${PRJ}`, { timeout: 300_000 })
  await w.locator('[data-testid="artifact-list"]').waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  if (PRJ) {
    await S.q('delete from pro_project_members where thread_id=$1', [PRJ]).catch(() => {})
    await S.q('delete from pro_messages where thread_id=$1', [PRJ]).catch(() => {})
  }
  for (const who of [GARAM, HAYUN, DOHYUN].filter(Boolean)) await S.q('delete from pro_threads where user_id=$1', [who.id]).catch(() => {})
  await S.stop()
})

// ---- the page ----
// folds: what the person chose before (localStorage pgl-panel-folds) — null: nothing chosen
async function open(browser, opts, { theme = 'light', folds = null, fresh = true } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th, f, first]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    // (only the first load of the page: a reload keeps what the page itself saved)
    if (first && !sessionStorage.getItem('ppf-set')) {
      sessionStorage.setItem('ppf-set', '1')
      localStorage.removeItem('pgl-artifact-list')
      if (f) localStorage.setItem('pgl-panel-folds', f); else localStorage.removeItem('pgl-panel-folds')
    }
  }, [JSON.stringify(GARAM.session), theme, folds ? JSON.stringify(folds) : null, fresh])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const list = (p) => p.locator('[data-testid="artifact-list"]')
async function room(p) {
  await p.goto(`/projects/${PRJ}`)
  await expect(list(p)).toBeVisible({ timeout: 60_000 })
  await expect(list(p).locator('[data-testid="artifact-count"]')).toHaveText(String(FILES.length), { timeout: 30_000 })
  await expect(list(p).locator('[data-test="project-milestones"]')).toBeVisible({ timeout: 30_000 })
  await expect(list(p).locator('[data-test="project-members"]')).toBeVisible({ timeout: 30_000 })
  await expect(list(p).locator('[data-testid="artifact-plan-intent"], [data-testid="principles-summary"]').first()).toBeAttached({ timeout: 30_000 })
  await settle(p)
}
// the panel's own measuring done (a frame and a little — the groups that fold for the files' room fold then)
const settle = async (p) => { await p.waitForTimeout(600); await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))) }
// rows of the files' list wholly in sight in its box (a folder or a file)
const visibleRows = (p) => p.evaluate(() => {
  const box = document.querySelector('[data-testid="artifact-list"] > .rows')
  if (!box) return 0
  const r = box.getBoundingClientRect()
  return [...box.querySelectorAll('.roww, [data-test="folder-tile"], [data-test="pile-item"]')].filter((e) => { const b = e.getBoundingClientRect(); return b.height > 0 && b.top >= r.top - 1 && b.bottom <= r.bottom + 1 }).length
})
// which groups are open (null where the page has no such head — the code before this change)
const state = (p) => p.evaluate(() => {
  const get = (sel) => { const e = document.querySelector(`[data-testid="artifact-list"] ${sel}`); return e ? e.getAttribute('aria-expanded') === 'true' : null }
  return { plan: get('[data-testid="principles-toggle"]'), milestones: get('[data-test="milestones-toggle"]'), members: get('[data-test="project-members-toggle"]') }
})
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
const panelInside = async (p) => {
  const box = await list(p).boundingBox()
  const vp = p.viewportSize()
  expect(box.y + box.height).toBeLessThanOrEqual(vp.height)
  // every head's row stays inside the panel (a long summary is cut, never pushed out)
  const out = await p.evaluate(() => {
    const a = document.querySelector('[data-testid="artifact-list"]').getBoundingClientRect()
    return [...document.querySelectorAll('[data-testid="artifact-list"] .head, [data-testid="artifact-list"] .ph')].map((e) => e.getBoundingClientRect()).filter((b) => b.right > a.right + 1 || b.left < a.left - 1).length
  })
  expect(out).toBe(0)
}
const membersHead = (p) => list(p).locator('[data-test="project-members-toggle"]')
const bigBtn = (p) => list(p).locator('[data-testid="artifact-big"]')

const ROWS = {}
test('F-PPF-01 1440×800 프로젝트 방: 산출물이 6줄 이상 보인다(1440×900 · 1728×1117 도 잰다)', async ({ browser }) => {
  for (const [name, opts] of [['1440x800', D800], ['1440x900', D900], ['1728x1117', D1117]]) {
    const p = await open(browser, opts)
    await room(p)
    ROWS[name] = { rows: await visibleRows(p), open: await state(p) }
    await shot(p, `f-ppf-01-default-${name}`)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
  // (what pinning the principles and the milestones open would leave — the defaults alone, no folding for the files)
  for (const [name, opts] of [['1440x800', D800]]) {
    const p = await open(browser, opts, { folds: { chosen: { plan: 'open', milestones: 'open' }, big: null, notes: 'shown' } })
    await room(p)
    ROWS[`${name}-pinned`] = { rows: await visibleRows(p), open: await state(p) }
    await p.context().close()
  }
  fs.writeFileSync(path.join(SHOTS, 'project-panel-files-room-rows.json'), `${JSON.stringify(ROWS, null, 2)}\n`)
  console.log('[F-PPF-01] rows', JSON.stringify(ROWS))
  for (const name of ['1440x800', '1440x900', '1728x1117']) expect(ROWS[name].rows, `${name}: ${JSON.stringify(ROWS[name])}`).toBeGreaterThanOrEqual(6)
  // the defaults: the people folded; on 800 the milestones, the goals and the principles fold for the files (the person did not open them). The
  // principles stayed open here once; with the drive band and the search over the files they folded before the goals' group came too (measured
  // 2026-12-26 on the code before change project-goals-alignment) — on 900 they stay
  expect(ROWS['1440x800'].open).toEqual({ plan: false, milestones: false, members: false })
  expect(ROWS['1440x900'].open).toEqual({ plan: true, milestones: false, members: false })
})

test('F-PPF-02 사람 머리를 누르면 펼쳐지고 다시 누르면 「사람 3」과 얼굴로 접힌다 — 접힌 칸의 내용은 읽히지 않는다', async ({ browser }) => {
  const p = await open(browser, D800)
  await room(p)
  const g = list(p).locator('[data-test="project-members"]')
  await expect(membersHead(p)).toHaveAttribute('aria-expanded', 'false')
  await expect(g.locator('[data-test="project-members-count"]')).toHaveText('3')
  await expect(g.locator('[data-test="project-members-summary"] > *')).toHaveCount(3)
  await expect(g.locator('[data-test="project-invite-btn"]')).toBeVisible()
  await expect(g.locator('[data-test="project-room-open"]')).toBeVisible()
  await expect(g.locator('[data-test="project-member-face"]').first()).toBeHidden()
  // (folded: nothing of the body in the accessibility tree)
  expect(await g.locator('[data-test="project-members-body"]').evaluate((e) => getComputedStyle(e).display)).toBe('none')
  const before = await visibleRows(p)
  await membersHead(p).click()
  await expect(membersHead(p)).toHaveAttribute('aria-expanded', 'true')
  await expect(g.locator('[data-test="project-member-face"]')).toHaveCount(3)
  await expect(g.locator('[data-test="project-member-face"]').first()).toBeVisible()
  await expect(g.locator('[data-test="project-members-shared"]')).toBeVisible()
  await expect(g.locator('[data-test="project-members-summary"]')).toHaveCount(0)
  await settle(p)
  await shot(p, 'f-ppf-02-members-open-1440x800')
  // the notes put away with ⓘ (and back)
  const info = g.locator('[data-test="project-members-info"]')
  await expect(info).toHaveAttribute('aria-expanded', 'true')
  await info.click()
  await expect(info).toHaveAttribute('aria-expanded', 'false')
  await expect(g.locator('[data-test="project-members-shared"]')).toBeHidden()
  await info.click()
  await expect(g.locator('[data-test="project-members-shared"]')).toBeVisible()
  await membersHead(p).click()
  await expect(membersHead(p)).toHaveAttribute('aria-expanded', 'false')
  await expect(g.locator('[data-test="project-member-face"]').first()).toBeHidden()
  await settle(p)
  expect(await visibleRows(p)).toBeGreaterThanOrEqual(before)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PPF-03 새로고침해도 사람이 고른 접힘이 그대로다', async ({ browser }) => {
  // (a tall page: nothing folds for the files' room, so what shows is the person's choice alone — taller since the goals' group is there)
  const p = await open(browser, { ...D1117, viewport: { width: 1728, height: 1300 } })
  await room(p)
  await membersHead(p).click()
  await list(p).locator('[data-testid="principles-toggle"]').click()
  await settle(p)
  expect(await state(p)).toEqual({ plan: false, milestones: true, members: true })
  await expect(list(p).locator('[data-testid="principles-summary"]')).toHaveText(PLAN.intent)
  const kept = await p.evaluate(() => JSON.parse(localStorage.getItem('pgl-panel-folds')))
  expect(kept.chosen).toEqual({ members: 'open', plan: 'folded' })
  await p.reload()
  await room(p)
  expect(await state(p)).toEqual({ plan: false, milestones: true, members: true })
  await expect(list(p).locator('[data-test="project-member-face"]').first()).toBeVisible()
  await expect(list(p).locator('[data-testid="artifact-plan"]')).toBeHidden()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PPF-04 「크게 보기」: 셋이 한꺼번에 접히고 산출물 줄이 는다 → 다시 누르면 누르기 전 그대로', async ({ browser }) => {
  const p = await open(browser, D800, { folds: { chosen: { members: 'open' }, big: null, notes: 'shown' } })
  await room(p)
  const before = await state(p)
  const rows0 = await visibleRows(p)
  expect(before.members).toBe(true)
  await expect(bigBtn(p)).toHaveAttribute('aria-pressed', 'false')
  await bigBtn(p).click()
  await expect(bigBtn(p)).toHaveAttribute('aria-pressed', 'true')
  await settle(p)
  expect(await state(p)).toEqual({ plan: false, milestones: false, members: false })
  const rows1 = await visibleRows(p)
  expect(rows1).toBeGreaterThan(rows0)
  ROWS.big = rows1
  await expect(list(p).locator('[data-test="milestones-summary"]')).toContainText('D-10')
  await shot(p, 'f-ppf-04-big-1440x800')
  await bigBtn(p).click()
  await expect(bigBtn(p)).toHaveAttribute('aria-pressed', 'false')
  await settle(p)
  expect(await state(p)).toEqual(before)
  expect(await visibleRows(p)).toBe(rows0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PPF-05 키보드: Tab 으로 머리 · ⓘ · 「크게 보기」에 가서 Enter 로 접고 편다', async ({ browser }) => {
  const p = await open(browser, D900)
  await room(p)
  const active = () => p.evaluate(() => { const a = document.activeElement; return a?.dataset?.test || a?.dataset?.testid || a?.tagName || '' })
  // from the principles' head, Tab along the panel to the people's head
  await list(p).locator('[data-testid="principles-toggle"]').focus()
  let seen = []
  for (let i = 0; i < 20 && (await active()) !== 'project-members-toggle'; i++) { await p.keyboard.press('Tab'); seen.push(await active()) }
  expect(await active(), seen.join(' → ')).toBe('project-members-toggle')
  expect(seen).toContain('milestones-toggle')
  await p.keyboard.press('Enter')
  await expect(membersHead(p)).toHaveAttribute('aria-expanded', 'true')
  // ⓘ next to it
  await p.keyboard.press('Tab')
  expect(await active()).toBe('project-members-info')
  await p.keyboard.press('Enter')
  await expect(list(p).locator('[data-test="project-members-info"]')).toHaveAttribute('aria-expanded', 'false')
  await p.keyboard.press('Enter')
  await expect(list(p).locator('[data-test="project-members-info"]')).toHaveAttribute('aria-expanded', 'true')
  // on to 「크게 보기」
  seen = []
  for (let i = 0; i < 20 && (await active()) !== 'artifact-big'; i++) { await p.keyboard.press('Tab'); seen.push(await active()) }
  expect(await active(), seen.join(' → ')).toBe('artifact-big')
  await p.keyboard.press('Enter')
  await expect(bigBtn(p)).toHaveAttribute('aria-pressed', 'true')
  expect(await state(p)).toEqual({ plan: false, milestones: false, members: false })
  await p.keyboard.press('Enter')
  await expect(bigBtn(p)).toHaveAttribute('aria-pressed', 'false')
  expect((await state(p)).members).toBe(true)
  // the visible focus ring on the head (the app's :focus-visible)
  await membersHead(p).focus()
  await p.keyboard.press('Enter')
  await expect(membersHead(p)).toHaveAttribute('aria-expanded', 'false')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PPF-06 1728×1117: 기본값 그대로, 저절로 접히는 것 없이 산출물이 넉넉히 보인다', async ({ browser }) => {
  const p = await open(browser, D1117)
  await room(p)
  expect(await state(p)).toEqual({ plan: true, milestones: true, members: false })
  const n = await visibleRows(p)
  expect(n).toBeGreaterThanOrEqual(6)
  await expect(list(p).locator('[data-test="milestone-row"]')).toHaveCount(2)
  await shot(p, 'f-ppf-06-default-1728x1117')
  await panelInside(p)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PPF-07 밤 테마 1440×800: 접힌 머리의 요약이 한 줄로 잘리고 패널 밖으로 넘치지 않는다', async ({ browser }) => {
  const p = await open(browser, D800, { theme: 'dark', folds: { chosen: { plan: 'folded', milestones: 'folded' }, big: null, notes: 'shown' } })
  await room(p)
  expect(await p.evaluate(() => document.documentElement.dataset.theme)).toBe('dark')
  const sum = list(p).locator('[data-testid="principles-summary"]')
  await expect(sum).toHaveText(PLAN.intent)
  // one line, cut with an ellipsis
  expect(await sum.evaluate((e) => ({ one: e.getBoundingClientRect().height < 24, cut: e.scrollWidth > e.clientWidth }))).toEqual({ one: true, cut: true })
  await expect(list(p).locator('[data-test="milestones-summary"]')).toContainText('D-10')
  await panelInside(p)
  await shot(p, 'f-ppf-07-dark-1440x800')
  // the people opened in the dark too (its notes)
  await membersHead(p).click()
  await settle(p)
  await panelInside(p)
  await shot(p, 'f-ppf-07-dark-members-1440x800')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PPF-08 PC 1280×800 · 휴대폰 390 묶음 상자: 같은 머리로 접고 편다 · 사람은 처음에 접힘 · 옆으로 넘치지 않음 · 원칙 카드 · 파일 그대로', async ({ browser }) => {
  for (const [name, opts] of [['1280x800', P1280], ['phone-390', PHONE]]) {
    const p = await open(browser, opts)
    await p.goto(`/projects/${PRJ}`)
    const pile = p.locator('[data-test="pile"]')
    await expect(pile).toBeVisible({ timeout: 60_000 })
    await expect(list(p)).toHaveCount(0)
    // (the pile bobs: never 「stable」)
    await pile.click({ force: true })
    const box = p.locator('[data-test="pile-box"]')
    await expect(box).toBeVisible()
    await expect(box.locator('[data-test="pile-plan"]')).toBeVisible({ timeout: 30_000 })
    const ms = box.locator('[data-test="project-milestones"]')
    const ppl = box.locator('[data-test="project-members"]')
    await expect(ms).toBeVisible({ timeout: 30_000 })
    await expect(ppl).toBeVisible({ timeout: 30_000 })
    await expect(ms.locator('[data-test="milestones-toggle"]')).toHaveAttribute('aria-expanded', 'true')
    await expect(ms.locator('[data-test="milestone-row"]')).toHaveCount(2)
    await expect(ppl.locator('[data-test="project-members-toggle"]')).toHaveAttribute('aria-expanded', 'false')
    await expect(ppl.locator('[data-test="project-invite-btn"]')).toBeVisible()
    await expect(box.locator('[data-test="pile-outputs"]')).toContainText(`${FILES.length}개`)
    await expect(box.locator('[data-test="folder-tile"]').first()).toBeAttached()
    await shot(p, `f-ppf-08-pile-${name}`)
    await noSideScroll(p)
    // the milestones folded and the people opened by their heads (the same rule as the list)
    await ms.locator('[data-test="milestones-toggle"]').click()
    await expect(ms.locator('[data-test="milestones-toggle"]')).toHaveAttribute('aria-expanded', 'false')
    await expect(ms.locator('[data-test="milestone-row"]').first()).toBeHidden()
    await expect(ms.locator('[data-test="milestones-summary"]')).toContainText('D-10')
    await ppl.locator('[data-test="project-members-toggle"]').click()
    await expect(ppl.locator('[data-test="project-member-face"]').first()).toBeVisible()
    await expect(ppl.locator('[data-test="project-members-shared"]')).toBeVisible()
    await shot(p, `f-ppf-08-pile-members-${name}`)
    await noSideScroll(p)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-PPF-09 1440×900: 저절로 접힌 마일스톤을 사람이 펼치면 다시 접히지 않고, 대신 원칙이 접힌다', async ({ browser }) => {
  const p = await open(browser, D900)
  await room(p)
  expect(await state(p)).toEqual({ plan: true, milestones: false, members: false })
  await list(p).locator('[data-test="milestones-toggle"]').click()
  await settle(p)
  await settle(p)
  expect(await state(p)).toEqual({ plan: false, milestones: true, members: false })
  // (the milestones the person opened are taller than the principles' row: the files get what folding the principles gives — more than with
  //  both pinned open, F-PPF-01's 1440x800-pinned — and nothing else is folded behind the person's back)
  const n = await visibleRows(p)
  expect(n).toBeGreaterThan(ROWS['1440x800-pinned']?.rows ?? 4)
  ROWS.milestonesOpened = n
  await shot(p, 'f-ppf-09-milestones-opened-1440x900')
  expect(p.errors).toEqual([])
  await p.context().close()
})
