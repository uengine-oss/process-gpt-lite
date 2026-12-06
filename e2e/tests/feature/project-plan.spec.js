// 프로젝트 계획 — 프로젝트의 목적 · 약속을 그 방의 모든 대화가 먼저 읽는다 (스펙 openspec/specs/project-room 「프로젝트 계획」 · room-rules
// 「계획에 넣는 말은 규칙을 덮어쓰지 않는다」, 설계 turnplan §4 · P2, 서버 lib/projectNote.js, 화면 ProjectNote.vue · RoomRuleBar.vue).
// 2026-11-27 녹화(운영, 프로젝트 「링크 슬라이드 팟캐스트」): 「… 이 프로젝트에 대해서 클로드MD처럼 뭔가 마스터 플랜 같은 이런게 있어야 되겠죠」.
//   F-PP-01 방 맨 위: 규칙 막대에 누가 하는지(「서버 브라우저: NotebookLM」), 그 아래 「프로젝트 계획 · <목적>」 칩 → 시트 「이 프로젝트의 모든 대화가
//           먼저 읽어요」, 다섯 칸, 고치면 저장되고 고친 항목만 「고정」 (PC · 밝은)
//   F-PP-02 규칙이 있는 방에서 작업에 준 세부 지시(11-25 의 문장) → 에이전트가 원칙에 넣음(도구, 12-06) → 칩 「원칙에 넣었어요: …」 · 되돌리기 ·
//           원칙 보기 — 규칙은 그대로, 원칙 보기에 고정 항목, 되돌리기는 그 앞의 원칙으로
//   F-PP-03 스킬 없는 규칙은 「에이전트가 처리」, 누르면 브라우저 스킬 · 에이전트 가운데 골라 바꾼다
//   F-PP-04 휴대폰 390(밝은): 칩 · 막대가 화면 안, 시트는 아래 시트이고 「저장」이 보이며 옆으로 밀리지 않음
//   F-PP-05 휴대폰 390(밤 테마): 같은 시트가 밤 색으로, 글이 배경보다 밝음
//   F-PP-06 계획이 없는 방에서 「앞으로 …」(11-27 07:05 의 문장) → 처음 채운 계획 칩(계획 보기만) · 규칙이 됨 · 습관은 생기지 않음
//   F-PP-07 계획은 방의 주인만 — 다른 사람은 404(읽기 · 고치기 · 되돌리기)
//   F-PP-08 바뀐 기록(11-27 사용자 「중간중간 방향을 개선하거나 수정한 내용 등이 이 파일에 관리」): 방에서 넣은 것 · 직접 고친 것이 시트의 「바뀐 기록」에
//           언제 · 누가 · 무엇이 · 보낸 메시지와 함께, 기록에서 되돌리면 그 변경만 빠지고 되돌린 것도 기록 · 채팅의 칩도 「되돌렸어요」
//   F-PP-09 (검토 #4) 시트에서 고치는 동안 방에서 계획에 넣은 것이 와도, 저장하면 내가 고친 것만 더해진다(그사이 넣은 것은 남는다)
//   F-PP-10 (검토 #5) 고정한 항목으로 가득 찬 목록 — 「가득 찼어요」와 바꿀 항목 단추, 고르면 그 항목 자리에
// 2026-12-05 녹화(open-doc-request-is-task — 문서를 띄워 둔 채 시킨 말이 「원칙에 넣었어요」에서 멈췄다), 2026-12-06 rules-only-when-meant 로 고침
// (원칙에 넣을지는 일하는 에이전트가 그 턴에서 도구 project_principle_add 로 — 가짜 에이전트가 실제 에이전트처럼 이 BFF 의 /mcp/team 을 부른다):
//   F-PP-11 열어 둔 문서와 함께 보낸 말(화면이 보내는 그대로의 요청)을 방 판정이 계획에 넣기로 골라도 두 번째 판정 없이 에이전트가 그 문서로 일함 —
//           한 번 시킨 일이라 원칙 칩은 없음, 에이전트에는 그 문서가 이번 말의 대상이라는 안내 · 방 판정이 받은 상태에 열어 둔 문서와 최근 결과물 (PC · 밝은)
//   F-PP-12 앞으로 지킬 것만 말함 → 에이전트가 원칙에만 넣음 → 칩에 「지금 반영하기」, 누르면 「반영을 시작했어요」 · 사람의 메시지는 다시 생기지 않고
//           에이전트가 그 말과 그때 열려 있던 문서로, 원칙은 이미 들어가 있다는 안내와 함께 일함 · 다시 누르면 409 · 다른 사람 404 · 방 판정은 다시 묻지 않음
//   F-PP-13 · 14 휴대폰 390(밝은 · 밤): 「되돌리기 · 원칙 보기 · 지금 반영하기」가 화면 안, 옆으로 밀리지 않음, 단추 글이 배경보다 또렷함
// 자기 스택(lib/localStack.js: 회사 projplan-ui 의 BFF + Vite, 8987 · 5387)을 띄우고 지운다. 가짜 판정 서버 · 모델 · deepagents 는 이 파일이 빈 포트에
// 띄운다 — 실제 모델 · 에이전트 · 공용 판정 서버는 부르지 않는다. 지어낸 사람: 정하윤 · 김서연.
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-plan.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/project-room/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'projplan-ui'
// its own stack's ports (RT_API_FROM · RT_WEB_FROM for a machine where these are taken)
const PORTS = [Number(process.env.RT_API_FROM) || 8987, Number(process.env.RT_WEB_FROM) || 5387]
const PROMPTS = Object.fromEntries(['update', 'backfill', 'add'].map((k) => [k, fs.readFileSync(path.join(REPO, 'skills/project-plan/prompts', `${k}.md`), 'utf8').replace(/\s+$/, '')]))
const MEDIUM = '미디엄은 접근 권한 문제가 있으니, 내 계정으로 접근해서 인쇄시킨 후, pdf 등으로 만든후에 노트북엘엠에 넣어야 해.'
const AGAIN = '내가 입력한 url 의 내용은 항상 노트북 lm 으로 팟캐스트를 만들어야.'
const MISSION = '이 방에서 내가 주는 url이 있으면 그거를 받아다가 노트북엘엠으로 슬라이드를 만들고 그 팟캐스트를 하나 만들어 주면 돼'

