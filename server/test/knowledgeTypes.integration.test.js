// 지식 · 스킬 · 업무 키트는 한 항목의 유형이다 — with the database, real git, a stand-in github.com (test/fixtures/fakeGithub.mjs), a stand-in
// deepagents (회사 공유) and a stand-in desktop link (the chat's 「폴더를 올릴까요?」) (openspec/changes/knowledge-types — server
// lib/folders/knowledgeType.js). 사람 · 회사는 지어낸 것이다(가나정밀 · 윤가람 · 정하윤 · 서하린 · 박도윤 · 김서연).
//   KT-I-01 첫 내용으로 정한다 — GitHub 저장소 다섯: 참고 파일 → 지식 · 맨 위 SKILL.md → 같은 항목이 스킬(구성원) · .claude 묶음 → 업무 키트(지정 기록:
//           윤가람 · 등록할 때 정함) · CLAUDE.md 만 → 지식 · 「지식으로 두기」 → 지식(type_kept, 제안 없음) / 「GitHub 와 동기화」도 같은 항목이 스킬
//   KT-I-02 같은 이름이면 지식으로 남고 까닭(name_taken)과 다른 이름 칸 — 스킬은 새로 생기지 않는다
//   KT-I-03 두 연결이 동시에 첫 내용을 색인해도 한 번만 바뀐다 · 멈춘 처리(10분)는 정리 틀이 이어받고, 이미 바뀐 스킬을 다시 만들지 않는다
//   KT-I-04 · KT-I-15 「새 지식」으로 등록해 첫 내용에서 스킬이 된 동기화 항목 — 지식에서 온 스킬이라 편집자도 지식일 때처럼 받고 바로 올린다(사용자 12-12
//           (나)); 받으면 앞으로 감기 · 실행용 사본 · 내 fork 에
//           main 합치기, 개선 후보는 없음
//   KT-I-05 채팅의 「폴더를 올릴까요?」로 키트를 올린다(대역 PC) — 처음부터 업무 키트, 카드 결과 type kit
//   KT-I-06 · KT-I-10 업무 키트에서는 묻지 않고 메뉴로 꺼낸다 / 지식 맨 위 SKILL.md 는 묻지 않고 유형 제안(소유자 · 편집자), 사본 등록은 400 use_type_change
//   KT-I-07 업무 키트로 바꾸기 권한 — 소유자만, 작업 지식은 400, 지식으로 바꿔도 시작한 일의 작업 공간은 그대로
//   KT-I-08 제안은 어느 연결에서 읽어도 같다 — 「지식으로 두기」 뒤에는 둘 다 없음, 편집자에게는 없음
//   KT-I-09 지식을 업무 키트로 바꾸면 묻던 카드가 「업무 키트로 바뀌어 묻지 않아요」로 닫힌다
//   KT-I-11 자리가 차 있으면 미뤘다가 정한다 — GitHub 받기 자리 1 · 「올리는 중」 자리 2
//   KT-I-12 지식을 스킬로 바꿔도 같은 항목이다 — 주소 · 이력 · 구성원 · 변형 그대로, 스킬 목록(구성원 공개)
//   KT-I-13 바꿀 수 없는 상태 — 403 · 409 kit · 400 no_description · 409 name_taken(다른 이름이면 됨) · 동시에 둘 — 거절되면 아무것도 바뀌지 않음
//   KT-I-14 스킬을 지식으로 되돌린다 — 같은 항목 · 이름이 비고, 회사 공유 409 · 열린 fork 409 · 작성자가 아니면 403
//   KT-I-18 쓰는 곳이 있어도 바뀌고, 쓰던 것은 그대로 둘 다 동작한다 — 다른 사람의 대화 · 일하는 프로젝트 · 다른 지식의 참조 자리 · 레인 · 열린 작업본
//           (사용자 12-12 「타입이 바뀐다고 그 본질이 바뀌는게 없어야 한다. 영향이 없어야 한다.」)
// Run: node --test --test-concurrency=1 test/knowledgeTypes.integration.test.js  (the local database; tenant "kt-test")
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import fsp from 'node:fs/promises'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'

const TENANT = 'kt-test'
const ROOT = await fsp.mkdtemp(path.join(os.tmpdir(), 'pgl-kt-'))
// a stand-in deepagents: the skill upload 「회사에 공유」 sends (folders/skills.js share)
const dagents = http.createServer((req, res) => { req.resume(); req.on('end', () => { res.setHeader('content-type', 'application/json'); res.end('{}') }) })
await new Promise((r) => dagents.listen(0, '127.0.0.1', r))
{
  const repo = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..', '..')
  const real = [path.join(repo, 'backends', 'process-gpt'), path.join(os.homedir(), 'process-gpt')].find((p) => fs.existsSync(path.join(p, 'services')))
  const env = real && fs.existsSync(path.join(real, '.env')) ? (await import('dotenv')).parse(fs.readFileSync(path.join(real, '.env'))) : {}
  for (const [k, v] of Object.entries(env)) if (process.env[k] === undefined) process.env[k] = v
}
Object.assign(process.env, { PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_FOLDERS_ROOT: path.join(ROOT, 'folders'), PGPT_ROOT: path.join(ROOT, 'pgpt'),
  PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_DEEPAGENTS_URL: `http://127.0.0.1:${dagents.address().port}`, PRO_BACKGROUND: '0', PRO_DESKTOP_LATEST: '0.2.8' })
delete process.env.PRO_FOLDERS_GIT_HOSTS
delete process.env.PRO_FOLDERS_GITHUB_STANDIN
await fsp.mkdir(path.join(ROOT, 'pgpt', 'services'), { recursive: true })
const { q, pool } = await import('../lib/supa.js')
const S = await import('../lib/folders/service.js')
const SK = await import('../lib/folders/skills.js')
const SF = await import('../lib/folders/skillForks.js')
const O = await import('../lib/folders/skillOffer.js')
const KT = await import('../lib/folders/knowledgeType.js')
const TPL = await import('../lib/folders/templates.js')
const G = await import('../lib/folders/git.js')
const IMP = await import('../lib/folders/gitImport.js')
const SYNC = await import('../lib/folders/gitSync.js')
const SENDING = await import('../lib/folders/sending.js')
const { reindex } = await import('../lib/folders/indexer.js')
const { withLang } = await import('../lib/lang.js')
const { startFakeGithub } = await import('./fixtures/fakeGithub.mjs')
const gh = await startFakeGithub()
IMP.TEST.standIn = gh.url
IMP.TEST.awaitIndex = true
IMP.TEST.disk = { free: 64 * 1024 ** 3, total: 128 * 1024 ** 3 }
IMP.TEST.tokenOf = () => null
const db = await q('select 1 from pro_skill_visibility limit 1').then(() => true).catch(() => false)
const lanes = db && await q('select 1 from pro_lane_agents limit 1').then(() => true).catch(() => false)
const proposals = db && await q('select 1 from pro_pc_proposals limit 1').then(() => true).catch(() => false)
if (db) await q('insert into tenants (id) values ($1) on conflict do nothing', [TENANT])

