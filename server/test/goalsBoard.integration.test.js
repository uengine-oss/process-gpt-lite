// 목표 보드 — 실제 DB 와 HTTP (change goals-board; lib/projectBoard.js · projectBoardStore.js · routes/projectBoard.js, SQL 107). 사람 · 회사는 지어낸 것이다.
//   GB-I-01 지금 저장된 목표가 새 보드에 그대로 보이고, 보는 것은 아무것도 쓰지 않음    GB-I-02 줄 이름: 기본은 새 이름, 사람이 고친 것 · 회사의 표는 그대로
//   GB-I-03 옮기기: 판정 기록 그대로 · 뷰와 같은 단계 · 목표 화면도 같은 것 · 한 번에 되돌림   GB-I-04 판 번호: 두 서버 중 하나만
//   GB-I-05 누가: 함께하는 사람 · 맡은 사람 · 모르는 사람, 나갔다 들어오면 풀림           GB-I-06 회사 격리 · 남의 것을 가리키지 못함
//   GB-I-07 처음 정하기: 초안의 연산으로, 근거는 제안으로만, 통째로 되돌림              GB-I-08 문서의 근거: 볼 수 없는 사람에게는 이름도 없음 · 확인해도 남음
//   GB-I-09 107 은 여러 번 돌려도 되고, 어긋난 행을 찾는다                          GB-I-10 빈 단계가 생긴 뒤에도 목표를 고칠 수 있음
// Run: cd server && node --test --test-concurrency=1 --test-timeout=180000 test/goalsBoard.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import express from 'express'

const ROOT = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-board-'))
const rid = crypto.randomBytes(3).toString('hex'), TENANT = `board-${rid}`, OTHER = `board-other-${rid}`
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, { PRO_BACKGROUND: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: `other.localhost=${OTHER}`, PRO_FOLDERS_ROOT: path.join(ROOT, 'folders'), PRO_ONTOLOGY_BOLT_URL: '', PRO_CONTEXT_ROUTER_URL: '',
  PRO_MEMENTO_URL: 'http://127.0.0.1:9', PRO_JUDGE_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9', PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off' })
const { q, pool } = await import('../lib/supa.js')
const { withTenant, ensureTenantRow } = await import('../lib/tenant.js')
const PS = await import('../lib/projectStore.js')
const PG = await import('../lib/projectGoals.js')
const PMS = await import('../lib/projectMilestones.js')
const PM = await import('../lib/projectMethods.js')
const B = await import('../lib/projectBoard.js')
const { projectBoardRoutes } = await import('../routes/projectBoard.js')
const [there] = await q(`select to_regclass('public.pro_project_initiatives') as t`).catch(() => [null])
const skip = !there ? 'no database' : !there.t && '107_goals_board is not applied here'
const R = skip ? null : (await PG.goalsSkill()).rules
const D = (n) => PMS.addDays(PMS.today(), n)

