// 채팅 「그래」로 한 지우기 승인도 기억 — 작업 카드에 한 줄 · 거두기(변경 openspec/changes/chat-approval-memory — 2026-12-12 사용자 결정
// 「기억 + 거두기 링크」). 스펙 browser-handoff 「기다리는 작업에 입력창으로 답한다」 · agent-browser 「되돌릴 수 없는 일은 처음 한 번만 묻는다 — 판단
// 차례와 승인 기억」.
//   F-CAM-01 에이전트가 시작한 작업의 첫 지우기 승인 카드에 입력창 「그래」 → 지우고 끝까지, 작업 카드에 「채팅 「그래」로 승인 — 다음부터 묻지 않음 ·
//            거두기」 → 다음 작업의 같은 사이트 지우기는 카드 없이 → 카드의 「거두기」 → 「거뒀어요」, 그다음 작업은 다시 묻는다(1280 낮 · 밤)
//   F-CAM-02 휴대폰(390): 보내기(공유) 승인 카드에 「그래」 → 카드 그대로 · 「작업 카드에서 눌러 주세요」 · 기억 없음
// 자기 스택(lib/localStack.js: BFF PRO_BACKGROUND=0 + Vite, 회사 chatmem-ui, 8985 · 5385 부터 빈 포트)에 가짜 모델 · 판정(앞단 모델 · 판정 서버 하나),
// 지어낸 노트북 사이트(server/test/fixtures/notebooks.mjs)로 돈다. 브라우저 작업은 그 BFF 의 진짜 Chromium 이 한다.
//   cd e2e && npx playwright test --project=feature tests/feature/chat-approval-memory.spec.js
// 사진: openspec/specs/agent-browser/e2e/results/cam*.png (CAM_SHOTS=<폴더> 로 바꿈)
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { test, expect } from '@playwright/test'
import { startStack, SERVER, freePort } from '../../lib/localStack.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const SHOTS = process.env.CAM_SHOTS || path.resolve(here, '../../../openspec/specs/agent-browser/e2e/results')
test.use({ channel: 'chromium', trace: 'off', video: 'off' })
test.describe.configure({ mode: 'serial' })

