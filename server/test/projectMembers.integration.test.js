// 프로젝트를 여럿이(2026-12-04 녹화 — 「이 프로젝트는 나 혼자 소유하는게 아니라 여러 사람이 하는거지」 · 「이 자체가 하나의 단톡방이지」;
// lib/projectMembers.js, routes/projectMembers.js, spec openspec/specs/project-room 「프로젝트를 여럿이」). 지어낸 사람(한서윤 — 주인, 문태오 —
// 초대받는 팀장, 윤하람 — 다른 팀원)으로 로컬 Supabase 에 대고 돈다. deepagents 는 흉내 낸 스트림(agentTurn.integration.test.js 와 같은 방법).
//   PM-I-01 초대 → 홈 카드 → 수락 → 함께하는 사람의 말은 그 사람으로(user_uid) 방의 대화에서 돌고, 주인 화면에 보낸 사람과 함께 온다 → 나가면 못 연다
//   PM-I-02 권한: 남 · 팀원 아님 · 자기 자신 · 수락 전 · 거절(주인에게 알림) · 다시 답하기 · 채팅은 주인만 · 주인만 남을 뺀다 · 계획은 읽기만
//   PM-I-03 폴더: 수락이 준 editor 만 기록, 나가면 그것만 되돌린다(전에 viewer 였으면 viewer 로, 없었으면 지움, 전부터 editor 면 그대로)
//   PM-I-04 테이블이 없을 때(흉내): 참여자 없음 · 초대 503 not_ready · 수락했던 사람도 주인만의 방으로 — 화면의 HTTP 도
//   PM-I-05 말로 초대(라우터 도구 invite_to_project): 직접 적은 말만 · 여럿이 맞으면 후보 · 없으면 없다고 · 맞으면 초대 칩
// Run: node --test --test-concurrency=1 test/projectMembers.integration.test.js   (로컬 Supabase — sql/077)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const { q, pool } = await import('../lib/supa.js')
const { config } = await import('../config.js')
const db = await q('select 1 from pro_project_members limit 1').then(() => true).catch(() => false)
const T = config.tenantId
const stamp = crypto.randomBytes(3).toString('hex')

// ---- a scripted deepagents (as test/agentTurn.integration.test.js) ----
const realFetch = globalThis.fetch
const streams = []
let wake = []
const enc = new TextEncoder()
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.deepagentsUrl) || (config.contextRouterUrl && u.startsWith(config.contextRouterUrl))) {
    const body = opts.body ? JSON.parse(opts.body) : {}
    if (u.endsWith('/chat/stop')) return new Response('{}', { headers: { 'Content-Type': 'application/json' } })
    if (u.endsWith('/chat/stream')) {
      let ctl
      const h = { body, closed: false }
      const rs = new ReadableStream({ start(c) { ctl = c } })
      h.push = (event, data) => ctl.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
      h.end = () => { if (!h.closed) { h.closed = true; ctl.close() } }
      opts.signal?.addEventListener('abort', () => { if (!h.closed) { h.closed = true; ctl.error(Object.assign(new Error('aborted'), { name: 'AbortError' })) } })
      if (body.conversation_id) h.push('metadata', { conversation_id: body.conversation_id })
      streams.push(h)
      for (const w of wake.splice(0)) w()
      return new Response(rs, { headers: { 'Content-Type': 'text/event-stream' } })
    }
    // (the router's /route: not this test's — the project's own conversation)
    return new Response('{}', { status: 503 })
  }
  if (/\/servers$|\/bindings$/.test(u)) return new Response('[]', { headers: { 'Content-Type': 'application/json' } })
  return realFetch(url, opts)
}
const nth = async (n) => { while (streams.length < n) await new Promise((r) => wake.push(r)); return streams[n - 1] }

