// 모아 보는 테이블과 고친 값(change data-ask-anywhere, DG-20)을 실제 DB 로: 값은 베끼지 않고, 고친 것 · 지운 것 · 뺀 것은 어느 길로 물어도 같으며,
// 회사 테이블로 올렸다 되돌려도 그대로다. 이 시험만의 회사를 만들고 만든 것만 지운다.
import test from 'node:test'
import assert from 'node:assert/strict'
import * as F from './fixtures/sor.mjs'

const OTHER = `gather-other-${Math.random().toString(16).slice(2, 8)}`
await F.env({ PRO_SOR_PRIVATE_HOSTS: '1', PRO_TENANT_HOSTS: `other.localhost=${OTHER}` })
const S = await import('../lib/sor/index.js'), OB = await import('../lib/sor/outbox.js'), DB = await import('../lib/sor/db.js'), G = await import('../lib/sor/grown.js'), CH = await import('../lib/sor/change.js')
const { q, pool } = await import('../lib/supa.js'), { config } = await import('../config.js')
const [{ ok }] = await q(`select exists (select 1 from information_schema.columns where table_name='pro_sor_queries' and column_name='gathered') as ok`).catch(() => [{ ok: false }])
const t = (name, fn) => test(name, { skip: ok ? false : '모아 보는 테이블의 열이 없는 DB(108 을 돌리지 않음)' }, fn)
const W = ok ? await F.world() : null, P = {}, D = {}, cases = {}, on = {}
let conn, view
if (ok) {
  P.boss = W.admin; P.sales = await W.person('윤서아', 'sales'); P.other = await W.person('문하준', 'other'); P.none = await W.person('서지우', 'none')
  D.sales = await W.define('sales', { owner: P.sales.id }); D.customer = await W.define('customer', { owner: P.sales.id })
}
test.after(async () => { if (ok) { await W.clean(); if (conn) await DB.forgetPool(conn.id) } await pool.end() })
const f = (step, key, flow = 'sales') => `@def/${D[flow]}/${step}/${key}`, of = (flow = 'sales') => ({ column: 'process', op: 'is', value: `@def/${D[flow]}` })
const PLAN = { table: 'cases', list: [{ column: 'name' }, { column: f('lead', 'subject') }, { column: f('quote', 'amount') }, { calc: { op: 'mul', of: [{ column: f('quote', 'amount') }, { value: 2 }] } }], where: [of()] }
const SUM = { table: 'cases', measures: [{ op: 'sum', column: f('quote', 'amount') }], where: [of()] }, COUNT = { table: 'cases', measures: [{ op: 'count' }], where: [of()] }
const sum = async (who = P.boss, plan = SUM) => { const r = await S.stats.run(who, null, plan); return { v: Number(r.rows[0]?.values[0] || 0), out: r.out?.n || 0, r } }
const lead = async (amount, { name = '증설', by = P.sales, people = [by] } = {}) => { const i = await W.start(D.sales, { people, name }); await W.step(i, D.sales, 'lead', { subject: name }, { by, startedAgo: 9, endedAgo: 8 }); await W.step(i, D.sales, 'quote', { amount, currency: 'KRW' }, { by }); return i }
const sql = (text, params = []) => pool.query(text.replaceAll('$co', `"${conn.schema_name}"`).replaceAll('$sys', `"${conn.schema_name}_sys"`), params).then((r) => r.rows)
const open = (who = P.boss, id = view, o = {}) => S.gather.rows(who, id, o), row = (x, id) => x.rows.find((r) => r.case === id), denied = (p, code) => assert.rejects(p, (e) => (assert.equal(e.code || e.status, code, e.message), true))
const grown = async () => (await sql('select state, case_id, key, value from $sys.grown_values order by state, case_id, key'))

