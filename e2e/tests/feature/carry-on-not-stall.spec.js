// 할 일이 확인 · 계획에서 멈추지 않고 이어 가기(변경 openspec/changes/carry-on-not-stall — 2026-12-12 휴대폰 캡처: 한도로 멈춘 NotebookLM 작업에
// 「삭제할 노트북 선택하자」 → 「…이어서 할게요」 → 「그래」 → 계획 카드 「① 지울 노트북 선택 확인」에서 멈춤). 스펙 browser-handoff
// 「기다리는 작업에 입력창으로 답한다」 · 「맥락이 정한 고르기는 묻지 않고 이어 간다」 · 「작업에 주는 말은 그 작업으로 간다」.
//   F-CO-01 멈춘 작업 + 「삭제할 노트북 선택하자」 → 같은 카드에서 이어서, 지울 노트북은 맥락으로 고름(카드에 「맥락으로 골랐어요」), 첫 지우기는
//           승인 카드 한 번 → 입력창의 「그래」가 그 승인(카드에 「승인 · 채팅으로 답함」) → 지우고 끝까지, 라우터 · 새 작업 없음(1280 · 밤 테마)
//   F-CO-02 휴대폰(390): 「아니, 지우지 마」 → 그 승인 카드의 「취소」, 지우지 않고 끝남
//   F-CO-03 결제가 될 수 있는 작업의 승인 카드에 「그래」 → 카드는 그대로 기다리고, 답은 「작업 카드에서 눌러 주세요」(1280)
// 자기 스택(lib/localStack.js: BFF PRO_BACKGROUND=0 + Vite, 회사 carryon-ui, 8975 · 5375 부터 빈 포트)에 가짜 모델 · 판정(:8976),
// 지어낸 노트북 사이트(:8977, server/test/fixtures/notebooks.mjs)로 돈다. 브라우저 작업은 그 BFF 의 진짜 Chromium 이 한다.
//   cd e2e && npx playwright test --project=feature tests/feature/carry-on-not-stall.spec.js
// 사진: openspec/specs/browser-handoff/e2e/results/co*.png (CO_SHOTS=<폴더> 로 바꿈)
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { test, expect } from '@playwright/test'
import { startStack, SERVER, freePort } from '../../lib/localStack.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const SHOTS = process.env.CO_SHOTS || path.resolve(here, '../../../openspec/specs/browser-handoff/e2e/results')
test.use({ channel: 'chromium', trace: 'off', video: 'off' })
test.describe.configure({ mode: 'serial' })

