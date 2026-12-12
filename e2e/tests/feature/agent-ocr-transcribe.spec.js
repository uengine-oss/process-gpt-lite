// 그림으로 된 PDF 는 쪽을 그림으로 읽고, 받아쓰기 키가 거절되면 다시 부르지 않는다 — chat_file_read(pgpt-folders) · transcribe_audio(pgpt-models)
// (스펙 openspec/specs/chat-file-read 「그림으로 된 PDF 는 쪽을 그림으로 읽어 쪽마다 글로 돌려준다」, speech-to-text 「받아쓰기 서비스가 서버의 키를
// 받지 않으면 다시 부르지 말라고 알린다」, ADR openspec/changes/agent-ocr-transcribe/design.md). 2026-12-12 운영(휴대폰): 프로젝트에서 「여기서 언급된
// AI 광고 자판기 시스템을 설계해 봐」 — 슬라이드 PDF 13쪽이 모두 그림이라 글을 꺼내지 못해 샌드박스 OCR 이 깨졌고, 오디오 오버뷰 m4a 받아쓰기는
// http-401 로 두 번 실패해 계획 1단계에서 멈췄다.
//   F-AOT-01 PC · 밝은 테마: 그림만 든 슬라이드 PDF 와 녹음을 붙여 설계를 맡기면 → 가짜 에이전트가 chat_file_read 로 PDF 를 읽고(서버가 쪽을 그려 가짜
//            모델에 [1쪽]…[3쪽] 그림으로 — 답은 쪽마다 옮긴 글), transcribe_audio 를 한 번 부른다 → 받아쓰기 서비스가 두 모델 모두 401 → 도구는
//            key_refused · retry false → 에이전트는 다시 부르지 않고 슬라이드 내용으로 답하며 「관리자가 받아쓰기 키를 고쳐야 한다」고 알린다
//   F-AOT-02 휴대폰 390 · 밤 테마: 같은 흐름, 답이 화면 안에 있고 옆으로 넘치지 않음(같은 읽기라 F-AOT-01 의 남은 결과를 받는다 — 쪽을 다시 그리지 않음)
// 쪽 읽기는 작업 파드의 일거리(lib/pdfPageJobs.js): 이 스택의 서버 프로세스가 일거리를 집는다(PRO_PDF_PAGES_WORKER 기본 on — 개발 DB 에 sql/086).
// 자기 스택(lib/localStack.js: 회사 agent-ocr-web 의 BFF 8894 + Vite 5294 — 쓰이고 있으면 멈춘다; RT_AOT_API_PORT · RT_AOT_WEB_PORT)을 띄우고 지운다.
// 가짜 모델(59994 — 그림을 읽지 못하고, 받은 쪽 머리마다 정해 둔 글로 답하는 대역) · 가짜 deepagents(59995) · 가짜 받아쓰기 서비스(59996, 언제나 401)는
// 이 파일이 띄운다. 실제 모델 · 에이전트는 부르지 않는다. PDF 는 server/fixtures/pages/slides-ko.pdf(지어낸 가나정밀 기획안), 녹음은
// server/fixtures/stt/call-ko.m4a. 사람 · 회사 이름은 지어낸 것.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run aot -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/agent-ocr-transcribe.spec.js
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
const TENANT = 'agent-ocr-web'
const API_PORT = Number(process.env.RT_AOT_API_PORT || 8894)
const WEB_PORT = Number(process.env.RT_AOT_WEB_PORT || 5294)
const LLM_PORT = Number(process.env.RT_AOT_LLM_PORT || 59994)
const AGENT_PORT = Number(process.env.RT_AOT_AGENT_PORT || 59995)
const STT_PORT = Number(process.env.RT_AOT_STT_PORT || 59996)
const NOWHERE = 'http://127.0.0.1:9'
const SLIDES = fs.readFileSync(path.join(REPO, 'server/fixtures/pages/slides-ko.pdf'))
const CALL = fs.readFileSync(path.join(REPO, 'server/fixtures/stt/call-ko.m4a'))
const PAGE_TEXT = { 1: 'AI 광고 자판기 시스템 — 가나정밀 · 2026 기획안', 2: '시스템 구성 — 입력 노드 · 시스템 처리기 · 출력 노드, 한 대 월 광고비 14,000원', 3: '광고 유치 채널 — 지하철 역사 매장 · 대학 캠퍼스 편의점, 첫 달 목표 자판기 30대' }
const PDF_NAME = '온라인 현금 자판기 슬라이드.pdf'
const REC_NAME = '오디오 오버뷰.m4a'
const busy = (p) => { try { execFileSync('lsof', ['-nP', `-iTCP:${p}`, '-sTCP:LISTEN'], { stdio: 'ignore' }); return true } catch { return false } }
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