const made = { users: [], threads: [], folders: [] }
async function person(name, role, { team = true } = {}) {
  const id = crypto.randomUUID()
  const email = `pro-members-${role}-${stamp}@uengine.org`
  await q('insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,false)', [id, email, `${role}-${stamp}`, T])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  if (team) await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [T, id])
  made.users.push(id)
  return { id, email, name }
}
async function project(owner, title, conv = null) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title,conversation_id) values ($1,'project',$2,$3) returning *`, [owner.id, title, conv])
  made.threads.push(t.id)
  return t
}
let PM, PA, N, bus, SEO, TAEO, HARAM, OUT
async function setup() {
  if (PM) return
  PM = await import('../lib/projectMembers.js')
  PA = await import('../lib/projectAudience.js')
  N = await import('../lib/notify.js')
  bus = await import('../lib/bus.js')
  SEO = await person('한서윤', 'owner')
  TAEO = await person('문태오', 'lead')
  HARAM = await person('윤하람', 'haram')
  OUT = await person('바깥사람', 'out', { team: false })
}
const msgs = (tid) => q('select id, role, kind, content from pro_messages where thread_id=$1 order by created_at', [tid])
const stateOf = async (tid, uid) => (await q('select state from pro_project_members where thread_id=$1 and user_id=$2', [tid, uid]))[0]?.state || null
const events = async (uid, type) => (await bus.poll(uid, 0, 0)).filter((e) => e.type === type)

let base = null
const closers = []
async function call(u, method, p, body) {
  if (!base) {
    const express = (await import('express')).default
    const { projectMemberRoutes } = await import('../routes/projectMembers.js')
    const app = express()
    app.use(express.json())
    const auth = (req, res, next) => {
      const me = [SEO, TAEO, HARAM, OUT].find((x) => x.id === req.headers['x-test-user'])
      if (!me) return res.status(401).json({ error: 'unauthorized' })
      req.user = { id: me.id, email: me.email, name: me.name }; req.session = { access_token: 'test' }; next()
    }
    app.use('/api', projectMemberRoutes(auth))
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

after(async () => {
  globalThis.fetch = realFetch
  for (const c of closers) c()
  if (db) {
    for (const id of made.threads) await q('delete from notifications where url like $1', [`%${id}%`]).catch(() => {})
    if (made.threads.length) await q('delete from pro_threads where id = any($1)', [made.threads]).catch(() => {})
    for (const id of made.folders) {
      await q('delete from pro_folder_members where folder_id=$1', [id]).catch(() => {})
      await q('delete from pro_folders where id=$1', [id]).catch(() => {})
    }
    for (const id of made.users) {
      await q('delete from notifications where user_id=$1', [id]).catch(() => {})
      await q('delete from pro_team_members where user_id=$1', [id]).catch(() => {})
      await q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
      await q('delete from users where id=$1', [id]).catch(() => {})
    }
  }
  await pool.end()
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology().catch(() => {})
})

test('PM-I-01 초대 → 홈 카드 → 수락 → 함께하는 사람의 말은 그 사람으로, 방의 대화에서 — 주인에게 보낸 사람과 함께 → 나가면 못 연다', { skip: !db }, async () => {
  await setup()
  const conv = `pm-room-${stamp}`
  const t = await project(SEO, '가람컨설팅 제안', conv)
  // 초대: 문태오는 아직 이 방을 못 연다, 홈에 「수락」 · 「거절」 카드
  const inv = await call(SEO, 'POST', `/threads/${t.id}/members`, { userIds: [TAEO.id] })
  assert.equal(inv.status, 200)
  assert.deepEqual(inv.body.invited.map((p) => p.name), ['문태오'])
  assert.equal(await stateOf(t.id, TAEO.id), 'invited')
  assert.equal(await PM.projectFor(TAEO.id, t.id), null, '수락 전에는 열 수 없다')
  assert.equal((await call(TAEO, 'GET', `/threads/${t.id}/members`)).status, 404)
  const cards = await N.listFor({ id: TAEO.id, email: TAEO.email })
  const card = cards.find((n) => n.type === 'project_invite')
  assert.ok(card, '홈 카드')
  assert.equal(card.project.id, String(t.id))
  assert.equal(card.project.owner.name, '한서윤')
  assert.match(card.title, /한서윤 님이 프로젝트 「가람컨설팅 제안」에 초대했어요/)
  const m0 = await call(SEO, 'GET', `/threads/${t.id}/members`)
  assert.equal(m0.body.owner.name, '한서윤')
  assert.deepEqual(m0.body.members.map((m) => [m.name, m.state]), [['문태오', 'invited']])
  assert.deepEqual(m0.body.me, { mine: true, member: false })
  assert.equal(m0.body.ready, true)
  // 다시 초대해도 한 번(아직 수락 전)
  const again = await PM.invite({ id: SEO.id, email: SEO.email }, t.id, [TAEO.id])
  assert.deepEqual([again.invited.length, again.already.map((p) => p.state)], [0, ['invited']])

  // 수락: 그의 프로젝트 목록에 주인 이름과 함께, 방에 「문태오 님이 참여했어요」
  const r = await N.act({ id: TAEO.id, email: TAEO.email }, card.id, { choice: 'accept' })
  assert.equal(r.project.id, t.id)
  assert.equal(r.project.owner.name, '한서윤')
  assert.equal(await stateOf(t.id, TAEO.id), 'accepted')
  const room = await PM.projectFor(TAEO.id, t.id)
  assert.equal(room.member, true)
  const list = await PM.memberProjects(TAEO.id)
  assert.deepEqual(list.map((p) => [p.id, p.member, p.owner.name]), [[t.id, true, '한서윤']])
  assert.ok((await msgs(t.id)).some((m) => m.kind === 'divider' && m.content.text === '문태오 님이 참여했어요' && m.content.members?.event === 'joined'))
  assert.equal((await N.listFor({ id: TAEO.id, email: TAEO.email })).some((n) => n.type === 'project_invite'), false, '답한 카드는 사라진다')
  assert.equal(await PM.projectFor(TAEO.id, (await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','채팅') returning id`, [SEO.id]).then(([x]) => { made.threads.push(x.id); return x.id }))), null, '주인의 채팅은 열 수 없다')

  // 함께하는 사람의 말: 그 사람의 계정으로(user_uid), 방의 같은 대화(conversation_id)에서
  const { runTurn } = await import('../lib/agent.js')
  PA._forget()
  const n0 = streams.length
  const p = runTurn({ user: { id: TAEO.id, email: TAEO.email, name: '문태오' }, session: { access_token: 'test' }, threadId: t.id, text: '제안서 초안 문서 만들어 줘' })
  const h = await nth(n0 + 1)
  assert.equal(h.body.user_uid, TAEO.id, '그 사람으로 돈다')
  assert.equal(h.body.conversation_id, conv, '방의 대화에서')
  assert.match(h.body.message, /\[이 프로젝트의 사람들\] 주인: 한서윤/)
  assert.match(h.body.message, /함께하는 사람: 문태오/)
  h.push('message', { type: 'token', content: '초안을 만들었어요.' }); h.end()
  await p
  const rows = await msgs(t.id)
  const said = rows.find((m) => m.role === 'user' && m.content.text === '제안서 초안 문서 만들어 줘')
  assert.deepEqual(said.content.by, { id: TAEO.id, name: '문태오' }, '보낸 사람')
  const answer = rows.find((m) => m.role === 'agent' && m.kind === 'text' && m.content.text === '초안을 만들었어요.')
  assert.ok(answer)
  // 주인의 화면(그의 이벤트)에도 그 말과 답이 온다
  const seen = (await events(SEO.id, 'message')).map((e) => e.data.id)
  assert.ok(seen.includes(said.id), '주인에게 함께하는 사람의 말')
  assert.ok(seen.includes(answer.id), '주인에게 AI 답')
  // (함께하는 사람이 멈추기를 눌러도 남의 차례는 멈추지 않는다: 그 사람의 차례가 없으면 0)
  const { stopTurns } = await import('../lib/agent.js')
  assert.equal((await stopTurns({ user: { id: TAEO.id }, session: { access_token: 'test' }, threadId: t.id })).stopped, 0)

  // 나가기: 방에 한 줄, 목록에서 빠지고(그 사람에게 gone), 다시 못 연다
  const out = await call(TAEO, 'DELETE', `/threads/${t.id}/members/${TAEO.id}`)
  assert.equal(out.status, 200)
  assert.equal(await stateOf(t.id, TAEO.id), 'left')
  assert.equal(await PM.projectFor(TAEO.id, t.id), null)
  assert.deepEqual(await PM.memberProjects(TAEO.id), [])
  assert.ok((await msgs(t.id)).some((m) => m.kind === 'divider' && m.content.text === '문태오 님이 나갔어요'))
  assert.ok((await events(TAEO.id, 'project.members')).some((e) => e.data.threadId === String(t.id) && e.data.gone))
  // 나간 사람은 다시 초대할 수 있다
  const re = await PM.invite({ id: SEO.id, email: SEO.email }, t.id, [TAEO.id])
  assert.deepEqual(re.invited.map((x) => x.id), [TAEO.id])
})

