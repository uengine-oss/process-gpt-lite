// 레인 설정 · 단계 설정 통합(계약 lib/ontology/contracts.md, 녹화 rec-1815) — 실제 Express 라우트(routes/ontologyLanes.js, 로그인만 대역)와 실제
// 로컬 DB(sql/069 · 070), 실제 폴더(git, 임시 폴더). 그래프는 쓰지 않는다: 프로세스의 역할은 lanes.js deps.rolesOf 로 준다(지도에서 읽는 것과 같은 꼴).
//   LN-I-01 보기는 누구나 · 바꾸기는 관리자만(403) — 일 설정(PUT /ontology/tasks/:key/settings)도
//   LN-I-02 저장: 프로세스 레인 · 회사 기본 · 프로세스 전체 템플릿 폴더 — 다시 읽으면 그대로, 어디서 왔는지(from), 이력 한 줄씩, 결정 원장
//   LN-I-03 거절: deepagents 1순위 · 모르는 이름 · 관리 폴더가 아닌 폴더 · 회사 범위의 프로세스 전체 폴더 — 아무 줄도 늘지 않음
//   LN-I-04 새 건 고정 · 진행 중 건 그대로: 건 A 가 시작한 뒤 레인을 바꾸면 A 는 시작할 때의 레인, 그 뒤에 시작한 B 는 바뀐 레인 — 비우기도 새 건부터
//   LN-I-05 건 작업 폴더의 템플릿 참조(mailWork.attachTemplates): 주인이 읽을 수 있는 폴더만 읽기 전용 자리 「템플릿/…」로, 못 읽는 폴더는 건너뜀(까닭)
//   LN-I-06 체크포인트(완료 기준 — 목록 하나, run.js finishStep · R15): 에이전트 단계의 결과가 체크포인트 하나를 못 채우면 끝내지 않고 그 레인의
//           담당자에게 초안으로(가짜 모델이 항목마다 판단 — Classic 에서 들여온 단계의 checkpoints 도) · 다 채우면 끝 · 모델이 판단하지 못하면
//           채우지 못한 것으로 · 결과는 checkpointCheck 하나 · 목록 하나 전에 시작한 건의 단계(checkpoints 와 done 둘)는 둘을 합쳐 판단
//   LN-I-07 스냅샷 계약(run.js contractOf, 시연 모양): 고정한 「대표 승인」 앞의 재무 검토 갈래가 남고, 갈림길 흐름의 properties 는 객체,
//           레인(영업 = AI 초안 먼저 · Claude Code → Codex → 업무 에이전트)이 활동에 실리고 영업 단계는 영업 레인에 남는다
//   LN-I-08 모드 없는 레인(검토 C1): 폴더만 · 에이전트만 정한 레인은 mode null 로 남고, 자동 프로세스의 사람 단계는 초안 먼저(effectiveMode)
//   LN-I-09 레인의 담당자(검토 C7): 모든 단계가 에이전트인 역할(건의 맡을 사람에 없음)도 설정의 담당자에게, 스냅샷 건도 — 못 찾으면 주인에게, 까닭
//   LN-I-10 체크포인트 판단은 만든 파일도 본다(검토 R8): 이름 · 크기 · 작은 글 파일의 앞부분 — 모델이 못 보면 여전히 채우지 못한 것
// Run: ~/.claude/tools/lite/reclock.sh run pf-a -- node --test --test-concurrency=1 --test-timeout=180000 test/ontology-lanes.e2e.mjs
//      (회사 「pro-ln-…」 하나를 새로 만들어 쓰고 끝나면 지운다)
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import express from 'express'

// ---- the fake model: the checkpoint check's answer, as the test sets it (judge: (items, output) → results) ----
const judge = { fn: null, seen: 0, items: null }
const llm = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', () => {
    const b = JSON.parse(raw || '{}')
    const sys = String(b.messages?.[0]?.content || '')
    const reply = (content) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] })) }
    if (sys.includes('체크포인트') && judge.fn) { judge.seen++; const u = JSON.parse(b.messages.at(-1).content); judge.items = u.checkpoints; return reply(JSON.stringify({ results: judge.fn(u.checkpoints, u.output) })) }
    if (sys.includes('체크포인트')) { res.writeHead(500); return res.end('down') }
    return reply('{}')
  })
})
const LLM_PORT = await new Promise((ok) => llm.listen(0, '127.0.0.1', () => ok(llm.address().port)))

