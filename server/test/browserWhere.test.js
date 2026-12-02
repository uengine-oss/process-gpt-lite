// 브라우저 작업을 어디서 할지 — 사람의 기본값(설정 「브라우저 작업 위치」, sql/076)과 한 작업의 선택(채팅의 말 · 카드의 「서버에서 이어서」)이
// PC 의 설정 위에서 어떻게 겹치는지, 그리고 PC 앱이 진행 화면을 못 보내는 옛 판일 때 카드가 무엇을 알리는지
// (2026-12-02 사용자: 「Pc 에 연결된 브라우저 사용시 진행상태가 보이지 않음 … pc 에 연결된 브라우저에서 동작하길 원치 않고 서버 파드에서
// 돌리고 싶은 경우도 지원」).
// Run: node --test test/browserWhere.test.js   (로컬 DB — pro_profile.browser_where 열: sql/076)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const { routeOf } = await import('../lib/browserRemote.js')
const W = await import('../lib/browserWhere.js')
const B = await import('../lib/browser.js')
const DR = await import('../lib/localAgents/desktopRelease.js')
const { q, pool } = await import('../lib/supa.js')

const pc = (id, since, prefs = {}) => ({ id, name: id, since: new Date(since), caps: { browser: true, browserGuard: true }, prefs })
const user = { id: crypto.randomUUID(), email: 'where-test@example.test' }

after(async () => {
  await q('delete from pro_profile where user_id=$1', [user.id]).catch(() => {})
  await pool.end()
})

test('어디서 도나: 한 작업의 선택이 먼저, 그다음 사람의 기본값, 그다음 PC 의 설정 — 사람의 선택은 PC 가 막은 작업을 PC 로 보내지 않는다', () => {
  const on = [pc('a', 1)]
  assert.equal(routeOf({ links: on }).kind, 'local', '정한 것 없음: 켜진 PC')
  assert.deepEqual(routeOf({ links: on, where: 'server' }), { kind: 'server', why: 'asked' }, '이 작업은 서버에서(말 · 카드)')
  assert.deepEqual(routeOf({ links: on, person: 'server' }), { kind: 'server', why: 'person' }, '기본값 「늘 서버 브라우저」')
  assert.equal(routeOf({ links: on, person: 'server', where: 'pc' }).kind, 'local', '이 작업은 PC 에서라고 하면 기본값보다 먼저')
  assert.deepEqual(routeOf({ links: [pc('a', 1, { browser: 'off' })], where: 'pc' }), { kind: 'server', why: 'off' }, 'PC 가 끈 작업은 「PC 에서」라고 해도 서버')
  assert.deepEqual(routeOf({ links: on, own: false, where: 'pc' }), { kind: 'server', why: 'not-own' }, '사람이 없는 작업은 그 PC 가 「모두」일 때만')
  assert.deepEqual(routeOf({ links: [], where: 'pc' }), { kind: 'server', why: 'no-desktop' })
  assert.deepEqual(routeOf({ links: [], person: 'server' }), { kind: 'server', why: 'person' }, '기본값을 서버로 정했으면 PC 가 없어도 그렇게 말한다')
  assert.equal(routeOf({ links: on, person: 'pc' }).kind, 'local')
  assert.equal(routeOf({ links: on, where: 'anything' }).kind, 'local', '모르는 값은 정하지 않은 것')
})

test('사람의 기본값은 저장되고(어느 기기에서나 바꿀 수 있음) 다음 작업부터 읽힌다 — 다른 값은 400, 지우면 PC 우선', async () => {
  W._forget()
  assert.equal(await W.personWhere(user.id), 'pc', '정한 적 없음 = PC 우선')
  assert.equal(await W.setPersonWhere(user, 'server'), 'server')
  W._forget()
  assert.equal(await W.personWhere(user.id), 'server', '다시 읽어도 서버')
  const [row] = await q('select browser_where, email from pro_profile where user_id=$1', [user.id])
  assert.equal(row.browser_where, 'server')
  await assert.rejects(W.setPersonWhere(user, 'pod'), (e) => e.status === 400)
  assert.equal(await W.setPersonWhere(user, 'pc'), 'pc')
  W._forget()
  assert.equal(await W.personWhere(user.id), 'pc')
  const [back] = await q('select browser_where from pro_profile where user_id=$1', [user.id])
  assert.equal(back.browser_where, null, '기본값은 비워 둔다')
  assert.equal(W.canKeep(), true)
})

