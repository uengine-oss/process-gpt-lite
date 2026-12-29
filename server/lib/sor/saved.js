// 회사 자료 — 저장한 통계(change data-grows-from-questions, design D9): 목록 · 저장 · 치우기 · 되살리기 · 30일 뒤 지우기.
// 두는 것은 조회 계획뿐이고 볼 때마다 새로 센다(stats.js run). 원본(건 · 단계)만 보는 계획에는 연결이 없다.
//   put_away_at 이 있으면 치운 것이다. put_away_by 는 치운 사람이고, 비면 저절로 치운 것이다.
//   put_away_at 이 없는데 put_away_by 가 있으면 「그대로 두기로 정한 것」이다(되살린 사람 · 이미 살펴봄 KEPT) — 저절로 다시 치우지 않는다
import { config } from '../../config.js'
import { q } from '../supa.js'
import { L } from './say.js'
import * as DB from './db.js'
import * as AC from './access.js'
import * as Q from './query.js'
import * as S from './stats.js'
import { usesRead } from './originals.js'
import { read, tableOf, titleOf } from './catalog.js'
import { err } from './types.js'

const T = () => config.tenantId
export const DAYS = { away: 30, questions: 90 }
export const SLOW = { ms: 2500, times: 10 }
export const KEPT = '00000000-0000-0000-0000-000000000000'

// ---------- the plain ones: how many in all, or one for each row's own name ----------
// p: a checked plan
export function plain(p) {
  if (p.list?.length || p.where.length || !p.measures.every((m) => m.op === 'count' && !m.calc)) return false
  const [g] = p.group
  return !g || (p.group.length === 1 && !g.calc && !g.by && !g.path?.length && g.column?.id === titleOf(p.table)?.id)
}
export const textOf = (p) => JSON.stringify(Q.keep(p))
// the plans the installed packages brought, as they are kept
export async function packPlans(cat) {
  const out = new Set()
  for (const r of await q(`select pack->'queries' as list from pro_sor_packs where tenant_id=$1`, [T()])) for (const x of Array.isArray(r.list) ? r.list : []) try { out.add(textOf(Q.check(cat, x.plan))) } catch { /* its table is not there */ }
  return out
}
// one made when a process was linked, before this rule, is put away once. Looked at in the database: of two servers only the first says which
async function tidy(rows, catOf) {
  const packs = new Map()
  let moved = false
  for (const s of rows) {
    if (!s.proc_kind || s.put_away_at || s.put_away_by) continue
    const { cat } = await catOf(s.connection_id)
    if (!cat) continue // (out of reach now: looked at another time)
    if (!packs.has(cat)) packs.set(cat, await packPlans(cat))
    let away = false
    try { const p = Q.check(cat, s.plan); away = plain(p) && !packs.get(cat).has(textOf(p)) } catch { /* can't be told: it stays */ }
    await q('update pro_sor_queries set put_away_at = case when $2 then now() end, put_away_by = case when $2 then null else $3::uuid end where id=$1 and put_away_at is null and put_away_by is null', [s.id, away, KEPT])
    moved = true
  }
  return moved
}

// what a person reads when the plan of one no longer fits its data (the reason in the error is written for the model)
export const broken = () => L('계산에 쓰인 열이 바뀌거나 없어져 다시 계산할 수 없어요. 새로 물어보고 통계에 저장해 주세요.', "A column it counts with has changed or is gone, so it can't be counted again. Ask anew and save that to statistics.")
// ---------- as one person may see them ----------
const CLOSED = ['choice', 'checkbox', 'date', 'datetime']
const words = (x) => !!x && typeof x === 'object' && (typeof x.value === 'string' || Object.values(x).some(words))
// what somebody wrote to filter by, or in a calculation, may be a value of a case that isn't theirs
const typed = (p, plan, closed = CLOSED) => p.where.some((x) => x.value !== undefined && !closed.includes(x.column?.kind)) || ['measures', 'group', 'where', 'list'].some((k) => (plan[k] || []).some((x) => words(x.calc)))
const virtual = (id) => String(id).startsWith('@')

