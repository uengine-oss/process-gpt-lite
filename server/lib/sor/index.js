// 회사 자료(회사의 System of Record) — 화면과 다른 모듈이 부르는 곳(change process-system-of-record, data-architecture.md).
//   업무 자료는 회사마다의 실제 테이블이다(db.js · provision.js · catalog.js). 진행 보드는 이것을 읽지 않는다.
//   다른 모듈이 쓰는 계약(I3 · I6): installPack(procKey, pack) · linkFor(procKey) · refsFor(user, {kind, key, step}) · pick(...) · madeBy(...)
import { config } from '../../config.js'
import { q } from '../supa.js'
import { namesOf } from '../people.js'
import { L } from './say.js'
import * as DB from './db.js'
import * as AC from './access.js'
import * as CH from './change.js'
import * as CK from './check.js'
import * as B from './bind.js'
import * as R from './rows.js'
import * as S from './stats.js'
import * as SV from './saved.js'
import * as HI from './hints.js'
import * as QU from './questions.js'
import * as I from './issues.js'
import * as TK from './talk.js'
import { ask } from './ask.js'
import * as OUT from './outside.js'
import * as SH from './sheet.js'
import * as OB from './outbox.js'
import * as SRC from './sources.js'
import * as SNAP from './snapshots.js'
import * as GA from './gather.js'
import * as RD from './reading.js'
import * as SO from './source.js'
import * as PB from './putback.js'
import { read, tableOf, columnOf, own, titleOf, at } from './catalog.js'
import { ensureHome, upgrade } from './provision.js'
import { compile } from './plan.js'
import { lookAlikes } from './merge.js'
import { err, quoted, isText } from './types.js'

const T = () => config.tenantId
export async function ready() { const [r] = await q(`select to_regclass('public.pro_sor_connections') is not null as ok`); return !!r?.ok }
export async function assertReady() { if (!await ready()) throw err(503, L('회사 자료는 준비 중이에요. 데이터베이스 준비가 끝나면 쓸 수 있어요.', 'Company data is being set up. It can be used once the database is ready.'), 'not_ready') }
// may this person open the page at all: what model() asks first, for the menu (GET /me)
export const canOpen = async (user) => { try { return await ready() && await AC.isMember(user) } catch { return false } }
const homeFor = async (id) => { const c = id ? await DB.connection(id) : await DB.home(); if (!c) throw AC.denied(); return c }

// which steps the cases of a process went through, and what of them came into the tables (change start-fills-first-step): a link to a step no
// case takes fills nothing, and that is said instead of 「it will fill by itself」. idle: steps finished, and not one of them is a linked step
async function used(rows) {
  const out = new Map(), ids = rows.map((r) => r.id)
  if (!ids.length) return out
  const seen = await q(`select process_id, step_id, max(step_name) as name, count(distinct todo_id)::int as n, count(distinct todo_id) filter (where cardinality(tables) > 0)::int as gave from pro_sor_outbox where process_id = any($1::uuid[]) and coalesce(step_id, '') <> 'intake' group by process_id, step_id`, [ids])
  for (const r of rows) {
    const mine = seen.filter((x) => x.process_id === r.id), on = new Set((r.links || []).map((l) => l.step)), by = new Map(mine.map((x) => [x.step_id, x])), names = new Map((r.steps || []).map((s) => [s.id, s.name]))
    out.set(r.id, { done: mine.reduce((a, x) => a + x.n, 0), idle: mine.length > 0 && !mine.some((x) => on.has(x.step_id) && x.gave > 0),
      passed: mine.filter((x) => !on.has(x.step_id)).map((x) => x.name || x.step_id), empty: mine.filter((x) => on.has(x.step_id) && !x.gave).map((x) => x.name || x.step_id), never: [...on].filter((s) => !by.has(s)).map((s) => names.get(s) || s) })
  }
  return out
}

