// 회사 자료 — 사람이 고친 값(change data-ask-anywhere, design D12). 값은 단계의 산출물에 그대로 두고, 고치거나 지우거나 뺀 것만 집의 보조 테이블
// (_sys.grown_values)에 둔다. 열쇠는 표가 아니라 건 · 단계 · 칸이라, 어느 표 · 통계 · 물음에서 보아도 같은 값이다.
//   fixed    사람이 고친 값                    erased   사람을 알아볼 수 있어 지운 값(그 뒤에 끝난 단계의 새 값은 받는다)
//   out      행을 통째로 지워 뺀 값(다시 넣기 전까지)   row_out  그 표에서 뺀 행(view_id: 표의 정의)
// 여럿이면 erased → out → fixed → 원본의 차례로 본다. 원본에 겹치는 곳은 overlay 하나뿐이고 모든 묻는 길(coverage.js)이 그것을 쓴다.
// 쓰기는 자료 계정이 정해진 함수(grown_put · grown_drop)로만 한다. 바뀐 것은 다른 테이블처럼 변경 기록에 남는다(provision.js trackSql).
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { q } from '../supa.js'
import { L } from './say.js'
import * as DB from './db.js'
import * as BA from './base.js'
import { VALUES } from './provision.js'
import { err, quoted, same } from './types.js'

const time = (d) => (d ? new Date(d).getTime() : 0)
export const print = (v) => (v === null || v === undefined ? '' : crypto.createHash('md5').update(String(v)).digest('hex'))
export const keyOf = (x) => `${String(x.proc).toLowerCase()} ${x.step} ${x.key}`
const at = (conn) => `${quoted(DB.sysOf(conn))}.grown_values`
const SELECT = 'id::text as id, state, view_id, proc, step, key, case_id, value, src_fp, src_at, by_id::text as by_id, by_name, updated_at'

// a home made before there was such a table has no corrected value: nothing to put over the steps' (the daily turn brings it up — provision.js upgrade)
const without = (e) => { if (e.code === '42P01') return []; throw e }
// what people said of some fields → [line]. fields: [{proc, step, key}]; cases: only of these
export async function lines(conn, fields, { cases = null, c = null } = {}) {
  if (!conn || !fields.length) return []
  const run = (x) => x.query(`select ${SELECT} from ${at(conn)} g where g.origin = 'person' and g.state <> 'row_out' and exists (select 1 from unnest($1::text[], $2::text[], $3::text[]) f(p, s, k) where lower(g.proc) = lower(f.p) and g.step = f.s and g.key = f.k) and ($4::text[] is null or g.case_id = any($4))`,
    [fields.map((f) => f.proc), fields.map((f) => f.step), fields.map((f) => f.key), cases]).then((r) => r.rows)
  return c ? run(c) : DB.tx(conn, { readOnly: true }, run).catch(without)
}
export const rowsOut = (conn, view) => DB.tx(conn, { readOnly: true }, (c) => c.query(`select ${SELECT} from ${at(conn)} where origin = 'person' and state = 'row_out' and view_id = $1 order by updated_at desc`, [view])).then((r) => r.rows).catch(without)

// one value as it stands with what people said of it. now: {st, v, at} — what the step says; mine: its lines; open: may this person know what was corrected
//   → null: the step's own | {st, v, fixed, two}
export function over(now, mine, { open = true } = {}) {
  const by = (s) => mine.find((x) => x.state === s), gone = by('erased'), out = by('out'), fixed = by('fixed')
  if (gone && !(time(now?.at) > time(gone.src_at))) return { st: 'out', v: null, erased: true }
  if (out) return { st: 'out', v: null }
  if (!fixed || !open) return null
  const two = time(now?.at) > time(fixed.src_at) && now.st === 'ok' && !same(now.v, fixed.value) && print(now.v) !== fixed.src_fp
  return { st: 'ok', v: fixed.value, fixed: true, id: fixed.id, two, ...(two ? { step: now.v } : {}) }
}
// for the fields of a question: Map(case → [line]) of each
export async function said(conn, fields, cases = null) {
  const out = new Map(fields.map((f) => [keyOf(f), new Map()]))
  for (const l of await lines(conn, fields, { cases })) { const m = out.get(keyOf(l)); if (!m.has(l.case_id)) m.set(l.case_id, []); m.get(l.case_id).push(l) }
  return out
}

