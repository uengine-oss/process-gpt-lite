// 회사 자료 — 답하기 전에 다 찼는지 견준다(change data-grows-from-questions, design D2 · D14). 물음에 쓰는 칸마다 본다. 고치지 않고 읽기만 한다.
//   모자란 것      행이 없음 · 행은 있는데 칸이 비고 끝난 단계에는 값이 있음 → 단계에 적힌 값으로 채워 센다
//   사람이 뺀 것   「만들지 않기」 · 「넣지 않기」로 닫음, 행이나 값을 지움 → 원본에서 되찾지 않는다. 지운 뒤에 다시 낸 값은 쓴다(지운 행은 아니다)
//   고친 값        테이블의 값이 단계의 값보다 먼저다. 볼 수 없는 테이블이면 단계에 적힌 값이다
// 원본은 lib/sor/turns.js 의 자리 안에서만 읽는다(x.turn). 볼 수 없는 건은 읽지 않고, 모자란 것이 있다는 것만 안다(unsure).
import { q } from '../supa.js'
import * as DB from './db.js'
import * as AC from './access.js'
import * as O from './origin.js'
import * as SRC from './sources.js'
import * as G from './grown.js'
import { names } from './was.js'
import { tableOf, columnOf, at } from './catalog.js'
import { UUID, quoted } from './types.js'

export const LIMITS = { cases: 100_000 }
const HAND = new Set(['hand', 'sheet', 'import', 'direct', 'merge'])
const time = (d) => (d ? new Date(d).getTime() : 0)
const textSql = (c, a) => (c.kind === 'file' ? `coalesce(${a}.${quoted(c.name)}->>'name', ${a}.${quoted(c.name)}->>'url')` : `${a}.${quoted(c.name)}::text`)
// how this person may see a table: every row, the rows of their own cases, none
const seesOf = (x, t) => AC.over(x.w, t, x.home.owns.get(t.id))
const app = (x, fn) => DB.tx(x.home.conn, { readOnly: true }, fn)

