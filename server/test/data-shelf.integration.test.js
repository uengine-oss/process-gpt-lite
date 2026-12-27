// 저장한 통계 · 물어볼 만한 것 · 내가 물은 것(change data-grows-from-questions, DG-02 · DG-18)을 실제 DB 로.
// 이 시험만의 회사(테넌트)를 만들고 만든 것만 지운다. 모델은 대역이다.
import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import express from 'express'
import * as F from './fixtures/sor.mjs'

await F.env()
const S = await import('../lib/sor/index.js'), SV = await import('../lib/sor/saved.js'), HI = await import('../lib/sor/hints.js'), QU = await import('../lib/sor/questions.js'), OB = await import('../lib/sor/outbox.js'), DB = await import('../lib/sor/db.js')
const { q, pool } = await import('../lib/supa.js')
const [{ ok }] = await q(`select to_regclass('public.pro_sor_hints') is not null as ok`).catch(() => [{ ok: false }])
const skip = ok ? false : '물은 것의 표가 없는 DB(101 을 돌리지 않음)', T = F.TENANT
const W = ok ? await F.world() : null, P = {}, D = {}, on = {}
let conn, server, base
if (ok) {
  P.boss = W.admin; P.sales = await W.person('윤서아', 'sales'); P.ops = await W.person('강도윤', 'ops'); P.other = await W.person('문하준', 'other'); P.guest = await W.person('조은별', 'guest', { member: false })
  D.customer = await W.define('customer', { owner: P.sales.id }); D.incident = await W.define('incident', { owner: P.ops.id })
  for (const k of ['customer', 'incident']) { await S.installPack(D[k], F.PACKS[k]); const p = await S.propose(P.boss, { kind: 'def', key: D[k] }); on[k] = await S.confirm(P.boss, { kind: 'def', key: D[k], ...p }) }
  conn = await DB.home()
  const app = express(), { sorRoutes } = await import('../routes/sor.js')
  app.use(express.json()); app.use('/api', sorRoutes((req, res, next) => { req.user = Object.values(P).find((p) => p.id === req.headers['x-me']); req.session = {}; next() }))
  server = await new Promise((r) => { const s = app.listen(0, '127.0.0.1', () => r(s)) }); base = `http://127.0.0.1:${server.address().port}/api`
}
const t = (name, fn) => test(name, { skip }, fn)
const http = async (who, method, path, body) => { const r = await fetch(base + path, { method, headers: { 'x-me': who.id, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, body: await r.json().catch(() => null) } }
const names = (l) => l.map((x) => x.name), gone = (e) => e.status === 404
const COUNT = { table: 't-incident', measures: [{ op: 'count' }] }, BY_NAME = { ...COUNT, group: [{ column: 'i-title' }] }, BY_LEVEL = { ...COUNT, group: [{ column: 'i-level' }] }
// a statistic as it was left by an earlier version
const old = async (name, plan, { kind = 'def', key = D.incident, by = P.boss, at = null, connection = conn.id } = {}) => (await q('insert into pro_sor_queries (tenant_id, connection_id, name, plan, proc_kind, proc_key, created_by, put_away_at) values ($1,$2,$3,$4,$5,$6,$7,$8) returning id', [T, connection, name, JSON.stringify(plan), kind, kind && key, by.id, at]))[0].id
const row = async (id) => (await q('select * from pro_sor_queries where id=$1', [id]))[0]
const ago = (days) => new Date(Date.now() - days * 86400_000)
test.after(async () => {
  if (ok) { server.close(); for (const x of ['pro_sor_questions', 'pro_sor_hints']) await q(`delete from ${x} where tenant_id=$1`, [T]); await W.clean(); await DB.forgetPool(conn.id) }
  await pool.end()
})

// ---------- 저장한 통계 ----------
t('DG-02 치운 통계를 같은 이름과 조건으로 되살린다', async () => {
  const { id } = await SV.save(P.ops, { name: '심각도별 인시던트 수', plan: BY_LEVEL }), was = (await SV.list(P.ops)).list.find((x) => x.id === id)
  assert.equal(was.mine, true); assert.deepEqual(was.plan.group, [{ column: 'i-level' }]); assert.equal(was.connection, conn.id)
  assert.deepEqual(await SV.putAway(P.ops, id), { ok: true })
  const mid = await SV.list(P.ops), a = mid.away.find((x) => x.id === id)
  assert.ok(!mid.list.some((x) => x.id === id)); assert.equal(a.by_me, true); assert.ok(a.put_away_at)
  await SV.putAway(P.ops, id); assert.deepEqual((await SV.list(P.ops)).away.find((x) => x.id === id).put_away_at, a.put_away_at, '두 번 눌러도 처음 치운 때다')
  assert.ok(!(await SV.usedBy(P.ops, { kind: 'def', key: D.incident })).some((x) => x.id === id), '치운 것은 프로세스의 통계가 아니다')
  assert.deepEqual(await SV.bring(P.ops, id), { ok: true })
  const now = await SV.list(P.ops); assert.deepEqual(now.list.find((x) => x.id === id), was); assert.ok(!now.away.some((x) => x.id === id))
})
t('DG-02 만든 사람과 관리자만 치우고 되살리고, 치운 것은 그 둘에게만 보인다', async () => {
  const { id } = await SV.save(P.ops, { name: '함께 보는 통계', plan: BY_LEVEL })
  assert.equal((await SV.list(P.other)).list.find((x) => x.id === id).mine, false)
  await assert.rejects(SV.putAway(P.other, id), gone); assert.equal((await row(id)).put_away_at, null)
  await SV.putAway(P.boss, id)
  await assert.rejects(SV.bring(P.other, id), gone); assert.ok((await row(id)).put_away_at)
  assert.ok(!(await SV.list(P.other)).away.some((x) => x.id === id)); assert.equal((await SV.list(P.ops)).away.find((x) => x.id === id).by_me, false)
  await SV.bring(P.ops, id); assert.ok((await SV.list(P.other)).list.some((x) => x.id === id))
  for (const f of [SV.putAway, SV.bring]) for (const x of [crypto.randomUUID(), 'nope']) await assert.rejects(f(P.boss, x), gone)
})
t('DG-02 30일이 지난 것은 보이지도 되살아나지도 않고, 차례가 지운다', async () => {
  const [a, b] = [await old('29일', BY_LEVEL, { kind: null, at: ago(29) }), await old('31일', BY_LEVEL, { kind: null, at: ago(31) })]
  const l = names((await SV.list(P.boss)).away); assert.ok(l.includes('29일')); assert.ok(!l.includes('31일')); await assert.rejects(SV.bring(P.boss, b), gone)
  await SV.sweep()
  assert.equal(await row(b), undefined); assert.ok(await row(a)); await SV.bring(P.boss, a); assert.ok(names((await SV.list(P.boss)).list).includes('29일'))
})
t('DG-02 되살리는 사이 칸이 없어졌으면 돌아오고 그렇게 말한다', async () => {
  const id = await old('사라진 칸', { ...COUNT, group: [{ column: 'i-none' }] }, { kind: null, at: ago(1) }), r = await SV.bring(P.boss, id)
  assert.match(r.problem, /열이 바뀌거나 없어져 다시 계산할 수 없어요/); assert.match((await SV.list(P.boss)).list.find((x) => x.id === id).problem, /없어져 다시 계산할 수 없어요/); assert.ok(!(await SV.list(P.other)).list.some((x) => x.id === id))
  // 다시 셀 때도 같은 말이다. 계획의 어디가 맞지 않는지는 모델에게 하는 말이라 화면에 내지 않는다
  await assert.rejects(S.stats.again(P.boss, { plan: { ...COUNT, group: [{ column: 'i-none' }] }, saved: id }), (e) => e.status === 422 && /열이 바뀌거나 없어져 다시 계산할 수 없어요/.test(e.message) && !/칸|i-none/.test(e.message))
})
t('DG-02 저절로 만든 뻔한 통계만 한 번 치우고, 되살린 것은 다시 치우지 않는다', async () => {
  const x = { count: await old('모두 몇 건', COUNT), name: await old('이름별 수', BY_NAME), level: await old('심각도별', BY_LEVEL), some: await old('높은 것만', { ...COUNT, where: [{ column: 'i-level', op: 'is', value: 'high' }] }), hand: await old('사람이 저장한 모두 몇 건', COUNT, { kind: null }), broken: await old('알 수 없는 것', { table: 't-none' }) }
  const [l] = await Promise.all([SV.list(P.boss), SV.list(P.ops), SV.usedBy(P.boss, { kind: 'def', key: D.incident })])
  assert.ok(['모두 몇 건', '이름별 수'].every((n) => names(l.away).includes(n))); assert.ok(['심각도별', '높은 것만', '사람이 저장한 모두 몇 건', '알 수 없는 것'].every((n) => names(l.list).includes(n)))
  assert.equal(l.away.find((s) => s.id === x.count).by_me, false); assert.equal((await row(x.count)).put_away_by, null)
  await SV.bring(P.boss, x.count); for (let i = 0; i < 2; i++) assert.ok((await SV.list(P.boss)).list.some((s) => s.id === x.count))
  assert.equal((await row(x.hand)).put_away_by, null)
  // looked at once: what stayed then stays, though the table's name column is another one now
  await S.apply(P.boss, { ops: [{ op: 'set_table', table: 't-incident', title: 'i-level' }] }); assert.ok((await SV.list(P.boss)).list.some((s) => s.id === x.level))
  await S.apply(P.boss, { ops: [{ op: 'set_table', table: 't-incident', title: 'i-title' }] })
})
t('DG-02 패키지가 가져온 통계는 뻔해 보여도 그대로다', async () => {
  const pack = F.clone(F.PACKS.incident); pack.queries.push({ name: '패키지의 모두 몇 건', plan: COUNT }); await S.installPack(D.incident, pack)
  try {
    const a = await old('패키지의 모두 몇 건', COUNT), b = await old('저절로 만든 이름별 수', BY_NAME), l = await SV.list(P.boss)
    assert.ok(l.list.some((s) => s.id === a)); assert.ok(l.away.some((s) => s.id === b))
  } finally { await S.installPack(D.incident, F.PACKS.incident) }
})
t('DG-02 이음을 확인할 때 뻔한 통계는 만들지 않고, 패키지의 것은 만든다', async () => {
  const steps = [['ask', '요청', '운영']], fields = { ask: [{ key: 'what', text: '무엇', type: 'text' }, { key: 'kind', text: '종류', type: 'select', items: [{ a: '가' }, { b: '나' }] }] }
  const go = async (key, given) => { const id = await W.define('x', { id: `sor_${key}_${W.stamp}`, name: key, forms: fields, steps }), t = `t-${key}`
    const p = { ops: [{ op: 'add_table', id: t, name: key, label: key, see: 'team', title: `${key}-w`, columns: [{ id: `${key}-w`, name: 'what', label: '무엇', kind: 'text' }, { id: `${key}-k`, name: 'kind', label: '종류', kind: 'choice', choices: [{ value: 'a', label: '가' }, { value: 'b', label: '나' }] }] }], links: [{ step: 'ask', source: 'what', table: t, column: `${key}-w` }, { step: 'ask', source: 'kind', table: t, column: `${key}-k` }], tables: {}, owns: [t], ignored: [],
      queries: [{ name: '모두', plan: { table: t } }, { name: '이름별', plan: { table: t, group: [{ column: `${key}-w` }] } }, { name: '종류별', plan: { table: t, group: [{ column: `${key}-k` }] } }] }
    if (given) await S.installPack(id, { ...p, queries: p.queries.slice(0, 1) })
    await S.confirm(P.boss, { kind: 'def', key: id, ...p }); return names(await SV.usedBy(P.boss, { kind: 'def', key: id })) }
  assert.deepEqual(await go('plainone', false), ['종류별']); assert.deepEqual(await go('packone', true), ['모두', '종류별'])
})
t('DG-02 저장하는 주소는 kind · key 를 받지 않고, 지우기는 치우기다', async () => {
  const r = await http(P.ops, 'POST', '/data/stats', { name: '사람이 저장함', plan: COUNT, kind: 'def', key: D.incident }); assert.equal(r.status, 200)
  const s = await row(r.body.id); assert.deepEqual([s.proc_kind, s.proc_key, s.created_by], [null, null, P.ops.id])
  const l = (await http(P.ops, 'GET', '/data/stats')).body, one = l.list.find((x) => x.id === r.body.id); assert.ok(Array.isArray(l.away)); assert.deepEqual(one.processes, [on.incident.id])
  assert.equal((await http(P.other, 'DELETE', `/data/stats/${r.body.id}`)).status, 404); assert.equal((await http(P.ops, 'DELETE', `/data/stats/${r.body.id}`)).status, 200); assert.ok((await row(r.body.id)).put_away_at)
  assert.equal((await http(P.ops, 'POST', `/data/stats/${r.body.id}/back`)).status, 200); assert.equal((await row(r.body.id)).put_away_at, null)
  assert.equal((await http(P.ops, 'GET', '/data/tables/t-incident/usual')).status, 404)
  await assert.rejects(SV.save(P.ops, { name: ' ', plan: COUNT }), (e) => e.code === 'name'); await assert.rejects(SV.save(P.guest, { name: 'x', plan: COUNT }), gone)
})
t('프로세스의 통계는 계획이 쓰는 테이블로 찾고, 볼 수 없는 것은 나오지 않는다', async () => {
  const { id } = await SV.save(P.boss, { name: '고객 등급별 인시던트', plan: { ...COUNT, group: [{ path: ['i-customer'], column: 'c-grade' }] } })
  for (const k of ['customer', 'incident']) assert.ok((await SV.usedBy(P.other, { kind: 'def', key: D[k].toUpperCase() })).some((x) => x.id === id), k)
  assert.deepEqual((await SV.list(P.other)).list.find((x) => x.id === id).processes.sort(), [on.customer.id, on.incident.id].sort())
  assert.deepEqual(await SV.usedBy(P.boss, { kind: 'map', key: D.incident }), [])
  await S.apply(P.boss, { ops: [{ op: 'set_table', table: 't-customer', see: 'managers' }] })
  try { assert.ok(!(await SV.usedBy(P.other, { kind: 'def', key: D.incident })).some((x) => x.id === id)); assert.ok((await SV.usedBy(P.boss, { kind: 'def', key: D.incident })).some((x) => x.id === id)) } finally { await S.apply(P.boss, { ops: [{ op: 'set_table', table: 't-customer', see: 'team' }] }) }
})
test('연결이 없는 정의(건)도 저장되고 목록과 그 사람의 보기에 나온다', { skip: skip || (fs.existsSync(new URL('../lib/sor/origin.js', import.meta.url)) ? false : 'origin.js 가 아직 없음') }, async () => {
  const { id } = await SV.save(P.boss, { name: '건 수', plan: { table: 'cases', measures: [{ op: 'count' }] }, connection: null })
  assert.equal((await row(id)).connection_id, null)
  const x = (await SV.list(P.boss)).list.find((s) => s.id === id); assert.ok(!x.problem, x.problem); assert.equal(x.connection, null); assert.equal(x.table, '@cases'); assert.ok(x.explain)
  await SV.putAway(P.boss, id); assert.ok((await SV.list(P.boss)).away.some((s) => s.id === id)); await SV.bring(P.boss, id)
  await q(`insert into pro_sor_queries (tenant_id, connection_id, name, plan, created_by) values ($1,null,'볼 수 없는 정의',$2,$3)`, [T, JSON.stringify({ table: '@cases', where: [{ column: '@def/none/x/y', op: 'filled' }] }), P.boss.id])
  assert.match((await SV.list(P.boss)).list.find((s) => s.name === '볼 수 없는 정의').problem, /없어져 다시 계산할 수 없어요/); assert.ok(!names((await SV.list(P.other)).list).includes('볼 수 없는 정의'))
})
t('2.5초를 넘긴 때를 최근 열 번까지 적는다', async () => {
  const { id } = await SV.save(P.boss, { name: '느린 것', plan: BY_LEVEL })
  await SV.slowOnce(id, (await row(id)).plan, 2500); assert.deepEqual((await row(id)).slow, [])
  for (let i = 1; i <= 12; i++) await SV.slowOnce(id, (await row(id)).plan, 2600 + i)
  assert.deepEqual((await row(id)).slow.map((x) => x.ms), Array.from({ length: 10 }, (_, i) => 2603 + i))
})

// ---------- 물어볼 만한 것 ----------
const say = (...asks) => { const f = async (_, input) => { f.n++; f.input = JSON.parse(input); await new Promise((r) => setTimeout(r, 120)); return { asks } }; f.n = 0; return f }
const A = (ko, en = `${ko} (en)`) => ({ ko, en })
t('DG-02 자료를 쌓지 않는 프로세스도 물어볼 만한 것을 내고, 함께 열어도 정의가 그대로면 한 번만 만든다', async () => {
  const def = await W.define('sales', { id: `sor_plan_${W.stamp}` }); await W.start(def, { people: [P.other] })
  const f = say(A('통화별 예상 금액 합계는 얼마야?'), A('견적에 머문 시간은 평균 며칠이야?'), A('셋'), A('넷'), A('다섯')), got = await Promise.all([1, 2, 3, 4].map(() => HI.made('def', def, { chatFn: f })))
  assert.equal(f.n, 1); for (const g of got) assert.deepEqual(g.asks, got[0].asks); assert.equal(got[0].asks.length, 4)
  assert.deepEqual(f.input.steps[1].fields.map((x) => x.name), ['예상 금액', '통화'])
  await HI.made('def', def, { chatFn: f }); assert.equal(f.n, 1)
  await W.form(def, 'quote', [...F.FORMS.quote, { key: 'due', text: '기한', type: 'date' }])
  const g = say(A('기한이 지난 건은 몇 건이야?')); assert.deepEqual((await HI.made('def', def, { chatFn: g })).asks.map((x) => x.ko), ['기한이 지난 건은 몇 건이야?']); assert.equal(g.n, 1)
  // the model gives nothing: what was there stays, and it is not asked again at once
  await W.form(def, 'quote', F.FORMS.quote)
  let n = 0; const bad = async () => { n++; throw new Error('no answer') }
  for (let i = 0; i < 2; i++) assert.deepEqual((await HI.made('def', def, { chatFn: bad })).asks.map((x) => x.ko), ['기한이 지난 건은 몇 건이야?']); assert.equal(n, 1)
  // later, or when the server that was making them died
  for (const mark of ['!', '~']) { await q(`update pro_sor_hints set fp=$3 || substr(fp, 2), made_at=now() - interval '3 minutes' where tenant_id=$1 and proc_key=$2`, [T, def, mark]); const h = say(A('다시')); const r = await HI.made('def', def, { chatFn: h }); assert.equal(h.n, 1, mark); assert.equal(r.asks[0].ko, '다시'); await q(`update pro_sor_hints set fp='!' || fp where tenant_id=$1 and proc_key=$2`, [T, def]) }
})
t('DG-02 물어볼 만한 것은 건을 볼 수 있는 프로세스의 것만, 최근에 움직인 것부터 넷까지', async () => {
  const [a, b] = [await W.define('customer', { id: `sor_ha_${W.stamp}`, name: '가' }), await W.define('customer', { id: `sor_hb_${W.stamp}`, name: '나' })]
  const inst = await W.start(a, { people: [P.ops] }); await q(`update bpm_proc_inst set updated_at=now() - interval '1 hour' where proc_inst_id=$1`, [inst]); await W.start(b, { people: [P.ops] })
  const f = async (_, x) => ({ asks: [1, 2, 3].map((i) => A(`${JSON.parse(x).process} ${i}`)) }), r = await HI.forUser(P.ops, {}, { chatFn: f })
  assert.deepEqual(r.asks.map((x) => x.text), ['나 1', '나 2', '나 3', '가 1']); assert.deepEqual(r.asks[0].process, { kind: 'def', key: b, name: '나' })
  const { withLang } = await import('../lib/lang.js'); assert.equal((await withLang('en', () => HI.forUser(P.ops, {}, { chatFn: f }))).asks[0].text, '나 1 (en)')
  assert.ok(!(await HI.forUser(P.other, {}, { chatFn: f })).asks.some((x) => [a, b].includes(x.process.key)))
  assert.deepEqual(await HI.forUser(P.sales, { process: on.incident.id }, { chatFn: f }), { asks: [] }, '건을 볼 수 없는 프로세스')
  await W.start(D.incident, { people: [P.sales] }); assert.equal((await HI.forUser(P.sales, { process: on.incident.id }, { chatFn: f })).asks[0].process.key, D.incident)
  await assert.rejects(HI.forUser(P.ops, { process: crypto.randomUUID() }), gone); await assert.rejects(HI.forUser(P.guest), gone)
})
t('모델이 답하지 않으면 한 번만 기다리고 빈 목록이다', async () => {
  for (const k of ['p', 'q']) await W.start(await W.define('customer', { id: `sor_h${k}_${W.stamp}`, name: k }), { people: [P.sales] })
  await q('delete from pro_sor_hints where tenant_id=$1', [T])
  let n = 0; assert.deepEqual(await HI.forUser(P.sales, {}, { chatFn: async () => { n++; return { nothing: true } } }), { asks: [] }); assert.equal(n, 1)
})

// ---------- 내가 물은 것 ----------
t('DG-18 물은 말은 물은 사람만 보고 지운다 — 관리자에게도 없는 것과 같다', async () => {
  const id = await QU.note(P.other, { said: '가나정밀의 인시던트가 몇 건이야', plan: BY_LEVEL, connection_id: conn.id, source: 'table', whole: true, store_ms: 12.4, model_calls: 1, missing_op: null }), more = await QU.note(P.other, { said: '답하지 못한 말' }), hers = await QU.note(P.boss, { said: '관리자의 말' })
  const l = await QU.mine(P.other); assert.deepEqual(l.map((x) => x.said), ['답하지 못한 말', '가나정밀의 인시던트가 몇 건이야']); assert.deepEqual([l[1].connection, l[1].source, l[1].whole, l[1].plan], [conn.id, 'table', true, BY_LEVEL]); assert.deepEqual(l[0].scope, { kind: 'all' })
  assert.deepEqual((await QU.mine(P.boss)).map((x) => x.id), [hers]); assert.equal((await QU.one(P.other, id)).id, id)
  for (const f of [QU.one, QU.forget]) for (const x of [id, crypto.randomUUID(), 'nope']) await assert.rejects(f(P.boss, x), gone)
  assert.equal((await http(P.boss, 'DELETE', `/data/questions/${id}`)).status, 404); assert.ok(!JSON.stringify((await http(P.boss, 'GET', '/data/questions')).body).includes('가나정밀'))
  await QU.forgetAll(P.boss); assert.equal((await QU.mine(P.other)).length, 2)
  assert.equal((await http(P.other, 'DELETE', `/data/questions/${more}`)).status, 200); assert.deepEqual((await http(P.other, 'GET', '/data/questions')).body.list.map((x) => x.id), [id])
  assert.equal((await http(P.other, 'DELETE', '/data/questions')).status, 200); assert.deepEqual(await QU.mine(P.other), [])
})
t('DG-18 90일이 지난 말은 보이지 않고 지워지며, 최근 50개까지 보인다', async () => {
  const [a, b] = [await QU.note(P.ops, { said: '89일' }), await QU.note(P.ops, { said: '91일' })]
  await q('update pro_sor_questions set created_at=$2 where id=$1', [a, ago(89)]); await q('update pro_sor_questions set created_at=$2 where id=$1', [b, ago(91)])
  assert.deepEqual((await QU.mine(P.ops)).map((x) => x.said), ['89일']); await assert.rejects(QU.one(P.ops, b), gone)
  await OB.days(); await OB.kept() // (the turn that follows clears them)
  assert.deepEqual((await q('select said from pro_sor_questions where tenant_id=$1 and user_id=$2', [T, P.ops.id])).map((x) => x.said), ['89일'])
  for (let i = 0; i < 51; i++) await QU.note(P.ops, { said: `말 ${i}` }); const l = await QU.mine(P.ops); assert.equal(l.length, 50); assert.equal(l[0].said, '말 50')
})
