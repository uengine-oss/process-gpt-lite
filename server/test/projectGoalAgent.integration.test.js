// 「목표 정하기」의 읽기와 판단을 딥에이전트에 맡기는 길(change goals-board, design.md 결정 14) — 실제 DB · 실제 도구 · 실제 문서, 에이전트는 가짜(eval/goalsStart/fakeAgent.mjs).
//   GB-A-01 도구는 그 일의 대화에만 보이고, 열쇠 · 사람 · 대화가 맞아야 하고, 일이 끝나면 못 쓴다 · 저장하는 도구가 없다 · 열쇠는 행에 지문만
//   GB-A-02 틀린 답: 없는 구절 · 없는 번호 · 빠뜨린 일은 무엇이 틀렸는지 돌려주고, 다시 낸 것은 맞는 만큼만
//   GB-A-03 멈추기: 읽는 중이면 stopped 로 끝나고 읽은 것은 남아 이어 한다 · 줄을 쓰는 중이면 받은 줄로 초안이 온다 · 에이전트에도 멈추라고 한다 · 시작 전이면 곧바로
//   GB-A-04 서버가 다시 떠도 남은 줄부터 · 앞 열쇠는 못 쓴다 · 두 번 멈추면 까닭
//   GB-A-05 일부만 읽음: 넘긴 조각과 시간에 걸린 조각이 이름과 까닭으로 · 일을 남기고 답을 끝내면 이어 시킨다
//   GB-A-06 닿지 못하면 몇 번 다시 해 보고 agent, 도구가 없으면 tools · 중간에 끊기면 이어서
//   GB-A-07 진짜 길로: Lite → /chat/stream → /mcp/folders. 부탁에 회사 스킬의 글, 이 일의 도구만, 끝나면 멈춤 · 도구를 고르지 못하는 에이전트에는 맡기지 않는다
// Run: cd server && node --test --test-concurrency=1 --test-timeout=120000 test/projectGoalAgent.integration.test.js  (needs a database with 107)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import { startAccounts, startTools } from '../eval/goalsStart/stand.mjs'

