// 프로젝트의 저장 — 실제 DB (change project-goals-alignment, server/sql/096_project_goals.sql · lib/projectStore.js · lib/projectBackfill.js). 사람 · 회사는
// 지어낸 것이다(윤가람 · 정하윤 · 한서준, 가나정밀). 096 이 없는 DB 에서는 건너뛴다 — 공용 로컬 DB 가 아니라 따로 띄운 Postgres 에서 돌린다.
//   PST-I-01 하위 타입: 채팅방 · 없는 방에는 행이 붙지 않음, 프로젝트 방의 종류를 chat 으로 못 바꿈, 휴지통 ↔ 되돌리기는 따라 바뀜, 지우면 모두 지워짐
//   PST-I-02 만드는 자리: createProject(회사 · 한 문장 · share_ref 는 한 번) · 채팅에서 만들기 · 받은 일의 방(키트로 시작은 templateFolders.test.js TF-U-05,
//            새 프로젝트 화면은 new-project-fast.test.js, 결과 모으기 routes/team.js 는 projectStore.test.js 의 코드 시험)
//   PST-I-03 RLS 와 권한: 새 테이블 · 뷰 어디에도 anon · authenticated 가 닿지 않고, 확인 질의가 통과함 · 여러 번 돌려도 됨
//   PST-I-04 회사 격리: 다른 회사에서는 프로젝트 · 기록이 보이지 않고 고칠 수 없음, 회사를 정하지 못한 것은 409 company_undecided
//   PST-I-05 이관: 확실하면 행, 아니면 목록 · 두 번째는 아무것도 바꾸지 않음 · dry-run 은 세기만 · 사람이 회사를 정함
//   PST-I-06 잠금: 다른 프로세스 둘이 함께 써도 하나씩 · 휴지통과 서로 물리지 않음 · 던지면 모두 되돌아감
//   PST-I-07 바뀐 기록 · 되돌리기 한 번 · 근거는 이 방의 것 하나 · 메시지가 지워지면 근거와 인용도 · 칩은 가리키기만, 라우트가 답함
//   PST-I-08 줄의 지금 단계: 제안과 물리침은 바꾸지 않고, 확인 · 직접 체크 · 풂만 바꿈, 뺀 체크는 세지 않음
//   PST-I-09 pro_current_milestones: 열 그대로, 옮기기 전에는 옛 행 · 옮긴 뒤에는 새 행(같은 source), 새 항목은 행의 id, 뺀 것 · 끝낸 것 · 휴지통은 없음
//   PST-I-10 점검 스크립트 · 어긋난 회사를 찾음
// Run: cd server && node --test --test-concurrency=1 --experimental-test-module-mocks test/projectStore.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { fileURLToPath } from 'node:url'

const run = promisify(execFile)
const server = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const ROOT = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-store-'))
const rid = crypto.randomBytes(3).toString('hex')
const TENANT = `store-test-${rid}`, OTHER = `store-other-${rid}`
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, { PRO_BACKGROUND: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: `other.localhost=${OTHER}`, PRO_FOLDERS_ROOT: path.join(ROOT, 'folders'), PRO_ONTOLOGY_BOLT_URL: '', PRO_CONTEXT_ROUTER_URL: '',
  PRO_MEMENTO_URL: 'http://127.0.0.1:9', PRO_JUDGE_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9', PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off' })

const { q, pool } = await import('../lib/supa.js')
const { withTenant } = await import('../lib/tenant.js')
const PS = await import('../lib/projectStore.js')
const PB = await import('../lib/projectBackfill.js')
const RT = await import('../lib/roomTrash.js')
const [there] = await q(`select to_regclass('public.pro_projects') as t`).catch(() => [null])
const skip = !there ? 'no database' : !there.t && '096_project_goals is not applied here'
const sqlFile = (p) => fs.readFile(path.join(server, 'sql', p), 'utf8')
const TABLES = ['pro_projects', 'pro_project_backfill_issues', 'pro_methods', 'pro_alpha_defs', 'pro_alpha_state_defs', 'pro_checkpoint_defs', 'pro_project_evidence', 'pro_project_alphas',
  'pro_project_alpha_states', 'pro_project_checkpoints', 'pro_project_check_events', 'pro_project_milestones', 'pro_project_milestone_targets', 'pro_project_goals', 'pro_project_kpis',
  'pro_project_kpi_measures', 'pro_project_stakeholders', 'pro_project_practices', 'pro_project_principles', 'pro_project_tools', 'pro_project_changes', 'pro_project_call_log']

