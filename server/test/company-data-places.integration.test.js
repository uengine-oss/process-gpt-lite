// 회사 자료(change process-system-of-record): 회사가 가진 데이터베이스를 집으로 쓰기 · 회사 지도의 프로세스 · 보고 있을 때 당겨 읽기 · 하루 한 벌과 치우기.
// 이 시험만의 회사와 데이터베이스를 만들고 만든 것만 지운다. 회사 지도는 메모리 대역(fixtures/fakeGraph.mjs)이다.
// Run: node --test --experimental-test-module-mocks test/company-data-places.integration.test.js
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import * as F from './fixtures/sor.mjs'

await F.env({ PRO_SOR_PRIVATE_HOSTS: '1', PRO_ONTO_ENGINE: 'map' })
const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
const G = await fakeGraph(mock)
const S = await import('../lib/sor/index.js'), OB = await import('../lib/sor/outbox.js'), CH = await import('../lib/sor/change.js'), DB = await import('../lib/sor/db.js')
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const { actId } = await import('../lib/ontology/run.js')
const pg = (await import('pg')).default
const [{ ok }] = await q(`select to_regclass('public.pro_sor_connections') is not null as ok`).catch(() => [{ ok: false }])
const skip = ok ? false : '회사 자료 표가 없는 DB(095 를 돌리지 않음)', t = (n, f) => test(n, { skip }, f)
const W = ok ? await F.world() : null, u = config.db, name = `sor_own_${W?.stamp}`, address = `postgresql://${encodeURIComponent(u.user)}:${encodeURIComponent(u.password)}@${u.host}:${u.port}/${name}`
let sales, conn, own, defs = {}, on = {}
if (ok) { sales = await W.person('윤서아', 'sales'); await pool.query(`create database "${name}"`); own = new pg.Client({ connectionString: address }); await own.connect() }
test.after(async () => {
  if (ok) { if (conn) { await DB.forgetPool(conn.id); await F.dropHome({ connect: async () => ({ query: (...a) => own.query(...a), release() {} }) }, conn.schema_name) } await W.clean(); await own.end(); await new Promise((r) => setTimeout(r, 200)); await pool.query(`drop database if exists "${name}" with (force)`) }
  await pool.end()
})
const co = (s, p = []) => own.query(s.replaceAll('$co', `"${conn.schema_name}"`).replaceAll('$sys', `"${conn.schema_name}_sys"`), p).then((r) => r.rows)

t('회사가 가진 데이터베이스를 집으로 쓰면 자료와 이력은 그곳에만 있고, 연결이 끊긴 동안의 일은 돌아온 뒤 한 번만 들어간다', async () => {
  const seen = await S.outside.look(W.admin, { address }); assert.equal(seen.home, true)
  await S.outside.connect(W.admin, { name: '우리 회사 DB', address, kind: 'own' }); conn = await DB.home(); assert.equal(conn.kind, 'own')
  for (const f of ['customer', 'incident']) { defs[f] = await W.define(f, { owner: W.admin.id }); await S.installPack(defs[f], F.PACKS[f]); const p = await S.propose(W.admin, { kind: 'def', key: defs[f] }); on[f] = await S.confirm(W.admin, { kind: 'def', key: defs[f], ...p }) }
  await W.run(defs.customer, 'register', { name: '가나정밀', grade: 'key' }, { by: sales }); await OB.drain(on.customer.id)
  const [c] = await co('select id::text as id, name from $co.customers'); assert.equal(c.name, '가나정밀')
  assert.equal((await q('select count(*)::int as n from pg_namespace where nspname=$1', [conn.schema_name]))[0].n, 0, 'Lite 의 DB 에는 회사 스키마가 없다')
  assert.ok((await co('select count(*)::int as n from $sys.log'))[0].n > 0)
  await W.run(defs.incident, 'report', { customer: c.id, title: '멈춤', level: 'high' }, { by: sales })
  // the company's database is away: nothing is lost, and what was read waits in Lite's own
  await own.query(`alter database "${name}" with allow_connections false`).catch(() => pool.query(`alter database "${name}" with allow_connections false`)); await DB.forgetPool(conn.id)
  await OB.fill(on.incident.id); await assert.rejects(OB.deliver(on.incident.id)); assert.equal((await q(`select count(*)::int as n from pro_sor_outbox where process_id=$1 and state='wait'`, [on.incident.id]))[0].n, 1)
  assert.match((await S.model(W.admin)).places[0].problem, /연결하지 못했어요/)
  await pool.query(`alter database "${name}" with allow_connections true`); await OB.drain(on.incident.id); await OB.drain(on.incident.id)
  assert.equal((await co('select count(*)::int as n from $co.incidents where customer_id=$1', [c.id]))[0].n, 1)
  const r = await S.stats.run(W.admin, null, { table: 't-incident', measures: [{ op: 'count' }], group: [{ column: 'i-customer' }] }); assert.deepEqual(r.rows.map((x) => [x.labels[0], x.values[0]]), [['가나정밀', '1']])
  await assert.rejects(S.outside.connect(W.admin, { name: '다른 집', address, kind: 'own' }), (e) => e.code === 'home')
})