const NOWHERE = 'http://127.0.0.1:9'
const DESK = { viewport: { width: 1280, height: 800 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const G = 'NotebookLM 에서 링크 두 개로 슬라이드와 팟캐스트 만들기'
const T = 'NotebookLM 슬라이드·팟캐스트 만들기'
const PICKS = ['제목 없는 노트북 · 소스 0개', 'AX 컨설팅 해설 1 · 소스 3개']

// ---- the fake model and judge (one server) ----
const scripts = {} // goal → { i, moves }
const verdicts = [] // [{ kind, said, p, when? }]
const calls = { router: 0, judge: [] }
let site, S, P, FAKE_PORT
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
const reply = (res, message) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', ...message }, finish_reason: 'stop' }] })) }
const tool = (res, name, args) => reply(res, { content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
const lastPage = (b) => { const m = [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); return m ? JSON.parse(m.content.split('\n')[0]) : { els: [], text: '' } }
const lastTool = (b) => String([...b.messages].reverse().find((m) => m.role === 'tool')?.content || '')
const el = (b, text) => lastPage(b).els.find((e) => e.text === text)
const kindOf = (keys) => keys.includes('set_rule') ? 'room' : keys.includes('steer') && keys.includes('replace') ? 'active'
  : keys.includes('none') && keys.some((k) => /^(then|only|more)\d+$/.test(k)) ? 'resume' : keys.includes('ask') && keys.some((k) => /^o\d+$/.test(k)) ? 'choose'
    : keys.includes('login_needed') ? 'wall' : keys.includes('idle') ? 'busy' : 'other'
const fakes = http.createServer(async (req, res) => {
  const b = await bodyOf(req)
  if (req.url.startsWith('/judge')) {
    const keys = (b.options || []).map((o) => o.key)
    const kind = kindOf(keys)
    calls.judge.push({ kind, keys, state: b.state })
    const v = verdicts.find((x) => x.kind === kind && String(b.state).includes(x.said) && (!x.when || x.when(keys)))
    if (v) verdicts.splice(verdicts.indexOf(v), 1)
    const p = kind === 'wall' ? { ok: 1 } : kind === 'busy' ? { busy: 1 } : v?.p || (kind === 'room' ? { other: 1 } : kind === 'resume' ? { none: 1 } : kind === 'choose' ? { ask: 1 } : kind === 'active' ? { other: 1 } : { new: 1 })
    res.writeHead(200, { 'content-type': 'application/json' })
    return res.end(JSON.stringify({ probabilities: p, model: 'fake' }))
  }
  if (!req.url.includes('/chat/completions')) { res.writeHead(404); return res.end() }
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) return reply(res, { content: 'B' })
  // (does the approval card delete one of the person's own items? — the front model's weight on every option: a payment card is not)
  if (sys.startsWith('You weigh one situation for an assistant.')) {
    const user = String(b.messages?.[1]?.content || '')
    const keys = (user.split('\nOptions:\n')[1] || '').split('\n').map((l) => /^- ([a-z_0-9]+):/.exec(l)?.[1]).filter(Boolean)
    const p = user.includes('결제할까요') ? { other: 0.9, account: 0.05, others: 0.02, own_item: 0.03 } : { own_item: 0.92, account: 0.02, others: 0.02, other: 0.04 }
    return reply(res, { content: JSON.stringify({ probabilities: Object.fromEntries(keys.map((k) => [k, Number(p[k]) || 0])) }) })
  }
  if (/Break a web task/.test(sys)) return reply(res, { content: JSON.stringify({ title: T, steps: ['노트북 정리', '새 노트북 만들기', '슬라이드 · 팟캐스트'] }) })
  const names = (b.tools || []).map((t) => t.function.name)
  if (names.includes('browser_task')) { calls.router++; return reply(res, { content: 'DELEGATE' }) }
  if (names.includes('finish')) {
    const goal = (/Goal: (.*)/.exec(sys)?.[1] || '').trim()
    const s = scripts[goal]
    if (!s || b.tool_choice?.function?.name === 'finish') return tool(res, 'finish', { summary: '끝났어요.' })
    const move = s.moves[Math.min(s.i++, s.moves.length - 1)]
    const [name, args] = typeof move === 'function' ? move(b) : move
    return tool(res, name, args)
  }
  return reply(res, { content: b.response_format ? '{}' : 'DELEGATE' })
})
// the resumed task: asks which notebook to delete, opens its row's menu and 「delete 삭제」, asks to approve the deletion (its own approve — a
// task the person started), presses the dialog's 「삭제」 when approved, then finishes with what came of it
function deleter({ goal = G, money = false } = {}) {
  scripts[goal] = { i: 0, moves: [
    ['need_user', { reason: '어느 노트북을 지울까요?', options: PICKS }],
    (b) => ['note', { text: `고른 것: ${lastTool(b).slice(0, 160)}` }],
    (b) => ['click', { i: lastPage(b).els.find((e) => e.text === 'more_vert').i }],
    (b) => ['click', { i: el(b, 'delete 삭제').i }],
    ['approve', { summary: money ? '노트북 플러스(월 9,900원)를 결제할까요?' : '「제목 없는 노트북」 노트북을 영구적으로 삭제할까요?' }],
    (b) => /approved/.test(lastTool(b)) ? ['click', { i: el(b, '삭제').i }] : ['finish', { summary: money ? '결제하지 않았어요.' : '사람이 거절해서 노트북을 지우지 않았어요.' }],
    ['finish', { summary: '「제목 없는 노트북」을 지우고 새 노트북을 만들 자리를 만들었어요.' }],
  ] }
}

async function pageAs(browser, opts, { night = false } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, ...(night ? { colorScheme: 'dark' } : {}) })
  await ctx.addInitScript((s) => { if (window.top === window) localStorage.setItem('pgpt-pro-session', s) }, JSON.stringify(P.session))
  // (the app's own theme setting: day for the shots, night for the one night shot — whatever the hour the test runs)
  await ctx.addInitScript((t) => { localStorage.setItem('pgpt-pro-theme', t) }, night ? 'dark' : 'light')
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
async function shot(p, name) {
  fs.mkdirSync(SHOTS, { recursive: true })
  await p.waitForTimeout(500)
  const file = path.join(SHOTS, `${name}.png`)
  await p.screenshot({ path: file })
  return file
}
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
async function room(title = '링크 슬라이드 팟캐스트') {
  const [t] = await S.q(`insert into pro_threads(user_id, kind, title) values ($1,'project',$2) returning id`, [P.id, title])
  return t.id
}
// a task that stopped at the site's own notebook limit — its card as a stopped task leaves it, with its closing words
async function stopped(tid, { title = T, goal = G, summary = '노트북이 한도에 차서 새 노트북을 만들지 못했어요. 지울 노트북을 정하면 이어서 만들게요.' } = {}) {
  const url = `${site.url}/notebooks?names=${encodeURIComponent(['제목 없는 노트북', 'AX 컨설팅 해설 1'].join(','))}`
  const content = { title, goal, url, startUrl: url, state: 'needs_review', need: 'other', steps: [{ text: '노트북 만들기' }, { text: '슬라이드 · 팟캐스트 만들기' }], summary, reason: summary,
    did: [{ text: '노트북 목록 열기' }, { text: '「새 노트북」 누르기 — 한도 안내' }], notes: ['노트북 한도에 참: 새 노트북을 만들 수 없음'], progress: { count: 2 } }
  const [m] = await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','task',$2) returning id`, [tid, JSON.stringify(content)])
  return m.id
}
const box = (p) => p.locator('.composer textarea').first()
async function say(p, text) {
  await box(p).fill(text)
  await box(p).press('Enter')
  await expect(p.locator('.row.r-user .bubble.user').filter({ hasText: text }).last()).toBeVisible({ timeout: 15000 })
}
const card = async (id) => (await S.q('select content from pro_messages where id=$1', [id]))[0]?.content || {}
const approvalCard = async (tid) => (await S.q(`select id, content from pro_messages where thread_id=$1 and kind='choice' and content->>'approval'='true' order by created_at desc limit 1`, [tid]))[0]

test.beforeAll(async () => {
  FAKE_PORT = freePort(8976, 20)
  await new Promise((ok, no) => fakes.once('error', no).listen(FAKE_PORT, '127.0.0.1', ok))
  const { startNotebooks } = await import(pathToFileURL(path.join(SERVER, 'test/fixtures/notebooks.mjs')).href)
  site = await startNotebooks(freePort(8996, 20))
  S = await startStack({ tenant: 'carryon-ui', apiFrom: 8975, webFrom: 5375, env: {
    PRO_JUDGE_URL: `http://127.0.0.1:${FAKE_PORT}/judge`, PRO_JUDGE_LLM: '1', PRO_LLM_FRONT_MODEL: 'front-scripted', PRO_LLM_BASE_URL: `http://127.0.0.1:${FAKE_PORT}/v1`, PRO_LLM_API_KEY: 'test',
    PRO_CONTEXT_ROUTER_URL: '', PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE,
    PRO_BROWSER_PRIVATE_ALLOW: '127.0.0.1,localhost', PRO_BROWSER_PARALLEL: '1',
    PRO_ONTOLOGY_BOLT_URL: 'bolt://127.0.0.1:9', PRO_BROWSER_PROFILES: fs.mkdtempSync(path.join(os.tmpdir(), 'co-profiles-')), PRO_BROWSER_SKILLS_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'co-skills-')) } })
  P = await S.person('pro-rt-carryon-ui-a@uengine.org', '윤가람')
  await S.join(P)
  await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P.id])
  await S.q(`delete from pro_threads where user_id=$1`, [P.id])
})
test.afterAll(async () => {
  if (S) {
    fs.writeFileSync(path.join(os.tmpdir(), 'co-bff.log'), S.logs.join(''))
    await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P?.id]).catch(() => {})
    await S.q(`delete from pro_threads where user_id=$1`, [P?.id]).catch(() => {})
    await S.stop()
  }
  await site?.close()
  await new Promise((ok) => { fakes.closeAllConnections?.(); fakes.close(ok) })
})

