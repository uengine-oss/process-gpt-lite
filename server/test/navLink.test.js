// 길 안내 in the page (src/navLink.js): in the Android app (0.3.0+) the bridge opens the person's map app on the words — the page hands it the
// app's id and the words, nothing else; anywhere else, Kakao's map on the web. A fake bridge stands in for the app (android/…/NavApps.kt is
// tested on the JVM — NavAppsTest). Spec openspec/changes/android-context-app-links specs/context-app-links · android-app.
//   PL-W-01 다리에 openNav 가 있어야 앱을 연다(옛 0.2.0 앱 · 브라우저는 웹 지도)
//   PL-W-02 페이지가 건네는 것은 앱 id 와 검색어뿐, 앱의 답(opened · missing · bad)을 그대로 · 다리가 없거나 터지면 missing
//   PL-W-03 이 휴대폰에 있는 앱 — 앱이 말하지 못하면 모두 없음
//   PL-W-04 웹 지도 주소는 카카오 지도 「지도 URL」 /link/search/<검색어>, 새 창 · noopener
//   PL-W-05 알림 → 약속: 출장 준비 알림은 주소의 약속 id, 약속 알림은 같은 곳(메시지 · 메일)의 약속이 하나일 때만
//   cd server && node --test test/navLink.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import * as N from '../../src/navLink.js'

const fake = ({ answer = 'opened', apps = [{ id: 'naver', installed: true }, { id: 'kakaomap', installed: false }, { id: 'system', installed: true }], throws = false } = {}) => {
  const asked = []
  return {
    asked,
    raiseAlarm: () => 'ring',
    navApps: () => JSON.stringify(apps),
    openNav: (json) => { if (throws) throw new Error('no'); asked.push(json); return answer },
    openNavStore: (id) => { asked.push(`store:${id}`); return 'opened' },
  }
}

test('PL-W-01 openNav 가 있는 다리만 앱을 연다', () => {
  assert.equal(N.canOpenApps(null), false)
  assert.equal(N.canOpenApps({ raiseAlarm: () => 'ring' }), false) // an Android app before 0.3.0
  assert.equal(N.canOpenApps(fake()), true)
})

test('PL-W-02 앱 id 와 검색어만 건네고 앱의 답을 그대로', () => {
  const b = fake()
  assert.equal(N.openApp('naver', '강남역 스타벅스', b), 'opened')
  assert.deepEqual(JSON.parse(b.asked[0]), { app: 'naver', query: '강남역 스타벅스' })
  assert.equal(N.openApp('kakaomap', '역삼역', fake({ answer: 'missing' })), 'missing')
  assert.equal(N.openApp('tmap', '역삼역', fake({ answer: 'bad' })), 'bad')
  assert.equal(N.openApp('naver', '역삼역', fake({ answer: 'weird' })), 'missing')
  assert.equal(N.openApp('naver', '역삼역', fake({ throws: true })), 'missing')
  assert.equal(N.openApp('naver', '역삼역', null), 'missing')
  const s = fake()
  assert.equal(N.openStore('kakaomap', s), 'opened')
  assert.equal(s.asked[0], 'store:kakaomap')
})

test('PL-W-03 이 휴대폰에 있는 앱', () => {
  assert.deepEqual(N.navApps(fake()).map((a) => [a.id, a.installed]), [['naver', true], ['kakaomap', false], ['system', true]])
  assert.deepEqual(N.navApps({ navApps: () => 'not json' }).map((a) => a.installed), [false, false, false])
  assert.deepEqual(N.navApps(null).map((a) => a.id), ['naver', 'kakaomap', 'system'])
  assert.equal(N.missingWords('kakaomap'), '카카오맵이 이 휴대폰에 없어요')
  assert.equal(N.missingWords('naver'), '네이버 지도가 이 휴대폰에 없어요')
})

test('PL-W-04 웹 지도는 카카오 지도 「지도 URL」 검색, 새 창', () => {
  assert.equal(N.webMapUrl('강남역 스타벅스'), 'https://map.kakao.com/link/search/%EA%B0%95%EB%82%A8%EC%97%AD%20%EC%8A%A4%ED%83%80%EB%B2%85%EC%8A%A4')
  assert.equal(N.webMapUrl('a/b?c#d'), 'https://map.kakao.com/link/search/a%2Fb%3Fc%23d')
  const opened = []
  N.openWebMap('역삼역', { open: (...a) => opened.push(a) })
  assert.deepEqual(opened, [['https://map.kakao.com/link/search/%EC%97%AD%EC%82%BC%EC%97%AD', '_blank', 'noopener,noreferrer']])
})

