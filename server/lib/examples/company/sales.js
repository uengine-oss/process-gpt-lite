// 예제 2 — 영업기회 관리: 리드 → 제안 → 협상 → 계약 → 수금 → 유지보수 → 갱신, 어느 단계에서든 까닭과 함께 실주. 영업 담당이 단계를 옮기고, 옮길 때
// 문서 초안이 만들어지고, 보내는 것은 사람이다. 기준 금액을 넘는 견적의 팀장 승인은 통합 설계가 더한 것이다(회사의 지금 방식에는 없다). 자료는 모두 가상.
import { CUSTOMER } from './customer.js'
const REP = '영업 담당', LEAD = '영업 팀장', FIN = '경영지원'
const T = '앞 단계에 없는 사실 · 금액 · 이름은 지어내지 않고 「[확인 필요]」로 둔다.'
// 고른 길의 값이 그대로 「영업 단계」가 된다 — 어디까지 갔는지 회사 자료에서 센다
const STAGE = [['propose', '제안'], ['negotiate', '협상 · 견적'], ['approve', '견적 승인'], ['contract', '계약'], ['collect', '수금'], ['care', '유지보수'], ['end', '마침', true], ['lost', '실주', true]].map(([value, label, ended]) => ({ value, label, ...(ended ? { ended } : {}) }))
export const LOST = ['가격', '일정', '경쟁사 선택', '예산 없음', '요구와 맞지 않음', '연락이 끊김', '그 밖']
// 이 금액(원)을 넘는 견적은 팀장 승인을 거친다 — 지시에 적히고 사람이 고른다
export const LIMIT = 50_000_000
const lost = (p = 0.1) => ({ value: 'lost', label: '실주', to: 'end', kind: 'reject', p, when: '이 기회를 놓치면' })
const lostType = { key: 'lost_type', text: '실주 유형(실주일 때만)', type: 'select', options: LOST, rec: 'deal.lost_type' }
const nextAction = { key: 'next_action', text: '다음에 할 일', type: 'text', rec: 'deal.next_action' }
const WHY = 'deal.lost_why'

