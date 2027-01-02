// 글을 읽어야 답할 수 있는 물음(change data-ask-anywhere D3 · D4)과 묻는 범위(D1 · D8)를 실제 DB 로. 모델의 답만 시험이 준다.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as F from './fixtures/sor.mjs'

await F.env({ PRO_SOR_PRIVATE_HOSTS: '1' })
const S = await import('../lib/sor/index.js'), R = await import('../lib/sor/reading.js'), OR = await import('../lib/sor/originals.js'), DB = await import('../lib/sor/db.js')
const { q, pool } = await import('../lib/supa.js'), { config } = await import('../config.js')
const [{ ok }] = await q(`select exists (select 1 from information_schema.columns where table_name='pro_sor_questions' and column_name='read_state') as ok`).catch(() => [{ ok: false }])
const t = (name, fn) => test(name, { skip: ok ? false : '원본 읽기의 열이 없는 DB(108 을 돌리지 않음)' }, fn)
const W = ok ? await F.world() : null, P = {}, D = {}, C = {}, prompts = []
if (ok) {
  P.boss = W.admin; P.lee = await W.person('윤서아', 'lee'); P.moon = await W.person('문하준', 'moon'); P.none = await W.person('서지우', 'none')
  D.inc = await W.define('incident', { owner: P.lee.id }); D.sales = await W.define('sales', { owner: P.lee.id })
}
let conn
test.after(async () => { if (ok) { await R.stopReadWorker({ graceMs: 2000 }); await W.clean(); if (conn) await DB.forgetPool(conn.id) } await pool.end() })
const inc = async (title, cause, { people = [P.lee], by = P.lee } = {}) => { const i = await W.start(D.inc, { people, name: title }); await W.step(i, D.inc, 'report', { title }, { by, startedAgo: 9, endedAgo: 8 }); if (cause !== null) await W.step(i, D.inc, 'fix', { cause }, { by, startedAgo: 7, endedAgo: 6 }); return i }
// the plan model: reads the cause of each. the judging model: decides by a word of the test's own
let judge = (texts) => texts.join(' ').includes('전원'), wait = 0, fail = null
const bad = { n: 0 }
const chatFn = async (system, user, o = {}) => {
  const x = JSON.parse(user)
  if (system.startsWith('회사 업무의 건들에')) {
    prompts.push(x); if (wait) await new Promise((r, no) => { const h = setTimeout(r, wait); o.signal?.addEventListener('abort', () => { clearTimeout(h); no(new Error('aborted')) }, { once: true }) })
    if (fail) throw new Error(fail)
    return { cases: x.cases.map((c) => ({ n: c.n, value: judge(c.texts.map((y) => y.text)), at: c.texts[0]?.at })) }
  }
  return typeof plan === 'function' ? plan(x) : plan
}
const fieldOf = (x, step, name) => x.processes.flatMap((p) => p.steps).find((s) => s.name === step).fields.find((f) => f.name === name).id
const READ = (x) => ({ read: { name: '전원 문제', kind: 'checkbox', rule: '원인이 전원 문제이면 예', from: [fieldOf(x, '해결', '원인')] }, plan: { table: 'cases', measures: [{ op: 'count' }], where: [{ column: 'read', op: 'is', value: true }] } })
let plan = READ
const ask = (who, text, more = {}, deps = {}) => S.ask(who, { text, ...more }, { chatFn, ...deps }), denied = (p, code) => assert.rejects(p, (e) => (assert.equal(e.code || e.status, code, e.message), true))
const worker = () => R.startReadWorker({ chatFn, tickMs: 100 })