const people = []
after(async () => {
  const ids = people.map((u) => u.id)
  await q('delete from pro_threads where user_id = any($1::uuid[])', [ids]).catch(() => {})
  await q('delete from pro_methods where tenant_id = any($1)', [[TENANT, OTHER]]).catch(() => {})
  for (const t of ['pro_team_members', 'pro_folders', 'users']) await q(`delete from ${t} where tenant_id = any($1)`, [[TENANT, OTHER]]).catch(() => {})
  await q('delete from pro_profile where user_id = any($1::uuid[])', [ids]).catch(() => {})
  await q('delete from tenants where id = any($1)', [[TENANT, OTHER]]).catch(() => {})
  await new Promise((ok) => { server.close(ok) })
  await pool.end()
  await fs.rm(ROOT, { recursive: true, force: true })
})
// the routes themselves, whoever the header says asks
const app = express()
app.use(express.json({ limit: '2mb' }))
app.use('/api', projectBoardRoutes((req, _res, next) => { req.user = { id: req.get('x-user') }; next() }))
const server = app.listen(0, '127.0.0.1')
await new Promise((ok) => { server.once('listening', ok) })
const http = async (u, method, url, body) => { const r = await fetch(`http://127.0.0.1:${server.address().port}/api/threads/${url}`, { method, headers: { 'x-user': u.id, 'content-type': 'application/json' }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, ...(await r.json()) } }

async function person(name) {
  const u = { id: crypto.randomUUID(), name, email: `gb-${crypto.randomBytes(4).toString('hex')}@lite.example` }
  people.push(u)
  await ensureTenantRow(TENANT).catch(() => {})
  await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)', [u.id, u.email, name, TENANT])
  await q('insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing', [u.id, name, u.email])
  await q('insert into pro_team_members(tenant_id,user_id,added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, u.id])
  return u
}
const said = (tid, text) => q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'user','text',$2) returning id`, [tid, { text }]).then((r) => r[0].id)
const project = async (u) => (await PS.createProject({ userId: u.id, title: '스마트 창고 전환 시범' })).id
const join = (tid, u, owner) => q(`insert into pro_project_members(thread_id,user_id,state,invited_by,answered_at,tenant_id) values ($1,$2,'accepted',$3,now(),$4) on conflict (thread_id,user_id,tenant_id) do update set state='accepted', answered_at=now()`, [tid, u.id, owner.id, TENANT])
// the goals as they are set today, without the board: every wire, two checks a level, one with evidence
async function goaled(u) {
  const tid = await project(u), m1 = await said(tid, '검수에 하루가 걸려요. 네 시간 안에 끝내고 싶어요.')
  await PMS.addItem(u.id, tid, { title: '1차 시연', date: D(14) })
  const ms = (await PMS.readFor(u.id, tid)).items[0].id
  const wires = R.wires.map((w) => ({ id: crypto.randomBytes(4).toString('hex'), key: w.key, title: w.ko, levels: w.levels.ko.map((name, i) => ({ id: crypto.randomBytes(4).toString('hex'), name, checks: ['가', '나'].map((x) => ({ text: `${w.ko} ${i + 1}-${x}`, state: 'open', by: 'assistant' })) })) }))
  Object.assign(wires[0].levels[0].checks[0], { state: 'proposed', evidence: { messageId: m1, text: '검수에 하루가 걸려요' } })
  const s = await PG.put(u.id, tid, { doc: { goals: [{ title: '검수를 네 시간 안에 끝낸다', wire: wires[3].id, milestone: ms }], wires, targets: { [ms]: { [wires[0].id]: 2, [wires[3].id]: 3 } }, stakeholders: [{ role: '센터장', key: true }] }, baseId: null })
  return { tid, m1, ms, s }
}
const W = (s, key) => s.wires.find((w) => w.key === key)
const checks = (s) => s.wires.flatMap((w) => w.levels.flatMap((l) => l.checks.map((c) => ({ id: c.id, text: c.text, state: c.state, evidence: c.evidence || null, level: l.id, wire: w.id }))))
const save = (u, tid, rev, ...ops) => B.save(u.id, tid, { rev, ops })
const refused = async (p) => { try { await p; return 'ok' } catch (e) { if (!e.status) throw e; return [e.status, e.code] } }
const count = async (sql, p) => (await q(`select count(*)::int as n from ${sql}`, p))[0].n
const viewLevels = async (tid) => new Map((await q('select project_alpha_id as id, level from pro_project_alpha_now where project_id=$1', [tid])).map((r) => [r.id, r.level]))

test('GB-I-01 지금 저장된 목표가 그대로 보인다', { skip }, async () => {
  const u = await person('정하윤'), { tid, ms } = await goaled(u)
  const a = (await PG.readFor(u.id, tid)).wires[0].levels[0].checks
  await PG.checkAction(u.id, tid, a[0].id, 'confirm')
  const old = await PG.checkAction(u.id, tid, a[1].id, 'check')
  const all = async () => (await Promise.all(['pro_project_alphas', 'pro_project_goals', 'pro_project_changes', 'pro_project_initiatives', 'pro_project_evidence'].map((t) => q(`select to_jsonb(x) as r from ${t} x where project_id=$1 order by x.id`, [tid])))).map((r) => r.map((x) => x.r))
  const before = await all(), b = await http(u, 'GET', `${tid}/board`)
  assert.equal(b.status, 200)
  assert.deepEqual(checks(b), checks(old), '확인할 것 · 상태 · 근거 · 자리가 같다')
  assert.deepEqual(b.wires.map((w) => [w.id, w.key, w.title, w.level, w.levels.map((l) => [l.id, l.name])]), old.wires.map((w) => [w.id, w.key, w.title, w.level, w.levels.map((l) => [l.id, l.name])]))
  assert.deepEqual([b.targets, b.rev, b.empty, b.initiatives, b.warnings, b.canEdit, b.canPlan], [old.targets, old.id, false, [], [], true, true])
  assert.deepEqual([W(b, 'opportunity').level, W(b, 'opportunity').parts, b.milestones[0].id, b.targets[ms][W(b, 'opportunity').id]], [1, [{ initiative: null, level: 1, last: 6, finished: false }], ms, 2])
  assert.deepEqual(b.views.map((v) => v.title), ['고객', '솔루션', '일하는 방식'])
  assert.deepEqual(await all(), before, '보는 것은 아무것도 쓰지 않는다')
  // nothing set yet: the bare frame
  const none = await B.readFor(u.id, await project(u))
  assert.deepEqual([none.empty, none.rev, none.wires.length, none.wires[0].id, checks(none)], [true, null, 7, 'opportunity', []])
  assert.deepEqual(await refused(save(u, (await project(u)), null, { op: 'rename_wire', wire: 'work', title: 'x' })), [409, 'not_set'])
})

test('GB-I-02 줄 이름', { skip }, async () => {
  const u = await person('정하윤'), { tid } = await goaled(u)
  // the row as a project from before has it: of an earlier version of Lite's own table, under its old name
  const old = structuredClone(R.wires).map((w) => (w.key === 'result' ? { ...w, ko: '결과물', en: 'Result' } : w)), table = PM.tableOf(old)
  await PS.transaction((run) => run(`insert into pro_methods(tenant_id,key,kind,title,version,source,seed) values ('*','essence-kernel','kernel','Essence',-$1::int,'bundled',$2) on conflict do nothing`, [1 + (parseInt(rid, 16) % 1e6), `test-${rid}`]))
  const [m] = await q(`select id from pro_methods where seed=$1`, [`test-${rid}`])
  try {
    const [d] = await q(`insert into pro_alpha_defs(tenant_id,method_id,key,area,title_ko,title_en,ord) values ('*',$1,'result','solution','결과물','Result',4) returning id`, [m.id])
    await q(`update pro_project_alphas set title='결과물', alpha_def_id=$2 where project_id=$1 and alpha_def_id in (select id from pro_alpha_defs where key='result')`, [tid, d.id])
    let b = await B.readFor(u.id, tid)
    assert.deepEqual([W(b, 'result').title, W(await PG.readFor(u.id, tid), 'result').title, W(b, 'result').renamed], ['프로덕트(시스템 · 서비스)', '프로덕트(시스템 · 서비스)', false])
    b = await save(u, tid, b.rev, { op: 'rename_wire', wire: 'result', title: '창고 시스템' })
    assert.deepEqual([W(b, 'result').title, W(await PG.readFor(u.id, tid), 'result').title], ['창고 시스템', '창고 시스템'])
    // a goal changed on the old screen does not turn the name back
    const s = await PG.readFor(u.id, tid)
    await PG.put(u.id, tid, { doc: { goals: [{ ...s.goals[0], title: '검수를 세 시간 안에' }], wires: s.wires, targets: s.targets }, baseId: s.id })
    assert.equal(W(await B.readFor(u.id, tid), 'result').title, '창고 시스템')
    b = await save(u, tid, (await B.readFor(u.id, tid)).rev, { op: 'rename_wire', wire: 'result', title: null })
    assert.equal(W(b, 'result').title, '프로덕트(시스템 · 서비스)')
    // a company whose copy of the skill still holds a table Lite came with before has no table of its own; one it changed is its own
    await q('update pro_methods set seed=$2 where id=$1', [m.id, PM.seedOf(table)])
    assert.equal((await PM.methodFor({ company: old, bundled: R.wires })).tenant, '*')
    const mine = await PM.methodFor({ company: old.map((w) => (w.key === 'team' ? { ...w, ko: '우리 팀' } : w)), bundled: R.wires })
    assert.deepEqual([mine.tenant, mine.wires.find((w) => w.key === 'result').ko], [TENANT, '결과물'])
    await q(`update pro_project_alphas set alpha_def_id=$2, title='결과물' where project_id=$1 and alpha_def_id=$3`, [tid, mine.wires.find((w) => w.key === 'result').defId, d.id])
    assert.equal(W(await B.readFor(u.id, tid), 'result').title, '결과물', '회사가 고쳐 쓰는 표의 이름은 회사의 것')
  } finally {
    await q('delete from pro_threads where id=$1', [tid])
    await q('delete from pro_methods where id=$1', [m.id])
  }
})

test('GB-I-03 옮기고, 한 번에 되돌린다', { skip }, async () => {
  const u = await person('정하윤'), { tid, ms } = await goaled(u)
  const first = W(await PG.readFor(u.id, tid), 'opportunity').levels[0].checks
  await PG.checkAction(u.id, tid, first[0].id, 'confirm'); await PG.checkAction(u.id, tid, first[1].id, 'check')
  const events = () => q('select e.* from pro_project_check_events e join pro_project_checkpoints c on c.id=e.checkpoint_id join pro_project_alpha_states s on s.id=c.project_alpha_state_id join pro_project_alphas a on a.id=s.project_alpha_id where a.project_id=$1 order by e.at, e.id', [tid])
  const b0 = await B.readFor(u.id, tid), log = await events(), opp = W(b0, 'opportunity'), res = W(b0, 'result')
  const b1 = (await http(u, 'POST', `${tid}/board/ops`, { rev: b0.rev, ops: [{ op: 'add_initiative', id: 'new:in', title: '입고 검수 자동화', lead: { userId: u.id }, starts: D(0), due: D(30) },
    { op: 'move_check', check: opp.levels[1].checks[0].id, wire: 'opportunity', level: 1, before: first[0].id }, { op: 'move_check', check: first[0].id, wire: 'result', level: 2 },
    { op: 'edit_check', check: res.levels[1].checks[0].id, initiative: 'new:in', assignee: { text: '입고팀' }, due: D(20), text: '상자를 검수해 보인다' }, { op: 'add_check', id: 'new:c', wire: 'result', level: 1, text: '구조를 정했다', initiative: 'new:in' },
    { op: 'remove_check', check: res.levels[2].checks[1].id }, { op: 'describe_level', wire: 'result', level: 2, about: '한 센터에서 보여 준다' }, { op: 'describe_level', wire: 'result', level: 2, initiative: 'new:in', about: '상자 열 개' },
    { op: 'set_target', milestone: ms, wire: 'result', level: 2 }, { op: 'set_target', milestone: ms, wire: 'way', level: 1 }] }))
  assert.equal(b1.status, 200, b1.error)
  const init = b1.saved.ids['new:in'], moved = W(b1, 'result').levels[1].checks.find((c) => c.id === first[0].id)
  assert.deepEqual([b1.initiatives.map((i) => [i.id, i.title, i.lead.text, i.due]), moved.state, moved.evidence.text, b1.saved.leveled], [[[init, '입고 검수 자동화', '정하윤', D(30)]], 'done', '검수에 하루가 걸려요', [{ wire: opp.id, initiative: null, from: 1, to: 0 }]])
  assert.deepEqual(await events(), log, '판정 기록은 더해지지도 바뀌지도 않는다')
  const now = await viewLevels(tid)
  assert.deepEqual(b1.wires.map((w) => [w.key, w.level]), b1.wires.map((w) => [w.key, now.get(w.id)]), '뷰 pro_project_alpha_now 와 같은 단계')
  assert.deepEqual(checks(b1), checks(await PG.readFor(u.id, tid)), '목표 화면도 같은 것을 본다')
  assert.deepEqual([W(b1, 'result').levels[1].about, W(b1, 'result').levels[1].abouts, b1.targets[ms][res.id], b1.targets[ms][W(b1, 'way').id]], ['한 센터에서 보여 준다', { [init]: '상자 열 개' }, 2, 1])
  assert.equal(b1.warnings[0].kind, 'after_milestone')
  // the owner goes on: one it moved is unchecked, a goal is changed on the screen there was before
  await PG.checkAction(u.id, tid, first[0].id, 'uncheck')
  const s = await PG.readFor(u.id, tid)
  await PG.put(u.id, tid, { doc: { goals: [{ ...s.goals[0], title: '검수를 세 시간 안에' }], wires: s.wires, targets: s.targets }, baseId: s.id })
  const kept = await B.readFor(u.id, tid), edited = W(kept, 'result').levels[1].checks.find((c) => c.initiative)
  assert.deepEqual([edited.assignee, edited.due, W(kept, 'result').levels[1].about, kept.initiatives.length], [{ text: '입고팀' }, D(20), '한 센터에서 보여 준다', 1], '옛 화면의 저장이 보드의 것을 지우지 않는다')
  // … and the whole plan goes back at once, also by the way there was before (the chip and the record of the goals' page)
  await PG.revert(u.id, tid, { rowId: b1.saved.change })
  const b2 = await B.readFor(u.id, tid), place = (b) => checks(b).map((c) => [c.id, c.text, c.level])
  assert.deepEqual([place(b2), b2.targets, b2.initiatives, W(b2, 'result').levels[1].about], [place(b0), b0.targets, [], null])
  assert.equal(W(b2, 'opportunity').levels[0].checks[0].state, 'open', '그 뒤에 푼 것은 푼 그대로')
  assert.deepEqual(await refused(B.revert(u.id, tid, { changeId: b1.saved.change })), [409, 'already'])
  assert.deepEqual([b2.history[0].kind, b2.history.find((h) => h.id === b1.saved.change).reverted], ['revert', true])
  assert.equal((await save(u, tid, b2.rev, { op: 'edit_check', check: first[1].id, text: first[1].text })).saved.change, null, '바뀐 것이 없으면 기록도 없다')
})

test('GB-I-04 보던 판이 아니면 저장하지 않는다', { skip }, async () => {
  const u = await person('정하윤'), { tid } = await goaled(u), b = await B.readFor(u.id, tid), c = W(b, 'work').levels[0].checks[0].id
  const both = await Promise.all([1, 2, 3].map((n) => refused(save(u, tid, b.rev, { op: 'edit_check', check: c, text: `고침 ${n}` }))))
  assert.deepEqual(both.map(String).sort(), ['409,stale', '409,stale', 'ok'])
  // a check confirmed on the page of the goals is a newer one too
  const b2 = await B.readFor(u.id, tid)
  await PG.checkAction(u.id, tid, c, 'check')
  const r = await http(u, 'POST', `${tid}/board/ops`, { rev: b2.rev, ops: [{ op: 'edit_check', check: c, text: 'x' }] })
  assert.deepEqual([r.status, r.code], [409, 'stale'])
  // one op that cannot be done: none is, and nothing is left of it
  const b3 = await B.readFor(u.id, tid), n = () => count('pro_project_initiatives where project_id=$1', [tid])
  const e = await http(u, 'POST', `${tid}/board/ops`, { rev: b3.rev, ops: [{ op: 'add_initiative', id: 'new:a', title: '가' }, { op: 'move_check', check: crypto.randomUUID(), level: 1 }] })
  assert.deepEqual([e.status, e.code, e.at, await n(), (await B.readFor(u.id, tid)).rev], [400, 'no_check', 1, 0, b3.rev])
})

test('GB-I-05 누가 고치나', { skip }, async () => {
  const u = await person('정하윤'), pm = await person('한서준'), member = await person('윤가람'), stranger = await person('모르는 이'), { tid } = await goaled(u)
  await join(tid, pm, u); await join(tid, member, u)
  const c = (await B.readFor(u.id, tid)).wires[4].levels[0].checks[0].id, edit = { op: 'edit_check', check: c, due: D(3) }
  const rev = async () => (await B.readFor(u.id, tid)).rev
  assert.deepEqual([(await http(pm, 'GET', `${tid}/board`)).canPlan, await refused(save(pm, tid, await rev(), edit)), await refused(B.readFor(stranger.id, tid))], [false, [403, 'not_planner'], [404, undefined]])
  assert.deepEqual([await refused(B.setPlanners(pm.id, tid, { userIds: [pm.id] })), await refused(B.setPlanners(u.id, tid, { userIds: [stranger.id] })), await refused(B.setPlanners(u.id, tid, {}))], [[403, 'not_owner'], [400, 'bad_person'], [400, 'bad_person']])
  assert.deepEqual((await http(u, 'PUT', `${tid}/board/planners`, { userIds: [pm.id] })).planners, [pm.id])
  const mine = await B.readFor(pm.id, tid)
  assert.deepEqual([mine.canEdit, mine.canPlan, mine.people.map((p) => p.name).sort()], [false, true, ['윤가람', '정하윤', '한서준']])
  const done = await save(pm, tid, mine.rev, edit)
  assert.equal(done.saved.change !== null && done.history[0].revertable, true)
  // what stays the owner's: names of rows, confirming, the goals, the first set
  assert.deepEqual([await refused(save(pm, tid, done.rev, { op: 'rename_wire', wire: 'work', title: 'x' })), await refused(PG.checkAction(pm.id, tid, c, 'check')), await refused(PG.put(pm.id, tid, { board: { ops: [] }, doc: {} }))], [[403, 'owner_only'], [403, 'not_owner'], [403, 'not_owner']])
  assert.deepEqual([await refused(save(member, tid, done.rev, edit)), await refused(B.revert(member.id, tid, { changeId: done.saved.change }))], [[403, 'not_planner'], [403, 'not_planner']])
  assert.equal(await refused(B.revert(pm.id, tid, { changeId: done.saved.change })), 'ok')
  // out and in again: not the keeper of the plan any more
  await q(`update pro_project_members set state='left' where thread_id=$1 and user_id=$2`, [tid, pm.id])
  assert.deepEqual([await refused(B.readFor(pm.id, tid)), (await B.readFor(u.id, tid)).planners], [[404, undefined], []])
  await join(tid, pm, u)
  assert.equal((await B.readFor(pm.id, tid)).canPlan, false)
  await B.setPlanners(u.id, tid, { userIds: [pm.id] })
  assert.equal((await B.readFor(pm.id, tid)).canPlan, true)
  await B.setPlanners(u.id, tid, { userIds: [] })
  assert.equal((await B.readFor(pm.id, tid)).canPlan, false)
})

test('GB-I-06 다른 회사 · 다른 프로젝트', { skip }, async () => {
  const u = await person('정하윤'), a = await goaled(u), z = await goaled(u)
  await withTenant(OTHER, async () => { assert.deepEqual(await refused(B.readFor(u.id, a.tid)), [404, undefined]); assert.deepEqual(await refused(save(u, a.tid, null, { op: 'rename_wire', wire: 'work', title: 'x' })), [404, undefined]) })
  // (going back, the plan's keepers, words, and a card of the room: all as if it were not there)
  const [{ say }, { settle }, now] = [await import('../lib/projectBoardSay.js'), await import('../lib/projectBoardChat.js'), await B.readFor(u.id, a.tid)], [m] = await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','text',$2) returning id`, [a.tid, { text: 'x', boardSay: { by: u.id, tenant: TENANT, state: 'pending', rev: now.rev, ops: [], words: 'x', said: 'x' } }])
  await withTenant(OTHER, async () => {
    for (const p of [() => B.revert(u.id, a.tid, { changeId: now.rev }), () => B.setPlanners(u.id, a.tid, { userIds: [] }), () => say(u, a.tid, { text: '옮겨 줘', rev: now.rev }), () => settle(u, a.tid, { messageId: m.id, choice: 'cancel' })]) assert.equal((await refused(p()))[0], 404)
  })
  const b = await B.readFor(u.id, a.tid), other = await B.readFor(u.id, z.tid), theirs = W(other, 'work')
  const zi = (await save(u, z.tid, other.rev, { op: 'add_initiative', id: 'new:i', title: '남의 과제' })).saved.ids['new:i']
  const before = await B.readFor(u.id, z.tid)
  for (const [op, code] of [[{ op: 'edit_check', check: theirs.levels[0].checks[0].id, text: 'x' }, 'no_check'], [{ op: 'describe_level', wire: theirs.id, level: 1, about: 'x' }, 'no_wire'], [{ op: 'set_target', milestone: z.ms, wire: 'work', level: 1 }, 'no_milestone'],
    [{ op: 'edit_check', check: W(b, 'work').levels[0].checks[0].id, initiative: zi }, 'no_initiative'], [{ op: 'add_check', id: 'new:a', wire: 'work', level: 1, text: 'x', from: { messageId: z.m1, text: 'x' } }, 'bad_evidence'],
    [{ op: 'add_check', id: 'new:a', wire: 'work', level: 1, text: 'x', from: { file: 'folder:not-mine:a.docx', text: 'x' } }, 'bad_evidence'], [{ op: 'add_check', id: 'new:a', wire: 'work', level: 1, text: 'x', from: { url: 'http://x' } }, 'bad_evidence']]) {
    assert.deepEqual(await refused(save(u, a.tid, b.rev, op)), [400, code], JSON.stringify(op))
  }
  assert.deepEqual(await refused(B.revert(u.id, a.tid, { changeId: before.rev })), [404, 'not_found'])
  assert.deepEqual([(await B.readFor(u.id, a.tid)).rev, await B.readFor(u.id, z.tid)], [b.rev, before])
})

