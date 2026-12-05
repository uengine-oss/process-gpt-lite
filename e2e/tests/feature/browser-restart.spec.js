// 카드를 기다리는 브라우저 작업이 서버 재시작에 끊겨도 카드는 정직하게 「끊김 · … — 다시 하기」, 누르면 멈춘 자리부터 이어진다
// (2026-12-03, 작업 보드 M-1202-08 — PR #195 가 남긴 「다음 고침」: 운영의 배포 재시작이 카드에서 기다리던 작업을 끊었다. 스펙
// openspec/specs/browser-handoff 「서버가 다시 시작돼도 …」, ADR openspec/changes/archive/2026-12-03-browser-task-lease/design.md, 서버 lib/browserLease.js).
//   F-BK-01 PC: 끊긴 카드의 「다시 하기」 → 작업이 이어져 시험장을 열고 카드에서 묻는다(「선택 필요」, 물음 카드)
//   F-BK-02 PC · 휴대폰 390: 그때 BFF 가 죽고(SIGKILL) 새 BFF 가 뜬다 → 작업 카드는 「끊김 · …」 · 「끊기기 전에 묻던 것」 · 「다시 하기」,
//           물음 카드는 닫힘(단추 없음), 그 물음 카드에 답을 보내도 409 — 예전처럼 ✓ 승인으로 보이고 아무 일도 없지 않다. 아직 열려 있는
//           물음 카드라도 그 작업이 이 BFF 에서 기다리지 않으면(닫히지 못하고 남은 카드) 답은 409, 카드는 그때 닫힌다(독립 검토 12-03)
//   F-BK-03 PC: 새 BFF 에서 「다시 하기」 → 모델은 한 일과 끊기기 전의 물음을 듣고 다시 묻는다 → 고르면 끝까지(완료) · 두 번째 「다시 하기」는 409
//   F-BK-04 PC: 카드를 기다리는 중 BFF 가 멈추라는 신호(SIGTERM — 배포)를 받으면 그 BFF 가 스스로 곧바로 카드를 「끊김」으로 바꾸고 끝난다
// 이 파일이 BFF(PRO_BACKGROUND=0, PRO_BROWSER_SWEEP=1, 박동 1초 · 임대 4초)와 Vite 를 띄우고, BFF 만 같은 포트로 다시 띄운다. 가짜 모델
// (계획 · 한 걸음씩)과 시험장 페이지도 이 파일이 띄운다. 브라우저 작업은 그 BFF 의 진짜 Chromium 이 한다. 사람은 지어낸 이름.
//   cd e2e && npx playwright test --project=feature tests/feature/browser-restart.spec.js --workers=1
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import { REPO, SERVER, freePort, waitFor } from '../../lib/localStack.js'

test.use({ channel: 'chromium', trace: 'off', video: 'off' })
test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/browser-handoff/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const TENANT = 'browser-restart-ui'
const NOWHERE = 'http://127.0.0.1:9'
const ACCOUNTS = ['개인 계정', '회사 계정']
const QUESTION = '어느 계정으로 올릴까요?'
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
const pg = createRequire(path.join(SERVER, 'package.json'))('pg')

// ---- the fake model: the plan, then per call — a task resumed with no answer yet asks which account; with one, it finishes ----
const calls = [] // {goal, resumed, cut, did}
function move(body) {
  const all = body.messages.map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const goal = /Goal: (.*)/.exec(body.messages[0]?.content || '')?.[1] || ''
  const cut = /When it was cut off it was waiting for the person to answer: "([^"]+)"/.exec(all)?.[1] || ''
  calls.push({ goal, resumed: /It is resumed now/.test(all), cut, did: /What was already done \(oldest first\):\n- (.*)/.exec(all)?.[1] || '' })
  const chose = body.messages.filter((m) => m.role === 'tool').map((m) => /chose: (.*?)\. Continue/.exec(String(m.content || ''))?.[1]).find(Boolean)
  return chose ? ['finish', { summary: `${chose}으로 올렸어요.` }] : ['need_user', { reason: QUESTION, options: ACCOUNTS, need: 'other' }]
}
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let servers = []
const listen = (srv) => new Promise((ok) => srv.listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))

let S = null // { apiPort, webPort, web, bff, vite, logs, db, q }
let person = null
let site = ''
let llmPort = 0
const profiles = fs.mkdtempSync(path.join(os.tmpdir(), 'bk-profiles-'))

