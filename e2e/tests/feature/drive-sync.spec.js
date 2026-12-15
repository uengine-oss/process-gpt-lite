// 프로젝트 산출물 구글 드라이브 동기화 · 아카이브 (스펙 openspec/changes/artifacts-drive-sync specs/project-drive-sync · chat-artifacts · project-room,
// 서버 lib/driveSync.js · driveSyncWorker.js, 화면 DriveSyncBand.vue). 진짜 구글에는 아무것도 보내지 않는다 — 가짜 구글(server/test/fixtures/
// fake-google.mjs 의 드라이브 대역)이 사용자 정보 · 드라이브를 맡고, 사람의 Google 연결은 시험이 보관함에 직접 넣는다(동의 화면 없음).
//   F-ADS-01 PC 1280 · 밝은: 주인이 「구글 드라이브와 동기화」 → 시트 → 「동기화 켜기」 → 띠 「드라이브 · 방금 맞춤」, 드라이브에 같은 경로의 파일
//   F-ADS-02 휴대폰 390 · 밤: 함께하는 사람 — 새 파일이 생기면 띠 「드라이브보다 앞선 파일 1개 · 지금 동기화」 → 누르면 맞춰짐(입력창 위 「드라이브에
//            파일 1개를 올렸어요」, 주인의 드라이브 링크는 없음 — change drive-sync-done-feedback), 옆으로 밀리지 않음
//   F-ADS-05 시트 — PC 밝은 · 휴대폰 밤 · 영어(「Sync with Google Drive」 · 「Sync now」 · 「Archive now」), 함께하는 사람에게 계정 주소 없음
//   F-ADS-03 PC: 「지금 아카이브」 → 확인 창(드라이브 폴더 · 지울 날 · 남는 것 · 이력 없음) → 「아카이브」 → 띠 「아카이브됨 · 드라이브 사본으로 열어요」
//   F-ADS-04 · F-ADS-06 휴대폰 390 · 밤: 아카이브한 프로젝트의 카드를 누르면 드라이브 사본(비공개 주소)이 열림
//   F-ADS-07 PC: 서버 사본을 지운 뒤 방에 말을 보내면 「드라이브에서 산출물을 되받는 중이에요」 → 새 전용 폴더 → 턴이 그 폴더에서 일함
// 자기 스택(lib/localStack.js: 회사 drive-sync-ui 의 BFF + Vite, 8780 · 5180 부터 빈 포트, 일꾼은 PRO_DRIVE_SYNC_TICK_SEC=2). 가짜 판정 · 모델 ·
// deepagents · 구글을 빈 포트에 띄운다. 지어낸 사람: 한서윤(주인) · 문태오(함께하는 사람).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run drive-sync -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/drive-sync.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { startStack, REPO, waitFor } from '../../lib/localStack.js'
import { startFakeGoogle } from '../../../server/test/fixtures/fake-google.mjs'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/project-drive-sync/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'drive-sync-ui'
const PORTS = [Number(process.env.RT_API_FROM) || 8780, Number(process.env.RT_WEB_FROM) || 5170]
// a 1×1 picture (the card opened in the app's own viewer)
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64')

const agentCalls = []
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '').trim()
  if (b.logprobs) {
    const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
    const pick = [...all.matchAll(/^([A-Z])\) /gm)].map((m) => m[1]).at(-1) || 'A'
    return { body: { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }] }] } }] } }
  }
  // (the project's title: the page's own words stay — 「가람 제안」)
  if (sys.includes('프로젝트 제목') || sys.includes('project title')) return { content: '' }
  if (sys.includes('what you understood and how the work will go')) return { content: JSON.stringify({ understood: '말씀을 이 프로젝트에 맞게 처리할게요.', steps: ['읽기', '처리'], tier: 'light', certainty: 'sure', memory: false, dates: false }) }
  if (b.tools) return { content: 'DELEGATE' }
  return { content: b.response_format ? JSON.stringify({ add: [], change: [], remove: [], work: false, none: true }) : 'OK' }
}
let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let S, FG, SEO, TAEO, PRJ, FOLDER

