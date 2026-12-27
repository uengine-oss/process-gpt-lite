// The records of raising (sql/100 — pro_model_retry rows with job='raise', pro_model_consents). Every server reads and writes the same rows;
// nothing said, answered or made is kept in them.
//   asked → taken (its turn's own server has it) → choosing (the person is asked) → running (the higher model works) → done · failed · closed · stopped
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { pool, q } from '../supa.js'

export const OPEN = ['asked', 'taken', 'choosing', 'running']
const OPEN_SQL = `('asked','taken','choosing','running')`
export const TAKE_MS = 10_000
export const BEAT_MS = 20_000
export const STALE_MS = 90_000

// (the day turns at the install's midnight — the company's calendar, as the schedules')
export const DAY_TZ = process.env.PRO_TZ || 'Asia/Seoul'
export const dayOf = (at = new Date(), tz = DAY_TZ) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)
export function nextDay(at = new Date(), tz = DAY_TZ) {
  const today = dayOf(at, tz)
  // (an hour at a time to the first moment of another day, then a minute at a time: right across a clock change too)
  let t = at.getTime()
  while (dayOf(new Date(t + 3600_000), tz) === today) t += 3600_000
  t -= t % 60_000
  while (dayOf(new Date(t), tz) === today) t += 60_000
  return new Date(t).toISOString()
}

export async function usedToday(tenant, userId) {
  const [r] = await q(`select count(*)::int as n from pro_model_retry where tenant_id=$1 and user_id=$2 and job='raise' and counted and day=$3`, [tenant, String(userId), dayOf()])
  return r?.n || 0
}

// One raise of a target (a turn under way, or an answer): counted and written in one transaction, the person's others held out meanwhile —
// two servers cannot both pass the day's last one. → {row} · {busy: the open row} · {over: true}
export async function claim({ tenant = config.tenantId, userId, threadId, target, saidId = null, conv = null, from, to, note = '', choice = null, tools = null, limit, state = 'asked' }) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    await c.query('select pg_advisory_xact_lock(hashtextextended($1, 0))', [`raise:${tenant}:${userId}`])
    // (the run a turn was raised to is raised once more: that one is over, the turn goes on under the new record)
    const { rows: [open] } = await c.query(`select * from pro_model_retry where tenant_id=$1 and target=$2 and job='raise' and state in ${OPEN_SQL} for update`, [tenant, target])
    if (open && !(state === 'asked' && open.state === 'running' && open.to_rung === from)) { await c.query('rollback'); return { busy: open } }
    const { rows: [{ n }] } = await c.query(`select count(*)::int as n from pro_model_retry where tenant_id=$1 and user_id=$2 and job='raise' and counted and day=$3`, [tenant, String(userId), dayOf()])
    if (n >= limit) { await c.query('rollback'); return { over: true } }
    if (open) await c.query(`update pro_model_retry set state='done', reason='again' where tenant_id=$1 and run_id=$2`, [tenant, open.run_id])
    const { rows: [row] } = await c.query(`insert into pro_model_retry
        (tenant_id,user_id,run_id,job,state,thread_id,target,said_id,conv,from_rung,to_rung,note,choice,tools,counted,day,beat_at)
      values ($1,$2,$3,'raise',$4,$5,$6,$7,$8,$9,$10,$11,$12,$13::jsonb,true,$14,now()) on conflict do nothing returning *`,
    [tenant, String(userId), crypto.randomUUID(), state, threadId, target, saidId, conv, from, to, note || null, choice, tools ? JSON.stringify(tools) : null, dayOf()])
    if (!row) { await c.query('rollback'); const [now] = await q(`select * from pro_model_retry where tenant_id=$1 and target=$2 and job='raise' and state in ${OPEN_SQL}`, [tenant, target]); return { busy: now || {} } }
    await c.query('commit')
    return { row }
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}

// a step of one record, only from the states it may be in; → the row, or null when it is already elsewhere
export async function move(row, from, to, set = {}) {
  const cols = Object.keys(set).filter((k) => ['tools', 'choice', 'reason', 'note', 'counted', 'conv', 'said_id'].includes(k))
  const [r] = await q(`update pro_model_retry set state=$4, beat_at=now()${cols.map((k, i) => `, ${k}=$${i + 5}${k === 'tools' ? '::jsonb' : ''}`).join('')}
    where tenant_id=$1 and user_id=$2 and run_id=$3 and job='raise' and state = any($${cols.length + 5}) returning *`,
  [row.tenant_id, row.user_id, row.run_id, to, ...cols.map((k) => (k === 'tools' ? JSON.stringify(set[k]) : set[k])), from])
  return r || null
}
export const read = async (tenant, userId, id) => (await q(`select * from pro_model_retry where tenant_id=$1 and user_id=$2 and run_id=$3 and job='raise'`, [tenant, String(userId), String(id)]))[0] || null
export const asked = (targets) => q(`select * from pro_model_retry where job='raise' and state='asked' and target = any($1)`, [targets])
export const beat = (ids) => q(`update pro_model_retry set beat_at=now() where job='raise' and run_id = any($1) and state in ('taken','choosing','running')`, [ids])
export const setTools = (row, tools) => q(`update pro_model_retry set tools=$4::jsonb where tenant_id=$1 and user_id=$2 and run_id=$3 and job='raise' and state in ('taken','running')`, [row.tenant_id, row.user_id, row.run_id, JSON.stringify(tools)])
// (atomic: of several servers one gets each row)
export const takeStale = () => q(`update pro_model_retry set state='failed', reason='lost', note=null, counted = (counted and state='running')
  where job='raise' and state in ${OPEN_SQL} and beat_at < now() - make_interval(secs => $1) returning *`, [STALE_MS / 1000])

export async function consented(tenant, userId, threadId, provider) {
  return !!(await q(`select 1 from pro_model_consents where tenant_id=$1 and user_id=$2 and thread_id=$3 and provider=$4`, [tenant, String(userId), threadId, provider]))[0]
}
export const consent = (tenant, userId, threadId, provider) => q(`insert into pro_model_consents(tenant_id,user_id,thread_id,provider) values ($1,$2,$3,$4) on conflict do nothing`, [tenant, String(userId), threadId, provider])
// has the person who raised it said something more in the same conversation since. Another member's words, or words for another conversation of the
// room, do not count. A message is told its conversation when its turn starts, and one for this conversation waits behind this very turn: still
// untold after UNTOLD_MS, it is taken as this conversation's (elsewhere: its turn is known to go to another one — lib/turns.js behind)
export const UNTOLD_MS = 15_000
export const saidSince = async (row, conv, at, { untoldMs = UNTOLD_MS, elsewhere = false } = {}) => !!(await q(
  `select 1 from pro_messages where thread_id=$1 and role='user' and created_at > $2 and coalesce(content->'by'->>'id', $3) = $3
     and (content->>'conv' = $4 or (not $6 and content->>'conv' is null and created_at < now() - make_interval(secs => $5))) limit 1`,
  [row.thread_id, at, String(row.user_id), conv || row.conv || '', untoldMs / 1000, elsewhere]))[0]
