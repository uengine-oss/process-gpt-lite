// 프로젝트에서의 위임 · 자발적 포크 · 병합 → 기존 마이닝(프로세스 탭 지도 셈)의 「새로 발견」(2026-12-07 change project-process-preview, 피드백 08:20 —
// 「프로젝트에서의 위임행위나 자발적으로 가져가서 처리하는 흐름이 그냥 기존 프로세스 탭에서 그냥 마이닝 할 대상으로 주어져서 새롭게 식별된 프로세스로
// 제안되는 방법이 좋겠음」). 실제 DB(로컬 Supabase, 이 시험만의 테넌트) · 실제 포크 경로(routes/projectForks.js — 만들기 · 병합 요청 · 병합) · 회사 그래프는
// 메모리 대역(test/fixtures/fakeGraph.mjs) · 모델은 가짜 fetch. 서버 lib/projectForks.js → lib/projectMining.js recordFork · recordTurn → handover_events →
// lib/ontology/build.js(loadEvents · rebuild) → lib/ontology/fresh.js.
//   PFM-I-01 주인이 맡긴 말에서 참여자가 포크 → 작업본에서 AI에게 시킨 일 → 병합 요청 → 주인이 병합: 그 프로젝트의 건(project:<thread>)에 차례로
//            「작업 맡기기」(주인) · 「작업 가져가기」(참여자) · 그 사람의 에이전트 단계 · 「병합 요청」(참여자) · 「병합」(주인). 사람 단계는 사람(에이전트 아님) ·
//            역할 칸은 비움 · 글은 정해 둔 단계 이름뿐(프로젝트 제목 · 맡긴 말 · 작업본 이름이 없다) · 같은 일은 한 번
//   PFM-I-02 지도의 사건 읽기: 단계마다 실제로 한 사람과 그 사람의 회사 역할(설정 › 팀 · 역할), 에이전트 단계는 그 사람의 에이전트
//   PFM-I-03 세 프로젝트에서 같은 모양이 되풀이되면 지도 셈(관리자의 「다시 셈하기」 — rebuild)이 제안 프로세스 하나를 내놓고 「새로 발견」(fresh)이다:
//            단계에 위임 · 가져가기 · 작업 · 병합 요청 · 병합이 차례로, 단계의 역할은 그 단계를 한 사람들의 역할, 수행자는 실제 사람
//   PFM-I-04 자발적 포크(메시지 없이, 또는 자기 말에서)는 「작업 맡기기」 없이 「작업 가져가기」만, AI 답에서 포크하면 맡긴 사람은 그 답이 답한 말을 한 사람
//   PFM-I-05 요청을 거두고 다시 요청하면 「병합 요청」이 한 번 더(되풀이도 흐름), 같은 포크를 다시 기록해도 한 벌
//   PFM-I-06 (독립 검토 12-07) 역할의 주인이 아니라 구성원인 사람도 그 역할로 읽힌다(이름이 역할 자리에 서지 않는다), 사람 수행자는 그 사람 하나
//            (`<id>:<id>`로 갈리지 않는다), 충돌을 풀고 이어서 병합해도 「병합」이 남는다, 정해 둔 단계 이름은 모델에 묻지 않는다
// 사람 · 회사는 지어낸 것이다(한서윤 — 주인 · 영업 팀장, 문태오 — 견적 담당, 윤하람 — 설계 담당, 강민수 — 견적 담당의 구성원, 바다상사).
// Run: NODE_PATH=… node --test --test-concurrency=1 --experimental-test-module-mocks test/projectForkMining.integration.test.js  (needs the local Supabase)
import test, { after, mock } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'

