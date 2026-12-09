// 「다시 시도 · 그만두기」 카드는 움직임이 없는 시간이 기준(기본 10분, PRO_BROWSER_STALL_MS)에 닿아야 뜬다 — 2026-12-09 사용자
// 「… 이렇게 오래 걸릴 때 나오는 요 팝업은 … 10분 이상 걸릴 때 그때 트리거 되도록 해주자」(스펙 browser-handoff 「걸음마다 한도가 있고,
// 멈춘 것처럼 보이지 않는다」, 변경 openspec/changes/stall-card-after-10min).
// 자기 스택(lib/localStack.js: BFF PRO_BACKGROUND=0 + Vite, 회사 stall10-ui)의 BFF 를 PRO_BROWSER_STALL_MS=30000 으로 띄운다 — 시험이라 기준을
// 10분 대신 30초로 줄였다(기본값 10분은 단위 시험 browserSteps.test.js 가 본다). 가짜 모델 · 판정, 지어낸 노트 사이트(이 파일의 작은 서버,
// 「오디오 오버뷰 생성 중...」이 시험이 끝내라고 할 때까지 남는다). 브라우저 작업은 그 BFF 의 진짜 Chromium 이 한다.
//   F-SC10-01 PC 1280: 1분짜리 기다리기 — 기준(30초) 전에는 카드 없이 진행 알약만(25초까지. 고치기 전 코드는 20초에 카드가 떴다),
//             기준이 지나면 카드(무엇 · 몇 초째 · 「다시 시도」 · 「그만두기」) → 「그만두기」로 바로 취소
//   F-SC10-02 휴대폰 390: 기준이 지나 뜬 카드의 「다시 시도」 → 카드가 사라지고 같은 것을 처음부터 다시 기다리며 카드는 곧바로 다시 뜨지 않는다,
//             생성이 끝나면 작업이 끝난다
//   F-SC10-03 휴대폰 390 · 밤 테마: 기다리기 한도(12초)가 기준보다 짧아 같은 것을 거듭 기다려도 — 처음 기다리기 시작한 때부터 세어 기준에
//             카드(「(12초 더)」). 고치기 전 코드는 한도마다 시계가 처음부터 다시 돌아 카드가 끝내 뜨지 않았다
//   cd e2e && npx playwright test --project=feature tests/feature/stall-card-after-10min.spec.js
// 사진: openspec/specs/browser-handoff/e2e/results/stall10-*.png (SC10_SHOTS=<폴더> 로 바꿈)
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { test, expect } from '@playwright/test'
import { startStack } from '../../lib/localStack.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const SHOTS = process.env.SC10_SHOTS || path.resolve(here, '../../../openspec/specs/browser-handoff/e2e/results')
// (no trace: Vite serves this repository and reloads every open page when a trace writes its .html resources under e2e/reports)
test.use({ channel: 'chromium', trace: 'off', video: 'off' })
test.describe.configure({ mode: 'serial' })

const STALL_MS = 30_000 // the stack's PRO_BROWSER_STALL_MS (the default is 10 minutes)
const NOWHERE = 'http://127.0.0.1:9'
const DESK = { viewport: { width: 1280, height: 800 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const GONE = '오디오 오버뷰 생성 중'
const WAITING = `「${GONE}」 사라지기를 기다리는 중`

// ---- the made-up notebook site: 「오디오 오버뷰 생성 중...」 stays until the test says the job is done ----
const jobs = {}
const PAGE = `<!doctype html><html lang="ko"><meta charset="utf-8"><title>가나정밀 분기 보고 - 노트 스튜디오</title>
<body style="margin:0;display:flex;gap:20px;font:15px sans-serif;padding:20px">
<section style="width:220px"><h2>출처</h2><div>3분기 생산 회의록.pdf</div><div>설비 점검 일지.pdf</div></section>
<main style="flex:1"><h1>가나정밀 분기 보고</h1><p>3분기 생산 회의록과 설비 점검 일지를 바탕으로 만든 노트북입니다. 이 글은 시험용으로 지어낸 것입니다.</p></main>
<aside style="width:260px"><h2>스튜디오</h2><button>AI 오디오 오버뷰</button><div id="st" style="margin-top:12px">${GONE}...</div></aside>
<script>const job = new URLSearchParams(location.search).get('job')
setInterval(async () => { const r = await fetch('/state?job=' + job).then((x) => x.json()).catch(() => ({})); if (r.done) document.getElementById('st').textContent = '오디오 오버뷰 · 준비됨' }, 1000)</script>
</body></html>`
const site = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x')
  if (u.pathname === '/state') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ done: !!jobs[u.searchParams.get('job')] })) }
  res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' })
  res.end(PAGE)
})

