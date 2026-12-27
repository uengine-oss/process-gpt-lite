// 행이 없는 옛 프로젝트(pro_projects 보다 먼저 만든 것) — 실제 DB (change project-company-is-tenant, lib/projectStore.js withProject). 회사는 지금 테넌트이고 사람에게
// 묻지 않는다. 사람 · 회사는 지어낸 것이다. 096 이 없는 DB 에서는 건너뛴다 — 공용 로컬 DB 가 아니라 따로 띄운 Postgres 에서 돌린다.
//   PCT-I-01 보기는 쓰지 않고, 처음 고칠 때 행 · 옛 원칙 · 옛 마일스톤 · 그 고치기가 함께 — 목표 · 마일스톤 · 원칙 어디서 고쳐도
//   PCT-I-02 두 서버가 함께 처음 고쳐도 행 하나 · 옛 기록 한 번 · 둘의 고치기가 모두 남음
//   PCT-I-03 이전 스크립트가 앞 · 뒤 · 함께 돌아도 같음 · 행만 있고 옮기지 않은 것도 같은 길
//   PCT-I-04 권한이 없는 사람의 요청은 아무것도 정하지 않음 · 함께하는 사람은 마일스톤을 더할 수 있음
//   PCT-I-05 흔적이 다른 회사만 가리키면 404(보기도) · 갈리면 지금 회사 · 주인이 지금 회사에 없으면 404
//   PCT-I-06 도중에 실패하면 행도 옮긴 것도 남지 않음
//   PCT-I-07 두 회사에서 함께 처음 고치면 한 회사의 것만 됨
// Run: cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/projectOldFirstChange.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'

const run = promisify(execFile)
const server = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const rid = crypto.randomBytes(3).toString('hex')
const TENANT = `old-here-${rid}`, OTHER = `old-other-${rid}`, THIRD = `old-third-${rid}`
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, { PRO_BACKGROUND: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: `other.localhost=${OTHER}`, PRO_ONTOLOGY_BOLT_URL: '', PRO_CONTEXT_ROUTER_URL: '',
  PRO_MEMENTO_URL: 'http://127.0.0.1:9', PRO_JUDGE_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9', PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off' })

const { q, pool } = await import('../lib/supa.js')
const { withTenant } = await import('../lib/tenant.js')
const PS = await import('../lib/projectStore.js')
const PB = await import('../lib/projectBackfill.js')
const N = await import('../lib/projectNote.js')
const ST = await import('../lib/projectNoteStore.js')
const PMS = await import('../lib/projectMilestones.js')
const MS = await import('../lib/projectMilestoneStore.js')
const PG = await import('../lib/projectGoals.js')
const J = await import('../lib/projectGoalJobs.js')
const [there] = await q(`select to_regclass('public.pro_projects') as t`).catch(() => [null])
const skip = !there ? 'no database' : !there.t && '096_project_goals is not applied here'
const TENANTS = [TENANT, OTHER, THIRD]

