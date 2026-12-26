// 업무 원장 — 엑셀(design.md R4 · R5). 파일은 이벤트에서 다시 만들 수 있는 사본이다.
//   첫 시트   머리글(항목 이름) + 숨긴 _id 열. 민감 항목은 어느 저장소에서도 들어가지 않는다
//   _record   숨긴 시트: 원장 · 대상 종류 · 이벤트 몇 번까지(seq) · 연결의 판 · 만들 때 있던 _id 들
// 저장소가 엑셀이면 공유 지식에 파일을 둔다: 쓰는 서버는 하나(pro_record_sheets 의 점유), 임시 파일 → 이름 바꾸기. 다른 서버가 오래된 파일을 만나면
// 이벤트에서 다시 만든 뒤 내준다. 연 뒤에 기록이 바뀌어도 저장은 칸마다 맞춘다(merge.js) — 파일 전체를 거절하지 않는다.
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import ExcelJS from 'exceljs'
import { config } from '../../config.js'
import { admin, q } from '../supa.js'
import * as X from '../panelApps/sheet.js'
import { L } from '../lang.js'
import { assertNoLink } from '../noLinks.js'
import * as FD from '../folders/service.js'
import * as F from './fold.js'
import * as MP from './mapping.js'
import * as ST from './store.js'
import * as AC from './access.js'
import { similarOf } from './catchup.js'
import { threeWay } from './merge.js'

const err = (status, message, code) => Object.assign(new Error(message), { status, code })
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex')
const ID = '_id', META = '_record'
const MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const LEASE_S = 60
const WHO = `${process.pid}:${crypto.randomBytes(4).toString('hex')}`

export const sheetFields = (o) => o.fields.filter((f) => !MP.isSensitive(f))
const sheetName = (o) => String(o.label).replace(/[\\/?*[\]:]/g, '').slice(0, 28) || L('기록', 'Records')