test('F-CO-01 「삭제할 노트북 선택하자」 → 맥락으로 고르고, 첫 지우기 승인 카드에 입력창의 「그래」 → 지우고 끝까지', async ({ browser }) => {
  const p = await pageAs(browser, DESK)
  const tid = await room()
  const id = await stopped(tid)
  deleter()
  await p.goto(`/projects/${tid}`)
  await expect(box(p)).toBeVisible({ timeout: 20000 })
  await expect(p.locator(`[data-id="${id}"], .row.k-task`).first()).toBeVisible({ timeout: 15000 })
  verdicts.push({ kind: 'resume', said: '삭제할 노트북 선택하자', p: { more0: 0.86, none: 0.1 } })
  verdicts.push({ kind: 'choose', said: '삭제할 노트북 선택하자', p: { o0: 0.84, o1: 0.06, ask: 0.1 } })
  const routed = calls.router
  await say(p, '삭제할 노트북 선택하자')
  await expect(p.locator('.row.r-agent.k-text').filter({ hasText: `'${T}' 작업을 말씀하신 대로 이어서 할게요.` })).toBeVisible({ timeout: 20000 })
  // the same card goes on: which notebook is the context's to decide — said on the card, no pick-one question
  const task = p.locator('.row.k-task').last()
  await expect(task.getByTestId('task-chose')).toContainText(PICKS[0], { timeout: 30000 })
  await expect(task.getByTestId('task-chose')).toContainText('맥락으로 골랐어요')
  // the first deletion asks once, on the task card itself
  await expect(task.getByTestId('task-inline')).toBeVisible({ timeout: 30000 })
  await expect(task.getByTestId('task-reason')).toContainText('「제목 없는 노트북」 노트북을 영구적으로 삭제할까요?')
  await task.scrollIntoViewIfNeeded()
  await shot(p, 'co01-chose-asks-once-1280')
  const asked = await approvalCard(tid)
  expect(asked?.content.state).toBe('pending')
  // 「그래」 typed in the chat: that card's approval
  verdicts.push({ kind: 'active', said: '그래', when: (keys) => keys.includes('approve'), p: { approve: 0.9, decline: 0.02, steer: 0.04, replace: 0.02, other: 0.02 } })
  await say(p, '그래')
  await expect(p.locator('.row.r-agent.k-text').filter({ hasText: `'${T}' 작업의 승인 카드에 「승인」으로 답했어요. 이어서 해요.` })).toBeVisible({ timeout: 20000 })
  await expect.poll(async () => (await card(asked.id)).value, { timeout: 15000 }).toBe('승인')
  expect((await card(asked.id)).typed).toBe(true)
  await expect.poll(async () => (await card(id)).state, { timeout: 40000 }).toBe('done')
  expect((await card(id)).summary).toContain('「제목 없는 노트북」을 지우고')
  expect(calls.router).toBe(routed)
  expect((await S.q(`select count(*)::int as n from pro_messages where thread_id=$1 and kind='task'`, [tid]))[0].n).toBe(1)
  await expect(p.locator('.row.r-agent').filter({ hasText: '「제목 없는 노트북」을 지우고' }).last()).toBeVisible({ timeout: 20000 })
  await shot(p, 'co01-approved-done-1280')
  expect(await noOverflow(p)).toBe(true)
  expect(p.errors).toEqual([])
  // the night theme, the same room
  const n = await pageAs(browser, DESK, { night: true })
  await n.goto(`/projects/${tid}`)
  await expect(n.locator('.row.r-agent').filter({ hasText: '「승인」으로 답했어요' }).last()).toBeVisible({ timeout: 20000 })
  await shot(n, 'co01-approved-night-1280')
  await n.context().close()
  await p.context().close()
})