async function connectGoogle(who) {
  // the person's Google connection, as the consent would have left it in their vault (a token this fake Google knows)
  process.env.PRO_TENANT_ID = TENANT
  const { putItem } = await import('../../../server/lib/vault.js')
  const { config } = await import('../../../server/config.js')
  const { GOOGLE_SCOPES, DRIVE_FILE_SCOPE, driveUploadSite } = await import('../../../server/lib/mail.js')
  await putItem(who.id, 'oauth', config.google.vaultSite, { username: who.email, access_token: FG.tokenFor(who.email), refresh_token: 'rt-fake',
    expires_at: Date.now() + 365 * 86400000, scope: GOOGLE_SCOPES.join(' '), tenant: TENANT, client_id: 'fake-client' }, { actor: 'test' })
  // and 「Drive 에 올리기 허용」 — a connection of its own next to the main one (change drive-sync-consent-scope: Google refuses drive.file with
  // the main connection's youtube.readonly in one consent)
  await putItem(who.id, 'oauth', driveUploadSite(), { username: who.email, access_token: FG.tokenFor(who.email), refresh_token: 'rt-fake-upload',
    expires_at: Date.now() + 365 * 86400000, scope: ['openid', 'email', DRIVE_FILE_SCOPE].join(' '), tenant: TENANT, client_id: 'fake-client' }, { actor: 'test' })
}
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=한서윤', '-c', 'user.email=seo@example.test', ...a], { cwd, stdio: 'pipe' })
function commit(files) {
  for (const [p, b] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(FOLDER.repo_path, p)), { recursive: true }); fs.writeFileSync(path.join(FOLDER.repo_path, p), b) }
  git(FOLDER.repo_path, 'add', '-A'); git(FOLDER.repo_path, 'commit', '-qm', 'files')
}
const driveTree = async () => FG.drive.tree((await S.q('select drive_folder_id from pro_drive_syncs where thread_id=$1', [PRJ]))[0].drive_folder_id)

