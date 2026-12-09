// 관리자 「마이닝」 화면의 프로젝트 건 — 실제 DB(로컬 Supabase, 이 시험만의 회사) · 실제 지도 셈(build.js rebuild — 회사 그래프는 메모리 대역
// test/fixtures/fakeGraph.mjs, 모델은 가짜 fetch) · 실제 경로(routes/mining.js). change mining-admin-project-cases(승인 요청 A-1207-08 B).
// 프로젝트 건의 행은 lib/projectMining.js 가 쓰는 그대로(rowOf — 위임 · 포크 · 병합은 사람 단계, 작업본의 일은 그 사람의 에이전트 단계)를 넣는다.
//   MAP-I-01 세 프로젝트에서 맡김 → 가져감 → 작업 → 병합 요청 → 병합이 되풀이되고 관리자가 「다시 셈하기」를 하면, 관리자 마이닝 화면의 프로젝트 목록
//            (GET /mining/project-flows)에 지도의 그 프로세스가 같은 이름 · 제안 · 「새로 발견」 · 3건으로 나온다. 하나를 열면 건마다 단계와 그 일을 한
//            사람, 단계 카드(역할 · 사람). 화면을 여는 것으로 모델에 묻지 않고(셈한 이름만) 그래프에 쓰지 않는다
//   MAP-I-02 권한: 관리자가 아니면 목록 · 하나 모두 403(관리자 화면 규칙 그대로), 없는 열쇠는 404
//   MAP-I-03 회사 범위: 다른 회사의 같은 모양 프로젝트 건(handover_events 의 다른 tenant 행)은 목록 · 건에 없다
//   MAP-I-04 메일 쪽은 그대로: 메일 추천 목록(GET /mining/suggestions)은 이 change 전과 같은 응답 — 프로젝트 건은 메일 추천의 사례가 되지 않는다
// 사람 · 회사는 지어낸 것이다(한서윤 — 영업 팀장 · 관리자, 문태오 — 견적 담당, 윤하람 — 설계 담당).
// Run: NODE_PATH=… node --test --test-concurrency=1 --experimental-test-module-mocks test/miningProjectFlows.integration.test.js  (needs the local Supabase)
import test, { after, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = `mapflows-test-${crypto.randomBytes(3).toString('hex')}`
const OTHER = `mapflows-other-${crypto.randomBytes(3).toString('hex')}`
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
  else if (Array.isArray(input?.steps) && 'starts_with' in input) out = { name: '견적 작업 맡기기 · 병합', summary: '주인이 맡긴 견적 작업을 참여자가 하고 병합해요.' }
  return Response.json({ choices: [{ message: { content: JSON.stringify(out) }, finish_reason: 'stop' }] })
}
const LIMIT = { timeout: 240_000 }

// ---- people · their roles (설정 › 팀 · 역할) ----
const stamp = crypto.randomBytes(3).toString('hex')
const made = { users: [] }
async function person(name, key, role, { isAdmin = false } = {}) {
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  const id = crypto.randomUUID()
  const email = `pro-mapflows-${key}-${stamp}@uengine.org`
  await q('insert into users (id, email, username, tenant_id, is_agent, is_admin) values ($1,$2,$3,$4,false,$5)', [id, email, `mapflows-${key}-${stamp}`, TENANT, isAdmin])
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

// ---- the mining routes, as the server mounts them ----
let base = null
const closers = []
async function call(u, p) {
  if (!base) {
    const express = (await import('express')).default
    const { miningRoutes } = await import('../routes/mining.js')
    const app = express()
    app.use(express.json())
    const auth = (req, res, next) => {
      const who = [SEO, TAEO, HARAM].filter(Boolean).find((x) => x.id === req.headers['x-test-user'])
      if (!who) return res.status(401).json({ error: 'unauthorized' })
      req.user = { id: who.id, email: who.email, name: who.name }; next()
    }
    app.use('/api', miningRoutes(auth))
    const s = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
    closers.push(() => s.close())
    base = `http://127.0.0.1:${s.address().port}/api`
  }
  const r = await real(`${base}${p}`, { headers: { 'x-test-user': u.id } })
  const text = await r.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* not json */ }
  return { status: r.status, body: json }
}

