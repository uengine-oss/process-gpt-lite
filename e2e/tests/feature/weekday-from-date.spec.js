// 요일은 날짜로 계산 — change weekday-from-date(스펙 openspec/changes/weekday-from-date/specs/date-weekday · project-room, 서버 lib/dayCalendar.js ·
// lib/projectMilestones.js, 화면 ProjectMilestones.vue). 2026-12-11 요청: 「요일이 질못됨. 입력단계에서 잘못 입력되었더라도 날짜기준으로 정확한 요일계산필요」.
//   F-WD-01 PC 1280: 방에서 틀린 요일로 「… 마일스톤에 넣어 줘」 → 칩 끝 「· 글에는 (화)로 적혀 있었지만 … (월)이에요」, 패널은 날짜의 요일, 줄을 열면
//           「글에는 (화)로 적혀 있었어요 — …」 (WD-E-01)
//   F-WD-02 휴대폰 390(밤): 산출물 상자 안의 같은 줄 · 알림, 옆으로 밀리지 않음
//   F-WD-03 PC 1280: 에이전트로 가는 턴의 메시지에 서버 달력(오늘 · 날짜별 요일 · 「날짜를 따른다」) — 답은 녹음한 응답(가짜 에이전트)
// 자기 스택(lib/localStack.js: 회사 weekday-ui 의 BFF + Vite, 8810 · 5210 부터 빈 포트)을 띄우고 지운다. 가짜 판정 서버 · 모델 · deepagents 는 이 파일이
// 빈 포트에 띄운다 — 실제 모델 · 에이전트 · 공용 판정 서버는 부르지 않는다. 지어낸 사람: 정하윤.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run weekday -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/weekday-from-date.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { dayLabel, weekday } from '../../../src/milestones.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/changes/weekday-from-date/e2e')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'weekday-ui'
const PORTS = [Number(process.env.RT_API_FROM) || 8810, Number(process.env.RT_WEB_FROM) || 5210]
const PROMPTS = Object.fromEntries(['fill', 'update', 'say'].map((k) => [k, fs.readFileSync(path.join(REPO, 'skills/project-milestones/prompts', `${k}.md`), 'utf8').trim()]))
const TURN = fs.readFileSync(path.join(REPO, 'skills/weekday-calendar/prompts/turn.md'), 'utf8').trim()

// ---- days as the company counts them (Asia/Seoul) ----
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const D = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
const ko = (day) => { const [, m, d] = day.split('-').map(Number); return `${m}월 ${d}일` }
const lab = (day) => dayLabel(day, { today: TODAY })
const KO = ['일', '월', '화', '수', '목', '금', '토']
const idx = (day) => new Date(`${day}T00:00:00Z`).getUTCDay()
const wrong = (day) => (idx(day) + 1) % 7 // the next day's weekday — what a person who miscounted wrote
const ro = (w) => ('목금'.includes(w) ? '으로' : '로')
const bare = (day) => { const [, m, d] = day.split('-').map(Number); return `${m}. ${d}.` }

// ---- the fake judge, model and deepagents ----
const judge = { room: [], calls: [] }
const llm = { fill: [], update: [], say: [] }
const script = { fill: [], update: [], say: [] }
const agentCalls = []
let agentAnswer = '확인했어요.'
async function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '').trim()
  const user = String(b.messages?.at(-1)?.content || '')
  if (b.logprobs) {
    const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
    const pick = [...all.matchAll(/^([A-Z])\) /gm)].map((m) => m[1]).at(-1) || 'A'
    return { body: { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }] }] } }] } }
  }
  for (const k of ['fill', 'update', 'say']) {
    if (sys === PROMPTS[k]) {
      llm[k].push(user)
      return { content: JSON.stringify(script[k].shift() || (k === 'fill' ? { milestones: [] } : { add: [], change: [], remove: [], work: false, none: true })) }
    }
  }
  if (sys.includes('what you understood and how the work will go')) return { content: JSON.stringify({ understood: '말씀을 이 프로젝트에 맞게 처리할게요.', steps: ['읽기', '처리'], tier: 'light', certainty: 'sure', memory: false, dates: false }) }
  if (b.tools) return { content: 'DELEGATE' }
  return { content: b.response_format ? '{}' : 'OK' }
}
let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
let S, HY

