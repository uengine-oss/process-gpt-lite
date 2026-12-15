// 드라이브 동기화 허용이 Google 승인 오류로 막히던 것 (change drive-sync-consent-scope, 2026-12-11 휴대폰 녹화 — 스펙 google-connect 「Google 이
// 함께 받지 않는 권한은 한 동의 화면에 묻지 않는다」 · project-drive-sync DS-I-25). 가짜 Google(server/test/fixtures/fake-google.mjs)은 실제
// Google 의 규칙을 그대로 가진다: drive.file 과 YouTube 범위를 한 요청에 묻거나, include_granted_scopes=true 로 그 계정이 앞서 허용한
// youtube.readonly 가 합쳐지면 「액세스 차단됨: 승인 오류 … cannot be requested together」 400. 진짜 Google 에는 아무것도 보내지 않는다.
//   F-DSC-01 휴대폰 390: YouTube 읽기를 허용한 옛 연결의 주인 — 「구글 드라이브와 동기화」 → 「동기화 켜기」 → 확인 창 → 동의 화면(승인 오류
//            없음, openid email drive.file 만) → 허용 → 같은 프로젝트로 돌아옴 → 시트가 다시 열리고 켜기를 이어서 함(change drive-sync-done-feedback
//            — 전에는 「동기화 켜기」를 다시 눌러야 했다) → 드라이브에 폴더 · 파일, 띠 「드라이브 · 방금 맞춤」
//   F-DSC-02 PC 1280: 고치기 전의 요청은 가짜 Google 도 실제처럼 막는다 · 새로 연결하는 사람의 동의 화면도 막히지 않고, 연결 뒤 설정에
//            「Drive 에 올리기 허용」
// 자기 스택(lib/localStack.js: 회사 drive-consent-ui 의 BFF + Vite, 8780 · 5170 부터 빈 포트, 일꾼 PRO_DRIVE_SYNC_TICK_SEC=2). 사람은 지어낸 것이다.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run drive-consent -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/drive-sync-consent.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { startStack, REPO, waitFor } from '../../lib/localStack.js'
import { startFakeGoogle, TITLES } from '../../../server/test/fixtures/fake-google.mjs'

test.describe.configure({ mode: 'serial' })
// (the change is archived: its evidence folder moved with it)
const SHOTS = path.join(REPO, 'openspec/changes/archive/2026-12-11-drive-sync-consent-scope/e2e')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'drive-consent-ui'
const CID = 'cid-drive-consent.apps.googleusercontent.com', SECRET = 'secret-drive-consent'
const PORTS = [Number(process.env.RT_API_FROM) || 8780, Number(process.env.RT_WEB_FROM) || 5170]
const FILE = 'https://www.googleapis.com/auth/drive.file'

const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '').trim()
  if (b.logprobs) {
    const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
    const pick = [...all.matchAll(/^([A-Z])\) /gm)].map((m) => m[1]).at(-1) || 'A'
    return { body: { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }] }] } }] } }
  }
  if (sys.includes('프로젝트 제목') || sys.includes('project title')) return { content: '' }
  if (b.tools) return { content: 'DELEGATE' }
  return { content: b.response_format ? JSON.stringify({ add: [], change: [], remove: [], work: false, none: true }) : 'OK' }
}
let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let S, FG, SEO, TAEO, PRJ, FOLDER, M