const people = [], closers = []
after(async () => {
  for (const c of closers) c()
  const ids = people.map((u) => u.id)
  await q('delete from pro_threads where user_id = any($1::uuid[])', [ids]).catch(() => {})
  for (const t of ['pro_team_members', 'pro_folders', 'users']) await q(`delete from ${t} where tenant_id = any($1)`, [[TENANT, OTHER]]).catch(() => {})
  await q('delete from pro_profile where user_id = any($1::uuid[])', [ids]).catch(() => {})
  await q('delete from tenants where id = any($1)', [[TENANT, OTHER]]).catch(() => {})
  await pool.end()
  await fs.rm(ROOT, { recursive: true, force: true })
})
async function person(name, tenants = [TENANT]) {
  const u = { id: crypto.randomUUID(), name }
  u.email = `st-${u.id.slice(0, 8)}@lite.example`
  people.push(u)
  for (const t of tenants) {
    await q('insert into tenants(id) values ($1) on conflict do nothing', [t])
    await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)', [u.id, u.email, name, t])
    await q('insert into pro_team_members(tenant_id, user_id) values ($1,$2)', [t, u.id])
  }
  await q('insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict do nothing', [u.id, name, u.email])
  return u
}
// a project from before the table: its room only, as an old server made it
const oldRoom = async (u, title = '옛 프로젝트', kind = 'project') => (await q('insert into pro_threads(user_id, kind, title) values ($1, $2, $3) returning *', [u.id, kind, title]))[0]
const rowOf = async (id) => (await q('select * from pro_projects where id=$1', [id]))[0] || null
const code = (c) => (e) => e.code === c
const say = async (tid, text, role = 'user') => (await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,$2,'text',$3) returning *`, [tid, role, { text }]))[0]

test('PST-I-01 하위 타입: DB 가 종류를 지킨다', { skip }, async () => {
  const u = await person('윤가람')
  const chat = await oldRoom(u, '채팅', 'chat')
  await assert.rejects(q(`insert into pro_projects(id, kind, tenant_id) values ($1, 'project', $2)`, [chat.id, TENANT]), code('23503'), '채팅방: (id, kind) 가 없다')
  await assert.rejects(q(`insert into pro_projects(id, kind, tenant_id) values ($1, 'chat', $2)`, [chat.id, TENANT]), code('23514'), '채팅이라는 종류는 없다')
  await assert.rejects(q('insert into pro_projects(id, tenant_id) values ($1, $2)', [crypto.randomUUID(), TENANT]), code('23503'), '없는 방')
  await assert.rejects(q('insert into pro_projects(id) values ($1)', [chat.id]), code('23502'), '회사 없이는 안 된다')
  const p = await PS.createProject({ userId: u.id, title: '가나정밀 견적 자동화 시범' })
  await assert.rejects(q(`update pro_threads set kind='chat' where id=$1`, [p.id]), code('23514'))
  assert.equal((await q('select kind from pro_threads where id=$1', [p.id]))[0].kind, 'project', '실패하면 그대로')
  await PS.withProject(p.id, (tx) => PS.logChange(tx, { subject: 'principles', kind: 'set', byKind: 'person', byUser: u.id, summary: '목적을 정했어요' }))
  assert.equal((await RT.trashProject(u, p.id)).trashed, true)
  assert.equal((await rowOf(p.id)).kind, 'project_trash')
  assert.equal((await RT.restoreProject(u, p.id)).restored, true)
  assert.equal((await rowOf(p.id)).kind, 'project')
  await RT.trashProject(u, p.id)
  assert.equal((await RT.purgeProject(u, p.id)).purged, true)
  assert.equal(await rowOf(p.id), null)
  assert.equal((await q('select 1 from pro_project_changes where project_id=$1', [p.id])).length, 0)
})

test('PST-I-02 만드는 자리: 방과 행이 함께, 그 요청의 회사로', { skip }, async () => {
  const u = await person('정하윤', [TENANT, OTHER])
  const p = await PS.createProject({ userId: u.id, title: '첫 프로젝트' })
  assert.deepEqual([p.kind, p.title, p.user_id, p.share_ref], ['project', '첫 프로젝트', u.id, null])
  assert.ok(p.created_at instanceof Date)
  assert.deepEqual([(await rowOf(p.id)).tenant_id, (await rowOf(p.id)).purpose_pinned], [TENANT, false])
  const o = await withTenant(OTHER, () => PS.createProject({ userId: u.id, title: '다른 회사의 것' }))
  assert.equal((await rowOf(o.id)).tenant_id, OTHER)
  // 공유로 생기는 방: 사람마다 하나(함께 눌러도)
  const made = await Promise.all(Array.from({ length: 4 }, () => PS.createProject({ userId: u.id, title: '모은 결과', shareRef: `collect:${rid}` })))
  assert.equal(made.filter(Boolean).length, 1)
  assert.equal((await rowOf(made.find(Boolean).id)).tenant_id, TENANT)
  // (한쪽이 실패하면 방도 없다)
  const n = (await q('select count(*)::int as n from pro_threads where user_id=$1', [u.id]))[0].n
  await assert.rejects(withTenant(TENANT, () => q(`with room as (insert into pro_threads(user_id, kind, title) values ($1,'project','x') returning *)
    insert into pro_projects(id, kind, tenant_id) select id, kind, null from room`, [u.id])), code('23502'))
  assert.equal((await q('select count(*)::int as n from pro_threads where user_id=$1', [u.id]))[0].n, n)

  // 채팅에서 만들기(lib/chatProject.js make): 카드 하나로
  const CP = await import('../lib/chatProject.js')
  const { mainThread } = await import('../lib/store.js')
  const main = await mainThread(u.id)
  const src = await say(main.id, '견적 자동화 시범을 프로젝트로 하자')
  const [card] = await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','project_offer',$2) returning *`,
    [main.id, { state: 'offered', title: '견적 자동화 시범', intent: '견적 회신을 하루 안에', deliverables: [], via: 'chat', source: { messageId: src.id } }])
  const out = await CP.make(u, card.id, { title: '견적 자동화 시범' }, { milestones: false }).catch((e) => e)
  assert.ok(out?.project?.id, `made: ${out?.stack || JSON.stringify(out)}`)
  assert.equal((await rowOf(out.project.id)).tenant_id, TENANT)

  // 산출물을 공유받은 사람의 방(lib/team/shares.js workThread): 같은 메시지로 두 번 보내도 하나
  const S = await import('../lib/team/shares.js'), W = await import('../lib/team/worktree.js')
  const to = await person('한서준')
  const entry = await W.putObject(Buffer.from(`# 견적 ${rid}`), '견적.md')
  const [file] = await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','file',$2) returning *`, [out.project.id, { name: '견적.md', url: W.objectUrl(entry), sha256: entry.sha256 }])
  const cards = await S.myFiles(u, [file.id]), dmMessageId = crypto.randomUUID()
  for (let i = 0; i < 2; i++) await S.grant(u, [to], cards, { dmMessageId })
  const got = await q(`select t.share_ref, p.tenant_id from pro_threads t left join pro_projects p on p.id = t.id where t.user_id=$1 and t.kind='project'`, [to.id])
  assert.deepEqual(got, [{ share_ref: `recv:${dmMessageId}:${to.id}`, tenant_id: TENANT }])
})