const TENANT = `goalagent-test-${crypto.randomBytes(3).toString('hex')}`, people = [], accounts = await startAccounts({ tenant: TENANT, people })
// ---- an agent service: what it was asked, and what it does with a turn ----
const service = { asked: [], stopped: [], capabilities: ['allowed_tool_servers', 'allowed_tools'], turn: null }
const agents = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (d) => { raw += d }).on('end', async () => {
    const json = (x) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(x)) }
    if (req.url === '/mcp/common') return json({ servers: ['pgpt-folders', 'pgpt-mail'], capabilities: service.capabilities, max_list_names: 50 })
    const b = JSON.parse(raw)
    if (req.url === '/chat/stop') { service.stopped.push(b.conversation_id); return json({ stopped: true }) }
    service.asked.push({ b, auth: req.headers.authorization })
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    const gone = new AbortController()
    res.on('close', () => gone.abort())
    await service.turn(b, (e) => res.write(`data: ${JSON.stringify(e)}\n\n`), gone.signal)
    res.end()
  })
})
await new Promise((ok) => { agents.listen(0, '127.0.0.1', ok) })
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, { PRO_BACKGROUND: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_CONTEXT_ROUTER_URL: '', PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off', PRO_SUPABASE_URL: accounts.url, PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agents.address().port}`, PRO_MCP_HUB_URL: 'http://127.0.0.1:9' })
const { q, pool } = await import('../lib/supa.js')
const { partOf } = await import('./fixtures/goalsModel.mjs')
const { ROOMS, put } = await import('../eval/goalsStart/rooms.mjs')
const { readAnswer, mergeAnswer, placesOf, plannedLine, PICTURE_TEXT } = await import('../eval/goalsStart/fakeReader.mjs'), { fakeAgent } = await import('../eval/goalsStart/fakeAgent.mjs')
const PG = await import('../lib/projectGoals.js'), J = await import('../lib/projectGoalJobs.js'), AG = await import('../lib/projectGoalAgent.js')
const skip = !(await q('select 1 from pro_project_read_chunks limit 1').then(() => true, () => false)) && 'no database'
const sk = await PG.goalsSkill(), R = sk.rules, limits = { read: { ...R.read }, agent: { ...R.agent } }
J.JOBS.watchMs = 20; Object.assign(AG.WAITS, { lookMs: 20, tries: [5, 5, 5] })

const KPI = { name: '', unit: '', base: null, target: null, now: null, direction: 'up' }
const WHOLE = { goals: [{ id: 'g1', wire: 'result', milestone: '', kpi: KPI }], wires: Object.fromEntries(R.wires.map((w) => [w.key, { about: `${w.ko}의 뜻`, sources: [], levels: w.levels.ko.map((_, i) => [`${w.ko} ${i + 1}단계 확인`]) }])), custom: null, stakeholders: [], targets: [], evidence: [] }
const model = { seen: [], answer: null }
const firstOf = (text) => { const m = /^\[(c[\d.]+)\] [^:]*: (감사에 필요한.*)$/m.exec(text), at = { from: m?.[1] || '', quote: m?.[2] || '' }; return { purpose: { text: '품질 기록을 빨리 찾는다', ...at, question: '' }, goals: [{ title: '10분 안에 찾는다', ...at, success: { text: '', from: '', quote: '', question: '무엇을 보나요?' }, kpi: KPI }], asks: [{ id: 'decider', answer: '', from: '', quote: '', question: '누가 정하나요?', hint: '' }] } }
const call = async (_sys, text, { schema: s }) => {
  const label = s.name.replace('goals_', '')
  model.seen.push({ label, text })
  return await model.answer?.(label, text) || (label === 'read' ? readAnswer(text) : label === 'merge' ? mergeAnswer(text) : label === 'start' ? firstOf(text) : label === 'new' ? { same: [], place: [] }
    : label === 'frame' ? { ...partOf(WHOLE, s.name, s.schema), ...(s.schema.properties.steps ? { steps: placesOf(s.schema) } : {}) } : plannedLine(text, s.schema, partOf(WHOLE, s.name, s.schema)))
}
const count = (label) => model.seen.filter((c) => c.label.startsWith(label)).length
after(async () => {
  await J._test.idle()
  if (!skip) {
    for (const u of people) {
      await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id])
      for (const t of ['pro_threads', 'pro_team_members', 'users']) await q(`delete from ${t} where ${t === 'users' ? 'id' : 'user_id'}=$1`, [u.id])
    }
    await q('delete from pro_project_call_log where tenant_id=$1', [TENANT])
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  }
  await pool.end(); agents.close(); accounts.stop()
})
async function person() {
  const u = { id: crypto.randomUUID() }
  u.email = `pro-ga-${u.id.slice(0, 8)}@lite.example`
  people.push(u)
  await (await import('../lib/tenant.js')).ensureTenantRow(TENANT).catch(() => {})
  await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)', [u.id, u.email, '정하윤', TENANT])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, u.id])
  return u
}
// on: the test's hand in what the agent does (fakeAgent) · agent: another one altogether · null: the real way
async function setup({ on = {}, agent, name = 'contract' } = {}) {
  const u = await person(), at = await put({ q, userId: u.id }, await ROOMS[name]())
  Object.assign(R.read, limits.read); Object.assign(R.agent, limits.agent); Object.assign(model, { seen: [], answer: null })
  const x = { u, tid: at.threadId, agent: agent === undefined ? fakeAgent(call, { on }) : agent }
  x.use = (o) => J._test.set({ call, agent: x.agent || undefined, deps: { bytes: at.bytes, look: async () => PICTURE_TEXT }, ...o })
  x.use()
  return x
}
const look = async (x) => (await J.read(x.u.id, x.tid)).job
const row = async (x) => (await q('select * from pro_project_goal_jobs where project_id=$1', [x.tid]))[0]
const wait = async (f, what = 'it') => { for (let i = 0; i < 1500; i++) { const v = await f(); if (v) return v; await new Promise((ok) => { setTimeout(ok, 10) }) } throw new Error(`waited for ${what}`) }
const over = async (x) => { const j = await wait(async () => { const y = await look(x); return ['done', 'failed'].includes(y?.status) && y }, 'the end'); await J._test.idle(); return j }
const go = async (x, body = { kind: 'start', fresh: true }) => { model.seen = []; await J.enqueue(x.u.id, x.tid, body); return over(x) }
const draftOf = (r) => ({ kind: 'draft', purpose: r.purpose.text, goals: r.goals.map((g) => ({ ...g, success: g.success.text })), answers: [] })
const notes = async (x) => (await q('select found from pro_project_read_chunks where project_id=$1', [x.tid])).filter((c) => Array.isArray(c.found)).length
const pause = () => { let go, at; const here = new Promise((ok) => { at = ok }), held = new Promise((ok) => { go = ok }); setTimeout(go, 8000).unref(); return { here, stop: async () => { at(); await held }, go } }

