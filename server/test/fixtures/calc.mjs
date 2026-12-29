// 계산식 시험의 칸(모두 지어낸 것): 견적과 주문. 찾는 함수는 query.js 의 find 와 같은 꼴을 준다.
import { err } from '../../lib/sor/types.js'
const C = (id, label, en, kind, more = {}) => ({ id, name: id.replace(/^[^-]*-/, ''), label, en, kind, sensitive: false, ...more })
const LEVEL = [{ value: 'urgent', label: '긴급' }, { value: 'high', label: '높음' }, { value: 'normal', label: '보통' }, { value: 'low', label: '낮음' }]
export const COLUMNS = [
  C('c-quote', '견적 금액', 'quote', 'money', { unit: '원' }), C('c-real', '실제 금액', 'actual amount', 'money', { unit: 'KRW' }), C('c-usd', '해외 금액', 'overseas amount', 'money', { unit: 'USD' }), C('c-bare', '메모 금액', 'noted amount', 'money'),
  C('c-each', '계약 금액', 'contract amount', 'money', { currency_by: 'c-cur' }), C('c-paid', '받은 금액', 'received amount', 'money', { currency_by: 'c-cur' }), C('c-other', '보증 금액', 'deposit', 'money', { currency_by: 'c-cur2' }),
  C('c-count', '수량', 'quantity', 'number'), C('c-hours', '공수', 'effort', 'number', { unit: '시간' }), C('c-due', '납기일', 'due date', 'date'), C('c-in', '접수일', 'received date', 'date'), C('c-end', '끝난 날', 'end date', 'date'), C('c-at', '끝난 때', 'end time', 'datetime'), C('c-at2', '확인한 때', 'checked time', 'datetime'),
  C('c-level', '긴급도', 'urgency', 'choice', { choices: LEVEL }), C('c-level2', '정한 긴급도', 'final urgency', 'choice', { choices: LEVEL.slice(0, 2) }), C('c-clash', '등급', 'grade', 'choice', { choices: [{ value: 'high', label: '상' }] }), C('c-cur', '통화', 'currency', 'choice', { choices: [{ value: 'KRW', label: '원' }, { value: 'USD', label: '달러' }] }),
  C('c-ok', '승인', 'approved', 'checkbox'), C('c-ok2', '재승인', 'approved again', 'checkbox'), C('c-memo', '메모', 'memo', 'text'), C('c-long', '내용', 'content', 'longtext'), C('c-mail', '메일', 'email', 'email'), C('c-phone', '전화', 'phone', 'phone'), C('c-who', '담당', 'owner', 'person'), C('c-file', '파일', 'file', 'file'),
  C('@def/p/접수/금액', '접수의 금액', 'amount of intake', 'number'),
]
const T = { id: 't-order', label: '주문' }, FAR = { id: 't-cust', label: '고객' }
export const find = (o) => {
  const column = COLUMNS.find((c) => c.id === o.column), path = o.path || []
  if (!column) throw err(422, '그런 칸이 없어요', 'query')
  return { table: path.length ? FAR : T, steps: path.map((id) => ({ id })), path, column }
}
export const nameOf = (at) => [at.column.label, at.column.en]
export const col = (column, path) => ({ ...(path ? { path } : {}), column: column.startsWith('@') ? column : `c-${column}` }), val = (value) => ({ value }), op = (name, of, more = {}) => ({ op: name, of, ...more }), today = { today: true }
