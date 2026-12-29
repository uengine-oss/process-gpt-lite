// 회사 자료(change process-system-of-record)를 실제 DB 로: 구조 바꾸기와 되돌리기 · 끝난 단계가 한 번만 들어감 · 주 프로세스와 참조 · 권한 · 확인할 것 · 통계 · 엑셀 · 바깥 DB.
// 이 시험만의 회사(테넌트)를 만들고 만든 것만 지운다.
import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import ExcelJS from 'exceljs'
import * as F from './fixtures/sor.mjs'

const OTHER = `sor-other-${crypto.randomBytes(3).toString('hex')}`
await F.env({ PRO_SOR_PRIVATE_HOSTS: '1', PRO_TENANT_HOSTS: `other.localhost=${OTHER}` })
const S = await import('../lib/sor/index.js'), OB = await import('../lib/sor/outbox.js'), CH = await import('../lib/sor/change.js'), DB = await import('../lib/sor/db.js'), CAT = await import('../lib/sor/catalog.js'), X = await import('../lib/panelApps/sheet.js')
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const [{ ok }] = await q(`select to_regclass('public.pro_sor_connections') is not null as ok`).catch(() => [{ ok: false }])
const skip = ok ? false : '회사 자료 표가 없는 DB(095 를 돌리지 않음)'
const W = ok ? await F.world() : null
const P = {}, D = {}, on = {}
const say = (o) => ({ status: o.status, code: o.code })
let conn
if (ok) {
  P.boss = W.admin
  P.sales = await W.person('윤서아', 'sales'); P.ops = await W.person('강도윤', 'ops'); P.other = await W.person('문하준', 'other'); P.guest = await W.person('조은별', 'guest', { member: false })
  D.customer = await W.define('customer', { owner: P.sales.id }); D.incident = await W.define('incident', { owner: P.ops.id }); D.sales = await W.define('sales')
  for (const k of ['customer', 'incident', 'sales']) { await S.installPack(D[k], F.PACKS[k]); const p = await S.propose(P.boss, { kind: 'def', key: D[k] }); on[k] = await S.confirm(P.boss, { kind: 'def', key: D[k], ...p }) }
  conn = await DB.home()
}
const t = (name, fn) => test(name, { skip }, fn)
const sql = (text, params = []) => pool.query(text.replaceAll('$co', `"${conn.schema_name}"`).replaceAll('$sys', `"${conn.schema_name}_sys"`), params).then((r) => r.rows)
const asOwner = (text) => DB.tx(conn, { role: 'own' }, (c) => c.query(text.replaceAll('$co', `"${conn.schema_name}"`)))
const customer = async (name, more = {}, by = P.sales) => { const inst = await W.run(D.customer, 'register', { name, grade: 'normal', ...more }, { by }); await OB.drain(on.customer.id); return { inst, id: (await sql('select row_id from $sys.cases where case_id=$1', [inst]))[0].row_id } }
const shelf = async (label, columns, extra = {}) => { const id = `x-${crypto.randomBytes(4).toString('hex')}`; await S.apply(P.boss, { ops: [{ op: 'add_table', id, name: `x_${id.slice(2)}`, label, columns, ...extra }] }); return id }
const add = (table, vals, who = P.boss) => S.rows.add(who, null, table, { vals })
const row = async (table, id, who = P.boss) => (await S.rows.get(who, null, table, id)).row.vals
test.after(async () => { if (ok) { await W.clean(); await DB.forgetPool(conn.id) } await pool.end() })