test('PST-I-03 서버만 닿는다: RLS · 권한 · 확인 질의, SQL 은 여러 번 돌려도 된다', { skip }, async () => {
  const rows = await q(`select c.relname as t, c.relrowsecurity as rls, (select count(*)::int from pg_policy where polrelid = c.oid) as policies,
      has_table_privilege('anon', c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') as anon,
      has_table_privilege('authenticated', c.oid, 'SELECT, INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES, TRIGGER') as auth
    from pg_class c where c.relnamespace = 'public'::regnamespace and c.relname = any($1)`, [[...TABLES, 'pro_project_alpha_now', 'pro_current_milestones']])
  assert.equal(rows.length, TABLES.length + 2)
  for (const r of rows) assert.deepEqual([r.policies, r.anon, r.auth, r.rls || !TABLES.includes(r.t)], [0, false, false, true], r.t)
  const c = await pool.connect()
  try {
    await c.query('begin')
    await assert.rejects(c.query('set local role authenticated; select * from pro_projects'), code('42501'))
    await c.query('rollback')
    const count = async () => (await c.query('select count(*)::int as n from pro_projects')).rows[0].n
    const n = await count()
    const sql = await sqlFile('096_project_goals.sql')
    await c.query(`begin; ${sql}; commit`)
    assert.equal(await count(), n)
    const out = await c.query(await sqlFile('verify/096_project_goals.sql'))
    assert.deepEqual([].concat(out).flatMap((r) => r.rows), []) // 배포 도구는 행이 없는 결과만 통과로 본다
  } finally { await c.query('rollback').catch(() => {}); c.release() }
})