const NOWHERE = 'http://127.0.0.1:9'
const DESK = { viewport: { width: 1280, height: 800 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const SAID = '노트 사이트에서 노트북 정리해 줘'

// ---- the fake model and judge (one server) ----
const scripts = {}
const verdicts = []
const calls = { router: 0, judge: [], weighed: [] }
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
// a front model's reading, by the action's control (lib/browser.js: the action's judgment · the intent question · 「다음부터 묻지 않기」)
function weigh(user) {
  const question = /Question: (.*)/.exec(user)?.[1] || ''
  const keys = (user.split('\nOptions:\n')[1] || '').split('\n').map((l) => /^- ([a-z_0-9]+):/.exec(l)?.[1]).filter(Boolean)
  const control = /Control: "([^"]*)"/.exec(user)?.[1] || ''
  let p
  if (question.startsWith('What does this action do')) p = /삭제|delete/.test(control) ? { irreversible: 0.92, look: 0.08 } : /공유/.test(control) ? { send: 0.92, look: 0.08 } : { look: 0.94, own: 0.06 }
  else if (question.startsWith('Is this action within')) {
    p = keys.includes('confirm') && control === '삭제' ? { confirm: 0.92, outside: 0.08 }
      : keys.includes('by_approval') && /Removals they approved/.test(user) && /삭제|delete/.test(control) ? { by_approval: 0.92, outside: 0.08 } : { outside: 0.9, other_item: 0.1 }
  } else if (question.startsWith('Does this action delete')) p = /공유/.test(control) ? { other: 0.9, own_item: 0.1 } : { own_item: 0.92, other: 0.08 }
  else p = { [keys.at(-1) || 'other']: 1 }
  calls.weighed.push({ q: question.slice(0, 24), control, pick: Object.entries(p).sort((a, b) => b[1] - a[1])[0][0] })
  return Object.fromEntries(keys.map((k) => [k, Number(p[k]) || 0]))
}
const fakes = http.createServer(async (req, res) => {
  const b = await bodyOf(req)
  if (req.url.startsWith('/judge')) {
    const keys = (b.options || []).map((o) => o.key)
    const kind = kindOf(keys)
    calls.judge.push({ kind, keys })
    const v = verdicts.find((x) => x.kind === kind && String(b.state).includes(x.said))
    if (v) verdicts.splice(verdicts.indexOf(v), 1)
    const p = kind === 'wall' ? { ok: 1 } : kind === 'busy' ? { busy: 1 } : v?.p || (kind === 'room' ? { other: 1 } : kind === 'resume' ? { none: 1 } : kind === 'choose' ? { ask: 1 } : kind === 'active' ? { other: 1 } : keys.includes('soundcraft') ? { other: 1 } : { new: 1 })
    res.writeHead(200, { 'content-type': 'application/json' })
    return res.end(JSON.stringify({ probabilities: p, model: 'fake' }))
  }
  if (!req.url.includes('/chat/completions')) { res.writeHead(404); return res.end() }
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) return reply(res, { content: 'B' })
  if (sys.startsWith('You weigh one situation for an assistant.')) return reply(res, { content: JSON.stringify({ probabilities: weigh(String(b.messages?.[1]?.content || '')) }) })
  if (/Break a web task/.test(sys)) { const g = String(b.messages[1].content).split('\n')[0]; return reply(res, { content: JSON.stringify({ title: g.slice(0, 30), steps: ['목록 열기', '지우기', '확인'] }) }) }
  if (/^Name the website\(s\) the person's own words ask/.test(sys)) return reply(res, { content: JSON.stringify({ sites: ['127.0.0.1'], skills: [] }) })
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
function deleter(goal) {
  scripts[goal] = { i: 0, moves: [
    (b) => ['click', { i: lastPage(b).els.find((e) => e.text === 'more_vert').i }],
    (b) => ['click', { i: el(b, 'delete 삭제').i }],
    (b) => /^not done/.test(lastTool(b)) ? ['finish', { summary: '지우지 않았어요.' }] : ['click', { i: el(b, '삭제').i }],
    ['finish', { summary: '노트북 하나를 지웠어요.' }],
  ] }
}

async function pageAs(browser, opts, { night = false } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript((s) => { if (window.top === window) localStorage.setItem('pgpt-pro-session', s) }, JSON.stringify(P.session))
  await ctx.addInitScript((t) => { localStorage.setItem('pgpt-pro-theme', t) }, night ? 'dark' : 'light')
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
async function shot(p, name) {
  fs.mkdirSync(SHOTS, { recursive: true })
  await p.waitForTimeout(500)
  await p.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
async function room(title) {
  const [t] = await S.q(`insert into pro_threads(user_id, kind, title) values ($1,'project',$2) returning id`, [P.id, title])
  return t.id
}
async function agentTask(tid, goal, url, ago = 0) {
  const content = { title: goal, goal, url, startUrl: url, state: 'needs_review', need: 'other', byAgent: true, sites: ['127.0.0.1'], said: [SAID], saidOwn: [SAID],
    summary: '멈췄어요. 이어서 하라고 하면 이어 가요.', did: [{ text: '목록 열기' }], notes: ['목록을 봤다'], progress: { count: 1 } }
  const [m] = await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'agent','task',$2, now() - make_interval(secs => $3)) returning id`, [tid, JSON.stringify(content), ago])
  return m.id
}
const box = (p) => p.locator('.composer textarea').first()
async function say(p, text) {
  await box(p).fill(text)
  await box(p).press('Enter')
  await expect(p.locator('.row.r-user .bubble.user').filter({ hasText: text }).last()).toBeVisible({ timeout: 15000 })
}
const card = async (id) => (await S.q('select content from pro_messages where id=$1', [id]))[0]?.content || {}
const approvals = async (tid) => S.q(`select id, content from pro_messages where thread_id=$1 and kind='choice' and content->>'approval'='true' order by created_at`, [tid])
const memories = async () => ((await S.q('select browser_allows from pro_profile where user_id=$1', [P.id]))[0]?.browser_allows || []).filter((x) => x.host === '127.0.0.1')
const nb = () => `${site.url}/notebooks?names=${encodeURIComponent('제목 없는 노트북,AX 컨설팅 해설 1')}`
const taskCard = (p, id) => p.locator(`[data-id="${id}"]`).first()

test.beforeAll(async () => {
  FAKE_PORT = freePort(8986, 20)
  await new Promise((ok, no) => fakes.once('error', no).listen(FAKE_PORT, '127.0.0.1', ok))
  const { startNotebooks } = await import(pathToFileURL(path.join(SERVER, 'test/fixtures/notebooks.mjs')).href)
  site = await startNotebooks(freePort(9006, 20))
  S = await startStack({ tenant: 'chatmem-ui', apiFrom: 8985, webFrom: 5385, env: {
    PRO_JUDGE_URL: `http://127.0.0.1:${FAKE_PORT}/judge`, PRO_JUDGE_LLM: '1', PRO_LLM_BASE_URL: `http://127.0.0.1:${FAKE_PORT}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_FRONT_MODEL: 'front-scripted',
    PRO_CONTEXT_ROUTER_URL: '', PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE,
    PRO_BROWSER_PRIVATE_ALLOW: '127.0.0.1,localhost', PRO_BROWSER_PARALLEL: '1',
    PRO_ONTOLOGY_BOLT_URL: 'bolt://127.0.0.1:9', PRO_BROWSER_PROFILES: fs.mkdtempSync(path.join(os.tmpdir(), 'cam-profiles-')), PRO_BROWSER_SKILLS_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'cam-skills-')) } })
  P = await S.person('pro-rt-chatmem-ui-a@uengine.org', '윤가람')
  await S.join(P)
  await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P.id])
  await S.q(`delete from pro_threads where user_id=$1`, [P.id])
  await S.q(`update pro_profile set browser_allows='[]'::jsonb where user_id=$1`, [P.id])
})
test.afterAll(async () => {
  if (S) {
    fs.writeFileSync(path.join(os.tmpdir(), 'cam-bff.log'), S.logs.join(''))
    await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P?.id]).catch(() => {})
    await S.q(`delete from pro_threads where user_id=$1`, [P?.id]).catch(() => {})
    await S.q(`update pro_profile set browser_allows='[]'::jsonb where user_id=$1`, [P?.id]).catch(() => {})
    await S.stop()
  }
  await site?.close()
  await new Promise((ok) => { fakes.closeAllConnections?.(); fakes.close(ok) })
})