// ---- the fake model: the front plan, the router (DELEGATE), odds readings, a title — and the pages of a picture PDF (it cannot see them: it answers
// each page header it was given with that page's text) ----
const pageCalls = []
function answerLlm(b) {
  const parts = (b.messages || []).flatMap((m) => (Array.isArray(m.content) ? m.content : []))
  if (parts.some((x) => x?.type === 'image_url')) {
    const pages = parts.filter((x) => x.type === 'text' && x.text.startsWith('[') && x.text.endsWith('쪽]')).map((x) => Number(x.text.slice(1, -2)))
    pageCalls.push({ pages, pictures: parts.filter((x) => x.type === 'image_url').map((x) => x.image_url.url.slice(0, 23)) })
    return { content: pages.map((n) => `[${n}쪽]\n${PAGE_TEXT[n] || ''}`).join('\n\n') }
  }
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) {
    const options = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => m[1])
    const pick = options.at(-1) || 'A'
    return { body: { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }, { token: options[0] || 'B', logprob: Math.log(0.05) }] }] } }] } }
  }
  if (sys.includes('what you understood and how the work will go')) return { content: JSON.stringify({ understood: '슬라이드와 녹음에서 AI 광고 자판기 내용을 확인해 설계할게요.', steps: ['자료에서 AI 광고 자판기 내용 확인', '시스템 구조 설계'], tier: 'light', certainty: 'sure' }) }
  if (b.tools) return { content: 'DELEGATE' }
  if (/제목을|A title for/.test(sys)) return { content: 'AI 광고 자판기 설계' }
  return { content: b.response_format ? '{}' : 'OK' }
}

// ---- the fake deepagents: reads the slide PDF with chat_file_read and the recording with transcribe_audio — once, as its retry rule says ----
const agent = { bodies: [], results: [] }
async function mcp(server, jwt, conv, name, args) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/mcp/${server}`, { method: 'POST',
    headers: { Authorization: `Bearer ${jwt}`, ...(conv ? { 'X-Conversation-Id': conv } : {}), 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })
  const t = await r.text()
  let j
  try { j = JSON.parse(t) } catch { j = JSON.parse(/^data: (.*)$/m.exec(t)[1]) }
  return { isError: !!j.result?.isError, text: (j.result?.content || []).map((c) => c.text).join('\n') }
}
async function runAgent(body, res) {
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const conv = body.conversation_id || ''
  if (conv) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  const msg = String(body.message || '')
  say({ type: 'token', content: '슬라이드와 녹음을 읽을게요.' })
  say({ type: 'tool_start', tool: 'chat_file_read', input: { name: PDF_NAME } })
  const pdf = await mcp('folders', body.user_jwt, conv, 'chat_file_read', { name: PDF_NAME, why: 'AI 광고 자판기 시스템 설계' })
  agent.results.push({ tool: 'chat_file_read', ...pdf })
  say({ type: 'tool_end', tool: 'chat_file_read', output: pdf.text.slice(0, 200) })
  const file = /file: "([^"]+)"/.exec(msg)?.[1]
  let heard = null
  if (file) {
    say({ type: 'tool_start', tool: 'transcribe_audio', input: { file } })
    const r = await mcp('models', body.user_jwt, conv, 'transcribe_audio', { file })
    agent.results.push({ tool: 'transcribe_audio', ...r })
    say({ type: 'tool_end', tool: 'transcribe_audio', output: r.text.slice(0, 200) })
    heard = r.isError ? JSON.parse(r.text) : JSON.parse(r.text)
  }
  const got = pdf.isError ? null : JSON.parse(pdf.text)
  const lines = []
  if (got?.read_pages?.length) lines.push(`슬라이드 ${got.read_pages.length}쪽을 읽었어요.`, '', got.text)
  else lines.push(`슬라이드를 읽지 못했어요: ${got?.note || pdf.text}`)
  // (retry: false — it does not call again; it says what the person can do)
  if (heard?.code === 'key_refused' && heard.retry === false) lines.push('', `녹음은 받아쓰지 못했어요 — ${heard.error.split(' — ')[0]}. 관리자가 받아쓰기 설정(키)을 고쳐야 해요. 슬라이드 내용으로 먼저 설계할게요.`)
  else if (heard?.text) lines.push('', `녹음: ${heard.text}`)
  const answer = lines.join('\n')
  say({ type: 'token', content: answer })
  say({ type: 'done', content: answer })
  res.end()
}

// ---- the fake transcription service (litellm-proxy in production): this server's key is not taken ----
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
    stt.push({ path: req.url, model: form.get('model') })
    res.writeHead(401, { 'content-type': 'application/json' }).end(JSON.stringify({ error: { message: 'Authentication Error, key not allowed to access model', type: 'auth_error', code: '401' } }))
  }), STT_PORT)
  S = await startStack({ tenant: TENANT, apiFrom: API_PORT, webFrom: WEB_PORT, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${LLM_PORT}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${AGENT_PORT}`, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_EMBED_URL: '',
    PRO_MEMENTO_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE,
    PRO_TRANSCRIBE_BASE_URL: `http://127.0.0.1:${STT_PORT}/v1`, PRO_TRANSCRIBE_API_KEY: 'fake-transcribe-key', PRO_TRANSCRIBE_MODEL: 'gpt-4o-mini-transcribe',
    PRO_TRANSCRIBE_FALLBACK_MODEL: 'whisper-1', PRO_TRANSCRIBE_SELFTEST_MIN: '0', PRO_FFMPEG: '0' } })
  if (S.apiPort !== API_PORT || S.webPort !== WEB_PORT) throw new Error(`the stack is not on ${API_PORT} · ${WEB_PORT}`)
  A = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  await S.join(A)
  // (a read kept from an earlier run — the same person, file and pages — would answer without drawing the pages: start from none)
  await S.q('delete from pro_pdf_page_jobs where tenant_id=$1', [TENANT]).catch(() => {})
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  if (A) await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [A.id]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_pdf_page_jobs where tenant_id=$1', [TENANT]).catch(() => {})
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