process.env.DOTENV_CONFIG_QUIET = 'true'
process.env.PRO_BACKGROUND = '0'
const TENANT = `pro-ln-${crypto.randomBytes(3).toString('hex')}`
const ROOT = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-lanes-'))
Object.assign(process.env, { PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_FOLDERS_ROOT: path.join(ROOT, 'folders'), PRO_ONTOLOGY_BOLT_URL: '', PRO_LLM_BASE_URL: `http://127.0.0.1:${LLM_PORT}/v1`,
  PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off', PRO_STEP_UI: 'off', PRO_ONTOLOGY_WORKER: '0' })
delete process.env.PRO_TENANT_FROM_HEADER

const { q, pool } = await import('../lib/supa.js')
const LN = await import('../lib/ontology/lanes.js')
const S = await import('../lib/folders/service.js')
const { ontologyLaneRoutes } = await import('../routes/ontologyLanes.js')

const PROC = 'process:견적 요청 처리'
const ROLES = ['영업', '재무', '대표']
LN.deps.rolesOf = async (procKey) => ({ name: procKey, roles: procKey === PROC ? ROLES : [] })
const person = (name, extra = {}) => ({ id: crypto.randomUUID(), name, email: `${crypto.randomBytes(3).toString('hex')}@${TENANT}.test`, ...extra })
const boss = person('김도현')        // 관리자
const sales = person('정하윤')       // 영업, 관리자 아님
const finance = person('오세린')     // 재무
const people = new Map([boss, sales, finance].map((p) => [p.id, p]))

let srv, base
const enc = encodeURIComponent
async function call(who, method, p, body) {
  const r = await fetch(`${base}${p}`, { method, headers: { 'content-type': 'application/json', 'x-test-user': who.id }, body: body ? JSON.stringify(body) : undefined })
  const j = await r.json().catch(() => ({}))
  return { status: r.status, body: j }
}
const rowsOf = async () => (await q(`select count(*)::int as n from pro_lane_agents where tenant_id=$1`, [TENANT]))[0].n
let F = {}

before(async () => {
  await (await import('../lib/tenant.js')).ensureTenantRow(TENANT)
  for (const p of [boss, sales, finance]) {
    await q(`insert into users (id, username, email, tenant_id, is_admin) values ($1,$2,$3,$4,$5)`, [p.id, p.name, p.email, TENANT, p === boss])
    await q(`insert into pro_profile (user_id, name, email) values ($1,$2,$3) on conflict (user_id) do nothing`, [p.id, p.name, p.email])
  }
  // template folders: 「견적 템플릿」(영업이 읽을 수 있음) · 「회사 규정」(관리자만) · 링크가 아닌 다른 꼴의 폴더는 없다 — kind 가 managed 가 아닌 것은 손으로 바꿔 만든다
  F.quote = await S.createFolder(boss, { name: `견적 템플릿 ${crypto.randomBytes(2).toString('hex')}`, description: '견적서 양식' })
  F.rules = await S.createFolder(boss, { name: `회사 규정 ${crypto.randomBytes(2).toString('hex')}`, description: '규정' })
  F.odd = await S.createFolder(boss, { name: `스킬 같은 것 ${crypto.randomBytes(2).toString('hex')}`, description: '' })
  await q(`update pro_folders set kind='skill' where id=$1`, [F.odd.id])
  // 정하윤's own folder (김도현 is not a member) · a folder whose name is only dots
  F.salesOnly = await S.createFolder(sales, { name: `내 견적 메모 ${crypto.randomBytes(2).toString('hex')}`, description: '' })
  F.dots = await S.createFolder(boss, { name: `점 폴더 ${crypto.randomBytes(2).toString('hex')}`, description: '' })
  await q(`update pro_folders set name='. ..' where id=$1`, [F.dots.id])
  await S.setMember(F.quote, boss, { type: 'user', id: sales.id, role: 'viewer' })
  const app = express()
  app.use(express.json())
  const auth = (req, res, next) => { const u = people.get(String(req.headers['x-test-user'] || '')); if (!u) return res.status(401).end(); req.user = u; next() }
  app.use('/api', ontologyLaneRoutes(auth))
  srv = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)) })
  base = `http://127.0.0.1:${srv.address().port}/api`
})
after(async () => {
  srv?.close()
  llm.close()
  await q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1::uuid[]))`, [[boss.id, sales.id, finance.id]]).catch(() => {})
  await q(`delete from pro_threads where user_id = any($1::uuid[])`, [[boss.id, sales.id, finance.id]]).catch(() => {})
  await q(`delete from events where proc_inst_id like $1`, [`onto-map.${TENANT}-%`]).catch(() => {})
  for (const t of ['pro_case_steps', 'todolist', 'bpm_proc_inst', 'pro_lane_agents', 'pro_po_cases', 'pro_policy_decisions', 'pro_role_assignments', 'pro_folder_ref_events', 'pro_folder_refs', 'pro_folders', 'users']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch((e) => console.warn('cleanup', t, e.message))
  await q(`delete from pro_profile where email like $1`, [`%@${TENANT}.test`]).catch(() => {})
  await q('delete from tenants where id=$1', [TENANT]).catch((e) => console.warn('cleanup tenants', e.message))
  await pool.end()
  await fs.rm(ROOT, { recursive: true, force: true })
})

test('LN-I-01 보기는 누구나 · 바꾸기는 관리자만', async () => {
  const seen = await call(sales, 'GET', `/ontology/processes/${enc(PROC)}/lanes`)
  assert.equal(seen.status, 200)
  assert.deepEqual(seen.body.lanes.map((l) => [l.role, l.from]), [['영업', null], ['재무', null], ['대표', null]])
  assert.deepEqual(seen.body.processFolders, [])
  const n = await rowsOf()
  const put = await call(sales, 'PUT', `/ontology/processes/${enc(PROC)}/lanes`, { role: '영업', scope: 'process', mode: 'complete', agents: ['onto'] })
  assert.equal(put.status, 403)
  assert.match(put.body.error, /관리자/)
  assert.equal(await rowsOf(), n, '거절된 저장은 줄을 남기지 않는다')
  const settings = await call(sales, 'PUT', `/ontology/tasks/${enc('견적서 작성')}/settings`, { checkpoints: ['합계가 맞다'] })
  assert.equal(settings.status, 403)
  // an administrator's bad request is refused before the graph is read; a good one reaches the graph (not configured here: 503, never 500)
  assert.equal((await call(boss, 'PUT', `/ontology/tasks/${enc('견적서 작성')}/settings`, { checkpoints: '하나' })).status, 400)
  assert.equal((await call(boss, 'PUT', `/ontology/tasks/${enc('견적서 작성')}/settings`, {})).status, 400)
  assert.equal((await call(boss, 'PUT', `/ontology/tasks/${enc('견적서 작성')}/settings`, { checkpoints: ['합계가 맞다'] })).status, 503)
  // (an older screen's done: still taken — checked the same way, folded into checkpoints)
  assert.equal((await call(boss, 'PUT', `/ontology/tasks/${enc('견적서 작성')}/settings`, { done: '하나' })).status, 400)
  assert.equal((await call(boss, 'PUT', `/ontology/tasks/${enc('견적서 작성')}/settings`, { done: ['합계가 맞다'] })).status, 503)
  // the fold job is an administrator's to run again — and on its own it leaves a company with no map alone: its graph is not read (none is
  // configured here — a read would fail), no job row is made
  assert.equal((await call(sales, 'POST', '/ontology/checkpoints/fold')).status, 403)
  const { foldJob } = await import('../lib/ontology/taskdef.js')
  assert.deepEqual(await foldJob(), { skipped: 'no_map' })
  assert.equal((await q(`select count(*)::int as n from pro_onto_jobs where tenant_id=$1`, [TENANT]))[0].n, 0)
})

test('LN-I-02 저장: 프로세스 레인 · 회사 기본 · 프로세스 전체 폴더, 이력 한 줄씩 · 결정 원장', async () => {
  const n = await rowsOf()
  const a = await call(boss, 'PUT', `/ontology/processes/${enc(PROC)}/lanes`, { role: '영업', scope: 'process', mode: 'draft', agents: ['local:claude-code', 'local:codex', 'onto'],
    waitMinutes: 30, folders: [{ folderId: F.quote.id }], reason: '시연: 영업은 AI 초안 먼저' })
  assert.equal(a.status, 200, JSON.stringify(a.body))
  const b = await call(boss, 'PUT', `/ontology/processes/${enc(PROC)}/lanes`, { role: '재무', scope: 'company', mode: 'complete', agents: ['onto', 'deepagents'] })
  assert.equal(b.status, 200, JSON.stringify(b.body))
  const c = await call(boss, 'PUT', `/ontology/processes/${enc(PROC)}/lanes`, { role: '*', scope: 'process', folders: [{ folderId: F.rules.id, label: '회사 규정' }], mode: 'complete' })
  assert.equal(c.status, 200, JSON.stringify(c.body))
  assert.equal(await rowsOf(), n + 3)
  const v = (await call(sales, 'GET', `/ontology/processes/${enc(PROC)}/lanes`)).body
  const by = Object.fromEntries(v.lanes.map((l) => [l.role, l]))
  assert.deepEqual(by['영업'], { role: '영업', mode: 'draft', effectiveMode: 'draft', steps: [], agents: ['local:claude-code', 'local:codex', 'onto'], waitMinutes: 30, folders: [{ folderId: F.quote.id, label: F.quote.name }], from: 'process' })
  assert.deepEqual(by['재무'], { role: '재무', mode: 'complete', effectiveMode: 'complete', steps: [], agents: ['onto', 'deepagents'], waitMinutes: null, folders: [], from: 'company' })
  assert.equal(by['대표'].from, null)
  // the whole process: folders only (mode dropped)
  assert.deepEqual(v.processFolders, [{ folderId: F.rules.id, label: '회사 규정' }])
  // the company's default reaches another process with that role
  assert.equal((await LN.lanesOf('process:다른 일', ['재무'])).lanes[0].from, 'company')
  // the same shape the PUT answered
  assert.deepEqual(c.body, v)
  const led = await q(`select action_kind, subject from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.lane' order by created_at`, [TENANT])
  assert.equal(led.length, 3)
  assert.match(led[0].subject, /「영업」 레인: AI 초안 먼저 · local:claude-code → local:codex → onto · 못 쓰면 30분 기다림 · 템플릿 폴더 1/)
  assert.match(led[1].subject, /^회사 전체 「재무」 레인/)
})

