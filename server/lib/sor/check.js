// 회사 자료 — 변경 기록으로 만든 지난날의 표를 그날 뜬 사본과 날마다 견준다(change restore-from-change-log).
//   look(conn)      어제(한 벌 앞)의 표와 이레 안에서 가장 오래된 표를 만들어 그날의 사본과 한 칸씩 견준다. 새 하루 사본마다 한 번, 서버 하나가 한다
//   lookBase(conn)  기준 사본을 새로 뜨기 앞에, 지금 있는 것을 기록으로 만든 그날의 표와 견준다
//   state(conn)     하루 사본을 멈춰도 되는지. 멈추는 것은 설정(PRO_SOR_DAILY_STOP)이 켜져 있고 이것도 된다고 할 때뿐이다
// 결과에는 테이블 · 행 수 · 다른 칸의 수만 남고 값은 남지 않는다. 회사마다 하루에 쓰는 시간과 한 번에 읽는 행에 한도가 있고, 넘으면 「늦음」으로 적고 다음 날 이어서 본다.
import { withTenant } from '../tenant.js'
import { notifyUser } from '../notify.js'
import { L } from './say.js'
import * as DB from './db.js'
import * as PA from './past.js'
import * as BA from './base.js'
import { quoted } from './types.js'
import { q } from '../supa.js'

export const LIMIT = { seconds: () => Number(process.env.PRO_SOR_CHECK_SECONDS || 60), statementMs: 10_000, rows: 500_000, old: 9 }
export const NEED = { days: 14, base: 8, looked: 15 }
const KEPT_DAYS = 400 // (how far back a day can be made: the marks, and what was found)
const DAY = 86400_000
// which share of a big table: the one after the share that was looked at last, of the same number of shares (a table that changes on weekdays only comes to all of them)
async function share(c, conn, kind, table, rows) {
  const of = Math.max(1, Math.ceil(rows / LIMIT.rows))
  if (of === 1) return null
  const { rows: [r] } = await c.query(`select part from ${quoted(DB.sysOf(conn))}.checks where table_id = $1 and kind = $2 and slices = $3 and result <> 'late' order by at desc limit 1`, [table, kind, of])
  return { of, n: r ? (r.part + 1) % of : 0 }
}
// (how many rows a share has is not something the planner can tell: it takes them for a few hundred and goes through the log once for each of them)
const quiet = (c) => c.query(`set local max_parallel_workers_per_gather = 0; set local work_mem = '32MB'; set local enable_nestloop = off`)
async function note(conn, r) {
  await DB.tx(conn, { role: 'own' }, (c) => c.query(`insert into ${quoted(DB.sysOf(conn))}.checks (kind, mark_id, table_id, label, result, why, rows, wrong, detail, slices, ms, part) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)`,
    [r.kind, r.mark, r.table, r.label, r.result, r.why || null, r.rows ?? null, r.wrong ?? null, r.detail ? JSON.stringify(r.detail) : null, r.slices || 1, Math.round(r.ms || 0), r.part || 0]))
  return r
}
// one table of one day, in a transaction of its own: the tables are not held together, and a slow one takes nothing from the rest
async function one(conn, { kind, markId, table, label, until, rows, against }) {
  const t0 = Date.now(), out = { kind, mark: markId, table, label }, left = until - t0
  if (left < 500) return note(conn, { ...out, result: 'late', why: 'time' })
  try {
    Object.assign(out, await DB.tx(conn, { role: 'own', readOnly: kind !== 'base', snapshot: true, statementMs: Math.min(LIMIT.statementMs, left) }, async (c) => {
      await quiet(c)
      const slice = await share(c, conn, kind, table, rows), [m] = await PA.marks(c, conn, 'id = $1', [markId]), t = m.shape.find((x) => x.id === table), w = t ? await PA.way(c, conn, m, t) : { why: 'structure' }
      if (!w.from) return { result: 'unreachable', why: w.why }
      const rel = await against(c, slice)
      if (!rel) return { result: 'late', why: 'gone' } // (the set was taken away meanwhile)
      const r = await PA.compare(c, t, PA.rowsSql(conn, m, t, w, { slice }), rel, { slice })
      return { result: r.wrong ? 'different' : 'same', ...r, slices: slice?.of || 1, part: slice?.n || 0 }
    }))
  } catch (e) {
    const slow = ['57014', '55P03', '53100'].includes(e.code) || e.late
    if (!slow && kind !== 'base') throw e
    if (!slow) console.warn('[company data] the kept set could not be read', conn.id, table, e.message) // (a new one is taken after this)
    Object.assign(out, { result: 'late', why: !slow ? 'broken' : e.code === '55P03' ? 'busy' : 'time' })
  }
  return note(conn, { ...out, ms: Date.now() - t0 })
}
const each = async (list, fn) => { const out = []; for (const x of list) out.push(await fn(x)); return out }

