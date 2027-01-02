// 모델 호출 기록 (change model-call-trace) — 시험 전용 DB 위에서, 진짜 모델 없이. 회사 둘(mt-it-a · mt-it-b)은 이 시험만의 것이고 끝나면 지운다.
//   MT-I-01 나란한 호출이 한 실행의 나무로 쌓이고 목록의 합이 맞는다 · 같은 묶음을 두 번 적어도 한 번만 센다
//   MT-I-02 다른 회사의 실행은 목록에도 상세에도 없다
//   MT-I-03 본문: 끄면 off, 켠 뒤의 자기 실행만 본인에게 · 다른 관리자에게는 private · 끄면 곧바로 지운다
//   MT-I-04 본문: 메시지를 지우거나 다른 방으로 옮기면 지워진다 · 기간이 지나면 읽지 못한다 · 관리자가 아니면 남기지 않는다
//   MT-I-05 회사가 값 기록을 끄면 남지 않는다 · 하루 상한을 넘으면 성공한 호출은 버린 수로 세고 실패는 남긴다
//   MT-I-06 적기가 실패해도 일은 되고, DB 가 돌아오면 값이 들어간다(본문은 버린다)
//   MT-I-07 서버 두 대가 함께 지워도 한 번만 지운다
//   MT-I-08 관리자만 읽는다 · 내려받은 JSON 은 형식을 지킨다
// Run: node --test --test-concurrency=1 test/modelTrace.integration.test.js
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import express from 'express'
import Ajv from 'ajv'
import addFormats from 'ajv-formats'

const A = 'mt-it-a', B = 'mt-it-b'
process.env.PRO_TENANT_ID = A
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_TENANT_FROM_HEADER = '1'
process.env.PRO_BACKGROUND = '0'
process.env.PRO_LLM_BASE_URL = 'http://llm.test/v1'

const { q, pool, quickPool } = await import('../lib/supa.js')
const up = await q('select 1 from pro_model_spans limit 1').then(() => true, () => false)
const { chat, chatJson } = await import('../lib/llm.js')
const MT = await import('../lib/modelTrace.js')
const U = await import('../lib/usage.js')
const { withTenant } = await import('../lib/tenant.js')
const { modelTraceRoutes } = await import('../routes/modelTrace.js')

const id = () => crypto.randomUUID()
const boss = { id: id() }, other = { id: id() }, plain = { id: id() }
const rooms = []
const room = async (u) => { const r = id(); await q(`insert into pro_threads (id, user_id, title) values ($1,$2,'시험')`, [r, u.id]); rooms.push(r); return r }
const line = async (thread, text) => { const m = id(); await q(`insert into pro_messages (id, thread_id, role, content) values ($1,$2,'user',$3)`, [m, thread, { text }]); return m }
const real = globalThis.fetch
let answer = () => ({})
const T = { concurrency: false, skip: !up && 'no test database with server/sql/104' }
const clean = async () => { for (const t of ['pro_model_bodies', 'pro_model_spans', 'pro_model_runs', 'pro_model_prompts', 'pro_model_trace_settings', 'pro_model_trace_people', 'pro_model_trace_days']) await q(`delete from ${t} where tenant_id in ($1,$2)`, [A, B]) }
before(async () => {
  if (!up) return
  await clean()
  for (const t of [A, B]) await q('insert into tenants (id) values ($1) on conflict do nothing', [t])
  for (const [u, admin] of [[boss, true], [other, true], [plain, false]]) await q('insert into users (id, username, email, is_admin, tenant_id) values ($1,$2,$3,$4,$5)', [u.id, '시험', `${u.id}@mt-it.test`, admin, A])
  globalThis.fetch = async (url, init) => {
    if (!String(url).startsWith('http://llm.test/')) return real(url, init)
    const b = JSON.parse(init.body), a = answer(b) || {}
    if (a.wait) await new Promise((r) => setTimeout(r, a.wait))
    return Response.json({ model: b.model, choices: [{ message: { role: 'assistant', content: a.content ?? '답' }, finish_reason: a.finish || 'stop' }], usage: { prompt_tokens: 10, completion_tokens: 4, completion_tokens_details: { reasoning_tokens: 1 } } })
  }
  MT._test.reset(); MT.start()
})
after(async () => {
  globalThis.fetch = real
  if (up) {
    await clean()
    await q('delete from pro_threads where id = any($1)', [rooms])
    await q('delete from users where id = any($1)', [[boss.id, other.id, plain.id]])
    await q('delete from tenants where id in ($1,$2)', [A, B])
  }
  MT._test.reset()
  await pool.end(); await quickPool.end()
})
// (a moment after each: the newest run is told by its start, to the millisecond)
const work = async (u, thread, fn) => { const v = await U.withUsage({ userId: u.id, feature: 'chat', thread, run: U.newRun() }, fn); await new Promise((r) => setTimeout(r, 3)); return v }
const own = { prompt: MT.named('demo/ask', '틀 {{말}}'), words: true }
const say = (text, more = {}) => chat({ messages: [{ role: 'user', content: text }], ...more })
const lastRun = async (u = boss) => MT.readRun(u, (await MT.listRuns(u, {})).runs[0].id)

