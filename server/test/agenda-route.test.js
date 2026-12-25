// 바로 길 안내 — 규칙 · 카카오 검색에 보내는 것 · 모델에 보내는 것 · 누름의 답 · 설정 경로 · 회사 지도 키 경로(모델 · DB 없음 — 카카오는 이 시험의 가짜
// 서버). 스펙 openspec/changes/android-nav-direct-route specs/context-app-links. 사람 · 곳 · 키는 지어낸 것.
//   RT-U-01 판단 사례(test/agenda-route-cases.json) — 서버는 기준값만: 첫 결과 ≥ firstMin → go, 없음 ≥ noneMin → search, 그 밖 pick
//   RT-U-02 카카오 검색에 보내는 것은 검색어 하나 — 키는 머리글에만, 응답은 이름 · 주소 · 분류 · 좌표로, 실패는 키 없이
//   RT-U-03 모델에 보내는 것 — 제목 · 검색어(주소는 도메인만) · 후보의 이름 · 분류 · 주소뿐(메모 · 참여자 · 참여 주소 · 좌표 없음)
//   RT-U-04 첫 글자 확률 → JSON 대체 → 못 받으면 null(회사 스킬의 질문)
//   RT-U-05 누름의 답 · Home 의 dest — 내가 고른 곳 · 분명한 곳만 바로, 장소 글이 바뀌면 쓰지 않음, 묻는 약속에는 없음
//   RT-U-06 routeFor — 끔 · 키 없음 409, 내가 끔 409, 알림 전 409(카카오에 묻지 않음), 앱 키 없는 티맵 409, 모르는 앱 · 빈 검색어 · 약속과 상관없는 글 400,
//           남의 약속 404, 앱 키는 티맵 · 카카오내비에만, 한 시간 상한을 넘으면 검색 열기
//   RT-U-07 routeInfo — 카카오 키가 있어야 · 티맵 · 카카오내비는 그 키가 있을 때만 · 내 켜고 끔 · 알림 본 때
//   RT-U-08 경로 — POST /agenda/:id/route, 설정(route · routeTold · 티맵은 키 있을 때만), 지도 키는 관리자만 · 값은 응답에 없음
//   RT-U-09 키는 기록에 남지 않는다 — 검색 실패 · 시간 초과 때 경고에 키가 없고, 결과는 저장하지 않고 검색 열기
//   RT-U-10 한 번의 찾기는 맡은 시간보다 짧게
//   RT-U-11 한 사람의 새 찾기는 한 시간에 perHour 번까지(서버 프로세스마다) — 그 뒤는 검색 열기
// Run: node --test test/agenda-route.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'

process.env.PRO_TENANT_ID = 'agenda-route-unit'
process.env.PRO_BACKGROUND = '0'
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'
const RT = await import('../lib/agenda/route.js')
const P = await import('../lib/agenda/place.js')
const { agendaRoutes } = await import('../routes/agenda.js')
const express = (await import('express')).default
const { pool } = await import('../lib/supa.js')
after(() => pool.end().catch(() => {}))

const CASES = JSON.parse(fs.readFileSync(new URL('./agenda-route-cases.json', import.meta.url), 'utf8'))
const KEY = 'kakao-rest-test-0000000000aa'
const TMAP = 'tmap-app-test-0000000000bb'
const plan = (o = {}) => ({ id: 'p1', title: '시니어그룹 모임', location: '강남역 스타벅스', link: '', notes: '', participants: ['u1', 'u2'], dismissedBy: [], status: 'active', placeNav: {}, ...o })
const C = (i, name, o = {}) => ({ id: String(1000 + i), name, addr: `서울 강남구 강남대로 ${390 + i}`, cat: '음식점 > 카페', lat: 37.49 + i / 1000, lon: 127.02 + i / 1000, ...o })

// a fake Kakao Local: what it was asked (url · header), what it answers
async function fakeKakao(answer) {
  const seen = []
  const srv = http.createServer((req, res) => {
    seen.push({ url: req.url, auth: req.headers.authorization })
    const a = answer(new URL(req.url, 'http://x'))
    res.writeHead(a.status || 200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(a.body ?? a))
  })
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  process.env.PRO_KAKAO_LOCAL_URL = `http://127.0.0.1:${srv.address().port}`
  return { seen, close: () => { delete process.env.PRO_KAKAO_LOCAL_URL; return new Promise((ok) => srv.close(ok)) } }
}
const doc = (c) => ({ id: c.id, place_name: c.name, category_name: c.cat, road_address_name: c.addr, address_name: '', x: String(c.lon), y: String(c.lat), phone: '02-000-0000', place_url: `http://place.map.kakao.com/${c.id}` })

