// 프로젝트 원칙의 저장(lib/projectNoteStore.js) — 실제 Postgres 에서 (change project-goals-alignment, data-model.md 3.0 · 3.4 · 5 · 7). 모델은 부르지 않는다.
//   PNS-I-01 옮기기: 스크립트 --dry-run 은 수만 · 옮긴 뒤의 계획과 프롬프트 글(noteText)이 앞과 같다 · 기록 · 두 번 돌려도 같다 · 옛 기록은 되돌리지 않는다
//   PNS-I-02 내보내기: 옛 서버가 읽는 행 하나가 지금의 계획과 같다 · 옛 서버가 고친 것까지 다시 옮긴다
//   PNS-I-03 아직 옮기지 않은 프로젝트: 읽기는 쓰지 않는다 · 처음 고칠 때 같은 트랜잭션에서 옮긴다 · 실패하면 옮기지 않은 그대로 · 옛 칩의 되돌리기는 409
//   PNS-I-04 회사를 정하지 못한 프로젝트: 읽기만, 고치면 409 company_undecided · 다른 회사의 프로젝트는 보이지 않고 고칠 수 없다
//   PNS-I-05 두 서버(프로세스)가 함께: 잃는 것이 없고, 되돌리기는 한 번
//   PNS-I-06 되돌리기: 가장 새 것 · 뒤에 다른 변경이 있는 것 · 칩은 changeId 만 갖고, 글은 기록에서 · 주인만
//   PNS-I-07 습관: 사람이 뺀 것은 habitsOff — 다시 배우지 않고, 다시 넣으면 그 행이 돌아온다 · 행은 지우지 않는다
//   PNS-I-08 메시지를 지우면 바뀐 기록에 그 글이 남지 않는다
//   PNS-I-09 옛 행 지우기: 30일 전 · 기록에 없는 것이 있으면 남긴다
// Run: cd server && node --test --test-concurrency=1 --experimental-test-module-mocks --test-timeout=180000 test/projectNoteStore.integration.test.js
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
const TENANT = `pn-store-${rid}`, OTHER = `pn-other-${rid}`
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, { PRO_BACKGROUND: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: `other.localhost=${OTHER}`, PRO_ONTOLOGY_BOLT_URL: '', PRO_CONTEXT_ROUTER_URL: '',
  PRO_MEMENTO_URL: 'http://127.0.0.1:9', PRO_JUDGE_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9', PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off' })

const { q, pool } = await import('../lib/supa.js')
const { withTenant } = await import('../lib/tenant.js')
const PS = await import('../lib/projectStore.js')
const PB = await import('../lib/projectBackfill.js')
const N = await import('../lib/projectNote.js')
const ST = await import('../lib/projectNoteStore.js')
const { changesFor } = await import('../routes/projectChanges.js')
const [there] = await q(`select to_regclass('public.pro_project_principles') as t`).catch(() => [null])
const skip = !there ? 'no database' : !there.t && '096_project_goals is not applied here'

