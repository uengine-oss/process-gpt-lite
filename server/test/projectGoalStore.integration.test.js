// 프로젝트 목표의 저장 — 실제 DB (change project-goals-alignment, data-model.md 3.1 · 3.2 · 3.5; lib/projectGoalStore.js · projectMethods.js · projectCalls.js).
// 모델은 가짜. 사람 · 회사는 지어낸 것이다(정하윤 · 윤가람 · 한서준, 가나정밀). 096 이 없는 DB 에서는 건너뛴다.
//   PGS-I-01 판정 기록 → 단계: 코드가 센 단계 = 뷰 pro_project_alpha_now, 확인 · 물리침 · 직접 체크 · 풀기 · 다시 볼 것을 거치며 매번 / 기록은 더하기만
//   PGS-I-02 초안: 목표는 state draft 로만, 화면의 목표가 아니고 아무것도 확인되지 않음 · 받아들이면 같은 행이 active · 치우면 dropped, 다시 찾지 않음
//   PGS-I-03 KPI: 값도 판정도 새 줄(of_id), 지금 = 가장 새 확인된 값, 제안 · 아니라고 함 · 직접 적음 · 비움, 방향, 목표값 없는 것
//   PGS-I-04 두 서버: 채우기는 하나만(DB 의 표시), 죽은 서버의 표시는 시간이 지나면 풀림 · 상한은 두 프로세스가 함께 셈 → 429 limit · retryAfter
//   PGS-I-05 상한: 바깥은 사람별 · 회사별, 하루 지난 줄은 지움, 세지 못하면 바깥에 아무것도 가지 않음
//   PGS-I-06 정의 심기: 몇 번을 · 동시에 해도 한 판, 회사가 고친 표는 그 회사의 새 판, 진행 중인 프로젝트는 제 판의 이름 그대로
//   PGS-I-07 이해관계자: 모델이 적은 이름은 어디에도 남지 않음(찾은 초안 · 인터뷰 초안), 사람이 적은 것만 · 핵심 1인과 그의 줄(parent) · 고침 · 뺌(removed_at) · 되돌리면 같은 행
//   PGS-I-08 메시지를 지우면 근거와 인용이 함께 사라짐 — 바뀐 기록에도 없음, 확인한 체크는 그대로이고 gone, 기다리던 제안은 없던 것
//   PGS-I-09 회사: 행이 없는 옛 프로젝트는 열어도 쓰지 않고 주인의 턴 뒤에 초안을 찾는다, 다른 회사의 것은 404 이고 아무것도 채우지 않음
//   PGS-I-10 되돌리기: 목표 고치기 · 줄의 체크를 뺀 것이 같은 행으로 돌아옴, 처음 정한 것은 맨 위일 때만 · 되돌린 것을 또 되돌리지 않음
//   PGS-I-11 마일스톤: 행의 id 로도 옛 8자 id 로도 같은 행 · 모르는 것은 버림 · 이 프로젝트의 것이 아닌 id 는 새 행이 됨
//   PGS-I-12 써 본 스킬: 회사 스킬만 이름으로, 가져온 폴더는 GitHub 출처가 있을 때만, 같은 것은 한 줄 · 줄에 보임 · 적지 못하면 서버 기록에 경고
//   PGS-I-13 더하기만: DB 가 판정 · 측정값의 고치기 · 지우기를 막고, 근거 · 프로젝트를 지우는 것은 지나간다
//   PGS-I-14 지표를 빼면 removed_at, 되돌리면 같은 행과 그 값들 · 새로 적은 지표는 새 행
//   PGS-I-15 확신은 판정 기록에만 있고 화면에 내보내지 않음 · 옮기기 전의 변경은 409 moved_change
//   PGS-U-01 코드: 판정 · 측정값을 고치거나 지우는 문장도, 목표 · 지표 · 체크 · 이해관계자를 지우는 문장도 없음, 목표를 메시지 행에 쓰는 곳이 없음
// Run: cd server && node --test --test-concurrency=1 --experimental-test-module-mocks --test-timeout=180000 test/projectGoalStore.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'

const ROOT = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-goalstore-'))
const rid = crypto.randomBytes(3).toString('hex'), TENANT = `goalstore-${rid}`, OTHER = `goalstore-other-${rid}`
delete process.env.PRO_TENANT_FROM_HEADER
delete process.env.PRO_GOALS_OUTSIDE
Object.assign(process.env, { PRO_BACKGROUND: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: `other.localhost=${OTHER}`, PRO_FOLDERS_ROOT: path.join(ROOT, 'folders'), PRO_ONTOLOGY_BOLT_URL: '', PRO_CONTEXT_ROUTER_URL: '',
  PRO_MEMENTO_URL: 'http://127.0.0.1:9', PRO_JUDGE_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9', PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off' })

const { q, pool } = await import('../lib/supa.js')
const { withTenant } = await import('../lib/tenant.js')
const PS = await import('../lib/projectStore.js')
const { partOf } = await import('./fixtures/goalsModel.mjs')
const PG = await import('../lib/projectGoals.js')
const J = await import('../lib/projectGoalJobs.js')
const { fakeAgent } = await import('../eval/goalsStart/fakeAgent.mjs')
const PGS = await import('../lib/projectGoalStore.js')
const PM = await import('../lib/projectMethods.js')
const PMS = await import('../lib/projectMilestones.js')
const PC = await import('../lib/projectCalls.js')
const SF = await import('../lib/skillFinder.js')
const [there] = await q(`select to_regclass('public.pro_projects') as t`).catch(() => [null])
const skip = !there ? 'no database' : !there.t && '096_project_goals is not applied here'
const R = skip ? null : (await PG.goalsSkill()).rules
const D = (n) => PMS.addDays(PMS.today(), n)

