// 브라우저 작업에 보낸 뒤의 말 아래로 그 작업 카드가 온다 (change local-agent-followup-progress, 2026-12-17 사용자 「이 방식을 브라우저 유즈
// 창을 재사용하는 경우에도 적용하면 좋겠다」 — 내 PC 의 실행 카드처럼, 같은 브라우저 · 같은 카드로 이어 가는 작업의 카드도 그 작업에 간
// 가장 최근 말 바로 아래에 보이고, 받은 말 · 진행 · 결과가 거기서 이어진다. 저장된 메시지 순서는 그대로 — 화면만, src/localFollowup.js).
//   F-BFP-01 돌던 작업에 준 지시 → 그 말 바로 아래로 카드, 「받은 지시」, 끝난 뒤 · 새로 고침 뒤에도 같은 자리, 결과 파일은 그 아래 (1280)
//   F-BFP-02 사람을 기다리는 작업(고정되지 않는 카드)에 입력창으로 답 → 그 답 바로 아래로 카드, 「채팅으로 답함」, 끝까지 (1280)
//   F-BFP-03 멈춘 작업을 말로 이어서 → 같은 카드가 그 말 바로 아래로 와서 다시 돈다, 새 카드 없음 (1280)
//   F-BFP-04 휴대폰(390) 밝게 · 밤: F-BFP-01 의 방 — 지시 바로 아래 카드, 옆으로 넘치지 않음
// 자기 스택(lib/localStack.js: BFF PRO_BACKGROUND=0 + Vite, 회사 bfollow-ui, 19710 · 19720 부터 빈 포트)에 가짜 모델 · 판정(:19700),
// 지어낸 사이트(:19701, server/test/fixtures/notebooks.mjs). 브라우저 작업은 그 BFF 의 진짜 Chromium 이 한다(F-BQ 와 같은 대역).
//   cd e2e && npx playwright test --project=feature tests/feature/browser-followup-place.spec.js
// BFP_BEFORE=1: 자리를 단언하지 않고 적기만 한다(바뀌기 전 코드에서 지금 모습을 재현할 때) · 사진: openspec/specs/browser-handoff/shots/bfp*.png
// (BFP_SHOTS=<폴더> 로 바꿈)
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { test, expect } from '@playwright/test'
import { startStack, SERVER } from '../../lib/localStack.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const SHOTS = process.env.BFP_SHOTS || path.resolve(here, '../../../openspec/specs/browser-handoff/shots')
const BEFORE = process.env.BFP_BEFORE === '1'
test.use({ channel: 'chromium', trace: 'off', video: 'off' })
test.describe.configure({ mode: 'serial' })

