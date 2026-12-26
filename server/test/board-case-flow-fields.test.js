// 단계 화면의 항목 · 길 · 단추의 권한 — 셈만 하는 부분(데이터베이스 · 모델 없음). change process-board-case-flow D9 · D10 · D11 · D12 · D13.
//   CF-K-01 항목 목록: 양식의 칸 그대로 · outputs 의 key, 없으면 이름의 해시 · 파일은 항목이 아니다 · 이름만 적은 것은 목록이 아니다
//   CF-K-02 항목마다 맞는 칸: 종류 · 보기가 다르면 까닭 · 서버의 기본 화면은 언제나 맞는다
//   CF-K-03 모델의 화면: 목록에 없는 key · 빠진 칸 · 종류가 다른 칸은 거절
//   CF-K-04 낸 값은 정의의 종류로 · 빈 칸은 남기지 않는다
//   CF-K-05 고른 값이 가는 길: 화면이 말한 길 = 엔진이 셈한 길(엔진 대역의 따로 쓴 셈과 견준다) · 식이 아닌 갈래는 약속하지 않는다
//   CF-K-06 꺼진 단추: 누를 수 없는 것만, 까닭과 함께
//   CF-K-07 꼴마다 여는 법 · 쓰는 이
//   CF-K-08 활동 기록 → 사실 · 상태
//   CF-K-09 who_can 은 건의 대화에서만 주는 도구
//   node --test test/board-case-flow-fields.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
process.env.DOTENV_CONFIG_QUIET = 'true'
const F = await import('../lib/stepUi/fields.js')
const V = await import('../lib/stepUi/validate.js')
const { plainSurface } = await import('../lib/stepUi/plain.js')
const WY = await import('../lib/stepUi/ways.js')
const { evalCond } = await import('../lib/stepUi/cond.js')
const D = await import('../lib/boards/deliverable.js')
const WR = await import('../lib/boards/wayRoles.js')
const A = await import('../lib/boards/activity.js')
const X = await import('../scripts/replyReviewDemo.mjs')
const { pyEval } = await import('../../e2e/lib/fakeCompletion.js')
const isFile = D.knownFormat
const h = (s) => `o_${crypto.createHash('sha1').update(s).digest('hex').slice(0, 8)}`

test('CF-K-01 항목 목록과 key', () => {
  assert.deepEqual(F.listedOutputs(X.OUTPUTS, { isFile }), [{ key: 'reply_date', name: '답변일', type: 'date' }, { key: 'amount', name: '제안 금액(만 원)', type: 'number' },
    { key: 'delivery', name: '납품 방법', type: 'select', options: [{ value: '택배', label: '택배' }, { value: '직접 납품', label: '직접 납품' }] }])
  // no key: the name's hash — the same name, the same key; the name's words say nothing of its type
  assert.deepEqual(F.listedOutputs([{ name: '승인 금액' }]), [{ key: h('승인 금액'), name: '승인 금액', type: 'text' }])
  assert.equal(F.listedOutputs([{ name: '메모', key: 'result' }])[0].key, h('메모'), '화면이 함께 쓰는 이름은 key 가 되지 않는다')
  assert.deepEqual(F.listedOutputs(['검토 결과', { name: '제안서', format: 'pptx' }, { name: '첨부', type: 'file' }, null], { isFile }), [])
  // a step with a form: the form's fields, whatever outputs say
  assert.deepEqual(F.stepFields({ form: { fields: [{ key: 'ok', text: '결정', type: 'radio-field', items: [{ a: '가' }] }, { key: 'n', text: '수', type: 'number' }] }, outputs: X.OUTPUTS }),
    [{ key: 'ok', name: '결정', type: 'select', options: [{ value: 'a', label: '가' }] }, { key: 'n', name: '수', type: 'number' }])
})

const FIELDS = [{ key: 't', name: '의견', type: 'text' }, { key: 'n', name: '금액', type: 'number' }, { key: 'd', name: '날짜', type: 'date' }, { key: 'dt', name: '일시', type: 'datetime' }, { key: 'tm', name: '시각', type: 'time' },
  { key: 'b', name: '확인', type: 'boolean' }, { key: 's', name: '방법', type: 'select', options: F.optionsOf(['가', '나']) }, { key: 'm', name: '묶음', type: 'multiselect', options: F.optionsOf(['가', '나']) }]
