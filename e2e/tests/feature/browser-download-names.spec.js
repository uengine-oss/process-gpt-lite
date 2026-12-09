// 브라우저 작업으로 받은 파일 · 오디오 내려받기도 원래 이름으로 (변경 openspec/changes/browser-download-names, 스펙 browser-handoff · file-download).
// 2026-12-09 사용자 휴대폰 녹화: NotebookLM 「슬라이드 · 팟캐스트」 작업에서 받은 PDF 카드가 브라우저가 붙인 「download.pdf」였고, 오디오는 카드 제목은
// 맞았지만 재생기 ⋮ › 「다운로드」로 받으면 파일 이름이 저장소 키(UUID)였다.
//   F-BDN-01 PC 1280(밝은): 에이전트가 맡긴 브라우저 작업이 노트 스튜디오(대역)에서 슬라이드 · 오디오 오버뷰를 받는다 — 사이트는 「download.pdf」 ·
//            「download」로 넘기지만, 「다운로드」를 누른 에이전트가 화면에서 읽은 이름(file_name)을 주고 판정(모델 대역)이 사이트 이름은 그 파일을
//            말해 주지 못한다고 보아 카드는 「가나정밀 공정 개선 노트 - 슬라이드 자료.pdf」 · 「… - 오디오 오버뷰.m4a」. PDF 를 열어 「내려받기」 ·
//            오디오 재생기의 ⋮ › 「다운로드」로 받은 이름도 카드 이름이고 바이트는 사이트가 준 그대로
//   F-BDN-02 휴대폰 390(밝은, 터치): 같은 작업 — 카드 이름 · 재생기 ⋮ › 「다운로드」(탭)로 받은 이름이 카드 이름, 화면이 옆으로 넘치지 않음
//   F-BDN-03 휴대폰 390(밤): 같은 방에서 한 번 더 받으면 「… (2).pdf」 · 「… (2).m4a」 — 앞서 받은 카드는 그대로
//   F-BDN-04 PC: 사이트가 그 파일만의 이름(「가나정밀_공정개선_슬라이드_v3.pdf」)을 주면 판정이 사이트 이름을 골라 그대로 둔다
//   F-BDN-05 PC: 고치기 전에 들어온 카드(「download.pdf」 · 저장소 키 주소의 오디오)는 이름을 바꾸지 않고, 오디오 카드의 재생기 「다운로드」는
//            그 카드 이름으로 받는다
// 자기 스택(lib/localStack.js: 회사 browser-download-names 의 BFF + Vite, 9241 · 5641 부터 빈 포트), 이음오피스 office-host(PDF 편집기, 5440 부터),
// 가짜 모델 · 판정(9246 부터)과 가짜 deepagents(그다음 포트)는 이 파일이 띄운다 — 가짜 deepagents 는 스트림 도중에 Lite 의 /mcp/browser 를
// 사람의 토큰과 X-Conversation-Id 로 부른다. 사이트는 server/test/fixtures/noteStudio.mjs(지어낸 노트북 — 실제 NotebookLM 아님). 브라우저 작업은
// 그 BFF 의 진짜 Chromium 이 한다. 회사 · 사람은 지어낸 것(가나정밀 · 윤가람).
//   cd e2e && npx playwright test --project=feature tests/feature/browser-download-names.spec.js --workers=1   (공용 녹화 잠금 안에서)
//   RT_BDN_PORTS=<BFF>,<Vite>,<office host>,<fakes> (기본 9241,5641,5440,9246)
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { pathToFileURL } from 'node:url'
import { startStack, freePort, REPO, SERVER } from '../../lib/localStack.js'
import { startOfficeHost, officeHostDir } from '../../lib/officeHost.js'

test.use({ channel: 'chromium', trace: 'off', video: 'off' })
test.describe.configure({ mode: 'serial' })
const TENANT = 'browser-download-names'
const SHOTS = path.join(REPO, 'openspec/specs/browser-handoff/e2e/results')
const SHOTS_DL = path.join(REPO, 'openspec/specs/file-download/e2e/results')
const [API_FROM, WEB_FROM, HOST_FROM, FAKE_FROM] = (process.env.RT_BDN_PORTS || '9241,5641,5440,9246').split(',').map(Number)
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

