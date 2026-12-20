// 산출물 묶음을 입력 상자 바로 위로 — 휴대폰 · 좁은 화면에서 대화가 보이는 높이 늘리기 (변경 openspec/changes/pile-lower-more-room, 규칙
// src/artifactScope.js pilePlace · pileRoom, 화면 ChatColumn.vue(잼) · Composer.vue(.agentrow 가 묶음 왼쪽에서 끝남) · ArtifactStack.vue(폭)).
// 2026-12-09 #249 검수 피드백: 「그래 그렇게 하고 산출물 다이얼도 좀 아래로 내려주면 산출물 보는 높이가 좀더 확보될거 같다.」
//   F-PLR-01 휴대폰 390 프로젝트 방(산출물 3) · 채팅(산출물 2): 알림이 없으면 묶음은 입력 상자 바로 위(사이 6~14px) — 대화가 보이는 높이를 잰다
//            (고치기 전 코드에서는 실패한다: 상자 위 60px — PLR_BEFORE=1 로 같은 시험을 고치기 전 작업 트리에서 돌려 높이를 잰다) — 밝은 · 밤
//   F-PLR-02 휴대폰 360 프로젝트 방 · 채팅: 같은 자리, 옆으로 밀리지 않음, 맨 아래 확인 카드의 「만들기」 · 「아니요」를 누르면 묶음이 아닌 그 단추
//   F-PLR-03 휴대폰 390 답을 쓰는 동안(진짜 턴 — 가짜 모델 · 가짜 deepagents): 진행 알약 줄이 생기고 없어져도 묶음은 그 자리, 알약은 묶음 왼쪽에서
//            끝나고, ■ · 🎤 · 「+」 를 가리지 않는다
//   F-PLR-04 휴대폰 390 알림: 뜨면 묶음이 알림 위로 비키고(겹치지 않음 · 마지막 카드도 묶음 위), 가면 입력 상자 바로 위로 돌아온다
//   F-PLR-05 휴대폰 390 받아쓰기(가짜 음성 인식): 「듣는 중…」 줄이 와도 묶음은 그 자리, 줄은 묶음 왼쪽 — 멈춘 까닭이 여러 줄이어도
//   F-PLR-06 휴대폰 390 자판이 올라온 때: 묶음은 입력 상자 바로 위, 목록이 묶음 몫으로 비우는 높이는 그대로(mobile-outputs-button-overlap — 예전엔 0)
//   F-PLR-07 PC(회귀): 1280 프로젝트 방은 입력창 옆(beside) 그대로 · 1600 은 오른쪽 목록(묶음 없음) · 1100 은 큰 묶음이 입력 상자 바로 위 — 밝은 · 밤
// 자기 스택(lib/localStack.js: 회사 pile-lower-ui 의 BFF + Vite, 8956 · 5356 부터 빈 곳)을 띄우고 지운다. 가짜 모델 · 가짜 deepagents(할 일을 쓰고
// 「멈추기」 전까지 조용함)는 이 파일이 빈 포트에 띄운다 — 실제 모델 · 에이전트는 부르지 않는다. 방 · 메시지 · 파일 카드 · 확인 카드는 DB 에 바로 넣고,
// 알림(F-PLR-04)은 화면의 상태(app.notice)로 띄운다. 사람 · 회사는 지어낸 것이다(윤가람, 가나정밀).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run pile-lower -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/pile-lower-more-room.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

