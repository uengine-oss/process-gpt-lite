// 웹을 조사한 답에 근거 카드 — 한눈 요약(에이전트의 답) 아래에 항목 카드(화면 일부 사진 · 값 · 출처 링크)와 참고 자료(작업이 실제로 연
// 페이지), 그리고 답의 「11~20시」 같은 범위 표시는 취소선이 아니다 (change openspec/changes/web-answer-evidence, 서버 lib/webEvidence.js ·
// lib/browser.js keep_evidence · lib/agentBrowser.js evidenceOfTurn · lib/agent.js, 화면 src/components/EvidenceCards.vue · src/markdownCjk.js).
// 2026-12-09 운영 녹화: 「YTN 뉴스퀘어 근처에 점심 먹을만한곳」 → 카카오맵을 읽은 답이 글과 목록뿐, 「11~20시에만 열고, 걸어서 4~5분」이
// 취소선. 사용자: 「… 메뉴들의 일부를 여기 좀 보여준다든지, 전체적으로 뭔가 요약을 하고 레퍼런스도 좀 있고 … 지금은 너무 평면적인 결과만
// 나왔거든」 · 「일반화하여 작업해야함.」
//   F-WAE-01 PC(밝은): 「가나정밀 사무실 근처 점심」 — 답의 요약 아래 카드 4개(식당 카드 3 · 메뉴판 1, 사진 · 값 · 출처 링크), 출처 글에 없는
//            값 하나는 「출처에 없음」, 참고 자료는 작업이 연 두 페이지. 요약의 「11~20시」 · 「4~5분」은 그대로(취소선 없음)
//   F-WAE-02 PC: 카드 사진을 누르면 앱의 사진 보기로 크게, Esc 로 닫힌다
//   F-WAE-03 휴대폰 390(어두운 · 밝은): 같은 답이 화면 안에 — 카드는 한 줄에 하나, 옆으로 넘치지 않음
//   F-WAE-04 PC(어두운) · 휴대폰: 다른 갈래(「레이저 거리계 두 제품 비교」) — 같은 모양(제품 2 · 사용기 1, 참고 자료 2곳)
//   F-WAE-05 PC: 근거를 남기지 않은 조사(영업 시간 하나만 물음) — 답은 지금처럼 글만(카드 · 참고 자료 없음)
//   F-WAE-06 렌더러: 채팅 답 · 문서 미리 보기(safeMarkdown) · 맥락 화면(gradeKit)이 모두 「~」 하나는 글자로, 「~~」 두 개만 취소선
// 자기 스택(lib/localStack.js — BFF + Vite, 9181 · 5581 부터 빈 포트)을 띄우고 지운다. 가짜 모델 · 판정(9186)과 가짜 deepagents(9187)는 이 파일이
// 띄운다: 가짜 deepagents 는 스트림 도중에 Lite 의 /mcp/browser 를 사람의 토큰과 X-Conversation-Id 로 부르고, 결과를 받아 요약을 쓴다. 브라우저
// 작업은 BFF 의 진짜 Chromium 이 지어낸 시험 사이트(server/test/fixtures/places.mjs — 가나지도 · 가나몰)에서 한다. 가짜 모델이 무엇을 근거로
// 남길지 정해 둔 대로 keep_evidence 를 부른다(실제 모델로 한 번 돈 결과는 record.md). 사람 · 회사는 지어낸 것(윤가람 · 가나정밀).
//   cd e2e && npx playwright test --project=feature tests/feature/web-answer-evidence.spec.js --workers=1   (공용 녹화 잠금 안에서)
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { startStack, REPO, SERVER } from '../../lib/localStack.js'

test.use({ channel: 'chromium', trace: 'off', video: 'off' })
test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/web-answer-evidence/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'webevidence-ui'
const LLM_PORT = Number(process.env.RT_FAKE_LLM_PORT || 9186)
const AGENT_PORT = Number(process.env.RT_FAKE_AGENT_PORT || 9187)
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