// ---------- the workbook ----------
export async function build({ recordId, type, seq, version, object, rows }) {
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Process GPT Lite'
  const ws = wb.addWorksheet(sheetName(object), { views: [{ state: 'frozen', ySplit: 1 }] })
  const fields = sheetFields(object)
  ws.addRow([ID, ...fields.map((f) => f.label)])
  ws.getRow(1).font = { bold: true }
  ws.getColumn(1).hidden = true
  fields.forEach((f, i) => { ws.getColumn(i + 2).width = f.type === 'longtext' ? 36 : Math.min(40, Math.max(12, f.label.length * 2 + 4)) })
  for (const r of rows) ws.addRow([r.id, ...fields.map((f) => { const v = MP.flat(r.vals[f.key]); return v === '' ? null : v })])
  const meta = wb.addWorksheet(META, { state: 'veryHidden' })
  meta.addRow([JSON.stringify({ v: 1, record: recordId, type, seq, version })])
  for (const f of fields) meta.addRow(['col', f.key, f.label])
  for (const r of rows) meta.addRow(['id', r.id])
  return X.bookBuffer(wb)
}
const cellText = (v) => {
  if (v === null || v === undefined) return ''
  if (typeof v === 'object' && !(v instanceof Date)) {
    if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join('')
    return cellText(v.result ?? v.text ?? '')
  }
  return v
}
const reopen = (why) => err(422, why, 'reopen')
// → {seq, version, given, keys, rows: [{id, vals}], problems}. Rows by _id, cells by their heading — never by where they are
export async function read(buf, object, { recordId, type, seq = 0 } = {}) {
  const wb = await X.readBook(buf)
  const metaWs = wb.getWorksheet(META)
  let meta = null
  const cols = [], given = []
  if (metaWs) {
    try { meta = JSON.parse(String(cellText(metaWs.getRow(1).getCell(1).value))) } catch { meta = null }
    metaWs.eachRow((r, i) => { if (i === 1) return; const k = cellText(r.getCell(1).value); if (k === 'col') cols.push({ key: String(cellText(r.getCell(2).value)), label: String(cellText(r.getCell(3).value)) }); else if (k === 'id') given.push(String(cellText(r.getCell(2).value))) })
  }
  if (meta && (meta.record !== recordId || meta.type !== type)) throw reopen(L('다른 업무 기록의 시트예요. 이 기록의 시트를 다시 열어 주세요.', 'This sheet belongs to other records. Open the sheet of these records again.'))
  const fields = sheetFields(object)
  const want = meta ? cols : fields.map((f) => ({ key: f.key, label: f.label }))
  const ws = wb.worksheets.find((w) => w.name !== META && w.state !== 'veryHidden')
  if (!ws) throw reopen(L('기록이 담긴 시트를 찾지 못했어요.', "I couldn't find the sheet with the records."))
  const head = new Map(), row1 = ws.getRow(1), extra = []
  const width = Math.max(ws.columnCount, row1.cellCount)
  for (let c = 1; c <= width; c++) {
    const t = String(cellText(row1.getCell(c).value)).trim()
    if (t === ID || want.some((x) => x.label === t)) { if (head.has(t)) throw reopen(L(`「${t}」 열이 두 개예요. 시트를 다시 열어 고쳐 주세요.`, `There are two "${t}" columns. Open the sheet again.`)); head.set(t, c) } else extra.push(c)
  }
  if (!head.has(ID)) throw reopen(L('행을 알아보는 숨긴 열(_id)이 없어져서 저장하지 않았어요. 시트를 다시 열어 고쳐 주세요.', 'The hidden column that identifies rows (_id) is gone, so nothing was saved. Open the sheet again.'))
  const lost = want.filter((x) => !head.has(x.label))
  if (lost.length) throw reopen(L(`머리글이 바뀌었어요(${lost.map((x) => x.label).join(', ')}). 어느 항목인지 알 수 없어 저장하지 않았어요. 시트를 다시 열어 고쳐 주세요.`, `The headings changed (${lost.map((x) => x.label).join(', ')}), so nothing was saved. Open the sheet again.`))
  let last = 1
  for (let r = ws.rowCount; r >= 2; r--) if (ws.getRow(r).values.some((v) => cellText(v) !== '')) { last = r; break }
  for (const c of extra) for (let r = 1; r <= last; r++) if (cellText(ws.getRow(r).getCell(c).value) !== '') throw reopen(L('업무 기록에 없는 열이 생겼어요. 항목은 업무 기록의 「연결」에서 더해요. 열을 지우거나 시트를 다시 열어 주세요.', "There is a column the records don't have. Add fields under the records' mapping; remove the column or open the sheet again."))
  // a field that is gone, or became sensitive, since the file was made is not taken from it
  const use = want.map((x) => ({ ...x, f: fields.find((f) => f.key === x.key) })).filter((x) => x.f && x.f.type !== 'file')
  const dropped = want.filter((x) => !fields.some((f) => f.key === x.key))
  const rows = [], problems = []
  for (let r = 2; r <= last; r++) {
    const row = ws.getRow(r), vals = {}
    let any = false
    const id = String(cellText(row.getCell(head.get(ID)).value)).trim()
    for (const x of use) {
      const raw = cellText(row.getCell(head.get(x.label)).value)
      if (raw !== '' && raw !== false) any = true
      const got = MP.valueOf(x.f, raw)
      if (got.ok) vals[x.key] = got.value
      else problems.push({ row: r, field: x.label, value: String(raw).slice(0, 80) })
    }
    if (!any && !id) continue
    // (every cell of a row emptied, its id left behind: it was cleared, which is the same as taking it out)
    if (!any && id) continue
    rows.push({ id: id || null, vals })
  }
  return { seq: Number(meta?.seq ?? seq), version: meta?.version ?? null, given: meta ? given : null, keys: use.map((x) => x.key), rows, problems, dropped: dropped.map((x) => x.label) }
}