// ---------- writing ----------
export const put = async (c, conn, x) => (await c.query(`select ${quoted(DB.sysOf(conn))}.grown_put($1::jsonb) as id`, [JSON.stringify(x)])).rows[0].id
export const drop = async (c, conn, ids) => (ids.length ? (await c.query(`select ${quoted(DB.sysOf(conn))}.grown_drop($1::uuid[]) as n`, [ids])).rows[0].n : 0)
// the home is not moved while something is written in it (outside.js connect takes the other side of this lock), and it still is the home
export async function hold(c, conn) {
  await c.query('select pg_advisory_xact_lock_shared(hashtextextended($1, 0))', [`sor-grown:${conn.schema_name}`])
  if ((await DB.home())?.id !== conn.id) throw err(409, L('회사 자료를 두는 데이터베이스가 바뀌었어요. 다시 열어 주세요.', "The company's database has changed. Open this again."), 'changed')
}
export const act = (user, more = {}) => ({ via: 'hand', actor: user.id, name: user.name, ...more })
export const write = (user, conn, fn, more) => DB.patient(() => DB.tx(conn, { act: act(user, more) }, async (c) => { await hold(c, conn); return fn(c) }))
// is there anything a move of the home would lose (outside.js)
export const any = (conn, c = null) => { const run = (x) => x.query(`select exists (select 1 from ${at(conn)} where origin = 'person') or exists (select 1 from ${quoted(DB.sysOf(conn))}.log where table_id = $1) as yes`, [VALUES]).then((r) => r.rows[0].yes); return c ? run(c) : DB.tx(conn, { role: 'own', readOnly: true }, run).catch((e) => { if (e.code === '42P01') return false; throw e }) }

// what happened to one value, the last first → [{seq, at, op, state, from, to, who, erased}]
export async function history(conn, x) {
  const sys = quoted(DB.sysOf(conn))
  return DB.tx(conn, { role: 'own', readOnly: true }, async (c) => (await c.query(`with mine as (select distinct l.row_id from ${sys}.log l where l.table_id = $1 and l.op in ('I', 'D') and coalesce(l.new, l.old)->>'case_id' = $2 and lower(coalesce(l.new, l.old)->>'proc') = lower($3) and coalesce(l.new, l.old)->>'step' = $4 and coalesce(l.new, l.old)->>'key' = $5)
      select l.seq::text as seq, l.at, l.op, l.row_id::text as id, l.old, l.new, a.actor::text as actor, a.actor_name, (select coalesce(i.new, i.old)->>'state' from ${sys}.log i where i.table_id = $1 and i.row_id = l.row_id and i.op in ('I', 'D') limit 1) as state
      from ${sys}.log l left join ${sys}.acts a on a.id = l.act where l.table_id = $1 and l.row_id in (select row_id from mine) order by l.seq desc limit 100`, [VALUES, x.case_id, x.proc, x.step, x.key])).rows)
    .then((rows) => rows.map((r) => ({ seq: r.seq, at: r.at, op: r.op.trim(), id: r.id, state: r.state, actor: r.actor, name: r.actor_name, old: r.old, from: r.old?.value ?? null, to: r.new?.value ?? null, blank: !(r.old && 'value' in r.old) && !(r.new && 'value' in r.new) })))
}

