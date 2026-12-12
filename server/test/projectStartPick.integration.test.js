// 새 프로젝트의 「작업할 지식」에서 고른 스킬 · 업무 키트는 지식과 같은 연결로 그 프로젝트에 붙는다 (openspec/changes/project-start-pick-types —
// server lib/folders/threadFolders.js projectFolder · linkProject · prepareProjectWork, lib/folders/skills.js listSkills, src/projectPick.js).
// With the database, real git and storage. 사람 · 회사는 지어낸 것이다(가나정밀 · 정하윤 · 김서연 · 박도윤).
//   PSP-I-01 고르기 목록 = 지금 볼 수 있는 것 — 스킬 목록이 구성원의 역할을 싣고, 사람마다 세 유형의 행(내 스킬 · 전사 공유 · 구성원 공개 · 지식 ·
//            업무 키트)이 다르다(보기 권한 · 남의 비공개 스킬은 없음)
//   PSP-I-02 처음부터 스킬인 항목을 골라 시작 — 같은 연결(pro_thread_folders mode project) · 프로젝트의 변형이 그 스킬 항목에, 프로젝트 턴은 그 변형을
//            작업 폴더로 받고 SKILL.md 를 먼저 읽으라는 안내, 바꾼 것은 변형에만(스킬 main · 실행용 사본은 그대로) — 작성자는 반영할 수 있다
//   PSP-I-03 권한은 지금과 같다 — 남의 비공개 스킬 403 · 비공개로 둔 스킬의 구성원 403(남의 그 스킬 프로젝트에서도 턴 없음) · 지식에서 온 스킬의
//            보기 구성원 403 / 실행 구성원은 됨,
//            채팅의 「지식 붙이기」는 처음부터 스킬인 항목을 여전히 받지 않는다(400), 거절되면 연결도 변형도 없음
//   PSP-I-04 아무도 열지 않은 설치 스킬 — 고를 때 항목이 생기고(POST /folders/skills/:name/open 과 같은 ensureSkillFolder) 주소로 연결된다,
//            반영 권한이 없는 사람의 프로젝트 변형은 스킬 main 을 바꾸지 않고, 그 변형의 반영 요청은 개선 후보에 「프로젝트에서」로
//   PSP-I-05 업무 키트 · 지식도 같은 부름 — 키트는 그 프로젝트 전용 작업 공간(기존 「이 키트로 일 시작」과 같은 연결), 지식은 지금처럼(스킬 안내 없음)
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
// what the new project screen does: the item checked first (a refusal makes no project), then the room, then the same link (index.js POST /api/threads)
async function start(who, key, title) {
  const folder = await ko(() => TF.projectFolder(who, { folder: key }))
  const t = await project(who, title)
  const pay = await ko(() => TF.linkProject(who, t, folder))
  return { t, folder, pay }
}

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

let quoteRun
test('PSP-I-02 처음부터 스킬인 항목을 골라 시작 — 같은 연결, 프로젝트 변형, SKILL.md 안내, 바꾼 것은 변형에만', { skip: !db }, async () => {
  const mainBefore = await G.head(quote.repo_path, 'main')
  const copy = path.join(SK.privateDir(jung.id, quoteName), 'SKILL.md')
  const copyBefore = await fsp.readFile(copy, 'utf8')
  const { t, pay } = await start(jung, quote.slug, '다라테크 견적')
  assert.equal(pay.slug, quote.slug)
  assert.equal(pay.mode, 'project')
  const l = await linkRow(t)
  assert.equal(l.mode, 'project')
  assert.equal(String(l.folder_id), String(quote.id))
  const w = await ko(() => TF.prepareProjectWork({ user: jung, thread: { ...t, conversation_id: null } }))
  rooms.push(w.conv)
  assert.equal(String(w.folder.id), String(quote.id))
  assert.equal(w.v.source.project, true)
  assert.equal(w.v.source.thread_id, String(t.id))
  assert.ok(!w.v.source.skill_fork, '프로젝트 변형은 「내 fork」가 아니다')
  assert.match(w.note, /지식 '.+' 에서 작업해요/, '지식과 같은 안내')
  assert.match(w.note, /이 지식의 유형은 스킬이에요 — 맨 위의 SKILL\.md 가 이 스킬의 지침이에요/)
  assert.match(w.note, /SKILL\.md/)
  assert.ok(w.note.includes('양식.md'), '작업 폴더의 파일')
  // the turn fixes the form in the project's working folder
  await fsp.writeFile(path.join(w.dir, '양식.md'), '# 가나정밀 견적서\n\n| 품목 | 수량 | 단가 | 금액 | 납기 |\n|---|---|---|---|---|\n')
  const r = await TF.finishProjectWork(w, { stopped: true })
  assert.deepEqual(r.changed.map((c) => c.path), ['양식.md'])
  assert.equal(await G.head(quote.repo_path, 'main'), mainBefore, '스킬 main 은 그대로 — 반영해야 들어간다')
  assert.equal(await fsp.readFile(copy, 'utf8'), copyBefore, '실행용 사본도 그대로')
  quoteRun = { t, v: r.variation }
  assert.equal(await SK.canMerge(quote, jung), true, '작성자는 이 변형을 반영할 수 있다')
  assert.equal(await SK.canMerge(quote, kim), false)
})

