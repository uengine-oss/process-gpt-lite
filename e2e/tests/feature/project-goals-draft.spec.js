// 「목표 정하기」의 첫 화면 — 쌓인 대화 · 파일을 읽어 채운 초안 (change openspec/changes/goals-draft-from-history, 스펙 project-goals; 서버 lib/projectGoalJobs.js ·
// lib/projectGoalStart.js, 화면 goals/GoalsInterview.vue · SourceLine.vue).
//   F-PGO-16 모델이 앞단의 한도보다 오래 걸려도: 무엇을 읽는지 보이고 → 근거가 붙은 목적 · 목표 · 성공 기준 → 빈 칸만 물음 → 고쳐서 정리 → 정하기
//            (고치기 전 코드에서는 「서버가 응답하지 못했어요 (504)」로 실패한다)
//   F-PGO-17 실패: 까닭을 말하고 「다시 하기」로 이어짐
//   F-PGO-18 창을 닫고 새로 고쳐도 이어짐: 패널에 「준비하고 있어요」 → 「준비됐어요」 → 그대로 열림, 적던 글도 남음(같은 화면 안에서)
//   F-PGO-19 휴대폰 390 · 밤 테마 · 영어: 옆으로 넘치지 않음 · 한국어 화면 글자가 남지 않음
//   F-PGO-21 답이 한도에 닿아 끊겨도(생각이 한도를 다 씀) 초안이 온다: 첫 초안은 나눠서, 정리는 줄마다 · 못 받은 줄만 「다시 만들기」 · 창을 닫아도 이어짐 · 휴대폰
//            (고치기 전 코드에서는 「AI의 답이 너무 길어 끝까지 받지 못했어요」로 끝난다)
//   F-PGO-22 줄마다 마일스톤의 날짜와 이를 단계를 보고 쓴다: 그 단계의 것이 아닌 마일스톤을 말한 확인할 것은 보이지 않고, 패널의 날짜와 맞는다 (change goals-draft-milestones-agree)
//   F-PGO-25 스스로 멈춘 초안은 「만들지 못했어요」가 아니라 멈춘 것으로 · 얼마나 걸릴지 창과 패널에서 말함 (change goals-board)
//   F-PGO-20 차례를 기다림(한 사람은 동시에 둘) · 확인하는 사이 원칙의 목적이 바뀜: 덮어쓰지 않고 알린 뒤 다시 누르면 저장
// 자기 스택(lib/localStack.js)과 그 앞의 대역 앞단: FRONT_MS 안에 답이 시작되지 않으면 504, 서버의 502 는 몸을 제 오류 페이지로 바꾼다(실제 앞단이 하는 일, 시간만 짧게).
// 대역: 앞단 · 모델 · deepagents(lib/goalsAgent.js: 진짜 도구 /mcp/folders 로 스킬의 절차를 따른다). 진짜: BFF · DB · 저장소의 파일 읽기 · Vite · 화면. 자료는 server/eval/goalsStart/room.mjs 의 지어낸 프로젝트.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run goals-draft -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-goals-draft.spec.js
import { test, expect as expectAt } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO, SERVER, freePort } from '../../lib/localStack.js'
import { refOf, rowIn, startGoalsAgent } from '../../lib/goalsAgent.js'
import { labelOf, limited, partOf } from '../../../server/test/fixtures/goalsModel.mjs'

