// 기존 프로젝트를 새 테이블로 — 한 번 돌리는 스크립트들(server/scripts/project-*.mjs)이 함께 쓰는 것 (change project-goals-alignment, data-model.md 3.0 · 7).
// 서버가 켜질 때 저절로 도는 것은 없다.
//   runOverProjects   프로젝트마다 한 트랜잭션. --dry-run 은 같은 일을 하고 되돌린다(rollback) — 세는 수가 실제와 같다. 이름은 어디에도 찍지 않는다
//   decideCompany     회사는 확실할 때만: 주인이 속한 회사가 하나뿐이거나, 흔적(함께하는 사람 · 묶인 건 · 작업 폴더)이 모두 한 회사일 때
import { q, pool } from './supa.js'
import { transaction } from './projectStore.js'

// The common shape of the scripts: list() → the project ids to look at; one(tx) → what became of it (a word — counted). tx: { q, threadId,
// thread — its pro_threads row, project — its pro_projects row or null, tenantId }, the rows held as withProject holds them (any company: a script
// is not a request). A project that fails is rolled back alone and counted under 'failed'. → { counts, failed: [{id, code}] }
export const overProject = (id, one, { dryRun = false } = {}) => transaction(async (run) => {
  const [thread] = await run(`select * from pro_threads where id = $1 and kind in ('project', 'project_trash') for key share`, [id])
  if (!thread) return 'gone'
  const [project] = await run('select * from pro_projects where id = $1 for no key update', [id])
  return one({ q: run, threadId: thread.id, thread, project: project || null, tenantId: project?.tenant_id || null })
}, { rollback: dryRun })
export async function runOverProjects({ list, one, dryRun = false }) {
  const counts = {}, failed = []
  for (const id of await list()) {
    try {
      const did = await overProject(id, one, { dryRun })
      counts[did] = (counts[did] || 0) + 1
    } catch (e) {
      counts.failed = (counts.failed || 0) + 1
      failed.push({ id, code: e.code || e.name })
    }
  }
  return { counts, failed }
}
// every project, or those one module has not moved yet: readyColumn 'principles_ready_at' · 'milestones_ready_at' · 'goals_ready_at' (a project
// without a row — its company not decided — is not in that list: it cannot be moved)
const READY = ['principles_ready_at', 'milestones_ready_at', 'goals_ready_at']
export async function projectIds({ readyColumn = null, only = null } = {}) {
  if (readyColumn && !READY.includes(readyColumn)) throw new Error(`unknown column ${readyColumn}`)
  return (await q(`select t.id from pro_threads t left join pro_projects p on p.id = t.id where t.kind in ('project', 'project_trash') and ($1::uuid is null or t.id = $1)
    ${readyColumn ? `and p.id is not null and p.${readyColumn} is null` : ''} order by t.created_at, t.id`, [only])).map((r) => r.id)
}
// a script's command line and its ending: --dry-run · --project <id>; prints the counts; exit code 1 when a project failed
export async function script(name, main) {
  const args = process.argv.slice(2)
  const i = args.indexOf('--project')
  const dryRun = args.includes('--dry-run')
  try {
    const { counts, failed = [] } = await main({ dryRun, only: i >= 0 ? args[i + 1] : null })
    console.log(JSON.stringify({ script: name, dryRun, counts }))
    for (const f of failed) console.error(`${name}: failed ${String(f.id).slice(0, 8)} ${f.code}`)
    if (failed.length) process.exitCode = 1
  } catch (e) {
    console.error(`${name}: ${e.message}`)
    process.exitCode = 1
  } finally { await pool.end() }
}

// ---------- the company of an old project ----------
// owner: the companies its owner is in · traces: the companies its members, linked cases and work folder name → { tenant } or { reason, candidates }.
// A trace that names a company other than the owner's only one, or one the owner is not in, is no certainty either: a person decides
export function decideCompany({ owner = [], traces = [] }) {
  const o = [...new Set(owner)].sort(), t = [...new Set(traces)].sort()
  const no = (reason) => ({ reason, candidates: [...new Set([...o, ...t])].sort() })
  if (t.length > 1) return no('traces_differ')
  if (t.length === 1) return !o.length || o.includes(t[0]) ? { tenant: t[0] } : no('traces_elsewhere')
  if (o.length === 1) return { tenant: o[0] }
  return no(o.length ? 'owner_many_no_trace' : 'owner_none_no_trace')
}
const companiesOf = async (run, thread) => ({
  owner: (await run('select distinct tenant_id as t from users where id = $1 and tenant_id is not null', [thread.user_id])).map((r) => r.t),
  traces: (await run(`select tenant_id as t from pro_project_members where thread_id = $1
    union select tenant_id from pro_instance_projects where thread_id = $1
    union select f.tenant_id from pro_thread_folders l join pro_folders f on f.id = l.folder_id where l.thread_id = $1`, [thread.id])).map((r) => r.t),
})
const addRow = async (run, thread, tenant) => {
  await run('insert into pro_projects(id, kind, tenant_id, created_at) values ($1, $2, $3, coalesce($4, now()))', [thread.id, thread.kind, tenant, thread.created_at])
  await run('delete from pro_project_backfill_issues where project_id = $1', [thread.id])
}
// project-backfill: 'has_row' · 'created' · 'undecided' (listed in pro_project_backfill_issues, no row)
export async function backfillOne(tx) {
  if (tx.project) return 'has_row'
  const d = decideCompany(await companiesOf(tx.q, tx.thread))
  if (d.tenant) { await addRow(tx.q, tx.thread, d.tenant); return 'created' }
  await tx.q(`insert into pro_project_backfill_issues as i (project_id, reason, candidates) values ($1, $2, $3) on conflict (project_id) do update
    set reason = excluded.reason, candidates = excluded.candidates, found_at = now() where (i.reason, i.candidates) is distinct from (excluded.reason, excluded.candidates)`, [tx.threadId, d.reason, d.candidates])
  return 'undecided'
}
// project-assign-tenant: a person's decision — a company that is there and its owner is in. 'assigned' · 'already'
export async function assignOne(tx, tenant) {
  if (tx.project) {
    if (tx.project.tenant_id === tenant) return 'already'
    throw new Error('the project has a company already')
  }
  const [r] = await tx.q('select exists (select 1 from tenants where id = $1) as there, exists (select 1 from users where id = $2 and tenant_id = $1) as member', [tenant, tx.thread.user_id])
  if (!r.there) throw new Error('no such company')
  if (!r.member) throw new Error("the project's owner is not in that company")
  await addRow(tx.q, tx.thread, tenant)
  return 'assigned'
}