// x: {user, w, home, procs, fields, turn, only, room, gone} — one question's own (only: the cases it is about · room: the cases everybody in the room may see · gone: a case
// thrown away is asked about on its own screen). One table beside the cases of the process that fills it
async function open(x, t) {
  x.opened ||= new Map()
  if (!x.opened.has(t.id)) x.opened.set(t.id, look(x, t))
  return x.opened.get(t.id)
}
async function look(x, t) {
  const own = x.home.owns.get(t.id), b = own && x.home.procs.find((p) => p.proc_kind === own.kind && String(p.proc_key).toLowerCase() === String(own.key).toLowerCase())
  const links = (b?.links || []).filter((l) => l.table === t.id), proc = b && x.procs.find((p) => p.id.toLowerCase() === O.procId(b.proc_kind, b.proc_key).toLowerCase())
  if (!links.length || !proc?.read) return null
  const steps = [...new Set(links.filter((l) => !l.source.startsWith('$row:')).map((l) => l.step))].filter((s) => proc.steps.some((y) => y.id === s))
  if (!steps.length) return null
  const { rows: units, total, last } = await x.turn((c) => O.units(c, x.user, [proc], steps, { all: true, limit: LIMITS.cases }))
  if (x.only) units.splice(0, units.length, ...units.filter((u) => x.only.has(u.id)))
  if (x.room) for (const u of units) if (!x.room.has(u.id)) u.mine = false
  if (x.gone) for (const u of units) u.gone = false
  const issues = await q(`select kind, state, answer->>'take' as take, key, case_id, row_id::text as row_id, detail->>'column' as col, coalesce(detail->>'at', answered_at::text, created_at::text) as at from pro_sor_issues where process_id=$1 and table_id=$2 and kind in ('need','bad','no_row','two') and (state='open' or answer->>'take'='keep')`, [b.id, t.id])
  // (a table with a row for each time a step was done: what was closed is that one hand-in, named in the issue's key — outbox.js)
  const each = b.tables?.[t.id]?.rows === 'step', none = new Set(issues.filter((i) => i.kind === 'need' && i.take === 'keep').map((i) => (each ? String(i.key).split(':')[1] : i.case_id))), left = new Map(), two = new Set(), waits = new Map(), held = new Map() // (waits: the hand-ins of a case whose row waits for a cell that must be filled. held: a value of one hand-in that couldn't be put in → still open, or closed)
  for (const i of issues) if (['bad', 'no_row'].includes(i.kind)) held.set(`${String(i.key).split(':')[1]} ${i.col}`, i.state === 'open' ? 'bad' : 'out')
  if (each) for (const i of issues) if (i.kind === 'need' && i.state === 'open') { if (!waits.has(i.case_id)) waits.set(i.case_id, new Set()); waits.get(i.case_id).add(String(i.key).split(':')[1]) }
  for (const i of issues) if (['bad', 'no_row'].includes(i.kind) && i.take === 'keep') { const k = `${i.case_id} ${i.col}`; if (!(left.get(k) > time(i.at))) left.set(k, time(i.at)) } else if (i.kind === 'two' && i.state === 'open') two.add(`${i.case_id} ${i.col}`)
  // (a row of the gathered table this one was raised from that a person had taken out — gather.js)
  if (!each) for (const r of await q('select id::text as id from pro_sor_queries where tenant_id = $1 and raised_to = $2', [x.home.conn.tenant_id, t.id])) for (const l of await G.rowsOut(x.home.conn, r.id)) none.add(l.case_id)
  return { t, b, proc, links, steps, units, total: x.only ? units.length : total, last, by: new Map(units.map((u) => [u.id, u])), none, left, two, held, waits, each, cells: new Map(), pairs: null }
}
// the rows of the cases, with some columns as text; of the ones with an empty cell, what a person erased or emptied
async function rowsOf(x, o, cols, hands = []) {
  const need = cols.filter((c) => !o.cells.has(c.id)), sys = quoted(DB.sysOf(x.home.conn)), t = o.t
  if (o.pairs && !need.length && !hands.length) return
  await app(x, async (c) => {
    const { rows } = await c.query(`select k.case_id, k.slot, k.row_id::text as row_id, s.id is not null as there${need.map((y, i) => `, ${textSql(y, 's')} as v${i}`).join('')} from ${sys}.cases k left join ${at(x.home.cat, t)} s on s.id = k.row_id where k.table_id = $1 order by k.at`, [t.id])
    if (!o.pairs) { o.pairs = new Map(); o.gone = new Map(); o.erased = new Map(); o.written = new Map(); for (const r of rows) { if (!o.pairs.has(r.case_id)) o.pairs.set(r.case_id, []); o.pairs.get(r.case_id).push(r) } }
    const empty = new Set()
    need.forEach((y, i) => { const m = new Map(); for (const r of rows) if (r.there) { m.set(r.row_id, r[`v${i}`]); if (r[`v${i}`] === null && o.by.has(r.case_id)) empty.add(r.row_id) } o.cells.set(y.id, m) })
    const ask = [...new Set([...empty, ...(hands.length ? rows.filter((r) => r.there && o.by.has(r.case_id)).map((r) => r.row_id) : [])])].filter((r) => !o.written.has(r))
    if (!ask.length) return
    for (const r of (await c.query(`select r.id::text as id, e.col, e.at from unnest($2::uuid[]) r(id) cross join lateral ${sys}.erased_of($1, r.id) e`, [t.id, ask])).rows) o.erased.set(`${r.id} ${r.col}`, time(r.at))
    const then = await names(c, x.home.conn, t), last = new Map()
    for (const r of (await c.query(`select r.id::text as id, w.* from unnest($2::uuid[]) r(id) cross join lateral ${sys}.last_writers($1, r.id) w`, [t.id, ask])).rows) { const y = then.column(r.col, r.seq); if (!y) continue; const k = `${r.id} ${y.id}`; if (!(Number(last.get(k)?.seq) > Number(r.seq))) last.set(k, r) }
    for (const id of ask) o.written.set(id, true)
    for (const [k, r] of last) if (HAND.has(r.via)) o.written.set(k, time(r.at))
  })
}
// how one cell of one case stands in the table → {st: ok | out | before, v, table} or null: only its steps can tell. done: when the step it comes from last ended
// slot: the hand-in whose row it is, in a table with a row for each time a step was done
function stands(o, u, col, done, { hand = false, slot = '' } = {}) {
  const pair = (o.pairs.get(u.id) || []).find((r) => r.slot === slot)
  if (!pair) return o.none.has(slot || u.id) ? { st: 'out' } : null
  if (!pair.there) return { st: 'out' }
  const v = o.cells.get(col.id).get(pair.row_id) ?? null, k = `${pair.row_id} ${col.id}`, wrote = o.written.get(k)
  if (v !== null) return hand && !wrote ? null : { st: 'ok', v, table: true }
  if (!done) return null
  if (o.erased.get(k) >= done || o.left.get(`${u.id} ${col.id}`) >= done) return { st: 'out' }
  return wrote >= done ? { st: 'ok', v: null, table: true } : null
}
const doneOf = (u, steps) => Math.max(0, ...steps.map((s) => time(u.done[s]?.at)))
const inCase = (x, u) => x.mine ||= new Set(x.w.cases) // (kept once for a question)