const people = []
after(async () => {
  const ids = people.map((u) => u.id)
  await q('delete from pro_threads where user_id = any($1::uuid[])', [ids]).catch(() => {})
  for (const t of ['pro_team_members', 'users']) await q(`delete from ${t} where tenant_id = any($1)`, [[TENANT, OTHER]]).catch(() => {})
  await q('delete from pro_profile where user_id = any($1::uuid[])', [ids]).catch(() => {})
  await q('delete from tenants where id = any($1)', [[TENANT, OTHER]]).catch(() => {})
  await pool.end()
})
async function person(name, tenants = [TENANT]) {
  const u = { id: crypto.randomUUID(), name }
  u.email = `pns-${u.id.slice(0, 8)}@lite.example`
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
const say = async (tid, text) => (await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'user','text',$2) returning id`, [tid, { text }]))[0].id
const noteRow = async (tid, doc, at = null) => (await q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,'system','note',$2,coalesce($3::timestamptz, clock_timestamp())) returning id`, [tid, { projectNote: doc }, at]))[0].id
const notes = (tid) => q(`select id, content->'projectNote' as doc from pro_messages where thread_id=$1 and kind='note' and content ? 'projectNote' order by created_at desc, id desc`, [tid])
const rows = (tid) => q('select * from pro_project_principles where project_id=$1 order by kind, ord, id', [tid])
const changes = (tid) => q(`select * from pro_project_changes where project_id=$1 and subject='principles' order by at, id`, [tid])
const ready = async (tid) => (await q('select principles_ready_at as r from pro_projects where id=$1', [tid]))[0]?.r || null
const move = (tid, opts) => PB.runOverProjects({ list: () => PB.projectIds({ readyColumn: 'principles_ready_at', only: tid }), one: ST.movePrinciples, ...opts })
const texts = (l) => l.map((x) => x.text)
// the plan as every reader has it: without when it was written and by whom
const bare = ({ updatedAt: _u, editedBy: _e, ...n }) => n
const status = (n, code) => (e) => e.status === n && (code === undefined || e.code === code)
const script = async (name, ...args) => {
  const r = await run(process.execPath, [`scripts/${name}.mjs`, ...args], { cwd: server, env: process.env }).catch((e) => e)
  assert.equal(r.code ?? 0, 0, r.stderr)
  return { out: r.stdout, ...JSON.parse(r.stdout.trim().split('\n').filter((l) => l.includes('"script"')).at(-1)) }
}
const change = (o) => ({ kind: 'edit', by: 'person', intent: null, added: {}, removed: {}, ...o })

// an old project's rows as the old server left them: filled, a principle said in chat, one taken back, a habit learned and another taken out
async function oldProject(u, tid) {
  const m1 = await say(tid, '앞으로 견적은 비밀 인용 하나로 지켜 주세요')
  const t0 = Date.now() - 5 * 86400000, at = (h) => new Date(t0 + h * 3600000).toISOString()
  const base = { v: 1, intent: '견적 답변을 하루 안에 보낸다', intentPinned: true, deliverables: [{ text: '견적 자동화 화면' }],
    tools: [{ name: '견적 시스템', kind: 'service', ref: '', how: '단가를 찾는다', why: '단가표가 거기 있다', how_to_apply: '견적을 낼 때', modified: at(0), pinned: true }, { name: '이음시트', kind: 'app', ref: 'ieumsheet', how: '' }],
    constraints: [{ text: '단가는 원가 아래로 내리지 않는다', pinned: true }], decisions: [{ text: '시범은 두 달만 한다' }],
    habits: [{ text: '로그인 창은 닫는다', site: 'quote.example', how: 'approved', by: u.id, at: at(0), task: 'task-1', why: '늘 뜬다', how_to_apply: '처음 열 때', modified: at(0) }, { text: '파일은 PDF 로 받는다' }],
    habitsOff: [{ text: '광고를 누른다', site: 'quote.example' }], upTo: m1 }
  const doc = (n, h, c) => ({ ...n, updatedAt: at(h), editedBy: c.by, change: { at: at(h), intent: null, added: {}, removed: {}, ...c } })
  const r0 = await noteRow(tid, doc(base, 0, { kind: 'backfill', by: 'assistant', text: '프로젝트 원칙을 채웠어요: 견적 답변', prevId: null }), at(0))
  const two = { ...base, constraints: [...base.constraints, { text: '금요일에는 보내지 않는다', pinned: true }] }
  const r1 = await noteRow(tid, doc(two, 1, { kind: 'add', by: 'assistant', from: { messageId: m1, text: '비밀 인용 하나' }, text: '원칙에 넣었어요: 금요일에는 보내지 않는다', added: { constraints: ['금요일에는 보내지 않는다'] }, prevId: r0 }), at(1))
  const r2 = await noteRow(tid, doc(base, 2, { kind: 'revert', by: 'person', of: r1, text: '되돌렸어요: 원칙에 넣었어요: 금요일에는 보내지 않는다', removed: { constraints: ['금요일에는 보내지 않는다'] }, prevId: r1 }), at(2))
  const [chip] = await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','chip',$2) returning id`, [tid, { icon: 'plan', text: '원칙에 넣었어요: 금요일에는 보내지 않는다', planChange: { rowId: r1, prevId: r0 } }])
  return { m1, base, rowIds: [r0, r1, r2], chip: chip.id }
}

