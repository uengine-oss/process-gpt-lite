// 시작이 곧 첫 단계 완료 (change start-fills-first-step, design.md D2 · D3). PO 12-27: 「새 건」에서 적은 것이 첫 단계의 결과다 — 시작을 누르면 첫 단계는
// 끝나 있고 건은 다음 단계에 있다. Process GPT 의 엔진이 하는 방식 그대로다: 시작 양식을 첫 활동의 값으로 받아 그 활동을 낸 것으로 하고 다음으로 간다
// (completion /complete). 회사 프로세스 지도의 건도 같은 규칙으로 돈다 — 지도에서 바로 돌든(mapengine.js), 스냅샷 정의로 엔진이 돌리든(run.js).
//   칸      첫 단계가 남길 것을 정의가 이름 붙여 두었으면 그 칸들, 아니면 글 한 칸(result) — 업무 화면의 규칙 그대로(stepUi/fields.js).
//   끝내나  사람이 거기서 적었으면 끝낸다. 카드에서 시작했으면(적은 글이 첫 단계를 위해 쓴 것이 아니다) 모델이 칸마다 적힌 것을 옮기고 완료 기준을 본다:
//           모두 있으면 끝내고, 아니면 채워서 열어 둔다. 사람이 없는 시작(메일 자동 · 정해 둔 시각)은 채워서 열어 둔다 — 사람이 보고 낸다.
//   열어 둠  첫 단계가 파일을 남기거나 거기서 길이 갈리면(사람이 결정한다) 시작이 대신 낼 수 없다: 채워서 연다. 에이전트가 끝까지 하는 단계면 에이전트가 읽고 한다.
//   내용 없이 시작한 건은 첫 단계가 빈 채로 열린다.
import { L } from './lang.js'
import { listedOutputs, typedValues, stepFields } from './stepUi/fields.js'
import * as RF from './stepUi/refs.js'
import { wantedOf, knownFormat } from './boards/deliverable.js'
import { checkpointsOf } from './ontology/checkpoints.js'
import { requestText } from './boards/workRules.js'
import * as SC from './stepCheck.js'

const err = (status, message, code) => Object.assign(new Error(message), { status, ...(code ? { code } : {}) })
const blank = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)
const FORM_TYPE = { text: 'textarea', number: 'number', date: 'date', datetime: 'datetime-local', time: 'text', select: 'select', multiselect: 'multiselect', boolean: 'boolean' }
// the step's items as the form draws them (FormCard)
const asForm = (f) => ({ key: f.key, text: f.name, type: FORM_TYPE[f.type] || 'text', ...(f.options ? { items: f.options.map((o) => ({ [o.value]: o.label })) } : {}) })

// The first step of a process of the map → {task, act, fields: [{key, name, type}], free, checkpoints, closes, why}
//   free: the definition lists nothing — one text (result) · closes: a start may hand it in; else why ('agent' · 'file' · 'ways')
export async function ofMap(view, entry, { lanes = null } = {}) {
  const { taskDefinition } = await import('./ontology/taskdef.js')
  const { laneFor, laneRoleOf, stepPlan } = await import('./ontology/lanes.js')
  const { waysOut } = await import('./ontology/mapengine.js')
  const { actId } = await import('./ontology/run.js')
  const t = view.tasks.get(entry)
  if (!t) throw err(400, '그 일은 이 프로세스에 없어요.')
  const d = await taskDefinition(t.key, t)
  const listed = listedOutputs(d.outputs, { isFile: knownFormat })
  const { outs, par } = waysOut(view, t.key, view.proc?.theta ?? 0.05, { around: true })
  const agent = stepPlan(d, laneFor(lanes, laneRoleOf(t), d), { adopted: view.proc?.status === 'adopted' }).kind === 'agent'
  const why = agent ? 'agent' : wantedOf({ step: { outputs: d.outputs } }) ? 'file' : !par && outs.length > 1 ? 'ways' : null
  return { task: t.key, id: actId(t.key), fields: listed.length ? listed : [{ key: 'result', name: L(`${t.key} 결과`, `${t.key} — result`), type: 'text' }], free: !listed.length,
    checkpoints: checkpointsOf(d), closes: !why, why, what: [d.description, d.instruction].filter(Boolean).join(' ').slice(0, 600) }
}
const refsFor = (me, procKey, first) => (first.free ? {} : RF.refsAt(me, { kind: 'map', key: procKey, step: first.id }))