t('건들을 표로 청하면 곧바로 보이고, 회사 자료의 집도 저장된 값도 생기지 않는다', async () => {
  cases.a = await lead(1000000, { name: '가온 증설' }); cases.b = await lead('2,000,000', { name: '나래 교체', people: [P.sales, P.other] }); cases.c = await lead(500000, { name: '다온 이전' }); cases.d = await lead(300000, { name: '라임 점검' })
  const p = await S.gather.preview(P.sales, { plan: PLAN, name: '영업 건' }); assert.equal(p.total, 4); assert.equal(p.badge, '원본에서 바로 모아 보는 테이블'); assert.deepEqual(p.columns.map((c) => c.label.slice(0, 5)), ['건 이름', '건명', '예상 금액', '예상 금액'].map((x) => x.slice(0, 5)))
  await denied(S.gather.preview(P.sales, { plan: { table: 'cases', measures: [{ op: 'count' }] } }), 'query')
  view = (await S.gather.make(P.sales, { name: '영업 건', plan: PLAN })).id
  const x = await open(); assert.equal(x.total, 4); assert.equal(row(x, cases.b).cells[2].v, '2000000'); assert.equal(row(x, cases.b).cells[3].v, '4000000'); assert.equal(x.view.manage, true)
  assert.equal((await q('select count(*)::int as n from pro_sor_connections where tenant_id=$1', [config.tenantId]))[0].n, 0)
  assert.equal((await S.saved.list(P.sales)).list.length, 0, '저장한 통계의 목록에는 나오지 않는다')
  assert.deepEqual([(await open(P.boss, view, { search: '나래' })).total, (await open(P.boss, view, { search: '없는 말' })).total], [1, 0])
})
t('볼 수 있는 건만 보이고, 하나도 볼 수 없는 사람의 목록에는 나오지 않는다', async () => {
  const x = await open(P.other); assert.deepEqual(x.rows.map((r) => r.case), [cases.b]); assert.equal(x.view.manage, false); assert.equal(x.total, 1)
  assert.deepEqual((await S.gather.list(P.other)).list.map((v) => v.name), ['영업 건']); assert.equal((await S.gather.list(P.none)).list.length, 0); assert.deepEqual((await S.gather.list(P.sales)).list.map((v) => v.id), [view])
})
t('값 하나를 고치면 저장된 값은 그것뿐이고, 표 · 통계 · 물음이 같은 값으로 센다. 나란히 고친 사람은 다시 묻는다', async () => {
  assert.equal((await sum()).v, 3800000)
  await denied(S.gather.edit(P.other, view, { case: cases.a, column: '2', value: 1, was: '1000000' }), 'not_found')
  await S.gather.edit(P.sales, view, { case: cases.a, column: '2', value: '1,200,000', was: '1000000' })
  conn = await DB.home()
  await assert.rejects(S.gather.edit(P.boss, view, { case: cases.a, column: '2', value: 1300000, was: '1000000' }), (e) => (assert.equal(e.code, 'changed'), assert.equal(e.clash[0].now, '1200000'), true))
  await denied(S.gather.edit(P.boss, view, { case: cases.a, column: '3', value: 1, was: '2400000' }), 'column'); await denied(S.gather.edit(P.boss, view, { case: cases.a, column: '2', value: '별도 협의', was: '1200000' }), 'value')
  const x = await open(); assert.equal(row(x, cases.a).cells[2].v, '1200000'); assert.equal(row(x, cases.a).cells[2].fixed, true); assert.equal(row(x, cases.a).cells[3].v, '2400000', '계산한 열은 따라 바뀐다')
  const s = await sum(); assert.equal(s.v, 4000000); assert.match(s.r.from, /고친 값으로 셌어요/)
  assert.deepEqual(await grown(), [{ state: 'fixed', case_id: cases.a, key: 'amount', value: '1200000' }]); assert.equal((await sql('select count(*)::int as n from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname=$1 and c.relkind=$2', [conn.schema_name, 'r']))[0].n, 0)
  const h = await S.gather.history(P.sales, view, { case: cases.a, column: '2' }); assert.deepEqual(h.list.map((y) => [y.who, y.from, y.to]), [['윤서아', '1000000', '1200000']])
  await S.gather.undo(P.sales, view, { case: cases.a, column: '2', seq: h.undo }); assert.equal((await sum()).v, 3800000)
  await S.gather.edit(P.sales, view, { case: cases.a, column: '2', value: 1200000, was: '1000000' }); await S.gather.edit(P.sales, view, { case: cases.a, column: '2', value: 1250000, was: '1200000' })
  await S.gather.undo(P.sales, view, { case: cases.a, column: '2', seq: (await S.gather.history(P.sales, view, { case: cases.a, column: '2' })).undo }); assert.equal((await sum()).v, 4000000)
})
t('고친 뒤 단계가 다른 값을 내면 둘이 함께 보이고, 고르기 전에는 고친 값으로 센다', async () => {
  await W.step(cases.a, D.sales, 'quote', { amount: 1500000, currency: 'KRW' }, { by: P.sales, startedAgo: 0.02, endedAgo: 0.01 })
  let x = row(await open(), cases.a).cells[2]; assert.equal(x.v, '1200000'); assert.equal(x.step.v, '1500000')
  const s = await sum(); assert.equal(s.v, 4000000); assert.match(s.r.notes.join(' '), /다른 건이 1건/)
  await S.gather.settle(P.sales, view, { case: cases.a, column: '2', take: 'mine' }); x = row(await open(), cases.a).cells[2]; assert.equal(x.step, undefined); assert.equal(x.v, '1200000')
})
t('관리하는 사람이 지우면 원본의 옛 값이 대신 나오지 않고, 기록과 사본의 값도 빈다. 그 뒤에 낸 새 값은 받는다', async () => {
  await S.gather.edit(P.sales, view, { case: cases.b, column: '1', value: '비밀 이름', was: '나래 교체' }); await CH.daily(conn, { now: true })
  await denied(S.gather.erase(P.other, view, { case: cases.b, column: '1' }), 'forbidden')
  const r = await S.gather.erase(P.sales, view, { case: cases.b, column: '1' }); assert.equal(r.copies, 1); assert.match(r.left.join(), /단계에서 만든 자료/)
  const cell = row(await open(), cases.b).cells[1]; assert.equal(cell.v, null); assert.equal(cell.erased, true)
  assert.ok(!JSON.stringify(await sql(`select old, new from $sys.log where table_id='@values'`)).includes('비밀 이름'))
  for (const b of await sql(`select copy from $sys.backups where table_id='@values'`)) assert.ok(!JSON.stringify(await sql(`select * from $sys."${b.copy}"`)).includes('비밀 이름'))
  const list = await S.stats.run(P.boss, null, { table: 'cases', list: [{ column: f('lead', 'subject') }], where: [of()] }); assert.ok(!JSON.stringify(list.list).includes('나래')); assert.equal(list.out.n, 1)
  await W.step(cases.b, D.sales, 'lead', { subject: '나래 새 이름' }, { by: P.sales, startedAgo: 0.001, endedAgo: -0.001 }); assert.equal(row(await open(), cases.b).cells[1].v, '나래 새 이름')
})
t('회사 테이블로 올리면 앞뒤의 값이 같고 고친 값은 사람이 고친 것으로 간다', async () => {
  await W.step(cases.b, D.sales, 'lead', { subject: '나래 교체' }, { by: P.sales, startedAgo: 7, endedAgo: 6 })
  await denied(S.gather.raise(P.other, view, {}), 'forbidden')
  const before = (await sum()).v, pre = await S.gather.raisePreview(P.sales, view, { see: 'team' }); assert.equal(pre.rows, 4); assert.equal(pre.left.length, 1); assert.deepEqual(pre.columns.map((c) => c.label), ['건 이름', '건명', '예상 금액'])
  const r = await S.gather.raise(P.sales, view, { see: 'team' }); on.table = r.table
  assert.equal((await sum()).v, before, '행이 채워지기 전에도 같다')
  const [p] = await q('select id from pro_sor_processes where tenant_id=$1', [config.tenantId]); on.proc = p.id; await OB.drain(p.id)
  const amount = (await S.model(P.boss)).places[0].tables[0].columns.find((c) => c.label === '예상 금액'); on.amount = amount.id
  assert.equal((await sum()).v, before); assert.equal((await sum(P.boss, { table: on.table, measures: [{ op: 'sum', column: amount.id }] })).v, before)
  assert.deepEqual((await grown()).filter((x) => x.state === 'fixed'), [], '고친 값이 두 곳에 있지 않다')
  await denied(open(), 'raised'); assert.equal((await S.gather.list(P.sales)).list.length, 0)
  on.rows = Object.fromEntries((await sql('select case_id, row_id::text as id from $sys.cases where table_id=$1', [on.table])).map((x) => [x.case_id, x.id]))
  const h = await S.rows.history(P.sales, null, on.table, on.rows[cases.a]); assert.ok(h.list.some((y) => y.via === 'hand' && y.who === '윤서아' && y.cells.some((c) => c.to === '1200000' || Number(c.to) === 1200000)))
})
t('손으로 더한 행이 있으면 되돌리지 않고, 행을 지운 뒤 되돌리면 그 행은 계속 나오지 않으며 합이 같다', async () => {
  const [c] = await q('select raised_change as id from pro_sor_queries where id=$1', [view]); on.change = c.id
  const hand = (await S.rows.add(P.boss, null, on.table, { vals: { [on.amount]: 7 } })).id
  await assert.rejects(S.undo(P.boss, on.change, { dry: true }), /직접 더한 행이 1개 있어/); assert.equal((await sql(`select count(*)::int as n from $co."${(await S.model(P.boss)).places[0].tables[0].name}"`))[0].n, 5)
  await S.rows.remove(P.boss, null, on.table, hand)
  await S.rows.edit(P.boss, null, on.table, on.rows[cases.c], { vals: { [on.amount]: 1200000 }, was: {} }); await S.rows.remove(P.boss, null, on.table, on.rows[cases.c])
  await S.rows.erase(P.boss, null, on.table, on.rows[cases.d], { columns: [on.amount] })
  const before = await sum(); assert.equal(before.out, 2)
  const dry = await S.undo(P.boss, on.change, { dry: true }); assert.match(dry.notes.join(), /지운 행 1개는 계속 나오지 않아요/)
  await S.undo(P.boss, on.change, { token: dry.token })
  const x = await open(); assert.equal(x.total, 3); assert.equal(x.taken, 1); assert.equal(row(x, cases.a).cells[2].v, '1200000'); assert.equal(row(x, cases.d).cells[2].erased, true)
  const after = await sum(); assert.deepEqual([after.v, after.out], [before.v, 2]); assert.equal((await sum(P.boss, COUNT)).v, 4)
  await W.step(cases.c, D.sales, 'quote', { amount: 990000, currency: 'KRW' }, { by: P.sales, startedAgo: 0.002, endedAgo: 0 }); assert.equal((await open()).total, 3); assert.equal((await sum()).v, before.v)
  assert.equal((await S.model(P.boss)).places[0].tables.length, 0); assert.equal((await S.changes(P.boss)).find((y) => y.id === on.change).state, 'undone')
})
t('뺀 행이 있는 표를 다시 올려도 그 행은 만들어지지 않고 묻지도 않는다. 지운 값도 채워지지 않는다', async () => {
  const r = await S.gather.raise(P.sales, view, { see: 'team' }); await OB.drain(on.proc)
  const pairs = await sql('select case_id from $sys.cases where table_id=$1', [r.table]); assert.equal(pairs.length, 3); assert.ok(!pairs.some((y) => y.case_id === cases.c)); assert.deepEqual(await S.issues.list(P.boss), [])
  const T = (await S.model(P.boss)).places[0].tables[0], rows = (await S.rows.list(P.boss, null, T.id)).rows, amount = T.columns.find((c) => c.label === '예상 금액').id, id = (await sql('select row_id::text as id from $sys.cases where case_id=$1', [cases.d]))[0].id
  assert.equal(rows.find((y) => y.id === id).vals[amount], null); assert.equal((await sum()).out, 2)
  const [c] = await q('select raised_change as id from pro_sor_queries where id=$1', [view]); await S.undo(P.boss, c.id, { token: (await S.undo(P.boss, c.id, { dry: true })).token })
  assert.equal(row(await open(), cases.d).cells[2].erased, true)
})
t('뺀 행을 다시 넣으면 지우기 전에 고친 값까지 돌아온다', async () => {
  const l = (await S.gather.taken(P.sales, view)).list; assert.equal(l.length, 1); assert.equal(l[0].case, cases.c); assert.equal(l[0].newer, true); assert.equal((await S.gather.taken(P.other, view)).list.length, 0)
  await denied(S.gather.back(P.other, view, cases.c), 'forbidden'); await S.gather.back(P.sales, view, cases.c)
  const x = await open(); assert.equal(x.total, 4); assert.equal(row(x, cases.c).cells[2].v, '1200000')
})
t('버린 건은 빠지고, 영영 지워진 건의 고친 값과 이력은 하루 안에 빈다', async () => {
  await W.close(cases.c, { cancelled: true }); assert.equal((await open()).total, 3)
  await G.sweep(conn); assert.ok((await grown()).some((y) => y.case_id === cases.c), '버리기만 한 건의 것은 남는다')
  await q('delete from todolist where proc_inst_id=$1', [cases.c]); await q('delete from bpm_proc_inst where proc_inst_id=$1', [cases.c]); await G.sweep(conn)
  assert.ok(!(await grown()).some((y) => y.case_id === cases.c)); assert.ok(!JSON.stringify(await sql(`select old, new from $sys.log where table_id='@values' and (old->>'case_id' = $1 or new->>'case_id' = $1)`, [cases.c])).includes('1200000'))
})
t('고친 값이 있으면 집을 옮기지 못하고, 자료 계정은 보조 테이블에 바로 쓰지 못한다', async () => {
  await assert.rejects(DB.tx(conn, {}, (c) => c.query(`insert into "${conn.schema_name}_sys".grown_values (state, proc, case_id) values ('fixed', 'x', 'y')`)), (e) => (assert.equal(e.code, '42501'), true))
  assert.equal(await G.any(conn), true)
})
t('다른 회사에서는 모아 보는 테이블과 출처, 읽은 물음에 닿지 못한다', async () => {
  const { withTenant } = await import('../lib/tenant.js'), asked = (await q('insert into pro_sor_questions (tenant_id, user_id, said) values ($1,$2,$3) returning id::text as id', [config.tenantId, P.boss.id, '다른 회사에서 볼 물음']))[0].id
  await q('insert into tenants (id) values ($1) on conflict do nothing', [OTHER])
  try {
    const out = await withTenant(OTHER, async () => { const x = []; for (const f of [() => S.gather.rows(P.boss, view), () => S.gather.edit(P.boss, view, { case: cases.a, column: '1', value: '1' }), () => S.gather.erase(P.boss, view, { case: cases.a, column: '1' }), () => S.gather.raise(P.boss, view, {}), () => S.source.of(P.boss, on.table), () => S.putback.back(P.boss, on.table, cases.a), () => S.reading.redo(P.boss, asked)]) x.push(await f().then(() => 'open', (e) => e.status)); return x })
    assert.ok(out.every((s) => s === 404 || s === 403), JSON.stringify(out))
  } finally { await q('delete from tenants where id=$1', [OTHER]).catch(() => {}) }
})
t('표를 치우면 만든 사람과 관리자만 되살릴 수 있고, 고친 값은 남는다', async () => {
  await assert.rejects(S.saved.putAway(P.other, view)); await S.saved.putAway(P.sales, view); assert.equal((await S.gather.list(P.sales)).away.length, 1); await assert.rejects(open()); assert.ok((await sum()).v > 0)
  await S.saved.bring(P.sales, view); assert.equal((await open()).total, 3)
})