const people = []
after(async () => {
  const ids = people.map((u) => u.id)
  await q('delete from pro_threads where user_id = any($1::uuid[])', [ids]).catch(() => {})
  for (const t of ['pro_team_members', 'pro_folders', 'users']) await q(`delete from ${t} where tenant_id = any($1)`, [TENANTS]).catch(() => {})
  await q('delete from pro_profile where user_id = any($1::uuid[])', [ids]).catch(() => {})
  await q('delete from tenants where id = any($1)', [TENANTS]).catch(() => {})
  await pool.end()
})
async function person(name, tenants = [TENANT]) {
  const u = { id: crypto.randomUUID(), name }
  u.email = `pct-${u.id.slice(0, 8)}@lite.example`
  people.push(u)
  for (const t of tenants) {
    await q('insert into tenants(id) values ($1) on conflict do nothing', [t])
    await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)', [u.id, u.email, name, t])
    await q('insert into pro_team_members(tenant_id, user_id) values ($1,$2)', [t, u.id])
  }
  await q('insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict do nothing', [u.id, name, u.email])
  return u
}
const D = (n) => PMS.addDays(PMS.today(), n)
const note = (tid, content) => q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'system','note',$2,clock_timestamp())`, [tid, content])
// a project as the old server left it: the room and its note rows — two of the principles, two of the milestones
async function oldProject(u) {
  const [{ id: tid }] = await q(`insert into pro_threads(user_id, kind, title) values ($1, 'project', '견적 자동화 시범') returning id`, [u.id])
  await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'user','text',$2)`, [tid, { text: '견적을 하루 안에 보내요' }])
  const plan = { v: 1, intent: '견적을 하루 안에', constraints: [{ text: '단가는 원가 아래로 내리지 않는다', pinned: true }] }
  const change = (text) => ({ kind: 'add', by: 'person', at: new Date().toISOString(), text, added: {}, removed: {} })
  await note(tid, { projectNote: { ...plan, change: change('원칙 하나') } })
  await note(tid, { projectNote: { ...plan, decisions: [{ text: '시범은 두 달' }], change: change('원칙 둘') } })
  const item = { id: 'a1b2c3d4', title: '시범 시작', date: D(3), kind: 'event', by: 'person' }, two = { id: 'b1b2c3d4', title: '보고', date: D(9), kind: 'due', by: 'assistant' }
  await note(tid, { projectMilestones: { v: 1, items: [item], change: { ...change('하나'), added: [item], removed: [], changed: [] } } })
  await note(tid, { projectMilestones: { v: 1, items: [item, two], change: { ...change('둘'), added: [two], removed: [], changed: [] } } })
  return tid
}
const row = async (tid) => (await q('select * from pro_projects where id=$1', [tid]))[0] || null
const GOAL = { goals: [{ title: '회신을 하루 안에' }], wires: [], targets: {} }
const trace = (tid, tenant) => q('insert into pro_instance_projects(tenant_id, proc_inst_id, thread_id) values ($1,$2,$3)', [tenant, `pct.${crypto.randomUUID()}`, tid])
// everything of the old project, once: { principles, milestones, changes moved from the old rows, all changes }
async function state(uid, tid) {
  const [n, m, c] = [await N.noteRow(uid, tid), await PMS.rowOf(uid, tid), await q('select subject, legacy_row_id from pro_project_changes where project_id=$1', [tid])]
  const old = c.filter((x) => x.legacy_row_id)
  assert.equal(new Set(old.map((x) => x.legacy_row_id)).size, old.length, '옛 행마다 기록은 하나')
  return { constraints: n?.note.constraints.map((x) => x.text), decisions: n?.note.decisions.map((x) => x.text), milestones: m?.list.items.map((x) => x.title), moved: old.length, all: c.length }
}
const OLD = { constraints: ['단가는 원가 아래로 내리지 않는다'], decisions: ['시범은 두 달'], milestones: ['시범 시작', '보고'] }
const nothing = async (tid, why) => {
  assert.equal(await row(tid), null, why)
  for (const t of ['pro_project_changes', 'pro_project_principles', 'pro_project_milestones', 'pro_project_goals']) assert.equal((await q(`select 1 from ${t} where project_id=$1`, [tid])).length, 0, `${why || ''} ${t}`)
}
const is404 = (e) => e.status === 404 && !e.code
const noModel = () => assert.fail('모델을 부르면 안 된다')
// another server: its own process and memory
const child = (uid, tid, code, tenant = TENANT) => run(process.execPath, ['--input-type=module', '-e', `
  const { pool } = await import('./lib/supa.js'); const N = await import('./lib/projectNote.js'), PMS = await import('./lib/projectMilestones.js'), PG = await import('./lib/projectGoals.js')
  const uid = '${uid}', tid = '${tid}'
  console.log('RESULT ' + JSON.stringify(await (async () => { ${code} })().then((x) => x ?? 'ok', (e) => e.status || e.message)))
  await pool.end(); process.exit(0)`], { cwd: server, env: { ...process.env, PRO_TENANT_ID: tenant } }).then((r) => JSON.parse(/^RESULT (.*)$/m.exec(r.stdout)[1]))