// ---- the fake model and judge (one server): the router by the person's words, the browser agent by its goal ----
const routes = {} // words the person sends → browser_task arguments
const scripts = {} // goal → { i, moves }
const titles = {} // goal → plan title
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
const reply = (res, message) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', ...message }, finish_reason: 'stop' }] })) }
const tool = (res, name, args) => reply(res, { content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
const kindOf = (keys) => keys.includes('set_rule') ? 'room' : keys.includes('steer') && keys.includes('replace') ? 'active'
  : keys.includes('none') && keys.some((k) => /^(then|only|more)\d+$/.test(k)) ? 'resume' : keys.includes('none') && keys.some((k) => /^f\d+$/.test(k)) ? 'file'
    : keys.includes('named') && keys.includes('not') ? 'upload'
      : keys.includes('login_needed') ? 'wall' : keys.includes('idle') ? 'busy' : 'other'
const fakes = http.createServer(async (req, res) => {
  const b = await bodyOf(req)
  if (req.url.startsWith('/judge')) {
    const kind = kindOf((b.options || []).map((o) => o.key))
    const p = kind === 'wall' ? { ok: 1 } : kind === 'busy' ? { busy: 1 } : kind === 'room' ? { other: 1 } : ['resume', 'file'].includes(kind) ? { none: 1 } : kind === 'active' ? { other: 1 } : kind === 'upload' ? { not: 1 } : { new: 1 }
    res.writeHead(200, { 'content-type': 'application/json' })
    return res.end(JSON.stringify({ probabilities: p, model: 'fake' }))
  }
  if (!req.url.includes('/chat/completions')) { res.writeHead(404); return res.end() }
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) return reply(res, { content: 'B' })
  if (/Break a web task/.test(sys)) { const g = String(b.messages[1].content).split('\n')[0]; return reply(res, { content: JSON.stringify({ title: titles[g] || g.slice(0, 30), steps: ['노트북 열기', '오디오 오버뷰 기다리기', '받기'] }) }) }
  const names = (b.tools || []).map((t) => t.function.name)
  if (names.includes('browser_task')) {
    const said = String([...b.messages].reverse().find((m) => m.role === 'user')?.content || '').split('\n\n')[0]
    const r = Object.entries(routes).find(([k]) => said.includes(k))?.[1]
    return r ? tool(res, 'browser_task', r) : reply(res, { content: 'DELEGATE' })
  }
  if (names.includes('finish')) {
    const goal = (/Goal: (.*)/.exec(sys)?.[1] || '').trim()
    const s = scripts[goal]
    if (!s || b.tool_choice?.function?.name === 'finish') return tool(res, 'finish', { summary: '끝났어요.' })
    const [name, args] = s.moves[Math.min(s.i++, s.moves.length - 1)]
    return tool(res, name, args)
  }
  return reply(res, { content: b.response_format ? '{}' : 'DELEGATE' })
})

let S, P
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
  await p.waitForTimeout(400)
  const file = path.join(SHOTS, `${name}.png`)
  await p.screenshot({ path: file })
  return file
}
async function room(title) {
  const [t] = await S.q(`insert into pro_threads(user_id, kind, title) values ($1,'project',$2) returning id`, [P.id, title])
  return t.id
}
const box = (p) => p.locator('.composer textarea').first()
async function say(p, text) {
  await box(p).fill(text)
  await box(p).press('Enter')
  await expect(p.locator('.row.r-user .bubble.user').filter({ hasText: text }).last()).toBeVisible({ timeout: 15000 })
}
const taskRow = async (tid) => (await S.q(`select id, content from pro_messages where thread_id=$1 and kind='task' order by created_at desc limit 1`, [tid]))[0]
const waitTask = (tid, ok, ms = 60000) => expect.poll(async () => ok((await taskRow(tid))?.content || {}), { timeout: ms }).toBe(true)
// the room, a task in it, and the moment the wait shows on the card's pill (Date.now())
// (the person's words never said 「오디오 … 만들어」 here: before change craft-intent-by-judge the words alone sent that to ArtCraft — now the model
// reads it, lib/craftIntent.js — and this test's stand-in judge has no answer for that question)
async function start(p, { roomTitle, goal, title, words, job, moves }) {
  const tid = await room(roomTitle)
  await p.goto(`/projects/${tid}`)
  await expect(box(p)).toBeVisible({ timeout: 20000 })
  titles[goal] = title
  scripts[goal] = { i: 0, moves }
  routes[words] = { goal, start_url: `${site.url}/nb?job=${job}`, ack: '노트 스튜디오에서 오디오 오버뷰를 만들게요.' }
  await say(p, `${words} 줘`)
  const pill = p.getByTestId('task-pill').last()
  await expect(pill).toContainText(WAITING, { timeout: 60000 })
  return { tid, pill, t0: Date.now() }
}
// nothing on the screen says it stalled until ms after t0 (looked at every half second)
async function noCardUntil(p, t0, ms) {
  while (Date.now() - t0 < ms) {
    await expect(p.getByTestId('task-stall'), `${Math.round((Date.now() - t0) / 1000)}초에 카드가 떴다`).toHaveCount(0)
    await p.waitForTimeout(500)
  }
}
// 「1분 5초」 · 「35초」 → seconds
const stallSecs = async (strip) => { const t = await strip.getByTestId('task-stall-time').textContent(); const m = /(?:(\d+)분\s*)?(\d+)초/.exec(t); return m ? Number(m[1] || 0) * 60 + Number(m[2]) : NaN }
async function fitsPhone(p, loc) {
  const b = await loc.boundingBox()
  expect(b.x).toBeGreaterThanOrEqual(0)
  expect(b.x + b.width).toBeLessThanOrEqual(390.5)
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
}

