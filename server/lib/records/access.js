// 업무 원장 — 누가 무엇을 하나(design.md R6). 켜기 · 연결 확인 · 저장소 바꾸기는 정의를 맡은 사람(canAssign) · 지도는 관리자. 행과 민감 항목은
// 데이터베이스가 정한다(panel_data.record_objects — 이 사람이 되어 묻는다). 화면이 감추는 것은 편의일 뿐이고 서버가 늘 다시 본다.
import { config } from '../../config.js'
import { q } from '../supa.js'
import * as D from '../panelApps/db.js'
import { canAssign, isAdmin } from '../team.js'
import { L } from '../lang.js'

const err = (status, message, code) => Object.assign(new Error(message), { status, code })
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const notFound = () => err(404, L('업무 기록이 없거나 볼 수 없어요.', "These records aren't there, or you can't see them."), 'not_found')

export const maySetUp = (user, kind, key) => (kind === 'map' ? isAdmin(user) : canAssign(user, key))
export async function assertSetUp(user, kind, key) {
  if (!await maySetUp(user, kind, key)) throw err(403, kind === 'map' ? L('회사 프로세스 지도의 업무 기록은 관리자만 켜고 바꿀 수 있어요.', 'Only an administrator can turn on or change records of the company process map.') : L('이 프로세스의 담당자나 관리자만 업무 기록을 켜고 바꿀 수 있어요.', "Only this process's owner or an administrator can turn on or change its records."), 'forbidden')
}

const ask = async (user, sql, params) => D.asUser(user, async (c) => (await c.query(sql, params)).rows)
export async function idsFor(user, recordId, need = 'row') { return new Set((await ask(user, 'select x as id from panel_data.record_objects($1, $2) x', [recordId, need])).map((r) => r.id)) }
export async function casesFor(user, recordId) { return new Set((await ask(user, 'select x as id from panel_data.record_cases($1) x', [recordId])).map((r) => r.id)) }
export async function isManager(user, recordId) { return !!(await ask(user, 'select panel_data.record_manager($1) as ok', [recordId]))[0]?.ok }
const inTeam = async (user, tenant) => (await q('select 1 from pro_team_members where tenant_id=$1 and user_id::text=$2', [tenant, String(user.id)])).length > 0

// what this person may do with a record; refused (as if it were not there) when nothing of it is theirs to see
export async function open(user, id) {
  if (!UUID.test(String(id))) throw notFound()
  const [rec] = await q('select * from pro_records where id=$1 and tenant_id=$2', [id, config.tenantId])
  if (!rec) throw notFound()
  const manager = await isManager(user, rec.id)
  const setUp = await maySetUp(user, rec.proc_kind, rec.proc_key)
  const team = manager || await inTeam(user, rec.tenant_id)
  if (!team) throw notFound()
  const mine = manager ? null : await casesFor(user, rec.id)
  if (!manager && !setUp && rec.visibility !== 'team' && !mine.size && !(await idsFor(user, rec.id)).size) throw notFound()
  // all: sees every row · mine: the cases this person is in (null: every one)
  return { rec, manager, setUp, all: manager || rec.visibility === 'team', mine }
}
export async function assertPeople(user, recordId, objectId) {
  const ids = await idsFor(user, recordId, 'people')
  if (!ids.has(objectId)) throw err(403, L('이 기록은 그 건에 함께한 사람과 기록 관리자만 고칠 수 있어요.', 'Only people on that case and the record managers can change this.'), 'forbidden')
}