// ---------- 첫 한 바퀴 ----------
t('고객사를 등록하고, 그 고객을 골라 접수한 건들이 고객별 통계에 모인다', async () => {
  const a = await customer('가나정밀', { contact: '010-0000-0000' }), b = await customer('다라물산')
  const found = await S.pick(P.ops, 't-customer', { search: '가나' })
  assert.deepEqual(found.rows.map((r) => r.name), ['가나정밀'])
  const refs = await S.refsFor(P.ops, { kind: 'def', key: D.incident, step: 'report' })
  assert.equal(refs.customer.table, 't-customer'); assert.equal(refs.customer.main.key, D.customer)
  for (const [c, title] of [[a, '멈춤'], [a, '느림'], [b, '접속 안 됨']]) await W.run(D.incident, 'report', { customer: { id: c.id, name: 'x' }, title, level: 'high' }, { by: P.ops })
  const lead = async (c, amount, currency) => { const i = await W.start(D.sales, { people: [P.sales] }); await W.step(i, D.sales, 'lead', { customer: c.id, subject: '증설' }, { by: P.sales, startedAgo: 8, endedAgo: 7 }); await W.step(i, D.sales, 'quote', { amount, currency }, { by: P.sales }) }
  await lead(a, '1,200,000', 'KRW'); await lead(a, 800000, 'KRW'); await lead(b, 300, 'USD'); await lead(b, '', 'KRW')
  await OB.drain(on.incident.id); await OB.drain(on.sales.id)
  const [count, sum] = [(await S.saved.list(P.ops)).list.find((s) => s.name === '고객별 인시던트 수'), (await S.saved.list(P.ops)).list.find((s) => s.name === '영업 리드 예상 금액 합계')]
  const r = await S.stats.run(P.ops, null, count.plan)
  assert.deepEqual(r.rows.map((x) => [x.labels[0], x.values[0]]), [['가나정밀', '2'], ['다라물산', '1']]); assert.equal(r.measures[0].total, '3')
  const m = await S.stats.run(P.ops, null, sum.plan)
  assert.deepEqual(m.rows.map((x) => [x.labels[0], x.values[0]]).sort(), [['달러', '300'], ['원', '2000000']])
  assert.equal(m.measures[0].total, null); assert.match(m.notes.join(' '), /통화가 달라 모두 더하지 않고 통화마다 따로/); assert.match(m.notes.join(' '), /4건 가운데 「예상 금액」이 적힌 3건/)
  const one = await S.rows.get(P.ops, null, 't-customer', a.id)
  assert.deepEqual(one.children.map((c) => [c.label, c.n]).sort(), [['영업 리드', 2], ['인시던트', 2]])
  assert.deepEqual((await S.rows.list(P.ops, null, 't-incident', { by: 'i-customer', row: a.id })).rows.length, 2)
})
t('다시 돌려도, 두 서버가 한꺼번에 해도 한 번만 들어간다', async () => {
  const before = (await sql('select count(*)::int as n from $co.incidents'))[0].n, c = await customer('마바테크')
  for (let i = 0; i < 6; i++) await W.run(D.incident, 'report', { customer: c.id, title: `일 ${i}`, level: 'low' }, { by: P.ops })
  await OB.fill(on.incident.id)
  await Promise.all([OB.deliver(on.incident.id), OB.deliver(on.incident.id), OB.deliver(on.incident.id), OB.drain(on.incident.id)])
  await OB.drain(on.incident.id, { deep: true })
  assert.equal((await sql('select count(*)::int as n from $co.incidents'))[0].n, before + 6)
})
t('회사 DB 에 쓴 뒤 죽어도, 쓰기 전에 죽어도 이어서 한 번만 들어간다', async () => {
  const n = async (title) => (await sql('select count(*)::int as n from $co.incidents where title=$1', [title]))[0].n
  await W.run(D.incident, 'report', { title: '죽음 뒤' }, { by: P.ops }); await OB.fill(on.incident.id)
  await assert.rejects(OB.deliver(on.incident.id, { hooks: { afterCommit: () => { throw new Error('died') } } }), /died/)
  assert.equal(await n('죽음 뒤'), 1); await OB.drain(on.incident.id); assert.equal(await n('죽음 뒤'), 1)
  await W.run(D.incident, 'report', { title: '죽음 앞' }, { by: P.ops }); await OB.fill(on.incident.id)
  await assert.rejects(OB.deliver(on.incident.id, { hooks: { beforeCommit: () => { throw new Error('died') } } }), /died/)
  assert.equal(await n('죽음 앞'), 0); await OB.drain(on.incident.id); assert.equal(await n('죽음 앞'), 1)
})
t('차례는 서버 하나만 잡고, 멈춘 서버의 차례는 점유가 끝나면 넘어간다', async () => {
  await q('update pro_sor_processes set next_run_at=now(), lease_until=null, lease_by=null where id=$1', [on.incident.id])
  const got = (await Promise.all([1, 2, 3, 4].map(() => OB.claim({ only: on.incident.id })))).filter(Boolean)
  assert.equal(got.length, 1)
  assert.equal(await OB.claim({ only: on.incident.id }), null)
  await q(`update pro_sor_processes set lease_until=now() - interval '1 second' where id=$1`, [on.incident.id])
  assert.ok(await OB.claim({ only: on.incident.id }))
  await q('update pro_sor_processes set lease_until=null, lease_by=null where id=$1', [on.incident.id])
})
t('단계가 다시 제출되면 같은 행이 고쳐지고, 그사이 사람이 고친 값은 덮어쓰지 않고 확인할 것으로 온다', async () => {
  const c = await customer('사아전자'), inst = await W.start(D.incident, { people: [P.ops] })
  const todo = await W.step(inst, D.incident, 'report', { customer: c.id, title: '처음', level: 'low' }, { by: P.ops })
  await OB.drain(on.incident.id)
  const id = (await sql('select row_id from $sys.cases where case_id=$1', [inst]))[0].row_id
  await S.rows.edit(P.ops, null, 't-incident', id, { vals: { 'i-title': '사람이 고침' } })
  await q(`update todolist set output=$2, updated_at=now() where id=$1`, [todo, JSON.stringify({ [`${D.incident}_report_form`]: { customer: c.id, title: '단계가 고침', level: 'high' } })])
  await OB.drain(on.incident.id, { deep: true })
  const v = await row('t-incident', id)
  assert.equal(v['i-title'], '사람이 고침'); assert.equal(v['i-level'], 'high')
  const two = (await S.issues.list(P.ops)).find((x) => x.kind === 'two' && x.row === id)
  assert.equal(two.sent, '단계가 고침'); assert.equal(two.now, '사람이 고침')
  assert.ok(!(await S.issues.list(P.other)).some((x) => x.id === two.id), '그 건에 함께하지 않은 사람에게 보이지 않는다')
  await S.issues.answer(P.ops, two.id, { take: 'sent' })
  assert.equal((await row('t-incident', id))['i-title'], '단계가 고침')
  await assert.rejects(S.issues.answer(P.ops, two.id, { take: 'sent' }), (e) => say(e).status === 404)
  const h = await S.rows.history(P.ops, null, 't-incident', id)
  assert.deepEqual([...new Set(h.list.map((x) => x.via))].sort(), ['hand', 'step']); assert.ok(h.list.some((x) => x.who === '강도윤'))
})
t('없는 고객 · 읽을 수 없는 날짜 · 모르는 칸은 버리지 않고 확인할 것에 보인다', async () => {
  const inst = await W.start(D.incident, { people: [P.ops] })
  await W.step(inst, D.incident, 'report', { customer: '가나정밀', title: '이름만 적음', level: '아주 높음', floor: '새 칸의 값' }, { by: P.ops, startedAgo: 9, endedAgo: 8 })
  await W.step(inst, D.incident, 'fix', { done_at: '다음 주쯤', cause: '전원' }, { by: P.ops })
  await OB.drain(on.incident.id)
  const id = (await sql('select row_id from $sys.cases where case_id=$1', [inst]))[0].row_id, mine = (await S.issues.list(P.ops)).filter((x) => x.row === id || x.kind === 'loose')
  assert.equal((await row('t-incident', id))['i-customer'], null)
  for (const [kind, sent] of [['no_row', '가나정밀'], ['bad', '아주 높음'], ['bad', '다음 주쯤']]) assert.ok(mine.some((x) => x.kind === kind && x.sent === sent), `${kind} ${sent}`)
  assert.ok(!mine.some((x) => x.kind === 'loose'), '이어지지 않은 칸은 묻지 않는다: 값은 단계에 있다(data-ask-anywhere)')
  const c = (await S.pick(P.ops, 't-customer', { search: '가나정밀' })).rows[0], no = mine.find((x) => x.kind === 'no_row')
  await assert.rejects(S.issues.answer(P.ops, no.id, { take: 'value', value: crypto.randomUUID() }), (e) => e.status === 422)
  const other = await customer('그사이상사'); await S.rows.edit(P.ops, null, 't-incident', id, { vals: { 'i-customer': other.id } })
  await assert.rejects(S.issues.answer(P.ops, no.id, { take: 'value', value: c.id }), (e) => e.code === 'filled')
  await S.rows.edit(P.ops, null, 't-incident', id, { vals: { 'i-customer': null } })
  await S.issues.answer(P.ops, no.id, { take: 'value', value: c.id })
  assert.equal((await row('t-incident', id))['i-customer'], c.id)
})
t('꼭 채울 칸이 비면 행을 만들지 않고 기다리다가, 사람이 채우면 만든다', async () => {
  const inst = await W.run(D.customer, 'register', { name: '', grade: 'key', contact: '02-000-0000' }, { by: P.sales })
  await OB.drain(on.customer.id)
  const x = (await S.issues.list(P.sales)).find((i) => i.kind === 'need'), have = () => sql('select row_id from $sys.cases where case_id=$1', [inst])
  assert.deepEqual(x.missing.map((m) => m.id), ['c-name']); assert.equal((await have()).length, 0)
  await assert.rejects(S.issues.answer(P.sales, x.id, { take: 'fill', vals: {} }), (e) => e.status === 422)
  await S.issues.answer(P.sales, x.id, { take: 'fill', vals: { 'c-name': '자차산업' } }); await OB.drain(on.customer.id)
  const [r] = await have(), v = await row('t-customer', r.row_id)
  assert.equal(v['c-name'], '자차산업'); assert.equal(v['c-grade'], 'key'); assert.equal(v['c-contact'], '02-000-0000')
})
t('채울 일이 없는 것은 만들지 않기로 닫는다: 단계가 남긴 값도 비우고 다시 묻지 않는다', async () => {
  const inst = await W.run(D.customer, 'register', { name: '', grade: 'key', contact: '02-111-0000' }, { by: P.sales }); await OB.drain(on.customer.id)
  const mine = async () => (await S.issues.list(P.sales)).filter((i) => i.kind === 'need'), [x] = await mine(); await S.issues.answer(P.sales, x.id, { take: 'keep' })
  assert.deepEqual(await q('select state, payload from pro_sor_outbox where case_id=$1', [inst]), [{ state: 'sent', payload: null }])
  await OB.reopen(conn); await OB.drain(on.customer.id, { deep: true }); assert.equal((await mine()).length, 0); assert.equal((await sql('select 1 from $sys.cases where case_id=$1', [inst])).length, 0)
})
t('한 단계가 두 테이블을 기다릴 때 하나를 만들지 않아도, 다른 하나는 그 단계의 값으로 만든다', async () => {
  const key = await W.define('customer', { id: `sor_two_${crypto.randomBytes(3).toString('hex')}`, owner: P.sales.id }), two = ['가', '나'].map((x, i) => ({ op: 'add_table', id: `w-${key}-${i}`, name: `wait_${crypto.randomBytes(3).toString('hex')}`, label: `기다림 ${x}`, see: 'team', columns: [{ id: `w${i}-name`, name: 'nm', label: '이름', kind: 'text', required: true }, { id: `w${i}-v`, name: 'v', label: '값', kind: 'text' }] }))
  const link = (i, source, column) => ({ step: 'register', source, table: two[i].id, column }), p = await S.confirm(P.boss, { kind: 'def', key, ops: two, links: [link(0, 'name', 'w0-name'), link(0, 'grade', 'w0-v'), link(1, 'name', 'w1-name'), link(1, 'contact', 'w1-v')], tables: {} })
  const inst = await W.run(key, 'register', { name: '', grade: 'key', contact: '02-222-0000' }, { by: P.sales }); await OB.drain(p.id)
  const mine = async () => (await S.issues.list(P.sales)).filter((i) => i.kind === 'need'), all = await mine(); assert.equal(all.length, 2)
  await S.issues.answer(P.sales, all.find((x) => x.table.id === two[0].id).id, { take: 'keep' }); assert.equal((await q('select state from pro_sor_outbox where case_id=$1', [inst]))[0].state, 'held')
  await S.issues.answer(P.sales, (await mine())[0].id, { take: 'fill', vals: { 'w1-name': '나 자료' } }); await OB.drain(p.id)
  const made = await sql('select table_id, row_id from $sys.cases where case_id=$1', [inst]); assert.deepEqual(made.map((x) => x.table_id), [two[1].id]); assert.equal((await row(two[1].id, made[0].row_id))['w1-v'], '02-222-0000')
  await OB.reopen(conn); await OB.drain(p.id, { deep: true }); assert.equal((await mine()).length, 0); assert.deepEqual(await q('select state, payload from pro_sor_outbox where case_id=$1', [inst]), [{ state: 'sent', payload: null }])
  // a link added to one table later sends that table only: what was closed for the other stays closed
  const extra = `z-${key}`; await S.confirm(P.boss, { kind: 'def', key, ops: [{ op: 'add_table', id: extra, name: `wait_${crypto.randomBytes(3).toString('hex')}`, label: '기다림 다', see: 'team', columns: [{ id: 'z-v', name: 'v', label: '값', kind: 'text' }] }], links: [link(0, 'name', 'w0-name'), link(0, 'grade', 'w0-v'), link(1, 'name', 'w1-name'), link(1, 'contact', 'w1-v'), { step: 'register', source: 'contact', table: extra, column: 'z-v' }], tables: {} })
  await OB.drain(p.id, { deep: true }); assert.equal((await sql('select 1 from $sys.cases where case_id=$1 and table_id=$2', [inst, extra])).length, 1)
  await S.rows.edit(P.boss, null, two[1].id, made[0].row_id, { vals: { 'w1-v': '사람이 고침' } })
  assert.equal(await OB.reopen(conn), 0); await OB.drain(p.id, { deep: true }); assert.equal((await S.issues.list(P.boss)).filter((x) => [two[0].id, two[1].id].includes(x.table?.id)).length, 0)
  // and also when a change of its structure is undone, with the values of that time
  const ops = [{ op: 'set_table', table: two[0].id, label: '기다림 가가' }], ch = await S.apply(P.boss, { ops, token: (await S.preview(P.boss, { ops })).token }); await sql(`delete from $sys.inbox where key like $1`, [`%${two[0].id}`]).catch(() => {})
  await S.undo(P.boss, ch.id, {}); await OB.reopen(conn, [two[0].id]); await OB.drain(p.id, { deep: true })
  assert.equal((await mine()).filter((x) => x.table?.id === two[0].id).length, 0); assert.equal((await q(`select 1 from pro_sor_outbox where case_id=$1 and state <> 'sent'`, [inst])).length, 0); assert.equal((await sql('select 1 from $sys.cases where case_id=$1 and table_id=$2', [inst, two[0].id])).length, 0)
})
t('이음을 확인하며 주인 없는 테이블까지 맡을 수 없다 · 함께하지 않은 사람은 행을 고치지 못한다', async () => {
  const id = await shelf('주인 없는 자료', [{ id: 'none-name', name: 'nm', label: '이름', kind: 'text' }])
  const p = await S.propose(P.sales, { kind: 'def', key: D.customer })
  await assert.rejects(S.confirm(P.sales, { kind: 'def', key: D.customer, links: p.links, tables: p.tables, ops: [], owns: [id] }), (e) => e.status === 403)
  assert.equal((await q('select 1 from pro_sor_owners where table_id=$1', [id])).length, 0)
  const c = await customer('하늘기계'); await assert.rejects(S.rows.edit(P.other, null, 't-customer', c.id, { vals: { 'c-name': '바꿈' } }), (e) => e.status === 403); assert.equal((await row('t-customer', c.id))['c-name'], '하늘기계')
})
t('이름이 비슷한 고객은 묻기만 하고, 사람이 같다고 하면 이어진 자료까지 하나로 합친다', async () => {
  const a = await customer('카타중공업'), b = await customer('(주)카타중공업', { contact: '031-000-0000' })
  await W.run(D.incident, 'report', { customer: b.id, title: '합치기 앞' }, { by: P.ops }); await OB.drain(on.incident.id)
  const x = (await S.issues.list(P.boss)).find((i) => i.kind === 'same' && i.row === b.id && i.with === a.id)
  assert.ok(x.about && x.other)
  assert.ok(!(await S.issues.list(P.other)).some((i) => i.id === x.id))
  await S.issues.answer(P.sales, x.id, { take: 'merge', into: a.id })
  const one = await S.rows.get(P.boss, null, 't-customer', a.id)
  assert.equal(one.children.find((c) => c.table === 't-incident').n, 1); assert.equal(one.row.vals['c-contact'], '031-000-0000')
  await assert.rejects(S.rows.get(P.boss, null, 't-customer', b.id), (e) => e.status === 404)
})
t('다른 프로세스는 남의 테이블에 쓰도록 이을 수 없고, 주인이 바뀐 테이블에는 단계도 쓰지 못한다', async () => {
  const p = await S.binding(P.ops, on.incident.id)
  await assert.rejects(S.confirm(P.ops, { kind: 'def', key: D.incident, links: [...p.links, { step: 'report', source: 'title', table: 't-customer', column: 'c-name' }], tables: p.tables, owns: ['t-customer'], ops: [], ignored: [], queries: [] }), (e) => e.code === 'owned')
  await assert.rejects(S.confirm(P.other, { kind: 'def', key: D.incident, links: p.links, tables: p.tables, ops: [] }), (e) => e.status === 403)
  await assert.rejects(S.setOwner(P.ops, 't-incident', { kind: 'def', key: D.sales }), (e) => e.status === 403)
  await S.setOwner(P.boss, 't-incident', { kind: 'def', key: D.sales })
  await W.run(D.incident, 'report', { title: '주인이 아님' }, { by: P.ops }); await OB.drain(on.incident.id)
  assert.equal((await sql('select count(*)::int as n from $co.incidents where title=$1', ['주인이 아님']))[0].n, 0)
  await S.setOwner(P.boss, 't-incident', { kind: 'def', key: D.incident })
  assert.ok((await S.issues.list(P.ops)).some((x) => x.kind === 'not_owner'))
})

