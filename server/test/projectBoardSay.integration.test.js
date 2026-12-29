// 목표 보드를 말로 고치기 · 되돌리기 · 맡기기를 실제 DB 와 HTTP 로 (change goals-board 4.4 · 4.5 · 4.7; lib/projectBoardSay.js, routes/projectBoard.js · projectChanges.js).
//   GBS-I-01 말 → 연산: 아무것도 쓰지 않고, 돌려준 연산을 저장하면 via 'words' 로 남고, 한 번에 되돌린다
//   GBS-I-02 누가: 주인 · 맡은 사람은 되고, 함께하는 사람은 403, 모르는 사람은 404, 거둔 뒤에는 403 — 모델을 부르기 전에
//   GBS-I-03 판 번호 · 빈 말 · 긴 말 · 목표를 정하기 전 · 모델이 답하지 못함 · 한도
//   GBS-I-04 겹쳐 고침: 말하는 사이 다른 사람이 저장하면 돌려준 연산은 옛 판으로 저장되지 않는다
//   GBS-I-05 방의 칩: 저장한 계획은 주인과 지금 맡은 사람만 되돌릴 수 있다고 말하고, 서버도 그렇게 막는다. 다른 기록은 전과 같다
//   GBS-I-06 정하기 전 초안에서: 화면의 연산을 함께 받아 그 위에서 판단하고 아무것도 쓰지 않는다 · 받은 연산도 저장할 때와 같이 확인한다 · 주인만
//   GBS-I-07 초안이 더한 줄: 정하면 그 줄과 줄에 놓인 목표가 남고, 통째로 되돌린다 · 확인할 것이 없는 줄은 거절
//   GBS-I-08 저장 한 번에 칩 하나 — 무엇이 몇 개 들었든. 말 · 다시 읽기 · 화면이 같다. 바뀐 것이 없으면 칩도 없다
//   GBS-I-09 방의 대화에서: 카드가 먼저, 「저장」해야 저장된다 · 되물음 · 취소 · 두 번 누름 · 그사이 바뀜 → 다시 보기 · 남의 카드는 404
//   GBS-I-11 저장하던 서버가 멈춘 카드: 2분 안에는 409, 뒤에는 다시 눌러 저장 · 이미 저장됐으면 그사이 바뀜 · 취소했다고 하지 않는다
//   GBS-I-10 그 도구는 목표를 정한 프로젝트에서만 라우터에 있다
// Run: cd server && node --test --test-concurrency=1 --test-timeout=180000 test/projectBoardSay.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import express from 'express'

