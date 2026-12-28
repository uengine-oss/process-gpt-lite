// The calls of a measurement as one model-trace/1 document (docs/model-call-trace/format.md): what was sent and what came back, of made-up material only.
// steps: [{ name, calls: claudeModel.mjs's log }]
import crypto from 'node:crypto'

const hex = (n) => crypto.randomBytes(n).toString('hex'), text = (content) => [{ type: 'text', content }]
const NAMES = { start: '첫 읽기', draft: '단계로 정리하기', redo: '다시 만들기' }
const promptOf = (label) => label.replace(/^goals_/, '').split('_')[0]
export function traceOf(steps, { name, effort } = {}) {
  const spans = [], prompts = {}, all = steps.flatMap((s) => s.calls), ms = (c) => Date.parse(c.at), end = (list) => Math.max(...list.map((c) => ms(c) + c.ms))
  const status = (list) => (list.some((c) => !c.over && !c.answer) ? 'error' : list.some((c) => c.over) ? 'cut' : 'ok')
  for (const s of steps.filter((x) => x.calls.length)) {
    const t0 = Math.min(...s.calls.map(ms)), id = hex(8)
    spans.push({ span_id: id, parent_span_id: null, kind: 'step', name: NAMES[s.name] || s.name, start_time: new Date(t0).toISOString(), duration_ms: end(s.calls) - t0, status: status(s.calls), attributes: {}, body: null })
    for (const c of [...s.calls].sort((a, b) => ms(a) - ms(b))) {
      const prompt = promptOf(c.name), version = crypto.createHash('sha256').update(c.system).digest('hex').slice(0, 12), finish = c.over ? 'length' : c.answer ? 'stop' : 'error'
      prompts[`${prompt}@${version}`] = { name: prompt, version, source: 'bundled', template: c.system }
      spans.push({ span_id: hex(8), parent_span_id: id, kind: 'call', name: c.name.replace(/^goals_/, ''), start_time: c.at, duration_ms: c.ms, status: status([c]),
        attributes: { 'gen_ai.operation.name': 'chat', 'gen_ai.request.model': c.model || '', 'gen_ai.request.max_tokens': c.maxTokens, 'gen_ai.request.temperature': c.temperature, 'gen_ai.request.reasoning.level': effort, 'gen_ai.output.type': 'json', 'gen_ai.response.finish_reasons': [finish],
          'gen_ai.usage.input_tokens': c.in || 0, 'gen_ai.usage.output_tokens': c.out || 0, 'gen_ai.prompt.name': prompt, 'gen_ai.prompt.version': version, 'pgpt.feature': 'project-goals', 'pgpt.job': 'goals_draft', 'pgpt.schema.name': c.name,
          'pgpt.input.chars': c.inChars, 'pgpt.output.chars': (c.answer || '').length, 'pgpt.body': 'kept', ...(c.over ? { 'error.type': 'cut' } : c.answer ? {} : { 'error.type': 'error' }) },
        body: { 'gen_ai.input.messages': [{ role: 'system', parts: text(c.system) }, { role: 'user', parts: text(c.user) }], 'gen_ai.output.messages': [{ role: 'assistant', parts: text(c.answer || ''), finish_reason: finish }] } })
    }
  }
  const t0 = Math.min(...all.map(ms)), sum = (k) => all.reduce((a, c) => a + (c[k] || 0), 0), of = (x) => all.filter((c) => status([c]) === x).length
  return { format: 'model-trace/1', run: { id: hex(16), source: 'eval', name, feature: 'project-goals', job: 'goals_draft', start_time: new Date(t0).toISOString(), duration_ms: end(all) - t0, status: status(all), calls: all.length, errors: of('error'), cuts: of('cut'),
    usage: { input_tokens: sum('in'), output_tokens: sum('out'), reasoning_output_tokens: 0 } }, spans, prompts }
}
