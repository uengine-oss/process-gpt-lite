// 출장 준비 — 실제 DB 위에서, 모델 없이(약속 판정 · 읽기 · 출장 판정은 이 시험이 대본으로 대신 답한다). 회사는 이 시험만의 것(agenda-trip-it),
// 사람은 무작위 id(로그인 계정 아님), 끝나면 지운다. 스펙 openspec/specs/agenda-reminders 「출장 준비」. 사람 · 회사 · 곳은 지어낸 것.
//   TP-I-01 다른 도시 특강 메일 → 메일함 주인의 출장 준비 카드(숙소 · 교통, 평소 있는 곳을 몰라 짐작) · 알림 셋(곧 · D-7 · D-3 9시) → 그때 알림
//           (agenda_trip, 카드로 가는 주소) · 시작한 뒤에는 보내지 않음
//   TP-I-02 프로필에 평소 있는 곳이 있으면 모델에 주고 카드는 짐작이라 하지 않는다 · 「이미 했어요」 → 카드가 사라지고 남은 알림을 거둔다
//   TP-I-03 같은 도시 · 온라인 · 이미 마련됨 → 카드도 출장 알림도 없음(판정은 남김)
//   TP-I-04 「필요 없어요」 · 「숙소 알아봐 줘」(백그라운드 에이전트 — 알아보기만) → 알림을 거두고 결과가 있는 대화를 카드에, 남의 카드는 404
//   TP-I-05 약속이 옮겨지면(날짜) 「이미 했어요」 카드가 「바뀜」으로 다시 열리고 곧 알림, 메모만 바뀌면 그대로(열린 카드의 알림은 새 판으로)
//   TP-I-06 약속이 취소되면 카드가 끝나고 알림을 거둔다
//   TP-I-07 대화방의 약속: 사람마다(평소 있는 곳이 같은 사람은 판정 한 번), 「이건 아니에요」 → 그 사람의 카드만 끝, 방을 나간 사람에게는 보내지 않고
//           다음 읽기에서 끝
//   TP-I-08 판정이 오지 않으면 unread — 알림 없음, retryMin 뒤 다시 물어 카드, 세 번까지
//   TP-I-09 약속 알림을 끄면 출장 알림도 거두고, 다시 켜면 D-7 · D-3 만 다시(곧 알림은 다시 보내지 않음)
// Run: node --test --test-concurrency=1 test/agenda-trip.integration.test.js
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = 'agenda-trip-it'
process.env.PRO_TENANT_ID = TENANT
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_BACKGROUND = '0'
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_JUDGE_URL = ''
process.env.PRO_AGENDA_ROOMS = '0'

const { q, pool } = await import('../lib/supa.js')
const up = await q('select 1 from pro_agenda_trips limit 1').then(() => true, () => false)
const E = await import('../lib/calendarEvent.js')
const S = await import('../lib/agenda/store.js')
const RM = await import('../lib/agenda/rooms.js')
const AM = await import('../lib/agenda/mail.js')
const F = await import('../lib/agenda/fire.js')
const TR = await import('../lib/agenda/trip.js')