test.beforeAll(async () => {
  await new Promise((ok, no) => fakes.once('error', no).listen(0, '127.0.0.1', ok))
  await new Promise((ok, no) => site.once('error', no).listen(0, '127.0.0.1', ok))
  site.url = `http://127.0.0.1:${site.address().port}`
  const FAKE = `http://127.0.0.1:${fakes.address().port}`
  S = await startStack({ tenant: 'stall10-ui', apiFrom: 8975, webFrom: 5375, env: {
    PRO_BROWSER_STALL_MS: String(STALL_MS),
    PRO_JUDGE_URL: `${FAKE}/judge`, PRO_JUDGE_LLM: '0', PRO_LLM_BASE_URL: `${FAKE}/v1`, PRO_LLM_API_KEY: 'test', PRO_BROWSER_PRIVATE_ALLOW: '127.0.0.1,localhost',
    PRO_CONTEXT_ROUTER_URL: '', PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE,
    PRO_ONTOLOGY_BOLT_URL: 'bolt://127.0.0.1:9', PRO_BROWSER_PROFILES: fs.mkdtempSync(path.join(os.tmpdir(), 'sc10-profiles-')), PRO_BROWSER_SKILLS_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'sc10-skills-')) } })
  P = await S.person('pro-rt-stall10-ui-a@uengine.org', '윤가람')
  await S.join(P)
  await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P.id])
  await S.q(`delete from pro_threads where user_id=$1`, [P.id])
})
test.afterAll(async () => {
  if (S) {
    fs.writeFileSync(path.join(os.tmpdir(), 'sc10-bff.log'), S.logs.join(''))
    await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P?.id]).catch(() => {})
    await S.q(`delete from pro_threads where user_id=$1`, [P?.id]).catch(() => {})
    await S.stop()
  }
  await new Promise((ok) => { site.closeAllConnections?.(); site.close(ok) })
  await new Promise((ok) => { fakes.closeAllConnections?.(); fakes.close(ok) })
})

