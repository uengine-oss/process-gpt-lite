// 한글처럼 조합해 치는 말: 조합 중에도 입력창의 값을 받는다(src/imeModel.js) — 2026-11-29 휴대폰 사진, 「다시해봐」를 치는 동안 보내기 단추가 없었다
//   cd server && node --test test/imeModel.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { imeModel, CLEAR_MS } from '../../src/imeModel.js'

const box = (value = '') => ({ value })
test('IME-U-01 조합 중인 낱말도 값으로 받는다(v-model 은 조합이 끝나야 받는다)', () => {
  const m = { value: '' }
  const ime = imeModel(m)
  const el = box()
  ime.onStart()
  el.value = '다시해봐'
  ime.onInput({ target: el })
  assert.equal(m.value, '다시해봐')
  assert.equal(ime.composing, true)
  ime.onEnd({ target: el })
  assert.equal(m.value, '다시해봐')
  assert.equal(ime.composing, false)
})
test('IME-U-02 조합 중에 보내면, 곧이어 자판이 확정해 다시 넣는 그 낱말은 받지 않는다 — 그 뒤 새로 친 말은 받는다', () => {
  let t = 1000
  const m = { value: '' }
  const ime = imeModel(m, { now: () => t })
  const el = box()
  ime.onStart(); el.value = '다시해봐'; ime.onInput({ target: el })
  ime.sent('다시해봐'); m.value = ''; el.value = ''
  t += 50
  // (clearing the box may end the composition first — an empty compositionend — before the keyboard puts the word back)
  el.value = ''; ime.onEnd({ target: el })
  ime.onStart(); el.value = '다시해봐'; ime.onInput({ target: el }); ime.onEnd({ target: el })
  assert.equal(m.value, ''); assert.equal(el.value, '')
  t += CLEAR_MS + 10
  ime.onStart(); el.value = '고마워'; ime.onInput({ target: el })
  assert.equal(m.value, '고마워')
})
test('IME-U-03 조합하지 않을 때 보내면(영어 · 확정된 말) 다음 입력을 막지 않는다', () => {
  let t = 0
  const m = { value: '' }
  const ime = imeModel(m, { now: () => t })
  const el = box('hello'); ime.onInput({ target: el })
  ime.sent('hello'); m.value = ''; el.value = ''
  t += 10
  el.value = 'n'; ime.onInput({ target: el })
  assert.equal(m.value, 'n')
})
test('IME-U-04 조합 중에 보낸 바로 뒤라도, 보낸 글과 다른 새 글은 받는다', () => {
  let t = 0
  const m = { value: '' }
  const ime = imeModel(m, { now: () => t })
  const el = box()
  ime.onStart(); el.value = '다시해봐'; ime.onInput({ target: el })
  ime.sent('다시해봐'); m.value = ''; el.value = ''
  t += 100
  ime.onStart(); el.value = '고'; ime.onInput({ target: el })
  assert.equal(m.value, '고')
})
