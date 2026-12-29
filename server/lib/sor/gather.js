// 회사 자료 — 모아 보는 테이블(change data-ask-anywhere, design D12): 건마다 한 행인 테이블을, 값을 베끼지 않고 볼 때마다 원본에서 꺼내 보인다.
//   정의   저장한 통계와 같은 곳(pro_sor_queries, gathered)에 「건」의 목록 계획으로 둔다. 저장하는 업무 값은 사람이 고친 것뿐이다(grown.js)
//   올리기 raise: 회사 테이블을 만들고 칸을 잇는다(bind.js confirm). 행은 지금처럼 뒤따라 도는 차례(outbox.js)가 채우며 고친 값과 뺀 표시를 함께 옮긴다
//   되돌리기 unraise: 사람이 한 것(고친 값 · 지운 값 · 지운 행)을 grown_values 로 옮겨 적고 테이블을 거둔다. 건에서 오지 않은 행이 있으면 하지 않는다
// 칸이 회사 테이블에 이어져 있으면 고치고 지우는 것은 그 테이블에 한다: 고친 값을 두 곳에 두지 않는다.
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { pool, q } from '../supa.js'
import { namesOf } from '../people.js'
import { L } from './say.js'
import * as DB from './db.js'
import * as AC from './access.js'
import * as O from './origin.js'
import * as Q from './query.js'
import * as S from './stats.js'
import * as SV from './saved.js'
import * as G from './grown.js'
import * as R from './rows.js'
import * as CH from './change.js'
import * as SRC from './sources.js'
import { read, tableOf, columnOf, own, at, show } from './catalog.js'
import { names as namesThen } from './was.js'
import { ensureHome, upgrade } from './provision.js'
import { err, quoted, valueOf, same, UUID } from './types.js'

const T = () => config.tenantId
export const PAGE = 50
const HAND = new Set(['hand', 'sheet', 'import', 'direct', 'merge'])
export const BADGE = () => L('원본에서 바로 모아 보는 테이블', 'A table gathered straight from the originals')
const line = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
const lower = (s) => String(s).toLowerCase()
const iso = (d) => (d ? new Date(d).toISOString() : null)
const forbid = (ko, en) => { throw err(403, L(ko, en), 'forbidden') }

// ---------- the ones there are ----------
const raisedTable = (cat, v) => !!v.raised_to && !!cat?.tables.some((t) => t.id === v.raised_to)
// one of them as this person may see it → {row, w, cat, plan(checked), procs}
export async function open(user, id, { away = false } = {}) {
  const o = await SV.open(user), [row] = UUID.test(String(id)) ? await q(`select * from pro_sor_queries where id=$1 and tenant_id=$2 and gathered`, [id, T()]) : []
  if (!row || (row.put_away_at && !away)) throw AC.denied()
  const { cat } = await o.catOf(null), said = await o.look(row)
  if (!said) throw AC.denied()
  if (said.problem || !cat) throw err(said.problem && cat ? 422 : 503, said.problem || L('지금은 답하지 못해요. 잠시 뒤에 다시 열어 주세요.', "This can't be answered now. Open it again shortly."), 'gone')
  const p = Q.check(cat, row.plan), procs = procsOf(cat, p)
  if (raisedTable(cat.home.cat, row)) throw err(410, L('회사 테이블로 올린 것이에요. 회사 테이블에서 열어 주세요.', 'This was made a company table. Open it there.'), 'raised', { table: row.raised_to })
  return { o, w: o.w, row, cat, p, procs, home: cat.home, mine: said.mine, name: row.name }
}
// which processes its rows are of
function procsOf(cat, p) {
  const fields = Q.leavesOf(p).filter((l) => l.column.field).map((l) => l.column.field.proc), named = p.where.filter((f) => f.op === 'is' && f.column.id === 'process').flatMap((f) => f.value)
  return cat.procs.filter((x) => fields.includes(x.id) || named.includes(x.id))
}
const keepsAll = (w, procs) => procs.length > 0 && procs.every((p) => AC.keeps(w, p.kind, p.key))
// → [{id, name, mine, table: the company table it was made, away…}] for the 「테이블」 tab: to who made it, and who can see one of its cases
export async function list(user) {
  const o = await SV.open(user), rows = await SV.all(o, { gathered: true }), out = { list: [], away: [] }
  if (!rows.length) return out
  const { cat } = await o.catOf(null)
  for (const s of rows) {
    if (s.put_away_at && !(o.w.admin || s.created_by === user.id)) continue
    if (raisedTable(cat?.home.cat, s)) continue
    const x = await o.look(s)
    if (!x) continue
    const at = { id: s.id, name: s.name, mine: x.mine, ...(x.problem ? { problem: x.problem } : { explain: x.explain }) }
    if (s.put_away_at) { out.away.push({ ...at, put_away_at: s.put_away_at }); continue }
    if (x.problem) { if (x.mine) out.list.push(at); continue }
    const p = Q.check(cat, s.plan), procs = procsOf(cat, p)
    const [n, taken] = await Promise.all([seen(user, procs), rowsOut(user, { w: o.w, procs, home: cat.home, row: s })])
    if (s.created_by !== user.id && !n) continue
    out.list.push({ ...at, processes: procs.map((y) => y.name), manage: keepsAll(o.w, procs), columns: p.list.map((c) => ({ label: c.column.label, kind: c.column.kind })), taken: taken.length })
  }
  return out
}
const seen = async (user, procs) => { const c = await pool.connect(); try { return (await O.casesOf(c, user, procs, { limit: 1 })).length } finally { c.release() } }

