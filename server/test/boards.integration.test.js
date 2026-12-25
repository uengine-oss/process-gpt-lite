// 프로세스 보드 — 실제 DB 위의 서버 동작(change process-kanban-sales-example, server/lib/boards/service.js, design.md).
// 보드는 등록된 프로세스 정의(「영업 관리(가상)」 — server/scripts/salesBoardDemo.mjs)의 인스턴스를 엔진이 남긴 그대로 보여 준다. 할 일 제출은
// 엔진의 것(lib/engine.js submitTodo)이라 여기서는 그 호출만 대역으로 받는다(엔진이 없는 개발 DB — 시험의 대역이지 앱의 판단이 아니다).
//   PB-I-01 보드 목록: 정의마다 진행 중 · 내 차례 건수
//   PB-I-02 보드: 열 = 정의의 단계 + 완료, 카드 = 인스턴스, 병렬 건은 두 열, 머문 시간, 병목(계약 승인 4건), 신청 양식, 단계의 고르기
//   PB-I-03 보이는 건: 관리자 모두 · 참여하지 않은 팀원은 없음(인스턴스 화면과 같은 규칙)
//   PB-I-04 거르기: 단계 · 상태 · 담당 · 찾는 말
//   PB-I-05 일괄 처리: 내 할 일만 엔진의 제출로 건마다, 고르기는 양식의 보기만, 다른 단계 · 남의 할 일 · 에이전트가 끝내는 단계 · 이미 처리된 건은
//           그 건만 거절, 하나가 실패해도 나머지는 감(「내 할 일」은 인스턴스 화면의 isMyStep, 고르기는 Home 카드의 choicesOf)
//   PB-I-06 지도의 프로세스 → 그 정의(Classic 에서 옮긴 연결) · 없으면 null · 지도가 만든 스냅샷 정의(onto_…)는 보드가 아님 · 지도가 잡아 둔 단계는
//           아무의 차례도 아님
//   PB-I-07 회사 경계: 다른 회사에서는 이 정의도 그 건도 없다
// 데이터베이스가 없으면 건너뜀. 시험 회사 pb-it-<무작위>, 사람 · 회사는 지어낸 것. 끝나면 지움.
//   cd server && NODE_PATH=<word-extractor 가 든 node_modules> node --test --test-concurrency=1 test/boards.integration.test.js
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = `pb-it-${crypto.randomBytes(3).toString('hex')}`
const OTHER = `${TENANT}-x`
Object.assign(process.env, { PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: `pb-other.localhost=${OTHER}`, PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '0', PRO_ONTOLOGY_BOLT_URL: '' })

const { q, pool } = await import('../lib/supa.js')
const { withTenant } = await import('../lib/tenant.js')
const { withLang } = await import('../lib/lang.js')
const B = await import('../lib/boards/service.js')
const S = await import('../scripts/salesBoardDemo.mjs')
const up = await q('select 1').then(() => true, () => false)
const skip = up ? false : 'no database'

const person = (name) => ({ id: crypto.randomUUID(), email: `pb-${crypto.randomBytes(3).toString('hex')}@example.test`, name })
const ADMIN = person('권태오'), SALES = person('윤가람'), PRE = person('도윤서'), SEC = person('문태오'), LEAD = person('정하윤'), MATE = person('한지우'), OUT = person('바깥사람')
const T = (fn) => withTenant(TENANT, () => withLang('ko', fn))
const code = async (p, c) => { try { await p; assert.fail(`expected ${c}`) } catch (e) { assert.equal(e.code, c, e.message); return e } }
let INST