const kst = (d, t) => E.zonedToUtc(d, t, 'Asia/Seoul')
const NOW = kst('2026-12-04', '14:00')
const id = () => crypto.randomUUID()
const HS = { id: id(), email: 'hs@agenda-trip.test', name: '한서윤' }
const MT = { id: id(), email: 'mt@agenda-trip.test', name: '문태오' }
const DO = { id: id(), email: 'do@agenda-trip.test', name: '정다온' }
const SEOUL = { place: 'Seoul, KR', lat: 37.5665, lon: 126.978 }
const part = (u) => ({ id: u.id, email: u.email, username: u.name, is_agent: false })
const rooms = []
async function room(people, { name = null } = {}) {
  const rid = id()
  await q(`insert into chat_rooms (id, participants, message, name, tenant_id, context) values ($1,$2,$3,$4,$5,$6)`,
    [rid, JSON.stringify(people.map(part)), { msg: 'NEW', type: 'text', createdAt: new Date().toISOString() }, name, TENANT, { pgpt: { kind: 'group', assist: true } }])
  rooms.push(rid)
  return rid
}
async function say(rid, who, content, at = 0) {
  const uuid = id()
  await q('insert into chats (uuid, id, messages, tenant_id) values ($1,$2,$3,$4)', [uuid, rid, { uuid, role: 'user', content, timeStamp: new Date(Date.now() - at).toISOString(), email: who.email, name: who.name, userName: who.name, userId: who.id }, TENANT])
  return uuid
}
// the scripted models: the gate says yes, the reading gives `ops`; the trip judgment answers what `weights(state)` gives (null: no answer)
function model({ ops = [], weights = () => null, weighs = null } = {}) {
  const calls = { gate: [], read: [], trip: [], weigh: [] }
  return {
    calls,
    decide: async (state) => { calls.gate.push(state); return { choice: 'plan', probabilities: { plan: 0.95, none: 0.05 }, confidence: 0.95, strategy: 'logprob', model: 'scripted' } },
    json: async (system, user) => { calls.read.push(JSON.parse(user)); return { ops: typeof ops === 'function' ? ops(JSON.parse(user)) : ops } },
    trip: {
      odds: async (state, question, options) => {
        calls.trip.push(state)
        assert.deepEqual(options.map((o) => o.key), ['none', 'transport', 'stay', 'arranged'])
        const p = weights(state)
        return p ? { choice: Object.entries(p).sort((a, b) => b[1] - a[1])[0][0], probabilities: p, confidence: 0.9, strategy: 'logprob', model: 'scripted' } : null
      },
      weigh: async (a) => { calls.weigh.push(a.state); if (weighs) return { probabilities: weighs(a.state), model: 'scripted-json', via: 'llm' }; throw new Error('the model did not weigh every option') },
    },
  }
}
const TRIP = { none: 0.05, transport: 0.15, stay: 0.75, arranged: 0.05 }
const NEAR = { none: 0.92, transport: 0.04, stay: 0.02, arranged: 0.02 }
const BOOKED = { none: 0.06, transport: 0.04, stay: 0.1, arranged: 0.8 }
const LECTURE = { op: 'create', title: '특강', date: '2026-12-18', start: '09:00', durationMin: 180, location: '대전 가람연수원', message: '', basis: '12월 18일(금) 오전 9시' }
const LECTURE_MAIL = (extra = {}) => ({ id: `m-${id()}`, from: '문태오 <taeo.moon@garam-consulting.example>', subject: '12월 리더십 특강 요청', date: NOW, thread: `t-${id()}`,
  text: '한서윤 대표님, 12월 18일(금) 오전 9시부터 대전 가람연수원 대강당에서 리더십 특강을 부탁드립니다.', ...extra })
const reminders = (itemId, u = null) => q(`select user_id::text as user_id, slot, version, due_at, sent_at, cancelled_at, outcome from pro_agenda_reminders
                                          where item_id=$1 and ($2::uuid is null or user_id=$2) order by version, due_at, slot`, [itemId, u?.id || null])
const live = (rs) => rs.filter((r) => !r.sent_at && !r.cancelled_at).map((r) => `${r.slot}@${r.due_at.toISOString()}`)
const tripRow = async (itemId, u) => (await q('select * from pro_agenda_trips where item_id=$1 and user_id=$2', [itemId, u.id]))[0] || null
const notices = (u) => q(`select title, description, url, type from notifications where tenant_id=$1 and type='agenda_trip' and user_id=$2 order by time_stamp`, [TENANT, u.id])
const member = async () => true
// the key the reading gives a plan of that title (P1, P2, … — every plan of the same sender is shown)
const keyOf = (input, title) => input.plans.find((p) => p.title === title)?.key || 'P0'
const PEOPLE = [HS, MT, DO]

