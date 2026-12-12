// 폴더 — GitHub 와 동기화 (사용자 12-06 「GitHub 저장소를 원천으로 하는 폴더」, change openspec/changes/folder-github-source,
// spec openspec/changes/folder-github-source/specs/folder-github-sync).
//   F-GS-01 쓰기 권한이 있는 연결로 주소를 붙여 넣으면 「GitHub 와 동기화」가 골라져 있고(「한 번 가져오기」로 바꿀 수 있다), 「동기화 폴더
//           만들기」 → 폴더 main 이 GitHub 의 커밋 번호 그대로(얕게 한 단계), 띠에 저장소 · 브랜치 · 커밋 · 「GitHub 과 같아요」 ·
//           올릴 것 0 · 받을 것 0 · 등록한 사람, 목록에 「GitHub 동기화」
//   F-GS-02 「한 번 가져오기」라면 뺐을 것(비밀 파일 · 링크 · 하위 저장소)이 있는 저장소: 넣기 전에 수와 경로를 보이고, 편집자는 기다리고,
//           소유자의 「그래도 동기화」 뒤에 같은 커밋이 들어온다
//   F-GS-03 GitHub 에 새 커밋 → 열 때 본 끝(5분에 한 번)으로 「받을 것 1」, GitHub 연결이 없는 편집자가 「GitHub 에서 받기」 → 앞으로 감기,
//           같은 번호 · 고친 파일, 다시 누르면 「이미 최신」, 편집자에게는 「GitHub 로 올리기」가 없다
//   F-GS-04 변형 반영 + 파일 올리기 → 「올릴 것 N」 → 「GitHub 로 올리기」 확인 창(커밋 수 · 파일 수 · 저장소 · 브랜치 · 커밋 목록 · 이름과 메일 ·
//           공개 저장소 알림) → 「올리기」 → GitHub 에 같은 커밋들, 띠는 「같아요」
//   F-GS-05 두 쪽이 다 바뀜: 띠 「따로 바뀌었어요」, 받기는 그렇게 말하고 아무것도 받지 않으며, 올리기는 「먼저 받기」
//   F-GS-06 올리기 실패를 말로: 보호된 브랜치(GitHub 의 말과 함께) · 저장소 규칙(GH013) · 쓰기 권한 없음 · 연결 없음(「GitHub 연결하기」)
//   F-GS-07 어두운 테마 1280: 등록 시트의 고르기 · 등록 확인 띠 · 띠 · 올리기 확인 창
//   F-GS-08 휴대폰 390(밝은 · 어두운): 시트 · 띠 · 확인 창이 화면 밖으로 넘치지 않는다
// GitHub 는 대역(server/test/fixtures/fakeGithub.mjs — git smart HTTP(받기 · 올리기) · 저장소 API · compare, 루프백)이다: 이 맥 · CI 는
// github.com 에 기대지 않고, 실제 토큰을 쓰지 않는다. 자기 스택(lib/localStack.js: 회사 gsync-web 의 BFF + Vite, RT_GS_PORTS=<BFF>,<Vite>,<대역>
// 기본 8990,5390,8992 부터 빈 곳)을 띄우고 지운다. 모델은 부르지 않는다.
//   cd e2e && npx playwright test --project=feature tests/feature/folder-github-sync.spec.js
import { test, expect as expectAt } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { startStack, REPO, SERVER, freePort } from '../../lib/localStack.js'
import { startFakeGithub, seedSync, DEMO_TOKEN, READ_TOKEN } from '../../../server/test/fixtures/fakeGithub.mjs'