const rid = crypto.randomBytes(3).toString('hex'), TENANT = `say-${rid}`
delete process.env.PRO_TENANT_FROM_HEADER
// the model: an endpoint that answers what the test put, and keeps what it was asked
let answer = null
const heard = []
const llm = http.createServer((req, res) => {
  let body = ''
  req.on('data', (d) => { body += d }).on('end', () => {
    heard.push(JSON.parse(body))
    if (answer === null) { res.statusCode = 400; return res.end('{"error":{"message":"no"}}') }
    res.setHeader('content-type', 'application/json')
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify(answer) }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1 } }))
  })
}).listen(0, '127.0.0.1')
await new Promise((ok) => { llm.once('listening', ok) })
Object.assign(process.env, { PRO_BACKGROUND: '0', PRO_TENANT_ID: TENANT, PRO_ONTOLOGY_BOLT_URL: '', PRO_CONTEXT_ROUTER_URL: '', PRO_MEMENTO_URL: 'http://127.0.0.1:9', PRO_JUDGE_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9',
  PRO_LLM_BASE_URL: `http://127.0.0.1:${llm.address().port}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off' })
const { q, pool } = await import('../lib/supa.js')
const { ensureTenantRow } = await import('../lib/tenant.js')
const PS = await import('../lib/projectStore.js')
const PG = await import('../lib/projectGoals.js')
const PMS = await import('../lib/projectMilestones.js')
const { material } = await import('../lib/projectBoardSay.js')
const { projectBoardRoutes } = await import('../routes/projectBoard.js')
const { projectChangeRoutes } = await import('../routes/projectChanges.js')
const [there] = await q(`select to_regclass('public.pro_project_initiatives') as t`).catch(() => [null])
const skip = !there ? 'no database' : !there.t && '107_goals_board is not applied here'

const people = [], app = express(), auth = (req, _res, next) => { req.user = { id: req.get('x-user') }; next() }
app.use(express.json({ limit: '2mb' }))
app.use('/api', projectBoardRoutes(auth))
app.use('/api', projectChangeRoutes(auth))
const server = app.listen(0, '127.0.0.1')
await new Promise((ok) => { server.once('listening', ok) })
after(async () => {
  const ids = people.map((u) => u.id)
  await q('delete from pro_threads where user_id = any($1::uuid[])', [ids]).catch(() => {})
  for (const t of ['pro_project_call_log', 'pro_team_members', 'users']) await q(`delete from ${t} where tenant_id = $1`, [TENANT]).catch(() => {})
  await q('delete from pro_profile where user_id = any($1::uuid[])', [ids]).catch(() => {})
  await q('delete from tenants where id = $1', [TENANT]).catch(() => {})
  await Promise.all([server, llm].map((s) => new Promise((ok) => { s.close(ok); s.closeAllConnections() })))
  await pool.end()
})
const call = async (u, method, url, body) => { const r = await fetch(`http://127.0.0.1:${server.address().port}/api/threads/${url}`, { method, headers: { 'x-user': u.id, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, ...(await r.json()) } }
const sees = (r) => [r.status, r.code]
async function person(name) {
  const u = { id: crypto.randomUUID(), name, email: `gbs-${crypto.randomBytes(4).toString('hex')}@lite.example` }
  people.push(u)
  await ensureTenantRow(TENANT).catch(() => {})
  await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)', [u.id, u.email, name, TENANT])
  await q('insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing', [u.id, name, u.email])
  await q('insert into pro_team_members(tenant_id,user_id,added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, u.id])
  return u
}
const join = (tid, u, owner) => q(`insert into pro_project_members(thread_id,user_id,state,invited_by,answered_at,tenant_id) values ($1,$2,'accepted',$3,now(),$4)`, [tid, u.id, owner.id, TENANT])
// a project of 다온유통 with its goals set and two people in it, the first of whom keeps the plan
async function team() {
  const owner = await person('정하윤'), planner = await person('한서준'), member = await person('윤가람'), stranger = await person('모르는 이')
  const tid = (await PS.createProject({ userId: owner.id, title: '스마트 창고 전환 시범' })).id
  await PMS.addItem(owner.id, tid, { title: '1차 시연', date: PMS.addDays(PMS.today(), 14) })
  await PMS.addItem(owner.id, tid, { title: '2차 시연', date: PMS.addDays(PMS.today(), 40) })
  const { rules: R } = await PG.goalsSkill()
  const ops = R.wires.flatMap((w) => w.levels.ko.map((_, i) => ({ op: 'add_check', id: `new:${w.key}-${i + 1}`, wire: w.key, level: i + 1, text: `${w.ko} ${i + 1}단계에 이르렀다` })))
  await PG.put(owner.id, tid, { doc: { goals: [{ title: '검수를 네 시간 안에 끝낸다', wire: 'result' }] }, board: { ops } })
  await join(tid, planner, owner); await join(tid, member, owner)
  assert.equal((await call(owner, 'PUT', `${tid}/board/planners`, { userIds: [planner.id] })).status, 200)
  const board = await call(owner, 'GET', `${tid}/board`)
  return { owner, planner, member, stranger, tid, board }
}
const op = (o) => ({ item: null, wire: null, level: null, fields: [], ...o })
const rows = (tid) => q(`select (select count(*)::int from pro_project_changes where project_id=$1) as changes, (select count(*)::int from pro_messages where thread_id=$1) as messages`, [tid]).then((r) => r[0])

test('GBS-I-01 말은 연산이 될 뿐 저장되지 않고, 확인한 뒤에 저장한다', { skip }, async () => {
  const { owner, tid, board } = await team(), was = await rows(tid), second = board.milestones.find((m) => m.title === '2차 시연')
  answer = { ops: [op({ op: 'set_target', item: 'm2', wire: 'w4', level: 3 }), op({ op: 'add_check', item: 'n1', wire: 'w4', level: 3, fields: [{ name: 'text', value: '하루 입고량을 검수한다' }] })], asks: [], note: '2차 시연까지 이를 단계를 옮기고 하나를 더할게요.' }
  const said = await call(owner, 'POST', `${tid}/board/say`, { text: '두 번째 마일스톤을 쓸 수 있음까지로 옮기고 하루 입고량 검수를 더해 줘', rev: board.rev })
  assert.deepEqual([said.status, said.note, said.asks, said.ops[0]], [200, answer.note, undefined, { op: 'set_target', milestone: second.id, wire: board.wires.find((w) => w.key === 'result').id, level: 3 }], said.error)
  assert.deepEqual([await rows(tid), (await call(owner, 'GET', `${tid}/board`)).rev], [was, board.rev], '아무것도 쓰지 않았다')
  const sent = heard.at(-1)
  assert.ok(sent.messages.at(-1).content.includes('하루 입고량 검수를 더해 줘') && sent.response_format.type === 'json_schema')
  const saved = await call(owner, 'POST', `${tid}/board/ops`, { rev: board.rev, ops: said.ops, via: 'words' })
  assert.deepEqual([saved.status, saved.targets[second.id][said.ops[0].wire]], [200, 3], saved.error)
  const [c] = await q('select detail from pro_project_changes where id=$1', [saved.saved.change])
  assert.equal(c.detail.via, 'words')
  const back = await call(owner, 'POST', `${tid}/board/revert`, { changeId: saved.saved.change })
  assert.deepEqual([back.status, back.targets, back.wires.map((w) => w.levels.map((l) => l.checks.length))], [200, board.targets, board.wires.map((w) => w.levels.map((l) => l.checks.length))])
  // it asks when it is not sure, and then there is nothing to lay on the board
  answer = { ops: [], asks: [{ text: '어느 마일스톤인가요?', options: ['m1', 'm2'].map((item) => ({ text: '', wire: null, level: null, item })) }], note: '' }
  const asked = await call(owner, 'POST', `${tid}/board/say`, { text: '시연을 쓸 수 있음까지로', rev: back.rev })
  assert.deepEqual([asked.status, asked.ops, asked.asks[0].options], [200, [], ['「1차 시연」', '「2차 시연」']])
})

test('GBS-I-02 누가 말로 고칠 수 있는가', { skip }, async () => {
  const { owner, planner, member, stranger, tid, board } = await team(), rename = op({ op: 'rename_wire', wire: 'w4', fields: [{ name: 'title', value: '창고 시스템' }] })
  answer = { ops: [op({ op: 'set_target', item: 'm1', wire: 'w5', level: 2 })], asks: [], note: '옮길게요.' }
  const words = { text: '1차 시연을 준비됨까지로', rev: board.rev }, n = heard.length
  assert.deepEqual([sees(await call(member, 'POST', `${tid}/board/say`, words)), (await call(stranger, 'POST', `${tid}/board/say`, words)).status], [[403, 'not_planner'], 404])
  assert.equal(heard.length, n, '모델에 보내지 않았다')
  const said = await call(planner, 'POST', `${tid}/board/say`, words)
  assert.deepEqual([said.status, said.ops.length], [200, 1])
  // what the plan's keeper may not do is not offered either — and the save refuses it whatever the page sends
  answer = { ops: [rename], asks: [], note: '이름을 바꿀게요.' }
  const no = await call(planner, 'POST', `${tid}/board/say`, { text: '프로덕트 줄 이름을 창고 시스템으로', rev: board.rev })
  assert.deepEqual([no.status, no.ops], [200, []])
  assert.ok(no.note.includes('주인만'))
  assert.deepEqual(sees(await call(planner, 'POST', `${tid}/board/ops`, { rev: board.rev, ops: [{ op: 'rename_wire', wire: 'result', title: '창고 시스템' }] })), [403, 'owner_only'])
  assert.deepEqual([sees(await call(member, 'POST', `${tid}/board/ops`, { rev: board.rev, ops: said.ops })), sees(await call(planner, 'PUT', `${tid}/board/planners`, { userIds: [planner.id, member.id] }))], [[403, 'not_planner'], [403, 'not_owner']])
  assert.equal((await call(owner, 'PUT', `${tid}/board/planners`, { userIds: [] })).status, 200)
  assert.deepEqual([sees(await call(planner, 'POST', `${tid}/board/say`, words)), sees(await call(planner, 'POST', `${tid}/board/ops`, { rev: board.rev, ops: said.ops })), (await call(planner, 'GET', `${tid}/board`)).canPlan], [[403, 'not_planner'], [403, 'not_planner'], false])
})

test('GBS-I-03 하지 못할 때', { skip }, async () => {
  const { owner, tid, board } = await team(), say = (b) => call(owner, 'POST', `${tid}/board/say`, { rev: board.rev, ...b })
  const n = heard.length
  assert.deepEqual([sees(await say({ text: ' ' })), sees(await say({ text: '가'.repeat(1001) })), sees(await say({ text: '옮겨 줘', rev: crypto.randomUUID() })), sees(await say({ text: '옮겨 줘', rev: null }))], [[400, 'no_text'], [400, 'too_long'], [409, 'stale'], [409, 'stale']])
  const bare = (await PS.createProject({ userId: owner.id, title: '새 프로젝트' })).id
  assert.deepEqual(sees(await call(owner, 'POST', `${bare}/board/say`, { text: '옮겨 줘', rev: null })), [409, 'not_set'])
  assert.equal(heard.length, n, '모델에 보내지 않았다')
  answer = null
  const off = await say({ text: '옮겨 줘' })
  assert.deepEqual([sees(off), off.ops], [[503, 'model'], undefined])
  await q(`insert into pro_project_call_log(tenant_id, user_id, kind, at) select $1, $2, $3, now() from generate_series(1, 30)`, [TENANT, owner.id, 'skills'])
  assert.deepEqual(sees(await say({ text: '옮겨 줘' })), [503, 'model'], '스킬 찾기의 수와 섞이지 않는다')
  await q(`insert into pro_project_call_log(tenant_id, user_id, kind, at) select $1, $2, $3, now() from generate_series(1, 30)`, [TENANT, owner.id, 'say'])
  const over = await say({ text: '옮겨 줘' })
  assert.deepEqual([sees(over), over.retryAfter > 0], [[429, 'limit'], true])
})

test('GBS-I-04 말하는 사이 다른 사람이 저장하면', { skip }, async () => {
  const { owner, planner, tid, board } = await team(), work = board.wires.find((w) => w.key === 'work')
  answer = { ops: [op({ op: 'remove_check', item: [...material(board).refs].find(([, r]) => r.id === work.levels[0].checks[0].id)[0] })], asks: [], note: '뺄게요.' }
  const said = await call(planner, 'POST', `${tid}/board/say`, { text: '일의 첫 확인할 것을 빼 줘', rev: board.rev })
  assert.equal(said.ops[0].check, work.levels[0].checks[0].id)
  const theirs = await call(owner, 'POST', `${tid}/board/ops`, { rev: board.rev, ops: [{ op: 'edit_check', check: work.levels[0].checks[0].id, text: '주인이 고친 글' }] })
  assert.equal(theirs.status, 200)
  assert.deepEqual(sees(await call(planner, 'POST', `${tid}/board/ops`, { rev: board.rev, ops: said.ops, via: 'words' })), [409, 'stale'])
  const now = await call(planner, 'GET', `${tid}/board`)
  assert.equal(now.wires.find((w) => w.key === 'work').levels[0].checks[0].text, '주인이 고친 글')
})

test('GBS-I-05 방의 칩에서 되돌리기', { skip }, async () => {
  const { owner, planner, member, stranger, tid, board } = await team(), work = board.wires.find((w) => w.key === 'work')
  const saved = await call(owner, 'POST', `${tid}/board/ops`, { rev: board.rev, ops: [{ op: 'edit_check', check: work.levels[0].checks[0].id, text: '고친 글' }] }), plan = saved.saved.change
  const chip = (await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'assistant','chip',$2) returning id`, [tid, { projectChange: { changeId: plan } }]))[0].id
  const [{ id: set }] = await q(`select id from pro_project_changes where project_id=$1 and subject='goals' and kind='set'`, [tid])
  const may = async (u) => { const r = await call(u, 'GET', `${tid}/project-changes?ids=${plan},${set}`); return r.changes ? [plan, set].map((id) => r.changes.find((c) => c.id === id).revertable) : r.status }
  assert.deepEqual([await may(planner), await may(member), await may(stranger)], [[true, false], [false, false], 404])
  assert.equal((await may(owner))[0], true)
  assert.deepEqual([sees(await call(member, 'POST', `${tid}/board/revert`, { chipId: chip })), (await call(stranger, 'POST', `${tid}/board/revert`, { chipId: chip })).status], [[403, 'not_planner'], 404])
  const back = await call(planner, 'POST', `${tid}/board/revert`, { chipId: chip })
  assert.deepEqual([back.status, back.wires.find((w) => w.key === 'work').levels[0].checks[0].text], [200, '일 1단계에 이르렀다'], back.error)
  assert.deepEqual(sees(await call(planner, 'POST', `${tid}/board/revert`, { chipId: chip })), [409, 'already'])
  // one the keeper of the plan saved is not theirs to take back once the plan was taken from them
  const mine = await call(planner, 'POST', `${tid}/board/ops`, { rev: back.rev, ops: [{ op: 'edit_check', check: work.levels[1].checks[0].id, text: '맡은 사람이 고친 글' }] })
  await call(owner, 'PUT', `${tid}/board/planners`, { userIds: [] })
  const after = await call(planner, 'GET', `${tid}/project-changes?ids=${mine.saved.change}`)
  assert.equal(after.changes[0].revertable, false)
  assert.deepEqual(sees(await call(planner, 'POST', `${tid}/board/revert`, { changeId: mine.saved.change })), [403, 'not_planner'])
})

const chips = (tid) => q(`select content from pro_messages where thread_id=$1 and kind='chip' and content->'projectChange' is not null order by created_at`, [tid]).then((r) => r.map((x) => x.content))
const SAFE = [{ op: 'add_wire', id: 'new:safe', title: '안전', view: 'work', levels: ['앎', '배움', '이어짐'], by: 'assistant' }, { op: 'add_check', id: 'new:safe-1', wire: 'new:safe', level: 1, text: '위험한 자리를 적었다', by: 'assistant' }]
const BASE = async () => (await PG.goalsSkill()).rules.wires.flatMap((w) => w.levels.ko.map((_, i) => ({ op: 'add_check', id: `new:${w.key}-${i + 1}`, wire: w.key, level: i + 1, text: `${w.ko} ${i + 1}단계에 이르렀다`, by: 'assistant' })))
async function bare() {
  const owner = await person('정하윤'), member = await person('윤가람'), tid = (await PS.createProject({ userId: owner.id, title: '새 창고' })).id
  await PMS.addItem(owner.id, tid, { title: '1차 시연', date: PMS.addDays(PMS.today(), 14) })
  await join(tid, member, owner)
  return { owner, member, tid, ops: [...await BASE(), ...SAFE] }
}

test('GBS-I-06 정하기 전 초안에서 말로 고친다', { skip }, async () => {
  const { owner, member, tid, ops } = await bare(), say = (u, b) => call(u, 'POST', `${tid}/board/say`, { rev: null, ops, ...b }), was = await rows(tid)
  // (w8: the row the draft put in)
  answer = { ops: [op({ op: 'set_target', item: 'm1', wire: 'w8', level: 2 }), op({ op: 'add_check', item: 'n1', wire: 'w8', level: 2, fields: [{ name: 'text', value: '장비 교육을 받았다' }] })], asks: [], note: '더할게요.' }
  const r = await say(owner, { text: '안전은 1차 시연까지 배움으로 하고 장비 교육을 더해 줘' })
  assert.deepEqual([r.status, r.ops.map((o) => [o.op, o.wire])], [200, [['set_target', 'new:safe'], ['add_check', 'new:safe']]], r.error)
  assert.ok(heard.at(-1).messages.at(-1).content.includes('위험한 자리를 적었다'))
  assert.deepEqual([await rows(tid), (await call(owner, 'GET', `${tid}/board`)).empty], [was, true], '아무것도 쓰지 않았다')
  const n = heard.length, stranger = await person('모르는 이')
  assert.deepEqual([sees(await say(member, { text: '바꿔 줘' })), (await say(stranger, { text: '바꿔 줘' })).status], [[403, 'not_planner'], 404])
  // the ops it is handed are asked the same as at a save: their shape, what is there, whose evidence
  const other = (await PS.createProject({ userId: owner.id, title: '다른 프로젝트' })).id, [msg] = await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'user','text','{"text":"남의 말"}') returning id`, [other])
  const plus = (o) => say(owner, { text: '바꿔 줘', ops: [...ops, o] })
  assert.deepEqual([sees(await plus({ op: 'add_check', id: 'new:z', wire: 'work', level: 9, text: 'x' })), sees(await plus({ op: 'nothing' })), sees(await plus({ op: 'add_check', id: 'new:z', wire: 'work', level: 1, text: 'x', from: { messageId: msg.id, text: '남의 말' } })), sees(await plus({ op: 'add_check', id: 'new:z', wire: 'work', level: 1, text: 'x', found: '여기' }))],
    [[400, 'no_level'], [400, 'bad_op'], [400, 'bad_evidence'], [400, 'bad_evidence']])
  assert.equal(heard.length, n, '모델에 보내지 않았다')
  // after the goals are set: a person's own unsaved changes are read the same, and what comes back goes after them
  const set = await team(), work = set.board.wires.find((w) => w.key === 'work'), mine = [{ op: 'add_check', id: 'new:mine', wire: work.id, level: 1, text: '내가 더한 것' }]
  answer = { ops: [op({ op: 'edit_check', item: [...material(set.board).refs].find(([, x]) => x.id === work.levels[1].checks[0].id)[0].replace(/\d+/, (d) => String(+d + 1)), fields: [{ name: 'text', value: '다르게' }] })], asks: [], note: '고칠게요.' }
  const after = await call(set.planner, 'POST', `${set.tid}/board/say`, { text: '둘째를 다르게', rev: set.board.rev, ops: mine })
  assert.deepEqual([after.status, after.ops], [200, [{ op: 'edit_check', check: work.levels[1].checks[0].id, text: '다르게' }]], after.error)
  assert.deepEqual(sees(await call(set.planner, 'POST', `${set.tid}/board/say`, { text: '바꿔 줘', rev: set.board.rev, ops: SAFE })), [403, 'owner_only'])
})

test('GBS-I-07 초안이 더한 줄', { skip }, async () => {
  const { owner, tid, ops } = await bare(), [ms] = (await call(owner, 'GET', `${tid}/board`)).milestones, target = { op: 'set_target', milestone: ms.id, wire: 'new:safe', level: 1 }
  const doc = { goals: [{ title: '다치는 사람이 없다', wire: 'new:safe' }, { title: '검수를 네 시간 안에 끝낸다', wire: 'result' }] }
  await assert.rejects(PG.put(owner.id, tid, { doc, board: { ops: [...ops.slice(0, -1), target] } }), { code: 'empty_wire' })
  let set = await PG.put(owner.id, tid, { doc, board: { ops: [...ops, target] } })
  await PG.revert(owner.id, tid, { rowId: set.id })
  const none = await call(owner, 'GET', `${tid}/board`)
  assert.deepEqual([none.empty, none.wires.length], [true, 7], '통째로 되돌리면 그 줄도 없다')
  set = await PG.put(owner.id, tid, { doc, board: { ops: [...ops, target] } })
  const b = await call(owner, 'GET', `${tid}/board`), row = b.wires.at(-1)
  assert.deepEqual([b.wires.length, row.key, row.title, row.levels.map((l) => [l.name, l.checks.map((c) => c.text)]), b.targets[ms.id][row.id]], [8, 'custom', '안전', [['앎', ['위험한 자리를 적었다']], ['배움', []], ['이어짐', []]], 1])
  assert.deepEqual([set.goals[0].wire, set.goals[1].wire], [row.id, b.wires.find((w) => w.key === 'result').id])
  // a row put in later is one change, and goes with it
  const more = await call(owner, 'POST', `${tid}/board/ops`, { rev: b.rev, ops: [{ ...SAFE[0], id: 'new:b', title: '교육' }, { ...SAFE[1], id: 'new:b1', wire: 'new:b' }] })
  assert.deepEqual([more.status, more.wires.length, more.wires.at(-1).id], [200, 9, more.saved.ids['new:b']], more.error)
  const back = await call(owner, 'POST', `${tid}/board/revert`, { changeId: more.saved.change })
  assert.deepEqual([back.status, back.wires.map((w) => w.title)], [200, b.wires.map((w) => w.title)], back.error)
})

test('GBS-I-08 저장 한 번에 칩 하나', { skip }, async () => {
  const { owner, planner, tid, board } = await team(), n = (await chips(tid)).length, ids = board.wires.map((w) => w.levels[0].checks[0].id)
  const one = await call(planner, 'POST', `${tid}/board/ops`, { rev: board.rev, ops: ids.map((check, i) => ({ op: 'edit_check', check, text: `바꾼 글 ${i}` })) })
  const after = await chips(tid)
  assert.deepEqual([after.length, after.at(-1).projectChange.changeId], [n + 1, one.saved.change])
  const two = await call(owner, 'POST', `${tid}/board/ops`, { rev: one.rev, via: 'reread', ops: [{ op: 'edit_check', check: ids[0], text: '다시 읽어 바꾼 글' }] })
  const [{ detail }] = await q('select detail from pro_project_changes where id=$1', [two.saved.change])
  assert.deepEqual([(await chips(tid)).length, detail.via], [n + 2, 'reread'])
  const same = await call(owner, 'POST', `${tid}/board/ops`, { rev: two.rev, ops: [{ op: 'edit_check', check: ids[0], text: '다시 읽어 바꾼 글' }] })
  assert.deepEqual([same.status, same.saved.change, (await chips(tid)).length], [200, null, n + 2])
  // a checkpoint confirmed is not a plan saved: the board puts up nothing of it
  assert.equal((await call(owner, 'POST', `${tid}/board/revert`, { changeId: two.saved.change })).status, 200)
})

test('GBS-I-09 방의 대화에서 말로 고치기', { skip }, async () => {
  const BC = await import('../lib/projectBoardChat.js'), { owner, planner, member, tid, board } = await team(), work = board.wires.find((w) => w.key === 'work'), first = work.levels[0].checks[0]
  const cardOf = async (id) => (await q('select content from pro_messages where id=$1', [id]))[0].content, card = (u, b) => call(u, 'POST', `${tid}/board/card`, b), text = async () => (await call(owner, 'GET', `${tid}/board`)).wires.find((w) => w.key === 'work').levels[0].checks[0].text
  const at = [...material(board).refs].find(([, r]) => r.id === first.id)[0], edit = (t) => ({ ops: [op({ op: 'edit_check', item: at, fields: [{ name: 'text', value: t }] })], asks: [], note: '첫 확인할 것을 바꿀게요.' })
  const offer = (u, request, o = {}) => BC.offer(u, { threadId: tid, said: request, args: { request }, own: true, ...o })
  assert.deepEqual([await BC.boardOn(tid), await BC.boardOn((await bare()).tid)], [true, false])
  answer = edit('방에서 고친 글')
  const m = await offer(planner, '일의 첫 확인할 것을 바꿔 줘'), c = m.content.boardSay
  assert.deepEqual([m.kind, m.content.text, c.state, c.lines, c.by, await text()], ['text', '첫 확인할 것을 바꿀게요.', 'pending', ['고침: 방에서 고친 글'], planner.id, first.text], '보여 줄 뿐 아직 바뀌지 않았다')
  // only the one whose words they are answers, and once
  assert.deepEqual([(await card(owner, { messageId: m.id, choice: 'save' })).status, (await card(member, { messageId: m.id, choice: 'save' })).status, (await card(planner, { messageId: m.id, choice: 'what' })).status], [404, 404, 400])
  const n = (await chips(tid)).length, both = await Promise.all([1, 2].map(() => card(planner, { messageId: m.id, choice: 'save' }))), ok = both.find((r) => r.status === 200)
  assert.deepEqual([both.map((r) => r.status).sort(), ok.message.content.boardSay.state, ok.board.wires.find((w) => w.key === 'work').levels[0].checks[0].text, (await chips(tid)).length], [[200, 409], 'saved', '방에서 고친 글', n + 1])
  assert.deepEqual([ok.message.content.boardSay.ops, ok.message.content.boardSay.lines, !!ok.message.content.boardSay.changeId], [undefined, undefined, true], '저장한 값의 사본을 메시지에 남기지 않는다')
  assert.deepEqual(sees(await card(planner, { messageId: m.id, choice: 'cancel' })), [409, 'already'])
  // it asks: the answer goes with the words said before
  answer = { ops: [], asks: [{ text: '어느 것인가요?', options: [{ text: '', wire: 'w5', level: 1, item: null }, { text: '', wire: 'w5', level: 2, item: null }] }], note: '' }
  const asked = await offer(planner, '그거 바꿔 줘')
  assert.deepEqual([asked.content.text, asked.content.boardSay.state, asked.content.boardSay.asks[0].options.length], ['어느 것인가요?', 'asking', 2])
  assert.deepEqual([sees(await card(planner, { messageId: asked.id, choice: 'answer', answers: [' '] })), (await cardOf(asked.id)).boardSay.state], [[400, 'no_answer'], 'asking'])
  answer = edit('답을 듣고 고친 글')
  const told = await card(planner, { messageId: asked.id, choice: 'answer', answers: ['첫 단계'] })
  assert.deepEqual([told.message.content.boardSay.state, told.message.content.boardSay.lines], ['pending', ['고침: 답을 듣고 고친 글']])
  assert.ok(heard.at(-1).messages.at(-1).content.includes('그거 바꿔 줘\n(물음: 어느 것인가요? 답: 첫 단계)'))
  // the board moved meanwhile: not saved over it — looked at again, on the board as it is
  const theirs = await call(owner, 'GET', `${tid}/board`)
  assert.equal((await call(owner, 'POST', `${tid}/board/ops`, { rev: theirs.rev, ops: [{ op: 'edit_check', check: first.id, text: '주인이 고친 글' }] })).status, 200)
  const stale = await card(planner, { messageId: asked.id, choice: 'save' })
  assert.deepEqual([stale.message.content.boardSay.state, await text()], ['stale', '주인이 고친 글'])
  const again = await card(planner, { messageId: asked.id, choice: 'again' })
  assert.equal(again.message.content.boardSay.state, 'pending')
  assert.equal((await card(planner, { messageId: asked.id, choice: 'cancel' })).message.content.boardSay.state, 'cancelled')
  assert.equal(await text(), '주인이 고친 글')
  // what cannot be done is said, with no card: not theirs to change, not their own words, nothing to change
  const none = async (p) => { const x = await p; return [x.content.boardSay, x.content.text.length > 10] }
  answer = { ops: [], asks: [], note: '확인은 주인이 보드에서 직접 해요.' }
  assert.deepEqual([await none(offer(member, '바꿔 줘')), await none(offer(planner, '바꿔 줘', { own: false })), await none(offer(planner, '끝났어'))], [[undefined, true], [undefined, true], [undefined, true]])
  // (taken from them since: the save is refused, and the card can still be put away)
  answer = edit('또 고친 글')
  const late = await offer(planner, '바꿔 줘')
  await call(owner, 'PUT', `${tid}/board/planners`, { userIds: [] })
  assert.deepEqual([sees(await card(planner, { messageId: late.id, choice: 'save' })), (await cardOf(late.id)).boardSay.state, (await card(planner, { messageId: late.id, choice: 'cancel' })).status], [[403, 'not_planner'], 'pending', 200])
})

test('GBS-I-11 저장하던 서버가 멈춘 카드', { skip }, async () => {
  const BC = await import('../lib/projectBoardChat.js'), { owner, tid, board } = await team(), first = board.wires.find((w) => w.key === 'work').levels[0].checks[0]
  const at = [...material(board).refs].find(([, r]) => r.id === first.id)[0], card = (b) => call(owner, 'POST', `${tid}/board/card`, b)
  const text = async () => (await call(owner, 'GET', `${tid}/board`)).wires.find((w) => w.key === 'work').levels[0].checks[0].text
  const offer = async (t) => { answer = { ops: [op({ op: 'edit_check', item: at, fields: [{ name: 'text', value: t }] })], asks: [], note: '바꿀게요.' }; return BC.offer(owner, { threadId: tid, said: t, args: { request: t }, own: true }) }
  // (as a server that stopped leaves it, that long ago)
  const leave = (m, ms) => q(`update pro_messages set content = jsonb_set(content, '{boardSay}', content->'boardSay' || $2::jsonb) where id=$1`, [m.id, JSON.stringify({ state: 'saving', since: new Date(Date.now() - ms).toISOString(), until: new Date(Date.now() - ms + BC.HELD.save).toISOString(), was: { state: 'pending', choice: 'save' } })])
  const m = await offer('멈춘 뒤 저장한 글')
  await leave(m, BC.HELD.save - 20_000)
  assert.deepEqual([sees(await card({ messageId: m.id, choice: 'save' })), await text()], [[409, 'already'], first.text])
  await leave(m, BC.HELD.save + 1000)
  assert.deepEqual(sees(await card({ messageId: m.id, choice: 'cancel' })), [409, 'already'])
  const both = await Promise.all([1, 2].map(() => card({ messageId: m.id, choice: 'save' }))), done = both.find((r) => r.status === 200).message.content.boardSay
  assert.deepEqual([both.map((r) => r.status).sort(), done.state, done.until, done.was, await text()], [[200, 409], 'saved', undefined, undefined, '멈춘 뒤 저장한 글'])
  // it had been saved when the server stopped: said to have moved on, not saved twice
  const two = await offer('두 번째 글'), c = two.content.boardSay
  assert.equal((await call(owner, 'POST', `${tid}/board/ops`, { rev: c.rev, ops: c.ops, via: 'words' })).status, 200)
  await leave(two, BC.HELD.save + 1000)
  const n = (await chips(tid)).length, late = await card({ messageId: two.id, choice: 'save' })
  assert.deepEqual([late.message.content.boardSay.state, await text(), (await chips(tid)).length], ['stale', '두 번째 글', n])
})

test('GBS-I-10 라우터의 도구', async () => {
  const { routerToolOffered } = await import('../lib/agent.js'), { ROUTER_TOOL } = await import('../lib/projectBoardChat.js')
  assert.deepEqual([routerToolOffered({ inProject: true })(ROUTER_TOOL), routerToolOffered({ inProject: true, board: true })(ROUTER_TOOL)], [false, true])
})
