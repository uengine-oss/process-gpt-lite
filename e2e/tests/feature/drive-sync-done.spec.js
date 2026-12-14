// 드라이브 동기화 — Google 동의를 다녀오면 누르던 것을 이어서 하고, 끝나면 결과를 분명히 보인다 (change drive-sync-done-feedback, 2026-12-14 PO
// 휴대폰 사진: 「Google을 연결했어요」만 뜨고 띠는 켜기 전 「구글 드라이브와 동기화」 그대로 — 「성공적으로 동기화가 되었다면 뭔가 표시가 되어야
// 하는데.. 안 되니 동기화 버튼을 계속 누르게 되는」 · 스펙 project-drive-sync). 가짜 Google(server/test/fixtures/fake-google.mjs — 동의 화면 · 드라이브
// 대역, 진짜 Google 에는 아무것도 보내지 않음), 화면 · 서버 · 개발 DB · 보관함 · 동기화 일꾼은 실제.
//   F-DSD-01 휴대폰 390: 올리기 권한이 없는 주인이 「동기화 켜기」 → 확인 창 → 동의 화면 → 허용 → 돌아오면 상자 · 시트가 저절로 열리고 켜기를
//            이어서 함(켜기 요청은 두 번 — 거절된 것 · 이어서 한 것, 드라이브 폴더는 하나) → 시트 「드라이브에 파일 2개를 올렸어요」 + 「드라이브에서
//            열기」, 띠 체크 「드라이브 · 방금 맞춤」, 입력창 위 같은 알림
//   F-DSD-02 PC 1280: 「지금 동기화」 → 띠 · 시트에 「맞추는 중 · x/24」와 진행 막대, 그동안 단추는 눌리지 않음(요청 한 번) → 「드라이브에 파일
//            24개를 올렸어요」 · 입력창 위 알림과 「드라이브에서 열기」
//   F-DSD-03a · 03b 휴대폰 390 · 밤: 올리기 연결이 거두어진 뒤 「지금 동기화」 → 멈춘 까닭과 「Drive 에 올리기 허용」이 시트 그 자리에, 입력창 위에도 →
//            허용하고 돌아오면 「지금 동기화」를 이어서 → 「드라이브에 파일 1개를 올렸어요」
//   F-DSD-04 PC 1280: 동의 화면에서 거절하고 돌아옴 → 시트가 열리고 까닭과 「Drive 에 올리기 허용」(다시 저절로 떠나지 않음) → 눌러 허용하면 켜기를
//            이어서 → 「드라이브에 파일 1개를 올렸어요」
//   F-DSD-05 PC 1280: 확인 창에서 「취소」 → 떠나지 않고 까닭과 「Drive 에 올리기 허용」, 기억도 남지 않음 · 다른 프로젝트의 기억 · 15분 지난 기억 ·
//            돌아오지 않은 왕복(뒤로 가기)의 기억은 이어 하지 않음(요청 없음 · 시트 안 열림)
// 자기 스택(lib/localStack.js: 회사 drive-done-ui 의 BFF + Vite, 8760 · 5150 부터 빈 포트, 일꾼 PRO_DRIVE_SYNC_TICK_SEC=2). 사람은 지어낸 것이다.
//   cd e2e && NODE_PATH=<word-extractor 가 있는 server/node_modules> ~/.claude/tools/lite/reclock.sh run drive-done -- env RT_WORKERS=1 \
//     npx playwright test --project=feature tests/feature/drive-sync-done.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { startStack, REPO, waitFor } from '../../lib/localStack.js'
import { startFakeGoogle, TITLES } from '../../../server/test/fixtures/fake-google.mjs'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/changes/drive-sync-done-feedback/e2e')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'drive-done-ui'
const CID = 'cid-drive-done.apps.googleusercontent.com', SECRET = 'secret-drive-done'
const PORTS = [Number(process.env.RT_API_FROM) || 8760, Number(process.env.RT_WEB_FROM) || 5150]
const FOLDER_MIME = 'application/vnd.google-apps.folder'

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
let S, FG, SEO, PRJ, PRJ2, PRJ3, M