t('회사 지도의 프로세스도 같은 테이블에 쌓인다: 건 하나가 여러 인스턴스여도 한 행이다', async () => {
  const PROC = 'p:sor-quote', T = [['요청 검토', '영업', '거래 건'], ['견적서 작성', '영업', '견적 금액']]
  G.seed(F.TENANT, { tasks: T.map(([key, role, out]) => ({ key, role, n: 9, definition_md: `---\nname: ${key}\nkind: task\noutputs:\n  - name: ${out}\n---\n` })), processes: [{ key: PROC, name: '지도 견적(가상)', tasks: T.map((x) => x[0]), entries: ['요청 검토'], status: 'adopted', cases: 9 }], next: [{ from: '요청 검토', to: '견적서 작성', p: 1, n: 9 }, { from: '견적서 작성', to: '__end__', p: 1, n: 9 }] })
  assert.ok((await S.candidates(W.admin)).some((c) => c.kind === 'map' && c.key === PROC))
  const p = await S.propose(W.admin, { kind: 'map', key: PROC }); assert.equal(p.source, 'plain'); assert.deepEqual(p.steps.map((s) => s.fields.filter((f) => !f.optional).length), [1, 1])
  const r = await S.confirm(W.admin, { kind: 'map', key: PROC, ...p }), table = p.ops[0].id
  const inst = [0, 1].map(() => `onto-map.${crypto.randomUUID()}`); W.made.insts.push(...inst)
  await q(`insert into pro_po_cases (tenant_id, bundle, entry_task, started_by, trigger, instances, engine, request, run_mode, status) values ($1,$2,'요청 검토',$3,'{}',$4,'map','{}','hotl','running')`, [F.TENANT, PROC, W.admin.id, inst])
  for (const [i, [k, , out]] of T.entries()) {
    await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, tenant_id, status, start_date, participants, current_activity_ids, updated_at) values ($1,'지도 건',null,$2,'RUNNING',now(),$3,'{}',now())`, [inst[i], F.TENANT, [sales.id]])
    const a = actId(k), key = p.steps.find((s) => s.id === a).fields[0].key; await W.step(inst[i], null, a, { [key]: i ? '1200000' : '책상 40조' }, { by: sales, formId: `onto-map_${a}_form`, name: k, startedAgo: 5 - i, endedAgo: 4 - i })
  }
  await OB.drain(r.id); await OB.drain(r.id)
  const list = await S.rows.list(W.admin, null, table); assert.equal(list.total, 1); assert.deepEqual(Object.values(list.rows[0].vals).filter((v) => v !== null).map(String).sort(), ['1200000', '책상 40조'])
})

t('화면을 보면 쉬던 프로세스의 차례가 당겨지고, 방금 읽은 것은 당기지 않는다', async () => {
  await OB.tick({ tenant: F.TENANT }); await OB.tick({ tenant: F.TENANT })
  const next = async () => (await q('select next_run_at > now() as rests from pro_sor_processes where id=$1', [on.customer.id]))[0].rests
  await q(`update pro_sor_processes set next_run_at=now() + interval '5 minutes' where id=$1`, [on.customer.id])
  await S.model(sales); assert.equal(await next(), true)
  await q(`update pro_sor_processes set looked_at=now() - interval '6 seconds' where id=$1`, [on.customer.id]); await S.model(sales); assert.equal(await next(), false)
  await q(`update pro_sor_processes set next_run_at=now() + interval '5 minutes', look_ms=60000 where id=$1`, [on.customer.id]); await S.model(sales); assert.equal(await next(), true, '읽는 데 오래 걸리는 곳은 더 쉰다')
})

t('하루 한 벌은 바뀐 것이 있을 때만 만들고, 오래된 것부터 치우되 가장 새것은 남긴다', async () => {
  const a = await CH.daily(conn); assert.ok(a.made >= 2); assert.equal((await CH.daily(conn)).made, 0, '하루에 한 번')
  const copies = async () => (await co(`select copy, kind from $sys.backups where kind='daily'`))
  await co(`update $sys.backups set at=now() - interval '2 days' where kind='daily'`); assert.equal((await CH.daily(conn)).made, 0, '바뀐 것이 없으면 만들지 않는다')
  await S.rows.add(W.admin, null, 't-customer', { vals: { 'c-name': '다라전자' } }); assert.ok((await CH.daily(conn)).made >= 2)
  const n = (await copies()).length; await CH.prune(conn, { daily: 1 }); const left = await copies(); assert.ok(left.length && left.length < n)
  for (const x of left) assert.ok((await co(`select to_regclass('$sys."' || $1 || '"') is not null as ok`, [x.copy]))[0].ok)
  assert.equal((await co(`select count(*)::int as n from pg_tables where schemaname=$1`, [`${conn.schema_name}_sys`]))[0].n - (await co('select count(*)::int as n from $sys.backups'))[0].n > 0, true)
  await CH.prune(conn, { bytes: 0 }); assert.equal((await CH.backups(conn)).length, 1, '크기를 넘어도 가장 새것 하나는 남는다')
})
