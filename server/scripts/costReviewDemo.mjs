// 「클라우드 비용 점검(가상)」 — the example process of the work screen (change process-board-first-workitem-view): a registered process
// definition in the shape Process GPT's designer saves (proc_def.definition + form_def) with agent steps and a draft step, and fictional cases
// where its engine would have left them — modelled on the PO's 12-25 recording (a cost analysis case that sat at 「비용 분석」 for a year: the
// step was done and the next one never started). Example data for a development or demo company only (every company · person · number in it
// is fictional); the product never writes these tables.
//   점검 요청(요청자, 신청 양식) → 비용 수집(에이전트) → 비용 분석(에이전트) → [갈림길 비용 초과?] 예: 담당자 확인(재무 담당 — 에이전트가 초안,
//   체크포인트 셋, 승인 · 다시 분석) · 아니요: 끝 → 승인: 팀 공유(에이전트) → 끝 · 다시 분석: 비용 분석으로
// Also 「비품 신청(가상)」 · 「출장 정산(가상)」: two small definitions saved by Classic's BPMN converter (definition.description is its placeholder
// 'process.description' — the board's card must not show it), and a hub with several processes to order.
//   node scripts/costReviewDemo.mjs --tenant <회사> [--people requester=<id>,finance=<id>,other=<id>] [--remove]
// As a module: seedCostDefinitions(q, tenant) · seedCostInstances(q, tenant, people) · removeCost(q, tenant)
import crypto from 'node:crypto'
import { demoBpmn } from './demoBpmn.mjs'

export const PID = 'cloud_cost_review_demo'
export const SMALL = ['office_supply_demo', 'trip_expense_demo']
const F = (k) => `${PID}_${k}_form`
export const CHECKPOINTS = ['초과 원인을 서비스별로 적었다', '다음 달 예상 비용을 적었다', '절감 방안을 하나 이상 적었다']
export const FORMS = {
  [F('request')]: [{ key: 'account', text: '점검 대상 계정', type: 'text' }, { key: 'limit', text: '기준 금액(만 원)', type: 'number' }],
  [F('collect')]: [{ key: 'collect_report', text: '비용 수집 결과', type: 'textarea' }],
  [F('analyze')]: [{ key: 'analysis', text: '비용 분석 보고서', type: 'textarea' }, { key: 'over', text: '기준 초과', type: 'radio', items: [{ 예: '예' }, { 아니요: '아니요' }] }],
  [F('review')]: [{ key: 'review', text: '확인 의견', type: 'textarea' }, { key: 'action', text: '결정', type: 'radio', items: [{ 승인: '승인' }, { '다시 분석': '다시 분석' }] }],
  [F('share')]: [{ key: 'shared', text: '공유한 곳', type: 'text' }],
}
const tag = { text: 'text-field', number: 'text-field', select: 'select-field', radio: 'radio-field', textarea: 'textarea-field' }
function html(formId, alias, fields) {
  const cell = (f) => {
    const t = tag[f.type] || 'text-field'
    const items = f.items ? ` is_dynamic_load='fixed' items='${JSON.stringify(f.items)}'` : ''
    const type = t === 'text-field' ? ` type='${f.type === 'number' ? 'number' : 'text'}'` : ''
    return `<${t} name='${f.key}' alias='${f.text}'${type}${items} disabled='false' readonly='false' v-model="slotProps.modelValue['${f.key}']"></${t}>`
  }
  return `<section>\n${fields.map((f) => `  <row-layout name="${formId}" alias="${alias}" is_multidata_mode="false" v-model="formValues" v-slot="slotProps">
    <div class="row"><div class="col-sm-12">${cell(f)}</div></div>
  </row-layout>`).join('\n')}\n</section>`
}
export const ROLES = { requester: '요청자', collector: '비용 수집 에이전트', analyst: '비용 분석 에이전트', finance: '재무 담당', sharer: '공유 에이전트' }
const act = (id, name, role, form, { description = '', instruction = '', agentMode = 'none', orchestration = null, checkpoints = [] } = {}) => ({
  id, name, role, tool: `formHandler:${F(form)}`, type: 'userTask', agent: null, skills: [], process: PID, duration: 1, agentMode, inputData: [], outputData: [name],
  properties: '{}', attachments: [], checkpoints, description, instruction, orchestration, attachedEvents: [], customProperties: [] })
