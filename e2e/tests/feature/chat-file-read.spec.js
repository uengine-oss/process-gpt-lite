// 앞에서 올린 첨부를 다시 시킨 요청이 다른 대화(새 주제)로 가도 에이전트가 읽는다 — pgpt-folders 의 chat_file_read (스펙
// openspec/specs/chat-file-read 「이 대화방에 올라온 파일은 다시 첨부하지 않아도 에이전트가 읽는다」 · 「파일 위치 규칙은 첨부가 실제로 있는 곳을
// 가리킨다」, ADR openspec/changes/retry-keeps-attachments/design.md). 2026-12-07 운영(휴대폰): 공문 PDF 와 단가표 그림을 올려 단가를 맞춰 달라고 한
// 턴이 모델 오류로 끝났고, 다시 보낸 요청은 「↳ 새 주제」로 갔으며, 에이전트는 「지정된 업로드 경로에서 파일 내용이 열리지 않습니다」라고 답했다.
//   F-CFR-01 PC · 밝은 테마: 메모(.txt)와 단가표 그림(.png)을 붙여 맡긴 턴은 실패로 끝나고 → 「다시 해 줘」는 다른 대화로 가고(가짜 에이전트가 새 대화 id 를
//            알림) → 그 턴의 메시지에 chat_file_read 가 있고, 가짜 에이전트가 그 대화 id 로 /mcp/folders 의 chat_file_read 를 사람의 토큰으로 불러
//            메모의 글과 그림의 표(가짜 모델이 그림을 받아 옮긴 글)를 받아 답한다 — 다시 올려 달라고 하지 않는다
//   F-CFR-02 휴대폰 390 · 밤 테마: 같은 흐름, 답이 화면 안에 있고 옆으로 넘치지 않음
// 자기 스택(lib/localStack.js: 회사 chat-file-read-web 의 BFF 8884 + Vite 5284 — 쓰이고 있으면 멈춘다; RT_CFR_API_PORT · RT_CFR_WEB_PORT)을 띄우고
// 지운다. 가짜 모델(59986) · 가짜 deepagents(59987)는 이 파일이 띄운다. 가짜 deepagents 의 공통 MCP 목록에 pgpt-folders 가 있다. 실제 모델 · 에이전트는
// 부르지 않는다. 사람 · 회사 이름과 숫자는 지어낸 것.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run file-read -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/chat-file-read.spec.js
import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/chat-file-read/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const TENANT = 'chat-file-read-web'
const API_PORT = Number(process.env.RT_CFR_API_PORT || 8884)
const WEB_PORT = Number(process.env.RT_CFR_WEB_PORT || 5284)
const LLM_PORT = Number(process.env.RT_CFR_LLM_PORT || 59986)
const AGENT_PORT = Number(process.env.RT_CFR_AGENT_PORT || 59987)
const NOWHERE = 'http://127.0.0.1:9'
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64')
const MEMO = 'IT 컨설턴트 특급 일 단가: 기준표에 맞춰 조정\n'
const TABLE = '| 등급 | 일 단가 |\n|---|---|\n| 특급 | 000,000 |'
const busy = (p) => { try { execFileSync('lsof', ['-nP', `-iTCP:${p}`, '-sTCP:LISTEN'], { stdio: 'ignore' }); return true } catch { return false } }
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

// ---- the fake model: the front plan, odds readings (the last option), a title, and the picture read (an image part) → the table ----
const looked = []
function answerLlm(b) {
  const parts = (b.messages || []).flatMap((m) => (Array.isArray(m.content) ? m.content : []))
  if (parts.some((x) => x?.type === 'image_url')) {
    looked.push(String(parts.find((x) => x?.type === 'image_url').image_url?.url || '').slice(0, 22))
    return { content: `${TABLE}\n단가표 그림` }
  }
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) {
    const options = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => m[1])
    const pick = options.at(-1) || 'A'
    return { body: { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }, { token: options[0] || 'B', logprob: Math.log(0.05) }] }] } }] } }
  }
  if (sys.includes('what you understood and how the work will go')) return { content: JSON.stringify({ understood: '붙인 자료로 단가를 맞출게요.', steps: ['자료 읽기', '단가 맞추기'], tier: 'light', certainty: 'sure' }) }
  if (b.tools) return { content: 'DELEGATE' }
  if (/제목을|A title for/.test(sys)) return { content: '단가 맞추기' }
  return { content: b.response_format ? '{}' : 'OK' }
}

