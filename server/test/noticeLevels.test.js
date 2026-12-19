// 알림 급함 등급 — 아주 긴급 · 보통 · 참고 (change notification-urgency-levels): the level kept beside a notice (lib/noticeLevels.js), what
// makes it (a routine's level — lib/alarms.js, a clue's urgency — lib/awareness.js), and what the page hands to the Android app
// (src/androidAlarm.js — 아주 긴급 to the alarm, the others to notifyNotice). Fakes stand in for the database and the app.
//   cd server && node --test test/noticeLevels.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import * as NL from '../lib/noticeLevels.js'
import * as A from '../lib/alarms.js'
import { levelOfClue } from '../lib/awareness.js'
import * as AA from '../../src/androidAlarm.js'

test('urgencyOf · levelOfType: 세 등급, 예전 이름 strong 은 아주 긴급, 그 밖은 보통 · alarm_strong 종류는 그대로 아주 긴급', () => {
  assert.deepEqual(NL.URGENCIES, ['urgent', 'normal', 'info'])
  assert.equal(NL.urgencyOf('urgent'), 'urgent')
  assert.equal(NL.urgencyOf('strong'), 'urgent')
  assert.equal(NL.urgencyOf('info'), 'info')
  assert.equal(NL.urgencyOf('loud'), 'normal')
  assert.equal(NL.urgencyOf(undefined), 'normal')
  assert.equal(NL.levelOfType('alarm_strong'), 'urgent')
  assert.equal(NL.levelOfType('mission'), null)
})

test('keepLevel · levelsOf · withLevels: 보통이 아닌 것만 남기고, 목록에 등급을 붙인다', async () => {
  NL._reset()
  const rows = new Map()
  const calls = []
  const query = async (sql, params) => {
    calls.push(sql)
    if (/^insert/.test(sql.trim())) { rows.set(params[0], { notification_id: params[0], tenant_id: params[1], level: params[2] }); return [] }
    return [...rows.values()].filter((r) => r.tenant_id === params[0] && params[1].includes(r.notification_id))
  }
  assert.equal(await NL.keepLevel('n-1', 'info', 't1', { query }), true)
  assert.equal(await NL.keepLevel('n-2', 'urgent', 't1', { query }), true)
  assert.equal(await NL.keepLevel('n-3', 'normal', 't1', { query }), false, 'normal needs no row')
  assert.equal(await NL.keepLevel('', 'info', 't1', { query }), false)
  assert.equal(calls.length, 2)
  const kept = await NL.levelsOf(['n-1', 'n-2', 'n-3', 'n-9'], 't1', { query })
  assert.deepEqual([...kept.entries()], [['n-1', 'info'], ['n-2', 'urgent']])
  assert.equal((await NL.levelsOf(['n-1'], 'other-company', { query })).size, 0, 'another company reads none')
  const list = NL.withLevels([{ id: 'n-1', type: 'mission' }, { id: 'n-3', type: 'agenda' }, { id: 'n-4', type: 'alarm_strong' }], kept)
  assert.deepEqual(list.map((n) => n.level), ['info', 'normal', 'urgent'])
})

test('pro_notice_levels 가 아직 없으면(sql/093 전) 모두 보통으로 읽고 아무것도 실패하지 않는다', async () => {
  NL._reset()
  let asked = 0
  const query = async () => { asked++; throw Object.assign(new Error('relation "pro_notice_levels" does not exist'), { code: '42P01' }) }
  assert.equal(await NL.keepLevel('n-1', 'info', 't1', { query }), false)
  assert.equal((await NL.levelsOf(['n-1'], 't1', { query })).size, 0)
  assert.equal(asked, 1, 'asked once — then known missing')
  // a while later (sql/093 applied meanwhile) it is asked again — no restart needed
  const later = Date.now() + NL.RETRY_MS + 1000
  const kept = []
  const ok = async (sql, params) => { kept.push(params); return [] }
  assert.equal(await NL.keepLevel('n-2', 'urgent', 't1', { query: ok, now: later }), true)
  assert.equal(kept.length, 1)
  NL._reset()
})