// ---------- 회사의 테이블 그림 ----------
export async function model(user) {
  const w = await AC.who(user)
  if (!w.member) throw AC.denied()
  await OB.glance()
  const out = { admin: w.admin, places: [], processes: [], waiting: 0, asked: 0 }
  const procs = await q(`select p.*, b.links, b.tables, b.steps from pro_sor_processes p left join pro_sor_bindings b on b.process_id=p.id and b.version=p.binding_version where p.tenant_id=$1 and p.binding_version > 0 order by p.title`, [T()])
  for (const conn of await DB.connections()) {
    if (conn.state !== 'on') continue
    let cat
    try { cat = await read(conn); if (conn.last_error) await q('update pro_sor_connections set last_error=null where id=$1', [conn.id]) } catch (e) {
      console.warn('[company data] read', conn.id, e.code || '', conn.kind === 'inside' ? e.message : '')
      out.places.push({ connection: conn.id, kind: conn.kind, name: conn.name, place: conn.place, problem: L('이 자료에 연결하지 못했어요.', 'This data could not be reached.'), tables: [] }); continue
    }
    const owns = await AC.owners(conn), seen = await TK.shown(conn, cat, w, owns)
    for (const t of seen.tables) {
      const o = owns.get(t.id)
      t.main = o ? { kind: o.kind, key: o.key, name: await B.nameOf(o) } : null
      // who points here: processes whose steps fill a column that refers to it, or that pick one of its rows
      t.used_by = conn.kind === 'outside' ? [] : procs.filter((p) => !(o && p.proc_kind === o.kind && p.proc_key.toLowerCase() === o.key.toLowerCase()) && p.links.some((l) => { const x = tableOf(cat, l.table), c = x && columnOf(x, l.column); return c?.ref?.table === t.id })).map((p) => ({ id: p.id, kind: p.proc_kind, key: p.proc_key, name: p.title }))
    }
    out.places.push({ ...seen, place: conn.place, can: { change: conn.kind !== 'outside' && w.admin } })
    if (conn.kind !== 'outside') out.home = conn.id
  }
  const use = await used(procs)
  const homeTables = new Set(out.places.filter((p) => p.kind !== 'outside').flatMap((p) => p.tables.map((t) => t.id)))
  out.processes = procs.filter((p) => AC.keeps(w, p.proc_kind, p.proc_key) || p.links.some((l) => homeTables.has(l.table))).map((p) => ({ id: p.id, kind: p.proc_kind, key: p.proc_key, name: p.title, state: p.state, changed: !!p.def_change, idle: p.state === 'on' && !!use.get(p.id)?.idle, done: use.get(p.id)?.done || 0, manage: AC.keeps(w, p.proc_kind, p.proc_key), tables: [...new Set(p.links.map((l) => l.table))].filter((t) => homeTables.has(t)) }))
  const ask = out.home ? await I.list(user, {}, { w }) : []
  out.waiting = ask.length
  // (a table that cases wait for says so itself: how many, and for which columns)
  for (const p of out.places) if (p.kind !== 'outside') for (const t of p.tables) {
    const mine = ask.filter((x) => x.kind === 'need' && x.table?.id === t.id)
    if (mine.length) t.waits = { n: new Set(mine.map((x) => x.case || x.id)).size, for: [...new Set(mine.flatMap((x) => (x.missing || []).map((c) => c.label)))] }
  }
  out.asked = (await changes(user, { state: 'asked' }, { w })).length
  out.keeps = w.admin || w.defs.size > 0
  return out
}