// how many cases of a process this person sees
export const count = async (user, p) => { const c = await pool.connect(); try { return (await O.casesOf(c, user, [p], { limit: 1 }))[0]?.total || 0 } finally { c.release() } }

// ---------- making one ----------
// (one row a case, of one process, and nothing counted)
function checked(cat, plan) {
  const p = Q.check(cat, plan, { fresh: true })
  if (p.table.id !== O.CASES || !p.list) throw err(422, L('건마다 한 행인 테이블만 모아 볼 수 있어요.', 'Only a table with one row a case can be gathered.'), 'query')
  const procs = procsOf(cat, p)
  if (procs.length !== 1) throw err(422, L('한 테이블에는 프로세스 하나의 건만 모을 수 있어요. where 의 process 로 하나를 정해 주세요.', 'One table gathers the cases of one process. Name it with a process filter.'), 'query')
  return { p, procs }
}
export async function preview(user, { plan, name = '' }) {
  const w = await AC.who(user)
  if (!w.member) throw AC.denied()
  const cat = await O.catalog(user, { w, need: JSON.stringify(plan) }), { p, procs } = checked(cat, plan), keep = Q.keep(p)
  const page = await turn(user, { w, plan: keep, page: 0, size: 5 })
  return { name: line(name, 60) || L(`${procs[0].name} 건`, `${procs[0].name} cases`), plan: keep, process: procs[0].name, badge: BADGE(), explain: Q.explain(cat, p), columns: columnsOf(cat, page.at.p), rows: page.rows, total: page.total }
}
export async function make(user, { name, plan }) {
  const label = line(name, 60)
  if (!label) throw err(422, L('테이블 이름을 적어 주세요.', 'Give the table a name.'), 'name')
  const x = await preview(user, { plan })
  const [r] = await q(`insert into pro_sor_queries (tenant_id, connection_id, name, plan, created_by, put_away_by, gathered) values ($1,null,$2,$3,$4,$5,true) returning id`, [T(), label, JSON.stringify(x.plan), user.id, SV.KEPT])
  return { id: r.id }
}
export async function rename(user, id, { name }) {
  const v = await open(user, id), label = line(name, 60)
  if (!v.mine) forbid('이 테이블을 만든 사람이나 관리자만 할 수 있어요.', 'Only who made this table or an administrator can do this.')
  if (!label) throw err(422, L('테이블 이름을 적어 주세요.', 'Give the table a name.'), 'name')
  await q('update pro_sor_queries set name=$2 where id=$1', [id, label])
  return { ok: true }
}

