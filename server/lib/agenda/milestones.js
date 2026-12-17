import { config } from '../../config.js'
import { pool, q } from '../supa.js'
import { emit } from '../bus.js'
import { validTz, DEFAULT_TZ } from '../calendarEvent.js'
import { slotsFor, isOver } from './remind.js'
import { tripRules, tripSlots } from './trip.js'
import { agendaSkill } from './read.js'

// Project milestones as plans (spec agenda-reminders 「프로젝트에서 정한 날짜를 약속 알림으로 챙긴다」 · 「프로젝트 마일스톤의 준비」).
// syncMilestones — every minute (lib/agenda/fire.js): the latest list of every project compared whole with the plans made from it (including
//   pre-existing notes, undo and member changes); only changes cross the wire. One short transaction per tenant: a failed projection leaves
//   both the old version and its queue intact. A plan new or renamed (or turned from deadline to event) owes its preparation (prep = null):
//   the model reads it after the transaction (lib/agenda/prep.js judgePrepOwed), never inside it.
// prepCards — a plan whose preparation is known: each person's card (pro_agenda_trips, base 'project', with the plan's things to prepare) and
//   its notices (the same slots as a trip: soon · D-7 · D-3) — or, when nothing is to prepare, no card.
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

// what the preparation is about: its name and kind — a new name or kind is another thing to prepare for (judged again); new days are not
const renamed = (previous, source) => !previous || previous.title !== source.title || previous.type !== source.type
const prepOf = (p) => (p?.state === 'done' ? p : null)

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
  const fresh = renamed(previous, source)
  const [item] = await run(`insert into pro_agenda_items as i(tenant_id,source_kind,source,title,all_day_date,tz,participants)
    values ($1,'project',$2,$3,$4,$5,$6)
    on conflict (tenant_id,(source->>'project'),(source->>'milestone')) where source_kind='project'
    do update set source=excluded.source,title=excluded.title,all_day_date=excluded.all_day_date,tz=excluded.tz,
      participants=excluded.participants,status='changed',version=i.version+1,updated_at=now(),
      prep=case when $7 then null else i.prep end
    returning id,version,dismissed_by,prep`, [tenant,source,source.title,date,tz,people,fresh])
  const prep = rules.on === false ? null : prepOf(item.prep)
  // (known to need nothing: no card. Owed: the cards stay as they are until the model's answer — prepCards)
  if (id && item.prep?.state === 'done' && !prep?.needed) await run('delete from pro_agenda_trips where tenant_id=$1 and item_id=$2', [tenant,id])
  if (Date.parse(date) + 2 * 86400000 < new Date(now).getTime()) return
  const profiles = await run('select user_id,agenda from pro_profile where user_id=any($1::uuid[])', [people])
  const plan = { id: item.id, version: item.version, date, allDay: true, tz, kind: 'project', source }
  for (const uid of people) {
    if (item.dismissed_by.includes(uid)) continue
    const prefs = profiles.find(p => p.user_id === uid)?.agenda || {}
    const opts = { now, prefs, tz: validTz(prefs.tz) || tz }
    const local = { ...plan, tz: opts.tz }
    if (isOver(local, now)) continue
    const slots = slotsFor(local, opts)
    let freshPrep = false
    if (prep?.needed) {
      const moved = !!previous && (previous.date !== source.date || previous.end !== source.end)
      const r = await cardFor(run, local, uid, prep, { tenant, moved, changed: !!previous && edited, opts, rules })
      freshPrep = r.fresh
      slots.push(...r.slots)
    }
    await arm(run, local, uid, slots, { tenant, freshPrep })
  }
}

