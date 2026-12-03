// A JSON answer that came wrapped in one Markdown fence ("```json\n{…}\n```") → the JSON inside it.
// Claude has no counterpart to response_format json_object (it needs a schema), so depending on the prompt it fences the
// object. Only a reply that is exactly one fenced block whose inside parses as JSON is unwrapped; anything else
// (prose around it, another language tag, a broken inside) comes back as null and the caller keeps the text as it was.
export function unfenceJson(text) {
  if (typeof text !== 'string') return null
  const t = text.trim()
  if (t.length < 6 || !t.startsWith('```') || !t.endsWith('```')) return null
  const inner = t.slice(3, -3)
  const nl = inner.indexOf('\n')
  if (nl < 0) return null
  const tag = inner.slice(0, nl).trim().toLowerCase()
  if (tag !== '' && tag !== 'json') return null
  const body = inner.slice(nl + 1).trim()
  try { JSON.parse(body) } catch { return null }
  return body
}

// A JSON answer the model wrote after its reasoning, in prose (Claude 5.5 behind the company's model proxy: thinking is dropped there, so
// it reasons in the answer itself and ends it with the object — 2026-12-04 production, the intent question on claude-sonnet-5-5 answered
// 「The control is … By_words is the better fit …\n\n<br>\n\n{"probabilities": {…}}」 and 「… as a second possibility.\n\n```json\n{…}\n```」:
// every such answer was read as no judgment, and the action waited on an approval card) → the JSON it ends with: the fenced block it ends
// with, else the object or array that runs from its first opener to its very end. Only one: prose before it that holds another fence or
// another opener ({ or [) — a quoted page, an earlier draft, a second answer — gives null, since which one is the answer cannot be told
// (independent review 2026-12-04: the last of two answers won, a fence quoting the page won). Nothing may follow it; null when it does not
// end in JSON. One parse, whatever the length.
export function jsonAtEnd(text) {
  if (typeof text !== 'string') return null
  const t = text.trim()
  if (t.endsWith('```')) {
    const open = t.lastIndexOf('```', t.length - 4)
    if (open < 0) return null
    const before = t.slice(0, open)
    if (before.includes('```') || before.includes('{') || before.includes('[')) return null
    return unfenceJson(t.slice(open))
  }
  const last = t.slice(-1)
  if (last !== '}' && last !== ']') return null
  const i = t.search(last === '}' ? /\{/ : /[[{]/)
  if (i < 0) return null
  const before = t.slice(0, i)
  if (before.includes('```') || before.includes('[') || before.includes('{')) return null
  const body = t.slice(i)
  try { JSON.parse(body) } catch { return null }
  return body
}

// What a JSON answer (response_format json_object) is to be read as: null when it parses as it is; else the JSON inside its one fence
// (unfenceJson), else the JSON it ends with after prose (jsonAtEnd); null when there is none.
export function jsonBody(text) {
  if (typeof text !== 'string') return null
  try { JSON.parse(text); return null } catch { /* fenced, or after prose */ }
  return unfenceJson(text) ?? jsonAtEnd(text)
}