let NOTEBOOK, OWN_NAME
const SLIDES = () => `${NOTEBOOK} - 슬라이드 자료.pdf`
const AUDIO = () => `${NOTEBOOK} - 오디오 오버뷰.m4a`
const ASK = { both: '가나정밀 공정 개선 노트의 슬라이드 자료랑 오디오 오버뷰를 노트 스튜디오에서 받아 줘', slides: '가나정밀 공정 개선 노트의 슬라이드 자료만 노트 스튜디오에서 받아 줘' }
const GOAL = { both: '노트 스튜디오에서 「가나정밀 공정 개선 노트」의 슬라이드 자료와 오디오 오버뷰를 받아 온다', slides: '노트 스튜디오에서 「가나정밀 공정 개선 노트」의 슬라이드 자료를 받아 온다' }
const STEPS = ['노트 스튜디오에서 받기', '결과 알려 주기']

// the files the made-up site hands over: a two-page slide deck printed by the browser (beforeAll) and a few seconds of tone in M4A (ffmpeg)
let SLIDES_PDF
const DECK = `<!doctype html><html lang="ko"><meta charset="utf-8"><style>@page{size:960px 540px;margin:0}body{margin:0;font-family:'Apple SD Gothic Neo',sans-serif}
.s{width:960px;height:540px;box-sizing:border-box;padding:64px 72px;page-break-after:always;background:#f6f7fb;color:#1d2433}.s:first-child{background:#1d3557;color:#fff}
h1{font-size:46px;margin:120px 0 16px}h2{font-size:34px;margin:0 0 28px}p,li{font-size:24px;line-height:1.6}small{opacity:.7;font-size:18px}</style>
<div class="s"><h1>가나정밀 공정 개선 노트</h1><p>슬라이드 자료</p><small>시험용으로 지어낸 자료입니다</small></div>
<div class="s"><h2>1. 용접 라인 불량 원인</h2><ul><li>3라인 오후 교대의 전류 편차</li><li>교체 주기를 넘긴 지그 마모</li></ul><h2>2. 개선 순서</h2><ul><li>지그 교체 → 전류 점검표 → 주간 확인</li></ul></div></html>`
function tone(seconds = 4) {
  const out = path.join(os.tmpdir(), `rt-bdn-${process.pid}-${Date.now()}.m4a`)
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', `sine=frequency=440:duration=${seconds}`, '-c:a', 'aac', '-b:a', '64k', out])
  const b = fs.readFileSync(out); fs.rmSync(out, { force: true }); return b
}
const TONE = tone()

// ---- the fake model and judge ----
const judged = [] // the name judgments the fake judge got: {site, agent, said}
const lastPage = (b) => { const m = [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); return m ? JSON.parse(m.content.split('\n')[0]) : { els: [], text: '' } }
const els = (b, text) => lastPage(b).els.filter((e) => e.text === text || e.name === text)
// the browser agent on the made-up notebook: ⋮ of an item → 「다운로드」 (with what the item is, as the page names it) — each item it was asked for
function browserMove(goal, b) {
  const which = goal === GOAL.slides ? ['slides'] : ['slides', 'audio']
  const k = b.messages.filter((m) => m.role === 'tool').length
  const item = which[Math.floor(k / 2)]
  if (!item) return ['finish', { summary: which.length > 1 ? '슬라이드 자료와 오디오 오버뷰를 받았어요.' : '슬라이드 자료를 받았어요.' }]
  if (k % 2 === 0) {
    const mv = els(b, 'more_vert')
    return ['click', { i: mv[item === 'slides' ? 0 : 1].i }]
  }
  return ['click', { i: els(b, '다운로드')[0].i, file_name: `${NOTEBOOK} - ${item === 'slides' ? '슬라이드 자료' : '오디오 오버뷰'}` }]
}
function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '')
  const names = (b.tools || []).map((t) => t.function?.name)
  if (b.logprobs) return { content: 'B' }
  if (sys.includes("Name the website(s) the person's own words ask")) return { content: JSON.stringify({ sites: ['127.0.0.1'], skills: [] }) }
  if (sys.includes('what you understood and how the work will go')) return { content: JSON.stringify({ understood: '노트 스튜디오에서 받아 드릴게요.', steps: STEPS, tier: 'standard', certainty: 'sure' }) }
  if (/Break a web task/.test(sys)) return { content: JSON.stringify({ title: '노트 스튜디오에서 받기', steps: ['노트북 열기', '받기'] }) }
  if (names.includes('finish')) {
    const goal = (/Goal: (.*)/.exec(sys)?.[1] || '').trim()
    const [name, args] = Object.values(GOAL).includes(goal) ? browserMove(goal, b) : ['finish', { summary: '끝났어요.' }]
    return { tool: { name, args } }
  }
  if (names.length) return { content: 'DELEGATE' }
  if (sys.includes("You watch an assistant's work")) return { content: JSON.stringify({ off: false, kind: 'none', confidence: 0.1 }) }
  if (/제목을|A title for/.test(sys)) return { content: '노트 스튜디오에서 받기' }
  return { content: b.response_format ? '{}' : 'OK' }
}
// the judgments: which name says what the file is (lib/downloadNames.js — a stand-in for the model: a name of the browser's own,
// 「download…」, says nothing of the file; one the site made for it does), what a press does (it only looks), a page that is not a wall
function judgeOf(keys, state = '') {
  if (keys.includes('site') && keys.includes('agent')) {
    const site = /사이트가 준 이름: "([^"]*)"/.exec(state)?.[1] ?? ''
    const agent = /에이전트가 화면에서 읽은 이름: "([^"]*)"/.exec(state)?.[1] ?? ''
    const said = /^download(\.|$)/.test(site) ? 'agent' : 'site'
    judged.push({ site, agent, said })
    return said === 'agent' ? { site: 0.03, agent: 0.97 } : { site: 0.9, agent: 0.1 }
  }
  if (keys.includes('irreversible')) return { look: 0.9 }
  if (keys.includes('login_needed')) return { ok: 1 }
  if (keys.includes('idle')) return { idle: 0.95, busy: 0.05 }
  if (keys.includes('none')) return { none: 1 }
  if (keys.includes('new')) return { new: 1 }
  return { other: 1 }
}

