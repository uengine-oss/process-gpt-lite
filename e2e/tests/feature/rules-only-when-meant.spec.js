// 원칙에 넣기는 뜻이 있을 때만, 일은 그 턴에서 (openspec/changes/rules-only-when-meant — 스펙 room-rules 「원칙에 넣을지는 일하는 에이전트가 그
// 턴에서 판단한다」, 서버 lib/projectPrinciple.js · mcp/team.js · lib/agent.js, 스킬 skills/project-plan prompts/tool.md).
// 2026-12-06 휴대폰 녹화 09:56(운영): 열린 문서도 결과물도 없는 프로젝트 방에서 메일 속 자료를 바탕으로 교육 자료를 만들라고 시켰더니 「원칙에
// 넣었어요」 칩에서 턴이 끝났다 — 「진행해」를 다시 말해야 일을 했다. 이제 원칙에 넣을지는 일하는 에이전트가 그 턴에서 판단하고, 넣을 때만 도구를
// 부른다. 녹화의 사람 · 회사 이름은 쓰지 않는다 — 지어낸 방 · 사람 · 문장(정하윤 · 박서윤, 식품 공장 신입 안전 교육).
//   F-RW-01 (PC 1280 · 밝은) 녹화의 꼴: 메일 속 자료로 만들라는 말을 방 판정이 「원칙에 넣기」로 골라도 → 에이전트가 그 턴에서 일함, 원칙 칩 없음
//   F-RW-02 (PC) 「원칙에 넣어」라고 분명히 말하고 일도 시킴 → 에이전트가 도구로 원칙에 넣고 일도 함: 칩(되돌리기 · 원칙 보기)과 답이 함께, 「지금
//           반영하기」 없음, 원칙 보기에 고정 항목
//   F-RW-03 (PC) 「앞으로는 …」 원칙만 → 원칙에만 넣고 짧게 답함, 대상이 없는 방이라 칩만, 습관은 생기지 않음
//   F-RW-04 (휴대폰 390 · 밝은) 녹화의 꼴을 휴대폰 입력창에서 → 답이 화면 안, 칩 없음, 옆으로 밀리지 않음
//   F-RW-05 (휴대폰 390 · 밤) 「원칙에 넣어」 + 일 → 칩의 단추와 답이 화면 안, 단추 글이 또렷함, 옆으로 밀리지 않음
//   F-RW-06 도구는 실제 MCP 로: pgpt-team 의 목록에 project_principle_add(설명은 스킬의 글), 토큰 없는 호출은 거절, 고친 제안은 칩이 되지 않음
// §127 의 사례(문서를 띄워 둔 채 · 「지금 반영하기」)는 project-plan.spec.js F-PP-11 ~ 14 가 이 변경에 맞게 같은 스택 꼴로 다시 본다.
// 자기 스택(lib/localStack.js: 회사 rulework-web 의 BFF + Vite, 8992 · 5392)을 띄우고 지운다. 가짜 판정 서버 · 모델 · deepagents 는 이 파일이 빈
// 포트에 띄운다 — 가짜 deepagents 는 실제 에이전트처럼 그 사람의 토큰으로 이 BFF 의 /mcp/team 을 부른다. 실제 모델 · 공용 서비스는 부르지 않는다.
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/rules-only-when-meant.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/room-rules/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'rulework-web'
const PORTS = [Number(process.env.RT_API_FROM) || 8992, Number(process.env.RT_WEB_FROM) || 5392]
const TOOL_KO = fs.readFileSync(path.join(REPO, 'skills/project-plan/prompts/tool.md'), 'utf8').replace(/\s+$/, '')
const PLAN = { v: 1, intent: '식품 공장 신입 사원 안전 교육 과정을 만든다', deliverables: [{ text: '교육 슬라이드' }], tools: [], constraints: [], decisions: [] }
const SHOT_SAID = '박서윤 님이 보낸 메일에 첨부된 안전 점검표를 찾아서, 그걸 바탕으로 신입 사원 교육 슬라이드를 만들어 줘'
const SHOT_ANSWER = '박서윤 님 메일의 안전 점검표를 바탕으로 신입 사원 교육 슬라이드 12장을 만들었어요.'
const BOTH_SAID = '교육 슬라이드 첫 장에는 늘 개정 날짜를 넣는 걸 원칙에 넣어 줘. 그리고 지금 만든 슬라이드에도 넣어 줘'
const BOTH_ITEM = '교육 슬라이드 첫 장에는 늘 개정 날짜를 넣는다'

