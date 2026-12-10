// 프로젝트 방에서 포크하기(2026-12-06 — spec openspec/changes/project-fork-thread specs/project-room, lib/projectForks.js · routes/projectForks.js).
// 지어낸 사람(한서윤 — 주인, 문태오 · 윤하람 — 참여자, 바깥사람 — 같은 팀이지만 프로젝트 밖)으로 로컬 Supabase 에 대고 돈다(sql/078).
// deepagents 는 흉내 낸 스트림(projectMembers.integration.test.js 와 같은 방법), 폴더의 턴은 꺼낸 작업 폴더에 직접 쓴다(projectFolder.test.js).
//   F-PF-04 · 05 · 08 메시지에서 포크: 같은 키 두 번 = 한 쌍 · 작업본은 지금의 프로젝트 폴더 · 하위 방(주제 목록엔 없음) · 방에 알림 · 바깥은 404
//   F-PF-06 고른 공유 폴더의 프로젝트는 포크하지 않는다(409)
//   F-PF-11 하위 방의 턴은 작업본에만 — 본 방의 턴도 작업본을 건드리지 않는다
//   F-PF-07 · 12 · 13 하위 방의 턴: 그 사람의 작업본에서 · 첫 턴에만 포크한 지점까지의 맥락 · 본 방의 턴을 기다리지 않음 · 남의 말은 AI에게 가지 않음
//   F-PF-24 · 25 · 27 버리기(만든 사람 · 주인만, 다른 참여자 403) · 버린 하위 방은 읽기만 · 상한(환경 변수)
//   F-PF-31 테이블이 없으면(DB 의 42P01) 포크 없이 예전처럼: 목록은 비고 만들기는 503 not_ready
//   F-PF-39 도구를 쓰지 않은 턴은 방 저장소를 기다리지 않는다 · 파일 도구를 쓴 턴의 파일은 프로젝트 폴더로
// Run: NODE_PATH=… node --test --test-concurrency=1 test/projectForks.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'

const { q, pool, admin } = await import('../lib/supa.js')
const { config } = await import('../config.js')
const db = await q('select 1 from pro_project_forks limit 1').then(() => true).catch(() => false)
const T = config.tenantId
const stamp = crypto.randomBytes(3).toString('hex')

// ---- a scripted deepagents ----
const realFetch = globalThis.fetch
const uploaded = (conv) => q("update storage.objects set updated_at = now() where bucket_id='files' and starts_with(name, $1)",
  [`skills/${T}/${String(conv).replace(/[^A-Za-z0-9._-]+/g, '_')}/`]).catch(() => {})
const streams = []
let wake = []
const enc = new TextEncoder()
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.deepagentsUrl) || (config.contextRouterUrl && u.startsWith(config.contextRouterUrl))) {
    const body = opts.body ? JSON.parse(opts.body) : {}
    if (u.endsWith('/chat/stop')) {
      const h = streams.find((x) => x.body.conversation_id === body.conversation_id && !x.closed)
      if (h) { h.push('message', { type: 'error', error: 'turn cancelled' }); h.end() }
      return new Response(JSON.stringify({ stopped: !!h }), { headers: { 'Content-Type': 'application/json' } })
    }
    if (u.endsWith('/chat/stream')) {
      let ctl
      const h = { body, closed: false }
      const rs = new ReadableStream({ start(c) { ctl = c } })
      h.push = (event, data) => ctl.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
      // (deepagents uploads the room after its answer: so does this one — the room's files get new stamps, and the turn's end does not
      // wait out lib/roomStore.js roomSynced)
      // (h.noUpload: an agent whose upload never comes — F-PF-39)
      h.end = () => { if (!h.closed) { h.closed = true; ctl.close(); if (body.conversation_id && !h.noUpload) uploaded(body.conversation_id) } }
      opts.signal?.addEventListener('abort', () => { if (!h.closed) { h.closed = true; ctl.error(Object.assign(new Error('aborted'), { name: 'AbortError' })) } })
      if (body.conversation_id) h.push('metadata', { conversation_id: body.conversation_id })
      streams.push(h)
      for (const w of wake.splice(0)) w()
      return new Response(rs, { headers: { 'Content-Type': 'text/event-stream' } })
    }
    return new Response('{}', { status: 503 })
  }
  if (/\/servers$|\/bindings$/.test(u)) return new Response('[]', { headers: { 'Content-Type': 'application/json' } })
  return realFetch(url, opts)
}
const nth = async (n, ms = 60_000) => {
  const end = Date.now() + ms
  while (streams.length < n) {
    if (Date.now() > end) throw new Error(`no agent call #${n} within ${ms} ms`)
    await new Promise((r) => { wake.push(r); setTimeout(r, 500).unref?.() })
  }
  return streams[n - 1]
}
const LIMIT = { timeout: 180_000 }