async function clean() {
  await q('delete from notifications where tenant_id=$1', [TENANT])
  await q('delete from pro_agenda_items where tenant_id=$1', [TENANT])
  await q('delete from pro_agenda_rooms where tenant_id=$1', [TENANT])
  await q('delete from chats where tenant_id=$1', [TENANT])
  await q('delete from chat_rooms where tenant_id=$1', [TENANT])
  await q('delete from pro_profile where user_id = any($1::uuid[])', [PEOPLE.map((p) => p.id)])
}
before(async () => {
  if (!up) return
  await q(`insert into tenants (id) values ($1) on conflict (id) do nothing`, [TENANT])
  await clean()
})
after(async () => {
  if (up) {
    await clean()
    await q(`delete from tenants where id=$1`, [TENANT])
  }
  await pool.end().catch(() => {})
})
const skip = !up && 'no database with sql/067 (pro_agenda_trips)'
const setPlace = (u, p) => q(`insert into pro_profile (user_id, email, place, lat, lon) values ($1,$2,$3,$4,$5)
                              on conflict (user_id) do update set place=excluded.place, lat=excluded.lat, lon=excluded.lon`, [u.id, u.email, p?.place ?? null, p?.lat ?? null, p?.lon ?? null])

let T1 // TP-I-01's plan
test('TP-I-01 다른 도시 특강 메일 → 출장 준비 카드 · 곧 · D-7 · D-3 알림, 그때 알림이 카드로, 시작한 뒤에는 없음', { skip }, async () => {
  const m = model({ ops: [LECTURE], weights: () => TRIP })
  const r = await AM.fromMail(HS.id, LECTURE_MAIL(), { deps: { now: NOW, decide: m.decide, json: m.json, trip: m.trip } })
  T1 = r.ops[0].item
  // the model was shown the plan, where the person usually is (not known), and the mail
  assert.equal(m.calls.trip.length, 1)
  assert.match(m.calls.trip[0], /^곳: 대전 가람연수원$/m)
  assert.match(m.calls.trip[0], /^이 사람이 평소 있는 곳: 모름 — 글만 보고 판단$/m)
  assert.match(m.calls.trip[0], /제목: 12월 리더십 특강 요청/)
  const t = await tripRow(T1.id, HS)
  assert.deepEqual([t.state, t.needs.join(','), t.base, t.version, t.odds.stay, t.odds.by], ['open', 'lodging,transport', '', 1, 0.75, 'logprob'])
  assert.deepEqual(live(await reminders(T1.id)).filter((x) => x.startsWith('trip')), [`trip@${NOW.toISOString()}`, `trip7@${kst('2026-12-11', '09:00').toISOString()}`,
    `trip3@${kst('2026-12-15', '09:00').toISOString()}`])
  // Home: the card, said as a guess
  const [card] = await TR.tripsOf(HS, { now: NOW })
  assert.deepEqual([card.id, card.head, card.line, card.guess, card.lodging, card.state], [T1.id, '12월 18일 (금) 대전 가람연수원 특강', '숙소 · 교통 예약이 필요할 수 있어요.',
    '평소 계신 곳을 몰라 글만 보고 짐작했어요.', true, 'open'])
  // the notices: the first at once, D-7 at 9
  const sent = (await F.fireDue({ now: kst('2026-12-11', '09:00'), deps: { memberHere: member } })).filter((x) => x.item === T1.id && x.slot.startsWith('trip'))
  assert.deepEqual(sent.map((x) => `${x.slot}:${x.outcome}`), ['trip:sent', 'trip7:sent'])
  const ns = await notices(HS)
  assert.equal(ns.length, 2)
  assert.equal(ns[1].title, '출장 준비 · 12월 18일 (금) 대전 가람연수원 특강')
  assert.equal(ns[1].url, `/pro/agenda/${T1.id}/trip`)
  assert.match(ns[1].description, /^12월 18일 \(금\) 대전 가람연수원 특강: 숙소 · 교통 예약이 필요할 수 있어요\.\n평소 계신 곳을 몰라 글만 보고 짐작했어요\.\n7일 남았어요\./)
  assert.match(ns[1].description, /메일 「12월 리더십 특강 요청」에서 읽었어요\.$/)
  // nobody else got one
  assert.equal((await notices(MT)).length, 0)
  // a notice still waiting when the plan has started is not sent (the clock jumped past it)
  const late = (await F.fireDue({ now: kst('2026-12-18', '09:30'), deps: { memberHere: member } })).filter((x) => x.item === T1.id && x.slot === 'trip3')
  assert.deepEqual(late.map((x) => x.outcome), ['skipped:late'])
})

