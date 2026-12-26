// 시험이 스스로 까는 건 — 패키지에는 건이 없다(정의만 담는다). 회사 · 사람 · 금액은 모두 지어낸 것이다. 엔진이 남기는 모양 그대로: 단계마다 낸 값과 누른 길,
// 마지막 단계의 다음 단계가 열린 채로(끝으로 가면 끝난 건).
//   {name, daysAgo, path: [[단계 id, 값, 고른 길?, 걸린 시간(시간)?, 까닭?]]}
import crypto from 'node:crypto'
import { END, stepBy, wayOf, formIdOf } from '../../lib/packages/spec.js'
import { wayEvent } from '../../lib/stepUi/ways.js'

const f = (request_title, req_type, want, product_area, follows = '') => ({ request_title, req_type, want, product_area, ...(follows ? { follows } : {}) })
const plan = (scope, plan_days) => ({ scope, plan_days })
const verified = (tests, known_issues = '') => ({ tests, known_issues })
const lead = (customer, deal_name, product, amount, expected_on, next_action = '상담 날짜 잡기') => ({ customer, contact: '구매 담당 · 000-0000-0000', deal_name, product, ...(amount ? { amount } : {}), expected_on, next_action })
const ticket = (company, site, subject, symptom, urgency) => ({ company, site, subject, symptom, urgency })

const client = (name, industry, site) => ({ name, industry, site, contact_name: '구매 담당', contact: '000-0000-0000' })
// (고객 칸의 이름은 넣을 때 고객 테이블의 그 행으로 바꾼다)
const PICKS = { 'sales-pipeline': 'customer', 'customer-support': 'company' }