// (on the code before this change every test runs, each failing where it does — not stopped at the first: a failed test's worker starts again)
test.describe.configure({ mode: process.env.PLR_BEFORE ? 'default' : 'serial', timeout: 300_000 })
test.use({ actionTimeout: 30_000, navigationTimeout: 120_000 })
const SHOTS = process.env.PLR_SHOTS || path.join(REPO, 'openspec/specs/chat-artifacts/e2e/results')
// (the same test on the code before this change: its pictures and numbers are 「before」)
const BEFORE = !!process.env.PLR_BEFORE
const PFX = BEFORE ? 'plr-00-before-' : 'plr-'
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const PHONE_360 = { ...PHONE, viewport: { width: 360, height: 780 } }
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const MEDIUM = { viewport: { width: 1100, height: 800 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'pile-lower-ui'
const PORTS = [Number(process.env.RT_API_FROM) || 8956, Number(process.env.RT_WEB_FROM) || 5356]
const TITLE = '가나정밀 설비 점검'
const FILES = ['라인1 점검표.xlsx', '유압 점검 기록.md', '1차 보고서 초안.docx']
const CHAT_FILES = ['주간 점검 일정.xlsx', '점검 요청 메일 정리.md']

// ---- the fake model: the front plan, the router (DELEGATE), a title ----
const STEPS = ['점검 기록 읽기', '라인별 이상 항목 모으기', '보고서 초안 고치기']
function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '')
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  if (b.logprobs) {
    const pick = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => m[1]).at(-1) || 'A'
    return { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }] }] } }] }
  }
  let content = b.response_format ? '{}' : 'OK'
  if (sys.includes('what you understood and how the work will go')) content = JSON.stringify({ understood: '라인별 점검 기록을 모아 1차 보고서 초안을 고치려는 것으로 이해했어요.', steps: STEPS, tier: 'light', certainty: 'sure' })
  else if (b.tools) content = 'DELEGATE'
  else if (/제목을|A title for/.test(sys)) content = '설비 점검'
  return { choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }
}
// ---- the fake deepagents: its to-dos, then quiet until the turn is stopped (a message with "quick": the answer at once) ----
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
async function runAgent(body, res) {
  const quick = /quick/.test(String(body.message || ''))
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  if (body.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: body.conversation_id })}\n\n`)
  await sleep(quick ? 200 : 800)
  say({ type: 'plan_todos', todos: STEPS.map((content, i) => ({ content, status: i === 0 ? 'in_progress' : 'pending' })) })
  await sleep(quick ? 200 : 180_000)
  say({ type: 'token', content: '점검 기록을 정리했어요.' })
  say({ type: 'done', content: '점검 기록을 정리했어요.' })
  res.end()
}
let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const readBody = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })

let S, GARAM, PRJ, MAIN
// the project room of the photo: a conversation, then files the agent made (the pile floats over the composer)
async function seedRoom() {
  await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [GARAM.id])
  ;[{ id: PRJ }] = await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning id`, [GARAM.id, TITLE])
  await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'user','text',$2, now() - interval '20 minutes'), ($1,'agent','text',$3, now() - interval '19 minutes')`,
    [PRJ, { text: '라인1 · 라인2 점검 자료를 정리해 줘' }, { text: '라인1 점검표와 유압 점검 기록을 정리하고, 1차 보고서 초안을 만들었어요. 파일 카드가 왔는지 확인해 주세요.' }])
  for (const [i, name] of FILES.entries()) {
    await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent','file',$2, now() - ($3 || ' minutes')::interval)`,
      [PRJ, { name, type: 'application/octet-stream' }, String(18 - i)])
  }
  await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent','text',$2, now() - interval '10 minutes')`,
    [PRJ, { text: '라인2 유압 점검에서 압력이 기준보다 낮게 나온 항목이 두 개 있어요. 보고서 초안의 「조치 필요」 칸에 넣어 두었어요.' }])
}
// the main chat: two files, then the confirm card 「프로젝트로 시작」 made (its 「만들기」 · 「아니요」 at the bottom — 2026-11-28)
async function seedChat() {
  await S.q('delete from pro_messages where thread_id=$1', [MAIN.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [MAIN.id])
  await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'user','text',$2, now() - interval '9 minutes'), ($1,'agent','text',$3, now() - interval '8 minutes')`,
    [MAIN.id, { text: '이번 주 가나정밀 점검 일정 정리해 줘' }, { text: '목요일 오전에 라인1, 금요일 오후에 라인2 점검이 있어요. 일정표와 요청 메일 정리를 파일로 만들었어요.' }])
  for (const [i, name] of CHAT_FILES.entries()) {
    await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent','file',$2, now() - ($3 || ' minutes')::interval)`,
      [MAIN.id, { name, type: 'application/octet-stream' }, String(7 - i)])
  }
  await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'user','text',$2, now() - interval '3 minutes'), ($1,'agent','project_offer',$3, now() - interval '2 minutes')`,
    [MAIN.id, { text: '이 내용을 기반으로 프로젝트를 하나 만들자' }, { state: 'offered', title: '가나정밀 12월 설비 점검', intent: '라인1 · 라인2 점검을 일정대로 마치고 1차 보고서를 낸다', background: '채팅에서 정리한 이번 주 점검 일정에서 시작했어요',
      deliverables: ['라인별 점검표', '1차 보고서'], templates: [] }])
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const llmPort = await listen(http.createServer(async (req, res) => {
    const b = await readBody(req)
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(answerLlm(b)))
  }))
  const agentPort = await listen(http.createServer(async (req, res) => {
    const body = await readBody(req)
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    runAgent(body, res).catch(() => res.end())
  }))
  S = await startStack({ tenant: TENANT, apiFrom: PORTS[0], webFrom: PORTS[1], env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0',
    PRO_EMBED_URL: '', PRO_TZ: 'Asia/Seoul',
  } })
  console.log(`[${TENANT}] stack on BFF ${S.apiPort} · web ${S.webPort}${BEFORE ? ' (before this change)' : ''}`)
  GARAM = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  await S.join(GARAM)
  await S.api(GARAM.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  ;[MAIN] = await S.api(GARAM.token, '/threads')
  // (a first turn on the new server loads what it reaches lazily)
  const warm = await fetch(`http://127.0.0.1:${S.apiPort}/api/threads/${MAIN.id}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${GARAM.token}` },
    body: JSON.stringify({ text: '준비 quick' }) })
  await warm.text()
  await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, GARAM.id]).catch(() => {})
  await seedChat()
  await seedRoom()
  // (a fresh stack compiles the app the first time: warmed once)
  const w = await open(browser, PHONE)
  await w.goto(`/projects/${PRJ}`, { timeout: 300_000 })
  await ta(w).waitFor({ timeout: 300_000 })
  await w.context().close()
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  if (GARAM) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [GARAM.id]).catch(() => {})
    await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [GARAM.id]).catch(() => {})
    await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, GARAM.id]).catch(() => {})
  }
  await S.stop()
})