test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const judgePort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    const keys = (b.options || []).map((o) => o.key)
    const room = keys.includes('set_rule')
    judge.calls.push({ ...b, room })
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ probabilities: (room && judge.room.shift()) || { [keys.at(-1) || 'other']: 1 }, model: 'fake' }))
  }))
  const llmPort = await listen(http.createServer(async (req, res) => {
    const r = await answerLlm(await bodyOf(req))
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(r.body || { choices: [{ message: { role: 'assistant', content: r.content }, finish_reason: 'stop' }] }))
  }))
  const agentPort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    agentCalls.push(b)
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    if (b.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: b.conversation_id })}\n\n`)
    await sleep(300)
    res.write(`data: ${JSON.stringify({ type: 'done', content: agentAnswer })}\n\n`)
    res.end()
  }))
  S = await startStack({ tenant: TENANT, apiFrom: PORTS[0], webFrom: PORTS[1], env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE,
    PRO_JUDGE_URL: `http://127.0.0.1:${judgePort}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_TZ: 'Asia/Seoul',
  } })
  HY = await S.person(`pro-rt-wd-${TENANT}-a@uengine.org`, '정하윤')
  await S.join(HY)
  await S.api(HY.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  const w = await open(browser, DESK)
  await w.goto('/chat', { timeout: 300_000 })
  await w.locator('[data-test="chat-composer"]').first().waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    if (HY) {
      await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [HY.id]).catch(() => {})
      for (const t of ['pro_threads', 'pro_actions', 'pro_followups']) await S.q(`delete from ${t} where user_id=$1`, [HY.id]).catch(() => {})
    }
    await S.stop()
  }
})

