// 회사 자료 — 어느 테이블의 어느 줄을 변경 기록 · 기준 사본 · 되돌리기에 넣는지 정하는 한 곳(change restore-from-change-log).
//   kept(t) → null            그 테이블은 넣지 않는다(버리고 다시 만들 수 있는 것)
//           → {where: null}   모든 줄
//           → {where: sql}    그 조건에 맞는 줄만(줄의 별칭은 a)
// 지금은 모든 테이블의 모든 줄이다. 넣지 않는 것이 생기면 여기만 바꾼다: 하루 사본(change.js) · 표시(past.js) · 기준 사본(base.js)이 이것을 따른다.
// (줄에 조건을 두는 첫 변경은 기록의 트리거(provision.js trackSql)와 견주기도 같은 조건을 쓰게 한다. 지금은 조건이 없어 넣지 않았다)
export const kept = (t) => (t ? { where: null } : null)