const people = []
after(async () => {
  await Promise.allSettled([...PG._test.filling.values()])
  SF.TEST.fetch = null; SF.TEST.lookup = null
  const ids = people.map((u) => u.id)
  await q('delete from pro_threads where user_id = any($1::uuid[])', [ids]).catch(() => {})
  await q('delete from pro_project_call_log where tenant_id = any($1)', [[TENANT, OTHER]]).catch(() => {})
  await q('delete from pro_methods where tenant_id = any($1)', [[TENANT, OTHER]]).catch(() => {})
  for (const t of ['pro_team_members', 'pro_folders', 'users']) await q(`delete from ${t} where tenant_id = any($1)`, [[TENANT, OTHER]]).catch(() => {})
  await q('delete from pro_profile where user_id = any($1::uuid[])', [ids]).catch(() => {})
  await q('delete from tenants where id = any($1)', [[TENANT, OTHER]]).catch(() => {})
  await pool.end()
  await fs.rm(ROOT, { recursive: true, force: true })
})
async function person(name) {
  const u = { id: crypto.randomUUID(), name }
  u.email = `gs-${u.id.slice(0, 8)}@lite.example`
  people.push(u)
  await (await import('../lib/tenant.js')).ensureTenantRow(TENANT).catch(() => {})
  await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)', [u.id, u.email, name, TENANT])
  await q('insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing', [u.id, name, u.email])
  await q('insert into pro_team_members(tenant_id,user_id,added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, u.id])
  return u
}
const said = (tid, text, role = 'user') => q(`insert into pro_messages(thread_id,role,kind,content) values ($1,$2,'text',$3) returning id`, [tid, role, { text }]).then((r) => r[0].id)
const project = async (u, title = '견적 자동화 시범') => (await PS.createProject({ userId: u.id, title })).id
const count = async (sql, p) => (await q(`select count(*)::int as n from ${sql}`, p))[0].n
// a model's draft: every wire, two checks a level
const drafted = (o = {}) => ({ goals: [{ title: '견적을 3일 안에 낸다', wire: 'result', milestone: 'k1', kpi: { name: '견적에 걸리는 날', unit: '일', base: 10, target: 3, now: 10 }, from: 'm1', quote: '견적에 10일이 걸려요' }],
  wires: Object.fromEntries(R.wires.map((w) => [w.key, { about: `${w.ko} 설명`, levels: w.levels.ko.map((_, i) => [`${w.ko} ${i + 1}-가`, `${w.ko} ${i + 1}-나`]) }])), custom: null,
  targets: [{ milestone: 'k1', levels: { opportunity: 1, team: 2 } }], evidence: [{ wire: 'opportunity', level: 1, check: 1, from: 'm1', quote: '견적에 10일이 걸려요', confidence: 0.9 }], ...o })
const CUSTOM = { title: '공장장의 만족', view: 'customer', about: '결정하는 분', levels: [{ name: '알고 있음', checks: ['공장장이 이야기를 들었어요'] }, { name: '써 봤음', checks: ['공장장이 써 봤어요'] }, { name: '만족함', checks: ['공장장이 좋다고 했어요'] }] }
// (a whole draft is given in the parts asked for; calls: those for its lines are not among them)
const model = (answer) => { const f = async (...a) => { const s = a[2]?.schema; if (!s?.name.startsWith('goals_wire_')) f.calls.push(a); return typeof answer === 'function' ? answer(...a) : answer.wires ? partOf(answer, s.name, s.schema) : answer }; f.calls = []; return f }
// 「목표 정하기」, whose work goes on behind: put in, waited for → its result
async function worked(userId, tid, body, call) {
  J._test.set({ call, agent: fakeAgent(call) })
  await J.enqueue(userId, tid, body)
  for (;;) { const { job } = await J.read(userId, tid); if (['done', 'failed'].includes(job.status)) { await J._test.idle(); return job.result } await new Promise((r) => setTimeout(r, 20)) }
}
// a project with a milestone and confirmed goals
async function goaled(u, o = {}) {
  const tid = await project(u), m1 = await said(tid, '지금은 견적에 10일이 걸려요. 3일 안에 내고 싶어요.')
  await PMS.addItem(u.id, tid, { title: '시범 보고', date: D(14) })
  const d = await worked(u.id, tid, { kind: 'draft', answers: [] }, model(drafted(o)))
  return { tid, m1, state: await PG.put(u.id, tid, { doc: d.draft, baseId: null }) }
}
const W = (s, key) => s.wires.find((w) => w.key === key)
const stored = (s) => ({ goals: s.goals, wires: s.wires, targets: s.targets })
// the code's levels against the view's, wire by wire
async function agree(uid, tid, when) {
  const s = await PG.readFor(uid, tid)
  const view = new Map((await q('select project_alpha_id as id, level, state_name from pro_project_alpha_now where project_id=$1', [tid])).map((r) => [r.id, [r.level, r.state_name || null]]))
  assert.deepEqual(s.wires.map((w) => [w.key, w.level, w.levelName]), s.wires.map((w) => [w.key, ...view.get(w.id)]), when)
  return s
}
// another process, with nothing of this one's memory
const other = (code, tenant = TENANT) => new Promise((ok, no) => execFile(process.execPath, ['--input-type=module', '-e', `const G = await import('./lib/projectGoals.js'); const { pool, q } = await import('./lib/supa.js'); const out = await (async () => { ${code} })(); console.log('OUT' + JSON.stringify(out)); await pool.end(); process.exit(0)`],
  { cwd: path.join(import.meta.dirname, '..'), env: { ...process.env, PRO_TENANT_ID: tenant } }, (e, so, se) => (e ? no(new Error(se)) : ok(JSON.parse(so.split('OUT')[1])))))
const refused = async (p) => { try { await p; return 'ok' } catch (e) { return [e.status, e.code] } }

