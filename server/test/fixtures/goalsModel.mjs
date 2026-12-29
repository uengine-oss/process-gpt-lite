// The stand-in model of 「목표 정하기」 for the tests: it is given one whole draft and answers each call with the part that was asked for — told by the
// name of the JSON schema it came with (goals_frame, goals_wire_<line>, …) — or, for a request without one, by the shape written at its end.
// whole: { goals, wires: { <key>: { about, levels: [[check]] } }, custom, stakeholders, targets: [{ milestone, levels: { <key>: n } }], evidence: [{ wire, level, check, … }] }
const arr = (x) => (Array.isArray(x) ? x : [])
export const shapeIn = (text) => { try { return JSON.parse(text.slice(text.lastIndexOf('\n{') + 1)) } catch { return null } }
export const labelOf = (name = '') => name.replace(/^goals_/, '')
// (a check that may name a milestone is an object: this model names none, unless whole says { text, milestone })
const checksIn = (list, shape) => (shape?.items?.type === 'object' ? list.map((x) => (typeof x === 'string' ? { text: x, milestone: '' } : x)) : list.map((x) => x.text ?? x))
export function partOf(whole, name, schema) {
  const label = labelOf(name), props = Object.keys(schema?.properties || {})
  if (label.startsWith('wire_')) {
    const key = label.slice(5), w = key === 'custom' ? { levels: arr(whole.custom?.levels).map((l) => l.checks) } : whole.wires?.[key]
    if (!w) return {}
    const asked = Object.keys(schema.properties.levels.properties)
    return { levels: Object.fromEntries(asked.map((l) => [l, checksIn(w.levels[Number(l.slice(1)) - 1] || [], schema.properties.levels.properties[l])])),
      evidence: arr(whole.evidence).filter((e) => e?.wire === key && asked.includes(`l${e.level}`)).map(({ wire: _, ...e }) => e) }
  }
  if (!label.startsWith('frame')) return whole
  const all = { found: whole.found, goals: whole.goals, stakeholders: arr(whole.stakeholders),
    custom: whole.custom ? { ...whole.custom, levels: whole.custom.levels.map((l) => l.name), sources: whole.custom.sources || ['m1'] } : { title: '', view: 'customer', about: '', levels: [], sources: [] },
    wires: Object.fromEntries(Object.entries(whole.wires || {}).map(([k, w]) => [k, { about: w.about || '', sources: w.sources || ['m1'] }])),
    targets: arr(whole.targets).map((t) => ({ milestone: t.milestone, levels: Object.entries(t.levels).map(([wire, level]) => ({ wire, level })) })) }
  return Object.fromEntries(props.map((k) => [k, all[k]]))
}
// what an endpoint with a token limit sends back for this answer: cut where the limit is reached, its thinking counted in it (a token a character)
export function limited(content, { limit, thinking = 0 }) {
  const room = Math.max(0, limit - thinking), cut = content.length > room
  return { choices: [{ message: { role: 'assistant', content: cut ? content.slice(0, room) : content }, finish_reason: cut ? 'length' : 'stop' }],
    usage: { completion_tokens: Math.min(limit, thinking + content.length), completion_tokens_details: { reasoning_tokens: Math.min(limit, thinking) } } }
}
// does this object keep to the schema, as a strict endpoint would make it (types, enums, no field left out or added) → '' or where it does not
export function breaks(x, s, at = '$') {
  const is = (t) => (t === 'null' ? x === null : t === 'array' ? Array.isArray(x) : t === 'integer' ? Number.isInteger(x) : t === 'object' ? !!x && typeof x === 'object' && !Array.isArray(x) : typeof x === t)
  if (![s.type].flat().some(is)) return `${at}: ${s.type}`
  if (s.enum && !s.enum.includes(x)) return `${at}: enum`
  if (s.type === 'array') for (const [i, y] of x.entries()) { const e = breaks(y, s.items, `${at}[${i}]`); if (e) return e }
  if (s.type === 'object') {
    const ks = Object.keys(s.properties)
    if (s.additionalProperties !== false || ks.join() !== s.required.join()) return `${at}: the schema itself is not strict`
    for (const k of Object.keys(x)) if (!ks.includes(k)) return `${at}.${k}: not in it`
    for (const k of ks) { const e = k in x ? breaks(x[k], s.properties[k], `${at}.${k}`) : `${at}.${k}: left out`; if (e) return e }
  }
  return ''
}
