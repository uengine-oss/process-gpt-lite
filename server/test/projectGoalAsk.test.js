// 서버가 모델을 바로 부르는 일(change goals-board, design.md 결정 14): 알아볼 수 없는 답 하나로 잃지 않는다.
//   GB-A-09 형식이 어긋난 답은 오래 걸렸어도 정해진 횟수만큼 다시 받는다 · 잘린 답과 시간이 다 된 부름은 여기서 되풀이하지 않는다
// Run: cd server && node --test test/projectGoalAsk.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

process.env.PRO_BACKGROUND = '0'
const { asker, LANES } = await import('../lib/projectGoalParts.js')
const rules = JSON.parse(fs.readFileSync(new URL('../../skills/project-goals/rules.json', import.meta.url), 'utf8')), sk = { rules, prompts: {}, files: {} }
const bad = (llm) => Object.assign(new Error('x'), { llm }), tried = async (answers, { again = true, max = 20 } = {}) => {
  let n = 0
  const say = asker({ sk, max, again, call: async () => { const a = answers[Math.min(n++, answers.length - 1)]; if (a instanceof Error) throw a; return a } })
  const out = await say({ label: 'x', prompt: 'update', blocks: [], schema: {}, tokens: 10, read: (j) => j.ok || null }).then((v) => v, (e) => e.llm || e.name)
  return [out, n]
}
test('GB-A-09 알아볼 수 없는 답은 정해진 횟수만큼 다시 받는다', async () => {
  const was = LANES.retryMs
  LANES.retryMs = -1   // (every call took long)
  try {
    assert.deepEqual(await tried([bad('unread'), { no: 1 }, { ok: 'yes' }]), ['yes', 3])
    assert.deepEqual(await tried([bad('unread')]), ['unread', 1 + rules.parts.unread])
    assert.deepEqual(await tried([bad('unread'), { ok: 'yes' }], { again: false }), ['yes', 2], '기다리는 사람이 없는 일도')
    assert.deepEqual(await tried([bad('unread')], { max: 2 }), ['refused', 2], '일 하나가 부를 수 있는 수 안에서')
    assert.deepEqual(await tried([bad('cut')]), ['cut', 1])
  } finally { LANES.retryMs = was }
})
