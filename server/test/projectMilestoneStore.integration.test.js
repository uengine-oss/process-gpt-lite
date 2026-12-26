// 프로젝트 마일스톤의 저장(lib/projectMilestoneStore.js) — 실제 Postgres 에서 (change project-goals-alignment, data-model.md 3.2 · 5 · 7). 모델은 부르지 않는다.
//   MSS-I-01 옮기기: 스크립트 --dry-run 은 수만 · 옮긴 목록은 앞과 같다 · 기록 · 되돌린 표시 · 끝낸 때 · 두 번 돌려도 같다 · 옛 기록은 되돌리지 않는다
//   MSS-I-02 알림: 옮기기 전에 만든 알림이 그대로 이어져 나간다 · 새 항목도 알림 · 옮긴 항목을 고치면 같은 약속이 바뀐다 · 끝냄 · 뺌 · 휴지통은 멈춤, 되살리면 다시 ·
//            주인과 수락한 사람만
//   MSS-I-03 내보내기: 행 하나 · 옛 서버가 아는 id · 알림이 이어진다 · 옛 서버가 고친 것까지 다시 옮긴다
//   MSS-I-04 아직 옮기지 않은 프로젝트: 읽기는 쓰지 않는다 · 처음 고칠 때 같은 트랜잭션에서 옮긴다 · 실패하면 옮기지 않은 그대로 · 옛 칩 · 옮기기 전 변경의 되돌리기는 409 moved_change
//   MSS-I-05 회사를 정하지 못한 프로젝트: 읽기만(모델 없음), 고치면 409 company_undecided · 다른 회사에는 없다 · 다른 회사의 프로젝트는 404
//   MSS-I-06 두 서버(프로세스)가 함께: 잃는 것이 없고, 같은 것은 하나, 되돌리기는 한 번
//   MSS-I-07 행은 지우지 않는다: 빼고 되돌리면 그 행(목표 단계가 가리키는)이 돌아온다 · 이름이 같은 둘의 날을 맞바꿈 · 끝낸 때가 되돌아온다 · 둘 다 아는 id
//   MSS-I-08 메시지를 지우면 인용도: 항목은 남고 근거와 인용은 테이블 어디에도 없다
//   MSS-I-09 옛 행 지우기: 30일 전 · 테이블에 없는 것이 있으면 남긴다
// Run: cd server && node --test --test-concurrency=1 --experimental-test-module-mocks --test-timeout=180000 test/projectMilestoneStore.integration.test.js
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
const TENANT = `ms-store-${rid}`, OTHER = `ms-other-${rid}`
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, { PRO_BACKGROUND: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: `other.localhost=${OTHER}`, PRO_ONTOLOGY_BOLT_URL: '', PRO_CONTEXT_ROUTER_URL: '', PRO_AGENDA_PREP: '0', PRO_TZ: 'Asia/Seoul',
  PRO_MEMENTO_URL: 'http://127.0.0.1:9', PRO_JUDGE_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9', PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off' })

const { q, pool } = await import('../lib/supa.js')
const { withTenant } = await import('../lib/tenant.js')
const PS = await import('../lib/projectStore.js')
const PB = await import('../lib/projectBackfill.js')
const PMS = await import('../lib/projectMilestones.js')
const MS = await import('../lib/projectMilestoneStore.js')
const RT = await import('../lib/roomTrash.js')
const { changesFor } = await import('../routes/projectChanges.js')
const { syncMilestones } = await import('../lib/agenda/milestones.js')
const { currentRows } = await import('../lib/agenda/projectAccess.js')
const { fireDue } = await import('../lib/agenda/fire.js')
const [there] = await q(`select to_regclass('public.pro_project_milestones') as t`).catch(() => [null])
const skip = !there ? 'no database' : !there.t && '096_project_goals is not applied here'

