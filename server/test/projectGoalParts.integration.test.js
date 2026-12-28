// 목표 초안을 나눠 받기(change goals-draft-in-parts) — 실제 DB · 실제 모델 호출 코드(lib/llm.js), 모델 끝점만 가짜: 토큰 한도가 있고 생각도 그 한도에서 쓴다.
//   PG-P-01 한도에 닿아 끊긴 첫 읽기: 같은 크기로 되풀이하지 않고 목표부터 나눠 받는다 · 나머지 반을 못 받아도 초안은 온다
//   PG-P-02 정리는 뼈대와 줄로 나눠 부른다: 정한 모양(strict 스키마) · 동시에 넷까지 · 자료 전체는 한 번만 · 사람이 확인한 목표는 그대로
//   PG-P-03 생각이 한도를 다 쓴 줄은 단계를 나눠 더 넉넉히 다시 받는다 · 뼈대가 끊겨도 나눠 받는다
//   PG-P-04 끝내 못 받은 줄만 빈 채로 초안이 온다 → 그 줄만 다시 → 횟수(사람의 한 시간 횟수에 세지 않음 · 줄마다 세 번까지)
//   PG-P-05 다시 하기가 실패해도, 그동안 서버가 두 번 멈춰도 초안은 그대로다 · 그사이 새로 정리하면 그것이 먼저
//   PG-P-06 서버가 멈추면 다른 서버가 받은 줄 다음부터 잇는다 · 먼저 하던 서버는 더 부르지 않는다
//   PG-P-07 스키마를 받지 않는 모델 · 다른 말로 거절하는 모델에서도 온다
//   PG-P-08 부르는 수의 상한 · 실패한 까닭은 숫자와 종류만 남고 화면에는 가지 않는다
//   PG-P-09 대화에서 찾는 초안도 나눠 받는다 · 줄이 절반도 없으면 남기지 않는다
//   PG-P-10 줄을 쓰는 네 길(정리 · 끊긴 뒤 나눠 받기 · 다시 만들기 · 대화에서 찾은 초안)이 모두 같은 마일스톤의 이름 · 날짜 · 이를 단계와 목표의 마일스톤을 받는다
//           뼈대의 뒤 절반을 못 받으면 아는 것만 넘긴다 · 단계와 어긋나는 마일스톤을 말한 체크는 빠진다 (change goals-draft-milestones-agree)
// Run: cd server && node --test --test-concurrency=1 --test-timeout=120000 test/projectGoalParts.integration.test.js  (needs a local Supabase)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import { breaks, labelOf, limited, partOf, shapeIn } from './fixtures/goalsModel.mjs'

