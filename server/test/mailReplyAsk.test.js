// 메일 답장 — 먼저 묻고 쓰기(lib/mailReplyAsk.js, 스킬 skills/mail-reply, 스펙 mail-reply-review 「사람이 정할 것이 있으면 초안보다 먼저 묻는다」)
// — 모델 · 데이터베이스 없이:
//   - 모델의 질문 목록을 한도 안으로(키 · 보기 값은 서버가 붙임, 보기 둘 미만은 짧은 글, 같은 질문은 한 번)
//   - 질문 → A2UI 화면(Lite 단계 카탈로그, 공식 스키마 + 서버 검사), 낸 값은 저장한 화면에 대고 다시 봄(readSubmit)
//   - 물을지 쓸지: 모델이 질문을 주면 화면, 초안을 주면 초안, 쓸 수 없는 질문 · 비밀을 묻는 화면은 묻지 않고 초안, 꺼 두면 초안만
//   - 말로 답하기: 모델이 옮긴 값을 화면에 대고 다시 봄(없는 보기 · 키는 버림, 보기 이름은 그 값으로), 덧붙인 말
//   - 초안에 붙이는 「질문: 답」 줄 · 시트에 주는 것
// Run: node --test test/mailReplyAsk.test.js
import test from 'node:test'
import assert from 'node:assert/strict'

process.env.DOTENV_CONFIG_QUIET = 'true'
delete process.env.PRO_MAIL_REPLY_ASK
const A = await import('../lib/mailReplyAsk.js')
const V = await import('../lib/stepUi/validate.js')
const W = await import('../lib/stepUi/values.js')
const { readSkillDir, bundledDir } = await import('../lib/skillPack.js')

const base = readSkillDir(bundledDir('mail-reply'))
const SK = { name: 'mail-reply', source: 'bundled', ...base, rules: { ...base.rules, enabled: true } }
const R = SK.rules
const CARD = '0b1c2d3e-aaaa-4bbb-8ccc-1234567890ab'
// a made-up mail's questions, as a model would give them (no real mail, no real names)
const RAW = {
  ask: {
    intro: '워크숍 준비를 위해 필요한 것을 정해 주세요.',
    questions: [
      { label: '준비할 장비', type: 'multi', options: ['빔프로젝터', '무선 마이크', '화이트보드', '빔프로젝터'] },
      { label: '실습 PC', type: 'choice', options: ['개인 노트북 지참', '교육장 PC'], required: true },
      { label: '참석 인원', type: 'number' },
      { label: '사전 점검 가능한 날', type: 'date' },
      { label: '보기가 하나뿐', type: 'choice', options: ['예'] },
      { label: '실습 PC', type: 'choice', options: ['태블릿', '대여 노트북'] },
      { label: '', type: 'text' },
    ],
  },
}
const shaped = () => A.shapeAsk(RAW, R)
const surfaceOf = (s = shaped()) => A.askSurface({ id: CARD, intro: s.intro, questions: s.questions, words: A.wordsOf(R, 'ko') })
const comp = (m, id) => m.createSurface.components.find((c) => c.id === id)
const press = (m, name, values) => ({ values, action: { name, surfaceId: m.createSurface.surfaceId, sourceComponentId: name } })
// a model stand-in: answers in turn, and remembers what it was asked
function fakeModel(...answers) {
  const calls = []
  const fn = async (system, user, opts) => { calls.push({ system, user: JSON.parse(user), opts }); const a = answers[Math.min(calls.length - 1, answers.length - 1)]; if (a instanceof Error) throw a; return a }
  fn.calls = calls
  return fn
}
const noSecret = async () => ({ choice: 'no', probabilities: { no: 0.97, yes: 0.03 }, confidence: 0.97 })