const people = []
after(async () => {
  await Promise.allSettled([...PMS._test.filling.values()])
  const ids = people.map((u) => u.id)
  await q('delete from pro_agenda_items where tenant_id = any($1)', [[TENANT, OTHER]]).catch(() => {})
  await q('delete from pro_project_members where tenant_id = any($1)', [[TENANT, OTHER]]).catch(() => {})
  await q('delete from pro_threads where user_id = any($1::uuid[])', [ids]).catch(() => {})
  for (const t of ['pro_team_members', 'users']) await q(`delete from ${t} where tenant_id = any($1)`, [[TENANT, OTHER]]).catch(() => {})
  await q('delete from pro_profile where user_id = any($1::uuid[])', [ids]).catch(() => {})
  await q('delete from tenants where id = any($1)', [[TENANT, OTHER]]).catch(() => {})
  await pool.end()
})
async function person(name, tenants = [TENANT]) {
  const u = { id: crypto.randomUUID(), name }
  u.email = `mss-${u.id.slice(0, 8)}@lite.example`
  people.push(u)
  for (const t of tenants) {
    await q('insert into tenants(id) values ($1) on conflict do nothing', [t])
    await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)', [u.id, u.email, name, t])
    await q('insert into pro_team_members(tenant_id, user_id) values ($1,$2)', [t, u.id])
  }
  await q('insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict do nothing', [u.id, name, u.email])
  return u
}
const oldRoom = async (u, title = '옛 프로젝트') => (await q(`insert into pro_threads(user_id, kind, title) values ($1, 'project', $2) returning id`, [u.id, title]))[0].id
const room = async (u, title = '가나정밀 견적 자동화 시범') => (await PS.createProject({ userId: u.id, title })).id
const join = (tid, u, by, state = 'accepted') => q('insert into pro_project_members(thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,$3,$4,$5)', [tid, u.id, state, by.id, TENANT])
const say = async (tid, text) => (await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'user','text',$2) returning id`, [tid, { text }]))[0].id
const noteRow = async (tid, doc, at = null) => (await q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'system','note',$2,coalesce($3::timestamptz, clock_timestamp())) returning id`, [tid, { projectMilestones: doc }, at]))[0].id
const notes = async (tid) => q(`select id, content->'projectMilestones' as doc from pro_messages where thread_id=$1 and kind='note' and content ? 'projectMilestones' order by created_at desc, id desc`, [tid])
const rows = (tid) => q('select * from pro_project_milestones where project_id=$1 order by starts_on, title', [tid])
const ready = async (tid) => (await q('select milestones_ready_at as r from pro_projects where id=$1', [tid]))[0]?.r || null
const view = (tid) => q(`select * from pro_current_milestones where project_id=$1 and tenant_id=$2 order by source->>'date', source->>'title'`, [tid, TENANT])
const move = (tid, opts) => PB.runOverProjects({ list: () => PB.projectIds({ readyColumn: 'milestones_ready_at', only: tid }), one: MS.moveOne, ...opts })
const bare = (list) => list.items.map(({ at, ...x }) => x)
const status = (n, code) => (e) => e.status === n && (code === undefined || e.code === code)
const TODAY = PMS.today(), D = (n) => PMS.addDays(TODAY, n)
const script = async (name, ...args) => {
  const r = await run(process.execPath, [`scripts/${name}.mjs`, ...args], { cwd: server, env: process.env }).catch((e) => e)
  assert.equal(r.code ?? 0, 0, r.stderr)
  return { out: r.stdout, ...JSON.parse(r.stdout.trim().split('\n').filter((l) => l.includes('"script"')).at(-1)) }
}
const noModel = async () => { throw new Error('모델을 부르면 안 된다') }

// an old project's history as the old server left it: filled from a message, a person's item, one finished, one change taken back
async function oldProject(u, tid, { member = null } = {}) {
  const m1 = await say(tid, '시범은 다음 달에 시작하고 보고는 그 뒤에요. 비밀 인용 하나')
  const mail = crypto.randomUUID()
  const t0 = Date.now() - 5 * 86400000, at = (h) => new Date(t0 + h * 3600000).toISOString()
  const start = { id: 'a1b2c3d4', title: '시범 운영 시작', date: D(20), kind: 'event', confidence: 0.85, from: { messageId: m1, text: '비밀 인용 하나' }, by: 'assistant', at: at(0) }
  const report = { id: 'b1b2c3d4', title: '넓힐지 정하는 보고', date: D(40), end: D(42), kind: 'due', from: { mail, text: '견적 안내' }, by: 'assistant', at: at(0) }
  const kick = { id: 'c1b2c3d4', title: '착수 회의', date: D(-3), kind: 'event', by: 'person', pinned: true, createdBy: member?.id || u.id, at: at(1) }
  const wrong = { id: 'd1b2c3d4', title: '잘못 넣은 것', date: D(9), kind: 'due', by: 'person', pinned: true, createdBy: u.id, at: at(3) }
  const doc = (items, h, change) => ({ v: 1, items, upTo: m1, updatedAt: at(h), editedBy: change.by, change: { at: at(h), added: [], removed: [], changed: [], ...change } })
  const r0 = await noteRow(tid, doc([start, report], 0, { kind: 'fill', by: 'assistant', text: '마일스톤을 채웠어요: 시범 운영 시작 외 1개', added: [start, report] }), at(0))
  const r1 = await noteRow(tid, doc([kick, start, report], 1, { kind: 'add', by: 'person', who: member?.id || u.id, text: '마일스톤에 넣었어요: 착수 회의', prevId: r0, added: [kick] }), at(1))
  const done = { ...kick, done: true }
  const r2 = await noteRow(tid, doc([done, start, report], 2, { kind: 'edit', by: 'person', who: u.id, text: '마일스톤을 완료했어요: 착수 회의', prevId: r1, changed: [{ before: kick, after: done }] }), at(2))
  const r3 = await noteRow(tid, doc([done, wrong, start, report], 3, { kind: 'add', by: 'person', who: u.id, text: '마일스톤에 넣었어요: 잘못 넣은 것', prevId: r2, added: [wrong], reverted: true }), at(3))
  const r4 = await noteRow(tid, doc([done, start, report], 4, { kind: 'revert', by: 'person', who: u.id, text: '되돌렸어요: 마일스톤에 넣었어요: 잘못 넣은 것', prevId: r3, of: r3, removed: [wrong] }), at(4))
  const [chip] = await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','chip',$2) returning id`, [tid, { icon: 'calendar', text: '마일스톤을 완료했어요: 착수 회의', milestoneChange: { rowId: r2, prevId: r1, kind: 'edit', who: u.id } }])
  return { m1, mail, rowIds: [r0, r1, r2, r3, r4], doneAt: at(2), chip: chip.id }
}