test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  FG = await startFakeGoogle({ clients: {} })
  servers.push({ close: (ok) => FG.close().then(ok) })
  const judgePort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (!req.url.startsWith('/judge')) { res.writeHead(404); return res.end() }
    const keys = (b.options || []).map((o) => o.key)
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ probabilities: { [keys.at(-1) || 'other']: 1 }, model: 'fake' }))
  }))
  const llmPort = await listen(http.createServer(async (req, res) => {
    const r = answerLlm(await bodyOf(req))
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(r.body || { choices: [{ message: { role: 'assistant', content: r.content }, finish_reason: 'stop' }] }))
  }))
  const agentPort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    agentCalls.push(b)
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    if (b.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: b.conversation_id })}\n\n`)
    await sleep(200)
    res.write(`data: ${JSON.stringify({ type: 'done', content: '견적을 다시 정리했어요.' })}\n\n`)
    res.end()
  }))
  S = await startStack({ tenant: TENANT, apiFrom: PORTS[0], webFrom: PORTS[1], env: {
    ...FG.env, PRO_DRIVE_SYNC_TICK_SEC: '2', PRO_DRIVE_SYNC_EVERY_MIN: '60',
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE,
    PRO_JUDGE_URL: `http://127.0.0.1:${judgePort}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_TZ: 'Asia/Seoul',
  } })
  SEO = await S.person(`pro-rt-ads-${TENANT}-owner@uengine.org`, '한서윤')
  TAEO = await S.person(`pro-rt-ads-${TENANT}-member@uengine.org`, '문태오')
  for (const p of [SEO, TAEO]) { await S.join(p); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }) }
  // (the same made-up people may be left from a run on another work tree — their vault keys wrapped with that tree's keyring: start clean)
  for (const p of [SEO, TAEO]) for (const t of ['pro_vault_items', 'pro_vault_keys']) await S.q(`delete from ${t} where user_id=$1`, [p.id])
  FG.hd[SEO.email] = 'uengine.org'
  await connectGoogle(SEO)
  // the project, made as the page makes one (its own folder with it), a member in it, files in its folder and a card of one of them
  const t = await S.api(SEO.token, '/threads', { method: 'POST', body: { text: '가람 제안' } })
  PRJ = t.id
  await S.q(`update pro_threads set title='가람 제안' where id=$1`, [PRJ])
  await S.q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [PRJ, TAEO.id, SEO.id, TENANT])
  ;[FOLDER] = await S.q(`select f.* from pro_folders f join pro_thread_folders l on l.folder_id=f.id where l.thread_id=$1`, [PRJ])
  commit({ '제안서/목차.md': '# 목차\n1. 배경\n', '견적.csv': '항목,금액\n설계,100\n', '그림/표지.png': PNG })
  await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','file',$2)`, [PRJ, { name: '표지.png', type: 'image/png', projectFile: { folder: FOLDER.id, slug: FOLDER.slug, path: '그림/표지.png', line: 'main' } }])
  const w = await open(browser, SEO, DESK)
  await w.goto('/chat', { timeout: 300_000 })
  await w.locator('[data-test="chat-composer"]').first().waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  await S.q('delete from pro_project_members where tenant_id=$1', [TENANT]).catch(() => {})
  for (const p of [SEO, TAEO].filter(Boolean)) {
    await S.q('delete from pro_vault_items where user_id=$1', [p.id]).catch(() => {})
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [p.id]).catch(() => {})
    for (const t of ['pro_threads', 'pro_actions', 'pro_profile']) await S.q(`delete from ${t} where user_id=$1`, [p.id]).catch(() => {})
    await S.q(`delete from context_threads where tenant_id=$1 and (user_id=$2 or user_id like $3)`, [TENANT, p.id, `${p.id}/%`]).catch(() => {})
  }
  const keys = (await S.q(`select name from storage.objects where bucket_id='lite-private' and starts_with(name, $1)`, [`drive/${TENANT}/`]).catch(() => [])).map((r) => r.name)
  for (const k of keys) await S.q(`delete from storage.objects where bucket_id='lite-private' and name=$1`, [k]).catch(() => {})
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
    // (the files newest first — the card's tile at the top of the box)
    localStorage.setItem('pgl-artifact-view', 'recent')
  }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
// the band, in the right list (a wide page) or in the pile's box (a phone)
async function band(p) {
  await p.locator('[data-test="pile"], [data-testid="artifact-list"]').first().waitFor({ timeout: 90000 })
  if (await p.locator('[data-testid="artifact-list"]').count()) {
    const b = p.locator('[data-testid="artifact-list"] [data-test="drive-sync-band"]')
    await b.waitFor({ timeout: 30000 })
    return b
  }
  const pile = p.locator('[data-test="pile"]')
  if ((await pile.getAttribute('aria-expanded')) !== 'true') await pile.click({ force: true })
  const b = p.locator('[data-test="pile-box"] [data-test="drive-sync-band"]')
  await b.waitFor({ timeout: 30000 })
  return b
}
const sheet = (p) => p.locator('[data-test="drive-sync-sheet"]')