test('PST-I-04 회사 격리', { skip }, async () => {
  const u = await person('한서준', [TENANT, OTHER])
  const p = await PS.createProject({ userId: u.id, title: '가나정밀의 일' })
  const c = await PS.withProject(p.id, (tx) => PS.logChange(tx, { subject: 'goals', kind: 'set', byKind: 'person', byUser: u.id, summary: '목표를 정했어요', detail: { before: null, after: [] } }))
  assert.equal((await PS.projectOf(p.id)).id, p.id)
  assert.equal((await PS.historyOf(p.id)).length, 1)
  await withTenant(OTHER, async () => {
    assert.equal(await PS.projectOf(p.id), null)
    assert.deepEqual(await PS.standingOf(p.id), { elsewhere: true })
    assert.deepEqual(await PS.historyOf(p.id), [])
    assert.equal(await PS.changeById(p.id, c.id), null)
    await assert.rejects(PS.withProject(p.id, () => assert.fail('열리면 안 된다')), (e) => e.status === 404 && !e.code)
  })
  const other = await PS.createProject({ userId: u.id, title: '둘째' })
  assert.equal(await PS.changeById(other.id, c.id), null, '다른 프로젝트의 기록은 그 프로젝트에서만')
  const old = await oldRoom(u)
  assert.equal(await PS.projectOf(old.id), null)
  assert.deepEqual(await PS.standingOf(old.id), { undecided: true })
  await assert.rejects(PS.withProject(old.id, () => {}), (e) => e.status === 409 && e.code === 'company_undecided')
  const chat = await oldRoom(u, '채팅', 'chat')
  assert.deepEqual(await PS.standingOf(chat.id), {})
  for (const id of [chat.id, crypto.randomUUID(), 'x']) await assert.rejects(PS.withProject(id, () => {}), (e) => e.status === 404)
})

test('PST-I-05 이관: 확실할 때만 행, 아니면 목록 · 두 번째는 그대로 · 사람이 정함', { skip }, async () => {
  const one = await person('윤가람'), two = await person('정하윤', [TENANT, OTHER]), none = await person('한서준', [])
  const sure = await oldRoom(one), trashed = await oldRoom(one, '지운 것', 'project_trash')
  const traced = await oldRoom(two), split = await oldRoom(two), blank = await oldRoom(two), nobody = await oldRoom(none), away = await oldRoom(one)
  const member = (t, tenant) => q(`insert into pro_project_members(thread_id, user_id, tenant_id) values ($1,$2,$3)`, [t.id, one.id, tenant])
  const linked = (t, tenant) => q(`insert into pro_instance_projects(tenant_id, proc_inst_id, thread_id) values ($1,$2,$3)`, [tenant, `st.${crypto.randomUUID()}`, t.id])
  await member(traced, OTHER); await linked(traced, OTHER)
  const [f] = await q(`insert into pro_folders(tenant_id, slug, name, repo_path) values ($1,$2,'작업 폴더','/nowhere') returning id`, [OTHER, `st-${rid}`])
  await q(`insert into pro_thread_folders(thread_id, user_id, folder_id, mode) values ($1,$2,$3,'project')`, [traced.id, two.id, f.id])
  await member(split, TENANT); await linked(split, OTHER)
  await member(away, OTHER)
  const all = [sure, trashed, traced, split, blank, nobody, away].map((t) => t.id)
  const go = (dryRun = false) => PB.runOverProjects({ list: async () => all, one: PB.backfillOne, dryRun })
  assert.deepEqual(await go(true), { counts: { created: 3, undecided: 4 }, failed: [] })
  assert.equal((await q('select 1 from pro_projects where id = any($1::uuid[])', [all])).length, 0, 'dry-run 은 아무것도 남기지 않는다')
  assert.equal((await q('select 1 from pro_project_backfill_issues where project_id = any($1::uuid[])', [all])).length, 0)
  assert.deepEqual((await go()).counts, { created: 3, undecided: 4 })
  assert.deepEqual([(await rowOf(sure.id)).tenant_id, (await rowOf(trashed.id)).kind, (await rowOf(traced.id)).tenant_id], [TENANT, 'project_trash', OTHER])
  assert.deepEqual((await rowOf(sure.id)).created_at, sure.created_at)
  const issues = () => q('select * from pro_project_backfill_issues where project_id = any($1::uuid[]) order by project_id', [all])
  const first = await issues()
  const why = Object.fromEntries(first.map((r) => [r.project_id, [r.reason, r.candidates]]))
  const both = [OTHER, TENANT].sort()
  assert.deepEqual(why, { [split.id]: ['traces_differ', both], [blank.id]: ['owner_many_no_trace', both], [nobody.id]: ['owner_none_no_trace', []], [away.id]: ['traces_elsewhere', both] })
  for (const t of [split, blank, nobody, away]) assert.equal(await rowOf(t.id), null)
  assert.deepEqual((await go()).counts, { has_row: 3, undecided: 4 })
  assert.deepEqual(await issues(), first, '두 번째는 찾은 때도 그대로')

  // 스크립트로: 수만 찍고, 사람이 정한 회사로 행이 생기고 목록에서 빠진다
  const script = (name, ...args) => run(process.execPath, [`scripts/${name}.mjs`, ...args], { cwd: server, env: process.env })
  const out = await script('project-backfill', '--dry-run', '--project', blank.id)
  assert.deepEqual(JSON.parse(out.stdout.trim().split('\n').at(-1)), { script: 'project-backfill', dryRun: true, counts: { undecided: 1 } })
  assert.ok(!out.stdout.includes('옛 프로젝트'))
  await assert.rejects(script('project-assign-tenant', blank.id, `no-such-${rid}`), (e) => /no such company/.test(e.stderr))
  await assert.rejects(script('project-assign-tenant', nobody.id, TENANT), (e) => /not in that company/.test(e.stderr))
  await script('project-assign-tenant', blank.id, OTHER, '--dry-run')
  assert.equal(await rowOf(blank.id), null)
  await script('project-assign-tenant', blank.id, OTHER)
  assert.equal((await rowOf(blank.id)).tenant_id, OTHER)
  assert.ok(!(await issues()).some((r) => r.project_id === blank.id))
  await script('project-assign-tenant', blank.id, OTHER)
  await assert.rejects(script('project-assign-tenant', blank.id, TENANT), (e) => /has a company already/.test(e.stderr))
  // 옮길 프로젝트의 목록: 행이 있고 그 모듈이 아직인 것만
  assert.deepEqual(await PB.projectIds({ readyColumn: 'milestones_ready_at', only: sure.id }), [sure.id])
  assert.deepEqual(await PB.projectIds({ readyColumn: 'milestones_ready_at', only: split.id }), [])
  await q('update pro_projects set milestones_ready_at = now() where id=$1', [sure.id])
  assert.deepEqual(await PB.projectIds({ readyColumn: 'milestones_ready_at', only: sure.id }), [])
  // 하나가 실패해도 나머지는 간다
  const r = await PB.runOverProjects({ list: async () => [sure.id, traced.id], one: async (tx) => { await tx.q('update pro_projects set purpose = $2 where id = $1', [tx.threadId, '바뀜']); if (tx.threadId === sure.id) throw new Error('x'); return 'moved' } })
  assert.deepEqual([r.counts, r.failed.map((x) => x.id)], [{ failed: 1, moved: 1 }, [sure.id]])
  assert.deepEqual([(await rowOf(sure.id)).purpose, (await rowOf(traced.id)).purpose], [null, '바뀜'])
})

