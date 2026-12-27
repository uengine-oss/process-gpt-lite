// 완료 기준의 체크가 누구 것인가 (change start-fills-first-step, src/components/ontology/handInCheck.js) — AI 가 체크한 것은 글이 바뀌면 다시 보고, 사람이 체크한 것은 둔다.
import test from 'node:test'
import assert from 'node:assert/strict'
import { useHandInCheck, touchedOf } from '../../src/components/ontology/handInCheck.js'
const items = { value: ['이름이 있다', '날짜가 있다'] }
const asks = (list) => { const got = []; return [async (b) => { got.push(b); const unmet = list.shift(); return { met: items.value.filter((c) => !unmet.includes(c)), unmet, notes: {}, seal: 's' } }, got] }

test('모자란 까닭을 본 뒤 글을 고치면 AI 가 체크한 것도 다시 본다', async () => {
  const [ask, got] = asks([['날짜가 있다'], ['이름이 있다']]), h = useHandInCheck(items, ask)
  assert.equal(await h.pass({ values: { result: '가나정밀' } }), null)
  assert.deepEqual(h.checked.value, ['이름이 있다'])
  h.stale() // 「그대로 내기」를 눌렀는데 글이 바뀌어 있었다
  h.tick([...h.checked.value, '날짜가 있다']) // 사람이 직접 체크
  assert.equal(await h.pass({ values: { result: '다음 달 10일' } }), null, '새 글에는 이름이 없다')
  assert.deepEqual([got.length, h.checked.value, h.verdict.value.unmet], [2, ['날짜가 있다'], ['이름이 있다']])
})
test('에이전트의 초안이 미리 체크한 것 — 초안 그대로면 묻지 않고, 고쳤으면 다시 본다', async () => {
  const draft = { result: '가나정밀 10일', checkpointCheck: { met: items.value } }
  const [ask, got] = asks([['날짜가 있다']]), h = useHandInCheck(items, ask, () => draft)
  h.reset(items.value)
  assert.deepEqual(await h.pass({ values: { result: '가나정밀 10일 ' } }), { check: null }); assert.equal(got.length, 0)
  assert.equal(await h.pass({ values: { result: '가나정밀' } }), null); assert.equal(got.length, 1)
})
test('나중에 온 초안의 체크를 더해도 사람이 체크한 것은 사람 것이다', async () => {
  const [ask, got] = asks([[]]), h = useHandInCheck(items, ask, () => ({ result: '초안' }))
  h.reset(); h.tick(['이름이 있다']); h.add(items.value)
  assert.deepEqual(await h.pass({ values: { result: '고친 글' } }), { check: 's' })
  assert.equal(got.length, 1)
})
test('대화로 고친 출력 — 그대로면 묻지 않고, 사람이 다시 고쳤으면 다시 본다', async () => {
  const [ask, got] = asks([['날짜가 있다']]), h = useHandInCheck(items, ask, () => ({ result: '초안' }))
  h.reset(['이름이 있다'])
  h.rewritten(items.value, { result: '가나정밀 10일' })
  assert.deepEqual(await h.pass({ values: { result: '가나정밀 10일' } }), { check: null }); assert.equal(got.length, 0)
  assert.equal(await h.pass({ values: { result: '가나정밀' } }), null)
  assert.deepEqual([got.length, h.verdict.value.unmet], [1, ['날짜가 있다']])
})
test('문서를 고쳤으면 「그대로 내기」도 다시 보고, 에이전트가 미리 체크한 것도 다시 본다', async () => {
  const file = (n) => ({ doc: { url: `https://x/edited-${n}.docx` } })
  const a = asks([['날짜가 있다'], ['날짜가 있다']]), h = useHandInCheck(items, a[0])
  assert.equal(await h.pass({ values: { result: 'ㄱ' } }, { file: file(1) }), null)
  assert.equal(await h.pass({ values: { result: 'ㄱ' } }, { asIs: true, file: file(2) }), null); assert.equal(a[1].length, 2)
  assert.deepEqual(await h.pass({ values: { result: 'ㄱ' } }, { asIs: true, file: file(2) }), { check: 's' })
  for (const [draft, now] of [[{ ...file(1) }, file(2)], [{ ...file(2), documentVersions: [{ url: file(1).doc.url }] }, file(2)]]) {
    const b = asks([[]]), g = useHandInCheck(items, b[0], () => draft)
    g.reset(items.value); await g.pass({ values: {} }, { file: now }); assert.equal(b[1].length, 1)
  }
})
test('도장은 고치기 전 문서의 확인을 새 문서에 붙이지 않는다', async () => {
  const { config } = await import('../config.js'); config.serviceKey ||= 'test-only'
  const { checkOf, opened } = await import('../lib/stepCheck.js')
  const values = (n) => ({ result: 'ㄱ', doc: { name: '회신.docx', url: `https://x/edited-${n}.docx` } })
  const r = await checkOf({ at: 'todo:1', checkpoints: items.value, values: values(1), judge: async () => ({ met: items.value, unmet: [], notes: {} }) })
  assert.ok(opened(r.seal, { at: 'todo:1', values: values(1) }))
  assert.equal(opened(r.seal, { at: 'todo:1', values: values(2) }), null)
})
test('확인을 거친 뒤에도 AI 의 체크는 AI 의 것 — 일부만 채운 초안 · 같은 내용으로 두 번 · 대화로 고친 뒤', async () => {
  const [name, date] = items.value
  for (const ready of ['초안', '두 번', '대화']) {
    const a = asks([[date], ...(ready === '두 번' ? [[date]] : []), [name]]), h = useHandInCheck(items, a[0], () => ({ result: 'ㄱ' }))
    h.reset(ready === '초안' ? [name] : [])
    if (ready === '대화') h.rewritten([name], { result: 'ㄱ' })
    for (let i = 0; i < (ready === '두 번' ? 2 : 1); i++) assert.equal(await h.pass({ values: { result: 'ㄱ' } }), null)
    assert.equal(await h.pass({ values: { result: 'ㄴ' } }), null, ready)
    assert.deepEqual(h.checked.value, [date], ready)
  }
})
test('맞춘 화면의 칸은 초안에 없는 이름이다 — 화면이 처음 받은 값과 견준다', async () => {
  const filled = { result: '초안', amount: null, agree: false, day: '' }
  assert.equal(touchedOf({ result: '초안 ', amount: '', agree: false }, filled), false)
  assert.equal(touchedOf({ result: '초안', amount: 99 }, filled), true)
  assert.equal(touchedOf({ result: '초안', amount: '' }, { ...filled, amount: 120 }), true, '지운 것도 고친 것이다')
  const [ask, got] = asks([[], []]), h = useHandInCheck(items, ask, () => ({ result: '초안' }))
  h.reset(items.value)
  await h.pass({ values: { amount: 120 } }, { touched: false }); assert.equal(got.length, 0)
  await h.pass({ values: { amount: 99 } }, { touched: true }); assert.equal(got.length, 1)
})