export async function open(user) {
  const w = await AC.who(user), cats = new Map()
  const catOf = async (id) => {
    if (!cats.has(id)) cats.set(id, id ? await (async () => { const conn = await DB.connection(id); return { conn, cat: await read(conn).catch(() => null), owns: await AC.owners(conn) } })()
      : await (async () => { const conn = await DB.home(); return { conn: null, cat: await import('./origin.js').then((x) => x.catalog(user, { w })).catch((e) => { console.warn('[company data] the cases', e.message); return null }), owns: conn ? await AC.owners(conn) : new Map() } })())
    return cats.get(id)
  }
  // → what the list says of it, or null: not for this person
  const look = async (s) => {
    const { conn, cat, owns } = await catOf(s.connection_id), mine = s.created_by === user.id || w.admin, at = { id: s.id, name: s.name, mine }
    const over = (id) => AC.over(w, tableOf(cat, id), owns.get(id))
    // (one that can't be looked at — its data out of reach, its plan no longer fitting — may be about anything: told to whoever made it, and administrators)
    if (!cat) return mine ? { ...at, problem: L('회사 자료에 연결하지 못했어요. 잠시 뒤에 다시 해 주세요.', "The company's data could not be reached. Try again shortly.") } : null
    try {
      // (the cases and steps are this person's own model: what of it fits is theirs to see. The company's tables are asked one by one)
      const p = Q.check(cat, s.plan), tables = Q.tablesOf(p), real = tables.filter((id) => !virtual(id))
      if (real.some((id) => over(id).sees === 'none')) return null
      if (!mine) {
        // (one that goes by a column hidden from them has the hidden values in its plan. Without one it may be listed: they count their own cases with it)
        const seen = new Map(p.table.virtual ? cat.tables.map((t) => [t.id, t.virtual ? { sees: 'all', open: true } : over(t.id)]) : cat.tables.map((t) => [t.id, over(t.id)]))
        try { if (Q.narrow(conn, p, seen) !== seen && typed(p, s.plan, [])) return null } catch { return null }
        if ((!conn || real.some((id) => over(id).sees === 'case')) && typed(p, s.plan)) return null
      }
      return { ...at, plan: s.plan, connection: conn?.id || null, table: p.table.id, explain: Q.explain(cat, p) }
    } catch (e) { return e.status === 404 || !mine ? null : { ...at, problem: broken() } }
  }
  return { w, catOf, look }
}
const READ = `select s.* from pro_sor_queries s left join pro_sor_connections c on c.id = s.connection_id
  where s.tenant_id=$1 and s.gathered = $3 and (s.connection_id is null or c.state='on') and (s.put_away_at is null or s.put_away_at > now() - make_interval(days => $2)) order by s.created_at`
export async function all(o, { gathered = false } = {}) {
  const get = () => q(READ, [T(), DAYS.away, gathered]), rows = await get()
  if (gathered) return rows
  return await tidy(rows, o.catOf) ? get() : rows
}
// the processes that keep data, each with the tables it keeps or fills: [{id, kind, key, tables}]
const keepers = async () => (await q(`select p.id, p.proc_kind as kind, lower(p.proc_key) as key,
    array(select o.table_id from pro_sor_owners o where o.tenant_id=p.tenant_id and o.proc_kind=p.proc_kind and lower(o.proc_key)=lower(p.proc_key) union select l->>'table' from pro_sor_bindings b cross join lateral jsonb_array_elements(b.links) l where b.process_id=p.id and b.version=p.binding_version) as tables
  from pro_sor_processes p where p.tenant_id=$1`, [T()])).map((p) => ({ ...p, tables: new Set(p.tables) }))
