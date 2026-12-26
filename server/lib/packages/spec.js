// 프로세스 패키지의 속 모양 — 패키지 파일(process-definition.json · forms · data/tables.json)을 읽어 만든 명세 하나에서 두 엔진이 쓰는 정의 · 양식 ·
// 지도를 다시 만든다 (change company-process-examples, design.md D1). 여기는 셈만 한다: 아무것도 부르지 않고 node:crypto 만 쓴다 — 패키지 저장소의 검사
// 도구(process-gpt-packages tools/lib)가 이 파일과 format.js 를 그대로 옮겨 쓴다(시험 PKG-U-09 가 같은지 본다).
//   spec = { id, version, pid, mapKey, name, icon, description, roles: [{name, hint, agent?}], steps: [step], pack }
//   step = { id, name, role, text, instruction?, checkpoints?, skills?, ask?, fields: [{key, text, type, options?}], doc?: {key, name, format, auto?}, next? | ways? }
//     ways: [{value, label, to: <step id> | 'end', kind: go|back|finish|reject, roles?, p, when, other?}] — other: 다른 식에 하나도 맞지 않을 때 가는 길(하나)
// 갈림길을 적는 규칙(엔진이 모델 없이 정하게 — 시험 CPE-R-*): 모든 길에 식(conditionFunction) · 마지막은 「True」 + isDefault · 식은 늘 「<양식 id>: 식」 ·
// 우선순위는 서로 다른 정수 · 고르기 값은 글로 견준다 · 갈림길로 들어가는 선에는 이름이 없다 · 갈림길 바로 앞에 합류를 두지 않는다.
import crypto from 'node:crypto'

export const END = 'end'
// (run.js actId — the map's own id for a step; not imported: this file calls nothing. A test compares the two)
export const mapActId = (task) => `t_${crypto.createHash('sha1').update(String(task)).digest('hex').slice(0, 10)}`
export const formIdOf = (spec, step) => `${spec.pid}_${step.id}_form`
export const stepBy = (spec, id) => spec.steps.find((s) => s.id === id) || null
export const wayOf = (step, value) => (step.ways || []).find((w) => w.value === value) || null

const option = (o) => (Array.isArray(o) ? { [o[0]]: o[1] } : { [o]: o })
// the step's file is a field of its form too: the company's data keeps it as a column (sor/sources.js), the document part draws it (StepDocument)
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
// agents: role name → the agent user that holds it (chosen when the package is installed) — that role's steps are the agent's own
export function definitionOf(spec, { agents = {} } = {}) {
  const seq = (s, t, { cond = '', properties = {} } = {}) => ({ id: `seq_${s}_${t}${cond ? `_${properties.priority}` : ''}`, name: cond, source: s, target: t, condition: cond, properties: JSON.stringify(properties) })
  const activities = spec.steps.map((s) => {
    const agent = agents[s.role] || null
    return { id: s.id, name: s.name, role: s.role, tool: `formHandler:${formIdOf(spec, s)}`, type: 'userTask', agent, skills: s.skills || [], process: spec.pid, duration: 1, agentMode: agent ? 'complete' : 'none', orchestration: agent ? 'deepagents' : null,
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
      conditionFunction: `${formIdOf(spec, s)}: ${w.other ? 'True' : `decision == '${w.value}'`}`, way: w.kind, share: w.p, priority: i + 1, ...(w.other ? { isDefault: true } : {}), ...(w.roles?.length ? { roles: w.roles } : {}) } })))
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
  return ['---', `role: ${y(step.role)}`, 'runner: person', 'lane: own', ...(step.skills?.length ? [`skills: [${step.skills.join(', ')}]`] : []), ...(outs.length ? ['outputs:', ...outs.map((o) => `  - name: ${y(o.name)}\n${Object.entries(o).filter(([k]) => k !== 'name').map(([k, v]) => `    ${k}: ${Array.isArray(v) ? `[${v.join(', ')}]` : y(v)}`).join('\n')}`)] : []),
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

// ---------- the company's data (계약 I3 — sor/index.js installPack): the package's own pack, and the same one for the map ----------
// On the map a step is known by its name's id and has no 「결정」 field (the way is the button that was pressed): those links go, and so do the columns
// nothing fills then and the statistics over them. Another package's table carried along (not in owns) stays whole.
export function packFor(spec, kind = 'def') {
  const pack = spec.pack
  if (kind !== 'map') return pack
  const at = (id) => mapActId(stepBy(spec, id).name)
  const asked = (l) => stepBy(spec, l.step)?.ways && ['decision', 'decision_reason'].includes(l.source)
  let links = pack.links.filter((l) => !asked(l))
  // (「$row:」 only says which row a row belongs to: a step that leaves nothing else in that table leaves no row)
  links = links.filter((l) => !l.source.startsWith('$row:') || links.some((x) => x.step === l.step && x.table === l.table && !x.source.startsWith('$row:')))
  const own = new Set(pack.owns), filled = new Set(links.map((l) => `${l.table} ${l.column}`))
  const ops = pack.ops.map((o) => (own.has(o.id) ? { ...o, columns: o.columns.filter((c) => filled.has(`${o.id} ${c.id}`)) } : o))
  // (a column's id is its own in the whole pack — format.js)
  const left = new Set(ops.flatMap((o) => o.columns.map((c) => c.id)))
  const queries = pack.queries.filter((x) => [...(x.plan.measures || []), ...(x.plan.group || []), ...(x.plan.where || [])].every((c) => (!c.column || left.has(c.column)) && (c.path || []).every((k) => left.has(k))))
  return { ...pack, ops, links: links.map((l) => ({ ...l, step: at(l.step) })), ignored: pack.ignored.filter((x) => !asked(x)).map((x) => ({ ...x, step: at(x.step) })), queries }
}
