// 스킬 등록에 스킬만의 크기 한도를 두지 않는다 — 한 번의 폴더 올리기 한도(파일 20,000개 · 200 MB · 파일 하나 50 MB)만 남기고, 「＋ 스킬 추가」를
// 폴더 탭(폴더 목록 · 폴더 화면 「올리기 ▾」)에도 둔다 (openspec/changes/skill-size-no-limit — 고치는 change: folder-as-skill #256).
// 사용자(2026-12-10): 「스킬등록 사이즈 한도가 있나? 없어야 할거 같은데... 그리고 스킬등록하는 버튼은 아직 반영이 안됐나? 폴더에 등록해서 등록하는
// 우회로만 반영된..」
//   F-SSN-00 (고치기 전 코드, SSN_BEFORE=1) 14 MB 스킬이 띠에서 「스킬로 등록하기에는 파일이 너무 많거나 커요(300개 · 8 MB 까지)」에 막힌다
//   F-SSN-01 PC 1280: 같은 폴더의 띠에서 14 MB 스킬을 체크 · 회사에 공유(두 번째 확인) · 등록 → 회사 스킬, 스킬 폴더에 25개, 대역 에이전트 서버가
//            받은 ZIP 을 풀어 보면 파일 지문이 스킬 폴더와 같다
//   F-SSN-02 휴대폰 390: 「설정 › 스킬 › ＋ 스킬 추가 › ZIP 고르기」로 14 MB ZIP → 「파일 25개 · 14.0 MB」 → 등록 → 내 스킬 · 밤 화면
//   F-SSN-03 폴더 탭: 폴더 목록 「새 폴더」 옆 「＋ 스킬 추가」 · 폴더 화면 「올리기 ▾ › 스킬 추가」 → ZIP 으로 등록하면 스킬 폴더가 열림(지금 폴더는
//            그대로), 휴대폰 390 · 밤 화면에서 두 자리 모두 보이고 「폴더 고르기」는 없음
//   F-SSN-04 앞단이 연결을 끊음 → 미리 보기에 「서버가 이 요청을 받지 않고 연결을 끊었어요 — 한 번에 올릴 수 있는 한도(…)를 넘었는지…」
// 자기 스택(lib/localStack.js: 회사 skill-size 의 BFF 8996 + Vite 5396 — 쓰이고 있으면 멈춘다; RT_SSN_API_PORT · RT_SSN_WEB_PORT). 대역 에이전트
// 서버(59996)는 스킬 설치(/skills/upload)를 받아 실제 deepagents 처럼 python zipfile 로 풀고(압축 ZIP 이 SKILL_UPLOAD_MAX_MB 를 넘으면 413), 설치
// 목록을 돌려준다. 모델은 쓰지 않는다(「부르는 스킬」 판정은 실패 → 「확인 못 함」). 사람 · 회사 · 자료는 지어낸 것이다(가나정밀 · 윤가람).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/skill-size.spec.js
//   (고치기 전 코드: SSN_BEFORE=1 — F-SSN-00 만 돈다)
import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { batchBody } from '../../../src/folderDrop.js'
import { bigSkill, writeTree, fingerprints, fingerprintsOf, SKILL_NAME } from '../../../server/test/fixtures/bigSkill.mjs'
import { makeZip } from '../../../server/test/fixtures/zipMake.mjs'