test('MT-I-01 나란한 호출이 한 나무로 쌓이고 합이 맞는다', T, async () => {
  answer = (b) => ({ wait: Math.random() * 20, finish: b.messages[0].content === '셋' ? 'length' : 'stop' })
  await Promise.all([1, 2, 3].map(() => work(boss, null, () => MT.step('demo', () => Promise.all(['하나', '둘', '셋'].map((t) => say(t, { maxTokens: 9 })))))))
  const { runs } = await MT.listRuns(boss, {})
  assert.equal(runs.length, 3)
  for (const r of runs) {
    assert.deepEqual([r.calls, r.cuts, r.errors, r.status, r.usage.input_tokens, r.usage.reasoning_output_tokens, r.mine], [3, 1, 0, 'cut', 30, 3, true])
    const doc = await MT.readRun(boss, r.id)
    const [step] = doc.spans.filter((s) => s.kind === 'step')
    assert.ok(doc.spans.filter((s) => s.kind === 'call').every((s) => s.parent_span_id === step.span_id))
  }
  assert.equal((await MT.listRuns(boss, { status: 'cut' })).runs.length, 3)
  assert.equal((await MT.listRuns(boss, { status: 'error' })).runs.length, 0)
  const first = await MT.listRuns(boss, { limit: 2 })
  assert.equal(first.runs.length, 2)
  assert.deepEqual((await MT.listRuns(boss, { limit: 2, before: first.next })).runs.map((r) => r.id), [runs[2].id])
})

test('MT-I-02 다른 회사의 실행은 보이지 않는다', T, async () => {
  answer = () => ({})
  const run = U.newRun()
  await withTenant(B, () => U.withUsage({ userId: boss.id, feature: 'chat', run }, () => say('비 회사')))
  await U.withUsage({ userId: boss.id, feature: 'chat', run }, () => say('에이 회사'))
  await MT.flush()
  const rows = await q('select tenant_id, run_id from pro_model_runs where user_id=$1 and tenant_id=$2', [boss.id, B])
  assert.equal(rows.length, 1)
  assert.equal(await MT.readRun(boss, rows[0].run_id), null)
  assert.ok(!(await MT.listRuns(boss, { limit: 100 })).runs.some((r) => r.id === rows[0].run_id))
  await withTenant(B, async () => assert.equal((await MT.listRuns(boss, {})).runs.length, 1))
  // what one company turns off stays on in the other
  await withTenant(B, () => MT.saveSettings(boss, { enabled: false }))
  assert.equal((await MT.readSettings(boss)).enabled, true)
  await withTenant(B, () => MT.saveSettings(boss, { enabled: true }))
})