const seq = (s, t, condition = '') => ({ id: `seq_${s}_${t}`, name: condition ? condition.split("'")[1] : '', source: s, target: t, condition, properties: '{}' })
export const DEFINITION = {
  processDefinitionId: PID,
  processDefinitionName: '클라우드 비용 점검(가상)',
  description: '에이전트가 클라우드 비용을 모아 분석하고, 기준을 넘으면 재무 담당이 에이전트 초안을 확인해 승인한다(회사 · 계정 · 금액은 모두 가상)',
  data: [],
  roles: Object.values(ROLES).map((name) => ({ name, origin: 'created', default: '', endpoint: '', resolutionRule: '' })),
  events: [{ id: 'start', name: '점검 시작', type: 'startEvent', process: PID, role: ROLES.requester, trigger: '', properties: '{}', description: '' },
    { id: 'end', name: '점검 끝', type: 'endEvent', process: PID, role: ROLES.requester, trigger: '', properties: '{}', description: '' }],
  skills: [],
  gateways: [{ id: 'gw_over', name: '비용 초과 여부 확인', type: 'exclusiveGateway', process: PID }, { id: 'gw_action', name: '결정?', type: 'exclusiveGateway', process: PID }],
  activities: [
    act('a_request', '점검 요청', ROLES.requester, 'request', { description: '점검할 계정과 기준 금액을 적는다' }),
    act('a_collect', '비용 수집', ROLES.collector, 'collect', { description: '클라우드 콘솔에서 지난주 비용을 서비스별로 모은다', agentMode: 'complete', orchestration: 'deepagents' }),
    act('a_analyze', '비용 분석', ROLES.analyst, 'analyze', { description: '서비스별 증감과 기준 초과 여부를 분석한다', agentMode: 'complete', orchestration: 'deepagents' }),
    act('a_review', '담당자 확인', ROLES.finance, 'review', {
      description: '기준을 넘은 주의 비용을 재무 담당이 확인한다',
      instruction: '비용 분석 보고서를 읽고 초과 원인 · 다음 달 예상 비용 · 절감 방안을 확인 의견으로 정리해 승인하세요. 근거가 모자라면 「다시 분석」을 고르세요.',
      agentMode: 'draft', orchestration: 'deepagents', checkpoints: CHECKPOINTS }),
    act('a_share', '팀 공유', ROLES.sharer, 'share', { description: '확인한 결과를 팀 채널에 공유한다', agentMode: 'complete', orchestration: 'deepagents' }),
  ],
  sequences: [seq('start', 'a_request'), seq('a_request', 'a_collect'), seq('a_collect', 'a_analyze'), seq('a_analyze', 'gw_over'),
    seq('gw_over', 'a_review', "over == '예'"), seq('gw_over', 'end', "over == '아니요'"), seq('a_review', 'gw_action'),
    seq('gw_action', 'a_share', "action == '승인'"), seq('gw_action', 'a_analyze', "action == '다시 분석'"), seq('a_share', 'end')],
}
// the two small ones — as Classic's BPMN converter saves them: definition.description is its placeholder, the words (if any) in shortDescription
const small = (id, name, short) => ({
  processDefinitionId: id, processDefinitionName: name, description: 'process.description', ...(short ? { shortDescription: { text: short } } : {}), data: [],
  roles: [{ name: '신청자', origin: 'created', default: '', endpoint: '', resolutionRule: '' }],
  events: [{ id: 'start', name: '시작', type: 'startEvent', process: id, role: '신청자' }, { id: 'end', name: '끝', type: 'endEvent', process: id, role: '신청자' }],
  gateways: [], activities: [{ id: 'a_ask', name: '신청', role: '신청자', tool: '', type: 'userTask', agentMode: 'none', checkpoints: [], description: '', instruction: '' }],
  sequences: [seq('start', 'a_ask'), seq('a_ask', 'end')],
})
export const SMALL_DEFS = [small(SMALL[0], '비품 신청(가상)', ''), small(SMALL[1], '출장 정산(가상)', '출장비를 영수증과 함께 정산한다(가상)')]