test('GB-A-01 도구는 그 일 · 그 사람 · 그 대화에만', { skip }, async () => {
  const hold = pause(), x = await setup({ on: { read: hold.stop } }), other = await person()
  let run, conv
  const turn = x.agent.turn
  x.agent.turn = (o) => { run = /\(run\): (\S+)/.exec(o.message)[1]; conv = o.conv; return turn(o) }
  await J.enqueue(x.u.id, x.tid, { kind: 'start' })
  await hold.here
  const names = async (u, c) => (await AG.toolsFor(u, c)).map((t) => t.name), ask = async (u, args, c = conv, name = 'goals_open') => { const r = await AG.callGoals(u, name, { run, ...args }, { conv: c }); return r.isError ? r.content[0].text : 'ok' }
  assert.deepEqual(await names(x.u, conv), ['goals_open', 'goals_step', 'goals_read', 'goals_note', 'goals_sort', 'goals_first'])
  assert.deepEqual([await names(x.u, 'some-chat'), await names(x.u, 'goals-another'), await names(other, conv), await names(null, conv)], [[], [], [], []], '다른 대화와 다른 사람에게는 보이지 않는다')
  assert.equal((await names(x.u, null)).length, 6, '대화를 알려 주지 않는 설치에서는 이 사람의 일')
  const over1 = /끝났거나 멈췄어요/
  assert.equal(await ask(x.u, {}), 'ok')
  for (const [who, args, c] of [[other, {}, conv], [x.u, { run: 'made-up' }, conv], [x.u, { run: '' }, conv], [x.u, {}, 'goals-another'], [null, {}, conv]]) assert.match(await ask(who, args, c), over1)
  assert.match(await ask(x.u, {}, conv, 'goals_frame'), /unknown tool/, '다른 일의 도구')
  assert.match(await ask(x.u, { piece: 'r9', found: [] }, conv, 'goals_note'), /먼저 goals_read/, '읽지 않은 조각을 읽었다고 할 수 없다')
  const kept = await row(x)
  assert.ok(!JSON.stringify(kept).includes(run) && kept.result.parts.run.key.length === 64, '행에는 지문만')
  const seen = await look(x)
  assert.ok(!JSON.stringify(seen).includes('parts') && seen.progress.name && seen.progress.chunks > 5 && seen.progress.chunk >= 1, JSON.stringify(seen.progress))
  hold.go()
  assert.equal((await over(x)).status, 'done')
  assert.match(await ask(x.u, {}), over1, '끝나면 못 쓴다')
  assert.deepEqual(await names(x.u, conv), [])
  assert.ok(['start', 'reread', 'draft'].every((k) => AG.toolsOf(k, R).every((t) => /^goals_/.test(t.name) && !/save|put|set|write/.test(t.name))), '저장하는 도구는 없다')
  assert.equal((await PG.readFor(x.u.id, x.tid)).empty, true)
})