// ---- people, projects, cleanup ----
const made = { users: [], threads: [], rooms: [] }
async function person(name, role, { team = true } = {}) {
  const id = crypto.randomUUID()
  const email = `pro-fork-${role}-${stamp}@uengine.org`
  await q('insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,false)', [id, email, `fork-${role}-${stamp}`, T])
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
const me = (p) => ({ id: p.id, email: p.email, name: p.name })
async function project(owner, title, { members = [] } = {}) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning *`, [owner.id, title])
  made.threads.push(t.id)
  for (const m of members) await q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [t.id, m.id, owner.id, T])
  return t
}
async function forgetFolders(threadIds) {
  for (const t of threadIds) {
    const fs_ = await q(`select * from pro_folders where settings->>'project' = $1`, [String(t)]).catch(() => [])
    for (const f of fs_) { await q('delete from pro_folders where id=$1', [f.id]).catch(() => {}); await fs.rm(f.repo_path, { recursive: true, force: true }).catch(() => {}) }
  }
}
async function forget(users, threads) {
  const all = [...threads, ...(users.length ? (await q('select id from pro_threads where user_id = any($1::uuid[])', [users]).catch(() => [])).map((r) => r.id) : [])]
  await forgetFolders(all)
  for (const id of all) await q('delete from notifications where url like $1', [`%${id}%`]).catch(() => {})
  // (a fork's steps go to the project's mining case — lib/projectMining.js recordFork)
  if (all.length) await q('delete from handover_events where case_id = any($1)', [all.map((id) => `project:${id}`)]).catch(() => {})
  // (and its fixed step names into the map's naming table — recordFork fixLabels)
  await q(`delete from pro_onto_labels where tenant_id=$1 and how='same' and raw = any($2)`, [T, ['작업 맡기기', '작업 가져가기', '병합 요청', '병합']]).catch(() => {})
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
  const old = await q(`select id::text as id from users where tenant_id=$1 and email ~ '^pro-fork-(owner|lead|haram|out)-[0-9a-f]{6}@uengine[.]org$' and email not like $2`,
    [T, `%-${stamp}@uengine.org`]).catch(() => [])
  if (old.length) await forget(old.map((r) => r.id), [])
}
after(async () => {
  for (const h of streams) h.end()
  globalThis.fetch = realFetch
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
    const app = express()
    app.use(express.json())
    const auth = (req, res, next) => {
      const who = [SEO, TAEO, HARAM, OUT].find((x) => x.id === req.headers['x-test-user'])
      if (!who) return res.status(401).json({ error: 'unauthorized' })
      req.user = me(who); req.session = { access_token: 'test' }; next()
    }
    app.use('/api', projectForkRoutes(auth))
    const s = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
    closers.push(() => s.close())
    base = `http://127.0.0.1:${s.address().port}/api`
  }
  const r = await realFetch(`${base}${p}`, { method, headers: { 'x-test-user': u.id, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const text = await r.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* not json */ }
  return { status: r.status, body: json }
}

// a turn of the room on the folder, as lib/agent.js runs it (no agent: the test writes the checkout)
async function turn(user, thread, write, { fork = null } = {}) {
  const TF = await import('../lib/folders/threadFolders.js')
  const PM = await import('../lib/projectMembers.js')
  const room = await PM.projectFor(user.id, thread.id)
  const [cur] = await q('select conversation_id from pro_threads where id=$1', [thread.id])
  const w = await TF.prepareProjectWork({ user, thread: { ...room, conversation_id: fork?.conv || cur.conversation_id }, fork })
  made.rooms.push(w.conv)
  for (const [p, b] of Object.entries(write || {})) {
    await fs.mkdir(path.dirname(path.join(w.dir, p)), { recursive: true })
    await fs.writeFile(path.join(w.dir, p), b)
  }
  const r = await TF.finishProjectWork(w, { stopped: true })
  return { w, r }
}
// the AI's combination in its own room (folders/merge.js resolveWithAgent): each conflicted file there with the working copy's side kept —
// what deepagents would write and upload
async function combineInRoom(conv) {
  const rows = await q("select name from storage.objects where bucket_id='files' and starts_with(name, $1)", [`skills/${T}/${conv}/`])
  for (const { name } of rows) {
    const { data } = await admin.storage.from('files').download(name)
    const text = Buffer.from(await data.arrayBuffer()).toString('utf8')
    const kept = text.replace(/^<<<<<<<[^\n]*\n[\s\S]*?^=======\n([\s\S]*?)^>>>>>>>[^\n]*\n/gm, '$1')
    await admin.storage.from('files').upload(name, Buffer.from(kept), { upsert: true, contentType: 'application/octet-stream' })
  }
}
const msgs = (tid) => q('select id, role, kind, content, created_at from pro_messages where thread_id=$1 order by created_at', [tid])
// A project with its own folder, a first file in it, the owner's words to fork from, and 문태오's fork from them
async function scene(title, { members = null } = {}) {
  await people()
  members = members || [TAEO, HARAM]
  const PF = await import('../lib/folders/projectFolder.js')
  const { addMessage } = await import('../lib/store.js')
  const t = await project(SEO, title, { members })
  const folder = await PF.createFor(SEO, t)
  await turn(SEO, t, { '제안서_목차.md': '# 목차\n1. 개요\n' })
  const from = await addMessage(SEO.id, t.id, 'user', 'text', { text: '견적 부분은 태오 님이 맡아 주세요' })
  const made1 = await call(TAEO, 'POST', `/threads/${t.id}/forks`, { from: from.id, title: '견적 작업', key: `k-${crypto.randomUUID()}` })
  assert.equal(made1.status, 200, JSON.stringify(made1.body))
  made.rooms.push(made1.body.conv)
  const PK = await import('../lib/projectForks.js')
  return { t, folder, from, fork: made1.body, row: await PK.forkRow(t.id, made1.body.id) }
}

test('F-PF-04 · 05 · 08 메시지에서 포크: 같은 키 두 번 = 한 쌍 · 작업본은 지금의 프로젝트 폴더 · 하위 방 · 방에 알림 · 주제 목록엔 없음 · 바깥은 404', { skip: !db, ...LIMIT }, async () => {
  await people()
  const PF = await import('../lib/folders/projectFolder.js')
  const PK = await import('../lib/projectForks.js')
  const PT = await import('../lib/projectTopics.js')
  const S = await import('../lib/folders/service.js')
  const bus = await import('../lib/bus.js')
  const { addMessage } = await import('../lib/store.js')
  const t = await project(SEO, '가람 제안', { members: [TAEO] })
  const folder = await PF.createFor(SEO, t)
  await turn(SEO, t, { '제안서_목차.md': '# 목차\n1. 개요\n' })
  const from = await addMessage(SEO.id, t.id, 'user', 'text', { text: '견적 부분은 태오 님이 맡아 주세요' })
  const key = `k-${stamp}`
  // 「만들기」를 두 번(두 서버) 눌러도 한 쌍
  const [a, b] = await Promise.all([1, 2].map(() => call(TAEO, 'POST', `/threads/${t.id}/forks`, { from: from.id, title: '견적 작업', key })))
  assert.equal(a.status, 200, JSON.stringify(a.body))
  assert.equal(b.status, 200, JSON.stringify(b.body))
  assert.equal(a.body.id, b.body.id, '같은 키 = 같은 작업본')
  const rows = await q('select * from pro_project_forks where thread_id=$1', [t.id])
  assert.equal(rows.length, 1)
  const f = rows[0]
  made.rooms.push(f.conv)
  assert.deepEqual([f.status, f.title, String(f.user_id), String(f.from_message_id), f.tenant_id], ['working', '견적 작업', TAEO.id, String(from.id), T])
  assert.equal(a.body.user.name, '문태오')
  assert.equal(a.body.state, '작업 중')
  // 작업본: 프로젝트 폴더의 변형 — 지금의 main 에서, 그 사람의 것
  const v = await S.variationById(f.variation_id)
  assert.equal(v.branch, PK.branchOf(t.id, f.id))
  assert.equal(String(v.holder_id), TAEO.id)
  assert.equal(v.source.fork, String(f.id))
  assert.equal(String(await S.readBlob(folder, v.id, '제안서_목차.md')), '# 목차\n1. 개요\n', '포크한 때의 프로젝트 폴더')
  assert.equal((await q(`select count(*)::int as n from pro_folder_variations where folder_id=$1 and source->>'fork' is not null`, [folder.id]))[0].n, 1, '변형도 하나')
  // 하위 방: 프로젝트의 주제(kind fork) — 본 방의 주제 목록 · 라우터 후보에는 없다
  const [ct] = await q('select kind, title from context_threads where tenant_id=$1 and user_id=$2 and conversation_id=$3', [T, PT.scopeKey(SEO.id, t.id), f.conv])
  assert.deepEqual(ct, { kind: 'fork', title: '견적 작업' })
  assert.equal((await PT.topicsOf(SEO.id, t.id)).some((x) => x.id === f.conv), false, '주제 목록에 없다')
  assert.equal(await PT.isForkConv(TAEO.id, t, f.conv), true)
  assert.equal(await PT.isTopic(TAEO.id, t, f.conv), true, '그래도 이 프로젝트의 대화')
  // 방에 알림: 본 방에 「작업본을 만들었어요」, 하위 방은 포크한 지점에서 시작
  const all = await msgs(t.id)
  const made1 = all.find((m) => m.content.forkMade)
  assert.ok(made1, '본 방 알림')
  assert.equal(made1.content.conv, undefined, '본 방의 줄')
  assert.match(made1.content.text, /문태오 님이 작업본을 만들었어요 · 견적 작업/)
  const start = all.find((m) => m.content.conv === f.conv && m.content.fork === String(f.id))
  assert.match(start.content.text, /포크한 지점: 「견적 부분은 태오 님이 맡아 주세요」/)
  assert.ok((await bus.poll(SEO.id, 0, 0)).some((e) => e.type === 'project.forks' && e.data.thread === String(t.id)), '주인 화면에 작업본 목록이 바뀜')
  // 목록: 프로젝트의 사람에게
  const list = await call(SEO, 'GET', `/threads/${t.id}/forks`)
  assert.equal(list.status, 200)
  assert.deepEqual(list.body.forks.map((x) => [x.title, x.user.name, x.state, x.changed]), [['견적 작업', '문태오', '작업 중', 0]])
  assert.deepEqual([list.body.ready, list.body.can.fork], [true, true])
  assert.deepEqual(list.body.limits, { person: 3, project: 20 })
  // 바깥(같은 팀이어도 프로젝트 밖): 없는 프로젝트와 같은 404
  const none = await call(OUT, 'GET', `/threads/${crypto.randomUUID()}/forks`)
  const theirs = await call(OUT, 'GET', `/threads/${t.id}/forks`)
  assert.equal(theirs.status, 404)
  assert.equal(theirs.body.error, none.body.error)
  assert.equal((await call(OUT, 'POST', `/threads/${t.id}/forks`, { title: 'x' })).status, 404)
  // 포크할 수 없는 지점: 없는 메시지 · 하위 방의 메시지
  assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/forks`, { from: crypto.randomUUID() })).status, 400)
  const inFork = await addMessage(TAEO.id, t.id, 'user', 'text', { text: '작업본 안의 말', conv: f.conv })
  assert.equal((await call(SEO, 'POST', `/threads/${t.id}/forks`, { from: inFork.id })).status, 400, '하위 방의 메시지에서는 포크하지 않는다')
})

test('F-PF-06 고른 공유 폴더에서 일하는 프로젝트는 포크하지 않는다(409) · 폴더 없는 예전 프로젝트는 전용 폴더를 만들고 포크', { skip: !db, ...LIMIT }, async () => {
  await people()
  const S = await import('../lib/folders/service.js')
  const TF = await import('../lib/folders/threadFolders.js')
  const shared = await S.createFolder(me(SEO), { name: `포크 시험 공유 폴더 ${stamp}` })
  try {
    const t = await project(SEO, '공유 폴더 프로젝트', { members: [TAEO] })
    await TF.linkProject(me(SEO), t, shared)
    const r = await call(TAEO, 'POST', `/threads/${t.id}/forks`, { title: '작업' })
    assert.equal(r.status, 409)
    assert.match(r.body.error, /지식에서 일하는 프로젝트/)
    const l = await call(SEO, 'GET', `/threads/${t.id}/forks`)
    assert.equal(l.body.can.fork, false)
    assert.match(l.body.can.why, /지식에서 일하는 프로젝트/)
    // 예전 프로젝트(폴더 없음): 포크하면 전용 폴더가 생기고 그 위에서
    const old = await project(SEO, '예전 프로젝트', { members: [TAEO] })
    const r2 = await call(TAEO, 'POST', `/threads/${old.id}/forks`, { title: '예전 것 작업' })
    assert.equal(r2.status, 200, JSON.stringify(r2.body))
    made.rooms.push(r2.body.conv)
    const [own] = await q(`select * from pro_folders where settings->>'project' = $1`, [String(old.id)])
    assert.ok(own, '전용 폴더가 생겼다')
  } finally {
    await q('delete from pro_folders where id=$1', [shared.id]).catch(() => {})
    await fs.rm(shared.repo_path, { recursive: true, force: true }).catch(() => {})
  }
})

test('F-PF-11 하위 방의 턴은 작업본에만 · 본 방의 턴도 작업본을 건드리지 않는다 · 카드는 작업본의 줄', { skip: !db, ...LIMIT }, async () => {
  const { t, folder, row } = await scene('작업본 시험')
  const S = await import('../lib/folders/service.js')
  const G = await import('../lib/folders/git.js')
  const mainBefore = await G.head(folder.repo_path, 'main')
  const { w, r } = await turn(TAEO, t, { '견적서.md': '총액 1,200만원\n' }, { fork: row })
  assert.equal(w.fork.id, row.id)
  assert.match(w.note, /작업본「견적 작업」/)
  assert.deepEqual(r.changed.map((c) => c.path), ['견적서.md'])
  assert.equal(await G.head(folder.repo_path, 'main'), mainBefore, '프로젝트 폴더(main)는 그대로')
  const v = await S.variationById(row.variation_id)
  assert.equal(String(await S.readBlob(folder, v.id, '견적서.md')), '총액 1,200만원\n')
  const chip = (await msgs(t.id)).filter((m) => m.kind === 'chip').at(-1)
  assert.equal(chip.content.conv, row.conv)
  assert.match(chip.content.text, /작업본에 담았어요 · 견적서\.md · 병합하기 전까지 프로젝트 지식은 그대로예요/)
  const TF = await import('../lib/folders/threadFolders.js')
  assert.deepEqual(TF.projectFileOf(w, `${w.container}/견적서.md`), { folder: folder.id, slug: folder.slug, path: '견적서.md', line: 'fork', variation: String(v.id), fork: String(row.id) })
  // 본 방의 다음 턴: 프로젝트 폴더에 바로 — 작업본은 포크한 때 그대로
  await turn(SEO, t, { '제안서_목차.md': '# 목차\n1. 개요\n2. 일정\n' })
  assert.equal(String(await S.readBlob(folder, 'main', '제안서_목차.md')), '# 목차\n1. 개요\n2. 일정\n')
  assert.equal(String(await S.readBlob(folder, v.id, '제안서_목차.md')), '# 목차\n1. 개요\n', '작업본은 그대로')
  assert.equal(await S.readBlob(folder, 'main', '견적서.md').then(() => true, () => false), false, '작업본의 파일은 본 방에 없다')
  const list = await call(SEO, 'GET', `/threads/${t.id}/forks`)
  assert.ok(list.body.forks[0].changed >= 1, '바뀐 파일 수')
})

test('F-PF-07 · 12 · 13 하위 방의 턴: 그 사람의 작업본에서 · 첫 턴에만 맥락 · 본 방을 기다리지 않음 · 남의 말은 AI에게 가지 않음', { skip: !db, ...LIMIT }, async () => {
  const { t, row } = await scene('하위 방 턴 시험')
  const { runTurn } = await import('../lib/agent.js')
  const session = { access_token: 'test' }
  // 본 방의 턴이 도는 중(한서윤)
  const n0 = streams.length
  const pMain = runTurn({ user: me(SEO), session, threadId: t.id, text: '본 방 일정표 문서 만들어 줘', fresh: true })
  const hMain = await nth(n0 + 1)
  // 문태오의 하위 방 턴: 본 방을 기다리지 않는다
  const pFork = runTurn({ user: me(TAEO), session, threadId: t.id, text: '견적서 문서 만들어 줘', fresh: true, conversation: { id: row.conv, title: row.title } })
  const hFork = await nth(n0 + 2, 30_000)
  assert.equal(hMain.closed, false, '본 방의 턴이 아직 도는 중')
  assert.equal(hFork.body.conversation_id, row.conv, '하위 방의 대화에서')
  assert.equal(hFork.body.user_uid, TAEO.id)
  assert.match(hFork.body.message, /작업본「견적 작업」에서 일해요/)
  // (the excerpt block only: the project plan in the same message is the whole project's, and the main room's turn under way may have
  // just filled it from 「본 방 일정표 …」 — a real model's backfill, whose wording varies run to run)
  const excerpt = hFork.body.message.match(/\[포크한 지점까지의 프로젝트 대화\][\s\S]*?\[자료 끝\]/)?.[0] || ''
  assert.ok(excerpt, '포크한 지점까지의 맥락이 자료로')
  assert.match(excerpt, /- 한서윤: 견적 부분은 태오 님이 맡아 주세요/)
  assert.doesNotMatch(excerpt, /본 방 일정표/, '포크한 뒤의 본 방 말은 아니다')
  hFork.push('message', { type: 'token', content: '견적서를 작업본에 담았어요.' }); hFork.end()
  await pFork
  hMain.push('message', { type: 'token', content: '일정표를 만들었어요.' }); hMain.end()
  await pMain
  const all = await msgs(t.id)
  const said = all.find((m) => m.role === 'user' && m.content.text === '견적서 문서 만들어 줘')
  assert.equal(said.content.conv, row.conv)
  assert.equal(all.find((m) => m.role === 'agent' && m.content.text === '견적서를 작업본에 담았어요.')?.content.conv, row.conv)
  // 두 번째 턴: 맥락은 다시 주지 않는다
  const n1 = streams.length
  const p2 = runTurn({ user: me(TAEO), session, threadId: t.id, text: '견적서 표 문서 만들어 줘', fresh: true, conversation: { id: row.conv, title: row.title } })
  const h2 = await nth(n1 + 1)
  assert.doesNotMatch(h2.body.message, /\[포크한 지점까지의 프로젝트 대화\]/, '첫 턴에만')
  h2.push('message', { type: 'token', content: '표를 넣었어요.' }); h2.end()
  await p2
  // (하위 방의 턴 뒤에도 본 방은 제 대화에 있다 — 본 방의 다음 턴은 아래 「본 방은 하위 방의 대화로 옮겨 가지 않는다」)
  const [room] = await q('select conversation_id from pro_threads where id=$1', [t.id])
  assert.notEqual(room.conversation_id, row.conv, '본 방이 하위 방의 대화로 옮겨 가지 않는다')
  // 다른 참여자(윤하람)가 문태오의 하위 방에 쓴 말: 방에 남고, AI에게 가지 않고, 까닭 한 줄
  const n2 = streams.length
  await runTurn({ user: me(HARAM), session, threadId: t.id, text: '견적서 할인 문서 만들어 줘', fresh: true, conversation: { id: row.conv, title: row.title } })
  await new Promise((r) => setTimeout(r, 1500))
  assert.equal(streams.length, n2, 'AI에게 가지 않았다')
  const after2 = await msgs(t.id)
  const hers = after2.find((m) => m.role === 'user' && m.content.text === '견적서 할인 문서 만들어 줘')
  assert.equal(hers.content.conv, row.conv, '그 말은 하위 방에 남는다')
  const why = after2.filter((m) => m.role === 'agent' && m.content.forkNotTaken).at(-1)
  assert.match(why.content.text, /이 작업본은 문태오 님의 것이라 AI에게 맡기지 않았어요/)
  assert.equal(why.content.conv, row.conv)
})

test('F-PF-24 · 25 · 27 버리기(만든 사람 · 주인만) · 버린 하위 방은 읽기만 · 상한', { skip: !db, ...LIMIT }, async () => {
  const { t, folder, row } = await scene('버리기 시험')
  const S = await import('../lib/folders/service.js')
  const G = await import('../lib/folders/git.js')
  const mainBefore = await G.head(folder.repo_path, 'main')
  // 상한: 사람당 1 이면 두 번째는 409
  const was = process.env.PRO_FORKS_PER_PERSON
  process.env.PRO_FORKS_PER_PERSON = '1'
  try {
    const r = await call(TAEO, 'POST', `/threads/${t.id}/forks`, { title: '두 번째' })
    assert.equal(r.status, 409)
    assert.equal(r.body.code, 'limit')
    assert.match(r.body.error, /열어 둔 작업본이 1개예요/)
    // 누가 버리나: 다른 참여자 403 · 바깥 404
    const no = await call(HARAM, 'POST', `/threads/${t.id}/forks/${row.id}/discard`)
    assert.equal(no.status, 403)
    assert.match(no.body.error, /만든 사람이나 프로젝트 주인/)
    assert.equal((await call(OUT, 'POST', `/threads/${t.id}/forks/${row.id}/discard`)).status, 404)
    // 주인이 버린다: 작업본은 치우고 프로젝트 폴더는 그대로, 하위 방에 한 줄
    const d = await call(SEO, 'POST', `/threads/${t.id}/forks/${row.id}/discard`)
    assert.equal(d.status, 200, JSON.stringify(d.body))
    assert.equal(d.body.status, 'discarded')
    assert.equal((await S.variationById(row.variation_id)).status, 'discarded')
    assert.equal(await G.head(folder.repo_path, 'main'), mainBefore)
    const chip = (await msgs(t.id)).filter((m) => m.kind === 'chip' && m.content.conv === row.conv).at(-1)
    assert.match(chip.content.text, /한서윤 님이 이 작업본을 버렸어요 · 프로젝트 지식은 그대로예요/)
    assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/forks/${row.id}/discard`)).status, 409, '두 번 버리지 않는다')
    // 버린 하위 방: 읽기만
    const { runTurn } = await import('../lib/agent.js')
    const n0 = streams.length
    await assert.rejects(runTurn({ user: me(TAEO), session: { access_token: 'test' }, threadId: t.id, text: '견적서 다시 문서 만들어 줘', fresh: true, conversation: { id: row.conv, title: row.title } }),
      (e) => e.status === 409 && e.code === 'fork_closed' && /버린 작업본이에요/.test(e.message))
    assert.equal(streams.length, n0)
    // 버렸으니 상한이 풀린다
    const again = await call(TAEO, 'POST', `/threads/${t.id}/forks`, { title: '다시 작업' })
    assert.equal(again.status, 200, JSON.stringify(again.body))
    made.rooms.push(again.body.conv)
    // 만든 사람은 자기 것을 버린다
    assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/forks/${again.body.id}/discard`)).status, 200)
  } finally {
    if (was == null) delete process.env.PRO_FORKS_PER_PERSON
    else process.env.PRO_FORKS_PER_PERSON = was
  }
})

test('F-PF-31 테이블이 없으면(DB 의 42P01) 포크 없이 예전처럼: 목록은 비고 · 만들기 · 버리기는 503 not_ready · 하위 방 규칙 없음', { skip: !db, ...LIMIT }, async () => {
  const { t, row } = await scene('준비 전 시험')
  const PK = await import('../lib/projectForks.js')
  // (the dev database is shared: the table is not dropped — the server learns of a missing table from a real 42P01)
  const missing = await q(`select 1 from pro_project_forks_absent_${stamp}`).then(() => null, (e) => e)
  assert.equal(missing?.code, '42P01')
  assert.equal(PK.noteMissing(missing), true)
  try {
    const l = await call(SEO, 'GET', `/threads/${t.id}/forks`)
    assert.equal(l.status, 200)
    assert.deepEqual([l.body.ready, l.body.forks, l.body.can.fork], [false, [], false])
    const c = await call(TAEO, 'POST', `/threads/${t.id}/forks`, { title: 'x' })
    assert.equal(c.status, 503)
    assert.equal(c.body.code, 'not_ready')
    assert.match(c.body.error, /준비 중/)
    assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/forks/${row.id}/discard`)).status, 503)
    assert.equal(await PK.turnRule(me(TAEO), t, row.conv), null, '하위 방 규칙 없이 예전처럼')
    assert.equal((await PK.forkConvs(t.id)).size, 0)
  } finally { PK._forgetMissing() }
  assert.equal((await call(SEO, 'GET', `/threads/${t.id}/forks`)).body.forks.length, 1, '다시 보면 그대로')
})