// ---------- 구조 ----------
t('DB 에서 바로 만든 테이블과 열이 그대로 보이고, 정하기 전에는 관리자만 본다', async () => {
  await asOwner('create table $co.made_by_hand (id uuid primary key default gen_random_uuid(), created_at timestamptz not null default now(), updated_at timestamptz not null default now(), "거래처 이름" text, customer_id uuid references $co.customers(id))')
  const at = async (who) => (await S.model(who)).places[0].tables.find((x) => x.name === 'made_by_hand')
  const x = await at(P.boss)
  assert.equal(x.logged, false); assert.equal(x.columns[0].label, '거래처 이름'); assert.equal(x.columns[1].ref.table, 't-customer'); assert.equal(await at(P.other), undefined)
  await asOwner('alter table $co.made_by_hand add column memo text'); assert.equal((await at(P.boss)).columns.length, 3)
  await asOwner('drop table $co.made_by_hand'); assert.equal(await at(P.boss), undefined)
})
t('DB 에 직접 들어가 고친 것도 「직접」으로 이력에 남고, 자료 계정은 이력과 다른 회사에 닿지 못한다', async () => {
  const c = await customer('파하식품')
  await asOwner(`update $co.customers set name='파하식품 본사' where id='${c.id}'`)
  const h = await S.rows.history(P.boss, null, 't-customer', c.id)
  assert.equal(h.list[0].via, 'direct'); assert.equal(h.list[0].cells[0].from, '파하식품')
  const no = (text) => assert.rejects(DB.tx(conn, {}, (x) => x.query(text.replaceAll('$sys', `"${conn.schema_name}_sys"`).replaceAll('$co', `"${conn.schema_name}"`))), (e) => ['42501', '42P01', '3F000'].includes(e.code), text)
  for (const s of ['select * from $sys.log', 'delete from $sys.log', 'insert into $sys.acts (via) values (\'hand\')', 'select * from public.users', 'select * from public.pro_sor_connections', 'alter table $co.customers disable trigger all', 'drop table $co.customers', 'create table $co.mine (a int)', 'truncate $co.customers', `select $sys.begin_act('{}')`, 'create table public.mine (a int)']) await no(s)
})
t('글을 금액으로 바꾸면 읽을 수 없는 값을 먼저 말하고, 되돌리면 그 값과 뒤에 온 행이 함께 남는다', async () => {
  const id = await shelf('견적 기록', [{ id: 'a', name: 'a', label: '이름', kind: 'text' }, { id: 'b', name: 'b', label: '값', kind: 'text' }])
  const [r1, r2] = [await add(id, { a: '하나', b: '1,200원' }), await add(id, { a: '둘', b: '미정' })]
  const ops = [{ op: 'change_type', table: id, column: 'b', kind: 'money', unit: '원' }], p = await S.preview(P.boss, { ops })
  assert.equal(p.losses[0].n, 1); assert.match(p.losses[0].text, /미정/); assert.equal((await row(id, r2.id)).b, '미정')
  await assert.rejects(S.apply(P.boss, { ops }), (e) => e.code === 'confirm')
  await add(id, { a: '셋', b: '협의' })
  await assert.rejects(S.apply(P.boss, { ops, token: p.token }), (e) => e.code === 'confirm', '미리 본 뒤에 달라졌으면 다시 묻는다')
  const done = await S.apply(P.boss, { ops, token: (await S.preview(P.boss, { ops })).token })
  assert.equal((await row(id, r1.id)).b, '1200'); assert.equal((await row(id, r2.id)).b, null)
  const r4 = await add(id, { a: '넷', b: 700 }); await S.rows.edit(P.boss, null, id, r1.id, { vals: { b: 1500 } })
  const look = await S.undo(P.boss, done.id, { dry: true }); await S.undo(P.boss, done.id, { token: look.token })
  assert.equal((await row(id, r2.id)).b, '미정'); assert.equal((await row(id, r4.id)).b, '700'); assert.equal((await row(id, r1.id)).b, '1500', '그 뒤 사람이 고친 값은 남는다')
  await assert.rejects(S.undo(P.boss, done.id, {}), (e) => e.status === 410)
})
t('옮긴 뒤 값이 하나라도 다르면 통째로 되돌아간다', async () => {
  const id = await shelf('대조', [{ id: 'a', name: 'a', label: '이름', kind: 'text' }, { id: 'n', name: 'n', label: '수', kind: 'number' }]); const r = await add(id, { a: '하나', n: 10 })
  await assert.rejects(CH.apply(conn, [{ op: 'add_column', table: id, column: { label: '새 칸' } }], { user: P.boss, hooks: { beforeCheck: (c, cat) => c.query(`update ${CAT.at(cat, CAT.tableOf(cat, id))} set n = 11`) } }), (e) => e.code === 'mismatch')
  assert.equal((await row(id, r.id)).n, '10'); assert.equal((await S.rows.list(P.boss, null, id)).columns.length, 2)
})
t('테이블을 지우면 몇 건인지 말하고, 백업에서 행 · 관계 · 이력 장치까지 되살아난다', async () => {
  const id = await shelf('지울 테이블', [{ id: 'a', name: 'a', label: '이름', kind: 'text' }, { id: 'c', name: 'c', label: '고객', ref: 't-customer' }]), c = await customer('갸냐상사')
  const r = await add(id, { a: '하나', c: c.id }), ops = [{ op: 'drop_table', table: id }], p = await S.preview(P.boss, { ops })
  assert.match(p.losses[0].text, /1건/)
  await assert.rejects(S.preview(P.boss, { ops: [{ op: 'drop_table', table: 't-customer' }] }).then((x) => { if (x.blocks.length) throw Object.assign(new Error(x.blocks[0]), { status: 422 }) }), /가리키는 곳/)
  const d = await S.apply(P.boss, { ops, token: p.token }); await assert.rejects(S.rows.list(P.boss, null, id), (e) => e.status === 404)
  await S.undo(P.boss, d.id, {})
  assert.equal((await row(id, r.id)).c, c.id)
  const x = (await S.model(P.boss)).places[0].tables.find((y) => y.id === id); assert.equal(x.logged, true); assert.equal(x.columns[1].ref.table, 't-customer')
  await assert.rejects(S.rows.remove(P.boss, null, 't-customer', c.id), (e) => e.code === 'reference')
})
t('그때의 값으로 되돌리면, 그 뒤에 끝난 단계의 값은 다시 보내져 빠지지 않는다', async () => {
  const c = await customer('겨녀화학')
  await S.apply(P.boss, { ops: [{ op: 'add_column', table: 't-incident', column: { id: 'i-tmp', label: '임시 열' } }], said: '임시 열 더하기' })
  const change = (await S.changes(P.boss)).find((x) => x.said === '임시 열 더하기'), inst = await W.start(D.incident, { people: [P.ops] })
  await W.step(inst, D.incident, 'report', { customer: c.id, title: '되돌리기 뒤에도 있어야 함', level: 'low' }, { by: P.ops, startedAgo: 9, endedAgo: 8 }); await OB.drain(on.incident.id)
  const id = (await sql('select row_id from $sys.cases where case_id=$1', [inst]))[0].row_id
  const l = await S.undo(P.boss, change.id, { values: true, dry: true }), u = await S.undo(P.boss, change.id, { values: true, token: l.token })
  assert.ok(u.again >= 1); await OB.drain(on.incident.id)
  assert.equal((await row('t-incident', id))['i-title'], '되돌리기 뒤에도 있어야 함')
  // the company's database itself went back: what was taken since is given once more
  await asOwner(`delete from $co.incidents where id='${id}'`); await sql(`delete from $sys.inbox where key like 'step:%' and case_id=$1`, [inst]); await sql('delete from $sys.cases where case_id=$1', [inst])
  assert.ok(await OB.reopen(conn) >= 1); await OB.drain(on.incident.id)
  assert.equal((await sql('select count(*)::int as n from $co.incidents where title=$1', ['되돌리기 뒤에도 있어야 함']))[0].n, 1)
})
t('「데이터」 메뉴는 그 화면을 열 수 있는 사람에게만 — 회사 자료의 표가 없는 DB 와 회사에서 빠진 사람에게는 없다', async () => {
  assert.equal(await S.canOpen(P.boss), true); assert.equal(await S.canOpen(P.other), true); assert.equal(await S.canOpen(P.guest), false)
  await assert.rejects(S.model(P.guest), (e) => e.status === 404)
  await q('alter table pro_sor_connections rename to pro_sor_connections_away')
  try { assert.equal(await S.canOpen(P.boss), false) } finally { await q('alter table pro_sor_connections_away rename to pro_sor_connections') }
})
t('구조는 관리하는 사람만 바꾸고, 다른 사람은 제안하면 관리하는 사람이 정한다', async () => {
  const ops = [{ op: 'add_column', table: 't-incident', column: { id: 'i-due', label: '처리 기한', kind: 'date' } }]
  for (const who of [P.other, P.sales]) await assert.rejects(S.apply(who, { ops }), (e) => e.status === 403)
  await assert.rejects(S.suggest(P.guest, { ops }), (e) => e.status === 404)
  const { id } = await S.suggest(P.sales, { ops, said: '기한을 적고 싶어요' })
  assert.equal((await S.changes(P.other)).some((c) => c.id === id), false)
  await assert.rejects(S.decide(P.sales, id, { yes: true }), (e) => e.status === 404)
  const x = await S.change(P.ops, id); assert.equal(x.may, true); await S.decide(P.ops, id, { yes: true, token: x.token })
  assert.ok((await S.rows.list(P.ops, null, 't-incident')).columns.some((c) => c.label === '처리 기한'))
  await assert.rejects(S.apply(P.ops, { ops: [{ op: 'add_table', label: '몰래', columns: [{ label: '가' }] }] }), (e) => e.status === 403)
})