test('MSS-I-01 옮기기: 앞과 같은 목록 · 기록 · 여러 번 돌려도 같다', { skip }, async () => {
  const u = await person('윤가람'), m = await person('정하윤')
  const tid = await room(u)
  await join(tid, m, u)
  const old = await oldProject(u, tid, { member: m })
  const before = await PMS.rowOf(u.id, tid)
  const dry = await script('project-move-milestones', '--dry-run', '--project', tid)
  assert.deepEqual([dry.dryRun, dry.counts], [true, { moved: 1 }])
  assert.ok(!/시범|착수|윤가람/.test(dry.out), '이름은 찍지 않는다')
  assert.deepEqual([(await rows(tid)).length, await ready(tid)], [0, null], '--dry-run 은 아무것도 남기지 않는다')
  assert.deepEqual((await script('project-move-milestones', '--project', tid)).counts, { moved: 1 })
  const now = await PMS.rowOf(u.id, tid)
  assert.deepEqual(now.list.items, before.list.items, '목록은 한 칸도 바뀌지 않는다')
  assert.equal(now.list.upTo, old.m1)
  const rs = await rows(tid)
  assert.deepEqual(rs.map((r) => [r.legacy_key, r.tenant_id]), [['c1b2c3d4', TENANT], ['a1b2c3d4', TENANT], ['b1b2c3d4', TENANT]])
  assert.equal(rs[0].done_at.toISOString(), old.doneAt, '끝낸 때 = 끝냈다고 한 변경의 때')
  const ev = await q('select source_kind, message_id, mail_owner, mail_id, quote, tenant_id from pro_project_evidence where project_id=$1 order by source_kind', [tid])
  assert.deepEqual(ev, [{ source_kind: 'mail', message_id: null, mail_owner: u.id, mail_id: old.mail, quote: '견적 안내', tenant_id: TENANT },
    { source_kind: 'message', message_id: old.m1, mail_owner: null, mail_id: null, quote: '비밀 인용 하나', tenant_id: TENANT }])
  // the history: the same lines, newest first; told, not taken back
  const h = await PMS.historyOf(tid)
  assert.deepEqual(h.map((x) => [x.kind, x.by, x.reverted, x.revertable, x.current]), [['revert', 'person', false, false, true], ['add', 'person', true, false, false],
    ['edit', 'person', false, false, false], ['add', 'person', false, false, false], ['fill', 'assistant', false, false, false]])
  assert.equal(h[2].text, '마일스톤을 완료했어요: 착수 회의')
  const { changes } = await changesFor(u.id, tid, old.rowIds)
  assert.deepEqual(changes.map((c) => c.legacyRowId).sort(), [...old.rowIds].sort(), '옛 칩은 옛 행의 id 로 글을 찾는다')
  assert.equal((await q('select by_user from pro_project_changes where legacy_row_id=$1', [old.rowIds[1]]))[0].by_user, m.id)
  // again: nothing
  const snap = async () => JSON.stringify([await rows(tid), await q('select * from pro_project_changes where project_id=$1 order by id', [tid]), await q('select * from pro_projects where id=$1', [tid]), await notes(tid)])
  const s = await snap()
  assert.deepEqual((await move(tid)).counts, {}, '두 번째는 볼 것이 없다')
  assert.equal(await PS.withProject(tid, (tx) => MS.moveOne(tx)), 'already')
  assert.equal(await snap(), s)
  assert.equal((await notes(tid)).length, 5, '옛 행은 남는다')
  // a project with no list yet: left as it is — its first opening fills it
  const none = await room(u, '목록이 없는 것')
  assert.deepEqual((await move(none)).counts, { nothing: 1 })
  assert.equal(await ready(none), null)
  assert.equal(await PMS.rowOf(u.id, none), null)
})