const TENANT = `goalparts-test-${crypto.randomBytes(3).toString('hex')}`
// ---- the endpoint: model.think(label, body) → the tokens it thinks · model.answer(label, body) → its answer, or an HTTP status ----
const model = { think: () => 0, answer: null, refuse: null, hold: null, seen: [], now: 0, most: 0 }
const server = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (d) => { raw += d }).on('end', async () => {
    const b = JSON.parse(raw), js = b.response_format?.json_schema, user = b.messages.at(-1).content
    const send = (code, x) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(x)) }
    if (model.refuse && js) { model.seen.push({ refused: true }); return send(400, { error: { message: model.refuse } }) }
    const schema = js?.schema || shapeIn(user), label = js ? labelOf(js.name) : schema.properties.levels ? `wire_${/이번에 쓸 줄: (\S+)/.exec(user)[1]}` : schema.properties.wires ? 'frame' : schema.properties.found?.type === 'array' ? 'read' : 'start'
    const call = { label, limit: b.max_tokens, format: b.response_format?.type, strict: js?.strict, user, asked: Object.keys(schema.properties), levels: Object.keys(schema.properties.levels?.properties || {}) }
    // (the reading of it all — projectRead.integration.test.js — is answered here, and not counted: these are the tests of what is written after it)
    if (['read', 'merge'].includes(label)) return send(200, limited(JSON.stringify(label === 'read' ? { found: [] } : {}), { limit: b.max_tokens }))
    model.seen.push(call)
    model.now += 1; model.most = Math.max(model.most, model.now)
    await new Promise((ok) => { setTimeout(ok, 15) })
    if (model.hold) await model.hold(label)
    model.now -= 1
    const x = model.answer?.(label, call) ?? (label === 'start' || label.startsWith('start_') ? Object.fromEntries(call.asked.map((k) => [k, FIRST[k]])) : partOf(WHOLE, `goals_${label}`, schema))
    if (typeof x === 'number') return send(x, { error: { message: 'busy' } })
    const bad = breaks(x, schema)
    if (bad) { call.bad = bad; model.bad = `${label} ${bad}` }
    send(200, limited(JSON.stringify(x), { limit: b.max_tokens, thinking: model.think(label, call) }))
  })
})
await new Promise((ok) => { server.listen(0, '127.0.0.1', ok) })
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, { PRO_BACKGROUND: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_CONTEXT_ROUTER_URL: '', PRO_LLM_BASE_URL: `http://127.0.0.1:${server.address().port}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off', PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_LLM_FRONT_MODEL: 'fake' })
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const PG = await import('../lib/projectGoals.js')
const PS = await import('../lib/projectStore.js')
const PMS = await import('../lib/projectMilestones.js')
const J = await import('../lib/projectGoalJobs.js')
const { LANES } = await import('../lib/projectGoalParts.js')
const skip = !(await q('select 1 from pro_project_goal_jobs limit 1').then(() => true, () => false)) && 'no database'
const { rules: R } = await PG.goalsSkill(), P = R.parts, KEYS = R.wires.map((w) => w.key)
J._test.set({ deps: { readFile: async () => '' } })

const src = (quote = '') => ({ from: quote ? 'm1' : '', quote }), KPI = { name: '', unit: '', base: null, target: null, now: null, direction: 'up' }
const PART = (text, quote) => ({ text, ...src(quote), question: '' })
const FIRST = { purpose: PART('회신을 빠르게 한다', '지금은 3일 걸려요'),
  goals: [{ title: '견적을 하루 안에 회신한다', ...src('하루 안에 나가야 합니다'), success: PART('다음 날까지 나간다', '하루 안에 나가야 합니다'), kpi: { ...KPI, name: '회신 시간', unit: '일', base: 3, target: 1, direction: 'down' } }],
  asks: R.interview.map((t) => ({ id: t.id, answer: '', ...src(), question: `${t.id} 을 알려 주세요`, hint: '' })) }
const WHOLE = { found: true, goals: [{ title: '견적을 하루 안에 회신한다', id: 'g1', wire: 'result', milestone: 'k1', kpi: KPI, ...src('하루 안에 나가야 합니다') }],
  wires: Object.fromEntries(R.wires.map((w) => [w.key, { about: `${w.ko}의 뜻`, sources: ['m1'], levels: w.levels.ko.map((_, i) => [`${w.ko} ${i + 1}단계 첫째`, `${w.ko} ${i + 1}단계 둘째`]) }])),
  custom: { title: '결정권자의 만족', view: 'customer', about: '정하는 사람', levels: ['들음', '써 봄', '권함'].map((name) => ({ name, checks: [`${name} 확인`, `${name} 또 확인`] })) },
  stakeholders: [{ role: '구매팀장', wants: '빠른 회신', key: true }], targets: [{ milestone: 'k1', levels: { result: 2, custom: 1 } }],
  evidence: [{ wire: 'opportunity', level: 1, check: 2, from: 'm1', quote: '지금은 3일 걸려요', confidence: 0.9 }] }
// (what the frame answers when the goals are the person's: no words for them)
const frameOf = (x) => ({ ...x, goals: x.goals?.map(({ title: _t, from: _f, quote: _q, ...g }) => g) })
const confirmed = (label, call) => (label.startsWith('frame') ? (({ id, ...x }) => x)(frameOf(partOf(WHOLE, `goals_${label}`, { properties: Object.fromEntries(call.asked.map((k) => [k, {}])) }))) : null)

let me
after(async () => {
  await J._test.idle()
  if (!skip) {
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [me.id])
    for (const t of ['pro_threads', 'pro_team_members', 'pro_profile']) await q(`delete from ${t} where user_id=$1`, [me.id]).catch(() => {})
    await q('delete from pro_project_call_log where tenant_id=$1', [TENANT])
    await q('delete from users where id=$1', [me.id]).catch(() => {})
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  }
  server.close(); await pool.end()
})
async function room() {
  if (!me) {
    me = { id: crypto.randomUUID() }
    await (await import('../lib/tenant.js')).ensureTenantRow(TENANT).catch(() => {})
    await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)', [me.id, `pro-gp-${me.id.slice(0, 8)}@lite.example`, '정하윤', TENANT])
    await q('insert into pro_team_members(tenant_id,user_id,added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, me.id])
  }
  await q('delete from pro_project_call_log where tenant_id=$1', [TENANT])
  Object.assign(model, { think: () => 0, answer: confirmed, refuse: null, hold: null, seen: [], now: 0, most: 0, bad: null })
  Object.defineProperty(config.llm, 'frontModel', { value: `fake-${crypto.randomBytes(3).toString('hex')}`, configurable: true })   // (what a model refused is remembered by its name)
  const tid = (await PS.createProject({ userId: me.id, title: '견적 회신 시범' })).id
  const say = async (role, text) => { await new Promise((ok) => { setTimeout(ok, 2) }); return q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,$2,'text',$3,clock_timestamp())`, [tid, role, { text }]) }
  await say('user', '견적 회신이 지금은 3일 걸려요. 시범이 끝나면 하루 안에 나가야 합니다.')
  for (let i = 0; i < 8; i++) await say(i % 2 ? 'user' : 'agent', `늘 하던 이야기 ${i}`)
  await PMS.addItem(me.id, tid, { title: '시범 보고', date: PMS.addDays(PMS.today(), 14) })
  return tid
}
const look = async (tid) => (await J.read(me.id, tid)).job
const row = async (tid) => (await q('select * from pro_project_goal_jobs where project_id=$1', [tid]))[0]
async function over(tid) { for (let i = 0; i < 800; i++) { const j = await look(tid); if (['done', 'failed'].includes(j?.status)) { await J._test.idle(); return j } await new Promise((ok) => { setTimeout(ok, 20) }) } throw new Error('not over') }
const SET = { kind: 'draft', purpose: '고객을 기다리게 하지 않는다', goals: [{ title: '사람이 고친 목표', success: '하루 안에 나간다', by: 'person' }], answers: [{ id: 'way', text: '매주 만나요' }] }
const go = async (tid, body) => { await J.enqueue(me.id, tid, body); return over(tid) }
const labels = () => model.seen.map((c) => c.label), ofLine = (key) => model.seen.filter((c) => c.label === `wire_${key}`)
const line = (j, key) => j.result.draft.wires.find((w) => w.key === key)

