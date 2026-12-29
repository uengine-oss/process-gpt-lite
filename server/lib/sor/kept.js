// 회사 자료 — 어느 테이블의 어느 줄을 변경 기록 · 기준 사본 · 되돌리기에 넣는지 정하는 한 곳(change restore-from-change-log).
//   kept(t) → null            그 테이블은 넣지 않는다(버리고 다시 만들 수 있는 것)
//           → {where: null}   모든 줄
//           → {where: sql}    그 조건에 맞는 줄만(줄의 별칭은 a)
// 회사의 테이블은 모든 줄이다. 고친 값(_sys.grown_values, id 는 @values)은 사람이 적은 줄만이다: 모델이 채운 값은 원본에서 다시 만들 수 있다.
// 하루 사본(change.js) · 표시와 지난날의 표(past.js) · 기준 사본(base.js) · 견주기(check.js)가 이것을 따르고, 기록의 트리거도 같은 조건을 받는다(provision.js trackSql origin).
export const kept = (t) => (!t ? null : t.id === '@values' ? { where: "a.origin = 'person'" } : { where: null })
// where a table of the mark lies: the corrected values are beside the log, not among the company's own tables
export const placeOf = (conn, t) => (t.id === '@values' ? `${conn.schema_name}_sys` : conn.schema_name)
