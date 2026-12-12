// 「템플릿」 구분이 사라진 까닭과 고침 (openspec/changes/template-folder-mark-missing — 2026-12-05 사용자 「그리고 템플릿폴더 구분은 왜
// 없어졌느냐?」, 폴더 목록 사진: 「작업 폴더」 표시만 있고 「템플릿」은 어디에도 없음). 12-01 세 프로세스의 레인에 「템플릿 폴더」로 붙인 폴더들은
// 스크립트가 만들고(POST /folders) 레인에 붙였을 뿐(PUT /ontology/processes/:proc/lanes) 「템플릿으로 지정」은 하지 않았다. 이 시험은 그 길을
// 그대로 밟고, 목록 · 폴더 화면이 이제 그 폴더를 「레인 템플릿」으로 보여 주며 소유자가 그 자리에서 지정할 수 있는지 본다.
//   F-TM-01 1280 · 소유자: 목록 — 지정한 폴더는 「업무 키트」 탭에 「업무 키트」, 레인이 읽는 폴더는 「지식」 탭에 「레인 키트」(어느 레인인지 풍선 글),
//           나머지는 표시 없음 → 「레인 키트」 지식을 열면 띠 「레인 키트 · 프로세스 레인이 이 지식을 업무 키트로 읽어요 — 「<프로세스>」 <역할>」 ·
//           「업무 키트로 바꾸기」(한 번 묻는 창) → 「업무 키트」 띠(레인도 읽는다는 줄과 함께) · 「이 키트로 일 시작」 → 「업무 키트」 탭에
//           (2026-12-10 knowledge-types: 「템플릿」 → 「업무 키트」, 목록 탭 「지식 · 스킬 · 업무 키트 · 휴지통」)
//   F-TM-02 1280 · 편집자(소유자 아님): 같은 「레인 키트」 표시, 띠는 「유형은 지식 소유자가 바꿔요」, 바꾸기 단추 없음
//   F-TM-03 390×844 휴대폰 · 밝은 · 밤: 목록의 표시와 폴더 화면의 띠가 화면 안에, 옆으로 넘치지 않음
// 자기 스택(lib/localStack.js: 회사 tpl-mark-web 의 BFF + Vite, 8980 · 5380 부근의 빈 포트, 회사 지도는 메모리 대역 — 그래프 문은 8981 부근)을 띄우고
// 지운다. 모델은 부르지 않는다. 사람 · 회사 · 프로세스 이름은 지어낸 것이다.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run template-mark -- npx playwright test --project=feature tests/feature/template-mark.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/template-folders/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const TENANT = 'tpl-mark-web'
const NOWHERE = 'http://127.0.0.1:9'
// three processes of the company map (made-up names) and their lanes' roles
const PROCS = {
  sales: { key: 'said:tm-sales', name: '제안 · 구축 · 운영', tasks: [{ key: 'tm-s1', role: '영업' }, { key: 'tm-s2', role: '구축 PM' }, { key: 'tm-s3', role: '구축 엔지니어' }] },
  review: { key: 'said:tm-review', name: '신규 요구 설계 검토', tasks: [{ key: 'tm-r1', role: '연구' }, { key: 'tm-r2', role: '구축 PM' }] },
}

