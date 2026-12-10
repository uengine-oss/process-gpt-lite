// 스킬이 든 폴더 — with the database, real git and a stand-in deepagents (its skill upload: 「회사에 공유」) (openspec/changes/folder-as-skill,
// server lib/folders/skillOffer.js). 사람 · 회사는 지어낸 것이다(가나정밀 · 윤가람 · 정하윤).
//   FSK-I-01 스킬 폴더 만들기 — 비공개: 내 스킬(kind skill · private), 내 실행이 읽는 사본(.pro-skills/<나>/<이름>/SKILL.md), 남의 목록에는 없음
//   FSK-I-02 스킬 폴더 만들기 — 회사에 공유: 한 번 더 확인이 없으면 409(아무것도 만들지 않음) · 확인하면 deepagents 설치(upload) · tenant · 설치 자리, 누구의 목록에도
//   FSK-I-03 같은 이름: 409 name_taken(반영 권한 있으면 canReplace) · 권한 없는 사람의 「새 내용으로 바꾸기」 403 · 작성자는 변형(새 내용만, main 그대로)
//   FSK-I-04 일반 폴더로 올림 → SKILL.md 둘을 알아차림: 묻는 상태 · 올린 사람의 채팅에 「스킬이 포함된 폴더입니다」 카드 · 목록
//   FSK-I-05 둘 골라 등록 → 각자 스킬 폴더, 원래 폴더는 그대로 · 묻는 것이 끝나면 카드는 「등록함」, 필요한 스킬은 스킬 목록에 「없음」으로
//   FSK-I-06 「이 폴더는 묻지 않기」 → 새 SKILL.md 가 와도 묻지 않음 · 「나중에」는 그때뿐 — 동기화로 새 SKILL.md 가 오면 그것만 다시 물음
//   FSK-I-07 미리 보기에서 고른 것(expect)은 묻지 않음 · 권한: 보기 권한자는 등록 못 함(403) · 묻지도 않음(ask:false) · 받을 편집자가 없으면 카드 없이 띠만
//   FSK-I-08 서버가 다시 봄: 비밀 이름 · 열쇠 모양 · 폴더 밖 경로 · SKILL.md 없음 · description 없음 — 거절된 이름은 비어 있음
//   FSK-I-09 회사에 공유가 실패함(설치가 거절됨) → 내 스킬(비공개)로 남고 까닭을 돌려줌 — 스킬 폴더에서 다시 공유할 수 있음
//   FSK-I-10 같은 폴더에 다른 사람이 새로 올림 → 처음 카드는 「다른 사람에게 넘김」으로 닫히고 새로 올린 사람에게 카드 하나(열린 카드는 폴더마다 하나)
//   FSK-I-11 등록한 뒤 원래 폴더의 SKILL.md 가 바뀜 → 그 스킬에 「새 내용으로 바꾸기」 후보(변형 + 반영 요청) · 반영 권한자에게 알림, 다시 바뀌면 같은
//            후보를 갱신(열린 후보는 하나), 반영된 뒤 바뀌면 새 후보 · 같은 내용 · 원본 SKILL.md 가 지워지면 후보 없음
//   FSK-I-12 묻는 중에 SKILL.md 가 지워짐 → 그 스킬은 묻는 목록에서 빠지고, 모두 빠지면 카드는 「빠짐」으로 닫힘
//   FSK-I-13 여러 요청이 한꺼번에 묻는 상태를 바꿔도 하나도 잃지 않음(폴더 행을 잡고 바꿈) · 카드를 닫는 것도 그 안에서 — 띠와 카드가 어긋나지 않음
//   FSK-I-14 띠의 「같은 이름」은 내가 볼 수 있는 이름만(회사 스킬 · 내 비공개) — 남의 비공개 이름은 띠 응답에 없고, 등록하면 그래도 409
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
// (refuse: the next uploads fail — a share that does not get through)
const stand = { refuse: false }
const dagents = http.createServer((req, res) => {
  const chunks = []
  req.on('data', (c) => chunks.push(c))
  req.on('end', () => {
    uploads.push({ url: req.url, bytes: Buffer.concat(chunks).length })
    res.setHeader('content-type', 'application/json')
    if (stand.refuse) { res.statusCode = 503; return res.end('{"error":"skill store unavailable"}') }
    res.end('{}')
  })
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
    for (const t of ['pro_folders', 'pro_skill_visibility', 'resource_pull_requests', 'notifications', 'skill_contributions']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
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
  await reindex(await S.folderBySlug(f.slug), { cards: false, by: who.id })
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
  const pack = { files: files({ 'SKILL.md': MD.price, '단가표.csv': '품목,단가\n도면 검토,300000\n' }), share: true, jwt: 'jwt' }
  // 「회사에 공유」 without the one more confirmation: refused, nothing made
  assert.equal(await status(O.importSkill(yoon, pack)), '409 company_confirm')
  assert.equal(await SK.visibility('단가표-찾기'), null)
  assert.equal(uploads.length, before)
  // with run settings in its front matter the refusal says so
  const runsMd = '---\nname: 배포-돕기\ndescription: 배포를 도와요\nhooks:\n  PreToolUse: []\n---\n'
  const e = await O.importSkill(yoon, { files: files({ 'SKILL.md': runsMd }), share: true }).catch((x) => x)
  assert.equal(`${e.status} ${e.code}`, '409 runs_confirm')
  assert.deepEqual(e.runs, ['hooks'])
  const r = await O.importSkill(yoon, { ...pack, companyOk: true })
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
  assert.equal(card.content.text, '스킬이 포함된 지식입니다. 해당 스킬을 등록할까요?')
  assert.equal(card.content.folder, kit.slug)
  assert.equal(card.content.state, 'ask')
  const view = await O.offerView(kit, yoon, 'owner')
  assert.equal(view.ask, true)
  assert.deepEqual(view.skills.map((s) => [s.name, s.problem]), [['견적서-쓰기', null], ['고장', 'no_front'], ['단가-찾기', null]])
  assert.equal(await status(O.registerFrom(kit, yoon, { dir: '.claude/skills/고장' })), '400 no_front')
  // two of them; the first calls one that is nowhere
  const a = await O.registerFrom(kit, yoon, { dir: '.claude/skills/견적서-쓰기', needs: [{ name: '견적-PDF', why: 'PDF 로 바꿔요' }] })
  assert.equal(await status(O.registerFrom(kit, yoon, { dir: '.claude/skills/단가표-찾기', share: true, jwt: 'jwt' })), '409 company_confirm')
  const b = await O.registerFrom(kit, yoon, { dir: '.claude/skills/단가표-찾기', share: true, companyOk: true, jwt: 'jwt' })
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

test('FSK-I-07 미리 보기에서 고른 것 · 권한', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const kim = await person('김서연')
  const f = await S.createFolder(yoon, { name: '고른 스킬' })
  await S.setMember(f, yoon, { type: 'user', id: kim.id, role: 'viewer' })
  await O.expect(f, ['견적서-쓰기'])
  await put(f, yoon, { '견적서-쓰기/SKILL.md': MD.quote.replace('견적서-쓰기', '견적-고름'), '다른/SKILL.md': MD.memo.replace('회의록-정리', '다른-것') })
  assert.deepEqual((await offerOf(f)).pending, ['다른'], 'the one chosen in the preview is not asked about')
  // a viewer cannot register (the route asks for 'editor') — and is not asked: the band's answer says ask:false to them
  assert.equal(await status(S.access(f.slug, kim, 'editor')), '403')
  const g = await S.folderBySlug(f.slug)
  const seen = await O.offerView(g, kim, 'viewer')
  assert.equal(seen.ask, false)
  assert.equal(seen.canRegister, false)
  assert.equal((await O.offerView(g, yoon, 'owner')).ask, true)
  // nobody to hand the card to (no uploader known, the commit's author is no one here, the folder's maker cannot edit it): no card —
  // the band asks its editors
  const h = await S.createFolder(yoon, { name: '받을 사람 없음' })
  await q('update pro_folders set created_by=$2 where id=$1', [h.id, kim.id])
  await fsp.mkdir(path.join(h.repo_path, 'x'), { recursive: true })
  await fsp.writeFile(path.join(h.repo_path, 'x/SKILL.md'), MD.memo.replace('회의록-정리', '받을-사람-없음'))
  await G.commitAll(h.repo_path, '동기화', { name: '바깥 사람', email: 'outside@fsk.test' })
  await O.noticeAdded(await S.folderBySlug(h.slug), ['x/SKILL.md'])
  const st = await offerOf(h)
  assert.deepEqual(st.pending, ['x'])
  assert.ok(!st.card, 'no card for one who cannot open it')
  assert.equal((await cards(kim)).length, 0)
}))

test('FSK-I-08 서버가 다시 보는 것 — 비밀 · 열쇠 · 경로 · SKILL.md · description', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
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

test('FSK-I-09 회사에 공유가 실패하면 내 스킬로 남고 까닭을 돌려준다', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  stand.refuse = true
  try {
    const r = await O.importSkill(yoon, { files: files({ 'SKILL.md': MD.memo.replace('회의록-정리', '공유-실패') }), share: true, companyOk: true, jwt: 'jwt' })
    assert.equal(r.visibility, 'private')
    assert.match(r.shareError, /503|skill store unavailable/)
    assert.equal((await SK.visibility('공유-실패')).visibility, 'private')
    assert.ok(fs.existsSync(path.join(SK.privateDir(yoon.id, '공유-실패'), 'SKILL.md')), 'his own runs read it')
    assert.ok(!fs.existsSync(SK.installedDir('공유-실패')))
  } finally { stand.refuse = false }
}))

