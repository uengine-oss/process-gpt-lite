// 예제 3 — CS 관리: 문의를 받아 분석하고, 모르는 것을 고객에게 확인하고, 답변과 조치안을 내고, 현장에서 해결됐을 때만 닫는다. 실패하면 같은 건이
// 「확인 필요」로 돌아간다. 답변은 초안에서 멈추고 사람이 보낸다. 해결한 것은 이름을 지운 지식이 된다. 자료는 모두 가상.
const CS = 'CS 담당', AN = '분석 담당', FIELD = '현장 담당', LEAD = 'CS 리드'
const T = '입력에 없는 사실은 지어내지 않고 「[확인 필요]」로 둔다.'
export const KINDS = ['설치 · 설정', '사용 방법', '오류 · 고장', '성능 · 속도', '계정 · 권한', '그 밖']

export default {
  id: 'customer-support', pid: 'company_customer_support', mapKey: 'p:company-customer-support', name: 'CS 관리', icon: '🎧',
  description: '고객 문의를 받아 원인을 찾고 답변과 조치를 내고, 현장에서 해결을 확인해 지식으로 남긴다',
  roles: [{ name: CS, hint: '문의를 받고 답변을 확인해 보내는 사람' }, { name: AN, hint: '원인을 찾는 쪽 — 에이전트를 고르면 에이전트가 하고, 사람을 고르면 그 사람이 한다', agent: true }, { name: FIELD, hint: '현장에서 조치하고 결과를 확인하는 사람' }, { name: LEAD, hint: '해결한 것을 지식으로 남길지 정하는 사람' }],
  steps: [
    { id: 'a_ticket', name: '문의 접수', role: CS, text: '고객이 겪는 문제를 적는다', instruction: '고객의 말을 그대로 적고, 언제부터 · 어디에서 · 얼마나 자주인지 덧붙인다. 사진이나 기록 파일이 있으면 붙인다.', next: 'a_analyze',
      fields: [
        { key: 'company', text: '고객사', type: 'text', rec: 'client.name' }, { key: 'site', text: '현장', type: 'text', rec: 'ticket.site' }, { key: 'subject', text: '문의 제목', type: 'text', rec: 'ticket.subject' }, { key: 'symptom', text: '증상', type: 'textarea', rec: 'ticket.symptom' },
        { key: 'urgency', text: '급한 정도', type: 'select', options: ['일을 못 함', '불편함', '궁금함'], rec: 'ticket.urgency' }, { key: 'evidence', text: '첨부', type: 'file', rec: 'ticket.evidence' } ] },
    { id: 'a_analyze', name: '원인 분석', role: AN, text: '비슷한 문의와 지식을 찾아 원인 후보와 고객에게 물을 것을 남긴다', instruction: `원인 후보마다 근거를 적는다. 확실하지 않으면 확실하지 않다고 적는다. ${T}`, next: 'a_confirm',
      fields: [{ key: 'issue_type', text: '유형', type: 'select', options: KINDS, rec: 'ticket.issue_type' }, { key: 'cause', text: '원인 후보와 근거', type: 'textarea', rec: 'ticket.cause' }, { key: 'questions', text: '고객에게 확인할 것', type: 'textarea' }] },
    { id: 'a_confirm', name: '확인 필요', role: CS, text: '분석이 물은 것을 고객에게 확인해 적는다', instruction: '현장에서 실패해 돌아왔으면 현장 결과를 먼저 읽고, 무엇이 달랐는지 확인한다. 조치 안내서에는 준비물, 순서, 확인 방법, 안 될 때 할 일을 적는다.', next: 'a_answer',
      fields: [{ key: 'answers', text: '확인한 것', type: 'textarea', rec: 'ticket.answers' }], doc: { key: 'fix_guide', name: '조치 안내서', format: 'docx', auto: false, rec: 'ticket.fix_guide' } },
    { id: 'a_answer', name: '답변 · 조치안 검토', role: CS, text: '답변 초안을 확인해 고객에게 보낸다', ask: '이대로 보내나', instruction: `답변문은 고객이 읽는 말로 쓴다. 겪은 문제, 원인, 할 일, 언제까지, 연락할 곳 순서로 적는다. 고칠 것이 있으면 적고 「다시 써 달라」를 고른다. 보내는 것은 사람이다. ${T}`,
      checkpoints: ['고객이 물은 것에 모두 답했다', '확실하지 않은 원인을 단정하지 않았다'], doc: { key: 'reply_doc', name: '답변문', format: 'docx', auto: true, rec: 'ticket.reply_doc' },
      fields: [{ key: 'action_plan', text: '조치안', type: 'textarea', rec: 'ticket.action_plan' }, { key: 'rewrite_note', text: '고칠 것', type: 'textarea' }],
      ways: [{ value: 'send', label: '보내기', to: 'a_field', kind: 'go', p: 0.8, roles: [CS], when: '답변을 보냈으면' }, { value: 'rewrite', label: '다시 써 달라', to: 'a_answer', kind: 'back', p: 0.2, roles: [CS], when: '답변을 고쳐야 하면', other: true }] },
    { id: 'a_field', name: '현장 적용', role: FIELD, text: '조치하고 고객과 함께 결과를 확인한다', ask: '해결됐나', instruction: '고객이 다시 해 보고 되는 것을 확인했을 때만 「해결」을 고른다.', checkpoints: ['고객이 직접 확인했다'],
      fields: [{ key: 'field_result', text: '한 일과 결과', type: 'textarea', rec: 'ticket.field_result' }, { key: 'visited_on', text: '적용한 날', type: 'date', rec: 'ticket.visited_on' }],
      ways: [{ value: 'solved', label: '해결', to: 'a_learn', kind: 'go', p: 0.8, roles: [FIELD], when: '문제가 없어졌으면' }, { value: 'failed', label: '실패', to: 'a_confirm', kind: 'back', p: 0.2, roles: [FIELD], when: '그대로면', other: true }] },
    { id: 'a_learn', name: '지식 반영 검토', role: LEAD, text: '다음에 쓸 지식으로 남길지 정한다', ask: '지식으로 남기나', instruction: `지식 문서에는 증상, 원인, 조치 순서, 다시 생기지 않게 할 일을 적는다. 고객사 · 사람 · 현장 이름은 적지 않는다. ${T}`, checkpoints: ['고객과 사람을 알 수 있는 말이 없다'],
      fields: [{ key: 'prevention', text: '다시 생기지 않게 할 일', type: 'textarea', rec: 'ticket.prevention' }], doc: { key: 'knowledge_doc', name: '지식 문서 초안', format: 'docx', auto: true, rec: 'ticket.knowledge_doc' }, reasonRec: 'ticket.not_kept_why',
      ways: [{ value: 'keep', label: '지식에 반영', to: 'a_publish', kind: 'go', p: 0.8, roles: [LEAD], when: '다음에도 쓸모 있으면', other: true }, { value: 'skip', label: '반영 안 함', to: 'end', kind: 'reject', p: 0.2, roles: [LEAD], when: '남길 것이 없으면' }] },
    { id: 'a_publish', name: '지식 등록', role: CS, text: '확인한 지식 문서를 회사 지식에 넣는다', instruction: '회사 지식 폴더에 넣고 어디에 두었는지 적는다.', next: 'end', fields: [{ key: 'knowledge_place', text: '둔 곳', type: 'text', rec: 'ticket.knowledge_place' }] },
  ],
  objects: [
    { type: 'client', label: '고객사', icon: '🏢', per: 'shared', identity: ['name'], title: 'name', fields: [{ key: 'name', label: '고객사', type: 'text', sensitive: false }] },
    { type: 'ticket', label: '문의', icon: '🎧', per: 'case', identity: [], title: 'subject', fields: [
      { key: 'subject', label: '제목', type: 'text', sensitive: false }, { key: 'site', label: '현장', type: 'text', sensitive: false }, { key: 'symptom', label: '증상', type: 'longtext', sensitive: false }, { key: 'urgency', label: '급한 정도', type: 'choice', choices: ['일을 못 함', '불편함', '궁금함'], sensitive: false },
      { key: 'evidence', label: '첨부', type: 'file', sensitive: true }, { key: 'issue_type', label: '유형', type: 'choice', choices: KINDS, sensitive: false }, { key: 'cause', label: '원인', type: 'longtext', sensitive: false }, { key: 'answers', label: '확인한 것', type: 'longtext', sensitive: true },
      { key: 'fix_guide', label: '조치 안내서', type: 'file', sensitive: false }, { key: 'action_plan', label: '조치안', type: 'longtext', sensitive: false }, { key: 'reply_doc', label: '답변문', type: 'file', sensitive: true }, { key: 'field_result', label: '현장 결과', type: 'longtext', sensitive: false },
      { key: 'visited_on', label: '적용한 날', type: 'date', sensitive: false }, { key: 'prevention', label: '재발 방지', type: 'longtext', sensitive: false }, { key: 'knowledge_doc', label: '지식 문서', type: 'file', sensitive: false }, { key: 'not_kept_why', label: '남기지 않은 까닭', type: 'longtext', sensitive: false }, { key: 'knowledge_place', label: '지식을 둔 곳', type: 'text', sensitive: false } ] },
  ],
  stats: [
    { kind: 'repeat', step: 'a_field', label: '다시 열린 비율' }, { kind: 'count', object: 'ticket', by: 'issue_type', label: '유형별 문의' }, { kind: 'count', object: 'ticket', by: 'site', label: '현장별 문의' }, { kind: 'count', object: 'ticket', by: '$step', label: '지금 단계별 문의' },
    { kind: 'count', object: 'ticket', by: 'urgency', label: '급한 정도별 문의' }, { kind: 'ways', step: 'a_field', by: 'week', label: '주마다 현장 결과' }, { kind: 'by_period', object: 'ticket', field: 'visited_on', label: '달마다 적용한 문의' } ],
}
