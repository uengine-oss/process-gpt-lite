// The limits of 「목표 정하기」의 전체 읽기(skills/project-goals/rules.json 의 read) — the made-up projects of rooms.mjs through the real path (request → job → result), with the
// model the environment names: PRO_LLM_BASE_URL · PRO_LLM_API_KEY · PRO_LLM_MODEL (· PRO_LLM_FRONT_MODEL · PRO_LLM_FAST_MODEL), and nothing else of it.
//   . <env of a throwaway database>; node eval/goalsStart/read.mjs [--model fake] [--rooms contract,license,fair] [--runs 3] [--chunk 12000,24000] [--parallel 4] [--draft] [--again] [--max-calls 200] [--save <file>]
// Measured for each run: how many of the tasks in the material were found with their dates (found), how many of those with other dates were told as such (differ),
// whether a contract was taken for the purpose (told by one more call to the same model: 'judge'), the calls, the seconds, the tokens.
//   --draft   once for each room, on to the board's ops: the tasks on it, and the contract among the first levels of the work's row
//   --again   once more after one document changed: how many pieces went to the model again
//   --max-calls   all calls together, the pictures' too. Past it every call is refused here and nothing more is spent. --minutes 60: the same by the clock
// Nothing of the model's words is printed but the purpose and the tasks missed (made-up projects). What it makes in the database it takes away.
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import { startFakeModel } from './fakeModel.mjs'
import { ROOMS, put, plan } from './rooms.mjs'

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]?.startsWith('--') || !process.argv[i + 1] ? true : process.argv[i + 1] }
const nums = (x) => String(x).split(',').map(Number), MAX = Number(arg('max-calls', 200)), END = Date.now() + Number(arg('minutes', 60)) * 60_000
const fake = arg('model') === 'fake' ? await startFakeModel() : null, up = (fake?.url || process.env.PRO_LLM_BASE_URL || '').replace(/\/$/, '')
if (!up || (!fake && (!process.env.PRO_LLM_API_KEY || !process.env.PRO_LLM_MODEL))) { console.error('PRO_LLM_BASE_URL, PRO_LLM_API_KEY and PRO_LLM_MODEL are needed (or --model fake)'); process.exit(2) }

// ---------- every call passes here: counted, timed, and refused past the limit ----------
const log = []
const gate = http.createServer((req, res) => {
  const got = []
  req.on('data', (d) => got.push(d)).on('end', async () => {
    const raw = Buffer.concat(got), t0 = Date.now(), send = (code, x) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(x) }
    let b = {}
    try { b = JSON.parse(raw) } catch { /* passed on as it is */ }
    const c = { name: b.response_format?.json_schema?.name?.replace('goals_', '') || (Array.isArray(b.messages?.at(-1)?.content) ? 'picture' : 'plain'), at: t0 }
    if (log.filter((y) => !y.refused).length >= MAX || t0 > END) { log.push({ ...c, refused: true }); return send(500, '{"error":{"message":"the measurement reached its limit"}}') }
    log.push(c)
    const gone = new AbortController()
    res.on('close', () => { if (!res.writableEnded) gone.abort() })
    try {
      const r = await fetch(up + req.url, { method: req.method, headers: { 'content-type': 'application/json', authorization: req.headers.authorization || '' }, body: raw, signal: gone.signal }), text = await r.text()
      let u = {}
      try { const j = JSON.parse(text); u = j.usage || {}; c.cut = j.choices?.[0]?.finish_reason === 'length' } catch { /* not JSON: said by its status */ }
      Object.assign(c, { status: r.status, ms: Date.now() - t0, in: u.prompt_tokens || u.input_tokens || 0, out: u.completion_tokens || u.output_tokens || 0 })
      send(r.status, text)
    } catch { Object.assign(c, { status: 0, ms: Date.now() - t0 }); if (!gone.signal.aborted) send(502, '{"error":{"message":"the model could not be reached"}}') }
  })
})
await new Promise((ok) => { gate.listen(0, '127.0.0.1', ok) })

