// 폴더 — GitHub 주소만으로 폴더 만들기 (사용자 12-05 「폴더 등록시에 그냥 github 주소만으로 폴더 추가할 수 있는 기능도 만들어라」, spec
// openspec/specs/folder-from-github, change openspec/changes/folder-add-from-github-url).
//   F-GH-01 「새 폴더」에 GitHub 주소를 붙여 넣으면 저장소 카드(소유자/저장소 · 공개 · 기본 브랜치)와 이름 · 설명이 채워지고, 「가져오기」 →
//           폴더 화면에서 받는 동안 띠가 보이고, 끝나면 저장소 · 브랜치 · 커밋 링크와 파일, 빼고 받은 것(비밀 파일 · 링크)이 보인다 · 목록에
//           「GitHub」 꼬리표
//   F-GH-02 브랜치 주소(…/tree/release/2026-12)는 그 브랜치를 받고, 이름이 겹치면 「저장소 (소유자)」, 이름 칸에 붙여 넣은 주소는 주소 칸으로
//   F-GH-03 거절과 안내: 다른 곳(gitlab) · 서버 경로 · 비밀번호가 든 주소는 말로, 비공개 저장소는 「GitHub 연결하기」 → 연결(보관함의 토큰)
//           뒤에는 비공개 저장소도 가져온다
//   F-GH-04 「GitHub 에서 다시 받기」: 그대로면 「이미 최신」, 새 커밋은 받아 파일과 커밋이 바뀌고, 이 폴더를 고친 뒤에는 받지 않는다고 말한다
//   F-GH-05 한도를 넘으면 실패 띠에 까닭, 「폴더 지우기」로 빈 폴더를 지운다
//   F-GH-06 어두운 테마(1280): 주소 카드와 폴더 띠
//   F-GH-07 휴대폰 390(밝은 · 어두운): 시트와 띠가 화면 밖으로 넘치지 않는다
//   F-GH-08 컴퓨터의 폴더를 놓았는데 GitHub 저장소의 사본이면 「GitHub 주소로 가져오기」 → 「새 폴더」에 그 주소
// GitHub 는 대역(server/test/fixtures/fakeGithub.mjs — git smart HTTP 와 저장소 API, 루프백)이다: 이 맥 · CI 는 github.com 에 기대지 않는다.
// 자기 스택(lib/localStack.js: 회사 folder-github 의 BFF + Vite, RT_GH_PORTS=<BFF>,<Vite>,<대역> 기본 8975,5375,8977 부터 빈 곳)을 띄우고 지운다.
// 모델은 부르지 않는다.
//   cd e2e && npx playwright test --project=feature tests/feature/folder-from-github.spec.js
import { test, expect as expectAt } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { startStack, REPO, SERVER, freePort } from '../../lib/localStack.js'
import { startFakeGithub, seedDemo, DEMO_TOKEN } from '../../../server/test/fixtures/fakeGithub.mjs'