// ---------- its rows ----------
const columnsOf = (cat, p) => p.list.map((x, i) => {
  const c = x.column, f = c.field, proc = f && cat.procs.find((y) => y.id === f.proc)
  return { id: String(i), label: c.label, kind: c.kind, ...(c.choices && !c.virtual ? { choices: c.choices } : f && c.choices ? { choices: c.choices } : {}), ...(c.unit || x.in ? { unit: c.unit || x.in } : {}), ...(f && c.ref ? { ref: c.ref.table } : {}), ...(x.calc ? { calc: true } : {}), ...(f ? { edit: !['file', 'person'].includes(c.kind) && f.type !== 'multi', from: { process: proc?.name || '', step: proc?.steps.find((s) => s.id === f.step)?.name || '' } } : {}) }
})
async function turn(user, { w, plan, page = 0, size = PAGE, search = '', drop = [] }) {
  const { at, rows, total, x } = await S.run(user, null, plan, { w, page: { offset: page * size, size, search: line(search, 200), drop } }), p = at.p
  const raw = (r, i) => { const v = r[`c${i}`] ?? null; return p.list[i].column.many && v !== null ? JSON.parse(v) : v }
  const names = await Promise.all(p.list.map((g, i) => S.namesFor(user, g, [...new Set(rows.flatMap((r) => raw(r, i)).filter((v) => v !== null))], { w, at })))
  const label = (i, v) => { if (v === null || v === undefined) return null; const k = p.list[i].column.kind; if (Array.isArray(v)) return v.map((y) => names[i].get(y) ?? y).join(', '); if (k === 'datetime') return new Date(new Date(v).getTime() + 9 * 3600_000).toISOString().slice(0, 16).replace('T', ' '); return names[i].get(v) ?? p.list[i].column.choices?.find((c) => c.value === v)?.label ?? v }
  return { at, total, rows: rows.map((r) => ({ case: r.id, name: r.name || L('(이름 없음)', '(no name)'), url: O.caseUrl(r.inst), can: w.admin || w.cases.includes(r.id) || keepsAll(w, procsOf(at.cat, p)),
    cells: p.list.map((c, i) => {
      const got = c.calc ? null : x.said?.get(c.column.id)?.get(r.id), v = raw(r, i), st = r[`s${i}`]
      return { v, text: label(i, v), ...(st === 'bad' ? { bad: true } : st === 'out' ? { out: true } : st === 'before' ? { before: true } : {}), ...(got?.erased ? { erased: true } : {}), ...(got?.fixed && st !== 'out' && same(v, got.v) ? { fixed: true } : {}), ...(got?.two && same(v, got.v) ? { step: { v: got.step, text: label(i, got.step) } } : {}) }
    }) })) }
}
export async function rows(user, id, { page = 0, search = '' } = {}) {
  const v = await open(user, id), n = Math.max(0, Math.floor(Number(page) || 0)), manage = keepsAll(v.w, v.procs), taken = await rowsOut(user, v, { all: true })
  const got = await turn(user, { w: v.w, plan: v.row.plan, page: n, search, drop: taken.map((r) => r.case_id) })
  return { view: { id: v.row.id, name: v.name, badge: BADGE(), mine: v.mine, manage, process: v.procs[0]?.name || '', explain: Q.explain(v.cat, v.p) }, columns: columnsOf(got.at.cat, got.at.p), rows: got.rows, total: got.total, page: n, size: PAGE, taken: manage ? taken.filter((r) => r.seen).length : 0 }
}
// the rows a person took out of it, as far as this person sees the cases. all: also the ones they don't see (never told, only left out)
async function rowsOut(user, v, { all = false } = {}) {
  if (!v.home.conn || v.home.down || !(all || keepsAll(v.w, v.procs))) return []
  const list = await G.rowsOut(v.home.conn, v.row.id)
  if (!list.length) return []
  const c = await pool.connect()
  let cases
  try { cases = new Map((await O.casesOf(c, user, v.procs, { only: list.map((r) => r.case_id) })).map((r) => [r.id, r])) } finally { c.release() }
  return list.map((r) => ({ ...r, seen: cases.get(r.case_id) || null })).filter((r) => all || r.seen)
}
export async function taken(user, id) {
  const v = await open(user, id)
  if (!keepsAll(v.w, v.procs)) return { list: [] }
  const list = await rowsOut(user, v), fields = v.p.list.filter((c) => c.column.field).map((c) => c.column), who = await namesOf([...new Set(list.map((r) => r.by_id).filter(Boolean))])
  const now = list.length && fields.length ? await S.turn(user, v.w, (c) => O.values(c, user, v.procs, fields, list.map((r) => r.case_id))) : new Map()
  return { list: list.map((r) => ({ case: r.case_id, name: r.seen.name || L('(이름 없음)', '(no name)'), url: O.caseUrl(r.seen.inst), by: who[r.by_id] || r.by_name || null, at: r.updated_at, newer: Object.values(now.get(r.case_id) || {}).some((y) => y.at && new Date(y.at) > new Date(r.src_at)) })) }
}
// put in again: the marks go, and what a person had corrected is as it was
export async function back(user, id, caseId) {
  const v = await open(user, id)
  if (!keepsAll(v.w, v.procs)) forbid('다시 넣는 것은 관리하는 사람만 할 수 있어요.', 'Only the managers can put it back.')
  const taken = (await rowsOut(user, v)).find((r) => r.case_id === String(caseId))
  if (!taken) throw AC.denied()
  await G.write(user, v.home.conn, async (c) => {
    const { rows: l } = await c.query(`select id::text as id from ${quoted(DB.sysOf(v.home.conn))}.grown_values where origin = 'person' and state in ('row_out', 'out') and view_id = $1 and case_id = $2`, [v.row.id, String(caseId)])
    await G.drop(c, v.home.conn, l.map((r) => r.id))
  })
  await said(user, v.home.conn, L(`「${v.name}」 테이블에 「${taken.seen.name || L('(이름 없음)', '(no name)')}」 건을 다시 넣음`, `Put the case "${taken.seen.name || '(no name)'}" back into "${v.name}"`), v.procs)
  return { ok: true }
}

// a line in 「바뀐 기록」 of what was done to rows, for the ones who manage the processes they come from
const said = (user, conn, done, procs) => q(`insert into pro_sor_changes (tenant_id, connection_id, state, kind, ops, tables, result, asked_by, decided_by, decided_at) values ($1,$2,'applied','row','[]','{}',$3,$4,$4,now())`, [T(), conn.id, JSON.stringify({ done: [done], of: procs.map((p) => ({ kind: p.kind, key: p.key })) }), user.id])

