// 강력 알람 in the Android app (src/androidAlarm.js): a Home notice of type alarm_strong is handed to the app's bridge once per page
// session, and the ids received there (「받음」) are dismissed on the server. A fake bridge stands in for the app.
//   cd server && node --test test/androidAlarm.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import * as AA from '../../src/androidAlarm.js'

const fakeBridge = ({ acked = [], throws = false } = {}) => {
  const raised = []
  let queue = [...acked]
  return {
    raised,
    raiseAlarm: (json) => { if (throws) throw new Error('no'); raised.push(JSON.parse(json)); return 'ok' },
    takeAcked: () => { const out = JSON.stringify(queue); queue = []; return out },
    openAlarmSettings: () => { raised.push('settings') },
  }
}

test('inAndroidApp: raiseAlarm 이 있는 다리만', () => {
  assert.equal(AA.inAndroidApp(null), false)
  assert.equal(AA.inAndroidApp({}), false)
  assert.equal(AA.inAndroidApp({ raiseAlarm: 1 }), false)
  assert.equal(AA.inAndroidApp(fakeBridge()), true)
  // (no window here: outside the app)
  assert.equal(AA.inAndroidApp(), false)
})

test('raisePending: alarm_strong 만, 이 페이지에서 한 번씩, 앱에 JSON 으로', () => {
  AA._reset()
  const b = fakeBridge()
  const list = [
    { id: 'a1', type: 'alarm_strong', title: '삼성전자 급락 감시', text: '5.2% 떨어졌어요', url: '/chat/c/x' },
    { id: 'm1', type: 'mission', title: '아침 뉴스', text: '…' },
    { id: 'a2', type: 'alarm_strong', title: '서버 감시', text: '응답 없음' },
  ]
  assert.deepEqual(AA.raisePending(list, b), ['a1', 'a2'])
  assert.deepEqual(b.raised, [
    { id: 'a1', title: '삼성전자 급락 감시', text: '5.2% 떨어졌어요', url: '/chat/c/x', level: 'strong' },
    { id: 'a2', title: '서버 감시', text: '응답 없음', url: null, level: 'strong' },
  ])
  // loaded again: nothing raised twice
  assert.deepEqual(AA.raisePending(list, b), [])
  assert.equal(b.raised.length, 2)
  // outside the app: nothing
  assert.deepEqual(AA.raisePending([{ id: 'a3', type: 'alarm_strong' }], null), [])
  // the app refusing does not break the page
  assert.deepEqual(AA.raisePending([{ id: 'a4', type: 'alarm_strong' }], fakeBridge({ throws: true })), ['a4'])
  assert.deepEqual(AA.raisePending(null, b), [])
})

test('syncAcked: 받은 id 마다 POST /notifications/<id>/dismiss, 한 번만', async () => {
  const b = fakeBridge({ acked: ['a1', 'a 2', 7, { bad: 1 }] })
  const calls = []
  const api = async (url, opts) => { calls.push([url, opts.method]); if (url.includes('a%202')) throw new Error('offline'); return { ok: true } }
  assert.deepEqual(await AA.syncAcked(api, b), ['a1', '7'])
  assert.deepEqual(calls, [['/notifications/a1/dismiss', 'POST'], ['/notifications/a%202/dismiss', 'POST'], ['/notifications/7/dismiss', 'POST']])
  // taken: the next sync has nothing
  assert.deepEqual(await AA.syncAcked(api, b), [])
  // a bridge without takeAcked, or a broken answer
  assert.deepEqual(await AA.syncAcked(api, { raiseAlarm() {} }), [])
  assert.deepEqual(await AA.syncAcked(api, { raiseAlarm() {}, takeAcked: () => 'not json' }), [])
  assert.deepEqual(await AA.syncAcked(api, { raiseAlarm() {}, takeAcked: () => null }), [])
})

test('openAlarmSettings: 다리에 있을 때만', () => {
  const b = fakeBridge()
  assert.equal(AA.canOpenAlarmSettings(b), true)
  AA.openAlarmSettings(b)
  assert.deepEqual(b.raised, ['settings'])
  assert.equal(AA.canOpenAlarmSettings({ raiseAlarm() {} }), false)
  AA.openAlarmSettings({ raiseAlarm() {} })
})

test('watchAcks: 앞으로 올 때 · pgl:alarm-acked 때 맞추고(불러올 때는 가게가), 받은 게 있으면 after', async () => {
  AA._reset()
  const listeners = {}
  const b = fakeBridge({ acked: ['a1'] })
  globalThis.window = { AndroidBridge: b, addEventListener: (k, f) => { listeners[`w:${k}`] = f } }
  globalThis.document = { visibilityState: 'visible', addEventListener: (k, f) => { listeners[`d:${k}`] = f } }
  try {
    const calls = []
    const after = []
    const api = async (url) => { calls.push(url) }
    assert.equal(AA.inAndroidApp(), true)
    assert.equal(AA.watchAcks(api, (ids) => after.push(ids)), true)
    assert.equal(AA.watchAcks(api, () => {}), false, 'once per page')
    await new Promise((r) => setTimeout(r, 0))
    assert.deepEqual(calls, [], 'the load itself is synced by the store before it raises')
    listeners['d:visibilitychange']()
    await new Promise((r) => setTimeout(r, 0))
    assert.deepEqual(calls, ['/notifications/a1/dismiss'])
    assert.deepEqual(after, [['a1']])
    // the app says a 「받음」 happened
    b.takeAcked = () => '["a2"]'
    listeners['w:pgl:alarm-acked']()
    await new Promise((r) => setTimeout(r, 0))
    assert.deepEqual(calls.at(-1), '/notifications/a2/dismiss')
    b.takeAcked = () => '["a3"]'
    listeners['d:visibilitychange']()
    await new Promise((r) => setTimeout(r, 0))
    assert.deepEqual(calls.at(-1), '/notifications/a3/dismiss')
    assert.equal(after.length, 3)
  } finally { delete globalThis.window; delete globalThis.document; AA._reset() }
})