test.describe.configure({ mode: 'serial' })
// (a busy machine answers slowly: a longer wait than the default 5 s, the same checks)
const expect = expectAt.configure({ timeout: 15_000 })
const SHOTS = path.join(REPO, 'openspec/specs/folder-from-github/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const TENANT = 'folder-github'
const NOWHERE = 'http://127.0.0.1:9'
const [API_FROM, WEB_FROM, GH_FROM] = String(process.env.RT_GH_PORTS || '8975,5375,8977').split(',').map(Number)
const HANDBOOK = 'https://github.com/gana-lab/team-handbook'
const pg = createRequire(path.join(SERVER, 'package.json'))('pg')
const { config } = await import(path.join(SERVER, 'config.js'))

let S, GH, OWNER, MEMBER
test.beforeAll(async () => {
  fs.mkdirSync(SHOTS, { recursive: true })
  GH = await startFakeGithub({ port: freePort(GH_FROM, 10) })
  // (what an earlier run that stopped half way left)
  await cleanup()
  seedDemo(GH)
  GH.repo('gana-lab/too-many', { files: Object.fromEntries(Array.from({ length: 60 }, (_, i) => [`notes/${String(i).padStart(2, '0')}.md`, `# ${i}\n`])) })
  // as a server for several companies runs (production): the stand-in for github.com, and a lower file limit for F-GH-05
  S = await startStack({ tenant: TENANT, apiFrom: API_FROM, webFrom: WEB_FROM, env: {
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_EMBED_URL: '',
    PRO_TENANT_HOSTS: 'en.localhost=en-demo', PRO_MCP_HUB_URL: NOWHERE, PRO_FOLDERS_GITHUB_STANDIN: GH.url, PRO_FOLDERS_IMPORT_MAX_FILES: '50' } })
  OWNER = await S.person('pro-rt-gh-owner@uengine.org', '정하윤')
  MEMBER = await S.person('pro-rt-gh-member@uengine.org', '윤가람')
  await S.join(OWNER); await S.join(MEMBER)
})
async function cleanup() {
  const db = new pg.Pool({ ...config.db, max: 1 })
  try {
    await db.query(`delete from pro_vault_items where user_id in (select id from users where tenant_id=$1)`, [TENANT]).catch(() => {})
    await db.query('delete from pro_folders where tenant_id=$1', [TENANT]).catch(() => {})
    await db.query('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
    await db.query('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  } finally { await db.end() }
}
test.afterAll(async () => {
  if (S) { await cleanup(); await S.stop() }
  if (GH) { await GH.close(); fs.rmSync(GH.root, { recursive: true, force: true }) }
})

async function open(browser, opts, { theme = 'light', who = OWNER, init = null } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
  }, [JSON.stringify(who.session), theme])
  if (init) await ctx.addInitScript(init)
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
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const folderNamed = async (name) => (await S.q('select * from pro_folders where tenant_id=$1 and name=$2', [TENANT, name]))[0]
async function newSheet(p) {
  await p.goto('/folders')
  await p.getByRole('button', { name: '새 지식', exact: true }).first().click()
  await expect(p.locator('[data-test="folder-new-github"]')).toBeVisible()
}
const fileRow = (p, rel) => p.locator(`[data-test="folder-file"][data-file="${rel}"]`)
const done = (p) => expect(p.locator('[data-test="folder-origin"]')).toHaveAttribute('data-state', 'done', { timeout: 60_000 })

test('F-GH-01 주소를 붙여 넣으면 저장소 카드와 이름 · 설명 → 「가져오기」 → 받는 띠 → 저장소 · 브랜치 · 커밋 · 파일 · 뺀 것', async ({ browser }) => {
  const p = await open(browser, DESK)
  // the stand-in answers slowly: the band shows the files coming
  GH.set('gana-lab/team-handbook', { slowMs: 1500 })
  await newSheet(p)
  await p.locator('[data-test="folder-new-github"]').fill(HANDBOOK)
  const card = p.locator('[data-test="folder-gh-card"]')
  await expect(card).toContainText('gana-lab/team-handbook', { timeout: 20_000 })
  await expect(card).toContainText('공개')
  await expect(card).toContainText('브랜치 main (기본)')
  const form = p.locator('form.box')
  await expect(form.locator('input.fld').first()).toHaveValue('team-handbook')
  await expect(form.locator('input.fld').nth(1)).toHaveValue('가나랩 팀 안내서 — 일하는 방식 · 온보딩 · 회의 규칙')
  await expect(p.locator('[data-test="folder-new-submit"]')).toHaveText('가져오기')
  await expect(p.locator('[data-test="folder-gh-note"]')).toContainText('지난 이력 없이')
  await shot(p, 'gh01-sheet-1280-light')
  await p.locator('[data-test="folder-new-submit"]').click()
  await expect(p).toHaveURL(/\/folders\/team-handbook$/, { timeout: 20_000 })
  await expect(p.locator('h1 .hn')).toHaveText('team-handbook', { timeout: 30_000 })
  const band = p.locator('[data-test="folder-origin"]')
  await expect(band).toBeVisible()
  await expect(p.locator('[data-test="folder-origin-progress"]')).toBeVisible({ timeout: 10_000 })
  await shot(p, 'gh01-coming-1280-light')
  GH.set('gana-lab/team-handbook', { slowMs: 0 })
  await done(p)
  const sha = GH.head('gana-lab/team-handbook', 'main')
  await expect(p.locator('[data-test="folder-origin-repo"]')).toHaveAttribute('href', HANDBOOK)
  await expect(p.locator('[data-test="folder-origin-commit"]')).toHaveAttribute('href', `${HANDBOOK}/commit/${sha}`)
  await expect(p.locator('[data-test="folder-origin-commit"]')).toContainText(sha.slice(0, 7))
  await expect(p.locator('[data-test="folder-origin-done"]')).toContainText('파일 5개')
  const left = p.locator('[data-test="folder-origin-left"]')
  await expect(left).toContainText('가져오지 않은 것 2개')
  await left.locator('summary').click()
  await expect(left).toContainText('.env')
  await expect(left).toContainText('docs/latest.md')
  for (const f of ['README.md', 'docs/온보딩.md', 'docs/회의 규칙.md']) await expect(fileRow(p, f)).toBeVisible({ timeout: 15_000 })
  await expect(fileRow(p, '.env')).toHaveCount(0)
  await expect(fileRow(p, 'docs/latest.md')).toHaveCount(0)
  await shot(p, 'gh01-folder-1280-light')
  // the history: the folder's own first commit, then the one from GitHub
  const f = await folderNamed('team-handbook')
  expect(f.settings.origin.commit).toBe(sha)
  const detail = await S.api(OWNER.token, '/folders/team-handbook')
  expect(detail.history[0].msg).toBe(`GitHub 에서 가져옴: gana-lab/team-handbook · main @ ${sha.slice(0, 7)}`)
  expect(detail.origin.state).toBe('done')
  // the list: a 「GitHub」 badge — in the 「업무 키트」 tab: its top holds .claude/skills/weekly-report/SKILL.md, so its first content made it a
  // work kit (「유형 — 내용을 보고 정하기」, the default — openspec/changes/knowledge-types)
  expect((await folderNamed('team-handbook')).settings.template?.by).toBe(String(OWNER.id))
  await p.goto('/folders?tab=kits')
  await expect(p.locator('[data-test="folder-row"][data-slug="team-handbook"] [data-test="folder-github-badge"]')).toBeVisible()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-GH-02 브랜치 주소는 그 브랜치 · 겹치는 이름은 「저장소 (소유자)」 · 이름 칸에 붙여 넣은 주소는 주소 칸으로', async ({ browser }) => {
  const p = await open(browser, DESK)
  await newSheet(p)
  const form = p.locator('form.box')
  // a GitHub address pasted in the name field
  await form.locator('input.fld').first().fill(`${HANDBOOK}/tree/release/2026-12`)
  await expect(p.locator('[data-test="folder-new-github"]')).toHaveValue(`${HANDBOOK}/tree/release/2026-12`)
  const card = p.locator('[data-test="folder-gh-card"]')
  await expect(card).toContainText('브랜치 release/2026-12 (주소의 브랜치)', { timeout: 20_000 })
  await expect(form.locator('input.fld').first()).toHaveValue('team-handbook (gana-lab)')
  await shot(p, 'gh02-branch-sheet')
  await p.locator('[data-test="folder-new-submit"]').click()
  await expect(p).toHaveURL(/\/folders\/team-handbook-gana-lab(-\d+)?$/, { timeout: 20_000 })
  await done(p)
  await expect(p.locator('[data-test="folder-origin-branch"]')).toHaveAttribute('href', `${HANDBOOK}/tree/release/2026-12`)
  await expect(fileRow(p, 'CHANGES.md')).toBeVisible({ timeout: 15_000 })
  const f = await folderNamed('team-handbook (gana-lab)')
  expect(f.settings.origin.branch).toBe('release/2026-12')
  expect(f.default_branch).toBe('main')
  await p.context().close()
})

test('F-GH-03 다른 곳 · 경로 · 비밀번호가 든 주소는 말로 거절, 비공개 저장소는 「GitHub 연결하기」 → 연결 뒤 가져온다', async ({ browser }) => {
  const p = await open(browser, DESK)
  await newSheet(p)
  const url = p.locator('[data-test="folder-new-github"]')
  const error = p.locator('[data-test="folder-gh-error"]')
  const before = GH.requests.length
  for (const [v, says] of [['https://gitlab.com/gana-lab/team-handbook', 'GitHub(github.com) 주소만 가져올 수 있어요.'],
    ['/srv/repos/team-handbook', '내 컴퓨터나 서버의 경로는 가져올 수 없어요'],
    ['https://jung:secret@github.com/gana-lab/team-handbook', '주소에 이름 · 비밀번호 · 토큰을 넣지 마세요']]) {
    await url.fill(v)
    await expect(error).toContainText(says, { timeout: 15_000 })
  }
  expect(GH.requests.length).toBe(before)
  await shot(p, 'gh03-other-host')
  await url.fill('https://github.com/gana-lab/private-notes')
  await expect(error).toContainText('비공개 저장소라면 「연결」에서 GitHub 를 연결한 뒤 다시 해 주세요', { timeout: 15_000 })
  await expect(p.locator('[data-test="folder-gh-connect"]')).toHaveAttribute('href', '/settings/accounts')
  await expect(p.locator('[data-test="folder-new-submit"]')).toHaveText('가져오기')
  await shot(p, 'gh03-private-no-access')
  // the person's own GitHub connection (Settings › 연결 › GitHub — the token kept in their vault)
  await S.api(OWNER.token, '/connectors/github/token', { method: 'POST', body: { token: DEMO_TOKEN } })
  await url.fill('')
  await url.fill('https://github.com/gana-lab/private-notes')
  const card = p.locator('[data-test="folder-gh-card"]')
  await expect(card).toContainText('비공개', { timeout: 20_000 })
  await shot(p, 'gh03-private-connected')
  await p.locator('[data-test="folder-new-submit"]').click()
  await expect(p).toHaveURL(/\/folders\/private-notes(-\d+)?$/, { timeout: 20_000 })
  await done(p)
  await expect(p.locator('[data-test="folder-origin"]')).toContainText('비공개')
  // the token went to the stand-in as a header, and is nowhere in the folder's row
  expect(GH.requests.some((r) => r.path.startsWith('/gana-lab/private-notes.git') && r.auth?.startsWith('Basic '))).toBe(true)
  const f = await folderNamed('private-notes')
  expect(JSON.stringify(f.settings)).not.toContain(DEMO_TOKEN)
  await p.context().close()
})

test('F-GH-04 「GitHub 에서 다시 받기」 — 그대로면 최신, 새 커밋은 받고, 이 폴더를 고친 뒤에는 받지 않는다', async ({ browser }) => {
  const p = await open(browser, DESK)
  await p.goto('/folders/team-handbook')
  await done(p)
  const pull = p.locator('[data-test="folder-origin-pull"]')
  await expect(pull).toHaveText('GitHub 에서 다시 받기')
  await pull.click()
  await expect(p.getByText('이미 GitHub 의 최신 판이에요')).toBeVisible({ timeout: 15_000 })
  const sha2 = GH.commit('gana-lab/team-handbook', 'main', { 'docs/회고.md': '# 12월 회고\n\n잘한 것 · 아쉬운 것\n' }, '회고 더함')
  await pull.click()
  await expect(p.locator('[data-test="folder-origin-commit"]')).toContainText(sha2.slice(0, 7), { timeout: 30_000 })
  await done(p)
  await expect(fileRow(p, 'docs/회고.md')).toBeVisible({ timeout: 15_000 })
  await shot(p, 'gh04-pulled')
  const detail = await S.api(OWNER.token, '/folders/team-handbook')
  expect(detail.history[0].msg).toBe(`GitHub 에서 다시 받음: gana-lab/team-handbook · main @ ${sha2.slice(0, 7)}`)
  // a file of the folder's own (as 「파일 올리기」 sends it): taking again would overwrite it — refused, and said
  const up = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/team-handbook/files?path=${encodeURIComponent('우리 메모.md')}`,
    { method: 'POST', headers: { Authorization: `Bearer ${OWNER.token}`, 'Content-Type': 'application/octet-stream' }, body: '우리 메모\n' })
  expect(up.ok).toBe(true)
  GH.commit('gana-lab/team-handbook', 'main', { 'README.md': '# 팀 안내서 (12월)\n' }, '머리말')
  await p.reload()
  await done(p)
  await p.locator('[data-test="folder-origin-pull"]').click()
  // (said in the band, where it stays until the next press — not a toast gone before it is read)
  await expect(p.locator('[data-test="folder-origin-pull-error"]')).toContainText('이 폴더에서 바뀐 것이 있어 GitHub 의 새 판을 바로 받을 수 없어요', { timeout: 15_000 })
  await p.waitForTimeout(3500)
  await expect(p.locator('[data-test="folder-origin-pull-error"]')).toBeVisible()
  await shot(p, 'gh04-diverged')
  // (and the folder keeps its own file and what it had)
  await expect(fileRow(p, '우리 메모.md')).toBeVisible()
  expect((await S.api(OWNER.token, '/folders/team-handbook')).origin.commit).toBe(sha2)
  await p.context().close()
})

test('F-GH-05 한도를 넘으면 실패 띠에 까닭 · 「다시 시도」 · 「폴더 지우기」', async ({ browser }) => {
  const p = await open(browser, DESK)
  await newSheet(p)
  await p.locator('[data-test="folder-new-github"]').fill('gana-lab/too-many')
  await expect(p.locator('[data-test="folder-gh-card"]')).toContainText('gana-lab/too-many', { timeout: 20_000 })
  await p.locator('[data-test="folder-new-submit"]').click()
  await expect(p).toHaveURL(/\/folders\/too-many(-\d+)?$/, { timeout: 20_000 })
  const band = p.locator('[data-test="folder-origin"]')
  await expect(band).toHaveAttribute('data-state', 'failed', { timeout: 60_000 })
  await expect(p.locator('[data-test="folder-origin-error"]')).toContainText('파일이 너무 많아요(60개) — 한 번에 50개까지 가져와요.')
  await expect(p.locator('[data-test="folder-origin-pull"]')).toHaveText('다시 시도')
  await shot(p, 'gh05-failed')
  p.once('dialog', (d) => d.accept())
  await p.locator('[data-test="folder-origin-discard"]').click()
  await expect(p).toHaveURL(/\/folders$/, { timeout: 15_000 })
  expect(await folderNamed('too-many')).toBeUndefined()
  await p.context().close()
})

test('F-GH-06 어두운 테마 1280 — 주소 카드와 폴더 띠', async ({ browser }) => {
  const p = await open(browser, DESK, { theme: 'dark' })
  await newSheet(p)
  await p.locator('[data-test="folder-new-github"]').fill(`${HANDBOOK}/tree/release/2026-12`)
  await expect(p.locator('[data-test="folder-gh-card"]')).toContainText('release/2026-12', { timeout: 20_000 })
  await shot(p, 'gh06-sheet-1280-dark')
  await p.goto('/folders/team-handbook')
  await expect(p.locator('[data-test="folder-origin"]')).toBeVisible()
  await shot(p, 'gh06-folder-1280-dark')
  await p.context().close()
})

for (const theme of ['light', 'dark']) {
  test(`F-GH-07 휴대폰 390 (${theme}) — 시트와 띠가 넘치지 않는다`, async ({ browser }) => {
    const p = await open(browser, PHONE, { theme })
    await newSheet(p)
    await p.locator('[data-test="folder-new-github"]').fill(HANDBOOK)
    await expect(p.locator('[data-test="folder-gh-card"]')).toContainText('gana-lab/team-handbook', { timeout: 20_000 })
    expect(await noOverflow(p)).toBe(true)
    const box = await p.locator('form.box').boundingBox()
    expect(box.x >= 0 && box.x + box.width <= 391).toBe(true)
    await shot(p, `gh07-sheet-390-${theme}`)
    await p.goto('/folders/team-handbook')
    await expect(p.locator('[data-test="folder-origin"]')).toBeVisible()
    expect(await noOverflow(p)).toBe(true)
    const band = await p.locator('[data-test="folder-origin"]').boundingBox()
    expect(band.x >= 0 && band.x + band.width <= 391).toBe(true)
    // the round icon stays an icon (not stretched across the band like the other banners' text)
    const ic = await p.locator('[data-test="folder-origin"] .ghic').boundingBox()
    expect(ic.width).toBeLessThan(48)
    await shot(p, `gh07-folder-390-${theme}`)
    await p.context().close()
  })
}

// in the page: a folder of the computer as the browser hands it over (folder-drop.spec.js's fake) — here a clone of a GitHub repository
const FAKE_DROP = `(() => {
  const entryOf = (name, spec, parent) => {
    const fullPath = parent + '/' + name
    if (typeof spec === 'string') { const f = new File([spec], name); return { isFile: true, isDirectory: false, name, fullPath, file: (ok) => setTimeout(() => ok(f)) } }
    const kids = Object.entries(spec).map(([n, s]) => entryOf(n, s, fullPath))
    const find = (p) => { let cur = { kids }; for (const s of p.split('/')) { cur = (cur.kids || []).find((k) => k.name === s); if (!cur) return null } return cur }
    return { isFile: false, isDirectory: true, name, fullPath, kids,
      createReader() { let i = 0; return { readEntries(ok) { const b = kids.slice(i, i + 100); i += 100; setTimeout(() => ok(b)) } } },
      getDirectory(p, _o, ok, no) { const e = find(p); e && e.isDirectory ? ok(e) : no(new DOMException('not found', 'NotFoundError')) },
      getFile(p, _o, ok, no) { const e = find(p); e && e.isFile ? ok(e) : no(new DOMException('not found', 'NotFoundError')) } }
  }
  window.__dropFolder = (selector, name, spec) => {
    const root = entryOf(name, spec, '')
    const dt = { types: ['Files'], dropEffect: 'none', effectAllowed: 'all', files: [new File([''], name)],
      items: [{ kind: 'file', type: '', webkitGetAsEntry: () => root, getAsFile: () => null }] }
    const el = document.querySelector(selector)
    for (const t of ['dragenter', 'dragover', 'drop']) { const ev = new Event(t, { bubbles: true, cancelable: true }); Object.defineProperty(ev, 'dataTransfer', { value: dt }); el.dispatchEvent(ev) }
    return true
  }
})()`
const CLONE = { 'README.md': '# 팀 안내서\n', '.git': { config: '[core]\n\tbare = false\n[remote "origin"]\n\turl = https://github.com/gana-lab/team-handbook.git\n\tfetch = +refs/heads/*:refs/remotes/origin/*\n', HEAD: 'ref: refs/heads/main\n' } }

test('F-GH-08 놓은 폴더가 GitHub 저장소의 사본이면 「GitHub 주소로 가져오기」 → 「새 폴더」에 그 주소', async ({ browser }) => {
  const p = await open(browser, DESK, { init: FAKE_DROP })
  await p.goto('/folders')
  await p.locator('[data-test="folder-list"]').waitFor()
  await p.evaluate(([n, sp]) => window.__dropFolder('[data-test="folder-list"]', n, sp), ['team-handbook', CLONE])
  await expect(p.locator('[data-test="drop-sheet"][data-mode="new"]')).toBeVisible({ timeout: 20_000 })
  await expect(p.locator('[data-test="drop-git"]')).toContainText('github.com/gana-lab/team-handbook')
  await expect(p.locator('[data-test="drop-github"]')).toHaveText('GitHub 주소로 가져오기')
  await shot(p, 'gh08-drop-clone')
  await p.locator('[data-test="drop-github"]').click()
  await expect(p.locator('[data-test="drop-sheet"]')).toHaveCount(0)
  await expect(p.locator('[data-test="folder-new-github"]')).toHaveValue(HANDBOOK)
  await expect(p.locator('[data-test="folder-gh-card"]')).toContainText('gana-lab/team-handbook', { timeout: 20_000 })
  // (the next free name: 「team-handbook」 and 「team-handbook (gana-lab)」 are taken — F-GH-01 · 02)
  await expect(p.locator('form.box input.fld').first()).toHaveValue('team-handbook 2')
  await shot(p, 'gh08-new-sheet-from-drop')
  expect(p.errors).toEqual([])
  await p.context().close()
})