// ---- the fake deepagents: Lite's /mcp/browser in the middle of its stream, then the answer from the result ----
const agent = { calls: [], startUrl: '' }
let S, GR, site, host
const FINAL = ['done', 'failed', 'needs_review', 'cancelled']
async function mcp(jwt, conv, name, args) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/mcp/browser`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
    Authorization: `Bearer ${jwt}`, ...(conv ? { 'X-Conversation-Id': conv } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })
  const j = await r.json()
  const text = j.result?.content?.[0]?.text || j.error?.message || ''
  let out = null
  try { out = JSON.parse(text) } catch { /* an error's words */ }
  return { error: !!(j.error || j.result?.isError), out, text }
}
async function runAgent(body, res) {
  const msg = String(body.message || '')
  const conv = body.conversation_id || `c${Math.random().toString(36).slice(2, 12)}`
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const answer = (text) => { say({ type: 'plan_todos', todos: STEPS.map((content) => ({ content, status: 'completed' })) }); say({ type: 'token', content: text }); say({ type: 'done', content: text }); res.end() }
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  const goal = msg.includes(ASK.slides) ? GOAL.slides : GOAL.both
  agent.calls.push({ conv, goal })
  say({ type: 'plan_todos', todos: STEPS.map((content, i) => ({ content, status: i ? 'pending' : 'in_progress' })) })
  say({ type: 'token', content: '노트 스튜디오에서 직접 받아 올게요.' })
  const args = { goal, start_url: agent.startUrl || site.url, skill: 'fake-notes' }
  say({ type: 'tool_start', tool: 'browser_task', input: args })
  let r = await mcp(body.user_jwt, conv, 'browser_task', args)
  while (r.out && !FINAL.includes(r.out.state)) r = await mcp(body.user_jwt, conv, 'browser_task_wait', { task_id: r.out.task_id, seconds: 60 })
  const files = (r.out?.files || []).map((f) => f.name)
  answer(`${String(r.out?.summary || r.text).split('\n')[0]}${files.length ? ` 받은 파일: ${files.join(', ')}` : ''}`)
}

let servers = []
const listen = (srv, port) => new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => { servers.push(srv); ok() }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000)
  test.skip(!officeHostDir(), '빌드된 office-host 가 없음 (RT_OFFICE_HOST_DIR — 그 저장소 README §9)')
  for (const d of [SHOTS, SHOTS_DL]) fs.mkdirSync(d, { recursive: true })
  { const pg = await browser.newPage(); await pg.setContent(DECK); SLIDES_PDF = await pg.pdf({ width: '960px', height: '540px', printBackground: true }); await pg.close() }
  const LLM_PORT = freePort(FAKE_FROM, 6)
  const AGENT_PORT = freePort(LLM_PORT + 1, 6)
  await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (req.url.startsWith('/judge')) {
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({ probabilities: judgeOf((b.options || []).map((o) => o.key), String(b.state || '')), model: 'fake' }))
    }
    const r = answerLlm(b)
    const message = r.tool ? { role: 'assistant', content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name: r.tool.name, arguments: JSON.stringify(r.tool.args) } }] }
      : { role: 'assistant', content: r.content }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message, finish_reason: 'stop' }] }))
  }), LLM_PORT)
  await listen(http.createServer(async (req, res) => {
    const body = await bodyOf(req)
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    runAgent(body, res).catch((e) => { console.warn('[fake agent]', e.message); res.end() })
  }), AGENT_PORT)
  const fx = await import(pathToFileURL(path.join(SERVER, 'test/fixtures/noteStudio.mjs')).href)
  NOTEBOOK = fx.NOTEBOOK; OWN_NAME = fx.OWN_NAME
  site = await fx.startNoteStudio({ pdf: SLIDES_PDF, m4a: TONE })
  const skills = fs.mkdtempSync(path.join(os.tmpdir(), 'bdn-skills-'))
  fs.mkdirSync(path.join(skills, 'fake-notes'))
  fs.writeFileSync(path.join(skills, 'fake-notes', 'SKILL.md'), '---\nname: fake-notes\ndescription: 시험용 노트 스튜디오(지어낸 노트북)에서 슬라이드 자료와 오디오 오버뷰를 파일로 받아 온다.\nmetadata:\n  runs_in: browser\n  label: 노트 스튜디오\n---\n시험용.\n')
  host = await startOfficeHost({ from: HOST_FROM })
  S = await startStack({ tenant: TENANT, apiFrom: API_FROM, webFrom: WEB_FROM, officeTarget: host.url, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${LLM_PORT}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_JUDGE_URL: `http://127.0.0.1:${LLM_PORT}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${AGENT_PORT}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE,
    PRO_MCP_HUB_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '', PRO_OFFICE_HOST_URL: host.url,
    PRO_BROWSER_PROFILES: fs.mkdtempSync(path.join(os.tmpdir(), 'bdn-profiles-')), PRO_BROWSER_SKILLS_DIR: skills, PRO_BROWSER_PRIVATE_ALLOW: '127.0.0.1,localhost',
    PRO_BROWSER_TOOL_MS: '4000',
  } })
  GR = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  await S.join(GR)
  await S.api(GR.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
})
async function cleanData() {
  if (!GR) return
  const { admin } = await import(pathToFileURL(path.join(SERVER, 'lib/supa.js')).href)
  for (const dir of [`pgpt-pro/${GR.id}/att`, `pgpt-pro/${GR.id}`]) {
    const l = await admin.storage.from('files').list(dir, { limit: 1000 }).catch(() => ({ data: [] }))
    const keys = (l.data || []).filter((o) => o.id).map((o) => `${dir}/${o.name}`)
    if (keys.length) await admin.storage.from('files').remove(keys).catch(() => {})
  }
  await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [GR.id]).catch(() => {})
  await S.q(`delete from pro_threads where user_id=$1 and kind <> 'chat'`, [GR.id]).catch(() => {})
  await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, GR.id]).catch(() => {})
}
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => { s.closeAllConnections?.(); s.close(ok) })
  servers = []
  await site?.close()
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    await cleanData().catch(() => {})
    await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
    await S.stop()
  }
  await host?.stop()
})