test('MSS-I-02 알림: 옮기기 앞뒤로 끊기지 않는다', { skip }, async () => {
  const u = await person('한서준'), m = await person('정하윤'), invited = await person('윤가람')
  const tid = await room(u)
  await join(tid, m, u); await join(tid, invited, u, 'invited')
  await oldProject(u, tid)
  const plans = () => q(`select id, version, status, source, participants from pro_agenda_items where tenant_id=$1 and source->>'project'=$2 order by source->>'date', source->>'title'`, [TENANT, tid])
  const due = (id) => q('select user_id, slot, due_at, version from pro_agenda_reminders where item_id=$1 and sent_at is null and cancelled_at is null order by user_id, slot, due_at', [id])
  const readable = async (p) => (await currentRows(await q('select * from pro_agenda_items where id=$1', [p.id]), m.id)).length
  await syncMilestones()
  const p0 = await plans()
  assert.deepEqual(p0.map((p) => [p.source.milestone, p.status]), [['a1b2c3d4', 'active'], ['b1b2c3d4', 'active']], '끝낸 것은 알림이 없다')
  assert.deepEqual([...p0[0].participants].sort(), [u.id, m.id].sort(), '주인과 수락한 사람(초대만 받은 사람은 아니다)')
  const d0 = await due(p0[0].id), v0 = await view(tid)
  assert.ok(d0.length >= 2)
  await move(tid)
  assert.deepEqual(await view(tid), v0, '뷰의 줄이 그대로')
  await syncMilestones()
  assert.deepEqual(await plans(), p0, '약속의 id · 판 · 출처가 그대로')
  assert.deepEqual(await due(p0[0].id), d0, '걸어 둔 알림이 그대로')
  assert.equal(await readable(p0[0]), 1)
  // it goes out after the move, once to each, and opens the project
  const told = []
  const dueAt = new Date(Math.min(...d0.map((r) => +new Date(r.due_at))) + 1000)
  const sent = await fireDue({ now: dueAt, deps: { memberHere: async () => true, notifyUser: async (uid, n) => { told.push({ uid, ...n }) } } })
  // (the other tests' projects are this company's too: only this one's plan)
  assert.deepEqual(sent.filter((x) => x.item === p0[0].id).map((x) => x.outcome), ['sent', 'sent'])
  assert.deepEqual(told.filter((x) => JSON.stringify(x).includes(tid)).map((x) => x.uid).sort(), [u.id, m.id].sort(), '저마다 한 번, 그 프로젝트를 가리킨다')
  // a new item, by a member: its plan is keyed by the row's id
  const add = await PMS.addItem(m.id, tid, { title: '현장 점검', date: D(12), kind: 'event' })
  await syncMilestones()
  const fresh = (await plans()).find((p) => p.source.title === '현장 점검')
  assert.equal(fresh.source.milestone, add.item.id)
  assert.equal((await rows(tid)).find((r) => r.title === '현장 점검').id, add.item.id, '새 항목의 id 는 행의 id')
  assert.ok((await due(fresh.id)).length >= 2)
  // a moved item changed on the panel: the same plan, another version
  await PMS.editItem(u.id, tid, 'a1b2c3d4', { date: D(22) })
  await syncMilestones()
  const p1 = (await plans()).find((p) => p.id === p0[0].id)
  assert.deepEqual([p1.source.date, p1.status, p1.version], [D(22), 'changed', p0[0].version + 1])
  // done · taken out: stopped. Taken back: on again
  await PMS.editItem(u.id, tid, 'a1b2c3d4', { done: true })
  const out = await PMS.removeItem(u.id, tid, add.item.id)
  await syncMilestones()
  const st = async () => Object.fromEntries((await plans()).map((p) => [p.source.title, p.status]))
  assert.deepEqual(await st(), { '현장 점검': 'cancelled', '시범 운영 시작': 'cancelled', '넓힐지 정하는 보고': 'active' })
  assert.deepEqual([await due(fresh.id), await due(p0[0].id)], [[], []])
  assert.equal(await readable(fresh), 0)
  await PMS.revert(u.id, tid, out.rowId)
  await PMS.editItem(u.id, tid, 'a1b2c3d4', { done: false })
  await syncMilestones()
  assert.deepEqual(await st(), { '현장 점검': 'changed', '시범 운영 시작': 'changed', '넓힐지 정하는 보고': 'active' })
  assert.equal((await plans()).length, 3, '되돌려도 새 약속이 생기지 않는다')
  // the trash and back
  await RT.trashProject(u, tid)
  await syncMilestones()
  assert.ok((await plans()).every((p) => p.status === 'cancelled'))
  await assert.rejects(PMS.addItem(u.id, tid, { title: '휴지통에서', date: D(3) }), status(404))
  await RT.restoreProject(u, tid)
  await syncMilestones()
  assert.ok((await plans()).every((p) => p.status === 'changed'))
  // off the project: no longer theirs
  await q('delete from pro_project_members where thread_id=$1 and user_id=$2', [tid, m.id])
  await syncMilestones()
  assert.ok((await plans()).every((p) => p.participants.length === 1 && p.participants[0] === u.id))
})

