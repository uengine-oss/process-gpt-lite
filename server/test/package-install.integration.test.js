// 프로세스 패키지를 저장소에서 받아 설치한다 — 실제 DB(이 시험만의 회사) · 실제 git 프로토콜 (change company-process-examples).
// GitHub 은 대역이다(fixtures/packages.mjs startPackageRepo — 이 컴퓨터의 git http-backend). 스킬을 받는 에이전트 서버도 대역, 회사 지도는 메모리 대역.
//   PKG-I-01 목록과 내용 · 관리자만 · 저장소 주소는 요청에서 받지 않는다
//   PKG-I-02 설치: 스킬 · 테이블 · 프로세스가 함께 들어온다 · 고객사 등록이 함께 들어온다 · 받은 커밋이 남는다
//   PKG-I-03 스킬 · 테이블 · 지도 · 마지막 단계에서 멈춰도 하나도 남지 않는다 · 있던 것은 그대로다
//   PKG-I-04 서버가 꺼진 설치는 다음에 열 때 되돌린다
//   PKG-I-05 함께 눌러도 하나 · 살펴본 뒤 저장소가 바뀌면 설치하지 않는다
//   PKG-I-06 이름이 겹칠 때: 프로세스 · 스킬은 다른 이름, 다른 프로세스가 맡은 테이블은 그대로 두고 「테이블 없이」
//   PKG-I-07 새 버전: 더해진 칸만 테이블에 · 회사가 고친 정의는 물어보고 바꾸며 이전 버전으로 남긴다 · 고친 스킬은 그대로 · 없어지는 단계에 건이 있으면 멈춘다
//   PKG-I-08 형식이 틀린 패키지 · 링크 · 실행 파일 · SQL 은 받지 않고, 다른 패키지는 그대로 설치된다 · 저장소가 없을 때의 말
//   PKG-I-09 휴지통에 있던 것: 이 패키지의 것은 꺼내서 쓰고 있던 내용은 이전 버전으로 · 남의 것은 두고 다른 id 로 · 함께 만드는 테이블의 칸과 보는 범위를 미리 말한다
//   PKG-I-11 회사가 양식만 고친 것도 알아보고, 바꾸기 전의 양식은 이전 버전과 함께 남는다(새 버전 · 휴지통)
//   PKG-I-10 함께 넣는 패키지의 기록도 이어 잡고, 지도에는 다 넣은 뒤 함께 드러난다
// Run: node --test --test-concurrency=1 --experimental-test-module-mocks test/package-install.integration.test.js  (needs the local Supabase)
import test, { after, before, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const TENANT = `pkg-test-${crypto.randomBytes(3).toString('hex')}`, DIR = await fs.mkdtemp(path.join(os.tmpdir(), 'pkg-test-'))
await fs.mkdir(path.join(DIR, 'pgpt/services/deepagents/skills'), { recursive: true })
delete process.env.PRO_TENANT_FROM_HEADER
Object.assign(process.env, {
  DOTENV_CONFIG_QUIET: 'true', PRO_BACKGROUND: '0', PRO_ONTOLOGY_WORKER: '0', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_ONTO_ENGINE: 'map', PRO_STEP_UI: 'off', PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '0', PRO_MINER_URL: '', PRO_CONTEXT_ROUTER_URL: '',
  PRO_LLM_BASE_URL: 'https://llm.fake.example/v1', PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off', PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_FOLDERS_ROOT: path.join(DIR, 'folders'), PRO_WORKSPACE_DIR: path.join(DIR, 'workspace'), PGPT_ROOT: path.join(DIR, 'pgpt'), PRO_PACKAGES_REPO: '', PRO_PACKAGES_REF: '',
})
const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
const G = await fakeGraph(mock)
const P = await import('./fixtures/packages.mjs')
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const I = await import('../lib/packages/install.js'), SRC = await import('../lib/packages/source.js'), SK = await import('../lib/folders/skills.js')
const S = await import('../lib/sor/index.js'), B = await import('../lib/sor/bind.js'), DB = await import('../lib/sor/db.js'), { read } = await import('../lib/sor/catalog.js')
const { dropHome } = await import('./fixtures/sor.mjs')
G.seed(TENANT, { tasks: [], processes: [], next: [], roles: [] })
const up = await q('select 1').then(() => true, () => false), LIMIT = { timeout: 180_000, skip: up ? false : 'no database' }
const [FACTORY, SALES, CS, CUSTOMER] = P.EXAMPLES
let repo, skills, ADMIN, WORKER, AGENT
async function person(name, more = {}) {
  const u = { id: crypto.randomUUID(), name, email: `pkg-${crypto.randomBytes(4).toString('hex')}@example.test` }
  await q('insert into users (id, email, username, tenant_id, is_agent, is_admin) values ($1,$2,$3,$4,$5,$6)', [u.id, u.email, name, TENANT, !!more.agent, !!more.admin])
  if (!more.agent) { await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [u.id, name, u.email]); await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2)', [TENANT, u.id]) }
  return u
}
async function wipe() {
  for (const t of ['pro_packages', 'todolist', 'bpm_proc_inst', 'form_def', 'proc_def_version', 'proc_def', 'pro_role_assignments', 'tenant_skills', 'pro_skill_visibility', 'pro_folders']) await q(`delete from ${t} where tenant_id=$1`, [TENANT])
  for (const c of await q(`select schema_name from pro_sor_connections where tenant_id=$1 and kind='inside'`, [TENANT])) await dropHome(pool, c.schema_name)
  for (const t of ['pro_sor_issues', 'pro_sor_outbox', 'pro_sor_queries', 'pro_sor_changes', 'pro_sor_packs', 'pro_sor_owners', 'pro_sor_processes', 'pro_sor_connections']) await q(`delete from ${t} where tenant_id=$1`, [TENANT])
  for (const d of ['folders', `pgpt/services/deepagents/skills/${TENANT}`]) await fs.rm(path.join(DIR, d), { recursive: true, force: true })
  G.seed(TENANT, { tasks: [], processes: [], next: [], roles: [] })
}
before(async () => {
  if (!up) return
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  ADMIN = await person('문관리', { admin: true }); WORKER = await person('윤가람'); AGENT = await person('구현 에이전트', { agent: true })
  repo = await P.startPackageRepo(); process.env.PRO_FOLDERS_GITHUB_STANDIN = repo.url
  skills = await P.startSkillServer({ q, tenant: () => TENANT }); config.deepagentsUrl = skills.url
})
after(async () => {
  if (up) { await wipe(); for (const t of ['pro_team_members', 'users']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {}); await q('delete from pro_profile where user_id = any($1::uuid[])', [[ADMIN, WORKER, AGENT].map((x) => x.id)]).catch(() => {}); await q('delete from tenants where id=$1', [TENANT]).catch(() => {}) }
  await repo?.close(); await skills?.close(); await pool.end(); await fs.rm(DIR, { recursive: true, force: true })
})