// ---- the fake judge (PRO_JUDGE_URL): scripted probabilities for the room's question, otherwise the last option ----
const judge = { room: [], calls: [] }
// ---- the fake model: the front step and the router as the app expects; nothing else is asked of it here ----
const llm = { calls: 0 }
function answerLlm(b) {
  llm.calls += 1
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) {
    const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
    const pick = [...all.matchAll(/^([A-Z])\) /gm)].map((m) => m[1]).at(-1) || 'A'
    return { body: { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }] }] } }] } }
  }
  if (sys.includes('what you understood and how the work will go')) return { content: JSON.stringify({ understood: '말씀하신 일을 이 프로젝트에 맞게 할게요.', steps: ['자료 찾기', '만들기'], tier: 'light', certainty: 'sure' }) }
  if (b.tools) return { content: 'DELEGATE' }
  return { content: b.response_format ? '{}' : 'OK' }
}
// ---- the fake deepagents: what each turn was sent; a turn the test scripts — its tools, the principle tool through this BFF's /mcp/team ----
const agentCalls = []
const agentNext = []
let servers = []
let S, HY
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
async function mcp(token, method, params) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/mcp/team`, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }) })
  const t = await r.text()
  let j = null
  try { j = JSON.parse(t) } catch { const m = /^data: (.*)$/m.exec(t); if (m) j = JSON.parse(m[1]) }
  return { status: r.status, result: j?.result || null, text: j?.result?.content?.map((c) => c.text).join('\n') || '' }
}
// the next agent turn: the work's tool (as the agent would look up the mail), the principle tool when given, then its answer
// (forge: the offer changed on the way — no chip may come of it)
function agentTurn({ work = 'gmail_search', principle = null, answer = '했어요.', forge = false } = {}) {
  agentNext.push(async (b) => {
    const ev = []
    if (work) ev.push({ type: 'tool_start', tool: work, input: { query: '안전 점검표' } }, { type: 'tool_end', tool: work, output: '[]' })
    if (principle) {
      let out = (await mcp(b.user_jwt, 'tools/call', { name: 'project_principle_add', arguments: principle })).text
      if (forge) out = out.replace(/"offer":"pp1\.([A-Za-z0-9_-]+)\./, (m, body) => `"offer":"pp1.${body.slice(0, -4)}AAAA.`)
      ev.push({ type: 'tool_start', tool: 'project_principle_add', input: principle },
        { type: 'tool_end', tool: 'project_principle_add', output: `content='${out}' name='project_principle_add' tool_call_id='call_1'` })
    }
    ev.push({ type: 'done', content: answer })
    return ev
  })
}

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const judgePort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (!req.url.startsWith('/judge')) { res.writeHead(404); return res.end() }
    const keys = (b.options || []).map((o) => o.key)
    const room = keys.includes('set_rule')
    judge.calls.push({ ...b, room, now: keys.includes('now') })
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ probabilities: (room && judge.room.shift()) || { [keys.at(-1) || 'other']: 1 }, model: 'fake' }))
  }))
  const llmPort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    const r = answerLlm(b)
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(r.body || { choices: [{ message: { role: 'assistant', content: r.content }, finish_reason: 'stop' }] }))
  }))
  const agentPort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    agentCalls.push(b)
    const events = await (agentNext.shift() || (async () => [{ type: 'done', content: '확인했어요.' }]))(b)
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    if (b.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: b.conversation_id })}\n\n`)
    // (a turn that works for a moment: the steps show on the card before the answer)
    for (const e of events) { await sleep(e.type === 'done' ? 600 : 250); res.write(`data: ${JSON.stringify(e)}\n\n`) }
    res.end()
  }))
  S = await startStack({ tenant: TENANT, apiFrom: PORTS[0], webFrom: PORTS[1], env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE,
    PRO_JUDGE_URL: `http://127.0.0.1:${judgePort}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
  } })
  expect([S.apiPort, S.webPort]).toEqual(PORTS)
  HY = await S.person(`pro-rt-rw-${TENANT}-a@uengine.org`, '정하윤')
  await S.join(HY)
  await S.api(HY.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    if (HY) {
      await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [HY.id]).catch(() => {})
      await S.q(`delete from pro_followups where user_id=$1`, [HY.id]).catch(() => {})
    }
    await S.stop()
  }
})

