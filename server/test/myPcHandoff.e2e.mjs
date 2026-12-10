// 내 PC 에서만 알 수 있는 일은 기본 에이전트가 그 사람의 PC 의 CLI 에 넘겨 답한다 — end to end (change my-pc-handoff, spec
// openspec/specs/local-agents): a real Lite BFF, a person's desktop (the desktop app's own runner, desktop/src/runner, with the fake interactive
// `claude` · `codex` — desktop/test/fixtures/fake-tui.js — on its path) linked over the WebSocket, and stand-ins for the router's model (this
// file's small server: it answers the router by the person's words and records what it was offered) and for the server's agent (deepagents:
// it records what reached it). The PC agent is a stand-in: it runs the directives it is given — the router stand-in puts them in the goal
// (「BASH … :: …」 · 「SAY :: …」) — and the serial number is made up (C02ZK0FAKE9X). Fictional person: 윤가람, her PC 「가람의 MacBook」.
//   MPH-I-01 「내 노트북 시리얼 넘버 알려 줘」 to 기본 with her PC on: handed over (no card), the CLI gets the hand-over (read only), its answer
//            comes into the chat (「Claude Code · 내 PC(가람의 MacBook) · Lite 가 넘김」) — the server's agent never gets the question
//   MPH-I-02 her chat's agent picked as 「Claude Code · 내 PC」: the message goes to that CLI — the router is not asked
//   MPH-I-03 her PC off: 「꺼져 있어요 — 켜지면 …」, the run waits; her PC comes on: it runs and answers in the same chat
//   MPH-I-04 「jq 설치해 줘」: the card first (no run), 「내 PC 에서 하기」 → the run (approved) → the answer; the second press 409
//   MPH-I-05 「기본으로 다시 보내기」 words (noPc): the router is not offered my_pc
//   MPH-I-06 mail work stays the server's: the router stand-in delegates, the server's agent answers, nothing goes to the PC
//   node test/myPcHandoff.e2e.mjs   (a free port in 8930–8949, tenant "mypc-handoff-e2e", folders in a temporary directory)
//   MPH_BEFORE=1 with the code before the change (origin/main): records what the turn did then (no my_pc, the server's agent answered)
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { spawn, execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const SERVER = path.resolve(here, '..')
const DESKTOP = path.resolve(SERVER, '..', 'desktop')
const require = createRequire(import.meta.url)
const { createLocalRunner } = require(path.join(DESKTOP, 'src/runner/index.js'))
const { fakeBin } = require(path.join(DESKTOP, 'test/helpers/fakeBin.js'))
const AVOID = new Set([5199, 5195, 8795, 8777, 8794, 8796, 8797, 27790, 8088, 8787, 8798, 8888, 8099, 8500])
const portFree = (p) => { try { execFileSync('lsof', ['-nP', `-iTCP:${p}`, '-sTCP:LISTEN'], { stdio: 'ignore' }); return false } catch { return true } }
const PORT = Number(process.env.MPH_PORT) || Array.from({ length: 20 }, (_, i) => 8930 + i).find((p) => !AVOID.has(p) && portFree(p))
const BASE = `http://127.0.0.1:${PORT}`
const ROOT = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-mph-'))
const TENANT = 'mypc-handoff-e2e'
const BEFORE = process.env.MPH_BEFORE === '1'
const RESULTS = process.env.MPH_RESULTS || ''
const FAKE_SERIAL = 'C02ZK0FAKE9X'
Object.assign(process.env, { PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_FOLDERS_ROOT: path.join(ROOT, 'folders') })
const { q, pool } = await import('../lib/supa.js')
const BIN = fakeBin(path.join(ROOT, 'bin'))
process.env.FAKE_CLI_HOME = path.join(ROOT, 'fake-home')
process.env.FAKE_CLI_LOG = path.join(ROOT, 'fake.log')
const CLI_ENV = { CLAUDE_CONFIG_DIR: path.join(ROOT, 'claude-config'), CODEX_HOME: path.join(ROOT, 'codex-home') }
await fs.mkdir(CLI_ENV.CLAUDE_CONFIG_DIR, { recursive: true })
const SEARCH = [BIN, '/usr/bin', '/bin', '/opt/homebrew/bin'].join(path.delimiter)

// ---------- the stand-ins: the router's model, the server's agent ----------
// what the person says → the router's my_pc arguments (the goal carries the stand-in CLI's directives)
const SERIAL_GOAL = `이 노트북의 시리얼 넘버를 확인한다\nBASH system_profiler SPHardwareDataType | grep Serial :: Serial Number (system): ${FAKE_SERIAL}\nSAY :: 시리얼 넘버는 ${FAKE_SERIAL} 예요`
const ROUTES = {
  '시리얼 넘버': { goal: SERIAL_GOAL, effect: 'read', ack: '볼게요' },
  'jq 설치': { goal: 'Homebrew 로 jq 를 설치한다\nBASH brew install jq :: 🍺 jq 1.7.1 installed\nSAY :: jq 를 설치했어요', effect: 'change', ack: '설치할게요' },
}
const routerCalls = [] // {said, tools}
const agentCalls = [] // the words that reached the server's agent
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
const reply = (res, message) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', ...message }, finish_reason: 'stop' }] })) }
const fakes = http.createServer(async (req, res) => {
  const b = await bodyOf(req)
  if (req.url.startsWith('/chat/stream')) {
    agentCalls.push(String(b.message || b.text || JSON.stringify(b).slice(0, 400)))
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    if (b.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: b.conversation_id })}\n\n`)
    // (as the production answer of 2026-12-09 began — the server's agent has no way to the PC)
    res.write(`data: ${JSON.stringify({ type: 'done', content: '제가 노트북에서 시리얼 넘버를 직접 읽어 올 수는 없어요. (서버 에이전트 대역)' })}\n\n`)
    return res.end()
  }
  if (req.url.startsWith('/chat/stop')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('{"stopped":false}') }
  if (!req.url.includes('/chat/completions')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end('[]') }
  if (b.logprobs) return reply(res, { content: 'B' })
  const names = (b.tools || []).map((t) => t.function?.name)
  if (names.includes('browser_task')) {
    const said = String([...(b.messages || [])].reverse().find((m) => m.role === 'user')?.content || '')
    routerCalls.push({ said, tools: names, system: String(b.messages?.[0]?.content || '') })
    const hit = Object.entries(ROUTES).find(([k]) => said.includes(k))
    if (hit && names.includes('my_pc')) return reply(res, { content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'my_pc', arguments: JSON.stringify(hit[1]) } }] })
    return reply(res, { content: 'DELEGATE' })
  }
  return reply(res, { content: b.response_format ? '{}' : '' })
})
await new Promise((ok) => fakes.listen(0, '127.0.0.1', ok))
const FAKE = `http://127.0.0.1:${fakes.address().port}`

let server
const serverLog = []
const runners = []
const report = []
let n = 0
const people = []
async function cleanup() {
  for (const r of runners) try { r.stop() } catch { /* gone */ }
  if (server && server.exitCode == null) { server.kill('SIGTERM'); await new Promise((r) => server.once('exit', r)) }
  for (const t of ['pro_local_jobs', 'pro_local_devices', 'pro_chat_agents', 'pro_folders']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
  for (const u of people) {
    await q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [u]).catch(() => {})
    await q(`delete from pro_threads where user_id=$1 and kind='project'`, [u]).catch(() => {})
  }
  await pool.end()
  fakes.close()
  await fs.rm(ROOT, { recursive: true, force: true })
}
async function save() { if (RESULTS) await fs.writeFile(RESULTS, JSON.stringify({ at: new Date().toISOString(), before: BEFORE, steps: report }, null, 2)) }
async function step(name, fn) {
  n++
  const t = Date.now()
  try {
    const said = await fn()
    console.log(`ok ${n} - ${name} (${((Date.now() - t) / 1000).toFixed(1)}s)${said ? `\n  ${said}` : ''}`)
    report.push({ n, name, ok: true, said: said || '', seconds: (Date.now() - t) / 1000 })
  } catch (e) {
    console.log(`not ok ${n} - ${name}\n  ${e.stack || e.message}`)
    console.log('--- server log (last 60 lines)\n' + serverLog.join('').split('\n').slice(-60).join('\n'))
    report.push({ n, name, ok: false, error: e.message })
    await save()
    await cleanup(); process.exit(1)
  }
}
const waitFor = async (fn, ms = 30000, what = '') => { const t = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t > ms) throw new Error(`timed out: ${what}`); await new Promise((r) => setTimeout(r, 200)) } }
const api = async (token, p, { method = 'GET', body } = {}) => {
  const r = await fetch(`${BASE}/api${p}`, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const text = await r.text()
  let j = null
  try { j = JSON.parse(text) } catch { j = text }
  if (!r.ok) throw Object.assign(new Error(`${method} ${p} → ${r.status} ${text.slice(0, 200)}`), { status: r.status })
  return j
}
async function say(token, threadId, text, extra = {}) {
  const r = await fetch(`${BASE}/api/threads/${threadId}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` }, body: JSON.stringify({ text, ...extra }) })
  if (!r.ok) throw Object.assign(new Error(`say → ${r.status}`), { status: r.status })
  const out = {}
  for (const block of (await r.text()).split('\n\n')) {
    const ev = /^event: (.+)$/m.exec(block)?.[1]
    const data = /^data: (.+)$/m.exec(block)?.[1]
    if (ev && data) out[ev] = JSON.parse(data)
  }
  return out
}
const messages = (token, threadId) => api(token, `/threads/${threadId}/messages`)
const cliLog = async () => { try { return (await fs.readFile(process.env.FAKE_CLI_LOG, 'utf8')).trim().split('\n').map((l) => JSON.parse(l)) } catch { return [] } }
const handAnswers = async (token, threadId) => (await messages(token, threadId)).filter((m) => m.role === 'agent' && m.kind === 'text' && m.content?.localAgent?.handoff)

