// 「마이닝」을 회사 프로세스 지도에 흡수 — 실제 DB(로컬 Supabase, 이 시험만의 회사) · 실제 지도 셈(build.js rebuild — 회사 그래프는 메모리 대역
// test/fixtures/fakeGraph.mjs, 모델은 가짜 fetch) · 실제 경로(routes/ontology.js · routes/mining.js). change mining-admin-project-cases(승인 요청
// A-1207-08 B → 2026-12-09 PO 2차 검수 「마이닝은 기존 프로세스 지도 내에 있는 기능에 중복 … 거기에 흡수」, D-1209-03).
// 프로젝트 건의 행은 lib/projectMining.js 가 쓰는 그대로(rowOf), 메일 업무의 건은 lib/mining/recorder.js 가 쓰는 모양(mail:<…> · 채팅 인계)으로 넣는다.
//   MAP-I-01 세 프로젝트의 위임 · 포크 · 병합과 메일 업무 네 건이 쌓이고 관리자가 「다시 셈하기」를 하면, 지도의 원천 필터 숫자(GET /ontology/process-sources)
//            에 두 흐름이 원천별로 나온다(프로젝트 흐름 1 · 3건, 메일 흐름 1 · 4건). 숫자를 읽어도 모델에 묻지 않고 그래프에 쓰지 않는다
//   MAP-I-02 구성원(관리자 아님)도 같은 숫자를 본다(200). 응답에는 숫자뿐 — 건 id · 사람 · 제목이 없다(건의 내용은 지금처럼 지도의 근거 규칙으로만)
//   MAP-I-03 회사 범위: 다른 회사의 같은 모양 프로젝트 건은 세지 않는다
//   MAP-I-04 「마이닝」 화면만 부르던 경로는 없다(404): /mining/me · scan · unclassified · cases/category · suggestions/:id(+ talk · steps · bpmn ·
//            register · hold) · project-flows. 지도가 쓰는 GET /mining/suggestions(「새 프로세스」의 「마이닝 추천」 재료)는 관리자에게 200, 구성원 403(이
//            change 전과 같음)
// 사람 · 회사는 지어낸 것이다(한서윤 — 영업 팀장 · 관리자, 문태오 — 견적 담당, 윤하람 — 설계 담당).
// Run: NODE_PATH=… node --test --test-concurrency=1 --experimental-test-module-mocks test/mapSources.integration.test.js  (needs the local Supabase)
import test, { after, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = `mapsrc-test-${crypto.randomBytes(3).toString('hex')}`
const OTHER = `mapsrc-other-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_ONTOLOGY_BOLT_URL = ''
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_JUDGE_URL = ''
process.env.PRO_MINER_URL = ''
process.env.PRO_LLM_BASE_URL = 'https://llm.fake.example/v1'
process.env.PRO_LLM_API_KEY = 'test'
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_LLM_MODEL = 'fake'
process.env.PRO_LLM_FAST_MODEL = 'fake'
process.env.PRO_DEEPAGENTS_URL = 'http://127.0.0.1:9'

const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
const G = await fakeGraph(mock, { validReads: true })
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const db = await q('select 1 from handover_events limit 1').then(() => true).catch(() => false)
const PM = await import('../lib/projectMining.js')
const B = await import('../lib/ontology/build.js')

// the fake model: name-labels → each text is its own name; the process's name → 「견적 작업 맡기기 · 병합」; anything else → nothing. Every call counted
const llm = { calls: 0 }
const real = globalThis.fetch
globalThis.fetch = async (url, init = {}) => {
  const u = String(url)
  if (!u.startsWith(config.llm.baseUrl)) return real(url, init)
  llm.calls++
  const b = JSON.parse(init.body || '{}')
  const user = (b.messages || []).filter((m) => m.role === 'user').map((m) => m.content).join('\n')
  let input = null
  try { input = JSON.parse(user) } catch { /* not JSON */ }
  let out = {}
  if (Array.isArray(input?.items)) out = { items: input.items.map((x) => ({ i: x.i, task: String(x.text).slice(0, 30), act: 'notify' })) }
  else if (Array.isArray(input?.steps) && 'starts_with' in input) out = input.steps.includes('병합') ? { name: '견적 작업 맡기기 · 병합', summary: '주인이 맡긴 견적 작업을 참여자가 하고 병합해요.' }
    : { name: `${input.starts_with} 흐름`, summary: '' }
  return Response.json({ choices: [{ message: { content: JSON.stringify(out) }, finish_reason: 'stop' }] })
}
const LIMIT = { timeout: 240_000 }

// ---- people · their roles (설정 › 팀 · 역할) ----
const stamp = crypto.randomBytes(3).toString('hex')
const made = { users: [] }
async function person(name, key, role, { isAdmin = false } = {}) {
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  const id = crypto.randomUUID()
  const email = `pro-mapsrc-${key}-${stamp}@uengine.org`
  await q('insert into users (id, email, username, tenant_id, is_agent, is_admin) values ($1,$2,$3,$4,false,$5)', [id, email, `mapsrc-${key}-${stamp}`, TENANT, isAdmin])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, id])
  if (role) await q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3)`, [TENANT, role, id])
  made.users.push(id)
  return { id, email, name }
}
let SEO, TAEO, HARAM
async function people() {
  if (SEO) return
  SEO = await person('한서윤', 'owner', '영업 팀장', { isAdmin: true })
  TAEO = await person('문태오', 'taeo', '견적 담당')
  HARAM = await person('윤하람', 'haram', '설계 담당')
}

