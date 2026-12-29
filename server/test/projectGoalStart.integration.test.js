// 「목표 정하기」의 첫 초안(change goals-draft-from-history) — 실제 DB · 실제 라우트(로그인만 헤더 대역), 모델과 파일 읽기는 가짜. 사람 · 회사는 지어낸 것이다.
//   PG-J-01 느린 모델: 요청은 곧바로 끝나고 뒤에서 이어진다 · 무엇을 읽는지 · 채워진 첫 화면과 칸마다의 근거 · 없는 말을 옮긴 칸은 비고 질문만 · 아무것도 저장하지 않음
//   PG-J-02 동시에 넣어도 하나 · 다른 서버가 이어 함(임대가 끝난 일) · 두 번 멈추면 까닭
//   PG-J-03 실패: 첫 화면을 못 받으면 정리한 것까지로 · 한 번 부르는 질문은 빠른 실패만 한 번 더 · 까닭의 말
//   PG-J-04 볼 수 있는 것만: 남의 비공개 메시지 · 나에게 공유된 파일은 모델에 가지 않는다 · 파일 하나가 안 열려도 이어진다
//   PG-J-05 확인한 것 → 줄 · 단계: 목표의 말 · 근거 · 마일스톤 그대로 · 정하면 목적은 원칙에 · 일거리는 사라짐
//   PG-J-06 옮긴 메시지가 지워지면 그 구절도 사라진다 · 하루 뒤에는 결과를 지운다
//   PG-J-07 자료가 거의 없으면 질문으로 시작한다 · 모르는 사람 · 함께하는 사람은 못 한다
//   PG-J-08 그사이 바뀐 목적은 말없이 덮어쓰지 않는다 · 목표를 저장하지 못하면 목적도 그대로
//   PG-J-09 한 사람 · 한 회사가 동시에 하는 수 · 넘으면 차례를 기다린다 · 다시 읽는 중에는 정리를 받지 않고 알린다
// 읽고 판단하는 것은 가짜 에이전트다(eval/goalsStart/fakeAgent.mjs — 진짜 도구를 부르고, 생각은 call 에 묻는다). 읽기와 정리(read · merge)는 여기서 늘 답한다. 그 자체의 시험은 projectRead.integration.test.js 다(change goals-board).
// Run: cd server && node --test --test-concurrency=1 --test-timeout=120000 test/projectGoalStart.integration.test.js  (needs the local Supabase)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import path from 'node:path'
import { execFile } from 'node:child_process'

