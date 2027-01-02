// 회사 자료 — 답을 글로(change data-ask-anywhere). 채팅의 말풍선, 대화의 지난 말, 에이전트의 도구가 같은 글을 쓴다. 숫자와 설명은 모두 서버가 만든 것이다.
import { L } from './say.js'

const comma = (v) => String(v).replace(/\B(?=(\d{3})+(?!\d))(?<!\.\d*)/g, ','), one = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const num = (m, v, unit = m.unit) => (v === null || v === undefined ? L('값 없음', 'no value') : `${m.kind === 'number' || m.kind === 'money' || m.kind === 'duration' ? comma(v) : v}${unit ? (/^[가-힣%]/.test(unit) ? unit : ` ${unit}`) : ''}`)
const cell = (c, v, unit = c.unit) => (v === null || v === undefined || v === '' ? L('비어 있음', 'empty') : ['number', 'money'].includes(c.kind) ? num({ kind: c.kind }, v, unit) : c.kind === 'checkbox' ? (v === 'true' ? L('예', 'yes') : v === 'false' ? L('아니오', 'no') : v) : one(v).slice(0, 400))
const linesOf = (list, max) => {
  const rows = list.rows.slice(0, max).map((r) => `- ${r.cells.map((v, i) => { const c = list.columns[i]; return i === 0 && c.label === L('건 이름', 'Case name') ? cell(c, v) : `${c.label}${c.step ? ` (${c.step})` : ''}: ${cell(c, v, r.units?.[i] || c.unit)}` }).join(' · ')}`)
  return [...rows, ...(list.total > rows.length ? [L(`모두 ${list.total}건 가운데 ${rows.length}건이에요.`, `${rows.length} of ${list.total}.`)] : [])]
}
// a: what ask() gave → markdown a person (or an agent) reads
export function tell(a, { max = 10 } = {}) {
  if (a.kind !== 'answer') return a.say || a.message || ''
  const r = a.result, out = []
  if (r.hidden) return r.notes.join(' ')
  if (r.first) out.push(r.first)
  if (r.list) out.push(r.list.rows.length ? linesOf(r.list, max).join('\n') : L('조건에 맞는 것이 없어요. 조건을 바꿔 다시 물어봐 주세요.', 'Nothing matches.'))
  else if (!r.groups.length) out.push(r.measures.map((m, i) => `${m.label}${m.step ? ` (${m.step})` : ''}: **${num(m, r.rows[0]?.values[i] ?? (m.op === 'count' ? '0' : null))}**`).join(' · '))
  else {
    out.push(`${r.title}`, r.rows.length ? r.rows.slice(0, max * 2).map((x) => `- ${x.labels.join(' · ')}: ${r.measures.map((m, i) => num(m, x.values[i])).join(' · ')}`).join('\n') : L('조건에 맞는 것이 없어요. 조건을 바꿔 다시 물어봐 주세요.', 'Nothing matches.'))
    for (const m of r.measures) if (m.total !== null && m.total !== undefined) out.push(L(`합계: ${num(m, m.total)}`, `Total: ${num(m, m.total)}`))
  }
  if (r.matches?.rows.length) out.push(`${L('해당하는 건', 'The cases')}\n${linesOf(r.matches, max).join('\n')}`)
  const lack = r.read?.lack || []
  if (lack.length) out.push(`${L('읽지 못한 건', 'Not read')}\n${lack.slice(0, max).map((x) => `- ${x.name}: ${x.why}`).join('\n')}${r.read.lacks > max ? `\n${L(`모두 ${r.read.lacks}건이에요.`, `${r.read.lacks} in all.`)}` : ''}`)
  out.push([a.where, r.from, r.how ? L(`계산: ${r.how}`, `Worked out: ${r.how}`) : null, ...r.notes].filter(Boolean).join(' '))
  return out.filter(Boolean).join('\n\n')
}