// one person's card of a plan that needs preparing: a new one opens; a known one keeps its answer — unless the days moved under 「이미 했어요」
// or a look («알아봐 줘»), which opens it again (「필요 없어요」 stays). → {fresh: the first notice again, slots: the card's notices}
async function cardFor(run, plan, uid, prep, { tenant, moved = false, changed = false, opts, rules }) {
  const [prior] = await run('select state from pro_agenda_trips where item_id=$1 and user_id=$2 for update', [plan.id, uid])
  const reopen = moved && ['asked','done'].includes(prior?.state)
  const snap = { topic: prep.topic, items: prep.items, lang: prep.lang || null }
  const [card] = await run(`insert into pro_agenda_trips as t(tenant_id,item_id,user_id,version,needs,base,changed,prep)
    values ($1,$2,$3,$4,'{}','project',$5,$7)
    on conflict(item_id,user_id) do update set version=excluded.version, prep=excluded.prep,
      changed=t.changed or excluded.changed, state=case when $6 then 'open' when t.state in ('ended','none','unread') then 'open' else t.state end,
      run=case when $6 then null else t.run end,answer=case when $6 then null else t.answer end,updated_at=now()
    returning state`, [tenant,plan.id,uid,plan.version,changed,reopen,snap])
  if (card.state !== 'open') return { fresh: false, slots: [] }
  const sent = await run("select 1 from pro_agenda_reminders where item_id=$1 and user_id=$2 and slot='trip' and sent_at is not null limit 1", [plan.id,uid])
  const fresh = reopen || !sent.length
  return { fresh, slots: tripSlots(plan, { ...opts, rules, fresh }) }
}

async function arm(run, plan, uid, slots, { tenant, freshPrep }) {
  for (const { slot, dueAt } of slots) {
    await run(`insert into pro_agenda_reminders(tenant_id,item_id,user_id,version,slot,due_at)
      select $1,$2,$3,$4,$5,$6 where not exists (select 1 from pro_agenda_reminders
        where item_id=$2 and user_id=$3 and slot=$5 and sent_at is not null and (due_at=$6 or (slot='trip' and not $7)))
      on conflict do nothing`, [tenant,plan.id,uid,plan.version,slot,dueAt,freshPrep])
  }
}

// After the model's answer (lib/agenda/prep.js judgePrepOwed): the cards of the plan's people — or none when nothing is to prepare (a renamed
// plan that needs nothing now: its cards and their notices go). plan: {id, version, source, participants, dismissedBy, tz, prep}
// → the people whose Home changed
export async function prepCards(plan, { now = new Date() } = {}) {
  const tenant = config.tenantId
  const rules = tripRules(await agendaSkill())
  const prep = rules.on === false ? null : prepOf(plan.prep)
  const run = (sql, args) => q(sql, args)
  if (!prep?.needed) {
    const gone = await run(`delete from pro_agenda_trips where tenant_id=$1 and item_id=$2 returning user_id::text as u`, [tenant, plan.id])
    await run(`update pro_agenda_reminders set cancelled_at=now(), outcome='no_prep' where tenant_id=$1 and item_id=$2 and slot like 'trip%'
      and sent_at is null and cancelled_at is null`, [tenant, plan.id])
    return gone.map((r) => r.u)
  }
  const date = plan.source.type === 'due' && plan.source.end || plan.source.date
  const base = { id: plan.id, version: plan.version, date, allDay: true, tz: plan.tz, kind: 'project', source: plan.source }
  const profiles = await run('select user_id::text as user_id,agenda from pro_profile where user_id=any($1::uuid[])', [plan.participants])
  const out = []
  for (const uid of plan.participants) {
    if (plan.dismissedBy.includes(uid)) continue
    const prefs = profiles.find(p => p.user_id === uid)?.agenda || {}
    const opts = { now, prefs, tz: validTz(prefs.tz) || plan.tz }
    const local = { ...base, tz: opts.tz }
    if (isOver(local, now)) continue
    const r = await cardFor(run, local, uid, prep, { tenant, opts, rules })
    await arm(run, local, uid, r.slots, { tenant, freshPrep: r.fresh })
    out.push(uid)
  }
  return out
}