const TENANT = `goaljobs-test-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, { PRO_BACKGROUND: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_CONTEXT_ROUTER_URL: '', PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off' })
const { q, pool } = await import('../lib/supa.js')
const { partOf } = await import('./fixtures/goalsModel.mjs')
const PG = await import('../lib/projectGoals.js')
const PN = await import('../lib/projectNote.js')
const PS = await import('../lib/projectStore.js')
const PMS = await import('../lib/projectMilestones.js')
const J = await import('../lib/projectGoalJobs.js'), AG = await import('../lib/projectGoalAgent.js')
const { fakeAgent } = await import('../eval/goalsStart/fakeAgent.mjs')
const skip = !(await q('select 1 from pro_project_goal_jobs limit 1').then(() => true, () => false)) && 'no database'
const sk = await PG.goalsSkill(), R = sk.rules
const FILE = '단가 오류를 월 12건에서 3건 이하로 줄인다.'
const asked = []           // { mode, text } — what the model was given (a draft's frame; its lines' calls are not counted here)
let says = () => ({})      // (mode, text) → its answer; a whole draft is given in the parts asked for
const reads = []           // what the reading of it all was given
const FINDS = [['aim', '회신이 늦다', '견적 회신이 지금은 3일 걸려요'], ['aim', '하루 안에', '시범이 끝나면 하루 안에 나가야 합니다'], ['aim', '단가 오류', '월 12건에서 3건 이하로']]
const readsAll = (label, text) => {
  reads.push(text)
  if (label === 'read') return { found: FINDS.map(([kind, t, quote]) => ({ kind, text: t, about: '', lead: '', starts: '', due: '', when: '', from: 'm1', quote })) }
  return { purpose: { text: '회신을 빠르게 한다', refs: ['c1.1'] }, initiatives: [], prepare: [], steps: [], keep: ['c1.1', 'c1.2', 'c1.3', 'c2.1'] }
}
const call = async (sys, text, { schema: s } = {}) => {
  const label = s?.name.replace('goals_', '') || ''
  if (['read', 'merge'].includes(label)) return readsAll(label, text)
  const mode = label.split('_')[0]
  if (mode === 'wire') return partOf(DRAFT, s.name, s.schema)
  asked.push({ mode, text })
  const x = await says(mode, text)
  return x?.wires ? partOf(x, s.name, s.schema) : x
}
let readFile = async (c) => (c.name.startsWith('계획') ? FILE : '')
J._test.set({ call, agent: fakeAgent(call), deps: { readFile: (c, u) => readFile(c, u) } })
AG.WAITS.tries = [5, 5]

const users = [], closers = []
after(async () => {
  for (const c of closers) c()
  await J._test.idle()
  if (!skip) {
    for (const u of users) {
      await q('delete from pro_project_members where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
      await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id])
      for (const t of ['pro_threads', 'pro_team_members', 'pro_profile']) await q(`delete from ${t} where user_id=$1`, [u.id]).catch(() => {})
      await q('delete from users where id=$1', [u.id]).catch(() => {})
    }
    assert.equal((await q('select count(*)::int as n from pro_project_goal_jobs where tenant_id=$1', [TENANT]))[0].n, 0, '프로젝트를 지우면 일거리도 사라진다')
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  }
  await pool.end()
})
async function person(name) {
  const u = { id: crypto.randomUUID(), name }
  users.push(u)
  await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)', [u.id, `pro-gj-${u.id.slice(0, 8)}@lite.example`, `gj-${u.id.slice(0, 6)}`, TENANT])
  await q('insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing', [u.id, name, `pro-gj-${u.id.slice(0, 8)}@lite.example`])
  await q('insert into pro_team_members(tenant_id,user_id,added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, u.id])
  return u
}
let base = null
async function http(u, method, p, body) {
  if (!base) {
    const express = (await import('express')).default
    const { projectGoalRoutes } = await import('../routes/projectGoals.js')
    const app = express()
    app.use(express.json())
    app.use('/api', projectGoalRoutes((req, res, next) => { req.user = users.find((x) => x.id === req.headers['x-test-user']); next() }))
    const s = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
    closers.push(() => s.close())
    base = `http://127.0.0.1:${s.address().port}/api`
  }
  const r = await fetch(`${base}/threads/${p}`, { method, headers: { 'x-test-user': u.id, 'content-type': 'application/json' }, body: body && JSON.stringify(body) })
  return { status: r.status, body: await r.json() }
}
const put = async (u, tid, body = { kind: 'start' }) => { const r = await http(u, 'POST', `${tid}/goals/job`, body); assert.equal(r.status, 200, JSON.stringify(r.body)); return r }
const look = async (u, tid) => (await http(u, 'GET', `${tid}/goals/job`)).body.job
async function over(u, tid) { for (let i = 0; i < 400; i++) { const j = await look(u, tid); if (['done', 'failed'].includes(j?.status)) return j; await new Promise((r) => setTimeout(r, 25)) } throw new Error(`not over: ${JSON.stringify(await look(u, tid))}`) }
// (two messages of one millisecond have no order in roomRows: a little apart, as people write)
const say = async (tid, role, content, kind = 'text') => { await new Promise((ok) => { setTimeout(ok, 2) }); return (await q('insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,$2,$3,$4,clock_timestamp()) returning id::text', [tid, role, kind, typeof content === 'string' ? { text: content } : content]))[0].id }
let cast
// (a new owner each time: how often one person may ask is counted)
const setup = async () => { { await (await import('../lib/tenant.js')).ensureTenantRow(TENANT).catch(() => {}); cast = { me: await person('정하윤'), mate: await person('윤가람'), stranger: await person('한서준') } } return cast }
// a project with much in it: the goal is said in its first message and in a file
async function filled(u) {
  const tid = (await PS.createProject({ userId: u.id, title: '견적 회신 시범' })).id
  const m1 = await say(tid, 'user', '견적 회신이 지금은 **3일** 걸려요. 시범이 끝나면\n하루 안에 나가야 합니다.')
  for (let i = 0; i < 8; i++) await say(tid, i % 2 ? 'user' : 'agent', `늘 하던 이야기 ${i}`)
  const card = await say(tid, 'agent', { name: '계획.docx', key: `x/${crypto.randomUUID()}.docx`, size: 100 }, 'file')
  await PMS.addItem(u.id, tid, { title: '시범 보고', date: PMS.addDays(PMS.today(), 14) })
  return { tid, m1, card }
}
const FIRST = { purpose: { text: '회신을 빠르게 한다', from: 'm1', quote: '견적 회신이 지금은 3일 걸려요', question: '' },
  goals: [{ title: '견적을 하루 안에 회신한다', from: 'm1', quote: '시범이 끝나면 하루 안에 나가야 합니다', success: { text: '단가 오류가 월 3건 이하다', from: 'c2.1', quote: '월 12건에서 3건 이하로' }, kpi: { name: '회신 시간', unit: '일', base: 3, target: 1, now: null } },
    { title: '영업팀이 계속 쓴다', from: 'm1', quote: '시범이 끝나면', success: { text: '지어낸 기준', from: 'm1', quote: '자료에 없는 말이에요', question: '무엇을 보면 계속 쓴다고 할 수 있나요?' } },
    { title: '지어낸 목표', from: 'm99', quote: '아무 데도 없는 말' }],
  asks: [{ id: 'decider', answer: '구매팀장이에요', from: 'm2', quote: '그런 말은 없어요', question: '누가 정하나요?', hint: '역할로 적어 주세요' }] }
