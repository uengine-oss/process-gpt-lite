// 아낀 크레딧의 재료: 실행 하나가 쓴 모델 비용. 실행의 모델 호출은 schedule:<예약 id> 꼬리표를 달고 LiteLLM 의 사용 기록에 남는다
// (lib/usage.js). 그 실행의 시작부터 끝까지의 몫을 더한다. 사용 기록이 없는 설치에서는 재지 못한 것으로 둔다(0 이 아니다).
import { q } from '../supa.js'

export async function measure({ query = q } = {}) {
  const [t] = await query(`select to_regclass('litellm."LiteLLM_SpendLogs"') is not null as there`)
  if (!t?.there) return { measured: 0, off: true }
  // (끝나고 2분: LiteLLM 은 몇 초씩 모아 적는다. 하루가 지나도 없으면 재지 못한 것으로 남긴다)
  const rows = await query(`select distinct d.run_id, d.run_from, d.run_to, h.schedule_id from pro_job_deliveries d join pro_job_shares h on h.id = d.share_id
      where d.cost_usd is null and d.run_to < now() - interval '2 minutes' and d.at > now() - interval '1 day' limit 200`)
  let measured = 0
  for (const r of rows) {
    const [c] = await query(`select sum(spend)::float8 as usd, count(*)::int as n from litellm."LiteLLM_SpendLogs"
        where "startTime" at time zone 'utc' between $1::timestamptz and $2::timestamptz + interval '1 minute' and request_tags ? $3`, [r.run_from, r.run_to, `schedule:${r.schedule_id}`])
    if (!c?.n) continue
    await query('update pro_job_deliveries set cost_usd = $2 where run_id = $1 and cost_usd is null', [r.run_id, c.usd || 0])
    measured++
  }
  return { measured }
}