test('TP-I-02 평소 있는 곳이 있으면 모델에 주고 카드는 짐작이라 하지 않는다 · 「이미 했어요」 → 카드가 사라지고 남은 알림을 거둔다', { skip }, async () => {
  await setPlace(MT, SEOUL)
  const m = model({ ops: [LECTURE], weights: () => TRIP })
  const r = await AM.fromMail(MT.id, LECTURE_MAIL(), { deps: { now: NOW, decide: m.decide, json: m.json, trip: m.trip } })
  const it = r.ops[0].item
  assert.match(m.calls.trip[0], /^이 사람이 평소 있는 곳: Seoul, KR \(37\.57, 126\.98\) — 대략$/m)
  const [card] = await TR.tripsOf(MT, { now: NOW })
  assert.equal(card.line, '숙소 · 교통 예약이 필요해 보여요.')
  assert.equal(card.guess, undefined)
  assert.equal(card.sure, true)
  const own = live(await reminders(it.id, MT)).filter((x) => !x.startsWith('trip'))
  assert.ok(own.length > 0)
  // another person cannot answer it
  await assert.rejects(TR.answer(HS, it.id, 'done'), (e) => e.status === 404)
  assert.deepEqual(await TR.answer(MT, it.id, 'done'), { ok: true, state: 'done' })
  assert.deepEqual(await TR.tripsOf(MT, { now: NOW }), [])
  assert.deepEqual(live(await reminders(it.id, MT)).filter((x) => x.startsWith('trip')), [])
  const rs = (await reminders(it.id, MT)).filter((x) => x.slot.startsWith('trip'))
  assert.ok(rs.every((x) => x.outcome === 'answered'), JSON.stringify(rs))
  // the plan's own reminders stay
  assert.deepEqual(live(await reminders(it.id, MT)), own)
  await assert.rejects(TR.answer(MT, it.id, 'done'), (e) => e.status === 404 && e.code === 'no_trip')
})

test('TP-I-03 같은 도시 · 온라인 · 이미 마련됨 → 카드도 출장 알림도 없음(판정은 남김)', { skip }, async () => {
  const cases = [
    { op: { op: 'create', title: '점심 미팅', date: '2026-12-09', start: '12:00', location: '서울 을지로 가람카페', message: '' }, p: NEAR, why: 'near' },
    { op: { op: 'create', title: '주간 회의', date: '2026-12-10', start: '10:00', location: '', link: 'https://meet.garam-consulting.example/weekly', message: '' }, p: NEAR, why: 'near' },
    { op: { op: 'create', title: '특강 리허설', date: '2026-12-17', start: '18:00', location: '대전 가람연수원', message: '' }, p: BOOKED, why: 'arranged' },
  ]
  for (const c of cases) {
    const m = model({ ops: [c.op], weights: () => c.p })
    const r = await AM.fromMail(HS.id, LECTURE_MAIL({ subject: c.op.title }), { deps: { now: NOW, decide: m.decide, json: m.json, trip: m.trip } })
    const it = r.ops[0].item
    const t = await tripRow(it.id, HS)
    assert.equal(t.state, 'none', c.op.title)
    assert.deepEqual(t.needs, [])
    assert.equal(t.history.at(-1).why, c.why, c.op.title)
    assert.deepEqual((await reminders(it.id)).filter((x) => x.slot.startsWith('trip')), [], c.op.title)
  }
  assert.deepEqual((await TR.tripsOf(HS, { now: NOW })).map((x) => x.title), ['특강'], 'TP-I-01 의 카드만')
})