test('MT-I-03 본문은 켠 본인의 실행만, 본인에게만', T, async () => {
  const t = await room(boss); await line(t, '목표를 정하자')
  const state = (doc) => doc.spans[0].attributes['pgpt.body']
  await work(boss, t, () => say('목표를 정하자', own))
  assert.equal(state(await lastRun()), 'off')
  await MT.saveSettings(boss, { body: { on: true, days: 3 } })
  await work(boss, t, () => say('목표를 정하자 sk-abcdefghijklmnopqrstuvwx1234', own))
  let doc = await lastRun()
  assert.equal(state(doc), 'kept')
  assert.equal(doc.spans[0].body['gen_ai.input.messages'][0].parts[0].content.startsWith('목표를 정하자'), true)
  assert.ok(!JSON.stringify(doc).includes('sk-abcdef'))
  assert.equal(doc.prompts[Object.keys(doc.prompts)[0]].template, '틀 {{말}}')
  // another administrator: values only, no words, no name
  const theirs = await lastRun(other)
  assert.deepEqual([state(theirs), theirs.spans[0].body], ['private', null])
  assert.ok(!JSON.stringify(theirs).includes(boss.id))
  // someone who said nothing of it: nothing kept
  await work(other, await room(other), () => say('다른 사람 말', own))
  assert.equal((await q('select count(*)::int as n from pro_model_bodies where user_id=$1', [other.id]))[0].n, 0)
  // a call that did not say it may
  await work(boss, t, () => say('메일 글', { prompt: own.prompt }))
  assert.equal(state(await lastRun()), 'excluded')
  // fewer days shorten what is kept already, more days do not bring them back, a number out of the range changes nothing
  const left = async () => (await q('select round(extract(epoch from max(expires_at - at)) / 86400)::int as n from pro_model_bodies where user_id=$1 and body is not null', [boss.id]))[0].n
  assert.equal(await left(), 3)
  await MT.saveSettings(boss, { body: { on: true, days: 1 } }); assert.equal(await left(), 1)
  await MT.saveSettings(boss, { body: { on: true, days: 7 } }); assert.equal(await left(), 1)
  for (const days of [0, 15]) await assert.rejects(MT.saveSettings(boss, { body: { on: true, days } }), { status: 400 })
  assert.equal((await MT.readSettings(boss)).body.days, 7)
  await MT.saveSettings(boss, { body: { on: false } })
  assert.equal((await q('select count(body)::int as n from pro_model_bodies where user_id=$1', [boss.id]))[0].n, 0)
  doc = await MT.readRun(boss, doc.run.id)
  assert.equal(state(doc), 'erased')
})

test('MT-I-04 지운 메시지 · 옮긴 방 · 지난 기간 · 관리자가 아닌 사람', T, async () => {
  await MT.saveSettings(boss, { body: { on: true, days: 7 } })
  const kept = async (t) => (await q('select count(body)::int as n from pro_model_bodies where thread_id=$1', [t]))[0].n
  const t1 = await room(boss), m1 = await line(t1, '말')
  await work(boss, t1, () => say('말', own)); await MT.flush()
  assert.equal(await kept(t1), 1)
  await q('delete from pro_messages where id=$1', [m1])
  assert.equal(await kept(t1), 0)
  const t2 = await room(boss), trash = await room(boss), m2 = await line(t2, '말')
  await work(boss, t2, () => say('말', own)); await MT.flush()
  await q('update pro_messages set thread_id=$2 where id=$1', [m2, trash])
  assert.equal(await kept(t2), 0)
  // (deleted while the call was still waiting to be written: the words never arrive)
  const t5 = await room(boss), m5 = await line(t5, '말')
  await work(boss, t5, () => say('말', own))
  await q('delete from pro_messages where id=$1', [m5]); await MT.flush()
  assert.equal(await kept(t5), 0)
  // (a project goes to the trash by its room's kind: its messages stay where they are)
  const t6 = await room(boss); await line(t6, '말'); await q(`update pro_threads set kind='project' where id=$1`, [t6])
  await work(boss, t6, () => say('말', own)); await MT.flush()
  assert.equal(await kept(t6), 1)
  await work(boss, t6, () => say('말', own))
  await q(`update pro_threads set kind='project_trash' where id=$1`, [t6]); await MT.flush()
  assert.equal(await kept(t6), 0)
  // (turned off and on again by another server: this one still remembers the earlier choice)
  const t7 = await room(boss)
  await work(boss, t7, () => say('말', own))
  await q('update pro_model_trace_people set since = clock_timestamp() where tenant_id=$1 and user_id=$2', [A, boss.id]); await MT.flush()
  assert.equal(await kept(t7), 0)
  const t3 = await room(boss)
  await work(boss, t3, () => say('말', own))
  let doc = await lastRun()
  await q(`update pro_model_bodies set expires_at = now() - interval '1 second' where thread_id=$1`, [t3])
  doc = await MT.readRun(boss, doc.run.id)
  assert.deepEqual([doc.spans[0].attributes['pgpt.body'], doc.spans[0].body], ['expired', null])
  // (a row left by someone who is not an administrator any more counts for nothing)
  await q('insert into pro_model_trace_people (tenant_id, user_id, days) values ($1,$2,7)', [A, plain.id]); MT._test.forget()
  const t4 = await room(plain)
  await work(plain, t4, () => say('말', own)); await MT.flush()
  assert.equal(await kept(t4), 0)
  await MT.saveSettings(boss, { body: { on: false } })
})

