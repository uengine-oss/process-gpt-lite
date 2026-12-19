// 바로 길 안내 — 실제 DB 위에서(개발 DB :54322), 카카오 로컬은 이 시험의 가짜 서버, 판단은 이 시험이 대본으로 대신 답한다. 회사는 이 시험만의 것
// (agenda-route-it), 사람은 무작위 id(로그인 계정 아님), 끝나면 지운다. 스펙 openspec/changes/android-nav-direct-route specs/context-app-links.
//   RT-I-01 두 서버가 같은 약속 · 같은 검색어를 동시에 누르면 카카오 검색 한 번 · 판단 한 번 — 둘 다 같은 답, 결과는 약속에(place_nav.routes)
//   RT-I-02 맡은 지 claimSec 안이면 기다려 그 결과를 받고, 결과가 늦으면 검색 열기, claimSec 이 지난 맡음은 이어받는다
//   RT-I-03 고른 곳은 나에게만 · 그 장소 글에만: 내 다음 누름은 바로, 남은 여전히 고르기, 장소가 바뀌면 쓰지 않음, 같은 답을 다시 해도 남는다,
//           후보에 없는 id 는 400 · 판단 · 남의 답 · 검색 결과가 서로 지우지 않는다 · 새 답의 찾기가 옛 답의 찾기를 밀어냄 · 약속과 상관없는 글은 400
//   RT-I-04 카카오가 거절 · 시간 초과면 검색 열기(저장 안 함) — 경고에도 응답에도 키가 없다, 후보가 없으면 검색 열기(저장)
//   RT-I-05 회사 지도 키는 보관함에(회사 몫) — 저장 · 상태 · 지우기, 데이터베이스에 평문이 없고, 응답에는 값이 없으며, 앱 키는 티맵 누름에만
//   RT-I-06 알림을 보기 전에는 서버가 거절(카카오에 묻지 않음) · 내 바로 길 안내 설정(끔 · 알림 본 때)은 길 안내 앱 · 약속 알림 설정을 지우지 않는다
// Run: node --test --test-concurrency=1 test/agenda-route.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'

const TENANT = 'agenda-route-it'
process.env.PRO_TENANT_ID = TENANT
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_BACKGROUND = '0'
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_JUDGE_URL = ''

const { q, pool } = await import('../lib/supa.js')
const up = await q(`select 1 from information_schema.columns where table_name='pro_agenda_items' and column_name='place_nav'`).then((r) => r.length > 0, () => false)
const S = await import('../lib/agenda/store.js')
const P = await import('../lib/agenda/place.js')
const RT = await import('../lib/agenda/route.js')
const MK = await import('../lib/mapKeys.js')
const { companySubject } = await import('../lib/googleClient.js')
const { agendaRoutes } = await import('../routes/agenda.js')
const express = (await import('express')).default

const id = () => crypto.randomUUID()
const HY = { id: id(), email: 'hy@agenda-route.test', name: '정하윤' }
const SY = { id: id(), email: 'sy@agenda-route.test', name: '김서연' }
const DY = { id: id(), email: 'dy@agenda-route.test', name: '박도윤' }
const KEY = `kakao-rest-it-${crypto.randomBytes(6).toString('hex')}`
const TMAP = `tmap-app-it-${crypto.randomBytes(6).toString('hex')}`
const sk = { prompts: {}, rules: {} }
const soon = () => new Date(Date.now() + 3 * 864e5)