test('PGS-I-01 판정 기록에서 읽은 단계 = 뷰, 기록은 더하기만', { skip }, async () => {
  const u = await person('정하윤')
  const { tid, m1 } = await goaled(u)
  let s = await agree(u.id, tid, '정한 뒤')
  const events = () => q('select e.id::text, e.kind, e.by_kind, e.evidence_id from pro_project_check_events e join pro_project_checkpoints c on c.id=e.checkpoint_id join pro_project_alpha_states s on s.id=c.project_alpha_state_id join pro_project_alphas a on a.id=s.project_alpha_id where a.project_id=$1 order by e.at, e.id', [tid])
  let before = await events()
  assert.deepEqual(before.map((e) => e.kind), ['proposed'], '초안의 근거는 제안이다')
  const [a, b] = W(s, 'opportunity').levels[0].checks
  // every hand the owner has, in turn: the record only grows and the two counts stay the same
  const steps = [['reject', a.id, 'rejected'], ['check', a.id, 'checked'], ['uncheck', a.id, 'unchecked'], ['check', b.id, 'checked'], ['check', a.id, 'checked']]
  for (const [action, id, kind] of steps) {
    await PG.checkAction(u.id, tid, id, action)
    s = await agree(u.id, tid, action)
    const now = await events()
    assert.deepEqual([now.slice(0, before.length), now.length, now.at(-1).kind, now.at(-1).by_kind], [before, before.length + 1, kind, 'person'], action)
    before = now
  }
  assert.equal(W(s, 'opportunity').level, 1)
  // the AI finds one of them no longer holds: only the owner's word lowers the level
  const m2 = await said(tid, '생각해 보니 그 기회는 아직 못 찾았어요')
  await PG.update({ user: u, threadId: tid, call: model((_, user) => ({ reopen: [{ id: user.split('\n').find((l) => l.includes('기회 1-가')).split(' ')[0], from: /\[(m\d+)/.exec(user.slice(user.indexOf('생각해 보니') - 80))[1], quote: '그 기회는 아직 못 찾았어요', confidence: 0.9 }] })) })
  s = await agree(u.id, tid, '다시 볼 것')
  const c = W(s, 'opportunity').levels[0].checks[0]
  assert.deepEqual([W(s, 'opportunity').level, c.state, c.reopen.evidence.messageId], [1, 'done', m2])
  await PG.checkAction(u.id, tid, a.id, 'confirm')
  s = await agree(u.id, tid, '다시 엶')
  assert.equal(W(s, 'opportunity').level, 0)
  assert.deepEqual((await events()).slice(-2).map((e) => e.kind), ['reopen_proposed', 'unchecked'])
  assert.notEqual(m1, m2)
  // what a page is told is never what was turned down
  assert.ok(!JSON.stringify(s).includes('rejected'))
})

test('PGS-I-02 초안은 목표가 아니다', { skip }, async () => {
  const u = await person('윤가람')
  const tid = await project(u)
  await said(tid, '지금은 견적에 10일이 걸려요. 3일 안에 나와야 해요.')
  const call = model({ found: true, ...drafted() })
  await PG.fill({ user: u, threadId: tid, call })
  const states = () => q('select state, count(*)::int as n from pro_project_goals where project_id=$1 group by 1 order by 1', [tid]).then((r) => Object.fromEntries(r.map((x) => [x.state, x.n])))
  assert.deepEqual(await states(), { draft: 1 })
  const s = await PG.readFor(u.id, tid)
  assert.deepEqual([s.empty, s.goals, s.draft.goals.length, s.next], [true, undefined, 1, undefined])
  assert.equal(await count(`pro_project_kpi_measures m join pro_project_kpis k on k.id=m.kpi_id join pro_project_goals g on g.id=k.goal_id where g.project_id=$1 and m.state='confirmed'`, [tid]), 0, '초안의 숫자도 확인된 값이 아니다')
  assert.equal(await count(`pro_project_alpha_now where project_id=$1 and level > 0`, [tid]), 0)
  assert.equal((await PG.fill({ user: u, threadId: tid, call })).doc.draft.goals.length, 1)
  assert.equal(call.calls.length, 1, '한 프로젝트는 한 번만 찾는다')
  // taken up: the same rows, now goals
  const [g] = await q('select id::text from pro_project_goals where project_id=$1', [tid])
  const p = await PG.put(u.id, tid, { doc: s.draft, baseId: null })
  assert.deepEqual([await states(), p.goals[0].id, p.goals[0].kpi.now, p.draft], [{ active: 1 }, g.id, 10, undefined])
  assert.equal(await count('pro_project_alphas where project_id=$1', [tid]), R.wires.length, '줄도 같은 행')
  // put away: dropped, and not looked for again
  const t2 = await project(u)
  await said(t2, '견적에 10일이 걸려요')
  await PG.fill({ user: u, threadId: t2, call })
  await PG.put(u.id, t2, { doc: { goals: [], wires: [], targets: {} } })
  assert.deepEqual([(await q('select state from pro_project_goals where project_id=$1', [t2])).map((x) => x.state), (await PG.readFor(u.id, t2)).draft], [['dropped'], undefined])
  await PG.fill({ user: u, threadId: t2, call })
  assert.equal(call.calls.length, 2)
})

test('PGS-I-03 KPI 의 값은 한 줄에 하나', { skip }, async () => {
  const u = await person('한서준')
  const { tid, state } = await goaled(u)
  const g = state.goals[0]
  const values = () => q('select m.value::float8 as v, m.state, m.by_kind from pro_project_kpi_measures m join pro_project_kpis k on k.id=m.kpi_id where k.goal_id=$1 order by m.at, m.id', [g.id]).then((r) => r.map((x) => [x.v, x.state, x.by_kind]))
  const kpi = async () => (await PG.readFor(u.id, tid)).goals[0].kpi
  assert.deepEqual([await values(), g.kpi.direction], [[[10, 'confirmed', 'person']], 'down'])
  const tell = async (text, now) => { await said(tid, text); await PG.update({ user: u, threadId: tid, call: model((_, user) => ({ kpis: [{ id: 'g1', now, from: [...user.matchAll(/\[(m\d+) ·/g)].at(-1)[1], quote: text, confidence: 0.9 }] })) }) }
  await tell('어제는 7일 만에 나갔어요', 7)
  let k = await kpi()
  assert.deepEqual([k.now, k.proposed.now], [10, 7])
  await PG.kpiAction(u.id, tid, g.id, 'reject')
  k = await kpi()
  assert.deepEqual([k.now, k.proposed, await values()], [10, undefined, [[10, 'confirmed', 'person'], [7, 'proposed', 'assistant'], [7, 'rejected', 'person']]])
  await tell('오늘은 8일 만에 나갔어요', 8)
  await tell('아니, 6일 만에 나갔어요', 6)
  assert.equal((await kpi()).proposed.now, 6, '새 제안이 기다리던 제안을 대신한다')
  await PG.kpiAction(u.id, tid, g.id, 'confirm')
  assert.deepEqual([(await kpi()).now, (await kpi()).nowFrom.text], [6, '아니, 6일 만에 나갔어요'])
  // by hand, and the target raised above the start: the better way turns
  let s = await PG.readFor(u.id, tid)
  const edit = (f) => { const d = structuredClone(stored(s)); f(d.goals[0]); return PG.put(u.id, tid, { doc: d, baseId: s.id }) }
  s = await edit((x) => { x.kpi.now = 5; x.kpi.target = 20 })
  assert.deepEqual([s.goals[0].kpi.now, s.goals[0].kpi.direction, s.goals[0].kpi.nowFrom], [5, 'up', undefined])
  assert.deepEqual((await values()).map((x) => x.slice(0, 2)), [[10, 'confirmed'], [7, 'proposed'], [7, 'rejected'], [8, 'proposed'], [6, 'proposed'], [6, 'confirmed'], [5, 'confirmed']])
  // each judgement points at the row it judges
  assert.deepEqual((await q('select m.value::float8 as v, m.state, o.value::float8 as ov, o.state as os from pro_project_kpi_measures m join pro_project_kpi_measures o on o.id=m.of_id join pro_project_kpis k on k.id=m.kpi_id where k.goal_id=$1 order by m.at', [g.id])).map((x) => [x.v, x.state, x.ov, x.os]),
    [[7, 'rejected', 7, 'proposed'], [6, 'proposed', 8, 'proposed'], [6, 'confirmed', 6, 'proposed']])
  // measured, with no target yet
  s = await edit((x) => { x.kpi.target = null })
  const [row] = await q('select target_value, direction from pro_project_kpis where goal_id=$1', [g.id])
  assert.deepEqual([row.target_value, row.direction, s.goals[0].kpi.target], [null, 'up', null])
  // emptied: said so by a row, the old one stays
  s = await edit((x) => { x.kpi.now = null })
  assert.deepEqual([s.goals[0].kpi.now, (await values()).slice(-2)], [null, [[5, 'confirmed', 'person'], [5, 'rejected', 'person']]])
})

test('PGS-I-04 두 서버: 채우기는 하나, 상한은 함께', { skip }, async () => {
  const u = await person('정하윤')
  const tid = await project(u)
  await said(tid, '지금은 견적에 10일이 걸려요')
  const fill = `const { partOf } = await import('./test/fixtures/goalsModel.mjs'); let n = 0; await G.fill({ user: { id: '${u.id}' }, threadId: '${tid}', call: async (_s, _u, { schema: s }) => { if (s.name === 'goals_frame') { n += 1; await new Promise((r) => setTimeout(r, 1500)) } return partOf(${JSON.stringify({ found: true, ...drafted() })}, s.name, s.schema) } }); return n`
  const asked = await Promise.all([other(fill), other(fill), other(fill)])
  assert.deepEqual([asked.reduce((a, b) => a + b), await count('pro_project_goals where project_id=$1', [tid]), await count('pro_project_changes where project_id=$1', [tid])], [1, 1, 1], '모델은 한 번만')
  assert.equal((await q('select goals_fill_until from pro_projects where id=$1', [tid]))[0].goals_fill_until, null, '끝나면 풀린다')
  // while a server is at it elsewhere, no other asks; one that died gives way by the clock. (2027-01-01 change goals-show-stored: the page is no longer told,
  // and opening it starts nothing)
  const t2 = await project(u)
  await said(t2, '견적에 10일이 걸려요')
  const mark = (span) => q(`update pro_projects set goals_fill_until = now() + $2::interval where id=$1`, [t2, span])
  await mark('5 minutes')
  const none = model({ found: false })
  assert.deepEqual([(await PG.readFor(u.id, t2)).filling, PG._test.filling.size], [undefined, 0])
  await PG.fill({ user: u, threadId: t2, call: none })
  assert.equal(none.calls.length, 0)
  await mark('-1 second')
  await PG.fill({ user: u, threadId: t2, call: none })
  assert.equal(none.calls.length, 1)
  // the count is the company's table: four here and six there leave room for none, anywhere
  const v = await person('윤가람'), t3 = await project(v), t4 = await project(v)
  const questions = JSON.stringify({ questions: R.interview.map((x) => ({ id: x.id, text: 'x?' })) })
  const ask = (n, t) => `const J = await import('./lib/projectGoalJobs.js'); J._test.set({ call: async () => (${questions}) }); let ok = 0; let last = null; for (let i = 0; i < ${n}; i++) { try { await J.enqueue('${v.id}', '${t}', { kind: 'start', fresh: true }); while (!['done', 'failed'].includes((await J.read('${v.id}', '${t}')).job.status)) await new Promise((r) => setTimeout(r, 20)); await J._test.idle(); ok += 1 } catch (e) { last = [e.status, e.code] } } return [ok, last]`
  const cap = R.limits.questions.person.n
  const both = await Promise.all([other(ask(cap - 2, t3)), other(ask(cap - 2, t4))])
  assert.equal(both.reduce((a, [n]) => a + n, 0), cap)
  assert.ok(both.some(([, last]) => last?.join() === '429,limit'))
  // (drafting is counted with the questions; another person is not held back)
  const e = await worked(v.id, t3, { kind: 'draft', answers: [] }, none).catch((x) => x)
  assert.deepEqual([e.status, e.code, e.retryAfter > 3500 && e.retryAfter <= 3600], [429, 'limit', true])
  assert.equal(e.message, '한 시간에 10번까지 할 수 있어요. 약 1시간 뒤에 다시 해 주세요.')
  assert.equal(none.calls.length, 1, '막힌 부름은 모델에 가지 않는다')
  assert.equal((await worked(u.id, t2, { kind: 'start' }, model({ questions: [{ id: 'goal', text: 'x?' }] }))).questions.length, 1)
})

test('PGS-I-05 바깥 찾기의 상한', { skip }, async () => {
  const u = await person('한서준'), { tid, state } = await goaled(u)
  const sent = []
  SF.TEST.fetch = async (url) => { sent.push(String(url)); return new Response(JSON.stringify({ items: [] }), { headers: { 'Content-Type': 'application/json' } }) }
  SF.TEST.lookup = async () => [{ address: '93.184.216.34' }]
  const w = W(state, 'stakeholders').id
  const find = () => PG.wireSkillsOutside(u, tid, w, { query: 'stakeholder interview' }, { call: model({}) })
  const log = (sql) => q(`insert into pro_project_call_log(tenant_id, user_id, kind, at) ${sql}`, [TENANT])
  await q('delete from pro_project_call_log where tenant_id=$1', [TENANT])
  // yesterday's rows go away when one is written
  await log(`select $1, gen_random_uuid(), 'outside', now() - interval '25 hours' from generate_series(1, 50)`)
  await find()
  assert.deepEqual([await count('pro_project_call_log where tenant_id=$1', [TENANT]), sent.length > 0], [1, true])
  // the whole company's day
  await log(`select $1, gen_random_uuid(), 'outside', now() - interval '2 hours' from generate_series(1, ${R.limits.outside.company.n - 1})`)
  const n = sent.length, full = await find().catch((e) => e)
  assert.deepEqual([full.status, full.code, sent.length], [429, 'limit', n])
  assert.equal(full.message, '회사 전체가 하루에 40번까지 할 수 있어요. 약 22시간 뒤에 다시 해 주세요.')
  // (another company's count is its own)
  await withTenant(OTHER, () => PC.countCall({ userId: u.id, group: 'outside', kind: 'outside', limits: R.limits }))
  // one person's hour
  await q('delete from pro_project_call_log where tenant_id=$1', [TENANT])
  await q(`insert into pro_project_call_log(tenant_id, user_id, kind, at) select $1, $2, 'outside', now() - interval '20 minutes' from generate_series(1, $3::int)`, [TENANT, u.id, R.limits.outside.person.n])
  const mine = await find().catch((e) => e)
  assert.deepEqual([mine.status, mine.message, sent.length], [429, '한 시간에 10번까지 할 수 있어요. 40분 뒤에 다시 해 주세요.', n])
  // it cannot be counted: nothing goes out
  await q('delete from pro_project_call_log where tenant_id=$1', [TENANT])
  const connect = pool.connect
  // (only a transaction's connection: pool.query takes its own with a callback)
  pool.connect = async function (cb) { if (cb) return connect.call(this, cb); const c = await connect.call(this); return new Proxy(c, { get: (t, k) => (k === 'query' ? (sql, ...a) => (String(sql).includes('pro_project_call_log') ? Promise.reject(new Error('down')) : t.query(sql, ...a)) : typeof t[k] === 'function' ? t[k].bind(t) : t[k]) }) }
  const blind = await find().catch((e) => e).finally(() => { pool.connect = connect })
  assert.deepEqual([blind.status, blind.code, sent.length], [503, 'uncounted', n])
  assert.deepEqual(await refused(PC.countCall({ userId: u.id, group: 'outside', kind: 'outside', limits: {} })), [503, 'uncounted'], '한도가 없는 표로는 나가지 않는다')
})

test('PGS-I-06 정의 심기', { skip }, async () => {
  const table = PM.tableOf(R.wires.map(({ defId, stateIds, ...w }) => w))
  const seed = () => PS.transaction((run) => PM.seedMethod(run, { tenant: '*', table }))
  const all = () => count(`pro_methods where tenant_id='*' and key=$1`, [PM.METHOD])
  const n = await all()
  assert.deepEqual([await seed(), ...await Promise.all([seed(), seed()]), await all()], ['same', 'same', 'same', n])
  assert.deepEqual(R.wires.map((w) => [w.key, w.stateIds.length]), table.map((w) => [w.key, w.levels.length]))
  // a company that changed the table of its skill: its own version, once, whoever asks
  const wires = structuredClone(table).map((w) => ({ ...w, view: PM.viewOf(w.area), levels: { ko: w.levels.map((l) => l.ko), en: w.levels.map((l) => l.en) } }))
  const own = structuredClone(wires); own.find((w) => w.key === 'team').ko = '우리 팀'
  const ms = await withTenant(OTHER, () => Promise.all([1, 2, 3].map(() => PM.methodFor({ company: own, bundled: wires }))))
  assert.deepEqual([new Set(ms.map((m) => m.id)).size, ms[0].tenant, ms[0].version, ms[0].wires.find((w) => w.key === 'team').ko], [1, OTHER, 1, '우리 팀'])
  assert.equal((await PM.methodFor({ company: null, bundled: wires })).wires.find((w) => w.key === 'team').ko, '팀', '다른 회사는 기본판 그대로')
  assert.equal(await count('pro_methods where tenant_id=$1', [OTHER]), 1)
  // changed again: a new version beside the old one
  await q(`update pro_methods set created_at = now() - interval '1 hour' where tenant_id=$1`, [OTHER])
  const again = structuredClone(own); again.find((w) => w.key === 'team').ko = '함께하는 팀'
  const next = await withTenant(OTHER, () => PM.methodFor({ company: again, bundled: wires }))
  assert.deepEqual([next.version, next.wires.find((w) => w.key === 'team').ko, await count('pro_methods where tenant_id=$1', [OTHER])], [2, '함께하는 팀', 2])
  assert.equal(await count(`pro_alpha_state_defs s join pro_alpha_defs a on a.id=s.alpha_def_id where a.method_id=$1`, [ms[0].id]), table.reduce((a, w) => a + w.levels.length, 0), '있던 판은 그대로')
  // a project under way keeps its own version's names
  const u = await person('윤가람'), { tid } = await goaled(u)
  const st = await PGS.load(q, tid, TENANT)
  const view = PG.viewSet(st.doc, { ...R, wires: next.wires }, false, st.names)
  assert.equal(view.wires.find((w) => w.key === 'team').title, '팀')
  // (no usable table: the bundled one)
  assert.equal((await withTenant(OTHER, () => PM.methodFor({ company: [{ key: 'x' }], bundled: wires }))).tenant, '*')
})

test('PGS-I-07 이해관계자의 이름은 사람만 적는다', { skip }, async () => {
  const u = await person('정하윤'), mate = await person('윤가람')
  const people = [{ role: '공장장', name: '한서준', who: '한서준', key: true, wants: '견적이 빨리 나오는 것' }, { role: '구매 담당', person: '한서준', wants: '값이 맞는 것' }, { role: `${u.name} 대표`, wants: 'x' }]
  // found by itself
  const t1 = await project(u)
  await said(t1, '한서준 공장장이 결정해요. 견적에 10일이 걸려요.')
  await PG.fill({ user: u, threadId: t1, call: model({ found: true, ...drafted({ custom: CUSTOM, stakeholders: people }) }) })
  const rows = (tid) => q('select role, name, is_key, wants, project_alpha_id::text as wire from pro_project_stakeholders where project_id=$1 order by is_key desc, role', [tid])
  assert.deepEqual((await rows(t1)).map((h) => [h.role, h.name, h.is_key]), [['공장장', null, true], ['구매 담당', null, false]], '이름은 없고, 이름이 든 역할은 남기지 않는다')
  // after the interview
  const tid = await project(u)
  await said(tid, '견적에 10일이 걸려요')
  const d = (await worked(u.id, tid, { kind: 'draft', answers: [{ id: 'decider', q: '누가 결정하나요?', text: '한서준 공장장' }] }, model(drafted({ custom: CUSTOM, stakeholders: people })))).draft
  assert.ok(d.stakeholders.every((h) => !('name' in h)))
  let s = await PG.put(u.id, tid, { doc: d, baseId: null })
  const boss = s.stakeholders.find((h) => h.key), own = W(s, 'custom')
  assert.deepEqual([boss.role, boss.wire, own.parent], ['공장장', own.id, W(s, 'stakeholders').id], '결정하는 분의 줄이 이해관계자 줄 아래 있다')
  assert.deepEqual((await rows(tid)).map((h) => h.name), [null, null])
  assert.equal((await q('select parent_id::text as p from pro_project_alphas where id=$1', [own.id]))[0].p, W(s, 'stakeholders').id)
  // the person writes it
  s = await PG.stakeholder(u.id, tid, boss.id, { ...boss, name: '한서준' })
  assert.deepEqual([(await rows(tid))[0].name, s.stakeholders[0].name, s.history[0].text, (await PS.historyOf(tid))[0].subject], ['한서준', '한서준', '이해관계자를 고쳤어요: 공장장', 'stakeholders'])
  s = await PG.stakeholder(u.id, tid, null, { role: '현장 담당', name: '윤가람' })
  assert.equal(s.stakeholders.length, 3)
  // … and a word search never takes it outside
  assert.deepEqual(await refused(PG.wireSkillsOutside(u, tid, own.id, { query: '한서준 interview' })), [400, 'private_words'])
  // the AI's later proposals leave the names as they are, a removed one comes back whole
  const gone = s.stakeholders.find((h) => h.role === '현장 담당')
  s = await PG.stakeholder(u.id, tid, gone.id, null)
  assert.equal(s.stakeholders.length, 2)
  const kept = () => q('select removed_at from pro_project_stakeholders where id=$1', [gone.id])
  assert.ok((await kept())[0].removed_at, '지우지 않고 뺐다고 적는다')
  s = await PG.revert(u.id, tid, { rowId: s.id })
  assert.deepEqual(s.stakeholders.filter((h) => h.name).map((h) => [h.role, h.name]).sort(), [['공장장', '한서준'], ['현장 담당', '윤가람']])
  assert.deepEqual([s.stakeholders.find((h) => h.role === '현장 담당').id, await kept()], [gone.id, [{ removed_at: null }]], '같은 행')
  assert.deepEqual([await refused(PG.stakeholder(u.id, tid, null, { role: ' ' })), await refused(PG.stakeholder(u.id, tid, crypto.randomUUID(), { role: 'x' }))], [[400, 'no_role'], [404, undefined]])
  for (let i = s.stakeholders.length; i < R.maxStakeholders; i++) await PG.stakeholder(u.id, tid, null, { role: `역할 ${i}` })
  assert.deepEqual(await refused(PG.stakeholder(u.id, tid, null, { role: '하나 더' })), [400, 'too_many'])
  // read by the people in it, changed by the owner
  await q(`insert into pro_project_members(thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [tid, mate.id, u.id, TENANT])
  assert.equal((await PG.readFor(mate.id, tid)).stakeholders.length, R.maxStakeholders)
  assert.deepEqual(await refused(PG.stakeholder(mate.id, tid, null, { role: 'x' })), [403, 'not_owner'])
})

test('PGS-I-08 메시지를 지우면 인용이 어디에도 없다', { skip }, async () => {
  const u = await person('한서준')
  const { tid, m1, state } = await goaled(u)
  const QUOTE = '견적에 10일이 걸려요'
  const c = W(state, 'opportunity').levels[0].checks[0]
  await PG.checkAction(u.id, tid, c.id, 'confirm')
  const m2 = await said(tid, '팀에 두 사람이 들어왔어요')
  await PG.update({ user: u, threadId: tid, call: model((_, user) => ({ checks: [{ id: user.split('\n').find((l) => l.includes('팀 1-가')).split(' ')[0], from: [...user.matchAll(/\[(m\d+) ·/g)].at(-1)[1], quote: '두 사람이 들어왔어요', confidence: 0.9 }] })) })
  let s = await PG.readFor(u.id, tid)
  assert.deepEqual([W(s, 'team').proposed, W(s, 'team').levels[0].checks[0].state], [1, 'proposed'])
  const everywhere = async () => JSON.stringify([await q('select * from pro_project_changes where project_id=$1', [tid]), await q('select * from pro_project_evidence where project_id=$1', [tid]), await q('select content from pro_messages where thread_id=$1', [tid]), await PG.readFor(u.id, tid)])
  assert.ok((await everywhere()).includes(QUOTE))
  assert.ok(!JSON.stringify(await q('select detail from pro_project_changes where project_id=$1', [tid])).includes(QUOTE), '바뀐 기록에는 처음부터 인용이 없다')
  await q('delete from pro_messages where id = any($1::uuid[])', [[m1, m2]])
  const after = await everywhere()
  assert.ok(!after.includes(QUOTE) && !after.includes('두 사람이 들어왔어요'))
  s = await agree(u.id, tid, '메시지가 지워진 뒤')
  const now = W(s, 'opportunity').levels[0].checks[0]
  assert.deepEqual([now.state, now.gone, now.evidence, now.manual], ['done', true, undefined, undefined], '확인한 것은 그대로, 근거가 지워졌다고 말한다')
  assert.deepEqual([W(s, 'team').levels[0].checks[0].state, W(s, 'team').proposed, s.goals[0].from, s.goals[0].kpi.now], ['open', 0, undefined, 10])
  // an edit of the words after that keeps it so, and it can still be taken off and put back
  const doc = structuredClone(stored(s)); W(doc, 'opportunity').levels[0].checks[0].text = '말을 바꿨어요'
  s = await PG.put(u.id, tid, { doc, baseId: s.id })
  assert.deepEqual([W(s, 'opportunity').levels[0].checks[0].gone, W(s, 'opportunity').levels[0].checks[0].text], [true, '말을 바꿨어요'])
  s = await PG.checkAction(u.id, tid, c.id, 'uncheck')
  assert.equal(W(s, 'opportunity').levels[0].checks[0].state, 'open')
})

test('PGS-I-09 행이 없는 옛 프로젝트 · 다른 회사의 프로젝트', { skip }, async () => {
  const u = await person('윤가람')
  // from before the tables: no row
  const [{ id: old }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','예전 프로젝트') returning id`, [u.id])
  await said(old, '견적에 10일이 걸려요')
  const call = model({ found: true, ...drafted() })
  const s = await PG.readFor(u.id, old, { call })
  assert.deepEqual([s.empty, s.canEdit, s.blocked, s.filling, call.calls.length], [true, true, undefined, undefined, 0], '막지 않고, 열어 보기만 해서는 읽지도 쓰지도 않는다')
  const x = crypto.randomUUID()
  const writes = [() => PG.checkAction(u.id, old, x, 'check'), () => PG.kpiAction(u.id, old, x, 'confirm'), () => PG.stakeholder(u.id, old, null, { role: 'x' }), () => PG.revert(u.id, old, { rowId: x })]
  for (const w of writes) assert.equal((await refused(w()))[0], 404, '고칠 것이 없다')
  assert.equal(await count('pro_projects where id=$1', [old]), 0, '되지 않은 고치기는 행도 남기지 않는다')
  await PG.afterTurn({ user: u, threadId: old, hint: true, call })
  assert.deepEqual([call.calls.length, !!(await PG.readFor(u.id, old)).draft, (await q('select tenant_id from pro_projects where id=$1', [old]))[0].tenant_id], [1, true, TENANT])
  // the same person, standing in another company
  const { tid, state } = await goaled(u)
  assert.deepEqual(await withTenant(OTHER, () => Promise.all([refused(PG.readFor(u.id, tid)), refused(PG.put(u.id, tid, { doc: stored(state), baseId: state.id })), refused(PG.checkAction(u.id, tid, state.wires[0].levels[0].checks[0].id, 'check'))])), [[404, undefined], [404, undefined], [404, undefined]])
  assert.equal(await withTenant(OTHER, () => PGS.load(q, tid, OTHER)), null)
  assert.equal(await other(`return G.readFor('${u.id}', '${tid}').then(() => 'read', (e) => e.status)`, OTHER), 404, '다른 서버에서도')
  assert.equal((await PG.readFor(u.id, tid)).id, state.id)
})

test('PGS-I-10 되돌리기는 같은 행을 되살린다', { skip }, async () => {
  const u = await person('정하윤')
  const { tid, state } = await goaled(u)
  const base = await PGS.load(q, tid, TENANT)
  const same = async (when) => { const now = await PGS.load(q, tid, TENANT); assert.deepEqual(now.doc.goals.map(({ at, pinned, by, ...g }) => g), base.doc.goals.map(({ at, pinned, by, ...g }) => g), when); assert.deepEqual(now.doc.targets, base.doc.targets, when); assert.deepEqual(now.doc.wires.map((w) => [w.id, w.levels.map((l) => l.checks.map((c) => [c.id, c.text, c.state]))]), base.doc.wires.map((w) => [w.id, w.levels.map((l) => l.checks.map((c) => [c.id, c.text, c.state]))]), when) }
  // a goal and its targets taken out
  let s = await PG.put(u.id, tid, { doc: { ...stored(state), goals: [], targets: {} }, baseId: state.id })
  assert.deepEqual([s.goals.length, s.next, (await q('select state from pro_project_goals where project_id=$1', [tid]))[0].state], [0, null, 'dropped'])
  s = await PG.revert(u.id, tid, { rowId: s.id })
  await same('목표')
  assert.equal(await count('pro_project_goals where project_id=$1', [tid]), 1)
  // a check and a whole wire taken out: retired, then back
  const doc = structuredClone(stored(s))
  W(doc, 'work').levels[0].checks.pop()
  doc.wires = doc.wires.filter((w) => w.key !== 'way')
  s = await PG.put(u.id, tid, { doc, baseId: s.id })
  assert.deepEqual([s.wires.length, W(s, 'work').levels[0].checks.length], [6, 1])
  const n = await count('pro_project_checkpoints c join pro_project_alpha_states s on s.id=c.project_alpha_state_id join pro_project_alphas a on a.id=s.project_alpha_id where a.project_id=$1 and c.retired_at is not null', [tid])
  assert.equal(n, 1 + W(state, 'way').levels.length * 2, '지우지 않고 뺐다고 적는다')
  s = await PG.revert(u.id, tid, { rowId: s.id })
  assert.equal(s.wires.length, 7)
  assert.deepEqual(new Set(s.wires.map((w) => w.id)), new Set(state.wires.map((w) => w.id)))
  assert.deepEqual(W(s, 'work').levels[0].checks.map((c) => c.id), W(state, 'work').levels[0].checks.map((c) => c.id))
  await agree(u.id, tid, '되돌린 뒤')
  // the first set: not the newest any more
  const first = (await PS.historyOf(tid)).find((c) => c.kind === 'set')
  assert.deepEqual(await refused(PG.revert(u.id, tid, { rowId: first.id })), [400, 'not_revertable'])
  assert.deepEqual(await refused(PG.revert(u.id, tid, { rowId: s.id })), [400, 'not_revertable'], '되돌린 것은 다시 되돌리지 않는다')
  // … and while it is
  const b = await goaled(u)
  const undone = await PG.revert(u.id, b.tid, { rowId: b.state.id })
  assert.equal(undone.empty, true)
})

test('PGS-I-11 마일스톤의 두 이름, 남의 id', { skip }, async () => {
  const u = await person('윤가람')
  const { tid, state } = await goaled(u), b = await goaled(u)
  const [m] = await q('select id::text from pro_project_milestones where project_id=$1', [tid])
  await q(`update pro_project_milestones set legacy_key='a1b2c3d4' where id=$1`, [m.id])
  let s = await PG.readFor(u.id, tid)
  assert.deepEqual([s.goals[0].milestone, Object.keys(s.targets), s.next.milestone.id], ['a1b2c3d4', ['a1b2c3d4'], 'a1b2c3d4'])
  for (const name of [m.id, 'a1b2c3d4']) {
    const doc = structuredClone(stored(s)); doc.targets = { [name]: { [W(s, 'work').id]: name === m.id ? 1 : 2 } }; doc.goals[0].milestone = name
    s = await PG.put(u.id, tid, { doc, baseId: s.id })
    assert.deepEqual((await q('select t.milestone_id::text as m, s.ord from pro_project_milestone_targets t join pro_project_alpha_states s on s.id=t.project_alpha_state_id where t.project_alpha_id=$1', [W(s, 'work').id])), [{ m: m.id, ord: name === m.id ? 1 : 2 }])
  }
  // another project's milestone and its rows' ids
  const [theirs] = await q('select id::text from pro_project_milestones where project_id=$1', [b.tid])
  const doc = structuredClone(stored(s)); doc.targets[theirs.id] = { [W(s, 'work').id]: 3 }
  // (evidence of another room is refused; without it, the goal is this project's new one)
  assert.deepEqual(await refused(PG.put(u.id, tid, { doc: { ...doc, goals: [...doc.goals, b.state.goals[0]] }, baseId: s.id })), [400, 'bad_evidence'])
  const { from, kpi, ...plain } = b.state.goals[0]
  doc.goals.push({ ...plain, milestone: theirs.id })
  s = await PG.put(u.id, tid, { doc, baseId: s.id })
  assert.deepEqual([Object.keys(s.targets), s.goals.length, s.goals[1].milestone, s.goals[1].id === b.state.goals[0].id], [['a1b2c3d4'], 2, null, false])
  assert.equal((await PG.readFor(u.id, b.tid)).goals.length, 1, '남의 목표는 그대로')
  assert.equal(await count('pro_project_goals where project_id=$1', [b.tid]), 1)
  assert.equal(state.goals.length, 1)
})

test('PGS-I-12 써 본 스킬', { skip }, async () => {
  const u = await person('한서준'), { tid, state } = await goaled(u), w = W(state, 'team').id
  const rows = () => q('select skill_name as skill, origin, source_url as url, source_commit as commit, license, adopted_by::text as by from pro_project_practices where project_id=$1', [tid])
  assert.deepEqual([await refused(PG.practice(u, tid, w, { origin: 'company', skill: '없는 스킬' })), await refused(PG.practice(u, tid, w, { origin: 'outside', slug: 'nowhere' }))], [[400, 'bad_skill'], [400, 'bad_skill']])
  const slug = `map-${rid}`
  const origin = { kind: 'github', web: 'https://github.com/gana-lab/map', branch: 'main', dir: 'skill', by: u.id, commit: null }
  await q(`insert into pro_folders(tenant_id, slug, name, repo_path, created_by, settings) values ($1,$2,'stakeholder-map',$3,$4,$5)`, [TENANT, slug, path.join(ROOT, 'x'), u.id, { origin }])
  const say = (license) => PG.practice(u, tid, w, { origin: 'outside', slug, ...(license ? { license } : {}) })
  await say('MIT')
  assert.deepEqual(await rows(), [{ skill: 'stakeholder-map', origin: 'outside', url: 'https://github.com/gana-lab/map/tree/main/skill', commit: null, license: 'MIT', by: u.id }])
  await q(`update pro_folders set settings = jsonb_set(settings, '{origin,commit}', '"abc123"') where tenant_id=$1 and slug=$2`, [TENANT, slug])
  await say()
  assert.deepEqual((await rows()).map((x) => [x.commit, x.license]), [['abc123', 'MIT']], '다 가져온 뒤 같은 줄에 커밋이 더해진다')
  const shown = async () => { const s = await PG.readFor(u.id, tid); return [W(s, 'team').practices, W(s, 'work').practices] }
  assert.deepEqual(await shown(), [[{ name: 'stakeholder-map', origin: 'outside', url: 'https://github.com/gana-lab/map/tree/main/skill', license: 'MIT' }], undefined], '그 줄에만 보인다')
  // (a folder someone else brought in is not this person's to say)
  await q(`update pro_folders set settings = jsonb_set(settings, '{origin,by}', to_jsonb($3::text)) where tenant_id=$1 and slug=$2`, [TENANT, slug, crypto.randomUUID()])
  const warned = [], warn = console.warn
  console.warn = (...a) => { warned.push(a.join(' ')) }
  try { assert.deepEqual(await refused(say()), [400, 'bad_skill']) } finally { console.warn = warn }
  assert.ok(warned.length === 1 && warned[0].includes('practice not kept') && warned[0].includes(tid.slice(0, 8)), '적지 못한 것이 서버 기록에 남는다')
  assert.deepEqual(await refused(PG.practice(u, tid, crypto.randomUUID(), { origin: 'company', skill: 'x' })), [400, 'bad_skill'])
})

test('PGS-I-13 판정과 측정값은 DB 도 더하기만 받는다', { skip }, async () => {
  const u = await person('정하윤'), { tid, m1 } = await goaled(u)
  const EVENTS = 'pro_project_check_events e join pro_project_checkpoints c on c.id=e.checkpoint_id join pro_project_alpha_states s on s.id=c.project_alpha_state_id join pro_project_alphas a on a.id=s.project_alpha_id where a.project_id=$1'
  const MEASURES = 'pro_project_kpi_measures m join pro_project_kpis k on k.id=m.kpi_id join pro_project_goals g on g.id=k.goal_id where g.project_id=$1'
  const [e] = await q(`select e.id, e.evidence_id from ${EVENTS}`, [tid]), [m] = await q(`select m.id, m.evidence_id from ${MEASURES}`, [tid])
  assert.ok(e.evidence_id)
  const code = (sql, id) => q(sql, [id]).then(() => 'ok', (x) => x.code)
  for (const [t, id, col] of [['pro_project_check_events', e.id, 'kind'], ['pro_project_kpi_measures', m.id, 'state']]) {
    assert.deepEqual([await code(`update ${t} set ${col}='rejected' where id=$1`, id), await code(`update ${t} set evidence_id=null, ${col}=${col} where id=$1 and evidence_id is not null`, id), await code(`delete from ${t} where id=$1`, id)], ['23514', t === 'pro_project_check_events' || m.evidence_id ? '23514' : 'ok', '23514'], t)
  }
  // what the foreign keys do still passes: evidence gone with its message, everything gone with the project
  await q('delete from pro_messages where id=$1', [m1])
  assert.deepEqual([(await q('select evidence_id from pro_project_check_events where id=$1', [e.id])), await count('pro_project_evidence where project_id=$1', [tid])], [[{ evidence_id: null }], 0])
  // (a row that judges another goes with it too)
  await said(tid, '7일 만에 나갔어요')
  await PG.update({ user: u, threadId: tid, call: model((_, user) => ({ kpis: [{ id: 'g1', now: 7, from: [...user.matchAll(/\[(m\d+) ·/g)].at(-1)[1], quote: '7일 만에 나갔어요', confidence: 0.9 }] })) })
  await PG.kpiAction(u.id, tid, (await PG.readFor(u.id, tid)).goals[0].id, 'confirm')
  assert.equal(await count(MEASURES, [tid]), 3)
  await q('delete from pro_threads where id=$1', [tid])
  assert.deepEqual([await count('pro_projects where id=$1', [tid]), await count('pro_project_check_events where id=$1', [e.id]), await count('pro_project_kpi_measures where id=$1', [m.id])], [0, 0, 0])
})

test('PGS-I-14 뺀 지표', { skip }, async () => {
  const u = await person('윤가람'), { tid, state } = await goaled(u), g = state.goals[0]
  const kpis = () => q('select k.id::text, k.name, k.removed_at is not null as gone, (select count(*)::int from pro_project_kpi_measures m where m.kpi_id=k.id) as n from pro_project_kpis k where k.goal_id=$1 order by k.id', [g.id])
  const edit = (s, f) => { const d = structuredClone(stored(s)); f(d.goals[0]); return PG.put(u.id, tid, { doc: d, baseId: s.id }) }
  const [first] = await kpis()
  let s = await edit(state, (x) => { delete x.kpi })
  assert.deepEqual([s.goals[0].kpi || null, await kpis()], [null, [{ ...first, gone: true }]])
  s = await PG.revert(u.id, tid, { rowId: s.id })
  assert.deepEqual([s.goals[0].kpi.name, s.goals[0].kpi.now, await kpis()], [g.kpi.name, 10, [first]], '같은 행, 값은 더해지지도 사라지지도 않는다')
  s = await edit(s, (x) => { delete x.kpi })
  s = await edit(s, (x) => { x.kpi = { name: '한 달 견적 수', unit: '건', base: 4, target: 12, now: 5 } })
  const rows = await kpis()
  assert.deepEqual([rows.length, rows.find((r) => r.id === first.id).gone, rows.filter((r) => !r.gone).map((r) => r.name), s.goals[0].kpi.now], [2, true, ['한 달 견적 수'], 5])
})

test('PGS-I-15 확신 · 옮기기 전의 변경', { skip }, async () => {
  const u = await person('한서준'), { tid, state } = await goaled(u)
  await said(tid, '팀에 두 사람이 들어왔어요')
  await PG.update({ user: u, threadId: tid, call: model((_, user) => ({ checks: [{ id: user.split('\n').find((l) => l.includes('팀 1-가')).split(' ')[0], from: [...user.matchAll(/\[(m\d+) ·/g)].at(-1)[1], quote: '두 사람이 들어왔어요', confidence: 0.85 }] })) })
  const s = await PG.readFor(u.id, tid)
  const id = W(s, 'team').levels[0].checks[0].id
  assert.deepEqual((await q('select kind, confidence::float8 as c from pro_project_check_events where checkpoint_id=$1', [id])), [{ kind: 'proposed', c: 0.85 }])
  assert.ok(!JSON.stringify(s).includes('confidence'))
  await PG.checkAction(u.id, tid, id, 'confirm')
  assert.deepEqual((await q('select kind, confidence from pro_project_check_events where checkpoint_id=$1 order by at', [id])).at(-1), { kind: 'confirmed', confidence: null }, '사람의 판정에는 확신이 없다')
  const old = await PS.withProject(tid, (tx) => PS.logChange(tx, { subject: 'goals', kind: 'edit', byKind: 'person', byUser: u.id, summary: '목표를 고쳤어요', legacyRowId: crypto.randomUUID() }))
  assert.deepEqual(await refused(PG.revert(u.id, tid, { rowId: old.id })), [409, 'moved_change'])
  assert.deepEqual(await withTenant(OTHER, () => refused(PG.revert(u.id, tid, { rowId: state.id }))), [404, undefined])
})

test('PGS-U-01 판정은 더하기만, 목표는 메시지 행에 없다', async () => {
  const dir = path.join(import.meta.dirname, '..')
  const files = []
  for (const d of ['lib', 'routes', 'scripts']) for (const f of await fs.readdir(path.join(dir, d), { recursive: true })) if (/\.m?js$/.test(f)) files.push([f, await fs.readFile(path.join(dir, d, f), 'utf8')])
  const hit = (re) => files.filter(([, s]) => re.test(s)).map(([f]) => f)
  assert.deepEqual(hit(/(update|delete\s+from|truncate)\s+(table\s+)?pro_project_check_events/i), [])
  assert.deepEqual(hit(/(update|delete\s+from|truncate)\s+(table\s+)?(only\s+)?(public\.)?pro_project_(check_events|kpi_measures)/i), [])
  assert.deepEqual(hit(/insert\s+into\s+pro_project_kpi_measures/i), ['projectGoalStore.js'])
  assert.deepEqual(hit(/delete\s+from\s+(only\s+)?(public\.)?pro_project_(goals|kpis|checkpoints|alphas|stakeholders)/i), [])
  // (the board's store puts in one kind of row only: what the draft found true already, proposed — never a confirmation)
  assert.deepEqual(hit(/insert\s+into\s+pro_project_check_events/i).sort(), ['projectBoardStore.js', 'projectGoalStore.js'])
  assert.match(files.find(([f]) => f === 'projectBoardStore.js')[1], /insert into pro_project_check_events\([^)]*\) select \$1, id, 'proposed', 'assistant'/)
  assert.deepEqual(hit(/content\s*(\?|->)\s*'projectGoals'/), [])
})