// Han Seoyun's Google connection as one made before 11-30 left it: the main scopes — YouTube reading among them — and no drive.file. Google
// (the fake) remembers she granted those to this client: include_granted_scopes would fold youtube.readonly into any later request.
async function oldConnection(who) {
  process.env.PRO_TENANT_ID = TENANT
  const { putItem } = await import('../../../server/lib/vault.js')
  const { config } = await import('../../../server/config.js')
  M = await import('../../../server/lib/mail.js')
  await putItem(who.id, 'oauth', config.google.vaultSite, { username: who.email, access_token: FG.tokenFor(who.email, M.GOOGLE_SCOPES), refresh_token: FG.refreshFor(who.email, M.GOOGLE_SCOPES),
    expires_at: Date.now() + 365 * 86400000, scope: M.GOOGLE_SCOPES.join(' '), tenant: TENANT, client_id: CID }, { actor: 'test' })
  FG.grant(who.email, CID, M.GOOGLE_SCOPES)
}
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=한서윤', '-c', 'user.email=seo@example.test', ...a], { cwd, stdio: 'pipe' })
function commit(files) {
  for (const [p, b] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(FOLDER.repo_path, p)), { recursive: true }); fs.writeFileSync(path.join(FOLDER.repo_path, p), b) }
  git(FOLDER.repo_path, 'add', '-A'); git(FOLDER.repo_path, 'commit', '-qm', 'files')
}
const driveTree = async () => {
  const [r] = await S.q('select drive_folder_id from pro_drive_syncs where thread_id=$1', [PRJ])
  return r?.drive_folder_id ? FG.drive.tree(r.drive_folder_id) : {}
}
const vaultOf = async (who, site) => {
  const { getSecret } = await import('../../../server/lib/vault.js')
  return getSecret(who.id, 'oauth', site)
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  FG = await startFakeGoogle({ clients: { [CID]: SECRET } })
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
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    await sleep(100)
    res.write(`data: ${JSON.stringify({ type: 'done', content: 'OK' })}\n\n`)
    res.end()
  }))
  S = await startStack({ tenant: TENANT, apiFrom: PORTS[0], webFrom: PORTS[1], env: {
    ...FG.env, GOOGLE_CLIENT_ID: CID, GOOGLE_CLIENT_SECRET: SECRET, PRO_DRIVE_SYNC_TICK_SEC: '2', PRO_DRIVE_SYNC_EVERY_MIN: '60',
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE,
    PRO_JUDGE_URL: `http://127.0.0.1:${judgePort}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_TZ: 'Asia/Seoul',
  } })
  SEO = await S.person(`pro-rt-dsc-${TENANT}-owner@uengine.org`, '한서윤')
  TAEO = await S.person(`pro-rt-dsc-${TENANT}-new@uengine.org`, '문태오')
  for (const p of [SEO, TAEO]) { await S.join(p); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }) }
  // (made-up people left from an earlier or another work tree's run start clean: no Google connection, keys of this tree's keyring)
  for (const p of [SEO, TAEO]) for (const t of ['pro_vault_items', 'pro_vault_keys', 'pro_mail_accounts']) await S.q(`delete from ${t} where user_id=$1`, [p.id])
  FG.hd[SEO.email] = 'uengine.org'
  await oldConnection(SEO)
  const t = await S.api(SEO.token, '/threads', { method: 'POST', body: { text: '가람 제안' } })
  PRJ = t.id
  await S.q(`update pro_threads set title='가람 제안' where id=$1`, [PRJ])
  ;[FOLDER] = await S.q(`select f.* from pro_folders f join pro_thread_folders l on l.folder_id=f.id where l.thread_id=$1`, [PRJ])
  commit({ '제안서/목차.md': '# 목차\n1. 배경\n', '견적.csv': '항목,금액\n설계,100\n' })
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
  for (const p of [SEO, TAEO].filter(Boolean)) {
    await S.q('delete from pro_vault_items where user_id=$1', [p.id]).catch(() => {})
    await S.q('delete from pro_mail_accounts where user_id=$1', [p.id]).catch(() => {})
    await S.q('delete from pro_vault_keys where user_id=$1', [p.id]).catch(() => {})
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [p.id]).catch(() => {})
    for (const t of ['pro_threads', 'pro_actions', 'pro_profile']) await S.q(`delete from ${t} where user_id=$1`, [p.id]).catch(() => {})
    await S.q(`delete from context_threads where tenant_id=$1 and (user_id=$2 or user_id like $3)`, [TENANT, p.id, `${p.id}/%`]).catch(() => {})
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
    if (!location.pathname.startsWith('/o/oauth2')) {
      localStorage.setItem('pgpt-pro-session', s)
      localStorage.setItem('pgpt-pro-theme', th)
      localStorage.setItem('pgl-lang', lg)
      localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    }
  }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))])).catch(() => {})
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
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
// the fake Google's page: its consent (an e-mail field and 「허용」) or its 400
const onGoogle = (p) => p.waitForURL((u) => u.href.startsWith(FG.url), { timeout: 30000 })

test('F-DSC-01 YouTube 읽기를 허용한 옛 연결의 주인이 휴대폰에서 동기화를 켠다 — 승인 오류 없이 동의 → 돌아와 켜기 (휴대폰 390)', async ({ browser }) => {
  const p = await open(browser, SEO, PHONE)
  await p.goto(`/projects/${PRJ}`)
  const b = await band(p)
  await expect(b.locator('[data-test="drive-sync-text"]')).toHaveText('구글 드라이브와 동기화')
  await b.locator('[data-test="drive-sync-open"]').click()
  await expect(sheet(p).locator('[data-test="drive-sync-turn-on"]')).toBeVisible()
  await shot(p, 'f-dsc-01-1-sheet-390')
  // 「동기화 켜기」: no upload permission yet → the confirm the recording showed, then Google
  let asked = ''
  p.once('dialog', (d) => { asked = d.message(); d.accept() })
  await sheet(p).locator('[data-test="drive-sync-turn-on"]').click()
  await onGoogle(p)
  expect(asked).toContain('Google 동의 화면으로 가서 Drive 에 파일 올리기를 허용할까요?')
  // Google's screen is its consent — not 「액세스 차단됨: 승인 오류」
  await expect(p).toHaveTitle(TITLES.consent)
  const req = FG.log.auth.at(-1)
  expect(req.blocked).toBeUndefined()
  expect(req.scope.split(' ')).toEqual(['openid', 'email', FILE])
  expect(req.include_granted_scopes).toBeUndefined()
  expect([req.access_type, req.prompt, req.login_hint]).toEqual(['offline', 'consent', SEO.email])
  await shot(p, 'f-dsc-01-2-consent-390')
  // allowed with the same account → back on the same project
  await p.locator('input[name="email"]').fill(SEO.email)
  await p.getByRole('button', { name: '허용' }).click()
  await p.waitForURL((u) => u.pathname === `/projects/${PRJ}`, { timeout: 60000 })
  await shot(p, 'f-dsc-01-3-back-390')
  const status = await S.api(SEO.token, '/auth/google/status')
  expect(status.upload).toBe(true)
  // the main connection untouched (mail · calendar · YouTube reading), the upload one beside it
  const main = await vaultOf(SEO, 'google')
  expect(main.scope.split(' ')).toContain('https://www.googleapis.com/auth/youtube.readonly')
  expect(main.scope.split(' ')).not.toContain(FILE)
  const up = await vaultOf(SEO, M.driveUploadSite())
  expect(up.scope.split(' ')).toContain(FILE)
  expect(up.username).toBe(SEO.email)
  // 「동기화 켜기」 goes on by itself (change drive-sync-done-feedback): the sheet open again, the Drive folder, the files, the band
  await expect(sheet(p).locator('[data-test="drive-sync-account"]')).toHaveText(SEO.email, { timeout: 30000 })
  const b2 = p.locator('[data-test="pile-box"] [data-test="drive-sync-band"]')
  await waitFor(async () => Object.keys(await driveTree()).length === 2, 60000, 'first sync')
  expect(Object.keys(await driveTree()).sort()).toEqual(['견적.csv', '제안서/목차.md'].sort())
  await shot(p, 'f-dsc-01-4-on-sheet-390')
  await p.locator('[data-test="drive-sync-close"]').click()
  await expect(b2.locator('[data-test="drive-sync-text"]')).toHaveText(/드라이브 · (방금|\d+분 전) 맞춤/, { timeout: 70000 })
  await shot(p, 'f-dsc-01-5-synced-390')
  // the Drive folder is the owner's own, made with the upload connection (a drive.file token)
  const [row] = await S.q('select drive_folder_name, google_email from pro_drive_syncs where thread_id=$1', [PRJ])
  expect([row.drive_folder_name, row.google_email]).toEqual(['Process GPT Lite · 가람 제안', SEO.email])
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-DSC-02 고치기 전 요청은 Google 처럼 막히고, 새로 연결하는 사람의 동의 화면은 열린다 (PC 1280)', async ({ browser }) => {
  // what 「Drive 에 올리기 허용」 asked until 12-11: the main scopes, drive.file again, include_granted_scopes=true
  const before = new URL(`${FG.url}/o/oauth2/v2/auth`)
  for (const [k, v] of Object.entries({ client_id: CID, redirect_uri: `${S.web}/api/auth/google/callback`, response_type: 'code', prompt: 'consent', access_type: 'offline',
    include_granted_scopes: 'true', login_hint: SEO.email, state: 'old', scope: [...M.GOOGLE_SCOPES, FILE, FILE].join(' ') })) before.searchParams.set(k, v)
  const g = await open(browser, SEO, DESK)
  await g.goto(before.href)
  await expect(g).toHaveTitle(TITLES.blocked)
  await expect(g.locator('body')).toContainText('cannot be requested together')
  await shot(g, 'f-dsc-02-1-old-request-blocked')
  await g.context().close()
  // a person connecting Google for the first time: the main scopes only — Google's consent, no drive.file
  const p = await open(browser, TAEO, DESK)
  await p.goto('/settings/accounts')
  const connect = p.locator('[data-testid="connect-google-login"]')
  await connect.waitFor({ timeout: 60000 })
  await connect.scrollIntoViewIfNeeded()
  await shot(p, 'f-dsc-02-2-settings-not-connected')
  p.on('dialog', (d) => d.accept())
  await connect.click()
  await onGoogle(p)
  await expect(p).toHaveTitle(TITLES.consent)
  const req = FG.log.auth.at(-1)
  expect(req.blocked).toBeUndefined()
  expect(req.scope.split(' ')).not.toContain(FILE)
  expect(req.scope.split(' ')).toContain('https://www.googleapis.com/auth/youtube.readonly')
  expect(req.include_granted_scopes).toBeUndefined()
  await shot(p, 'f-dsc-02-3-new-connection-consent')
  await p.locator('input[name="email"]').fill(TAEO.email)
  await p.getByRole('button', { name: '허용' }).click()
  await p.waitForURL((u) => u.pathname === '/settings/accounts', { timeout: 60000 })
  // connected; uploading is its own permission — offered right there
  await expect(p.locator('[data-testid="google-allow-drive-upload"]')).toBeVisible({ timeout: 30000 })
  await p.locator('[data-testid="google-allow-drive-upload"]').scrollIntoViewIfNeeded()
  await shot(p, 'f-dsc-02-4-connected-allow-drive')
  await p.locator('[data-testid="google-allow-drive-upload"]').click()
  await onGoogle(p)
  await expect(p).toHaveTitle(TITLES.consent)
  expect(FG.log.auth.at(-1).scope.split(' ')).toEqual(['openid', 'email', FILE])
  await p.locator('input[name="email"]').fill(TAEO.email)
  await p.getByRole('button', { name: '허용' }).click()
  await p.waitForURL((u) => u.pathname === '/settings/accounts', { timeout: 60000 })
  await expect(p.locator('[data-testid="google-allow-drive-upload"]')).toHaveCount(0, { timeout: 30000 })
  expect((await S.api(TAEO.token, '/auth/google/status')).upload).toBe(true)
  await p.locator('[data-testid="google-account"]').scrollIntoViewIfNeeded()
  await shot(p, 'f-dsc-02-5-drive-allowed')
  expect(p.errors).toEqual([])
  await p.context().close()
})
