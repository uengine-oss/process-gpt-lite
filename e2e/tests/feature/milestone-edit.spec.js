// 마일스톤 끝 날짜 · 고치기 · 누가 고치나 — 프로젝트 패널의 「마일스톤」(스펙 openspec/specs/project-room 「프로젝트 마일스톤」 — change
// openspec/changes/milestone-end-date-edit, 서버 lib/projectMilestones.js editItem · mayChange, 화면 ProjectMilestones.vue · Message.vue).
// 2026-12-07 휴대폰 녹화: 「일정 바꿀 수 있나 … 더하고 삭제는 되는데 변경은 없구나 … 아무나 막 변경하면 안되기 때문에」 · 「21일에서 23일까지 또 있거든 …
// 완료 날짜를 입력을 할 수가 없고」.
//   F-PME-01 「+ 더하기」에 끝 날짜(선택): 시작 ~ 끝을 고르면 줄에 「~ 23.(수)」, 방에 칩 「마일스톤에 넣었어요: … ~ …」 (PC 1280 · 밝은)
//   F-PME-02 줄을 누르면 고치기: 이름 · 시작 · 끝 → 「저장」 → 줄이 바뀌고 방에 칩 「마일스톤을 고쳤어요: … → …」 · 칩의 「되돌리기」로 돌아옴
//   F-PME-03 끝이 시작보다 앞이면 「저장」이 꺼지고 알림 · 고치기 안의 「지우기」 → 「마일스톤에서 뺐어요 · 되돌리기」
//   F-PME-04 함께하는 사람(PC): 「+ 더하기」로 자기 것을 넣고 고친다 · 주인의 것 · AI 의 것은 ✕ 없이, 누르면 「고칠 수 있는 사람은 주인과 넣은 사람이에요」와
//            「고쳐 달라고 말하기」 → 입력창에 주인에게 하는 말 · 주인의 칩에는 「되돌리기」가 없고 자기 칩에는 있음
//   F-PME-05 휴대폰 390(밝은, 녹화의 폭): 산출물 상자 안 더하기 — 시작 · 끝 두 칸이 옆으로 밀리지 않음 · 줄을 눌러 끝 날짜를 넣고 저장
//   F-PME-06 휴대폰 390(밤 테마): 함께하는 사람이 주인의 줄을 누른 모습 — 글이 배경보다 또렷함
//   F-PME-07 PC 밤 테마: 주인의 고치기 칸 — 글이 배경보다 또렷함
// 자기 스택(lib/localStack.js: 회사 milestone-edit-ui 의 BFF + Vite, 8790 · 5190 부터 빈 포트)을 띄우고 지운다. 가짜 판정 · 모델 · deepagents 를 빈 포트에
// 띄운다 — 실제 모델 · 에이전트 · 공용 판정 서버는 부르지 않는다. 지어낸 사람: 정하윤(주인) · 서하린(함께하는 사람).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run milestone-edit -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/milestone-edit.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { dayLabel, endLabel } from '../../../src/milestones.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/project-room/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'milestone-edit-ui'
const PORTS = [Number(process.env.RT_API_FROM) || 8790, Number(process.env.RT_WEB_FROM) || 5190]

