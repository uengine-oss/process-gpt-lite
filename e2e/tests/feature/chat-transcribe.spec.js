// 채팅에 붙인 녹음을 받아쓴다 — LiteLLM 모델 공통 도구 서버 pgpt-models 의 transcribe_audio (스펙 openspec/specs/speech-to-text 「채팅 에이전트는
// 첨부된 녹음을 서버의 받아쓰기로 옮긴다」, ADR openspec/changes/archive/2026-12-03-litellm-models-tool-server/design.md). 2026-12-03 운영(M-1203-05): 짧은 통화 녹음을
// 붙이고 받아써 달라고 했는데 20분 동안 1단계 「녹음 파일 열기」에 머물렀다 — 에이전트에게 받아쓰기 도구가 없어 샌드박스에 음성 모델을 내려받다 죽고
// 다시 돌았고, 메모는 영어였고, 「한 일」에는 「실행하는 중 · <프로젝트>.supabase.co」가 보였다.
//   F-TA-01 PC · 밝은 테마: 이름만 있고 종류가 없는 녹음(application/octet-stream)을 붙여 「이 통화 녹음 받아써 줘」 → 에이전트가 받은 메시지에 「녹음 · 영상
//           첨부」 줄(transcribe_audio · 그 첨부의 file 값)과 「[진행 메모] … 한국어」, 가짜 에이전트가 그 값으로 /mcp/models 를 사람의 토큰으로 부르고 →
//           받아쓰기 서비스는 그 녹음을 ko 로 받고 → 답에 받아쓴 글, 답 아래 「한 일」은 「녹음 받아쓰는 중 · 통화 녹음.m4a」(저장소 주소가 아님)
//   F-TA-02 휴대폰 390 · 밤 테마: 같은 흐름, 답이 화면 안에 있고 옆으로 넘치지 않음
// 자기 스택(lib/localStack.js: 회사 chat-transcribe-web 의 BFF 8883 + Vite 5283 — 쓰이고 있으면 멈춘다; RT_TA_API_PORT · RT_TA_WEB_PORT)을 띄우고
// 지운다. 가짜 모델(59983) · 가짜 deepagents(59984) · 가짜 받아쓰기 서비스(59985, OpenAI 형식 /v1/audio/transcriptions)는 이 파일이 띄운다.
// 가짜 deepagents 의 공통 MCP 목록(GET /mcp/common)에 pgpt-models 가 있고 mcp-hub 는 없다 — 이 회사의 에이전트에 받아쓰기 도구가 이어져 있다(/api/config
// agentTools.models). 실제 모델 · 에이전트는 부르지 않는다. 녹음은 server/fixtures/stt/call-ko.m4a(macOS say -v Yuna 로 만든 지어낸 통화), 사람 · 회사 이름도 지어낸 것.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run transcribe -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/chat-transcribe.spec.js
import { test, expect } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/speech-to-text/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const TENANT = 'chat-transcribe-web'
const API_PORT = Number(process.env.RT_TA_API_PORT || 8883)
const WEB_PORT = Number(process.env.RT_TA_WEB_PORT || 5283)
const LLM_PORT = Number(process.env.RT_TA_LLM_PORT || 59983)
const AGENT_PORT = Number(process.env.RT_TA_AGENT_PORT || 59984)
const STT_PORT = Number(process.env.RT_TA_STT_PORT || 59985)
const NOWHERE = 'http://127.0.0.1:9'
const CALL = fs.readFileSync(path.join(REPO, 'server/fixtures/stt/call-ko.m4a'))
const SAID = '여보세요, 달빛 커피 김하늘입니다. 내일 오전 열 시에 원두 스무 봉 배송 부탁드립니다.'
const busy = (p) => { try { execFileSync('lsof', ['-nP', `-iTCP:${p}`, '-sTCP:LISTEN'], { stdio: 'ignore' }); return true } catch { return false } }
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

// ---- the fake model: the front plan, the router (DELEGATE), odds readings (the last option), a title ----
function answerLlm(b) {
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) {
    const options = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => m[1])
    const pick = options.at(-1) || 'A'
    return { body: { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }, { token: options[0] || 'B', logprob: Math.log(0.05) }] }] } }] } }
  }
  if (sys.includes('what you understood and how the work will go')) return { content: JSON.stringify({ understood: '붙인 통화 녹음을 받아써 드릴게요.', steps: ['녹음 받아쓰기', '받아쓴 글 정리'], tier: 'light', certainty: 'sure' }) }
  if (b.tools) return { content: 'DELEGATE' }
  if (/제목을|A title for/.test(sys)) return { content: '통화 받아쓰기' }
  return { content: b.response_format ? '{}' : 'OK' }
}