// ---- a project's round, written as lib/projectMining.js writes it (rowOf): hand → take → the taker's agent's two steps → request → merge ----
const FLOW = ['작업 맡기기', '작업 가져가기', '단가표 확인', '견적서 초안 작성', '병합 요청', '병합']
const INSERT = `insert into handover_events (tenant_id, case_id, origin_room_id, source, is_explicit, from_room_id, to_room_id,
                  from_user_id, from_user_name, from_is_agent, to_user_id, to_user_name, to_role, to_is_agent, agent_orch,
                  activity_label, next_activity_label, norm_activity_label, instruction, reason, artifact_refs, trigger_message_uuid, occurred_at, returned_at)
                values ($1,$2,$2,$3,$4,$2,$2,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$20)`
let okSource = null
async function put(r, tenant) {
  const args = (src) => [tenant, r.case_id, src, r.is_explicit, r.from_user_id, r.from_user_name, r.from_is_agent, r.to_user_id, r.to_user_name, r.to_role,
    r.to_is_agent, r.agent_orch, r.activity_label, r.next_activity_label, r.norm_activity_label, r.instruction, r.reason, JSON.stringify(r.artifact_refs),
    r.trigger_message_uuid, r.occurred_at]
  // (a table that does not take the 'project' source yet: the row goes as agent_delegation with the project's mark — projectMining.writeEvents)
  if (okSource !== false) {
    try { await q(INSERT, args('project')); okSource = true; return } catch (e) { if (e.code !== '23514') throw e; okSource = false }
  }
  await q(INSERT, args('agent_delegation'))
}
const started = Date.now() - 6 * 3600_000
async function round(k, owner, taker, tenant = TENANT) {
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [tenant])
  const thread = crypto.randomUUID()
  // (the project thread: its owner is who sees each case's steps — as the map's evidence)
  if (tenant === TENANT) await q(`insert into pro_threads (id, user_id, kind, title) values ($1,$2,'project',$3)`, [thread, owner.id, `가나정밀 견적 ${k + 1}`])
  const caseId = PM.caseOfProject(thread)
  const at = (m) => new Date(started + k * 3_600_000 + m * 60_000).toISOString()
  const who = (p) => ({ id: p.id, name: p.name, person: true })
  const agent = (p) => ({ id: 'deepagents', name: `${p.name}님의 에이전트`, role: '에이전트' })
  const steps = [[owner, true], [taker, true], [taker, false], [taker, false], [taker, true], [owner, true]]
  for (const [i, [p, human]] of steps.entries()) {
    const ev = { label: FLOW[i], at: at(i), msg: null, turn: `t-${thread}-${i}`, step: i + 1, kind: human ? 'fork' : 'step' }
    await put(PM.rowOf(ev, { caseId, threadId: thread, agent: human ? who(p) : agent(p), by: p.id }), tenant)
  }
  return caseId
}

