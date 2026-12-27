// 회사 자료 — 지도가 건 하나를 돌리려고 만든 정의(onto_…)에 걸린 이음을 그 프로세스로 옮기기(change start-fills-first-step).
//   그런 정의는 시작하는 단계 · 레인 · 주마다 새로 생기고, 지도에서 바로 도는 건은 아예 쓰지 않는다. 거기에 이으면 다른 건의 단계는 읽히지 않는다.
//   realOf      잇거나 제안하려는 것이 그런 정의면 → 그 프로세스(kind 'map')
//   toProcess   이미 만든 이음을 옮긴다. 뜻을 고르지 않는다: 같은 단계의 같은 칸, 그리고 「요청 접수」의 글 → 그 글이 채우는 첫 단계의 글 칸,
//               제목 → 건 이름. 짝이 하나로 정해지지 않는 칸은 이음을 만들지 않고 사람에게 알린다(def_change)
// 두 번 돌려도 같다. 테이블 · 행 · 사람이 고친 값은 건드리지 않고, 지난 건은 보통의 차례(outbox.js)가 한 번씩 보낸다.
import { config } from '../../config.js'
import { pool, q } from '../supa.js'
import * as DB from './db.js'
import * as SRC from './sources.js'
import { quoted } from './types.js'

const T = () => config.tenantId
// which process a definition the map made belongs to: said by a case that runs it, else by the map itself. null: nobody knows
export async function processOf(defId) {
  const [c] = await q('select bundle from pro_po_cases where tenant_id=$1 and $2 = any(snapshots) limit 1', [T(), String(defId)])
  if (c?.bundle) return c.bundle
  const { cypher, ontologyEnabled } = await import('../ontology/store.js')
  if (!ontologyEnabled()) return null
  return (await cypher('MATCH (s:Snapshot) WHERE s.proc_def_id = $id RETURN s.proc AS proc', { id: String(defId) }))[0]?.proc || null
}
export async function realOf(kind, key) {
  const to = SRC.isSnapshot(kind, key) ? await processOf(key) : null
  return to ? { kind: 'map', key: to } : { kind, key }
}

// (pure) the links of such a definition → the process's own · left: what has no single place
export function moved(links, steps, entry) {
  const first = steps.find((s) => s.id === entry) || steps[0], out = [], left = [], seen = new Set()
  const texts = (first?.fields || []).filter((f) => f.key !== SRC.CASE && ['text', 'longtext'].includes(f.type))
  const body = texts.find((f) => f.key === 'result') || (texts.length === 1 ? texts[0] : null)
  for (const l of links || []) {
    let to = null
    if (l.step !== 'intake') { const s = steps.find((x) => x.id === l.step); if (s && (l.source.startsWith('$row:') || s.fields.some((f) => f.key === l.source))) to = { step: l.step, source: l.source } }
    else if (l.source.startsWith('$row:')) to = first && { step: first.id, source: l.source }
    else if (l.source === 'body') to = body && { step: first.id, source: body.key }
    else if (l.source === 'subject') to = first?.fields.some((f) => f.key === SRC.CASE) ? { step: first.id, source: SRC.CASE } : null
    if (!to) { left.push(l); continue }
    const k = `${to.step} ${to.source} ${l.table} ${l.column}`
    if (!seen.has(k)) { seen.add(k); out.push({ ...to, table: l.table, column: l.column }) }
  }
  // (a row told only by its parent is no row)
  return { links: out.filter((l) => !l.source.startsWith('$row:') || out.some((x) => x.step === l.step && x.table === l.table && !x.source.startsWith('$row:'))), left }
}