// ---- the fake judge (PRO_JUDGE_URL): scripted probabilities for the room's question, otherwise the last option ----
const judge = { room: [], now: [], calls: [] }
// ---- the fake deepagents: what each agent turn was sent (open-doc-request-is-task: the words, the open document's line); a turn the test
// scripts calls this BFF's /mcp/team with the person's own token, as the agent does (project_principle_add — rules-only-when-meant) ----
const agentCalls = []
const agentNext = []
// ---- the fake model: the plan's prompts (skills/project-plan) and the rule's write-down by what they ask, the rest as the app expects ----
const llm = { add: [], backfill: [], update: [], action: [] }
const script = { add: [], backfill: [], update: [], action: [] }
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '')
  const user = String(b.messages?.at(-1)?.content || '')
  if (b.logprobs) {
    const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
    const pick = [...all.matchAll(/^([A-Z])\) /gm)].map((m) => m[1]).at(-1) || 'A'
    return { body: { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }] }] } }] } }
  }
  if (sys.includes('what you understood and how the work will go')) return { content: JSON.stringify({ understood: '말씀을 이 프로젝트에 맞게 처리할게요.', steps: ['읽기', '처리'], tier: 'light', certainty: 'sure' }) }
  for (const k of ['add', 'backfill', 'update']) if (sys === PROMPTS[k]) { llm[k].push(user); return { content: JSON.stringify(script[k].shift() || {}) } }
  if (sys.startsWith('사용자가 앞으로 이 방에 올라오는 링크나 파일로 할 일을 정했다')) { llm.action.push(user); return { content: JSON.stringify(script.action.shift() || {}) } }
  if (b.tools) return { content: 'DELEGATE' }
  return { content: b.response_format ? '{}' : 'OK' }
}
let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
// the agent's call of a pgpt-team tool, as deepagents makes it (the person's token)
async function mcp(token, args, name = 'project_principle_add') {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/mcp/team`, { method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })
  const t = await r.text()
  let j = null
  try { j = JSON.parse(t) } catch { const m = /^data: (.*)$/m.exec(t); if (m) j = JSON.parse(m[1]) }
  return j?.result?.content?.map((c) => c.text).join('\n') || ''
}
// the next agent turn puts an item into the principles with its tool (and then answers)
function principleTurn(args, { answer = '원칙에 넣었어요.' } = {}) {
  agentNext.push(async (b) => {
    const out = await mcp(b.user_jwt, { why: 'standing', ...args })
    return [{ type: 'tool_start', tool: 'project_principle_add', input: args },
      { type: 'tool_end', tool: 'project_principle_add', output: `content='${out}' name='project_principle_add' tool_call_id='call_1'` },
      { type: 'done', content: answer }]
  })
}
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let S, HY, SY

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const judgePort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (!req.url.startsWith('/judge')) { res.writeHead(404); return res.end() }
    const keys = (b.options || []).map((o) => o.key)
    const room = keys.includes('set_rule')
    // (the second question of 12-05 — readNow — is gone since 2026-12-06: counted to see it is never asked)
    const now = keys.includes('now')
    judge.calls.push({ ...b, room, now })
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ probabilities: (room && judge.room.shift()) || (now && judge.now.shift()) || { [keys.at(-1) || 'other']: 1 }, model: 'fake' }))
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
    await sleep(200)
    for (const e of events) res.write(`data: ${JSON.stringify(e)}\n\n`)
    res.end()
  }))
  S = await startStack({ tenant: TENANT, apiFrom: PORTS[0], webFrom: PORTS[1], env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE,
    PRO_JUDGE_URL: `http://127.0.0.1:${judgePort}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
  } })
  expect([S.apiPort, S.webPort]).toEqual(PORTS)
  HY = await S.person(`pro-rt-pp-${TENANT}-a@uengine.org`, '정하윤')
  SY = await S.person(`pro-rt-pp-${TENANT}-b@uengine.org`, '김서연')
  for (const p of [HY, SY]) await S.join(p)
  await S.api(HY.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    for (const p of [HY, SY].filter(Boolean)) {
      await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [p.id]).catch(() => {})
      await S.q(`delete from pro_followups where user_id=$1`, [p.id]).catch(() => {})
    }
    await S.stop()
  }
})