test('F-CAM-01 입력창 「그래」로 승인한 지우기는 기억되고 작업 카드에 한 줄 · 거두기 — 다음 작업은 묻지 않고, 거둔 뒤에는 다시 묻는다', async ({ browser }) => {
  const p = await pageAs(browser, DESK)
  const tid = await room('노트북 정리 방')
  const a = await agentTask(tid, '노트북 정리 A', nb(), 120)
  deleter('노트북 정리 A')
  await p.goto(`/projects/${tid}`)
  await expect(box(p)).toBeVisible({ timeout: 20000 })
  verdicts.push({ kind: 'resume', said: '이어서 해', p: { only0: 0.88, none: 0.1 } })
  await say(p, '이어서 해')
  // the first removal asks once — 「다음부터 묻지 않기」 on its card
  await expect(p.getByTestId('task-remember-label').last()).toBeVisible({ timeout: 30000 })
  // 「그래」 typed in the chat: that card's approval, kept as the memory
  verdicts.push({ kind: 'active', said: '그래', p: { approve: 0.9, decline: 0.02, steer: 0.04, replace: 0.02, other: 0.02 } })
  await say(p, '그래')
  await expect(p.locator('.row.r-agent.k-text').filter({ hasText: "'노트북 정리 A' 작업의 승인 카드에 「승인」으로 답했어요. 이어서 해요." })).toBeVisible({ timeout: 20000 })
  await expect.poll(async () => (await card(a)).state, { timeout: 40000 }).toBe('done')
  const kept = await memories()
  expect(kept.map((x) => x.via)).toEqual(['chat'])
  const note = taskCard(p, a).getByTestId('task-allow-note')
  await expect(note).toContainText('채팅 「그래」로 승인 —', { timeout: 15000 })
  await expect(note).toContainText('다음부터 묻지 않음')
  await expect(note.getByTestId('task-allow-revoke')).toHaveText('거두기')
  await note.scrollIntoViewIfNeeded()
  await shot(p, 'cam01-chat-approved-remembered-1280')
  // the next task on the same site: no card
  const b = await agentTask(tid, '노트북 정리 B', nb())
  deleter('노트북 정리 B')
  verdicts.push({ kind: 'resume', said: '다음 것도 이어서 해', p: { only0: 0.88, none: 0.1 } })
  await say(p, '다음 것도 이어서 해')
  await expect.poll(async () => (await card(b)).state, { timeout: 40000 }).toBe('done')
  expect((await approvals(tid)).length).toBe(1)
  await expect(p.locator('.row.r-agent').filter({ hasText: '노트북 하나를 지웠어요.' }).last()).toBeVisible({ timeout: 20000 })
  await shot(p, 'cam01-next-task-no-card-1280')
  // 「거두기」 on task A's line: that memory goes, the line says so
  await note.scrollIntoViewIfNeeded()
  await note.getByTestId('task-allow-revoke').click()
  await expect(note).toContainText('거뒀어요 · 다음 지우기는 다시 물어요', { timeout: 15000 })
  await expect.poll(async () => (await memories()).length, { timeout: 10000 }).toBe(0)
  await shot(p, 'cam01-revoked-1280')
  // the task after: asks again
  const c = await agentTask(tid, '노트북 정리 C', nb())
  deleter('노트북 정리 C')
  verdicts.push({ kind: 'resume', said: '마지막 것도 이어서 해', p: { only0: 0.88, none: 0.1 } })
  await say(p, '마지막 것도 이어서 해')
  await expect.poll(async () => (await approvals(tid)).filter((x) => x.content.state === 'pending').length, { timeout: 40000 }).toBe(1)
  await expect(taskCard(p, c).getByTestId('task-inline')).toBeVisible({ timeout: 20000 })
  await taskCard(p, c).scrollIntoViewIfNeeded()
  await shot(p, 'cam01-asks-again-1280')
  await taskCard(p, c).getByTestId('task-decline').click()
  await expect.poll(async () => (await card(c)).state, { timeout: 40000 }).toBe('done')
  expect(await noOverflow(p)).toBe(true)
  expect(p.errors).toEqual([])
  // night
  const n = await pageAs(browser, DESK, { night: true })
  await n.goto(`/projects/${tid}`)
  await taskCard(n, a).getByTestId('task-allow-note').scrollIntoViewIfNeeded()
  await expect(taskCard(n, a).getByTestId('task-allow-note')).toContainText('거뒀어요', { timeout: 20000 })
  await shot(n, 'cam01-revoked-night-1280')
  await n.context().close()
  await p.context().close()
})

