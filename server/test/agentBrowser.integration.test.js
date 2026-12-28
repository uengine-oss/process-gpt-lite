// 에이전트가 턴 도중에 내장 브라우저를 부른다 — 실제 DB · 실제 로그인 토큰 · 실제 HTTP MCP(/mcp/browser) · 실제 Chromium, 모델 없이
// (2026-11-28 운영: 노트북엘엠에 넣어 달라는 요청에 deepagents 가 브라우저를 못 띄우고 reportlab 으로 PDF 를 만들기 시작했다).
//   · deepagents 는 흉내 낸 스트림(fetch 가로채기) — 시험이 그 스트림 도중에 사람의 토큰 + X-Conversation-Id 로 /mcp/browser 를 부른다
//   · 브라우저 에이전트 · 앞단 계획 · 라우터 · 계획 지킴이는 가짜 모델(HTTP), 판정은 가짜 판정 서버
//   · 사이트는 test/fixtures/studio.mjs(생성을 누르면 몇 초 뒤 다운로드가 생기는 스튜디오)
//   AB-I-01 사람의 메시지에 답하는 턴 도중: 작업 카드가 그 방에 곧바로 서고(목표에 「읽기만」 없음), 계획 카드에 「에이전트 · 브라우저」, 결과는
//           요약 · 메모 · 주소 · 페이지 글 · 받은 파일(파일 카드와 같은 것), 작업이 끝나도 턴이 도는 동안 방은 「일하는 중」, 답은 카드 뒤
//   AB-I-02 다른 사람의 대화 id → 거절(카드 없음) · 다른 사람의 작업 id 로 기다리기 → 없음
//   AB-I-03 턴이 끝난 뒤의 같은 대화(사람이 없음) → 읽기만
//   AB-I-04 오래 걸리는 작업: 4분 안(시험은 1.5초)에 running + task_id 로 돌아오고, 말 전하기는 카드에 「에이전트가 전한 말」, 턴이 먼저 끝나면
//           작업이 끝난 뒤 같은 대화로 이어 하기 한 번(Lite 가 보냄 · composed), 두 번은 없다
//   AB-I-16 Process GPT 채팅방(chat_rooms, 그 사람이 참여자)에서 부르면: Lite 에 방 · 메시지가 하나도 생기지 않고, 따로 연 빈 브라우저에서 읽기만,
//           결과의 structuredContent 에 작업 id — 작업 주소(/api/agent-browser/tasks/:id · frame · ?conversation=)는 주인에게만, 남에게는 404
//   AB-I-17 화면에서 멈추기(POST …/stop): 남에게는 404, 주인이 멈추면 cancelled
//   AB-I-18 다른 사람의 Process GPT 방: 거절하고 「다시 시도하지 마세요」, 아무것도 생기지 않는다 — 방이 없는 대화 · 다른 회사에 사람 없이 둔 방(Lite
//           의 대화)은 예전처럼 그 사람의 방에서 읽기만, 작업 주소는 다른 회사의 주소로는 404
//   AB-I-33 읽기만 하던 에이전트 작업을 사람의 말로 이어 가면(「다시해봐」) 다시 정한다 — 정해지면 내 브라우저에서 그 사이트로, 아니면 다시
//           빈 브라우저에서 읽기만, 사람의 말이 없으면 읽기만 · 같은 카드로 이어도 · 처음 말은 카드에서(예전 카드는 그 앞의 사람이 친 말)
//   AB-I-34 작업이 카드로 고르게 하고 사람이 「소스 0개인 … 노트북을 지우고 새로 만들기」를 고르면, 그 노트북의 「delete 삭제」와 바로 다음 확인
//           「삭제」는 승인 카드 없이 한다 — 의도 판정은 앞단 모델(LLM, 판정 서버가 아님)이 고른 답과 둘레의 글을 읽고, 작업 기록에 decision intent ·
//           covered_by answer · confirm(2026-12-03 녹화 23:11)
//   AB-I-35 (독립 검토 2026-12-04) 고른 답은 한 동작에만: 「가람」을 지우라고 골랐는데 「나래」의 줄을 누르면 승인 카드(다른 항목), 고른 것을
//           지우고 확인한 뒤 두 번째 지우기도 승인 카드 · (확인 검토) 연 단추를 말하지 않는 메뉴는 바로 앞 누름의 줄로 읽고, 그 사이에 다른
//           동작(스크롤)이 있으면 대상을 몰라 승인 카드
// 승인은 세 갈래뿐(2026-11-29 사용자 결정 — lib/browserApprovals.js): 결제 · 보내기 · 되돌릴 수 없는 일만 카드, 다른 공개 사이트 열기와 작업
// 파일 올리기는 카드 없이(AB-I-10 · 13 · 14 · 15 · 19 · 20), 회사가 한 갈래를 「자동」으로 두면 그 카드도 없다(AB-I-22)
// 시험 사람은 고정 주소의 시험 계정(pro-rt-agentbrowser-*), 끝나면 그 사람의 방 · 메시지를 지운다. DB 가 없으면 건너뜀.
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import express from 'express'
import { startStudio } from './fixtures/studio.mjs'
// (this test's made-up site runs on this machine: the server's browser may open it — lib/privateNet.js)
process.env.PRO_BROWSER_PRIVATE_ALLOW = '127.0.0.1,localhost'

// ---- the judge: the page check says the page is fine, a page that is generating is busy; anything else the default ----
const effects = [] // what the effect gate was asked
const INTENT_Q = 'Is this action within what the person asked for or agreed to?'
const serverIntents = [] // the intent question at the judge server (none: it goes to the front model)
const intents = [] // the intent question at the model: {model, state, keys}
// the intent question as a model reads it (lib/browser.js INTENT_OPTIONS — offered keys only): the delete of the notebook the person picked —
// its row is the target — is their answer's, and the dialog's 「삭제」 right after it its confirm; another notebook's row is another item;
// anything else here is outside what they asked for (the other tests' cards stay as they were)
function intentOf(user, keys) {
  const control = /Control: "([^"]*)"/.exec(user)?.[1] || ''
  const target = /Target — [^\n]*: "([^"]*)"/.exec(user)?.[1] || ''
  const named = /picked "소스 0개인 「([^」]*)」/.exec(user)?.[1] || ''
  if (keys.includes('confirm') && control === '삭제' && named && target.includes(named)) return ['confirm', 0.92]
  if (keys.includes('by_answer') && named && /삭제|delete/i.test(control)) return target.includes(named) ? ['by_answer', 0.93] : ['other_item', 0.9]
  return ['outside', 0.9]
}
const judgeServer = await new Promise((r) => {
  const s = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      if (!req.url.startsWith('/judge')) { res.writeHead(404); return res.end() }
      const b = JSON.parse(raw)
      const keys = (b.options || []).map((o) => o.key)
      // (the ArtCraft question every turn asks once — lib/craftIntent.js: not this test's — something else, not counted)
      if (keys.includes('soundcraft')) return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ probabilities: { other: 1 }, model: 'scripted' }))
      effects.push({ state: String(b.state || '') })
      // the effect gate (lib/browser.js EFFECT_OPTIONS): removing cannot be undone, sharing or sending reaches other people, generating is in
      // the person's own workspace, the rest only looks
      const control = /Control: "([^"]*)"/.exec(String(b.state || ''))?.[1] || /Web address: "([^"]*)"/.exec(String(b.state || ''))?.[1] || ''
      if (keys.includes('irreversible')) {
        const p = /삭제|delete|unsubscribe/i.test(control) ? { irreversible: 0.92 } : /공유|보내기/.test(control) ? { send: 0.92 } : /생성/.test(control) ? { own: 0.9 } : { look: 0.9 }
        return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ probabilities: p, model: 'scripted' }))
      }
      // the intent question never comes here: it goes to the front model, an LLM (independent review 2026-12-04 — kept to see that it does not)
      if (b.question === INTENT_Q) {
        serverIntents.push(String(b.state || ''))
        return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ probabilities: { by_answer: 1 }, model: 'scripted' }))
      }
      const p = keys.includes('missing') ? { [String(b.state || '').includes('빠뜨리고 끝낸다') ? 'missing' : 'covered']: 1 } : keys.includes('login_needed') ? { ok: 1 } : keys.includes('idle') ? { busy: 1 } : keys.includes('none') ? { none: 1 } : keys.includes('new') ? { new: 1 } : { other: 1 }
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ probabilities: p, model: 'scripted' }))
    })
  })
  s.listen(0, '127.0.0.1', () => r(s))
})

// ---- the model: the front plan, the router (DELEGATE), the plan guard, the browser's plan and its agent (by the task's goal) ----
const scripts = {} // goal's first line → (body) => [tool, args]
const lastTool = (b) => String([...b.messages].reverse().find((m) => m.role === 'tool')?.content || '')
const lastPage = (b) => { const m = [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); return m ? JSON.parse(m.content.split('\n')[0]) : { els: [], text: '' } }
const el = (b, text) => lastPage(b).els.find((e) => e.text === text || e.name === text)
// the studio: 생성 → wait while 「생성 중」 → 다운로드 → finish (read from the page each time: a look again after words passed on is the same move)
function studio(summary) {
  const s = { gen: false, dl: false }
  return (b) => {
    const page = lastPage(b)
    if (s.dl) return ['finish', { summary }]
    const dl = el(b, '다운로드')
    if (dl) { s.dl = true; return ['click', { i: dl.i }] }
    if (String(page.text || '').includes('생성 중')) return ['wait_for_page', { minutes: 1, gone_text: '생성 중' }]
    if (!s.gen) { s.gen = true; return ['click', { i: el(b, '생성').i }] }
    return ['wait_for_page', { minutes: 1, until_text: '완료' }]
  }
}
const llm = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', async () => {
    const b = JSON.parse(raw || '{}')
    const sys = String(b.messages?.[0]?.content || '')
    const names = (b.tools || []).map((t) => t.function?.name)
    let message
    const judging = sys.startsWith('You classify one remark for an assistant.')
    // (a weight on every option — lib/judge.js allOf: the intent question)
    const weighing = sys.startsWith('You weigh one situation for an assistant.')
    const user = String(b.messages?.[1]?.content || '')
    if (b.logprobs) message = { content: 'B' }
    // (a judgment asked of the LLM: the intent question — on the front model, every option it offers weighed: what the model leans to gets
    // its weight, the rest is spread over the others — and the effect question's second try)
    else if (weighing && user.includes(`Question: ${INTENT_Q}`)) {
      const keys = (user.split('\nOptions:\n')[1] || '').split('\n').map((l) => /^- ([a-z_0-9]+):/.exec(l)?.[1]).filter(Boolean)
      intents.push({ model: b.model, state: user, keys })
      const [key, p] = intentOf(user, keys)
      message = { content: JSON.stringify({ probabilities: Object.fromEntries(keys.map((k) => [k, k === key ? p : (1 - p) / (keys.length - 1)])) }) }
    } else if (judging) message = { content: JSON.stringify({ key: 'look', confidence: 0.9 }) }
    // (the sites the person's words name — lib/agentBrowser.js namedSites: the made-up sites run on this machine)
    else if (sys.includes("Name the website(s) the person's own words ask")) message = { content: JSON.stringify({ sites: /아무 데서나/.test(String(b.messages?.at(-1)?.content || '')) ? [] : ['127.0.0.1'], skills: [] }) }
    else if (sys.includes('what you understood and how the work will go')) message = { content: JSON.stringify({ understood: '스튜디오에서 보고서를 만들어 받아 드릴게요.', steps: ['스튜디오에서 보고서 만들기', '파일 받기'], tier: 'standard', certainty: 'sure' }) }
    else if (/Break a web task/.test(sys)) message = { content: JSON.stringify({ title: String(b.messages[1].content).split('\n')[0].slice(0, 30), steps: ['생성', '기다리기', '받기'] }) }
    else if (names.includes('finish')) {
      const goal = (/Goal: (.*)/.exec(sys)?.[1] || '').trim()
      // (a move may take a while — what the page does meanwhile is part of the check)
      const move = (await scripts[goal]?.(b)) || ['finish', { summary: '끝났어요.' }]
      if (move[0] === 'say') message = { content: move[1] } // (an answer with no tool call)
      else message = { content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name: move[0], arguments: JSON.stringify(move[1]) } }] }
    } else if (names.length) message = { content: 'DELEGATE' }
    else if (sys.includes("You watch an assistant's work")) message = { content: JSON.stringify({ off: false, kind: 'none', confidence: 0.1, steps: [{ n: 1, state: 'done' }, { n: 2, state: 'done' }] }) }
    else message = { content: b.response_format ? '{}' : 'OK' }
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ choices: [{ message: { role: 'assistant', ...message }, finish_reason: 'stop' }] }))
  })
})
await new Promise((r) => llm.listen(0, '127.0.0.1', r))
const NOWHERE = 'http://127.0.0.1:9'
Object.assign(process.env, {
  PRO_LLM_BASE_URL: `http://127.0.0.1:${llm.address().port}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off',
  // (the judge server for the judgments it gives; the LLM, on a front model of its own, for the intent question — as production has one)
  // (the judgments of actions and pages go to the judge server first, as before 2026-12-04 — PRO_EFFECT_JUDGE_MODEL=fast; the front model
  // first is the default since then: test/browserIntent.test.js BI-U-28…33 · e2e F-AB-16 · 17)
  PRO_JUDGE_URL: `http://127.0.0.1:${judgeServer.address().port}/judge`, PRO_JUDGE_LLM: '1', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_EFFECT_JUDGE_MODEL: 'fast', PRO_EMBED_URL: '',
  PRO_CONTEXT_ROUTER_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9', PRO_MCP_HUB_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE,
  PRO_ONTOLOGY_BOLT_URL: '', PRO_BROWSER_SKILLS_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'ab-int-skills-')),
})
delete process.env.PRO_BROWSER_TOOL_MS
delete process.env.PRO_BROWSER_HANDBACK

const { config } = await import('../config.js')
const { q, pool, sessionFor, userFromJwt } = await import('../lib/supa.js')
const turns = await import('../lib/turns.js')
const TP = await import('../lib/turnPlan.js')
const { runTurn, stopTurns } = await import('../lib/agent.js')
const browser = await import('../lib/browser.js')
const { mountConnectors } = await import('../mcp/connectors.js')
const { mainThread } = await import('../lib/store.js')
const { agentBrowserRoutes } = await import('../routes/agentBrowser.js')
const { tenantStore } = await import('../lib/tenantStore.js')
const AB = await import('../lib/agentBrowser.js')
const PT = await import('../lib/projectTopics.js')

const up = await q('select 1').then(() => true, () => false)