// ---------- 구조 바꾸기 ----------
export async function preview(user, { connection, ops }) { const conn = await homeFor(connection); return TK.view(user, conn, ops) }
// what stands in the way is said as far as this person may know the tables: one they can't see is not named (as in the preview — talk.js view)
async function applied(user, conn, ops, more) {
  try { return await CH.apply(conn, ops, { user, ...more }) } catch (e) {
    if (e.code !== 'blocked' || !e.plan) throw e
    const cat = await read(conn), seen = AC.visible(await AC.who(user), cat, await AC.owners(conn))
    let known = []
    try { known = seen.tables.length === cat.tables.length ? e.plan : compile(seen, ops).blocks } catch {}
    const said = e.plan.filter((x) => known.includes(x))
    throw err(422, said.length ? said.join(' ') : askThem(), 'blocked')
  }
}
const askThem = () => L('지금 있는 자료 때문에 이대로는 바꿀 수 없어요. 관리하는 사람에게 물어봐 주세요.', "The data there now doesn't allow this change. Ask the ones who manage it.")
export async function recordChange(user, conn, ops, { token = null, said = null, asked = null } = {}) {
  await OUT.assertFar(ops)
  const r = await applied(user, conn, ops, { token })
  await q(`insert into pro_sor_changes (id, tenant_id, connection_id, state, said, ops, tables, result, asked_by, decided_by, decided_at) values ($1,$2,$3,'applied',$4,$5,$6,$7,$8,$9,now())`, [r.id, conn.tenant_id, conn.id, said ? String(said).slice(0, 2000) : null, JSON.stringify(CH.forRecord(ops)), r.tables, JSON.stringify(r.result), asked || user.id, user.id])
  // a table that is gone has no main process, and a new one of the same name does not inherit it
  await q('delete from pro_sor_owners where connection_id=$1 and not (table_id = any($2))', [conn.id, r.after.tables.map((t) => t.id)])
  await loosened(ops, r.tables)
  return r
}
// (a column that need not be filled any more: the cases that waited for it go in now)
async function loosened(ops, tables) {
  if (!ops.some((o) => o.op === 'set_required' && o.required === false)) return
  const l = await q(`update pro_sor_outbox set state='wait' where tenant_id=$1 and state='held' and tables && $2::text[] returning process_id`, [T(), tables])
  if (l.length) await q('update pro_sor_processes set next_run_at=now() where id = any($1::uuid[])', [[...new Set(l.map((x) => x.process_id))]])
}
export async function apply(user, { connection, ops, token = null, said = null }) {
  const conn = connection ? await homeFor(connection) : await ensureHome(user), w = await AC.who(user), cat = await read(conn)
  compile(AC.visible(w, cat, await AC.owners(conn)), ops)
  if (!TK.mayChange(w, cat, await AC.owners(conn), ops)) throw err(403, L('이 테이블을 관리하는 사람만 구조를 바꿀 수 있어요. 바꾸자고 제안할 수는 있어요.', 'Only its managers can change the structure. You can suggest the change to them.'), 'forbidden')
  const r = await recordChange(user, conn, ops, { token, said })
  return { id: r.id, ...r.result }
}
// someone who may not change it suggests it: the plan goes to the ones who may
export async function suggest(user, { connection, ops, said = null }) {
  const conn = await homeFor(connection), w = await AC.who(user), cat = await read(conn), owns = await AC.owners(conn)
  if (!w.member) throw AC.denied()
  const plan = compile(AC.visible(w, cat, owns), ops)
  await OUT.assertFar(ops)
  if ( plan.touched.some((t) => AC.over(w, t, owns.get(t.id)).sees === 'none')) throw AC.denied()
  const [r] = await q(`insert into pro_sor_changes (tenant_id, connection_id, state, said, ops, tables, result, asked_by) values ($1,$2,'asked',$3,$4,$5,$6,$7) returning id`, [T(), conn.id, said ? String(said).slice(0, 2000) : null, JSON.stringify(ops), [...new Set([...plan.done.map((d) => d.table), ...plan.touched.map((t) => t.id)])], JSON.stringify({ done: plan.done.map((d) => d.text), about: plan.done.map((d) => d.about || null) }), user.id])
  return { id: r.id }
}
export async function changes(user, { state = null } = {}, given = {}) {
  const w = given.w || await AC.who(user), rows = await q(`select c.*, n.kind as conn_kind from pro_sor_changes c join pro_sor_connections n on n.id=c.connection_id where c.tenant_id=$1 and ($2::text is null or c.state=$2) order by c.created_at desc limit 100`, [T(), state])
  if (!rows.length) return []
  const cats = new Map(), names = await namesOf([...new Set(rows.flatMap((r) => [r.asked_by, r.decided_by]).filter(Boolean))]), out = []
  // (a table a line is about besides its own — what it points to — is told of only to the ones who may see it)
  const known = (x, about) => w.admin || [].concat(about || []).every((id) => { if (id.far) return !!x.point(id).far; const t = x.cat && tableOf(x.cat, id); return !!t && AC.over(w, t, x.owns.get(id)).sees !== 'none' })
  for (const r of rows) {
    if (!cats.has(r.connection_id)) { const conn = await DB.connection(r.connection_id), cat = await read(conn).catch(() => null), owns = await AC.owners(conn); cats.set(r.connection_id, { conn, cat, owns, point: cat && !w.admin ? await AC.pointers(w, cat, owns, { far: true }) : () => ({}), kept: new Set((await CH.backups(conn).catch(() => [])).map((b) => b.change_id)) }) }
    const x = cats.get(r.connection_id), may = !!x.cat && ((w.admin || (r.kind === 'row' ? (r.result?.of || []).length > 0 && r.result.of.every((o) => AC.keeps(w, o.kind, o.key)) : r.tables.length > 0 && r.tables.every((id) => { const t = tableOf(x.cat, id); return !!t && AC.over(w, t, x.owns.get(id)).manage }))) && (r.state !== 'asked' || (TK.mayChange(w, x.cat, x.owns, r.ops) && (r.result?.about || []).every((to) => known(x, to)))))
    if (!may && r.asked_by !== user.id) continue
    out.push({ id: r.id, connection: r.connection_id, state: r.state, kind: r.kind, said: w.admin || r.asked_by === user.id || (r.state === 'asked' && may) ? r.said : null, done: (r.result?.done || []).map((line, i) => (known(x, r.result?.about?.[i]) ? line : L('다른 테이블과 이어요', 'Link it to another table'))), losses: may ? r.result?.losses || [] : [], notes: r.result?.notes || [], by: names[r.asked_by] || null, decided: names[r.decided_by] || null, at: r.decided_at || r.created_at, may, undo: may && r.state === 'applied' && (r.kind === 'links' ? await SO.undoable(r) : r.kind === 'change') && (r.kind === 'links' || x.kept.has(r.id) || !r.result?.backups?.length) })
  }
  return out
}
// how the days of the past are kept (the administrators): what the daily look found, the kept set, the daily copies
export async function keeping(user) {
  const w = await AC.who(user), conn = await DB.home()
  if (!w.member || !w.admin) throw AC.denied()
  if (!conn) throw err(404, L('아직 회사 자료가 없어요.', 'There is no company data yet.'), 'none')
  await upgrade(conn)
  return CK.state(conn)
}
export async function change(user, id) {
  const one = (await changes(user)).find((c) => c.id === id)
  if (!one) throw AC.denied()
  const [r] = await q('select ops, connection_id from pro_sor_changes where id=$1', [id])
  if (one.state === 'asked' && one.kind === 'links') return { ...one, source: await SO.preview(user, r.ops[0]).catch((e) => { if (!e.status) throw e; return { blocks: [e.message], done: [], examples: [], notes: [] } }) }
  return { ...one, ...(one.state === 'asked' ? { ops: r.ops, ...(await TK.view(user, await DB.connection(r.connection_id), r.ops).catch((e) => ({ blocks: [e.message], done: [], losses: [] }))) } : {}) }
}
export async function decide(user, id, { yes, token = null }) {
  const one = (await changes(user, { state: 'asked' })).find((c) => c.id === id)
  if (!one?.may) throw AC.denied()
  const [r] = await q('select * from pro_sor_changes where id=$1', [id])
  if (!yes) { await q(`update pro_sor_changes set state='refused', decided_by=$2, decided_at=now(), ops=$3 where id=$1 and state='asked'`, [id, user.id, JSON.stringify(CH.forRecord(r.ops))]); return { ok: true } }
  if (r.kind === 'links') { const x = await SO.change(user, { ...r.ops[0], token }, { asked: r.asked_by, id }); return { ok: true, n: x.n, losses: [], backups: [] } }
  const conn = await DB.connection(r.connection_id), done = await applied(user, conn, r.ops, { token, id })
  await q(`update pro_sor_changes set state='applied', decided_by=$2, decided_at=now(), result=$3, tables=$4, ops=$5 where id=$1`, [id, user.id, JSON.stringify(done.result), done.tables, JSON.stringify(CH.forRecord(r.ops))])
  await q('delete from pro_sor_owners where connection_id=$1 and not (table_id = any($2))', [conn.id, done.after.tables.map((t) => t.id)])
  await loosened(r.ops, done.tables)
  return { ok: true, losses: done.result.losses, backups: done.result.backups }
}
export async function undo(user, id, { values = false, token = null, dry = false } = {}) {
  const one = (await changes(user)).find((c) => c.id === id)
  if (!one?.may) throw AC.denied()
  if (!one.undo) throw err(410, L('이 변경은 되돌릴 수 없어요. 이미 되돌렸거나 백업의 보관 기한이 지났어요.', "This change can't be undone: it was already, or its backup is past its keeping."), 'gone')
  if (one.kind === 'links') { const [r] = await q('select * from pro_sor_changes where id=$1', [id]); return SO.undo(user, r, { dry }) }
  // (a gathered table made a company table goes back to being one: what people did in it is kept — gather.js)
  if (await GA.raisedBy(id)) return GA.unraise(user, id, { token, dry })
  const conn = await DB.connection(one.connection), had = await q('select * from pro_sor_owners where connection_id=$1', [conn.id])
  const r = await CH.undo(conn, id, { user, values, token, dry }).catch(async (e) => {
    if (!e.near) throw e
    const seen = new Set(AC.visible(await AC.who(user), await read(conn), await AC.owners(conn)).tables.map((t) => t.id))
    throw e.near.every((t) => seen.has(t)) ? err(422, e.message, 'blocked') : err(422, askThem(), 'blocked')
  })
  const said = { done: r.done.map((d) => d.text), losses: r.losses.map((l) => l.text), notes: r.notes }
  if (dry) return { ...said, token: r.token }
  await q(`insert into pro_sor_changes (id, tenant_id, connection_id, state, kind, of, ops, tables, result, asked_by, decided_by, decided_at) values ($1,$2,$3,'applied',$4,$5,'[]',$6,$7,$8,$8,now())`, [r.id, T(), conn.id, values ? 'restore' : 'undo', id, r.tables, JSON.stringify(said), user.id])
  await q(`update pro_sor_changes set state='undone' where id=$1`, [id])
  // a table that came back is kept by the process whose steps fill it, as before
  const live = new Set(r.after.tables.map((t) => t.id)), kept = new Set(had.map((o) => o.table_id))
  for (const p of await q('select p.proc_kind, p.proc_key, b.links from pro_sor_processes p join pro_sor_bindings b on b.process_id=p.id and b.version=p.binding_version where p.tenant_id=$1', [T()])) for (const t of new Set(p.links.map((l) => l.table))) if (live.has(t) && !kept.has(t)) { kept.add(t); await q('insert into pro_sor_owners (connection_id, table_id, tenant_id, proc_kind, proc_key, set_by) values ($1,$2,$3,$4,$5,$6) on conflict do nothing', [conn.id, t, T(), p.proc_kind, p.proc_key, user.id]) }
  await q('delete from pro_sor_owners where connection_id=$1 and not (table_id = any($2))', [conn.id, [...live]])
  const again = r.reopened || r.done.length ? await OB.reopen(conn, r.tables) : 0
  return { id: r.id, ...said, again }
}
// the main process of a table, chosen by an administrator
export async function setOwner(user, tableId, { kind, key }) {
  const w = await AC.who(user)
  if (!w.admin) throw err(403, L('주 프로세스를 정하는 것은 관리자만 할 수 있어요.', 'Only an administrator can choose the main process.'), 'forbidden')
  const conn = await homeFor(null), t = tableOf(await read(conn), tableId)
  if (!t) throw AC.denied()
  if (!key) { await q('delete from pro_sor_owners where connection_id=$1 and table_id=$2', [conn.id, t.id]); return { ok: true } }
  const at_ = kind ? await SNAP.realOf(kind, key) : await B.kindOf(key)
  await SRC.stepsOf(at_.kind, at_.key)
  await q(`insert into pro_sor_owners (connection_id, table_id, tenant_id, proc_kind, proc_key, set_by) values ($1,$2,$3,$4,$5,$6) on conflict (connection_id, table_id) do update set proc_kind=excluded.proc_kind, proc_key=excluded.proc_key, set_by=excluded.set_by, set_at=now()`, [conn.id, t.id, T(), at_.kind, at_.key, user.id])
  return { ok: true }
}

