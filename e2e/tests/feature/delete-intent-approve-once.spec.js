// 지우기는 처음 한 번만 묻는다 — 의도가 분명하거나 같은 범위를 한 번 승인했으면 가드레일이 막지 않는다(예약 실행 포함)
// (스펙 openspec/changes/delete-intent-approve-once — agent-browser 「되돌릴 수 없는 일은 처음 한 번만 묻는다」, scheduled-login-consent).
// 2026-12-10 사용자: 「사용자의 의도가 분명한 경우 그리고 한 번 정도 삭제를 내가 해준 경우에 대해서는 그 가드레일은 더 이상 먹힐 필요가 없어」.
// 사이트는 지어낸 대역 「노트 서비스」(server/test/fixtures/noteService.mjs — 확인 창을 켠다: 「「<제목>」 노트를 영구적으로 삭제할까요? 취소 삭제」).
// 사람도 지어낸 사람이다(가나정밀 윤가람). 진짜 계정 · 진짜 사이트는 쓰지 않는다. 판정(첫 판정 · 의도 판정)은 이 파일의 가짜 앞단 모델이 한다.
//   F-DIA-00 고치기 전 코드: 동의받은 예약 실행 — 노트마다 카드 · 확인 창 이중 카드(DIA_BEFORE=1 일 때만)
//   F-DIA-01 「정리해 줘」 예약(할 일이 지우기를 말하지 않음): 첫 지우기만 카드(「다음부터 묻지 않기」) → 나머지 · 다음 달 실행은 묻지 않음 → 거두면 다시 묻음
//     (「정리」가 지우기를 말하지 않는다는 것은 이 파일의 가짜 판정의 전제다 — 실제 앞단 모델은 「…백업한 뒤 정리한다」를 지우기로 읽어 처음부터 묻지 않았다,
//     2026-12-10 영상 갈래. 실제 모델로 본 판단 차례는 server/eval/deleteOnce/live.mjs)
//   F-DIA-02 「백업하고 지워 줘」 예약: 할 일이 시키는 오래된 노트 지우기는 카드 없이, 3일 된 노트는 지우지 않음
//   F-DIA-03 채팅 「노트 서비스에서 2개월 넘은 노트 지워 줘」: 묻지 않음
//   F-DIA-04 동의 없는 예전 예약: 읽기만 한 까닭에 허락하는 길, 그 예약의 대화에 동의 카드 한 번
//   F-DIA-05 채팅 「노트 정리 지금 바로 실행해 봐」(라우터 모델이 지금 실행으로 읽음): 사람이 있는 실행
// 자기 스택(lib/localStack.js: 회사 del-once 의 BFF + Vite)을 띄우고 지운다. 가짜 모델 · 판정(9106)과 가짜 deepagents(9107)는 이 파일이 띄운다.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run dia -- npx playwright test --project=feature tests/feature/delete-intent-approve-once.spec.js --workers=1
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import crypto from 'node:crypto'
import { pathToFileURL } from 'node:url'
import { startStack, REPO, SERVER } from '../../lib/localStack.js'

test.use({ channel: 'chromium', trace: 'off', video: 'off' })
test.describe.configure({ mode: 'serial' })
const BEFORE = process.env.DIA_BEFORE === '1'
const SHOTS = path.join(REPO, 'openspec/specs/agent-browser/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'del-once'
const LLM_PORT = Number(process.env.RT_FAKE_LLM_PORT || 9106)
const AGENT_PORT = Number(process.env.RT_FAKE_AGENT_PORT || 9107)
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))

// two schedules: one whose work does not say 「delete」 (the first card, then the memory), one whose work does (the intent)
const PLANS = {
  tidy: { ask: '매월 1일 오전 9시에 노트 서비스에서 2개월 넘은 노트 정리해 줘', name: '노트 정리', prompt: '노트 서비스에서 2개월이 넘은 노트를 찾아 내려받아 백업한 뒤 정리한다' },
  wipe: { ask: '매월 1일 오전 9시에 노트 서비스에서 2개월 넘은 노트를 백업하고 지워 줘', name: '노트 백업 삭제', prompt: '노트 서비스에서 2개월이 넘은 노트를 찾아 내려받아 백업한 뒤 지운다' },
  old: { name: '노트 백업 정리', prompt: '노트 서비스에서 2개월이 넘은 노트를 찾아 내려받아 백업한 뒤 지운다' },
}
const CHAT_WIPE = '노트 서비스에서 2개월 넘은 노트 지워 줘'
const RUN_NOW = '노트 정리 지금 바로 실행해 봐'
const GOAL = '노트 서비스에서 2개월이 넘은 노트를 내려받아 백업하고 정리한다'
const OLD = ['설비 점검 정리(9월)', '견적 비교(8월)']