test('PST-I-06 잠금: 두 프로세스가 함께 써도 하나씩', { skip }, async () => {
  const u = await person('윤가람')
  const p = await PS.createProject({ userId: u.id, title: '함께 쓰기' })
  await q(`update pro_projects set purpose = '0' where id=$1`, [p.id])
  // (읽고 → 쉬고 → 하나 더해 쓰기: 잠금이 없으면 하나가 다른 하나를 덮는다)
  const child = `import { withProject } from './lib/projectStore.js'
import { pool } from './lib/supa.js'
await Promise.all([1, 2].map(async () => { for (let i = 0; i < 10; i++) await withProject(process.argv[1], async (tx) => {
  await new Promise((r) => setTimeout(r, 5))
  await tx.q('update pro_projects set purpose = $2 where id = $1', [tx.threadId, String(Number(tx.project.purpose) + 1)])
}) }))
await pool.end()`
  const go = () => run(process.execPath, ['--input-type=module', '-e', child, p.id], { cwd: server, env: process.env })
  await Promise.all([go(), go()])
  assert.equal((await rowOf(p.id)).purpose, '40')
  // 던지면 모두 되돌아간다
  await assert.rejects(PS.withProject(p.id, async (tx) => { await tx.q(`update pro_projects set purpose = 'x' where id = $1`, [tx.threadId]); throw new Error('그만') }), /그만/)
  assert.equal((await rowOf(p.id)).purpose, '40')
  // 쓰는 중에 휴지통으로: 기다렸다가 간다(서로 물리지 않음) — 휴지통에서는 다시 기다리지 않고 종류가 보인다
  let started
  const begun = new Promise((r) => { started = r })
  const write = PS.withProject(p.id, async (tx) => {
    started()
    await new Promise((r) => setTimeout(r, 300))
    await tx.q(`insert into pro_messages(thread_id, role, kind, content) values ($1, 'system', 'note', '{}')`, [tx.threadId])
    return PS.logChange(tx, { subject: 'milestones', kind: 'edit', byKind: 'person', byUser: u.id, summary: '고쳤어요' })
  })
  await begun
  const [c, t] = await Promise.all([write, RT.trashProject(u, p.id)])
  assert.ok(c.id && t.trashed)
  assert.equal((await PS.projectOf(p.id)).kind, 'project_trash')
})