// ---------- 프로세스 ----------
// the processes this person may turn on. One that keeps data already is told apart (on: its id — its links and tables are opened, not proposed
// anew), and a definition the map made for some case is none: that is its process (snapshots.js)
export async function candidates(user) {
  const w = await AC.who(user), have = new Map()
  const kept = await q(`select id, proc_kind, proc_key from pro_sor_processes where tenant_id=$1 and binding_version > 0`, [T()])
  for (const r of kept) { const a = await SNAP.realOf(r.proc_kind, r.proc_key).catch(() => ({ kind: r.proc_kind, key: r.proc_key })); have.set(`${a.kind} ${a.key.toLowerCase()}`, r.id) }
  const on = (x) => { const id = have.get(`${x.kind} ${x.key.toLowerCase()}`); return id ? { ...x, on: id } : x }
  const defs = await q(`select d.id as key, d.name from proc_def d where d.tenant_id=$1 and coalesce(d.isdeleted,false)=false and coalesce(d.type,'') <> 'dmn' and ($2 or lower(d.id) = any($3)) order by d.name`, [T(), w.admin, [...w.defs]])
  const out = defs.filter((d) => !SRC.isSnapshot('def', d.key)).map((d) => on({ kind: 'def', key: d.key, name: d.name || d.key }))
  if (w.admin) {
    try {
      const MB = await import('../boards/mapBoard.js')
      for (const b of await MB.mapBoards(user)) if (b.id) out.push(on({ kind: 'map', key: b.id, name: b.name || b.id }))
    } catch (e) { console.warn('[company data] map processes', e.message) }
  }
  return out
}
export const propose = B.propose, confirm = B.confirm
async function mine(user, id) {
  const [p] = await q('select * from pro_sor_processes where id::text=$1 and tenant_id=$2', [String(id), T()]), w = await AC.who(user)
  if (!p || !AC.keeps(w, p.proc_kind, p.proc_key)) throw AC.denied()
  return p
}
export async function binding(user, id) {
  const p = await mine(user, id), b = await OB.bindingOf(p), conn = await homeFor(null), owns = await AC.owners(conn), cat = AC.visible(await AC.who(user), await read(conn), owns)
  const now = await SRC.stepsOf(p.proc_kind, p.proc_key).then((x) => B.snapshot(x.steps)).catch(() => b.steps)
  const [n] = await q(`select count(*) filter (where state='sent')::int as sent, count(*) filter (where state='held')::int as held, count(*) filter (where state='wait')::int as wait from pro_sor_outbox where process_id=$1`, [p.id])
  return { id: p.id, kind: p.proc_kind, key: p.proc_key, name: p.title, state: p.state, version: p.binding_version, links: b.links, tables: b.tables, ignored: b.ignored, steps: now, change: p.def_change, counts: n, use: (await used([{ ...p, links: b.links, steps: b.steps }])).get(p.id), error: p.last_error ? L('마지막에 넣다가 멈췄어요. 저절로 다시 해요.', 'The last try stopped. It will be tried again by itself.') : null, all: cat.tables.map((t) => ({ id: t.id, label: t.label, columns: own(t).map((c) => ({ id: c.id, label: c.label, kind: c.kind, ref: c.ref?.table || null })) })), owns: [...owns].filter(([, o]) => o.kind === p.proc_kind && o.key.toLowerCase() === p.proc_key.toLowerCase()).map(([t]) => t) }
}
export async function setState(user, id, { state }) {
  const p = await mine(user, id)
  if (!['on', 'off'].includes(state)) throw err(400, L('고를 수 없는 값이에요.', 'That is not one of the values.'), 'state')
  await q('update pro_sor_processes set state=$2, next_run_at=now() where id=$1', [p.id, state])
  return { ok: true }
}

