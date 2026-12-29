// 「목표 정하기」의 첫 결과까지 — a made-up project with much said in it (room.mjs), the real path (request → job → the first screen), a real model.
//   . <env of a throwaway database>; node eval/goalsStart/measure.mjs [--model claude-sonnet-5-5] [--effort high] [--runs 3] [--draft] [--show] [--plain (no principles, no milestones)] [--room training|chores (messages only)]
// The reading and the drafting are the deep agent's in the product; here its tools are used the same way without the service (fakeAgent.mjs), each step one
// call of the model. The agent itself is measured by read.mjs --deepagents.
// The model is the `claude` command line of whoever runs it (claudeModel.mjs) — no key is read. --model fake: none is asked (fakeModel.mjs) — only how many
// calls there are and how much is sent, in characters; nothing is spent. What it makes in the database it takes away.
//   --usd 1       the most all calls together may cost                       --save <file>   the draft and every call, with what was sent and answered
//   --as <file> --keep goals_start,goals_frame   those calls are answered as in that saved run: two versions of the rest are then written from the same frame
//   --trace <file> --name <name>   the calls as a model-trace/1 document (docs/model-call-trace/format.md)
import crypto from 'node:crypto'
import fs from 'node:fs'
import { startClaudeModel } from './claudeModel.mjs'
import { startFakeModel } from './fakeModel.mjs'
import { seed, NOTE, MILESTONES, ROOMS } from './room.mjs'
import { traceOf } from './trace.mjs'

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]?.startsWith('--') || !process.argv[i + 1] ? true : process.argv[i + 1] }
const T = `goals-eval-${crypto.randomBytes(3).toString('hex')}`
const was = arg('as') && JSON.parse(fs.readFileSync(arg('as'), 'utf8')), keep = String(arg('keep', '')).split(',')
const replay = Object.fromEntries((was?.calls || []).filter((c) => keep.includes(c.name) && c.answer).map((c) => [c.name, c.answer]))
const M = arg('model') === 'fake' ? await startFakeModel() : await startClaudeModel({ model: arg('model', 'claude-sonnet-5-5'), effort: arg('effort', 'high'), usd: Number(arg('usd', Infinity)), replay })
Object.assign(process.env, { PRO_BACKGROUND: '0', PRO_TENANT_ID: T, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_LLM_BASE_URL: M.url, PRO_LLM_API_KEY: 'none', PRO_LLM_KEYS: 'off', PRO_LLM_MODEL: 'm', PRO_LLM_FAST_MODEL: 'm', PRO_LLM_FRONT_MODEL: 'm' })
const { q, admin, pool } = await import('../../lib/supa.js')
const J = await import('../../lib/projectGoalJobs.js'), PN = await import('../../lib/projectNote.js'), PMS = await import('../../lib/projectMilestones.js')
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
const id = crypto.randomUUID()
await (await import('../../lib/tenant.js')).ensureTenantRow(T)
await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)', [id, `pro-ge-${id.slice(0, 8)}@lite.example`, '윤가람', T])
await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [T, id])
const other = ROOMS[arg('room')], plain = other || arg('plain')
const room = await seed({ q, admin, userId: id, ...(other ? { n: other.length, first: other, withFiles: false, title: '새 프로젝트' } : {}) })
if (!plain) await PN.editNote(id, room.threadId, { note: { ...PN.emptyNote(), ...NOTE } })
if (!plain) for (const [d, title] of MILESTONES) await PMS.addItem(id, room.threadId, { title, date: PMS.addDays(PMS.today(), d) })
const { fakeAgent } = await import('./fakeAgent.mjs'), { chatJson } = await import('../../lib/llm.js')
J._test.set({ agent: fakeAgent(chatJson) })
const steps = []
let drawn = null
const go = async (body) => {
  const t0 = Date.now(), n = M.log.length
  let { job } = await J.enqueue(id, room.threadId, body)
  const asked = Date.now() - t0
  while (['queued', 'running'].includes(job.status)) { await sleep(100); ({ job } = await J.read(id, room.threadId)) }
  const calls = M.log.slice(n)
  steps.push({ name: body.kind, calls })
  const sum = (k) => calls.reduce((a, c) => a + (c[k] || 0), 0)
  console.log(JSON.stringify({ kind: job.kind, status: job.status, requestMs: asked, seconds: +((Date.now() - t0) / 1000).toFixed(1), calls: calls.length, longestSeconds: +(Math.max(0, ...calls.map((c) => c.ms)) / 1000).toFixed(1), inChars: sum('inChars'), inTokens: sum('in'), outTokens: sum('out'), usd: +sum('usd').toFixed(3), cutOff: calls.filter((c) => c.over).length, missing: job.result?.missing?.length, read: job.result?.read, purpose: job.result?.purpose, goals: job.result?.goals?.map((g) => g.title), error: job.error?.code }))
  if (arg('each')) for (const c of calls) console.log(JSON.stringify({ ...c, system: undefined, user: undefined, answer: undefined }))
  return job
}
try {
  let job
  for (let i = 0; i < Number(arg('runs', 1)); i++) job = await go({ kind: 'start', fresh: true })
  if (arg('show')) console.log(JSON.stringify(job.result, null, 1))
  if (arg('draft') && job.result?.mode === 'first') {
    const r = job.result
    const d = await go({ kind: 'draft', purpose: r.purpose.text, goals: r.goals.map((g) => ({ ...g, success: g.success.text })), answers: r.asks.map((a) => (a.text ? { id: a.id, q: a.question, text: a.text } : { id: a.id, q: a.question, skipped: true })) })
    drawn = d.result
    if (arg('show')) console.log(JSON.stringify(d.result?.draft?.goals, null, 1))
  }
  if (arg('save')) fs.writeFileSync(arg('save'), JSON.stringify({ first: job.result, draft: drawn, milestones: (await PMS.rowOf(id, room.threadId))?.list.items, calls: M.log }, null, 1))
  if (arg('trace')) fs.writeFileSync(arg('trace'), `${JSON.stringify(traceOf(steps, { name: arg('name', 'goals-draft'), effort: arg('effort', 'high') }), null, 1)}\n`)
} finally {
  await J._test.idle()
  await admin.storage.from('files').remove(room.keys)
  await q('delete from pro_messages where thread_id=$1', [room.threadId])
  await q('delete from pro_threads where user_id=$1', [id])
  for (const t of ['pro_project_call_log', 'pro_team_members', 'users']) await q(`delete from ${t} where tenant_id=$1`, [T])
  await q('delete from tenants where id=$1', [T]).catch(() => {})
  await pool.end(); M.stop()
}
process.exit(0)
