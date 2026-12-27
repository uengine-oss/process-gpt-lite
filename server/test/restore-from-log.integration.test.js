// 지난날의 표를 변경 기록으로 만들기(change restore-from-change-log)를 실제 DB 로. 그날 뜬 사본이 정답이고, 한 칸이라도 다르면 실패다.
//   RL-01 고치기 · 더하기 · 지우기 · 지웠다 되살리기   RL-02 구조를 바꾼 날   RL-03 개인정보를 지운 행   RL-04 관계와 합치기   RL-05 시트 · SQL
//   RL-06 이레   RL-07 되돌리고 다시 되돌리기   RL-08 그날 열려 있던 트랜잭션   RL-09 기록이 끊기거나 기록 밖에서 바뀌면 만들지 않는다
// 이 시험만의 회사를 만들고 만든 것만 지운다. Run: node --test --experimental-test-module-mocks test/restore-from-log.integration.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import * as F from './fixtures/sor.mjs'

await F.env()
const S = await import('../lib/sor/index.js'), CH = await import('../lib/sor/change.js'), DB = await import('../lib/sor/db.js'), PA = await import('../lib/sor/past.js'), I = await import('../lib/sor/issues.js'), CAT = await import('../lib/sor/catalog.js')
const { q, pool } = await import('../lib/supa.js')
const [{ ok }] = await q(`select to_regclass('public.pro_sor_connections') is not null as ok`).catch(() => [{ ok: false }])
const skip = ok ? false : '회사 자료 표가 없는 DB(095 를 돌리지 않음)', t = (n, f) => test(n, { skip }, f)
const W = ok ? await F.world() : null, boss = W?.admin
let conn
if (ok) conn = await (await import('../lib/sor/provision.js')).ensureHome(boss)
const $ = (s) => s.replaceAll('$co', `"${conn.schema_name}"`).replaceAll('$sys', `"${conn.schema_name}_sys"`)
const sql = (s, p = []) => pool.query($(s), p).then((r) => r.rows), asOwner = (s) => DB.tx(conn, { role: 'own' }, (c) => c.query($(s)))
const change = (ops, more = {}) => S.preview(boss, { ops }).then((v) => S.apply(boss, { ops, token: v.token, ...more }))
const shelf = async (columns, name = '표') => { const k = crypto.randomBytes(3).toString('hex'), id = `x-${k}`; await change([{ op: 'add_table', id, name: `x_${k}`, label: `${name} ${k}`, columns }]); return { id, name: `x_${k}` } }
const add = (x, vals) => S.rows.add(boss, null, x.id, { vals }).then((r) => r.id), edit = (x, id, vals) => S.rows.edit(boss, null, x.id, id, { vals })
const day = async () => { const r = await CH.daily(conn, { now: true }); return r.marked }
// every table of that day against the set taken that day → {label: 'now' | 'copy' | 'base' | why}
async function look(id, { must = true } = {}) {
  return DB.tx(conn, { role: 'own', readOnly: true, snapshot: true, statementMs: 60_000 }, async (c) => {
    const [m] = await PA.marks(c, conn, 'id = $1', [id]), out = {}
    for (const b of (await c.query($('select * from $sys.backups where change_id=$1'), [id])).rows) {
      const x = m.shape.find((y) => y.id === b.table_id), w = await PA.way(c, conn, m, x)
      out[b.table_id] = w.from || w.why
      if (!w.from) { if (must) assert.fail(`${x.label}: ${w.why}`); continue }
      const r = await PA.compare(c, x, PA.rowsSql(conn, m, x, w), $(`$sys."${b.copy}"`))
      assert.equal(r.rows, Number(b.rows)); assert.deepEqual([r.wrong, r.detail], [0, null], `${x.label} (${w.from})`)
    }
    return out
  })
}
test.after(async () => { if (ok) await W.clean(); await pool.end() })
const COLS = [{ id: 'a', name: 'a', label: '이름', kind: 'text', required: true }, { id: 'n', name: 'n', label: '금액', kind: 'money', unit: 'KRW' }, { id: 'd', name: 'd', label: '날', kind: 'date' }, { id: 'c', name: 'c', label: '단계', kind: 'choice', choices: ['가', '나', '다'] }, { id: 'f', name: 'f', label: '파일', kind: 'file' }, { id: 'p', name: 'p', label: '연락처', kind: 'phone', sensitive: true }]