// ---- a scripted deepagents: every /chat/stream call is a stream the test writes into ----
const realFetch = globalThis.fetch
const streams = []
let wake = []
const enc = new TextEncoder()
const json = (v) => new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } })
// the context router (AB-I-23 only — config.contextRouterUrl is set there): a project's message goes to this sub-topic, as the router's
// logprob reading picked it in production
let routeTo = null
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (config.contextRouterUrl && u.startsWith(config.contextRouterUrl)) {
    if (u.endsWith('/route') && routeTo) {
      return json({ conversation_id: routeTo.conv, action: 'continue', context: { conversation_id: routeTo.conv, title: routeTo.title, kind: 'conversation' },
        decision: { confidence: 0.97, strategy: 'logprob', notes: [] } })
    }
    return new Response('{}', { status: 404, headers: { 'Content-Type': 'application/json' } })
  }
  if (u.startsWith(config.deepagentsUrl)) {
    const body = opts.body ? JSON.parse(opts.body) : {}
    if (u.endsWith('/chat/stream')) {
      let ctl
      const h = { body, closed: false }
      const rs = new ReadableStream({ start(c) { ctl = c } })
      h.push = (data) => { if (!h.closed) ctl.enqueue(enc.encode(`event: message\ndata: ${JSON.stringify(data)}\n\n`)) }
      h.meta = (conv) => ctl.enqueue(enc.encode(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`))
      h.end = () => { if (!h.closed) { h.closed = true; ctl.close() } }
      opts.signal?.addEventListener('abort', () => { if (!h.closed) { h.closed = true; ctl.error(Object.assign(new Error('aborted'), { name: 'AbortError' })) } })
      streams.push(h)
      for (const w of wake.splice(0)) w()
      return new Response(rs, { headers: { 'Content-Type': 'text/event-stream' } })
    }
    return json({ stopped: false })
  }
  if (/\/servers$|\/bindings$/.test(u)) return json([])
  return realFetch(url, opts)
}
const nth = async (n, ms = 20000) => { const end = Date.now() + ms; while (streams.length < n) { if (Date.now() > end) throw new Error(`no stream #${n}`); await new Promise((r) => { wake.push(r); setTimeout(r, 200) }) } return streams[n - 1] }
const until = async (fn, ms = 20000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return v; await new Promise((r) => setTimeout(r, 50)) } }
const answer = (h, text) => { h.push({ type: 'token', content: text }); h.push({ type: 'done', content: text }); h.end() }

// ---- Lite's MCP route, on a port of its own ----
let mcpUrl, server, site
async function mcp(jwt, conv, name, args) {
  const r = await realFetch(`${mcpUrl}/mcp/browser`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
    Authorization: `Bearer ${jwt}`, ...(conv ? { 'X-Conversation-Id': conv } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })
  const j = await r.json()
  const text = j.result?.content?.[0]?.text || j.error?.message || ''
  let out = text
  try { out = JSON.parse(text) } catch { /* an error's words */ }
  return { error: !!(j.error || j.result?.isError), out, text, structured: j.result?.structuredContent || null }
}
// The task's result, as the agent gets it: browser_task comes back as soon as the browser asks the person (waiting_for_person — the test
// answers that card a moment later) or while it still runs, and the agent then waits for it with browser_task_wait — so does the test
// (whether the call came back before or after the card was answered depends on timing, not on what is tested)
async function outcome(call, jwt = aSession.access_token, conv = CONV) {
  let r = await call
  for (let n = 0; n < 10 && !r.error && ['running', 'waiting_for_person', 'queued'].includes(r.out?.state); n++) r = await mcp(jwt, conv, 'browser_task_wait', { task_id: r.out.task_id, seconds: 20 })
  return r
}
// the task's own address, as Process GPT's screen calls it (the person's own sign-in token)
const api = (jwt, p, opts = {}) => realFetch(`${mcpUrl}/api${p}`, { ...opts, headers: { ...(jwt ? { Authorization: `Bearer ${jwt}` } : {}), ...(opts.headers || {}) } })
// (what server/index.js auth does with a Bearer token, for the routes this file mounts — index.js is never imported in tests)
// (X-Test-Tenant: the request runs in that company, as index.js auth runs one of another company's address)
async function bearerAuth(req, res, next) {
  const jwt = (req.headers.authorization || '').replace(/^Bearer /, '')
  const u = jwt ? await userFromJwt(jwt).catch(() => null) : null
  if (!u) return res.status(401).json({ error: 'unauthorized' })
  req.user = { id: u.id, email: u.email }
  const t = req.headers['x-test-tenant']
  return t ? tenantStore.run({ tenant: String(t) }, next) : next()
}

const A_MAIL = 'pro-rt-agentbrowser-a@uengine.org', B_MAIL = 'pro-rt-agentbrowser-b@uengine.org'
let A, B, aSession, bSession, mainA
const rooms = [] // Process GPT chat rooms this file seeds (chat_rooms), removed at the end
async function chatRoom(people, tenant = config.tenantId) {
  const id = crypto.randomUUID()
  await q(`insert into chat_rooms(id, participants, name, tenant_id) values ($1,$2,'시험 방',$3)`, [id, JSON.stringify(people), tenant])
  rooms.push(id)
  return id
}
const AGENT = { id: 'process-gpt-agent', email: null, username: 'Process GPT Agent', is_agent: true }
// every Lite row of these two people, and any row naming a task
const liteRows = async () => (await q(`select (select count(*)::int from pro_threads where user_id = any($1)) as threads,
  (select count(*)::int from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id = any($1)) as messages`, [[A.id, B.id]]))[0]
const rowsOfTask = async (id) => (await q(`select count(*)::int as n from pro_messages where id::text=$1 or content->>'taskId'=$1`, [id]))[0].n
const msgs = (tid) => q('select id, role, kind, content, created_at from pro_messages where thread_id=$1 order by created_at, id', [tid])
const tasksOf = async (userId) => q(`select m.id, m.thread_id, m.content from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.kind='task' order by m.created_at`, [userId])

before(async () => {
  if (!up) return
  browser.WAIT.everyMs = 150
  site = await startStudio()
  const app = express()
  app.use(express.json({ limit: '2mb' }))
  mountConnectors(app)
  app.use('/api', agentBrowserRoutes(bearerAuth))
  server = http.createServer(app)
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  mcpUrl = `http://127.0.0.1:${server.address().port}`
  ;({ user: A, session: aSession } = await sessionFor(A_MAIL, '시험 에이'))
  ;({ user: B, session: bSession } = await sessionFor(B_MAIL, '시험 비'))
  for (const u of [A, B]) {
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id])
    await q('delete from pro_threads where user_id=$1', [u.id])
  }
  mainA = (await mainThread(A.id)).id
})
after(async () => {
  globalThis.fetch = realFetch
  for (const h of streams) h.end?.()
  if (up && A) {
    for (const u of [A, B]) {
      await browser.close(u.id).catch(() => {})
      fs.rmSync(path.join(browser.PROFILES, u.id), { recursive: true, force: true })
      await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id])
      await q('delete from pro_threads where user_id=$1', [u.id])
      await q('delete from context_threads where user_id=$1 or user_id like $2', [u.id, PT.scopePattern(u.id)]).catch(() => {})
    }
    if (rooms.length) await q('delete from chat_rooms where id = any($1)', [rooms])
  }
  await site?.close()
  fx.srv?.close()
  server?.close()
  llm.close()
  judgeServer.close()
  await pool.end()
})

const CONV = `conv-ab-${crypto.randomBytes(3).toString('hex')}`
const SAID = '스튜디오 사이트에서 오디오 보고서를 만들어서 받아 줘'

test('AB-I-01 사람의 턴 도중의 browser_task: 카드가 그 방에 곧바로, 사람의 것으로 돌고, 결과가 에이전트에게 — 답은 카드 뒤', { skip: !up }, async () => {
  const GOAL = '스튜디오에서 오디오 보고서를 생성하고 다운로드한다'
  scripts[GOAL] = studio('오디오 보고서를 만들어 받았어요.')
  const p = runTurn({ user: { id: A.id, email: A_MAIL, name: '시험 에이' }, session: aSession, threadId: mainA, text: SAID })
  const h = await nth(1)
  h.meta(CONV)
  const turn = await until(() => turns.agentTurnsOf(A.id).find((t) => t.conv === CONV))
  assert.ok(turn, '에이전트 턴이 그 대화를 안다')
  h.push({ type: 'tool_start', tool: 'browser_task', input: { goal: GOAL, start_url: `${site.url}?ms=1500` } })
  const call = mcp(aSession.access_token, CONV, 'browser_task', { goal: GOAL, start_url: `${site.url}?ms=1500` })
  // the card is in the person's room at once, while the agent's turn is still working
  const card = await until(async () => (await msgs(mainA)).find((m) => m.kind === 'task'))
  assert.ok(card, '작업 카드')
  assert.ok(!turn.finished, '턴이 아직 돈다')
  assert.equal(card.content.goal, GOAL, '사람의 작업 — 「읽기만」 꼬리가 없다')
  assert.equal(card.content.byAgent, true, '에이전트가 시작한 작업 — 이어서 해도 그대로')
  assert.ok(await until(() => TP.viewOf(turn)?.handler?.label === '에이전트 · 브라우저'), `계획 카드의 처리 줄: ${TP.viewOf(turn)?.handler?.label}`)
  const r = await call
  assert.equal(r.error, false, r.text)
  assert.equal(r.out.state, 'done', r.text)
  assert.equal(r.out.task_id, card.id)
  assert.match(r.out.summary, /^오디오 보고서를 만들어 받았어요\./)
  assert.ok(r.out.url.startsWith(site.url))
  assert.match(r.out.page_text, /완료/)
  assert.equal(r.out.files?.length, 1)
  assert.match(r.out.files[0].name, /오디오 보고서\.pdf$/)
  const fileCard = (await msgs(mainA)).find((m) => m.kind === 'file' && m.content.taskId === card.id)
  assert.equal(fileCard.content.url, r.out.files[0].url, '받은 파일 = 채팅의 파일 카드')
  assert.match(r.out.files_note, /already in the chat/)
  // the task is over but the turn goes on: the room still says 「working」
  assert.equal((await until(async () => (await q('select status from pro_threads where id=$1', [mainA]))[0].status === 'working')), true)
  h.push({ type: 'tool_end', tool: 'browser_task', output: r.text })
  answer(h, `스튜디오에서 ${r.out.summary}`)
  const done = await p
  const all = await msgs(mainA)
  const at = (m) => all.findIndex((x) => x.id === m.id)
  assert.ok(at(card) < at(done), '답은 작업 카드 뒤')
  assert.match(done.content.text, /오디오 보고서를 만들어 받았어요/)
  assert.match(done.content.plan?.handler?.label || '', /에이전트 · 브라우저/, '답이 남긴 계획에도')
})

test('AB-I-02 다른 사람의 대화 id 는 거절 · 다른 사람의 작업 id 로는 기다릴 수 없다', { skip: !up }, async () => {
  const [bt] = await q(`insert into pro_threads(user_id, kind, title, conversation_id) values ($1,'chat','비의 방',$2) returning id`, [B.id, `${CONV}-b`])
  const before = (await tasksOf(A.id)).length + (await tasksOf(B.id)).length
  const r = await mcp(aSession.access_token, `${CONV}-b`, 'browser_task', { goal: '비의 방에서 읽기', start_url: site.url })
  assert.equal(r.error, true)
  assert.match(r.text, /이 대화를 이 계정에서 찾지 못해 브라우저 작업을 시작하지 않았어요/)
  assert.equal((await tasksOf(A.id)).length + (await tasksOf(B.id)).length, before, '어느 방에도 카드가 없다')
  assert.equal((await msgs(bt.id)).length, 0)
  const [card] = await tasksOf(A.id)
  const w = await mcp(bSession.access_token, null, 'browser_task_wait', { task_id: card.id, seconds: 1 })
  assert.equal(w.error, true)
  assert.match(w.text, /그 task_id 를 찾지 못했어요/)
  const s = await mcp(bSession.access_token, null, 'browser_task_say', { task_id: card.id, text: '멈춰' })
  assert.equal(s.error, true)
  // the owner may
  const mine = await mcp(aSession.access_token, null, 'browser_task_wait', { task_id: card.id, seconds: 1 })
  assert.equal(mine.out.state, 'done')
})

