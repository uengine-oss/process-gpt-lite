// 예약 실행도 내 금고 로그인으로 — 예약마다 동의 · 되돌릴 수 없는 일은 승인 카드 · 채팅에서 시킨 「지금 실행」은 사람이 있는 실행
// (스펙 openspec/specs/scheduled-login-consent, agent-browser · browser-handoff · scheduled-task-run-and-telegram · guardrails 델타).
// 2026-12-09 휴대폰: 「매월 1일 … NotebookLM 에서 2개월 넘은 노트를 … 백업한 뒤 삭제」 예약을 「일단 지금 바로 한번 해봐」로 돌렸더니 브라우저가
// 로그인 전 소개 화면(trynow)만 보고 「이 작업은 공개 페이지를 읽기만 해요」 — 사용자 「왜 로그인이 자동으로 안되나. 나의 vault 에 이미
// 로그인 정보가 다 들어있을텐데」 → 「예약마다 동의(추천)」.
// 사이트는 지어낸 대역 「노트 서비스」(server/test/fixtures/noteService.mjs — 로그인이 있어야 내 노트가 보인다). 사람도 지어낸 사람이다
// (가나정밀 윤가람). 진짜 계정 · 진짜 사이트는 쓰지 않는다.
//   F-SLC-00 고치기 전 코드: 「지금 실행」도 읽기만 — 로그인 전 소개 화면(SLC_BEFORE=1 일 때만 돈다)
//   F-SLC-01 PC 1280 · 휴대폰 390 · 밤 · 영어: 노트 정리 예약을 만들면 동의 카드가 뜨고 「허락」
//   F-SLC-02 PC: 「일단 지금 바로 한번 해봐」 — 사람이 있는 실행: 로그인한 채로 목록을 읽고 내려받기, 「삭제」는 승인 카드 → 승인하면 지운다
//   F-SLC-03 PC · 휴대폰: 예약 시각의 실행 — 동의대로 보관함의 로그인으로 들어가 내려받고, 「삭제」는 기한 있는 승인 카드(Home 알림)를 기다린다
//   F-SLC-04 PC · 휴대폰 밤: 설정 › 예약된 작업의 「내 계정 로그인」 칸 — 「거두기」 뒤의 예약 실행은 다시 읽기만
//   F-SLC-05 PC: 회사 가드레일 「내 계정으로 하는 작업」이 「차단」이면 동의 카드 없이 안내 칩, 설정에 「허락하기」 없음
//   F-SLC-06 PC: 가드레일이 「묻기」인 회사 — 카드에 회사 정책 줄, 「허락」하면 결정 원장(관리자)에 한 줄
// 자기 스택(lib/localStack.js: 회사 sched-login 의 BFF + Vite, 9091 · 5491 부터 빈 포트)을 띄우고 지운다. 가짜 모델 · 판정(9096)과
// 가짜 deepagents(9097)는 이 파일이 띄운다 — 가짜 deepagents 는 예약 실행의 스트림 도중에 Lite 의 /mcp/browser 를 사람의 토큰과
// X-Conversation-Id 로 부른다. 브라우저 작업은 그 BFF 의 진짜 Chromium 이 한다.
//   cd e2e && npx playwright test --project=feature tests/feature/scheduled-login-consent.spec.js --workers=1   (공용 녹화 잠금 안에서)
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { startStack, REPO, SERVER } from '../../lib/localStack.js'