const ASK = {
  lunch: '가나정밀 사무실 근처에 점심 먹을 만한 곳 추천해 줘',
  compare: '레이저 거리계 가나 LD-50 이랑 다온 RM-80 비교해 줘',
  plain: '가나지도에서 라온 국수 영업 시간만 알려 줘',
}
const caseOf = (t) => (t.includes('레이저 거리계') ? 'compare' : t.includes('영업 시간만') ? 'plain' : 'lunch')
const GOAL = {
  lunch: '가나지도에서 가나정밀 근처 점심 식당을 찾아 추천할 곳을 고른다',
  compare: '가나몰에서 레이저 거리계 가나 LD-50 과 다온 RM-80 의 값과 사양을 비교한다',
  plain: '가나지도에서 라온 국수의 영업 시간을 확인한다',
}
// the agent's summary above the cards — its ranges written with one tilde, as Korean writes them
const SUMMARY = {
  lunch: '가나정밀 근처 점심은 **가나 수제버거**를 먼저 추천해요. 별점 4.6으로 가장 높고, 평일 11~20시에만 열고 걸어서 4~5분이에요. 빨리 먹으려면 **다온 돈카츠**(도보 3분), 가볍게는 **라온 국수**(잔치국수 7,000원)도 좋아요.',
  compare: '현장용이면 **다온 RM-80**이 나아요. 80m까지 재고 정확도 ±1.5mm, 충전식이에요. 값이 4만 원 싸고 가벼운 쪽은 **가나 LD-50**(89,000원, 120g)이에요. 사용기 모음은 https://example.com/rangefinder-reviews 에도 있어요.',
  plain: '라온 국수는 10:30~15:00에 열고 주말은 쉬어요. 가게 소식은 https://example.com/raon-noodle 에서 볼 수 있어요.',
}
const STEPS = ['지도에서 찾기', '근거 남기기', '추천 정리']

