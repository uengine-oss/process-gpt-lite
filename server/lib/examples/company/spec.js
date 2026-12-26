// 회사 예제 프로세스 — 짧게 적은 명세 하나에서 두 엔진이 쓰는 정의 · 양식 · 업무 기록 꾸러미를 만든다 (change company-process-examples, design.md D1).
//   spec = { id, pid, mapKey, name, icon, description, roles: [{name, hint, agent?}], steps: [step], objects, stats, samples }
//   step = { id, name, role, text, instruction?, checkpoints?, fields: [{key, text, type, options?, format?, rec?}], doc?: {key, name, format, auto?}, next? | ways? }
//     fields.rec: '<대상>.<항목>' — 그 칸이 업무 기록의 어디에 쌓이나(없으면 쌓지 않음)
//     ways: [{value, label, to: <step id> | 'end', kind: go|back|finish|reject, roles?, p, when?, other?}] — other: 다른 식에 하나도 맞지 않을 때 가는 길(하나)
// 갈림길을 적는 규칙(엔진이 모델 없이 정하게 — 시험 CPE-R-*): 모든 길에 식(conditionFunction) · 마지막은 「True」 + isDefault · 식은 늘 「<양식 id>: 식」 ·
// 우선순위는 서로 다른 정수 · 고르기 값은 글로 견준다 · 갈림길로 들어가는 선에는 이름이 없다 · 갈림길 바로 앞에 합류를 두지 않는다.
// 여기는 셈만 한다(부르는 것 없음).
import crypto from 'node:crypto'

export const END = 'end'
// (run.js actId — the map's own id for a step; not imported: this file calls nothing. A test compares the two)
export const mapActId = (task) => `t_${crypto.createHash('sha1').update(String(task)).digest('hex').slice(0, 10)}`
export const formIdOf = (spec, step) => `${spec.pid}_${step.id}_form`
export const stepBy = (spec, id) => spec.steps.find((s) => s.id === id) || null
export const wayOf = (step, value) => (step.ways || []).find((w) => w.value === value) || null

const option = (o) => (Array.isArray(o) ? { [o[0]]: o[1] } : { [o]: o })
// the step's file is a field of its form too: the record keeps it as an item (records/sources.js), the document part draws it (StepDocument)
const fileField = (d) => ({ key: d.key, text: d.name, type: 'file', format: d.format })
export function fieldsOf(step) {
  const own = (step.fields || []).map((f) => ({ key: f.key, text: f.text, type: f.type, ...(f.options ? { items: f.options.map(option) } : {}) }))
  const pair = step.ways ? [{ key: 'decision', text: '결정', type: 'radio', items: step.ways.map((w) => ({ [w.value]: w.label })) }, { key: 'decision_reason', text: '끝내는 까닭', type: 'textarea' }] : []
  return [...own, ...(step.doc ? [fileField(step.doc)] : []), ...pair]
}