test('PL-W-05 알림 → 약속: 하나로 정해질 때만', () => {
  const A = { id: '11111111-1111-4111-8111-111111111111', source: { url: '/pro/team/r1/m1' }, nav: { state: 'go', query: '강남역 스타벅스' } }
  const B = { id: '22222222-2222-4222-8222-222222222222', source: { url: '/pro/team/r1/m2' }, nav: { state: 'go', query: '역삼역' } }
  const B2 = { id: '33333333-3333-4333-8333-333333333333', source: { url: '/pro/team/r1/m2' }, nav: { state: 'go', query: '선릉역' } }
  const T = { id: '44444444-4444-4444-8444-444444444444', nav: { state: 'go', query: '대전 가람연수원 대강당' } }
  assert.equal(N.planOfNotice({ type: 'agenda', url: '/pro/team/r1/m1' }, [A, B]), A)
  // two plans agreed in one message: the notice cannot say which — no button on it
  assert.equal(N.planOfNotice({ type: 'agenda', url: '/pro/team/r1/m2' }, [A, B, B2]), null)
  // a plan changed since (another message): none
  assert.equal(N.planOfNotice({ type: 'agenda', url: '/pro/team/r1/m9' }, [A, B]), null)
  assert.equal(N.planOfNotice({ type: 'agenda_trip', url: `/pro/agenda/${T.id}/trip` }, [A], [T]), T)
  assert.equal(N.planOfNotice({ type: 'agenda_trip', url: '/pro/agenda/x/trip' }, [A], [T]), null)
  assert.equal(N.planOfNotice({ type: 'chat', url: '/pro/team/r1/m1' }, [A]), null)
  assert.equal(N.planOfNotice({ type: 'agenda' }, [A]), null)
})

// ---- 바로 길 안내 (change android-nav-direct-route): the app 0.3.2+ opens a route to a place the server found ----
//   RT-W-01 openRoute 가 있는 다리(0.3.2+)만 바로 길 안내 — 옛 0.3.0 · 0.3.1 앱은 검색 열기
//   RT-W-02 건네는 것은 앱 id · 곳 이름 · 좌표 · 카카오 곳 id · (티맵 · 카카오내비만) 앱 키, 앱의 답을 그대로
//   RT-W-03 고를 수 있는 앱 목록 — 기본은 검색 앱 셋, 바로 길 안내가 있으면 티맵 · 카카오내비도(회사 키가 있는 것만)
test('RT-W-01 openRoute 가 있는 다리만 바로 길 안내', () => {
  assert.equal(N.canRoute(fake()), false) // an Android app 0.3.0 · 0.3.1
  assert.equal(N.canRoute({ ...fake(), openRoute: () => 'opened' }), true)
  assert.equal(N.canRoute({ openRoute: () => 'opened' }), false) // (no openNav: not an app that opens maps at all)
  assert.equal(N.openRoute('naver', { name: 'a', lat: 1, lon: 2 }, null, fake()), 'missing')
})

test('RT-W-02 앱 id · 곳 · 좌표 · 앱 키만 건네고 앱의 답을 그대로', () => {
  const asked = []
  const b = { ...fake(), openRoute: (json) => { asked.push(JSON.parse(json)); return 'opened' } }
  const dest = { id: '1001', name: '스타벅스 강남역점', addr: '서울 강남구', lat: 37.4979, lon: 127.0276, cat: '카페' }
  assert.equal(N.openRoute('naver', dest, null, b), 'opened')
  assert.deepEqual(asked[0], { app: 'naver', name: '스타벅스 강남역점', lat: 37.4979, lon: 127.0276, id: '1001' })
  assert.equal(N.openRoute('tmap', dest, 'tmap-app-key', b), 'opened')
  assert.equal(asked[1].key, 'tmap-app-key')
  assert.equal(N.openRoute('naver', dest, null, { ...fake(), openRoute: () => 'weird' }), 'missing')
  assert.equal(N.openRoute('naver', dest, null, { ...fake(), openRoute: () => { throw new Error('x') } }), 'missing')
  assert.equal(N.openRoute('naver', null, null, b), 'missing')
})

test('RT-W-03 고를 수 있는 앱 목록', () => {
  const b = fake({ apps: [{ id: 'naver', installed: true }, { id: 'tmap', installed: true }, { id: 'kakaonavi', installed: false }] })
  assert.deepEqual(N.navApps(b).map((a) => a.id), ['naver', 'kakaomap', 'system'])
  assert.deepEqual(N.navApps(b, ['naver', 'kakaomap', 'system', 'tmap', 'kakaonavi']).map((a) => [a.id, a.installed]),
    [['naver', true], ['kakaomap', false], ['system', false], ['tmap', true], ['kakaonavi', false]])
  assert.deepEqual(N.ROUTE_ONLY, ['tmap', 'kakaonavi'])
  assert.match(N.searchlessWords('kakaonavi'), /^카카오내비는/)
  assert.match(N.searchlessWords('tmap'), /^티맵은/)
})
