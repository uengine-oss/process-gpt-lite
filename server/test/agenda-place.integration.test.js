// 길 안내 — 실제 DB 위에서, 모델 없이(장소 판단은 이 시험이 대본으로 대신 답한다). 회사는 이 시험만의 것(agenda-place-it), 사람은 무작위 id
// (로그인 계정 아님), 끝나면 지운다. 스펙 openspec/changes/android-context-app-links specs/context-app-links. 사람 · 회사 · 곳은 지어낸 것.
// SQL 088(pro_agenda_items.place_nav) 전후 두 번 돌린다 — 열이 없으면 PL-NS 만, 있으면 PL-I 만 돈다.
//   PL-NS-01 088 전: 판단은 맡기(쓰기)에서 열 없음 → 모델을 부르지 않고 경고 한 번 · Home 목록은 그대로(묻는 단추) · 답 저장은 503 place_off
//   PL-I-01 두 서버가 같은 약속을 동시에 보면 판단은 한 번 — 결과는 약속에, 두 사람 모두 같은 단추, 볼 수 있는 사람 모두에게 agenda 사건
//   PL-I-02 판단을 맡은 지 2분 안이면 건너뛰고, 2분이 지나면 이어받는다
//   PL-I-03 판단을 받지 못하면 묻는 단추 그대로 · 10분 뒤 다시 · 세 번까지
//   PL-I-04 답은 그 사람 · 그 장소 글에만: 내 답은 바로 열기, 남은 묻기 · 「안내할 곳 없어요」는 나만 · 장소가 바뀌면 답을 쓰지 않음 · 남의 약속 404 ·
//           받지 않는 답 400 · 판단 쓰기와 답 쓰기가 서로 지우지 않음
//   PL-I-05 길 안내 앱만 저장하면 예약된 약속 알림은 그대로, 약속 알림 설정을 바꿔도 길 안내 앱은 남는다
//   PL-I-06 Home(GET /api/agenda): 약속 · 출장 카드마다 nav, 판단 없는 약속은 뒤에서 판단(응답은 기다리지 않음)
// Run: node --test --test-concurrency=1 test/agenda-place.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'

const TENANT = 'agenda-place-it'
process.env.PRO_TENANT_ID = TENANT
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_BACKGROUND = '0'
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_JUDGE_URL = ''

const { q, pool } = await import('../lib/supa.js')
const up = await q('select 1 from pro_agenda_items limit 1').then(() => true, () => false)
const hasCol = up && (await q(`select 1 from information_schema.columns where table_name='pro_agenda_items' and column_name='place_nav'`)).length > 0
const E = await import('../lib/calendarEvent.js')
const S = await import('../lib/agenda/store.js')
const P = await import('../lib/agenda/place.js')
const TR = await import('../lib/agenda/trip.js')
const bus = await import('../lib/bus.js')
const { agendaRoutes } = await import('../routes/agenda.js')
const express = (await import('express')).default

const id = () => crypto.randomUUID()
const HY = { id: id(), email: 'hy@agenda-place.test', name: '정하윤' }
const SY = { id: id(), email: 'sy@agenda-place.test', name: '김서연' }
const DY = { id: id(), email: 'dy@agenda-place.test', name: '박도윤' }
const soon = () => new Date(Date.now() + 3 * 864e5)

async function clean() {
  await q('delete from pro_agenda_items where tenant_id=$1', [TENANT])
  await q(`delete from chat_rooms where tenant_id=$1`, [TENANT])
  await q('delete from pro_profile where user_id = any($1::uuid[])', [[HY.id, SY.id, DY.id]])
}
if (up) await q(`insert into tenants (id) values ($1) on conflict (id) do nothing`, [TENANT])
after(async () => {
  if (up) { await clean().catch(() => {}); await q('delete from tenants where id=$1', [TENANT]).catch(() => {}) }
  await pool.end().catch(() => {})
})