// ---- the fake model: the front plan, the router (DELEGATE), the plan guard, the browser's plan and its agent ----
const lastPage = (b) => { const m = [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); return m ? JSON.parse(m.content.split('\n')[0]) : { els: [], text: '', url: '' } }
const elWith = (b, text) => lastPage(b).els.find((e) => String(e.text || '').includes(text))
const toolsSoFar = (b) => b.messages.filter((m) => m.role === 'tool').length
const seen = { tools: [], evidenceOffered: [] }
function browserMove(kase, b) {
  const k = toolsSoFar(b)
  const url = String(lastPage(b).url || '')
  if (kase === 'plain') return k === 0 ? ['note', { text: '라온 국수 영업 10:30~15:00 (주말 휴무)' }] : ['finish', { summary: '라온 국수는 10:30~15:00 에 열고, 주말에는 쉬어요.' }]
  if (kase === 'lunch') {
    if (k === 0) {
      const card = (name) => elWith(b, name)?.i
      return ['keep_evidence', { items: [
        { title: '가나 수제버거', values: [{ label: '별점', text: '4.6' }, { label: '대표 메뉴', text: '수제버거 11,000원' }, { label: '영업', text: '11:00~20:00' }, { label: '거리', text: '도보 4분' }], note: '별점이 가장 높고 가까워요', i: card('가나 수제버거') },
        { title: '다온 돈카츠', values: [{ label: '별점', text: '4.4' }, { label: '대표 메뉴', text: '등심돈카츠 10,500원' }, { label: '거리', text: '도보 3분' }], note: '가장 가까워 빨리 먹기 좋아요', i: card('다온 돈카츠') },
        // (a value the page does not show — worked out by the model: it stays, marked as not on its source)
        { title: '라온 국수', values: [{ label: '대표 메뉴', text: '잔치국수 7,000원' }, { label: '영업', text: '10:30~15:00 (주말 휴무)' }, { label: '줄', text: '점심엔 10분쯤 기다림' }], note: '가볍고 값이 싸요', i: card('라온 국수') },
      ] }]
    }
    if (k === 1) return ['goto', { url: url.replace(/\/search.*$/, '/place/1') }]
    if (k === 2) return ['keep_evidence', { items: [{ title: '가나 수제버거 메뉴판', values: [{ label: '수제버거', text: '11,000원' }, { label: '점심 세트(버거+음료)', text: '13,500원' }], note: '점심 세트가 있어요', box: [0.17, 0.4, 0.66, 0.24] }] }]
    return ['finish', { summary: '가나정밀 근처 점심 식당 세 곳과 가나 수제버거의 메뉴판을 근거로 남겼어요. 가나 수제버거(별점 4.6), 다온 돈카츠(도보 3분), 라온 국수(잔치국수 7,000원).' }]
  }
  // compare: the two products as the page shows them, then one review
  if (k === 0) return ['keep_evidence', { items: [
    { title: '가나 LD-50', values: [{ label: '가격', text: '89,000원' }, { label: '측정 거리', text: '최대 50m' }, { label: '정확도', text: '±2mm' }, { label: '무게', text: '120g' }], note: '싸고 가벼워요', box: [0.117, 0.1, 0.377, 0.62] },
    { title: '다온 RM-80', values: [{ label: '가격', text: '129,000원' }, { label: '측정 거리', text: '최대 80m' }, { label: '정확도', text: '±1.5mm' }, { label: '전원', text: '충전식(USB-C)' }], note: '멀리 · 정확하게 재요', box: [0.506, 0.1, 0.377, 0.62] },
  ] }]
  if (k === 1) return ['goto', { url: url.replace(/\/compare.*$/, '/review/2') }]
  if (k === 2) return ['keep_evidence', { items: [{ title: '다온 RM-80 사용기', values: [{ label: '배터리', text: '한 번 충전으로 약 3,000회' }], note: '햇빛 아래 30m 이상은 조준이 어렵대요', box: [0.2, 0.09, 0.6, 0.3] }] }]
  return ['finish', { summary: '두 제품의 값 · 사양과 다온 RM-80 사용기를 근거로 남겼어요.' }]
}
function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '')
  const names = (b.tools || []).map((t) => t.function?.name)
  if (b.logprobs) return { content: 'B' }
  if (sys.includes("Name the website(s) the person's own words ask")) return { content: JSON.stringify({ sites: [], skills: [] }) }
  if (sys.includes('what you understood and how the work will go')) return { delay: 120, content: JSON.stringify({ understood: '웹에서 찾아 근거와 함께 정리할게요.', steps: STEPS, tier: 'standard', certainty: 'sure' }) }
  if (/Break a web task/.test(sys)) return { content: JSON.stringify({ title: String(b.messages[1].content).split('\n')[0].slice(0, 30), steps: ['페이지 열기', '근거 남기기', '정리'] }) }
  if (names.includes('finish')) {
    const goal = (/Goal: (.*)/.exec(sys)?.[1] || '').trim()
    const kase = Object.entries(GOAL).find(([, g]) => g === goal)?.[0]
    seen.evidenceOffered.push(names.includes('keep_evidence'))
    const [name, args] = kase ? browserMove(kase, b) : ['finish', { summary: '끝났어요.' }]
    seen.tools.push(name)
    return { tool: { name, args } }
  }
  if (names.length) return { content: 'DELEGATE' }
  if (sys.includes("You watch an assistant's work")) {
    const final = sys.includes('"steps": [{"n"')
    return { content: JSON.stringify(final ? { off: false, kind: 'none', confidence: 0.1, steps: STEPS.map((_, i) => ({ n: i + 1, state: 'done' })) } : { off: false, kind: 'none', confidence: 0.1 }) }
  }
  if (/제목을|A title for/.test(sys)) return { content: '근처 점심 추천' }
  return { content: b.response_format ? '{}' : 'OK' }
}
const judgeOf = (keys) => (keys.includes('irreversible') ? { look: 0.95 } : keys.includes('login_needed') ? { ok: 1 } : keys.includes('idle') ? { idle: 1 } : keys.includes('none') ? { none: 1 } : keys.includes('new') ? { new: 1 } : { other: 1 })

// ---- the fake deepagents: Lite's /mcp/browser in the middle of its stream, then the summary from the result ----
const agent = { calls: [], results: [] }
let S, A, site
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
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const answer = (text) => { say({ type: 'plan_todos', todos: STEPS.map((content) => ({ content, status: 'completed' })) }); say({ type: 'token', content: text }); say({ type: 'done', content: text }); res.end() }
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  const c = caseOf(msg)
  agent.calls.push({ conv, c })
  say({ type: 'plan_todos', todos: STEPS.map((content, i) => ({ content, status: i ? 'pending' : 'in_progress' })) })
  await sleep(200)
  const start = c === 'compare' ? `${site.url}/compare` : `${site.url}/search?q=${encodeURIComponent('가나정밀 근처 점심')}`
  const args = { goal: GOAL[c], start_url: start }
  say({ type: 'tool_start', tool: 'browser_task', input: args })
  let r = await mcp(body.user_jwt, conv, 'browser_task', args)
  while (r.out && !FINAL.includes(r.out.state)) {
    r = await mcp(body.user_jwt, conv, 'browser_task_wait', { task_id: r.out.task_id, seconds: 60 })
  }
  say({ type: 'tool_end', tool: 'browser_task', output: r.text.slice(0, 400) })
  agent.results.push({ c, out: r.out })
  answer(SUMMARY[c])
}