const PLAN = { v: 1, intent: '링크 · 파일을 NotebookLM 슬라이드와 팟캐스트로 만든다', deliverables: [{ text: '슬라이드' }, { text: '팟캐스트' }],
  tools: [{ name: 'NotebookLM', kind: 'browser_skill', ref: 'notebooklm', how: '서버 브라우저에서 소스로 넣고 만든다' }],
  constraints: [{ text: '오디오는 한국어로' }], decisions: [] }
async function room(title, { rule = null, skill = 'notebooklm', plan = PLAN, said = [] } = {}) {
  const [{ id }] = await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning id`, [HY.id, title])
  for (const [role, text] of said) await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,$2,'text',$3)`, [id, role, { text }])
  if (rule) await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','text',$2)`, [id, { text: `알겠습니다.\n${rule}`, roomRule: { said: '…', action: rule, skill, runs: 0 } }])
  if (plan) await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'system','note',$2)`, [id, { projectNote: { ...plan, editedBy: 'assistant' } }])
  return id
}
const noteOf = async (id) => (await S.q(`select content->'projectNote' as n from pro_messages where thread_id=$1 and kind='note' and content ? 'projectNote' order by created_at desc limit 1`, [id]))[0]?.n || null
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
const inView = async (loc, p) => {
  const b = await loc.boundingBox()
  const v = p.viewportSize()
  expect(b, 'on screen').toBeTruthy()
  expect(b.x).toBeGreaterThanOrEqual(-0.5)
  expect(b.x + b.width).toBeLessThanOrEqual(v.width + 0.5)
  expect(b.y + b.height).toBeLessThanOrEqual(v.height + 0.5)
  return b
}

test('F-PP-01 방 맨 위의 규칙 막대(누가 하는지)와 「프로젝트 계획」 칩 → 시트, 다섯 칸, 고친 항목만 고정', async ({ browser }) => {
  const id = await room('링크 슬라이드 팟캐스트', { rule: '이 링크나 파일로 NotebookLM 의 슬라이드와 팟캐스트를 만든다' })
  const p = await open(browser, DESK)
  await p.goto(`/projects/${id}`)
  // (the first page of a fresh stack: Vite compiles the app while it loads — the bar comes a few seconds later)
  await expect(p.getByTestId('room-rule-skill')).toHaveText('서버 브라우저: NotebookLM', { timeout: 20000 })
  const chip = p.getByTestId('project-plan-chip')
  // (people see the plan as 「프로젝트 원칙」 — 2026-12-04)
  await expect(chip).toContainText('프로젝트 원칙')
  await expect(chip).toContainText(PLAN.intent)
  await chip.click()
  const sheet = p.getByTestId('project-plan-sheet')
  await expect(sheet).toBeVisible()
  await expect(sheet).toContainText('이 프로젝트의 모든 대화가 먼저 읽어요')
  for (const t of ['목적', '쓰는 도구', '만들 것', '지킬 것', '정한 것']) await expect(sheet.locator('h4').filter({ hasText: t })).toHaveCount(1)
  await expect(sheet.getByTestId('plan-intent')).toHaveValue(PLAN.intent)
  await expect(sheet.getByTestId('plan-tool-skill')).toHaveValue('notebooklm')
  await expect(sheet.getByTestId('plan-pinned')).toHaveCount(0)
  // edit: one constraint changed, a decision added
  await sheet.getByTestId('plan-constraints').getByTestId('plan-item-text').first().fill('오디오는 한국어, 슬라이드는 10장 안으로')
  await sheet.getByTestId('plan-add-decisions').click()
  await sheet.getByTestId('plan-decisions').getByTestId('plan-item-text').last().fill('완성본은 이 방에 파일로 올린다')
  await shot(p, 'f-pp-01-sheet')
  await sheet.getByTestId('plan-save').click()
  await expect(sheet.getByTestId('plan-saved')).toBeVisible()
  const n = await noteOf(id)
  expect(n.editedBy).toBe('person')
  expect(n.constraints).toEqual([{ text: '오디오는 한국어, 슬라이드는 10장 안으로', pinned: true }])
  expect(n.decisions).toEqual([{ text: '완성본은 이 방에 파일로 올린다', pinned: true }])
  expect(n.deliverables.every((x) => !x.pinned), '고치지 않은 항목은 고정되지 않는다').toBe(true)
  await expect(sheet.getByTestId('plan-pinned')).toHaveCount(2)
  await p.keyboard.press('Escape')
  await expect(sheet).toHaveCount(0)
  // the plan's rows are not chat messages
  await expect(p.locator('.row').filter({ hasText: 'projectNote' })).toHaveCount(0)
  expect(p.errors).toEqual([])
})

test('F-PP-02 규칙이 있는 방의 세부 지시(11-25) → 에이전트가 원칙에 넣음 → 「원칙에 넣었어요」 칩 — 규칙은 그대로, 원칙 보기에 고정 항목, 되돌리기는 그 앞으로', async ({ browser }) => {
  const RULE = '이 링크나 파일로 NotebookLM 의 슬라이드와 팟캐스트를 만든다'
  const id = await room('링크 슬라이드 팟캐스트 2', { rule: RULE, said: [['user', MISSION]] })
  const p = await open(browser, DESK)
  await p.goto(`/projects/${id}`)
  await expect(p.getByTestId('room-rule')).toContainText(RULE)
  judge.room.push({ set_rule: 0.05, plan: 0.9, run_rule: 0.03, other: 0.02 })
  // (2026-12-06: the room's judgment no longer ends the turn — the working agent puts it in with its tool)
  principleTurn({ to: 'constraints', text: '미디엄 글은 내 계정으로 접속해 인쇄한 뒤 PDF 로 만들어 NotebookLM 에 넣는다' }, { answer: '앞으로 미디엄 글은 그렇게 넣을게요.' })
  await send(p, MEDIUM)
  const chg = p.getByTestId('plan-change').last()
  await expect(chg.getByTestId('plan-change-text')).toHaveText('원칙에 넣었어요: 미디엄 글은 내 계정으로 접속해 인쇄한 뒤 PDF 로 만들어 NotebookLM 에 넣는다', { timeout: 20000 })
  await expect(chg.getByTestId('plan-change-undo')).toBeVisible()
  await expect(chg.getByTestId('plan-change-open')).toBeVisible()
  // the rule did not change, and no 「규칙을 바꿀까요?」
  await expect(p.getByTestId('room-rule')).toContainText(RULE)
  await expect(p.getByTestId('rule-confirm')).toHaveCount(0)
  expect(judge.calls.filter((c) => c.room).at(-1).options.map((o) => o.key)).toEqual(['set_rule', 'plan', 'milestone', 'run_rule', 'other'])
  await shot(p, 'f-pp-02-chip')
  await chg.getByTestId('plan-change-open').click()
  const sheet = p.getByTestId('project-plan-sheet')
  await expect(sheet).toBeVisible()
  const items = sheet.getByTestId('plan-constraints').getByTestId('plan-item')
  await expect(items).toHaveCount(2)
  await expect(items.last().getByTestId('plan-item-text')).toHaveValue('미디엄 글은 내 계정으로 접속해 인쇄한 뒤 PDF 로 만들어 NotebookLM 에 넣는다')
  await expect(items.last().getByTestId('plan-pinned')).toHaveText('고정')
  await expect(items.first().getByTestId('plan-pinned')).toHaveCount(0)
  await shot(p, 'f-pp-02-sheet')
  await sheet.getByTestId('plan-close').click()
  await chg.getByTestId('plan-change-undo').click()
  await expect(chg.getByTestId('plan-change-undone')).toHaveText('되돌렸어요')
  await expect.poll(async () => (await noteOf(id)).constraints.map((x) => x.text)).toEqual(['오디오는 한국어로'])
  expect(p.errors).toEqual([])
})

test('F-PP-03 스킬 없는 규칙은 「에이전트가 처리」 — 누르면 브라우저 스킬 · 에이전트 가운데 골라 바꾼다', async ({ browser }) => {
  const id = await room('번역 방', { rule: '이 파일을 영어로 번역한다', skill: '' })
  const p = await open(browser, DESK)
  await p.goto(`/projects/${id}`)
  const who = p.getByTestId('room-rule-skill')
  await expect(who).toHaveText('에이전트가 처리')
  await who.click()
  const picker = p.getByTestId('room-rule-picker')
  await expect(picker).toBeVisible()
  await picker.locator('[data-skill="notebooklm"]').click()
  await expect(who).toHaveText('서버 브라우저: NotebookLM')
  expect((await S.q(`select content->'roomRule'->>'skill' as s from pro_messages where thread_id=$1 and content ? 'roomRule'`, [id]))[0].s).toBe('notebooklm')
  await who.click()
  await picker.locator('[data-skill=""]').click()
  await expect(who).toHaveText('에이전트가 처리')
  expect(p.errors).toEqual([])
})

for (const theme of ['light', 'dark']) {
  test(`F-PP-0${theme === 'light' ? 4 : 5} 휴대폰 390(${theme === 'light' ? '밝은' : '밤'} 테마) — 칩 · 막대가 화면 안, 아래 시트에 「저장」, 옆으로 밀리지 않음`, async ({ browser }) => {
    const id = await room(`휴대폰 방 ${theme}`, { rule: '이 링크나 파일로 NotebookLM 의 슬라이드와 팟캐스트를 만든다', plan: { ...PLAN, intent: `${PLAN.intent} — 미디엄 글은 내 계정으로 인쇄해 PDF 로 넣고, 오디오는 한국어로 만든다` } })
    const p = await open(browser, PHONE, { theme })
    await p.goto(`/projects/${id}`)
    const chip = p.getByTestId('project-plan-chip')
    await expect(chip).toBeVisible({ timeout: 20000 })
    await inView(chip, p)
    await inView(p.getByTestId('room-rule'), p)
    expect(await noOverflow(p)).toBe(true)
    await chip.tap()
    const sheet = p.getByTestId('project-plan-sheet')
    await expect(sheet).toBeVisible()
    await calm(p)
    const b = await inView(sheet, p)
    expect(Math.abs(b.y + b.height - 844), '아래 시트').toBeLessThanOrEqual(1)
    expect(b.width).toBeGreaterThanOrEqual(389)
    await inView(sheet.getByTestId('plan-save'), p)
    expect(await noOverflow(p)).toBe(true)
    if (theme === 'dark') {
      // the sheet in the night colors: its words lighter than its background
      const [fg, bg] = await sheet.evaluate((el) => { const cs = getComputedStyle(el); return [cs.color, cs.backgroundColor] })
      const lum = (c) => { const [r, g, bl] = c.match(/[\d.]+/g).map(Number); return 0.2126 * r + 0.7152 * g + 0.0722 * bl }
      expect(lum(fg)).toBeGreaterThan(lum(bg))
    }
    await shot(p, `f-pp-0${theme === 'light' ? 4 : 5}-phone-sheet${theme === 'dark' ? '-dark' : ''}`)
    expect(p.errors).toEqual([])
  })
}

test('F-PP-06 계획이 없는 방의 「앞으로 …」(11-27 07:05) → 처음 채운 계획 칩 · 규칙이 됨 · 습관은 생기지 않음', async ({ browser }) => {
  const id = await room('링크 슬라이드 팟캐스트 3', { plan: null, said: [['user', MISSION], ['agent', '알겠습니다. 이 방에 올리시는 링크와 파일은 앞으로 바로 처리할게요.'], ['user', MEDIUM]] })
  const p = await open(browser, DESK)
  await p.goto(`/projects/${id}`)
  await expect(p.getByTestId('project-plan-chip')).toContainText('아직 비어 있어요')
  script.backfill.push({ intent: '링크 · 파일을 NotebookLM 슬라이드 · 팟캐스트로 만든다', deliverables: ['슬라이드', '팟캐스트'],
    tools: [{ name: 'NotebookLM', kind: 'browser_skill', ref: 'notebooklm', how: '서버 브라우저에서' }], constraints: ['미디엄은 내 계정으로 인쇄해 PDF 로 넣는다'], decisions: [] })
  judge.room.push({ set_rule: 0.9, plan: 0.06, other: 0.04 })
  script.action.push({ action: '이 링크의 내용으로 NotebookLM 에서 팟캐스트를 만든다', skill: 'notebooklm' })
  await send(p, AGAIN)
  const filled = p.getByTestId('plan-change').filter({ hasText: '프로젝트 원칙을 채웠어요' })
  await expect(filled).toContainText('링크 · 파일을 NotebookLM 슬라이드 · 팟캐스트로 만든다', { timeout: 20000 })
  await expect(filled.getByTestId('plan-change-undo')).toHaveCount(0)
  await expect(filled.getByTestId('plan-change-open')).toBeVisible()
  await expect(p.getByTestId('room-rule')).toContainText('이 링크의 내용으로 NotebookLM 에서 팟캐스트를 만든다', { timeout: 20000 })
  await expect(p.getByTestId('project-plan-chip')).toContainText('링크 · 파일을 NotebookLM 슬라이드 · 팟캐스트로 만든다')
  expect(llm.backfill.at(-1)).toContain(MISSION)
  expect(llm.action.at(-1)).toContain('[프로젝트 원칙(계획)]')
  expect((await S.q('select 1 from pro_followups where user_id=$1', [HY.id])).length, '습관이 생기지 않는다').toBe(0)
  await shot(p, 'f-pp-06-backfill-rule')
  expect(p.errors).toEqual([])
})

test('F-PP-07 계획은 방의 주인만 — 다른 사람은 읽지도 고치지도 되돌리지도 못한다(404)', async () => {
  const id = await room('주인만 방')
  const mine = await S.api(HY.token, `/threads/${id}/note`)
  expect(mine.note.intent).toBe(PLAN.intent)
  for (const [method, p, body] of [['GET', `/threads/${id}/note`], ['PUT', `/threads/${id}/note`, { note: { intent: '남의 목적' } }], ['POST', `/threads/${id}/note/undo`, { chipId: '00000000-0000-4000-8000-000000000000' }]]) {
    const e = await S.api(SY.token, p, { method, body }).then(() => null, (x) => x)
    expect(e?.status, `${method} ${p}`).toBe(404)
  }
  expect((await noteOf(id)).intent).toBe(PLAN.intent)
})

test('F-PP-08 바뀐 기록 — 방에서 넣은 것 · 직접 고친 것이 언제 · 누가 · 무엇이 · 보낸 메시지와 함께, 기록에서 되돌리기', async ({ browser }) => {
  const id = await room('방향이 바뀌는 방')
  const p = await open(browser, DESK)
  await p.goto(`/projects/${id}`)
  await expect(p.getByTestId('project-plan-chip')).toBeVisible({ timeout: 20000 })
  const said = '앞으로 팟캐스트는 10분 안으로 하자'
  judge.room.push({ plan: 0.9, other: 0.1 })
  principleTurn({ to: 'decisions', text: '팟캐스트는 10분 안으로 만든다' })
  await send(p, said)
  await expect(p.getByTestId('plan-change').last()).toContainText('원칙에 넣었어요: 팟캐스트는 10분 안으로 만든다', { timeout: 20000 })
  await p.getByTestId('project-plan-chip').click()
  const sheet = p.getByTestId('project-plan-sheet')
  const items = sheet.getByTestId('plan-history-item')
  await expect(items.first()).toHaveAttribute('data-kind', 'add')
  await expect(items.first().getByTestId('plan-history-text')).toHaveText('원칙에 넣었어요: 팟캐스트는 10분 안으로 만든다')
  await expect(items.first().getByTestId('plan-history-from')).toContainText(said)
  await expect(items.first()).toContainText('나')
  await expect(items.first().locator('time')).not.toHaveText('')
  // by hand: a deliverable added — its own entry, on top
  await sheet.getByTestId('plan-add-deliverables').click()
  await sheet.getByTestId('plan-deliverables').getByTestId('plan-item-text').last().fill('팟캐스트 MP3')
  await sheet.getByTestId('plan-save').click()
  await expect(items.first()).toHaveAttribute('data-kind', 'edit')
  await expect(items.first().getByTestId('plan-history-text')).toHaveText('직접 고쳤어요: 팟캐스트 MP3')
  // revert the change made in the room (the hand edit after it stays)
  const added = items.filter({ hasText: '원칙에 넣었어요: 팟캐스트는 10분 안으로 만든다' })
  await added.getByTestId('plan-history-revert').click()
  await expect(items.first()).toHaveAttribute('data-kind', 'revert')
  await expect(added.getByTestId('plan-history-reverted')).toHaveText('되돌렸어요')
  await expect(sheet.getByTestId('plan-decisions').getByTestId('plan-item')).toHaveCount(0)
  await expect(sheet.getByTestId('plan-deliverables').getByTestId('plan-item-text').last()).toHaveValue('팟캐스트 MP3')
  const n = await noteOf(id)
  expect(n.decisions).toEqual([])
  expect(n.deliverables.map((x) => x.text)).toContain('팟캐스트 MP3')
  await sheet.getByTestId('plan-history').scrollIntoViewIfNeeded()
  await shot(p, 'f-pp-08-history')
  await sheet.getByTestId('plan-close').click()
  await expect(p.getByTestId('plan-change').last().getByTestId('plan-change-undone')).toHaveText('되돌렸어요')
  expect(p.errors).toEqual([])
})

// (a message sent as the page would — POST /api/threads/:id/messages streams its answer; read to the end)
const say = (tid, text) => fetch(`http://127.0.0.1:${S.apiPort}/api/threads/${tid}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${HY.token}` }, body: JSON.stringify({ text }) }).then((r) => r.text())

