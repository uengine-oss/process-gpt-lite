// 예제 4 — 고객사 등록: 고객의 주인이 되는 프로세스다. 영업 담당이 한 번 적으면 바로 고를 수 있고, 영업 팀장이 등급과 거래 상태를 확인한다. 영업기회 관리와
// CS 관리의 고객 칸은 여기서 등록한 고객을 고른다(고르다 없으면 그 자리에서 이 프로세스로 등록하고 돌아온다 — 계약 I6). 자료는 모두 가상.
const REP = '영업 담당', LEAD = '영업 팀장'
export const INDUSTRY = ['제조', '유통 · 물류', '건설', '서비스', '공공', '그 밖']

// one table for all of them: the packs that point to it carry it too, by the same id (it is made once)
export const CUSTOMER = { key: 'customer', id: 't-customer', name: 'customers', label: '고객', desc: '우리와 거래하거나 거래를 이야기하는 회사', see: 'team', title: 'name', columns: [
  { key: 'name', label: '고객사 이름', kind: 'text', required: true }, { key: 'industry', label: '업종', kind: 'choice', choices: INDUSTRY }, { key: 'site', label: '주소 · 대표 현장', kind: 'text' },
  { key: 'contact_name', label: '담당자', kind: 'text', sensitive: true }, { key: 'contact', label: '연락처', kind: 'text', sensitive: true },
  { key: 'grade', label: '등급', kind: 'choice', choices: ['핵심', '일반', '새 고객'] }, { key: 'terms', label: '결제 조건', kind: 'text', sensitive: true },
  // (끝난 상태의 고객은 고르는 칸에 나오지 않는다 — rows.js pick)
  { key: 'state', label: '거래 상태', kind: 'choice', choices: ['이야기 중', '거래 중', { value: '거래 안 함', label: '거래 안 함', ended: true }] },
  { key: 'checked', label: '정보 확인', kind: 'choice', choices: [{ value: 'ok', label: '확인함' }, { value: 'redo', label: '다시 적는 중' }] } ] }

export default {
  id: 'customer-register', pid: 'company_customer_register', mapKey: 'p:company-customer-register', name: '고객사 등록', icon: '🏢',
  description: '새 고객사를 한 번 등록해 두고, 다른 업무의 고객 칸에서는 여기서 등록한 고객을 고른다',
  roles: [{ name: REP, hint: '고객을 맡아 단계를 옮기는 사람' }, { name: LEAD, hint: '기준 금액을 넘는 견적을 승인하고 계약을 맺는 사람' }],
  steps: [
    { id: 'a_register', name: '고객사 정보 등록', role: REP, text: '새 고객사를 적는다', instruction: '먼저 고객 목록에서 같은 회사가 있는지 찾아본다. 회사 이름은 줄이지 않고 적고, 모르는 칸은 비워 둔다. 내면 바로 다른 업무에서 고를 수 있다.', next: 'a_check',
      fields: [{ key: 'name', text: '고객사 이름', type: 'text', rec: 'customer.name' }, { key: 'industry', text: '업종', type: 'select', options: INDUSTRY, rec: 'customer.industry' }, { key: 'site', text: '주소 · 대표 현장', type: 'text', rec: 'customer.site' },
        { key: 'contact_name', text: '담당자', type: 'text', rec: 'customer.contact_name' }, { key: 'contact', text: '연락처', type: 'text', rec: 'customer.contact' }] },
    { id: 'a_check', name: '고객 정보 확인', role: LEAD, text: '적은 것을 확인하고 등급과 거래 상태를 정한다', ask: '맞게 적었나', instruction: '이미 있는 회사를 다시 적었거나 더 거래하지 않을 회사면 거래 상태를 「거래 안 함」으로 둔다. 그러면 고르는 칸에 나오지 않는다.', checkpoints: ['같은 회사가 두 번 적혀 있지 않다'], decisionRec: 'customer.checked',
      fields: [{ key: 'grade', text: '등급', type: 'select', options: ['핵심', '일반', '새 고객'], rec: 'customer.grade' }, { key: 'state', text: '거래 상태', type: 'select', options: ['이야기 중', '거래 중', '거래 안 함'], rec: 'customer.state' }, { key: 'terms', text: '결제 조건', type: 'text', rec: 'customer.terms' }, { key: 'check_note', text: '고칠 것', type: 'textarea' }],
      ways: [{ value: 'ok', label: '확인 완료', to: 'end', kind: 'finish', p: 0.9, roles: [LEAD], when: '맞게 적었으면' }, { value: 'redo', label: '다시 적어 달라', to: 'a_register', kind: 'back', p: 0.1, roles: [LEAD], when: '고칠 것이 있으면', other: true }] },
  ],
  tables: [CUSTOMER],
  queries: [
    { name: '거래 상태별 고객 수', table: 'customer', group: [{ column: 'customer.state' }] }, { name: '등급별 고객 수', table: 'customer', group: [{ column: 'customer.grade' }] }, { name: '업종별 고객 수', table: 'customer', group: [{ column: 'customer.industry' }] } ],
}