let servers = []
const listen = (srv, port) => new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => { servers.push(srv); ok() }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (d) => { raw += d }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (req.url.startsWith('/judge')) {
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({ probabilities: judgeOf((b.options || []).map((o) => o.key)), model: 'fake' }))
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
  const { startPlaces } = await import(pathToFileURL(path.join(SERVER, 'test/fixtures/places.mjs')).href)
  site = await startPlaces()
  S = await startStack({ tenant: TENANT, apiFrom: 9181, webFrom: 5581, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${LLM_PORT}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_JUDGE_URL: `http://127.0.0.1:${LLM_PORT}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${AGENT_PORT}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE,
    PRO_MCP_HUB_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
    PRO_BROWSER_PROFILES: fs.mkdtempSync(path.join(REPO, 'e2e/reports/wae-profiles-')), PRO_BROWSER_PRIVATE_ALLOW: '127.0.0.1,localhost',
    PRO_BROWSER_TOOL_MS: '30000',
  } })
  A = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  await S.join(A)
  await S.api(A.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => { s.closeAllConnections?.(); s.close(ok) })
  servers = []
  await site?.close()
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    if (A) {
      await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [A.id]).catch(() => {})
      await S.q(`delete from pro_threads where user_id=$1 and kind <> 'chat'`, [A.id]).catch(() => {})
      await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, A.id]).catch(() => {})
    }
    await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
    await S.stop()
  }
})

async function open(browser, opts, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(A.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto('/chat')
  if (opts === PHONE) await p.locator('.seg button').filter({ hasText: '채팅' }).click()
  await p.locator('[data-test="chat-composer"] textarea').last().waitFor()
  return p
}
async function clearMain() {
  const [main] = await S.api(A.token, '/threads')
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
  await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, A.id]).catch(() => {})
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
const shot = async (p, name, o = {}) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), ...o }) }
const answer = (p) => p.locator('.row.r-agent').filter({ has: p.locator('.bubble.agent, .doc') }).last()
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const imgsLoaded = (loc) => loc.evaluateAll((els) => els.map((e) => (e.complete ? e.naturalWidth : 0)))
let lunchThread = ''

test('F-WAE-01 PC(밝은): 점심 추천의 답 — 요약 아래 사진 · 값 · 출처 링크 카드, 출처에 없는 값 표시, 참고 자료, 범위 「~」는 그대로', async ({ browser }) => {
  test.setTimeout(180_000)
  lunchThread = await clearMain()
  const p = await open(browser, DESK)
  await send(p, ASK.lunch)
  const ans = answer(p)
  await expect(ans.locator('.bubble.agent')).toContainText('가나 수제버거', { timeout: 120_000 })
  // the summary: its ranges as written, never struck through
  const bubble = ans.locator('.bubble.agent')
  await expect(bubble).toContainText('평일 11~20시에만 열고 걸어서 4~5분이에요')
  expect(await bubble.locator('del, s').count()).toBe(0)
  // the cards under it: three places of the map page and the menu board of the place's own page
  const ev = ans.locator('[data-test="evidence"]')
  await expect(ev).toBeVisible()
  const cards = ev.locator('[data-test="evidence-card"]')
  await expect(cards).toHaveCount(4)
  await expect(ev.locator('[data-test="evidence-head"]')).toHaveText('근거 · 4개 · 1곳에서')
  await expect(cards.nth(0)).toContainText('가나 수제버거')
  await expect(cards.nth(0)).toContainText('수제버거 11,000원')
  await expect(cards.nth(3)).toContainText('가나 수제버거 메뉴판')
  await expect(cards.nth(3)).toContainText('13,500원')
  // a picture of that part of the page on each card
  const pics = ev.locator('[data-test="evidence-pic"] img')
  await expect(pics).toHaveCount(4)
  await expect.poll(async () => (await imgsLoaded(pics)).every((w) => w >= 100), { timeout: 10_000 }).toBe(true)
  // its source: the page the task had on screen (the server set it — the model gave no address)
  const srcs = await ev.locator('[data-test="evidence-source"]').evaluateAll((els) => els.map((a) => a.getAttribute('href')))
  expect(srcs.slice(0, 3).every((h) => h.startsWith(`${site.url}/search?q=`))).toBe(true)
  expect(srcs[3]).toBe(`${site.url}/place/1`)
  await expect(ev.locator('[data-test="evidence-source"]').first()).toHaveAttribute('target', '_blank')
  // a value its page does not show: kept, marked
  await expect(ev.locator('[data-test="evidence-unseen"]')).toHaveCount(1)
  await expect(cards.nth(2).locator('[data-test="evidence-value"][data-seen="0"]')).toContainText('점심엔 10분쯤 기다림')
  // the references: the pages the task opened, the ones with evidence first
  const refs = ev.locator('[data-test="evidence-ref"]')
  await expect(refs).toHaveCount(2)
  await expect(refs.nth(0)).toContainText('가나정밀 근처 점심 - 가나지도')
  await expect(refs.nth(1)).toContainText('가나 수제버거 - 가나지도')
  // what the agent got: the evidence without pictures, and how to write over it
  const res = agent.results.at(-1).out
  expect(res.evidence.map((x) => x.title)).toEqual(['가나 수제버거', '다온 돈카츠', '라온 국수', '가나 수제버거 메뉴판'])
  expect(JSON.stringify(res).includes('/9j/')).toBe(false)
  expect(res.evidence_note).toMatch(/short summary first/)
  expect(seen.evidenceOffered.every(Boolean)).toBe(true)
  // the message keeps them (pictures are in the answer only — never a file of the conversation)
  const [row] = await S.q(`select content from pro_messages where thread_id=$1 and role='agent' and content ? 'evidence' order by created_at desc limit 1`, [lunchThread])
  expect(row.content.evidence.items.length).toBe(4)
  const files = await S.q(`select count(*)::int as n from pro_messages where thread_id=$1 and kind in ('file','files')`, [lunchThread])
  expect(files[0].n).toBe(0)
  await ans.scrollIntoViewIfNeeded()
  await shot(p, 'f-wae-01-pc-light')
  await ev.screenshot({ path: path.join(SHOTS, 'f-wae-01-pc-cards.png') })
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-WAE-02 PC: 카드 사진을 누르면 크게 보이고, Esc 로 닫힌다', async ({ browser }) => {
  test.setTimeout(60_000)
  const p = await open(browser, DESK)
  const ev = answer(p).locator('[data-test="evidence"]')
  await expect(ev).toBeVisible({ timeout: 20_000 })
  await ev.locator('[data-test="evidence-pic"]').nth(3).click()
  const mv = p.locator('[data-test="media-viewer"]')
  await expect(mv).toBeVisible()
  await expect(mv.locator('.nm')).toHaveText('가나 수제버거 메뉴판 · 127.0.0.1.jpg')
  await expect.poll(() => mv.locator('[data-test="media-full"]').evaluate((e) => e.naturalWidth)).toBeGreaterThan(300)
  await shot(p, 'f-wae-02-pc-viewer')
  await p.keyboard.press('Escape')
  await expect(mv).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-WAE-03 휴대폰 390(어두운 · 밝은): 같은 답이 화면 안에 — 카드는 한 줄에 하나, 옆으로 넘치지 않음', async ({ browser }) => {
  test.setTimeout(90_000)
  for (const theme of ['dark', 'light']) {
    const p = await open(browser, PHONE, { theme })
    const ans = answer(p)
    const ev = ans.locator('[data-test="evidence"]')
    await expect(ev).toBeVisible({ timeout: 20_000 })
    const boxes = await ev.locator('[data-test="evidence-card"]').evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return { x: r.x, w: r.width, right: r.right } }))
    expect(boxes.length).toBe(4)
    expect(new Set(boxes.map((b) => Math.round(b.x))).size).toBe(1)
    expect(boxes.every((b) => b.right <= 390 + 0.5 && b.w >= 300)).toBe(true)
    expect(await noOverflow(p)).toBe(true)
    await expect(ans.locator('.bubble.agent')).toContainText('11~20시')
    await ans.locator('.bubble.agent').scrollIntoViewIfNeeded()
    await shot(p, `f-wae-03-phone-${theme}`)
    await ev.locator('[data-test="evidence-refs"]').scrollIntoViewIfNeeded()
    await shot(p, `f-wae-03-phone-${theme}-refs`)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-WAE-04 PC(어두운) · 휴대폰: 다른 갈래 — 두 제품 비교도 같은 모양(요약 · 제품 카드 · 사용기 · 참고 자료)', async ({ browser }) => {
  test.setTimeout(180_000)
  await clearMain()
  const p = await open(browser, DESK, { theme: 'dark' })
  await send(p, ASK.compare)
  const ans = answer(p)
  await expect(ans.locator('.bubble.agent')).toContainText('다온 RM-80', { timeout: 120_000 })
  const ev = ans.locator('[data-test="evidence"]')
  const cards = ev.locator('[data-test="evidence-card"]')
  await expect(cards).toHaveCount(3)
  await expect(cards.nth(0)).toContainText('89,000원')
  await expect(cards.nth(1)).toContainText('±1.5mm')
  await expect(cards.nth(2)).toContainText('한 번 충전으로 약 3,000회')
  await expect(ev.locator('[data-test="evidence-unseen"]')).toHaveCount(0)
  await expect.poll(async () => (await imgsLoaded(ev.locator('[data-test="evidence-pic"] img'))).every((w) => w >= 100), { timeout: 10_000 }).toBe(true)
  await expect(ev.locator('[data-test="evidence-ref"]')).toHaveCount(2)
  await expect(ev.locator('[data-test="evidence-ref"]').nth(1)).toContainText('다온 RM-80 사용기 - 가나몰')
  // (the summary's own link: no link-preview cards under an answer that has evidence cards — the sources are there — spec link-preview)
  await expect(ans.locator('.bubble.agent a[href="https://example.com/rangefinder-reviews"]')).toHaveCount(1)
  await expect(ans.locator('[data-test="link-previews"]')).toHaveCount(0)
  await ans.scrollIntoViewIfNeeded()
  await shot(p, 'f-wae-04-pc-dark')
  expect(p.errors).toEqual([])
  await p.context().close()
  const m = await open(browser, PHONE)
  const mev = answer(m).locator('[data-test="evidence"]')
  await expect(mev).toBeVisible({ timeout: 20_000 })
  expect(await noOverflow(m)).toBe(true)
  await mev.scrollIntoViewIfNeeded()
  await shot(m, 'f-wae-04-phone-light')
  await m.context().close()
})

test('F-WAE-05 PC: 근거를 남기지 않은 조사 — 답은 지금처럼 글만', async ({ browser }) => {
  test.setTimeout(150_000)
  await clearMain()
  const p = await open(browser, DESK)
  await send(p, ASK.plain)
  const ans = answer(p)
  await expect(ans.locator('.bubble.agent')).toContainText('10:30~15:00', { timeout: 120_000 })
  await expect(ans.locator('[data-test="evidence"]')).toHaveCount(0)
  expect(agent.results.at(-1).out.evidence).toBeUndefined()
  // (no evidence cards: a link in the answer gets its link-preview cards, as before)
  await expect(ans.locator('[data-test="link-previews"]')).toHaveCount(1)
  await ans.scrollIntoViewIfNeeded()
  await shot(p, 'f-wae-05-pc-plain')
  await p.context().close()
})

test('F-WAE-06 렌더러: 채팅 답 · 문서 미리 보기 · 맥락 화면 모두 「~」 하나는 글자, 「~~」 두 개만 취소선', async ({ browser }) => {
  test.setTimeout(60_000)
  const p = await open(browser, DESK)
  const out = await p.evaluate(async () => {
    const { safeMarkdown } = await import('/src/safeMarkdown.js')
    const { md } = await import('/src/components/context/gradeKit.js')
    const t = '평일 11~20시에만 열고, 걸어서 4~5분이에요. 월~금 · ~~지난 메뉴~~'
    return { chat: safeMarkdown(t, { html: 'text' }), doc: safeMarkdown(t, { breaks: false }), ctx: md(t) }
  })
  for (const [where, html] of Object.entries(out)) {
    expect(html, where).toContain('11~20시에만 열고, 걸어서 4~5분이에요. 월~금')
    expect((html.match(/<del>/g) || []).length, where).toBe(1)
    expect(html, where).toContain('<del>지난 메뉴</del>')
  }
  await p.context().close()
})