// → the process's row as it is now, or null when it stays as it was (nobody knows its process, or that one is gone)
export async function toProcess(p) {
  const key = await processOf(p.proc_key)
  if (!key) return null
  let now
  try { now = await SRC.stepsOf('map', key) } catch (e) { if (e.status === 404) return null; throw e }
  const [b] = await q('select * from pro_sor_bindings where process_id=$1 and version=$2', [p.id, p.binding_version])
  const [d] = await q('select definition from proc_def where tenant_id=$1 and id=$2', [T(), p.proc_key])
  const to = moved(b?.links, now.steps, (d?.definition?.sequences || []).find((s) => s.source === 'intake')?.target)
  const { snapshot, changeOf } = await import('./bind.js'), steps = snapshot(now.steps)
  // the rows it already made belong to the same cases, which the process knows by another id (a case taken back to its first step ran twice and may
  // have made two: the newest goes on as the case's, the other stays in the table as it is)
  const same = await q(`select distinct o.case_id as was, c.id::text as id from pro_sor_outbox o join pro_po_cases c on c.tenant_id=o.tenant_id and o.case_id = any(c.instances) where o.process_id=$1`, [p.id])
  const conn = same.length ? await DB.home(p.tenant_id) : null
  if (conn) await DB.tx(conn, { role: 'own' }, (c) => c.query(`update ${quoted(DB.sysOf(conn))}.cases k set case_id = m.id from (
      select distinct on (i.id, c.table_id, c.slot) c.case_id as was, c.table_id, c.slot, i.id from ${quoted(DB.sysOf(conn))}.cases c join unnest($1::text[], $2::text[]) i(was, id) on c.case_id = i.was
      where not exists (select 1 from ${quoted(DB.sysOf(conn))}.cases x where x.case_id = i.id and x.table_id = c.table_id and x.slot = c.slot) order by i.id, c.table_id, c.slot, c.at desc) m
    where k.case_id = m.was and k.table_id = m.table_id and k.slot = m.slot`, [same.map((x) => x.was), same.map((x) => x.id)]))
  const c = await pool.connect()
  try {
    await c.query('begin')
    const { rows: [mine] } = await c.query('select * from pro_sor_processes where id=$1 for update', [p.id])
    if (!mine || !SRC.isSnapshot(mine.proc_kind, mine.proc_key)) { await c.query('commit'); return mine || null }
    for (const t of ['pro_sor_outbox', 'pro_sor_issues']) await c.query(`update ${t} o set case_id = m.id from unnest($2::text[], $3::text[]) m(was, id) where o.process_id=$1 and o.case_id = m.was`, [p.id, same.map((x) => x.was), same.map((x) => x.id)])
    for (const t of ['pro_sor_owners', 'pro_sor_queries']) await c.query(`update ${t} set proc_kind='map', proc_key=$3 where tenant_id=$1 and proc_kind='def' and lower(proc_key)=lower($2)`, [p.tenant_id, p.proc_key, key])
    const keep = async (id, version, had = null) => {
      const links = [...(had?.links || []), ...to.links].filter((l, i, a) => a.findIndex((x) => x.step === l.step && x.source === l.source && x.table === l.table && x.column === l.column) === i)
      const change = to.left.length ? { added: changeOf([], steps, [])?.added.filter((f) => !links.some((l) => l.step === f.step && l.source === f.key)) || [], gone: to.left.map((l) => ({ step: l.step, key: l.source })), retyped: [] } : null
      await c.query('insert into pro_sor_bindings (process_id, version, links, tables, ignored, steps, confirmed_by) values ($1,$2,$3,$4,$5,$6,$7)', [id, version, JSON.stringify(links), JSON.stringify({ ...(b?.tables || {}), ...(had?.tables || {}) }),
        JSON.stringify([...(had?.ignored || []), ...(b?.ignored || []).filter((x) => steps.some((s) => s.id === x.step))]), JSON.stringify(to.left.length ? [] : steps), had?.confirmed_by || b?.confirmed_by || null])
      return (await c.query(`update pro_sor_processes set proc_kind='map', proc_key=$2, title=$3, binding_version=$4, def_change=$5, def_checked_at=now(), deep_at=null, tries=0, last_error=null where id=$1 returning *`, [id, key, String(now.name).slice(0, 60), version, change ? JSON.stringify(change) : null])).rows[0]
    }
    // (two of the same process's definitions were linked, or the process itself was already: one linking from here on)
    const { rows: [there] } = await c.query(`select * from pro_sor_processes where tenant_id=$1 and proc_kind='map' and proc_key=$2 for update`, [p.tenant_id, key])
    let out
    if (there) {
      const { rows: [had] } = await c.query('select * from pro_sor_bindings where process_id=$1 and version=$2', [there.id, there.binding_version])
      out = await keep(there.id, there.binding_version + 1, had)
      // (this one was keeping data: it goes on, though the process's own was turned off)
      await c.query(`update pro_sor_processes set next_run_at=now(), state=case when $2='on' then 'on' else state end where id=$1`, [there.id, mine.state])
      await c.query(`update pro_sor_processes set state='off', binding_version=0 where id=$1`, [p.id])
      out = mine.id === out.id ? out : { ...out, elsewhere: true }
    } else out = await keep(p.id, mine.binding_version + 1)
    await c.query('commit')
    console.log('[company data] linked to the process itself', out.id, `links ${to.links.length}, left ${to.left.length}`)
    return out
  } catch (e) { await c.query('rollback').catch(() => {}); throw e } finally { c.release() }
}