// ---------- P2: 병합 요청 · 검토 · 병합 · 충돌 ----------
const card = async (tid, key) => (await msgs(tid)).filter((m) => m.content?.[key]).at(-1)
const notices = async (p) => (await (await import('../lib/notify.js')).listFor({ id: p.id, email: p.email })).filter((n) => /병합|돌려보냈|충돌/.test(`${n.title} ${n.text || ''}`))

test('F-PF-14 · 15 · 16 · 17 · 19 · 25 · 28 병합 요청 · 거두기 · 검토 · 요청 뒤에 바뀐 작업본 · 병합 · 누가', { skip: !db, ...LIMIT }, async () => {
  const { t, folder, row } = await scene('병합 시험')
  const S = await import('../lib/folders/service.js')
  const PK = await import('../lib/projectForks.js')
  const base = `/threads/${t.id}/forks/${row.id}`
  // 바뀐 것이 없으면 요청하지 못한다
  const none = await call(TAEO, 'POST', `${base}/request`, { note: '빈 요청' })
  assert.equal(none.status, 409)
  assert.equal(none.body.error, '아직 바뀐 것이 없어요')
  await turn(TAEO, t, { '견적서.md': '총액 1,200만원\n' }, { fork: row })
  // 누가: 다른 참여자는 남의 작업본을 요청하지 못한다(403), 바깥은 404
  assert.equal((await call(HARAM, 'POST', `${base}/request`, {})).status, 403)
  assert.equal((await call(OUT, 'POST', `${base}/request`, {})).status, 404)
  // 두 서버에 거의 동시에 온 요청: 하나만
  const [a, b] = await Promise.all([1, 2].map(() => call(TAEO, 'POST', `${base}/request`, { note: '견적서 초안' })))
  assert.deepEqual([a.status, b.status].sort(), [200, 409], JSON.stringify([a.body, b.body]))
  const asked = await PK.forkRow(t.id, row.id)
  assert.equal(asked.status, 'requested')
  assert.equal(asked.request_note, '견적서 초안')
  const req1 = await card(t.id, 'forkRequest')
  assert.match(req1.content.text, /문태오 님이 병합을 요청했어요 · 바뀐 파일 1/)
  assert.deepEqual(req1.content.forkRequest.files, ['견적서.md'])
  assert.ok((await notices(SEO)).some((n) => /문태오 님이 병합을 요청했어요/.test(n.title)), '주인의 Home 에 알림')
  // 거두기 → 작업 중, 카드는 「요청을 거두었어요」
  const w = await call(TAEO, 'POST', `${base}/withdraw`)
  assert.equal(w.body.status, 'working')
  assert.equal((await q('select content from pro_messages where id=$1', [req1.id]))[0].content.text, '요청을 거두었어요')
  // 다시 요청 · 검토(누구나 — 프로젝트의 사람)
  assert.equal((await call(TAEO, 'POST', `${base}/request`, { note: '견적서 초안' })).status, 200)
  const rv = await call(HARAM, 'GET', `${base}/review`)
  assert.equal(rv.status, 200)
  assert.deepEqual(rv.body.changes.map((c) => [c.path, c.change]), [['견적서.md', 'A']])
  assert.equal(rv.body.stale, false)
  const d = await call(HARAM, 'GET', `${base}/diff?path=${encodeURIComponent('견적서.md')}`)
  assert.equal(d.body.head, '총액 1,200만원\n')
  // 병합은 주인만: 만든 사람 403 · 다른 참여자 403
  assert.equal((await call(TAEO, 'POST', `${base}/merge`)).status, 403)
  assert.equal((await call(HARAM, 'POST', `${base}/merge`)).status, 403)
  // 요청 뒤에 작업본이 바뀌면(다른 화면에서 더 고침) 병합하지 않는다
  await turn(TAEO, t, { '견적서.md': '총액 1,300만원\n' }, { fork: row })
  const stale = await call(SEO, 'GET', `${base}/review`)
  assert.equal(stale.body.stale, true)
  const mainBefore = await (await import('../lib/folders/git.js')).head(folder.repo_path, 'main')
  const no = await call(SEO, 'POST', `${base}/merge`)
  assert.equal(no.status, 409)
  assert.equal(no.body.error, '요청 뒤에 작업본이 바뀌었어요 · 다시 검토해 주세요')
  assert.equal(await (await import('../lib/folders/git.js')).head(folder.repo_path, 'main'), mainBefore, '프로젝트 폴더는 그대로')
  // 다시 요청 → 주인이 병합(요청은 서버 A, 병합은 서버 B 가 받아도 같은 행을 본다 — 상태는 데이터베이스에)
  assert.equal((await call(TAEO, 'POST', `${base}/withdraw`)).status, 200)
  assert.equal((await call(TAEO, 'POST', `${base}/request`, { note: '단가 반영' })).status, 200)
  const m = await call(SEO, 'POST', `${base}/merge`)
  assert.equal(m.status, 200, JSON.stringify(m.body))
  assert.equal(m.body.status, 'merged')
  assert.equal(String(await S.readBlob(folder, 'main', '견적서.md')), '총액 1,300만원\n', '프로젝트 폴더에 들어갔다')
  const merged = await card(t.id, 'forkMerged')
  assert.match(merged.content.text, /문태오 님의 작업본을 병합했어요 · 한서윤/)
  assert.equal(merged.content.conv, undefined, '본 방의 줄')
  const fileCard = (await msgs(t.id)).filter((x) => x.kind === 'file' && x.content.fromFork === String(row.id)).at(-1)
  assert.deepEqual([fileCard.content.name, fileCard.content.projectFile.line, fileCard.content.projectFile.path], ['견적서.md', 'main', '견적서.md'])
  const FC = await import('../lib/fileCards.js')
  const opened = await FC.openFileCard(HARAM, fileCard.id)
  assert.equal(await (await fetch(opened.url)).text(), '총액 1,300만원\n', '병합된 파일 카드는 프로젝트 폴더의 내용')
  assert.ok((await notices(TAEO)).some((n) => /한서윤 님이 작업본을 병합했어요/.test(n.title)), '만든 사람에게 알림')
  assert.deepEqual(await PK.turnRule(me(TAEO), t, row.conv).then((r) => [r.closed, r.fork.status]), [true, 'merged'], '하위 방은 읽기만')
  assert.equal((await call(SEO, 'POST', `${base}/merge`)).status, 409, '두 번 병합하지 않는다')
})

