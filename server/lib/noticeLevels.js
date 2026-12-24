// 알림 급함 등급 (change notification-urgency-levels, 2026-12-19 「알람도 아주 긴급, 보통, 참고 이런 레벨이 있을 거거든」):
//   urgent — 아주 긴급: the Android app rings it full screen over the lock screen until 「받음」 (the strong alarm — lib/alarms.js)
//   normal — 보통: the usual notice (the default — a notice with no level kept is normal)
//   info   — 참고: on Home's list only; the app does not sound it (the person may let it show quietly — the app's settings)
// The one who makes a notice sets its level (a routine's level, a clue's urgency the phone's model judged, the chat's 「긴급으로」 read by
// the model through the skill alarm-level) — never words matched here. The notices are process-gpt's `notifications` rows (its table:
// not changed); a level other than normal is kept beside them in Lite's own pro_notice_levels (sql/093). A strong alarm's own type
// (alarm_strong) is urgent by itself. Without the table (sql/093 not applied yet) every notice reads normal and nothing fails; the table
// is looked for again every RETRY_MS.
import { q } from './supa.js'

export const URGENCIES = ['urgent', 'normal', 'info']
/** a level from what a maker says (urgent · normal · info, and the routine's older 'strong' — urgent); anything else → normal */
export const urgencyOf = (v) => (v === 'strong' ? 'urgent' : URGENCIES.includes(v) ? v : 'normal')
/** a notice type that is a level by itself */
export const levelOfType = (type) => (type === 'alarm_strong' ? 'urgent' : null)

// the table found missing at (ms) — asked again after a while, so a server that started before sql/093 picks it up without a restart
let missingAt = 0
export const RETRY_MS = 5 * 60 * 1000
const missingNow = (now) => missingAt > 0 && now - missingAt < RETRY_MS
// (Postgres SQLSTATE 42P01 undefined_table — the only table these queries name is pro_notice_levels)
const noTable = (e) => e?.code === '42P01'

/** keeps a notice's level (urgent · info — normal needs no row) → whether it was kept */
export async function keepLevel(id, level, tenantId, { query = q, now = Date.now() } = {}) {
  const lv = urgencyOf(level)
  if (!id || lv === 'normal' || missingNow(now)) return false
  try {
    await query(`insert into pro_notice_levels (notification_id, tenant_id, level) values ($1, $2, $3)
                 on conflict (notification_id) do update set level = excluded.level`, [String(id), tenantId, lv])
    return true
  } catch (e) {
    if (noTable(e)) { missingAt = now; console.warn('[notice-levels] pro_notice_levels is not there (sql/093): every notice reads normal') } else console.warn('[notice-levels] keep', e.message)
    return false
  }
}

/** drops a kept level (its notice was not written after all) */
export async function dropLevel(id, tenantId, { query = q } = {}) {
  try { await query(`delete from pro_notice_levels where notification_id=$1 and tenant_id=$2`, [String(id), tenantId]) } catch (e) { if (!noTable(e)) console.warn('[notice-levels] drop', e.message) }
}

/** the kept levels of these notices → Map(id → level) */
export async function levelsOf(ids, tenantId, { query = q, now = Date.now() } = {}) {
  const list = [...new Set((ids || []).map(String).filter(Boolean))]
  if (!list.length || missingNow(now)) return new Map()
  try {
    const rows = await query(`select notification_id, level from pro_notice_levels where tenant_id=$1 and notification_id = any($2::text[])`, [tenantId, list])
    return new Map((rows || []).map((r) => [String(r.notification_id), urgencyOf(r.level)]))
  } catch (e) {
    if (noTable(e)) missingAt = now; else console.warn('[notice-levels] read', e.message)
    return new Map()
  }
}

/** each listed notice with its level (its type's, the kept one, or normal) */
export const withLevels = (list, kept) => (list || []).map((n) => ({ ...n, level: levelOfType(n.type) || kept.get(String(n.id)) || 'normal' }))

// (tests only)
export const _reset = () => { missingAt = 0 }