test('PST-I-07 바뀐 기록 · 근거 · 칩', { skip }, async () => {
  const u = await person('정하윤'), m = await person('한서준'), stranger = await person('윤가람')
  const p = await PS.createProject({ userId: u.id, title: '기록' }), other = await PS.createProject({ userId: u.id, title: '다른 방' })
  const msg = await say(p.id, '지난달 두 건을 놓쳤어요'), away = await say(other.id, '다른 방의 말')
  const a = await PS.withProject(p.id, (tx) => PS.logChange(tx, { subject: 'goals', kind: 'set', byKind: 'person', byUser: u.id, summary: '목표를  정했어요', fromMessageId: msg.id, detail: { before: null, after: ['x'] } }))
  assert.deepEqual([a.text, a.by, a.fromMessageId, a.current, a.reverted, a.revertable], ['목표를 정했어요', 'person', msg.id, true, false, true])
  const b = await PS.withProject(p.id, (tx) => PS.logChange(tx, { subject: 'milestones', kind: 'fill', byKind: 'assistant', summary: '마일스톤을 채웠어요', fromMessageId: away.id }))
  assert.deepEqual([b.fromMessageId, b.revertable], [null, false], '다른 방의 메시지는 가리키지 않는다 · 앞의 값이 없으면 되돌릴 수 없다')
  const back = () => PS.withProject(p.id, (tx) => PS.logChange(tx, { subject: 'goals', kind: 'revert', byKind: 'person', byUser: u.id, summary: '되돌렸어요', revertsId: a.id, detail: { before: ['x'], after: null } }))
  const two = await Promise.allSettled([back(), back()])
  assert.deepEqual(two.map((x) => x.status).sort(), ['fulfilled', 'rejected'])
  assert.equal(two.find((x) => x.status === 'rejected').reason.code, 'already_reverted')
  const h = await PS.historyOf(p.id, { subject: 'goals' })
  assert.deepEqual(h.map((x) => [x.kind, x.current, x.reverted, x.revertable]), [['revert', true, false, false], ['set', false, true, false]])
  assert.equal((await PS.historyOf(p.id, { subject: ['goals', 'milestones'] })).length, 3)
  assert.equal((await PS.historyOf(p.id, { limit: 1 })).length, 1)
  // 옮겨 온 기록: 옛 note 행의 id 로도 찾고, 되돌릴 수는 없다. 같은 행은 두 번 옮겨지지 않는다
  const legacy = crypto.randomUUID()
  const move = () => PS.withProject(p.id, (tx) => PS.logChange(tx, { subject: 'principles', kind: 'edit', byKind: 'person', summary: '옛 기록', detail: { before: {} }, legacyRowId: legacy, at: '2026-12-01T00:00:00Z' }))
  await move()
  const old = await PS.changeById(p.id, legacy)
  assert.deepEqual([old.text, old.revertable, old.at.toISOString()], ['옛 기록', false, '2026-12-01T00:00:00.000Z'])
  await assert.rejects(move(), code('23505'))

  const ev = await PS.withProject(p.id, (tx) => PS.addEvidence(tx, { messageId: msg.id, quote: '지난달 두 건을 놓쳤어요' }))
  assert.deepEqual([ev.source_kind, ev.tenant_id, ev.project_id], ['message', TENANT, p.id])
  for (const x of [{ messageId: away.id }, { messageId: 'x' }, {}, { messageId: msg.id, file: 'a.md' }]) await assert.rejects(PS.withProject(p.id, (tx) => PS.addEvidence(tx, x)), code('evidence'))
  for (const x of [{ mail: { owner: u.id, id: 'm-1' } }, { file: '견적.xlsx' }, { instance: 'p.1' }]) assert.ok((await PS.withProject(p.id, (tx) => PS.addEvidence(tx, x))).id)
  await assert.rejects(q(`insert into pro_project_evidence(tenant_id, project_id, source_kind, file_ref, proc_inst_id) values ($1,$2,'file','a','b')`, [TENANT, p.id]), code('23514'))
  await q('delete from pro_messages where id=$1', [msg.id])
  assert.equal((await q('select 1 from pro_project_evidence where id=$1', [ev.id])).length, 0, '인용도 함께 지워진다')
  assert.equal((await PS.changeById(p.id, a.id)).fromMessageId, null)

  // 칩: 가리키기만 하고, 글은 라우트가 — 주인과 함께하는 사람에게만
  const { L } = await import('../lib/lang.js')
  const c = await PS.withProject(p.id, (tx) => PS.logChange(tx, { subject: 'goals', kind: 'edit', byKind: 'person', byUser: u.id, summary: L('목표를 고쳤어요', 'Changed'), detail: { before: null } }))
  const chip = await PS.postChangeChip(u.id, p.id, c, { icon: 'goal' })
  assert.deepEqual([chip.kind, chip.content], ['chip', { icon: 'goal', projectChange: { changeId: c.id } }])
  const express = (await import('express')).default
  const { projectChangeRoutes } = await import('../routes/projectChanges.js')
  const app = express()
  app.use('/api', projectChangeRoutes((req, res, next) => { req.user = people.find((x) => x.id === req.headers['x-test-user']); next() }))
  const s = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
  closers.push(() => s.close())
  const get = async (who) => { const r = await fetch(`http://127.0.0.1:${s.address().port}/api/threads/${p.id}/project-changes?ids=${c.id},${legacy}`, { headers: { 'x-test-user': who.id } }); return { status: r.status, body: await r.json() } }
  const mine = (await get(u)).body.changes
  assert.deepEqual(mine.map((x) => [x.id === c.id, x.text, x.revertable, 'detail' in x]), [[true, '목표를 고쳤어요', true, false], [false, '옛 기록', false, false]])
  assert.equal((await get(stranger)).status, 404)
  await q(`insert into pro_project_members(thread_id, user_id, state, tenant_id) values ($1,$2,'accepted',$3)`, [p.id, m.id, TENANT])
  assert.deepEqual((await get(m)).body.changes.map((x) => x.revertable), [false, false], '함께하는 사람은 읽기만')
})

