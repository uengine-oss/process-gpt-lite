// 프로젝트 방에서 포크하기 — 두 사람이 각자 작업본에서 일하고, 주인이 검토해 병합한다(변경 openspec/changes/project-fork-thread, 스펙
// specs/project-room, 서버 lib/projectForks.js · routes/projectForks.js, 화면 ForkSheet.vue · ForkBar.vue · ForkReviewSheet.vue · Message.vue).
//   F-PF-E01 PC 1280: 문태오가 AI 답의 메뉴 「여기서 포크하기」 → 확인 시트 → 「만들기」 → 하위 방(막대 · 입력창 문구) → 「견적서 만들어 줘」 →
//            작업본에만 견적서(프로젝트 폴더는 그대로) → 「병합 요청」 시트(바뀐 파일 1 · 한 줄) → 「병합 요청」
//   F-PF-E02 PC 1280 밤: 윤하람이 방 막대의 「포크하기」 → 「일정표 만들어 줘」(일정표 + 목차 3번 줄을 고침) → 「병합 요청」
//   F-PF-E03 휴대폰 390: 문태오의 하위 방 막대는 한 줄(‹ · 이름 · 상태 · ⋯), ⋯ 에 「요청 거두기」 · 「바뀐 것 보기」
//   F-PF-E04 휴대폰 390 밤: 한서윤이 홈의 「문태오 님이 병합을 요청했어요」 알림 → 그 하위 방 · 「검토」 → 검토 시트가 화면 안
//   F-PF-E05 PC 1280: 한서윤이 본 방의 요청 카드 「검토」 → 바뀐 파일 · 두 쪽 → 「병합」 → 「병합했어요」 칩 · 파일 카드 · 프로젝트 폴더에 견적서
//            → 본 방에서 「목차 고쳐 줘」 → 윤하람의 요청 「병합」 → 충돌(프로젝트 폴더는 그대로) → 「작업본 것」 → 「이어서 병합」 → 문태오의 하위 방은 읽기만
// 자기 스택(lib/localStack.js: 회사 project-fork-ui 의 BFF + Vite — 8790~8799 · 5190~5199 의 빈 곳)을 띄우고 지운다. 가짜 모델 · 가짜 deepagents 는 이 파일이
// 빈 포트에 띄운다(가짜 deepagents 는 턴의 작업 폴더에 파일을 쓰고 방의 저장소에 올린다 — template-folders.spec.js 와 같은 방법). 사람 · 회사는
// 지어낸 것이다(한서윤 · 문태오 · 윤하람, 가람컨설팅).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-fork-thread.spec.js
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
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'project-fork-ui'
const TITLE = '가람컨설팅 제안서'
const TOC = '# 제안서 목차\n\n1. 배경\n2. 제안 범위\n3. 일정\n'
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
const agent = { bodies: [] }
// what each request does in the working folder, by the person's words (the first line of the message — the server's hints follow it)
const WORK = [
  ['목차 만들어', '제안서 목차를 「제안서_목차.md」로 만들었어요.', (d) => fs.writeFileSync(path.join(d, '제안서_목차.md'), TOC)],
  ['견적서 만들어', '견적서 초안을 작업본에 담았어요 — 「견적서.md」.', (d) => fs.writeFileSync(path.join(d, '견적서.md'), '# 견적서 (초안)\n\n| 항목 | 금액 |\n|---|---|\n| 컨설팅 4주 | 2,400만 원 |\n| 교육 2회 | 600만 원 |\n')],
  ['일정표 만들어', '일정표를 작업본에 담고, 목차의 일정 줄도 맞췄어요.', (d) => {
    fs.writeFileSync(path.join(d, '일정표.md'), '# 일정표\n\n- 12/8 착수\n- 12/19 중간 보고\n- 1/9 완료 보고\n')
    fs.writeFileSync(path.join(d, '제안서_목차.md'), fs.readFileSync(path.join(d, '제안서_목차.md'), 'utf8').replace('3. 일정', '3. 일정 — 12월 8일 착수'))
  }],
  ['목차 고쳐', '목차의 3번을 「일정과 비용」으로 고쳤어요.', (d) => fs.writeFileSync(path.join(d, '제안서_목차.md'), fs.readFileSync(path.join(d, '제안서_목차.md'), 'utf8').replace('3. 일정', '3. 일정과 비용'))],
]
async function runAgent(body, res) {
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const conv = body.conversation_id || `pf-${Date.now().toString(36)}`
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  const msg = String(body.message || '')
  const first = msg.split('\n')[0]
  const container = /(\/workspace\/\.bpmn\/[^\s'"]+\/folders\/[^\s'")]+)/.exec(msg)?.[1]
  const local = container && path.join(WORKSPACE, container.slice('/workspace/'.length))
  const job = WORK.find(([w]) => first.includes(w))
  let answer = '알겠어요.'
  // (a real agent writes with its file tool, and its stream says so — the server takes the folder's changes only from a turn that used one)
  if (local && job) {
    say({ type: 'tool_start', tool: 'write_file', input: { file_path: container } })
    fs.mkdirSync(local, { recursive: true }); job[2](local); answer = job[1]; await uploadRoom(container, local)
    say({ type: 'tool_end', tool: 'write_file', output: 'ok' })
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
// the project folder's main, as git has it (null: not there)
const onMain = (file) => { try { return execFileSync('git', ['-C', REPO_DIR, 'show', `main:${file}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }) } catch { return null } }
const forksOf = async () => (await call(SEO, 'GET', `/threads/${PRJ.id}/forks`)).body.forks || []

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
  console.log(`[project-fork] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  SEO = await again(() => S.person(`pro-fork-${TENANT}-owner@uengine.org`, '한서윤'))
  TAEO = await again(() => S.person(`pro-fork-${TENANT}-taeo@uengine.org`, '문태오'))
  HARAM = await again(() => S.person(`pro-fork-${TENANT}-haram@uengine.org`, '윤하람'))
  for (const p of [SEO, TAEO, HARAM]) await again(() => S.join(p))
  // the project (its own folder — no folder chosen), its two members, and its first turn: the table of contents in the project folder
  PRJ = (await call(SEO, 'POST', '/threads', { text: TITLE })).body
  for (const m of [TAEO, HARAM]) await S.q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [PRJ.id, m.id, SEO.id, TENANT])
  const first = await call(SEO, 'POST', `/threads/${PRJ.id}/messages`, { text: '가람컨설팅 제안서 목차 만들어 줘' })
  expect(first.status).toBe(200)
  ;[{ repo_path: REPO_DIR }] = await S.q(`select repo_path from pro_folders where tenant_id=$1 and settings->>'project'=$2`, [TENANT, String(PRJ.id)])
  await expect.poll(() => onMain('제안서_목차.md'), { timeout: 60_000 }).toBe(TOC)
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
  // (a fork's steps go to the project's mining case — lib/projectMining.js recordFork — and the fixed step names to the naming table)
  for (const t of ['handover_events', 'pro_onto_labels']) await S.q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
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
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
const composer = (p) => p.locator('[data-test="chat-composer"] textarea').last()
const inside = async (p, loc) => { const b = await loc.boundingBox(); const w = await p.evaluate(() => window.innerWidth); expect(b.x).toBeGreaterThanOrEqual(-1); expect(b.x + b.width).toBeLessThanOrEqual(w + 1) }
const subRoom = (f) => `/projects/${PRJ.id}/t/${enc(f.conv)}`

test('F-PF-E01 PC: 답의 메뉴 「여기서 포크하기」 → 하위 방 → 작업본에만 견적서 → 「병합 요청」', async ({ browser }) => {
  const p = await open(browser, TAEO, DESK)
  await p.goto(`/projects/${PRJ.id}`)
  const ans = p.locator('.row.r-agent').filter({ hasText: '제안서 목차를 「제안서_목차.md」로 만들었어요.' }).first()
  await expect(ans).toBeVisible({ timeout: 60_000 })
  await expect(p.locator('[data-testid="fork-bar"]')).toBeVisible()
  await ans.locator('.bubble.agent, .doc').first().hover()
  await ans.locator('[data-test="msg-more"]').click()
  await p.locator('[data-test="answer-share"] [data-test="answer-share-fork"]').click()
  const sheet = p.locator('[data-test="fork-sheet"]')
  await expect(sheet).toBeVisible()
  await expect(sheet.locator('[data-test="fork-from"]')).toContainText('제안서 목차를')
  await expect(sheet.locator('[data-test="fork-from"]')).toContainText('제안서_목차.md', { message: '파일 이름의 _ 는 그대로' })
  await sheet.locator('[data-test="fork-title"]').fill('견적 작업')
  await shot(p, 'f-pf-e01-sheet-1280')
  await sheet.locator('[data-test="fork-make"]').click()
  // its sub-room: the bar (‹ 프로젝트 · its name · mine · 작업 중), the composer saying where the work goes
  const bar = p.locator('[data-testid="fork-room-bar"]')
  await expect(bar).toBeVisible()
  await expect(p).toHaveURL(/\/projects\/[^/]+\/t\//)
  await expect(bar).toContainText('견적 작업')
  await expect(bar.locator('[data-testid="fork-state"]')).toHaveText('작업 중')
  await expect(composer(p)).toHaveAttribute('placeholder', /이 작업본에서 이어서 묻기/)
  await composer(p).fill('견적서 만들어 줘')
  await composer(p).press('Enter')
  await expect(p.locator('.row.r-agent').filter({ hasText: '견적서 초안을 작업본에 담았어요' })).toBeVisible({ timeout: 90_000 })
  // (the first turn of the sub-room carries the room up to the fork, as material)
  const asked = agent.bodies.find((b) => String(b.message || '').startsWith('견적서 만들어 줘'))
  expect(asked?.message).toContain('작업본')
  const fork = (await forksOf()).find((f) => f.title === '견적 작업')
  expect(asked?.conversation_id).toBe(fork.conv)
  await expect(bar).toContainText('바뀐 파일 1개', { timeout: 30_000 })
  expect(onMain('견적서.md'), '프로젝트 폴더는 그대로').toBeNull()
  await shot(p, 'f-pf-e01-subroom-1280')
  // 「병합 요청」: what changed, a line, sent
  await bar.locator('[data-testid="fork-act-request"]').click()
  const req = p.locator('[data-test="fork-review"][data-mode="request"]')
  await expect(req).toBeVisible()
  await expect(req.locator('[data-test="fork-review-file"]')).toHaveCount(1)
  await expect(req.locator('[data-test="fork-review-file"]')).toHaveAttribute('data-path', '견적서.md')
  await req.locator('[data-test="fork-review-input"]').fill('견적서 초안이에요')
  await shot(p, 'f-pf-e01-request-1280')
  await req.locator('[data-test="fork-request-send"]').click()
  await expect(req).toHaveCount(0)
  await expect(bar.locator('[data-testid="fork-state"]')).toHaveText('병합 요청')
  await expect(composer(p)).toHaveAttribute('placeholder', /보내면 병합 요청을 거두고/)
  await shot(p, 'f-pf-e01-requested-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PF-E02 PC 밤: 방 막대의 「포크하기」 → 일정표 · 목차 3번 줄 → 「병합 요청」', async ({ browser }) => {
  const p = await open(browser, HARAM, DESK, { theme: 'dark' })
  await p.goto(`/projects/${PRJ.id}`)
  const fb = p.locator('[data-testid="fork-bar"]')
  await expect(fb.locator('[data-testid="fork-list-pill"]')).toContainText('작업본 1개')
  await fb.locator('[data-testid="fork-list-pill"]').click()
  await expect(fb.locator('[data-testid="fork-row"]')).toHaveCount(1)
  await expect(fb.locator('[data-testid="fork-row"]')).toContainText('문태오')
  await shot(p, 'f-pf-e02-list-dark-1280')
  await fb.locator('[data-testid="fork-list-pill"]').click()
  await fb.locator('[data-testid="fork-start"]').click()
  const sheet = p.locator('[data-test="fork-sheet"]')
  await sheet.locator('[data-test="fork-title"]').fill('일정 작업')
  await sheet.locator('[data-test="fork-make"]').click()
  const bar = p.locator('[data-testid="fork-room-bar"]')
  await expect(bar).toContainText('일정 작업')
  await composer(p).fill('일정표 만들어 줘')
  await composer(p).press('Enter')
  await expect(p.locator('.row.r-agent').filter({ hasText: '일정표를 작업본에 담고' })).toBeVisible({ timeout: 90_000 })
  await expect(bar).toContainText('바뀐 파일 2개', { timeout: 30_000 })
  // (someone else's sub-room line is not here: the room's other fork stays in its own)
  await expect(p.locator('.row.r-agent').filter({ hasText: '견적서 초안을' })).toHaveCount(0)
  await bar.locator('[data-testid="fork-act-request"]').click()
  const req = p.locator('[data-test="fork-review"][data-mode="request"]')
  await expect(req.locator('[data-test="fork-review-file"]')).toHaveCount(2)
  await shot(p, 'f-pf-e02-request-dark-1280')
  await req.locator('[data-test="fork-request-send"]').click()
  await expect(bar.locator('[data-testid="fork-state"]')).toHaveText('병합 요청')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PF-E03 휴대폰 390: 하위 방 막대는 한 줄 · ⋯ 에 나머지', async ({ browser }) => {
  const p = await open(browser, TAEO, PHONE)
  const fork = (await forksOf()).find((f) => f.title === '견적 작업')
  await p.goto(subRoom(fork))
  const bar = p.locator('[data-testid="fork-room-bar"]')
  await expect(bar).toBeVisible({ timeout: 60_000 })
  expect((await bar.boundingBox()).height, '한 줄').toBeLessThan(64)
  await inside(p, bar)
  await bar.locator('[data-testid="fork-more"]').click()
  const menu = bar.locator('[data-testid="fork-more-menu"]')
  await expect(menu.locator('[data-testid="fork-act-withdraw"]')).toHaveText(/요청 거두기/)
  await expect(menu.locator('[data-testid="fork-act-changes"]')).toBeVisible()
  await inside(p, menu)
  await noSideScroll(p)
  await shot(p, 'f-pf-e03-subroom-more-390')
  await bar.locator('[data-testid="fork-more"]').click()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PF-E04 휴대폰 390 밤: 홈의 병합 요청 알림 → 그 하위 방 · 「검토」 → 검토 시트가 화면 안', async ({ browser }) => {
  const p = await open(browser, SEO, PHONE, { theme: 'dark' })
  await p.goto('/chat')
  await p.locator('.seg button').filter({ hasText: '홈' }).click()
  const card = p.locator('[data-test="notice-card"]').filter({ hasText: '문태오 님이 병합을 요청했어요' })
  await expect(card).toBeVisible({ timeout: 60_000 })
  await noSideScroll(p)
  await shot(p, 'f-pf-e04-notice-dark-390')
  await expect(card.locator('button.b.ghost')).toHaveText('작업본 열기')
  await card.locator('button.b.ghost').click()
  const fork = (await forksOf()).find((f) => f.title === '견적 작업')
  await expect(p).toHaveURL(new RegExp(`/projects/${PRJ.id}/t/${fork.conv}`), { timeout: 30_000 })
  const bar = p.locator('[data-testid="fork-room-bar"]')
  await expect(bar.locator('[data-testid="fork-act-review"]')).toBeVisible()
  expect((await bar.boundingBox()).height, '한 줄').toBeLessThan(64)
  await bar.locator('[data-testid="fork-act-review"]').click()
  const sheet = p.locator('[data-test="fork-review"][data-mode="review"]')
  await expect(sheet.locator('[data-test="fork-review-file"]')).toHaveCount(1)
  await expect(sheet.locator('[data-test="fork-review-note"]')).toContainText('견적서 초안이에요')
  await expect(sheet.locator('[data-test="fork-merge"]')).toBeVisible()
  await expect(sheet.locator('[data-test="fork-return"]')).toBeVisible()
  await inside(p, sheet)
  await noSideScroll(p)
  await shot(p, 'f-pf-e04-review-dark-390')
  await sheet.locator('[data-test="fork-review-close"]').click()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PF-E05 PC: 본 방의 요청 카드 → 검토 → 병합 · 겹친 줄은 충돌 → 「작업본 것」으로 이어서 병합', async ({ browser }) => {
  const p = await open(browser, SEO, DESK)
  await p.goto(`/projects/${PRJ.id}`)
  const cards = p.locator('[data-test="fork-request-card"]')
  await expect(cards).toHaveCount(2, { timeout: 60_000 })
  const taeoCard = cards.filter({ hasText: '견적 작업' })
  await expect(taeoCard).toContainText('문태오 님이 병합을 요청했어요')
  await expect(taeoCard).toContainText('견적서.md')
  await shot(p, 'f-pf-e05-cards-1280')
  await taeoCard.locator('[data-test="fork-request-review"]').click()
  const sheet = p.locator('[data-test="fork-review"]')
  await sheet.locator('[data-test="fork-review-file"] .fn').first().click()
  await expect(sheet.locator('[data-test="fork-review-sides"]')).toContainText('컨설팅 4주')
  await shot(p, 'f-pf-e05-review-1280')
  await sheet.locator('[data-test="fork-merge"]').click()
  await expect(sheet).toHaveCount(0, { timeout: 60_000 })
  await expect(p.locator('[data-test="fork-merged-chip"]').filter({ hasText: '문태오 님의 작업본을 병합했어요' })).toBeVisible({ timeout: 30_000 })
  await expect.poll(() => onMain('견적서.md')).toContain('컨설팅 4주')
  await expect(taeoCard).toHaveAttribute('data-done', '1')
  await shot(p, 'f-pf-e05-merged-1280')
  // the room changes the same line the other working copy changed …
  await composer(p).fill('목차 고쳐 줘')
  await composer(p).press('Enter')
  await expect(p.locator('.row.r-agent').filter({ hasText: '목차의 3번을' })).toBeVisible({ timeout: 90_000 })
  await expect.poll(() => onMain('제안서_목차.md'), { timeout: 60_000 }).toContain('3. 일정과 비용')
  // … so 윤하람's merge stops on it: the project folder as it was, each file's side chosen
  const before = onMain('제안서_목차.md')
  await cards.filter({ hasText: '일정 작업' }).locator('[data-test="fork-request-review"]').click()
  await sheet.locator('[data-test="fork-merge"]').click()
  await expect(sheet.locator('[data-test="fork-review-conflict"]')).toBeVisible({ timeout: 60_000 })
  expect(onMain('제안서_목차.md'), '충돌이면 프로젝트 폴더는 그대로').toBe(before)
  const file = sheet.locator('[data-test="fork-review-file"][data-path="제안서_목차.md"]')
  await file.locator('.fn').click()
  await expect(sheet.locator('[data-test="fork-review-sides"]')).toContainText('12월 8일 착수')
  await expect(sheet.locator('[data-test="fork-review-sides"]')).toContainText('일정과 비용')
  await shot(p, 'f-pf-e05-conflict-1280')
  await file.locator('[data-test="fork-pick-fork"]').click()
  await sheet.locator('[data-test="fork-choose"]').click()
  await expect(sheet).toHaveCount(0, { timeout: 60_000 })
  await expect.poll(() => onMain('제안서_목차.md')).toContain('12월 8일 착수')
  expect(onMain('일정표.md')).toContain('12/8 착수')
  await expect(p.locator('[data-test="fork-merged-chip"]').filter({ hasText: '윤하람 님의 작업본을 병합했어요' })).toBeVisible({ timeout: 30_000 })
  await shot(p, 'f-pf-e05-resolved-1280')
  // a merged working copy's sub-room: read only
  const taeo = (await forksOf()).find((f) => f.title === '견적 작업')
  expect(taeo.status).toBe('merged')
  await p.goto(subRoom(taeo))
  await expect(p.locator('[data-testid="composer-readonly"]')).toContainText('병합된 작업본이에요')
  await shot(p, 'f-pf-e05-readonly-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})
