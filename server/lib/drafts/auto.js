// 단계가 열리면 그 파일의 초안을 저절로 쓴다 — 정의가 남길 것에 auto 를 적은 단계만(outputs: [{name, format, key, auto: true}]) (change company-process-examples D7).
// 여느 정의에는 없는 표시라 지금 있는 프로세스는 그대로다. 사람이 누른 「초안 쓰기」와 같은 길(work.js writeDocument — 맡은 사람의 자격 · 이름 · 말)로 쓰고, 내지는 않는다.
// 서버가 여럿이어도: 쓰는 자리는 그 할 일의 lease_until 하나, 몇 번 해 보았는지는 그 할 일의 agent_config.auto_draft 에 있다(세 번까지, 사이를 벌려). 사람이 파일을 지웠거나
// 올린 단계 · 에이전트가 하는 단계 · 이미 문서가 있는 단계는 건드리지 않는다.
import { config } from '../../config.js'
import { q } from '../supa.js'
import { asUser } from '../lang.js'
import { forEachTenant } from '../tenant.js'
import { statusSql } from '../enums.js'

export const TRIES = 3, AT_ONCE = 2
const WAIT_S = [60, 300, 900]
export const tickMs = () => Number(process.env.PRO_DRAFT_TICK_MS ?? 5000)
const MARK = 'auto_draft'
const AUTO = `'[{"auto": true}]'::jsonb`

// the steps waiting for their first draft, oldest first — opened in the last two weeks (an old open case is not written for all at once)
// slow: only the formats that take long (a video), or only the others — read apart, so a video never keeps another company's document waiting
export const SLOW = ['mp4', 'webm']
export const due = (limit = AT_ONCE, slow = null) => q(`
  select t.id::text as id, t.user_id, (t.agent_config->$2->>'tries')::int as tries from todolist t
    left join pro_case_steps s on s.todo_id::text = t.id::text
    left join proc_def d on d.id = t.proc_def_id and d.tenant_id = t.tenant_id
    join bpm_proc_inst i on i.proc_inst_id = t.proc_inst_id and i.tenant_id = t.tenant_id and not coalesce(i.is_deleted, false) and i.status::text = 'RUNNING'
   where t.tenant_id = $1 and ${statusSql('t.')} = 'IN_PROGRESS' and coalesce(t.agent_orch::text, 'none') like 'none%' and coalesce(t.start_date at time zone 'Asia/Seoul', t.updated_at) > now() - interval '14 days'
     and (t.lease_until is null or t.lease_until < now()) and coalesce(t.draft_status::text, '') not in ('STARTED', 'FB_REQUESTED')
     and (t.draft is null or jsonb_typeof(t.draft) <> 'object' or t.draft = '{}'::jsonb)
     and coalesce((t.agent_config->$2->>'tries')::int, 0) < $3 and coalesce((t.agent_config->$2->>'next')::timestamptz, now()) <= now()
     and coalesce(s.act->'outputs', (select a->'outputs' from jsonb_array_elements(d.definition->'activities') a where a->>'id' = t.activity_id limit 1)) @> ${AUTO}
     and ($5::boolean is null or $5 = exists (select 1 from jsonb_array_elements(coalesce(s.act->'outputs', (select a->'outputs' from jsonb_array_elements(d.definition->'activities') a where a->>'id' = t.activity_id limit 1))) o where o->>'auto' = 'true' and lower(o->>'format') = any($6)))
   order by t.updated_at limit $4`, [config.tenantId, MARK, TRIES, limit, slow, SLOW])

// one try is taken on the row itself before it begins: two servers cannot both take it, a server that dies has used one
async function take(t) {
  const n = t.tries || 0
  const [r] = await q(`update todolist set agent_config = coalesce(agent_config, '{}'::jsonb) || jsonb_build_object($2::text, jsonb_build_object('tries', $3::int, 'next', now() + make_interval(secs => $4)))
                        where id::text=$1 and tenant_id=$5 and coalesce((agent_config->$2->>'tries')::int, 0) = $6 and user_id is not distinct from $7 and (draft is null or jsonb_typeof(draft) <> 'object' or draft = '{}'::jsonb) and (lease_until is null or lease_until < now()) returning id`,
  [t.id, MARK, n + 1, WAIT_S[Math.min(n, WAIT_S.length - 1)], config.tenantId, n, t.user_id])
  return !!r
}
async function personOf(t) {
  const ids = String(t.user_id || '').split(',').map((x) => x.trim()).filter(Boolean)
  const [u] = ids.length ? await q('select id::text as id, email, username as name from users where tenant_id=$1 and not coalesce(is_agent,false) and id::text = any($2) order by array_position($2, id::text) limit 1', [config.tenantId, ids]) : []
  return u || null
}
// → how many were begun
export async function tick(deps = {}, slow = null) {
  let n = 0
  const W = deps.work || await import('../boards/work.js')
  for (const t of await due(AT_ONCE, slow)) {
    const me = await personOf(t)
    if (!me || !await take(t)) continue
    n++
    await asUser(me.id, () => W.writeDocument(me, t.id, { quiet: true }, deps)).catch((e) => console.warn('[drafts] auto', t.id, e.message))
  }
  return n
}
export function startAutoDrafts() {
  if (!(tickMs() > 0)) return null
  const on = new Set()
  const go = async (slow) => { if (on.has(slow)) return; on.add(slow); try { await forEachTenant(() => tick({}, slow), 'step_draft') } catch (e) { console.warn('[drafts] auto', e.message) } finally { on.delete(slow) } }
  const t = setInterval(() => { go(false); go(true) }, tickMs())
  t.unref?.()
  return t
}
