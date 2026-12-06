// 메일 답장 — 먼저 묻고 쓰기(lib/mailReply.js draftReply · askBySpeech, lib/mailReplyAsk.js): 실제 DB(데모 메일함 · 지어낸 메일), 모델은 가짜.
//   MQ-I-01 물을 것이 있으면 초안 대신 질문(화면)이 카드에 남고, 시트를 다시 열어도 같은 화면 — 모델을 다시 부르지 않는다
//   MQ-I-02 낸 화면은 저장한 화면에 대고 다시 보고(없는 보기 400 · 아무것도 남기지 않음), 답을 카드에 남긴 뒤 그 답으로 초안 — 다시 쓰기도 같은 답
//   MQ-I-03 말로 답하기: 그 말을 질문의 값으로(남기지 않음), 질문이 없는 카드는 409, 다른 사람의 카드는 404
//   MQ-I-04 물을 것이 없으면 지금처럼 바로 초안, 꺼 두면(PRO_MAIL_REPLY_ASK=off) 묻지 않는다
// Run: node --test test/mailReplyAsk.integration.test.js   (로컬 Supabase 가 떠 있어야 한다)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

process.env.DOTENV_CONFIG_QUIET = 'true'
delete process.env.PRO_MAIL_REPLY_ASK
const { q, pool } = await import('../lib/supa.js')
const R = await import('../lib/mailReply.js')
const { forgetSkillPacks } = await import('../lib/skillPack.js')

const users = []
after(async () => {
  for (const u of users) {
    for (const t of ['pro_actions', 'pro_demo_mail', 'pro_mail_accounts', 'pro_profile']) await q(`delete from ${t} where user_id=$1`, [u]).catch(() => {})
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u]).catch(() => {})
    await q('delete from pro_threads where user_id=$1', [u]).catch(() => {})
  }
  await pool.end()
})

const ME = 'me@lite.example'
const MAIL = {
  sender: '김하늘 <haneul.kim@northwind.example>',
  subject: '[워크숍 문의] 교육장 준비 사항 확인 요청',
  body: '홍길동 님, 다음 달 워크숍 준비로 몇 가지 여쭙니다.\n1) 준비할 장비: [빔프로젝터 / 무선 마이크 / 화이트보드]\n2) 실습 PC: [개인 노트북 지참 / 교육장 PC]\n3) 참석 인원\n회신 부탁드립니다.\n\n김하늘 드림',
}
async function demoCard() {
  const userId = crypto.randomUUID()
  users.push(userId)
  const mailId = `demo-mq-${crypto.randomUUID().slice(0, 8)}`
  await q('insert into pro_profile(user_id, email, name) values ($1,$2,$3)', [userId, ME, '홍길동'])
  await q(`insert into pro_mail_accounts(user_id, provider, address) values ($1,'demo',$2)`, [userId, ME])
  await q('insert into pro_demo_mail(user_id, mail_id, sender, subject, body) values ($1,$2,$3,$4,$5)', [userId, mailId, MAIL.sender, MAIL.subject, MAIL.body])
  const [a] = await q(`insert into pro_actions(user_id, verb, text, prompt, source) values ($1,'Reply',$2,'',$3) returning *`,
    [userId, '워크숍 준비 문의에 회신', { mail_id: mailId, from: MAIL.sender, subject: MAIL.subject }])
  return { user: { id: userId, email: ME, name: '홍길동' }, action: a }
}
const ASK = { ask: { intro: '워크숍 준비를 위해 정해 주세요.', questions: [
  { label: '준비할 장비', type: 'multi', options: ['빔프로젝터', '무선 마이크', '화이트보드'] },
  { label: '실습 PC', type: 'choice', options: ['개인 노트북 지참', '교육장 PC'], required: true },
  { label: '참석 인원', type: 'number' },
] } }
const DRAFT = { subject: 'Re: [워크숍 문의] 교육장 준비 사항 확인 요청', body: '김하늘 님, 안녕하세요.\n\n빔프로젝터와 무선 마이크가 필요하고, 실습은 교육장 PC 로 합니다. 12명이 참석합니다.\n\n홍길동 드림' }
function fakeModel(...answers) {
  const calls = []
  const fn = async (system, user) => { calls.push({ system, user: JSON.parse(user) }); return answers[Math.min(calls.length - 1, answers.length - 1)] }
  fn.calls = calls
  return fn
}
const noSecret = async () => ({ choice: 'no', probabilities: { no: 0.95, yes: 0.05 }, confidence: 0.95 })
const press = (ask, name, values) => ({ values, a2ui: { action: { name, surfaceId: ask.surface.createSurface.surfaceId, sourceComponentId: name } } })

