// 약속 알림이 SQL 067 전의 데이터베이스에서 — 서버가 멈추거나 같은 경고를 거듭 남기지 않는다(lib/agenda/store.js missing · absent).
// 스펙 openspec/specs/agenda-reminders 「SQL 067 을 아직 돌리지 않은 데이터베이스」. 모델은 부르지 않는다(부르면 시험이 실패한다).
//   AG-NS-01 테이블이 없다는 오류(42P01)를 알아보고 한 번만 말한다 — 다른 오류는 그대로
//   AG-NS-02 그동안 메일 · 대화방 읽기는 모델을 부르지 않고, 메시지 표시는 그대로, 출장 준비 카드 · 다시 묻기는 빈 목록
//   AG-NS-03 1분 루프는 아무것도 하지 않고 끝난다 · Home 의 GET /agenda 는 빈 목록(오류 아님)
//   AG-NS-04 출장 준비의 답(「이미 했어요」 · 「필요 없어요」 · 「숙소 알아봐 줘」)이 출장 준비 테이블이 없다는 오류를 만나면 출장 준비만 쉰다 —
//            약속 알림은 그대로(검토 L1)
//   AG-NS-05 약속 알림 설정을 저장할 때 067 의 열이 없다는 오류(42703 — pro_profile.agenda)도 한 번만 말하고 조용히(검토 L4)
//   AG-NS-06 열이 없다는 오류(42703)라도 067 이 더하는 열(pro_profile.agenda · pro_agenda_trips.pending)이 아니면 조용히 넘기지 않는다 —
//            코드의 실수는 그대로 드러난다(확인 검토 사소)
// Run: node --test test/agenda-nosql.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'

process.env.PRO_TENANT_ID = 'agenda-nosql-unit'
process.env.PRO_BACKGROUND = '0'
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'
const S = await import('../lib/agenda/store.js')
const AM = await import('../lib/agenda/mail.js')
const RM = await import('../lib/agenda/rooms.js')
const TR = await import('../lib/agenda/trip.js')
const F = await import('../lib/agenda/fire.js')
const { agendaRoutes } = await import('../routes/agenda.js')
const express = (await import('express')).default
const { q, pool } = await import('../lib/supa.js')
const up = await q('select 1').then(() => true, () => false)
after(() => pool.end().catch(() => {}))

const warned = []
const realWarn = console.warn
console.warn = (...a) => { warned.push(a.join(' ')); realWarn(...a) }
after(() => { console.warn = realWarn })
const ofAgenda = () => warned.filter((w) => w.includes('067_agenda.sql'))
const noModel = { decide: async () => { throw new Error('the model was asked') }, json: async () => { throw new Error('the model was asked') } }

test('AG-NS-01 테이블이 없다는 오류(42P01)를 알아보고 한 번만 말한다 — 다른 오류는 그대로', async () => {
  assert.equal(S.absent(), false)
  assert.equal(S.missing({ code: '23505' }), false)
  assert.equal(S.missing(new Error('timeout')), false)
  assert.equal(S.absent(), false)
  // a real one from the database when there is one, else its code
  const e = up ? await q('select 1 from pro_agenda_not_here').catch((x) => x) : { code: '42P01' }
  assert.equal(e.code, '42P01')
  assert.equal(S.missing(e), true)
  assert.equal(S.missing(e), true)
  assert.equal(S.absent(), true)
  assert.equal(S.absent('trip'), false, '출장 준비는 따로')
  assert.equal(ofAgenda().length, 1, JSON.stringify(warned))
  assert.equal(S.missing({ code: '42P01' }, 'trip'), true)
  assert.equal(S.absent('trip'), true)
  assert.equal(ofAgenda().length, 2)
})

test('AG-NS-02 그동안 메일 · 대화방 읽기는 모델을 부르지 않고, 메시지 표시는 그대로, 출장 준비 카드 · 다시 묻기는 빈 목록', async () => {
  const mail = { id: 'm-1', from: '문태오 <taeo.moon@garam-consulting.example>', subject: '12월 리더십 특강 요청', date: new Date(), text: '12월 18일 대전 가람연수원에서 특강을 부탁드립니다.' }
  assert.deepEqual(await AM.fromMail('00000000-0000-4000-8000-000000000001', mail, { deps: noModel }), { skipped: 'no_tables' })
  assert.deepEqual((await AM.fromMails('00000000-0000-4000-8000-000000000001', [{ mail, actionId: null }])), [{ skipped: 'no_tables' }])
  const marked = RM.stats.marked
  await RM.mark('room-1', { delayMs: 1 })
  assert.equal(RM.stats.marked, marked, '대화방을 읽으려고 표시하지 않는다')
  const msgs = [{ id: 'a', text: '18일 대전에서 봬요' }]
  assert.deepEqual(await S.markMessages({ id: '00000000-0000-4000-8000-000000000001' }, 'room-1', msgs), [{ id: 'a', text: '18일 대전에서 봬요' }])
  assert.deepEqual(await TR.tripsOf({ id: '00000000-0000-4000-8000-000000000001' }), [])
  assert.deepEqual(await TR.retryUnread({ deps: { odds: noModel.decide, weigh: noModel.decide } }), [])
  assert.equal(ofAgenda().length, 2, '더 말하지 않는다')
})