async function clean({ told = true } = {}) {
  await q('delete from pro_agenda_items where tenant_id=$1', [TENANT])
  await q('delete from chat_rooms where tenant_id=$1', [TENANT])
  await q('delete from pro_profile where user_id = any($1::uuid[])', [[HY.id, SY.id, DY.id]])
  RT._forgetLooks()
  // (everyone has seen the notice once — RT-I-06 sees what happens before it)
  if (told) for (const u of [HY, SY, DY]) await S.saveRoute(u, { told: true })
}
async function cleanVault() {
  const sub = companySubject(TENANT)
  await q('delete from pro_vault_items where user_id=$1', [sub]).catch(() => {})
  await q('delete from pro_vault_audit where user_id=$1', [sub]).catch(() => {})
  await q('delete from pro_vault_keys where user_id=$1', [sub]).catch(() => {})
  MK._forgetMapKeys()
}
if (up) await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
after(async () => {
  if (up) { await clean().catch(() => {}); await cleanVault(); await q('delete from tenants where id=$1', [TENANT]).catch(() => {}) }
  await pool.end().catch(() => {})
})

async function plan({ people = [HY, SY], title = '시니어그룹 모임', location = '강남역 스타벅스' } = {}) {
  const rid = id()
  await q('insert into chat_rooms (id, participants, message, name, tenant_id, context) values ($1,$2,$3,$4,$5,$6)',
    [rid, JSON.stringify(people.map((u) => ({ id: u.id, email: u.email, username: u.name, is_agent: false }))), { msg: 'NEW', type: 'text', createdAt: new Date().toISOString() }, '시니어그룹', TENANT, {}])
  const [r] = await q(`insert into pro_agenda_items (tenant_id, source_kind, room_id, message_ids, title, starts_at, tz, location, audience, participants)
                       values ($1,'room',$2,$3,$4,$5,'Asia/Seoul',$6,'room',$7) returning *, to_char(all_day_date, 'YYYY-MM-DD') as all_day`,
  [TENANT, rid, [`m-${id()}`], title, soon(), location, people.map((u) => u.id)])
  return S.itemOf(r)
}
const fresh = async (itemId) => S.itemOf((await q(`select *, to_char(all_day_date, 'YYYY-MM-DD') as all_day from pro_agenda_items where id=$1`, [itemId]))[0])
const C = (i, name) => ({ id: String(2000 + i), name, addr: `서울 강남구 강남대로 ${390 + i}`, cat: '음식점 > 카페', lat: 37.49 + i / 1000, lon: 127.02 + i / 1000 })
// the scripted search and judgment, counted (slow: how long each takes)
function stand({ cands = [C(1, '스타벅스 강남역점'), C(2, '스타벅스 강남대로점'), C(3, '스타벅스 역삼역점'), C(4, '스타벅스 신논현역점')], p = { first: 0.9, pick: 0.08, none: 0.02 }, slow = 0 } = {}) {
  const n = { search: 0, judge: 0 }
  return {
    n,
    search: async (words, key) => { n.search++; assert.equal(key, KEY); await new Promise((r) => setTimeout(r, slow)); return cands },
    odds: async (state, question, options) => { n.judge++; assert.deepEqual(options.map((o) => o.key), ['first', 'pick', 'none']); return p ? { probabilities: p, model: 'scripted' } : null },
    weigh: async () => { throw new Error('no JSON answer either') },
  }
}
const deps = (st, o = {}) => ({ key: async (w) => ({ kakaoRest: KEY, tmap: TMAP })[w] || null, search: st.search, odds: st.odds, weigh: st.weigh, pollMs: 100, ...o })
const press = (who, it, body, st, o) => RT.routeFor(who, it.id, { query: it.location, app: 'naver', ...body }, { sk, deps: deps(st, o) })

