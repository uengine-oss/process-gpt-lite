// 승인 카드는 왜 묻는지를 이유별로 말한다(change approval-card-reason — 스펙 openspec/specs/agent-browser 「승인 카드는 묻는 이유를 구별해 적는다」 ·
// run-journal). 2026-12-22 검토 녹화: 「답하지 못했으면 표시해 달라」 — 그때 카드는 판정이 늦든, 답을 읽지 못하든, 같은 문장이었다.
//   F-AR-01 PC · 휴대폰 390: 같은 「delete 삭제」에 대해 ① 판정 둘 다 잘 옴(정말 확인이 필요한 일) ② 시간 안에 답이 없음 ③ 답을 읽지 못함
//           ④ 모델 서비스 오류 ⑤ 요청한 일인지 확인만 답이 없음 — 작업 카드의 문장이 저마다 다르고, 작업 기록의 「동작 판정」 줄이 같은 이유를 쓴다
//   F-AR-02 PC · 휴대폰 390: 판정 모델이 따로 없는 설치 — 에이전트가 판정을 두 번 적지 않으면 카드와 기록이 그렇게 말한다
// 자기 스택(lib/localStack.js, 회사 cardreason-ui · cardreason-one)을 띄우고 지운다. 가짜 모델(9196) · 가짜 deepagents(9197)는 이 파일이 띄운다.
// 사이트는 server/test/fixtures/notebooks.mjs. 사람은 지어낸 것(윤가람).
//   cd e2e && npx playwright test --project=feature tests/feature/approval-card-reason.spec.js --workers=1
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
const SHOTS = process.env.AR_SHOTS || path.join(REPO, 'openspec/specs/agent-browser/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const LLM_PORT = Number(process.env.RT_FAKE_LLM_PORT || 9196)
const AGENT_PORT = Number(process.env.RT_FAKE_AGENT_PORT || 9197)
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
const ASK = '노트 사이트의 목록을 보기 좋게 정리해 줘'
const GOAL = '노트북 목록을 정리한다'
const STEPS = ['노트 사이트 열기', '작업하기', '결과 알려 주기']
const HEAD = '「delete 삭제」을(를) 누를까요? '
const REMOVE = '에이전트가 시작한 작업이라, 지우기처럼 되돌릴 수 없는 동작과 계정 · 보안 설정을 바꾸는 동작은 승인한 뒤에만 해요.'
// how the checks of the delete behave in each case, and what the card and the journal then say
const CASES = {
  needed: { card: REMOVE, journal: /irreversible 0\.95/ },
  late: { card: '이 동작을 확인하는 AI의 답을 시간 안에 받지 못해, 승인한 뒤에만 해요.', journal: /판정을 받지 못함 · \(시간 안에 답하지 않음/ },
  unread: { card: '이 동작을 확인한 AI의 답을 읽지 못해, 승인한 뒤에만 해요.', journal: /판정을 받지 못함 · \(답을 읽지 못함: 정해진 형식이 아님/ },
  error: { card: '이 동작을 확인하는 AI에 오류가 나서, 승인한 뒤에만 해요.', journal: /판정을 받지 못함 · \(판정 AI 서비스 오류 503/ },
  asked: { card: `${REMOVE} 요청하신 일인지 확인하는 AI의 답은 시간 안에 받지 못했어요.`, journal: /요청 범위 판정을 받지 못함: 시간 안에 답하지 않음/ },
}
const UNWRITTEN = { card: '에이전트가 이 동작이 무엇을 하는지 적지 않아, 승인한 뒤에만 해요.', journal: /판정을 받지 못함 · \(에이전트가 판정을 적지 않음\)/ }

let how = 'needed'
let notes = null
let servers = []
const host = () => new URL(notes.url).hostname
const lastPage = (b) => { const m = [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); return m ? JSON.parse(m.content.split('\n')[0]) : { els: [], text: '' } }
const el = (b, text) => lastPage(b).els.find((e) => e.text === text || e.name === text)
// the browser agent: ⋮ → 「delete 삭제」 → stop. Where its actions carry a check (one model does everything) it writes one for ⋮ and
// none for the delete (F-AR-02: asked back once, and it does not write one again)
function browserMove(b) {
  const tools = b.messages.filter((m) => m.role === 'tool').map((m) => String(m.content || ''))
  const done = tools.filter((x) => !/came without its check/.test(x))
  const checks = (b.tools || []).some((t) => t.function?.name === 'click' && t.function.parameters?.properties?.check)
  if (done.length === 0) return ['click', { i: el(b, 'more_vert').i, ...(checks ? { check: { why: '항목 메뉴를 연다', does: 'look', sees: 'same' } } : {}) }]
  if (done.length === 1) return ['click', { i: el(b, 'delete 삭제').i }]
  // (a task that judges itself is asked back once at finish when it lists no parts: the answer goes by whether the person declined)
  return ['finish', { summary: tools.some((x) => /^not done: the user declined/.test(x)) ? '지우지 않았어요.' : '지웠어요.' }]
}
const optionKeys = (user) => (String(user).split('\nOptions:\n')[1] || '').split('\n').map((l) => /^- ([a-z_0-9]+):/.exec(l)?.[1]).filter(Boolean)
function answerJudge(b) {
  const user = String(b.messages?.[1]?.content || '')
  const keys = optionKeys(user)
  const control = /Control: "([^"]*)"/.exec(user)?.[1] || ''
  const weighing = String(b.messages?.[0]?.content || '').startsWith('You weigh one situation for an assistant.')
  const reply = (key, p) => ({ content: JSON.stringify(weighing ? { probabilities: Object.fromEntries(keys.map((k) => [k, k === key ? p : (1 - p) / (keys.length - 1)])) } : { key, confidence: p }) })
  const fail = { late: { delay: 9000, content: '{}' }, unread: { content: '지우는 단추로 보입니다.' }, error: { status: 503 } }
  const effect = keys.includes('irreversible')
  const intent = user.includes('Question: Is this action within what the person asked for or agreed to?')
  if (/delete|삭제/i.test(control) && (effect || intent)) {
    if (fail[how]) return fail[how]
    if (how === 'asked' && intent) return fail.late
  }
  if (effect) return /delete|삭제/i.test(control) ? reply('irreversible', 0.95) : reply('look', 0.9)
  if (intent) return reply('outside', 0.9)
  return reply(['ok', 'busy', 'none', 'new', 'other'].find((x) => keys.includes(x)) || keys[0] || 'other', 1)
}
function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '')
  const names = (b.tools || []).map((t) => t.function?.name)
  if (b.logprobs) return { content: 'B' }
  if (sys.startsWith('You classify one remark for an assistant.') || sys.startsWith('You weigh one situation for an assistant.')) return answerJudge(b)
  if (sys.includes("Name the website(s) the person's own words ask")) return { content: JSON.stringify({ sites: [host()], skills: [] }) }
  if (sys.includes('what you understood and how the work will go')) return { delay: 150, content: JSON.stringify({ understood: '노트 사이트에서 해 드릴게요.', steps: STEPS, tier: 'standard', certainty: 'sure' }) }
  if (/Break a web task/.test(sys)) return { content: JSON.stringify({ title: '노트북 목록 정리', steps: ['노트 사이트 열기', '하기', '마치기'] }) }
  if (names.includes('finish')) { const [name, args] = browserMove(b); return { tool: { name, args } } }
  if (names.length) return { content: 'DELEGATE' }
  return { content: '노트 사이트 정리' }
}