test('TP-I-04 「필요 없어요」 · 「숙소 알아봐 줘」 — 알림을 거두고, 알아본 결과가 있는 대화가 카드에, 남의 카드는 404', { skip }, async () => {
  // 「필요 없어요」 on a new plan of 한서윤's
  const m = model({ ops: [{ ...LECTURE, title: '세미나', date: '2026-12-22' }], weights: () => TRIP })
  const a = (await AM.fromMail(HS.id, LECTURE_MAIL({ subject: '세미나 안내' }), { deps: { now: NOW, decide: m.decide, json: m.json, trip: m.trip } })).ops[0].item
  assert.deepEqual(await TR.answer(HS, a.id, 'not_needed'), { ok: true, state: 'not_needed' })
  assert.deepEqual(live(await reminders(a.id)).filter((x) => x.startsWith('trip')), [])
  assert.ok(!(await TR.tripsOf(HS, { now: NOW })).some((x) => x.id === a.id))
  // 「숙소 알아봐 줘」 on TP-I-01's: a background turn of its own conversation; nothing booked or paid — it is only asked to look
  const turns = []
  const agent = {
    EMPTY_TEXT: '(empty)', EMPTY_TEXT_EN: '(empty)',
    fileConversation: async () => {},
    delegate: async (x) => { turns.push(x); return { id: id(), content: { text: '가람연수원 근처 숙소 세 곳과 KTX 편을 정리했어요.' } } },
  }
  await assert.rejects(TR.ask(MT, { access_token: 't' }, T1.id, { agent, wait: true }), (e) => e.status === 404)
  const r = await TR.ask(HS, { access_token: 't' }, T1.id, { agent, wait: true })
  assert.equal(r.run.status, 'running')
  assert.equal(turns.length, 1)
  assert.equal(turns[0].background, true)
  assert.match(turns[0].pin.conversationId, /^trip-[0-9a-f]{20}$/)
  assert.equal(turns[0].pin.title, '숙소 알아보기 · 12월 18일 (금) 대전 가람연수원 특강')
  assert.match(turns[0].text, /숙소 · 교통을\(를\) 알아봐 주세요/)
  assert.match(turns[0].text, /예약 · 결제 · 회원 가입 · 로그인 · 메일이나 메시지 보내기는 하지 않습니다/)
  assert.match(turns[0].text, /곳: 대전 가람연수원/)
  const t = await tripRow(T1.id, HS)
  assert.deepEqual([t.state, t.run.status, t.run.conv, t.answer.kind], ['asked', 'done', turns[0].pin.conversationId, 'ask'])
  assert.deepEqual(live(await reminders(T1.id)).filter((x) => x.startsWith('trip')), [], '알아봐 달라고 했으면 출장 알림은 그친다')
  const [card] = (await TR.tripsOf(HS, { now: NOW })).filter((x) => x.id === T1.id)
  assert.deepEqual([card.state, card.run.status, card.run.conv], ['asked', 'done', turns[0].pin.conversationId])
  // pressed again while it is done: a new look (not twice at once)
  const again = await TR.ask(HS, { access_token: 't' }, T1.id, { agent: { ...agent, delegate: async () => new Promise(() => {}) } })
  assert.equal(again.run.status, 'running')
  assert.deepEqual(await TR.ask(HS, { access_token: 't' }, T1.id, { agent }).then((x) => x.already), true, '돌고 있는 동안 또 누르면 같은 것')
  // the person's own message in the chat said what was asked (the conversation of its own) — the second look writes its own too (waited for,
  // bounded, so the clean-up below does not race it)
  for (let i = 0; i < 40; i++) {
    const [{ n }] = await q(`select count(*)::int as n from pro_messages where (content->'trip'->>'itemId') = $1`, [T1.id])
    if (n >= 2) break
    await new Promise((r) => setTimeout(r, 50))
  }
  const [said] = await q(`select content from pro_messages where content->>'text' like '숙소 알아봐 줘 — %' and (content->'trip'->>'itemId') = $1 limit 1`, [T1.id])
  assert.equal(said?.content?.text, '숙소 알아봐 줘 — 12월 18일 (금) 대전 가람연수원 특강')
  await q(`delete from pro_messages where (content->'trip'->>'itemId') = $1`, [T1.id])
  await q(`delete from pro_threads where user_id=$1`, [HS.id])
})