test('FSK-I-10 다른 사람이 새로 올리면 처음 카드는 넘기고, 새로 올린 사람에게 카드 하나', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const jung = await person('정하윤')
  const f = await folderWith(yoon, '함께 쓰는 키트', { 'README.md': '# 키트\n', 'a/SKILL.md': MD.memo.replace('회의록-정리', '넘김-하나') }, { editor: jung })
  const mine = (u) => cards(u).then((l) => l.filter((c) => c.content.folder === f.slug))
  assert.equal((await mine(yoon)).length, 1)
  assert.equal((await mine(yoon))[0].content.state, 'ask')
  // 정하윤 puts another one there while it still asks: 윤가람's card is handed over, she gets the one card
  await put(f, jung, { 'b/SKILL.md': MD.pdf.replace('PDF-만들기', '넘김-둘') })
  const [y] = await mine(yoon)
  assert.equal(y.content.state, 'handed')
  assert.equal(y.content.to, '정하윤')
  const j = await mine(jung)
  assert.equal(j.length, 1)
  assert.equal(j[0].content.state, 'ask')
  assert.deepEqual(j[0].content.dirs.sort(), ['a', 'b'])
  const st = await offerOf(f)
  assert.equal(st.card, j[0].id)
  assert.equal(st.by, jung.id)
  // she puts one more: her own card is brought up to date — still one open card for the folder
  await put(f, jung, { 'c/SKILL.md': MD.pdf.replace('PDF-만들기', '넘김-셋') })
  assert.equal((await mine(jung)).length, 1)
  assert.deepEqual((await mine(jung))[0].content.dirs.sort(), ['a', 'b', 'c'])
  const open = [...await mine(yoon), ...await mine(jung)].filter((c) => c.content.state === 'ask')
  assert.equal(open.length, 1)
}))