const script = (name, tid) => run(process.execPath, [`scripts/${name}.mjs`, '--project', tid], { cwd: server, env: process.env }).then((r) => JSON.parse(r.stdout.trim().split('\n').at(-1)).counts)
const scripts = async (tid) => { const out = []; for (const s of ['project-backfill', 'project-move-principles', 'project-move-milestones']) out.push(await script(s, tid)); return out }

test('PCT-I-01 보기는 쓰지 않고, 처음 고칠 때 옛 기록과 함께 옮긴다', { skip }, async () => {
  const u = await person('윤가람', [TENANT, OTHER]) // (two companies: the backfill leaves it undecided)
  const first = {
    goals: (tid) => PG.put(u.id, tid, { doc: GOAL }),
    milestones: (tid) => PMS.addItem(u.id, tid, { title: '새 일정', date: D(20) }),
    principles: async (tid) => { const s = await N.getNote(u.id, tid); return N.editNote(u.id, tid, { note: { ...s.note, decisions: [...s.note.decisions, { text: '새로 정한 것' }] }, baseId: s.id }) },
    say: (tid) => N.addPrinciple({ user: u, threadId: tid, text: '새로 정한 것', to: 'decisions' }),
  }
  const more = { goals: {}, milestones: { milestones: [...OLD.milestones, '새 일정'] }, principles: { decisions: [...OLD.decisions, '새로 정한 것'] }, say: { decisions: [...OLD.decisions, '새로 정한 것'] } }
  for (const [where, change] of Object.entries(first)) {
    const tid = await oldProject(u)
    await script('project-backfill', tid)
    assert.equal((await q('select reason from pro_project_backfill_issues where project_id=$1', [tid]))[0].reason, 'owner_many_no_trace')
    const g = await PG.readFor(u.id, tid, { call: noModel }), m = await PMS.readFor(u.id, tid, { call: noModel }), n = await N.getNote(u.id, tid)
    assert.deepEqual([g.canEdit, g.empty, g.blocked, g.milestones.length], [true, true, undefined, 2], where)
    assert.deepEqual([m.canAdd, m.blocked, m.items.map((x) => [x.title, x.editable]), m.history.length], [true, undefined, [['시범 시작', true], ['보고', true]], 2], where)
    assert.deepEqual([n.readOnly, n.readOnlyWhy, n.note.decisions[0].text, n.history.length], [undefined, undefined, '시범은 두 달', 2], where)
    assert.ok((await ST.plansOf(u.id)).some((p) => p.thread === tid))
    await nothing(tid, '보기는 쓰지 않는다')
    await change(tid)
    const r = await row(tid)
    assert.equal(r.tenant_id, TENANT, where)
    assert.ok(r.principles_ready_at && r.milestones_ready_at, `${where}: 둘 다 옮겼다`)
    assert.deepEqual(await state(u.id, tid), { ...OLD, ...more[where], moved: 4, all: 5 }, where)
    assert.equal((await q('select 1 from pro_project_backfill_issues where project_id=$1', [tid])).length, 0, '남겨 둔 목록에서 빠진다')
    if (where === 'goals') assert.deepEqual((await PG.readFor(u.id, tid)).goals.map((x) => x.title), ['회신을 하루 안에'])
    await withTenant(OTHER, async () => {
      for (const f of [() => PG.readFor(u.id, tid), () => PMS.readFor(u.id, tid), () => N.getNote(u.id, tid), () => PG.put(u.id, tid, { doc: GOAL })]) await assert.rejects(f(), is404, '다른 회사에서는 없다')
      assert.equal(await N.noteRow(u.id, tid), null)
    })
  }
})