test('GB-I-07 초안의 연산으로 처음 정한다', { skip }, async () => {
  const { OPS } = await import('./fixtures/goalsBoard.mjs')
  const u = await person('정하윤'), tid = await project(u), m1 = await said(tid, '추진 계획서에 있는 일정대로 해요')
  const ms = {}
  for (const [k, title, n] of [['ms-demo', '1차 시연', 9], ['ms-pilot', '시범 운영 시작', 37], ['ms-open', '전 센터 적용', 70]]) { await PMS.addItem(u.id, tid, { title, date: D(n) }); ms[k] = (await PMS.readFor(u.id, tid)).items.find((i) => i.title === title).id }
  // (the same list as the example's, its documents said in the room here)
  const say = (e) => e && { messageId: m1, name: e.name, place: e.place, text: e.text }
  const ops = OPS.map((o) => ({ ...o, ...(o.milestone ? { milestone: ms[o.milestone] } : {}), ...(o.from ? { from: say(o.from) } : {}), ...(o.found ? { found: say(o.found) } : {}), ...(o.lead?.userId ? { lead: { text: '재고팀' } } : {}) }))
  const body = { doc: { goals: [{ title: '검수를 네 시간 안에 끝낸다', wire: 'result', milestone: ms['ms-pilot'], by: 'assistant' }], stakeholders: [{ role: '센터장', key: true, wire: 'stakeholders' }] }, board: { ops }, purpose: '사람을 늘리지 않고 창고 일을 빠르게 한다' }
  assert.deepEqual(await refused(PG.put(u.id, tid, { ...body, board: { ops: [...ops, { op: 'move_check', check: 'x', level: 1 }] } })), [400, 'no_check'])
  assert.deepEqual([(await B.readFor(u.id, tid)).empty, await count('pro_project_alphas where project_id=$1', [tid])], [true, 0], '하나라도 안 되면 아무것도 남지 않는다')
  const s = await PG.put(u.id, tid, body), b = await B.readFor(u.id, tid)
  assert.deepEqual([s.goals[0].title, s.goals[0].wire, s.stakeholders[0].wire], ['검수를 네 시간 안에 끝낸다', W(s, 'result').id, W(s, 'stakeholders').id])
  const all = b.wires.flatMap((w) => w.levels.flatMap((l) => l.checks))
  assert.deepEqual([b.empty, b.initiatives.length, all.length, all.length === OPS.filter((o) => o.op === 'add_check').length, all.filter((c) => c.state === 'proposed').length, all.filter((c) => c.state === 'done').length, b.wires.every((w) => w.level === 0)], [false, 3, all.length, true, 2, 0, true])
  assert.deepEqual([W(b, 'result').levels[2].about, all.find((c) => c.from).from.place, Object.keys(b.targets).length], ['시범 센터가 매일 쓸 수 있다', '12쪽 그림', 3])
  assert.deepEqual(await refused(PG.put(u.id, tid, { ...body, baseId: s.id })), [409, 'already_set'])
  // all of it taken back, and set again
  await PG.revert(u.id, tid, { rowId: s.id })
  const none = await B.readFor(u.id, tid)
  assert.deepEqual([none.empty, none.initiatives, await count('pro_project_initiatives where project_id=$1 and removed_at is null', [tid]), await count('pro_project_alpha_states s join pro_project_alphas a on a.id=s.project_alpha_id where a.project_id=$1 and s.about is not null', [tid])], [true, [], 0, 0])
  await PG.put(u.id, tid, body)
  assert.equal(checks(await B.readFor(u.id, tid)).length, all.length)
})