test('F-PF-18 돌려보내기 · F-PF-20 두 작업본을 거의 동시에 병합', { skip: !db, ...LIMIT }, async () => {
  const { t, folder, row } = await scene('돌려보내기 시험')
  const S = await import('../lib/folders/service.js')
  const PK = await import('../lib/projectForks.js')
  const h = await call(HARAM, 'POST', `/threads/${t.id}/forks`, { title: '일정 작업' })
  assert.equal(h.status, 200)
  made.rooms.push(h.body.conv)
  const hrow = await PK.forkRow(t.id, h.body.id)
  await turn(TAEO, t, { '견적서.md': '총액\n' }, { fork: row })
  await turn(HARAM, t, { '일정표.md': '1주차 착수\n' }, { fork: hrow })
  assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/forks/${row.id}/request`, {})).status, 200)
  assert.equal((await call(HARAM, 'POST', `/threads/${t.id}/forks/${hrow.id}/request`, {})).status, 200)
  // 돌려보내기: 까닭과 함께 작업 중으로, 하위 방에 그 까닭, 만든 사람에게 알림
  assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/forks/${row.id}/return`, { note: 'x' })).status, 403, '주인만')
  const back = await call(SEO, 'POST', `/threads/${t.id}/forks/${row.id}/return`, { note: '단가 근거를 넣어 주세요' })
  assert.equal(back.body.status, 'working')
  assert.equal(back.body.returned, '단가 근거를 넣어 주세요')
  const line = (await msgs(t.id)).filter((m) => m.content.conv === row.conv && m.content.forkReturned).at(-1)
  assert.match(line.content.text, /한서윤 님이 돌려보냈어요 · 「단가 근거를 넣어 주세요」/)
  assert.ok((await notices(TAEO)).some((n) => /돌려보냈어요/.test(n.title)))
  // 둘을 거의 동시에 병합: 차례로, 둘 다 들어간다
  assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/forks/${row.id}/request`, {})).status, 200)
  const [m1, m2] = await Promise.all([row.id, hrow.id].map((id) => call(SEO, 'POST', `/threads/${t.id}/forks/${id}/merge`)))
  assert.deepEqual([m1.status, m2.status], [200, 200], JSON.stringify([m1.body, m2.body]))
  assert.deepEqual([m1.body.status, m2.body.status], ['merged', 'merged'])
  assert.equal(String(await S.readBlob(folder, 'main', '견적서.md')), '총액\n')
  assert.equal(String(await S.readBlob(folder, 'main', '일정표.md')), '1주차 착수\n')
})

test('F-PF-21 · 22 충돌: 프로젝트 폴더는 그대로 · 그만두기 · 고르고 이어서 병합 — F-PF-23 최신 내용 받기', { skip: !db, ...LIMIT }, async () => {
  const { t, folder, row } = await scene('충돌 시험')
  const S = await import('../lib/folders/service.js')
  const G = await import('../lib/folders/git.js')
  const base = `/threads/${t.id}/forks/${row.id}`
  await turn(TAEO, t, { '제안서_목차.md': '# 목차\n1. 개요 — 태오\n' }, { fork: row })
  await turn(SEO, t, { '제안서_목차.md': '# 목차\n1. 개요 — 서윤\n' })
  assert.equal((await call(TAEO, 'POST', `${base}/request`, {})).status, 200)
  const mainBefore = await G.head(folder.repo_path, 'main')
  const c = await call(SEO, 'POST', `${base}/merge`)
  assert.equal(c.status, 200, JSON.stringify(c.body))
  assert.equal(c.body.status, 'conflicted')
  assert.deepEqual(c.body.conflicts, ['제안서_목차.md'])
  assert.equal(await G.head(folder.repo_path, 'main'), mainBefore, '프로젝트 폴더는 그대로')
  const warn = await card(t.id, 'forkConflict')
  assert.match(warn.content.text, /같은 파일을 서로 다르게 고쳤어요 — 제안서_목차\.md/)
  assert.ok((await notices(TAEO)).some((n) => /충돌/.test(n.title)))
  const sides = await call(SEO, 'GET', `${base}/conflict?path=${encodeURIComponent('제안서_목차.md')}`)
  assert.match(sides.body.project, /서윤/)
  assert.match(sides.body.fork, /태오/)
  assert.equal((await call(TAEO, 'GET', `${base}/conflict?path=${encodeURIComponent('제안서_목차.md')}`)).status, 403, '충돌은 주인이 푼다')
  // (충돌을 기다리는 동안 만든 사람의 말은 AI에게 가지 않는다 — 병합은 요청한 그대로의 작업본을 합친다)
  const rule = await (await import('../lib/projectForks.js')).turnRule(TAEO, t, row.conv)
  assert.equal(rule.busy, true)
  // 그만두기: 병합 요청으로, 프로젝트 폴더는 그대로
  const stop = await call(SEO, 'POST', `${base}/abort`)
  assert.equal(stop.body.status, 'requested')
  assert.equal(await G.head(folder.repo_path, 'main'), mainBefore)
  // 다시 병합 → 충돌 → 「작업본 것」을 고르고 이어서 병합
  assert.equal((await call(SEO, 'POST', `${base}/merge`)).body.status, 'conflicted')
  const done = await call(SEO, 'POST', `${base}/choose`, { choices: { '제안서_목차.md': 'fork' } })
  assert.equal(done.status, 200, JSON.stringify(done.body))
  assert.equal(done.body.status, 'merged')
  assert.equal(String(await S.readBlob(folder, 'main', '제안서_목차.md')), '# 목차\n1. 개요 — 태오\n')
  // 최신 내용 받기: 새 작업본에, 본 방에서 새로 생긴 파일이 들어오고 내가 고친 파일은 그대로
  const k2 = await call(TAEO, 'POST', `/threads/${t.id}/forks`, { title: '두 번째' })
  made.rooms.push(k2.body.conv)
  const PK = await import('../lib/projectForks.js')
  const row2 = await PK.forkRow(t.id, k2.body.id)
  await turn(TAEO, t, { '메모.md': '태오의 메모\n' }, { fork: row2 })
  await turn(SEO, t, { '일정.md': '착수 12/8\n' })
  assert.equal((await call(HARAM, 'POST', `/threads/${t.id}/forks/${row2.id}/pull`)).status, 403, '만든 사람만')
  const p = await call(TAEO, 'POST', `/threads/${t.id}/forks/${row2.id}/pull`)
  assert.equal(p.status, 200, JSON.stringify(p.body))
  const v2 = await S.variationById(row2.variation_id)
  assert.equal(String(await S.readBlob(folder, v2.id, '일정.md')), '착수 12/8\n')
  assert.equal(String(await S.readBlob(folder, v2.id, '메모.md')), '태오의 메모\n')
  assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/forks/${row2.id}/pull`)).body.already, true, '받을 것이 없으면 그대로')
})