// 한서윤's Google connection as one made before she allowed uploads: the main scopes (mail · calendar · Drive reading · YouTube reading), no
// 「Drive 에 올리기 허용」 connection
async function mainConnection(who) {
  process.env.PRO_TENANT_ID = TENANT
  const { putItem } = await import('../../../server/lib/vault.js')
  const { config } = await import('../../../server/config.js')
  M = await import('../../../server/lib/mail.js')
  await putItem(who.id, 'oauth', config.google.vaultSite, { username: who.email, access_token: FG.tokenFor(who.email, M.GOOGLE_SCOPES), refresh_token: FG.refreshFor(who.email, M.GOOGLE_SCOPES),
    expires_at: Date.now() + 365 * 86400000, scope: M.GOOGLE_SCOPES.join(' '), tenant: TENANT, client_id: CID }, { actor: 'test' })
  FG.grant(who.email, CID, M.GOOGLE_SCOPES)
}
// the 「Drive 에 올리기 허용」 connection taken away (as Google's 「앱 액세스 삭제」 would leave it for Lite)
const dropUpload = (who) => S.q(`delete from pro_vault_items where user_id=$1 and kind='oauth' and site=$2`, [who.id, M.driveUploadSite()])
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=한서윤', '-c', 'user.email=seo@example.test', ...a], { cwd, stdio: 'pipe' })
async function commit(threadId, files) {
  const [f] = await S.q(`select f.* from pro_folders f join pro_thread_folders l on l.folder_id=f.id where l.thread_id=$1`, [threadId])
  for (const [p, b] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(f.repo_path, p)), { recursive: true }); fs.writeFileSync(path.join(f.repo_path, p), b) }
  git(f.repo_path, 'add', '-A'); git(f.repo_path, 'commit', '-qm', 'files')
}
const driveTree = async (threadId) => {
  const [r] = await S.q('select drive_folder_id from pro_drive_syncs where thread_id=$1', [threadId])
  return r?.drive_folder_id ? FG.drive.tree(r.drive_folder_id) : {}
}
const foldersNamed = (name) => [...FG.drive.files.values()].filter((f) => f.mimeType === FOLDER_MIME && f.name === name && !f.trashed).length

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
  SEO = await S.person(`pro-rt-dsd-${TENANT}-owner@uengine.org`, '한서윤')
  await S.join(SEO); await S.api(SEO.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  // (made-up people left from an earlier or another work tree's run start clean)
  for (const t of ['pro_vault_items', 'pro_vault_keys', 'pro_mail_accounts']) await S.q(`delete from ${t} where user_id=$1`, [SEO.id])
  FG.hd[SEO.email] = 'uengine.org'
  await mainConnection(SEO)
  for (const [title, files] of [['가람 제안', { '제안서/목차.md': '# 목차\n1. 배경\n', '견적.csv': '항목,금액\n설계,100\n' }], ['나래 견적', { '견적서.md': '# 나래 견적\n' }],
    ['다온 계획', { '계획.md': '# 다온 계획\n' }]]) {
    const t = await S.api(SEO.token, '/threads', { method: 'POST', body: { text: title } })
    await S.q(`update pro_threads set title=$2 where id=$1`, [t.id, title])
    await commit(t.id, files)
    if (title === '가람 제안') PRJ = t.id; else if (title === '나래 견적') PRJ2 = t.id; else PRJ3 = t.id
  }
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
  if (SEO) {
    for (const t of ['pro_vault_items', 'pro_mail_accounts', 'pro_vault_keys']) await S.q(`delete from ${t} where user_id=$1`, [SEO.id]).catch(() => {})
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [SEO.id]).catch(() => {})
    for (const t of ['pro_threads', 'pro_actions', 'pro_profile']) await S.q(`delete from ${t} where user_id=$1`, [SEO.id]).catch(() => {})
    await S.q(`delete from context_threads where tenant_id=$1 and (user_id=$2 or user_id like $3)`, [TENANT, SEO.id, `${SEO.id}/%`]).catch(() => {})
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
      localStorage.setItem('pgl-artifact-view', 'recent')
    }
  }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  // the presses the page sends (how many times a button reached the server)
  p.presses = []
  p.on('request', (r) => { if (r.method() !== 'GET' && /\/api\/threads\/[^/]+\/drive-sync(\/now)?$/.test(new URL(r.url()).pathname)) p.presses.push(new URL(r.url()).pathname.endsWith('/now') ? 'now' : 'on') })
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))])).catch(() => {})
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
// the band, in the right list (a wide page) or in the pile's box (a phone) — opened if it is not open yet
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
const onGoogle = (p) => p.waitForURL((u) => u.href.startsWith(FG.url), { timeout: 30000 })
async function allowOnGoogle(p, who) {
  await onGoogle(p)
  await expect(p).toHaveTitle(TITLES.consent)
  await p.locator('input[name="email"]').fill(who.email)
  await p.getByRole('button', { name: '허용' }).click()
}