test('GB-I-08 문서의 근거', { skip }, async () => {
  const u = await person('정하윤'), other = await person('한서준'), { tid } = await goaled(u)
  await join(tid, other, u)
  const FS = await import('../lib/folders/service.js'), TF = await import('../lib/folders/threadFolders.js')
  const folder = await FS.createFolder({ id: u.id, name: u.name, email: u.email }, { name: `창고 자료 ${rid}` })
  await TF.linkProject({ id: u.id, name: u.name, email: u.email }, { id: tid, user_id: u.id }, folder)
  const file = `folder:${folder.slug}:기획/추진 계획서.docx`, from = { file, name: '추진 계획서.docx', place: '12쪽 그림', text: '검수 1/4~3/12' }
  let b = await save(u, tid, (await B.readFor(u.id, tid)).rev, { op: 'add_check', id: 'new:a', wire: 'result', level: 1, text: '계획서의 일', from, found: { ...from, text: '구조를 정함' } })
  const id = b.saved.ids['new:a'], at = (x) => W(x, 'result').levels[0].checks.find((c) => c.id === id)
  assert.deepEqual([at(b).from, at(b).state, at(b).evidence.text], [from, 'proposed', '구조를 정함'])
  const seen = await B.readFor(other.id, tid), old = await PG.readFor(other.id, tid)
  assert.deepEqual([at(seen).from, at(old).evidence], [{ file: 'hidden', ownerOnly: true }, { file: 'hidden', ownerOnly: true }])
  for (const x of [seen, old]) assert.ok(!/계획서\.docx|1\/4|구조를 정함/.test(JSON.stringify(x)))
  await q(`insert into pro_folder_members(folder_id, principal_type, principal_id, role) values ($1,'user',$2,'viewer')`, [folder.id, other.id])
  assert.deepEqual(at(await B.readFor(other.id, tid)).from, from, '열 수 있는 사람에게는 보인다')
  // confirmed, it stands on the document
  const s = await PG.checkAction(u.id, tid, id, 'confirm')
  assert.deepEqual([at(s).state, at(s).evidence.name, at(s).gone], ['done', '추진 계획서.docx', undefined])
})