const users = []
async function person(name) {
  const u = { id: crypto.randomUUID(), name, email: `${crypto.randomBytes(3).toString('hex')}@kt.test` }
  users.push(u.id)
  await q(`insert into pro_profile (user_id, name, email) values ($1,$2,$3) on conflict (user_id) do update set name=$2`, [u.id, name, u.email])
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)`, [u.id, u.email, name, TENANT])
  return u
}
// the folder routes, signed in as x-test-user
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
    for (const t of ['pro_pc_proposals', 'pro_local_jobs', 'pro_local_devices', 'pro_chat_agents', 'pro_lane_agents', 'pro_folder_sources']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    for (const t of ['pro_folders', 'pro_skill_visibility', 'resource_pull_requests', 'notifications', 'skill_contributions']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    for (const u of users) {
      await q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [u]).catch(() => {})
      await q(`delete from pro_thread_folders where user_id=$1`, [u]).catch(() => {})
      await q(`delete from pro_threads where user_id=$1`, [u]).catch(() => {})
      await q(`delete from pro_profile where user_id=$1`, [u]).catch(() => {})
      await q(`delete from users where id=$1`, [u]).catch(() => {})
    }
  }
  server.close()
  dagents.close()
  ;(await import('../lib/localAgents/hub.js')).reset?.()
  await pool.end()
  await gh.close()
  await fsp.rm(ROOT, { recursive: true, force: true })
  await fsp.rm(gh.root, { recursive: true, force: true })
})

const MD = (name, description = `${name} 를 하는 방법`) => `---\nname: ${name}\ndescription: ${description}\n---\n# ${name}\n순서대로 해요.\n`
const files = (o) => Object.entries(o).map(([p, t]) => ({ path: p, buf: Buffer.from(t) }))
const ko = (fn) => withLang('ko', fn)
const code = async (p) => { try { await p; return 200 } catch (e) { return `${e.status}${e.code ? ` ${e.code}` : ''}` } }
const tag = () => crypto.randomBytes(2).toString('hex')
const rowOf = async (f) => (await q('select * from pro_folders where id=$1', [f.id]))[0]
const visRows = async (name) => q('select * from pro_skill_visibility where tenant_id=$1 and skill_name=$2', [TENANT, name])
async function imported(who, url, opts = {}) {
  const f = await IMP.startImport(who, { url, ...opts })
  await IMP.settled(f.settings.origin.run)
  return rowOf(f)
}
async function put(f, who, content) {
  const out = await S.uploadMany(f, who, files(content), { label: '올리기', session: crypto.randomBytes(8).toString('hex') })
  assert.ok(out.commit, JSON.stringify(out.refused))
  await reindex(await S.folderById(f.id), { cards: false, by: who.id })
}
async function knowledge(owner, name, content, { editor = null, viewer = null, runner = null } = {}) {
  const f = await S.createFolder(owner, { name })
  for (const [who, role] of [[editor, 'editor'], [viewer, 'viewer'], [runner, 'runner']]) if (who) await S.setMember(f, owner, { type: 'user', id: who.id, role })
  if (content) await put(f, owner, content)
  return S.folderById(f.id)
}
// a computer's push into a champion folder's main, as folders/sources.js lands it (the files committed, then the index)
async function pushed(f, who, content) {
  for (const [p, t] of Object.entries(content)) {
    await fsp.mkdir(path.dirname(path.join(f.repo_path, p)), { recursive: true })
    await fsp.writeFile(path.join(f.repo_path, p), t)
  }
  await G.commitAll(f.repo_path, '내 PC 에서 올림', { name: who.name, email: who.email })
  await reindex(await S.folderById(f.id), { cards: false })
  return rowOf(f)
}