test('PG-P-01 끊긴 첫 읽기는 목표부터 나눠 받는다', { skip }, async () => {
  let tid = await room()
  // half an object: its answer reaches the limit after a long thinking
  model.think = (label) => (label === 'start' ? P.start[0] - 200 : 3000)
  let j = await go(tid, { kind: 'start' })
  assert.equal(j.status, 'done', JSON.stringify(j.error))
  assert.deepEqual(model.seen.map((c) => [c.label, c.limit, c.asked.join()]), [['start', P.start[0], 'purpose,goals,asks'], ['start_goals', P.start[1], 'purpose,goals'], ['start_asks', P.start[1], 'asks']], '같은 크기로 되풀이하지 않는다')
  assert.deepEqual([j.result.purpose.text, j.result.goals.length, j.result.goals[0].kpi.target, j.result.asks.length, model.bad], ['회신을 빠르게 한다', 1, 1, 3, null])
  assert.ok(model.seen[2].user.includes('견적을 하루 안에 회신한다'), '둘째 반은 앞에서 쓴 목표를 보고 쓴다')
  // the thinking used up all of it: nothing came · and the second half does not come either
  tid = await room()
  model.think = (label) => (label === 'start_goals' ? 100 : 1e6)
  j = await go(tid, { kind: 'start' })
  assert.deepEqual([j.status, j.result.goals.length, j.result.asks.every((a) => a.question.length > 5)], ['done', 1, true], '물을 말은 스킬의 것으로')
  // not even the goals: said why
  tid = await room()
  model.think = () => 1e6
  j = await go(tid, { kind: 'start' })
  assert.deepEqual([j.status, j.error.code, labels()], ['failed', 'cut', ['start', 'start_goals']])
  assert.equal((await go(tid, { kind: 'start' })).error.code, 'cut', '다시 하기는 새로 한다')
})