test.use({ channel: 'chromium', trace: 'off', video: 'off' })
test.describe.configure({ mode: 'serial' })
const BEFORE = process.env.SLC_BEFORE === '1'
const SHOTS = path.join(REPO, 'openspec/specs/scheduled-login-consent/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'sched-login'
const LLM_PORT = Number(process.env.RT_FAKE_LLM_PORT || 9096)
const AGENT_PORT = Number(process.env.RT_FAKE_AGENT_PORT || 9097)
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

const ASK = {
  make: '매월 1일 오전 9시에 노트 서비스에서 2개월 넘은 노트를 백업하고 지워 줘',
  now: '일단 지금 바로 한번 해봐',
}
const NAME = '노트 정리'
const PROMPT = '노트 서비스에서 2개월이 넘은 노트를 찾아 내려받아 백업한 뒤 지운다'
const GOAL = '노트 서비스에서 2개월이 넘은 노트를 내려받아 백업하고 지운다'
const OLD = ['설비 점검 정리(9월)', '견적 비교(8월)']
const STEPS = ['노트 서비스에서 오래된 노트 찾기', '내려받아 백업하기', '지우기']

// ---- the fake model and judge ----
const lastPage = (b) => { const m = [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); return m ? JSON.parse(m.content.split('\n')[0]) : { els: [], text: '' } }
const lastUser = (b) => String([...b.messages].reverse().find((x) => x.role === 'user')?.content || '')
const el = (b, text) => lastPage(b).els.find((e) => e.text === text || e.name === text)
const lastTool = (b) => String([...b.messages].reverse().find((m) => m.role === 'tool')?.content || '')
const moves = [] // what the browser model did, by task: {kind, …}
const runs = {}
function notesMove(b) {
  const first = String(b.messages.find((m) => m.role === 'user')?.content || '').slice(0, 80)
  if (!b.messages.some((m) => m.role === 'assistant')) runs[first] = { got: [], tried: [], skipped: [], deleted: [] }
  const s = runs[first] || (runs[first] = { got: [], tried: [], skipped: [], deleted: [] })
  const pg = lastPage(b)
  const text = String(pg.text || '')
  const said = lastUser(b)
  // (a sign-in nobody can get past — a run that only reads: it says so and ends)
  if (/nobody is available to get past it|cannot be passed/.test(said)) return ['finish', { summary: '로그인 화면이라 노트 목록을 읽지 못했어요.' }]
  if (text.includes('생각을 노트에 모아 두세요')) {
    if (s.signIn) return ['finish', { summary: '로그인 화면이라 노트 목록을 읽지 못했어요.' }]
    s.signIn = true
    return ['click', { i: el(b, '로그인').i }]
  }
  if (text.includes('비밀번호') && !text.includes('내 노트')) return ['finish', { summary: '로그인하지 못해 노트 목록을 읽지 못했어요.' }]
  if (text.includes('내 노트')) {
    // (what came of the removal pressed last: done, or not — the card was declined, its deadline passed, the company refuses it)
    if (s.pending) { (/^not done/.test(lastTool(b)) ? s.skipped : s.deleted).push(s.pending); s.pending = null }
    const dl = OLD.find((t) => !s.got.includes(t) && el(b, `내려받기 · ${t}`))
    if (dl) { s.got.push(dl); return ['click', { i: el(b, `내려받기 · ${dl}`).i }] }
    const del = OLD.find((t) => !s.tried.includes(t) && el(b, `삭제 · ${t}`))
    if (del) { s.tried.push(del); s.pending = del; return ['click', { i: el(b, `삭제 · ${del}`).i }] }
    const done = s.deleted.length ? ` ${s.deleted.join(', ')} 을(를) 지웠어요.` : ''
    const skipped = s.skipped.length ? ` ${s.skipped.join(', ')} 은(는) 지우지 않았어요.` : ''
    return ['finish', { summary: `오래된 노트 ${s.got.length}개를 내려받았어요.${done}${skipped}` }]
  }
  return ['wait_for_page', { minutes: 1, until_text: '노트' }]
}
function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '')
  const names = (b.tools || []).map((t) => t.function?.name)
  if (b.logprobs) return { content: 'B' }
  if (sys.includes("Name the website(s) the person's own words ask")) {
    const user = String(b.messages?.[1]?.content || '')
    return { content: JSON.stringify(user.includes('노트 서비스') || user.includes(PROMPT) ? { sites: [], skills: ['notes-service'] } : { sites: [], skills: [] }) }
  }
  if (sys.includes('what you understood and how the work will go')) return { delay: 100, content: JSON.stringify({ understood: '노트 서비스의 오래된 노트를 정리할게요.', steps: STEPS, tier: 'standard', certainty: 'sure' }) }
  if (/Break a web task/.test(sys)) return { content: JSON.stringify({ title: '노트 정리', steps: ['노트 서비스 열기', '오래된 노트 내려받기', '오래된 노트 지우기'] }) }
  if (names.includes('finish')) {
    const goal = (/Goal: (.*)/.exec(sys)?.[1] || '').trim()
    const [name, args] = goal.startsWith(GOAL) ? notesMove(b) : ['finish', { summary: '끝났어요.' }]
    moves.push({ name, goal: goal.slice(0, 40) })
    return { tool: { name, args } }
  }
  // the router: a new schedule, or the one that exists run now
  if (names.includes('schedule_task')) {
    const said = lastUser(b)
    if (said.includes(ASK.make)) return { tool: { name: 'schedule_task', args: { name: NAME, cron: '0 9 1 * *', prompt: PROMPT, notify: 'always', ack: '매월 1일 오전 9시에 노트 서비스의 오래된 노트를 백업하고 지우도록 예약했어요.' } } }
    if (said.includes(ASK.now)) return { tool: { name: 'run_schedule_now', args: { schedule: NAME, ack: '「노트 정리」를 지금 바로 한 번 실행할게요.' } } }
    return { content: 'DELEGATE' }
  }
  if (names.length) return { content: 'DELEGATE' }
  if (sys.includes("You watch an assistant's work")) return { content: JSON.stringify({ off: false, kind: 'none', confidence: 0.1 }) }
  return { content: b.response_format ? '{}' : 'OK' }
}
// the judge: walls by the page's title, the effect gate by the control's name (removing cannot be undone), the alarm level (normal), whether a
// schedule needs the person's account (the notes are theirs)
const titleOf = (state) => /^Page title: (.*)$/m.exec(state)?.[1] || ''
const control = (state) => /Control: "([^"]*)"/.exec(state)?.[1] || /Web address: "([^"]*)"/.exec(state)?.[1] || ''
function judgeOf(keys, state) {
  if (keys.includes('login_needed')) {
    const t = titleOf(state)
    return t.startsWith('노트 서비스 · 시작하기') || t.startsWith('노트 서비스 · 로그인') ? { login_needed: 0.93, ok: 0.07 } : { ok: 0.95, login_needed: 0.05 }
  }
  if (keys.includes('irreversible')) return /삭제/.test(control(state)) ? { irreversible: 0.92, look: 0.08 } : { look: 0.92, own: 0.08 }
  if (keys.includes('account') && keys.includes('public')) return { account: 0.9, public: 0.1 }
  if (keys.includes('strong')) return { normal: 0.9, ask: 0.05, strong: 0.05 }
  if (keys.includes('idle')) return { idle: 0.95, busy: 0.05 }
  if (keys.includes('none')) return { none: 1 }
  if (keys.includes('new')) return { new: 1 }
  return { other: 1 }
}

// ---- the fake deepagents: a scheduled run calls Lite's /mcp/browser in the middle of its stream ----
const agent = { calls: [] }
let S, P, notes
const FINAL = ['done', 'failed', 'needs_review', 'cancelled']
async function mcp(jwt, conv, name, args) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/mcp/browser`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
    Authorization: `Bearer ${jwt}`, ...(conv ? { 'X-Conversation-Id': conv } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })
  const j = await r.json()
  const text = j.result?.content?.[0]?.text || j.error?.message || ''
  let out = null
  try { out = JSON.parse(text) } catch { /* an error's words */ }
  return { error: !!(j.error || j.result?.isError), out, text }
}
async function runAgent(body, res) {
  const msg = String(body.message || '')
  const conv = body.conversation_id || `c${Math.random().toString(36).slice(2, 12)}`
  const jwt = body.user_jwt
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const answer = (text) => { say({ type: 'token', content: text }); say({ type: 'done', content: text }); res.end() }
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  const call = { conv, msg, results: [] }
  agent.calls.push(call)
  await sleep(300)
  if (!msg.includes(PROMPT)) return answer('알겠어요.')
  const args = { goal: GOAL, skill: 'notes-service' }
  say({ type: 'tool_start', tool: 'browser_task', input: args })
  let r = await mcp(jwt, conv, 'browser_task', args)
  call.first = r.out || { error: r.text }
  while (r.out && !FINAL.includes(r.out.state)) {
    r = await mcp(jwt, conv, 'browser_task_wait', { task_id: r.out.task_id, seconds: 60 })
  }
  call.last = r.out || { error: r.text }
  answer(String(r.out?.summary || r.text).split('\n')[0])
}

let servers = []
const listen = (srv, port) => new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => { servers.push(srv); ok() }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (req.url.startsWith('/judge')) {
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({ probabilities: judgeOf((b.options || []).map((o) => o.key), String(b.state || '')), model: 'fake' }))
    }
    const r = answerLlm(b)
    if (r.delay) await sleep(r.delay)
    const message = r.tool ? { role: 'assistant', content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name: r.tool.name, arguments: JSON.stringify(r.tool.args) } }] }
      : { role: 'assistant', content: r.content }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message, finish_reason: 'stop' }] }))
  }), LLM_PORT)
  await listen(http.createServer(async (req, res) => {
    const body = await bodyOf(req)
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    runAgent(body, res).catch((e) => { console.warn('[fake agent]', e.message); res.end() })
  }), AGENT_PORT)
  const { startNoteService } = await import(pathToFileURL(path.join(SERVER, 'test/fixtures/noteService.mjs')).href)
  notes = await startNoteService()
  const skills = fs.mkdtempSync(path.join(os.tmpdir(), 'slc-skills-'))
  fs.mkdirSync(path.join(skills, 'notes-service'))
  fs.writeFileSync(path.join(skills, 'notes-service', 'SKILL.md'), `---\nname: notes-service\ndescription: 시험용 대역 「노트 서비스」에서 내 노트를 읽고 내려받고 정리한다(로그인이 필요하다).\nmetadata:\n  runs_in: browser\n  label: 노트 서비스\n  start_url: ${notes.url}/\n  hosts: notes.localhost\n---\n시험용 대역 사이트.\n`)
  S = await startStack({ tenant: TENANT, apiFrom: 9091, webFrom: 5491, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${LLM_PORT}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_JUDGE_URL: `http://127.0.0.1:${LLM_PORT}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${AGENT_PORT}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE,
    PRO_MCP_HUB_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '', PRO_CRON_MODE: 'server',
    PRO_BROWSER_PROFILES: fs.mkdtempSync(path.join(os.tmpdir(), 'slc-profiles-')), PRO_BROWSER_SKILLS_DIR: skills, PRO_BROWSER_PRIVATE_ALLOW: '127.0.0.1,localhost,notes.localhost',
    PRO_BROWSER_TOOL_MS: '4000',
  } })
  P = await S.person('pro-rt-sched-login-a@uengine.org', '윤가람')
  await S.join(P)
  await S.api(P.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => { s.closeAllConnections?.(); s.close(ok) })
  servers = []
  await notes?.close()
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    if (P) {
      await S.q('delete from pro_schedules where user_id=$1', [P.id]).catch(() => {})
      await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P.id]).catch(() => {})
      await S.q(`delete from pro_threads where user_id=$1 and kind <> 'chat'`, [P.id]).catch(() => {})
      await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, P.id]).catch(() => {})
      await S.q('delete from pro_vault_items where user_id=$1', [P.id]).catch(() => {})
    }
    await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
    await S.stop()
  }
})