// is a process in this statistic: by a table its plan goes through, or by the cases and steps it names. By the plan, never by who made it
const names = (x, name) => (typeof x === 'string' ? x.toLowerCase() === name || x.toLowerCase().startsWith(`${name}/`) : !!x && typeof x === 'object' && Object.values(x).some((v) => names(v, name)))
async function uses(o, s) {
  const { conn, cat } = await o.catOf(s.connection_id)
  let on = []
  if (cat && conn?.kind !== 'outside') try { on = Q.tablesOf(Q.check(cat, s.plan)) } catch { /* its tables can't be told */ }
  return (p) => on.some((id) => p.tables.has(id)) || names(s.plan, `@${p.kind}/${p.key}`)
}
// → {list, away}. processes: the ids of the processes that keep data this one is of
export async function list(user) {
  const o = await open(user), out = { list: [], away: [] }, procs = await keepers()
  for (const s of await all(o)) {
    // (put away: told to the ones who may bring it back)
    if (s.put_away_at && !(o.w.admin || s.created_by === user.id)) continue
    const x = await o.look(s)
    if (!x) continue
    x.processes = procs.filter(await uses(o, s)).map((p) => p.id)
    if (s.put_away_at) out.away.push({ ...x, put_away_at: s.put_away_at, by_me: s.put_away_by === user.id }); else out.list.push(x)
  }
  out.away.sort((a, b) => b.put_away_at - a.put_away_at)
  return out
}
export async function usedBy(user, { kind, key }) {
  const o = await open(user), low = String(key).toLowerCase(), p = (await keepers()).find((x) => x.kind === kind && x.key === low) || { kind, key: low, tables: new Set() }, out = []
  for (const s of await all(o)) { if (s.put_away_at || !(await uses(o, s))(p)) continue; const x = await o.look(s); if (x) out.push(x) }
  return out
}

// ---------- keeping, putting away, bringing back ----------
export async function save(user, { name, plan, connection = null }) {
  const label = String(name || '').trim().slice(0, 60)
  if (!label) throw err(422, L('통계의 이름을 적어 주세요.', 'Give the statistic a name.'), 'name')
  // (what was read and judged is not kept as a statistic: it would be read again at every look)
  if (usesRead(plan)) throw err(422, L('글을 읽고 정한 답은 통계로 저장할 수 없어요. 물을 때마다 다시 읽어요.', "An answer made by reading can't be saved as a statistic. It is read again each time it is asked."), 'read')
  const got = await S.run(user, connection, plan) // (only what this person may see is kept)
  const [r] = await q('insert into pro_sor_queries (tenant_id, connection_id, name, plan, created_by) values ($1,$2,$3,$4,$5) returning id', [T(), got.connection || null, label, JSON.stringify(got.plan), user.id])
  return { id: r.id }
}
const THEIRS = 'id::text=$1 and tenant_id=$2 and ($3 or created_by::text=$4)'
export async function putAway(user, id) {
  const w = await AC.who(user), r = await q(`update pro_sor_queries set put_away_by = case when put_away_at is null then $4::uuid else put_away_by end, put_away_at = coalesce(put_away_at, now()) where ${THEIRS} returning id`, [String(id), T(), w.admin, String(user.id)])
  if (!r.length) throw AC.denied()
  return { ok: true }
}
export async function bring(user, id) {
  const o = await open(user), [s] = await q(`update pro_sor_queries set put_away_at=null, put_away_by=$4::uuid where ${THEIRS} and (put_away_at is null or put_away_at > now() - make_interval(days => $5)) returning *`, [String(id), T(), o.w.admin, String(user.id), DAYS.away])
  if (!s) throw AC.denied()
  const x = await o.look(s)
  return { ok: true, ...(x?.problem ? { problem: x.problem } : {}) }
}
// every company at once: what was put away 30 days ago, what was asked 90 days ago
export async function sweep() {
  await q('delete from pro_sor_queries where put_away_at < now() - make_interval(days => $1)', [DAYS.away])
  await q('delete from pro_sor_questions where created_at < now() - make_interval(days => $1)', [DAYS.questions])
  await (await import('./reading.js')).clear()
}
// a saved one took longer than 2.5 seconds in the store: the last ten times (design D5)
export async function slowOnce(id, plan, ms) {
  if (!(ms > SLOW.ms)) return
  await q(`update pro_sor_queries set slow = (select jsonb_agg(x order by n) from (select x, n from jsonb_array_elements(slow || $3::jsonb) with ordinality e(x, n) order by n desc limit ${SLOW.times}) l) where id::text=$1 and tenant_id=$2 and plan=$4::jsonb`, [String(id), T(), JSON.stringify([{ at: new Date().toISOString(), ms: Math.round(ms) }]), JSON.stringify(plan)])
}