test('RT-U-01 판단 사례 — 서버는 기준값만 적용한다', () => {
  assert.ok(CASES.length >= 8)
  for (const c of CASES) assert.equal(RT.decideRoute(c.p, RT.ROUTE_DEFAULTS), c.expect, c.name)
  assert.equal(RT.decideRoute({ first: 0.75, pick: 0.2, none: 0.05 }, { ...RT.ROUTE_DEFAULTS, firstMin: 0.8 }), 'pick')
  // the rules the skill ships are the defaults
  const rules = JSON.parse(fs.readFileSync(new URL('../../skills/agenda-reminders/rules.json', import.meta.url), 'utf8'))
  assert.deepEqual(rules.route, RT.ROUTE_DEFAULTS)
  assert.ok(fs.readFileSync(new URL('../../skills/agenda-reminders/prompts/route.md', import.meta.url), 'utf8').includes('1번'))
})

test('RT-U-02 카카오 검색 — 검색어 하나, 키는 머리글에만', async () => {
  const K = await fakeKakao((u) => ({ documents: [doc(C(1, '스타벅스 강남역점')), doc(C(2, '스타벅스 강남대로점')), { id: 'x', place_name: '', x: '1', y: '1' }, { id: 'y', place_name: '좌표 없음', x: 'a', y: 'b' }], meta: { total_count: 2 }, q: u.searchParams.get('query') }))
  try {
    const got = await RT.searchPlaces('강남역 스타벅스', KEY, { size: 5 })
    assert.deepEqual(got.map((c) => c.name), ['스타벅스 강남역점', '스타벅스 강남대로점'])
    assert.deepEqual(Object.keys(got[0]).sort(), ['addr', 'cat', 'id', 'lat', 'lon', 'name'])
    assert.equal(got[0].lat, 37.491)
    const u = new URL(K.seen[0].url, 'http://x')
    assert.equal(u.pathname, '/v2/local/search/keyword.json')
    assert.deepEqual([...u.searchParams.keys()].sort(), ['query', 'size'])
    assert.equal(u.searchParams.get('query'), '강남역 스타벅스')
    assert.equal(K.seen[0].auth, `KakaoAK ${KEY}`)
    assert.ok(!K.seen[0].url.includes(KEY))
  } finally { await K.close() }
  const bad = await fakeKakao(() => ({ status: 401, body: { errorType: 'AccessDeniedError', message: `appKey(${KEY}) does not exist` } }))
  try {
    await assert.rejects(RT.searchPlaces('역삼역', KEY), (e) => e.status === 401 && !String(e.message).includes(KEY))
  } finally { await bad.close() }
})