test('GB-I-09 SQL 107', { skip }, async () => {
  const sql = (f) => fs.readFile(path.join(import.meta.dirname, '../sql', f), 'utf8')
  const u = await person('정하윤'), { tid } = await goaled(u)
  await q(await sql('107_goals_board.sql')); await q(await sql('107_goals_board.sql'))
  await q(await sql('verify/107_goals_board.sql'))
  const b = await save(u, tid, (await B.readFor(u.id, tid)).rev, { op: 'add_initiative', id: 'new:i', title: '가' })
  await assert.rejects(PS.transaction(async (run) => { await run(`update pro_project_initiatives set tenant_id='elsewhere' where id=$1`, [b.saved.ids['new:i']]); await run(await sql('verify/107_goals_board.sql')) }), /belong to another company/)
  // deleting the project takes all of it
  await q('delete from pro_threads where id=$1', [tid])
  assert.equal(await count('pro_project_initiatives where project_id=$1', [tid]), 0)
})

test('GB-I-10 빈 단계가 생긴 뒤에도', { skip }, async () => {
  const u = await person('정하윤'), { tid } = await goaled(u)
  let b = await B.readFor(u.id, tid)
  const l = W(b, 'way').levels[2]
  b = await save(u, tid, b.rev, ...l.checks.map((c) => ({ op: 'move_check', check: c.id, level: 4 })))
  assert.deepEqual([b.warnings, W(b, 'way').levels[2].checks], [[{ kind: 'empty_level', wire: W(b, 'way').id, level: 3 }], []])
  const s = await PG.readFor(u.id, tid)
  const after = await PG.put(u.id, tid, { doc: { goals: [{ ...s.goals[0], title: '다르게' }], wires: s.wires, targets: s.targets }, baseId: s.id })
  assert.deepEqual([after.goals[0].title, W(after, 'way').levels[2].checks], ['다르게', []])
})
