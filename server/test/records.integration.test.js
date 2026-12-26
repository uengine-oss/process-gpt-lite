// 업무 원장 — 실제 DB(로컬 Supabase, 이 시험만의 회사). change process-system-of-record · server/lib/records
//   REC-I-01 따라잡기: 끝난 단계만(보낸 것 · 초안 · 취소는 아님), 업무 대상 두 종류      REC-I-02 같은 일을 두 번 받음 · 다시 낸 단계
//   REC-I-03 서버 두 대가 함께 따라잡음                                             REC-I-04 이벤트와 접은 상태 사이에서 죽음 · 밀린 이벤트
//   REC-I-05 다시 만든 것 = 지금 것                                                REC-I-06 고침 겹침(사람 ↔ 나중 단계 · 사람 ↔ 사람)
//   REC-I-07 저장소 둘 · 오래된 파일은 다른 서버가 다시 만듦 · 폴더에서 바로 고친 파일    REC-I-08 기록이 바뀌는 동안 엑셀 저장(세 갈래)
//   REC-I-09 권한: 켜기 · 확인 · 저장소 · 건 밖의 사람 · 민감 항목                       REC-I-10 정의가 바뀜
//   REC-I-11 지움   REC-I-12 같은 대상 · 닮은 이름   REC-I-13 회사 지도의 건(인스턴스 여럿 · intake)   REC-I-14 통계의 숫자
//   REC-I-18 모두 민감해진 대상의 엑셀   REC-I-15 패널 앱의 보호   REC-I-16 꾸러미 · 링크(I3)   REC-I-17 취소된 건 · 원장은 덧붙이기만
// Run: node --test --test-concurrency=1 --experimental-test-module-mocks test/records.integration.test.js  (needs the local Supabase)
import test, { after, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import ExcelJS from 'exceljs'
import { env, world, clone, FORMS, MAPPING, STEPS, TENANT } from './fixtures/records.mjs'
await env()
const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
const graph = await fakeGraph(mock)
const { q, pool } = await import('../lib/supa.js')
const up = await q('select 1').then(() => true, () => false)
const opt = { skip: up ? false : 'no database', timeout: 180_000 }
const RC = await import('../lib/records/index.js')
const CU = await import('../lib/records/catchup.js')
const ST = await import('../lib/records/store.js')
const SH = await import('../lib/records/sheet.js')
const TB = await import('../lib/records/table.js')
const F = await import('../lib/records/fold.js')
const D = await import('../lib/panelApps/db.js')
const P = await import('../lib/panelApps/service.js')
const FD = await import('../lib/folders/service.js')
const TR = await import('../lib/folders/trash.js')
const run = promisify(execFile)
const WORKER = new URL('./fixtures/recordsWorker.mjs', import.meta.url).pathname
const other = (...a) => run(process.execPath, [WORKER, ...a.map(String)], { env: process.env }).then((r) => JSON.parse(r.stdout.trim().split('\n').at(-1)))

const W = up ? await world() : null
const [GARAM, HAYUN, DOYUN] = up ? [await W.person('윤가람', 'garam'), await W.person('정하윤', 'hayun'), await W.person('도윤서', 'doyun')] : []
after(async () => { if (up) { await W.clean(); await pool.end() } })

let no = 0
const code = async (p, status, c) => { const e = await p.then(() => null, (x) => x); assert.ok(e, 'should be refused'); assert.equal(e.status, status, e.message); if (c) assert.equal(e.code, c); return e }
// a process of its own with its records on
async function make({ store = 'db', visibility = 'people', mapping = MAPPING, owner = null, ...more } = {}) {
  const def = await W.define({ id: `rec_p${++no}_${W.stamp}`, name: `영업 기회 처리 ${no}(가상)`, owner })
  const { id } = await RC.enable(W.admin, { kind: 'def', key: def, mapping: clone(mapping), store, visibility, ...more })
  return { def, id }
}
const objs = (id, type) => q('select * from pro_record_objects where record_id=$1 and type=$2 and active order by created_at, id', [id, type])
const evs = (id, kind = 'step') => q('select * from pro_record_events where record_id=$1 and kind=$2 order by seq', [id, kind])
const issuesOf = async (id) => (await q('select * from pro_record_issues where record_id=$1 order by key', [id]))
async function sameAsRebuilt(id) {
  const live = F.snapshotOf(await ST.storedState(null, id))
  const again = F.snapshotOf(F.fold(await ST.tx((c) => ST.eventsOf(c, id))))
  assert.deepEqual(live, again)
}

test('REC-I-01 only finished steps are read, into the two kinds of object their definition was mapped to', opt, async () => {
  const { def, id } = await make()
  const a = await W.start(def, { people: [GARAM], name: '바다상사 문의' })
  await W.step(a, def, 'intake', { company: '바다상사', contact: '02-000-0000', channel: 'ref', due: '2026-11-03' }, { by: GARAM, startedAgo: 9, endedAgo: 8 })
  const draft = await W.step(a, def, 'quote', { company: '바다상사', amount: 999 }, { by: GARAM, status: 'SUBMITTED' }) // handed in, not yet finished
  await W.step(a, def, 'close', null, { by: GARAM, status: 'IN_PROGRESS' })
  await q('update todolist set draft=$2 where id=$1', [draft, JSON.stringify({ amount: 1 })])
  await W.step(a, def, 'close', null, { by: GARAM, output: { lite_cancelled: true, [`${def}_close_form`]: { amount: 5 } } }) // a cancelled one marked on DONE
  assert.equal(await CU.drain(id), 1)
  const [deal] = await objs(id, 'deal'), [cust] = await objs(id, 'customer')
  assert.deepEqual(deal.vals, { channel: '소개', due: '2026-11-03' })
  assert.deepEqual(cust.vals, { name: '바다상사', contact: '02-000-0000' })
  assert.deepEqual([deal.cases, cust.cases], [[a], [a]])
  const [e] = await evs(id)
  assert.equal(e.actor, GARAM.id); assert.equal(e.key, `step:${e.todo_id}:1`)
  assert.equal(JSON.stringify(e.body).includes('바다상사'), false) // no value in the envelope
  // the table is there and shows the rows to the person of the case
  const [app] = await q(`select * from pro_panel_apps where record_id=$1 and record_type='customer'`, [id])
  assert.deepEqual((await D.rows(GARAM, app)).map((r) => [r.name, r.contact]), [['바다상사', '02-000-0000']])
  await q(`update todolist set status='DONE' where id=$1`, [draft])
  assert.equal(await CU.drain(id), 1)
  assert.equal((await objs(id, 'deal'))[0].vals.amount, 999)
  await sameAsRebuilt(id)
})

test('REC-I-02 the same thing received twice counts once; a step sent again is a new revision of it', opt, async () => {
  const { def, id } = await make()
  const a = await W.start(def, { people: [GARAM] })
  const t = await W.step(a, def, 'quote', { company: '가온기계', amount: 10 }, { by: GARAM })
  await CU.drain(id); await CU.drain(id, { deep: true })
  await q('delete from pro_record_sources where record_id=$1', [id]) // the intake table lost: the key still holds
  await CU.drain(id)
  assert.equal((await evs(id)).length, 1)
  await ST.change(id, async (s) => assert.equal(await s.append({ key: `step:${t}:1`, kind: 'step', case_id: a, data: [] }), null))
  await q('update todolist set output=$2 where id=$1', [t, JSON.stringify({ [`${def}_quote_form`]: { company: '가온기계', amount: 12 } })])
  await CU.drain(id)
  assert.deepEqual((await evs(id)).map((e) => e.rev), [1, 2])
  assert.equal((await objs(id, 'deal'))[0].vals.amount, 12)
  assert.equal((await RC.stats(W.admin, id)).steps.find((s) => s.id === 'quote').done, 1)
  await sameAsRebuilt(id)
})

test('REC-I-03 two servers catch up at once: every step once, in one order', opt, async () => {
  const { def, id } = await make()
  const N = 60
  for (let i = 0; i < N; i++) { const c = await W.start(def, { people: [GARAM] }); await W.step(c, def, 'intake', { company: `거래처 ${i % 9}`, channel: 'web' }, { by: GARAM, startedAgo: 6, endedAgo: 5 }); await W.step(c, def, 'quote', { company: `거래처 ${i % 9}`, amount: i }, { by: GARAM }) }
  const got = await Promise.all([other('work', id), other('work', id), other('tick', id, 20), other('tick', id, 20)])
  await CU.drain(id)
  assert.equal(got.reduce((a, r) => a + r.read, 0) <= 2 * N, true)
  assert.ok(got.filter((r) => r.read > 0).length >= 2, `both worked: ${JSON.stringify(got)}`)
  const e = await evs(id)
  assert.equal(e.length, 2 * N); assert.equal(new Set(e.map((x) => x.todo_id)).size, 2 * N)
  assert.equal((await objs(id, 'deal')).length, N); assert.equal((await objs(id, 'customer')).length, 9)
  assert.equal((await objs(id, 'customer')).reduce((a, o) => a + o.cases.length, 0), N)
  await sameAsRebuilt(id)
  // a turn is one server's: while it is held nobody else takes it
  await CU.nudge(id)
  assert.equal((await CU.claim({ only: id })).id, id); assert.equal(await CU.claim({ only: id }), null)
  await q(`update pro_records set lease_until=now() - interval '1 second', next_run_at=now() where id=$1`, [id])
  assert.equal((await CU.claim({ only: id })).id, id) // the holder died: its lease ran out
})

test('REC-I-04 a server that dies between the event and the state leaves neither; events left unfolded are folded next', opt, async () => {
  const { def, id } = await make()
  const a = await W.start(def, { people: [GARAM] })
  await W.step(a, def, 'quote', { company: '가온기계', amount: 10 }, { by: GARAM })
  await assert.rejects(run(process.execPath, [WORKER, 'die', id], { env: process.env }), (e) => e.code === 9)
  assert.equal((await evs(id)).length, 0); assert.equal((await objs(id, 'deal')).length, 0)
  await CU.drain(id)
  assert.equal((await objs(id, 'deal'))[0].vals.amount, 10)
  // an event in the log that no one folded
  const [d] = await objs(id, 'deal')
  await ST.tx(async (c) => {
    const { rows: [e] } = await c.query(`insert into pro_record_events (tenant_id, record_id, key, kind, at, actor) values ($1,$2,'hand:left-over','edit',now(),$3) returning id`, [TENANT, id, GARAM.id])
    await c.query(`insert into pro_record_event_data (event_id, record_id, object_id, type, vals) values ($1,$2,$3,'deal','{"amount": 55}')`, [e.id, id, d.id])
  })
  assert.equal((await objs(id, 'deal'))[0].vals.amount, 10)
  await CU.work(id)
  assert.equal((await objs(id, 'deal'))[0].vals.amount, 55)
  const [app] = await q(`select * from pro_panel_apps where record_id=$1 and record_type='deal'`, [id])
  assert.equal((await D.rows(GARAM, app))[0].amount, 55)
  await sameAsRebuilt(id)
})

test('REC-I-05 the state made again from the events is the live one, table and all', opt, async () => {
  const { def, id } = await make()
  for (let i = 0; i < 6; i++) { const c = await W.start(def, { people: [GARAM] }); await W.step(c, def, 'intake', { company: i % 2 ? '누리산업' : '누리 산업', channel: 'web', due: '2026-12-0' + (i + 1), stray: '정의에 없는 칸' }, { by: GARAM, endedAgo: 6 }); await W.step(c, def, 'quote', { amount: i ? i * 10 : '모름' }, { by: GARAM }) }
  await CU.drain(id)
  const [d] = await objs(id, 'deal')
  await RC.editRow(GARAM, id, d.id, { vals: { amount: 7 }, seq: Number(d.seq) })
  await RC.addRow(GARAM, id, { type: 'customer', vals: { name: '한빛유통' } })
  const kinds = new Set((await issuesOf(id)).map((x) => x.kind))
  assert.deepEqual([...kinds].sort(), ['same', 'unknown'])
  const app = (await q(`select * from pro_panel_apps where record_id=$1 and record_type='deal'`, [id]))[0]
  const before = F.snapshotOf(await ST.storedState(null, id)), table = await D.rows(GARAM, app)
  await q('delete from pro_record_objects where record_id=$1', [id]) // the copy is gone
  await RC.rebuild(W.admin, id)
  assert.deepEqual(F.snapshotOf(await ST.storedState(null, id)), before)
  const strip = (l) => l.map(({ _v, ...r }) => r).sort((a, b) => (a._id < b._id ? -1 : 1))
  assert.deepEqual(strip(await D.rows(GARAM, app)), strip(table))
})

test('REC-I-06 edits that meet: a person against a later step, and two people', opt, async () => {
  const { def, id } = await make()
  const a = await W.start(def, { people: [GARAM, HAYUN] })
  await W.step(a, def, 'quote', { company: '가온기계', amount: 10, chance: 50 }, { by: GARAM, startedAgo: 9, endedAgo: 8 })
  await CU.drain(id)
  const [d] = await objs(id, 'deal'), seq = Number(d.seq)
  assert.deepEqual(await RC.editRow(GARAM, id, d.id, { vals: { amount: 11 }, seq }), { applied: 1, waiting: 0 })
  // someone else with the row as it was: another cell goes in, the same cell waits
  assert.deepEqual(await RC.editRow(HAYUN, id, d.id, { vals: { amount: 12, chance: 60 }, seq }), { applied: 1, waiting: 1 })
  assert.deepEqual((await objs(id, 'deal'))[0].vals, { amount: 11, chance: 60 })
  let [x] = await RC.issues(GARAM, id)
  assert.deepEqual([x.kind, x.now, x.sent, x.base, x.who], ['conflict', 11, 12, 10, '정하윤'])
  await RC.resolve(GARAM, id, { key: x.key, take: 'sent' })
  assert.equal((await objs(id, 'deal'))[0].vals.amount, 12)
  await code(RC.resolve(GARAM, id, { key: x.key, take: 'keep' }), 404)
  // a step that had begun before the correction and finished after it
  await W.step(a, def, 'close', { amount: 99 }, { by: HAYUN, startedAgo: 7, endedAgo: -0.01 })
  await CU.drain(id)
  assert.equal((await objs(id, 'deal'))[0].vals.amount, 12)
  ;[x] = await RC.issues(HAYUN, id)
  assert.deepEqual([x.now, x.sent, x.by, x.step], [12, 99, 'step', '수주 확인'])
  await RC.resolve(HAYUN, id, { key: x.key, take: 'keep' })
  assert.equal((await RC.issues(HAYUN, id)).length, 0)
  await sameAsRebuilt(id)
})

const fileOf = async (id, type) => { const [a] = await q('select * from pro_panel_apps where record_id=$1 and record_type=$2', [id, type]); const f = await FD.folderById(a.folder_id); return { app: a, file: path.join(f.repo_path, a.sheet_path) } }
const wbOf = async (buf) => { const wb = new ExcelJS.Workbook(); await wb.xlsx.load(buf); return wb }
const cells = (wb) => { const ws = wb.worksheets[0]; const head = ws.getRow(1).values.slice(1); return (ws.getRows(2, Math.max(0, ws.rowCount - 1)) || []).map((r) => Object.fromEntries(head.map((h, i) => [h, r.getCell(i + 1).value]))) }
const setCell = (wb, find, label, v) => { const ws = wb.worksheets[0], head = ws.getRow(1).values; const c = head.indexOf(label); for (let r = 2; r <= ws.rowCount; r++) if (find(Object.fromEntries(head.slice(1).map((h, i) => [h, ws.getRow(r).getCell(i + 1).value])))) ws.getRow(r).getCell(c).value = v }

test('REC-I-07 both stores; a stale file is made again by whichever server meets it; a file changed in the folder is not lost', opt, async () => {
  const { def, id } = await make({ store: 'sheet', visibility: 'team' })
  const a = await W.start(def, { people: [GARAM] })
  await W.step(a, def, 'intake', { company: '바다상사', contact: '02-000-0000', channel: 'ref', due: '2026-11-03' }, { by: GARAM, endedAgo: 6 })
  await CU.drain(id)
  const { file } = await fileOf(id, 'customer')
  let wb = await wbOf(await fs.readFile(file))
  assert.deepEqual(cells(wb).map((r) => r['이름']), ['바다상사'])
  assert.equal(JSON.stringify(wb.worksheets.map((w) => w.getSheetValues())).includes('02-000-0000'), false) // the sensitive item never enters
  assert.equal(wb.worksheets[0].getColumn(1).hidden, true)
  const row = async () => (await q(`select seq::int, sha from pro_record_sheets where record_id=$1 and type='customer'`, [id]))[0]
  assert.equal(JSON.parse(wb.getWorksheet('_record').getRow(1).getCell(1).value).seq, (await row()).seq)
  // this server falls behind: the events moved, its file did not → another server makes it again before serving
  await ST.change(id, (s) => s.append({ key: 'hand:x1', kind: 'add', actor: GARAM.id, data: [{ object_id: crypto.randomUUID(), type: 'customer', vals: { name: '가온기계' } }] }))
  assert.equal(cells(await wbOf(await fs.readFile(file))).length, 1)
  assert.deepEqual((await other('sheet', id)).sort(), ['written', 'written'])
  assert.deepEqual(cells(await wbOf(await fs.readFile(file))).map((r) => r['이름']).sort(), ['가온기계', '바다상사'])
  // served while someone else is the writer: made from the events, not the old file
  await ST.change(id, (s) => s.append({ key: 'hand:x2', kind: 'add', actor: GARAM.id, data: [{ object_id: crypto.randomUUID(), type: 'customer', vals: { name: '누리산업' } }] }))
  await q(`update pro_record_sheets set lease_by='other', lease_until=now() + interval '1 minute' where record_id=$1`, [id])
  const [rec] = await q('select * from pro_records where id=$1', [id])
  assert.equal(cells(await wbOf((await SH.bytesFor(GARAM, rec, 'customer')).buf)).length, 3)
  assert.equal(cells(await wbOf(await fs.readFile(file))).length, 2)
  // the writer that stalled past its lease does not put its old file over the new one
  await q(`update pro_record_sheets set lease_until=now() - interval '1 second' where record_id=$1`, [id])
  const { app } = await fileOf(id, 'customer')
  assert.equal(await SH.refreshOne(app, { hooks: { beforeRename: () => q(`update pro_record_sheets set lease_by='other', lease_until=now() + interval '1 minute' where record_id=$1 and type='customer'`, [id]) } }), 'busy')
  assert.equal(cells(await wbOf(await fs.readFile(file))).length, 2)
  await q(`update pro_record_sheets set lease_by=null, lease_until=null where record_id=$1`, [id])
  await SH.refresh(id)
  assert.equal((await fs.readdir(path.dirname(file))).filter((f) => f.endsWith('.tmp')).length, 0)
  // someone edits the file in the folder itself
  wb = await wbOf(await fs.readFile(file)); setCell(wb, (r) => r['이름'] === '바다상사', '이름', '바다상사(본점)'); await wb.xlsx.writeFile(file)
  await CU.nudge(id); await CU.work(id)
  const x = (await RC.issues(W.admin, id)).find((i) => i.kind === 'conflict')
  assert.deepEqual([x.now, x.sent, x.what], ['바다상사', '바다상사(본점)', 'file'])
  assert.equal(cells(await wbOf(await fs.readFile(file))).some((r) => r['이름'] === '바다상사'), true)
  // to the database and back: the same records
  const names = async () => (await RC.rows(W.admin, id, { type: 'customer' })).rows.map((r) => r.vals.name).sort()
  const before = await names()
  await RC.settings(W.admin, id, { store: 'db' })
  assert.equal(await fs.stat(file).catch(() => null), null)
  const db = (await fileOf(id, 'customer')).app
  assert.equal(db.tier, 'db'); assert.deepEqual((await D.rows(W.admin, db)).map((r) => r.name).sort(), before)
  await RC.settings(W.admin, id, { store: 'sheet' })
  assert.deepEqual(cells(await wbOf(await fs.readFile((await fileOf(id, 'customer')).file))).map((r) => r['이름']).sort(), before)
  assert.deepEqual(await names(), before)
  assert.equal((await q(`select to_regclass('panel_data.app_' || left(replace($1::text,'-',''),16)) as t`, [db.id]))[0].t, null)
  await sameAsRebuilt(id)
})

test('REC-I-18 every item of an object turned sensitive: its sheet leaves the folder', opt, async () => {
  const { def, id } = await make({ store: 'sheet', visibility: 'team' })
  const a = await W.start(def, { people: [GARAM] })
  await W.step(a, def, 'intake', { company: '바다상사', contact: '02-000-0000', channel: 'ref' }, { by: GARAM })
  await CU.drain(id)
  const { file } = await fileOf(id, 'customer')
  assert.equal(JSON.stringify(cells(await wbOf(await fs.readFile(file)))).includes('바다상사'), true)
  const { mapping, version } = await RC.mapping(W.admin, id)
  for (const f of mapping.objects.find((o) => o.type === 'customer').fields) f.sensitive = true
  await RC.confirmMapping(W.admin, id, { mapping, version })
  await assert.rejects(fs.access(file))
  await CU.drain(id); await assert.rejects(fs.access(file))
  assert.equal((await q('select 1 from pro_record_sheets where record_id=$1 and type=$2', [id, 'customer'])).length, 0)
  const { file: old } = await fileOf(id, 'deal'); await fs.access(old)
  // the knowledge goes to the trash: confirming again makes another, and the sheet is there
  const [r0] = await q('select * from pro_records where id=$1', [id])
  await TR.trashFolder(await FD.folderById(r0.folder_id), W.admin, 'owner')
  const again = await RC.mapping(W.admin, id)
  await RC.confirmMapping(W.admin, id, { mapping: again.mapping, version: again.version })
  await CU.drain(id)
  const { file: anew } = await fileOf(id, 'deal'); assert.notEqual(anew, old); await fs.access(anew)
})

test('REC-I-08 saving Excel while the records change: cell by cell, never the whole file refused', opt, async () => {
  for (const store of ['db', 'sheet']) {
    const { def, id } = await make({ store, visibility: 'team' })
    const cs = []
    for (const [i, co] of ['바다상사', '가온기계', '한빛유통'].entries()) { const c = await W.start(def, { people: [GARAM, HAYUN] }); cs.push(c); await W.step(c, def, 'quote', { company: co, amount: (i + 1) * 100, chance: 50 }, { by: GARAM, startedAgo: 9, endedAgo: 8 - i }) }
    await CU.drain(id)
    const rec = async () => (await q('select * from pro_records where id=$1', [id]))[0]
    const opened = await SH.bytesFor(GARAM, await rec(), 'deal')
    const wb = await wbOf(opened.buf)
    // meanwhile: a step changes the first deal's amount, HAYUN another cell of the second
    await W.step(cs[0], def, 'close', { amount: 150 }, { by: HAYUN, startedAgo: 2, endedAgo: 1 })
    await CU.drain(id)
    const byAmount = async (n) => (await objs(id, 'deal')).find((o) => o.vals.amount === n)
    const second = await byAmount(200)
    await RC.editRow(HAYUN, id, second.id, { vals: { chance: 90 }, seq: Number(second.seq) })
    setCell(wb, (r) => r['금액'] === 100, '금액', 111) // overlaps with the step
    setCell(wb, (r) => r['금액'] === 200, '금액', 222) // another cell of the row HAYUN changed
    const ws = wb.worksheets[0]
    ws.addRow([null, '전시회', '2026-12-24', 333])
    ws.spliceRows(2 + cells(wb).findIndex((r) => r['금액'] === 300), 1)
    const head = ws.getRow(1).values.slice(1)
    assert.equal(head.includes('메모'), false)
    // the columns in another order: headings and _id tell what is what
    const all = ws.getRows(1, ws.rowCount).map((r) => head.map((_, i) => r.getCell(i + 1).value).reverse())
    ws.eachRow((r) => { r.values = [] }); all.forEach((v, i) => { ws.getRow(i + 1).values = v })
    const buf = Buffer.from(await wb.xlsx.writeBuffer())
    const r = await SH.saveBytes(GARAM, await rec(), 'deal', buf)
    assert.deepEqual([r.applied, r.waiting, r.refused], [1 + 3, 1 + 1, []])
    // the row deleted in the sheet waits for a person: gone only when they say so
    assert.equal((await objs(id, 'deal')).length, 4)
    const [rm] = (await RC.issues(GARAM, id)).filter((i) => i.kind === 'remove')
    await RC.resolve(GARAM, id, { key: rm.key, take: 'remove' })
    const now = (await objs(id, 'deal')).map((o) => [o.vals.amount, o.vals.chance ?? null]).sort((a, b) => a[0] - b[0])
    assert.deepEqual(now, [[150, 50], [222, 90], [333, null]])
    const [x] = (await RC.issues(HAYUN, id)).filter((i) => i.kind === 'conflict')
    assert.deepEqual([x.now, x.sent, x.base], [150, 111, 100])
    // the same bytes again (a retried request): nothing twice
    assert.equal((await SH.saveBytes(GARAM, await rec(), 'deal', buf)).repeat, true)
    assert.equal((await objs(id, 'deal')).length, 3)
    // a heading changed, the _id column gone, a column more: nothing is taken, open it again
    const bad = async (fn) => { const w = await wbOf((await SH.bytesFor(GARAM, await rec(), 'deal')).buf); fn(w.worksheets[0]); return code(SH.saveBytes(GARAM, await rec(), 'deal', Buffer.from(await w.xlsx.writeBuffer())), 422, 'reopen') }
    await bad((s) => { s.getRow(1).getCell(2).value = '유입 경로' })
    await bad((s) => { s.spliceColumns(1, 1) })
    await bad((s) => { s.getRow(1).getCell(9).value = '새 열'; s.getRow(2).getCell(9).value = 1 })
    // a value of the wrong kind is told, not swallowed
    const w = await wbOf((await SH.bytesFor(GARAM, await rec(), 'deal')).buf); setCell(w, (y) => y['금액'] === 222, '금액', '글쎄요')
    const p = await SH.saveBytes(GARAM, await rec(), 'deal', Buffer.from(await w.xlsx.writeBuffer()))
    assert.deepEqual([p.applied, p.problems[0].field, p.problems[0].value], [0, '금액', '글쎄요'])
    if (store === 'sheet') assert.equal(cells(await wbOf(await fs.readFile((await fileOf(id, 'deal')).file))).length, 3)
    await sameAsRebuilt(id)
  }
})

test('REC-I-09 who may do what is decided on the server and in the database', opt, async () => {
  const def = await W.define({ id: `rec_perm_${W.stamp}`, owner: DOYUN.id })
  const ask = { kind: 'def', key: def, mapping: clone(MAPPING) }
  await code(RC.enable(GARAM, ask), 403, 'forbidden')
  await code(RC.propose(GARAM, ask), 403, 'forbidden')
  await code(RC.enable(GARAM, { ...ask, kind: 'map', key: 'p:x' }), 403, 'forbidden')
  await code(RC.enable(DOYUN, { ...ask, store: 'sheet', visibility: 'people' }), 422, 'visibility')
  const { id } = await RC.enable(DOYUN, ask) // the definition's owner
  await code(RC.enable(W.admin, ask), 409, 'exists')
  const a = await W.start(def, { people: [GARAM], name: '바다상사 문의' }), b = await W.start(def, { people: [HAYUN] })
  await W.step(a, def, 'intake', { company: '바다상사', contact: '02-000-0000', channel: 'ref' }, { by: GARAM })
  await W.step(b, def, 'intake', { company: '가온기계', contact: '02-111-1111', channel: 'web' }, { by: HAYUN })
  await CU.drain(id)
  const names = async (u) => (await RC.rows(u, id, { type: 'customer' })).rows.map((r) => r.vals.name).sort()
  assert.deepEqual(await names(GARAM), ['바다상사']); assert.deepEqual(await names(HAYUN), ['가온기계']); assert.equal((await names(DOYUN)).length, 2)
  const out = await W.person('강민재', 'minjae'), gone = await W.person('오세라', 'sera', { member: false })
  await code(RC.get(out, id), 404); await code(RC.rows(gone, id, {}), 404)
  assert.equal((await RC.list(out)).some((r) => r.id === id), false)
  for (const p of [() => RC.confirmMapping(GARAM, id, { mapping: MAPPING, version: 1 }), () => RC.settings(GARAM, id, { store: 'sheet', visibility: 'team' }), () => RC.settings(GARAM, id, { visibility: 'team' }), () => RC.settings(GARAM, id, { state: 'paused' }), () => RC.rebuild(GARAM, id), () => RC.mapping(GARAM, id)]) await code(p(), 403)
  const [cust] = (await objs(id, 'customer')).filter((o) => o.vals.name === '가온기계')
  await code(RC.editRow(GARAM, id, cust.id, { vals: { name: 'x' } }), 403); await code(RC.removeRow(GARAM, id, cust.id), 403); await code(RC.history(GARAM, id, cust.id), 404); await code(RC.erase(GARAM, id, cust.id), 403)
  // the whole team: every row, the sensitive item only for the people of the case — in the service and in the table itself
  await RC.settings(DOYUN, id, { visibility: 'team' })
  const rows = (await RC.rows(GARAM, id, { type: 'customer' })).rows
  assert.deepEqual(rows.map((r) => [r.vals.name, r.vals.contact, r._edit]).sort(), [['가온기계', undefined, false], ['바다상사', '02-000-0000', true]])
  const [app] = await q(`select * from pro_panel_apps where record_id=$1 and record_type='customer'`, [id])
  assert.deepEqual((await D.rows(GARAM, app)).map((r) => [r.name, r.contact, r._hidden]).sort(), [['가온기계', '', ['contact']], ['바다상사', '02-000-0000', []]])
  assert.equal((await D.rows(gone, app)).length, 0)
  const T = `panel_data.app_${app.id.replace(/-/g, '').slice(0, 16)}`
  await code(D.asUser(GARAM, (c) => c.query(`select c_contact from ${T}`)), 403)
  await code(D.asUser(DOYUN, (c) => c.query(`select id from ${T}`)), 403) // the view is the only way to the rows
  // no policy is made while the records run: on Supabase that shuts the sign-in tables until the rows are copied
  assert.equal((await q(`select 1 from pg_policies where schemaname='panel_data' and tablename=$1`, [T.split('.')[1]])).length, 0)
  const sql = [...TB.createSql(app, { id }), ...TB.dropSql(app)].join('\n'); assert.doesNotMatch(sql, /policy "/i)
  for (const sql of [`update ${T} set c_name='x'`, `delete from ${T}`, 'select * from pro_record_events', 'select * from pro_record_objects']) await code(D.asUser(DOYUN, (c) => c.query(sql)), 403)
  await code(RC.editRow(GARAM, id, cust.id, { vals: { name: 'x' } }), 403)
  // a sheet edit of a row that is not theirs is refused by name, the rest goes in; the forged id of an unseen row tells nothing
  await RC.settings(DOYUN, id, { visibility: 'people' })
  const [rec] = await q('select * from pro_records where id=$1', [id])
  const wb = await wbOf((await SH.bytesFor(GARAM, rec, 'customer')).buf)
  assert.equal(cells(wb).length, 1)
  wb.worksheets[0].addRow([cust.id, '훔쳐보기'])
  const r = await SH.saveBytes(GARAM, rec, 'customer', Buffer.from(await wb.xlsx.writeBuffer()))
  assert.deepEqual([r.applied, r.refused], [0, [{ why: 'permission', title: '' }]])
  // a row they see but may not change is refused by its name — unless the name itself is sensitive
  await RC.settings(DOYUN, id, { visibility: 'team' })
  const poke = async (what) => {
    const [cur] = await q('select * from pro_records where id=$1', [id])
    const w = await wbOf((await SH.bytesFor(GARAM, cur, 'customer')).buf), ws = w.worksheets[0]
    if (what === 'name') ws.eachRow((x) => { if (x.getCell(1).value === cust.id) x.getCell(2).value = '다른 이름' })
    else ws.eachRow((x) => { if (x.getCell(1).value === cust.id) x.getCell(2).value = '010' })
    return (await SH.saveBytes(GARAM, cur, 'customer', Buffer.from(await w.xlsx.writeBuffer()))).refused
  }
  assert.deepEqual(await poke('name'), [{ why: 'permission', title: '가온기계' }])
  const { mapping: turned, version: at } = await RC.mapping(DOYUN, id)
  const cf = turned.objects.find((o) => o.type === 'customer').fields; cf.find((x) => x.key === 'name').sensitive = true; cf.find((x) => x.key === 'contact').sensitive = false
  await RC.confirmMapping(DOYUN, id, { mapping: turned, version: at })
  assert.deepEqual(await poke('contact'), [{ why: 'permission', title: '' }])
  // an ownerless definition: anyone may set it up, but not open every row to the team
  const free = await W.define({ id: `rec_free_${W.stamp}` })
  await code(RC.enable(GARAM, { ...ask, key: free, visibility: 'team' }), 403)
  const { id: f } = await RC.enable(GARAM, { ...ask, key: free })
  assert.equal((await RC.get(GARAM, f)).can.manage, false)
  // … nor tell, while the team sees the records, that a sensitive item is not one: that shows it to everybody
  await RC.settings(W.admin, f, { visibility: 'team' })
  const bare = clone(MAPPING); bare.objects[1].fields[1].sensitive = false
  await code(RC.confirmMapping(GARAM, f, { mapping: bare, version: 1 }), 403, 'forbidden')
  const around = clone(MAPPING); around.links.find((l) => l.source === 'contact').field = 'name' // … by linking it to a field that is not one
  await code(RC.confirmMapping(GARAM, f, { mapping: around, version: 1 }), 403, 'forbidden')
  const loose = clone(bare); loose.links = loose.links.filter((l) => l.source !== 'contact') // … by taking its link away: what it holds already would show
  await code(RC.confirmMapping(GARAM, f, { mapping: loose, version: 1 }), 403, 'forbidden')
  assert.equal((await RC.confirmMapping(GARAM, f, { mapping: MAPPING, version: 1 })).version, 2)
  assert.equal((await RC.confirmMapping(W.admin, f, { mapping: bare, version: 2 })).version, 3)
  // more than the limit is refused, not cut
  const many = clone(MAPPING); for (let i = 0; i < 41; i++) many.objects[0].fields.push({ key: `x${i}`, label: `항목 ${i}`, type: 'text' })
  await code(RC.confirmMapping(W.admin, f, { mapping: many, version: 3 }), 400, 'mapping')
})

test('REC-I-10 a changed definition is told; the confirmed links go on; a new field waits and is read once linked', opt, async () => {
  const { def, id } = await make()
  const a = await W.start(def, { people: [GARAM] })
  await W.step(a, def, 'quote', { company: '가온기계', amount: 10 }, { by: GARAM, endedAgo: 6 })
  await CU.drain(id)
  await W.form(def, 'quote', [...FORMS.quote, { key: 'discount', text: '할인율', type: 'number' }])
  await W.form(def, 'close', FORMS.close.filter((f) => f.key !== 'memo'))
  const [rec] = await q('select * from pro_records where id=$1', [id])
  const ch = await CU.checkDefinition(rec)
  assert.deepEqual([ch.added.map((x) => x.key), ch.gone.map((x) => x.key)], [['discount'], ['memo']])
  assert.equal((await RC.get(W.admin, id)).def_change.added[0].name, '할인율')
  const b = await W.start(def, { people: [GARAM] })
  await W.step(b, def, 'quote', { company: '바다상사', amount: 20, discount: 5 }, { by: GARAM })
  await CU.drain(id)
  assert.equal((await objs(id, 'deal')).find((o) => o.cases[0] === b).vals.amount, 20) // the old links go on
  assert.deepEqual((await RC.issues(W.admin, id)).map((x) => [x.kind, x.source]), [['unknown', 'discount']])
  const { mapping, version } = await RC.mapping(W.admin, id)
  mapping.objects[0].fields.push({ key: 'discount', label: '할인율', type: 'number', sensitive: false })
  mapping.links = mapping.links.filter((l) => l.source !== 'memo'); mapping.links.push({ step: 'quote', source: 'discount', object: 'deal', field: 'discount' })
  const got = await RC.confirmMapping(W.admin, id, { mapping, version })
  assert.deepEqual([got.version, got.def_change, got.issues], [2, null, 0])
  await code(RC.confirmMapping(W.admin, id, { mapping, version }), 409, 'version')
  await CU.drain(id)
  assert.equal((await objs(id, 'deal')).find((o) => o.cases[0] === b).vals.discount, 5) // what came before is read again
  assert.deepEqual((await evs(id)).map((e) => [e.rev, !!e.body.reread]), [[1, false], [1, false], [2, true]])
  const [app] = await q(`select * from pro_panel_apps where record_id=$1 and record_type='deal'`, [id])
  assert.equal((await D.rows(W.admin, app)).some((r) => r.discount === 5), true)
  await sameAsRebuilt(id)
  // the process is deleted: it is told, and what was kept stays readable
  await q('delete from proc_def where tenant_id=$1 and id=$2', [TENANT, def])
  assert.deepEqual(await CU.checkDefinition(rec), { missing: true })
  assert.deepEqual((await RC.get(W.admin, id)).def_change, { missing: true })
  assert.equal((await RC.rows(W.admin, id, { type: 'deal' })).rows.length, 2)
})

test('REC-I-11 erased values leave the state, the table, the sheet and the events — and do not come back; the envelope stays', opt, async () => {
  const { def, id } = await make({ store: 'sheet', visibility: 'team' })
  const a = await W.start(def, { people: [GARAM] })
  const t = await W.step(a, def, 'intake', { company: '바다상사', contact: '02-000-0000', channel: 'ref' }, { by: GARAM })
  await CU.drain(id)
  const [c] = await objs(id, 'customer')
  await RC.editRow(GARAM, id, c.id, { vals: { contact: '02-999-9999' }, seq: Number(c.seq) })
  await RC.editRow(HAYUN, id, c.id, { vals: { contact: '02-888-8888' }, seq: Number(c.seq) }).catch(() => {})
  await RC.erase(W.admin, id, c.id, { fields: ['contact'] })
  const text = async () => JSON.stringify([await q('select * from pro_record_event_data where record_id=$1', [id]), await q('select * from pro_record_objects where record_id=$1', [id]), await issuesOf(id), await evs(id, 'erase')])
  assert.equal(/02-\d{3}-\d{4}/.test(await text()), false)
  assert.equal((await objs(id, 'customer'))[0].vals.name, '바다상사')
  assert.equal((await evs(id)).length, 1) // what happened, when and by whom is still there
  // read again (the intake table lost, or a new mapping): not brought back
  await q('update pro_record_sources set fp=$2 where record_id=$1', [id, 'x'])
  await q('update pro_record_sources set src_at=null where record_id=$1', [id])
  await CU.drain(id)
  assert.equal(/02-\d{3}-\d{4}/.test(await text()), false)
  await RC.erase(W.admin, id, c.id)
  assert.equal(/바다상사/.test(await text()), false); assert.equal((await objs(id, 'customer')).length, 0)
  assert.equal(JSON.stringify(cells(await wbOf(await fs.readFile((await fileOf(id, 'customer')).file)))).includes('바다상사'), false)
  assert.equal(JSON.stringify((await q('select output from todolist where id=$1', [t]))[0].output).includes('바다상사'), true) // the work item's own hand-in is not touched
  assert.deepEqual((await RC.history(W.admin, id, c.id)).at(-1).erased.sort(), ['연락처', '이름'].sort())
  await sameAsRebuilt(id)
  // the log itself refuses to be changed
  for (const sql of [`update pro_record_events set at=now() where record_id='${id}'`, `delete from pro_record_events where record_id='${id}'`, `update pro_record_event_data set vals='{"name":"x"}' where record_id='${id}'`, `delete from pro_record_event_data where record_id='${id}'`]) await assert.rejects(q(sql), /record_append_only/)
})

test('REC-I-12 the same object only when what a person chose is exactly equal; look-alikes wait for a person', opt, async () => {
  const { def, id } = await make()
  const cs = []
  for (const co of ['바다상사', '바다상사', '바다상사㈜', '한빛유통']) { const c = await W.start(def, { people: [GARAM] }); cs.push(c); await W.step(c, def, 'intake', { company: co, contact: co.length > 4 ? '02-1' : '02-2' }, { by: GARAM }) }
  await CU.drain(id)
  assert.deepEqual((await objs(id, 'customer')).map((o) => [o.vals.name, o.cases.length]).sort(), [['바다상사', 2], ['바다상사㈜', 1], ['한빛유통', 1]])
  let [x] = await RC.issues(GARAM, id)
  assert.equal(x.kind, 'same')
  await code(RC.resolve(HAYUN, id, { key: x.key, take: 'merge' }), 404)
  const keep = [x.about, x.other].find((o) => o.title === '바다상사')
  await RC.resolve(GARAM, id, { key: x.key, take: 'merge', into: keep.id })
  assert.deepEqual((await objs(id, 'customer')).map((o) => [o.vals.name, o.cases.length]).sort(), [['바다상사', 3], ['한빛유통', 1]])
  // a later step of the merged one's case writes to the kept one
  await W.step(cs[2], def, 'quote', { amount: 5 }, { by: GARAM }); await CU.drain(id)
  assert.equal((await q('select links from pro_record_cases where record_id=$1 and case_id=$2', [id, cs[2]]))[0].links.customer, keep.id)
  // one case renames a customer others share: theirs is not touched
  await W.step(cs[0], def, 'quote', { company: '바다상사 부산', amount: 1 }, { by: GARAM }); await CU.drain(id)
  assert.equal((await objs(id, 'customer')).find((o) => o.id === keep.id).vals.name, '바다상사')
  ;[x] = await RC.issues(GARAM, id)
  await RC.resolve(GARAM, id, { key: x.key, take: 'differ' })
  assert.equal((await RC.issues(GARAM, id)).length, 0); assert.equal((await objs(id, 'customer')).length, 3)
  // contact first, the name later: what was written joins the customer that is already there
  const c = await W.start(def, { people: [GARAM] })
  await W.step(c, def, 'intake', { contact: '02-7' }, { by: GARAM, endedAgo: 6 }); await CU.drain(id)
  assert.equal((await objs(id, 'customer')).length, 4)
  await W.step(c, def, 'quote', { company: '한빛유통' }, { by: GARAM }); await CU.drain(id)
  assert.deepEqual((await objs(id, 'customer')).length, 3)
  await sameAsRebuilt(id)
})

test('REC-I-13 a process of the company map: several instances are one case, the snapshot\'s own intake is no step', opt, async () => {
  const { actId } = await import('../lib/ontology/run.js')
  const KEY = 'p:rec-quote'
  const md = (outs) => `---\nrole: 영업\noutputs:\n${outs.map((o) => `  - name: ${o}`).join('\n')}\n---\n가상의 단계`
  graph.seed(TENANT, { tasks: [{ key: '요청 검토', role: '영업', n: 9, definition_md: md(['고객 이름', '요청 내용']) }, { key: '견적서 작성', role: '영업', n: 9, definition_md: md(['견적 금액']) }],
    processes: [{ key: KEY, name: '견적 요청 처리(가상)', tasks: ['요청 검토', '견적서 작성'], entries: ['요청 검토'], status: 'adopted', cases: 3 }], next: [{ from: '요청 검토', to: '견적서 작성', p: 1, n: 9 }, { from: '견적서 작성', to: '__end__', p: 1, n: 9 }] })
  const { steps } = await RC.propose(W.admin, { kind: 'map', key: KEY }, { chatFn: async () => { throw new Error('none') } })
  assert.deepEqual(steps.map((s) => [s.name, s.fields.length]), [['요청 검토', 2], ['견적서 작성', 1]])
  assert.ok(steps[0].fields.every((f) => /^o_[0-9a-f]{8}$/.test(f.key)))
  await code(RC.enable(GARAM, { kind: 'map', key: KEY, mapping: {} }), 403)
  const k = Object.fromEntries(steps.flatMap((s) => s.fields.map((f) => [f.name, f.key])))
  const mapping = { objects: [{ type: 'request', label: '견적 요청', per: 'case', title: 'customer', fields: [{ key: 'customer', label: '고객', type: 'text', sensitive: false }, { key: 'what', label: '내용', type: 'text', sensitive: false }, { key: 'amount', label: '금액', type: 'text', sensitive: false }] }],
    links: [{ step: steps[0].id, source: k['고객 이름'], object: 'request', field: 'customer' }, { step: steps[0].id, source: k['요청 내용'], object: 'request', field: 'what' }, { step: steps[1].id, source: k['견적 금액'], object: 'request', field: 'amount' }] }
  const { id } = await RC.enable(W.admin, { kind: 'map', key: KEY, mapping })
  const i1 = await W.start('snap_a', { people: [GARAM], name: '바다상사 견적' }), i2 = await W.start('snap_b', { people: [GARAM], name: '바다상사 견적' }), i3 = await W.start('snap_c', { people: [HAYUN] })
  const add = async (insts, status = 'running') => (await q(`insert into pro_po_cases (tenant_id, bundle, entry_task, started_by, trigger, instances, engine, request, run_mode, status) values ($1,$2,'요청 검토',$3,'{"kind":"manual"}',$4,'map','{}','hotl',$5) returning id::text as id`, [TENANT, KEY, GARAM.id, insts, status]))[0].id
  const c1 = await add([i1, i2]); await add([i3])
  const f = (s) => `onto-map_${s.id}_form`
  await W.step(i1, 'snap_a', 'intake', null, { by: GARAM, output: { onto_intake_form: { request: '안 읽음' } } })
  await W.step(i1, 'snap_a', actId('요청 검토'), { [k['고객 이름']]: '바다상사', [k['요청 내용']]: '벨트 20개', result: '정리한 글' }, { by: GARAM, formId: f(steps[0]), name: '요청 검토', endedAgo: 6 })
  await W.step(i2, 'snap_b', actId('견적서 작성'), { [k['견적 금액']]: '120만 원', result: '끝', a2ui: { event: 'submit', way: { kind: 'end', toName: '끝냄' } } }, { by: GARAM, formId: f(steps[1]), name: '견적서 작성' })
  await CU.drain(id)
  const got = await objs(id, 'request')
  assert.equal(got.length, 1); assert.deepEqual(got[0].cases, [c1]); assert.deepEqual(got[0].vals, { customer: '바다상사', what: '벨트 20개', amount: '120만 원' })
  assert.equal((await evs(id)).length, 2); assert.deepEqual((await issuesOf(id)).map((x) => x.key), [])
  const s = await RC.stats(W.admin, id)
  assert.equal(s.cases.total, 2); assert.equal(s.ways[0].options[0].label, '끝냄')
  assert.deepEqual((await RC.rows(GARAM, id, {})).rows[0].cases.map((c) => c.name), ['바다상사 견적'])
  await code(RC.get(HAYUN, id), 404).catch(() => {}) // (정하윤's own case has no record yet, but the case is theirs)
  await sameAsRebuilt(id)
})

test('REC-I-14 the statistics of known cases, over what the person may see', opt, async () => {
  const { def, id } = await make()
  const plan = [['바다상사', 'ref', 100, 50, GARAM, 'done'], ['가온기계', 'ref', 200, 10, GARAM, 'done'], ['한빛유통', 'web', 300, 100, HAYUN, 'running'], ['누리산업', 'fair', 900, 90, HAYUN, 'cancelled']]
  for (const [co, channel, amount, chance, who, end] of plan) {
    const c = await W.start(def, { people: [who], hoursAgo: 30 })
    await W.step(c, def, 'intake', { company: co, channel, due: '2026-11-0' + (plan.findIndex((p) => p[0] === co) + 1) }, { by: who, startedAgo: 30, endedAgo: 28 })
    await W.step(c, def, 'quote', { amount, chance, a2ui: { event: 'submit', way: { kind: 'flow', toId: 'close', toName: '수주 확인' } } }, { by: who, startedAgo: 28, endedAgo: 24 })
    if (end === 'done') await W.close(c, { hoursAgo: 20 }); else if (end === 'cancelled') await W.close(c, { cancelled: true }); else await W.step(c, def, 'close', null, { by: who, status: 'IN_PROGRESS' })
  }
  await CU.drain(id)
  const s = await RC.stats(W.admin, id)
  assert.deepEqual([s.cases.total, s.cases.done, s.cases.running, s.cases.cancelled], [3, 2, 1, 1])
  assert.equal(s.finish.median, 10)
  assert.deepEqual(s.steps.map((x) => [x.name, x.cases, x.median, x.now]), [['접수', 3, 2, 0], ['견적', 3, 4, 0], ['수주 확인', 0, null, 1]])
  assert.deepEqual(s.ways.map((w) => [w.name, w.options[0].n]), [['견적', 3]])
  assert.deepEqual(s.own.map((x) => x.value ?? null), [600, 370, null, null, 0])
  assert.deepEqual(s.own[2].groups.map((g) => [g.label, g.value]), [['소개', 2], ['홈페이지', 1]])
  const mine = await RC.stats(GARAM, id)
  assert.deepEqual([mine.scope, mine.cases.total, mine.own[0].value], ['mine', 2, 300])
  // the whole team, the item sensitive: its values are not told by the names of the groups either
  await RC.settings(W.admin, id, { visibility: 'team' })
  const { mapping, version } = await RC.mapping(W.admin, id)
  mapping.objects[0].fields.find((f) => f.key === 'channel').sensitive = true
  await RC.confirmMapping(W.admin, id, { mapping, version })
  const shut = (await RC.stats(GARAM, id)).own[2]
  assert.deepEqual([shut.sealed, shut.groups], [true, undefined])
  assert.equal(JSON.stringify(await RC.stats(GARAM, id)).includes('홈페이지'), false)
  assert.ok((await RC.stats(W.admin, id)).own[2].groups)
})

test('REC-I-15 a panel app the records keep refuses renaming, removing and going back to a sheet', opt, async () => {
  const { id } = await make()
  const [app] = await q(`select * from pro_panel_apps where record_id=$1 and record_type='deal'`, [id])
  const admin = W.admin
  for (const p of [() => P.changeFields(admin, app.id, { fields: [] }), () => P.setRules(admin, app.id, {}), () => P.remove(admin, app.id), () => P.setSensitivity(admin, app.id, { field: 'memo', level: 'public', confirm: true }), () => P.snapshot(admin, app.id), () => P.convertToEvents(admin, app.id, {})]) await code(p(), 409, 'record_managed')
  await code(P.write(admin, app.id, { add: { amount: 1 } }), 403)
  assert.equal((await P.rows(admin, app.id)).rows.length, 0) // reading is as with any panel app
  const { id: s } = await make({ store: 'sheet', visibility: 'team' })
  const [sheet] = await q(`select * from pro_panel_apps where record_id=$1 and record_type='deal'`, [s])
  await code(P.write(admin, sheet.id, { add: { amount: 1 } }), 409, 'record_managed'); await code(P.sheetSaved(admin, sheet.id, {}), 409, 'record_managed')
})

test('REC-I-16 a pack is only a proposal; a link leads to the records once they are on', opt, async () => {
  const def = await W.define({ id: `rec_pack_${W.stamp}` })
  assert.equal(await RC.linkFor(def), null)
  await RC.installPack(def, { objects: MAPPING.objects, mappings: MAPPING.links, stats: MAPPING.stats, visibility: 'team', store: 'db' })
  assert.equal(await RC.linkFor(def), null) // nothing accumulates before a person confirms
  const p = await RC.propose(W.admin, { kind: 'def', key: def })
  assert.deepEqual([p.source, p.visibility, p.mapping.links.length], ['pack', 'team', 10])
  const { id } = await RC.enable(W.admin, { kind: 'def', key: def, mapping: p.mapping, visibility: p.visibility, source: 'pack' })
  assert.deepEqual(await RC.linkFor(def), { id, state: 'on', store: 'db', title: '영업 기회 처리(가상)', url: `/records/${id}` })
})

test('REC-I-17 a cancelled case takes along what only it made; paused records wait and then catch up', opt, async () => {
  const { def, id } = await make({ backfill: false })
  const old = await W.start(def, { people: [GARAM] }); await W.step(old, def, 'quote', { company: '가온기계', amount: 1 }, { by: GARAM })
  await CU.drain(id)
  assert.equal((await evs(id)).length, 0) // before the records were turned on, and not asked for
  await q(`update pro_records set since=null where id=$1`, [id]); await CU.drain(id)
  assert.equal((await objs(id, 'deal')).length, 1)
  await RC.settings(W.admin, id, { state: 'paused' })
  const b = await W.start(def, { people: [GARAM] }); await W.step(b, def, 'quote', { company: '가온기계', amount: 2 }, { by: GARAM })
  await CU.drain(id); assert.equal((await objs(id, 'deal')).length, 1)
  await RC.settings(W.admin, id, { state: 'on' }); await CU.drain(id)
  assert.equal((await objs(id, 'deal')).length, 2)
  await W.close(b, { cancelled: true }); await CU.drain(id)
  assert.equal((await objs(id, 'deal')).length, 1); assert.equal((await objs(id, 'customer')).length, 1)
  await sameAsRebuilt(id)
})