test.describe.configure({ mode: 'serial' })
const expect = expectAt.configure({ timeout: 15_000 })
const SHOTS = path.join(REPO, 'openspec/specs/folder-github-sync/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const TENANT = 'gsync-web'
const NOWHERE = 'http://127.0.0.1:9'
const [API_FROM, WEB_FROM, GH_FROM] = String(process.env.RT_GS_PORTS || '8990,5390,8992').split(',').map(Number)
const GUIDE = 'https://github.com/gana-lab/field-guide'
const KIT = 'https://github.com/gana-lab/site-kit'
const LOCKED = 'https://github.com/gana-lab/locked-guide'
// (someone who works on the repository on GitHub — an invented person)
const ON_GITHUB = { name: '도하람', email: 'doharam@example.test' }
const pg = createRequire(path.join(SERVER, 'package.json'))('pg')
const { config } = await import(path.join(SERVER, 'config.js'))

let S, GH, OWNER, EDITOR
test.beforeAll(async () => {
  fs.mkdirSync(SHOTS, { recursive: true })
  GH = await startFakeGithub({ port: freePort(GH_FROM, 10) })
  await cleanup()
  seedSync(GH)
  S = await startStack({ tenant: TENANT, apiFrom: API_FROM, webFrom: WEB_FROM, env: {
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_EMBED_URL: '',
    PRO_TENANT_HOSTS: 'en.localhost=en-demo', PRO_MCP_HUB_URL: NOWHERE, PRO_FOLDERS_GITHUB_STANDIN: GH.url } })
  OWNER = await S.person('gsync-owner@example.test', '정하윤')
  EDITOR = await S.person('gsync-editor@example.test', '윤가람')
  await S.join(OWNER); await S.join(EDITOR)
  // the owner's GitHub connection (Settings › 연결 › GitHub — a token in their vault) may push to the stand-in's repositories; the editor has none
  await S.api(OWNER.token, '/connectors/github/token', { method: 'POST', body: { token: DEMO_TOKEN } })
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

async function open(browser, opts, { theme = 'light', who = OWNER } = {}) {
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
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const inside = async (loc) => { const b = await loc.boundingBox(); return b.x >= 0 && b.x + b.width <= 391 }
const folderNamed = async (name) => (await S.q('select * from pro_folders where tenant_id=$1 and name=$2', [TENANT, name]))[0]
const mainOf = (f) => execFileSync('git', ['rev-parse', 'refs/heads/main'], { cwd: f.repo_path }).toString().trim()
async function newSheet(p) {
  await p.goto('/folders')
  await p.getByRole('button', { name: '새 지식', exact: true }).first().click()
  await expect(p.locator('[data-test="folder-new-github"]')).toBeVisible()
}
const fileRow = (p, rel) => p.locator(`[data-test="folder-file"][data-file="${rel}"]`)
const band = (p) => p.locator('[data-test="folder-sync"]')
const bandIs = (p, state, timeout = 60_000) => expect(band(p)).toHaveAttribute('data-state', state, { timeout })
const toast = (p) => p.locator('[data-test="folder-toast"]')
// (five minutes went by since the last look at GitHub: the next opening looks again)
const stale = (slug) => S.q(`update pro_folders set settings = jsonb_set(settings, '{origin,checked_at}', '"2000-01-01T00:00:00.000Z"') where tenant_id=$1 and slug=$2`, [TENANT, slug])
// a file as 「파일 올리기」 sends it: a commit on the folder's main
async function upload(who, slug, rel, text) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/${slug}/files?path=${encodeURIComponent(rel)}`,
    { method: 'POST', headers: { Authorization: `Bearer ${who.token}`, 'Content-Type': 'application/octet-stream' }, body: text })
  if (!r.ok) throw new Error(`upload ${rel} → ${r.status} ${await r.text()}`)
  return r.json()
}
// a variation of the person's (the workroom's server checkout), one file changed, saved and merged — what an agent's or a person's work does
async function viaVariation(who, slug, rel, text, message) {
  const v = await S.api(who.token, `/folders/${slug}/variations`, { method: 'POST', body: { title: message } })
  await S.api(who.token, `/folders/${slug}/variations/${v.id}/checkout`, { method: 'POST' })
  const dir = path.join(S.root, 'folders', TENANT, '.people', String(who.id).slice(0, 8), v.id)
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true })
  fs.writeFileSync(path.join(dir, rel), text)
  await S.api(who.token, `/folders/${slug}/variations/${v.id}/commit`, { method: 'POST', body: { message, release: true } })
  await S.api(who.token, `/folders/${slug}/merge`, { method: 'POST', body: { ids: [v.id] } })
  const t = Date.now()
  for (;;) {
    const [row] = await S.q('select status from pro_folder_variations where id=$1', [v.id])
    if (row?.status === 'merged') return v
    if (Date.now() - t > 30_000) throw new Error(`variation ${v.id} not merged: ${row?.status}`)
    await new Promise((ok) => setTimeout(ok, 300))
  }
}
async function registerSync(who, url) {
  const r = await S.api(who.token, '/folders/github', { method: 'POST', body: { url, mode: 'sync' } })
  const t = Date.now()
  for (;;) {
    const d = await S.api(who.token, `/folders/${r.folder?.slug || r.slug}`)
    if (d.origin?.state === 'done' || d.origin?.state === 'review') return d
    if (d.origin?.state === 'failed' || Date.now() - t > 60_000) throw new Error(`register ${url}: ${JSON.stringify(d.origin)}`)
    await new Promise((ok) => setTimeout(ok, 300))
  }
}

test('F-GS-01 「GitHub 와 동기화」를 골라 등록 — 커밋 번호 그대로, 띠에 저장소 · 브랜치 · 커밋 · 「같아요」 · 올릴 것 0 · 받을 것 0', async ({ browser }) => {
  const p = await open(browser, DESK)
  await newSheet(p)
  await p.locator('[data-test="folder-new-github"]').fill(GUIDE)
  await expect(p.locator('[data-test="folder-gh-card"]')).toContainText('gana-lab/field-guide', { timeout: 20_000 })
  const mode = p.locator('[data-test="folder-gh-mode"]')
  await expect(mode).toBeVisible()
  // (a connection that may write to it: sync is the choice made for the person)
  await expect(p.locator('[data-test="folder-gh-mode-sync"]')).toHaveAttribute('aria-checked', 'true')
  await expect(p.locator('[data-test="folder-gh-mode-sync"]')).toContainText('GitHub 와 동기화')
  await expect(p.locator('[data-test="folder-gh-mode-snapshot"]')).toContainText('한 번 가져오기')
  await expect(p.locator('[data-test="folder-gh-sync-note"]')).toContainText('토큰은 지식에 남지 않아요')   // (「지식」 — #264)
  await expect(p.locator('[data-test="folder-gh-mode-readonly"]')).toHaveCount(0)
  const submit = p.locator('[data-test="folder-new-submit"]')
  await expect(submit).toHaveText('동기화 지식 만들기')
  await p.locator('[data-test="folder-gh-mode-snapshot"]').click()
  await expect(submit).toHaveText('가져오기')
  await expect(p.locator('[data-test="folder-gh-sync-note"]')).toHaveCount(0)
  await p.locator('[data-test="folder-gh-mode-sync"]').click()
  await expect(submit).toHaveText('동기화 지식 만들기')
  await shot(p, 'gs01-sheet-1280-light')
  await submit.click()
  await expect(p).toHaveURL(/\/folders\/field-guide$/, { timeout: 20_000 })
  await bandIs(p, 'synced')
  const sha = GH.head('gana-lab/field-guide', 'main')
  await expect(p.locator('[data-test="folder-sync-repo"]')).toHaveAttribute('href', GUIDE)
  await expect(p.locator('[data-test="folder-sync-branch"]')).toHaveAttribute('href', `${GUIDE}/tree/main`)
  await expect(p.locator('[data-test="folder-sync-commit"]')).toHaveAttribute('href', `${GUIDE}/commit/${sha}`)
  await expect(p.locator('[data-test="folder-sync-state"]')).toContainText('GitHub 과 같아요')
  await expect(p.locator('[data-test="folder-sync-ahead"]')).toHaveText('올릴 것 0')
  await expect(p.locator('[data-test="folder-sync-behind"]')).toHaveText('받을 것 0')
  await expect(p.locator('[data-test="folder-sync-registrant"]')).toHaveText('정하윤 님의 GitHub 연결')
  await expect(p.locator('[data-test="folder-sync-pull"]')).toHaveText('GitHub 에서 받기')
  await expect(p.locator('[data-test="folder-sync-push"]')).toHaveText('GitHub 로 올리기')
  for (const f of ['README.md', 'docs/점검 순서.md', 'docs/안전 수칙.md', 'checklists/월간 점검.md']) await expect(fileRow(p, f)).toBeVisible({ timeout: 15_000 })
  await shot(p, 'gs01-folder-1280-light')
  // the folder's main IS GitHub's commit (no commit of its own on top), taken one deep — the repository's past stays on GitHub
  const f = await folderNamed('field-guide')
  expect(mainOf(f)).toBe(sha)
  expect(fs.readFileSync(path.join(f.repo_path, '.git/shallow'), 'utf8').trim()).toBe(sha)
  expect(f.settings.origin.mode).toBe('sync')
  expect(JSON.stringify(f.settings)).not.toContain(DEMO_TOKEN)
  expect(fs.readFileSync(path.join(f.repo_path, '.git/config'), 'utf8')).not.toContain(DEMO_TOKEN)
  // the editor of the folder (no GitHub connection of their own)
  await S.api(OWNER.token, '/folders/field-guide/members', { method: 'POST', body: { type: 'user', id: EDITOR.id, role: 'editor' } })
  await p.goto('/folders')
  const badge = p.locator('[data-test="folder-row"][data-slug="field-guide"] [data-test="folder-github-badge"]')
  await expect(badge).toHaveText('GitHub 동기화')
  await expect(badge).toHaveAttribute('data-mode', 'sync')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-GS-02 한 번 가져오기라면 뺐을 것 — 넣기 전에 수와 경로, 편집자는 기다리고 소유자의 「그래도 동기화」 뒤에 들어온다', async ({ browser }) => {
  const p = await open(browser, DESK)
  await newSheet(p)
  await p.locator('[data-test="folder-new-github"]').fill(KIT)
  await expect(p.locator('[data-test="folder-gh-card"]')).toContainText('gana-lab/site-kit', { timeout: 20_000 })
  await expect(p.locator('[data-test="folder-gh-mode-sync"]')).toHaveAttribute('aria-checked', 'true')
  await p.locator('[data-test="folder-new-submit"]').click()
  await expect(p).toHaveURL(/\/folders\/site-kit$/, { timeout: 20_000 })
  await bandIs(p, 'review')
  const review = p.locator('[data-test="folder-sync-review"]')
  await expect(review).toContainText('「한 번 가져오기」라면 빼고 받았을 것이 있어요')
  for (const [kind, n] of [['name', 1], ['symlink', 1], ['submodule', 1]]) await expect(review.locator(`.chip[data-kind="${kind}"]`)).toContainText(String(n))
  const paths = p.locator('[data-test="folder-sync-review-paths"]')
  await expect(paths).toContainText('경로 3개')
  for (const x of ['config/.env.production', 'docs/latest.md', 'vendor/shared-tools']) await expect(paths).toContainText(x)
  await expect(p.locator('[data-test="folder-sync-consent"]')).toHaveText('그래도 동기화')
  // nothing in the folder yet: the commit waits on the server, out of sight
  await expect(fileRow(p, 'README.md')).toHaveCount(0)
  await shot(p, 'gs02-review-1280-light')
  const f = await folderNamed('site-kit')
  expect(mainOf(f)).not.toBe(GH.head('gana-lab/site-kit', 'main'))
  // the editor sees it, and waits for the owner
  await S.api(OWNER.token, '/folders/site-kit/members', { method: 'POST', body: { type: 'user', id: EDITOR.id, role: 'editor' } })
  const e = await open(browser, DESK, { who: EDITOR })
  await e.goto('/folders/site-kit')
  await expect(e.locator('[data-test="folder-sync-review-wait"]')).toHaveText('지식 소유자가 확인하기를 기다리고 있어요.')
  await expect(e.locator('[data-test="folder-sync-consent"]')).toHaveCount(0)
  await e.context().close()
  // the owner agrees: the same commit comes in, and what was agreed to stays readable on the band
  await p.locator('[data-test="folder-sync-consent"]').click()
  await expect(toast(p)).toHaveText('GitHub 와 동기화하는 지식으로 등록했어요')
  await bandIs(p, 'synced')
  await expect(fileRow(p, 'scripts/run.md')).toBeVisible({ timeout: 15_000 })
  const notes = p.locator('[data-test="folder-sync-notes"]')
  await expect(notes).toContainText('등록 때 확인한 것 3개')
  await notes.locator('summary').click()
  await expect(notes).toContainText('vendor/shared-tools')
  await shot(p, 'gs02-consented-1280-light')
  expect(mainOf(await folderNamed('site-kit'))).toBe(GH.head('gana-lab/site-kit', 'main'))
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-GS-03 GitHub 의 새 커밋 → 「받을 것 1」 → 연결 없는 편집자가 「GitHub 에서 받기」 → 같은 번호, 다시 누르면 「이미 최신」', async ({ browser }) => {
  const sha2 = GH.commit('gana-lab/field-guide', 'main', { 'docs/안전 수칙.md': '# 안전 수칙\n\n- 보호구 착용\n- 두 사람이 함께\n- 비상 연락망 확인\n' }, '안전 수칙에 비상 연락망 더함', ON_GITHUB)
  await stale('field-guide')
  const p = await open(browser, DESK, { who: EDITOR })
  await p.goto('/folders/field-guide')
  await bandIs(p, 'behind', 30_000)
  await expect(p.locator('[data-test="folder-sync-state"]')).toContainText('GitHub 에 새 커밋이 있어요')
  await expect(p.locator('[data-test="folder-sync-behind"]')).toHaveText('받을 것 1')
  await expect(p.locator('[data-test="folder-sync-ahead"]')).toHaveText('올릴 것 0')
  // pushing is the owner's (the registrant's) — not on the editor's band
  await expect(p.locator('[data-test="folder-sync-push"]')).toHaveCount(0)
  await shot(p, 'gs03-behind-1280-light')
  await p.locator('[data-test="folder-sync-pull"]').click()
  await expect(toast(p)).toHaveText('GitHub 에서 새 커밋을 받고 있어요')
  await expect(p.locator('[data-test="folder-sync-commit"]')).toHaveAttribute('href', `${GUIDE}/commit/${sha2}`, { timeout: 30_000 })
  await bandIs(p, 'synced')
  await expect(p.locator('[data-test="folder-sync-behind"]')).toHaveText('받을 것 0')
  await shot(p, 'gs03-pulled-1280-light')
  const f = await folderNamed('field-guide')
  expect(mainOf(f)).toBe(sha2)
  const raw = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/field-guide/raw?path=${encodeURIComponent('docs/안전 수칙.md')}`, { headers: { Authorization: `Bearer ${EDITOR.token}` } })
  expect(await raw.text()).toContain('비상 연락망 확인')
  await p.locator('[data-test="folder-sync-pull"]').click()
  await expect(toast(p)).toHaveText('이미 GitHub 의 최신 판이에요')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-GS-04 변형 반영 · 파일 올리기 → 「올릴 것」 → 확인 창(커밋 · 파일 · 이름과 메일) → 「올리기」 → GitHub 에 같은 커밋', async ({ browser }) => {
  await viaVariation(EDITOR, 'field-guide', 'docs/점검 순서.md', '# 점검 순서\n\n1. 전원 확인\n2. 계기 확인\n3. 사진으로 기록\n4. 기록\n', '점검 순서에 사진 기록 더함')
  await upload(OWNER, 'field-guide', 'checklists/주간 점검.md', '# 주간 점검\n\n- [ ] 소화기 압력\n- [ ] 출입문\n')
  const d = await S.api(OWNER.token, '/folders/field-guide')
  const n = d.origin.ahead
  expect(n).toBeGreaterThanOrEqual(2)
  const p = await open(browser, DESK)
  await p.goto('/folders/field-guide')
  await bandIs(p, 'ahead', 30_000)
  await expect(p.locator('[data-test="folder-sync-state"]')).toContainText('GitHub 에 올릴 커밋이 있어요')
  await expect(p.locator('[data-test="folder-sync-ahead"]')).toHaveText(`올릴 것 ${n}`)
  await shot(p, 'gs04-ahead-1280-light')
  await p.locator('[data-test="folder-sync-push"]').click()
  const sheet = p.locator('[data-test="folder-sync-push-sheet"]')
  await expect(sheet).toBeVisible()
  await expect(p.locator('[data-test="folder-sync-push-lead"]')).toHaveText(`커밋 ${n}개 · 파일 2개를 gana-lab/field-guide 의 main 브랜치로 올려요.`)
  const commits = p.locator('[data-test="folder-sync-push-commits"]')
  await expect(commits).toContainText('점검 순서에 사진 기록 더함')
  await expect(commits).toContainText('윤가람')
  const people = p.locator('[data-test="folder-sync-push-authors"]')
  await expect(people).toContainText('윤가람 <gsync-editor@example.test>')
  await expect(people).toContainText('정하윤 <gsync-owner@example.test>')
  await expect(p.locator('[data-test="folder-sync-push-public"]')).toHaveText('공개 저장소예요 — 이 이름과 메일은 누구나 볼 수 있어요.')
  await expect(sheet).toContainText('강제로 올리지 않아요')
  await shot(p, 'gs04-push-sheet-1280-light')
  const before = GH.head('gana-lab/field-guide', 'main')
  await p.locator('[data-test="folder-sync-push-go"]').click()
  await expect(toast(p)).toHaveText(`GitHub 로 올렸어요 — 커밋 ${n}개`)
  await expect(sheet).toHaveCount(0)
  await bandIs(p, 'synced')
  await expect(p.locator('[data-test="folder-sync-ahead"]')).toHaveText('올릴 것 0')
  await shot(p, 'gs04-pushed-1280-light')
  // GitHub has the folder's commits — the same numbers, on top of what it had
  const f = await folderNamed('field-guide')
  const head = GH.head('gana-lab/field-guide', 'main')
  expect(head).toBe(mainOf(f))
  expect(head).not.toBe(before)
  const log = GH.log('gana-lab/field-guide', 'main', n + 1)
  expect(log[n].sha).toBe(before)
  expect(log.map((c) => c.subject).join('\n')).toContain('점검 순서에 사진 기록 더함')
  expect(GH.show('gana-lab/field-guide', 'main', 'checklists/주간 점검.md')).toContain('출입문')
  await expect(p.locator('[data-test="folder-sync-commit"]')).toHaveAttribute('href', `${GUIDE}/commit/${head}`)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-GS-05 두 쪽이 다 바뀜 — 띠는 「따로 바뀌었어요」, 받기는 받지 않고 말하며, 올리기는 「먼저 받기」', async ({ browser }) => {
  const theirs = GH.commit('gana-lab/field-guide', 'main', { 'README.md': '# 현장 안내서 (12월)\n' }, '머리말 고침', ON_GITHUB)
  await upload(OWNER, 'field-guide', '우리 메모.md', '이 폴더에서 쓴 메모\n')
  await stale('field-guide')
  const p = await open(browser, DESK)
  await p.goto('/folders/field-guide')
  await bandIs(p, 'diverged', 30_000)
  await expect(p.locator('[data-test="folder-sync-state"]')).toContainText('GitHub 과 이 지식이 따로 바뀌었어요')
  await expect(p.locator('[data-test="folder-sync-ahead"]')).toHaveText('올릴 것 1')
  await expect(p.locator('[data-test="folder-sync-behind"]')).toHaveText('받을 것 1')
  const mine = mainOf(await folderNamed('field-guide'))
  await p.locator('[data-test="folder-sync-pull"]').click()
  await expect(p.locator('[data-test="folder-sync-error"]')).toContainText('GitHub 과 이 지식이 따로 바뀌었어요', { timeout: 15_000 })
  await shot(p, 'gs05-diverged-1280-light')
  expect(mainOf(await folderNamed('field-guide'))).toBe(mine)
  await p.locator('[data-test="folder-sync-push"]').click()
  await expect(p.locator('[data-test="folder-sync-error"]')).toHaveText('GitHub 에 이 지식이 아직 받지 않은 커밋이 있어요 — 먼저 「GitHub 에서 받기」를 해 주세요.', { timeout: 15_000 })
  await expect(p.locator('[data-test="folder-sync-push-sheet"]')).toHaveCount(0)
  await shot(p, 'gs05-must-pull-1280-light')
  // nothing moved on either side
  expect(GH.head('gana-lab/field-guide', 'main')).toBe(theirs)
  expect(mainOf(await folderNamed('field-guide'))).toBe(mine)
  await p.context().close()
})

test('F-GS-06 올리기 실패를 말로 — 보호된 브랜치 · 저장소 규칙(GitHub 의 말) · 쓰기 권한 없음 · 연결 없음', async ({ browser }) => {
  await registerSync(OWNER, LOCKED)
  const base = GH.head('gana-lab/locked-guide', 'main')
  await upload(OWNER, 'locked-guide', 'notes.md', '# 메모\n')
  const p = await open(browser, DESK)
  await p.goto('/folders/locked-guide')
  await bandIs(p, 'ahead', 30_000)
  const err = p.locator('[data-test="folder-sync-push-error"]')
  const tryPush = async () => {
    await p.locator('[data-test="folder-sync-push"]').click()
    await expect(p.locator('[data-test="folder-sync-push-sheet"]')).toBeVisible()
    await p.locator('[data-test="folder-sync-push-go"]').click()
  }
  const close = () => p.locator('[data-test="folder-sync-push-sheet"] .ft .pill-btn').click()
  // a protected branch (GitHub's GH006): said, with GitHub's own words
  await tryPush()
  await expect(err).toContainText('‘main’ 브랜치가 보호돼 있어 바로 올릴 수 없어요', { timeout: 20_000 })
  await expect(err).toContainText('Changes must be made through a pull request')
  await shot(p, 'gs06-protected-1280-light')
  await close()
  // a repository rule (GH013): GitHub's lines as they came
  GH.unprotect('gana-lab/locked-guide')
  GH.rule('gana-lab/locked-guide', ['error: GH013: Repository rule violations found for refs/heads/main.', '- Commits must have verified signatures.'])
  await tryPush()
  await expect(err).toContainText('GitHub 가 올리기를 거절했어요', { timeout: 20_000 })
  await expect(err).toContainText('Commits must have verified signatures')
  await shot(p, 'gs06-rule-1280-light')
  await close()
  // the registrant's connection may only read
  GH.unprotect('gana-lab/locked-guide')
  await S.api(OWNER.token, '/connectors/github/token', { method: 'POST', body: { token: READ_TOKEN } })
  await tryPush()
  await expect(err).toContainText('내 GitHub 연결에 이 저장소 쓰기 권한이 없어요', { timeout: 20_000 })
  await shot(p, 'gs06-no-write-1280-light')
  await close()
  // no connection at all: said before anything goes, with where to connect
  await S.q(`delete from pro_vault_items where user_id=$1`, [OWNER.id])
  await p.locator('[data-test="folder-sync-push"]').click()
  await expect(p.locator('[data-test="folder-sync-error"]')).toContainText('GitHub 연결이 없어 올릴 수 없어요', { timeout: 15_000 })
  await expect(p.locator('[data-test="folder-sync-connect"]')).toHaveAttribute('href', '/settings/accounts')
  await shot(p, 'gs06-no-connection-1280-light')
  // (GitHub never took a commit; the folder keeps its own)
  expect(GH.head('gana-lab/locked-guide', 'main')).toBe(base)
  await S.api(OWNER.token, '/connectors/github/token', { method: 'POST', body: { token: DEMO_TOKEN } })
  // the connection back: the same push goes through
  await p.reload()
  await bandIs(p, 'ahead', 30_000)
  await tryPush()
  await expect(toast(p)).toHaveText('GitHub 로 올렸어요 — 커밋 1개', { timeout: 20_000 })
  expect(GH.head('gana-lab/locked-guide', 'main')).toBe(mainOf(await folderNamed('locked-guide')))
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-GS-07 어두운 테마 1280 — 등록 시트의 고르기 · 띠 · 올리기 확인 창', async ({ browser }) => {
  const p = await open(browser, DESK, { theme: 'dark' })
  await newSheet(p)
  await p.locator('[data-test="folder-new-github"]').fill(GUIDE)
  await expect(p.locator('[data-test="folder-gh-mode-sync"]')).toHaveAttribute('aria-checked', 'true', { timeout: 20_000 })
  await shot(p, 'gs07-sheet-1280-dark')
  await p.goto('/folders/site-kit')
  await bandIs(p, 'synced')
  await shot(p, 'gs07-band-1280-dark')
  await upload(OWNER, 'locked-guide', 'notes-2.md', '# 메모 2\n')
  await p.goto('/folders/locked-guide')
  await bandIs(p, 'ahead', 30_000)
  await p.locator('[data-test="folder-sync-push"]').click()
  await expect(p.locator('[data-test="folder-sync-push-sheet"]')).toBeVisible()
  await shot(p, 'gs07-push-sheet-1280-dark')
  await p.context().close()
})

for (const theme of ['light', 'dark']) {
  test(`F-GS-08 휴대폰 390 (${theme}) — 시트 · 띠 · 확인 창이 넘치지 않는다`, async ({ browser }) => {
    const p = await open(browser, PHONE, { theme })
    await newSheet(p)
    await p.locator('[data-test="folder-new-github"]').fill(GUIDE)
    await expect(p.locator('[data-test="folder-gh-mode-sync"]')).toHaveAttribute('aria-checked', 'true', { timeout: 20_000 })
    expect(await noOverflow(p)).toBe(true)
    expect(await inside(p.locator('[data-test="folder-gh-mode"]'))).toBe(true)
    await shot(p, `gs08-sheet-390-${theme}`)
    await p.goto('/folders/locked-guide')
    await bandIs(p, 'ahead', 30_000)
    expect(await noOverflow(p)).toBe(true)
    expect(await inside(band(p))).toBe(true)
    const ic = await band(p).locator('.ghic').boundingBox()
    expect(ic.width).toBeLessThan(48)
    await shot(p, `gs08-band-390-${theme}`)
    await p.locator('[data-test="folder-sync-push"]').click()
    const sheet = p.locator('[data-test="folder-sync-push-sheet"]')
    await expect(sheet).toBeVisible()
    expect(await inside(sheet)).toBe(true)
    expect(await noOverflow(p)).toBe(true)
    await shot(p, `gs08-push-sheet-390-${theme}`)
    await p.context().close()
  })
}