const NOWHERE = 'http://127.0.0.1:9'
const FAKE_PORT = Number(process.env.BFP_FAKE_PORT) || 19700, SITE_PORT = FAKE_PORT + 1
const DESK = { viewport: { width: 1280, height: 800 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const Q = '기존 노트북 중 어느 것에 만들까요? 목록에 없으면 아까 쓰던 소스를 알려 주세요.'
const OPTS = ['출장 정리 노트', '세미나 준비 노트']

// ---- the fake model and judge (one server) — as browser-queue-answers.spec.js ----
const routes = {}, scripts = {}, titles = {}, verdicts = []
const calls = { router: 0, judge: [] }
const placed = [] // BEFORE: where each card stood
let site, S, P, steeredRoom
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
const reply = (res, message) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', ...message }, finish_reason: 'stop' }] })) }
const tool = (res, name, args) => reply(res, { content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
const lastPage = (b) => { const m = [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); return m ? JSON.parse(m.content.split('\n')[0]) : { els: [], text: '' } }
const lastTool = (b) => String([...b.messages].reverse().find((m) => m.role === 'tool')?.content || '')
const pick = (b, text) => lastPage(b).els.find((e) => e.text === text)?.i
const kindOf = (keys) => keys.includes('set_rule') ? 'room' : keys.includes('steer') && keys.includes('replace') ? 'active'
  : keys.includes('none') && keys.some((k) => /^(then|only|more)\d+$/.test(k)) ? 'resume' : keys.includes('none') && keys.some((k) => /^f\d+$/.test(k)) ? 'file'
    : keys.includes('named') && keys.includes('not') ? 'upload'
      : keys.includes('login_needed') ? 'wall' : keys.includes('idle') ? 'busy' : 'other'
const fakes = http.createServer(async (req, res) => {
  const b = await bodyOf(req)
  if (req.url.startsWith('/judge')) {
    const kind = kindOf((b.options || []).map((o) => o.key))
    calls.judge.push({ kind, state: b.state, keys: (b.options || []).map((o) => o.key) })
    const v = verdicts.find((x) => x.kind === kind && String(b.state).includes(x.said))
    if (v) verdicts.splice(verdicts.indexOf(v), 1)
    const p = kind === 'wall' ? { ok: 1 } : kind === 'busy' ? { busy: 1 } : v?.p || (kind === 'room' ? { other: 1 } : ['resume', 'file'].includes(kind) ? { none: 1 } : kind === 'active' ? { other: 1 } : kind === 'upload' ? { not: 1 } : { neither: 1 })
    res.writeHead(200, { 'content-type': 'application/json' })
    return res.end(JSON.stringify({ probabilities: p, model: 'fake' }))
  }
  if (!req.url.includes('/chat/completions')) { res.writeHead(404); return res.end() }
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) return reply(res, { content: 'B' })
  if (/Break a web task/.test(sys)) { const g = String(b.messages[1].content).split('\n')[0]; return reply(res, { content: JSON.stringify({ title: titles[g] || g.slice(0, 30), steps: ['열기', '하기', '확인'] }) }) }
  const names = (b.tools || []).map((t) => t.function.name)
  if (names.includes('browser_task')) {
    calls.router++
    const said = String([...b.messages].reverse().find((m) => m.role === 'user')?.content || '').split('\n\n')[0]
    const r = Object.entries(routes).find(([k]) => said.includes(k))?.[1]
    return r ? tool(res, 'browser_task', r) : reply(res, { content: 'DELEGATE' })
  }
  if (names.includes('finish')) {
    const goal = (/Goal: (.*)/.exec(sys)?.[1] || '').trim()
    const s = scripts[goal]
    if (!s) return tool(res, 'finish', { summary: '끝났어요.' })
    if (b.tool_choice?.function?.name === 'finish') return tool(res, 'finish', { summary: '끝났어요.' })
    const move = s.moves[Math.min(s.i++, s.moves.length - 1)]
    if (move === 'hang') return
    const [name, args] = typeof move === 'function' ? move(b) : move
    return tool(res, name, args)
  }
  return reply(res, { content: b.response_format ? '{}' : 'DELEGATE' })
})

async function pageAs(browser, opts, theme = 'light') {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => { if (window.top === window) { localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', th) } }, [JSON.stringify(P.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
async function shot(p, name) {
  fs.mkdirSync(SHOTS, { recursive: true })
  await p.waitForTimeout(600)
  await p.screenshot({ path: path.join(SHOTS, `${BEFORE ? 'before-' : ''}${name}.png`) })
}
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
async function room(title) {
  const [t] = await S.q(`insert into pro_threads(user_id, kind, title) values ($1,'project',$2) returning id`, [P.id, title])
  return t.id
}
const box = (p) => p.locator('.composer textarea').first()
// (a fresh Vite dev server optimizes its dependencies on the first page and reloads it: wait for the composer, once more after a reload)
async function open(p, url) {
  await p.goto(url)
  if (await box(p).isVisible({ timeout: 45000 }).catch(() => false)) return
  try { await box(p).waitFor({ timeout: 45000 }) } catch { await p.reload(); await box(p).waitFor({ timeout: 60000 }) }
}
const userRow = (p, text) => p.locator('.row.r-user').filter({ hasText: text }).last()
async function say(p, text) {
  await box(p).fill(text)
  await box(p).press('Enter')
  await expect(userRow(p, text)).toBeVisible({ timeout: 15000 })
  await expect.poll(async () => (await S.q(`select 1 from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.role='user' and m.content->>'text'=$2`, [P.id, text])).length, { timeout: 15000 }).toBeGreaterThan(0)
}
const taskRow = async (tid, title) => (await S.q(`select id, content from pro_messages where thread_id=$1 and kind='task' and content->>'title'=$2 order by created_at desc limit 1`, [tid, title]))[0]
const tasksOf = async (tid) => S.q(`select id, content from pro_messages where thread_id=$1 and kind='task' order by created_at`, [tid])
const waitTask = (tid, title, ok, ms = 60000) => expect.poll(async () => ok((await taskRow(tid, title))?.content || {}), { timeout: ms }).toBe(true)
// the row right after the person's words: that task's card? (its message id — the card row's data-id)
const cardRightAfter = async (p, text, taskId) => {
  const next = userRow(p, text).locator('xpath=following-sibling::*[@data-id][1]')
  return (await next.getAttribute('data-id').catch(() => null)) === String(taskId) && /k-task/.test(await next.getAttribute('class').catch(() => '') || '')
}
// the card is right under those words (BEFORE: only noted, with the picture)
async function expectUnder(p, text, taskId, name) {
  if (BEFORE) { const at = await cardRightAfter(p, text, taskId); placed.push({ name, under: at }); console.log(`[bfp-before] ${name}: card right under the words = ${at}`); return }
  await expect.poll(() => cardRightAfter(p, text, taskId), { timeout: 15000 }).toBe(true)
}
const cardOf = (p, taskId) => p.locator(`.row.k-task[data-id="${taskId}"]`)

test.beforeAll(async () => {
  await new Promise((ok, no) => fakes.once('error', no).listen(FAKE_PORT, '127.0.0.1', ok))
  const { startNotebooks } = await import(pathToFileURL(path.join(SERVER, 'test/fixtures/notebooks.mjs')).href)
  site = await startNotebooks(SITE_PORT)
  S = await startStack({ tenant: 'bfollow-ui', apiFrom: Number(process.env.RT_API_FROM) || 19710, webFrom: Number(process.env.RT_WEB_FROM) || 19720, env: {
    PRO_JUDGE_URL: `http://127.0.0.1:${FAKE_PORT}/judge`, PRO_JUDGE_LLM: '0', PRO_LLM_BASE_URL: `http://127.0.0.1:${FAKE_PORT}/v1`, PRO_LLM_API_KEY: 'test',
    PRO_CONTEXT_ROUTER_URL: '', PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE,
    PRO_ONTOLOGY_BOLT_URL: 'bolt://127.0.0.1:9', PRO_BROWSER_PROFILES: fs.mkdtempSync(path.join(os.tmpdir(), 'bfp-profiles-')), PRO_BROWSER_SKILLS_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'bfp-skills-')),
    // (the made-up site is on this machine: the server's browser opens it — lib/privateNet.js)
    PRO_BROWSER_PRIVATE_ALLOW: '127.0.0.1,localhost' } })
  P = await S.person('pro-rt-bfollow-ui-a@uengine.org', '윤가람')
  await S.join(P)
  await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P.id])
  await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [P.id])
})
test.afterAll(async () => {
  if (BEFORE) fs.writeFileSync(path.join(os.tmpdir(), 'bfp-before.json'), JSON.stringify(placed, null, 1))
  if (S) {
    fs.writeFileSync(path.join(os.tmpdir(), 'bfp-bff.log'), S.logs.join(''))
    await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P?.id]).catch(() => {})
    await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [P?.id]).catch(() => {})
    await S.stop()
  }
  await site?.close()
  await new Promise((ok) => { fakes.closeAllConnections?.(); fakes.close(ok) })
})