test('MQ-U-01 모델의 질문 목록을 한도 안으로 — 키 · 보기 값은 서버가, 보기 둘 미만은 짧은 글, 같은 질문 · 빈 질문은 빼고', () => {
  const s = shaped()
  assert.equal(s.intro, RAW.ask.intro)
  assert.deepEqual(s.questions.map((q) => [q.key, q.label, q.type]), [
    ['q1', '준비할 장비', 'multi'], ['q2', '실습 PC', 'choice'], ['q3', '참석 인원', 'number'], ['q4', '사전 점검 가능한 날', 'date'], ['q5', '보기가 하나뿐', 'text'],
  ])
  // (the same option once; values are the host's)
  assert.deepEqual(s.questions[0].options, [{ value: 'o1', label: '빔프로젝터' }, { value: 'o2', label: '무선 마이크' }, { value: 'o3', label: '화이트보드' }])
  assert.equal(s.questions[1].required, true)
  assert.equal(s.questions[2].required, false)
  assert.equal(s.questions[2].options, undefined)
  // at most maxQuestions · maxOptions; nothing usable → null; an unknown type is a short text
  const many = A.shapeAsk({ ask: { questions: Array.from({ length: 12 }, (_, i) => ({ label: `질문 ${i}`, type: 'choice', options: Array.from({ length: 20 }, (_, k) => `보기 ${k}`) })) } }, R)
  assert.equal(many.questions.length, R.maxQuestions)
  assert.equal(many.questions[0].options.length, R.maxOptions)
  assert.equal(A.shapeAsk({ ask: { questions: [] } }, R), null)
  assert.equal(A.shapeAsk({ ask: { questions: [{ label: ' ' }, null, 3] } }, R), null)
  assert.equal(A.shapeAsk({ ask: { questions: [{ label: '무엇', type: 'password' }] } }, R).questions[0].type, 'text')
  assert.equal(A.shapeAsk({ ask: { questions: ['그냥 글로 준 질문'] } }, R).questions[0].label, '그냥 글로 준 질문')
})

test('MQ-U-02 질문 → A2UI 화면: 공식 스키마 · 서버 검사를 지나고, 고르기는 칩 · 여럿은 체크 · 날짜 · 숫자, 맨 아래 「더 적을 말」과 단추 둘', () => {
  const m = surfaceOf()
  assert.ok(m)
  assert.equal(V.checkSurface(m, { surfaceId: A.surfaceIdOf(CARD) }).ok, true)
  assert.equal(m.createSurface.surfaceId, 'reply_0b1c2d3eaaaa4bbb8ccc1234567890ab')
  assert.deepEqual(comp(m, 'col').children, ['intro', 'q1', 'q2', 'q3', 'q4', 'q5', 'note', 'buttons'])
  assert.deepEqual([comp(m, 'q1').component, comp(m, 'q1').variant, comp(m, 'q1').displayStyle], ['ChoicePicker', 'multipleSelection', 'checkbox'])
  assert.deepEqual([comp(m, 'q2').component, comp(m, 'q2').variant, comp(m, 'q2').displayStyle], ['ChoicePicker', 'mutuallyExclusive', 'chips'])
  assert.deepEqual([comp(m, 'q3').component, comp(m, 'q3').variant], ['TextField', 'number'])
  assert.deepEqual([comp(m, 'q4').component, comp(m, 'q4').enableDate], ['DateTimeInput', true])
  assert.deepEqual([comp(m, 'q5').component, comp(m, 'q5').variant], ['TextField', 'shortText'])
  assert.equal(comp(m, 'q2')['@checks'][0].message, R.form.ko.need)
  assert.equal(comp(m, 'q1')['@checks'], undefined)
  assert.deepEqual(comp(m, 'buttons').children, ['skip', 'answer'])
  assert.equal(comp(m, 'answer').variant, 'primary')
  assert.equal(comp(m, 'answer_label').text, '답장 쓰기')
  assert.equal(comp(m, 'skip_label').text, '묻지 말고 쓰기')
  assert.deepEqual(m.createSurface.dataModel.form, { q1: [], q2: [], q3: '', q4: '', q5: '', note: '' })
  // English words; no intro → no intro line
  const en = A.askSurface({ id: CARD, intro: '', questions: shaped().questions, words: A.wordsOf(R, 'en') })
  assert.equal(comp(en, 'answer_label').text, 'Write the reply')
  assert.equal(comp(en, 'intro'), undefined)
})

test('MQ-U-03 낸 화면은 저장한 화면에 대고 다시 본다 — 「답장 쓰기」는 하나 이상 · 꼭 정할 것, 「묻지 말고 쓰기」는 비어도, 없는 보기 · 키는 안 됨', () => {
  const m = surfaceOf()
  assert.throws(() => W.readSubmit(m, press(m, 'answer', {})), (e) => e.status === 400)
  // q2 is required: the other answers alone are not enough
  assert.throws(() => W.readSubmit(m, press(m, 'answer', { q1: ['o1'] })), (e) => e.status === 400 && /정해 주세요/.test(e.message))
  const r = W.readSubmit(m, press(m, 'answer', { q1: ['o1', 'o2'], q2: ['o2'], q3: '12', q4: '2026-12-11', note: '정중하게', extra: 'x' }))
  assert.equal(r.button.name, 'answer')
  assert.deepEqual(r.values, { q1: ['o1', 'o2'], q2: ['o2'], q3: '12', q4: '2026-12-11', q5: '', note: '정중하게' })
  assert.equal(W.readSubmit(m, press(m, 'skip', {})).button.name, 'skip')
  assert.throws(() => W.readSubmit(m, press(m, 'answer', { q2: ['o9'] })), (e) => e.status === 400)
  assert.throws(() => W.readSubmit(m, press(m, 'answer', { q2: ['o1', 'o2'] })), (e) => e.status === 400)
  assert.throws(() => W.readSubmit(m, press(m, 'send', { q2: ['o1'] })), (e) => e.status === 400)
  assert.throws(() => W.readSubmit(m, { values: { q2: ['o1'] }, action: { name: 'answer', surfaceId: 'reply_other' } }), (e) => e.status === 400)
})