test.describe.configure({ mode: 'serial' })
const BEFORE = process.env.SSN_BEFORE === '1'
const SHOTS = path.join(REPO, 'openspec/specs/folder-skills/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const TENANT = 'skill-size'
const API_PORT = Number(process.env.RT_SSN_API_PORT || 8996)
const WEB_PORT = Number(process.env.RT_SSN_WEB_PORT || 5396)
const FAKE_PORT = Number(process.env.RT_SSN_FAKE_PORT || 59996)
const NOWHERE = 'http://127.0.0.1:9'
const busy = (p) => { try { execFileSync('lsof', ['-nP', `-iTCP:${p}`, '-sTCP:LISTEN'], { stdio: 'ignore' }); return true } catch { return false } }
const { PGPT_ROOT } = await import(path.join(REPO, 'server/lib/paths.js'))
const WORKSPACE = path.join(PGPT_ROOT, 'services/deepagents/workspace', TENANT)
const INSTALLED = path.join(PGPT_ROOT, 'services/deepagents/skills', TENANT)
const FOLDER = '가나정밀 발표 자료'
const SKILL = bigSkill()                       // 25 files · 14.0 MB
const MEMO = { 'SKILL.md': '---\nname: 회의록-정리\ndescription: 회의 메모를 가나정밀 회의록 양식으로 정리해요.\n---\n# 회의록 정리\n', '양식.md': '# 회의록 양식\n' }

// ---- the stand-in deepagents: an install is unpacked the way deepagents does (python zipfile), within its size limit ----
const agent = { uploads: [], maxMb: 100, root: null }
function deepagents(req, res, raw) {
  const json = (status, o) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
  const u = new URL(req.url, 'http://x')
  if (u.pathname === '/skills/upload') {
    return new Response(raw, { headers: { 'content-type': req.headers['content-type'] } }).formData().then(async (form) => {
      const file = form.get('file')
      const zip = Buffer.from(await file.arrayBuffer())
      agent.uploads.push({ name: file.name, bytes: zip.length })
      if (zip.length > agent.maxMb * 1024 * 1024) return json(413, { error: `File size ${zip.length} exceeds limit ${agent.maxMb * 1024 * 1024}` })
      const at = fs.mkdtempSync(path.join(agent.root, 'up-'))
      fs.writeFileSync(path.join(at, 'in.zip'), zip)
      execFileSync('python3', ['-I', '-c', 'import sys,zipfile; zipfile.ZipFile(sys.argv[1]).extractall(sys.argv[2])', path.join(at, 'in.zip'), path.join(at, 'out')])
      agent.uploads.at(-1).dir = path.join(at, 'out', file.name.replace(/\.zip$/, ''))
      return json(201, { registered: true })
    }).catch((e) => json(500, { error: e.message }))
  }
  if (u.pathname === '/skills' && req.method === 'GET') {
    const local = path.join(INSTALLED, 'local')
    return json(200, (fs.existsSync(local) ? fs.readdirSync(local) : []).filter((n) => !n.startsWith('.')).map((n) => ({ name: n, description: '', path: `/skills/${TENANT}/local/${n}` })))
  }
  return json(200, req.url.startsWith('/chat/stop') ? { stopped: false } : [])
}

let servers = []
let S, A, workDir
const enc = encodeURIComponent
async function call(who, method, p, body) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method, headers: { Authorization: `Bearer ${who.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text()
  let j = t
  try { j = JSON.parse(t) } catch { /* text */ }
  return { status: r.status, body: j }
}
// a folder's files in one upload request (the page's own form — src/folderDrop.js batchBody)
async function putFiles(who, slug, tree) {
  const items = Object.entries(tree).map(([p, b]) => ({ path: p, size: b.length, file: new Blob([b]) }))
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/${slug}/files/batch`, { method: 'POST', headers: { Authorization: `Bearer ${who.token}`, 'Content-Type': 'application/x-pgl-batch' },
    body: batchBody(items, { label: FOLDER, part: 1, parts: 1, session: `ssn${Date.now().toString(36)}` }) })
  if (!r.ok) throw new Error(`upload: ${r.status} ${await r.text()}`)
  return r.json()
}
const offerOf = async (slug) => ((await S.q(`select settings->'skill_offer' as o from pro_folders where tenant_id=$1 and slug=$2`, [TENANT, slug]))[0]?.o) || {}
const skillRow = async (name) => (await S.q(`select f.slug, f.repo_path, f.settings, v.visibility from pro_folders f left join pro_skill_visibility v on v.tenant_id=f.tenant_id and v.skill_name=f.settings->>'skill_name'
                                               where f.tenant_id=$1 and f.kind='skill' and f.settings->>'skill_name'=$2`, [TENANT, name]))[0] || null