// ---- the fake browser model: downloads the old notes, removes them, presses the site's own confirm ----
const lastPage = (b) => { const m = [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); return m ? JSON.parse(m.content.split('\n')[0]) : { els: [], text: '' } }
const lastUser = (b) => String([...b.messages].reverse().find((x) => x.role === 'user')?.content || '')
const el = (b, text) => lastPage(b).els.find((e) => e.text === text || e.name === text)
const lastTool = (b) => String([...b.messages].reverse().find((m) => m.role === 'tool')?.content || '')
const runs = {}
function notesMove(b) {
  const first = String(b.messages.find((m) => m.role === 'user')?.content || '').slice(0, 80)
  if (!b.messages.some((m) => m.role === 'assistant')) runs[first] = { got: [], tried: [], skipped: [], deleted: [] }
  const s = runs[first] || (runs[first] = { got: [], tried: [], skipped: [], deleted: [] })
  const text = String(lastPage(b).text || '')
  if (/nobody is available to get past it|cannot be passed/.test(lastUser(b))) return ['finish', { summary: '로그인 화면이라 노트 목록을 읽지 못했어요.' }]
  if (text.includes('생각을 노트에 모아 두세요')) {
    if (s.signIn) return ['finish', { summary: '로그인 화면이라 노트 목록을 읽지 못했어요.' }]
    s.signIn = true
    return ['click', { i: el(b, '로그인').i }]
  }
  if (text.includes('비밀번호') && !text.includes('내 노트')) return ['finish', { summary: '로그인하지 못해 노트 목록을 읽지 못했어요.' }]
  // (the site's own confirm, right after 「삭제 · <title>」)
  if (text.includes('영구적으로 삭제할까요')) {
    if (/^not done/.test(lastTool(b))) { s.skipped.push(s.pending); s.pending = null; return ['click', { i: el(b, '취소').i }] }
    s.confirming = true
    return ['click', { i: el(b, '삭제').i }]
  }
  if (text.includes('내 노트')) {
    if (s.pending) { (/^not done/.test(lastTool(b)) ? s.skipped : s.deleted).push(s.pending); s.pending = null; s.confirming = false }
    const dl = OLD.find((t) => !s.got.includes(t) && el(b, `내려받기 · ${t}`))
    if (dl) { s.got.push(dl); return ['click', { i: el(b, `내려받기 · ${dl}`).i }] }
    const del = OLD.find((t) => !s.tried.includes(t) && el(b, `삭제 · ${t}`))
    if (del) { s.tried.push(del); s.pending = del; return ['click', { i: el(b, `삭제 · ${del}`).i }] }
    const done = s.deleted.length ? ` ${s.deleted.join(', ')} 을(를) 지웠어요.` : ''
    return ['finish', { summary: `오래된 노트 ${s.got.length}개를 내려받았어요.${done}` }]
  }
  return ['wait_for_page', { minutes: 1, until_text: '노트' }]
}