after(async () => {
  globalThis.fetch = real
  for (const c of closers) c()
  if (db) {
    for (const tbl of ['handover_events', 'pro_onto_labels', 'pro_corrections', 'pro_onto_jobs', 'pro_role_assignments', 'pro_role_members', 'pro_team_members']) {
      await q(`delete from ${tbl} where tenant_id=$1`, [TENANT]).catch(() => {})
    }
    await q('delete from pro_mining_suggestions where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from pro_mining_cases where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from pro_threads where user_id::text = any($1)', [made.users]).catch(() => {})
    await q('delete from handover_events where tenant_id=$1', [OTHER]).catch(() => {})
    await q('delete from tenants where id=$1', [OTHER]).catch(() => {})
    for (const id of made.users) {
      await q('delete from notifications where user_id=$1', [id]).catch(() => {})
      await q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
      await q('delete from users where id=$1', [id]).catch(() => {})
    }
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  }
  await PM.endLocks?.()
  await pool.end()
})

// ---- the routes, as the server mounts them ----
let base = null
const closers = []
async function call(u, p, method = 'GET', body = null) {
  if (!base) {
    const express = (await import('express')).default
    const { miningRoutes } = await import('../routes/mining.js')
    const { ontologyRoutes } = await import('../routes/ontology.js')
    const app = express()
    app.use(express.json())
    const auth = (req, res, next) => {
      const who = [SEO, TAEO, HARAM].filter(Boolean).find((x) => x.id === req.headers['x-test-user'])
      if (!who) return res.status(401).json({ error: 'unauthorized' })
      req.user = { id: who.id, email: who.email, name: who.name }; next()
    }
    app.use('/api', miningRoutes(auth))
    app.use('/api', ontologyRoutes(auth))
    const s = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
    closers.push(() => s.close())
    base = `http://127.0.0.1:${s.address().port}/api`
  }
  const r = await real(`${base}${p}`, { method, headers: { 'x-test-user': u.id, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const text = await r.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* not json */ }
  return { status: r.status, body: json }
}

// a mail job's case as lib/mining/recorder.js writes it: mail:<…>, one chat handover per step
const MFLOW = ['견적 요청 메일 접수', '부품 도면 검토', '부품 견적서 작성', '견적 회신']
async function mailCase(k, owner) {
  const caseId = `mail:mapsrc-${stamp}-${k}`
  for (const [i, label] of MFLOW.entries()) {
    await q(`insert into handover_events (tenant_id, case_id, origin_room_id, source, is_explicit, to_user_id, to_user_name, to_is_agent, to_role,
               activity_label, next_activity_label, norm_activity_label, instruction, occurred_at)
             values ($1,$2,$2,'chat_handover',true,$3,$4,false,'영업 팀장',$5,$5,$5,'비공개 거래처의 견적 요청', $6)`,
    [TENANT, caseId, owner.id, owner.name, label, new Date(started + k * 3_600_000 + i * 600_000).toISOString()])
  }
  return caseId
}

let cases = []
let otherCase = null
let sources = null
test('MAP-I-01 위임 · 포크 · 병합 세 건과 메일 업무 네 건 → 「다시 셈하기」 → 지도의 원천 필터 숫자(프로젝트 흐름 1 · 3건, 메일 흐름 1 · 4건)', { skip: !db, ...LIMIT }, async () => {
  await people()
  cases = [await round(0, SEO, TAEO), await round(1, SEO, HARAM), await round(2, SEO, TAEO)]
  for (const k of [0, 1, 2, 3]) await mailCase(k, k === 0 ? TAEO : SEO)
  otherCase = await round(3, SEO, TAEO, OTHER)
  // before the map has counted anything: nothing to split
  const none = await call(SEO, '/ontology/process-sources')
  assert.equal(none.status, 200, JSON.stringify(none.body))
  assert.deepEqual(none.body, { processes: {}, totals: { mail: { flows: 0, cases: 0 }, project: { flows: 0, cases: 0 } } })
  const out = await B.rebuild({ actor: 'pro-mapsrc-admin', reason: '시험: 다시 셈하기' })
  assert.equal(out.sources.project, 3, JSON.stringify(out))
  // (the job row 「다시 셈하기」 leaves when it ends — lib/ontology/service.js startBuild: the numbers follow the map's last count)
  await q(`insert into pro_onto_jobs (tenant_id, user_id, kind, status, finished_at) values ($1,$2,'build','done',now())`, [TENANT, SEO.id])
  const g = JSON.parse(G.snapshot(TENANT))
  const proj = g.nodes.Process.find((x) => FLOW.every((t) => (x.tasks || []).includes(t)))
  const mail = g.nodes.Process.find((x) => MFLOW.every((t) => (x.tasks || []).includes(t)))
  assert.ok(proj && mail, `지도에 두 흐름 — ${JSON.stringify(g.nodes.Process.map((x) => x.tasks))}`)
  // reading the numbers asks no model and writes nothing to the graph
  const calls = llm.calls
  const writes = G.writes(TENANT)
  const r = await call(SEO, '/ontology/process-sources')
  assert.equal(r.status, 200, JSON.stringify(r.body))
  assert.equal(llm.calls, calls, '숫자를 읽어도 모델에 묻지 않는다')
  assert.equal(G.writes(TENANT), writes, '그래프에 쓰지 않는다')
  assert.deepEqual(r.body.processes[proj.key], { mail: 0, project: 3, other: 0 })
  assert.deepEqual(r.body.processes[mail.key], { mail: 4, project: 0, other: 0 })
  assert.deepEqual(r.body.totals, { mail: { flows: 1, cases: 4 }, project: { flows: 1, cases: 3 } })
  sources = r.body
})

test('MAP-I-02 구성원도 같은 숫자를 본다 — 숫자뿐, 건 id · 사람 · 제목 없음', { skip: !db, ...LIMIT }, async () => {
  const r = await call(TAEO, '/ontology/process-sources')
  assert.equal(r.status, 200)
  assert.deepEqual(r.body, sources, '관리자와 같다')
  const text = JSON.stringify(r.body)
  for (const leak of [...cases, 'mail:mapsrc', '한서윤', '문태오', '윤하람', '비공개', '견적 요청 메일 접수']) assert.ok(!text.includes(leak), `${leak} 없음`)
})

test('MAP-I-03 회사 범위: 다른 회사의 같은 모양 프로젝트 건은 세지 않는다', { skip: !db, ...LIMIT }, async () => {
  const [o] = await q('select count(*)::int as n from handover_events where tenant_id=$1 and case_id=$2', [OTHER, otherCase])
  assert.equal(o.n, 6, '다른 회사에 같은 모양의 건이 있다')
  const r = await call(SEO, '/ontology/process-sources')
  assert.equal(r.body.totals.project.cases, 3)
  assert.ok(!JSON.stringify(r.body).includes(OTHER))
})

test('MAP-I-04 「마이닝」 화면만 부르던 경로는 없다(404) · 지도가 쓰는 추천 목록은 관리자만(이 change 전과 같음)', { skip: !db, ...LIMIT }, async () => {
  const id = crypto.randomUUID()
  for (const [method, p] of [['GET', '/mining/me'], ['POST', '/mining/scan'], ['GET', '/mining/unclassified'], ['POST', '/mining/cases/category'],
    ['GET', `/mining/suggestions/${id}`], ['GET', `/mining/suggestions/${id}/talk`], ['POST', `/mining/suggestions/${id}/talk`], ['POST', `/mining/suggestions/${id}/steps`],
    ['GET', `/mining/suggestions/${id}/bpmn`], ['POST', `/mining/suggestions/${id}/register`], ['POST', `/mining/suggestions/${id}/hold`],
    ['GET', '/mining/project-flows'], ['GET', '/mining/project-flows/process%3Aabc']]) {
    assert.equal((await call(SEO, p, method, method === 'POST' ? {} : null)).status, 404, `${method} ${p}`)
  }
  const a = await call(SEO, '/mining/suggestions')
  assert.equal(a.status, 200)
  assert.deepEqual(a.body, [])
  assert.equal((await call(TAEO, '/mining/suggestions')).status, 403)
})