async function room(people) {
  const rid = id()
  await q(`insert into chat_rooms (id, participants, message, name, tenant_id, context) values ($1,$2,$3,$4,$5,$6)`,
    [rid, JSON.stringify(people.map((u) => ({ id: u.id, email: u.email, username: u.name, is_agent: false }))), { msg: 'NEW', type: 'text', createdAt: new Date().toISOString() }, '시니어그룹', TENANT, { pgpt: { kind: 'group', assist: true } }])
  return rid
}
// a room's plan for these people (or a mail's for one), in a few days
async function plan({ people = [HY, SY], title = '시니어그룹 모임', location = '강남역 스타벅스', link = '', mail = false, at = soon() } = {}) {
  const rid = mail ? null : await room(people)
  const [r] = await q(`insert into pro_agenda_items (tenant_id, source_kind, room_id, message_ids, mail_owner, mail_id, title, starts_at, tz, location, link, audience, participants)
                       values ($1,$2,$3,$4,$5,$6,$7,$8,'Asia/Seoul',$9,$10,$11,$12) returning *, to_char(all_day_date, 'YYYY-MM-DD') as all_day`,
  [TENANT, mail ? 'mail' : 'room', rid, mail ? [] : [`m-${id()}`], mail ? people[0].id : null, mail ? `mail-${id()}` : null, title, at, location, link,
    mail ? 'owner' : 'room', people.map((u) => u.id)])
  return S.itemOf(r)
}
const fresh = async (itemId) => S.itemOf((await q(`select *, to_char(all_day_date, 'YYYY-MM-DD') as all_day from pro_agenda_items where id=$1`, [itemId]))[0])
// the scripted judgment: what `weights(state)` gives (null: no answer); calls counted
function judge(weights) {
  const calls = []
  return { calls, odds: async (state, question, options) => { calls.push(state); assert.deepEqual(options.map((o) => o.key), ['go', 'none', 'unclear']); const p = weights(state); return p ? { probabilities: p, model: 'scripted' } : null },
    weigh: async () => { throw new Error('no JSON answer either') } }
}
const GO = { go: 0.9, none: 0.04, unclear: 0.06 }
const sk = { prompts: {}, rules: {} }
const run = (items, deps, rules = P.PLACE_DEFAULTS) => P.owePlaces(items, { sk, rules, deps })

// ---------- before sql/088 ----------
test('PL-NS-01 088 전: 모델을 부르지 않고 경고 한 번 · Home 목록은 그대로 · 답 저장은 503', { skip: !up ? 'no database' : hasCol ? 'place_nav is there (088 has run) — PL-I covers it' : false }, async () => {
  await clean()
  P._forgetPlaceMissing()
  const warned = []
  const real = console.warn
  console.warn = (...a) => { warned.push(a.join(' ')); real(...a) }
  try {
    const it = await plan()
    const j = judge(() => GO)
    await run([it], j)
    await P.idle()
    assert.equal(j.calls.length, 0, 'the model is not asked before the claim is written')
    assert.equal(P.placeAbsent(), true)
    // Home's list stays (the plans are read with i.*; place_nav is not named), the button asks
    const items = await S.upcoming(HY, { place: { sk, rules: P.PLACE_DEFAULTS } })
    assert.deepEqual(items.map((x) => [x.title, x.nav]), [['시니어그룹 모임', { state: 'ask', query: '강남역 스타벅스' }]])
    await assert.rejects(P.answerPlace(HY, it.id, { query: '판교 알파돔타워' }), (e) => e.status === 503 && e.code === 'place_off')
    // …and once more as a server that has not met it yet: the write itself says 42703 → 503
    P._forgetPlaceMissing()
    await assert.rejects(P.answerPlace(HY, it.id, { query: '판교 알파돔타워' }), (e) => e.status === 503 && e.code === 'place_off')
    assert.equal(warned.filter((w) => w.includes('088_agenda_place.sql')).length, 2) // (once per process start — the test forgot in between)
  } finally { console.warn = real; P._forgetPlaceMissing() }
})

// ---------- after sql/088 ----------
const AFTER = { skip: !up ? 'no database' : !hasCol ? 'place_nav is not there yet — run server/sql/088_agenda_place.sql (PL-NS covers before)' : false }