const WAYS = [{ event: 'way_a', label: '진행', kind: 'go' }, { event: 'way_b', label: '거부', kind: 'reject', needsReason: true }]
test('CF-K-02 항목마다 맞는 칸', () => {
  for (const f of FIELDS) assert.equal(F.fieldProblem(f, F.componentOf(f)), null, f.type)
  assert.match(F.fieldProblem(FIELDS[1], F.componentOf(FIELDS[0])), /number/)
  assert.match(F.fieldProblem(FIELDS[6], { ...F.componentOf(FIELDS[6]), options: [{ value: '가', label: '가' }] }), /options are exactly/)
  assert.match(F.fieldProblem(FIELDS[6], F.componentOf(FIELDS[7])), /mutuallyExclusive/)
})
test('CF-K-03 모델의 화면은 받은 key 에만 칸을 둔다', () => {
  const ok = () => { const s = plainSurface({ surfaceId: 'x', fields: FIELDS, ways: WAYS }); s.createSurface.surfaceId = 'x'; return s }
  const check = (s, o = {}) => V.checkSurface(s, { surfaceId: 'x', fields: FIELDS, ways: WAYS, ...o })
  assert.deepEqual(check(ok()).errors, [])
  const extra = ok()
  extra.createSurface.components.find((c) => c.id === 'f_t').value['@path'] = '/form/memo'
  assert.ok(check(extra).errors.some((e) => /"memo" is not one of/.test(e)))
  assert.ok(check(extra).errors.some((e) => /missing input for: "t"/.test(e)))
  const wrong = ok()
  Object.assign(wrong.createSurface.components.find((c) => c.id === 'f_n'), { variant: 'shortText' })
  assert.ok(check(wrong).errors.some((e) => /is a number/.test(e)))
  const more = ok()
  more.createSurface.components.find((c) => c.id === 'b1').action.event.name = 'way_c'
  assert.ok(check(more).errors.some((e) => /no such way/.test(e)) && check(more).errors.some((e) => /missing Button/.test(e)))
})
test('CF-K-04 낸 값은 정의의 종류로', () => {
  assert.deepEqual(F.typedValues(FIELDS, { t: '', n: '12.5', d: '2027-01-08', b: false, s: ['가'], m: [], zz: 1 }), { n: 12.5, d: '2027-01-08', b: false, s: '가' })
  assert.deepEqual([F.toControl(FIELDS[6], '가'), F.toControl(FIELDS[6], '없음'), F.toControl(FIELDS[1], 3), F.toControl(FIELDS[5], 'true')], [['가'], [], '3', true])
})

const defOf = (seqs) => ({ steps: [{ id: 'a', name: '가', kind: 'human' }, { id: 'b', name: '나', kind: 'human' }, { id: 'c', name: '다', kind: 'human' }, { id: 'g', kind: 'gateway', type: 'exclusiveGateway' }, { id: 'e', kind: 'end' }],
  flows: [{ source: 'a', target: 'g' }, ...seqs.map((s, i) => ({ id: `s${i}`, source: 'g', target: s.to, condition: s.cond || '', properties: { ...(s.fn ? { conditionFunction: s.fn } : {}), ...(s.p || {}) } }))] })
const FORM = { id: 'f1', fields: [{ key: 'pick', text: '고르기', type: 'radio', items: [{ x: '엑스' }, { y: '와이' }, { z: '제트' }] }] }
test('CF-K-05 화면이 말한 길 = 엔진이 셈한 길', () => {
  const cases = [
    [{ to: 'b', fn: "pick == 'x'" }, { to: 'c', fn: "pick in ['y', 'z']" }],
    [{ to: 'b', fn: "f1: pick == 'x' or pick == 'y'", p: { priority: 1 } }, { to: 'c', fn: "f1: pick != 'x'", p: { priority: 2 } }],
    [{ to: 'b', fn: "pick == 'x' and not (pick == 'y')" }, { to: 'c', fn: "pick == 'y'" }, { to: 'e', fn: "pick == 'no'", p: { default: true } }],
  ]
  for (const seqs of cases) {
    const W = WY.fromDefinition(defOf(seqs), 'a', FORM)
    assert.equal(W.sure, true)
    for (const w of W.ways) {
      const met = seqs.filter((s) => pyEval(s.fn.replace(/^f1:/, ''), { pick: w.value })).sort((a, b) => (a.p?.priority || 0) - (b.p?.priority || 0))
      assert.equal(w.to, (met[0] || seqs.find((s) => s.p?.default)).to, w.value)
      for (const s of seqs) assert.equal(evalCond(s.fn.replace(/^f1:/, ''), { pick: w.value }), pyEval(s.fn.replace(/^f1:/, ''), { pick: w.value }), s.fn)
    }
  }
  // words, not an expression · another value decides it too · an option no way takes · two ways of the same rank: nothing promised
  for (const seqs of [[{ to: 'b', cond: '금액이 크면' }, { to: 'c', fn: "pick == 'y'" }], [{ to: 'b', fn: "pick == 'x' and amount > 10" }, { to: 'c', fn: "pick != 'x'" }], [{ to: 'b', fn: "pick == 'x'" }, { to: 'c', fn: "pick == 'y'" }], [{ to: 'b', fn: "pick != ''" }, { to: 'c', fn: "pick != ''" }]]) {
    const W = WY.fromDefinition(defOf(seqs), 'a', FORM)
    assert.deepEqual([W.sure, W.ways.some((w) => 'to' in w), W.after.length], [false, false, 2])
  }
  // the definition may not be the one the case runs on: whom a way is for still counts, where it goes is not said
  const R = WY.fromDefinition(defOf([{ to: 'b', fn: "pick == 'x'", p: { roles: ['팀장'] } }, { to: 'c', fn: "pick != 'x'" }]), 'a', FORM, { certain: false })
  assert.deepEqual([R.ways[0].roles, 'to' in R.ways[0], R.ways[1].roles], [['팀장'], false, undefined])
})