// ---------- one value of it ----------
// → {v, c: the field's column, conn, now: {st, v, at} as this person sees it, mine: what was said of it, link: {t, c, row} when it is kept in a company table}
async function cell(user, id, { case: caseId, column }) {
  const v = await open(user, id), x = v.p.list[Number(column)], f = x?.column.field
  if (!f) throw err(422, L('이 열은 고칠 수 없어요. 바탕이 된 값을 고치면 따라 바뀌어요.', 'This column can\'t be changed. It follows the values it is made from.'), 'column')
  const proc = v.procs.find((p) => p.id === f.proc), said = await S.turn(user, v.w, (c) => O.values(c, user, [proc], [x.column], [String(caseId)])), step = said.get(String(caseId))?.[x.column.id]
  if (!step) throw AC.denied()
  const manage = AC.keeps(v.w, proc.kind, proc.key), key = { proc: proc.id, step: f.step, key: f.key, case_id: String(caseId) }, conn = v.home.conn, seen_ = x.column.seen
  if (!(manage || v.w.cases.includes(String(caseId)))) forbid('이 건에 함께한 사람과 관리하는 사람만 고칠 수 있어요.', 'Only people on that case and the managers can change this.')
  const mine = conn ? await G.lines(conn, [key], { cases: [String(caseId)] }) : []
  let link = null
  if (x.column.link?.c) {
    const { t, c } = x.column.link
    if (!seen_) link = { shut: true }
    else {
      const { rows: l } = await DB.tx(conn, { readOnly: true }, (k) => k.query(`select k.row_id::text as id, s.id is not null as there, ${show(c, 's.')} as v from ${quoted(DB.sysOf(conn))}.cases k left join ${at(v.home.cat, t)} s on s.id = k.row_id where k.table_id = $1 and k.case_id = $2 order by k.at desc limit 1`, [t.id, String(caseId)]))
      if (l[0]) link = { t, c, row: l[0].id, there: l[0].there, v: l[0].v }
    }
  }
  return { v, c: x.column, f, proc, key, conn, step, mine, link, manage }
}
const shut = () => forbid('이 값은 여기서 고칠 수 없어요. 관리하는 사람에게 말해 주세요.', "This value can't be changed here. Ask the ones who manage it.")
const put = async (user, x, conn, value, more = {}) => {
  const had = x.mine.find((l) => l.state === 'fixed')
  return G.write(user, conn, async (c) => {
    const done = await G.put(c, conn, { state: 'fixed', proc: x.key.proc, step: x.key.step, key: x.key.key, case: x.key.case_id, value: value === null ? null : typeof value === 'object' ? JSON.stringify(value) : String(value), fp: G.print(x.step.v), at: iso(x.step.at) || new Date().toISOString(), by: user.id, name: user.name, was: had?.value ?? '', ...more })
    if (!done) throw changed(x, null)
    // (its row was made in the table meanwhile, by the step's own turn: it is put right there)
    if (x.c.link?.c && (await c.query(`select 1 from ${quoted(DB.sysOf(conn))}.cases where table_id = $1 and case_id = $2`, [x.c.link.t.id, x.key.case_id])).rows.length) throw err(409, L('방금 이 값이 회사 테이블에 들어갔어요. 한 번 더 고쳐 주세요.', 'This value has just gone into the company table. Change it once more.'), 'moved')
    return done
  })
}
const changed = (x, now) => err(409, L(`보는 동안 「${x.c.label}」이(가) 바뀌었어요. 지금 값을 보고 다시 정해 주세요.`, `"${x.c.label}" changed while you were looking. See what it is now and decide again.`), 'changed', { clash: [{ label: x.c.label, now }] })
// was: what the person was looking at
export async function edit(user, id, { case: caseId, column, value, was = null }) {
  const x = await cell(user, id, { case: caseId, column })
  if (x.link?.shut) shut()
  if (x.link && !x.link.there) throw err(422, L('사람이 뺀 행이에요. 다시 넣은 뒤에 고쳐 주세요.', 'A person took this row out. Put it back first.'), 'row_gone')
  if (x.link) return R.edit(user, null, x.link.t.id, x.link.row, { vals: { [x.link.c.id]: value }, was: { [x.link.c.id]: was } })
  if (['file', 'person'].includes(x.c.kind) || x.f.type === 'multi') throw err(422, L('이 값은 여기서 고칠 수 없어요. 해당 단계에서 다시 제출해 주세요.', "This value can't be changed here. Hand it in again at its step."), 'column')
  if (!x.step.at) throw err(422, L('아직 이 값을 적는 단계가 끝나지 않았어요.', 'The step that writes this value is not finished yet.'), 'before')
  if (x.mine.some((l) => l.state === 'out')) throw err(422, L('사람이 뺀 행이에요. 다시 넣은 뒤에 고쳐 주세요.', 'A person took this row out. Put it back first.'), 'row_gone')
  const got = valueOf(x.c, value, x.f.options), now = (G.over(x.step, x.mine) || x.step).v ?? null
  if (!got.ok) throw err(422, L(`「${x.c.label}」에 넣을 수 없는 값이에요. 값을 고쳐 주세요.`, `This can't be put in "${x.c.label}".`), 'value')
  if (!same(now, was) && !same(now, got.value)) throw changed(x, now)
  if (same(now, got.value)) return { changed: 0 }
  const conn = x.conn || await ensureHome(user)
  await upgrade(conn)
  // (a value that was erased and is written anew by a person is theirs again)
  await put(user, x, conn, got.value).then(async () => { const gone = x.mine.filter((l) => l.state === 'erased'); if (gone.length) await G.write(user, conn, (c) => G.drop(c, conn, gone.map((l) => l.id))) })
  return { changed: 1 }
}
// two values: the one a person wrote, or the one the step handed in since
export async function settle(user, id, { case: caseId, column, take }) {
  const x = await cell(user, id, { case: caseId, column }), had = x.mine.find((l) => l.state === 'fixed')
  if (!had || x.link) throw err(409, L('이미 정해졌어요.', 'This is settled already.'), 'handled')
  if (take === 'mine') await put(user, x, x.conn, had.value)
  else if (take === 'step') await G.write(user, x.conn, (c) => G.drop(c, x.conn, [had.id]))
  else throw err(400, L('고를 수 있는 답이 아니에요. 다른 답을 골라 주세요.', 'That is not one of the answers.'), 'answer')
  return { ok: true }
}
export async function history(user, id, { case: caseId, column }) {
  const x = await cell(user, id, { case: caseId, column })
  if (x.link?.shut) return { list: [] }
  if (x.link) return { list: (await R.history(user, null, x.link.t.id, x.link.row)).list.filter((h) => h.cells.some((c) => c.column === x.link.c.id)).map((h) => ({ seq: h.seq, at: h.at, who: h.who, step: h.step, from: h.cells.find((c) => c.column === x.link.c.id).from, to: h.cells.find((c) => c.column === x.link.c.id).to })), undo: null, table: x.link.t.label }
  const list = x.conn ? await G.history(x.conn, x.key) : [], who = await namesOf([...new Set(list.map((h) => h.actor).filter(Boolean))]), names = x.c.choices ? new Map(x.c.choices.map((c) => [c.value, c.label])) : null, say = (v) => (v === null ? null : names?.get(v) ?? v)
  const undo = list[0] && list[0].state === 'fixed' && !list[0].blank && !(x.mine.some((l) => l.state === 'erased')) ? list[0].seq : null
  return { list: list.map((h) => ({ seq: h.seq, at: h.at, who: who[h.actor] || h.name || null, what: h.state === 'fixed' ? h.op === 'D' ? 'step' : 'fixed' : h.op === 'D' ? 'back' : h.state === 'erased' ? 'erased' : 'out', from: h.op === 'I' && h.state === 'fixed' ? say(x.step.v) : say(h.from), to: h.op === 'D' && h.state === 'fixed' ? say(x.step.v) : say(h.to), blank: h.blank && h.state === 'fixed' })), undo }
}
// the last thing done to it is put back as it was before
export async function undo(user, id, { case: caseId, column, seq }) {
  const x = await cell(user, id, { case: caseId, column })
  if (x.link) throw AC.denied()
  const [last] = x.conn ? await G.history(x.conn, x.key) : []
  if (!last || last.seq !== String(seq) || last.state !== 'fixed' || last.blank) throw err(409, L('그 뒤에 또 바뀌었어요. 다시 열어서 확인해 주세요.', 'It has changed since. Open it again.'), 'changed')
  const had = x.mine.find((l) => l.state === 'fixed')
  if (last.op === 'I') { if (had) await G.write(user, x.conn, (c) => G.drop(c, x.conn, [had.id])) } else {
    const was = { ...(had || {}), ...last.old }
    await put(user, x, x.conn, was.value ?? null, { fp: was.src_fp ?? null, at: iso(was.src_at) })
  }
  return { ok: true }
}
export async function erase(user, id, { case: caseId, column }) {
  const x = await cell(user, id, { case: caseId, column })
  if (!x.manage) forbid('값을 지우는 것은 관리하는 사람만 할 수 있어요.', 'Only the managers can erase values.')
  if (x.link?.shut) shut()
  const left = [L('단계에서 만든 자료와 그 건의 대화', "The step's own output and that case's chat"), L('내려받거나 연 엑셀 파일', 'Excel files already downloaded or opened')]
  if (x.link?.there) { const r = await R.erase(user, null, x.link.t.id, x.link.row, { columns: [x.link.c.id] }); await G.unread([x.key.case_id]); return r }
  const conn = x.conn || await ensureHome(user)
  await upgrade(conn)
  const r = await G.erase(user, conn, x.key)
  return { erased: [x.c.label], copies: r.copies, left }
}