test('FSK-I-11 원래 폴더의 SKILL.md 가 바뀌면 그 스킬에 개선 후보 — 하나를 갱신, 반영 뒤엔 새로', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const jung = await person('정하윤')
  const f = await folderWith(yoon, '견적 원본', { 'skills/견적-원본/SKILL.md': MD.quote.replace('견적서-쓰기', '견적-원본'), 'skills/견적-원본/양식.md': 'v1\n' }, { editor: jung })
  const reg = await O.registerFrom(f, yoon, { dir: 'skills/견적-원본' })
  const skill = await S.folderBySlug(reg.slug)
  const open = () => q(`select * from pro_folder_variations where folder_id=$1 and source->>'origin'=$2 and status in ('open','ready','conflicted')`, [skill.id, `${f.id}:skills/견적-원본`])
  // registering made nothing to propose (the skill is the source as it was)
  assert.equal((await open()).length, 0)
  // 정하윤 changes the source's form: one candidate, with its merge request, and 윤가람 (the author) is told
  await put(f, jung, { 'skills/견적-원본/양식.md': 'v2\n' })
  let [v] = await open()
  assert.ok(v, 'a candidate')
  assert.equal(v.status, 'ready')
  assert.deepEqual(v.source.from, { slug: f.slug, name: '견적 원본', dir: 'skills/견적-원본' })
  assert.equal((await G.show(skill.repo_path, v.branch, '양식.md')).toString(), 'v2\n')
  assert.equal((await G.show(skill.repo_path, 'main', '양식.md')).toString(), 'v1\n', 'main is not written over')
  const [pr] = await q(`select * from resource_pull_requests where id=$1`, [v.source.pr_id])
  assert.equal(pr?.status, 'OPEN')
  assert.equal(pr.resource_id, '견적-원본')
  const told = await q(`select * from notifications where tenant_id=$1 and user_id::text=$2 and url=$3`, [TENANT, yoon.id, `/folders/${skill.slug}/v/${v.id}`])
  assert.equal(told.length, 1)
  // another change: the same candidate gets it (one more commit), still one open candidate, one notice
  await put(f, jung, { 'skills/견적-원본/양식.md': 'v3\n', 'skills/견적-원본/새 양식.md': '추가\n' })
  const now = await open()
  assert.equal(now.length, 1)
  assert.equal(now[0].id, v.id)
  assert.equal((await G.show(skill.repo_path, now[0].branch, '양식.md')).toString(), 'v3\n')
  assert.equal(Number((await G.git(skill.repo_path, ['rev-list', '--count', `main..${now[0].branch}`])).trim()), 2)
  assert.equal((await q(`select count(*)::int n from notifications where tenant_id=$1 and url=$2`, [TENANT, `/folders/${skill.slug}/v/${v.id}`]))[0].n >= 1, true)
  // a change outside the registered sub-folder: nothing
  await put(f, jung, { 'README.md': '# 원본\n' })
  assert.equal((await open())[0].head_commit, now[0].head_commit)
  // merged (or closed): the next change makes a new candidate
  await q(`update pro_folder_variations set status='merged' where id=$1`, [v.id])
  await put(f, jung, { 'skills/견적-원본/양식.md': 'v4\n' })
  ;[v] = await open()
  assert.ok(v && v.id !== now[0].id, 'a new candidate')
  // the source's SKILL.md deleted: nothing proposed
  await q(`update pro_folder_variations set status='discarded' where id=$1`, [v.id])
  await fsp.rm(path.join(f.repo_path, 'skills/견적-원본/SKILL.md'))
  await G.commitAll(f.repo_path, 'SKILL.md 지움', { name: jung.name, email: jung.email })
  await reindex(await S.folderBySlug(f.slug), { cards: false, by: jung.id })
  assert.equal((await open()).length, 0)
}))

