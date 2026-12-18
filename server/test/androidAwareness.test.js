// 상시 상황인식 in the Android app (src/androidAwareness.js): the page gives the phone's waiting clues to the server and tells the phone
// which ones the server took; the company's criteria go to the phone once. A fake bridge stands in for the app (AW-U).
//   cd server && node --test test/androidAwareness.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import * as AA from '../../src/androidAwareness.js'

const fakeBridge = (pending = []) => {
  let list = [...pending]
  const calls = []
  return {
    calls,
    pendingClues: (user) => { calls.push(['pending', user]); return JSON.stringify(list) },
    cluesSent: (json, user) => { const ids = JSON.parse(json); calls.push(['sent', ids, user]); list = list.filter((c) => !ids.includes(c.id)); return ids.length },
    setAwarenessSkill: (json) => { calls.push(['skill', JSON.parse(json).version]); return 'new' },
    openAwarenessSettings: () => calls.push(['settings']),
  }
}

test('hasAwareness: pendingClues 가 있는 다리만', () => {
  assert.equal(AA.hasAwareness(null), false)
  assert.equal(AA.hasAwareness({ raiseAlarm() {} }), false) // an app before 상시 상황인식
  assert.equal(AA.hasAwareness(fakeBridge()), true)
  assert.equal(AA.hasAwareness(), false)
})

test('syncClues: 기다리는 단서를 서버로, 서버가 받은 것만 휴대폰에서 지움', async () => {
  AA._reset()
  const b = fakeBridge([{ id: 'c-1', summary: 'a' }, { id: 'c-2', summary: 'b' }, { id: 'c-3', summary: 'c' }])
  const posts = []
  const api = async (url, opts) => { posts.push([url, opts.method, opts.body.clues.map((c) => c.id)]); return { done: ['c-1', 'c-2'], stored: ['c-1'], later: ['c-3'] } }
  assert.deepEqual(await AA.syncClues(api, b, 'u-1'), ['c-1'])
  assert.deepEqual(posts, [['/awareness/clues', 'POST', ['c-1', 'c-2', 'c-3']]])
  // the app is asked for that person's clues, and told which of that person's the server took
  assert.deepEqual(b.calls, [['pending', 'u-1'], ['sent', ['c-1', 'c-2'], 'u-1']])
  // c-3 (over the hour's cap) stays and comes again
  assert.deepEqual(JSON.parse(b.pendingClues()).map((c) => c.id), ['c-3'])
})

test('syncClues: 로그인 전 · 기다리는 것이 없으면 묻지 않고, 서버에 못 닿으면 휴대폰에 그대로', async () => {
  AA._reset()
  let asked = 0
  assert.deepEqual(await AA.syncClues(async () => { asked++ }, fakeBridge(), 'u-1'), [])
  assert.equal(asked, 0)
  // nobody signed in: the app is not even asked
  const anon = fakeBridge([{ id: 'c-8', summary: 'x' }])
  assert.deepEqual(await AA.syncClues(async () => { asked++ }, anon, null), [])
  assert.deepEqual(anon.calls, [])
  assert.equal(asked, 0)
  const b = fakeBridge([{ id: 'c-9', summary: 'x' }])
  assert.deepEqual(await AA.syncClues(async () => { throw new Error('offline') }, b, 'u-1'), [])
  assert.equal(JSON.parse(b.pendingClues()).length, 1)
  assert.deepEqual(await AA.syncClues(async () => ({}), null, 'u-1'), [])
})

test('syncClues: 한 페이지에서 동시에 두 번 불러도 서버에는 한 번', async () => {
  AA._reset()
  const b = fakeBridge([{ id: 'c-5', summary: 'x' }])
  let n = 0
  const api = async () => { n++; await new Promise((r) => setTimeout(r, 10)); return { done: ['c-5'], stored: ['c-5'] } }
  const [a, c] = await Promise.all([AA.syncClues(api, b, 'u-1'), AA.syncClues(api, b, 'u-1')])
  assert.equal(n, 1)
  assert.deepEqual(a, ['c-5']); assert.deepEqual(c, ['c-5'])
})

test('pushSkill: 회사의 판단 기준을 페이지마다 한 번 · 설정 열기', async () => {
  AA._reset()
  const b = fakeBridge()
  const api = async (url) => { assert.equal(url, '/awareness/skill'); return { version: 'v1', rules: {}, prompts: { judge: '…' } } }
  assert.equal(await AA.pushSkill(api, b), 'new')
  assert.equal(await AA.pushSkill(api, b), null)
  assert.deepEqual(b.calls, [['skill', 'v1']])
  AA.openAwarenessSettings(b)
  assert.deepEqual(b.calls.at(-1), ['settings'])
  assert.equal(AA.canOpenAwarenessSettings({}), false)
})
