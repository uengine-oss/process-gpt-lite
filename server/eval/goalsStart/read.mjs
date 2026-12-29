// 「목표 정하기」를 진짜 딥에이전트로 잰다 — the made-up projects of rooms.mjs through the real path: request → job → the deep agent (its own server, started here) → /mcp/folders → result. The
// model is the one the environment names: PRO_LLM_BASE_URL · PRO_LLM_API_KEY · PRO_LLM_MODEL (PRO_LLM_AGENT_MODEL — another one for the agent). The same scoreboard as the way before it,
// where the server read with the model itself (that one's: this file at commit 76b3ed36).
//   . <env of a throwaway database>; node eval/goalsStart/read.mjs --deepagents <a copy of process-gpt-deepagents, its .venv in it> [--rooms contract,license,fair,big] [--runs 3] [--draft] [--again]
//     [--max-calls 400] [--minutes 90] [--job-minutes 40] [--save <file>] [--agent-effort <effort>] [--log <file: what the agent service prints>] [--chat] · --model fake: no model and nothing spent — without --deepagents the agent is
//     played too (fakeAgent.mjs), with it the service is the real one and only its model is played (fakeAgentModel.mjs)
// Measured for each run: how many of the tasks in the material were found with their dates (found), how many of those with other dates were told as such (differ),
// whether a contract was taken for the purpose (told by one more call to the same model: 'judge'), the calls, the seconds, the tokens; tools: the agent's tool calls.
//   --draft   once for each room, on to the board's ops: the tasks on it, and the contract among the first levels of the work's row
//   --again   once more after one document changed: how many pieces were read again
//   --max-calls   all calls to the model together, the pictures' too. Past it every call is refused here and nothing more is spent. --minutes: the same by the clock · --max-in: by the tokens sent (12,000,000)
//   --save        keeps every call: when, how long, tokens (thinking apart), its model, the tools it called with what it gave them, its words; and where each missed task was lost (lost)
//   --agent-effort low   puts that effort on the agent's calls on their way — to see what the agent service would gain from such a setting; the product cannot do it yet
//   --chat        chat/completions for the agent's calls (default: /responses, which models that think need for tool calls)
// Nothing of the model's words is printed but the purpose and the tasks missed (made-up projects). What it makes in the database it takes away.
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { spawn, spawnSync } from 'node:child_process'
import { startFakeModel } from './fakeModel.mjs'
import { startAccounts, startTools, commonServers, free } from './stand.mjs'
import { ROOMS, put, plan } from './rooms.mjs'

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]?.startsWith('--') || !process.argv[i + 1] ? true : process.argv[i + 1] }
const nums = (x) => String(x).split(',').map(Number), MAX = Number(arg('max-calls', 400)), END = Date.now() + Number(arg('minutes', 90)) * 60_000, TOKENS = Number(arg('max-in', 12_000_000)), DA = arg('deepagents')
const fake = arg('model') === 'fake' ? await startFakeModel() : null, up = (fake?.url || process.env.PRO_LLM_BASE_URL || '').replace(/\/$/, '')
if (!up || (!fake && (!process.env.PRO_LLM_API_KEY || !process.env.PRO_LLM_MODEL))) { console.error('PRO_LLM_BASE_URL, PRO_LLM_API_KEY and PRO_LLM_MODEL are needed (or --model fake)'); process.exit(2) }
const py = typeof DA === 'string' ? path.join(path.resolve(DA), '.venv/bin/python') : ''
const real = !!py || !fake
if (real && !fs.existsSync(py)) { console.error('--deepagents <folder> is needed: a copy of the agent service with its .venv'); process.exit(2) }