test('PCT-I-02 두 서버가 함께 처음 고친다', { skip }, async () => {
  const u = await person('정하윤')
  for (let i = 0; i < 3; i++) {
    const tid = await oldProject(u)
    const out = await Promise.all([child(u.id, tid, `await PG.put(uid, tid, { doc: ${JSON.stringify(GOAL)} })`), child(u.id, tid, `await PMS.addItem(uid, tid, { title: '새 일정', date: '${D(20)}' })`),
      PMS.addItem(u.id, tid, { title: '또 하나', date: D(21) }).then(() => 'ok'), N.addPrinciple({ user: u, threadId: tid, text: '새로 정한 것', to: 'decisions' }).then(() => 'ok')])
    assert.deepEqual(out, ['ok', 'ok', 'ok', 'ok'])
    assert.deepEqual(await state(u.id, tid), { ...OLD, decisions: ['시범은 두 달', '새로 정한 것'], milestones: ['시범 시작', '보고', '새 일정', '또 하나'], moved: 4, all: 8 })
    assert.equal((await PG.readFor(u.id, tid)).goals.length, 1)
  }
})

test('PCT-I-03 이전 스크립트가 앞 · 뒤 · 함께', { skip }, async () => {
  const u = await person('한서준')
  const edit = (tid) => PMS.addItem(u.id, tid, { title: '새 일정', date: D(20) })
  const want = { ...OLD, milestones: ['시범 시작', '보고', '새 일정'], moved: 4, all: 5 }
  const before = await oldProject(u), after = await oldProject(u), rowOnly = await oldProject(u)
  assert.deepEqual(await scripts(before), [{ created: 1 }, { moved: 1 }, { moved: 1 }])
  await edit(before)
  await edit(after)
  assert.deepEqual(await scripts(after), [{ has_row: 1 }, {}, {}], '뒤에 돌면 할 일이 없다')
  assert.deepEqual(await script('project-backfill', rowOnly), { created: 1 })
  assert.equal((await row(rowOnly)).principles_ready_at, null)
  await PG.put(u.id, rowOnly, { doc: GOAL })
  assert.ok((await row(rowOnly)).principles_ready_at && (await row(rowOnly)).milestones_ready_at, '행만 있던 것도 처음 고칠 때 함께 옮긴다')
  await edit(rowOnly)
  assert.deepEqual([await state(u.id, before), await state(u.id, after), await state(u.id, rowOnly)], [want, want, { ...want, all: 6 }])
  // together: the script holds neither up nor fails
  for (let i = 0; i < 3; i++) {
    const tid = await oldProject(u)
    const all = PB.runOverProjects({ list: async () => [tid], one: async (tx) => { const did = await PB.backfillOne(tx); const [project] = await tx.q('select * from pro_projects where id=$1', [tid]); const t = { ...tx, project, tenantId: project.tenant_id }; await ST.movePrinciples(t); await MS.moveOne(t); return did } })
    const [r] = await Promise.all([all, edit(tid), child(u.id, tid, `await PG.put(uid, tid, { doc: ${JSON.stringify(GOAL)} })`).then((x) => assert.equal(x, 'ok'))])
    assert.deepEqual(r.failed, [])
    assert.deepEqual(await state(u.id, tid), { ...want, all: 6 })
  }
  // the very moment: the row is made between the script's look and its insert → it stands
  const tid = await oldProject(u), [thread] = await q('select * from pro_threads where id=$1', [tid])
  await edit(tid)
  assert.equal(await PB.overProject(tid, (tx) => PB.backfillOne({ ...tx, project: null, thread })), 'has_row')
  assert.equal(await PB.overProject(tid, (tx) => PB.assignOne({ ...tx, project: null, thread }, TENANT)), 'already')
})