const TENANT = `forkmining-test-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_ONTOLOGY_BOLT_URL = ''
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_JUDGE_URL = ''
process.env.PRO_CANDIDATES_JUDGE = 'gateway'
process.env.PRO_LLM_BASE_URL = 'https://llm.fake.example/v1'
process.env.PRO_LLM_API_KEY = 'test'
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_LLM_MODEL = 'fake'
process.env.PRO_LLM_FAST_MODEL = 'fake'
process.env.PRO_DEEPAGENTS_URL = 'http://127.0.0.1:9'

const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
const G = await fakeGraph(mock, { validReads: true })
const { config } = await import('../config.js')
const { q, pool, admin } = await import('../lib/supa.js')
const db = await q('select 1 from pro_project_forks limit 1').then(() => true).catch(() => false)
const PM = await import('../lib/projectMining.js')
const PK = await import('../lib/projectForks.js')
const B = await import('../lib/ontology/build.js')
const F = await import('../lib/ontology/fresh.js')
const { readGraph } = await import('../lib/ontology/store.js')

// the fake model: the reading of names (askNames) — the made-up people and company are names, the rest is work; name-labels → each text is
// its own name; the process's name (name-process) → 「견적 작업 맡기기 · 병합」; anything else → nothing
const NAMED = /한서윤|문태오|윤하람|강민수|바다상사/
const llm = { mining: [] }
const real = globalThis.fetch
globalThis.fetch = async (url, init = {}) => {
  const u = String(url)
  if (u.startsWith(config.deepagentsUrl)) return new Response('{}', { status: 503 })
  if (/\/servers$|\/bindings$/.test(u)) return Response.json([])
  if (!u.startsWith(config.llm.baseUrl)) return real(url, init)
  const b = JSON.parse(init.body || '{}')
  const user = (b.messages || []).filter((m) => m.role === 'user').map((m) => m.content).join('\n')
  let input = null
  try { input = JSON.parse(user) } catch { /* not JSON */ }
  // (what mining asks the model: names in words, step names, the process's name — a project folder's own file summaries are not mining's)
  if (input?.ask === 'names' || Array.isArray(input?.items) || Array.isArray(input?.steps) || Array.isArray(input)) llm.mining.push(user)
  let out = {}
  if (input?.ask === 'names') out = { names: input.items.map(({ i, text }) => { const m = String(text).match(NAMED); return { i, p: m ? 0.95 : 0.05, name: m ? m[0] : '' } }) }
  else if (Array.isArray(input?.items)) out = { items: input.items.map((x) => ({ i: x.i, task: String(x.text).slice(0, 30), act: 'notify' })) }
  else if (Array.isArray(input?.steps) && 'starts_with' in input) out = { name: '견적 작업 맡기기 · 병합', summary: '주인이 맡긴 견적 작업을 참여자가 작업본에서 하고 병합 요청, 주인이 병합한다' }
  return Response.json({ choices: [{ message: { content: JSON.stringify(out) }, finish_reason: 'stop' }] })
}
const LIMIT = { timeout: 240_000 }

// ---- people (their company roles: Settings › 팀 · 역할), projects ----
const stamp = crypto.randomBytes(3).toString('hex')
const made = { users: [], threads: [], rooms: [] }
async function person(name, key, role) {
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  const id = crypto.randomUUID()
  const email = `pro-forkmining-${key}-${stamp}@uengine.org`
  await q('insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,false)', [id, email, `forkmining-${key}-${stamp}`, TENANT])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, id])
  if (role) await q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3)`, [TENANT, role, id])
  made.users.push(id)
  return { id, email, name, role }
}
let SEO, TAEO, HARAM, MINSU
async function people() {
  if (SEO) return
  SEO = await person('한서윤', 'owner', '영업 팀장')
  TAEO = await person('문태오', 'taeo', '견적 담당')
  HARAM = await person('윤하람', 'haram', '설계 담당')
}
const me = (p) => ({ id: p.id, email: p.email, name: p.name })
async function project(owner, title, members) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning *`, [owner.id, title])
  made.threads.push(t.id)
  for (const m of members) await q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [t.id, m.id, owner.id, TENANT])
  return t
}

after(async () => {
  globalThis.fetch = real
  for (const c of closers) c()
  if (db) {
    const S = await import('../lib/folders/service.js')
    for (const room of made.rooms) {
      const keys = (await q(`select name from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`skills/${TENANT}/${room}/`]).catch(() => [])).map((r) => r.name)
      if (keys.length) await admin.storage.from('files').remove(keys).catch(() => {})
      await fs.rm(path.join(S.workspaceDir(), '.bpmn', room), { recursive: true, force: true }).catch(() => {})
    }
    for (const t of made.threads) {
      for (const f of await q(`select * from pro_folders where settings->>'project' = $1`, [String(t)]).catch(() => [])) {
        await q('delete from pro_folders where id=$1', [f.id]).catch(() => {})
        await fs.rm(f.repo_path, { recursive: true, force: true }).catch(() => {})
      }
      await q('delete from notifications where url like $1', [`%${t}%`]).catch(() => {})
    }
    if (made.threads.length) await q('delete from pro_threads where id = any($1)', [made.threads]).catch(() => {})
    for (const tbl of ['handover_events', 'pro_onto_labels', 'pro_corrections', 'pro_onto_jobs', 'pro_role_assignments', 'pro_role_members', 'pro_team_members', 'context_threads']) {
      await q(`delete from ${tbl} where tenant_id=$1`, [TENANT]).catch(() => {})
    }
    for (const id of made.users) {
      await q('delete from notifications where user_id=$1', [id]).catch(() => {})
      await q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
      await q('delete from users where id=$1', [id]).catch(() => {})
    }
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  }
  await PM.endLocks()
  await pool.end()
})