const T = `goals-read-${crypto.randomBytes(3).toString('hex')}`
Object.assign(process.env, { PRO_BACKGROUND: '0', PRO_TENANT_ID: T, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_CONTEXT_ROUTER_URL: '', PRO_LLM_BASE_URL: `http://127.0.0.1:${gate.address().port}`, PRO_LLM_KEYS: 'off', ...(fake ? { PRO_LLM_API_KEY: 'none', PRO_LLM_MODEL: 'm', PRO_LLM_FRONT_MODEL: 'm', PRO_LLM_FAST_MODEL: 'm' } : {}) })
const { q, pool } = await import('../../lib/supa.js'), { config } = await import('../../config.js'), { chatJson } = await import('../../lib/llm.js')
const J = await import('../../lib/projectGoalJobs.js'), { goalsSkill } = await import('../../lib/projectGoals.js')
// (the skill's own numbers, changed in this process only)
const { rules } = await goalsSkill(), K = rules.read
const me = crypto.randomUUID(), sum = (l, k) => l.reduce((a, c) => a + (c[k] || 0), 0), days = (a, b) => Math.abs(Date.parse(a) - Date.parse(b)) / 86400_000
await (await import('../../lib/tenant.js')).ensureTenantRow(T)
await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)', [me, `pro-gr-${me.slice(0, 8)}@lite.example`, '윤가람', T])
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
  const calls = log.slice(n), made = calls.filter((c) => !c.refused)
  return { j, digest: (await q('select result from pro_project_goal_jobs where project_id=$1', [threadId]))[0]?.result?.parts?.digest || null,
    cost: { calls: made.length, refused: calls.length - made.length, read: made.filter((c) => c.name === 'read').length, pictures: made.filter((c) => c.name === 'picture').length, merge: made.filter((c) => c.name === 'merge').length, cut: made.filter((c) => c.cut).length, seconds: +((Date.now() - t0) / 1000).toFixed(1),
      longest: +(Math.max(0, ...made.map((c) => c.ms || 0)) / 1000).toFixed(1), readSeconds: +(sum(made.filter((c) => c.name === 'read'), 'ms') / Math.max(1, made.filter((c) => c.name === 'read').length) / 1000).toFixed(1), in: sum(made, 'in'), out: sum(made, 'out') } }
}
const rows = [], tell = (x) => { rows.push(x); console.log(JSON.stringify(x)) }
try {
  for (const name of String(arg('rooms', 'contract,license,fair')).split(',')) {
    const room = await ROOMS[name](), at = await put({ q, userId: me }, room), files = new Map(room.files.map((f) => [f.name, f]))
    J._test.set({ deps: { bytes: at.bytes } })
    for (const chunk of nums(arg('chunk', K.chunkChars))) for (const parallel of nums(arg('parallel', K.parallel))) {
      Object.assign(K, { chunkChars: chunk, parallel })
      let last = null
      for (let i = 0; i < Number(arg('runs', 1)); i++) {
        await q('delete from pro_project_read_chunks where project_id=$1', [at.threadId])
        const { j, digest: d, cost } = await job(at.threadId, { kind: 'start', fresh: true }), items = [...(d?.steps || []), ...(d?.initiatives || []), ...(d?.prepare || [])]
        const has = (t) => items.some((x) => near(t, x) || x.conflict?.some((y) => near(t, y))), purpose = j.result?.purpose?.text || '', ends = await judge(purpose)
        last = j
        tell({ room: name, chunk, parallel, run: i + 1, status: j.status, ...(j.error ? { error: j.error.code } : {}), tasks: room.tasks.length, found: room.tasks.filter(has).length, missed: room.tasks.filter((t) => !has(t)).map((t) => t.text), differ: room.tasks.filter((t) => t.also).length ? `${room.tasks.filter((t) => t.also && items.some((x) => x.conflict?.some((y) => y.due === t.also))).length}/${room.tasks.filter((t) => t.also).length}` : undefined,
          purpose, ends, right: ends === room.aim, contractTaken: room.aim !== 'contract' && ends === 'contract', prepare: d?.prepare.length, ...cost, pieces: j.result?.read?.chunks, unread: j.result?.unread?.length })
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
  console.log(JSON.stringify({ all: true, calls: made.length, refused: log.length - made.length, in: sum(made, 'in'), out: sum(made, 'out'), found: `${sum(runs, 'found')}/${sum(runs, 'tasks')}`, purposeRight: `${runs.filter((r) => r.right).length}/${runs.length}`, contractTaken: runs.filter((r) => r.contractTaken).length, longestJobSeconds: Math.max(...rows.map((r) => r.seconds)) }))
  if (arg('save')) fs.writeFileSync(arg('save'), JSON.stringify({ limits: K, rows, calls: log }, null, 1))
} finally {
  await J._test.idle()
  await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [me])
  await q('delete from pro_threads where user_id=$1', [me])
  for (const t of ['pro_project_call_log', 'pro_team_members', 'users']) await q(`delete from ${t} where tenant_id=$1`, [T])
  await q('delete from tenants where id=$1', [T]).catch(() => {})
  await pool.end(); gate.close(); fake?.stop()
}
process.exit(0)