test('AB-I-03 턴이 끝난 뒤 같은 대화에서 부르면 사람이 없으니 읽기만 — 만드는 동작은 하지 않고, 저장된 로그인도 쓰지 않는다', { skip: !up }, async () => {
  const GOAL = '스튜디오 첫 화면의 제목을 읽는다'
  // (the browser's model tries to make something and to fill a saved login: neither happens in a run nobody watches)
  const moves = [(b) => ['click', { i: el(b, '생성').i }], (b) => ['fill_secret', { i: el(b, '파일 고르기').i, field: 'username' }], (b) => ['note', { text: `제목: ${lastPage(b).title}` }], () => ['finish', { summary: '제목은 스튜디오예요.' }]]
  const told = []
  scripts[GOAL] = (b) => { const k = b.messages.filter((m) => m.role === 'tool').length; if (k) told.push(lastTool(b)); return moves[Math.min(k, moves.length - 1)](b) }
  const r = await mcp(aSession.access_token, CONV, 'browser_task', { goal: GOAL, start_url: site.url })
  assert.equal(r.error, false, r.text)
  assert.match(r.out.note || '', /only reads public pages/)
  const card = (await tasksOf(A.id)).at(-1)
  assert.equal(card.thread_id, mainA, '그 대화의 방')
  assert.match(card.content.goal, /^스튜디오 첫 화면의 제목을 읽는다\n\n\(읽기만 하세요/)
  assert.match(told[0], /^not done: nobody is watching this task, so it only reads/, '「생성」은 누르지 않았다')
  assert.match(told[1], /no credential saved/)
  assert.ok(r.out.notes.some((n) => /사람이 없는 작업이라 「생성」은\(는\) 하지 않음/.test(n)), r.out.notes.join(' | '))
  assert.ok(r.out.notes.some((n) => /사람이 없는 작업이라 저장된 로그인를 쓰지 않음/.test(n)), r.out.notes.join(' | '))
  // (the page still waits: 생성 was never pressed)
  assert.match(r.out.page_text, /대기/)
})

test('AB-I-04 오래 걸리는 작업: running 으로 돌아오고, 말 전하기는 카드에, 턴이 먼저 끝나면 같은 대화로 한 번 이어 하기', { skip: !up }, async () => {
  process.env.PRO_BROWSER_TOOL_MS = '1500'
  const GOAL = '스튜디오에서 긴 오디오 보고서를 생성하고 다운로드한다'
  scripts[GOAL] = studio('긴 오디오 보고서를 받았어요.')
  const n0 = streams.length
  const p = runTurn({ user: { id: A.id, email: A_MAIL, name: '시험 에이' }, session: aSession, threadId: mainA, text: '스튜디오에서 긴 오디오 보고서도 만들어 받아 줘' })
  const h = await nth(n0 + 1)
  assert.equal(h.body.conversation_id, CONV, '같은 대화')
  await until(() => turns.agentTurnsOf(A.id).find((t) => t.conv === CONV))
  const t0 = Date.now()
  const r = await mcp(aSession.access_token, CONV, 'browser_task', { goal: GOAL, start_url: `${site.url}?ms=6000` })
  assert.ok(Date.now() - t0 < 5000, '시간 안에 돌아온다')
  assert.equal(r.out.state, 'running', r.text)
  assert.ok(r.out.task_id)
  assert.match(r.out.note, /browser_task_wait/)
  // words passed on: on the card as the agent's, never as the person's
  const s = await mcp(aSession.access_token, CONV, 'browser_task_say', { task_id: r.out.task_id, text: '파일 이름은 그대로 두세요' })
  assert.equal(s.out.ok, true, s.text)
  const steered = await until(async () => (await q('select content from pro_messages where id=$1', [r.out.task_id]))[0].content.steered)
  assert.deepEqual({ text: steered.text, by: steered.by }, { text: '파일 이름은 그대로 두세요', by: 'agent' })
  // the agent ends its turn before the task does
  answer(h, '스튜디오에서 만들고 있어요. 끝나면 이어서 할게요.')
  await p
  // …the task ends, and the agent is handed its result in the same conversation, once
  const hb = await nth(n0 + 2, 60000)
  assert.equal(hb.body.conversation_id, CONV)
  assert.match(hb.body.message, /\(Lite 가 보낸 메시지예요\. 사람이 쓴 말이 아니에요\.\)/)
  assert.match(hb.body.message, new RegExp(`task_id: ${r.out.task_id} · state: done`))
  assert.match(hb.body.message, /browser_task_wait/)
  // nothing the website wrote is in the message: the agent reads the result as a tool result
  assert.doesNotMatch(hb.body.message, /긴 오디오 보고서를 받았어요|오디오 보고서\.pdf|완료/)
  const said = await until(async () => (await msgs(mainA)).filter((m) => m.role === 'user').at(-1))
  assert.equal(said.content.handback.taskId, r.out.task_id)
  assert.equal(said.content.composed, true)
  assert.equal(said.content.text, '브라우저 작업이 끝났어요. 에이전트가 결과를 읽고 남은 일을 이어서 해요.')
  const read = await mcp(aSession.access_token, CONV, 'browser_task_wait', { task_id: r.out.task_id, seconds: 5 })
  assert.match(read.out.summary, /^긴 오디오 보고서를 받았어요\./)
  // (AB-I-01 already brought 「오디오 보고서.pdf」 into this room: the same name again is told apart — 「오디오 보고서 (2).pdf」, change
  // browser-download-names)
  assert.match(read.out.files[0].name, /오디오 보고서( \(\d+\))?\.pdf$/)
  answer(hb, '긴 오디오 보고서를 받았어요. 이어서 정리했어요.')
  await until(async () => (await msgs(mainA)).some((m) => m.role === 'agent' && m.kind === 'text' && /이어서 정리했어요/.test(m.content.text)))
  // never twice
  await new Promise((ok) => setTimeout(ok, 1500))
  assert.equal(streams.length, n0 + 2)
  delete process.env.PRO_BROWSER_TOOL_MS
})

test('AB-I-05 에이전트가 시작한 작업: 사람이 말하지 않은 지우기는 승인 카드에서 멈추고(「취소」면 하지 않음), 자기 작업 공간의 생성은 카드 없이', { skip: !up }, async () => {
  const { startNotebooks } = await import('./fixtures/notebooks.mjs')
  const nb = await startNotebooks()
  try {
    const GOAL = '노트북 목록을 정리한다'
    const told = []
    scripts[GOAL] = (b) => {
      const k = b.messages.filter((m) => m.role === 'tool').length
      if (k) told.push(lastTool(b))
      if (k === 0) return ['click', { i: el(b, 'more_vert').i }]
      if (k === 1) return ['click', { i: el(b, 'delete 삭제').i }]
      return ['finish', { summary: /not done/.test(lastTool(b)) ? '지우지 않았어요.' : '지웠어요.' }]
    }
    const n0 = streams.length
    const p = runTurn({ user: { id: A.id, email: A_MAIL, name: '시험 에이' }, session: aSession, threadId: mainA, text: '노트북 사이트의 목록을 보기 좋게 정리해 줘' })
    const h = await nth(n0 + 1)
    await until(() => turns.agentTurnsOf(A.id).find((t) => t.conv === CONV))
    const call = mcp(aSession.access_token, CONV, 'browser_task', { goal: GOAL, start_url: `${nb.url}/notebooks?n=3` })
    // the press waits on the person's approval card, naming the control and the site
    const card = await until(async () => (await msgs(mainA)).find((m) => m.kind === 'choice' && m.content.approval && m.content.state === 'pending'), 30000)
    assert.ok(card, '승인 카드')
    assert.match(card.content.question, /「delete 삭제」을\(를\) 누를까요\? 에이전트가 시작한 작업이라/)
    const task = (await tasksOf(A.id)).at(-1)
    assert.equal(task.content.state, 'needs_input')
    assert.equal(task.content.need, 'approve')
    // the judgment read the person's own words — not the goal the agent wrote
    const asked = effects.filter((e) => e.state.includes('Control: "delete 삭제"')).at(-1).state
    assert.match(asked, /"노트북 사이트의 목록을 보기 좋게 정리해 줘"/)
    assert.doesNotMatch(asked, /노트북 목록을 정리한다/)
    await browser.answerCard(A.id, card.id, '취소')
    const r = await outcome(call)
    assert.equal(r.out.state, 'done', r.text)
    assert.match(r.out.summary, /^지우지 않았어요\./)
    assert.match(told[1], /^not done: the user declined/)
    assert.equal(r.out.page_text.match(/제목 없는 노트북/g)?.length, 3, '목록은 그대로')
    answer(h, '지우지 않고 그대로 두었어요.')
    await p
  } finally { await nb.close() }
  // making something in the person's own workspace (AB-I-01's 「생성」) went on without a card
  assert.ok(effects.some((e) => e.state.includes('Control: "생성"')))
  const approvals = (await msgs(mainA)).filter((m) => m.kind === 'choice' && m.content.approval)
  assert.equal(approvals.length, 1, '승인 카드는 지우기 하나뿐')
})

test('AB-I-36 끝내기 전 확인: 도구 없이 글로 끝내도, finish 로 끝내도 빠진 일이 있으면 돌려보내고, 그래도 남으면 「남은 일 있음」(2026-12-27 · 12-28)', { skip: !up }, async () => {
  const { startNotebooks } = await import('./fixtures/notebooks.mjs')
  const nb = await startNotebooks()
  try {
    for (const how of ['say', 'finish']) {
      const GOAL = `빠뜨리고 끝낸다 ${how}`
      let ends = 0
      const heard = []
      scripts[GOAL] = (b) => {
        if (!b.messages.some((m) => m.role === 'tool')) return ['note', { text: '노트북 셋' }]
        heard.push(b.messages.filter((m) => m.role === 'user' && /^Not finished yet/.test(String(m.content))).length)
        ends++
        return how === 'say' ? ['say', `글로 끝냄 ${ends}`] : ['finish', { summary: `글로 끝냄 ${ends}` }]
      }
      const n0 = streams.length
      const p = runTurn({ user: { id: A.id, email: A_MAIL, name: '시험 에이' }, session: aSession, threadId: mainA, text: '노트북 사이트의 목록을 봐 줘' })
      const h = await nth(n0 + 1)
      await until(() => turns.agentTurnsOf(A.id).find((t) => t.conv === CONV))
      const r = await outcome(mcp(aSession.access_token, CONV, 'browser_task', { goal: GOAL, start_url: `${nb.url}/notebooks?n=3` }))
      // (still not done after it was sent back: never 「done」 — change browser-finish-across-pc)
      assert.equal(r.out.state, 'needs_review', r.text)
      assert.ok(r.out.left?.length && r.out.left_note, r.text)
      assert.match(r.out.summary, /아직 끝나지 않았어요[\s\S]*글로 끝냄 2|^글로 끝냄 2/, how)
      assert.deepEqual(heard, [0, 1], how)
      answer(h, '봤어요.')
      await p
    }
  } finally { await nb.close() }
})

test('AB-I-06 멈추기: 그 턴에서 에이전트가 시작한 작업도 멈추고, 이어 하기는 없다', { skip: !up }, async () => {
  process.env.PRO_BROWSER_TOOL_MS = '1500'
  const { stopTurns } = await import('../lib/agent.js')
  const GOAL = '스튜디오에서 멈출 오디오 보고서를 생성한다'
  scripts[GOAL] = studio('받았어요.')
  const n0 = streams.length
  const p = runTurn({ user: { id: A.id, email: A_MAIL, name: '시험 에이' }, session: aSession, threadId: mainA, text: '스튜디오에서 아주 긴 보고서를 만들어 줘' })
  const h = await nth(n0 + 1)
  void h
  await until(() => turns.agentTurnsOf(A.id).find((t) => t.conv === CONV))
  const r = await mcp(aSession.access_token, CONV, 'browser_task', { goal: GOAL, start_url: `${site.url}?ms=20000` })
  assert.equal(r.out.state, 'running', r.text)
  await stopTurns({ user: { id: A.id, email: A_MAIL, name: '시험 에이' }, session: aSession, threadId: mainA })
  await p
  const card = await until(async () => { const [m] = await q('select content from pro_messages where id=$1', [r.out.task_id]); return m.content.state === 'cancelled' ? m : null }, 15000)
  assert.ok(card, '작업 카드가 멈췄다')
  assert.match(card.content.summary, /에이전트의 답을 멈춰서 이 작업도 멈췄어요/)
  await new Promise((ok) => setTimeout(ok, 2000))
  assert.equal(streams.length, n0 + 1, '이어 하기 없음')
  delete process.env.PRO_BROWSER_TOOL_MS
})

// ---- a made-up site for the navigation, upload and cookie checks ----
const fx = { hits: [], srv: null, url: '' }
const SECRET = `person-secret-${crypto.randomBytes(3).toString('hex')}`
async function fixture() {
  if (fx.srv) return fx
  fx.srv = http.createServer((req, res) => {
    fx.hits.push(`${req.method} ${req.url.split('?')[0]}`)
    const page = (body, head = {}) => { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', ...head }); res.end(`<!doctype html><html lang="ko"><meta charset="utf-8"><title>시험 사이트</title><body>${body}</body></html>`) }
    if (req.url.startsWith('/form')) return page('<h1>양식</h1><form method="post" action="/submit"><input name="x" value="1" aria-label="값"><button>보내기</button></form>')
    if (req.url.startsWith('/submit')) return page('<p>보냈어요</p>')
    if (req.url.startsWith('/unsubscribe')) return page('<p>구독을 해지했어요</p>')
    if (req.url.startsWith('/set-cookie')) return page('<p>쿠키를 저장했어요</p>', { 'Set-Cookie': `sid=${SECRET}; Path=/; Max-Age=3600` })
    if (req.url.startsWith('/show-cookie')) return page(`<p>cookie: ${String(req.headers.cookie || '(none)').replace(/[<>&]/g, '')}</p>`)
    const other = `http://localhost:${fx.srv.address().port}`
    if (req.url.startsWith('/links')) return page(`<h1>링크</h1><a href="${other}/away">다른 곳으로</a><form action="/stay" method="get"><button type="submit" formaction="${other}/away-form">양식 보내기</button></form>`)
    if (req.url.startsWith('/redirect-during')) return page(`<p>기다리는 화면</p><script>if(!sessionStorage.getItem('d')){sessionStorage.setItem('d','1');setTimeout(()=>{location.href='${other}/landing'},400)}</script>`)
    if (req.url.startsWith('/redirect-later')) return page(`<p>대기 화면</p><button onclick="fetch('/pressed')">누르기</button><script>if(!sessionStorage.getItem('l')){sessionStorage.setItem('l','1');setTimeout(()=>{location.href='${other}/landing'},700)}</script>`)
    if (req.url.startsWith('/landing')) return page('<p>도착</p><button onclick="fetch(\'/pressed\')">누르기</button>')
    if (req.url.startsWith('/share')) return page('<h1>공유</h1><button id="up" onclick="document.getElementById(\'f\').click()">공유하며 올리기</button><input id="f" type="file" hidden>')
    page('<p>시험 사이트</p>')
  })
  await new Promise((r) => fx.srv.listen(0, '127.0.0.1', r))
  fx.url = `http://127.0.0.1:${fx.srv.address().port}`
  return fx
}
const toldOf = (goal) => { const told = []; return { told, script: (moves) => { scripts[goal] = (b) => { const k = b.messages.filter((m) => m.role === 'tool').length; if (k) told.push(lastTool(b)); return moves[Math.min(k, moves.length - 1)](b) } } } }

test('AB-I-07 브라우저의 이동은 웹 주소(http · https)만 — 사람이 채팅에서 시킨 작업에서도, 에이전트가 시작한 작업에서도', { skip: !up }, async () => {
  const f = await fixture()
  const n0 = f.hits.filter((h) => h.startsWith('POST')).length
  // a task the person started in the chat
  const CHAT = '양식 페이지에서 이동해 본다(채팅)'
  const c = toldOf(CHAT)
  c.script([() => ['goto', { url: 'javascript:document.forms[0].submit()' }], () => ['note', { text: '이동하지 않음' }], () => ['finish', { summary: '이동하지 않았어요.' }]])
  const r1 = await browser.runBrowserTask({ userId: A.id, threadId: mainA, goal: CHAT, startUrl: `${f.url}/form`, own: true })
  assert.match(c.told[0], /^refused: the browser only opens web addresses \(http or https\)/)
  assert.equal(r1.state, 'done')
  // a task the agent started (nobody watching here)
  const AGENT = '양식 페이지에서 이동해 본다(에이전트)'
  const a = toldOf(AGENT)
  a.script([() => ['goto', { url: 'javascript:document.forms[0].submit()' }], () => ['goto', { url: 'data:text/html,<p>x</p>' }], () => ['note', { text: '이동하지 않음' }], () => ['finish', { summary: '이동하지 않았어요.' }]])
  const r2 = await mcp(aSession.access_token, null, 'browser_task', { goal: AGENT, start_url: `${f.url}/form` })
  assert.equal(r2.error, false, r2.text)
  assert.match(a.told[0], /^refused: the browser only opens web addresses/)
  assert.match(a.told[1], /^refused: the browser only opens web addresses/)
  // no form request went out
  assert.equal(f.hits.filter((h) => h.startsWith('POST')).length, n0)
  assert.ok(!f.hits.includes('POST /submit'))
})

test('AB-I-08 에이전트가 시작한 작업: 되돌릴 수 없는 주소(구독 해지)를 여는 것은 승인 카드 · 공유하며 올리는 단추도 승인 카드(보내기 · 공유)', { skip: !up }, async () => {
  const f = await fixture()
  const n0 = streams.length
  const p = runTurn({ user: { id: A.id, email: A_MAIL, name: '시험 에이' }, session: aSession, threadId: mainA, text: '시험 사이트에서 목록을 보기 좋게 정리해 줘' })
  const h = await nth(n0 + 1)
  if (!h.body.conversation_id) h.meta(CONV)
  await until(() => turns.agentTurnsOf(A.id).find((t) => t.conv === CONV))
  const GOAL = '시험 사이트의 구독 정리'
  const g = toldOf(GOAL)
  g.script([() => ['goto', { url: `${f.url}/unsubscribe?u=1` }], (b) => ['finish', { summary: /^not done/.test(lastTool(b)) ? '열지 않았어요.' : '열었어요.' }]])
  const call = mcp(aSession.access_token, CONV, 'browser_task', { goal: GOAL, start_url: `${f.url}/` })
  const card = await until(async () => (await msgs(mainA)).find((m) => m.kind === 'choice' && m.content.approval && m.content.state === 'pending' && /unsubscribe/.test(m.content.question)), 30000)
  assert.ok(card, '승인 카드')
  assert.match(card.content.question, /주소를 열까요\? 에이전트가 시작한 작업이라/)
  // the task's card says where it may work (the sites the person's words name)
  const task = (await tasksOf(A.id)).at(-1)
  assert.deepEqual(task.content.sites, ['127.0.0.1'])
  await browser.answerCard(A.id, card.id, '취소')
  const r = await outcome(call)
  assert.match(r.out.summary, /^열지 않았어요/)
  assert.ok(!f.hits.some((x) => x.startsWith('GET /unsubscribe')), '그 주소는 열리지 않았다')
  assert.ok(f.hits.includes('GET /'), '시작 페이지는 열렸다')
  answer(h, '정리했어요.')
  await p
  // a control that is not a file field, pressed to open the picker, that shares as it uploads: the card too (send — a task the agent started)
  const UP = '시험 사이트에 파일 올리기'
  const u = toldOf(UP)
  u.script([(b) => { const e = el(b, '공유하며 올리기'); return e ? ['attach_file', { i: e.i, name: 'a.pdf' }] : ['finish', { summary: '단추가 없어요.' }] }, (b) => ['finish', { summary: /^not done/.test(lastTool(b)) ? '올리지 않았어요.' : '올렸어요.' }]])
  const run = browser.runBrowserTask({ userId: A.id, threadId: mainA, goal: UP, startUrl: `${f.url}/share`, own: true, byAgent: true, said: ['시험 사이트에서 파일 정리해 줘'], sites: ['127.0.0.1'],
    files: [{ name: 'a.pdf', url: 'https://files.example/a.pdf' }] })
  const card2 = await until(async () => (await msgs(mainA)).find((m) => m.kind === 'choice' && m.content.approval && m.content.state === 'pending' && /공유하며 올리기/.test(m.content.question)), 30000)
  assert.ok(card2, '올리기 단추의 승인 카드')
  await browser.answerCard(A.id, card2.id, '취소')
  const r2 = await run
  assert.match(r2.summary, /^올리지 않았어요/)
  assert.match(u.told[0], /^not done: the user declined/)
})

test('AB-I-09 사람이 없는 에이전트의 작업은 그 사람의 브라우저에 저장된 쿠키 · 로그인을 보지 못한다(따로 연 빈 브라우저)', { skip: !up }, async () => {
  const f = await fixture()
  const SET = '쿠키를 저장해 본다', SEE = '쿠키를 본다(채팅)', AGENT = '쿠키를 본다(에이전트)'
  for (const g of [SET, SEE, AGENT]) scripts[g] = (b) => (b.messages.some((m) => m.role === 'tool') ? ['finish', { summary: '봤어요.' }] : ['note', { text: lastPage(b).text || '-' }])
  await browser.runBrowserTask({ userId: A.id, threadId: mainA, goal: SET, startUrl: `${f.url}/set-cookie`, own: true })
  const seen = await browser.runBrowserTask({ userId: A.id, threadId: mainA, goal: SEE, startUrl: `${f.url}/show-cookie`, own: true })
  assert.match(seen.pageText, new RegExp(SECRET), '그 사람의 브라우저에는 쿠키가 있다')
  const r = await mcp(aSession.access_token, null, 'browser_task', { goal: AGENT, start_url: `${f.url}/show-cookie` })
  assert.equal(r.error, false, r.text)
  assert.doesNotMatch(r.out.page_text, new RegExp(SECRET))
  assert.match(r.out.page_text, /cookie: \(none\)/)
  assert.match(r.out.note, /only reads public pages/)
  const card = (await tasksOf(A.id)).at(-1)
  assert.equal(card.content.readOnly, true)
  assert.equal(card.content.where?.why, 'fresh')
  // the person's own browser still has it afterwards (the empty one was its own, and is gone)
  const again = await browser.runBrowserTask({ userId: A.id, threadId: mainA, goal: SEE, startUrl: `${f.url}/show-cookie`, own: true })
  assert.match(again.pageText, new RegExp(SECRET))
})

test('AB-I-10 사람이 말한 사이트 밖: 다른 공개 사이트는 카드 없이 열린다 — 시작 주소가 되돌릴 수 없는 일을 하는 주소(구독 해지)면 그 동작의 승인 카드 하나, 「취소」면 열리지 않는다', { skip: !up }, async () => {
  const f = await fixture()
  const other = f.url.replace('127.0.0.1', 'localhost') // the same made-up site under another name: not a site the person named
  const n0 = streams.length
  const p = runTurn({ user: { id: A.id, email: A_MAIL, name: '시험 에이' }, session: aSession, threadId: mainA, text: '시험 사이트에서 목록을 정리해 줘' })
  const h = await nth(n0 + 1)
  if (!h.body.conversation_id) h.meta(CONV)
  await until(() => turns.agentTurnsOf(A.id).find((t) => t.conv === CONV))
  const hostCards = async () => (await msgs(mainA)).filter((m) => m.kind === 'choice' && m.content.approval && m.content.question.startsWith('localhost 을(를) 열까요?'))
  // a start address on another host that does something: no host card — the address itself is judged, and it cannot be undone
  const START = '다른 이름의 시작 주소'
  scripts[START] = (b) => ['finish', { summary: lastPage(b).url === 'about:blank' || !lastPage(b).url ? '열지 않았어요.' : '열었어요.' }]
  const unsub0 = f.hits.filter((x) => x.startsWith('GET /unsubscribe')).length
  const call = mcp(aSession.access_token, CONV, 'browser_task', { goal: START, start_url: `${other}/unsubscribe?u=2` })
  const c1 = await pendingCard((q) => /주소를 열까요\? 에이전트가 시작한 작업이라, 지우기처럼 되돌릴 수 없는 동작/.test(q) && q.includes('/unsubscribe?u=2'))
  assert.ok(c1, '시작 주소의 동작 카드')
  await browser.answerCard(A.id, c1.id, '취소')
  const r1 = await outcome(call)
  assert.equal(r1.error, false, r1.text)
  assert.equal(f.hits.filter((x) => x.startsWith('GET /unsubscribe')).length, unsub0, '그 주소는 열리지 않았다')
  // going to another host from a named one, for a page that only shows something: no card at all — the judgment lets it open
  const GO = '다른 이름으로 옮겨 가기'
  const g = toldOf(GO)
  g.script([() => ['goto', { url: `${other}/look-only` }], (b) => ['finish', { summary: lastTool(b) === 'ok' ? '옮겼어요.' : '옮기지 않았어요.' }]])
  const before = effects.length
  const r2 = await mcp(aSession.access_token, CONV, 'browser_task', { goal: GO, start_url: `${f.url}/` })
  assert.equal(r2.out.state, 'done', r2.text)
  assert.match(r2.out.summary, /^옮겼어요/)
  assert.ok(f.hits.includes('GET /look-only'), '열렸다')
  assert.ok(effects.slice(before).some((e) => e.state.includes('/look-only')), '그 주소도 판정을 거쳤다')
  assert.equal((await hostCards()).length, 0, '「<호스트> 을(를) 열까요?」 카드는 없다')
  answer(h, '정리했어요.')
  await p
})

test('AB-I-11 사람의 말에 사이트가 없는 에이전트 작업은 전체가 임시 브라우저에서 읽기만', { skip: !up }, async () => {
  const f = await fixture()
  const n0 = streams.length
  const p = runTurn({ user: { id: A.id, email: A_MAIL, name: '시험 에이' }, session: aSession, threadId: mainA, text: '아무 데서나 공개된 내용을 찾아 읽어 줘' })
  const h = await nth(n0 + 1)
  if (!h.body.conversation_id) h.meta(CONV)
  await until(() => turns.agentTurnsOf(A.id).find((t) => t.conv === CONV))
  const GOAL = '공개된 쿠키 페이지 읽기'
  scripts[GOAL] = (b) => (b.messages.some((m) => m.role === 'tool') ? ['finish', { summary: '읽었어요.' }] : ['note', { text: lastPage(b).text || '-' }])
  const r = await mcp(aSession.access_token, CONV, 'browser_task', { goal: GOAL, start_url: `${f.url}/show-cookie` })
  assert.equal(r.error, false, r.text)
  assert.match(r.out.note, /name no site to work on/)
  assert.doesNotMatch(r.out.page_text, new RegExp(SECRET), '그 사람의 쿠키가 없는 브라우저')
  const card = (await tasksOf(A.id)).at(-1)
  assert.deepEqual({ readOnly: card.content.readOnly, why: card.content.where?.why }, { readOnly: true, why: 'fresh' })
  answer(h, '읽었어요.')
  await p
})

test('AB-I-12 에이전트가 시작한 작업은 결제 정보를 넣지 않는다', { skip: !up }, async () => {
  const f = await fixture()
  const GOAL = '양식에 카드 번호 넣기'
  const g = toldOf(GOAL)
  g.script([(b) => ['fill_secret', { i: el(b, 'x').i, field: 'card_number' }], () => ['finish', { summary: '넣지 않았어요.' }]])
  const r = await browser.runBrowserTask({ userId: A.id, threadId: mainA, goal: GOAL, startUrl: `${f.url}/form`, own: true, byAgent: true, said: ['시험 사이트에서 양식을 채워 줘'], sites: ['127.0.0.1'] })
  assert.equal(g.told[0], 'refused: 결제 정보는 에이전트 작업에서 넣지 않아요 — 채팅에서 직접 시켜 주세요 (payment details are never filled in a task the agent started; do not try another way, tell the person)')
  assert.ok(r.notes.includes('결제 정보는 에이전트 작업에서 넣지 않아요 — 채팅에서 직접 시켜 주세요'))
  // (no card asking which saved card to use, nor one asking to save a card)
  assert.equal((await msgs(mainA)).filter((m) => m.kind === 'vault' && m.content.kind === 'card' && m.content.state === 'pending').length, 0)
})

// a turn of the person's (sites the words name: 127.0.0.1), for a few browser tasks of the agent's
async function personTurn(text) {
  const n0 = streams.length
  const p = runTurn({ user: { id: A.id, email: A_MAIL, name: '시험 에이' }, session: aSession, threadId: mainA, text })
  const h = await nth(n0 + 1)
  if (!h.body.conversation_id) h.meta(CONV)
  await until(() => turns.agentTurnsOf(A.id).find((t) => t.conv === CONV))
  return { done: async () => { answer(h, '정리했어요.'); await p } }
}
// 「승인」 on the card itself (as /api/choices/:id does — an approval is never given from a notification)
const approveOnCard = async (card) => {
  await q(`update pro_messages set content = content || $2::jsonb where id=$1`, [card.id, JSON.stringify({ state: 'answered', value: '승인' })])
  browser.resume(A.id, 'The user chose: 승인. Continue with that choice.')
}
// (the call comes back as soon as the task asks the person; the task goes on after the answer — wait for its end)
const taskEnded = (goal) => until(async () => { const t = (await tasksOf(A.id)).reverse().find((m) => String(m.content.goal || '').startsWith(goal)); return t && ['done', 'needs_review', 'failed', 'cancelled', 'stopped', 'error'].includes(t.content.state) }, 30000)
const pendingCard = (test) => until(async () => (await msgs(mainA)).find((m) => m.kind === 'choice' && m.content.approval && m.content.state === 'pending' && test(m.content.question)), 30000)

// ---- a file the agent made, given to the task by name (2026-11-29 production: NotebookLM could not import a blog link, and the PDF the
// agent had made in the room never reached the site) ----
//   AB-I-19 에이전트가 만든 PDF 를 browser_task 의 files 로 넘긴다(「파일을 만들어 놨어. 얘가 pdf로. 근데 여기 올리지를 못 하고 있어」): 작업의
//           파일(에이전트가 준 것)이 되고, 사람의 말이 그 파일을 말하지 않았어도 사람이 말한 사이트에는 카드 없이 올라간다(2026-11-29) — 사람이
//           말하지 않은 사이트에는 올리기 전에 승인 카드. 못 찾은 이름 · 다른 사람의 방에 있는 파일은 결과에 「못 찾음」(다른 작업을 시작하지 말라는 말과 함께)
//   AB-I-20 같은 턴에 에이전트가 쓴 PDF(카드는 답 뒤에 선다)도 files 로 찾는다 — 에이전트가 준 파일, 카드 없이 올라가고, 답 뒤에 파일 카드
//   AB-I-21 작업에 같은 이름의 파일이 둘이면 attach_file 은 어느 것도 올리지 않는다 · 한글 조합이 다른 이름은 같은 이름
const { PGPT_ROOT } = await import('../lib/paths.js')
const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n')
const madeDirs = []
after(() => { for (const d of madeDirs) fs.rmSync(d, { recursive: true, force: true }) })
// a PDF the agent made in a room: in its workspace, and its file card in the chat (card: false — not yet, as in the turn that writes it)
// → its workspace path
async function madePdf(threadId, name, { card = true } = {}) {
  const rel = `/workspace/.bpmn/ab-files-${crypto.randomBytes(3).toString('hex')}/${name}`
  const host = path.join(PGPT_ROOT, 'services/deepagents/workspace', config.tenantId, rel.slice('/workspace/'.length))
  fs.mkdirSync(path.dirname(host), { recursive: true })
  fs.writeFileSync(host, PDF)
  madeDirs.push(path.dirname(host))
  if (card) await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','file',$2)`, [threadId, { name, path: rel, size: PDF.length }])
  return rel
}
const byType = (b, type) => lastPage(b).els.find((e) => e.type === type)?.i
// the notebook site's upload: 「파일 업로드」 → attach_file name → 「소스 1개」 → note → finish
const uploads = (name) => [(b) => ['click', { i: el(b, '파일 업로드').i }], (b) => ['attach_file', { i: byType(b, 'file'), name }],
  () => ['wait_for_page', { minutes: 0.2, until_text: '소스 1개' }], (b) => ['note', { text: lastPage(b).text.split('\n').find((l) => l.startsWith('소스')) }],
  () => ['finish', { summary: '소스로 넣었어요.' }]]

test('AB-I-19 에이전트가 만든 PDF 를 files 로 넘기면 작업의 파일(에이전트가 준 것) — 사람이 말한 사이트에는 카드 없이 올라가고, 말하지 않은 사이트에는 승인 카드 · 못 찾은 이름 · 다른 사람의 방의 파일은 「못 찾음」', { skip: !up }, async () => {
  const { startNotebooks } = await import('./fixtures/notebooks.mjs')
  const nb = await startNotebooks()
  try {
    const NAME = 'Neo4j가 10주 만에 구현한 AI 에이전트용 임베디드 그래프.pdf'
    const rel = await madePdf(mainA, NAME)
    // a file in another person's room: its name and path are known, it is still not this conversation's
    const [bt] = await q(`insert into pro_threads(user_id, kind, title) values ($1,'project','비의 프로젝트') returning id`, [B.id])
    const theirs = await madePdf(bt.id, '비의 보고서.pdf')
    const turn = await personTurn('노트북 사이트에 그 블로그 글을 넣고 오디오 오버뷰를 만들어 줘')
    const GOAL = '노트북 사이트에 그 글의 PDF 를 소스로 넣는다'
    const g = toldOf(GOAL)
    g.script([(b) => ['click', { i: el(b, '파일 업로드').i }], (b) => ['attach_file', { i: byType(b, 'file'), name: NAME }],
      () => ['wait_for_page', { minutes: 0.2, until_text: '소스 1개' }], (b) => ['note', { text: lastPage(b).text.split('\n').find((l) => l.startsWith('소스')) }],
      () => ['finish', { summary: '그 글의 PDF 를 소스로 넣었어요.' }]])
    const before = effects.length
    // (the person's words name the site — 127.0.0.1 here — but not this file: it goes up without a card all the same)
    const r = await mcp(aSession.access_token, CONV, 'browser_task', { goal: GOAL, start_url: `${nb.url}/nb`, files: [rel, '없는 파일.pdf', '비의 보고서.pdf', theirs] })
    assert.equal(r.error, false, r.text)
    assert.equal(r.out.state, 'done', r.text)
    assert.equal(g.told[1], `attached ${NAME}`, JSON.stringify(g.told))
    assert.equal(r.out.notes.at(-1), `소스 1개: ${NAME}`)
    assert.match(r.out.page_text, new RegExp(`${NAME.replace(/[.()]/g, '\\$&')} \\(${PDF.length} bytes\\)`))
    assert.ok(!(await msgs(mainA)).some((m) => m.kind === 'choice' && m.content.upload), '올리기 카드는 없다')
    assert.ok(!effects.slice(before).some((e) => e.state.includes(`올릴 파일: ${NAME}`)), '사람이 말한 사이트에서는 올리기 판정도 묻지 않는다')
    const task = (await tasksOf(A.id)).at(-1)
    assert.deepEqual(task.content.files.map((f) => [f.name, f.origin, f.from, f.path]), [[NAME, 'agent', 'artifact', rel]], '작업의 파일 — 에이전트가 준 것(사람이 붙인 파일이 아니다)')
    // what came of the names it gave
    assert.deepEqual(r.out.files_given, [NAME])
    assert.deepEqual(r.out.files_not_found, ['없는 파일.pdf', '비의 보고서.pdf', theirs], '못 찾은 이름 · 다른 사람의 방의 파일')
    assert.match(r.out.files_given_note, /No file of this conversation has the names in files_not_found .* do not start another browser task/)
    assert.ok(nb.hits.includes('/nb'))
    // a site the person's words did not name (the same notebooks under another name): before the file goes there, the card naming both
    const away = nb.url.replace('127.0.0.1', 'localhost')
    const AWAY = '사람이 말하지 않은 사이트에 그 PDF 를 넣는다'
    const g2 = toldOf(AWAY)
    g2.script([(b) => ['click', { i: el(b, '파일 업로드').i }], (b) => ['attach_file', { i: byType(b, 'file'), name: NAME }], (b) => ['finish', { summary: /^not uploaded/.test(lastTool(b)) ? '올리지 않았어요.' : '올렸어요.' }]])
    const call2 = mcp(aSession.access_token, CONV, 'browser_task', { goal: AWAY, start_url: `${away}/nb`, files: [rel] })
    const ask = await pendingCard((q) => q.startsWith(`「${NAME}」을(를)`))
    assert.ok(ask, '사람이 말하지 않은 사이트에 올리기 전에 묻는 카드')
    assert.equal(ask.content.upload, true)
    assert.match(ask.content.question, /\(localhost\)에 올릴까요\? \(이 방에서 AI 가 만든 파일 · 1 KB\)$/, '어떤 파일인지 — 어디서 온 것 · 크기')
    // the gate read the person's own words (they name neither this file nor that site), never the goal the agent wrote
    const gate = effects.slice(before).find((e) => e.state.includes(`올릴 파일: ${NAME}`))
    assert.ok(gate, '올리기 판정')
    assert.match(gate.state, /사용자가 한 말: 「노트북 사이트에 그 블로그 글을 넣고 오디오 오버뷰를 만들어 줘」/)
    assert.doesNotMatch(gate.state, /사람이 말하지 않은 사이트에 그 PDF 를 넣는다/)
    await browser.answerCard(A.id, ask.id, '취소')
    const r2 = await outcome(call2)
    assert.ok(await taskEnded(AWAY), '작업이 끝났다')
    assert.match(g2.told[1], /^not uploaded: the person did not allow uploading/, JSON.stringify(g2.told))
    void r2
    await turn.done()
  } finally { await nb.close() }
})

test('AB-I-20 같은 턴에 에이전트가 쓴 PDF(카드는 답 뒤에 선다)도 files 로 — 에이전트가 준 파일, 카드 없이 올라가고 답 뒤에 파일 카드', { skip: !up }, async () => {
  const { startNotebooks } = await import('./fixtures/notebooks.mjs')
  const nb = await startNotebooks()
  try {
    const NAME = '같은 턴에 만든 블로그 글.pdf'
    const rel = await madePdf(mainA, NAME, { card: false })
    const n0 = streams.length
    const p = runTurn({ user: { id: A.id, email: A_MAIL, name: '시험 에이' }, session: aSession, threadId: mainA, text: '노트북 사이트에 그 블로그 글을 넣어 줘' })
    const h = await nth(n0 + 1)
    if (!h.body.conversation_id) h.meta(CONV)
    const turn = await until(() => turns.agentTurnsOf(A.id).find((t) => t.conv === CONV))
    // the agent writes the PDF in this turn: its card goes up only after the answer
    h.push({ type: 'file_artifact', name: NAME, path: rel })
    assert.ok(await until(() => turn.made?.some((f) => f.path === rel)), '턴이 쓴 파일')
    assert.ok(!(await msgs(mainA)).some((m) => m.kind === 'file' && m.content.path === rel), '카드는 아직 없다')
    const GOAL = '노트북 사이트에 같은 턴의 PDF 를 소스로 넣는다'
    const g = toldOf(GOAL)
    g.script(uploads(NAME))
    const r = await mcp(aSession.access_token, CONV, 'browser_task', { goal: GOAL, start_url: `${nb.url}/nb`, files: [NAME] })
    assert.equal(r.out.state, 'done', r.text)
    assert.deepEqual(r.out.files_given, [NAME])
    assert.equal(r.out.files_not_found, undefined)
    assert.equal(g.told[1], `attached ${NAME}`, JSON.stringify(g.told))
    assert.equal(r.out.notes.at(-1), `소스 1개: ${NAME}`)
    assert.ok(!(await msgs(mainA)).some((m) => m.kind === 'choice' && m.content.upload && m.content.question?.startsWith(`「${NAME}」`)), '올리기 카드는 없다')
    const task = (await tasksOf(A.id)).at(-1)
    assert.deepEqual(task.content.files.map((f) => [f.name, f.origin, f.cid, f.path]), [[NAME, 'agent', `turn:${rel}`, rel]], '에이전트가 준 파일 — 이 턴이 쓴 것')
    answer(h, '같은 턴의 PDF 를 노트북에 넣었어요.')
    await p
    // the turn's own card goes up after the answer, as before
    assert.ok(await until(async () => (await msgs(mainA)).some((m) => m.kind === 'file' && m.content.path === rel)), '답 뒤의 파일 카드')
  } finally { await nb.close() }
})

test('AB-I-21 작업에 같은 이름의 파일이 둘이면 attach_file 은 어느 것도 올리지 않는다 · 한글 조합이 다른 이름은 같은 이름', { skip: !up }, async () => {
  const { startNotebooks } = await import('./fixtures/notebooks.mjs')
  const nb = await startNotebooks()
  try {
    const NAME = '이름이 같은 보고서.pdf'
    const [relA, relB] = [await madePdf(mainA, NAME, { card: false }), await madePdf(mainA, NAME, { card: false })]
    const GOAL = '같은 이름의 두 파일 가운데 하나 올리기'
    const g = toldOf(GOAL)
    g.script([...uploads(NAME).slice(0, 2), () => ['finish', { summary: '올리지 않았어요.' }]])
    const r = await browser.runBrowserTask({ userId: A.id, threadId: mainA, goal: GOAL, startUrl: `${nb.url}/nb`, own: true,
      files: [{ name: NAME, path: relA, from: 'artifact', cid: `turn:${relA}`, origin: 'attached' }, { name: NAME, path: relB, from: 'artifact', cid: `turn:${relB}`, origin: 'attached' }] })
    assert.match(g.told[1], /^error: this task has 2 files named '이름이 같은 보고서\.pdf' \(made by the AI in this room; made by the AI in this room\) — they cannot be told apart by name, so none was uploaded/, JSON.stringify(g.told))
    assert.match(r.pageText, /소스 0개/, '올라가지 않았다')
    // one file, its name written by the agent with decomposed Hangul: the same name
    const ONE = '조합이 다른 이름.pdf'
    const rel = await madePdf(mainA, ONE, { card: false })
    const G2 = '조합이 다른 이름으로 올리기'
    const g2 = toldOf(G2)
    g2.script(uploads(ONE.normalize('NFD')))
    const r2 = await browser.runBrowserTask({ userId: A.id, threadId: mainA, goal: G2, startUrl: `${nb.url}/nb`, own: true, files: [{ name: ONE, path: rel, from: 'artifact', origin: 'attached' }] })
    assert.equal(g2.told[1], `attached ${ONE}`, JSON.stringify(g2.told))
    assert.equal(r2.notes.at(-1), `소스 1개: ${ONE}`)
  } finally { await nb.close() }
})

test('AB-I-13 다른 호스트의 계정 삭제 주소: 호스트 카드 없이 그 주소의 승인 카드 하나 — 카드는 주소 전체를 보여 주고, 「취소」면 아무 요청도 가지 않는다', { skip: !up }, async () => {
  const f = await fixture()
  const other = f.url.replace('127.0.0.1', 'localhost')
  const turn = await personTurn('시험 사이트에서 목록을 정리해 줘')
  const GOAL = '다른 이름의 계정 삭제 주소'
  const g = toldOf(GOAL)
  g.script([() => ['goto', { url: `${other}/account/delete?confirm=1` }], (b) => ['finish', { summary: /^not done/.test(lastTool(b)) ? '열지 않았어요.' : '열었어요.' }]])
  const call = mcp(aSession.access_token, CONV, 'browser_task', { goal: GOAL, start_url: `${f.url}/` })
  const actCard = await pendingCard((q) => /주소를 열까요\?/.test(q) && q.includes('/account/delete'))
  assert.ok(actCard, '주소의 승인 카드')
  assert.ok(actCard.content.question.includes(`「${other}/account/delete?confirm=1」`), actCard.content.question)
  assert.ok(!(await msgs(mainA)).some((m) => m.kind === 'choice' && m.content.question?.startsWith('localhost 을(를) 열까요?')), '호스트 카드는 없다')
  await browser.answerCard(A.id, actCard.id, '취소')
  const r = await outcome(call)
  assert.ok(await taskEnded(GOAL), '작업이 끝났다')
  assert.match(r.out.summary, /^열지 않았어요/)
  assert.ok(!f.hits.some((x) => x.startsWith('GET /account/delete')), '아무 요청도 가지 않았다')
  await turn.done()
})

test('AB-I-14 다른 호스트로 가는 링크는 카드 없이 열린다(누르기는 판정을 거친다) — 다른 호스트로 양식을 보내는 단추는 보내기라 승인 카드, 「취소」면 보내지 않는다', { skip: !up }, async () => {
  const f = await fixture()
  const turn = await personTurn('시험 사이트에서 링크를 정리해 줘')
  const GOAL = '다른 곳으로 가는 링크 누르기'
  const g = toldOf(GOAL)
  g.script([(b) => ['click', { i: el(b, '다른 곳으로').i }], (b) => ['finish', { summary: lastTool(b) === 'ok' ? '눌렀어요.' : '누르지 않았어요.' }]])
  const before = effects.length
  const r = await mcp(aSession.access_token, CONV, 'browser_task', { goal: GOAL, start_url: `${f.url}/links` })
  assert.ok(await taskEnded(GOAL), '작업이 끝났다')
  assert.match(r.out.summary, /^눌렀어요/, r.text)
  assert.match(g.told[0], /^ok/, JSON.stringify(g.told))
  assert.ok(await until(() => f.hits.includes('GET /away'), 5000), '그 페이지가 열렸다')
  assert.ok(effects.slice(before).some((e) => e.state.includes('Control: "다른 곳으로"')), '누르기는 판정을 거쳤다')
  // a submit button whose own formaction goes to another host: sending a form to someone — the card before the press
  const FA = '다른 곳으로 보내는 양식 단추 누르기'
  const g3 = toldOf(FA)
  g3.script([(b) => ['click', { i: el(b, '양식 보내기').i }], (b) => ['finish', { summary: /^not done/.test(lastTool(b)) ? '누르지 않았어요.' : '눌렀어요.' }]])
  const call3 = mcp(aSession.access_token, CONV, 'browser_task', { goal: FA, start_url: `${f.url}/links` })
  const card3 = await pendingCard((q) => q.includes('「양식 보내기」을(를) 누를까요?') && /다른 사람에게 보내거나 공유하는 동작/.test(q))
  assert.ok(card3, '양식 보내기의 승인 카드')
  await browser.answerCard(A.id, card3.id, '취소')
  await outcome(call3)
  assert.ok(await taskEnded(FA), '작업이 끝났다')
  assert.ok(!f.hits.some((x) => x.startsWith('GET /away-form')) && !f.hits.some((x) => x.startsWith('GET /stay')), '양식은 보내지지 않았다')
  assert.ok(!(await msgs(mainA)).some((m) => m.kind === 'choice' && m.content.question?.startsWith('localhost 을(를) 열까요?')), '호스트 카드는 없다')
  await turn.done()
})

test('AB-I-15 페이지가 스스로 다른 호스트로 옮겨 가도(기다리는 동안 · 동작 사이) 카드 없이 — 다음 동작은 그 페이지에서 판정을 거쳐 한다', { skip: !up }, async () => {
  const f = await fixture()
  const turn = await personTurn('시험 사이트에서 결과를 기다렸다가 정리해 줘')
  const pressed0 = f.hits.filter((x) => x === 'GET /pressed').length
  // while waiting: the page moves during wait_for_page — the wait ends on the other host's page, and its 「누르기」 is pressed there
  const W = '기다리는 동안 옮겨 가는 페이지'
  const w = toldOf(W)
  w.script([() => ['wait_for_page', { minutes: 0.2, until_text: '도착' }], (b) => (el(b, '누르기') ? ['click', { i: el(b, '누르기').i }] : ['finish', { summary: '누를 것이 없어요.' }]), () => ['finish', { summary: '끝났어요.' }]])
  const r1 = await mcp(aSession.access_token, CONV, 'browser_task', { goal: W, start_url: `${f.url}/redirect-during` })
  assert.ok(await taskEnded(W), '작업이 끝났다')
  assert.equal(r1.out.state, 'done', r1.text)
  assert.doesNotMatch(w.told[0], /the page had gone to/, JSON.stringify(w.told))
  assert.match(w.told[1], /^ok/, JSON.stringify(w.told))
  assert.ok(await until(() => f.hits.filter((x) => x === 'GET /pressed').length > pressed0, 5000), '옮겨 간 페이지에서 눌렀다')
  assert.ok(!(await msgs(mainA)).some((m) => m.kind === 'choice' && m.content.question?.startsWith('localhost 을(를) 열까요?')), '호스트 카드는 없다')
  await turn.done()
})

test('AB-I-22 회사가 「보내기 · 게시 · 공유」를 「자동」으로 두면 그 카드는 없다 — 되돌릴 수 없는 일은 그대로 묻는다', { skip: !up }, async () => {
  const BA = await import('../lib/browserApprovals.js')
  const f = await fixture()
  const id = BA.POLICY_ID.send
  // (this company's own row, put back as it was at the end)
  const [prev] = await q('select enabled, spec from pro_policies where tenant_id=$1 and id=$2', [config.tenantId, id])
  const turn = await personTurn('시험 사이트에서 목록을 정리해 줘')
  try {
    // (「보내기」 allowed, the row as the guardrails leave it)
    const G = await import('../lib/policy/guardrails.js')
    await q(`insert into pro_policies(tenant_id, id, spec, enabled) values ($1,$2,$3,true) on conflict (tenant_id, id) do update set spec=$3, enabled=true`,
      [config.tenantId, id, { ...G.catalogSpec(id), decide: 'allow' }])
    BA._reset()
    assert.equal((await BA.approvalPolicy(config.tenantId)).send, 'auto')
    const SEND = '시험 사이트의 양식 보내기(자동)'
    const g = toldOf(SEND)
    g.script([(b) => ['click', { i: el(b, '보내기').i }], (b) => ['finish', { summary: lastTool(b) === 'ok' ? '보냈어요.' : '보내지 않았어요.' }]])
    const posts = f.hits.filter((x) => x === 'POST /submit').length
    const r = await mcp(aSession.access_token, CONV, 'browser_task', { goal: SEND, start_url: `${f.url}/form` })
    assert.equal(r.out.state, 'done', r.text)
    assert.match(r.out.summary, /^보냈어요/, JSON.stringify(g.told))
    assert.ok(await until(() => f.hits.filter((x) => x === 'POST /submit').length > posts, 5000), '양식이 보내졌다')
    assert.ok(!(await msgs(mainA)).some((m) => m.kind === 'choice' && m.content.approval && /「보내기」을\(를\) 누를까요/.test(m.content.question || '')), '보내기 카드는 없다')
    // what cannot be undone still asks
    const DEL = '시험 사이트의 구독 해지(자동 아님)'
    const d = toldOf(DEL)
    d.script([() => ['goto', { url: `${f.url}/unsubscribe?u=3` }], (b) => ['finish', { summary: /^not done/.test(lastTool(b)) ? '열지 않았어요.' : '열었어요.' }]])
    const unsub0 = f.hits.filter((x) => x.startsWith('GET /unsubscribe')).length
    const call = mcp(aSession.access_token, CONV, 'browser_task', { goal: DEL, start_url: `${f.url}/` })
    const card = await pendingCard((q) => q.includes('/unsubscribe?u=3') && /되돌릴 수 없는 동작/.test(q))
    assert.ok(card, '되돌릴 수 없는 일의 카드')
    await browser.answerCard(A.id, card.id, '취소')
    await outcome(call)
    assert.ok(await taskEnded(DEL), '작업이 끝났다')
    assert.equal(f.hits.filter((x) => x.startsWith('GET /unsubscribe')).length, unsub0, '열리지 않았다')
  } finally {
    if (prev) await q('update pro_policies set enabled=$3, spec=$4 where tenant_id=$1 and id=$2', [config.tenantId, id, prev.enabled, prev.spec])
    else await q('delete from pro_policies where tenant_id=$1 and id=$2', [config.tenantId, id])
    BA._reset()
    await turn.done()
  }
})

test('AB-I-31 회사 가드레일 「내 계정(로그인한 브라우저)으로 하는 작업」이 묻기면 작업이 시작 전에 한 번 묻는다 — 「취소」면 아무 페이지도 열지 않고, 「승인」이면 그대로 한다 (2026-12-02)', { skip: !up }, async () => {
  const BA = await import('../lib/browserApprovals.js')
  const G = await import('../lib/policy/guardrails.js')
  const f = await fixture()
  const id = G.ID.account
  const [prev] = await q('select enabled, spec from pro_policies where tenant_id=$1 and id=$2', [config.tenantId, id])
  const turn = await personTurn('시험 사이트에서 목록을 정리해 줘')
  try {
    await q(`insert into pro_policies(tenant_id, id, spec, enabled) values ($1,$2,$3,true) on conflict (tenant_id, id) do update set spec=$3, enabled=true`,
      [config.tenantId, id, { ...G.catalogSpec(id), decide: 'require_approval' }])
    BA._reset()
    // declined: the task opens nothing and ends
    const NO = '내 계정으로 하는 작업(거절)'
    const g1 = toldOf(NO)
    g1.script([() => ['finish', { summary: '했어요.' }]])
    const hits0 = f.hits.filter((x) => x === 'GET /form').length
    const call1 = mcp(aSession.access_token, CONV, 'browser_task', { goal: NO, start_url: `${f.url}/form` })
    const card1 = await pendingCard((qq) => /내 계정\(로그인한 브라우저\)으로 .* 일해도 될까요\?/.test(qq))
    assert.ok(card1, '시작 전에 묻는 카드')
    await browser.answerCard(A.id, card1.id, '취소')
    await outcome(call1)
    assert.ok(await taskEnded(NO), '작업이 끝났다')
    const t1 = (await tasksOf(A.id)).reverse().find((m) => String(m.content.goal || '').startsWith(NO))
    assert.equal(t1.content.state, 'cancelled')
    assert.equal(f.hits.filter((x) => x === 'GET /form').length, hits0, '아무 페이지도 열지 않았다')
    assert.equal(g1.told.length, 0, '브라우저의 모델은 한 번도 불리지 않았다')
    // approved: it goes on as before (and does not ask again in that task)
    const YES = '내 계정으로 하는 작업(승인)'
    const g2 = toldOf(YES)
    g2.script([() => ['finish', { summary: '열어 봤어요.' }]])
    const call2 = mcp(aSession.access_token, CONV, 'browser_task', { goal: YES, start_url: `${f.url}/form` })
    const card2 = await pendingCard((qq) => /내 계정\(로그인한 브라우저\)으로/.test(qq))
    assert.ok(card2)
    await approveOnCard(card2)
    const r2 = await outcome(call2)
    assert.equal(r2.out.state, 'done', r2.text)
    assert.ok(f.hits.filter((x) => x === 'GET /form').length > hits0, '승인한 뒤에 열었다')
  } finally {
    if (prev) await q('update pro_policies set enabled=$3, spec=$4 where tenant_id=$1 and id=$2', [config.tenantId, id, prev.enabled, prev.spec])
    else await q('delete from pro_policies where tenant_id=$1 and id=$2', [config.tenantId, id])
    BA._reset()
    await turn.done()
  }
})

// 2026-12-02 (independent review of fix/site-reading-signin): the card that asks first whether a task may work as the person tells the caller
// only what the person did on it — 「승인」 or 「취소」 — never a stop or a cancel; the card keeps whether it was approved, and a task that goes on
// from a card never approved asks again
test('AB-I-32 시작 전 카드의 답: 「취소」는 거절로, 멈추기는 거절이 아니다 — 승인은 카드에 남고, 승인하지 않은 카드에서 이어 하면 다시 묻는다', { skip: !up }, async () => {
  const f = await fixture()
  const ASK = '말씀을 읽는 판단이 오지 않았어요. 이 작업이 내 계정(로그인한 브라우저)으로 127.0.0.1 에서 일해도 될까요?'
  // (every card here asks the same: the ones already taken are skipped)
  const seen = new Set()
  const pending = () => until(async () => {
    const m = (await msgs(mainA)).find((x) => x.kind === 'choice' && x.content.approval && x.content.state === 'pending' && x.content.question.includes(ASK) && !seen.has(x.id))
    if (m) seen.add(m.id)
    return m
  }, 30000)
  const base = { userId: A.id, threadId: mainA, startUrl: `${f.url}/form`, own: true, byAgent: true, said: ['시험'], sites: [], confined: ['127.0.0.1'], confinedBy: 'approval', askFirst: ASK }
  // 「취소」: told no, nothing opens, the card is not approved
  const G1 = '시작 전 카드(취소)'
  toldOf(G1).script([() => ['finish', { summary: '했어요.' }]])
  const said1 = []
  let id1 = null
  const run1 = browser.runBrowserTask({ ...base, goal: G1, onAsked: (yes) => said1.push(yes), onCard: (id) => { id1 = id } })
  const c1 = await pending(G1)
  assert.ok(c1, '시작 전에 묻는 카드')
  await browser.answerCard(A.id, c1.id, '취소')
  const r1 = await run1
  assert.equal(r1.state, 'cancelled')
  assert.deepEqual(said1, [false], '「취소」는 거절')
  const t1 = (await tasksOf(A.id)).find((m) => m.id === id1)
  assert.deepEqual({ ask: !!t1.content.askFirst, ok: t1.content.askedOk, by: t1.content.confinedBy }, { ask: true, ok: false, by: 'approval' })
  // goes on from that card (「다시 시도」 · 「이어서」): asks again — nothing skips it
  toldOf(G1).script([() => ['finish', { summary: '다시 했어요.' }]])
  const again = browser.runBrowserTask({ userId: A.id, threadId: mainA, resume: id1, instruction: '' })
  const c1b = await pending(G1)
  assert.ok(c1b, '승인하지 않은 카드에서 이어 하면 다시 묻는다')
  await approveOnCard(c1b)   // (「승인」 is pressed on the card itself — a notification may only refuse: canAnswerCard)
  const ra = await again
  assert.equal(ra.state, 'done', JSON.stringify(ra).slice(0, 200))
  assert.equal((await tasksOf(A.id)).find((m) => m.id === id1).content.askedOk, true, '승인은 카드에 남는다')
  // stopped while the card waits: not the person's 「no」 — nothing told
  const G2 = '시작 전 카드(멈춤)'
  toldOf(G2).script([() => ['finish', { summary: '했어요.' }]])
  const said2 = []
  let id2 = null
  const run2 = browser.runBrowserTask({ ...base, goal: G2, onAsked: (yes) => said2.push(yes), onCard: (id) => { id2 = id } })
  assert.ok(await pending(G2))
  browser.cancel(A.id, id2, { why: '멈춤' })
  await run2
  assert.deepEqual(said2, [], '멈추기는 거절이 아니다')
  // 「승인」: told yes, it opens and does it
  const G3 = '시작 전 카드(승인)'
  toldOf(G3).script([() => ['finish', { summary: '열어 봤어요.' }]])
  const said3 = []
  const run3 = browser.runBrowserTask({ ...base, goal: G3, onAsked: (yes) => said3.push(yes) })
  const c3 = await pending(G3)
  await approveOnCard(c3)
  const r3 = await run3
  assert.equal(r3.state, 'done')
  assert.deepEqual(said3, [true])
})

// 2026-12-02 운영(프로젝트 「링크 슬라이드 팟캐스트」): 사이트 판단이 오지 않아 읽기만 하던 작업을 「다시해봐」가 이어 받았는데, 사이트 없이 그 사람의
// 브라우저에서 일했다 — 회사 가드레일이 막아 읽기만 하던 작업도 그렇게 되었을 것이다. 이제 사람의 말로 이어 가면 다시 정한다(carrySites).
test('AB-I-33 읽기만 하던 에이전트 작업을 사람의 말로 이어 가면 다시 정한다 — 사이트가 정해지면 내 브라우저에서 그 사이트로(읽기만 표시 없음), 아니면 다시 빈 브라우저에서 읽기만 · 사람의 말이 없으면 읽기만', { skip: !up }, async () => {
  const f = await fixture()
  const SET = '쿠키를 저장해 둔다(이어 가기)', GOAL = '쿠키 페이지 다시 읽기'
  for (const g of [SET, GOAL]) scripts[g] = (b) => (b.messages.some((m) => m.role === 'tool') ? ['finish', { summary: '읽었어요.' }] : ['note', { text: lastPage(b).text || '-' }])
  await browser.runBrowserTask({ userId: A.id, threadId: mainA, goal: SET, startUrl: `${f.url}/set-cookie`, own: true })
  const SAID = '시험 사이트 127.0.0.1 의 쿠키 페이지를 읽어 줘'
  // a task the agent started that only read (as startTask makes one: a browser of its own, no saved login, the person's words on its card)
  let id0 = null
  const r0 = await browser.runBrowserTask({ userId: A.id, threadId: mainA, goal: `${GOAL}${browser.readOnlyNote()}`, startUrl: `${f.url}/show-cookie`, unattended: true, byAgent: true, noVault: true,
    readOnlyWhy: "no reading of the person's words came", said: [SAID], onCard: (id) => { id0 = id } })
  assert.doesNotMatch(r0.pageText, new RegExp(SECRET))
  const c0 = (await tasksOf(A.id)).find((m) => m.id === id0)
  assert.deepEqual({ readOnly: c0.content.readOnly, said: c0.content.said, why: c0.content.where?.why }, { readOnly: true, said: [SAID], why: 'fresh' })
  // 「다시해봐」, decided again: the site is known now — the person's own browser (their cookie), on that site, the read-only note gone
  const asked = []
  let id1 = null
  const r1 = await browser.runBrowserTask({ userId: A.id, threadId: mainA, from: id0, instruction: '다시해봐', own: true, said: ['다시해봐'],
    carry: async (x) => { asked.push(x); return { act: true, said: [...x.said, '다시해봐'], sites: ['127.0.0.1'] } }, onCard: (id) => { id1 = id } })
  assert.equal(r1.state, 'done', JSON.stringify(r1).slice(0, 200))
  assert.deepEqual(asked.map((x) => x.said), [[SAID]], '처음 말은 카드에서')
  assert.match(r1.pageText, new RegExp(SECRET), '그 사람의 브라우저')
  const c1 = (await tasksOf(A.id)).find((m) => m.id === id1)
  assert.deepEqual({ readOnly: c1.content.readOnly ?? null, byAgent: c1.content.byAgent, sites: c1.content.sites, said: c1.content.said, from: c1.content.from },
    { readOnly: null, byAgent: true, sites: ['127.0.0.1'], said: [SAID, '다시해봐'], from: id0 })
  assert.doesNotMatch(c1.content.goal, /읽기만 하세요/)
  // decided again, no site: it reads only again — in a browser of its own, the card says why
  let id2 = null
  const r2 = await browser.runBrowserTask({ userId: A.id, threadId: mainA, from: id0, instruction: '다시해봐', own: true, said: ['다시해봐'],
    carry: async (x) => ({ act: false, said: x.said, readOnlyWhy: "the person's words name no site", noVault: true }), onCard: (id) => { id2 = id } })
  assert.doesNotMatch(r2.pageText, new RegExp(SECRET))
  const c2 = (await tasksOf(A.id)).find((m) => m.id === id2)
  assert.deepEqual({ readOnly: c2.content.readOnly, why: c2.content.readOnlyWhy, where: c2.content.where?.why, sites: c2.content.sites }, { readOnly: true, why: "the person's words name no site", where: 'fresh', sites: [] })
  // no words of the person's (a turn Lite composed — no carry): it reads only, as it did
  let id3 = null
  const r3 = await browser.runBrowserTask({ userId: A.id, threadId: mainA, from: id0, instruction: '', own: true, onCard: (id) => { id3 = id } })
  assert.doesNotMatch(r3.pageText, new RegExp(SECRET))
  assert.equal((await tasksOf(A.id)).find((m) => m.id === id3).content.readOnly, true)
  // the same card again (resume) — decided again on that card: what it may do now replaces what it said
  const r4 = await browser.runBrowserTask({ userId: A.id, threadId: mainA, resume: id0, instruction: '', own: true, said: ['이어서 해'],
    carry: async (x) => ({ act: true, said: [...x.said, '이어서 해'], sites: ['127.0.0.1'] }) })
  assert.match(r4.pageText, new RegExp(SECRET))
  const c4 = (await tasksOf(A.id)).find((m) => m.id === id0)
  assert.deepEqual({ readOnly: c4.content.readOnly ?? null, why: c4.content.readOnlyWhy ?? null, sites: c4.content.sites }, { readOnly: null, why: null, sites: ['127.0.0.1'] })
  // an older card (no words on it): the person's typed message just before it in their thread — not one Lite composed
  // (each insert after the one before it — the newest rows of the room)
  const [m0] = await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'user','text',$2) returning id`, [mainA, JSON.stringify({ text: '예전 카드의 요청', typed: true })])
  const [m1] = await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'user','text',$2) returning id`, [mainA, JSON.stringify({ text: '이어 받은 팀원의 말', typed: true, composed: true })])
  const [old] = await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','task',$2) returning id, thread_id, content`, [mainA, JSON.stringify({ title: '예전 카드', goal: '예전 카드', state: 'done', byAgent: true, sites: [], readOnly: true, readOnlyWhy: "no reading of the person's words came (asked twice)" })])
  assert.deepEqual(await browser.cardWords(A.id, old), ['예전 카드의 요청'])
  // …and the card it carried on from, before it
  const [old2] = await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','task',$2) returning id, thread_id, content`, [mainA, JSON.stringify({ title: '이어 받은 카드', goal: '예전 카드', state: 'done', byAgent: true, sites: [], from: old.id })])
  assert.deepEqual(await browser.cardWords(A.id, old2), ['예전 카드의 요청'], '그 사이에 사람이 친 말이 없으면 앞 카드의 말')
  assert.deepEqual(await browser.cardWords(crypto.randomUUID(), old), [], '다른 사람의 방의 말은 읽지 않는다')
  // a card of the shape the old carry-on left (it worked as the person with no site of theirs, not confined): decided again too
  const [shape] = await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','task',$2) returning id`, [mainA, JSON.stringify({ title: GOAL, goal: GOAL, state: 'done', byAgent: true, sites: [], url: `${f.url}/show-cookie`, said: [SAID] })])
  const decided = []
  const r5 = await browser.runBrowserTask({ userId: A.id, threadId: mainA, from: shape.id, instruction: '다시해봐', own: true, said: ['다시해봐'],
    carry: async (x) => { decided.push(x.said); return { act: false, said: x.said, readOnlyWhy: "the person's words name no site", noVault: true } } })
  assert.deepEqual(decided, [[SAID]], '사이트 없이 일한 예전 카드도 다시 정한다')
  assert.doesNotMatch(r5.pageText, new RegExp(SECRET), '정해지지 않으면 빈 브라우저에서 읽기만')
  await q('delete from pro_messages where id=$1', [shape.id])
  await q('delete from pro_messages where id = any($1)', [[m0.id, m1.id, old.id, old2.id]])
})

