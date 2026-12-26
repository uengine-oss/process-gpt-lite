// 「부품 문의 답변(가상)」 — the small example of the work screen (change process-board-case-flow, design.md 7절): a step that leaves a Word file with
// listed items (keys of the definition's), a split whose every way carries an expression, and a way only one role may take — on both engines:
//   bpm — a registered definition (proc_def + form_def) and its cases · map — the same process as the company map's own (MAP: what a graph is seeded with)
//   문의 접수(영업 담당) → 답변서 검토(영업 담당, 답변서.docx · 답변일 · 제안 금액 · 납품 방법) → 답변 보내기(영업 담당)
//                                                                        → 특별 조건 협의(영업 팀장) — 영업 팀장만 고른다
//                                                                        → 거부: 끝
// Example data for a development company only: 가나정밀, its people and its customers are invented. As a module only.
import crypto from 'node:crypto'
import { demoBpmn } from './demoBpmn.mjs'

export const PID = 'reply_review_demo'
export const NAME = '부품 문의 답변(가상)'
export const STEP = '답변서 검토', SEND = '답변 보내기', SPECIAL = '특별 조건 협의', INTAKE = '문의 접수'
export const ROLES = { sales: '영업 담당', lead: '영업 팀장' }
const F = (k) => `${PID}_${k}_form`
export const FORM = { intake: F('intake'), review: F('review') }
const FORMS = {
  [F('intake')]: [{ key: 'customer', text: '고객사', type: 'text' }, { key: 'body', text: '문의 내용', type: 'textarea' }],
  // (the decision only — its items are the activity's outputs, drawn by the step's screen)
  [F('review')]: [{ key: 'decision', text: '결정', type: 'radio', items: [{ go: '답변 보내기' }, { special: '특별 조건으로 넘기기' }, { reject: '거부' }] }, { key: 'decision_reason', text: '거부하는 까닭', type: 'textarea' }],
  [F('send')]: [{ key: 'sent', text: '보낸 내용', type: 'textarea' }],
  [F('special')]: [{ key: 'terms', text: '합의한 조건', type: 'textarea' }],
}
export const OUTPUTS = [
  { name: '답변서', format: 'docx', key: 'reply_doc' },
  { name: '답변일', type: 'date', key: 'reply_date' },
  { name: '제안 금액(만 원)', type: 'number', key: 'amount' },
  { name: '납품 방법', type: 'select', options: ['택배', '직접 납품'], key: 'delivery' },
]
const tag = { text: 'text-field', textarea: 'textarea-field', radio: 'radio-field' }
const html = (id, fields) => `<section>\n${fields.map((f) => `  <row-layout name="${id}" alias="" is_multidata_mode="false" v-model="formValues" v-slot="slotProps"><div class="row"><div class="col-sm-12"><${tag[f.type]} name='${f.key}' alias='${f.text}'${f.items ? ` is_dynamic_load='fixed' items='${JSON.stringify(f.items)}'` : ''} disabled='false' readonly='false' v-model="slotProps.modelValue['${f.key}']"></${tag[f.type]}></div></div></row-layout>`).join('\n')}\n</section>`
const act = (id, name, role, form, description, more = {}) => ({ id, name, role, tool: `formHandler:${F(form)}`, type: 'userTask', agent: null, skills: [], process: PID, duration: 1, agentMode: 'none', inputData: [],
  outputData: [name], properties: '{}', attachments: [], checkpoints: [], description, instruction: '', orchestration: null, attachedEvents: [], customProperties: [], ...more })