let S, OWNER, EDITOR, F
test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_TM_API_PORT || 8980), webFrom: Number(process.env.RT_TM_WEB_PORT || 5380), graph: true,
    graphPort: Number(process.env.RT_TM_GRAPH_PORT || 8981), env: { PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_EMBED_URL: '' } })
  console.log(`[template-mark] BFF ${S.apiPort} · web ${S.webPort}`)
  await clean()
  await S.q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  OWNER = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '정하윤')
  EDITOR = await S.person(`pro-rt-${TENANT}-b@uengine.org`, '서하린')
  await S.join(OWNER); await S.join(EDITOR)
  // 정하윤 is the company's administrator (lane settings are an administrator's) and owns the folders, as on 12-01
  await S.q('update users set is_admin=true where id=$1', [OWNER.id])
  await S.graph.seed({
    tasks: Object.values(PROCS).flatMap((p) => p.tasks.map((t) => ({ ...t, name: t.key, n: 10 }))),
    processes: Object.values(PROCS).map((p) => ({ key: p.key, name: p.name, tasks: p.tasks.map((t) => t.key), cases: 10 })),
    next: Object.values(PROCS).flatMap((p) => p.tasks.map((t, i) => ({ from: t.key, to: p.tasks[i + 1]?.key || '__end__', n: 10 }))),
  })
  // the 12-01 way: folders made through the API with their files, then lanes that take them as their 템플릿 폴더 — no 「템플릿으로 지정」
  F = {}
  F.proposal = await folderWith('제안서 템플릿', { 'TEMPLATE.md': '---\ndescription: 제안서를 쓸 때 시작해요\n---\n# 제안서 템플릿\n', 'si-proposal/SKILL.md': '# 제안서 쓰기\n' })
  F.review = await folderWith('설계 리뷰 양식', { 'README.md': '# 설계 리뷰 양식\n', 'requirement-review/templates/decision.md': '# 반영 판단서\n' })
  F.build = await folderWith('구축 점검표', { 'README.md': '# 구축 점검표\n', 'build-checklist/templates/checklist.md': '# 오픈 전 점검표\n' })
  F.notes = await folderWith('회의록 모음', { '회의록/1주차.md': '# 1주차 회의\n' })
  // only the proposal folder was ever marked (as the 11-27 template v0 does it, on the folder's screen)
  await S.api(OWNER.token, `/folders/${F.proposal.slug}`, { method: 'PATCH', body: { template: true } })
  const lane = (proc, body) => S.api(OWNER.token, `/ontology/processes/${encodeURIComponent(proc)}/lanes`, { method: 'PUT', body: { scope: 'process', mode: 'draft', agents: ['local:claude-code', 'onto'], ...body } })
  await lane(PROCS.sales.key, { role: '영업', folders: [{ folderId: F.proposal.id }] })
  await lane(PROCS.sales.key, { role: '구축 PM', folders: [{ folderId: F.build.id }, { folderId: F.proposal.id }] })
  await lane(PROCS.sales.key, { role: '구축 엔지니어', folders: [{ folderId: F.build.id }] })
  await lane(PROCS.review.key, { role: '연구', folders: [{ folderId: F.review.id }] })
  await lane(PROCS.review.key, { role: '구축 PM', folders: [{ folderId: F.review.id }] })
})
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  await clean().catch(() => {})
  await S.stop()
})
async function clean() {
  for (const t of ['pro_lane_agents', 'pro_policy_decisions', 'pro_team_members', 'pro_folder_ref_events', 'pro_folder_refs', 'pro_folders', 'users']) await S.q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
  await S.q('delete from tenants where id=$1', [TENANT]).catch(() => {})
}