// ---------- a saved sheet → events ----------
// inside a locked session. direct: the file was changed in the folder without the editor — what was changed there waits for a person
export async function take(s, type, book, { user = null, hash, editable, seen = () => true, direct = false }) {
  const { c, rec, mapping } = s
  const object = mapping.objects.find((o) => o.type === type)
  const { rows: [done] } = await c.query('select 1 from pro_record_events where record_id=$1 and key like $2 limit 1', [rec.id, `hand:${hash}:%`])
  if (done) return { repeat: true, applied: 0, waiting: 0, refused: [] }
  const known = book.rows.map((r) => r.id).filter((x) => /^[0-9a-f-]{36}$/i.test(String(x)))
  await s.loadObjects([...known, ...(book.given || [])])
  const now = new Map([...s.state.objects].filter(([, o]) => o.type === type))
  const count = new Map()
  for (const id of known) count.set(id, (count.get(id) || 0) + 1)
  const present = new Set(known)
  const ask = book.rows.filter((r) => r.id && now.has(r.id) && (count.get(r.id) > 1 || book.keys.some((k) => k in r.vals && !F.same(r.vals[k] ?? '', now.get(r.id).vals[k] ?? '')))).map((r) => r.id)
  const base = await ST.objectsAt(c, rec.id, book.seq, [...ask, ...(book.given || []).filter((x) => !present.has(x))])
  const r = threeWay({ fields: book.keys, rows: book.rows, given: book.given, base, now, baseSeq: book.seq, editable })
  const at = new Date().toISOString()
  let i = 0
  const put = (kind, id, body, vals, b) => s.append({ key: `hand:${hash}:${i++}`, kind, at, actor: user?.id || null, actor_kind: direct ? 'system' : 'person', body: { via: 'sheet', ...body }, data: [{ object_id: id, type, vals: vals || {}, base: b || null }] })
  for (const x of r.edits) {
    if (direct) await put('conflict', x.id, { what: 'file' }, x.vals, Object.fromEntries(Object.keys(x.vals).map((k) => [k, now.get(x.id).vals[k] ?? ''])))
    else await put('edit', x.id, { similar: await renamed(s, object, x.id, x.vals) }, x.vals)
  }
  for (const x of r.conflicts) await put('conflict', x.id, { what: direct ? 'file' : 'sheet' }, x.vals, x.base)
  for (const x of r.adds) { const id = crypto.randomUUID(); await put('add', id, { similar: await renamed(s, object, id, x.vals) }, x.vals) }
  for (const id of r.removes) await put('conflict', id, { remove: true, what: direct ? 'file' : 'sheet' })
  // (the sheet's own columns only: a sensitive name is not told back)
  const named = book.keys.includes(object.title)
  const title = (id) => !named || !seen(id) ? '' : String(MP.flat(now.get(id)?.vals[object.title]) || '').slice(0, 40)
  return { applied: direct ? 0 : r.applied, waiting: r.waiting + (direct ? r.applied : 0), refused: r.refused.map((x) => ({ why: x.why, title: title(x.id) })) }
}
export async function renamed(s, object, id, vals) {
  const k = object.identity[0]
  return object.per === 'shared' && k in vals && vals[k] !== '' ? similarOf(s, object.type, id, String(vals[k])) : []
}

// ---------- the file in the folder (store: sheet) ----------
// the rows and the event number they stand at, read together
export async function current(recordId, type) {
  return ST.tx(async (c) => {
    await c.query('set transaction isolation level repeatable read read only')
    const { rows: [rec] } = await c.query('select * from pro_records where id=$1', [recordId])
    const m = rec && await ST.mappingOf(c, rec)
    const object = m?.mapping.objects.find((o) => o.type === type)
    if (!object) return null
    const { rows } = await c.query('select id, vals from pro_record_objects where record_id=$1 and type=$2 and active order by created_at, id', [recordId, type])
    return { rec, object, version: rec.mapping_version, seq: Number(rec.folded_seq), rows }
  })
}
const place = async (app) => { const folder = await FD.folderById(app.folder_id); return folder ? { folder, file: path.join(folder.repo_path, app.sheet_path) } : null }