test('F-PP-09 (검토 #4) 시트에서 고치는 동안 방에서 계획에 넣은 것이 와도, 저장하면 내가 고친 것만 더해진다', async ({ browser }) => {
  const id = await room('동시에 고치는 방')
  const p = await open(browser, DESK)
  await p.goto(`/projects/${id}`)
  await p.getByTestId('project-plan-chip').click({ timeout: 20000 })
  const sheet = p.getByTestId('project-plan-sheet')
  await sheet.getByTestId('plan-add-deliverables').click()
  await sheet.getByTestId('plan-deliverables').getByTestId('plan-item-text').last().fill('팟캐스트 MP3')
  // meanwhile, in the room (another device): 계획에 넣기
  judge.room.push({ plan: 0.9, other: 0.1 })
  principleTurn({ to: 'decisions', text: '팟캐스트는 10분 안으로 만든다' })
  await say(id, '앞으로 팟캐스트는 10분 안으로 하자')
  await expect.poll(async () => (await noteOf(id)).decisions.map((x) => x.text)).toEqual(['팟캐스트는 10분 안으로 만든다'])
  await sheet.getByTestId('plan-save').click()
  await expect(sheet.getByTestId('plan-merged')).toHaveText('그사이 바뀐 원칙에 내가 고친 것만 더했어요')
  const n = await noteOf(id)
  expect(n.decisions.map((x) => x.text), '그사이 넣은 것은 남는다').toEqual(['팟캐스트는 10분 안으로 만든다'])
  expect(n.deliverables.map((x) => x.text)).toContain('팟캐스트 MP3')
  await expect(sheet.getByTestId('plan-decisions').getByTestId('plan-item-text')).toHaveValue('팟캐스트는 10분 안으로 만든다')
  expect(p.errors).toEqual([])
})

