// 프로젝트의 하위 폴더를 팀원에게 맡기기(2026-12-07 — spec openspec/changes/project-folder-view-handover specs/project-room,
// lib/projectHandovers.js · routes/projectHandovers.js · lib/projectForks.js scope · folders/threadFolders.js). 지어낸 사람(한서윤 — 주인,
// 문태오 · 윤하람 — 참여자, 바깥사람 — 같은 팀이지만 프로젝트 밖)으로 로컬 Supabase 에 대고 돈다(sql/078 · 079). 하위 방의 턴은 꺼낸 작업 폴더에
// 직접 쓴다(projectForks.integration.test.js 와 같은 방법 — 에이전트 없음).
//   F-PFH-I01 맡기기: 주인이 폴더를 참여자에게 · 같은 키 두 번 = 하나 · 방 카드 · 알림 · 사건 · 바깥 404 · 참여자는 403 · 없는 폴더 404 ·
//             받을 사람은 프로젝트의 사람 · 같은 폴더는 한 번에 한 사람
//   F-PFH-I02 받기: 받은 사람만 · 그 폴더를 맡은 작업본과 하위 방 · 두 번 눌러도 하나 · 카드가 바뀜
//   F-PFH-I03 하위 방의 턴: 작업 폴더엔 프로젝트 전체(스킬 · CLAUDE.md · 참고 문서) · 안내엔 맡은 폴더와 부탁 · 밖에서 바꾼 것은 작업본에
//             들지 않고 방에 알림 · 처음 담기면 「진행」
//   F-PFH-I04 돌려줌(병합 요청) → 반영(병합): 프로젝트 폴더에 그 폴더의 변경만 · 사건이 차례로 남는다
//   F-PFH-I05 범위 밖 파일이 바뀐 작업본(작업실 · PC 에서): 병합 요청은 목록을 붙여 만들어지고, 기본 병합은 받지 않는다(409 scope) →
//             「범위 밖 변경 되돌리기」(만든 사람만 · 병합 요청 중이면 먼저 거둔다) → 다시 요청 · 병합
//   F-PFH-I06 맡은 사람은 맡은 폴더 안만 다시 나눠 맡긴다(부모 맡기기) · 밖은 403
//   F-PFH-I07 거절 · 거두기: 받은 사람만 거절 · 맡긴 사람(이나 주인)만 거둠 · 끝나면 그 폴더를 다시 맡길 수 있다 · 사건 목록
//   F-PFH-I08 작업본 상한에 막힌 받기는 맡김으로 돌아간다
//   F-PFH-I09 프로젝트의 작업본(맡은 폴더 · 포크)은 공유 폴더의 「인계하기」로 넘기지 않는다(409)
//   F-PFH-I10 템플릿 · 고른 공유 폴더에서 일하는 프로젝트는 맡기기가 없다(목록 can.hand false · 맡기기 409)
//   F-PFH-I11 맡기기의 키는 그 맡기기의 것(「포크하기」가 쓰면 400) · 맨 위 .gitattributes 를 바꾼 작업본도 범위 밖 — 「범위 밖까지 병합」으로도
//             들지 않는다(409 scope_never) → 되돌리기
//   F-PFH-I13 범위 밖까지 병합(12-08 피드백 「범위밖의 수정도 원하는 경우 병합할 수 있어야」): 요청에 밖의 경로 · 수 · 사건 · 플래그 없으면 409 ·
//             플래그가 참 그대로가 아니면 409 · 만든 사람 · 다른 참여자가 보내면 403 · 주인이 보내면 함께 병합 · 방 메시지와 사건에 누가 · 몇 개 ·
//             맡은 폴더가 없는 포크는 플래그가 있어도 예전과 같다
// Run: NODE_PATH=… node --test --test-concurrency=1 test/projectHandovers.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { execFileSync } from 'node:child_process'

const { q, pool, admin } = await import('../lib/supa.js')
const { config } = await import('../config.js')
const db = await q('select 1 from pro_project_handovers limit 1').then(() => true).catch(() => false)
const T = config.tenantId
const stamp = crypto.randomBytes(3).toString('hex')
const LIMIT = { timeout: 180_000 }

// ---- people, projects, cleanup ----
const made = { users: [], threads: [], rooms: [] }
async function person(name, role, { team = true } = {}) {
  const id = crypto.randomUUID()
  const email = `pro-pfh-${role}-${stamp}@uengine.org`
  await q('insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,false)', [id, email, `pfh-${role}-${stamp}`, T])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  if (team) await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [T, id])
  made.users.push(id)
  return { id, email, name }
}
let SEO, TAEO, HARAM, OUT
async function people() {
  if (SEO) return
  await sweepLeftovers()
  SEO = await person('한서윤', 'owner'); TAEO = await person('문태오', 'lead'); HARAM = await person('윤하람', 'haram'); OUT = await person('바깥사람', 'out')
}
async function project(owner, title, { members = [] } = {}) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning *`, [owner.id, title])
  made.threads.push(t.id)
  for (const m of members) await q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [t.id, m.id, owner.id, T])
  return t
}
async function forget(users, threads) {
  const all = [...threads, ...(users.length ? (await q('select id from pro_threads where user_id = any($1::uuid[])', [users]).catch(() => [])).map((r) => r.id) : [])]
  for (const t of all) {
    const fs_ = await q(`select * from pro_folders where settings->>'project' = $1`, [String(t)]).catch(() => [])
    for (const f of fs_) { await q('delete from pro_folders where id=$1', [f.id]).catch(() => {}); await fs.rm(f.repo_path, { recursive: true, force: true }).catch(() => {}) }
    await q('delete from notifications where url like $1', [`%${t}%`]).catch(() => {})
  }
  if (all.length) await q('delete from pro_threads where id = any($1)', [all]).catch(() => {})
  for (const id of users) {
    await q('delete from notifications where user_id=$1', [id]).catch(() => {})
    await q('delete from pro_team_members where user_id=$1', [id]).catch(() => {})
    await q(`delete from context_threads where tenant_id=$1 and (user_id=$2 or user_id like $3)`, [T, id, `${id}/project/%`]).catch(() => {})
    await q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
    await q('delete from users where id=$1', [id]).catch(() => {})
  }
}
async function sweepLeftovers() {
  const old = await q(`select id::text as id from users where tenant_id=$1 and email ~ '^pro-pfh-(owner|lead|haram|out)-[0-9a-f]{6}@uengine[.]org$' and email not like $2`,
    [T, `%-${stamp}@uengine.org`]).catch(() => [])
  if (old.length) await forget(old.map((r) => r.id), [])
}
after(async () => {
  for (const c of closers) c()
  if (db) {
    const S = await import('../lib/folders/service.js')
    for (const room of made.rooms) {
      const keys = (await q(`select name from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`skills/${T}/${room}/`]).catch(() => [])).map((r) => r.name)
      if (keys.length) await admin.storage.from('files').remove(keys).catch(() => {})
      await fs.rm(path.join(S.workspaceDir(), '.bpmn', room), { recursive: true, force: true }).catch(() => {})
    }
    await forget(made.users, made.threads)
  }
  await pool.end()
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology().catch(() => {})
})