// a folder of 정하윤 (서하린 its editor) with these files, through the folder API
async function folderWith(name, files) {
  const f = await S.api(OWNER.token, '/folders', { method: 'POST', body: { name, description: `${name} — 회귀 시험 폴더` } })
  await S.api(OWNER.token, `/folders/${f.slug}/members`, { method: 'POST', body: { type: 'user', id: EDITOR.id, role: 'editor' } })
  for (const [p, body] of Object.entries(files)) {
    const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/${f.slug}/files?path=${encodeURIComponent(p)}`, { method: 'POST', headers: { Authorization: `Bearer ${OWNER.token}`, 'Content-Type': 'application/octet-stream' }, body })
    if (!r.ok) throw new Error(`upload ${p}: ${r.status} ${await r.text()}`)
  }
  return f
}
async function open(browser, opts, who = OWNER, theme = 'light') {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  const go = p.goto.bind(p)
  p.goto = async (u, o) => { const r = await go(u, o); await expect(p.locator('html')).toHaveAttribute('data-theme', theme, { timeout: 20_000 }); return r }
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 2000)),
]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noSideways = async (p, where = '') => expect(await p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth), `sideways ${where}`).toBeLessThanOrEqual(1)
const row = (p, f) => p.locator(`[data-test=folder-row][data-slug="${f.slug}"]`)

// (knowledge-types: a work kit — the marked one — is listed in the 「업무 키트」 tab, the rest in 「지식」)
async function listShowsKinds(p) {
  await p.goto('/folders')
  await expect(row(p, F.notes)).toBeVisible({ timeout: 20_000 })
  for (const f of [F.review, F.build]) {
    await expect(row(p, f).locator('[data-test=folder-lane-template-badge]')).toHaveText('레인 키트')
    await expect(row(p, f).locator('[data-test=folder-template-badge]')).toHaveCount(0)
  }
  await expect(row(p, F.notes).locator('[data-test=folder-template-badge], [data-test=folder-lane-template-badge]')).toHaveCount(0)
  await expect(row(p, F.proposal)).toHaveCount(0)
  // which lanes read it — the badge's own words (a phone has no hover: the folder's screen says it in full)
  await expect(row(p, F.build).locator('[data-test=folder-lane-template-badge]')).toHaveAttribute('title', /프로세스 레인이 업무 키트로 읽어요 — 구축 엔지니어 · 구축 PM · 아직 업무 키트로 바꾸기 전이에요/)
  await p.goto('/folders?tab=kits')
  await expect(row(p, F.proposal).locator('[data-test=folder-template-badge]')).toHaveText('업무 키트', { timeout: 20_000 })
  await expect(row(p, F.proposal).locator('[data-test=folder-template-badge]')).toHaveAttribute('title', /레인도 업무 키트로 읽어요 — 구축 PM · 영업/)
  await expect(row(p, F.notes)).toHaveCount(0)
}

test('F-TM-01 소유자: 목록의 「업무 키트」 · 「레인 키트」 → 지식 화면의 띠에서 「업무 키트로 바꾸기」 → 「업무 키트」 탭에', async ({ browser }) => {
  const p = await open(browser, DESK)
  await listShowsKinds(p)
  await p.goto('/folders')
  await shot(p, 'tm01-desk-01-list')
  // the 「레인 키트」 folder: which lanes, of which processes (the map's names), and its owner's 「업무 키트로 바꾸기」 right there
  await row(p, F.review).click()
  const band = p.locator('[data-test=folder-lane-template]')
  await expect(band).toBeVisible({ timeout: 20_000 })
  await expect(p.locator('[data-test=folder-lane-template-badge]')).toHaveText('레인 키트')
  await expect(p.locator('[data-test=folder-lane-template-who]')).toHaveText('프로세스 레인이 이 지식을 업무 키트로 읽어요 — 「신규 요구 설계 검토」 구축 PM · 연구')
  await expect(band).toContainText('아직 업무 키트가 아니라 이 지식으로 일을 시작할 수는 없어요')
  await expect(p.locator('[data-test=folder-template-start]')).toHaveCount(0)
  await shot(p, 'tm01-desk-02-lane-band')
  // (「업무 키트로 바꾸기」 asks once — knowledge-types TypeChange.vue)
  await band.locator('[data-test=folder-lane-template-on]').click()
  await p.locator('[data-test=type-change][data-to=kit] [data-test=type-change-ok]').click()
  await expect(p.locator('[data-test=folder-template]')).toBeVisible()
  await expect(p.locator('[data-test=folder-template-badge]')).toHaveText('업무 키트')
  await expect(p.locator('[data-test=folder-template-lanes]')).toHaveText('프로세스 레인도 업무 키트로 읽어요 — 「신규 요구 설계 검토」 구축 PM · 연구')
  await expect(p.locator('[data-test=folder-template-start]')).toBeVisible()
  await expect(band).toHaveCount(0)
  await shot(p, 'tm01-desk-03-marked')
  // the row in the database: only the mark was added (the lanes are untouched — they were never the folder's)
  const [r] = await S.q('select settings from pro_folders where id=$1', [F.review.id])
  expect(r.settings.template?.by).toBe(String(OWNER.id))
  // back to the list: 「업무 키트」 now — in its own tab
  await p.goto('/folders?tab=kits')
  await expect(row(p, F.review).locator('[data-test=folder-template-badge]')).toHaveText('업무 키트', { timeout: 20_000 })
  await expect(row(p, F.review).locator('[data-test=folder-lane-template-badge]')).toHaveCount(0)
  await p.goto('/folders')
  await expect(row(p, F.build).locator('[data-test=folder-lane-template-badge]')).toHaveText('레인 키트', { timeout: 20_000 })
  await expect(row(p, F.review)).toHaveCount(0)
  await shot(p, 'tm01-desk-04-list-after')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-TM-02 편집자: 같은 「레인 키트」 표시, 띠는 「유형은 지식 소유자가 바꿔요」, 바꾸기 단추 없음', async ({ browser }) => {
  const p = await open(browser, DESK, EDITOR)
  await p.goto('/folders')
  await expect(row(p, F.build).locator('[data-test=folder-lane-template-badge]')).toHaveText('레인 키트', { timeout: 20_000 })
  await row(p, F.build).click()
  const band = p.locator('[data-test=folder-lane-template]')
  await expect(band).toBeVisible({ timeout: 20_000 })
  await expect(p.locator('[data-test=folder-lane-template-who]')).toHaveText('프로세스 레인이 이 지식을 업무 키트로 읽어요 — 「제안 · 구축 · 운영」 구축 엔지니어 · 구축 PM')
  await expect(band).toContainText('아직 업무 키트가 아니에요 — 유형은 지식 소유자가 바꿔요')
  await expect(band.locator('[data-test=folder-lane-template-on]')).toHaveCount(0)
  await expect(p.locator('[data-test=folder-template-on]')).toHaveCount(0)
  // and the API refuses the editor's mark as before (owner only)
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/${F.build.slug}`, { method: 'PATCH', headers: { Authorization: `Bearer ${EDITOR.token}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ template: true }) })
  expect(r.status).toBe(403)
  await shot(p, 'tm02-desk-01-editor-band')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-TM-03 휴대폰 390 밝은 · 밤: 목록의 표시와 폴더 화면의 띠가 화면 안에', async ({ browser }) => {
  for (const theme of ['light', 'dark']) {
    const p = await open(browser, PHONE, OWNER, theme)
    // (the work kits — F.proposal, and F.review since F-TM-01 — in the 「업무 키트」 tab)
    await p.goto('/folders?tab=kits')
    await expect(row(p, F.proposal).locator('[data-test=folder-template-badge]')).toBeVisible({ timeout: 20_000 })
    await noSideways(p, `kits ${theme}`)
    const k = await row(p, F.proposal).locator('[data-test=folder-template-badge]').boundingBox()
    expect(k.x + k.width).toBeLessThanOrEqual(390)
    await p.goto('/folders')
    await expect(row(p, F.build).locator('[data-test=folder-lane-template-badge]')).toBeVisible({ timeout: 20_000 })
    await noSideways(p, `list ${theme}`)
    const b = await row(p, F.build).locator('[data-test=folder-lane-template-badge]').boundingBox()
    expect(b.x + b.width).toBeLessThanOrEqual(390)
    await shot(p, `tm03-phone-${theme}-01-list`)
    await row(p, F.build).click()
    const band = p.locator('[data-test=folder-lane-template]')
    await expect(band).toBeVisible({ timeout: 20_000 })
    await expect(band.locator('[data-test=folder-lane-template-on]')).toBeVisible()
    const bb = await band.boundingBox()
    expect(bb.x).toBeGreaterThanOrEqual(0)
    expect(bb.x + bb.width).toBeLessThanOrEqual(390)
    await noSideways(p, `band ${theme}`)
    await shot(p, `tm03-phone-${theme}-02-band`)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})