test('KT-I-01 첫 내용으로 정한다 — 지식 · 스킬 · 업무 키트 · 지식으로 두기, 동기화도 같은 항목이 스킬', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const t = tag()
  gh.repo(`gana/refs-${t}`, { files: { 'README.md': '# 참고 자료\n', '단가표.csv': '품목,단가\n' } })
  gh.repo(`gana/deck-${t}`, { files: { 'SKILL.md': MD(`가나정밀-발표-${t}`), '양식.md': '# 양식\n', 'scripts/표지.py': 'print(1)\n' } })
  gh.repo(`gana/kit-${t}`, { files: { 'CLAUDE.md': '# 영업 키트\n', '.claude/agents/견적-검토.md': '---\nname: 견적-검토\ndescription: 견적을 검토해요\n---\n', '.claude/skills/견적서-정리/SKILL.md': MD('견적서-정리'), '참고/단가표.xlsx': 'x' } })
  gh.repo(`gana/code-${t}`, { files: { 'CLAUDE.md': '# 코드\n', 'src/main.py': 'print(2)\n' } })
  gh.repo(`gana/deck2-${t}`, { files: { 'SKILL.md': MD(`회의록-요약-${t}`), '양식.md': '# 양식\n' } })
  // (가) 참고 파일만 → 지식
  const refs = await imported(yoon, `https://github.com/gana/refs-${t}`)
  assert.equal(refs.kind, 'managed')
  assert.ok(!refs.settings.template)
  assert.equal(refs.settings.type_auto.state, 'done')
  assert.equal(refs.settings.type_auto.result, 'knowledge')
  // (나) 맨 위 SKILL.md → 같은 항목이 스킬 — 공개 범위 「구성원」, 작성자 윤가람, 묻지 않음
  const deck = await imported(yoon, `https://github.com/gana/deck-${t}`)
  const name = `가나정밀-발표-${t}`
  assert.equal(deck.kind, 'skill')
  assert.equal(deck.settings.skill_name, name)
  assert.equal(deck.settings.skill_audience, 'members')
  assert.equal(deck.settings.type_auto.result, 'skill')
  assert.deepEqual(deck.settings.type_auto.notes.scripts, ['scripts/표지.py'], 'what runs by itself is said again')
  assert.ok(deck.settings.origin?.commit, 'the same item: its GitHub source stays')
  const [v] = await visRows(name)
  assert.equal(v.visibility, 'private')
  assert.equal(String(v.author_id), yoon.id)
  assert.equal(String(v.folder_id), String(deck.id))
  assert.equal(await fsp.readFile(path.join(SK.privateDir(yoon.id, name), 'SKILL.md'), 'utf8'), MD(name), "the author's run copy")
  assert.ok(!(deck.settings.skill_offer?.pending || []).length && !deck.settings.skill_offer?.card, 'nothing asked')
  assert.equal((await q(`select count(*)::int as n from pro_folders where tenant_id=$1 and settings->>'skill_name'=$2`, [TENANT, name]))[0].n, 1, 'no second item')
  // (다) .claude 묶음 → 업무 키트(지정 기록: 윤가람 · 등록할 때 정함), 키트 안의 스킬은 묻지 않음
  const kit = await imported(yoon, `https://github.com/gana/kit-${t}`)
  assert.equal(kit.kind, 'managed')
  assert.equal(kit.settings.template.by, yoon.id)
  assert.equal(kit.settings.template.auto, true)
  assert.deepEqual(kit.settings.type_auto.signals, { agents: 1, skills: 1, commands: 0 })
  assert.ok(!(kit.settings.skill_offer?.pending || []).length, 'a kit is never asked')
  // (라) CLAUDE.md 만 있는 코드 저장소 → 지식
  const codeRepo = await imported(yoon, `https://github.com/gana/code-${t}`)
  assert.equal(codeRepo.kind, 'managed')
  assert.ok(!codeRepo.settings.template)
  // (마) 「지식으로 두기」 → 지식, 다시 제안하지 않음
  const kept = await imported(yoon, `https://github.com/gana/deck2-${t}`, { type: 'knowledge' })
  assert.equal(kept.kind, 'managed')
  assert.ok(kept.settings.type_kept)
  assert.equal(kept.settings.type_auto, undefined)
  assert.equal(await KT.typeOfferFor(kept, yoon, 'owner'), null, 'no 「유형을 스킬로 바꿀까요?」')
  const list = await S.listFolders(yoon)
  assert.ok(!list.some((f) => f.id === deck.id), 'the skill is not in the knowledge list')
  for (const f of [refs, kit, codeRepo, kept]) assert.equal(list.find((x) => x.id === f.id).suggest, null, f.name)
  assert.ok((await SK.listSkills(yoon)).some((s) => s.name === name && s.audience === 'members' && s.mine), 'in the skills list')
  // 「GitHub 와 동기화」로 가져와도 같은 항목이 스킬이 되고, 동기화는 그 스킬에서 이어진다
  gh.repo(`gana/deck3-${t}`, { files: { 'SKILL.md': MD(`동기화-발표-${t}`), '양식.md': '# 양식\n' } })
  const synced = await imported(yoon, `https://github.com/gana/deck3-${t}`, { mode: 'sync' })
  assert.equal(synced.kind, 'skill')
  assert.equal(synced.settings.origin.mode, 'sync')
  const st = await SYNC.statusOf(synced, IMP.originView(synced.settings.origin), { user: yoon, role: 'owner' })
  assert.equal(st.may.pull, true, 'its author takes GitHub in')
  // GET /folders/:slug says how it was decided
  const g = await api(yoon, 'GET', `/folders/${deck.slug}`)
  assert.equal(g.status, 200)
  assert.equal(g.body.type_auto.result, 'skill')
  assert.deepEqual({ name: g.body.skill.name, visibility: g.body.skill.visibility, canMerge: g.body.skill.canMerge }, { name, visibility: 'members', canMerge: true })
}))

test('KT-I-02 같은 이름이면 지식으로 남는다 — 까닭과 다른 이름 칸', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const name = `가나정밀-발표-템플릿-${tag()}`
  await O.importSkill(yoon, { files: files({ 'SKILL.md': MD(name) }) })
  const t = tag()
  gh.repo(`gana/same-${t}`, { files: { 'SKILL.md': MD(name), '양식.md': '# 다른 양식\n' } })
  const f = await imported(yoon, `https://github.com/gana/same-${t}`)
  assert.equal(f.kind, 'managed')
  assert.equal(f.settings.type_auto.result, 'knowledge')
  assert.equal(f.settings.type_auto.error.code, 'name_taken')
  assert.match(f.settings.type_auto.error.message, /같은 이름의 스킬이 이미 있어요/)
  assert.equal((await visRows(name)).length, 1, 'no new skill')
  // the band: 「유형을 스킬로 바꾸지 못했어요 — 같은 이름…」 and the field for another name — the owner's offer says why
  const g = await api(yoon, 'GET', `/folders/${f.slug}`)
  assert.equal(g.body.type_auto.error.code, 'name_taken')
  assert.equal(g.body.typeOffer.problem, 'name_taken')
  // another name: the same item becomes the skill, SKILL.md as it was
  const r = await api(yoon, 'POST', `/folders/${f.slug}/type`, { to: 'skill', name: `${name}-2` })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  assert.equal(r.body.folder.kind, 'skill')
  assert.equal(r.body.folder.settings.skill_name, `${name}-2`)
  assert.equal((await G.show(f.repo_path, 'main', 'SKILL.md')).toString(), MD(name))
}))

test('KT-I-03 동시에 색인해도 유형은 한 번만 바뀐다 · 멈춘 처리는 이어받는다', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const name = `회의록-정리-${tag()}`
  // a computer's folder (the card chose 「내용을 보고 정하기」): its first content comes by a push
  const f = await S.createFolder(yoon, { name: `회의록 ${tag()}`, champion: true, type: 'auto', typeVia: 'pc' })
  for (const [p, t] of Object.entries({ 'SKILL.md': MD(name), '양식.md': '# 양식\n' })) await fsp.writeFile(path.join(f.repo_path, p), t)
  await G.commitAll(f.repo_path, '내 PC 에서 올림', { name: yoon.name, email: yoon.email })
  // two app servers index it at once
  const outs = await Promise.all([KT.applyFirst(await S.folderById(f.id), { held: true }), KT.applyFirst(await S.folderById(f.id), { held: true }), reindex(await S.folderById(f.id), { cards: false })])
  assert.equal(outs.slice(0, 2).filter((x) => x?.state === 'done').length <= 1, true)
  const row = await rowOf(f)
  assert.equal(row.kind, 'skill')
  assert.equal(row.settings.type_auto.state, 'done')
  assert.equal((await visRows(name)).length, 1, 'one visibility row')
  assert.equal((await q(`select count(*)::int as n from pro_folders where tenant_id=$1 and settings->>'skill_name'=$2`, [TENANT, name]))[0].n, 1)
  assert.ok(!(row.settings.skill_offer?.pending || []).length && !row.settings.skill_offer?.card, 'no band, no card')
  // a server that stopped after it changed the row: the sweep takes it over (ten minutes old) and records what it became — nothing made again
  const name2 = `주간-정리-${tag()}`
  const g = await knowledge(yoon, `주간 ${tag()}`, { 'SKILL.md': MD(name2) })
  await KT.toSkill(g, yoon)
  const old = new Date(Date.now() - 11 * 60_000).toISOString()
  await q(`update pro_folders set settings = settings || jsonb_build_object('type_auto', $2::jsonb) where id=$1`, [g.id, JSON.stringify({ state: 'running', want: 'auto', by: yoon.id, at: old, server: 'gone:1' })])
  // (a fresh one is someone else's still: left alone)
  const h = await knowledge(yoon, `월간 ${tag()}`, { 'SKILL.md': MD(`월간-${tag()}`) })
  await q(`update pro_folders set settings = settings || jsonb_build_object('type_auto', $2::jsonb) where id=$1`, [h.id, JSON.stringify({ state: 'running', want: 'auto', by: yoon.id, at: new Date().toISOString(), server: 'busy:2' })])
  await KT.sweep()
  const g2 = await rowOf(g)
  assert.equal(g2.settings.type_auto.state, 'done')
  assert.equal(g2.settings.type_auto.result, 'skill')
  assert.equal(g2.settings.type_auto.resumed, undefined)
  assert.equal((await visRows(name2)).length, 1)
  assert.equal((await rowOf(h)).settings.type_auto.state, 'running', 'a running one of another server, not stale')
  assert.equal((await rowOf(h)).kind, 'managed')
}))