test('GB-A-02 틀린 답은 돌려주고, 다시 낸 것은 맞는 만큼만', { skip }, async () => {
  const told = {}, x = await setup({ on: { tool: (name, _args, out) => { const a = out[0] === '{' && JSON.parse(out); if (a?.fix || a?.refused) (told[name] ||= []).push(a) }, note: (_p, found) => [...found, { ...found[0], kind: 'task', text: '지어낸 일', quote: '이 조각에 없는 구절이다' }] } })
  model.answer = (label, text) => (label === 'merge' ? (() => { const a = mergeAnswer(text); return { ...a, steps: [...a.steps.slice(1), { text: '근거 없는 일', initiative: 0, lead: '', done: false, refs: ['c99.9'], dated: [] }], initiatives: a.initiatives.slice(1), keep: [] } })()
    : label === 'start' ? { ...firstOf(text), goals: [...firstOf(text).goals, { ...firstOf(text).goals[0], title: '지어낸 목표', quote: '어디에도 없는 말이다' }] } : null)
  const j = await go(x), r = j.result
  assert.equal(j.status, 'done', JSON.stringify(j.error))
  assert.ok(told.goals_note.every((a) => a.refused.length === 1) && !JSON.stringify(await q('select found from pro_project_read_chunks where project_id=$1', [x.tid])).includes('지어낸 일'), '조각에 없는 구절은 적히지 않는다')
  assert.ok(told.goals_sort.length === 1 && told.goals_sort[0].fix.some((f) => f.includes('c99.9')) && told.goals_sort[0].fix.some((f) => f.includes('근거 없는 일')) && told.goals_sort[0].fix.some((f) => f.includes('넣지 않은 할 일')), JSON.stringify(told.goals_sort))
  assert.deepEqual([told.goals_first.length, told.goals_first[0].fix.length, r.goals.map((g) => g.title)], [1, 1, ['10분 안에 찾는다']])
  assert.ok(!JSON.stringify((await row(x)).result).includes('근거 없는 일'))
  // the frame and the rows: steps left out, a level that is not there, a number of nothing
  model.answer = (label) => (label === 'frame' ? { ...partOf(WHOLE, 'goals_frame', { properties: { goals: 1, stakeholders: 1, custom: 1, wires: 1, targets: 1 } }), goals: [{ id: 'g1', wire: 'result', milestone: 'k77', kpi: KPI }], steps: [{ step: 's1', wire: 'result', level: 99 }, { step: 's2', wire: 'result', level: 2 }, { step: 's999', wire: 'result', level: 1 }] } : null)
  const d = await go(x, draftOf(r)), { ops, unplaced } = d.result
  assert.deepEqual([d.status, told.goals_frame.length, told.goals_frame[0].fix.some((f) => f.includes('k77')), told.goals_frame[0].fix.some((f) => f.includes('s1,') && !f.includes('s2,'))], ['done', 1, true, true])
  const { applyOps } = await import('../shared/boardOps.js'), { toBoard } = await import('../lib/projectBoardStore.js')
  applyOps(toBoard(null, { initiatives: [], abouts: [], milestones: [] }, { R, milestones: [], set: false }).board, ops, { owner: true, max: 1500 })
  assert.ok(unplaced.length > 0 && !JSON.stringify(ops).includes('s999'), '자리를 받지 못한 일은 이름으로 남는다')
})

test('GB-A-03 멈추기', { skip }, async () => {
  let n = 0
  const hold = pause(), x = await setup({ on: { read: async () => { if (++n > 6) await hold.stop() } } }), stop = () => J.enqueue(x.u.id, x.tid, { kind: 'stop' })
  await J.enqueue(x.u.id, x.tid, { kind: 'start' })
  await hold.here
  await wait(async () => (await notes(x)) >= 4, 'notes')
  // how long it may take, by how many pieces there are to read
  const [going, short] = [await look(x), await J.brief(x.tid)], { base, piece } = R.agent.about
  assert.deepEqual([going.about, short.about, Object.keys(short)], [base + piece * going.progress.chunks, going.about, ['id', 'kind', 'status', 'about', 'seconds']])
  assert.equal((await stop()).job.kind, 'start')
  let j = await over(x)
  hold.go()
  // (the panel is told that it was stopped, not that it failed)
  assert.deepEqual(await J.brief(x.tid), { id: j.id, kind: 'start', status: 'failed', error: 'stopped' })
  const kept = await notes(x)
  assert.deepEqual([j.status, j.error.code, kept >= 4, j.progress.chunk > 0], ['failed', 'stopped', true, true])
  n = -100
  j = await go(x)
  assert.deepEqual([j.status, j.result.read.reused, j.result.unread], ['done', kept, []], '읽은 것은 다시 읽지 않는다')
  // while its rows are written: what came until then is the draft, and the rest can be asked for
  // (the reading agent may have ended by itself — its tools said the work is over — before it was told to: counted from here)
  const rows = pause(), told = x.agent.stopped.length
  model.answer = async (label) => { if (['wire_work', 'wire_team', 'wire_way'].includes(label)) await rows.stop(); return null }
  await J.enqueue(x.u.id, x.tid, draftOf(j.result))
  await rows.here
  await wait(async () => (await look(x)).progress.done >= 4, 'rows')
  await stop()
  j = await over(x)
  rows.go()
  assert.deepEqual([j.status, j.result.missing.map((m) => m.again), j.result.ops.length > 20, j.input.stop, x.agent.stopped.length - told], ['done', [true, true, true], true, undefined, 1])
  // not begun yet: over at once
  const { perPerson } = J.JOBS
  J.JOBS.perPerson = 0
  try { await J.enqueue(x.u.id, x.tid, { kind: 'start', fresh: true }); j = (await stop()).job } finally { J.JOBS.perPerson = perPerson }
  assert.deepEqual([j.status, j.error.code], ['failed', 'stopped'])
  assert.equal((await stop()).job.status, 'failed', '돌고 있는 것이 없으면 그대로')
})