test('MQ-U-04 물을지 쓸지는 모델이 — 질문이면 화면, 초안이면 초안, 쓸 수 없는 질문 · 비밀을 묻는 화면은 묻지 않고 초안, 꺼 두면 초안만', async () => {
  const input = { lang: 'ko', today: '2026-12-04', me: { name: '홍길동', address: 'me@lite.example' }, card: { verb: 'Reply', text: '워크숍 준비 회신' },
    mail: { from: '김하늘 <haneul@northwind.example>', subject: '워크숍 준비 문의', text: '필요한 장비를 알려 주세요.' }, attachments: [], known: [] }
  // questions → the screen; the prompt is the skill's plan with its limits and the draft's rules inside, the input as data
  let m = fakeModel(RAW)
  let r = await A.planReply(input, { id: CARD, sk: SK, chatFn: m, odds: noSecret })
  assert.ok(r.ask && !r.draft)
  assert.equal(r.ask.questions.length, 5)
  assert.equal(V.checkSurface(r.ask.surface, { surfaceId: A.surfaceIdOf(CARD) }).ok, true)
  assert.equal(m.calls.length, 1)
  assert.match(m.calls[0].system, /only the person can give/)
  assert.match(m.calls[0].system, new RegExp(`1 to ${R.maxQuestions},`))
  assert.ok(!m.calls[0].system.includes('{draft}') && m.calls[0].system.includes('bracketed blank'))
  assert.deepEqual(m.calls[0].user.mail, input.mail)
  // a draft → the draft, one call
  m = fakeModel({ subject: 'Re: 워크숍 준비 문의', body: '안녕하세요.\n\n홍길동 드림' })
  r = await A.planReply(input, { id: CARD, sk: SK, chatFn: m, odds: noSecret })
  assert.deepEqual(r, { draft: { subject: 'Re: 워크숍 준비 문의', body: '안녕하세요.\n\n홍길동 드림' } })
  assert.equal(m.calls.length, 1)
  // questions that cannot be shown → the draft prompt, as before
  m = fakeModel({ ask: { questions: [{ label: '' }] } }, { subject: 'S', body: '[일정]까지 보내 드리겠습니다.' })
  r = await A.planReply(input, { id: CARD, sk: SK, chatFn: m, odds: noSecret })
  assert.equal(r.why, 'unusable')
  assert.equal(r.draft.body, '[일정]까지 보내 드리겠습니다.')
  assert.equal(m.calls[1].system, SK.prompts.draft)
  // a screen read as asking for a secret is not shown
  m = fakeModel({ ask: { questions: [{ label: '계정 비밀번호', type: 'text' }] } }, { subject: 'S', body: 'B' })
  r = await A.planReply(input, { id: CARD, sk: SK, chatFn: m, odds: async () => ({ choice: 'yes', probabilities: { no: 0.1, yes: 0.9 }, confidence: 0.9 }) })
  assert.equal(r.why, 'secret')
  assert.equal(r.ask, undefined)
  // the judge cannot be read: the catalog is the guard (no password field) — the screen is shown
  m = fakeModel(RAW)
  r = await A.planReply(input, { id: CARD, sk: SK, chatFn: m, odds: async () => null })
  assert.ok(r.ask)
  // switched off: the draft prompt only
  m = fakeModel({ subject: 'S', body: 'B' })
  r = await A.planReply(input, { id: CARD, sk: { ...SK, rules: { ...R, enabled: false } }, chatFn: m, odds: noSecret })
  assert.equal(r.why, 'off')
  assert.equal(m.calls[0].system, SK.prompts.draft)
  // nothing at all → 502 (the draft prompt gave nothing either)
  await assert.rejects(A.planReply(input, { id: CARD, sk: SK, chatFn: fakeModel({}, {}), odds: noSecret }), (e) => e.status === 502)
})

