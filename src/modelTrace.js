// 모델 호출 기록 화면의 셈 (change model-call-trace, components/ModelTraceView.vue): a run's document (docs/model-call-trace/format.md) as rows of
// a tree with time bars, and two runs side by side. Nothing here asks the server or reads words.
const A = (s, k) => s?.attributes?.[k]
// what a call was shown against: how much of its limit the answer used (null without a limit)
export function limitUse(span) {
  const max = A(span, 'gen_ai.request.max_tokens'), used = A(span, 'gen_ai.usage.output_tokens')
  return max ? { max, used: used ?? null, share: used == null ? null : Math.min(1, used / max) } : null
}

// → [{span, depth, left, width}] in the order of the tree: a parent, then what is under it by start. left · width: percents of the run's time.
export function treeRows(doc) {
  const spans = doc?.spans || [], ids = new Set(spans.map((s) => s.span_id)), under = new Map()
  for (const s of spans) {
    const p = ids.has(s.parent_span_id) && s.parent_span_id !== s.span_id ? s.parent_span_id : null
    under.set(p, [...(under.get(p) || []), s])
  }
  const at = (s) => Date.parse(s.start_time)
  const from = Math.min(...spans.map(at)), to = Math.max(...spans.map((s) => at(s) + s.duration_ms), from + 1), all = to - from
  const rows = [], seen = new Set()
  const walk = (p, depth) => {
    for (const s of (under.get(p) || []).sort((a, b) => at(a) - at(b))) {
      if (seen.has(s.span_id)) continue
      seen.add(s.span_id)
      const left = ((at(s) - from) / all) * 100
      rows.push({ span: s, depth, left, width: Math.max(0.6, Math.min(100 - left, (s.duration_ms / all) * 100)) })
      walk(s.span_id, depth + 1)
    }
  }
  walk(null, 0)
  // (a circle of parents, never written by the server: shown at the top rather than lost)
  for (const s of spans) if (!seen.has(s.span_id)) rows.push({ span: s, depth: 0, left: ((at(s) - from) / all) * 100, width: 0.6 })
  return rows
}

// Two runs, call by call: the nth call of a name beside the nth call of that name in the other. → [{name, a, b, diff: [field]}], a or b null when
// the other run made no such call
const FIELDS = { version: 'gen_ai.prompt.version', model: 'gen_ai.request.model', limit: 'gen_ai.request.max_tokens', effort: 'gen_ai.request.reasoning.level', temperature: 'gen_ai.request.temperature' }
export function compareRuns(a, b) {
  const calls = (d) => { const n = new Map(); return (d?.spans || []).filter((s) => s.kind === 'call').map((s) => { const i = (n.get(s.name) || 0) + 1; n.set(s.name, i); return [`${s.name}#${i}`, s] }) }
  const left = calls(a), right = new Map(calls(b)), rows = []
  for (const [key, s] of left) {
    const o = right.get(key) || null
    right.delete(key)
    rows.push({ name: s.name, a: s, b: o, diff: o ? [...Object.keys(FIELDS).filter((f) => A(s, FIELDS[f]) !== A(o, FIELDS[f])), ...(s.status !== o.status ? ['status'] : [])] : [] })
  }
  for (const s of right.values()) rows.push({ name: s.name, a: null, b: s, diff: [] })
  return rows
}
export const attr = A
export const promptOf = (doc, span) => doc?.prompts?.[`${A(span, 'gen_ai.prompt.name')}@${A(span, 'gen_ai.prompt.version')}`] || null