test('PM-I-02 권한: 남 · 팀원 아님 · 자기 자신은 안 되고, 수락한 사람은 초대할 수 있다 · 거절은 주인에게 · 주인만 남을 뺀다', { skip: !db }, async () => {
  await setup()
  const t = await project(SEO, '권한 시험')
  const me = (p) => ({ id: p.id, email: p.email, name: p.name })
  assert.equal((await call(HARAM, 'POST', `/threads/${t.id}/members`, { userIds: [TAEO.id] })).status, 404, '이 프로젝트 사람이 아니면')
  assert.equal((await call(SEO, 'POST', `/threads/${t.id}/members`, { userIds: [OUT.id] })).status, 403, '팀원이 아니면')
  assert.equal((await call(SEO, 'POST', `/threads/${t.id}/members`, { userIds: [SEO.id] })).status, 400, '자기 자신만')
  assert.equal((await call(SEO, 'POST', `/threads/${crypto.randomUUID()}/members`, { userIds: [TAEO.id] })).status, 404)
  await PM.invite(me(SEO), t.id, [TAEO.id])
  assert.equal((await call(TAEO, 'POST', `/threads/${t.id}/members`, { userIds: [HARAM.id] })).status, 404, '수락 전에는 초대할 수 없다')
  await PM.answer(me(TAEO), t.id, 'accept')
  await assert.rejects(PM.answer(me(TAEO), t.id, 'accept'), (e) => e.status === 409, '다시 답하기')
  // 수락한 사람도 초대할 수 있다; 윤하람은 거절 — 주인에게 짧은 알림
  const byMember = await call(TAEO, 'POST', `/threads/${t.id}/members`, { userIds: [HARAM.id] })
  assert.equal(byMember.status, 200)
  assert.deepEqual(byMember.body.invited.map((p) => p.name), ['윤하람'])
  const no = await call(HARAM, 'POST', `/threads/${t.id}/members/answer`, { choice: 'decline' })
  assert.deepEqual(no.body, { declined: true })
  assert.equal(await stateOf(t.id, HARAM.id), 'declined')
  const [notice] = await q(`select title, type, url from notifications where user_id=$1 and type='project_member' and url=$2`, [SEO.id, `/projects/${t.id}`])
  assert.match(notice.title, /윤하람 님이 프로젝트 「권한 시험」 초대를 거절했어요/)
  assert.equal((await call(HARAM, 'POST', `/threads/${t.id}/members/answer`, { choice: 'accept' })).status, 409, '거절한 초대는 다시 수락할 수 없다(다시 초대받아야)')
  // 주인만 남을 뺀다; 주인은 나갈 수 없다
  await PM.invite(me(SEO), t.id, [HARAM.id])
  await PM.answer(me(HARAM), t.id, 'accept')
  assert.equal((await call(TAEO, 'DELETE', `/threads/${t.id}/members/${HARAM.id}`)).status, 403)
  assert.equal((await call(SEO, 'DELETE', `/threads/${t.id}/members/${SEO.id}`)).status, 400)
  assert.equal((await call(SEO, 'DELETE', `/threads/${t.id}/members/${HARAM.id}`)).status, 200)
  assert.equal(await stateOf(t.id, HARAM.id), 'left')
  assert.ok((await msgs(t.id)).some((m) => m.kind === 'divider' && m.content.text === '한서윤 님이 윤하람 님을 프로젝트에서 뺐어요'))
  // 함께하는 사람의 화면: 그는 함께하는 사람, 주인이 아니다
  const view = await call(TAEO, 'GET', `/threads/${t.id}/members`)
  assert.deepEqual(view.body.me, { mine: false, member: true })
  assert.deepEqual(view.body.members.map((m) => [m.name, m.state]), [['문태오', 'accepted']])
  // 계획: 함께하는 사람은 주인의 계획을 읽기만 한다, 남은 읽지도 못한다
  const PN = await import('../lib/projectNote.js')
  const read = await PN.getNote(TAEO.id, t.id)
  assert.equal(read.readOnly, true)
  assert.equal((await PN.getNote(SEO.id, t.id)).readOnly, undefined, '주인은 고친다')
  await assert.rejects(PN.editNote(TAEO.id, t.id, { note: { purpose: '함께하는 사람이 고친 목적' } }), (e) => e.status === 404, '함께하는 사람은 고치지 못한다')
  await assert.rejects(PN.getNote(HARAM.id, t.id), (e) => e.status === 404, '빠진 사람')
})

