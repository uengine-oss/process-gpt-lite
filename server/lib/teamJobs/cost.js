// 아낀 크레딧의 재료: 실행 하나가 쓴 모델 비용. 모델 호출은 일 · 회사 · 사람 꼬리표를 달고 LiteLLM 의 사용 기록에 남는다(lib/usage.js,
// 에이전트의 호출도 같다). 공유한 사람의 예약 실행(job:schedule_run)이 그 실행의 시작부터 끝까지 쓴 몫을 더한다. 꼬리표는 어느 예약인지까지는
// 가르지 않으므로, 같은 사람의 다른 실행과 때가 겹치면 재지 못한 것으로 둔다. 사용 기록이 없는 설치에서도 그렇다(0 이 아니다).
import { q } from '../supa.js'

export async function measure({ query = q } = {}) {
  const [t] = await query(`select to_regclass('litellm."LiteLLM_SpendLogs"') is not null as there`)
  if (!t?.there) return { measured: 0, off: true }
  // (끝나고 2분: LiteLLM 은 몇 초씩 모아 적는다. 하루가 지나도 없으면 재지 못한 것으로 남긴다)
  const rows = await query(`select distinct d.run_id, d.run_from, d.run_to, d.tenant_id, h.user_id from pro_job_deliveries d join pro_job_shares h on h.id = d.share_id
      where d.cost_usd is null and d.run_to < now() - interval '2 minutes' and d.at > now() - interval '1 day'
        and not exists (select 1 from pro_mission_runs r join pro_schedules s on s.id = r.schedule_id where s.user_id::text = h.user_id and r.id <> d.run_id
          and r.started_at < d.run_to + interval '1 minute' and coalesce(r.finished_at, now()) + interval '1 minute' > d.run_from) limit 200`)
  let measured = 0
  for (const r of rows) {
    const [c] = await query(`select sum(spend)::float8 as usd, count(*)::int as n from litellm."LiteLLM_SpendLogs"
        where "startTime" at time zone 'utc' between $1::timestamptz and $2::timestamptz + interval '1 minute' and request_tags ?& $3::text[]`, [r.run_from, r.run_to, ['job:schedule_run', `tenant:${r.tenant_id}`, `user:${r.user_id}`]])
    if (!c?.n) continue
    await query('update pro_job_deliveries set cost_usd = $2 where run_id = $1 and cost_usd is null', [r.run_id, c.usd || 0])
    measured++
  }
  return { measured }
}