// ---- the routes, as the server mounts them ----
let base = null
const closers = []
async function call(u, method, p, body) {
  if (!base) {
    const express = (await import('express')).default
    const { projectForkRoutes } = await import('../routes/projectForks.js')
    const { projectHandoverRoutes } = await import('../routes/projectHandovers.js')
    const app = express()
    app.use(express.json())
    const auth = (req, res, next) => {
      const who = [SEO, TAEO, HARAM, OUT].find((x) => x.id === req.headers['x-test-user'])
      if (!who) return res.status(401).json({ error: 'unauthorized' })
      req.user = { id: who.id, email: who.email, name: who.name }; req.session = { access_token: 'test' }; next()
    }
    app.use('/api', projectForkRoutes(auth))
    app.use('/api', projectHandoverRoutes(auth))
    const s = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
    closers.push(() => s.close())
    base = `http://127.0.0.1:${s.address().port}/api`
  }
  const r = await fetch(`${base}${p}`, { method, headers: { 'x-test-user': u.id, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const text = await r.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* not json */ }
  return { status: r.status, body: json }
}
// a turn on the folder, as lib/agent.js runs it (no agent: the test writes the checkout) — what was on disk when it started is returned too
async function turn(user, thread, write, { fork = null } = {}) {
  const TF = await import('../lib/folders/threadFolders.js')
  const PM = await import('../lib/projectMembers.js')
  const room = await PM.projectFor(user.id, thread.id)
  const [cur] = await q('select conversation_id from pro_threads where id=$1', [thread.id])
  const w = await TF.prepareProjectWork({ user, thread: { ...room, conversation_id: fork?.conv || cur.conversation_id }, fork })
  made.rooms.push(w.conv)
  const seen = await walk(w.dir)
  for (const [p, b] of Object.entries(write || {})) {
    await fs.mkdir(path.dirname(path.join(w.dir, p)), { recursive: true })
    await fs.writeFile(path.join(w.dir, p), b)
  }
  const r = await TF.finishProjectWork(w, { stopped: true })
  return { w, r, seen }
}
async function walk(dir, pre = '') {
  const out = []
  for (const e of await fs.readdir(path.join(dir, pre), { withFileTypes: true }).catch(() => [])) {
    if (e.name === '.git') continue
    const rel = pre ? `${pre}/${e.name}` : e.name
    if (e.isDirectory()) out.push(...await walk(dir, rel))
    else out.push(rel)
  }
  return out.sort()
}
const msgs = (tid) => q('select id, role, kind, content, created_at from pro_messages where thread_id=$1 order by created_at', [tid])
const eventsOf = async (tid) => (await q('select kind, path, actor_id::text as actor, from_id::text as "from", to_id::text as "to", data from pro_project_handover_events where thread_id=$1 order by at, id', [tid]))
// A project with its own folder holding a starter, docs and a top README
async function scene(title, { members = null } = {}) {
  await people()
  const PF = await import('../lib/folders/projectFolder.js')
  const t = await project(SEO, title, { members: members || [TAEO, HARAM] })
  const folder = await PF.createFor(SEO, t)
  await turn(SEO, t, { 'README.md': '# 교육 과정\n', 'CLAUDE.md': '# 이 프로젝트의 규칙\n', '.claude/skills/review/SKILL.md': '---\nname: review\n---\n', 'starter/pom.xml': '<project/>\n', 'starter/src/App.java': 'class App {}\n', 'starter/docs/guide.md': '# 안내\n', 'docs/01-curriculum.md': '# 커리큘럼\n' })
  return { t, folder }
}

test('F-PFH-I01 맡기기: 주인이 하위 폴더를 참여자에게 · 같은 키는 하나 · 카드 · 알림 · 사건 · 바깥 404 · 참여자 403 · 없는 폴더 404 · 같은 폴더는 한 사람', { skip: !db, ...LIMIT }, async () => {
  const { t } = await scene('바이브 코딩 실습')
  const key = `k-${stamp}-1`
  const [a, b] = await Promise.all([1, 2].map(() => call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: '/starter/', to: TAEO.id, note: '시작 코드에 SSO 붙여 주세요', key })))
  assert.equal(a.status, 200, JSON.stringify(a.body))
  assert.equal(b.status, 200, JSON.stringify(b.body))
  assert.equal(a.body.id, b.body.id, '같은 키 = 같은 맡기기')
  assert.deepEqual([a.body.path, a.body.status, a.body.stage, a.body.stageText, a.body.from.name, a.body.to.name, a.body.note],
    ['starter', 'offered', 'handed', '맡김', '한서윤', '문태오', '시작 코드에 SSO 붙여 주세요'])
  assert.equal((await q('select count(*)::int n from pro_project_handovers where thread_id=$1', [t.id]))[0].n, 1)
  // 방 카드(모두가 본다) · 받은 사람에게 알림 · 사건 「맡김」
  const card = (await msgs(t.id)).find((m) => m.content.handover)
  assert.ok(card, '방 카드')
  assert.deepEqual([card.content.handover.path, card.content.handover.status, card.content.handover.to.id], ['starter', 'offered', TAEO.id])
  assert.match(card.content.text, /한서윤 님이 「starter\/」 폴더를 문태오 님에게 맡겼어요/)
  const [n] = await q(`select title, type, url from notifications where user_id=$1 and type='project_handover'`, [TAEO.id])
  assert.match(n.title, /「starter\/」 폴더를 맡겼어요/)
  assert.equal(n.url, `/projects/${t.id}`)
  assert.deepEqual((await eventsOf(t.id)).map((e) => [e.kind, e.path, e.actor, e.from, e.to]), [['handed', 'starter', SEO.id, SEO.id, TAEO.id]])
  // 목록: 프로젝트의 사람에게 · 주인은 맡길 수 있다
  const list = await call(TAEO, 'GET', `/threads/${t.id}/handovers`)
  assert.equal(list.status, 200)
  assert.deepEqual(list.body.handovers.map((h) => [h.path, h.stage, h.to.name]), [['starter', 'handed', '문태오']])
  assert.deepEqual([list.body.can.hand, list.body.can.owner], [false, false], '아직 맡은 폴더가 없는 참여자')
  assert.deepEqual([(await call(SEO, 'GET', `/threads/${t.id}/handovers`)).body.can.hand, (await call(SEO, 'GET', `/threads/${t.id}/handovers`)).body.can.owner], [true, true])
  // 바깥(같은 팀이어도 프로젝트 밖): 404 — 목록 · 맡기기 · 사건 모두
  assert.equal((await call(OUT, 'GET', `/threads/${t.id}/handovers`)).status, 404)
  assert.equal((await call(OUT, 'GET', `/threads/${t.id}/handovers/events`)).status, 404)
  assert.equal((await call(OUT, 'POST', `/threads/${t.id}/handovers`, { path: 'docs', to: SEO.id })).status, 404)
  // 참여자는 맡은 폴더가 없으면 맡길 수 없다
  const no = await call(HARAM, 'POST', `/threads/${t.id}/handovers`, { path: 'docs', to: TAEO.id })
  assert.deepEqual([no.status, no.body.code], [403, 'owner_or_holder'])
  // 받을 사람은 프로젝트의 사람 · 나에게는 안 됨 · 없는 폴더 · 파일은 폴더가 아니다 · 경로 꼴
  assert.deepEqual([(await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: 'docs', to: OUT.id })).body.code], ['to'])
  assert.deepEqual([(await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: 'docs', to: SEO.id })).body.code], ['to'])
  const gone = await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: 'nope', to: HARAM.id })
  assert.deepEqual([gone.status, gone.body.code], [404, 'gone'])
  assert.equal((await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: 'README.md', to: HARAM.id })).status, 404, '파일은 맡길 폴더가 아니다')
  assert.equal((await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: '../x', to: HARAM.id })).body.code, 'path')
  // 같은 폴더는 한 번에 한 사람
  const taken = await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: 'starter', to: HARAM.id })
  assert.deepEqual([taken.status, taken.body.code], [409, 'taken'])
  assert.match(taken.body.error, /문태오 님에게 맡겨져 있어요/)
})