// ---------- 권한 ----------
t('그 건에 함께한 사람만 보는 테이블은 다른 사람에게 행도 수도 이름도 새지 않는다', async () => {
  const c = await customer('교뇨건설', { contact: '010-1111-2222' })
  const list = await S.rows.list(P.ops, null, 't-customer', { search: '교뇨' }); assert.equal(list.rows[0].vals['c-contact'], null); assert.deepEqual(list.rows[0].hidden, ['c-contact'])
  assert.equal((await S.rows.list(P.ops, null, 't-customer', { search: '1111-2222' })).total, 0, '볼 수 없는 값으로 찾아지지 않는다')
  await assert.rejects(S.rows.edit(P.ops, null, 't-customer', c.id, { vals: { 'c-name': '바꿈' } }), (e) => e.status === 403)
  await assert.rejects(S.rows.add(P.ops, null, 't-customer', { vals: { 'c-name': '몰래' } }), (e) => e.status === 403)
  assert.ok((await S.rows.history(P.ops, null, 't-customer', c.id)).list.every((h) => h.cells.every((x) => x.label !== '연락처' || x.hidden)))
  await S.apply(P.boss, { ops: [{ op: 'set_table', table: 't-customer', see: 'case' }] })
  try {
    assert.equal((await S.rows.list(P.ops, null, 't-customer')).total, 0); assert.equal((await S.pick(P.ops, 't-customer', {})).rows.length, 0)
    await assert.rejects(S.rows.get(P.ops, null, 't-customer', c.id), (e) => e.status === 404)
    assert.ok((await S.rows.list(P.sales, null, 't-customer')).total > 0)
    const by = await S.stats.run(P.ops, null, { table: 't-incident', group: [{ column: 'i-customer' }] })
    assert.ok(by.rows.every((r) => r.keys[0] === null || r.labels[0] === '(볼 수 없는 자료)'))
    await assert.rejects(S.assertPicked(P.ops, 't-customer', c.id), (e) => e.status === 422)
    await S.apply(P.boss, { ops: [{ op: 'set_table', table: 't-customer', see: 'managers' }] })
    await assert.rejects(S.rows.list(P.ops, null, 't-customer'), (e) => e.status === 404)
    assert.ok(!(await S.model(P.ops)).places[0].tables.some((x) => x.id === 't-customer')); assert.ok(!(await S.saved.list(P.ops)).list.some((s) => /고객/.test(s.explain || '') && s.plan.table === 't-customer'))
    await assert.rejects(S.stats.run(P.ops, null, { table: 't-incident', group: [{ path: ['i-customer'], column: 'c-grade' }] }), (e) => e.status === 422 && !/고객|등급/.test(e.message)) // (as a relation that isn't there)
  } finally { await S.apply(P.boss, { ops: [{ op: 'set_table', table: 't-customer', see: 'team' }] }) }
  for (const f of [() => S.model(P.guest), () => S.rows.list(P.guest, null, 't-customer'), () => S.pick(P.guest, 't-customer', {}), () => S.stats.run(P.guest, null, { table: 't-customer' })]) await assert.rejects(f(), (e) => e.status === 404)
})
t('민감한 칸으로 거르거나 묶으면 함께한 건만 세고, 적은 묶음의 숫자는 보이지 않는다', async () => {
  const { id: kept } = await S.saved.save(P.boss, { name: '연락처로 거른 것', plan: { table: 't-customer', where: [{ column: 'c-contact', op: 'contains', value: '010-7777' }] } })
  assert.ok((await S.saved.list(P.boss)).list.some((x) => x.id === kept)); assert.ok(!JSON.stringify(await S.saved.list(P.other)).includes('010-7777')); await S.saved.putAway(P.boss, kept)
  const id = await shelf('급여', [{ id: 'n', name: 'n', label: '부서', kind: 'text' }, { id: 'pay', name: 'pay', label: '금액', kind: 'number', sensitive: true }], { see: 'team' })
  for (const [n, pay] of [['가', 10], ['가', 20], ['가', 30], ['나', 40]]) await add(id, { n, pay })
  for (const plan of [{ table: id, where: [{ column: 'pay', op: 'gt', value: 25 }] }, { table: id, group: [{ column: 'pay' }] }, { table: id, measures: [{ op: 'sum', column: 'pay' }], where: [{ column: 'n', op: 'is', value: '나' }] }]) { const own = await S.stats.run(P.other, null, plan); assert.equal(own.n, 0); assert.equal(own.limited, true); assert.ok(own.notes.includes('내가 함께한 건만 셌어요. 다른 사람이 물으면 숫자가 다를 수 있어요.')); assert.ok(!/25|"40"|"10"/.test(JSON.stringify([own.rows, own.first, own.notes, own.out]))) }
  const r = await S.stats.run(P.other, null, { table: id, measures: [{ op: 'sum', column: 'pay' }], group: [{ column: 'n' }] }); assert.equal(r.hidden, true); assert.equal(r.rows.length, 0)
  assert.equal((await S.stats.run(P.other, null, { table: id, measures: [{ op: 'sum', column: 'pay' }] })).measures[0].total, '100')
  // (rows that say nothing do not hide the one that does; and a largest value is one person's, whatever it is among)
  for (const n of ['나', '나', '나']) await add(id, { n }); const q2 = await S.stats.run(P.other, null, { table: id, measures: [{ op: 'sum', column: 'pay' }], group: [{ column: 'n' }] }); assert.equal(q2.hidden, true); assert.ok(!/"40"|:40[,}]/.test(JSON.stringify(q2)))
  for (const op of ['max', 'min']) { const own = await S.stats.run(P.other, null, { table: id, measures: [{ op, column: 'pay' }] }); assert.equal(own.rows[0]?.values[0] ?? null, null); assert.equal(own.limited, true) }
  assert.equal((await S.stats.run(P.boss, null, { table: id, measures: [{ op: 'sum', column: 'pay' }], group: [{ column: 'n' }] })).rows.length, 2)
})
t('이름과 값에 든 SQL 은 글자일 뿐이다', async () => {
  const bad = `x'); drop table customers; --`, id = await shelf(`가"; drop schema public; --`, [{ id: 'a', name: 'a', label: bad, kind: 'text' }, { id: 'k', name: 'k', label: '고르기', kind: 'choice', choices: [bad, '\\\'; select 1; --'] }])
  const r = await add(id, { a: bad, k: bad }); assert.equal((await row(id, r.id)).a, bad)
  assert.equal((await S.rows.list(P.boss, null, id, { search: `%' or 1=1 --` })).total, 0); assert.equal((await S.rows.list(P.boss, null, id, { sort: 'a; drop table x', dir: 'desc; --' })).total, 1)
  assert.equal((await S.stats.run(P.boss, null, { table: id, where: [{ column: 'a', op: 'is', value: bad }] })).measures[0].total, '1')
  for (const ops of [[{ op: 'add_table', name: 'a"; drop table x', label: '가', columns: [{ label: '나' }] }], [{ op: 'sql', text: 'select 1' }], [{ op: 'add_column', table: id, column: { label: '가', type: 'text; drop table x' } }], [{ op: 'rename_column', table: id, column: 'a', name: 'b; drop' }], [{ op: 'add_column', table: 'pro_sor_connections', column: { label: '가' } }], [{ op: 'add_relation', table: id, to: 'public.users' }]]) await assert.rejects(S.preview(P.boss, { ops }), (e) => e.status === 422, JSON.stringify(ops))
  for (const plan of [{ table: 'users' }, { table: id, measures: [{ op: 'count(*); drop' }] }, { table: id, group: [{ column: 'a; drop' }] }, { table: id, sql: 'select 1' }, { table: id, where: [{ column: 'a', op: 'is; --', value: 1 }] }]) await assert.rejects(S.stats.run(P.boss, null, plan), (e) => e.status === 422)
  assert.ok((await sql('select 1 from $co.customers limit 1')).length)
})
t('사람을 알아볼 값을 지우면 행 · 이력 · 백업에서 모두 비고, 지웠다는 사실만 남는다', async () => {
  const secret = '010-9876-5432', c = await customer('구누제약', { contact: secret })
  await S.apply(P.boss, { ops: [{ op: 'set_column', table: 't-customer', column: 'c-grade', desc: '백업을 만들게 함' }] })
  await S.rows.erase(P.boss, null, 't-customer', c.id, {})
  assert.equal((await row('t-customer', c.id))['c-contact'], null)
  const dump = JSON.stringify([await sql('select * from $sys.log where row_id=$1', [c.id]), ...await Promise.all((await sql(`select copy from $sys.backups where table_id='t-customer'`)).map((b) => sql(`select * from $sys."${b.copy}" where id=$1`, [c.id])))])
  assert.ok(!dump.includes(secret)); assert.ok((await S.rows.history(P.boss, null, 't-customer', c.id)).list.some((h) => h.via === 'erase'))
  await assert.rejects(S.rows.erase(P.sales, null, 't-customer', c.id, { columns: ['c-name'] }), (e) => e.code === 'required')
})
const everywhere = async (table, ids) => JSON.stringify([await sql('select * from $sys.log where row_id = any($1::uuid[])', [ids]), await sql('select ops, result from $sys.structure'), await q('select ops from pro_sor_changes where connection_id=$1', [conn.id]), ...await Promise.all((await sql(`select copy from $sys.backups where table_id=$1`, [table])).map((b) => sql(`select * from $sys."${b.copy}" where id = any($1::uuid[])`, [ids])))])
t('지운 값은 그때의 값으로 되돌려도 단계의 산출물에서 다시 들어오지 않는다', async () => {
  const p0 = await S.preview(P.boss, { ops: [{ op: 'set_column', table: 't-customer', column: 'c-grade', desc: '되돌릴 바꾸기' }] }), ch = await S.apply(P.boss, { ops: [{ op: 'set_column', table: 't-customer', column: 'c-grade', desc: '되돌릴 바꾸기' }], token: p0.token })
  const c = await customer('지운뒤상사', { contact: '010-2222-0001' }); await S.rows.erase(P.boss, null, 't-customer', c.id, {})
  const look = await S.undo(P.boss, ch.id, { values: true, dry: true }); await S.undo(P.boss, ch.id, { values: true, token: look.token }); await OB.drain(on.customer.id)
  const v = await row('t-customer', c.id); assert.equal(v['c-name'], '지운뒤상사'); assert.equal(v['c-contact'], null)
  // (a value that did not fit its column is not quoted again either)
  const ops = [{ op: 'set_column', table: 't-customer', column: 'c-grade', desc: '한 번 더' }], ch2 = await S.apply(P.boss, { ops, token: (await S.preview(P.boss, { ops })).token }), z = await customer('등급이상상사', { grade: '지워질등급글' }), asked = async () => (await q(`select detail from pro_sor_issues where detail::text like '%지워질등급글%'`)).length
  assert.equal(await asked(), 1); await S.rows.erase(P.boss, null, 't-customer', z.id, { columns: ['c-grade'] }); assert.equal(await asked(), 0)
  await S.undo(P.boss, ch2.id, { values: true, token: (await S.undo(P.boss, ch2.id, { values: true, dry: true })).token }); await OB.drain(on.customer.id); assert.equal((await row('t-customer', z.id))['c-name'], '등급이상상사'); assert.equal(await asked(), 0)
  // (twice in a row: the step was sent once more after the erasing)
  const one = async (desc) => { const o = [{ op: 'set_column', table: 't-customer', column: 'c-grade', desc }]; return S.apply(P.boss, { ops: o, token: (await S.preview(P.boss, { ops: o })).token }) }, back = async (x) => { await S.undo(P.boss, x.id, { values: true, token: (await S.undo(P.boss, x.id, { values: true, dry: true })).token }); await OB.drain(on.customer.id) }
  const a1 = await one('첫 바꾸기'), a2 = await one('둘째 바꾸기'), y = await customer('두번되돌림상사', { contact: '010-3333-0001', grade: '또지워질글' }); await S.rows.erase(P.boss, null, 't-customer', y.id, { columns: ['c-contact', 'c-grade'] })
  await back(a2); await back(a1); const w = await row('t-customer', y.id); assert.equal(w['c-name'], '두번되돌림상사'); assert.equal(w['c-contact'], null)
  assert.equal((await q(`select 1 from pro_sor_issues where detail::text like '%또지워질글%'`)).length, 0)
  // (a row joined to another after it was erased, and a sensitive column that was gone while the row was erased)
  const b1 = await one('셋째 바꾸기'), k = await customer('남을상사'), m = await customer('합쳐질기공', { contact: '010-3333-0002' }), u = await customer('열이없던상사', { contact: '010-3333-0003' })
  await S.rows.erase(P.boss, null, 't-customer', m.id, {}); await S.issues.mergeRows(P.boss, conn, await CAT.read(conn), CAT.tableOf(await CAT.read(conn), 't-customer'), { keep: k.id, gone: m.id })
  const cut = [{ op: 'drop_column', table: 't-customer', column: 'c-contact' }], d = await S.apply(P.boss, { ops: cut, token: (await S.preview(P.boss, { ops: cut })).token }); await S.rows.erase(P.boss, null, 't-customer', u.id, { columns: ['c-grade'] })
  await S.undo(P.boss, d.id, { token: (await S.undo(P.boss, d.id, { dry: true })).token }); await OB.drain(on.customer.id); await back(b1)
  for (const x of [k, u]) assert.equal((await row('t-customer', x.id))['c-contact'], null)
})
t('미리 보기도 볼 수 없는 테이블은 없는 것으로 답하고, 다 볼 수 없는 사람에게 건수와 값을 말하지 않는다', async () => {
  const id = await shelf('비공개 급여', [{ id: 'n', name: 'n', label: '이름', kind: 'text' }, { id: 'g', name: 'g', label: '등급', kind: 'text' }], { see: 'managers' }); await add(id, { n: '가', g: '비밀등급' })
  const drop = [{ op: 'drop_column', table: id, column: 'g' }], none = [{ op: 'drop_column', table: 'x-none', column: 'g' }]
  const why = async (ops, who = P.other) => { try { await S.preview(who, { ops }); return 'ok' } catch (e) { return `${e.status} ${e.message}` } }
  assert.equal((await why(drop)).replace(id, ''), (await why(none)).replace('x-none', '')); assert.match(await why([{ op: 'add_relation', table: 't-incident', to: id }]), /^422/)
  await assert.rejects(S.suggest(P.other, { ops: drop }), (e) => e.status === 422); assert.match(await why([{ op: 'add_table', label: '가', columns: [{ label: '나' }] }], P.guest), /^404/)
  await S.apply(P.boss, { ops: [{ op: 'set_table', table: id, see: 'case' }] })
  const p = await S.preview(P.other, { ops: drop }); assert.equal(p.losses.length, 1); assert.equal(p.losses[0].n, null); assert.ok(!JSON.stringify(p).includes('비밀등급'))
  await S.apply(P.boss, { ops: [{ op: 'set_table', table: id, see: 'team' }] })
  const full = await S.preview(P.boss, { ops: [{ op: 'change_type', table: id, column: 'g', kind: 'number' }] }); assert.match(full.losses[0].text, /비밀등급/)
  await S.apply(P.boss, { ops: [{ op: 'change_type', table: id, column: 'g', kind: 'number' }], token: full.token }); assert.ok(!(await everywhere(id, [])).includes('비밀등급'), '바꾼 기록에는 값의 예를 남기지 않는다')
})
t('두 사람이 같은 프로세스를 함께 켜면 한 사람의 설계만 만들어진다', async () => {
  const key = await W.define('customer', { id: `sor_twice_${crypto.randomBytes(3).toString('hex')}`, owner: P.sales.id, name: '협력사 등록' }), a = await S.propose(P.boss, { kind: 'def', key }), n = async () => (await CAT.read(conn)).tables.length, before = await n()
  const rename = (p) => ({ ...p, ops: p.ops.map((o) => ({ ...o })) }), b = rename(await S.propose(P.sales, { kind: 'def', key }))
  assert.equal(a.version, 0); const out = await Promise.allSettled([S.confirm(P.boss, { kind: 'def', key, ...a }), S.confirm(P.boss, { kind: 'def', key, ...b })])
  assert.deepEqual(out.map((x) => x.status).sort(), ['fulfilled', 'rejected'], out.map((x) => x.reason?.message).join()); assert.equal(out.find((x) => x.reason).reason.status, 409); assert.equal(await n(), before + a.ops.filter((o) => o.op === 'add_table').length)
})
t('이름이 바뀌었거나 지워진 칸, 하나로 합쳐진 행의 값도 함께 지워진다', async () => {
  const id = await shelf('사람들', [{ id: 'n', name: 'n', label: '이름', kind: 'text' }, { id: 'tel', name: 'tel', label: '전화', kind: 'phone', sensitive: true }, { id: 'old', name: 'old', label: '옛 주소', kind: 'text', sensitive: true }, { id: 'team', name: 'team', label: '부서', kind: 'text' }], { see: 'team' })
  const a = (await add(id, { n: '가', tel: '010-1111-0001', old: '어느 길 1', team: '총무' })).id, b = (await add(id, { n: '가', tel: '010-1111-0002', team: '재무' })).id
  await S.rows.edit(P.boss, null, id, a, { vals: { tel: '010-1111-0003' } })
  await S.apply(P.boss, { ops: [{ op: 'rename_column', table: id, column: 'tel', name: 'mobile' }] })
  await S.rows.edit(P.boss, null, id, a, { vals: { tel: '010-1111-0004' } })
  await asOwner(`alter table $co."x_${id.slice(2)}" rename column mobile to hand`) // (by hand, in the database: no record of ours)
  await S.rows.edit(P.boss, null, id, a, { vals: { tel: '010-1111-0005' } })
  const p = await S.preview(P.boss, { ops: [{ op: 'drop_column', table: id, column: 'old' }] }); await S.apply(P.boss, { ops: [{ op: 'drop_column', table: id, column: 'old' }], token: p.token })
  await S.apply(P.boss, { ops: [{ op: 'add_column', table: id, column: { name: 'tel', label: '내선', kind: 'text' } }] })
  await S.rows.edit(P.boss, null, id, a, { vals: { [(await S.rows.list(P.boss, null, id)).columns.find((c) => c.label === '내선').id]: '내선 77' } })
  // somebody who doesn't manage it, and was on no case of it, is told only that something is hidden
  const h = await S.rows.history(P.other, null, id, a), seen = JSON.stringify(h)
  assert.ok(!seen.includes('010-1111') && !seen.includes('어느 길'), seen); assert.ok(seen.includes('총무') && seen.includes('내선 77'))
  assert.ok(JSON.stringify(await S.rows.history(P.boss, null, id, a)).includes('010-1111-0001'))
  await S.issues.mergeRows(P.boss, conn, await CAT.read(conn), CAT.tableOf(await CAT.read(conn), id), { keep: a, gone: b })
  await S.rows.erase(P.boss, null, id, a, {})
  const left = await everywhere(id, [a, b]); assert.ok(!left.includes('010-1111') && !left.includes('어느 길'), left); assert.ok(left.includes('총무') && left.includes('내선 77'))
})
t('사람이 고친 칸의 DB 이름이 그 뒤에 바뀌어도, 단계가 그 값을 덮어쓰지 않는다', async () => {
  const inst = await W.start(D.incident, { people: [P.ops] }), todo = await W.step(inst, D.incident, 'report', { title: '처음 제목', level: 'low' }, { by: P.ops })
  await OB.drain(on.incident.id); const id = (await sql('select row_id from $sys.cases where case_id=$1', [inst]))[0].row_id
  await S.rows.edit(P.ops, null, 't-incident', id, { vals: { 'i-title': '사람의 제목' } })
  await S.apply(P.boss, { ops: [{ op: 'rename_column', table: 't-incident', column: 'i-title', name: 'headline' }] })
  try {
    await q('update todolist set output=$2, updated_at=now() where id=$1', [todo, JSON.stringify({ [`${D.incident}_report_form`]: { title: '단계의 제목', level: 'high' } })]); await OB.drain(on.incident.id, { deep: true })
    assert.equal((await row('t-incident', id))['i-title'], '사람의 제목'); assert.ok((await S.issues.list(P.ops)).some((x) => x.kind === 'two' && x.row === id && x.sent === '단계의 제목'))
  } finally { await S.apply(P.boss, { ops: [{ op: 'rename_column', table: 't-incident', column: 'i-title', name: 'title' }] }) }
})
t('DB 에서 더한 규칙에 걸린 건은 확인할 것으로 가고, 뒤의 건은 계속 들어간다', async () => {
  await asOwner(`alter table $co.incidents add constraint one_title unique (title) deferrable initially deferred; alter table $co.incidents add constraint short_cause check (length(cause) < 10)`)
  try {
    const [a, b, c] = [await W.start(D.incident, { people: [P.ops] }), await W.start(D.incident, { people: [P.ops] }), await W.start(D.incident, { people: [P.ops] })]
    await W.step(a, D.incident, 'report', { title: '하나뿐', level: 'low' }, { by: P.ops, startedAgo: 9, endedAgo: 8 }); await W.step(b, D.incident, 'report', { title: '하나뿐', level: 'high' }, { by: P.ops, startedAgo: 7, endedAgo: 6 })
    await W.step(a, D.incident, 'fix', { cause: '열 글자가 훌쩍 넘는 까닭', done_at: '2026-12-01' }, { by: P.ops, startedAgo: 5, endedAgo: 4 }); await W.step(c, D.incident, 'report', { title: '뒤의 것', level: 'low' }, { by: P.ops, startedAgo: 3, endedAgo: 2 })
    await OB.drain(on.incident.id)
    const rowOf = async (i) => (await sql(`select s.title, s.level, s.cause, s.done_at::text as d from $co.incidents s join $sys.cases k on k.row_id=s.id where k.case_id=$1`, [i]))[0]
    assert.equal((await rowOf(c)).title, '뒤의 것'); assert.equal(await rowOf(b), undefined); assert.deepEqual([(await rowOf(a)).cause, (await rowOf(a)).d], [null, '2026-12-01'], '맞는 칸은 들어간다')
    const mine = await S.issues.list(P.ops), bad = mine.find((x) => x.kind === 'bad' && x.sent?.startsWith('열 글자')), need = mine.find((x) => x.kind === 'need' && x.refused)
    assert.equal(bad.column.label, '원인'); assert.deepEqual([need.missing.map((x) => x.id), need.was], [['i-title'], { 'i-title': '하나뿐' }])
    await S.issues.answer(P.ops, need.id, { take: 'fill', vals: { 'i-title': '둘째 것' } }); await OB.drain(on.incident.id)
    assert.deepEqual([(await rowOf(b)).title, (await rowOf(b)).level], ['둘째 것', 'high'])
    // (what was filled in is refused as well: it is asked again, with what was refused now)
    const g = await W.start(D.incident, { people: [P.ops] }); await W.step(g, D.incident, 'report', { title: '하나뿐', level: 'low' }, { by: P.ops, startedAgo: 9, endedAgo: 8 }); await OB.drain(on.incident.id)
    const asked = async () => (await S.issues.list(P.ops)).find((x) => x.kind === 'need' && x.refused); await S.issues.answer(P.ops, (await asked()).id, { take: 'fill', vals: { 'i-title': '둘째 것' } }); await OB.drain(on.incident.id)
    assert.deepEqual((await asked()).was, { 'i-title': '둘째 것' }); await S.issues.answer(P.ops, (await asked()).id, { take: 'fill', vals: { 'i-title': '셋째 것' } }); await OB.drain(on.incident.id)
    assert.equal((await rowOf(g)).title, '셋째 것'); assert.equal(await asked(), undefined)
    // (refused as it was, then made by a later step: the question goes, and so does the value it held)
    const d = await W.start(D.incident, { people: [P.ops] }); await W.step(d, D.incident, 'report', { title: '하나뿐', level: 'low' }, { by: P.ops, startedAgo: 9, endedAgo: 8 }); await OB.drain(on.incident.id)
    const held = () => q(`select state, detail from pro_sor_issues where case_id=$1 and kind='need'`, [d]); assert.equal((await held())[0].detail.was['i-title'], '하나뿐')
    await asOwner('alter table $co.incidents drop constraint one_title')
    await W.step(d, D.incident, 'fix', { done_at: '2026-12-02' }, { by: P.ops, startedAgo: 2, endedAgo: 1 }); await OB.drain(on.incident.id)
    assert.equal((await rowOf(d)).title, '하나뿐'); assert.deepEqual((await held()).map((x) => [x.state, 'was' in x.detail]), [['done', false]])
  } finally { await asOwner('alter table $co.incidents drop constraint if exists one_title; alter table $co.incidents drop constraint if exists short_cause') }
})
t('엑셀로 여는 사본은 공개 주소가 없고, 연 사람의 자리 옆에 저장된 것만 읽으며, 하루가 지나면 치운다', async () => {
  const PS = await import('../lib/privateStore.js'), id = await shelf('여는 시트', [{ id: 'a', name: 'a', label: '이름', kind: 'text' }], { see: 'team' }), r = (await add(id, { a: '전' })).id
  const o = await S.sheet.open(P.boss, null, id), key = PS.objectOfUrl(o.url).key
  assert.ok(PS.isSignedUrl(o.url)); assert.equal((await fetch(o.url)).status, 200); assert.notEqual((await fetch(o.url.replace('/object/sign/', '/object/public/').split('?')[0])).status, 200)
  // (what the editor host does: its copy beside the one it opened)
  const out = await book((await PS.bytes(key)).buf, (ws) => { ws.getCell('B2').value = '후' }), put = async (k) => { await PS.put(k, out); return PS.signedUrl(k, 60) }
  const good = await put(`${PS.dirOf(key)}/edited-sheet_1.xlsx`), elsewhere = await put(`data/${PS.seg(config.tenantId)}/${P.sales.id}/0/edited-sheet_1.xlsx`)
  for (const url of [elsewhere, o.url, `${config.supabaseUrl}/storage/v1/object/public/files/x.xlsx`, 'http://127.0.0.1:9/x', '']) await assert.rejects(S.sheet.saved(P.boss, null, id, { url, from: o.url }), (e) => e.status === 400, url)
  await assert.rejects(S.sheet.saved(P.sales, null, id, { url: good }), (e) => e.status === 400)
  const res = await S.sheet.saved(P.boss, null, id, { url: good, from: o.url }); assert.equal(res.applied, 1); assert.equal((await row(id, r)).a, '후'); assert.ok(PS.isSignedUrl(res.sheet.url))
  await S.sheet.clearCopies(0); assert.equal(await PS.exists(key), false)
})
t('보는 동안 다른 사람이 고친 칸은 덮어쓰지 않고 지금 값을 보여 준다', async () => {
  const c = await customer('규뉴물류')
  await S.rows.edit(P.boss, null, 't-customer', c.id, { vals: { 'c-name': '규뉴물류 본사' } })
  await assert.rejects(S.rows.edit(P.sales, null, 't-customer', c.id, { vals: { 'c-name': '규뉴' }, was: { 'c-name': '규뉴물류' } }), (e) => e.status === 409 && e.clash[0].now === '규뉴물류 본사')
})