test('검토 3: 열이 없다고 본 것은 1분 뒤 다시 본다 — 배포 뒤에 076 을 돌려도 재시작 없이 켜진다', async () => {
  W._forget()
  W._missingSince(10_000)
  assert.equal(W.canKeep(), false, '1분 안에는 없다고 본 그대로')
  assert.equal(await W.personWhere(crypto.randomUUID()), 'pc')
  W._missingSince(61_000)
  assert.equal(W.canKeep(), true, '1분이 지나면 다시 본다')
  await W.setPersonWhere(user, 'server')
  W._forget()
  assert.equal(await W.personWhere(user.id), 'server', '열이 있으면 다시 읽힌다')
  await W.setPersonWhere(user, 'pc')
})

test('설정 화면이 보는 것(whereFor): 기본값과 그것으로 정해진 곳', async () => {
  const R = await import('../lib/browserRemote.js')
  await W.setPersonWhere(user, 'server')
  let w = await R.whereFor(user)
  assert.equal(w.person, 'server')
  assert.equal(w.kept, true)
  assert.deepEqual(w.own, { where: 'server', why: 'person', device: null })
  assert.deepEqual(w.unattended, { where: 'server', why: 'person', device: null })
  await W.setPersonWhere(user, 'pc')
  w = await R.whereFor(user)
  assert.equal(w.person, 'pc')
  assert.deepEqual(w.own, { where: 'server', why: 'no-desktop', device: null })
})

test('PC 앱이 진행 화면을 못 보내는 옛 판이면 카드가 새 판을 알린다 — 그 판이 나온 뒤에만, 꺼 둔 설치에서는 알리지 않는다', () => {
  const keep = { latest: process.env.PRO_DESKTOP_LATEST, repo: process.env.PRO_DESKTOP_RELEASES_REPO }
  try {
    delete process.env.PRO_DESKTOP_RELEASES_REPO
    process.env.PRO_DESKTOP_LATEST = '0.2.13'
    assert.deepEqual(B.liveUpdateOf({ appVersion: '0.2.10' }), { have: '0.2.10', latest: '0.2.13', download: DR.DOWNLOAD })
    process.env.PRO_DESKTOP_LATEST = '0.2.15'
    assert.equal(B.liveUpdateOf({ appVersion: '0.2.12' }).latest, '0.2.15', '나온 것 중 가장 새 판')
    assert.equal(B.liveUpdateOf({ appVersion: '0.2.13' }), null, '이미 그 판')
    assert.equal(B.liveUpdateOf({ appVersion: '' }), null, '판을 모름')
    process.env.PRO_DESKTOP_LATEST = '0.2.12'
    assert.equal(B.liveUpdateOf({ appVersion: '0.2.10' }), null, '그 판이 아직 안 나왔으면 알리지 않는다(받을 수 없는 판)')
    delete process.env.PRO_DESKTOP_LATEST
    process.env.PRO_DESKTOP_RELEASES_REPO = 'off'
    assert.equal(B.liveUpdateOf({ appVersion: '0.2.10' }), null, '새 판 알림을 끈 설치')
  } finally {
    if (keep.latest === undefined) delete process.env.PRO_DESKTOP_LATEST; else process.env.PRO_DESKTOP_LATEST = keep.latest
    if (keep.repo === undefined) delete process.env.PRO_DESKTOP_RELEASES_REPO; else process.env.PRO_DESKTOP_RELEASES_REPO = keep.repo
  }
})

test('옮기기는 그 사람의 일하는 PC 작업만 — 없는 작업 · 남의 작업은 false', async () => {
  assert.equal(await B.moveToServer(user.id, crypto.randomUUID()), false)
  assert.equal(await B.routeTo(user.id, crypto.randomUUID(), 'server'), false)
})