// ---- the fake deepagents: the first request fails as the model did (its error in the answer); the retry goes to another conversation
// (it says so first, as the router's split did) and reads the room's files with chat_file_read on /mcp/folders, with that conversation's id ----
const agent = { bodies: [], results: [], fail: true, topic: '' }
async function mcp(jwt, conv, name, args) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/mcp/folders`, { method: 'POST', headers: { Authorization: `Bearer ${jwt}`, 'X-Conversation-Id': conv, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })
  const t = await r.text()
  let j
  try { j = JSON.parse(t) } catch { j = JSON.parse(/^data: (.*)$/m.exec(t)[1]) }
  return { isError: !!j.result?.isError, text: (j.result?.content || []).map((c) => c.text).join('\n') }
}
async function runAgent(body, res) {
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  if (agent.fail) {
    if (body.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: body.conversation_id })}\n\n`)
    const answer = 'Error code: 400 - 모델을 지금 쓸 수 없어요(가짜 오류).'
    say({ type: 'token', content: answer }); say({ type: 'done', content: answer }); return res.end()
  }
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: agent.topic })}\n\n`)
  let answer = '파일을 찾지 못했어요.'
  if (String(body.message || '').includes('chat_file_read')) {
    const got = []
    for (const name of ['단가 메모.txt', '단가표.png']) {
      say({ type: 'tool_start', tool: 'chat_file_read', input: { name } })
      const r = await mcp(body.user_jwt, agent.topic, 'chat_file_read', { name, why: 'IT 컨설턴트 단가' })
      agent.results.push(r)
      say({ type: 'tool_end', tool: 'chat_file_read', output: r.text.slice(0, 200) })
      got.push(r.isError ? null : JSON.parse(r.text))
    }
    if (got.every((g) => g?.text)) answer = `앞에서 올린 자료를 읽었어요.\n\n${got[0].text.trim()}\n\n${got[1].text}`
  }
  say({ type: 'token', content: answer })
  say({ type: 'done', content: answer })
  res.end()
}

let servers = []
const listen = (srv, port) => new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => { servers.push(srv); ok() }))
const bodyOf = (req) => new Promise((ok) => { const c = []; req.on('data', (x) => c.push(x)); req.on('end', () => ok(Buffer.concat(c))) })
let S, A

test.beforeAll(async () => {
  test.setTimeout(240_000)
  for (const p of [API_PORT, WEB_PORT, LLM_PORT, AGENT_PORT]) if (busy(p)) throw new Error(`port ${p} is in use — this file runs its own stack there`)
  fs.mkdirSync(SHOTS, { recursive: true })
  await listen(http.createServer(async (req, res) => {
    let b = {}
    try { b = JSON.parse((await bodyOf(req)).toString()) } catch { /* not json */ }
    const r = answerLlm(b)
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(r.body || { choices: [{ message: { role: 'assistant', content: r.content }, finish_reason: 'stop' }] }))
  }), LLM_PORT)
  await listen(http.createServer(async (req, res) => {
    const raw = (await bodyOf(req)).toString()
    // (its common MCP list carries the folders' tool server — what makes the turn name chat_file_read)
    if (req.url.startsWith('/mcp/common')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ servers: ['pgpt-folders', 'pgpt-models'] })) }
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    let body = {}
    try { body = JSON.parse(raw) } catch { /* not json */ }
    agent.bodies.push(body)
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    runAgent(body, res).catch((e) => { console.warn('[fake agent]', e.message); res.end() })
  }), AGENT_PORT)
  S = await startStack({ tenant: TENANT, apiFrom: API_PORT, webFrom: WEB_PORT, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${LLM_PORT}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${AGENT_PORT}`, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_EMBED_URL: '',
    PRO_MEMENTO_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE } })
  if (S.apiPort !== API_PORT || S.webPort !== WEB_PORT) throw new Error(`the stack is not on ${API_PORT} · ${WEB_PORT}`)
  A = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '김하늘')
  await S.join(A)
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  if (A) await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [A.id]).catch(() => {})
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
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(150); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const lastAgent = async (threadId, has) => { for (let i = 0; i < 90; i++) { const r = await S.q(`select content from pro_messages where thread_id=$1 and role='agent' and kind='text' order by created_at desc limit 1`, [threadId]); if (r.length && String(r[0].content?.text || '').includes(has)) return r[0]; await sleep(1000) } return null }

