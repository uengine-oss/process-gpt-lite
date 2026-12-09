// 웹 서비스에 시키는 말은 브라우저 작업으로, ArtCraft 일은 ArtCraft 로 — 낱말이 아니라 판정이 정한다(변경 openspec/changes/craft-intent-by-judge,
// 스펙 craft-apps 「ArtCraft 로 보낼지는 모델 판정이 정한다」). 2026-12-09: 「NotebookLM 에서 … 오디오 오버뷰 만들어 줘」가 낱말(「오디오」 + 「만들어」)
// 때문에 SoundCraft 쪽 에이전트로 넘어가 브라우저 작업이 시작되지 않았다(lib/office.js craftAppsFor).
//   F-CIJ-01 PC 1280(밝은): 「NotebookLM 에서 가나정밀 분기 보고 노트북으로 오디오 오버뷰 만들어 줘」 → 판정 web → 라우터 → 브라우저 작업 카드가 뜨고
//            노트 스튜디오(대역 사이트)의 생성이 끝나면 작업이 끝난다. 에이전트에는 가지 않는다(SoundCraft 도구 · 안내 없음).
//            고치기 전 코드는 이 말을 SoundCraft 안내와 함께 에이전트로 보내 카드가 뜨지 않았다(results/cij-before-1209.txt)
//   F-CIJ-02 휴대폰 390(밝은): 「분기 보고 발표에 깔 배경음 만들어 줘」 → 판정 soundcraft → 에이전트에 SoundCraft 도구 안내, 브라우저 작업 없음
//   F-CIJ-03 휴대폰 390(밤): 「SoundCraft 로 알림음 하나 만들어 줘」 → 앱 이름이라 판정 없이 에이전트로
// 자기 스택(lib/localStack.js: 회사 craft-intent-ui 의 BFF + Vite, 9341 · 5741 부터 빈 포트). 판정 · 모델(9346 부터)과 deepagents(그다음 포트)는
// 이 파일이 띄우는 대역이다 — 판정 대역은 이 시험의 말마다 정해 둔 답을 준다(실제 모델의 판정은 server/eval/craftIntent). 사이트는 지어낸
// 「노트 스튜디오」(실제 NotebookLM 아님). 브라우저 작업은 그 BFF 의 진짜 Chromium 이 한다. 회사 · 사람은 지어낸 것(가나정밀 · 윤가람).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run cij -- npx playwright test --project=feature tests/feature/craft-intent-by-judge.spec.js --workers=1
//   RT_CIJ_PORTS=<BFF>,<Vite>,<fakes> (기본 9341,5741,9346) · CIJ_SHOTS=<폴더>(사진, 기본 openspec/specs/craft-apps/e2e/results)
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { startStack, freePort, REPO } from '../../lib/localStack.js'

test.use({ channel: 'chromium', trace: 'off', video: 'off' })
test.describe.configure({ mode: 'serial' })
const TENANT = 'craft-intent-ui'
const SHOTS = process.env.CIJ_SHOTS || path.join(REPO, 'openspec/specs/craft-apps/e2e/results')
const [API_FROM, WEB_FROM, FAKE_FROM] = (process.env.RT_CIJ_PORTS || '9341,5741,9346').split(',').map(Number)
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'

export const SAY = {
  web: 'NotebookLM 에서 가나정밀 분기 보고 노트북으로 오디오 오버뷰 만들어 줘',
  craft: '분기 보고 발표에 깔 배경음 만들어 줘',
  named: 'SoundCraft 로 알림음 하나 만들어 줘',
}
const GOAL = '노트 스튜디오에서 「가나정밀 분기 보고」 노트북의 오디오 오버뷰를 만든다'
const GONE = '오디오 오버뷰 생성 중'
// the stand-in judgment: what it answers for each of this test's messages (the ArtCraft question — lib/craftIntent.js)
const CRAFT = { [SAY.web]: { web: 0.94, soundcraft: 0.03 }, [SAY.craft]: { soundcraft: 0.91, web: 0.04 } }

