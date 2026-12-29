// 회사 자료 — 엑셀(data-architecture.md 10절): 내보내기 · 가져오기 · 열어서 고치기. 원본은 테이블이고 파일은 사본이다.
//   첫 시트  머리글(열 이름표) + 숨긴 _id 열. 민감 열은 들어가지 않는다. 참조 칸에는 가리키는 행의 이름이 적힌다
//   _data    숨긴 시트: 어느 테이블인지와 연 때의 값. 저장할 때 이것과 견주어 「시트에서 고친 칸」을 안다(merge.js)
// 엑셀 안에서는 관계도 타입도 지켜지지 않는다. 들어올 때 서버와 DB 가 지킨다: 넣을 수 없는 값은 넣지 않고 어느 칸인지 돌려준다.
import crypto from 'node:crypto'
import ExcelJS from 'exceljs'
import { config } from '../../config.js'
import { admin, q } from '../supa.js'
import * as X from '../panelApps/sheet.js'
import * as P from '../privateStore.js'
import { namesOf } from '../people.js'
import { L } from './say.js'
import * as DB from './db.js'
import * as AC from './access.js'
import * as R from './rows.js'
import { tableOf, columnOf, own, titleOf, at, show, selectList } from './catalog.js'
import { err, quoted, valueOf, UUID } from './types.js'
import { threeWay } from './merge.js'

const ID = '_id', META = '_data', MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
export const MAX = 20_000
// (a reference is written as the name of its row: where that name is sensitive, the reference stays out of the file as well)
const columnsFor = ({ t, cat }) => own(t).filter((c) => !c.sensitive && c.kind !== 'other' && !(c.ref && titleOf(tableOf(cat, c.ref.table))?.sensitive))
const readOnlyKind = (c) => c.kind === 'file' || c.kind === 'person' || c.far
const day9 = (v) => { const d = new Date(new Date(v).getTime() + 9 * 3600_000); return d.toISOString().slice(0, 16).replace('T', ' ') }