export async function look(conn, { seconds = LIMIT.seconds(), now = false } = {}) {
  const sys = quoted(DB.sysOf(conn))
  const job = await DB.tx(conn, { role: 'own' }, async (c) => {
    const { rows: sets } = await c.query(`select m.id, m.at from ${sys}.marks m where exists (select 1 from ${sys}.backups b where b.change_id = m.id and b.kind = 'daily') and m.at > now() - make_interval(days => $1) order by m.at desc`, [LIMIT.old])
    if (!sets.length) return null
    // (a server that died in the middle: another takes it up an hour later)
    const { rows: [got] } = await c.query(`update ${sys}.marks set looked_at = clock_timestamp() where id = $1 and ($2 or looked_at is null or (looked_done is null and looked_at < now() - interval '1 hour')) returning id`, [sets[0].id, now])
    if (!got) return null
    const picks = [...new Map([[(sets[1] || sets[0]).id, 'day'], [sets.at(-1).id, 'week']].reverse())] // (one set only: it is the day's)
    const { rows } = await c.query(`select b.change_id as mark, b.table_id, b.copy, b.rows::float8 as rows, b.structure->>'label' as label, (select max(k.at) from ${sys}.checks k where k.table_id = b.table_id and k.result <> 'late' and k.kind <> 'base') as seen from ${sys}.backups b where b.kind = 'daily' and b.change_id = any($1::uuid[])`, [picks.map(([id]) => id)])
    return { mark: got.id, list: rows.map((r) => ({ ...r, kind: new Map(picks).get(r.mark) })).sort((a, b) => new Date(a.seen || 0) - new Date(b.seen || 0) || (a.kind < b.kind ? -1 : 1)) }
  })
  if (!job) return null
  const until = Date.now() + seconds * 1000
  const out = await each(job.list, (x) => one(conn, { kind: x.kind, markId: x.mark, table: x.table_id, label: x.label || x.table_id, until, rows: x.rows,
    against: async (c) => ((await c.query('select to_regclass($1) as r', [`${sys}.${quoted(x.copy)}`])).rows[0].r ? `${sys}.${quoted(x.copy)}` : null) }))
  await DB.tx(conn, { role: 'own' }, (c) => c.query(`update ${sys}.marks set looked_done = clock_timestamp() where id = $1`, [job.mark]))
  await tell(conn, job.mark, out)
  return out
}
// (once a week, and most of it is reading the set back: five times a day's share)
export async function lookBase(conn, { seconds = LIMIT.seconds() * 5 } = {}) {
  const b = await DB.tx(conn, { role: 'own', readOnly: true }, (c) => BA.latest(c, conn))
  if (!b || b.stale) return null
  const until = Date.now() + seconds * 1000, shape = (await DB.tx(conn, { role: 'own', readOnly: true }, (c) => PA.marks(c, conn, 'id = $1', [b.mark_id])))[0].shape
  const out = await each(b.parts, (p) => one(conn, { kind: 'base', markId: b.mark_id, table: p.table, label: shape.find((x) => x.id === p.table)?.label || p.table, until, rows: p.rows,
    against: async (c, slice) => (await BA.load(c, conn, b, { ids: [p.table], slice, until })).tables.get(p.table)?.rel }))
  await tell(conn, b.id, out)
  return out
}
async function tell(conn, key, out) {
  const bad = out.filter((x) => x.result === 'different')
  if (!bad.length) return
  console.warn('[company data] made from the log and the kept copy differ', conn.id, bad.map((x) => ({ table: x.table, kind: x.kind, wrong: x.wrong })))
  const names = [...new Set(bad.map((x) => x.label))], admins = await q(`select u.id::text as id from users u where u.tenant_id = $1 and (u.is_admin or exists (select 1 from tenants t where t.id = $1 and t.owner::text = u.id::text))`, [conn.tenant_id])
  for (const a of admins) await notifyUser(a.id, { type: 'company_data', level: 'normal', title: L('변경 기록으로 만든 표가 사본과 달라요', 'A table made from the log differs from its copy'), url: `/data?tab=changes&look=${key}`,
    text: L(`${names.slice(0, 3).join(', ')}${names.length > 3 ? ` 외 ${names.length - 3}개` : ''}. 지금 자료와 되돌리기는 그대로예요. 하루 사본도 계속 떠요.`, `${names.slice(0, 3).join(', ')}${names.length > 3 ? ` and ${names.length - 3} more` : ''}. Your data and undo are not affected, and daily copies go on.`) }, { once: true }).catch((e) => console.warn('[company data] notice', e.message))
}