const DRAFT = { goals: [{ id: 'g1', title: '모델이 고친 말', wire: 'result', milestone: 'k1', kpi: null }, { id: 'g2', title: 'x', wire: 'way', milestone: null, kpi: null }],
  wires: Object.fromEntries(R.wires.map((w) => [w.key, { about: '', levels: w.levels.ko.map((_, i) => [`${w.ko} ${i}-가`, `${w.ko} ${i}-나`]) }])), custom: null, targets: [], evidence: [] }

test('PG-J-01 느린 모델이어도 요청은 곧바로 끝나고, 채워진 첫 화면이 근거와 함께 온다', { skip }, async () => {
  const { me } = await setup(), { tid, m1, card } = await filled(me)
  let go; const held = new Promise((r) => { go = r })
  says = async () => { await held; return FIRST }
  const t0 = Date.now(), r = await put(me, tid)
  assert.ok(Date.now() - t0 < 3000 && ['queued', 'running'].includes(r.body.job.status), '모델을 기다리지 않는다')
  let j
  for (let i = 0; i < 200; i++) { j = await look(me, tid); if (j.progress?.step === 'write') break; await new Promise((x) => setTimeout(x, 25)) }
  assert.deepEqual([j.status, j.progress.step, j.progress.files, j.progress.messages > 5], ['running', 'write', 1, true], '무엇을 읽었는지 보인다')
  const { id: jobId, seconds, about, ...brief } = (await http(me, 'GET', `${tid}/goals`)).body.job
  assert.deepEqual([typeof jobId, seconds < 60, about > 100, brief], ['string', true, true, { kind: 'start', status: 'running' }], '패널에도 — 얼마나 걸릴지까지')
  go()
  const { result } = await over(me, tid)
  assert.equal(result.mode, 'first')
  assert.deepEqual(result.purpose.evidence, { messageId: m1, kind: 'message', text: '견적 회신이 지금은 3일 걸려요' })
  assert.deepEqual(result.goals.map((g) => g.title), ['견적을 하루 안에 회신한다', '영업팀이 계속 쓴다'], '근거를 찾지 못한 목표는 싣지 않는다')
  assert.deepEqual(result.goals[0].success.evidence, { messageId: card, kind: 'file', name: '계획.docx', text: '월 12건에서 3건 이하로' })
  assert.deepEqual(result.goals[1].success, { text: '', question: '무엇을 보면 계속 쓴다고 할 수 있나요?' }, '없는 말을 옮긴 칸은 비우고 묻는다')
  assert.deepEqual(result.asks.map((a) => [a.id, a.text, a.question.length > 3]), [['decider', '', true], ['milestone', '', true], ['way', '', true]])
  assert.equal((await http(me, 'GET', `${tid}/goals`)).body.empty, true, '확인하기 전에는 저장하지 않는다')
  const n = asked.length
  assert.equal((await put(me, tid)).body.job.id, r.body.job.id, '다시 열면 그 결과')
  assert.equal(asked.length, n, '모델을 다시 부르지 않는다')
})

