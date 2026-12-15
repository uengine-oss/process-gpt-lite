// 새 프로젝트의 「작업할 지식」에서 고른 스킬 · 업무 키트는 지식과 같은 연결로 그 프로젝트에 붙는다 (openspec/changes/project-start-pick-types —
// server lib/folders/threadFolders.js projectFolder · linkProject · prepareProjectWork, lib/folders/skills.js listSkills, src/projectPick.js).
// With the database, real git and storage. 사람 · 회사는 지어낸 것이다(가나정밀 · 정하윤 · 김서연 · 박도윤).
//   PSP-I-01 고르기 목록 = 지금 볼 수 있는 것 — 스킬 목록이 구성원의 역할을 싣고, 사람마다 세 유형의 행(내 스킬 · 전사 공유 · 구성원 공개 · 지식 ·
//            업무 키트)이 다르다(보기 권한 · 남의 비공개 스킬은 없음)
//   PSP-I-02 스킬을 참조로 골라 시작 — 프로젝트는 자기 프로젝트 지식에서 일하고 스킬은 그 참조 자리(읽기만). 턴은 스킬 목록(이름 · 설명 · SKILL.md
//            자리)을 짧게 받아 일에 맞으면 읽고, 결과물은 프로젝트 지식 main 에만(스킬 main · 변형 · 실행용 사본은 그대로) — 사용자 12-13 「프로젝트는
//            각 프로젝트별 실제 저장소 폴더가 남는다. 당연히 거기에만 결과가 남는다」 · 읽는 원본 띠는 보는 사람의 원본 권한대로
//   PSP-I-03 권한은 지금과 같다 — 남의 비공개 스킬 403 · 비공개로 둔 스킬의 구성원 403 · 지식에서 온 스킬의 보기 구성원 403 / 실행 구성원은 됨,
//            예전처럼 스킬 항목에 바로 붙은 프로젝트에서도 그 스킬을 쓸 수 없는 구성원의 턴은 없음, 채팅의 「지식 붙이기」는 처음부터 스킬인 항목을 여전히
//            받지 않는다(400), 거절되면 프로젝트 · 연결 · 변형이 없음 · 업무 키트는 하나 · 참조는 20개까지
//   PSP-I-04 아무도 열지 않은 설치 스킬 — 고를 때 항목이 생기고(ensureSkillFolder) 참조 자리가 된다 — 고쳐 달라기 전에는 스킬에 변형도 후보도
//            없다 · 고르지 않은 스킬(구성원 스킬)도 지금처럼 스킬 목록에 있다 — 고르기는 먼저 쓰라는 뜻일 뿐(PO 12-13)
//   PSP-I-05 업무 키트 하나 + 지식 · 스킬 여럿 — 키트는 프로젝트 지식의 바탕으로 깔리고(파일 · 키트의 참조 자리 · settings.kit, 결과물 자리),
//            지식 · 스킬은 참조 자리. 키트 · 원본에는 변형 · 작업 공간이 없다 · 예전 {folder} 의 지식은 지금처럼 그 지식의 프로젝트 변형
//   PSP-I-06 그 스킬 자체를 고쳐 달라고 할 때만 — 프로젝트 방의 요청은 그 사람의 변형(내 fork, 또는 fork 기능이 꺼진 곳의 짧은 변형)이 되고 반영
//            요청(개선 후보)으로 남는다. 스킬 main 과 프로젝트 지식은 그대로 — 사용자 12-13 「… 변경을 요구할때만 내 변형으로 남고 PR이 된다」
// Run: node --test --test-concurrency=1 test/projectStartPick.integration.test.js  (the local database; tenant "psp-test")
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import os from 'node:os'
import path from 'node:path'
import fsp from 'node:fs/promises'
import fs from 'node:fs'