test('LN-I-03 거절: 1순위 deepagents · 모르는 이름 · 관리 폴더가 아님 · 회사 범위의 프로세스 전체 폴더', async () => {
  const n = await rowsOf()
  const bad = [
    [{ role: '영업', agents: ['deepagents', 'onto'] }, /1순위/],
    [{ role: '영업', agents: ['local:claude'] }, /모르는 에이전트/],
    [{ role: '영업', folders: [{ folderId: F.odd.id }] }, /템플릿 폴더로 쓸 수 없는/],
    [{ role: '영업', folders: [{ folderId: crypto.randomUUID() }] }, /템플릿 폴더로 쓸 수 없는/],
    [{ role: '*', scope: 'company', folders: [{ folderId: F.rules.id }] }, /프로세스마다/],
    [{ role: '', mode: 'person' }, /role/],
    [{ role: '영업', mode: 'auto' }, /mode/],
    // (검토 S3) a folder of the company the saving administrator cannot read themselves
    [{ role: '영업', folders: [{ folderId: F.salesOnly.id }] }, /읽을 수 없어요/],
    // (검토 S1) a label of dots and spaces only — given, or the folder's own name
    [{ role: '영업', folders: [{ folderId: F.quote.id, label: '. ..' }] }, /점/],
    [{ role: '영업', folders: [{ folderId: F.dots.id }] }, /label/],
    // 「기다리기」 chosen without its minutes
    [{ role: '영업', mode: 'draft', agents: ['local:codex'], wait: true, waitMinutes: '' }, /몇 분/],
  ]
  for (const [body, why] of bad) {
    const r = await call(boss, 'PUT', `/ontology/processes/${enc(PROC)}/lanes`, body)
    assert.equal(r.status, 400, JSON.stringify(body))
    assert.match(r.body.error, why)
  }
  assert.equal(await rowsOf(), n, '거절된 저장은 줄을 남기지 않는다')
})

// a case as run.js startCase · mapengine.js startMapCase start one: its row, then the lanes now kept on it (the same two calls)
async function startCase(subject) {
  const [c] = await q(`insert into pro_po_cases (tenant_id, bundle, entry_task, started_by, trigger, engine) values ($1,$2,'요청 접수',$3,$4,'map') returning id::text as id`,
    [TENANT, PROC, boss.id, { kind: 'manual', subject }])
  await LN.keepLanes(c.id, await LN.freezeLanes(PROC, ROLES))
  return (await q(`select * from pro_po_cases where id=$1`, [c.id]))[0]
}