test('F-PF-12 본 방은 하위 방의 대화로 옮겨 가지 않는다: 하위 방의 턴 뒤 주인이 본 방에 쓴 말은 본 방의 대화로', { skip: !db, ...LIMIT }, async () => {
  const { t, row } = await scene('본 방 대화 시험')
  const { runTurn } = await import('../lib/agent.js')
  const session = { access_token: 'test' }
  const [before] = await q('select conversation_id from pro_threads where id=$1', [t.id])
  const n0 = streams.length
  const pF = runTurn({ user: me(TAEO), session, threadId: t.id, text: '견적서 문서 만들어 줘', fresh: true, conversation: { id: row.conv, title: row.title } })
  const hF = await nth(n0 + 1)
  assert.equal(hF.body.conversation_id, row.conv)
  hF.push('message', { type: 'token', content: '견적서를 작업본에 담았어요.' }); hF.end()
  await pF
  const [room] = await q('select conversation_id from pro_threads where id=$1', [t.id])
  assert.notEqual(room.conversation_id, row.conv, '본 방이 하위 방의 대화로 옮겨 가지 않는다')
  assert.equal(room.conversation_id, before.conversation_id, '본 방의 대화는 그대로')
  const nR = streams.length
  const pR = runTurn({ user: me(SEO), session, threadId: t.id, text: '본 방 회의록 문서 만들어 줘', fresh: true })
  const hR = await nth(nR + 1)
  assert.notEqual(hR.body.conversation_id, row.conv, '본 방의 턴은 하위 방의 대화로 가지 않는다')
  hR.push('message', { type: 'token', content: '회의록을 만들었어요.' }); hR.end()
  await pR
  const all = await msgs(t.id)
  assert.notEqual(all.find((m) => m.role === 'user' && m.content.text === '본 방 회의록 문서 만들어 줘')?.content.conv, row.conv, '본 방의 말은 본 방에')
  assert.notEqual(all.find((m) => m.role === 'agent' && m.content.text === '회의록을 만들었어요.')?.content.conv, row.conv, '본 방의 답은 본 방에')
})

