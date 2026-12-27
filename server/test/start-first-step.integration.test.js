// 시작이 곧 첫 단계 완료 · 완료 기준 확인 — 실제 DB(이 시험만의 회사) · 실제 지도 엔진, 회사 그래프는 메모리 대역, 본판 엔진은 e2e/lib/fakeCompletion.js,
// 모델은 이 시험이 정한 답(change start-fills-first-step).
//   SF-S-01 지도의 「새 건」: 적은 글이 첫 단계의 결과로 남고 다음 단계가 바로 열린다 · 시작한 사람이 한 것이다 · 「데이터」 테이블에 한 줄
//   SF-S-02 이름 붙은 칸이 있는 첫 단계: 「새 건」이 그 칸들을 주고, 값은 그 칸의 key 로 남아 그 열에 쌓인다
//   SF-S-03 같은 규칙이 스냅샷 정의로 도는 건(bpm)에도: 첫 단계를 낸 것으로 시작하고 요청 접수를 거치지 않는다
//   SF-S-04 등록된 정의: 양식이 있으면 양식, 없으면 글 한 칸 — 둘 다 첫 단계의 출력이 되어 쌓인다 · 비워 두고 시작할 수도 있다
//   SF-S-05 카드에서 시작한 건: 모델이 칸을 옮기고 기준을 본다 — 다 있으면 끝내고, 모자라면 채워서 까닭과 함께 연다 · 모델이 없으면 연다
//   SF-S-06 시작이 대신 낼 수 없는 첫 단계(갈림길 · 파일 · 에이전트)와 사람이 없는 시작은 채워서 연다 · 내용 없는 시작은 빈 채로 연다
//   SF-S-07 완료 기준 확인: 채운 것 · 모자란 것과 까닭 · 모델이 없으면 failed · 확인은 그 글에만 붙는다(고친 글 · 지어낸 확인 · 남의 단계)
//   SF-S-09 단계가 하나뿐인 프로세스는 시작이 곧 끝이다 · 시작하다 서버가 멈춘 건은 적은 값을 채운 첫 단계로 이어진다
//   SF-S-08 두 번 누른 시작은 건 둘, 첫 단계는 각각 한 번 · 다음 단계는 하나씩
// Run: node --test --test-concurrency=1 --experimental-test-module-mocks test/start-first-step.integration.test.js
import test, { after, mock } from 'node:test'
import assert from 'node:assert/strict'
import { env, world, TENANT } from './fixtures/sor.mjs'
await env({ PRO_ONTO_ENGINE: 'map', PRO_ONTOLOGY_WORKER: '0', PRO_STEP_UI: 'off', PRO_MINER_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9', PRO_LLM_BASE_URL: 'https://llm.fake.example/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off', PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake' })
const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
const G = await fakeGraph(mock)
const { q } = await import('../lib/supa.js')
const { config } = await import('../config.js')
const { startFakeCompletion } = await import('../../e2e/lib/fakeCompletion.js')
const fc = await startFakeCompletion({ q })
config.completionUrl = fc.url
const real = globalThis.fetch
let model = null // (ask) => object | null: no answer
const asked = []
globalThis.fetch = async (url, init = {}) => {
  if (!String(url).startsWith('https://llm.fake.example')) return real(url, init)
  const m = JSON.parse(init.body).messages, ask = { system: m[0].content, ...(() => { try { return JSON.parse(m.at(-1).content) } catch { return {} } })() }
  const out = model?.(ask); asked.push(ask)
  if (!out) return new Response('{}', { status: 400 })
  return Response.json({ choices: [{ message: { content: JSON.stringify(out) }, finish_reason: 'stop' }] })
}
const { actId, startCase } = await import('../lib/ontology/run.js')
const S = await import('../lib/sor/index.js'), OB = await import('../lib/sor/outbox.js'), E = await import('../lib/engine.js'), FS = await import('../lib/firstStep.js')
const MB = await import('../lib/boards/mapBoard.js'), B = await import('../lib/boards/service.js'), WK = await import('../lib/boards/work.js')
const { autoKey } = await import('../lib/stepUi/fields.js')
const W = await world(), me = W.admin
const garam = await W.person('윤가람', 'garam'), hayun = await W.person('정하윤', 'hayun')
for (const [r, u] of [['영업', garam], ['설계', hayun]]) await q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3)`, [TENANT, r, u.id])
const task = (key, role, more = '') => ({ key, role, n: 9, definition_md: `---\nrole: ${role}\n${more}---\n${key}(가상)` })
const proc = (key, name, tasks, more = {}) => ({ key, name, tasks, entries: [tasks[0]], status: 'suggested', cases: 9, ...more })
const CRIT = ['고객 이름이 있다', '원하는 납기가 있다']
G.seed(TENANT, {
  tasks: [task('의뢰 받기', '영업'), task('가공 검토', '영업'), task('품목 접수', '설계', `outputs:\n  - name: 품목\n  - name: 수량\n    type: number\ncheckpoints:\n${CRIT.map((c) => `  - ${c}`).join('\n')}\n`),
    task('월 집계', '집계', `runner: agent\ncheckpoints:\n  - ${CRIT[0]}\n`), task('긴 글 둘', '영업', 'outputs:\n  - name: 배경\n  - name: 요구\n'), task('갈라 보기', '영업'), task('간단히', '영업'), task('제대로', '영업'), task('제안서 쓰기', '영업', 'outputs:\n  - name: 제안서\n    format: docx\n'), task('자동 집계', '영업', 'runner: agent\n')],
  processes: [proc('p:ss-a', '가공 의뢰(가상)', ['의뢰 받기', '가공 검토']), proc('p:ss-b', '품목 접수(가상)', ['품목 접수', '가공 검토']), proc('p:ss-c', '갈림 먼저(가상)', ['갈라 보기', '간단히', '제대로']),
    proc('p:ss-w', '관찰만(가상)', ['품목 접수', '가공 검토'], { status: 'paused' }),
    proc('p:ss-d', '파일 먼저(가상)', ['제안서 쓰기', '가공 검토']), proc('p:ss-e', '에이전트 먼저(가상)', ['자동 집계', '가공 검토']), proc('p:ss-auto', '자동 단계(가상)', ['의뢰 받기', '가공 검토'], { status: 'adopted' }), proc('p:ss-doc', '자동 파일 먼저(가상)', ['제안서 쓰기', '가공 검토'], { status: 'adopted' }), proc('p:ss-lane', '레인이 사람(가상)', ['월 집계', '가공 검토']), proc('p:ss-long', '긴 글(가상)', ['긴 글 둘', '가공 검토']), proc('p:ss-one', '한 번에(가상)', ['간단히'])],
  next: [{ from: '월 집계', to: '가공 검토', p: 1, n: 9 }, { from: '긴 글 둘', to: '가공 검토', p: 1, n: 9 }, { from: '의뢰 받기', to: '가공 검토', p: 1, n: 9 }, { from: '품목 접수', to: '가공 검토', p: 1, n: 9 }, { from: '가공 검토', to: '__end__', p: 1, n: 9 }, { from: '갈라 보기', to: '간단히', p: 0.5, n: 5 }, { from: '갈라 보기', to: '제대로', p: 0.5, n: 4 },
    { from: '간단히', to: '__end__', p: 1, n: 5 }, { from: '제대로', to: '__end__', p: 1, n: 4 }, { from: '제안서 쓰기', to: '가공 검토', p: 1, n: 9 }, { from: '자동 집계', to: '가공 검토', p: 1, n: 9 }],
})
after(async () => { globalThis.fetch = real; await fc.close(); for (const t of ['pro_case_steps', 'pro_case_runs', 'pro_case_lanes', 'pro_role_assignments']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {}); await W.clean(); setTimeout(() => process.exit(), 300).unref() })

const steps = async (inst) => (await q('select id::text as id, activity_name as name, status::text as status, user_id, output from todolist where proc_inst_id=$1 order by start_date, status', [inst]))
const line = (l) => l.map((t) => [t.name, t.status])
const val = (t) => Object.values(t.output || {})[0]
const keep = async (at) => { const c = await S.confirm(me, await S.propose(me, at)); const go = async () => { await q('update pro_sor_processes set next_run_at=now(), deep_at=null where id=$1', [c.id]); await OB.tick({ only: c.id, tenant: TENANT, max: 1 }) }
  return { go, rows: async () => { await go(); const r = await S.rows.list(me, null, c.tables[0]); return r.rows.map((x) => Object.fromEntries(r.columns.map((k) => [k.label, x.vals[k.id]]))) } } }
const judge = (unmet = []) => (a) => (a.checkpoints ? { results: a.checkpoints.map((x) => ({ i: x.i, ok: !unmet.includes(x.c), note: unmet.includes(x.c) ? '글에 없어요' : '적혀 있어요' })) } : null)
const code = async (p, status) => { try { await p } catch (e) { assert.equal(e.status, status, e.message); return e } assert.fail(`expected ${status}`) }

let kept = null
test('SF-S-01 지도의 「새 건」 — 첫 단계는 끝나 있고 다음 단계가 열리며, 테이블에 한 줄이 생긴다', async () => {
  const data = kept = await keep({ kind: 'map', key: 'p:ss-a' })
  const b = await MB.getMapBoard(garam, 'p:ss-a')
  assert.deepEqual([b.startForm.fields.map((f) => [f.key, f.type]), b.startForm.closes, b.startForm.checkpoints], [[['body', 'textarea']], true, []])
  const r = await startCase(garam, { procKey: 'p:ss-a', entry: '의뢰 받기', body: '브래킷 200개', typed: true })
  const l = await steps(r.instId)
  assert.deepEqual(line(l).sort(), [['가공 검토', 'IN_PROGRESS'], ['의뢰 받기', 'DONE']])
  const first = l.find((t) => t.name === '의뢰 받기')
  assert.deepEqual([val(first).result, first.user_id], ['브래킷 200개', garam.id])
  const { work } = await WK.workOf(garam, r.instId)
  assert.deepEqual([work.state, work.step.name, work.history.map((h) => h.name)], ['mine', '가공 검토', ['의뢰 받기']])
  assert.deepEqual(await data.rows(), [{ '건 이름': (await q('select proc_inst_name as n from bpm_proc_inst where proc_inst_id=$1', [r.instId]))[0].n, '의뢰 받기 결과': '브래킷 200개', '가공 검토 결과': null }])
  // someone whose role is not the first step's: it is still theirs, and the step after waits for its owner's 「진행」
  const h = await startCase(hayun, { procKey: 'p:ss-a', entry: '의뢰 받기', body: '축 10개', typed: true }), hl = await steps(h.instId)
  assert.deepEqual([hl.find((t) => t.name === '의뢰 받기').user_id, hl.find((t) => t.name === '가공 검토').status], [hayun.id, 'TODO'])
})
test('SF-S-02 이름 붙은 칸이 있는 첫 단계 — 그 칸을 받고, 그 열에 쌓인다', async () => {
  const data = await keep({ kind: 'map', key: 'p:ss-b' })
  const f = (await MB.getMapBoard(garam, 'p:ss-b')).startForm
  assert.deepEqual([f.fields.map((x) => [x.key, x.text, x.type]), f.checkpoints], [[[autoKey('품목'), '품목', 'textarea'], [autoKey('수량'), '수량', 'number']], CRIT])
  const r = await startCase(garam, { procKey: 'p:ss-b', entry: '품목 접수', values: { [autoKey('품목')]: '브래킷', [autoKey('수량')]: '200' }, typed: true })
  const v = val((await steps(r.instId)).find((t) => t.status === 'DONE'))
  assert.deepEqual([v[autoKey('품목')], v[autoKey('수량')], v.result], ['브래킷', 200, '품목: 브래킷\n수량: 200'])
  const [row] = await data.rows()
  assert.deepEqual([row['품목'], Number(row['수량'])], ['브래킷', 200])
  // what an item cannot hold is said by its name, and nothing starts
  const n = async () => (await q('select count(*)::int as n from pro_po_cases where tenant_id=$1', [TENANT]))[0].n, was = await n()
  for (const values of [{ [autoKey('품목')]: '축', [autoKey('수량')]: '열 개쯤' }, { [autoKey('품목')]: '가'.repeat(3001) }]) assert.match((await code(startCase(garam, { procKey: 'p:ss-b', entry: '품목 접수', values, typed: true }), 400)).message, /「(품목|수량)」/)
  assert.equal(await n(), was)
})
test('SF-S-03 스냅샷 정의로 도는 건 — 첫 단계를 낸 것으로 시작한다', async () => {
  fc.calls.length = 0
  const r = await startCase(garam, { procKey: 'p:ss-a', entry: '의뢰 받기', body: '플랜지 30개', typed: true, engine: 'bpm' })
  assert.equal(fc.calls[0].activity_id, actId('의뢰 받기')); assert.deepEqual(Object.values(fc.calls[0].form_values), [{ result: '플랜지 30개' }])
  const l = await steps(r.instId)
  assert.deepEqual(line(l).sort(), [['가공 검토', 'IN_PROGRESS'], ['의뢰 받기', 'DONE']])
  const RM = await import('../lib/ontology/runmode.js')
  const [row] = await q(`select * from todolist where proc_inst_id=$1 and status::text='IN_PROGRESS'`, [r.instId])
  assert.equal((await RM.gateStep(row)).act, 'person', '이어서 자기 차례인 사람에게 다시 묻지 않는다')
  // two steps side by side right after it: both open for the starter; the step after one of them is done waits as before
  await q(`insert into todolist select (jsonb_populate_record(null::todolist, to_jsonb(t) || jsonb_build_object('id', $2::text, 'activity_id', 'beside', 'activity_name', '나란한 단계'))).* from todolist t where id=$1`, [row.id, crypto.randomUUID()])
  const [beside] = await q(`select * from todolist where proc_inst_id=$1 and activity_id='beside'`, [r.instId])
  assert.equal((await RM.gateStep(beside)).act, 'person')
  await q(`update todolist set status='DONE' where id=$1`, [row.id]); await q('delete from pro_case_steps where todo_id=$1', [beside.id])
  assert.equal((await RM.gateStep(beside)).act, 'wait', '한 단계를 낸 뒤의 단계는 예전처럼 기다린다')
  // what a step's skill reads of the case still has the request
  assert.equal((await (await import('../lib/ontology/run.js')).prevOf(row)).body, '플랜지 30개')
  // nothing said: 요청 접수 as before, the first step open
  fc.calls.length = 0
  await startCase(garam, { procKey: 'p:ss-a', entry: '의뢰 받기', engine: 'bpm' })
  assert.equal(fc.calls[0].activity_id, 'intake')
})
test('SF-S-04 등록된 정의 — 양식이 없는 첫 단계도 적은 글이 출력이 되어 쌓인다', async () => {
  const ID = 'ss_plain'
  await q(`insert into proc_def (id, name, definition, bpmn, tenant_id, isdeleted, type) values ($1,$2,$3,'',$4,false,'bpmn')`, [ID, '방문 신청(가상)', { roles: [{ name: '영업', endpoint: '' }],
    activities: [{ id: 'ask', name: '신청', role: '영업', type: 'userTask', checkpoints: CRIT.slice(0, 1) }, { id: 'look', name: '확인', role: '영업', type: 'userTask' }], events: [{ id: 'start', type: 'startEvent', name: '시작' }, { id: 'end', type: 'endEvent', name: '끝' }], gateways: [],
    sequences: [{ id: 's0', source: 'start', target: 'ask' }, { id: 's1', source: 'ask', target: 'look' }, { id: 's2', source: 'look', target: 'end' }] }, TENANT])
  const data = await keep({ kind: 'def', key: ID })
  const b = await B.getBoard(garam, ID)
  assert.deepEqual([b.startForm.fields.map((f) => f.key), b.startForm.optional, b.startForm.checkpoints], [['result'], true, CRIT.slice(0, 1)])
  model = judge()
  const check = await FS.checkDefStart(garam, ID, { result: '가나정밀 방문' })
  const r = await E.startProcess({ me: garam, defId: ID, values: { result: '가나정밀 방문', checkpointCheck: { met: ['지어낸 것'], unmet: [] } }, check: check.seal })
  const l = await steps(r.instId)
  assert.deepEqual(line(l).sort(), [['신청', 'DONE'], ['확인', 'IN_PROGRESS']])
  assert.deepEqual([val(l.find((t) => t.status === 'DONE')).result, val(l.find((t) => t.status === 'DONE')).checkpointCheck.met], ['가나정밀 방문', CRIT.slice(0, 1)])
  const [row] = await data.rows()
  assert.ok(Object.values(row).includes('가나정밀 방문'), JSON.stringify(row))
  await E.startProcess({ me: garam, defId: ID, values: {} })
})
test('SF-S-05 카드에서 시작한 건 — 모델이 옮기고 본 뒤에만 끝낸다', async () => {
  const go = async (body) => { const r = await startCase(hayun, { procKey: 'p:ss-b', entry: '품목 접수', subject: '문의', body, kind: 'chat' }); return { r, l: await steps(r.instId) } }
  const fields = (o) => (a) => (a.fields ? { values: o } : judge(o.unmet || [])(a))
  model = fields({ [autoKey('품목')]: '브래킷', [autoKey('수량')]: '200' })
  const a = await go('가나정밀입니다. 브래킷 200개 다음 주까지요')
  assert.deepEqual(line(a.l).sort(), [['가공 검토', 'TODO'], ['품목 접수', 'DONE']])
  assert.equal(val(a.l.find((t) => t.status === 'DONE'))[autoKey('수량')], 200)
  const read = asked.find((x) => x.fields); assert.match(read.today, /^\d{4}-\d{2}-\d{2}$/); assert.ok(read.calendar.includes(read.today.slice(0, 4)), '날짜를 읽는 모델은 달력을 받는다')
  // one item is not said: open, with what was said
  model = fields({ [autoKey('품목')]: '브래킷', [autoKey('수량')]: null })
  const b = await go('브래킷이 필요해요')
  assert.equal(b.l.length, 1)
  const RM = await import('../lib/ontology/runmode.js')
  const [g] = await q('select id::text as id from pro_case_steps where case_id=$1', [b.r.caseId]); await RM.decide(hayun, g.id, { action: 'go' })
  assert.deepEqual((await WK.workOf(hayun, b.r.instId)).work.values, { [autoKey('품목')]: '브래킷', result: '품목: 브래킷' })
  // the criteria are not met: open, with why
  model = (x) => (x.fields ? { values: { [autoKey('품목')]: '브래킷', [autoKey('수량')]: 5 } } : judge(CRIT.slice(1))(x))
  const c = await go('브래킷 5개')
  const [gc] = await q('select id::text as id from pro_case_steps where case_id=$1', [c.r.caseId]); await RM.decide(hayun, gc.id, { action: 'go' })
  assert.deepEqual((await WK.workOf(hayun, c.r.instId)).work.values.checkpointCheck, { met: CRIT.slice(0, 1), unmet: CRIT.slice(1), notes: { [CRIT[0]]: '적혀 있어요', [CRIT[1]]: '글에 없어요' } })
  // no answer: open
  model = null
  assert.equal((await go('브래킷 9개')).l[0].status, 'TODO')
  // run by the definition and handed in with the start: no 요청 접수 carries the request — its own tab does, with who asked
  model = () => ({ results: [{ i: 0, ok: true, note: '' }] })
  const w = await startCase(garam, { procKey: 'p:ss-a', entry: '의뢰 받기', subject: '브래킷 문의', body: '브래킷 20개', from: '정하윤', customer: '다라전자', kind: 'mail', engine: 'bpm' })
  assert.deepEqual(line(await steps(w.instId)).filter((t) => t[0] === '의뢰 받기'), [['의뢰 받기', 'DONE']])
  const tabs = JSON.stringify((await WK.workOf(garam, w.instId)).work.history); assert.ok(tabs.includes('다라전자') && tabs.includes('브래킷 문의'), tabs)
  assert.ok((await kept.rows()).some((r) => r['건 이름'] === '브래킷 문의'), '요청에 제목이 있으면 그 제목이 건 이름 칸에')
  model = null
  // run by the definition, a step the agent drafts: not filled — the agent reads the request
  const d = await startCase(garam, { procKey: 'p:ss-auto', entry: '의뢰 받기', body: '해 주세요', kind: 'chat', engine: 'bpm' })
  const [dt] = (await steps(d.instId)).filter((t) => t.name === '의뢰 받기')
  // (the stand-in engine leaves these two out; completion writes them from the definition's agentMode · orchestration)
  await q(`update todolist set agent_mode='DRAFT', agent_orch='deepagents' where id::text=$1`, [dt.id])
  assert.deepEqual([dt.status === 'DONE', dt.output, (await WK.workOf(garam, d.instId)).work.values?.result ?? null], [false, null, null])
  // a step without criteria: whether the request already is its result is read
  model = (x) => ({ results: [{ i: 0, ok: false, note: '할 일이 남았어요' }] })
  assert.equal((await steps((await startCase(garam, { procKey: 'p:ss-a', entry: '의뢰 받기', body: '해 주세요', kind: 'chat' })).instId)).length, 1)
  model = (x) => ({ results: [{ i: 0, ok: true, note: '' }] })
  assert.equal((await steps((await startCase(garam, { procKey: 'p:ss-a', entry: '의뢰 받기', body: '브래킷 20개', kind: 'chat' })).instId)).length, 2)
})
test('SF-S-06 시작이 대신 낼 수 없는 첫 단계 · 사람이 없는 시작 · 내용 없는 시작', async () => {
  model = judge()
  for (const [key, entry, why] of [['p:ss-c', '갈라 보기', 'ways'], ['p:ss-d', '제안서 쓰기', 'file'], ['p:ss-e', '자동 집계', 'agent']]) {
    const f = (await MB.getMapBoard(garam, key)).startForm
    assert.deepEqual([f.closes, f.why], [false, why])
    assert.deepEqual((await steps((await startCase(garam, { procKey: key, entry, body: '브래킷', typed: true })).instId)).map((t) => t.status), ['IN_PROGRESS'], key)
  }
  // the agent's to the end: it stays the agent's · an agent's draft for a person: what the person wrote is the hand-in, nothing is drafted
  const mode = async (inst) => (await q('select activity_name as n, status::text as s, agent_mode::text as m from todolist where proc_inst_id=$1 order by start_date, status', [inst])).map((t) => [t.n, t.s, t.m])
  assert.deepEqual(await mode((await startCase(garam, { procKey: 'p:ss-e', entry: '자동 집계', body: '브래킷', typed: true })).instId), [['자동 집계', 'IN_PROGRESS', 'COMPLETE']])
  assert.deepEqual((await mode((await startCase(garam, { procKey: 'p:ss-auto', entry: '의뢰 받기', body: '브래킷', typed: true })).instId)).filter((t) => t[0] === '의뢰 받기'), [['의뢰 받기', 'DONE', null]])
  // run by the definition, a file the agent drafts: not handed in, not filled — the agent reads the request
  const doc = await startCase(garam, { procKey: 'p:ss-doc', entry: '제안서 쓰기', body: '브래킷 제안', typed: true, engine: 'bpm' })
  const [dt] = await q(`select id::text as id, status::text as s, output::text as o, (select a->>'agentMode' from proc_def d, jsonb_array_elements(d.definition::jsonb->'activities') a where d.id=todolist.proc_def_id and a->>'name'='제안서 쓰기' limit 1) as m from todolist where proc_inst_id=$1 and activity_name='제안서 쓰기'`, [doc.instId])
  assert.deepEqual([dt.s, dt.m, dt.o], ['IN_PROGRESS', 'draft', null])
  const r = await startCase(garam, { procKey: 'p:ss-a', entry: '의뢰 받기', subject: '의뢰', body: '메일 글', kind: 'mail', unattended: true })
  assert.deepEqual((await steps(r.instId)).map((t) => t.name), ['의뢰 받기'])
  const e = await startCase(garam, { procKey: 'p:ss-a', entry: '의뢰 받기' })
  assert.deepEqual((await steps(e.instId)).map((t) => [t.name, t.output]), [['의뢰 받기', null]])
})
test('SF-S-07 완료 기준 확인 — 까닭과 함께, 그 글에만', async () => {
  // 「갈라 보기」 has none; 품목 접수 opened by a start nobody was at
  model = null
  const r = await startCase(hayun, { procKey: 'p:ss-b', entry: '품목 접수', body: '메일', kind: 'mail', unattended: true })
  const [g] = await q('select id::text as id from pro_case_steps where case_id=$1', [r.caseId]); await (await import('../lib/ontology/runmode.js')).decide(hayun, g.id, { action: 'go' })
  const [t] = await steps(r.instId), values = { [autoKey('품목')]: '브래킷', result: '가나정밀' }
  assert.deepEqual(await E.checkTodo({ me: hayun, todoId: t.id, values }), { met: [], unmet: CRIT, notes: {}, failed: true })
  model = judge(CRIT.slice(1))
  const c = await E.checkTodo({ me: hayun, todoId: t.id, values })
  assert.deepEqual([c.met, c.unmet, c.notes[CRIT[1]]], [CRIT.slice(0, 1), CRIT.slice(1), '글에 없어요'])
  assert.match(asked.at(-1).output, /가나정밀/); assert.match(asked.at(-1).output, /품목: 브래킷/)
  await code(E.checkTodo({ me: garam, todoId: t.id, values }), 403)
  await code(E.checkTodo({ me: hayun, todoId: '00000000-0000-0000-0000-000000000000', values }), 404)
  await code(FS.checkMapStart(garam, { proc: 'p:ss-b', entry: '품목 접수', values: {} }), 400)
  assert.equal(await FS.checkMapStart(garam, { proc: 'p:ss-a', entry: '의뢰 받기', body: 'x' }), null)
  await code(FS.checkMapStart(garam, { proc: 'p:ss-w', entry: '품목 접수', values: { [autoKey('품목')]: '축' } }), 409) // (관찰: refused as its start is)
  // handed in as it is: the check stays with the result, what it met is ticked
  const SC = await import('../lib/stepCheck.js')
  assert.equal(SC.opened(c.seal, { at: `todo:${t.id}`, values: { ...values, result: '고친 글' }, fields: [{ key: autoKey('품목'), name: '품목' }] }), null)
  assert.equal(SC.opened(c.seal, { at: 'todo:other', values, fields: [{ key: autoKey('품목'), name: '품목' }] }), null)
  assert.equal(SC.opened(c.seal.slice(0, -2) + 'xx', { at: `todo:${t.id}`, values, fields: [{ key: autoKey('품목'), name: '품목' }] }), null)
  await E.submitTodo({ me: hayun, todoId: t.id, values: { ...values, checkpointCheck: { met: CRIT, unmet: [] } }, check: c.seal })
  const v = val((await steps(r.instId)).find((x) => x.id === t.id))
  assert.deepEqual([v.checkpointCheck.unmet, v.checkpointsChecked], [CRIT.slice(1), CRIT.slice(0, 1)])
})
test('SF-S-07 레인이 사람으로 정한 첫 단계도 확인한다', async () => {
  const check = () => FS.checkMapStart(garam, { proc: 'p:ss-lane', entry: '월 집계', body: '가나정밀 12건' })
  model = judge(CRIT.slice(0, 1))
  assert.equal(await check(), null, '에이전트의 단계에는 확인할 것이 없다')
  await q(`insert into pro_lane_agents (tenant_id, proc_key, role, mode, agents) values ($1,'p:ss-lane','집계','person','[]')`, [TENANT])
  try {
    assert.deepEqual((await MB.getMapBoard(garam, 'p:ss-lane')).startForm.checkpoints, CRIT.slice(0, 1))
    assert.deepEqual((await check()).unmet, CRIT.slice(0, 1))
  } finally { await q('delete from pro_lane_agents where tenant_id=$1', [TENANT]) }
})
test('SF-S-07 확인의 한도는 파일을 읽는 시간까지다', async () => {
  const SC = await import('../lib/stepCheck.js'), t0 = Date.now()
  const r = await SC.checkOf({ at: 'todo:x', checkpoints: CRIT, values: { result: '글' }, judge: () => new Promise(() => {}), timeoutMs: 200 })
  assert.deepEqual([r.failed, r.unmet, Date.now() - t0 < 5000], [true, CRIT, true])
})
test('SF-S-02 칸마다 긴 글을 적어도 건의 요청에서 말없이 잘리지 않는다', async () => {
  model = judge()
  const long = '가'.repeat(2900) + '끝'
  for (const engine of ['map', 'bpm']) {
    const r = await startCase(garam, { procKey: 'p:ss-long', entry: '긴 글 둘', values: { [autoKey('배경')]: long, [autoKey('요구')]: long }, typed: true, engine })
    const [c] = await q('select request from pro_po_cases where id=$1', [r.caseId])
    assert.equal(c.request.body.split('끝').length, 3, engine)
  }
})
test('SF-S-09 단계가 하나뿐이면 시작이 곧 끝 · 시작하다 멈춘 건은 적은 값으로 채워 연다', async () => {
  const r = await startCase(garam, { procKey: 'p:ss-one', entry: '간단히', body: '바로 끝낸 일', typed: true }), l = await steps(r.instId)
  assert.deepEqual([line(l), val(l[0]).result], [[['간단히', 'DONE']], '바로 끝낸 일'])
  const [i] = await q('select status::text as status from bpm_proc_inst where proc_inst_id=$1', [r.instId])
  assert.equal(i.status, 'COMPLETED')
  assert.ok((await WK.workOf(garam, r.instId)).work, '끝난 건의 업무 화면이 열린다')
  // the server stopped after the first step was made, before it was handed in: as its row was then
  model = judge()
  const s = await startCase(garam, { procKey: 'p:ss-b', entry: '품목 접수', values: { [autoKey('품목')]: '브래킷', [autoKey('수량')]: 200 }, typed: true })
  const [t] = (await steps(s.instId)).filter((x) => x.name === '품목 접수')
  assert.equal((await q('select trigger from pro_po_cases where id=$1', [s.caseId]))[0].trigger.filled, undefined, '끝난 뒤에는 사본을 남기지 않는다')
  await q(`update pro_po_cases set trigger = trigger || $2::jsonb where id=$1`, [s.caseId, { filled: { [autoKey('품목')]: '브래킷', [autoKey('수량')]: 200 } }])
  await q(`update todolist set status='IN_PROGRESS', output=null, draft=null where id::text=$1`, [t.id])
  const v = (await (await import('../lib/processes.js')).getTodo(t.id)).values
  assert.deepEqual([v[autoKey('품목')], v[autoKey('수량')]], ['브래킷', 200])
})
test('SF-S-08 함께 누른 시작은 각각 한 번씩 끝난다', async () => {
  const two = await Promise.all([1, 2].map((i) => startCase(garam, { procKey: 'p:ss-a', entry: '의뢰 받기', body: `동시 ${i}`, typed: true })))
  assert.notEqual(two[0].caseId, two[1].caseId)
  for (const r of two) assert.deepEqual(line(await steps(r.instId)).sort(), [['가공 검토', 'IN_PROGRESS'], ['의뢰 받기', 'DONE']])
})