// ---- the fake deepagents: does what the message's recording line says — calls transcribe_audio on /mcp/models with the person's token ----
const agent = { bodies: [], results: [] }
async function mcp(jwt, name, args) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/mcp/models`, { method: 'POST', headers: { Authorization: `Bearer ${jwt}`, 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })
  const t = await r.text()
  let j
  try { j = JSON.parse(t) } catch { j = JSON.parse(/^data: (.*)$/m.exec(t)[1]) }
  return { isError: !!j.result?.isError, text: (j.result?.content || []).map((c) => c.text).join('\n') }
}
async function runAgent(body, res) {
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  if (body.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: body.conversation_id })}\n\n`)
  const file = /file: "([^"]+)"/.exec(String(body.message || ''))?.[1]
  let answer = '받아쓸 녹음을 찾지 못했어요.'
  if (file) {
    // an interim note, then the tool (the progress panel's 메모 and 한 일)
    say({ type: 'token', content: '붙인 녹음을 서버 받아쓰기로 옮길게요.' })
    say({ type: 'tool_start', tool: 'transcribe_audio', input: { file } })
    const r = await mcp(body.user_jwt, 'transcribe_audio', { file })
    agent.results.push(r)
    say({ type: 'tool_end', tool: 'transcribe_audio', output: r.text.slice(0, 200) })
    const got = r.isError ? null : JSON.parse(r.text)
    answer = got ? `통화를 받아썼어요(${got.duration_s}초).\n\n> ${got.text}` : `받아쓰지 못했어요: ${r.text}`
  }
  say({ type: 'token', content: answer })
  say({ type: 'done', content: answer })
  res.end()
}

// ---- the fake transcription service (litellm-proxy in production): what it was sent ----
const stt = []
let servers = []
const listen = (srv, port) => new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => { servers.push(srv); ok() }))
const bodyOf = (req) => new Promise((ok) => { const c = []; req.on('data', (x) => c.push(x)); req.on('end', () => ok(Buffer.concat(c))) })
let S, A

test.beforeAll(async () => {
  test.setTimeout(240_000)
  for (const p of [API_PORT, WEB_PORT, LLM_PORT, AGENT_PORT, STT_PORT]) if (busy(p)) throw new Error(`port ${p} is in use — this file runs its own stack there`)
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
    // (its common MCP list carries the models' tool server — what makes the turn point the agent at transcribe_audio)
    if (req.url.startsWith('/mcp/common')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ servers: ['pgpt-folders', 'pgpt-models'] })) }
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    let body = {}
    try { body = JSON.parse(raw) } catch { /* not json */ }
    agent.bodies.push(body)
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    runAgent(body, res).catch((e) => { console.warn('[fake agent]', e.message); res.end() })
  }), AGENT_PORT)
  await listen(http.createServer(async (req, res) => {
    const buf = await bodyOf(req)
    const form = await new Request(`http://stt${req.url}`, { method: 'POST', headers: req.headers, body: buf }).formData()
    const file = form.get('file')
    stt.push({ path: req.url, model: form.get('model'), language: form.get('language'), fileName: file?.name, head: file ? Buffer.from(await file.arrayBuffer()).subarray(0, 12) : null })
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ text: SAID }))
  }), STT_PORT)
  S = await startStack({ tenant: TENANT, apiFrom: API_PORT, webFrom: WEB_PORT, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${LLM_PORT}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${AGENT_PORT}`, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_EMBED_URL: '',
    PRO_TRANSCRIBE_BASE_URL: `http://127.0.0.1:${STT_PORT}/v1`, PRO_TRANSCRIBE_API_KEY: 'fake-transcribe-key', PRO_TRANSCRIBE_MODEL: 'gpt-4o-mini-transcribe',
    PRO_TRANSCRIBE_FALLBACK_MODEL: 'whisper-1', PRO_TRANSCRIBE_SELFTEST_MIN: '0', PRO_MCP_HUB_URL: NOWHERE } })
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