test('PCT-I-04 권한이 먼저다', { skip }, async () => {
  const u = await person('윤가람', [TENANT, OTHER]), m = await person('정하윤'), x = await person('모르는 사람', [TENANT, OTHER])
  const tid = await oldProject(u)
  const tries = (who) => [() => PG.put(who.id, tid, { doc: GOAL }), () => J.enqueue(who.id, tid, { kind: 'start' }), () => PG.practice(who, tid, crypto.randomUUID(), {}), () => N.editNote(who.id, tid, { note: { intent: '가로챔' } }),
    () => N.revertChange(who.id, tid, crypto.randomUUID()), () => PMS.removeItem(who.id, tid, 'a1b2c3d4'), () => PMS.editItem(who.id, tid, 'a1b2c3d4', { title: '가로챔' })]
  for (const tenant of [TENANT, OTHER]) await withTenant(tenant, async () => {
    for (const f of [...tries(x), () => PMS.addItem(x.id, tid, { title: '가로챔', date: D(5) })]) await assert.rejects(f(), (e) => e.status === 404)
    assert.equal(await N.addPrinciple({ user: x, threadId: tid, text: '가로챔' }), null)
    for (const f of [PMS.afterTurn, PG.afterTurn]) assert.equal(await f({ user: x, threadId: tid, dates: true, hint: true, call: noModel }), null)
  })
  await nothing(tid, '모르는 사람')
  // someone in the project: only what is theirs to do
  await q(`insert into pro_project_members(thread_id, user_id, state, tenant_id, invited_by) values ($1,$2,'accepted',$3,$4)`, [tid, m.id, TENANT, u.id])
  for (const f of tries(m)) await assert.rejects(f(), (e) => [403, 404].includes(e.status))
  await nothing(tid, '함께하는 사람이 못 하는 일')
  await PMS.addItem(m.id, tid, { title: '함께하는 사람의 일정', date: D(5) })
  assert.equal((await row(tid)).tenant_id, TENANT)
  assert.deepEqual((await state(u.id, tid)).milestones, ['시범 시작', '함께하는 사람의 일정', '보고'])
})

test('PCT-I-05 흔적이 다른 회사만 가리키면 그 회사의 것 · 주인이 없는 회사에서는 없다', { skip }, async () => {
  const u = await person('윤가람', [TENANT, OTHER])
  const gone = async (tid, why) => {
    for (const f of [() => PG.readFor(u.id, tid, { call: noModel }), () => PMS.readFor(u.id, tid, { call: noModel }), () => N.getNote(u.id, tid), () => PG.put(u.id, tid, { doc: GOAL }),
      () => PMS.addItem(u.id, tid, { title: '새 일정', date: D(20) }), () => N.editNote(u.id, tid, { note: { intent: '새 목적' } }), () => PS.withProject(tid, () => {})]) await assert.rejects(f(), is404, why)
    assert.deepEqual([await PS.standingOf(tid), await N.noteRow(u.id, tid), await PMS.rowOf(u.id, tid), await PMS.historyOf(tid), await N.historyOf(tid)], [{ elsewhere: true }, null, null, [], []], why)
    assert.ok(!(await ST.plansOf(u.id)).some((p) => p.thread === tid), why)
    await PMS.afterTurn({ user: u, threadId: tid, dates: true, call: noModel }); await PG.afterTurn({ user: u, threadId: tid, hint: true, call: noModel })
    await nothing(tid, why)
  }
  // each kind of trace, naming the other company
  const by = {
    건: (tid) => trace(tid, OTHER),
    사람: (tid) => q(`insert into pro_project_members(thread_id, user_id, state, tenant_id) values ($1,$2,'accepted',$3)`, [tid, u.id, OTHER]),
    폴더: async (tid) => { const [f] = await q(`insert into pro_folders(tenant_id, slug, name, repo_path) values ($1,$2,'작업 폴더','/nowhere') returning id`, [OTHER, `pct-${crypto.randomUUID()}`]); await q(`insert into pro_thread_folders(thread_id, user_id, folder_id, mode) values ($1,$2,$3,'project')`, [tid, u.id, f.id]) },
  }
  for (const [kind, leave] of Object.entries(by)) {
    const tid = await oldProject(u)
    await leave(tid)
    await gone(tid, kind)
    await withTenant(OTHER, () => PG.put(u.id, tid, { doc: GOAL }))
    assert.equal((await row(tid)).tenant_id, OTHER, `${kind}: 그 회사에서는 고칠 수 있다`)
  }
  // traces of both, one of them this company's → this company's; two others → not
  const split = await oldProject(u), away = await oldProject(u)
  await trace(split, TENANT); await trace(split, OTHER)
  await PG.put(u.id, split, { doc: GOAL })
  assert.equal((await row(split)).tenant_id, TENANT)
  await trace(away, OTHER); await trace(away, THIRD)
  await gone(away, '갈리지만 지금 회사는 없음')
  // the owner is not in the company the request came to
  const only = await person('정하윤', [OTHER]), tid = await oldProject(only)
  await assert.rejects(PG.put(only.id, tid, { doc: GOAL }), is404)
  await assert.rejects(PG.readFor(only.id, tid, { call: noModel }), is404)
  assert.equal(await N.noteRow(only.id, tid), null)
  await nothing(tid, '주인이 없는 회사')
  await withTenant(OTHER, () => PG.put(only.id, tid, { doc: GOAL }))
  assert.equal((await row(tid)).tenant_id, OTHER)
})