test('KT-I-04 · KT-I-15 첫 내용에서 스킬이 된 동기화 항목의 받기 — 편집자도 지식일 때처럼 받고, 사본 · 내 fork 까지', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const jung = await person('정하윤')
  const t = tag()
  const name = `가나정밀-보고-${t}`
  gh.repo(`gana/report-${t}`, { files: { 'SKILL.md': MD(name), '양식.md': '# 양식 1\n' } })
  const f = await imported(yoon, `https://github.com/gana/report-${t}`, { mode: 'sync' })
  assert.equal(f.kind, 'skill')
  assert.ok((await rowOf(f)).settings.from_knowledge, 'registered as a knowledge item: a skill that was knowledge')
  await S.setMember(f, yoon, { type: 'user', id: jung.id, role: 'editor' })
  // 윤가람's fork (her own runs follow it)
  const { v: fork } = await SF.forkFor(await S.folderById(f.id), yoon)
  gh.commit(`gana/report-${t}`, 'main', { '양식.md': '# 양식 2\n' }, 'GitHub 에서 고침')
  const before = await G.head(f.repo_path, 'refs/heads/main')
  // the editor pulls as she did when it was knowledge: fast-forward, the author's run copy follows, the fork gets main, no candidate
  const st = await SYNC.statusOf(await S.folderById(f.id), IMP.originView((await rowOf(f)).settings.origin), { user: jung, role: 'editor' })
  assert.equal(st.may.pull, true)
  const out = await IMP.pull(await S.folderById(f.id), jung)
  assert.ok(out.started)
  await SYNC.settled(out.run)
  const after = await G.head(f.repo_path, 'refs/heads/main')
  assert.notEqual(after, before)
  assert.equal((await G.show(f.repo_path, 'main', '양식.md')).toString(), '# 양식 2\n')
  assert.equal(await fsp.readFile(path.join(SK.privateDir(yoon.id, name), '양식.md'), 'utf8'), '# 양식 2\n', 'the run copy follows main')
  const fv = await S.variationById(fork.id)
  assert.equal((await G.mergeBase(f.repo_path, after, `refs/heads/${fv.branch}`)), after, 'main went into her fork')
  const vs = await q(`select * from pro_folder_variations where folder_id=$1 and status in ('open','ready','conflicted')`, [f.id])
  assert.deepEqual(vs.map((x) => x.id), [fork.id], 'no improvement candidate')
  // a file straight into main by the editor goes in, and the author's copy follows
  await S.upload(await S.folderById(f.id), jung, '메모.md', Buffer.from('메모\n'))
  await reindex(await S.folderById(f.id), { cards: false })
  assert.equal(await fsp.readFile(path.join(SK.privateDir(yoon.id, name), '메모.md'), 'utf8'), '메모\n')
}))