test('FSK-I-12 묻는 중에 SKILL.md 가 지워지면 묻는 목록에서 빠지고, 모두 빠지면 카드는 「빠짐」', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const f = await folderWith(yoon, '지울 스킬', { 'x/SKILL.md': MD.memo.replace('회의록-정리', '지울-하나'), 'y/SKILL.md': MD.pdf.replace('PDF-만들기', '지울-둘') })
  assert.deepEqual((await offerOf(f)).pending.sort(), ['x', 'y'])
  const gone = async (rel) => {
    await fsp.rm(path.join(f.repo_path, rel))
    await G.commitAll(f.repo_path, `${rel} 지움`, { name: yoon.name, email: yoon.email })
    await reindex(await S.folderBySlug(f.slug), { cards: false, by: yoon.id })
  }
  await gone('x/SKILL.md')
  assert.deepEqual((await offerOf(f)).pending, ['y'])
  assert.equal((await cards(yoon)).find((c) => c.content.folder === f.slug).content.state, 'ask')
  await gone('y/SKILL.md')
  assert.deepEqual((await offerOf(f)).pending, [])
  assert.equal((await cards(yoon)).find((c) => c.content.folder === f.slug).content.state, 'gone')
  assert.equal((await O.offerView(f, yoon, 'owner')).ask, false)
}))