test('F-SC10-01 PC: 1분짜리 기다리기 — 기준(30초) 전에는 진행 알약만 보이고 카드가 없다, 기준이 지나면 카드가 뜨고 「그만두기」로 바로 끝난다', async ({ browser }) => {
  const p = await pageAs(browser, DESK)
  const goal = '노트 스튜디오에서 가나정밀 분기 보고 오디오 오버뷰 만들기'
  const { tid, pill, t0 } = await start(p, { roomTitle: '가나정밀 분기 보고', goal, title: '분기 보고 오디오 오버뷰', words: '분기 보고 노트북 팟캐스트 생성해', job: 'a',
    moves: [['wait_for_page', { gone_text: GONE, minutes: 1 }], ['finish', { summary: '오디오 오버뷰를 만들었어요.' }]] })
  // before the bar: the pill says what it waits for and for how long; no card, and the dock by the composer has no amber ring
  await noCardUntil(p, t0, 20_000)
  await expect(pill).toContainText(`${WAITING} · 0:`)
  await expect(p.locator('.foot .dock')).not.toHaveClass(/\bstall\b/)
  await shot(p, 'stall10-01-before-1280')
  await noCardUntil(p, t0, STALL_MS - 5000)
  expect((await taskRow(tid)).content.stall ?? null).toBeNull()
  // the bar passes: the card — what it waits on, for how long, 다시 시도 · 그만두기 — and the pill goes on
  const strip = p.getByTestId('task-stall')
  await expect(strip).toBeVisible({ timeout: 20_000 })
  const at = (Date.now() - t0) / 1000
  expect(at).toBeGreaterThanOrEqual(STALL_MS / 1000 - 5)
  await expect(strip.getByTestId('task-stall-what')).toHaveText(`기다리는 중 · 「${GONE}」 사라지기 (1분까지)`)
  expect(await stallSecs(strip)).toBeGreaterThanOrEqual(STALL_MS / 1000 - 1)
  await expect(strip.getByTestId('task-retry-step')).toHaveText('다시 시도')
  await expect(strip.getByTestId('task-giveup')).toHaveText('그만두기')
  await expect(pill).toContainText(WAITING)
  const row = (await taskRow(tid)).content
  expect(row.stall.after).toBe(STALL_MS / 1000)
  await strip.scrollIntoViewIfNeeded()
  await shot(p, 'stall10-01-card-1280')
  await strip.getByTestId('task-giveup').click()
  await waitTask(tid, (c) => c.state === 'cancelled', 10_000)
  await expect(p.getByTestId('task-stall')).toHaveCount(0)
  await expect(pill).toHaveText('취소함 · 분기 보고 오디오 오버뷰')
  expect(p.errors).toEqual([])
})

