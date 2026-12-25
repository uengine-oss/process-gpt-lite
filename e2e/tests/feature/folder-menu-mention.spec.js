// 폴더 메뉴의 「언급하기」 — 휴대폰 · 태블릿처럼 끌어다 놓을 수 없는 기기에서도, 폴더를 길게 눌러 연 「폴더」 메뉴로 그 폴더 칩을 이 방 입력창에
// 붙인다(변경 openspec/changes/folder-menu-mention, 스펙 specs/chat-artifacts 「폴더 메뉴의 「언급하기」로 폴더 칩을 입력창에 넣는다」, 화면
// FolderMenu.vue · FolderView.vue · ArtifactStack.vue · Composer.vue). 2026-12-08 「여기도 사람처럼 언급하기 컨텍스트 메뉴를」(태블릿 가로 사진).
//   F-FMM-01 태블릿 가로 1000(터치): 산출물 묶음의 「설비점검」을 길게 눌러 「폴더」 메뉴 → 열기 · 언급하기 · 이 폴더 맡기기 · 팀원에게 공유 →
//            「언급하기」 → 메뉴와 묶음 상자가 닫히고 입력창에 「설비점검/」 칩 · 입력창이 보이고 가려지지 않음 · 자판은 올라오지 않음(초점 없음)
//   F-FMM-02 휴대폰 390(터치) · 참여자 정하윤(12-08 사진처럼 「이 폴더 맡기기」가 없는 사람): 메뉴가 아래에서 올라오는 시트로 화면 안 — 열기 ·
//            언급하기 · 팀원에게 공유, 「언급하기」의 보조 글은 「보내면 AI에게 이 폴더의 파일로 물어요」 → 칩 · 화면이 옆으로 넘치지 않음
//   F-FMM-03 PC 1280 밤: 폴더 타일의 오른쪽 클릭과 ⋯ 모두 「언급하기」가 있는 같은 메뉴 → 「언급하기」 → 칩 · 입력창에 초점(사람 메뉴와 같게)
//   F-FMM-04 태블릿 1000: 칩 + @정하윤 + 「이번 주까지 정리해 주세요」 보내기 → 「이 폴더 맡기기」가 그 폴더 · 정하윤 · 그 말로 채워져 열린다
//            (닫으면 입력창 그대로 — 끌어다 놓은 칩과 같은 흐름)
//   F-FMM-05 PC 1280: 같은 폴더를 두 번 「언급하기」 → 칩은 하나(처음 칩 그대로) · 다른 폴더는 그 자리를 바꾼다
//   F-FMM-06 넓은 PC 1680: 오른쪽 목록의 폴더 보기(줄)도 같은 메뉴 → 「언급하기」 → 칩(목록은 입력창을 가리지 않아 그대로)
// 파일도 같게(사용자 결정 12-08 「파일에도 있어야」 — FileCardMenu.vue 의 「열기」 바로 아래, 끌어다 놓은 것과 같은 파일 칩):
//   F-FMM-07 태블릿 1000: 묶음의 「설비점검/라인1」 안 「점검표.md」를 길게 눌러 파일 메뉴 → 열기 · 언급하기 … → 「언급하기」 → 메뉴와 상자가
//            닫히고 파일 칩(초점 없음) → @정하윤 + 보내기 → 그 파일이 든 폴더(설비점검/라인1)의 「이 폴더 맡기기」가 채워져 열린다
//   F-FMM-08 PC 1280: 대화의 파일 카드 「README.md」 오른쪽 클릭 → 「언급하기」 → 파일 칩 · 초점 → 묶음의 같은 파일을 오른쪽 클릭 →
//            「언급하기」, 그리고 끌어다 놓기도 → 칩은 하나(처음 칩 그대로)
//   F-ALR-07 PC 1280 (change artifact-list-remove): 「설비점검/라인1」의 「사진목록.md」를 내 목록에서 빼도, 그 채팅 카드의 「언급하기」 +
//            @정하윤은 라인1을 맡기는 창을 열고, 라인1 폴더 칩만 보내면 AI에게 그 파일까지(2개) 묻는다
// 자기 스택(lib/localStack.js: 회사 folder-menu-mention 의 BFF + Vite — 8840~ · 5240~ 의 빈 곳)을 띄우고 지운다. 가짜 모델 · 가짜 deepagents 는 이
// 파일이 빈 포트에 띄운다(project-folder-handover.spec.js 와 같은 방법). 사람 · 회사는 지어낸 것이다(윤가람 · 정하윤, 가나정밀).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/folder-menu-mention.spec.js
import { test, expect as baseExpect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial', timeout: 600_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
const SHOTS = path.join(REPO, 'openspec/specs/chat-artifacts/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
// (wide enough for the files' list in the right column beside the chat — the folder view's other place)
const WIDE = { viewport: { width: 1680, height: 900 }, locale: 'ko-KR' }
// (the photo of 12-08: a tablet held sideways, 2000×1510 — about 1000 CSS px wide, a finger)
const TABLET = { viewport: { width: 1000, height: 755 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'folder-menu-mention'
const TITLE = '가나정밀 설비 점검'
const { PGPT_ROOT } = await import(path.join(REPO, 'server/lib/paths.js'))
const WORKSPACE = path.join(PGPT_ROOT, 'services/deepagents/workspace', TENANT)

// ---- the fake model: the router always says DELEGATE; the plan card a light plan; a judge its last option; the project's title ----
function answerLlm(b) {
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) {
    const options = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => ({ letter: m[1], label: m[2] }))
    const pick = (options.at(-1) || { letter: 'A' }).letter
    const other = options.find((o) => o.letter !== pick)?.letter || 'Z'
    return { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.88), top_logprobs: [{ token: pick, logprob: Math.log(0.88) }, { token: other, logprob: Math.log(0.12) }] }] } }] }
  }
  let content = b.response_format ? '{}' : 'OK'
  if (sys.includes('what you understood and how the work will go')) content = JSON.stringify({ understood: '요청한 문서를 만들려는 것으로 이해했어요.', steps: ['문서 만들기'], tier: 'light', certainty: 'sure' })
  else if (b.tools) content = 'DELEGATE'
  else if (/프로젝트 제목|project title/.test(sys)) content = TITLE
  return { choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }
}