// ---- the page ----
async function open(browser, opts, { theme = 'light', init = null } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  if (init) await ctx.addInitScript(init)
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(GARAM.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const composer = (p) => p.locator('.col > .foot [data-test="chat-composer"]').first()
const ta = (p) => composer(p).locator('textarea')
const box = (p) => composer(p).locator('.box')
const plus = (p) => composer(p).getByTestId('composer-plus')
const mic = (p) => composer(p).getByTestId('composer-mic')
const stopBtn = (p) => composer(p).locator('.box button.stop')
const row = (p) => composer(p).locator('.agentrow')
const pill = (p) => p.locator('[data-testid="chat-working"]')
const stack = (p) => p.locator('.astack')
const notice = (p) => p.getByTestId('chat-notice')
async function room(p, to = `/projects/${PRJ}`) {
  await p.goto(to)
  await ta(p).waitFor({ timeout: 60_000 })
  await expect(stack(p)).toBeVisible({ timeout: 30_000 })
  await settle(p)
}
async function chat(p) {
  await p.goto('/chat')
  // (a phone opens on 홈: the chat is its own tab)
  if (p.viewportSize().width <= 760) await p.locator('.seg button').filter({ hasText: '채팅' }).click()
  await ta(p).waitFor({ timeout: 60_000 })
  await settle(p)
}
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 2000)),
]))
const settle = async (p) => { await calm(p); await p.waitForTimeout(500); await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))) }
const shot = async (p, name) => { await settle(p); await p.screenshot({ path: path.join(SHOTS, `${PFX}${name}.png`) }) }
const bb = async (loc) => { const b = await loc.boundingBox(); expect(b, 'on screen').toBeTruthy(); return b }
const overlaps = (a, b) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5
const inScreen = (b, p) => { const v = p.viewportSize(); expect(b.x).toBeGreaterThanOrEqual(-0.5); expect(b.x + b.width).toBeLessThanOrEqual(v.width + 0.5); expect(b.y + b.height).toBeLessThanOrEqual(v.height + 0.5) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
// what is under a point (the middle of a button: that button, not the pile)
const under = (p, b) => p.evaluate(([x, y]) => {
  const e = document.elementFromPoint(x, y), btn = e?.closest('button')
  return e?.closest('.astack') ? 'pile' : btn ? btn.getAttribute('data-testid') || btn.getAttribute('aria-label') : e?.tagName
}, [b.x + b.width / 2, b.y + b.height / 2])
// the pile's box (with its count's badge over it — the 「bob」 moves the pile itself, not this box)
const pileBox = (p) => p.evaluate(() => {
  const s = document.querySelector('.astack')?.getBoundingClientRect(), c = document.querySelector('.astack .count')?.getBoundingClientRect()
  return s ? { x: s.x, y: s.y, width: s.width, height: s.height, top: Math.min(s.top, c?.top ?? s.top), bottom: s.bottom } : null
})
// the list at its bottom (where it stays unless someone scrolled up)
const toEnd = async (p) => { await p.locator('.col > .msgs').evaluate((el) => { el.scrollTop = el.scrollHeight }); await settle(p) }
// the app's own state (a notice over the composer — app.notice, as the screens that say something set it)
const setNotice = (p, text) => p.evaluate((t) => { const app = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app'); app.notice = t ? { text: t } : null }, text)

// The heights the composer and the pile leave the conversation, at the list's bottom (the same code on both sides of the change):
//   composer   from the screen's bottom to the top of the highest thing the composer shows (the row over the box, the box)
//   box        … to the top of the composer's box
//   pileTop    … to the top of the files' pile floating over the composer (its count's badge included)
//   pileBottom … to the bottom of the pile's stack (its name under it)
//   gap        between the pile's stack and the box (box − pileBottom)
//   listEnd    the list's bottom room: where its last card stops (ChatColumn .msgs — the composer's top, the pile's, at least 130)
//   convo      the conversation's own height: the list's box less its top room (under the top bar) and listEnd
const heights = (p) => p.evaluate(() => {
  const H = window.innerHeight
  const foot = document.querySelector('.col > .foot')
  let top = Infinity
  for (const el of foot.querySelectorAll('*')) {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect()
    if (!r.height || !r.width || cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0 || el.closest('.menu, .pmenu, .turn-panel, .pglhint, .notice')) continue
    top = Math.min(top, r.top)
  }
  const msgs = document.querySelector('.col > .msgs')
  const cs = getComputedStyle(msgs)
  const bx = foot.querySelector('.composer > .box').getBoundingClientRect()
  const s = document.querySelector('.astack')?.getBoundingClientRect(), c = document.querySelector('.astack .count')?.getBoundingClientRect()
  const pileTop = s?.height ? Math.round(H - Math.min(s.top, c?.top ?? s.top)) : null
  return { composer: Math.round(H - top), box: Math.round(H - bx.top), pileTop, pileBottom: s?.height ? Math.round(H - s.bottom) : null,
    gap: s?.height ? Math.round(bx.top - s.bottom) : null, listEnd: Math.round(parseFloat(cs.paddingBottom)),
    convo: Math.round(msgs.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)) }
})
// the before numbers (PLR_BEFORE=1 on the code before this change), when they were measured
const beforeOf = (name) => { try { return JSON.parse(fs.readFileSync(path.join(SHOTS, `plr-00-before-${name}`), 'utf8')) } catch { return null } }
// the pile right over the box: clear of it, at most 14px over it
function rightOverBox(h, what) {
  expect(h.gap, `${what}: the pile's stack is right over the box (gap ${h.gap}px)`).toBeGreaterThanOrEqual(4)
  expect(h.gap, `${what}: the pile's stack is right over the box (gap ${h.gap}px)`).toBeLessThanOrEqual(14)
}
// the list at its bottom: its last card ends over the pile (and its badge) — no card's buttons under it (2026-11-28)
async function lastClear(p) {
  await toEnd(p)
  const last = await p.locator('.col > .msgs > .inner').evaluate((el) => el.getBoundingClientRect().bottom)
  const pb = await pileBox(p)
  expect(last, 'the last card ends over the pile').toBeLessThanOrEqual(pb.top + 0.5)
}
// the composer's buttons are pressable where they are: nothing of the pile over them
async function buttonsFree(p) {
  const pb = await pileBox(p), bx = await bb(box(p))
  expect(overlaps(pb, bx), 'the pile and the box').toBe(false)
  expect(pb.bottom).toBeLessThanOrEqual(bx.y + 0.5)
  for (const [name, loc] of [['composer-plus', plus(p)], ['composer-mic', mic(p)]]) expect(await under(p, await bb(loc)), name).toBe(name)
}

test('F-PLR-01 휴대폰 390 프로젝트 방 · 채팅: 알림이 없으면 묶음은 입력 상자 바로 위 — 대화가 보이는 높이가 는다', async ({ browser }) => {
  const out = { viewport: '390x844' }
  for (const theme of ['light', 'dark']) {
    const p = await open(browser, PHONE, { theme })
    await room(p)
    await ta(p).blur()
    await toEnd(p)
    const h = await heights(p)
    console.log(`[F-PLR-01] ${theme}${BEFORE ? ' BEFORE' : ''} project room: ${JSON.stringify(h)}`)
    await shot(p, `01-phone-room-${theme}`)
    if (theme === 'light') {
      out.project = h
      // 채팅 (two files: its pile too) — the same numbers, and the chat without the pile for comparison (its list's own floor)
      await chat(p)
      await ta(p).blur()
      await expect(stack(p)).toBeVisible({ timeout: 30_000 })
      await toEnd(p)
      out.chat = await heights(p)
      console.log(`[F-PLR-01] ${theme}${BEFORE ? ' BEFORE' : ''} chat: ${JSON.stringify(out.chat)}`)
      await shot(p, '01-phone-chat-light')
      const was = beforeOf('01-heights.json')
      if (was && !BEFORE) out.gain = { project: out.project.convo - was.project.convo, chat: out.chat.convo - was.chat.convo }
      fs.writeFileSync(path.join(SHOTS, `${PFX}01-heights.json`), JSON.stringify(out, null, 1))
      if (out.gain) console.log(`[F-PLR-01] the conversation's height, before → now: project ${was.project.convo} → ${out.project.convo} (+${out.gain.project}), chat ${was.chat.convo} → ${out.chat.convo} (+${out.gain.chat})`)
      rightOverBox(out.chat, 'chat')
      await lastClear(p)
      await room(p)
      await ta(p).blur()
    }
    await expect(stack(p)).toHaveAttribute('data-place', 'above')
    await expect(stack(p)).toHaveClass(/\bsmall\b/)
    // right over the box (it kept a one-line notice's room — 50px — before), and the list ends that much lower
    rightOverBox(h, 'project room')
    expect(h.listEnd, 'the list leaves only the pile\'s room under its last card').toBeLessThanOrEqual(h.box + 10 + 48 + 32 + 12 + 2)
    // (the conversation +36px at least — what #249 took from the composer comes back to it: 516 before on this screen)
    expect(h.convo).toBeGreaterThanOrEqual(516 + 36)
    await lastClear(p)
    await buttonsFree(p)
    inScreen(await bb(stack(p)), p)
    await noSideScroll(p)
    if (theme === 'light' && !BEFORE) {
      // (the other place weighed — design 「위임 판단」: the pile beside the box, the box narrower by the pile and its air, the pile level
      // with the box and its name under it) — drawn with a style for this picture only, never the app's; the words' room compared
      const words = async () => Math.round((await bb(ta(p))).width)
      const now = await words()
      const tag = await p.addStyleTag({ content: '.col > .foot { max-width: calc(100% - 32px - 56px) !important; translate: calc(-50% - 28px) 0 !important } .astack { bottom: 10px !important; transition: none !important }' })
      await settle(p)
      const alt = { words: await words(), convo: await p.evaluate(() => {
        const msgs = document.querySelector('.col > .msgs'), foot = document.querySelector('.col > .foot').getBoundingClientRect(), col = document.querySelector('.col').getBoundingClientRect()
        return Math.round(msgs.clientHeight - parseFloat(getComputedStyle(msgs).paddingTop) - Math.max(130, col.bottom - foot.top + 18))
      }) }
      await shot(p, '01-alt-beside-box-light')
      fs.writeFileSync(path.join(SHOTS, 'plr-01-alt.json'), JSON.stringify({ viewport: '390x844', now: { words: now, convo: h.convo }, besideBox: alt }, null, 1))
      console.log(`[F-PLR-01] the words' room ${now}px (convo ${h.convo}) — beside the box it would be ${alt.words}px (convo ${alt.convo})`)
      await tag.evaluate((el) => el.remove())
    }
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-PLR-02 휴대폰 360 프로젝트 방 · 채팅: 같은 자리, 맨 아래 확인 카드의 「만들기」 · 「아니요」는 묶음 밑에 깔리지 않는다', async ({ browser }) => {
  const p = await open(browser, PHONE_360)
  await room(p)
  await ta(p).blur()
  await toEnd(p)
  const h = await heights(p)
  console.log(`[F-PLR-02]${BEFORE ? ' BEFORE' : ''} 360 project room: ${JSON.stringify(h)}`)
  await shot(p, '02-phone360-room-light')
  await chat(p)
  await ta(p).blur()
  await expect(stack(p)).toBeVisible({ timeout: 30_000 })
  await toEnd(p)
  const c = await heights(p)
  console.log(`[F-PLR-02]${BEFORE ? ' BEFORE' : ''} 360 chat: ${JSON.stringify(c)}`)
  const was = beforeOf('02-heights.json')
  fs.writeFileSync(path.join(SHOTS, `${PFX}02-heights.json`), JSON.stringify({ viewport: '360x780', project: h, chat: c,
    ...(was && !BEFORE ? { gain: { project: h.convo - was.project.convo, chat: c.convo - was.chat.convo } } : {}) }, null, 1))
  // the confirm card at the bottom: 「만들기」 · 「아니요」 across their width are the buttons, never the pile (2026-11-28)
  const card = p.locator('[data-test="project-offer"][data-state="offered"]').last()
  await expect(card).toBeVisible()
  for (const name of ['offer-make', 'offer-no']) {
    const btn = card.locator(`[data-test="${name}"]`)
    const b = await bb(btn)
    for (const f of [0.1, 0.5, 0.9]) {
      const at = await btn.evaluate((el, [x, y]) => { const hit = document.elementFromPoint(x, y); return hit === el || el.contains(hit) ? 'button' : (hit?.closest('.astack') ? 'pile' : hit?.className || String(hit)) },
        [b.x + b.width * f, b.y + b.height / 2])
      expect(at, `${name}: what is at ${f * 100}% of its width`).toBe('button')
    }
  }
  await shot(p, '02-phone360-chat-light')
  rightOverBox(h, '360 project room')
  rightOverBox(c, '360 chat')
  expect(h.convo).toBeGreaterThanOrEqual((was?.project?.convo ?? 452) + 36)
  await lastClear(p)
  await buttonsFree(p)
  inScreen(await bb(stack(p)), p)
  await noSideScroll(p)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PLR-03 휴대폰 390 답을 쓰는 동안: 진행 알약 줄이 생기고 없어져도 묶음은 그 자리 — 알약은 묶음 왼쪽에서 끝나고 ■ · 🎤 · 「+」 를 가리지 않는다', async ({ browser }) => {
  const p = await open(browser, PHONE)
  await room(p)
  await ta(p).blur()
  await settle(p)
  const idle = await pileBox(p)
  await ta(p).fill('라인2 유압 점검 기록을 보고서 초안에 반영해 줘')
  await ta(p).press('Enter')
  await expect(p.locator('[data-testid="turn-card"]').last()).toBeVisible({ timeout: 20_000 })
  await expect(stopBtn(p)).toBeVisible({ timeout: 10_000 })
  await ta(p).blur()
  await expect(pill(p)).toBeVisible()
  await expect(row(p)).toBeVisible()
  await settle(p)
  const working = await pileBox(p)
  const h = await heights(p)
  console.log(`[F-PLR-03]${BEFORE ? ' BEFORE' : ''} working: ${JSON.stringify(h)} pile ${JSON.stringify(idle)} → ${JSON.stringify(working)}`)
  // the pill's row came: the pile did not move (PR #119 review — the row coming with a turn and going with it)
  expect(Math.abs(working.y - idle.y), 'the pile stays when the row comes').toBeLessThanOrEqual(1)
  // the pill ends left of the pile; ■ · 🎤 · + are pressable
  const pb = await bb(pill(p))
  expect(overlaps(pb, working), 'the pill and the pile').toBe(false)
  expect(pb.x + pb.width).toBeLessThanOrEqual(working.x - 4)
  expect(await under(p, await bb(stopBtn(p)))).toBe('composer-stop')
  await buttonsFree(p)
  await lastClear(p)
  await shot(p, '03-phone-working-light')
  // the turn stopped (■): the row goes, the pile stays
  await stopBtn(p).tap()
  await expect(stopBtn(p)).toHaveCount(0, { timeout: 15_000 })
  await expect(row(p)).toHaveCount(0, { timeout: 10_000 })
  await settle(p)
  const after = await pileBox(p)
  expect(Math.abs(after.y - idle.y), 'the pile stays when the row goes').toBeLessThanOrEqual(1)
  rightOverBox(await heights(p), 'after the turn')
  expect(p.errors).toEqual([])
  await p.context().close()
  await seedRoom()
})

test('F-PLR-04 휴대폰 390 알림: 뜨면 묶음이 알림 위로 비키고, 가면 입력 상자 바로 위로 돌아온다', async ({ browser }) => {
  for (const theme of ['light', 'dark']) {
    const p = await open(browser, PHONE, { theme })
    await room(p)
    await ta(p).blur()
    await toEnd(p)
    const idle = await heights(p)
    await setNotice(p, '「1차 보고서 초안.docx」를 「설비 점검」 폴더에 넣었어요 · 보고서는 이 프로젝트에만 남아요')
    await expect(notice(p)).toBeVisible()
    await settle(p)
    const nb = await bb(notice(p)), pb = await pileBox(p)
    console.log(`[F-PLR-04] ${theme}${BEFORE ? ' BEFORE' : ''} notice ${Math.round(nb.height)}px: pile bottom ${Math.round(pb.bottom)} · notice top ${Math.round(nb.y)} (idle ${JSON.stringify(idle)})`)
    // over the notice, clear of it; the list follows (its last card still over the pile)
    expect(overlaps(pb, nb), 'the pile and the notice').toBe(false)
    expect(pb.bottom).toBeLessThanOrEqual(nb.y - 4)
    await lastClear(p)
    await shot(p, `04-phone-notice-${theme}`)
    // gone: back right over the box
    await setNotice(p, null)
    await expect(notice(p)).toHaveCount(0)
    await settle(p)
    const back = await heights(p)
    expect(back.gap).toBe(idle.gap)
    rightOverBox(back, 'after the notice')
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

// the browser's speech recognition, replaced (voice-dictation.spec.js's fake, shortened): __sr.fail(code) — an error, then end
function fakeSpeech() {
  if (window.top !== window) return
  const ctl = { made: [] }
  class FakeRecognition {
    constructor() { this.lang = ''; this.continuous = false; this.interimResults = false; this.results = []; this.running = false; ctl.made.push(this) }
    start() { if (this.running) throw new DOMException('already started', 'InvalidStateError'); this.running = true; setTimeout(() => { if (this.running) this.onstart?.(new Event('start')) }, 20) }
    stop() { setTimeout(() => this._end(), 40) }
    abort() { if (this.running) { this.running = false; setTimeout(() => this.onend?.(new Event('end')), 0) } }
    _end() { if (!this.running) return; this.running = false; this.onend?.(new Event('end')) }
  }
  const now = () => ctl.made.filter((r) => r.running).at(-1)
  ctl.fail = (code) => { const r = now(); if (!r) return false; r.onerror?.({ error: code }); r._end(); return true }
  window.__sr = ctl
  window.SpeechRecognition = FakeRecognition
  window.webkitSpeechRecognition = FakeRecognition
}

test('F-PLR-05 휴대폰 390 받아쓰기: 「듣는 중…」 줄이 와도 묶음은 그 자리, 줄은 묶음 왼쪽 — 멈춘 까닭이 여러 줄이어도', async ({ browser }) => {
  const p = await open(browser, PHONE, { init: fakeSpeech })
  await room(p)
  await ta(p).blur()
  await settle(p)
  const idle = await pileBox(p)
  await mic(p).tap()
  const status = composer(p).getByTestId('dictation-status')
  await expect(status).toContainText('듣는 중', { timeout: 10_000 })
  await settle(p)
  const on = await pileBox(p)
  expect(Math.abs(on.y - idle.y), 'the pile stays when dictation\'s row comes').toBeLessThanOrEqual(1)
  const sb = await bb(status.locator('.dpill'))
  expect(overlaps(sb, on)).toBe(false)
  await buttonsFree(p)
  await shot(p, '05-phone-dictation-light')
  // why it stopped, on more than one line: still left of the pile, the pile where it was
  await p.evaluate(() => window.__sr.fail('not-allowed'))
  await expect(status).toContainText('마이크를 쓸 수 없어요')
  await settle(p)
  const err = await pileBox(p), eb = await bb(status.locator('.dpill'))
  console.log(`[F-PLR-05]${BEFORE ? ' BEFORE' : ''} dictation: pile ${Math.round(idle.y)} → ${Math.round(on.y)} → ${Math.round(err.y)}, reason ${Math.round(eb.width)}×${Math.round(eb.height)}`)
  expect(eb.height).toBeGreaterThan(40)
  expect(Math.abs(err.y - idle.y), 'the pile stays when the reason wraps').toBeLessThanOrEqual(1)
  expect(overlaps(eb, err)).toBe(false)
  expect(eb.x + eb.width).toBeLessThanOrEqual(err.x - 4)
  await shot(p, '05-phone-dictation-reason-light')
  expect(p.errors).toEqual([])
  await p.context().close()
})

// A phone's on-screen keyboard (Playwright has none): what is visible gets shorter by the keyboard's height (compact-composer.spec.js)
async function keyboard(p, up) {
  const v = p.viewportSize()
  if (up && !p.kbFrom) { p.kbFrom = v; await p.setViewportSize({ width: v.width, height: v.height - Math.min(324, Math.round(v.height / 2)) }) }
  if (!up && p.kbFrom) { await p.setViewportSize(p.kbFrom); p.kbFrom = null }
}

// (change mobile-outputs-button-overlap, 2026-12-17: the room for the pile is kept while the keyboard is up too — it was 0 then and the last
// card's lower right lay under the pile; e2e/tests/feature/mobile-outputs-overlap.spec.js F-MOO-02 · 03)
test('F-PLR-06 휴대폰 390 자판이 올라온 때: 묶음은 입력 상자 바로 위, 목록이 묶음 몫으로 비우는 높이는 그대로 — 맨 아래 카드는 묶음 위', async ({ browser }) => {
  const p = await open(browser, PHONE)
  await room(p)
  const before = await p.locator('.col').evaluate((el) => el.style.getPropertyValue('--aside-room'))
  await ta(p).tap()
  await keyboard(p, true)
  await ta(p).fill('라인1 점검표에서')
  await settle(p)
  const h = await heights(p)
  console.log(`[F-PLR-06]${BEFORE ? ' BEFORE' : ''} keyboard up: ${JSON.stringify(h)}`)
  expect(before).not.toBe('0px')
  expect(await p.locator('.col').evaluate((el) => el.style.getPropertyValue('--aside-room'))).toBe(before)
  await lastClear(p)
  rightOverBox(h, 'keyboard up')
  await buttonsFree(p)
  // (the send button came in for the words: free too)
  expect(await under(p, await bb(composer(p).locator('.box .send')))).toBe('보내기')
  await shot(p, '06-phone-keyboard-light')
  await ta(p).fill('')
  await ta(p).blur()
  await keyboard(p, false)
  await settle(p)
  expect(await p.locator('.col').evaluate((el) => el.style.getPropertyValue('--aside-room'))).toBe(before)
  rightOverBox(await heights(p), 'keyboard down')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PLR-07 PC(회귀): 1280 프로젝트 방은 입력창 옆(beside) 그대로, 1600 은 오른쪽 목록, 1100 은 큰 묶음이 입력 상자 바로 위 — 밝은 · 밤', async ({ browser }) => {
  const colGap = (p) => p.evaluate(() => Math.round(document.querySelector('.col').getBoundingClientRect().bottom - document.querySelector('.astack').getBoundingClientRect().bottom))
  const cssVar = (p, name) => p.locator('.col').evaluate((el, n) => el.style.getPropertyValue(n), name)
  for (const theme of ['light', 'dark']) {
    const p = await open(browser, DESK, { theme })
    await p.goto(`/projects/${PRJ}`)
    await ta(p).waitFor({ timeout: 60_000 })
    // 1280 with the projects' column: room right of the composer — the pile beside it, 30px over the column's bottom, as it was
    await expect(stack(p)).toHaveAttribute('data-place', 'beside', { timeout: 30_000 })
    await expect(stack(p)).not.toHaveClass(/\bsmall\b/)
    await settle(p)
    const sb = await bb(stack(p)), cb = await bb(composer(p))
    expect(sb.x).toBeGreaterThan(cb.x + cb.width)
    expect(await colGap(p)).toBe(30)
    expect(await cssVar(p, '--aside-room')).toBe('0px')
    expect(await cssVar(p, '--pile-clear')).toBe('0px')
    await shot(p, `07-desk-room-${theme}`)
    if (theme === 'light') {
      // 1600: the list in the right column — no pile
      await p.setViewportSize({ width: 1600, height: 900 })
      await expect(p.getByTestId('artifact-list')).toBeVisible({ timeout: 30_000 })
      await expect(stack(p)).toHaveCount(0)
      expect(await cssVar(p, '--aside-room')).toBe('0px')
      await shot(p, '07-wide-room-light')
      // 1100: no room beside — the big pile right over the box
      await p.setViewportSize(MEDIUM.viewport)
      await expect(stack(p)).toHaveAttribute('data-place', 'above', { timeout: 30_000 })
      await settle(p)
      await toEnd(p)
      const h = await heights(p)
      console.log(`[F-PLR-07]${BEFORE ? ' BEFORE' : ''} 1100 project room: ${JSON.stringify(h)}`)
      rightOverBox(h, '1100')
      await buttonsFree(p)
      await lastClear(p)
      await shot(p, '07-medium-room-light')
    }
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})
