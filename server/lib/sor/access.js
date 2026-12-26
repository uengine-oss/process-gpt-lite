// 회사 자료 — 누가 무엇을 보고 고치나(data-architecture.md 6 · 7 · 9절). 서버가 늘 다시 본다. 화면이 감추는 것은 편의일 뿐이다.
//   관리하는 사람   회사 관리자, 그 테이블의 주 프로세스에 담당자로 적힌 사람. 구조를 바꾸고 모든 행과 민감 열을 본다
//   보는 사람       team 팀 전체 · case 그 건에 함께한 사람 · roles 정한 역할 · managers 관리하는 사람만
//   민감 열         그 행의 건에 함께한 사람과 관리하는 사람만
//   행 고치기       그 건에 함께한 사람과 관리하는 사람. 다른 프로세스의 단계는 쓰지 못한다(outbox.js)
import { config } from '../../config.js'
import { q } from '../supa.js'
import { isAdmin, roleKey } from '../team.js'
import { L } from './say.js'
import { err, quoted } from './types.js'
import * as DB from './db.js'

const T = () => config.tenantId
const memberRow = (me) => q('select 1 as ok from pro_team_members where tenant_id=$1 and user_id::text=$2', [T(), me])
// may see the company's data at all (the menu asks only this; what is in it is asked by who())
export const isMember = async (user) => await isAdmin(user) || (await memberRow(String(user.id))).length > 0
// the person, their roles, and every case they are in — read once for a request
export async function who(user) {
  const me = String(user.id)
  const [admin, [m], roles, cases, defs] = await Promise.all([
    isAdmin(user), memberRow(me),
    q('select distinct role from pro_role_assignments where tenant_id=$1 and user_id::text=$2', [T(), me]),
    q(`with mine as (
        select i.proc_inst_id as i from bpm_proc_inst i where i.tenant_id = $1 and $2 = any(i.participants::text[])
        union select t.proc_inst_id from todolist t where t.tenant_id = $1 and t.user_id is not null
          and string_to_array(lower(replace(t.user_id, ' ', '')), ',') && array[$2::text, coalesce((select lower(u.email) from users u where u.id::text = $2 and u.tenant_id = $1 limit 1), $2::text)])
      select i as id from mine union select p.id::text from pro_po_cases p where p.tenant_id = $1 and p.instances && (select coalesce(array_agg(i), '{}') from mine)`, [T(), me]),
    q(`select lower(id) as id from proc_def where tenant_id=$1 and owner=$2 and not coalesce(isdeleted,false)`, [T(), me]),
  ])
  return { id: me, name: user.name || '', admin, member: admin || !!m, roles: new Set(roles.map((r) => roleKey(r.role))), cases: [...cases.map((c) => c.id), `hand:${me}`], defs: new Set(defs.map((d) => d.id)) }
}
export const owners = async (conn) => new Map((await q('select table_id, proc_kind, proc_key from pro_sor_owners where connection_id=$1', [conn.id])).map((r) => [r.table_id, { kind: r.proc_kind, key: r.proc_key }]))
// may this person keep a process's data (turn it on, confirm its links)? A definition nobody owns is an administrator's here:
// it decides who sees what
export const keeps = (w, kind, key) => w.admin || (w.member && kind === 'def' && w.defs.has(String(key).toLowerCase()))
export function assertKeeps(w, kind, key) { if (!keeps(w, kind, key)) throw err(403, L('이 프로세스의 담당자나 관리자만 할 수 있어요.', "Only this process's named owner or an administrator can do this."), 'forbidden') }

// what a person may do with one table → {sees: 'all'|'case'|'none', manage, open: every sensitive value}
export function over(w, table, own) {
  const manage = w.admin || (!!own && keeps(w, own.kind, own.key))
  if (manage) return { sees: 'all', manage, open: true }
  if (!w.member) return { sees: 'none', manage: false, open: false }
  if (table.see === 'team') return { sees: 'all', manage: false, open: false }
  if (table.see === 'roles' && table.roles.some((r) => w.roles.has(roleKey(r)))) return { sees: 'all', manage: false, open: false }
  if (table.outside) return { sees: 'none', manage: false, open: false } // (its rows are of no case here)
  if (table.see === 'case' || table.see === 'roles') return { sees: 'case', manage: false, open: false }
  return { sees: 'none', manage: false, open: false }
}
// the rows of a table this person is in the case of, as a condition (its parameters are added to params)
export function mineSql(conn, table, w, alias, params) {
  params.push(table.id, w.cases)
  return `exists (select 1 from ${quoted(DB.sysOf(conn))}.cases k where k.table_id = $${params.length - 1} and k.row_id = ${alias}.id and k.case_id = any($${params.length}::text[]))`
}
// the model of the company with only the tables this person may see: a plan about another one is told what it would be told of a table that isn't there
// (a column of theirs that points to one of those keeps that it points somewhere, not where)
export const only = (cat, ids) => ({ ...cat, tables: cat.tables.filter((t) => ids.has(t.id)).map((t) => (t.columns.some((c) => c.ref && !ids.has(c.ref.table)) ? { ...t, columns: t.columns.map((c) => (c.ref && !ids.has(c.ref.table) ? { ...c, ref: { ...c.ref, table: null, name: null } } : c)) } : t)) })
export const visible = (w, cat, owns) => only(cat, new Set(cat.tables.filter((t) => over(w, t, owns.get(t.id)).sees !== 'none').map((t) => t.id)))
// where a column points, as a screen may say it: the table (here or in another system's data) only to those who may see that one; to the others, that it
// points somewhere (elsewhere). An id made from a database's own name would tell the name
export async function pointers(w, cat, owns, { far: always = false } = {}) {
  const here = new Set(visible(w, cat, owns).tables.map((t) => t.id)), far = always || cat.tables.some((t) => t.columns.some((c) => c.far)) ? new Map((await DB.connections()).map((c) => [c.id, c])) : new Map()
  const farSeen = (f) => { const t = String(f.table).startsWith('name:') ? far.get(f.connection)?.settings?.tables?.[String(f.table).slice(5)] : null; return w.admin || (!!t && over(w, { see: t.see || 'managers', roles: t.roles || [] }, null).sees !== 'none') }
  return (c) => (c.ref ? (here.has(c.ref.table) ? { ref: c.ref } : { elsewhere: true }) : c.far ? (farSeen(c.far) ? { far: c.far } : { elsewhere: true }) : {})
}
export const denied = (t) => err(404, t ? L(`「${t}」을(를) 볼 수 없거나 없어요.`, `"${t}" isn't there, or you can't see it.`) : L('없거나 볼 수 없는 자료예요.', "It isn't there, or you can't see it."), 'not_found')