test('PNS-I-01 옮기기: 모두가 읽는 계획이 앞과 같고, 여러 번 돌려도 같다', { skip }, async () => {
  const u = await person('윤가람')
  const tid = await room(u)
  const o = await oldProject(u, tid)
  const before = await N.noteRow(u.id, tid)
  const heard = N.noteText(before.note)
  assert.ok(heard.includes('견적 답변을 하루 안에 보낸다'))
  const dry = await script('project-move-principles', '--dry-run', '--project', tid)
  assert.ok(!dry.out.includes('비밀 인용') && !dry.out.includes('윤가람'), '수만 찍는다')
  assert.equal(await ready(tid), null)
  assert.equal((await rows(tid)).length, 0)
  await script('project-move-principles', '--project', tid)
  assert.ok(await ready(tid))
  const now = await N.noteRow(u.id, tid)
  assert.deepEqual(bare(now.note), bare(before.note), '옮긴 계획은 앞과 같다')
  assert.equal(N.noteText(now.note), heard, '프롬프트에 들어가는 글도 그대로')
  assert.equal(now.oldId, o.rowIds[2])
  const c = await changes(tid)
  assert.deepEqual(c.map((x) => x.legacy_row_id), o.rowIds)
  assert.deepEqual(c.map((x) => x.kind), ['backfill', 'add', 'revert'])
  assert.equal(c[1].from_message_id, o.m1)
  assert.equal(c[2].reverts_id, c[1].id)
  assert.ok(!JSON.stringify(c).includes('비밀 인용'), '메시지의 글은 기록에 옮기지 않는다')
  // again: nothing more
  await script('project-move-principles', '--project', tid)
  await PB.overProject(tid, ST.movePrinciples)
  assert.deepEqual(await changes(tid), c)
  assert.equal((await notes(tid)).length, 3, '옛 행은 그대로')
  // the history tells them, none can be taken back; an old chip neither
  const s = await N.getNote(u.id, tid)
  assert.equal(s.history.length, 3)
  assert.ok(s.history.every((h) => !h.revertable))
  await assert.rejects(N.revertChange(u.id, tid, c[0].id), status(409, 'moved_change'))
  await assert.rejects(N.undoChange(u.id, tid, o.chip), status(409, 'moved_change'))
})

test('PNS-I-02 내보내기: 옛 서버가 읽는 행 하나 · 옛 서버가 고친 것까지 다시 옮긴다', { skip }, async () => {
  const u = await person('정하윤')
  const tid = await room(u)
  await oldProject(u, tid)
  await move(tid)
  const next = N.applyOn((await N.noteRow(u.id, tid)).note, { added: { decisions: ['보고는 월요일에 한다'] }, removed: {} }, { pin: true })
  await N.saveNote(u.id, tid, next, { editedBy: 'person', change: change({ text: '직접 고쳤어요: 보고는 월요일에 한다', added: { decisions: ['보고는 월요일에 한다'] } }) })
  const now = await N.noteRow(u.id, tid)
  await script('project-export-principles', '--dry-run', '--project', tid)
  assert.equal((await notes(tid)).length, 3)
  await script('project-export-principles', '--project', tid)
  assert.equal(await ready(tid), null)
  // the old server's own reader: the newest note row, normalized
  const [row] = await notes(tid)
  assert.deepEqual(bare(ST.inShape(row.doc)), bare(now.note))
  assert.equal(row.doc.change.text, '직접 고쳤어요: 보고는 월요일에 한다')
  assert.deepEqual(bare((await N.noteRow(u.id, tid)).note), bare(now.note), '이 서버도 그 행을 읽는다')
  await script('project-export-principles', '--project', tid)
  assert.equal((await notes(tid)).length, 4, '두 번 내보내도 행은 하나')
  // the old server writes, then the project moves again
  await noteRow(tid, { ...row.doc, decisions: [{ text: '옛 서버가 정한 것' }], change: change({ text: '직접 고쳤어요: 옛 서버가 정한 것', at: new Date().toISOString() }) })
  await move(tid)
  const again = await N.noteRow(u.id, tid)
  assert.deepEqual(texts(again.note.decisions), ['옛 서버가 정한 것'])
  assert.deepEqual(again.note.habitsOff, now.note.habitsOff)
  const own = (await changes(tid)).map((x) => x.legacy_row_id).filter(Boolean)
  assert.equal(new Set(own).size, own.length, '옛 행마다 기록은 하나')
})