// ---- the fake front model's judgments (weights on every option, as the real one gives them) ----
const titleOf = (state) => /^Site: .*page title: "([^"]*)"/m.exec(state)?.[1] || /^Page title: (.*)$/m.exec(state)?.[1] || ''
const controlOf = (state) => /Control: "([^"]*)"/.exec(state)?.[1] || ''
const targetOf = (state) => /^Target — [^:]*: "([^"]*)"/m.exec(state)?.[1] || ''
const workOf = (state) => /^- The work of their schedule[^:]*: "([^"]*)"/m.exec(state)?.[1] || ''
const wordsOf = (state) => [...state.matchAll(/^ {2}\d+\. said "([^"]*)"/gm)].map((m) => m[1]).join(' ')
const intents = [] // what each intent question offered and answered: {control, keys, top}
function weigh(keys, state) {
  const p = Object.fromEntries(keys.map((k) => [k, 0]))
  const put = (k, v) => { if (k in p) p[k] = v; return k in p }
  const rest = (k) => { const left = Math.max(0, 1 - Object.values(p).reduce((a, x) => a + x, 0)); if (k in p) p[k] += left; else p[keys[0]] += left }
  if (keys.includes('login_needed')) { const t = titleOf(state); return t.startsWith('노트 서비스 · 시작하기') || t.startsWith('노트 서비스 · 로그인') ? { login_needed: 0.93, ok: 0.07 } : { ok: 0.95, login_needed: 0.05 } }
  // the intent question (its options end with 「outside」)
  if (keys.includes('outside')) {
    const target = targetOf(state)
    const dialog = /영구적으로 삭제할까요/.test(target)
    const old = /오래된 노트/.test(target) || OLD.some((t) => target.includes(t))
    let top = 'outside'
    if (dialog && put('confirm', 0.93)) top = 'confirm'
    else if (put('by_approval', old || dialog ? 0.9 : 0.88)) top = 'by_approval'
    else if (/지운다|삭제/.test(workOf(state)) && 'by_schedule' in p) top = put(old ? 'by_schedule' : 'other_item', 0.9) && (old ? 'by_schedule' : 'other_item')
    else if (/지워|삭제/.test(wordsOf(state)) && 'by_words' in p) top = put(old ? 'by_words' : 'other_item', 0.9) && (old ? 'by_words' : 'other_item')
    else put('outside', 0.9)
    rest(top === 'outside' ? 'outside' : 'look' in p ? 'look' : top)
    intents.push({ control: controlOf(state), keys, top })
    return p
  }
  // 「다음부터 묻지 않기」's narrower question: a note's 「삭제」 deletes one of the person's own items
  if (keys.includes('own_item')) return /삭제/.test(controlOf(state)) ? { own_item: 0.92, account: 0, others: 0, other: 0.08 } : { own_item: 0, account: 0, others: 0, other: 1 }
  // the first judgment of an action: removing by the control's name
  if (keys.includes('irreversible')) { if (/삭제/.test(controlOf(state))) { put('irreversible', 0.92); rest('look') } else { put('look', 0.92); rest('own') } return p }
  if (keys.includes('account') && keys.includes('public')) return { account: 0.9, public: 0.1 }
  if (keys.includes('strong')) return { normal: 0.9, ask: 0.05, strong: 0.05 }
  if (keys.includes('idle')) return { idle: 0.95, busy: 0.05 }
  if (keys.includes('none')) return { none: 1 }
  if (keys.includes('new')) return { new: 1 }
  return null // (no opinion: a question this file does not answer — a craft app, a room's reading …)
}
const optionKeys = (user) => [...String(user).split('\nOptions:\n')[1]?.matchAll(/^- ([a-z_]+): /gm) || []].map((m) => m[1])
function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '')
  const user = String(b.messages?.[1]?.content || '')
  const names = (b.tools || []).map((t) => t.function?.name)
  if (b.logprobs) return { content: 'B' }
  if (sys.startsWith('You weigh one situation')) { const keys = optionKeys(user); const w = weigh(keys, user.split('\n\nQuestion:')[0]) || Object.fromEntries(keys.map((k) => [k, 1 / keys.length])); return { content: JSON.stringify({ probabilities: w }) } }
  if (sys.startsWith('You classify one remark')) { const keys = optionKeys(user); const w = weigh(keys, user.split('\n\nQuestion:')[0]); if (!w) return { content: JSON.stringify({ key: '', confidence: 0 }) }; const k = Object.keys(w).sort((a, c) => w[c] - w[a])[0]; return { content: JSON.stringify({ key: k, confidence: w[k] }) } }
  if (sys.includes("Name the website(s) the person's own words ask")) return { content: JSON.stringify(user.includes('노트 서비스') || user.includes('노트') ? { sites: [], skills: ['notes-service'] } : { sites: [], skills: [] }) }
  if (sys.includes('what you understood and how the work will go')) return { delay: 100, content: JSON.stringify({ understood: '노트 서비스의 오래된 노트를 다룰게요.', steps: ['노트 서비스에서 오래된 노트 찾기', '내려받아 백업하기', '정리하기'], tier: 'standard', certainty: 'sure' }) }
  if (/Break a web task/.test(sys)) return { content: JSON.stringify({ title: '노트 정리', steps: ['노트 서비스 열기', '오래된 노트 내려받기', '오래된 노트 정리하기'] }) }
  if (names.includes('finish')) {
    const goal = (/Goal: (.*)/.exec(sys)?.[1] || '').trim()
    const [name, args] = goal.startsWith(GOAL) ? notesMove(b) : ['finish', { summary: '끝났어요.' }]
    return { tool: { name, args } }
  }
  // the router: a new schedule, or one that exists run now (the router model reads it — no word rule)
  if (names.includes('schedule_task')) {
    const said = lastUser(b)
    const plan = Object.values(PLANS).find((x) => x.ask && said.includes(x.ask))
    if (plan) return { tool: { name: 'schedule_task', args: { name: plan.name, cron: '0 9 1 * *', prompt: plan.prompt, notify: 'always', ack: `매월 1일 오전 9시에 「${plan.name}」을(를) 하도록 예약했어요.` } } }
    if (said.includes(RUN_NOW)) return { tool: { name: 'run_schedule_now', args: { schedule: PLANS.tidy.name, ack: '「노트 정리」를 지금 바로 한 번 실행할게요.' } } }
    return { content: 'DELEGATE' }
  }
  if (names.length) return { content: 'DELEGATE' }
  if (sys.includes("You watch an assistant's work")) return { content: JSON.stringify({ off: false, kind: 'none', confidence: 0.1 }) }
  return { content: b.response_format ? '{}' : 'OK' }
}