test('PG-P-02 정리는 뼈대와 줄로 나눠, 정한 모양으로 받는다', { skip }, async () => {
  const tid = await room()
  const j = await go(tid, SET)
  assert.equal(j.status, 'done', JSON.stringify(j.error))
  assert.deepEqual([labels()[0], labels().slice(1).sort(), model.bad], ['frame', [...KEYS, 'custom'].map((k) => `wire_${k}`).sort(), null])
  assert.ok(model.seen.every((c) => c.format === 'json_schema' && c.strict === true))
  assert.ok(model.most > 1 && model.most <= P.parallel, `나란히 ${model.most}`)
  const [frame, ...lines] = model.seen
  assert.ok(frame.user.includes('늘 하던 이야기 3') && lines.every((c) => !c.user.includes('늘 하던 이야기 3')), '자료 전체는 뼈대를 쓸 때 한 번만')
  assert.ok(lines.every((c) => ['고객을 기다리게 하지 않는다', '사람이 고친 목표', '하루 안에 나간다', '→ 매주 만나요', '프로덕트(시스템 · 서비스)의 뜻', '지금은 3일 걸려요'].every((x) => c.user.includes(x))), '줄마다 같은 뼈대와 그 줄의 자료')
  const { draft, missing } = j.result, w = (k) => draft.wires.find((x) => x.key === k)
  assert.deepEqual([draft.wires.length, missing, j.result.parts], [8, [], undefined])
  assert.deepEqual(w('team').levels.map((l) => l.checks.map((c) => c.text)), WHOLE.wires.team.levels)
  assert.deepEqual([w('opportunity').levels[0].checks[1].state, w('opportunity').levels[0].checks[1].evidence.text], ['proposed', '지금은 3일 걸려요'])
  assert.deepEqual([draft.goals.map((g) => [g.title, g.by, g.wire, !!g.milestone]), draft.stakeholders[0].wire, Object.values(draft.targets)[0]], [[['사람이 고친 목표', 'person', w('result').id, true]], w('custom').id, { [w('result').id]: 2, [w('custom').id]: 1 }])
  assert.equal((await q('select count(*)::int as n from pro_project_call_log where tenant_id=$1', [TENANT]))[0].n, 1, '사람에게는 한 번')
  // all drafts on this server together: only so many at once
  LANES.atOnce = 2; model.most = 0
  try { await Promise.all([go(await room(), SET), go(tid, { ...SET, purpose: '다시' })]) } finally { LANES.atOnce = 12 }
  assert.equal(model.most, 2)
})

test('PG-P-03 생각이 한도를 다 쓴 줄과 뼈대는 나눠서 더 넉넉히 다시 받는다', { skip }, async () => {
  const tid = await room()
  model.think = (label, c) => (label === 'frame' ? 1e6 : label === 'wire_team' && c.levels.length === 5 ? 1e6 : label === 'wire_way' && c.levels.length === 5 ? P.wire[0] - 30 : 900)
  const j = await go(tid, SET)
  assert.deepEqual([j.status, j.result.missing], ['done', []])
  assert.deepEqual(model.seen.slice(0, 3).map((c) => [c.label, c.limit, c.asked.join()]), [['frame', P.frame[0], 'goals,stakeholders,custom,wires,targets'], ['frame_goals', P.frame[1], 'goals,stakeholders,custom'], ['frame_lines', P.frame[1], 'wires,targets']])
  for (const k of ['team', 'way']) {
    assert.deepEqual(ofLine(k).map((c) => [c.levels.join(), c.limit]), [['l1,l2,l3,l4,l5', P.wire[0]], ['l1,l2,l3', P.wire[1]], ['l4,l5', P.wire[1]]])
    assert.ok(ofLine(k)[2].user.includes(WHOLE.wires[k].levels[2][0]), '위 단계는 아래 단계를 보고 쓴다')
    assert.deepEqual(line(j, k).levels.map((l) => l.checks.map((c) => c.text)), WHOLE.wires[k].levels)
  }
  assert.equal(ofLine('work').length, 1, '온 줄은 다시 부르지 않는다')
})