test('F-PFH-I02 · I03 · I04 받기 → 프로젝트 전체를 읽고 그 폴더만 담는 하위 방의 턴 → 돌려줌 → 반영: 프로젝트 폴더엔 그 폴더의 변경만 · 사건이 차례로', { skip: !db, ...LIMIT }, async () => {
  const { t, folder } = await scene('바이브 코딩 실습 2')
  const S = await import('../lib/folders/service.js')
  const PK = await import('../lib/projectForks.js')
  const h = (await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: 'starter', to: TAEO.id, note: 'SSO 붙여 주세요' })).body
  // 받은 사람만 받는다
  const no = await call(HARAM, 'POST', `/threads/${t.id}/handovers/${h.id}/accept`)
  assert.deepEqual([no.status, no.body.code], [403, 'receiver_only'])
  assert.equal((await call(SEO, 'POST', `/threads/${t.id}/handovers/${h.id}/accept`)).status, 403, '맡긴 주인도 대신 받지 않는다')
  // 받기 두 번(두 서버) = 하나
  const [a, b] = await Promise.all([1, 2].map(() => call(TAEO, 'POST', `/threads/${t.id}/handovers/${h.id}/accept`)))
  assert.equal(a.status, 200, JSON.stringify(a.body))
  assert.equal(b.status, 200, JSON.stringify(b.body))
  assert.equal(a.body.fork.id, b.body.fork.id)
  const forks = await q('select * from pro_project_forks where thread_id=$1', [t.id])
  assert.equal(forks.length, 1)
  const f = forks[0]
  made.rooms.push(f.conv)
  assert.deepEqual([f.scope, String(f.handover_id), String(f.user_id), f.status, f.title], ['starter', String(h.id), TAEO.id, 'working', 'starter/ 맡은 일'])
  assert.equal(a.body.handover.stage, 'accepted')
  // 카드: 받았다고 바뀌고 하위 방으로 가는 길이 생긴다 · 맡긴 사람에게 알림 · 하위 방의 첫 줄
  const all = await msgs(t.id)
  const card = all.find((m) => m.content.handover?.id === String(h.id))
  assert.deepEqual([card.content.handover.status, card.content.handover.conv], ['accepted', f.conv])
  assert.match(card.content.text, /문태오 님이 「starter\/」 폴더를 맡았어요/)
  assert.equal(all.filter((m) => m.content.forkMade).length, 0, '「작업본을 만들었어요」 줄은 따로 없다 — 카드가 말한다')
  assert.match(all.find((m) => m.content.conv === f.conv && m.content.scope === 'starter').content.text, /「starter\/」 폴더를 맡은 작업본이에요 · 프로젝트 전체를 참고로 읽고 이 폴더만 고쳐요.*부탁: 「SSO 붙여 주세요」/)
  assert.ok((await q(`select 1 from notifications where user_id=$1 and type='project_handover' and title like '%맡았어요%'`, [SEO.id])).length)
  // 작업본의 목록: 맡은 폴더가 보인다
  const fl = await call(TAEO, 'GET', `/threads/${t.id}/forks`)
  assert.deepEqual(fl.body.forks.map((x) => [x.scope, x.handover]), [['starter', String(h.id)]])

  // I03 하위 방의 턴: 작업 폴더엔 프로젝트 전체 — 밖에서 바꾼 것은 작업본에 들지 않고 방에 알린다
  const fork = await PK.forkRow(t.id, f.id)
  const r1 = await turn(TAEO, t, { 'starter/src/SsoConfig.java': 'class SsoConfig {}\n', 'starter/pom.xml': '<project><sso/></project>\n', 'README.md': '# 바깥을 고침\n', 'notes/todo.md': '바깥에 새 파일\n' }, { fork })
  for (const p of ['.claude/skills/review/SKILL.md', 'CLAUDE.md', 'README.md', 'docs/01-curriculum.md', 'starter/docs/guide.md', 'starter/pom.xml', 'starter/src/App.java']) assert.ok(r1.seen.includes(p), `꺼낸 작업 폴더엔 프로젝트 전체 — ${p}`)
  assert.match(r1.w.note, /「starter\/」 폴더를 맡은 작업본/)
  assert.match(r1.w.note, /부탁: 「SSO 붙여 주세요」/)
  assert.match(r1.w.note, /「starter\/」 안의 파일만 고치고 만드세요.*참고로 읽기만/)
  assert.match(r1.w.note, /README\.md/, '안내엔 프로젝트 전체의 파일')
  const v = await S.variationById(f.variation_id)
  const changed = (await PK.changesOf(folder, v)).map((c) => c.path).sort()
  assert.deepEqual(changed, ['starter/pom.xml', 'starter/src/SsoConfig.java'], '작업본엔 맡은 폴더의 변경만')
  const sub = (await msgs(t.id)).filter((m) => m.content.conv === f.conv)
  assert.ok(sub.some((m) => /맡은 폴더\(「starter\/」\) 밖에서 바꾼 파일 2개는 작업본에 담지 않았어요/.test(m.content.text || '')), '밖에서 바꾼 것은 방에 알린다')
  assert.equal(String(await S.readBlob(folder, null, 'README.md').catch(async () => (await import('../lib/folders/git.js')).show(folder.repo_path, 'main', 'README.md'))), '# 교육 과정\n', '프로젝트 폴더는 그대로')
  // 처음 담기면 「진행」(한 번만 — 다음 턴엔 또 남지 않는다)
  const r2 = await turn(TAEO, t, { 'starter/src/SsoConfig.java': 'class SsoConfig { int v; }\n' }, { fork: await PK.forkRow(t.id, f.id) })
  assert.ok(!r2.seen.includes('notes/todo.md'), '앞 턴이 밖에 만든 것은 다음 턴에 없다')
  assert.deepEqual((await eventsOf(t.id)).map((e) => e.kind), ['handed', 'accepted', 'started'])
  assert.equal((await call(SEO, 'GET', `/threads/${t.id}/handovers`)).body.handovers[0].stageText, '진행')

  // I04 돌려줌(병합 요청) → 반영(병합)
  const req = await call(TAEO, 'POST', `/threads/${t.id}/forks/${f.id}/request`, { note: '다 붙였어요' })
  assert.equal(req.status, 200, JSON.stringify(req.body))
  assert.equal((await call(SEO, 'GET', `/threads/${t.id}/handovers`)).body.handovers[0].stage, 'requested')
  const rev = await call(SEO, 'GET', `/threads/${t.id}/forks/${f.id}/review`)
  assert.deepEqual([rev.body.scope, rev.body.outside], ['starter', []])
  const m = await call(SEO, 'POST', `/threads/${t.id}/forks/${f.id}/merge`)
  assert.equal(m.status, 200, JSON.stringify(m.body))
  assert.equal(m.body.status, 'merged')
  const G = await import('../lib/folders/git.js')
  assert.equal(String(await G.show(folder.repo_path, 'main', 'starter/src/SsoConfig.java')), 'class SsoConfig { int v; }\n')
  assert.equal(String(await G.show(folder.repo_path, 'main', 'README.md')), '# 교육 과정\n', '바깥은 그대로')
  assert.equal(await G.show(folder.repo_path, 'main', 'notes/todo.md').then(() => true).catch(() => false), false)
  const ev = await eventsOf(t.id)
  assert.deepEqual(ev.map((e) => [e.kind, e.actor]), [['handed', SEO.id], ['accepted', TAEO.id], ['started', TAEO.id], ['requested', TAEO.id], ['merged', SEO.id]])
  assert.ok(ev.every((e) => e.path === 'starter' && e.from === SEO.id && e.to === TAEO.id))
  assert.equal(ev.find((e) => e.kind === 'requested').data.files, 2)
  const lh = (await call(TAEO, 'GET', `/threads/${t.id}/handovers`)).body
  assert.deepEqual([lh.handovers[0].stage, lh.handovers[0].stageText, lh.handovers[0].open], ['merged', '반영', false])
  // 사건 목록(프로젝트의 사람에게 — 마이닝이 읽는다)
  const evs = await call(HARAM, 'GET', `/threads/${t.id}/handovers/events`)
  assert.equal(evs.status, 200)
  assert.deepEqual(evs.body.events.map((e) => e.kind), ['handed', 'accepted', 'started', 'requested', 'merged'])
  assert.deepEqual(Object.keys(evs.body.events[0]).sort(), ['actor', 'at', 'data', 'fork', 'from', 'handover', 'id', 'kind', 'path', 'to'])
  // 반영된 뒤에는 그 폴더를 다시 맡길 수 있다
  assert.equal((await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: 'starter', to: HARAM.id })).status, 200)
})