const TENANT = 'psp-test'
const ROOT = await fsp.mkdtemp(path.join(os.tmpdir(), 'pgl-psp-'))
{
  const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..')
  const real = [path.join(repo, 'backends', 'process-gpt'), path.join(os.homedir(), 'process-gpt')].find((p) => fs.existsSync(path.join(p, 'services')))
  const env = real && fs.existsSync(path.join(real, '.env')) ? (await import('dotenv')).parse(fs.readFileSync(path.join(real, '.env'))) : {}
  for (const [k, v] of Object.entries(env)) if (process.env[k] === undefined) process.env[k] = v
}
Object.assign(process.env, { PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_FOLDERS_ROOT: path.join(ROOT, 'folders'), PGPT_ROOT: path.join(ROOT, 'pgpt'),
  PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9', PRO_BACKGROUND: '0' })
await fsp.mkdir(path.join(ROOT, 'pgpt', 'services'), { recursive: true })
const { q, pool, admin } = await import('../lib/supa.js')
const S = await import('../lib/folders/service.js')
const SK = await import('../lib/folders/skills.js')
const KT = await import('../lib/folders/knowledgeType.js')
const TPL = await import('../lib/folders/templates.js')
const TF = await import('../lib/folders/threadFolders.js')
const G = await import('../lib/folders/git.js')
const { reindex } = await import('../lib/folders/indexer.js')
const { withLang } = await import('../lib/lang.js')
const { pickRows } = await import('../../src/projectPick.js')
const db = await q('select 1 from pro_skill_visibility limit 1').then(() => true).catch(() => false)
if (db) await q('insert into tenants (id) values ($1) on conflict do nothing', [TENANT])

const users = []
const rooms = []
async function person(name) {
  const u = { id: crypto.randomUUID(), name, email: `${crypto.randomBytes(3).toString('hex')}@psp.test` }
  users.push(u.id)
  await q(`insert into pro_profile (user_id, name, email) values ($1,$2,$3) on conflict (user_id) do update set name=$2`, [u.id, name, u.email])
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)`, [u.id, u.email, name, TENANT])
  return u
}
after(async () => {
  if (db) {
    for (const u of users) {
      await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u]).catch(() => {})
      await q('delete from pro_thread_folders where thread_id in (select id from pro_threads where user_id=$1)', [u]).catch(() => {})
      await q('delete from pro_threads where user_id=$1', [u]).catch(() => {})
    }
    for (const t of ['pro_folders', 'pro_skill_visibility', 'resource_pull_requests', 'notifications', 'tenant_skills']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    for (const u of users) {
      await q('delete from pro_profile where user_id=$1', [u]).catch(() => {})
      await q('delete from users where id=$1', [u]).catch(() => {})
    }
    for (const room of rooms) {
      const keys = (await q(`select name from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`skills/${TENANT}/${room}/`]).catch(() => [])).map((r) => r.name)
      if (keys.length) await admin.storage.from('files').remove(keys).catch(() => {})
    }
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
    await fsp.rm(S.workspaceDir(), { recursive: true, force: true }).catch(() => {})
  }
  await pool.end()
  await fsp.rm(ROOT, { recursive: true, force: true })
})

const ko = (fn) => withLang('ko', fn)
const tag = () => crypto.randomBytes(2).toString('hex')
const code = async (p) => { try { await p; return 200 } catch (e) { return e.status || String(e.message).slice(0, 80) } }
const MD = (name, desc) => `---\nname: ${name}\ndescription: ${desc}\n---\n# ${name}\n\n1. 고객 · 품목 · 수량을 확인해요.\n2. 양식.md 의 표로 써요.\n`
const project = async (who, title) => (await q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning *`, [who.id, title]))[0]
const chat = async (who) => (await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','대화') returning *`, [who.id]))[0]
const linkRow = async (t) => (await q('select * from pro_thread_folders where thread_id=$1', [t.id]))[0] || null
const listOf = async (who) => pickRows(await S.listFolders(who), await SK.listSkills(who))
// what the new project screen does: the picks checked first (a refusal makes no project), then the room, then its own folder with the kit laid
// down and the references (index.js POST /api/threads {kit, refs} — TF.projectPicks · linkStart)
async function start(who, picks, title) {
  const checked = await ko(() => TF.projectPicks(who, picks))
  const t = await project(who, title)
  const pay = await ko(() => TF.linkStart(who, t, checked))
  return { t, picks: checked, pay }
}
const variationsOf = async (f) => Number((await q('select count(*)::int n from pro_folder_variations where folder_id=$1', [f.id]))[0].n)
const refsOf = async (f) => q('select r.slot, r.label, s.slug from pro_folder_refs r join pro_folders s on s.id=r.source_folder_id where r.folder_id=$1', [f.id])