function bffEnv() {
  return { ...process.env, PRO_PORT: String(S.apiPort), PRO_BACKGROUND: '0', PRO_BROWSER_SWEEP: '1', PRO_BROWSER_BEAT_MS: '1000', PRO_BROWSER_LEASE_MS: '4000',
    PRO_ONTOLOGY_WORKER: '0', PRO_SCENARIOS: 'off', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_PUBLIC_URL: S.web,
    PRO_FOLDERS_ROOT: path.join(S.root, 'folders'), PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_JUDGE_URL: `${NOWHERE}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE,
    PRO_MEMENTO_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
    PRO_BROWSER_PROFILES: profiles, PRO_BROWSER_PRIVATE_ALLOW: '127.0.0.1,localhost' }
}
// the BFF on its port — again after a restart, the same port (Vite in front keeps sending /api there)
async function startBff(tag) {
  const bff = spawn(process.execPath, ['index.js'], { cwd: SERVER, env: bffEnv(), stdio: ['ignore', 'pipe', 'pipe'] })
  for (const s of [bff.stdout, bff.stderr]) s.on('data', (d) => S.logs.push(`[bff ${tag}] ${d}`))
  bff.ended = new Promise((ok) => bff.once('exit', (code, sig) => ok({ code, sig })))
  await waitFor(async () => (await fetch(`http://127.0.0.1:${S.apiPort}/api/config`).catch(() => null))?.ok, 60000, `BFF ${tag}`)
  S.bff = bff
  return bff
}
const api = async (p, { method = 'GET', body } = {}) => {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method, headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${person.token}` }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text()
  return { status: r.status, body: (() => { try { return JSON.parse(t) } catch { return t } })() }
}
const cardOf = async (id) => (await S.q('select content from pro_messages where id=$1', [id]))[0]?.content
const choicesOf = async (taskId) => S.q(`select id::text as id, content from pro_messages where kind='choice' and content->>'taskId'=$1 order by created_at`, [taskId])
let mainThread = null
// a task card as a restart leaves it (the sweep's own words — lib/browserLease.js interruptPatch): the way to start a real task here
async function cutCard(title, goal) {
  const reason = '서버가 다시 시작되면서 이 작업이 끊겼어요. 「다시 하기」를 누르면 멈춘 자리부터 이어서 해요.'
  const [{ id }] = await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','task',$2) returning id::text as id`, [mainThread, {
    title, goal, steps: [{ text: '시험장 열기', done: true }, { text: '계정 고르기', done: false }, { text: '올리기', done: false }], state: 'failed', need: 'restart', reason, summary: reason,
    interrupted: { at: new Date().toISOString(), by: 'restart', was: 'running' }, startUrl: site, url: site.replace(/\/$/, ''), did: [{ kind: 'goto', text: '127.0.0.1 열기' }] }])
  return id
}

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  llmPort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    let message
    if (b.response_format) message = { role: 'assistant', content: JSON.stringify({ title: '시험장에 올리기', steps: ['시험장 열기', '계정 고르기', '올리기'] }) }
    else if (Array.isArray(b.tools) && b.tools.length) { const [name, args] = move(b); message = { role: 'assistant', content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] } }
    else message = { role: 'assistant', content: '' }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message, finish_reason: 'stop' }] }))
  }))
  const sitePort = await listen(http.createServer((req, res) => {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
    res.end('<!doctype html><title>업로드 시험장</title><h1>파일 올리기</h1><p>계정을 고른 뒤 올려요.</p><button>올리기</button>')
  }))
  site = `http://127.0.0.1:${sitePort}/`
  const root = fs.mkdtempSync(path.join(os.tmpdir(), `pgl-${TENANT}-`))
  const apiPort = freePort(9081), webPort = freePort(5481)
  S = { root, apiPort, webPort, web: `http://127.0.0.1:${webPort}`, logs: [] }
  await startBff('1')
  S.vite = spawn(process.execPath, [path.join(REPO, 'node_modules/vite/bin/vite.js'), '--port', String(webPort), '--strictPort', '--host', '127.0.0.1'],
    { cwd: REPO, env: { ...process.env, PRO_API_TARGET: `http://127.0.0.1:${apiPort}` }, stdio: ['ignore', 'pipe', 'pipe'] })
  for (const s of [S.vite.stdout, S.vite.stderr]) s.on('data', (d) => S.logs.push(`[vite] ${d}`))
  await waitFor(async () => (await fetch(`${S.web}/chat`).catch(() => null))?.ok, 60000, 'Vite')
  const { config } = await import(path.join(SERVER, 'config.js'))
  S.db = new pg.Pool({ ...config.db, max: 3 })
  S.q = async (sql, params = []) => (await S.db.query(sql, params)).rows
  const r = await (await fetch(`http://127.0.0.1:${apiPort}/api/auth/email/verify`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ email: `pro-rt-${TENANT}-a@uengine.org`, code: '000000' }) })).json()
  // (what the page keeps in localStorage: the whole answer of the sign-in, as lib/localStack.js person())
  person = { id: r.user.id, token: r.session.access_token, session: r }
  await api('/profile', { method: 'POST', body: { name: '한지우', birth: '1990-01-01', onboarded: true } })
  await api('/me')
  await api('/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  const threads = await api('/threads')
  mainThread = threads.body[0].id
  await S.q('delete from pro_messages where thread_id=$1', [mainThread])
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => { s.closeAllConnections?.(); s.close(ok) })
  servers = []
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  if (person) await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [person.id]).catch(() => {})
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  S.bff?.kill('SIGKILL'); S.vite?.kill('SIGTERM')
  await S.db?.end().catch(() => {})
  fs.rmSync(S.root, { recursive: true, force: true })
  fs.rmSync(profiles, { recursive: true, force: true })
})