test('F-DSD-01 연결 왕복 뒤 「동기화 켜기」가 이어지고, 끝나면 「드라이브에 파일 2개를 올렸어요」 (휴대폰 390)', async ({ browser }) => {
  FG.drive.slowMs = 600
  const p = await open(browser, SEO, PHONE)
  await p.goto(`/projects/${PRJ}`)
  const b = await band(p)
  await expect(b.locator('[data-test="drive-sync-text"]')).toHaveText('구글 드라이브와 동기화')
  await b.locator('[data-test="drive-sync-open"]').click()
  await expect(sheet(p).locator('[data-test="drive-sync-turn-on"]')).toBeVisible()
  await shot(p, 'f-dsd-01-1-sheet-390')
  let asked = ''
  p.once('dialog', (d) => { asked = d.message(); d.accept() })
  await sheet(p).locator('[data-test="drive-sync-turn-on"]').click()
  await onGoogle(p)
  expect(asked).toContain('Drive 에 파일 올리기를 허용할까요?')
  await shot(p, 'f-dsd-01-2-consent-390')
  await allowOnGoogle(p, SEO)
  await p.waitForURL((u) => u.pathname === `/projects/${PRJ}`, { timeout: 60000 })
  // back: no tap — the pile's box and the sheet open by themselves, 「동기화 켜기」 goes on
  await expect(sheet(p)).toBeVisible({ timeout: 30000 })
  await expect(p.locator('[data-test="pile-box"] [data-test="drive-sync-band"]')).toBeVisible()
  await expect(sheet(p).locator('[data-test="drive-sync-account"]')).toHaveText(SEO.email, { timeout: 30000 })
  await expect(sheet(p).locator('[data-test="drive-sync-done"]')).toContainText('Google 연결을 마쳤어요. 누르던 것을 이어서 해요.')
  await shot(p, 'f-dsd-01-3-back-resumed-390')
  await expect(sheet(p).locator('[data-test="drive-sync-result"]')).toContainText('드라이브에 파일 2개를 올렸어요', { timeout: 60000 })
  await expect(sheet(p).locator('[data-test="drive-sync-result-link"]')).toHaveAttribute('href', /drive\.google\.com\/drive\/folders\//)
  await expect(sheet(p).locator('[data-test="drive-sync-on-drive"]')).toHaveText('2개')
  await shot(p, 'f-dsd-01-4-result-sheet-390')
  // the same words over the composer, with where to see them
  await expect(p.locator('[data-testid="chat-notice"]')).toContainText('드라이브에 파일 2개를 올렸어요')
  await expect(p.locator('[data-testid="drive-sync-notice-link"]')).toHaveAttribute('href', /drive\.google\.com\/drive\/folders\//)
  // one turn-on reached Drive: the refused press and the one picked up — one folder
  expect(p.presses).toEqual(['on', 'on'])
  expect(foldersNamed('Process GPT Lite · 가람 제안')).toBe(1)
  expect(Object.keys(await driveTree(PRJ)).sort()).toEqual(['견적.csv', '제안서/목차.md'].sort())
  await p.locator('[data-test="drive-sync-close"]').click()
  const b2 = p.locator('[data-test="pile-box"] [data-test="drive-sync-band"]')
  await expect(b2).toHaveAttribute('data-kind', 'ok')
  await expect(b2).toHaveAttribute('data-just', '')
  await expect(b2.locator('[data-test="drive-sync-text"]')).toHaveText(/드라이브 · (방금|\d+분 전) 맞춤/)
  await shot(p, 'f-dsd-01-5-band-done-390')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-DSD-02 맞추는 중엔 진행이 보이고 다시 눌리지 않으며, 끝나면 입력창 위에 결과와 「드라이브에서 열기」 (PC 1280)', async ({ browser }) => {
  FG.drive.slowMs = 450
  await commit(PRJ, Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`회의록/${String(i + 1).padStart(2, '0')}.md`, `# ${i + 1}회 회의\n`])))
  const p = await open(browser, SEO, DESK)
  await p.goto(`/projects/${PRJ}`)
  const b = await band(p)
  await expect(b.locator('[data-test="drive-sync-text"]')).toHaveText('드라이브보다 앞선 파일 24개', { timeout: 30000 })
  await shot(p, 'f-dsd-02-1-ahead-1280')
  await b.locator('[data-test="drive-sync-now"]').click()
  // under way: the band says how far, its 「지금 동기화」 is gone; the sheet's is held
  await expect(b).toHaveAttribute('data-kind', 'busy')
  await expect(b.locator('[data-test="drive-sync-now"]')).toHaveCount(0)
  await b.locator('[data-test="drive-sync-open"]').click()
  const nowBtn = sheet(p).locator('[data-test="drive-sync-now-sheet"]')
  await expect(nowBtn).toBeDisabled()
  await expect(sheet(p).locator('[data-test="drive-sync-progress"]')).toBeVisible()
  await nowBtn.click({ force: true }).catch(() => {})
  await expect(sheet(p).locator('[data-test="drive-sync-progress"]')).toContainText(/맞추는 중 · ([1-9]\d?)\/24/, { timeout: 30000 })
  await expect(b.locator('[data-test="drive-sync-text"]')).toHaveText(/맞추는 중 · \d+\/24/)
  await shot(p, 'f-dsd-02-2-progress-1280')
  await expect(sheet(p).locator('[data-test="drive-sync-result"]')).toContainText('드라이브에 파일 24개를 올렸어요', { timeout: 60000 })
  expect(p.presses).toEqual(['now'])
  await expect(sheet(p).locator('[data-test="drive-sync-on-drive"]')).toHaveText('26개')
  await shot(p, 'f-dsd-02-3-result-sheet-1280')
  await p.locator('[data-test="drive-sync-close"]').click()
  const notice = p.locator('[data-testid="chat-notice"]')
  await expect(notice).toContainText('드라이브에 파일 24개를 올렸어요')
  await expect(notice.locator('[data-testid="drive-sync-notice-link"]')).toHaveText('드라이브에서 열기')
  await expect(b).toHaveAttribute('data-just', '')
  await shot(p, 'f-dsd-02-4-notice-1280')
  expect(Object.keys(await driveTree(PRJ)).length).toBe(26)
  expect(p.errors).toEqual([])
  await p.context().close()
  FG.drive.slowMs = 0
})

