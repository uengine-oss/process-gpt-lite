// 지도 프로세스의 보드 · 지도 건의 업무 화면 — 실제 DB(로컬 Supabase, 이 시험만의 회사) · 실제 지도 엔진 코드(PRO_ONTO_ENGINE=map — 건을 시작하고
// 옮기는 것은 실제 경로 routes/ontology.js), 회사 그래프는 메모리 대역(test/fixtures/fakeGraph.mjs — 로컬에는 Ontological 이 없다). 모델은 부르지
// 않는다(부르면 빈 답). change process-board-map-bpmn — server/lib/boards/mapBoard.js · work.js.
//   MB-I-01 허브: 지도의 프로세스도 보드 — 진행 중 · 내 차례(지도가 잡아 둔 단계는 아님) · 건 수, kind map · 단계(제안)
//           DG-01 끝난 건만 최근에 움직인 지도 프로세스가 위로 온다
//   MB-I-02 보드: 열 = 정의를 그때 펼친 단계 + 완료(key = actId), 카드 = 두 엔진의 건이 지금 있는 단계(옮긴 스냅샷 건은 마지막 인스턴스), 열마다 건 수 ·
//           병목, 끝난 건은 완료, 보는 사람 규칙(관리자 모두 · 맡지 않은 구성원 없음), 옮겨 온 Classic 정의 링크
//   MB-I-03 아무것도 저장하지 않음: 보드 · 허브를 읽어도 그래프 쓰기 · 정의 · 양식 · 보드용 행이 늘지 않는다
//   MB-I-04 지도 건의 업무 화면: 지도가 잡아 둔 단계 — 「진행」은 건의 주인에게만, 누르면(지도의 진행) 사람의 차례 → 승인(엔진의 제출 — 지도가 다음
//           단계를 정함) → 보드의 열이 바뀜. 지시 · 결과 양식 · 요청 탭, 피드백은 대화의 모델로, 다시 진행 · 버림 없음(409), 보드는 지도 프로세스의 것
//   MB-I-05 프로젝트: 지도 건은 첫 인스턴스로 묶임(옮겨 새 인스턴스가 돼도 그대로) — 보드 · 허브의 프로젝트 거르기
//   MB-I-06 읽는 시간: 500건(두 엔진이 남기는 모양 그대로 넣은 건) 보드 한 번 · 허브 한 번 — 걸린 시간을 적는다(느슨한 상한)
// 사람 · 회사는 지어낸 것(가나정밀 — 윤가람: 건을 시작한 사람 · 영업, 도윤서: 설계, 정하윤: 구성원, 한서윤: 관리자).
// Run: NODE_PATH=… node --test --test-concurrency=1 --experimental-test-module-mocks test/board-map.integration.test.js  (needs the local Supabase)
import test, { after, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = `mb-test-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, {
  DOTENV_CONFIG_QUIET: 'true', PRO_BACKGROUND: '0', PRO_ONTOLOGY_WORKER: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_ONTO_ENGINE: 'map',
  PRO_CONTEXT_ROUTER_URL: '', PRO_JUDGE_URL: '', PRO_MINER_URL: '', PRO_LLM_BASE_URL: 'https://llm.fake.example/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off',
  PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9',
})

const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
const G = await fakeGraph(mock)
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const { actId } = await import('../lib/ontology/run.js')
const B = await import('../lib/boards/service.js')
const MB = await import('../lib/boards/mapBoard.js')
const W = await import('../lib/boards/work.js')
const E = await import('../lib/engine.js')
const up = await q('select 1').then(() => true, () => false)
const skip = up ? false : 'no database'

const real = globalThis.fetch
globalThis.fetch = async (url, init = {}) => {
  if (String(url).startsWith(config.llm.baseUrl)) return Response.json({ choices: [{ message: { content: '{}' }, finish_reason: 'stop' }] })
  return real(url, init)
}
const LIMIT = { timeout: 240_000, skip }

// ---- the company map: 견적 요청 처리(가상) — 요청 검토(영업) → 현장 실측(설계) → 견적서 작성(영업) → 고객 회신(영업) ----
const PROC = 'p:mb-quote'
const NAME = '견적 요청 처리(가상)'
const TASKS = [['요청 검토', '영업'], ['현장 실측', '설계'], ['견적서 작성', '영업'], ['고객 회신', '영업']]
const chain = (keys) => [...keys.slice(1).map((to, i) => ({ from: keys[i], to, p: 1, n: 20 })), { from: keys.at(-1), to: '__end__', p: 1, n: 20 }]
const LOAD = 'p:mb-load'
G.seed(TENANT, {
  tasks: TASKS.map(([key, role]) => ({ key, role, n: 20, definition_md: `---\nrole: ${role}\n---\n${key} 단계 — 받은 내용을 확인하고 결과를 적는다(가상)` })),
  processes: [{ key: PROC, name: NAME, tasks: TASKS.map(([k]) => k), entries: ['요청 검토'], status: 'suggested', cases: 20 },
    { key: LOAD, name: '대량 견적(가상)', tasks: TASKS.map(([k]) => k), entries: ['요청 검토'], status: 'adopted', cases: 500 }],
  next: chain(TASKS.map(([k]) => k)),
})

// ---- people ----
const stamp = crypto.randomBytes(3).toString('hex')
const made = { users: [], defs: [] }
async function person(name, key, { isAdmin = false, role = null } = {}) {
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  const id = crypto.randomUUID()
  const email = `pro-mb-${key}-${stamp}@example.test`
  await q('insert into users (id, email, username, tenant_id, is_agent, is_admin) values ($1,$2,$3,$4,false,$5)', [id, email, name, TENANT, isAdmin])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, id])
  if (role) await q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3)`, [TENANT, role, id])
  const [t] = await q(`insert into pro_threads(user_id, kind, title) values ($1,'chat','채팅') returning id`, [id])
  made.users.push(id)
  return { id, email, name, thread: t.id }
}
let GARAM, DOYUN, HAYUN, SEO
async function people() {
  if (GARAM) return
  GARAM = await person('윤가람', 'garam', { role: '영업' })
  DOYUN = await person('도윤서', 'doyun', { role: '설계' })
  HAYUN = await person('정하윤', 'hayun')
  SEO = await person('한서윤', 'seo', { isAdmin: true })
}