test('PG-J-02 동시에 넣어도 하나 · 멈춘 서버의 일은 다른 서버가 이어 한다', { skip }, async () => {
  const { me } = await setup(), { tid } = await filled(me)
  says = async () => { await new Promise((r) => setTimeout(r, 200)); return FIRST }
  const n = asked.length
  const ids = (await Promise.all([1, 2, 3, 4].map(() => put(me, tid)))).map((r) => r.body.job.id)
  assert.equal(new Set(ids).size, 1)
  await over(me, tid)
  assert.equal(asked.length - n, 1)
  // a server that stopped while reading: its lease is over, and another process takes the work up
  const stop = (attempts) => q(`update pro_project_goal_jobs set status='running', result=null, finished_at=null, worker='gone', lease_until=now() - interval '1 second', attempts=$2 where project_id=$1`, [tid, attempts])
  await stop(1)
  await new Promise((ok, no) => execFile(process.execPath, ['--input-type=module', '-e', `const J = await import('./lib/projectGoalJobs.js'); const { pool } = await import('./lib/supa.js')
    const { fakeAgent } = await import('./eval/goalsStart/fakeAgent.mjs'), call = async (_s, _t, { schema: { name } }) => { if (name === 'goals_read') throw new Error('read already'); return name === 'goals_merge' ? ${JSON.stringify(readsAll('merge', ''))} : ${JSON.stringify(FIRST)} }
    J._test.set({ call, agent: fakeAgent(call), deps: { readFile: async () => ${JSON.stringify(FILE)} } }); await J.tick(); await J._test.idle(); await pool.end(); process.exit(0)`],
  { cwd: path.join(import.meta.dirname, '..'), env: process.env }, (e, so, se) => (e ? no(new Error(se)) : ok(so))))
  const j = await look(me, tid)
  assert.deepEqual([j.status, j.result.goals.length, asked.length - n], ['done', 2, 1], '다른 프로세스가 끝냈다')
  // twice stopped: said, not tried for ever
  await stop(2)
  await J._test.sweep()
  assert.deepEqual([(await look(me, tid)).status, (await look(me, tid)).error.text], ['failed', '자료를 읽던 서버가 멈췄어요.'])
})

test('PG-J-03 실패하면 까닭을 말하고 다시 할 수 있다', { skip }, async () => {
  const { me } = await setup(), { tid } = await filled(me)
  let n = asked.length
  says = () => { throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }) }
  await put(me, tid)
  let j = await over(me, tid)
  // (all of it was read and put in order: what was judged there stands as the first screen, and the rest is asked)
  assert.deepEqual([j.status, j.result.partial, j.result.purpose.text, j.result.goals.length, j.result.asks.every((a) => a.question)], ['done', true, '회신을 빠르게 한다', 0, true])
  assert.ok(asked.length - n >= 2 && asked.length - n <= R.agent.turns, '몇 번 이어 시켜 보고 멈춘다')
  // the questions a room with little in it begins with are one call to the model, as before
  const bare = (await PS.createProject({ userId: me.id, title: '새 일' })).id
  await say(bare, 'user', '이제 시작해요')
  const times = async (fails) => { let k = 0; n = asked.length; says = () => { k += 1; const e = fails(k); if (e) throw e; return { questions: [{ id: 'goal', text: '무엇을 이루나요?' }] } }; await put(me, bare, { kind: 'start', fresh: true }); j = await over(me, bare); return [j.error?.code, asked.length - n] }
  assert.deepEqual(await times(() => Object.assign(new Error('timeout'), { name: 'TimeoutError' })), ['timeout', 1], '시간을 넘긴 것은 저절로 다시 부르지 않는다')
  assert.equal(j.error.text, '읽을 내용이 많거나 AI에 요청이 몰려 제때 답하지 못했어요.')
  assert.deepEqual(await times(() => Object.assign(new Error('timeout, not JSON, cut off — the words are not looked at'), { llm: 'refused' })), ['model', 2], '빠른 실패는 한 번 더')
  assert.deepEqual(await times((k) => k === 1 && Object.assign(new Error('x'), { llm: 'unread' })), [undefined, 2])
})