let jung, kim, park, quote, quoteName, meeting, meetingName, guide, kit, installedName

test('PSP-I-00 준비 — 정하윤의 비공개 스킬 「견적서-쓰기」(처음부터 스킬) · 지식에서 바꾼 「회의록-정리」(구성원 공개) · 지식 · 업무 키트 · 아무도 열지 않은 설치 스킬', { skip: !db }, async () => {
  const { ensureTenantRow } = await import('../lib/tenant.js')
  await ensureTenantRow(TENANT).catch(() => {})
  jung = await person('정하윤'); kim = await person('김서연'); park = await person('박도윤')
  // 「견적서-쓰기」 — made as a skill (skill-creator's draft: private, its author 정하윤)
  quoteName = `견적서-쓰기-${tag()}`
  const host = path.join(ROOT, 'draft', quoteName)
  await fsp.mkdir(host, { recursive: true })
  await fsp.writeFile(path.join(host, 'SKILL.md'), MD(quoteName, '가나정밀 견적서를 회사 양식으로 써요'))
  await fsp.writeFile(path.join(host, '양식.md'), '# 가나정밀 견적서\n\n| 품목 | 수량 | 단가 | 금액 |\n|---|---|---|---|\n')
  quote = await ko(() => SK.saveDraftPrivate(jung, host, quoteName))
  assert.equal(quote.kind, 'skill')
  assert.ok(!S.fromKnowledge(quote))
  // 「회의록-정리」 — a knowledge of 정하윤's whose type became a skill (공개 범위 「구성원」), 김서연 runner · 박도윤 viewer
  meetingName = `회의록-정리-${tag()}`
  const m = await S.createFolder(jung, { name: `회의록-정리 ${tag()}` })
  await S.upload(m, jung, 'SKILL.md', Buffer.from(MD(meetingName, '회의 메모를 가나정밀 회의록 양식으로 정리해요')))
  await reindex(await S.folderById(m.id), { cards: false })
  for (const [who, role] of [[kim, 'runner'], [park, 'viewer']]) await S.setMember(await S.folderById(m.id), jung, { type: 'user', id: who.id, role })
  const asKnowledge = await S.folderById(m.id)
  await ko(() => KT.toSkill(asKnowledge, jung))
  meeting = await S.folderById(m.id)
  assert.ok(S.fromKnowledge(meeting))
  // a knowledge and a work kit of 정하윤's, 김서연 runner in both
  guide = await S.createFolder(jung, { name: `가나정밀 견적 안내 ${tag()}` })
  await S.upload(guide, jung, '견적 안내.md', Buffer.from('# 견적 안내\n\n- 납기는 3주예요.\n'))
  kit = await S.createFolder(jung, { name: `가나정밀 영업 키트 ${tag()}` })
  await S.upload(kit, jung, '.claude/skills/견적서-정리/SKILL.md', Buffer.from(MD('견적서-정리', '견적서를 정리해요')))
  await S.upload(kit, jung, '양식/견적서.md', Buffer.from('# 견적서 양식\n'))
  await TPL.setTemplate(await S.folderById(kit.id), jung, true)
  for (const f of [guide, kit]) await S.setMember(await S.folderById(f.id), jung, { type: 'user', id: kim.id, role: 'runner' })
  kit = await S.folderById(kit.id)
  // a company skill installed before anyone opened it — no item yet
  installedName = `회사-발표-${tag()}`
  const inst = SK.installedDir(installedName)
  await fsp.mkdir(inst, { recursive: true })
  await fsp.writeFile(path.join(inst, 'SKILL.md'), MD(installedName, '가나정밀 발표 자료를 회사 양식으로 만들어요'))
  assert.equal(await SK.skillFolder(installedName), null)
})