test('F-PF-21 · 28 반영 기록이 남지 않는다: 충돌한 작업본을 버리면 기록도 치우고 · 멈춘 병합은 그만두기로 · 폴더 화면에서는 작업본을 병합하지 않는다', { skip: !db, ...LIMIT }, async () => {
  const { t, folder, row } = await scene('반영 기록 시험')
  const M = await import('../lib/folders/merge.js')
  const S = await import('../lib/folders/service.js')
  const PK = await import('../lib/projectForks.js')
  const open = async () => (await q(`select count(*)::int as n from pro_folder_integrations where folder_id=$1 and status in ('running','conflicted','resolving')`, [folder.id]))[0].n
  const base = `/threads/${t.id}/forks/${row.id}`
  await turn(TAEO, t, { '제안서_목차.md': '# 목차\n1. 개요 — 태오\n' }, { fork: row })
  await turn(SEO, t, { '제안서_목차.md': '# 목차\n1. 개요 — 서윤\n' })
  assert.equal((await call(TAEO, 'POST', `${base}/request`, {})).status, 200)
  assert.equal((await call(SEO, 'POST', `${base}/merge`)).body.status, 'conflicted')
  assert.equal(await open(), 1)
  // 만든 사람이 충돌한 작업본을 버린다 → 그 반영 기록도 치운다(남으면 폴더가 다른 병합 · 본 방 반영을 받지 않는다)
  const d = await call(TAEO, 'POST', `${base}/discard`)
  assert.equal(d.status, 200, JSON.stringify(d.body))
  assert.equal(d.body.status, 'discarded')
  assert.equal(await open(), 0, '반영 기록이 남지 않는다')
  // 윤하람의 작업본: 폴더 화면의 일괄 반영으로는 병합하지 않는다
  const k2 = await call(HARAM, 'POST', `/threads/${t.id}/forks`, { title: '메모 작업' })
  made.rooms.push(k2.body.conv)
  const row2 = await PK.forkRow(t.id, k2.body.id)
  await turn(HARAM, t, { '메모.md': '하람의 메모\n' }, { fork: row2 })
  await assert.rejects(M.start(folder, me(SEO), [row2.variation_id], 'stop', { role: 'owner' }), (e) => e.status === 409 && /프로젝트 방에서/.test(e.message))
  assert.equal((await call(HARAM, 'POST', `/threads/${t.id}/forks/${row2.id}/request`, {})).status, 200)
  // 서버가 병합 중에 멈춘 꼴: 「병합 중」 · 포크에 기록 번호 없음 · 기록은 running 으로 남음
  const [{ base_commit }] = [{ base_commit: await (await import('../lib/folders/git.js')).head(folder.repo_path, 'main') }]
  await q(`insert into pro_folder_integrations (folder_id, variation_ids, policy, status, steps, base_commit, created_by) values ($1, $2::uuid[], 'stop', 'running', '[]', $3, $4)`, [folder.id, [row2.variation_id], base_commit, SEO.id])
  await q(`update pro_project_forks set status='merging', integration_id=null where id=$1`, [row2.id])
  assert.equal((await call(HARAM, 'POST', `/threads/${t.id}/forks/${row2.id}/abort`)).status, 403, '그만두기는 주인')
  const stop = await call(SEO, 'POST', `/threads/${t.id}/forks/${row2.id}/abort`)
  assert.equal(stop.status, 200, JSON.stringify(stop.body))
  assert.equal(stop.body.status, 'requested')
  assert.equal(await open(), 0, '멈춘 병합의 기록도 치운다')
  // 이제 병합된다
  const m = await call(SEO, 'POST', `/threads/${t.id}/forks/${row2.id}/merge`)
  assert.equal(m.status, 200, JSON.stringify(m.body))
  assert.equal(m.body.status, 'merged')
  assert.equal(String(await S.readBlob(folder, 'main', '메모.md')), '하람의 메모\n')
})