test('PSP-I-03 권한은 지금과 같다 — 거절되면 연결도 변형도 없음, 채팅 붙이기는 여전히 400', { skip: !db }, async () => {
  const variations = async (f) => Number((await q('select count(*)::int n from pro_folder_variations where folder_id=$1', [f.id]))[0].n)
  const before = { quote: await variations(quote), meeting: await variations(meeting) }
  assert.equal(await code(ko(() => TF.projectFolder(kim, { folder: quote.slug }))), 403, '남의 비공개 스킬')
  assert.equal(await code(ko(() => TF.projectFolder(park, { folder: meeting.slug }))), 403, '보기 권한 구성원')
  // a member of a skill made as one and kept private (not 「구성원 공개」): a role, yet no use of it — runAccess
  await q(`insert into pro_folder_members (folder_id, principal_type, principal_id, role, added_by) values ($1,'user',$2,'editor',$3)`, [quote.id, String(park.id), jung.id])
  assert.equal(await SK.runAccess(quote, park), null)
  const refused = await ko(() => TF.projectFolder(park, { folder: quote.slug }).catch((e) => e))
  assert.equal(refused.status, 403)
  assert.equal(refused.message, '이 스킬은 쓸 수 없어요.')
  // nor in someone else's project of it: 정하윤's 「다라테크 견적」 works in it — 박도윤 as a member of that project (an editor of the item) is not let in
  const [jp] = await q(`select l.*, f.name, f.slug from pro_thread_folders l join pro_folders f on f.id=l.folder_id where l.thread_id=$1`, [quoteRun.t.id])
  assert.equal(await TF.folderOpenTo(park, { ...quoteRun.t, member: true }, jp), false, '그 스킬을 쓸 수 없는 구성원의 턴')
  assert.equal(await TF.folderOpenTo(jung, quoteRun.t, jp), true, '프로젝트 주인')
  await q('delete from pro_folder_members where folder_id=$1 and principal_id=$2', [quote.id, String(park.id)])
  // 김서연 runs 「회의록-정리」 (구성원 공개, runner): she may
  const { t } = await start(kim, meeting.id, '3분기 회의록')
  assert.equal(String((await linkRow(t)).folder_id), String(meeting.id))
  // (a company-shared skill made as one: a member of someone's project who may use it — and has the editor role — works in it as before)
  const shared = await SK.ensureSkillFolder(installedName)
  await q(`insert into pro_folder_members (folder_id, principal_type, principal_id, role, added_by) values ($1,'user',$2,'editor',$3) on conflict do nothing`, [shared.id, String(park.id), kim.id])
  const sp = await start(kim, shared.slug, '공유 스킬 프로젝트')
  const [sl] = await q(`select l.*, f.name, f.slug from pro_thread_folders l join pro_folders f on f.id=l.folder_id where l.thread_id=$1`, [sp.t.id])
  assert.equal(await TF.folderOpenTo(park, { ...sp.t, member: true }, sl), true, '쓸 수 있는 편집 구성원')
  await q('delete from pro_folder_members where folder_id=$1 and principal_id=$2', [shared.id, String(park.id)])
  // a chat's 「지식 붙이기」 still takes no skill made as one — a skill from a knowledge is attached as before
  const c = await chat(jung)
  const no = await ko(() => TF.attach(jung, c, quote.slug).catch((e) => e))
  assert.equal(no.status, 400)
  assert.equal(no.message, '스킬은 붙일 수 없어요.')
  assert.equal(await linkRow(c), null)
  assert.equal((await ko(() => TF.attach(jung, c, meeting.slug))).slug, meeting.slug)
  assert.equal(await variations(quote), before.quote, '거절은 변형을 만들지 않는다')
})