after(async () => {
  globalThis.fetch = real
  for (const c of closers) c()
  if (!up) return
  const cases = (await q('select id::text as id, instances from pro_po_cases where tenant_id=$1', [TENANT]).catch(() => [])) || []
  const insts = cases.flatMap((c) => c.instances || [])
  for (const c of cases) {
    await q('delete from pro_case_steps where case_id=$1', [c.id]).catch(() => {})
    await q('delete from pro_case_runs where case_id=$1', [c.id]).catch(() => {})
  }
  if (insts.length) {
    await q(`delete from notifications where url in (select '/todolist/' || id::text from todolist where proc_inst_id = any($1))`, [insts]).catch(() => {})
    await q('delete from todolist where proc_inst_id = any($1)', [insts]).catch(() => {})
    await q('delete from pro_messages where thread_id in (select id from pro_threads where kind=$1 and ref = any($2))', ['process', insts]).catch(() => {})
    await q('delete from pro_threads where kind=$1 and ref = any($2)', ['process', insts]).catch(() => {})
    await q('delete from pro_step_ui where proc_inst_id = any($1)', [insts]).catch(() => {})
    await q('delete from bpm_proc_inst where proc_inst_id = any($1)', [insts]).catch(() => {})
  }
  for (const tbl of ['pro_instance_projects', 'pro_po_cases', 'pro_onto_answers', 'pro_policy_decisions', 'handover_events', 'pro_role_assignments', 'pro_team_members', 'pro_run_settings', 'pro_case_lanes', 'pro_def_links', 'notifications']) {
    await q(`delete from ${tbl} where tenant_id=$1`, [TENANT]).catch(() => {})
  }
  for (const d of made.defs) await q('delete from proc_def where id=$1 and tenant_id=$2', [d, TENANT]).catch(() => {})
  for (const id of made.users) {
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [id]).catch(() => {})
    await q('delete from pro_threads where user_id=$1', [id]).catch(() => {})
    await q('delete from notifications where user_id=$1', [id]).catch(() => {})
    await q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
    await q('delete from users where id=$1', [id]).catch(() => {})
  }
  await q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  await pool.end()
})