test('LN-I-04 새 건 고정 · 진행 중 건 그대로', async () => {
  const A = await startCase('달빛커피 견적 1,200만 원')
  assert.equal(A.lanes.roles['영업'].mode, 'draft')
  assert.deepEqual(A.lanes.processFolders, [{ folderId: F.rules.id, label: '회사 규정' }])
  // the lane changes while A runs
  const r = await call(boss, 'PUT', `/ontology/processes/${enc(PROC)}/lanes`, { role: '영업', scope: 'process', mode: 'complete', agents: ['onto'], folders: [] })
  assert.equal(r.status, 200)
  const B = await startCase('한빛 견적 500만 원')
  const def = { runner: 'person', local: null }
  // A: the lane it started with — a draft on the assignee's desktop, the whole list along, the template folder
  const la = LN.laneFor((await q(`select lanes from pro_po_cases where id=$1`, [A.id]))[0].lanes, '영업', def)
  assert.equal(la.mode, 'draft')
  assert.deepEqual(LN.stepPlan(def, la).local.agents, ['local:claude-code', 'local:codex', 'onto'])
  assert.deepEqual(LN.foldersOf(A.lanes, ['영업']).map((f) => f.folderId), [F.rules.id, F.quote.id])
  // B: the lane now — the business agent to the end, no template folder of the lane
  const lb = LN.laneFor(B.lanes, '영업', def)
  assert.deepEqual([lb.mode, lb.agents, lb.from], ['complete', ['onto'], 'process'])
  assert.deepEqual(LN.stepPlan(def, lb), { kind: 'agent', local: null })
  assert.deepEqual(LN.foldersOf(B.lanes, ['영업']).map((f) => f.folderId), [F.rules.id])
  // clearing goes for new cases too: B keeps its lane, C has none for 영업 (and the company's 재무 still)
  await call(boss, 'PUT', `/ontology/processes/${enc(PROC)}/lanes`, { role: '영업', scope: 'process', clear: true })
  const C = await startCase('세 번째')
  assert.equal(LN.laneFor(C.lanes, '영업', def).from, null)
  assert.equal(LN.laneFor(C.lanes, '재무', def).from, 'company')
  assert.equal(LN.laneFor((await q(`select lanes from pro_po_cases where id=$1`, [B.id]))[0].lanes, '영업', def).mode, 'complete')
  // a case from before lanes were kept: none at all, the task's own say still comes first
  assert.equal(LN.laneFor(null, '재무', def).from, null)
  assert.equal(LN.laneFor(C.lanes, '재무', { runner: 'person', lane: 'own' }).from, 'task')
  // the history keeps every save; the screen reads the latest
  const hist = await q(`select mode, cleared from pro_lane_agents where tenant_id=$1 and proc_key=$2 and role='영업' order by at, id`, [TENANT, PROC])
  assert.deepEqual(hist.map((h) => [h.mode, h.cleared]), [['draft', false], ['complete', false], [null, true]])
})

test('LN-I-05 건 작업 폴더의 템플릿 참조: 주인이 읽을 수 있는 것만, 읽기 전용 자리로', async () => {
  const { attachTemplates } = await import('../lib/mailWork.js')
  const R = await import('../lib/folders/refs.js')
  const lanes = { processFolders: [{ folderId: F.rules.id, label: '회사 규정' }], roles: { 영업: { mode: 'draft', agents: ['onto'], folders: [{ folderId: F.quote.id, label: '견적 템플릿' }], from: 'process' } } }
  // the work folder of 정하윤 (who may read 견적 템플릿, not 회사 규정)
  const W = await S.createFolder(sales, { name: `작업 ${crypto.randomBytes(2).toString('hex')}`, description: '건 작업 폴더' })
  await q(`update pro_folders set settings = settings || '{"work":{"instId":"x"}}'::jsonb where id=$1`, [W.id])
  const out = await attachTemplates(await S.folderById(W.id), sales, lanes)
  assert.deepEqual(out, [
    { folderId: F.rules.id, label: '회사 규정', state: 'skipped', why: 'no_access' },
    { folderId: F.quote.id, label: '견적 템플릿', slot: '템플릿/견적 템플릿', state: 'ok' },
  ])
  const refs = await R.rowsOf(W.id)
  assert.deepEqual(refs.map((r) => [r.slot, r.source_folder_id, r.source_type]), [['템플릿/견적 템플릿', F.quote.id, 'folder']])
  assert.deepEqual((await S.folderById(W.id)).settings.work.templates, out)
  // what the folder's agent is told of it: one readable reference, from 견적 템플릿
  const view = await R.agentView(await S.folderById(W.id), sales, { files: false })
  assert.deepEqual(view.refs.map((x) => [x.slot, x.state]), [['템플릿/견적 템플릿', 'ok']])
  // no lanes, no folders: nothing
  assert.deepEqual(await attachTemplates(await S.folderById(W.id), sales, null), [])
})