const everyone = Object.fromEntries(P.EXAMPLES.flatMap((s) => s.roles.map((r) => r.name)).map((n) => [n, null]))
const roles = () => Object.fromEntries(Object.keys(everyone).map((n) => [n, WORKER.id]))
const put = async (spec, more = {}) => I.install(ADMIN, 'jwt', spec.id, { commit: (await SRC.catalog({ fresh: true })).commit, roles: roles(), ...more })
const look = (spec, engine) => I.detail(ADMIN, 'jwt', spec.id, { engine })
const code = (c) => (e) => { assert.equal(e.code, c, e.stack); return true }
// everything an installation can leave behind
async function whole() {
  const n = async (sql) => (await q(sql, [TENANT])).map((r) => Object.values(r).join(' ')).sort(), g = G.graph(TENANT), home = await DB.home(TENANT)
  const alive = (t) => [...(g.nodes[t]?.values() || [])].filter((x) => x.status !== 'gone').map((x) => x.key).sort()
  const dirs = async (d) => (await fs.readdir(path.join(DIR, d)).catch(() => [])).sort()
  return { packages: await n('select package_id, engine, state, version, proc_key from pro_packages where tenant_id=$1'), defs: await n('select id, name, coalesce(isdeleted,false), md5(definition::text) from proc_def where tenant_id=$1'), forms: await n('select id from form_def where tenant_id=$1'), roles: await n('select proc_def_id, role from pro_role_assignments where tenant_id=$1'),
    skills: await n('select skill_name from tenant_skills where tenant_id=$1'), seen: await n('select skill_name, visibility from pro_skill_visibility where tenant_id=$1'), folders: await n('select slug from pro_folders where tenant_id=$1'), disk: await dirs(`folders/${TENANT}`), installed: await dirs(`pgpt/services/deepagents/skills/${TENANT}/local`),
    data: await n('select proc_kind, proc_key, binding_version from pro_sor_processes where tenant_id=$1'), owners: await n('select table_id, proc_key from pro_sor_owners where tenant_id=$1'), packs: await n('select proc_key from pro_sor_packs where tenant_id=$1'), stats: await n('select name from pro_sor_queries where tenant_id=$1'),
    tables: home ? (await read(home)).tables.map((t) => `${t.id} ${t.columns.map((c) => c.id).join()}`).sort() : [], map: [alive('Process'), alive('Task')] }
}