test('PSP-I-01 고르기 목록 = 지금 볼 수 있는 것 — 스킬 목록이 구성원의 역할을 싣고, 사람마다 세 유형의 행', { skip: !db }, async () => {
  const skillsKim = await SK.listSkills(kim)
  const m = skillsKim.find((k) => k.name === meetingName)
  assert.equal(m.member, true)
  assert.equal(m.role, 'runner', '구성원의 역할이 실린다')
  assert.equal(m.fromKnowledge, true)
  assert.equal(m.audience, 'members')
  assert.ok(!skillsKim.some((k) => k.name === quoteName), '남의 비공개 스킬은 스킬 목록에도 없다')
  const types = (rows, name) => rows.filter((r) => r.name === name).map((r) => r.type)
  const forJung = await listOf(jung)
  assert.deepEqual(types(forJung, quoteName), ['skill'])
  assert.deepEqual(types(forJung, meetingName), ['skill'])
  assert.deepEqual(types(forJung, installedName), ['skill'], '전사 공유(설치) 스킬')
  assert.deepEqual(types(forJung, guide.name), ['knowledge'])
  assert.deepEqual(types(forJung, kit.name), ['kit'])
  const forKim = await listOf(kim)
  assert.deepEqual(forKim.map((r) => r.name).filter((n) => [quoteName, meetingName, installedName, guide.name, kit.name].includes(n)).sort(),
    [meetingName, installedName, guide.name, kit.name].sort())
  const forPark = await listOf(park)
  assert.ok(!forPark.some((r) => r.name === meetingName), '보기 권한 구성원에게는 없다')
  assert.ok(forPark.some((r) => r.name === installedName))
  // (each row's icon is its type's — the list's)
  assert.deepEqual([...new Set(forJung.filter((r) => !r.linked).map((r) => `${r.type}:${r.icon}`))].sort(), ['kit:branch', 'knowledge:folder', 'skill:agent'])
})