test('PG-J-04 부탁한 사람이 볼 수 있는 것만 읽는다 · 파일 하나가 안 열려도 이어진다', { skip }, async () => {
  const { me, mate } = await setup(), { tid } = await filled(me)
  await say(tid, 'user', { text: '남의 비공개 구절이에요', private: { owner: mate.id } })
  await say(tid, 'agent', { name: '깨진.docx', key: `x/${crypto.randomUUID()}.docx`, size: 100 }, 'file')
  await q(`insert into pro_shares (owner_id, recipient_id, name, tenant_id, bucket, object_key) values ($1,$2,'공유받은.docx',$3,'files','x')`, [mate.id, me.id, TENANT]).catch((e) => { throw new Error(`share row: ${e.message}`) })
  const opened = []
  reads.length = 0
  readFile = async (c, u) => { opened.push([c.name, u]); if (c.name === '깨진.docx') throw new Error('broken'); return FILE }
  says = () => FIRST
  await put(me, tid)
  assert.equal((await over(me, tid)).status, 'done')
  assert.deepEqual(opened.sort(), [['계획.docx', me.id], ['깨진.docx', me.id]], '그 사람으로, 이 프로젝트의 파일만 연다')
  const text = [...reads.splice(0), asked.at(-1).text].join('\n')
  assert.ok(text.includes(FILE) && !text.includes('공유받은') && !text.includes('남의 비공개 구절'))
  assert.deepEqual((await look(me, tid)).result.unread, [{ name: '깨진.docx', why: 'open' }], '열리지 않은 파일은 이름과 까닭이 보인다')
  await q('delete from pro_shares where tenant_id=$1', [TENANT])
})

test('PG-J-05 확인한 목표를 그대로 두고 정리한다 · 정하면 목적은 원칙에 남고 일거리는 사라진다', { skip }, async () => {
  const { me } = await setup(), { tid, m1 } = await filled(me)
  says = (mode) => (mode === 'frame' ? DRAFT : FIRST)
  await put(me, tid)
  const { result } = await over(me, tid)
  await put(me, tid, { kind: 'draft', purpose: '고객을 기다리게 하지 않는다', goals: [{ title: '사람이 고친 목표', success: '하루 안에 나간다', evidence: result.goals[0].evidence, kpi: result.goals[0].kpi }, { title: '사람이 더한 목표', by: 'person' }], answers: [{ id: 'way', text: '매주 만나요' }] })
  const j = await over(me, tid)
  assert.equal(j.status, 'done', JSON.stringify(j.error))
  const { text } = asked.at(-1)
  assert.ok(['고객을 기다리게 하지 않는다', 'g1: 사람이 고친 목표', '하루 안에 나간다', '→ 매주 만나요'].every((x) => text.includes(x)))
  const d = j.result.draft
  assert.deepEqual(d.goals.map((g) => g.title), ['사람이 고친 목표', '사람이 더한 목표'], '모델이 바꿔 쓴 말은 쓰지 않는다')
  assert.deepEqual([d.goals[0].from.messageId, d.goals[0].kpi.target, !!d.goals[0].milestone, d.goals[1].by], [m1, 1, true, 'person'])
  const { withLang } = await import('../lib/lang.js')
  for (const l of ['ko', 'en']) {
    const { job } = await withLang(l, () => J.read(me.id, tid)), w = R.wires[0]
    assert.deepEqual([job.result.draft.wires.find((x) => x.id === w.key || x.key === w.key || x.title === w[l])?.title, job.input.first.asks[0].label], [w[l], R.interview.find((x) => x.id === 'decider').label[l]], '줄과 칸의 이름은 읽는 사람의 언어로')
  }
  assert.deepEqual([j.input.first.goals.length, j.input.goals[0].title], [2, '사람이 고친 목표'], '창을 닫았다 열어도 「이전」으로 갈 수 있다')
  const p = await http(me, 'PUT', `${tid}/goals`, { doc: d, baseId: null, purpose: j.input.purpose })
  assert.equal(p.status, 200, JSON.stringify(p.body))
  assert.equal((await PN.noteRow(me.id, tid)).note.intent, '고객을 기다리게 하지 않는다')
  assert.equal(await look(me, tid), null)
})

