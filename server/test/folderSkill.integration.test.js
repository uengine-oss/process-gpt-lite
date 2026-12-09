// 스킬이 든 폴더 — with the database, real git and a stand-in deepagents (its skill upload: 「회사에 공유」) (openspec/changes/folder-as-skill,
// server lib/folders/skillOffer.js). 사람 · 회사는 지어낸 것이다(가나정밀 · 윤가람 · 정하윤).
//   FSK-I-01 스킬 폴더 만들기 — 비공개: 내 스킬(kind skill · private), 내 실행이 읽는 사본(.pro-skills/<나>/<이름>/SKILL.md), 남의 목록에는 없음
//   FSK-I-02 스킬 폴더 만들기 — 회사에 공유: deepagents 설치(upload) · tenant · 설치 자리(skills/<회사>/local/<이름>), 누구의 목록에도
//   FSK-I-03 같은 이름: 409 name_taken(반영 권한 있으면 canReplace) · 권한 없는 사람의 「새 내용으로 바꾸기」 403 · 작성자는 변형(새 내용만, main 그대로)
//   FSK-I-04 일반 폴더로 올림 → SKILL.md 둘을 알아차림: 묻는 상태 · 올린 사람의 채팅에 「스킬이 포함된 폴더입니다」 카드 · 목록
//   FSK-I-05 둘 골라 등록 → 각자 스킬 폴더, 원래 폴더는 그대로 · 묻는 것이 끝나면 카드는 「등록함」, 필요한 스킬은 스킬 목록에 「없음」으로
//   FSK-I-06 「이 폴더는 묻지 않기」 → 새 SKILL.md 가 와도 묻지 않음 · 「나중에」는 그때뿐 — 동기화로 새 SKILL.md 가 오면 그것만 다시 물음
//   FSK-I-07 미리 보기에서 고른 것(expect)은 묻지 않음 · 권한: 보기 권한자는 등록 못 함(403) · 비밀 · 열쇠 · 경로는 서버가 다시 봄
// Run: node --test --test-concurrency=1 test/folderSkill.integration.test.js  (the local database; tenant "fsk-test")
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import fsp from 'node:fs/promises'
import fs from 'node:fs'

const TENANT = 'fsk-test'
const ROOT = await fsp.mkdtemp(path.join(os.tmpdir(), 'pgl-fsk-'))
// a stand-in deepagents: the skill upload 「회사에 공유」 sends (folders/skills.js share)
const uploads = []
const dagents = http.createServer((req, res) => {
  const chunks = []
  req.on('data', (c) => chunks.push(c))
  req.on('end', () => { uploads.push({ url: req.url, bytes: Buffer.concat(chunks).length }); res.setHeader('content-type', 'application/json'); res.end('{}') })
})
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
const O = await import('../lib/folders/skillOffer.js')
const G = await import('../lib/folders/git.js')
const { reindex } = await import('../lib/folders/indexer.js')
const { withLang } = await import('../lib/lang.js')
const db = await q('select 1 from pro_skill_visibility limit 1').then(() => true).catch(() => false)
if (db) await q('insert into tenants (id) values ($1) on conflict do nothing', [TENANT])