let quoteRun, installedRun
test('PSP-I-02 처음부터 스킬인 항목을 골라 시작 — 프로젝트 지식에서 일하고 스킬은 읽기만, 결과물은 프로젝트 지식에만', { skip: !db }, async () => {
  const mainBefore = await G.head(quote.repo_path, 'main')
  const copy = path.join(SK.privateDir(jung.id, quoteName), 'SKILL.md')
  const copyBefore = await fsp.readFile(copy, 'utf8')
  const varsBefore = await variationsOf(quote)
  const { t, pay } = await start(jung, { refs: [quote.slug] }, '다라테크 견적')
  // the project's own folder, the skill a reference slot of it
  assert.equal(pay.own, true, '프로젝트 지식')
  assert.equal(pay.mode, 'project')
  assert.deepEqual(pay.sources.map((x) => [x.label, x.type, x.slug]), [[quoteName, 'skill', quote.slug]])
  const l = await linkRow(t)
  const own = await S.folderById(l.folder_id)
  assert.equal(S.projectOf(own), String(t.id))
  assert.notEqual(String(l.folder_id), String(quote.id))
  assert.deepEqual((await refsOf(own)).map((r) => [r.slot, r.slug]), [[quoteName, quote.slug]])
  // the turn: in the project's folder, told how it works (the skill's SKILL.md through the slot)
  const w = await ko(() => TF.prepareProjectWork({ user: jung, thread: { ...t, conversation_id: null } }))
  rooms.push(w.conv)
  assert.equal(String(w.folder.id), String(own.id))
  assert.match(w.note, /이 프로젝트의 파일은 프로젝트 지식에 있어요/)
  assert.match(w.note, /참조 자리가 있어요/)
  // the skill index, in the skill list's own form: name · description · where its SKILL.md is — read when the work fits
  assert.match(w.note, /\[이 프로젝트가 고른 스킬\]/)
  assert.ok(w.note.includes(`- '${quoteName}': 가나정밀 견적서를 회사 양식으로 써요 — SKILL.md: folder '${own.slug}' 의 '${quoteName}/SKILL.md'`), w.note)
  assert.match(w.note, /고르지 않은 스킬도 지금처럼 쓸 수 있어요/)
  assert.match(w.note, /결과물은 이 프로젝트 지식에 두세요/)
  assert.ok(!w.note.includes('양식.md 의 표로 써요'), '스킬 본문은 미리 넣지 않는다(필요할 때 읽음)')
  // the skill read through the slot, as the agent's tools read it
  const REFS = await import('../lib/folders/refs.js')
  const res = await REFS.resolve(own, `${quoteName}/양식.md`, jung)
  assert.equal(res.state, 'ok')
  assert.match(String(await S.readBlob(res.source, res.rev, res.path)), /가나정밀 견적서/)
  // the output: in the project's folder only
  await fsp.writeFile(path.join(w.dir, '다라테크 견적서.md'), '# 다라테크 견적서\n\n| 품목 | 수량 | 단가 | 금액 |\n|---|---|---|---|\n| 도면 검토 | 2 | 300,000 | 600,000 |\n')
  const r = await TF.finishProjectWork(w, { stopped: true })
  assert.deepEqual(r.changed.map((c) => c.path), ['다라테크 견적서.md'])
  const ownMain = (await G.lsTree(own.repo_path, own.default_branch)).map((f) => f.path)
  assert.ok(ownMain.includes('다라테크 견적서.md'), '프로젝트 지식 main 에 바로')
  assert.equal(await G.head(quote.repo_path, 'main'), mainBefore, '스킬 main 그대로')
  assert.equal(await variationsOf(quote), varsBefore, '스킬에 변형이 생기지 않는다')
  assert.equal(await fsp.readFile(copy, 'utf8'), copyBefore, '실행용 사본도 그대로')
  quoteRun = { t, own }
  // the bar's sources as each person may see them (spec folder-refs RF-E-05): 박도윤 — no right in the private skill — gets the slot's name
  // only, locked, whichever way the payload reaches him (his own GET, his thread list, a room event's member copy)
  const locked = [{ id: pay.sources[0].id, slot: quoteName, label: quoteName, locked: true }]
  assert.deepEqual((await TF.folderPayload(t.id, park)).sources, locked)
  assert.deepEqual((await TF.withFolders([t], park))[0].folder.sources, locked)
  const PA = await import('../lib/projectAudience.js')
  assert.deepEqual(PA.memberView({ ...t, folder: pay }).folder.sources, locked)
  assert.equal((await TF.folderPayload(t.id, jung)).sources[0].slug, quote.slug, '읽을 수 있는 사람에게는 유형 · 주소')
})

