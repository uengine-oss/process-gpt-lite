// Where a person's browser tasks run by default (설정 › 계정 › 내 컴퓨터의 에이전트 「브라우저 작업 위치」, sql/076 pro_profile.browser_where):
//   'pc'     — their PC's browser when their desktop app is on (each PC's own 「브라우저 작업은 이 PC에서」 decides which tasks: lib/browserRemote.js
//              routeOf), else this server's. The default, as before.
//   'server' — this server's browser even with the PC on (2026-12-02 사용자: 「pc 에 연결된 브라우저에서 동작하길 원치 않고 서버 파드에서
//              돌리고 싶은 경우도 지원」).
// One task can go elsewhere by itself: the person's words for it (browser_task where — lib/agent.js) or 「서버에서 이어서」 on a running card
// (lib/browser.js moveToServer). That choice wins over this one. Changing this never makes a PC take more: a PC takes a task only by its own
// setting (changed only on that PC), so this setting can only move tasks off the PC — which is why it may be changed from any device.
// Read when a task starts (kept a minute: another replica's change shows within it). Without the column (sql/076 not run yet) everyone is
// 'pc' and a change is refused (503 no_column) — never a change said to be saved that is not. A missing column is looked for again after
// a minute: sql/076 run after the deploy turns the setting on without a restart (review 2026-12-02 #3).
import { q } from './supa.js'
import { L } from './lang.js'

export const WHERE = ['pc', 'server']
const CACHE_MS = 60_000
const cache = new Map() // userId → { where, at }
let noColumnAt = 0 // (when the column was found missing: read as 'pc' without asking each time — for CACHE_MS)
const noColumn = () => noColumnAt > 0 && Date.now() - noColumnAt < CACHE_MS

const UNDEFINED_COLUMN = '42703'

// the person's choice now → 'pc' | 'server'
export async function personWhere(userId) {
  if (!userId) return 'pc'
  const id = String(userId)
  const c = cache.get(id)
  if (c && Date.now() - c.at < CACHE_MS) return c.where
  if (noColumn()) return 'pc'
  try {
    const [r] = await q('select browser_where from pro_profile where user_id=$1', [id])
    const where = r?.browser_where === 'server' ? 'server' : 'pc'
    cache.set(id, { where, at: Date.now() })
    if (cache.size > 5000) cache.delete(cache.keys().next().value)
    return where
  } catch (e) {
    if (e?.code === UNDEFINED_COLUMN) { noColumnAt = Date.now(); return 'pc' }
    // (the database did not answer: as before — the PC when it is on)
    console.warn('[browser-where] read', e.message)
    return 'pc'
  }
}

// whether the choice can be kept (the column is there), as last seen within the minute
export const canKeep = () => !noColumn()

// → 'pc' | 'server' as kept. Throws { status: 400 } for another value, { status: 503, code: 'no_column' } without the column.
export async function setPersonWhere(user, where) {
  if (!WHERE.includes(where)) throw Object.assign(new Error(`where: ${WHERE.join(' | ')}`), { status: 400 })
  const id = String(user.id)
  try {
    // (null for the default: a row that never chose stays as it was)
    await q(`insert into pro_profile(user_id, email, browser_where) values ($1, $2, $3)
      on conflict (user_id) do update set browser_where = excluded.browser_where`, [id, user.email || null, where === 'server' ? 'server' : null])
  } catch (e) {
    if (e?.code === UNDEFINED_COLUMN) {
      noColumnAt = Date.now()
      throw Object.assign(new Error(L('브라우저 작업 위치를 저장할 곳이 아직 없어요(데이터베이스 076). 관리자에게 알려 주세요.',
        'There is nowhere to save where browser tasks run yet (database 076). Tell your administrator.')), { status: 503, code: 'no_column' })
    }
    throw e
  }
  noColumnAt = 0
  cache.set(id, { where, at: Date.now() })
  return where
}

// (tests)
export function _forget() { cache.clear(); noColumnAt = 0 }
// (tests) as if the column had been found missing ms ago
export function _missingSince(ms) { noColumnAt = Date.now() - ms }