test('KT-I-05 채팅의 「폴더를 올릴까요?」로 키트를 올린다(대역 PC)', { skip: !proposals }, async () => ko(async () => {
  const D = await import('../lib/localAgents/devices.js')
  const H = await import('../lib/localAgents/hub.js')
  const ST = await import('../lib/localAgents/steps.js')
  const CH = await import('../lib/localAgents/chat.js')
  const PT = await import('../lib/localAgents/pcTools.js')
  ST.wire(); CH.wireChat()
  const jung = await person('정하윤')
  const { token } = await D.issue(jung, { name: '정하윤의 맥', platform: 'darwin', appVersion: '0.2.8' })
  const got = []
  const link = await H.open({ send: (x) => got.push(JSON.parse(x)), close: () => {} }, { type: 'hello', token, device: { name: '정하윤의 맥', appVersion: '0.2.8' },
    caps: { clis: { 'claude-code': { installed: true, version: '2.1.331' } }, maxJobs: 2, terminal: true, conversation: true, chat: true, leaveOffSettings: true, folders: true, liteTools: true, liteFolders: true }, prefs: { enabled: true }, active: [] })
  assert.ok(!link.error, link.error)
  const [thread] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'chat','채팅') returning *`, [jung.id])
  const run = await CH.send({ user: jung, thread, text: '내 PC 의 영업 키트 폴더를 올려 줘', agent: 'claude-code' })
  const [job] = await q('select * from pro_local_jobs where id=$1', [run.jobId])
  const payload = got.filter((m) => m.type === 'job').map((m) => m.job).find((j) => j.id === job.id)
  const ctx = await PT.access(PT.verifyToken(payload.tools.token))
  const preview = { files: 3, bytes: 900, top: [{ path: '.claude/', files: 2, bytes: 600 }, { path: 'CLAUDE.md', files: 1, bytes: 300 }],
    kit: [{ platform: 'claude', type: 'agent', path: '.claude/agents/견적-검토.md', name: '견적-검토', description: '', runs: false }], warnings: [] }
  const out = await PT.proposeFolder(ctx, { pickId: crypto.randomUUID(), label: `가나정밀 영업 키트 ${tag()}`, preview })
  let v = await PT.view(jung, out.id)
  assert.equal(await code(PT.upload(jung, out.id, { confirm: v.confirm, type: 'template' })), '400 bad_type')
  v = await PT.upload(jung, out.id, { confirm: v.confirm, type: 'kit' })
  const ask = got.filter((m) => m.type === 'tools:upload').at(-1)
  const f = await S.folderById(ask.folderId)
  assert.equal(f.settings.template.by, jung.id, 'a work kit from the start')
  assert.equal(f.settings.template.auto, true)
  await H.receive(link, { type: 'tools:uploaded', proposalId: out.id, ok: true, pushed: { files: 3, bytes: 900 } })
  v = await PT.view(jung, out.id)
  assert.equal(v.state, 'done')
  assert.equal(v.result.type, 'kit', '「폴더를 올렸어요 · 업무 키트로 올렸어요」')
  await H.gone(link)
}))

test('KT-I-06 · KT-I-10 업무 키트에서는 묻지 않고 메뉴로 꺼낸다 / 맨 위 SKILL.md 는 유형 제안으로', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const jung = await person('정하윤')
  const kit = await knowledge(yoon, `가나정밀 영업 키트 ${tag()}`, { '.claude/skills/견적서-정리/SKILL.md': MD(`견적서-정리-${tag()}`), 'CLAUDE.md': '# 키트\n' })
  await KT.kitOn(kit, yoon)
  // (the kit asked nothing before it became one either: what was pending closed when it did)
  const nameNew = `새-스킬-${tag()}`
  await put(await S.folderById(kit.id), yoon, { [`.claude/skills/${nameNew}/SKILL.md`]: MD(nameNew) })
  let row = await rowOf(kit)
  assert.ok(!(row.settings.skill_offer?.pending || []).length, 'not asked')
  assert.equal((await q(`select count(*)::int as n from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.kind='skill_offer' and m.content->>'state'='ask'`, [yoon.id]))[0].n, 0, 'no card')
  const menu = await O.offerView(row, yoon, 'owner', { all: true })
  assert.equal(menu.ask, false)
  assert.equal(menu.skills.length, 2, "the menu's 「스킬로 등록」 lists the kit's SKILL.md files")
  const reg = await O.registerFrom(row, yoon, { dir: `.claude/skills/${nameNew}` })
  assert.equal(reg.name, nameNew)
  assert.equal((await S.folderBySlug(reg.slug)).kind, 'skill', 'a skill item of its own')
  assert.ok((await rowOf(kit)).settings.template, 'the kit stays a kit')
  // a plain knowledge: its own top SKILL.md is not asked about — only the sub-folder's; the owner is offered the type, an editor is told
  const top = `팀-자료실-${tag()}`
  const room = await knowledge(yoon, `팀 자료실 ${tag()}`, null, { editor: jung })
  await put(room, yoon, { 'SKILL.md': MD(top), '스킬/주간보고/SKILL.md': MD(`주간보고-${tag()}`) })
  row = await rowOf(room)
  assert.deepEqual(row.settings.skill_offer.pending, ['스킬/주간보고'])
  const view = await O.offerView(row, yoon, 'owner')
  assert.deepEqual(view.skills.map((s) => s.dir), ['스킬/주간보고'])
  assert.deepEqual(view.typeOffer, { to: 'skill', canChange: true })
  assert.deepEqual((await O.offerView(row, jung, 'editor')).typeOffer, { to: 'skill', canChange: false })
  assert.equal(await code(O.registerFrom(row, yoon, { dir: '' })), '400 use_type_change')
  const r = await api(yoon, 'POST', `/folders/${room.slug}/skill-offer/register`, { dir: '' })
  assert.equal(r.status, 400)
  assert.equal(r.body.code, 'use_type_change')
}))

test('KT-I-07 업무 키트로 바꾸기 권한 — 소유자만, 작업 지식 400, 지식으로 바꿔도 작업 공간은 그대로', { skip: !db }, async () => ko(async () => {
  const jung = await person('정하윤')
  const seo = await person('서하린')
  const park = await person('박도윤')
  const kim = await person('김서연')
  const f = await knowledge(jung, `제안서 양식 ${tag()}`, { '양식.md': '# 제안서\n' }, { editor: seo, viewer: park, runner: kim })
  assert.equal((await api(seo, 'POST', `/folders/${f.slug}/type`, { to: 'kit' })).status, 403)
  assert.equal((await api(park, 'POST', `/folders/${f.slug}/type`, { to: 'kit' })).status, 403)
  const r = await api(jung, 'POST', `/folders/${f.slug}/type`, { to: 'kit' })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  assert.equal(r.body.folder.settings.template.by, jung.id)
  assert.ok((await S.listFolders(jung)).find((x) => x.id === f.id).settings.template, 'in the kits tab')
  // a work folder of an instance: 400
  const work = await knowledge(jung, `작업 ${tag()}`, { 'a.md': 'a' })
  await q(`update pro_folders set settings = settings || '{"work":{"instId":"x"}}'::jsonb where id=$1`, [work.id])
  const w = await api(jung, 'POST', `/folders/${work.slug}/type`, { to: 'kit' })
  assert.equal(w.status, 400)
  assert.equal(w.body.code, 'not_managed')
  // 김서연 started work from it; back to knowledge — her workspace still opens
  const thread = await TPL.startProject(kim, await S.folderById(f.id), { title: '가나정밀 2분기 견적' })
  const [ws] = await q(`select * from pro_folder_variations where folder_id=$1 and source->>'thread_id'=$2`, [f.id, String(thread.id)])
  const back = await api(jung, 'POST', `/folders/${f.slug}/type`, { to: 'knowledge' })
  assert.equal(back.status, 200)
  assert.ok(!back.body.folder.settings.template)
  assert.equal((await S.variationFor(await S.folderById(f.id), ws.id, kim)).id, ws.id)
}))

test('KT-I-08 제안은 어느 연결에서 읽어도 같다 · 지식으로 두기 뒤에는 없음', { skip: !db }, async () => ko(async () => {
  const jung = await person('정하윤')
  const seo = await person('서하린')
  const kitLike = await knowledge(jung, `영업 제안 키트 ${tag()}`, { '.claude/agents/a.md': '# a\n', '.claude/skills/b/SKILL.md': MD('b'), '.claude/skills/c/SKILL.md': MD('c') }, { editor: seo })
  const skillLike = await knowledge(jung, `회의록-정리 ${tag()}`, { 'SKILL.md': MD(`회의록-정리-${tag()}`), '양식.md': '#\n' }, { editor: seo })
  const plain = await knowledge(jung, `회의록 모음 ${tag()}`, { '1월.md': '#\n' }, { editor: seo })
  const one = await S.listFolders(jung)
  const two = await S.listFolders(jung)
  const pick = (list) => Object.fromEntries([kitLike, skillLike, plain].map((f) => [f.name, list.find((x) => x.id === f.id).suggest]))
  assert.deepEqual(pick(one), { [kitLike.name]: 'kit', [skillLike.name]: 'skill', [plain.name]: null })
  assert.deepEqual(pick(two), pick(one))
  assert.deepEqual(pick(await S.listFolders(seo)), { [kitLike.name]: null, [skillLike.name]: null, [plain.name]: null }, 'not for an editor')
  const r = await api(jung, 'PATCH', `/folders/${skillLike.slug}`, { typeKept: true })
  assert.equal(r.status, 200)
  assert.equal((await S.listFolders(jung)).find((x) => x.id === skillLike.id).suggest, null)
  assert.equal((await api(jung, 'GET', `/folders/${skillLike.slug}`)).body.typeOffer, null)
  assert.equal((await api(seo, 'PATCH', `/folders/${plain.slug}`, { typeKept: true })).status, 403)
}))

test('KT-I-09 지식을 업무 키트로 바꾸면 묻던 카드가 닫힌다', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const f = await knowledge(yoon, `영업 자료 ${tag()}`, { '스킬/견적/SKILL.md': MD(`견적-${tag()}`), '스킬/단가/SKILL.md': MD(`단가-${tag()}`) })
  const st = (await rowOf(f)).settings.skill_offer
  assert.equal(st.pending.length, 2)
  const r = await api(yoon, 'POST', `/folders/${f.slug}/type`, { to: 'kit' })
  assert.equal(r.status, 200)
  const [card] = await q('select content from pro_messages where id=$1', [st.card])
  assert.equal(card.content.state, 'typed')
  assert.equal(card.content.to, 'kit')
  assert.equal(card.content.result, '업무 키트로 바뀌어 묻지 않아요')
  assert.deepEqual((await rowOf(f)).settings.skill_offer.pending, [])
  await put(await S.folderById(f.id), yoon, { '스킬/새것/SKILL.md': MD(`새것-${tag()}`) })
  assert.deepEqual((await rowOf(f)).settings.skill_offer.pending, [], 'not asked after')
}))

test('KT-I-11 자리가 차 있으면 미뤘다가 정한다 — 받기 자리 · 「올리는 중」 자리', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const t = tag()
  const name = `발표-${t}`
  gh.repo(`gana/wait-${t}`, { files: { 'SKILL.md': MD(name) } })
  const was = IMP.LIMITS.parallel
  IMP.LIMITS.parallel = 1
  // 정하윤's big import holds this server's only fetch turn
  await IMP.slot(async () => {})
  let f
  try {
    f = await IMP.startImport(yoon, { url: `https://github.com/gana/wait-${t}` })
    await new Promise((r) => setTimeout(r, 300))
    let row = await rowOf(f)
    assert.equal(IMP.originView(row.settings.origin).state, 'queued', 'waiting for its turn — the import state, not the type')
    assert.equal(row.kind, 'managed')
    assert.equal(row.settings.type_auto.state, 'pending')
    // the turn comes: the same job fetches and decides the type before it gives the turn back
    IMP.release()
    await IMP.settled(f.settings.origin.run)
    row = await rowOf(f)
    assert.equal(row.kind, 'skill')
    assert.equal(row.settings.type_auto.state, 'done')
  } finally { IMP.LIMITS.parallel = was }
  // a computer's folder while 윤가람's two 「올리는 중」 slots are taken: it goes up, its type waits
  const person1 = `${TENANT}:${yoon.id}`
  const a = SENDING.takeSlot(person1), b = SENDING.takeSlot(person1)
  const pcName = `회의록-${t}`
  const pc = await S.createFolder(yoon, { name: `내 PC 회의록 ${t}`, champion: true, type: 'auto', typeVia: 'chat' })
  let row = await pushed(pc, yoon, { 'SKILL.md': MD(pcName), '양식.md': '#\n' })
  assert.equal(row.kind, 'managed')
  assert.equal(row.settings.type_auto.state, 'pending')
  const g = await api(yoon, 'GET', `/folders/${pc.slug}`)
  assert.equal(g.body.type_auto.state, 'pending', '「내용을 보고 유형을 정하는 중…」')
  assert.ok(!(row.settings.skill_offer?.pending || []).length, 'nothing asked meanwhile')
  // the slots free; opening the item decides it, once
  a(); b()
  const g2 = await api(yoon, 'GET', `/folders/${pc.slug}`)
  assert.equal(g2.body.kind, 'skill')
  assert.equal(g2.body.type_auto.result, 'skill')
  row = await rowOf(pc)
  assert.equal(row.settings.skill_name, pcName)
  assert.equal((await visRows(pcName)).length, 1)
}))