test('PM-I-03 폴더: 수락이 준 editor 만 기록하고, 나가면 그것만 되돌린다', { skip: !db }, async () => {
  await setup()
  const me = (p) => ({ id: p.id, email: p.email, name: p.name })
  const folder = async (role) => {
    const [f] = await q(`insert into pro_folders(tenant_id, slug, name, repo_path) values ($1,$2,$3,'/nonexistent') returning id`, [T, `pm-${crypto.randomBytes(3).toString('hex')}-${stamp}`, '가람 제안 폴더'])
    made.folders.push(f.id)
    if (role) await q(`insert into pro_folder_members(folder_id, principal_type, principal_id, role) values ($1,'user',$2,$3)`, [f.id, TAEO.id, role])
    const t = await project(SEO, `폴더 시험 ${role || '없음'}`)
    await q(`insert into pro_thread_folders(thread_id, user_id, folder_id, mode) values ($1,$2,$3,'project')`, [t.id, SEO.id, f.id])
    return { f: f.id, t: t.id }
  }
  const roleOf = async (f) => (await q(`select role from pro_folder_members where folder_id=$1 and principal_type='user' and principal_id=$2`, [f, TAEO.id]))[0]?.role || null
  for (const [before, during, grants] of [[null, 'editor', [{ before: null }]], ['viewer', 'editor', [{ before: 'viewer' }]], ['editor', 'editor', []]]) {
    const { f, t } = await folder(before)
    await PM.invite(me(SEO), t, [TAEO.id])
    await PM.answer(me(TAEO), t, 'accept')
    assert.equal(await roleOf(f), during, `수락 뒤 (${before})`)
    const [row] = await q('select folder_grants from pro_project_members where thread_id=$1 and user_id=$2', [t, TAEO.id])
    assert.deepEqual(row.folder_grants.map((g) => ({ before: g.before })), grants)
    await PM.leave(me(TAEO), t)
    assert.equal(await roleOf(f), before, `나간 뒤 (${before})`)
  }
  // 그새 주인이 owner 로 올렸으면 그대로 둔다
  const { f, t } = await folder(null)
  await PM.invite(me(SEO), t, [TAEO.id])
  await PM.answer(me(TAEO), t, 'accept')
  await q(`update pro_folder_members set role='owner' where folder_id=$1 and principal_id=$2`, [f, TAEO.id])
  await PM.remove(me(SEO), t, TAEO.id)
  assert.equal(await roleOf(f), 'owner')
})