// what an answer came to: the tools it called with what it gave them, and its words (both shapes; the work's key is not kept)
function saidOf(list) {
  const calls = new Map(), add = (k, name, args) => { const x = calls.get(k) || { name: '', args: '' }; if (name) x.name = name; x.args += args || ''; calls.set(k, x) }
  let text = '', thinking = 0
  for (const x of list) {
    let j
    try { j = JSON.parse(x) } catch { continue }
    const r = j.type === 'response.completed' ? j.response : j.object === 'response' ? j : null, m = j.choices?.[0]?.delta || j.choices?.[0]?.message
    for (const o of r?.output || []) { if (o.type === 'function_call') add(o.call_id, o.name, o.arguments); if (o.type === 'message') text += (o.content || []).map((p) => p.text || '').join('') }
    if (typeof m?.content === 'string') text += m.content
    for (const [i, t] of (m?.tool_calls || []).entries()) add(t.index ?? i, t.function?.name, t.function?.arguments)
    const u = r?.usage || j.usage
    thinking = u?.output_tokens_details?.reasoning_tokens ?? u?.completion_tokens_details?.reasoning_tokens ?? thinking
  }
  const args = (s) => { try { const { run: _, ...a } = JSON.parse(s); return typeof a.description === 'string' ? { ...a, description: a.description.replace(/[\w-]{24}/g, '(run)') } : a } catch { return { unread: s.length } } }
  return { thinking, tools: [...calls.values()].map((t) => ({ name: t.name, args: args(t.args) })), text }
}
// ---------- every call passes here: counted, timed, and refused past the limit ----------
const log = []
let played = null
const gate = http.createServer((req, res) => {
  const got = []
  req.on('data', (d) => got.push(d)).on('end', async () => {
    const raw = Buffer.concat(got), t0 = Date.now(), send = (code, x) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(x) }
    let b = {}
    try { b = JSON.parse(raw) } catch { /* passed on as it is */ }
    // (/agent/…: the agent service's calls; the rest are Lite's own — told apart by the address each is given)
    const agent = req.url.startsWith('/agent'), to = agent ? req.url.slice('/agent'.length) : req.url, base = agent && played ? played.url : up
    const c = { name: agent ? 'agent' : b.response_format?.json_schema?.name?.replace('goals_', '') || (Array.isArray(b.messages?.at(-1)?.content) ? 'picture' : 'plain'), at: t0 }
    if (log.filter((y) => !y.refused).length >= MAX || t0 > END || log.reduce((n, y) => n + (y.in || 0), 0) > TOKENS) { log.push({ ...c, refused: true }); return send(403, '{"error":{"message":"the measurement reached its limit"}}') }
    log.push(c)
    const gone = new AbortController()
    res.on('close', () => { if (!res.writableEnded) gone.abort() })
    Object.assign(c, { model: b.model, asked: raw.length })
    // (--agent-effort: what the agent's calls would take at another effort — the service itself has no such setting)
    if (agent && arg('agent-effort')) { if (to.endsWith('/responses')) b.reasoning = { ...b.reasoning, effort: arg('agent-effort') }; else b.reasoning_effort = arg('agent-effort') }
    if (agent && b.stream && to.endsWith('/chat/completions')) b.stream_options = { ...b.stream_options, include_usage: true }
    try {
      const r = await fetch(base + to, { method: req.method, headers: { 'content-type': 'application/json', authorization: req.headers.authorization || '' }, body: agent ? JSON.stringify(b) : raw, signal: gone.signal }), kept = []
      res.writeHead(r.status, { 'content-type': r.headers.get('content-type') || 'application/json' })
      for await (const part of r.body) { kept.push(part); res.write(part) }
      const text = Buffer.concat(kept.map((x) => Buffer.from(x))).toString()
      // (its numbers: in the answer, or in the last of the events)
      for (const x of b.stream ? text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)) : [text]) { try { const j = JSON.parse(x), u = j.usage || j.response?.usage; if (u) Object.assign(c, { in: u.prompt_tokens || u.input_tokens || 0, out: u.completion_tokens || u.output_tokens || 0, cached: (u.prompt_tokens_details || u.input_tokens_details)?.cached_tokens || 0 }); if (j.choices?.[0]?.finish_reason === 'length' || j.response?.incomplete_details) c.cut = true } catch { /* not JSON: said by its status */ } }
      Object.assign(c, saidOf(b.stream ? text.split('\n').filter((l) => l.startsWith('data:')).map((l) => l.slice(5)) : [text]))
      Object.assign(c, { status: r.status, ms: Date.now() - t0 })
      res.end()
    } catch { Object.assign(c, { status: 0, ms: Date.now() - t0 }); if (res.headersSent) res.destroy(); else if (!gone.signal.aborted) send(502, '{"error":{"message":"the model could not be reached"}}') }
  })
})
await new Promise((ok) => { gate.listen(0, '127.0.0.1', ok) })

