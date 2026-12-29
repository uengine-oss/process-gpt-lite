// 묻는 길(change data-grows-from-questions 묶음 1, DG-03 · 06 · 08 · 11 · 18 · 19 · 21)을 실제 DB 로: 모자란 것은 원본에서 채우고, 사람이 뺀 것과 고친 것은 지키고,
// 볼 수 없는 건은 세지도 말하지도 않으며, 모델은 계획만 낸다. 이 시험만의 회사를 만들고 만든 것만 지운다.
import test from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import express from 'express'
import * as F from './fixtures/sor.mjs'

await F.env({ PRO_SOR_PRIVATE_HOSTS: '1' })
const S = await import('../lib/sor/index.js'), OB = await import('../lib/sor/outbox.js'), DB = await import('../lib/sor/db.js'), O = await import('../lib/sor/origin.js'), TURNS = await import('../lib/sor/turns.js')
const { q, pool } = await import('../lib/supa.js'), { config } = await import('../config.js')
const [{ ok }] = await q(`select to_regclass('public.pro_sor_questions') is not null as ok`).catch(() => [{ ok: false }])
const skip = ok ? false : '묻는 길의 표가 없는 DB(101 을 돌리지 않음)', t = (name, fn) => test(name, { skip }, fn)
const W = ok ? await F.world() : null, P = {}, D = {}, on = {}
let conn
if (ok) {
  P.boss = W.admin; P.sales = await W.person('윤서아', 'sales'); P.other = await W.person('문하준', 'other'); P.guest = await W.person('조은별', 'guest', { member: false })
  D.sales = await W.define('sales', { owner: P.sales.id }); D.customer = await W.define('customer', { owner: P.sales.id })
}
test.after(async () => { if (ok) { await W.clean(); if (conn) await DB.forgetPool(conn.id) } await pool.end() })
const lead = async (amount, { by = P.sales, subject = '증설', currency = 'KRW', quote = true, name = subject, ...more } = {}) => { const i = await W.start(D.sales, { people: [by], name }); if (subject !== null) await W.step(i, D.sales, 'lead', { subject }, { by, startedAgo: 9, endedAgo: 8 }); if (quote) await W.step(i, D.sales, 'quote', { amount, currency }, { by, ...more }); return i }
const f = (step, key, flow = 'sales') => `@def/${D[flow]}/${step}/${key}`, of = (flow = 'sales') => ({ column: 'process', op: 'is', value: `@def/${D[flow]}` })
const SUM = (extra = {}) => ({ table: 'cases', measures: [{ op: 'sum', column: f('quote', 'amount') }], where: [of()], ...extra }), COUNT = { table: 'cases', measures: [{ op: 'count' }], where: [of()] }, TABLE = { table: 't-lead', measures: [{ op: 'sum', column: 'l-amount' }] }
const run = (who, plan, c = null) => S.stats.run(who, c, plan), total = (r) => (r.rows.length ? r.rows.map((x) => Number(x.values[0] || 0)).reduce((a, b) => a + b, 0) : 0)
const sql = (text, params = []) => pool.query(text.replaceAll('$co', `"${conn.schema_name}"`).replaceAll('$sys', `"${conn.schema_name}_sys"`), params).then((r) => r.rows)
const rowOf = async (inst, table = 't-lead') => (await sql('select row_id::text as id from $sys.cases where case_id=$1 and table_id=$2', [inst, table]))[0]?.id
const cases = {}