test('PCT-I-06 도중에 실패하면 모두 되돌아간다', { skip }, async () => {
  const u = await person('한서준')
  const tid = await oldProject(u)
  await assert.rejects(PS.withProject(tid, async (tx) => { assert.ok(tx.project.principles_ready_at && tx.project.milestones_ready_at); throw new Error('도중에') }), /도중에/)
  await nothing(tid, '고치다가')
  await assert.rejects(PMS.addItem(u.id, tid, { title: '보고', date: D(9) }), (e) => e.status === 409, '같은 것이 이미 있다')
  await nothing(tid, '고칠 수 없는 고치기')
  // the move itself fails (the database refuses what the old row holds): nothing is left, and once it is mended the same change goes through
  const c = await pool.connect()
  try {
    await c.query(`create or replace function pct_fail_${rid}() returns trigger language plpgsql as $$ begin if new.project_id = '${tid}' then raise exception 'pct'; end if; return new; end $$`)
    await c.query(`create trigger pct_fail_${rid} before insert on pro_project_milestones for each row execute function pct_fail_${rid}()`)
    await assert.rejects(PG.put(u.id, tid, { doc: GOAL }), /pct/)
    await nothing(tid, '옮기다가')
  } finally { await c.query(`drop trigger if exists pct_fail_${rid} on pro_project_milestones; drop function if exists pct_fail_${rid}()`); c.release() }
  assert.deepEqual((await N.getNote(u.id, tid)).note.decisions.map((x) => x.text), OLD.decisions, '옛 기록은 그대로 보인다')
  await PG.put(u.id, tid, { doc: GOAL })
  assert.deepEqual(await state(u.id, tid), { ...OLD, moved: 4, all: 5 })
})

test('PCT-I-07 두 회사에서 함께 처음 고치면 한 회사의 것이 된다', { skip }, async () => {
  const u = await person('윤가람', [TENANT, OTHER])
  for (let i = 0; i < 3; i++) {
    const tid = await oldProject(u)
    const add = (tenant) => child(u.id, tid, `await PMS.addItem(uid, tid, { title: '${tenant}', date: '${D(20)}' })`, tenant)
    const out = await Promise.all([add(TENANT), add(OTHER)])
    assert.deepEqual([...out].sort(), [404, 'ok'].sort())
    const won = out[0] === 'ok' ? TENANT : OTHER
    assert.equal((await row(tid)).tenant_id, won)
    assert.deepEqual((await withTenant(won, () => state(u.id, tid))).milestones, ['시범 시작', '보고', won])
  }
})