await step('BFF 를 띄운다(대역 라우터 모델 · 대역 서버 에이전트, 로컬 에이전트 작업자 켬)', async () => {
  server = spawn(process.execPath, ['index.js'], { cwd: SERVER, env: { ...process.env, PRO_PORT: String(PORT), PRO_BACKGROUND: '0', PRO_ONTOLOGY_WORKER: '0', PRO_SCENARIOS: 'off',
    PRO_LOCAL_AGENT_TICK_MS: '500', PRO_LLM_BASE_URL: `${FAKE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_MODEL: 'main-fake', PRO_LLM_FRONT_MODEL: 'front-fake',
    PRO_LLM_ODDS_MODEL: 'fast-fake', PRO_PUBLIC_URL: BASE, PRO_JUDGE_URL: 'http://127.0.0.1:9', PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_DEEPAGENTS_URL: FAKE, PRO_COMPLETION_URL: 'http://127.0.0.1:9', PRO_CONTEXT_ROUTER_URL: '', PRO_MCP_HUB_URL: 'http://127.0.0.1:9', PRO_MEMENTO_URL: 'http://127.0.0.1:9' }, stdio: ['ignore', 'pipe', 'pipe'] })
  server.stdout.on('data', (d) => serverLog.push(String(d)))
  server.stderr.on('data', (d) => serverLog.push(String(d)))
  await waitFor(async () => (await fetch(`${BASE}/api/config`).catch(() => null))?.ok, 60000, 'the BFF')
  return BASE
})

const signIn = async (email, name) => {
  const r = await api(null, '/auth/email/verify', { method: 'POST', body: { email, code: '000000' } })
  await api(r.session.access_token, '/profile', { method: 'POST', body: { name, birth: '1990-01-01', onboarded: true } })
  await api(r.session.access_token, '/me')
  people.push(r.user.id)
  return { id: r.user.id, token: r.session.access_token, name }
}
const GR = await signIn('pro-rt-mph-e2e-a@uengine.org', '윤가람')
await q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [GR.id])
await q(`delete from pro_chat_agents where user_id=$1`, [GR.id]).catch(() => {})
const [main] = await api(GR.token, '/threads')
const device = await api(GR.token, '/local-agents/devices', { method: 'POST', body: { name: '가람의 MacBook', platform: 'darwin', appVersion: 'e2e' } })
const runnerFor = () => {
  const r = createLocalRunner({ server: BASE, token: device.token, dataDir: path.join(ROOT, 'desktop-gr'), device: { name: '가람의 MacBook', platform: 'darwin', appVersion: 'e2e' },
    prefs: () => ({ enabled: true, ask: false }), searchPath: SEARCH, log: (s) => serverLog.push(`[runner] ${s}\n`), sessionEnv: CLI_ENV, settleMs: 1500 })
  runners.push(r)
  return r
}
let pc = await runnerFor().start()
await waitFor(() => pc.status().connected, 15000, 'linked')

if (BEFORE) {
  await step('고치기 전: 「내 노트북 시리얼 넘버 알려 줘」(기본) — 라우터에 PC 도구가 없고, 서버 에이전트가 답한다', async () => {
    const r = await say(GR.token, main.id, '내 노트북 시리얼 넘버 알려 줘')
    assert.ok(!r.done?.local, JSON.stringify(r))
    const call = routerCalls.find((c) => c.said.includes('시리얼 넘버'))
    assert.ok(call, 'the router was asked')
    assert.ok(!call.tools.includes('my_pc'), 'no way to the PC')
    await waitFor(() => agentCalls.some((x) => x.includes('시리얼 넘버')), 20000, 'the server agent')
    const ms = await messages(GR.token, main.id)
    const jobs = await q(`select count(*)::int as n from pro_local_jobs where tenant_id=$1 and thread_id=$2`, [TENANT, main.id])
    assert.equal(jobs[0].n, 0, 'nothing went to her PC')
    const ans = ms.filter((m) => m.role === 'agent' && m.kind === 'text').map((m) => m.content.text)
    return `라우터 도구: ${call.tools.join(', ')} · 서버 에이전트가 받음 · PC 일 0 · 답 「${(ans.at(-1) || '').slice(0, 60)}」`
  })
  await save(); await cleanup(); process.exit(0)
}

let job1
await step('MPH-I-01 켜진 PC: 「내 노트북 시리얼 넘버 알려 줘」(기본) → 카드 없이 넘김 → CLI 의 답이 대화에(Lite 가 넘김) · 서버 에이전트는 받지 않음', async () => {
  const r = await say(GR.token, main.id, '내 노트북 시리얼 넘버 알려 줘')
  assert.ok(!r.done?.local, 'sent to 기본')
  const call = routerCalls.find((c) => c.said.includes('시리얼 넘버'))
  assert.ok(call.tools.includes('my_pc'), 'the router is offered my_pc')
  assert.match(call.system, /\[내 PC\] 이 사람의 PC「가람의 MacBook」/)
  const ms = await messages(GR.token, main.id)
  const lite = ms.find((m) => m.role === 'agent' && m.kind === 'text' && m.content?.myPc)
  assert.equal(lite.content.text, '내 PC(가람의 MacBook)의 Claude Code에게 알아봐 달라고 했어요 — 답이 오면 여기에 올려요.')
  assert.ok(!ms.some((m) => m.kind === 'pc_handoff'), 'no card for a read')
  const card = ms.find((m) => m.kind === 'local_run')
  job1 = card.content.jobId
  assert.equal(card.content.handoff.effect, 'read')
  const [ans] = await waitFor(async () => { const a = await handAnswers(GR.token, main.id); return a.length ? a : null }, 40000, 'the answer')
  assert.match(ans.content.text, new RegExp(FAKE_SERIAL))
  assert.equal(ans.content.localAgent.device, '가람의 MacBook')
  assert.equal(ans.content.localAgent.label, 'Claude Code')
  const got = (await cliLog()).find((l) => l.received && String(l.received).includes('[Lite 가 넘긴 일]'))
  assert.ok(got, 'the CLI got the hand-over')
  assert.match(got.received, /읽기만 하세요/)
  assert.match(got.received, /내 노트북 시리얼 넘버 알려 줘/)
  assert.ok(!agentCalls.some((x) => x.includes('시리얼 넘버')), 'the server agent never got the question')
  const [job] = await q('select * from pro_local_jobs where id=$1', [job1])
  assert.equal(job.chat.key, `${main.id}#pc`)
  return `답 「${ans.content.text.slice(0, 60)}」 · ${ans.content.localAgent.label} · 내 PC(${ans.content.localAgent.device}) · Lite 가 넘김`
})

await step('MPH-I-02 대화에서 「Claude Code · 내 PC」를 골라 두었으면 그 CLI 로 — 라우터는 묻지 않는다', async () => {
  await api(GR.token, '/local-agents/chat/choice', { method: 'PUT', body: { key: main.id, agent: 'claude-code' } })
  const before = routerCalls.length
  const r = await say(GR.token, main.id, 'SAY :: 고른 CLI 가 답해요 (시리얼 넘버 확인)', { agent: 'claude-code' })
  assert.ok(r.done?.local, JSON.stringify(r))
  await waitFor(async () => (await messages(GR.token, main.id)).find((m) => m.role === 'agent' && m.content?.localAgent?.jobId === r.done.jobId), 40000, 'the picked CLI answers')
  assert.equal(routerCalls.length, before, 'the router was not asked')
  const [j] = await q('select chat from pro_local_jobs where id=$1', [r.done.jobId])
  assert.equal(j.chat.key, main.id, 'its own session, not the hand-over one')
  await api(GR.token, '/local-agents/chat/choice', { method: 'PUT', body: { key: main.id, agent: 'default' } })
  return `→ ${r.done.jobId.slice(0, 8)} (열쇠 ${j.chat.key === main.id ? '대화' : '?'})`
})

await step('MPH-I-03 PC 가 꺼져 있으면 「꺼져 있어요 — 켜지면 …」, 켜지면 그 PC 가 받아 답한다', async () => {
  pc.stop()
  await waitFor(async () => (await api(GR.token, `/local-agents/chat?key=${main.id}`)).desktop.online === 0, 15000, 'her PC off')
  const t = (await api(GR.token, '/threads', { method: 'POST', body: { text: '노트북 확인' } }))
  await say(GR.token, t.id, '이 노트북 시리얼 넘버 알려 줘')
  const ms = await messages(GR.token, t.id)
  const lite = ms.find((m) => m.role === 'agent' && m.content?.myPc)
  assert.equal(lite.content.text, '내 PC(가람의 MacBook)가 꺼져 있어요 — 켜지면 Claude Code에게 맡겨 이어서 답할게요.')
  const card = ms.find((m) => m.kind === 'local_run')
  assert.match(card.content.text, /PC 앱이 꺼져 있어요/)
  const [waiting] = await q('select state from pro_local_jobs where id=$1', [card.content.jobId])
  assert.equal(waiting.state, 'queued')
  pc = await runnerFor().start()
  await waitFor(() => pc.status().connected, 15000, 'linked again')
  const [ans] = await waitFor(async () => { const a = await handAnswers(GR.token, t.id); return a.length ? a : null }, 40000, 'the answer after it came on')
  assert.match(ans.content.text, new RegExp(FAKE_SERIAL))
  return `꺼짐 → 「${lite.content.text.slice(0, 30)}…」 → 켜짐 → 답 「${ans.content.text.slice(0, 40)}」`
})

await step('MPH-I-04 「jq 설치해 줘」: 카드 먼저(실행 없음) → 「내 PC 에서 하기」 → 허락받은 실행 → 답, 두 번째 누름 409', async () => {
  const t = (await api(GR.token, '/threads', { method: 'POST', body: { text: '개발 도구' } }))
  await say(GR.token, t.id, '내 PC 에 jq 설치해 줘')
  let ms = await messages(GR.token, t.id)
  const card = ms.find((m) => m.kind === 'pc_handoff')
  assert.equal(card.content.state, 'pending')
  assert.equal(card.content.effect, 'change')
  assert.ok(!ms.some((m) => m.kind === 'local_run'), 'no run before the press')
  const r = await api(GR.token, `/local-agents/handoffs/${card.id}`, { method: 'POST', body: { choice: 'go' } })
  assert.equal(r.state, 'started')
  const again = await fetch(`${BASE}/api/local-agents/handoffs/${card.id}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${GR.token}` }, body: JSON.stringify({ choice: 'go' }) })
  assert.equal(again.status, 409)
  const [ans] = await waitFor(async () => { const a = await handAnswers(GR.token, t.id); return a.length ? a : null }, 40000, 'the answer')
  assert.match(ans.content.text, /jq 를 설치했어요/)
  const got = (await cliLog()).filter((l) => l.received && String(l.received).includes('jq')).at(-1)
  assert.match(got.received, /카드에서 이 일을 허락했어요/)
  ms = await messages(GR.token, t.id)
  assert.equal(ms.find((m) => m.id === card.id).content.state, 'started')
  return `카드 → 하기 → 답 「${ans.content.text.slice(0, 40)}」 · 두 번째 409`
})

await step('MPH-I-05 「기본으로 다시 보내기」로 보낸 말(noPc): 라우터에 my_pc 가 없다', async () => {
  const t = (await api(GR.token, '/threads', { method: 'POST', body: { text: '다시 보내기' } }))
  await say(GR.token, t.id, '내 노트북 시리얼 넘버 다시 알려 줘', { noPc: true })
  const call = routerCalls.filter((c) => c.said.includes('시리얼 넘버 다시')).at(-1)
  assert.ok(call && !call.tools.includes('my_pc'))
  assert.ok(!call.system.includes('[내 PC]'))
  return `라우터 도구에 my_pc 없음 (${call.tools.length}개)`
})

await step('MPH-I-06 메일 일은 서버의 일: 넘기지 않고 서버 에이전트가 답한다', async () => {
  const t = (await api(GR.token, '/threads', { method: 'POST', body: { text: '메일' } }))
  const jobsBefore = (await q(`select count(*)::int as n from pro_local_jobs where tenant_id=$1`, [TENANT]))[0].n
  await say(GR.token, t.id, '지난주 받은 메일에서 노트북 보증서 찾아 줘')
  await waitFor(() => agentCalls.some((x) => x.includes('보증서')), 20000, 'the server agent')
  const jobsAfter = (await q(`select count(*)::int as n from pro_local_jobs where tenant_id=$1`, [TENANT]))[0].n
  assert.equal(jobsAfter, jobsBefore, 'nothing to the PC')
  return '서버 에이전트가 받음 · PC 일 그대로'
})

await save()
await cleanup()
console.log(`# ${n} steps ok`)
process.exit(0)