test('F-CO-02 휴대폰: 「아니, 지우지 마」 → 그 승인 카드의 「취소」, 지우지 않는다', async ({ browser }) => {
  const p = await pageAs(browser, PHONE)
  const tid = await room('노트북 정리 방')
  const id = await stopped(tid)
  deleter()
  await p.goto(`/projects/${tid}`)
  await expect(box(p)).toBeVisible({ timeout: 20000 })
  verdicts.push({ kind: 'resume', said: '지울 노트북 골라서 정리해', p: { more0: 0.86, none: 0.1 } })
  verdicts.push({ kind: 'choose', said: '지울 노트북 골라서 정리해', p: { o0: 0.84, o1: 0.06, ask: 0.1 } })
  await say(p, '지울 노트북 골라서 정리해')
  await expect.poll(async () => (await approvalCard(tid))?.content.state, { timeout: 40000 }).toBe('pending')
  const asked = await approvalCard(tid)
  verdicts.push({ kind: 'active', said: '아니, 지우지 마', when: (keys) => keys.includes('decline'), p: { approve: 0.02, decline: 0.9, steer: 0.04, replace: 0.02, other: 0.02 } })
  await say(p, '아니, 지우지 마')
  await expect(p.locator('.row.r-agent.k-text').filter({ hasText: `'${T}' 작업의 승인 카드에 「취소」로 답했어요. 하지 않아요.` })).toBeVisible({ timeout: 20000 })
  await expect.poll(async () => (await card(id)).state, { timeout: 40000 }).toBe('done')
  expect((await card(id)).summary).toContain('지우지 않았어요')
  expect((await card(asked.id)).value).toBe('취소')
  await shot(p, 'co02-declined-390')
  expect(await noOverflow(p)).toBe(true)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-CO-03 결제가 될 수 있는 작업의 승인 카드에 「그래」 → 카드는 그대로, 작업 카드에서 눌러 달라고 답한다', async ({ browser }) => {
  const p = await pageAs(browser, DESK)
  const tid = await room('플러스 구독 방')
  const goal = 'NotebookLM 플러스 구독 결제하기'
  const id = await stopped(tid, { title: '플러스 구독', goal, summary: '결제 전에 멈췄어요.' })
  scripts[goal] = { i: 0, moves: [(b) => ['click', { i: lastPage(b).els.find((e) => e.text === 'more_vert').i }], ['approve', { summary: '노트북 플러스(월 9,900원)를 결제할까요?' }], (b) => ['finish', { summary: /approved/.test(lastTool(b)) ? '결제했어요.' : '결제하지 않았어요.' }]] }
  await p.goto(`/projects/${tid}`)
  await expect(box(p)).toBeVisible({ timeout: 20000 })
  verdicts.push({ kind: 'resume', said: '이어서 해', p: { only0: 0.88, none: 0.1 } })
  await say(p, '이어서 해')
  await expect.poll(async () => (await approvalCard(tid))?.content.state, { timeout: 40000 }).toBe('pending')
  const asked = await approvalCard(tid)
  verdicts.push({ kind: 'active', said: '그래', p: { steer: 0.8, replace: 0.05, other: 0.15 } })
  const j0 = calls.judge.length
  await say(p, '그래')
  await expect(p.locator('.row.r-agent.k-text').filter({ hasText: "'플러스 구독' 작업에 전했어요. 이 작업은 카드에서 누르는 답을 기다리고 있어요 — 작업 카드에서 눌러 주세요." })).toBeVisible({ timeout: 20000 })
  expect(calls.judge.slice(j0).find((c) => c.kind === 'active').keys).not.toContain('approve')
  await p.waitForTimeout(1500)
  expect((await card(asked.id)).state).toBe('pending')
  await shot(p, 'co03-payment-press-only-1280')
  // the card's own button still works
  await p.locator('.row.k-task').last().getByTestId('task-decline').click()
  await expect.poll(async () => (await card(id)).state, { timeout: 40000 }).toBe('done')
  expect(p.errors).toEqual([])
  await p.context().close()
})