test('PG-P-04 못 받은 줄만 비고, 그 줄만 다시 한다', { skip }, async () => {
  const tid = await room()
  let broken = ['wire_team', 'wire_custom']
  model.think = (label) => (broken.includes(label) ? 1e6 : 0)
  let j = await go(tid, SET)
  const id = (k) => line(j, k).id
  assert.deepEqual([j.status, j.result.missing.map((m) => [m.id, m.again]).sort()], ['done', [[id('team'), true], [id('custom'), true]].sort()])
  assert.deepEqual(line(j, 'team').levels.map((l) => l.checks.map((c) => c.text)), R.wires.find((w) => w.key === 'team').levels.ko.map((n) => [`「${n}」에 이르렀는지 확인했어요`]), '못 받은 줄도 단계마다 확인할 것이 하나')
  assert.equal(line(j, 'work').levels[0].checks.length, 2)
  // as it is, it can be set
  const before = j.result.draft
  model.seen = []; broken = []
  j = await go(tid, { kind: 'redo', wires: [id('team'), id('work'), 'nothing'] })
  assert.deepEqual([j.status, labels(), j.result.missing.map((m) => m.id)], ['done', ['wire_team'], [id('custom')]], '받은 줄과 모르는 줄은 부르지 않는다')
  assert.deepEqual([line(j, 'team').id, line(j, 'team').levels.map((l) => l.checks.length), j.result.draft.goals, line(j, 'work')], [before.wires.find((w) => w.key === 'team').id, [2, 2, 2, 2, 2], before.goals, before.wires.find((w) => w.key === 'work')], '다른 것은 그대로')
  assert.equal((await q('select count(*)::int as n from pro_project_call_log where tenant_id=$1', [TENANT]))[0].n, 1, '사람의 횟수에 세지 않는다')
  // three times for a line, then no more
  broken = ['wire_custom']
  for (let i = 0; i < P.redos; i++) j = await go(tid, { kind: 'redo', wires: [id('custom')] })
  assert.deepEqual(j.result.missing, [{ id: id('custom'), again: false }])
  model.seen = []
  j = await go(tid, { kind: 'redo', wires: [id('custom')] })
  assert.deepEqual([j.status, model.seen.length], ['done', 0])
  const s = await PG.put(me.id, tid, { doc: j.result.draft, baseId: null })
  assert.deepEqual([s.goals[0].title, s.wires.length], ['사람이 고친 목표', 8], '빈 줄이 있어도 정할 수 있다')
})

test('PG-P-05 다시 하기가 어떻게 끝나도 초안은 그대로다', { skip }, async () => {
  const tid = await room()
  model.think = (label) => (label === 'wire_team' ? 1e6 : 0)
  let j = await go(tid, SET)
  const team = line(j, 'team').id, was = j.result.draft
  await assert.rejects(J.enqueue(crypto.randomUUID(), tid, { kind: 'redo', wires: [team] }), (e) => [403, 404].includes(e.status), '주인만')
  let free; model.hold = () => new Promise((ok) => { free = ok })
  await J.enqueue(me.id, tid, { kind: 'redo', wires: [team] })
  j = await look(tid)
  assert.deepEqual([j.status, j.result.draft, j.result.redo], ['running', was, [team]], '하는 동안에도 초안이 보인다')
  assert.equal((await J.enqueue(me.id, tid, { kind: 'redo', wires: [team] })).job.id, j.id, '두 번 눌러도 하나')
  const asked = async () => { while (model.now === 0) await new Promise((ok) => { setTimeout(ok, 10) }); await new Promise((ok) => { setTimeout(ok, 30) }) }
  await asked()
  // stopped twice while at it
  await q(`update pro_project_goal_jobs set worker='gone', attempts=2, lease_until=now() - interval '1 second' where project_id=$1`, [tid])
  await J._test.sweep()
  j = await look(tid)
  assert.deepEqual([j.status, j.result.draft, j.result.redo, j.result.missing.length], ['done', was, undefined, 1])
  model.hold = null; free(); await J._test.idle()
  // put in order anew while a line is asked for again: that one takes its place
  model.hold = () => new Promise((ok) => { free = ok })
  await J.enqueue(me.id, tid, { kind: 'redo', wires: [team] })
  await asked()
  const old = free
  model.hold = null; model.think = () => 0
  await J.enqueue(me.id, tid, { ...SET, goals: [{ title: '또 고친 목표', by: 'person' }] })
  j = await over2(tid); old()
  assert.deepEqual([j.status, j.result.draft.goals[0].title, j.result.missing], ['done', '또 고친 목표', []])
  await J._test.idle()
  await q('delete from pro_project_goal_jobs where project_id=$1', [tid])
  await assert.rejects(J.enqueue(me.id, tid, { kind: 'redo', wires: [team] }), (e) => e.status === 409 && e.code === 'gone')
})