// the person attaches the recording in the chat (no type: the phone's share gave none) and asks for a transcript
async function transcribeTurn(browser, opts, theme, name) {
  const [main] = await S.api(A.token, '/threads')
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
  const p = await open(browser, A, opts, { theme })
  await p.goto('/chat')
  const composer = p.locator('[data-test="chat-composer"]').last()
  const ta = composer.locator('textarea')
  await ta.waitFor()
  await composer.locator('input[type=file]').setInputFiles({ name: '통화 녹음.m4a', mimeType: 'application/octet-stream', buffer: CALL })
  await expect(composer.locator('[data-test="chat-attachment"][data-file="통화 녹음.m4a"]')).toHaveAttribute('data-state', 'ready', { timeout: 20_000 })
  const n = agent.bodies.length, m = stt.length
  await ta.fill('이 통화 녹음 받아써 줘')
  await ta.press('Enter')
  const [done] = await (async () => { for (let i = 0; i < 90; i++) { const r = await S.q(`select content from pro_messages where thread_id=$1 and role='agent' and kind='text' order by created_at desc limit 1`, [main.id]); if (r.length && r[0].content?.text?.includes('받아썼어요')) return r; await sleep(1000) } return [] })()
  expect(done, 'the agent answered with the transcript').toBeTruthy()
  const answer = p.locator('.row.r-agent.k-text').last()
  await expect(answer).toContainText(SAID, { timeout: 20_000 })
  return { p, answer, content: done.content, body: agent.bodies.slice(n).at(-1), calls: stt.slice(m) }
}

test('F-TA-01 PC: 종류 없는 녹음을 붙이고 받아써 달라고 하면 서버 받아쓰기로 옮긴 글이 답에 — 「한 일」은 파일 이름', async ({ browser }) => {
  test.setTimeout(180_000)
  // this company's agent gets the models' tool server (the common list), as /api/config says
  const cfg = await (await fetch(`http://127.0.0.1:${S.apiPort}/api/config`)).json()
  expect(cfg.agentTools.models, JSON.stringify(cfg.agentToolsVia?.models)).toBe(true)
  const { p, answer, content, body, calls } = await transcribeTurn(browser, DESK, 'light', 'f-ta-01')
  // what the agent was told: the recording line with the attachment's own address, and the notes in Korean
  const msg = String(body.message)
  const url = /「통화 녹음\.m4a」 file: "([^"]+)"/.exec(msg)?.[1]
  expect(url, msg.slice(-1200)).toMatch(new RegExp(`/storage/v1/object/public/files/pgpt-pro/${A.id}/att/[0-9a-f-]{36}\\.m4a$`))
  expect(msg).toContain('transcribe_audio 도구에 이 file 값을 그대로')
  expect(msg).toContain('샌드박스에 음성 인식 모델(whisper 등)을 설치하거나 내려받지 마세요')
  expect(msg).toContain('[진행 메모]')
  expect(msg).toContain('이 사람의 주 언어는 한국어예요')
  expect(body.files[0]).toMatchObject({ fileName: '통화 녹음.m4a', fileType: 'audio/mp4' })
  // the service got the recording (sound only — WAV parts where the server has ffmpeg, else the file as it is) in Korean, once
  expect(calls.length).toBe(1)
  expect(calls[0]).toMatchObject({ path: '/v1/audio/transcriptions', model: 'gpt-4o-mini-transcribe', language: 'ko' })
  expect(['speech.wav', 'speech.m4a']).toContain(calls[0].fileName)
  // the tool's answer: the words, how long, which model
  const got = JSON.parse(agent.results.at(-1).text)
  expect(got).toMatchObject({ text: SAID, language: 'ko', model: 'gpt-4o-mini-transcribe', parts: 1 })
  expect(Math.abs(got.duration_s - 9.9)).toBeLessThan(0.3)
  // under the answer, what it did: the step and the file's name — not the storage's host
  expect(content.work.some((w) => w.phase === '녹음 받아쓰는 중' && w.file === '통화 녹음.m4a')).toBe(true)
  await answer.locator('[data-test="work-trail"] button').click()
  await expect(answer.locator('[data-test="work-trail"] li').filter({ hasText: '녹음 받아쓰는 중' })).toContainText('통화 녹음.m4a')
  await expect(answer.locator('[data-test="work-trail"]')).not.toContainText('127.0.0.1')
  await shot(p, 'f-ta-01-transcript-light')
  expect(p.errors).toEqual([])
})

test('F-TA-02 휴대폰 390 · 밤 테마: 같은 흐름, 답이 화면 안에 있고 옆으로 넘치지 않음', async ({ browser }) => {
  test.setTimeout(180_000)
  const { p, answer, calls } = await transcribeTurn(browser, PHONE, 'dark', 'f-ta-02')
  expect(calls.length).toBe(1)
  await answer.scrollIntoViewIfNeeded()
  const box = await answer.boundingBox()
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(391)
  expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(391)
  await shot(p, 'f-ta-02-transcript-phone-dark')
  expect(p.errors).toEqual([])
})
