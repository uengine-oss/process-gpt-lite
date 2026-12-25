// 프로세스 건(인스턴스) ↔ 프로젝트 (change process-board-first-workitem-view, design.md D7). PO 12-25 녹화 5:50~6:45: 「하나의 프로젝트가 있으면 …
// 인스턴스들의 묶음이 어떤 프로젝트에 이렇게 매달릴 수가 있거든 · 필터링 될 수가 있어야 돼 · 아까 그 보드에서도 필터링 될 수 있고 프로젝트 안에서도
// 어떤 프로세스별 보드가 매달려서 보일 수가 있는 구조」. 11-18 결정 「인스턴스는 프로젝트가 아니다」와 맞춰, 건은 Lite 프로젝트(pro_threads
// kind='project') 하나에 매달리고(pro_instance_projects — SQL 094) 프로젝트는 그 묶음이다.
//   - 묶이는 때: 프로젝트 안에서 시작한 건(대화의 프로세스 카드 — 그 메시지의 방이 프로젝트, 또는 프로젝트로 거른 보드의 「＋ 신청」), 그리고 업무 화면의
//     「프로젝트」에서 사람이 묶거나 푼다.
//   - 누가: 그 건을 볼 수 있고(인스턴스 화면 규칙) 그 프로젝트에 들어가 있는 사람(주인 · 받아들인 멤버 — lib/projectMembers.js projectFor). 묶는다고
//     건을 볼 수 있는 사람이 늘지는 않는다 — 보드는 여전히 인스턴스 화면 규칙으로 거른다.
//   - 프로젝트 이름은 그 프로젝트에 들어가 있는 사람에게만 보인다(카드의 꼬리표 · 업무 화면).
// The table may not be there yet (SQL 094 not applied on this database): reads give nothing and a link says 「준비 중」 (503 not_ready).
import { config } from '../../config.js'
import { q } from '../supa.js'
import { L } from '../lang.js'

const T = () => config.tenantId
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const UNDEFINED_TABLE = '42P01'
const fail = (status, message, code) => Object.assign(new Error(message), { status, code })
let missingAt = 0
const missing = () => missingAt > 0 && Date.now() - missingAt < 60_000
function noted(e) { if (e?.code === UNDEFINED_TABLE) { missingAt = Date.now(); return true } return false }
export const isUuid = (x) => UUID.test(String(x || ''))

// the projects this person is in: the ones they own and the ones they accepted (lib/projectMembers.js accessOf) → Map id → title
export async function myProjects(user) {
  const own = await q(`select id::text as id, title from pro_threads where user_id=$1 and kind='project'`, [user.id])
  const joined = await q(`select t.id::text as id, t.title from pro_project_members m join pro_threads t on t.id=m.thread_id and t.kind='project'
                          where m.user_id=$1 and m.tenant_id=$2 and m.state='accepted'`, [user.id, T()]).catch(() => [])
  return new Map([...own, ...joined].map((r) => [r.id, r.title || '']))
}

// the project each of these instances hangs on (any project — the caller shows only the ones the person is in) → Map instId → threadId
export async function linksOf(instIds = []) {
  if (!instIds.length || missing()) return new Map()
  try {
    const rows = await q(`select proc_inst_id, thread_id::text as id from pro_instance_projects where tenant_id=$1 and proc_inst_id = any($2::text[])`, [T(), instIds])
    return new Map(rows.map((r) => [r.proc_inst_id, r.id]))
  } catch (e) { if (noted(e)) return new Map(); throw e }
}

// the instances hanging on one project → [instId] (the board's 「프로젝트」 filter, the hub's counts)
export async function instancesOf(threadId) {
  if (!isUuid(threadId) || missing()) return []
  try {
    return (await q(`select proc_inst_id from pro_instance_projects where tenant_id=$1 and thread_id=$2`, [T(), threadId])).map((r) => r.proc_inst_id)
  } catch (e) { if (noted(e)) return []; throw e }
}

// the project a person may filter by or hang an instance on: one they are in — else 404 (the same answer for one that is not there)
export async function projectOf(user, threadId) {
  const P = await import('../projectMembers.js')
  const t = isUuid(threadId) ? await P.projectFor(user.id, threadId) : null
  if (!t || t.kind !== 'project') throw fail(404, L('프로젝트를 찾지 못했어요.', "This project couldn't be found."), 'no_project')
  return { id: String(t.id), title: t.title || '' }
}

// hang an instance on a project (or take it off — threadId null). The caller has checked the person may see the instance.
// `was` — the project the caller checked it is on (null: on none): written only if it is still so, else 409 moved (two people moving the
// same case at once — the second does not overwrite what the first did after the check). Left out (a start): written as it comes.
export async function setLink(user, instId, threadId, how = 'manual', { was } = {}) {
  if (missing()) throw notReady()
  const checked = was !== undefined
  try {
    if (!threadId) {
      const gone = await q(`delete from pro_instance_projects where tenant_id=$1 and proc_inst_id=$2${checked && was ? ' and thread_id::text=$3' : ''} returning proc_inst_id`,
        checked && was ? [T(), instId, String(was)] : [T(), instId])
      if (checked && was && !gone.length) throw moved()
      return null
    }
    const p = await projectOf(user, threadId)
    const conflict = !checked ? 'do update set thread_id=excluded.thread_id, linked_by=excluded.linked_by, how=excluded.how, linked_at=now()'
      : was ? 'do update set thread_id=excluded.thread_id, linked_by=excluded.linked_by, how=excluded.how, linked_at=now() where pro_instance_projects.thread_id::text=$6'
        : 'do nothing'
    const put = await q(`insert into pro_instance_projects (tenant_id, proc_inst_id, thread_id, linked_by, how) values ($1,$2,$3,$4,$5)
             on conflict (tenant_id, proc_inst_id) ${conflict} returning proc_inst_id`,
    [T(), instId, p.id, user.id, how === 'started' ? 'started' : 'manual', ...(checked && was ? [String(was)] : [])])
    if (checked && !put.length) throw moved()
    return p
  } catch (e) { if (noted(e)) throw notReady(); throw e }
}
const notReady = () => fail(503, L('프로젝트에 묶는 기능은 아직 준비 중이에요. 관리자에게 알려 주세요.', 'Hanging a case on a project is not ready yet. Tell your administrator.'), 'not_ready')
const moved = () => fail(409, L('그사이 다른 사람이 이 건의 프로젝트를 바꿨어요. 다시 열어 보세요.', 'Someone changed this case\'s project in the meantime. Open it again.'), 'moved')

// a process started inside a project (routes/process.js start): the project named (a board filtered by a project — its 「＋ 신청」), else the
// room of the message whose process card started it when that room is a project. Never refuses the start: no project, nothing linked.
export async function linkStarted(user, { instId, projectId = null, messageId = null } = {}) {
  if (!instId) return null
  let pid = isUuid(projectId) ? String(projectId) : null
  if (!pid && messageId) {
    const [m] = await q(`select t.id::text as id from pro_messages m join pro_threads t on t.id=m.thread_id where m.id::text=$1 and t.kind='project'`, [String(messageId)]).catch(() => [])
    pid = m?.id || null
  }
  if (!pid) return null
  return setLink(user, instId, pid, 'started').catch((e) => { console.warn('[instance-projects] start', e.message); return null })
}
