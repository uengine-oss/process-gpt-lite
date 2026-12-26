// 회사 자료 — 통계 돌리기: 조회 계획을 읽기 전용 트랜잭션 · 회사의 자료 계정 · 시간과 행 수의 상한 안에서 돌리고, 사람이 읽을 이름을 붙인다.
import { config } from '../../config.js'
import { q } from '../supa.js'
import { namesOf } from '../people.js'
import { L } from './say.js'
import * as DB from './db.js'
import * as AC from './access.js'
import * as Q from './query.js'
import { read, tableOf, titleOf, own } from './catalog.js'
import { err, isNumeric } from './types.js'
import { pick } from './rows.js'

const T = () => config.tenantId
const addUp = (list) => { // exact: the database's own decimals, added as whole numbers of the smallest place
  const places = Math.max(0, ...list.map((x) => (String(x).split('.')[1] || '').length)), n = list.reduce((a, x) => { const [i, d = ''] = String(x).replace('-', '').split('.'); const v = BigInt(i + d.padEnd(places, '0')); return String(x).startsWith('-') ? a - v : a + v }, 0n)
  const s = String(n < 0n ? -n : n).padStart(places + 1, '0'); return `${n < 0n ? '-' : ''}${places ? `${s.slice(0, -places)}.${s.slice(-places)}`.replace(/\.?0+$/, '') : s}`
}