test('PL-I-01 두 서버가 같은 약속을 동시에 보면 판단은 한 번 — 결과는 약속에, 볼 수 있는 사람 모두에게 agenda', AFTER, async () => {
  await clean()
  const it = await plan({ people: [HY, SY] })
  const heard = { [HY.id]: [], [SY.id]: [] }
  const subs = [HY, SY].map((u) => bus.subscribe(u.id, { write: (line) => heard[u.id].push(line) }))
  try {
    const j = judge(() => GO)
    // two servers: the same plan, the same moment (two runs, each with its own claim)
    await Promise.all([run([it], j), run([await fresh(it.id)], j)])
    await P.idle()
    assert.equal(j.calls.length, 1)
    assert.match(j.calls[0], /강남역 스타벅스/)
    const now = await fresh(it.id)
    assert.equal(now.placeNav.judged.state, 'go')
    assert.equal(now.placeNav.judged.loc, '강남역 스타벅스')
    assert.equal(now.placeNav.judging, undefined)
    assert.deepEqual([P.navOf(now, HY.id), P.navOf(now, SY.id)], [{ state: 'go', query: '강남역 스타벅스' }, { state: 'go', query: '강남역 스타벅스' }])
    assert.ok(heard[HY.id].some((l) => l.startsWith('event: agenda')) && heard[SY.id].some((l) => l.startsWith('event: agenda')))
    // judged once: Home asks again — no model call
    await run([now], j)
    await P.idle()
    assert.equal(j.calls.length, 1)
  } finally { subs.forEach((s) => s()) }
})

test('PL-I-02 맡은 지 2분 안이면 건너뛰고, 지나면 이어받는다', AFTER, async () => {
  await clean()
  const it = await plan({ location: '역삼역 2번 출구' })
  const j = judge(() => GO)
  await q(`update pro_agenda_items set place_nav = jsonb_build_object('judging', (now() - interval '30 seconds')::text) where id=$1`, [it.id])
  await run([{ ...it, placeNav: {} }], j) // (as a server that read the row before the claim)
  await P.idle()
  assert.equal(j.calls.length, 0)
  await q(`update pro_agenda_items set place_nav = jsonb_build_object('judging', (now() - interval '3 minutes')::text) where id=$1`, [it.id])
  await run([await fresh(it.id)], j)
  await P.idle()
  assert.equal(j.calls.length, 1)
  assert.equal((await fresh(it.id)).placeNav.judged.state, 'go')
})

test('PL-I-03 판단을 받지 못하면 묻는 단추 그대로 · 10분 뒤 다시 · 세 번까지', AFTER, async () => {
  await clean()
  const it = await plan({ location: '선릉역 카페' })
  const j = judge(() => null)
  await run([it], j)
  await P.idle()
  let now = await fresh(it.id)
  assert.equal(j.calls.length, 1)
  assert.deepEqual([now.placeNav.retry.tries, now.placeNav.judged], [1, undefined])
  assert.deepEqual(P.navOf(now, HY.id), { state: 'ask', query: '선릉역 카페' })
  await run([now], j) // before retryMin: not asked
  await P.idle()
  assert.equal(j.calls.length, 1)
  for (let n = 2; n <= 4; n++) {
    await q(`update pro_agenda_items set place_nav = jsonb_set(place_nav, '{retry,next}', to_jsonb((now() - interval '1 minute')::text)) where id=$1`, [it.id])
    await run([await fresh(it.id)], j)
    await P.idle()
  }
  now = await fresh(it.id)
  assert.equal(j.calls.length, 3, 'three tries, then no more')
  assert.equal(now.placeNav.retry.tries, 3)
})