test('MT-I-05 회사가 끄면 남지 않고, 하루 상한 뒤에는 실패만 남긴다', T, async () => {
  const n = async () => (await q(`select count(*)::int as n from pro_model_spans where tenant_id=$1 and kind <> 'step'`, [A]))[0].n
  await MT.saveSettings(boss, { enabled: false })
  const was = await n()
  await work(boss, null, () => say('말')); await MT.flush()
  assert.equal(await n(), was)
  await MT.saveSettings(boss, { enabled: true })
  process.env.PRO_MODEL_TRACE_DAY_MAX = String(was + 1)
  try {
    await work(boss, null, () => say('하나')); await MT.flush()
    answer = (b) => ({ finish: b.messages[0].content === '끊김' ? 'length' : 'stop' })
    // (written in one batch with a call that is kept, and again after the database was away: still counted once; a step is no call)
    await work(boss, null, () => MT.step('묶음', () => say('둘'))); await work(boss, null, () => say('끊김'))
    const query = quickPool.query, warn = console.warn
    quickPool.query = async (sql, p) => { if (/pro_model_spans/.test(sql)) throw Object.assign(new Error('connection refused'), { code: 'ECONNREFUSED' }); return query.call(quickPool, sql, p) }; console.warn = () => {}
    try { await MT.flush() } finally { quickPool.query = query; console.warn = warn }
    MT._test.retry(); await MT.flush()
    await work(boss, null, () => say('끊김')); await MT.flush()
    await work(boss, null, () => say('셋')); await MT.flush()
    const s = await MT.readSettings(boss)
    assert.equal(s.droppedToday, 2, JSON.stringify(s))
    assert.equal((await MT.listRuns(boss, { limit: 1 })).runs[0].status, 'cut')
  } finally { delete process.env.PRO_MODEL_TRACE_DAY_MAX; answer = () => ({}) }
})

test('MT-I-06 적기가 실패해도 일은 되고 값은 나중에 들어간다', T, async () => {
  await MT.saveSettings(boss, { body: { on: true, days: 7 } })
  const t = await room(boss)
  const was = quickPool.query
  MT._test.reset(); MT.start()
  quickPool.query = async () => { throw Object.assign(new Error('connection refused'), { code: 'ECONNREFUSED' }) }
  try {
    await work(boss, t, async () => assert.equal((await say('밀린 말', own)).content, '답'))
    assert.equal(await MT.flush(), 0)
    assert.equal(MT._test.pending().length, 1)
    assert.equal(MT._test.pending()[0].body, null)
  } finally { quickPool.query = was }
  const kept = MT._test.pending()[0]
  MT._test.retry()
  assert.equal(await MT.flush(), 1)
  assert.deepEqual(await q(`select attrs->>'pgpt.body' as body from pro_model_spans where span_id=$1`, [kept.id]), [{ body: 'lost' }])
  await MT.saveSettings(boss, { body: { on: false } })
  MT._test.reset(); MT.start()
})