// ---------- a person's data erased ----------
// the corrected value, what the log and the kept copies have of it, and the last kept set (as rows.js erase). That it happened stays.
export async function erase(user, conn, x) {
  const sys = quoted(DB.sysOf(conn))
  let base = []
  const copies = await DB.patient(() => DB.tx(conn, { role: 'own', act: act(user, { via: 'erase' }), statementMs: 60_000, lockMs: 5000 }, async (c) => {
    await hold(c, conn)
    await c.query(`lock table ${sys}.erased in row exclusive mode`)
    const { rows } = await c.query(`select id::text as id from ${sys}.grown_values where origin = 'person' and state = 'fixed' and lower(proc) = lower($1) and step = $2 and key = $3 and case_id = $4`, [x.proc, x.step, x.key, x.case_id])
    await drop(c, conn, rows.map((r) => r.id))
    await put(c, conn, { state: 'erased', proc: x.proc, step: x.step, key: x.key, case: x.case_id, value: null, by: user.id, name: user.name })
    const n = await blank(c, conn, x)
    base = await BA.forget(c, conn)
    return n
  }))
  await BA.discard(base).catch((e) => console.warn('[company data] erased kept set', e.message))
  await unread([x.case_id])
  return { copies }
}
// (x: one value, or every one of a case) the values taken out of the log and of the copies there are; the lines stay
async function blank(c, conn, { proc = null, step = null, key = null, case_id }) {
  const sys = quoted(DB.sysOf(conn)), one = (o) => `(${o}->>'case_id') = $2 and ($3::text is null or (lower(${o}->>'proc') = lower($3) and ${o}->>'step' = $4 and ${o}->>'key' = $5))`, p = [VALUES, case_id, proc, step, key]
  await c.query(`with mine as (select distinct row_id from ${sys}.log where table_id = $1 and op in ('I', 'D') and ${one('coalesce(new, old)')}) update ${sys}.log set old = old - 'value' - 'src_fp', new = new - 'value' - 'src_fp' where table_id = $1 and row_id in (select row_id from mine)`, p)
  const { rows } = await c.query(`select copy from ${sys}.backups where table_id = $1`, [VALUES])
  for (const r of rows) await c.query(`update ${sys}.${quoted(r.copy)} set value = null, src_fp = null where case_id = $1 and ($2::text is null or (lower(proc) = lower($2) and step = $3 and key = $4))`, [case_id, proc, step, key])
  return rows.length
}
// what was read of these cases for a question is let go of, and a reading that is on its way starts over before it keeps anything (reading.js)
export const unread = (cases) => q(`update pro_sor_questions set read_values = null, read_result = null, read_how = case when read_state = 'run' then read_how || '{"stale":true}' else read_how end where tenant_id = $1 and (read_values ?| $2::text[] or read_state = 'run')`, [config.tenantId, cases]).catch((e) => { if (e.code !== '42703') throw e })
// the cases that are gone for good (not only thrown away): their corrected values go too, within a day (outbox.js days)
export async function sweep(conn) {
  const ids = await DB.tx(conn, { readOnly: true }, (c) => c.query(`select distinct case_id from ${at(conn)}`)).then((r) => r.rows.map((x) => x.case_id)).catch(without)
  // (the rows taken out of a gathered table go with it, 30 days after it was put away)
  const views = (await DB.tx(conn, { readOnly: true }, (c) => c.query(`select distinct view_id from ${at(conn)} where state = 'row_out'`))).rows.map((r) => r.view_id), dead = views.length ? (await q('select k.id from unnest($1::text[]) k(id) where not exists (select 1 from pro_sor_queries s where s.id::text = k.id)', [views])).map((r) => r.id) : []
  if (dead.length) await DB.tx(conn, { act: { via: 'hand' } }, async (c) => drop(c, conn, (await c.query(`select id::text as id from ${at(conn)} where state = 'row_out' and view_id = any($1)`, [dead])).rows.map((r) => r.id)))
  if (!ids.length) return 0
  const gone = (await q(`select k.id from unnest($2::text[]) k(id) where not exists (select 1 from bpm_proc_inst i where i.tenant_id = $1 and i.proc_inst_id = k.id) and not exists (select 1 from pro_po_cases p where p.tenant_id = $1 and p.id::text = k.id)`, [conn.tenant_id, ids])).map((r) => r.id)
  if (!gone.length) return 0
  let base = []
  await DB.patient(() => DB.tx(conn, { role: 'own', act: { via: 'erase' }, statementMs: 60_000, lockMs: 5000 }, async (c) => {
    await c.query(`lock table ${quoted(DB.sysOf(conn))}.erased in row exclusive mode`)
    await c.query(`delete from ${at(conn)} where case_id = any($1)`, [gone])
    for (const id of gone) await blank(c, conn, { case_id: id })
    base = await BA.forget(c, conn)
  }))
  await BA.discard(base).catch((e) => console.warn('[company data] erased kept set', e.message))
  return gone.length
}
