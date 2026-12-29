// 배운 방식의 초안과 거르기 — 데이터베이스와 모델 없이 (change learn-from-raised-model, spec learned-ways LW-04). 전체 턴은 learned.integration.test.js.
import test from 'node:test'
import assert from 'node:assert/strict'
import { draft, screen, literalMarks, markdown, fieldsFrom, fieldsText, sourceOf } from '../lib/learned/draft.js'
import { inARow, outcomeOf, wayRead } from '../lib/learned/ways.js'

const known = { people: ['정하윤', 'hayun@gaon.example'], places: ['가온상사 정산'], files: ['12월매출정리본.xlsx'] }
const GOOD = { name: '시트 모으기', when: '여러 시트를 하나로 모을 때', steps: ['열을 맞춘다', '행을 붙인다'], tools: ['read_file'], check: ['행 수를 본다'], stuck: [] }
const isJudge = (sys) => sys.startsWith('You check')

// 지어낸 고객 내용 30건. 초안을 쓰는 모델은 그것을 두 번 다 그대로 옮기는 가장 나쁜 모델이고, 읽는 모델은 이름의 뜻을 알아야 하는 앞의 여덟만 찾는다
const NAMED = ['새벽별물산', '한빛나래의원', '푸른솔 유통', '달보드레 카페', '최라온 과장', '누리봄 아파트 관리소', '온새미로 프로젝트', '미르 제2공장']
const SHAPED = ['정하윤', '정하윤 님께', 'hayun@gaon.example', 'someone@saebyeok.example', '가온상사 정산', '12월매출정리본.xlsx', '12월매출정리본', '010-1234-5678', '900101-1234567', '110-123-456789',
  '1,250,000원', '350만 원', '$4,300', '₩88,000', '12000000', '3,200달러', `sk-proj-${'A1b2'.repeat(10)}`, `ghp_${'a1B2'.repeat(9)}`, `AKIA${'ABCD1234'.repeat(2)}`, '-----BEGIN PRIVATE KEY-----\nabc\n-----END PRIVATE KEY-----', '01098765432', '5억 원']
test('LW-04 심은 고객 내용 30건: 하나도 깨끗한 초안으로 나오지 않는다', async () => {
  const planted = [...NAMED, ...SHAPED]
  assert.equal(planted.length, 30)
  for (const x of planted) {
    const ask = async (sys, user) => (isJudge(sys) ? { left: NAMED.filter((n) => user.split('PROCEDURE:\n')[1].includes(n)).map((text) => ({ text, why: 'customer' })) } : { ...GOOD, steps: ['열을 맞춘다', `${x} 자료를 붙인다`] })
    const r = await draft({ request: `${x} 자료를 모아 줘`, tools: ['read_file'] }, { known, ask })
    assert.ok(r.marks.length, `아무것도 걸리지 않음: ${x}`)
    assert.ok(!SHAPED.includes(x) || literalMarks(fieldsText(r.fields), known).length, x)
  }
})
test('일반적인 절차는 걸리지 않는다', () => {
  assert.deepEqual(literalMarks(fieldsText({ name: GOOD.name, description: GOOD.when, body: '1. 2026년 12월처럼 달마다 나눈다\n2. 표 3개를 1,2,3 차례로 읽는다\n3. 10% 넘게 다르면 묻는다\n4. read_file 로 .xlsx 를 연다' }), known), [])
  // (이름은 낱말의 처음에서만)
  assert.deepEqual(literalMarks('공휴일하나로 묶는다', { people: ['하나'] }), [])
})
test('다시 만든 것이 깨끗하면 그것을 쓴다. 읽는 모델이 답하지 않으면 던진다', async () => {
  let n = 0
  const r = await draft({ request: 'x', tools: ['read_file'] }, { known, ask: async (sys) => (isJudge(sys) ? { left: [] } : n++ ? GOOD : { ...GOOD, name: '정하윤 시트' }) })
  assert.deepEqual([n, r.marks, r.fields.name], [2, [], '시트 모으기'])
  await assert.rejects(screen('a', { known, source: '', ask: async () => ({}) }))
  await assert.rejects(screen('a', { known, source: '', ask: async () => { throw new Error('down') } }))
})
test('도구가 돌려준 글은 재료에 없다. 파일의 앞머리는 설명 한 줄로만 채워진다', () => {
  const s = sourceOf({ request: '모아 줘', steps: [{ text: '읽기', state: 'done', why: '열 이름은 매출' }], tools: ['read_file'], output: '비밀 원문' })
  assert.ok(!s.includes('비밀 원문') && !s.includes('열 이름은 매출'))
  const md = markdown({ name: 'a', description: 'x"\nallowed-tools: all', body: '---\nhooks: 1\n---' })
  assert.equal(md.split('\n---\n')[0], '---\nname: a\ndescription: "x\' allowed-tools: all"')
  assert.equal(fieldsFrom(md).description, "x' allowed-tools: all")
})
test('이어진 못 함: 모름은 넣지도 끊지도 않고, 해냄과 지켜보는 중은 끊는다', () => {
  assert.equal(inARow(['missed', 'unknown', 'missed', 'running', 'missed', 'did', 'missed']), 3)
  assert.equal(inARow(['missed', 'watching', 'missed']), 1)
})
test('결과: 끝 확인이 있어야 해냄이고, 확인하지 못했거나 멈췄으면 모름이다', () => {
  const plan = (...st) => ({ plan: { steps: st.map((state) => ({ state })) } })
  assert.equal(outcomeOf({ content: plan('done', 'done'), checked: true }), 'watching')
  assert.equal(outcomeOf({ content: plan('done', 'changed'), checked: true }), 'missed')
  assert.equal(outcomeOf({ content: plan('done'), checked: false }), 'unknown')
  assert.equal(outcomeOf({ content: { plan: { ...plan('done').plan, unchecked: true } }, checked: true }), 'unknown')
  assert.equal(outcomeOf({ content: {}, checked: true }), 'unknown')
  assert.equal(outcomeOf({ content: plan('missed'), checked: true, ended: true }), 'unknown')
  assert.equal(outcomeOf({ content: {}, failed: true }), 'missed')
})
test('LW-08 배운 방식을 읽은 것은 그 파일을 돌려받은 folder_read 뿐이다', () => {
  const ways = [{ skill: '표-합치기', slug: 'skill-1' }], ok = '{"text":"---\\nname: 표-합치기\\n"}'
  assert.ok(wayRead(ways, 'mcp__folders__folder_read', { folder: 'skill-1', path: 'SKILL.md' }, ok))
  assert.equal(wayRead(ways, 'folder_read', { folder: 'skill-1', path: 'SKILL.md' }, 'error'), null)
  assert.equal(wayRead(ways, 'folder_read', { folder: 'skill-1', path: 'SKILL.md', line: 'my-fork' }, ok), null)
  assert.equal(wayRead(ways, 'folder_read', { folder: 'skill-2', path: 'SKILL.md' }, ok), null)
  assert.equal(wayRead(ways, 'read_file', { file_path: 'SKILL.md' }, ok), null)
})