// ---- the made-up notebook site: 「AI 오디오 오버뷰」 makes it in a few seconds ----
const PAGE = `<!doctype html><html lang="ko"><meta charset="utf-8"><title>가나정밀 분기 보고 - 노트 스튜디오</title>
<body style="margin:0;display:flex;gap:20px;font:15px -apple-system,'Apple SD Gothic Neo',sans-serif;padding:20px;background:#f8f9fa">
<section style="width:220px;background:#fff;border-radius:14px;padding:14px"><h3>출처</h3><div>3분기 생산 회의록.pdf</div><div>설비 점검 일지.pdf</div></section>
<main style="flex:1;background:#fff;border-radius:14px;padding:14px"><h1>가나정밀 분기 보고</h1><p>3분기 생산 회의록과 설비 점검 일지를 바탕으로 만든 노트북입니다. 이 사이트와 글은 시험용으로 지어낸 것입니다.</p></main>
<aside style="width:260px;background:#fff;border-radius:14px;padding:14px"><h3>스튜디오</h3><button id="go">AI 오디오 오버뷰</button><div id="st" style="margin-top:12px"></div></aside>
<script>document.getElementById('go').addEventListener('click', () => {
  const st = document.getElementById('st'); st.textContent = '${GONE}...'
  setTimeout(() => { st.textContent = '오디오 오버뷰 · 준비됨 (딥 다이브 · 4분)' }, 4000) })</script>
</body></html>`
const site = http.createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' }); res.end(PAGE) })

// ---- the stand-in model and judge (one server) ----
export const seen = { craft: [], router: [], agent: [] }
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
const lastPage = (b) => { const m = [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); return m ? JSON.parse(m.content.split('\n')[0]) : { els: [], text: '' } }
const said = (state) => /(?:이번 메시지|This message): ([^\n]*)$/.exec(String(state || ''))?.[1] || ''
function judgeOf(keys, state) {
  if (keys.includes('soundcraft') && keys.includes('web')) { const t = said(state); seen.craft.push(t); return CRAFT[t] || { other: 0.9 } }
  if (keys.includes('irreversible')) return { look: 0.9 }
  if (keys.includes('login_needed')) return { ok: 1 }
  // (the studio is still making it while 「…생성 중」 shows: the wait goes on until it is gone)
  if (keys.includes('idle')) return { busy: 0.95, idle: 0.05 }
  if (keys.includes('none')) return { none: 1 }
  if (keys.includes('new')) return { new: 1 }
  return { other: 1 }
}
function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '')
  const names = (b.tools || []).map((t) => t.function?.name)
  if (b.logprobs) return { content: 'B' }
  if (sys.includes("Name the website(s) the person's own words ask")) return { content: JSON.stringify({ sites: ['127.0.0.1'], skills: [] }) }
  if (sys.includes('what you understood and how the work will go')) return { content: JSON.stringify({ understood: '말씀하신 대로 할게요.', steps: ['하기', '알려 드리기'], tier: 'standard', certainty: 'sure' }) }
  if (/Break a web task/.test(sys)) return { content: JSON.stringify({ title: '분기 보고 오디오 오버뷰', steps: ['노트북 열기', '오디오 오버뷰 기다리기'] }) }
  if (names.includes('browser_task')) {
    const t = String([...b.messages].reverse().find((m) => m.role === 'user')?.content || '').split('\n\n')[0]
    seen.router.push(t)
    // (the stand-in router: a browser task for the words that name the notebook service, the agent otherwise)
    return t === SAY.web ? { tool: { name: 'browser_task', args: { goal: GOAL, start_url: site.url, ack: '노트 스튜디오에서 오디오 오버뷰를 만들게요.' } } } : { content: 'DELEGATE' }
  }
  if (names.includes('finish')) {
    const goal = (/Goal: (.*)/.exec(sys)?.[1] || '').trim()
    const k = b.messages.filter((m) => m.role === 'tool').length
    const done = { tool: { name: 'finish', args: { summary: '노트 스튜디오에서 「가나정밀 분기 보고」 오디오 오버뷰를 만들었어요.' } } }
    if (goal !== GOAL || k >= 2 || b.tool_choice?.function?.name === 'finish') return done
    // (the studio's button as the page lists it, then the wait for the overview)
    if (k === 0) { const el = lastPage(b).els.find((e) => e.text === 'AI 오디오 오버뷰' || e.name === 'AI 오디오 오버뷰'); return el ? { tool: { name: 'click', args: { i: el.i } } } : done }
    return { tool: { name: 'wait_for_page', args: { gone_text: GONE, minutes: 1 } } }
  }
  if (names.length) return { content: 'DELEGATE' }
  if (sys.includes("You watch an assistant's work")) return { content: JSON.stringify({ off: false, kind: 'none', confidence: 0.1 }) }
  return { content: b.response_format ? '{}' : 'OK' }
}