export async function seedCostDefinitions(q, tenant) {
  await q('delete from proc_def where id = any($1::text[]) and tenant_id=$2', [[PID, ...SMALL], tenant])
  // (with the XML Process GPT's designer would save with it — the board's 「BPMN」 view draws it: scripts/demoBpmn.mjs)
  await q(`insert into proc_def (id, name, definition, bpmn, tenant_id, isdeleted, type, is_draft, description, saved_at) values ($1,$2,$3,$6,$4,false,'bpmn',false,$5, now() - interval '2 days')`,
    [PID, DEFINITION.processDefinitionName, DEFINITION, tenant, DEFINITION.description, demoBpmn(DEFINITION)])
  // (saved after the cost review: in the definitions' own order they come first — the hub orders by what moved last, not by that)
  for (const d of SMALL_DEFS) {
    await q(`insert into proc_def (id, name, definition, bpmn, tenant_id, isdeleted, type, is_draft, description, saved_at) values ($1,$2,$3,$5,$4,false,'bpmn',false,null, now())`,
      [d.processDefinitionId, d.processDefinitionName, d, tenant, demoBpmn(d)])
  }
  for (const [fid, fields] of Object.entries(FORMS)) {
    const a = DEFINITION.activities.find((x) => x.tool === `formHandler:${fid}`)
    await q('delete from form_def where id=$1 and tenant_id=$2', [fid, tenant])
    await q(`insert into form_def (uuid, id, html, proc_def_id, activity_id, tenant_id, fields_json) values (gen_random_uuid(),$1,$2,$3,$4,$5,$6)`,
      [fid, html(fid, a.name, fields), PID, a.id, tenant, JSON.stringify(fields.map((f) => ({ ...f, disabled: 'false', readonly: 'false' })))])
  }
}

// what the agents wrote (fictional numbers)
const COLLECT = (acct) => `## ${acct} — 지난주 비용(가상)\n\n| 서비스 | 지난주(만 원) | 그 전 주 | 증감 |\n|---|---|---|---|\n| 컴퓨트 | 312 | 248 | +26% |\n| 스토리지 | 96 | 91 | +5% |\n| 데이터 전송 | 74 | 38 | +95% |\n| 관리형 DB | 120 | 118 | +2% |\n| 합계 | 602 | 495 | +22% |\n\n- 수집 시각 기준 청구 내역이며, 할인 · 크레딧은 빼지 않은 금액입니다.\n- 컴퓨트는 서버 42대(그 전 주 36대) — 늘어난 6대는 모두 성능 시험 태그가 붙어 있어요.\n- 데이터 전송의 대부분은 백업 버킷에서 다른 지역으로 나간 양이에요.\n- 관리형 DB 는 지난달과 같은 사양이라 거의 그대로예요.`
const ANALYSIS = (acct) => `## ${acct} 비용 분석(가상)\n\n- 합계 602만 원으로 기준 500만 원을 **102만 원 넘었어요**(+22%).\n- 가장 크게 늘어난 것은 **데이터 전송(+95%)** — 새 백업 작업이 매일 밤 다른 지역으로 전체 복사를 하고 있어요. 바뀐 부분만 복사하면 이 몫은 대부분 줄어요.\n- 컴퓨트 +26%는 성능 시험용 서버 6대가 주말에도 켜져 있었던 영향이에요. 시험이 없는 시간에 꺼 두면 주에 약 40만 원이 줄어요.\n- 스토리지와 관리형 DB 는 거의 그대로예요.\n- 이 추세면 다음 달 비용은 약 **2,580만 원**으로 예상돼요(이번 달 2,150만 원).`
const DRAFT_REVIEW = '기준 초과 102만 원(+22%)을 확인했습니다.\n\n1) 초과 원인 — 데이터 전송 +95%(백업 작업의 지역 간 전체 복사), 컴퓨트 +26%(시험 서버 6대 주말 가동).\n2) 다음 달 예상 — 약 2,580만 원(이번 달 2,150만 원).'
export const DEALS = [
  { key: 'review_mine', name: '12월 3주 · 운영 계정(가상)', at: ['a_review'], hours: 20, draft: true, holder: 'finance' },
  { key: 'stuck', name: '12월 2주 · 개발 계정(가상)', at: ['a_analyze'], stuck: true, hours: 9 * 24 },
  { key: 'running', name: '12월 3주 · 분석 계정(가상)', at: ['a_analyze'], hours: 3, running: true },
  { key: 'queued', name: '12월 3주 · 배치 계정(가상)', at: ['a_analyze'], hours: 30 },
  { key: 'failed', name: '12월 3주 · 데이터 계정(가상)', at: ['a_collect'], hours: 12, failed: true },
  { key: 'review_other', name: '12월 1주 · 운영 계정(가상)', at: ['a_review'], hours: 60, holder: 'other' },
  { key: 'done', name: '11월 4주 · 운영 계정(가상)', completed: true, hours: 50 },
]
const ORDER = ['a_request', 'a_collect', 'a_analyze', 'a_review', 'a_share']
const A = (aid) => DEFINITION.activities.find((a) => a.id === aid)
const formOf = (aid) => A(aid).tool.slice('formHandler:'.length)
// the agents' user ids: one set per company (users.id is one key across companies)
const uid = (s) => { const h = crypto.createHash('md5').update(s).digest('hex'); return `${h.slice(0, 8)}-${h.slice(8, 12)}-4${h.slice(13, 16)}-8${h.slice(17, 20)}-${h.slice(20, 32)}` }
export const agentIds = (tenant) => Object.fromEntries(['collector', 'analyst', 'sharer'].map((k) => [k, uid(`cost-demo-agent:${tenant}:${k}`)]))