t('뜻을 물으면 볼 수 있는 건의 글만 읽고, 센 수와 그렇게 정한 건의 목록 · 읽은 자리를 함께 준다', async () => {
  C.a = await inc('서버 꺼짐', '전원 장치가 나갔다'); C.b = await inc('느려짐', '디스크가 가득 찼다'); C.c = await inc('또 꺼짐', '전원 케이블이 빠졌다', { people: [P.lee, P.moon] }); C.d = await inc('접수만 됨', null)
  worker()
  const phases = [], a = await ask(P.lee, '원인이 전원 문제인 건은 몇 건이야?', {}, { live: (p) => { phases.push(p.phase || p) } })
  assert.equal(a.kind, 'answer', JSON.stringify(a)); assert.equal(a.result.rows[0].values[0], '2'); assert.equal(a.result.source, 'read'); assert.match(a.result.from, /AI가 읽고 정한 값/)
  assert.deepEqual(a.result.matches.rows.map((r) => r.cells[0]).sort(), ['또 꺼짐', '서버 꺼짐']); assert.match(a.result.matches.rows[0].at, /해결 · 원인/); assert.deepEqual(a.result.matches.rows.map((r) => r.cells[1]), ['예', '예'], '화면은 이 말을 그대로 보인다'); assert.ok(a.result.matches.rows[0].url)
  assert.deepEqual([a.result.whole, a.result.first, a.result.read.n, a.result.read.total], [true, null, 4, 4]); assert.ok(phases.includes('plan')); assert.ok(phases.includes('read') || phases.includes('line'))
  assert.equal(prompts.at(-1).cases.length, 3, '아직 원인을 적지 않은 건은 모델에게 주지 않는다')
  prompts.length = 0
  const b = await ask(P.moon, '원인이 전원 문제인 건은 몇 건이야?'); assert.equal(b.result.rows[0].values[0], '1'); assert.deepEqual(prompts.flatMap((p) => p.cases.flatMap((c) => c.texts.map((y) => y.text))), ['전원 케이블이 빠졌다'])
  await denied(S.saved.save(P.lee, { name: '전원', plan: a.plan }), 'read')
})
t('관리하는 사람이 지운 값은 모델에게 주지 않고, 지운 뒤에 다시 끝낸 단계의 값은 읽는다', async () => {
  const id = (await S.gather.make(P.boss, { name: '인시던트', plan: { table: 'cases', list: [{ column: 'name' }, { column: `@def/${D.inc}/fix/cause` }], where: [{ column: 'process', op: 'is', value: `@def/${D.inc}` }] } })).id
  await S.gather.erase(P.boss, id, { case: C.a, column: '1' }); conn = await DB.home(); prompts.length = 0
  const a = await ask(P.lee, '전원 문제는 몇 건?'); assert.equal(a.result.rows[0].values[0], '1'); assert.ok(!JSON.stringify(prompts).includes('전원 장치가 나갔다'))
  assert.equal((await q('select count(*)::int as n from pro_sor_questions where tenant_id=$1 and read_values ? $2', [config.tenantId, C.a]))[0].n, 0, '그 건에서 읽어 둔 것도 비운다')
  await W.step(C.a, D.inc, 'fix', { cause: '전원 장치를 다시 봤다' }, { by: P.lee, startedAgo: -0.001, endedAgo: -0.002 })
  assert.equal((await ask(P.lee, '전원 문제는 다시 몇 건?')).result.rows[0].values[0], '2')
})
t('읽는 도중에 지운 값은 남기지 않는다: 그 값 없이 다시 읽고 답한다', async () => {
  const i = await inc('새로 꺼짐', '전원 퓨즈가 끊겼다'), v = (await S.gather.list(P.boss)).list.find((x) => x.name === '인시던트').id; prompts.length = 0; wait = 700; let gone = false
  const a = await ask(P.lee, '읽는 도중 전원 문제는 몇 건?', {}, { live: (x) => { if (x.phase === 'read' && x.total && !gone) { gone = true; S.gather.erase(P.boss, v, { case: i, column: '1' }) } } }); wait = 0
  assert.equal(a.kind, 'answer', JSON.stringify(a)); assert.equal(gone, true); assert.ok(!JSON.stringify(prompts.at(-1)).includes('퓨즈')); assert.ok(!a.result.matches.rows.some((r) => r.cells[0] === '새로 꺼짐'))
  const [k] = await q("select read_values->>$2 as v, read_result::text as r, read_how ? 'stale' as s from pro_sor_questions where tenant_id=$1 and said like '읽는 도중%'", [config.tenantId, i]); assert.equal(k.s, false); assert.ok(!k.r.includes('퓨즈'))
  await q('update bpm_proc_inst set is_deleted=true, deleted_at=now() where proc_inst_id=$1', [i])
})
t('읽지 못한 건은 몇 건인지 먼저 말하고, 까닭과 함께 보인다', async () => {
  const i = await W.start(D.inc, { people: [P.lee], name: '긴 원인' }); await W.step(i, D.inc, 'report', { title: '긴 원인' }, { by: P.lee, startedAgo: 9, endedAgo: 8 }); await W.step(i, D.inc, 'fix', { cause: `디스크 ${'가'.repeat(19_999)}` }, { by: P.lee })
  const had = OR.LIMITS.chars; OR.LIMITS.chars = 1000
  const a = await ask(P.lee, '긴 것까지 전원 문제는 몇 건?'); OR.LIMITS.chars = had
  assert.match(a.result.first, /5건 가운데 4건 읽었어요/); assert.equal(a.result.whole, false); assert.deepEqual(a.result.read.lack.map((x) => [x.name, /길어/.test(x.why)]), [['긴 원인', true]])
  await W.close(i, { cancelled: true })
})
t('멈추면 숫자를 보이지 않고, 다시 찾으면 계획을 새로 세우지 않고 읽는다', async () => {
  wait = 3000; let id
  const gone = new AbortController(), p = ask(P.lee, '전원 문제 멈추기', {}, { signal: gone.signal, live: (x) => { if (x.phase === 'read' && x.total) { id = x.id; setTimeout(() => gone.abort(), 50) } } })
  await denied(p, 'gone'); assert.ok(id)
  assert.deepEqual((await q('select read_state, read_result, read_values from pro_sor_questions where id=$1', [id])).map((r) => ({ ...r })), [{ read_state: 'stopped', read_result: null, read_values: null }])
  wait = 0; const had = plan; plan = () => { throw new Error('다시 부르지 않는다') }
  const a = await S.reading.redo(P.lee, id); plan = had; assert.equal(a.kind, 'answer'); assert.equal(a.result.rows[0].values[0], '2'); assert.equal(a.said, '전원 문제 멈추기')
  await denied(S.reading.redo(P.moon, id), 'not_found')
})
t('물음을 지우면 읽기도 끝나고, 읽던 서버가 죽으면 끝까지 읽지 못했다고 알린다', async () => {
  wait = 3000; let id
  const p = ask(P.lee, '전원 문제 지우기', {}, { live: (x) => { if (x.phase === 'read' && x.total && !id) { id = x.id; setTimeout(() => S.questions.forget(P.lee, id), 20) } } })
  await denied(p, 'gone'); wait = 0
  await R.stopReadWorker({ graceMs: 2000 })
  // another server takes it, and dies
  const w = ask(P.lee, '전원 문제 죽은 서버', {}, { live: () => {} })
  await new Promise((r) => setTimeout(r, 700)); await q(`update pro_sor_questions set read_state='run', read_by='다른 서버', read_until = now() - interval '1 second' where tenant_id=$1 and read_state='wait'`, [config.tenantId])
  const a = await w; assert.equal(a.kind, 'failed'); assert.match(a.message, /끝까지 읽지 못했어요/)
})
t('한 사람은 한 번에 하나를 읽고, 기다리는 사람은 앞에 몇이 있는지 본다. 서버 둘이 함께 맡아도 한 일을 둘이 읽지 않는다', async () => {
  const say = [], one = ask(P.lee, '줄 1', {}, { keep: true }), two = ask(P.lee, '줄 2', {}, { keep: true, live: (x) => { if (x.phase === 'line') say.push(x.ahead) } })
  await new Promise((r) => setTimeout(r, 900))
  const got = await Promise.all([R.claim(), R.claim()]); assert.equal(got.filter(Boolean).length, 1); assert.equal(await R.claim(), null)
  await new Promise((r) => setTimeout(r, 700)); assert.ok(say.some((n) => n >= 1), JSON.stringify(say))
  const job = got.find(Boolean); await R.perform(job, { chatFn }); worker()
  const [a, b] = await Promise.all([one, two]); assert.deepEqual([a.kind, b.kind], ['answer', 'answer'])
  // asked once more: the answer just made, without reading again
  prompts.length = 0; const again = await ask(P.lee, '줄 1', {}, { keep: true }); assert.equal(again.result.rows[0].values[0], '2'); assert.equal(prompts.length, 0)
})
t('모델이 답하지 못하면 숫자를 짐작하지 않는다', async () => {
  fail = 'x'; const a = await ask(P.lee, '전원 문제 고장'); fail = null; assert.equal(a.kind, 'failed'); assert.match(a.message, /지금은 답하지 못해요/)
})
t('범위: 프로세스 · 건으로 묻으면 그 안에서만 세고, 볼 수 없는 건은 없는 것과 같다', async () => {
  await W.run(D.sales, 'lead', { subject: '증설' }, { by: P.lee }); plan = { plan: { table: 'cases', measures: [{ op: 'count' }] } }
  const n = async (who, scope, more = {}) => Number((await ask(who, '몇 건이야?', { scope, ...more })).result.rows[0]?.values[0] || 0)
  assert.deepEqual([await n(P.lee), await n(P.lee, { kind: 'process', id: `@def/${D.inc}` }), await n(P.lee, { kind: 'process', id: D.sales }), await n(P.lee, { kind: 'case', id: C.b })], [5, 4, 1, 1])
  await denied(ask(P.moon, '몇 건?', { scope: { kind: 'case', id: C.b } }), 'not_found'); await denied(ask(P.lee, '몇 건?', { scope: { kind: 'process', id: '없는 것' } }), 'not_found')
  plan = (x) => { assert.deepEqual(x.scope, { kind: 'case', name: '느려짐' }); assert.equal(x.processes.length, 1); return { plan: { table: 'cases', list: [{ column: fieldOf(x, '해결', '원인') }] } } }
  const a = await ask(P.lee, '원인이 뭐였지?', { scope: { kind: 'case', id: C.b } }); assert.equal(a.result.list.rows[0].cells[0], '디스크가 가득 찼다'); assert.equal(a.result.list.columns[0].step, '해결'); assert.match(a.where, /느려짐/)
  plan = { plan: { table: 'cases', list: [{ column: 'name' }] } }; await W.close(C.d, { cancelled: true }); assert.equal((await ask(P.lee, '원인?', { scope: { kind: 'case', id: C.d } })).kind, 'answer', '버린 건도 그 건의 화면에서는 볼 수 있다')
})
t('여럿이 보는 방에서는 모두가 볼 수 있는 건만 세고, 물은 사람이 더 볼 수 있으면 그것을 알린다', async () => {
  plan = { plan: { table: 'cases', measures: [{ op: 'count' }] } }
  const n = async (who, room) => { const a = await ask(who, '몇 건이야?', { scope: { kind: 'process', id: `@def/${D.inc}` }, room }); return [Number(a.result.rows[0]?.values[0] || 0), !!a.more, a.result.notes.some((x) => /방의 모두/.test(x))] }
  assert.deepEqual(await n(P.lee, [P.lee.id, P.moon.id]), [1, true, true]); assert.deepEqual(await n(P.boss, [P.boss.id, P.moon.id]), [1, true, true]); assert.deepEqual(await n(P.lee, [P.none.id]), [0, true, true]); assert.deepEqual(await n(P.lee, [P.lee.id]), [3, false, false])
  plan = READ; prompts.length = 0
  const a = await ask(P.lee, '전원 문제는 이 방에서 몇 건?', { room: [P.lee.id, P.moon.id] }); assert.equal(a.result.rows[0].values[0], '1'); assert.equal(prompts.flatMap((p) => p.cases).length, 1, '방의 모두가 볼 수 있는 건의 글만 읽는다')
})
