// 서버가 계산할 값은 서버가(change case-control-authz) — 순수 함수 단위 시험(DB · 모델 없음).
//   CCA-U-01 카드에서 시작: 요청 내용 · 종류 · 파일 이름 · 시작 일 확률은 카드(서버가 쓴 것)에서 — 사람이 고른 프로세스 · 시작 일만 받는다
//   CCA-U-02 여러 프로세스를 묻는 카드: 고른 프로세스의 판정만 · 후보에 없는 시작 일은 확률 없음 · 후보 목록이 없으면 그 판정의 시작 일 확률
//   CCA-U-03 카드가 묻지 않은 프로세스 · 빈 카드 → 400
//   CCA-U-04 사건 종류(채팅 요청 · 타이머 · 올린 파일 · 메일)와 길이 제한
//   CCA-U-05 습관 답: 「어느 일 뒤」와 확률은 서버의 읽기에서 — 지도에 없는 길은 0, 끝낸 일이 없으면 빈 값
// 사람 · 회사는 지어낸 것이다(가람상사 · 서다온).
// Run: node --test test/case-control-authz.test.js
import test from 'node:test'
import assert from 'node:assert/strict'

process.env.DOTENV_CONFIG_QUIET = 'true'
const { requestFromCard } = await import('../lib/ontology/entryCard.js')
const { habitAnswerOf } = await import('../lib/ontology/run.js')

const MAIL = { from: '서다온 <daon@garam.example.test>', subject: '[견적 요청] 교육장 인테리어', text: '3층 교육장(30석) 인테리어 견적을 부탁드립니다.' }
const CHOICE = { proc: 'p:quote', procName: '견적 요청 처리', task: '요청 검토', p: 0.62, measured: true, suggest: true, ask: true,
  options: [{ task: '요청 검토', p: 0.62 }, { task: '현장 실측', p: 0.21 }] }
const CARD = { state: 'ask', mail: MAIL, customer: '가람상사', choice: CHOICE, suggest: true }

test('CCA-U-01 카드에서 시작 — 요청 내용 · 종류 · 확률은 카드에서, 사람이 고른 프로세스 · 시작 일만', () => {
  const v = requestFromCard(CARD, { proc: 'p:quote', entry: '현장 실측' })
  assert.deepEqual([v.procKey, v.entry, v.subject, v.body, v.from, v.customer, v.kind, v.file], ['p:quote', '현장 실측', MAIL.subject, MAIL.text, MAIL.from, '가람상사', 'mail', null])
  assert.deepEqual([v.odds.task, v.odds.p, v.odds.picked, v.odds.proc, v.odds.measured], ['현장 실측', 0.21, true, 'p:quote', true])
  assert.deepEqual(v.odds.options, CHOICE.options, '판정의 후보는 그대로(건 화면이 후보를 보인다)')
  // the card's own reading is not changed by it
  assert.equal(CARD.choice.p, 0.62)
  assert.equal(CARD.choice.task, '요청 검토')
})

test('CCA-U-02 여러 프로세스 — 고른 프로세스의 판정만, 후보에 없는 시작 일은 확률 없음', () => {
  const other = { proc: 'p:edu', procName: '교육 문의 처리', task: '교육 일정 확인', p: 0.4, options: [{ task: '교육 일정 확인', p: 0.4 }] }
  const card = { ...CARD, choice: CHOICE, choices: [CHOICE, other] }
  const v = requestFromCard(card, { proc: 'p:edu', entry: '교육 일정 확인' })
  assert.deepEqual([v.odds.proc, v.odds.procName, v.odds.p], ['p:edu', '교육 문의 처리', 0.4])
  const off = requestFromCard(card, { proc: 'p:quote', entry: '견적서 작성' })
  assert.deepEqual([off.odds.task, off.odds.p], ['견적서 작성', null], '사람이 후보 밖에서 고름 — 확률 없음')
  // a reading without options: its own start step's number
  const bare = requestFromCard({ mail: MAIL, choice: { proc: 'p:quote', task: '요청 검토', p: 0.55 } }, { proc: 'p:quote', entry: '요청 검토' })
  assert.equal(bare.odds.p, 0.55)
  const bad = requestFromCard({ mail: MAIL, choice: { proc: 'p:quote', task: '요청 검토', p: 'x', options: [{ task: '요청 검토', p: 'NaN' }] } }, { proc: 'p:quote', entry: '요청 검토' })
  assert.equal(bad.odds.p, null, '숫자가 아닌 확률은 남기지 않는다')
})

test('CCA-U-03 카드가 묻지 않은 프로세스 · 빈 카드는 400', () => {
  for (const [content, proc] of [[CARD, 'p:other'], [null, 'p:quote'], [{}, 'p:quote'], [{ choices: [] }, 'p:quote'], [{ choice: { task: '요청 검토' } }, 'p:quote']]) {
    assert.throws(() => requestFromCard(content, { proc, entry: '요청 검토' }), (e) => e.status === 400, JSON.stringify({ content, proc }))
  }
})

test('CCA-U-04 사건 종류와 길이', () => {
  const kind = (extra) => requestFromCard({ ...CARD, ...extra }, { proc: 'p:quote', entry: '요청 검토' }).kind
  assert.deepEqual([kind({ source: 'chat' }), kind({ source: 'timer' }), kind({ source: 'file' }), kind({}), kind({ source: 'weird' })], ['chat', 'timer', 'file', 'mail', 'mail'])
  const f = requestFromCard({ ...CARD, source: 'file', file: { name: `${'가'.repeat(300)}.pdf`, url: '/x' } }, { proc: 'p:quote', entry: '요청 검토' })
  assert.deepEqual([f.file.name.length, Object.keys(f.file)], [200, ['name']], '파일은 이름만, 200자까지')
  const long = requestFromCard({ ...CARD, mail: { subject: 's'.repeat(1000), text: 't'.repeat(9000), from: 'f'.repeat(900) }, customer: 'c'.repeat(900) }, { proc: 'p:quote', entry: '요청 검토' })
  assert.deepEqual([long.subject.length, long.body.length, long.from.length, long.customer.length], [300, 3000, 300, 200])
  const none = requestFromCard({ choice: CHOICE }, { proc: 'p:quote', entry: '요청 검토' })
  assert.deepEqual([none.subject, none.body, none.from, none.customer], ['', '', '', ''])
})

test('CCA-U-05 습관 답 — 어느 일 뒤 · 확률은 서버의 읽기에서', () => {
  const reading = { done: { activity_name: '현장 실측' }, outs: [{ to: '견적서 작성', p: 0.7 }, { to: '정밀 견적', p: 0.3 }] }
  assert.deepEqual(habitAnswerOf(reading, '견적서 작성'), { from: '현장 실측', p: 0.7 })
  assert.deepEqual(habitAnswerOf(reading, '정밀 견적'), { from: '현장 실측', p: 0.3 })
  assert.deepEqual(habitAnswerOf(reading, '고객 회신'), { from: '현장 실측', p: 0 }, '지도에 없는 길은 0')
  assert.deepEqual(habitAnswerOf({ done: null, outs: [] }, '견적서 작성'), { from: '', p: 0 }, '끝낸 일이 없으면 빈 값')
  assert.deepEqual(habitAnswerOf(undefined, '견적서 작성'), { from: '', p: 0 })
})
