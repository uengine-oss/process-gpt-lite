// 프로젝트 마일스톤 — 프로젝트 패널의 「마일스톤」: 대화와 프로젝트를 시작한 메일에서 AI 가 고른 주요 날짜 · 마감을 날짜순으로 (스펙
// openspec/specs/project-room 「프로젝트 마일스톤」 — change openspec/changes/project-milestones, 서버 lib/projectMilestones.js, 화면
// ProjectMilestones.vue). 2026-12-06 요청: 「그것들도 마일스톤이라고 해서 그 해당 날짜가 이렇게 딱딱딱 같이 표시 될 필요가 있어. 프로젝트 원칙, 사람,
// 산출물 이렇게 나오는 그쪽 패널에」.
//   F-PMS-01 메일에서 시작한 프로젝트(「프로젝트로 시작」 → 만들기): 패널의 「원칙」 아래 · 「사람」 위에 「마일스톤 3」 — 날짜순, 「12. 18.(금)」 꼴,
//            기간의 끝날, 「마감」 표시, D-N 뱃지(곧은 강조), 방에는 「마일스톤을 채웠어요」 칩 (PC 1280 · 밝은)
//   F-PMS-02 근거로 가기: 메일에서 온 날짜를 누르면 열리는 「말한 곳 보기」로 그 메일 시트가 열린다(2026-12-07 — 줄을 누르면 고치기가 열린다)
//   F-PMS-03 「+ 더하기」: 날짜와 무엇의 날짜 → 「넣기」 → 날짜순 자리에, 사람이 넣은 것은 고정
//   F-PMS-04 ✕ 빼기 → 「마일스톤에서 뺐어요 · 되돌리기」 → 되돌리면 돌아온다
//   F-PMS-05 말로 더하기: 「… 마일스톤에 넣어 줘」 → 방 판정 「마일스톤」 → 에이전트 없이 칩 「마일스톤에 넣었어요: …」 → 패널에 생김, 「마일스톤 보기」는
//            접힌 목록을 펼치고 패널을 밝힘, 그 날짜를 누르면 말한 메시지로(?m=, 빛남), 칩의 「되돌리기」로 빠짐
//   F-PMS-06 지난 일정은 접혀 「지난 일정 N개 보기」, 앞으로의 것은 4개까지와 「N개 더 보기」 · 오늘 · 진행 중 · 내일 · D-N · 지남 · 「접기」
//   F-PMS-07 휴대폰 390(밝은): 산출물 상자 안 「원칙」 아래에 마일스톤, 옆으로 밀리지 않음, 날짜를 누르면 상자가 닫히고 그 메시지로
//   F-PMS-08 휴대폰 390(밤 테마): 같은 목록이 밤 색으로, 글이 배경보다 또렷함
//   F-PMS-09 PC 밤 테마: 패널의 마일스톤, 글이 배경보다 또렷함
//   F-PMS-10 목록이 없는 기존 프로젝트: 여러 번 열어도 모델 0번 · 「찾고 있어요」 없이 빈 말이 바로 → 주인이 한마디 한 뒤 채워지면 그대로 나타남
//            (2027-01-01 change goals-show-stored 로 바뀜 — 전에는 처음 열 때 찾기 시작했다)
// 자기 스택(lib/localStack.js: 회사 milestones-ui 의 BFF + Vite, 8790 · 5190 부터 빈 포트)을 띄우고 지운다. 가짜 판정 서버 · 모델 · deepagents 는 이 파일이
// 빈 포트에 띄운다 — 실제 모델 · 에이전트 · 공용 판정 서버는 부르지 않는다. 지어낸 사람 · 메일: 정하윤, 교육운영팀 박서준.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run project-milestones -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-milestones.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { dayLabel } from '../../../src/milestones.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/project-room/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'milestones-ui'
const PORTS = [Number(process.env.RT_API_FROM) || 8790, Number(process.env.RT_WEB_FROM) || 5190]
const PROMPTS = Object.fromEntries(['fill', 'update', 'say'].map((k) => [k, fs.readFileSync(path.join(REPO, 'skills/project-milestones/prompts', `${k}.md`), 'utf8').trim()]))