async function open(browser, opts) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', 'light')
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(person.session)])
  const p = await ctx.newPage()
  await p.goto('/chat')
  if (opts === PHONE) await p.locator('.seg button').filter({ hasText: '채팅' }).click()
  await p.locator('[data-test="chat-composer"] textarea').last().waitFor()
  return p
}
const shot = (p, name) => p.screenshot({ path: path.join(SHOTS, `${name}.png`) })
const row = (p, id) => p.locator(`.row[data-id="${id}"]`)
let first = null // F-BK-01 · 02 · 03's card
let firstAsk = null

test('F-BK-01 PC: 끊긴 카드의 「다시 하기」 → 작업이 이어져 시험장을 열고 카드에서 묻는다', async ({ browser }) => {
  first = await cutCard('시험장에 파일 올리기', '시험장에 파일을 올린다')
  const p = await open(browser, DESK)
  const card = row(p, first)
  await expect(card.locator('.ctl .tt')).toHaveText('끊김 · 시험장에 파일 올리기', { timeout: 20_000 })
  await expect(card.getByTestId('task-reason')).toContainText('「다시 하기」를 누르면 멈춘 자리부터 이어서 해요')
  await shot(p, 'f-bk-01-desk-cut')
  await card.getByTestId('task-resume').click()
  // the task goes on — on its own card, in this BFF's Chromium — and asks on a card
  await expect(card.locator('.ctl .attn')).toContainText('선택 필요', { timeout: 60_000 })
  firstAsk = (await choicesOf(first)).find((c) => c.content.state === 'pending')
  expect(firstAsk?.content.question).toBe(QUESTION)
  // (its options on the task card itself — D-1203-15: the question's own card is not in the chat while the task card waits on it)
  await expect(card.getByTestId('task-option')).toHaveCount(2)
  await expect(row(p, firstAsk.id)).toHaveCount(0)
  const c = await cardOf(first)
  expect(c.state).toBe('needs_input')
  expect(c.held?.by).toMatch(/:\d+:/)
  expect(c.resumedAt).toBeTruthy()
  await shot(p, 'f-bk-01-desk-asking')
  await p.context().close()
})

test('F-BK-02 PC · 휴대폰 390: 기다리는 중 BFF 가 죽고(SIGKILL) 새 BFF 가 뜨면 — 「끊김」 · 묻던 것 · 「다시 하기」, 물음 카드는 닫힘', async ({ browser }) => {
  test.skip(!first || !firstAsk, 'F-BK-01 먼저')
  const dead = S.bff
  dead.kill('SIGKILL')
  await dead.ended
  // (the card is still as the dead BFF left it: 「입력 필요」 — nobody holds it now)
  expect((await cardOf(first)).state).toBe('needs_input')
  await startBff('2')
  // within a lease (4 s) of its last beat the new BFF's sweep cuts it off
  await expect.poll(async () => (await cardOf(first))?.need, { timeout: 20_000 }).toBe('restart')
  const c = await cardOf(first)
  expect(c.state).toBe('failed')
  expect(c.interrupted).toMatchObject({ by: 'restart', was: 'needs_input', need: 'choice', question: QUESTION })
  expect(c.did?.some((d) => /127\.0\.0\.1/.test(d.text))).toBe(true)
  const ask = (await choicesOf(first)).find((x) => x.id === firstAsk.id).content
  expect(ask).toMatchObject({ state: 'expired', cutOff: true })
  // an answer sent to that question now is refused — never ✓ with nothing behind it
  const late = await api(`/choices/${firstAsk.id}`, { method: 'POST', body: { value: ACCOUNTS[0] } })
  expect(late.status).toBe(409)
  expect((await choicesOf(first)).find((x) => x.id === firstAsk.id).content.state).toBe('expired')
  // a question card still open whose task does not wait here (one the cut could not close): the answer is refused and the card closes then
  const [{ id: stray }] = await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','choice',$2) returning id::text as id`,
    [mainThread, { taskId: first, question: QUESTION, options: ACCOUNTS, state: 'pending' }])
  const lone = await api(`/choices/${stray}`, { method: 'POST', body: { value: ACCOUNTS[1] } })
  expect(lone.status).toBe(409)
  expect(lone.body.state).toBe('expired')
  expect((await S.q('select content from pro_messages where id=$1', [stray]))[0].content).toMatchObject({ state: 'expired', cutOff: true })
  expect((await S.q('select content from pro_messages where id=$1', [stray]))[0].content.value).toBeUndefined()
  await S.q('delete from pro_messages where id=$1', [stray])
  for (const [opts, tag] of [[DESK, 'desk'], [PHONE, 'phone']]) {
    const p = await open(browser, opts)
    const card = row(p, first)
    await expect(card.locator('.ctl .tt')).toHaveText('끊김 · 시험장에 파일 올리기', { timeout: 20_000 })
    await expect(card.getByTestId('task-cut-question')).toContainText(QUESTION)
    await expect(card.getByTestId('task-resume')).toHaveText('다시 하기')
    const closed = row(p, firstAsk.id).getByTestId('choice-closed')
    await expect(closed).toContainText('작업이 끊겨 이 물음은 닫혔어요')
    await expect(row(p, firstAsk.id).locator('button')).toHaveCount(0)
    if (tag === 'phone') {
      const over = await p.evaluate(() => { const m = document.querySelector('.msgs'); return m ? m.scrollWidth - m.clientWidth : 0 })
      expect(over).toBeLessThanOrEqual(0)
      await card.scrollIntoViewIfNeeded()
    }
    await shot(p, `f-bk-02-${tag}-cut`)
    await p.context().close()
  }
})