// ---- the fake deepagents: writes the project's files in its folder (in folders) and leaves them in the room's storage ----
let admin
const SAFE = /^[A-Za-z0-9_/!\-.*'() &$@=;:+,?]*$/
const seg = (s) => (SAFE.test(s) && !s.startsWith('__u8__') ? s : `__u8__${Buffer.from(s, 'utf8').toString('base64url')}`)
const seedKey = (rel) => (rel.includes('/') ? `__u8__${Buffer.from(rel, 'utf8').toString('base64url')}` : seg(rel))
const walk = (root, sub = '') => fs.readdirSync(path.join(root, sub), { withFileTypes: true }).flatMap((e) => (e.name === '.git' ? [] : e.isDirectory() ? walk(root, sub ? `${sub}/${e.name}` : e.name) : [sub ? `${sub}/${e.name}` : e.name]))
async function uploadRoom(container, local) {
  admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin
  const m = /^\/workspace\/\.bpmn\/([^/]+)\/(.*)$/.exec(container)
  const prefix = `skills/${TENANT}/${m[1]}/${m[2].split('/').map(seg).join('/')}`
  for (const rel of walk(local)) await admin.storage.from('files').upload(`${prefix}/${seedKey(rel)}`, fs.readFileSync(path.join(local, rel)), { upsert: true, contentType: 'application/octet-stream' })
}
const FILES = {
  '설비점검/라인1/점검표.md': '# 라인1 점검표\n\n- 프레스 유압 확인\n',
  '설비점검/라인1/사진목록.md': '# 라인1 사진\n\n1. 유압 게이지\n',
  '설비점검/라인2/점검표.md': '# 라인2 점검표\n\n- 컨베이어 벨트 장력\n',
  '납품/견적서.md': '# 견적서\n\n| 항목 | 금액 |\n|---|---|\n| 점검 2회 | 120만 원 |\n',
  'README.md': '# 가나정밀 설비 점검\n',
}
async function runAgent(body, res) {
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const conv = body.conversation_id || `fmm-${Date.now().toString(36)}`
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  const msg = String(body.message || '')
  const container = /(\/workspace\/\.bpmn\/[^\s'"]+\/folders\/[^\s'")]+)/.exec(msg)?.[1]
  const local = container && path.join(WORKSPACE, container.slice('/workspace/'.length))
  let answer = '알겠어요.'
  if (local && msg.split('\n')[0].includes('점검 자료 만들어')) {
    say({ type: 'tool_start', tool: 'write_file', input: { file_path: container } })
    for (const [rel, text] of Object.entries(FILES)) { fs.mkdirSync(path.dirname(path.join(local, rel)), { recursive: true }); fs.writeFileSync(path.join(local, rel), text) }
    await uploadRoom(container, local)
    say({ type: 'tool_end', tool: 'write_file', output: 'ok' })
    for (const rel of Object.keys(FILES)) say({ type: 'file_artifact', name: rel.split('/').pop(), path: `${container}/${rel}`, ext: rel.split('.').pop() })
    answer = '점검 자료를 폴더로 나눠 만들었어요.'
  }
  say({ type: 'token', content: answer })
  say({ type: 'done', content: answer })
  res.end()
}

let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let S, GARAM, HAYUN, PRJ
async function call(who, method, p, body) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method, headers: { Authorization: `Bearer ${who.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text()
  let j = t
  try { j = JSON.parse(t) } catch { /* text or a stream */ }
  return { status: r.status, body: j }
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const port = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (/\/chat\/completions$/.test(req.url)) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(answerLlm(b))) }
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    runAgent(b, res).catch((e) => { console.warn('[fake agent]', e.message); res.end() })
  }))
  S = await startStack({ tenant: TENANT, apiFrom: 8840, webFrom: 5240, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${port}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${port}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
  } })
  console.log(`[folder-menu-mention] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  GARAM = await again(() => S.person(`pro-fmm-${TENANT}-owner@uengine.org`, '윤가람'))
  HAYUN = await again(() => S.person(`pro-fmm-${TENANT}-hayun@uengine.org`, '정하윤'))
  for (const p of [GARAM, HAYUN]) await again(() => S.join(p))
  // the project (its own folder), its member, and its first turn: the files, in folders, in the project folder
  PRJ = (await call(GARAM, 'POST', '/threads', { text: TITLE })).body
  await S.q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [PRJ.id, HAYUN.id, GARAM.id, TENANT])
  const first = await call(GARAM, 'POST', `/threads/${PRJ.id}/messages`, { text: '가나정밀 점검 자료 만들어 줘' })
  expect(first.status).toBe(200)
  // (the turn's file cards — the folder view is made of them)
  await expect.poll(async () => (await S.q(`select count(*)::int n from pro_messages where thread_id=$1 and kind='file'`, [PRJ.id]))[0].n, { timeout: 90_000 }).toBe(Object.keys(FILES).length)
  // (warm the app once: the first compile is slow on a busy Mac)
  const w = await open(browser, GARAM, DESK)
  await w.goto(`/projects/${PRJ.id}`, { timeout: 300_000 })
  await w.locator('[data-test="chat-composer"]').first().waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  const keys = (await S.q(`select name from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`skills/${TENANT}/`]).catch(() => [])).map((r) => r.name)
  if (keys.length) { admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin; await admin.storage.from('files').remove(keys).catch(() => {}) }
  fs.rmSync(WORKSPACE, { recursive: true, force: true })
  for (const p of [GARAM, HAYUN].filter(Boolean)) {
    await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
    await S.q(`delete from context_threads where tenant_id=$1 and (user_id=$2 or user_id like $3)`, [TENANT, p.id, `${p.id}/project/%`]).catch(() => {})
    await S.q('delete from pro_profile where user_id=$1', [p.id]).catch(() => {})
  }
  await S.q('delete from pro_project_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from chats where id in (select id from chat_rooms where tenant_id=$1)', [TENANT]).catch(() => {})
  await S.q('delete from chat_rooms where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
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
    localStorage.setItem('pgl-artifact-view', 'folders')
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
const composer = (p) => p.locator('[data-test="chat-composer"] textarea').last()
const inside = async (p, loc) => { const b = await loc.boundingBox(); const w = await p.evaluate(() => window.innerWidth); expect(b.x).toBeGreaterThanOrEqual(-1); expect(b.x + b.width).toBeLessThanOrEqual(w + 1) }
const tile = (scope, p) => scope.locator(`[data-test="folder-tile"][data-path="${p}"]`)
const folderChip = (p) => p.locator('[data-test="chat-ref-chip"][data-kind="folder"]')
const menuOf = (p) => p.locator('[data-test="folder-menu"]')
// the pile's folder view, opened (again) if it closed, at the top
async function pileView(p) {
  await calm(p)
  const box = p.locator('[data-test="pile-box"]')
  if (!(await box.isVisible())) await p.locator('[data-test="pile"]').click({ force: true, timeout: 60_000 })
  const view = box.locator('[data-test="folder-view"]')
  await expect(view).toBeVisible({ timeout: 60_000 })
  return view
}
// a long press with a finger (a phone, a tablet): touch held past the menu's time, then let go
async function longPress(p, el, ms = 700) {
  await el.scrollIntoViewIfNeeded()
  await calm(p)
  const b = await el.boundingBox()
  const x = b.x + Math.min(b.width / 2, 60), y = b.y + b.height / 2
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await p.waitForTimeout(ms)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach().catch(() => {})
}
// the composer's box is on screen and nothing lies over its middle (the pile's box once did — 사람 메뉴 「언급하기」 puts it away)
async function composerInSight(p) {
  const ta = composer(p)
  await expect(ta).toBeVisible()
  const r = await ta.evaluate((el) => {
    const b = el.getBoundingClientRect()
    const x = b.left + Math.min(b.width / 2, 80), y = b.top + b.height / 2
    const top = document.elementFromPoint(x, y)
    return { inView: b.top >= 0 && b.bottom <= window.innerHeight + 1 && b.left >= -1 && b.right <= window.innerWidth + 1, ours: !!top && !!el.closest('[data-test="chat-composer"]')?.contains(top) }
  })
  expect(r.inView, '입력창이 화면 안').toBe(true)
  expect(r.ours, '입력창 위에 다른 것이 덮여 있지 않다').toBe(true)
}
const focusedOnBox = (p) => p.evaluate(() => document.activeElement?.tagName === 'TEXTAREA' && !!document.activeElement.closest('[data-test="chat-composer"]'))
// (내려받기 since change artifacts-download-all — the folder's files as one zip)
const MENU = [/열기/, /언급하기/, /이 폴더 맡기기/, /팀원에게 공유/, /내려받기/]
const fileChip = (p) => p.locator('[data-test="chat-ref-chip"][data-kind="file"]')
const fileMenu = (p) => p.locator('[data-test="file-menu"]')
const fileTile = (scope, name) => scope.locator(`[data-test="folder-file"][data-file="${name}"]`)
// the file's menu: 「열기」, then 「언급하기」 just below it (as the folder's menu and a person's)
async function fileMenuStartsWithMention(p) {
  const items = fileMenu(p).locator('[role="menuitem"]')
  await expect(items.nth(0)).toContainText('열기')
  await expect(items.nth(1)).toHaveAttribute('data-test', 'file-menu-mention')
  await expect(items.nth(1)).toContainText('언급하기')
  await expect(items.nth(1)).toContainText('입력창에 이 파일을 넣어요')
}

test('F-FMM-01 태블릿 가로 1000: 묶음의 폴더를 길게 눌러 「언급하기」 → 입력창에 폴더 칩', async ({ browser }) => {
  const p = await open(browser, GARAM, TABLET)
  await p.goto(`/projects/${PRJ.id}`)
  const view = await pileView(p)
  await expect(tile(view, '설비점검')).toContainText('파일 3개')
  // (a finger: the tiles are not dragged — held, they open the folder's menu)
  await expect(tile(view, '설비점검')).toHaveAttribute('draggable', 'false')
  await longPress(p, tile(view, '설비점검').locator('.cell'))
  const menu = menuOf(p)
  await expect(menu).toHaveAttribute('data-path', '설비점검')
  // 「열기」 바로 아래 「언급하기」 — 사람 메뉴와 같은 말 · 같은 아이콘(@)
  await expect(menu.locator('[role="menuitem"]')).toHaveText(MENU)
  const item = menu.locator('[data-test="folder-menu-mention"]')
  await expect(item).toContainText('입력창에 이 폴더를 넣어요')
  await inside(p, menu)
  await shot(p, 'f-fmm-01-menu-tablet-1000')
  await item.click()
  // the menu and the pile's box go; the folder's chip is in this room's composer, which is in sight — the keyboard does not come up
  await expect(menu).toHaveCount(0)
  await expect(p.locator('[data-test="pile-box"]')).toHaveCount(0)
  await expect(folderChip(p)).toHaveCount(1)
  await expect(folderChip(p)).toHaveAttribute('data-file', '설비점검')
  await expect(folderChip(p).locator('[data-test="chat-folder-hint"]')).toHaveText('@로 사람을 고르면 맡겨요')
  await composerInSight(p)
  expect(await focusedOnBox(p), '터치 화면에서는 입력창에 초점을 주지 않는다(자판이 바로 올라오지 않게)').toBe(false)
  await noSideScroll(p)
  await shot(p, 'f-fmm-01-chip-tablet-1000')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FMM-02 휴대폰 390 · 참여자: 폴더 메뉴 시트의 「언급하기」 → 입력창에 폴더 칩', async ({ browser }) => {
  // (정하윤 — a member, not the owner: no 「이 폴더 맡기기」, as in the photo of 12-08)
  const p = await open(browser, HAYUN, PHONE)
  await p.goto(`/projects/${PRJ.id}`)
  const view = await pileView(p)
  await tile(view, '설비점검').locator('.cell').click()
  await expect(view.locator('[data-test="folder-crumb-now"]')).toHaveText('설비점검')
  await longPress(p, tile(view, '설비점검/라인1').locator('.cell'))
  const menu = menuOf(p)
  await expect(menu).toHaveAttribute('data-path', '설비점검/라인1')
  await expect(menu.locator('[role="menuitem"]')).toHaveText([/열기/, /언급하기/, /팀원에게 공유/, /내려받기/])
  // (what sending it does for someone who cannot hand it: the AI is asked with its files)
  await expect(menu.locator('[data-test="folder-menu-mention"]')).toContainText('보내면 AI에게 이 폴더의 파일로 물어요')
  await inside(p, menu)
  // (a phone: the sheet from the bottom, wholly in sight)
  const b = await menu.boundingBox()
  expect(b.y + b.height).toBeLessThanOrEqual(844 + 1)
  await shot(p, 'f-fmm-02-menu-phone-390')
  await menu.locator('[data-test="folder-menu-mention"]').click()
  await expect(menu).toHaveCount(0)
  await expect(p.locator('[data-test="pile-box"]')).toHaveCount(0)
  await expect(folderChip(p)).toHaveAttribute('data-file', '설비점검/라인1')
  await expect(folderChip(p)).toContainText('라인1/')
  await expect(folderChip(p).locator('[data-test="chat-folder-hint"]')).toHaveText('보내면 AI에게 이 폴더의 파일로 물어요')
  await inside(p, folderChip(p))
  await composerInSight(p)
  expect(await focusedOnBox(p)).toBe(false)
  await noSideScroll(p)
  await shot(p, 'f-fmm-02-chip-phone-390')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FMM-03 PC 1280 밤: 오른쪽 클릭 · ⋯ 의 같은 메뉴 → 「언급하기」 → 칩 · 입력창에 초점', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK, { theme: 'dark' })
  await p.goto(`/projects/${PRJ.id}`)
  let view = await pileView(p)
  // ⋯ (the pointer, the keyboard's focus): the same menu with 「언급하기」
  await tile(view, '납품').hover()
  await tile(view, '납품').locator('[data-test="folder-more"]').click()
  await expect(menuOf(p).locator('[role="menuitem"]')).toHaveText(MENU)
  await menuOf(p).locator('[data-test="folder-menu-close"]').click()
  await expect(menuOf(p)).toHaveCount(0)
  // right-click
  view = await pileView(p)
  await tile(view, '설비점검').locator('.cell').click({ button: 'right' })
  const menu = menuOf(p)
  await expect(menu).toHaveAttribute('data-path', '설비점검')
  await expect(menu.locator('[role="menuitem"]')).toHaveText(MENU)
  await shot(p, 'f-fmm-03-menu-dark-1280')
  await menu.locator('[data-test="folder-menu-mention"]').click()
  await expect(menu).toHaveCount(0)
  await expect(p.locator('[data-test="pile-box"]')).toHaveCount(0)
  await expect(folderChip(p)).toHaveAttribute('data-file', '설비점검')
  await composerInSight(p)
  // (a computer: the box takes the focus — typing goes on at once, as after 「언급하기」 on a person)
  await expect.poll(() => focusedOnBox(p)).toBe(true)
  await shot(p, 'f-fmm-03-chip-dark-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FMM-04 태블릿 1000: 「언급하기」 칩 + @정하윤 보내기 → 채워진 「이 폴더 맡기기」', async ({ browser }) => {
  const p = await open(browser, GARAM, TABLET)
  await p.goto(`/projects/${PRJ.id}`)
  const view = await pileView(p)
  await longPress(p, tile(view, '설비점검').locator('.cell'))
  await menuOf(p).locator('[data-test="folder-menu-mention"]').click()
  const chip = folderChip(p)
  await expect(chip).toHaveAttribute('data-file', '설비점검')
  // @정 → the list → 정하윤: a person chip (the mention is the chip, not the words)
  const input = composer(p)
  await input.click()
  await input.pressSequentially('@정')
  await p.locator(`[data-test="mention-option"][data-user="${HAYUN.id}"]`).first().click()
  await expect(chip.locator('[data-test="chat-folder-hint"]')).toHaveText('보내면 정하윤님에게 맡겨요')
  await input.pressSequentially('이번 주까지 정리해 주세요')
  await shot(p, 'f-fmm-04-chip-person-tablet-1000')
  await input.press('Enter')
  const sheet = p.locator('[data-test="handover-sheet"]')
  await expect(sheet).toHaveAttribute('data-path', '설비점검')
  await expect(sheet.locator(`[data-test="handover-person"][data-user="${HAYUN.id}"]`)).toHaveAttribute('aria-checked', 'true')
  await expect(sheet.locator('[data-test="handover-note"]')).toHaveValue('이번 주까지 정리해 주세요')
  await shot(p, 'f-fmm-04-sheet-tablet-1000')
  // closed: nothing handed, the composer as it was
  await sheet.locator('[data-test="handover-cancel"]').click()
  await expect(sheet).toHaveCount(0)
  await expect(chip).toHaveCount(1)
  await expect(input).toHaveValue('이번 주까지 정리해 주세요')
  expect((await call(GARAM, 'GET', `/threads/${PRJ.id}/handovers`)).body.handovers || []).toEqual([])
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FMM-05 PC 1280: 같은 폴더를 두 번 「언급하기」 → 칩 하나 · 다른 폴더는 바꾼다', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK)
  await p.goto(`/projects/${PRJ.id}`)
  const mention = async (folder) => {
    const view = await pileView(p)
    await tile(view, folder).locator('.cell').click({ button: 'right' })
    await menuOf(p).locator('[data-test="folder-menu-mention"]').click()
    await expect(menuOf(p)).toHaveCount(0)
    // (the box goes — opened again for the next time once it has gone)
    await expect(p.locator('[data-test="pile-box"]')).toHaveCount(0)
  }
  await mention('설비점검')
  await expect(folderChip(p)).toHaveCount(1)
  // (the chip on the page, marked: the same chip — not a new one in its place — after the second time)
  await folderChip(p).evaluate((el) => { el.dataset.fmmMark = 'first' })
  await mention('설비점검')
  await expect(folderChip(p)).toHaveCount(1)
  await expect(folderChip(p)).toHaveAttribute('data-fmm-mark', 'first')
  // another folder takes its place (one folder chip at a time — as a drop does)
  await mention('납품')
  await expect(folderChip(p)).toHaveCount(1)
  await expect(folderChip(p)).toHaveAttribute('data-file', '납품')
  await shot(p, 'f-fmm-05-one-chip-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FMM-06 넓은 PC 1680: 오른쪽 목록의 폴더도 「언급하기」 → 입력창에 폴더 칩', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE)
  await p.goto(`/projects/${PRJ.id}`)
  const list = p.locator('[data-testid="artifact-list"]')
  await expect(list.locator('[data-test="folder-view"]')).toBeVisible({ timeout: 60_000 })
  await tile(list, '설비점검').locator('.cell').click({ button: 'right' })
  const menu = menuOf(p)
  await expect(menu).toHaveAttribute('data-path', '설비점검')
  await expect(menu.locator('[role="menuitem"]')).toHaveText(MENU)
  await menu.locator('[data-test="folder-menu-mention"]').click()
  await expect(menu).toHaveCount(0)
  await expect(folderChip(p)).toHaveAttribute('data-file', '설비점검')
  // (the list beside the chat stays where it is: it does not lie over the composer)
  await expect(list.locator('[data-test="folder-view"]')).toBeVisible()
  await composerInSight(p)
  await expect.poll(() => focusedOnBox(p)).toBe(true)
  await shot(p, 'f-fmm-06-list-chip-1680')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FMM-07 태블릿 가로 1000: 묶음의 파일을 길게 눌러 「언급하기」 → 파일 칩 · @사람과 보내면 든 폴더를 맡긴다', async ({ browser }) => {
  const p = await open(browser, GARAM, TABLET)
  await p.goto(`/projects/${PRJ.id}`)
  const view = await pileView(p)
  await tile(view, '설비점검').locator('.cell').click()
  await tile(view, '설비점검/라인1').locator('.cell').click()
  await expect(view.locator('[data-test="folder-crumb-now"]')).toHaveText('라인1')
  await longPress(p, fileTile(view, '점검표.md'))
  await expect(fileMenu(p)).toBeVisible()
  await fileMenuStartsWithMention(p)
  await inside(p, fileMenu(p))
  await shot(p, 'f-fmm-07-file-menu-tablet-1000')
  await fileMenu(p).locator('[data-test="file-menu-mention"]').click()
  // the menu and the pile's box go; the file's chip — the one a drag puts there — is in the composer, in sight, and no keyboard comes up
  await expect(fileMenu(p)).toHaveCount(0)
  await expect(p.locator('[data-test="pile-box"]')).toHaveCount(0)
  await expect(fileChip(p)).toHaveCount(1)
  await expect(fileChip(p)).toHaveAttribute('data-file', '점검표.md')
  await expect(fileChip(p)).toHaveAttribute('data-state', 'ready')
  await composerInSight(p)
  expect(await focusedOnBox(p)).toBe(false)
  await noSideScroll(p)
  await shot(p, 'f-fmm-07-file-chip-tablet-1000')
  // with a person: the folder the file is in is handed (as with a dragged file — 「끌어 온 「점검표.md」가 든 폴더예요」)
  const input = composer(p)
  await input.click()
  await input.pressSequentially('@정')
  await p.locator(`[data-test="mention-option"][data-user="${HAYUN.id}"]`).first().click()
  await input.pressSequentially('이번 주까지 정리해 주세요')
  await input.press('Enter')
  const sheet = p.locator('[data-test="handover-sheet"]')
  await expect(sheet).toHaveAttribute('data-path', '설비점검/라인1')
  await expect(sheet.locator('[data-test="handover-from-file"]')).toContainText('점검표.md')
  await expect(sheet.locator('[data-test="handover-note"]')).toHaveValue('이번 주까지 정리해 주세요')
  await shot(p, 'f-fmm-07-file-sheet-tablet-1000')
  await sheet.locator('[data-test="handover-cancel"]').click()
  await expect(sheet).toHaveCount(0)
  await expect(fileChip(p)).toHaveCount(1)
  expect((await call(GARAM, 'GET', `/threads/${PRJ.id}/handovers`)).body.handovers || []).toEqual([])
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-FMM-08 PC 1280: 대화의 파일 카드 · 묶음의 같은 파일 · 끌어다 놓기 → 파일 칩은 하나', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK)
  await p.goto(`/projects/${PRJ.id}`)
  // the chat's file card (right-click)
  const card = p.locator('[data-test="file-card"][data-file="README.md"]').first()
  await card.scrollIntoViewIfNeeded()
  await card.locator('button.file').click({ button: 'right' })
  await expect(fileMenu(p)).toBeVisible()
  await fileMenuStartsWithMention(p)
  await shot(p, 'f-fmm-08-card-menu-1280')
  await fileMenu(p).locator('[data-test="file-menu-mention"]').click()
  await expect(fileMenu(p)).toHaveCount(0)
  await expect(fileChip(p)).toHaveCount(1)
  await expect(fileChip(p)).toHaveAttribute('data-file', 'README.md')
  await composerInSight(p)
  await expect.poll(() => focusedOnBox(p)).toBe(true)
  await fileChip(p).evaluate((el) => { el.dataset.fmmMark = 'first' })
  // the same file in the pile (right-click) — the same card: no second chip
  let view = await pileView(p)
  await fileTile(view, 'README.md').click({ button: 'right' })
  await fileMenuStartsWithMention(p)
  await fileMenu(p).locator('[data-test="file-menu-mention"]').click()
  await expect(fileMenu(p)).toHaveCount(0)
  await expect(p.locator('[data-test="pile-box"]')).toHaveCount(0)
  await expect(fileChip(p)).toHaveCount(1)
  await expect(fileChip(p)).toHaveAttribute('data-fmm-mark', 'first')
  // and dragged in as well (the drop's own path): still one
  view = await pileView(p)
  const dt = await p.evaluateHandle(() => new DataTransfer())
  const from = view.locator('[data-test="pile-item"][data-file="README.md"]')
  const to = p.locator('[data-test="chat-composer"]').last()
  await from.dispatchEvent('dragstart', { dataTransfer: dt })
  expect(await dt.evaluate((d) => d.types.length), '끌기가 그 파일을 실었다').toBeGreaterThan(0)
  await to.dispatchEvent('dragenter', { dataTransfer: dt })
  await to.dispatchEvent('dragover', { dataTransfer: dt })
  await to.dispatchEvent('drop', { dataTransfer: dt })
  await from.dispatchEvent('dragend', { dataTransfer: dt }).catch(() => {})
  await p.waitForTimeout(500)
  await expect(fileChip(p)).toHaveCount(1)
  await expect(fileChip(p)).toHaveAttribute('data-fmm-mark', 'first')
  await p.keyboard.press('Escape')
  await calm(p)
  await shot(p, 'f-fmm-08-one-file-chip-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

// change artifact-list-remove (스펙 chat-artifacts 「내 산출물 목록에서 파일을 삭제하고 복원한다」 — 검증 12-25 B2): 이 기기의 내 목록에서 뺀
// 파일도 그 폴더의 파일이다. 뺀 파일의 칩 + @사람이면 그 파일이 든 폴더를 맡기는 창이 열리고, 폴더 칩만이면 AI에게 그 파일까지 묻는다.
// (이 파일의 프로젝트 · 폴더 · 참여자를 그대로 쓴다 — 사진은 change 폴더에)
const ALR_SHOTS = path.join(REPO, 'openspec/changes/artifact-list-remove/e2e')
test('F-ALR-07 PC 1280: 내 목록에서 뺀 파일도 폴더 맡기기 · 폴더로 AI에게 묻기에는 그대로 들어간다', async ({ browser }) => {
  const NAME = '사진목록.md'
  const p = await open(browser, GARAM, DESK)
  await p.goto(`/projects/${PRJ.id}`)
  const into = async (v) => { await tile(v, '설비점검').locator('.cell').click(); await tile(v, '설비점검/라인1').locator('.cell').click(); await expect(v.locator('[data-test="folder-crumb-now"]')).toHaveText('라인1') }
  let view = await pileView(p)
  await into(view)
  await expect(fileTile(view, NAME)).toHaveCount(1)
  await fileTile(view, NAME).click({ button: 'right' })
  await fileMenu(p).locator('[data-test="file-menu-remove"]').click()
  await fileMenu(p).locator('[data-test="file-menu-remove-confirm"]').click()
  await expect(fileMenu(p)).toHaveCount(0)
  // out of my list (after a reload too): 라인1 shows 점검표.md only
  await p.reload()
  view = await pileView(p)
  await into(view)
  await expect(fileTile(view, NAME)).toHaveCount(0)
  await expect(fileTile(view, '점검표.md')).toHaveCount(1)
  fs.mkdirSync(ALR_SHOTS, { recursive: true })
  await calm(p)
  await p.screenshot({ path: path.join(ALR_SHOTS, 'f-alr-07a-folder-without-file-1280.png') })
  await p.keyboard.press('Escape')
  await expect(p.locator('[data-test="pile-box"]')).toHaveCount(0)
  // its card in the chat (a row of the turn's one grouped card, in its folder — opened): 「언급하기」 (the menu offers 복원 there) → the
  // file's chip, @정하윤 → the folder it is in is handed
  const fold = p.locator('[data-test="file-group-folder"][data-dir$="라인1"]').first()
  await fold.scrollIntoViewIfNeeded()
  if ((await fold.getAttribute('aria-expanded')) !== 'true') await fold.click()
  const card = p.locator(`[data-test="file-card"][data-file="${NAME}"]`).first()
  await card.scrollIntoViewIfNeeded()
  await card.locator('button.file').click({ button: 'right' })
  await expect(fileMenu(p).locator('[data-test="file-menu-restore"]')).toBeVisible()
  await fileMenu(p).locator('[data-test="file-menu-mention"]').click()
  await expect(fileChip(p)).toHaveAttribute('data-file', NAME)
  await expect(fileChip(p)).toHaveAttribute('data-state', 'ready')
  const input = composer(p)
  await input.click()
  await input.pressSequentially('@정')
  await p.locator(`[data-test="mention-option"][data-user="${HAYUN.id}"]`).first().click()
  await input.pressSequentially('사진 목록을 정리해 주세요')
  await input.press('Enter')
  const sheet = p.locator('[data-test="handover-sheet"]')
  await expect(sheet).toHaveAttribute('data-path', '설비점검/라인1')
  await expect(sheet.locator('[data-test="handover-from-file"]')).toContainText(NAME)
  await calm(p)
  await p.screenshot({ path: path.join(ALR_SHOTS, 'f-alr-07b-handover-sheet-1280.png') })
  await sheet.locator('[data-test="handover-cancel"]').click()
  await expect(sheet).toHaveCount(0)
  expect((await call(GARAM, 'GET', `/threads/${PRJ.id}/handovers`)).body.handovers || []).toEqual([])
  expect(p.errors).toEqual([])
  // another page of the same browser (the same list on this device; an empty composer): 라인1's chip alone → the AI is asked with both files
  const q = await p.context().newPage()
  q.errors = []
  q.on('pageerror', (e) => q.errors.push(String(e?.message || e)))
  await q.goto(`/projects/${PRJ.id}`)
  view = await pileView(q)
  await tile(view, '설비점검').locator('.cell').click()
  await tile(view, '설비점검/라인1').locator('.cell').click({ button: 'right' })
  await menuOf(q).locator('[data-test="folder-menu-mention"]').click()
  await expect(folderChip(q)).toHaveAttribute('data-file', '설비점검/라인1')
  await expect(fileChip(q)).toHaveCount(0)
  const box = composer(q)
  await box.fill('라인1 자료를 요약해 주세요')
  await box.press('Enter')
  const sent = q.locator('[data-test="sent-refs"]').last()
  await expect(sent).toBeVisible({ timeout: 60_000 })
  await expect(sent.locator('[data-test="sent-ref"]')).toHaveCount(2)
  expect((await sent.locator('[data-test="sent-ref"]').evaluateAll((els) => els.map((e) => e.dataset.file))).sort()).toEqual([NAME, '점검표.md'].sort())
  await calm(q)
  await q.screenshot({ path: path.join(ALR_SHOTS, 'f-alr-07c-asked-with-folder-1280.png') })
  // (asking about it did not put it back in my list)
  expect(await q.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('pgl-artifacts-removed:')).length)).toBe(1)
  expect(q.errors).toEqual([])
  await p.context().close()
})