// ---- the page ----
async function open(browser, opts = DESK, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, acceptDownloads: true })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    try { localStorage.removeItem('pgl-messenger-dock') } catch { /* none */ }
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
}
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 1500)),
]))
const shot = async (p, name, dir = SHOTS) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(dir, `${name}.png`) }) }
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const card = (p, name) => p.locator(`.row.r-agent [data-test="file-card"][data-file="${name}"]`)
const agentCards = (p) => p.locator('.row.r-agent [data-test="file-card"]')
const audioOf = (p, name) => p.locator(`[data-test="media-preview"][data-file="${name}"] audio`)
const cardsIn = async (threadId) => (await S.q(`select content from pro_messages where thread_id=$1 and kind='file' and role='agent' order by created_at`, [threadId])).map((r) => r.content)
const answered = (p) => expect(p.locator('.row.r-agent.k-text .bubble').filter({ hasText: '받았어요' }).last()).toBeVisible({ timeout: 90_000 })

// The browser's own player: its ⋮ (overflow) menu → 「다운로드」 — the controls are in the player's own shadow tree, so they are found through
// the page's DOM with it (CDP, pierce) and pressed where they are, by mouse or by a tap, as a person would
async function controlBox(cdp, pseudo) {
  const { root } = await cdp.send('DOM.getDocument', { depth: -1, pierce: true })
  const has = (n, k, v) => { const a = n.attributes || []; for (let i = 0; i < a.length; i += 2) if (a[i] === k && (v === undefined || a[i + 1] === v)) return true; return false }
  const find = (n, ok) => { if (ok(n)) return n; for (const c of [...(n.children || []), ...(n.shadowRoots || [])]) { const f = find(c, ok); if (f) return f } return null }
  // (the player marked for this press — a room has several: each has its own controls)
  const player = find(root, (n) => has(n, 'data-bdn-pick'))
  const found = player && find(player, (n) => has(n, 'pseudo', pseudo))
  if (!found) return null
  const bm = await cdp.send('DOM.getBoxModel', { backendNodeId: found.backendNodeId }).catch(() => null)
  if (!bm || bm.model.width < 2) return null
  const q = bm.model.content
  return { x: (q[0] + q[2] + q[4] + q[6]) / 4, y: (q[1] + q[3] + q[5] + q[7]) / 4 }
}
// → { name, buf } as the browser saved it (photo: a picture of the open menu, before 「다운로드」 is pressed)
async function playerDownload(p, audio, { tap = false, photo = null } = {}) {
  // (in the middle of the screen: the player's menu opens above it — at the top of the page it would open off the screen)
  await audio.evaluate((a) => { for (const x of document.querySelectorAll('[data-bdn-pick]')) x.removeAttribute('data-bdn-pick'); a.setAttribute('data-bdn-pick', '1'); a.scrollIntoView({ block: 'center' }) })
  // (its length read, as after the person played it: the player shows 「다운로드」 for a file it has looked at)
  const ready = await audio.evaluate((a) => new Promise((ok) => {
    if (a.readyState >= 1) return ok(true)
    const t = setTimeout(() => ok(false), 15000)
    a.addEventListener('loadedmetadata', () => { clearTimeout(t); ok(true) }, { once: true })
    a.preload = 'metadata'; a.load()
  }))
  expect(ready).toBe(true)
  await p.waitForTimeout(400)
  const cdp = await p.context().newCDPSession(p)
  const press = (b) => (tap ? p.touchscreen.tap(b.x, b.y) : p.mouse.click(b.x, b.y))
  let dl = await controlBox(cdp, '-internal-media-controls-download-button')
  if (!dl) {
    const more = await controlBox(cdp, '-internal-media-controls-overflow-button')
    expect(more, 'the player has its ⋮ menu').toBeTruthy()
    await press(more)
    await p.waitForTimeout(500)
    dl = await controlBox(cdp, '-internal-media-controls-download-button')
  }
  expect(dl, 'the player offers 「다운로드」').toBeTruthy()
  if (photo) await photo()
  const [d] = await Promise.all([p.waitForEvent('download', { timeout: 30_000 }), press(dl)])
  const file = await d.path()
  await cdp.detach().catch(() => {})
  return { name: d.suggestedFilename(), buf: fs.readFileSync(file) }
}
async function download(p, button) {
  const [dl] = await Promise.all([p.waitForEvent('download', { timeout: 60_000 }), button.click()])
  return { name: dl.suggestedFilename(), buf: fs.readFileSync(await dl.path()) }
}

