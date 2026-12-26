// 예제 1 — 소프트웨어 공장: 요청 하나가 계획 검토 · 구현 · 검증 · 검수를 거쳐 반영되고 알려진다. PO 만 받아들이고 · 버리고 · 미루고 · 알리기를 정한다.
// 다른 역할은 요청하고 피드백을 보낸다. 끝난 건에 할 말이 생기면 새 건을 만들고 「이어지는 앞 요청」에 적는다. 자료는 모두 가상.
const PO = 'PO', DEV = '개발 담당', BUILD = '구현 담당', OPS = '운영 담당', ASK = '요청자'
const T = '입력에 없는 사실은 지어내지 않고 「[확인 필요]」로 둔다.'
export const TYPES = ['기능 추가', '개선', '결함 수정', '운영', '문서 · 영상', '조사']

export default {
  id: 'software-factory', pid: 'company_software_factory', mapKey: 'p:company-software-factory', name: '소프트웨어 공장', icon: '🏭',
  description: '제품에 대한 요청을 받아 계획을 검토하고, 만들고 검증해 검수한 뒤 반영하고 알린다',
  roles: [
    { name: ASK, hint: '요청을 올리는 사람' }, { name: PO, hint: '받아들일지 · 다시 할지 · 미룰지 · 버릴지 · 알릴지 정하는 한 사람' },
    { name: BUILD, hint: '만드는 쪽 — 에이전트를 고르면 에이전트가 하고, 사람을 고르면 그 사람이 한다', agent: true },
    { name: DEV, hint: '만든 것을 검증하고 검수 요청서를 확인하는 사람' }, { name: OPS, hint: '운영에 반영하고 공지를 보내는 사람' },
  ],
  steps: [
    { id: 'a_request', name: '요청 접수', role: ASK, text: '무엇이 왜 필요한지 적는다', instruction: '바라는 결과를 먼저 적고, 지금 무엇이 불편한지 덧붙인다. 끝난 요청에 이어지는 일이면 앞 요청의 제목을 적는다.', next: 'a_plan',
      fields: [
        { key: 'request_title', text: '제목', type: 'text', rec: 'change.title' }, { key: 'req_type', text: '유형', type: 'select', options: TYPES, rec: 'change.req_type' },
        { key: 'want', text: '바라는 것', type: 'textarea', rec: 'change.want' }, { key: 'product_area', text: '어느 화면 · 기능인가', type: 'text', rec: 'change.product_area' },
        { key: 'follows', text: '이어지는 앞 요청(있으면)', type: 'text', rec: 'change.follows' } ] },
    { id: 'a_plan', name: '계획 검토', role: PO, text: '계획서를 읽고 할지 정한다', ask: '할 일인가',
      instruction: `계획서에는 요청을 이해한 내용, 바꿀 것과 바꾸지 않을 것, 사용자에게 보이는 변화, 확인 방법, 걱정되는 점을 적는다. ${T}`, checkpoints: ['요청한 사람이 바라는 결과가 계획에 있다', '하지 않을 것이 적혀 있다'],
      fields: [{ key: 'scope', text: '이번에 할 범위', type: 'textarea', rec: 'change.scope' }, { key: 'plan_days', text: '예상 작업일', type: 'number', rec: 'change.plan_days' }],
      doc: { key: 'plan_doc', name: '계획서', format: 'docx', auto: true, rec: 'change.plan_doc' }, reasonRec: 'change.closed_why', decisionRec: 'change.plan_result',
      ways: [{ value: 'approve', label: '승인', to: 'a_build', kind: 'go', p: 0.8, roles: [PO], when: '이번에 하기로 하면' }, { value: 'reject', label: '거절', to: 'end', kind: 'reject', p: 0.2, roles: [PO], when: '하지 않기로 하면', other: true }] },
    { id: 'a_build', name: '구현', role: BUILD, text: '계획대로 만들고 무엇을 바꿨는지 남긴다', instruction: '검수에서 돌아왔으면 피드백을 먼저 읽고 그 부분을 고친다. 바꾼 것, 바꾸지 못한 것과 까닭, 확인하는 방법을 적는다.', checkpoints: ['계획의 범위를 모두 다뤘다'], next: 'a_verify',
      fields: [{ key: 'built', text: '바꾼 것', type: 'textarea', rec: 'change.built' }, { key: 'demo_url', text: '볼 수 있는 주소(있으면)', type: 'text' }] },
    { id: 'a_verify', name: '검증', role: DEV, text: '만든 것을 시험하고 검수 요청서를 확인해 낸다',
      instruction: `검수 요청서에는 요청, 바뀐 것, 확인하는 순서, 시험 결과, 남은 문제를 적는다. 시험하지 않은 것은 시험하지 않았다고 적는다. ${T}`, checkpoints: ['시험한 것과 하지 않은 것을 나눠 적었다'], next: 'a_review',
      fields: [{ key: 'tests', text: '시험한 것과 결과', type: 'textarea', rec: 'change.tests' }, { key: 'known_issues', text: '남은 문제', type: 'textarea', rec: 'change.known_issues' }],
      doc: { key: 'review_doc', name: '검수 요청서', format: 'docx', auto: true, rec: 'change.review_doc' } },
    { id: 'a_review', name: '검수', role: PO, text: '바뀐 것을 보고 받아들일지 정한다', ask: '받아들이나',
      instruction: '데모 영상과 검수 요청서를 보고 정한다. 「피드백」은 구현으로 돌아가고, 「보류」는 이 단계에 그대로 남는다. 「버림」은 건을 끝내므로 까닭을 적는다.', checkpoints: ['요청한 결과가 화면에 보인다'],
      fields: [{ key: 'reviewed_on', text: '검수한 날', type: 'date', rec: 'review.reviewed_on' }, { key: 'review_note', text: '피드백 · 보류하는 까닭', type: 'textarea', rec: 'review.note' }], doc: { key: 'demo_video', name: '데모 영상', format: 'mp4', auto: true, rec: 'review.demo_video' }, reasonRec: 'change.closed_why', decisionRec: 'review.result',
      ways: [
        { value: 'accept', label: '승인', to: 'a_release', kind: 'go', p: 0.6, roles: [PO], when: '받아들이면' }, { value: 'feedback', label: '피드백', to: 'a_build', kind: 'back', p: 0.2, roles: [PO], when: '고칠 것이 있으면' },
        { value: 'hold', label: '보류', to: 'a_review', kind: 'back', p: 0.1, roles: [PO], when: '지금 정하지 않으면', other: true }, { value: 'discard', label: '버림', to: 'end', kind: 'reject', p: 0.1, roles: [PO], when: '쓰지 않기로 하면' } ] },
    { id: 'a_release', name: '반영', role: OPS, text: '승인된 것을 운영에 반영하고 확인한다', instruction: '반영한 뒤 실제 화면에서 한 번 해 본다.', checkpoints: ['운영에서 바뀐 것을 확인했다'], next: 'a_announce',
      fields: [{ key: 'released_on', text: '반영한 날', type: 'date', rec: 'change.released_on' }, { key: 'release_note', text: '반영 확인', type: 'textarea', rec: 'change.release_note' }] },
    { id: 'a_announce', name: '알리기', role: PO, text: '사용자에게 알릴지 정한다', ask: '알리나', instruction: '설명 영상과 알리는 글을 확인한다. 영상과 글은 초안이고, 보내는 것은 사람이다.',
      fields: [{ key: 'announce_text', text: '알리는 글', type: 'textarea', rec: 'change.announce_text' }], doc: { key: 'explain_video', name: '설명 영상', format: 'mp4', auto: true, rec: 'change.explain_video' },
      ways: [{ value: 'send', label: '진행', to: 'a_notice', kind: 'go', p: 0.4, roles: [PO], when: '알리기로 하면' }, { value: 'skip', label: '안 함', to: 'end', kind: 'finish', p: 0.6, roles: [PO], when: '알릴 것이 없으면', other: true }] },
    { id: 'a_notice', name: '공지 보내기', role: OPS, text: '정해진 글과 영상을 사용자에게 보낸다', instruction: '에이전트는 보내지 않는다. 사람이 보낸 뒤 어디에 보냈는지 적는다.', next: 'end',
      fields: [{ key: 'sent_where', text: '보낸 곳', type: 'text', rec: 'change.sent_where' }, { key: 'sent_on', text: '보낸 날', type: 'date', rec: 'change.sent_on' }] },
  ],
  // 검수는 할 때마다 한 줄: 몇 번 돌려보냈는지와 주마다의 결과가 여기서 나온다
  tables: [
    { key: 'change', id: 't-change', name: 'change_requests', label: '변경 요청', title: 'title', columns: [
      { key: 'title', label: '제목', kind: 'text' }, { key: 'req_type', label: '유형', kind: 'choice', choices: TYPES }, { key: 'want', label: '바라는 것', kind: 'longtext' }, { key: 'product_area', label: '화면 · 기능', kind: 'text' },
      { key: 'follows', label: '이어지는 앞 요청', kind: 'text' }, { key: 'plan_result', label: '계획 검토 결과', kind: 'choice', choices: [{ value: 'approve', label: '승인' }, { value: 'reject', label: '거절' }] },
      { key: 'scope', label: '범위', kind: 'longtext' }, { key: 'plan_days', label: '예상 작업일', kind: 'number', unit: '일' }, { key: 'plan_doc', label: '계획서', kind: 'file' }, { key: 'built', label: '바꾼 것', kind: 'longtext' },
      { key: 'tests', label: '시험 결과', kind: 'longtext' }, { key: 'known_issues', label: '남은 문제', kind: 'longtext' }, { key: 'review_doc', label: '검수 요청서', kind: 'file' }, { key: 'released_on', label: '반영한 날', kind: 'date' },
      { key: 'release_note', label: '반영 확인', kind: 'longtext' }, { key: 'announce_text', label: '알리는 글', kind: 'longtext' }, { key: 'explain_video', label: '설명 영상', kind: 'file' },
      { key: 'sent_where', label: '알린 곳', kind: 'text' }, { key: 'sent_on', label: '알린 날', kind: 'date' }, { key: 'closed_why', label: '끝낸 까닭', kind: 'longtext' } ] },
    { key: 'review', id: 't-review', name: 'change_reviews', label: '검수 기록', title: 'result', per: 'step', columns: [
      { key: 'change', label: '변경 요청', ref: 'change' },
      { key: 'result', label: '검수 결과', kind: 'choice', choices: [{ value: 'accept', label: '승인' }, { value: 'feedback', label: '피드백' }, { value: 'hold', label: '보류' }, { value: 'discard', label: '버림' }] },
      { key: 'reviewed_on', label: '검수한 날', kind: 'date' }, { key: 'note', label: '검수 의견', kind: 'text' }, { key: 'demo_video', label: '데모 영상', kind: 'file' } ] },
  ],
  queries: [
    { name: '주마다 검수 결과', table: 'review', group: [{ column: 'review.reviewed_on', by: 'week' }, { column: 'review.result' }] }, { name: '검수 결과별 횟수', table: 'review', group: [{ column: 'review.result' }] },
    { name: '피드백으로 다시 만든 요청', table: 'review', group: [{ column: 'review.change' }], where: [{ column: 'review.result', op: 'is', value: ['feedback'] }] }, { name: '계획 검토 결과', table: 'change', group: [{ column: 'change.plan_result' }], where: [{ column: 'change.plan_result', op: 'filled' }] },
    { name: '유형별 요청', table: 'change', group: [{ column: 'change.req_type' }] }, { name: '반영한 요청 — 유형별', table: 'change', group: [{ column: 'change.req_type' }], where: [{ column: 'change.released_on', op: 'filled' }] },
    { name: '달마다 반영한 요청', table: 'change', group: [{ column: 'change.released_on', by: 'month' }], where: [{ column: 'change.released_on', op: 'filled' }] }, { name: '예상 작업일 평균', table: 'change', measures: [{ op: 'avg', column: 'change.plan_days' }] },
  ],
}
