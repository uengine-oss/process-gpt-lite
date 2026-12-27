// 정기 작업 나누기의 저장(sql/105_team_shared_jobs.sql) — 관계만 둔다. 작업 · 실행 · 결과는 pro_schedules · pro_mission_runs · pro_messages 에서 읽는다.
// 상태는 모두 조건부로 바꾼다: 서버가 여럿이거나 단추를 두 번 눌러도 한 번만 바뀌고, 바꾼 쪽만 알림을 보낸다.
import { q } from '../supa.js'
import { config } from '../../config.js'
import { mainThread } from '../store.js'

export const T = () => config.tenantId
export const isId = (v) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || ''))
export class JobError extends Error { constructor(status, code, msg) { super(msg); this.status = status; this.code = code } }

// 제공과 그 예약(지워졌으면 s 가 null). 예약의 테넌트가 비어 있으면(옛 예약) 제공의 테넌트로 본다
const SHARE = `select h.*, to_jsonb(s.*) as s from pro_job_shares h left join pro_schedules s on s.id = h.schedule_id and s.user_id::text = h.user_id and coalesce(s.tenant_id, h.tenant_id) = h.tenant_id`
export const shares = ({ live = true } = {}) => q(`${SHARE} where h.tenant_id = $1 ${live ? `and h.state <> 'ended'` : ''} order by h.created_at desc`, [T()])
export const shareById = async (id) => (isId(id) ? (await q(`${SHARE} where h.tenant_id = $1 and h.id = $2`, [T(), id]))[0] || null : null)
export const shareOf = async (scheduleId) => (isId(scheduleId) ? (await q(`${SHARE} where h.tenant_id = $1 and h.schedule_id = $2 and h.state <> 'ended'`, [T(), scheduleId]))[0] || null : null)
export const ownSchedule = async (userId, id) => (isId(id) ? (await q(`select * from pro_schedules where id = $1 and user_id::text = $2 and coalesce(tenant_id, $3) = $3`, [id, String(userId), T()]))[0] || null : null)
export const subsOf = async (shareIds) => (shareIds.length ? q(`select * from pro_job_subs where tenant_id = $1 and share_id = any($2::uuid[]) and ended_at is null order by created_at`, [T(), shareIds]) : [])
export const deliveriesOf = async (shareIds) => (shareIds.length ? q(`select share_id, saved, cost_usd, at from pro_job_deliveries where tenant_id = $1 and share_id = any($2::uuid[])`, [T(), shareIds]) : [])
export const asksOf = async (shareIds) => (shareIds.length ? q(`select * from pro_job_asks where tenant_id = $1 and share_id = any($2::uuid[]) and state = 'asked' order by created_at`, [T(), shareIds]) : [])

// 결과가 가는 방: 메인 채팅이면 'chat', 프로젝트 등 다른 방이면 그 종류(나눌 수 없다)
export async function roomOf(s) {
  if (!s?.thread_id || String(s.thread_id) === String((await mainThread(s.user_id)).id)) return 'chat'
  return (await q('select kind from pro_threads where id = $1', [s.thread_id]))[0]?.kind || 'chat'
}

// 정해진 때에 돈 실행 가운데 결과를 올린 것(손으로 돌린 시험 실행은 아니다)과 그 결과 메시지, 새것부터
export const resultsOf = (scheduleId, { since, limit = 1, runId = null }) => q(`select r.id, r.started_at, r.finished_at, r.result, r.trigger, m.id as message_id, m.thread_id, m.content
    from pro_mission_runs r join pro_messages m on m.id::text = r.result->>'said'
    where r.schedule_id = $1 and r.status = 'done' and r.trigger in ('cron', 'retry') and r.started_at >= $2 ${runId ? 'and r.id = $4' : ''}
    order by r.started_at desc limit $3`, [scheduleId, since, limit, ...(runId ? [runId] : [])])
// 실행이 쓴 도구를 빠짐없이 적은 기록이 있나(메시지의 work 는 30개에서 잘리고, 「변동 없음」에는 메시지가 없다). 없으면 보내지도 보이지도 않는다
export const toolsKnown = (run) => Array.isArray(run?.result?.tools)
export const toolsOf = (run) => [...(run?.result?.tools || []), ...(run?.content?.work || []).map((w) => w?.tool)].filter(Boolean)

export const setState = async (id, from, state, reason) => (await q(`update pro_job_shares set state = $3, reason = $4, ended_at = case when $3 = 'ended' then now() end
    where id = $1 and state = any($2::text[]) returning *`, [id, from, state, reason || null]))[0] || null
export const endSub = async (id, reason) => (await q('update pro_job_subs set ended_at = now(), reason = $2 where id = $1 and ended_at is null returning *', [id, reason]))[0] || null