test('F-ADS-01 주인이 동기화를 켠다 (PC 1280 · 밝은)', async ({ browser }) => {
  const p = await open(browser, SEO, DESK)
  await p.goto(`/projects/${PRJ}`)
  const b = await band(p)
  await expect(b.locator('[data-test="drive-sync-text"]')).toHaveText('구글 드라이브와 동기화')
  await b.locator('[data-test="drive-sync-open"]').click()
  await expect(sheet(p).locator('[data-test="drive-sync-allow-archive"] input')).toBeChecked()
  await shot(p, 'f-ads-01-before')
  await sheet(p).locator('[data-test="drive-sync-turn-on"]').click()
  await expect(sheet(p).locator('[data-test="drive-sync-account"]')).toHaveText(SEO.email, { timeout: 30000 })
  await expect(sheet(p).locator('[data-test="drive-sync-link"]')).toHaveAttribute('href', /drive\.google\.com\/drive\/folders\//)
  await waitFor(async () => Object.keys(await driveTree()).length === 3, 60000, 'first sync')
  expect(Object.keys(await driveTree()).sort()).toEqual(['그림/표지.png', '견적.csv', '제안서/목차.md'].sort())
  await p.locator('[data-test="drive-sync-close"]').click()
  await expect(b.locator('[data-test="drive-sync-text"]')).toHaveText(/드라이브 · (방금|\d+분 전) 맞춤/, { timeout: 70000 })
  await shot(p, 'f-ads-01-on')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-ADS-02 뒤처진 것을 보고 「지금 동기화」 (휴대폰 390 · 밤, 함께하는 사람)', async ({ browser }) => {
  commit({ '회의록.md': '# 12월 10일 회의\n' })
  const p = await open(browser, TAEO, PHONE, { theme: 'dark' })
  await p.goto(`/projects/${PRJ}`)
  const b = await band(p)
  await expect(b.locator('[data-test="drive-sync-text"]')).toHaveText('드라이브보다 앞선 파일 1개', { timeout: 30000 })
  await expect(b.locator('[data-test="drive-sync-now"]')).toBeVisible()
  await noSideScroll(p)
  await shot(p, 'f-ads-02-ahead-390-dark')
  await b.locator('[data-test="drive-sync-now"]').click()
  await waitFor(async () => !!(await driveTree())['회의록.md'], 60000, '회의록.md on Drive')
  await expect(b.locator('[data-test="drive-sync-text"]')).toHaveText(/드라이브 · (방금|\d+분 전) 맞춤/, { timeout: 30000 })
  // the pass a press started, told when it ends (change drive-sync-done-feedback) — a member gets no link to the owner's Drive folder
  await expect(b).toHaveAttribute('data-kind', 'ok')
  await expect(p.locator('[data-testid="chat-notice"]')).toContainText('드라이브에 파일 1개를 올렸어요', { timeout: 30000 })
  await expect(p.locator('[data-testid="drive-sync-notice-link"]')).toHaveCount(0)
  await shot(p, 'f-ads-02-synced-390-dark')
  await p.context().close()
})

test('F-ADS-05 시트 — 함께하는 사람에게 계정 주소 없음 · 영어 화면', async ({ browser }) => {
  const m = await open(browser, TAEO, PHONE, { theme: 'dark' })
  await m.goto(`/projects/${PRJ}`)
  await (await band(m)).locator('[data-test="drive-sync-open"]').click()
  await expect(sheet(m).locator('[data-test="drive-sync-account"]')).toHaveText('한서윤의 구글 드라이브')
  await expect(sheet(m).locator('[data-test="drive-sync-link"]')).toHaveCount(0)
  await expect(sheet(m).locator('[data-test="drive-sync-archive"]')).toHaveCount(0)
  await noSideScroll(m)
  await shot(m, 'f-ads-05-member-390-dark')
  await m.context().close()
  await S.api(SEO.token, '/me/lang', { method: 'PUT', body: { lang: 'en' } })
  const e = await open(browser, SEO, DESK, { lang: 'en' })
  await e.goto(`/projects/${PRJ}`)
  await (await band(e)).locator('[data-test="drive-sync-open"]').click()
  await expect(sheet(e).getByText('Sync with Google Drive')).toBeVisible()
  await expect(sheet(e).locator('[data-test="drive-sync-now-sheet"]')).toHaveText('Sync now')
  await expect(sheet(e).locator('[data-test="drive-sync-archive"]')).toHaveText('Archive now')
  await shot(e, 'f-ads-05-owner-1280-en')
  await e.context().close()
  await S.api(SEO.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
})

test('F-ADS-03 직접 아카이브 — 확인 창 뒤 (PC 1280)', async ({ browser }) => {
  const p = await open(browser, SEO, DESK)
  await p.goto(`/projects/${PRJ}`)
  await (await band(p)).locator('[data-test="drive-sync-open"]').click()
  await sheet(p).locator('[data-test="drive-sync-archive"]').click()
  const c = sheet(p).locator('[data-test="drive-sync-archive-confirm"]')
  await expect(c).toContainText('Process GPT Lite · 가람 제안')
  await expect(c).toContainText('이력(커밋)은 드라이브에 남지 않아요')
  await expect(c).toContainText('방 · 대화 · 계획 · 마일스톤 · 사람은 그대로예요')
  await shot(p, 'f-ads-03-confirm')
  await c.locator('[data-test="drive-sync-archive-go"]').click()
  await waitFor(async () => (await S.q('select state from pro_drive_syncs where thread_id=$1', [PRJ]))[0].state === 'archived', 60000, 'archived')
  await p.locator('[data-test="drive-sync-close"]').click()
  const b = await band(p)
  await expect(b.locator('[data-test="drive-sync-text"]')).toHaveText('아카이브됨 · 드라이브 사본으로 열어요', { timeout: 70000 })
  await shot(p, 'f-ads-03-archived')
  await p.context().close()
})

test('F-ADS-04 · F-ADS-06 아카이브한 프로젝트의 카드는 드라이브 사본으로 열린다 (휴대폰 390 · 밤)', async ({ browser }) => {
  const p = await open(browser, TAEO, PHONE, { theme: 'dark' })
  await p.goto(`/projects/${PRJ}`)
  const b = await band(p)
  await expect(b.locator('[data-test="drive-sync-text"]')).toHaveText('아카이브됨 · 드라이브 사본으로 열어요')
  await shot(p, 'f-ads-04-archived-390-dark')
  const tile = p.locator('[data-test="pile-box"] [data-test="pile-item"][data-file="표지.png"]').first()
  await tile.locator('button').first().click()
  const img = p.locator('img[src*="/object/sign/lite-private/drive/"]').first()
  await expect(img).toBeVisible({ timeout: 30000 })
  await shot(p, 'f-ads-04-opened-390-dark')
  await p.context().close()
})

test('F-ADS-07 서버 사본을 지운 뒤 말을 보내면 먼저 되살린다 (PC 1280)', async ({ browser }) => {
  await S.q(`update pro_drive_syncs set purge_at = now() - interval '1 minute' where thread_id=$1`, [PRJ])
  await waitFor(async () => !!(await S.q('select purged_at from pro_drive_syncs where thread_id=$1', [PRJ]))[0].purged_at, 60000, 'purged')
  expect(fs.existsSync(FOLDER.repo_path)).toBe(false)
  const p = await open(browser, TAEO, DESK)
  await p.goto(`/projects/${PRJ}`)
  const box = p.locator('[data-test="chat-composer"] textarea').last()
  await box.fill('견적을 다시 정리해 줘')
  await box.press('Enter')
  await expect(p.getByText('드라이브에서 산출물을 되받는 중이에요')).toBeVisible({ timeout: 60000 })
  await waitFor(async () => (await S.q('select state from pro_drive_syncs where thread_id=$1', [PRJ]))[0].state === 'on', 60000, 'restored')
  await waitFor(() => agentCalls.length > 0, 60000, 'the turn')
  const [f] = await S.q(`select f.* from pro_folders f join pro_thread_folders l on l.folder_id=f.id where l.thread_id=$1`, [PRJ])
  expect(f.id).not.toBe(FOLDER.id)
  expect(execFileSync('git', ['show', 'main:견적.csv'], { cwd: f.repo_path }).toString()).toBe('항목,금액\n설계,100\n')
  await shot(p, 'f-ads-07-restored')
  await p.context().close()
})