before(async () => {
  if (!up) return
  for (const t of [TENANT, OTHER]) await q(`insert into tenants (id) values ($1) on conflict (id) do nothing`, [t])
  for (const [u, admin] of [[ADMIN, true], [SALES, false], [PRE, false], [SEC, false], [LEAD, false], [MATE, false]]) {
    await q(`insert into users (id, email, username, tenant_id, is_admin) values ($1,$2,$3,$4,$5)`, [u.id, u.email, u.name, TENANT, admin])
    await q(`insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing`, [TENANT, u.id])
  }
  await q(`insert into users (id, email, username, tenant_id, is_admin) values ($1,$2,$3,$4,true)`, [OUT.id, OUT.email, OUT.name, OTHER])
  await withTenant(TENANT, async () => {
    await S.seedSalesDefinition(q, TENANT)
    INST = await S.seedSalesInstances(q, TENANT, { sales: SALES.id, presales: PRE.id, security: SEC.id, lead: LEAD.id })
  })
})
after(async () => {
  if (up) {
    await S.removeSales(q, TENANT).catch(() => {})
    for (const t of [TENANT, OTHER]) {
      for (const sql of ['delete from pro_def_links where tenant_id=$1', 'delete from notifications where tenant_id=$1', 'delete from pro_team_members where tenant_id=$1', 'delete from users where tenant_id=$1', 'delete from tenants where id=$1']) await q(sql, [t]).catch(() => {})
    }
    await pool.end().catch(() => {})
  }
})
const byName = (cards, part) => cards.find((c) => c.title.includes(part))

test('PB-I-01 보드 목록 — 정의마다 진행 중 · 내 차례', { skip }, async () => {
  await T(async () => {
    const a = (await B.listBoards(ADMIN)).boards.find((b) => b.id === S.PID)
    assert.deepEqual([a.name, a.open, a.mine], ['영업 관리(가상)', 9, 0])
    const l = (await B.listBoards(LEAD)).boards.find((b) => b.id === S.PID)
    assert.equal(l.mine, 4)
  })
})

test('PB-I-02 보드 — 열 · 카드 · 병렬 · 머문 시간 · 병목 · 신청 양식 · 고르기', { skip }, async () => {
  await T(async () => {
    const d = await B.getBoard(ADMIN, S.PID)
    assert.deepEqual(d.columns.map((c) => c.name), ['리드 접수', '상담 · 요구 파악', '제안 · 데모', '보안 검토', '견적', '계약 승인', '계약 체결', '완료'])
    assert.equal(d.total, 10)
    const daon = byName(d.cards, '다온물류')
    assert.deepEqual([daon.stages, daon.primary], [['a_demo', 'a_security'], 'a_demo'])
    assert.deepEqual(daon.owners.sort(), [PRE.id, SEC.id].sort())
    assert.deepEqual(byName(d.cards, '라온식품').stages, ['a_security'])
    assert.equal(byName(d.cards, '별빛제조').closed, true)
    assert.equal(d.bottleneck, 'a_approve')
    assert.equal(d.stats.a_approve.count, 4)
    assert.ok(Math.abs(d.stats.a_approve.maxMs - 74 * 3600e3) < 120e3, String(d.stats.a_approve.maxMs))
    assert.equal(d.stats.a_security.count, 2)
    assert.deepEqual(d.startForm.fields.map((f) => f.key), ['company', 'contact', 'product', 'size', 'need'])
    assert.deepEqual(d.columns.find((c) => c.key === 'a_approve').choice.options.map((o) => o.key), ['승인', '반려'])
    assert.equal(d.columns.find((c) => c.key === 'a_discovery').choice, undefined)
    // the admin holds no work item: nothing is theirs to hand in
    assert.ok(d.cards.every((c) => !Object.keys(c.mine).length))
    // the sales lead: the four approvals are theirs
    const l = await B.getBoard(LEAD, S.PID)
    assert.equal(l.cards.filter((c) => c.mine.a_approve).length, 4)
  })
})

test('PB-I-03 보이는 건 — 인스턴스 화면과 같은 규칙', { skip }, async () => {
  await T(async () => {
    assert.equal((await B.getBoard(MATE, S.PID)).cards.length, 0)
    assert.equal((await B.listBoards(MATE)).boards.find((b) => b.id === S.PID).open, 0)
    // taking part in one instance: that one
    await q(`update bpm_proc_inst set participants = array_append(participants, $2) where proc_inst_id=$1`, [INST[0].inst, MATE.id])
    assert.deepEqual((await B.getBoard(MATE, S.PID)).cards.map((c) => c.id), [INST[0].inst])
  })
})