test('notifyUser: 등급을 알림 행보다 먼저 남긴다(피드가 등급 없이 읽지 않게) · 행이 안 생기면(once) 등급도 지운다', async () => {
  NL._reset()
  const { notifyUser } = await import('../lib/notify.js')
  const seen = []
  let skip = false
  const query = async (sql, params) => {
    const s = sql.trim()
    seen.push(s.split(/[\s(]+/).slice(0, 3).join(' '))
    if (/^insert into notifications/.test(s)) return skip ? [] : [{ id: params[6] }]
    return []
  }
  const id = await notifyUser('u1', { type: 'awareness', title: '연기', text: '…', url: '/pro/awareness/c-1', level: 'urgent' }, { once: true, query })
  assert.ok(id)
  assert.deepEqual(seen, ['insert into pro_notice_levels', 'insert into notifications'])
  seen.length = 0
  skip = true
  assert.equal(await notifyUser('u1', { type: 'awareness', title: '연기', text: '…', url: '/pro/awareness/c-1', level: 'urgent' }, { once: true, query }), null)
  assert.deepEqual(seen, ['insert into pro_notice_levels', 'insert into notifications', 'delete from pro_notice_levels'])
  seen.length = 0
  skip = false
  await notifyUser('u1', { type: 'mission', title: '아침 뉴스', text: '…', url: '/chat/c/1' }, { query })
  assert.deepEqual(seen, ['insert into notifications'], 'normal keeps no row')
  // the row's insert fails: its level goes too, and the error is the caller's
  seen.length = 0
  const failing = async (sql, params) => { seen.push(sql.trim().split(/[\s(]+/).slice(0, 3).join(' ')); if (/^insert into notifications/.test(sql.trim())) throw new Error('db down'); return [] }
  await assert.rejects(notifyUser('u1', { type: 'mission', title: '경쟁사', text: '…', url: '/chat/c/2', level: 'info' }, { query: failing }), /db down/)
  assert.deepEqual(seen, ['insert into pro_notice_levels', 'insert into notifications', 'delete from pro_notice_levels'])
  NL._reset()
})

test('루틴의 등급 → 알림의 등급, 상황 단서의 급함 → 알림의 등급', () => {
  assert.equal(A.urgencyOfRoutine({ state: { alarm: 'strong' } }), 'urgent')
  assert.equal(A.urgencyOfRoutine({ state: { alarm: 'info' } }), 'info')
  assert.equal(A.urgencyOfRoutine({ state: null }), 'normal')
  assert.equal(levelOfClue({ urgency: 'high' }), 'urgent')
  assert.equal(levelOfClue({ urgency: 'normal' }), 'normal')
  assert.equal(levelOfClue({ urgency: 'low' }), 'info')
  assert.equal(levelOfClue({}), 'normal')
})

test('afterSchedule: 모델이 참고로 읽으면 저장하고 「참고 알림」 칩', async () => {
  const sets = [], adds = []
  const s = { id: 's-2', name: '경쟁사 소식 모으기', prompt: '…' }
  const r = await A.afterSchedule({ userId: 'me', threadId: 't-1', s, text: '알림은 필요 없고 목록에 기록만 남겨 줘' }, {
    decide: async () => ({ level: 'info', p: 0.9, via: 'fake' }),
    set: async (...a) => { sets.push(a); return 'info' },
    add: async (...a) => { adds.push(a) },
  })
  assert.equal(r.level, 'info')
  assert.deepEqual(sets, [['me', 's-2', 'info']])
  assert.deepEqual(adds[0][4], { icon: 'bell', text: '참고 알림 · 소리 없이 Home 목록에만 · 경쟁사 소식 모으기', scheduleId: 's-2', alarm: 'info' })
})

test('앱에 넘기기: 아주 긴급은 알람, 보통 · 참고는 notifyNotice, 「상황」 카드는 어느 쪽으로도 넘기지 않음(휴대폰이 판단한 그 자리에서 정함) — 한 페이지에서 한 번씩', () => {
  AA._reset()
  const got = { alarms: [], notices: [] }
  const bridge = { raiseAlarm: (j) => { got.alarms.push(JSON.parse(j)); return 'ring' }, notifyNotice: (j) => { got.notices.push(JSON.parse(j)); return 'loud' }, takeAcked: () => '[]' }
  const list = [
    { id: 'a1', type: 'alarm_strong', title: '서버 감시', text: '응답 없음', level: 'urgent' },
    { id: 'u1', type: 'mission', title: '결제 장애', text: '…', level: 'urgent' },
    { id: 'w1', type: 'awareness', title: '연기 · 화재 의심', text: '…', level: 'urgent' },
    { id: 'w2', type: 'awareness', title: '회의 약속', text: '…', level: 'normal' },
    { id: 'm1', type: 'mission', title: '아침 뉴스', text: '…', level: 'normal' },
    { id: 'i1', type: 'mission', title: '경쟁사 소식', text: '…', level: 'info' },
    { id: 'x1', type: 'agenda', title: '약속', text: '…' },
  ]
  assert.deepEqual(AA.raisePending(list, bridge), ['a1', 'u1'])
  assert.deepEqual(got.alarms.map((a) => [a.id, a.level]), [['a1', 'strong'], ['u1', 'strong']])
  assert.deepEqual(AA.notifyPending(list, bridge), ['m1', 'i1', 'x1'])
  assert.deepEqual(got.notices.map((n) => [n.id, n.level]), [['m1', 'normal'], ['i1', 'info'], ['x1', 'normal']])
  assert.ok(got.notices.every((n) => n.level !== 'urgent'), 'notifyNotice never gets an urgent one')
  // again (loaded again): nothing twice
  assert.deepEqual(AA.notifyPending(list, bridge), [])
  // an app without notifyNotice (older): nothing, no error
  assert.deepEqual(AA.notifyPending(list, { raiseAlarm() {} }), [])
  assert.equal(AA.ringsHere({ type: 'awareness', level: 'urgent' }), false)
  assert.equal(AA.fromPhone({ type: 'awareness', level: 'info' }), true)
  AA._reset()
})

test('NL-U 웹 푸시: 아주 긴급 등급(종류와 상관없이)은 만질 때까지 화면에 남는다 — 참고(급함 낮은 단서 포함)는 푸시하지 않는다(pushable)', async () => {
  const { pushPayloads, pushable } = await import('../lib/notify.js')
  // a 상황 card from a low-urgency clue is 참고: not pushed; a high one is urgent
  const levels = new Map([['c-low', 'info'], ['c-high', 'urgent']])
  const kept = pushable([{ id: 'c-low', type: 'awareness' }, { id: 'c-high', type: 'awareness' }, { id: 'm-1', type: 'mission' }], levels)
  assert.deepEqual(kept.map((r) => [r.id, r.level]), [['c-high', 'urgent'], ['m-1', null]])
  const rows = [
    { id: 'n3', type: 'mission', title: '결제 실패 급증', description: '평소의 5배', url: '/chat/c/z', to_user: 'u1', level: 'urgent' },
    { id: 'n4', type: 'mission', title: '아침 뉴스', description: '오늘의 요약', url: '/chat/c/y', to_user: 'u1', level: null },
  ]
  const [urgent, plain] = await pushPayloads('u1', ['u1'], rows)
  assert.equal(urgent.requireInteraction, true)
  assert.equal(urgent.tag, 'pgl-alarm-n3')
  assert.equal(plain.requireInteraction, undefined)
})