async function deckFolder() {
  const r = await call(A, 'POST', '/folders', { name: FOLDER, description: '가나정밀 발표 자료와 회사 슬라이드 템플릿 스킬' })
  if (r.status !== 200 || !r.body?.slug) throw new Error(`folder: ${r.status} ${JSON.stringify(r.body).slice(0, 300)}`)
  const made = r.body
  // (the skill in a sub-folder of the knowledge: a SKILL.md at its top is no longer asked about — the item's type is changed instead,
  // openspec/changes/knowledge-types 결정 7 — so the band this file is about reads a skill one folder down, as before for any other)
  await putFiles(A, made.slug, Object.fromEntries(Object.entries(SKILL).map(([p, b]) => [`${SKILL_NAME}/${p}`, b])))
  // the folder's index notices the new SKILL.md a moment after the upload (lib/folders/indexer.js → skillOffer.noticeAdded)
  await expect.poll(async () => (await offerOf(made.slug)).pending || [], { timeout: 30_000 }).toContain(SKILL_NAME)
  return made.slug
}

test.beforeAll(async () => {
  test.setTimeout(240_000)
  for (const p of [API_PORT, WEB_PORT, FAKE_PORT]) if (busy(p)) throw new Error(`port ${p} is in use — this file runs its own stack there`)
  fs.mkdirSync(SHOTS, { recursive: true })
  workDir = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-ssn-pick-'))
  agent.root = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-ssn-agent-'))
  await new Promise((ok, no) => {
    const srv = http.createServer((req, res) => {
      const chunks = []
      req.on('data', (c) => chunks.push(c))
      req.on('end', () => {
        const raw = Buffer.concat(chunks)
        if (/\/chat\/completions$/.test(req.url)) { res.writeHead(500, { 'content-type': 'application/json' }); return res.end('{"error":"no model here"}') }
        deepagents(req, res, raw)
      })
    })
    srv.once('error', no).listen(FAKE_PORT, '127.0.0.1', () => { servers.push(srv); ok() })
  })
  S = await startStack({ tenant: TENANT, apiFrom: API_PORT, webFrom: WEB_PORT, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${FAKE_PORT}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${FAKE_PORT}`, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: '', PRO_EMBED_URL: '' } })
  if (S.apiPort !== API_PORT || S.webPort !== WEB_PORT) throw new Error(`the stack is not on ${API_PORT} · ${WEB_PORT}`)
  A = await S.person('pro-rt-ssn-a@uengine.org', '윤가람')
  await S.join(A)
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  for (const d of [workDir, agent.root]) if (d) fs.rmSync(d, { recursive: true, force: true })
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_skill_visibility where tenant_id=$1', [TENANT]).catch(() => {})
  for (const t of ['resource_pull_requests', 'skill_contributions']) await S.q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
  if (A) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [A.id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [A.id]).catch(() => {})
  }
  fs.rmSync(WORKSPACE, { recursive: true, force: true })
  fs.rmSync(INSTALLED, { recursive: true, force: true })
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
const shot = async (p, name, opts = {}) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), ...opts }) }
const noSideways = async (p) => expect(await p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth)).toBeLessThanOrEqual(1)
const skillZip = (name, tree) => makeZip(Object.entries(tree).map(([p, b]) => ({ name: `${name}/${p}`, data: b, method: p.endsWith('.md') || p.endsWith('.html') ? 8 : 0 })))
let deckSlug = null

test('F-SSN-00 고치기 전 — 14 MB 스킬이 「300개 · 8 MB 까지」에 막힌다', async ({ browser }) => {
  test.skip(!BEFORE, '고치기 전 코드(origin/main)에서만 — SSN_BEFORE=1')
  deckSlug = await deckFolder()
  const p = await open(browser, A, DESK)
  await p.goto(`/folders/${deckSlug}`)
  const band = p.locator('[data-test="folder-skill-offer"]')
  const item = band.locator(`[data-test="skill-offer-item"][data-name="${SKILL_NAME}"]`)
  await expect(item).toBeVisible({ timeout: 20_000 })
  await expect(item.locator('[data-test="skill-offer-problem"]')).toHaveText('스킬로 등록하기에는 파일이 너무 많거나 커요(300개 · 8 MB 까지)')
  await expect(item.locator('[data-test="skill-offer-check"]')).toBeDisabled()
  await expect(item).toContainText('14.0 MB')
  await item.scrollIntoViewIfNeeded()
  await shot(p, 'ssn-00-before-band-1280')
  // the server refuses it as well (the old code: 400 too_big — the band's problem)
  const r = await call(A, 'POST', `/folders/${deckSlug}/skill-offer/register`, { dir: SKILL_NAME })
  expect([r.status, r.body.code]).toEqual([400, 'too_big'])
  const ph = await open(browser, A, PHONE)
  await ph.goto(`/folders/${deckSlug}`)
  await expect(ph.locator(`[data-test="skill-offer-item"][data-name="${SKILL_NAME}"] [data-test="skill-offer-problem"]`)).toBeVisible({ timeout: 20_000 })
  await ph.locator('[data-test="folder-skill-offer"]').scrollIntoViewIfNeeded()
  await shot(ph, 'ssn-00-before-band-390')
  await p.context().close()
  await ph.context().close()
})

test('F-SSN-01 PC 1280 — 폴더 띠에서 14 MB 스킬을 등록하고 회사에 공유한다', async ({ browser }) => {
  test.skip(BEFORE)
  deckSlug = await deckFolder()
  const p = await open(browser, A, DESK)
  await p.goto(`/folders/${deckSlug}`)
  const band = p.locator('[data-test="folder-skill-offer"]')
  const item = band.locator(`[data-test="skill-offer-item"][data-name="${SKILL_NAME}"]`)
  await expect(item).toBeVisible({ timeout: 20_000 })
  // (the folder's own .gitattributes counts in the band; a skill leaves git's control files out — 25 go)
  await expect(item).toContainText('14.0 MB')
  await expect(item.locator('[data-test="skill-offer-problem"]')).toHaveCount(0)
  await expect(item.locator('[data-test="skill-offer-check"]')).toBeChecked()
  await band.locator('[data-test="skill-offer-share"] input').check()
  await expect(band.locator('[data-test="skill-offer-register"]')).toBeDisabled()
  await band.locator('[data-test="skill-offer-company-ok"] input').check()
  await item.scrollIntoViewIfNeeded()
  await shot(p, 'ssn-01-band-14mb-1280')
  await band.locator('[data-test="skill-offer-register"]').click()
  await expect(item.locator('[data-test="skill-offer-done"]')).toHaveText('등록 · 회사에 공유함', { timeout: 60_000 })
  await shot(p, 'ssn-01-band-registered-1280')
  const row = await skillRow(SKILL_NAME)
  expect(row.visibility).toBe('tenant')
  const tree = (await call(A, 'GET', `/folders/${row.slug}/tree`)).body.map((x) => x.path).filter((x) => x !== '.gitattributes')
  expect(tree.length).toBe(25)
  // the stand-in agent server unpacked what Lite sent: every file, the same bytes as the skill folder's main
  const up = agent.uploads.at(-1)
  expect(up.name).toBe(`${SKILL_NAME}.zip`)
  expect(fingerprintsOf(up.dir)).toEqual(fingerprints(SKILL))
  // the skill list: a company skill
  await p.goto('/folders?tab=skills')
  await expect(p.locator('.row.sk').filter({ hasText: SKILL_NAME })).toContainText('전사 공유', { timeout: 20_000 })
  await shot(p, 'ssn-01-skill-list-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-SSN-02 휴대폰 390 — 「＋ 스킬 추가 › ZIP 고르기」로 14 MB 스킬 · 밤 화면', async ({ browser }) => {
  test.skip(BEFORE)
  const name = '가나정밀-발표-템플릿-2'
  const zipPath = path.join(workDir, `${name}.zip`)
  fs.writeFileSync(zipPath, skillZip(name, bigSkill({ name })))
  // (dark first — looked at only; then light, where it is registered)
  for (const theme of ['dark', 'light']) {
    const p = await open(browser, A, PHONE, { theme })
    await p.goto('/settings/skills')
    await expect(p.locator('[data-test="skill-add"]')).toBeVisible({ timeout: 20_000 })
    await p.locator('[data-test="skill-add"]').click()
    await expect(p.locator('[data-test="skill-add-folder"]')).toHaveCount(0)
    await p.locator('[data-test="skill-add-zip-input"]').setInputFiles(zipPath)
    const sheet = p.locator('[data-test="drop-sheet"]')
    const sk = sheet.locator(`[data-test="drop-skill"][data-name="${name}"]`)
    await expect(sk).toBeVisible({ timeout: 30_000 })
    await expect(sheet.locator('[data-test="drop-total"]')).toContainText('파일 25개')
    await expect(sheet.locator('[data-test="drop-total"]')).toContainText('14 MB')
    await expect(sk.locator('[data-test="drop-skill-problem"]')).toHaveCount(0)
    await expect(sk.locator('[data-test="drop-skill-check"]')).toBeChecked()
    await expect(p.locator('[data-test="skill-add-menu"]')).toHaveCount(0)
    await noSideways(p)
    await shot(p, `ssn-02-zip-sheet-390-${theme}`)
    if (theme === 'dark') { await p.context().close(); continue }
    await sheet.locator('[data-test="drop-go"]').click()
    await expect(sheet).toHaveCount(0, { timeout: 60_000 })
    await expect(p.locator(`[data-test="skill-item"][data-skill="${name}"] [data-test="skill-item-private"]`)).toHaveText('내 스킬 · 비공개')
    await shot(p, 'ssn-02-registered-390')
    expect(p.errors).toEqual([])
    await p.context().close()
  }
  const row = await skillRow(name)
  expect(row.visibility).toBe('private')
  // my runs' copy holds every file, byte for byte
  expect(fingerprintsOf(path.join(WORKSPACE, '.pro-skills', A.id.slice(0, 8), name))).toEqual(fingerprints(bigSkill({ name })))
  const dark = await open(browser, A, PHONE, { theme: 'dark' })
  await dark.goto('/settings/skills')
  await expect(dark.locator(`[data-test="skill-item"][data-skill="${name}"]`)).toBeVisible({ timeout: 20_000 })
  await noSideways(dark)
  await shot(dark, 'ssn-02-registered-390-dark')
  await dark.context().close()
})

test('F-SSN-03 폴더 탭 — 폴더 목록 · 「올리기 ▾」의 「스킬 추가」', async ({ browser }) => {
  test.skip(BEFORE)
  const zipPath = path.join(workDir, '회의록-정리.zip')
  fs.writeFileSync(zipPath, makeZip(Object.entries(MEMO).map(([p, t]) => ({ name: `회의록-정리/${p}`, data: t }))))
  const p = await open(browser, A, DESK)
  // the folder list: beside 「새 폴더」
  await p.goto('/folders')
  const add = p.locator('[data-test="folder-list"] [data-test="skill-add"]')
  await expect(add).toBeVisible({ timeout: 20_000 })
  await add.click()
  const menu = p.locator('[data-test="skill-add-menu"]')
  for (const w of ['skill-add-folder', 'skill-add-zip', 'skill-add-chat']) await expect(menu.locator(`[data-test="${w}"]`)).toBeVisible()
  await shot(p, 'ssn-03-folder-list-menu-1280')
  await p.keyboard.press('Escape')
  await p.mouse.click(5, 300)
  // the folder screen: 「올리기 ▾」 › 「스킬 추가」 › the same three
  await p.goto(`/folders/${deckSlug}`)
  await p.locator('[data-test="folder-add-menu"]').click()
  for (const w of ['folder-upload-files', 'folder-upload-dir', 'folder-add-ref', 'folder-add-skill']) await expect(p.locator(`[data-test="${w}"]`)).toBeVisible()
  await shot(p, 'ssn-03-upload-menu-1280')
  await p.locator('[data-test="folder-add-skill"]').click()
  for (const w of ['folder-add-skill-folder', 'folder-add-skill-zip', 'folder-add-skill-chat']) await expect(p.locator(`[data-test="${w}"]`)).toBeVisible()
  await shot(p, 'ssn-03-upload-menu-skill-1280')
  const before = (await call(A, 'GET', `/folders/${deckSlug}/tree`)).body.length
  await p.locator('[data-test="folder-add-skill-zip"]').click()
  await p.locator('[data-test="skill-add-zip-input"]').setInputFiles(zipPath)
  const sheet = p.locator('[data-test="drop-sheet"]')
  await expect(sheet.locator('[data-test="drop-skill"][data-name="회의록-정리"] [data-test="drop-skill-check"]')).toBeChecked({ timeout: 20_000 })
  await sheet.locator('[data-test="drop-go"]').click()
  await p.waitForURL(/\/folders\/skill-[^/?#]+$/, { timeout: 30_000 })
  await expect(p.getByText('스킬로 등록했어요 — 회의록-정리')).toBeVisible({ timeout: 20_000 })
  await shot(p, 'ssn-03-registered-skill-folder-1280')
  expect((await call(A, 'GET', `/folders/${deckSlug}/tree`)).body.length).toBe(before)
  expect(p.errors).toEqual([])
  await p.context().close()
  // a phone, light and dark: both places, no 「폴더 고르기」, nothing sideways
  for (const theme of ['light', 'dark']) {
    const ph = await open(browser, A, PHONE, { theme })
    await ph.goto('/folders')
    const b = ph.locator('[data-test="folder-list"] [data-test="skill-add"]')
    await expect(b).toBeVisible({ timeout: 20_000 })
    await noSideways(ph)
    await b.click()
    await expect(ph.locator('[data-test="skill-add-folder"]')).toHaveCount(0)
    await expect(ph.locator('[data-test="skill-add-zip"]')).toBeVisible()
    await shot(ph, `ssn-03-folder-list-390-${theme}`)
    await ph.goto(`/folders/${deckSlug}`)
    await ph.locator('[data-test="folder-add-menu"]').click()
    await ph.locator('[data-test="folder-add-skill"]').click()
    await expect(ph.locator('[data-test="folder-add-skill-folder"]')).toHaveCount(0)
    await expect(ph.locator('[data-test="folder-add-skill-zip"]')).toBeVisible()
    await noSideways(ph)
    await shot(ph, `ssn-03-upload-menu-390-${theme}`)
    expect(ph.errors).toEqual([])
    await ph.context().close()
  }
})

test('F-SSN-04 앞단이 연결을 끊으면 한도를 넘었는지 확인하라고 알린다', async ({ browser }) => {
  test.skip(BEFORE)
  const name = '가나정밀-발표-템플릿-3'
  const dir = writeTree(path.join(workDir, name), bigSkill({ name }))
  const p = await open(browser, A, DESK)
  await p.route('**/api/folders/skills/import', (r) => r.abort('connectionreset'))
  await p.goto('/settings/skills')
  await p.locator('[data-test="skill-add"]').click()
  await p.locator('[data-test="skill-add-dir-input"]').setInputFiles(dir)
  const sheet = p.locator('[data-test="drop-sheet"]')
  await expect(sheet.locator(`[data-test="drop-skill"][data-name="${name}"] [data-test="drop-skill-check"]`)).toBeChecked({ timeout: 30_000 })
  await sheet.locator('[data-test="drop-go"]').click()
  await expect(sheet).toContainText('서버가 이 요청을 받지 않고 연결을 끊었어요 — 한 번에 올릴 수 있는 한도(파일 20,000개 · 200 MB)를 넘었는지 확인해 주세요', { timeout: 30_000 })
  await shot(p, 'ssn-04-cut-1280')
  expect(await skillRow(name)).toBeNull()
  await p.context().close()
})