// ---- days as the company counts them (Asia/Seoul) ----
const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const D = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
const ko = (day) => { const [, m, d] = day.split('-').map(Number); return `${m}월 ${d}일` }
const lab = (day) => dayLabel(day, { today: TODAY })

// ---- the fake judge, model and deepagents ----
const judge = { room: [], calls: [] }
const llm = { fill: [], update: [], say: [], drafts: [] }
const script = { fill: [], update: [], say: [], draft: null, delay: { fill: 0 } }
const agentCalls = []
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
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
      if (k === 'fill' && script.delay.fill) await sleep(script.delay.fill)
      return { content: JSON.stringify(script[k].shift() || { add: [], change: [], remove: [], work: false, none: true }) }
    }
  }
  if (sys.includes('what you understood and how the work will go')) return { content: JSON.stringify({ understood: '말씀을 이 프로젝트에 맞게 처리할게요.', steps: ['읽기', '처리'], tier: 'light', certainty: 'sure', memory: false, dates: false }) }
  if (sys.startsWith('너는 채팅에서 하던 이야기를')) { llm.drafts.push(user); return { content: JSON.stringify(script.draft || {}) } }
  if (b.tools) return { content: 'DELEGATE' }
  return { content: b.response_format ? '{}' : 'OK' }
}
let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let S, HY

test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const judgePort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (!req.url.startsWith('/judge')) { res.writeHead(404); return res.end() }
    const keys = (b.options || []).map((o) => o.key)
    const room = keys.includes('set_rule')
    judge.calls.push({ ...b, room })
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ probabilities: (room && judge.room.shift()) || { [keys.at(-1) || 'other']: 1 }, model: 'fake' }))
  }))
  const llmPort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    const r = await answerLlm(b)
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(r.body || { choices: [{ message: { role: 'assistant', content: r.content }, finish_reason: 'stop' }] }))
  }))
  const agentPort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    agentCalls.push(b)
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    if (b.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: b.conversation_id })}\n\n`)
    await sleep(200)
    res.write(`data: ${JSON.stringify({ type: 'done', content: '확인했어요.' })}\n\n`)
    res.end()
  }))
  S = await startStack({ tenant: TENANT, apiFrom: PORTS[0], webFrom: PORTS[1], env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE,
    PRO_JUDGE_URL: `http://127.0.0.1:${judgePort}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_TZ: 'Asia/Seoul',
  } })
  HY = await S.person(`pro-rt-pms-${TENANT}-a@uengine.org`, '정하윤')
  await S.join(HY)
  await S.api(HY.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  // (a fresh stack compiles the app the first time: warmed once, so the tests' own waits measure the app)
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
      for (const t of ['pro_threads', 'pro_actions', 'pro_mail_accounts', 'pro_demo_mail', 'pro_followups']) await S.q(`delete from ${t} where user_id=$1`, [HY.id]).catch(() => {})
    }
    await S.stop()
  }
})