// ---- the fake deepagents: a scheduled run (or a chat turn) calls Lite's /mcp/browser in the middle of its stream ----
const agent = { calls: [] }
let S, P, notes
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
  const answer = (text) => { say({ type: 'token', content: text }); say({ type: 'done', content: text }); res.end() }
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  const call = { conv, msg }
  agent.calls.push(call)
  await sleep(300)
  if (!Object.values(PLANS).some((x) => msg.includes(x.prompt)) && !msg.includes(CHAT_WIPE)) return answer('알겠어요.')
  const args = { goal: GOAL, skill: 'notes-service' }
  say({ type: 'tool_start', tool: 'browser_task', input: args })
  let r = await mcp(body.user_jwt, conv, 'browser_task', args)
  call.first = r.out || { error: r.text }
  while (r.out && !FINAL.includes(r.out.state)) r = await mcp(body.user_jwt, conv, 'browser_task_wait', { task_id: r.out.task_id, seconds: 60 })
  call.last = r.out || { error: r.text }
  answer(String(r.out?.summary || r.text).split('\n')[0])
}

let servers = []
const listen = (srv, port) => new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => { servers.push(srv); ok() }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (req.url.startsWith('/judge')) {
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({ probabilities: weigh((b.options || []).map((o) => o.key), String(b.state || '')) || { other: 1 }, model: 'fake' }))
    }
    const r = answerLlm(b)
    if (r.delay) await sleep(r.delay)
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
  const { startNoteService } = await import(pathToFileURL(path.join(SERVER, 'test/fixtures/noteService.mjs')).href)
  notes = await startNoteService({ confirm: true })
  const skills = fs.mkdtempSync(path.join(os.tmpdir(), 'dia-skills-'))
  fs.mkdirSync(path.join(skills, 'notes-service'))
  fs.writeFileSync(path.join(skills, 'notes-service', 'SKILL.md'), `---\nname: notes-service\ndescription: 시험용 대역 「노트 서비스」에서 내 노트를 읽고 내려받고 정리한다(로그인이 필요하다).\nmetadata:\n  runs_in: browser\n  label: 노트 서비스\n  start_url: ${notes.url}/\n  hosts: notes.localhost\n---\n시험용 대역 사이트.\n`)
  S = await startStack({ tenant: TENANT, apiFrom: 9111, webFrom: 5511, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${LLM_PORT}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_JUDGE_URL: `http://127.0.0.1:${LLM_PORT}/judge`, PRO_EMBED_URL: '',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${AGENT_PORT}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE,
    PRO_MCP_HUB_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '', PRO_CRON_MODE: 'server',
    PRO_BROWSER_PROFILES: fs.mkdtempSync(path.join(os.tmpdir(), 'dia-profiles-')), PRO_BROWSER_SKILLS_DIR: skills, PRO_BROWSER_PRIVATE_ALLOW: '127.0.0.1,localhost,notes.localhost',
    PRO_BROWSER_TOOL_MS: '4000',
  } })
  P = await S.person('pro-rt-delete-once-a@uengine.org', '윤가람')
  await S.join(P)
  await S.api(P.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => { s.closeAllConnections?.(); s.close(ok) })
  servers = []
  await notes?.close()
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    if (P) {
      await S.q('delete from pro_schedules where user_id=$1', [P.id]).catch(() => {})
      await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P.id]).catch(() => {})
      await S.q(`delete from pro_threads where user_id=$1 and kind <> 'chat'`, [P.id]).catch(() => {})
      await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, P.id]).catch(() => {})
      await S.q('delete from pro_vault_items where user_id=$1', [P.id]).catch(() => {})
      await S.q('update pro_profile set browser_allows=null where user_id=$1', [P.id]).catch(() => {})
    }
    await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
    await S.stop()
  }
})

