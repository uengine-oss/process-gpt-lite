// 길 안내 — 장소 판단의 규칙 · 모델에 보내는 것 · 검색어 · 단추 · 설정 경로(모델 · DB 없음). 스펙 openspec/changes/android-context-app-links
// specs/context-app-links(병합 뒤 openspec/specs/context-app-links). 사람 · 곳은 지어낸 것.
//   PL-U-01 판단 사례(test/agenda-place-cases.json) — 서버는 기준값만: 찾아 갈 곳 ≥ goMin → go, 가는 곳 없음 ≥ noneMin → none, 그 밖 ask
//   PL-U-02 모델에 보내는 것은 셋뿐 — 제목 · 장소 글(글 속 주소는 도메인만) · 참여 주소의 유무(주소 자체 · 메모 · 참여자 · 좌표 없음)
//   PL-U-03 첫 글자 확률 → JSON 대체 → 못 받으면 null(셋 다 같은 보기 · 같은 질문, 회사 스킬의 질문을 씀)
//   PL-U-04 지도 앱에 건네는 검색어 — 주소 빼고 · 한 줄 · 100자
//   PL-U-05 단추(navOf) — 판단 · 내 답 · 장소 글이 바뀐 판단과 답은 쓰지 않음 · 다른 사람의 답은 내게 보이지 않음 · 끄면 없음
//   PL-U-06 판단할 약속(owed) — 이 장소 글을 이미 판단함 · 다른 서버가 맡은 지 2분 안 · 세 번 실패 · 다시 물을 때 전이면 판단하지 않음
//   PL-U-07 SQL 088 전 — 열 없음(42703 place_nav)만 알아보고 한 번만 말한다, 다른 오류 · 다른 열은 그대로
//   PL-U-08 설정 경로 — 길 안내 앱만 보내면 약속 알림 설정 저장을 부르지 않음 · 정해진 값만(400) · 끄면 409 · 끔이 SQL 전보다 먼저
//   PL-U-10 한 번의 판단은 맡은 시간(claimMin)보다 10초 짧게 끝난다 — 늦은 답은 받지 못한 것
//   PL-U-11 프로세스마다 rules.judges 개까지만 — 남은 약속은 줄 세우지 않고 다음 Home 에서, 판단 중인 약속은 두 번 넣지 않는다
//   PL-U-09 답 경로 — POST /agenda/:id/place 가 답 함수의 400 · 404 · 409 · 503 을 그대로 돌려준다
// Run: node --test test/agenda-place.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'

process.env.PRO_TENANT_ID = 'agenda-place-unit'
process.env.PRO_BACKGROUND = '0'
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'
const P = await import('../lib/agenda/place.js')
const { agendaRoutes } = await import('../routes/agenda.js')
const express = (await import('express')).default
const { pool } = await import('../lib/supa.js')
after(() => pool.end().catch(() => {}))

const CASES = JSON.parse(fs.readFileSync(new URL('./agenda-place-cases.json', import.meta.url), 'utf8'))
const plan = (o = {}) => ({ id: 'p1', title: '시니어그룹 모임', location: '강남역 스타벅스', link: '', notes: '', participants: ['u1', 'u2'], dismissedBy: [], placeNav: {}, ...o })

test('PL-U-01 판단 사례 — 서버는 기준값만 적용한다', () => {
  assert.ok(CASES.length >= 8)
  for (const c of CASES) assert.equal(P.decidePlace(c.p, P.PLACE_DEFAULTS), c.expect, c.name)
  // the company's rules move the thresholds
  assert.equal(P.decidePlace({ go: 0.65, none: 0, unclear: 0.35 }, { ...P.PLACE_DEFAULTS, goMin: 0.7 }), 'ask')
  assert.equal(P.decidePlace(null), 'ask')
})