test('GB-A-03 일의 행이 도중에 사라져도 에이전트에 멈추라고 한다', { skip }, async () => {
  const hold = pause(), x = await setup({ on: { read: hold.stop } })
  await J.enqueue(x.u.id, x.tid, { kind: 'start' })
  await hold.here
  await q('delete from pro_project_goal_jobs where project_id=$1', [x.tid])
  try { await wait(() => x.agent.stopped.length === 1, 'the agent to be told to stop') } finally { hold.go() }
  await J._test.idle()
})

test('GB-A-04 서버가 다시 떠도 남은 줄부터', { skip }, async () => {
  const x = await setup(), { result: r } = await go(x), runs = [], hold = pause(), turn = x.agent.turn
  x.agent.turn = (o) => { runs.push({ run: /\(run\): (\S+)/.exec(o.message)[1], conv: o.conv }); return turn(o) }
  let held = 0
  model.answer = async (label) => { if (label.startsWith('wire_') && count('wire_') > 3) { held += 1; await hold.stop() } return null }
  model.seen = []
  await J.enqueue(x.u.id, x.tid, draftOf(r))
  await wait(() => held === 4, 'rows being written')
  const { parts } = (await row(x)).result, had = Object.keys(parts.lines)
  assert.equal(had.length, 3)
  await q(`update pro_project_goal_jobs set worker='gone', lease_until=now() - interval '1 second' where project_id=$1`, [x.tid])
  model.answer = null; model.seen = []
  AG._test.forget()   // (another server: nothing made before is there)
  await J.tick()
  const j = await wait(async () => { const y = await look(x); return y.status === 'done' && y }, 'the end')
  assert.deepEqual([j.result.missing, count('frame'), count('wire_'), model.seen.some((c) => had.includes(c.label.slice(5)))], [[], 0, R.wires.length - 3, false])
  assert.ok(runs.length === 2 && runs[0].run !== runs[1].run && runs[0].conv !== runs[1].conv && x.agent.stopped.includes(runs[0].conv), '새 열쇠와 새 대화로, 앞의 것은 멈춘다')
  const late = await AG.callGoals(x.u, 'goals_open', { run: runs[0].run }, { conv: runs[0].conv })
  assert.equal(late.isError, true)
  hold.go(); await J._test.idle()
  assert.deepEqual((await look(x)).result.missing, [])
  await q(`update pro_project_goal_jobs set status='running', attempts=2, worker='gone', lease_until=now() - interval '1 second', result=null where project_id=$1`, [x.tid])
  await J._test.sweep()
  assert.deepEqual([(await look(x)).status, (await look(x)).error.code], ['failed', 'lease'])
})

