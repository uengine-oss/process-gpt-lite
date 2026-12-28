// 목표 보드를 말로 고치기 · 되돌리기 · 맡기기를 실제 DB 와 HTTP 로 (change goals-board 4.4 · 4.5 · 4.7; lib/projectBoardSay.js, routes/projectBoard.js · projectChanges.js).
//   GBS-I-01 말 → 연산: 아무것도 쓰지 않고, 돌려준 연산을 저장하면 via 'words' 로 남고, 한 번에 되돌린다
//   GBS-I-02 누가: 주인 · 맡은 사람은 되고, 함께하는 사람은 403, 모르는 사람은 404, 거둔 뒤에는 403 — 모델을 부르기 전에
//   GBS-I-03 판 번호 · 빈 말 · 긴 말 · 목표를 정하기 전 · 모델이 답하지 못함 · 한도
//   GBS-I-04 겹쳐 고침: 말하는 사이 다른 사람이 저장하면 돌려준 연산은 옛 판으로 저장되지 않는다
//   GBS-I-05 방의 칩: 저장한 계획은 주인과 지금 맡은 사람만 되돌릴 수 있다고 말하고, 서버도 그렇게 막는다. 다른 기록은 전과 같다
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
  answer = { ops: [op({ op: 'set_target', item: 'm2', wire: 'result', level: 3 }), op({ op: 'add_check', item: 'n1', wire: 'result', level: 3, fields: [{ name: 'text', value: '하루 입고량을 검수한다' }] })], asks: [], note: '2차 시연까지 이를 단계를 옮기고 하나를 더할게요.' }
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
  answer = { ops: [], asks: [{ text: '어느 마일스톤인가요?', options: ['1차 시연', '2차 시연'] }], note: '' }
  const asked = await call(owner, 'POST', `${tid}/board/say`, { text: '시연을 쓸 수 있음까지로', rev: back.rev })
  assert.deepEqual([asked.status, asked.ops, asked.asks[0].options], [200, [], ['1차 시연', '2차 시연']])
})

test('GBS-I-02 누가 말로 고칠 수 있는가', { skip }, async () => {
  const { owner, planner, member, stranger, tid, board } = await team(), rename = op({ op: 'rename_wire', wire: 'result', fields: [{ name: 'title', value: '창고 시스템' }] })
  answer = { ops: [op({ op: 'set_target', item: 'm1', wire: 'work', level: 2 })], asks: [], note: '옮길게요.' }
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
  await q(`insert into pro_project_call_log(tenant_id, user_id, kind, at) select $1, $2, 'skills', now() from generate_series(1, 30)`, [TENANT, owner.id])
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