t('RL-01 고치고 더하고 지운 뒤, 지웠다가 되살린 뒤에도 그날의 표가 나온다', async () => {
  const x = await shelf(COLS), ids = []
  for (let i = 0; i < 12; i++) ids.push(await add(x, { a: `행 ${i}`, n: `${i}.50`, d: '2026-12-01', c: i % 2 ? '가' : null, f: i % 3 ? null : { name: '견적.pdf', url: 'https://example.test/a' } }))
  const d1 = await day()
  await edit(x, ids[0], { n: 7 }); await edit(x, ids[0], { n: 9, c: '다' }); await edit(x, ids[1], { c: null }); await add(x, { a: '새 행' }); await S.rows.remove(boss, null, x.id, ids[2])
  // gone, and in again with the same number and other values — and changed once more
  const [was] = await sql(`select * from $co.${x.name} where id=$1`, [ids[4]]); await S.rows.remove(boss, null, x.id, ids[4])
  await sql(`insert into $co.${x.name} (id, a, n, c) values ($1,'다시',$2,'나')`, [was.id, 5]); await edit(x, ids[4], { d: '2026-12-09', c: '가' })
  const d2 = await day(); await edit(x, ids[5], { a: '또' }); await S.rows.remove(boss, null, x.id, ids[4])
  assert.equal((await look(d1))[x.id], 'now'); await look(d2)
})
t('RL-01b 지운 행의 파일 칸에 든 빈 값도 그대로 나온다', async () => {
  const x = await shelf(COLS), id = await add(x, { a: '행' }); await sql(`update $co.${x.name} set f='{"name":"도면","url":null}' where id=$1`, [id])
  const d1 = await day(); await S.rows.remove(boss, null, x.id, id); await look(d1)
})

t('RL-02 칸을 더하고 이름을 바꾸고 종류를 바꾸고 지운 날의 앞뒤, 테이블을 지운 날의 앞', async () => {
  const x = await shelf(COLS), ids = []
  for (let i = 0; i < 6; i++) ids.push(await add(x, { a: `행 ${i}`, n: i, p: `010-0000-000${i}` }))
  const days = [await day()], step = async (ops) => { await edit(x, ids[0], { a: `행 ${days.length}` }); const r = await change(ops); days.push(await day()); await edit(x, ids[1], { a: `뒤 ${days.length}` }); return r }
  await step([{ op: 'add_column', table: x.id, column: { id: 'z', name: 'z', label: '메모', kind: 'text' } }]); await edit(x, ids[2], { z: '적음' })
  await step([{ op: 'rename_column', table: x.id, column: 'a', name: 'title' }])
  await step([{ op: 'change_type', table: x.id, column: 'n', kind: 'text' }]); await edit(x, ids[3], { n: '열둘' })
  await step([{ op: 'change_type', table: x.id, column: 'n', kind: 'money' }])
  await step([{ op: 'set_column', table: x.id, column: 'c', choices: ['가', '라'] }])
  await step([{ op: 'drop_column', table: x.id, column: 'p' }])
  await step([{ op: 'add_column', table: x.id, column: { id: 'p2', name: 'p', label: '새 연락처', kind: 'phone' } }]); await edit(x, ids[4], { p2: '010-1111-1111' })
  await step([{ op: 'rename_table', table: x.id, name: `${x.name}_b` }])
  const last = days.at(-1); await change([{ op: 'drop_table', table: x.id }])
  const got = []; for (const d of days) got.push((await look(d))[x.id]); assert.deepEqual([...new Set(got)], ['copy']); assert.ok(last)
})