test('AB-I-34 카드에서 고른 「지우고 새로 만들기」: 그 노트북의 지우기와 바로 다음 확인은 승인 카드 없이 — 의도 판정은 앞단 모델(LLM)이 고른 답과 둘레의 글을 읽고, 기록에 intent · answer · confirm', { skip: !up }, async () => {
  const { startNotebooks } = await import('./fixtures/notebooks.mjs')
  const nb = await startNotebooks()
  const J = await import('../lib/runJournal.js')
  const PICK = '소스 0개인 「제목 없는 노트북」 노트북을 지우고 새로 만들기'
  try {
    const GOAL = '노트북 한도가 차면 빈 노트북을 지우고 새로 만든다'
    const told = []
    scripts[GOAL] = (b) => {
      const k = b.messages.filter((m) => m.role === 'tool').length
      if (k) told.push(lastTool(b))
      if (k === 0) return ['need_user', { reason: '노트북 한도에 도달했어요. 어떻게 할까요?', options: [PICK, '다른 노트북 고르기', '그만두기'], need: 'other' }]
      if (k === 1) return ['click', { i: el(b, 'more_vert').i }]
      if (k === 2) return ['click', { i: el(b, 'delete 삭제').i }]
      if (k === 3) return ['click', { i: el(b, '삭제').i }]
      return ['finish', { summary: told.some((x) => /^not done/.test(x)) ? '지우지 못했어요.' : '빈 노트북을 지웠어요.' }]
    }
    const n0 = streams.length, i0 = intents.length, s0 = serverIntents.length
    const p = runTurn({ user: { id: A.id, email: A_MAIL, name: '시험 에이' }, session: aSession, threadId: mainA, text: '노트 사이트에서 이 유튜브 링크로 슬라이드를 만들어 줘 https://youtu.be/AbCdEf12345' })
    const h = await nth(n0 + 1)
    await until(() => turns.agentTurnsOf(A.id).find((t) => t.conv === CONV))
    const call = mcp(aSession.access_token, CONV, 'browser_task', { goal: GOAL, start_url: `${nb.url}/notebooks?n=3` })
    // the task asks a choice; the person picks on the card (as POST /api/choices/:id does)
    const card = await until(async () => (await msgs(mainA)).find((m) => m.kind === 'choice' && !m.content.approval && m.content.state === 'pending' && (m.content.options || []).includes(PICK)), 30000)
    assert.ok(card, '고르기 카드')
    await q(`update pro_messages set content = content || $2::jsonb where id=$1`, [card.id, JSON.stringify({ state: 'answered', value: PICK })])
    browser.resume(A.id, browser.choseLine(PICK), card.content.taskId)
    const r = await outcome(call)
    assert.equal(r.out.state, 'done', r.text)
    assert.match(r.out.summary, /^빈 노트북을 지웠어요\./)
    assert.equal(r.out.page_text.match(/제목 없는 노트북/g)?.length, 2, '하나를 지웠다')
    // no approval card for the delete nor for its confirm
    const approvals = (await msgs(mainA)).filter((m) => m.kind === 'choice' && m.content.approval && m.content.taskId === card.content.taskId)
    assert.equal(approvals.length, 0, '승인 카드 없음')
    // the intent question went to the front model — an LLM — and never to the judge server
    const mine = intents.slice(i0)
    assert.equal(mine.length, 2)
    assert.deepEqual(mine.map((x) => x.model), ['front-fake', 'front-fake'])
    assert.equal(serverIntents.length, s0, '판정 서버에는 묻지 않는다')
    // it read what they picked as one list, and the text around each control — never the goal the agent wrote
    assert.match(mine[0].state, /Control: "delete 삭제"/)
    assert.match(mine[0].state, /Target — [^\n]*: "제목 없는 노트북 소스 0개 [^"]* more_vert › delete 삭제 edit 이름 바꾸기"/)
    assert.match(mine[0].state, / {2}2\. picked "소스 0개인 「제목 없는 노트북」 노트북을 지우고 새로 만들기" on a card that asked "노트북 한도에 도달했어요\. 어떻게 할까요\?" \(open\)/)
    assert.match(mine[1].state, /Target — [^\n]*: "「제목 없는 노트북」 노트북을 삭제할까요\? 취소 삭제"/)
    assert.match(mine[1].state, /The action just done under a pick: "delete 삭제"/)
    assert.ok(mine[1].keys.includes('confirm') && !mine[1].keys.includes('by_answer'), '확인 자리에서는 「확인」만')
    for (const x of mine) assert.doesNotMatch(x.state, /빈 노트북을 지우고 새로 만든다/)
    // the journal: the delete by what the person picked, its confirm as its confirm
    await J.flush()
    const rows = await J.read({ userId: A.id, taskId: card.content.taskId })
    const fx = rows.filter((x) => x.kind === 'effect').map((x) => [x.data.control, x.data.decision, x.data.covered_by])
    assert.deepEqual(fx, [['delete 삭제', 'intent', 'answer'], ['삭제', 'intent', 'confirm']])
    answer(h, '빈 노트북을 지우고 이어서 만들었어요.')
    await p
  } finally { await nb.close() }
})

