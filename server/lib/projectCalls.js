// 호출 상한 — 바깥 찾기와 비싼 모델 호출을 사람별 · 회사별로 센다 (change project-goals-alignment, data-model.md 3.5 · 독립 검증 A3-1).
// 세는 곳은 테이블 pro_project_call_log 하나라 서버가 여럿이어도 같은 수를 본다. 한 번 부르기 전에 한 줄을 남기고, 남기지 못하면 부르지 않는다
// (세지 못한 채 나가는 것이 없게). 하루 지난 줄은 쓸 때 지운다. 수는 스킬 project-goals 의 rules.json limits 에 있다.
import { config } from '../config.js'
import { transaction } from './projectStore.js'
import { L } from './lang.js'

const DAY = 1440
const fail = (status, message, code) => Object.assign(new Error(message), { status, code })
const whole = (x, max) => (Number.isInteger(x) && x >= 0 && x <= max ? x : null)
// { n, minutes } as the rules say it, or null — no such limit
const capOf = (x) => { const n = whole(x?.n, 100000), minutes = whole(x?.minutes, DAY); return n === null || !minutes ? null : { n, minutes } }
// how long until the next one, in words
export function waitText(seconds) {
  const m = Math.max(1, Math.ceil(seconds / 60)), h = Math.ceil(m / 60)
  return m < 60 ? L(`${m}분 뒤에`, `in ${m} minute${m > 1 ? 's' : ''}`) : L(`약 ${h}시간 뒤에`, `in about ${h} hour${h > 1 ? 's' : ''}`)
}
const spanText = (minutes) => (minutes % DAY === 0 ? L('하루', 'a day') : minutes === 60 ? L('한 시간', 'an hour') : L(`${minutes}분`, `${minutes} minutes`))

// Counts one call and lets it through, or 429 limit (when to try again in words, and seconds in retryAfter). group: a key of the rules' limits
// ({ kinds, person: {n, minutes}, company?: {n, minutes} }); kind: which of its kinds this one is. What cannot be counted: 503 uncounted
export async function countCall({ userId, group, kind, limits }) {
  const G = limits?.[group]
  const kinds = Array.isArray(G?.kinds) ? G.kinds.map(String) : [kind]
  const caps = [['person', capOf(G?.person)], ['company', capOf(G?.company)]].filter(([, c]) => c)
  if (!caps.length) throw fail(503, L('부르는 횟수의 한도가 정해져 있지 않아 하지 않았어요.', "It wasn't done, because no limit is set for it."), 'uncounted')
  let over
  try {
    over = await transaction(async (run) => {
      await run('select pg_advisory_xact_lock(hashtext($1))', [`pro-calls:${config.tenantId}:${group}`])
      await run(`delete from pro_project_call_log where tenant_id=$1 and at < now() - interval '1 day'`, [config.tenantId])
      for (const [who, c] of caps) {
        // (the call that has to grow old before one more fits under the limit)
        const [r] = await run(`select ceil(extract(epoch from at + $4::int * interval '1 minute' - clock_timestamp()))::int as wait from pro_project_call_log
          where tenant_id=$1 and kind = any($2::text[]) and at > clock_timestamp() - $4::int * interval '1 minute' and ($3::uuid is null or user_id=$3) order by at desc, id desc offset $5 limit 1`,
        [config.tenantId, kinds, who === 'person' ? userId : null, c.minutes, Math.max(0, c.n - 1)])
        if (r || c.n === 0) return { who, ...c, wait: Math.max(1, r?.wait ?? c.minutes * 60) }
      }
      await run('insert into pro_project_call_log(tenant_id, user_id, kind, at) values ($1, $2, $3, clock_timestamp())', [config.tenantId, userId, kind])
      return null
    })
  } catch (e) {
    console.warn('[goals] calls', e.message)
    throw fail(503, L('횟수를 세지 못해 하지 않았어요. 잠시 뒤 다시 해 주세요.', "It wasn't done, because it couldn't be counted. Try again in a moment."), 'uncounted')
  }
  if (!over) return
  const when = waitText(over.wait), span = spanText(over.minutes)
  throw Object.assign(fail(429, over.who === 'person'
    ? L(`${span}에 ${over.n}번까지 할 수 있어요. ${when} 다시 해 주세요.`, `Up to ${over.n} times in ${span}. Try again ${when}.`)
    : L(`회사 전체가 ${span}에 ${over.n}번까지 할 수 있어요. ${when} 다시 해 주세요.`, `Your whole company can do this up to ${over.n} times in ${span}. Try again ${when}.`), 'limit'), { retryAfter: over.wait })
}