test('RT-U-03 모델에 보내는 것은 제목 · 검색어 · 후보뿐', () => {
  const s = RT.routeState(plan({ title: '특강 (신청: https://garam-consulting.example/apply)', notes: '비밀 메모', link: 'https://zoom.example/j/9', participants: ['u-secret'] }),
    '가람연수원 (오시는 길: https://evil.example/map)', [C(1, '가람연수원'), C(2, '가람연수원 별관', { cat: '' })])
  assert.match(s, /garam-consulting\.example/)
  assert.doesNotMatch(s, /https?:\/\//)
  assert.doesNotMatch(s, /비밀 메모|u-secret|zoom|37\.49|127\.02/)
  assert.match(s, /1\. 가람연수원 · 음식점 > 카페 · 서울 강남구 강남대로 391/)
  assert.match(s, /2\. 가람연수원 별관 · 서울 강남구/)
  assert.deepEqual(RT.routeOptions().map((o) => o.key), ['first', 'pick', 'none'])
})

test('RT-U-04 첫 글자 확률 → JSON 대체 → 못 받으면 null', async () => {
  const sk = { prompts: { route: '회사가 고친 질문' }, rules: {} }
  const seen = []
  const cands = [C(1, '스타벅스 강남역점')]
  const odds = async (state, question, options) => { seen.push({ question, keys: options.map((o) => o.key) }); return { probabilities: { first: 0.9, pick: 0.08, none: 0.02 }, model: 'm' } }
  const a = await RT.judgeRoute(plan(), '강남역 스타벅스', cands, { skill: sk, odds, weigh: async () => { throw new Error('not asked') } })
  assert.deepEqual([a.by, a.p.first, seen[0].question, seen[0].keys], ['logprob', 0.9, '회사가 고친 질문', ['first', 'pick', 'none']])
  const b = await RT.judgeRoute(plan(), '강남역 스타벅스', cands, { skill: sk, odds: async () => null, weigh: async () => ({ probabilities: { first: 0.1, pick: 0.8, none: 0.1 }, via: 'llm' }) })
  assert.deepEqual([b.by, b.p.pick], ['llm', 0.8])
  assert.equal(await RT.judgeRoute(plan(), 'x', cands, { skill: sk, odds: async () => null, weigh: async () => { throw new Error('down') } }), null)
})

test('RT-U-05 누름의 답 · Home 의 dest', () => {
  const go = { state: 'go', cands: [C(1, '스타벅스 강남역점')] }
  assert.deepEqual(RT.pressOf(go), { state: 'go', dest: { id: '1001', name: '스타벅스 강남역점', addr: '서울 강남구 강남대로 391', lat: 37.491, lon: 127.021 } })
  const pick = RT.pressOf({ state: 'pick', cands: [C(1, 'a'), C(2, 'b'), C(3, 'c'), C(4, 'd')] })
  assert.deepEqual([pick.state, pick.cands.length, pick.cands[0].cat], ['pick', 3, '음식점 > 카페'])
  assert.deepEqual(RT.pressOf({ state: 'search' }), { state: 'search' })
  assert.deepEqual(RT.pressOf(null), { state: 'search' })
  // Home: a clear place found for the words opens at once; my pick for my answer's words; nothing for a plan that asks first
  const judged = { judged: { loc: '강남역 스타벅스', state: 'go' } }
  assert.equal(P.navOf(plan({ placeNav: { ...judged, routes: { '강남역 스타벅스': go } } }), 'u1').dest.name, '스타벅스 강남역점')
  assert.equal(P.navOf(plan({ placeNav: { ...judged, routes: { '강남역 스타벅스': { state: 'pick', cands: [C(1, 'a')] } } } }), 'u1').dest, undefined)
  const hq = plan({ location: '본사 7층 대회의실', placeNav: { judged: { loc: '본사 7층 대회의실', state: 'ask' }, routes: { '본사 7층 대회의실': go },
    people: { u1: { loc: '본사 7층 대회의실', query: '판교 알파돔타워', pick: { q: '판교 알파돔타워', id: '77', name: '알파돔타워', addr: '경기 성남시', lat: 37.39, lon: 127.11 } } } } })
  assert.deepEqual(P.navOf(hq, 'u1'), { state: 'go', query: '판교 알파돔타워', mine: true, dest: { id: '77', name: '알파돔타워', addr: '경기 성남시', lat: 37.39, lon: 127.11 } })
  assert.deepEqual(P.navOf(hq, 'u2'), { state: 'ask', query: '본사 7층 대회의실' })
  // a pick alone keeps the place's own words
  const picked = plan({ placeNav: { ...judged, people: { u1: { loc: '강남역 스타벅스', pick: { q: '강남역 스타벅스', id: '9', name: '스타벅스 역삼점', lat: 37.5, lon: 127.03 } } } } })
  assert.deepEqual([P.navOf(picked, 'u1').query, P.navOf(picked, 'u1').dest.name, P.navOf(picked, 'u2').dest], ['강남역 스타벅스', '스타벅스 역삼점', undefined])
  // the place moved: neither my pick nor the old look-up
  assert.deepEqual(P.navOf({ ...picked, location: '역삼역' }, 'u1'), { state: 'ask', query: '역삼역' })
  assert.equal(P.knownDest({ routes: { 역삼역: go } }, { pick: { q: '강남역' } }, '역삼역').name, '스타벅스 강남역점')
})

test('RT-U-06 routeFor — 끔 · 키 · 앱 · 검색어 · 남의 약속, 앱 키는 티맵 · 카카오내비에만', async () => {
  const sk = { prompts: {}, rules: {} }
  const keys = { kakaoRest: KEY, tmap: TMAP }
  const base = (o = {}) => ({ key: async (w) => keys[w] || null, prefsOf: async () => ({ route: true, routeTold: '2026-12-19T00:00:00Z' }), visible: async () => plan(), lookUp: async () => ({ state: 'go', cands: [C(1, '스타벅스 강남역점')] }), mayLookUp: () => true, ...o })
  const call = (body, o, s = sk) => RT.routeFor({ id: 'u1' }, 'p1', body, { sk: s, deps: base(o) })
  const ok = await call({ query: '강남역 스타벅스', app: 'naver' })
  assert.deepEqual([ok.state, ok.dest.name, 'key' in ok], ['go', '스타벅스 강남역점', false])
  assert.doesNotMatch(JSON.stringify(ok), new RegExp(KEY))
  const tm = await call({ query: '강남역 스타벅스', app: 'tmap' })
  assert.equal(tm.key, TMAP)
  const rej = (body, o, code, status, s) => assert.rejects(call(body, o, s), (e) => e.status === status && (!code || e.code === code))
  await rej({ query: 'a', app: 'kakaonavi' }, {}, 'route_app_off', 409)
  await rej({ query: 'a', app: 'naver' }, { key: async () => null }, 'route_off', 409)
  await rej({ query: 'a', app: 'naver' }, {}, 'route_off', 409, { prompts: {}, rules: { route: { on: false } } })
  await rej({ query: 'a', app: 'naver' }, {}, 'route_off', 409, { prompts: {}, rules: { place: { on: false } } })
  process.env.PRO_AGENDA_ROUTE = '0'
  try { await rej({ query: 'a', app: 'naver' }, {}, 'route_off', 409) } finally { delete process.env.PRO_AGENDA_ROUTE }
  await rej({ query: 'a', app: 'naver' }, { prefsOf: async () => ({ route: false }) }, 'route_mine_off', 409)
  // not told yet: refused before anything goes to Kakao (the notice is the server's to keep too)
  let looked0 = 0
  await rej({ query: '강남역 스타벅스', app: 'naver' }, { prefsOf: async () => ({ route: true, routeTold: null }), lookUp: async () => { looked0++; return {} } }, 'route_untold', 409)
  assert.equal(looked0, 0)
  // only the plan's words, or my saved answer for the place as it is now
  await rej({ query: '아무 데나 찾아 줘', app: 'naver' }, {}, 'not_this_place', 400)
  const answered = plan({ placeNav: { people: { u1: { loc: '강남역 스타벅스', query: '역삼역 스타벅스' } } } })
  assert.equal((await call({ query: '역삼역 스타벅스', app: 'naver' }, { visible: async () => answered })).state, 'go')
  await assert.rejects(RT.routeFor({ id: 'u2' }, 'p1', { query: '역삼역 스타벅스', app: 'naver' }, { sk, deps: base({ visible: async () => answered }) }), (e) => e.code === 'not_this_place')
  // past one person's hourly look-ups: the press searches as before (nothing looked up)
  let looked1 = 0
  assert.deepEqual(await call({ query: '강남역 스타벅스', app: 'naver' }, { mayLookUp: () => false, lookUp: async () => { looked1++; return {} } }), { state: 'search' })
  assert.equal(looked1, 0)
  await rej({ query: 'a', app: 'intent://x' }, {}, 'bad_nav', 400)
  await rej({ query: '', app: 'naver' }, {}, 'bad_place', 400)
  await rej({ query: 'https://evil.example/map', app: 'naver' }, {}, 'bad_place', 400)
  await rej({ query: '가'.repeat(101), app: 'naver' }, {}, 'bad_place', 400)
  await rej({ query: 'a', app: 'naver' }, { visible: async () => null }, null, 404)
  // my pick comes first; a stored look-up is not looked up again
  let looked = 0
  const mine = plan({ placeNav: { people: { u1: { loc: '강남역 스타벅스', pick: { q: '강남역 스타벅스', id: '9', name: '스타벅스 역삼점', lat: 37.5, lon: 127.03 } } }, routes: { '강남역 스타벅스': { state: 'pick', cands: [C(1, 'a')] } } } })
  const m = await call({ query: '강남역 스타벅스', app: 'naver' }, { visible: async () => mine, lookUp: async () => { looked++; return {} } })
  assert.deepEqual([m.state, m.dest.name, m.mine, looked], ['go', '스타벅스 역삼점', true, 0])
  const other = await RT.routeFor({ id: 'u2' }, 'p1', { query: '강남역 스타벅스', app: 'naver' }, { sk, deps: base({ visible: async () => mine, lookUp: async () => { looked++; return {} } }) })
  assert.deepEqual([other.state, other.cands.length, looked], ['pick', 1, 0])
})

test('RT-U-07 routeInfo — 카카오 키가 있어야, 티맵 · 카카오내비는 그 키가 있을 때만', async () => {
  const info = (saved, prefs = {}) => RT.routeInfo(prefs, { keys: async () => Object.fromEntries(['kakaoRest', 'tmap', 'kakaoNative'].map((w) => [w, { saved: saved.includes(w) }])) })
  assert.deepEqual(await info([]), { can: false })
  assert.deepEqual(await info(['tmap', 'kakaoNative']), { can: false })
  assert.deepEqual(await info(['kakaoRest']), { can: true, on: true, told: false, apps: ['naver', 'kakaomap', 'system'] })
  assert.deepEqual(await info(['kakaoRest', 'tmap', 'kakaoNative'], { route: false, routeTold: '2026-12-19T00:00:00Z' }),
    { can: true, on: false, told: true, apps: ['naver', 'kakaomap', 'system', 'tmap', 'kakaonavi'] })
  assert.deepEqual(await RT.routeInfo({}, { rules: { ...RT.ROUTE_DEFAULTS, on: false }, keys: async () => ({ kakaoRest: { saved: true } }) }), { can: false })
})

// a stack of the routes with the given stand-ins (the person signed in)
async function routes(deps, fn) {
  const app = express()
  app.use(express.json())
  app.use('/api', agendaRoutes((req, res, next) => { req.user = { id: '00000000-0000-4000-8000-0000000000c1', email: 'hy@agenda-route.test' }; next() }, deps))
  const srv = http.createServer(app)
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  const call = (method, p, body) => fetch(`http://127.0.0.1:${srv.address().port}/api${p}`, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10_000) })
  try { await fn(call) } finally { await new Promise((ok) => srv.close(ok)) }
}