// ---------- 말로 하기 ----------
t('모델이 낸 계획은 허용 목록에 대어 보고, 맞지 않으면 까닭을 돌려주어 한 번 고치게 한다', async () => {
  const seen = [], said = (list) => async (sys, user) => { seen.push(JSON.parse(user)); return list.shift() }
  const a = await S.talk.talk(P.boss, { text: '인시던트에 담당 부서를 적고 싶어' }, { chatFn: said([{ kind: 'change', ops: [{ op: 'add_column', table: 'incidents', column: { name: 'dept', label: '담당 부서', type: 'text' } }], say: '' }, { kind: 'change', ops: [{ op: 'add_column', table: 'incidents', column: { name: 'dept', label: '담당 부서', kind: 'text' } }], say: '「담당 부서」를 더할게요.' }]) })
  assert.equal(a.kind, 'change'); assert.match(a.done[0].text, /담당 부서/); assert.ok(seen[1].what_was_wrong); assert.equal((await S.rows.list(P.boss, null, 't-incident')).columns.some((c) => c.label === '담당 부서'), false, '확인하기 전에는 바뀌지 않는다')
  const b = await S.talk.talk(P.ops, { text: '고객별 인시던트 수' }, { chatFn: said([{ kind: 'query' }, { plan: { table: 'incidents', measures: [{ op: 'count' }], group: [{ column: 'customer_id' }] } }]) })
  assert.equal(b.kind, 'query'); assert.ok(b.result.rows.length)
  const c = await S.talk.talk(P.boss, { text: '다 지워' }, { chatFn: said([{ kind: 'change', ops: [{ op: 'sql', q: 'drop' }] }, { kind: 'change', ops: [{ op: 'sql', q: 'drop' }] }]) }); assert.equal(c.kind, 'say')
  assert.equal(JSON.stringify(seen).includes('연락처') && JSON.stringify(seen.at(-2)).includes('010-'), false)
  await assert.rejects(S.talk.talk(P.guest, { text: '고객 보여 줘' }, { chatFn: said([]) }), (e) => e.status === 404)
})