const TAG = { text: 'text-field', textarea: 'textarea-field', number: 'number-field', date: 'date-field', select: 'select-field', radio: 'radio-field', file: 'file-field' }
const attr = (s) => String(s).replace(/&/g, '&amp;').replace(/'/g, '&#39;').replace(/"/g, '&quot;').replace(/</g, '&lt;')
export const formHtml = (id, fields) => `<section>\n${fields.map((f) => `  <row-layout name="${id}" alias="" is_multidata_mode="false" v-model="formValues" v-slot="slotProps"><div class="row"><div class="col-sm-12"><${TAG[f.type]} name='${f.key}' alias='${attr(f.text)}'${f.items ? ` is_dynamic_load='fixed' items='${attr(JSON.stringify(f.items)).replace(/&quot;/g, '"')}'` : ''} disabled='false' readonly='false' v-model="slotProps.modelValue['${f.key}']"></${TAG[f.type]}></div></div></row-layout>`).join('\n')}\n</section>`

// ---------- Process GPT's engine: a registered definition and its forms ----------
// agents: role name → the agent user that holds it (chosen when the example is turned on) — that role's steps are the agent's own
export function definitionOf(spec, { agents = {} } = {}) {
  const seq = (s, t, { cond = '', properties = {} } = {}) => ({ id: `seq_${s}_${t}${cond ? `_${properties.priority}` : ''}`, name: cond, source: s, target: t, condition: cond, properties: JSON.stringify(properties) })
  const activities = spec.steps.map((s) => {
    const agent = agents[s.role] || null
    return { id: s.id, name: s.name, role: s.role, tool: `formHandler:${formIdOf(spec, s)}`, type: 'userTask', agent, skills: [], process: spec.pid, duration: 1, agentMode: agent ? 'complete' : 'none', orchestration: agent ? 'deepagents' : null,
      inputData: [], outputData: [s.name], properties: '{}', attachments: [], checkpoints: s.checkpoints || [], description: s.text, instruction: s.instruction || '', attachedEvents: [], customProperties: [],
      ...(s.doc ? { outputs: [{ name: s.doc.name, format: s.doc.format, key: s.doc.key, ...(s.doc.auto ? { auto: true } : {}) }] } : {}) }
  })
  const sequences = [seq('start', spec.steps[0].id)], gateways = []
  for (const s of spec.steps) {
    if (!s.ways) { sequences.push(seq(s.id, s.next || END)); continue }
    const gw = `gw_${s.id}`
    gateways.push({ id: gw, name: s.ask || '', type: 'exclusiveGateway', process: spec.pid })
    sequences.push(seq(s.id, gw))
    const ways = [...s.ways].sort((a, b) => (a.other ? 1 : 0) - (b.other ? 1 : 0))
    ways.forEach((w, i) => sequences.push(seq(gw, w.to, { cond: w.when || w.label, properties: {
      conditionFunction: `${formIdOf(spec, s)}: ${w.other ? 'True' : `decision == '${w.value}'`}`, way: w.kind, priority: i + 1, ...(w.other ? { isDefault: true } : {}), ...(w.roles?.length ? { roles: w.roles } : {}) } })))
  }
  const event = (id, name, type) => ({ id, name, type, process: spec.pid, role: spec.steps[0].role, trigger: '', properties: '{}', description: '' })
  return { processDefinitionId: spec.pid, processDefinitionName: spec.name, description: spec.description, data: [], skills: [],
    roles: spec.roles.map((r) => ({ name: r.name, origin: 'created', default: agents[r.name] || '', endpoint: agents[r.name] || '', resolutionRule: r.hint || '' })),
    events: [event('start', '시작', 'startEvent'), event(END, '끝', 'endEvent')], gateways, activities, sequences }
}
export const formsOf = (spec) => spec.steps.map((s) => ({ id: formIdOf(spec, s), step: s.id, fields: fieldsOf(s) }))

// ---------- the company's process map: tasks with their definitions, the flow, each way with its roles ----------
// The map draws its own words on the buttons (진행 · 돌려보내기 · 거부 · 마치기 — ontology/decision.js); where they go is the same. A way that ends the
// case is 「거부」, or 「마치기」 when it is the usual one: `p` says which.
const y = (v) => (/[:#[\]{}"'\n]|^\s|\s$|^-|^$/.test(String(v)) ? JSON.stringify(String(v)) : String(v))
export function taskMd(step) {
  const outs = [...(step.fields || []).map((f) => ({ name: f.text, key: f.key, type: f.type, ...(f.options ? { options: f.options.map((o) => (Array.isArray(o) ? o[1] : o)) } : {}) })), ...(step.doc ? [{ name: step.doc.name, key: step.doc.key, format: step.doc.format, ...(step.doc.auto ? { auto: true } : {}) }] : [])]
  // (lane: own + runner: person — a person's step stays a person's when the process is taken in (자동): its draft is Lite's, as in the definition)
  return ['---', `role: ${y(step.role)}`, 'runner: person', 'lane: own', ...(outs.length ? ['outputs:', ...outs.map((o) => `  - name: ${y(o.name)}\n${Object.entries(o).filter(([k]) => k !== 'name').map(([k, v]) => `    ${k}: ${Array.isArray(v) ? `[${v.join(', ')}]` : y(v)}`).join('\n')}`)] : []),
    ...(step.checkpoints?.length ? ['checkpoints:', ...step.checkpoints.map((c) => `  - ${y(c)}`)] : []), '---', [step.text, step.instruction].filter(Boolean).join('\n\n')].join('\n')
}
export function mapOf(spec) {
  const N = 100, name = (id) => (id === END ? '__end__' : stepBy(spec, id).name)
  return {
    tasks: spec.steps.map((s) => ({ key: s.name, role: s.role, n: N, definition_md: taskMd(s) })),
    processes: [{ key: spec.mapKey, name: spec.name, summary: spec.description, tasks: spec.steps.map((s) => s.name), entries: [spec.steps[0].name], status: 'suggested', cases: N }],
    next: spec.steps.flatMap((s) => (s.ways || [{ to: s.next || END, p: 1 }]).map((w) => ({ from: s.name, to: name(w.to), p: w.p, n: Math.round(w.p * N), ...(w.when || w.label ? { cond: w.when || w.label } : {}), ...(w.roles?.length ? { roles: w.roles } : {}) }))),
  }
}

// ---------- the record pack (계약 I3 — records/index.js installPack): one mapping from the fields' own `rec` ----------
export function packOf(spec, kind = 'def') {
  const at = (id) => (kind === 'map' ? mapActId(stepBy(spec, id).name) : id)
  const links = [], ignored = []
  for (const s of spec.steps) {
    const items = [...(s.fields || []), ...(s.doc ? [{ key: s.doc.key, rec: s.doc.rec }] : []), ...(s.ways && kind === 'def' ? [{ key: 'decision' }, { key: 'decision_reason', rec: s.reasonRec }] : [])]
    for (const f of items) {
      const [object, field] = String(f.rec || '').split('.')
      if (field) links.push({ step: at(s.id), source: f.key, object, field })
      else ignored.push({ step: at(s.id), source: f.key })
    }
  }
  const linked = new Set(links.map((l) => `${l.object}.${l.field}`))
  const byStep = (m) => Object.fromEntries(Object.entries(m).map(([k, v]) => [at(k), v]))
  return {
    objects: spec.objects.map((o) => ({ ...o, fields: o.fields.filter((f) => linked.has(`${o.type}.${f.key}`)) })), links, ignored, store: 'db', visibility: 'people',
    stats: spec.stats.map((s) => ({ ...s, ...(s.step ? { step: at(s.step) } : {}), ...(s.reached ? { reached: at(s.reached) } : {}), ...(s.step_weights ? { step_weights: byStep(s.step_weights) } : {}) })),
  }
}