// ---- the map's routes, as the server mounts them (start · move a case, 진행 a step) ----
let base = null
const closers = []
async function call(who, method, p, body) {
  if (!base) {
    const express = (await import('express')).default
    const { ontologyRoutes } = await import('../routes/ontology.js')
    const app = express()
    app.use(express.json())
    app.use('/api', ontologyRoutes((req, res, next) => {
      const me = [GARAM, DOYUN, HAYUN, SEO].find((x) => x?.id === req.headers['x-test-user'])
      if (!me) return res.status(401).json({ error: 'unauthorized' })
      req.user = { id: me.id, email: me.email, name: me.name }; next()
    }))
    const s = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
    closers.push(() => s.close())
    base = `http://127.0.0.1:${s.address().port}/api`
  }
  const r = await real(`${base}${p}`, { method, headers: { 'x-test-user': who.id, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  return { status: r.status, body: await r.json().catch(() => null) }
}
const me = (u) => ({ id: u.id, email: u.email, name: u.name })
const code = async (p, c) => { try { await p; assert.fail(`expected ${c}`) } catch (e) { assert.equal(e.code, c, e.message); return e } }
const caseRow = async (id) => (await q('select *, bundle as proc from pro_po_cases where id=$1', [id]))[0]
async function started(subject, at = null) {
  const r = await call(GARAM, 'POST', '/ontology/cases', { proc: PROC, entry: '요청 검토', subject, body: `${subject} — 교육장 인테리어 견적(가상)`, customer: subject.split(' ')[0], kind: 'manual' })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  if (at) assert.equal((await call(GARAM, 'POST', `/ontology/cases/${r.body.caseId}/move`, { task: at, reason: '시험 배치' })).status, 200)
  return caseRow(r.body.caseId)
}
const col = (d, task) => d.columns.find((c) => c.key === actId(task))
const cardsIn = (d, task) => d.cards.filter((c) => c.stages.includes(actId(task)) && !c.closed)

// a case the map runs through a snapshot definition it made (engine bpm — the engine is Process GPT's; here as that engine leaves one): it
// was moved once, so its first instance is closed and it runs in a second one, at 고객 회신
let SNAP = null
async function snapshotCase() {
  if (SNAP) return SNAP
  const pid = `onto_mb_${stamp}`
  made.defs.push(pid)
  const acts = TASKS.map(([k, role]) => ({ id: actId(k), name: k, role, type: 'userTask', tool: `formHandler:${pid}_${actId(k)}_form`, agentMode: 'none', instruction: `${k} 지시(가상)`, checkpoints: [] }))
  const ids = ['start', ...acts.map((a) => a.id), 'end']
  const definition = { processDefinitionId: pid, processDefinitionName: `${NAME} · 스냅샷`, roles: [...new Set(TASKS.map(([, r]) => r))].map((name) => ({ name })),
    events: [{ id: 'start', name: '요청 도착', type: 'startEvent' }, { id: 'end', name: '끝', type: 'endEvent' }], gateways: [], activities: acts,
    sequences: ids.slice(1).map((t, i) => ({ id: `s_${ids[i]}_${t}`, source: ids[i], target: t, condition: '' })) }
  await q(`insert into proc_def (id, name, definition, bpmn, tenant_id, isdeleted, type) values ($1,$2,$3,'',$4,false,'bpmn')`, [pid, definition.processDefinitionName, definition, TENANT])
  const first = `${pid}.${crypto.randomUUID()}`, now = `${pid}.${crypto.randomUUID()}`
  const bindings = [{ role: '영업', userId: GARAM.id, name: GARAM.name, from: 'settings' }]
  const [c] = await q(`insert into pro_po_cases (tenant_id, bundle, entry_task, started_by, trigger, instances, snapshots, engine, request, run_mode, bindings, status)
                       values ($1,$2,'요청 검토',$3,$4,$5,$6,'bpm',$7,'hotl',$8,'running') returning id::text as id`,
  [TENANT, PROC, GARAM.id, { kind: 'mail', subject: '바다상사 견적' }, [first, now], [pid, pid], { subject: '바다상사 견적', customer: '바다상사' }, JSON.stringify(bindings)])
  await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, tenant_id, status, start_date, participants, current_activity_ids, updated_at)
           values ($1,$2,$3,$4,'COMPLETED',now() at time zone 'Asia/Seoul' - interval '3 days',$5,'{}',now() - interval '2 days'),
                  ($6,$2,$3,$4,'RUNNING',now() at time zone 'Asia/Seoul' - interval '2 days',$5,$7,now() - interval '5 hours')`,
  [first, `${NAME} · 바다상사 견적`, pid, TENANT, [GARAM.id], now, [actId('고객 회신')]])
  await q(`insert into todolist (id, tenant_id, user_id, username, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, start_date)
           values (gen_random_uuid(),$1,$2,$3,$4,$4,$5,$6,'고객 회신','IN_PROGRESS', now() at time zone 'Asia/Seoul' - interval '5 hours')`, [TENANT, GARAM.id, GARAM.name, now, pid, actId('고객 회신')])
  SNAP = { id: c.id, first, now, pid }
  return SNAP
}

let K = null // the cases of 견적 요청 처리, placed
async function placed() {
  if (K) return K
  await people()
  K = {
    a: await started('가온상사 견적'),
    b: await started('나래물산 견적', '현장 실측'),
    c: await started('다솜가구 견적', '견적서 작성'),
    d: await started('라온전자 견적', '견적서 작성'),
    e: await started('마루식품 견적', '견적서 작성'),
  }
  // one finished: ended by its engine (a 고객 회신 handed in — here as the engine leaves it: the case done, its instance closed)
  K.f = await started('사랑의원 견적', '고객 회신')
  await q(`update todolist set status='DONE', end_date=now() where proc_inst_id = any($1)`, [K.f.instances])
  await q(`update pro_po_cases set status='done', updated_at=now() where id=$1`, [K.f.id])
  await q(`update bpm_proc_inst set status='COMPLETED', end_date=now() at time zone 'Asia/Seoul', current_activity_ids='{}' where proc_inst_id = any($1)`, [K.f.instances])
  K.snap = await snapshotCase()
  return K
}

test('MB-I-01 허브 — 지도의 프로세스도 보드(진행 중 · 내 차례 · 건 수), 지도가 잡아 둔 단계는 내 차례가 아님', LIMIT, async () => {
  await placed()
  const hub = await B.listBoards(me(SEO))
  const m = hub.boards.find((b) => b.kind === 'map' && b.id === PROC)
  assert.ok(m, JSON.stringify(hub.boards))
  assert.deepEqual([m.name, m.stage, m.open, m.cases], [NAME, 'suggested', 6, 7])
  // (the steps of a 제안 process wait for the case owner's 「진행」 — held, so they are nobody's turn yet)
  assert.equal((await B.listBoards(me(GARAM))).boards.find((b) => b.id === PROC).mine, 1, '스냅샷 건의 고객 회신만 윤가람의 차례')
  // a member who takes part in none of them: the process is offered (제안), with nothing in it
  const h = (await B.listBoards(me(HAYUN))).boards.find((b) => b.id === PROC)
  assert.deepEqual([h?.open, h?.cases], [0, 0])
})

test('DG-01 허브 순서 — 끝난 건만 최근에 움직인 지도 프로세스가 위로 온다', LIMIT, async () => {
  await placed()
  const inst = `onto-map.${crypto.randomUUID()}`
  const [c] = await q(`insert into pro_po_cases (tenant_id, bundle, entry_task, started_by, trigger, instances, snapshots, engine, request, run_mode, bindings, status, updated_at)
                       values ($1,$2,'요청 검토',$3,'{}',$4,'{}','map','{}','hotl','[]','done',now()) returning id::text as id`, [TENANT, LOAD, GARAM.id, [inst]])
  await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, tenant_id, status, start_date, participants, current_activity_ids, updated_at)
           values ($1,'끝난 건(가상)','onto-map',$2,'COMPLETED',now() at time zone 'Asia/Seoul',$3,'{}',now() + interval '1 second')`, [inst, TENANT, [GARAM.id]])
  try {
    const { boards } = await B.listBoards(me(SEO))
    assert.deepEqual(boards.slice(0, 2).map((b) => b.id), [LOAD, PROC])
    assert.deepEqual([boards[0].open, boards[0].cases], [0, 1]); assert.ok(boards[0].last > boards[1].last)
    assert.equal((await B.listBoards(me(HAYUN))).boards.find((b) => b.id === LOAD).last, null, '볼 수 없는 건은 움직임이 아님')
  } finally {
    await q('delete from pro_po_cases where id=$1', [c.id]); await q('delete from bpm_proc_inst where proc_inst_id=$1', [inst])
  }
})