export const CASES = {
  'software-factory': [
    { name: '재고 목록 엑셀로 내려받기', daysAgo: 24, path: [
      ['a_request', f('재고 목록 엑셀로 내려받기', '기능 추가', '재고 화면에서 지금 거른 목록을 엑셀로 내려받고 싶어요.', '재고 목록')], ['a_plan', plan('거른 목록 그대로 내려받기. 자동 발송은 하지 않음', 2), 'approve', 20], ['a_build', { built: '목록 위에 「내려받기」를 더함' }, null, 30],
      ['a_verify', verified('거른 목록 · 빈 목록 · 1만 줄을 내려받음'), null, 6], ['a_review', { review_note: '파일 이름에 날짜를 넣어 주세요.' }, 'feedback', 12], ['a_build', { built: '파일 이름에 날짜를 넣음' }, null, 5], ['a_verify', verified('파일 이름 확인'), null, 3],
      ['a_review', {}, 'accept', 8], ['a_release', { release_note: '운영에서 내려받아 봄' }, null, 4], ['a_announce', { announce_text: '재고 목록을 엑셀로 내려받을 수 있어요.' }, 'send', 6], ['a_notice', { sent_where: '사내 공지' }, null, 2] ] },
    { name: '발주 화면이 느려요', daysAgo: 16, path: [ ['a_request', f('발주 화면이 느려요', '결함 수정', '발주 목록이 열리는 데 10초가 걸려요. 2초 안에 열리면 좋겠어요.', '발주 목록')], ['a_plan', plan('목록을 나눠 읽기', 3), 'approve', 10], ['a_build', { built: '한 번에 50줄씩 읽게 바꿈' }, null, 40], ['a_verify', verified('발주 5천 건에서 1.2초'), null, 5], ['a_review', {}, 'accept', 20], ['a_release', { release_note: '운영에서 1.4초' }, null, 3], ['a_announce', {}, 'skip', 2] ] },
    { name: '첫 화면 색 바꾸기', daysAgo: 12, path: [['a_request', f('첫 화면 색 바꾸기', '개선', '첫 화면 색을 회사 색으로 맞추고 싶어요.', '첫 화면')], ['a_plan', {}, 'reject', 30, '다음 달에 화면을 새로 만들 때 함께 하기로 했어요.']] },
    { name: '입고 알림 보내기', daysAgo: 6, path: [['a_request', f('입고 알림 보내기', '기능 추가', '부품이 들어오면 요청한 사람에게 알려 주세요.', '입고')], ['a_plan', plan('입고 확정 때 요청자에게 알림 한 번', 3), 'approve', 9], ['a_build', { built: '입고를 확정하면 요청한 사람에게 알림이 감' }, null, 44], ['a_verify', verified('입고 확정 · 취소 · 두 번 확정', '휴대폰 알림은 시험하지 못함'), null, 7]] },
    { name: '사용 설명서 새로 쓰기', daysAgo: 2, path: [['a_request', f('사용 설명서 새로 쓰기', '문서 · 영상', '새로 들어온 사람이 혼자 따라 할 수 있는 설명서가 필요해요.', '설명서')]] },
  ],
  'sales-pipeline': [
    { name: '가나정밀 — 검사 자동화', daysAgo: 40, path: [
      ['a_lead', lead('가나정밀', '검사 자동화', '외관 검사 시스템', 80000000, '2027-01-20')], ['a_meet', { needs: '손으로 하는 외관 검사를 줄이고 불량 기록을 남기고 싶다', decision_maker: '생산 책임자' }, 'propose', 60], ['a_propose', { solution: '카메라 두 대와 검사 화면', amount: 78000000, delivery_plan: '계약 뒤 10주' }, 'negotiate', 90],
      ['a_quote', { amount: 76000000, quote_items: '카메라 2대 · 검사 화면 1식 · 설치 1식', terms: '설치 포함' }, 'approve', 40], ['a_approve', { approve_note: '설치비를 따로 적어 주세요.' }, 'negotiate', 10], ['a_quote', { amount: 74000000, quote_items: '카메라 2대 · 검사 화면 1식 · 설치 1식(따로 적음)', terms: '설치 포함' }, 'approve', 20],
      ['a_approve', { approve_note: '이 조건으로 가요.' }, 'contract', 8], ['a_contract', { contract_amount: 74000000, pay_plan: '계약금 30% · 중도금 40% · 잔금 30%' }, 'collect', 70], ['a_collect', { instalment: '계약금', bill_amount: 22200000, due_on: '2027-01-10', pay_status: '받음' }, 'collect', 80] ] },
    { name: '나래기계 — 부품 이력 관리', daysAgo: 12, path: [['a_lead', lead('나래기계', '부품 이력 관리', '이력 관리 화면', 32000000, '2027-02-10')], ['a_meet', { needs: '부품마다 언제 어디에 썼는지 찾고 싶다', decision_maker: '품질 책임자' }, 'propose', 50]] },
    { name: '다온소재 — 창고 재고 화면', daysAgo: 15, path: [['a_lead', lead('다온소재', '창고 재고 화면', '재고 화면', 18000000, '2027-01-30')], ['a_meet', { needs: '창고 두 곳의 재고를 한 화면에서', decision_maker: '물류 책임자' }, 'propose', 30], ['a_propose', { solution: '재고 화면과 바코드 찍기', amount: 18000000, delivery_plan: '6주' }, 'negotiate', 60]] },
    { name: '라온테크 — 설비 점검 기록', daysAgo: 28, path: [['a_lead', lead('라온테크', '설비 점검 기록', '점검 앱', 25000000, '2027-01-15')], ['a_meet', { needs: '점검 기록을 휴대폰으로', decision_maker: '설비 책임자', lost_type: '예산 없음' }, 'lost', 100, '올해 예산이 없어 내년에 다시 이야기하기로 했어요.']] },
    { name: '마루산업 — 작업 지시 화면', daysAgo: 3, path: [['a_lead', lead('마루산업', '작업 지시 화면', '작업 지시 화면', 0, '2027-03-05')]] },
  ],
  'customer-support': [
    { name: '가나정밀 — 검사 화면이 멈춰요', daysAgo: 14, path: [
      ['a_ticket', ticket('가나정밀', '1공장', '검사 화면이 멈춰요', '오전에 검사 화면이 두 번 멈췄어요. 껐다 켜면 됩니다.', '일을 못 함')], ['a_analyze', { issue_type: '오류 · 고장', cause: '카메라 연결이 끊겼을 때 화면이 기다리는 것으로 보임(확실하지 않음)', questions: '멈출 때 카메라 불빛이 꺼지나요?' }, null, 2], ['a_confirm', { answers: '불빛이 꺼진다고 함' }, null, 5],
      ['a_answer', { action_plan: '카메라 연결선을 바꾸고 다시 확인' }, 'send', 3], ['a_field', { field_result: '연결선을 바꿨지만 오후에 다시 멈춤' }, 'failed', 26], ['a_confirm', { answers: '오후에 전원이 잠깐 끊긴다고 함' }, null, 4], ['a_answer', { action_plan: '카메라 전원을 따로 연결' }, 'send', 2], ['a_field', { field_result: '전원을 따로 연결한 뒤 이틀 동안 멈추지 않음. 고객이 확인함' }, 'solved', 50], ['a_learn', { prevention: '설치할 때 카메라 전원을 따로 연결한다' }, 'keep', 9], ['a_publish', { knowledge_place: '지식 · 설치 안내' }, null, 4] ] },
    { name: '나래기계 — 새 직원 계정', daysAgo: 7, path: [['a_ticket', ticket('나래기계', '본사', '새 직원 계정', '새로 온 직원이 들어가지 못해요.', '불편함')], ['a_analyze', { issue_type: '계정 · 권한', cause: '초대 메일을 받지 못함', questions: '메일 주소가 맞나요?' }, null, 1], ['a_confirm', { answers: '주소에 오타가 있었음' }, null, 2], ['a_answer', { action_plan: '주소를 고쳐 다시 초대' }, 'send', 1], ['a_field', { field_result: '들어가는 것을 고객이 확인함' }, 'solved', 6], ['a_learn', {}, 'skip', 12, '이미 있는 설명서와 같은 내용이에요.']] },
    { name: '다온소재 — 바코드가 안 읽혀요', daysAgo: 4, path: [['a_ticket', ticket('다온소재', '2창고', '바코드가 안 읽혀요', '젖은 상자의 바코드가 읽히지 않아요.', '불편함')], ['a_analyze', { issue_type: '사용 방법', cause: '물기 때문에 반사되는 것으로 보임', questions: '마른 상자는 읽히나요?' }, null, 3], ['a_confirm', { answers: '마른 상자는 잘 읽힘' }, null, 8]] },
    { name: '라온테크 — 점검표를 바꾸고 싶어요', daysAgo: 1, path: [['a_ticket', ticket('라온테크', '3공장', '점검표를 바꾸고 싶어요', '점검 항목을 두 개 더 넣고 싶어요.', '궁금함')]] },
  ],
  'customer-register': [
    { name: '가나정밀', daysAgo: 45, path: [['a_register', client('가나정밀', '제조', '가상시 1공단로 10')], ['a_check', { grade: '핵심', state: '거래 중', terms: '세금계산서 뒤 30일' }, 'ok', 20]] },
    { name: '나래기계', daysAgo: 44, path: [['a_register', client('나래기계', '제조', '가상시 1공단로 22')], ['a_check', { grade: '일반', state: '거래 중', terms: '세금계산서 뒤 30일' }, 'ok', 6]] },
    { name: '다온소재', daysAgo: 43, path: [['a_register', client('다온소재', '유통 · 물류', '가상시 물류로 5')], ['a_check', { grade: '일반', state: '거래 중', terms: '선금 30%' }, 'ok', 9]] },
    { name: '라온테크', daysAgo: 42, path: [['a_register', client('라온테크', '제조', '가상시 3공단로 7')], ['a_check', { grade: '새 고객', state: '이야기 중', terms: '' }, 'ok', 12]] },
    { name: '마루산업', daysAgo: 4, path: [['a_register', client('마루산업', '건설', '가상시 중앙로 101')]] },
  ],
}