test('RT-I-01 두 서버가 같은 검색어를 동시에 — 검색 · 판단은 한 번', { skip: !up && 'no database (or sql/088 not run)' }, async () => {
  await clean()
  const it = await plan()
  const st = stand({ slow: 300 })
  const [a, b] = await Promise.all([press(HY, it, {}, st), press(SY, it, {}, st)])
  assert.deepEqual([st.n.search, st.n.judge], [1, 1])
  assert.deepEqual([a.state, b.state, a.dest.name, b.dest.name], ['go', 'go', '스타벅스 강남역점', '스타벅스 강남역점'])
  const pn = (await fresh(it.id)).placeNav
  assert.equal(pn.routes['강남역 스타벅스'].state, 'go')
  assert.equal(pn.routes['강남역 스타벅스'].by, 'logprob')
  assert.deepEqual(pn.routing, {})
  // the next press of anyone: from the row, nothing asked again — and Home shows the place (dest) once the place itself is judged clear
  await press(DY, it, {}, st).catch(() => {})
  await press(HY, it, {}, st)
  assert.deepEqual([st.n.search, st.n.judge], [1, 1])
  await q(`update pro_agenda_items set place_nav = place_nav || jsonb_build_object('judged', jsonb_build_object('loc', location, 'state', 'go')) where id=$1`, [it.id])
  assert.equal(P.navOf(await fresh(it.id), SY.id).dest.name, '스타벅스 강남역점')
})

test('RT-I-02 맡은 서버를 기다리고, 오래된 맡음은 이어받는다', { skip: !up && 'no database' }, async () => {
  await clean()
  const it = await plan({ location: '역삼역 2번 출구' })
  const words = '역삼역 2번 출구'
  // another server took it just now and answers a moment later
  await q(`update pro_agenda_items set place_nav = jsonb_build_object('routing', jsonb_build_object($2::text, now()::text)) where id=$1`, [it.id, words])
  const st = stand()
  setTimeout(() => q(`update pro_agenda_items set place_nav = place_nav || jsonb_build_object('routes', jsonb_build_object($2::text, $3::jsonb)) where id=$1`,
    [it.id, words, JSON.stringify({ state: 'pick', cands: [C(1, '역삼역 2번출구'), C(2, '역삼역')] })]), 400)
  const r = await press(HY, it, {}, st)
  assert.deepEqual([r.state, r.cands.length, st.n.search], ['pick', 2, 0])
  // …a server that never answers: the press does not wait past waitMs — it searches
  const it2 = await plan({ location: '선릉역' })
  await q(`update pro_agenda_items set place_nav = jsonb_build_object('routing', jsonb_build_object('선릉역', now()::text)) where id=$1`, [it2.id])
  const t = Date.now()
  const r2 = await RT.routeFor(HY, it2.id, { query: '선릉역', app: 'naver' }, { sk: { prompts: {}, rules: { route: { waitMs: 800 } } }, deps: deps(st) })
  assert.deepEqual([r2.state, st.n.search], ['search', 0])
  assert.ok(Date.now() - t < 3000)
  // a claim older than claimSec: taken over
  await q(`update pro_agenda_items set place_nav = jsonb_build_object('routing', jsonb_build_object('선릉역', (now() - interval '5 minutes')::text)) where id=$1`, [it2.id])
  const r3 = await RT.routeFor(HY, it2.id, { query: '선릉역', app: 'naver' }, { sk, deps: deps(st) })
  assert.deepEqual([r3.state, st.n.search], ['go', 1])
})