const STEER = '이 사이트는 로그인이 필요하니, 글을 PDF로 저장해서 노트북에 파일로 올려 줘.'
test('F-BFP-01 돌던 브라우저 작업에 준 지시 → 그 말 바로 아래로 같은 카드, 「받은 지시」, 끝난 뒤 · 새로 고침 뒤에도 같은 자리', async ({ browser }) => {
  const p = await pageAs(browser, DESK)
  const tid = steeredRoom = await room('출장 자료 정리')
  await open(p, `/projects/${tid}`)
  const goal = '노트북 새로 만들고 글을 소스로 추가'
  titles[goal] = goal
  const article = `${site.url}/article?host=blocked`
  const byType = (b, type) => lastPage(b).els.find((e) => e.type === type)?.i
  scripts[goal] = { i: 0, moves: [
    (b) => ['click', { i: pick(b, '웹사이트') }],
    (b) => ['type', { i: pick(b, 'URL 붙여넣기'), text: article }],
    (b) => ['click', { i: pick(b, '삽입') }],
    ['wait_for_page', { minutes: 2, gone_text: '소스 0개' }],
    ['goto', { url: article }],
    ['save_pdf', { name: '출장 정리 가이드' }],
    ['goto', { url: `${site.url}/nb` }],
    (b) => ['click', { i: pick(b, '파일 업로드') }],
    (b) => ['attach_file', { i: byType(b, 'file'), name: '출장 정리 가이드.pdf' }],
    ['wait_for_page', { minutes: 0.2, until_text: '소스 1개' }],
    ['finish', { summary: '글을 PDF로 저장해 「출장 정리 가이드.pdf」 소스로 넣었어요.' }],
  ] }
  routes['노트북에 넣어 줘'] = { goal, start_url: `${site.url}/nb`, ack: '네, 노트북을 만들고 그 글을 소스로 넣을게요.' }
  await say(p, `이 글 노트북에 넣어 줘 ${article}`)
  await expect.poll(() => scripts[goal].i, { timeout: 30000 }).toBeGreaterThanOrEqual(4)
  const t = await taskRow(tid, goal)
  await p.waitForTimeout(1500)
  verdicts.push({ kind: 'active', said: '로그인이 필요하니', p: { steer: 0.88, replace: 0.04, other: 0.08 } })
  verdicts.push({ kind: 'upload', said: '로그인이 필요하니', p: { named: 0.9, not: 0.1 } })
  await say(p, STEER)
  await expect(p.locator('.row.r-agent.k-text').filter({ hasText: `'${goal}' 작업에 그대로 전했어요.` })).toBeVisible({ timeout: 20000 })
  await expectUnder(p, STEER, t.id, 'steered')
  const heard = cardOf(p, t.id).getByTestId('task-heard')
  await expect(heard).toContainText('받은 지시')
  await expect(heard).toContainText('로그인이 필요하니')
  await userRow(p, STEER).scrollIntoViewIfNeeded()
  await shot(p, 'bfp01-steered-1280')
  await waitTask(tid, goal, (c) => c.state === 'done')
  await expect(p.locator('.row.k-file').filter({ hasText: '출장 정리 가이드.pdf' })).toBeVisible({ timeout: 20000 })
  await expectUnder(p, STEER, t.id, 'done')
  await shot(p, 'bfp01-done-1280')
  // (the words keep their mark on the server: a reload shows the card in the same place)
  if (!BEFORE) expect((await S.q(`select content->>'toTask' as to from pro_messages where thread_id=$1 and role='user' and content->>'text'=$2`, [tid, STEER]))[0]?.to).toBe(String(t.id))
  await p.reload()
  await expect(cardOf(p, t.id)).toBeVisible({ timeout: 20000 })
  await expectUnder(p, STEER, t.id, 'reload')
  expect((await tasksOf(tid)).length).toBe(1)
  expect(p.errors).toEqual([])
})