// may the daily copies stop: since the last time something differed or could not be made there were 14 days of looking, and every table there is now was looked at
// whole (each share of it), and against a kept set within the last 15 days — a day a week back or more (turn: it is looked at when it is that old), and one week may
// be missed — and there is a kept set of the last eight days. How many daily sets are left does not matter: a big company has two
export async function state(conn) {
  const sys = quoted(DB.sysOf(conn))
  return DB.tx(conn, { role: 'own', readOnly: true }, async (c) => {
    const { rows: [r] } = await c.query(`with last as (select max(at) as at from ${sys}.checks where result in ('different', 'unreachable')), since as (select k.* from ${sys}.checks k, last where k.result = 'same' and (last.at is null or (k.at at time zone 'UTC')::date > (last.at at time zone 'UTC')::date))
      select (select max(at) from ${sys}.checks where kind <> 'past') as last, (select count(distinct (at at time zone 'UTC')::date)::int from since where kind <> 'base') as days, 
        (select coalesce(json_agg(json_build_object('id', x->>'id', 'label', x->>'label')), '[]') from (select shape from ${sys}.marks order by at desc limit 1) m cross join lateral jsonb_array_elements(m.shape) x
           where not coalesce((select count(distinct k.part) >= max(k.slices) from since k where k.table_id = x->>'id' and k.kind <> 'base'
               and k.slices = (select l.slices from since l where l.table_id = x->>'id' and l.kind <> 'base' order by l.at desc limit 1)), false)
             or not exists (select 1 from since k where k.table_id = x->>'id' and k.kind = 'base' and k.at > now() - make_interval(days => $1))) as unseen`, [NEED.looked])
    // (what is not so now: the last word on each table)
    const { rows: now } = await c.query(`select distinct on (table_id) table_id, label, result, why, at, wrong::int as wrong from ${sys}.checks where at > now() - interval '30 days' and result <> 'late' and kind <> 'past' order by table_id, at::date desc, (result = 'same'), at desc`)
    const bad = now.filter((x) => x.result !== 'same'), b = await BA.latest(c, conn), fresh = !!b && !b.stale && Date.now() - new Date(b.at).getTime() < NEED.base * DAY
    const { rows: [k] } = await c.query(`select count(distinct change_id) filter (where kind = 'daily')::int as sets, coalesce(sum(bytes) filter (where kind = 'daily'), 0)::text as bytes from ${sys}.backups`)
    const ok = r.days >= NEED.days && !r.unseen.length && fresh
    return { ok, days: r.days, need: NEED.days, last: r.last, unseen: r.unseen, different: bad.filter((x) => x.result === 'different'), unreachable: bad.filter((x) => x.result === 'unreachable'), base: b ? { at: b.at, rows: Number(b.rows), bytes: Number(b.bytes), fresh } : null,
      copies: { sets: k.sets, bytes: Number(k.bytes), stopped: ok && stop() } }
  })
}
export const stop = () => process.env.PRO_SOR_DAILY_STOP === '1'
export const copies = async (conn) => !(stop() && (await state(conn)).ok)

// after the day's set: what takes long, apart from the steps waiting for their turn (outbox.js). A set that could not be taken is tried again a day later
export async function turn(conn) {
  return withTenant(conn.tenant_id, async () => {
    const sys = quoted(DB.sysOf(conn))
    await look(conn)
    await BA.dropStale(conn)
    await DB.tx(conn, { role: 'own' }, (c) => c.query(`delete from ${sys}.checks where at < now() - interval '${KEPT_DAYS} days'; delete from ${sys}.marks m where m.at < now() - interval '${KEPT_DAYS} days' and not exists (select 1 from ${sys}.bases b where b.mark_id = m.id)`))
    const { rows: [r] } = await DB.tx(conn, { role: 'own', readOnly: true }, (c) => c.query(`select (select max(at) from ${sys}.bases) as at, (select max(at) from ${sys}.checks where kind = 'base' and table_id = '') as failed, exists (select 1 from ${sys}.marks) as any`))
    if (!r.any || (r.at && Date.now() - new Date(r.at).getTime() < BA.KEEP.days * DAY) || (r.failed && Date.now() - new Date(r.failed).getTime() < 20 * 3600_000)) return
    // (one server: the others find it claimed)
    if (r.at) {
      const { rows } = await DB.tx(conn, { role: 'own' }, (c) => c.query(`update ${sys}.bases set looked_at = clock_timestamp() where looked_at is null or looked_at < now() - interval '1 hour' returning id`))
      if (!rows.length) return
      await lookBase(conn).catch((e) => console.warn('[company data] kept set', conn.id, e.message))
    }
    try { await BA.take(conn); await BA.dropStale(conn); await BA.sweep(conn) } catch (e) {
      await note(conn, { kind: 'base', mark: null, table: '', label: '', result: 'late', why: e.late || 'failed' })
      if (!e.late) throw e
    }
  })
}