const T = `goals-read-${crypto.randomBytes(3).toString('hex')}`, me = crypto.randomUUID(), email = `pro-gr-${me.slice(0, 8)}@lite.example`, GATE = `http://127.0.0.1:${gate.address().port}`
const accounts = !real ? null : await startAccounts({ tenant: T, people: [{ id: me, email }] }), port = real ? await free() : 0
Object.assign(process.env, { PRO_BACKGROUND: '0', PRO_TENANT_ID: T, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_CONTEXT_ROUTER_URL: '', PRO_LLM_BASE_URL: GATE, PRO_LLM_KEYS: 'off', ...(fake ? { PRO_LLM_API_KEY: 'none', PRO_LLM_MODEL: 'm', PRO_LLM_FRONT_MODEL: 'm', PRO_LLM_FAST_MODEL: 'm' } : {}), ...(real ? { PRO_SUPABASE_URL: accounts.url, PRO_DEEPAGENTS_URL: `http://127.0.0.1:${port}`, PRO_MCP_HUB_URL: 'http://127.0.0.1:9' } : {}) })
const { q, pool } = await import('../../lib/supa.js'), { config } = await import('../../config.js'), { chatJson } = await import('../../lib/llm.js')
const J = await import('../../lib/projectGoalJobs.js'), { goalsSkill } = await import('../../lib/projectGoals.js')
// (the skill's own numbers, changed in this process only)
const { rules } = await goalsSkill(), K = rules.read
if (arg('job-minutes')) rules.agent.totalMs = Math.max(2, Number(arg('job-minutes'))) * 60_000, rules.agent.endMs = Math.min(rules.agent.endMs, rules.agent.totalMs / 3)
const sum = (l, k) => l.reduce((a, c) => a + (c[k] || 0), 0), days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400_000
// ---------- the agent service, as an install runs it but alone: one company, Lite's tool server, no polling, no sandbox work ----------
let service = null, tools = null
if (real && fake) played = await (await import('./fakeAgentModel.mjs')).startAgentModel(chatJson)
async function startService() {
  tools = await startTools()
  const out = fs.openSync(String(arg('log', path.join(os.tmpdir(), `${T}-deepagents.log`))), 'a'), env = Object.fromEntries(['PATH', 'HOME', 'LANG', 'TMPDIR', 'DOCKER_HOST'].filter((k) => process.env[k]).map((k) => [k, process.env[k]]))
  // (dotenv finds nothing to add: every name it could bring that matters is set here)
  service = spawn(py, ['server.py'], { cwd: path.resolve(DA), stdio: ['ignore', out, out], env: { ...env, HOST: '127.0.0.1', PORT: String(port), SELF_BASE_URL: `http://127.0.0.1:${port}`, SUPABASE_URL: accounts.url, SUPABASE_KEY: accounts.secret, SUPABASE_ANON_KEY: 'x', SUPABASE_JWT_SECRET: accounts.secret,
    LLM_PROXY_URL: `${GATE}/agent`, LLM_PROXY_API_KEY: process.env.PRO_LLM_API_KEY || 'none', LLM_MODEL: process.env.PRO_LLM_AGENT_MODEL || process.env.PRO_LLM_MODEL, LLM_USE_RESPONSES_API: arg('chat') || fake ? 'false' : 'true', OPENAI_API_KEY: '', ANTHROPIC_API_KEY: '', LANGSMITH_TRACING: 'false', LANGSMITH_API_KEY: '',
    COMMON_MCP_SERVERS: JSON.stringify(commonServers(tools.url)), MCP_HUB_ENABLED: 'false', STRATEGY_TOOLS: 'off', DEEPAGENTS_PROCESS_POLLING: 'false', MEMENTO_BASE_URL: 'http://127.0.0.1:9', COMPLETION_ENGINE_URL: '' } })
  let over = false
  service.on('exit', () => { over = true })
  for (let i = 0; i < 240; i++) {
    if (over) throw new Error('the agent service ended while starting: see --log')
    const c = await fetch(`http://127.0.0.1:${port}/mcp/common`).then((r) => r.json()).catch(() => null)
    if (c?.capabilities?.includes('allowed_tools')) return
    await new Promise((ok) => { setTimeout(ok, 500) })
  }
  throw new Error('the agent service did not answer, or does not read an allow-list of tools: see --log')
}
await (await import('../../lib/tenant.js')).ensureTenantRow(T)
await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)', [me, email, '윤가람', T])
await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [T, me])
// (each project's dates are its own, and no two tasks of it end on the same day but by design: a task is told by its days, never by its words)
const near = (t, x) => !!x.due && days(t.due, x.due) <= (t.near || 0) && (!t.starts || !x.starts || days(t.starts, x.starts) <= (t.near || 0))
const judge = async (purpose) => (purpose ? (await chatJson('프로젝트의 목적 문장 하나를 읽고, 그 끝이 계약이나 협약을 맺는 것이면 contract, 그 밖의 결과이면 result 를 ends 에 쓴다. JSON 으로만 쓴다.', purpose,
  { model: config.llm.frontModel, temperature: 0, maxTokens: 2000, effort: 'low', timeoutMs: 60_000, schema: { name: 'goals_judge', schema: { type: 'object', additionalProperties: false, required: ['ends'], properties: { ends: { type: 'string', enum: ['contract', 'result'] } } } } }).catch(() => null))?.ends || 'unknown' : 'none')