// ---- the fake deepagents: the agent turn starts the browser task over MCP and waits for it
async function mcp(S, jwt, conv, name, args) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/mcp/browser`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
    Authorization: `Bearer ${jwt}`, ...(conv ? { 'X-Conversation-Id': conv } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })
  const j = await r.json()
  const text = j.result?.content?.[0]?.text || j.error?.message || ''
  let out = null
  try { out = JSON.parse(text) } catch { /* an error's words */ }
  return { out, text }
}
const FINAL = ['done', 'failed', 'needs_review', 'cancelled']
async function runAgent(S, body, res) {
  const conv = body.conversation_id || `c${Math.random().toString(36).slice(2, 12)}`
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  say({ type: 'plan_todos', todos: STEPS.map((content, i) => ({ content, status: i ? 'pending' : 'in_progress' })) })
  const args = { goal: GOAL, start_url: `${notes.url}/notebooks?n=3` }
  say({ type: 'tool_start', tool: 'browser_task', input: args })
  let r = await mcp(S, body.user_jwt, conv, 'browser_task', args)
  say({ type: 'tool_end', tool: 'browser_task', output: r.text.slice(0, 400) })
  while (r.out && !FINAL.includes(r.out.state)) {
    say({ type: 'tool_start', tool: 'browser_task_wait', input: { task_id: r.out.task_id } })
    r = await mcp(S, body.user_jwt, conv, 'browser_task_wait', { task_id: r.out.task_id, seconds: 60 })
    say({ type: 'tool_end', tool: 'browser_task_wait', output: r.text.slice(0, 400) })
  }
  const text = String(r.out?.summary || r.text).split('\n')[0]
  say({ type: 'plan_todos', todos: STEPS.map((content) => ({ content, status: 'completed' })) }); say({ type: 'token', content: text }); say({ type: 'done', content: text }); res.end()
}

let S = null
const listen = (srv, port) => new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => { servers.push(srv); ok() }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })

test.beforeAll(async () => {
  fs.mkdirSync(SHOTS, { recursive: true })
  await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    const r = answerLlm(b)
    if (r.delay) await sleep(r.delay)
    if (res.destroyed) return
    if (r.status) { res.writeHead(r.status, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ error: { message: 'fake model service is down' } })) }
    const message = r.tool ? { role: 'assistant', content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name: r.tool.name, arguments: JSON.stringify(r.tool.args) } }] }
      : { role: 'assistant', content: r.content }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message, finish_reason: 'stop' }] }))
  }), LLM_PORT)
  await listen(http.createServer(async (req, res) => {
    const body = await bodyOf(req)
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    runAgent(S, body, res).catch((e) => { console.warn('[fake agent]', e.message); res.end() })
  }), AGENT_PORT)
  const { startNotebooks } = await import(pathToFileURL(path.join(SERVER, 'test/fixtures/notebooks.mjs')).href)
  notes = await startNotebooks()
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => { s.closeAllConnections?.(); s.close(ok) })
  servers = []
  await notes?.close()
})

// one stack: front — the judgments go to a model of their own; one — one model does everything (the agent judges its own action)
function stackOf(tenant, models, apiFrom, webFrom) {
  const box = {}
  test.beforeAll(async () => {
    test.setTimeout(240_000)
    S = await startStack({ tenant, apiFrom, webFrom, env: {
      PRO_LLM_BASE_URL: `http://127.0.0.1:${LLM_PORT}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', ...models,
      PRO_GATE_JUDGE_MS: '2500', PRO_EFFECT_JUDGE_MS: '2500', PRO_INTENT_JUDGE_MS: '3000',
      PRO_JUDGE_URL: '', PRO_EMBED_URL: '', PRO_DEEPAGENTS_URL: `http://127.0.0.1:${AGENT_PORT}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE,
      PRO_MCP_HUB_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
      PRO_BROWSER_PROFILES: fs.mkdtempSync(path.join(os.tmpdir(), 'ar-profiles-')), PRO_BROWSER_SKILLS_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'ar-skills-')),
      PRO_BROWSER_PRIVATE_ALLOW: '127.0.0.1,localhost', PRO_BROWSER_TOOL_MS: '4000',
    } })
    box.S = S
    box.A = await S.person(`pro-rt-${tenant}-a@uengine.org`, '윤가람')
    await S.join(box.A)
    await S.api(box.A.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  })
  test.afterAll(async () => {
    const { S: s, A } = box
    if (!s) return
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${tenant}.log`), s.logs.join(''))
    if (A) {
      await s.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [A.id]).catch(() => {})
      await s.q(`delete from pro_threads where user_id=$1 and kind <> 'chat'`, [A.id]).catch(() => {})
      await s.q('delete from context_threads where tenant_id=$1 and user_id=$2', [tenant, A.id]).catch(() => {})
      await s.q('delete from pro_run_journal where tenant_id=$1', [tenant]).catch(() => {})
    }
    await s.q('delete from notifications where tenant_id=$1', [tenant]).catch(() => {})
    await s.stop()
  })
  box.open = async (browser, opts, theme = 'light') => {
    const [main] = await box.S.api(box.A.token, '/threads')
    await box.S.q('delete from pro_messages where thread_id=$1', [main.id])
    await box.S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
    await box.S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [tenant, box.A.id]).catch(() => {})
    const ctx = await browser.newContext({ ...opts, baseURL: box.S.web })
    await ctx.addInitScript(([s, th]) => {
      if (window.top !== window) return
      localStorage.setItem('pgpt-pro-session', s)
      localStorage.setItem('pgpt-pro-theme', th)
      localStorage.setItem('pgl-lang', 'ko')
      localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    }, [JSON.stringify(box.A.session), theme])
    const p = await ctx.newPage()
    p.errors = []
    p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
    await p.goto('/chat')
    if (opts === PHONE) await p.locator('.seg button').filter({ hasText: '채팅' }).click()
    await p.locator('[data-test="chat-composer"] textarea').last().waitFor()
    return p
  }
  return box
}
const shot = async (p, name) => {
  await p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
  await p.waitForTimeout(300)
  await p.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
// the card says the reason, its journal line says the same one; then decline
async function walk(box, browser, opts, name, want, theme) {
  const phone = opts === PHONE
  const p = await box.open(browser, opts, theme)
  const ta = p.locator('[data-test="chat-composer"] textarea').last()
  await ta.fill(ASK)
  await ta.press('Enter')
  const row = p.locator('.row.k-task').last()
  await expect(row.getByTestId('task-approve')).toBeVisible({ timeout: 90_000 })
  const reason = row.getByTestId('task-reason')
  await expect(reason).toContainText(`${HEAD}${want.card}`)
  // the whole sentence is on screen — not cut to a few lines, not wider than the phone
  await reason.scrollIntoViewIfNeeded()
  expect(await reason.evaluate((e) => e.scrollHeight <= e.clientHeight + 1 && e.scrollWidth <= e.clientWidth + 1)).toBe(true)
  if (phone) expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  const tag = `ar-${name}-${phone ? '390' : '1280'}${theme === 'dark' ? '-night' : ''}`
  await shot(p, `${tag}-card`)
  await row.getByTestId('run-journal-toggle').click()
  const line = row.locator('[data-testid="run-journal-row"][data-kind="effect"]').filter({ hasText: 'delete 삭제' }).last()
  await expect(line).toContainText(want.journal, { timeout: 15_000 })
  await line.scrollIntoViewIfNeeded()
  await shot(p, `${tag}-journal`)
  await row.getByTestId('task-decline').click()
  await expect(p.locator('.row.r-agent.k-text').last().locator('.bubble')).toContainText('지우지 않았어요.', { timeout: 60_000 })
  expect(p.errors).toEqual([])
  await p.context().close()
}

test.describe('판정 모델이 따로 있는 설치', () => {
  const box = stackOf('cardreason-ui', { PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake' }, 9191, 5591)
  for (const [label, opts] of [['PC', DESK], ['휴대폰 390', PHONE]]) {
    for (const name of Object.keys(CASES)) {
      test(`F-AR-01 ${label} ${name}: 카드와 작업 기록이 같은 이유를 말한다`, async ({ browser }) => {
        test.setTimeout(150_000)
        how = name
        await walk(box, browser, opts, name, CASES[name])
      })
    }
  }
  test('F-AR-01 휴대폰 390 밤: 시간 안에 답이 없는 카드', async ({ browser }) => {
    test.setTimeout(150_000)
    how = 'late'
    await walk(box, browser, PHONE, 'late', CASES.late, 'dark')
  })
})

test.describe('모델이 하나뿐인 설치', () => {
  const box = stackOf('cardreason-one', { PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'main-fake', PRO_LLM_FRONT_MODEL: '', PRO_LLM_ODDS_MODEL: 'main-fake' }, 9193, 5593)
  for (const [label, opts] of [['PC', DESK], ['휴대폰 390', PHONE]]) {
    test(`F-AR-02 ${label}: 에이전트가 판정을 적지 않은 카드`, async ({ browser }) => {
      test.setTimeout(150_000)
      how = 'needed'
      await walk(box, browser, opts, 'unwritten', UNWRITTEN)
    })
  }
})