test('MSS-I-03 내보내기: 옛 서버가 읽는 행 하나, 다시 옮겨도 같다', { skip }, async () => {
  const u = await person('정하윤')
  const tid = await room(u)
  await oldProject(u, tid)
  await move(tid)
  const added = await PMS.addItem(u.id, tid, { title: '새 서버에서 넣은 것', date: D(15), end: D(16), kind: 'due' })
  await PMS.removeItem(u.id, tid, 'b1b2c3d4')
  const want = (await PMS.rowOf(u.id, tid)).list
  await syncMilestones()
  const plan = async () => (await q(`select id, version, status, source->>'milestone' as m from pro_agenda_items where tenant_id=$1 and source->>'title'='새 서버에서 넣은 것' and source->>'project'=$2`, [TENANT, tid]))
  const p0 = await plan()
  assert.equal(p0[0].m, added.item.id)
  const n0 = (await notes(tid)).length
  assert.deepEqual((await script('project-export-milestones', '--dry-run', '--project', tid)).counts, { exported: 1 })
  assert.equal((await notes(tid)).length, n0)
  assert.deepEqual((await script('project-export-milestones', '--project', tid)).counts, { exported: 1 })
  assert.equal(await ready(tid), null)
  const ns = await notes(tid)
  assert.equal(ns.length, n0 + 1, '행 하나')
  // what the old server's reader took: 8-character ids only, the newest row
  assert.ok(ns[0].doc.items.every((x) => /^[0-9a-f]{8}$/.test(x.id)), '옛 서버가 아는 id')
  const strip = (items) => items.map(({ id, ...x }) => x)
  assert.deepEqual(strip(ns[0].doc.items), strip(want.items), '같은 목록')
  assert.equal(ns[0].doc.upTo, want.upTo)
  // the plan made from the new item goes on under its new id: nothing cancelled, nothing told twice
  await syncMilestones()
  const p1 = await plan()
  assert.deepEqual([p1.length, p1[0].id, p1[0].version, p1[0].status], [1, p0[0].id, p0[0].version, p0[0].status])
  assert.equal(p1[0].m, ns[0].doc.items.find((x) => x.title === '새 서버에서 넣은 것').id)
  assert.deepEqual((await script('project-export-milestones', '--project', tid)).counts, {}, '두 번째는 할 것이 없다')
  // the old server went on: one item moved a day, one added, one gone — and the new server again
  const doc = ns[0].doc
  const items = doc.items.filter((x) => x.id !== 'c1b2c3d4').map((x) => (x.id === 'a1b2c3d4' ? { ...x, date: D(21) } : x)).concat({ id: 'e1b2c3d4', title: '옛 서버에서 넣은 것', date: D(30), kind: 'event', by: 'person', pinned: true })
  await noteRow(tid, { ...doc, items, change: { kind: 'edit', by: 'person', who: u.id, at: new Date().toISOString(), text: '옛 서버에서 고침', added: [], removed: [], changed: [] } })
  const count = (await rows(tid)).length
  assert.deepEqual((await move(tid)).counts, { moved: 1 })
  assert.deepEqual((await PMS.rowOf(u.id, tid)).list.items.map((x) => [x.id, x.title, x.date]), [[p1[0].m, '새 서버에서 넣은 것', D(15)], ['a1b2c3d4', '시범 운영 시작', D(21)], ['e1b2c3d4', '옛 서버에서 넣은 것', D(30)]])
  assert.equal((await rows(tid)).length, count + 1, '있던 행을 그대로 쓴다')
  assert.equal((await q('select count(*)::int as n from pro_project_changes where project_id=$1 and legacy_row_id is not null', [tid]))[0].n, 6, '옛 기록은 한 번씩만')
  // a change made before the round trip is still taken back: its item is found by the id it has now
  await PMS.revert(u.id, tid, (await q(`select id from pro_project_changes where project_id=$1 and kind='add' and legacy_row_id is null`, [tid]))[0].id)
  assert.ok(!(await PMS.rowOf(u.id, tid)).list.items.some((x) => x.title === '새 서버에서 넣은 것'))
})