test('MB-I-02 보드 — 열은 정의를 그때 펼친 단계, 카드는 두 엔진의 건이 지금 있는 곳, 병목 · 완료 · 보는 사람', LIMIT, async () => {
  await placed()
  const d = await MB.getMapBoard(me(SEO), PROC)
  assert.deepEqual(d.columns.map((c) => c.name), ['요청 검토', '현장 실측', '견적서 작성', '고객 회신', '완료'])
  assert.deepEqual(d.columns.slice(0, -1).map((c) => c.key), TASKS.map(([k]) => actId(k)))
  assert.deepEqual([col(d, '현장 실측').role, col(d, '견적서 작성').role], ['설계', '영업'])
  // (「＋ 신규」: the first step's content starts a case — change process-board-case-flow)
  assert.deepEqual([d.board.kind, d.board.name, d.canStart, d.startForm?.fields.map((f) => [f.key, f.type])], ['map', NAME, true, [['body', 'textarea']]])
  assert.equal(d.total, 7)
  const names = (task) => cardsIn(d, task).map((c) => c.title.split(' · ').at(-1)).sort()
  assert.deepEqual(names('요청 검토'), ['가온상사 견적'])
  assert.deepEqual(names('현장 실측'), ['나래물산 견적'])
  assert.deepEqual(names('견적서 작성'), ['다솜가구 견적', '라온전자 견적', '마루식품 견적'])
  // the snapshot case: where its second instance is (the card is that instance), engine bpm
  const s = d.cards.find((c) => c.caseId === K.snap.id)
  assert.deepEqual([s.id, s.stages, s.engine], [K.snap.now, [actId('고객 회신')], 'bpm'])
  // per column the same counts the cards say; the bottleneck is where most are
  for (const c of d.columns.filter((x) => x.kind !== 'done')) assert.equal(d.stats[c.key].count, d.cards.filter((x) => !x.closed && x.stages.includes(c.key)).length, c.name)
  assert.equal(d.bottleneck, actId('견적서 작성'))
  assert.equal(d.stats.__done.count, 1)
  assert.equal(d.cards.find((c) => c.caseId === K.f.id).closed, true)
  // the request's words are the card's search
  assert.deepEqual(MB && (await MB.getMapBoard(me(SEO), PROC, { q: '다솜가구' })).cards.map((c) => c.caseId), [K.c.id])
  // the filters as a definition's board has them
  assert.deepEqual((await MB.getMapBoard(me(SEO), PROC, { stage: actId('현장 실측') })).cards.map((c) => c.caseId), [K.b.id])
  // who sees: the people of the cases (윤가람 started them all), not a member who is in none — an administrator all
  assert.equal((await MB.getMapBoard(me(GARAM), PROC)).total, 7)
  assert.equal((await MB.getMapBoard(me(HAYUN), PROC)).total, 0)
  // no such process: 404; no map connected: 503
  await code(MB.getMapBoard(me(SEO), 'p:nope'), 'not_found')
  await code(MB.getMapBoard(me(SEO), PROC, {}, { store: { ontologyEnabled: () => false } }), 'no_map')
  // a process moved from a Process GPT definition: its board links that definition's
  await q(`insert into pro_def_links (tenant_id, proc_key, proc_def_id, def_hash, state, at) values ($1,$2,$3,'h','linked',now())`, [TENANT, PROC, 'mb_classic_def']).catch((e) => assert.fail(e.message))
  assert.deepEqual((await MB.getMapBoard(me(SEO), PROC)).map.linked, { id: 'mb_classic_def', name: 'mb_classic_def' })
  await q('delete from pro_def_links where tenant_id=$1', [TENANT])
})