// ---------- made a company table ----------
const SEES = ['team', 'case', 'managers']
async function raising(user, id, { see = 'case', name = null }) {
  const v = await open(user, id), proc = v.procs[0], B = await import('./bind.js')
  if (!keepsAll(v.w, v.procs)) forbid('회사 테이블로 올리는 것은 이 프로세스를 관리하는 사람만 할 수 있어요.', 'Only the ones who manage this process can make it a company table.')
  if (!SEES.includes(see)) throw err(422, L('볼 수 있는 사람을 골라 주세요.', 'Choose who can see it.'), 'see')
  const cat = v.home.cat, p = await B.processOf(proc.kind, proc.key), [b] = p?.binding_version ? await q('select * from pro_sor_bindings where process_id=$1 and version=$2', [p.id, p.binding_version]) : []
  const { steps } = await SRC.stepsOf(proc.kind, proc.key), valid = new Set(steps.flatMap((s) => s.fields.map((f) => `${s.id} ${f.key}`)))
  let label = line(name, 60) || v.name
  for (let i = 2; cat?.tables.some((t) => t.label === label); i++) label = `${line(name || v.name, 56)} ${i}`
  const tid = crypto.randomUUID(), columns = [], links = [], left = [], already = []
  for (const x of v.p.list) {
    const c = x.column, id_ = crypto.randomUUID(), named = c.virtual && c.id === 'name'
    if (!c.field && !named) { left.push(c.label); continue }
    if (c.link) { already.push(c.label); continue }
    const kind = named ? 'text' : c.kind
    columns.push({ id: id_, _of: c.id, label: columns.some((y) => y.label === c.label) ? `${c.label} 2` : c.label, ...(c.ref?.table && tableOf(cat, c.ref.table) ? { ref: c.ref.table } : { kind: kind === 'ref' ? 'text' : kind }), ...(kind === 'choice' ? { choices: c.choices } : {}), ...(c.unit ? { unit: c.unit } : {}), sensitive: !c.ref && !named && ['text', 'longtext', 'email', 'phone', 'file', 'person'].includes(kind) })
    links.push({ step: named ? steps[0].id : c.field.step, source: named ? SRC.CASE : c.field.key, table: tid, column: id_ })
  }
  if (already.length) throw err(422, L(`이미 회사 테이블에 들어가는 값이 있어서 올릴 수 없어요: ${already.join(', ')}. 그 열을 뺀 테이블을 만들어 올려 주세요.`, `Some values already go to a company table: ${already.join(', ')}. Make a table without them first.`), 'linked')
  if (!links.length) throw err(422, L('단계에서 가져온 값이 없어요.', 'Nothing in it comes from a step.'), 'plan')
  for (const x of v.p.list) { const by = x.column.currency_by || x.currency, c = columns.find((y) => y._of === x.column.id), to = by && columns.find((y) => y._of === by); if (c && to) { c.currency_by = to.id; c.kind = 'money' } }
  for (const c of columns) delete c._of
  const title = v.p.list.findIndex((x) => x.column.id === 'name') >= 0 ? links.find((l) => l.source === SRC.CASE)?.column : null
  const op = { op: 'add_table', id: tid, label, see, ...(title ? { title } : {}), columns }, before = (b?.links || []).filter((l) => l.source.startsWith('$row:') || l.source === SRC.CASE || valid.has(`${l.step} ${l.source}`))
  return { v, proc, steps, tid, label, columns, left, version: p?.binding_version || 0,
    given: { kind: proc.kind, key: proc.key, ops: [op], links: [...before, ...links], tables: { ...(b?.tables || {}), [tid]: { rows: 'case' } }, owns: [tid], ignored: b?.ignored || [], queries: [], version: p?.binding_version || 0 } }
}
export async function raisePreview(user, id, opts = {}) {
  const x = await raising(user, id, opts), drop = await rowsOut(user, x.v, { all: true }), all = await turn(user, { w: x.v.w, plan: x.v.row.plan, size: 5, drop: drop.map((r) => r.case_id) })
  return { name: x.label, see: opts.see || 'case', columns: x.columns.map((c, i) => ({ label: c.label, kind: c.kind || 'ref', sensitive: c.sensitive, from: x.steps.find((s) => s.id === x.given.links.slice(-x.columns.length)[i].step)?.name || '' })), rows: all.total, taken: drop.filter((r) => r.seen).length, left: x.left }
}
export async function raise(user, id, opts = {}) {
  const x = await raising(user, id, opts), B = await import('./bind.js')
  // (said first which table it becomes: the turn that fills its rows leaves out the ones taken out here. A stop before the table is there is as if nothing was done)
  const [mine] = await q(`update pro_sor_queries set raised_to=$2 where id=$1 and (raised_to is null or not (raised_to = any($3::text[]))) returning id`, [id, x.tid, x.v.home.cat?.tables.map((t) => t.id) || []])
  if (!mine) throw err(409, L('다른 사람이 먼저 회사 테이블로 만들었어요.', 'Someone else did it first.'), 'changed')
  try { await B.confirm(user, x.given) } catch (e) { await q('update pro_sor_queries set raised_to=null where id=$1 and raised_to=$2', [id, x.tid]); throw e }
  await q(`update pro_sor_queries s set raised_change=(select c.id from pro_sor_changes c where c.tenant_id=s.tenant_id and $2 = any(c.tables) order by c.created_at limit 1) where s.id=$1`, [id, x.tid])
  return { table: x.tid, connection: (await DB.home()).id }
}