test('PST-I-08 줄의 지금 단계는 판정에서 센다', { skip }, async () => {
  const u = await person('한서준')
  const p = await PS.createProject({ userId: u.id, title: '단계' })
  const ins = async (table, row) => (await q(`insert into ${table}(${Object.keys(row).join(',')}) values (${Object.keys(row).map((_, i) => `$${i + 1}`).join(',')}) returning id`, Object.values(row)))[0].id
  const a = await ins('pro_project_alphas', { tenant_id: TENANT, project_id: p.id, area: 'customer', title: '기회', ord: 1, created_by_kind: 'person' })
  const st = []
  for (const [i, name] of ['찾음', '해결책이 필요함', '가치를 확인함'].entries()) st.push(await ins('pro_project_alpha_states', { tenant_id: TENANT, project_alpha_id: a, ord: i + 1, name }))
  const ck = (s, ord) => ins('pro_project_checkpoints', { tenant_id: TENANT, project_alpha_state_id: s, ord, text: `체크 ${ord}`, written_by_kind: 'assistant' })
  const c1 = await ck(st[0], 1), c2 = await ck(st[1], 1), c2b = await ck(st[1], 2)
  const ev = (c, kind) => ins('pro_project_check_events', { tenant_id: TENANT, checkpoint_id: c, kind, by_kind: /proposed/.test(kind) ? 'assistant' : 'person' })
  const now = async () => { const [r] = await q('select level, levels, state_name, tenant_id from pro_project_alpha_now where project_id=$1', [p.id]); return [r.level, r.levels, r.state_name, r.tenant_id] }
  assert.deepEqual(await now(), [0, 3, null, TENANT])
  await ev(c1, 'proposed'); assert.equal((await now())[0], 0, '제안만으로는 오르지 않는다')
  await ev(c1, 'confirmed'); assert.deepEqual((await now()).slice(0, 3), [1, 3, '찾음'])
  await ev(c2, 'checked'); assert.equal((await now())[0], 1, '단계의 체크가 모두 되어야')
  await q('update pro_project_checkpoints set retired_at=now() where id=$1', [c2b]); assert.deepEqual((await now()).slice(0, 3), [2, 3, '해결책이 필요함'], '뺀 체크는 세지 않는다 · 체크가 없는 단계에는 이르지 않는다')
  await ev(c1, 'reopen_proposed'); assert.equal((await now())[0], 2, 'AI 가 더는 아니라고 해도 그대로')
  await ev(c1, 'rejected'); assert.equal((await now())[0], 2)
  await ev(c1, 'unchecked'); assert.deepEqual((await now()).slice(0, 3), [0, 3, null], '아래가 풀리면 위도 세지 않는다')
})