// ---------- a step's fields and the columns reached from a case → what query.js takes in the place of what the step says ----------
// uses: [{key, column(field), …}] · far: [{key, path: [table, ref column, …], column}] → each with over; {two, table: is any of it from a table, cuts, all}
// (more cases than are looked at at once: only as far back as they were looked at is counted, and that is said — an older one would be told by its step alone)
// what people said over what the steps say (grown.js), of some fields → Map(field id → Map(case → {st, v, …})). say: Map(case → {field id: {st, v, at}}) when it was read already
export async function corrected(x, columns, say = null) {
  const out = new Map(columns.map((c) => [c.id, new Map()])), fields = columns.filter((c) => c.field)
  if (!x.home.conn || x.home.down || !fields.length) return out
  const said = await G.said(x.home.conn, fields.map((c) => c.field), say ? [...say.keys()] : null), ids = [...new Set([...said.values()].flatMap((m) => [...m.keys()]))].filter((id) => (!x.only || x.only.has(id)) && (!x.room || x.room.has(id)))
  if (!ids.length) return out
  const now = say || await x.turn((c) => O.values(c, x.user, x.procs.filter((p) => fields.some((f) => f.field.proc === p.id)), fields, ids, { gone: x.gone }))
  for (const c of fields) for (const [id, mine] of said.get(G.keyOf(c.field))) {
    // (goes to a table or a column this person may not see: that somebody put it right there isn't told, only what the step says)
    const at = now.get(id)?.[c.id], got = at && G.over(at, mine, { open: !c.link?.c || c.seen })
    if (got) out.get(c.id).set(id, got)
  }
  return out
}
export async function ofCases(x, uses, procs = x.procs) {
  let two = 0, table = false, fixed = false
  const cuts = new Map(), looked = (o) => { if (o && o.total > o.units.length) cuts.set(o.t.id, { process: o.proc.id, ...o.last }) }
  for (const u of uses.filter((y) => y.column.field && y.column.link?.t && y.column.link.c)) {
    const { t, c } = u.column.link, o = await open(x, t)
    if (!o) continue
    looked(o)
    const may = seesOf(x, t), step = u.column.field.step, many = o.links.filter((l) => l.column === c.id).length > 1
    await rowsOf(x, o, [c], many ? [c] : [])
    const over = { ids: [], states: [], values: [] }
    inCase(x)
    for (const unit of o.units) {
      if (unit.gone || !unit.mine) continue
      const got = stands(o, unit, c, time(unit.done[step]?.at), { hand: many, slot: o.each ? unit.done[step]?.todo || '' : '' }), see = may.open || (may.sees !== 'none' && (x.mine.has(unit.id) || (may.sees === 'all' && !c.sensitive)))
      if (!got || (got.st === 'ok' && !see)) continue
      over.ids.push(unit.id); over.states.push(got.st); over.values.push(got.v ?? null)
      if (got.table) table = true
      if (o.two.has(`${unit.id} ${c.id}`)) two++
    }
    u.over = over
  }
  const mine = uses.filter((y) => y.column.field && !y.far), said = await corrected(x, mine.map((u) => u.column))
  x.said = said
  for (const u of mine) {
    const list = said.get(u.column.id)
    if (!list?.size) continue
    const over = u.over ||= { ids: [], states: [], values: [] }, had = new Map(over.ids.map((id, i) => [id, i]))
    for (const [id, got] of list) {
      const i = had.get(id)
      // (the company's table has it, or it was taken out there: that is later than what was said before the table was made)
      if (i !== undefined && (over.states[i] !== 'ok' || over.values[i] !== null)) continue
      if (i === undefined) { over.ids.push(id); over.states.push(got.st); over.values.push(got.v) } else { over.states[i] = got.st; over.values[i] = got.v }
      if (got.fixed) fixed = true
      if (got.two) two++
    }
  }
  for (const u of uses.filter((y) => y.far)) {
    const got = await reach(x, u.path, u.column)
    looked(await open(x, tableOf(x.home.cat, u.path[0])))
    u.over = { ids: [...got.keys()], states: [...got.values()].map((v) => v.st), values: [...got.values()].map((v) => v.v ?? null) }
    table = true
  }
  if (!cuts.size) return { two, table, fixed }
  const list = [...cuts.values()], all = await x.turn((c) => O.counted(c, x.user, procs, list))
  return { two, table, fixed, cuts: list, ...(all.n < all.of ? { all } : {}) }
}
// every column of a table for each case, the empty ones filled from the steps → Map(case → {st, v})
async function filled(x, o, cols) {
  await rowsOf(x, o, cols)
  const out = new Map(cols.map((c) => [c.id, new Map()])), ask = new Map() // field column id → cases
  const from = new Map(cols.map((c) => [c.id, o.links.filter((l) => l.column === c.id)])), wants = new Map()
  for (const u of o.units) {
    if (u.gone) continue
    for (const c of cols) {
      const links = from.get(c.id), steps = links.map((l) => l.step), done = doneOf(u, steps)
      const got = stands(o, u, c, done) || (links.some((l) => l.source === SRC.CASE) && done ? { st: 'ok', v: u.name } : links.some((l) => l.source.startsWith('$row:')) ? { st: 'parent' } : !links.length || !done ? { st: 'before' } : null)
      if (got) { out.get(c.id).set(u.id, got); continue }
      if (!u.mine) { out.get(c.id).set(u.id, { st: 'unseen' }); continue }
      if (!wants.has(c.id)) wants.set(c.id, []); wants.get(c.id).push(u)
      for (const l of links) { const f = x.fields.find((y) => y.id === O.fieldId(o.proc.id, l.step, l.source)); if (f) { if (!ask.has(f)) ask.set(f, new Set()); ask.get(f).add(u.id) } }
    }
  }
  if (ask.size) {
    const ids = [...new Set([...ask.values()].flatMap((s) => [...s]))], said = await x.turn((c) => O.values(c, x.user, [o.proc], [...ask.keys()], ids, { gone: x.gone })), over = await corrected(x, [...ask.keys()], said)
    for (const [id, m] of over) for (const [k, v] of m) said.get(k)[id] = { ...said.get(k)[id], ...v }
    for (const c of cols) for (const u of wants.get(c.id) || []) {
      const all = from.get(c.id).map((l) => ({ at: time(u.done[l.step]?.at), ...said.get(u.id)?.[O.fieldId(o.proc.id, l.step, l.source)] })).filter((y) => y.at && y.st).sort((a, b) => b.at - a.at)
      out.get(c.id).set(u.id, all.find((y) => y.st === 'ok') || all.find((y) => y.st === 'bad') || all.find((y) => y.st === 'out') || { st: 'blank', v: null })
    }
    // (a row that was picked and is not there: what was sent can't be used)
    for (const c of cols.filter((y) => y.ref)) {
      const to = tableOf(x.home.cat, c.ref.table), mine = (wants.get(c.id) || []).map((u) => [u.id, out.get(c.id).get(u.id)]).filter(([, y]) => y.st === 'ok' && y.v)
      if (!to || !mine.length) continue
      const there = new Set((await app(x, (k) => k.query(`select ${quoted(c.ref.on)}::text as id from ${at(x.home.cat, to)} where ${quoted(c.ref.on)} = any($1::uuid[])`, [[...new Set(mine.map(([, y]) => y.v).filter((v) => UUID.test(v)))]]))).rows.map((r) => r.id))
      for (const [id, y] of mine) if (!there.has(y.v)) out.get(c.id).set(id, { st: 'bad' })
    }
  }
  return out
}
// from a case along the relations to one column. Of a table seen by one's own cases, only those rows
async function reach(x, path, column) {
  const cat = x.home.cat, t = tableOf(cat, path[0]), o = await open(x, t), hops = path.slice(1).map((r, i, a) => r), first = hops.length ? columnOf(t, hops[0]) : column, may = seesOf(x, t)
  inCase(x)
  const out = new Map()
  if (!o) return out
  for (const [id, v] of (await filled(x, o, [first])).get(first.id)) {
    const u = o.by.get(id)
    if (!u.mine || !(may.open || x.mine.has(id) || may.sees === 'all')) continue
    if (v.st === 'before' || v.st === 'parent') { if (v.st === 'parent') out.set(id, { st: 'bad' }); continue }
    out.set(id, v.st === 'blank' ? { st: 'ok', v: null } : { st: v.st, v: v.v })
  }
  let here = first
  for (let i = 0; i < hops.length; i++) {
    const to = tableOf(cat, here.ref.table), next = i + 1 < hops.length ? columnOf(to, hops[i + 1]) : column, sees = seesOf(x, to), ids = [...new Set([...out.values()].map((v) => v.v).filter((v) => v && UUID.test(v)))], params = [ids]
    if (sees.sees === 'none') throw AC.denied(to.label)
    const lim = sees.sees === 'case' ? ` and ${AC.mineSql(x.home.conn, to, x.w, 's', params)}` : ''
    const got = new Map((await app(x, (c) => c.query(`select s.${quoted(here.ref.on)}::text as id, s.${quoted(next.name)}::text as v from ${at(cat, to)} s where s.${quoted(here.ref.on)} = any($1::uuid[])${lim}`, params))).rows.map((r) => [r.id, r.v]))
    for (const [id, v] of out) if (v.st === 'ok' && v.v) out.set(id, { st: 'ok', v: got.get(v.v) ?? null })
    here = next
  }
  return out
}