// ---- the person's mail, rooms, the page ----
const SENDER = '박서준 <seojun@training-office.example>'
const SUBJECT = '사내 교육 1차 일정 안내'
async function mailOf() {
  await S.q(`insert into pro_mail_accounts(user_id, provider, address) values ($1,'demo',$2) on conflict (user_id) do update set provider='demo', address=$2`, [HY.id, HY.email])
  const mailId = `demo-pms-${Date.now().toString(36)}`
  await S.q('insert into pro_demo_mail(user_id, mail_id, sender, subject, body) values ($1,$2,$3,$4,$5)', [HY.id, mailId, SENDER, SUBJECT,
    `정하윤 님, 안녕하세요. 교육운영팀 박서준입니다.\n사전 설문은 ${ko(D(3))}까지 부탁드립니다.\n교육 자료 초안은 ${ko(D(10))}까지 보내 주세요.\n사내 교육 1차는 ${ko(D(20))}부터 3일간 진행합니다.\n\n박서준 드림`])
  const [a] = await S.q(`insert into pro_actions(user_id, verb, text, prompt, source) values ($1,'Review',$2,$3,$4) returning *`,
    [HY.id, '사내 교육 1차 일정 확인', '교육 일정을 확인해 주세요.', { mail_id: mailId, from: SENDER, subject: SUBJECT }])
  return a
}
async function room(title, { said = [], items = null } = {}) {
  const [{ id }] = await S.q(`with t as (insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning id, kind) insert into pro_projects(id,kind,tenant_id) select id, kind, $3 from t returning id`, [HY.id, title, TENANT])
  const ids = []
  for (const [role, text] of said) ids.push((await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,$2,'text',$3) returning id`, [id, role, { text }]))[0].id)
  if (items) {
    const list = items.map((it, i) => ({ id: (0xa0000000 + i).toString(16), kind: 'event', by: 'assistant', at: new Date().toISOString(), ...it, ...(it.from === 'm' ? { from: { messageId: ids[0], text: said[0][1] } } : {}) }))
    await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'system','note',$2)`, [id, { projectMilestones: { v: 1, items: list, editedBy: 'assistant', updatedAt: new Date().toISOString() } }])
  }
  return { id, ids }
}
// (read from its table, not through the page's answer)
const listOf = async (id) => ({ items: await S.q(`select m.title, to_char(m.starts_on, 'YYYY-MM-DD') as date, to_char(m.ends_on, 'YYYY-MM-DD') as end, m.kind, m.pinned, m.created_by_kind as by from pro_project_milestones m where m.project_id=$1 and m.removed_at is null order by m.starts_on`, [id]) })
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
// the milestones: in the right column's list where the page has room, else in the pile's box by the composer (opened)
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
// the pile's box put away (Esc) before the room under it is used
async function closeBox(p) { if ((await p.locator('[data-test="pile"][aria-expanded="true"]').count())) { await p.keyboard.press('Escape'); await expect(p.locator('[data-test="pile-box"]')).toHaveCount(0) } }
const rows = (g) => g.locator('[data-test="milestone-row"]')
const row = (g, title) => rows(g).filter({ has: g.page().locator('[data-test="milestone-title"]', { hasText: title }) })
// WCAG 2 contrast: the text's colour against the average of the row's pixels (mostly its background)
const lum = (c) => { const l = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] }
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
async function inkOn(p, loc) {
  const ink = (await loc.evaluate((e) => getComputedStyle(e).color)).match(/\d+(\.\d+)?/g).slice(0, 3).map(Number)
  const box = await loc.evaluate((e) => { const r = e.closest('[data-test="milestone-row"]').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } })
  const png = await p.screenshot({ clip: box })
  const probe = await p.context().newPage()
  try {
    const bg = await probe.evaluate(async (b64) => {
      const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode()
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
      const x = c.getContext('2d'); x.drawImage(img, 0, 0)
      const d = x.getImageData(0, 0, c.width, c.height).data
      const s = [0, 0, 0]
      for (let k = 0; k < d.length; k += 4) { s[0] += d[k]; s[1] += d[k + 1]; s[2] += d[k + 2] }
      return s.map((v) => v / (d.length / 4))
    }, png.toString('base64'))
    return contrast(ink, bg)
  } finally { await probe.close() }
}