test('F-PF-12 처음 쓰는 프로젝트 · 작업본이 PC 에 있을 때도 본 방은 하위 방의 대화로 옮겨 가지 않는다', { skip: !db, ...LIMIT }, async () => {
  const { t, folder, row } = await scene('본 방 대화 시험 2')
  const { runTurn } = await import('../lib/agent.js')
  await q('update pro_threads set conversation_id=null where id=$1', [t.id])
  await q(`insert into pro_variation_seats (variation_id, tenant_id, folder_id, place, state, user_id, device_id, epoch) values ($1,$2,$3,'device','held',$4,$5,1)`,
    [row.variation_id, T, folder.id, TAEO.id, crypto.randomUUID()])
  try {
    const n0 = streams.length
    const pF = runTurn({ user: me(TAEO), session: { access_token: 'test' }, threadId: t.id, text: '견적서 문서 만들어 줘', fresh: true, conversation: { id: row.conv, title: row.title } })
    const hF = await nth(n0 + 1)
    assert.equal(hF.body.conversation_id, row.conv, '하위 방의 대화에서(작업본은 PC 에 — 읽기만)')
    hF.push('message', { type: 'token', content: '읽기만 했어요.' }); hF.end()
    await pF
    const [room] = await q('select conversation_id from pro_threads where id=$1', [t.id])
    assert.notEqual(room.conversation_id, row.conv, '본 방이 하위 방의 대화로 옮겨 가지 않는다')
  } finally { await q('delete from pro_variation_seats where variation_id=$1', [row.variation_id]) }
})

test('F-PF-22 · 28 AI에게 맡긴 충돌을 도중에 그만두면 AI가 만든 것은 들어가지 않는다 · 들어간 뒤 멈춘 병합은 「병합됨」으로 마무리', { skip: !db, ...LIMIT }, async () => {
  const { t, folder, row } = await scene('AI 충돌 시험')
  const PK = await import('../lib/projectForks.js')
  const M = await import('../lib/folders/merge.js')
  const S = await import('../lib/folders/service.js')
  const G = await import('../lib/folders/git.js')
  const base = `/threads/${t.id}/forks/${row.id}`
  const open = async () => (await q(`select count(*)::int as n from pro_folder_integrations where folder_id=$1 and status in ('running','conflicted','resolving')`, [folder.id]))[0].n
  await turn(TAEO, t, { '제안서_목차.md': '# 목차\n1. 개요 — 태오\n' }, { fork: row })
  await turn(SEO, t, { '제안서_목차.md': '# 목차\n1. 개요 — 서윤\n' })
  assert.equal((await call(TAEO, 'POST', `${base}/request`, {})).status, 200)
  assert.equal((await call(SEO, 'POST', `${base}/merge`)).body.status, 'conflicted')
  const mainBefore = await G.head(folder.repo_path, 'main')
  // AI에게 맡김 → AI가 일하는 동안(프로젝트 잠금 밖) 주인이 「병합 그만두기」
  const n0 = streams.length
  const pR = PK.resolve(me(SEO), t.id, row.id, { agent: true, jwt: 'test' })
  const h = await nth(n0 + 1)
  assert.match(h.body.conversation_id, /^fold-merge-/)
  const stop = await call(SEO, 'POST', `${base}/abort`)
  assert.equal(stop.status, 200, JSON.stringify(stop.body))
  assert.equal(stop.body.status, 'requested')
  // AI가 끝내고 합친 것을 올려도 들어가지 않는다
  await combineInRoom(h.body.conversation_id)
  h.push('message', { type: 'token', content: '두 쪽을 합쳤어요.' }); h.end()
  await assert.rejects(pR, (e) => e.status === 409)
  assert.equal((await PK.forkRow(t.id, row.id)).status, 'requested')
  assert.equal(await G.head(folder.repo_path, 'main'), mainBefore, '프로젝트 폴더는 그대로')
  assert.equal(await open(), 0, '반영 기록이 남지 않는다')
  assert.ok(!(await msgs(t.id)).some((m) => String(m.content?.forkMerged?.id || '') === String(row.id)), '병합 카드 없음')
  // 그만두지 않으면: AI가 합친 것이 들어가고 병합됨
  assert.equal((await call(SEO, 'POST', `${base}/merge`)).body.status, 'conflicted')
  const n1 = streams.length
  const pR2 = PK.resolve(me(SEO), t.id, row.id, { agent: true, jwt: 'test' })
  const h2 = await nth(n1 + 1)
  await combineInRoom(h2.body.conversation_id)
  h2.push('message', { type: 'token', content: '두 쪽을 합쳤어요.' }); h2.end()
  const done = await pR2
  assert.equal(done.status, 'merged')
  assert.equal(String(await S.readBlob(folder, 'main', '제안서_목차.md')), '# 목차\n1. 개요 — 태오\n')
  // 병합이 프로젝트 폴더에 들어간 뒤 서버가 멈춘 꼴: 작업본은 「병합 중」, 기록은 done → 「병합 그만두기」는 병합됨으로 마무리
  const k2 = await call(HARAM, 'POST', `/threads/${t.id}/forks`, { title: '메모 작업' })
  made.rooms.push(k2.body.conv)
  const row2 = await PK.forkRow(t.id, k2.body.id)
  await turn(HARAM, t, { '메모.md': '하람의 메모\n' }, { fork: row2 })
  assert.equal((await call(HARAM, 'POST', `/threads/${t.id}/forks/${row2.id}/request`, {})).status, 200)
  await q(`update pro_project_forks set status='merging', integration_id=null, updated_at=now() - interval '2 seconds' where id=$1`, [row2.id])
  assert.equal((await M.start(folder, me(SEO), [row2.variation_id], 'stop', { role: 'owner', fork: true })).status, 'done')
  const fin = await call(SEO, 'POST', `/threads/${t.id}/forks/${row2.id}/abort`)
  assert.equal(fin.status, 200, JSON.stringify(fin.body))
  assert.equal(fin.body.status, 'merged', '이미 들어간 병합은 병합됨으로')
  assert.equal(String(await S.readBlob(folder, 'main', '메모.md')), '하람의 메모\n')
})