test('F-PFH-I05 범위 밖 파일이 바뀐 작업본(작업실 · PC 에서 바꾼 것): 요청은 목록을 붙여 만들어지고 기본 병합은 받지 않는다 · 만든 사람이 밖을 되돌리면 맡은 폴더만 병합', { skip: !db, ...LIMIT }, async () => {
  const { t, folder } = await scene('바이브 코딩 실습 3')
  const S = await import('../lib/folders/service.js')
  const h = (await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: 'docs', to: HARAM.id })).body
  const acc = await call(HARAM, 'POST', `/threads/${t.id}/handovers/${h.id}/accept`)
  assert.equal(acc.status, 200, JSON.stringify(acc.body))
  const f = (await q('select * from pro_project_forks where id=$1', [acc.body.fork.id]))[0]
  made.rooms.push(f.conv)
  const v = await S.variationById(f.variation_id)
  // (a commit on the working copy's branch that reaches outside — as a workroom or a computer could push)
  const tmp = path.join(path.dirname(folder.repo_path), `.pfh-${stamp}`)
  const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' })
  git(folder.repo_path, 'worktree', 'add', '-q', tmp, v.branch)
  try {
    await fs.writeFile(path.join(tmp, 'docs/01-curriculum.md'), '# 커리큘럼 v2\n')
    await fs.writeFile(path.join(tmp, 'README.md'), '# 바깥\n')
    git(tmp, 'add', '-A'); git(tmp, 'commit', '-qm', 'outside')
  } finally { git(folder.repo_path, 'worktree', 'remove', '--force', tmp) }
  // (12-08: the request goes all the same — with the outside named; the merge keeps to the folder)
  const req = await call(HARAM, 'POST', `/threads/${t.id}/forks/${f.id}/request`)
  assert.equal(req.status, 200, JSON.stringify(req.body))
  assert.deepEqual([req.body.status, req.body.outside], ['requested', 1])
  // 주인의 검토에도 보인다 · 주인의 기본 병합은 받지 않는다
  const rev = await call(SEO, 'GET', `/threads/${t.id}/forks/${f.id}/review`)
  assert.deepEqual([rev.body.scope, rev.body.outside, rev.body.outsideNever], ['docs', ['README.md'], []])
  // 하위 방 막대가 읽는 목록에도 범위 밖 변경 수가 있다(「범위 밖 변경 되돌리기」를 먼저 보인다)
  const listed = (await call(HARAM, 'GET', `/threads/${t.id}/forks`)).body.forks.find((x) => x.id === f.id)
  assert.deepEqual([listed.scope, listed.outside, listed.changed], ['docs', 1, 2])
  const m = await call(SEO, 'POST', `/threads/${t.id}/forks/${f.id}/merge`)
  assert.deepEqual([m.status, m.body.code], [409, 'scope'])
  assert.match(m.body.error, /맡은 폴더\(「docs\/」\) 밖의 파일이 바뀌어 있어서 이대로는 병합하지 않아요 — README\.md/)
  assert.equal(String(await (await import('../lib/folders/git.js')).show(folder.repo_path, 'main', 'README.md')), '# 교육 과정\n')
  // 「범위 밖 변경 되돌리기」: 작업본을 만든 사람만 — 병합 요청 중이면 먼저 거두고, 밖의 변경만 프로젝트 폴더의 내용으로
  const notMine = await call(SEO, 'POST', `/threads/${t.id}/forks/${f.id}/revert-outside`)
  assert.deepEqual([notMine.status, notMine.body.code], [403, 'creator_only'])
  const rv = await call(HARAM, 'POST', `/threads/${t.id}/forks/${f.id}/revert-outside`)
  assert.equal(rv.status, 200, JSON.stringify(rv.body))
  assert.deepEqual([rv.body.reverted, rv.body.files, rv.body.status, rv.body.outside], [1, ['README.md'], 'working', 0])
  const G = await import('../lib/folders/git.js')
  const v2 = await S.variationById(f.variation_id)
  assert.equal(String(await G.show(folder.repo_path, v2.branch, 'README.md')), '# 교육 과정\n')
  assert.equal(String(await G.show(folder.repo_path, v2.branch, 'docs/01-curriculum.md')), '# 커리큘럼 v2\n', '맡은 폴더 안은 그대로')
  assert.ok((await msgs(t.id)).some((m) => m.content.conv === f.conv && /밖의 변경 1개를 프로젝트 지식의 내용으로 되돌렸어요/.test(m.content.text || '')))
  // 되돌릴 것이 없으면 아무것도 바꾸지 않는다
  assert.equal((await call(HARAM, 'POST', `/threads/${t.id}/forks/${f.id}/revert-outside`)).body.reverted, 0)
  // 다시 요청 → 병합: 맡은 폴더의 변경만 들어간다
  assert.equal((await call(HARAM, 'POST', `/threads/${t.id}/forks/${f.id}/request`)).status, 200)
  const m2 = await call(SEO, 'POST', `/threads/${t.id}/forks/${f.id}/merge`)
  assert.equal(m2.status, 200, JSON.stringify(m2.body))
  assert.equal(String(await G.show(folder.repo_path, 'main', 'docs/01-curriculum.md')), '# 커리큘럼 v2\n')
  assert.equal(String(await G.show(folder.repo_path, 'main', 'README.md')), '# 교육 과정\n')
  assert.deepEqual((await eventsOf(t.id)).map((e) => e.kind), ['handed', 'accepted', 'requested', 'withdrawn', 'requested', 'merged'])
  const ev = await eventsOf(t.id)
  assert.deepEqual(ev.filter((e) => e.kind === 'requested').map((e) => e.data.outside ?? 0), [1, 0], '처음 요청엔 밖의 변경 수가 남는다')
  assert.equal(ev.find((e) => e.kind === 'merged').data.outside, undefined, '맡은 폴더만 병합했다')
})