// ---------- F-PMS-01 ~ 05: one project made from a mail ----------
let PRJ = null, CARD = null
test('F-PMS-01 메일에서 시작한 프로젝트: 패널의 원칙 아래 · 사람 위에 「마일스톤 3」 — 날짜순 · 「12. 18.(금)」 · 기간 · 마감 · D-N, 방에는 「마일스톤을 채웠어요」 칩', async ({ browser }) => {
  CARD = await mailOf()
  script.draft = { title: '사내 교육 1차 준비', intent: '사내 교육 1차의 자료와 운영을 준비한다', background: '교육 일정 안내 메일에서 시작했어요', deliverables: ['교육 자료'] }
  const o = await S.api(HY.token, `/actions/${CARD.id}/project-offer`, { method: 'POST' })
  script.fill.push({ milestones: [
    { title: '사내 교육 1차', date: D(20), end: D(22), kind: 'event', from: 'mail', confidence: 0.92 },
    { title: '교육 자료 초안 마감', date: D(10), kind: 'due', from: 'mail', confidence: 0.9 },
    { title: '사전 설문 마감', date: D(3), kind: 'due', from: 'mail', confidence: 0.88 },
  ] })
  const made = await S.api(HY.token, `/project-offers/${o.offer.id}/make`, { method: 'POST', body: {} })
  PRJ = made.project.id
  await expect.poll(async () => (await listOf(PRJ))?.items?.length || 0, { timeout: 20000 }).toBe(3)
  expect(llm.fill.at(-1)).toContain(`교육 자료 초안은 ${ko(D(10))}까지 보내 주세요.`)
  const p = await open(browser, DESK)
  await p.goto(`/projects/${PRJ}`)
  const g = await milestones(p)
  await expect(g.locator('[data-test="milestones-count"]')).toHaveText('3')
  // between the principles and the people — in the right column's list, or in the pile's box (no files yet: 「원칙 · 사람」)
  // (the principles' card comes when the plan has loaded — a moment after the box)
  await expect.poll(() => p.evaluate(() => {
    const ms = document.querySelector('[data-test="project-milestones"]')
    const box = ms?.closest('[data-testid="artifact-list"], [data-test="pile-box"]')
    const plan = box?.querySelector('[data-testid="artifact-plan-intent"], [data-test="pile-plan-intent"]')
    const people = box?.querySelector('[data-test="project-members"]')
    const before = (a, b) => !!(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING))
    return { planFirst: before(plan, ms), peopleAfter: before(ms, people) }
  }), { timeout: 15000 }).toEqual({ planFirst: true, peopleAfter: true })
  // date order, the day as the other columns write it, the span's last day, 「마감」, the badge
  await expect(rows(g).locator('[data-test="milestone-title"]')).toHaveText(['사전 설문 마감', '교육 자료 초안 마감', '사내 교육 1차'])
  await expect(rows(g).locator('[data-test="milestone-day"]')).toHaveText([lab(D(3)), lab(D(10)), lab(D(20))])
  await expect(row(g, '사내 교육 1차')).toContainText(`~ ${Number(D(22).slice(8))}.(`)
  await expect(row(g, '사전 설문 마감').locator('.due')).toHaveText('마감')
  await expect(row(g, '사내 교육 1차').locator('.due')).toHaveCount(0)
  await expect(rows(g).locator('[data-test="milestone-badge"]')).toHaveText(['D-3', 'D-10', 'D-20'])
  await expect(row(g, '사전 설문 마감')).toHaveAttribute('data-status', 'soon')
  await expect(row(g, '교육 자료 초안 마감')).toHaveAttribute('data-status', 'later')
  // the room: the chip
  const chip = p.getByTestId('milestone-change').first()
  await expect(chip.getByTestId('milestone-change-text')).toHaveText(`마일스톤을 채웠어요: ${lab(D(3))} 사전 설문 마감 외 2개`)
  await shot(p, 'f-pms-01-panel')
  expect(p.errors).toEqual([])
})

test('F-PMS-02 근거로 가기: 메일에서 온 날짜를 누르면 그 메일이 열린다', async ({ browser }) => {
  test.skip(!PRJ, 'F-PMS-01 first')
  const p = await open(browser, DESK)
  await p.goto(`/projects/${PRJ}`)
  const g = await milestones(p)
  const go = row(g, '교육 자료 초안 마감').locator('[data-test="milestone-go"]')
  await expect(go).toHaveAttribute('title', '받은 메일에서')
  await go.click()
  // (2026-12-07 milestone-end-date-edit: the row opens under itself — 「말한 곳 보기」 there)
  await row(g, '교육 자료 초안 마감').locator('[data-test="milestone-where"]').click()
  const sheet = p.locator('[data-test="mail-sheet"]')
  await expect(sheet).toBeVisible({ timeout: 15000 })
  await expect(sheet).toContainText(SUBJECT)
  await shot(p, 'f-pms-02-mail')
  expect(p.errors).toEqual([])
})