test('F-BDN-01 PC: 사이트가 「download.pdf」 · 「download」로 넘겨도 카드는 화면에서 읽은 이름 — PDF 「내려받기」 · 재생기 「다운로드」도 그 이름', async ({ browser }) => {
  test.setTimeout(240_000)
  const tid = await clearMain()
  judged.length = 0
  agent.startUrl = site.url
  const p = await open(browser)
  await send(p, ASK.both)
  await answered(p)
  // the cards: what the agent read on the screen, the extension the bytes show — never the browser's 「download.pdf」
  const cards = await cardsIn(tid)
  expect(cards.map((c) => c.name)).toEqual([SLIDES(), AUDIO()])
  expect(cards.map((c) => c.type)).toEqual(['application/pdf', 'audio/mp4'])
  for (const c of cards) expect(c.fromTask?.title).toBeTruthy()
  // a model read both: the site's names said nothing of the files
  expect(judged.map((j) => [j.site, j.agent, j.said])).toEqual([['download.pdf', SLIDES(), 'agent'], ['download', AUDIO(), 'agent']])
  expect(site.hits).toEqual(['/dl/slides', '/dl/audio/download'])
  await expect(card(p, SLIDES())).toBeVisible()
  await expect(card(p, AUDIO())).toBeVisible()
  await expect(p.locator('[data-test="file-card"][data-file="download.pdf"]')).toHaveCount(0)
  await expect(p.locator('[data-test="file-card"][data-file^="download"]')).toHaveCount(0)
  await card(p, SLIDES()).scrollIntoViewIfNeeded()
  await shot(p, 'bdn01-1-cards-1280')
  // the audio card's own player: its ⋮ › 「다운로드」 saves the card's name, the site's bytes
  const audio = audioOf(p, AUDIO())
  expect(new URL(await audio.getAttribute('src')).searchParams.get('download')).toBe(AUDIO())
  const got = await playerDownload(p, audio, { photo: () => shot(p, 'bdn01-2-player-menu-1280', SHOTS_DL) })
  expect(got.name).toBe(AUDIO())
  expect(got.buf.equals(TONE)).toBe(true)
  // the PDF card: opened in the editor, 「내려받기」 → the card's name, the site's bytes
  await card(p, SLIDES()).locator('button.file').click()
  const oef = p.locator('.oef')
  await expect(oef.locator('iframe.frm')).toHaveAttribute('src', /\/office\/pdf\/\?src=/, { timeout: 30_000 })
  await expect(p.locator('[data-testid="oef-opening"]')).toHaveCount(0, { timeout: 90_000 })
  await p.waitForTimeout(1500)
  const pdf = await download(p, oef.locator('[data-testid="oef-download"]'))
  expect(pdf.name).toBe(SLIDES())
  expect(pdf.buf.equals(SLIDES_PDF)).toBe(true)
  await expect(p.locator('[data-test="download-note"]')).toHaveText(`내려받았어요 · ${SLIDES()}`)
  await shot(p, 'bdn01-3-pdf-downloaded-1280', SHOTS_DL)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-BDN-02 휴대폰 390(터치): 카드 이름 · 재생기 ⋮ › 「다운로드」(탭)로 받은 이름이 화면에서 읽은 이름, 옆으로 넘치지 않음', async ({ browser }) => {
  test.setTimeout(240_000)
  const tid = await clearMain()
  judged.length = 0
  site.hits.length = 0
  const p = await open(browser, PHONE)
  await send(p, ASK.both)
  await answered(p)
  expect((await cardsIn(tid)).map((c) => c.name)).toEqual([SLIDES(), AUDIO()])
  await expect(card(p, SLIDES())).toBeVisible()
  await card(p, AUDIO()).scrollIntoViewIfNeeded()
  expect(await noOverflow(p)).toBe(true)
  await shot(p, 'bdn02-1-cards-390')
  const got = await playerDownload(p, audioOf(p, AUDIO()), { tap: true, photo: () => shot(p, 'bdn02-2-player-menu-390', SHOTS_DL) })
  expect(got.name).toBe(AUDIO())
  expect(got.buf.equals(TONE)).toBe(true)
  expect(await noOverflow(p)).toBe(true)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-BDN-03 휴대폰 390(밤): 같은 방에서 한 번 더 받으면 「(2)」로 갈리고 앞서 받은 카드는 그대로', async ({ browser }) => {
  test.setTimeout(240_000)
  const [main] = await S.api(GR.token, '/threads')
  const before = await cardsIn(main.id)
  expect(before.map((c) => c.name)).toEqual([SLIDES(), AUDIO()])
  const p = await open(browser, PHONE, { theme: 'dark' })
  await send(p, ASK.both)
  await expect.poll(async () => (await cardsIn(main.id)).length, { timeout: 90_000 }).toBe(4)
  await answered(p)
  const after = await cardsIn(main.id)
  const two = (n) => n.replace(/\.(pdf|m4a)$/, ' (2).$1')
  expect(after.map((c) => c.name)).toEqual([SLIDES(), AUDIO(), two(SLIDES()), two(AUDIO())])
  // the earlier ones: the same cards, the same files
  expect(after.slice(0, 2).map((c) => c.url)).toEqual(before.map((c) => c.url))
  await expect(card(p, two(SLIDES()))).toBeVisible()
  // (a long name is cut before its ending on the phone: 「 (2).pdf」 · 「 (2).m4a」 stay on the card)
  for (const [n, tail] of [[two(SLIDES()), ' (2).pdf'], [two(AUDIO()), ' (2).m4a']]) {
    const t = card(p, n).locator('.fmeta .ftail')
    await expect(t).toHaveText(tail)
    const [tb, bb] = [await t.boundingBox(), await card(p, n).locator('.fmeta b').boundingBox()]
    expect(tb.x + tb.width).toBeLessThanOrEqual(bb.x + bb.width + 0.5)
  }
  await expect(card(p, two(SLIDES())).locator('.fmeta b')).toHaveAttribute('title', two(SLIDES()))
  await card(p, two(AUDIO())).scrollIntoViewIfNeeded()
  expect(await noOverflow(p)).toBe(true)
  await shot(p, 'bdn03-again-390-dark')
  const got = await playerDownload(p, audioOf(p, two(AUDIO())), { tap: true })
  expect(got.name).toBe(two(AUDIO()))
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-BDN-04 PC: 사이트가 그 파일만의 이름을 주면 판정이 그 이름을 골라 그대로 둔다', async ({ browser }) => {
  test.setTimeout(180_000)
  const tid = await clearMain()
  judged.length = 0
  agent.startUrl = `${site.url}?named=1`
  const p = await open(browser)
  await send(p, ASK.slides)
  await answered(p)
  expect((await cardsIn(tid)).map((c) => c.name)).toEqual([OWN_NAME])
  expect(judged.map((j) => [j.site, j.agent, j.said])).toEqual([[OWN_NAME, SLIDES(), 'site']])
  await expect(card(p, OWN_NAME)).toBeVisible()
  await card(p, OWN_NAME).scrollIntoViewIfNeeded()
  await shot(p, 'bdn04-own-name-1280')
  expect(p.errors).toEqual([])
  agent.startUrl = site.url
  await p.context().close()
})