test('PG-P-06 멈춘 서버가 받은 줄 다음부터 잇는다', { skip }, async () => {
  const tid = await room()
  let frees = []
  const early = ['frame', 'wire_opportunity', 'wire_stakeholders']
  model.hold = (label) => (early.includes(label) ? null : new Promise((ok) => { frees.push(ok) }))
  await J.enqueue(me.id, tid, SET)
  for (let i = 0; i < 300 && ((await look(tid)).progress?.done !== 2 || frees.length < P.parallel); i++) await new Promise((ok) => { setTimeout(ok, 20) })
  const at = await look(tid)
  assert.equal(Object.keys((await row(tid)).result.parts.lines).length, 2)
  assert.deepEqual([at.progress.step, at.progress.done, at.progress.total, at.result], ['lines', 2, 8, undefined])
  // that server is taken for dead, and the work taken up again (here: by this one)
  await q(`update pro_project_goal_jobs set worker='gone', lease_until=now() - interval '1 second' where project_id=$1`, [tid])
  const n = model.seen.length
  model.hold = null
  await J.tick()
  const j = await over2(tid)
  assert.deepEqual([j.status, j.result.missing, line(j, 'opportunity').levels[0].checks[0].text], ['done', [], '기회 1단계 첫째'])
  const later = labels().slice(n)
  assert.ok(!later.some((l) => early.includes(l)) && later.length === 6, later.join())
  frees.forEach((f) => f()); await J._test.idle()
  assert.equal(model.seen.length, n + 6, '먼저 하던 쪽은 더 부르지 않는다')
})
async function over2(tid) { for (let i = 0; i < 800; i++) { const j = await look(tid); if (['done', 'failed'].includes(j.status)) return j; await new Promise((ok) => { setTimeout(ok, 20) }) } throw new Error('not over') }

test('PG-P-07 스키마를 받지 않는 모델에서도 온다', { skip }, async () => {
  for (const refuse of ["'response_format.type' must be 'json_object' or 'text', not json_schema", 'this argument is not supported here']) {
    const tid = await room()
    model.refuse = refuse
    const j = await go(tid, SET)
    assert.deepEqual([j.status, j.result.missing], ['done', []], refuse)
    const answered = model.seen.filter((c) => !c.refused)
    assert.ok(answered.length === 9 && answered.every((c) => c.format === 'json_object' && c.user.includes('"additionalProperties":false')), '모양은 글로 간다')
  }
  // the draft found in the talk: the same, though nothing else is asked twice there
  const tid = await room()
  model.answer = null; model.refuse = 'this argument is not supported here'
  const s = await PG.fill({ user: me, threadId: tid })
  assert.deepEqual([s.doc.draft.goals.length, s.doc.draft.wires.length], [1, 8])
})

test('PG-P-08 부르는 수에는 상한이 있고, 실패한 까닭은 숫자와 종류만 남는다', { skip }, async () => {
  const tid = await room()
  model.answer = (label, c) => (label.startsWith('wire_') ? 500 : confirmed(label, c))
  let j = await go(tid, SET)
  assert.deepEqual([j.status, j.result.missing.length, model.seen.length], ['done', 8, 17], '빠른 실패는 줄마다 한 번 더')
  model.answer = confirmed; model.seen = []
  model.think = (label) => (label.startsWith('wire_') ? 1e6 : 0)
  const cap = R.parts.calls.draft
  R.parts.calls.draft = 5
  try { j = await go(tid, { ...SET, purpose: '둘째' }) } finally { R.parts.calls.draft = cap }
  assert.ok(model.seen.length <= 5 && j.result.missing.length === 8, `${model.seen.length}`)
  const kept = await row(tid), [f] = kept.progress.fails
  assert.deepEqual([f.why, f.limit, f.out, f.thinking, f.finish, Object.keys(f).sort()], ['cut', P.wire[0], P.wire[0], P.wire[0], 'length', ['call', 'finish', 'limit', 'ms', 'out', 'thinking', 'why']])
  assert.ok(!JSON.stringify(kept.progress).includes('견적') && !JSON.stringify(j).includes('fails'), '글은 남기지 않고, 화면에도 보내지 않는다')
  // failed altogether: kept too
  const t2 = await room()
  model.think = () => 1e6
  j = await go(t2, SET)
  assert.deepEqual([j.status, j.error.code, (await row(t2)).progress.fails.map((x) => x.call), JSON.stringify(j).includes('fails')], ['failed', 'cut', ['frame', 'frame_goals'], false])
})