test('MQ-I-01 물을 것이 있으면 초안 대신 질문이 카드에 남고, 다시 열어도 같은 화면(모델을 다시 부르지 않음)', async () => {
  const { user, action } = await demoCard()
  const m = fakeModel(ASK)
  const r = await R.draftReply(user, action.id, {}, { chatFn: m, odds: noSecret })
  assert.equal(r.reply, undefined)
  assert.equal(r.ask.questions.length, 3)
  assert.equal(r.ask.answered, null)
  assert.equal(r.ask.surface.createSurface.surfaceId, `reply_${action.id.replace(/-/g, '')}`)
  // the model saw the mail as data, and the person's language
  assert.match(m.calls[0].user.mail.text, /실습 PC/)
  assert.equal(m.calls[0].user.lang, 'ko')
  const [row] = await q('select status, source from pro_actions where id=$1', [action.id])
  assert.equal(row.status, 'open')
  assert.equal(row.source.reply, undefined, '초안은 아직 없다')
  assert.equal(row.source.reply_ask.questions[1].label, '실습 PC')
  // the sheet opened again: the same questions, no model call
  const again = await R.draftReply(user, action.id, {}, { chatFn: m, odds: noSecret })
  assert.deepEqual(again.ask.surface, r.ask.surface)
  assert.equal(m.calls.length, 1)
  const opened = await R.mailOfCard(user, action.id)
  assert.deepEqual(opened.ask.questions, r.ask.questions)
  assert.equal(opened.reply, null)
})

test('MQ-I-02 낸 화면은 저장한 화면에 대고 다시 보고, 답을 남긴 뒤 그 답으로 초안 — 다시 쓰기도 같은 답', async () => {
  const { user, action } = await demoCard()
  const { ask } = await R.draftReply(user, action.id, {}, { chatFn: fakeModel(ASK), odds: noSecret })
  // an option the screen does not have: refused, nothing kept, no model call
  const m = fakeModel(DRAFT)
  await assert.rejects(R.draftReply(user, action.id, { answers: press(ask, 'answer', { q2: ['o7'] }) }, { chatFn: m }), (e) => e.status === 400)
  // the required pick left out: refused
  await assert.rejects(R.draftReply(user, action.id, { answers: press(ask, 'answer', { q1: ['o1'] }) }, { chatFn: m }), (e) => e.status === 400)
  assert.equal(m.calls.length, 0)
  let [row] = await q('select source from pro_actions where id=$1', [action.id])
  assert.equal(row.source.reply_ask.answered, undefined)
  const r = await R.draftReply(user, action.id, { answers: press(ask, 'answer', { q1: ['o1', 'o2'], q2: ['o2'], q3: '12', note: '정중하게', other: 'x' }) }, { chatFn: m })
  assert.equal(r.reply.body, DRAFT.body)
  assert.equal(r.reply.to, '김하늘 <haneul.kim@northwind.example>')
  assert.equal(r.ask.answered.text, '준비할 장비: 빔프로젝터, 무선 마이크\n실습 PC: 교육장 PC\n참석 인원: 12')
  // the draft prompt, with the answers as the person's decisions (the plan is not asked again)
  assert.equal(m.calls.length, 1)
  assert.match(m.calls[0].system, /decided \(when given\)/)
  assert.deepEqual(m.calls[0].user.decided, { answers: '준비할 장비: 빔프로젝터, 무선 마이크\n실습 PC: 교육장 PC\n참석 인원: 12', note: '정중하게' })
  ;[row] = await q('select status, source from pro_actions where id=$1', [action.id])
  assert.equal(row.status, 'open', '초안을 써도 보내지 않는다')
  assert.deepEqual(row.source.reply_ask.answered.values, { q1: ['o1', 'o2'], q2: ['o2'], q3: '12', note: '정중하게' })
  assert.equal(row.source.reply_ask.answered.button, 'answer')
  assert.equal(row.source.reply.body, DRAFT.body)
  // 다시 쓰기: the same answers, the draft prompt again
  const m2 = fakeModel({ ...DRAFT, body: `${DRAFT.body}\n(다시)` })
  const again = await R.draftReply(user, action.id, {}, { chatFn: m2 })
  assert.match(again.reply.body, /\(다시\)$/)
  assert.equal(m2.calls[0].user.decided.answers, r.ask.answered.text)
  // 묻지 말고 쓰기 (on 「답 고치기」): nothing required, marked as skipped
  const m3 = fakeModel(DRAFT)
  const skipped = await R.draftReply(user, action.id, { answers: press(ask, 'skip', {}) }, { chatFn: m3 })
  assert.equal(skipped.ask.answered.button, 'skip')
  assert.equal(m3.calls[0].user.decided.skipped, true)
})