test('MB-I-03 아무것도 저장하지 않음 — 보드 · 허브를 읽어도 그래프 · 정의 · 양식 · 보드용 행이 그대로', LIMIT, async () => {
  await placed()
  const rows = async () => (await q(`select (select count(*) from proc_def where tenant_id=$1)::int as defs, (select count(*) from form_def where tenant_id=$1)::int as forms,
                                            (select count(*) from pro_po_cases where tenant_id=$1)::int as cases, (select count(*) from bpm_proc_inst where tenant_id=$1)::int as insts,
                                            (select count(*) from todolist where tenant_id=$1)::int as todos`, [TENANT]))[0]
  const before = { writes: G.writes(TENANT), ...(await rows()) }
  await MB.getMapBoard(me(SEO), PROC)
  await MB.getMapBoard(me(GARAM), PROC, { status: 'open' })
  await B.listBoards(me(SEO))
  assert.deepEqual({ writes: G.writes(TENANT), ...(await rows()) }, before)
})

test('MB-I-04 지도 건의 업무 화면 — 진행(주인만) → 사람의 차례 → 승인이 지도 엔진에 닿아 다음 단계로, 다시 진행 · 버림 없음', LIMIT, async () => {
  await placed()
  const inst = K.a.instances[0]
  // the step the map holds for its owner's 「진행」 (a 제안 process: each step)
  const own = await W.workOf(me(GARAM), inst, { asked: actId('요청 검토') })
  assert.equal(own.work.reason.code, 'held', JSON.stringify(own.work.reason))
  assert.deepEqual(own.work.actions, ['release'])
  assert.equal(own.work.mapBoard, PROC)
  assert.equal(own.work.board, null)
  assert.equal(own.work.map.engine, 'map')
  assert.equal(own.work.canDiscard, false)
  // the request is the oldest input (a map case has no 요청 접수 step)
  assert.deepEqual(own.work.history.map((h) => h.name), ['요청'])
  assert.equal(own.work.history[0].fields.find((f) => f.key === 'subject').text, '가온상사 견적')
  // an administrator may 진행 too; someone who does not own the case sees why, no button
  assert.deepEqual((await W.workOf(me(SEO), inst, {})).work.actions, ['release'])
  // (a member not in the case does not see it at all)
  await code(W.workOf(me(HAYUN), inst, {}), 'forbidden')
  // a case stopped on the map (멈추기): no 「진행」 until 「이어 가기」 — the map refuses it too (runmode.decide 409); 이어 가기 brings it back
  const stop = await call(GARAM, 'POST', `/ontology/steps/${own.work.release.stepId}`, { action: 'stop' })
  assert.equal(stop.status, 200, JSON.stringify(stop.body))
  const stopped = (await W.workOf(me(GARAM), inst, {})).work
  assert.equal(stopped.reason.code, 'held')
  assert.equal(stopped.reason.paused, true)
  assert.deepEqual(stopped.actions, [])
  assert.equal((await call(GARAM, 'POST', `/ontology/steps/${own.work.release.stepId}`, { action: 'go' })).status, 409)
  const resumed = await call(GARAM, 'POST', `/ontology/cases/${K.a.id}/resume`)
  assert.equal(resumed.status, 200, JSON.stringify(resumed.body))
  assert.deepEqual((await W.workOf(me(GARAM), inst, {})).work.actions, ['release'])
  // 진행: the map's own (POST /ontology/steps/:id go) — the step is the person's now
  const go = await call(GARAM, 'POST', `/ontology/steps/${own.work.release.stepId}`, { action: 'go' })
  assert.equal(go.status, 200, JSON.stringify(go.body))
  const w = (await W.workOf(me(GARAM), inst, {})).work
  assert.equal(w.state, 'mine', JSON.stringify(w.reason))
  assert.equal(w.step.name, '요청 검토')
  assert.match(w.step.instruction, /요청 검토 단계/)
  assert.deepEqual(w.form.fields.map((f) => [f.key, f.text]), [['result', '요청 검토 결과']])
  // 피드백 goes to the conversation's model (the map's agent worker does not read a line sent back); no 다시 진행 · 버림
  assert.equal(w.agentWrites, false)
  assert.equal(w.canDiscard, false)
  await code(W.discard(me(SEO), inst, {}), 'map')
  assert.equal((await q('select coalesce(is_deleted,false) as gone from bpm_proc_inst where proc_inst_id=$1', [inst]))[0].gone, false)
  // 승인 — the work screen's hand-in (POST /todos/:id/submit → engine.js submitTodo): the map engine takes it and decides the next step
  await E.submitTodo({ me: me(GARAM), todoId: w.todoId, values: { result: '현장 실측이 필요해요(가상)' } })
  const d = await MB.getMapBoard(me(SEO), PROC)
  assert.deepEqual(cardsIn(d, '요청 검토').length, 0)
  assert.deepEqual(cardsIn(d, '현장 실측').map((c) => c.caseId).sort(), [K.a.id, K.b.id].sort())
  // the screen at the case's step now: 현장 실측, held again; what 요청 검토 gave is its first tab
  const next = (await W.workOf(me(GARAM), inst, {})).work
  assert.equal(next.step.name, '현장 실측')
  assert.deepEqual(next.history.map((h) => h.name), ['요청 검토', '요청'])
  assert.deepEqual(next.history[0].fields.map((f) => [f.label, f.text]), [['요청 검토 결과', '현장 실측이 필요해요(가상)']])
  // the snapshot case's screen: a definition's step — no 다시 진행, no 버림, its board the map process's
  const s = (await W.workOf(me(GARAM), K.snap.now, {})).work
  assert.deepEqual([s.state, s.step.name, s.mapBoard, s.board, s.map.engine, s.agentWrites, s.canDiscard], ['mine', '고객 회신', PROC, null, 'bpm', false, false])
  assert.equal(s.step.instruction, '고객 회신 지시(가상)')
  await code(W.discard(me(SEO), K.snap.now, {}), 'map')
})