test('PG-J-06 지워진 메시지의 구절은 사라진다 · 하루 뒤에는 결과를 지운다', { skip }, async () => {
  const { me } = await setup(), { tid, m1 } = await filled(me)
  says = () => FIRST
  await put(me, tid); await over(me, tid)
  await q('delete from pro_messages where id=$1', [m1])
  // (no one opened it: cleared by the server's own round)
  await J._test.sweep()
  assert.ok(!JSON.stringify((await q('select result from pro_project_goal_jobs where project_id=$1', [tid]))[0]).includes('견적 회신이 지금은 3일 걸려요'), '행에서도')
  assert.equal((await look(me, tid)).result.purpose.evidence, undefined)
  // (a draft for the board: what its ops, the days that differ and what found no place were found in)
  const from = { messageId: m1, text: '견적 회신이 지금은 3일 걸려요' }
  await q(`update pro_project_goal_jobs set result = result || $2::jsonb where project_id=$1`, [tid, { ops: [{ op: 'add_check', id: 'new:a', wire: 'work', level: 1, text: '확인할 것', from, found: from }], conflicts: [{ title: '회신', dates: [{ due: '2027-03-01', from }, { due: '2027-03-05' }] }], unplaced: [{ text: '회신', from }] }])
  const { result: kept } = await look(me, tid)
  assert.deepEqual([kept.ops, kept.conflicts[0].dates, kept.unplaced], [[{ op: 'add_check', id: 'new:a', wire: 'work', level: 1, text: '확인할 것' }], [{ due: '2027-03-01' }, { due: '2027-03-05' }], [{ text: '회신' }]])
  assert.ok(!JSON.stringify((await q('select result from pro_project_goal_jobs where project_id=$1', [tid]))[0]).includes(from.text))
  await q(`update pro_project_goal_jobs set finished_at = now() - interval '25 hours' where project_id=$1`, [tid])
  assert.equal(await look(me, tid), null)
  await J._test.sweep()
  assert.equal((await q('select 1 from pro_project_goal_jobs where project_id=$1', [tid])).length, 0)
})