test('RT-U-08 경로 — 누름 · 설정 · 회사 지도 키(관리자만, 값은 응답에 없음)', async () => {
  const saved = { nav: [], route: [] }
  const vault = { kakaoRest: KEY }
  const keys = {
    mapKeysInfo: async () => Object.fromEntries(['kakaoRest', 'tmap', 'kakaoNative'].map((w) => [w, { saved: !!vault[w], savedAt: vault[w] ? '2026-12-19T00:00:00Z' : null }])),
    saveMapKeys: async (b) => { for (const w of ['kakaoRest', 'tmap', 'kakaoNative']) if (b[w]) vault[w] = b[w]; return keys.mapKeysInfo() },
    removeMapKey: async (w) => { delete vault[w]; return keys.mapKeysInfo() },
  }
  let admin = false
  const deps = {
    isAdmin: async () => admin, saveNav: async (u, nav, { apps }) => { if (!['ask', 'naver', 'kakaomap', 'system'].includes(nav) && !apps.includes(nav)) throw Object.assign(new Error('x'), { status: 400, code: 'bad_nav' }); saved.nav.push(nav) },
    saveRoute: async (u, r) => { saved.route.push(r) }, savePrefs: async () => ({}),
    route: { keys, routeFor: async (u, id, body) => ({ state: 'go', dest: { name: '스타벅스 강남역점', lat: 37.5, lon: 127 }, id, app: body.app }) },
  }
  await routes(deps, async (call) => {
    const r = await (await call('POST', '/agenda/p9/route', { query: '강남역 스타벅스', app: 'naver' })).json()
    assert.deepEqual([r.state, r.id, r.app], ['go', 'p9', 'naver'])
    // the person's 바로 길 안내: on · off, told once
    assert.equal((await call('PUT', '/agenda/prefs', { route: false })).status, 200)
    assert.equal((await call('PUT', '/agenda/prefs', { routeTold: true })).status, 200)
    assert.deepEqual(saved.route, [{ route: false, told: false }, { route: undefined, told: true }])
    assert.equal((await call('PUT', '/agenda/prefs', { route: 'yes' })).status, 400)
    // 티맵 as my app: only where the company has the TMAP key
    assert.equal((await call('PUT', '/agenda/prefs', { nav: 'tmap' })).status, 400)
    // the company's keys: administrators only
    assert.equal((await call('GET', '/agenda/map-keys')).status, 403)
    assert.equal((await call('PUT', '/agenda/map-keys', { tmap: TMAP })).status, 403)
    admin = true
    const put = await call('PUT', '/agenda/map-keys', { tmap: TMAP })
    const body = await put.text()
    assert.equal(put.status, 200)
    assert.ok(!body.includes(TMAP) && !body.includes(KEY), 'no key value in the answer')
    assert.deepEqual(JSON.parse(body).tmap.saved, true)
    const all = await (await call('GET', '/agenda/map-keys')).text()
    assert.ok(!all.includes(TMAP) && !all.includes(KEY))
    const prefs = await (await call('GET', '/agenda/prefs')).text()
    assert.ok(!prefs.includes(TMAP) && !prefs.includes(KEY))
    assert.deepEqual(JSON.parse(prefs).route.apps, ['naver', 'kakaomap', 'system', 'tmap'])
    // …and now 티맵 can be my app
    const tm = await call('PUT', '/agenda/prefs', { nav: 'tmap' }); assert.equal(tm.status, 200, await tm.clone().text())
    assert.deepEqual(saved.nav, ['tmap'])
    assert.equal((await call('DELETE', '/agenda/map-keys/tmap')).status, 200)
    assert.equal(vault.tmap, undefined)
  })
})