const seq = (s, t, { cond = '', properties = {} } = {}) => ({ id: `seq_${s}_${t}`, name: cond, source: s, target: t, condition: cond, properties: JSON.stringify(properties) })
const when = (v) => `${F('review')}: decision == '${v}'`
const TEXT = { description: '고객 문의에 답할 문서를 확인하고 금액과 납품 방법을 정한다', instruction: '답변서를 읽고 고객이 물은 것에 모두 답했는지 본다. 금액은 부가세를 뺀 값이다.', checkpoints: ['물은 것에 모두 답했다', '금액과 납품 방법이 답변서와 같다'] }
export const DEFINITION = {
  processDefinitionId: PID, processDefinitionName: NAME, description: '부품 문의를 받아 답변서를 검토하고 보낸다(회사 · 사람 · 규칙은 모두 가상)', data: [],
  roles: Object.values(ROLES).map((name) => ({ name, origin: 'created', default: '', endpoint: '', resolutionRule: '' })),
  events: [{ id: 'start', name: '문의 들어옴', type: 'startEvent', process: PID, role: ROLES.sales, trigger: '', properties: '{}', description: '' }, { id: 'end', name: '끝', type: 'endEvent', process: PID, role: ROLES.sales, trigger: '', properties: '{}', description: '' }],
  skills: [],
  gateways: [{ id: 'gw_reply', name: '어떻게 답하나', type: 'exclusiveGateway', process: PID }],
  activities: [
    act('a_intake', INTAKE, ROLES.sales, 'intake', '문의를 받아 적는다'),
    act('a_review', STEP, ROLES.sales, 'review', TEXT.description, { instruction: TEXT.instruction, checkpoints: TEXT.checkpoints, outputs: OUTPUTS }),
    act('a_send', SEND, ROLES.sales, 'send', '검토한 답변서를 고객에게 보낸다'),
    act('a_special', SPECIAL, ROLES.lead, 'special', '정해진 금액 밖의 조건을 고객과 정한다'),
  ],
  sequences: [seq('start', 'a_intake'), seq('a_intake', 'a_review'), seq('a_review', 'gw_reply'),
    seq('gw_reply', 'a_send', { cond: '정해진 금액 안이면', properties: { conditionFunction: when('go'), way: 'go', priority: 1 } }),
    seq('gw_reply', 'a_special', { cond: '금액이나 조건을 따로 정해야 하면', properties: { conditionFunction: when('special'), way: 'go', priority: 2, roles: [ROLES.lead] } }),
    seq('gw_reply', 'end', { cond: '우리가 다루지 않는 부품이면', properties: { conditionFunction: when('reject'), way: 'reject', priority: 3 } }),
    seq('a_send', 'end'), seq('a_special', 'end')],
}