test('F-PF-37 · 38 작업본의 자리: PC 에 있으면 병합 요청은 409 · 돌려놓은 뒤에는 요청됨 · 하위 방의 턴이 도는 동안 병합은 409', { skip: !db, ...LIMIT }, async () => {
  const { t, folder, row } = await scene('자리 시험')
  const PK = await import('../lib/projectForks.js')
  const G = await import('../lib/folders/git.js')
  const base = `/threads/${t.id}/forks/${row.id}`
  await turn(TAEO, t, { '견적서.md': '견적\n' }, { fork: row })
  // F-PF-37: 문태오의 작업본이 그의 PC 에 있다
  await q(`insert into pro_variation_seats (variation_id, tenant_id, folder_id, place, state, user_id, device_id, epoch) values ($1,$2,$3,'device','held',$4,$5,1)`,
    [row.variation_id, T, folder.id, TAEO.id, crypto.randomUUID()])
  try {
    const r = await call(TAEO, 'POST', `${base}/request`, {})
    assert.equal(r.status, 409, JSON.stringify(r.body))
    assert.match(r.body.error, /PC/)
    assert.equal((await PK.forkRow(t.id, row.id)).status, 'working')
  } finally { await q('delete from pro_variation_seats where variation_id=$1', [row.variation_id]) }
  assert.equal((await call(TAEO, 'POST', `${base}/request`, {})).status, 200, '돌려놓은 뒤에는 요청됨')
  // F-PF-38: 한서윤 자신의 작업본 — 그 하위 방의 턴이 도는 동안 「병합」은 409, 프로젝트 폴더는 그대로
  const mine = await call(SEO, 'POST', `/threads/${t.id}/forks`, { title: '서윤 작업' })
  made.rooms.push(mine.body.conv)
  const row2 = await PK.forkRow(t.id, mine.body.id)
  await turn(SEO, t, { '메모.md': '서윤의 메모\n' }, { fork: row2 })
  const { runTurn } = await import('../lib/agent.js')
  const n0 = streams.length
  const p = runTurn({ user: me(SEO), session: { access_token: 'test' }, threadId: t.id, text: '메모 문서 고쳐 줘', fresh: true, conversation: { id: row2.conv, title: row2.title } })
  const h = await nth(n0 + 1)
  const mainBefore = await G.head(folder.repo_path, 'main')
  const busy = await call(SEO, 'POST', `/threads/${t.id}/forks/${row2.id}/merge`)
  assert.equal(busy.status, 409, JSON.stringify(busy.body))
  assert.match(busy.body.error, /AI가 이 작업본에서 일하는 중/)
  assert.equal(await G.head(folder.repo_path, 'main'), mainBefore, '프로젝트 폴더는 그대로')
  h.push('message', { type: 'token', content: '메모를 고쳤어요.' }); h.end()
  await p
  const m = await call(SEO, 'POST', `/threads/${t.id}/forks/${row2.id}/merge`)
  assert.equal(m.status, 200, JSON.stringify(m.body))
  assert.equal(m.body.status, 'merged', '턴이 끝난 뒤에는 병합됨')
})

test('F-PF-26 나간 사람의 작업본: 읽기만 · 「(나감)」 · 주인이 병합 · 나간 사람은 404', { skip: !db, ...LIMIT }, async () => {
  const { t, folder, row } = await scene('나간 사람 시험')
  const S = await import('../lib/folders/service.js')
  const PK = await import('../lib/projectForks.js')
  const PM = await import('../lib/projectMembers.js')
  await turn(TAEO, t, { '견적서.md': '나가기 전\n' }, { fork: row })
  assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/forks/${row.id}/request`, {})).status, 200)
  await PM.leave(me(TAEO), t.id)
  const l = await call(SEO, 'GET', `/threads/${t.id}/forks`)
  const f = l.body.forks.find((x) => x.id === row.id)
  assert.deepEqual([f.user.left, f.status], [true, 'requested'])
  assert.match((await msgs(t.id)).filter((m) => m.content.conv === row.conv).at(-1).content.text, /프로젝트에서 나갔어요/)
  assert.equal((await call(TAEO, 'GET', `/threads/${t.id}/forks`)).status, 404, '나간 사람은 열 수 없다')
  assert.equal((await PK.turnRule(me(SEO), t, row.conv)).closed, true, '하위 방은 읽기만')
  const m = await call(SEO, 'POST', `/threads/${t.id}/forks/${row.id}/merge`)
  assert.equal(m.status, 200, JSON.stringify(m.body))
  assert.equal(String(await S.readBlob(folder, 'main', '견적서.md')), '나가기 전\n')
})

test('F-PF-39 도구를 쓰지 않은 본 방의 턴은 방 저장소를 기다리지 않고 끝난다 · 파일 도구를 쓴 턴의 파일은 프로젝트 폴더로', { skip: !db, ...LIMIT }, async () => {
  const { t, folder } = await scene('저장소 기다림 시험')
  const { runTurn } = await import('../lib/agent.js')
  const { roomPrefix } = await import('../lib/roomStore.js')
  const G = await import('../lib/folders/git.js')
  const session = { access_token: 'test' }
  // 답만 한 턴: 에이전트의 올리기가 오지 않아도(roomSynced 는 45초까지 기다린다) 곧 끝난다
  const n0 = streams.length
  const t0 = Date.now()
  const p1 = runTurn({ user: me(SEO), session, threadId: t.id, text: '제안 방향을 한 줄로 말해 줘', fresh: true })
  const h1 = await nth(n0 + 1)
  h1.noUpload = true
  h1.push('message', { type: 'token', content: '고객의 일정 부담을 줄이는 쪽으로 가요.' }); h1.end()
  await p1
  assert.ok(Date.now() - t0 < 20_000, `답만 한 턴이 ${Date.now() - t0}ms — 방 저장소를 기다리지 않는다`)
  // 파일 도구를 쓴 턴: 그 턴이 방에 쓴 파일이 프로젝트 폴더(main)로 들어가고 방에 알린다
  const n1 = streams.length
  const p2 = runTurn({ user: me(SEO), session, threadId: t.id, text: '메모 문서 만들어 줘', fresh: true })
  const h2 = await nth(n1 + 1)
  const container = /(\/workspace\/\.bpmn\/[^\s'"]+\/folders\/[^\s'")]+)/.exec(h2.body.message)?.[1]
  assert.ok(container, '턴에 프로젝트 폴더의 작업 폴더를 알려 준다')
  h2.push('message', { type: 'tool_start', tool: 'write_file', input: { file_path: `${container}/memo-39.md` } })
  const { error } = await admin.storage.from('files').upload(`${roomPrefix(container)}/memo-39.md`, Buffer.from('# 메모\n일정 부담을 줄인다\n'), { upsert: true, contentType: 'application/octet-stream' })
  assert.equal(error, null)
  h2.push('message', { type: 'tool_end', tool: 'write_file', output: 'ok' })
  h2.push('message', { type: 'token', content: '메모를 만들었어요.' }); h2.end()
  await p2
  assert.ok((await G.lsTree(folder.repo_path, 'main')).some((f) => f.path === 'memo-39.md'), '프로젝트 폴더에 들어갔다')
  assert.ok((await msgs(t.id)).some((m) => m.kind === 'chip' && /프로젝트 지식에 넣었어요 · memo-39\.md/.test(m.content.text || '')), '방에 알린다')
})