test('MSS-I-04 아직 옮기지 않은 프로젝트: 읽기는 읽기만, 처음 고칠 때 옮긴다', { skip }, async () => {
  const u = await person('윤가람')
  const tid = await room(u)
  const old = await oldProject(u, tid)
  const got = await PMS.readFor(u.id, tid, { call: noModel })
  assert.deepEqual([got.items.length, got.filling, got.history.length], [3, undefined, 5])
  assert.ok(got.history.every((x) => !x.revertable))
  assert.deepEqual([await ready(tid), (await rows(tid)).length], [null, 0], '읽어도 옮기지 않는다')
  // a write refused: nothing moved either (one transaction)
  await assert.rejects(PMS.addItem(u.id, tid, { title: '시범 운영 시작', date: D(20) }), status(409))
  assert.deepEqual([await ready(tid), (await rows(tid)).length], [null, 0])
  const [a, b] = await Promise.all([PMS.addItem(u.id, tid, { title: '하나', date: D(5) }), PMS.addItem(u.id, tid, { title: '둘', date: D(6) })])
  assert.ok(a.item && b.item)
  assert.deepEqual((await PMS.rowOf(u.id, tid)).list.items.map((x) => x.title), ['착수 회의', '하나', '둘', '시범 운영 시작', '넓힐지 정하는 보고'])
  assert.equal((await notes(tid)).length, 5, '옛 행은 더 생기지 않는다')
  await assert.rejects(PMS.undoChip(u.id, tid, old.chip), status(409, 'moved_change'), '옮기기 전의 칩은 되돌리지 않는다')
  await assert.rejects(PMS.revert(u.id, tid, old.rowIds[2]), status(409, 'moved_change'))
  assert.deepEqual((await move(tid)).counts, {})
})

test('MSS-I-05 회사를 정하지 못한 프로젝트 · 다른 회사', { skip }, async () => {
  const u = await person('한서준', [TENANT, OTHER]), m = await person('정하윤')
  const tid = await oldRoom(u)
  await oldProject(u, tid)
  const got = await PMS.readFor(u.id, tid, { call: noModel })
  assert.deepEqual([got.items.length, got.history.length], [3, 5], '지금처럼 읽는다')
  assert.deepEqual([got.canAdd, /회사를 정해야 고칠 수 있어요/.test(got.blocked), got.items.map((x) => x.editable)], [false, true, [false, false, false]], '더하기도 고치기도 없다고 말한다')
  const no = status(409, 'company_undecided')
  await assert.rejects(PMS.addItem(u.id, tid, { title: '새 것', date: D(3) }), no)
  await assert.rejects(PMS.editItem(u.id, tid, 'a1b2c3d4', { date: D(3) }), no)
  await assert.rejects(PMS.removeItem(u.id, tid, 'a1b2c3d4'), no)
  await assert.rejects(PMS.revert(u.id, tid, (await notes(tid))[0].id), no)
  assert.equal(await PMS.update({ user: u, threadId: tid, call: noModel }), null)
  const said = await PMS.say({ user: u, threadId: tid, text: '보고를 하루 미뤄 줘', call: noModel })
  assert.deepEqual([said.work, /회사를 정해야/.test(said.chip.content.text)], [true, true], '까닭을 말하고 턴은 이어진다')
  const empty = await oldRoom(u, '목록도 없는 것')
  await say(empty, '다음 주에 회의가 있어요')
  assert.deepEqual([(await PMS.readFor(u.id, empty, { call: noModel })).filling, await PMS.fill({ user: u, threadId: empty, call: noModel })], [undefined, null], '채우지 않는다')
  assert.deepEqual((await move(tid)).counts, {}, '스크립트도 건드리지 않는다')
  assert.equal((await notes(tid)).length, 5)
  // seen by nobody new: someone of either company who is not in it
  await assert.rejects(PMS.readFor(m.id, tid), status(404))
  await assert.rejects(withTenant(OTHER, () => PMS.readFor(m.id, tid)), status(404))
  // a project of this company, asked for in the other one by its own owner: not there — not the old rows either
  const mine = await room(u, '한 회사의 것')
  await noteRow(mine, { v: 1, items: [{ id: 'a1b2c3d4', title: '옛 것', date: D(3), kind: 'due' }] })
  for (const step of ['옮기기 전', '옮긴 뒤']) {
    await withTenant(OTHER, async () => {
      await assert.rejects(PMS.readFor(u.id, mine, { call: noModel }), status(404), step)
      assert.equal(await PMS.rowOf(u.id, mine), null, step)
      assert.deepEqual(await PMS.historyOf(mine), [], step)
      await assert.rejects(PMS.addItem(u.id, mine, { title: '밖에서', date: D(3) }), status(404), step)
      assert.equal(await PMS.fill({ user: u, threadId: mine, call: noModel }), null, step)
      await assert.rejects(PMS.revert(u.id, mine, crypto.randomUUID()), status(404), step)
    })
    if (step === '옮기기 전') await PMS.addItem(u.id, mine, { title: '안에서', date: D(4) })
  }
  assert.deepEqual((await rows(mine)).map((r) => [r.title, r.tenant_id]), [['옛 것', TENANT], ['안에서', TENANT]])
})

