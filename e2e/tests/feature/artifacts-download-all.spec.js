// 산출물 「모두 내려받기」(zip) — 상자 머리의 「모두 공유」 옆 · 더미를 길게 누르기 · 오른쪽 클릭 메뉴 · 오른쪽 목록, 그리고 파일 메뉴 · 폴더 메뉴의
// 「내려받기」(변경 openspec/changes/artifacts-download-all, 스펙 specs/chat-artifacts 「산출물을 한꺼번에 zip 하나로 내려받는다」 · 「파일 메뉴와 폴더
// 메뉴의 「내려받기」」). 2026-12-10 휴대폰 녹화: 「전체를 zip으로 다운로드 받는 기능이 필요해요 … 길게 눌렀을 때도 … 모두 공유 옆에 다운로드 받기」.
//   F-ADA-01 휴대폰 390(밝은 · 밤): 상자 머리의 「모두 내려받기」 → 「가나정밀 설비 점검 산출물.zip」 · 파일 6개 경로 · 한글 이름(UTF-8 표시) · 내용
//   F-ADA-02 휴대폰 390: 접힌 더미를 길게 누르기 → 더미 메뉴(펼치기 · 모두 공유 · 모두 내려받기) → 「모두 내려받기」 · 알림 줄, 「펼치기」 · 「모두 공유」
//   F-ADA-03 PC 1280 밤: 더미 오른쪽 클릭 · Shift+F10 → 같은 메뉴(초점) → 「모두 내려받기」, 넓은 1680 의 오른쪽 목록 「모두 내려받기」
//   F-ADA-04 휴대폰 390: 폴더 메뉴 「내려받기」 → 「설비점검.zip」(그 폴더 3개만) · 파일 메뉴 「내려받기」 → README.md, PC 1280 채팅 카드 오른쪽 클릭 → 「내려받기」
//   F-ADA-05 HTTP: 참여자가 아닌 사람은 404 · 저장소에서 사라진 카드는 빼고 「1개는 읽지 못해 뺐어요 · 지난주 메모.md」
//   F-ADA-06 휴대폰 390: 묶음 한도(이 스택은 PRO_ARTIFACTS_ZIP_MAX_MB=1 — 예전 길은 PRO_KEPT_FILE_MAX_MB=1)를 넘는 영상 → zip 없이 까닭
// (2026-12-10 download-all-large-fix: 「모두 내려받기」는 서버가 임시 zip 을 만들고 브라우저가 서명 주소로 받는다 — 결과 글 「내려받기를 시작했어요」,
//  바쁨은 POST /api/artifacts/zip/jobs 의 409. 예전 길 POST /api/artifacts/zip 의 HTTP 확인은 그대로 둔다)
//   F-ADA-07 PC 1280: 서버가 바쁘면(409 busy — 화면 시험은 첫 두 요청의 답을 네트워크에서 바꿔 흉내) 「차례를 기다리는 중…」 뒤 이어서 받는다
// 자기 스택(lib/localStack.js: 회사 artifacts-download-all 의 BFF + Vite — 8850~ · 5250~ 의 빈 곳)을 띄우고 지운다. 가짜 모델 · 가짜 deepagents 는 이
// 파일이 빈 포트에 띄운다(folder-menu-mention.spec.js 와 같은 방법). 사람 · 회사는 지어낸 것이다(윤가람 · 정하윤 · 문태오, 가나정밀).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/artifacts-download-all.spec.js
import { test, expect as baseExpect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial', timeout: 600_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
const JSZip = createRequire(path.join(REPO, 'server/package.json'))('jszip')
const SHOTS = path.join(REPO, 'openspec/specs/chat-artifacts/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const WIDE = { viewport: { width: 1680, height: 900 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'artifacts-download-all'
const TITLE = '가나정밀 설비 점검'
const ZIPNAME = `${TITLE} 산출물.zip`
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
// a small real PNG (2×2, red) — a picture among the documents
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAIAAAACCAIAAAD91JpzAAAAFklEQVR4nGP8z8DAwMDAxMDAwMDAAAANHQEDasKb6QAAAABJRU5ErkJggg==', 'base64')
const FILES = {
  '설비점검/라인1/점검표.md': '# 라인1 점검표\n\n- 프레스 유압 확인\n',
  '설비점검/라인1/사진목록.md': '# 라인1 사진\n\n1. 유압 게이지\n',
  '설비점검/라인2/점검표.md': '# 라인2 점검표\n\n- 컨베이어 벨트 장력\n',
  '납품/견적서.md': '# 견적서\n\n| 항목 | 금액 |\n|---|---|\n| 점검 2회 | 120만 원 |\n',
  'README.md': '# 가나정밀 설비 점검\n',
  '현장 사진.png': PNG,
}
async function runAgent(body, res) {
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const conv = body.conversation_id || `ada-${Date.now().toString(36)}`
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  const msg = String(body.message || '')
  const container = /(\/workspace\/\.bpmn\/[^\s'"]+\/folders\/[^\s'")]+)/.exec(msg)?.[1]
  const local = container && path.join(WORKSPACE, container.slice('/workspace/'.length))
  let answer = '알겠어요.'
  if (local && msg.split('\n')[0].includes('점검 자료 만들어')) {
    say({ type: 'tool_start', tool: 'write_file', input: { file_path: container } })
    for (const [rel, data] of Object.entries(FILES)) { fs.mkdirSync(path.dirname(path.join(local, rel)), { recursive: true }); fs.writeFileSync(path.join(local, rel), data) }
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
let S, GARAM, HAYUN, TAEO, PRJ
const extra = []   // cards this file added (F-ADA-05 · 06) — removed after each
async function call(who, method, p, body, { raw = false } = {}) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method, headers: { Authorization: `Bearer ${who.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  if (raw) return r
  const t = await r.text()
  let j = t
  try { j = JSON.parse(t) } catch { /* text or a stream */ }
  return { status: r.status, body: j }
}
const fileIds = async () => (await S.q(`select id from pro_messages where thread_id=$1 and kind='file' order by created_at`, [PRJ.id])).map((r) => r.id)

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
  S = await startStack({ tenant: TENANT, apiFrom: 8850, webFrom: 5250, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${port}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${port}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    // (a file's limit small enough to pass with a 2 MB video — F-ADA-06; every other file here is a few bytes)
    PRO_KEPT_FILE_MAX_MB: '1', PRO_ARTIFACTS_ZIP_MAX_MB: '1',
  } })
  console.log(`[artifacts-download-all] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  GARAM = await again(() => S.person(`pro-ada-${TENANT}-owner@uengine.org`, '윤가람'))
  HAYUN = await again(() => S.person(`pro-ada-${TENANT}-hayun@uengine.org`, '정하윤'))
  TAEO = await again(() => S.person(`pro-ada-${TENANT}-taeo@uengine.org`, '문태오'))
  for (const p of [GARAM, HAYUN, TAEO]) await again(() => S.join(p))
  PRJ = (await call(GARAM, 'POST', '/threads', { text: TITLE })).body
  await S.q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [PRJ.id, HAYUN.id, GARAM.id, TENANT])
  const first = await call(GARAM, 'POST', `/threads/${PRJ.id}/messages`, { text: '가나정밀 점검 자료 만들어 줘' })
  expect(first.status).toBe(200)
  await expect.poll(async () => (await fileIds()).length, { timeout: 90_000 }).toBe(Object.keys(FILES).length)
  const w = await open(browser, GARAM, DESK)
  await w.goto(`/projects/${PRJ.id}`, { timeout: 300_000 })
  await w.locator('[data-test="chat-composer"]').first().waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
})
test.afterEach(async () => {
  while (extra.length) await S.q('delete from pro_messages where id=$1', [extra.pop()]).catch(() => {})
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  const keys = (await S.q(`select name from storage.objects where bucket_id='files' and (starts_with(name, $1) or starts_with(name, $2))`, [`skills/${TENANT}/`, `e2e-${TENANT}/`]).catch(() => [])).map((r) => r.name)
  if (keys.length) { admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin; await admin.storage.from('files').remove(keys).catch(() => {}) }
  fs.rmSync(WORKSPACE, { recursive: true, force: true })
  for (const p of [GARAM, HAYUN, TAEO].filter(Boolean)) {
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

async function open(browser, who, opts, { theme = 'light', view = 'folders' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, acceptDownloads: true })
  await ctx.addInitScript(([s, th, v]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    localStorage.setItem('pgl-artifact-view', v)
  }, [JSON.stringify(who.session), theme, view])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
const inside = async (p, loc) => { const b = await loc.boundingBox(); const w = await p.evaluate(() => window.innerWidth); expect(b.x).toBeGreaterThanOrEqual(-1); expect(b.x + b.width).toBeLessThanOrEqual(w + 1) }
const insideOf = async (loc, box) => { const a = await loc.boundingBox(); const b = await box.boundingBox(); expect(a.x).toBeGreaterThanOrEqual(b.x - 1); expect(a.x + a.width).toBeLessThanOrEqual(b.x + b.width + 1) }
const pileMenu = (p) => p.locator('[data-test="pile-menu"]')
const fileMenu = (p) => p.locator('[data-test="file-menu"]')
const folderMenu = (p) => p.locator('[data-test="folder-menu"]')
async function pileBox(p) {
  await calm(p)
  const box = p.locator('[data-test="pile-box"]')
  if (!(await box.isVisible())) await p.locator('[data-test="pile"]').click({ force: true, timeout: 60_000 })
  await expect(box).toBeVisible({ timeout: 60_000 })
  return box
}
async function longPress(p, el, ms = 700) {
  // (the closed pile bobs for ever — never 「stable」 to Playwright: brought into view by the page itself)
  await el.evaluate((e) => e.scrollIntoView({ block: 'nearest' }))
  await calm(p)
  const b = await el.boundingBox()
  const x = b.x + Math.min(b.width / 2, 60), y = b.y + b.height / 2
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await p.waitForTimeout(ms)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach().catch(() => {})
}
// the zip's entries as written (the local headers): its names and whether each says UTF-8 (general purpose bit 11)
function headers(buf) {
  const out = []
  for (let i = 0; i + 30 <= buf.length; i++) {
    if (buf.readUInt32LE(i) !== 0x04034b50) continue
    const flags = buf.readUInt16LE(i + 6), n = buf.readUInt16LE(i + 26)
    const raw = buf.subarray(i + 30, i + 30 + n)
    out.push({ name: raw.toString('utf8'), utf8: !!(flags & 0x0800), ascii: raw.every((c) => c < 0x80) })
    i += 29 + n
  }
  return out
}
// a download: saved by the browser (no new window), under its name — opened and read
async function zipOf(dl) {
  const file = await dl.path()
  const buf = fs.readFileSync(file)
  const z = await JSZip.loadAsync(buf)
  const files = Object.values(z.files).filter((f) => !f.dir)
  const out = {}
  for (const f of files) out[f.name] = await f.async('nodebuffer')
  return { name: dl.suggestedFilename(), files: out, headers: headers(buf).filter((h) => !h.name.endsWith('/')) }
}
// the zip holds exactly these files, as the project's folder has them (paths, names in 한글, contents) — every non-ASCII name says UTF-8
function same(zip, want) {
  expect(Object.keys(zip.files).sort()).toEqual(Object.keys(want).map((k) => k.normalize('NFC')).sort())
  for (const [rel, data] of Object.entries(want)) expect(Buffer.compare(zip.files[rel.normalize('NFC')], Buffer.from(data)), rel).toBe(0)
  for (const h of zip.headers) if (!h.ascii) expect(h.utf8, `UTF-8 이름 표시 · ${h.name}`).toBe(true)
}
const pickFolder = (dir) => Object.fromEntries(Object.entries(FILES).filter(([k]) => k.startsWith(`${dir}/`)))

test('F-ADA-01 휴대폰 390(밝은 · 밤): 상자 머리 「모두 공유」 옆 「모두 내려받기」 → 프로젝트 산출물 전체 zip', async ({ browser }) => {
  for (const theme of ['light', 'dark']) {
    const p = await open(browser, GARAM, PHONE, { theme })
    await p.goto(`/projects/${PRJ.id}`)
    const box = await pileBox(p)
    const cap = box.locator('[data-test="pile-outputs"]')
    await expect(cap).toContainText('이 프로젝트의 산출물 6개')
    const all = cap.locator('[data-test="pile-download-all"]')
    await expect(all).toBeVisible()
    await expect(all).toContainText('모두 내려받기')
    await expect(cap.locator('[data-test="pile-share-all"]')).toBeVisible()
    // (the head row stays one row inside the box: both buttons beside the caption, nothing past the box's edge)
    await insideOf(all, box)
    await insideOf(cap.locator('[data-test="pile-share-all"]'), box)
    await noSideScroll(p)
    await shot(p, `f-ada-01-head-phone-390-${theme}`)
    const [dl] = await Promise.all([p.waitForEvent('download'), all.click()])
    const zip = await zipOf(dl)
    expect(zip.name).toBe(ZIPNAME)
    same(zip, FILES)
    await expect(box.locator('[data-test="pile-dl-note"], [data-test="pile-download-all"]').first()).toBeVisible()
    await expect(p.locator('[data-test="pile-dl-note"]')).toContainText('내려받기를 시작했어요')
    await expect(p.locator('[data-test="pile-dl-note"]')).toContainText('파일 6개')
    await shot(p, `f-ada-01-done-phone-390-${theme}`)
    // (no new window: the page is the only one)
    expect(p.context().pages().length).toBe(1)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-ADA-02 휴대폰 390: 접힌 더미를 길게 눌러 더미 메뉴 → 「모두 내려받기」 · 「펼치기」 · 「모두 공유」', async ({ browser }) => {
  const p = await open(browser, GARAM, PHONE)
  await p.goto(`/projects/${PRJ.id}`)
  const pile = p.locator('[data-test="pile"]')
  await expect(pile).toBeVisible({ timeout: 60_000 })
  await longPress(p, pile)
  const menu = pileMenu(p)
  await expect(menu).toBeVisible()
  // (held: the menu, not the box)
  await expect(p.locator('[data-test="pile-box"]')).toHaveCount(0)
  await expect(menu.locator('[role="menuitem"]')).toHaveText([/펼치기/, /모두 공유/, /모두 내려받기/])
  for (const it of await menu.locator('[role="menuitem"]').all()) await inside(p, it)
  await noSideScroll(p)
  await shot(p, 'f-ada-02-pile-menu-phone-390')
  const [dl] = await Promise.all([p.waitForEvent('download'), menu.locator('[data-test="pile-menu-download"]').click()])
  await expect(menu).toHaveCount(0)
  same(await zipOf(dl), FILES)
  const note = p.locator('[data-test="pile-dl-note"]')
  await expect(note).toContainText('내려받기를 시작했어요')
  await inside(p, note)
  await shot(p, 'f-ada-02-note-phone-390')
  // 펼치기 → the box; 모두 공유 → the share picker with the six
  await longPress(p, pile)
  await menu.locator('[data-test="pile-menu-open"]').click()
  await expect(p.locator('[data-test="pile-box"]')).toBeVisible()
  await p.keyboard.press('Escape')
  await expect(p.locator('[data-test="pile-box"]')).toHaveCount(0)
  await longPress(p, pile)
  await menu.locator('[data-test="pile-menu-share"]').click()
  const share = p.getByRole('dialog', { name: '팀원에게 공유' })
  await expect(share).toBeVisible()
  await expect(share.locator('p.files')).toContainText('README.md')
  // (the picker stays inside a phone's screen however many files it names — it once grew past the right edge)
  await inside(p, share)
  await noSideScroll(p)
  await shot(p, 'f-ada-02-share-all-phone-390')
  await share.getByRole('button', { name: '닫기' }).click()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-ADA-03 PC 1280 밤: 더미 오른쪽 클릭 · Shift+F10 → 「모두 내려받기」, 1680 오른쪽 목록의 「모두 내려받기」', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK, { theme: 'dark' })
  await p.goto(`/projects/${PRJ.id}`)
  const pile = p.locator('[data-test="pile"]')
  await expect(pile).toBeVisible({ timeout: 60_000 })
  await calm(p)
  await pile.click({ button: 'right', force: true })
  const menu = pileMenu(p)
  await expect(menu).toBeVisible()
  await expect(menu.locator('[role="menuitem"]')).toHaveText([/펼치기/, /모두 공유/, /모두 내려받기/])
  await shot(p, 'f-ada-03-pile-menu-dark-1280')
  await p.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  // the keyboard: focus on the pile, Shift+F10 → the first item has the focus; Esc → back on the pile
  await pile.focus()
  await p.keyboard.press('Shift+F10')
  await expect(menu).toBeVisible()
  await expect(menu.locator('[data-test="pile-menu-open"]')).toBeFocused()
  await p.keyboard.press('Escape')
  await expect(menu).toHaveCount(0)
  await expect(pile).toBeFocused()
  // (after Shift+F10 the page swallows the next browser menu request for a second — holdMenu.js quiet: Windows sends one after the key)
  await p.waitForTimeout(1200)
  await pile.click({ button: 'right', force: true })
  const [dl] = await Promise.all([p.waitForEvent('download'), menu.locator('[data-test="pile-menu-download"]').click()])
  const zip = await zipOf(dl)
  expect(zip.name).toBe(ZIPNAME)
  same(zip, FILES)
  await expect(p.locator('[data-test="pile-dl-note"]')).toContainText('파일 6개')
  await shot(p, 'f-ada-03-note-dark-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
  // the wide page: the files' list in the right column — its 「산출물 6」 head
  const w = await open(browser, GARAM, WIDE)
  await w.goto(`/projects/${PRJ.id}`)
  const list = w.locator('[data-testid="artifact-list"]')
  await expect(list).toBeVisible({ timeout: 60_000 })
  const btn = list.locator('[data-testid="artifact-download-all"]')
  await expect(btn).toBeVisible()
  await shot(w, 'f-ada-03-list-1680')
  const [dl2] = await Promise.all([w.waitForEvent('download'), btn.click()])
  same(await zipOf(dl2), FILES)
  await expect(list.locator('[data-testid="artifact-dl-note"]')).toContainText('내려받기를 시작했어요')
  await shot(w, 'f-ada-03-list-done-1680')
  expect(w.errors).toEqual([])
  await w.context().close()
})

test('F-ADA-04 휴대폰 390: 폴더 메뉴 「내려받기」 → 그 폴더 zip, 파일 메뉴 「내려받기」 → 그 파일 · PC 1280 채팅 카드', async ({ browser }) => {
  const p = await open(browser, GARAM, PHONE)
  await p.goto(`/projects/${PRJ.id}`)
  const box = await pileBox(p)
  const view = box.locator('[data-test="folder-view"]')
  await expect(view).toBeVisible()
  await longPress(p, view.locator('[data-test="folder-tile"][data-path="설비점검"] button.cell'))
  const fm = folderMenu(p)
  await expect(fm).toBeVisible()
  await expect(fm.locator('[role="menuitem"]')).toHaveText([/열기/, /언급하기/, /이 폴더 맡기기/, /팀원에게 공유/, /내려받기/])
  await expect(fm.locator('[data-test="folder-menu-download"]')).toContainText('파일 3개')
  await shot(p, 'f-ada-04-folder-menu-phone-390')
  const [dl] = await Promise.all([p.waitForEvent('download'), fm.locator('[data-test="folder-menu-download"]').click()])
  const zip = await zipOf(dl)
  expect(zip.name).toBe('설비점검.zip')
  same(zip, pickFolder('설비점검'))
  await expect(fm).toHaveCount(0)
  // a file's menu: 열기 · 언급하기 · 팀원에게 공유 · 내려받기
  const box2 = await pileBox(p)
  await longPress(p, box2.locator('[data-test="folder-file"][data-file="README.md"]'))
  const menu = fileMenu(p)
  await expect(menu).toBeVisible()
  const names = await menu.locator('[role="menuitem"]').allInnerTexts()
  expect(names.slice(0, 4).map((t) => t.split('\n')[0].trim())).toEqual(['열기', '언급하기', '팀원에게 공유', '내려받기'])
  await shot(p, 'f-ada-04-file-menu-phone-390')
  const [one] = await Promise.all([p.waitForEvent('download'), menu.locator('[data-test="file-menu-download"]').click()])
  expect(one.suggestedFilename()).toBe('README.md')
  expect(fs.readFileSync(await one.path(), 'utf8')).toBe(FILES['README.md'])
  await expect(menu).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
  // PC: the chat's file card, right-clicked
  const d = await open(browser, GARAM, DESK)
  await d.goto(`/projects/${PRJ.id}`)
  const card = d.locator('[data-test="file-card"][data-file="현장 사진.png"]').first()
  await card.scrollIntoViewIfNeeded()
  await card.locator('button.file').click({ button: 'right' })
  const cm = fileMenu(d)
  await expect(cm.locator('[data-test="file-menu-download"]')).toBeVisible()
  await shot(d, 'f-ada-04-card-menu-1280')
  const [pic] = await Promise.all([d.waitForEvent('download'), cm.locator('[data-test="file-menu-download"]').click()])
  expect(pic.suggestedFilename()).toBe('현장 사진.png')
  expect(Buffer.compare(fs.readFileSync(await pic.path()), PNG)).toBe(0)
  expect(d.errors).toEqual([])
  await d.context().close()
})

test('F-ADA-05 HTTP · 휴대폰: 참여자가 아닌 사람은 404, 저장소에서 사라진 카드는 빼고 알린다', async ({ browser }) => {
  const ids = await fileIds()
  // 문태오 — not of the project: nothing of it is his to download (the job · the page before the job's way)
  expect((await call(TAEO, 'POST', '/artifacts/zip/jobs', { ids, name: 'x' })).status).toBe(404)
  const no = await call(TAEO, 'POST', '/artifacts/zip', { ids, name: 'x' })
  expect(no.status).toBe(404)
  // 정하윤 — a member: the same six, as 윤가람 gets them
  const ok = await call(HAYUN, 'POST', '/artifacts/zip', { ids, name: TITLE }, { raw: true })
  expect(ok.status).toBe(200)
  expect(ok.headers.get('content-type')).toContain('application/zip')
  expect(ok.headers.get('x-zip-count')).toBe('6')
  const buf = Buffer.from(await ok.arrayBuffer())
  const z = await JSZip.loadAsync(buf)
  expect(Object.values(z.files).filter((f) => !f.dir).length).toBe(6)
  // a card whose copy went from storage (its object is not there)
  const cfg = (await import(path.join(REPO, 'server/config.js'))).config
  const [gone] = await S.q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'agent','file',$2) returning id`,
    [PRJ.id, { name: '지난주 메모.md', url: `${cfg.supabaseUrl}/storage/v1/object/public/files/e2e-${TENANT}/none/지난주 메모.md`, ext: 'md' }])
  extra.push(gone.id)
  const part = await call(GARAM, 'POST', '/artifacts/zip', { ids: [...ids, gone.id], name: TITLE }, { raw: true })
  expect(part.status).toBe(200)
  expect(part.headers.get('x-zip-count')).toBe('6')
  expect(part.headers.get('x-zip-skipped')).toBe('1')
  await part.arrayBuffer()
  // the job says which one it left out
  const job = await call(GARAM, 'POST', '/artifacts/zip/jobs', { ids: [...ids, gone.id], name: TITLE })
  expect(job.status).toBe(202)
  let st
  await expect.poll(async () => (st = (await call(GARAM, 'GET', `/artifacts/zip/jobs/${job.body.id}`)).body).state, { timeout: 60_000 }).toBe('ready')
  expect(st.count).toBe(6)
  expect(st.skipped).toBe(1)
  expect(st.skippedNames).toEqual(['지난주 메모.md'])
  // the page says so
  const p = await open(browser, GARAM, PHONE)
  await p.goto(`/projects/${PRJ.id}`)
  const box = await pileBox(p)
  await expect(box.locator('[data-test="pile-outputs"]')).toContainText('7개')
  const [dl] = await Promise.all([p.waitForEvent('download'), box.locator('[data-test="pile-download-all"]').click()])
  same(await zipOf(dl), FILES)
  await expect(p.locator('[data-test="pile-dl-note"]')).toContainText('1개는 읽지 못해 뺐어요 · 지난주 메모.md')
  await shot(p, 'f-ada-05-skipped-phone-390')
  await p.context().close()
})

test('F-ADA-06 휴대폰 390: 한도를 넘는 파일이 있으면 zip 없이 까닭', async ({ browser }) => {
  admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin
  const key = `e2e-${TENANT}/big/video.mp4`
  const { error } = await admin.storage.from('files').upload(key, Buffer.alloc(2 * 1024 * 1024, 7), { upsert: true, contentType: 'video/mp4' })
  expect(error).toBeNull()
  const cfg = (await import(path.join(REPO, 'server/config.js'))).config
  const [big] = await S.q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'agent','file',$2) returning id`,
    [PRJ.id, { name: '현장 영상.mp4', url: `${cfg.supabaseUrl}/storage/v1/object/public/files/${key}`, ext: 'mp4' }])
  extra.push(big.id)
  const r = await call(GARAM, 'POST', '/artifacts/zip', { ids: [...(await fileIds())], name: TITLE })
  expect(r.status).toBe(413)
  expect(r.body.why).toBe('too-big')
  expect(r.body.error).toContain('현장 영상.mp4')
  const p = await open(browser, GARAM, PHONE)
  await p.goto(`/projects/${PRJ.id}`)
  const box = await pileBox(p)
  let downloaded = false
  p.on('download', () => { downloaded = true })
  await box.locator('[data-test="pile-download-all"]').click()
  const note = p.locator('[data-test="pile-dl-note"]')
  await expect(note).toContainText('현장 영상.mp4')
  await expect(note).toContainText('1 MB')
  await inside(p, note)
  await shot(p, 'f-ada-06-too-big-phone-390')
  expect(downloaded).toBe(false)
  await p.context().close()
})

test('F-ADA-07 PC 1280: 서버가 바쁘면 「차례를 기다리는 중…」 뒤 이어서 받는다', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK)
  await p.goto(`/projects/${PRJ.id}`)
  const box = await pileBox(p)
  // (the server's own 409 busy · mine · queue are in server/test/artifactsZipJobs.test.js; here the first two answers are 409 busy at the network)
  let n = 0
  await p.route('**/api/artifacts/zip/jobs', async (r) => {
    if (n++ < 2) return r.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: '지금 다른 내려받기 파일을 만들고 있어요. 잠시 후 다시 시도해 주세요.', why: 'busy' }) })
    return r.continue()
  })
  const btn = box.locator('[data-test="pile-download-all"]')
  const dlp = p.waitForEvent('download', { timeout: 60_000 })
  await btn.click()
  await expect(p.locator('[data-test="pile-dl-note"]')).toContainText('차례를 기다리는 중')
  await shot(p, 'f-ada-07-waiting-1280')
  same(await zipOf(await dlp), FILES)
  expect(n).toBe(3)
  await expect(p.locator('[data-test="pile-dl-note"]')).toContainText('내려받기를 시작했어요')
  await p.context().close()
})