// ---- the fork routes, as the server mounts them ----
let base = null
const closers = []
async function call(u, method, p, body) {
  if (!base) {
    const express = (await import('express')).default
    const { projectForkRoutes } = await import('../routes/projectForks.js')
    const app = express()
    app.use(express.json())
    const auth = (req, res, next) => {
      const who = [SEO, TAEO, HARAM, MINSU].filter(Boolean).find((x) => x.id === req.headers['x-test-user'])
      if (!who) return res.status(401).json({ error: 'unauthorized' })
      req.user = me(who); req.session = { access_token: 'test' }; next()
    }
    app.use('/api', projectForkRoutes(auth))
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
// a turn on the project's folder (or a fork's working copy), as lib/agent.js runs it — no agent: the test writes the checkout
async function work(user, thread, write, { fork = null } = {}) {
  const TF = await import('../lib/folders/threadFolders.js')
  const PMB = await import('../lib/projectMembers.js')
  const room = await PMB.projectFor(user.id, thread.id)
  const [cur] = await q('select conversation_id from pro_threads where id=$1', [thread.id])
  const w = await TF.prepareProjectWork({ user, thread: { ...room, conversation_id: fork?.conv || cur.conversation_id }, fork })
  made.rooms.push(w.conv)
  for (const [p, b] of Object.entries(write || {})) {
    await fs.mkdir(path.dirname(path.join(w.dir, p)), { recursive: true })
    await fs.writeFile(path.join(w.dir, p), b)
  }
  return TF.finishProjectWork(w, { stopped: true })
}
const plan = (understood, steps) => ({ understood, tier: 'standard', source: 'front', state: 'done', steps: steps.map((text, i) => ({ id: i + 1, text, state: 'done' })) })
// the fork's person asks the AI in the fork's sub-room; its answer did work (lib/agent.js records it — recordTurn, the person's agent's steps)
async function askInFork(user, thread, fork, said, understood, steps) {
  const { addMessage } = await import('../lib/store.js')
  const s = await addMessage(user.id, thread.id, 'user', 'text', { text: said, conv: fork.conv })
  const a = await addMessage(user.id, thread.id, 'agent', 'text', { text: '만들었어요', conv: fork.conv, plan: plan(understood, steps), work: [{ tool: 'docs_create' }] })
  return PM.recordTurn({ user: me(user), threadId: thread.id, msg: a, saidId: s.id })
}
const rowsOf = (tid) => q(`select source, from_user_id, from_user_name, from_is_agent, to_user_id, to_role, to_is_agent, agent_orch, activity_label, instruction, reason,
                                  artifact_refs, trigger_message_uuid, occurred_at
                             from handover_events where tenant_id=$1 and case_id=$2 order by occurred_at`, [TENANT, PM.caseOfProject(tid)])
// the fork's steps are written in the background (recordForkSoon): wait until the case has n rows
async function rowsWhen(tid, n, ms = 20_000) {
  const end = Date.now() + ms
  for (;;) {
    const rows = await rowsOf(tid)
    if (rows.length >= n || Date.now() > end) return rows
    await new Promise((r) => setTimeout(r, 200))
  }
}
// one project's whole round: the owner hands the quote over in words, the person forks from them, has the AI do it in the fork, asks to merge,
// the owner merges. → {t, fork}
async function round(title, taker) {
  const PF = await import('../lib/folders/projectFolder.js')
  const { addMessage } = await import('../lib/store.js')
  const t = await project(SEO, title, [TAEO, HARAM])
  await PF.createFor(SEO, t)
  await work(SEO, t, { '요청서.md': '# 요청\n바다상사 견적 요청\n' })
  const asked = await addMessage(SEO.id, t.id, 'user', 'text', { text: `견적서 초안은 ${taker.name} 님이 맡아 주세요` })
  const f = await call(taker, 'POST', `/threads/${t.id}/forks`, { from: asked.id, title: '견적 작업', key: `k-${crypto.randomUUID()}` })
  assert.equal(f.status, 200, JSON.stringify(f.body))
  made.rooms.push(f.body.conv)
  const row = await PK.forkRow(t.id, f.body.id)
  assert.equal(await askInFork(taker, t, row, '단가표 보고 견적서 초안 만들어 줘', '단가표를 보고 견적서 초안을 만드는 일', ['단가표 확인', '견적서 초안 작성']), 2)
  await work(taker, t, { '견적서.md': '총액 1,200만원\n' }, { fork: row })
  assert.equal((await call(taker, 'POST', `/threads/${t.id}/forks/${row.id}/request`, {})).status, 200)
  const m = await call(SEO, 'POST', `/threads/${t.id}/forks/${row.id}/merge`)
  assert.equal(m.status, 200, JSON.stringify(m.body))
  assert.equal(m.body.status, 'merged')
  return { t, fork: row, asked }
}

const FLOW = ['작업 맡기기', '작업 가져가기', '단가표 확인', '견적서 초안 작성', '병합 요청', '병합']
const PRIVATE = /바다상사|견적서 초안은|견적 작업|맡아 주세요|단가표 보고|1,200만원/
let rounds = []
test('PFM-I-01 위임 → 자발적 포크 → 작업본에서 시킨 일 → 병합 요청 → 병합: 그 프로젝트의 건에 차례로, 사람 단계는 사람, 글은 단계 이름뿐', { skip: !db, ...LIMIT }, async () => {
  await people()
  const r1 = await round('바다상사 견적 대응', TAEO)
  rounds.push(r1)
  const rows = await rowsWhen(r1.t.id, 6)
  assert.deepEqual(rows.map((r) => r.activity_label), FLOW, '맡김 → 가져감 → 그 사람의 에이전트가 한 일 → 병합 요청 → 병합')
  const by = rows.map((r) => [r.from_user_id, r.from_is_agent])
  assert.deepEqual(by, [[SEO.id, false], [TAEO.id, false], ['deepagents', true], ['deepagents', true], [TAEO.id, false], [SEO.id, false]], '한 사람 · 그 사람의 에이전트')
  const people_ = rows.filter((r) => !r.from_is_agent)
  assert.ok(people_.every((r) => r.to_user_id === r.from_user_id && r.to_is_agent === false && r.to_role === null && r.agent_orch === null), '사람 단계: 양쪽 다 그 사람, 역할은 쓰지 않음')
  assert.deepEqual(people_.map((r) => r.from_user_name), ['한서윤', '문태오', '문태오', '한서윤'])
  assert.deepEqual(rows.filter((r) => r.from_is_agent).map((r) => r.from_user_name), ['문태오님의 에이전트', '문태오님의 에이전트'], '작업본의 일은 포크한 사람의 에이전트')
  assert.ok(rows.every((r) => PM.isProjectRow(r) && r.instruction === null && r.reason === '프로젝트에서 한 일'))
  assert.ok(rows.every((r) => !PRIVATE.test(JSON.stringify(r))), '프로젝트 제목 · 맡긴 말 · 작업본 이름 · 파일 내용이 함께 쓰는 테이블에 없다')
  const marks = rows.map((r) => PM.originOf(r))
  assert.deepEqual(marks.filter((m) => m.fork).map((m) => [m.fork, m.by, m.step]), [[r1.fork.id, SEO.id, 1], [r1.fork.id, TAEO.id, 2], [r1.fork.id, TAEO.id, 3], [r1.fork.id, SEO.id, 4]])
  assert.equal(marks[0].said, r1.asked.id, '맡긴 말(주인의 메시지)이 근거')
  assert.deepEqual(marks.map((m) => m.kind), ['fork', 'fork', 'step', 'step', 'fork', 'fork'], '원천: 포크의 단계(fork) · 턴의 에이전트 단계(step)')
  for (let i = 1; i < rows.length; i++) assert.ok(new Date(rows[i].occurred_at) > new Date(rows[i - 1].occurred_at), '건 안에서 차례로')
  // 같은 포크를 다시 기록해도 한 벌(트리거 = 포크 · 단계)
  const thread = { id: r1.t.id, user_id: SEO.id }
  assert.equal(await PM.recordFork('take', { thread, fork: r1.fork, user: me(TAEO) }), 0)
  assert.equal((await rowsOf(r1.t.id)).length, 6)
})

test('PFM-I-02 지도의 사건 읽기 — 단계마다 실제로 한 사람과 그 사람의 회사 역할', { skip: !db, ...LIMIT }, async () => {
  const evs = (await B.loadEvents()).filter((e) => e.case === PM.caseOfProject(rounds[0].t.id))
  assert.deepEqual(evs.map((e) => [e.task, e.role, e.actor?.name, e.actor?.agent]), [
    ['작업 맡기기', '영업 팀장', '한서윤', false], ['작업 가져가기', '견적 담당', '문태오', false],
    ['단가표 확인', '에이전트', '문태오님의 에이전트', true], ['견적서 초안 작성', '에이전트', '문태오님의 에이전트', true],
    ['병합 요청', '견적 담당', '문태오', false], ['병합', '영업 팀장', '한서윤', false]])
  assert.ok(evs.every((e) => e.source === 'project'))
  assert.equal(evs[0].who, SEO.id, '사람 수행자는 그 사람(회사의 다른 기록과 같은 id — `<id>:<id>`로 갈리지 않는다)')
  assert.equal(evs[2].who, `deepagents:${TAEO.id}`, '에이전트 수행자는 그 사람의 에이전트')
})

test('PFM-I-03 세 프로젝트에서 되풀이 → 관리자의 「다시 셈하기」(rebuild)가 제안 프로세스 하나를 「새로 발견」으로 — 단계 · 역할 · 수행자는 실제로 한 사람들', { skip: !db, ...LIMIT }, async () => {
  rounds.push(await round('바다상사 2차 견적', HARAM))
  rounds.push(await round('바다상사 3차 견적', TAEO))
  for (const r of rounds) assert.equal((await rowsWhen(r.t.id, 6)).length, 6)
  const out = await B.rebuild({ actor: 'pro-forkmining-admin', reason: '시험: 다시 셈하기' })
  assert.ok(out.processes >= 1, JSON.stringify(out))
  assert.equal(out.sources.project, 3, '출처 한 줄의 「프로젝트 3건」')
  const g = await readGraph({})
  const p = g.processes.find((x) => FLOW.every((t) => x.tasks.includes(t)))
  assert.ok(p, `위임 · 포크 · 병합이 든 프로세스 — ${JSON.stringify(g.processes.map((x) => x.tasks))}`)
  assert.equal(p.status, 'suggested', '관리자가 채택하기 전의 제안')
  assert.equal(p.cases, 3)
  assert.equal(p.name, '견적 작업 맡기기 · 병합', '이름은 모델이 짓는다')
  const entries = Array.isArray(p.entries) ? p.entries : JSON.parse(p.entries || '[]')
  assert.equal(entries[0], '작업 맡기기', '맡기는 데서 시작')
  // the flow's order on the map: each step's way to the next
  for (let i = 0; i < FLOW.length - 1; i++) assert.ok(g.edges.some((e) => e.from === FLOW[i] && e.to === FLOW[i + 1]), `${FLOW[i]} → ${FLOW[i + 1]}`)
  // 단계의 역할 = 그 단계를 한 사람들의 역할(가장 많이 한 쪽), 수행자는 실제 사람
  const roleOf = (k) => g.tasks.find((t) => t.key === k)?.role
  assert.deepEqual(FLOW.map(roleOf), ['영업 팀장', '견적 담당', '에이전트', '에이전트', '견적 담당', '영업 팀장'])
  const takers = g.performedBy.filter((x) => x.from === '작업 가져가기').map((x) => [x.to, x.n]).sort()
  assert.deepEqual(takers, [['견적 담당', 2], ['설계 담당', 1]], '가져간 사람들의 역할 — 문태오 두 번, 윤하람 한 번')
  const names = g.performers.map((x) => x.name)
  assert.ok(['한서윤', '문태오', '윤하람'].every((n) => names.includes(n)), `수행자: ${names.join(', ')}`)
  // 「새로 발견」: 방금 제안이 된 것
  const [fresh] = await F.markFresh(g.processes.filter((x) => x.key === p.key))
  assert.equal(fresh.fresh, true, '프로세스 탭 지도의 「새로 발견」')
  assert.ok(llm.mining.length > 0)
  const leaked = llm.mining.filter((s) => /바다상사 견적 요청|맡아 주세요|1,200만원|견적 작업/.test(s))
  assert.deepEqual(leaked.map((s) => s.slice(0, 400)), [], '마이닝이 모델에 묻는 글에 맡긴 말 · 작업본 이름 · 파일 내용이 없다')
})

test('PFM-I-04 자발적 포크 — 메시지 없이 · 자기 말에서는 「작업 가져가기」만, AI 답에서 포크하면 맡긴 사람은 그 답이 답한 말을 한 사람', { skip: !db, ...LIMIT }, async () => {
  const PF = await import('../lib/folders/projectFolder.js')
  const { addMessage } = await import('../lib/store.js')
  const t = await project(SEO, '바다상사 일정', [TAEO, HARAM])
  await PF.createFor(SEO, t)
  await work(SEO, t, { '일정.md': '1주차\n' })
  // 메시지 없이(「포크하기」): 가져가기만
  const a = await call(HARAM, 'POST', `/threads/${t.id}/forks`, { title: '일정 작업', key: `k-${crypto.randomUUID()}` })
  assert.equal(a.status, 200)
  made.rooms.push(a.body.conv)
  // 자기 말에서: 가져가기만
  const mine = await addMessage(TAEO.id, t.id, 'user', 'text', { text: '자재 목록은 제가 정리할게요' })
  const b = await call(TAEO, 'POST', `/threads/${t.id}/forks`, { from: mine.id, title: '자재 작업', key: `k-${crypto.randomUUID()}` })
  assert.equal(b.status, 200)
  made.rooms.push(b.body.conv)
  // AI 답에서: 그 답이 답한 말을 한 사람(주인)이 맡긴 사람
  const said = await addMessage(SEO.id, t.id, 'user', 'text', { text: '설치 순서 정리해 줘' })
  const answer = await addMessage(SEO.id, t.id, 'agent', 'text', { text: '설치 순서는 1. 측량 2. 배선이에요' })
  const c = await call(HARAM, 'POST', `/threads/${t.id}/forks`, { from: answer.id, title: '설치 작업', key: `k-${crypto.randomUUID()}` })
  assert.equal(c.status, 200)
  made.rooms.push(c.body.conv)
  const rows = await rowsWhen(t.id, 4)
  const steps = rows.map((r) => { const m = PM.originOf(r); return [m.fork, r.activity_label, r.from_user_id] })
  assert.deepEqual(steps.filter((s) => s[0] === a.body.id), [[a.body.id, '작업 가져가기', HARAM.id]], '메시지 없이: 가져가기만')
  assert.deepEqual(steps.filter((s) => s[0] === b.body.id), [[b.body.id, '작업 가져가기', TAEO.id]], '자기 말에서: 가져가기만')
  assert.deepEqual(steps.filter((s) => s[0] === c.body.id), [[c.body.id, '작업 맡기기', SEO.id], [c.body.id, '작업 가져가기', HARAM.id]], 'AI 답에서: 답한 말의 사람이 맡김')
  const hand = rows.find((r) => PM.originOf(r).fork === c.body.id && r.activity_label === '작업 맡기기')
  assert.equal(PM.originOf(hand).said, said.id, '맡긴 말은 그 답이 답한 말')
  assert.equal(PM.originOf(hand).msg, answer.id, '포크한 지점은 AI 답')
})

test('PFM-I-05 요청을 거두고 다시 요청하면 「병합 요청」이 한 번 더 — 같은 요청은 한 번', { skip: !db, ...LIMIT }, async () => {
  const PF = await import('../lib/folders/projectFolder.js')
  const t = await project(SEO, '바다상사 재요청', [TAEO])
  await PF.createFor(SEO, t)
  await work(SEO, t, { '요청서.md': '# 요청\n' })
  const f = await call(TAEO, 'POST', `/threads/${t.id}/forks`, { title: '견적 작업', key: `k-${crypto.randomUUID()}` })
  made.rooms.push(f.body.conv)
  const row = await PK.forkRow(t.id, f.body.id)
  await work(TAEO, t, { '견적서.md': '총액\n' }, { fork: row })
  assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/forks/${row.id}/request`, {})).status, 200)
  await rowsWhen(t.id, 2)
  assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/forks/${row.id}/withdraw`)).status, 200)
  assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/forks/${row.id}/request`, {})).status, 200)
  const rows = await rowsWhen(t.id, 3)
  assert.deepEqual(rows.map((r) => r.activity_label), ['작업 가져가기', '병합 요청', '병합 요청'])
  const again = await PK.forkRow(t.id, row.id)
  assert.equal(await PM.recordFork('request', { thread: { id: t.id, user_id: SEO.id }, fork: again, user: me(TAEO), at: again.requested_at }), 0, '같은 요청은 한 번')
})

test('PFM-I-06 역할의 구성원도 그 역할로 · 사람 수행자는 한 사람 · 충돌을 풀고 병합해도 「병합」 · 정해 둔 이름은 모델에 묻지 않는다', { skip: !db, ...LIMIT }, async () => {
  const PF = await import('../lib/folders/projectFolder.js')
  // 강민수: 견적 담당의 주인(문태오)이 아니라 구성원(설정 › 팀 · 역할의 「구성원」)
  MINSU = await person('강민수', 'minsu', null)
  await q('insert into pro_role_members (tenant_id, role, user_id, added_by) values ($1,$2,$3,$4)', [TENANT, '견적 담당', MINSU.id, SEO.id])
  const t = await project(SEO, '바다상사 충돌', [MINSU])
  await PF.createFor(SEO, t)
  await work(SEO, t, { '견적서.md': '초안\n' })
  const f = await call(MINSU, 'POST', `/threads/${t.id}/forks`, { title: '견적 작업', key: `k-${crypto.randomUUID()}` })
  assert.equal(f.status, 200, JSON.stringify(f.body))
  made.rooms.push(f.body.conv)
  const row = await PK.forkRow(t.id, f.body.id)
  await work(MINSU, t, { '견적서.md': '총액 — 민수\n' }, { fork: row })
  await work(SEO, t, { '견적서.md': '총액 — 서윤\n' })
  assert.equal((await call(MINSU, 'POST', `/threads/${t.id}/forks/${row.id}/request`, {})).status, 200)
  assert.equal((await call(SEO, 'POST', `/threads/${t.id}/forks/${row.id}/merge`)).body.status, 'conflicted')
  const before = llm.mining.length
  const done = await call(SEO, 'POST', `/threads/${t.id}/forks/${row.id}/choose`, { choices: { '견적서.md': 'fork' } })
  assert.equal(done.body.status, 'merged', JSON.stringify(done.body))
  const rows = await rowsWhen(t.id, 3)
  assert.deepEqual(rows.map((r) => [r.activity_label, r.from_user_id]), [['작업 가져가기', MINSU.id], ['병합 요청', MINSU.id], ['병합', SEO.id]], '충돌을 풀고 이어서 병합해도 「병합」')
  const evs = (await B.loadEvents()).filter((e) => e.case === PM.caseOfProject(t.id))
  assert.deepEqual(evs.map((e) => [e.task, e.role, e.who]), [['작업 가져가기', '견적 담당', MINSU.id], ['병합 요청', '견적 담당', MINSU.id], ['병합', '영업 팀장', SEO.id]],
    '구성원은 그 역할로(이름이 역할이 되지 않는다), 수행자는 그 사람 하나')
  // 정해 둔 넷은 이름 맞추기 표에 그 이름 그대로(how same) — 지도가 모델에 묻지 않는다
  const fixed = await q(`select raw, task, how from pro_onto_labels where tenant_id=$1 and raw = any($2)`, [TENANT, ['작업 맡기기', '작업 가져가기', '병합 요청', '병합']])
  assert.deepEqual(fixed.map((r) => [r.raw, r.task, r.how]).sort(), ['병합', '병합 요청', '작업 가져가기', '작업 맡기기'].map((x) => [x, x, 'same']).sort())
  assert.ok(!llm.mining.slice(before).some((s) => /작업 가져가기|병합 요청/.test(s)), '정해 둔 이름은 모델에 묻지 않는다')
})