// ---------- a table of the company → its rows as they would be if everything had come in ----------
const LATE_MS = 60_000
// need: Map(table id → the columns the plan reads there); the first is the one counted → {src for query.js, unsure, short, two, all, late: the process to wait for a moment}
export async function ofTable(x, main, need) {
  const rel = new Map(), told = { unsure: false, short: 0, two: 0, all: null, late: null }
  // (can't be told from the step — and handed in a moment ago: the table is about to say it)
  const lacking = (o, u) => { if (u.mine) told.short++; else told.unsure = true; if (Date.now() - doneOf(u, o.steps) < LATE_MS) told.late = o.b.id }
  for (const [tid, cols] of need) {
    const t = tableOf(x.home.cat, tid), o = await open(x, t), first = tid === main.id, made = first && (!o || !o.each)
    if (!o) continue
    const linked = cols.filter((c) => o.links.some((l) => l.column === c.id)), fresh = made && !o.links.some((l) => l.column === '$row')
    const every = first && !o.each ? [...new Set([...linked, ...o.links.filter((l) => !['$row'].includes(l.column)).map((l) => columnOf(t, l.column)).filter(Boolean)])] : linked
    // (how many is said of the cases this person sees; that older ones of others were not looked at, only that some may be missing)
    if (first && o.total > o.units.length) { const all = await x.turn((c) => O.counted(c, x.user, [o.proc], [{ process: o.proc.id, ...o.last }])); if (all.n < all.of) told.all = all; else told.unsure = true }
    if (o.each) {
      await rowsOf(x, o, linked)
      // (a row for each time a step was done: how many are not there is known, not what they would say — the last time of each step, and any earlier one that waits)
      if (first) for (const u of o.units) if (!u.gone) for (const todo of new Set([...Object.values(u.done).map((d) => d.todo), ...(o.waits.get(u.id) || [])])) if (!(o.pairs.get(u.id) || []).some((r) => r.slot === todo) && !o.none.has(todo)) lacking(o, u)
      if (first) rel.set(tid, relation(x, o, t, cols, { edits: cellsOf(o, linked, lacking), fresh: [], drop: dropped(o) }))
      continue
    }
    // (the empty cells of the rows there; and, of the table that is counted, the rows that are not there yet)
    await rowsOf(x, o, linked)
    const lacks = o.units.some((u) => !u.gone && !o.pairs.has(u.id)), got = await filled(x, o, first && lacks ? every : linked), edits = new Map(), add = []
    for (const u of o.units) {
      if (u.gone) continue
      const pair = (o.pairs.get(u.id) || []).find((r) => r.slot === '')
      if (pair?.there) {
        for (const c of linked) {
          const v = got.get(c.id).get(u.id)
          if (o.two.has(`${u.id} ${c.id}`) && first) told.two++
          if (!v || v.table || ['before', 'blank', 'parent'].includes(v.st)) continue
          if (v.st === 'unseen') { if (first) lacking(o, u); continue }
          const e = edits.get(pair.row_id) || { id: pair.row_id, f: {}, b: [], o: [], name: u.name, inst: u.mine ? u.inst : null }
          if (v.st === 'ok') e.f[c.id] = v.v; else (v.st === 'bad' ? e.b : e.o).push(c.id)
          edits.set(pair.row_id, e)
        }
        continue
      }
      if (!first) continue
      const out = pair || o.none.has(u.id)
      if (!u.mine) { if (!out) lacking(o, u); continue }
      if (out) { add.push({ f: {}, b: [], o: [], g: true, name: u.name, inst: u.inst, m: true, at: null }); continue }
      if (!fresh) { lacking(o, u); continue } // (it was to change a row picked by a person: which one can't be told here)
      const f = {}, b = []
      for (const c of every) { const v = got.get(c.id)?.get(u.id); if (v?.st === 'ok' && v.v !== null) f[c.id] = v.v; else if (v?.st === 'bad') b.push(c.id); else if (v?.st === 'parent') { const p = o.links.find((l) => l.column === c.id && l.source.startsWith('$row:')), po = await open(x, tableOf(x.home.cat, p.source.slice(5))); if (po) { await rowsOf(x, po, []); const r = (po.pairs.get(u.id) || []).find((y) => y.slot === '' && y.there); if (r) f[c.id] = r.row_id } } }
      if (Object.keys(f).length || b.length) add.push({ f, b, o: [], g: false, name: u.name, inst: u.inst, m: x.w.cases.includes(u.id), at: new Date(doneOf(u, o.steps)).toISOString() })
    }
    if (first || edits.size) rel.set(tid, relation(x, o, t, cols, { edits: [...edits.values()], fresh: first ? add : [], drop: first ? dropped(o) : [], joined: !first }))
    told.filled ||= edits.size > 0 || add.some((y) => !y.g)
  }
  // (of a table seen by one's own cases, somebody else's case would not be in it anyway)
  if (seesOf(x, main).sees !== 'all') told.unsure = false
  if (!told.unsure && !told.short) told.late = null
  const has = rel.has(main.id)
  return { ...told, src: rel.size ? { rel: (t, alias, k) => rel.get(t.id)?.(alias, k) || null, st: (y, alias) => (y.table && rel.has(y.table.id) && !y.column.system ? `case when '${String(y.column.id).replace(/'/g, "''")}' = any(${alias}._o) then 'out' when '${String(y.column.id).replace(/'/g, "''")}' = any(${alias}._b) then 'bad' else 'ok' end` : null), ghost: has, hand: has } : null }
}
// a table with a row for each time a step was done: its empty cells whose value is waiting to be put right, or was taken out by a person
function cellsOf(o, cols, lacking) {
  const edits = []
  for (const u of o.units) for (const r of u.gone ? [] : o.pairs.get(u.id) || []) {
    if (!r.there) continue
    const e = { id: r.row_id, f: {}, b: [], o: [], name: u.name, inst: u.mine ? u.inst : null }
    for (const c of cols) if ((o.cells.get(c.id).get(r.row_id) ?? null) === null) { const st = o.erased.has(`${r.row_id} ${c.id}`) ? 'out' : o.held.get(`${r.slot} ${c.id}`); if (st === 'bad' && !u.mine) lacking(o, u); else if (st) (st === 'bad' ? e.b : e.o).push(c.id) }
    if (e.b.length || e.o.length) edits.push(e)
  }
  return edits
}
// the rows only thrown-away cases made
function dropped(o) {
  const gone = new Set(o.units.filter((u) => u.gone).map((u) => u.id)), by = new Map()
  if (gone.size) for (const [id, l] of o.pairs) for (const r of l) by.set(r.row_id, (by.get(r.row_id) ?? true) && gone.has(id))
  return [...by].filter(([, v]) => v).map(([id]) => id)
}
function relation(x, o, t, cols, { edits, fresh, drop, joined = false }) {
  const list = [...new Map([...cols, ...t.columns.filter((c) => c.system)].map((c) => [c.id, c])).values()].filter((c) => c.name !== 'id'), sys = quoted(DB.sysOf(x.home.conn)), key = (c) => `'${String(c.id).replace(/'/g, "''")}'`
  const read = (c, a) => (c.type === 'text' ? `${a}.f->>${key(c)}` : c.kind === 'file' ? `to_jsonb(${a}.f->>${key(c)})` : `(${a}.f->>${key(c)})::${c.type}`)
  return (alias, { params, sees }) => {
    const add = (v) => { params.push(v); return `$${params.length}` }, only = sees.get(t.id)?.sees === 'case', w = x.w
    const from = edits.length ? ` left join jsonb_to_recordset(${add(JSON.stringify(edits))}::jsonb) e(id uuid, f jsonb, b text[], o text[], name text, inst text) on e.id = t.id` : ''
    const cells = list.map((c) => (edits.length && !c.system ? `case when e.f ? ${key(c)} then ${read(c, 'e')} else t.${quoted(c.name)} end as ${quoted(c.name)}` : `t.${quoted(c.name)}`))
    const hand = joined ? 'false' : `not exists (select 1 from ${sys}.cases k where k.table_id = ${add(t.id)} and k.row_id = t.id and k.case_id not like 'hand:%')`
    const conds = [drop.length && `not (t.id = any(${add(drop)}::uuid[]))`, only && !joined && AC.mineSql(x.home.conn, t, w, 't', params)].filter(Boolean)
    let sql = `select t.id, ${cells.map((c) => `${c}, `).join('')}${edits.length ? 'e.b as _b, e.o as _o, e.name as _name, e.inst as _inst' : 'null::text[] as _b, null::text[] as _o, null::text as _name, null::text as _inst'}, false as _ghost, ${hand} as _hand, false as _mine from ${at(x.home.cat, t)} t${from}${conds.length ? ` where ${conds.join(' and ')}` : ''}`
    const news = only ? fresh.filter((y) => y.g || y.m) : fresh
    if (news.length) sql += ` union all select null::uuid, ${list.map((c) => `${c.system ? 'n.at' : read(c, 'n')}, `).join('')}n.b, n.o, n.name, n.inst, n.g, false, n.m from jsonb_to_recordset(${add(JSON.stringify(news))}::jsonb) n(f jsonb, b text[], o text[], g boolean, name text, inst text, m boolean, at timestamptz)`
    return `(${sql})`
  }
}