// lay(q, {tenant, spec, holder: {<role>: <user id>}, picks: Map(고객 이름 → {id, name})})
export async function lay(run, { tenant, spec, holder, picks = null }) {
  const cell = PICKS[spec.id]
  const stamp = (h) => new Date(Date.now() + 9 * 3600e3 - h * 3600e3).toISOString().slice(0, 19).replace('T', ' ')
  for (const [i, s] of CASES[spec.id].entries()) {
    const inst = `${spec.pid}.sample-${i + 1}-${crypto.randomUUID()}`
    // (the times: from the day it began, each step as long as it says, all before now)
    let at = s.daysAgo * 24, open = spec.steps[0].id
    const total = s.path.reduce((a, [, , , h]) => a + (h || 0), 0), scale = Math.min(1, (at - 2) / Math.max(1, total)), rows = []
    for (const [id, values, choice, hours = 1, why = ''] of s.path) {
      const step = stepBy(spec, id), w = choice ? wayOf(step, choice) : null, to = w ? w.to : step.next, from = at
      at = Math.max(1, at - (hours || 1) * scale)
      const dates = Object.fromEntries((step.fields || []).filter((f) => f.type === 'date' && !(f.key in values) && (to === END || f.key.endsWith('_on') && id !== 'a_lead')).map((f) => [f.key, stamp(at).slice(0, 10)]))
      // (a customer is the customer's own row; when nobody keeps the customers as cases, the cell is left empty)
      const row = picks && cell in values ? { [cell]: picks.get(values[cell]) ?? null } : {}
      const out = { ...values, ...row, ...dates, ...(w ? { decision: w.value, ...(why ? { decision_reason: why } : {}), a2ui: { event: wayEvent(`decision=${w.value}`), button: w.label, way: { kind: w.kind, toId: to, toName: to === END ? null : stepBy(spec, to).name, ...(why ? { reason: why } : {}) }, at: new Date(Date.now() - at * 3600e3).toISOString() } } : {}) }
      rows.push([step, from, at, { [formIdOf(spec, step)]: out }])
      open = to
    }
    const done = open === END, everyone = [...new Set(Object.values(holder))]
    const bindings = spec.roles.map((r) => ({ name: r.name, endpoint: [holder[r.name]], default: [holder[r.name]] }))
    await run(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, status, tenant_id, participants, current_activity_ids, role_bindings, variables_data, start_date, end_date, updated_at) values ($1,$2,$3,$4,$5,$6,$7,$8,'[]',$9,$10,now() - make_interval(hours => $11))`,
      [inst, s.name, spec.pid, done ? 'COMPLETED' : 'RUNNING', tenant, everyone, done ? [] : [open], JSON.stringify(bindings), stamp(s.daysAgo * 24), done ? stamp(at) : null, Math.round(at)])
    const add = (step, from, to, output) => run(`insert into todolist (id, tenant_id, user_id, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, output, start_date, end_date, description, updated_at)
      values (gen_random_uuid(),$1,$2,$3,$3,$4,$5,$6,$7,$8,$9,$10,$11,now())`, [tenant, holder[step.role], inst, spec.pid, step.id, step.name, output ? 'DONE' : 'IN_PROGRESS', output, stamp(from), output ? stamp(to) : null, step.instruction || ''])
    for (const [step, from, to, output] of rows) await add(step, from, to, output)
    if (!done) await add(stepBy(spec, open), at, null, null)
  }
}
