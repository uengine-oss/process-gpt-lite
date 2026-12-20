// 습관 · 방식 항목의 「왜(why)」 · 「언제 쓰나(how_to_apply)」 · 「고친 때(modified)」 — 2026-12-20 change person-habits-across-projects
// (PO 승인 A-1220-03 「추천선택」: 안 A — Claude Code 메모의 Why · How to apply · modified 를 지금 자리의 항목에 칸으로 더함).
// A 칸은 모델이 쓴 문장이 아니다: 둘 중 하나다.
//   · 그 사람이 한 말 그대로 — 「…」 로 싼 인용(그 습관을 만든 대화에서, 그 사람의 줄에 실제로 있는 글만; 120자 안)
//   · 정해진 사건 이름 — 「카드에서 승인함」 · 「직접 보여 줌」 · 「3번 같은 작업을 끝냄」 (코드에 고정된 글)
// 인용이 없으면 비워 둔다(how_to_apply 도 같다). 페이지 글 · 모델의 답은 들어오지 않는다 — 습관이 다른 에이전트의 지시가 되는 길을 열지 않는다.
import { L } from './lang.js'

export const WHY_MAX = 120
const clean = (s, n) => String(s ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
const unwrap = (s) => clean(s, 400).replace(/^[「『"'“‘]+|[」』"'”’]+$/g, '').trim()

// a person's own words as a quote entry (「…」), '' when there are none
export const quote = (s) => {
  const t = unwrap(s)
  return t ? `「${t.slice(0, WHY_MAX - 2)}」` : ''
}
// the fixed event a habit came from — `how` of a habit: approved on a task's card · shown by the person's own hand
export const eventWhy = (how) => (how === 'shown' ? L('직접 보여 줌', 'Showed it by hand') : how === 'approved' ? L('카드에서 승인함', 'Approved on a task card') : '')
// a way that shows up from finished tasks alone (lib/personWays.js)
export const usesWhy = (n) => (n > 0 ? L(`${n}번 같은 작업을 끝냄`, `Finished the same work ${n} times`) : '')
// the last of the person's own words for a task (browser task: saidOwn), as a quote
export const lastSaid = (list) => quote([...(Array.isArray(list) ? list : [])].map((w) => clean(w, 400)).filter(Boolean).pop() || '')

// A quote a model gave is kept only if it really is in one of the person's own lines (words matched as written, spacing and case aside) —
// never a sentence the model made. own: the person's own lines' texts. → the quote (「…」) or ''
export function verified(said, own = []) {
  const t = unwrap(said).slice(0, WHY_MAX - 2)
  if (t.length < 3) return ''
  const low = t.toLowerCase()
  return (own || []).some((o) => clean(o, 9999).toLowerCase().includes(low)) ? `「${t}」` : ''
}

const iso = (v) => (v && !Number.isNaN(Date.parse(v)) ? new Date(v).toISOString() : '')
// the three fields of an entry, cleaned (only what is there)
export function fieldsOf(x) {
  if (!x || typeof x !== 'object') return {}
  const m = { why: clean(x.why, WHY_MAX), how_to_apply: clean(x.how_to_apply, WHY_MAX), modified: iso(x.modified) }
  return Object.fromEntries(Object.entries(m).filter(([, v]) => v))
}