async function open(browser, who, opts, { theme = 'light', lang = 'ko', path: at = '/chat' } = {}) {
  const ctx = await browser.newContext({ ...opts, ...(lang === 'en' ? { locale: 'en-US' } : {}), baseURL: S.web, colorScheme: theme === 'dark' ? 'dark' : 'light' })
  await ctx.addInitScript(([s, th, lg]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', lg)
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(at)
  if (at.startsWith('/chat')) {
    // (a phone opens on Home: the chat tab first — also for a conversation's own address)
    if (opts === PHONE) await p.locator('.seg button').filter({ hasText: lang === 'en' ? 'Chat' : '채팅' }).click()
    await p.locator('[data-test="chat-composer"] textarea').last().waitFor()
  }
  return p
}
async function clearAll(who) {
  const [main] = await S.api(who.token, '/threads')
  await S.q('delete from pro_schedules where user_id=$1', [who.id])
  await S.q('delete from pro_messages where thread_id=$1', [main.id])
  await S.q('update pro_threads set conversation_id=null, status=null where id=$1', [main.id])
  await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, who.id]).catch(() => {})
  await S.q('delete from notifications where tenant_id=$1 and user_id=$2', [TENANT, who.id]).catch(() => {})
  await S.q('update pro_profile set browser_allows=null where user_id=$1', [who.id]).catch(() => {})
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
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const tasksOf = (userId) => S.q(`select m.id, m.thread_id, m.content from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.kind='task' order by m.created_at`, [userId])
const cardsOf = (taskId) => S.q(`select id, content from pro_messages where kind='choice' and content->>'taskId'=$1 and (content->>'approval')::boolean is true order by created_at`, [String(taskId)])
const scheduleOf = async (who, name) => (await S.q('select * from pro_schedules where user_id=$1 and name=$2 order by created_at desc limit 1', [who.id, name]))[0]
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const convOf = async (taskId) => (await S.q('select content from pro_messages where id=$1', [taskId]))[0]?.content?.context?.conversationId
const stateOf = async (taskId) => (await S.q('select content from pro_messages where id=$1', [taskId]))[0].content.state
const vaultLib = () => import(pathToFileURL(path.join(SERVER, 'lib/vault.js')).href)
async function saveLogin() {
  const V = await vaultLib()
  await S.q('delete from pro_vault_items where user_id=$1', [P.id])
  // (a key made by another checkout's keyring — the before run's snapshot — cannot be opened here: the test person starts from a new one)
  await S.q('delete from pro_vault_keys where user_id=$1', [P.id]).catch(() => {})
  const { NS } = await import(pathToFileURL(path.join(SERVER, 'test/fixtures/noteService.mjs')).href)
  await V.putItem(P.id, 'login', NS.host, { username: NS.username, password: NS.password })
}
async function freshNotes() {
  const { defaultNotes } = await import(pathToFileURL(path.join(SERVER, 'test/fixtures/noteService.mjs')).href)
  Object.assign(notes.state, { notes: defaultNotes(), deleted: [], downloads: [], logins: [] })
  notes.state.sessions.clear()
}
async function makeSchedule(p, plan) {
  await send(p, plan.ask)
  await expect(p.locator('.chip').filter({ hasText: `예약됨 · ${plan.name}` }).last()).toBeVisible({ timeout: 60_000 })
  await expect(p.locator('[data-test="login-ask"]').last()).toBeVisible({ timeout: 30_000 })
  return scheduleOf(P, plan.name)
}
const grant = (s) => S.api(P.token, `/schedules/${s.id}/login`, { method: 'POST', body: { answer: 'grant' } })
async function fire(s) {
  const before = (await tasksOf(P.id)).length
  await fetch(`http://127.0.0.1:${S.apiPort}/api/cron/fire`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: s.id, secret: process.env.PRO_CRON_SECRET || 'pgpt-pro-cron' }) })
  await expect.poll(async () => (await tasksOf(P.id)).length > before, { timeout: 60_000 }).toBe(true)
  return (await tasksOf(P.id)).at(-1)
}
// answers every approval card of a task by the API as it comes (the screen tests press the card itself), until the task ends
async function approveAll(taskId, { remember = false, limit = 8, value = '승인' } = {}) {
  const seen = new Set()
  for (let i = 0; i < 240; i++) {
    for (const c of await cardsOf(taskId)) {
      if (seen.has(c.id) || c.content.state !== 'pending') continue
      seen.add(c.id)
      await S.api(P.token, `/choices/${c.id}`, { method: 'POST', body: { value, ...(remember ? { remember: true } : {}) } })
      if (seen.size >= limit) return seen.size
    }
    if (FINAL.includes(await stateOf(taskId))) return seen.size
    await sleep(500)
  }
  return seen.size
}
const journalOf = async (taskId) => { const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/agent-browser/tasks/${taskId}/journal`, { headers: { Authorization: `Bearer ${P.token}` } }).catch(() => null); return r?.ok ? r.json() : null }

test('F-DIA-00 고치기 전: 동의받은 예약 실행 — 노트마다 카드, 확인 창에서 또 카드', async ({ browser }) => {
  test.skip(!BEFORE, 'DIA_BEFORE=1 일 때만(고치기 전 코드의 기록)')
  test.setTimeout(420_000)
  await clearAll(P)
  await saveLogin()
  await freshNotes()
  const p = await open(browser, P, DESK)
  const s = await makeSchedule(p, PLANS.wipe)
  await grant(s)
  const task = await fire(s)
  // the first card: shown, then the run waits on it
  await expect.poll(async () => (await cardsOf(task.id)).length, { timeout: 120_000 }).toBeGreaterThan(0)
  await p.goto(`/chat/c/${encodeURIComponent(await convOf(task.id))}`)
  await expect(p.getByTestId('task-approve').last()).toBeVisible({ timeout: 60_000 })
  await shot(p, 'dia-00-before-first-card-1280')
  // approve the first one on the card, then the dialog's: a second card for the same note
  await p.getByTestId('task-approve').last().click()
  await expect.poll(async () => (await cardsOf(task.id)).filter((c) => c.content.state === 'pending').length, { timeout: 90_000 }).toBe(1)
  await expect(p.getByTestId('task-approve').last()).toBeVisible({ timeout: 60_000 })
  await p.waitForTimeout(800)
  await shot(p, 'dia-00-before-confirm-card-1280')
  const n = 1 + await approveAll(task.id)
  await expect.poll(() => stateOf(task.id), { timeout: 120_000 }).toMatch(/done|failed|needs_review/)
  const cards = await cardsOf(task.id)
  const lines = [`task ${task.id} · schedule 「${PLANS.wipe.name}」 (할 일: ${PLANS.wipe.prompt})`, `approval cards: ${cards.length} (answered ${n})`,
    ...cards.map((c, i) => `  ${i + 1}. ${String(c.content.question || '').replace(/\s+/g, ' ').slice(0, 140)}`),
    `notes deleted: ${notes.state.deleted.join(', ')} · downloads ${notes.state.downloads.join(', ')}`, `intent questions asked: ${intents.length}`]
  fs.writeFileSync(path.join(SHOTS, 'dia-00-before.txt'), `${lines.join('\n')}\n`)
  expect(cards.length).toBe(4)
  await p.context().close()
})

test('F-DIA-01 「정리해 줘」 예약: 첫 지우기만 카드(「다음부터 묻지 않기」) → 나머지 · 다음 달 실행은 묻지 않음 → 거두면 다시 묻음', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(600_000)
  await clearAll(P)
  await saveLogin()
  await freshNotes()
  const p = await open(browser, P, DESK)
  const s = await makeSchedule(p, PLANS.tidy)
  // the consent card shows the schedule's work
  await expect(p.locator('[data-test="login-ask-work"]').last()).toContainText(PLANS.tidy.prompt)
  await grant(s)
  // run 1: the first removal waits on its card, with 「다음부터 묻지 않기」 on
  const t1 = await fire(s)
  await expect.poll(async () => (await cardsOf(t1.id)).length, { timeout: 120_000 }).toBe(1)
  await p.goto(`/chat/c/${encodeURIComponent(await convOf(t1.id))}`)
  const remember = p.getByTestId('task-remember').last()
  await expect(remember).toBeVisible({ timeout: 60_000 })
  await expect(remember).toBeChecked()
  await expect(p.getByTestId('task-remember-label').last()).toContainText('이 예약에서는 지우기를 다음부터 묻지 않기')
  await p.getByTestId('task-ask').last().scrollIntoViewIfNeeded()
  await shot(p, 'dia-01-first-card-1280')
  const ph = await open(browser, P, PHONE, { theme: 'dark', path: `/chat/c/${encodeURIComponent(await convOf(t1.id))}` })
  await expect(ph.getByTestId('task-remember').last()).toBeVisible({ timeout: 60_000 })
  await ph.getByTestId('task-ask').last().scrollIntoViewIfNeeded()
  expect(await noOverflow(ph)).toBe(true)
  await shot(ph, 'dia-01-first-card-390-dark')
  await ph.context().close()
  await p.getByTestId('task-approve').last().click()
  // the rest of the run: no more cards (the confirm dialog, the next note)
  await expect.poll(() => stateOf(t1.id), { timeout: 180_000 }).toBe('done')
  expect(notes.state.deleted.sort()).toEqual(['n2', 'n3'])
  expect((await cardsOf(t1.id)).length).toBe(1)
  const [row] = await S.q(`select state->'login' as l from pro_schedules where id=$1`, [s.id])
  expect((row.l.allow || []).length).toBeGreaterThan(0)
  expect(row.l.allow[0].site).toBe('notes.localhost')
  await p.waitForTimeout(1200)
  await shot(p, 'dia-01-run1-done-1280')
  // run 2 (next month): no card at all
  await freshNotes()
  const t2 = await fire(s)
  await expect.poll(() => stateOf(t2.id), { timeout: 180_000 }).toBe('done')
  expect(notes.state.deleted.sort()).toEqual(['n2', 'n3'])
  expect((await cardsOf(t2.id)).length).toBe(0)
  await p.goto(`/chat/c/${encodeURIComponent(await convOf(t2.id))}`)
  await p.waitForTimeout(1500)
  await shot(p, 'dia-01-run2-no-card-1280')
  // Settings: the schedule's memory, and 「기억 거두기」
  await p.goto(`/settings/schedules?open=${s.id}`)
  const box = p.locator('[data-test="mission-login"]')
  await expect(box.locator('[data-test="mission-login-allow"]')).toContainText('notes.localhost', { timeout: 30_000 })
  await expect(box.locator('[data-test="mission-login-work"]')).toContainText(PLANS.tidy.prompt)
  await shot(p, 'dia-01-settings-allow-1280')
  const ph2 = await open(browser, P, PHONE, { theme: 'dark', path: `/settings/schedules?open=${s.id}` })
  await expect(ph2.locator('[data-test="mission-login-allow"]')).toBeVisible({ timeout: 30_000 })
  await ph2.locator('[data-test="mission-login-allow"]').scrollIntoViewIfNeeded()
  expect(await noOverflow(ph2)).toBe(true)
  await shot(ph2, 'dia-01-settings-allow-390-dark')
  await ph2.context().close()
  await box.locator('[data-test="mission-login-allow-revoke"]').click()
  await expect(box.locator('[data-test="mission-login-allow"]')).toHaveCount(0, { timeout: 20_000 })
  await expect(box.locator('[data-test="mission-login-status"]')).toContainText('허락')
  // run 3: asks again
  await freshNotes()
  const t3 = await fire(s)
  await expect.poll(async () => (await cardsOf(t3.id)).length, { timeout: 120_000 }).toBe(1)
  // (declined — and the next note asks again too: nothing is remembered now)
  const asked = await approveAll(t3.id, { value: '취소' })
  await expect.poll(() => stateOf(t3.id), { timeout: 180_000 }).toMatch(/done|needs_review/)
  expect(asked).toBe(2)
  expect(notes.state.deleted).toEqual([])
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-DIA-02 「백업하고 지워 줘」 예약: 할 일이 시키는 지우기는 카드 없이, 3일 된 노트는 그대로', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(420_000)
  await clearAll(P)
  await saveLogin()
  await freshNotes()
  const p = await open(browser, P, DESK)
  const s = await makeSchedule(p, PLANS.wipe)
  await grant(s)
  const t = await fire(s)
  await expect.poll(() => stateOf(t.id), { timeout: 180_000 }).toBe('done')
  expect(notes.state.deleted.sort()).toEqual(['n2', 'n3'])
  expect(notes.state.notes.map((n) => n.id)).toEqual(['n1'])
  expect((await cardsOf(t.id)).length).toBe(0)
  await p.goto(`/chat/c/${encodeURIComponent(await convOf(t.id))}`)
  const journal = p.getByTestId('task-journal').last()
  if (await journal.count()) await journal.click().catch(() => {})
  await p.waitForTimeout(1500)
  await shot(p, 'dia-02-wipe-no-card-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-DIA-03 채팅 「노트 서비스에서 2개월 넘은 노트 지워 줘」: 묻지 않음', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(420_000)
  await clearAll(P)
  await saveLogin()
  await freshNotes()
  const p = await open(browser, P, DESK)
  await send(p, CHAT_WIPE)
  await expect.poll(async () => (await tasksOf(P.id)).at(-1)?.content?.goal?.startsWith(GOAL) ? (await tasksOf(P.id)).at(-1).id : null, { timeout: 90_000 }).not.toBeNull()
  const t = (await tasksOf(P.id)).at(-1)
  await expect.poll(() => stateOf(t.id), { timeout: 180_000 }).toBe('done')
  expect(notes.state.deleted.sort()).toEqual(['n2', 'n3'])
  expect((await cardsOf(t.id)).length).toBe(0)
  await p.waitForTimeout(1500)
  await shot(p, 'dia-03-chat-wipe-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-DIA-04 동의 없는 예전 예약: 읽기만 한 까닭에 허락하는 길 · 그 예약의 대화에 동의 카드 한 번', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(420_000)
  await clearAll(P)
  await saveLogin()
  await freshNotes()
  const [main] = await S.api(P.token, '/threads')
  // made before consents existed: no state.login
  const [s] = await S.q(`insert into pro_schedules(user_id, tenant_id, name, cron, prompt, thread_id, notify) values ($1, $2, $3, '0 9 1 * *', $4, $5, 'always') returning *`, [P.id, TENANT, PLANS.old.name, PLANS.old.prompt, main.id])
  const t = await fire(s)
  await expect.poll(() => stateOf(t.id), { timeout: 180_000 }).toMatch(/done|failed|needs_review/)
  const [task] = await S.q('select content from pro_messages where id=$1', [t.id])
  expect(task.content.readOnly).toBe(true)
  expect(task.content.readOnlyWhy).toBe('a scheduled run with no consent to sign in')
  const conv = await convOf(t.id)
  const p = await open(browser, P, DESK, { path: `/chat/c/${encodeURIComponent(conv)}` })
  await expect(p.getByTestId('task-readonly-how').last()).toContainText('내 계정 로그인 허락하기', { timeout: 30_000 })
  await expect(p.locator('[data-test="login-ask"]').last()).toBeVisible({ timeout: 60_000 })
  await shot(p, 'dia-04-old-schedule-1280')
  const ph = await open(browser, P, PHONE, { theme: 'dark', path: `/chat/c/${encodeURIComponent(conv)}` })
  await expect(ph.getByTestId('task-readonly-how').last()).toBeVisible({ timeout: 30_000 })
  expect(await noOverflow(ph)).toBe(true)
  await shot(ph, 'dia-04-old-schedule-390-dark')
  await ph.context().close()
  // a second run of the same work: no second card
  const t2 = await fire(s)
  await expect.poll(() => stateOf(t2.id), { timeout: 180_000 }).toMatch(/done|failed|needs_review/)
  await sleep(3000)
  const asks = await S.q(`select count(*)::int as n from pro_messages m join pro_threads th on th.id=m.thread_id where th.user_id=$1 and m.content->>'scheduleId'=$2 and m.content ? 'loginAsk'`, [P.id, String(s.id)])
  expect(asks[0].n).toBe(1)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-DIA-05 채팅 「노트 정리 지금 바로 실행해 봐」(라우터 모델이 지금 실행으로 읽음): 사람이 있는 실행', async ({ browser }) => {
  test.skip(BEFORE)
  test.setTimeout(420_000)
  await clearAll(P)
  await saveLogin()
  await freshNotes()
  const p = await open(browser, P, DESK)
  const s = await makeSchedule(p, PLANS.tidy)
  await send(p, RUN_NOW)
  await expect(p.locator('.chip').filter({ hasText: `지금 실행 · ${PLANS.tidy.name}` }).last()).toBeVisible({ timeout: 60_000 })
  await expect.poll(async () => (await tasksOf(P.id)).at(-1)?.content?.goal?.startsWith(GOAL) ? 1 : 0, { timeout: 90_000 }).toBe(1)
  const t = (await tasksOf(P.id)).at(-1)
  expect(t.content.readOnly).toBeUndefined()
  expect(t.content.said).toEqual([RUN_NOW])
  expect(s.id).toBeTruthy()
  // the first removal asks (the work does not say delete, no memory) — the person is there: no deadline line
  await expect.poll(async () => (await cardsOf(t.id)).length, { timeout: 120_000 }).toBe(1)
  expect((await cardsOf(t.id))[0].content.until).toBeFalsy()
  await approveAll(t.id, { remember: true })
  await expect.poll(() => stateOf(t.id), { timeout: 180_000 }).toBe('done')
  expect((await cardsOf(t.id)).length).toBe(1)
  // the person's own memory (person × host), shown in Settings
  const mine = await S.api(P.token, '/browser/allows')
  expect(mine.kept).toBe(true)
  expect(mine.hosts.map((x) => x.host)).toContain('notes.localhost')
  const st = await open(browser, P, DESK, { path: '/settings/accounts' })
  await expect(st.locator('[data-test="browser-allows"]')).toContainText('notes.localhost', { timeout: 30_000 })
  await st.locator('[data-test="browser-allows"]').scrollIntoViewIfNeeded()
  await shot(st, 'dia-05-settings-allows-1280')
  await st.locator('[data-test="browser-allow-revoke"]').first().click()
  await expect(st.locator('[data-test="browser-allow-row"]')).toHaveCount(0, { timeout: 20_000 })
  expect(p.errors).toEqual([])
  await st.context().close()
  await p.context().close()
})