const TODAY = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date())
const D = (n) => new Date(Date.parse(`${TODAY}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10)
const lab = (day) => dayLabel(day, { today: TODAY })
const span = (a, b) => (b ? `${lab(a)} ~ ${lab(b)}` : lab(a))

// ---- the fake judge, model and deepagents (nothing here asks them for the milestones — the panel needs no model) ----
const agentCalls = []
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '').trim()
  if (b.logprobs) {
    const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
    const pick = [...all.matchAll(/^([A-Z])\) /gm)].map((m) => m[1]).at(-1) || 'A'
    return { body: { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }] }] } }] } }
  }
  if (sys.includes('what you understood and how the work will go')) return { content: JSON.stringify({ understood: '말씀을 이 프로젝트에 맞게 처리할게요.', steps: ['읽기', '처리'], tier: 'light', certainty: 'sure', memory: false, dates: false }) }
  if (b.tools) return { content: 'DELEGATE' }
  // (the milestones' fill on a first open: nothing found)
  return { content: b.response_format ? JSON.stringify({ add: [], change: [], remove: [], work: false, none: true }) : 'OK' }
}
let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let S, HY, HR, PRJ

test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const judgePort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (!req.url.startsWith('/judge')) { res.writeHead(404); return res.end() }
    const keys = (b.options || []).map((o) => o.key)
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ probabilities: { [keys.at(-1) || 'other']: 1 }, model: 'fake' }))
  }))
  const llmPort = await listen(http.createServer(async (req, res) => {
    const r = answerLlm(await bodyOf(req))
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
  if (S.apiPort > 8799 || S.webPort > 5199) throw new Error(`no free port in 8790~8799 · 5190~5199 (got ${S.apiPort} · ${S.webPort})`)
  HY = await S.person(`pro-rt-pme-${TENANT}-owner@uengine.org`, '정하윤')
  HR = await S.person(`pro-rt-pme-${TENANT}-member@uengine.org`, '서하린')
  for (const p of [HY, HR]) { await S.join(p); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }) }
  // the project: its owner, one member in it, one milestone the AI found in the conversation (the owner's to change)
  const [{ id }] = await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning id`, [HY.id, '바이브 코딩 교육 준비'])
  PRJ = id
  const [{ id: said }] = await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'user','text',$2) returning id`, [PRJ, { text: `1차 교육은 ${D(11)}부터 3일간이에요.` }])
  await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'system','note',$2)`, [PRJ, { projectMilestones: { v: 1, editedBy: 'assistant', updatedAt: new Date().toISOString(), items: [
    { id: 'a0000001', title: '1차 바이브 코딩 교육', date: D(11), end: D(13), kind: 'event', by: 'assistant', from: { messageId: said, text: '1차 교육' }, at: new Date().toISOString() },
  ] } }])
  await S.q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [PRJ, HR.id, HY.id, TENANT])
  const w = await open(browser, HY, DESK)
  await w.goto('/chat', { timeout: 300_000 })
  await w.locator('[data-test="chat-composer"]').first().waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  await S.q('delete from pro_project_members where tenant_id=$1', [TENANT]).catch(() => {})
  for (const p of [HY, HR].filter(Boolean)) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [p.id]).catch(() => {})
    for (const t of ['pro_threads', 'pro_actions', 'pro_profile']) await S.q(`delete from ${t} where user_id=$1`, [p.id]).catch(() => {})
    await S.q(`delete from context_threads where tenant_id=$1 and (user_id=$2 or user_id like $3)`, [TENANT, p.id, `${p.id}/%`]).catch(() => {})
  }
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