// what 「새 건」 shows for a start of the map: the first step's items and its completion criteria. The one text goes as 「body」 — the case's request
export async function formOf(me, view, entry, { lanes = null } = {}) {
  const first = await ofMap(view, entry, { lanes })
  const fields = first.free ? [{ key: 'body', text: L(`「${entry}」 내용`, `"${entry}" content`), type: 'textarea' }]
    : RF.withRefs({ fields: first.fields.map(asForm) }, await refsFor(me, view.proc.key, first)).fields
  return { fields, checkpoints: first.closes ? first.checkpoints : [], closes: first.closes, why: first.why }
}

// what a person wrote at the start → the step's values as its own screen would hand them in: the items by their keys, and 「result」 — all of it in words
async function written(me, procKey, first, { body = '', values = null }) {
  if (first.free) { const text = String(body || values?.result || '').trim(); return text ? { result: text } : null }
  const refs = await refsFor(me, procKey, first)
  RF.unchecked(refs.failed, values)
  const picks = first.fields.filter((f) => refs[f.key]).map((f) => ({ ...f, ...refs[f.key] }))
  const got = await RF.pickedOf(me, picks, values || {})
  const own = first.fields.filter((f) => !refs[f.key]), typed = typedValues(own, values || {})
  for (const f of own) {
    if (blank(typed[f.key])) continue
    if (!['number', 'boolean', 'select', 'multiselect', 'date', 'datetime', 'time'].includes(f.type) && String(typed[f.key]).length > 3000) throw err(400, L(`「${f.name}」은(는) 3,000자까지 적을 수 있어요.`, `"${f.name}" takes up to 3,000 characters.`))
    // (never dropped without a word: a value its item cannot hold is said, by the item's name)
    const v = fits(f, typed[f.key])
    if (blank(v) || (f.type === 'multiselect' && v.length !== [typed[f.key]].flat().length)) throw err(400, L(`「${f.name}」에 맞지 않는 값이에요. 고쳐서 다시 눌러 주세요.`, `"${f.name}" can't hold this value. Correct it and press again.`))
    if (f.type !== 'date') typed[f.key] = v
  }
  const out = { ...typed, ...got }
  const lines = first.fields.filter((f) => !blank(out[f.key])).map((f) => `${f.name}: ${wordOf(f, out[f.key])}`)
  // (no items filled in but words given — an older screen, a caller of the API: the words are the result, and the step stays open for its items)
  const text = [...lines, ...(lines.length ? [] : [String(body || '').trim()])].filter(Boolean).join('\n')
  return text ? { ...out, result: text } : null
}
const wordOf = (f, v) => {
  const one = (x) => f.options?.find((o) => o.value === String(x))?.label ?? (x && typeof x === 'object' ? String(x.name || '') : typeof x === 'boolean' ? L(x ? '예' : '아니요', x ? 'Yes' : 'No') : String(x))
  return Array.isArray(v) ? v.map(one).join(', ') : one(v)
}
const allFilled = (first, values) => first.free || first.fields.every((f) => !blank(values?.[f.key]))

// what a request says of the first step's items, read by the model — only what is written there ({} when it can't be read)
const READ_MS = 15_000
const ASK = '들어온 요청 글에서 업무의 첫 단계가 남길 칸마다 적혀 있는 값을 찾아 옮깁니다. 글에 적혀 있는 것만 옮기고 짐작하지 않습니다. 적혀 있지 않으면 null 로 둡니다. ' +
  '숫자 칸은 숫자만, 날짜 칸은 YYYY-MM-DD, 고르는 칸은 options 의 value 가운데 하나로 답합니다. 「다음 주 목요일」 같은 말은 calendar 에서 날짜를 찾고, 날짜와 요일이 다르면 날짜를 따릅니다. JSON {"values":{"칸의 key":값}} 로만 답하세요.'