export async function run(user, connId, plan, given = {}) {
  const conn = connId ? await DB.connection(connId) : await DB.home()
  if (!conn) throw AC.denied()
  const w = given.w || await AC.who(user), owns = await AC.owners(conn)
  if (!w.member) throw AC.denied()
  // (a table this person can't see is told as one that isn't there: neither its label nor its columns are in what is said)
  const cat = AC.visible(w, given.cat || await read(conn), owns)
  const p = Q.check(cat, plan), sees = new Map(cat.tables.map((t) => [t.id, AC.over(w, t, owns.get(t.id))]))
  const s = Q.compile(conn, cat, p, w, sees)
  const rows = await DB.tx(conn, { readOnly: true }, async (c) => (await c.query(s.sql, s.params)).rows).catch((e) => {
    if (e.code === '57014') throw err(422, L('자료가 많아서 5초 안에 다 세지 못했어요. 기간이나 조건을 좁혀 주세요.', 'There is too much to count in five seconds. Narrow the period or the filters.'), 'slow')
    throw e
  })
  if (rows.length > Q.LIMITS.rows) throw err(422, L('묶음이 너무 많아요. 다른 칸으로 묶거나 조건을 좁혀 주세요.', 'There are too many groups. Group by something else or narrow it.'), 'many')
  const groups = [...p.group, ...(p.currency ? [p.currency] : [])]
  const base = { title: plan.name || Q.titleFor(cat, p), explain: Q.explain(cat, p), plan: Q.keep(p), connection: conn.id, table: { id: p.table.id, label: p.table.label }, chart: p.chart || (!p.group.length ? 'number' : p.group[0].by ? 'line' : 'bar'), limited: sees.get(p.table.id).sees === 'case' }
  // a number over a sensitive column, for someone who may not see all of it: every group needs several rows that are not theirs alone; one small
  // group hides them all (what is missing would come out by subtraction)
  if (s.secret.some((i) => rows.some((r) => r[`n${i}`] > 0 && (r[`n${i}`] < Q.K || (r[`o${i}`] > 0 && r[`o${i}`] < Q.K))))) return { ...base, hidden: true, rows: [], notes: [L(`민감한 숫자라서 ${Q.K}건보다 적은 묶음이 있으면 보여 드리지 않아요.`, `These are sensitive numbers: nothing is shown when a group has fewer than ${Q.K} rows.`)] }
  // ids → names a person reads
  const names = []
  for (const [i, g] of groups.entries()) {
    const keys = [...new Set(rows.map((r) => r[`k${i}`]).filter((x) => x !== null))]
    if (g.column.kind === 'choice') names.push(new Map((g.column.choices || []).map((c) => [c.value, c.label])))
    else if (g.column.kind === 'checkbox') names.push(new Map([['true', L('예', 'Yes')], ['false', L('아니오', 'No')]]))
    else if (g.column.kind === 'person') { const n = await namesOf(keys); names.push(new Map(keys.map((k) => [k, n[k] || L('(이름을 모르는 사람)', '(unknown person)')]))) } else if (g.column.ref) {
      const got = new Map()
      for (let at = 0; at < keys.length; at += 200) for (const r of (await pick(user, conn.id, g.column.ref.table, { ids: keys.slice(at, at + 200), limit: 200 }, { w, cat }).catch((e) => { if (e.status === 404) return { rows: [] }; throw e })).rows) got.set(r.id, r.name)
      names.push(new Map(keys.map((k) => [k, got.get(k) || L('(볼 수 없는 자료)', "(can't be seen)")])))
    } else if (g.column.far) names.push(await (await import('./outside.js')).farNames(user, g.column.far, keys, { w }))
    else names.push(new Map())
  }
  const blank = L('(비어 있음)', '(blank)')
  const out = rows.map((r) => ({ keys: groups.map((g, i) => r[`k${i}`]), labels: groups.map((g, i) => (r[`k${i}`] === null ? blank : names[i].get(r[`k${i}`]) ?? r[`k${i}`])), values: p.measures.map((m, i) => r[`v${i}`]), counted: p.measures.map((m, i) => r[`n${i}`]), n: r.n }))
  const num = (v) => (v === null ? null : Number(v)), dir = p.order.dir === 'asc' ? 1 : -1
  out.sort((a, b) => {
    if (p.order.by === 'group') { const x = a.keys[0], y = b.keys[0]; if (x === null || y === null) return (x === null) - (y === null); const l = p.group[0].by ? (x < y ? -1 : x > y ? 1 : 0) : a.labels[0].localeCompare(b.labels[0], 'ko'); if (l) return l * dir } else {
      const x = num(a.values[p.order.by]), y = num(b.values[p.order.by])
      if (x === null || y === null) { if ((x === null) !== (y === null)) return (x === null) - (y === null) } else if (x !== y) return (x - y) * dir
    }
    return a.labels.join(' ').localeCompare(b.labels.join(' '), 'ko')
  })
  const n = rows.reduce((a, r) => a + r.n, 0)
  const measures = p.measures.map((m, i) => {
    const counted = m.op === 'count' ? n : rows.reduce((a, r) => a + r[`n${i}`], 0)
    const unit = m.op === 'count' ? L('건', '') : m.op === 'duration' ? L('시간', 'h') : m.column.unit || ''
    return { op: m.op, label: m.label || Q.titleFor(cat, { ...p, measures: [m], group: [] }), unit, kind: m.op === 'count' ? 'number' : m.op === 'duration' ? 'duration' : m.column.kind, counted, of: n,
      total: ['count', 'sum'].includes(m.op) && !p.currency ? addUp(rows.map((r) => r[`v${i}`]).filter((x) => x !== null)) : null }
  })
  const notes = []
  for (const [i, m] of p.measures.entries()) if (m.op !== 'count' && measures[i].counted < n) notes.push(m.op === 'duration' ? L(`${n}건 가운데 두 날짜가 모두 있는 ${measures[i].counted}건으로 셌어요.`, `Counted from the ${measures[i].counted} of ${n} rows that have both dates.`) : L(`${n}건 가운데 「${m.column.label}」이(가) 적힌 ${measures[i].counted}건으로 셌어요.`, `Counted from the ${measures[i].counted} of ${n} rows that have "${m.column.label}".`))
  if (p.currency) {
    const by = new Map(); for (const r of out) by.set(r.labels.at(-1), (by.get(r.labels.at(-1)) || 0) + r.n)
    if (by.size > 1) notes.push(L(`통화가 달라서 섞어 더하지 않았어요: ${[...by].map(([k, x]) => `${k} ${x}건`).join(' · ')}.`, `Different currencies are not added together: ${[...by].map(([k, x]) => `${k} ${x}`).join(', ')}.`))
  }
  if (base.limited) notes.push(L('내가 함께한 건만 셌어요.', 'Only cases you are part of are counted.'))
  if (out.length > p.limit) notes.push(L(`${out.length}개 가운데 ${p.limit}개만 보여요.`, `Showing ${p.limit} of ${out.length}.`))
  return { ...base, measures, groups: groups.map((g) => ({ label: g.column.label, table: g.table.label, column: g.column.id, ref: g.column.ref?.table || null, by: g.by || null, currency: g === p.currency })), rows: out.slice(0, p.limit), n, notes }
}