test('TP-I-05 날짜가 옮겨지면 「이미 했어요」 카드가 「바뀜」으로 다시 열리고 곧 알림, 메모만 바뀌면 그대로', { skip }, async () => {
  const thread = `t-${id()}`
  const m = model({ ops: [{ ...LECTURE, title: '워크숍', date: '2026-12-21' }], weights: () => TRIP })
  const it = (await AM.fromMail(HS.id, LECTURE_MAIL({ subject: '워크숍 안내', thread }), { deps: { now: NOW, decide: m.decide, json: m.json, trip: m.trip } })).ops[0].item
  await TR.answer(HS, it.id, 'done')
  // notes only: the answer stays, the model is not asked again
  const n = model({ ops: (x) => [{ op: 'update', plan: keyOf(x, '워크숍'), notes: '노트북 지참' }], weights: () => TRIP })
  await AM.fromMail(HS.id, LECTURE_MAIL({ subject: 'Re: 워크숍 안내', thread }), { deps: { now: NOW, decide: n.decide, json: n.json, trip: n.trip } })
  assert.equal(n.calls.trip.length, 0)
  assert.equal((await tripRow(it.id, HS)).state, 'done')
  // the date moves: judged again, the card comes back changed, with a first notice on the new version
  const later = new Date(NOW.getTime() + 3600_000)
  const d = model({ ops: (x) => [{ op: 'update', plan: keyOf(x, '워크숍'), date: '2026-12-23' }], weights: () => TRIP })
  await AM.fromMail(HS.id, LECTURE_MAIL({ subject: 'Re: 워크숍 안내', thread }), { deps: { now: later, decide: d.decide, json: d.json, trip: d.trip } })
  assert.equal(d.calls.trip.length, 1)
  const t = await tripRow(it.id, HS)
  assert.deepEqual([t.state, t.changed, t.version, t.answer], ['open', true, 3, null])
  assert.deepEqual(live(await reminders(it.id)).filter((x) => x.startsWith('trip')), [`trip@${later.toISOString()}`, `trip7@${kst('2026-12-16', '09:00').toISOString()}`,
    `trip3@${kst('2026-12-20', '09:00').toISOString()}`])
  const card = (await TR.tripsOf(HS, { now: later })).find((x) => x.id === it.id)
  assert.equal(card.changed, true)
  const out = (await F.fireDue({ now: later, deps: { memberHere: member } })).filter((x) => x.item === it.id)
  assert.deepEqual(out.map((x) => `${x.slot}:${x.outcome}`), ['trip:sent'])
  assert.match((await notices(HS)).at(-1).description, /약속이 바뀌었어요 — 예약도 확인해 보세요\./)
  // an open card whose plan changes only its notes: still open, its D-n notices on the plan's new version, no first notice again
  const o = model({ ops: (x) => [{ op: 'update', plan: keyOf(x, '워크숍'), notes: '강의 자료는 USB로' }], weights: () => TRIP })
  await AM.fromMail(HS.id, LECTURE_MAIL({ subject: 'Re: 워크숍 안내', thread }), { deps: { now: later, decide: o.decide, json: o.json, trip: o.trip } })
  const rs = (await reminders(it.id)).filter((x) => x.slot.startsWith('trip') && x.version === 4)
  assert.deepEqual(rs.map((x) => x.slot).sort(), ['trip3', 'trip7'])
  assert.equal((await tripRow(it.id, HS)).state, 'open')
})