test('F-PFH-I06 맡은 사람은 맡은 폴더 안만 다시 나눠 맡긴다 · 밖은 403 · 나눠 준 맡기기가 부모', { skip: !db, ...LIMIT }, async () => {
  const { t } = await scene('바이브 코딩 실습 4')
  const h = (await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: 'starter', to: TAEO.id })).body
  // 받기 전에는 아직 맡은 것이 아니다
  assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/handovers`, { path: 'starter/docs', to: HARAM.id })).status, 403)
  const acc = await call(TAEO, 'POST', `/threads/${t.id}/handovers/${h.id}/accept`)
  made.rooms.push(acc.body.fork.conv)
  assert.equal((await call(TAEO, 'GET', `/threads/${t.id}/handovers`)).body.can.hand, true)
  assert.deepEqual((await call(TAEO, 'GET', `/threads/${t.id}/handovers`)).body.can.holds, ['starter'])
  const out = await call(TAEO, 'POST', `/threads/${t.id}/handovers`, { path: 'docs', to: HARAM.id })
  assert.deepEqual([out.status, out.body.code], [403, 'owner_or_holder'])
  const sub = await call(TAEO, 'POST', `/threads/${t.id}/handovers`, { path: 'starter/docs', to: HARAM.id, note: '안내 문서만 부탁해요' })
  assert.equal(sub.status, 200, JSON.stringify(sub.body))
  assert.equal(String(sub.body.parent), String(h.id))
  const ev = (await eventsOf(t.id)).filter((e) => e.path === 'starter/docs')
  assert.deepEqual(ev.map((e) => [e.kind, e.from, e.to, e.data.parent]), [['handed', TAEO.id, HARAM.id, String(h.id)]])
})

test('F-PFH-I07 거절 · 거두기: 받은 사람만 거절 · 맡긴 사람이나 주인만 거둠 · 끝나면 다시 맡길 수 있다', { skip: !db, ...LIMIT }, async () => {
  const { t } = await scene('바이브 코딩 실습 5')
  const h = (await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: 'docs', to: HARAM.id })).body
  assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/handovers/${h.id}/decline`)).status, 403)
  assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/handovers/${h.id}/cancel`)).status, 403)
  const d = await call(HARAM, 'POST', `/threads/${t.id}/handovers/${h.id}/decline`, { note: '이번 주는 어려워요' })
  assert.deepEqual([d.status, d.body.status, d.body.stage, d.body.answerNote], [200, 'declined', 'ended', '이번 주는 어려워요'])
  assert.deepEqual([(await call(HARAM, 'POST', `/threads/${t.id}/handovers/${h.id}/accept`)).status], [409], '거절한 뒤엔 받을 수 없다')
  const card = (await msgs(t.id)).find((m) => m.content.handover?.id === String(h.id))
  assert.deepEqual([card.content.handover.status, card.content.handover.answer], ['declined', '이번 주는 어려워요'])
  assert.ok((await q(`select 1 from notifications where user_id=$1 and type='project_handover' and title like '%거절%'`, [SEO.id])).length)
  // 끝난 폴더는 다시 맡긴다 · 맡긴 사람이 거둔다
  const h2 = (await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: 'docs', to: TAEO.id })).body
  const c = await call(SEO, 'POST', `/threads/${t.id}/handovers/${h2.id}/cancel`)
  assert.deepEqual([c.status, c.body.status, c.body.stageText], [200, 'cancelled', '되돌림'])
  assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/handovers/${h2.id}/accept`)).status, 409)
  assert.deepEqual((await eventsOf(t.id)).map((e) => [e.kind, e.to]), [['handed', HARAM.id], ['declined', HARAM.id], ['handed', TAEO.id], ['cancelled', TAEO.id]])
})