const listOf = async () => (await S.q(`select content->'projectMilestones' as l from pro_messages where thread_id=$1 and kind='note' and content ? 'projectMilestones' order by created_at desc, id desc limit 1`, [PRJ]))[0]?.l || null
async function open(browser, who, opts, { theme = 'light' } = {}) {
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
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
const composer = (p) => p.locator('[data-test="chat-composer"] textarea').last()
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
const row = (g, title) => rows(g).filter({ has: g.page().locator('[data-test="milestone-title"]', { hasText: new RegExp(`^${title}$`) }) })
const chipOf = (p, text) => p.getByTestId('milestone-change').filter({ hasText: text }).last()
// WCAG 2 contrast: the text's colour against the average of the pixels of the box around it
const lum = (c) => { const l = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] }
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
async function inkOn(p, loc, around) {
  const ink = (await loc.evaluate((e) => getComputedStyle(e).color)).match(/\d+(\.\d+)?/g).slice(0, 3).map(Number)
  const box = await around.boundingBox()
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

// ---------- F-PME-01 ~ 03: the owner, on a computer ----------
test('F-PME-01 「+ 더하기」에 끝 날짜: 시작 ~ 끝 → 줄에 끝날 · 방에 칩', async ({ browser }) => {
  const p = await open(browser, HY, DESK)
  await p.goto(`/projects/${PRJ}`)
  const g = await milestones(p)
  await expect(g.locator('[data-test="milestones-count"]')).toHaveText('1')
  await g.locator('[data-test="milestone-add-btn"]').click()
  const form = g.locator('[data-test="milestone-add-form"]')
  await expect(form.locator('[data-test="milestone-add-date"]')).toHaveValue(TODAY)
  await expect(form.locator('[data-test="milestone-add-end"]')).toHaveValue('')
  await form.locator('[data-test="milestone-add-date"]').fill(D(14))
  await form.locator('[data-test="milestone-add-end"]').fill(D(16))
  await form.locator('[data-test="milestone-add-title"]').fill('2차')
  await shot(p, 'f-pme-01-add-end')
  await form.locator('[data-test="milestone-add-save"]').click()
  await expect(form).toHaveCount(0)
  await expect(row(g, '2차').locator('[data-test="milestone-end"]')).toHaveText(endLabel({ date: D(14), end: D(16) }, { today: TODAY }))
  const it = (await listOf()).items.find((x) => x.title === '2차')
  expect([it.date, it.end, it.createdBy, it.pinned]).toEqual([D(14), D(16), HY.id, true])
  const chip = chipOf(p, '2차')
  await expect(chip.getByTestId('milestone-change-text')).toHaveText(`마일스톤에 넣었어요: ${span(D(14), D(16))} 2차`)
  expect(p.errors).toEqual([])
})

test('F-PME-02 줄을 누르면 고치기: 이름 · 시작 · 끝 → 저장 → 칩 「마일스톤을 고쳤어요」 → 되돌리기', async ({ browser }) => {
  const p = await open(browser, HY, DESK)
  await p.goto(`/projects/${PRJ}`)
  const g = await milestones(p)
  await row(g, '2차').locator('[data-test="milestone-go"]').click()
  const form = row(g, '2차').locator('[data-test="milestone-edit-form"]')
  await expect(form).toBeVisible()
  await expect(form.locator('[data-test="milestone-edit-title"]')).toHaveValue('2차')
  await expect(form.locator('[data-test="milestone-edit-date"]')).toHaveValue(D(14))
  await expect(form.locator('[data-test="milestone-edit-end"]')).toHaveValue(D(16))
  // (a date the panel put there itself: no 「말한 곳 보기」)
  await expect(form.locator('[data-test="milestone-where"]')).toHaveCount(0)
  await form.locator('[data-test="milestone-edit-title"]').fill('2차 실습')
  await form.locator('[data-test="milestone-edit-end"]').fill(D(17))
  await shot(p, 'f-pme-02-edit')
  await form.locator('[data-test="milestone-edit-save"]').click()
  await expect(form).toHaveCount(0)
  await expect(row(g, '2차 실습').locator('[data-test="milestone-end"]')).toHaveText(endLabel({ date: D(14), end: D(17) }, { today: TODAY }))
  const chip = chipOf(p, '고쳤어요')
  await expect(chip.getByTestId('milestone-change-text')).toHaveText(`마일스톤을 고쳤어요: 2차 ${span(D(14), D(16))} → 2차 실습 ${span(D(14), D(17))}`)
  await closeBox(p)
  await shot(p, 'f-pme-02-chip')
  await chip.getByTestId('milestone-change-undo').click()
  await expect(chip.getByTestId('milestone-change-undone')).toHaveText('되돌렸어요')
  const g2 = await milestones(p)
  await expect(row(g2, '2차')).toHaveCount(1)
  await expect(row(g2, '2차').locator('[data-test="milestone-end"]')).toHaveText(endLabel({ date: D(14), end: D(16) }, { today: TODAY }))
  // the AI's item: the owner changes it too, and 「말한 곳 보기」 is there (it came from a message)
  await row(g2, '1차 바이브 코딩 교육').locator('[data-test="milestone-go"]').click()
  await expect(row(g2, '1차 바이브 코딩 교육').locator('[data-test="milestone-edit-form"]')).toBeVisible()
  await expect(row(g2, '1차 바이브 코딩 교육').locator('[data-test="milestone-where"]')).toBeVisible()
  expect(agentCalls.length, '에이전트에게 가지 않았다').toBe(0)
  expect(p.errors).toEqual([])
})

test('F-PME-03 끝이 시작보다 앞이면 저장이 꺼짐 · 고치기 안의 지우기 → 되돌리기', async ({ browser }) => {
  const p = await open(browser, HY, DESK)
  await p.goto(`/projects/${PRJ}`)
  const g = await milestones(p)
  await row(g, '2차').locator('[data-test="milestone-go"]').click()
  const form = row(g, '2차').locator('[data-test="milestone-edit-form"]')
  await form.locator('[data-test="milestone-edit-end"]').fill(D(12))
  await expect(form.locator('[data-test="milestone-edit-endbad"]')).toHaveText('끝나는 날은 시작하는 날 뒤여야 해요')
  await expect(form.locator('[data-test="milestone-edit-save"]')).toBeDisabled()
  await form.locator('[data-test="milestone-edit-cancel"]').click()
  await row(g, '2차').locator('[data-test="milestone-go"]').click()
  await row(g, '2차').locator('[data-test="milestone-edit-remove"]').click()
  await expect(row(g, '2차')).toHaveCount(0)
  const line = g.locator('[data-test="milestone-undo-line"]')
  await expect(line).toContainText('마일스톤에서 뺐어요')
  await line.locator('[data-test="milestone-undo"]').click()
  await expect(row(g, '2차')).toHaveCount(1)
  await expect(chipOf(p, '뺐어요').getByTestId('milestone-change-undone')).toHaveText('되돌렸어요')
  expect(p.errors).toEqual([])
})

// ---------- F-PME-04: someone in the project ----------
test('F-PME-04 함께하는 사람: 자기 것은 넣고 고치고, 남의 것은 「고쳐 달라고 말하기」 · 주인의 칩에는 되돌리기 없음', async ({ browser }) => {
  const p = await open(browser, HR, DESK)
  await p.goto(`/projects/${PRJ}`)
  const g = await milestones(p)
  await expect(g).toHaveAttribute('data-mine', '0')
  await expect(row(g, '2차')).toHaveAttribute('data-editable', '0')
  await expect(row(g, '2차').locator('[data-test="milestone-remove"]')).toHaveCount(0)
  await expect(row(g, '1차 바이브 코딩 교육').locator('[data-test="milestone-remove"]')).toHaveCount(0)
  // the owner's chip: no 「되돌리기」 for someone else
  await expect(chipOf(p, `마일스톤에 넣었어요: ${span(D(14), D(16))} 2차`).getByTestId('milestone-change-undo')).toHaveCount(0)
  // their own: added, then changed
  await g.locator('[data-test="milestone-add-btn"]').click()
  const form = g.locator('[data-test="milestone-add-form"]')
  await form.locator('[data-test="milestone-add-date"]').fill(D(9))
  await form.locator('[data-test="milestone-add-title"]').fill('실습 자료 마감')
  await form.locator('[data-test="milestone-add-save"]').click()
  await expect(row(g, '실습 자료 마감')).toHaveAttribute('data-editable', '1')
  const mine = chipOf(p, '서하린 님이 마일스톤에 넣었어요')
  await expect(mine.getByTestId('milestone-change-text')).toHaveText(`서하린 님이 마일스톤에 넣었어요: ${lab(D(9))} 실습 자료 마감`)
  await expect(mine.getByTestId('milestone-change-undo')).toBeVisible()
  await row(g, '실습 자료 마감').locator('[data-test="milestone-go"]').click()
  const ef = row(g, '실습 자료 마감').locator('[data-test="milestone-edit-form"]')
  await ef.locator('[data-test="milestone-edit-end"]').fill(D(10))
  await ef.locator('[data-test="milestone-edit-save"]').click()
  await expect(row(g, '실습 자료 마감').locator('[data-test="milestone-end"]')).toHaveText(endLabel({ date: D(9), end: D(10) }, { today: TODAY }))
  await expect(chipOf(p, '서하린 님이 마일스톤을 고쳤어요').getByTestId('milestone-change-undo')).toBeVisible()
  // the owner's item: who may change it, and 「고쳐 달라고 말하기」 → the composer, addressed to the owner
  await row(g, '2차').locator('[data-test="milestone-go"]').click()
  const ask = row(g, '2차').locator('[data-test="milestone-ask"]')
  await expect(ask).toContainText('정하윤 님이 넣은 날짜예요.')
  await expect(ask).toContainText('고칠 수 있는 사람은 주인과 넣은 사람이에요.')
  await expect(row(g, '2차').locator('[data-test="milestone-edit-form"]')).toHaveCount(0)
  await shot(p, 'f-pme-04-member-ask')
  await ask.locator('[data-test="milestone-ask-change"]').click()
  await expect(composer(p)).toHaveValue(new RegExp(`^정하윤 님, 마일스톤 「2차」\\(${lab(D(14)).replace(/[().]/g, '\\$&')}`))
  // the AI's item: from the conversation — 「말한 곳 보기」 for them too
  // (the pile's box put itself away for the composer: opened again)
  await expect(p.locator('[data-test="pile-box"]')).toHaveCount(0)
  const g3 = await milestones(p)
  await row(g3, '1차 바이브 코딩 교육').locator('[data-test="milestone-go"]').click()
  await expect(row(g3, '1차 바이브 코딩 교육').locator('[data-test="milestone-ask"]')).toContainText('AI 가 대화에서 찾은 날짜예요.')
  await expect(row(g3, '1차 바이브 코딩 교육').locator('[data-test="milestone-where"]')).toBeVisible()
  expect(p.errors).toEqual([])
})

// ---------- F-PME-05 · 06: the phone (the recording's width) ----------
test('F-PME-05 휴대폰 390(밝은): 상자 안 더하기 — 시작 · 끝 두 칸이 옆으로 밀리지 않음 · 줄을 눌러 끝 날짜를 넣음', async ({ browser }) => {
  const p = await open(browser, HY, PHONE)
  await p.goto(`/projects/${PRJ}`)
  const g = await milestones(p)
  await expect(g).toHaveAttribute('data-place', 'pile')
  await g.locator('[data-test="milestone-add-btn"]').click()
  const form = g.locator('[data-test="milestone-add-form"]')
  await form.locator('[data-test="milestone-add-date"]').fill(D(21))
  await form.locator('[data-test="milestone-add-end"]').fill(D(23))
  await form.locator('[data-test="milestone-add-title"]').fill('3차')
  await noSideScroll(p)
  const vw = p.viewportSize().width
  for (const sel of ['milestone-add-date', 'milestone-add-end', 'milestone-add-save']) {
    const b = await form.locator(`[data-test="${sel}"]`).boundingBox()
    expect(b.x, sel).toBeGreaterThanOrEqual(-0.5)
    expect(b.x + b.width, sel).toBeLessThanOrEqual(vw + 0.5)
  }
  await shot(p, 'f-pme-05-phone-add')
  await form.locator('[data-test="milestone-add-save"]').click()
  await expect(row(g, '3차').locator('[data-test="milestone-end"]')).toHaveText(endLabel({ date: D(21), end: D(23) }, { today: TODAY }))
  // the recording: 「12. 21.(월)」 with no last day — pressed, the last day put in
  await row(g, '실습 자료 마감').locator('[data-test="milestone-go"]').click()
  const ef = row(g, '실습 자료 마감').locator('[data-test="milestone-edit-form"]')
  await expect(ef).toBeVisible()
  await noSideScroll(p)
  await ef.locator('[data-test="milestone-edit-end"]').fill(D(12))
  await shot(p, 'f-pme-05-phone-edit')
  await ef.locator('[data-test="milestone-edit-save"]').click()
  await expect(row(g, '실습 자료 마감').locator('[data-test="milestone-end"]')).toHaveText(endLabel({ date: D(9), end: D(12) }, { today: TODAY }))
  await expect(p.locator('[data-test="pile-box"]')).toHaveCount(1)
  expect(p.errors).toEqual([])
})

test('F-PME-06 휴대폰 390(밤 테마): 함께하는 사람이 주인의 줄을 누른 모습 — 또렷함', async ({ browser }) => {
  const p = await open(browser, HR, PHONE, { theme: 'dark' })
  await p.goto(`/projects/${PRJ}`)
  const g = await milestones(p)
  await row(g, '3차').locator('[data-test="milestone-go"]').click()
  const ask = row(g, '3차').locator('[data-test="milestone-ask"]')
  await expect(ask).toBeVisible()
  await noSideScroll(p)
  expect(await inkOn(p, ask.locator('[data-test="milestone-made-by"]'), ask)).toBeGreaterThan(4.5)
  await shot(p, 'f-pme-06-phone-dark')
  expect(p.errors).toEqual([])
})

test('F-PME-07 PC 밤 테마: 주인의 고치기 칸 — 또렷함', async ({ browser }) => {
  const p = await open(browser, HY, DESK, { theme: 'dark' })
  await p.goto(`/projects/${PRJ}`)
  const g = await milestones(p)
  await row(g, '3차').locator('[data-test="milestone-go"]').click()
  const form = row(g, '3차').locator('[data-test="milestone-edit-form"]')
  await expect(form).toBeVisible()
  expect(await inkOn(p, form.locator('[data-test="milestone-edit-title"]'), form)).toBeGreaterThan(4.5)
  await shot(p, 'f-pme-07-desk-dark')
  expect(p.errors).toEqual([])
})