test('MSS-I-06 두 서버가 함께 쓴다', { skip }, async () => {
  const u = await person('윤가람')
  const tid = await room(u)
  await noteRow(tid, { v: 1, items: [{ id: 'a1b2c3d4', title: '옛 것', date: D(1), kind: 'due' }] })
  const child = (body) => run(process.execPath, ['--input-type=module', '-e', `
    const PMS = await import('./lib/projectMilestones.js'); const { pool } = await import('./lib/supa.js')
    const [uid, tid] = ${JSON.stringify([u.id, tid])}; const say = (x) => console.log('RESULT ' + JSON.stringify(x))
    ${body}
    await pool.end(); process.exit(0)`], { cwd: server, env: process.env }).then((r) => JSON.parse(/^RESULT (.*)$/m.exec(r.stdout)[1]))
  const adds = (who) => child(`const out = await Promise.all(Array.from({ length: 6 }, (_, i) => PMS.addItem(uid, tid, { title: '${who} ' + i, date: PMS.addDays(PMS.today(), i + 2) }).then(() => 'ok', (e) => e.code || e.status || e.message)))
    out.push(await PMS.addItem(uid, tid, { title: '같은 것', date: PMS.addDays(PMS.today(), 30) }).then((r) => r.rowId || r.id, (e) => e.status)); say(out)`)
  const [a, b] = await Promise.all([adds('가'), adds('나')])
  assert.deepEqual([...a.slice(0, 6), ...b.slice(0, 6)], Array(12).fill('ok'))
  assert.equal([a[6], b[6]].filter((x) => x === 409).length, 1, '같은 것은 하나만')
  const list = (await PMS.rowOf(u.id, tid)).list.items
  assert.equal(list.length, 14, '하나도 잃지 않는다(옛 것도 한 번만 옮긴다)')
  assert.equal((await q(`select count(*)::int as n from pro_project_changes where project_id=$1 and subject='milestones'`, [tid]))[0].n, 13)
  const id = [a[6], b[6]].find((x) => x !== 409)
  const undo = () => child(`say(await PMS.revert(uid, tid, '${id}').then(() => 'ok', (e) => e.status))`)
  assert.deepEqual((await Promise.all([undo(), undo()])).sort(), [409, 'ok'])
  assert.equal((await PMS.rowOf(u.id, tid)).list.items.length, 13)
})

test('MSS-I-07 행은 남고, 되돌리면 그 행이 돌아온다', { skip }, async () => {
  const u = await person('정하윤'), m = await person('한서준')
  const tid = await room(u)
  await join(tid, m, u)
  const a = (await PMS.addItem(u.id, tid, { title: '점검', date: D(5) })).item
  const b = (await PMS.addItem(u.id, tid, { title: '점검', date: D(6) })).item
  // a goal's level hangs on the row (pro_project_milestone_targets)
  const [al] = await q(`insert into pro_project_alphas(tenant_id, project_id, area, title, ord, created_by_kind) values ($1,$2,'customer','기회',1,'person') returning id`, [TENANT, tid])
  const [s] = await q(`insert into pro_project_alpha_states(tenant_id, project_alpha_id, ord, name) values ($1,$2,1,'찾음') returning id`, [TENANT, al.id])
  await q('insert into pro_project_milestone_targets(tenant_id, milestone_id, project_alpha_id, project_alpha_state_id) values ($1,$2,$3,$4)', [TENANT, a.id, al.id, s.id])
  const gone = await PMS.removeItem(u.id, tid, a.id)
  assert.equal((await q('select removed_at from pro_project_milestones where id=$1', [a.id]))[0].removed_at instanceof Date, true)
  assert.equal((await q('select 1 from pro_project_milestone_targets where milestone_id=$1', [a.id])).length, 1)
  await assert.rejects(PMS.editItem(u.id, tid, a.id, { title: 'x' }), status(404))
  await PMS.revert(u.id, tid, gone.rowId)
  assert.deepEqual((await PMS.rowOf(u.id, tid)).list.items.map((x) => x.id), [a.id, b.id])
  assert.equal((await rows(tid)).length, 2)
  // both a day later, in one change: the first lands on the day the second leaves
  await PMS.say({ user: u, threadId: tid, text: '점검 둘 다 하루씩 미뤄 줘', call: async () => ({ change: [{ id: 'k1', date: D(6) }, { id: 'k2', date: D(7) }] }) })
  assert.deepEqual((await PMS.rowOf(u.id, tid)).list.items.map((x) => [x.id, x.date]), [[a.id, D(6)], [b.id, D(7)]])
  const last = (await PMS.historyOf(tid))[0]
  await PMS.revert(u.id, tid, last.id)
  assert.deepEqual((await PMS.rowOf(u.id, tid)).list.items.map((x) => [x.id, x.date]), [[a.id, D(5)], [b.id, D(6)]])
  // finished, opened again by mistake, taken back: the time it was finished comes back
  await PMS.editItem(u.id, tid, b.id, { done: true })
  const at = async () => (await q('select done_at from pro_project_milestones where id=$1', [b.id]))[0].done_at?.toISOString()
  const t0 = await at()
  assert.ok(t0)
  const open = await PMS.editItem(u.id, tid, b.id, { done: false })
  assert.equal(await at(), undefined)
  await PMS.undoChip(u.id, tid, open.chip.id)
  assert.equal(await at(), t0)
  // an item moved from the old rows answers to its row's id too
  const old = await room(u, '옛 것')
  await noteRow(old, { v: 1, items: [{ id: 'a1b2c3d4', title: '옛 항목', date: D(9), kind: 'due' }] })
  await move(old)
  const [r] = await rows(old)
  assert.equal((await PMS.editItem(u.id, old, r.id, { kind: 'event' })).item.id, 'a1b2c3d4')
  // who takes a change back: its maker and the owner; the chip says so to each
  const mine = await PMS.addItem(m.id, tid, { title: '자료 마감', date: D(8), kind: 'due' })
  const cid = mine.chip.content.projectChange.changeId
  const [stored] = await q('select content from pro_messages where id=$1', [mine.chip.id])
  assert.deepEqual(stored.content, { icon: 'calendar', projectChange: { changeId: cid } })
  const seen = async (who, id) => (await changesFor(who.id, tid, [id])).changes.map((c) => [c.text, c.revertable, c.reverted])
  const text = `한서준 님이 마일스톤에 넣었어요: ${PMS.dayLabel(D(8))} 자료 마감`
  assert.deepEqual([await seen(u, cid), await seen(m, cid)], [[[text, true, false]], [[text, true, false]]])
  assert.equal((await seen(m, open.rowId || open.id))[0][1], false, '남이 한 변경은 되돌릴 수 없다')
  await assert.rejects(PMS.revert(m.id, tid, open.id), status(403, 'not_yours'))
  await PMS.revert(m.id, tid, cid)
  assert.deepEqual(await seen(u, cid), [[text, false, true]])
  // another subject's change is not this module's to take back
  const other = await PS.withProject(tid, (tx) => PS.logChange(tx, { subject: 'principles', kind: 'set', byKind: 'person', byUser: u.id, summary: '목적', detail: { before: null } }))
  await assert.rejects(PMS.revert(u.id, tid, other.id), status(404))
})