test('RT-I-03 고른 곳은 나에게만 · 그 장소 글에만', { skip: !up && 'no database' }, async () => {
  await clean()
  const it = await plan({ location: '스타벅스' })
  const st = stand({ p: { first: 0.2, pick: 0.75, none: 0.05 } })
  const r = await press(HY, it, {}, st)
  assert.deepEqual([r.state, r.cands.map((c) => c.name)], ['pick', ['스타벅스 강남역점', '스타벅스 강남대로점', '스타벅스 역삼역점']])
  // a place not among those found: 400
  await assert.rejects(P.answerPlace(HY, it.id, { pick: '9999', query: '스타벅스' }), (e) => e.status === 400 && e.code === 'bad_pick')
  const a = await P.answerPlace(HY, it.id, { pick: '2003', query: '스타벅스' })
  assert.deepEqual([a.nav.state, a.nav.query, a.nav.dest.name], ['go', '스타벅스', '스타벅스 역삼역점'])
  // the place and its coordinates are the server's (from the look-up), not the page's
  const mine = (await fresh(it.id)).placeNav.people[HY.id]
  assert.deepEqual([mine.pick.q, mine.pick.lat, mine.pick.lon, 'query' in mine], ['스타벅스', 37.493, 127.023, false])
  // my next press opens it; 김서연 still picks
  const again = await press(HY, await fresh(it.id), {}, st)
  assert.deepEqual([again.state, again.dest.name, again.mine], ['go', '스타벅스 역삼역점', true])
  assert.equal((await press(SY, await fresh(it.id), {}, st)).state, 'pick')
  assert.equal(st.n.search, 1)
  // a judgment written after my pick does not take it away, nor my pick the look-up
  await q(`update pro_agenda_items set place_nav = (coalesce(place_nav, '{}'::jsonb) - 'judging') || jsonb_build_object('judged', jsonb_build_object('loc', '스타벅스', 'state', 'go')) where id=$1`, [it.id])
  const pn = (await fresh(it.id)).placeNav
  assert.deepEqual([!!pn.people[HY.id].pick, pn.routes['스타벅스'].state, pn.judged.state], [true, 'pick', 'go'])
  // the place moved: my pick is not used
  await q('update pro_agenda_items set location=$2 where id=$1', [it.id, '스타벅스 선릉점'])
  assert.equal(P.navOf(await fresh(it.id), HY.id).dest, undefined)
  // an answer of words (「어디로 안내할까요?」) then a pick for them; answering the same words again keeps the pick
  const hq = await plan({ location: '본사 7층 대회의실' })
  await P.answerPlace(HY, hq.id, { query: '판교 알파돔타워' })
  const st2 = stand({ cands: [C(7, '알파돔타워'), C(8, '알파돔시티')], p: { first: 0.3, pick: 0.6, none: 0.1 } })
  const r2 = await press(HY, await fresh(hq.id), { query: '판교 알파돔타워' }, st2)
  assert.equal(r2.state, 'pick')
  await P.answerPlace(HY, hq.id, { pick: '2007', query: '판교 알파돔타워' })
  await P.answerPlace(HY, hq.id, { query: '판교 알파돔타워' })
  assert.deepEqual(P.navOf(await fresh(hq.id), HY.id), { state: 'go', query: '판교 알파돔타워', mine: true, dest: { id: '2007', name: '알파돔타워', addr: '서울 강남구 강남대로 397', lat: 37.497, lon: 127.027 } })
  // a new answer of other words: its look-up replaces the old answer's (the look-ups kept are of words still in use)
  await P.answerPlace(HY, hq.id, { query: '판교역' })
  const st3 = stand({ cands: [C(9, '판교역')], p: { first: 0.95, pick: 0.04, none: 0.01 } })
  assert.equal((await press(HY, await fresh(hq.id), { query: '판교역' }, st3)).state, 'go')
  assert.deepEqual(Object.keys((await fresh(hq.id)).placeNav.routes).sort(), ['판교역'])
  // words that are neither the place's nor my answer: 400, nothing looked up
  await assert.rejects(press(HY, await fresh(hq.id), { query: '아무 데나' }, st3), (e) => e.code === 'not_this_place')
  // another person's plan: 404
  await assert.rejects(press(DY, it, {}, st), (e) => e.status === 404)
})