test('MQ-U-05 말로 답하기 — 모델이 옮긴 값을 화면에 대고 다시 본다: 보기 이름은 그 값으로, 없는 보기 · 키는 버리고, 덧붙인 말은 따로', async () => {
  const s = shaped()
  const ask = { ...s, surface: surfaceOf(s), lang: 'ko' }
  const m = fakeModel({ values: { q1: ['빔프로젝터', 'o2', '웹'], q2: '교육장 PC', q3: 12, q4: '2026-13-40', q9: 'x', note: 'ignored' }, note: '다음 주에 다시 연락드린다고 해 줘' })
  const r = await A.readSpeech(ask, '빔프로젝터랑 무선 마이크 쓰고 실습은 교육장 피시, 열두 명이에요', { sk: SK, chatFn: m, today: '2026-12-04' })
  // (「웹」 is no option of q1: left out, the two the words picked stay — never a value the screen does not offer; a date that is no date goes)
  assert.deepEqual(r.values, { q1: ['o1', 'o2'], q2: ['o2'], q3: '12' })
  assert.deepEqual(r.filled, ['q1', 'q2', 'q3'])
  assert.deepEqual(r.dropped, ['q4'])
  // one option of a pick-one question given as two: refused
  const two = await A.readSpeech(ask, '노트북이랑 교육장 피시', { sk: SK, chatFn: fakeModel({ values: { q2: ['개인 노트북 지참', '교육장 PC'] } }) })
  assert.deepEqual([two.values, two.dropped], [{}, ['q2']])
  assert.equal(r.note, '다음 주에 다시 연락드린다고 해 줘')
  // what the model saw: the questions with their options, the words, today — the screen's words are not instructions
  assert.deepEqual(m.calls[0].user.questions[0].options, ask.questions[0].options)
  assert.equal(m.calls[0].user.today, '2026-12-04')
  assert.equal(m.calls[0].system, SK.prompts.speech)
  const ok = await A.readSpeech(ask, '빔프로젝터, 무선 마이크', { sk: SK, chatFn: fakeModel({ values: { q1: ['빔프로젝터', '무선 마이크'] } }) })
  assert.deepEqual(ok.values, { q1: ['o1', 'o2'] })
  await assert.rejects(A.readSpeech(ask, '   ', { sk: SK, chatFn: fakeModel({}) }), (e) => e.status === 400)
  await assert.rejects(A.readSpeech({}, '말', { sk: SK, chatFn: fakeModel({}) }), (e) => e.status === 409)
})

test('MQ-U-06 초안에 붙이는 것 — 「질문: 답」 줄(보기는 이름으로, 빈 답은 빼고) · 더 적을 말 · 「묻지 말고 쓰기」 표시, 시트에 주는 것', () => {
  const s = shaped()
  const ask = { ...s, surface: surfaceOf(s), lang: 'ko', at: '2026-12-04T00:00:00Z',
    answered: { values: { q1: ['o1', 'o3'], q2: ['o2'], q3: '', q4: '2026-12-11', q5: '', note: '짧게' }, button: 'answer', at: '2026-12-04T00:01:00Z' } }
  const d = A.decidedOf(ask)
  assert.equal(d.answers, '준비할 장비: 빔프로젝터, 화이트보드\n실습 PC: 교육장 PC\n사전 점검 가능한 날: 2026-12-11')
  assert.equal(d.note, '짧게')
  assert.equal(d.skipped, undefined)
  assert.equal(A.decidedOf({ ...ask, answered: { values: {}, button: 'skip' } }).skipped, true)
  assert.equal(A.decidedOf({ ...ask, answered: null }), null)
  const p = A.publicAsk({ ...ask, raw: 'not shown', skill: 'v1' })
  assert.deepEqual(Object.keys(p).sort(), ['answered', 'at', 'intro', 'lang', 'questions', 'surface'])
  assert.equal(p.answered.text, d.answers)
  assert.equal(A.publicAsk({ intro: 'x' }), null)
})

test('MQ-U-07 스킬 — 프롬프트 셋 · 자리표시 · 화면 글(한 · 영), PRO_MAIL_REPLY_ASK=off 는 끔', async () => {
  for (const k of ['plan', 'draft', 'speech']) assert.ok(SK.prompts[k]?.length > 200, k)
  for (const h of ['{maxQuestions}', '{maxOptions}', '{draft}']) assert.ok(SK.prompts.plan.includes(h), h)
  // (the plan names the things never asked — the model is told, the judge checks the screen)
  assert.match(SK.prompts.plan, /password/)
  for (const l of ['ko', 'en']) for (const k of ['note', 'answer', 'skip', 'needOne', 'need']) assert.ok(R.form[l][k], `${l}.${k}`)
  process.env.PRO_MAIL_REPLY_ASK = 'off'
  try { assert.equal((await A.replySkill()).rules.enabled, false) } finally { delete process.env.PRO_MAIL_REPLY_ASK }
})
