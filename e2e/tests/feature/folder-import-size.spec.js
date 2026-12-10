// 폴더 — GitHub 주소로 새 폴더: 한도 2GB(환경 변수) · 이력 크기로 미리 거절하지 않음 · 큰 파일은 받지 않음 (사용자 12-08 「입력 사이즈가
// 너무 작다 … 200MB 보다는 훨씬 크게 … 2G … env 설정에 두도록 하고 기본값은 2G」, change openspec/changes/folder-import-size-2g, spec
// openspec/specs/folder-from-github).
//   F-FIS-01 이력만 큰 저장소(GitHub 크기 1.7GB — 사용자 화면의 그 경우)를 붙여 넣으면 거절 없이 카드(「이력 포함 약 1.7GB」)와
//            「한 번에 2GB까지 받아요.」 → 「가져오기」 → 받는 띠 → 끝: 파일이 들어오고 50MB 넘는 파일은 「가져오지 않은 것」(큰 파일),
//            그 파일은 대역이 보내지도 않았다(부분 받기)
//   F-FIS-02 한도를 넘는 저장소 — 한도를 바꾼 서버(PRO_FOLDERS_IMPORT_MAX_MB=1): 시트가 「한 번에 1MB까지 받아요.」, 실패 띠가
//            「… 한 번에 1MB까지 가져와요.」
//   F-FIS-03 휴대폰 390 · 밤 테마 1280: 카드 · 한도 · 「가져오지 않은 것」이 넘치지 않는다
// GitHub 는 대역(server/test/fixtures/fakeGithub.mjs — git smart HTTP 와 저장소 API, 부분 받기는 GitHub 처럼)이다. 자기 스택(lib/localStack.js:
// 회사 folder-import-size 의 BFF + Vite, RT_FIS_PORTS=<BFF>,<Vite>,<대역> 기본 8985,5385,8987 부터 빈 곳)을 띄우고 지운다. 모델은 부르지 않는다.
//   cd e2e && npx playwright test --project=feature tests/feature/folder-import-size.spec.js
import { test, expect as expectAt } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { startStack, REPO, SERVER, freePort } from '../../lib/localStack.js'
import { startFakeGithub } from '../../../server/test/fixtures/fakeGithub.mjs'