test('PM-I-04 테이블이 없을 때(흉내): 참여자 없음 · 초대 503 not_ready · 수락했던 사람도 주인만의 방으로', { skip: !db }, async () => {
  await setup()
  const me = (p) => ({ id: p.id, email: p.email, name: p.name })
  const t = await project(SEO, '준비 전 시험')
  await PM.invite(me(SEO), t.id, [TAEO.id])
  await PM.answer(me(TAEO), t.id, 'accept')
  assert.equal((await PM.projectFor(TAEO.id, t.id))?.member, true)
  PA._missingSince(0)
  try {
    assert.equal(await PM.projectFor(TAEO.id, t.id), null, '참여자가 없는 것으로')
    assert.equal((await PM.projectFor(SEO.id, t.id))?.id, t.id, '주인은 그대로')
    const m = await call(SEO, 'GET', `/threads/${t.id}/members`)
    assert.equal(m.status, 200)
    assert.deepEqual([m.body.members, m.body.ready], [[], false])
    const inv = await call(SEO, 'POST', `/threads/${t.id}/members`, { userIds: [HARAM.id] })
    assert.equal(inv.status, 503)
    assert.equal(inv.body.code, 'not_ready')
    assert.match(inv.body.error, /준비 중/)
    assert.deepEqual(await PM.memberProjects(TAEO.id), [])
    PA.forgetAudience(t.id)
    const a = await PA.audienceOf(t.id)
    assert.deepEqual(a.members, [], '새 줄은 주인에게만')
  } finally { PA._forget() }
})