test.describe.configure({ mode: 'serial' })
const expect = expectAt.configure({ timeout: 45_000 })
const SHOTS = process.env.GOALS_SHOTS || path.join(REPO, 'openspec/specs/project-goals/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const TENANT = 'project-goals-draft-ui', FRONT_MS = 4000
const KEYS = ['opportunity', 'stakeholders', 'requirements', 'result', 'work', 'team', 'way']

// ---- the stand-in model: quotes what it was shown, by the number it was shown under ----
// whole(): a draft of a test's own · asked: what each line's last call was given
// calls: the pieces of work it was asked for (a draft's lines are not among them — lines) · think(label) → the tokens it thinks before it answers, out of the call's limit
const model = { ms: 0, readMs: 0, fail: 0, lineMs: 0, gapMs: 0, think: null, whole: null, broken: [], calls: [], lines: [], asked: {} }
const from = (user, quote) => ({ from: refOf(user, quote), quote })
const first = (u) => ({ purpose: { text: '고객이 견적을 기다리지 않게 한다', ...from(u, '평균 3일이 걸려요') },
  goals: [{ title: '견적을 하루 안에 회신한다', ...from(u, '시범이 끝나면 하루 안에 나가야 합니다'), kpi: { name: '회신 시간', unit: '일', base: 3, target: 1, now: null }, success: { text: '접수한 다음 날까지 견적이 나간다', ...from(u, '하루 안에 나가야 합니다') } },
    { title: '단가 오류를 줄인다', ...from(u, '단가 오류를 월 12건에서 3건 이하로 줄인다'), success: { text: '단가 오류가 한 달에 3건 이하다', ...from(u, '월 12건에서 3건 이하로') } },
    { title: '영업팀이 초안을 직접 고쳐 내보낸다', ...from(u, '견적 초안을 직접 고쳐서 내보낼 수 있어야 한다'), success: { text: '자료에 없는 기준', from: 'm1', quote: '이런 말은 없어요', question: '영업팀이 무엇을 하면 이루어졌다고 볼까요?' } }],
  asks: [{ id: 'decider', answer: '구매팀장이 정해요. 단가 오류가 줄어야 넓혀요.', ...from(u, '최종 결정은 구매팀장이 해요') }, { id: 'milestone', answer: '', question: '시범을 시작하는 날까지 무엇이 되어 있어야 하나요?', hint: '' }, { id: 'way', answer: '', question: '얼마나 자주 함께 살펴볼까요?', hint: '예: 매주 월요일' }] })
const draft = () => ({ goals: ['g1', 'g2', 'g3'].map((id) => ({ id, title: 'x', wire: 'result', milestone: null, kpi: null })), custom: null, targets: [], evidence: [],
  wires: Object.fromEntries(KEYS.map((k) => [k, { about: '', levels: Array.from({ length: 6 }, (_, i) => [`할 일을 적었어요 ${i + 1}`, `함께 확인했어요 ${i + 1}`]) }])) })
const ask4 = () => ({ questions: ['goal', 'decider', 'milestone', 'way'].map((id) => ({ id, text: `${id}?` })) })
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
async function answer(b) {
  const [sys = '', user = ''] = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : ''))
  const shape = b.response_format?.json_schema, label = labelOf(shape?.name)
  const out = (x) => limited(JSON.stringify(x), { limit: b.max_tokens || 1e6, thinking: model.think?.(label) || 0 })
  if (label.startsWith('wire_')) {
    model.lines.push(label.slice(5)); model.asked[label.slice(5)] = user
    for (const t = Date.now(); Date.now() - t < model.lineMs;) await sleep(50)
    return out(partOf((model.whole || draft)(), shape.name, shape.schema))
  }
  return sys.includes('프로젝트 주인에게 물을 질문') ? out(ask4()) : b.response_format ? '{"found": false}' : 'OK'
}
// ---- the stand-in agent's thinking (lib/goalsAgent.js): the reading and the draft are its; only a line asked for again is the model's above ----
const slow = async (ms) => { for (const t = Date.now(); Date.now() - t < ms();) await sleep(50) }   // (made shorter meanwhile: it answers then)
const agent = {
  quotes: () => ['평균 3일이 걸려요', '시범이 끝나면 하루 안에 나가야 합니다', '단가 오류를 월 12건에서 3건 이하로 줄인다', '견적 초안을 직접 고쳐서 내보낼 수 있어야 한다', '최종 결정은 구매팀장이 해요'],
  first, frame: () => (model.whole || draft)(), line: (row) => (model.broken.includes(row) ? null : rowIn((model.whole || draft)(), row)),
  async before(step, row, text) {
    if (step === 'open' && model.fail > 0) { model.calls.push('start'); await slow(() => model.ms); model.fail -= 1; throw new Error('the model is busy') }
    if (step === 'row') { model.lines.push(row); model.asked[row] = text; return slow(() => model.lineMs + model.gapMs * KEYS.indexOf(row)) }   // (gapMs: one line after another, so that their count is seen)
    if (step === 'read') return slow(() => model.readMs)
    if (step === 'open') return
    model.calls.push(step === 'first' ? 'start' : 'draft')
    await slow(() => model.ms)
  },
}

const servers = []
const listen = (srv, port = 0) => new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
let S, OWNER, admin, keys = [], apiPort = 0
const page = (res, code) => { res.writeHead(code, { 'content-type': 'text/html' }); res.end(`<html><body><h1>${code}</h1></body></html>`) }
const front = http.createServer((req, res) => {
  const up = http.request({ host: '127.0.0.1', port: apiPort, path: req.url, method: req.method, headers: req.headers }, (r) => {
    clearTimeout(late)
    if (res.headersSent) return r.resume()
    if (r.statusCode === 502) { r.resume(); return page(res, 502) }
    res.writeHead(r.statusCode, r.headers); r.pipe(res)
  })
  const late = setTimeout(() => { if (!res.headersSent) page(res, 504); up.destroy() }, FRONT_MS)
  up.on('error', () => { clearTimeout(late); if (!res.headersSent) page(res, 502) })
  res.on('close', () => { clearTimeout(late); up.destroy() })
  req.pipe(up)
})
const { seed } = await import(path.join(REPO, 'server/eval/goalsStart/room.mjs')).catch(() => ({}))
const room = async (title) => { const r = await seed({ q: S.q, admin, userId: OWNER.id, n: 60, title }); keys.push(...r.keys); return r.threadId }