test('PKG-I-01 목록과 내용은 관리자만 본다', LIMIT, async () => {
  await assert.rejects(I.list(WORKER, 'jwt'), code('not_admin')); await assert.rejects(I.detail(WORKER, 'jwt', SALES.id), code('not_admin')); await assert.rejects(I.install(WORKER, 'jwt', SALES.id, {}), code('not_admin'))
  const l = await I.list(ADMIN, 'jwt')
  assert.equal(l.repo.name, P.REPO); assert.equal(l.repo.commit, repo.first); assert.equal(l.repo.commitUrl, `https://github.com/${P.REPO}/commit/${repo.first}`)
  assert.deepEqual(l.packages.map((x) => [x.id, x.version, x.steps, x.skills, x.tables, x.at.def.installed]), [['customer-register', '1.0.0', 2, 1, 1, null], ['customer-support', '1.0.0', 7, 3, 2, null], ['sales-pipeline', '1.0.0', 9, 5, 2, null], ['software-factory', '1.0.0', 8, 3, 2, null]])
  const d = await look(SALES)
  assert.equal(d.plan.do, 'install'); assert.deepEqual(d.plan.with.map((w) => [w.id, w.only]), [['customer-register', null]]); assert.deepEqual(d.plan.tables.map((t) => [t.label, t.state, t.from]), [['고객', 'new', '고객사 등록'], ['영업기회', 'new', null], ['수금', 'new', null]])
  assert.ok(d.plan.skills.every((s) => s.state === 'new')); assert.match(d.skillList.find((s) => s.name === 'quote-writing').text, /^# 견적서 쓰기/); assert.match(d.bpmn, /<(bpmn:)?definitions/); assert.equal(d.process.length, 9)
  assert.ok(!JSON.stringify(d).includes(TENANT)); assert.deepEqual(await whole().then((w) => [w.packages, w.defs, w.tables]), [[], [], []], '살펴보기는 아무것도 넣지 않는다')
  await assert.rejects(I.detail(ADMIN, 'jwt', '../x'), code('no_package'))
})

test('PKG-I-02 스킬 · 테이블 · 프로세스가 함께 들어오고, 필요한 패키지도 함께 들어온다', LIMIT, async () => {
  await assert.rejects(put(SALES, { roles: { ...roles(), '경영지원': '' } }), code('role'))
  assert.deepEqual((await whole()).packages, [])
  const r = await put(SALES)
  assert.deepEqual([r.version, r.board, r.map, r.also.map((x) => x.id), r.tables], ['1.0.0', '/boards/company_sales_pipeline', '/boards/company_sales_pipeline?view=bpmn', ['customer-register'], true])
  const w = await whole()
  assert.deepEqual(w.packages, ['customer-register def on 1.0.0 company_customer_register', 'sales-pipeline def on 1.0.0 company_sales_pipeline'])
  assert.equal(w.defs.length, 2); assert.equal(w.forms.length, 11); assert.equal(w.skills.length, 6); assert.deepEqual(w.seen, w.skills.map((s) => `${s} tenant`)); assert.deepEqual(w.installed, w.skills)
  assert.deepEqual(w.tables.map((t) => t.split(' ')[0]), ['t-customer', 't-deal', 't-payment']); assert.deepEqual(w.data, ['def company_customer_register 1', 'def company_sales_pipeline 1'])
  assert.match(await fs.readFile(path.join(SK.installedDir('quote-writing'), 'SKILL.md'), 'utf8'), /# 견적서 쓰기/)
  const [row] = await q('select repo, commit_sha, digest, run, undo, lease_until, installed_by::text as by from pro_packages where tenant_id=$1 and package_id=$2', [TENANT, SALES.id])
  assert.deepEqual(row, { repo: P.REPO, commit_sha: repo.first, digest: P.packageOf(SALES.id).digest, run: null, undo: [], lease_until: null, by: ADMIN.id })
  // what the steps say once it is there is what the tables were linked to
  for (const p of await q('select * from pro_sor_processes where tenant_id=$1', [TENANT])) assert.equal(await B.checkDefinition(p), null, p.proc_key)
  assert.equal((await q(`select count(*)::int as n from bpm_proc_inst where tenant_id=$1`, [TENANT]))[0].n, 0, '건은 들어오지 않는다')
  // looked at again it is installed, and pressing again changes nothing
  const d = await look(SALES); assert.equal(d.plan.do, 'none'); assert.equal(d.at.def.installed.version, '1.0.0'); assert.equal(d.at.def.newer, false)
  await assert.rejects(put(SALES), code('on')); assert.deepEqual(await whole(), w)
  // one more package picks from the same customers: nothing of theirs is put in twice; an agent may hold the role the package says
  const c = await look(CS); assert.deepEqual([c.plan.with, c.plan.tables.map((t) => t.state)], [[], ['new', 'new']])
  await assert.rejects(put(CS, { roles: { ...roles(), 'CS 담당': AGENT.id } }), code('role'))
  await put(CS, { roles: { ...roles(), '분석 담당': AGENT.id } })
  const [def] = await q('select definition from proc_def where tenant_id=$1 and id=$2', [TENANT, CS.pid]); assert.equal(def.definition.activities.find((a) => a.id === 'a_analyze').agent, AGENT.id); assert.deepEqual(def.definition.activities.find((a) => a.id === 'a_analyze').skills, ['cause-analysis'])
})

test('PKG-I-03 가운데서 멈추면 하나도 남지 않고, 있던 것은 그대로다', LIMIT, async () => {
  await wipe()
  // (the company already has something: its customers and a process of its own)
  await put(CUSTOMER)
  await q(`insert into proc_def (id, name, definition, tenant_id, isdeleted, type) values ('own_process','우리 업무','{}',$1,false,'bpmn')`, [TENANT])
  const was = await whole()
  try {
    for (const engine of ['def', 'map']) for (const at of ['skill', 'tables', ...(engine === 'map' ? ['map'] : []), 'finish']) {
      I.TEST.stopAt = at
      await assert.rejects(put(FACTORY, { engine }), (e) => { assert.equal(e.code, 'failed', e.stack); assert.match(e.message, /처음대로 되돌렸어요/); return true })
      assert.deepEqual(await whole(), was, `${engine} · ${at}`)
    }
  } finally { I.TEST.stopAt = null }
  skills.down = true
  try { await assert.rejects(put(FACTORY), (e) => { assert.equal(e.code, 'skill'); assert.match(e.message, /되돌렸어요.*스킬/); return true }) } finally { skills.down = false }
  assert.deepEqual(await whole(), was)
  await put(FACTORY); assert.equal((await whole()).packages.length, 2, '되돌린 뒤에는 그대로 설치된다')
})

test('PKG-I-04 서버가 꺼져 멈춘 설치는 다음에 열 때 되돌린다', LIMIT, async () => {
  await wipe()
  const was = await whole()
  for (const at of ['skill', 'tables']) {
    I.TEST.stopAt = `crash:${at}`
    await assert.rejects(put(SALES), code('crash')); I.TEST.stopAt = null
    assert.notDeepEqual(await whole(), was)
    assert.deepEqual((await q('select 1 from proc_def where tenant_id=$1', [TENANT])).length, 0, '멈춘 동안에도 보드에는 나오지 않는다')
    const d = await look(SALES); assert.equal(d.plan.do, 'none'); assert.match(d.plan.stop, /설치하는 중/); await assert.rejects(put(SALES), code('busy'))
    await q(`update pro_packages set lease_until = now() - interval '1 second' where tenant_id=$1`, [TENANT])
    await Promise.all([I.list(ADMIN, 'jwt'), I.list(ADMIN, 'jwt')]); await I.list(ADMIN, 'jwt')
    assert.deepEqual(await whole(), was, at)
  }
})

test('PKG-I-05 함께 눌러도 하나만, 살펴본 커밋이 아니면 설치하지 않는다', LIMIT, async () => {
  await wipe()
  const both = await Promise.allSettled([put(CS), put(CS), put(SALES)])
  const ok = both.filter((r) => r.status === 'fulfilled')
  assert.ok(ok.length >= 1, JSON.stringify(both.map((r) => r.reason?.message))); for (const r of both) if (r.status === 'rejected') assert.ok(['busy', 'on', 'stop', 'changed', 'owned'].includes(r.reason.code), r.reason.stack)
  const w = await whole(); assert.ok(w.packages.every((p) => / on /.test(p)), JSON.stringify(w.packages)); assert.equal(w.packages.filter((p) => p.startsWith('customer-support')).length, both.slice(0, 2).filter((r) => r.status === 'fulfilled').length)
  assert.equal(new Set(w.skills).size, w.skills.length); assert.equal(w.folders.length, w.skills.length)
  const seen = (await look(FACTORY)).repo.commit
  repo.put({ 'README.md': '# 바뀜\n' })
  await assert.rejects(I.install(ADMIN, 'jwt', FACTORY.id, { commit: seen, roles: roles() }), code('commit'))
  await assert.rejects(I.install(ADMIN, 'jwt', FACTORY.id, { roles: roles() }), code('commit'))
})

test('PKG-I-06 이름이 겹치면 있던 것을 두고 다른 이름으로, 남의 테이블은 건드리지 않는다', LIMIT, async () => {
  await wipe()
  // the company's own: a process of the same id and name, a skill of the same name, tables kept by another process
  await put(SALES, { roles: roles() })
  await q('delete from pro_packages where tenant_id=$1 and package_id=$2', [TENANT, SALES.id])
  const f = await SK.skillFolder('quote-writing'); await fs.writeFile(path.join(f.repo_path, 'SKILL.md'), '---\nname: quote-writing\ndescription: 우리 회사 견적서\n---\n\n# 우리 방식\n')
  const { commitAll } = await import('../lib/folders/git.js'); await commitAll(f.repo_path, '우리 방식', ADMIN); await SK.materialize(f)
  const was = await whole(), d = await look(SALES)
  assert.deepEqual([d.plan.do, d.plan.name, d.plan.named], ['install', '영업기회 관리 2', true])
  assert.deepEqual(d.plan.skills.filter((s) => s.state !== 'same').map((s) => [s.name, s.as, s.state]), [['quote-writing', 'quote-writing-2', 'renamed']])
  assert.match(d.plan.tablesStop, /「영업기회」 테이블은 「영업기회 관리」 프로세스가 이미 맡고/)
  await assert.rejects(put(SALES), code('tables')); assert.deepEqual(await whole(), was)
  await assert.rejects(put(SALES, { withoutTables: true, name: '영업기회 관리' }), code('name'))
  const r = await put(SALES, { withoutTables: true, name: '영업기회 (남부)' })
  assert.deepEqual([r.board, r.tables, r.also], ['/boards/company_sales_pipeline_2', false, []])
  const w = await whole()
  assert.deepEqual(w.tables, was.tables); assert.deepEqual(w.owners, was.owners); assert.deepEqual(w.data, was.data); for (const x of was.defs) assert.ok(w.defs.includes(x)); assert.deepEqual(w.skills.filter((s) => !was.skills.includes(s)), ['quote-writing-2'])
  const [def] = await q('select name, definition from proc_def where tenant_id=$1 and id=$2', [TENANT, 'company_sales_pipeline_2']); assert.equal(def.name, '영업기회 (남부)'); assert.deepEqual(def.definition.activities.find((a) => a.id === 'a_quote').skills, ['quote-writing-2'])
  assert.match(await fs.readFile(path.join(SK.installedDir('quote-writing'), 'SKILL.md'), 'utf8'), /# 우리 방식/); assert.match(await fs.readFile(path.join(SK.installedDir('quote-writing-2'), 'SKILL.md'), 'utf8'), /name: quote-writing-2\n[\s\S]*# 견적서 쓰기/)
  // on the map: a step of the same name is somebody's own work
  const g = G.graph(TENANT); g.nodes.Task.set('계획 검토', { key: '계획 검토', name: '계획 검토', status: 'active', sources: '' })
  assert.match((await look(FACTORY, 'map')).plan.stop, /같은 이름의 단계가 이미 있어요: 「계획 검토」/); await assert.rejects(put(FACTORY, { engine: 'map' }), code('stop'))
})

test('PKG-I-09 휴지통에 있던 것을 말없이 지우지 않고, 함께 만드는 테이블을 미리 말한다', LIMIT, async () => {
  await wipe()
  // somebody's own process in the trash under the package's id: left as it is
  await q(`insert into proc_def (id, name, definition, tenant_id, isdeleted, type) values ($1,'옛 영업','{"mine":true}',$2,true,'bpmn')`, [SALES.pid, TENANT])
  const d = await look(SALES), cust = d.plan.tables.find((t) => t.label === '고객')
  assert.deepEqual([d.plan.trashed, d.plan.key, d.plan.name], [false, `${SALES.pid}_2`, SALES.name])
  assert.deepEqual([cust.from, cust.state, cust.see], [CUSTOMER.name, 'new', 'team']); assert.ok(cust.fields.length > 3 && cust.fields.some((f) => f.sensitive))
  const r = await put(SALES); assert.equal(r.board, `/boards/${SALES.pid}_2`)
  assert.deepEqual((await q('select definition, isdeleted from proc_def where tenant_id=$1 and id=$2', [TENANT, SALES.pid])), [{ definition: { mine: true }, isdeleted: true }])
  // the package's own, changed by the company and then put in the trash: it comes back, and what it was stays as an earlier version
  await q(`update proc_def set isdeleted=true, definition = definition || '{"description":"회사가 고친 것"}' where tenant_id=$1 and id=$2`, [TENANT, `${SALES.pid}_2`])
  const owners = (await whole()).owners, e = await look(SALES)
  assert.deepEqual([e.plan.do, e.plan.trashed, e.plan.key, e.plan.tablesStop], ['install', true, `${SALES.pid}_2`, null])
  await put(SALES)
  const [now] = await q('select isdeleted, definition from proc_def where tenant_id=$1 and id=$2', [TENANT, `${SALES.pid}_2`]); assert.equal(now.isdeleted, false); assert.notEqual(now.definition.description, '회사가 고친 것')
  const vs = await q('select version, definition from proc_def_version where tenant_id=$1 and proc_def_id=$2 order by "timeStamp"', [TENANT, `${SALES.pid}_2`])
  assert.deepEqual(vs.map((v) => [v.version, v.definition.description === '회사가 고친 것']), [['1.0', true], ['2.0', false]])
  assert.deepEqual((await whole()).owners, owners)
})
test('PKG-I-11 회사가 양식만 고쳐도 알아보고, 바꾸기 전의 양식을 이전 버전과 함께 남긴다', LIMIT, async () => {
  // the package needed along with it is being installed by somebody else: said as such
  await wipe(); I.TEST.stopAt = 'crash:skill'; try { await assert.rejects(put(CUSTOMER), code('crash')) } finally { I.TEST.stopAt = null }
  await assert.rejects(put(SALES), code('busy'))
  await wipe(); await put(CUSTOMER)
  const [step] = CUSTOMER.steps, fid = `${CUSTOMER.pid}_${step.id}_form`, mine = async (label) => q(`update form_def set fields_json = fields_json || $3::jsonb, html = replace(html, '</section>', $4) where tenant_id=$1 and id=$2`, [TENANT, fid, JSON.stringify([{ key: 'ours', text: label, type: 'text' }]), `<p>${label}</p></section>`])
  const formNow = async () => (await q('select html, fields_json from form_def where tenant_id=$1 and id=$2', [TENANT, fid]))[0], made = await formNow()
  const { parts } = (await q('select parts from pro_packages where tenant_id=$1', [TENANT]))[0]; assert.equal(Object.keys(parts.forms).length, CUSTOMER.steps.length)
  // what an earlier version names: a form of its own, holding what the company had written, read by that id
  const keptIn = async (version, label) => {
    const [v] = await q('select definition from proc_def_version where tenant_id=$1 and version=$2', [TENANT, version]), id = v.definition.activities.find((a) => a.id === step.id).tool.replace('formHandler:', '')
    assert.equal(id, `${fid}__${parseInt(version, 10)}`); assert.ok(!JSON.stringify(v.definition).match(new RegExp(`${fid}(?!__)`)), '정의 안의 조건도 그 양식을 가리킨다')
    const f = await (await import('../lib/processes.js')).getForm(id); assert.ok(JSON.stringify(f).includes('ours'), '화면이 그 id 로 양식을 읽는다')
    const [row] = await q('select html from form_def where tenant_id=$1 and id=$2', [TENANT, id]); assert.ok(row.html.includes(`<p>${label}</p>`)); assert.ok(!row.html.includes(`name="${fid}"`))
  }
  // a new version: nothing is changed until the person says so
  const at = (p) => `packages/${CUSTOMER.id}/${p}`, m = repo.read(`${CUSTOMER.id}/manifest.json`)
  await mine('우리 칸'); repo.put({ [at('manifest.json')]: JSON.stringify({ ...m, version: '1.0.1' }, null, 2) }); SRC.forget()
  assert.equal((await look(CUSTOMER)).plan.edited, true); const was = await formNow()
  await assert.rejects(put(CUSTOMER), code('edited')); assert.deepEqual(await formNow(), was)
  await put(CUSTOMER, { replace: true }); assert.deepEqual(await formNow(), made); await keptIn('1.0', '우리 칸')
  assert.equal((await q('select 1 from form_def where tenant_id=$1 and proc_def_id=$2', [TENANT, CUSTOMER.pid])).length, CUSTOMER.steps.length)
  // gone back to: a draft reads what was written in the company's own field, by the form that version names
  const [now] = await q('select definition from proc_def where tenant_id=$1 and id=$2', [TENANT, CUSTOMER.pid])
  await q(`update proc_def set definition=(select definition from proc_def_version where tenant_id=$1 and version='1.0') where tenant_id=$1 and id=$2`, [TENANT, CUSTOMER.pid])
  await q(`insert into todolist (id, tenant_id, user_id, proc_inst_id, proc_def_id, activity_id, activity_name, status, start_date, output) values (gen_random_uuid(),$1,$2,'x.2',$3,$4,$5,'DONE',now(),$6)`, [TENANT, WORKER.id, CUSTOMER.pid, step.id, step.name, JSON.stringify({ [`${fid}__1`]: { ours: '적은 값' } })])
  const { factsOf } = await import('../lib/drafts/facts.js'), facts = await factsOf({ id: crypto.randomUUID(), proc_inst_id: 'x.2', proc_def_id: CUSTOMER.pid })
  assert.equal(facts.steps[0].items.find((x) => x.key === 'ours')?.value, '적은 값')
  await q('delete from todolist where tenant_id=$1', [TENANT]); await q('update proc_def set definition=$3 where tenant_id=$1 and id=$2', [TENANT, CUSTOMER.pid, now.definition])
  // out of the trash
  await mine('버린 칸'); await q('update proc_def set isdeleted=true where tenant_id=$1 and id=$2', [TENANT, CUSTOMER.pid])
  // (a case still at a step the package doesn't have: said, not lost)
  await q(`insert into todolist (id, tenant_id, user_id, proc_inst_id, proc_def_id, activity_id, activity_name, status, start_date) values (gen_random_uuid(),$1,$2,'x.1',$3,'a_old','옛 단계','IN_PROGRESS',now())`, [TENANT, WORKER.id, CUSTOMER.pid])
  await assert.rejects(put(CUSTOMER), code('stop')); await q('delete from todolist where tenant_id=$1', [TENANT])
  await put(CUSTOMER); assert.deepEqual(await formNow(), made); await keptIn('3.0', '버린 칸')
  repo.put({ [at('manifest.json')]: JSON.stringify(m, null, 2) }); SRC.forget()
})
test('PKG-I-10 함께 넣는 패키지의 기록도 이어 잡고, 지도에는 다 넣은 뒤 함께 드러난다', LIMIT, async () => {
  await wipe()
  I.TEST.stopAt = 'crash:finish'
  try { await assert.rejects(put(SALES), code('crash')) } finally { I.TEST.stopAt = null }
  const held = await q('select package_id, lease_until from pro_packages where tenant_id=$1 order by 1', [TENANT])
  assert.equal(held.length, 2); assert.equal(+held[0].lease_until, +held[1].lease_until)
  await wipe()
  I.TEST.stopAt = 'crash:finish'
  try { await assert.rejects(put(SALES, { engine: 'map' }), code('crash')) } finally { I.TEST.stopAt = null }
  const status = () => [CUSTOMER, SALES].map((x) => G.graph(TENANT).nodes.Process.get(x.mapKey)?.status || null)
  assert.deepEqual(status(), ['suggested', 'suggested'])
  // stopped while the first is being written: neither shows
  await wipe(); for (const x of [CUSTOMER, SALES]) G.graph(TENANT).nodes.Process.delete(x.mapKey)
  I.TEST.stopAt = 'crash:map'
  try { await assert.rejects(put(SALES, { engine: 'map' }), code('crash')) } finally { I.TEST.stopAt = null }
  assert.deepEqual(status(), ['gone', null])
})
test('PKG-I-07 새 버전은 더하기만 하고, 회사가 고친 것은 물어본다', LIMIT, async () => {
  await wipe(); await put(CUSTOMER); await q('update pro_packages set installed_at=installed_at where tenant_id=$1', [TENANT])
  const id = 'customer-register', at = (p) => `packages/${id}/${p}`, J = (v) => JSON.stringify(v, null, 2)
  const m = repo.read(`${id}/manifest.json`), def = repo.read(`${id}/process/process-definition.json`), form = repo.read(`${id}/forms/company_customer_register_a_register_form.json`), tables = repo.read(`${id}/data/tables.json`)
  const md = P.filesIn(path.join(P.ROOT, id, 'skills/customer-duplicate-check')).get('SKILL.md').toString()
  form.fields.push({ key: 'homepage', text: '홈페이지', type: 'text' }); tables.ops[0].columns.push({ id: 'customer-homepage', name: 'homepage', label: '홈페이지', kind: 'text', sensitive: false }); tables.links.push({ step: 'a_register', source: 'homepage', table: 't-customer', column: 'customer-homepage' })
  repo.put({ [at('manifest.json')]: J({ ...m, version: '1.1.0' }), [at('forms/company_customer_register_a_register_form.json')]: J(form), [at('data/tables.json')]: J(tables), [at('skills/customer-duplicate-check/SKILL.md')]: `${md}\n- 홈페이지도 견준다.\n` })
  SRC.forget()
  let d = await look(CUSTOMER)
  assert.deepEqual([d.at.def.newer, d.plan.do, d.plan.from, d.version, d.plan.edited], [true, 'update', '1.0.0', '1.1.0', false]); assert.deepEqual(d.plan.tables, [{ label: '고객', from: null, state: 'columns', columns: ['홈페이지'], by: null }]); assert.equal(d.plan.skills[0].state, 'update')
  // the company changed its definition
  await q(`update proc_def set definition = jsonb_set(definition, '{activities,0,instruction}', '"우리 회사 방식"') where tenant_id=$1 and id=$2`, [TENANT, CUSTOMER.pid])
  const was = await whole()
  await assert.rejects(put(CUSTOMER), code('edited'))
  // stopped halfway it is the old version again, its skill and its columns too
  I.TEST.stopAt = 'finish'; try { await assert.rejects(put(CUSTOMER, { replace: true }), code('failed')) } finally { I.TEST.stopAt = null }
  assert.deepEqual(await whole(), was); assert.doesNotMatch(await fs.readFile(path.join(SK.installedDir('customer-duplicate-check'), 'SKILL.md'), 'utf8'), /홈페이지도/)
  // a case at a step the new version hasn't
  await q(`insert into todolist (id, tenant_id, user_id, proc_inst_id, proc_def_id, activity_id, activity_name, status, start_date) values (gen_random_uuid(),$1,$2,'x.1',$3,'a_old','옛 단계','IN_PROGRESS',now())`, [TENANT, WORKER.id, CUSTOMER.pid])
  assert.match((await look(CUSTOMER)).plan.stop, /「옛 단계」 1건/); await assert.rejects(put(CUSTOMER, { replace: true }), code('stop')); await q('delete from todolist where tenant_id=$1', [TENANT])
  const r = await put(CUSTOMER, { replace: true }); assert.equal(r.updated, true)
  const w = await whole(); assert.deepEqual(w.packages, ['customer-register def on 1.1.0 company_customer_register']); assert.match(w.tables[0], /customer-homepage/); assert.deepEqual(w.data, ['def company_customer_register 2'])
  assert.match(await fs.readFile(path.join(SK.installedDir('customer-duplicate-check'), 'SKILL.md'), 'utf8'), /홈페이지도/)
  const vs = await q('select version, definition from proc_def_version where tenant_id=$1 order by "timeStamp"', [TENANT]); assert.deepEqual(vs.map((v) => v.version), ['1.0', '2.0']); assert.equal(vs[0].definition.activities[0].instruction, '우리 회사 방식'); assert.notEqual(vs[1].definition.activities[0].instruction, '우리 회사 방식')
  for (const p of await q('select * from pro_sor_processes where tenant_id=$1', [TENANT])) assert.equal(await B.checkDefinition(p), null)
  // a skill the company changed stays as it is
  const f = await SK.skillFolder('customer-duplicate-check'); await fs.appendFile(path.join(f.repo_path, 'SKILL.md'), '\n우리 규칙\n'); await (await import('../lib/folders/git.js')).commitAll(f.repo_path, '우리', ADMIN); await SK.materialize(f)
  repo.put({ [at('manifest.json')]: J({ ...m, version: '1.10.0' }), [at('skills/customer-duplicate-check/SKILL.md')]: md }); SRC.forget()
  d = await look(CUSTOMER); assert.equal(d.plan.skills[0].state, 'kept'); await put(CUSTOMER); assert.match(await fs.readFile(path.join(SK.installedDir('customer-duplicate-check'), 'SKILL.md'), 'utf8'), /우리 규칙/)
  // the same content under an older number is nothing new
  repo.put({ [at('manifest.json')]: J({ ...m, version: '1.2.0' }) }); SRC.forget(); assert.equal((await look(CUSTOMER)).plan.do, 'none')
})

test('PKG-I-08 형식이 틀린 것은 받지 않고, 다른 패키지는 그대로다', LIMIT, async () => {
  await wipe()
  repo.put({ 'packages/customer-support/skills/cause-analysis/run.sh': 'echo hi\n', 'packages/sales-pipeline/README.md': null }); repo.gh.commit(P.REPO, 'main', { 'packages/sales-pipeline/README.md': { symlink: '/etc/hosts' }, 'packages/evil/manifest.json': '{}' }, 'bad')
  SRC.forget()
  const l = await I.list(ADMIN, 'jwt')
  assert.deepEqual(l.broken.map((b) => b.id).sort(), ['customer-support', 'evil', 'sales-pipeline']); assert.match(l.broken.find((b) => b.id === 'customer-support').why[0], /run\.sh/); assert.match(l.broken.find((b) => b.id === 'sales-pipeline').why[0], /링크/)
  await assert.rejects(put(SALES), code('no_package')); await put(FACTORY)
  // an address that isn't there, and one that is turned off — said for the one who runs the server
  for (const [env, want] of [[{ PRO_PACKAGES_REPO: 'uengine-oss/nothing-here' }, 'pkg_no_repo'], [{ PRO_PACKAGES_REF: 'no-branch' }, 'pkg_no_repo'], [{ PRO_PACKAGES_REPO: '0' }, 'pkg_off'], [{ PRO_PACKAGES_REPO: 'https://example.test/a/b' }, 'gh_host']]) {
    const old = Object.fromEntries(Object.keys(env).map((k) => [k, process.env[k]])); Object.assign(process.env, env)
    try { await assert.rejects(I.list(ADMIN, 'jwt'), code(want)) } finally { Object.assign(process.env, old) }
  }
})