test('PNS-I-03 아직 옮기지 않은 프로젝트: 읽기는 쓰지 않고, 처음 고칠 때 함께 옮긴다', { skip }, async () => {
  const u = await person('한서준')
  const tid = await room(u)
  const o = await oldProject(u, tid)
  const s = await N.getNote(u.id, tid)
  assert.equal(s.id, o.rowIds[2])
  assert.equal(s.history.length, 3)
  assert.ok(s.history.every((h) => !h.revertable))
  assert.equal(s.readOnly, undefined)
  await N.noteRow(u.id, tid)
  assert.equal(await ready(tid), null)
  assert.equal((await changes(tid)).length, 0)
  // a write that fails leaves it as it was
  await assert.rejects(PS.withProject(tid, async (tx) => { await ST.openPlan(tx); throw new Error('도중에') }), /도중에/)
  assert.equal(await ready(tid), null)
  assert.equal((await rows(tid)).length, 0)
  // the sheet, opened on the old row
  const r = await N.editNote(u.id, tid, { note: { ...s.note, decisions: [...s.note.decisions, { text: '처음 고친 것' }] }, baseId: s.id })
  assert.equal(r.merged, false, '같은 판을 연 시트다')
  assert.deepEqual(texts(r.note.decisions), ['시범은 두 달만 한다', '처음 고친 것'])
  assert.deepEqual(r.note.habitsOff, o.base.habitsOff)
  assert.ok(await ready(tid))
  assert.equal((await changes(tid)).length, 4)
  assert.equal((await notes(tid)).length, 3, '새 note 행은 없다')
  // a project of no plan yet: nothing moved, its first turn fills it
  const empty = await room(u)
  assert.equal(await PB.overProject(empty, ST.movePrinciples), 'nothing')
  assert.equal(await N.noteRow(u.id, empty), null)
})

test('PNS-I-04 회사를 정하지 못한 프로젝트는 읽기만 · 다른 회사의 것은 보이지 않는다', { skip }, async () => {
  const u = await person('두 회사 사람', [TENANT, OTHER])
  const tid = await oldRoom(u)
  await noteRow(tid, { v: 1, intent: '옛 목적', constraints: [{ text: '옛 지킬 것', pinned: true }], change: change({ text: '원칙을 채웠어요' }) })
  const s = await N.getNote(u.id, tid)
  assert.equal(s.note.intent, '옛 목적')
  assert.equal(s.readOnly, true)
  assert.ok(s.readOnlyWhy)
  for (const f of [() => N.editNote(u.id, tid, { note: { intent: '새 목적' }, baseId: s.id }), () => N.saveNote(u.id, tid, N.normalize({ intent: '새 목적' })),
    () => N.revertChange(u.id, tid, s.id), () => N.addPrinciple({ user: u, threadId: tid, text: '새 원칙' })]) await assert.rejects(f(), status(409, 'company_undecided'))
  assert.equal((await N.addHabit({ userId: u.id, threadId: tid, text: '배운 것', site: 'a.example' }).catch((e) => ({ status: e.status })))?.status, 409)
  assert.equal((await notes(tid)).length, 1)
  assert.equal((await q('select 1 from pro_projects where id=$1', [tid])).length, 0)
  // someone else, of the other company: not there
  const x = await person('다른 회사 사람', [OTHER])
  await withTenant(OTHER, async () => {
    await assert.rejects(N.getNote(x.id, tid), status(404))
    assert.equal(await N.noteRow(x.id, tid), null)
  })
  // a project of this company, opened by the same person from the other one
  const mine = await room(u)
  await N.saveNote(u.id, mine, N.normalize({ intent: '이 회사의 목적' }), { change: change({ text: '넣었어요' }) })
  const [ch] = await changes(mine)
  await withTenant(OTHER, async () => {
    assert.equal(await N.noteRow(u.id, mine), null)
    assert.equal(await ST.planRow(mine), null)
    assert.ok(!(await ST.plansOf(u.id)).some((p) => p.thread === mine))
    await assert.rejects(N.getNote(u.id, mine), status(409))
    await assert.rejects(N.editNote(u.id, mine, { note: { intent: '가로챔' } }), status(409))
    await assert.rejects(N.revertChange(u.id, mine, ch.id), status(409))
    assert.deepEqual(await PS.changesByIds(mine, [ch.id]), [])
  })
  assert.ok((await ST.plansOf(u.id)).some((p) => p.thread === mine))
  assert.equal((await N.noteRow(u.id, mine)).note.intent, '이 회사의 목적')
})

