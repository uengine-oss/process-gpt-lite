// 팀 보드 · 작업 자세히가 함께 쓰는 말과 표기 (change team-shared-jobs)
export const REACH = { team: '팀', department: '부서', company: '회사' }

// 상태 표시 하나(가장 먼저 알아야 할 것): 제공자가 확인하는 중 → 일시정지 → 최근 실행 실패. 문제가 없으면 null
export function stateOf(j) {
  if (j.state === 'held') return { id: 'held', text: j.mine ? '공유하려면 확인해 주세요' : '공유한 사람 확인 대기' }
  if (j.paused) return { id: 'paused', text: '일시정지됨' }
  if (j.last_failed) return { id: 'failed', text: '최근 실행 실패' }
  return null
}

// 카드의 미리 보기: 한 줄로 잘린 결과 글에서 마크다운 기호만 걷는다(글자 그대로 보이는 자리라 HTML 로 그리지 않는다)
export const preview = (text) => String(text || '').replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`#|>]+|-{3,}/g, ' ').replace(/\s+/g, ' ').trim()

export const n = (v) => Number(v || 0).toLocaleString('ko-KR')