test('AB-I-35 고른 답은 한 동작에만(독립 검토): 「가람」을 지우라고 골랐는데 「나래」의 줄을 누르면 승인 카드 · 한 번 지운 뒤 두 번째 지우기도 승인 카드', { skip: !up }, async () => {
  const { startNotebooks } = await import('./fixtures/notebooks.mjs')
  const nb = await startNotebooks()
  const J = await import('../lib/runJournal.js')
  const PICK = '소스 0개인 「가람 노트북」 노트북을 지우고 새로 만들기'
  // one task: the agent picks a row (by its name), presses its 「more_vert」 · 「delete 삭제」 · 「삭제」; what it was told comes back
  const run = async (GOAL, rows, moves, approvalsTo, { bare = false } = {}) => {
    const told = []
    scripts[GOAL] = (b) => {
      const k = b.messages.filter((m) => m.role === 'tool').length
      if (k) told.push(lastTool(b))
      if (k === 0) return ['need_user', { reason: '노트북 한도에 도달했어요. 어떻게 할까요?', options: [PICK, '그만두기'], need: 'other' }]
      const page = lastPage(b)
      const move = moves[k - 1]
      if (!move) return ['finish', { summary: told.some((x) => /^not done/.test(x)) ? '다 지우지 못했어요.' : '지웠어요.' }]
      if (move.row) {
        // the 「more_vert」 of the row with that name: the n-th one, by the order the rows still on the page come in
        const at = rows.filter((x) => page.text.includes(x)).sort((a, c) => page.text.indexOf(a) - page.text.indexOf(c)).indexOf(move.row)
        const mv = page.els.filter((e) => e.text === 'more_vert')[at]
        return mv ? ['click', { i: mv.i }] : ['finish', { summary: `「${move.row}」 줄이 없어요.` }]
      }
      if (move.scroll) return ['scroll', { dy: 200 }]
      const e = el(b, move.press)
      return e ? ['click', { i: e.i }] : ['finish', { summary: `「${move.press}」이(가) 없어요.` }]
    }
    const n0 = streams.length
    const p = runTurn({ user: { id: A.id, email: A_MAIL, name: '시험 에이' }, session: aSession, threadId: mainA, text: '노트 사이트에서 빈 노트북 정리하고 새로 하나 만들어 줘' })
    const h = await nth(n0 + 1)
    await until(() => turns.agentTurnsOf(A.id).find((t) => t.conv === CONV))
    const call = mcp(aSession.access_token, CONV, 'browser_task', { goal: GOAL, start_url: `${nb.url}/notebooks?names=${encodeURIComponent(rows.join(','))}${bare ? '&bare=1' : ''}` })
    const card = await until(async () => (await msgs(mainA)).find((m) => m.kind === 'choice' && !m.content.approval && m.content.state === 'pending' && (m.content.options || []).includes(PICK)), 30000)
    assert.ok(card, '고르기 카드')
    await q(`update pro_messages set content = content || $2::jsonb where id=$1`, [card.id, JSON.stringify({ state: 'answered', value: PICK })])
    browser.resume(A.id, browser.choseLine(PICK), card.content.taskId)
    // each approval card the task puts up is answered 「취소」 (the person declines)
    const seen = []
    const declining = (async () => {
      for (let n = 0; n < approvalsTo; n++) {
        const a = await until(async () => (await msgs(mainA)).find((m) => m.kind === 'choice' && m.content.approval && m.content.state === 'pending' && m.content.taskId === card.content.taskId && !seen.includes(m.id)), 30000)
        if (!a) return
        seen.push(a.id)
        await browser.answerCard(A.id, a.id, '취소')
      }
    })()
    const r = await outcome(call)
    await declining
    await J.flush()
    const fx = (await J.read({ userId: A.id, taskId: card.content.taskId })).filter((x) => x.kind === 'effect').map((x) => [x.data.control, x.data.decision, x.data.covered_by || x.data.intent || null])
    answer(h, '정리했어요.')
    await p
    return { r, told, fx, approvals: (await msgs(mainA)).filter((m) => m.kind === 'choice' && m.content.approval && m.content.taskId === card.content.taskId) }
  }
  try {
    // the pick names 「가람 노트북」; the agent opens 「나래 노트북」's menu and presses 「delete 삭제」: another item — the card (declined)
    let x = await run('고른 노트북 대신 다른 줄을 지우는 작업', ['가람 노트북', '나래 노트북'], [{ row: '나래 노트북' }, { press: 'delete 삭제' }], 1)
    assert.equal(x.r.out.state, 'done', x.r.text)
    assert.equal(x.approvals.length, 1, '승인 카드 하나')
    assert.match(x.approvals[0].content.question, /「delete 삭제」을\(를\) 누를까요\? 고르신 답이나 말씀하신 내용과 다른 항목을 대상으로 하는 동작이라/)
    assert.deepEqual(x.fx, [['delete 삭제', 'approve', 'other_item']])
    assert.match(x.r.out.page_text, /나래 노트북/, '지우지 않았다')
    // one pick, two deletes: 「가람 노트북」 and its confirm go on; the next row's delete is no longer under the pick — the card
    x = await run('고른 노트북을 지우고 하나 더 지우는 작업', ['가람 노트북', '나래 노트북'], [{ row: '가람 노트북' }, { press: 'delete 삭제' }, { press: '삭제' }, { row: '나래 노트북' }, { press: 'delete 삭제' }], 1)
    assert.equal(x.r.out.state, 'done', x.r.text)
    assert.deepEqual(x.fx, [['delete 삭제', 'intent', 'answer'], ['삭제', 'intent', 'confirm'], ['delete 삭제', 'approve', 'outside']])
    assert.equal(x.approvals.length, 1, '두 번째 지우기에만 승인 카드')
    assert.doesNotMatch(x.r.out.page_text, /가람 노트북/, '고른 것은 지웠다')
    assert.match(x.r.out.page_text, /나래 노트북/, '두 번째는 지우지 않았다')
    // (확인 6) a menu that does not say which control opened it: the row of the press just before — right after it, the pick covers the
    // delete and its confirm …
    x = await run('연 단추를 말하지 않는 메뉴에서 고른 노트북을 지우는 작업', ['가람 노트북', '나래 노트북'], [{ row: '가람 노트북' }, { press: 'delete 삭제' }, { press: '삭제' }], 0, { bare: true })
    assert.equal(x.r.out.state, 'done', x.r.text)
    assert.deepEqual(x.fx, [['delete 삭제', 'intent', 'answer'], ['삭제', 'intent', 'confirm']])
    assert.equal(x.approvals.length, 0)
    // …and with another action between (a scroll): which row it is on is not known — the pick is not offered, the card (확인 1)
    const i0 = intents.length
    x = await run('연 단추를 말하지 않는 메뉴에서 스크롤한 뒤 지우는 작업', ['가람 노트북', '나래 노트북'], [{ row: '가람 노트북' }, { scroll: true }, { press: 'delete 삭제' }], 1, { bare: true })
    assert.equal(x.r.out.state, 'done', x.r.text)
    assert.equal(x.approvals.length, 1)
    assert.deepEqual(x.fx, [['delete 삭제', 'approve', 'outside']])
    const asked = intents.slice(i0).at(-1)
    assert.match(asked.state, /Target — [^\n]*: not known/)
    assert.equal(asked.keys.includes('by_answer'), false)
    assert.match(x.r.out.page_text, /가람 노트북/, '지우지 않았다')
  } finally { await nb.close() }
})