// ---------- 이미 겹치게 만들어진 테이블 합치기 (8절) ----------
// the names written in a text column, beside the rows of the table they may mean. Only a person says which is which
export async function namesToMatch(user, { table, column, into }) {
  const a = await R.open(user, null, table), b = await R.open(user, null, into, { w: a.w, cat: a.cat })
  if (!a.may.manage || !b.may.manage) throw err(403, L('테이블을 합치는 것은 두 테이블을 모두 관리하는 사람만 할 수 있어요.', 'Only someone who manages both tables can merge them.'), 'forbidden')
  const c = columnOf(a.t, column), title = titleOf(b.t)
  if (!c || !isText(c.kind) || !title || a.t.id === b.t.id) throw err(422, L('글로 적은 이름이 든 열을 골라 주세요.', 'Choose a column of names written as text.'), 'column')
  return DB.tx(a.conn, { readOnly: true }, async (x) => {
    const names = (await x.query(`select btrim(${quoted(c.name)}) as text, count(*)::int as n from ${at(a.cat, a.t)} where nullif(btrim(${quoted(c.name)}), '') is not null group by 1 order by 2 desc, 1 limit 1001`)).rows
    const rows = (await x.query(`select id::text as id, ${quoted(title.name)}::text as name from ${at(a.cat, b.t)} where ${quoted(title.name)} is not null order by 2 limit 5000`)).rows
    const byName = new Map(rows.map((r) => [r.name, r]))
    return { more: names.length > 1000, names: names.slice(0, 1000).map((n) => ({ ...n, exact: byName.get(n.text)?.id || null, like: lookAlikes(n.text, rows, { max: 3 }).map((id) => rows.find((r) => r.id === id)) })) }
  })
}