test('KT-I-12 지식을 스킬로 바꿔도 같은 항목이다', { skip: !db }, async () => ko(async () => {
  const jung = await person('정하윤')
  const seo = await person('서하린')
  const name = `회의록-정리-${tag()}`
  const f = await knowledge(jung, `회의록-정리 ${tag()}`, { 'SKILL.md': MD(name) }, { editor: seo })
  for (const i of [2, 3, 4]) await put(await S.folderById(f.id), jung, { [`회의록/${i}.md`]: `# ${i}\n` })
  const v = await S.createVariation(await S.folderById(f.id), { title: '서하린의 고침', kind: 'person', holder: { type: 'user', id: seo.id, name: seo.name }, createdBy: seo.id })
  const hist = (await S.history(f, 40)).length
  const r = await api(jung, 'POST', `/folders/${f.slug}/type`, { to: 'skill' })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  const row = await rowOf(f)
  assert.deepEqual([row.id, row.slug, row.kind, row.settings.skill_name, row.settings.skill_audience], [f.id, f.slug, 'skill', name, 'members'])
  assert.equal((await S.history(row, 40)).length, hist, 'the same history')
  assert.deepEqual((await S.members(f.id)).map((m) => [m.id, m.role]).sort(), [[jung.id, 'owner'], [seo.id, 'editor']].sort())
  assert.equal((await S.variationById(v.id)).status, 'open', "서하린's variation stays")
  assert.equal((await q(`select count(*)::int as n from pro_folders where tenant_id=$1 and settings->>'skill_name'=$2`, [TENANT, name]))[0].n, 1, 'no hidden copy')
  assert.ok(!(await S.listFolders(jung)).some((x) => x.id === f.id), 'out of the knowledge tab')
  const forSeo = (await SK.listSkills(seo)).find((s) => s.name === name)
  assert.deepEqual([forSeo.member, forSeo.audience, forSeo.mine], [true, 'members', false])
  assert.equal(await SK.runAccess(row, seo), 'member')
  assert.equal(await SK.canMerge(row, seo), true, 'its editor merges it as she did when it was knowledge (user 12-12 (나))')
  assert.equal(await SK.canMerge(row, jung), true)
  // 서하린 makes her own fork and reads it
  const { v: fork } = await SF.forkFor(row, seo)
  const read = await SF.readForkFile(seo, row.slug, 'SKILL.md')
  assert.equal(read.v.id, fork.id)
}))