test('PL-U-02 모델에 보내는 것은 제목 · 장소 글 · 참여 주소의 유무뿐', () => {
  const s = P.placeState(plan({ title: '특강 (신청: https://garam-consulting.example/apply)', location: '가람연수원 (오시는 길: https://evil.example/map)',
    link: 'https://zoom.example/j/9', notes: '회비 3만 원 · 비밀 메모', participants: ['u1'], lat: 37.5 }))
  assert.match(s, /garam-consulting\.example/)
  assert.doesNotMatch(s, /https?:\/\//)
  assert.doesNotMatch(s, /\/apply|\/map|zoom\.example/)
  assert.doesNotMatch(s, /비밀 메모|u1|37\.5/)
  assert.match(s, /온라인 참여 주소가 있음/)
  assert.match(P.placeState(plan()), /온라인 참여 주소 없음/)
  assert.deepEqual(P.placeOptions().map((o) => o.key), ['go', 'none', 'unclear'])
})

test('PL-U-03 첫 글자 확률 → JSON 대체 → 못 받으면 null', async () => {
  const sk = { prompts: { place: '회사가 고친 질문' }, rules: {} }
  const seen = []
  const odds = async (state, question, options) => { seen.push({ question, keys: options.map((o) => o.key) }); return { probabilities: { go: 0.9, none: 0.05, unclear: 0.05 }, model: 'm' } }
  const a = await P.judgePlace(plan(), { skill: sk, odds, weigh: async () => { throw new Error('not asked') } })
  assert.deepEqual([a.by, a.p.go, seen[0].question, seen[0].keys], ['logprob', 0.9, '회사가 고친 질문', ['go', 'none', 'unclear']])
  const b = await P.judgePlace(plan(), { skill: sk, odds: async () => null, weigh: async () => ({ probabilities: { go: 0.1, none: 0.8, unclear: 0.1 }, model: 'j', via: 'llm' }) })
  assert.deepEqual([b.by, b.p.none], ['llm', 0.8])
  const c = await P.judgePlace(plan(), { skill: sk, odds: async () => null, weigh: async () => { throw new Error('down') } })
  assert.equal(c, null)
})

test('PL-U-04 검색어 — 주소 빼고 · 한 줄 · 100자', () => {
  assert.equal(P.searchWords('가람연수원 대강당\n(오시는 길: https://evil.example/map)'), '가람연수원 대강당 (오시는 길: )')
  assert.equal(P.searchWords('https://zoom.example/j/1'), '')
  assert.equal(P.searchWords('가'.repeat(150)).length, 100)
})

test('PL-U-05 단추 — 판단 · 내 답 · 장소가 바뀌면 옛 판단과 답은 쓰지 않는다', () => {
  // not judged yet: ask, the place's words filled in
  assert.deepEqual(P.navOf(plan(), 'u1'), { state: 'ask', query: '강남역 스타벅스' })
  const judged = (state, loc = '강남역 스타벅스') => ({ judged: { loc, state } })
  assert.deepEqual(P.navOf(plan({ placeNav: judged('go') }), 'u1'), { state: 'go', query: '강남역 스타벅스' })
  assert.equal(P.navOf(plan({ placeNav: judged('none') }), 'u1'), null)
  assert.deepEqual(P.navOf(plan({ placeNav: judged('ask') }), 'u1'), { state: 'ask', query: '강남역 스타벅스' })
  // a judgment of other words (the place moved): not used
  assert.deepEqual(P.navOf(plan({ location: '역삼역', placeNav: judged('none', '강남역 스타벅스') }), 'u1'), { state: 'ask', query: '역삼역' })
  // my answer, for these words: opens at once; someone else's answer is not mine
  const people = { u1: { loc: '본사 7층 대회의실', query: '판교 알파돔타워' } }
  const hq = plan({ location: '본사 7층 대회의실', placeNav: { judged: { loc: '본사 7층 대회의실', state: 'ask' }, people } })
  assert.deepEqual(P.navOf(hq, 'u1'), { state: 'go', query: '판교 알파돔타워', mine: true })
  assert.deepEqual(P.navOf(hq, 'u2'), { state: 'ask', query: '본사 7층 대회의실' })
  assert.doesNotMatch(JSON.stringify(P.navOf(hq, 'u2')), /알파돔/)
  // my answer for words the place no longer has: asked again
  assert.deepEqual(P.navOf({ ...hq, location: '본사 3층 소회의실' }, 'u1'), { state: 'ask', query: '본사 3층 소회의실' })
  // 「안내할 곳 없어요」: no button for me, still for the others
  const none = plan({ location: '3층 회의실', placeNav: { people: { u1: { loc: '3층 회의실', none: true } } } })
  assert.equal(P.navOf(none, 'u1'), null)
  assert.ok(P.navOf(none, 'u2'))
  // no place, or a place that is only an address: no button; turned off: none at all
  assert.equal(P.navOf(plan({ location: '' }), 'u1'), null)
  assert.equal(P.navOf(plan({ location: 'https://zoom.example/j/1' }), 'u1'), null)
  assert.equal(P.navOf(plan(), 'u1', { ...P.PLACE_DEFAULTS, on: false }), null)
  process.env.PRO_AGENDA_PLACE = '0'
  try { assert.equal(P.navOf(plan(), 'u1'), null) } finally { delete process.env.PRO_AGENDA_PLACE }
})

test('PL-U-06 판단할 약속 — 한 번 판단한 장소 · 다른 서버가 맡은 것 · 다 실패한 것은 다시 묻지 않는다', () => {
  const now = new Date('2026-12-17T05:00:00Z')
  const ago = (min) => new Date(now.getTime() - min * 60_000).toISOString()
  assert.equal(P.owed(plan(), P.PLACE_DEFAULTS, now), true)
  assert.equal(P.owed(plan({ placeNav: { judged: { loc: '강남역 스타벅스', state: 'go' } } }), P.PLACE_DEFAULTS, now), false)
  assert.equal(P.owed(plan({ placeNav: { judged: { loc: '역삼역', state: 'go' } } }), P.PLACE_DEFAULTS, now), true)
  assert.equal(P.owed(plan({ placeNav: { judging: ago(1) } }), P.PLACE_DEFAULTS, now), false)
  assert.equal(P.owed(plan({ placeNav: { judging: ago(3) } }), P.PLACE_DEFAULTS, now), true)
  assert.equal(P.owed(plan({ placeNav: { retry: { loc: '강남역 스타벅스', tries: 3, next: ago(30) } } }), P.PLACE_DEFAULTS, now), false)
  assert.equal(P.owed(plan({ placeNav: { retry: { loc: '강남역 스타벅스', tries: 1, next: new Date(now.getTime() + 60_000).toISOString() } } }), P.PLACE_DEFAULTS, now), false)
  assert.equal(P.owed(plan({ placeNav: { retry: { loc: '강남역 스타벅스', tries: 1, next: ago(1) } } }), P.PLACE_DEFAULTS, now), true)
  assert.equal(P.owed(plan({ location: '' }), P.PLACE_DEFAULTS, now), false)
})

test('PL-U-07 SQL 088 전 — 열 없음(place_nav)만 알아보고 한 번만 말한다', () => {
  P._forgetPlaceMissing()
  const warned = []
  const real = console.warn
  console.warn = (...a) => warned.push(a.join(' '))
  try {
    assert.equal(P.placeMissing({ code: '42703', message: 'column "place_nav" does not exist' }), true)
    assert.equal(P.placeMissing({ code: '42703', message: 'column i.place_nav does not exist' }), true)
    assert.equal(P.placeAbsent(), true)
    assert.equal(P.placeMissing({ code: '42703', message: 'column "plcae" does not exist' }), false)
    assert.equal(P.placeMissing({ code: '42P01', message: 'relation "pro_agenda_items" does not exist' }), false)
    assert.equal(P.placeMissing(new Error('timeout')), false)
    assert.equal(warned.filter((w) => w.includes('088_agenda_place.sql')).length, 1)
  } finally { console.warn = real; P._forgetPlaceMissing() }
})

// a stack of the routes with the given stand-ins (the person signed in)
async function routes(deps, fn) {
  const app = express()
  app.use(express.json())
  app.use('/api', agendaRoutes((req, res, next) => { req.user = { id: '00000000-0000-4000-8000-0000000000b1', email: 'hy@agenda-place.test' }; next() }, deps))
  const srv = http.createServer(app)
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  const call = (method, p, body) => fetch(`http://127.0.0.1:${srv.address().port}/api${p}`, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10_000) })
  try { await fn(call) } finally { await new Promise((ok) => srv.close(ok)) }
}

