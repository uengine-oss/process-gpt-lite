// 프로세스 보드의 규칙 — 데이터베이스 없이(change process-kanban-sales-example, server/lib/boards/rules.js, design §3 · §8 · §9).
//   PB-U-01 어휘(사건 종류 · 상태 · 행위자 · 프로세스 종류)가 SQL 095 의 CHECK 와 같다(C7)
//   PB-U-02 보드 JSON 검증: 키 · 이름 · 역할 참조 · 승인 역할 · 필수 칸 참조 · 진행 단계 하나 이상
//   PB-U-03 신청 양식 검사: 필수 · 숫자 · 고르기 · 날짜 · 이메일, 양식에 없는 키는 버림, 부분 고침
//   PB-U-04 카드 제목: 보드의 제목 틀, 없으면 첫 글 칸
//   PB-U-05 권한 표(design §8): 관리자 · 주인 · 참여자 · 팀원 · 신청한 사람
//   PB-U-06 옮기기 거절: 없는 단계 · 같은 단계 · 실패의 까닭 · 들어가려면 채울 칸 · 승인 관문
//   PB-U-07 담당 고르기: 열린 건이 가장 적은 사람, 같으면 먼저 넣은 사람
//   PB-U-08 알림 받는 사람: 하는 사람은 빼고, 한 번씩
//   PB-U-09 프로세스의 단계에서 초안: 단계마다 열 · 역할, 끝에 완료 · 중단
//   PB-U-10 영업 템플릿(가상)이 규칙을 통과하고, 예제 건이 모두 「(가상)」이며 양식을 통과한다
//   cd server && node --test test/boards-rules.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as R from '../lib/boards/rules.js'

const SQL = fs.readFileSync(new URL('../sql/095_process_boards.sql', import.meta.url), 'utf8')
const TPL = JSON.parse(fs.readFileSync(new URL('../lib/boards/templates/sales.json', import.meta.url), 'utf8'))
const listIn = (col) => {
  const m = new RegExp(`${col}[^\\n]*?check \\(${col}[^)]*?in \\(([^)]*)\\)`).exec(SQL) || new RegExp(`check \\(${col} is null or ${col} in \\(([^)]*)\\)`).exec(SQL)
  return m[1].split(',').map((s) => s.trim().replace(/^'|'$/g, ''))
}

const board = (over = {}) => ({
  id: 'b', owner_id: 'owner',
  ...R.normalizeBoard({
    roles: [{ key: 'sales', name: '영업 담당' }, { key: 'lead', name: '영업 팀장' }],
    form: [{ key: 'company', label: '회사명', type: 'text', required: true }, { key: 'size', label: '규모', type: 'number' },
      { key: 'product', label: '제품', type: 'select', options: ['A', 'B'], required: true }, { key: 'email', label: '메일', type: 'email' }],
    stages: [{ key: 'lead', name: '리드', role: 'sales' }, { key: 'quote', name: '견적', role: 'sales', fields: [{ key: 'amount', label: '견적 금액', type: 'number' }], requires: ['amount'] },
      { key: 'contract', name: '계약', role: 'sales', approval: { role: 'lead' } }, { key: 'won', name: '종결', kind: 'won' }, { key: 'lost', name: '실패', kind: 'lost' }],
    settings: { visibility: 'members', requesters: 'team', title: '{company} · {product}' },
    prefix: '영업',
  }),
  ...over,
})

test('PB-U-01 어휘가 SQL 의 CHECK 와 같다', () => {
  assert.deepEqual(listIn('kind'), R.EVENT_KINDS)
  assert.deepEqual(listIn('actor_kind'), R.ACTOR_KINDS)
  assert.deepEqual(listIn('state'), R.EVENT_STATES)
  assert.deepEqual(listIn('process_kind'), R.PROCESS_KINDS)
})

test('PB-U-02 보드 JSON 검증', () => {
  const b = board()
  assert.equal(b.stages.length, 5)
  assert.equal(b.stages[2].approval.role, 'lead')
  assert.equal(b.settings.visibility, 'members')
  const base = { roles: [{ key: 'r1', name: '역할' }], form: [], stages: [{ key: 's1', name: '접수' }] }
  assert.throws(() => R.normalizeBoard({ ...base, stages: [{ key: 'S 1', name: '접수' }] }), /키/)
  assert.throws(() => R.normalizeBoard({ ...base, stages: [{ key: 's1', name: '접수' }, { key: 's1', name: '또' }] }), /키/)
  assert.throws(() => R.normalizeBoard({ ...base, stages: [{ key: 's1', name: '' }] }), /이름/)
  assert.throws(() => R.normalizeBoard({ ...base, stages: [{ key: 's1', name: '접수', role: 'nobody' }] }), /역할/)
  assert.throws(() => R.normalizeBoard({ ...base, stages: [{ key: 's1', name: '접수', approval: { role: 'nobody' } }] }), /승인 역할/)
  assert.throws(() => R.normalizeBoard({ ...base, stages: [{ key: 's1', name: '접수', requires: ['ghost'] }] }), /칸/)
  assert.throws(() => R.normalizeBoard({ ...base, stages: [{ key: 's1', name: '끝', kind: 'won' }] }), /진행하는 단계/)
  assert.throws(() => R.normalizeBoard({ ...base, stages: [] }), /단계는/)
  assert.throws(() => R.normalizeBoard({ ...base, form: [{ key: 'p', label: '고르기', type: 'select', options: [] }] }), /보기/)
  // a stage field may not take a request field's key
  assert.throws(() => R.normalizeBoard({ ...base, form: [{ key: 'a', label: 'A' }], stages: [{ key: 's1', name: '접수', fields: [{ key: 'a', label: 'A2' }] }] }), /겹쳐요/)
})