test('TP-I-06 약속이 취소되면 카드가 끝나고 알림을 거둔다', { skip }, async () => {
  const thread = `t-${id()}`
  const m = model({ ops: [{ ...LECTURE, title: '현장 점검', date: '2026-12-28' }], weights: () => TRIP })
  const it = (await AM.fromMail(HS.id, LECTURE_MAIL({ subject: '현장 점검', thread }), { deps: { now: NOW, decide: m.decide, json: m.json, trip: m.trip } })).ops[0].item
  assert.equal((await tripRow(it.id, HS)).state, 'open')
  const c = model({ ops: (x) => [{ op: 'cancel', plan: keyOf(x, '현장 점검') }] })
  await AM.fromMail(HS.id, LECTURE_MAIL({ subject: 'Re: 현장 점검', thread, text: '현장 점검은 취소되었습니다.' }), { deps: { now: NOW, decide: c.decide, json: c.json, trip: c.trip } })
  assert.equal((await tripRow(it.id, HS)).state, 'ended')
  assert.deepEqual(live(await reminders(it.id)), [])
  assert.ok(!(await TR.tripsOf(HS, { now: NOW })).some((x) => x.id === it.id))
})

test('TP-I-07 대화방의 약속: 사람마다(같은 곳은 판정 한 번) · 이건 아니에요 · 방을 나간 사람', { skip }, async () => {
  await setPlace(HS, SEOUL)
  await setPlace(MT, SEOUL)
  await setPlace(DO, null)
  const R1 = await room([HS, MT, DO], { name: '가람 특강팀' })
  await say(R1, MT, '18일 오전 9시 대전 가람연수원 특강 셋이 같이 가요', 1000)
  const m = model({ ops: [{ ...LECTURE, title: '가람 특강', date: '2026-12-19', for: 'all', message: '#1' }], weights: () => TRIP })
  const r = await RM.readRoom(R1, { now: NOW, decide: m.decide, json: m.json, trip: m.trip })
  const it = r.ops[0].item
  assert.equal(m.calls.trip.length, 2, '평소 있는 곳이 같은 두 사람은 한 번')
  assert.ok(m.calls.trip.some((s) => s.includes('모름 — 글만 보고 판단')))
  assert.ok(m.calls.trip.every((s) => s.includes('문태오: 18일 오전 9시 대전 가람연수원 특강 셋이 같이 가요')), '읽은 글은 방의 대화')
  for (const u of [HS, MT, DO]) assert.equal((await tripRow(it.id, u)).state, 'open', u.name)
  assert.equal((await TR.tripsOf(DO, { now: NOW })).find((x) => x.id === it.id).guess, '평소 계신 곳을 몰라 글만 보고 짐작했어요.')
  assert.equal((await TR.tripsOf(HS, { now: NOW })).find((x) => x.id === it.id).guess, undefined)
  // 「이건 아니에요」: that person's card ends, the others' stay
  await S.dismiss(MT, it.id)
  assert.equal((await tripRow(it.id, MT)).state, 'ended')
  assert.deepEqual(live(await reminders(it.id, MT)), [])
  assert.equal((await tripRow(it.id, HS)).state, 'open')
  // 정다온 leaves the room: her notice is not sent (not hers to see any more), and the next reading ends her card
  await q('update chat_rooms set participants=$2 where id=$1', [R1, JSON.stringify([HS, MT].map(part))])
  const out = (await F.fireDue({ now: NOW, deps: { memberHere: member } })).filter((x) => x.item === it.id && x.slot === 'trip')
  assert.deepEqual(out.map((x) => `${x.user === DO.id ? 'DO' : x.user === HS.id ? 'HS' : 'MT'}:${x.outcome}`).sort(), ['DO:skipped:not_visible', 'HS:sent'])
  assert.deepEqual(await TR.tripsOf(DO, { now: NOW }), [])
  await say(R1, HS, '장소가 대전 가람연수원 별관으로 바뀌었어요', 500)
  const u = model({ ops: [{ op: 'update', plan: 'P1', location: '대전 가람연수원 별관', for: 'some', people: ['M1', 'M2'], message: '#2' }], weights: () => TRIP })
  await RM.readRoom(R1, { now: NOW, decide: u.decide, json: u.json, trip: u.trip })
  assert.equal((await tripRow(it.id, DO)).state, 'ended')
  assert.equal((await tripRow(it.id, HS)).state, 'open')
})