test('F-PFH-I08 작업본 상한에 막힌 받기는 맡김으로 돌아간다(다시 받을 수 있다)', { skip: !db, ...LIMIT }, async () => {
  const { t } = await scene('바이브 코딩 실습 6')
  const h = (await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: 'docs', to: HARAM.id })).body
  const was = process.env.PRO_FORKS_PER_PROJECT
  process.env.PRO_FORKS_PER_PROJECT = '1'
  try {
    const own = await call(SEO, 'POST', `/threads/${t.id}/forks`, { title: '주인 작업', key: `k-${stamp}-own` })
    assert.equal(own.status, 200)
    made.rooms.push(own.body.conv)
    const r = await call(HARAM, 'POST', `/threads/${t.id}/handovers/${h.id}/accept`)
    assert.deepEqual([r.status, r.body.code], [409, 'limit'])
    assert.equal((await q('select status from pro_project_handovers where id=$1', [h.id]))[0].status, 'offered', '맡김으로 돌아간다')
  } finally { if (was == null) delete process.env.PRO_FORKS_PER_PROJECT; else process.env.PRO_FORKS_PER_PROJECT = was }
  const r2 = await call(HARAM, 'POST', `/threads/${t.id}/handovers/${h.id}/accept`)
  assert.equal(r2.status, 200, JSON.stringify(r2.body))
  made.rooms.push(r2.body.fork.conv)
})

test('F-PFH-I09 프로젝트의 작업본(맡은 폴더 · 포크)은 공유 폴더의 「인계하기」로 넘기지 않는다', { skip: !db, ...LIMIT }, async () => {
  const { t, folder } = await scene('바이브 코딩 실습 7')
  const S = await import('../lib/folders/service.js')
  const FH = await import('../lib/folders/handover.js')
  const h = (await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: 'starter', to: TAEO.id })).body
  const acc = await call(TAEO, 'POST', `/threads/${t.id}/handovers/${h.id}/accept`)
  made.rooms.push(acc.body.fork.conv)
  const [f] = await q('select * from pro_project_forks where id=$1', [acc.body.fork.id])
  const v = await S.variationById(f.variation_id)
  for (const mode of ['continue', 'fork']) {
    await assert.rejects(FH.handover(folder, v, { id: TAEO.id, name: '문태오', email: TAEO.email }, { to: { id: HARAM.id }, mode, next: '이어서 해 주세요' }),
      (e) => e.status === 409 && /프로젝트의 작업본은 인계하지 않아요/.test(e.message))
  }
  assert.equal((await q('select count(*)::int n from handover_events where to_user_id=$1', [HARAM.id]).catch(() => [{ n: 0 }]))[0].n, 0)
})

test('F-PFH-I10 템플릿 · 고른 공유 폴더에서 일하는 프로젝트는 맡기기가 없다(목록 can.hand false · 맡기기 409)', { skip: !db, ...LIMIT }, async () => {
  await people()
  const S = await import('../lib/folders/service.js')
  const TF = await import('../lib/folders/threadFolders.js')
  const me = (p) => ({ id: p.id, email: p.email, name: p.name })
  const shared = await S.createFolder(me(SEO), { name: `맡기기 시험 공유 폴더 ${stamp}` })
  try {
    const t = await project(SEO, '공유 폴더 프로젝트', { members: [TAEO] })
    await TF.linkProject(me(SEO), t, shared)
    const l = await call(SEO, 'GET', `/threads/${t.id}/handovers`)
    assert.equal(l.status, 200)
    assert.equal(l.body.can.hand, false, '「이 폴더 맡기기」가 보이지 않는다')
    const r = await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: 'starter', to: TAEO.id })
    assert.equal(r.status, 409)
    assert.match(r.body.error, /지식에서 일하는 프로젝트/)
    // 템플릿으로 지정한 폴더를 쓰는 프로젝트도 같다
    await q(`update pro_folders set settings = coalesce(settings, '{}'::jsonb) || '{"template": true}'::jsonb where id=$1`, [shared.id])
    const r2 = await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: 'starter', to: TAEO.id })
    assert.equal(r2.status, 409)
    assert.equal((await q('select count(*)::int n from pro_project_handovers where thread_id=$1', [t.id]))[0].n, 0)
  } finally {
    await q('delete from pro_folders where id=$1', [shared.id]).catch(() => {})
    await fs.rm(shared.repo_path, { recursive: true, force: true }).catch(() => {})
  }
})

