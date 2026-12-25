// 「영업 관리(가상)」 — the example process of the process board (change process-kanban-sales-example): a registered process definition in
// the shape Process GPT's designer saves (proc_def.definition + form_def), and a few fictional instances where its engine would have left
// them — so a board has something to show. Example data for a development or demo company only (every company · person in it is fictional);
// the product never writes these tables (a board only reads them).
//   리드 접수(영업 담당, 신청 양식) → 상담 · 요구 파악(영업 담당) → [병렬] 제안 · 데모(프리세일즈) ∥ 보안 검토(보안 담당) → 견적(영업 담당)
//   → 계약 승인(영업 팀장, 승인 · 반려) → 승인: 계약 체결(영업 담당) · 반려: 견적으로 → 끝
//   node scripts/salesBoardDemo.mjs --tenant <회사> [--instances sales=<id>,presales=<id>,security=<id>,lead=<id>] [--remove]
// As a module: seedSalesDefinition(q, tenant) · seedSalesInstances(q, tenant, people) · removeSales(q, tenant) — tests and the demo use it.
import crypto from 'node:crypto'
import { demoBpmn } from './demoBpmn.mjs'

export const PID = 'sales_mgmt_demo'
const F = (k) => `${PID}_${k}_form`
export const FORMS = {
  [F('lead')]: [
    { key: 'company', text: '회사명', type: 'text' },
    { key: 'contact', text: '담당자 이름', type: 'text' },
    { key: 'product', text: '관심 제품', type: 'select', items: [{ 'Process GPT Lite': 'Process GPT Lite' }, { 'Process GPT': 'Process GPT' }, { 'AX 컨설팅': 'AX 컨설팅' }, { 교육: '교육' }] },
    { key: 'size', text: '예상 규모(만 원)', type: 'number' },
    { key: 'need', text: '요청 내용', type: 'textarea' },
  ],
  [F('discovery')]: [{ key: 'notes', text: '상담 메모', type: 'textarea' }],
  [F('demo')]: [{ key: 'demo_result', text: '데모 결과', type: 'textarea' }],
  [F('security')]: [{ key: 'security_result', text: '보안 검토 결과', type: 'textarea' }],
  [F('quote')]: [{ key: 'amount', text: '견적 금액(만 원)', type: 'number' }, { key: 'discount', text: '할인율(%)', type: 'number' }],
  [F('approve')]: [{ key: 'decision', text: '계약 승인', type: 'radio', items: [{ 승인: '승인' }, { 반려: '반려' }] }, { key: 'comment', text: '의견', type: 'textarea' }],
  [F('contract')]: [{ key: 'contract_date', text: '계약일', type: 'text' }],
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
const act = (id, name, role, form, description) => ({ id, name, role, tool: `formHandler:${F(form)}`, type: 'userTask', agent: null, skills: [], process: PID, duration: 1,
  agentMode: 'none', inputData: [], outputData: [name], properties: '{}', attachments: [], checkpoints: [], description, instruction: '', orchestration: null, attachedEvents: [], customProperties: [] })
const seq = (s, t, condition = '') => ({ id: `seq_${s}_${t}`, name: condition ? condition.split("'")[1] : '', source: s, target: t, condition, properties: '{}' })
export const ROLES = { sales: '영업 담당', presales: '프리세일즈', security: '보안 담당', lead: '영업 팀장' }
export const DEFINITION = {
  processDefinitionId: PID,
  processDefinitionName: '영업 관리(가상)',
  description: '리드부터 계약까지 — 제안 · 데모와 보안 검토는 나란히, 계약은 영업 팀장의 승인 뒤에(회사 · 사람 · 규칙은 모두 가상)',
  data: [],
  roles: Object.values(ROLES).map((name) => ({ name, origin: 'created', default: '', endpoint: '', resolutionRule: '' })),
  events: [{ id: 'start', name: '문의 들어옴', type: 'startEvent', process: PID, role: ROLES.sales, trigger: '', properties: '{}', description: '' },
    { id: 'end', name: '계약 끝', type: 'endEvent', process: PID, role: ROLES.sales, trigger: '', properties: '{}', description: '' }],
  skills: [],
  gateways: [{ id: 'gw_split', name: '나란히', type: 'parallelGateway', process: PID }, { id: 'gw_join', name: '모두 끝나면', type: 'parallelGateway', process: PID },
    { id: 'gw_decide', name: '승인?', type: 'exclusiveGateway', process: PID }],
  activities: [
    act('a_lead', '리드 접수', ROLES.sales, 'lead', '문의를 받아 회사 · 담당자 · 관심 제품을 적는다'),
    act('a_discovery', '상담 · 요구 파악', ROLES.sales, 'discovery', '필요 · 예산 · 시기 · 결정권자'),
    act('a_demo', '제안 · 데모', ROLES.presales, 'demo', '제안서와 데모'),
    act('a_security', '보안 검토', ROLES.security, 'security', '고객의 보안 질의서 · 망 분리 확인'),
    act('a_quote', '견적', ROLES.sales, 'quote', '견적서 발송 — 30일 유효'),
    act('a_approve', '계약 승인', ROLES.lead, 'approve', '할인 · 조건을 보고 승인하거나 반려'),
    act('a_contract', '계약 체결', ROLES.sales, 'contract', '계약서 서명'),
  ],
  sequences: [seq('start', 'a_lead'), seq('a_lead', 'a_discovery'), seq('a_discovery', 'gw_split'), seq('gw_split', 'a_demo'), seq('gw_split', 'a_security'),
    seq('a_demo', 'gw_join'), seq('a_security', 'gw_join'), seq('gw_join', 'a_quote'), seq('a_quote', 'a_approve'), seq('a_approve', 'gw_decide'),
    seq('gw_decide', 'a_contract', "decision == '승인'"), seq('gw_decide', 'a_quote', "decision == '반려'"), seq('a_contract', 'end')],
}

export async function seedSalesDefinition(q, tenant) {
  await q('delete from proc_def where id=$1 and tenant_id=$2', [PID, tenant])
  // (with the XML Process GPT's designer would save with it — the board's 「BPMN」 view draws it: scripts/demoBpmn.mjs)
  await q(`insert into proc_def (id, name, definition, bpmn, tenant_id, isdeleted, type, is_draft, description, saved_at) values ($1,$2,$3,$6,$4,false,'bpmn',false,$5, now())`,
    [PID, DEFINITION.processDefinitionName, DEFINITION, tenant, DEFINITION.description, demoBpmn(DEFINITION)])
  for (const [fid, fields] of Object.entries(FORMS)) {
    const a = DEFINITION.activities.find((x) => x.tool === `formHandler:${fid}`)
    await q('delete from form_def where id=$1 and tenant_id=$2', [fid, tenant])
    await q(`insert into form_def (uuid, id, html, proc_def_id, activity_id, tenant_id, fields_json) values (gen_random_uuid(),$1,$2,$3,$4,$5,$6)`,
      [fid, html(fid, a.name, fields), PID, a.id, tenant, JSON.stringify(fields.map((f) => ({ ...f, disabled: 'false', readonly: 'false' })))])
  }
}

// the fictional deals: where each one is (its current activities — two at once in the parallel part), how long ago it got there (hours)
export const DEALS = [
  { company: '가나정밀(가상)', product: 'Process GPT Lite', at: ['a_discovery'], hours: 20, size: 1200 },
  { company: '다온물류(가상)', product: 'Process GPT', at: ['a_demo', 'a_security'], hours: 30, size: 4500 },
  { company: '라온식품(가상)', product: 'AX 컨설팅', at: ['a_security'], done: ['a_demo'], hours: 52, size: 3000 },
  { company: '마루건설(가상)', product: 'Process GPT Lite', at: ['a_quote'], hours: 6, size: 1800 },
  { company: '바다전자(가상)', product: 'Process GPT', at: ['a_approve'], hours: 74, size: 6000, amount: 5400, discount: 10 },
  { company: '사랑의원(가상)', product: '교육', at: ['a_approve'], hours: 49, size: 300, amount: 300, discount: 0 },
  { company: '하늘약품(가상)', product: 'Process GPT', at: ['a_approve'], hours: 26, size: 2500, amount: 2250, discount: 10 },
  { company: '아라테크(가상)', product: 'Process GPT Lite', at: ['a_approve'], hours: 5, size: 800, amount: 760, discount: 5 },
  { company: '누리교육(가상)', product: '교육', at: ['a_contract'], hours: 10, size: 600, amount: 600, discount: 0 },
  { company: '별빛제조(가상)', product: 'Process GPT', completed: true, hours: 40, size: 3500, amount: 3150, discount: 10 },
]
const ORDER = ['a_lead', 'a_discovery', 'a_demo', 'a_security', 'a_quote', 'a_approve', 'a_contract']
const roleOf = (aid) => DEFINITION.activities.find((a) => a.id === aid).role
const nameOf = (aid) => DEFINITION.activities.find((a) => a.id === aid).name
const formOf = (aid) => DEFINITION.activities.find((a) => a.id === aid).tool.slice('formHandler:'.length)

// people: {sales, presales, security, lead} → user ids (the role holders of the instances)
export async function seedSalesInstances(q, tenant, people) {
  const byRole = Object.fromEntries(Object.entries(ROLES).map(([k, name]) => [name, people[k]]))
  const bindings = Object.entries(byRole).map(([name, id]) => ({ name, endpoint: [id], default: [id] }))
  const made = []
  for (const d of DEALS) {
    const inst = `${PID}.${crypto.randomUUID()}`
    const name = `${d.company} · ${d.product}`
    const at = d.completed ? [] : d.at
    // what it passed: everything before where it is — in the parallel part only the branch it finished (d.done); all of it when finished
    const PAR = ['a_demo', 'a_security']
    const inPar = at.some((x) => PAR.includes(x))
    const passed = d.completed ? ORDER : ORDER.slice(0, Math.min(...at.map((a) => ORDER.indexOf(a)))).filter((a) => !inPar || !PAR.includes(a) || (d.done || []).includes(a))
    await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, status, tenant_id, participants, current_activity_ids, role_bindings, start_date, end_date, updated_at)
             values ($1,$2,$3,$4,$5,$6,$7,$8, (now() at time zone 'Asia/Seoul') - make_interval(hours => $9::int + 72), $10, now() - make_interval(hours => $9::int))`,
    [inst, name, PID, d.completed ? 'COMPLETED' : 'RUNNING', tenant, [...new Set(Object.values(people))], at, JSON.stringify(bindings), d.hours,
      d.completed ? new Date(Date.now() - d.hours * 3600e3).toISOString().replace('T', ' ').slice(0, 19) : null])
    let k = passed.length + 1
    for (const a of passed) {
      const vals = a === 'a_lead' ? { company: d.company, contact: '담당자(가상)', product: d.product, size: d.size, need: `${d.product} 도입 문의(가상)` }
        : a === 'a_quote' ? { amount: d.amount || d.size, discount: d.discount || 0 } : a === 'a_approve' ? { decision: '승인', comment: '' } : {}
      await q(`insert into todolist (id, tenant_id, user_id, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, output, start_date, end_date)
               values (gen_random_uuid(), $1, $2, $3, $3, $4, $5, $6, 'DONE', $7, (now() at time zone 'Asia/Seoul') - make_interval(hours => $8::int + $9::int * 6), (now() at time zone 'Asia/Seoul') - make_interval(hours => $8::int + ($9::int - 1) * 6))`,
      [tenant, byRole[roleOf(a)], inst, PID, a, nameOf(a), { [formOf(a)]: vals }, d.hours, k--])
    }
    for (const a of at) {
      await q(`insert into todolist (id, tenant_id, user_id, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, start_date)
               values (gen_random_uuid(), $1, $2, $3, $3, $4, $5, $6, 'IN_PROGRESS', (now() at time zone 'Asia/Seoul') - make_interval(hours => $7::int))`,
      [tenant, byRole[roleOf(a)], inst, PID, a, nameOf(a), d.hours])
    }
    made.push({ inst, name, at })
  }
  return made
}

export async function removeSales(q, tenant) {
  const ids = (await q(`select proc_inst_id from bpm_proc_inst where tenant_id=$1 and lower(proc_def_id)=$2`, [tenant, PID])).map((r) => r.proc_inst_id)
  if (ids.length) {
    await q(`delete from notifications where url in (select '/todolist/' || id::text from todolist where proc_inst_id = any($1::text[]))`, [ids]).catch(() => {})
    await q('delete from todolist where proc_inst_id = any($1::text[])', [ids])
    await q('delete from bpm_proc_inst where proc_inst_id = any($1::text[])', [ids])
  }
  await q('delete from form_def where proc_def_id=$1 and tenant_id=$2', [PID, tenant])
  await q('delete from proc_def where id=$1 and tenant_id=$2', [PID, tenant])
}

// ---- as a script ----
if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2)
  const arg = (k) => { const i = argv.indexOf(k); return i >= 0 ? argv[i + 1] : null }
  const tenant = arg('--tenant')
  if (!tenant) { console.error('usage: node scripts/salesBoardDemo.mjs --tenant <tenant> [--instances sales=<id>,presales=<id>,security=<id>,lead=<id>] [--remove]'); process.exit(2) }
  const { q, pool } = await import('../lib/supa.js')
  if (argv.includes('--remove')) { await removeSales(q, tenant); console.log('removed', PID, 'from', tenant) } else {
    await seedSalesDefinition(q, tenant)
    console.log('seeded', PID, 'in', tenant)
    const spec = arg('--instances')
    if (spec) {
      const people = Object.fromEntries(spec.split(',').map((x) => x.split('=')))
      const made = await seedSalesInstances(q, tenant, people)
      console.log('instances', made.length)
    }
  }
  await pool.end()
}