test('KT-I-13 유형을 스킬로 바꿀 수 없는 상태 — 거절되면 아무것도 바뀌지 않는다(쓰는 곳은 조건이 아니다 — KT-I-18)', { skip: !db }, async () => ko(async () => {
  const jung = await person('정하윤')
  const seo = await person('서하린')
  const name = `회의록-정리-${tag()}`
  const mk = async (content = { 'SKILL.md': MD(name) }) => knowledge(jung, `회의록 ${tag()}`, content, { editor: seo })
  const refused = async (f, want, body = { to: 'skill' }, who = jung) => {
    const r = await api(who, 'POST', `/folders/${f.slug}/type`, body)
    assert.equal(`${r.status} ${r.body.code}`, want, JSON.stringify(r.body))
    const row = await rowOf(f)
    assert.equal(row.kind, 'managed', 'nothing changed')
    assert.equal((await visRows(name)).length, 0)
    assert.ok(!fs.existsSync(SK.privateDir(jung.id, name)))
    return r.body
  }
  // (가) an editor
  const f = await mk()
  await refused(f, '403 owner_only', { to: 'skill' }, seo)
  // (나) a work kit
  const kit = await mk()
  await KT.kitOn(kit, jung)
  assert.match((await refused(kit, '409 kit')).error, /먼저 지식으로 바꿔 주세요/)
  // (다) no description
  const nod = await mk({ 'SKILL.md': `---\nname: ${name}\n---\n본문\n` })
  assert.match((await refused(nod, '400 no_description')).error, /front matter 에 description 이 없어요/)
  // (라) a company skill with that name: 409 name_taken — another name goes, SKILL.md as it was
  const other = await person('김서연')
  await O.importSkill(other, { files: files({ 'SKILL.md': MD(name) }), share: true, companyOk: true, jwt: 'jwt' })
  assert.equal((await SK.visibility(name)).visibility, 'tenant')
  const r1 = await api(jung, 'POST', `/folders/${f.slug}/type`, { to: 'skill' })
  assert.equal(`${r1.status} ${r1.body.code}`, '409 name_taken')
  assert.equal(r1.body.name, name)
  assert.equal((await rowOf(f)).kind, 'managed')
  // (사) two requests at once: one changes it, the other 409
  const outs = await Promise.all([api(jung, 'POST', `/folders/${f.slug}/type`, { to: 'skill', name: `${name}-가` }), api(jung, 'POST', `/folders/${f.slug}/type`, { to: 'skill', name: `${name}-나` })])
  assert.deepEqual(outs.map((x) => x.status).sort(), [200, 409])
  const row = await rowOf(f)
  assert.equal(row.kind, 'skill')
  assert.equal((await G.show(f.repo_path, 'main', 'SKILL.md')).toString(), MD(name), 'SKILL.md is not changed')
  assert.equal((await q(`select count(*)::int as n from pro_skill_visibility where tenant_id=$1 and folder_id=$2`, [TENANT, f.id]))[0].n, 1)
}))