test('PB-I-04 거르기 — 단계 · 상태 · 담당 · 찾는 말', { skip }, async () => {
  await T(async () => {
    const t = async (f) => (await B.getBoard(ADMIN, S.PID, f)).cards.map((c) => c.title.split('(')[0]).sort()
    assert.deepEqual(await t({ stage: 'a_security' }), ['다온물류', '라온식품'])
    assert.deepEqual(await t({ status: 'closed' }), ['별빛제조'])
    assert.deepEqual(await t({ owner: PRE.id }), ['다온물류'])
    assert.deepEqual(await t({ q: '라온' }), ['라온식품'])
    assert.equal((await B.getBoard(ADMIN, S.PID, { q: '라온' })).total, 10)
  })
})

test('PB-I-05 일괄 처리 — 엔진의 제출을 건마다', { skip }, async () => {
  await T(async () => {
    const calls = []
    const engine = { submitTodo: async ({ me, todoId, values }) => { calls.push({ me: me.id, todoId, values }); if (values.__fail) throw new Error('engine down'); return { ok: true } } }
    const l = await B.getBoard(LEAD, S.PID)
    const mine = l.cards.filter((c) => c.mine.a_approve).map((c) => c.mine.a_approve)
    const quote = (await q(`select id::text as id from todolist where proc_def_id=$1 and activity_id='a_quote' and status='IN_PROGRESS' and tenant_id=$2`, [S.PID, TENANT]))[0].id
    await code(B.batch(LEAD, S.PID, { activity: 'a_discovery', todos: mine, choice: '승인' }, { engine }), 'no_choice')
    await code(B.batch(LEAD, S.PID, { activity: 'a_approve', todos: mine, choice: '대충' }, { engine }), 'bad_choice')
    await code(B.batch(LEAD, S.PID, { activity: 'a_approve', todos: [], choice: '승인' }, { engine }), 'empty')
    const r = await B.batch(LEAD, S.PID, { activity: 'a_approve', todos: [mine[0], mine[1], quote], choice: '승인' }, { engine })
    assert.deepEqual(r.results.map((x) => [x.ok, x.code || null]), [[true, null], [true, null], [false, 'not_here']])
    assert.deepEqual(calls.map((c) => [c.me, c.todoId, c.values.decision]), [[LEAD.id, mine[0], '승인'], [LEAD.id, mine[1], '승인']])
    // someone else's work items: refused one by one, nothing handed in
    const before = calls.length
    const s = await B.batch(SALES, S.PID, { activity: 'a_approve', todos: [mine[2]], choice: '승인' }, { engine })
    assert.deepEqual(s.results.map((x) => x.code), ['not_yours'])
    assert.equal(calls.length, before)
    // one the engine refuses: that one fails, the others go on
    const flaky = { submitTodo: async (a) => { if (a.todoId === mine[2]) throw new Error('engine down'); calls.push(a); return { ok: true } } }
    const f = await B.batch(LEAD, S.PID, { activity: 'a_approve', todos: [mine[2], mine[3]], choice: '반려' }, { engine: flaky })
    assert.deepEqual(f.results.map((x) => x.ok), [false, true])
    assert.match(f.results[0].error, /제출하지 못했어요/)
    // an agent's step that finishes itself is not the person's (the instance page's own rule, lib/processes.js isMyStep): not 「내 차례」,
    // not counted, refused in a batch
    const [was] = await q(`select agent_orch, agent_mode::text as agent_mode from todolist where id::text=$1`, [mine[0]])
    await q(`update todolist set agent_orch='crewai-action', agent_mode='COMPLETE' where id::text=$1`, [mine[0]])
    assert.equal((await B.getBoard(LEAD, S.PID)).cards.filter((c) => c.mine.a_approve).length, 3)
    assert.equal((await B.listBoards(LEAD)).boards.find((b) => b.id === S.PID).mine, 3)
    assert.deepEqual((await B.batch(LEAD, S.PID, { activity: 'a_approve', todos: [mine[0]], choice: '승인' }, { engine })).results.map((x) => x.code), ['not_yours'])
    await q(`update todolist set agent_orch=$2, agent_mode=$3::agent_mode where id::text=$1`, [mine[0], was.agent_orch, was.agent_mode])
    // handed in already (pressed twice, or someone else was first): that one is refused, nothing handed in again
    const n = calls.length
    await q(`update todolist set status='DONE' where id::text=$1`, [mine[1]])
    assert.deepEqual((await B.batch(LEAD, S.PID, { activity: 'a_approve', todos: [mine[1]], choice: '승인' }, { engine })).results.map((x) => x.code), ['not_yours'])
    assert.equal(calls.length, n)
  })
})