test('MSS-I-08 메시지를 지우면 그 인용도 지워진다', { skip }, async () => {
  const u = await person('윤가람')
  const tid = await room(u)
  const words = `점검은 다음 주예요 ${rid}`
  const mid = await say(tid, words)
  await PMS.fill({ user: u, threadId: tid, call: async () => ({ milestones: [{ title: '점검', date: D(7), kind: 'event', from: 'm1', confidence: 0.9 }] }) })
  const it = (await PMS.rowOf(u.id, tid)).list.items[0]
  assert.deepEqual(it.from, { messageId: mid, text: words })
  const out = await PMS.removeItem(u.id, tid, it.id)
  const back = await PMS.revert(u.id, tid, out.rowId)
  assert.deepEqual(back.items[0].from, { messageId: mid, text: words }, '되돌리면 근거도')
  const gone = await PMS.removeItem(u.id, tid, it.id)
  await q('delete from pro_messages where id=$1', [mid])
  const again = await PMS.revert(u.id, tid, gone.rowId)
  assert.deepEqual([again.items[0].title, again.items[0].from], ['점검', undefined], '항목은 남고 근거는 없다')
  for (const t of ['pro_project_milestones', 'pro_project_evidence', 'pro_project_changes', 'pro_projects']) {
    assert.equal((await q(`select 1 from ${t} x where ${t === 'pro_projects' ? 'id' : 'project_id'}=$1 and x::text like $2`, [tid, `%${words}%`])).length, 0, t)
  }
})

test('MSS-I-09 옛 행 지우기: 30일 뒤, 모두 옮겨졌을 때만', { skip }, async () => {
  const u = await person('한서준')
  const tid = await room(u)
  await oldProject(u, tid)
  const purge = async (...a) => (await script('project-purge-milestone-notes', '--project', tid, ...a)).counts
  assert.deepEqual(await purge(), { not_moved: 1 })
  await move(tid)
  assert.deepEqual(await purge(), { too_soon: 1 })
  await q(`update pro_projects set milestones_ready_at = now() - interval '31 days' where id=$1`, [tid])
  assert.deepEqual(await purge(), { not_covered: 1 }, '옮긴 뒤에 적힌 옛 행이 있으면 남긴다')
  await q(`update pro_messages set created_at = created_at - interval '40 days' where thread_id=$1 and kind='note'`, [tid])
  assert.deepEqual(await purge('--dry-run'), { purged: 1 })
  assert.equal((await notes(tid)).length, 5)
  const before = bare((await PMS.rowOf(u.id, tid)).list)
  assert.deepEqual(await purge(), { purged: 1 })
  assert.deepEqual([(await notes(tid)).length, bare((await PMS.rowOf(u.id, tid)).list)], [0, before])
  assert.deepEqual(await purge(), {})
})