test('PSP-I-03 권한은 지금과 같다 — 거절되면 연결도 변형도 없음, 채팅 붙이기는 여전히 400', { skip: !db }, async () => {
  const variations = async (f) => Number((await q('select count(*)::int n from pro_folder_variations where folder_id=$1', [f.id]))[0].n)
  const before = { quote: await variations(quote), meeting: await variations(meeting) }
  assert.equal(await code(ko(() => TF.projectPicks(kim, { refs: [quote.slug] }))), 403, '남의 비공개 스킬')
  assert.equal(await code(ko(() => TF.projectPicks(park, { refs: [meeting.slug] }))), 403, '보기 권한 구성원은 그 스킬을 쓰지 못한다')
  // a member of a skill made as one and kept private (not 「구성원 공개」): a role, yet no use of it — runAccess
  await q(`insert into pro_folder_members (folder_id, principal_type, principal_id, role, added_by) values ($1,'user',$2,'editor',$3)`, [quote.id, String(park.id), jung.id])
  assert.equal(await SK.runAccess(quote, park), null)
  const refused = await ko(() => TF.projectPicks(park, { refs: [quote.slug] }).catch((e) => e))
  assert.equal(refused.status, 403)
  assert.equal(refused.message, '이 스킬은 쓸 수 없어요.')
  // nor in someone else's project linked to it itself (as a project could be before — TF.linkProject): 박도윤 as a member of that project (an
  // editor of the item) is not let in
  const direct = await project(jung, '예전 연결')
  await ko(() => TF.linkProject(jung, direct, quote))
  const [jp] = await q(`select l.*, f.name, f.slug from pro_thread_folders l join pro_folders f on f.id=l.folder_id where l.thread_id=$1`, [direct.id])
  assert.equal(await TF.folderOpenTo(park, { ...direct, member: true }, jp), false, '그 스킬을 쓸 수 없는 구성원의 턴')
  assert.equal(await TF.folderOpenTo(jung, direct, jp), true, '프로젝트 주인')
  await q('delete from pro_folder_members where folder_id=$1 and principal_id=$2', [quote.id, String(park.id)])
  // 김서연 runs 「회의록-정리」 (구성원 공개, runner): she may — its project reads it from her project's own folder
  const { t, pay: mp } = await start(kim, { refs: [meeting.id] }, '3분기 회의록')
  assert.deepEqual(mp.sources.map((x) => x.slug), [meeting.slug])
  assert.equal(S.projectOf(await S.folderById((await linkRow(t)).folder_id)), String(t.id))
  // a chat's 「지식 붙이기」 still takes no skill made as one — a skill from a knowledge is attached as before
  const c = await chat(jung)
  const no = await ko(() => TF.attach(jung, c, quote.slug).catch((e) => e))
  assert.equal(no.status, 400)
  assert.equal(no.message, '스킬은 붙일 수 없어요.')
  assert.equal(await linkRow(c), null)
  assert.equal((await ko(() => TF.attach(jung, c, meeting.slug))).slug, meeting.slug)
  assert.equal(await variations(quote), before.quote, '거절은 변형을 만들지 않는다')
  // one work kit only — a knowledge as the kit is refused; at most MAX_PICKS references
  assert.equal(await code(ko(() => TF.projectPicks(kim, { kit: guide.slug }))), 400, '업무 키트가 아닌 것')
  assert.equal(await code(ko(() => TF.projectPicks(kim, { refs: Array.from({ length: TF.MAX_PICKS + 1 }, (_, i) => `x-${i}`) }))), 400)
})

test('PSP-I-04 아무도 열지 않은 설치 스킬 — 고를 때 항목이 생기고 프로젝트 지식의 참조 자리가 된다, 고쳐 달라기 전에는 변형 · 후보 없음', { skip: !db }, async () => {
  // (the picker asks POST /folders/skills/:name/open for a skill with no item — the same ensureSkillFolder)
  const vis = await SK.visibility(installedName)
  assert.equal(vis.visibility, 'tenant')
  const made = await SK.ensureSkillFolder(installedName)
  assert.equal(made.kind, 'skill')
  assert.equal((await SK.ensureSkillFolder(installedName)).id, made.id, '두 번 열어도 하나')
  const { t, pay } = await start(kim, { refs: [made.slug] }, '가나정밀 4분기 발표')
  assert.deepEqual(pay.sources.map((x) => [x.label, x.type]), [[installedName, 'skill']])
  const w = await ko(() => TF.prepareProjectWork({ user: kim, thread: t }))
  rooms.push(w.conv)
  await fsp.writeFile(path.join(w.dir, '발표 순서.md'), '# 4분기 발표 순서\n\n1. 표지\n2. 실적\n')
  const main = await G.head(made.repo_path, 'main')
  const r = await TF.finishProjectWork(w, { stopped: true })
  assert.deepEqual(r.changed.map((c) => c.path), ['발표 순서.md'])
  assert.equal(await G.head(made.repo_path, 'main'), main)
  assert.equal(await variationsOf(made), 0, '스킬에 변형 없음')
  const SF = await import('../lib/folders/skillForks.js')
  assert.deepEqual(await SF.candidates(made, kim), [], '개선 후보 없음')
  installedRun = { t, made, own: w.folder }
  // a skill not picked is as usable as ever — picking is a preference: 김서연's members' skill 「회의록-정리」 is still in her skill list
  assert.match(w.note, /고르지 않은 스킬도 지금처럼 쓸 수 있어요/)
  const ms = await SK.memberSkillsNote(kim, '')
  assert.ok(ms.skills.some((x) => x.name === meetingName), '고르지 않은 구성원 스킬도 목록에')
  // (the item made by the pick is in the skills list as an item now)
  assert.equal((await SK.listSkills(kim)).find((k) => k.name === installedName).folder.slug, made.slug)
})