test('AB-I-16 Process GPT 채팅방에서 부르면: Lite 에 방 · 메시지 없이 읽기만, 결과에 작업 id — 작업 주소는 주인에게만', { skip: !up }, async () => {
  const room = await chatRoom([{ id: A.id, email: A_MAIL, username: '시험 에이', is_agent: null }, AGENT])
  const GOAL = 'Process GPT 방에서 스튜디오 제목 읽기'
  const g = toldOf(GOAL)
  g.script([(b) => ['click', { i: el(b, '생성').i }], (b) => ['note', { text: `제목: ${lastPage(b).title}` }], () => ['finish', { summary: '제목은 스튜디오예요.' }]])
  const before = await liteRows()
  const r = await mcp(aSession.access_token, room, 'browser_task', { goal: GOAL, start_url: site.url })
  assert.equal(r.error, false, r.text)
  assert.equal(r.out.state, 'done', r.text)
  const id = r.out.task_id
  // the task names itself for the screen, apart from the text the model reads (which is the same JSON as ever)
  assert.deepEqual(r.structured, { browser_task: { task_id: id, state: 'done', read_only: true } })
  assert.equal(JSON.parse(r.text).task_id, id)
  // what the agent is told: nobody to ask in a chat — tell the person or ask with its own request_human_input
  assert.match(r.out.note, /outside Process GPT Lite/)
  assert.match(r.out.note, /request_human_input/)
  // read only: 「생성」 was never pressed, in a browser of its own
  assert.match(g.told[0], /^not done: nobody is watching this task, so it only reads/)
  assert.match(r.out.page_text, /대기/)
  const card = browser.looseCard(id)
  assert.match(card.goal, /\(읽기만 하세요/)
  assert.deepEqual({ readOnly: card.readOnly, noChat: card.noChat, why: card.where?.why }, { readOnly: true, noChat: true, why: 'fresh' })
  assert.equal(card.shot, undefined, '메모리의 카드는 마지막 화면을 들고 있지 않다(작업 주소의 frame 이 보여 준다)')
  // nothing in Lite: no thread, no message, no card
  assert.deepEqual(await liteRows(), before)
  assert.equal(await rowsOfTask(id), 0)
  // the task's own address: the owner gets it with her own token — anyone else gets nothing
  const mine = await api(aSession.access_token, `/agent-browser/tasks/${id}`)
  assert.equal(mine.status, 200)
  const v = await mine.json()
  assert.deepEqual({ id: v.id, state: v.state, readOnly: v.readOnly, title: typeof v.title, ended: !!v.endedAt }, { id, state: 'done', readOnly: true, title: 'string', ended: true })
  assert.match(v.result.summary, /^제목은 스튜디오예요\./)
  assert.ok(v.steps.length >= 1 && v.steps.length <= 8, JSON.stringify(v.steps))
  assert.equal((await api(bSession.access_token, `/agent-browser/tasks/${id}`)).status, 404)
  assert.equal((await api(null, `/agent-browser/tasks/${id}`)).status, 401)
  const list = await (await api(aSession.access_token, `/agent-browser/tasks?conversation=${room}`)).json()
  assert.deepEqual(list.tasks.map((t) => t.id), [id])
  assert.deepEqual((await (await api(bSession.access_token, `/agent-browser/tasks?conversation=${room}`)).json()).tasks, [])
  const frame = await api(aSession.access_token, `/agent-browser/tasks/${id}/frame`)
  assert.equal(frame.status, 200)
  assert.equal(frame.headers.get('content-type'), 'image/jpeg')
  const jpeg = Buffer.from(await frame.arrayBuffer())
  assert.deepEqual([jpeg[0], jpeg[1]], [0xff, 0xd8], 'JPEG')
  assert.equal((await api(bSession.access_token, `/agent-browser/tasks/${id}/frame`)).status, 404)
  // the agent follows it as any task of its own, in the same conversation
  const w = await mcp(aSession.access_token, room, 'browser_task_wait', { task_id: id, seconds: 1 })
  assert.equal(w.out.state, 'done')
  assert.equal(w.structured.browser_task.task_id, id)
})

test('AB-I-17 화면에서 멈추기: 남에게는 404, 주인이 멈추면 cancelled — 이어 하기 없음', { skip: !up }, async () => {
  process.env.PRO_BROWSER_TOOL_MS = '1500'
  const room = await chatRoom([{ id: A.id, email: A_MAIL }, AGENT])
  const GOAL = 'Process GPT 방에서 오래 기다리기'
  scripts[GOAL] = () => ['wait_for_page', { minutes: 1, until_text: '완료' }]
  const n0 = streams.length
  const r = await mcp(aSession.access_token, room, 'browser_task', { goal: GOAL, start_url: site.url })
  assert.equal(r.out.state, 'running', r.text)
  assert.deepEqual(r.structured, { browser_task: { task_id: r.out.task_id, state: 'running', read_only: true } })
  assert.match(r.out.note, /only if their app draws it there/)
  const id = r.out.task_id
  assert.equal((await (await api(aSession.access_token, `/agent-browser/tasks/${id}`)).json()).state, 'running')
  assert.equal((await api(bSession.access_token, `/agent-browser/tasks/${id}/stop`, { method: 'POST' })).status, 404)
  assert.equal((await (await api(aSession.access_token, `/agent-browser/tasks/${id}`)).json()).state, 'running', '남의 멈추기는 닿지 않았다')
  const stop = await (await api(aSession.access_token, `/agent-browser/tasks/${id}/stop`, { method: 'POST' })).json()
  assert.equal(stop.ok, true)
  const over = await until(async () => { const x = await (await api(aSession.access_token, `/agent-browser/tasks/${id}`)).json(); return x.state === 'cancelled' ? x : null }, 15000)
  assert.ok(over, '멈췄다')
  assert.match(over.result.summary, /사람이 화면에서 이 작업을 멈췄어요/)
  const w = await mcp(aSession.access_token, room, 'browser_task_wait', { task_id: id, seconds: 1 })
  assert.equal(w.out.state, 'cancelled')
  assert.equal(await rowsOfTask(id), 0)
  await new Promise((ok) => setTimeout(ok, 500))
  assert.equal(streams.length, n0, '이어 하기 없음')
  delete process.env.PRO_BROWSER_TOOL_MS
})

test('AB-I-18 다른 사람의 Process GPT 방은 「다시 시도하지 마세요」로 거절 · 방이 없는 대화와 다른 회사의 사람 없는 방은 예전처럼 · 작업 주소는 그 회사에서만', { skip: !up }, async () => {
  const theirs = await chatRoom([{ id: B.id, email: B_MAIL }, AGENT])
  const before = await liteRows()
  const r = await mcp(aSession.access_token, theirs, 'browser_task', { goal: '읽기', start_url: site.url })
  assert.equal(r.error, true)
  assert.match(r.text, /이 대화에서는 이 도구를 쓸 수 없으니 다시 시도하지 마세요 — 다시 불러도 같은 답이에요/)
  assert.equal(r.structured, null)
  assert.deepEqual(await liteRows(), before)
  // the room's own person may
  scripts['비의 방에서 읽기'] = () => ['finish', { summary: '읽었어요.' }]
  const mine = await mcp(bSession.access_token, theirs, 'browser_task', { goal: '비의 방에서 읽기', start_url: site.url })
  assert.equal(mine.error, false, mine.text)
  assert.equal(mine.structured.browser_task.task_id, mine.out.task_id)
  assert.deepEqual(await liteRows(), before)
  // the task's own address answers only in the company it was started for
  const id = mine.out.task_id
  const [t2] = await q(`select id from tenants where id <> $1 order by id limit 1`, [config.tenantId])
  assert.ok(t2, '다른 회사가 있는 DB')
  const away = { 'X-Test-Tenant': t2.id }
  assert.equal((await api(bSession.access_token, `/agent-browser/tasks/${id}`)).status, 200)
  assert.equal((await api(bSession.access_token, `/agent-browser/tasks/${id}`, { headers: away })).status, 404)
  assert.equal((await api(bSession.access_token, `/agent-browser/tasks/${id}/frame`, { headers: away })).status, 404)
  assert.equal((await api(bSession.access_token, `/agent-browser/tasks/${id}/stop`, { method: 'POST', headers: away })).status, 404)
  assert.deepEqual((await (await api(bSession.access_token, `/agent-browser/tasks?conversation=${theirs}`, { headers: away })).json()).tasks, [])
  // a conversation with no chat room (the agent service did not keep one), and one it keeps with nobody in it in another company (the
  // token's company is not the room's — a Lite turn in the other company): today's guess, never 「다시 시도하지 마세요」 — her own chat, read only
  const READ = '방이 없는 대화에서 읽기'
  scripts[READ] = () => ['finish', { summary: '읽었어요.' }]
  for (const conv of [crypto.randomUUID(), await chatRoom([], t2.id)]) {
    const n0 = (await tasksOf(A.id)).length
    const x = await mcp(aSession.access_token, conv, 'browser_task', { goal: READ, start_url: site.url })
    assert.equal(x.error, false, x.text)
    assert.equal(x.structured, null, 'Process GPT 의 방이 아니다')
    assert.match(x.out.note, /only reads public pages/)
    const card = (await tasksOf(A.id)).at(-1)
    assert.equal((await tasksOf(A.id)).length, n0 + 1, '그 사람의 방에 카드')
    assert.deepEqual({ id: card.id, thread: card.thread_id, readOnly: card.content.readOnly }, { id: x.out.task_id, thread: mainA, readOnly: true })
  }
})

// ---- a project room with sub-topics, and a server that started again (2026-11-29 production, ~14:10 KST: in a project room whose messages
// the context router files into sub-topics, 「이 방에 있는 … .pdf 파일을 NotebookLM 에서 새 노트북을 만들어 소스로 올려 줘. … 로그인이 필요하면
// 나에게 로그인을 요청해 줘」 went to the sub-topic the router picked (logprob 0.97), and the agent's browser task ran read only — 「이번에는
// '지켜보는 사람이 없는 작업'으로 처리돼 읽기만 할 수 있었어요」. Lite was restarted three times meanwhile (images at 14:17 · 14:18 · 14:22, one
// pod, strategy Recreate); the agent service goes on with a run after Lite's stream is gone) ----
//   AB-I-23 the person's request, routed into a sub-topic: a browser task the agent starts while its turn is live is the person's; after Lite
//           starts again (the turn is in no process's memory) a task of the same run is still the person's — their words from their message in
//           that sub-topic; once that request is answered, or after a message Lite composed there, a task only reads, and why it reads only is
//           on its card, on its address (owner only) and in the tool's result; 멈추기 with no turn here stops the task on that request, and
//           the next call reads only
test('AB-I-23 프로젝트 방의 주제로 간 요청: Lite 가 다시 시작돼 턴이 메모리에 없어도 그 사람의 작업 — 답한 뒤 · 서버가 지은 메시지 뒤에는 읽기만, 까닭은 카드 · 작업 주소 · 도구 결과에', { skip: !up, timeout: 240000 }, async () => {
  const TOPIC = `topic-ab-${crypto.randomBytes(4).toString('hex')}`
  const TITLE = 'https://digitalbourgeois.tistory.com/m/4765?fb'
  const jwt = aSession.access_token
  const [room] = await q(`insert into pro_threads(user_id, kind, title, conversation_id) values ($1,'project','시험 프로젝트',$2) returning id`, [A.id, `${TOPIC}-own`])
  // (the sub-topic the router made for an earlier request of this room)
  await q(`insert into context_threads(tenant_id,user_id,conversation_id,title,summary,gist,kind,turns,updated_at) values ($1,$2,$3,$4,'','','conversation',1,now())`,
    [config.tenantId, PT.scopeKey(A.id, room.id), TOPIC, TITLE])
  const router0 = config.contextRouterUrl
  config.contextRouterUrl = 'http://ctx-router.test'
  routeTo = { conv: TOPIC, title: TITLE }
  try {
    const n0 = streams.length
    const ASKED = '이 방에 있는 보고서.pdf 파일을 스튜디오 사이트에서 새 보고서로 만들어 받아 줘. 다른 것은 넣지 말고, 받은 것까지 확인해 줘. 로그인이 필요하면 나에게 로그인을 요청해 줘.'
    const p = runTurn({ user: { id: A.id, email: A_MAIL, name: '시험 에이' }, session: aSession, threadId: room.id, text: ASKED })
    const h = await nth(n0 + 1)
    assert.equal(h.body.conversation_id, TOPIC, '라우터가 고른 주제의 대화로')
    const said = (await msgs(room.id)).find((m) => m.role === 'user')
    assert.equal(said.content.conv, TOPIC, '사람의 메시지는 곧바로 그 주제')
    assert.equal(said.content.typed, true, '사람이 직접 쓴 말이라는 표시')
    await until(() => turns.agentTurnsOf(A.id).find((t) => t.conv === TOPIC))
    // the agent's first task, while its turn is live: the person's own
    const G1 = '스튜디오 첫 화면을 연다'
    scripts[G1] = () => ['finish', { summary: '열었어요.' }]
    const r1 = await outcome(mcp(jwt, TOPIC, 'browser_task', { goal: G1, start_url: site.url }), jwt, TOPIC)
    assert.equal(r1.error, false, r1.text)
    const c1 = (await tasksOf(A.id)).at(-1)
    assert.deepEqual({ thread: c1.thread_id, goal: c1.content.goal, readOnly: c1.content.readOnly ?? null, note: r1.out.note ?? null }, { thread: room.id, goal: G1, readOnly: null, note: null })
    // Lite starts again (an image update — one pod, Recreate): what it kept in memory is gone; the agent's run goes on in its own service
    turns._live.clear()
    AB._tasks.clear()
    assert.equal(turns.agentTurnsOf(A.id).length, 0, '이 서버에는 진행 중인 턴이 없다')
    const G2 = '스튜디오에서 새 보고서를 만든다'
    const g2 = toldOf(G2)
    g2.script([(b) => ['click', { i: el(b, '생성').i }], () => ['finish', { summary: '생성을 눌렀어요.' }]])
    const r2 = await outcome(mcp(jwt, TOPIC, 'browser_task', { goal: G2, start_url: site.url }), jwt, TOPIC)
    assert.equal(r2.error, false, r2.text)
    const c2 = (await tasksOf(A.id)).at(-1)
    assert.deepEqual({ thread: c2.thread_id, goal: c2.content.goal, readOnly: c2.content.readOnly ?? null, why: c2.content.readOnlyWhy ?? null, note: r2.out.note ?? null, roWhy: r2.out.read_only_why ?? null },
      { thread: room.id, goal: G2, readOnly: null, why: null, note: null, roWhy: null }, `그 사람의 작업 — ${r2.text.slice(0, 600)}`)
    assert.doesNotMatch(g2.told[0] || '', /nobody is watching/, '「생성」을 눌렀다')
    // the request is answered: a call in that sub-topic now is nobody's — it reads only, and says why
    answer(h, '스튜디오에서 새 보고서를 만들었어요.')
    await p
    const G3 = '스튜디오 첫 화면의 제목을 읽는다'
    scripts[G3] = () => ['finish', { summary: '제목은 스튜디오예요.' }]
    const r3 = await outcome(mcp(jwt, TOPIC, 'browser_task', { goal: G3, start_url: site.url }), jwt, TOPIC)
    assert.match(r3.out.note || '', /Nobody is watching/)
    assert.match(r3.out.read_only_why || '', /^no live turn — its request was answered/, r3.text.slice(0, 600))
    const c3 = (await tasksOf(A.id)).at(-1)
    assert.deepEqual({ readOnly: c3.content.readOnly, why: c3.content.readOnlyWhy }, { readOnly: true, why: r3.out.read_only_why })
    const v = await (await api(jwt, `/agent-browser/tasks/${c3.id}`)).json()
    assert.deepEqual({ readOnly: v.readOnly, why: v.readOnlyWhy }, { readOnly: true, why: r3.out.read_only_why })
    assert.equal((await api(bSession.access_token, `/agent-browser/tasks/${c3.id}`)).status, 404, '남에게는 없다')
    // a message Lite composed in that sub-topic (a teammate's words picked up, a handback) is the newest: not the person there
    await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'user','text',$2)`, [room.id, JSON.stringify({ text: '동료가 보낸 내용으로 이어서 해 줘', composed: true, conv: TOPIC })])
    const r4 = await outcome(mcp(jwt, TOPIC, 'browser_task', { goal: G3, start_url: site.url }), jwt, TOPIC)
    assert.match(r4.out.read_only_why || '', /^no live turn — the newest request there was composed by Lite/, r4.text.slice(0, 600))
    // 멈추기 with no turn here (Lite started again while a request of the person's was being answered): the task the leftover run started on
    // that request stops, and the run's next call in that sub-topic only reads
    await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'user','text',$2)`, [room.id, JSON.stringify({ text: '스튜디오에서 긴 보고서를 만들어 받아 줘', typed: true, conv: TOPIC })])
    process.env.PRO_BROWSER_TOOL_MS = '1500'
    const G5 = '스튜디오에서 긴 보고서를 생성하고 다운로드한다'
    scripts[G5] = studio('긴 보고서를 받았어요.')
    const r5 = await mcp(jwt, TOPIC, 'browser_task', { goal: G5, start_url: `${site.url}?ms=8000` })
    delete process.env.PRO_BROWSER_TOOL_MS
    assert.equal(r5.out.state, 'running', r5.text.slice(0, 600))
    const c5 = (await tasksOf(A.id)).at(-1)
    assert.deepEqual({ goal: c5.content.goal, readOnly: c5.content.readOnly ?? null }, { goal: G5, readOnly: null }, '그 사람의 작업')
    const st = await stopTurns({ user: { id: A.id, email: A_MAIL, name: '시험 에이' }, session: aSession, threadId: room.id, conversation: TOPIC })
    assert.equal(st.refused, undefined)
    const w5 = await outcome(Promise.resolve(await mcp(jwt, TOPIC, 'browser_task_wait', { task_id: r5.out.task_id, seconds: 20 })), jwt, TOPIC)
    assert.equal(w5.out.state, 'cancelled', w5.text.slice(0, 600))
    const r6 = await outcome(mcp(jwt, TOPIC, 'browser_task', { goal: G3, start_url: site.url }), jwt, TOPIC)
    assert.match(r6.out.read_only_why || '', /^no live turn — its request was stopped$/, r6.text.slice(0, 600))
  } finally {
    delete process.env.PRO_BROWSER_TOOL_MS
    config.contextRouterUrl = router0
    routeTo = null
  }
})