test('F-BFP-02 사람을 기다리는 작업에 입력창으로 답 → 그 답 바로 아래로 카드, 「채팅으로 답함」, 끝까지', async ({ browser }) => {
  const p = await pageAs(browser, DESK)
  const tid = await room('세미나 노트')
  await open(p, `/projects/${tid}`)
  const goal = '노트북에 링크 정리'
  titles[goal] = '노트북에 링크 정리'
  scripts[goal] = { i: 0, moves: [['need_user', { reason: Q, options: OPTS }], (b) => ['note', { text: `받은 답: ${lastTool(b)}` }], ['wait_for_page', { minutes: 0.08, gone_text: '노트 사이트' }], ['finish', { summary: '「세미나 준비 노트」에 링크를 정리했어요.' }]] }
  routes['노트 정리해 줘'] = { goal, start_url: `${site.url}/ask`, ack: '노트 사이트에서 할게요.' }
  await say(p, '이 링크로 노트 정리해 줘')
  await waitTask(tid, goal, (c) => c.state === 'needs_input')
  const t = await taskRow(tid, goal)
  // (the person reads something else meanwhile — the card waiting up there is not pinned: it scrolls away with the chat)
  await say(p, '세미나는 다음 주 화요일이야')
  const answer = '세미나 준비 노트에 넣어 줘'
  verdicts.push({ kind: 'active', said: answer, p: { o0: 0.02, o1: 0.9, answer: 0.04, steer: 0.02, replace: 0.01, other: 0.01 } })
  await say(p, answer)
  await expectUnder(p, answer, t.id, 'answered')
  await userRow(p, answer).scrollIntoViewIfNeeded()
  await shot(p, 'bfp02-answered-1280')
  await waitTask(tid, goal, (c) => c.state === 'done')
  await expectUnder(p, answer, t.id, 'answered-done')
  await shot(p, 'bfp02-done-1280')
  expect((await tasksOf(tid)).length).toBe(1)
  expect(p.errors).toEqual([])
})