test.describe.configure({ mode: 'serial' })
const expect = expectAt.configure({ timeout: 15_000 })
const SHOTS = path.join(REPO, 'openspec/specs/folder-from-github/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const TENANT = 'folder-import-size'
const NOWHERE = 'http://127.0.0.1:9'
const [API_FROM, WEB_FROM, GH_FROM] = String(process.env.RT_FIS_PORTS || '8985,5385,8987').split(',').map(Number)
const MB = 1024 * 1024
const SITE = 'https://github.com/gana-precision/homepage'
const BIG = 'media/intro-film.mp4'
const pg = createRequire(path.join(SERVER, 'package.json'))('pg')
const { config } = await import(path.join(SERVER, 'config.js'))
const STACK_ENV = { PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_EMBED_URL: '',
  PRO_TENANT_HOSTS: 'en.localhost=en-demo', PRO_MCP_HUB_URL: NOWHERE }

let S, GH, OWNER
test.beforeAll(async () => {
  fs.mkdirSync(SHOTS, { recursive: true })
  GH = await startFakeGithub({ port: freePort(GH_FROM, 10) })
  await cleanup()
  // the user's case: a site whose history on GitHub is 1.7GB, its newest commit small — and one file over 50MB (a film)
  GH.repo('gana-precision/homepage', {
    description: '가나정밀 홈페이지 — 제품 소개 · 공지 · 자료실',
    files: {
      'README.md': '# 가나정밀 홈페이지\n\n제품 소개 · 공지 · 자료실을 담은 정적 사이트예요.\n',
      'index.html': '<!doctype html><title>가나정밀</title><h1>가나정밀</h1>\n',
      'products/정밀 가공.md': '# 정밀 가공\n\n5축 가공 · 연삭 · 측정.\n',
      'notice/2026-12 설비 점검.md': '# 12월 설비 점검 안내\n\n12월 20일 오전 라인 정지.\n',
      'images/logo.svg': '<svg xmlns="http://www.w3.org/2000/svg" width="10" height="10"/>\n',
      [BIG]: Buffer.alloc(51 * MB, 7),
    },
  })
  GH.set('gana-precision/homepage', { sizeKb: 1_730_771 })
  S = await startStack({ tenant: TENANT, apiFrom: API_FROM, webFrom: WEB_FROM, env: { ...STACK_ENV, PRO_FOLDERS_GITHUB_STANDIN: GH.url } })
  OWNER = await S.person('pro-rt-fis-owner@uengine.org', '윤가람')
  await S.join(OWNER)
})
async function cleanup() {
  const db = new pg.Pool({ ...config.db, max: 1 })
  try {
    for (const t of [TENANT, `${TENANT}-small`]) {
      await db.query('delete from pro_folders where tenant_id=$1', [t]).catch(() => {})
      await db.query('delete from pro_team_members where tenant_id=$1', [t]).catch(() => {})
      await db.query('delete from users where tenant_id=$1', [t]).catch(() => {})
    }
  } finally { await db.end() }
}
test.afterAll(async () => {
  if (S) { await cleanup(); await S.stop() }
  if (GH) { await GH.close(); fs.rmSync(GH.root, { recursive: true, force: true }) }
})

async function open(browser, opts, { theme = 'light', who = OWNER, stack = S } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: stack.web })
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
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
async function newSheet(p) {
  await p.goto('/folders')
  await p.getByRole('button', { name: '새 지식', exact: true }).first().click()
  await expect(p.locator('[data-test="folder-new-github"]')).toBeVisible()
}
const fileRow = (p, rel) => p.locator(`[data-test="folder-file"][data-file="${rel}"]`)
const state = (p, s) => expect(p.locator('[data-test="folder-origin"]')).toHaveAttribute('data-state', s, { timeout: 60_000 })
// what the stand-in sent for the repository's fetches (protocol v2 「fetch」)
const sent = (full, from) => GH.requests.slice(from).filter((r) => r.method === 'POST' && r.path === `/${full}.git/git-upload-pack` && r.command === 'fetch').reduce((n, r) => n + r.bytes, 0)

