// Scheduled tasks on process-gpt's pg_cron. Each job calls back into this server
// through pg_net; the callback runs the stored prompt and posts into the thread.
// pg_cron runs in GMT here, so KST expressions are translated (hour field, and the
// day-of-week for hours that fall on the previous UTC day).
import { config } from '../config.js'
import { q } from './supa.js'

const KST = 9

function expand(field, max) {
  if (field === '*') return null
  const out = new Set()
  for (const part of field.split(',')) {
    const [range, stepS] = part.split('/')
    const step = Number(stepS || 1)
    let [a, b] = range === '*' ? [0, max] : range.split('-').map(Number)
    if (b === undefined) b = stepS ? max : a
    for (let v = a; v <= b; v += step) out.add(v)
  }
  return [...out].sort((x, y) => x - y)
}

function shiftDow(field, delta) {
  const days = expand(field, 6)
  if (!days) return '*'
  return [...new Set(days.map((d) => (d + delta + 7) % 7))].sort().join(',')
}

// Returns one or two GMT cron expressions equivalent to a KST expression.
export function kstToGmt(expr) {
  const [min, hour, dom, mon, dow] = expr.trim().split(/\s+/)
  const hours = expand(hour, 23) ?? [...Array(24).keys()]
  const same = [], prev = []
  for (const h of hours) (h - KST >= 0 ? same : prev).push(h - KST >= 0 ? h - KST : h - KST + 24)
  const exprs = []
  if (hour === '*') return [`${min} * ${dom} ${mon} ${dow}`]
  if (same.length) exprs.push(`${min} ${same.join(',')} ${dom} ${mon} ${dow}`)
  if (prev.length) {
    if (dom !== '*') exprs.push(`${min} ${prev.join(',')} ${dom} ${mon} ${dow}`) // rare; accept day-of-month drift
    else exprs.push(`${min} ${prev.join(',')} * ${mon} ${shiftDow(dow, -1)}`)
  }
  return exprs
}

// Whether a 5-field KST cron expression names the minute of `t`.
function matcher(expr) {
  const [mi, ho, dom, mon, dow] = expr.trim().split(/\s+/)
  const sets = [expand(mi, 59), expand(ho, 23), expand(dom, 31), expand(mon, 12), expand(dow, 6)]
  const ok = (set, v) => !set || set.includes(v)
  return (t) => {
    const k = new Date(t.getTime() + KST * 3600000) // wall clock in KST via UTC getters
    return ok(sets[0], k.getUTCMinutes()) && ok(sets[1], k.getUTCHours()) && ok(sets[2], k.getUTCDate()) &&
      ok(sets[3], k.getUTCMonth() + 1) && ok(sets[4], k.getUTCDay())
  }
}
export const dueAt = (expr, minute) => matcher(expr)(minute)

// Next fire time of a 5-field KST cron expression, as a Date — up to 400 days ahead (a yearly one, 「매년 10월 1일 9시」):
// a day whose date · month · weekday do not match is skipped whole, the rest minute by minute.
export function nextRun(expr, from = new Date()) {
  const match = matcher(expr)
  const [, , dom, mon, dow] = expr.trim().split(/\s+/)
  const days = [expand(dom, 31), expand(mon, 12), expand(dow, 6)]
  const ok = (set, v) => !set || set.includes(v)
  const t = new Date(Math.ceil((from.getTime() + 1) / 60000) * 60000)
  const end = t.getTime() + 400 * 86_400_000
  while (t.getTime() < end) {
    const k = new Date(t.getTime() + KST * 3600000)
    if (!(ok(days[0], k.getUTCDate()) && ok(days[1], k.getUTCMonth() + 1) && ok(days[2], k.getUTCDay()))) {
      t.setTime(Date.UTC(k.getUTCFullYear(), k.getUTCMonth(), k.getUTCDate() + 1) - KST * 3600000)
      continue
    }
    if (match(t)) return t
    t.setTime(t.getTime() + 60000)
  }
  return null
}

// PRO_CRON_MODE=server: this process is the clock. A managed database outside the cluster cannot
// call back to the Service address, so pg_cron is not used; the server is one replica, so a
// minute fires once. A tick that comes late fires the minutes it missed.
export async function dueSchedules(minute) {
  return (await q('select id, cron from pro_schedules where not coalesce(paused, false)'))
    .filter((s) => { try { return dueAt(s.cron, minute) } catch { return false } }).map((s) => s.id)
}
export function startScheduleTicker(fire) {
  if (config.cronMode !== 'server') return
  let last = Math.floor(Date.now() / 60000) * 60000
  setInterval(async () => {
    const now = Math.floor(Date.now() / 60000) * 60000
    for (let m = last + 60000; m <= now; m += 60000) {
      try { for (const id of await dueSchedules(new Date(m))) fire(id) } catch (e) { console.warn('[cron] tick', e.message) }
    }
    last = now
  }, 15000)
}