// ---------- and back ----------
export const raisedBy = async (change) => (await q('select id, raised_to from pro_sor_queries where tenant_id=$1 and gathered and raised_change=$2 and raised_to is not null', [T(), change]))[0] || null
class Back extends Error {}
export async function unraise(user, change, { token = null, dry = false } = {}) {
  const row = (await q('select * from pro_sor_queries where tenant_id=$1 and gathered and raised_change=$2 and raised_to is not null', [T(), change]))[0], w = await AC.who(user), conn = await DB.home()
  if (!row || !conn) throw AC.denied()
  const owns = await AC.owners(conn), o = owns.get(row.raised_to), cat0 = await read(conn), t0 = tableOf(cat0, row.raised_to)
  if (t0 && !AC.over(w, t0, o).manage) forbid('되돌리는 것은 관리하는 사람만 할 수 있어요.', 'Only the managers can undo this.')
  await upgrade(conn)
  const lite = await pool.connect(), id = crypto.randomUUID(), sys = quoted(DB.sysOf(conn))
  let out
  try {
    await lite.query('begin')
    const { rows: [p] } = o ? await lite.query('select * from pro_sor_processes where tenant_id=$1 and proc_kind=$2 and lower(proc_key)=lower($3) for update', [T(), o.kind, o.key]) : { rows: [] }
    const { rows: [b] } = p ? await lite.query('select * from pro_sor_bindings where process_id=$1 and version=$2', [p.id, p.binding_version]) : { rows: [] }
    const mine = (b?.links || []).filter((l) => l.table === row.raised_to && !l.source.startsWith('$row:')), proc = o && O.procId(o.kind, o.key)
    const { rows: kept } = await lite.query(`select case_id from pro_sor_issues where tenant_id=$1 and table_id=$2 and kind='need' and answer->>'take'='keep'`, [T(), row.raised_to])
    const { rows: two } = await lite.query(`select case_id, detail->>'column' as col from pro_sor_issues where tenant_id=$1 and table_id=$2 and kind='two' and state='open'`, [T(), row.raised_to]), open2 = new Set(two.map((x) => `${x.case_id} ${x.col}`))
    try {
      await DB.patient(() => DB.tx(conn, { ...CH.OPTS, act: dry ? null : { via: 'restore', actor: user.id, name: user.name, change_id: id } }, async (c) => {
        await c.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`sor:${conn.schema_name}`]); await G.hold(c, conn)
        const cat = await read(conn, c), t = tableOf(cat, row.raised_to)
        if (!t || t.id !== row.raised_to) { out = { done: [], losses: [], notes: [], token: null, tables: [row.raised_to], took: 0 }; return }
        const used = cat.tables.filter((x) => x.id !== t.id).flatMap((x) => x.columns.filter((y) => y.ref?.table === t.id).map((y) => `${x.label} · ${y.label}`))
        if (used.length) throw err(422, L(`그 뒤에 「${t.label}」에 연결한 곳이 있어 되돌릴 수 없어요: ${used.join(', ')}`, `"${t.label}" has been linked since (${used.join(', ')}), so it can't be undone.`), 'blocked')
        await c.query(`lock table ${at(cat, t)} in share row exclusive mode`)
        const { rows: pairs } = await c.query(`select k.case_id, k.row_id::text as row, s.id is not null as there from ${sys}.cases k left join ${at(cat, t)} s on s.id = k.row_id where k.table_id = $1 and k.case_id not like 'hand:%'`, [t.id])
        const { rows: [n] } = await c.query(`select count(*) filter (where k.n is null)::int as hand, count(*) filter (where k.n > 1)::int as joined from ${at(cat, t)} s left join (select row_id, count(distinct case_id) as n from ${sys}.cases where table_id = $1 and case_id not like 'hand:%' group by 1) k on k.row_id = s.id`, [t.id])
        if (n.hand) throw err(422, L(`건에서 가져오지 않고 사람이 직접 더한 행이 ${n.hand}개 있어 되돌릴 수 없어요. 그 행은 그대로 있어요.`, `${n.hand} rows were added by hand and come from no case, so this can't be undone. They stay as they are.`), 'blocked')
        if (n.joined) throw err(422, L(`두 건을 하나로 합친 행이 ${n.joined}개 있어 되돌릴 수 없어요. 그 행은 그대로 있어요.`, `${n.joined} rows were joined from two cases, so this can't be undone. They stay as they are.`), 'blocked')
        const cols = own(t), linked = cols.filter((x) => mine.some((l) => l.column === x.id)), losses = [], notes = [], gone = pairs.filter((r) => !r.there)
        for (const x of cols.filter((y) => !linked.includes(y))) { const m = (await c.query(`select count(*)::int as n from ${at(cat, t)} where ${quoted(x.name)} is not null`)).rows[0].n; if (m) losses.push({ n: m, text: L(`그 뒤에 더한 「${x.label}」 열의 값 ${m}개가 사라져요.`, `${m} values of "${x.label}", added since, go away.`) }) }
        const out_ = [...new Set([...gone.map((r) => r.case_id), ...kept.map((r) => r.case_id)])]
        if (out_.length) notes.push(L(`지운 행 ${out_.length}개는 계속 나오지 않아요.`, `The ${out_.length} rows that were deleted stay out.`))
        const agreed = crypto.createHash('sha256').update(JSON.stringify([change, losses])).digest('hex')
        out = { done: [L(`「${t.label}」을(를) 다시 모아 보는 테이블로 바꿔요. 고친 값은 그대로 두고, 지운 값은 지운 상태로 둬요.`, `"${t.label}" becomes a gathered table again. Corrected and erased values stay.`)], losses: losses.map((x) => x.text), notes, token: agreed, tables: [t.id], took: out_.length }
        if (dry) throw new Back()
        if (losses.length && token !== agreed) throw err(409, L('사라질 것이 있어서 한 번 더 확인해 주세요.', 'Something will be lost, so please confirm once more.'), 'confirm', { losses: out.losses })
        const { seq } = await CH.backUp(c, conn, cat, [t], { change: id, kind: 'restore' })
        const then = await namesThen(c, conn, t), say = (state, caseId, l, more = {}) => G.put(c, conn, { state, proc, step: l?.step || '', key: l?.source || '', case: caseId, value: null, by: user.id, name: user.name, ...more })
        const { rows: gave } = await c.query(`select row_id::text as row, col, at from ${sys}.erased where table_id = $1`, [t.id]), erased = new Map(gave.map((r) => [`${r.row} ${r.col}`, r.at]))
        const { rows: cells } = await c.query(`select s.id::text as "_id", ${linked.map((x) => `${show(x, 's.')} as ${quoted(x.name)}`).join(', ') || 'null as "_none"'} from ${at(cat, t)} s`), there = new Map(cells.map((r) => [r._id, r]))
        const text = (v) => (v === null || v === undefined ? null : typeof v === 'object' ? JSON.stringify(v) : String(v))
        for (const r of pairs) {
          // who wrote each cell last, by the columns as they are now
          const by = new Map(), last = new Map()
          for (const l of (await c.query(`select * from ${sys}.last_writers($1, $2)`, [t.id, r.row])).rows) { const x = then.column(l.col, l.seq); if (x && !(Number(by.get(x.id)?.seq) > Number(l.seq))) by.set(x.id, l) }
          if (!r.there) { const { rows: [d] } = await c.query(`select old, seq from ${sys}.log where table_id = $1 and row_id = $2::uuid and op = 'D' order by seq desc limit 1`, [t.id, r.row]); for (const [k, v] of Object.entries(d?.old || {})) { const x = then.column(k, d.seq); if (x) last.set(x.id, v) } }
          for (const x of linked) for (const l of mine.filter((y) => y.column === x.id && y.source !== SRC.CASE)) {
            const who = by.get(x.id), cut = erased.get(`${r.row} ${x.id}`), v = r.there ? there.get(r.row)?.[x.name] : last.get(x.id)
            if (cut) await say('erased', r.case_id, l, { at: iso(cut) })
            if (who && HAND.has(who.via) && (v ?? null) !== null) await say('fixed', r.case_id, l, { value: text(v), at: open2.has(`${r.case_id} ${x.id}`) ? iso(who.at) : new Date().toISOString() })
          }
        }
        for (const id_ of out_) { await say('row_out', id_, null, { view: row.id }); for (const l of mine.filter((y) => y.source !== SRC.CASE)) await say('out', id_, l, { view: row.id }) }
        await c.query(`drop table ${at(cat, t)} cascade`)
        for (const x of ['cases', 'erased']) await c.query(`delete from ${sys}.${x} where table_id = $1`, [t.id])
        await c.query(`insert into ${sys}.structure (id, actor, actor_name, ops, before, after, result, log_seq) values ($1,$2,$3,$4,$5,'[]',$6,$7)`, [id, user.id, user.name || null, JSON.stringify([{ op: 'undo', of: change }]), JSON.stringify([CH.structureOf(t)]), JSON.stringify({ done: out.done, losses: out.losses, notes }), seq])
      }))
    } catch (e) { if (!(e instanceof Back)) throw CH.shut(e) }
    if (dry) { await lite.query('rollback'); return out }
    await settled(lite, { user, p, b, row, conn })
    await lite.query(`insert into pro_sor_changes (id, tenant_id, connection_id, state, kind, of, ops, tables, result, asked_by, decided_by, decided_at) values ($1,$2,$3,'applied','undo',$4,'[]',$5,$6,$7,$7,now())`, [id, T(), conn.id, change, out.tables, JSON.stringify({ done: out.done, losses: out.losses, notes: out.notes }), user.id])
    await lite.query(`update pro_sor_changes set state='undone' where id=$1`, [change])
    await lite.query('commit')
  } catch (e) { await lite.query('rollback').catch(() => {}); throw e } finally { lite.release() }
  return { id, view: row.id, done: out.done, losses: out.losses, notes: out.notes, again: 0 }
}
// the definitions follow the home: the process no longer fills that table, nothing is asked about it, and it is a gathered one again
async function settled(c, { user, p, b, row, conn }) {
  const tid = row.raised_to
  if (p && b) {
    const links = b.links.filter((l) => l.table !== tid && l.source !== `$row:${tid}`), { [tid]: _, ...tables } = b.tables || {}
    await c.query('insert into pro_sor_bindings (process_id, version, links, tables, ignored, steps, confirmed_by) values ($1,$2,$3,$4,$5,$6,$7)', [p.id, p.binding_version + 1, JSON.stringify(links), JSON.stringify(tables), JSON.stringify(b.ignored || []), JSON.stringify(b.steps), user.id])
    await c.query(`update pro_sor_processes set binding_version=$2, state=case when $3 then 'off' else state end, next_run_at=now() where id=$1`, [p.id, p.binding_version + 1, !links.length])
    await c.query(`update pro_sor_outbox set payload=jsonb_set(coalesce(payload, '{}'), '{skip}', coalesce(payload->'skip', '[]') || to_jsonb($2::text)) where process_id=$1 and state in ('wait', 'held') and $2 = any(tables)`, [p.id, tid])
    await c.query(`update pro_sor_outbox set state='sent', payload=null, sent_at=now() where process_id=$1 and state='held' and tables <@ array(select jsonb_array_elements_text(coalesce(payload->'skip', '[]')))`, [p.id])
  }
  await c.query(`update pro_sor_issues set state='done', answered_at=now(), detail=detail - 'sent' - 'now' - 'was' where tenant_id=$1 and table_id=$2 and state='open'`, [T(), tid])
  await c.query('delete from pro_sor_owners where connection_id=$1 and table_id=$2', [conn.id, tid])
  await c.query('update pro_sor_queries set raised_to=null, raised_change=null where id=$1', [row.id])
}
// a stop between the two databases: the table is gone and the definitions still say it — put right at the next look (outbox.js days)
export async function heal(conn) {
  const ids = (await read(conn)).tables.map((t) => t.id)
  await q(`update pro_sor_queries s set raised_change=(select c.id from pro_sor_changes c where c.tenant_id=s.tenant_id and s.raised_to = any(c.tables) order by c.created_at limit 1) where s.tenant_id=$1 and s.gathered and s.raised_change is null and s.raised_to = any($2::text[])`, [conn.tenant_id, ids])
  for (const row of await q(`select * from pro_sor_queries where tenant_id=$1 and gathered and raised_change is not null and raised_to is not null and not (raised_to = any($2::text[]))`, [conn.tenant_id, ids])) {
    const c = await pool.connect()
    try {
      await c.query('begin')
      const { rows: [o] } = await c.query('select proc_kind, proc_key from pro_sor_owners where connection_id=$1 and table_id=$2', [conn.id, row.raised_to])
      const { rows: [p] } = o ? await c.query('select * from pro_sor_processes where tenant_id=$1 and proc_kind=$2 and lower(proc_key)=lower($3) for update', [conn.tenant_id, o.proc_kind, o.proc_key]) : { rows: [] }
      const { rows: [b] } = p ? await c.query('select * from pro_sor_bindings where process_id=$1 and version=$2', [p.id, p.binding_version]) : { rows: [] }
      await settled(c, { user: { id: row.created_by }, p, b, row, conn })
      await c.query('commit')
    } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
  }
}
