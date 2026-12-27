// 기준 사본 한 벌과 날마다 견주기(change restore-from-change-log)를 실제 DB 와 저장소로.
//   KB-01 뜨고 되읽기 · 잠금   KB-02 기록이 끊긴 날을 메움(앞으로 · 뒤로)   KB-03 개인정보를 지우면 버림   KB-04 넘치면 남기지 않음
//   KB-05 견주기: 같음 · 다름 · 알림 · 값은 남지 않음   KB-06 한도 · 나눠 보기 · 서버 둘   KB-07 사본을 멈추는 기준   KB-08 옛 집 올리기와 하루의 차례
//   KB-09 지난날의 표 꺼내기   KB-10 관리자만   KB-11 회사가 가진 DB   KB-12 뜨는 사이의 지우기
// 이 시험만의 회사를 만들고 만든 것만 지운다. Run: node --test --experimental-test-module-mocks test/keep-base-and-check.integration.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import * as F from './fixtures/sor.mjs'

await F.env()
const S = await import('../lib/sor/index.js'), CH = await import('../lib/sor/change.js'), DB = await import('../lib/sor/db.js'), PA = await import('../lib/sor/past.js'), BA = await import('../lib/sor/base.js'), CK = await import('../lib/sor/check.js'), PV = await import('../lib/sor/provision.js'), OB = await import('../lib/sor/outbox.js')
const { q, pool, admin } = await import('../lib/supa.js'), PS = await import('../lib/privateStore.js'), { config } = await import('../config.js')
const [{ ok }] = await q(`select to_regclass('public.pro_sor_connections') is not null as ok`).catch(() => [{ ok: false }])
const skip = ok ? false : '회사 자료 표가 없는 DB(095 를 돌리지 않음)', t = (n, f) => test(n, { skip }, f)
const W = ok ? await F.world() : null, boss = W?.admin
const conn = ok ? await PV.ensureHome(boss) : null
const $ = (s) => s.replaceAll('$co', `"${conn.schema_name}"`).replaceAll('$sys', `"${conn.schema_name}_sys"`)
const sql = (s, p = []) => pool.query($(s), p).then((r) => r.rows), own = (fn, more = {}) => DB.tx(conn, { role: 'own', statementMs: 60_000, ...more }, fn)
const change = (ops) => S.preview(boss, { ops }).then((v) => S.apply(boss, { ops, token: v.token }))
const COLS = [{ id: 'a', name: 'a', label: '이름', kind: 'text', required: true }, { id: 'n', name: 'n', label: '금액', kind: 'money', unit: 'KRW' }, { id: 'd', name: 'd', label: '날', kind: 'date' }, { id: 'ts', name: 'ts', label: '때', kind: 'datetime' }, { id: 'f', name: 'f', label: '파일', kind: 'file' }, { id: 'p', name: 'p', label: '연락처', kind: 'phone', sensitive: true }, { id: 'k', name: 'k', label: '확인', kind: 'checkbox' }]
const shelf = async (columns = COLS) => { const k = crypto.randomBytes(3).toString('hex'), id = `x-${k}`; await change([{ op: 'add_table', id, name: `x_${k}`, label: `표 ${k}`, columns }]); return { id, name: `x_${k}`, label: `표 ${k}` } }
const add = (x, vals) => S.rows.add(boss, null, x.id, { vals }).then((r) => r.id), edit = (x, id, vals) => S.rows.edit(boss, null, x.id, id, { vals })
const day = async () => (await CH.daily(conn, { now: true })).marked
const latest = () => own((c) => BA.latest(c, conn)), objects = () => q(`select name from storage.objects where bucket_id=$1 and starts_with(name, $2)`, [PS.BUCKET, `company-data/${PS.seg(conn.tenant_id)}/${conn.id}/`]).then((r) => r.map((x) => x.name))
// one table of one day against the set of that day, with the kept set at hand
const look = (id, x) => own(async (c) => {
  const b = await BA.latest(c, conn), base = b && await BA.load(c, conn, b), [m] = await PA.marks(c, conn, 'id=$1', [id]), t = m.shape.find((y) => y.id === x.id), w = await PA.way(c, conn, m, t, { base })
  if (!w.from) return w.why
  const { rows: [k] } = await c.query($('select copy from $sys.backups where change_id=$1 and table_id=$2'), [id, x.id]), r = await PA.compare(c, t, PA.rowsSql(conn, m, t, w), $(`$sys."${k.copy}"`))
  assert.deepEqual([r.wrong, r.detail], [0, null]); return w.from + (w.from === 'base' ? (w.back ? ' back' : ' on') : '')
}, { snapshot: true })
test.after(async () => { if (ok) { await BA.discard([{ place: 'files', parts: [{ keys: await objects() }] }]); await W.clean() } await pool.end() })