test('PB-U-03 신청 양식 검사', () => {
  const b = board()
  const ok = R.checkFields(b.form, { company: ' 가나정밀(가상) ', size: '1,200', product: 'A', email: 'a@b.example', ghost: 'x' })
  assert.deepEqual(ok, { values: { company: '가나정밀(가상)', size: 1200, product: 'A', email: 'a@b.example' }, missing: [], errors: [] })
  const badOne = R.checkFields(b.form, { size: 'many', product: 'C', email: 'nope' })
  assert.deepEqual(badOne.missing, ['company'])
  assert.deepEqual(badOne.errors.map((e) => e.key), ['size', 'product', 'email'])
  const date = R.checkFields([{ key: 'd', label: 'D', type: 'date' }], { d: '2026-13-40' })
  assert.equal(date.errors.length, 1)
  // a patch: only the keys sent; an emptied one is null (taken off the card)
  assert.deepEqual(R.checkFields(R.allFields(b), { amount: '1620' }, { partial: true }).values, { amount: 1620 })
  assert.deepEqual(R.checkFields(R.allFields(b), { amount: '' }, { partial: true }).values, { amount: null })
})

test('PB-U-04 카드 제목', () => {
  const b = board()
  assert.equal(R.titleOf(b, { company: '가나정밀(가상)', product: 'A' }), '가나정밀(가상) · A')
  assert.equal(R.titleOf(b, { company: '다온물류(가상)' }), '다온물류(가상)')
  assert.equal(R.titleOf({ ...b, settings: { title: '' } }, { company: '라온식품(가상)' }), '라온식품(가상)')
  assert.equal(R.cardKey(b, { no: 12 }), '영업-12')
})

test('PB-U-05 권한 표', () => {
  const b = board()
  const who = (id, { admin = false, roles = [] } = {}) => ({ id, admin, roles: new Set(roles) })
  const card = { stage: 'lead', owner_id: 'ga', requester_id: 'req' }
  // administrator, owner: everything
  for (const me of [who('adm', { admin: true }), who('owner')]) {
    const a = R.accessOf(b, me)
    assert.ok(a.manage && a.seeAll && a.request)
    assert.ok(R.canWork(b, card, me, a, 'won'))
  }
  // a member (sales): sees all, works the stages of their role
  const sales = who('s2', { roles: ['sales'] })
  const as = R.accessOf(b, sales)
  assert.ok(as.seeAll && as.request && !as.manage)
  assert.ok(R.canWork(b, card, sales, as, 'quote'))
  assert.equal(R.canDecide(b, 'contract', sales), false)
  // the approving role decides; an administrator too
  assert.ok(R.canDecide(b, 'contract', who('l', { roles: ['lead'] })))
  assert.ok(R.canDecide(b, 'contract', who('adm', { admin: true })))
  assert.equal(R.canDecide(b, 'contract', who('owner')), false)
  // never one's own request (네 눈)
  assert.equal(R.canDecide(b, 'contract', who('l', { roles: ['lead'] }), 'l'), false)
  assert.equal(R.canDecide(b, 'contract', who('adm', { admin: true }), 'adm'), false)
  assert.ok(R.canDecide(b, 'contract', who('l', { roles: ['lead'] }), 'someone-else'))
  // a teammate off the board: may send a request (requesters 'team'), sees only their own card, moves nothing
  const mate = who('req')
  const am = R.accessOf(b, mate)
  assert.ok(am.request && !am.seeAll)
  assert.ok(R.canSeeCard(am, card, mate))
  assert.equal(R.canSeeCard(am, { ...card, requester_id: 'else' }, mate), false)
  assert.equal(R.canWork(b, card, mate, am, 'quote'), false)
  // the card's owner moves it even without the role
  assert.ok(R.canWork(b, card, who('ga'), R.accessOf(b, who('ga')), 'won'))
  // a board the whole team sees; a board only its people may send to
  assert.ok(R.accessOf({ ...b, settings: { ...b.settings, visibility: 'team' } }, mate).seeAll)
  assert.equal(R.accessOf({ ...b, settings: { ...b.settings, requesters: 'members' } }, mate).request, false)
})