test('TP-I-08 판정이 오지 않으면 unread — 알림 없음, retryMin 뒤 다시 물어 카드, 세 번까지', { skip }, async () => {
  await setPlace(HS, SEOUL)
  const m = model({ ops: [{ ...LECTURE, title: '컨퍼런스', date: '2026-12-29' }], weights: () => null })
  const it = (await AM.fromMail(HS.id, LECTURE_MAIL({ subject: '컨퍼런스' }), { deps: { now: NOW, decide: m.decide, json: m.json, trip: m.trip } })).ops[0].item
  assert.equal(m.calls.weigh.length, 1, '첫 글자 확률이 없으면 보기마다 무게를 묻는다')
  const t0 = await tripRow(it.id, HS)
  assert.deepEqual([t0.state, t0.tries], ['unread', 0])
  assert.match(t0.words, /제목: 컨퍼런스/)
  assert.deepEqual((await reminders(it.id)).filter((x) => x.slot.startsWith('trip')), [])
  // not yet retryMin
  assert.deepEqual((await TR.retryUnread({ now: new Date(), deps: model({ weights: () => TRIP }).trip })).filter((x) => x.id === t0.id), [])
  // later: asked again, from the kept words (JSON this time), and the card comes with its first notice
  await q(`update pro_agenda_trips set updated_at = now() - interval '11 minutes' where id=$1`, [t0.id])
  const again = model({ weights: () => null, weighs: () => TRIP })
  const r = (await TR.retryUnread({ now: new Date(), deps: again.trip })).filter((x) => x.id === t0.id)
  assert.deepEqual(r, [{ id: t0.id, state: 'open' }])
  assert.match(again.calls.weigh[0], /제목: 컨퍼런스/)
  const t1 = await tripRow(it.id, HS)
  assert.deepEqual([t1.state, t1.words, t1.odds.by], ['open', '', 'llm'])
  assert.ok(live(await reminders(it.id)).some((x) => x.startsWith('trip@')))
  // three tries at most
  await q(`update pro_agenda_trips set state='unread', tries=3, updated_at = now() - interval '1 hour' where id=$1`, [t0.id])
  assert.deepEqual((await TR.retryUnread({ now: new Date(), deps: model({ weights: () => TRIP }).trip })).filter((x) => x.id === t0.id), [])
})

test('TP-I-09 약속 알림을 끄면 출장 알림도 거두고, 다시 켜면 D-7 · D-3 만 다시', { skip }, async () => {
  await setPlace(HS, SEOUL)
  const m = model({ ops: [{ ...LECTURE, title: '연말 강연', date: '2026-12-30' }], weights: () => TRIP })
  const it = (await AM.fromMail(HS.id, LECTURE_MAIL({ subject: '연말 강연' }), { deps: { now: NOW, decide: m.decide, json: m.json, trip: m.trip } })).ops[0].item
  assert.deepEqual(live(await reminders(it.id)).filter((x) => x.startsWith('trip')).map((x) => x.split('@')[0]), ['trip', 'trip7', 'trip3'])
  await S.savePrefs(HS, { on: false }, { now: NOW })
  assert.deepEqual(live(await reminders(it.id)), [])
  await S.savePrefs(HS, { on: true }, { now: NOW })
  assert.deepEqual(live(await reminders(it.id)).filter((x) => x.startsWith('trip')).map((x) => x.split('@')[0]), ['trip7', 'trip3'])
  // the card stays meanwhile (an answer, not the settings, ends it)
  assert.ok((await TR.tripsOf(HS, { now: NOW })).some((x) => x.id === it.id))
})
