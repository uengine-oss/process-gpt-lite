// 산출물을 폴더로 보기 · 하위 폴더 맡기기 — 주인이 폴더 하나를 참여자에게 맡기고, 받은 사람은 프로젝트 전체를 참고로 읽으며 그 폴더만 고쳐
// 돌려준다(변경 openspec/changes/project-folder-view-handover, 스펙 specs/chat-artifacts · specs/project-room, 서버 lib/projectHandovers.js ·
// lib/projectForks.js · folders/threadFolders.js, 화면 FolderView.vue · FolderMenu.vue · HandoverSheet.vue · ForkBar.vue · ForkReviewSheet.vue · Message.vue).
//   F-PFH-E01 PC 1280: 한서윤(주인)이 산출물 더미에서 폴더로 들어가고(경로 막대) · 「starter」의 ⋯ → 「이 폴더 맡기기」 → 문태오 · 부탁 한 줄 →
//             방에 맡기기 카드 · 폴더 타일에 「문태오 · 맡김」
//   F-PFH-E02 휴대폰 390: 문태오가 카드의 「받기」 → 하위 방(막대에 「맡은 폴더 · 교육자료/starter/」) · 산출물 더미는 그 폴더에서 열리고
//             프로젝트의 README.md 가 보인다 → 「README 고쳐 줘」: 작업 폴더엔 프로젝트 전체(CLAUDE.md 도) · 밖에서 바꾼 CLAUDE.md 는 담지 않음
//   F-PFH-E03 PC 1280 밤: 작업본 밖이 바뀌어 있으면(작업실 · PC 에서) 막대의 다음 일은 「범위 밖 변경 되돌리기」 · 병합 요청 창에 밖의 파일과
//             되돌리기 → 되돌린 뒤 병합 요청
//   F-PFH-E04 휴대폰 390 밤: 한서윤이 요청 카드의 「검토」 → 「병합」 → 프로젝트 폴더엔 맡은 폴더의 변경만 · 맡김 표시가 사라진다
//   F-PFH-E05 넓은 PC 1680: 오른쪽 목록도 폴더로 · 「최근 순으로 보기」는 다시 열어도 그대로 · 「폴더로 보기」로 돌아온다
// 자기 스택(lib/localStack.js: 회사 project-folder-ui 의 BFF + Vite — 8790~8799 · 5190~5199 의 빈 곳)을 띄우고 지운다. 가짜 모델 · 가짜 deepagents 는
// 이 파일이 빈 포트에 띄운다(project-fork-thread.spec.js 와 같은 방법). 사람 · 회사는 지어낸 것이다(한서윤 · 문태오 · 윤하람, 가람컨설팅).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-folder-handover.spec.js
import { test, expect as baseExpect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial', timeout: 600_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
const SHOTS = path.join(REPO, 'openspec/specs/project-room/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
// (wide enough for the files' list in the right column beside the chat and the left panel — 1280 has the pile by the composer)
const WIDE = { viewport: { width: 1680, height: 900 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'project-folder-ui'
const TITLE = '가람컨설팅 교육 과정'
const RULES = '# 프로젝트 규칙\n\n- 문서는 한국어로 쓴다\n'
const README = '# 실습 시작하기\n\n1. 저장소를 받는다\n'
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

// ---- the fake deepagents: writes in the turn's working folder (the project's, or a working copy's) and leaves it in the room's storage ----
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
const agent = { bodies: [], seen: {} }
// (each file written is told as deepagents tells one — file_artifact — so the turn makes its card)
let wrote = []
const write = (d, rel, text) => { fs.mkdirSync(path.dirname(path.join(d, rel)), { recursive: true }); fs.writeFileSync(path.join(d, rel), text); wrote.push(rel) }
// what each request does in the working folder, by the person's words (the first line of the message — the server's notes follow it)
const WORK = [
  ['교육 자료 만들어', '교육 자료를 폴더로 나눠 만들었어요.', (d) => {
    write(d, 'CLAUDE.md', RULES)
    write(d, '교육자료/starter/README.md', README)
    write(d, '교육자료/starter/실습안내.md', '# 실습 안내\n\n- 1일차: 환경 준비\n')
    write(d, '교육자료/docs/목차.md', '# 목차\n\n1. 소개\n2. 실습\n')
    write(d, '견적서.md', '# 견적서\n\n| 항목 | 금액 |\n|---|---|\n| 교육 2일 | 800만 원 |\n')
  }],
  // (the handed folder's sub-room: it reads the project's rules — the whole project is there — and also touches them, outside its folder)
  ['README 고쳐', 'README에 SSO 설정 단계를 넣었어요.', (d) => {
    agent.seen.readme = { rules: fs.existsSync(path.join(d, 'CLAUDE.md')), docs: fs.existsSync(path.join(d, '교육자료/docs/목차.md')) }
    write(d, '교육자료/starter/README.md', `${README}2. SSO 설정을 켠다\n`)
    write(d, 'CLAUDE.md', `${RULES}- 실습 자료는 starter 에 둔다\n`)
  }],
]
async function runAgent(body, res) {
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const conv = body.conversation_id || `pfh-${Date.now().toString(36)}`
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  const msg = String(body.message || '')
  const first = msg.split('\n')[0]
  const container = /(\/workspace\/\.bpmn\/[^\s'"]+\/folders\/[^\s'")]+)/.exec(msg)?.[1]
  const local = container && path.join(WORKSPACE, container.slice('/workspace/'.length))
  const job = WORK.find(([w]) => first.includes(w))
  let answer = '알겠어요.'
  if (local && job) {
    say({ type: 'tool_start', tool: 'write_file', input: { file_path: container } })
    wrote = []
    fs.mkdirSync(local, { recursive: true }); job[2](local); answer = job[1]; await uploadRoom(container, local)
    say({ type: 'tool_end', tool: 'write_file', output: 'ok' })
    for (const rel of wrote) say({ type: 'file_artifact', name: rel.split('/').pop(), path: `${container}/${rel}`, ext: rel.split('.').pop() })
  }
  say({ type: 'token', content: answer })
  say({ type: 'done', content: answer })
  res.end()
}

let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let S, SEO, TAEO, HARAM, PRJ, REPO_DIR
const enc = encodeURIComponent
async function call(who, method, p, body) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method, headers: { Authorization: `Bearer ${who.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text()
  let j = t
  try { j = JSON.parse(t) } catch { /* text or a stream */ }
  return { status: r.status, body: j }
}
const git = (...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
// the project folder's main, as git has it (null: not there)
const onMain = (file) => { try { return git('-C', REPO_DIR, 'show', `main:${file}`) } catch { return null } }
const forksOf = async () => (await call(SEO, 'GET', `/threads/${PRJ.id}/forks`)).body.forks || []
const handed = async () => (await call(SEO, 'GET', `/threads/${PRJ.id}/handovers`)).body.handovers || []

test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const port = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (/\/chat\/completions$/.test(req.url)) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(answerLlm(b))) }
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    agent.bodies.push(b)
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    runAgent(b, res).catch((e) => { console.warn('[fake agent]', e.message); res.end() })
  }))
  S = await startStack({ tenant: TENANT, apiFrom: 8790, webFrom: 5190, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${port}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${port}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
  } })
  if (S.apiPort > 8799 || S.webPort > 5199) throw new Error(`no free port in 8790~8799 · 5190~5199 (got ${S.apiPort} · ${S.webPort})`)
  console.log(`[project-folder] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  SEO = await again(() => S.person(`pro-pfh-${TENANT}-owner@uengine.org`, '한서윤'))
  TAEO = await again(() => S.person(`pro-pfh-${TENANT}-taeo@uengine.org`, '문태오'))
  HARAM = await again(() => S.person(`pro-pfh-${TENANT}-haram@uengine.org`, '윤하람'))
  for (const p of [SEO, TAEO, HARAM]) await again(() => S.join(p))
  // the project (its own folder), its two members, and its first turn: the course's files, in folders, in the project folder
  PRJ = (await call(SEO, 'POST', '/threads', { text: TITLE })).body
  for (const m of [TAEO, HARAM]) await S.q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [PRJ.id, m.id, SEO.id, TENANT])
  const first = await call(SEO, 'POST', `/threads/${PRJ.id}/messages`, { text: '가람컨설팅 교육 자료 만들어 줘' })
  expect(first.status).toBe(200)
  ;[{ repo_path: REPO_DIR }] = await S.q(`select repo_path from pro_folders where tenant_id=$1 and settings->>'project'=$2`, [TENANT, String(PRJ.id)])
  await expect.poll(() => onMain('교육자료/starter/README.md'), { timeout: 60_000 }).toBe(README)
  // (the turn's file cards — the folder view is made of them)
  await expect.poll(async () => (await S.q(`select count(*)::int n from pro_messages where thread_id=$1 and kind='file'`, [PRJ.id]))[0].n, { timeout: 60_000 }).toBe(5)
  // (warm the app once: the first compile is slow on a busy Mac)
  const w = await open(browser, SEO, DESK)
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
  for (const p of [SEO, TAEO, HARAM].filter(Boolean)) {
    await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
    await S.q(`delete from context_threads where tenant_id=$1 and (user_id=$2 or user_id like $3)`, [TENANT, p.id, `${p.id}/project/%`]).catch(() => {})
    await S.q('delete from pro_profile where user_id=$1', [p.id]).catch(() => {})
  }
  await S.q('delete from chats where id in (select id from chat_rooms where tenant_id=$1)', [TENANT]).catch(() => {})
  await S.q('delete from chat_rooms where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

async function open(browser, who, opts, { theme = 'light', view = null } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th, v]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    if (v && !sessionStorage.getItem('pfh-view-set')) { localStorage.setItem('pgl-artifact-view', v); sessionStorage.setItem('pfh-view-set', '1') }
  }, [JSON.stringify(who.session), theme, view])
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
const subRoom = (f) => `/projects/${PRJ.id}/t/${enc(f.conv)}`
const tile = (scope, p) => scope.locator(`[data-test="folder-tile"][data-path="${p}"]`)
// the box's folder view is in the box's flow, under its caption (the box's own scoped .grid once reached the view's root: it lay over the
// milestones and the people)
const inFlow = async (box) => {
  const r = await box.evaluate((b) => { const v = b.querySelector('[data-test="folder-view"]'); const c = b.querySelector('[data-test="pile-outputs"]'); return { pos: getComputedStyle(v).position, top: v.getBoundingClientRect().top + b.scrollTop, under: c.getBoundingClientRect().bottom + b.scrollTop } })
  expect(r.pos).toBe('static')
  expect(r.top).toBeGreaterThanOrEqual(r.under - 1)
}
// the pile's folder view, opened (again) if it closed, at a folder of the top (it opens at the top)
async function pileAt(p, folder = '') {
  const box = p.locator('[data-test="pile-box"]')
  if (!(await box.isVisible())) await p.locator('[data-test="pile"]').click({ force: true })
  const view = box.locator('[data-test="folder-view"]')
  await expect(view).toBeVisible()
  if (folder && (await view.getAttribute('data-path')) !== folder) await tile(view, folder).locator('.cell').click()
  return view
}

test('F-PFH-E01 PC: 폴더로 들어가고 · 「starter」를 문태오에게 맡긴다', async ({ browser }) => {
  const p = await open(browser, SEO, DESK)
  await p.goto(`/projects/${PRJ.id}`)
  // (1280 with the left panel: the pile by the composer)
  await p.locator('[data-test="pile"]').click({ force: true, timeout: 60_000 })
  const view = p.locator('[data-test="pile-box"] [data-test="folder-view"]')
  await expect(view).toBeVisible({ timeout: 60_000 })
  // 맨 위: 폴더 「교육자료」(파일 3개) · 파일 견적서.md · CLAUDE.md — 이름순(한국어 화면의 정렬은 한글 이름이 먼저)
  await expect(tile(view, '교육자료')).toContainText('파일 3개')
  await expect(view.locator('[data-test="folder-file"]')).toHaveText([/견적서\.md/, /CLAUDE\.md/])
  await expect(view.locator('[data-test="folder-crumb-now"]')).toHaveText('산출물')
  await inFlow(p.locator('[data-test="pile-box"]'))
  await tile(view, '교육자료').locator('.cell').click()
  await expect(view.locator('[data-test="folder-crumb-now"]')).toHaveText('교육자료')
  await expect(view.locator('[data-test="folder-tile"]')).toHaveCount(2)
  await expect(tile(view, '교육자료/docs')).toBeVisible()
  await shot(p, 'f-pfh-e01-folders-1280')
  // 「starter」의 ⋯ → 폴더 메뉴 → 「이 폴더 맡기기」
  await tile(view, '교육자료/starter').hover()
  await tile(view, '교육자료/starter').locator('[data-test="folder-more"]').click()
  const menu = p.locator('[data-test="folder-menu"]')
  await expect(menu).toBeVisible()
  await menu.locator('[data-test="folder-menu-hand"]').click()
  const sheet = p.locator('[data-test="handover-sheet"]')
  await expect(sheet).toBeVisible()
  await expect(sheet).toHaveAttribute('data-path', '교육자료/starter')
  await expect(sheet.locator('[data-test="handover-person"]')).toHaveCount(2)
  await sheet.locator(`[data-test="handover-person"][data-user="${TAEO.id}"]`).click()
  await sheet.locator('[data-test="handover-note"]').fill('README에 SSO 설정 단계를 넣어 주세요')
  await shot(p, 'f-pfh-e01-sheet-1280')
  await sheet.locator('[data-test="handover-send"]').click()
  await expect(sheet).toHaveCount(0)
  // 방에 맡기기 카드 · 폴더 타일에 「문태오 · 맡김」
  const card = p.locator('[data-test="handover-card"]').last()
  await expect(card).toHaveAttribute('data-status', 'offered', { timeout: 30_000 })
  await expect(card).toContainText('문태오')
  await expect(card).toContainText('README에 SSO 설정 단계를 넣어 주세요')
  await expect(card.locator('[data-test="handover-cancel"]')).toBeVisible()
  await expect(card.locator('[data-test="handover-accept"]')).toHaveCount(0)
  const again = await pileAt(p, '교육자료')
  await expect(tile(again, '교육자료/starter')).toHaveAttribute('data-handed', 'handed')
  await expect(tile(again, '교육자료/starter').locator('[data-test="folder-handed"]')).toContainText('문태오 · 맡김')
  await shot(p, 'f-pfh-e01-handed-1280')
  expect((await handed()).map((h) => [h.path, h.status])).toEqual([['교육자료/starter', 'offered']])
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PFH-E02 휴대폰: 받으면 그 폴더의 하위 방 · 프로젝트 전체를 읽고 그 폴더만 담는다', async ({ browser }) => {
  const p = await open(browser, TAEO, PHONE)
  await p.goto(`/projects/${PRJ.id}`)
  const card = p.locator('[data-test="handover-card"]').last()
  await expect(card.locator('[data-test="handover-accept"]')).toBeVisible({ timeout: 60_000 })
  await expect(card.locator('[data-test="handover-decline"]')).toBeVisible()
  await inside(p, card)
  await shot(p, 'f-pfh-e02-card-390')
  await card.locator('[data-test="handover-accept"]').click()
  await expect(p).toHaveURL(/\/projects\/[^/]+\/t\//, { timeout: 30_000 })
  const bar = p.locator('[data-testid="fork-room-bar"]')
  await expect(bar.locator('[data-testid="fork-scope"]')).toContainText('맡은 폴더 · 교육자료/starter/')
  await inside(p, bar)
  // 산출물 더미는 맡은 폴더에서 열리고, 받자마자 프로젝트의 파일이 보인다
  await p.locator('[data-test="pile"]').click({ force: true })
  const box = p.locator('[data-test="pile-box"]')
  const view = box.locator('[data-test="folder-view"]')
  await expect(view).toHaveAttribute('data-path', '교육자료/starter')
  await expect(view.locator('[data-test="folder-crumb-now"]')).toHaveText('starter')
  await expect(view.locator('[data-test="folder-file"]')).toHaveText([/실습안내\.md/, /README\.md/])
  await inside(p, box)
  await inFlow(box)
  await noSideScroll(p)
  await view.scrollIntoViewIfNeeded()
  await shot(p, 'f-pfh-e02-scoped-pile-390')
  await p.locator('[data-test="pile"]').click({ force: true })
  // 「README 고쳐 줘」: 작업 폴더엔 프로젝트 전체 — 밖에서 바꾼 CLAUDE.md 는 작업본에 담지 않고 알린다
  await composer(p).fill('README 고쳐 줘 — SSO 설정 단계')
  await composer(p).press('Enter')
  await expect(p.locator('.row.r-agent').filter({ hasText: 'README에 SSO 설정 단계를 넣었어요' })).toBeVisible({ timeout: 90_000 })
  expect(agent.seen.readme, '작업 폴더엔 프로젝트 전체').toEqual({ rules: true, docs: true })
  const asked = agent.bodies.find((b) => String(b.message || '').startsWith('README 고쳐 줘'))
  expect(asked?.message).toContain('「교육자료/starter/」 폴더를 맡은 작업본')
  expect(asked?.message).toContain('참고로 읽기만')
  await expect(p.getByText(/밖에서 바꾼 파일 1개는 작업본에 담지 않았어요/).first()).toBeVisible({ timeout: 30_000 })
  await expect(bar).toContainText('바뀐 파일 1개', { timeout: 30_000 })
  const fork = (await forksOf()).find((f) => f.scope === '교육자료/starter')
  const v = (await S.q('select branch from pro_folder_variations where id=$1', [fork.variation]))[0]
  expect(git('-C', REPO_DIR, 'show', `${v.branch}:교육자료/starter/README.md`)).toContain('SSO 설정')
  expect(git('-C', REPO_DIR, 'show', `${v.branch}:CLAUDE.md`), '밖은 작업본에 들지 않는다').toBe(RULES)
  // 하위 방의 카드는 맡은 폴더 안의 것만 — 하위 방의 README 가 프로젝트의 것 대신 보인다
  await p.locator('[data-test="pile"]').click({ force: true })
  await expect(view.locator('[data-test="folder-file"]')).toHaveText([/실습안내\.md/, /README\.md/])
  await expect(box.locator('[data-test="folder-file"][data-file="CLAUDE.md"]')).toHaveCount(0)
  await shot(p, 'f-pfh-e02-after-turn-390')
  await p.locator('[data-test="pile"]').click({ force: true })
  expect((await handed())[0].stageText).toBe('진행')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PFH-E03 PC 밤: 범위 밖 변경이 있으면 되돌리기가 먼저 · 되돌린 뒤 병합 요청', async ({ browser }) => {
  // (the working copy's branch reaches outside the folder — as the workroom or a computer could leave it)
  const fork = (await forksOf()).find((f) => f.scope === '교육자료/starter')
  const [{ branch }] = await S.q('select branch from pro_folder_variations where id=$1', [fork.variation])
  const tmp = path.join(path.dirname(REPO_DIR), `.pfh-e03-${Date.now().toString(36)}`)
  git('-C', REPO_DIR, 'worktree', 'add', '-q', tmp, branch)
  try {
    fs.writeFileSync(path.join(tmp, '견적서.md'), '# 견적서\n\n(작업실에서 고침)\n')
    git('-C', tmp, 'add', '-A'); git('-C', tmp, 'commit', '-qm', 'outside')
  } finally { git('-C', REPO_DIR, 'worktree', 'remove', '--force', tmp) }
  const p = await open(browser, TAEO, DESK, { theme: 'dark' })
  await p.goto(subRoom(fork))
  const bar = p.locator('[data-testid="fork-room-bar"]')
  await expect(bar.locator('[data-testid="fork-outside"]')).toContainText('밖에서 바꾼 파일 1개', { timeout: 60_000 })
  await expect(bar.locator('[data-testid="fork-act-revert"]')).toHaveClass(/main/)
  await expect(bar.locator('[data-testid="fork-act-request"]')).not.toHaveClass(/main/)
  await shot(p, 'f-pfh-e03-outside-dark-1280')
  // 병합 요청 창: 밖의 파일 · 되돌리기 — 보내기는 꺼져 있다
  await bar.locator('[data-testid="fork-act-request"]').click()
  const req = p.locator('[data-test="fork-review"][data-mode="request"]')
  await expect(req.locator('[data-test="fork-review-outside"]')).toContainText('견적서.md')
  await expect(req.locator('[data-test="fork-request-send"]')).toBeDisabled()
  await shot(p, 'f-pfh-e03-request-outside-dark-1280')
  await req.locator('[data-test="fork-revert-outside"]').click()
  await expect(req.locator('[data-test="fork-review-outside"]')).toHaveCount(0, { timeout: 30_000 })
  await expect(req.locator('[data-test="fork-review-file"]')).toHaveCount(1)
  await expect(req.locator('[data-test="fork-review-file"]')).toHaveAttribute('data-path', '교육자료/starter/README.md')
  expect(git('-C', REPO_DIR, 'show', `${branch}:견적서.md`), '프로젝트 폴더의 내용으로 되돌림').toBe(onMain('견적서.md'))
  await req.locator('[data-test="fork-review-input"]').fill('SSO 설정 단계를 넣었어요')
  await req.locator('[data-test="fork-request-send"]').click()
  await expect(req).toHaveCount(0)
  await expect(bar.locator('[data-testid="fork-state"]')).toHaveText('병합 요청')
  await expect(bar.locator('[data-testid="fork-outside"]')).toHaveCount(0)
  await expect(p.getByText(/밖의 변경 1개를 프로젝트 폴더의 내용으로 되돌렸어요/).first()).toBeVisible()
  // (the bar's name, state and folder are not cut — its buttons go under them)
  for (const el of ['.cur b', '[data-testid="fork-scope"]']) expect(await bar.locator(el).first().evaluate((e) => e.scrollWidth - e.clientWidth), el).toBeLessThanOrEqual(1)
  await shot(p, 'f-pfh-e03-requested-dark-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PFH-E04 휴대폰 밤: 주인이 검토 · 병합 — 프로젝트 폴더엔 맡은 폴더의 변경만', async ({ browser }) => {
  const p = await open(browser, SEO, PHONE, { theme: 'dark' })
  await p.goto(`/projects/${PRJ.id}`)
  const card = p.locator('[data-test="fork-request-card"]').last()
  await expect(card).toBeVisible({ timeout: 60_000 })
  await card.locator('[data-test="fork-request-review"]').click()
  const sheet = p.locator('[data-test="fork-review"][data-mode="review"]')
  await expect(sheet.locator('[data-test="fork-review-file"]')).toHaveCount(1)
  await expect(sheet.locator('[data-test="fork-review-outside"]')).toHaveCount(0)
  await inside(p, sheet)
  await shot(p, 'f-pfh-e04-review-dark-390')
  await sheet.locator('[data-test="fork-merge"]').click()
  await expect(sheet).toHaveCount(0, { timeout: 60_000 })
  await expect.poll(() => onMain('교육자료/starter/README.md'), { timeout: 30_000 }).toContain('SSO 설정')
  expect(onMain('CLAUDE.md'), '밖은 그대로').toBe(RULES)
  expect(onMain('견적서.md')).toContain('800만 원')
  const h = (await handed())[0]
  expect([h.stage, h.open]).toEqual(['merged', false])
  // 맡김 표시는 끝났다: 폴더 타일엔 다시 파일 수
  const view = await pileAt(p, '교육자료')
  await expect(tile(view, '교육자료/starter')).not.toHaveAttribute('data-handed', /./)
  await noSideScroll(p)
  await shot(p, 'f-pfh-e04-merged-dark-390')
  // the room's card says where it ended: 「문태오 · 반영」
  await p.locator('[data-test="pile"]').click({ force: true })
  const hcard = p.locator('[data-test="handover-card"]').last()
  await expect(hcard.locator('[data-test="handover-card-stage"]')).toHaveAttribute('data-stage', 'merged', { timeout: 30_000 })
  await expect(hcard.locator('[data-test="handover-card-stage"]')).toContainText('문태오 · 반영')
  await hcard.scrollIntoViewIfNeeded()
  await shot(p, 'f-pfh-e04-card-merged-dark-390')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PFH-E05 넓은 PC: 오른쪽 목록도 폴더 · 최근 순으로 바꾸면 다시 열어도 그대로', async ({ browser }) => {
  const p = await open(browser, HARAM, WIDE, { view: 'folders' })
  await p.goto(`/projects/${PRJ.id}`)
  const list = p.locator('[data-testid="artifact-list"]')
  await expect(list.locator('[data-test="folder-view"]')).toBeVisible({ timeout: 60_000 })
  await expect(tile(list, '교육자료')).toContainText('파일 3개')
  await shot(p, 'f-pfh-e05-list-1680')
  // (a member who holds nothing: no 「이 폴더 맡기기」 in a folder's menu)
  await tile(list, '교육자료').hover()
  await tile(list, '교육자료').locator('[data-test="folder-more"]').click()
  await expect(p.locator('[data-test="folder-menu"]')).toBeVisible()
  await expect(p.locator('[data-test="folder-menu-hand"]')).toHaveCount(0)
  await p.keyboard.press('Escape')
  await list.locator('[data-testid="artifact-view-toggle"]').click()
  await expect(list.locator('[data-test="folder-view"]')).toHaveCount(0)
  await expect(list.locator('[data-testid="artifact-row"]').first()).toBeVisible()
  await p.reload()
  await expect(list.locator('[data-testid="artifact-row"]').first()).toBeVisible({ timeout: 60_000 })
  await expect(list.locator('[data-test="folder-view"]')).toHaveCount(0)
  // (one file is one row: the room's README card and the merge's are one — 5 files, not 6)
  await expect(list.locator('[data-testid="artifact-row"]')).toHaveCount(5)
  await shot(p, 'f-pfh-e05-recent-1680')
  await list.locator('[data-testid="artifact-view-toggle"]').click()
  await expect(list.locator('[data-test="folder-view"]')).toBeVisible()
  expect(p.errors).toEqual([])
  await p.context().close()
})