test('F-PFH-I11 맡기기의 키는 그 맡기기의 것 · 맨 위 속성 파일을 바꾼 작업본도 범위 밖(「범위 밖까지 병합」으로도 들지 않음 → 되돌리기)', { skip: !db, ...LIMIT }, async () => {
  const { t, folder } = await scene('바이브 코딩 실습 9')
  const S = await import('../lib/folders/service.js')
  const G = await import('../lib/folders/git.js')
  const h = (await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: 'docs', to: HARAM.id })).body
  // 「포크하기」는 맡기기의 키를 쓰지 못한다 — 범위 없는 작업본이 맡기기에 붙지 않게
  const sneak = await call(HARAM, 'POST', `/threads/${t.id}/forks`, { title: '전체', key: `handover:${h.id}` })
  assert.deepEqual([sneak.status, sneak.body.code], [400, 'key'])
  const acc = await call(HARAM, 'POST', `/threads/${t.id}/handovers/${h.id}/accept`)
  assert.equal(acc.status, 200, JSON.stringify(acc.body))
  made.rooms.push(acc.body.fork.conv)
  const [f] = await q('select * from pro_project_forks where id=$1', [acc.body.fork.id])
  assert.deepEqual([f.scope, String(f.handover_id)], ['docs', String(h.id)])
  // 작업실에서 맨 위의 .gitattributes 를 고쳐 올렸다 — 폴더 전체의 병합 방식이 바뀌므로 범위 밖
  const v = await S.variationById(f.variation_id)
  const tmp = path.join(path.dirname(folder.repo_path), `.pfh-attr-${stamp}`)
  const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' })
  git(folder.repo_path, 'worktree', 'add', '-q', tmp, v.branch)
  const attrs = String(await G.show(folder.repo_path, 'main', '.gitattributes'))
  try {
    await fs.writeFile(path.join(tmp, '.gitattributes'), `${attrs}* merge=union\n`)
    await fs.writeFile(path.join(tmp, 'docs/01-curriculum.md'), '# 커리큘럼 v3\n')
    git(tmp, 'add', '-A'); git(tmp, 'commit', '-qm', 'attrs')
  } finally { git(folder.repo_path, 'worktree', 'remove', '--force', tmp) }
  const listed = (await call(HARAM, 'GET', `/threads/${t.id}/forks`)).body.forks.find((x) => x.id === f.id)
  assert.equal(listed.outside, 1)
  const req = await call(HARAM, 'POST', `/threads/${t.id}/forks/${f.id}/request`)
  assert.equal(req.status, 200, JSON.stringify(req.body))
  const rev = await call(SEO, 'GET', `/threads/${t.id}/forks/${f.id}/review`)
  assert.deepEqual([rev.body.outside, rev.body.outsideNever], [['.gitattributes'], ['.gitattributes']])
  // 기본 병합도, 「범위 밖까지 병합」도 속성 파일은 받지 않는다
  assert.deepEqual([(await call(SEO, 'POST', `/threads/${t.id}/forks/${f.id}/merge`)).body.code], ['scope'])
  const wide = await call(SEO, 'POST', `/threads/${t.id}/forks/${f.id}/merge`, { includeOutOfScope: true })
  assert.deepEqual([wide.status, wide.body.code], [409, 'scope_never'])
  assert.match(wide.body.error, /\.gitattributes/)
  assert.equal(String(await G.show(folder.repo_path, 'main', '.gitattributes')), attrs)
  const rv = await call(HARAM, 'POST', `/threads/${t.id}/forks/${f.id}/revert-outside`)
  assert.deepEqual([rv.status, rv.body.reverted, rv.body.files], [200, 1, ['.gitattributes']])
  assert.equal(String(await G.show(folder.repo_path, v.branch, '.gitattributes')), attrs, '속성 파일은 프로젝트 폴더의 것으로')
  assert.equal(String(await G.show(folder.repo_path, v.branch, 'docs/01-curriculum.md')), '# 커리큘럼 v3\n', '맡은 폴더 안은 그대로')
  assert.equal((await call(HARAM, 'POST', `/threads/${t.id}/forks/${f.id}/request`)).status, 200)
})