// ---- the stand-in deepagents: says which ArtCraft app's tools it was handed (the hint names them) ----
const APP_OF = { soundcraft_bounce_mix: 'SoundCraft', cadcraft_save: 'CADCraft', vectorcraft_save_file: 'VectorCraft', photocraft_doc_save: 'PhotoCraft', filmcraft_render_frame: 'FilmCraft' }
function runAgent(body, res) {
  const msg = String(body.message || '')
  seen.agent.push(msg)
  const conv = body.conversation_id || `c${Math.random().toString(36).slice(2, 12)}`
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  const app = Object.entries(APP_OF).find(([tool]) => msg.includes(tool))?.[1]
  const text = app ? `${app} 도구로 작업할게요. (받은 도구 안내: ${app} — 시험용 대역 에이전트의 답이에요)` : '네, 처리할게요. (시험용 대역 에이전트의 답이에요)'
  say({ type: 'plan_todos', todos: [{ content: app ? `${app} 로 만들기` : '처리하기', status: 'completed' }] })
  say({ type: 'token', content: text })
  say({ type: 'done', content: text })
  res.end()
}

let S, GR
let servers = []
const listen = (srv, port) => new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => { servers.push(srv); ok() }))

test.beforeAll(async () => {
  test.setTimeout(180_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const FAKE_PORT = freePort(FAKE_FROM, 6)
  const AGENT_PORT = freePort(FAKE_PORT + 1, 6)
  await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (req.url.startsWith('/judge')) {
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({ probabilities: judgeOf((b.options || []).map((o) => o.key), b.state), model: 'stand-in' }))
    }
    const r = answerLlm(b)
    const message = r.tool ? { role: 'assistant', content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name: r.tool.name, arguments: JSON.stringify(r.tool.args) } }] }
      : { role: 'assistant', content: r.content }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message, finish_reason: 'stop' }] }))
  }), FAKE_PORT)
  await listen(http.createServer(async (req, res) => {
    const body = await bodyOf(req)
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    runAgent(body, res)
  }), AGENT_PORT)
  await listen(site, 0)
  site.url = `http://127.0.0.1:${site.address().port}/notebook/ganaq3`
  S = await startStack({ tenant: TENANT, apiFrom: API_FROM, webFrom: WEB_FROM, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${FAKE_PORT}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_JUDGE_URL: `http://127.0.0.1:${FAKE_PORT}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${AGENT_PORT}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE,
    PRO_MCP_HUB_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
    PRO_BROWSER_PROFILES: fs.mkdtempSync(path.join(os.tmpdir(), 'cij-profiles-')), PRO_BROWSER_SKILLS_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'cij-skills-')),
    PRO_BROWSER_PRIVATE_ALLOW: '127.0.0.1,localhost',
  } })
  GR = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  await S.join(GR)
  await S.api(GR.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  await cleanData()
})
async function cleanData() {
  if (!GR) return
  await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [GR.id]).catch(() => {})
  await S.q(`delete from pro_threads where user_id=$1 and kind <> 'chat'`, [GR.id]).catch(() => {})
  await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, GR.id]).catch(() => {})
}
test.afterAll(async () => {
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    await cleanData().catch(() => {})
    await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
    await S.stop()
  }
  for (const s of servers) await new Promise((ok) => { s.closeAllConnections?.(); s.close(ok) })
  servers = []
})

// ---- the page ----
async function open(browser, opts = DESK, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(GR.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto('/chat')
  if (opts === PHONE) await p.locator('.seg button').filter({ hasText: '채팅' }).click()
  await p.locator('[data-test="chat-composer"] textarea').last().waitFor()
  return p
}
async function clearMain() {
  const [main] = await S.api(GR.token, '/threads')
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
  await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, GR.id]).catch(() => {})
  return main.id
}
async function send(p, text) {
  const ta = p.locator('[data-test="chat-composer"] textarea').last()
  await ta.fill(text)
  await ta.press('Enter')
  await expect(p.locator('.row.r-user .bubble').filter({ hasText: text }).last()).toBeVisible({ timeout: 15_000 })
}
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 1500)),
]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const taskRow = (p) => p.locator('.row.k-task').last()
const answer = (p, hasText) => p.locator('.row.r-agent.k-text .bubble').filter({ hasText }).last()
const tasksIn = async (tid) => (await S.q(`select content from pro_messages where thread_id=$1 and kind='task' order by created_at`, [tid])).map((r) => r.content)
const sentToAgent = (text) => seen.agent.filter((m) => m.startsWith(text))

test('F-CIJ-01 PC: 웹 서비스에 시키는 말 → 브라우저 작업 카드(노트 스튜디오), 에이전트 · SoundCraft 없음', async ({ browser }) => {
  test.setTimeout(150_000)
  const tid = await clearMain()
  const p = await open(browser, DESK)
  await send(p, SAY.web)
  // the browser task's card, not the agent with SoundCraft's tools
  const row = taskRow(p)
  await expect(row, '브라우저 작업 카드가 뜬다(고치기 전: SoundCraft 쪽 에이전트로 가서 카드가 없음)').toBeVisible({ timeout: 45_000 })
  await expect(row.locator('.screen img')).toBeVisible({ timeout: 30_000 })
  await shot(p, 'cij-01-web-task-1280')
  await expect.poll(async () => (await tasksIn(tid)).at(-1)?.state, { timeout: 60_000 }).toBe('done')
  await expect(answer(p, '오디오 오버뷰를 만들었어요')).toBeVisible({ timeout: 30_000 })
  await shot(p, 'cij-01-web-done-1280')
  expect(seen.craft.filter((t) => t === SAY.web).length, '판정은 한 번').toBe(1)
  expect(seen.router).toContain(SAY.web)
  expect(sentToAgent(SAY.web), '에이전트에 가지 않음').toEqual([])
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-CIJ-02 휴대폰: ArtCraft 일(배경음) → 에이전트에 SoundCraft 도구 안내, 브라우저 작업 없음', async ({ browser }) => {
  const tid = await clearMain()
  const p = await open(browser, PHONE)
  await send(p, SAY.craft)
  await expect(answer(p, 'SoundCraft 도구로 작업할게요')).toBeVisible({ timeout: 45_000 })
  await shot(p, 'cij-02-craft-390')
  expect(seen.craft.filter((t) => t === SAY.craft).length).toBe(1)
  const got = sentToAgent(SAY.craft)
  expect(got.length).toBe(1)
  expect(got[0]).toMatch(/soundcraft_bounce_mix/)
  expect(await tasksIn(tid)).toEqual([])
  expect(await noOverflow(p)).toBe(true)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-CIJ-03 휴대폰 · 밤: 앱 이름을 부른 말 → 판정 없이 그 앱(SoundCraft)으로', async ({ browser }) => {
  const tid = await clearMain()
  const p = await open(browser, PHONE, { theme: 'dark' })
  await send(p, SAY.named)
  await expect(answer(p, 'SoundCraft 도구로 작업할게요')).toBeVisible({ timeout: 45_000 })
  await shot(p, 'cij-03-named-390-dark')
  expect(seen.craft, '판정 없음').not.toContain(SAY.named)
  expect(seen.router, '라우터 없음').not.toContain(SAY.named)
  expect(sentToAgent(SAY.named)[0]).toMatch(/soundcraft_bounce_mix/)
  expect(await tasksIn(tid)).toEqual([])
  expect(await noOverflow(p)).toBe(true)
  expect(p.errors).toEqual([])
  await p.context().close()
})