export async function readRequest(first, text, { chatFn = null } = {}) {
  if (first.free) return { result: text }
  try {
    const ask = chatFn || (await import('./llm.js')).chatJson
    const DC = await import('./dayCalendar.js')
    const input = { today: new Date().toLocaleDateString('sv-SE', { timeZone: process.env.PRO_TZ || 'Asia/Seoul' }), calendar: await DC.readCalendarSafe(), step: first.task, fields: first.fields, request: text.slice(0, 6000) }
    const r = await ask(ASK, JSON.stringify(input), { temperature: 0, timeoutMs: READ_MS })
    const out = {}
    for (const f of first.fields) { const v = fits(f, r?.values?.[f.key]); if (!blank(v)) out[f.key] = v }
    return out
  } catch (e) { console.warn('[first-step] request', e.message); return {} }
}
// a value of the kind the item holds, or nothing
function fits(f, v) {
  if (blank(v)) return null
  const opt = (x) => f.options?.find((o) => o.value === String(x))?.value
  switch (f.type) {
    case 'number': { const n = Number(v); return Number.isFinite(n) ? n : null }
    case 'boolean': return typeof v === 'boolean' ? v : { true: true, false: false }[v] ?? null
    case 'select': return opt(v) ?? null
    case 'multiselect': return (Array.isArray(v) ? v : [v]).map(opt).filter((x) => x !== undefined)
    case 'date': return /^\d{4}-\d{2}-\d{2}$/.test(String(v)) && !Number.isNaN(Date.parse(v)) ? String(v) : null
    default: return typeof v === 'object' ? null : String(v).slice(0, 3000)
  }
}

// What a start does with the first step → {first, values, close, check}
//   values: what its output holds (null: started with nothing) · close: hand it in now · check: what the model said of its completion criteria
//   check: {seal, ticked} — what the screen brings of the completion criteria (lib/stepCheck.js)
//   how: 'typed' — written there by the person · 'request' — a card's, read by the model · 'alone' — nobody is there
export async function beginning(me, { view, entry, lanes = null, how, body = '', subject = '', values = null, check = null, judge = null, chatFn = null }) {
  const first = await ofMap(view, entry, { lanes })
  if (how === 'typed') {
    let said = await written(me, view.proc.key, first, { body, values })
    if (!said) return { first, values: null, close: false, check: null }
    const ticked = first.checkpoints.filter((c) => check?.ticked?.includes(c))
    const got = SC.opened(check?.seal, { at: startAt(view.proc.key, entry), values: said, fields: first.fields })
    if (ticked.length) said = { ...said, checkpointsChecked: ticked }
    // (an item left empty is the person's to leave: they pressed 시작 — a pick from the company's tables was looked at again)
    const items = first.free || first.fields.some((f) => !blank(said[f.key]))
    return { first, values: got ? SC.withCheck(said, got, first.checkpoints) : said, close: first.closes && items, check: got }
  }
  // (a card may start in the middle of the flow: the request is not what that step leaves)
  const text = (view.proc?.entries || []).includes(first.task) ? requestText({ subject, body }) : ''
  if (!text) return { first, values: null, close: false, check: null }
  const read = await readRequest(first, text, { chatFn })
  const said = first.free ? read : Object.keys(read).length ? { ...read, result: first.fields.filter((f) => !blank(read[f.key])).map((f) => `${f.name}: ${wordOf(f, read[f.key])}`).join('\n') } : null
  if (!said) return { first, values: null, close: false, check: null }
  if (how !== 'request' || !first.closes || !allFilled(first, said)) return { first, values: said, close: false, check: null }
  const ref = first.free ? {} : await refsFor(me, view.proc.key, first)
  // (a row of the company's table is picked by a person, never read off a text)
  if (ref.failed || first.fields.some((f) => ref[f.key])) return { first, values: said, close: false, check: null }
  // (a step without criteria: whether the request already is what the step leaves is read too — 「들어온 문의 접수」 is, 「요구사항 분석」 is work to do)
  const own = first.checkpoints.length > 0
  const c = await SC.checkOf({ at: startAt(view.proc.key, entry), checkpoints: own ? first.checkpoints : [asked(first)], values: said, fields: first.fields, judge, timeoutMs: READ_MS })
  if (!own) return { first, values: said, close: !c.failed && !c.unmet.length, check: null }
  if (c.failed) return { first, values: said, close: false, check: null }
  const seen = { met: c.met, unmet: c.unmet, notes: c.notes }
  return { first, values: c.unmet.length ? { ...said, checkpointCheck: seen } : SC.withCheck(said, seen, first.checkpoints), close: !c.unmet.length, check: seen }
}
// the case's request: a text as it came (3,000), or the first step's items said together — each up to 3,000 already, so never cut without a word
export const requestBody = (body, begin, typed) => (body ? String(body).slice(0, 3000) : typed ? String(begin.values?.result || '').slice(0, 60_000) : '')
// what the case keeps of it (pro_po_cases.trigger): the first step was handed in with the start · what it opens with instead
// (the values are kept either way: a server that stops between making the first step and handing it in leaves it open with them)
// (atOnce: the engine takes the case and its first step in one call — nothing to keep them for)
export const keptOf = (b, { atOnce = false } = {}) => ({ ...(b.close ? { first: 'done' } : {}), ...(b.values && !(b.close && atOnce) ? { filled: b.values } : {}) })
const asked = (first) => `요청 글이 「${first.task}」 단계에서 할 일의 결과를 이미 담고 있어, 이 단계에서 더 할 일이 없다${first.what ? ` (이 단계가 하는 일: ${first.what})` : ''}`
export const startAt = (key, step) => `start:${key}|${step}`