// ---------- 엑셀 · 합치기 ----------
const book = async (buf, fn) => { const wb = await X.readBook(buf); fn(wb.worksheets.find((w) => w.state === 'visible' || !w.state), wb); return X.bookBuffer(wb) }
t('엑셀에서 고친 칸만 들어가고, 그사이 바뀐 칸은 어느 쪽도 버리지 않으며, 없는 고객은 들어가지 않는다', async () => {
  const id = await shelf('엑셀 시험', [{ id: 'a', name: 'a', label: '이름', kind: 'text' }, { id: 'n', name: 'n', label: '수', kind: 'number' }, { id: 'c', name: 'c', label: '고객', ref: 't-customer' }, { id: 's', name: 's', label: '비밀', kind: 'text', sensitive: true }], { see: 'team' })
  const c = await customer('그느제지'), r = []; for (const x of ['하나', '둘', '셋']) r.push((await add(id, { a: x, n: 1, c: c.id, s: '숨김' })).id)
  const { buf } = await S.sheet.download(P.boss, null, id); let text = ''
  await book(buf, (ws, wb) => { text = JSON.stringify(wb.worksheets.map((w) => w.getSheetValues())) }); assert.ok(!text.includes('숨김') && text.includes('그느제지'))
  await S.rows.edit(P.boss, null, id, r[1], { vals: { a: '둘(화면)' } })
  const out = await book(buf, (ws) => { ws.getCell('C2').value = 7; ws.getCell('B3').value = '둘(엑셀)'; ws.getCell('D3').value = '모르는 회사'; ws.spliceRows(4, 1); ws.addRow([null, '넷', 4, '그느제지']) })
  const res = await S.sheet.save(P.boss, null, id, out)
  assert.equal((await row(id, r[0])).n, '7'); assert.equal((await row(id, r[1])).a, '둘(화면)'); assert.deepEqual(res.clashes.map((x) => [x.sheet, x.now]), [['둘(엑셀)', '둘(화면)']])
  assert.match(res.problems[0].why, /없는 이름/); assert.equal((await row(id, r[1])).c, c.id); assert.deepEqual(res.gone.map((g) => g.id), [r[2]]); assert.equal(res.added, 1); assert.equal((await S.rows.list(P.boss, null, id)).total, 4)
  assert.equal((await S.sheet.save(P.boss, null, id, out)).repeat, true)
  await S.sheet.settle(P.boss, null, id, { cells: res.clashes.map((x) => ({ id: x.id, column: x.column.id, value: x.sheet, now: x.now })) }); assert.equal((await row(id, r[1])).a, '둘(엑셀)')
  const other = await book((await S.sheet.download(P.other, null, id)).buf, (ws) => { ws.getCell('C2').value = 99 }), no = await S.sheet.save(P.other, null, id, other); assert.equal(no.refused, 1); assert.equal((await row(id, r[0])).n, '7')
  await assert.rejects(S.sheet.save(P.boss, null, 't-customer', out), (e) => e.code === 'reopen')
})
t('남의 엑셀을 가져올 때 어느 열이 어디로 가는지 정하고, 이미 있는 이름과 넣을 수 없는 값을 먼저 보여 준다', async () => {
  const id = await shelf('가져오기', [{ id: 'a', name: 'a', label: '이름', kind: 'text', required: true }, { id: 'n', name: 'n', label: '금액', kind: 'money' }]); await add(id, { a: '있던 것' })
  const wb = new ExcelJS.Workbook(), ws = wb.addWorksheet('목록'); ws.addRow(['거래 현황']); ws.addRow(['이름', '매출', '비고']); ws.addRows([['있던 것', 1, ''], ['새 것', '1,000원', ''], ['', 5, ''], ['틀린 것', '많음', '']]); const buf = await X.bookBuffer(wb)
  const l = await S.sheet.look(P.boss, id, buf); assert.equal(l.columns[0].to, 'a'); assert.equal(l.columns[1].to, null); assert.equal(l.rows, 4)
  const map = { a: 1, n: 2 }, p = await S.sheet.bring(P.boss, id, buf, { map }); assert.deepEqual([p.ready, p.same, p.problems.length], [1, 1, 2]); assert.equal((await S.rows.list(P.boss, null, id)).total, 1)
  await S.sheet.bring(P.boss, id, buf, { map, go: true }); assert.equal((await S.rows.list(P.boss, null, id)).total, 2)
  await assert.rejects(S.sheet.bring(P.boss, id, buf, { map, go: true }), (e) => e.code === 'repeat'); await assert.rejects(S.sheet.look(P.other, id, buf), (e) => e.status === 403)
})
t('글로 적은 고객 이름을 사람이 짝지어 고객 테이블로 합치고, 되돌릴 수 있다', async () => {
  const c = await customer('기니기계'), id = await shelf('옛 계약', [{ id: 't', name: 't', label: '제목', kind: 'text' }, { id: 'who', name: 'who', label: '고객사', kind: 'text' }])
  const [a, b, d] = [await add(id, { t: '하나', who: '기니기계' }), await add(id, { t: '둘', who: '(주)기니기계' }), await add(id, { t: '셋', who: '새로운 회사' })]
  const m = await S.namesToMatch(P.boss, { table: id, column: 'who', into: 't-customer' })
  assert.equal(m.names.find((x) => x.text === '기니기계').exact, c.id); assert.ok(m.names.find((x) => x.text === '(주)기니기계').like.some((x) => x.id === c.id))
  const ops = [{ op: 'merge_text', table: id, column: 'who', into: 't-customer', matches: [{ text: '기니기계', row: c.id }, { text: '(주)기니기계', row: c.id }, { text: '새로운 회사', row: null }], label: '고객' }]
  const p = await S.preview(P.boss, { ops }), done = await S.apply(P.boss, { ops, token: p.token }), col = (await S.rows.list(P.boss, null, id)).columns.find((x) => x.label === '고객')
  assert.equal((await row(id, b.id))[col.id], c.id); const made = (await row(id, d.id))[col.id]; assert.equal((await row('t-customer', made))['c-name'], '새로운 회사')
  const l = await S.undo(P.boss, done.id, { dry: true }); await S.undo(P.boss, done.id, { token: l.token }); assert.equal((await row(id, b.id)).who, '(주)기니기계'); void a
})