export default {
  needs: ['customer-register'], id: 'sales-pipeline', pid: 'company_sales_pipeline', mapKey: 'p:company-sales-pipeline', name: '영업기회 관리', icon: '💼',
  description: '리드를 등록해 상담하고, 제안서와 견적서를 내고, 계약 · 수금 · 유지보수 · 갱신까지 이어 간다',
  roles: [{ name: REP, hint: '고객을 맡아 단계를 옮기는 사람' }, { name: LEAD, hint: '기준 금액을 넘는 견적을 승인하고 계약을 맺는 사람' }, { name: FIN, hint: '청구하고 입금을 확인하는 사람' }],
  steps: [
    { id: 'a_lead', name: '리드 등록', role: REP, text: '새 영업기회를 등록한다', instruction: '아는 것만 적는다. 모르는 금액은 비워 둔다.', next: 'a_meet',
      fields: [
        { key: 'customer', text: '고객사', type: 'text', rec: 'deal.customer' }, { key: 'contact', text: '고객 담당자 · 연락처', type: 'text', rec: 'deal.contact' }, { key: 'deal_name', text: '기회 이름', type: 'text', rec: 'deal.deal_name' },
        { key: 'product', text: '관심 제품 · 서비스', type: 'text', rec: 'deal.product' }, { key: 'amount', text: '예상 금액(원)', type: 'number', rec: 'deal.amount' }, { key: 'expected_on', text: '예상 계약일', type: 'date', rec: 'deal.expected_on' }, nextAction ] },
    { id: 'a_meet', name: '고객 상담', role: REP, text: '고객을 만나 요구를 확인하고 회의록을 남긴다', ask: '제안하나',
      instruction: `회의록에는 만난 날, 참석자, 고객이 말한 문제와 요구, 정한 것, 다음 할 일을 나눠 적는다. ${T}`, checkpoints: ['고객의 말과 우리의 판단을 나눠 적었다'],
      fields: [{ key: 'needs', text: '고객의 요구', type: 'textarea', rec: 'deal.needs' }, { key: 'decision_maker', text: '정하는 사람', type: 'text', rec: 'deal.decision_maker' }, nextAction, lostType], reasonRec: WHY,
      doc: { key: 'minutes_doc', name: '회의록', format: 'docx', auto: true, rec: 'deal.minutes_doc' },
      decisionRec: 'deal.stage', ways: [{ value: 'propose', label: '제안으로', to: 'a_propose', kind: 'go', p: 0.8, when: '제안할 만하면', other: true }, lost(0.2)] },
    { id: 'a_propose', name: '고객 제안', role: REP, text: '제안서를 고쳐 고객에게 보낸다', ask: '협상으로 가나', instruction: `제안서 초안에는 앞 단계의 고객 · 요구 · 금액이 들어 있다. 비어 있는 곳을 채우고, 보내는 것은 사람이 한다. ${T}`,
      checkpoints: ['고객이 말한 요구마다 답이 있다', '금액과 일정이 상담 내용과 같다'], reasonRec: WHY,
      fields: [{ key: 'solution', text: '제안 내용', type: 'textarea', rec: 'deal.solution' }, { key: 'amount', text: '제안 금액(원)', type: 'number', rec: 'deal.amount' }, { key: 'delivery_plan', text: '일정', type: 'text', rec: 'deal.delivery_plan' }, nextAction, lostType],
      doc: { key: 'proposal_deck', name: '제안서', format: 'pptx', auto: true, rec: 'deal.proposal_deck' }, decisionRec: 'deal.stage', ways: [{ value: 'negotiate', label: '협상으로', to: 'a_quote', kind: 'go', p: 0.8, when: '고객이 조건을 이야기하면', other: true }, lost(0.2)] },
    { id: 'a_quote', name: '협상 · 견적', role: REP, text: '조건을 맞추고 견적서를 낸다', ask: '견적을 어떻게 하나',
      instruction: `견적서에는 견적 날짜, 고객, 품목 · 수량 · 단가 · 합계 표, 부가세를 따로 적는지, 유효 기간, 납품 조건을 적는다. 금액이 ${LIMIT.toLocaleString('ko-KR')}원을 넘으면 「팀장 승인 요청」을 고른다. ${T}`,
      checkpoints: ['표의 합계가 견적 금액과 같다', '기준 금액을 넘는지 확인했다'], reasonRec: WHY,
      fields: [{ key: 'amount', text: '견적 금액(원)', type: 'number', rec: 'deal.amount' }, { key: 'quote_items', text: '품목 · 수량 · 단가', type: 'textarea', rec: 'deal.quote_items' }, { key: 'terms', text: '조건', type: 'textarea', rec: 'deal.terms' }, lostType],
      doc: { key: 'quote_doc', name: '견적서', format: 'docx', auto: true, rec: 'deal.quote_doc' },
      decisionRec: 'deal.stage', ways: [{ value: 'contract', label: '계약으로', to: 'a_contract', kind: 'go', p: 0.5, when: '기준 금액 안이면' }, { value: 'approve', label: '팀장 승인 요청', to: 'a_approve', kind: 'go', p: 0.3, when: '기준 금액을 넘으면', other: true }, lost(0.2)] },
    { id: 'a_approve', name: '견적 승인', role: LEAD, text: '기준 금액을 넘는 견적을 보고 정한다', ask: '이 견적으로 가나', instruction: '금액과 조건을 확인한다. 고칠 것이 있으면 의견에 적고 「고쳐 달라」를 고른다.', checkpoints: ['할인과 조건의 까닭이 있다'],
      fields: [{ key: 'approve_note', text: '의견', type: 'textarea', rec: 'deal.approve_note' }, lostType], reasonRec: WHY,
      decisionRec: 'deal.stage', ways: [{ value: 'contract', label: '승인', to: 'a_contract', kind: 'go', p: 0.7, roles: [LEAD], when: '이 조건으로 가면' }, { value: 'negotiate', label: '고쳐 달라', to: 'a_quote', kind: 'back', p: 0.2, roles: [LEAD], when: '조건을 바꿔야 하면', other: true }, { ...lost(0.1), roles: [LEAD] }] },
    { id: 'a_contract', name: '계약 맺기', role: LEAD, text: '계약서 초안을 확인하고 계약을 맺는다', ask: '계약했나',
      instruction: `계약서 초안의 첫머리에 「법무 검토 전 초안」이라고 적는다. 당사자, 대상, 금액과 부가세, 지급 회차(계약금 · 중도금 · 잔금), 기간, 납품과 검수, 하자, 해지, 비밀 유지를 적는다. ${T}`,
      checkpoints: ['법무 검토를 받았다', '금액과 지급 회차가 견적과 같다'], reasonRec: WHY,
      fields: [{ key: 'contract_amount', text: '계약 금액(원)', type: 'number', rec: 'deal.contract_amount' }, { key: 'contract_on', text: '계약일', type: 'date', rec: 'deal.contract_on' }, { key: 'pay_plan', text: '지급 회차', type: 'textarea', rec: 'deal.pay_plan' }, lostType],
      doc: { key: 'contract_doc', name: '계약서 초안', format: 'docx', auto: true, rec: 'deal.contract_doc' },
      decisionRec: 'deal.stage', ways: [{ value: 'collect', label: '계약 체결', to: 'a_collect', kind: 'go', p: 0.8, roles: [LEAD], when: '계약을 맺었으면' }, { value: 'negotiate', label: '견적 다시', to: 'a_quote', kind: 'back', p: 0.1, roles: [LEAD], when: '조건이 바뀌면', other: true }, { ...lost(0.1), roles: [LEAD] }] },
    { id: 'a_collect', name: '수금', role: FIN, text: '회차마다 청구하고 입금을 확인한다', ask: '다 받았나',
      instruction: `회차마다 한 번씩 낸다. 청구 요청서에는 고객, 계약 이름, 회차, 청구 금액과 부가세, 청구일, 입금 기한을 적는다. 남은 회차가 있으면 「다음 회차」를 고른다. ${T}`, checkpoints: ['계약의 지급 회차와 맞다'],
      fields: [
        { key: 'instalment', text: '회차', type: 'select', options: ['계약금', '중도금', '잔금'], rec: 'payment.instalment' }, { key: 'bill_amount', text: '이번 청구 금액(원)', type: 'number', rec: 'payment.bill_amount' }, { key: 'due_on', text: '입금 기한', type: 'date', rec: 'payment.due_on' },
        { key: 'pay_status', text: '입금 상태', type: 'select', options: ['받음', '예정', '연체'], rec: 'payment.pay_status' } ],
      doc: { key: 'invoice_doc', name: '청구 요청서', format: 'docx', auto: true, rec: 'payment.invoice_doc' },
      decisionRec: 'deal.stage', ways: [{ value: 'collect', label: '다음 회차', to: 'a_collect', kind: 'back', p: 0.6, roles: [FIN], when: '남은 회차가 있으면', other: true }, { value: 'care', label: '모두 받음', to: 'a_care', kind: 'go', p: 0.4, roles: [FIN], when: '잔금까지 받았으면' }] },
    { id: 'a_care', name: '유지보수', role: REP, text: '납품한 뒤 고객을 살피고 갱신을 준비한다', instruction: '고객이 겪는 문제는 CS 프로세스로 넘긴다. 갱신할 때가 가까워지면 낸다.', next: 'a_renew',
      fields: [{ key: 'care_until', text: '유지보수가 끝나는 날', type: 'date', rec: 'deal.care_until' }, { key: 'care_note', text: '고객 상황', type: 'textarea', rec: 'deal.care_note' }] },
    { id: 'a_renew', name: '갱신', role: REP, text: '계약을 이어 갈지 고객과 정한다', ask: '갱신하나', instruction: '갱신하면 유지보수로 돌아가고, 하지 않으면 건이 끝난다.',
      fields: [{ key: 'renew_amount', text: '갱신 금액(원)', type: 'number', rec: 'deal.renew_amount' }, { key: 'renew_note', text: '고객의 말', type: 'textarea', rec: 'deal.renew_note' }],
      decisionRec: 'deal.stage', ways: [{ value: 'care', label: '갱신', to: 'a_care', kind: 'back', p: 0.4, when: '이어 가면' }, { value: 'end', label: '갱신 안 함', to: 'end', kind: 'finish', p: 0.6, when: '여기서 마치면', other: true }] },
  ],
  shared: [CUSTOMER],
  // 금액 · 계약 금액 · 청구 금액은 민감 칸이 아니다: 민감한 숫자는 세 건이 안 되는 묶음이 있으면 통째로 감춰서(sor/stats.js) 단계별 금액이 늘 비어 보인다. 행은 그래도
  // 그 건에 함께한 사람과 관리자만 본다. 켠 뒤 회사 자료에서 바꿀 수 있다. 수금은 회차마다 한 줄이다
  tables: [
    { key: 'deal', id: 't-deal', name: 'deals', label: '영업기회', title: 'deal_name', columns: [
      { key: 'customer', label: '고객사', ref: 'customer' }, { key: 'deal_name', label: '기회 이름', kind: 'text' }, { key: 'product', label: '제품 · 서비스', kind: 'text' }, { key: 'stage', label: '영업 단계', kind: 'choice', choices: STAGE },
      { key: 'amount', label: '금액', kind: 'money', unit: '원' }, { key: 'expected_on', label: '예상 계약일', kind: 'date' }, { key: 'next_action', label: '다음에 할 일', kind: 'text' },
      { key: 'contact', label: '고객 담당자 · 연락처', kind: 'text', sensitive: true }, { key: 'decision_maker', label: '정하는 사람', kind: 'text', sensitive: true }, { key: 'needs', label: '고객의 요구', kind: 'longtext', sensitive: true },
      { key: 'minutes_doc', label: '회의록', kind: 'file', sensitive: true }, { key: 'solution', label: '제안 내용', kind: 'longtext' }, { key: 'delivery_plan', label: '일정', kind: 'text' },
      { key: 'proposal_deck', label: '제안서', kind: 'file', sensitive: true }, { key: 'quote_items', label: '견적 품목', kind: 'longtext', sensitive: true }, { key: 'terms', label: '조건', kind: 'longtext', sensitive: true },
      { key: 'quote_doc', label: '견적서', kind: 'file', sensitive: true }, { key: 'approve_note', label: '승인 의견', kind: 'longtext', sensitive: true }, { key: 'contract_amount', label: '계약 금액', kind: 'money', unit: '원' },
      { key: 'contract_on', label: '계약일', kind: 'date' }, { key: 'pay_plan', label: '지급 회차', kind: 'longtext', sensitive: true }, { key: 'contract_doc', label: '계약서 초안', kind: 'file', sensitive: true },
      { key: 'care_until', label: '유지보수 끝나는 날', kind: 'date' }, { key: 'care_note', label: '고객 상황', kind: 'longtext', sensitive: true }, { key: 'renew_amount', label: '갱신 금액', kind: 'money', unit: '원', sensitive: true },
      { key: 'renew_note', label: '갱신 이야기', kind: 'longtext', sensitive: true }, { key: 'lost_type', label: '실주 유형', kind: 'choice', choices: LOST }, { key: 'lost_why', label: '실주 까닭', kind: 'longtext', sensitive: true } ] },
    { key: 'payment', id: 't-payment', name: 'deal_payments', label: '수금', title: 'instalment', per: 'step', columns: [
      { key: 'deal', label: '영업기회', ref: 'deal' }, { key: 'instalment', label: '회차', kind: 'choice', choices: ['계약금', '중도금', '잔금'] }, { key: 'bill_amount', label: '청구 금액', kind: 'money', unit: '원' },
      { key: 'due_on', label: '입금 기한', kind: 'date' }, { key: 'pay_status', label: '입금 상태', kind: 'choice', choices: ['받음', '예정', '연체'] }, { key: 'invoice_doc', label: '청구 요청서', kind: 'file', sensitive: true } ] },
  ],
  // (영업 단계가 빈 기회는 아직 상담 중인 리드다)
  queries: [
    { name: '영업 단계별 수와 금액', table: 'deal', measures: [{ op: 'sum', column: 'deal.amount' }, { op: 'count' }], group: [{ column: 'deal.stage' }] }, { name: '고객별 금액', table: 'deal', measures: [{ op: 'sum', column: 'deal.amount' }, { op: 'count' }], group: [{ column: 'deal.customer' }] },
    { name: '진행 중인 기회 금액', table: 'deal', measures: [{ op: 'sum', column: 'deal.amount' }], where: [{ column: 'deal.stage', op: 'is_not', value: ['collect', 'care', 'end', 'lost'] }] }, { name: '달마다 예상 계약', table: 'deal', measures: [{ op: 'sum', column: 'deal.amount' }, { op: 'count' }], group: [{ column: 'deal.expected_on', by: 'month' }] },
    { name: '계약 금액 합계', table: 'deal', measures: [{ op: 'sum', column: 'deal.contract_amount' }] }, { name: '실주 유형', table: 'deal', group: [{ column: 'deal.lost_type' }], where: [{ column: 'deal.lost_type', op: 'filled' }] },
    { name: '입금 상태별 청구 금액', table: 'payment', measures: [{ op: 'sum', column: 'payment.bill_amount' }], group: [{ column: 'payment.pay_status' }] }, { name: '받은 금액 합계', table: 'payment', measures: [{ op: 'sum', column: 'payment.bill_amount' }], where: [{ column: 'payment.pay_status', op: 'is', value: ['받음'] }] },
    { name: '달마다 입금 기한', table: 'payment', measures: [{ op: 'sum', column: 'payment.bill_amount' }, { op: 'count' }], group: [{ column: 'payment.due_on', by: 'month' }] },
  ],
}
