// 회사 자료 화면이 함께 쓰는 것: 부르기 · 종류의 이름 · 값 적기. 서버 routes/sor.js
import { ref } from 'vue'
import { api } from '../../api.js'
export { call } from '../board/boardApi.js'

export const KIND = { text: '글', longtext: '긴 글', email: '메일', phone: '전화', number: '숫자', money: '금액', date: '날짜', datetime: '날짜와 시각', choice: '고르기', checkbox: '예 · 아니오', person: '사람', ref: '다른 테이블의 행', file: '파일', other: '그 밖' }
export const SEE = { team: '팀 전체', case: '그 건에 함께한 사람', roles: '정한 역할', managers: '관리하는 사람만' }
export const q = (o) => { const s = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== null && v !== undefined && v !== '' && v !== false)).toString(); return s ? `?${s}` : '' }
const digits = (v) => { const [i, d] = String(v).split('.'); return i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') + (d && !/^0+$/.test(d) ? `.${d.replace(/0+$/, '')}` : '') }
export const numText = (v) => (v === null || v === undefined || v === '' ? '' : digits(v))
export const when = (t) => (t ? new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '')
// a value as a cell shows it. refs: {열: {names}} · people: {id: {name}}
export function shown(c, v, refs = {}) {
  if (v === '' || v === null || v === undefined) return ''
  if (c.kind === 'ref' || c.ref) return refs[c.id]?.names?.[v] || '(볼 수 없는 자료)'
  switch (c.kind) {
    case 'number': return numText(v) + (c.unit ? ` ${c.unit}` : '')
    case 'money': return numText(v) + (c.unit ? ` ${c.unit}` : '')
    case 'checkbox': return v ? '예' : '아니오'
    case 'choice': return c.choices?.find((x) => x.value === v)?.label ?? String(v)
    case 'datetime': return new Date(v).toLocaleString('ko-KR', { year: 'numeric', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })
    case 'person': return folk.value[v]?.name || '(이름을 모르는 사람)'
    case 'file': return v.name || ''
    default: return String(v)
  }
}
// what a cell shows is somebody's data, not the app's words
export const ours = (c, v, refs = {}) => !(c.kind === 'checkbox' || (c.kind === 'ref' && !refs[c.id]?.names?.[v]) || (c.kind === 'person' && !folk.value[v]))
export const folk = ref({})
let asked = null
export const needFolk = () => (asked ||= api('/people').then((r) => { folk.value = r || {} }).catch(() => { asked = null }))
// a file's address comes from a step's answer: only a web address or one of ours is opened
export const fileUrl = (v) => (/^(https?:\/\/|\/(?!\/))/i.test(v?.url || '') ? v.url : '')
export const linkTo = (t, row = null) => ({ path: `/data/${encodeURIComponent(t.id)}${row ? `/${encodeURIComponent(row)}` : ''}`, query: t.outside && t.connection ? { c: t.connection } : {} })