test('F-DSD-03a · 03b 멈추면 까닭과 고칠 단추가 그 자리에 — 허용하고 돌아오면 「지금 동기화」를 이어서 (휴대폰 390 · 밤)', async ({ browser }) => {
  await dropUpload(SEO)
  await commit(PRJ, { '회의록/25.md': '# 25회 회의\n' })
  const p = await open(browser, SEO, PHONE, { theme: 'dark' })
  await p.goto(`/projects/${PRJ}`)
  const b = await band(p)
  await expect(b.locator('[data-test="drive-sync-text"]')).toHaveText('드라이브보다 앞선 파일 1개', { timeout: 30000 })
  await b.locator('[data-test="drive-sync-now"]').click()
  // the pass stops: the reason in the band and over the composer
  await expect(b).toHaveAttribute('data-kind', 'stop', { timeout: 60000 })
  await expect(b.locator('[data-test="drive-sync-text"]')).toContainText('Drive 에 올리기 권한이 없어 동기화를 멈췄어요')
  await expect(p.locator('[data-testid="chat-notice"]')).toContainText('드라이브 동기화를 마치지 못했어요 — Drive 에 올리기 권한이 없어')
  await b.locator('[data-test="drive-sync-open"]').click()
  await expect(sheet(p).locator('[data-test="drive-sync-stop"]')).toContainText('「Drive 에 올리기 허용」을 눌러 주세요')
  await expect(sheet(p).locator('[data-test="drive-sync-fix"]')).toHaveText('Drive 에 올리기 허용')
  await shot(p, 'f-dsd-03-1-stopped-390-dark')
  p.once('dialog', (d) => d.accept())
  await sheet(p).locator('[data-test="drive-sync-fix"]').click()
  await allowOnGoogle(p, SEO)
  await p.waitForURL((u) => u.pathname === `/projects/${PRJ}`, { timeout: 60000 })
  // back: 「지금 동기화」 goes on by itself
  await expect(sheet(p)).toBeVisible({ timeout: 30000 })
  await expect(sheet(p).locator('[data-test="drive-sync-done"]')).toContainText('Google 연결을 마쳤어요. 누르던 것을 이어서 해요.')
  await expect(sheet(p).locator('[data-test="drive-sync-result"]')).toContainText('드라이브에 파일 1개를 올렸어요', { timeout: 60000 })
  expect(p.presses).toEqual(['now', 'now'])
  expect(Object.keys(await driveTree(PRJ))).toContain('회의록/25.md')
  await shot(p, 'f-dsd-03-2-fixed-result-390-dark')
  await p.locator('[data-test="drive-sync-close"]').click()
  await expect(p.locator('[data-test="pile-box"] [data-test="drive-sync-band"]')).toHaveAttribute('data-kind', 'ok')
  await shot(p, 'f-dsd-03-3-band-done-390-dark')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-DSD-04 동의를 거절하고 돌아오면 까닭과 「Drive 에 올리기 허용」 — 저절로 다시 떠나지 않고, 허용하면 이어서 켠다 (PC 1280)', async ({ browser }) => {
  await dropUpload(SEO)
  const p = await open(browser, SEO, DESK)
  await p.goto(`/projects/${PRJ2}`)
  const b = await band(p)
  await expect(b.locator('[data-test="drive-sync-text"]')).toHaveText('구글 드라이브와 동기화')
  await b.locator('[data-test="drive-sync-open"]').click()
  p.once('dialog', (d) => d.accept())
  await sheet(p).locator('[data-test="drive-sync-turn-on"]').click()
  FG.state.deny = true
  try {
    await allowOnGoogle(p, SEO)
    await p.waitForURL((u) => u.pathname === `/projects/${PRJ2}`, { timeout: 60000 })
    await expect(sheet(p)).toBeVisible({ timeout: 30000 })
    await expect(sheet(p).locator('[data-test="drive-sync-error"]')).toContainText('Drive 에 올리기 권한이 아직 없어요', { timeout: 30000 })
    await expect(sheet(p).locator('[data-test="drive-sync-connect"]')).toHaveText('Drive 에 올리기 허용')
  } finally { FG.state.deny = false }
  // not sent round again by itself
  const asks = FG.log.auth.length
  await p.waitForTimeout(3000)
  expect(FG.log.auth.length).toBe(asks)
  expect(new URL(p.url()).pathname).toBe(`/projects/${PRJ2}`)
  expect(p.presses).toEqual(['on', 'on'])
  await shot(p, 'f-dsd-04-1-denied-1280')
  p.once('dialog', (d) => d.accept())
  await sheet(p).locator('[data-test="drive-sync-connect"]').click()
  await allowOnGoogle(p, SEO)
  await p.waitForURL((u) => u.pathname === `/projects/${PRJ2}`, { timeout: 60000 })
  await expect(sheet(p).locator('[data-test="drive-sync-result"]')).toContainText('드라이브에 파일 1개를 올렸어요', { timeout: 60000 })
  expect(foldersNamed('Process GPT Lite · 나래 견적')).toBe(1)
  await shot(p, 'f-dsd-04-2-allowed-result-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-DSD-05 확인 창에서 「취소」하면 떠나지 않고 그 자리에 「Drive 에 올리기 허용」 — 다른 프로젝트 · 15분 지난 기억 · 그만둔 왕복은 이어 하지 않는다 (PC 1280)', async ({ browser }) => {
  await dropUpload(SEO)
  const p = await open(browser, SEO, DESK)
  await p.goto(`/projects/${PRJ3}`)
  const b = await band(p)
  await expect(b.locator('[data-test="drive-sync-text"]')).toHaveText('구글 드라이브와 동기화')
  await b.locator('[data-test="drive-sync-open"]').click()
  const asks = FG.log.auth.length
  let asked = ''
  p.once('dialog', (d) => { asked = d.message(); d.dismiss() })
  await sheet(p).locator('[data-test="drive-sync-turn-on"]').click()
  // stayed: the reason and the button in the same place, nothing kept to pick up
  await expect(sheet(p).locator('[data-test="drive-sync-connect"]')).toHaveText('Drive 에 올리기 허용')
  await expect(sheet(p).locator('[data-test="drive-sync-error"]')).toContainText('Drive 에 올리기 권한이 아직 없어요')
  expect(asked).toContain('Drive 에 파일 올리기를 허용할까요?')
  expect(new URL(p.url()).pathname).toBe(`/projects/${PRJ3}`)
  expect(FG.log.auth.length).toBe(asks)
  expect(await p.evaluate(() => sessionStorage.getItem('pgl-drive-sync-resume'))).toBeNull()
  expect(p.presses).toEqual(['on'])
  await shot(p, 'f-dsd-05-1-cancelled-1280')
  // a record for 다온 계획 (back from Google) is not picked up in 가람 제안 ...
  const keep = (thread, ago) => p.evaluate(([t, a]) => sessionStorage.setItem('pgl-drive-sync-resume', JSON.stringify({ thread: t, act: 'on', code: 'drive_upload_scope', at: Date.now() - a, back: 'connected' })), [thread, ago])
  await keep(String(PRJ3), 0)
  p.presses.length = 0
  await p.goto(`/projects/${PRJ}`)
  await band(p)
  await p.waitForTimeout(3000)
  expect(p.presses).toEqual([])
  await expect(sheet(p)).toHaveCount(0)
  // ... and one older than 15 minutes is not picked up in its own project either
  await keep(String(PRJ3), 16 * 60_000)
  await p.goto(`/projects/${PRJ3}`)
  await band(p)
  await p.waitForTimeout(3000)
  expect(p.presses).toEqual([])
  await expect(sheet(p)).toHaveCount(0)
  // ... nor a press whose round trip was left (back from Google's screen with the browser's button): let go of when the page opens without
  // Google's answer, so a later Google connection for something else does not turn sync on
  await p.evaluate((t) => sessionStorage.setItem('pgl-drive-sync-resume', JSON.stringify({ thread: t, act: 'on', code: 'drive_upload_scope', at: Date.now() })), String(PRJ3))
  await p.goto(`/projects/${PRJ3}`)
  await band(p)
  await expect.poll(() => p.evaluate(() => sessionStorage.getItem('pgl-drive-sync-resume'))).toBeNull()
  await p.goto(`/projects/${PRJ3}?google=connected`)
  await band(p)
  await p.waitForTimeout(3000)
  expect(p.presses).toEqual([])
  await expect(sheet(p)).toHaveCount(0)
  expect(foldersNamed('Process GPT Lite · 다온 계획')).toBe(0)
  // a press whose answer queued nothing (already on — turned on in another tab): the answer is an idle state with an earlier pass's result
  // (가람 제안's, F-DSD-03) — that result is not announced as this press's
  const b3 = await band(p)
  await b3.locator('[data-test="drive-sync-open"]').click()
  await p.route(`**/api/threads/${PRJ3}/drive-sync`, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback()
    const other = await route.fetch({ url: route.request().url().replace(String(PRJ3), String(PRJ)), method: 'GET' })
    const v = await other.json()
    expect([v.on, v.phase, v.last?.sent > 0]).toEqual([true, 'idle', true])
    await route.fulfill({ response: other, json: v })
  })
  await sheet(p).locator('[data-test="drive-sync-turn-on"]').click()
  await p.waitForTimeout(3000)
  await expect(sheet(p).locator('[data-test="drive-sync-result"]')).toHaveCount(0)
  await expect(p.locator('[data-testid="chat-notice"]', { hasText: '올렸어요' })).toHaveCount(0)
  await p.unroute(`**/api/threads/${PRJ3}/drive-sync`)
  expect(p.errors).toEqual([])
  await p.context().close()
})