test('PL-I-04 답은 그 사람 · 그 장소 글에만', AFTER, async () => {
  await clean()
  const it = await plan({ people: [HY, SY], title: '분기 리뷰', location: '본사 7층 대회의실' })
  // the judgment says 「어디인지 모름」
  await run([it], judge(() => ({ go: 0.2, none: 0.05, unclear: 0.75 })))
  await P.idle()
  // HY answers; the judgment write that follows (a later location judgment of another server) does not take it away, nor the other way
  const a = await P.answerPlace(HY, it.id, { query: '  판교 알파돔타워 ' })
  assert.deepEqual(a.nav, { state: 'go', query: '판교 알파돔타워', mine: true })
  await Promise.all([P.answerPlace(SY, it.id, { none: true }),
    q(`update pro_agenda_items set place_nav = coalesce(place_nav,'{}'::jsonb) || jsonb_build_object('judged', place_nav->'judged') where id=$1`, [it.id])])
  let now = await fresh(it.id)
  assert.deepEqual(Object.keys(now.placeNav.people).sort(), [HY.id, SY.id].sort())
  assert.equal(now.placeNav.judged.state, 'ask')
  assert.deepEqual([P.navOf(now, HY.id), P.navOf(now, SY.id)], [{ state: 'go', query: '판교 알파돔타워', mine: true }, null])
  // Home's view of SY does not carry HY's answer
  const sv = await S.upcoming(SY, { place: { sk, rules: P.PLACE_DEFAULTS } })
  assert.doesNotMatch(JSON.stringify(sv), /알파돔/)
  // the place moves: the answers were for other words — asked again
  await q(`update pro_agenda_items set location='본사 3층 소회의실' where id=$1`, [it.id])
  now = await fresh(it.id)
  assert.deepEqual([P.navOf(now, HY.id), P.navOf(now, SY.id)], [{ state: 'ask', query: '본사 3층 소회의실' }, { state: 'ask', query: '본사 3층 소회의실' }])
  // someone who may not see it: 404; answers it does not take: 400
  await assert.rejects(P.answerPlace(DY, it.id, { query: '역삼역' }), (e) => e.status === 404)
  for (const bad of ['', '가'.repeat(101), 'https://evil.example/map']) {
    await assert.rejects(P.answerPlace(HY, it.id, { query: bad }), (e) => e.status === 400 && e.code === 'bad_place', JSON.stringify(bad).slice(0, 20))
  }
  assert.equal(Object.keys((await fresh(it.id)).placeNav.people).length, 2)
})

test('PL-I-05 길 안내 앱만 저장하면 예약된 알림은 그대로, 알림 설정을 바꿔도 길 안내 앱은 남는다', AFTER, async () => {
  await clean()
  const it = await plan({ people: [HY, SY] })
  await S.arm(it)
  const live = async () => (await q(`select slot, due_at::text from pro_agenda_reminders where item_id=$1 and user_id=$2 and sent_at is null and cancelled_at is null order by slot`, [it.id, HY.id]))
  const before = await live()
  assert.ok(before.length >= 1)
  await S.saveNav(HY, 'naver')
  assert.deepEqual(await live(), before)
  assert.equal((await S.prefsOf(HY.id)).nav, 'naver')
  await S.savePrefs(HY, { leadMin: 30 })
  const p = await S.prefsOf(HY.id)
  assert.deepEqual([p.nav, p.leadMin, p.on], ['naver', 30, true])
  await S.saveNav(HY, 'kakaomap')
  assert.deepEqual([(await S.prefsOf(HY.id)).nav, (await S.prefsOf(HY.id)).leadMin], ['kakaomap', 30])
  await assert.rejects(S.saveNav(HY, 'tmap'), (e) => e.status === 400)
})

test('PL-I-06 Home: 약속 · 출장 카드마다 nav, 판단 없는 약속은 뒤에서(응답은 기다리지 않음)', AFTER, async () => {
  await clean()
  const it = await plan({ people: [HY], mail: true, title: '12월 정기 모임', location: '강남역 11번 출구 앞 한우정' })
  const app = express()
  app.use(express.json())
  app.use('/api', agendaRoutes((req, res, next) => { req.user = HY; next() }))
  const srv = http.createServer(app)
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  try {
    const t = Date.now()
    const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/agenda`, { signal: AbortSignal.timeout(20_000) })
    const body = await r.json()
    assert.equal(r.status, 200)
    const mine = body.items.find((x) => x.id === it.id)
    assert.deepEqual(mine.nav, { state: 'ask', query: '강남역 11번 출구 앞 한우정' })
    assert.equal(body.prefs.place, true)
    assert.equal(body.prefs.nav, 'ask')
    assert.ok(Date.now() - t < 8000, 'Home does not wait for the judgment')
    // the judgment ran in the background (no model here: it did not come — a retry is kept, the button still asks)
    await P.idle()
    const now = await fresh(it.id)
    assert.ok(now.placeNav.retry || now.placeNav.judged)
  } finally { await new Promise((ok) => srv.close(ok)) }
})