test('F-PMS-03 「+ 더하기」: 날짜와 무엇의 날짜 → 넣기 → 날짜순 자리에, 사람이 넣은 것은 고정', async ({ browser }) => {
  test.skip(!PRJ, 'F-PMS-01 first')
  const p = await open(browser, DESK)
  await p.goto(`/projects/${PRJ}`)
  const g = await milestones(p)
  await g.locator('[data-test="milestone-add-btn"]').click()
  const form = g.locator('[data-test="milestone-add-form"]')
  await expect(form).toBeVisible()
  await expect(form.locator('[data-test="milestone-add-date"]')).toHaveValue(TODAY)
  await expect(form.locator('[data-test="milestone-add-save"]')).toBeDisabled()
  await form.locator('[data-test="milestone-add-date"]').fill(D(6))
  await form.locator('[data-test="milestone-add-title"]').fill('강사 섭외 확정')
  await shot(p, 'f-pms-03-add-form')
  await form.locator('[data-test="milestone-add-save"]').click()
  await expect(form).toHaveCount(0)
  await expect(g.locator('[data-test="milestones-count"]')).toHaveText('4')
  await expect(rows(g).locator('[data-test="milestone-title"]')).toHaveText(['사전 설문 마감', '강사 섭외 확정', '교육 자료 초안 마감', '사내 교육 1차'])
  await expect(row(g, '강사 섭외 확정').locator('[data-test="milestone-go"]')).toHaveAttribute('title', '직접 넣은 날짜')
  const it = (await listOf(PRJ)).items.find((x) => x.title === '강사 섭외 확정')
  expect([it.date, it.pinned, it.by]).toEqual([D(6), true, 'person'])
  expect(p.errors).toEqual([])
})

test('F-PMS-04 ✕ 빼기 → 「마일스톤에서 뺐어요 · 되돌리기」 → 되돌리면 돌아온다', async ({ browser }) => {
  test.skip(!PRJ, 'F-PMS-01 first')
  const p = await open(browser, DESK)
  await p.goto(`/projects/${PRJ}`)
  const g = await milestones(p)
  await row(g, '강사 섭외 확정').locator('[data-test="milestone-remove"]').click()
  await expect(row(g, '강사 섭외 확정')).toHaveCount(0)
  const line = g.locator('[data-test="milestone-undo-line"]')
  await expect(line).toContainText('마일스톤에서 뺐어요')
  await shot(p, 'f-pms-04-removed')
  await line.locator('[data-test="milestone-undo"]').click()
  await expect(row(g, '강사 섭외 확정')).toHaveCount(1)
  await expect(line).toHaveCount(0)
  await expect.poll(async () => (await listOf(PRJ)).items.some((x) => x.title === '강사 섭외 확정')).toBe(true)
  expect(p.errors).toEqual([])
})

test('F-PMS-05 말로 더하기: 방 판정 「마일스톤」 → 에이전트 없이 칩 → 패널에 생김 · 「마일스톤 보기」 · 그 날짜를 누르면 말한 메시지로 · 칩 되돌리기', async ({ browser }) => {
  test.skip(!PRJ, 'F-PMS-01 first')
  const p = await open(browser, DESK)
  await p.goto(`/projects/${PRJ}`)
  const g = await milestones(p)
  await expect(rows(g)).toHaveCount(4)
  const a0 = agentCalls.length
  const SAID = `최종 결과 보고는 ${ko(D(30))}이에요. 마일스톤에 넣어 줘`
  judge.room.push({ set_rule: 0.02, plan: 0.03, milestone: 0.92, other: 0.03 })
  script.say.push({ add: [{ title: '최종 결과 보고', date: D(30), end: null, kind: 'event' }], change: [], remove: [], work: false, none: false })
  await send(p, SAID)
  const chip = p.getByTestId('milestone-change').last()
  await expect(chip.getByTestId('milestone-change-text')).toHaveText(`마일스톤에 넣었어요: ${lab(D(30))} 최종 결과 보고`, { timeout: 20000 })
  expect(judge.calls.filter((c) => c.room).at(-1).options.map((o) => o.key)).toContain('milestone')
  expect(llm.say.at(-1)).toContain(SAID)
  // the panel hears it: five now — four shown and 「1개 더 보기」
  await expect(g.locator('[data-test="milestones-count"]')).toHaveText('5')
  await expect(g.locator('[data-test="milestone-more"]')).toHaveText('1개 더 보기')
  // 「마일스톤 보기」 (the box put away first, as one reads the room): the panel comes up again, its list unfolded and lit
  await closeBox(p)
  await chip.getByTestId('milestone-change-open').click()
  await expect(g).toBeVisible()
  await expect(g).toHaveClass(/lit/)
  await expect(row(g, '최종 결과 보고')).toHaveCount(1)
  await expect(g.locator('[data-test="milestone-fold"]')).toBeVisible()
  await shot(p, 'f-pms-05-said')
  expect(agentCalls.length, '에이전트에게 가지 않았다').toBe(a0)
  // pressed: the message it was said in, brought up and lit
  const said = (await S.q(`select id from pro_messages where thread_id=$1 and role='user' and content->>'text' = $2 order by created_at desc limit 1`, [PRJ, SAID]))[0].id
  await row(g, '최종 결과 보고').locator('[data-test="milestone-go"]').click()
  await row(g, '최종 결과 보고').locator('[data-test="milestone-where"]').click()
  await expect(p).toHaveURL(new RegExp(`m=${said}`))
  await expect(p.locator(`[data-id="${said}"]`)).toHaveClass(/lit/)
  // the chip's 「되돌리기」: out again (the panel looked at again — the pile's box puts itself away when a row is pressed)
  await chip.getByTestId('milestone-change-undo').click()
  await expect(chip.getByTestId('milestone-change-undone')).toHaveText('되돌렸어요')
  const g2 = await milestones(p)
  await expect(g2.locator('[data-test="milestones-count"]')).toHaveText('4')
  await expect(row(g2, '최종 결과 보고')).toHaveCount(0)
  expect(p.errors).toEqual([])
})