t('RL-03 개인정보를 지운 칸은 그날의 표에서도 비고, 나머지 칸은 그대로다', async () => {
  const x = await shelf(COLS), a = await add(x, { a: '가', p: '010-1234-5678', n: 1 }), b = await add(x, { a: '나', p: '010-9999-0000', n: 2 })
  const d1 = await day(); await edit(x, a, { p: '010-5555-5555', n: 3 }); await change([{ op: 'rename_column', table: x.id, column: 'p', name: 'tel' }]); const d2 = await day()
  await S.rows.erase(boss, null, x.id, a, { columns: ['p'] }); await edit(x, a, { n: 4 }); const d3 = await day(); await edit(x, a, { p: '010-2222-2222' }); await S.rows.remove(boss, null, x.id, b)
  for (const d of [d1, d2, d3]) await look(d)
  const m = await DB.tx(conn, { role: 'own', readOnly: true }, async (c) => { const [k] = await PA.marks(c, conn, 'id=$1', [d1]), y = k.shape.find((z) => z.id === x.id); return (await c.query(PA.rowsSql(conn, k, y, await PA.way(c, conn, k, y)))).rows })
  assert.equal(m.find((r) => r.id === a).p, null); assert.equal(m.find((r) => r.id === a).n, '1'); assert.equal(m.find((r) => r.id === b).p, '010-9999-0000')
})
t('RL-04 여러 테이블이 이어지고 두 행을 하나로 합쳐도 그날의 관계가 맞는다. 합친 사람의 개인정보를 지운 뒤에도', async () => {
  const c0 = await shelf([{ id: 'nm', name: 'nm', label: '이름', kind: 'text', required: true }, { id: 'ph', name: 'ph', label: '연락처', kind: 'phone', sensitive: true }], '고객'), o = await shelf([{ id: 'who', name: 'who', label: '고객', ref: c0.id }, { id: 'su', name: 'su', label: '건명', kind: 'text' }], '건')
  const keep = await add(c0, { nm: '가나정밀' }), gone = await add(c0, { nm: '가나 정밀', ph: '010-3333-3333' }); for (let i = 0; i < 4; i++) await add(o, { who: i % 2 ? keep : gone, su: `건 ${i}` })
  const d1 = await day(); await I.mergeRows(boss, conn, await CAT.read(conn), CAT.tableOf(await CAT.read(conn), c0.id), { keep, gone }); const d2 = await day()
  await look(d1); await S.rows.erase(boss, null, c0.id, keep, { columns: ['ph'] }); await look(d1); await look(d2)
  // the two tables of that day, made from the log, still point at each other
  const n = await DB.tx(conn, { role: 'own', readOnly: true, snapshot: true }, async (c) => { const [m] = await PA.marks(c, conn, 'id=$1', [d1]), of = async (id) => { const y = m.shape.find((z) => z.id === id); return PA.rowsSql(conn, m, y, await PA.way(c, conn, m, y)) }; return (await c.query(`select count(*)::int as all, count(k.id)::int as met, count(distinct k.id)::int as two from (${await of(o.id)}) s left join (${await of(c0.id)}) k on k.id = s.who`)).rows[0] })
  assert.deepEqual(n, { all: 4, met: 4, two: 2 })
  // names written as text, turned into rows of the other table
  const w = await shelf([{ id: 'by', name: 'by', label: '업체', kind: 'text' }, { id: 'k', name: 'k', label: '건', kind: 'text' }], '글'); await add(w, { by: '새 업체', k: '1' }); await add(w, { by: '가나정밀', k: '2' })
  const d3 = await day(); await change([{ op: 'merge_text', table: w.id, column: 'by', into: c0.id, matches: [{ text: '새 업체', row: null }, { text: '가나정밀', row: keep }], label: '거래처' }]); const d4 = await day(); await add(w, { k: '3' }); await look(d3); await look(d4)
})
t('RL-05 엑셀 시트와 SQL 로 바로 바꾼 값', async () => {
  const x = await shelf(COLS), ids = []; for (let i = 0; i < 5; i++) ids.push(await add(x, { a: `행 ${i}`, n: i }))
  const d1 = await day()
  await DB.tx(conn, { act: { via: 'sheet', actor: boss.id, name: boss.name } }, async (c) => { await c.query($(`update $co.${x.name} set n = n + 100, c = '가' where n < 3`)) })
  await sql(`update $co.${x.name} set a = a || '!', n = null`); await sql(`delete from $co.${x.name} where a like '행 4%'`); await sql(`insert into $co.${x.name} (a, n) select 'SQL ' || i, i from generate_series(1, 20) i`)
  const d2 = await day(); await sql(`update $co.${x.name} set n = 1.10 where a = 'SQL 1'`); await look(d1); await look(d2)
})
t('RL-06 이레 동안 날마다 바뀐 표를 하루마다 되짚는다', async () => {
  const x = await shelf(COLS); let ids = []; for (let i = 0; i < 40; i++) ids.push(await add(x, { a: `행 ${i}`, n: i }))
  const days = []
  for (let k = 0; k < 7; k++) { days.push(await day()); for (let i = 0; i < 8; i++) await edit(x, ids[(k * 5 + i) % ids.length], { n: k * 100 + i, c: '가나다'[k % 3] }); await S.rows.remove(boss, null, x.id, ids.shift()); ids.push(await add(x, { a: `새 ${k}` })) }
  for (const d of days) assert.equal((await look(d))[x.id], 'now')
})
t('RL-07 되돌린 뒤, 다시 바꾸고 다시 되돌린 뒤에도 사이의 날들이 모두 나온다', async () => {
  const x = await shelf(COLS), a = await add(x, { a: '가', n: 1, p: '010' }), b = await add(x, { a: '나', n: 2 }), days = [await day()]
  const back = async (id, values) => { const v = await S.undo(boss, id, { values, dry: true }); return S.undo(boss, id, { values, token: v.token }) }
  const one = await change([{ op: 'drop_column', table: x.id, column: 'n' }]); await edit(x, a, { a: '가2' }); days.push(await day())
  await back(one.id, true); days.push(await day()); await edit(x, b, { n: 22 }); days.push(await day())
  const two = await change([{ op: 'change_type', table: x.id, column: 'n', kind: 'text' }]); await edit(x, b, { n: '스물' }); days.push(await day()); await back(two.id, false); days.push(await day())
  const three = await change([{ op: 'drop_table', table: x.id }]); await back(three.id, true); days.push(await day()); await edit(x, a, { a: '끝' })
  for (const d of days) await look(d)
})
t('RL-08 그날의 표시를 할 때 아직 끝나지 않은 고침은 그날의 표에 들어 있지 않다', async () => {
  const x = await shelf(COLS), a = await add(x, { a: '가', n: 1 }), b = await add(x, { a: '나', n: 2 }), c = await pool.connect()
  try {
    await c.query('begin'); await c.query($(`update $co.${x.name} set n = 50 where id=$1`), [a]); await c.query($(`insert into $co.${x.name} (a) values ('늦은 행')`))
    await edit(x, b, { n: 3 }); const d = await day(); await c.query('commit'); assert.equal((await look(d))[x.id], 'now')
  } finally { c.release() }
})
t('RL-09 기록이 끊겼거나 기록 밖에서 바뀐 표는 만들지 않고 까닭을 말한다. 그 뒤의 날은 다시 된다', async () => {
  const x = await shelf(COLS), y = await shelf(COLS), z = await shelf(COLS), w = await shelf(COLS); for (const k of [x, y, z, w]) await add(k, { a: '가', n: 1 })
  const d1 = await day()
  await asOwner(`truncate $co.${x.name}`); await asOwner(`alter table $co.${y.name} drop column n`); await asOwner(`alter table $co.${z.name} disable trigger sor_update`); await asOwner(`alter table $co.${w.name} drop column n; alter table $co.${w.name} add column n numeric`)
  const r = await look(d1, { must: false }); assert.deepEqual([r[x.id], r[y.id], r[z.id], r[w.id]], ['gap', 'structure', 'off', 'structure'])
  await add(x, { a: '새로' }); const d2 = await day(); await add(x, { a: '또' }); assert.equal((await look(d2, { must: false }))[x.id], 'now')
  await asOwner(`alter table $co.${z.name} enable trigger sor_update`)
  assert.equal((await look(d1, { must: false }))[z.id], 'off', '꺼져 있던 날이 사이에 있다')
})