// ---------- 바깥 DB ----------
t('다른 시스템의 DB 를 읽기만으로 연결해 가리키고 통계를 내며, 접속 정보는 어디에도 보이지 않는다', async () => {
  const u = config.db, name = `sor_out_${W.stamp}`, address = `postgresql://${encodeURIComponent(u.user)}:${encodeURIComponent(u.password)}@${u.host}:${u.port}/${name}`
  await pool.query(`create database "${name}"`)
  const pg = (await import('pg')).default, db = new pg.Client({ connectionString: address }); let id
  try {
    await db.connect(); await db.query(`create table public.dept (code text primary key, title text, head text); create table public.item (no int primary key, dept_code text references public.dept(code), price numeric, made date); insert into dept values ('A','생산','김'),('B','품질','이'); insert into item values (1,'A',100,'2026-01-02'),(2,'A',50,'2026-02-03'),(3,'B',null,null)`)
    await assert.rejects(S.outside.look(P.sales, { address }), (e) => e.status === 403)
    const seen = await S.outside.look(P.boss, { address }); assert.ok(seen.schemas.find((x) => x.name === 'public').writes)
    ;({ id } = await S.outside.connect(P.boss, { name: '생산 시스템', address }))
    const secretless = JSON.stringify([await S.model(P.boss), await S.changes(P.boss), await q('select name, place, settings, last_error from pro_sor_connections where id=$1', [id])]); assert.ok(!secretless.includes(u.password) || !u.password); assert.ok(!secretless.includes(name))
    assert.ok(!(await q('select secret from pro_sor_connections where id=$1', [id]))[0].secret.includes(name))
    // (a connection that can't be made says its code only — the driver's own words have the address and the account in them)
    const [away] = await q('select * from pro_sor_connections where id=$1', [id]), wrong = { ...away, id: crypto.randomUUID(), kind: 'own' }; wrong.secret = await DB.seal(wrong.id, { ...DB.readAddress(address), user: 'nobody_here', password: 'x', port: 1 })
    await assert.rejects(DB.tx(wrong, {}, () => 1), (e) => /could not be reached/.test(e.message) && !/nobody_here|127\.|:1\b/.test(e.message)); await DB.forgetPool(wrong.id)
    assert.equal((await S.model(P.other)).places.find((p) => p.connection === id).tables.length, 0, '정하기 전에는 관리자만')
    await S.outside.describe(P.boss, id, { tables: { dept: { label: '부서', see: 'team', title: 'title', columns: { title: { label: '이름', sensitive: false }, code: { sensitive: false } } }, item: { label: '품목', see: 'team', columns: { dept_code: { label: '부서', sensitive: false }, price: { label: '값', kind: 'money', sensitive: false }, made: { sensitive: false } } } } })
    await S.outside.describe(P.boss, id, { tables: { item: { columns: { price: { sensitive: true } } } } }); assert.equal((await S.stats.run(P.other, id, { table: 'item', measures: [{ op: 'sum', column: 'price' }] })).hidden, true); await S.outside.describe(P.boss, id, { tables: { item: { columns: { price: { sensitive: false } } } } })
    const l = await S.rows.list(P.other, id, 'dept'); assert.equal(l.total, 2); assert.equal(l.rows[0].vals['name:head'], null); assert.ok((await S.rows.list(P.boss, id, 'dept')).rows[0].vals['name:head'])
    const s = await S.stats.run(P.other, id, { table: 'item', measures: [{ op: 'sum', column: 'price' }], group: [{ column: 'dept_code' }] }); assert.deepEqual(s.rows.map((r) => [r.labels[0], r.values[0]]), [['생산', '150'], ['품질', null]])
    for (const f of [() => S.rows.add(P.boss, id, 'dept', { vals: { code: 'C' } }), () => S.rows.edit(P.boss, id, 'dept', 'A', { vals: { title: 'x' } }), () => S.rows.remove(P.boss, id, 'dept', 'A'), () => S.apply(P.boss, { connection: id, ops: [{ op: 'drop_table', table: 'dept' }] })]) await assert.rejects(f(), (e) => e.status === 403)
    await assert.rejects(DB.tx({ ...(await DB.connection(id)) }, { readOnly: true }, (c) => c.query(`update public.dept set title='x'`)), (e) => e.code === '25006')
    const t1 = await shelf('부서별 요청', [{ id: 'a', name: 'a', label: '무엇', kind: 'text' }, { id: 'd', name: 'd', label: '부서', kind: 'text', far: { connection: id, table: 'dept' } }], { see: 'team' }); await add(t1, { a: '하나', d: 'A' }); await add(t1, { a: '둘', d: 'Z' })
    const g = await S.stats.run(P.other, null, { table: t1, group: [{ column: 'd' }] }); assert.deepEqual(g.rows.map((r) => r.labels[0]).sort(), ['(그 자료에 없음)', '생산'])
    assert.deepEqual((await S.pick(P.other, 'dept', { connection: id, search: '생' })).rows.map((r) => r.id), ['A'])
    await assert.rejects(S.outside.disconnect(P.boss, id), (e) => e.code === 'used')
    await db.query('alter table dept add column floor int'); assert.ok((await S.rows.list(P.boss, id, 'dept')).columns.some((c) => c.name === 'floor'))
    await assert.rejects(S.outside.look(P.boss, { address: address.replace(name, 'nope') }), (e) => e.status === 422 && !e.message.includes('127'))
    // DG-19: what is counted there says whose rows they are, and the model is told of it by its name. When it doesn't answer: its name, and no number
    assert.equal(s.source, 'outside'); assert.equal(s.from, '「생산 시스템」에 지금 있는 행으로 셌어요.'); assert.equal(s.first, null)
    const told = [], ask = (who, plan) => S.ask(who, { text: '부서마다 값이 얼마야' }, { chatFn: async (_, body) => { const x = JSON.parse(body).systems.find((y) => y.name === '생산 시스템'); told.push(x); return plan(x) } }), sum = (x) => ({ system: x.id, plan: { table: x.tables.find((y) => y.label === '품목' || y.id === 'item').id, measures: [{ op: 'sum', column: 'price' }] } })
    const got = await ask(P.other, sum); assert.equal(got.kind, 'answer'); assert.equal(got.result.rows[0].values[0], '150'); assert.match(got.result.from, /생산 시스템/)
    // (a plan that doesn't fit twice: the person is told so in plain words. What was wrong is only for the model)
    const lost = []; const no = await S.talk.talk(P.boss, { text: '층마다 값', connection: id }, { chatFn: async (_, body) => { lost.push(JSON.parse(body)); return { kind: 'query', plan: { table: 'item', measures: [{ op: 'sum', column: 'nope' }] } } } })
    assert.match(lost[1].what_was_wrong, /nope/); assert.equal(no.say, '물은 뜻을 정확히 이해하지 못했어요. 다른 말로 물어봐 주세요.'); assert.equal(no.refused, true)
    await DB.forgetPool(id); await db.end(); await pool.query(`drop database "${name}" with (force)`)
    const gone = await ask(P.other, sum); assert.equal(told.at(-1).unreachable, true); assert.equal(gone.kind, 'say'); assert.match(gone.say, /지금은 「생산 시스템」에 연결되지 않아 답하지 못해요/); assert.ok(!gone.result && !/\d/.test(gone.say))
  } finally { if (id) await DB.forgetPool(id); await db.end().catch(() => {}); await new Promise((r) => setTimeout(r, 200)); await pool.query(`drop database if exists "${name}" with (force)`).catch(() => {}) }
})
t('이 서버의 망 안 주소는 설치판이 허용하지 않으면 연결하지 않는다', async () => {
  delete process.env.PRO_SOR_PRIVATE_HOSTS
  try { for (const h of ['127.0.0.1', '10.0.0.5', '169.254.169.254', 'localhost', '[::1]']) await assert.rejects(S.outside.look(P.boss, { address: `postgresql://a:b@${h}:5432/x` }), (e) => e.code === 'address', h) } finally { process.env.PRO_SOR_PRIVATE_HOSTS = '1' }
})
t('다른 회사에서는 이 회사의 연결 · 테이블 · 통계 · 변경에 닿지 못한다', async () => {
  const { withTenant } = await import('../lib/tenant.js'), id = (await S.changes(P.boss))[0].id, st = (await S.saved.list(P.boss)).list[0].id
  await q('insert into tenants (id) values ($1) on conflict do nothing', [OTHER])
  try {
    const x = await withTenant(OTHER, async () => { const out = []; for (const f of [() => DB.connection(conn.id), () => S.rows.list(P.boss, conn.id, 't-customer'), () => S.rows.list(P.boss, null, 't-customer'), () => S.undo(P.boss, id, {}), () => S.saved.putAway(P.boss, st), () => S.binding(P.boss, on.customer.id)]) out.push(await f().then(() => 'open', (e) => e.status)); return out })
    assert.deepEqual(x, [404, 404, 404, 404, 404, 404])
  } finally { await q('delete from tenants where id=$1', [OTHER]).catch(() => {}) }
})