// the KST minute `minutes` from now as a cron expression: "3분 뒤" has no repeating form. It would match
// again a year later, so such a schedule is `once`: it pauses after its run (lib/missions.js).
export function cronAfter(minutes, from = new Date()) {
  const kst = new Date(Math.ceil((from.getTime() + Math.max(1, Number(minutes) || 0) * 60000) / 60000) * 60000 + 9 * 3600000)
  return `${kst.getUTCMinutes()} ${kst.getUTCHours()} ${kst.getUTCDate()} ${kst.getUTCMonth() + 1} *`
}

export async function createSchedule({ userId, name, cron, prompt, threadId, notify = 'on_change', once = false }) {
  const [s] = await q(
    `insert into pro_schedules(user_id,name,cron,prompt,thread_id,notify,state,tenant_id) values ($1,$2,$3,$4,$5,$6,$7,$8) returning *`,
    // the tenant the request is in: the minute ticker has no request to tell it (sql/022)
    [userId, name, cron, prompt, threadId, notify, once ? { once: true } : {}, config.tenantId])
  // (the minute ticker needs no pg_cron job; the map's timer event is made all the same)
  if (config.cronMode === 'server') { ontoTimer(s.id); return s }
  const names = await cronJobs(s.id, cron)
  await q('update pro_schedules set job_name=$2 where id=$1', [s.id, names.join(',')])
  ontoTimer(s.id)
  return { ...s, job_name: names.join(',') }
}
async function cronJobs(id, cron, query = q) {
  const jobBase = `pro_${id.slice(0, 8)}`
  const url = `${config.cronCallbackBase}/api/cron/fire`
  const body = JSON.stringify({ id, secret: config.cronSecret })
  const names = []
  for (const [i, gmt] of kstToGmt(cron).entries()) {
    const job = `${jobBase}_${i}`
    await query(`select cron.schedule($1, $2, $3)`, [job, gmt,
      `select net.http_post(url := '${url}', body := '${body}'::jsonb, headers := '{"Content-Type":"application/json"}'::jsonb)`])
    names.push(job)
  }
  return names
}

// Another time for a task that stays the same task (lib/teamJobs — a subscriber's request its provider accepted): only while it is still at
// `from`, so two answers at once leave one. cron.schedule under a name already there replaces that job; a job no longer needed goes.
// `query`: the caller's transaction — the row, its pg_cron jobs and the caller's own answer change together or not at all.
// → the row, or null (changed or deleted meanwhile)
export async function changeCron(userId, id, cron, from, query = q) {
  const [s] = await query('update pro_schedules set cron=$3 where id=$1 and user_id=$2 and cron=$4 returning *', [id, userId, cron, from])
  if (!s) return null
  if (config.cronMode !== 'server') {
    const names = await cronJobs(s.id, cron, query)
    // (only a job that is there: unscheduling a missing one is an error, and an error ends the transaction)
    const old = (s.job_name || '').split(',').filter((x) => x && !names.includes(x))
    if (old.length) await query('select cron.unschedule(jobname) from cron.job where jobname = any($1::text[])', [old])
    await query('update pro_schedules set job_name=$2 where id=$1', [s.id, names.join(',')])
  }
  ontoTimer(s.id)
  return s
}

export async function deleteSchedule(userId, id) {
  const [s] = await q('select * from pro_schedules where id=$1 and user_id=$2', [id, userId])
  if (!s) return
  for (const job of (s.job_name || '').split(',').filter(Boolean)) await q('select cron.unschedule($1)', [job]).catch(() => {})
  await q('delete from pro_schedules where id=$1', [id])
  ontoTimer(id)
}

// the company's process map keeps every schedule as a timer event (lib/ontology/timers.js) — the graph is the record
// (unref: the server keeps running anyway; a script or a test that made a schedule is not held open by it)
export function ontoTimer(id) {
  setTimeout(() => import('./ontology/timers.js').then((m) => m.syncSchedule(id)).catch((e) => console.warn('[ontology] timer', e.message)), 1500).unref?.()
}

export const listSchedules = async (userId) =>
  (await q(`select s.*, t.kind as thread_kind, t.title as thread_title,
            (select row_to_json(r) from pro_mission_runs r where r.schedule_id=s.id order by r.started_at desc limit 1) as last_run_info
     from pro_schedules s left join pro_threads t on t.id = s.thread_id where s.user_id=$1 order by s.created_at desc`, [userId]))
    .map((s) => ({ ...s, next_run: s.paused ? null : nextRun(s.cron) }))