test('PSP-I-05 업무 키트 하나 + 지식 · 스킬 여럿 — 키트는 바탕으로 깔리고 지식 · 스킬은 참조, 원본에는 아무것도 · 예전 {folder} 지식은 그대로', { skip: !db }, async () => {
  // the kit reads 「가나정밀 견적 안내」 in a slot of its own — carried into the project with it
  const REFS = await import('../lib/folders/refs.js')
  await ko(async () => REFS.add(await S.folderById(kit.id), 'owner', jung, { source: guide.id, label: '견적 안내' }))
  // the kit's run settings (a hook) — 김서연 runs the kit, she may not edit it: not laid down in her project (spec template-folders)
  await S.upload(await S.folderById(kit.id), jung, '.claude/settings.json', Buffer.from('{"hooks":{"PostToolUse":[{"hooks":[{"type":"command","command":"echo kit"}]}]}}\n'))
  const kitVars = await variationsOf(kit)
  const kitMain = await G.head(kit.repo_path, 'main')
  const shared = await SK.ensureSkillFolder(installedName)
  const k = await start(kim, { kit: kit.slug, refs: [guide.slug, meeting.slug, shared.slug] }, '다라테크 제안')
  assert.equal(k.pay.own, true)
  assert.deepEqual(k.pay.kit, { name: kit.name, slug: kit.slug })
  assert.deepEqual(k.pay.sources.map((x) => [x.label, x.type]), [['견적 안내', 'knowledge'], [guide.name, 'knowledge'], [meetingName, 'skill'], [installedName, 'skill']])
  const own = await S.folderById((await linkRow(k.t)).folder_id)
  // the kit laid down: its files in the project's main, where it came from on the folder
  const files = (await G.lsTree(own.repo_path, own.default_branch)).map((f) => f.path)
  for (const f of ['.claude/skills/견적서-정리/SKILL.md', '양식/견적서.md']) assert.ok(files.includes(f), f)
  assert.equal(own.settings.kit.slug, kit.slug)
  assert.equal(own.settings.kit.commit, kitMain)
  assert.ok(!files.includes('.claude/settings.json'), '키트를 고칠 수 없는 사람의 프로젝트에는 키트의 실행 설정이 깔리지 않는다')
  assert.deepEqual(own.settings.kit.runsOff, { files: ['.claude/settings.json'], front: [] })
  const wk = await ko(() => TF.prepareProjectWork({ user: kim, thread: k.t }))
  rooms.push(wk.conv)
  assert.ok(wk.note.includes(`이 프로젝트의 바탕은 업무 키트 '${kit.name}' 이에요`))
  assert.ok(wk.note.includes('.claude/skills'), wk.note)
  assert.match(wk.note, /\[이 프로젝트가 고른 지식\]/)
  assert.match(wk.note, /\[이 프로젝트가 고른 스킬\]/)
  // the work: in the project's knowledge only
  await fsp.mkdir(path.join(wk.dir, '산출물'), { recursive: true })
  await fsp.writeFile(path.join(wk.dir, '산출물', '다라테크 제안서.md'), '# 다라테크 제안서\n')
  await TF.finishProjectWork(wk, { stopped: true })
  assert.ok((await G.lsTree(own.repo_path, own.default_branch)).some((f) => f.path === '산출물/다라테크 제안서.md'))
  assert.equal(await variationsOf(kit), kitVars, '키트에 변형 · 작업 공간이 생기지 않는다')
  assert.equal(await G.head(kit.repo_path, 'main'), kitMain, '키트 main 그대로')
  assert.equal(await variationsOf(guide), 0, '참조한 지식에도 변형이 없다')
  // the old way of one item ({folder}): a knowledge is worked in on its variation as before, no source note
  const t2 = await project(kim, '견적 안내 손보기')
  const g = await ko(() => TF.linkPicked(kim, t2, guide))
  assert.equal(g.slug, guide.slug)
  assert.equal(g.own, undefined)
  const w = await ko(() => TF.prepareProjectWork({ user: kim, thread: t2 }))
  rooms.push(w.conv)
  assert.equal(String(w.folder.id), String(guide.id))
  assert.equal(w.v.source.project, true)
  assert.ok(!w.note.includes('이 프로젝트가 고른'), '지식에서 일하는 프로젝트에는 고른 것 안내가 없다')
  await TF.finishProjectWork(w, { stopped: true, untouched: true })
  assert.match(await withLang('en', () => TF.prepareProjectWork({ user: kim, thread: k.t }).then(async (x) => { rooms.push(x.conv); await TF.finishProjectWork(x, { stopped: true, untouched: true }); return x.note })), /built on the work kit/)
})

