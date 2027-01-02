// 회사 자료 — 내가 물은 것(change data-grows-from-questions, DG-18). 물은 말은 물은 사람의 것이다: 관리자에게도 없는 것과 같다.
// 90일이 지나면 지운다(saved.js sweep). 답의 숫자는 두지 않는다.
import { config } from '../../config.js'
import { q } from '../supa.js'
import * as AC from './access.js'
import { DAYS } from './saved.js'
import { UUID } from './types.js'

const T = () => config.tenantId
export async function note(user, { said, scope = { kind: 'all' }, connection_id = null, plan = null, source = null, whole = null, store_ms = null, wait_ms = null, model_ms = null, model_calls = null, missing_op = null }) {
  const n = (v) => (v === null || v === undefined ? null : Math.round(v))
  const [r] = await q(`insert into pro_sor_questions (tenant_id, user_id, said, scope, connection_id, plan, source, whole, store_ms, wait_ms, model_ms, model_calls, missing_op) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
    [T(), user.id, String(said).slice(0, 2000), JSON.stringify(scope), connection_id, plan ? JSON.stringify(plan) : null, source, whole, n(store_ms), n(wait_ms), n(model_ms), n(model_calls), missing_op])
  return r.id
}
const MINE = 'tenant_id=$1 and user_id::text=$2', FRESH = `created_at >= now() - interval '${DAYS.questions} days'`
const READ = `select id, said, scope, created_at as at, plan, connection_id as connection, source, whole, read_state as reading from pro_sor_questions where ${MINE} and ${FRESH}`
export const mine = (user) => q(`${READ} order by created_at desc, id limit 50`, [T(), String(user.id)])
export async function one(user, id) {
  const [r] = UUID.test(String(id)) ? await q(`${READ} and id=$3`, [T(), String(user.id), id]) : []
  if (!r) throw AC.denied()
  return r
}
// counted once more by its plan: how that went is noted beside it
export async function again(user, id, { source, whole, store_ms, waited_ms }) {
  if (UUID.test(String(id))) await q(`update pro_sor_questions set source=$4, whole=$5, store_ms=$6, wait_ms=$7 where ${MINE} and id=$3`, [T(), String(user.id), id, source, whole, Math.round(store_ms), Math.round(waited_ms)])
}
export async function forget(user, id) {
  const r = UUID.test(String(id)) ? await q(`delete from pro_sor_questions where ${MINE} and id=$3 returning id`, [T(), String(user.id), id]) : []
  if (!r.length) throw AC.denied()
  await stopReading(r)
  return { ok: true }
}
export async function forgetAll(user) { await stopReading(await q(`delete from pro_sor_questions where ${MINE} returning id`, [T(), String(user.id)])); return { ok: true } }
const stopReading = async (rows) => (await import('./reading.js')).dropped(rows.map((r) => r.id))