test('F-CAM-02 휴대폰: 보내기(공유) 승인 카드에 「그래」 → 카드 그대로 · 「작업 카드에서 눌러 주세요」 · 기억 없음', async ({ browser }) => {
  const p = await pageAs(browser, PHONE)
  const tid = await room('노트북 공유 방')
  const t = await agentTask(tid, '노트북 공유', `${site.url}/share`)
  scripts['노트북 공유'] = { i: 0, moves: [(b) => ['click', { i: el(b, '공유').i }], (b) => ['finish', { summary: /^not done/.test(lastTool(b)) ? '공유하지 않았어요.' : '공유했어요.' }]] }
  await p.goto(`/projects/${tid}`)
  await expect(box(p)).toBeVisible({ timeout: 20000 })
  verdicts.push({ kind: 'resume', said: '이어서 해', p: { only0: 0.88, none: 0.1 } })
  await say(p, '이어서 해')
  await expect.poll(async () => (await approvals(tid)).filter((x) => x.content.state === 'pending').length, { timeout: 40000 }).toBe(1)
  expect((await approvals(tid))[0].content.remember ?? null).toBe(null)
  verdicts.push({ kind: 'active', said: '그래', p: { steer: 0.8, replace: 0.05, other: 0.15 } })
  const j0 = calls.judge.length
  await say(p, '그래')
  await expect(p.locator('.row.r-agent.k-text').filter({ hasText: '작업 카드에서 눌러 주세요' })).toBeVisible({ timeout: 20000 })
  expect(calls.judge.slice(j0).find((x) => x.kind === 'active').keys).not.toContain('approve')
  await p.waitForTimeout(1000)
  expect((await approvals(tid))[0].content.state).toBe('pending')
  expect(await memories()).toEqual([])
  await shot(p, 'cam02-send-press-only-390')
  expect(await noOverflow(p)).toBe(true)
  await taskCard(p, t).getByTestId('task-decline').click()
  await expect.poll(async () => (await card(t)).state, { timeout: 40000 }).toBe('done')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-CAM-03 이미 사라진 기억의 「거두기」 → 오류 없이 「이미 거둬졌어요」 · 같은 사이트에 다른 기억이 남으면 그렇다고 말한다', async ({ browser }) => {
  const p = await pageAs(browser, DESK)
  const tid = await room('지난 정리 방')
  const t = await agentTask(tid, '지난 노트북 정리', nb())
  const gone = '00000000-0000-4000-8000-000000000000'
  await S.q(`update pro_messages set content = content || $2::jsonb where id=$1`, [t, JSON.stringify({ state: 'done', summary: '노트북 하나를 지웠어요.', allowNotes: [{ site: '127.0.0.1', said: '응 지워', at: new Date().toISOString(), id: gone }] })])
  await p.goto(`/projects/${tid}`)
  const note = taskCard(p, t).getByTestId('task-allow-note')
  await expect(note).toContainText('채팅 「응 지워」로 승인 —', { timeout: 20000 })
  await note.getByTestId('task-allow-revoke').click()
  await expect(note).toContainText('이미 거둬졌어요', { timeout: 15000 })
  await expect(note).not.toContainText('다시 물어요')
  await expect(p.getByTestId('task-allow-error')).toHaveCount(0)
  await note.scrollIntoViewIfNeeded()
  await shot(p, 'cam03-gone-already-1280')
  // a chat line taken back while a card's approval of the same site is still remembered: the line says it is left, not 「다시 물어요」
  const at = new Date().toISOString()
  const mine = { id: '11111111-1111-4111-8111-111111111111', host: '127.0.0.1', line: '「삭제」을(를) 누를까요?', at, cls: 'irreversible', tenant: S.tenant, task: null, via: 'chat' }
  const other = { id: '22222222-2222-4222-8222-222222222222', host: '127.0.0.1', line: '「delete 삭제」을(를) 누를까요?', at, cls: 'irreversible', tenant: S.tenant, task: null }
  await S.q(`update pro_profile set browser_allows=$2::jsonb where user_id=$1`, [P.id, JSON.stringify([other, mine])])
  const t2 = await agentTask(tid, '또 다른 노트북 정리', nb())
  await S.q(`update pro_messages set content = content || $2::jsonb where id=$1`, [t2, JSON.stringify({ state: 'done', summary: '노트북 하나를 지웠어요.', allowNotes: [{ site: '127.0.0.1', said: '그래', at, id: mine.id }] })])
  await p.reload()
  // (the line taken back as gone stays so after a reload — kept on the card)
  await expect(note).toContainText('이미 거둬졌어요', { timeout: 20000 })
  await expect(note.getByTestId('task-allow-revoke')).toHaveCount(0)
  const note2 = taskCard(p, t2).getByTestId('task-allow-note')
  await expect(note2).toContainText('다음부터 묻지 않음', { timeout: 20000 })
  await note2.getByTestId('task-allow-revoke').click()
  await expect(note2.getByTestId('task-allow-left')).toHaveText('거뒀어요 · 이 사이트의 다른 기억 1줄은 남아 있어요(설정 › 지우기 승인 기억)', { timeout: 15000 })
  expect((await memories()).map((x) => x.id)).toEqual([other.id])
  await note2.scrollIntoViewIfNeeded()
  await shot(p, 'cam03-other-left-1280')
  await S.q(`update pro_profile set browser_allows='[]'::jsonb where user_id=$1`, [P.id])
  expect(p.errors).toEqual([])
  await p.context().close()
})
