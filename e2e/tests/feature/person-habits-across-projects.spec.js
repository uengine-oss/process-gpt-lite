// 다른 프로젝트에서 익힌 내 방식을 새 프로젝트도 (change openspec/changes/person-habits-across-projects — 서버 lib/personWays.js · lib/turnPlan.js ·
// lib/agent.js routeTurn · delegate · lib/modelErrors.js, 화면 components/PersonWays.vue).
// 근거: 2026-12-19 휴대폰 녹화(23:01) — 다른 프로젝트들에서 NotebookLM 으로 팟캐스트 · 슬라이드를 만들어 온 사람이 새 프로젝트에서 「학습 노트북 …
// 팟캐스트와 슬라이드」를 시켰는데 비서가 다른 방식으로 갔고(「그 언급을 굳이 해줘야만 지금 동작하고 있다」), 답 화면에 모델 게이트웨이의 내부 오류
// (CUDA out of memory · Received Model Group … 500)가 그대로 보였다.
//   F-PHP-01 PC(밝은): 다른 프로젝트 둘의 원칙에 NotebookLM, 새 프로젝트에서 NotebookLM 을 말하지 않고 학습 노트북을 시킴 → 라우터가 받은 자료에 내 방식,
//            계획 카드 「브라우저 · NotebookLM」과 NotebookLM 단계, NotebookLM 작업 카드(대역 사이트)가 끝까지
//   F-PHP-02 PC: 설정 › 습관 「다른 프로젝트에서 익힌 내 방식」 — NotebookLM · 익힌 곳 · 횟수, 다른 프로젝트의 브라우저 습관. 「모든 프로젝트에 적용」을
//            끄면 새 프로젝트의 같은 말에 내 방식이 가지 않고(에이전트로), 다시 켜면 돌아온다
//   F-PHP-03 휴대폰 390(밤): 설정 › 습관 목록이 화면 안, 스위치가 보이고 옆으로 넘치지 않음 · 새 프로젝트의 계획 카드
//   F-PHP-04 PC: 에이전트의 모델이 게이트웨이 오류(CUDA out of memory · 500)로 끝남 → 같은 대화로 한 번 더(다른 길로) → 두 번째 답만 보이고 오류 글 ·
//            주소 · 모델 이름은 화면 어디에도 없음
//   F-PHP-05 PC: 한 번 더도 같은 오류 → 「회사 AI 모델 서버가 … 한 번 더 해 봤지만」 사람 말만, 링크 미리보기 없음
// 어느 말이 어느 방식의 일인지는 모델의 판단이다 — 이 파일의 가짜 라우터 · 앞단 모델은 「내 방식」 자료가 왔을 때만 정해 둔 말에 그렇게 답한다(배선과
// 화면을 본다). 실제 모델로 재는 것은 server/eval/personWays(live.mjs). NotebookLM 은 대역(server/test/fixtures/notebooks.mjs 의 /nb)이다.
// 자기 스택(lib/localStack.js: 회사 person-ways 의 BFF + Vite, 19870 · 19880 부터 빈 포트)과 가짜 모델 · 판정 · deepagents(:19860~)를 띄우고 지운다.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run php -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/person-habits-across-projects.spec.js
// 사진: openspec/changes/person-habits-across-projects/e2e/results/ (PHP_SHOTS=<폴더> 로 바꿈) · PHP_SLOW=1 이면 녹화용으로 천천히
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { test, expect } from '@playwright/test'
import { startStack, SERVER, REPO } from '../../lib/localStack.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const SHOTS = process.env.PHP_SHOTS || path.join(REPO, 'openspec/changes/person-habits-across-projects/e2e/results')
const SLOW = process.env.PHP_SLOW === '1'
test.use({ channel: 'chromium', trace: 'off', video: 'off' })
test.describe.configure({ mode: 'serial' })