// ---------- 볼 수 없는 것은 어디로도 새지 않는다 (12-26 검증) ----------
t('「확인할 것」은 볼 수 없는 테이블과 남의 건의 행을 말하지 않는다', async () => {
  const a = await customer('비슷한 상사'), b = await customer('비슷한상사', {}, P.other)
  const same = (list) => list.filter((x) => x.kind === 'same' && [a.id, b.id].includes(x.row)), see = (v, roles = []) => S.apply(P.boss, { ops: [{ op: 'set_table', table: 't-customer', see: v, ...(roles.length ? { roles } : {}) }] })
  assert.ok(same(await S.issues.list(P.boss)).length, '관리하는 사람에게는 보인다')
  const was = (await CAT.read(conn)).tables.find((x) => x.id === 't-customer').see
  await see('case')
  try {
    assert.deepEqual(same(await S.issues.list(P.other)), [], '건마다 보는 테이블: 남의 건의 행이 든 「비슷한 행」은 보이지 않는다')
    assert.ok(same(await S.issues.list(P.sales)).length, '테이블을 관리하는 사람')
    await see('managers')
    assert.deepEqual((await S.issues.list(P.other)).filter((x) => x.table?.id === 't-customer' || JSON.stringify(x).includes('비슷한')), [], '관리하는 사람만 보는 테이블은 건에 함께했어도 보이지 않는다')
  } finally { await see(was) }
})
t('제안은 합칠 곳까지 모두 관리하는 사람만 받아들이고, 거절하면 짝지은 이름을 비운다', async () => {
  const from = await shelf('합칠 글', [{ id: 'mt', label: '업체 이름' }]), into = await shelf('합칠 곳', [{ id: 'mn', label: '이름' }], { title: 'mn' })
  await add(from, { mt: '사자산업' })
  await S.setOwner(P.boss, from, { kind: 'def', key: D.incident }) // (강도윤 keeps the one with the names, not the other)
  const ops = [{ op: 'merge_text', table: from, column: 'mt', into, matches: [{ text: '사자산업', row: null }], label: '업체' }]
  const { id } = await S.suggest(P.ops, { ops })
  const x = await S.change(P.ops, id); assert.equal(x.may, false)
  await assert.rejects(S.decide(P.ops, id, { yes: true, token: x.token }), (e) => e.status === 404)
  assert.equal((await S.rows.list(P.boss, null, into, {})).rows.length, 0)
  assert.ok((await S.change(P.boss, id)).may)
  await S.decide(P.boss, id, { yes: false })
  assert.ok(!JSON.stringify(await q('select ops from pro_sor_changes where id=$1', [id])).includes('사자산업'))
})
t('통계와 이음은 볼 수 없는 테이블을 없는 테이블과 같게 말한다', async () => {
  const hidden = await shelf('사장님만 아는 표', [{ id: 'hx', label: '숨은 칸' }], { see: 'managers' }), name = `x_${hidden.slice(2)}`
  const why = (table, more = {}) => S.stats.run(P.sales, null, { table, measures: [{ op: 'count' }], ...more }).then(() => 'ran', (e) => `${e.status} ${e.message.replaceAll(table, '#')}`)
  assert.equal(await why(name), await why('x_nothing')); assert.equal(await why(hidden, { group: [{ column: 'nope' }] }), await why('x_nothing', { group: [{ column: 'nope' }] }))
  await assert.rejects(S.confirm(P.sales, { kind: 'def', key: D.customer, ops: [], links: [{ step: 'register', source: 'name', table: hidden, column: 'hx' }], tables: {}, owns: [], ignored: [], queries: [] }), (e) => !e.message.includes('사장님만') && e.status < 500)
})
t('담당자의 설정 · 제안 · 거절 글 · 엑셀도 볼 수 없는 테이블의 이름과 민감한 이름을 내보내지 않는다', async () => {
  const hidden = await shelf('임원만 아는 표', [{ id: 'zx', label: '임원 칸' }], { see: 'managers' }), mineT = await shelf('내가 맡은 표', [{ id: 'yx', label: '이름' }, { id: 'ys', label: '메모' }], { title: 'yx' })
  await S.setOwner(P.boss, mineT, { kind: 'def', key: D.incident })
  await S.apply(P.boss, { ops: [{ op: 'add_relation', table: hidden, to: mineT, label: '비밀 관계' }] })
  const says = (x) => /임원|비밀 관계/.test(JSON.stringify(x))
  assert.ok(!says(await S.binding(P.ops, on.incident.id))); assert.ok(!says(await S.propose(P.ops, { kind: 'def', key: D.incident }))); assert.ok(says(await S.propose(P.boss, { kind: 'def', key: D.incident })))
  await assert.rejects(S.apply(P.ops, { ops: [{ op: 'drop_table', table: mineT }] }), (e) => e.status === 422 && !says(e.message) && !says(e.plan))
  await assert.rejects(S.apply(P.boss, { ops: [{ op: 'drop_table', table: mineT }] }), (e) => e.status === 422 && says(e.message))
  // the record of changes, and undoing: a line that names what a table points to is for the ones who may see that one
  await S.apply(P.boss, { ops: [{ op: 'add_relation', table: mineT, to: hidden, label: '윗선' }] })
  assert.ok(!says(await S.changes(P.ops))); assert.ok(says(await S.changes(P.boss)))
  // (by hand, as a column that points there; with what the administrator said of it — and a suggestion of the same is an administrator's to settle)
  await S.apply(P.boss, { ops: [{ op: 'add_column', table: mineT, column: { label: '결재자', ref: hidden } }], said: '임원만 아는 표에 이어 줘' }); assert.ok(!says(await S.changes(P.ops))); assert.ok(says(await S.changes(P.boss)))
  await q(`insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing`, [config.tenantId, P.boss.id]); const { id: sug } = await S.suggest(P.boss, { ops: [{ op: 'add_column', table: mineT, column: { label: '결재자 둘', ref: hidden } }], said: '임원만 아는 표에 하나 더' })
  assert.ok(!(await S.changes(P.ops)).some((c) => c.id === sug)); await assert.rejects(S.decide(P.ops, sug, { yes: true }), (e) => e.status === 404); await S.decide(P.boss, sug, { yes: false })
  const lent = await S.propose(P.ops, { kind: 'def', key: D.incident }), at = lent.after.tables.find((x) => x.id === mineT).columns.find((c) => c.label === '윗선'); assert.equal(at.ref.name, null)
  let sent = ''; await S.talk.talk(P.ops, { text: '몇 개야?' }, { chatFn: async (_, body) => { sent += body; return { kind: 'say', say: '네' } } }); assert.ok(sent.includes('윗선') && !sent.includes(`x_${hidden.slice(2)}`), '모델에도 보내지 않는다')
  const B = await import('../lib/sor/bind.js'), full = await CAT.read(conn); assert.ok(!JSON.stringify(await B.forModel(P.ops, conn, full, await (await import('../lib/sor/access.js')).who(P.ops), { samples: false })).includes(`x_${hidden.slice(2)}`))
  // what a table points to, on the diagram and beside its rows: a table made in the database itself is known by its own name, and is its managers' until somebody opens it
  await asOwner(`create table $co.quiet_deals (id uuid primary key default gen_random_uuid(), title text); alter table $co.x_${mineT.slice(2)} add column deal_id uuid references $co.quiet_deals(id)`)
  await q(`insert into pro_sor_connections (id, tenant_id, kind, name, schema_name, secret, place, settings, created_by, state) select $1, tenant_id, 'outside', '바깥', 'public', secret, place, '{"tables":{"secret_ledger":{"see":"managers"}}}', created_by, 'off' from pro_sor_connections where id=$2`, [crypto.randomUUID(), conn.id])
  const [far] = await q(`select id from pro_sor_connections where tenant_id=$1 and kind='outside' and name='바깥'`, [config.tenantId])
  await asOwner(`alter table $co.x_${mineT.slice(2)} add column ledger text; comment on column $co.x_${mineT.slice(2)}.ledger is '{"id":"fl","label":"원장","kind":"text","sensitive":false,"far":{"connection":"${far.id}","table":"name:secret_ledger"}}'`)
  const quiet = (x) => /quiet_deals|secret_ledger/.test(JSON.stringify(x))
  assert.ok(!quiet(await S.model(P.ops))); assert.ok(!quiet(await S.rows.list(P.ops, null, mineT))); assert.ok(!quiet(await S.binding(P.ops, on.incident.id)))
  assert.ok(quiet(await S.rows.list(P.boss, null, mineT))); assert.ok((await S.rows.list(P.ops, null, mineT)).columns.find((c) => c.id === 'fl').elsewhere)
  await q('delete from pro_sor_connections where id=$1', [far.id]); await asOwner(`alter table $co.x_${mineT.slice(2)} drop column ledger; alter table $co.x_${mineT.slice(2)} drop column deal_id`)
  const made = (await S.changes(P.boss)).find((c) => c.undo && c.done[0]?.includes('내가 맡은 표') && c.done[0].includes('만들어요'))
  await assert.rejects(S.undo(P.ops, made.id, { dry: true }), (e) => e.status === 422 && !says(e.message) && !says({ ...e })); await assert.rejects(S.undo(P.boss, made.id, { dry: true }), (e) => says(e.message))
  // a reference whose row is named by a sensitive column: not in the file, and told as left out
  await S.apply(P.boss, { ops: [{ op: 'set_column', table: hidden, column: 'zx', sensitive: true }, { op: 'set_table', table: hidden, title: 'zx' }, { op: 'add_relation', table: mineT, to: hidden, label: '담당 임원' }] })
  const boss = (await add(hidden, { zx: '홍가람' })).id, col = (await CAT.read(conn)).tables.find((x) => x.id === mineT).columns.find((c) => c.label === '담당 임원').id
  await add(mineT, { yx: '첫 행', [col]: boss })
  const f = await S.sheet.download(P.boss, null, mineT), wb = new ExcelJS.Workbook(); await wb.xlsx.load(f.buf)
  const cells = []; wb.eachSheet((ws) => ws.eachRow((r) => r.eachCell((c) => cells.push(String(c.value))))); assert.ok(cells.includes('첫 행')); assert.ok(!cells.some((c) => c.includes('홍가람')), '파일에 민감한 이름이 없다'); assert.ok((await S.sheet.open(P.boss, null, mineT)).hidden.includes('담당 임원'))
})
t('찾기 · 저장한 통계 · 이음 확인도 가려진 것을 알려 주지 않는다', async () => {
  const c = await customer('라마나바'), tid = await shelf('찾기 시험', [{ id: 'fa', label: '이름' }], { title: 'fa' })
  await S.apply(P.boss, { ops: [{ op: 'set_column', table: tid, column: 'fa', sensitive: false }, { op: 'add_relation', table: tid, to: 't-customer', label: '거래처', sensitive: true }] })
  const col = (await CAT.read(conn)).tables.find((x) => x.id === tid).columns.find((x) => x.label === '거래처').id; await add(tid, { fa: '아무 일', [col]: c.id })
  await S.apply(P.boss, { ops: [{ op: 'set_column', table: 't-customer', column: 'c-name', sensitive: false }] })
  assert.equal((await S.rows.list(P.boss, null, tid, { search: '라마나바' })).total, 1); assert.equal((await S.rows.list(P.other, null, tid, { search: '라마나바' })).total, 0)
  // a filter's words, for someone who sees only their own cases
  await S.apply(P.boss, { ops: [{ op: 'set_table', table: tid, see: 'case' }] }); const { id } = await S.saved.save(P.boss, { name: '찾기 통계', plan: { table: tid, where: [{ column: 'fa', op: 'contains', value: '아무 일' }] } })
  assert.ok(!(await S.saved.list(P.other)).list.some((x) => x.id === id)); await S.saved.putAway(P.boss, id)
  // a new column pointing to a table its confirmer can't see: as if it weren't there
  const hidden = await shelf('숨긴 곳', [{ id: 'hz', label: '칸' }], { see: 'managers' }), base = { kind: 'def', key: D.customer, links: [{ step: 'register', source: 'name', table: 't-customer', column: 'c-name' }], tables: {}, owns: ['t-customer'], ignored: [], queries: [] }
  const why = (ref) => S.confirm(P.sales, { ...base, ops: [{ op: 'add_column', table: 't-customer', column: { label: '엿보기', ref } }] }).then(() => 'made', (e) => `${e.status} ${e.message.replaceAll(ref, '#')}`)
  assert.equal(await why(hidden), await why('x_not_there'))
  assert.equal((await S.refsFor(P.guest, { kind: 'def', key: D.incident, step: 'report' })).customer.table, null); await assert.rejects(S.assertPicked(P.sales, hidden, c.id), (e) => e.status === 422 && e.code === 'reference')
})
t('이음을 확인하며 남의 테이블에 행을 만들지 못하고, 관계 너머의 민감한 숫자는 보이지 않는다', async () => {
  const mineT = await shelf('이름이 적힌 표', [{ id: 'na', label: '업체' }]); await add(mineT, { na: '몰래 산업' }); await S.setOwner(P.boss, mineT, { kind: 'def', key: D.incident })
  const before = (await S.rows.list(P.boss, null, 't-customer')).total, bind = await S.binding(P.ops, on.incident.id)
  await assert.rejects(S.confirm(P.ops, { kind: 'def', key: D.incident, ops: [{ op: 'merge_text', table: mineT, column: 'na', into: 't-customer', matches: [{ text: '몰래 산업', row: null }], label: '이은 업체' }], links: bind.links, tables: bind.tables, owns: [], ignored: [], queries: [] }), (e) => e.status === 403)
  assert.equal((await S.rows.list(P.boss, null, 't-customer')).total, before)
  await S.apply(P.boss, { ops: [{ op: 'add_column', table: 't-customer', column: { id: 'c-credit', label: '신용', kind: 'number', sensitive: true } }] })
  try {
    const c = await customer('하나뿐인 고객'); await S.rows.edit(P.boss, null, 't-customer', c.id, { vals: { 'c-credit': 987654321 }, was: {} })
    for (let i = 0; i < 4; i++) await W.run(D.incident, 'report', { customer: c.id, title: `건 ${i}`, level: 'low' }, { by: P.ops }); await OB.drain(on.incident.id)
    const plan = { table: 't-incident', measures: [{ op: 'max', path: ['i-customer'], column: 'c-credit' }], group: [{ column: 'i-customer' }] }
    const own = await S.stats.run(P.other, null, plan); assert.equal(own.limited, true); assert.ok(!JSON.stringify(own).includes('987654321')); assert.ok(JSON.stringify((await S.stats.run(P.boss, null, plan)).rows).includes('987654321'))
  } finally { const x = await S.preview(P.boss, { ops: [{ op: 'drop_column', table: 't-customer', column: 'c-credit' }] }); await S.apply(P.boss, { ops: [{ op: 'drop_column', table: 't-customer', column: 'c-credit' }], token: x.token }) }
})
t('닫은 「확인할 것」은 저절로 다시 열리지 않고, 보는 사이 또 바뀐 값은 덮지 않는다', async () => {
  await S.setOwner(P.boss, 't-incident', { kind: 'def', key: D.sales })
  try {
    const i = await W.run(D.incident, 'report', { title: '주인이 바뀐 때', level: 'low' }, { by: P.ops }); await OB.drain(on.incident.id)
    const of = async () => (await q(`select id, state, answer from pro_sor_issues where case_id=$1 and kind='not_owner'`, [i])); const [x] = await of(); await S.issues.answer(P.boss, x.id, { take: 'keep' })
    await OB.reopen(conn); await OB.drain(on.incident.id, { deep: true }); assert.deepEqual((await of()).map((r) => [r.state, r.answer.take]), [['done', 'keep']])
  } finally { await S.setOwner(P.boss, 't-incident', { kind: 'def', key: D.incident }) }
  const c = await customer('겹친 고객'), [{ id: todo }] = await q(`select id::text as id from todolist where proc_inst_id=$1`, [c.inst])
  await S.rows.edit(P.sales, null, 't-customer', c.id, { vals: { 'c-name': '사람이 고친 이름' }, was: { 'c-name': '겹친 고객' } })
  await q(`update todolist set output=$2, updated_at=now() where id::text=$1`, [todo, JSON.stringify({ [`${D.customer}_register_form`]: { name: '단계가 다시 낸 이름', grade: 'normal' } })]); await OB.drain(on.customer.id, { deep: true })
  const two = (await S.issues.list(P.sales)).find((x) => x.kind === 'two' && x.row === c.id); assert.ok(two); await S.rows.edit(P.sales, null, 't-customer', c.id, { vals: { 'c-name': '또 고친 이름' }, was: {} })
  await assert.rejects(S.issues.answer(P.sales, two.id, { take: 'sent' }), (e) => e.status === 409); assert.equal((await row('t-customer', c.id))['c-name'], '또 고친 이름')
  assert.equal((await S.issues.list(P.sales)).find((x) => x.id === two.id).now, '또 고친 이름'); await S.issues.answer(P.sales, two.id, { take: 'sent' }); assert.equal((await row('t-customer', c.id))['c-name'], '단계가 다시 낸 이름')
})