test('GB-A-05 일부만 읽은 것', { skip }, async () => {
  // an agent that reads two pieces, ends its answer, and is told to go on; it passes over the rest but says so
  let turns = 0
  const x = await setup({ agent: { stop: async () => {}, turn: async ({ userId, conv, message }) => {
    turns += 1
    const run = /\(run\): (\S+)/.exec(message)[1], tool = async (name, args = {}) => { const o = (await AG.callGoals({ id: userId }, name, { run, ...args }, { conv })).content[0].text; return o[0] === '{' ? JSON.parse(o) : o }
    assert.equal(message.includes('아직 끝나지 않았다'), turns > 1)
    const open = await tool('goals_open'), ids = [...open.matchAll(/^- (r\d+) · (.*)$/gm)].filter((m) => !m[2].includes('· 읽음(')).map((m) => m[1])
    if (turns === 1) { for (const piece of ids.slice(0, 2)) { const text = await tool('goals_read', { piece }); await tool('goals_note', { piece, found: readAnswer(`자료: ${text}\n\n답의 꼴`).found }) } return }
    const list = await tool('goals_step', { step: 'sort' }), a = await tool('goals_sort', { ...mergeAnswer(list), more: false })
    assert.ok(a.fix[0].includes(ids[0]), '읽지 않은 조각이 남았다고 알린다')
    await tool('goals_sort', { steps: [], skip: ids, more: false })
    await tool('goals_first', firstOf(''))
    await tool('goals_first', firstOf(''))
  } } })
  let j = await go(x)
  assert.deepEqual([j.status, turns, j.result.read.chunks, j.result.unread.length > 3 && j.result.unread.every((u) => u.why === 'skip' && u.name)], ['done', 2, 2, true])
  // the time for reading is over in the middle of it: what was found is put in order, the rest is named
  const y = await setup()
  y.agent = fakeAgent(call, { parallel: 1, on: { read: async (piece) => { if (piece === 'r3') await q(`update pro_project_goal_jobs set result=jsonb_set(result,'{parts,run,until}','1') where project_id=$1`, [y.tid]) } } }); y.use()
  j = await go(y)
  assert.deepEqual([j.status, j.result.read.chunks, j.result.unread.every((u) => u.why === 'time')], ['done', 3, true])
  // put in order, and then nothing more: the first screen from what was judged there
  const z = await setup()
  model.answer = (label) => { if (label === 'start') throw new Error('down'); return null }
  j = await go(z)
  assert.deepEqual([j.status, j.result.partial, j.result.purpose.text.includes('10분'), j.result.goals, j.result.asks.length], ['done', true, true, [], 4])
})

test('GB-A-06 에이전트에 닿지 못할 때', { skip }, async () => {
  let tries = 0
  const down = { stop: async () => {}, turn: async () => { tries += 1; throw Object.assign(new TypeError('fetch failed'), { cause: {} }) } }
  const x = await setup({ agent: down })
  let j = await go(x)
  assert.deepEqual([j.status, j.error.code, tries, model.seen.length], ['failed', 'agent', AG.WAITS.tries.length + 1, 0], '모델을 직접 부르지 않는다')
  assert.ok(j.error.text.includes('에이전트'))
  // cut in the middle, then back: goes on from there
  let cut = 0
  const real = fakeAgent(call, { on: { read: async () => { if (++cut === 5) throw new Error('connection lost') } } })
  x.agent = { ...real, turn: async (o) => { const said = []; await real.turn({ ...o, onEvent: (e) => said.push(e) }); if (said.some((e) => e.type === 'error')) throw new Error('socket hang up') } }; x.use()
  j = await go(x)
  assert.deepEqual([j.status, j.result.unread], ['done', []])
  // it answers, but calls none of the tools
  x.agent = { stop: async () => {}, turn: async () => {} }; x.use()
  await q('delete from pro_project_goal_jobs where project_id=$1', [x.tid])
  j = await go(x)
  assert.deepEqual([j.status, j.error.code], ['failed', 'tools'])
  // the work's own words reach no log and no row when it fails
  assert.equal((await row(x)).result, null)
})