async function room(title, said = []) {
  const [{ id }] = await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning id`, [HY.id, title])
  for (const [role, text] of said) await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,$2,'text',$3)`, [id, role, { text }])
  // (an empty list: the room is not filled on open — the change under test is the words below)
  await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'system','note',$2)`, [id, { projectMilestones: { v: 1, items: [], editedBy: 'assistant', updatedAt: new Date().toISOString() } }])
  return id
}
async function open(browser, opts, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(HY.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
const composer = (p) => p.locator('[data-test="chat-composer"] textarea').last()
async function send(p, text) { await composer(p).fill(text); await composer(p).press('Enter') }
async function milestones(p) {
  await p.locator('[data-test="pile"], [data-testid="artifact-list"]').first().waitFor({ timeout: 90000 })
  if (await p.locator('[data-testid="artifact-list"]').count()) {
    const g = p.locator('[data-testid="artifact-list"] [data-test="project-milestones"]')
    await g.waitFor({ timeout: 20000 })
    return g
  }
  const pile = p.locator('[data-test="pile"]')
  if ((await pile.getAttribute('aria-expanded')) !== 'true') await pile.click({ force: true })
  const g = p.locator('[data-test="pile-box"] [data-test="project-milestones"]')
  await g.waitFor({ timeout: 20000 })
  return g
}
const rows = (g) => g.locator('[data-test="milestone-row"]')
const row = (g, title) => rows(g).filter({ has: g.page().locator('[data-test="milestone-title"]', { hasText: title }) })

// ---------- F-WD-01 · 02: the milestone said with a wrong weekday ----------
let PRJ = null
const A = D(10), B = D(12)
test('F-WD-01 틀린 요일로 말한 마일스톤: 칩 끝 알림 · 패널은 날짜의 요일 · 열린 줄의 「글에는 …」 (PC 1280)', async ({ browser }) => {
  PRJ = await room('사내 교육 준비', [['user', '사내 교육 2차 일정을 정리하고 있어요.'], ['agent', '네, 일정이 정해지면 알려 주세요.']])
  const p = await open(browser, DESK)
  await p.goto(`/projects/${PRJ}`)
  const g = await milestones(p)
  const SAID = `2차 교육은 ${ko(A)}(${KO[wrong(A)]})부터 ${ko(B)}(${KO[wrong(B)]})까지예요. 마일스톤에 넣어 줘`
  judge.room.push({ set_rule: 0.02, plan: 0.03, milestone: 0.92, other: 0.03 })
  script.say.push({ add: [{ title: '2차 교육', date: A, end: B, kind: 'event', saidWeekday: wrong(A), saidEndWeekday: wrong(B) }], change: [], remove: [], work: false, none: false })
  await send(p, SAID)
  const chip = p.getByTestId('milestone-change').last()
  const note = ` · 글에는 (${KO[wrong(A)]})${ro(KO[wrong(A)])} 적혀 있었지만 ${bare(A)}은 (${weekday(A)})이에요`
  await expect(chip.getByTestId('milestone-change-text')).toHaveText(`마일스톤에 넣었어요: ${lab(A)} ~ ${lab(B)} 2차 교육${note}`, { timeout: 20000 })
  // the model read the server's calendar with the words
  expect(llm.say.at(-1)).toContain(`오늘: ${TODAY}(${weekday(TODAY)})`)
  expect(llm.say.at(-1)).toContain(`${A.slice(0, 7)} | `)
  // the panel: the day's own weekday
  await expect(row(g, '2차 교육').locator('[data-test="milestone-day"]')).toHaveText(lab(A))
  await expect(row(g, '2차 교육').locator('[data-test="milestone-end"]')).toContainText(`(${weekday(B)})`)
  await shot(p, 'f-wd-01-chip-1280')
  // opened: the written weekday, small
  await row(g, '2차 교육').locator('[data-test="milestone-go"]').click()
  await expect(row(g, '2차 교육').locator('[data-test="milestone-said"]')).toHaveText(`글에는 (${KO[wrong(A)]})${ro(KO[wrong(A)])} 적혀 있었어요 — ${bare(A)}은 (${weekday(A)})`)
  await shot(p, 'f-wd-01-opened-1280')
  expect(p.errors).toEqual([])
})

test('F-WD-02 휴대폰 390(밤): 산출물 상자 안의 같은 줄 · 알림, 옆으로 밀리지 않음', async ({ browser }) => {
  test.skip(!PRJ, 'F-WD-01 first')
  const p = await open(browser, PHONE, { theme: 'dark' })
  await p.goto(`/projects/${PRJ}`)
  const g = await milestones(p)
  await expect(row(g, '2차 교육').locator('[data-test="milestone-day"]')).toHaveText(lab(A))
  await row(g, '2차 교육').locator('[data-test="milestone-go"]').click()
  await expect(row(g, '2차 교육').locator('[data-test="milestone-said"]')).toBeVisible()
  await noSideScroll(p)
  await shot(p, 'f-wd-02-opened-dark-390')
  expect(p.errors).toEqual([])
})

// ---------- F-WD-03: the agent's turn gets the calendar ----------
test('F-WD-03 에이전트로 가는 턴에 서버 달력 — 오늘 · 날짜별 요일 · 「날짜를 따른다」 (답은 녹음한 응답)', async ({ browser }) => {
  const p = await open(browser, DESK)
  await p.goto('/chat')
  await composer(p).waitFor({ timeout: 90000 })
  const a0 = agentCalls.length
  agentAnswer = [`${ko(A)}은 ${weekday(A)}요일이에요 — 말씀하신 ${KO[wrong(A)]}요일과 달라서 날짜를 따라 정리했어요.`, '',
    '| 날짜 | 요일 | 내용 |', '|---|---|---|',
    ...[A, D(11), B].map((d, i) => `| ${ko(d)} | ${weekday(d)} | ${i + 1}일차 실습 |`)].join('\n')
  await send(p, `사내 교육 ${ko(A)}(${KO[wrong(A)]})부터 3일 일정표 만들어 줘`)
  await expect.poll(() => agentCalls.length, { timeout: 30000 }).toBe(a0 + 1)
  const m = agentCalls.at(-1).message
  expect(m).toContain('[달력 — 서버가 날짜로 계산한 요일(회사 시간대)]')
  expect(m).toContain(`오늘: ${TODAY}(${weekday(TODAY)}) · Asia/Seoul`)
  expect(m.split('\n').some((l) => l.startsWith(`${A.slice(0, 7)} | `) && l.includes(` ${Number(A.slice(8))}(${weekday(A)})`))).toBe(true)
  expect(m).toContain(TURN)
  await expect(p.getByText(`${ko(A)}은 ${weekday(A)}요일이에요`).last()).toBeVisible({ timeout: 20000 })
  await shot(p, 'f-wd-03-answer-1280')
  expect(p.errors).toEqual([])
})