// a value as the sheet shows it. Every shown word reads back to the same value (parse below)
const shown = (c, v, names) => {
  if (v === null || v === undefined) return ''
  if (c.ref) return names[c.id]?.names[String(v)] ?? ''
  switch (c.kind) {
    case 'number': case 'money': { const n = Number(v); return String(n) === String(v) || Number.isSafeInteger(n) ? n : String(v) }
    case 'checkbox': return v ? L('예', 'Yes') : L('아니오', 'No')
    case 'choice': return c.choices?.find((x) => x.value === v)?.label ?? String(v)
    case 'datetime': return day9(v)
    case 'person': return names[c.id]?.names[String(v)] ?? ''
    case 'file': return v.name || ''
    default: return String(v)
  }
}
const cellText = X.cellText
const plain = (v) => { const x = cellText(v); return x instanceof Date ? x.toISOString().slice(0, x.toISOString().slice(11, 19) === '00:00:00' ? 10 : 16).replace('T', ' ') : typeof x === 'string' ? x.trim() : x }
// (a word that a spreadsheet would run as a formula is written as text: exceljs keeps strings as strings)
async function rowsOf(user, a) {
  const params = [], cond = a.may.sees === 'case' ? `where ${AC.mineSql(a.conn, a.t, a.w, 's', params)}` : '', cols = columnsFor(a)
  return DB.tx(a.conn, { readOnly: true, statementMs: 20_000, snapshot: true }, async (c) => {
    const key = a.conn.kind === 'outside' ? (a.t.key ? `s.${quoted(a.t.key)}::text` : 'null') : 's.id::text'
    const { rows } = await c.query(`select ${key} as "id"${cols.length ? `, ${selectList(cols, 's.')}` : ''} from ${at(a.cat, a.t)} s ${cond} order by ${a.conn.kind === 'outside' ? '1' : 's.created_at, s.id'} limit ${MAX + 1}`, params)
    if (rows.length > MAX) throw err(422, L(`${MAX.toLocaleString('en-US')}행이 넘어서 엑셀로 열 수 없어요. 통계나 찾기를 써 주세요.`, `It has more than ${MAX.toLocaleString('en-US')} rows, too many for a sheet. Use statistics or search.`), 'many')
    const names = await R.linked(c, a, rows)
    for (const p of cols.filter((x) => x.kind === 'person')) names[p.id] = { names: await namesOf([...new Set(rows.map((r) => r[p.name]).filter(Boolean))]) }
    return { rows, names, cols }
  })
}
const sheetName = (s) => String(s).replace(/[\\/?*[\]:]/g, '').slice(0, 28) || L('자료', 'Data')
export async function build(user, a) {
  const { rows, names, cols } = await rowsOf(user, a), wb = new ExcelJS.Workbook()
  if (!cols.length) throw err(422, L('모든 열이 민감한 정보를 담고 있어 엑셀로 열 수 없어요.', 'Every column is sensitive, so it cannot be opened as a sheet.'), 'sensitive')
  wb.creator = 'Process GPT Lite'
  const ws = wb.addWorksheet(sheetName(a.t.label), { views: [{ state: 'frozen', ySplit: 1 }] })
  ws.addRow([ID, ...cols.map((c) => c.label)]); ws.getRow(1).font = { bold: true }; ws.getColumn(1).hidden = true
  cols.forEach((c, i) => { ws.getColumn(i + 2).width = c.kind === 'longtext' ? 36 : Math.min(40, Math.max(12, c.label.length * 2 + 4)) })
  const cells = rows.map((r) => [r.id, ...cols.map((c) => { const v = shown(c, r[c.name], names); return v === '' ? null : v })])
  for (const r of cells) ws.addRow(r)
  if (rows.length) cols.forEach((c, i) => { if (['choice', 'checkbox'].includes(c.kind)) { const f = `"${(c.kind === 'checkbox' ? [L('예', 'Yes'), L('아니오', 'No')] : c.choices.map((x) => x.label)).join(',')}"`; if (f.length < 250 && !(c.choices || []).some((x) => x.label.includes(','))) for (let r = 2; r <= rows.length + 1; r++) ws.getCell(r, i + 2).dataValidation = { type: 'list', allowBlank: true, formulae: [f] } } })
  const meta = wb.addWorksheet(META, { state: 'veryHidden' })
  meta.addRow([JSON.stringify({ v: 1, table: a.t.id, columns: cols.map((c) => ({ id: c.id, label: c.label })) })])
  for (const r of cells) meta.addRow(r)
  return { buf: await X.bookBuffer(wb), count: rows.length, hidden: own(a.t).filter((c) => c.kind !== 'other' && !cols.includes(c)).map((c) => c.label), locked: cols.filter(readOnlyKind).map((c) => c.label) }
}
const fileName = (a) => `${a.t.label}.xlsx`.replace(/[\\/:*?"<>|]+/g, ' ')
export async function download(user, connId, tableId) { const a = await R.open(user, connId, tableId), b = await build(user, a); return { buf: b.buf, name: fileName(a), mime: MIME } }

// ---------- open and save ----------
// the copy an editor opens lives in the private store (lib/privateStore.js), under the person who opened it, and is reached by an address that ends
// in an hour; what the editor saves lands beside it. A day later both are cleared
const DAY = 24 * 3600_000, OPEN_S = 3600
const mine = (user) => `data/${P.seg(config.tenantId)}/${String(user.id).toLowerCase()}/`
export async function clearCopies(ms = DAY) {
  const old = await q(`select name from storage.objects where bucket_id=$1 and starts_with(name, $2) and created_at < now() - make_interval(secs => $3) limit 500`, [P.BUCKET, `data/${P.seg(config.tenantId)}/`, ms / 1000])
  if (old.length) await admin.storage.from(P.BUCKET).remove(old.map((f) => f.name))
  return old.length
}
export async function open(user, connId, tableId) {
  const a = await R.open(user, connId, tableId)
  if (a.conn.kind === 'outside') throw err(403, L('이 자료는 읽기만 할 수 있어요. 내려받아 보세요.', 'This data can only be read. Download it instead.'), 'read_only')
  const b = await build(user, a), key = `${mine(user)}${crypto.randomBytes(16).toString('hex')}/sheet.xlsx`
  clearCopies().catch((e) => console.warn('[company data] copies', e.message))
  let url
  try { await P.put(key, b.buf, MIME); url = await P.signedUrl(key, OPEN_S) } catch (e) { console.warn('[company data] sheet', e.message); throw err(500, L('시트를 열 준비를 못 했어요. 잠시 뒤에 다시 해 주세요.', "The sheet couldn't be made ready. Try again shortly.")) }
  return { url, name: fileName(a), count: b.count, hidden: b.hidden, locked: b.locked }
}
const reopen = (ko, en) => err(422, L(ko, en), 'reopen')
function metaOf(wb, tableId) {
  const ws = wb.getWorksheet(META)
  if (!ws) return null
  let m = null
  try { m = JSON.parse(String(cellText(ws.getRow(1).getCell(1).value))) } catch { return null }
  if (m?.table !== tableId) throw reopen('다른 테이블의 시트예요. 이 테이블의 시트를 다시 열어 주세요.', 'This sheet belongs to another table. Open the sheet of this table again.')
  const base = new Map()
  for (let r = 2; r <= ws.rowCount; r++) { const id = String(cellText(ws.getRow(r).getCell(1).value)); if (UUID.test(id)) base.set(id, Object.fromEntries(m.columns.map((c, i) => [c.id, plain(ws.getRow(r).getCell(i + 2).value)]))) }
  return { columns: m.columns, base }
}
// a word in a sheet → the value of its column. A name in a reference must be the name of exactly one row this person may pick
async function reader(user, a, cols, words) {
  const refs = new Map()
  for (const c of cols.filter((x) => x.ref)) {
    const to = tableOf(a.cat, c.ref.table), title = to && titleOf(to), may = to && AC.over(a.w, to, (await AC.owners(a.conn)).get(to.id)), list = [...new Set(words(c).map((x) => String(x)).filter(Boolean))], got = new Map()
    if (title && may.sees !== 'none' && (!title.sensitive || may.open) && list.length) {
      const p = [list], cond = may.sees === 'case' ? ` and ${AC.mineSql(a.conn, to, a.w, 's', p)}` : ''
      for (const r of (await DB.tx(a.conn, { readOnly: true }, (x) => x.query(`select btrim(${show(title, 's.')}::text) as name, count(*)::int as n, min(s.id::text) as id from ${at(a.cat, to)} s where btrim(${show(title, 's.')}::text) = any($1)${cond} group by 1`, p))).rows) got.set(r.name, r)
    }
    refs.set(c.id, { got, label: may && may.sees !== 'none' ? to.label : c.label })
  }
  return (c, v) => {
    if (v === '' || v === null || v === undefined) return { ok: true, value: null }
    if (!c.ref) return valueOf(c, v)
    const r = refs.get(c.id).got.get(String(v).trim())
    return r?.n === 1 ? { ok: true, value: r.id } : { ok: false, why: r ? L(`「${refs.get(c.id).label}」에 같은 이름이 ${r.n}개 있어요`, `"${refs.get(c.id).label}" has ${r.n} rows of that name`) : L(`「${refs.get(c.id).label}」에 없는 이름이에요`, `no such name in "${refs.get(c.id).label}"`) }
  }
}
const COLUMN = (n) => { let s = ''; for (; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s; return s }
export async function save(user, connId, tableId, buf, { opened = null, removes = false } = {}) {
  const a = await R.open(user, connId, tableId)
  if (a.conn.kind === 'outside') throw err(403, L('이 자료는 읽기만 할 수 있어요.', 'This data can only be read.'), 'read_only')
  const wb = await X.readBook(buf)
  const meta = metaOf(wb, a.t.id) || (opened ? metaOf(await X.readBook(opened), a.t.id) : null)
  if (!meta) throw reopen('이 화면에서 연 시트가 아니라서 무엇을 고쳤는지 알 수 없어요. 새 자료라면 「가져오기」를 써 주세요.', "This sheet wasn't opened from here, so what was changed can't be told. Use Import for new data.")
  const ws = wb.worksheets.find((w) => w.name !== META && w.state !== 'veryHidden')
  if (!ws) throw reopen('자료가 담긴 시트를 찾지 못했어요.', "The sheet with the data wasn't found.")
  const head = new Map(), width = Math.max(ws.columnCount, ws.getRow(1).cellCount), extra = []
  for (let c = 1; c <= width; c++) {
    const w = String(cellText(ws.getRow(1).getCell(c).value)).trim()
    if (w === ID || meta.columns.some((x) => x.label === w)) { if (head.has(w)) throw reopen(`「${w}」 열이 두 개예요. 시트를 다시 열어 고쳐 주세요.`, `There are two "${w}" columns. Open the sheet again.`); head.set(w, c) } else extra.push(c)
  }
  const lost = [...(head.has(ID) ? [] : [ID]), ...meta.columns.filter((x) => !head.has(x.label)).map((x) => x.label)]
  if (lost.length) throw reopen(`열이 없어지거나 머리글이 바뀌어서(${lost.join(', ')}) 저장하지 않았어요. 시트를 다시 열어 고쳐 주세요.`, `Columns are gone or renamed (${lost.join(', ')}), so nothing was saved. Open the sheet again.`)
  let last = 1
  for (let r = ws.rowCount; r >= 2; r--) if (ws.getRow(r).values.some((v) => cellText(v) !== '')) { last = r; break }
  if (extra.some((c) => { for (let r = 1; r <= last; r++) if (cellText(ws.getRow(r).getCell(c).value) !== '') return true; return false })) throw reopen('테이블에 없는 열이 생겼어요. 열은 테이블 그림에서 더해요. 그 열을 지우거나 시트를 다시 열어 주세요.', "There is a column the table doesn't have. Add columns on the diagram; remove it or open the sheet again.")
  // a column that is gone, or became sensitive, since the file was made is not taken from it
  const use = meta.columns.map((x) => ({ ...x, c: columnOf(a.t, x.id) })).filter((x) => columnsFor(a).includes(x.c) && !readOnlyKind(x.c))
  const rows = []
  for (let r = 2; r <= last; r++) { const row = ws.getRow(r), vals = Object.fromEntries(use.map((x) => [x.id, plain(row.getCell(head.get(x.label)).value)])); const id = String(cellText(row.getCell(head.get(ID)).value)).trim(); if (Object.values(vals).some((v) => v !== '' && v !== false)) rows.push({ id: UUID.test(id) ? id : null, vals, at: r }) }
  const read = await reader(user, a, use.map((x) => x.c), (c) => [...rows.map((r) => r.vals[c.id]), ...[...meta.base.values()].map((b) => b[c.id])])
  const key = `sheet:${crypto.createHash('sha256').update(String(user.id)).update(buf).digest('hex').slice(0, 40)}`, sys = quoted(DB.sysOf(a.conn))
  return DB.tx(a.conn, { act: { via: 'sheet', actor: user.id, name: user.name, key }, statementMs: 30_000 }, async (c) => {
    if (!(await c.query(`select ${sys}.receive($1, null) as ok`, [key])).rows[0].ok) return { repeat: true, applied: 0, clashes: [], problems: [], gone: [], refused: 0 }
    const ids = [...new Set([...rows.map((r) => r.id).filter(Boolean), ...meta.base.keys()])]
    const p = [ids], mine = a.may.manage ? 'true' : AC.mineSql(a.conn, a.t, a.w, 's', p)
    const nowRows = (await c.query(`select s.id::text as id, ${mine} as "_mine", ${selectList(own(a.t).filter((x) => !x.sensitive || x.id === a.t.title), 's.')} from ${at(a.cat, a.t)} s where s.id = any($1::uuid[]) for update of s`, p)).rows
    const names = await R.linked(c, a, nowRows)
    const words = (r) => Object.fromEntries(use.map((x) => [x.id, shown(x.c, r[x.c.name], names)]))
    const now = new Map(nowRows.map((r) => [r.id, { vals: words(r) }])), can = new Map(nowRows.map((r) => [r.id, r._mine]))
    const m = threeWay({ fields: use.map((x) => x.id), rows, given: [...meta.base.keys()], base: new Map([...meta.base].map(([id, vals]) => [id, { vals }])), now, editable: (id) => can.get(id) === true })
    const title = titleOf(a.t), titled = (id) => { const r = nowRows.find((x) => x.id === id); return !title || title.sensitive ? '' : String(r?.[title.name] ?? '').slice(0, 60) }
    const problems = [], where = (vals, k) => { const r = rows.find((x) => x.vals === vals || (vals && Object.entries(vals).every(([f, v]) => x.vals[f] === v))); return r ? `${COLUMN(head.get(meta.columns.find((x) => x.id === k).label))}${r.at}` : '' }
    let applied = 0
    const take = (vals, id) => { const out = new Map(); for (const [k, v] of Object.entries(vals)) { const col = columnOf(a.t, k), got = read(col, v); if (!got.ok || (got.value === null && col.required)) problems.push({ cell: where(id ? rows.find((x) => x.id === id)?.vals : vals, k), row: id ? titled(id) : '', column: col.label, value: String(v).slice(0, 80), why: got.why || (got.ok ? L('꼭 채워야 하는 열이에요', 'it is required') : L('이 열에 넣을 수 없는 값이에요', "it can't be put in this column")) }); else out.set(col, got.value) } return out }
    for (const e of m.edits) { const v = take(e.vals, e.id); if (v.size) { await R.updateRow(c, a.cat, a.t, e.id, v); applied += v.size } }
    let refused = m.refused.filter((x) => x.why === 'permission').length
    const added = []
    for (const x of m.adds) {
      if (!a.may.manage) { refused++; continue }
      const before = problems.length, v = take(x.vals), miss = own(a.t).filter((y) => y.required && (v.get(y) ?? null) === null)
      if (miss.length) { if (problems.length === before) problems.push({ cell: '', row: L('새 행', 'New row'), column: miss.map((y) => y.label).join(' · '), value: '', why: L('꼭 채워야 하는 열이에요', 'it is required') }); continue }
      const id = await R.insertRow(c, a.cat, a.t, v)
      await c.query(`select ${sys}.hold_case($1, $2, $3, $4)`, [`hand:${user.id}`, a.t.id, id, id]); added.push(id); applied += v.size
    }
    // rows that are gone from the sheet go only when the person says so: a filter or a paste over them looks the same
    const gone = a.may.manage ? m.removes : []
    let removed = 0
    if (removes) for (const id of gone) { await c.query('savepoint one'); try { await c.query(`delete from ${at(a.cat, a.t)} where id=$1::uuid`, [id]); removed++; await c.query('release savepoint one') } catch (e) { await c.query('rollback to savepoint one'); problems.push({ cell: '', row: titled(id), column: '', value: '', why: R.explain(e, a.t, { deleting: true }).message }) } }
    const clashes = m.conflicts.flatMap((x) => Object.entries(x.vals).map(([k, v]) => ({ id: x.id, row: titled(x.id), column: { id: k, label: columnOf(a.t, k).label }, sheet: String(v ?? ''), now: String(now.get(x.id).vals[k] ?? '') })))
    await c.query(`select ${sys}.received($1, $2)`, [key, [a.t.id]])
    return { applied, added: added.length, removed, clashes, problems, gone: removes ? [] : gone.map((id) => ({ id, row: titled(id) })), refused }
  }).catch((e) => { throw R.explain(e, a.t) })
}
// url: what the editor saved, beside the copy this person was given — any other address is not read. from: the copy it was opened as
export async function saved(user, connId, tableId, { url, from = null, removes = false }) {
  const at_ = (u) => { const o = P.objectOfUrl(u) || (config.supabasePublicUrl ? P.objectOfUrl(u, config.supabasePublicUrl) : null); return o?.bucket === P.BUCKET && o.key.startsWith(mine(user)) ? o.key : null }
  const key = at_(url), first = from ? at_(from) : null
  if (!key || !P.editedIn(P.dirOf(key), key) || (from && !first)) throw err(400, L('저장한 시트 주소가 올바르지 않아요.', 'The saved sheet address is not valid.'), 'address')
  const take = async (k) => { try { return (await P.bytes(k)).buf } catch { throw reopen('저장한 시트를 찾지 못했어요. 시트를 다시 열어 주세요.', "The saved sheet wasn't found. Open the sheet again.") } }
  const r = await save(user, connId, tableId, await take(key), { opened: first ? await take(first) : null, removes: removes === true })
  return { ...r, sheet: await open(user, connId, tableId) }
}
// the cells a sheet and the table disagree on: the person says which stays
export async function settle(user, connId, tableId, { cells }) {
  const a = await R.open(user, connId, tableId), list = (Array.isArray(cells) ? cells : []).slice(0, 500)
  const read = await reader(user, a, own(a.t), (c) => list.filter((x) => x.column === c.id).flatMap((x) => [x.value, x.now ?? '']))
  for (const x of list) { const c = columnOf(a.t, x.column), got = c && read(c, x.value); if (!got?.ok) throw err(422, L(`「${c?.label || ''}」에 넣을 수 없는 값이에요.`, `This can't be put in "${c?.label || ''}".`), 'value'); const was = x.now === undefined ? null : read(c, x.now); await R.edit(user, connId, tableId, x.id, { vals: { [c.id]: got.value }, ...(was?.ok ? { was: { [c.id]: was.value } } : {}) }) }
  return { ok: true, n: list.length }
}

// ---------- import: rows of somebody else's sheet ----------
// what is in it, and which of its columns are called the same as ours: the person points out the rest
function firstSheet(wb) { const ws = wb.worksheets.find((w) => w.state === 'visible' && w.rowCount > 0); if (!ws) throw err(422, L('파일에서 자료를 찾지 못했어요.', 'There is no data in the file.'), 'empty'); return ws }
function headed(ws) {
  let h = 1
  while (h < Math.min(ws.rowCount, 20) && ws.getRow(h).values.filter((v) => cellText(v) !== '').length < 2 && ws.columnCount > 1) h++ // (a title line above the headings)
  const cols = []
  for (let c = 1; c <= Math.min(200, ws.columnCount); c++) { const w = String(plain(ws.getRow(h).getCell(c).value)).slice(0, 80); if (w && w !== ID) cols.push({ at: c, name: w }) }
  const rows = []
  for (let r = h + 1; r <= ws.rowCount; r++) { const v = cols.map((c) => plain(ws.getRow(r).getCell(c.at).value)); if (v.some((x) => x !== '')) rows.push({ at: r, v }) }
  if (!cols.length || !rows.length) throw err(422, L('첫 행에 열 이름, 그 아래에 자료가 있는 파일이어야 해요.', 'The file needs column names on its first line and rows below.'), 'empty')
  if (rows.length > MAX) throw err(422, L(`한 번에 ${MAX.toLocaleString('en-US')}행까지 가져올 수 있어요.`, `Up to ${MAX.toLocaleString('en-US')} rows at a time.`), 'many')
  return { cols, rows }
}
async function managed(user, tableId) {
  const a = await R.open(user, null, tableId)
  if (!a.may.manage) throw err(403, L('가져오기는 이 테이블을 관리하는 사람만 할 수 있어요.', 'Only its managers can import into this table.'), 'forbidden')
  return a
}
export async function look(user, tableId, buf) {
  const a = await managed(user, tableId), { cols, rows } = headed(firstSheet(await X.readBook(buf))), ours = own(a.t).filter((c) => !readOnlyKind(c) && c.kind !== 'other')
  return { rows: rows.length, columns: cols.map((c, i) => ({ at: c.at, name: c.name, eg: [...new Set(rows.slice(0, 200).map((r) => String(r.v[i])).filter(Boolean))].slice(0, 3), to: ours.find((x) => x.label === c.name || x.name === c.name)?.id || null })), into: ours.map((c) => ({ id: c.id, label: c.label, kind: c.kind, required: c.required })) }
}
// map: {our column id: its place in the file} · go false: only what would come in
export async function bring(user, tableId, buf, { map, go = false, twice = 'skip' }) {
  const a = await managed(user, tableId), { cols, rows } = headed(firstSheet(await X.readBook(buf)))
  const pairs = Object.entries(map || {}).map(([k, p]) => ({ c: columnOf(a.t, k), i: cols.findIndex((x) => x.at === Number(p)) })).filter((x) => x.i >= 0)
  if (!pairs.length || pairs.some((x) => !x.c || x.c.system || readOnlyKind(x.c))) throw err(422, L('어느 열을 어디에 넣을지 골라 주세요.', 'Choose which columns go where.'), 'map')
  const read = await reader(user, a, pairs.map((x) => x.c), (c) => rows.map((r) => r.v[pairs.find((x) => x.c === c).i])), problems = [], good = [], title = titleOf(a.t), held = pairs.find((x) => x.c === title)
  const there = held && !title.ref ? new Set((await DB.tx(a.conn, { readOnly: true }, (c) => c.query(`select btrim(s.${quoted(title.name)}::text) as n from ${at(a.cat, a.t)} s where btrim(s.${quoted(title.name)}::text) = any($1)`, [[...new Set(rows.map((r) => String(r.v[held.i]).trim()).filter(Boolean))]]))).rows.map((r) => r.n)) : new Set()
  let same_ = 0
  for (const r of rows) {
    const vals = new Map(); let ok = true
    for (const { c, i } of pairs) { const got = read(c, r.v[i]); if (got.ok) vals.set(c, got.value); else { ok = false; problems.push({ cell: `${COLUMN(cols[i].at)}${r.at}`, column: c.label, value: String(r.v[i]).slice(0, 80), why: got.why || L('이 열에 넣을 수 없는 값이에요', "it can't be put in this column") }) } }
    const miss = own(a.t).filter((c) => c.required && (vals.get(c) ?? null) === null && ok)
    if (miss.length) { ok = false; problems.push({ cell: `${r.at}`, column: miss.map((c) => c.label).join(' · '), value: '', why: L('꼭 채워야 하는 열이에요', 'it is required') }) }
    if (!ok) continue
    if (held && there.has(String(r.v[held.i]).trim())) { same_++; if (twice !== 'add') continue }
    good.push(vals)
  }
  const out = { ready: good.length, same: same_, problems: problems.slice(0, 200), bad: new Set(problems.map((p) => p.cell.replace(/^[A-Z]+/, ''))).size }
  if (!go) return out
  const key = `import:${crypto.createHash('sha256').update(a.t.id).update(JSON.stringify([map, twice])).update(buf).digest('hex').slice(0, 40)}`, sys = quoted(DB.sysOf(a.conn))
  return DB.tx(a.conn, { act: { via: 'import', actor: user.id, name: user.name, key }, statementMs: 60_000 }, async (c) => {
    if (!(await c.query(`select ${sys}.receive($1, null) as ok`, [key])).rows[0].ok) throw err(409, L('이 파일은 이미 가져왔어요.', 'This file was already imported.'), 'repeat')
    for (const v of good) await R.insertRow(c, a.cat, a.t, v)
    await c.query(`select ${sys}.received($1, $2)`, [key, [a.t.id]])
    return { ...out, added: good.length }
  }).catch((e) => { throw R.explain(e, a.t) })
}