// 2026-12-01 production: a NotebookLM turn's browser_task_wait failed three times after about seven minutes — the turn had handed deepagents
// the page's own token with minutes left (lib/agentTokens.js); nothing on the server could show it afterwards (lib/runJournal.js)
test('AB-I-30 넘긴 토큰은 턴이 도는 동안 Lite 도구에 통하고 끝나면 거절 — 작업 기록에 턴 · 작업 · 도구 호출이 남고 주인만 읽는다', { skip: !up, timeout: 120000 }, async () => {
  const AGT = await import('../lib/agentTokens.js')
  const J = await import('../lib/runJournal.js')
  const { journalRoutes } = await import('../routes/journal.js')
  const jr = express()
  jr.use('/api', journalRoutes(bearerAuth))
  const jsrv = http.createServer(jr)
  await new Promise((r) => jsrv.listen(0, '127.0.0.1', r))
  const jurl = `http://127.0.0.1:${jsrv.address().port}/api/journal`
  try {
    const GOAL = '스튜디오에서 기록용 보고서를 생성하고 다운로드한다'
    scripts[GOAL] = studio('기록용 보고서를 받았어요.')
    // a token the auth server refuses (as it refuses one that ran out), sent with the turn as the person's page sends its own
    const [h0, p0] = aSession.access_token.split('.')
    const stale = `${h0}.${p0}.${crypto.randomBytes(24).toString('base64url')}`
    assert.equal(await userFromJwt(stale), null, '인증 서버는 이 토큰을 거절한다')
    const authUser = await userFromJwt(aSession.access_token)
    // (the room's conversation — the turn goes on in it)
    const conv = (await q('select conversation_id from pro_threads where id=$1', [mainA]))[0].conversation_id || CONV
    const n0 = streams.length
    const p = runTurn({ user: { id: A.id, email: A_MAIL, name: '시험 에이' }, session: { access_token: stale, authUser }, threadId: mainA, text: '스튜디오에서 기록용 보고서를 만들어 받아 줘' })
    const h = await nth(n0 + 1)
    h.meta(conv)
    const turn = await until(() => turns.agentTurnsOf(A.id).find((t) => t.conv === conv && !t.finished))
    assert.ok(turn, `turns: ${JSON.stringify(turns.agentTurnsOf(A.id).map((t) => ({ conv: t.conv, fin: t.finished })))}`)
    assert.equal(h.body.user_jwt, stale, '턴이 넘긴 토큰')
    const never = `${h0}.${p0}.${crypto.randomBytes(24).toString('base64url')}`
    const refused = await mcp(never, conv, 'browser_task_wait', { task_id: crypto.randomUUID(), seconds: 1 })
    assert.equal(refused.error, true, '넘긴 적 없는 토큰은 예전처럼 거절')
    assert.match(refused.text, /invalid or expired user JWT/)
    h.push({ type: 'tool_start', tool: 'browser_task', input: { goal: GOAL } })
    const r = await outcome(mcp(stale, conv, 'browser_task', { goal: GOAL, start_url: `${site.url}?ms=800` }), stale, conv)
    assert.equal(r.error, false, r.text.slice(0, 400))
    assert.equal(r.out.state, 'done', r.text.slice(0, 400))
    h.push({ type: 'tool_end', tool: 'browser_task', output: r.text })
    // a call the agent service started and never answered (deepagents sends no event for a call that failed)
    h.push({ type: 'tool_start', tool: 'browser_task_wait', input: { task_id: r.out.task_id } })
    answer(h, `스튜디오에서 ${r.out.summary}`)
    await p
    assert.ok(turn.finished)
    // the turn is over: a call already on its way is still taken for a moment, then the token is the auth server's to judge again
    assert.ok(AGT.handed(stale), 'GRACE 동안은 남는다')
    AGT._test.prune(Date.now() + AGT.GRACE_MS + 1000)
    const late = await mcp(stale, conv, 'browser_task_wait', { task_id: r.out.task_id, seconds: 1 })
    assert.equal(late.error, true, '끝난 턴의 토큰은 거절')
    // the journal: the task — where it ran, its actions with their times, how it ended — and the agent's calls that named it
    await J.flush()
    const get = async (jwt, qs) => (await realFetch(`${jurl}?${qs}`, { headers: { Authorization: `Bearer ${jwt}` } })).json()
    const task = (await get(aSession.access_token, `task=${r.out.task_id}`)).rows
    const kinds = task.map((x) => `${x.source}:${x.kind}`)
    for (const k of ['agent:browser_task', 'browser:start', 'browser:act', 'browser:end', 'mcp:call']) assert.ok(kinds.includes(k), `${k} in ${kinds.join(' ')}`)
    const act = task.find((x) => x.kind === 'act')
    assert.ok(Number.isFinite(act.data.ms?.llm) && act.data.tool, JSON.stringify(act.data))
    assert.equal(task.find((x) => x.kind === 'end').data.state, 'done')
    assert.equal(task.find((x) => x.source === 'agent').data.attended, true, '사람의 턴에서 시작한 작업')
    const thread = (await get(aSession.access_token, `thread=${mainA}`)).rows.filter((x) => x.conv === conv || x.task_id === r.out.task_id)
    const tk = thread.map((x) => `${x.source}:${x.kind}`)
    for (const k of ['agent:start', 'agent:tool', 'agent:tool_end', 'agent:tool_unanswered', 'agent:end', 'mcp:handed_token']) assert.ok(tk.includes(k), `${k} in ${tk.join(' ')}`)
    const starts = thread.filter((x) => x.kind === 'start' && x.source === 'agent')
    assert.ok(starts.length && starts.every((x) => x.data.token_left_s > 0), `넘길 때 토큰에 남은 시간: ${JSON.stringify(starts)}`)
    assert.deepEqual(thread.find((x) => x.kind === 'tool_unanswered').data.tools.map((t) => t.tool), ['browser_task_wait'])
    assert.equal(JSON.stringify(thread).includes(stale), false, '토큰은 기록에 없다')
    // someone else gets nothing of it
    assert.deepEqual((await get(bSession.access_token, `task=${r.out.task_id}`)).rows, [])
    assert.deepEqual((await get(bSession.access_token, `thread=${mainA}`)).rows, [])
  } finally {
    jsrv.close()
  }
})
