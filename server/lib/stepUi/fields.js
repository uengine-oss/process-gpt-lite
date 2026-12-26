// 단계의 항목 목록 — 무엇을 어떤 key 로 남기나 (change process-board-case-flow, design.md D10; 원장과의 계약 I2). 정의가 정하고, 모델은 받은 key 에만 칸을 묶는다.
//   - 양식이 있는 단계: 양식 칸의 key · 이름 · 종류 · 보기 그대로.
//   - 양식이 없는 단계: 활동의 남길 것 outputs: [{key, name, type, format, options}]. key 가 없으면 이름의 해시(o_ + sha1 앞 8자 — 뜻을 읽지 않고, 같은
//     이름이면 늘 같은 key). 파일 꼴(format)을 적은 것은 항목이 아니라 그 단계의 문서다(boards/deliverable.js). 이름만 적은 글(['검토 결과'])은
//     종류도 key 도 정하지 않은 것이라 항목 목록으로 보지 않는다 — 모델이 칸을 만들고 값은 result 와 extra 로 남는다.
// 여기는 셈만 한다(부르는 것 없음). 이름의 낱말로 종류를 짐작하지 않는다: type 이 없으면 글(보기가 있으면 고르기).
import crypto from 'node:crypto'
import { RESERVED } from './catalogInfo.js'

export const autoKey = (name) => `o_${crypto.createHash('sha1').update(String(name)).digest('hex').slice(0, 8)}`
const KEY = /^[A-Za-z][A-Za-z0-9_]{0,47}$/
// a key the screen can bind (/form/<key>) and that is not one the host writes beside the values
export const bindable = (key) => KEY.test(String(key || '')) && !RESERVED.includes(String(key)) && key !== 'extra'

// the type words definitions carry (Process GPT's form field types, A2UI's) → what a field holds
const TYPES = { text: 'text', string: 'text', textarea: 'text', longtext: 'text', report: 'text', markdown: 'text', number: 'number', integer: 'number', float: 'number', currency: 'number', amount: 'number',
  date: 'date', datetime: 'datetime', 'datetime-local': 'datetime', time: 'time', select: 'select', radio: 'select', choice: 'select', enum: 'select', multiselect: 'multiselect', multi: 'multiselect',
  checkbox: 'boolean', boolean: 'boolean', bool: 'boolean', file: 'file' }
const typeOf = (type, options) => {
  const t = TYPES[String(type || '').trim().toLowerCase().replace(/-field$/, '')]
  if (t === 'boolean' && options.length) return 'multiselect'
  return t || (options.length ? 'select' : 'text')
}
// ['가', {나: '나 이름'}, {value, label}, {key, label}] → [{value, label}]
export const optionsOf = (list) => (Array.isArray(list) ? list : []).map((o) => {
  if (!o || typeof o !== 'object') return { value: String(o ?? ''), label: String(o ?? '') }
  const value = o.value ?? o.key
  if (value !== undefined) return { value: String(value), label: String(o.label ?? o.text ?? value) }
  const [v, l] = Object.entries(o)[0] || ['', '']
  return { value: String(v), label: String(l) }
}).filter((o) => o.value)

// what the step's activity lists → [{key, name, type, options?}] ([]: it lists none). isFile: does a format say it is a file (deliverable.js)
export function listedOutputs(outputs, { isFile = () => false } = {}) {
  const out = new Map()
  for (const o of Array.isArray(outputs) ? outputs : []) {
    if (!o || typeof o !== 'object' || Array.isArray(o) || isFile(o.format)) continue
    const name = String(o.name || '').trim(), given = String(o.key || '').trim()
    if (!name && !given) continue
    const options = optionsOf(o.options || o.items)
    const type = typeOf(o.type, options)
    if (type === 'file') continue
    const key = bindable(given) ? given : autoKey(name || given)
    if (!out.has(key)) out.set(key, { key, name: name || given, type: ['select', 'multiselect'].includes(type) && !options.length ? 'text' : type, ...(options.length ? { options } : {}) })
  }
  return [...out.values()]
}
// the step's items under the one rule (I2): its form's fields, else its listed outputs
export function stepFields({ form = null, outputs = [], isFile } = {}) {
  if (form?.fields?.length) return form.fields.map((f) => { const options = optionsOf(f.items); return { key: f.key, name: f.text || f.key, type: typeOf(f.type, options), ...(options.length ? { options } : {}) } })
  return listedOutputs(outputs, { isFile })
}