test('PL-U-08 설정 경로 — 길 안내 앱만 보내면 약속 알림 설정은 건드리지 않는다', async () => {
  const saved = { prefs: 0, nav: [] }
  const deps = { savePrefs: async () => { saved.prefs++; return {} }, saveNav: async (u, nav) => { saved.nav.push(nav); return nav } }
  await routes(deps, async (call) => {
    assert.equal((await call('PUT', '/agenda/prefs', { nav: 'kakaomap' })).status, 200)
    assert.deepEqual([saved.prefs, saved.nav], [0, ['kakaomap']])
    const bad = await call('PUT', '/agenda/prefs', { nav: 'tmap' })
    assert.deepEqual([bad.status, (await bad.json()).code], [400, 'bad_nav'])
    assert.equal((await call('PUT', '/agenda/prefs', { leadMin: 30 })).status, 200)
    assert.deepEqual([saved.prefs, saved.nav.length], [1, 1])
    process.env.PRO_AGENDA_PLACE = '0'
    try {
      const off = await call('PUT', '/agenda/prefs', { nav: 'naver' })
      assert.deepEqual([off.status, (await off.json()).code], [409, 'place_disabled'])
      const pr = await (await call('GET', '/agenda/prefs')).json()
      assert.equal(pr.place, false)
    } finally { delete process.env.PRO_AGENDA_PLACE }
  })
})