let cases = []
let otherCase = null
test('MAP-I-01 세 프로젝트의 위임 · 포크 · 병합 → 「다시 셈하기」 → 관리자 마이닝 화면의 프로젝트 목록과 한 흐름(건 · 단계 · 한 사람)', { skip: !db, ...LIMIT }, async () => {
  await people()
  cases = [await round(0, SEO, TAEO), await round(1, SEO, HARAM), await round(2, SEO, TAEO)]
  otherCase = await round(3, SEO, TAEO, OTHER)
  // before the map has counted anything: no project flow (the screen draws nothing of its own)
  const none = await call(SEO, '/mining/project-flows')
  assert.equal(none.status, 200)
  assert.deepEqual(none.body, [])
  const out = await B.rebuild({ actor: 'pro-mapflows-admin', reason: '시험: 다시 셈하기' })
  assert.equal(out.sources.project, 3, JSON.stringify(out))
  const g = JSON.parse(G.snapshot(TENANT))
  const proc = g.nodes.Process.find((x) => FLOW.every((t) => (x.tasks || []).includes(t)))
  assert.ok(proc, '지도에 위임 · 포크 · 병합의 제안 프로세스')
  // opening the screen asks no model and writes nothing to the graph
  const calls = llm.calls
  const writes = G.writes(TENANT)
  const list = await call(SEO, '/mining/project-flows')
  assert.equal(list.status, 200, JSON.stringify(list.body))
  assert.equal(llm.calls, calls, '화면을 열어도 모델에 묻지 않는다')
  assert.equal(G.writes(TENANT), writes, '그래프에 쓰지 않는다')
  assert.equal(list.body.length, 1)
  const [f] = list.body
  assert.deepEqual({ key: f.key, source: f.source, name: f.name, status: f.status, fresh: f.fresh, case_count: f.case_count, steps: f.steps },
    { key: proc.key, source: 'project', name: '견적 작업 맡기기 · 병합', status: 'suggested', fresh: true, case_count: 3, steps: FLOW })
  assert.equal(f.cases, undefined, '목록에는 건의 단계가 없다')
  // one flow: its cases (newest first), each step and who did it; the step cards
  const one = await call(SEO, `/mining/project-flows/${encodeURIComponent(f.key)}`)
  assert.equal(one.status, 200, JSON.stringify(one.body))
  assert.deepEqual(one.body.cases.map((c) => c.case_id), [...cases].reverse())
  assert.ok(one.body.cases.every((c) => c.kind === 'project'))
  assert.deepEqual(one.body.cases[1].steps.map((s) => [s.activity, s.who, s.agent]), [
    ['작업 맡기기', '한서윤', false], ['작업 가져가기', '윤하람', false], ['단가표 확인', '윤하람님의 에이전트', true], ['견적서 초안 작성', '윤하람님의 에이전트', true],
    ['병합 요청', '윤하람', false], ['병합', '한서윤', false]])
  assert.deepEqual(one.body.cards.map((c) => [c.activity, c.kind, c.role, c.cases]), [
    ['작업 맡기기', 'human', '영업 팀장', 3], ['작업 가져가기', 'human', '견적 담당', 3], ['단가표 확인', 'agent', '에이전트', 3],
    ['견적서 초안 작성', 'agent', '에이전트', 3], ['병합 요청', 'human', '견적 담당', 3], ['병합', 'human', '영업 팀장', 3]])
  assert.deepEqual(one.body.cards[1].performers, ['문태오', '윤하람'])
  assert.equal(llm.calls, calls)
})

test('MAP-I-02 권한: 관리자가 아니면 목록 · 하나 모두 403, 없는 열쇠는 404', { skip: !db, ...LIMIT }, async () => {
  const [f] = (await call(SEO, '/mining/project-flows')).body
  for (const p of ['/mining/project-flows', `/mining/project-flows/${encodeURIComponent(f.key)}`]) {
    const r = await call(TAEO, p)
    assert.equal(r.status, 403, p)
    assert.equal(r.body.error, '관리자만 볼 수 있어요.')
  }
  // the mail side refuses them the same way (unchanged)
  assert.equal((await call(TAEO, '/mining/suggestions')).status, 403)
  assert.equal((await call(SEO, `/mining/project-flows/${encodeURIComponent('process:nope')}`)).status, 404)
})

test('MAP-I-03 회사 범위: 다른 회사의 같은 모양 프로젝트 건은 목록 · 건에 없다', { skip: !db, ...LIMIT }, async () => {
  const [o] = await q('select count(*)::int as n from handover_events where tenant_id=$1 and case_id=$2', [OTHER, otherCase])
  assert.equal(o.n, 6, '다른 회사에 같은 모양의 건이 있다')
  const [f] = (await call(SEO, '/mining/project-flows')).body
  assert.equal(f.case_count, 3)
  const one = (await call(SEO, `/mining/project-flows/${encodeURIComponent(f.key)}`)).body
  assert.ok(!one.cases.some((c) => c.case_id === otherCase), '다른 회사의 건이 없다')
  assert.ok(!JSON.stringify(one).includes(OTHER))
})

test('MAP-I-04 메일 쪽은 그대로: 메일 추천 목록은 프로젝트 건을 사례로 넣지 않는다', { skip: !db, ...LIMIT }, async () => {
  const r = await call(SEO, '/mining/suggestions')
  assert.equal(r.status, 200)
  assert.deepEqual(r.body, [], '이 회사에는 메일 추천이 없다 — 프로젝트 건은 메일 추천이 되지 않는다')
  const u = await call(SEO, '/mining/unclassified')
  assert.equal(u.status, 200)
  assert.deepEqual(u.body.cases, [])
})