// ---------- 다른 모듈이 부르는 것 (I3 · I6) ----------
// pack = {ops: [add_table …], links, tables, owns, queries} — the ids of its tables and columns are its own and never change (문서: pack.md)
export async function installPack(procKey, pack) {
  if (!pack || typeof pack !== 'object' || !Array.isArray(pack.ops) || !Array.isArray(pack.links)) throw err(400, L('꾸러미의 모양이 올바르지 않아요.', 'The pack is not in a valid form.'), 'pack')
  await q('insert into pro_sor_packs (tenant_id, proc_key, pack) values ($1,$2,$3) on conflict (tenant_id, proc_key) do update set pack=excluded.pack, updated_at=now()', [T(), String(procKey), JSON.stringify(pack)])
  return { ok: true }
}
// where a process's data is, for whoever draws a link to it → {id, state, title, url} | null
// The link opens this process's statistics (DG-01). user: drawn for one person — whoever keeps the process always has it, the others when one
// of its statistics is theirs to see
export async function linkFor(procKey, { kind = null, user = null } = {}) {
  try {
    const a = kind ? { kind, key: String(procKey) } : await B.kindOf(procKey), p = await B.processOf(a.kind, a.key)
    if (!p?.binding_version) return null
    const at = { id: p.id, state: p.state, title: p.title, url: `/data?tab=stats&process=${p.id}` }
    if (!user || AC.keeps(await AC.who(user), p.proc_kind, p.proc_key)) return at
    return (await SV.usedBy(user, { kind: p.proc_kind, key: p.proc_key })).length ? at : null
  } catch (e) { if (OB.missing(e)) return null; throw e }
}
export async function refsFor(user, x) { try { return await B.refsFor(user, x) } catch (e) { if (OB.missing(e)) return {}; throw e } }
export const pick = async (user, tableId, opts = {}) => (opts.connection ? OUT.pickFar(user, opts.connection, tableId, opts) : R.pick(user, null, tableId, opts))
// a picked row as the step hands it in, looked at once more by the server → {id, name}; refused when it is not there or not theirs to see
export async function assertPicked(user, tableId, id) {
  const r = await R.pick(user, null, tableId, { ids: [String(id)] }).catch((e) => { throw e.status === 404 ? err(422, L('고른 것을 지금은 볼 수 없어요. 비워 두거나 다시 골라 주세요.', "What was picked can't be seen now. Leave it empty or pick again."), 'reference') : e })
  if (!r.rows.length) throw err(422, L(`고른 것이 「${r.table.label}」에 지금은 없어요. 다시 골라 주세요.`, `What was picked is no longer in "${r.table.label}". Pick again.`), 'reference')
  return { id: r.rows[0].id, name: r.rows[0].name }
}
// the row a case made in a table: how 「등록하고 돌아오기」 knows what was made. null while it is not there yet
export async function madeBy(user, { case: caseId, table }) {
  const a = await R.open(user, null, table)
  if (!a.may.manage && !a.w.cases.includes(String(caseId))) throw AC.denied()
  const o = a.owns, p = o && await B.processOf(o.kind, o.key)
  if (p) { await OB.nudge(p.id); await OB.tick({ only: p.id, tenant: T(), max: 1 }).catch(() => {}) }
  const row = (await DB.tx(a.conn, { readOnly: true }, (c) => c.query(`select row_id::text as id from ${quoted(DB.sysOf(a.conn))}.cases where case_id=$1 and table_id=$2 order by at desc limit 1`, [String(caseId), a.t.id]))).rows[0]
  return row ? { row: (await R.pick(user, null, table, { ids: [row.id] }, { w: a.w, cat: a.cat })).rows[0] || null } : { row: null }
}
export { ask, R as rows, S as stats, SV as saved, HI as hints, QU as questions, I as issues, TK as talk, OUT as outside, GA as gather, RD as reading, SO as source, PB as putback, SH as sheet, CH as change_, DB as db }