test('PSP-I-04 아무도 열지 않은 설치 스킬 — 고를 때 항목이 생기고 주소로 연결, 반영 권한이 없으면 main 은 그대로', { skip: !db }, async () => {
  // (the picker asks POST /folders/skills/:name/open for a skill with no item — the same ensureSkillFolder)
  const vis = await SK.visibility(installedName)
  assert.equal(vis.visibility, 'tenant')
  const made = await SK.ensureSkillFolder(installedName)
  assert.equal(made.kind, 'skill')
  assert.equal((await SK.ensureSkillFolder(installedName)).id, made.id, '두 번 열어도 하나')
  const { t, pay } = await start(kim, made.slug, '가나정밀 4분기 발표')
  assert.equal(pay.slug, made.slug)
  const w = await ko(() => TF.prepareProjectWork({ user: kim, thread: t }))
  rooms.push(w.conv)
  assert.equal(String(w.v.holder_id), String(kim.id))
  await fsp.writeFile(path.join(w.dir, '발표 순서.md'), '# 4분기 발표 순서\n\n1. 표지\n2. 실적\n')
  const main = await G.head(made.repo_path, 'main')
  const r = await TF.finishProjectWork(w, { stopped: true })
  assert.deepEqual(r.changed.map((c) => c.path), ['발표 순서.md'])
  assert.equal(await G.head(made.repo_path, 'main'), main)
  assert.equal(await SK.canMerge(made, kim), false, '반영은 작성자 · 담당자 — 김서연의 변형은 제안으로 남는다')
  // her 「반영 요청」 from the project's variation: a candidate of the skill, said as 「프로젝트에서」 (not 「옛 후보」)
  const SF = await import('../lib/folders/skillForks.js')
  assert.deepEqual((await SF.candidates(made, kim)).map((c) => c.id), [], '요청하기 전에는 후보가 아니다')
  const pv = await S.variationById(w.v.id)
  await ko(() => SK.requestMerge(made, pv, kim))
  const cands = await SF.candidates(made, kim)
  assert.deepEqual(cands.map((c) => [String(c.id), c.kind]), [[String(w.v.id), 'project']])
  assert.deepEqual(cands[0].files.map((f) => f.path), ['발표 순서.md'])
  // (the item made by the pick is in the skills list as an item now)
  assert.equal((await SK.listSkills(kim)).find((k) => k.name === installedName).folder.slug, made.slug)
})

test('PSP-I-05 업무 키트 · 지식도 같은 부름 — 키트는 전용 작업 공간, 지식은 지금처럼(스킬 안내 없음)', { skip: !db }, async () => {
  const k = await start(kim, kit.id, '다라테크 제안')
  assert.ok(k.pay.template, '업무 키트에서 시작한 작업 공간')
  assert.match(k.pay.variation.branch, /^var\/t\//)
  const ws = await S.variationById(k.pay.variation.id)
  assert.equal(ws.source.template.folder_id, String(kit.id))
  const g = await start(kim, guide.slug, '견적 안내 손보기')
  assert.equal(g.pay.slug, guide.slug)
  const w = await ko(() => TF.prepareProjectWork({ user: kim, thread: g.t }))
  rooms.push(w.conv)
  assert.ok(!w.note.includes('이 지식의 유형은 스킬이에요'), '지식에는 스킬 안내가 없다')
  await TF.finishProjectWork(w, { stopped: true, untouched: true })
  assert.equal(TF.skillNote(guide), '')
  assert.equal(TF.skillNote(kit), '')
  assert.match(withLang('en', () => TF.skillNote(quote)), /This item is a skill/)
})