// write the file again when it is behind (or was changed by hand). One writer: the lease. → 'fresh' | 'written' | 'busy' | 'none'
export async function refreshOne(app, { hooks = {} } = {}) {
  const at = await place(app)
  if (!at) return 'none'
  const { folder, file } = at
  await q('insert into pro_record_sheets (record_id, type) values ($1,$2) on conflict do nothing', [app.record_id, app.record_type])
  const [mine] = await q(`update pro_record_sheets set lease_by=$3, lease_until=now() + make_interval(secs => $4) where record_id=$1 and type=$2 and (lease_until is null or lease_until < now()) returning *`, [app.record_id, app.record_type, WHO, LEASE_S])
  if (!mine) return 'busy'
  const held = `record_id=$1 and type=$2 and lease_by=$3`, key = [app.record_id, app.record_type, WHO]
  try {
    let now = await current(app.record_id, app.record_type)
    if (!now) return 'none'
    const buf = await fs.readFile(file).catch(() => null)
    const altered = buf && mine.sha && sha(buf) !== mine.sha
    if (altered) { await takeDirect(app, now, buf); now = await current(app.record_id, app.record_type) } else if (buf && Number(mine.seq) >= now.seq && mine.sha) return 'fresh'
    const out = await build({ recordId: app.record_id, type: app.record_type, seq: now.seq, version: now.version, object: now.object, rows: now.rows })
    await fs.mkdir(path.dirname(file), { recursive: true })
    await assertNoLink(folder.repo_path, app.sheet_path)
    const tmp = path.join(path.dirname(file), `.${crypto.randomBytes(6).toString('hex')}.tmp`)
    try {
      await fs.writeFile(tmp, out)
      if (hooks.beforeRename) await hooks.beforeRename()
      // still the writer? (a server that stalled past its lease leaves the file to the one that took over)
      if (!(await q(`update pro_record_sheets set lease_until=now() + make_interval(secs => $4) where ${held} returning 1`, [...key, LEASE_S])).length) return 'busy'
      await fs.rename(tmp, file)
    } finally { await fs.rm(tmp, { force: true }) }
    await q(`update pro_record_sheets set seq=$4, sha=$5, written_at=now(), last_error=null where ${held}`, [...key, now.seq, sha(out)])
    await FD.commitMain(folder, { name: 'Process GPT Lite', email: 'lite@process-gpt.local' }, L(`업무 기록: ${app.title} (${now.rows.length}행)`, `Records: ${app.title} (${now.rows.length} rows)`)).catch((e) => console.warn('[records] commit', e.message))
    return 'written'
  } catch (e) {
    await q(`update pro_record_sheets set last_error=$4 where ${held}`, [...key, String(e.message).slice(0, 300)]).catch(() => {})
    throw e
  } finally { await q(`update pro_record_sheets set lease_by=null, lease_until=null where ${held}`, key).catch(() => {}) }
}
async function takeDirect(app, now, buf) {
  const hash = sha(buf).slice(0, 24)
  let book = null, problem = null
  try { book = await read(buf, now.object, { recordId: app.record_id, type: app.record_type }) } catch (e) { problem = e.message }
  await ST.change(app.record_id, async (s) => {
    if (!book) return s.append({ key: `file:${app.record_type}:${hash}`, kind: 'file', actor_kind: 'system', body: { type: app.record_type, problem } })
    return take(s, app.record_type, book, { hash, editable: () => true, direct: true })
  })
}
export async function refresh(recordId, opts) {
  const apps = await q(`select a.* from pro_panel_apps a join pro_records r on r.id=a.record_id where a.record_id=$1 and a.tier='sheet' and r.store='sheet'`, [recordId])
  const out = []
  for (const a of apps) out.push(await refreshOne(a, opts))
  return out
}