test('F-BK-03 PC: 새 BFF 에서 「다시 하기」 → 한 일 · 묻던 것을 듣고 다시 묻는다 → 고르면 끝까지, 두 번째 「다시 하기」는 409', async ({ browser }) => {
  test.skip(!first, 'F-BK-01 먼저')
  const p = await open(browser, DESK)
  const card = row(p, first)
  calls.length = 0
  // (the press's own request lands first — the click returns before its request does; then a second press is refused)
  const [pressed] = await Promise.all([p.waitForResponse((r) => r.url().includes('/api/browser/again')), card.getByTestId('task-resume').click()])
  expect(pressed.status()).toBe(200)
  const twice = await api('/browser/again', { method: 'POST', body: { taskId: first } })
  expect(twice.status).toBe(409)
  await expect(card.locator('.ctl .attn')).toContainText('선택 필요', { timeout: 60_000 })
  expect(calls.some((x) => x.resumed && x.cut === QUESTION), JSON.stringify(calls)).toBe(true)
  expect(calls.some((x) => /127\.0\.0\.1/.test(x.did))).toBe(true)
  const ask = (await choicesOf(first)).find((c) => c.content.state === 'pending')
  expect(ask).toBeTruthy()
  // (answered on the task card — D-1203-15)
  await card.getByTestId('task-option').filter({ hasText: ACCOUNTS[1] }).click()
  await card.getByTestId('task-choose').click()
  await expect(row(p, ask.id).getByTestId('choice-answered')).toContainText(ACCOUNTS[1])
  await expect.poll(async () => (await cardOf(first))?.state, { timeout: 60_000 }).toBe('done')
  await expect(p.locator('.row').filter({ hasText: '회사 계정으로 올렸어요' }).first()).toBeVisible({ timeout: 20_000 })
  await shot(p, 'f-bk-03-desk-done')
  await p.context().close()
})

test('F-BK-04 PC: 카드를 기다리는 중 멈추라는 신호(SIGTERM)를 받은 BFF 는 스스로 곧바로 카드를 「끊김」으로 바꾸고 끝난다', async ({ browser }) => {
  const id = await cutCard('두 번째 시험장 작업', '두 번째 시험장에 파일을 올린다')
  const r = await api('/browser/again', { method: 'POST', body: { taskId: id } })
  expect(r.status).toBe(200)
  await expect.poll(async () => (await cardOf(id))?.state, { timeout: 60_000 }).toBe('needs_input')
  const bff = S.bff
  const t0 = Date.now()
  bff.kill('SIGTERM')
  const ended = await bff.ended
  expect(Date.now() - t0).toBeLessThan(5000)
  expect(ended.code).toBe(143)
  // cut off by the server that stopped — before any new one started
  const c = await cardOf(id)
  expect(c).toMatchObject({ state: 'failed', need: 'restart' })
  expect(c.interrupted).toMatchObject({ by: 'stop', was: 'needs_input', question: QUESTION })
  expect((await choicesOf(id)).every((x) => x.content.state !== 'pending')).toBe(true)
  await startBff('3')
  const p = await open(browser, DESK)
  await expect(row(p, id).locator('.ctl .tt')).toHaveText('끊김 · 두 번째 시험장 작업', { timeout: 20_000 })
  await shot(p, 'f-bk-04-desk-stopped')
  await p.context().close()
  await sleep(200)
})