t('KB-01 기준 사본은 압축하고 잠가 비공개 저장소에 두고, 되읽으면 한 칸도 다르지 않다', async () => {
  const x = await shelf(), e = await shelf(); await sql(`insert into $co.${x.name} (a, n, d, ts, f, p, k) select '행 ' || i || E'\\n"줄"', i * 1.10, '2026-01-01'::date + i, now() - i * interval '1.000001 hour', jsonb_build_object('name', i, 'url', null), '010-0000-' || lpad(i::text, 4, '0'), i % 2 = 0 from generate_series(1, 5000) i`)
  assert.ok(e); const r = await BA.take(conn); assert.equal(r.rows, 5000); assert.ok(r.bytes < r.raw / 3)
  const keys = await objects(); assert.equal(keys.length, 1)
  const raw = (await PS.bytes(keys[0])).buf; assert.ok(!raw.includes('010-0000') && raw.readUInt16BE(0) !== 0x1f8b)
  for (const u of [`object/public/${PS.BUCKET}/${keys[0]}`, `object/${PS.BUCKET}/${keys[0]}`, `object/authenticated/${PS.BUCKET}/${keys[0]}`]) { const a = await fetch(`${config.supabaseUrl}/storage/v1/${u}`, { headers: { apikey: config.anonKey || '', Authorization: `Bearer ${config.anonKey || ''}` } }); assert.ok(a.status >= 400, `${u}: ${a.status}`) }
  await own(async (c) => { const b = await BA.load(c, conn, await BA.latest(c, conn)), z = b.tables.get(x.id); const { rows: [n] } = await c.query($(`select count(*)::int as n from (select * from $co.${x.name} except select * from ${z.rel}) k`)); assert.equal(n.n, 0); assert.equal((await c.query(`select count(*)::int as n from ${z.rel}`)).rows[0].n, 5000) })
  // one set only, and its files with it
  await BA.take(conn); assert.equal((await objects()).length, 1); assert.notEqual((await objects())[0], keys[0]); assert.equal((await sql('select count(*)::int as n from $sys.bases'))[0].n, 1)
  // a key moved to another set's place does not open it
  const b = await latest(); await assert.rejects(own((c) => BA.load(c, conn, { ...b, parts: b.parts.map((p) => ({ ...p, keys: p.keys.map(() => 'company-data/x/y/z') })) })))
})
t('KB-02 기록이 끊겨 만들 수 없던 날도 기준 사본에서 앞으로, 뒤로 이어 만든다', async () => {
  const x = await shelf(), ids = []; for (let i = 0; i < 8; i++) ids.push(await add(x, { a: `행 ${i}`, n: i, p: `010-${i}` }))
  const before = await day(); await edit(x, ids[0], { n: 70 }); await S.rows.remove(boss, null, x.id, ids[1]); await BA.take(conn)
  await edit(x, ids[2], { n: null, a: '고침' }); await S.rows.remove(boss, null, x.id, ids[3]); await sql(`insert into $co.${x.name} (id, a) values ($1, '다시')`, [ids[3]]); await add(x, { a: '새', f: { name: '가', url: '' } }); const after = await day()
  await own((c) => c.query($(`truncate $co.${x.name}`)))
  assert.equal(await look(before, x), 'base back'); assert.equal(await look(after, x), 'base on')
})
t('KB-03 개인정보를 지우면 기준 사본은 그 자리에서 버려지고, 뜨는 사이에 지웠으면 뜬 것도 버린다', async () => {
  const x = await shelf(), a = await add(x, { a: '가', p: '010-1234-5678' }); await BA.take(conn); const was = await objects(); assert.ok(was.length >= 1)
  await S.rows.erase(boss, null, x.id, a, { columns: ['p'] })
  assert.equal(await latest(), null); assert.deepEqual(await objects(), [])
  await BA.take(conn); assert.equal((await latest()).stale, true, '방금 지웠으므로 다시 떠야 한다'); assert.equal(await BA.dropStale(conn), 1); assert.deepEqual(await objects(), [])
  await sql(`update $sys.erased set at = now() - interval '1 hour'`); await BA.take(conn); assert.equal((await latest()).stale, false); assert.equal(await BA.dropStale(conn), 0)
})
t('KB-04 크기나 시간이 넘치면 뜨다 만 파일을 남기지 않고, 있던 기준 사본은 그대로다', async () => {
  const had = await objects()
  await assert.rejects(BA.take(conn, { max: 10 }), (e) => e.late === 'size'); await assert.rejects(BA.take(conn, { ms: -1 }), (e) => e.late === 'time')
  assert.deepEqual(await objects(), had)
  // a file nobody speaks of (a server that stopped halfway) is swept after an hour; the set's own is not
  const lost = `company-data/${PS.seg(conn.tenant_id)}/${conn.id}/${crypto.randomUUID()}/0/0`; await PS.put(lost, Buffer.from('x')); assert.equal(await BA.sweep(conn), 0)
  await q(`update storage.objects set created_at = now() - interval '2 hours' where bucket_id=$1 and starts_with(name, 'company-data/')`, [PS.BUCKET]); assert.equal(await BA.sweep(conn), 1); assert.deepEqual(await objects(), had)
})
t('KB-05 날마다 견주어 같으면 같다고 적고, 다르면 관리자에게 한 번 알린다. 값은 남지 않는다', async () => {
  const x = await shelf(), a = await add(x, { a: '비밀 이름', n: 1, p: '010-7777-7777' }); const d1 = await day(); await edit(x, a, { n: 2 }); await day()
  const r = await CK.look(conn); assert.ok(r.every((k) => k.result === 'same' || k.result === 'unreachable')); assert.equal(r.find((k) => k.table === x.id && k.kind === 'day').result, 'same'); assert.ok(r.some((k) => k.kind === 'week'))
  assert.equal(await CK.look(conn), null, '하루 사본 한 벌에 한 번')
  // the set of that day is not what the log says
  const [b] = await sql('select copy from $sys.backups where change_id=$1 and table_id=$2', [d1, x.id]); await sql(`update $sys."${b.copy}" set n = 999`)
  const bad = (await CK.look(conn, { now: true })).filter((k) => k.table === x.id); assert.equal(bad[0].result, 'different'); assert.deepEqual([bad[0].wrong, bad[0].detail], [1, { missing: 0, extra: 0, columns: { n: 1 } }]); await CK.look(conn, { now: true })
  const told = await q(`select user_id, title, description, url from notifications where tenant_id=$1 and type='company_data'`, [F.TENANT]); assert.equal(told.length, 1); assert.equal(told[0].user_id, boss.id); assert.ok(told[0].description.includes(x.label))
  const kept = JSON.stringify([told, await sql('select * from $sys.checks')]); assert.ok(!/비밀 이름|010-7777|999/.test(kept.replace(/[0-9a-f-]{36}/g, '')))
  assert.equal((await sql(`select n::int as n from $co.${x.name} where id=$1`, [a]))[0].n, 2); await sql(`update $sys."${b.copy}" set n = 1`)
})
t('KB-06 큰 표는 나누어 보고, 시간이 다 되면 늦었다고 적고 다음에 먼저 본다. 서버가 둘이면 하나만 한다', async () => {
  const x = await shelf(); await sql(`insert into $co.${x.name} (a, n) select '행 ' || i, i from generate_series(1, 900) i`); await day(); await sql(`update $co.${x.name} set n = n + 1`); await day()
  const was = CK.LIMIT.rows; CK.LIMIT.rows = 300
  try {
    const r = (await CK.look(conn, { now: true })).find((k) => k.table === x.id); assert.equal(r.result, 'same'); assert.equal(r.slices, 3); assert.ok(r.rows > 200 && r.rows < 400, String(r.rows))
    // whatever days it is looked at, the shares come round one after another
    const parts = [r.part]; for (let k = 0; k < 2; k++) parts.push((await CK.look(conn, { now: true })).find((z) => z.table === x.id).part); assert.deepEqual(parts.sort(), [0, 1, 2])
    // the shares together are the whole table, each row once
    let n = 0; const [m] = await own((c) => PA.marks(c, conn, `copied and id in (select change_id from ${$('$sys')}.backups where table_id = $1)`, [x.id])), y = m.shape.find((z) => z.id === x.id), [b] = await sql('select copy from $sys.backups where change_id=$1 and table_id=$2', [m.id, x.id])
    for (let k = 0; k < 3; k++) n += await own(async (c) => { const slice = { of: 3, n: k }, z = await PA.compare(c, y, PA.rowsSql(conn, m, y, await PA.way(c, conn, m, y), { slice }), $(`$sys."${b.copy}"`), { slice }); assert.equal(z.wrong, 0); return z.rows })
    assert.equal(n, 900)
  } finally { CK.LIMIT.rows = was }
  assert.ok((await CK.look(conn, { now: true, seconds: 0 })).every((k) => k.result === 'late'))
  await day(); const both = await Promise.all([CK.look(conn), CK.look(conn)]); assert.equal(both.filter(Boolean).length, 1)
})
t('KB-07 설정을 켜고, 열나흘 모든 표가 맞고, 기준 사본도 맞아야 사본을 멈춘다. 있던 사본은 지우지 않고, 어긋나면 다시 뜬다', async () => {
  await sql('delete from $sys.checks'); await BA.take(conn); await day(); await sql(`update $sys.erased set at = now() - interval '1 hour'`)
  const [{ shape }] = await sql('select shape from $sys.marks order by at desc limit 1')
  const seen = (ago, kind = 'day', result = 'same', list = shape) => sql(`insert into $sys.checks (at, kind, table_id, label, result) select now() - make_interval(days => $1), $2, x->>'id', x->>'label', $3 from jsonb_array_elements($4::jsonb) x`, [ago, kind, result, JSON.stringify(list)])
  for (let i = 0; i < 13; i++) await seen(i)
  let s = await CK.state(conn); assert.deepEqual([s.ok, s.days], [false, 13]); await seen(13); assert.equal((await CK.state(conn)).ok, false, '이레가 지난 기준 사본을 아직 견주지 않았다')
  await seen(2, 'base', 'same', shape.slice(1)); assert.deepEqual((await CK.state(conn)).unseen.map((x) => x.id), [shape[0].id], '테이블마다 본다'); await seen(16, 'base', 'same', [shape[0]]); assert.equal((await CK.state(conn)).ok, false, '기준 사본은 최근에 견준 것이어야 한다'); await seen(2, 'base', 'same', [shape[0]]); s = await CK.state(conn); assert.deepEqual([s.ok, s.days, s.unseen], [true, 14, []])
  assert.equal(await CK.copies(conn), true, '설정의 기본은 끔이다'); process.env.PRO_SOR_DAILY_STOP = '1'
  try {
    assert.equal(await CK.copies(conn), false)
    const n = (await sql(`select count(*)::int as n from $sys.backups where kind='daily'`))[0].n; await CH.daily(conn, { copies: false, now: true }); assert.equal((await sql(`select count(*)::int as n from $sys.backups where kind='daily'`))[0].n, n)
    // (a table looked at in 7 shares, five of them again and again: days enough, never whole)
    await sql('update $sys.checks set slices = 7, part = id % 5 where table_id = $1', [shape[0].id]); s = await CK.state(conn); assert.equal(s.ok, false); assert.deepEqual(s.unseen.map((x) => x.id), [shape[0].id]); await sql('update $sys.checks set slices = 1, part = 0')
    await seen(0, 'day', 'late'); assert.equal((await CK.state(conn)).ok, true, '늦은 것은 어긋난 것이 아니다')
    await sql(`insert into $sys.checks (kind, table_id, label, result, wrong) values ('base', $1, '표', 'different', 1)`, [shape[0].id]); s = await CK.state(conn); assert.deepEqual([s.ok, s.days, s.different.length], [false, 0, 1]); assert.equal(await CK.copies(conn), true)
  } finally { delete process.env.PRO_SOR_DAILY_STOP; await sql('delete from $sys.checks') }
})
t('KB-08 이 변경 앞에 만든 집은 스스로 올라오고, 하루의 차례가 사본 · 견주기 · 기준 사본을 함께 한다', async () => {
  const x = await shelf(), a = await add(x, { a: '옛 행', n: 1 })
  await sql(`drop table $sys.checks; drop table $sys.base_parts; drop table $sys.bases; drop table $sys.marks; alter table $sys.log drop column xid; alter table $sys.structure drop column xid; alter table $sys.backups drop column xid; comment on schema $sys is null`)
  await S.rows.erase(boss, null, x.id, a, { columns: ['n'] }) // (a home not brought up yet)
  await sql(`delete from $sys.erased; delete from $sys.backups`); await sql(`update pro_sor_connections set updated_at = updated_at where id = $1`, [conn.id])
  await OB.days(); await OB.kept()
  assert.equal(await PV.upgrade(conn), false); assert.equal((await sql(`select count(*)::int as n from $sys.backups where kind='daily' and table_id=$1`, [x.id]))[0].n, 1)
  assert.ok((await sql(`select result from $sys.checks where table_id=$1`, [x.id])).every((k) => k.result === 'same')); assert.ok(await latest())
  await edit(x, a, { n: 5 }); const d = await day(); await edit(x, a, { n: 6 }); assert.equal(await look(d, x), 'now')
  // the kept set is a week old: looked at, then a new one
  const old = await latest(); await sql(`update $sys.bases set at = at - interval '8 days'`); await CK.turn(conn); assert.notEqual((await latest()).id, old.id); assert.ok((await sql(`select result from $sys.checks where kind='base' and table_id=$1`, [x.id])).every((k) => k.result === 'same'))
  // one whose files are gone is not a match, and does not stand in the way of the next
  const broken = await latest(); await BA.discard([broken]); await sql(`delete from $sys.checks`); await sql(`update $sys.bases set at = at - interval '8 days'`); await CK.turn(conn)
  assert.notEqual((await latest()).id, broken.id); assert.deepEqual([...new Set((await sql(`select why from $sys.checks where kind='base' and rows is null`)).map((k) => k.why))], ['broken'])
})
t('KB-09 지난날의 표를 꺼내면 다른 사본 곁에 놓이고, 개인정보를 지우면 거기서도 지워진다', async () => {
  const x = await shelf(), a = await add(x, { a: '가', n: 1, p: '010-1' }), b = await add(x, { a: '나', p: '010-2' }), d = await day(); await edit(x, a, { n: 9, p: '010-3' }); await S.rows.remove(boss, null, x.id, b)
  const [r] = await CH.past(conn, { mark: d, tables: [x.id], by: 'operator' }); assert.equal((await sql(`select why from $sys.checks where kind='past'`))[0].why, 'operator'); assert.equal((await CK.state(conn)).unreachable.length, 0); assert.deepEqual([r.rows, r.from], [2, 'now'])
  const got = () => sql(`select a, n::int as n, p from $sys."${r.copy}" order by a`); assert.deepEqual(await got(), [{ a: '가', n: 1, p: '010-1' }, { a: '나', n: null, p: '010-2' }])
  await S.rows.erase(boss, null, x.id, a, { columns: ['p'] }); assert.deepEqual((await got()).map((z) => z.p), [null, '010-2'])
  assert.equal((await S.changes(boss)).filter((c) => c.kind === 'past').length, 0)
  // over the limit: what was just taken out goes first, though it is the newest; no copy an undo needs goes for it
  const sets = async () => (await CH.backups(conn)).map((z) => z.change_id).sort(), bytes = async () => (await CH.backups(conn)).reduce((s, z) => s + Number(z.bytes), 0)
  await CH.prune(conn, { past: 0, bytes: Infinity }); const had = await sets(); await CH.past(conn, { mark: d, tables: [x.id], by: 'operator' }); assert.equal((await sets()).length, had.length + 1)
  assert.equal((await CH.prune(conn, { bytes: await bytes() - 1 })).over, 1); assert.deepEqual(await sets(), had)
})
t('KB-10 준비 상태는 관리자만 본다', async () => {
  const s = await S.keeping(boss); assert.equal(s.need, 14); assert.ok(s.copies.sets >= 1)
  const other = await W.person('김가상', 'k'); await assert.rejects(S.keeping(other), (e) => e.status === 403 || e.status === 404)
})
t('KB-11 회사가 가진 DB 가 집이면 기준 사본도 그 DB 안에만 있다', async () => {
  const x = await shelf(), a = await add(x, { a: '가', n: 3, p: '010-9' }); await sql(`delete from $sys.erased`); await own((c) => BA.forget(c, conn)); await BA.discard([{ place: 'files', parts: [{ keys: await objects() }] }])
  process.env.PRO_SOR_PRIVATE_HOSTS = '1'
  const d = config.db, mine = { ...conn, kind: 'own', secret: await DB.seal(conn.id, { host: d.host, port: d.port, user: d.user, password: d.password, database: d.database }) }
  try {
    const r = await BA.take(mine); assert.ok(r.rows >= 1); assert.deepEqual(await objects(), []); assert.ok((await sql('select count(*)::int as n from $sys.base_parts'))[0].n >= 1); assert.equal((await latest()).secret, null)
    await edit(x, a, { n: 4 }); assert.ok((await CK.lookBase(mine)).every((k) => k.result === 'same')); await S.rows.erase(boss, null, x.id, a, { columns: ['p'] }); assert.equal((await sql('select count(*)::int as n from $sys.base_parts'))[0].n, 0)
  } finally { await DB.forgetPool(conn.id); delete process.env.PRO_SOR_PRIVATE_HOSTS }
})
t('KB-12 사본을 뜨는 일과 개인정보를 지우는 일이 겹쳐도 지운 값은 어느 사본에도 남지 않는다', async () => {
  const x = await shelf(), wait = (ms) => new Promise((r) => setTimeout(r, ms)), left = async () => { let n = 0; for (const b of await sql(`select copy from $sys.backups where table_id=$1`, [x.id])) n += (await sql(`select count(p)::int as n from $sys."${b.copy}"`))[0].n; return n }
  // a set is being taken when the erasing begins: held open just before it ends by a table it has still to read
  const a = await add(x, { a: '가', p: '010-1' }), last = await shelf(), c = await pool.connect()
  try {
    await c.query('begin'); await c.query($(`lock table $co.${last.name} in access exclusive mode`))
    const set = DB.tx(conn, { role: 'own', snapshot: true, lockMs: 10_000 }, async (k) => { await k.query($('lock table $sys.erased in share mode')); await k.query($(`create table $sys.b_overlap as table $co.${x.name}`)); await k.query($(`select 1 from $co.${last.name}`)); await k.query($(`insert into $sys.backups (change_id, kind, table_id, table_name, copy, rows, bytes, structure, log_seq) select gen_random_uuid(), 'daily', table_id, table_name, 'b_overlap', 1, 1, structure, log_seq from $sys.backups where table_id = $1 union all select gen_random_uuid(), 'daily', $1, '${x.name}', 'b_overlap', 1, 1, jsonb_build_object('columns', jsonb_build_array(jsonb_build_object('id','p','name','p'))), 0 limit 1`), [x.id]) })
    await wait(300); const gone = S.rows.erase(boss, null, x.id, a, { columns: ['p'] }); await wait(300); await c.query('rollback'); await set; await gone
  } finally { c.release() }
  assert.equal(await left(), 0); await sql(`delete from $sys.backups where copy='b_overlap'`); await sql('drop table $sys.b_overlap')
  // an erasing is under way when the set begins: the set's moment comes after it
  const b = await add(x, { a: '나', p: '010-2' }), e = await pool.connect()
  try {
    await e.query('begin'); await e.query($('lock table $sys.erased in row exclusive mode')); const set = CH.daily(conn, { now: true }); await wait(200)
    await e.query($(`update $co.${x.name} set p = null where id=$1`), [b]); await e.query('commit'); assert.ok((await set).marked)
  } finally { e.release() }
  assert.equal(await left(), 0)
  // the real two at once, again and again
  for (let i = 0; i < 6; i++) { const r = await add(x, { a: `행 ${i}`, p: `010-${i}` }); await Promise.all([CH.daily(conn, { now: true }), wait(i * 6).then(() => S.rows.erase(boss, null, x.id, r, { columns: ['p'] })), i % 2 ? BA.take(conn) : null]); assert.equal(await left(), 0) }
  await BA.dropStale(conn); assert.equal(await latest(), null)
})