// the person attaches the memo and the rate table, asks; that turn fails; then they ask again, and the retry goes to another conversation
async function retryTurn(browser, opts, theme) {
  const [main] = await S.api(A.token, '/threads')
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
  agent.fail = true
  agent.topic = `cfr-topic-${Date.now().toString(36)}`
  const p = await open(browser, A, opts, { theme })
  await p.goto('/chat')
  const composer = p.locator('[data-test="chat-composer"]').last()
  const ta = composer.locator('textarea')
  await ta.waitFor()
  await composer.locator('input[type=file]').setInputFiles([{ name: '단가 메모.txt', mimeType: 'text/plain', buffer: Buffer.from(MEMO) }, { name: '단가표.png', mimeType: 'image/png', buffer: PNG }])
  for (const n of ['단가 메모.txt', '단가표.png']) await expect(composer.locator(`[data-test="chat-attachment"][data-file="${n}"]`)).toHaveAttribute('data-state', 'ready', { timeout: 20_000 })
  await ta.fill('첨부한 단가표 기준으로 IT 컨설턴트 단가 맞춰 줘')
  await ta.press('Enter')
  expect(await lastAgent(main.id, '가짜 오류'), 'the first turn failed as the model did').toBeTruthy()
  // the retry
  agent.fail = false
  const n = agent.bodies.length, r0 = agent.results.length, l0 = looked.length
  await ta.fill('다시 해 줘')
  await ta.press('Enter')
  const done = await lastAgent(main.id, '앞에서 올린 자료를 읽었어요')
  expect(done, `the retry read the files: ${JSON.stringify(agent.results.slice(r0)).slice(0, 600)}`).toBeTruthy()
  const answer = p.locator('.row.r-agent.k-text').last()
  await expect(answer).toContainText('IT 컨설턴트 특급', { timeout: 20_000 })
  return { p, answer, content: done.content, body: agent.bodies.slice(n).at(-1), results: agent.results.slice(r0), looks: looked.slice(l0) }
}

test('F-CFR-01 PC: 실패한 턴의 첨부를, 다른 대화로 간 재시도가 chat_file_read 로 읽어 답한다 — 다시 올려 달라고 하지 않는다', async ({ browser }) => {
  test.setTimeout(180_000)
  const cfg = await (await fetch(`http://127.0.0.1:${S.apiPort}/api/config`)).json()
  expect(cfg.agentTools.folders, JSON.stringify(cfg.agentToolsVia?.folders)).toBe(true)
  const { p, answer, content, body, results, looks } = await retryTurn(browser, DESK, 'light')
  // what the agent was told: the room's files are read with chat_file_read (and, where they are not in its workspace, not under uploads)
  const msg = String(body.message)
  expect(msg).toContain('chat_file_read')
  // the tool read both, by name, in the conversation the retry went to: the memo as text, the picture through the model (its bytes)
  const [memo, table] = results.map((r) => JSON.parse(r.text))
  // (a .txt is one of the readable documents — google.js fileKind, as drive_read — so its text comes back through the document reader)
  expect(memo).toMatchObject({ name: '단가 메모.txt', kind: 'document', from: 'chat' })
  expect(memo.text).toContain('IT 컨설턴트 특급')
  expect(table).toMatchObject({ name: '단가표.png', kind: 'image', from: 'chat', read_by: 'model' })
  expect(table.text).toContain('| 특급 | 000,000 |')
  expect(looks).toEqual(['data:image/png;base64,'])
  // the answer holds what was read; the retry is in the conversation it went to
  expect(String(content.text)).toContain('| 특급 | 000,000 |')
  expect(content.conv).toBe(agent.topic)
  await expect(answer).not.toContainText('다시 첨부')
  await shot(p, 'f-cfr-01-retry-reads-light')
  expect(p.errors).toEqual([])
})

test('F-CFR-02 휴대폰 390 · 밤 테마: 같은 흐름, 답이 화면 안에 있고 옆으로 넘치지 않음', async ({ browser }) => {
  test.setTimeout(180_000)
  const { p, answer, results } = await retryTurn(browser, PHONE, 'dark')
  expect(results.length).toBe(2)
  await answer.scrollIntoViewIfNeeded()
  const box = await answer.boundingBox()
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(391)
  expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(391)
  await shot(p, 'f-cfr-02-retry-reads-phone-dark')
  expect(p.errors).toEqual([])
})