// an agent's step of a map case (the business agent to the end — the 영업 lane), as mapengine.js createItem makes it — its checkpoints
// (extra: what a step record made before the one list may also carry — its old done)
async function agentStep(checkpoints, extra = {}) {
  const R = await import('../lib/ontology/run.js')
  const agent = await R.agentId()
  const inst = `onto-map.${TENANT}-${crypto.randomUUID()}`
  const [c] = await q(`insert into pro_po_cases (tenant_id, bundle, entry_task, started_by, trigger, engine, instances, bindings) values ($1,$2,'견적서 작성',$3,$4,'map',$5,$6) returning id::text as id`,
    [TENANT, PROC, boss.id, { kind: 'manual', subject: '달빛커피 견적' }, [inst], JSON.stringify([{ role: '영업', userId: sales.id, name: sales.name, from: 'settings' }])])
  await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, tenant_id, status, participants) values ($1,'달빛커피 견적',null,$2,'RUNNING',$3)`, [inst, TENANT, [boss.id]])
  const [row] = await q(`insert into todolist (id, tenant_id, user_id, proc_inst_id, root_proc_inst_id, activity_id, activity_name, status, agent_mode, agent_orch, tool)
                         values (gen_random_uuid(), $1, $2, $3, $3, 't_quote', '견적서 작성', 'IN_PROGRESS', 'COMPLETE', 'pgpt-pro-onto', 'formHandler:onto-map_t_quote_form') returning *`, [TENANT, agent, inst])
  const act = { id: 't_quote', name: '견적서 작성', role: '영업', tool: 'formHandler:onto-map_t_quote_form', checkpoints, agentMode: 'complete', orchestration: 'pgpt-pro-onto', agent,
    lane: { role: '영업', mode: 'complete', agents: ['onto'], from: 'process' }, ...extra }
  await q(`insert into pro_case_steps (tenant_id, case_id, proc_inst_id, todo_id, task, kind, mode, state, act) values ($1,$2,$3,$4,'견적서 작성','agent','hotl','planned',$5)`, [TENANT, c.id, inst, row.id, act])
  return { row, act, agent, inst, caseId: c.id }
}

test('LN-I-06 체크포인트: 못 채우면 레인의 담당자에게 초안으로 · 다 채우면 끝 (R15)', async () => {
  const R = await import('../lib/ontology/run.js')
  // (the checkpoints of a step moved from Classic — its activity's checkpoints, now the step's one list: judged at the end too)
  const DONE = ['고객사 이름과 담당자가 적혀 있다', '합계가 품목 금액의 합과 같다', '유효기간 30일이 적혀 있다']
  // one item short: the model says the total does not add up
  judge.fn = (items) => items.map((x) => ({ i: x.i, ok: !/합계/.test(x.c), note: /합계/.test(x.c) ? '합계 1,150만 원 ≠ 품목 합 1,200만 원' : '적혀 있음' }))
  const a = await agentStep(DONE)
  const r = await R.finishStep({ row: a.row, act: a.act, values: { result: '달빛커피 한서윤 님께 드리는 견적서. 합계 1,150만 원. 유효기간 30일.' }, owner: boss.id })
  assert.deepEqual([r.draft, r.to, r.unmet], [true, sales.id, ['합계가 품목 금액의 합과 같다']])
  const [t] = await q(`select status::text as status, agent_mode::text as mode, user_id, draft, output, draft_status::text as ds from todolist where id=$1`, [a.row.id])
  assert.equal(t.status, 'IN_PROGRESS', '끝내지 않았다')
  assert.equal(t.mode, 'DRAFT')
  assert.deepEqual(t.user_id.split(','), [a.agent, sales.id], '그 레인의 담당자(정하윤)에게')
  assert.equal(t.output, null)
  const vals = t.draft['onto-map_t_quote_form']
  assert.deepEqual(vals.checkpointCheck.met, ['고객사 이름과 담당자가 적혀 있다', '유효기간 30일이 적혀 있다'])
  assert.deepEqual(vals.checkpointCheck.unmet, ['합계가 품목 금액의 합과 같다'])
  assert.match(vals.checkpointCheck.notes['합계가 품목 금액의 합과 같다'], /1,150만/)
  assert.deepEqual([vals.doneCheck, vals.checkpoints], [undefined, undefined], '결과의 모양은 checkpointCheck 하나')
  const [s] = await q(`select kind, act->>'agentMode' as mode from pro_case_steps where todo_id=$1`, [a.row.id])
  assert.deepEqual([s.kind, s.mode], ['draft', 'draft'])
  // the person's step card now reads as a person's, with the criteria to tick (what the hand-in screen shows)
  const view = await (await import('../lib/ontology/mapengine.js')).todoView({ ...a.row, agent_mode: 'DRAFT' })
  assert.deepEqual([view.step.kind, view.step.checkpoints, view.step.lane.role], ['human', DONE, '영업'])
  assert.deepEqual([view.step.done, view.step.checklist], [undefined, undefined])
  // the owner's conversation says why, the person gets the step's card
  const said = await q(`select m.content->>'text' as text from pro_messages m join pro_threads th on th.id=m.thread_id where th.user_id=$1 and th.ref=$2 order by m.created_at`, [boss.id, a.inst])
  assert.ok(said.some((m) => /체크포인트 3개 가운데 1개를 채우지 못해 끝내지 않고 담당자에게 초안으로/.test(m.text || '')), JSON.stringify(said))
  // (the conversation's ✓ · ✗ list — Message.vue onto-checks — is the same judgement)
  const [line] = await q(`select m.content from pro_messages m join pro_threads th on th.id=m.thread_id where th.user_id=$1 and th.ref=$2 and m.content->>'text' like '%체크포인트 3개 가운데%'`, [boss.id, a.inst])
  assert.deepEqual(line.content.checks.map((x) => [x.checkpoint, x.ok]), [[DONE[0], true], [DONE[1], false], [DONE[2], true]])
  const card = await q(`select m.kind, m.content->>'todoId' as todo from pro_messages m join pro_threads th on th.id=m.thread_id where th.user_id=$1 and m.kind='todo'`, [sales.id])
  assert.deepEqual(card.map((x) => x.todo), [String(a.row.id)])

  // every item met: the step ends (the map goes on — no next step here, the case ends)
  judge.fn = (items) => items.map((x) => ({ i: x.i, ok: true, note: '적혀 있음' }))
  const b = await agentStep(DONE)
  const r2 = await R.finishStep({ row: b.row, act: b.act, values: { result: '견적서 — 모두 맞음' }, owner: boss.id })
  assert.equal(r2.draft, undefined)
  const [t2] = await q(`select status::text as status, agent_mode::text as mode, output from todolist where id=$1`, [b.row.id])
  assert.deepEqual([t2.status, t2.mode], ['DONE', 'COMPLETE'])
  assert.equal(t2.output['onto-map_t_quote_form'].checkpointCheck.unmet.length, 0)

  // a case started before the one list: its frozen step carries checkpoints and done side by side — judged on both, nothing lost on the way
  judge.fn = (items) => items.map((x) => ({ i: x.i, ok: x.c !== '유효기간 30일이 적혀 있다', note: '' }))
  const old = await agentStep(['품목마다 단가'], { done: DONE })
  const r5 = await R.finishStep({ row: old.row, act: old.act, values: { result: '견적서' }, owner: boss.id })
  assert.deepEqual(judge.items.map((x) => x.c), ['품목마다 단가', ...DONE], '옛 단계는 둘을 합쳐 판단')
  assert.deepEqual([r5.draft, r5.unmet], [true, ['유효기간 30일이 적혀 있다']])

  // the model cannot judge: unmet (the person looks), and a step without criteria is not checked at all
  judge.fn = null
  const seen = judge.seen
  const c = await agentStep(DONE.slice(0, 1))
  const r3 = await R.finishStep({ row: c.row, act: c.act, values: { result: '견적서' }, owner: boss.id })
  assert.deepEqual([r3.draft, r3.unmet], [true, DONE.slice(0, 1)])
  const d = await agentStep([])
  const r4 = await R.finishStep({ row: d.row, act: d.act, values: { result: '견적서' }, owner: boss.id })
  assert.equal(r4.draft, undefined)
  assert.equal(judge.seen, seen, '체크포인트가 없으면 모델을 부르지 않는다')
  assert.equal(R.checkCheckpoints([], {}) instanceof Promise, true)
  assert.equal(await R.checkCheckpoints([], {}), null)
})

test('LN-I-07 스냅샷 계약: 고정 앞 갈래 · 흐름 properties 객체 · 레인이 실린 활동', async () => {
  const R = await import('../lib/ontology/run.js')
  const { END } = await import('../lib/ontology/stats.js')
  const info = { attr: 'amount', threshold: 10_000_000 }
  const t = (key, role, x = {}) => [key, { key, role, status: 'active', ...x }]
  const e = (from, to, p, x = {}) => ({ from, to, p, status: 'active', ...x })
  const view = { proc: { key: PROC, name: '견적 요청 처리', theta: 0.05, entries: ['견적서 작성'], status: 'suggested' },
    tasks: new Map([t('견적서 작성', '영업'), t('재무 검토', '재무'), t('대표 승인', '대표', { pinned: true }), t('고객 회신', '영업')]),
    edges: [e('견적서 작성', '재무 검토', 0.3, { cond: '금액(amount)이 10,000,000원 이상', cond_cases: info }), e('견적서 작성', '대표 승인', 0.7, { cond: '금액(amount)이 10,000,000원 미만', cond_cases: info }),
      e('재무 검토', '대표 승인', 1), e('대표 승인', '고객 회신', 1), e('고객 회신', END, 1)] }
  const lanes = { roles: { 영업: { mode: 'draft', agents: ['local:claude-code', 'local:codex', 'onto'], waitMinutes: null, folders: [], from: 'process' } }, processFolders: [] }
  const { contract, nodes } = await R.contractOf(view, '견적서 작성', 0.05, { key: `test|${TENANT}`, lanes })
  assert.deepEqual(nodes, ['견적서 작성', '재무 검토', '대표 승인', '고객 회신'])
  const els = contract.processDefinition.elements
  const seqs = els.filter((x) => x.elementType === 'Sequence' && x.properties)
  assert.ok(seqs.length >= 2, '갈림길 흐름마다 properties')
  for (const sq of seqs) assert.equal(typeof sq.properties, 'object', `${sq.id}: 객체`)
  assert.deepEqual(seqs.map((x) => x.properties).find((p) => p.default), { priority: 0, default: true })
  const act = Object.fromEntries(els.filter((x) => x.elementType === 'Activity').map((x) => [x.name, x]))
  assert.deepEqual([act['견적서 작성'].role, act['견적서 작성'].agentMode, act['견적서 작성'].localAgent.agent, act['견적서 작성'].localAgent.agents],
    ['영업', 'draft', 'claude-code', ['local:claude-code', 'local:codex', 'onto']])
  assert.deepEqual(act['견적서 작성'].lane, { role: '영업', mode: 'draft', effectiveMode: 'draft', agents: ['local:claude-code', 'local:codex', 'onto'], from: 'process' })
  assert.equal(act['재무 검토'].lane.effectiveMode, 'person')
  assert.deepEqual([act['재무 검토'].agentMode, act['재무 검토'].lane.from, act['대표 승인'].role], ['none', null, '대표'])
})

test('LN-I-08 모드 없는 레인: mode 는 비운 채, 자동 프로세스의 사람 단계는 초안 먼저(effectiveMode)', async () => {
  const P2 = 'process:모드 없는 레인'
  const was = LN.deps.rolesOf
  // the process as the map gives it: 영업's two steps (a person's · an agent's), 대표's one, adopted (자동)
  LN.deps.rolesOf = async (k) => k === P2
    ? { name: k, roles: ['영업', '대표'], adopted: true, tasks: [{ key: '견적서 작성', role: '영업', def: { runner: 'person' } }, { key: '대표 승인', role: '대표', def: { runner: 'person' } }] }
    : was(k)
  try {
    // folders only (no mode): saved as such
    const r = await call(boss, 'PUT', `/ontology/processes/${enc(P2)}/lanes`, { role: '영업', scope: 'process', folders: [{ folderId: F.quote.id }] })
    assert.equal(r.status, 200, JSON.stringify(r.body))
    const by = Object.fromEntries(r.body.lanes.map((l) => [l.role, l]))
    assert.deepEqual([by['영업'].mode, by['영업'].effectiveMode, by['영업'].from], [null, 'draft', 'process'])
    assert.deepEqual(by['영업'].steps, [{ task: '견적서 작성', effectiveMode: 'draft', from: 'process' }])
    assert.deepEqual([by['대표'].mode, by['대표'].effectiveMode, by['대표'].from], [null, 'draft', null], '레인 없음과 같다')
    assert.equal(r.body.adopted, true)
    // the case frozen with it: the person's step is drafted first (the reviewer's probe)
    const fz = await LN.freezeLanes(P2, ['영업', '대표'])
    assert.equal(fz.roles['영업'].mode, null)
    const def = { runner: 'person', local: null }
    assert.equal(LN.stepPlan(def, LN.laneFor(fz, '영업', def), { adopted: true }).kind, 'draft')
    assert.equal(LN.stepPlan(def, LN.laneFor(null, '영업', def), { adopted: true }).kind, 'draft')
    // agents only: the same, its first CLI drafting
    await call(boss, 'PUT', `/ontology/processes/${enc(P2)}/lanes`, { role: '영업', scope: 'process', agents: ['local:claude-code', 'onto'] })
    const fz2 = await LN.freezeLanes(P2, ['영업'])
    assert.deepEqual(LN.stepPlan(def, LN.laneFor(fz2, '영업', def), { adopted: true }).local?.agent, 'claude-code')
    // 사람 drops the list on the server: a later mode change does not bring it back
    const p = await call(boss, 'PUT', `/ontology/processes/${enc(P2)}/lanes`, { role: '영업', scope: 'process', mode: 'person', agents: ['local:claude-code', 'onto'], waitMinutes: 30 })
    const sales1 = p.body.lanes.find((l) => l.role === '영업')
    assert.deepEqual([sales1.mode, sales1.agents, sales1.waitMinutes, sales1.effectiveMode], ['person', [], null, 'person'])
    // the step panel's one step (PUT …/settings?proc= answers with it — lanes.js effectiveFor)
    assert.deepEqual(await LN.effectiveFor(P2, '견적서 작성'), { proc: P2, task: '견적서 작성', role: '영업', mode: 'person', effectiveMode: 'person', from: 'process', adopted: true })
    assert.equal((await LN.effectiveFor(P2, '대표 승인')).effectiveMode, 'draft')
    assert.equal(await LN.effectiveFor(P2, '없는 일'), null)
  } finally { LN.deps.rolesOf = was }
})

// an agent's step of a case (as both engines make it), its case's bindings as given
async function agentStepOf({ engine = 'map', role = '재무', bindings = [], withCase = true }) {
  const R = await import('../lib/ontology/run.js')
  const agent = await R.agentId()
  const inst = engine === 'map' ? `onto-map.${TENANT}-${crypto.randomUUID()}` : `${TENANT}-snap-${crypto.randomUUID()}`
  let caseId = null
  if (withCase) {
    ;[{ id: caseId }] = await q(`insert into pro_po_cases (tenant_id, bundle, entry_task, started_by, trigger, engine, instances, bindings) values ($1,$2,'재무 검토',$3,$4,$5,$6,$7) returning id::text as id`,
      [TENANT, PROC, boss.id, { kind: 'manual', subject: '재무 검토' }, engine, [inst], JSON.stringify(bindings)])
  }
  await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, tenant_id, status, participants) values ($1,'재무 검토',null,$2,'RUNNING',$3)`, [inst, TENANT, [boss.id]])
  const [row] = await q(`insert into todolist (id, tenant_id, user_id, proc_inst_id, root_proc_inst_id, activity_id, activity_name, status, agent_mode, agent_orch, tool)
                         values (gen_random_uuid(), $1, $2, $3, $3, 't_fin', '재무 검토', 'IN_PROGRESS', 'COMPLETE', 'pgpt-pro-onto', 'formHandler:fin_form') returning *`, [TENANT, agent, inst])
  // (a Classic agent role · an AI-to-the-end lane: the step is filed under 업무 에이전트, its lane names the role)
  const act = { id: 't_fin', name: '재무 검토', role: '업무 에이전트', tool: 'formHandler:fin_form', checkpoints: ['마진 15% 이상'], agentMode: 'complete', agent,
    lane: { role, mode: null, agents: [], from: null } }
  if (engine === 'map' && caseId) await q(`insert into pro_case_steps (tenant_id, case_id, proc_inst_id, todo_id, task, kind, mode, state, act) values ($1,$2,$3,$4,'재무 검토','agent','hotl','planned',$5)`, [TENANT, caseId, inst, row.id, act])
  return { row, act, agent, inst, caseId }
}