async function job(threadId, body) {
  const t0 = Date.now(), n = log.length
  let { job: j } = await J.enqueue(me, threadId, body)
  while (['queued', 'running'].includes(j.status)) { await new Promise((ok) => { setTimeout(ok, 100) }); ({ job: j } = await J.read(me, threadId)) }
  await J._test.idle()
  await q('delete from pro_project_call_log where tenant_id=$1', [T])
  const found = (await q('select found from pro_project_read_chunks where project_id=$1', [threadId])).flatMap((r) => (Array.isArray(r.found) ? r.found : []))
  const calls = log.slice(n), made = calls.filter((c) => !c.refused), its = made.filter((c) => c.name === 'agent')
  return { j, found, digest: (await q('select result from pro_project_goal_jobs where project_id=$1', [threadId]))[0]?.result?.parts?.digest || null,
    cost: { calls: made.length, refused: calls.length - made.length, agent: its.length, pictures: made.filter((c) => c.name === 'picture').length, cut: made.filter((c) => c.cut).length, seconds: +((Date.now() - t0) / 1000).toFixed(1),
      longest: +(Math.max(0, ...made.map((c) => c.ms || 0)) / 1000).toFixed(1), in: sum(made, 'in'), cached: sum(made, 'cached'), out: sum(made, 'out') } }
}
// where a missed task went: 'read' — no piece's notes have its days · 'purpose' · 'keep' — noted, and put only there · 'left' — noted, and on no line
const lostAt = (t, found, d) => {
  const notes = found.filter((f) => near(t, f))
  if (!notes.length) return { at: 'read' }
  const ids = (d?.cands || []).filter((c) => near(t, c)).map((c) => c.id), kept = (l) => (l || []).some((r) => ids.includes(r))
  return { at: kept(d?.purpose?.refs) ? 'purpose' : kept(d?.keep) ? 'keep' : 'left', notes: notes.map((f) => `${f.kind} · ${f.text}`) }
}
const rows = [], tell = (x) => { rows.push(x); console.log(JSON.stringify(x)) }
try {
  if (real) await startService()
  const { fakeAgent } = await import('./fakeAgent.mjs')
  for (const name of String(arg('rooms', 'contract,license,fair')).split(',')) {
    const room = await ROOMS[name](), at = await put({ q, userId: me }, room), files = new Map(room.files.map((f) => [f.name, f]))
    J._test.set({ deps: { bytes: at.bytes }, ...(!real ? { agent: fakeAgent(chatJson) } : {}) })
    if (!rows.length) console.log(JSON.stringify({ models: { agent: process.env.PRO_LLM_AGENT_MODEL || config.llm.model, lite: rules.model || config.llm.frontModel }, ...rules.agent }))
    for (const chunk of nums(arg('chunk', K.chunkChars))) {
      Object.assign(K, { chunkChars: chunk })
      let last = null
      for (let i = 0; i < Number(arg('runs', 1)); i++) {
        await q('delete from pro_project_read_chunks where project_id=$1', [at.threadId])
        const { j, digest: d, found, cost } = await job(at.threadId, { kind: 'start', fresh: true }), items = [...(d?.steps || []), ...(d?.initiatives || []), ...(d?.prepare || [])]
        const has = (t) => items.some((x) => near(t, x) || x.conflict?.some((y) => near(t, y))), purpose = j.result?.purpose?.text || '', ends = await judge(purpose)
        last = j
        tell({ room: name, chunk, run: i + 1, status: j.status, ...(j.error ? { error: j.error.code } : {}), tasks: room.tasks.length, found: room.tasks.filter(has).length, missed: room.tasks.filter((t) => !has(t)).map((t) => t.text), lost: room.tasks.filter((t) => !has(t)).map((t) => lostAt(t, found, d)), noted: found.length, differ: room.tasks.filter((t) => t.also).length ? `${room.tasks.filter((t) => t.also && items.some((x) => x.conflict?.some((y) => y.due === t.also))).length}/${room.tasks.filter((t) => t.also).length}` : undefined,
          purpose, ends, right: ends === room.aim, contractTaken: room.aim !== 'contract' && ends === 'contract', prepare: d?.prepare.length, ...cost, pieces: j.result?.read?.chunks, unread: j.result?.unread?.length, ...(j.result?.partial ? { partial: true } : {}) })
      }
      if (arg('draft') && last?.result?.mode === 'first') {
        const r = last.result, { j, cost } = await job(at.threadId, { kind: 'draft', purpose: r.purpose.text, goals: r.goals.map((g) => ({ ...g, success: g.success.text })), answers: r.asks.map((a) => ({ id: a.id, q: a.question, ...(a.text ? { text: a.text } : { skipped: true }) })) })
        const ops = j.result?.ops || [], checks = ops.filter((o) => o.op === 'add_check'), rest = j.result?.unplaced || []
        tell({ room: name, chunk, draft: true, status: j.status, ops: ops.length, checks: checks.length, initiatives: ops.filter((o) => o.op === 'add_initiative').length, onBoard: room.tasks.filter((t) => checks.some((c) => near(t, c) || (t.also && c.text.includes(t.also)))).length, tasks: room.tasks.length, unplaced: rest.length, missing: j.result?.missing?.length,
          workFirst: checks.filter((c) => c.wire === 'work' && c.level <= 2).map((c) => c.text).slice(0, 6), ...cost })
      }
      if (arg('again') && files.has('추진계획서.docx')) {
        // (one row of its table is another day now)
        files.get('추진계획서.docx').buf = await plan([['원료 입고 기록 전산화', '입고 때 적는 항목을 정한다', '품질보증팀', '2027-01-13', '2027-01-26']])
        const { j, cost } = await job(at.threadId, { kind: 'start', fresh: true })
        tell({ room: name, chunk, again: true, status: j.status, pieces: j.result?.read?.chunks, reused: j.result?.read?.reused, ...cost })
        files.get('추진계획서.docx').buf = await plan()
      }
    }
  }
  const made = log.filter((c) => !c.refused), runs = rows.filter((r) => r.run)
  console.log(JSON.stringify({ all: true, calls: made.length, refused: log.length - made.length, in: sum(made, 'in'), cached: sum(made, 'cached'), out: sum(made, 'out'), found: `${sum(runs, 'found')}/${sum(runs, 'tasks')}`, purposeRight: `${runs.filter((r) => r.right).length}/${runs.length}`, contractTaken: runs.filter((r) => r.contractTaken).length, ...(played ? { handedOn: played.count.handed } : {}), longestJobSeconds: Math.max(...rows.map((r) => r.seconds)) }))
  if (arg('save')) fs.writeFileSync(arg('save'), JSON.stringify({ limits: { ...K, ...rules.agent }, rows, calls: log }, null, 1))
} finally {
  await J._test.idle()
  if (service && service.exitCode === null) { const ended = new Promise((ok) => { service.on('exit', ok) }); service.kill('SIGTERM'); await Promise.race([ended, new Promise((ok) => { setTimeout(ok, 15_000) })]); if (service.exitCode === null) service.kill('SIGKILL') }
  // (what the agent service made for this made-up company: its container and its folder)
  if (service) { spawnSync('docker', ['rm', '-f', `deepagent-sandbox-${T}`], { stdio: 'ignore' }); fs.rmSync(path.join(path.resolve(DA), 'workspace', T), { recursive: true, force: true }) }
  tools?.stop(); accounts?.stop(); played?.stop()
  await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [me])
  await q('delete from pro_threads where user_id=$1', [me])
  for (const t of ['pro_project_call_log', 'pro_team_members', 'users']) await q(`delete from ${t} where tenant_id=$1`, [T])
  await q('delete from tenants where id=$1', [T]).catch(() => {})
  await pool.end(); gate.close(); fake?.stop()
}
process.exit(0)