// ---------- F-PMS-06 ~ 09: where each stands, phone, night ----------
let WIDE = null
const SPREAD = () => [
  { title: '착수 회의', date: D(-10) },
  { title: '요구 사항 확정', date: D(-3), kind: 'due' },
  { title: '현장 점검', date: D(-1), end: D(1), from: 'm' },
  { title: '중간 보고', date: D(0) },
  { title: '설계 검토', date: D(1), kind: 'due' },
  { title: '시범 운영', date: D(5) },
  { title: '교육 자료 배포', date: D(12), kind: 'due' },
  { title: '최종 보고', date: D(40) },
]
test('F-PMS-06 지난 일정은 접혀 「지난 일정 2개 보기」, 앞으로의 것은 4개와 「2개 더 보기」 · 진행 중 · 오늘 · 내일 · D-5 · 지남 · 접기', async ({ browser }) => {
  WIDE = await room('하반기 시스템 도입', { said: [['user', '현장 점검은 어제부터 사흘 동안 해요.'], ['agent', '네, 점검표를 준비할게요.']], items: SPREAD() })
  const p = await open(browser, DESK)
  await p.goto(`/projects/${WIDE.id}`)
  const g = await milestones(p)
  await expect(g.locator('[data-test="milestones-count"]')).toHaveText('8')
  await expect(g.locator('[data-test="milestone-past"]')).toHaveText('지난 일정 2개 보기')
  await expect(rows(g).locator('[data-test="milestone-title"]')).toHaveText(['현장 점검', '중간 보고', '설계 검토', '시범 운영'])
  await expect(rows(g).locator('[data-test="milestone-badge"]')).toHaveText(['진행 중', '오늘', '내일', 'D-5'])
  await expect(row(g, '중간 보고')).toHaveAttribute('data-status', 'today')
  await expect(row(g, '설계 검토')).toHaveAttribute('data-status', 'soon')
  await expect(g.locator('[data-test="milestone-more"]')).toHaveText('2개 더 보기')
  await shot(p, 'f-pms-06-folded')
  await g.locator('[data-test="milestone-past"]').click()
  await expect(rows(g)).toHaveCount(8)
  await expect(rows(g).first().locator('[data-test="milestone-badge"]')).toHaveText('지남')
  await expect(rows(g).first()).toHaveAttribute('data-status', 'past')
  await expect(row(g, '최종 보고')).toHaveAttribute('data-status', 'later')
  await shot(p, 'f-pms-06-open')
  await g.locator('[data-test="milestone-fold"]').click()
  await expect(rows(g)).toHaveCount(4)
  expect(p.errors).toEqual([])
})