test('F-BFP-03 멈춘 작업을 말로 이어서 → 같은 카드가 그 말 바로 아래로 와서 다시 돈다, 새 카드 없음', async ({ browser }) => {
  const p = await pageAs(browser, DESK)
  const tid = await room('노트북 정리')
  await open(p, `/projects/${tid}`)
  const del = "'제목 없음' 노트북 정리"
  titles[del] = del
  const deleter = (b) => { const els = lastPage(b).els; const e = ['삭제', 'delete 삭제', 'more_vert'].map((x) => els.find((y) => y.text === x)).find(Boolean); return e ? ['click', { i: e.i }] : ['finish', { summary: "'제목 없음' 노트북을 모두 정리했어요." }] }
  scripts[del] = { i: 0, moves: [deleter, deleter, deleter, 'hang'] }
  routes['제목 없음 노트북 지워'] = { goal: del, start_url: `${site.url}/notebooks?n=5`, ack: "네, '제목 없음' 노트북을 정리할게요." }
  await say(p, '노트 사이트에서 제목 없음 노트북 지워 줘')
  await expect.poll(() => scripts[del].i, { timeout: 30000 }).toBeGreaterThanOrEqual(4)
  const t = await taskRow(tid, del)
  await cardOf(p, t.id).getByRole('button', { name: '작업 취소' }).click()
  await waitTask(tid, del, (c) => c.state === 'cancelled')
  await say(p, '그 사이에 다른 노트도 확인했어')
  scripts[del] = { i: 0, moves: [deleter] }
  const again = '아까 멈춘 노트북 정리 마저 해 줘'
  verdicts.push({ kind: 'resume', said: again, p: { then0: 0.02, only0: 0.92, more0: 0.03, none: 0.03 } })
  await say(p, again)
  await expectUnder(p, again, t.id, 'resumed')
  await userRow(p, again).scrollIntoViewIfNeeded()
  await shot(p, 'bfp03-resumed-1280')
  await waitTask(tid, del, (c) => c.state === 'done')
  expect((await taskRow(tid, del)).id).toBe(t.id)
  expect((await tasksOf(tid)).length).toBe(1)
  await expectUnder(p, again, t.id, 'resumed-done')
  expect(p.errors).toEqual([])
})

test('F-BFP-04 휴대폰(390) 밝게 · 밤 — 지시 바로 아래 카드, 옆으로 넘치지 않음', async ({ browser }) => {
  const [t] = await tasksOf(steeredRoom)
  for (const theme of ['light', 'dark']) {
    const p = await pageAs(browser, PHONE, theme)
    await open(p, `/projects/${steeredRoom}`)
    await expect(cardOf(p, t.id)).toBeVisible({ timeout: 20000 })
    await expectUnder(p, STEER, t.id, `phone-${theme}`)
    expect(await noOverflow(p)).toBe(true)
    await userRow(p, STEER).scrollIntoViewIfNeeded()
    await shot(p, `bfp04-phone-${theme}`)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})