test('KT-I-18 다른 사람의 대화 · 일하는 프로젝트에 붙어 있어도 유형이 바뀌고, 쓰던 것은 그대로 둘 다 동작한다', { skip: !db }, async () => ko(async () => {
  const jung = await person('정하윤')
  const park = await person('박도윤')
  const seo = await person('서하린')
  const name = `견적-검토-${tag()}`
  const f = await knowledge(jung, `견적 검토 ${tag()}`, { 'SKILL.md': MD(name), '양식.md': '# 견적 양식\n' }, { editor: seo, viewer: park })
  // 박도윤's chat refers to it · 정하윤's project works in it (its own variation) · 박도윤's knowledge reads it in a reference slot · a process
  // lane reads it as its work kit · 서하린's variation is open on her PC
  const [chat] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'chat','납기 문의') returning *`, [park.id])
  await q(`insert into pro_thread_folders (thread_id, user_id, folder_id, mode) values ($1,$2,$3,'ref')`, [chat.id, park.id, f.id])
  const [pj] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'project','3분기 견적') returning *`, [jung.id])
  const pv = await S.createVariation(await S.folderById(f.id), { title: '3분기 견적', kind: 'person', holder: { type: 'user', id: jung.id, name: jung.name }, createdBy: jung.id })
  await q(`insert into pro_thread_folders (thread_id, user_id, folder_id, mode, variation_id) values ($1,$2,$3,'project',$4)`, [pj.id, jung.id, f.id, pv.id])
  const hers = await knowledge(park, `박도윤 메모 ${tag()}`, { 'a.md': 'a' })
  await q(`insert into pro_folder_refs (tenant_id, folder_id, slot, label, source_folder_id, source_type) values ($1,$2,'참고/견적','견적',$3,'folder')`, [TENANT, hers.id, f.id])
  if (lanes) await q(`insert into pro_lane_agents (tenant_id, proc_key, role, folders) values ($1,'견적','견적 작성',$2)`, [TENANT, JSON.stringify([{ folderId: f.id, label: '견적' }])])
  const sv = await S.createVariation(await S.folderById(f.id), { title: '서하린 작업', kind: 'person', holder: { type: 'user', id: seo.id, name: seo.name }, createdBy: seo.id })
  const [dev] = await q(`insert into pro_local_devices (tenant_id, user_id, name, token_hash) values ($1,$2,'서하린 PC',$3) returning id`, [TENANT, seo.id, crypto.randomBytes(16).toString('hex')])
  await q(`insert into pro_variation_seats (variation_id, tenant_id, folder_id, place, state, user_id, device_id, epoch) values ($1,$2,$3,'device','held',$4,$5,1)`, [sv.id, TENANT, f.id, seo.id, dev.id])
  const DEV = await import('../lib/localAgents/devices.js')
  const seatClaims = { scope: 'seat', device: String(dev.id), seat: String(sv.id), epoch: 1, folder: String(f.id), tenant: TENANT }
  assert.equal(await DEV.seatAccess(seatClaims, { push: true }), null, 'her working copy is served before')
  const uses = async () => ({
    links: await q('select thread_id::text, folder_id::text, mode, variation_id::text from pro_thread_folders where folder_id=$1 order by thread_id', [f.id]),
    refs: await q('select folder_id::text, slot, source_folder_id::text from pro_folder_refs where source_folder_id=$1', [f.id]),
    lanes: lanes ? await q(`select folders from pro_lane_agents where tenant_id=$1 and proc_key='견적'`, [TENANT]) : [],
    seats: await q('select variation_id::text, place, state, user_id::text, epoch from pro_variation_seats where folder_id=$1', [f.id]),
    variations: await q('select id::text, branch, status from pro_folder_variations where folder_id=$1 order by created_at', [f.id]),
  })
  const before = await uses()
  // the owner changes its type — nothing stands in the way
  const r = await api(jung, 'POST', `/folders/${f.slug}/type`, { to: 'skill' })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  const row = await rowOf(f)
  assert.deepEqual([row.kind, row.slug, row.settings.skill_name], ['skill', f.slug, name])
  // nothing that used it was detached, blocked, copied or re-pointed
  assert.deepEqual(await uses(), before)
  // the knowledge side still works: 박도윤's chat still has it and he still reads its files; the project still works in its variation;
  // 박도윤's reference slot still reads it; 서하린's working copy is still served to her computer
  const TF = await import('../lib/folders/threadFolders.js')
  const pc = await TF.folderPayload(chat.id)
  assert.deepEqual([pc.slug, pc.mode], [f.slug, 'ref'])
  const pp = await TF.folderPayload(pj.id)
  assert.deepEqual([pp.slug, pp.mode, pp.variation?.id], [f.slug, 'project', String(pv.id)])
  const read = await api(park, 'GET', `/folders/${f.slug}/file?path=${encodeURIComponent('양식.md')}`)
  assert.equal(read.status, 200, JSON.stringify(read.body))
  const REFS = await import('../lib/folders/refs.js')
  const slot = await REFS.resolve(await S.folderById(hers.id), '참고/견적/양식.md', park)
  assert.equal(slot?.state, 'ok', JSON.stringify(slot))
  assert.equal(await DEV.seatAccess(seatClaims, { push: true }), null, 'her working copy is still served — saving back into her variation')
  // the skill side is added beside it: its audience row (구성원), the author's run copy
  assert.deepEqual((await visRows(name)).map((v) => v.visibility), ['private'])
  assert.equal(row.settings.skill_audience, 'members')
  assert.ok(fs.existsSync(SK.privateDir(jung.id, name)))
  // and it is attached and referenced anew as a knowledge item (a skill that was knowledge — user 12-12 (나)); a skill made as a skill is not
  const [chat2] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'chat','새 대화') returning *`, [park.id])
  const att = await TF.attach({ id: park.id, name: park.name, email: park.email }, chat2, f.slug)
  assert.equal(att.slug, f.slug)
  const memo = await knowledge(park, `박도윤 메모2 ${tag()}`, { 'b.md': 'b' })
  await REFS.add(await S.folderById(memo.id), 'owner', park, { source: f.slug, slot: '견적' })
  assert.equal((await REFS.resolve(await S.folderById(memo.id), '견적/양식.md', park))?.state, 'ok')
  // the skill that was knowledge keeps composing reference slots as a knowledge item: its owner adds one, renames it, takes it out
  const src2 = await knowledge(jung, `견적 참고 ${tag()}`, { 'c.md': 'c' })
  await REFS.add(await S.folderById(f.id), 'owner', jung, { source: src2.slug, slot: '참고2' })
  assert.equal((await REFS.resolve(await S.folderById(f.id), '참고2/c.md', jung))?.state, 'ok')
  // and a working copy of it opens as before — 정하윤 opens her variation in the workroom
  const jv = await S.createVariation(await S.folderById(f.id), { title: '정하윤 작업', kind: 'person', holder: { type: 'user', id: jung.id, name: jung.name }, createdBy: jung.id })
  const opened = await api(jung, 'POST', `/folders/${f.slug}/variations/${jv.id}/checkout`)
  assert.equal(opened.status, 200, JSON.stringify(opened.body))
  assert.ok(opened.body.workroom)
  const pureName = `순수-스킬-${tag()}`
  const made = await O.importSkill(park, { files: files({ 'SKILL.md': MD(pureName) }) })
  const pure = await SK.skillFolder(made.name)
  const [chat3] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'chat','또 다른 대화') returning *`, [park.id])
  await assert.rejects(TF.attach({ id: park.id, name: park.name, email: park.email }, chat3, pure.slug), (e) => e.status === 400)
  if (lanes) await q(`delete from pro_lane_agents where tenant_id=$1 and proc_key='견적'`, [TENANT])
}))

test('KT-I-14 스킬을 지식으로 되돌린다', { skip: !db }, async () => ko(async () => {
  const yoon = await person('윤가람')
  const jung = await person('정하윤')
  const n1 = `회의록-정리-${tag()}`
  const f = await knowledge(yoon, `회의록-정리 ${tag()}`, { 'SKILL.md': MD(n1) }, { editor: jung })
  await KT.toSkill(f, yoon)
  const hist = (await S.history(f, 40)).length
  assert.equal((await api(jung, 'POST', `/folders/${f.slug}/type`, { to: 'knowledge' })).status, 403, 'not its author')
  const r = await api(yoon, 'POST', `/folders/${f.slug}/type`, { to: 'knowledge' })
  assert.equal(r.status, 200, JSON.stringify(r.body))
  const row = await rowOf(f)
  assert.deepEqual([row.id, row.kind, row.settings.skill_name, row.settings.type_kept.from], [f.id, 'managed', undefined, 'skill'])
  assert.equal((await S.history(row, 40)).length, hist)
  assert.deepEqual((await S.members(f.id)).map((m) => m.id).sort(), [yoon.id, jung.id].sort())
  assert.equal((await visRows(n1)).length, 0, 'the name is free')
  assert.ok(!fs.existsSync(SK.privateDir(yoon.id, n1)), 'the run copy goes')
  assert.ok((await S.listFolders(yoon)).some((x) => x.id === f.id && x.suggest === null), 'back in the knowledge tab, not suggested again')
  // someone else takes the name now
  assert.equal((await O.importSkill(jung, { files: files({ 'SKILL.md': MD(n1) }) })).name, n1)
  // shared with the company: 409
  const shared = await O.importSkill(yoon, { files: files({ 'SKILL.md': MD(`견적서-정리-${tag()}`) }), share: true, companyOk: true, jwt: 'jwt' })
  const r2 = await api(yoon, 'POST', `/folders/${shared.slug}/type`, { to: 'knowledge' })
  assert.equal(`${r2.status} ${r2.body.code}`, '409 shared')
  // a private skill with a live fork: 409
  const priced = await O.importSkill(yoon, { files: files({ 'SKILL.md': MD(`단가-조회-${tag()}`) }) })
  await SF.forkFor(await S.folderBySlug(priced.slug), yoon)
  const r3 = await api(yoon, 'POST', `/folders/${priced.slug}/type`, { to: 'knowledge' })
  assert.equal(`${r3.status} ${r3.body.code}`, '409 live_forks')
  assert.equal((await S.folderBySlug(priced.slug)).kind, 'skill')
}))