// ---------- in the editor ----------
async function upload(rec, buf) {
  const key = `pgpt-pro/records/${rec.id}/${crypto.randomBytes(16).toString('hex')}.xlsx`
  const { error } = await admin.storage.from('files').upload(key, buf, { contentType: MIME, upsert: false })
  if (error) throw err(500, L(`시트를 열 준비를 못 했어요: ${error.message}`, `I couldn't get the sheet ready to open: ${error.message}`))
  return `${config.supabaseUrl}/storage/v1/object/public/files/${key}`
}
// what this person opens: only the rows they may see. The folder's own file when it stands where the events stand, else a new one
export async function bytesFor(user, rec, type) {
  const now = await current(rec.id, type)
  if (!now) throw err(404, L('그런 업무 대상이 없어요.', 'There is no such business object.'), 'not_found')
  if (!sheetFields(now.object).length) throw err(422, L('모든 항목이 민감 정보라 엑셀로 열 수 없어요.', 'Every field is sensitive, so it cannot be opened as a sheet.'), 'sensitive')
  if (rec.store === 'sheet') {
    const [app] = await q('select * from pro_panel_apps where record_id=$1 and record_type=$2', [rec.id, type])
    const at = app && await place(app)
    if (at) {
      await refreshOne(app).catch((e) => console.warn('[records] sheet', e.message))
      const [st] = await q('select * from pro_record_sheets where record_id=$1 and type=$2', [rec.id, type])
      const buf = await fs.readFile(at.file).catch(() => null)
      const again = await current(rec.id, type)
      if (buf && st && sha(buf) === st.sha && Number(st.seq) >= again.seq) return { buf, seq: Number(st.seq), count: again.rows.length, object: again.object }
    }
  }
  const ids = await AC.idsFor(user, rec.id, 'row')
  const rows = now.rows.filter((r) => ids.has(r.id))
  return { buf: await build({ recordId: rec.id, type, seq: now.seq, version: now.version, object: now.object, rows }), seq: now.seq, count: rows.length, object: now.object }
}
// (the copies opened earlier: the editor has long read them after a day — cleared as the next one is opened, and now and then by the catch-up)
const DAY = 24 * 3600_000
export async function clearCopies(rec) {
  const dir = `pgpt-pro/records/${rec.id}`
  const { data } = await admin.storage.from('files').list(dir, { limit: 200, sortBy: { column: 'created_at', order: 'asc' } })
  const old = (data || []).filter((f) => f.created_at && Date.now() - new Date(f.created_at).getTime() > DAY)
  if (old.length) await admin.storage.from('files').remove(old.map((f) => `${dir}/${f.name}`))
}
export async function open(user, rec, type) {
  clearCopies(rec).catch((e) => console.warn('[records] copies', e.message))
  const b = await bytesFor(user, rec, type)
  return { url: await upload(rec, b.buf), name: `${rec.title} · ${b.object.label}.xlsx`.replace(/[\\/:*?"<>|]+/g, ' '), seq: b.seq, count: b.count, hidden: b.object.fields.filter((f) => MP.isSensitive(f)).map((f) => f.label) }
}
async function fetchSaved(url) {
  let u
  try { u = new URL(String(url || '')) } catch { throw err(400, L('저장한 시트 주소가 올바르지 않아요.', 'The saved sheet address is not valid.')) }
  const base = new URL(config.supabaseUrl)
  if (!u.pathname.startsWith('/storage/v1/object/') || (u.host !== base.host && !/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(u.host))) throw err(400, L('저장한 시트 주소가 올바르지 않아요.', 'The saved sheet address is not valid.'))
  const res = await fetch(new URL(u.pathname + u.search, base))
  if (!res.ok) throw err(502, L(`저장한 시트를 받지 못했어요(${res.status}).`, `I couldn't fetch the saved sheet (${res.status}).`))
  return Buffer.from(await res.arrayBuffer())
}
export async function saveBytes(user, rec, type, buf, { seq = 0 } = {}) {
  const hash = sha(Buffer.concat([Buffer.from(String(user.id)), buf])).slice(0, 24)
  const [people, mine] = [await AC.idsFor(user, rec.id, 'people'), await AC.idsFor(user, rec.id, 'row')]
  const out = await ST.change(rec.id, async (s) => {
    const object = s.mapping.objects.find((o) => o.type === type)
    if (!object) throw err(404, L('그런 업무 대상이 없어요.', 'There is no such business object.'), 'not_found')
    const book = await read(buf, object, { recordId: rec.id, type, seq })
    const r = await take(s, type, book, { user, hash, seen: (id) => mine.has(id), editable: (id) => people.has(id) || s.state.objects.get(id)?.created_by === user.id && s.state.objects.get(id)?.via === 'hand' })
    return { ...r, problems: book.problems, dropped: book.dropped, seq: Number(s.rec.folded_seq) }
  })
  await refresh(rec.id).catch((e) => console.warn('[records] sheet', e.message))
  return out
}
// saved → what was taken, and the sheet as it stands now to go on with
export async function saved(user, rec, type, { url, seq }) {
  const r = await saveBytes(user, rec, type, await fetchSaved(url), { seq: Number(seq) || 0 })
  return { ...r, sheet: await open(user, rec, type) }
}