// ---------- before the start: does what is written meet the first step's completion criteria ----------
export async function checkMapStart(me, { proc, entry, body = '', values = null }) {
  const { procGraph } = await import('./ontology/run.js')
  const view = await procGraph(proc)
  // (one that does not start now is refused as its start is — run.js startCase)
  const why = (await import('./ontology/events.js')).notStartable(view.proc)
  if (why) throw err(409, why)
  // (with the lanes, as the form and the start read it: a lane may make an agent's step a person's)
  const Ln = await import('./ontology/lanes.js')
  const lanes = await Ln.freezeLanes(view.proc.key, [...view.tasks.values()].map(Ln.laneRoleOf)).catch(() => null)
  const first = await ofMap(view, entry, { lanes })
  if (!first.closes || !first.checkpoints.length) return null
  const said = await written(me, view.proc.key, first, { body, values })
  if (!said) throw err(400, L('첫 단계의 내용을 적어 주세요.', 'Write what the first step takes.'))
  return SC.checkOf({ at: startAt(view.proc.key, entry), checkpoints: first.checkpoints, values: said, fields: first.fields })
}

// ---------- a registered definition: its own start form is its first step's (engine.js startProcess) ----------
export const firstOf = (def) => (def?.steps || []).find((s) => s.kind === 'human' || s.kind === 'agent') || null
// a first step no one drew a form for: the items its definition lists, else one text
export const plainForm = (step) => ({ id: null, plain: true, fields: stepFields({ outputs: step.outputs, isFile: knownFormat }).map(asForm).concat(
  stepFields({ outputs: step.outputs, isFile: knownFormat }).length || wantedOf({ step }) ? [] : [{ key: 'result', text: L(`${step.name} 결과`, `${step.name} — result`), type: 'textarea' }]) })
// the values of a formless first step as its screen would hand them in: its items by key, and all of it in words
export function plainValues(step, values = {}) {
  const fields = stepFields({ outputs: step.outputs, isFile: knownFormat })
  if (!fields.length) return values
  const lines = fields.filter((f) => !blank(values[f.key])).map((f) => `${f.name}: ${wordOf(f, values[f.key])}`)
  return lines.length && blank(values.result) ? { ...values, ...typedValues(fields.filter((f) => typeof values[f.key] !== 'object' || Array.isArray(values[f.key])), values), result: lines.join('\n') } : values
}
export const defFields = (def) => (def?.startForm?.fields || []).map((f) => ({ key: f.key, name: f.text || f.key }))
export async function checkDefStart(me, defId, values = {}) {
  const def = await (await import('./processes.js')).getDefinition(defId)
  const step = firstOf(def)
  if (!step) throw err(404, L('프로세스를 찾지 못했어요.', 'The process was not found.'))
  if (step.kind !== 'human' || !step.checkpoints.length) return null
  const said = await RF.checkedStart(me, def, def.startForm?.plain ? plainValues(step, values) : values)
  return SC.checkOf({ at: startAt(def.id, step.id), checkpoints: step.checkpoints, values: said, fields: defFields(def) })
}
