// 스킬의 공개 범위 「구성원」 — 지식에서 바꾼 스킬은 그 항목의 구성원이 실행과 「내 fork」에서 쓴다, 그리고 스킬 항목의 main 은 반영 권한이 있는 사람만
// 바로 쓴다 (openspec/changes/knowledge-types 결정 6 · 14 — server lib/folders/skills.js runAccess · memberSkillsNote · member copies,
// skillForks.js, folders/sources.js · localAgents/devices.js). With the database and real git. 사람 · 회사는 지어낸 것이다(가나정밀 · 정하윤 ·
// 서하린 · 박도윤 · 김서연 · 윤가람).
//   KT-I-16 구성원도 실행과 fork 에서 쓴다 — 실행 이상 구성원의 실행 안내(이름 · 설명 · 사본 경로, /<이름> 이면 먼저), 그 사람의 사본, 반영 권한이 없으면
//           실행 설정은 끄고 한 번 알림(실행 구성원 김서연 — 편집자 서하린은 지식에서 온 스킬이라 반영할 수 있어 켬) · 보기 권한 구성원은 쓰지 않고 fork 도
//           없음 · 서하린의 fork 는 정하윤의 개선 후보
//   KT-I-17 구성원에서 빠지거나 보기로 내려가거나 비공개로 바뀌면 더 쓰지 않는다 — 사본은 곧바로 지워지고 fork 는 「이 스킬은 지금 쓸 수 없어요」,
//           「구성원」으로 되돌리면 다시 씀, 작성자가 아니면 403
//   SA-I-01 main 이 움직이면(바로 올리기) 작성자 사본은 곧바로, 구성원 사본은 그 사람이 다음에 쓸 때 맞춘다 — 만들지 않은 사람의 사본은 만들지
//           않고, 바꾸기는 옆에 다 쓴 뒤 이름 바꾸기
//   SA-I-02 지식에서 바뀐 스킬의 편집자는 지식일 때처럼 main 에 쓴다(사용자 12-12 (나)) — 파일 올리기 · 파일 지우기 · 작업실 main · 내 PC 밀어 넣기 ·
//           대화에서 넣기 · 반영 / 처음부터 스킬로 만든 항목은 지금 규칙 — 반영 권한이 없는 사람의 올리기 · 지우기는 403 skill_main / 회사에 공유하면
//           구성원 사본은 지운다
// Run: node --test --test-concurrency=1 test/skillAudience.integration.test.js  (the local database; tenant "kt-aud-test")
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import fsp from 'node:fs/promises'
import fs from 'node:fs'

const TENANT = 'kt-aud-test'
const ROOT = await fsp.mkdtemp(path.join(os.tmpdir(), 'pgl-kt-aud-'))
const dagents = http.createServer((req, res) => { req.resume(); req.on('end', () => { res.setHeader('content-type', 'application/json'); res.end('{}') }) })
await new Promise((r) => dagents.listen(0, '127.0.0.1', r))
{
  const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..')
  const real = [path.join(repo, 'backends', 'process-gpt'), path.join(os.homedir(), 'process-gpt')].find((p) => fs.existsSync(path.join(p, 'services')))
  const env = real && fs.existsSync(path.join(real, '.env')) ? (await import('dotenv')).parse(fs.readFileSync(path.join(real, '.env'))) : {}
  for (const [k, v] of Object.entries(env)) if (process.env[k] === undefined) process.env[k] = v
}
Object.assign(process.env, { PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_FOLDERS_ROOT: path.join(ROOT, 'folders'), PGPT_ROOT: path.join(ROOT, 'pgpt'),
  PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_DEEPAGENTS_URL: `http://127.0.0.1:${dagents.address().port}`, PRO_BACKGROUND: '0' })