const users = []
async function person(name) {
  const u = { id: crypto.randomUUID(), name, email: `${crypto.randomBytes(3).toString('hex')}@fsk.test` }
  users.push(u.id)
  await q(`insert into pro_profile (user_id, name, email) values ($1,$2,$3) on conflict (user_id) do update set name=$2`, [u.id, name, u.email])
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)`, [u.id, u.email, name, TENANT])
  return u
}
after(async () => {
  if (db) {
    for (const t of ['pro_folders', 'pro_skill_visibility']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    for (const u of users) {
      await q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [u]).catch(() => {})
      await q(`delete from pro_threads where user_id=$1`, [u]).catch(() => {})
      await q(`delete from pro_profile where user_id=$1`, [u]).catch(() => {})
      await q(`delete from users where id=$1`, [u]).catch(() => {})
    }
  }
  dagents.close()
  await pool.end()
  await fsp.rm(ROOT, { recursive: true, force: true })
})

const MD = {
  quote: '---\nname: 견적서-쓰기\ndescription: 단가표로 가나정밀 견적서를 써요\n---\n# 견적서 쓰기\n1. 단가는 「단가표-찾기」 스킬로 찾아요.\n2. 양식.md 에 채워요.\n',
  price: '---\nname: 단가표-찾기\ndescription: 품목 이름으로 단가표에서 단가를 찾아요\n---\n단가표.csv 를 읽어요.\n',
  memo: '---\nname: 회의록-정리\ndescription: 회의 메모를 회의록으로 정리해요\n---\n# 회의록\n',
  pdf: '---\nname: PDF-만들기\ndescription: 문서를 PDF 로 바꿔요\n---\n',
}
const files = (o) => Object.entries(o).map(([p, t]) => ({ path: p, buf: Buffer.from(t) }))
const ko = (fn) => withLang('ko', fn)
const status = async (p) => { try { await p; return 200 } catch (e) { return `${e.status}${e.code ? ` ${e.code}` : ''}` } }
const pgpt = (...p) => path.join(ROOT, 'pgpt', 'services/deepagents', ...p)
const cards = async (u) => q(`select m.* from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.kind='skill_offer' order by m.created_at`, [u.id])
const offerOf = async (f) => ((await q('select settings from pro_folders where id=$1', [f.id]))[0].settings || {}).skill_offer || {}
async function folderWith(owner, name, content, { editor = null, viewer = null } = {}) {
  const f = await S.createFolder(owner, { name })
  for (const [who, role] of [[editor, 'editor'], [viewer, 'viewer']]) if (who) await S.setMember(f, owner, { type: 'user', id: who.id, role })
  await put(f, owner, content)
  return S.folderBySlug(f.slug)
}
async function put(f, who, content) {
  const out = await S.uploadMany(f, who, files(content), { label: '견적 키트', session: crypto.randomBytes(8).toString('hex') })
  assert.ok(out.commit, JSON.stringify(out.refused))
  await reindex(await S.folderBySlug(f.slug), { cards: false })
}

test('FSK-I-01 비공개 스킬 — 내 스킬, 내 실행이 읽는 사본', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const jung = await person('정하윤')
  const r = await O.importSkill(yoon, { files: files({ 'SKILL.md': MD.memo, '양식.md': '# 회의록 양식\n' }) })
  assert.equal(r.name, '회의록-정리')
  assert.equal(r.visibility, 'private')
  const f = await S.folderBySlug(r.slug)
  assert.equal(f.kind, 'skill')
  assert.equal(f.settings.skill_name, '회의록-정리')
  assert.deepEqual(f.settings.from, { upload: 'page' })
  assert.equal((await SK.visibility('회의록-정리')).visibility, 'private')
  const copy = path.join(SK.privateDir(yoon.id, '회의록-정리'), 'SKILL.md')
  assert.equal(await fsp.readFile(copy, 'utf8'), MD.memo, 'his own runs read this copy')
  assert.ok(!fs.existsSync(SK.installedDir('회의록-정리')), 'not installed for the company')
  assert.ok((await SK.listSkills(yoon)).some((s) => s.name === '회의록-정리' && s.visibility === 'private' && s.mine))
  assert.ok(!(await SK.listSkills(jung)).some((s) => s.name === '회의록-정리'), 'nobody else sees a private skill')
  // (a lower-case skill.md at the top is SKILL.md where runs look)
  const low = await O.importSkill(yoon, { files: files({ 'skill.md': MD.pdf }) })
  assert.ok(fs.existsSync(path.join(SK.privateDir(yoon.id, low.name), 'SKILL.md')))
}))

test('FSK-I-02 회사에 공유 — 설치되고 누구의 목록에도', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const jung = await person('정하윤')
  const before = uploads.length
  const r = await O.importSkill(yoon, { files: files({ 'SKILL.md': MD.price, '단가표.csv': '품목,단가\n도면 검토,300000\n' }), share: true, jwt: 'jwt' })
  assert.equal(r.visibility, 'tenant')
  assert.equal(uploads.length, before + 1)
  assert.match(uploads.at(-1).url, /\/skills\/upload/)
  assert.equal((await SK.visibility('단가표-찾기')).visibility, 'tenant')
  assert.equal(await fsp.readFile(path.join(SK.installedDir('단가표-찾기'), '단가표.csv'), 'utf8'), '품목,단가\n도면 검토,300000\n', 'the company\'s runs read the installed copy')
  assert.ok((await SK.listSkills(jung)).some((s) => s.name === '단가표-찾기' && s.visibility === 'tenant'))
}))

test('FSK-I-03 같은 이름 — 409 · 403 · 작성자는 변형으로', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const jung = await person('정하윤')
  await O.importSkill(yoon, { files: files({ 'SKILL.md': MD.quote.replace('견적서-쓰기', '견적-요약'), '양식.md': 'v1\n' }) })
  const again = { files: files({ 'SKILL.md': MD.quote.replace('견적서-쓰기', '견적-요약'), '양식.md': 'v2\n', '새파일.md': 'new\n' }) }
  // the author: 409, and he may put the new content in
  const e1 = await O.importSkill(yoon, again).catch((e) => e)
  assert.equal(e1.status, 409)
  assert.equal(e1.code, 'name_taken')
  assert.equal(e1.canReplace, true)
  // someone else: 409 without that, and 403 when they try
  const e2 = await O.importSkill(jung, again).catch((e) => e)
  assert.equal(`${e2.status} ${e2.code} ${e2.canReplace}`, '409 name_taken false')
  assert.equal(await status(O.importSkill(jung, { ...again, replace: true })), '403 not_allowed')
  // another name is fine
  assert.equal((await O.importSkill(jung, { ...again, name: '견적-요약-2' })).name, '견적-요약-2')
  // the author's 「새 내용으로 바꾸기」: a variation with exactly the new files; main as it was
  const r = await O.importSkill(yoon, { ...again, replace: true })
  assert.equal(r.replaced, true)
  const f = await S.folderBySlug(r.slug)
  const v = await S.variationById(r.variation)
  assert.equal(v.status, 'ready')
  const onBranch = (await G.lsTree(f.repo_path, v.branch)).map((x) => x.path).sort()
  assert.deepEqual(onBranch, ['SKILL.md', '새파일.md', '양식.md'])
  assert.equal((await G.show(f.repo_path, v.branch, '양식.md')).toString(), 'v2\n')
  assert.equal((await G.show(f.repo_path, 'main', '양식.md')).toString(), 'v1\n', 'main is not written over')
}))

test('FSK-I-04 · 05 일반 폴더로 올림 → 알아차리고 묻기 → 둘 골라 등록', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const kit = await folderWith(yoon, '가나정밀 견적 키트', { 'README.md': '# 견적 키트\n', '.claude/skills/견적서-쓰기/SKILL.md': MD.quote, '.claude/skills/견적서-쓰기/양식.md': '# 양식\n',
    '.claude/skills/단가표-찾기/SKILL.md': MD.price.replace('단가표-찾기', '단가-찾기'), '.claude/skills/단가표-찾기/단가표.csv': '품목,단가\n', '.claude/skills/고장/SKILL.md': '그냥 글\n' })
  const st = await offerOf(kit)
  assert.deepEqual(st.pending.sort(), ['.claude/skills/견적서-쓰기', '.claude/skills/고장', '.claude/skills/단가표-찾기'])
  const [card] = await cards(yoon)
  assert.ok(card, 'a card in the chat of the person who put it there')
  assert.equal(card.content.text, '스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?')
  assert.equal(card.content.folder, kit.slug)
  assert.equal(card.content.state, 'ask')
  const view = await O.offerView(kit, yoon, 'owner')
  assert.equal(view.ask, true)
  assert.deepEqual(view.skills.map((s) => [s.name, s.problem]), [['견적서-쓰기', null], ['고장', 'no_front'], ['단가-찾기', null]])
  assert.equal(await status(O.registerFrom(kit, yoon, { dir: '.claude/skills/고장' })), '400 no_front')
  // two of them; the first calls one that is nowhere
  const a = await O.registerFrom(kit, yoon, { dir: '.claude/skills/견적서-쓰기', needs: [{ name: '견적-PDF', why: 'PDF 로 바꿔요' }] })
  const b = await O.registerFrom(kit, yoon, { dir: '.claude/skills/단가표-찾기', share: true, jwt: 'jwt' })
  assert.equal(a.visibility, 'private')
  assert.equal(b.visibility, 'tenant')
  const sa = await S.folderBySlug(a.slug)
  assert.deepEqual((await G.lsTree(sa.repo_path, 'main')).map((x) => x.path).sort(), ['SKILL.md', '양식.md'], 'the sub-folder\'s files, at the skill\'s top')
  assert.deepEqual(sa.settings.from, { slug: kit.slug, name: kit.name, dir: '.claude/skills/견적서-쓰기' })
  const after1 = await offerOf(kit)
  assert.deepEqual(after1.pending, ['.claude/skills/고장'])
  assert.deepEqual(after1.registered, { '.claude/skills/견적서-쓰기': '견적서-쓰기', '.claude/skills/단가표-찾기': '단가-찾기' })
  // the folder itself stays a plain folder with its files
  const k2 = await S.folderBySlug(kit.slug)
  assert.equal(k2.kind, 'managed')
  assert.ok((await G.lsTree(k2.repo_path, 'main')).some((x) => x.path === '.claude/skills/견적서-쓰기/SKILL.md'))
  // what it still needs: in the skills list
  assert.deepEqual((await SK.listSkills(yoon)).find((s) => s.name === '견적서-쓰기').needs.map((n) => n.name), ['견적-PDF'])
  // 「나중에」 for the broken one: the card says what came of it
  await O.dismiss(kit, yoon)
  assert.equal((await cards(yoon))[0].content.state, 'later')
  assert.equal((await O.offerView(kit, yoon, 'owner')).ask, false)
  assert.equal((await O.offerView(kit, yoon, 'owner', { all: true })).skills.length, 3, 'the menu\'s 「스킬로 등록」 still finds them')
}))

test('FSK-I-06 「이 폴더는 묻지 않기」 · 동기화로 새 SKILL.md 가 오면 다시 묻기', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const jung = await person('정하윤')
  // a folder whose newest SKILL.md was put there by 정하윤 (an editor): she is the one asked
  const a = await folderWith(yoon, '팀 스킬 모음', { 'README.md': '# 팀\n' }, { editor: jung })
  await put(a, jung, { 'skills/회의록-정리/SKILL.md': MD.memo.replace('회의록-정리', '회의록-요약') })
  assert.deepEqual((await offerOf(a)).pending, ['skills/회의록-정리'])
  assert.equal((await cards(jung)).filter((c) => c.content.folder === a.slug).length, 1)
  assert.equal((await cards(yoon)).filter((c) => c.content.folder === a.slug).length, 0)
  await O.dismiss(a, jung)
  // a new SKILL.md comes later (a computer's sync, another upload): only that one is asked about
  await put(a, jung, { 'skills/PDF-만들기/SKILL.md': MD.pdf.replace('PDF-만들기', 'PDF-변환') })
  assert.deepEqual((await offerOf(a)).pending, ['skills/PDF-만들기'])
  const mine = (await cards(jung)).filter((c) => c.content.folder === a.slug)
  assert.equal(mine.length, 2, 'the answered card stays, a new one asks')
  assert.equal(mine.at(-1).content.state, 'ask')
  // an edit of a SKILL.md already there is not a new one
  await put(a, jung, { 'skills/PDF-만들기/SKILL.md': `${MD.pdf}\n고침\n` })
  assert.equal((await cards(jung)).filter((c) => c.content.folder === a.slug).length, 2)
  // 「이 폴더는 묻지 않기」: kept in the folder's settings — nothing more is asked
  await O.dismiss(a, jung, { never: true })
  assert.equal((await offerOf(a)).never, true)
  await put(a, jung, { 'skills/세 번째/SKILL.md': MD.memo.replace('회의록-정리', '세-번째') })
  assert.deepEqual((await offerOf(a)).pending, [])
  assert.equal((await cards(jung)).filter((c) => c.content.folder === a.slug).length, 2)
  assert.equal((await O.offerView(a, jung, 'editor')).ask, false)
}))

test('FSK-I-07 미리 보기에서 고른 것 · 권한 · 서버가 다시 보는 것', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const kim = await person('김서연')
  const f = await S.createFolder(yoon, { name: '고른 스킬' })
  await S.setMember(f, yoon, { type: 'user', id: kim.id, role: 'viewer' })
  await O.expect(f, ['견적서-쓰기'])
  await put(f, yoon, { '견적서-쓰기/SKILL.md': MD.quote.replace('견적서-쓰기', '견적-고름'), '다른/SKILL.md': MD.memo.replace('회의록-정리', '다른-것') })
  assert.deepEqual((await offerOf(f)).pending, ['다른'], 'the one chosen in the preview is not asked about')
  // a viewer cannot register (the route asks for 'editor')
  assert.equal(await status(S.access(f.slug, kim, 'editor')), '403')
  // the files are looked at again here: a secret's name, a key of a sure shape, a path out of the skill
  const key = `${'gh'}${'p_'}${'Kd83'.repeat(9)}`
  assert.equal(await status(O.importSkill(yoon, { files: files({ 'SKILL.md': MD.pdf.replace('PDF-만들기', '비밀1'), '.env': 'TOKEN=1\n' }) })), '422 refused')
  assert.equal(await status(O.importSkill(yoon, { files: files({ 'SKILL.md': MD.pdf.replace('PDF-만들기', '비밀2'), 'deploy.js': `const t = '${key}'\n` }) })), '422 refused')
  assert.equal(await status(O.importSkill(yoon, { files: files({ 'SKILL.md': MD.pdf.replace('PDF-만들기', '비밀3'), '../up.txt': 'x' }) })), '400 bad_path')
  assert.equal(await status(O.importSkill(yoon, { files: files({ 'README.md': '# no skill\n' }) })), '400 no_skill_md')
  assert.equal(await status(O.importSkill(yoon, { files: files({ 'SKILL.md': '---\nname: 설명없음\n---\n' }) })), '400 no_description')
  // nothing of a refused one stays: its name is free
  assert.equal(await SK.visibility('비밀1'), null)
}))