test('F-PFH-I13 범위 밖까지 병합: 요청엔 밖의 경로 · 플래그 없으면 409 · 만든 사람 · 참여자는 403 · 주인이 고르면 함께 병합 · 방과 사건에 누가 · 몇 개', { skip: !db, ...LIMIT }, async () => {
  const { t, folder } = await scene('바이브 코딩 실습 10')
  const S = await import('../lib/folders/service.js')
  const G = await import('../lib/folders/git.js')
  const h = (await call(SEO, 'POST', `/threads/${t.id}/handovers`, { path: 'docs', to: HARAM.id })).body
  const acc = await call(HARAM, 'POST', `/threads/${t.id}/handovers/${h.id}/accept`)
  assert.equal(acc.status, 200, JSON.stringify(acc.body))
  made.rooms.push(acc.body.fork.conv)
  const [f] = await q('select * from pro_project_forks where id=$1', [acc.body.fork.id])
  const v = await S.variationById(f.variation_id)
  // (PC 에서 맡은 폴더 안 하나와 밖 둘 — 고친 README.md · 새로 만든 notes/회의록.md — 을 올렸다)
  const tmp = path.join(path.dirname(folder.repo_path), `.pfh-wide-${stamp}`)
  const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...a], { cwd, encoding: 'utf8' })
  git(folder.repo_path, 'worktree', 'add', '-q', tmp, v.branch)
  try {
    await fs.writeFile(path.join(tmp, 'docs/01-curriculum.md'), '# 커리큘럼 v4\n')
    await fs.writeFile(path.join(tmp, 'README.md'), '# 교육 과정 (안내 고침)\n')
    await fs.mkdir(path.join(tmp, 'notes'), { recursive: true })
    await fs.writeFile(path.join(tmp, 'notes/회의록.md'), '# 회의록\n')
    git(tmp, 'add', '-A'); git(tmp, 'commit', '-qm', 'inside and outside')
  } finally { git(folder.repo_path, 'worktree', 'remove', '--force', tmp) }
  // (a commit that came in, as the workroom's save or a computer's push leaves the working copy: ready to be merged — folders/service.js)
  const ready = async (vid, branch) => q(`update pro_folder_variations set head_commit=$2, status=case when status in ('open','conflicted') then 'ready' else status end where id=$1`, [vid, await G.head(folder.repo_path, `refs/heads/${branch}`)])
  await ready(v.id, v.branch)

  // 요청: 범위 밖이 있어도 만들어지고, 방 카드 · 하위 방 줄 · 알림 · 사건에 밖의 수가 붙는다
  const req = await call(HARAM, 'POST', `/threads/${t.id}/forks/${f.id}/request`, { note: '목차를 고치면서 안내 문서도 손봤어요' })
  assert.equal(req.status, 200, JSON.stringify(req.body))
  assert.deepEqual([req.body.status, req.body.outside, req.body.changed], ['requested', 2, 3])
  const all = await msgs(t.id)
  const card = all.find((m) => m.content.forkRequest?.id === f.id)
  assert.deepEqual([card.content.forkRequest.scope, card.content.forkRequest.outsideN, [...card.content.forkRequest.outside].sort()], ['docs', 2, ['README.md', 'notes/회의록.md']])
  assert.match(card.content.text, /윤하람 님이 병합을 요청했어요 · 바뀐 파일 3 · 맡은 폴더 밖 변경 2개/)
  assert.ok(all.some((m) => m.content.conv === f.conv && /병합을 요청했어요 .*맡은 폴더 밖 변경 2개/.test(m.content.text || '')), '하위 방 줄')
  assert.ok((await q(`select 1 from notifications where user_id=$1 and type='project_fork' and description like '%맡은 폴더 밖 변경 2개%'`, [SEO.id])).length, '주인에게 가는 알림')
  const asked = (await eventsOf(t.id)).find((e) => e.kind === 'requested')
  assert.deepEqual([asked.data.files, asked.data.outside], [3, 2])

  // 검토: 밖의 경로 · 막는 파일 없음
  const rev = await call(SEO, 'GET', `/threads/${t.id}/forks/${f.id}/review`)
  assert.deepEqual([[...rev.body.outside].sort(), rev.body.outsideNever], [['README.md', 'notes/회의록.md'], []])
  // 기본 병합(플래그 없음 · 거짓 · 참이 아닌 값)은 지금처럼 범위를 지킨다
  for (const body of [undefined, { includeOutOfScope: false }, { includeOutOfScope: 'true' }, { includeOutOfScope: 1 }]) {
    const m = await call(SEO, 'POST', `/threads/${t.id}/forks/${f.id}/merge`, body)
    assert.deepEqual([m.status, m.body.code], [409, 'scope'], JSON.stringify(body))
  }
  // 권한 없는 사람의 플래그: 만든 사람 · 다른 참여자 403, 프로젝트 밖 404
  const maker = await call(HARAM, 'POST', `/threads/${t.id}/forks/${f.id}/merge`, { includeOutOfScope: true })
  assert.deepEqual([maker.status, maker.body.code], [403, 'owner_only'])
  const other = await call(TAEO, 'POST', `/threads/${t.id}/forks/${f.id}/merge`, { includeOutOfScope: true })
  assert.deepEqual([other.status, other.body.code], [403, 'owner_only'])
  assert.equal((await call(OUT, 'POST', `/threads/${t.id}/forks/${f.id}/merge`, { includeOutOfScope: true })).status, 404)
  assert.equal(String(await G.show(folder.repo_path, 'main', 'README.md')), '# 교육 과정\n', '아직 아무것도 들지 않았다')
  assert.equal((await q('select status from pro_project_forks where id=$1', [f.id]))[0].status, 'requested')

  // 주인이 고르면: 맡은 폴더와 밖의 변경이 함께 프로젝트 폴더에
  const m = await call(SEO, 'POST', `/threads/${t.id}/forks/${f.id}/merge`, { includeOutOfScope: true })
  assert.equal(m.status, 200, JSON.stringify(m.body))
  assert.equal(m.body.status, 'merged')
  assert.equal(String(await G.show(folder.repo_path, 'main', 'docs/01-curriculum.md')), '# 커리큘럼 v4\n')
  assert.equal(String(await G.show(folder.repo_path, 'main', 'README.md')), '# 교육 과정 (안내 고침)\n')
  assert.equal(String(await G.show(folder.repo_path, 'main', 'notes/회의록.md')), '# 회의록\n')
  // 방: 누가 · 몇 개 — 방의 카드와 하위 방의 줄, 만든 사람에게 가는 알림
  const after = await msgs(t.id)
  const merged = after.find((m2) => m2.content.forkMerged?.id === f.id)
  assert.deepEqual([merged.content.forkMerged.by.id, merged.content.forkMerged.outsideN, merged.content.forkMerged.scope], [SEO.id, 2, 'docs'])
  assert.match(merged.content.text, /윤하람 님의 작업본을 병합했어요 · 한서윤 · 맡은 폴더 밖 변경 2개까지 병합/)
  assert.ok(after.some((m2) => m2.content.conv === f.conv && /병합됐어요 · 한서윤 · 맡은 폴더 밖 변경 2개까지 병합/.test(m2.content.text || '')))
  assert.ok((await q(`select 1 from notifications where user_id=$1 and type='project_fork' and description like '%맡은 폴더 밖 변경 2개까지 병합%'`, [HARAM.id])).length)
  // 사건: 반영 — 한 사람(주인) · 밖의 변경 수(부탁 글 · 파일 이름은 없다)
  const ev = await eventsOf(t.id)
  assert.deepEqual(ev.map((e) => e.kind), ['handed', 'accepted', 'requested', 'merged'])
  const done = ev.find((e) => e.kind === 'merged')
  assert.deepEqual([done.actor, done.data.files, done.data.outside], [SEO.id, 3, 2])
  assert.ok(!JSON.stringify(ev).includes('회의록') && !JSON.stringify(ev).includes('README'), '사건에 파일 이름은 없다')
  assert.equal((await call(SEO, 'GET', `/threads/${t.id}/handovers`)).body.handovers.find((x) => x.id === h.id).stage, 'merged')

  // 맡은 폴더가 없는 포크(「포크하기」): 플래그가 있어도 예전과 같다 — 밖이라는 것이 없고, 남는 것도 없다
  const own = await call(TAEO, 'POST', `/threads/${t.id}/forks`, { title: '문태오의 전체 작업', key: `k-${stamp}-wide-plain` })
  assert.equal(own.status, 200, JSON.stringify(own.body))
  made.rooms.push(own.body.conv)
  const [pf] = await q('select * from pro_project_forks where id=$1', [own.body.id])
  const pv = await S.variationById(pf.variation_id)
  const tmp2 = path.join(path.dirname(folder.repo_path), `.pfh-wide2-${stamp}`)
  git(folder.repo_path, 'worktree', 'add', '-q', tmp2, pv.branch)
  try { await fs.writeFile(path.join(tmp2, 'README.md'), '# 교육 과정 (전체 포크)\n'); git(tmp2, 'add', '-A'); git(tmp2, 'commit', '-qm', 'plain') } finally { git(folder.repo_path, 'worktree', 'remove', '--force', tmp2) }
  await ready(pv.id, pv.branch)
  assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/forks/${pf.id}/request`)).status, 200)
  const pm = await call(SEO, 'POST', `/threads/${t.id}/forks/${pf.id}/merge`, { includeOutOfScope: true })
  assert.equal(pm.status, 200, JSON.stringify(pm.body))
  const plainCard = (await msgs(t.id)).find((m2) => m2.content.forkMerged?.id === pf.id)
  assert.equal(plainCard.content.forkMerged.outsideN, undefined)
  assert.doesNotMatch(plainCard.content.text, /맡은 폴더 밖/)
})