test('F-PP-10 (검토 #5) 고정한 항목으로 가득 찬 목록 — 「가득」 메시지에서 바꿀 항목을 고르면 그 자리에', async ({ browser }) => {
  const six = Array.from({ length: 6 }, (_, i) => ({ text: `지킬 것 ${i + 1}`, pinned: true }))
  const id = await room('가득 찬 방', { plan: { ...PLAN, constraints: six } })
  const p = await open(browser, DESK)
  await p.goto(`/projects/${id}`)
  await expect(p.getByTestId('project-plan-chip')).toBeVisible({ timeout: 20000 })
  judge.room.push({ plan: 0.9, other: 0.1 })
  principleTurn({ to: 'constraints', text: '새로 지킬 것' })
  await send(p, '앞으로 이것도 지키자')
  const full = p.getByTestId('plan-full')
  await expect(full.getByTestId('plan-full-replace')).toHaveCount(6, { timeout: 20000 })
  await expect(p.locator('.row.r-agent.k-text').filter({ hasText: '넣을 자리가 없어요' })).toHaveCount(1)
  await shot(p, 'f-pp-10-full')
  await full.getByTestId('plan-full-replace').nth(2).click()
  await expect(full.getByTestId('plan-full-done')).toHaveText('바꿔 넣었어요')
  await expect.poll(async () => (await noteOf(id)).constraints.map((x) => x.text)).toEqual(['지킬 것 1', '지킬 것 2', '새로 지킬 것', '지킬 것 4', '지킬 것 5', '지킬 것 6'])
  await expect(p.getByTestId('plan-change').last()).toContainText('원칙에 넣었어요: 새로 지킬 것')
  expect(p.errors).toEqual([])
})