// the person attaches the slides and the recording and asks for the design
async function designTurn(browser, opts, theme) {
  const [main] = await S.api(A.token, '/threads')
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
  const p = await open(browser, A, opts, { theme })
  await p.goto('/chat')
  const composer = p.locator('[data-test="chat-composer"]').last()
  const ta = composer.locator('textarea')
  await ta.waitFor()
  await composer.locator('input[type=file]').setInputFiles([{ name: PDF_NAME, mimeType: 'application/pdf', buffer: SLIDES }, { name: REC_NAME, mimeType: 'audio/mp4', buffer: CALL }])
  for (const n of [PDF_NAME, REC_NAME]) await expect(composer.locator(`[data-test="chat-attachment"][data-file="${n}"]`)).toHaveAttribute('data-state', 'ready', { timeout: 20_000 })
  const n = agent.bodies.length, r0 = agent.results.length, s0 = stt.length, c0 = pageCalls.length
  await ta.fill('여기서 언급된 AI 광고 자판기 시스템을 설계해 봐')
  await ta.press('Enter')
  const [done] = await (async () => { for (let i = 0; i < 120; i++) { const r = await S.q(`select content from pro_messages where thread_id=$1 and role='agent' and kind='text' order by created_at desc limit 1`, [main.id]); if (r.length && String(r[0].content?.text || '').includes('쪽을 읽었어요')) return r; await sleep(1000) } return [] })()
  expect(done, `the agent answered from the slides: ${JSON.stringify(agent.results.slice(r0)).slice(0, 800)}`).toBeTruthy()
  const answer = p.locator('.row.r-agent.k-text').last()
  await expect(answer).toContainText('14,000원', { timeout: 20_000 })
  return { p, answer, body: agent.bodies.slice(n).at(-1), results: agent.results.slice(r0), calls: stt.slice(s0), pages: pageCalls.slice(c0) }
}

test('F-AOT-01 PC: 그림 PDF 는 쪽을 그림으로 읽어 답하고, 받아쓰기 키 거절은 한 번에 알린다', async ({ browser }) => {
  test.setTimeout(240_000)
  const cfg = await (await fetch(`http://127.0.0.1:${S.apiPort}/api/config`)).json()
  expect(cfg.agentTools.folders && cfg.agentTools.models, JSON.stringify(cfg.agentToolsVia)).toBe(true)
  const { p, answer, results, calls, pages } = await designTurn(browser, DESK, 'light')
  // the PDF: the server drew its three pages and the (stand-in) model got them as JPEG pictures under their headers, in one call
  expect(pages).toEqual([{ pages: [1, 2, 3], pictures: ['data:image/jpeg;base64,', 'data:image/jpeg;base64,', 'data:image/jpeg;base64,'] }])
  const pdf = JSON.parse(results.find((r) => r.tool === 'chat_file_read').text)
  expect(pdf).toMatchObject({ name: PDF_NAME, kind: 'document', read_by: 'model', pages: 3, read_pages: [1, 2, 3] })
  expect(pdf.no_text).toBeUndefined()
  for (const t of Object.values(PAGE_TEXT)) expect(pdf.text).toContain(t)
  // the recording: both models refused the key once each → key_refused · retry false, and the agent did not call again
  expect(calls.map((c) => c.model)).toEqual(['gpt-4o-mini-transcribe', 'whisper-1'])
  const tr = results.filter((r) => r.tool === 'transcribe_audio')
  expect(tr.length).toBe(1)
  expect(JSON.parse(tr[0].text)).toMatchObject({ code: 'key_refused', reason: 'http-401', retry: false })
  await expect(answer).toContainText('슬라이드 3쪽을 읽었어요')
  await expect(answer).toContainText('관리자가 받아쓰기 설정(키)을 고쳐야 해요')
  await expect(answer).not.toContainText('127.0.0.1')
  await shot(p, 'f-aot-01-pages-and-key-light')
  expect(p.errors).toEqual([])
})

test('F-AOT-02 휴대폰 390 · 밤 테마: 같은 흐름, 답이 화면 안에 있고 옆으로 넘치지 않음', async ({ browser }) => {
  test.setTimeout(240_000)
  const { p, answer, calls } = await designTurn(browser, PHONE, 'dark')
  expect(calls.length).toBe(2)
  await answer.scrollIntoViewIfNeeded()
  const box = await answer.boundingBox()
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(391)
  expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(391)
  await shot(p, 'f-aot-02-pages-and-key-phone-dark')
  expect(p.errors).toEqual([])
})