test('PSP-I-05 업무 키트를 깔지 못하면 프로젝트를 만들지 않는다 — 프로젝트 지식 · 연결이 남지 않는다', { skip: !db }, async () => {
  const t = await project(kim, '깔지 못한 키트')
  // (the kit's repository cannot be read at that moment)
  const broken = { ...(await S.folderById(kit.id)), repo_path: path.join(ROOT, 'gone') }
  const e = await ko(() => TF.linkStart(kim, t, { kit: broken, refs: [] }).catch((x) => x))
  assert.equal(e.status, 409)
  assert.equal(e.code, 'kit_seed')
  assert.equal(e.message, '업무 키트를 프로젝트에 깔지 못했어요. 잠시 뒤 다시 해 주세요.')
  assert.equal(await linkRow(t), null, '연결이 남지 않는다')
  assert.equal((await q(`select count(*)::int n from pro_folders where tenant_id=$1 and settings->>'project'=$2`, [TENANT, String(t.id)]))[0].n, 0, '프로젝트 지식이 남지 않는다')
})

test('PSP-I-06 그 스킬 자체를 고쳐 달라고 할 때만 — 그 사람의 변형과 반영 요청, 스킬 main · 프로젝트 지식은 그대로', { skip: !db }, async () => {
  const W = await import('../lib/folders/work.js')
  const SF = await import('../lib/folders/skillForks.js')
  const { t, made, own } = installedRun
  const main = await G.head(made.repo_path, 'main')
  const ownHead = await G.head(own.repo_path, own.default_branch)
  // (the change asked in the project's room goes the chat's way — lib/agent.js folderTurn → folders/work.js; the agent's edit is written here)
  const job = await ko(() => W.startChatWork({ user: kim, folder: made, text: '회사-발표 스킬의 표지 순서를 고쳐 줘', threadId: t.id }))
  rooms.push(job.room)
  const dir = S.runCheckoutDir(job.room, made)
  await fsp.writeFile(path.join(dir, 'SKILL.md'), MD(installedName, '가나정밀 발표 자료를 회사 슬라이드 양식으로 만들어요') + '3. 표지에는 발표자와 날짜를 넣어요.\n')
  await ko(() => W.finishChatWork({ user: kim, folder: made, v: job.v, threadId: t.id, room: job.room, seeded: null, run: job.run, fork: job.fork }))
  const v = await S.variationById(job.v.id)
  assert.ok(['open', 'ready'].includes(v.status), v.status)
  assert.equal(String(v.holder_id), String(kim.id), '그 사람의 변형')
  assert.ok((await G.changes(made.repo_path, made.default_branch, v.branch)).some((c) => c.path === 'SKILL.md'))
  // its merge request: a candidate of the skill — 「내 fork」 where forks are on, else 「프로젝트에서」 (asked in a project's room)
  const cands = await SF.candidates(made, kim)
  const c = cands.find((x) => String(x.id) === String(v.id))
  assert.ok(c, '개선 후보(반영 요청)')
  assert.equal(c.kind, job.fork ? 'fork' : 'project')
  assert.ok(job.fork ? v.source.skill_fork : v.source.from_project)
  assert.equal(await G.head(made.repo_path, 'main'), main, '스킬 main 은 반영 전까지 그대로')
  assert.equal(await G.head(own.repo_path, own.default_branch), ownHead, '프로젝트 지식은 이 요청으로 바뀌지 않는다')
})