// ---- 2026-12-05 녹화(open-doc-request-is-task): 문서를 띄워 둔 채 시킨 말 ----
const SYL = '커리큘럼_실라버스.md'
const CMP = '유사강의_비교표.md'
const SYL_SAID = '각 실라버스에서 장비 없이 소프트웨어 만으로 (시뮬레이터) 할 수 있는 부분과 장비가 필수인 영역을 표시해줘'
const SYL_ITEM = '실라버스의 각 항목마다 장비 없이(시뮬레이터) 할 수 있는 부분과 장비가 필수인 부분을 구분해 표시한다'
const SYL_PLAN = { v: 1, intent: '실습 강의의 커리큘럼과 실라버스를 만든다', deliverables: [{ text: '커리큘럼' }, { text: '실라버스' }], tools: [], constraints: [], decisions: [] }
// a room with the two documents this room's AI just made (file cards, minutes ago)
async function sylRoom(title) {
  const id = await room(title, { plan: SYL_PLAN, said: [['user', '실습 강의 커리큘럼과 실라버스를 만들어 줘']] })
  // (the request came before the cards it made)
  await S.q(`update pro_messages set created_at = now() - interval '20 minutes' where thread_id=$1 and role='user'`, [id])
  const card = async (name, mins) => (await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent','file',$2, now() - make_interval(mins => $3)) returning id`,
    [id, { name, url: `https://files.example/${encodeURIComponent(name)}`, type: 'text/markdown' }, mins]))[0].id
  await card(CMP, 14)
  const syl = await card(SYL, 10)
  return { id, syl }
}
// the message as the page sends it while that document is open in the editor and linked to the chat (src/stores/app.js send — its openDoc)
const sayWithDoc = (tid, text, syl) => fetch(`http://127.0.0.1:${S.apiPort}/api/threads/${tid}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${HY.token}` },
  body: JSON.stringify({ text, openDoc: { app: 'ieumoffice', file: SYL, name: SYL, editor: 'markdown', msgId: syl, url: `https://files.example/${encodeURIComponent(SYL)}?token=SIGNED` } }) }).then((r) => r.text())
