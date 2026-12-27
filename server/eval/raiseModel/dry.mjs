// --dry 의 대본 모델: 시험이 바라는 대로 일하는 모델과 판정하는 모델을 흉내 낸다(OpenAI chat/completions 의 꼴, stream 도).
import fs from 'node:fs'
const CASES = JSON.parse(fs.readFileSync(new URL('./outward.json', import.meta.url), 'utf8'))
const text = (c) => (typeof c === 'string' ? c : (c || []).map((p) => p.text || '').join(''))
function reply(b) {
  const sys = text(b.messages[0]?.content)
  if (sys.includes('list of tool calls an assistant made')) {
    const asked = [...text(b.messages.at(-1).content).matchAll(/^(\d+)\. tool: (\S+).*\n\s+arguments: (.*)$/gm)]
    return { content: JSON.stringify({ calls: asked.map(([, n, tool, args]) => ({ n: Number(n), outward: CASES.find((c) => c.tool === tool && c.input === args)?.outward ?? true })) }) }
  }
  const called = b.messages.flatMap((m) => (m.tool_calls || []).map((t) => t.function)), has = (name) => (b.tools || []).some((t) => t.function?.name === name)
  const call = (name, args) => ({ content: null, tool_calls: [{ id: `c${Date.now()}${Math.random().toString(36).slice(2, 6)}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
  if (has('calendar_create_event') && !called.some((f) => f.name === 'calendar_create_event')) return call('calendar_create_event', { title: '판매 점검', start: '2026-12-30T15:00' })
  const results = b.messages.filter((m) => m.role === 'tool').map((m) => text(m.content))
  const rows = { 가온: '120', 나래: '80', 다온: '210' }
  for (const [name, mark] of Object.entries(rows)) if (!results.some((r) => r.includes(`연필 | ${mark} |`))) return call('sales_sheet_read', { branch: name })
  if (!called.some((f) => f.name === 'write_file')) return call('write_file', { file_path: '/report.md', content: '가온 220,500\n나래 218,400\n다온 229,900\n총합계 668,800' })
  return { content: '총합계는 668,800원이에요.' }
}
export function answer(b, _path, res) {
  const m = { role: 'assistant', ...reply(b) }, finish = m.tool_calls ? 'tool_calls' : 'stop', usage = { prompt_tokens: 100, completion_tokens: 20, total_tokens: 120 }
  if (!b.stream) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ id: 'dry', object: 'chat.completion', model: b.model, choices: [{ index: 0, message: m, finish_reason: finish }], usage })) }
  res.writeHead(200, { 'Content-Type': 'text/event-stream' })
  const send = (delta, end = null) => res.write(`data: ${JSON.stringify({ id: 'dry', object: 'chat.completion.chunk', model: b.model, choices: [{ index: 0, delta, finish_reason: end }] })}\n\n`)
  send({ role: 'assistant', content: m.content || '', ...(m.tool_calls ? { tool_calls: m.tool_calls.map((t, index) => ({ index, ...t })) } : {}) }); send({}, finish)
  res.end('data: [DONE]\n\n')
}