export async function removeReply(q, tenant) {
  const ids = (await q('select proc_inst_id from bpm_proc_inst where tenant_id=$1 and proc_def_id=$2', [tenant, PID])).map((r) => r.proc_inst_id)
  if (ids.length) {
    await q('delete from events where proc_inst_id = any($1)', [ids]).catch(() => {})
    await q('delete from pro_step_ui where proc_inst_id = any($1)', [ids]).catch(() => {})
    await q('delete from todolist where proc_inst_id = any($1)', [ids])
    await q('delete from bpm_proc_inst where proc_inst_id = any($1)', [ids])
  }
  await q('delete from form_def where proc_def_id=$1 and tenant_id=$2', [PID, tenant])
  await q('delete from proc_def where id=$1 and tenant_id=$2', [PID, tenant])
}
export async function seedReplyDefinition(q, tenant) {
  await removeReply(q, tenant)
  await q(`insert into proc_def (id, name, definition, bpmn, tenant_id, isdeleted, type, is_draft, description, saved_at) values ($1,$2,$3,$4,$5,false,'bpmn',false,$6,now())`, [PID, NAME, DEFINITION, demoBpmn(DEFINITION), tenant, DEFINITION.description])
  for (const [id, fields] of Object.entries(FORMS)) {
    const a = DEFINITION.activities.find((x) => x.tool === `formHandler:${id}`)
    await q(`insert into form_def (uuid, id, html, proc_def_id, activity_id, tenant_id, fields_json) values (gen_random_uuid(),$1,$2,$3,$4,$5,$6)`, [id, html(id, fields), PID, a.id, tenant, JSON.stringify(fields)])
  }
}
const SEOUL = "(now() at time zone 'Asia/Seoul')"
// a case standing at 답변서 검토, held by `holders` (user ids: one, or both the 영업 담당 and the 영업 팀장) · people {sales, lead} · draft: what the agent
// left for the step ({reply_doc: {url, name}, …}) · agent: {orch, mode} the step's agent · draftStatus → {inst, todoId}
export async function seedReplyCase(q, tenant, { people, holders = [people.sales], name = '나래기계 — 베어링 단가 문의', body = '6204 베어링 300개의 단가와 납기를 알려 주세요.', customer = '나래기계', draft = null, agent = null, draftStatus = null, startedMinutesAgo = 0 }) {
  const inst = `${PID}.${crypto.randomUUID()}`, todoId = crypto.randomUUID()
  const roles = [{ name: ROLES.sales, endpoint: [people.sales], default: [people.sales] }, { name: ROLES.lead, endpoint: [people.lead], default: [people.lead] }]
  await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, status, tenant_id, participants, current_activity_ids, role_bindings, variables_data, start_date, updated_at)
           values ($1,$2,$3,'RUNNING',$4,$5,$6,$7,'[]',${SEOUL},now())`, [inst, name, PID, tenant, [...new Set([people.sales, ...holders])], ['a_review'], JSON.stringify(roles)])
  await q(`insert into todolist (id, tenant_id, user_id, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, output, start_date, end_date)
           values (gen_random_uuid(),$1,$2,$3,$3,$4,'a_intake',$5,'DONE',$6,${SEOUL},${SEOUL})`, [tenant, people.sales, inst, PID, INTAKE, { [FORM.intake]: { customer, body } }])
  await q(`insert into todolist (id, tenant_id, user_id, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, start_date, description, draft, agent_orch, agent_mode, draft_status)
           values ($1,$2,$3,$4,$4,$5,'a_review',$6,'IN_PROGRESS',${SEOUL} - make_interval(mins => $7),$8,$9,$10,$11,$12)`, [todoId, tenant, holders.join(','), inst, PID, STEP, startedMinutesAgo, TEXT.instruction, draft ? { [FORM.review]: draft } : null, agent?.orch || null, agent?.mode || null, draftStatus])
  return { inst, todoId }
}

// the same process as the company map keeps it: tasks (a definition's front matter — the same items and keys), the flow, and the way narrowed to a
// role (roles on the way itself)
const front = (o) => `---\nrole: ${o.role}\n${o.outputs ? `outputs:\n${o.outputs.map((x) => `  - name: ${JSON.stringify(x.name)}\n${Object.entries(x).filter(([k]) => k !== 'name').map(([k, v]) => `    ${k}: ${Array.isArray(v) ? `[${v.join(', ')}]` : v}`).join('\n')}`).join('\n')}\n` : ''}---\n${o.text}`
export const MAP_KEY = 'p:reply-review'
export const MAP = {
  tasks: [
    { key: INTAKE, role: ROLES.sales, n: 20, definition_md: front({ role: ROLES.sales, text: '문의를 받아 적는다(가상)' }) },
    { key: STEP, role: ROLES.sales, n: 20, definition_md: front({ role: ROLES.sales, outputs: OUTPUTS, text: `${TEXT.description}(가상)` }) },
    { key: SEND, role: ROLES.sales, n: 14, definition_md: front({ role: ROLES.sales, text: '검토한 답변서를 고객에게 보낸다(가상)' }) },
    { key: SPECIAL, role: ROLES.lead, n: 4, definition_md: front({ role: ROLES.lead, text: '정해진 금액 밖의 조건을 고객과 정한다(가상)' }) },
  ],
  processes: [{ key: MAP_KEY, name: NAME, tasks: [INTAKE, STEP, SEND, SPECIAL], entries: [INTAKE], status: 'suggested', cases: 20 }],
  next: [{ from: INTAKE, to: STEP, p: 1, n: 20 }, { from: STEP, to: SEND, p: 0.7, n: 14 }, { from: STEP, to: SPECIAL, p: 0.2, n: 4, roles: [ROLES.lead] }, { from: STEP, to: '__end__', p: 0.1, n: 2 },
    { from: SEND, to: '__end__', p: 1, n: 14 }, { from: SPECIAL, to: '__end__', p: 1, n: 4 }],
}