test('CF-K-06 꺼진 단추는 누를 수 없는 것만', () => {
  const s = plainSurface({ surfaceId: 'x', fields: [], ways: WAYS })
  assert.deepEqual(WR.lockedOf([s, null], { may: { decide: {}, 'way:way_b': {} }, closed: new Map([['way_b', '팀장만 고를 수 있어요.']]) }), [{ surfaceId: 'x_plain', componentId: 'b1', action: 'way:way_b', why: '팀장만 고를 수 있어요.' }])
  assert.deepEqual(WR.lockedOf([s], { may: { decide: {} }, closed: new Map([['way_a', 'n'], ['way_b', 'n']]) }).map((l) => l.action), ['decide', 'decide'])
})
test('CF-K-07 꼴마다 여는 법 · 쓰는 이', () => {
  assert.deepEqual(['a.docx', 'a.pptx', 'a.xlsx', 'a.hwpx', 'a.mp4', 'a.mp3', 'a.png', 'a.zip'].map(D.showAs), ['editor', 'editor', 'editor', 'editor', 'video', 'audio', 'image', 'file'])
  assert.ok(D.writerOf('.DOCX'))
  assert.equal(D.writerOf('mov'), null)
  assert.equal(D.deliverableOf({ step: { outputs: [{ name: '영상', format: 'mov' }] } }).writes, false)
  D.registerWriter('mov', async () => ({ url: 'https://files.example.test/a.mov', name: 'a.mov' }))
  assert.equal(D.deliverableOf({ step: { outputs: [{ name: '영상', format: 'mov' }] } }).writes, true)
  assert.throws(() => D.registerWriter('모름', async () => {}))
  assert.throws(() => D.registerWriter('mov', 'x'))
})
test('CF-K-08 활동 기록에서 읽는 사실과 상태', () => {
  const r = A.readEvents([{ event_type: 'task_started', data: { goal: '초안' } }, { event_type: 'tool_usage_started', data: '{"tool_name":"exec","args":{"command":"ls","note":"자료를 찾고 있어요"}}' }, { event_type: 'tool_usage_finished', data: { tool_name: 'exec', result: 'x' } }, { event_type: 'task_working', data: { text: '표를 만들었어요' } }])
  assert.deepEqual([r.counts, r.notes], [{ tools: 1, commands: 1, notes: 2 }, ['자료를 찾고 있어요', '표를 만들었어요']])
  assert.deepEqual(A.factsOf('running', r), { now: '표를 만들었어요', done: ['자료를 찾고 있어요'], by: 'facts' })
  const s = (o) => A.stateOf({ status: 'IN_PROGRESS', agent_orch: 'x', ...o })
  assert.deepEqual([s({}), s({ draft_status: 'STARTED' }), s({ consumer: 'w' }), s({ draft_status: 'FAILED' }), s({ draft_status: 'COMPLETED' }), s({ agent_orch: null }), s({ status: 'DONE' })], ['queued', 'running', 'running', 'failed', 'ready', 'none', 'over'])
})
test('CF-K-09 who_can 은 건의 대화에서만', async () => {
  const { routerToolOffered } = await import('../lib/agent.js')
  const { WHO_CAN } = await import('../lib/boards/whoCan.js')
  assert.deepEqual([routerToolOffered({ inCase: true })(WHO_CAN), routerToolOffered({})(WHO_CAN), routerToolOffered({ inProject: true })(WHO_CAN)], [true, false, false])
  assert.match(WHO_CAN.function.description, /누가/)
})