test('MB-I-05 프로젝트 — 지도 건은 첫 인스턴스로 묶여 옮겨도 그대로, 보드 · 허브를 거른다', LIMIT, async () => {
  await placed()
  const [pj] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'project','교육장 인테리어(가상)') returning id::text as id`, [GARAM.id])
  try {
    // the snapshot case, hung from its screen (its instance now) — kept on its first instance
    assert.equal((await W.setProject(me(GARAM), K.snap.now, pj.id)).project.id, pj.id)
    const [l] = await q('select proc_inst_id from pro_instance_projects where tenant_id=$1 and thread_id=$2', [TENANT, pj.id])
    assert.equal(l.proc_inst_id, K.snap.first)
    // a map case too (its one instance)
    await W.setProject(me(GARAM), K.c.instances[0], pj.id)
    const d = await MB.getMapBoard(me(GARAM), PROC, { project: pj.id })
    assert.deepEqual(d.cards.map((c) => c.caseId).sort(), [K.snap.id, K.c.id].sort())
    assert.deepEqual(d.projects, [{ id: pj.id, title: '교육장 인테리어(가상)' }])
    assert.equal((await W.workOf(me(GARAM), K.snap.now, {})).work.project?.id, pj.id)
    const hub = await B.listBoards(me(GARAM), { project: pj.id })
    assert.deepEqual(hub.boards.map((b) => [b.kind, b.id, b.cases]), [['map', PROC, 2]])
  } finally {
    await q('delete from pro_instance_projects where tenant_id=$1', [TENANT])
    await q('delete from pro_threads where id=$1', [pj.id])
  }
})

test('MB-I-06 읽는 시간 — 500건 보드 한 번 · 허브 한 번', LIMIT, async () => {
  await people()
  const N = 500
  const keys = TASKS.map(([k]) => k)
  const rows = Array.from({ length: N }, (_, i) => ({ inst: `onto-map.${crypto.randomUUID()}`, at: keys[i % keys.length], i }))
  // the cases as the map engine leaves them (one instance each, its open step's work item), in a few statements
  const put = async (rows) => {
    const cases = await q(`insert into pro_po_cases (tenant_id, bundle, entry_task, started_by, trigger, instances, engine, request, run_mode, status)
                           select $1, $2, '요청 검토', $3, jsonb_build_object('kind','manual','subject', '대량 견적 ' || x.i), array[x.inst], 'map',
                                  jsonb_build_object('subject', '대량 견적 ' || x.i), 'hotl', 'running'
                           from unnest($4::text[], $5::int[]) as x(inst, i) returning id`, [TENANT, LOAD, GARAM.id, rows.map((r) => r.inst), rows.map((r) => r.i)])
    await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, tenant_id, status, start_date, participants, current_activity_ids, updated_at)
             select x.inst, '대량 견적 ' || x.i, null, $1, 'RUNNING', now() at time zone 'Asia/Seoul' - make_interval(hours => x.i % 72), array[$2::text], array[x.aid], now() - make_interval(mins => x.i)
             from unnest($3::text[], $4::int[], $5::text[]) as x(inst, i, aid)`, [TENANT, GARAM.id, rows.map((r) => r.inst), rows.map((r) => r.i), rows.map((r) => actId(r.at))])
    await q(`insert into todolist (id, tenant_id, user_id, username, proc_inst_id, root_proc_inst_id, activity_id, activity_name, status, start_date)
             select gen_random_uuid(), $1, $2, '윤가람', x.inst, x.inst, x.aid, x.task, 'IN_PROGRESS', now() at time zone 'Asia/Seoul' - make_interval(hours => x.i % 72)
             from unnest($3::text[], $4::int[], $5::text[], $6::text[]) as x(inst, i, aid, task)`, [TENANT, GARAM.id, rows.map((r) => r.inst), rows.map((r) => r.i), rows.map((r) => actId(r.at)), rows.map((r) => r.at)])
    return cases
  }
  assert.equal((await put(rows)).length, N)
  await MB.getMapBoard(me(SEO), LOAD) // (once warm: the first read of the modules and the pool's connections is not the board's)
  const t0 = performance.now()
  const d = await MB.getMapBoard(me(SEO), LOAD)
  const board = performance.now() - t0
  const t1 = performance.now()
  const hub = await B.listBoards(me(SEO))
  const hubMs = performance.now() - t1
  assert.equal(d.total, N)
  // (exactly 500: all of them, no 「최근 500건까지만」 — that is for more than 500, below)
  assert.equal(d.capped, false)
  assert.deepEqual(d.columns.slice(0, -1).map((c) => d.stats[c.key].count), [125, 125, 125, 125])
  assert.equal(hub.boards.find((b) => b.id === LOAD).open, N)
  // the one whose turn all of them are (윤가람 — every case's open step is hers): 「내 차례」 500
  const t2 = performance.now()
  const hers = await B.listBoards(me(GARAM))
  const hersMs = performance.now() - t2
  assert.equal(hers.boards.find((b) => b.id === LOAD).mine, N)
  console.log(`[MB-I-06] 500건 — 보드 ${Math.round(board)}ms · 허브 ${Math.round(hubMs)}ms(관리자) · ${Math.round(hersMs)}ms(내 차례 500건)`)
  assert.ok(board < 8000, `board ${board}ms`)
  assert.ok(hubMs < 8000, `hub ${hubMs}ms`)
  assert.ok(hersMs < 8000, `hub ${hersMs}ms`)
  // one more (501): the latest 500 and 「최근 500건까지만 보여요」 (process-board 「보이는 건과 회사 경계는…」 — 넘으면)
  await put([{ inst: `onto-map.${crypto.randomUUID()}`, at: keys[0], i: N }])
  const over = await MB.getMapBoard(me(SEO), LOAD)
  assert.equal(over.total, N)
  assert.equal(over.capped, true)
})