test('PG-P-09 대화에서 찾는 초안도 나눠 받는다', { skip }, async () => {
  let tid = await room()
  model.answer = null
  model.think = (label) => (label === 'frame' || label === 'wire_team' ? 1e6 : 0)
  let s = await PG.fill({ user: me, threadId: tid })
  assert.deepEqual([s.doc.draft.goals.map((g) => g.title), s.doc.draft.wires.length, labels().slice(0, 3)], [['견적을 하루 안에 회신한다'], 8, ['frame', 'frame_goals', 'frame_lines']])
  assert.equal(s.doc.draft.goals[0].from.text, '하루 안에 나가야 합니다')
  // nothing clear in it: one call
  tid = await room()
  model.answer = (label) => (label === 'frame' ? { ...partOf(WHOLE, 'goals_frame', { properties: Object.fromEntries(model.seen.at(-1).asked.map((k) => [k, {}])) }), found: false } : null)
  s = await PG.fill({ user: me, threadId: tid })
  assert.deepEqual([s.doc.draft, labels()], [undefined, ['frame']])
  // most of its lines did not come: not shown as found
  tid = await room()
  model.answer = (label) => (label.startsWith('wire_') && label !== 'wire_team' ? 500 : null)
  s = await PG.fill({ user: me, threadId: tid })
  assert.deepEqual([s?.doc?.draft, model.seen.length], [undefined, 9], '아무도 기다리지 않으므로 다시 부르지 않는다')
  PG._test.failedUntil.clear()
})