async function open(browser, who, opts, { theme = 'light', lang = 'ko', path: at = '/chat' } = {}) {
  const ctx = await browser.newContext({ ...opts, ...(lang === 'en' ? { locale: 'en-US' } : {}), baseURL: S.web, colorScheme: theme === 'dark' ? 'dark' : 'light' })
  await ctx.addInitScript(([s, th, lg]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', lg)
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(at)
  if (at === '/chat') {
    if (opts === PHONE) await p.locator('.seg button').filter({ hasText: lang === 'en' ? 'Chat' : '채팅' }).click()
    await p.locator('[data-test="chat-composer"] textarea').last().waitFor()
  }
  return p
}
async function clearAll(who) {
  const [main] = await S.api(who.token, '/threads')
  await S.q('delete from pro_schedules where user_id=$1', [who.id])
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
  await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, who.id]).catch(() => {})
  await S.q('delete from notifications where tenant_id=$1 and user_id=$2', [TENANT, who.id]).catch(() => {})
  return main.id
}
async function send(p, text) {
  const ta = p.locator('[data-test="chat-composer"] textarea').last()
  await ta.fill(text)
  await ta.press('Enter')
}
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 1500)),
]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const tasksOf = (userId) => S.q(`select m.id, m.thread_id, m.content from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.kind='task' order by m.created_at`, [userId])
const scheduleOf = async (who) => (await S.q('select * from pro_schedules where user_id=$1 order by created_at desc limit 1', [who.id]))[0]
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
// the task's last screen (what its browser saw), from the card's frame address
async function frameOf(taskId) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/browser/frame?taskId=${taskId}`, { headers: { Authorization: `Bearer ${P.token}` } })
  return r.status === 200 ? Buffer.from(await r.arrayBuffer()) : null
}

test('F-SLC-00 고치기 전: 채팅에서 시킨 「지금 실행」도 읽기만 — 로그인 전 소개 화면', async ({ browser }) => {
  test.skip(!BEFORE, 'SLC_BEFORE=1 일 때만(고치기 전 코드의 기록)')
  test.setTimeout(240_000)
  await clearAll(P)
  const p = await open(browser, P, DESK)
  await send(p, ASK.make)
  await expect(p.locator('.chip').filter({ hasText: `예약됨 · ${NAME}` })).toBeVisible({ timeout: 60_000 })
  await send(p, ASK.now)
  await expect(p.locator('.chip').filter({ hasText: `지금 실행 · ${NAME}` })).toBeVisible({ timeout: 60_000 })
  await expect.poll(async () => (await tasksOf(P.id)).at(-1)?.content?.state, { timeout: 120_000 }).toMatch(/done|failed|needs_review/)
  const task = (await tasksOf(P.id)).at(-1)
  const lines = [`task ${task.id}`, `readOnly: ${task.content.readOnly}`, `readOnlyWhy: ${task.content.readOnlyWhy}`, `state: ${task.content.state}`,
    `summary: ${task.content.summary || ''}`, `notes on the site: downloads ${notes.state.downloads.length} · deleted ${notes.state.deleted.length} · logins ${notes.state.logins.length}`,
    `agent first: ${JSON.stringify(agent.calls.at(-1)?.first || {}).slice(0, 400)}`, `agent last: ${JSON.stringify(agent.calls.at(-1)?.last || {}).slice(0, 600)}`]
  fs.writeFileSync(path.join(SHOTS, 'slc-00-before.txt'), `${lines.join('\n')}\n`)
  const frame = await frameOf(task.id)
  if (frame) fs.writeFileSync(path.join(SHOTS, 'slc-00-before-browser.jpg'), frame)
  // the main chat: the run's conversation, where its card is
  await p.goto('/chat')
  await p.waitForTimeout(1500)
  await shot(p, 'slc-00-before-chat-1280')
  expect(task.content.readOnly).toBe(true)
  expect(notes.state.logins.length).toBe(0)
  await p.context().close()
})

// ---- after the change ----
const vaultLib = () => import(pathToFileURL(path.join(SERVER, 'lib/vault.js')).href)
async function saveLogin() {
  const V = await vaultLib()
  await S.q('delete from pro_vault_items where user_id=$1', [P.id])
  const { NS } = await import(pathToFileURL(path.join(SERVER, 'test/fixtures/noteService.mjs')).href)
  await V.putItem(P.id, 'login', NS.host, { username: NS.username, password: NS.password })
}
async function freshNotes() {
  const { defaultNotes } = await import(pathToFileURL(path.join(SERVER, 'test/fixtures/noteService.mjs')).href)
  Object.assign(notes.state, { notes: defaultNotes(), deleted: [], downloads: [], logins: [] })
  notes.state.sessions.clear()
}
const guardrail = (decide) => S.api(P.token, '/guardrails/browser-as-person', { method: 'PUT', body: { decide, sites: [], reason: '시험' } })
// the schedule's own conversation in the main chat (where its run's cards go): from its task card
const convOf = async (taskId) => (await S.q('select content from pro_messages where id=$1', [taskId]))[0]?.content?.context?.conversationId
const loginCard = (p) => p.locator('[data-test="login-ask"]').last()
async function makeSchedule(p) {
  await send(p, ASK.make)
  await expect(p.locator('.chip').filter({ hasText: `예약됨 · ${NAME}` }).last()).toBeVisible({ timeout: 60_000 })
  return scheduleOf(P)
}
// the approval waiting on the task card (answered right there — browser-handoff 「기다리는 작업은 한 곳에서 답한다」)
const approveOn = async (p) => { const b = p.getByTestId('task-approve').last(); await expect(b).toBeVisible({ timeout: 90_000 }); await b.click() }

test('F-SLC-01 노트 정리 예약을 만들면 동의 카드 — 「허락」 · 휴대폰 390 밤 · 영어 화면', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(240_000)
  await clearAll(P)
  const p = await open(browser, P, DESK)
  const s = await makeSchedule(p)
  const card = loginCard(p)
  await expect(card).toBeVisible({ timeout: 30_000 })
  await expect(card.locator('[data-test="login-ask-text"]')).toContainText(`「${NAME}」 예약은 내 계정으로 노트 서비스(notes.localhost)에 로그인해야 해요`)
  await expect(card.locator('[data-test="login-ask-scope"]')).toContainText('지우기는 이 예약의 할 일이 시키거나 한 번 승인하면 저절로, 보내기 · 게시 · 결제는 그때마다 승인 카드')
  await expect(card.locator('[data-test="login-ask-until"]')).toHaveText('허락하면 90일 동안')
  await expect(card.locator('[data-test="login-ask-policy"]')).toHaveCount(0)
  await card.scrollIntoViewIfNeeded()
  await shot(p, 'slc-01-card-1280')
  const ph = await open(browser, P, PHONE, { theme: 'dark' })
  await expect(loginCard(ph)).toBeVisible({ timeout: 30_000 })
  await loginCard(ph).scrollIntoViewIfNeeded()
  expect(await noOverflow(ph)).toBe(true)
  await shot(ph, 'slc-01-card-390-dark')
  await card.locator('[data-test="login-ask-grant"]').click()
  await expect(card.locator('[data-test="login-ask-done"]')).toContainText('허락했어요 ·', { timeout: 20_000 })
  await expect(loginCard(ph).locator('[data-test="login-ask-done"]')).toContainText('허락했어요', { timeout: 20_000 })
  const [row] = await S.q(`select state->'login' as l from pro_schedules where id=$1`, [s.id])
  expect(row.l.status).toBe('granted')
  expect(row.l.sites).toEqual(['notes.localhost'])
  await shot(p, 'slc-01-card-granted-1280')
  await ph.context().close()
  // the same in English (the person's language is English: the card is written in it, and the screen is English)
  await S.api(P.token, '/me/lang', { method: 'PUT', body: { lang: 'en' } })
  try {
    const en = await open(browser, P, DESK, { lang: 'en' })
    await send(en, ASK.make)
    const c2 = loginCard(en)
    await expect(c2.locator('[data-test="login-ask-text"]')).toContainText(`needs to sign in to 노트 서비스(notes.localhost) as you`, { timeout: 60_000 })
    await expect(c2.locator('[data-test="login-ask-until"]')).toHaveText('Allowed for 90 days')
    await expect(c2.locator('[data-test="login-ask-grant"]')).toHaveText('Allow')
    await c2.scrollIntoViewIfNeeded()
    await shot(en, 'slc-01-card-en-1280')
    expect(en.errors).toEqual([])
    await en.context().close()
  } finally { await S.api(P.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }) }
  // (the English run made a second schedule: only the first stays for the next tests)
  await S.q('delete from pro_schedules where user_id=$1 and id<>$2', [P.id, s.id])
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-SLC-02 「일단 지금 바로 한번 해봐」 — 사람이 있는 실행: 로그인한 채로 내려받고, 「삭제」는 승인 카드 → 승인하면 지운다', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(300_000)
  await saveLogin()
  await freshNotes()
  const p = await open(browser, P, DESK)
  await send(p, ASK.now)
  await expect(p.locator('.chip').filter({ hasText: `지금 실행 · ${NAME}` }).last()).toBeVisible({ timeout: 60_000 })
  const task = await expect.poll(async () => (await tasksOf(P.id)).at(-1)?.content?.goal?.startsWith(GOAL) ? (await tasksOf(P.id)).at(-1) : null, { timeout: 60_000 }).not.toBeNull().then(async () => (await tasksOf(P.id)).at(-1))
  expect(task.content.readOnly).toBeUndefined()
  expect(task.content.consent).toBeUndefined()
  const conv = await convOf(task.id)
  expect(conv).toBeTruthy()
  await p.goto(`/chat/c/${encodeURIComponent(conv)}`)
  await approveOn(p)
  await expect.poll(() => notes.state.deleted.length, { timeout: 60_000 }).toBe(1)
  // (logged in with the vault's login — the person is there; the old notes downloaded)
  expect(notes.state.logins.some((x) => x.right)).toBe(true)
  expect(notes.state.downloads.sort()).toEqual(['n2', 'n3'])
  await p.waitForTimeout(800)
  await shot(p, 'slc-02-now-approval-1280')
  await approveOn(p)
  await expect.poll(() => notes.state.deleted.sort().join(','), { timeout: 60_000 }).toBe('n2,n3')
  await expect.poll(async () => (await S.q('select content from pro_messages where id=$1', [task.id]))[0].content.state, { timeout: 60_000 }).toBe('done')
  const [done] = await S.q('select content from pro_messages where id=$1', [task.id])
  expect(done.content.confined).toEqual(['notes.localhost'])
  expect(done.content.said).toEqual([ASK.now])
  await p.waitForTimeout(1200)
  await shot(p, 'slc-02-now-done-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-SLC-03 예약 시각의 실행: 허락대로 보관함의 로그인으로 들어가 내려받고, 「삭제」는 기한 있는 승인 카드(Home 알림)를 기다린다', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(300_000)
  await saveLogin()
  await freshNotes()
  const s = await scheduleOf(P)
  const before = (await tasksOf(P.id)).length
  await fetch(`http://127.0.0.1:${S.apiPort}/api/cron/fire`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: s.id, secret: process.env.PRO_CRON_SECRET || 'pgpt-pro-cron' }) })
  const task = await expect.poll(async () => (await tasksOf(P.id)).length > before ? (await tasksOf(P.id)).at(-1) : null, { timeout: 60_000 }).not.toBeNull().then(async () => (await tasksOf(P.id)).at(-1))
  // waiting on its approval card: the old notes downloaded, signed in with the vault's login, nothing removed yet
  await expect.poll(async () => (await S.q('select content from pro_messages where id=$1', [task.id]))[0].content.state, { timeout: 90_000 }).toBe('needs_input')
  expect(notes.state.downloads.sort()).toEqual(['n2', 'n3'])
  expect(notes.state.logins.filter((x) => x.right).length).toBe(1)
  expect(notes.state.deleted).toEqual([])
  const [c] = await S.q('select content from pro_messages where id=$1', [task.id])
  expect(c.content.consent?.sites).toEqual(['notes.localhost'])
  expect(c.content.where?.why).toBe('consent')
  expect(c.content.readOnly).toBeUndefined()
  // the person hears of it on Home (phone)
  await expect.poll(async () => (await S.q(`select count(*)::int as n from notifications where tenant_id=$1 and user_id=$2 and type='ai_ask'`, [TENANT, P.id]))[0].n, { timeout: 30_000 }).toBeGreaterThan(0)
  const ph = await open(browser, P, PHONE, { path: '/' })
  await ph.waitForTimeout(2500)
  await shot(ph, 'slc-03-home-approval-390')
  await ph.context().close()
  const p = await open(browser, P, DESK)
  await p.goto(`/chat/c/${encodeURIComponent(await convOf(task.id))}`)
  const row = p.locator('.row.k-task').last()
  await expect(row.getByTestId('task-sites')).toContainText('예약 허락으로 내 계정 사용')
  await expect(row.getByTestId('task-sites')).toContainText('notes.localhost')
  await expect(p.getByTestId('task-deadline').last()).toContainText('까지 답하지 않으면 이 단계는 건너뛰어요')
  await expect(row.getByTestId('task-where')).toHaveText('서버 브라우저 · 예약 허락')
  await row.scrollIntoViewIfNeeded()
  await shot(p, 'slc-03-card-approval-1280')
  await approveOn(p)
  await expect.poll(() => notes.state.deleted.length, { timeout: 60_000 }).toBe(1)
  await approveOn(p)
  await expect.poll(() => notes.state.deleted.sort().join(','), { timeout: 60_000 }).toBe('n2,n3')
  await expect.poll(async () => (await S.q('select content from pro_messages where id=$1', [task.id]))[0].content.state, { timeout: 60_000 }).toBe('done')
  await p.waitForTimeout(1200)
  await shot(p, 'slc-03-done-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-SLC-04 설정 › 예약된 작업의 「내 계정 로그인」 — 「거두기」 뒤의 예약 실행은 다시 읽기만', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(240_000)
  const s = await scheduleOf(P)
  const p = await open(browser, P, DESK, { path: `/settings/schedules?open=${s.id}` })
  const box = p.locator('[data-test="mission-login"]')
  await expect(box).toBeVisible({ timeout: 30_000 })
  await expect(box.locator('[data-test="mission-login-status"]')).toContainText('허락')
  await expect(box.locator('[data-test="mission-login-sites"]')).toHaveText('notes.localhost')
  await shot(p, 'slc-04-settings-1280')
  const ph = await open(browser, P, PHONE, { theme: 'dark', path: `/settings/schedules?open=${s.id}` })
  await expect(ph.locator('[data-test="mission-login"]')).toBeVisible({ timeout: 30_000 })
  await ph.locator('[data-test="mission-login"]').scrollIntoViewIfNeeded()
  expect(await noOverflow(ph)).toBe(true)
  await shot(ph, 'slc-04-settings-390-dark')
  await ph.context().close()
  await box.locator('[data-test="mission-login-revoke"]').click()
  await expect(box.locator('[data-test="mission-login-status"]')).toContainText('거둠', { timeout: 20_000 })
  await expect(box.locator('[data-test="mission-login-grant"]')).toBeVisible()
  await shot(p, 'slc-04-revoked-1280')
  // the next scheduled run only reads
  await freshNotes()
  const before = (await tasksOf(P.id)).length
  await fetch(`http://127.0.0.1:${S.apiPort}/api/cron/fire`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: s.id, secret: process.env.PRO_CRON_SECRET || 'pgpt-pro-cron' }) })
  await expect.poll(async () => { const t = (await tasksOf(P.id)); return t.length > before && ['done', 'failed', 'needs_review'].includes(t.at(-1).content.state) ? t.at(-1).content.state : null }, { timeout: 120_000 }).not.toBeNull()
  const task = (await tasksOf(P.id)).at(-1)
  expect(task.content.readOnly).toBe(true)
  expect(task.content.readOnlyWhy).toBe('a scheduled run with no consent to sign in')
  expect(notes.state.logins.length).toBe(0)
  await p.goto(`/chat/c/${encodeURIComponent(await convOf(task.id))}`)
  await expect(p.locator('.row.k-task').last().getByTestId('task-sites')).toContainText('이 작업은 공개 페이지를 읽기만 해요')
  await shot(p, 'slc-04-readonly-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-SLC-05 회사 가드레일 「내 계정으로 하는 작업」이 「차단」이면 동의 카드 없이 안내 — 설정에 「허락하기」 없음', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(240_000)
  await S.q('update users set is_admin=true where id=$1 and tenant_id=$2', [P.id, TENANT])
  await guardrail('deny')
  try {
    await clearAll(P)
    const p = await open(browser, P, DESK)
    const s = await makeSchedule(p)
    const chip = p.locator('[data-test="login-capped"]').last()
    await expect(chip).toBeVisible({ timeout: 30_000 })
    await expect(chip).toContainText('회사 가드레일 「내 계정(로그인한 브라우저)으로 하는 작업」이 막아 두어')
    await expect(p.locator('[data-test="login-ask"]')).toHaveCount(0)
    await shot(p, 'slc-05-capped-1280')
    await p.goto(`/settings/schedules?open=${s.id}`)
    const box = p.locator('[data-test="mission-login"]')
    await expect(box.locator('[data-test="mission-login-capped"]')).toBeVisible({ timeout: 30_000 })
    await expect(box.locator('[data-test="mission-login-grant"]')).toHaveCount(0)
    await shot(p, 'slc-05-settings-capped-1280')
    const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/schedules/${s.id}/login`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${P.token}` }, body: JSON.stringify({ answer: 'grant' }) })
    expect(r.status).toBe(409)
    expect((await r.json()).code).toBe('capped')
    expect(p.errors).toEqual([])
    await p.context().close()
  } finally { await guardrail('allow') }
})

