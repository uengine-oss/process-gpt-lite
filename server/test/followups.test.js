// 후행 습관의 규칙(lib/followups.js): 언제 묻는지, 언제 그만 묻는지, 어떤 결과물인지 — DB·모델 없이. spec followup-habits
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { asksNow, afterDecline, afterAccept, classOf, classesOf, pickClass, isRuleSaid, classOptions, sameWords, askText, sameOptions, CLASSES, REMOVED_KEEP, HABIT } from '../lib/followups.js'
import { withLang } from '../lib/lang.js'

const CASES = JSON.parse(fs.readFileSync(new URL('./followups-cases.json', import.meta.url)))
const RUN = {
  asks: (c) => asksNow(c.habit, 2),
  decline: (c) => afterDecline(c.habit, 3),
  accept: (c) => afterAccept(c.habit),
  class: (c) => classOf(c.name_),
  same_words: (c) => sameWords(c.a, c.b),
}
for (const c of CASES) test(c.name, () => assert.deepEqual(RUN[c.kind](c), c.expect))

test('기본값: 두 번 보면 묻고, 연달아 세 번 거절하면 그만 묻는다', () => {
  assert.equal(HABIT.minSeen, 2)
  assert.equal(HABIT.muteAfter, 3)
})
test('한 턴의 결과물 종류: 겹치지 않고, 스크립트는 빠진다', () => {
  assert.deepEqual(classesOf([{ name: 'a.pptx' }, { name: 'b.pptx' }, { name: 'c.mp3' }, { name: 'd.py' }]), ['slides', 'audio'])
  assert.deepEqual(classesOf([]), [])
  assert.deepEqual(classesOf(null), [])
})
test('묻는 말: 지켜본 습관은 「지난번처럼」, 직접 말한 습관은 「말씀하신 대로」', () => {
  assert.equal(askText({ origin: 'observed', ask: '로고를 바꿔드릴까요?', action: 'x' }), '지난번처럼 로고를 바꿔드릴까요?')
  assert.equal(askText({ origin: 'told', ask: '로고를 바꿔드릴까요?', action: 'x' }), '말씀하신 대로 로고를 바꿔드릴까요?')
  assert.match(askText({ origin: 'observed', ask: null, action: '로고 바꿔 줘' }), /^지난번처럼 「로고 바꿔 줘」도 해 드릴까요\?$/)
})
test('영어 모드의 묻는 말', () => withLang('en', () => {
  assert.match(askText({ origin: 'observed', ask: 'Shall I swap the logo?', action: 'x' }), /^Like last time: /)
  assert.match(askText({ origin: 'told', ask: null, action: 'swap the logo' }), /^As you asked: Shall I also do this/)
}))
test('같은 일을 고르는 보기: 습관마다 하나, 끝에 없음', () => {
  const o = sameOptions(['가', '나'])
  assert.deepEqual(o.map((x) => x.key), ['h0', 'h1', 'none'])
})

// ---- 뜻은 모델이 읽는다(정규식 · 낱말 목록 없음) — 모델 자리에 가짜 읽기를 넣어 ----
const reads = (choice, confidence = 0.9) => { const calls = []; const f = async (state, q, o) => { calls.push({ state, q, keys: o.map((x) => x.key) }); return choice === null ? null : { choice, confidence } }; f.calls = calls; return f }
test('결과물 종류가 하나면 모델에 묻지 않는다', async () => {
  const r = reads('audio')
  assert.equal(await pickClass(['slides'], '로고를 바꿔 줘', r), 'slides')
  assert.equal(r.calls.length, 0)
})
test('둘 나온 턴: 모델이 고른 쪽 — 낱말이 없어도 뜻으로(「소리」는 오디오)', async () => {
  const r = reads('audio')
  assert.equal(await pickClass(['slides', 'audio'], '소리 첫머리만 다시 해 줘', r), 'audio')
  assert.deepEqual(r.calls[0].keys, ['slides', 'audio'])
  assert.match(r.calls[0].state, /소리 첫머리만/)
})
test('둘 나온 턴: 모델이 확신하지 못하거나 못 읽으면 첫째, 모르는 종류를 답해도 첫째', async () => {
  assert.equal(await pickClass(['slides', 'audio'], '그거 다시', reads('audio', 0.3)), 'slides')
  assert.equal(await pickClass(['slides', 'audio'], '그거 다시', reads(null)), 'slides')
  assert.equal(await pickClass(['slides', 'audio'], '그거 다시', reads('video')), 'slides')
})
test('「앞으로 …」인지는 모델이 읽는다: 낱말이 없어도 규칙이면 규칙, 낱말이 있어도 모델이 아니라면 아니다', async () => {
  assert.equal(await isRuleSaid('슬라이드가 나오면 늘 로고를 유엔진 것으로 해 줘', reads('rule')), true)
  assert.equal(await isRuleSaid('앞으로 존댓말로 해 줘', reads('not')), false)
  assert.equal(await isRuleSaid('앞으로 슬라이드 만들면 로고는 유엔진으로', reads('rule', 0.3)), false)
  assert.equal(await isRuleSaid('슬라이드 만들면 로고는 유엔진으로', reads('rule', 0.7)), false, '애매하면 규칙이 아니다(0.8 미만)')
  assert.equal(await isRuleSaid('슬라이드 만들면 로고는 유엔진으로', reads('rule', 0.8)), true)
  assert.equal(await isRuleSaid('앞으로 슬라이드 만들면 로고는 유엔진으로', reads(null)), false)
})
test('규칙인지 읽을 수 없는 글(빈 글 · 너무 긴 글)은 모델에 묻지 않는다', async () => {
  const r = reads('rule')
  assert.equal(await isRuleSaid('', r), false)
  assert.equal(await isRuleSaid(' ', r), false)
  assert.equal(await isRuleSaid('가'.repeat(HABIT.maxTextChars + 1), r), false)
  assert.equal(r.calls.length, 0)
})
test('결과물 종류에 낱말 정규식이 없고, 판단 코드에 낱말 목록이 없다', () => {
  for (const c of Object.values(CLASSES)) assert.equal('word' in c, false)
  const src = fs.readFileSync(new URL('../lib/followups.js', import.meta.url), 'utf8')
  assert.doesNotMatch(src, /RULE_WORDS|maybeRule/)
  assert.doesNotMatch(src, /\.word\b/)
})
test('종류 고르기 보기: 종류마다 하나', () => {
  assert.deepEqual(classOptions(['slides', 'pdf']).map((x) => x.key), ['slides', 'pdf'])
})
test('지운 습관의 흔적은 사람마다 100개까지', () => assert.equal(REMOVED_KEEP, 100))