test('PM-I-05 말로 초대(invite_to_project): 직접 적은 말만 · 여럿이면 후보 · 없으면 없다고 · 맞으면 초대 칩', { skip: !db }, async () => {
  await setup()
  const t = await project(SEO, '말로 초대 시험')
  const user = { id: SEO.id, email: SEO.email, name: '한서윤' }
  const last = async () => (await msgs(t.id)).filter((m) => m.role === 'agent').at(-1)
  await PM.inviteByWords(user, { threadId: t.id, people: ['문태오'], own: false })
  assert.match((await last()).content.text, /직접 적어 주신 요청에서만/)
  assert.equal(await stateOf(t.id, TAEO.id), null, '직접 적은 말이 아니면 초대하지 않는다')
  await PM.inviteByWords(user, { threadId: t.id, people: ['없는사람'], own: true })
  assert.match((await last()).content.text, /'없는사람' 팀원을 찾지 못했어요/)
  // (같은 이름 일부가 둘: 「태오」 — 이 시험의 사람 둘로)
  const SEOTAEO = await person('서태오', 'seo')
  await PM.inviteByWords(user, { threadId: t.id, people: [`태오`], own: true })
  const amb = (await last()).content.text
  assert.match(amb, /여럿이에요/)
  assert.match(amb, /아직 아무도 초대하지 않았어요/)
  assert.equal(await stateOf(t.id, TAEO.id), null)
  assert.equal(await stateOf(t.id, SEOTAEO.id), null)
  await PM.inviteByWords(user, { threadId: t.id, people: ['문태오님'], own: true })
  const chip = await last()
  assert.equal(chip.kind, 'chip')
  assert.match(chip.content.text, /문태오 님께 초대를 보냈어요 · 수락하면 이 프로젝트에 함께해요/)
  assert.equal(await stateOf(t.id, TAEO.id), 'invited')
  // 다른 프로젝트를 이름으로
  const other = await project(SEO, '가람 교육 운영')
  await PM.inviteByWords(user, { threadId: t.id, people: ['윤하람'], project: '가람 교육 운영', own: true })
  assert.equal(await stateOf(other.id, HARAM.id), 'invited')
  assert.match((await last()).content.text, /\(프로젝트 「가람 교육 운영」\)/)
})