// ---------- a listed field as a component ----------
// which component may hold it, and how it must stand — the model picks its looks (chips, long text, a slider), the definition what it is
export function fieldProblem(field, c) {
  const want = (names) => `the field "${field.key}" (${field.name}) is a ${field.type}: use ${names}`
  switch (field.type) {
    case 'number': return (c.component === 'TextField' && c.variant === 'number') || c.component === 'Slider' ? null : want('a TextField with variant "number"')
    case 'date': return c.component === 'DateTimeInput' && c.enableDate && !c.enableTime ? null : want('a DateTimeInput with enableDate only')
    case 'datetime': return c.component === 'DateTimeInput' && c.enableDate && c.enableTime ? null : want('a DateTimeInput with enableDate and enableTime')
    case 'time': return c.component === 'DateTimeInput' && c.enableTime && !c.enableDate ? null : want('a DateTimeInput with enableTime only')
    case 'boolean': return c.component === 'CheckBox' ? null : want('a CheckBox')
    case 'select': case 'multiselect': {
      if (c.component !== 'ChoicePicker' || (c.variant === 'multipleSelection') !== (field.type === 'multiselect')) return want(`a ChoicePicker with variant "${field.type === 'select' ? 'mutuallyExclusive' : 'multipleSelection'}"`)
      const have = (c.options || []).map((o) => o.value), all = field.options.map((o) => o.value)
      return have.length === all.length && all.every((v) => have.includes(v)) ? null : `the field "${field.key}": its options are exactly ${all.map((v) => `"${v}"`).join(', ')}`
    }
    default: return c.component === 'TextField' && c.variant !== 'number' ? null : want('a TextField')
  }
}
export function componentOf(field) {
  const base = { id: `f_${field.key}`, label: field.name, value: { '@path': `/form/${field.key}` } }
  switch (field.type) {
    case 'number': return { ...base, component: 'TextField', variant: 'number' }
    case 'date': return { ...base, component: 'DateTimeInput', enableDate: true }
    case 'datetime': return { ...base, component: 'DateTimeInput', enableDate: true, enableTime: true }
    case 'time': return { ...base, component: 'DateTimeInput', enableTime: true }
    case 'boolean': return { ...base, component: 'CheckBox' }
    case 'select': case 'multiselect': return { ...base, component: 'ChoicePicker', variant: field.type === 'select' ? 'mutuallyExclusive' : 'multipleSelection', options: field.options.map(({ value, label }) => ({ label, value })) }
    default: return { ...base, component: 'TextField', variant: field.long === false ? 'shortText' : 'longText' }
  }
}
// a kept value ↔ what the component holds (a choice is a list there, a number a text)
export function toControl(field, v) {
  switch (field.type) {
    case 'boolean': return v === true || v === 'true'
    case 'select': case 'multiselect': { const ok = new Set(field.options.map((o) => o.value)); const a = (Array.isArray(v) ? v : v == null || v === '' ? [] : [v]).map(String).filter((x) => ok.has(x)); return field.type === 'select' ? a.slice(0, 1) : a }
    default: return v == null || typeof v === 'object' ? '' : String(v)
  }
}
// what was read from the screen, as the step keeps it: by the definition's keys, typed — an empty one is left out
export function typedValues(fields, values) {
  const out = {}
  for (const f of fields) {
    const v = values[f.key]
    if (v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length)) continue
    out[f.key] = f.type === 'number' ? Number(v) : f.type === 'select' && Array.isArray(v) ? v[0] : v
  }
  return out
}