test('PG-J-07 자료가 거의 없으면 질문으로 시작한다 · 주인만', { skip }, async () => {
  const { me, mate, stranger } = await setup()
  const tid = (await PS.createProject({ userId: me.id, title: '새 일' })).id
  await say(tid, 'user', '이제 시작해요')
  says = (mode) => ({ questions: R.interview.map((t) => ({ id: t.id, text: `${mode} ${t.id}?` })) })
  await put(me, tid)
  const { result } = await over(me, tid)
  assert.deepEqual([result.mode, result.questions.length, result.questions[0].text], ['ask', 4, 'interview goal?'])
  await q(`insert into pro_project_members(thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [tid, mate.id, me.id, TENANT])
  for (const [u, status] of [[mate, 403], [stranger, 404]]) for (const m of ['POST', 'GET']) assert.equal((await http(u, m, `${tid}/goals/job`, m === 'POST' ? { kind: 'start' } : undefined)).status, status)
  assert.equal((await http(mate, 'GET', `${tid}/goals`)).body.job, undefined, '함께하는 사람의 패널에는 없다')
})

test('PG-J-08 그사이 바뀐 목적은 말없이 덮어쓰지 않는다 · 목표를 저장하지 못하면 목적도 그대로', { skip }, async () => {
  const { me } = await setup(), { tid } = await filled(me)
  const intent = async () => (await PN.noteRow(me.id, tid))?.note.intent || ''
  says = (mode) => (mode === 'frame' ? DRAFT : FIRST)
  await put(me, tid)
  const { result } = await over(me, tid)
  await put(me, tid, { kind: 'draft', purpose: '회신을 빠르게 한다', goals: [{ title: '견적을 하루 안에 회신한다' }] })
  const doc = (await over(me, tid)).result.draft
  assert.equal(result.purposeWas, '', '읽을 때의 목적이 함께 온다')
  // on another screen meanwhile, in the principles
  await PS.withProject(tid, (tx) => PN.writeIntent(tx, me.id, '다른 화면에서 고친 목적'))
  const body = { doc, baseId: null, purpose: '회신을 빠르게 한다', purposeWas: result.purposeWas }
  let r = await http(me, 'PUT', `${tid}/goals`, body)
  assert.deepEqual([r.status, r.body.code, r.body.purpose], [409, 'purpose_changed', '다른 화면에서 고친 목적'])
  assert.ok(r.body.error.includes('다른 화면에서 고친 목적'))
  assert.equal((await http(me, 'GET', `${tid}/goals`)).body.empty, true, '목표도 저장하지 않는다')
  assert.equal((await look(me, tid)).status, 'done', '초안은 그대로')
  // the goals can't be kept (evidence that is not this project's): the purpose is not written either
  r = await http(me, 'PUT', `${tid}/goals`, { ...body, purposeWas: r.body.purpose, doc: { ...doc, goals: [{ ...doc.goals[0], from: { messageId: crypto.randomUUID(), text: 'x' } }] } })
  assert.deepEqual([r.status, r.body.code], [400, 'bad_evidence'])
  assert.equal(await intent(), '다른 화면에서 고친 목적')
  // pressed again, having been told
  r = await http(me, 'PUT', `${tid}/goals`, { ...body, purposeWas: '다른 화면에서 고친 목적' })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  assert.equal(await intent(), '회신을 빠르게 한다')
  r = await http(me, 'PUT', `${tid}/goals`, { ...body, baseId: null, purpose: '늦게 온 목적' })
  assert.deepEqual([r.status, r.body.code, await intent()], [409, 'stale', '회신을 빠르게 한다'])
})

test('PG-J-09 한 사람 · 한 회사가 동시에 하는 수 · 넘으면 차례를 기다린다 · 다시 읽는 중에는 정리를 받지 않고 알린다', { skip }, async () => {
  const { me, mate } = await setup()
  const tids = []
  for (let i = 0; i < 3; i++) tids.push((await filled(me)).tid)
  const other = (await filled(mate)).tid
  let go; const held = new Promise((r) => { go = r })
  says = async (mode) => { await held; return mode === 'frame' ? DRAFT : FIRST }
  const most = J.JOBS.perCompany
  try {
    for (const t of tids) await put(me, t)
    assert.deepEqual(await Promise.all(tids.map(async (t) => (await look(me, t)).status)), ['running', 'running', 'queued'], '한 사람은 둘까지')
    J.JOBS.perCompany = 2
    assert.equal((await put(mate, other)).body.job.status, 'queued', '회사의 자리가 찼다')
    J.JOBS.perCompany = most
    await J._test.tick()
    assert.equal((await look(mate, other)).status, 'running', '다른 사람은 먼저 온 이의 셋째를 기다리지 않는다')
    const r = await http(me, 'POST', `${tids[0]}/goals/job`, { kind: 'draft', purpose: '적은 목적', goals: [{ title: '적은 목표' }] })
    assert.deepEqual([r.status, r.body.code], [409, 'busy'])
    assert.equal((await look(me, tids[0])).kind, 'start')
  } finally { J.JOBS.perCompany = most; go() }
  for (const t of tids.slice(0, 2)) await over(me, t)
  await J._test.tick()
  assert.equal((await over(me, tids[2])).status, 'done', '자리가 나면 이어서 한다')
  await over(mate, other)
  // the same press again is the same work; another set from another device is not taken for it
  let end; const slow = new Promise((ok) => { end = ok })
  says = async () => { await slow; return DRAFT }
  const mineNow = { kind: 'draft', purpose: '적은 목적', goals: [{ title: '적은 목표' }], answers: [] }
  const one = (await put(me, tids[0], mineNow)).body.job.id
  assert.equal((await put(me, tids[0], mineNow)).body.job.id, one)
  const two = await http(me, 'POST', `${tids[0]}/goals/job`, { ...mineNow, goals: [{ title: '다른 기기의 목표' }] })
  assert.deepEqual([two.status, two.body.code], [409, 'busy'])
  end(); await over(me, tids[0])
})