test('F-SC10-02 휴대폰: 기준이 지나 뜬 카드의 「다시 시도」 — 카드가 사라지고 같은 것을 처음부터 기다리며, 생성이 끝나면 작업이 끝난다', async ({ browser }) => {
  const p = await pageAs(browser, PHONE)
  const goal = '노트 스튜디오에서 설비 점검 오디오 오버뷰 만들기'
  const { tid, pill, t0 } = await start(p, { roomTitle: '가나정밀 설비 점검', goal, title: '설비 점검 오디오 오버뷰', words: '설비 점검 노트북 팟캐스트 생성해', job: 'b',
    moves: [['wait_for_page', { gone_text: GONE, minutes: 1 }], ['wait_for_page', { gone_text: GONE, minutes: 1 }], ['finish', { summary: '설비 점검 오디오 오버뷰를 만들었어요.' }]] })
  await noCardUntil(p, t0, 10_000)
  const strip = p.getByTestId('task-stall')
  await expect(strip).toBeVisible({ timeout: STALL_MS + 15_000 })
  expect((Date.now() - t0) / 1000).toBeGreaterThanOrEqual(STALL_MS / 1000 - 5)
  await expect(strip.getByTestId('task-stall-what')).toHaveText(`기다리는 중 · 「${GONE}」 사라지기 (1분까지)`)
  await strip.scrollIntoViewIfNeeded()
  await fitsPhone(p, strip)
  await fitsPhone(p, strip.getByTestId('task-giveup'))
  await shot(p, 'stall10-02-card-390')
  // 다시 시도: the card goes, the same wait starts over (its clock from 0), and the card does not come straight back
  await strip.getByTestId('task-retry-step').click()
  await expect(p.getByTestId('task-stall')).toHaveCount(0, { timeout: 10_000 })
  await expect.poll(() => scripts[goal].i, { timeout: 15_000 }).toBe(2)
  await expect(pill).toContainText(`${WAITING} · 0:0`, { timeout: 15_000 })
  const t1 = Date.now()
  await noCardUntil(p, t1, 6000)
  await shot(p, 'stall10-02-retried-390')
  // the page finishes making it: the wait ends by itself and the task is done
  jobs.b = true
  await waitTask(tid, (c) => c.state === 'done', 30_000)
  await expect(p.getByTestId('task-stall')).toHaveCount(0)
  await expect(pill).toHaveText('설비 점검 오디오 오버뷰')
  await shot(p, 'stall10-02-done-390')
  expect(p.errors).toEqual([])
})

test('F-SC10-03 휴대폰 · 밤 테마: 기다리기 한도(12초)가 기준보다 짧아 같은 것을 거듭 기다려도 — 처음 기다리기 시작한 때부터 세어 기준에 카드가 뜬다', async ({ browser }) => {
  const p = await pageAs(browser, PHONE, 'dark')
  const goal = '노트 스튜디오에서 품질 회의 오디오 오버뷰 만들기'
  const wait = ['wait_for_page', { gone_text: GONE, minutes: 0.2 }]
  const { tid, pill, t0 } = await start(p, { roomTitle: '가나정밀 품질 회의', goal, title: '품질 회의 오디오 오버뷰', words: '품질 회의 노트북 팟캐스트 생성해', job: 'c',
    moves: [wait, wait, wait, wait, wait, ['finish', { summary: '아직 만들고 있어요.' }]] })
  // the first wait runs out (12 s) and the agent waits for the same words again: the pill starts over, the card does not come yet
  await expect.poll(() => scripts[goal].i, { timeout: 30_000 }).toBeGreaterThanOrEqual(2)
  await expect(pill).toContainText(WAITING)
  await noCardUntil(p, t0, STALL_MS - 6000)
  // the bar from when it first began to wait for these words: the card, naming this wait as more of the same
  const strip = p.getByTestId('task-stall')
  await expect(strip).toBeVisible({ timeout: 25_000 })
  expect((Date.now() - t0) / 1000).toBeGreaterThanOrEqual(STALL_MS / 1000 - 6)
  await expect(strip.getByTestId('task-stall-what')).toHaveText(`기다리는 중 · 「${GONE}」 사라지기 (12초 더)`)
  expect(await stallSecs(strip)).toBeGreaterThanOrEqual(STALL_MS / 1000 - 1)
  expect((await taskRow(tid)).content.stall.what).toBe(`「${GONE}」 사라지기 (12초 더)`)
  await strip.scrollIntoViewIfNeeded()
  await fitsPhone(p, strip)
  await shot(p, 'stall10-03-chain-390-dark')
  await strip.getByTestId('task-giveup').click()
  await waitTask(tid, (c) => c.state === 'cancelled', 10_000)
  await expect(p.getByTestId('task-stall')).toHaveCount(0)
  expect(p.errors).toEqual([])
})
