// 단계별 모델 전환의 회사 설정 (change model-retry-skill-learning, 12-17 사용자 결정 — 사람별 환경 변수 대신 회사 · 요금제 설정;
// change raise-model-and-learn — 네 단계 대신 회사가 정하는 등급 사다리와 「더 높은 모델로」 켜기 · 하루 횟수, sql/100):
//   - 회사(테넌트)마다 한 행(sql/090 pro_model_retry_settings, 행이 없으면 꺼짐). 관리자가 설정 › 시스템 설정에서 켜고, 네 단계(로컬 프렌티스 ·
//     중간 모델 · Claude Haiku · Claude Opus)의 모델 별칭 · 1회 최대 비용 · 켜기를 정한다. Opus 는 비용이 커서 기본 꺼짐(modelRetry.js STEPS).
//   - 요금제: 사람의 좌석이 그 단계의 모델 등급(lib/plans/catalog.js fast · standard · pro)을 가져야 부른다 — 단계마다 부르기 직전에 다시 읽는다.
//     요금제를 쓰지 않는 설치(PRO_LLM_KEYS 꺼짐)는 등급 제한이 없다.
//   - 보관: 승인 대기 · 끝남 · 멈춤 · 거절 기록은 회사가 정한 날(기본 90일) 뒤 지운다. 저장된(스킬이 된) 기록은 지우지 않는다 — 다음 실행이
//     승인한 절차를 찾는 데 쓰고, 스킬 폴더 자체는 이 정리와 무관하다.
// 서버 메모리에 두지 않는다(여러 대가 같은 행을 읽는다 — 바꾼 설정은 다음 요청부터).
import { checkSettings, DEFAULTS, RETENTION_DAYS } from './modelRetry.js'

const missingTable = (e) => e?.code === '42P01'
const tableError = () => Object.assign(new Error('단계별 모델 전환 설정 테이블이 없어요 — server/sql/090_model_retry.sql 을 먼저 실행해 주세요.'), { status: 503 })

// the company's settings (checked; the defaults — off — when there is no row or no table)
export async function settingsOf(q, tenant) {
  // (every column there is: a database without sql/100 or sql/106 yet reads as raising · learning off)
  const [r] = await q(`select * from pro_model_retry_settings where tenant_id=$1`, [String(tenant)])
    .catch((e) => { if (missingTable(e)) return []; throw e })
  if (!r) return structuredClone(DEFAULTS)
  try {
    return checkSettings({ enabled: r.enabled, steps: r.steps, budget: r.budget, retentionDays: r.retention_days,
      raise: { enabled: r.raise_enabled === true, dayLimit: r.raise_day_limit ?? undefined, learn: r.learn_enabled === true, learnDay: r.learn_day_limit ?? undefined } })
  } catch {
    // (a row an older server wrote that no longer checks: off, never a half-read policy)
    return { ...structuredClone(DEFAULTS), retentionDays: r.retention_days || RETENTION_DAYS }
  }
}

// an administrator's change (checked first; a wrong value is a 400 with the reason)
// verify (lib/raise/ladder.js verifySteps): the rungs against the gateway's models and, for raising, one real try of each — its marks are kept
export async function saveSettings(q, tenant, input, by, { verify = null } = {}) {
  // (whether a rung was tried is this server's to say, never the page's)
  const steps = (Array.isArray(input?.steps) ? input.steps : []).map((x) => (x && typeof x === 'object' ? { ...x, tested: undefined } : x))
  let s = checkSettings({ ...input, steps })
  if (verify) s = { ...s, steps: await verify(s, await settingsOf(q, tenant)) }
  try {
    await q(`insert into pro_model_retry_settings (tenant_id, enabled, steps, budget, retention_days, updated_by, raise_enabled, raise_day_limit, updated_at)
             values ($1,$2,$3::jsonb,$4,$5,$6,$7,$8,now())
             on conflict (tenant_id) do update set enabled=excluded.enabled, steps=excluded.steps, budget=excluded.budget,
               retention_days=excluded.retention_days, updated_by=excluded.updated_by,
               raise_enabled=excluded.raise_enabled, raise_day_limit=excluded.raise_day_limit, updated_at=now()`,
    [String(tenant), s.enabled, JSON.stringify(s.steps), s.budget, s.retentionDays, by || null, s.raise.enabled, s.raise.dayLimit])
  } catch (e) {
    if (missingTable(e)) throw tableError()
    if (e?.code === '42703') throw Object.assign(new Error('등급 설정을 저장할 칸이 없어요 — server/sql/100_raise_model.sql 을 먼저 실행해 주세요.'), { status: 503 })
    throw e
  }
  await q(`update pro_model_retry_settings set learn_enabled=$2, learn_day_limit=$3 where tenant_id=$1 and (learn_enabled, learn_day_limit) is distinct from ($2, $3)`, [String(tenant), s.raise.learn, s.raise.learnDay]).catch((e) => {
    if (e?.code !== '42703') throw e
    if (s.raise.learn) throw Object.assign(new Error('이 기능에 필요한 테이블과 열이 아직 없어요. 설치 담당자에게 server/sql/106_learned_ways.sql 실행을 요청해 주세요.'), { status: 503 })
  })
  return s
}

// The plan tiers of a person's seat in the company (lib/plans: the seat's models — fast · standard · pro), or null where this install
// has no plans (PRO_LLM_KEYS off). A seat that cannot be read throws: the step is then not called (modelRetryRuns.js).
export async function seatTiersOf(tenant, userId) {
  const llmKeys = await import('./llmKeys.js')
  if (!llmKeys.enabled()) return null
  const { subscriptionOf, seatOf } = await import('./plans/apply.js')
  const { catalog } = await import('./plans/catalog.js')
  const sub = await subscriptionOf(tenant)
  const { seat } = await seatOf(tenant, userId, sub)
  return catalog(sub.catalog)?.seats?.[seat]?.models || []
}

// Every company's run records past its retention (its row's days, else 90) — all but the saved ones. One statement: safe to run on
// every server (a second run finds nothing). → how many went
export async function sweepExpired(q, { days = RETENTION_DAYS } = {}) {
  const [{ n }] = await q(`with d as (
      delete from pro_model_retry r where r.state <> 'saved' and not (r.job = 'way' and r.state in ('running', 'watching'))
        and r.created_at < now() - make_interval(days => coalesce((select s.retention_days from pro_model_retry_settings s where s.tenant_id = r.tenant_id), $1))
      returning 1)
    select count(*)::int as n from d`, [days]).catch((e) => { if (missingTable(e)) return [{ n: 0 }]; throw e })
  return n
}