test('LN-I-09 레인의 담당자: 에이전트뿐인 역할도 설정의 담당자에게, 스냅샷 건도 — 못 찾으면 주인에게(까닭과 함께)', async () => {
  const R = await import('../lib/ontology/run.js')
  // 재무 is held by 오세린 in the settings (company-wide); the cases bound only the agent's role (every step of 재무 an agent's)
  await q(`insert into pro_role_assignments (tenant_id, proc_def_id, role, user_id) values ($1,'*','재무',$2)`, [TENANT, finance.id])
  judge.fn = (items) => items.map((x) => ({ i: x.i, ok: false, note: '마진 12%' }))
  const agentOnly = [{ role: '업무 에이전트', userId: null, name: '', from: 'agent' }]
  for (const engine of ['map', 'bpm']) {
    const a = await agentStepOf({ engine, bindings: agentOnly })
    const r = await R.finishStep({ row: a.row, act: a.act, values: { result: '마진 12%로 검토' }, owner: boss.id })
    assert.deepEqual([r.draft, r.to, r.toFrom, r.toWhy], [true, finance.id, 'settings', undefined], `${engine}: 「해당 레인의 담당자에게」`)
    const [t] = await q(`select user_id, agent_mode::text as mode, agent_config from todolist where id=$1`, [a.row.id])
    assert.ok(t.user_id.split(',').includes(finance.id))
    assert.equal(t.mode, 'DRAFT')
    assert.deepEqual([t.agent_config.to_person.userId, t.agent_config.to_person.role, t.agent_config.to_person.from], [finance.id, '재무', 'settings'])
    // a map case keeps the person found (mapengine.js personOf does the same)
    const [c] = await q(`select bindings from pro_po_cases where id=$1`, [a.caseId])
    assert.equal(c.bindings.some((b) => b.role === '재무' && b.userId === finance.id), engine === 'map')
  }
  // nobody to find: no case at all — the owner, and why
  const lone = await agentStepOf({ engine: 'bpm', withCase: false, role: '법무' })
  const r = await R.finishStep({ row: lone.row, act: lone.act, values: { result: '검토' }, owner: boss.id })
  assert.deepEqual([r.to, r.toFrom, r.toWhy], [boss.id, 'owner', 'no_case'])
  const [t] = await q(`select agent_config from todolist where id=$1`, [lone.row.id])
  assert.equal(t.agent_config.to_person.why, 'no_case')
  // the role held by two people: the owner, why several
  await q(`insert into pro_role_assignments (tenant_id, proc_def_id, role, user_id) values ($1,'p1','법무',$2), ($1,'p2','법무',$3)`, [TENANT, sales.id, finance.id])
  const two = await agentStepOf({ engine: 'map', bindings: agentOnly, role: '법무' })
  const r2 = await R.finishStep({ row: two.row, act: two.act, values: { result: '검토' }, owner: boss.id })
  assert.deepEqual([r2.to, r2.toWhy], [boss.id, 'several'])
  judge.fn = null
})