test('PG-P-10 줄마다 마일스톤의 날짜와 이를 단계, 목표의 마일스톤을 받는다', { skip }, async () => {
  const day = (n) => PMS.addDays(PMS.today(), n), K1 = `k1 · ${day(14)} · 시범 보고`, K2 = `k2 · ${day(40)} · 마지막 보고`
  const two = async () => { const tid = await room(); await PMS.addItem(me.id, tid, { title: '마지막 보고', date: day(40) }); return tid }
  const whole = { ...WHOLE, goals: [{ ...WHOLE.goals[0], milestone: 'k2' }], targets: [{ milestone: 'k1', levels: { result: 2, team: 1 } }, { milestone: 'k2', levels: { result: 4, team: 3 } }] }
  const answer = (label, call) => (label.startsWith('frame') ? partOf(whole, `goals_${label}`, { properties: Object.fromEntries(call.asked.map((k) => [k, {}])) }) : null)
  const mine = (label, call) => (label.startsWith('frame') ? (({ id, ...x }) => x)(frameOf(answer(label, call))) : null)
  const levels = R.wires.find((w) => w.key === 'team').levels.ko
  // what every call that writes a line must hold, whichever way it was asked for
  const holds = (c, title, why) => {
    assert.ok(c.user.includes(`다가오는 마일스톤:\n- ${K1}\n- ${K2}`), `${why}: 이름과 날짜`)
    assert.match(c.user, new RegExp(`- ${title}\n(  .*\n)*  마일스톤: ${K2}`), `${why}: 목표의 마일스톤`)
  }
  const dated = (c, why) => assert.ok(c.user.includes([`l1 ${levels[0]} — ${K1}까지`, `l2 ${levels[1]} — ${K2}까지`, `l3 ${levels[2]} — ${K2}까지`, `l4 ${levels[3]} — 마지막 마일스톤 뒤(날짜 없음)`].join('\n')), `${why}: 이를 단계`)
  // 1 · 2 — put in order; 「팀」 is cut, and asked for in halves, which do not come either
  const tid = await two()
  model.answer = mine
  model.think = (label) => (label === 'wire_team' ? 1e6 : 0)
  let j = await go(tid, SET)
  const wires = model.seen.filter((c) => c.label.startsWith('wire_'))
  assert.ok(wires.length > 8)
  for (const c of wires) holds(c, '사람이 고친 목표', c.label)
  for (const c of ofLine('team')) dated(c, c.levels.join())
  assert.deepEqual(ofLine('team').map((c) => c.levels.length), [5, 3])
  assert.ok(ofLine('work')[0].user.includes('이 줄은 단계마다의 날짜를 정하지 않았다'), '뼈대가 정하지 않은 줄')
  assert.deepEqual([j.result.draft.goals[0].title, j.result.draft.goals[0].by], ['사람이 고친 목표', 'person'], '목표의 말은 그대로')
  // 3 — asked for again, whole and then in halves
  model.seen = []
  model.think = (label, c) => (c.levels.length === 5 ? 1e6 : 0)
  j = await go(tid, { kind: 'redo', wires: [line(j, 'team').id] })
  assert.deepEqual([j.result.missing, ofLine('team').map((c) => c.levels.join())], [[], ['l1,l2,l3,l4,l5', 'l1,l2,l3', 'l4,l5']])
  for (const c of model.seen) { holds(c, '사람이 고친 목표', '다시 만들기'); dated(c, '다시 만들기') }
  // 4 — found in the talk
  const t2 = await two()
  Object.assign(model, { answer, think: () => 0 })
  const s = await PG.fill({ user: me, threadId: t2 })
  assert.equal(s.doc.draft.wires.length, 8)
  for (const c of model.seen.filter((x) => x.label.startsWith('wire_'))) holds(c, '견적을 하루 안에 회신한다', '대화에서 찾은 초안')
  dated(ofLine('team')[0], '대화에서 찾은 초안')
  // the frame's second half did not come: the names, the dates and the goal's milestone are still said, the levels' are not made up
  const t3 = await two()
  const say = (list) => list.map(([text, milestone]) => ({ text, milestone }))
  Object.assign(model, { answer: (label, c) => (label !== 'wire_team' ? mine(label, c) : { levels: { l1: say([['마지막 보고 전에 정했다', 'k2'], ['없는 날까지 했다', 'k7']]), l2: say([['함께 했다', '']]), l3: say([['함께 봤다', 'k1']]), l4: say([['넓혔다', '']]), l5: say([['마쳤다', '']]) }, evidence: [] }), think: (label) => (['frame', 'frame_lines'].includes(label) ? 1e6 : 0) })
  j = await go(t3, SET)
  assert.deepEqual([j.status, j.result.missing, j.result.draft.targets], ['done', [], {}])
  for (const c of model.seen.filter((x) => x.label.startsWith('wire_'))) { holds(c, '사람이 고친 목표', '반쪽 뼈대'); assert.ok(c.user.includes('이 줄은 단계마다의 날짜를 정하지 않았다')) }
  assert.deepEqual(line(j, 'team').levels.slice(0, 3).map((l) => l.checks.map((c) => c.text)), [['마지막 보고 전에 정했다'], ['함께 했다'], ['함께 봤다']], '견줄 날짜가 없으면 있는 마일스톤은 두고 없는 것만 뺀다')
  // an endpoint that does not keep to the schema: a check that names a milestone its level is not due by is left out, the rest stay
  const t4 = await two()
  Object.assign(model, { think: () => 0, answer: (label, c) => (label !== 'wire_team' ? mine(label, c) : { levels: { l1: say([['첫 보고까지 정했다', 'k1'], ['마지막 보고까지 정했다', 'k2']]), l2: say([['없는 날까지 했다', 'k7'], ['함께 했다', '']]), l3: say([['함께 봤다', 'k2']]), l4: say([['마지막 보고까지 넓혔다', 'k2']]), l5: say([['마쳤다', '']]) }, evidence: [] }) })
  j = await go(t4, SET)
  assert.deepEqual(line(j, 'team').levels.map((l) => l.checks.map((c) => c.text)), [['첫 보고까지 정했다'], ['함께 했다'], ['함께 봤다'], [`「${levels[3]}」에 이르렀는지 확인했어요`], ['마쳤다']])
  assert.ok(!JSON.stringify(j.result.draft.wires).includes('"milestone"'), '맞춰 보는 데만 쓰고 저장하지 않는다')
  // moved after the draft was made: asked for again, the line is written to the day it is on now
  const t6 = await two()
  Object.assign(model, { answer: mine, think: (label) => (label.startsWith('wire_team') ? 1e6 : 0) })
  j = await go(t6, SET)
  assert.deepEqual(j.result.missing.length, 1)
  const last = (await PMS.rowOf(me.id, t6)).list.items.find((x) => x.title === '마지막 보고')
  await PMS.editItem(me.id, t6, last.id, { title: last.title, date: day(50) })
  Object.assign(model, { seen: [], think: () => 0 })
  j = await go(t6, { kind: 'redo', wires: [line(j, 'team').id] })
  assert.deepEqual(j.result.missing, [])
  assert.ok(ofLine('team')[0].user.includes(`l2 ${levels[1]} — k2 · ${day(50)} · 마지막 보고까지`), '다시 만들 때의 날짜')
  // no milestone ahead: nothing about one is asked or said
  const t5 = (await PS.createProject({ userId: me.id, title: '날짜 없는 시범' })).id
  await q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'user','text',$2,clock_timestamp())`, [t5, { text: '견적 회신이 지금은 3일 걸려요. 시범이 끝나면 하루 안에 나가야 합니다.' }])
  Object.assign(model, { seen: [], bad: null, answer: (label, c) => { const x = mine(label, c); return x && { ...x, goals: x.goals.map((g) => ({ ...g, milestone: '' })) } } })
  j = await go(t5, SET)
  assert.deepEqual([j.status, j.result.missing, model.bad], ['done', [], null])
  assert.deepEqual(model.seen.filter((x) => x.label.startsWith('wire_')).flatMap((c) => c.user.match(/.{0,60}(마일스톤|"milestone").{0,20}/g) || []), [])
})