test('MQ-I-03 말로 답하기 — 그 말을 질문의 값으로(남기지 않음), 질문이 없는 카드는 409, 다른 사람의 카드는 404', async () => {
  const { user, action } = await demoCard()
  await assert.rejects(R.askBySpeech(user, action.id, { text: '교육장 피시요' }, { chatFn: fakeModel({}) }), (e) => e.status === 409)
  await R.draftReply(user, action.id, {}, { chatFn: fakeModel(ASK), odds: noSecret })
  const m = fakeModel({ values: { q1: ['빔프로젝터'], q2: ['교육장 PC'], q3: 12 }, note: '다음 주에 자료를 보낸다고 해 줘' })
  const r = await R.askBySpeech(user, action.id, { text: '빔프로젝터 쓰고 실습은 교육장 피시, 열두 명이요. 다음 주에 자료 보낸다고 해 줘' }, { chatFn: m })
  assert.deepEqual(r.values, { q1: ['o1'], q2: ['o2'], q3: '12' })
  assert.equal(r.note, '다음 주에 자료를 보낸다고 해 줘')
  assert.equal(m.calls[0].user.said.startsWith('빔프로젝터 쓰고'), true)
  const [row] = await q('select source from pro_actions where id=$1', [action.id])
  assert.equal(row.source.reply_ask.answered, undefined, '말한 값은 사람이 화면을 낼 때까지 남기지 않는다')
  const other = await demoCard()
  await assert.rejects(R.askBySpeech(other.user, action.id, { text: '교육장 피시' }, { chatFn: m }), (e) => e.status === 404)
})

test('MQ-I-04 물을 것이 없으면 지금처럼 바로 초안, 꺼 두면 묻지 않는다', async () => {
  const { user, action } = await demoCard()
  const r = await R.draftReply(user, action.id, {}, { chatFn: fakeModel(DRAFT), odds: noSecret })
  assert.equal(r.reply.body, DRAFT.body)
  assert.equal(r.ask, undefined)
  const [row] = await q('select source from pro_actions where id=$1', [action.id])
  assert.equal(row.source.reply_ask, undefined)
  process.env.PRO_MAIL_REPLY_ASK = 'off'
  forgetSkillPacks()
  try {
    const b = await demoCard()
    const m = fakeModel(DRAFT)
    const off = await R.draftReply(b.user, b.action.id, {}, { chatFn: m, odds: noSecret })
    assert.equal(off.reply.body, DRAFT.body)
    assert.match(m.calls[0].system, /^You write the reply e-mail/)
  } finally { delete process.env.PRO_MAIL_REPLY_ASK; forgetSkillPacks() }
})