test('AG-NS-03 1분 루프는 아무것도 하지 않고 끝난다 · Home 의 GET /agenda 는 빈 목록(오류 아님)', async (t) => {
  const runs = []
  const each = (fn) => { runs.push(Promise.resolve().then(fn)); return runs.at(-1) }
  const tick = F.startAgendaTicker(each, { everyMs: 5 })
  try {
    for (let i = 0; i < 40 && !runs.length; i++) await new Promise((r) => setTimeout(r, 10))
    assert.ok(runs.length > 0)
    await runs[0]
  } finally { clearInterval(tick) }
  if (!up) return t.skip('no database (the route reads the person\'s settings)')
  const app = express()
  app.use(express.json())
  app.use('/api', agendaRoutes((req, res, next) => { req.user = { id: '00000000-0000-4000-8000-0000000000a1', email: 'hs@agenda-nosql.test' }; next() }))
  const srv = http.createServer(app)
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  try {
    const r = await fetch(`http://127.0.0.1:${srv.address().port}/api/agenda`, { signal: AbortSignal.timeout(10_000) })
    assert.equal(r.status, 200)
    const body = await r.json()
    assert.deepEqual([body.items, body.trips, body.prefs.on], [[], [], true])
  } finally { await new Promise((ok) => srv.close(ok)) }
  assert.equal(ofAgenda().length, 2)
})

// a stack of the routes with the given stand-ins (the person signed in)
async function routes(deps, fn) {
  const app = express()
  app.use(express.json())
  app.use('/api', agendaRoutes((req, res, next) => { req.user = { id: '00000000-0000-4000-8000-0000000000a1', email: 'hs@agenda-nosql.test' }; next() }, deps))
  const srv = http.createServer(app)
  await new Promise((ok) => srv.listen(0, '127.0.0.1', ok))
  const call = (method, p, body) => fetch(`http://127.0.0.1:${srv.address().port}/api${p}`, { method, headers: { 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(10_000) })
  try { await fn(call) } finally { await new Promise((ok) => srv.close(ok)) }
}

test('AG-NS-04 출장 준비의 답이 출장 준비 테이블이 없다는 오류를 만나면 출장 준비만 쉰다 — 약속 알림은 그대로', async () => {
  S._forgetMissing()
  const before = ofAgenda().length
  const gone = () => { throw Object.assign(new Error('relation "pro_agenda_trips" does not exist'), { code: '42P01' }) }
  await routes({ answer: async () => gone(), ask: {} }, async (call) => {
    for (const p of ['/agenda/00000000-0000-4000-8000-0000000000b1/trip/done', '/agenda/00000000-0000-4000-8000-0000000000b1/trip/skip']) {
      const r = await call('POST', p)
      assert.equal(r.status, 503)
      assert.equal((await r.json()).code, 'agenda_off')
    }
  })
  assert.equal(S.absent('trip'), true)
  assert.equal(S.absent('agenda'), false, '약속 알림 전체가 쉬지 않는다')
  assert.equal(ofAgenda().length, before + 1, '한 번만 말한다')
  assert.match(ofAgenda().at(-1), /출장 준비 \(pro_agenda_trips\)/)
})

test('AG-NS-05 약속 알림 설정 저장이 067 의 열이 없다는 오류(42703)를 만나면 한 번만 말하고 조용히', async () => {
  S._forgetMissing()
  const before = warned.length
  const noColumn = async () => { throw Object.assign(new Error('column "agenda" of relation "pro_profile" does not exist'), { code: '42703' }) }
  await routes({ savePrefs: noColumn }, async (call) => {
    for (let i = 0; i < 3; i++) {
      const r = await call('PUT', '/agenda/prefs', { on: true, leadMin: 30 })
      assert.equal(r.status, 503)
      assert.equal((await r.json()).code, 'agenda_off')
    }
  })
  const said = warned.slice(before)
  assert.equal(said.length, 1, JSON.stringify(said))
  assert.match(said[0], /067_agenda\.sql/)
  assert.equal(S.absent('agenda'), true)
  S._forgetMissing()
})

test('AG-NS-06 067 이 더하는 열이 아닌 열이 없다는 오류(42703)는 조용히 넘기지 않는다', () => {
  S._forgetMissing()
  const before = warned.length
  const col = (m) => Object.assign(new Error(m), { code: '42703' })
  // 067's own columns: a database that has not run it yet
  assert.equal(S.notYet(col('column "agenda" of relation "pro_profile" does not exist')), true)
  assert.equal(S.notYet(col('column "pending" does not exist')), true)
  assert.equal(S.notYet(col('column t.pending does not exist')), true)
  // any other column: a mistake in the code — it surfaces as an error (not quiet, nothing said about 067)
  for (const m of ['column "titel" does not exist', 'column i.starts_att does not exist', 'column "agendas" of relation "pro_profile" does not exist']) {
    assert.equal(S.notYet(col(m)), false, m)
    assert.equal(S.missing(col(m)), false, m)
  }
  assert.equal(warned.length, before, '067 에 대해 아무 말도 하지 않는다')
  assert.equal(S.absent('agenda'), false)
  S._forgetMissing()
})
