import { config } from '../../config.js'
import { pool } from '../supa.js'
import { emit } from '../bus.js'
import { validTz, DEFAULT_TZ } from '../calendarEvent.js'
import { slotsFor, isOver } from './remind.js'
import { tripRules, tripSlots } from './trip.js'
import { agendaSkill } from './read.js'

// Compare whole lists (including pre-existing notes, undo and member changes). Only changes cross the wire.
// One short transaction per tenant: a failed projection leaves both the old version and its queue intact.
export async function syncMilestones(now = new Date()) {
  const tenant = config.tenantId
  const tz = validTz(process.env.PRO_TZ) || DEFAULT_TZ
  const rules = tripRules(await agendaSkill())
  const c = await pool.connect()
  const run = (sql, args) => c.query(sql, args).then(r => r.rows)
  const refresh = new Set()
  try {
    await run('begin')
    const [{ locked }] = await run('select pg_try_advisory_xact_lock(hashtext($1)) as locked', ['milestones:' + tenant])
    if (locked) {
      const changes = await run(`with live as (select source,people from pro_current_milestones where tenant_id=$1),
        old as (select * from pro_agenda_items where tenant_id=$1 and source_kind='project')
        select l.source,l.people,o.id,o.version,o.tz,o.source as previous,o.participants,
               (o.source is distinct from l.source) as edited
        from live l full join old o on l.source->>'project'=o.source->>'project' and l.source->>'milestone'=o.source->>'milestone'
        where (l.source is null and o.status <> 'cancelled') or
          (l.source is not null and (o.source is distinct from l.source or o.participants is distinct from l.people
            or o.status='cancelled' or o.tz<>$2))`, [tenant, tz])
      for (const change of changes) {
        await project(run, change, { tenant, tz, now, rules })
        for (const uid of [...change.people || [], ...change.participants || []]) refresh.add(uid)
      }
    }
    await run('commit')
  } catch (e) {
    await run('rollback').catch(() => {})
    throw e
  } finally { c.release() }
  for (const uid of refresh) emit(uid, 'agenda', {})
}

async function project(run, { id, version, tz: oldZone, source, people, previous, edited }, { tenant, tz, now, rules }) {
  if (id) {
    // Retain due work for unchanged recipients even if a member leaves at the exact tick.
    if (source && oldZone === tz && previous.date === source.date && previous.end === source.end && previous.type === source.type) {
      await run(`update pro_agenda_reminders set version=version+1 where tenant_id=$1 and item_id=$2 and version=$3
        and user_id=any($4::uuid[]) and sent_at is null and cancelled_at is null`, [tenant,id,version,people])
    }
    await run(`update pro_agenda_reminders set cancelled_at=now(),outcome='changed'
      where tenant_id=$1 and item_id=$2 and version=$3 and sent_at is null and cancelled_at is null`, [tenant,id,version])
    if (!source) {
      await run("update pro_agenda_items set status='cancelled',version=version+1,updated_at=now() where tenant_id=$1 and id=$2", [tenant,id])
      return
    }
  }
  const date = source.type === 'due' && source.end || source.date
  const [item] = await run(`insert into pro_agenda_items as i(tenant_id,source_kind,source,title,all_day_date,tz,participants)
    values ($1,'project',$2,$3,$4,$5,$6)
    on conflict (tenant_id,(source->>'project'),(source->>'milestone')) where source_kind='project'
    do update set source=excluded.source,title=excluded.title,all_day_date=excluded.all_day_date,tz=excluded.tz,
      participants=excluded.participants,status='changed',version=i.version+1,updated_at=now()
    returning id,version,dismissed_by`, [tenant,source,source.title,date,tz,people])
  const plan = { date, allDay: true, tz, kind: 'project', source }
  const trip = source.type === 'trip' && rules.on !== false
  if (!trip && id) await run('delete from pro_agenda_trips where tenant_id=$1 and item_id=$2', [tenant,id])
  if (Date.parse(date) + 2 * 86400000 < new Date(now).getTime()) return
  const profiles = await run('select user_id,agenda from pro_profile where user_id=any($1::uuid[])', [people])
  for (const uid of people) {
    if (item.dismissed_by.includes(uid)) continue
    const prefs = profiles.find(p => p.user_id === uid)?.agenda || {}
    const opts = { now, prefs, tz: validTz(prefs.tz) || tz }
    const local = { ...plan, tz: opts.tz }
    if (isOver(local, now)) continue
    const slots = slotsFor(local, opts)
    let freshTrip = false
    if (trip) {
      const moved = previous?.date !== date || previous?.end !== source.end
      const [prior] = await run('select state from pro_agenda_trips where item_id=$1 and user_id=$2 for update', [item.id,uid])
      const reopen = moved && ['asked','done'].includes(prior?.state)
      const [card] = await run(`insert into pro_agenda_trips as t(tenant_id,item_id,user_id,version,needs,base,changed)
        values ($1,$2,$3,$4,'{lodging,transport}','project',$5)
        on conflict(item_id,user_id) do update set version=excluded.version,
          changed=t.changed or excluded.changed, state=case when $6 then 'open' else t.state end,
          run=case when $6 then null else t.run end,answer=case when $6 then null else t.answer end,updated_at=now()
        returning state`, [tenant,item.id,uid,item.version,!!previous && edited,reopen])
      if (card.state === 'open') {
        const sent = await run("select 1 from pro_agenda_reminders where item_id=$1 and user_id=$2 and slot='trip' and sent_at is not null limit 1", [item.id,uid])
        freshTrip = reopen || !sent.length
        slots.push(...tripSlots(local, { ...opts, rules, fresh: freshTrip }))
      }
    }
    for (const { slot, dueAt } of slots) {
      await run(`insert into pro_agenda_reminders(tenant_id,item_id,user_id,version,slot,due_at)
        select $1,$2,$3,$4,$5,$6 where not exists (select 1 from pro_agenda_reminders
          where item_id=$2 and user_id=$3 and slot=$5 and sent_at is not null and (due_at=$6 or (slot='trip' and not $7)))
        on conflict do nothing`, [tenant,item.id,uid,item.version,slot,dueAt,freshTrip])
    }
  }
}
