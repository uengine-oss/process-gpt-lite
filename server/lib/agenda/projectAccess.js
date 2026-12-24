import { config } from '../../config.js'
import { q } from '../supa.js'
import { validTz } from '../calendarEvent.js'

// A queue row is a snapshot, never an access grant. Keep old agenda installations working before 089.
export async function currentRows(rows, userId) {
  const ids = rows.filter(r => r.source_kind === 'project').map(r => r.id)
  if (!ids.length) return rows
  const live = await q(`select i.id,i.version,p.agenda->>'tz' as zone from pro_agenda_items i join pro_current_milestones m
    on m.project_id=(i.source->>'project')::uuid and m.source=i.source and m.tenant_id=i.tenant_id
    left join pro_profile p on p.user_id=$3
    where i.tenant_id=$1 and i.id=any($2::uuid[]) and $3=any(m.people) and i.status in ('active','changed')`,
  [config.tenantId, ids, userId])
  const byId = new Map(live.map(x => [x.id, x]))
  return rows.flatMap(row => {
    if (row.source_kind !== 'project') return [row]
    const current = byId.get(row.id)
    if (current?.version !== row.version) return []
    return [{ ...row, tz: validTz(current.zone) || row.tz }]
  })
}
