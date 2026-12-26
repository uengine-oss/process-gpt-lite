// 정의의 갈림길에 적힌 조건식(sequence.properties.conditionFunction)을 한 양식 칸의 값으로 셈한다 (change process-board-case-flow, design.md D9).
// Process GPT 의 엔진(completion workitem_processor._evaluate_sequence_conditions)은 이 식을 모델 없이 그대로 셈한다 — 「<양식 id>: <식>」이면
// 그 양식의 값만 본다. 사람이 고른 값이 어느 길로 가는지 화면이 미리 말하려면 같은 식을 여기서도 읽어야 한다. 그래서 파이썬 식의 아주 작은
// 부분만 읽는다: 이름, 글 · 수 · True/False/None, == != < <= > >=, in · not in, and · or · not, 괄호, 목록. 그 밖의 것(함수 부르기 · 점 · 셈)이나
// 모르는 이름이 결과를 가르면 null(모른다) — 짐작하지 않는다. 글의 뜻은 읽지 않는다. 파이썬과 똑같이 셈할 수 있는 것만 셈한다: 앞에서부터 읽다 모르는
// 이름을 만나면 뒤가 참이어도 모른다(파이썬은 거기서 오류다), and · or 는 고른 값을 돌려준다, True 는 1 과 같다, 글과 수는 다르고 앞뒤도 없다, 이름은 한
// 덩어리로 적은 글자(NFKC)만 같다고 본다 — 파이썬이 식의 이름만 그 꼴로 바꾸고 값의 이름은 그대로 두기 때문이다.
const KEYWORDS = new Set('False None True and as assert async await break class continue def del elif else except finally for from global if import in is lambda nonlocal not or pass raise return try while with yield'.split(' '))
export const sameName = (s) => String(s) === String(s).normalize('NFKC')
const TOKEN = /[ \t]*(?:(==|!=|<=|>=|<|>|\(|\)|\[|\]|,)|('(?:[^'\\\n\r]|\\.)*'|"(?:[^"\\\n\r]|\\.)*")|(\d+(?:\.\d+)?)|([\p{L}_][\p{L}\p{N}_]*))/uy
const ESC = { n: '\n', t: '\t', r: '\r', '\\': '\\', "'": "'", '"': '"' }

function tokens(text) {
  const out = []
  TOKEN.lastIndex = 0
  while (TOKEN.lastIndex < text.length) {
    if (!text.slice(TOKEN.lastIndex).trim()) break
    const m = TOKEN.exec(text)
    if (!m) return null
    if (m[1]) out.push({ t: m[1] })
    else if (m[2]) {
      let bad = false
      const s = m[2].slice(1, -1).replace(/\\(u[0-9a-fA-F]{4}|.)/g, (_, c) => (c[0] === 'u' && c.length === 5 ? String.fromCharCode(parseInt(c.slice(1), 16)) : ESC[c] ?? ((bad = true), c)))
      if (bad) return null
      out.push({ t: 'lit', v: s })
    } else if (m[3]) {
      if (/^0\d*[1-9]/.test(m[3]) || Number(m[3]) > Number.MAX_SAFE_INTEGER) return null // (007: an error in Python)
      out.push({ t: 'lit', v: Number(m[3]) })
    } else if (!sameName(m[4]) || (KEYWORDS.has(m[4]) && !['and', 'or', 'not', 'in', 'True', 'False', 'None'].includes(m[4]))) return null
    else out.push({ t: ['and', 'or', 'not', 'in'].includes(m[4]) ? m[4] : m[4] === 'True' || m[4] === 'False' || m[4] === 'None' ? 'lit' : 'name', v: { True: true, False: false, None: null }[m[4]] ?? (m[4] === 'None' ? null : m[4]) })
  }
  return out
}

const UNKNOWN = Symbol('unknown')
const truthy = (v) => (v === UNKNOWN ? UNKNOWN : Array.isArray(v) ? v.length > 0 : !!v)
// Python's ==, for the values read here: True is 1, a text is never a number; lists are not compared
const num = (v) => (typeof v === 'boolean' ? Number(v) : v)
const equal = (a, b) => (Array.isArray(a) || Array.isArray(b) ? UNKNOWN : num(a) === num(b))
const astral = (s) => /[\ud800-\udfff]/.test(s)
function compare(op, a, b) {
  if (a === UNKNOWN || b === UNKNOWN) return UNKNOWN
  if (op === '==' || op === '!=') { const r = equal(a, b); return r === UNKNOWN ? r : r === (op === '==') }
  if (op === 'in' || op === 'not in') {
    if (Array.isArray(b)) { const rs = b.map((x) => equal(a, x)); return rs.includes(UNKNOWN) ? UNKNOWN : rs.includes(true) === (op === 'in') }
    if (typeof a !== 'string' || typeof b !== 'string') return UNKNOWN
    return b.includes(a) === (op === 'in')
  }
  // (an order between a text and a number is an error in the engine — not guessed here)
  if (typeof a !== typeof b || !['number', 'string'].includes(typeof a) || (typeof a === 'string' && (astral(a) || astral(b)))) return UNKNOWN
  return op === '<' ? a < b : op === '<=' ? a <= b : op === '>' ? a > b : a >= b
}

// expr with env ({name: value}) → true | false | null (it can't be told from these names alone)
export function evalCond(expr, env = {}) {
  const ts = tokens(String(expr || ''))
  if (!ts?.length) return null
  let i = 0
  const peek = () => ts[i]?.t
  const take = (t) => (peek() === t ? ts[i++] : null)
  class Bad extends Error {}
  const or = () => { let v = and(); while (take('or')) { const b = and(), a = truthy(v); v = a === UNKNOWN ? UNKNOWN : a ? v : b } return v }
  const and = () => { let v = not(); while (take('and')) { const b = not(), a = truthy(v); v = a === UNKNOWN ? UNKNOWN : a ? b : v } return v }
  const not = () => { if (!take('not')) return cmp(); const v = truthy(not()); return v === UNKNOWN ? UNKNOWN : !v }
  const cmp = () => {
    const a = atom()
    const op = ['==', '!=', '<', '<=', '>', '>=', 'in'].includes(peek()) ? ts[i++].t : peek() === 'not' && ts[i + 1]?.t === 'in' ? ((i += 2), 'not in') : null
    if (!op) return a
    const r = compare(op, a, atom())
    if (['==', '!=', '<', '<=', '>', '>=', 'in'].includes(peek())) throw new Bad() // (chained comparisons: not read)
    return r
  }
  const atom = () => {
    if (take('(')) { const v = or(); if (!take(')')) throw new Bad(); return v }
    if (take('[')) {
      const list = []
      while (!take(']')) { list.push(atom()); if (peek() !== ']' && !take(',')) throw new Bad() }
      return list.includes(UNKNOWN) ? UNKNOWN : list
    }
    const l = take('lit')
    if (l) return l.v
    const n = take('name')
    if (!n) throw new Bad()
    return Object.hasOwn(env, n.v) ? env[n.v] : UNKNOWN
  }
  try {
    const v = truthy(or())
    return i === ts.length && v !== UNKNOWN ? v : null
  } catch (e) { if (e instanceof Bad) return null; throw e }
}

// 「<form id>: <expression>」 → {scope, expr}: the engine splits at the first colon and takes the left side as a form's id when it is one
export function scopeOf(fn, formIds = []) {
  const s = String(fn || '').trim()
  const at = s.indexOf(':')
  const head = at > 0 ? s.slice(0, at).trim() : ''
  return head && formIds.includes(head) ? { scope: head, expr: s.slice(at + 1).trim() } : { scope: null, expr: s }
}