test('RT-I-04 카카오가 거절 · 시간 초과면 검색 열기 — 키는 어디에도 없다', { skip: !up && 'no database' }, async () => {
  await clean()
  const warned = []
  const real = console.warn
  console.warn = (...a) => warned.push(a.join(' '))
  const K = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x')
    if (u.searchParams.get('query') === '느린 곳') return // never answers
    if (u.searchParams.get('query') === '없는 곳') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ documents: [], meta: { total_count: 0 } })) }
    res.writeHead(401, { 'content-type': 'application/json' }); res.end(JSON.stringify({ errorType: 'AccessDeniedError', message: `appKey(${req.headers.authorization}) does not exist` }))
  })
  await new Promise((ok) => K.listen(0, '127.0.0.1', ok))
  process.env.PRO_KAKAO_LOCAL_URL = `http://127.0.0.1:${K.address().port}`
  try {
    const st = stand()
    const d = { key: async (w) => ({ kakaoRest: KEY })[w] || null, odds: st.odds, weigh: st.weigh }
    for (const [loc, rules] of [['거절되는 곳', {}], ['느린 곳', { route: { searchMs: 300 } }]]) {
      const it = await plan({ location: loc })
      const r = await RT.routeFor(HY, it.id, { query: loc, app: 'naver' }, { sk: { prompts: {}, rules }, deps: d })
      assert.deepEqual(r, { state: 'search' }, loc)
      const pn = (await fresh(it.id)).placeNav
      assert.equal(pn.routes?.[loc], undefined, `${loc}: nothing kept — the next press tries again`)
      assert.equal(pn.routing?.[loc], undefined, `${loc}: the claim let go`)
    }
    const none = await plan({ location: '없는 곳' })
    assert.deepEqual(await RT.routeFor(HY, none.id, { query: '없는 곳', app: 'naver' }, { sk, deps: d }), { state: 'search' })
    assert.equal((await fresh(none.id)).placeNav.routes['없는 곳'].n, 0)
    assert.ok(warned.length >= 1)
    assert.ok(warned.every((w) => !w.includes(KEY)), 'no key in a warning')
  } finally { console.warn = real; delete process.env.PRO_KAKAO_LOCAL_URL; K.closeAllConnections?.(); await new Promise((ok) => K.close(ok)) }
})

// a stack of the real routes for one signed-in person (the company's keys are the real vault's)
async function routes(who, admin, fn) {
  const app = express()
  app.use(express.json())
  app.use('/api', agendaRoutes((req, res, next) => { req.user = { id: who.id, email: who.email }; next() }, { isAdmin: async () => admin }))
  const srv = http.createServer(app)
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  const call = async (method, p, body) => {
    const r = await fetch(`http://127.0.0.1:${srv.address().port}/api${p}`, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000) })
    return { status: r.status, text: await r.text() }
  }
  try { await fn(call) } finally { await new Promise((ok) => srv.close(ok)) }
}