// people: {requester, finance, other} → user ids. The agents are users of the company (users.is_agent) like Process GPT's.
// orch: the work items' agent_orch — 'deepagents' as a real company has it; tests and recordings pass another name so that an agent worker
// running against the same database (a developer's deepagents) does not take the made-up cases (they are still agent steps to Lite).
export async function seedCostInstances(q, tenant, people, { orch = 'deepagents' } = {}) {
  const AGENT_IDS = agentIds(tenant)
  for (const [k, id] of Object.entries(AGENT_IDS)) {
    await q(`insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,true) on conflict (id) do nothing`, [id, `${k}-${tenant}@agents.example.test`, ROLES[k], tenant]).catch(() => {})
  }
  const holderOf = (aid, d) => {
    const role = A(aid).role
    if (role === ROLES.requester) return people.requester
    if (role === ROLES.finance) return d?.holder === 'other' ? people.other : people.finance
    return AGENT_IDS[Object.keys(ROLES).find((k) => ROLES[k] === role)]
  }
  const bindings = Object.entries(ROLES).map(([k, name]) => ({ name, endpoint: [k === 'requester' ? people.requester : k === 'finance' ? people.finance : AGENT_IDS[k]], default: [] }))
  const made = []
  for (const d of DEALS) {
    const inst = `${PID}.${crypto.randomUUID()}`
    const acct = d.name.split(' · ')[1]
    const at = d.completed ? [] : d.at
    const passed = d.completed ? ORDER : ORDER.slice(0, Math.min(...at.map((a) => ORDER.indexOf(a))) + (d.stuck ? 1 : 0))
    const parts = [...new Set([people.requester, people.finance, ...(d.holder === 'other' ? [people.other] : [])].filter(Boolean))]
    await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, status, tenant_id, participants, current_activity_ids, role_bindings, start_date, end_date, updated_at)
             values ($1,$2,$3,$4,$5,$6,$7,$8, (now() at time zone 'Asia/Seoul') - make_interval(hours => $9::int + 30), $10, now() - make_interval(hours => $9::int))`,
    [inst, d.name, PID, d.completed ? 'COMPLETED' : 'RUNNING', tenant, parts, at, JSON.stringify(bindings), d.hours,
      d.completed ? new Date(Date.now() - d.hours * 3600e3).toISOString().replace('T', ' ').slice(0, 19) : null])
    let k = passed.length + (d.stuck ? 0 : 1)
    for (const a of passed) {
      const vals = a === 'a_request' ? { account: acct, limit: 500 } : a === 'a_collect' ? { collect_report: COLLECT(acct) }
        : a === 'a_analyze' ? { analysis: ANALYSIS(acct), over: '예' } : a === 'a_review' ? { review: `${DRAFT_REVIEW}\n3) 절감 — 시험 서버 야간 · 주말 중지.`, action: '승인' } : { shared: '#재무팀(가상)' }
      const agent = A(a).agentMode !== 'none'
      await q(`insert into todolist (id, tenant_id, user_id, username, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, output, start_date, end_date, agent_orch, agent_mode, updated_at)
               values (gen_random_uuid(), $1, $2, $10, $3, $3, $4, $5, $6, 'DONE', $7, (now() at time zone 'Asia/Seoul') - make_interval(hours => $8::int + $9::int * 4), (now() at time zone 'Asia/Seoul') - make_interval(hours => $8::int + ($9::int - 1) * 4), $11, $12::agent_mode, now() - make_interval(hours => $8::int + ($9::int - 1) * 4))`,
      [tenant, holderOf(a, d), inst, PID, a, A(a).name, { [formOf(a)]: vals }, d.hours, k--, agent ? A(a).role : null, agent ? orch : null, agent ? (A(a).agentMode === 'draft' ? 'DRAFT' : 'COMPLETE') : null])
    }
    if (!d.stuck) {
      for (const a of at) {
        const agent = A(a).agentMode !== 'none'
        const draftStep = A(a).agentMode === 'draft'
        const draft = d.draft ? { [formOf(a)]: { review: DRAFT_REVIEW, action: '승인', checkpointCheck: { met: CHECKPOINTS.slice(0, 2), unmet: CHECKPOINTS.slice(2), notes: { [CHECKPOINTS[2]]: '분석 보고서에 절감 방안이 없어요' } } } } : null
        await q(`insert into todolist (id, tenant_id, user_id, username, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, start_date, agent_orch, agent_mode, draft, draft_status, consumer, lease_until, updated_at)
                 values (gen_random_uuid(), $1, $2, $8, $3, $3, $4, $5, $6, 'IN_PROGRESS', (now() at time zone 'Asia/Seoul') - make_interval(hours => $7::int), $9, $10::agent_mode, $11, $12::draft_status, $13, $14, now() - make_interval(hours => $7::int))`,
        [tenant, holderOf(a, d), inst, PID, a, A(a).name, d.hours, draftStep ? null : agent ? A(a).role : null, agent ? orch : null, agent ? (draftStep ? 'DRAFT' : 'COMPLETE') : null,
          draft, d.failed ? 'FAILED' : d.running ? 'STARTED' : draft ? 'COMPLETED' : null, d.running ? 'worker-demo' : null, d.running ? new Date(Date.now() + 600e3).toISOString() : null])
      }
    }
    made.push({ key: d.key, inst, name: d.name, at })
  }
  return made
}

export async function removeCost(q, tenant) {
  const ids = (await q(`select proc_inst_id from bpm_proc_inst where tenant_id=$1 and lower(proc_def_id) = any($2::text[])`, [tenant, [PID, ...SMALL]])).map((r) => r.proc_inst_id)
  if (ids.length) {
    await q('delete from pro_instance_projects where proc_inst_id = any($1::text[])', [ids]).catch(() => {})
    await q(`delete from notifications where url like any(select '/routines/' || x || '%' from unnest($1::text[]) x)`, [ids]).catch(() => {})
    await q('delete from todolist where proc_inst_id = any($1::text[])', [ids])
    await q('delete from bpm_proc_inst where proc_inst_id = any($1::text[])', [ids])
  }
  await q('delete from form_def where proc_def_id=$1 and tenant_id=$2', [PID, tenant])
  await q('delete from proc_def where id = any($1::text[]) and tenant_id=$2', [[PID, ...SMALL], tenant])
  await q('delete from users where id = any($1::uuid[]) and tenant_id=$2', [Object.values(agentIds(tenant)), tenant]).catch(() => {})
}

// ---- as a script ----
if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2)
  const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null }
  const tenant = arg('--tenant')
  if (!tenant) { console.error('usage: node scripts/costReviewDemo.mjs --tenant <tenant> [--people requester=<id>,finance=<id>,other=<id>] [--remove]'); process.exit(2) }
  const { q, pool } = await import('../lib/supa.js')
  if (argv.includes('--remove')) { await removeCost(q, tenant); console.log('removed', PID, 'from', tenant) } else {
    await seedCostDefinitions(q, tenant)
    console.log('seeded', PID, 'in', tenant)
    const spec = arg('--people')
    if (spec) console.log('instances', (await seedCostInstances(q, tenant, Object.fromEntries(spec.split(',').map((x) => x.split('='))))).length)
  }
  await pool.end()
}