test('PNS-I-05 두 서버(프로세스)가 함께 고쳐도 잃는 것이 없고 되돌리기는 한 번', { skip }, async () => {
  const u = await person('윤가람')
  const tid = await room(u)
  await oldProject(u, tid)
  const child = (code) => run(process.execPath, ['--input-type=module', '-e', `
    const { pool } = await import('./lib/supa.js'); const N = await import('./lib/projectNote.js')
    const user = { id: '${u.id}' }, threadId = '${tid}'
    ${code}
    await pool.end()`], { cwd: server, env: process.env })
  // (three each: a list holds six)
  const adds = (who) => child(`for (let i = 0; i < 3; i++) await N.addPrinciple({ user, threadId, text: '${who} 습관 ' + i, to: 'decisions' })`)
  await Promise.all([adds('첫째'), adds('둘째')])
  const got = texts((await N.noteRow(u.id, tid)).note.decisions)
  for (const who of ['첫째', '둘째']) for (let i = 0; i < 3; i++) assert.ok(got.includes(`${who} 습관 ${i}`), `${who} ${i}`)
  const c = await changes(tid)
  assert.equal(c.length, 3 + 6, '옮긴 셋은 한 번만, 쓴 것마다 하나')
  assert.equal(c.filter((x) => x.legacy_row_id).length, 3)
  const id = c.at(-1).id
  const undo = () => child(`await N.revertChange(user.id, threadId, '${id}').then(() => console.log('undone'), (e) => console.log('refused', e.status))`)
  const said = (await Promise.all([undo(), undo()])).map((r) => r.stdout)
  assert.equal(said.filter((s) => /^undone$/m.test(s)).length, 1, said.join())
  assert.equal(said.filter((s) => /^refused 409$/m.test(s)).length, 1, said.join())
})

test('PNS-I-06 되돌리기는 바뀐 기록으로 · 칩은 그 기록을 가리키기만 한다', { skip }, async () => {
  const u = await person('정하윤'), x = await person('한서준')
  const tid = await room(u)
  await N.saveNote(u.id, tid, N.normalize({ intent: '목적 하나', constraints: ['하나'] }), { change: change({ kind: 'backfill', by: 'assistant', text: '채웠어요' }) })
  const a = await N.addPrinciple({ user: u, threadId: tid, text: '둘' })
  const chip = await N.postChange(u.id, tid, a.saved)
  assert.deepEqual(Object.keys(chip.content).sort(), ['icon', 'projectChange'])
  assert.deepEqual(chip.content.projectChange, { changeId: a.saved.id })
  const [seen] = (await changesFor(u.id, tid, [a.saved.id])).changes
  assert.match(seen.text, /둘/)
  assert.equal(seen.revertable, true)
  await N.addPrinciple({ user: u, threadId: tid, text: '셋' })
  await assert.rejects(N.undoChange(x.id, tid, chip.id), status(404), '남의 프로젝트')
  // not the newest: only what it did
  const r = await N.undoChange(u.id, tid, chip.id)
  assert.deepEqual(texts(r.note.constraints), ['하나', '셋'])
  assert.equal((await changesFor(u.id, tid, [a.saved.id])).changes[0].reverted, true)
  await assert.rejects(N.undoChange(u.id, tid, chip.id), status(409, 'already_reverted'))
  await assert.rejects(N.revertChange(u.id, tid, r.id), status(400), '되돌린 기록은 되돌리지 않는다')
  // the newest: the plan before it, whole
  const before = await N.noteRow(u.id, tid)
  const e = await N.editNote(u.id, tid, { note: { intent: '목적 둘' }, baseId: before.id })
  const back = await N.revertChange(u.id, tid, e.id)
  assert.deepEqual(back.note.constraints, before.note.constraints)
  assert.equal(back.note.intent, '목적 하나')
  // a change of another room is not this one's
  const other = await room(u)
  await assert.rejects(N.revertChange(u.id, other, e.id), status(404))
})