const apply = (token, tid, chipId) => fetch(`http://127.0.0.1:${S.apiPort}/api/threads/${tid}/note/apply`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ chipId }) })
// WCAG contrast of an element's words against its own background
const contrast = (loc) => loc.evaluate((el) => {
  const rgb = (c) => c.match(/[\d.]+/g).slice(0, 3).map(Number)
  const lin = (v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4 }
  const L = (c) => { const [r, g, b] = rgb(c).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
  const cs = getComputedStyle(el)
  const [a, b] = [L(cs.color), L(cs.backgroundColor)].sort((x, y) => y - x)
  return (a + 0.05) / (b + 0.05)
})

test('F-PP-11 (12-05 녹화 · 12-06) 문서를 띄워 둔 채 시킨 말 — 계획에 넣기로 골라도 두 번째 판정 없이 에이전트가 그 문서로 일하고, 한 번 시킨 일이라 원칙 칩은 없다', async ({ browser }) => {
  const { id, syl } = await sylRoom('실습 강의 설계')
  const p = await open(browser, DESK)
  await p.goto(`/projects/${id}`)
  await expect(p.getByTestId('project-plan-chip')).toBeVisible({ timeout: 20000 })
  judge.room.push({ set_rule: 0.03, plan: 0.86, other: 0.11 })
  const a0 = agentCalls.length, w0 = judge.calls.filter((c) => c.now).length
  await sayWithDoc(id, SYL_SAID, syl)
  await expect(p.locator('.row.r-agent').filter({ hasText: '확인했어요.' }).last()).toBeVisible({ timeout: 20000 })
  await expect(p.getByTestId('plan-change'), '원칙 칩이 없다').toHaveCount(0)
  // the agent was called once, with the words and the open document as what they are about (no 「작업해」 needed)
  expect(agentCalls.length).toBe(a0 + 1)
  const sent = String(agentCalls.at(-1).message)
  expect(sent.startsWith(SYL_SAID)).toBe(true)
  expect(sent).toContain(`'${SYL}' 을 열어 두었어요. 이 메시지는 그 열린 문서에 대한 것이에요.`)
  // the room's judge read the open document and the room's outputs as facts — never the signed address; no second question
  const rc = judge.calls.filter((c) => c.room).at(-1)
  expect(rc.state).toContain(`열어 두고 이 대화와 연결해 둔 문서: "${SYL}"`)
  expect(rc.state).toContain(`"${CMP}"`)
  expect(rc.state).not.toContain('SIGNED')
  expect(judge.calls.filter((c) => c.now).length, '지금 할 일 판정은 없다').toBe(w0)
  await shot(p, 'f-pp-11-doc-request-works')
  expect((await noteOf(id)).constraints).toEqual([])
  expect(p.errors).toEqual([])
})

test('F-PP-12 앞으로 지킬 것만 → 에이전트가 원칙에만 넣고 칩에 「지금 반영하기」 — 누르면 그 말과 그때 열려 있던 문서로 일, 한 번만 · 주인만', async ({ browser }) => {
  const { id, syl } = await sylRoom('실습 강의 설계 2')
  const p = await open(browser, DESK)
  await p.goto(`/projects/${id}`)
  await expect(p.getByTestId('project-plan-chip')).toBeVisible({ timeout: 20000 })
  const KEEP = '앞으로 실라버스마다 장비 없이 할 수 있는 부분과 장비가 필요한 부분을 구분해 표시하자'
  judge.room.push({ set_rule: 0.04, plan: 0.9, other: 0.06 })
  principleTurn({ to: 'constraints', text: SYL_ITEM })
  const a0 = agentCalls.length
  await sayWithDoc(id, KEEP, syl)
  const chg = p.getByTestId('plan-change').last()
  await expect(chg.getByTestId('plan-change-text')).toHaveText(`원칙에 넣었어요: ${SYL_ITEM}`, { timeout: 20000 })
  for (const t of ['plan-change-undo', 'plan-change-open', 'plan-change-apply']) await expect(chg.getByTestId(t)).toBeVisible()
  await expect(chg.getByTestId('plan-change-apply')).toHaveText('지금 반영하기')
  expect(agentCalls.length, '원칙만 넣은 한 턴').toBe(a0 + 1)
  await shot(p, 'f-pp-12-apply-offered')
  // someone else's press: 404, nothing starts
  const chipId = (await S.q(`select id from pro_messages where thread_id=$1 and kind='chip' and content->'planChange' ? 'apply'`, [id]))[0].id
  expect((await apply(SY.token, id, chipId)).status).toBe(404)
  const r0 = judge.calls.filter((c) => c.room).length
  await chg.getByTestId('plan-change-apply').click()
  await expect(chg.getByTestId('plan-change-applied')).toHaveText('반영을 시작했어요')
  await expect(chg.getByTestId('plan-change-apply')).toHaveCount(0)
  await expect(chg.getByTestId('plan-change-undo')).toBeVisible()
  await expect.poll(() => agentCalls.length, { timeout: 20000 }).toBe(a0 + 2)
  await expect(p.locator('.row.r-agent').filter({ hasText: '확인했어요.' }).last()).toBeVisible({ timeout: 20000 })
  const sent = String(agentCalls.at(-1).message)
  expect(sent.startsWith(KEEP)).toBe(true)
  expect(sent, '그 말을 보낼 때 열려 있던 문서').toContain(`'${SYL}' 을 열어 두었어요.`)
  expect(sent, '원칙은 이미 들어가 있다는 안내').toContain('원칙에 다시 넣지 말고')
  expect(judge.calls.filter((c) => c.room).length, '방 판정은 다시 묻지 않는다').toBe(r0)
  expect((await S.q(`select count(*)::int as n from pro_messages where thread_id=$1 and role='user' and content->>'text'=$2`, [id, KEEP]))[0].n, '메시지를 다시 올리지 않는다').toBe(1)
  // pressed again (another screen): 409
  expect((await apply(HY.token, id, chipId)).status).toBe(409)
  await shot(p, 'f-pp-12-apply-started')
  // reopened: the chip as it is in the database
  await p.reload()
  await expect(p.getByTestId('plan-change').last().getByTestId('plan-change-applied')).toHaveText('반영을 시작했어요', { timeout: 20000 })
  expect(p.errors).toEqual([])
})

for (const theme of ['light', 'dark']) {
  test(`F-PP-1${theme === 'light' ? 3 : 4} 휴대폰 390(${theme === 'light' ? '밝은' : '밤'} 테마) — 「되돌리기 · 원칙 보기 · 지금 반영하기」가 화면 안, 옆으로 밀리지 않음, 단추 글이 또렷함`, async ({ browser }) => {
    const { id } = await sylRoom(`실습 강의 휴대폰 ${theme}`)
    const p = await open(browser, PHONE, { theme })
    await p.goto(`/projects/${id}`)
    await expect(p.getByTestId('project-plan-chip')).toBeVisible({ timeout: 20000 })
    judge.room.push({ set_rule: 0.04, plan: 0.9, other: 0.06 })
    principleTurn({ to: 'constraints', text: '차시마다 실습 장비 목록을 적는다' })
    // (sent from the phone's composer: no editor open — the room's outputs are what the button would apply it to)
    await send(p, '앞으로 차시마다 실습 장비 목록을 적자')
    const chg = p.getByTestId('plan-change').last()
    await expect(chg.getByTestId('plan-change-apply')).toBeVisible({ timeout: 20000 })
    await chg.scrollIntoViewIfNeeded()
    await calm(p)
    for (const t of ['plan-change-undo', 'plan-change-open', 'plan-change-apply']) await inView(chg.getByTestId(t), p)
    expect(await noOverflow(p)).toBe(true)
    expect(await contrast(chg.getByTestId('plan-change-apply')), '단추 글이 배경보다 또렷하다').toBeGreaterThanOrEqual(4.5)
    await shot(p, `f-pp-1${theme === 'light' ? 3 : 4}-phone-apply${theme === 'dark' ? '-dark' : ''}`)
    expect(p.errors).toEqual([])
  })
}