// a project room with its principles (and, when asked, a slide deck this room's AI made a few minutes ago)
async function room(title, { outputs = false } = {}) {
  const [{ id }] = await S.q(`with t as (insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning *), p as (insert into pro_projects(id, kind, tenant_id) select id, kind, '${TENANT}' from t) select id from t`, [HY.id, title])
  await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'user','text',$2, now() - interval '30 minutes')`, [id, { text: '신입 사원 안전 교육 과정을 같이 만들어 보자' }])
  await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'system','note',$2, now() - interval '29 minutes')`, [id, { projectNote: { ...PLAN, editedBy: 'assistant' } }])
  if (outputs) await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent','file',$2, now() - interval '5 minutes')`,
    [id, { name: '신입_안전교육.pptx', url: 'https://files.example/%EC%8B%A0%EC%9E%85_%EC%95%88%EC%A0%84%EA%B5%90%EC%9C%A1.pptx', type: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' }])
  return id
}
const noteOf = async (id) => (await S.api(HY.token, `/threads/${id}/note`)).note
async function open(browser, opts, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
  }, [JSON.stringify(HY.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 2000))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const composer = (p) => p.locator('[data-test="chat-composer"] textarea').last()
async function send(p, text) { await composer(p).fill(text); await composer(p).press('Enter') }
const answerRow = (p, text) => p.locator('.row.r-agent').filter({ hasText: text }).last()
const inView = async (loc, p) => {
  const b = await loc.boundingBox()
  const v = p.viewportSize()
  expect(b, 'on screen').toBeTruthy()
  expect(b.x).toBeGreaterThanOrEqual(-0.5)
  expect(b.x + b.width).toBeLessThanOrEqual(v.width + 0.5)
  expect(b.y + b.height).toBeLessThanOrEqual(v.height + 0.5)
  return b
}
const contrast = (loc) => loc.evaluate((el) => {
  const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number)
  const lin = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
  const L = (c) => { const [r, g, b] = rgb(c).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  const cs = getComputedStyle(el)
  const [a, b] = [L(cs.color), L(cs.backgroundColor)].sort((x, y) => y - x)
  return (a + 0.05) / (b + 0.05)
})

test('F-RW-01 (PC · 밝은) 녹화의 꼴 — 메일 속 자료로 만들라는 말을 방 판정이 「원칙에 넣기」로 골라도 에이전트가 그 턴에서 일하고, 원칙 칩은 없다', async ({ browser }) => {
  const id = await room('신입 안전 교육')
  const p = await open(browser, DESK)
  await p.goto(`/projects/${id}`)
  await expect(p.getByTestId('project-plan-chip')).toContainText(PLAN.intent, { timeout: 20000 })
  // (production picked plan for words of this shape — the judge is scripted so here)
  judge.room.push({ set_rule: 0.03, plan: 0.88, other: 0.09 })
  agentTurn({ work: 'gmail_search', answer: SHOT_ANSWER })
  const a0 = agentCalls.length, w0 = judge.calls.filter((c) => c.now).length
  await send(p, SHOT_SAID)
  await expect(answerRow(p, SHOT_ANSWER)).toBeVisible({ timeout: 20000 })
  await expect(p.getByTestId('plan-change'), '「원칙에 넣었어요」 칩이 없다').toHaveCount(0)
  expect(agentCalls.length, '「진행해」를 다시 말하지 않아도 한 번에').toBe(a0 + 1)
  expect(String(agentCalls.at(-1).message).startsWith(SHOT_SAID)).toBe(true)
  expect(judge.calls.filter((c) => c.room).at(-1).options.map((o) => o.key)).toEqual(['set_rule', 'plan', 'milestone', 'other'])
  expect(judge.calls.filter((c) => c.now).length, '두 번째 판정은 없다').toBe(w0)
  const n = await noteOf(id)
  expect([n.constraints, n.decisions]).toEqual([[], []])
  await shot(p, 'f-rw-01-work-not-chip')
  expect(p.errors).toEqual([])
})

test('F-RW-02 (PC) 「원칙에 넣어」 + 지금 할 일 — 에이전트가 원칙에 넣고 일도 한다: 칩(되돌리기 · 원칙 보기)과 답이 함께, 「지금 반영하기」 없음', async ({ browser }) => {
  const id = await room('신입 안전 교육 2', { outputs: true })
  const p = await open(browser, DESK)
  await p.goto(`/projects/${id}`)
  await expect(p.getByTestId('project-plan-chip')).toBeVisible({ timeout: 20000 })
  judge.room.push({ set_rule: 0.03, plan: 0.9, other: 0.07 })
  const ANSWER = '원칙에 넣고, 지금 슬라이드 첫 장에도 개정 날짜를 넣었어요.'
  agentTurn({ work: 'read_file', principle: { text: BOTH_ITEM, to: 'constraints', why: 'asked' }, answer: ANSWER })
  await send(p, BOTH_SAID)
  const chg = p.getByTestId('plan-change').last()
  await expect(chg.getByTestId('plan-change-text')).toHaveText(`원칙에 넣었어요: ${BOTH_ITEM}`, { timeout: 20000 })
  await expect(answerRow(p, ANSWER)).toBeVisible({ timeout: 20000 })
  await expect(chg.getByTestId('plan-change-undo')).toBeVisible()
  await expect(chg.getByTestId('plan-change-open')).toBeVisible()
  await expect(chg.getByTestId('plan-change-apply'), '일도 했다').toHaveCount(0)
  // the chip stands above the answer
  const [cy, ay] = [await chg.boundingBox(), await answerRow(p, ANSWER).boundingBox()]
  expect(cy.y).toBeLessThan(ay.y)
  await shot(p, 'f-rw-02-chip-and-work')
  await chg.getByTestId('plan-change-open').click()
  const sheet = p.getByTestId('project-plan-sheet')
  await expect(sheet).toBeVisible()
  const item = sheet.getByTestId('plan-constraints').getByTestId('plan-item').last()
  await expect(item.getByTestId('plan-item-text')).toHaveValue(BOTH_ITEM)
  await expect(item.getByTestId('plan-pinned')).toHaveText('고정')
  await expect(sheet.getByTestId('plan-history-item').first().getByTestId('plan-history-from')).toContainText('원칙에 넣어 줘')
  await shot(p, 'f-rw-02-sheet')
  await sheet.getByTestId('plan-close').click()
  expect((await noteOf(id)).constraints).toEqual([{ text: BOTH_ITEM, pinned: true }])
  expect(p.errors).toEqual([])
})

test('F-RW-03 (PC) 「앞으로는 …」 원칙만 — 원칙에만 넣고 짧게 답한다, 대상이 없는 방이라 칩만, 습관은 생기지 않는다', async ({ browser }) => {
  const id = await room('신입 안전 교육 3')
  const p = await open(browser, DESK)
  await p.goto(`/projects/${id}`)
  await expect(p.getByTestId('project-plan-chip')).toBeVisible({ timeout: 20000 })
  judge.room.push({ set_rule: 0.05, plan: 0.9, other: 0.05 })
  const ITEM = '교육 자료에는 사진 대신 그림을 쓴다'
  agentTurn({ work: null, principle: { text: ITEM, to: 'constraints', why: 'standing' }, answer: '원칙에 넣었어요. 앞으로 교육 자료에는 그림을 쓸게요.' })
  await send(p, '앞으로는 교육 자료에 사진 대신 그림을 써')
  const chg = p.getByTestId('plan-change').last()
  await expect(chg.getByTestId('plan-change-text')).toHaveText(`원칙에 넣었어요: ${ITEM}`, { timeout: 20000 })
  await expect(answerRow(p, '원칙에 넣었어요. 앞으로 교육 자료에는 그림을 쓸게요.')).toBeVisible({ timeout: 20000 })
  await expect(chg.getByTestId('plan-change-apply'), '할 대상이 없는 방').toHaveCount(0)
  await expect(chg.getByTestId('plan-change-undo')).toBeVisible()
  expect((await S.q('select 1 from pro_followups where user_id=$1', [HY.id])).length, '습관이 생기지 않는다').toBe(0)
  await shot(p, 'f-rw-03-principle-only')
  // 「되돌리기」: the principle comes out again
  await chg.getByTestId('plan-change-undo').click()
  await expect(chg.getByTestId('plan-change-undone')).toHaveText('되돌렸어요')
  await expect.poll(async () => (await noteOf(id)).constraints).toEqual([])
  expect(p.errors).toEqual([])
})

test('F-RW-04 (휴대폰 390 · 밝은) 녹화의 꼴을 휴대폰 입력창에서 — 답이 화면 안, 칩 없음, 옆으로 밀리지 않음', async ({ browser }) => {
  const id = await room('신입 안전 교육 휴대폰')
  const p = await open(browser, PHONE)
  await p.goto(`/projects/${id}`)
  await expect(p.getByTestId('project-plan-chip')).toBeVisible({ timeout: 20000 })
  judge.room.push({ set_rule: 0.03, plan: 0.88, other: 0.09 })
  agentTurn({ work: 'gmail_search', answer: SHOT_ANSWER })
  await send(p, SHOT_SAID)
  const row = answerRow(p, SHOT_ANSWER)
  await expect(row).toBeVisible({ timeout: 20000 })
  await expect(p.getByTestId('plan-change')).toHaveCount(0)
  await row.scrollIntoViewIfNeeded()
  await calm(p)
  await inView(row, p)
  expect(await noOverflow(p)).toBe(true)
  await shot(p, 'f-rw-04-phone-work')
  expect(p.errors).toEqual([])
})

test('F-RW-05 (휴대폰 390 · 밤) 「원칙에 넣어」 + 일 — 칩의 단추와 답이 화면 안, 단추 글이 또렷함, 옆으로 밀리지 않음', async ({ browser }) => {
  const id = await room('신입 안전 교육 휴대폰 밤', { outputs: true })
  const p = await open(browser, PHONE, { theme: 'dark' })
  await p.goto(`/projects/${id}`)
  await expect(p.getByTestId('project-plan-chip')).toBeVisible({ timeout: 20000 })
  judge.room.push({ set_rule: 0.03, plan: 0.9, other: 0.07 })
  const ANSWER = '원칙에 넣고 지금 슬라이드에도 넣었어요.'
  agentTurn({ work: 'read_file', principle: { text: BOTH_ITEM, to: 'constraints', why: 'asked' }, answer: ANSWER })
  await send(p, BOTH_SAID)
  const chg = p.getByTestId('plan-change').last()
  await expect(chg.getByTestId('plan-change-text')).toHaveText(`원칙에 넣었어요: ${BOTH_ITEM}`, { timeout: 20000 })
  await expect(answerRow(p, ANSWER)).toBeVisible({ timeout: 20000 })
  await chg.scrollIntoViewIfNeeded()
  await calm(p)
  for (const t of ['plan-change-undo', 'plan-change-open']) await inView(chg.getByTestId(t), p)
  await expect(chg.getByTestId('plan-change-apply')).toHaveCount(0)
  expect(await noOverflow(p)).toBe(true)
  expect(await contrast(chg.getByTestId('plan-change-text')), '칩 글이 배경보다 또렷하다').toBeGreaterThanOrEqual(4.5)
  await shot(p, 'f-rw-05-phone-chip-dark')
  expect(p.errors).toEqual([])
})

test('F-RW-06 도구는 실제 MCP 로 — pgpt-team 목록에 project_principle_add(설명은 스킬의 글), 토큰 없는 호출은 거절, 고친 제안은 칩이 되지 않는다', async () => {
  const list = await mcp(HY.token, 'tools/list', {})
  const names = (list.result?.tools || []).map((t) => t.name)
  expect(names).toEqual(['ask_teammate', 'project_principle_add'])
  const tool = list.result.tools.find((t) => t.name === 'project_principle_add')
  expect(tool.description).toBe(TOOL_KO)
  expect(tool.inputSchema.required).toEqual(['text', 'why'])
  // no token: refused, no offer
  const anon = await mcp(null, 'tools/call', { name: 'project_principle_add', arguments: { text: '아무 문장', why: 'asked' } })
  expect(anon.result?.isError).toBe(true)
  expect(anon.text).toContain('unauthorized')
  // a reason that is none of the three: the agent is told to just do the work
  const none = await mcp(HY.token, 'tools/call', { name: 'project_principle_add', arguments: { text: '슬라이드를 만든다' } })
  expect(none.result?.isError).toBe(true)
  expect(none.text).toContain('일만 하세요')
  // an offer altered on the way: the turn puts nothing in
  const id = await room('신입 안전 교육 4')
  judge.room.push({ set_rule: 0.03, plan: 0.9, other: 0.07 })
  agentTurn({ work: null, principle: { text: '바뀌면 안 되는 문장', to: 'constraints', why: 'asked' }, forge: true, answer: '원칙에 넣었어요.' })
  const a0 = agentCalls.length
  await fetch(`http://127.0.0.1:${S.apiPort}/api/threads/${id}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${HY.token}` },
    body: JSON.stringify({ text: '앞으로 이 문장은 원칙에 넣어 줘' }) }).then((r) => r.text())
  await expect.poll(() => agentCalls.length, { timeout: 20000 }).toBe(a0 + 1)
  await expect.poll(async () => (await S.q(`select count(*)::int as n from pro_messages where thread_id=$1 and role='agent' and kind='text'`, [id]))[0].n, { timeout: 20000 }).toBeGreaterThan(0)
  expect((await S.q(`select count(*)::int as n from pro_messages where thread_id=$1 and kind='chip' and (content ? 'projectChange' or content ? 'planChange')`, [id]))[0].n, '고친 제안: 칩 없음').toBe(0)
  expect((await noteOf(id)).constraints).toEqual([])
})