test('PNS-I-07 사람이 뺀 습관은 다시 배우지 않고, 다시 넣으면 그 행이 돌아온다', { skip }, async () => {
  const u = await person('윤가람')
  const tid = await room(u)
  const learn = () => N.addHabit({ userId: u.id, threadId: tid, text: '팝업은 닫는다', site: 'shop.example', how: 'approved', by: u.id, taskId: 't1' })
  await learn()
  const [first] = await rows(tid)
  assert.equal(first.kind, 'habit')
  const s = await N.getNote(u.id, tid)
  const out = await N.editNote(u.id, tid, { note: { ...s.note, habits: [] }, baseId: s.id })
  assert.deepEqual(out.note.habitsOff, [{ text: '팝업은 닫는다', site: 'shop.example' }])
  await learn()
  assert.deepEqual((await N.noteRow(u.id, tid)).note.habits, [], '뺀 것은 다시 배우지 않는다')
  const kept = await rows(tid)
  assert.equal(kept.length, 1)
  assert.ok(kept[0].removed_at && kept[0].removed_by_kind === 'person')
  const again = await N.editNote(u.id, tid, { note: { ...out.note, habits: [{ text: '팝업은 닫는다', site: 'shop.example' }] }, baseId: out.id })
  assert.deepEqual(again.note.habitsOff, [])
  const now = await rows(tid)
  assert.deepEqual(now.map((r) => [r.id, r.removed_at]), [[first.id, null]], '같은 행')
})

test('PNS-I-08 메시지를 지우면 바뀐 기록에 그 글이 남지 않는다', { skip }, async () => {
  const u = await person('한서준')
  const tid = await room(u)
  const m = await say(tid, '지워질 말의 전체 문장')
  await N.addPrinciple({ user: u, threadId: tid, text: '원칙 한 줄', from: { messageId: m, text: '지워질 말의 전체 문장' } })
  assert.equal((await N.historyOf(tid))[0].from?.text, '지워질 말의 전체 문장', '있는 동안은 메시지에서 읽는다')
  await q('delete from pro_messages where id=$1', [m])
  const [h] = await N.historyOf(tid)
  assert.ok(!h.from?.text)
  assert.ok(!JSON.stringify([await changes(tid), await rows(tid)]).includes('지워질 말'))
  assert.deepEqual(texts((await N.noteRow(u.id, tid)).note.constraints), ['원칙 한 줄'], '원칙은 남는다')
})

test('PNS-I-09 옛 행 지우기: 30일이 지나고 모두 기록에 있을 때만', { skip }, async () => {
  const u = await person('정하윤')
  const tid = await room(u)
  await oldProject(u, tid)
  const purge = () => PB.overProject(tid, ST.purgeOld)
  assert.equal(await purge(), 'nothing', '옮기지 않은 것은 두고')
  await move(tid)
  assert.equal(await purge(), 'recent')
  await q(`update pro_projects set principles_ready_at = now() - interval '31 days' where id=$1`, [tid])
  const stray = await noteRow(tid, { v: 1, intent: '옮긴 뒤 옛 서버가 쓴 것' })
  assert.equal(await purge(), 'unmoved_rows')
  assert.equal((await notes(tid)).length, 4)
  await q('delete from pro_messages where id=$1', [stray])
  const before = await N.noteRow(u.id, tid)
  await script('project-purge-principles', '--dry-run', '--project', tid)
  assert.equal((await notes(tid)).length, 3)
  await script('project-purge-principles', '--project', tid)
  assert.equal((await notes(tid)).length, 0)
  assert.deepEqual(await N.noteRow(u.id, tid), before)
  assert.equal(await purge(), 'nothing')
})