test('LN-I-10 체크포인트 판단은 만든 파일도 본다: 이름 · 크기 · 작은 글 파일의 앞부분', async () => {
  const R = await import('../lib/ontology/run.js')
  let seen = ''
  judge.fn = (items, output) => { seen = output; return items.map((x) => ({ i: x.i, ok: /견적서\.xlsx/.test(output) && (!/30일/.test(x.c) || /유효기간 30일/.test(output)), note: '' })) }
  const files = [{ name: '산출물/01_견적서 작성/견적서.xlsx', size: 18234 }, { name: '산출물/01_견적서 작성/메모.md', size: 40, excerpt: '# 메모\n유효기간 30일로 적음' }]
  const r = await R.checkCheckpoints(['견적서.xlsx 첨부', '유효기간 30일 기재'], { result: '견적서를 만들었어요' }, { files })
  assert.deepEqual(r.met, ['견적서.xlsx 첨부', '유효기간 30일 기재'])
  assert.match(seen, /\[작업 폴더에 만든 파일\]\n- 산출물\/01_견적서 작성\/견적서\.xlsx \(18234 bytes\)/)
  assert.match(seen, /메모\.md \(40 bytes\)\n  # 메모\n  유효기간 30일로 적음/)
  // a result that lists its files by name only (values.files): those too
  const r2 = await R.checkCheckpoints(['견적서.xlsx 첨부'], { result: '끝냈어요', files: ['견적서.xlsx'] })
  assert.deepEqual(r2.met, ['견적서.xlsx 첨부'])
  // the model down: unmet, as before
  judge.fn = null
  const r3 = await R.checkCheckpoints(['견적서.xlsx 첨부'], { result: '끝냈어요' }, { files })
  assert.deepEqual(r3.unmet, ['견적서.xlsx 첨부'])
})

// (검토 N3) 저장할 때 폴더를 읽을 수 있는지는 이 저장이 새로 더한 폴더만 본다 — 다른 관리자가 둔 폴더(내가 그 폴더의 구성원이 아님)가 있는
// 레인도 다른 설정을 바꿔 저장할 수 있고, 그 폴더의 이름(label)은 그대로. 새로 더하는 폴더는 여전히 내가 읽을 수 있어야(400)
test('LN-I-11 다른 관리자가 둔 폴더가 있는 레인도 저장된다 — 새로 더한 폴더만 읽을 수 있는지 본다', async () => {
  const boss2 = person('문태경')
  people.set(boss2.id, boss2)
  await q(`insert into users (id, username, email, tenant_id, is_admin) values ($1,$2,$3,$4,true)`, [boss2.id, boss2.name, boss2.email, TENANT])
  await q(`insert into pro_profile (user_id, name, email) values ($1,$2,$3) on conflict (user_id) do nothing`, [boss2.id, boss2.name, boss2.email])
  // 문태경's own folder — 김도현 is not a member
  const theirs = await S.createFolder(boss2, { name: `대표 보고 양식 ${crypto.randomBytes(2).toString('hex')}`, description: '' })
  const put = (who, body) => call(who, 'PUT', `/ontology/processes/${enc(PROC)}/lanes`, { role: '대표', scope: 'process', ...body })
  const a = await put(boss2, { mode: 'draft', agents: ['onto'], folders: [{ folderId: theirs.id, label: '보고 양식' }] })
  assert.equal(a.status, 200, JSON.stringify(a.body))
  // 김도현 changes only the mode — the screen sends the lane's folders as they are (here without their label)
  const n = await rowsOf()
  const b = await put(boss, { mode: 'complete', agents: ['onto'], folders: [{ folderId: theirs.id }] })
  assert.equal(b.status, 200, JSON.stringify(b.body))
  assert.equal(await rowsOf(), n + 1)
  const lane = b.body.lanes.find((l) => l.role === '대표')
  assert.deepEqual([lane.mode, lane.folders], ['complete', [{ folderId: theirs.id, label: '보고 양식' }]], '폴더 · 이름은 그대로')
  // a folder he adds now must still be one he can read
  const c = await put(boss, { mode: 'complete', agents: ['onto'], folders: [{ folderId: theirs.id }, { folderId: F.salesOnly.id }] })
  assert.equal(c.status, 400)
  assert.match(c.body.error, /읽을 수 없어요/)
  assert.equal(await rowsOf(), n + 1, '거절된 저장은 줄을 남기지 않는다')
  // after the lane was cleared, the folder is new again: checked
  assert.equal((await put(boss, { clear: true })).status, 200)
  assert.equal((await put(boss, { mode: 'complete', folders: [{ folderId: theirs.id }] })).status, 400)
})