// ---------- saved by name ----------
export async function saved(user, { kind = null, key = null } = {}) {
  const list = await q(`select s.*, c.kind as conn_kind from pro_sor_queries s join pro_sor_connections c on c.id = s.connection_id and c.state = 'on' where s.tenant_id=$1 and ($2::text is null or (s.proc_kind=$2 and lower(s.proc_key)=lower($3))) order by s.created_at`, [T(), kind, key])
  const w = await AC.who(user), cats = new Map()
  const out = []
  for (const s of list) {
    if (!cats.has(s.connection_id)) { const conn = await DB.connection(s.connection_id); cats.set(s.connection_id, { conn, cat: await read(conn).catch(() => null) }) }
    const { conn, cat } = cats.get(s.connection_id)
    const at = { id: s.id, name: s.name, mine: s.created_by === user.id || w.admin }
    // (one that can't be looked at — its data out of reach, its plan no longer fitting — may be about anything: told to whoever made it, and administrators)
    if (!cat) { if (at.mine) out.push({ ...at, problem: L('자료에 연결하지 못했어요.', 'The data could not be reached.') }); continue }
    try { const p = Q.check(cat, s.plan), owns = await AC.owners(conn); if (Q.tablesOf(p).some((id) => AC.over(w, tableOf(cat, id), owns.get(id)).sees === 'none')) continue
      // (one this person could not run — it filters or groups by a column hidden from them — is not listed: its plan has the values in it)
      if (!at.mine) try { Q.compile(conn, cat, p, w, new Map(cat.tables.map((t) => [t.id, AC.over(w, t, owns.get(t.id))]))) } catch { continue }
      // (what somebody wrote to filter by may be a value of a case that isn't theirs)
      if (!at.mine && Q.tablesOf(p).some((id) => AC.over(w, tableOf(cat, id), owns.get(id)).sees === 'case') && p.where.some((x) => x.value !== undefined && !['choice', 'checkbox', 'date', 'datetime'].includes(x.column.kind))) continue
      out.push({ ...at, plan: s.plan, connection: conn.id, table: p.table.id, explain: Q.explain(cat, p) }) } catch (e) { if (e.status === 404 || !at.mine) continue; out.push({ ...at, problem: L('이 통계가 쓰던 칸이 바뀌거나 없어졌어요.', 'A column this statistic used has changed or is gone.') }) }
  }
  return out
}
export async function save(user, { name, plan, connection = null, kind = null, key = null }) {
  const conn = connection ? await DB.connection(connection) : await DB.home()
  if (!conn) throw AC.denied()
  const label = String(name || '').trim().slice(0, 60)
  if (!label) throw err(422, L('통계의 이름을 적어 주세요.', 'Give the statistic a name.'), 'name')
  await run(user, conn.id, plan) // (only what this person may see is kept)
  const p = Q.keep(Q.check(await read(conn), plan))
  const [r] = await q(`insert into pro_sor_queries (tenant_id, connection_id, name, plan, proc_kind, proc_key, created_by) values ($1,$2,$3,$4,$5,$6,$7) returning id`, [T(), conn.id, label, JSON.stringify(p), kind, key, user.id])
  return { id: r.id }
}
export async function forget(user, id) {
  const w = await AC.who(user)
  const r = await q('delete from pro_sor_queries where id::text=$1 and tenant_id=$2 and ($3 or created_by=$4) returning id', [String(id), T(), w.admin, user.id])
  if (!r.length) throw AC.denied()
  return { ok: true }
}
// what a table of these kinds is usually asked: proposed from the kind of each column only
export function usual(cat, t) {
  const out = [], cols = own(t).filter((c) => !c.sensitive), ref = cols.find((c) => c.ref && titleOf(tableOf(cat, c.ref.table)))
  for (const c of cols) if (isNumeric(c.kind)) { out.push({ table: t.id, measures: [{ op: 'sum', column: c.id }] }); if (ref) out.push({ table: t.id, measures: [{ op: 'sum', column: c.id }], group: [{ column: ref.id }] }) }
  if (ref) out.push({ table: t.id, measures: [{ op: 'count' }], group: [{ column: ref.id }] })
  for (const c of cols.filter((x) => x.kind === 'choice').slice(0, 2)) out.push({ table: t.id, measures: [{ op: 'count' }], group: [{ column: c.id }] })
  const day = cols.filter((c) => ['date', 'datetime'].includes(c.kind))
  if (day.length) out.push({ table: t.id, measures: [{ op: 'count' }], group: [{ column: day[0].id, by: 'month' }] })
  return out.slice(0, 6).map((plan) => ({ plan, title: Q.titleFor(cat, Q.check(cat, plan)) }))
}