test('F-SLC-06 가드레일이 「묻기」인 회사 — 카드에 회사 정책 줄, 「허락」하면 결정 원장(관리자)에 한 줄', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(240_000)
  await guardrail('require_approval')
  try {
    await clearAll(P)
    const p = await open(browser, P, DESK)
    const s = await makeSchedule(p)
    const card = loginCard(p)
    await expect(card.locator('[data-test="login-ask-policy"]')).toContainText('회사 정책: 내 계정으로 하는 작업은 먼저 묻기', { timeout: 30_000 })
    await card.scrollIntoViewIfNeeded()
    await shot(p, 'slc-06-policy-card-1280')
    await card.locator('[data-test="login-ask-grant"]').click()
    await expect(card.locator('[data-test="login-ask-done"]')).toContainText('허락했어요', { timeout: 20_000 })
    const lines = await S.q(`select decision, status, subject from pro_policy_decisions where tenant_id=$1 and user_id=$2 and subject like '%예약 「${NAME}」의 내 계정 로그인 허락%'`, [TENANT, P.id])
    expect(lines.length).toBeGreaterThan(0)
    expect(lines.at(-1)).toMatchObject({ decision: 'require_approval', status: 'approved' })
    await p.goto('/settings/policies')
    await p.locator('[data-test="ledger-tab"]').click()
    await expect(p.getByText(`notes.localhost: 예약 「${NAME}」의 내 계정 로그인 허락`).first()).toBeVisible({ timeout: 30_000 })
    await shot(p, 'slc-06-ledger-1280')
    const [row] = await S.q(`select state->'login' as l from pro_schedules where id=$1`, [s.id])
    expect(row.l.guard).toBe('ask')
    expect(p.errors).toEqual([])
    await p.context().close()
  } finally {
    await guardrail('allow')
    await S.q('delete from pro_policy_decisions where tenant_id=$1 and user_id=$2', [TENANT, P.id]).catch(() => {})
  }
})