await fsp.mkdir(path.join(ROOT, 'pgpt', 'services'), { recursive: true })
const { q, pool } = await import('../lib/supa.js')
const S = await import('../lib/folders/service.js')
const SK = await import('../lib/folders/skills.js')
const SF = await import('../lib/folders/skillForks.js')
const KT = await import('../lib/folders/knowledgeType.js')
const TR = await import('../lib/folders/trash.js')
const G = await import('../lib/folders/git.js')
const SRC = await import('../lib/folders/sources.js')
const O = await import('../lib/folders/skillOffer.js')
const D = await import('../lib/localAgents/devices.js')
const { folderRoomAccess } = await import('../lib/folders/rooms.js')
const { reindex } = await import('../lib/folders/indexer.js')
const { withLang } = await import('../lib/lang.js')
const db = await q('select 1 from pro_skill_visibility limit 1').then(() => true).catch(() => false)
if (db) await q('insert into tenants (id) values ($1) on conflict do nothing', [TENANT])

const users = []
async function person(name) {
  const u = { id: crypto.randomUUID(), name, email: `${crypto.randomBytes(3).toString('hex')}@kt-aud.test` }
  users.push(u.id)
  await q(`insert into pro_profile (user_id, name, email) values ($1,$2,$3) on conflict (user_id) do update set name=$2`, [u.id, name, u.email])
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)`, [u.id, u.email, name, TENANT])
  return u
}
const PEOPLE = new Map()
const express = (await import('express')).default
const { folderRoutes } = await import('../routes/folders.js')
const app = express()
app.use(express.json())
app.use('/api', folderRoutes((req, res, next) => {
  const u = PEOPLE.get(String(req.headers['x-test-user'] || ''))
  if (!u) return res.status(401).json({ error: 'sign in' })
  req.user = { ...u }; req.session = { access_token: 'test' }
  next()
}))
const server = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
async function api(who, method, p, body) {
  PEOPLE.set(String(who.id), who)
  const r = await fetch(`http://127.0.0.1:${server.address().port}/api${p}`, { method, headers: { 'x-test-user': who.id, 'content-type': 'application/json', 'x-pgl-lang': 'ko' }, ...(body ? { body: JSON.stringify(body) } : {}) })
  return { status: r.status, body: await r.json().catch(() => null) }
}
after(async () => {
  if (db) {
    for (const t of ['pro_folder_sources', 'pro_local_devices']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    for (const t of ['pro_folders', 'pro_skill_visibility', 'resource_pull_requests', 'notifications', 'skill_contributions']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    for (const u of users) {
      await q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [u]).catch(() => {})
      await q(`delete from pro_threads where user_id=$1`, [u]).catch(() => {})
      await q(`delete from pro_profile where user_id=$1`, [u]).catch(() => {})
      await q(`delete from users where id=$1`, [u]).catch(() => {})
    }
  }
  server.close()
  dagents.close()
  await pool.end()
  await fsp.rm(ROOT, { recursive: true, force: true })
})

const ko = (fn) => withLang('ko', fn)
const files = (o) => Object.entries(o).map(([p, t]) => ({ path: p, buf: Buffer.from(t) }))
const code = async (p) => { try { await p; return 200 } catch (e) { return `${e.status}${e.code ? ` ${e.code}` : ''}` } }
const tag = () => crypto.randomBytes(2).toString('hex')
const rowOf = async (f) => (await q('select * from pro_folders where id=$1', [f.id]))[0]
const copyOf = (u, name) => path.join(SK.privateDir(u.id, name), 'SKILL.md')
const MD = (name, extra = '') => `---\nname: ${name}\ndescription: 회의 메모를 가나정밀 회의록 양식으로 정리해요\n${extra}---\n# ${name}\n1. 참석자를 적어요.\n`
// 정하윤's 「회의록-정리」 — uploaded from her computer (a champion folder), its members 서하린 (editor) · 박도윤 (viewer) · 김서연 (runner),
// its type changed into a skill (공개 범위 「구성원」)
async function meetingSkill({ extra = 'allowed-tools: Bash\n' } = {}) {
  const jung = await person('정하윤'), seo = await person('서하린'), park = await person('박도윤'), kim = await person('김서연')
  const name = `회의록-정리-${tag()}`
  const f = await S.createFolder(jung, { name: `회의록-정리 ${tag()}`, champion: true })
  await fsp.writeFile(path.join(f.repo_path, 'SKILL.md'), MD(name, extra))
  await fsp.writeFile(path.join(f.repo_path, '양식.md'), '# 회의록 양식\n')
  await G.commitAll(f.repo_path, '내 PC 에서 올림', { name: jung.name, email: jung.email })
  await reindex(await S.folderById(f.id), { cards: false })
  for (const [who, role] of [[seo, 'editor'], [park, 'viewer'], [kim, 'runner']]) await S.setMember(await S.folderById(f.id), jung, { type: 'user', id: who.id, role })
  await KT.toSkill(await S.folderById(f.id), jung)
  return { jung, seo, park, kim, name, f: await S.folderById(f.id) }
}
// one commit on a branch of the item (a fork's refinement, as its run would leave it)
async function commitOn(f, branch, rel, text) {
  const env = { GIT_INDEX_FILE: path.join(ROOT, `idx-${tag()}`) }
  await G.git(f.repo_path, ['read-tree', `refs/heads/${branch}`], { env })
  const blob = (await G.git(f.repo_path, ['hash-object', '-w', '--stdin'], { input: text })).trim()
  await G.git(f.repo_path, ['update-index', '--add', '--cacheinfo', `100644,${blob},${rel}`], { env })
  const tree = (await G.git(f.repo_path, ['write-tree'], { env })).trim()
  const parent = await G.head(f.repo_path, `refs/heads/${branch}`)
  const who = { GIT_AUTHOR_NAME: 'pgpt-pro', GIT_AUTHOR_EMAIL: 'folders@pgpt-pro.local', GIT_COMMITTER_NAME: 'pgpt-pro', GIT_COMMITTER_EMAIL: 'folders@pgpt-pro.local' }
  const c = (await G.git(f.repo_path, ['commit-tree', tree, '-p', parent, '-m', '참석자 칸'], { env: who })).trim()
  await G.git(f.repo_path, ['update-ref', `refs/heads/${branch}`, c])
}

test('KT-I-16 구성원도 실행과 fork 에서 쓴다', { skip: !db }, async () => ko(async () => {
  const { jung, seo, park, kim, name, f } = await meetingSkill()
  // the skills tab: every member sees it, 「구성원 공개」
  for (const who of [seo, park, kim]) {
    const s = (await SK.listSkills(who)).find((x) => x.name === name)
    assert.deepEqual([s?.member, s?.audience, s?.mine], [true, 'members', false], who.name)
  }
  assert.deepEqual([await SK.runAccess(f, jung), await SK.runAccess(f, seo), await SK.runAccess(f, kim), await SK.runAccess(f, park)], ['author', 'member', 'member', null])
  // 서하린's turn (editor — a skill that was knowledge: she merges it as she did, user 12-12 (나)): the note names it with its description and her
  // own copy (made now); its run settings stay on for her
  const said = '회의록-정리 스킬로 이번 주 회의록 정리해 줘'
  const n1 = await SK.memberSkillsNote(seo, said)
  assert.deepEqual(n1.skills.map((s) => s.name), [name])
  assert.ok(n1.text.includes(`'${name}': 회의 메모를 가나정밀 회의록 양식으로 정리해요 — 사본: ${SK.privateContainer(seo.id, name)}/SKILL.md`), n1.text)
  assert.doesNotMatch(n1.text, /실행 설정 — 설정 파일과 front matter/)
  assert.ok(!n1.text.includes('먼저 쓰세요'), 'no /name: the model chooses')
  assert.equal(await fsp.readFile(copyOf(seo, name), 'utf8'), MD(name, 'allowed-tools: Bash\n'), 'her own run copy')
  assert.deepEqual([n1.skills[0].runs, n1.skills[0].runsOff, n1.skills[0].tell], [[], false, false])
  const n2 = await SK.memberSkillsNote(seo, `/${name} 이번 주 것`)
  assert.match(n2.text, new RegExp(`/${name} 로 불렀어요 — 이 스킬을 먼저 쓰세요`))
  const at = (await rowOf(f)).settings.member_copies[seo.id].at
  await SK.memberSkillsNote(seo, said)
  assert.equal((await rowOf(f)).settings.member_copies[seo.id].at, at, 'not copied again while main is the same')
  // the author's own way stays as it was (not in a member note); a viewer member's runs do not use it
  assert.equal((await SK.memberSkillsNote(jung, said)).text, '')
  assert.equal((await SK.memberSkillsNote(park, said)).text, '')
  assert.ok(!fs.existsSync(copyOf(park, name)))
  // 김서연 (runner) may not merge it: its run settings are off in her runs — said in the note, and once in her chat
  const nk = await SK.memberSkillsNote(kim, said)
  assert.equal(nk.skills[0].runsOff, true)
  assert.match(nk.text, /실행 설정 — 설정 파일과 front matter 의 hooks · allowed-tools 같은 실행 키 — 을 켜지 않아요/)
  assert.deepEqual([nk.skills[0].runs, nk.skills[0].tell], [['allowed-tools'], true])
  await SK.markTold(f.slug, kim.id)
  assert.equal((await SK.memberSkillsNote(kim, said)).skills[0].tell, false, 'told once')
  // 서하린 refines it: her own fork, read through folder_read, a candidate on 정하윤's list
  const { v: fork } = await SF.forkFor(f, seo)
  await commitOn(f, fork.branch, 'SKILL.md', MD(name, 'allowed-tools: Bash\n') + '2. 참석자 칸을 더해요.\n')
  assert.equal((await SF.readForkFile(seo, f.slug, 'SKILL.md')).v.id, fork.id)
  const cands = await SF.candidates(f, jung, { canMerge: true })
  assert.ok(cands.some((c) => c.id === fork.id && c.kind === 'fork'), "on the author's candidates")
  assert.equal(await SK.canMerge(f, kim), false, 'a runner does not merge it')
  // 박도윤: no fork for him
  assert.ok((await SF.readForkFile(park, f.slug, 'SKILL.md')).error)
  // the skill's screen: what each one may
  const g = await api(seo, 'GET', `/folders/${f.slug}`)
  assert.deepEqual([g.body.skill.visibility, g.body.skill.canMerge, g.body.skill.run], ['members', true, 'member'])
  const gk = await api(kim, 'GET', `/folders/${f.slug}`)
  assert.deepEqual([gk.body.skill.canMerge, gk.body.skill.run], [false, 'member'])
}))

test('KT-I-17 구성원에서 빠지거나 보기로 내려가거나 비공개가 되면 더 쓰지 않는다', { skip: !db }, async () => ko(async () => {
  const { jung, seo, kim, name, f } = await meetingSkill({ extra: '' })
  const yoon = await person('윤가람')
  await S.setMember(f, jung, { type: 'user', id: yoon.id, role: 'owner' })
  await SK.memberSkillsNote(seo, '정리')
  await SK.memberSkillsNote(kim, '정리')
  const { v: fork } = await SF.forkFor(f, seo)
  assert.ok(fs.existsSync(copyOf(seo, name)) && fs.existsSync(copyOf(kim, name)))
  // 정하윤 takes 서하린 out: her copy goes at once, her runs and her fork stop
  const r = await api(jung, 'DELETE', `/folders/${f.slug}/members/user/${seo.id}`)
  assert.equal(r.status, 200, JSON.stringify(r.body))
  assert.ok(!fs.existsSync(copyOf(seo, name)), 'her copy went')
  assert.equal((await rowOf(f)).settings.member_copies[seo.id], undefined)
  assert.equal(await SK.runAccess(f, seo), null)
  const rf = await SF.readForkFile(seo, f.slug, 'SKILL.md')
  assert.deepEqual([rf.error, rf.unusable], ['이 스킬은 지금 쓸 수 없어요.', true])
  assert.equal((await SF.turnNote(seo)).text, '', 'her turns do not follow the fork')
  assert.equal((await S.variationById(fork.id)).status, 'open', 'the fork is kept')
  // someone who is not its author: 403 — an owner of the item too
  const no = await api(yoon, 'PATCH', `/folders/${f.slug}`, { skillAudience: 'private' })
  assert.equal(`${no.status} ${no.body.code}`, '403 author_only')
  // 「비공개」: the other members do not run it (김서연's copy goes)
  const p = await api(jung, 'PATCH', `/folders/${f.slug}`, { skillAudience: 'private' })
  assert.equal(p.status, 200, JSON.stringify(p.body))
  assert.equal((await rowOf(f)).settings.skill_audience, undefined)
  assert.ok(!fs.existsSync(copyOf(kim, name)))
  assert.equal((await SK.memberSkillsNote(kim, '정리')).text, '')
  assert.equal(await SK.runAccess(await S.folderById(f.id), kim), null)
  assert.equal((await SK.listSkills(kim)).find((s) => s.name === name)?.audience, 'private', '「비공개 — 작성자만 실행」')
  // back to 「구성원」: the members with the run role run it again
  assert.equal((await api(jung, 'PATCH', `/folders/${f.slug}`, { skillAudience: 'members' })).status, 200)
  assert.deepEqual((await SK.memberSkillsNote(kim, '정리')).skills.map((s) => s.name), [name])
  assert.ok(fs.existsSync(copyOf(kim, name)))
  // down to viewer: her copy goes
  await api(jung, 'POST', `/folders/${f.slug}/members`, { type: 'user', id: kim.id, role: 'viewer' })
  assert.ok(!fs.existsSync(copyOf(kim, name)))
  assert.equal(await SK.runAccess(await S.folderById(f.id), kim), null)
  // (a bad audience, a knowledge item)
  assert.equal((await api(jung, 'PATCH', `/folders/${f.slug}`, { skillAudience: 'tenant' })).body.code, 'bad_audience')
}))

test('SA-I-01 main 이 움직이면 작성자 사본은 곧바로, 구성원 사본은 그 사람이 다음에 쓸 때 맞춘다', { skip: !db }, async () => ko(async () => {
  const { jung, seo, kim, name, f } = await meetingSkill({ extra: '' })
  await SK.memberSkillsNote(kim, '정리')
  await S.upload(await S.folderById(f.id), jung, '양식.md', Buffer.from('# 회의록 양식 2\n'))
  await reindex(await S.folderById(f.id), { cards: false })
  assert.equal(await fsp.readFile(path.join(SK.privateDir(jung.id, name), '양식.md'), 'utf8'), '# 회의록 양식 2\n', "the author's copy follows at once")
  assert.equal(await fsp.readFile(path.join(SK.privateDir(kim.id, name), '양식.md'), 'utf8'), '# 회의록 양식\n', "김서연's copy waits for her next use")
  await SK.memberSkillsNote(kim, '정리')
  assert.equal(await fsp.readFile(path.join(SK.privateDir(kim.id, name), '양식.md'), 'utf8'), '# 회의록 양식 2\n', "김서연's copy follows main when she uses it")
  assert.ok(!fs.existsSync(copyOf(seo, name)), 'nobody else gets one made')
  assert.equal((await rowOf(f)).settings.member_copies[kim.id].main, await G.head(f.repo_path, 'refs/heads/main'))
  assert.deepEqual(fs.readdirSync(path.dirname(SK.privateDir(kim.id, name))).filter((n) => n.includes('.new-') || n.includes('.old-')), [], 'no half copy left beside it')
}))

test('SA-I-02 지식에서 바뀐 스킬의 편집자는 지식일 때처럼 main 에 쓰고, 처음부터 스킬인 항목은 지금 규칙 · 회사에 공유하면 구성원 사본은 지운다', { skip: !db }, async () => ko(async () => {
  const { jung, seo, kim, name, f } = await meetingSkill({ extra: '' })
  assert.ok(f.settings.from_knowledge, 'its type changed from knowledge')
  const main0 = await G.head(f.repo_path, 'refs/heads/main')
  // 서하린 (editor): a file uploaded · through the page · a file to the trash · the workroom's main — as before, when it was knowledge
  await S.upload(f, seo, '메모.md', Buffer.from('x'))
  await TR.trashPath(await S.folderById(f.id), seo, '메모.md')
  // her editor's save passes the same check (it goes on to read the saved file — a stand-in address here, so it fails there, never at 403)
  assert.notEqual(await code(S.saveOfficeEdit(await S.folderById(f.id), seo, { path: '회의록.docx', url: 'http://127.0.0.1:9/storage/v1/object/public/files/a' })), '403 skill_main')
  assert.notEqual(await G.head(f.repo_path, 'refs/heads/main'), main0, 'main moved by the editor')
  assert.equal(await folderRoomAccess(seo, { kind: 'folder', folder: f.id, need: 'editor' }), true)
  assert.equal(await SK.canMerge(await S.folderById(f.id), seo), true, 'she merges its variations, as she did')
  assert.equal(await SK.canMerge(await S.folderById(f.id), kim), false, 'a runner does not')
  // a file put into it from a chat (another knowledge's file dropped on it)
  const FR = await import('../lib/fileRefs.js')
  const notes = await S.createFolder(seo, { name: `서하린 메모 ${tag()}` })
  await S.upload(notes, seo, '납기.md', Buffer.from('# 납기\n'))
  const put = await FR.dropInto(seo, f.slug, [{ src: 'folder', slug: notes.slug, path: '납기.md' }])
  assert.deepEqual(put.map((x) => x.ok), [true], JSON.stringify(put))
  assert.equal((await G.show(f.repo_path, 'main', '납기.md')).toString(), '# 납기\n')
  // her computer pushes into it as before — and the author's too
  const dj = await D.issue(jung, { name: '정하윤의 맥', platform: 'darwin', appVersion: '0.2.8' })
  const ds = await D.issue(seo, { name: '서하린의 맥', platform: 'darwin', appVersion: '0.2.8' })
  for (const [who, d] of [[jung, dj.device], [seo, ds.device]]) {
    await q(`insert into pro_folder_sources (tenant_id, folder_id, user_id, device_id, label, branch) values ($1,$2,$3,$4,'회의록',$5)`, [TENANT, f.id, who.id, d.id, SRC.branchOf(d.id)])
  }
  const claims = (d) => ({ scope: 'sync', tenant: TENANT, folder: String(f.id), device: String(d.id) })
  assert.equal(await D.syncAccess(claims(dj.device), { push: true }), null)
  assert.equal(await D.syncAccess(claims(ds.device), { push: true }), null, "the editor's computer pushes as before")
  const sent = []
  await SRC.receive({ id: String(dj.device.id), tenant: TENANT, userId: jung.id, send: (m) => sent.push(m) }, { type: 'sync:token', folderId: String(f.id) })
  assert.equal(sent[0]?.type, 'sync:token', "the author's computer still syncs the skill")
  // a skill made as a skill (never knowledge): its main only by those who may merge it — an editor member's upload · trash · page upload are 403
  const TEXT = '이 스킬은 작성자 · 담당자가 고쳐요 — 고칠 내용은 변형으로 내 주세요'
  const n2 = `견적서-정리-${tag()}`
  const made = await O.importSkill(jung, { files: files({ 'SKILL.md': MD(n2, ''), '양식.md': '# 견적 양식\n' }) })
  const pure = await SK.skillFolder(made.name)
  assert.ok(!pure.settings?.from_knowledge)
  await S.setMember(pure, jung, { type: 'user', id: seo.id, role: 'editor' })
  const p0 = await G.head(pure.repo_path, 'refs/heads/main')
  assert.equal(await code(S.upload(await S.folderById(pure.id), seo, '메모.md', Buffer.from('x'))), '403 skill_main')
  const up2 = await api(seo, 'POST', `/folders/${pure.slug}/files?path=${encodeURIComponent('메모.md')}`)
  assert.equal(up2.status, 403)
  assert.equal(up2.body.error, TEXT)
  assert.equal(await code(TR.trashPath(await S.folderById(pure.id), seo, '양식.md')), '403 skill_main')
  assert.equal(await G.head(pure.repo_path, 'refs/heads/main'), p0, 'its main as it was')
  assert.equal(await folderRoomAccess(seo, { kind: 'folder', folder: pure.id, need: 'editor' }), false)
  await S.upload(await S.folderById(pure.id), jung, '메모.md', Buffer.from('x'))
  assert.notEqual(await G.head(pure.repo_path, 'refs/heads/main'), p0, 'its author writes it')
  // shared with the company: the members run its install — their own copies go
  await SK.memberSkillsNote(kim, '정리')
  assert.ok(fs.existsSync(copyOf(kim, name)))
  await SK.share(await S.folderById(f.id), jung, 'jwt')
  assert.ok(!fs.existsSync(copyOf(kim, name)))
  assert.equal(await SK.runAccess(await S.folderById(f.id), kim), 'tenant')
  const shared = await api(jung, 'PATCH', `/folders/${f.slug}`, { skillAudience: 'private' })
  assert.equal(`${shared.status} ${shared.body.code}`, '409 shared')
}))