test('FSK-I-13 여러 요청이 한꺼번에 바꿔도 묻는 상태를 잃지 않는다', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const f = await S.createFolder(yoon, { name: '한꺼번에' })
  const dirs = Array.from({ length: 12 }, (_, i) => `d${i}`)
  // (each on its own connection — as two app servers would: the folder's row is the one place they meet)
  await Promise.all(dirs.map((d) => O.expect(f, [d])))
  const st = await offerOf(f)
  assert.deepEqual(Object.keys(st.quiet).sort(), [...dirs].sort())
  // two notices at once for different people: one open card
  const jung = await person('정하윤')
  await S.setMember(f, yoon, { type: 'user', id: jung.id, role: 'editor' })
  await fsp.mkdir(path.join(f.repo_path, 'p'), { recursive: true })
  await fsp.writeFile(path.join(f.repo_path, 'p/SKILL.md'), MD.memo.replace('회의록-정리', '동시-하나'))
  await fsp.mkdir(path.join(f.repo_path, 'q'), { recursive: true })
  await fsp.writeFile(path.join(f.repo_path, 'q/SKILL.md'), MD.memo.replace('회의록-정리', '동시-둘'))
  await G.commitAll(f.repo_path, '둘', { name: yoon.name, email: yoon.email })
  const g = await S.folderBySlug(f.slug)
  await Promise.all([O.noticeAdded(g, ['p/SKILL.md'], { by: yoon.id }), O.noticeAdded(g, ['q/SKILL.md'], { by: jung.id })])
  const all = [...await cards(yoon), ...await cards(jung)].filter((c) => c.content.folder === f.slug)
  assert.equal(all.filter((c) => c.content.state === 'ask').length, 1)
  assert.deepEqual((await offerOf(f)).pending.sort(), ['p', 'q'])
  // 「나중에」 and a new SKILL.md from the same person at once: the card is closed holding the row, so the band and the card agree —
  // something still asked about ⇔ an open card (a guard: the window the old order left was too narrow to hit here on purpose)
  const h = await S.createFolder(yoon, { name: '한꺼번에 닫기' })
  await fsp.mkdir(path.join(h.repo_path, 'a'), { recursive: true })
  await fsp.writeFile(path.join(h.repo_path, 'a/SKILL.md'), MD.memo.replace('회의록-정리', '닫기-하나'))
  await fsp.mkdir(path.join(h.repo_path, 'b'), { recursive: true })
  await fsp.writeFile(path.join(h.repo_path, 'b/SKILL.md'), MD.memo.replace('회의록-정리', '닫기-둘'))
  await G.commitAll(h.repo_path, '둘', { name: yoon.name, email: yoon.email })
  const k = await S.folderBySlug(h.slug)
  await O.noticeAdded(k, ['a/SKILL.md'], { by: yoon.id })
  for (let i = 0; i < 10; i++) {
    await Promise.all([O.dismiss(k, yoon), O.noticeAdded(k, [i % 2 ? 'a/SKILL.md' : 'b/SKILL.md'], { by: yoon.id })])
    const st = await offerOf(h)
    const open = (await cards(yoon)).filter((c) => c.content.folder === h.slug && c.content.state === 'ask').length
    assert.equal(open, (st.pending || []).length ? 1 : 0, `round ${i}: pending ${JSON.stringify(st.pending)} · open cards ${open}`)
  }
}))

test('FSK-I-14 띠의 「같은 이름」은 내가 볼 수 있는 이름만 — 남의 비공개 이름은 알리지 않고, 등록하면 409', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const jung = await person('정하윤')
  await O.importSkill(jung, { files: files({ 'SKILL.md': MD.memo.replace('회의록-정리', '숨은-이름') }) })
  await O.importSkill(jung, { files: files({ 'SKILL.md': MD.memo.replace('회의록-정리', '회사-이름') }), share: true, companyOk: true, jwt: 'jwt' })
  await O.importSkill(yoon, { files: files({ 'SKILL.md': MD.memo.replace('회의록-정리', '내-이름') }) })
  const f = await folderWith(yoon, '이름 겹침', {
    '숨은/SKILL.md': MD.memo.replace('회의록-정리', '숨은-이름'),
    '회사/SKILL.md': MD.memo.replace('회의록-정리', '회사-이름'),
    '내것/SKILL.md': MD.memo.replace('회의록-정리', '내-이름'),
  }, { editor: jung })
  const by = (v) => Object.fromEntries(v.skills.map((s) => [s.dir, s.taken]))
  const mine = by(await O.offerView(f, yoon, 'owner'))
  assert.equal(mine['숨은'], null, "someone else's private skill's name is not told")
  assert.deepEqual(mine['회사'], { canReplace: false })
  assert.deepEqual(mine['내것'], { canReplace: true })
  // the one whose private skill it is sees it as theirs
  assert.deepEqual(by(await O.offerView(f, jung, 'editor'))['숨은'], { canReplace: true })
  // registering it is still refused — the name is taken, whoever's it is
  assert.equal(await status(O.registerFrom(f, yoon, { dir: '숨은' })), '409 name_taken')
}))