test('PB-U-06 옮기기 거절', () => {
  const b = board()
  const c = { stage: 'lead', fields: {} }
  assert.equal(R.moveRefusal(b, c, 'nowhere').code, 'unknown_stage')
  assert.equal(R.moveRefusal(b, c, 'lead').code, 'same_stage')
  assert.equal(R.moveRefusal(b, c, 'lost').code, 'needs_reason')
  assert.equal(R.moveRefusal(b, c, 'lost', { reason: '예산(가상)' }), null)
  const f = R.moveRefusal(b, c, 'quote')
  assert.equal(f.code, 'needs_fields')
  assert.deepEqual(f.fields.map((x) => x.key), ['amount'])
  assert.equal(R.moveRefusal(b, c, 'quote', { values: { amount: 1620 } }), null)
  assert.equal(R.moveRefusal(b, { ...c, fields: { amount: 10 } }, 'quote'), null)
  const g = R.moveRefusal(b, c, 'contract')
  assert.equal(g.code, 'needs_approval')
  assert.equal(g.role, 'lead')
  assert.equal(R.moveRefusal(b, c, 'contract', { approved: true }), null)
  // backwards and to a closed stage are moves like any other
  assert.equal(R.moveRefusal(b, { stage: 'quote', fields: {} }, 'lead'), null)
  assert.equal(R.moveRefusal(b, c, 'won'), null)
})

test('PB-U-07 담당 고르기', () => {
  assert.equal(R.pickOwner([]), null)
  assert.equal(R.pickOwner([{ id: 'a', open: 3, added_at: '2026-01-01' }, { id: 'b', open: 1, added_at: '2026-02-01' }]), 'b')
  assert.equal(R.pickOwner([{ id: 'a', open: 1, added_at: '2026-03-01' }, { id: 'b', open: 1, added_at: '2026-02-01' }]), 'b')
})

test('PB-U-08 알림 받는 사람', () => {
  assert.deepEqual(R.recipients('created', { actor: 'r', owner: 'o' }), ['o'])
  assert.deepEqual(R.recipients('created', { actor: 'r', owner: null, stageHolders: ['h1', 'h2', 'r'] }), ['h1', 'h2'])
  assert.deepEqual(R.recipients('moved', { actor: 'o', owner: 'o', requester: 'r', talkers: ['t', 'r'], stageHolders: ['h'] }), ['r', 't', 'h'])
  assert.deepEqual(R.recipients('message', { actor: 't', owner: 'o', requester: 'r', talkers: ['t'] }), ['o', 'r'])
  assert.deepEqual(R.recipients('answer', { actor: 'x', to: ['asker', 'x'] }), ['asker'])
})

test('PB-U-09 프로세스의 단계에서 초안', () => {
  const d = R.stagesFromSteps([{ name: '리드 접수', role: '영업 담당' }, { name: '제안 · 데모', role: '프리세일즈' }, { name: '견적', role: '영업 담당' }, { name: '견적', role: '영업 담당' }])
  assert.deepEqual(d.stages.map((s) => [s.key, s.name, s.kind, s.role]), [['s1', '리드 접수', 'open', 'r1'], ['s2', '제안 · 데모', 'open', 'r2'], ['s3', '견적', 'open', 'r1'], ['done', '완료', 'won', null], ['stopped', '중단', 'lost', null]])
  assert.deepEqual(d.roles.map((r) => r.name), ['영업 담당', '프리세일즈'])
  assert.equal(d.stages[0].step, '리드 접수')
  // a process with no steps still gives a board to start with
  assert.deepEqual(R.stagesFromSteps([]).stages.map((s) => s.kind), ['open', 'won', 'lost'])
  // the draft is a valid board as it is
  assert.doesNotThrow(() => R.normalizeBoard({ ...d, form: R.defaultForm() }))
})

test('PB-U-10 영업 템플릿(가상)', () => {
  for (const lang of ['ko', 'en']) {
    const x = R.localize(TPL, lang)
    const b = { owner_id: 'o', prefix: x.prefix, ...R.normalizeBoard(x) }
    assert.equal(b.stages.find((s) => s.key === 'contract').approval.role, 'lead')
    assert.deepEqual(b.stages.find((s) => s.key === 'quote').requires, ['amount'])
    assert.ok(b.guide.length > 100)
    for (const ex of x.examples) {
      assert.ok(R.stageOf(b, ex.stage), ex.stage)
      const { missing, errors } = R.checkFields(b.form, ex.fields)
      assert.deepEqual([missing, errors], [[], []], JSON.stringify(ex.fields))
      assert.match(ex.fields.company, lang === 'ko' ? /\(가상\)$/ : /\(fictional\)$/)
      assert.match(ex.fields.contact, lang === 'ko' ? /\(가상\)$/ : /\(fictional\)$/)
    }
    assert.equal(R.localize({ ko: '가', en: 'A' }, lang), lang === 'ko' ? '가' : 'A')
  }
})
