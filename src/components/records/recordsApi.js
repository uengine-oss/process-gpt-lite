// 업무 기록(업무 원장) 화면이 함께 쓰는 것: 부르기와 값 · 시간 적기. 서버 routes/records.js
export { call } from '../board/boardApi.js'

export const TYPE = { text: '글', longtext: '긴 글', number: '숫자', date: '날짜', choice: '고르기', checkbox: '예 · 아니오', email: '메일', phone: '전화', file: '파일' }
export const numText = (v) => (typeof v === 'number' ? v.toLocaleString('ko-KR', { maximumFractionDigits: 2 }) : String(v ?? ''))
// a value as a cell shows it
export function shown(f, v) {
  if (v === '' || v === null || v === undefined) return ''
  if (typeof v === 'boolean') return v ? '예' : '아니오'
  if (typeof v === 'object') return v.name || ''
  return f?.type === 'number' ? numText(v) : String(v)
}
export const when = (t) => (t ? new Date(t).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) : '')
export const dayOf = (t) => (t ? new Date(t).toLocaleDateString('ko-KR', { year: 'numeric', month: 'numeric', day: 'numeric' }) : '')
// hours as people say them
export function span(h) {
  if (h === null || h === undefined) return ''
  if (h < 1) return `${Math.max(1, Math.round(h * 60))}분`
  if (h < 24) return `${h < 10 ? Math.round(h * 10) / 10 : Math.round(h)}시간`
  return `${Math.round(h / 2.4) / 10}일`
}
// a file's address comes from a step's answer: only a web address or one of ours is opened
export const fileUrl = (v) => (/^(https?:\/\/|\/(?!\/))/i.test(v?.url || '') ? v.url : '')