test('GB-A-08 짧은 자료는 부탁에 함께 가고, 정리의 답이 끝내 오지 않아도 읽은 것은 남는다', { skip }, async () => {
  let asked = ''
  const x = await setup({ name: 'license' }), turn = x.agent.turn
  x.agent.turn = (o) => { asked ||= o.message; return turn(o) }
  let j = await go(x)
  assert.deepEqual([j.status, [...new Set(x.agent.log.map((t) => t.name))], x.agent.log.filter((t) => t.name === 'goals_note').length], ['done', ['goals_note', 'goals_sort', 'goals_first'], j.result.read.chunks], '받으러 다니지 않는다')
  assert.ok(asked.includes('20퍼센트 낮춰서') && asked.includes('2027-03-24') && asked.includes(PG.promptOf(sk, 'read').slice(0, 40)) && !asked.includes('비공개'))
  // the answer that puts it in order breaks every time (an answer that is no JSON never reaches the tool)
  const y = await setup({ name: 'license' })
  let sorts = 0
  model.answer = (label) => { if (label === 'merge') { sorts += 1; throw Object.assign(new Error('not JSON'), { llm: 'unread' }) } return null }
  j = await go(y)
  assert.deepEqual([j.status, sorts > 1, j.result.partial, j.result.asks.length, (await row(y)).result.parts.digest.steps.filter((s) => s.due).length], ['done', true, true, R.interview.length, 5], '날짜가 있는 할 일 다섯은 그대로 있다')
  // a task that was put into the purpose alone, twice: it is on its line all the same
  const z = await setup({ name: 'license' })
  model.answer = (label, text) => { if (label !== 'merge') return null; const a = mergeAnswer(text), last = a.steps.at(-1); return { ...a, purpose: { text: last.text, refs: last.refs }, keep: [...a.keep, ...last.refs], steps: a.steps.slice(0, -1) } }
  j = await go(z)
  assert.ok((await row(z)).result.parts.digest.steps.some((s) => s.due === '2027-03-24'))
})

test('GB-A-07 진짜 길로', { skip }, async () => {
  const tools = await startTools(), { Client } = await import('@modelcontextprotocol/sdk/client/index.js'), { StreamableHTTPClientTransport } = await import('@modelcontextprotocol/sdk/client/streamableHttp.js')
  try {
    const x = await setup({ agent: null }), listed = []
    let last
    // the agent service: opens the tool server as the person, in this conversation, and does the work with what is listed there
    service.turn = async (b, send, signal) => {
      last = b
      const client = new Client({ name: 'agent', version: '1' })
      await client.connect(new StreamableHTTPClientTransport(new URL(tools.url), { requestInit: { headers: { Authorization: `Bearer ${b.user_jwt}`, 'X-Conversation-Id': b.conversation_id } } }))
      listed.push(...(await client.listTools()).tools.map((t) => t.name))
      const fake = fakeAgent(call, { via: (name, args) => client.callTool({ name, arguments: args }) })
      await fake.turn({ userId: x.u.id, conv: b.conversation_id, message: b.message, signal, onEvent: send })
      await client.close()
      // (its last answer is still coming when all of it is in)
      await new Promise((ok) => { signal.addEventListener('abort', ok, { once: true }) })
    }
    const j = await go(x)
    assert.equal(j.status, 'done', JSON.stringify(j.error))
    assert.ok(j.result.goals.length === 1 && j.result.unread.length === 0)
    const { metadata: m } = last
    assert.ok(last.message.startsWith(PG.promptOf(sk, 'agent').slice(0, 40)), '부탁은 회사 스킬의 글이다')
    assert.deepEqual([m.agent_profile.id, m.agent_profile.skills], ['goals-draft', 'project-goals'])
    assert.ok(last.conversation_id.startsWith('goals-') && m.origin === 'pgpt-pro-goals' && last.user_uid === x.u.id)
    assert.deepEqual([m.allowed_tool_servers, m.allowed_tools, m.hidden_tool_servers.includes('pgpt-mail'), m.hidden_tool_servers.includes('pgpt-folders')], [[], ['goals_open', 'goals_step', 'goals_read', 'goals_note', 'goals_sort', 'goals_first', 'task'], true, false], '이 일의 도구와 나눠 맡기기만')
    assert.ok(listed.includes('goals_read') && listed.includes('folder_read'))
    assert.deepEqual(service.stopped, [last.conversation_id], '다 받으면 멈춘다')
    // an agent service that cannot hold a turn to its tools is not given the material
    const { agentTools } = await import('../lib/agentTools.js')
    service.capabilities = []; service.asked = []; agentTools.forget()
    const f = await go(x)
    assert.deepEqual([f.status, f.error.code, service.asked.length], ['failed', 'tools', 0])
  } finally { tools.stop() }
})