test('MT-I-06b 적은 결과를 받지 못해 같은 묶음을 다시 적어도 한 번만 센다', T, async () => {
  const was = quickPool.query
  let lost = false
  quickPool.query = async (sql, p) => { const r = await was.call(quickPool, sql, p); if (!lost && /pro_model_spans/.test(sql)) { lost = true; throw Object.assign(new Error('connection reset'), { code: 'ECONNRESET' }) } return r }
  try {
    await work(boss, null, () => say('한 번'))
    await MT.flush()
    assert.ok(lost)
    assert.equal(MT._test.pending().length, 1)
    MT._test.retry(); await MT.flush()
  } finally { quickPool.query = was }
  const [r] = (await MT.listRuns(boss, { limit: 1 })).runs
  assert.deepEqual([r.calls, r.usage.input_tokens], [1, 10])
})

test('MT-I-07 두 서버가 함께 지워도 한 번', T, async () => {
  const old = id().replaceAll('-', '')
  await q(`insert into pro_model_runs (tenant_id, run_id, feature, started_at, ended_at) values ($1,$2,'chat', now() - interval '40 days', now() - interval '40 days')`, [A, old])
  await q('delete from pro_model_trace_sweeps')
  const got = await Promise.all([MT.sweep(), MT.sweep(), MT.sweep()])
  assert.equal(got.filter((n) => n > 0).length, 1, JSON.stringify(got))
  assert.equal((await q('select 1 from pro_model_runs where run_id=$1', [old])).length, 0)
  assert.equal(await MT.sweep(), null)
})

test('MT-I-08 관리자만 읽고, 내려받은 JSON 은 형식을 지킨다', T, async () => {
  let me = boss
  const app = express(); app.use(express.json())
  app.use(modelTraceRoutes((req, res, next) => { req.user = me; next() }, { isAdmin: async (u) => (await q('select is_admin from users where id=$1', [u.id]))[0]?.is_admin }))
  const s = http.createServer(app).listen(0); await new Promise((r) => s.once('listening', r))
  const get = (p, o) => real(`http://127.0.0.1:${s.address().port}/api/admin/model-trace${p}`, o)
  try {
    answer = () => ({ content: '{"ok":1}' })
    await work(boss, null, () => chatJson('틀', '말', { prompt: MT.named('demo/json', '틀') }))
    const { runs } = await (await get('/runs?limit=1')).json()
    const r = await get(`/runs/${runs[0].id}?download=1`)
    assert.match(r.headers.get('content-disposition'), /attachment/)
    assert.equal(r.headers.get('cache-control'), 'no-store')
    const ajv = new Ajv({ strict: false, allErrors: true }); addFormats(ajv)
    const ok = ajv.compile(JSON.parse(fs.readFileSync(new URL('../../docs/model-call-trace/format.schema.json', import.meta.url), 'utf8')))
    assert.ok(ok(await r.json()), JSON.stringify(ok.errors))
    assert.equal((await get('/runs/nothing')).status, 404)
    // looked for by the prompt's name
    assert.ok((await (await get('/prompts')).json()).names.includes('demo/json'))
    const by = await (await get('/runs?prompt=demo%2Fjson')).json()
    assert.deepEqual([by.runs.length, by.runs[0].id], [1, runs[0].id])
    // the words never outlive the values of their run
    assert.equal((await (await get('/settings')).json()).body.max, 14)
    assert.equal((await get('/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: { on: true, days: 15 } }) })).status, 400)
    assert.equal((await get('/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ body: { on: true, days: 99 } }) })).status, 400)
    assert.equal((await get('/settings', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: true, body: { on: false } }) })).status, 400) // one at a time
    me = plain
    for (const p of ['/settings', '/prompts', '/runs', `/runs/${runs[0].id}`]) assert.equal((await get(p)).status, 403, p)
    const before = await q('select days, since from pro_model_trace_people where user_id=$1', [plain.id])
    const off = { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: false, body: { on: true, days: 2 } }) }
    assert.equal((await get('/settings', off)).status, 403)
    assert.equal((await MT.readSettings(boss)).enabled, true)
    assert.deepEqual(await q('select days, since from pro_model_trace_people where user_id=$1', [plain.id]), before)
  } finally { s.close() }
})
