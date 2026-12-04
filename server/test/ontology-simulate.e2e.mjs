// 시뮬레이션 · BPMN 보기 통합 시험 — 실제 DB(로컬 Supabase) · 실제 Express 라우트(routes/ontologyFormal.js, 로그인만 헤더 대역), 회사 그래프는
// 메모리 대역(fixtures/fakeGraph.mjs). 지도의 프로세스는 Classic 정의 「견적 요청 처리」를 옮겨 만든다(classic.js moveOne). 모델은 부르지 않는다.
// 회사 · 사람은 지어낸 것(한빛정밀 · 김도현 관리자 · 정하윤 영업 · 문태경 대표).
//   SE-01 시뮬레이션은 행을 하나도 늘리지 않고 그래프에도 쓰지 않는다 — 1,200만 원은 재무 검토를 지나고 500만 원은 건너뜀, 맡을 사람 · 멈춤 · 경고
//   SE-02 BPMN 보기는 proc_def · form_def 를 늘리지 않고(스냅샷 보기와 달리) 그래프에도 쓰지 않는다 — 레인 이름에 사람, 일 ↔ 요소 id
//   SE-03 레인(트랙 A laneFor 꼴을 대역으로): 영업 레인 AI 초안 먼저 · Claude Code → Codex → 업무 에이전트, 컴퓨터 꺼짐이면 다음 순위,
//         없는 템플릿 폴더는 경고
//   SE-04 없는 프로세스 404 · 프로세스에 없는 시작 일 400 · 관리자가 아니어도 볼 수 있음
//   SE-03 은 관리자(김도현)로 — 사람마다의 폴더 읽기 · 컴퓨터에서 건너뛴 까닭이 보이고, 관리자가 아닌 정하윤에게는 같은 걸음에 그것만 빠진다(검토 S3)
//   SE-05 단계 설정(PUT /ontology/tasks/:key/settings?proc=)의 응답에 그 프로세스에서 실제로 도는 꼴(effective) · 레인 목록의 effectiveMode ·
//         steps(검토 C1 — 화면이 레인의 mode 대신 읽는 것) · 옛 화면이 보낸 done 은 checkpoints 에 합쳐 저장(체크포인트 하나)
//   SE-06 옛 일 정의 합치기(R14 · design process-interop §4.1): 회사 그래프의 done 이 남은 정의를 checkpoints 하나로 — 작업 행 하나, 다시
//         돌려도 같음, 그 사이 사람이 저장한 정의는 덮지 않음, 다른 회사는 그대로, 관리자만(POST /ontology/checkpoints/fold)
// Run (shared lock — e2e/README): ~/.claude/tools/lite/reclock.sh run pf-b -- node --test --experimental-test-module-mocks --test-concurrency=1 --test-timeout=180000 test/ontology-simulate.e2e.mjs
process.env.DOTENV_CONFIG_QUIET = 'true'
import test, { after, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = `sim-b-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, {
  PRO_BACKGROUND: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_BOLT_URL: 'bolt://fake.invalid:7687', PRO_ONTOLOGY_WORKER: '0',
  PRO_CONTEXT_ROUTER_URL: '', PRO_JUDGE_URL: '', PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off', PRO_SCENARIOS: 'off',
})
const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
const G = await fakeGraph(mock)
const { q, pool } = await import('../lib/supa.js')
const { withTenant } = await import('../lib/tenant.js')
const { classicKey, moveOne } = await import('../lib/ontology/classic.js')
const { simulateProcess } = await import('../lib/ontology/procbpmn.js')
const { pickFallback, planFallback } = await import('../lib/ontology/simulate.js')
const { actId } = await import('../lib/ontology/run.js')
const { parseDefinition, foldJob, foldOne, getTask } = await import('../lib/ontology/taskdef.js')
const { QUOTE_DEF } = await import('./fixtures/classicQuote.mjs')

const DEF = 'hanbit_quote'
const KEY = classicKey(TENANT, DEF)
const users = [], closers = []
after(async () => {
  for (const c of closers) c()
  for (const table of ['pro_def_links', 'pro_onto_jobs', 'pro_corrections', 'pro_policy_decisions', 'pro_role_assignments', 'pro_local_devices', 'pro_lane_agents', 'pro_folders']) {
    await q(`delete from ${table} where tenant_id=$1`, [TENANT]).catch((e) => { if (e.code !== '42P01') console.warn('cleanup', table, e.message) })
  }
  await q('delete from pro_profile where user_id = any($1::uuid[])', [users.map((u) => u.id)]).catch(() => {})
  await q('delete from tenants where id=$1', [TENANT]).catch((e) => console.warn('cleanup tenants', e.message))
  await pool.end()
})
async function person(name, { admin = false } = {}) {
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  const id = crypto.randomUUID()
  const u = { id, email: `se-${id.slice(0, 8)}@lite.example`, name }
  users.push(u)
  await q(`insert into users (id, email, username, tenant_id, is_admin) values ($1,$2,$3,$4,$5)`, [id, u.email, name, TENANT, admin])
  await q(`insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing`, [id, name, u.email])
  return u
}
let base = null
async function call(u, method, path, body) {
  if (!base) {
    const express = (await import('express')).default
    const { ontologyFormalRoutes } = await import('../routes/ontologyFormal.js')
    const app = express()
    app.use(express.json())
    app.use('/api', ontologyFormalRoutes((req, res, next) => {
      const me = users.find((x) => x.id === req.headers['x-test-user'])
      if (!me) return res.status(401).json({ error: 'unauthorized' })
      req.user = { id: me.id, email: me.email, name: me.name }
      withTenant(TENANT, next)
    }))
    const s = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
    closers.push(() => s.close())
    base = `http://127.0.0.1:${s.address().port}/api`
  }
  const r = await fetch(`${base}${path}`, { method, headers: { 'x-test-user': u.id, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
  return { status: r.status, body: await r.json().catch(() => null) }
}
const TABLES = ['proc_def', 'form_def', 'pro_corrections', 'pro_onto_jobs', 'pro_policy_decisions', 'pro_def_links', 'pro_po_cases', 'todolist', 'bpm_proc_inst', 'pro_case_steps',
  'pro_local_jobs', 'pro_local_devices', 'pro_role_assignments', 'pro_edge_conditions', 'pro_branch_conditions', 'pro_run_step_rules', 'pro_onto_labels']
async function counts() {
  const out = {}
  for (const t of TABLES) out[t] = Number((await q(`select count(*) n from ${t} where tenant_id=$1`, [TENANT]).catch(() => [{ n: -1 }]))[0].n)
  out.users = Number((await q(`select count(*) n from users where tenant_id=$1 and not is_agent`, [TENANT]))[0].n)
  return out
}
const path = (p) => `/ontology/processes/${encodeURIComponent(KEY)}/${p}`
const at = (r, k) => r.steps.find((s) => s.task === k)

let boss, ha, mun
// an old definition as an earlier Lite wrote it — a done list (완료 기준) beside its checkpoints, the text left as it was (no migration run)
const OLD_DONE = (md, done) => String(md).replace(/\n---\n/, `\ndone:\n${done.map((d) => `  - ${d}`).join('\n')}\n---\n`)
test('준비: Classic 정의를 지도로 옮기고 옛 완료 기준(done) · 담당자 · 데스크톱을 둔다', async () => {
  boss = await person('김도현', { admin: true })
  ha = await person('정하윤')
  mun = await person('문태경')
  await q(`insert into proc_def (id, name, definition, tenant_id, type, isdeleted, saved_at) values ($1,$2,$3,$4,'bpmn',false, now())`, [DEF, '견적 요청 처리', QUOTE_DEF(), TENANT])
  const r = await withTenant(TENANT, () => moveOne({ id: boss.id, email: boss.email }, DEF))
  assert.equal(r.state, 'made', JSON.stringify(r))
  // 옛 완료 기준(머리말 done:) — the test writes the graph as an earlier settings screen did: the old text stays until something folds it
  const t = G.graph(TENANT).nodes.Task
  const withDone = (k, done) => { t.get(k).definition_md = OLD_DONE(t.get(k).definition_md || `---\nname: ${k}\nkind: task\n---\n`, done) }
  withDone('견적서 작성', ['견적서.xlsx 첨부', '합계 금액 확인', '유효기간 기재'])
  withDone('재무 검토', ['마진 15% 이상'])
  assert.deepEqual(parseDefinition(t.get('견적서 작성').definition_md, { fold: false }).front.done, ['견적서.xlsx 첨부', '합계 금액 확인', '유효기간 기재'])
  await q(`insert into pro_role_assignments (tenant_id, proc_def_id, role, user_id) values ($1,'*','영업',$2)`, [TENANT, ha.id])
  await q(`insert into pro_local_devices (tenant_id, user_id, name, token_hash, caps, prefs) values ($1,$2,'정하윤 맥북',$3,$4,$5)`,
    [TENANT, ha.id, `se-${crypto.randomUUID()}`, { clis: { 'claude-code': { installed: true, loggedIn: true }, codex: { installed: true, loggedIn: true } } }, { enabled: true }])
})

test('SE-01 시뮬레이션은 행을 늘리지 않고 그래프에도 쓰지 않는다 — 금액에 따라 길이 갈린다', async () => {
  const c0 = await counts(), w0 = G.writes(TENANT)
  const big = await call(ha, 'POST', path('simulate'), { amount: 12_000_000 })
  assert.equal(big.status, 200, JSON.stringify(big.body))
  assert.deepEqual(big.body.steps.map((s) => s.task), ['요청 접수', '자료 조사', '견적서 작성', '재무 검토', '대표 승인', '고객 회신'])
  const small = await call(ha, 'POST', path('simulate'), { amount: '5,000,000원' })
  assert.deepEqual(small.body.steps.map((s) => s.task), ['요청 접수', '자료 조사', '견적서 작성', '대표 승인', '고객 회신'])
  assert.equal(small.body.amount, 5_000_000)
  const q1 = at(big.body, '견적서 작성')
  assert.deepEqual([q1.kind, q1.agent, q1.person?.name, q1.person?.from], ['draft', 'onto', '정하윤', 'settings'], 'Classic 의 초안 모드 · 설정의 영업 담당자')
  // (체크포인트 하나: Classic's checkpoints, then the old done — read folded, nothing migrated)
  assert.deepEqual(q1.checkpoints, ['단가는 지난 견적과 비교', '납기 기재', '견적서.xlsx 첨부', '합계 금액 확인', '유효기간 기재'])
  assert.deepEqual([q1.checklist, q1.done], [undefined, undefined])
  assert.deepEqual(at(big.body, '재무 검토').checkpoints, ['마진 15% 이상'])
  assert.equal(at(big.body, '자료 조사').kind, 'agent')
  assert.equal(big.body.mode, 'hitl', '제안 단계의 프로세스')
  assert.equal(at(big.body, '대표 승인').stop, 'ask')
  const kinds = big.body.warnings.map((w) => `${w.kind}:${w.at}`)
  assert.ok(kinds.includes('no_person:대표'), kinds.join(' / '))
  assert.ok(kinds.includes('no_checkpoints:고객 회신'))
  assert.ok(!kinds.includes('no_checkpoints:견적서 작성'))
  assert.ok(!kinds.includes('no_checkpoints:재무 검토'), 'done 만 있던 옛 정의도 체크포인트가 있다')
  assert.equal(big.body.summary.steps, 6)
  // who starts it: the role nobody holds goes to them, as when a case starts
  const started = await call(ha, 'POST', path('simulate'), { amount: 12_000_000, starter: mun.id, mode: 'adopted' })
  assert.deepEqual(at(started.body, '대표 승인').person, { id: mun.id, name: '문태경', from: 'starter' })
  assert.ok(!started.body.warnings.some((w) => w.kind === 'no_person' && w.at === '대표'))
  assert.equal(started.body.mode, 'hotl')
  assert.equal(at(started.body, '대표 승인').stop, undefined)
  const chosen = await call(ha, 'POST', path('simulate'), { amount: 12_000_000, choices: { '대표 승인': '끝' } })
  assert.equal(chosen.body.steps.at(-1).task, '대표 승인')
  assert.deepEqual(await counts(), c0, '시뮬레이션 뒤 어떤 행도 늘지 않음')
  assert.equal(G.writes(TENANT), w0, '그래프에도 쓰지 않음')
})

test('SE-02 BPMN 보기는 proc_def · form_def 를 늘리지 않는다 — 레인 · 일 ↔ 요소 id', async () => {
  const c0 = await counts(), w0 = G.writes(TENANT)
  const r = await call(ha, 'GET', path('bpmn'))
  assert.equal(r.status, 200, JSON.stringify(r.body))
  assert.equal(r.body.entry, '요청 접수')
  assert.match(r.body.xml, /<bpmn:definitions /)
  assert.ok(!/"0":"\{"/.test(r.body.xml), '길의 properties 가 글자로 펼쳐지지 않음')
  assert.equal((r.body.xml.match(/name="요청 접수"/g) || []).length, 1, '스냅샷의 요청 접수는 그림에 없음')
  assert.match(r.body.xml, /name="영업 · 정하윤"/)
  assert.deepEqual(r.body.tasks.map((t) => t.key), ['요청 접수', '자료 조사', '견적서 작성', '재무 검토', '대표 승인', '고객 회신'])
  for (const t of r.body.tasks) { assert.equal(t.elementId, actId(t.key)); assert.match(r.body.xml, new RegExp(`id="${t.elementId}"`)) }
  const lane = (role) => r.body.lanes.find((l) => l.role === role)
  assert.deepEqual(lane('영업').people.map((p) => p.name), ['정하윤'])
  assert.equal(lane('대표').warn, 'no_person')
  assert.ok(r.body.lanes.every((l) => typeof l.folders === 'number'))
  const again = await call(ha, 'GET', `${path('bpmn')}?entry=${encodeURIComponent('견적서 작성')}`)
  assert.equal(again.body.entry, '견적서 작성')
  assert.ok(!again.body.tasks.some((t) => t.key === '요청 접수'))
  const c1 = await counts()
  assert.deepEqual(c1, c0, 'proc_def · form_def · 다른 행 그대로')
  assert.equal(G.writes(TENANT), w0, '스냅샷 노드도 만들지 않음')
  // (contractOf keeps the company's business agent user — one row the first time, none after: run.js agentId)
  assert.ok(Number((await q(`select count(*) n from users where tenant_id=$1 and is_agent`, [TENANT]))[0].n) <= 1)
})

test('SE-03 레인(트랙 A 꼴의 대역): AI 초안 먼저 · 우선순위 · 컴퓨터 꺼짐 · 없는 폴더', async () => {
  const gone = crypto.randomUUID()
  const frozen = { at: new Date().toISOString(), processFolders: [{ folderId: gone, label: '회사 규정' }], roles: {
    영업: { mode: 'draft', agents: ['local:claude-code', 'local:codex', 'onto'], waitMinutes: null, folders: [], from: 'process' },
    재무: { mode: 'complete', agents: ['onto'], waitMinutes: null, folders: [], from: 'process' } } }
  const deps = { freezeLanes: async () => frozen, laneFor: (f, role) => ({ ...(f?.roles?.[role] || { mode: 'person', agents: [], waitMinutes: null, folders: [], from: null }) }), stepPlan: planFallback, pickAgent: pickFallback }
  const me = { id: boss.id, email: boss.email }
  const c0 = await counts()
  const on = await withTenant(TENANT, () => simulateProcess(me, KEY, { amount: 12_000_000, typical: false }, deps))
  assert.equal(on.limited, false)
  const q1 = at(on, '견적서 작성')
  assert.deepEqual([q1.kind, q1.agent, q1.tried], ['draft', 'local:claude-code', []], '정하윤의 맥북에서 Claude Code')
  assert.deepEqual([at(on, '재무 검토').kind, at(on, '재무 검토').agent], ['agent', 'onto'])
  assert.ok(!on.warnings.some((w) => w.kind === 'no_person' && w.at === '재무'), '업무 에이전트가 끝까지 하는 레인은 사람이 없어도 됨')
  assert.ok(on.warnings.some((w) => w.kind === 'folder_unreadable' && w.at === gone), '없어진 템플릿 폴더')
  assert.equal(q1.folders[0].readable, false)
  const off = await withTenant(TENANT, () => simulateProcess(me, KEY, { amount: 12_000_000, offline: [ha.id], typical: false }, deps))
  assert.deepEqual([at(off, '견적서 작성').agent, at(off, '견적서 작성').tried.map((x) => x.why)], ['onto', ['no_device', 'no_device']])
  // 정하윤 (not an administrator): the same walk and agents, without the people's own facts (tried · readable · folder warnings)
  const mine = await withTenant(TENANT, () => simulateProcess({ id: ha.id, email: ha.email }, KEY, { amount: 12_000_000, offline: [ha.id], typical: false }, deps))
  assert.equal(mine.limited, true)
  assert.deepEqual(mine.steps.map((x) => [x.task, x.kind, x.agent, x.stop || null]), off.steps.map((x) => [x.task, x.kind, x.agent, x.stop || null]))
  assert.deepEqual(at(mine, '견적서 작성').tried, [])
  assert.ok(at(mine, '견적서 작성').folders.every((f) => !('readable' in f)))
  assert.ok(!mine.warnings.some((w) => w.kind === 'folder_unreadable'))
  // over HTTP too (routes/ontologyFormal.js passes the person)
  const http = await call(ha, 'POST', path('simulate'), { amount: 12_000_000, offline: [ha.id] })
  assert.equal(http.body.limited, true)
  assert.ok(http.body.steps.every((x) => !x.tried.length))
  assert.equal((await call(boss, 'POST', path('simulate'), { amount: 12_000_000 })).body.limited, false)
  assert.deepEqual(await counts(), c0)
})

test('SE-04 없는 프로세스 · 없는 시작 일 · 관리자가 아니어도', async () => {
  assert.equal((await call(ha, 'POST', '/ontology/processes/said%3Anope/simulate', {})).status, 404)
  assert.equal((await call(ha, 'GET', '/ontology/processes/said%3Anope/bpmn')).status, 404)
  assert.equal((await call(ha, 'POST', path('simulate'), { start: '없는 일' })).status, 400)
  assert.equal((await call(ha, 'GET', `${path('bpmn')}?entry=${encodeURIComponent('없는 일')}`)).status, 400)
  const fromMid = await call(mun, 'POST', path('simulate'), { start: '대표 승인' })
  assert.deepEqual(fromMid.body.steps.map((s) => s.task), ['대표 승인', '고객 회신'])
})

let goLanes = null
test('SE-05 단계 설정의 응답 · 레인 목록: 실제로 도는 꼴(effectiveMode)', async () => {
  const express = (await import('express')).default
  const { ontologyLaneRoutes } = await import('../routes/ontologyLanes.js')
  const app = express()
  app.use(express.json())
  app.use('/api', ontologyLaneRoutes((req, res, next) => {
    const me = users.find((x) => x.id === req.headers['x-test-user'])
    if (!me) return res.status(401).json({ error: 'unauthorized' })
    req.user = { id: me.id, email: me.email, name: me.name }
    withTenant(TENANT, next)
  }))
  const srv = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
  closers.push(() => srv.close())
  const lb = `http://127.0.0.1:${srv.address().port}/api`
  const go = async (u, method, p, body) => { const r = await fetch(`${lb}${p}`, { method, headers: { 'x-test-user': u.id, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined }); return { status: r.status, body: await r.json().catch(() => null) } }
  goLanes = go
  // a folders-only lane on 영업 (mode left empty): 견적서 작성 stays a draft (Classic's draft mode — the definition decides)
  // (a folder row only — no repository is made: the lane checks the row and that 김도현 may read it)
  const [F] = await q(`insert into pro_folders (tenant_id, slug, name, kind, repo_path) values ($1,$2,'견적 템플릿','managed','/nonexistent/se-05') returning id::text as id`, [TENANT, `se-${crypto.randomBytes(3).toString('hex')}`])
  await q(`insert into pro_folder_members (folder_id, principal_type, principal_id, role) values ($1,'user',$2,'owner')`, [F.id, boss.id])
  {
    const put = await go(boss, 'PUT', path('lanes'), { role: '영업', scope: 'process', folders: [{ folderId: F.id }] })
    assert.equal(put.status, 200, JSON.stringify(put.body))
    const sales = put.body.lanes.find((l) => l.role === '영업')
    assert.equal(sales.mode, null)
    assert.ok(['draft', 'mixed'].includes(sales.effectiveMode), sales.effectiveMode)
    assert.ok(sales.steps.some((x) => x.task === '견적서 작성' && x.effectiveMode === 'draft'), JSON.stringify(sales.steps))
  }
  // (체크포인트 하나) an older screen still sends done beside checkpoints: folded into checkpoints, the definition keeps no done
  const legacy = await go(boss, 'PUT', `/ontology/tasks/${encodeURIComponent('견적서 작성')}/settings`, { checkpoints: ['단가는 지난 견적과 비교'], done: ['견적서.xlsx 첨부', '단가는 지난 견적과 비교'] })
  assert.equal(legacy.status, 200, JSON.stringify(legacy.body))
  assert.deepEqual(legacy.body.parsed.checkpoints, ['단가는 지난 견적과 비교', '견적서.xlsx 첨부'])
  assert.doesNotMatch(legacy.body.definition, /^done:/m)
  assert.match(legacy.body.definition, /지난 견적 단가를 먼저 확인한다/, '본문은 그대로')
  const r = await go(boss, 'PUT', `/ontology/tasks/${encodeURIComponent('견적서 작성')}/settings?proc=${encodeURIComponent(KEY)}`, { checkpoints: ['단가는 지난 견적과 비교', '납기 기재'] })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  assert.deepEqual(r.body.parsed.checkpoints, ['단가는 지난 견적과 비교', '납기 기재'])
  assert.equal(r.body.task.key, '견적서 작성')
  assert.deepEqual([r.body.effective.proc, r.body.effective.task, r.body.effective.role, r.body.effective.effectiveMode], [KEY, '견적서 작성', '영업', 'draft'])
  // 「이 일만」: the step's own say — effective follows at once (the moved Classic process keeps its own say on who does it, draft: refine.js
  // set_runner wins over the definition's runner, as the engines read it)
  const own = await go(boss, 'PUT', `/ontology/tasks/${encodeURIComponent('견적서 작성')}/settings`, { lane: 'own', runner: 'agent', proc: KEY })
  assert.equal(own.body.effective.from, 'task')
  assert.deepEqual(own.body.effective, await withTenant(TENANT, () => (import('../lib/ontology/lanes.js')).then((LN) => LN.effectiveFor(KEY, '견적서 작성'))))
  // without proc: the definition only (as before)
  const plain = await go(boss, 'PUT', `/ontology/tasks/${encodeURIComponent('견적서 작성')}/settings`, { lane: 'follow', runner: 'draft' })
  assert.equal(plain.body.effective, undefined)
  // not an administrator: 403, in English when asked
  const en = await fetch(`${lb}/ontology/tasks/${encodeURIComponent('견적서 작성')}/settings`, { method: 'PUT', headers: { 'x-test-user': ha.id, 'content-type': 'application/json' }, body: JSON.stringify({ done: ['x'] }) })
  assert.equal(en.status, 403)
  await q(`delete from pro_folder_members where folder_id=$1`, [F.id]).then(() => q(`delete from pro_folders where id=$1`, [F.id])).catch(() => {})
})

// R14(design §4.8): 옛 정의는 읽을 때 합친 목록이고, 합치는 작업(작업 행 하나)이 그래프의 정의를 checkpoints 하나로 다시 쓴다 — 두 번 돌려도
// 같고, 그 사이 사람이 저장한 정의는 덮지 않으며, 다른 회사의 그래프는 건드리지 않는다. 그래프의 Task.done 속성은 지우지 않는다. SQL 없음.
test('SE-06 옛 일 정의 합치기: done 이 남은 정의를 checkpoints 하나로 — 작업 행 하나, 다시 돌려도 같다', async () => {
  const t = G.graph(TENANT).nodes.Task
  const raw = (k) => t.get(k).definition_md
  // 재무 검토 still has the old done (the 준비 step); 대표 승인 gets one now (done only, no checkpoints), 고객 회신 an old one with the same text twice
  t.get('대표 승인').definition_md = OLD_DONE('---\nname: 대표 승인\nkind: task\nrole: 대표\n---\n\n## 하는 일\n1. 승인한다\n', ['승인 또는 반려'])
  t.get('고객 회신').definition_md = OLD_DONE('---\nname: 고객 회신\nkind: task\ncheckpoints:\n  - 견적서 첨부\n---\n', ['견적서 첨부', '회신 메일 발송'])
  t.get('재무 검토').done = '["마진 15% 이상"]' // (the graph property an earlier Lite also wrote — left as it is)
  // another company's graph with an old definition: not this company's job
  const OTHER = `${TENANT}-other`
  G.seed(OTHER, { tasks: [{ key: '딴 회사 일', definition_md: OLD_DONE('---\nname: 딴 회사 일\nkind: task\n---\n', ['x']) }] })
  const otherBefore = G.snapshot(OTHER)
  // before the job: read folded already (GET /ontology/tasks/:key — getTask)
  const before = await withTenant(TENANT, () => getTask('대표 승인'))
  assert.deepEqual(before.parsed.checkpoints, ['승인 또는 반려'])
  assert.match(before.definition, /^done:/m, '읽기만 해서는 그래프를 바꾸지 않는다')
  const w0 = G.writes(TENANT)
  const j0 = Number((await q(`select count(*) n from pro_onto_jobs where tenant_id=$1 and kind='fold_checkpoints'`, [TENANT]))[0].n)
  const r = await withTenant(TENANT, () => foldJob())
  assert.ok(r.job, JSON.stringify(r))
  assert.deepEqual([r.folded, r.raced, r.over], [3, 0, []], JSON.stringify(r))
  assert.equal(G.writes(TENANT) - w0, 3, '합칠 정의마다 한 번씩만 쓴다')
  for (const [k, want] of [['재무 검토', ['마진 15% 이상']], ['대표 승인', ['승인 또는 반려']], ['고객 회신', ['견적서 첨부', '회신 메일 발송']]]) {
    assert.doesNotMatch(raw(k), /^done:/m, k)
    assert.deepEqual(parseDefinition(raw(k), { fold: false }).front.checkpoints, want, k)
    assert.deepEqual(JSON.parse(t.get(k).checkpoints), want, `${k}: Task.checkpoints 도 같은 목록`)
  }
  assert.match(raw('대표 승인'), /## 하는 일\n1\. 승인한다/, '본문은 그대로')
  assert.equal(t.get('재무 검토').done, '["마진 15% 이상"]', 'Task.done 속성은 지우지 않는다')
  const [job] = await q(`select status, total, done, found, detail from pro_onto_jobs where id=$1`, [r.job])
  assert.deepEqual([job.status, job.done, job.found], ['done', 3, 0])
  assert.equal(Number((await q(`select count(*) n from pro_onto_jobs where tenant_id=$1 and kind='fold_checkpoints'`, [TENANT]))[0].n), j0 + 1, '작업 행 하나')
  assert.equal(G.snapshot(OTHER), otherBefore, '다른 회사의 그래프는 그대로')
  // the same again: the company's done row — not read again; forced: nothing left to fold, nothing written
  assert.deepEqual(await withTenant(TENANT, () => foldJob()), { skipped: 'done' })
  const snap = G.snapshot(TENANT), w1 = G.writes(TENANT)
  const again = await withTenant(TENANT, () => foldJob({ force: true }))
  assert.equal(again.folded, 0)
  assert.equal(G.writes(TENANT), w1)
  assert.equal(G.snapshot(TENANT), snap, '두 번 돌려도 같다')
  // a person's save between the job's read and its write wins: the write is conditional on the text read (taskdef.js foldOne)
  const read = OLD_DONE(raw('대표 승인'), ['승인 사유 기록'])
  t.get('대표 승인').definition_md = read
  t.get('대표 승인').definition_md = '---\nname: 대표 승인\nkind: task\ncheckpoints:\n  - 사람이 고친 것\n---\n' // (the person's save, after the read)
  const w2 = G.writes(TENANT)
  assert.deepEqual(await withTenant(TENANT, () => foldOne({ key: '대표 승인', md: read })), { state: 'raced', n: 2 })
  assert.equal(G.writes(TENANT), w2, '덮지 않는다')
  assert.deepEqual(parseDefinition(raw('대표 승인'), { fold: false }).front.checkpoints, ['사람이 고친 것'], '사람이 저장한 정의는 그대로')
  // over HTTP: an administrator only
  assert.equal((await goLanes(ha, 'POST', '/ontology/checkpoints/fold')).status, 403)
  const http = await goLanes(boss, 'POST', '/ontology/checkpoints/fold')
  assert.equal(http.status, 200, JSON.stringify(http.body))
  assert.equal(http.body.folded, 0)
  await (await import('../lib/ontology/store.js')).dropGraph(OTHER)
})