test('PB-I-06 지도의 프로세스 → 옮겨 온 정의 · 지도가 만든 스냅샷은 보드가 아님 · 지도가 잡아 둔 단계', { skip }, async () => {
  await T(async () => {
    const ok = await q(`insert into pro_def_links (tenant_id, proc_def_id, proc_key, def_hash) values ($1,$2,'said:sales','x') returning id`, [TENANT, S.PID]).then(() => true, () => false)
    // (the map process's board links to it — lib/boards/mapBoard.js, change process-board-map-bpmn D3)
    if (ok) assert.equal((await B.linkedDefOf('said:sales'))?.id, S.PID)
    assert.equal(await B.linkedDefOf('said:nothing'), null)
    // a snapshot the map made for a case it runs (onto_…): not on the boards, no board of its own — its cases are the map's
    const snap = `onto_${crypto.randomBytes(6).toString('hex')}`
    await q(`insert into proc_def (id, name, definition, tenant_id) values ($1,'영업 관리(가상)',$2,$3)`, [snap, { activities: [{ id: 'a', name: '리드 접수', type: 'userTask' }] }, TENANT])
    try {
      assert.equal((await B.listBoards(ADMIN)).boards.some((b) => b.id === snap), false)
      await code(B.getBoard(ADMIN, snap), 'not_found')
      await code(B.batch(ADMIN, snap, { activity: 'a', todos: [crypto.randomUUID()], choice: '승인' }), 'not_found')
    } finally { await q('delete from proc_def where id=$1 and tenant_id=$2', [snap, TENANT]) }
    // a step a case of the map holds until its owner's 「진행」 (runmode heldTodos) is no one's yet: not 「내 차례」, refused in a batch
    const l = await B.getBoard(LEAD, S.PID)
    const todo = l.cards.find((c) => c.mine.a_approve)?.mine.a_approve
    assert.ok(todo)
    const runmode = { heldTodos: async (ids) => new Set(ids.filter((x) => String(x) === todo)) }
    const h = await B.getBoard(LEAD, S.PID, {}, { runmode })
    assert.equal(h.cards.filter((c) => c.mine.a_approve).length, l.cards.filter((c) => c.mine.a_approve).length - 1)
    const engine = { submitTodo: async () => assert.fail('a held step was handed in') }
    assert.deepEqual((await B.batch(LEAD, S.PID, { activity: 'a_approve', todos: [todo], choice: '승인' }, { engine, runmode })).results.map((x) => x.code), ['not_yours'])
  })
})

test('PB-I-07 회사 경계', { skip }, async () => {
  await withTenant(OTHER, () => withLang('ko', async () => {
    await code(B.getBoard(OUT, S.PID), 'not_found')
    await code(B.batch(OUT, S.PID, { activity: 'a_approve', todos: [crypto.randomUUID()], choice: '승인' }), 'not_found')
    assert.equal((await B.listBoards(OUT)).boards.some((b) => b.id === S.PID), false)
  }))
})