test('RT-I-05 회사 지도 키 — 보관함, 값은 응답에 없고 앱 키는 티맵 누름에만', { skip: !up && 'no database' }, async () => {
  await clean()
  await cleanVault()
  // a fake Kakao that answers only this company's key
  const seen = []
  const K = http.createServer((req, res) => {
    seen.push(req.headers.authorization)
    const ok = req.headers.authorization === `KakaoAK ${KEY}`
    res.writeHead(ok ? 200 : 401, { 'content-type': 'application/json' })
    res.end(JSON.stringify(ok ? { documents: [{ id: '3001', place_name: '스타벅스 강남역점', category_name: '카페', road_address_name: '서울 강남구 강남대로 390', x: '127.0276', y: '37.4979' }] } : { message: 'no' }))
  })
  await new Promise((ok) => K.listen(0, '127.0.0.1', ok))
  process.env.PRO_KAKAO_LOCAL_URL = `http://127.0.0.1:${K.address().port}`
  try {
    const it = await plan({ people: [HY, SY] })
    await routes(SY, false, async (call) => {
      assert.equal((await call('PUT', '/agenda/map-keys', { kakaoRest: KEY })).status, 403)
      // no key yet: 바로 길 안내 is not there
      const r = await call('POST', `/agenda/${it.id}/route`, { query: '강남역 스타벅스', app: 'naver' })
      assert.deepEqual([r.status, JSON.parse(r.text).code], [409, 'route_off'])
    })
    await routes(HY, true, async (call) => {
      assert.equal((await call('PUT', '/agenda/map-keys', { kakaoRest: 'has space in it' })).status, 400)
      const put = await call('PUT', '/agenda/map-keys', { kakaoRest: KEY, tmap: TMAP })
      assert.equal(put.status, 200)
      assert.ok(!put.text.includes(KEY) && !put.text.includes(TMAP))
      assert.deepEqual(Object.entries(JSON.parse(put.text)).map(([k, v]) => [k, v.saved]), [['kakaoRest', true], ['tmap', true], ['kakaoNative', false]])
    })
    // in the database: no plaintext
    const rows = await q('select site, label, secret from pro_vault_items where user_id=$1', [companySubject(TENANT)])
    assert.deepEqual(rows.map((r) => r.site).sort(), ['map-kakao-rest', 'map-tmap'])
    assert.ok(rows.every((r) => !r.secret.includes(KEY) && !r.secret.includes(TMAP)))
    await routes(SY, false, async (call) => {
      const home = await call('GET', '/agenda')
      assert.ok(!home.text.includes(KEY) && !home.text.includes(TMAP))
      assert.deepEqual(JSON.parse(home.text).prefs.route, { can: true, on: true, told: true, apps: ['naver', 'kakaomap', 'system', 'tmap'] })
      const nv = await call('POST', `/agenda/${it.id}/route`, { query: '강남역 스타벅스', app: 'naver' })
      assert.equal(nv.status, 200, nv.text)
      assert.ok(!nv.text.includes(KEY) && !nv.text.includes(TMAP))
      // (no model here — this stack's gateway does not answer: no judgment, so the person picks; never a guess)
      assert.deepEqual([JSON.parse(nv.text).state, JSON.parse(nv.text).cands[0].name], ['pick', '스타벅스 강남역점'])
      const tm = await call('POST', `/agenda/${it.id}/route`, { query: '강남역 스타벅스', app: 'tmap' })
      assert.equal(JSON.parse(tm.text).key, TMAP)
      assert.ok(!tm.text.includes(KEY))
      const kn = await call('POST', `/agenda/${it.id}/route`, { query: '강남역 스타벅스', app: 'kakaonavi' })
      assert.deepEqual([kn.status, JSON.parse(kn.text).code], [409, 'route_app_off'])
    })
    assert.ok(seen.length >= 1 && seen.every((h) => h === `KakaoAK ${KEY}`))
    await routes(HY, true, async (call) => {
      const del = await call('DELETE', '/agenda/map-keys/tmap')
      assert.equal(JSON.parse(del.text).tmap.saved, false)
      assert.equal((await call('DELETE', '/agenda/map-keys/evil')).status, 400)
    })
    assert.equal(await MK.mapKey('tmap', TENANT), null)
  } finally { delete process.env.PRO_KAKAO_LOCAL_URL; await new Promise((ok) => K.close(ok)) }
})

test('RT-I-06 내 바로 길 안내 설정은 길 안내 앱 · 약속 알림 설정을 지우지 않는다', { skip: !up && 'no database' }, async () => {
  await clean({ told: false })
  // not told yet: refused on the server, before Kakao
  const first = await plan()
  await assert.rejects(RT.routeFor(HY, first.id, { query: '강남역 스타벅스', app: 'naver' }, { sk, deps: { key: async () => KEY, lookUp: async () => { throw new Error('asked Kakao') } } }), (e) => e.code === 'route_untold')
  await S.saveNav(HY, 'kakaomap')
  await S.savePrefs(HY, { leadMin: 30 })
  await S.saveRoute(HY, { told: true })
  await S.saveRoute(HY, { route: false })
  const p = await S.prefsOf(HY.id)
  assert.deepEqual([p.nav, p.leadMin, p.route, !!p.routeTold], ['kakaomap', 30, false, true])
  await S.savePrefs(HY, { leadMin: 60 })
  const p2 = await S.prefsOf(HY.id)
  assert.deepEqual([p2.route, !!p2.routeTold, p2.leadMin], [false, true, 60])
  // off: my press is refused, the company's key stays
  const it = await plan()
  await assert.rejects(RT.routeFor(HY, it.id, { query: '강남역 스타벅스', app: 'naver' }, { sk, deps: { key: async () => KEY } }), (e) => e.code === 'route_mine_off')
})