test('F-BDN-05 PC: 고치기 전에 들어온 카드는 이름 그대로 — 오디오 카드의 재생기 「다운로드」는 카드 이름으로', async ({ browser }) => {
  test.setTimeout(120_000)
  const tid = await clearMain()
  // two cards as they came before this change: the slides under the browser's name, the audio named after the page with its storage key
  const { admin } = await import(pathToFileURL(path.join(SERVER, 'lib/supa.js')).href)
  const { config } = await import(pathToFileURL(path.join(SERVER, 'config.js')).href)
  const put = async (ext, buf, type) => {
    const key = `pgpt-pro/${GR.id}/att/${crypto.randomUUID()}.${ext}`
    const { error } = await admin.storage.from('files').upload(key, buf, { contentType: type, upsert: false })
    if (error) throw error
    return { key, url: `${config.supabaseUrl}/storage/v1/object/public/files/${key}` }
  }
  const OLD_AUDIO = `${NOTEBOOK} - 노트 스튜디오.m4a`
  const a = await put('pdf', SLIDES_PDF, 'application/pdf')
  const b = await put('m4a', TONE, 'audio/mp4')
  const fromTask = { title: 'NotebookLM 슬라이드 · 팟캐스트 만들기', by: 'agent' }
  for (const c of [{ name: 'download.pdf', url: a.url, size: SLIDES_PDF.length, type: 'application/pdf', fromTask }, { name: OLD_AUDIO, url: b.url, size: TONE.length, type: 'audio/mp4', fromTask }]) {
    await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1, 'agent', 'file', $2)`, [tid, c])
  }
  const p = await open(browser)
  await expect(card(p, 'download.pdf')).toBeVisible({ timeout: 20_000 })
  await expect(card(p, OLD_AUDIO)).toBeVisible()
  // the player's 「다운로드」: the card's name, not the storage key (…/<uuid>.m4a)
  const got = await playerDownload(p, audioOf(p, OLD_AUDIO))
  expect(got.name).toBe(OLD_AUDIO)
  expect(got.name).not.toMatch(/^[0-9a-f-]{36}\.m4a$/)
  await shot(p, 'bdn05-earlier-cards-1280', SHOTS_DL)
  // the rows are as they were
  expect((await cardsIn(tid)).map((c) => c.name)).toEqual(['download.pdf', OLD_AUDIO])
  expect(p.errors).toEqual([])
  await p.context().close()
})