t('자료를 쌓지 않는 회사: 상태와 적힌 값을 원본에서 바로 세고, 묻는 것만으로 집도 테이블도 생기지 않는다', async () => {
  cases.a = await lead('1,200,000'); cases.b = await lead(800000); cases.c = await lead(null, { quote: false }); cases.d = await lead('별도 협의')
  const now = await run(P.boss, { table: 'steps', measures: [{ op: 'count' }], group: [{ column: 'step' }], where: [of(), { column: 'state', op: 'is', value: 'now' }] })
  assert.equal(now.source, 'state'); assert.equal(now.cases, 4); assert.equal(now.from, '지금 확인한 건의 정보로 셌어요.'); assert.equal(now.connection, null)
  const r = await run(P.boss, SUM())
  assert.equal(total(r), 2000000); assert.equal(r.source, 'step'); assert.equal(r.whole, false); assert.equal(r.first, '4건 가운데 3건만으로 셌어요.'); assert.match(r.notes.join(' '), /1건은 아직 값을 적는 단계에 이르지 않아 값이 없어요/); assert.match(r.notes.join(' '), /계산에 쓸 수 없는 값이 적힌 1건은 빼고 셌어요/)
  const said = async (_, body) => (JSON.parse(body).tables.length ? {} : { plan: SUM() })
  assert.equal(total((await S.ask(P.boss, { text: '견적 금액을 모두 더하면?' }, { chatFn: said })).result), 2000000)
  assert.equal((await S.talk.talk(P.boss, { text: '견적 금액 합' }, { chatFn: async (sys, body) => (sys.includes('"kind":"change"') ? { kind: 'query' } : said(sys, body)) })).kind, 'query')
  assert.equal((await q('select count(*)::int as n from pro_sor_connections where tenant_id=$1', [config.tenantId]))[0].n, 0)
})
t('지금 단계 · 들어온 때는 보드의 규칙과 같다: 나란한 단계, 정의에 없는 단계, 밀린 상태', async () => {
  const { instanceStages, enteredAt, columnsOf } = await import('../lib/boards/rules.js'), { getDefinition } = await import('../lib/processes.js')
  const id = await W.define('sales', { id: `sor_par_${W.stamp}`, name: '나란히(가상)' }), at = async (acts, todos) => { const i = await W.start(id, { people: [P.sales] }); await q('update bpm_proc_inst set current_activity_ids=$2 where proc_inst_id=$1', [i, acts]); for (const [step, status, ago] of todos) await W.step(i, id, step, null, { by: P.sales, status, startedAgo: ago }); return i }
  await at(['lead', 'quote'], [['lead', 'IN_PROGRESS', 30], ['quote', 'PENDING', 50]]); await at([], [['lead', 'DONE', 9], ['quote', 'IN_PROGRESS', 7]]); await at(['지운 단계'], []); await at([], []); await at(['quote'], [['quote', 'DONE', 40], ['quote', 'IN_PROGRESS', 3]]); const over = await at(['quote'], []); await W.close(over)
  const cols = columnsOf(await getDefinition(id)), insts = await q('select proc_inst_id, status, current_activity_ids, updated_at, start_date from bpm_proc_inst where proc_def_id=$1', [id]), todos = await q('select proc_inst_id, activity_id, status, start_date, updated_at from todolist where proc_def_id=$1', [id])
  const want = insts.flatMap((i) => { const mine = todos.filter((x) => x.proc_inst_id === i.proc_inst_id), s = instanceStages(cols, i, mine); return s.closed ? [] : s.stages.map((k) => `${i.proc_inst_id} ${k} ${mine.some((x) => x.activity_id === k) ? Math.round((Date.now() - enteredAt(mine, k, i)) / 3600_000) : 0}`) }).sort()
  const s = O.start(P.boss), cat = await O.catalog(P.boss, { need: `@def/${id}` }), col = (k) => ({ key: k, column: cat.tables[1].columns.find((c) => c.id === k) })
  const { rows } = await pool.query(`select x.* from ${O.relation(s, { procs: cat.procs.filter((p) => p.key === id), uses: [col('step'), col('stayed_days')], rows: 'now' })} x`, s.params)
  const engine = (await q('select extract(epoch from (now() at time zone $1 - now() at time zone $2))::int as s', ['Asia/Seoul', 'UTC']))[0].s
  assert.equal(engine, 32400); assert.deepEqual(rows.map((r) => `${r.id} ${r.step.split('/').at(-1)} ${Math.round(Number(r.stayed_days) * 24)}`).sort().map((x) => x.replace(/ \d+$/, '')), want.map((x) => x.replace(/ -?\d+$/, '')))
  const hours = Object.fromEntries(rows.map((r) => [`${r.id} ${r.step.split('/').at(-1)}`, Math.round(Number(r.stayed_days) * 24)])); assert.deepEqual(Object.values(hours).filter((h) => h > 0).sort((a, b) => a - b), [3, 7, 30, 50])
  await q('delete from todolist where proc_def_id=$1', [id]); await q('delete from bpm_proc_inst where proc_def_id=$1', [id]); await q('delete from proc_def where id=$1', [id])
})
t('테이블이 덜 찼으면 원본에서 채워 센다. 사람이 고친 값은 고친 대로다', async () => {
  for (const k of ['customer', 'sales']) { await S.installPack(D[k], F.PACKS[k]); const p = await S.propose(P.boss, { kind: 'def', key: D[k] }); on[k] = await S.confirm(P.boss, { kind: 'def', key: D[k], ...p }) }
  conn = await DB.home()
  // (nothing has come in yet)
  assert.equal((await sql('select count(*)::int as n from $co.leads'))[0].n, 0)
  const empty = await run(P.boss, TABLE); assert.equal(total(empty), 2000000); assert.equal(empty.source, 'table'); assert.equal(empty.first, '4건 가운데 3건만으로 셌어요.')
  await OB.drain(on.sales.id)
  const full = await run(P.boss, TABLE); assert.equal(total(full), 2000000); assert.equal(full.whole, false, '넣을 수 없는 금액이 「확인할 것」에 있다')
  const told = []; await S.talk.talk(P.boss, { text: '견적 금액 합' }, { chatFn: async (_, body) => { told.push(body); return { kind: 'say', say: '네' } } }); assert.ok(told[0].includes('영업 리드')); assert.ok(!/증설|별도 협의|1200000/.test(told.join()), '「말로 하기」도 값을 모델에게 주지 않는다')
  await S.rows.edit(P.boss, null, 't-lead', await rowOf(cases.b), { vals: { 'l-amount': 500000 }, was: {} })
  for (const plan of [TABLE, SUM()]) assert.equal(total(await run(P.boss, plan)), 1700000)
  // a step that has just ended is in the answer before it is in the table
  cases.e = await lead(100000); for (const plan of [TABLE, SUM()]) assert.equal(total(await run(P.boss, plan)), 1800000); assert.equal(await rowOf(cases.e), undefined)
  assert.equal(total(await run(P.boss, { ...TABLE, where: [{ column: 'l-amount', op: 'lt', value: 200000 }] })), 100000); const l = await run(P.boss, { table: 't-lead', list: [{ column: 'l-subject' }, { column: 'l-amount' }], where: [{ column: 'l-amount', op: 'lt', value: 200000 }] })
  assert.deepEqual(l.list.rows, [{ url: `/routines/${encodeURIComponent(cases.e)}/work`, cells: ['증설', '100000'], units: [null, '원'] }]); await OB.drain(on.sales.id)
  assert.equal(total(await run(P.boss, TABLE)), 1800000)
})
t('값이 둘이면 답할 때까지, 「그대로 두기」 뒤에도 테이블의 값이다', async () => {
  const [{ id }] = await q(`select id::text as id from todolist where proc_inst_id=$1 and activity_id='quote'`, [cases.b])
  await S.rows.edit(P.boss, null, 't-lead', await rowOf(cases.b), { vals: { 'l-amount': 520000 }, was: {} })
  await q(`update todolist set output=$2, updated_at=now() where id::text=$1`, [id, JSON.stringify({ [`${D.sales}_quote_form`]: { amount: 900000, currency: 'KRW' } })]); await OB.drain(on.sales.id, { deep: true })
  const two = (await S.issues.list(P.boss)).find((x) => x.kind === 'two' && x.case === cases.b); assert.ok(two)
  for (const plan of [TABLE, SUM()]) { const r = await run(P.boss, plan); assert.equal(total(r), 1820000); assert.match(r.notes.join(' '), /다른 건이 1건 있어요/) }
  await S.issues.answer(P.boss, two.id, { take: 'keep' })
  for (const plan of [TABLE, SUM()]) { const r = await run(P.boss, plan); assert.equal(total(r), 1820000); assert.equal(r.out, null); assert.ok(!/다른 것이/.test(r.notes.join(' '))) }
})
t('사람이 뺀 것: 닫은 값 · 지운 행 · 지운 값은 원본에서 되찾지 않고 따로 적는다. 뒤에 다시 낸 값은 쓴다', async () => {
  await S.issues.answer(P.boss, (await S.issues.list(P.boss)).find((x) => x.kind === 'bad' && x.case === cases.d).id, { take: 'keep' })
  for (const plan of [TABLE, SUM()]) { const r = await run(P.boss, plan); assert.equal(r.whole, true); assert.equal(r.first, null); assert.equal(r.out.n, 1); assert.deepEqual(r.out.cases.map((c) => c.url), [`/routines/${encodeURIComponent(cases.d)}/work`]) }
  await S.rows.remove(P.boss, null, 't-lead', await rowOf(cases.e))
  for (const plan of [TABLE, SUM()]) { const r = await run(P.boss, plan); assert.equal(total(r), 1720000); assert.equal(r.out.n, 2) }
  assert.equal(total(await run(P.boss, COUNT)), 5, '건 수를 물으면 뺀 건도 건이다')
  // the row stays out even when the step is done again
  await W.step(cases.e, D.sales, 'quote', { amount: 7, currency: 'KRW' }, { by: P.sales, startedAgo: 0.01, endedAgo: 0 }); await OB.drain(on.sales.id); assert.equal(total(await run(P.boss, SUM())), 1720000)
  // a contact erased: not from the step either, by anybody, until the step says a new one
  const c = await W.run(D.customer, 'register', { name: '가나정밀', grade: 'normal', contact: '010-0000-1234' }, { by: P.sales }); await OB.drain(on.customer.id); const LIST = { table: 'cases', list: [{ column: 'name' }, { column: f('register', 'contact', 'customer') }], where: [of('customer')] }
  assert.ok(JSON.stringify(await run(P.boss, LIST)).includes('010-0000-1234'))
  await S.rows.erase(P.boss, null, 't-customer', await rowOf(c, 't-customer'), { columns: ['c-contact'] })
  for (const who of [P.boss, P.sales]) { const r = await run(who, LIST); assert.ok(!JSON.stringify(r).includes('010-')); assert.equal(r.out.n, 1) }
  await W.step(c, D.customer, 'register', { name: '가나정밀', grade: 'normal', contact: '010-0000-5678' }, { by: P.sales, startedAgo: 0.01, endedAgo: 0 })
  const again = JSON.stringify(await run(P.boss, LIST)); assert.ok(again.includes('010-0000-5678')); assert.ok(!again.includes('1234')); cases.customer = c
})
t('버린 건과 버린 건만의 행은 세지 않고, 손으로 더한 행은 따로 말한다', async () => {
  await W.close(cases.a, { cancelled: true }); for (const plan of [TABLE, SUM()]) assert.equal(total(await run(P.boss, plan)), 520000)
  await W.close(cases.a, { cancelled: false }); await q(`update bpm_proc_inst set is_deleted=false where proc_inst_id=$1`, [cases.a]); assert.equal(total(await run(P.boss, TABLE)), 1720000)
  await S.rows.add(P.boss, null, 't-lead', { vals: { 'l-subject': '손으로', 'l-amount': 30000, 'l-currency': 'KRW' } })
  const r = await run(P.boss, TABLE); assert.equal(total(r), 1750000); assert.match(r.notes.join(' '), /1행은 건 없이 사람이 직접 넣은 자료예요/); assert.equal(total(await run(P.boss, SUM())), 1720000)
})
t('한 번에 보는 건의 상한을 넘으면 최근 것만 세고 그렇다고 말한다: 넘은 건의 고친 값을 옛 값으로 세지 않는다', async () => {
  const C = await import('../lib/sor/coverage.js'), was = C.LIMITS.cases, all = await run(P.boss, SUM()), list = { table: 'cases', list: [{ column: 'name' }, { column: f('quote', 'amount') }], where: [of()], order: { by: 0 } }, before = (await run(P.boss, list)).list, every = total(await run(P.boss, COUNT))
  C.LIMITS.cases = 1
  try {
    const r = await run(P.boss, SUM()), l = (await run(P.boss, list)).list; assert.equal(r.whole, false); assert.match(r.first, new RegExp(`^${every}건 가운데 최근 \\d+건만으로 셌어요`)); assert.ok(l.total < before.total && l.total <= 1, String(l.total))
    for (const x of l.rows) assert.ok(before.rows.some((y) => y.url === x.url && y.cells[1] === x.cells[1])); assert.ok(total(r) < total(all)); assert.equal((await run(P.boss, COUNT)).first, null, '적힌 값을 쓰지 않는 물음은 모두 센다')
    const tab = await run(P.boss, TABLE); assert.equal(tab.whole, false); assert.match(tab.first, new RegExp(`^${every}건 가운데 최근 \\d+건만으로 셌어요`))
  } finally { C.LIMITS.cases = was }
  assert.deepEqual((await run(P.boss, SUM())).rows, all.rows)
})
t('볼 수 없는 건은 세지도 말하지도 않는다. 모두가 보는 테이블에서 모자라면 그럴 수 있다고만 말한다', async () => {
  const mine = await lead(50000, { by: P.other, name: '내 건' }); await OB.drain(on.sales.id)
  const c = await run(P.other, COUNT); assert.equal(total(c), 1); assert.ok(c.notes.includes('내가 볼 수 있는 건만 셌어요.')); assert.ok(!JSON.stringify(c).includes(cases.a)); assert.equal(total(await run(P.other, SUM())), 50000)
  assert.equal(total(await run(P.other, TABLE)), 1800000, '모두가 보는 테이블의 행')
  // (somebody else's step that has just ended is waited for, a moment: it comes in while the question is open — or it is said that some may be missing)
  cases.f = await lead(40000, { name: '남의 새 건', startedAgo: 0.01, endedAgo: 0 })
  const soon = S.stats.SOON.ms; S.stats.SOON.ms = 700; const r = await run(P.other, TABLE); S.stats.SOON.ms = soon; assert.ok(r.waited_ms >= 700); assert.equal(total(r), 1800000); assert.equal(r.whole, null); assert.equal(r.first, '끝난 일의 값이 아직 자료에 들어오지 않았을 수 있어요.'); assert.ok(!JSON.stringify(r).includes(cases.f)); assert.equal(total(await run(P.boss, TABLE)), 1840000)
  const from = Date.now(), open = run(P.other, TABLE); await new Promise((r) => setTimeout(r, 300)); await OB.drain(on.sales.id); const came = await open; assert.equal(total(came), 1840000); assert.equal(came.whole, true); assert.ok(Date.now() - from < soon)
  // the table shut to them: what their own case's step says
  await S.rows.edit(P.boss, null, 't-lead', await rowOf(mine), { vals: { 'l-amount': 55000 }, was: {} }); assert.equal(total(await run(P.other, SUM())), 55000)
  await S.apply(P.boss, { ops: [{ op: 'set_table', table: 't-lead', see: 'managers' }] })
  const shut = await run(P.other, SUM()); assert.equal(total(shut), 50000); assert.equal(shut.from, '단계에 적힌 값으로 셌어요.'); assert.ok(!/테이블/.test(JSON.stringify([shut.from, shut.notes, shut.explain])))
  await assert.rejects(run(P.other, TABLE), (e) => e.status === 422 && !/리드/.test(e.message)); await S.apply(P.boss, { ops: [{ op: 'set_table', table: 't-lead', see: 'case' }] })
  const own = await run(P.other, TABLE); assert.equal(total(own), 55000); assert.ok(own.notes.includes('내가 함께한 건만 셌어요. 다른 사람이 물으면 숫자가 다를 수 있어요.')); assert.equal(own.first, null); await S.apply(P.boss, { ops: [{ op: 'set_table', table: 't-lead', see: 'team' }] })
  await assert.rejects(run(P.guest, COUNT), (e) => e.status === 404); await assert.rejects(S.ask(P.guest, { text: '몇 건이야' }), (e) => e.status === 404)
})
t('할 때마다 한 줄인 테이블: 마지막에 한 것의 줄에서 고친 값을 쓰고, 지운 값과 지운 줄은 되살리지 않는다', async () => {
  D.incident = await W.define('incident', { owner: P.sales.id, forms: { ...F.FORMS, fix: [...F.FORMS.fix, { key: 'cost', text: '든 돈', type: 'number' }] } })
  await S.installPack(D.incident, { ops: [{ op: 'add_table', id: 't-visit', name: 'visits', label: '방문', see: 'team', title: 'v-cause', columns: [{ id: 'v-cost', name: 'cost', label: '든 돈', kind: 'number' }, { id: 'v-done', name: 'done_at', label: '한 날', kind: 'date' }, { id: 'v-cause', name: 'cause', label: '원인', kind: 'longtext' }] }],
    links: [{ step: 'fix', source: 'cost', table: 't-visit', column: 'v-cost' }, { step: 'fix', source: 'done_at', table: 't-visit', column: 'v-done' }, { step: 'fix', source: 'cause', table: 't-visit', column: 'v-cause' }], tables: { 't-visit': { rows: 'step' } }, owns: ['t-visit'], queries: [] })
  const p = await S.propose(P.boss, { kind: 'def', key: D.incident }); on.incident = await S.confirm(P.boss, { kind: 'def', key: D.incident, ...p })
  const i = await W.start(D.incident, { people: [P.sales], name: '두 번 간 건' }), fix = async (cause, startedAgo, cost = 10) => { const todo = await W.step(i, D.incident, 'fix', { done_at: '2026-03-0' + startedAgo, cause, cost }, { by: P.sales, startedAgo, endedAgo: startedAgo - 0.5 }); await OB.drain(on.incident.id); return (await sql('select row_id::text as id from $sys.cases where case_id=$1 and slot=$2', [i, todo]))[0]?.id }
  const plan = { table: 'cases', list: [{ column: 'name' }, { column: f('fix', 'cause', 'incident') }], where: [of('incident')] }, now = async () => { const r = await run(P.boss, plan); return r.list.rows[0]?.cells[1] ?? null }
  const one = await fix('첫 원인', 5), two = await fix('둘째 원인', 4); assert.ok(one && two && one !== two); assert.equal(await now(), '둘째 원인')
  await S.rows.edit(P.boss, null, 't-visit', one, { vals: { 'v-cause': '첫 줄만 고침' }, was: {} }); assert.equal(await now(), '둘째 원인')
  await S.rows.edit(P.boss, null, 't-visit', two, { vals: { 'v-cause': '고친 원인' }, was: {} }); assert.equal(await now(), '고친 원인')
  await S.rows.erase(P.boss, null, 't-visit', two, { columns: ['v-cause'] }); const gone = await run(P.boss, plan); assert.ok(!/원인"|둘째/.test(JSON.stringify(gone.list.rows))); assert.equal(gone.out.n, 1)
  const three = await fix('셋째 원인', 3); assert.equal(await now(), '셋째 원인'); await S.rows.remove(P.boss, null, 't-visit', three); assert.equal(await now(), null); assert.equal((await run(P.boss, plan)).out.n, 1)
  // the rows themselves: a value that couldn't be put in is short, until it is closed
  const cost = { table: 't-visit', measures: [{ op: 'sum', column: 'v-cost' }] }, r = await run(P.boss, cost); assert.equal(total(r), 20); assert.equal(r.whole, true)
  await fix('넷째', 2, '별도 협의'); const short = await run(P.boss, cost); assert.equal(total(short), 20); assert.equal(short.whole, false); assert.equal(short.first, '3건 가운데 2건만으로 셌어요.')
  await S.issues.answer(P.boss, (await S.issues.list(P.boss)).find((x) => x.kind === 'bad' && x.case === i).id, { take: 'keep' }); const shut = await run(P.boss, cost); assert.equal(shut.whole, true); assert.equal(shut.out.n, 1)
  // a row that waits for a cell that must be filled is short too, though a later hand-in has its own row
  await S.apply(P.boss, { ops: [{ op: 'set_required', table: 't-visit', column: 'v-done', required: true }] })
  const n = total(await run(P.boss, { table: 't-visit', measures: [{ op: 'count' }] })), todo = await W.step(i, D.incident, 'fix', { cause: '날짜 없음', cost: 5 }, { by: P.sales, startedAgo: 1.5, endedAgo: 1.2 }); await OB.drain(on.incident.id); assert.equal((await sql('select 1 from $sys.cases where case_id=$1 and slot=$2', [i, todo])).length, 0)
  assert.ok(await fix('여섯째', 1)); const early = await run(P.boss, { table: 't-visit', measures: [{ op: 'count' }] }); assert.equal(total(early), n + 1); assert.equal(early.whole, false); assert.equal(early.first, `${n + 2}건 가운데 ${n + 1}건만으로 셌어요.`)
  await S.issues.answer(P.boss, (await S.issues.list(P.boss)).find((x) => x.kind === 'need' && x.case === i).id, { take: 'keep' }); assert.equal((await run(P.boss, { table: 't-visit', measures: [{ op: 'count' }] })).whole, true)
})
t('목록의 금액에는 줄마다 통화가 붙는다. 하나로 거르면 열의 단위다', async () => {
  const usd = await lead(700, { by: P.sales, name: '달러 건', currency: 'USD' }), plan = (more = []) => ({ table: 'cases', list: [{ column: 'name' }, { column: f('quote', 'amount'), currency: f('quote', 'currency') }], where: [of(), { column: f('quote', 'amount'), op: 'filled' }, ...more] })
  const r = (await run(P.boss, plan())).list, at = (n) => r.rows.find((x) => x.cells[0] === n); assert.deepEqual([at('달러 건').cells[1], at('달러 건').units[1]], ['700', '달러']); assert.ok(r.rows.filter((x) => x.cells[0] !== '달러 건').every((x) => x.units[1] === '원')); assert.equal(r.columns[1].unit, undefined)
  const won = (await run(P.boss, plan([{ column: f('quote', 'currency'), op: 'is', value: 'KRW' }]))).list; assert.equal(won.columns[1].unit, '원'); assert.equal(won.total, r.total - 1); assert.ok(!won.rows[0].units)
  await q('delete from todolist where proc_inst_id=$1', [usd]); await q('delete from bpm_proc_inst where proc_inst_id=$1', [usd])
})
t('건에서 이어진 테이블의 열로 묶고, 민감한 칸이면 함께한 건만 센다', async () => {
  const id = await rowOf(cases.customer, 't-customer'); await S.rows.edit(P.boss, null, 't-lead', await rowOf(cases.a), { vals: { 'l-customer': id }, was: {} })
  const plan = (column) => ({ ...COUNT, group: [{ path: ['t-lead', 'l-customer'], column }] }), r = await run(P.boss, plan('c-name')); assert.deepEqual(r.rows.find((x) => x.keys[0])?.labels, ['가나정밀'])
  const hid = await run(P.other, plan('c-contact')); assert.equal(total(hid), 1); assert.ok(!JSON.stringify(hid).includes('010-')); assert.ok(hid.notes.includes('내가 함께한 건만 셌어요. 다른 사람이 물으면 숫자가 다를 수 있어요.'))
})
t('보드가 보여 주는 500건을 넘어도 모두 세고, 끝난 지 30일이 지난 건도 세며 그렇다고 말한다', async () => {
  const id = await W.define('sales', { id: `sor_many_${W.stamp}`, name: '많은 건(가상)' }), at = { column: 'process', op: 'is', value: `@def/${id}` }
  await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, tenant_id, status, participants, start_date, end_date, updated_at, current_activity_ids)
    select $1 || '.' || n, '건 ' || n, $1, $2, case when n <= 40 then 'COMPLETED' else 'RUNNING' end::process_status, $3, now() - interval '60 days', case when n <= 40 then now() - interval '45 days' end, now(), case when n <= 40 then '{}' else array['lead'] end from generate_series(1, 620) n`, [id, config.tenantId, [P.sales.id]])
  for (const who of [P.boss, P.sales]) { const r = await run(who, { ...COUNT, where: [at] }); assert.equal(total(r), 620); assert.equal(r.whole, true); assert.match(r.notes.join(' '), /오래된 120건도/, '끝난 지 오래된 40건과, 진행 중인 580건 가운데 보드의 500건 밖') }
  const l = await run(P.boss, { table: 'cases', list: [{ column: 'name' }], where: [at] }); assert.equal(l.list.total, 620); assert.equal(l.list.rows.length, 50); assert.equal(total(await run(P.other, { ...COUNT, where: [at] })), 0)
  await q('delete from bpm_proc_inst where proc_def_id=$1', [id]); await q('delete from proc_def where id=$1', [id])
})
t('자료의 데이터베이스에 닿지 않으면 상태만 답하고, 적힌 값은 답하지 않는다', async () => {
  await q(`update pro_sor_connections set schema_name = schema_name || '_x' where id=$1`, [conn.id])
  try {
    assert.ok(total(await run(P.boss, COUNT)) > 4)
    const a = await S.ask(P.boss, { text: '견적 금액 합' }, { chatFn: async () => ({ plan: SUM() }) }); assert.equal(a.kind, 'say'); assert.match(a.say, /지금은 회사 자료에 연결되지 않아 답하지 못해요/); assert.ok(!a.result)
  } finally { await q('update pro_sor_connections set schema_name=$2 where id=$1', [conn.id, conn.schema_name]) }
})

// ---------- 말 → 계획 ----------
t('모델은 정의만 보고 짧은 이름으로 답한다. 맞지 않으면 까닭을 주고 한 번 더, 그래도 안 되면 숫자 없이 말한다', async () => {
  const seen = [], say = (...list) => async (_, body) => { seen.push(JSON.parse(body)); return list.shift() }
  const at = async (text, ...list) => { seen.length = 0; return S.ask(P.boss, { text }, { chatFn: say(...list) }) }
  let a = await at('영업 기회의 견적 금액 합', { plan: { table: 'cases', measures: [{ op: 'sum', column: '견적금액' }] } }, null)
  assert.ok(seen[1].what_was_wrong); const p = seen[0].processes.find((x) => x.name.startsWith('영업')), amount = p.steps[1].fields.find((x) => x.name === '예상 금액'); assert.ok(amount); assert.ok(!/1,200,000|가나정밀|증설/.test(JSON.stringify(seen))); assert.equal(a.kind, 'say')
  a = await at('영업 기회의 견적 금액 합', { plan: { table: 'cases', measures: [{ op: 'sum', column: amount.id }], where: [{ column: 'process', op: 'is', value: p.id }] } }); assert.equal(a.kind, 'answer'); assert.equal(total(a.result), 1815000); assert.equal(a.plan.table, '@cases'); assert.ok(JSON.stringify(a.plan).includes(f('quote', 'amount')))
  // 읽어야 하는 것 · 읽을 것이 없는 것 · 없는 셈 · 자료 밖의 일
  a = await at('급하다고 적은 건이 몇 건이야', { read: [p.steps[0].fields.find((x) => x.kind === 'text').id] }); assert.equal(a.kind, 'say'); assert.ok(!/\d/.test(a.say)); assert.ok(seen[1].what_was_wrong, '무엇을 읽어 어떻게 셀지 없이는 읽지 않고 다시 묻는다(읽는 길은 data-reading 시험이 본다)')
  a = await at('금액의 중앙값', { read: [amount.id] }, { missing: 'median' }); assert.equal(seen.length, 2); assert.equal(a.kind, 'say'); assert.equal((await q('select missing_op from pro_sor_questions where id=$1', [a.id]))[0].missing_op, 'median')
  a = await at('금액의 중앙값', { read: [amount.id] }, { read: [amount.id] }); assert.equal((await q('select missing_op from pro_sor_questions where id=$1', [a.id]))[0].missing_op, 'other')
  a = await at('경쟁사 매출은?', { none: true }); assert.equal(a.kind, 'say'); assert.ok(!a.result)
  // an answer in none of the five shapes is asked for again (the person did nothing unclear), and a plan without its wrapping is the plan; one cut off gets room once
  a = await at('몇 건이야', { 답: '모르겠다' }, { table: 'cases', measures: [{ op: 'count' }], where: [{ column: 'process', op: 'is', value: p.id }] }); assert.equal(seen.length, 2); assert.match(seen[1].what_was_wrong, /다섯 꼴/); assert.equal(a.kind, 'answer')
  const opts = []; a = await S.ask(P.boss, { text: '몇 건이야' }, { chatFn: async (_, __, o) => { opts.push(o); if (opts.length === 1) throw Object.assign(new Error('cut'), { llm: 'cut' }); return { plan: COUNT } } })
  assert.equal(a.kind, 'answer'); assert.deepEqual(opts.map((o) => o.effort), ['low', 'low']); assert.ok(opts[0].maxTokens < 2048 && opts[1].maxTokens > opts[0].maxTokens && opts[1].timeoutMs <= opts[0].timeoutMs); assert.equal((await q('select model_calls from pro_sor_questions where id=$1', [a.id]))[0].model_calls, 2)
  // the same plan in another wrapping is the same plan: asked once. A unit left out is asked for, and the number comes in the unit the plan says
  const only = [{ column: 'process', op: 'is', value: p.id }], days = { op: 'days', of: [{ column: 'started_at' }, { today: true }] }, one = async (plan) => { const r = await at('물음', { plan: { table: 'cases', where: only, ...plan } }); assert.equal(seen.length, 1); assert.equal(r.kind, 'answer', r.say); return r }
  const want = await one({ measures: [{ op: 'avg', calc: days }] }); assert.equal(want.result.measures[0].unit, '일')
  for (const m of [{ op: 'avg', column: { calc: days } }, { op: 'avg', column: days }]) { const r = await one({ measures: [m] }); assert.deepEqual(r.plan, want.plan); assert.deepEqual(r.result.rows, want.result.rows) }
  assert.deepEqual((await one({ list: ['name', amount.id] })).plan.list, (await one({ list: [{ column: 'name' }, { column: { column: amount.id } }] })).plan.list); assert.deepEqual((await one({ group: ['state'] })).plan.group, [{ column: 'state' }])
  a = await at('평균', { plan: { table: 'cases', measures: [{ op: 'avg', column: { column: amount.id, 뜻: '모름' } }] } }, null); assert.ok(seen.length > 1, '뜻을 모르는 꼴은 풀지 않는다'); assert.equal(a.kind, 'say')
  const cur = p.steps[1].fields.find((x) => x.name === '통화'), band = (leaf) => ({ calc: { op: 'band', of: leaf, edges: [1000000] } })
  if (cur) { a = await one({ measures: [{ op: 'count' }], group: [band({ column: amount.id, currency: cur.id })] }); assert.ok(a.result.groups.some((g) => g.currency), '식 안의 금액도 통화마다 따로'); const kept = await run(P.boss, a.plan); assert.deepEqual(kept.rows, a.result.rows); a = await at('구간', { plan: { table: 'cases', group: [{ ...band({ column: amount.id }), currency: cur.id }] } }, null); assert.match(seen[1].what_was_wrong, /식 안의 금액/) }
  if (cur) { const amt = { column: amount.id, currency: cur.id }; assert.equal((await one({ measures: [{ op: 'sum', ...amt }], where: [...only, { column: cur.id, op: 'is', value: '원' }] })).result.measures[0].unit, '원', '하나로 거른 통화는 단위로 말한다') }
  const span = { op: 'duration', column: 'started_at', to: 'moved_at' }; a = await at('며칠 걸렸어', { plan: { table: 'cases', measures: [span], where: only } }, { plan: { table: 'cases', measures: [{ ...span, unit: 'day' }], where: only } }); assert.match(seen[1].what_was_wrong, /단위/)
  const hour = await one({ measures: [{ ...span, unit: 'hour' }] }), m = (r) => r.result.measures[0], v = (r) => Number(r.result.rows[0].values[0]); assert.deepEqual([m(a).unit, m(hour).unit], ['일', '시간']); assert.ok(v(hour) > 1); assert.ok(Math.abs(v(a) * 24 - v(hour)) < 0.2)
  assert.equal((await run(P.boss, { table: 'cases', measures: [span], where: [of()] })).measures[0].unit, '시간', '단위가 없던 때에 저장한 통계')
  await assert.rejects(S.ask(P.boss, { text: '몇 건이야', scope: { kind: 'case', case: cases.a } }, { chatFn: say() }), (e) => e.status === 404, '모르는 곳을 회사 전체로 세지 않는다')
  // 물은 말은 물은 사람에게만
  assert.ok((await S.questions.mine(P.boss)).some((x) => x.said === '경쟁사 매출은?')); assert.equal((await S.questions.mine(P.sales)).length, 0)
})
t('자리가 없으면 숫자 없이 붐빈다고 말하고, 적어 둔 계획으로 다시 센다. 답은 한 줄씩 흘러온다', async () => {
  const old = TURNS.WAIT.maxMs, app = express(); app.use(express.json()); app.use('/api', (await import('../routes/sor.js')).sorRoutes((req, _, next) => { req.user = P.boss; req.session = {}; next() }))
  const server = http.createServer(app); await new Promise((r) => server.listen(0, '127.0.0.1', r)); const at = `http://127.0.0.1:${server.address().port}/api`, go = (path, body, stream = true) => fetch(`${at}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...(stream ? { accept: 'application/x-ndjson' } : {}) }, body: JSON.stringify(body) })
  const held = [], free = []; for (let i = 0; i < 3; i++) held.push(TURNS.count({ tenant: config.tenantId, user: `u${i}` }, () => new Promise((r) => free.push(r))))
  while (free.length < 3) await new Promise((r) => setTimeout(r, 20))
  try {
    TURNS.WAIT.maxMs = 1300
    const lines = (await (await go('/data/stats/run', { plan: COUNT })).text()).trim().split('\n').map((x) => JSON.parse(x)); assert.deepEqual(lines.map((x) => x.phase || x.answer?.kind), ['wait', 'busy']); assert.ok(!('result' in lines.at(-1).answer))
    const a = await S.ask(P.boss, { text: '몇 건이야' }, { chatFn: async () => ({ plan: COUNT }) }); assert.equal(a.kind, 'busy')
    free.forEach((r) => r()); await Promise.all(held)
    const again = (await (await go('/data/stats/run', { plan: a.plan, connection: a.connection, question: a.id })).text()).trim().split('\n').map((x) => JSON.parse(x)); assert.equal(again.at(-1).answer.kind, 'answer'); assert.ok((await q('select store_ms from pro_sor_questions where id=$1', [a.id]))[0].store_ms !== null)
    const plain = await go('/data/stats/run', { plan: COUNT }, false); assert.equal((await plain.json()).source, 'state'); const bad = (await (await go('/data/stats/run', { plan: { table: 'users' } })).text()).trim(); assert.ok(JSON.parse(bad.split('\n').at(-1)).error)
  } finally { TURNS.WAIT.maxMs = old; free.forEach((r) => r()); server.close() }
})