test('PL-U-09 답 경로 — 답 함수의 오류를 그대로 돌려주고, 끔은 SQL 전보다 먼저', async () => {
  const seen = []
  const answerPlace = async (u, id, body, { rules }) => {
    seen.push({ id, body, on: P.placeOn(rules) })
    if (body.query === 'gone') throw Object.assign(new Error('약속을 찾지 못했어요.'), { status: 404 })
    if (body.query === '') throw Object.assign(new Error('안내할 곳을 적어 주세요.'), { status: 400, code: 'bad_place' })
    if (body.query === 'nosql') throw Object.assign(new Error('곧'), { status: 503, code: 'place_off' })
    return { ok: true, nav: { state: 'go', query: body.query, mine: true } }
  }
  await routes({ answerPlace }, async (call) => {
    const ok = await call('POST', '/agenda/p1/place', { query: '판교 알파돔타워' })
    assert.deepEqual(await ok.json(), { ok: true, nav: { state: 'go', query: '판교 알파돔타워', mine: true } })
    for (const [q, status, code] of [['gone', 404], ['', 400, 'bad_place'], ['nosql', 503, 'place_off']]) {
      const r = await call('POST', '/agenda/p1/place', { query: q })
      const b = await r.json()
      assert.equal(r.status, status, q)
      if (code) assert.equal(b.code, code)
    }
  })
  // the real one: turned off answers 409 before it looks at anything else (a database before sql/088 too)
  P._forgetPlaceMissing()
  P.placeMissing({ code: '42703', message: 'column "place_nav" does not exist' })
  try {
    await assert.rejects(P.answerPlace({ id: 'u' }, 'x', { query: 'a' }, { rules: { ...P.PLACE_DEFAULTS, on: false } }), (e) => e.status === 409 && e.code === 'place_disabled')
  } finally { P._forgetPlaceMissing() }
})

test('PL-U-10 한 번의 판단은 맡은 시간보다 짧게 — 늦은 답은 받지 못한 것', async () => {
  assert.equal(P.budgetOf(P.PLACE_DEFAULTS), 16_000)
  assert.equal(P.budgetOf({ ...P.PLACE_DEFAULTS, timeoutMs: 90_000 }), 110_000)
  // (a company that made claimMin tiny: the budget never goes below 1 s)
  const rules = { ...P.PLACE_DEFAULTS, timeoutMs: 400, claimMin: 0.1 }
  assert.equal(P.budgetOf(rules), 1000)
  assert.equal(P.budgetOf({ ...P.PLACE_DEFAULTS, timeoutMs: 4000 }), 8000)
  const t = Date.now()
  const never = () => new Promise(() => {})
  const r = await P.judgeWithin(plan(), { sk: { prompts: {}, rules: {} }, rules, deps: { odds: never, weigh: never } })
  assert.equal(r, null)
  assert.ok(Date.now() - t < 3000)
  const ok = await P.judgeWithin(plan(), { sk: { prompts: {}, rules: {} }, rules, deps: { odds: async () => ({ probabilities: { go: 0.9, none: 0.05, unclear: 0.05 } }) } })
  assert.equal(ok.p.go, 0.9)
})

test('PL-U-11 프로세스마다 judges 개까지만 — 남은 것은 줄 세우지 않고, 판단 중인 약속은 두 번 넣지 않는다', async () => {
  P._forgetPlaceMissing()
  let release
  const gate = new Promise((r) => { release = r })
  const asked = []
  // (no database here: the claim fails — what counts is how many were taken and that none waited in line)
  const deps = { odds: async (state) => { asked.push(state); await gate; return null } }
  const rules = { ...P.PLACE_DEFAULTS, judges: 2 }
  const items = ['a', 'b', 'c', 'd'].map((id) => plan({ id: `00000000-0000-4000-8000-00000000000${id === 'a' ? 1 : id === 'b' ? 2 : id === 'c' ? 3 : 4}`, location: `곳 ${id}` }))
  const j1 = P.owePlaces(items, { sk: { prompts: {}, rules: {} }, rules, deps })
  assert.equal(P.underWay(), 2)
  // Home again meanwhile: the two under way are not taken twice, and there is no room for more
  assert.equal(P.owePlaces(items, { sk: { prompts: {}, rules: {} }, rules, deps }), null)
  assert.equal(P.underWay(), 2)
  release()
  await j1
  await P.idle()
  assert.equal(P.underWay(), 0)
})