test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const llm = await listen(http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c }).on('end', async () => {
      const content = await answer(JSON.parse(raw || '{}'))
      res.writeHead(content === null ? 500 : 200, { 'content-type': 'application/json' })
      res.end(content === null ? '{"error":"busy"}' : JSON.stringify(typeof content === 'object' ? content : { choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }))
    })
  }))
  const service = await startGoalsAgent({ ...agent, tools: () => `http://127.0.0.1:${apiPort}/mcp/folders` })
  servers.push(service.server)
  const frontPort = await listen(front, freePort(8860, 10))
  const NO = 'http://127.0.0.1:9'
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM) || 8790, webFrom: Number(process.env.RT_WEB_FROM) || 5190, apiTarget: `http://127.0.0.1:${frontPort}`, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llm}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_LLM_FRONT_MODEL: 'fake', PRO_LLM_ODDS_MODEL: 'fake',
    PRO_DEEPAGENTS_URL: service.url, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NO, PRO_MCP_HUB_URL: NO, PRO_JUDGE_URL: `${NO}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_TZ: 'Asia/Seoul' } })
  apiPort = S.apiPort
  admin = (await import(path.join(SERVER, 'lib/supa.js'))).admin
  OWNER = await S.person(`pro-rt-pgo-${TENANT}@uengine.org`, '정하윤')
  await S.join(OWNER)
  await S.api(OWNER.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  const w = await open(browser, DESK)
  await w.goto('/chat', { timeout: 300_000 })
  await w.locator('[data-test="chat-composer"]').first().waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
})
// (one person's ten an hour is another test's: PGS-I-04 — here each starts from none)
test.beforeEach(async () => { Object.assign(model, { ms: 0, readMs: 0, fail: 0, lineMs: 0, gapMs: 0, think: null, whole: null, broken: [], lines: [], asked: {} }); await S.q('delete from pro_project_call_log where tenant_id=$1', [TENANT]) })
test.afterAll(async () => {
  for (const s of servers) { s.closeAllConnections?.(); await new Promise((ok) => s.close(ok)) }
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  if (keys.length) await admin.storage.from('files').remove(keys).catch(() => {})
  await S.q('delete from pro_project_call_log where tenant_id=$1', [TENANT]).catch(() => {})
  if (OWNER) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [OWNER.id]).catch(() => {})
    for (const t of ['pro_threads', 'pro_actions', 'pro_profile']) await S.q(`delete from ${t} where user_id=$1`, [OWNER.id]).catch(() => {})
  }
  for (const t of ['notifications', 'pro_team_members', 'users']) await S.q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
  await S.stop()
})

async function open(browser, opts, { theme = 'light', lang = 'ko' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th, l]) => {
    if (window.top !== window) return
    for (const [k, v] of [['pgpt-pro-session', s], ['pgpt-pro-theme', th], ['pgl-lang', l], ['pgl-install', '{"never":true}']]) localStorage.setItem(k, v)
  }, [JSON.stringify(OWNER.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const T = (p, name) => p.locator(`[data-test="${name}"]`)
const shot = async (p, name) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
// (what reaches past the right edge, by name; inside a box that scrolls sideways by itself it is no fault)
const noSideScroll = async (p) => expect(await p.evaluate(() => {
  const own = (e) => { for (let x = e.parentElement; x && x.getAttribute('role') !== 'dialog'; x = x.parentElement) if (['auto', 'scroll'].includes(getComputedStyle(x).overflowX) && x.scrollWidth > x.clientWidth) return true; return false }
  return [...document.querySelectorAll('[role="dialog"], [role="dialog"] *')].filter((e) => { const r = e.getBoundingClientRect(); return r.right > window.innerWidth + 1 && r.width > 1 && !own(e) }).map((e) => `${e.tagName}.${e.className?.baseVal ?? e.className} ${e.dataset?.test || ''}`)
    .concat(document.scrollingElement.scrollWidth > window.innerWidth + 1 ? ['page'] : [])
})).toEqual([])
async function panel(p, id) {
  await p.goto(`/projects/${id}`)
  await p.locator('[data-test="pile"], [data-testid="artifact-list"]').first().waitFor({ timeout: 90_000 })
  const list = p.locator('[data-testid="artifact-list"]')
  if (!(await list.count()) && (await T(p, 'pile').getAttribute('aria-expanded')) !== 'true') await T(p, 'pile').click({ force: true })
  const g = p.locator('[data-test="project-goals"]:visible').first()
  await g.waitFor({ timeout: 20_000 })
  return g
}
// the group again, in the same page (the pile's box puts itself away when the sheet opens)
const group = async (p) => { await p.waitForTimeout(700); const g = p.locator('[data-test="project-goals"]:visible').first(); if (!(await g.count())) await T(p, 'pile').click({ force: true }); await g.waitFor(); return g }
const rows = (p) => p.locator('[data-test="project-board"] [data-row]')
// 「목표 정하기」 opens the board; the reading begins when it is chosen there (change goals-show-stored)
const begin = async (g) => { await g.locator('[data-test="goals-start"]').click(); await g.page().locator('[data-test="goals-make-draft"]').click() }
const goals = async (id) => S.api(OWNER.token, `/threads/${id}/goals`)

test('F-PGO-16 모델이 오래 걸려도 근거가 붙은 첫 초안이 온다 → 빈 칸만 묻고 → 정한다', async ({ browser }) => {
  const id = await room('견적 회신 자동화 시범'), p = await open(browser, DESK)
  model.ms = 7000
  await begin(await panel(p, id))
  await expect(T(p, 'goals-wait')).toBeVisible()
  await expect(p.locator('[data-test="goals-step"][data-state="now"]')).toContainText('근거를 붙여 초안 쓰기')
  await expect(T(p, 'goals-step').nth(1)).toContainText('산출물 9개를 읽었어요')
  await shot(p, 'f-pgo-16-reading')
  await expect(T(p, 'goals-first')).toBeVisible({ timeout: 40_000 })
  await expect(T(p, 'first-goal')).toHaveCount(3)
  await expect(T(p, 'first-purpose-text')).toHaveValue('고객이 견적을 기다리지 않게 한다')
  await expect(T(p, 'first-purpose').locator('[data-test="goals-source"]')).toContainText('대화에서“평균 3일이 걸려요”')
  await expect(T(p, 'first-goal').nth(1).locator('[data-test="goals-source"]').first()).toContainText('파일에서 · 시범_추진계획.docx')
  // what is not in the material is not made up: empty, and only that is asked
  const blank = T(p, 'first-goal').nth(2)
  await expect(blank.locator('[data-test="first-success"]')).toHaveValue('')
  await expect(blank.locator('[data-test="first-blank"]')).toHaveText('영업팀이 무엇을 하면 이루어졌다고 볼까요?')
  await expect(T(p, 'first-blanks')).toHaveText('자료에서 찾지 못한 것 3개')
  await expect(T(p, 'first-blank')).toHaveCount(3)
  await shot(p, 'f-pgo-16-first')
  expect((await goals(id)).goals || []).toEqual([])
  // changed words no longer carry the source they were read from
  await T(p, 'first-purpose-text').fill('고객이 하루 안에 견적을 받게 한다')
  await expect(T(p, 'first-purpose').locator('[data-test="goals-source"]')).toHaveCount(0)
  await blank.locator('[data-test="first-success"]').fill('영업팀이 열 건 가운데 여덟 건을 스스로 내보낸다')
  await T(p, 'goals-make').click()
  await expect(T(p, 'recap-goal')).toHaveCount(3, { timeout: 30_000 })
  await expect(T(p, 'recap-goal').first()).toContainText('견적을 하루 안에 회신한다')
  // the board is seen at once, under the goals: its first two rows, and nothing lies over them while nothing is changed
  const box = await p.locator('[data-test="goals-interview"] .gbody').evaluate((e) => e.getBoundingClientRect().toJSON()), second = await rows(p).nth(1).evaluate((e) => e.getBoundingClientRect().toJSON())
  expect(second.top).toBeLessThan(box.bottom - 40)
  await expect(T(p, 'board-bar')).toHaveCount(0)
  await expect(T(p, 'board-hint')).toHaveCount(1)
  await shot(p, 'f-pgo-16-recap')
  await T(p, 'goals-prev').click()
  await expect(T(p, 'first-purpose-text')).toHaveValue('고객이 하루 안에 견적을 받게 한다')
  // changed once more, and the window closed: still there
  await T(p, 'first-ask-text').last().fill('매주 월요일에 봐요')
  await p.keyboard.press('Escape')
  await (await group(p)).locator('[data-test="goals-job"]').click()
  await expect(T(p, 'first-ask-text').last()).toHaveValue('매주 월요일에 봐요')
  await T(p, 'goals-make').click()
  await expect(T(p, 'recap-goal')).toHaveCount(3, { timeout: 30_000 })
  await T(p, 'goals-keep').click()
  await expect(T(p, 'goals-interview')).toHaveCount(0)
  await expect(T(p, 'project-board')).toBeVisible()
  expect((await goals(id)).goals.map((g) => g.title)).toEqual(['견적을 하루 안에 회신한다', '단가 오류를 줄인다', '영업팀이 초안을 직접 고쳐 내보낸다'])
  expect((await S.api(OWNER.token, `/threads/${id}/goals/job`)).job).toBe(null)
  expect(p.errors).toEqual([])
})

test('F-PGO-17 실패하면 까닭을 말하고 다시 할 수 있다', async ({ browser }) => {
  const id = await room('까닭을 말하는 프로젝트'), p = await open(browser, DESK)
  model.fail = 9
  await begin(await panel(p, id))
  await expect(T(p, 'goals-fail')).toHaveText('에이전트에 연결하지 못했어요. 읽은 자료는 남아 있으니, 다시 하면 이어서 할 수 있어요.')
  await shot(p, 'f-pgo-17-fail')
  model.fail = 0
  await T(p, 'goals-again').click()
  await expect(T(p, 'first-goal')).toHaveCount(3)
  // it fails with the window closed: the panel says so, and opened it says why — not read again unasked
  Object.assign(model, { ms: 1500, fail: 9 })
  await T(p, 'goals-reread').click()
  await expect(T(p, 'goals-wait')).toBeVisible()
  await T(p, 'goals-stop').click()
  const job = (await group(p)).locator('[data-test="goals-job"]')
  await expect(job).toHaveAttribute('data-status', 'failed', { timeout: 30_000 })
  await expect(job).toContainText('목표 초안을 만들지 못했어요')
  await shot(p, 'f-pgo-17-closed')
  const n = model.calls.length
  await job.click()
  await expect(T(p, 'goals-fail')).toHaveText('에이전트에 연결하지 못했어요. 읽은 자료는 남아 있으니, 다시 하면 이어서 할 수 있어요.')
  expect(model.calls.length).toBe(n)
  Object.assign(model, { ms: 0, fail: 0 })
  await T(p, 'goals-again').click()
  await expect(T(p, 'first-goal')).toHaveCount(3)
  // the putting in order fails too: what was written stays
  await T(p, 'first-ask-text').last().fill('매주 월요일에 봐요')
  model.fail = 9
  await T(p, 'goals-make').click()
  await expect(T(p, 'goals-fail')).toBeVisible()
  await T(p, 'goals-back').click()
  await expect(T(p, 'first-ask-text').last()).toHaveValue('매주 월요일에 봐요')
  expect(p.errors).toEqual([])
})

test('F-PGO-18 창을 닫고 새로 고쳐도 이어진다', async ({ browser }) => {
  const id = await room('이어지는 프로젝트'), p = await open(browser, DESK)
  model.ms = 9000
  const n = model.calls.length
  await begin(await panel(p, id))
  await expect(T(p, 'goals-wait')).toBeVisible()
  await T(p, 'goals-stop').click()
  await expect((await group(p)).locator('[data-test="goals-job"]')).toContainText('목표 초안을 준비하고 있어요')
  await shot(p, 'f-pgo-18-going')
  const g = await panel(p, id)
  await expect(g.locator('[data-test="goals-job"]')).toHaveAttribute('data-status', 'done', { timeout: 30_000 })
  await expect(g.locator('[data-test="goals-job"]')).toContainText('목표 초안이 준비됐어요')
  await shot(p, 'f-pgo-18-ready')
  await g.locator('[data-test="goals-job"]').click()
  await expect(T(p, 'first-goal')).toHaveCount(3)
  expect(model.calls.length - n).toBe(1)
  await T(p, 'first-ask-text').last().fill('매주 봐요')
  await p.keyboard.press('Escape')
  await expect(T(p, 'goals-first')).toHaveCount(0)
  await (await group(p)).locator('[data-test="goals-job"]').click()
  await expect(T(p, 'first-ask-text').last()).toHaveValue('매주 봐요')
  // read again, refused: what was written is still here
  await p.route('**/goals/job', (r) => (r.request().method() === 'POST' ? r.fulfill({ status: 429, contentType: 'application/json', body: JSON.stringify({ error: '한 시간에 10번까지 할 수 있어요.', code: 'limit' }) }) : r.continue()))
  await T(p, 'goals-reread').click()
  await expect(T(p, 'goals-fail')).toContainText('한 시간에 10번까지')
  await p.unroute('**/goals/job')
  await T(p, 'goals-again').click()
  await expect(T(p, 'first-ask-text').last()).toHaveValue('매주 봐요')
  // read again: asked anew
  await T(p, 'goals-reread').click()
  await expect(T(p, 'goals-wait')).toBeVisible()
  await expect(T(p, 'goals-first')).toBeVisible({ timeout: 40_000 })
  await expect(T(p, 'first-ask-text').last()).toHaveValue('')
  expect(model.calls.length - n).toBe(2)
  expect(p.errors).toEqual([])
})

test('F-PGO-25 스스로 멈춘 초안은 「만들지 못했어요」가 아니다 · 얼마나 걸릴지 말한다', async ({ browser }) => {
  const id = await room('멈추고 이어 하는 프로젝트'), p = await open(browser, DESK)
  model.readMs = 60_000   // (stopped while it reads: what was put in order already would be shown as a first screen)
  await begin(await panel(p, id))
  await expect(T(p, 'goals-since')).toHaveText(/^전체 \d+분쯤 걸려요/)
  await shot(p, 'f-pgo-25-about')
  await T(p, 'goals-stop').click()
  const job = (await group(p)).locator('[data-test="goals-job"]')
  await expect(job.locator('[data-test="goals-job-about"]')).toHaveText(/^전체 \d+분쯤 걸려요/)
  await shot(p, 'f-pgo-25-panel')
  await job.click()
  await T(p, 'goals-halt').click()
  await expect(T(p, 'goals-fail')).toHaveText('멈췄어요. 읽은 자료는 남아 있으니, 다시 하면 이어서 할 수 있어요.')
  await p.keyboard.press('Escape')
  const row = (await group(p)).locator('[data-test="goals-job"]')
  await expect(row).toContainText('목표 초안 만들기를 멈췄어요')
  await expect(row).not.toContainText('만들지 못했어요')
  await shot(p, 'f-pgo-25-stopped')
  const ph = await open(browser, PHONE, { theme: 'dark' })
  await expect((await panel(ph, id)).locator('[data-test="goals-job"]')).toContainText('목표 초안 만들기를 멈췄어요')
  await shot(ph, 'f-pgo-25-phone')
  // on from there
  model.readMs = 0
  await row.click()
  await T(p, 'goals-again').click()
  await expect(T(p, 'first-goal')).toHaveCount(3)
  expect([...p.errors, ...ph.errors]).toEqual([])
})

test('F-PGO-19 휴대폰 · 밤 테마 · 영어', async ({ browser }) => {
  const id = await room('휴대폰 프로젝트')
  const p = await open(browser, PHONE)
  await begin(await panel(p, id))
  await expect(T(p, 'first-goal')).toHaveCount(3)
  await noSideScroll(p)
  await shot(p, 'f-pgo-19-phone')
  await T(p, 'first-goal').last().scrollIntoViewIfNeeded()
  await shot(p, 'f-pgo-19-phone-blank')
  const d = await open(browser, DESK, { theme: 'dark' })
  await (await panel(d, id)).locator('[data-test="goals-job"]').click()
  await expect(T(d, 'first-goal')).toHaveCount(3)
  await shot(d, 'f-pgo-19-night')
  const en = await open(browser, DESK, { lang: 'en' })
  await (await panel(en, id)).locator('[data-test="goals-job"]').click()
  await expect(T(en, 'first-goal')).toHaveCount(3)
  await en.waitForTimeout(800)
  // the screen's own words (what people and files said stays as it was said)
  const left = await T(en, 'goals-interview').evaluate((root) => { const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); const out = []; while (w.nextNode()) if (/[가-힣]/.test(w.currentNode.data) && !w.currentNode.parentElement.closest('[data-no-i18n]')) out.push(w.currentNode.data); return out })
  expect(left).toEqual([])
  await expect(T(en, 'goals-source').first()).toContainText('From the chat')
  await shot(en, 'f-pgo-19-english')
  // (the parts' names too, read in Korean before: not among the project's own words)
  expect(await T(en, 'first-ask').locator('h4').allTextContents()).toEqual(expect.not.arrayContaining([expect.stringMatching(/[가-힣]/)]))
  // read anew in English: the English prompt's own answer comes through
  const n = model.calls.length
  await T(en, 'goals-reread').click()
  await expect.poll(() => model.calls.length).toBe(n + 1)
  await expect(T(en, 'first-goal')).toHaveCount(3)
  // put in order in English, looked over in Korean
  await T(en, 'goals-make').click()
  await expect(T(en, 'recap-goal')).toHaveCount(3)
  await expect(rows(en)).toHaveCount(7)
  expect((await T(en, 'board-row').locator('b').allTextContents()).join()).not.toMatch(/[가-힣]/)
  await d.reload()
  await (await panel(d, id)).locator('[data-test="goals-job"]').click()
  await expect(T(d, 'board-row').first().locator('b')).toHaveText(/[가-힣]/)
  expect([...p.errors, ...d.errors, ...en.errors]).toEqual([])
})

test('F-PGO-20 차례를 기다린다 · 그사이 바뀐 목적은 알린 뒤에 바꾼다', async ({ browser }) => {
  const [a, b, id] = [await room('먼저 읽는 하나'), await room('먼저 읽는 둘'), await room('셋째 프로젝트')], p = await open(browser, DESK)
  await S.api(OWNER.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })   // (the English screen before this one kept its own)
  model.ms = 90_000   // (until the turn has been seen)
  for (const x of [a, b]) await S.api(OWNER.token, `/threads/${x}/goals/job`, { method: 'POST', body: { kind: 'start' } })
  await begin(await panel(p, id))
  await expect(T(p, 'goals-step')).toHaveText(['차례를 기다리고 있어요. 앞의 초안이 끝나면 시작해요'])
  await shot(p, 'f-pgo-20-turn')
  model.ms = 0
  await expect(T(p, 'first-goal')).toHaveCount(3, { timeout: 40_000 })
  await T(p, 'goals-make').click()
  await expect(T(p, 'recap-goal')).toHaveCount(3, { timeout: 30_000 })
  await expect(T(p, 'recap-shown-only')).toHaveCount(0)
  const intent = async () => (await S.api(OWNER.token, `/threads/${id}/note`)).note.intent
  await S.api(OWNER.token, `/threads/${id}/note`, { method: 'PUT', body: { note: { intent: '다른 화면에서 고친 목적' } } })
  await T(p, 'goals-keep').click()
  await expect(T(p, 'goals-save-error')).toContainText('「다른 화면에서 고친 목적」')
  await shot(p, 'f-pgo-20-purpose')
  expect((await goals(id)).goals || []).toEqual([])
  expect(await intent()).toBe('다른 화면에서 고친 목적')
  await T(p, 'goals-keep').click()
  await expect(T(p, 'goals-interview')).toHaveCount(0)
  await expect(T(p, 'project-board')).toBeVisible()
  expect(await intent()).toBe('고객이 견적을 기다리지 않게 한다')
  expect(p.errors).toEqual([])
})

test('F-PGO-21 답이 한도에 닿아 끊겨도 초안이 오고, 못 받은 단계만 다시 만든다', async ({ browser }) => {
  const id = await room('끊겨도 이어지는 프로젝트'), p = await open(browser, DESK)
  // two of the lines never come: the agent does not hand them in, and asked for again the model's thinking uses up the limit
  Object.assign(model, { gapMs: 900, broken: ['team', 'way'], think: (label) => (model.broken.includes(label.slice(5)) ? 1e6 : 500) })
  await begin(await panel(p, id))
  await expect(T(p, 'first-goal')).toHaveCount(3)
  await expect(T(p, 'first-purpose-text')).toHaveValue('고객이 견적을 기다리지 않게 한다')
  await T(p, 'goals-make').click()
  await expect(p.locator('[data-test="goals-step"][data-state="now"]')).toContainText(/[1-7]\/7/)
  await shot(p, 'f-pgo-21-lines')
  await expect(T(p, 'recap-goal')).toHaveCount(3, { timeout: 30_000 })
  await expect(rows(p)).toHaveCount(7)
  await expect(T(p, 'recap-lack')).toContainText('팀, 일하는 법')
  await shot(p, 'f-pgo-21-missing')
  // asked for again: one of them comes; what is changed here meanwhile stays
  model.broken = ['way']; model.lines = []; Object.assign(model, { lineMs: 3000, gapMs: 0 })
  await T(p, 'recap-redo-all').click()
  await expect(T(p, 'recap-redoing')).toBeVisible()
  await expect(T(p, 'goals-keep')).toBeEnabled()
  await T(p, 'recap-goal-remove').last().click()
  await shot(p, 'f-pgo-21-redoing')
  await expect(T(p, 'recap-lack')).not.toContainText('팀,', { timeout: 30_000 })
  await expect(T(p, 'recap-lack')).toContainText('일하는 법')
  expect([...new Set(model.lines)].sort()).toEqual(['team', 'way'])
  await expect(T(p, 'recap-goal')).toHaveCount(2)
  // asked for again and the window closed; it does not come: said, and there is still the draft
  model.lineMs = 6000; model.lines = []
  await T(p, 'recap-redo-all').click()
  await expect(T(p, 'recap-redoing')).toBeVisible()
  await p.keyboard.press('Escape')
  const job = (await group(p)).locator('[data-test="goals-job"]')
  await job.click()
  await expect(T(p, 'recap-redoing')).toBeVisible()
  await expect(T(p, 'goals-save-error')).toBeVisible({ timeout: 40_000 })
  await expect(T(p, 'recap-lack')).toContainText('일하는 법')
  expect([...new Set(model.lines)]).toEqual(['way'])
  // on a phone, in another window: the same draft; the last line comes there
  const ph = await open(browser, PHONE)
  await (await panel(ph, id)).locator('[data-test="goals-job"]').click()
  await expect(T(ph, 'recap-lack')).toContainText('일하는 법')
  await T(ph, 'recap-lack').scrollIntoViewIfNeeded()
  await noSideScroll(ph)
  await shot(ph, 'f-pgo-21-phone')
  const night = await open(browser, PHONE, { theme: 'dark' })
  await (await panel(night, id)).locator('[data-test="goals-job"]').click()
  await T(night, 'recap-lack').scrollIntoViewIfNeeded()
  await shot(night, 'f-pgo-21-night')
  await night.context().close()
  model.broken = []; model.lineMs = 0
  await T(ph, 'recap-redo-all').tap()
  await expect(T(ph, 'recap-lack')).toHaveCount(0, { timeout: 20_000 })
  await T(ph, 'goals-keep').tap()
  await expect(T(ph, 'goals-interview')).toHaveCount(0)
  await expect(T(ph, 'project-board')).toBeVisible()
  const kept = await goals(id)
  expect(kept.wires.every((w) => w.levels.every((l) => l.checks.length === 2))).toBe(true)
  // the person pressed three times at most (read · put in order): asking again is not counted
  expect((await S.q('select count(*)::int as n from pro_project_call_log where tenant_id=$1', [TENANT]))[0].n).toBe(2)
  // English, with a line left empty: its own words, and it can be set as it is
  await S.api(OWNER.token, '/me/lang', { method: 'PUT', body: { lang: 'en' } })
  const id2 = await room('Left as it is'), en = await open(browser, DESK, { lang: 'en' })
  model.broken = ['team']
  await begin(await panel(en, id2))
  await expect(T(en, 'first-goal')).toHaveCount(3)
  await T(en, 'goals-make').click()
  await expect(T(en, 'recap-lack')).toBeVisible({ timeout: 40_000 })
  await en.waitForTimeout(600)
  expect(await T(en, 'recap-lack').innerText()).not.toMatch(/[가-힣]/)
  await shot(en, 'f-pgo-21-english')
  await T(en, 'goals-keep').click()
  await expect(T(en, 'goals-interview')).toHaveCount(0)
  await expect(T(en, 'project-board')).toBeVisible()
  await S.api(OWNER.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  expect([...p.errors, ...ph.errors, ...en.errors]).toEqual([])
})

test('F-PGO-22 줄마다 마일스톤의 날짜와 이를 단계에 맞춰 쓴다', async ({ browser }) => {
  const id = await room('날짜가 맞는 프로젝트'), p = await open(browser, DESK)
  const day = (n) => new Date(Date.now() + (n * 24 + 9) * 3600_000).toISOString().slice(0, 10)
  for (const [n, title] of [[45, '중간 점검'], [75, '시범 결과 보고']]) await S.api(OWNER.token, `/threads/${id}/milestones`, { method: 'POST', body: { title, date: day(n) } })
  const x = (text, milestone = '') => ({ text, milestone })
  model.whole = () => {
    const d = draft()
    d.goals = d.goals.map((g, i) => ({ ...g, wire: i === 1 ? 'opportunity' : 'result', milestone: 'k2' }))
    d.targets = [{ milestone: 'k1', levels: { result: 2, opportunity: 1 } }, { milestone: 'k2', levels: { result: 4, opportunity: 3 } }]
    // (an endpoint that does not keep to the schema: the first of these is not due by the milestone it names)
    d.wires.result.levels[0] = [x('시범 결과 보고까지 모든 견적이 하루 안에 나갔어요', 'k2'), x('중간 점검 전에 견적 초안의 틀을 정했어요', 'k1'), x('시범할 부품 3종을 정했어요')]
    return d
  }
  await begin(await panel(p, id))
  await expect(T(p, 'first-goal')).toHaveCount(3)
  await T(p, 'goals-make').click()
  await expect(T(p, 'recap-goal')).toHaveCount(3, { timeout: 30_000 })
  await expect(T(p, 'recap-goal').first()).toContainText('시범 결과 보고')
  await expect(T(p, 'recap-lack')).toHaveCount(0)
  // what each line was given: the milestones, when each of its levels is due, and the goals' own
  expect(Object.keys(model.asked).sort()).toEqual([...KEYS].sort())
  for (const u of Object.values(model.asked)) for (const w of [`k1 · ${day(45)} · 중간 점검`, `마일스톤: k2 · ${day(75)} · 시범 결과 보고`]) expect(u).toContain(w)
  expect(model.asked.result).toContain(`l2 보여 줄 수 있음 — k1 · ${day(45)} · 중간 점검까지\nl3 쓸 수 있음 — k2 · ${day(75)} · 시범 결과 보고까지`)
  await shot(p, 'f-pgo-22-recap')
  await T(p, 'goals-keep').click()
  await expect(T(p, 'goals-interview')).toHaveCount(0)
  await expect(T(p, 'project-board')).toBeVisible()
  const kept = (await goals(id)).wires.find((w) => w.key === 'result').levels[0].checks.map((c) => c.text)
  expect(kept).toEqual(['중간 점검 전에 견적 초안의 틀을 정했어요', '시범할 부품 3종을 정했어요'])
  const seen = async (b, name) => {
    const row = b.locator('[data-test="project-board"] [data-row]').filter({ hasText: '프로덕트(시스템 · 서비스)' })
    await row.locator('[data-test="board-row"]').click()
    await expect(T(b, 'board-row-panel')).toContainText('중간 점검')
    await row.locator('[data-test="board-card"]').first().click()
    const d = T(b, 'board-level')
    await expect(d).toContainText('중간 점검 전에 견적 초안의 틀을 정했어요')
    await expect(d).not.toContainText('시범 결과 보고까지 모든 견적이')
    await d.scrollIntoViewIfNeeded()
    await shot(b, name)
  }
  await seen(p, 'f-pgo-22-detail')
  for (const [name, theme] of [['f-pgo-22-phone', 'light'], ['f-pgo-22-night', 'dark']]) {
    const ph = await open(browser, PHONE, { theme })
    await (await panel(ph, id)).locator('[data-test="goals-open"]').click()
    await seen(ph, name)
    await noSideScroll(ph)
    expect(ph.errors).toEqual([])
    await ph.context().close()
  }
  expect(p.errors).toEqual([])
})