const NOWHERE = 'http://127.0.0.1:9'
const FAKE_PORT = Number(process.env.PHP_FAKE_PORT) || 19860, SITE_PORT = FAKE_PORT + 1, AGENT_PORT = FAKE_PORT + 2
const DESK = { viewport: { width: 1280, height: 800 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

// ---- what the person says (made up — not the recording's words) ----
const STUDY = '모은 자료로 공부할 수 있게 학습 노트북 하나 만들어 줘. 항목마다 팟캐스트랑 슬라이드도 같이.'
const REPORT = '모은 자료를 표준별로 한 장씩 정리해 줘'
const HEAD = '[내가 다른 프로젝트에서 쓰는 방식]'
const NLM_GOAL = '그래프 DB 표준 자료로 학습 노트북 만들기'
const FRONT_WAYS = { understood: '모은 그래프 DB 표준 자료로 다른 프로젝트에서처럼 NotebookLM 학습 노트북을 만들어 드릴게요.', steps: ['NotebookLM 에 새 노트북 만들기', '모은 자료를 소스로 넣기', '항목별 팟캐스트 · 슬라이드 만들기'] }
const FRONT_REPORT = { understood: '모은 자료를 표준별로 한 장씩 정리해 드릴게요.', steps: ['표준별 자료 읽기', '표준마다 한 장으로 정리'] }
const FRONT_PLAIN = { understood: '모은 자료로 학습용 노트북을 만들어 드릴게요.', steps: ['학습용 노트북 구조 설계', '항목별 팟캐스트 스크립트 작성', '항목별 슬라이드 초안 작성'] }
const OOM = "litellm.InternalServerError: InternalServerError: OpenAIException - Internal server error: CUDA out of memory. Tried to allocate 466.00 MiB. GPU 0 has a total capacity of 23.52 GiB of which 256.00 MiB is free. See documentation for Memory Management (https://docs.pytorch.org/docs/stable/notes/cuda.html#environment-variables). Received Model Group=company-model\nAvailable Model Group Fallbacks=None (http://10.0.3.17:4000/v1) {'error': {'message': 'boom', 'type': None, 'param': None, 'code': '500'}}"
const LEAKS = ['CUDA', 'company-model', 'litellm', 'OpenAIException', '10.0.3.17', 'docs.pytorch.org', 'Model Group']

// ---- the fake model and judge (one server) ----
const calls = { router: [], front: [], judge: 0 }
const scripts = {}
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
const reply = (res, message) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', ...message }, finish_reason: 'stop' }] })) }
const tool = (res, name, args) => reply(res, { content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
const lastPage = (b) => { const m = [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); return m ? JSON.parse(m.content.split('\n')[0]) : { els: [], text: '' } }
const pick = (b, text) => lastPage(b).els.find((e) => e.text === text)?.i
const userText = (m) => (typeof m?.content === 'string' ? m.content : '')
const fakes = http.createServer(async (req, res) => {
  const b = await bodyOf(req)
  if (req.url.startsWith('/judge')) {
    calls.judge++
    const keys = (b.options || []).map((o) => o.key)
    // (the room's judge: none of the room's; any other: its 「none of these」, else its last)
    const k = keys.includes('other') ? 'other' : keys.includes('none') ? 'none' : keys.includes('neither') ? 'neither' : keys.at(-1)
    res.writeHead(200, { 'content-type': 'application/json' })
    return res.end(JSON.stringify({ probabilities: { [k || 'other']: 1 }, model: 'fake' }))
  }
  if (!req.url.includes('/chat/completions')) { res.writeHead(404); return res.end() }
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) return reply(res, { content: 'B' })
  if (/Break a web task/.test(sys)) return reply(res, { content: JSON.stringify({ title: NLM_GOAL, steps: ['새 노트북 열기', '자료를 소스로 넣기', '팟캐스트 · 슬라이드 만들기'] }) })
  // the front call (lib/turnPlan.js): its plan names NotebookLM only when the person's ways came with the message
  if (sys.includes('what you understood and how the work will go')) {
    const u = userText(b.messages?.at(-1))
    const ways = u.includes(HEAD)
    calls.front.push({ ways, now: u.split('The message now:\n').pop().split('\n')[0] })
    if (SLOW) await sleep(900)
    const plan = u.includes(REPORT) ? FRONT_REPORT : ways && u.includes(STUDY) ? FRONT_WAYS : FRONT_PLAIN
    return reply(res, { content: JSON.stringify({ ...plan, tier: 'standard', certainty: 'sure', talk: false, memory: false, dates: false }) })
  }
  const names = (b.tools || []).map((t) => t.function.name)
  // the router (lib/agent.js routeTurn): the person's ways are a data message before the message now — with them, the study request is NotebookLM's
  if (names.includes('browser_task')) {
    const msgs = b.messages || []
    const ways = msgs.some((m) => m.role === 'user' && userText(m).startsWith(HEAD) && userText(m).includes('"skill":"notebooklm"'))
    const said = userText([...msgs].reverse().find((m) => m.role === 'user' && !userText(m).startsWith(HEAD) && !userText(m).startsWith('[프로젝트 원칙')))
    const why = msgs.some((m) => m.role === 'user' && userText(m).startsWith(HEAD) && userText(m).includes('"why":"「노트북 lm 로 팟캐스트를') && userText(m).includes('"when":"「자료로 공부할 거리를'))
    calls.router.push({ ways, said, hinted: sys.includes(HEAD), why })
    // (a moment, as a real router takes: the plan card stands with its steps until the router's handler comes — a browser task's turn ends then)
    await sleep(SLOW ? 3500 : 2000)
    if (ways && said.includes(STUDY)) return tool(res, 'browser_task', { goal: `${NLM_GOAL} — 앞서 모은 RDF · SHACL · SPARQL · GQL 자료를 소스로 넣고 항목별 팟캐스트 · 슬라이드`, skill: 'notebooklm', ack: '다른 프로젝트에서처럼 NotebookLM 으로 학습 노트북을 만들게요.' })
    return reply(res, { content: 'DELEGATE' })
  }
  // the browser task on the stand-in notebook (server/test/fixtures/notebooks.mjs /nb)
  if (names.includes('finish')) {
    if (b.tool_choice?.function?.name === 'finish') return tool(res, 'finish', { summary: '노트북을 만들었어요.' })
    const s = (scripts[NLM_GOAL] ||= { i: 0 })
    const moves = [
      (x) => ['click', { i: pick(x, '웹사이트') }],
      (x) => ['type', { i: pick(x, 'URL 붙여넣기'), text: `http://127.0.0.1:${SITE_PORT}/article` }],
      ['finish', { summary: '「그래프 DB 표준 공부」 노트북을 만들어 모은 자료를 소스로 넣고, 항목별 팟캐스트 · 슬라이드 만들기를 시작했어요.' }],
    ]
    const move = moves[Math.min(s.i++, moves.length - 1)]
    if (SLOW) await sleep(1200)
    const [name, args] = typeof move === 'function' ? move(b) : move
    return tool(res, name, args)
  }
  if (/제목을|A title for|프로젝트 제목/.test(sys)) return reply(res, { content: '그래프 DB 표준 공부' })
  return reply(res, { content: b.response_format ? '{}' : 'DELEGATE' })
})

// ---- the fake deepagents: each /chat/stream call takes the next script (F-PHP-04 · 05), else a plain answer ----
const agent = { calls: [], next: [] }
const agentServer = http.createServer(async (req, res) => {
  const b = await bodyOf(req)
  if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
  agent.calls.push(b)
  const events = (agent.next.shift() || (() => [{ type: 'done', content: '정리했어요.' }]))(b)
  res.writeHead(200, { 'content-type': 'text/event-stream' })
  if (b.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: b.conversation_id })}\n\n`)
  // ({wait: ms} — a pause of the agent's own: the person sees the card meanwhile)
  for (const e of events) { if (e.wait) { await sleep(e.wait); continue } await sleep(SLOW ? 900 : 150); res.write(`data: ${JSON.stringify(e)}\n\n`) }
  res.end()
})

let S, P, site
// (made here, not when the file loads — Playwright loads it in more than one process — and gone in afterAll)
let skillsDir = '', profilesDir = ''
test.beforeAll(async () => {
  skillsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'php-skills-'))
  profilesDir = fs.mkdtempSync(path.join(os.tmpdir(), 'php-profiles-'))
  for (const [srv, port] of [[fakes, FAKE_PORT], [agentServer, AGENT_PORT]]) await new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', ok))
  const { startNotebooks } = await import(pathToFileURL(path.join(SERVER, 'test/fixtures/notebooks.mjs')).href)
  site = await startNotebooks(SITE_PORT)
  // NotebookLM's stand-in: the same skill name and label, on the made-up notebook site of this machine (the real skill's body)
  const real = fs.readFileSync(path.join(REPO, 'skills/notebooklm/SKILL.md'), 'utf8')
  fs.mkdirSync(path.join(skillsDir, 'notebooklm'), { recursive: true })
  fs.writeFileSync(path.join(skillsDir, 'notebooklm/SKILL.md'), real.replace(/start_url: .*/, `start_url: ${site.url}/nb`).replace(/hosts: .*/, 'hosts: 127.0.0.1'))
  S = await startStack({ tenant: 'person-ways', apiFrom: Number(process.env.RT_API_FROM) || 19870, webFrom: Number(process.env.RT_WEB_FROM) || 19880, env: {
    PRO_JUDGE_URL: `http://127.0.0.1:${FAKE_PORT}/judge`, PRO_JUDGE_LLM: '0', PRO_LLM_BASE_URL: `http://127.0.0.1:${FAKE_PORT}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_CONTEXT_ROUTER_URL: '', PRO_DEEPAGENTS_URL: `http://127.0.0.1:${AGENT_PORT}`, PRO_COMPLETION_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE,
    PRO_EMBED_URL: '', PRO_ONTOLOGY_BOLT_URL: 'bolt://127.0.0.1:9', PRO_BROWSER_PROFILES: profilesDir, PRO_BROWSER_SKILLS_DIR: skillsDir,
    PRO_BROWSER_PRIVATE_ALLOW: '127.0.0.1,localhost', PRO_ROUTER_HINT_MS: '1500' } })
  P = await S.person('pro-rt-person-habits-a@uengine.org', '윤가람')
  await S.join(P)
  await S.api(P.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {})
  await wipe()
  // the person's other projects: their principles list NotebookLM for this work, one task finished with it, one browser habit there
  const NLM = { name: 'NotebookLM', kind: 'browser_skill', ref: 'notebooklm', how: '받은 자료로 학습 노트북 · 팟캐스트 · 슬라이드 만들기' }
  // (why · how_to_apply: the person's own words quoted, or a fixed event — change person-habits-across-projects, A-1220-03)
  const a = await room('사내 교육 자료', { intent: '사내 교육 자료를 학습 노트북으로', tools: [{ ...NLM, why: '「노트북 lm 로 팟캐스트를 잘 만들어주거든」', how_to_apply: '「자료로 공부할 거리를 만들라고 할 때」', modified: '2026-12-19T10:00:00.000Z' }],
    habits: [{ text: '소스 추가 창의 「삽입」은 묻지 않고 누른다', site: 'notebooklm.google.com', how: 'approved', why: '카드에서 승인함', how_to_apply: '「링크로 카드 만들어 줘」' }] })
  await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent','task',$2, now() - interval '3 days')`, [a, { state: 'done', skill: 'notebooklm', title: '교육 자료 노트북 만들기', goal: '교육 자료 노트북' }])
  await room('세미나 정리', { intent: '세미나 녹화를 학습 자료로', tools: [{ ...NLM, how: '링크를 소스로 넣어 슬라이드와 오디오 오버뷰 만들기' }] })
})
test.afterAll(async () => {
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', 'bff-person-ways.log'), S.logs.join(''))
    await wipe().catch(() => {})
    await S.q(`update pro_profile set browser_allows = null where user_id=$1`, [P?.id]).catch(() => {})
    await S.stop()
  }
  await site?.close()
  for (const srv of [fakes, agentServer]) await new Promise((ok) => { srv.closeAllConnections?.(); srv.close(ok) })
  for (const d of [skillsDir, profilesDir].filter(Boolean)) fs.rmSync(d, { recursive: true, force: true })
})
async function wipe() {
  await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P.id])
  await S.q(`delete from pro_threads where user_id=$1`, [P.id])
}
async function room(title, note = null, { said = [] } = {}) {
  const [{ id }] = await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning id`, [P.id, title])
  for (const [role, text] of said) await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,$2,'text',$3)`, [id, role, { text }])
  if (note) await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'system','note',$2)`, [id, { projectNote: { v: 1, deliverables: [], constraints: [], decisions: [], habits: [], ...note, editedBy: 'assistant' } }])
  return id
}
const RESEARCH = [['user', '그래프 데이터베이스 표준 자료 좀 모아 줘'], ['agent', '자료를 모았어요.\n\n1. RDF 1.2 입문(W3C)\n2. SHACL 검증 규칙 해설\n3. SPARQL 1.1 질의 예제\n4. 속성 그래프(LPG)와 GQL 표준 개요']]
async function pageAs(browser, opts, theme = 'light') {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => { if (window.top === window) { localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', th); localStorage.setItem('pgl-lang', 'ko') } }, [JSON.stringify(P.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
async function shot(p, name) {
  fs.mkdirSync(SHOTS, { recursive: true })
  await p.waitForTimeout(600)
  await p.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const box = (p) => p.locator('.composer textarea').first()
async function open(p, url) {
  await p.goto(url)
  if (await box(p).isVisible({ timeout: 45000 }).catch(() => false)) return
  try { await box(p).waitFor({ timeout: 45000 }) } catch { await p.reload(); await box(p).waitFor({ timeout: 60000 }) }
}
async function say(p, text) {
  if (SLOW) { await box(p).click(); await box(p).pressSequentially(text, { delay: 35 }) } else await box(p).fill(text)
  await box(p).press('Enter')
  await expect(p.locator('.row.r-user').filter({ hasText: text.slice(0, 20) }).last()).toBeVisible({ timeout: 15000 })
}
const tasksOf = (tid) => S.q(`select id, content from pro_messages where thread_id=$1 and kind='task' order by created_at`, [tid])
const answersOf = (tid) => S.q(`select kind, content from pro_messages where thread_id=$1 and role='agent' and kind in ('text','doc') order by created_at`, [tid])
async function noLeakOnScreen(p) {
  const text = await p.locator('body').innerText()
  for (const w of LEAKS) expect(text.includes(w), `on screen: ${w}`).toBe(false)
}

test('F-PHP-01 새 프로젝트에서 NotebookLM 을 말하지 않고 학습 노트북 → 내 방식대로 NotebookLM(대역)', async ({ browser }) => {
  const p = await pageAs(browser, DESK)
  const tid = await room('그래프 DB 표준 공부', null, { said: RESEARCH })
  await open(p, `/projects/${tid}`)
  scripts[NLM_GOAL] = { i: 0 }
  await say(p, STUDY)
  // the plan card: the steps go the NotebookLM way (the front call read the person's ways)
  const card = p.getByTestId('turn-card').last()
  await expect(card.getByTestId('turn-steps')).toContainText('NotebookLM 에 새 노트북 만들기', { timeout: 20000 })
  await shot(p, 'php01-plan-1280')
  // the router and the front call got the person's ways (and the router read how to: its system line) — the room's own principles had none
  await expect.poll(() => calls.router.find((x) => x.said.includes(STUDY)) || null, { timeout: 20000 }).toMatchObject({ ways: true, hinted: true, why: true })
  expect(calls.front.find((x) => x.now.includes(STUDY.slice(0, 20)))?.ways).toBe(true)
  // the turn's handler: the browser, with the NotebookLM skill (the card's handler line comes as the turn hands over and the card goes)
  await expect.poll(() => S.logs.join('').split('\n').some((l) => l.includes('handler=browser:notebooklm') && l.includes(`thread=${String(tid).slice(0, 8)}`)), { timeout: 20000 }).toBe(true)
  await expect(p.locator('.row.r-agent').filter({ hasText: '다른 프로젝트에서처럼 NotebookLM 으로' }).last()).toBeVisible({ timeout: 20000 })
  await expect.poll(async () => (await tasksOf(tid)).map((t) => t.content.skill), { timeout: 30000 }).toEqual(['notebooklm'])
  const taskCard = p.locator('.row.k-task').last()
  await expect(taskCard).toBeVisible({ timeout: 20000 })
  await expect(taskCard).toContainText('그래프 DB 표준 자료로 학습 노트북')
  await expect.poll(async () => (await tasksOf(tid))[0]?.content.state, { timeout: 90000 }).toBe('done')
  await expect(p.locator('.row.r-agent').filter({ hasText: '노트북을 만들어 모은 자료를 소스로 넣고' }).last()).toBeVisible({ timeout: 30000 })
  await shot(p, 'php01-done-1280')
  expect(p.errors).toEqual([])
})

test('F-PHP-02 설정 › 습관 — 내 방식 목록, 「모든 프로젝트에 적용」을 끄면 새 프로젝트에 가지 않고 다시 켜면 돌아온다', async ({ browser }) => {
  const p = await pageAs(browser, DESK)
  await p.goto('/settings/habits')
  const list = p.locator('[data-test="person-ways"]')
  await expect(list).toBeVisible({ timeout: 45000 })
  const way = list.locator('[data-test="person-way-row"][data-skill="notebooklm"]')
  await expect(way).toContainText('NotebookLM')
  await expect(way).toContainText('프로젝트 2곳')
  await expect(way).toContainText('끝낸 작업 1번')
  await expect(way).toContainText('사내 교육 자료')
  await expect(way).toContainText('받은 자료로 학습 노트북 · 팟캐스트 · 슬라이드 만들기')
  await expect(list.locator('[data-test="person-habit-row"]')).toContainText('소스 추가 창의 「삽입」은 묻지 않고 누른다')
  // why · when (the person's own quoted words, or a fixed event): the way's from its principles' tool, the habit's from how it was kept
  await expect(way.locator('[data-test="person-way-why"]')).toContainText('「노트북 lm 로 팟캐스트를 잘 만들어주거든」')
  await expect(way.locator('[data-test="person-way-when"]')).toContainText('「자료로 공부할 거리를 만들라고 할 때」')
  await expect(list.locator('[data-test="person-habit-why"]')).toContainText('카드에서 승인함')
  await expect(list.locator('[data-test="person-habit-when"]')).toContainText('「링크로 카드 만들어 줘」')
  const sw = way.locator('[data-test="person-way-all"]')
  await expect(sw).toHaveAttribute('aria-checked', 'true')
  await shot(p, 'php02-settings-on-1280')
  await sw.click()
  await expect(sw).toHaveAttribute('aria-checked', 'false')
  await expect.poll(async () => (await S.api(P.token, '/person/ways')).ways.find((w) => w.skill === 'notebooklm')?.all).toBe(false)
  await shot(p, 'php02-settings-off-1280')
  // off: the same words in a new project go to the agent — no ways reach the router
  const tid = await room('표준 공부 2', null, { said: RESEARCH })
  const q = await pageAs(browser, DESK)
  await open(q, `/projects/${tid}`)
  const n0 = calls.router.length
  await say(q, STUDY)
  await expect(q.getByTestId('turn-card').last().getByTestId('turn-steps')).toContainText('학습용 노트북 구조 설계', { timeout: 20000 })
  await expect.poll(() => calls.router.slice(n0).find((x) => x.said.includes(STUDY)) || null, { timeout: 20000 }).toMatchObject({ ways: false, hinted: false })
  await expect.poll(() => S.logs.join('').split('\n').some((l) => l.includes('handler=agent') && l.includes(`thread=${String(tid).slice(0, 8)}`)), { timeout: 20000 }).toBe(true)
  await shot(q, 'php02-off-agent-1280')
  expect((await tasksOf(tid)).length).toBe(0)
  // the agent's message carried no ways either
  await expect.poll(() => agent.calls.some((b) => String(b.message).startsWith(STUDY)), { timeout: 20000 }).toBe(true)
  expect(agent.calls.filter((b) => String(b.message).startsWith(STUDY)).every((b) => !String(b.message).includes(HEAD))).toBe(true)
  // on again
  await sw.click()
  await expect(sw).toHaveAttribute('aria-checked', 'true')
  await expect.poll(async () => (await S.api(P.token, '/person/ways')).ways.find((w) => w.skill === 'notebooklm')?.all).toBe(true)
  expect(p.errors).toEqual([])
})

test('F-PHP-03 휴대폰 390(밤): 설정 › 습관 목록과 새 프로젝트의 계획 카드', async ({ browser }) => {
  const p = await pageAs(browser, PHONE, 'dark')
  await p.goto('/settings/habits')
  const list = p.locator('[data-test="person-ways"]')
  await expect(list).toBeVisible({ timeout: 45000 })
  const sw = list.locator('[data-test="person-way-row"][data-skill="notebooklm"]').locator('[data-test="person-way-all"]')
  await expect(sw).toBeVisible()
  const b = await sw.boundingBox()
  expect(b.x + b.width).toBeLessThanOrEqual(390.5)
  expect(await noOverflow(p)).toBe(true)
  await shot(p, 'php03-settings-390-dark')
  const tid = await room('표준 공부 휴대폰', null, { said: RESEARCH })
  await open(p, `/projects/${tid}`)
  scripts[NLM_GOAL] = { i: 0 }
  await say(p, STUDY)
  await expect(p.getByTestId('turn-card').last().getByTestId('turn-steps')).toContainText('NotebookLM 에 새 노트북 만들기', { timeout: 20000 })
  expect(await noOverflow(p)).toBe(true)
  await shot(p, 'php03-plan-390-dark')
  await expect.poll(async () => (await tasksOf(tid))[0]?.content.state, { timeout: 90000 }).toBe('done')
  expect(p.errors).toEqual([])
})

test('F-PHP-04 에이전트 모델의 게이트웨이 오류 → 한 번 더 다른 길로 → 두 번째 답만, 오류 글은 화면에 없음', async ({ browser }) => {
  const p = await pageAs(browser, DESK)
  const tid = await room('표준 요약', null, { said: RESEARCH })
  await open(p, `/projects/${tid}`)
  const n0 = agent.calls.length
  agent.next.push(() => [{ type: 'token', content: '자료를 읽는 중이에요…' }, { type: 'error', message: OOM }])
  agent.next.push(() => [{ wait: 3000 }, { type: 'done', content: '표준별로 한 장씩 정리했어요.\n\n- RDF 1.2: 트리플 · 리피케이션\n- SHACL: 모양 규칙으로 검증\n- SPARQL 1.1: 그래프 질의\n- GQL: 속성 그래프 질의 표준' }])
  await say(p, REPORT)
  // while it is sent once more, the card says so (not 「에이전트가 준비하는 중」 — the video's find, 12-20)
  await expect(p.getByTestId('turn-card').last().getByTestId('turn-live')).toContainText('모델 서버 오류 — 다른 방법으로 다시 하는 중', { timeout: 30000 })
  await shot(p, 'php04-retrying-1280')
  await expect(p.locator('.row.r-agent').filter({ hasText: '표준별로 한 장씩 정리했어요' }).last()).toBeVisible({ timeout: 40000 })
  // …and the turn is over with the answer: its card goes (the video's find, 12-20 — it stayed until the next message)
  await expect(p.getByTestId('turn-card')).toHaveCount(0, { timeout: 8000 })
  expect(agent.calls.length - n0).toBe(2)
  const [first, again] = agent.calls.slice(n0)
  expect(again.conversation_id).toBe(first.conversation_id)
  expect(String(again.message)).toContain('the previous attempt at this request stopped partway')
  await noLeakOnScreen(p)
  expect((await answersOf(tid)).filter((m) => !RESEARCH.some(([, t]) => t === m.content.text)).length).toBe(1)
  await shot(p, 'php04-retried-1280')
  expect(p.errors).toEqual([])
})

test('F-PHP-05 한 번 더도 실패 → 사람 말만(오류 글 · 주소 · 링크 미리보기 없음)', async ({ browser }) => {
  const p = await pageAs(browser, DESK)
  const tid = await room('표준 요약 2', null, { said: RESEARCH })
  await open(p, `/projects/${tid}`)
  agent.next.push(() => [{ type: 'error', message: OOM }])
  agent.next.push(() => [{ type: 'error', message: OOM }])
  await say(p, REPORT)
  const msg = p.locator('.row.r-agent').filter({ hasText: '회사 AI 모델 서버가 이 요청을 처리하다 오류를 냈어요' }).last()
  await expect(msg).toBeVisible({ timeout: 40000 })
  await expect(msg).toContainText('한 번 더 해 봤지만')
  await noLeakOnScreen(p)
  await expect(p.locator('.link-card, [data-test="link-preview"]')).toHaveCount(0)
  await shot(p, 'php05-failed-1280')
  expect(p.errors).toEqual([])
})