test('F-FIS-01 이력만 큰 저장소(1.7GB)를 거절 없이 — 카드 · 「한 번에 2GB까지」 → 가져오기 → 받는 띠 → 파일 · 큰 파일은 받지도 않고 「가져오지 않은 것」', async ({ browser }) => {
  const p = await open(browser, DESK)
  GH.set('gana-precision/homepage', { slowMs: 1500 })
  await newSheet(p)
  await p.locator('[data-test="folder-new-github"]').fill(SITE)
  const card = p.locator('[data-test="folder-gh-card"]')
  await expect(card).toContainText('gana-precision/homepage', { timeout: 20_000 })
  await expect(card).toContainText('이력 포함 약 1.7GB')
  await expect(p.locator('[data-test="folder-gh-error"]')).toHaveCount(0)
  await expect(p.locator('[data-test="folder-gh-limit"]')).toHaveText('한 번에 2GB까지 받아요.')
  await expect(p.locator('form.box input.fld').first()).toHaveValue('homepage')
  await shot(p, 'fis01-sheet-1280-light')
  const from = GH.requests.length
  await p.locator('[data-test="folder-new-submit"]').click()
  await expect(p).toHaveURL(/\/folders\/homepage$/, { timeout: 20_000 })
  await expect(p.locator('[data-test="folder-origin-progress"]')).toBeVisible({ timeout: 10_000 })
  await shot(p, 'fis01-coming-1280-light')
  GH.set('gana-precision/homepage', { slowMs: 0 })
  await state(p, 'done')
  await expect(p.locator('[data-test="folder-origin-done"]')).toContainText('파일 5개')
  const left = p.locator('[data-test="folder-origin-left"]')
  await expect(left).toContainText('가져오지 않은 것 1개')
  await left.locator('summary').click()
  await expect(left).toContainText(BIG)
  await expect(left).toContainText('큰 파일')
  for (const f of ['README.md', 'index.html', 'products/정밀 가공.md']) await expect(fileRow(p, f)).toBeVisible({ timeout: 15_000 })
  await expect(fileRow(p, BIG)).toHaveCount(0)
  await shot(p, 'fis01-folder-1280-light')
  // the film never came: the stand-in sent far less than its 51MB
  const bytes = sent('gana-precision/homepage', from)
  expect(bytes).toBeGreaterThan(0)
  expect(bytes).toBeLessThan(1 * MB)
  const o = (await S.q('select settings->\'origin\' as o from pro_folders where tenant_id=$1 and name=$2', [TENANT, 'homepage']))[0].o
  expect(o.left.paths).toEqual([{ path: BIG, reason: 'large', word: '큰 파일' }])
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FIS-02 한도를 넘는 저장소 — 한도를 바꾼 서버(PRO_FOLDERS_IMPORT_MAX_MB=1)는 시트 · 실패 띠에 그 한도를 말한다', async ({ browser }) => {
  // a server of its own with the limit set to 1MB (the environment variable, nothing else)
  GH.repo('gana-precision/drawings', { description: '가나정밀 도면 모음', files: { 'A-100 축.txt': 'A'.repeat(700 * 1024), 'A-200 하우징.txt': 'B'.repeat(700 * 1024) } })
  const small = await startStack({ tenant: `${TENANT}-small`, apiFrom: API_FROM + 3, webFrom: WEB_FROM + 3, env: { ...STACK_ENV, PRO_FOLDERS_GITHUB_STANDIN: GH.url, PRO_FOLDERS_IMPORT_MAX_MB: '1' } })
  try {
    const who = await small.person('pro-rt-fis-small@uengine.org', '윤가람')
    await small.join(who)
    const p = await open(browser, DESK, { who, stack: small })
    await newSheet(p)
    await p.locator('[data-test="folder-new-github"]').fill('https://github.com/gana-precision/drawings')
    await expect(p.locator('[data-test="folder-gh-card"]')).toContainText('gana-precision/drawings', { timeout: 20_000 })
    await expect(p.locator('[data-test="folder-gh-limit"]')).toHaveText('한 번에 1MB까지 받아요.')
    await p.locator('[data-test="folder-new-submit"]').click()
    await expect(p).toHaveURL(/\/folders\/drawings$/, { timeout: 20_000 })
    await state(p, 'failed')
    await expect(p.locator('[data-test="folder-origin"]')).toContainText('파일을 모두 합친 크기가 1MB예요 — 한 번에 1MB까지 가져와요.')
    await shot(p, 'fis02-too-big-1280-light')
    expect(p.errors).toEqual([])
    await p.context().close()
  } finally { await small.stop() }
})

for (const [name, opts, theme] of [['390-light', PHONE, 'light'], ['1280-dark', DESK, 'dark']]) {
  test(`F-FIS-03 ${name} — 카드 · 한도 · 「가져오지 않은 것」이 넘치지 않는다`, async ({ browser }) => {
    const p = await open(browser, opts, { theme })
    await newSheet(p)
    await p.locator('[data-test="folder-new-github"]').fill(SITE)
    await expect(p.locator('[data-test="folder-gh-card"]')).toContainText('이력 포함 약 1.7GB', { timeout: 20_000 })
    await expect(p.locator('[data-test="folder-gh-limit"]')).toBeVisible()
    expect(await noOverflow(p)).toBe(true)
    await shot(p, `fis03-sheet-${name}`)
    await p.goto('/folders/homepage')
    const left = p.locator('[data-test="folder-origin-left"]')
    await expect(left).toContainText('가져오지 않은 것 1개')
    await left.locator('summary').click()
    await expect(left).toContainText(BIG)
    expect(await noOverflow(p)).toBe(true)
    await shot(p, `fis03-folder-${name}`)
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}