for (const theme of ['light', 'dark']) {
  test(`F-PMS-0${theme === 'light' ? 7 : 8} 휴대폰 390(${theme === 'light' ? '밝은' : '밤'} 테마): 산출물 상자 안 원칙 아래에 마일스톤 · 옆으로 밀리지 않음${theme === 'light' ? ' · 누르면 상자가 닫히고 그 메시지로' : ' · 글이 또렷함'}`, async ({ browser }) => {
    test.skip(!WIDE, 'F-PMS-06 first')
    const p = await open(browser, PHONE, { theme })
    await p.goto(`/projects/${WIDE.id}`)
    const g = await milestones(p)
    await expect(g).toHaveAttribute('data-place', 'pile')
    await expect(rows(g)).toHaveCount(4)
    await noSideScroll(p)
    const vw = p.viewportSize().width
    for (const b of await rows(g).evaluateAll((els) => els.map((e) => { const r = e.getBoundingClientRect(); return [r.left, r.right] }))) {
      expect(b[0]).toBeGreaterThanOrEqual(-0.5)
      expect(b[1]).toBeLessThanOrEqual(vw + 0.5)
    }
    expect(await inkOn(p, row(g, '중간 보고').locator('[data-test="milestone-title"]'))).toBeGreaterThan(4.5)
    await shot(p, `f-pms-0${theme === 'light' ? 7 : 8}-phone${theme === 'dark' ? '-dark' : ''}`)
    if (theme === 'light') {
      await row(g, '현장 점검').locator('[data-test="milestone-go"]').click()
      await row(g, '현장 점검').locator('[data-test="milestone-where"]').click()
      await expect(p.locator('[data-test="pile-box"]')).toHaveCount(0)
      await expect(p.locator(`[data-id="${WIDE.ids[0]}"]`)).toHaveClass(/lit/)
    }
    expect(p.errors).toEqual([])
  })
}

test('F-PMS-09 PC 밤 테마: 패널의 마일스톤 — 글이 배경보다 또렷함', async ({ browser }) => {
  test.skip(!WIDE, 'F-PMS-06 first')
  const p = await open(browser, DESK, { theme: 'dark' })
  await p.goto(`/projects/${WIDE.id}`)
  const g = await milestones(p)
  await expect(rows(g)).toHaveCount(4)
  expect(await inkOn(p, row(g, '시범 운영').locator('[data-test="milestone-title"]'))).toBeGreaterThan(4.5)
  expect(await inkOn(p, row(g, '중간 보고').locator('[data-test="milestone-badge"]'))).toBeGreaterThan(3)
  await shot(p, 'f-pms-09-dark')
  expect(p.errors).toEqual([])
})

test('F-PMS-10 목록이 없는 기존 프로젝트: 열어도 모델을 부르지 않고 빈 말이 바로 → 다음 턴 뒤 채워지면 그대로 나타남', async ({ browser }) => {
  const r = await room('신제품 발표회', { said: [['user', `발표회는 ${ko(D(14))} 오후 2시예요. 초대장은 ${ko(D(7))}까지 보내야 해요.`], ['agent', '네, 초대장 초안을 준비할게요.']] })
  script.fill.push({ milestones: [
    { title: '신제품 발표회', date: D(14), kind: 'event', from: 'm1', confidence: 0.93 },
    { title: '초대장 발송 마감', date: D(7), kind: 'due', from: 'm1', confidence: 0.9 },
  ] })
  const f0 = llm.fill.length, p = await open(browser, DESK)
  for (let n = 0; n < 2; n++) {
    await p.goto(`/projects/${r.id}`)
    const g = await milestones(p)
    await expect(g.locator('[data-test="milestones-empty"]')).toHaveText('대화나 메일에 날짜가 나오면 여기에 모여요.')
    await expect(p.getByText('찾고 있어요')).toHaveCount(0)
  }
  await p.waitForTimeout(1500)
  expect([llm.fill.length, (await listOf(r.id)).items.length]).toEqual([f0, 0])
  await shot(p, 'f-pms-10-empty')
  await send(p, '초대장 문구를 정해 줘')
  const g = await milestones(p)
  await expect(rows(g).locator('[data-test="milestone-title"]')).toHaveText(['초대장 발송 마감', '신제품 발표회'], { timeout: 60000 })
  await expect(row(g, '신제품 발표회').locator('[data-test="milestone-go"]')).toHaveAttribute('title', '대화에서')
  expect(llm.fill.length).toBe(f0 + 1)
  await shot(p, 'f-pms-10-filled')
  expect(p.errors).toEqual([])
})