test('RT-U-09 키는 오류 · 기록에 없다 — 거절 · 시간 초과', async () => {
  const K = await fakeKakao(() => ({ status: 401, body: { message: `appKey(${KEY}) does not exist` } }))
  try {
    const e = await RT.searchPlaces('역삼역', KEY).catch((x) => x)
    assert.deepEqual([e.status, e.message.includes(KEY)], [401, false])
  } finally { await K.close() }
  // a Kakao that never answers: the search gives up within searchMs, saying so without the key
  const hang = http.createServer(() => {})
  await new Promise((ok) => hang.listen(0, '127.0.0.1', ok))
  process.env.PRO_KAKAO_LOCAL_URL = `http://127.0.0.1:${hang.address().port}`
  try {
    const t = Date.now()
    const e = await RT.searchPlaces('역삼역', KEY, { timeoutMs: 300 }).catch((x) => x)
    assert.deepEqual([e.status, e.message, e.message.includes(KEY)], [504, 'kakao local: timeout', false])
    assert.ok(Date.now() - t < 3000)
  } finally { delete process.env.PRO_KAKAO_LOCAL_URL; hang.closeAllConnections?.(); await new Promise((ok) => hang.close(ok)) }
})

test('RT-U-11 한 사람의 새 찾기는 한 시간에 perHour 번까지(서버 프로세스마다)', () => {
  RT._forgetLooks()
  const rules = { ...RT.ROUTE_DEFAULTS, perHour: 3 }
  const t = Date.parse('2026-12-19T00:00:00Z')
  assert.deepEqual([1, 2, 3, 4].map((i) => RT.mayLookUp('u1', rules, t + i)), [true, true, true, false])
  assert.equal(RT.mayLookUp('u2', rules, t + 5), true)
  assert.equal(RT.mayLookUp('u1', rules, t + 3600_000 + 10), true)
  RT._forgetLooks()
})

test('RT-U-10 한 번의 찾기는 맡은 시간보다 짧게', () => {
  assert.equal(RT.budgetOf(RT.ROUTE_DEFAULTS), 12_000)
  assert.equal(RT.budgetOf({ ...RT.ROUTE_DEFAULTS, waitMs: 60_000 }), 25_000)
  assert.equal(RT.budgetOf({ ...RT.ROUTE_DEFAULTS, claimSec: 1 }), 1000)
  assert.ok(RT.budgetOf(RT.ROUTE_DEFAULTS) < RT.ROUTE_DEFAULTS.claimSec * 1000)
})
