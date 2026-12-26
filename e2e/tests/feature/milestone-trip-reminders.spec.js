// 프로젝트 마일스톤의 준비 알림 — change milestone-trip-reminders(스펙 openspec/changes/milestone-trip-reminders/specs/
// agenda-reminders · project-room). 2026-12-15 요청: 「마일스톤 대드라인 중요일정 때 알림이나 챙김이 동작안하는듯?? 프로젝트내 중요일정 특히 특히
// 출장지 호텔 미리예약. 기존 선택한 숙소스타일 기억」. 2026-12-17 사용자: 「실제 Lite 를 구현해야 한다」 — 로그인한 실제 Lite(프로젝트 화면 · 설정 · Home)
// 를 그대로 쓴다. 같은 날 「이게 이 출장에만 특화되면 안되고 일반화 되어서 적용되어야함」 — 마일스톤마다 그 일에 맞는 준비(모델이 판단: 대역)이고
// 출장은 그 한 경우다. 그날 밤 「복잡하게 개인설정을 하지 않아도 상식차원에서 챙겨주면된다」 — 사람이 정하는 준비 기준은 없고, 무엇을 찾고 무엇이
// 좋은지는 상식(스킬 프롬프트)이다. 지어낸 회사 · 사람: 가나정밀, 정하윤(주인) · 윤가람(참여자).
//   F-MTR-01 PC 1280: 프로젝트 패널 「+ 더하기」로 출장 · 납품(마감) · 발표 세 마일스톤 — 종류를 고르는 칸은 일정 · 마감뿐(출장 종류 없음)
//   F-MTR-02 PC 1280: 설정 › 계정 › 약속 알림에는 켜기 · 시작 전 알림뿐 — 준비 기준을 정하는 칸도 그 API(/agenda/prep-prefs)도 없다
//   F-MTR-03 PC 1280: 시험 시계 → 모델(대역)이 마일스톤마다 준비를 판단 → 주인 · 수락한 참여자에게 「출장 준비」(숙소 · 교통편) · 「납품 준비」(출하 서류 ·
//           운송 예약) · 「발표 준비」(알아볼 것 없음 — 알아보기 단추 없음) 카드와 알림, 카드의 「프로젝트 마일스톤」이 그 프로젝트를 연다
//   F-MTR-04 PC 1280: 출장 카드 「숙소 알아봐 줘」 → 서버 브라우저가 대역 숙소 페이지를 읽기만 하고, 조회 자료에 찾을 것(상식 조건이 든) · 끝날 → 결과
//   F-MTR-05 휴대폰 390(밤): 윤가람 Home 의 자기 카드 셋 · 프로젝트 패널(윤가람은 고칠 수 없음), 옆으로 밀리지 않음
//   F-MTR-06 PC 1280 · 휴대폰 390: 출장을 「완료 · 모두의 알림 종료」 → 그 카드만 사라지고(납품 · 발표는 남음) 7일 전 시각이 와도 알림 0건
//   F-MTR-07 받는 사람(뷰 pro_current_milestones.people)은 방을 여는 규칙(projectFor)과 같다 — 주인 · 수락 · 초대만 · 팀에서 빠진 참여자
//           (design 2-1 위임 판단: 팀에서 빠진 주인만 다르다 — 그 프로젝트의 알림이 멈춘다)
// 자기 스택(lib/localStack.js — 회사 mtr-ui, BFF 8861 · Vite 5261 부터 빈 포트, PRO_BACKGROUND=0). 모델 · 판정 · 숙소 페이지는 이 파일의 대역이다
// (실제 모델 · 실제 숙소 사이트 · 실제 예약 없음). 시계는 PRO_AGENDA_TEST_CLOCK=1 의 시험 전용 길(POST /api/agenda/test/tick — 운영은 두지 않는다).
// SQL 089 가 적용된 개발 DB 가 필요하다(server/sql/089_milestone_reminders.sql).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run milestone-trip -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/milestone-trip-reminders.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
test.use({ channel: 'chromium' })
const SHOTS = path.join(REPO, 'openspec/changes/milestone-trip-reminders/e2e/results')
const DESK = { viewport: { width: 1280, height: 720 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'mtr-ui'
const PORTS = [Number(process.env.RT_API_FROM) || 8861, Number(process.env.RT_WEB_FROM) || 5261]

// ---- days as the company counts them (Asia/Seoul) ----
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const D = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
const START = D(12), END = D(14)
const TRIP = '부산 2공장 설치 출장', DELIVERY = '가나정밀 1차 납품', TALK = '고객사 착수 발표'
// the model's stand-in for 「what does this milestone need」 (skill agenda-reminders prompts/prep.md): by the exact title it was given — the
// product never reads titles; these answers are what a model would say (the look for a stay carries the common sense of the prompt)
const STAY_LOOK = '부산 가나정밀 2공장이나 가까운 역에서 걸어갈 수 있는 숙소'
const PREP = {
  [TRIP]: { prep: true, topic: '출장 준비', items: [{ label: '숙소', look: STAY_LOOK }, { label: '교통편', look: '서울에서 부산 가는 기차' }] },
  [DELIVERY]: { prep: true, topic: '납품 준비', items: [{ label: '출하 서류', look: '' }, { label: '운송 예약', look: '납품일에 맞출 수 있는 부산 화물 운송 업체' }, { label: '검수 일정 확인', look: '' }] },
  [TALK]: { prep: true, topic: '발표 준비', items: [{ label: '발표 자료', look: '' }, { label: '리허설', look: '' }] },
}
const prepAsked = []

// ---- stand-ins: the model (the look's turns), the action judge, a made-up lodging page ----
const look = { goals: [], opened: [], turns: 0, bad: '' }
const SUMMARY = '역 근처 숙소를 먼저 골랐어요(대역 페이지). 서면역 스테이 가나: 서면역에서 걸어서 2분, 1박 92,000원부터. 부전역 비즈 호텔: 부전역에서 걸어서 4분, 1박 81,000원부터. 예약은 하지 않았어요.'
const STAY = `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>부산 가나정밀 2공장 근처 숙소</title></head><body>
<p>시연용 대역 페이지 · 지어낸 숙소예요(실제 예약 사이트가 아니에요)</p><h1>부산 가나정밀 2공장 근처 숙소</h1>
<h2>서면역 스테이 가나</h2><p>서면역 2번 출구에서 걸어서 2분 · 1박 92,000원부터</p><h2>부전역 비즈 호텔</h2><p>부전역에서 걸어서 4분 · 1박 81,000원부터</p></body></html>`
let PAGES = ''
const PREP_PROMPT = fs.readFileSync(path.join(REPO, 'skills/agenda-reminders/prompts/prep.md'), 'utf8').trim()
const tc = (name, args) => ({ choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: `c_${Math.random().toString(36).slice(2, 10)}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] }, finish_reason: 'tool_calls' }] })
const said = (content) => ({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] })
function answerLlm(b) {
  const msgs = b.messages || []
  const sys = String(msgs[0]?.content || '')
  const tools = (b.tools || []).map((t) => t.function?.name).filter(Boolean)
  if (tools.includes('finish')) {
    look.turns++
    if (look.turns === 1) look.goals.push(msgs.map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n'))
    const outs = msgs.filter((m) => m.role === 'tool').map((m) => String(m.content || ''))
    const n = outs.length
    if (n === 1 && !/^ok/i.test(outs[0])) { look.bad = outs[0].slice(0, 200); return tc('finish', { summary: '대역 페이지를 열지 못했어요. 예약은 하지 않았어요.' }) }
    if (b.tool_choice?.function?.name === 'finish' || n >= 2) return tc('finish', { summary: SUMMARY })
    if (n === 0) { look.opened.push('stay'); return tc('goto', { url: `${PAGES}/stay` }) }
    return tc('note', { text: '서면역 스테이 가나: 서면역 2분, 1박 92,000원부터. 부전역 비즈 호텔: 부전역 4분, 1박 81,000원부터', done: 1 })
  }
  if (/^Break a web task/.test(sys)) return said(JSON.stringify({ title: '부산 출장 숙소 알아보기', steps: ['숙소 안내 페이지 열기', '역 근처 숙소 읽기', '가격과 거리 정리'] }))
  if (sys.trim() === PREP_PROMPT || sys.startsWith(PREP_PROMPT.slice(0, 40))) {
    const title = /^마일스톤: (.*)$/m.exec(String(msgs.at(-1)?.content || ''))?.[1] || ''
    prepAsked.push(title)
    return said(JSON.stringify(PREP[title] || { prep: false, items: [] }))
  }
  return said(b.response_format ? '{}' : 'OK')
}
let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let S, HY, GR, PRJ
const extra = []
// a person signed in through the demo login code, on the team, Korean, usually in Seoul
async function person(email, name) {
  const P = await S.person(email, name)
  await S.join(P)
  await S.api(P.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  await S.q(`insert into pro_profile (user_id, email, place) values ($1,$2,'Seoul, KR') on conflict (user_id) do update set place=excluded.place`, [P.id, email])
  return P
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const pagesPort = await listen(http.createServer((req, res) => {
    res.writeHead(req.url.startsWith('/stay') ? 200 : 404, { 'content-type': 'text/html; charset=utf-8' }); res.end(req.url.startsWith('/stay') ? STAY : 'not found')
  }))
  PAGES = `http://127.0.0.1:${pagesPort}`
  const fakePort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    res.writeHead(200, { 'content-type': 'application/json' })
    if (/\/chat\/completions$/.test(req.url)) return res.end(JSON.stringify(answerLlm(b)))
    if (req.url.startsWith('/judge')) {
      // the action judge: opening a page only looks; a page reached is fine to go on with
      const keys = (b.options || []).map((o) => o.key)
      return res.end(JSON.stringify({ probabilities: { [keys.includes('look') ? 'look' : keys.includes('ok') ? 'ok' : keys.at(-1) || 'other']: 0.97 }, model: 'stand-in' }))
    }
    res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]')
  }))
  const FAKE = `http://127.0.0.1:${fakePort}`
  S = await startStack({ tenant: TENANT, apiFrom: PORTS[0], webFrom: PORTS[1], env: {
    PRO_LLM_BASE_URL: `${FAKE}/v1`, PRO_LLM_API_KEY: 'stand-in', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-standin', PRO_LLM_FAST_MODEL: 'fast-standin', PRO_LLM_FRONT_MODEL: 'front-standin', PRO_LLM_ODDS_MODEL: 'fast-standin',
    PRO_DEEPAGENTS_URL: FAKE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE,
    PRO_JUDGE_URL: `${FAKE}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_TZ: 'Asia/Seoul',
    PRO_AGENDA_TEST_CLOCK: '1', PRO_BROWSER_PROFILES: fs.mkdtempSync(path.join(os.tmpdir(), 'mtr-profiles-')), PRO_BROWSER_PRIVATE_ALLOW: PAGES,
  } })
  HY = await person(`pro-rt-${TENANT}-a@uengine.org`, '정하윤')
  GR = await person(`pro-rt-${TENANT}-b@uengine.org`, '윤가람')
  // (the test clock is for administrators of the company only)
  await S.q('update users set is_admin=true where id=$1 and tenant_id=$2', [HY.id, TENANT])
  ;[{ id: PRJ }] = await S.q(`with t as (insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning id, kind) insert into pro_projects(id,kind,tenant_id) select id, kind, $3 from t returning id`, [HY.id, '가나정밀 부산 2공장 설비 설치', TENANT])
  await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'user','text',$2)`, [PRJ, { text: '부산 2공장 설비 설치 일정과 준비물을 이 프로젝트에서 챙겨요.' }])
  await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'system','note',$2)`, [PRJ, { projectMilestones: { v: 1, items: [
    { id: 'a1b2c3d4', title: '설치 완료 보고서 제출', date: D(20), kind: 'due', by: 'person', pinned: true, at: new Date().toISOString(), createdBy: HY.id },
  ], editedBy: 'person', updatedAt: new Date().toISOString() } }])
  await S.api(HY.token, `/threads/${PRJ}/members`, { method: 'POST', body: { userIds: [GR.id] } })
  await S.api(GR.token, `/threads/${PRJ}/members/answer`, { method: 'POST', body: { choice: 'accept' } })
  // (the first page of a fresh Vite compiles everything once)
  const w = await open(browser, DESK, HY)
  await w.goto('/chat', { timeout: 300_000 })
  await w.locator('[data-test="topbar-avatar"]').waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  for (const t of ['pro_agenda_feedback', 'pro_agenda_reminders', 'pro_agenda_trips', 'pro_agenda_items', 'notifications', 'pro_project_members', 'pro_team_members', 'pro_team_removed']) {
    await S.q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
  }
  for (const P of [HY, GR, ...extra].filter(Boolean)) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [P.id]).catch(() => {})
    for (const t of ['pro_threads', 'pro_browser_tasks', 'pro_actions', 'pro_followups', 'pro_profile']) await S.q(`delete from ${t} where user_id=$1`, [P.id]).catch(() => {})
    // (the account itself — its row in every company and its sign-in: the demo login made both)
    await S.q('delete from users where id=$1', [P.id]).catch(() => {})
    await S.q('delete from auth.users where id=$1', [P.id]).catch(() => {})
  }
  await S.stop()
})

async function open(browser, opts, who, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
// the project's milestones: the right column's list, or the pile's box by the composer (opened)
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
const row = (g, title) => g.locator('[data-test="milestone-row"]').filter({ has: g.page().locator('[data-test="milestone-title"]', { hasText: title }) })
const agenda = (who) => S.api(who.token, '/agenda')
async function tick(at) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/agenda/test/tick`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${HY.token}` }, body: JSON.stringify({ now: new Date(at).toISOString() }) })
  expect(r.status, await r.clone().text()).toBe(200)
  return (await r.json()).sent || []
}
async function home(p, phone = false) {
  await p.goto('/chat')
  if (phone) await p.locator('.seg button').filter({ hasText: /^홈$/ }).click({ timeout: 30000 }).catch(() => {})
}
let ITEM = null

// ---------- F-MTR-01: the trip added on the project's panel ----------
test('F-MTR-01 프로젝트 패널 「+ 더하기」로 출장 · 납품 · 발표 — 종류는 일정 · 마감뿐 (PC 1280)', async ({ browser }) => {
  const p = await open(browser, DESK, HY)
  await p.goto(`/projects/${PRJ}`)
  const g = await milestones(p)
  // (the panel may re-render from the last add's refresh — the form is filled and saved again until it holds)
  const addOne = async (title, date, end, kind, { save = true } = {}) => {
    await expect(async () => {
      if (!(await g.locator('[data-test="milestone-add-date"]').isVisible())) await g.locator('[data-test="milestone-add-btn"]').click({ timeout: 3000 })
      await g.locator('[data-test="milestone-add-date"]').fill(date, { timeout: 3000 })
      if (end) await g.locator('[data-test="milestone-add-end"]').fill(end, { timeout: 3000 })
      await g.locator('[data-test="milestone-add-title"]').fill(title, { timeout: 3000 })
      await g.locator('[data-test="milestone-add-kind"]').selectOption(kind, { timeout: 3000 })
      if (save) await g.locator('[data-test="milestone-add-save"]').click({ timeout: 3000 })
    }).toPass({ timeout: 40000 })
  }
  await addOne(TRIP, START, END, 'event', { save: false })
  await expect(g.locator('[data-test="milestone-add-kind"] option')).toHaveText(['일정', '마감'])
  await shot(p, 'real-01-add-form-1280')
  await g.locator('[data-test="milestone-add-save"]').click()
  await expect(row(g, TRIP)).toHaveCount(1)
  await addOne(DELIVERY, D(18), '', 'due')
  await expect(row(g, DELIVERY).locator('em.due')).toHaveText('마감')
  await addOne(TALK, D(9), '', 'event')
  await expect(row(g, TALK)).toHaveCount(1)
  await expect(p.getByTestId('milestone-change-text').last()).toContainText(`마일스톤에 넣었어요`)
  const list = await S.api(HY.token, `/threads/${PRJ}/milestones`)
  expect(list.items.find((x) => x.title === TRIP)).toMatchObject({ kind: 'event', date: START, end: END })
  expect(list.items.find((x) => x.title === DELIVERY)).toMatchObject({ kind: 'due', date: D(18) })
  await shot(p, 'real-01-added-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

// ---------- F-MTR-02: my preparation choices, in Settings ----------
test('F-MTR-02 설정 › 계정 › 약속 알림 — 켜기 · 시작 전 알림뿐, 준비 기준을 정하는 칸은 없다 (PC 1280)', async ({ browser }) => {
  const p = await open(browser, DESK, HY)
  await p.goto('/chat')
  await p.locator('[data-test="topbar-avatar"]').click()
  await p.getByText('계정', { exact: true }).click()
  const row = p.locator('[data-test="agenda-settings"]')
  await row.scrollIntoViewIfNeeded()
  await expect(row).toContainText('약속 알림 · 켜짐')
  await expect(row).toContainText('미리 준비할 것이 있는 일정은 7일 전과 3일 전에도 챙겨요')
  await expect(row.locator('[data-test="agenda-lead"]')).toBeVisible()
  await expect(row.locator('select')).toHaveCount(1)
  await expect(p.locator('[data-test="prep-prefs"], [data-test="prep-pref"]')).toHaveCount(0)
  await expect(row).not.toContainText('선호')
  await expect(row).not.toContainText('숙소 기준')
  await shot(p, 'real-02-settings-1280')
  // (no such door on the server either)
  for (const method of ['GET', 'PUT']) await expect(S.api(HY.token, '/agenda/prep-prefs', { method, ...(method === 'PUT' ? { body: { topic: 'lodging', value: 'station' } } : {}) })).rejects.toMatchObject({ status: 404 })
  expect(p.errors).toEqual([])
  await p.context().close()
})

// ---------- F-MTR-03: each milestone's own preparation reaches the owner and the accepted member ----------
let CARDS = {}
test('F-MTR-03 시험 시계 → 마일스톤마다 그 일의 준비(출장 · 납품 · 발표) 카드와 알림이 주인 · 참여자에게, 카드가 그 프로젝트를 연다 (PC 1280)', async ({ browser }) => {
  // the first tick reads the projects (lib/agenda/milestones.js) and the model judges each new milestone (lib/agenda/prep.js); the first
  // notice is at the next daytime moment
  await tick(Date.now())
  // (a server judges up to `judges` (3) milestones a run — the rest at the next run, a minute later)
  for (let i = 0; i < 3 && prepAsked.length < 4; i++) await tick(Date.now())
  // (the deadline that was there before is judged too — the model says it needs nothing: no card)
  expect([...prepAsked].sort()).toEqual([DELIVERY, TALK, TRIP, '설치 완료 보고서 제출'].sort())
  const [first] = await S.q(`select min(r.due_at) as at from pro_agenda_reminders r join pro_agenda_items i on i.id=r.item_id
                             where i.tenant_id=$1 and i.source_kind='project' and r.slot='trip'`, [TENANT])
  expect(first?.at, 'a first preparation notice is planned').toBeTruthy()
  // (the cards' first notices go at the run after the judgment — a slow model never holds the due reminders back: lib/agenda/fire.js)
  await tick(Math.max(Date.now(), new Date(first.at).getTime()) + 30_000)
  // (judged once: the second tick asks the model nothing)
  expect(prepAsked).toHaveLength(4)
  const [hy, gr] = await Promise.all([agenda(HY), agenda(GR)])
  for (const a of [hy, gr]) {
    expect(a.trips.map((t) => t.topic).sort()).toEqual(['납품 준비', '발표 준비', '출장 준비'].sort())
    for (const t of a.trips) expect(t.source).toMatchObject({ kind: 'project', url: `/projects/${PRJ}` })
  }
  const by = (title) => hy.trips.find((t) => t.title === title)
  expect(by(TRIP)).toMatchObject({ line: '준비할 것: 숙소 · 교통편', askLabel: '숙소 알아봐 줘' })
  expect(by(DELIVERY)).toMatchObject({ line: '준비할 것: 출하 서류 · 운송 예약 · 검수 일정 확인', askLabel: '운송 예약 알아봐 줘' })
  expect(by(TALK)).toMatchObject({ line: '준비할 것: 발표 자료 · 리허설', askLabel: '' })
  CARDS = { trip: by(TRIP).id, delivery: by(DELIVERY).id, talk: by(TALK).id }
  ITEM = CARDS.trip
  const notices = await S.q(`select user_id::text as u, title from notifications where tenant_id=$1 and type='agenda_trip'`, [TENANT]).catch(() => [])
  expect(new Set(notices.map((x) => x.u))).toEqual(new Set([HY.id, GR.id]))
  expect(new Set(notices.map((x) => x.title.split(' · ')[0]))).toEqual(new Set(['출장 준비', '납품 준비', '발표 준비']))
  const p = await open(browser, DESK, HY)
  await home(p)
  const card = (id) => p.locator(`[data-test="trip-card"][data-id="${id}"]`)
  await expect(card(CARDS.trip).locator('[data-test="trip-topic"]')).toHaveText('출장 준비')
  await expect(card(CARDS.trip).locator('[data-test="trip-head"]')).toContainText(TRIP)
  await expect(card(CARDS.trip).locator('[data-test="trip-ask"]')).toHaveText('숙소 알아봐 줘')
  await expect(card(CARDS.delivery).locator('[data-test="trip-topic"]')).toHaveText('납품 준비')
  await expect(card(CARDS.delivery).locator('[data-test="trip-line"]')).toHaveText('준비할 것: 출하 서류 · 운송 예약 · 검수 일정 확인')
  await expect(card(CARDS.delivery).locator('[data-test="trip-ask"]')).toHaveText('운송 예약 알아봐 줘')
  await expect(card(CARDS.talk).locator('[data-test="trip-topic"]')).toHaveText('발표 준비')
  await expect(card(CARDS.talk).locator('[data-test="trip-ask"]')).toHaveCount(0)
  await expect(card(CARDS.talk).locator('[data-test="trip-done"]')).toBeVisible()
  await expect(card(CARDS.trip).locator('[data-test="trip-source"]')).toContainText('프로젝트 마일스톤')
  // the notices on Home: one 「준비」 mark for every kind — a delivery's notice never says 출장
  const marks = p.locator('[data-test="notice-card"].agenda_trip .verb')
  await expect(marks.first()).toBeAttached()
  expect(new Set(await marks.allTextContents())).toEqual(new Set(['준비']))
  await expect(p.locator('[data-test="notice-card"].agenda_trip').filter({ hasText: DELIVERY }).first()).not.toContainText('출장')
  await shot(p, 'real-03-home-1280')
  await card(CARDS.delivery).scrollIntoViewIfNeeded()
  await shot(p, 'real-03-home-delivery-1280')
  await card(CARDS.trip).locator('[data-test="trip-source"]').click()
  await expect(p).toHaveURL(new RegExp(`/projects/${PRJ}$`))
  expect(p.errors).toEqual([])
  await p.context().close()
})

// ---------- F-MTR-04: 「숙소 알아봐 줘」 — what to find, with common sense, no choice of mine ----------
test('F-MTR-04 출장 카드 「숙소 알아봐 줘」 → 대역 숙소 페이지를 읽기만, 조회 자료에 찾을 것(상식 조건) · 끝날 → 「알아본 결과 · 열기」 (PC 1280)', async ({ browser }) => {
  test.skip(!ITEM, 'F-MTR-03 first')
  const p = await open(browser, DESK, HY)
  await home(p)
  const card = p.locator(`[data-test="trip-card"][data-id="${ITEM}"]`)
  await card.locator('[data-test="trip-ask"]').click()
  await expect(card.locator('[data-test="trip-run"]')).toHaveAttribute('data-status', /running|done/)
  await expect(card.locator('[data-test="trip-result"]')).toBeVisible({ timeout: 150_000 })
  expect(look.bad).toBe('')
  expect(look.opened).toEqual(['stay'])
  expect(look.goals).toHaveLength(1)
  expect(look.goals[0]).toContain(`"${STAY_LOOK}"`)
  expect(look.goals[0]).not.toMatch(/"preferences"|lodging_preference/)
  expect(look.goals[0]).toContain(`"end_date": "${END}"`)
  const tasks = await S.q(`select m.content from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.kind='task'`, [HY.id])
  expect(tasks.map((x) => x.content.lookOnly)).toEqual([true])
  await shot(p, 'real-04-card-result-1280')
  await card.locator('[data-test="trip-result"]').click()
  await expect(p.getByText('역 근처 숙소를 먼저 골랐어요', { exact: false }).last()).toBeVisible({ timeout: 20000 })
  await shot(p, 'real-04-look-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

// ---------- F-MTR-05: the member's phone ----------
test('F-MTR-05 휴대폰 390(밤): 윤가람의 자기 카드(출장 · 납품 · 발표) · 프로젝트 패널, 옆으로 밀리지 않음', async ({ browser }) => {
  test.skip(!ITEM, 'F-MTR-03 first')
  const p = await open(browser, PHONE, GR, { theme: 'dark' })
  await home(p, true)
  const card = p.locator(`[data-test="trip-card"][data-id="${ITEM}"]`)
  await expect(card.locator('[data-test="trip-ask"]')).toHaveText('숙소 알아봐 줘')
  await expect(card.locator('[data-test="trip-skip"]')).toBeVisible()
  await expect(p.locator(`[data-test="trip-card"][data-id="${CARDS.delivery}"] [data-test="trip-topic"]`)).toHaveText('납품 준비')
  await expect(p.locator(`[data-test="trip-card"][data-id="${CARDS.talk}"] [data-test="trip-topic"]`)).toHaveText('발표 준비')
  await noSideScroll(p)
  await shot(p, 'real-05-home-dark-390')
  await p.goto(`/projects/${PRJ}`)
  const g = await milestones(p)
  await expect(row(g, DELIVERY).locator('em.due')).toHaveText('마감')
  await expect(row(g, TRIP)).toHaveAttribute('data-editable', '0')
  await noSideScroll(p)
  await shot(p, 'real-05-project-dark-390')
  expect(p.errors).toEqual([])
  await p.context().close()
})

// ---------- F-MTR-06: done — everyone's reminders end ----------
test('F-MTR-06 출장을 「완료 · 모두의 알림 종료」 → 그 카드만 사라지고(납품 · 발표는 남음) 7일 전에도 알림 0건 (PC 1280 · 390)', async ({ browser }) => {
  test.skip(!ITEM, 'F-MTR-03 first')
  const p = await open(browser, DESK, HY)
  await p.goto(`/projects/${PRJ}`)
  const g = await milestones(p)
  await row(g, TRIP).locator('[data-test="milestone-go"]').click()
  await expect(row(g, TRIP).locator('[data-test="milestone-edit-kind"]')).toHaveValue('event')
  await row(g, TRIP).locator('[data-test="milestone-done"]').check()
  await row(g, TRIP).locator('[data-test="milestone-edit-save"]').click()
  await expect(row(g, TRIP).locator('em.due')).toHaveText('완료')
  await expect(p.getByTestId('milestone-change-text').last()).toContainText('마일스톤을 완료했어요')
  await shot(p, 'real-06-complete-1280')
  // gone at once for both (the reminders read the project's list as it is now), and nothing goes out at D-7
  for (const who of [HY, GR]) expect((await agenda(who)).trips.map((t) => t.topic).sort()).toEqual(['납품 준비', '발표 준비'].sort())
  const sent = (await tick(new Date(`${D(5)}T09:00:30+09:00`))).filter((x) => x.item === ITEM)
  expect(sent).toEqual([])
  const [{ n }] = await S.q(`select count(*)::int as n from pro_agenda_reminders r join pro_agenda_items i on i.id=r.item_id
                             where i.id=$1 and r.sent_at is null and r.cancelled_at is null`, [ITEM])
  expect(n).toBe(0)
  await home(p)
  await expect(p.locator(`[data-test="trip-card"][data-id="${ITEM}"]`)).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
  const m = await open(browser, PHONE, HY)
  await m.goto(`/projects/${PRJ}`)
  const mg = await milestones(m)
  await expect(row(mg, TRIP).locator('em.due')).toHaveText('완료')
  await noSideScroll(m)
  await shot(m, 'real-06-complete-390')
  expect(m.errors).toEqual([])
  await m.context().close()
})

// ---------- F-MTR-07: who is reminded is who may open the room ----------
test('F-MTR-07 받는 사람은 방을 여는 규칙과 같다 — 주인 · 수락한 팀원 · 초대만 받은 사람 · 팀에서 빠진 참여자', async () => {
  const HS = await person(`pro-rt-${TENANT}-c@uengine.org`, '한서윤')
  const MT = await person(`pro-rt-${TENANT}-d@uengine.org`, '문태오')
  extra.push(HS, MT)
  await S.api(HY.token, `/threads/${PRJ}/members`, { method: 'POST', body: { userIds: [HS.id, MT.id] } })
  await S.api(MT.token, `/threads/${PRJ}/members/answer`, { method: 'POST', body: { choice: 'accept' } })
  // the view's people for this project (any of its open milestones — the deadline is still there after F-MTR-06), and who opens the room
  const reminded = async () => new Set((await S.q('select people::text[] as p from pro_current_milestones where project_id=$1', [PRJ])).flatMap((r) => r.p))
  const opens = (who) => S.api(who.token, `/threads/${PRJ}/milestones`).then(() => true, () => false)
  const compare = async (want) => {
    const ppl = await reminded()
    for (const [who, yes] of want) {
      expect(ppl.has(who.id), `${who.name} reminded`).toBe(yes)
      expect(await opens(who), `${who.name} opens the room`).toBe(yes)
    }
  }
  await compare([[HY, true], [GR, true], [HS, false], [MT, true]])
  // an administrator takes 문태오 off the team: off the room and off the reminders alike
  await S.q(`insert into pro_team_removed(tenant_id,user_id,removed_by) values ($1,$2,$3) on conflict (tenant_id,user_id) do update set removed_at=now()`, [TENANT, MT.id, HY.id])
  await S.q('delete from pro_team_members where tenant_id=$1 and user_id=$2', [TENANT, MT.id])
  await compare([[HY, true], [GR, true], [HS, false], [MT, false]])
})