test('PST-I-09 pro_current_milestones 는 열 그대로, 옮기기 전과 뒤가 같은 줄을 낸다', { skip }, async () => {
  const u = await person('윤가람'), m = await person('정하윤'), both = await person('한서준', [TENANT, OTHER])
  const cols = (await q(`select column_name as c, udt_name as t from information_schema.columns where table_schema='public' and table_name='pro_current_milestones' order by ordinal_position`)).map((r) => `${r.c} ${r.t}`)
  assert.deepEqual(cols, ['tenant_id text', 'project_id uuid', 'source jsonb', 'people _uuid'])
  const items = [{ id: 'a1b2c3d4', title: '시범 운영 시작', date: '2027-01-12', kind: 'event' }, { id: 'b1b2c3d4', title: '보고', date: '2027-02-20', end: '2027-02-26', kind: 'due' }, { id: 'c1b2c3d4', title: '끝낸 것', date: '2027-01-02', kind: 'due', done: true }]
  const note = (t) => q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'system','note',$2)`, [t, { projectMilestones: { v: 1, items } }])
  const see = (id) => q(`select * from pro_current_milestones where project_id=$1 order by tenant_id, source->>'date'`, [id])
  const p = await PS.createProject({ userId: u.id, title: '알림' })
  await q(`insert into pro_project_members(thread_id, user_id, state, tenant_id) values ($1,$2,'accepted',$3)`, [p.id, m.id, TENANT])
  await note(p.id)
  const before = await see(p.id)
  assert.deepEqual(before.map((r) => r.source), [{ project: p.id, milestone: 'a1b2c3d4', type: 'event', date: '2027-01-12', end: null, title: '시범 운영 시작' },
    { project: p.id, milestone: 'b1b2c3d4', type: 'due', date: '2027-02-20', end: '2027-02-26', title: '보고' }])
  assert.deepEqual(before[0].people.sort(), [u.id, m.id].sort())
  // 옮김: 항목과 표시를 한 트랜잭션에
  const put = (tx, x) => tx.q(`insert into pro_project_milestones(tenant_id, project_id, legacy_key, title, starts_on, ends_on, kind, done_at, created_by_kind) values ($1,$2,$3,$4,$5,$6,$7,$8,'assistant') returning id`,
    [tx.tenantId, tx.threadId, x.id, x.title, x.date, x.end || null, x.kind, x.done ? new Date() : null])
  await PS.withProject(p.id, async (tx) => { for (const x of items) await put(tx, x); await tx.q('update pro_projects set milestones_ready_at=now() where id=$1', [tx.threadId]) })
  assert.deepEqual(await see(p.id), before, '알림이 보는 줄은 한 글자도 바뀌지 않는다')
  const [fresh] = await PS.withProject(p.id, (tx) => put(tx, { title: '새 항목', date: '2027-03-01', kind: 'due' }))
  assert.equal((await see(p.id)).at(-1).source.milestone, fresh.id)
  await q('update pro_project_milestones set removed_at=now() where id=$1', [fresh.id])
  assert.equal((await see(p.id)).length, 2)
  await assert.rejects(PS.withProject(p.id, (tx) => put(tx, { title: '시범 운영 시작', date: '2027-01-12', kind: 'event' })), code('23505'), '같은 날 같은 이름은 하나')
  await assert.rejects(PS.withProject(p.id, (tx) => put(tx, { title: '거꾸로', date: '2027-01-12', end: '2027-01-12', kind: 'event' })), code('23514'))
  await RT.trashProject(u, p.id)
  assert.deepEqual(await see(p.id), [])
  // 두 회사에 있는 사람: 프로젝트의 회사에서만. 회사를 정하지 못한 옛 프로젝트는 지금처럼
  const mine = await PS.createProject({ userId: both.id, title: '한 회사의 것' }), old = await oldRoom(both)
  await note(mine.id); await note(old.id)
  assert.deepEqual([...new Set((await see(mine.id)).map((r) => r.tenant_id))], [TENANT])
  assert.deepEqual([...new Set((await see(old.id)).map((r) => r.tenant_id))].sort(), [TENANT, OTHER].sort())
})

test('PST-I-10 점검: 회사가 어긋난 행을 찾는다', { skip }, async () => {
  const u = await person('정하윤')
  const p = await PS.createProject({ userId: u.id, title: '점검' })
  const c = await pool.connect()
  try {
    const verify = await sqlFile('verify/096_project_goals.sql')
    await c.query('begin')
    await c.query(`insert into pro_project_tools(tenant_id, project_id, name) values ($1,$2,'x')`, [OTHER, p.id])
    await assert.rejects(c.query(verify), /pro_project_tools belong to another company/)
  } finally { await c.query('rollback'); c.release() }
  const r = await run(process.execPath, ['scripts/project-orphans.mjs'], { cwd: server, env: process.env }).catch((e) => e)
  const { counts } = JSON.parse(r.stdout.trim().split('\n').at(-1))
  assert.deepEqual(Object.keys(counts), ['project_rooms', 'without_row', 'unlisted', 'undecided'])
  assert.equal(counts.without_row, counts.unlisted + counts.undecided)
})
