// 프로젝트 · 대화 지우기(휴지통) — 실제 DB(로컬 Supabase) · 실제 Express 라우트(로그인만 헤더 대역), 모델 없음. 스펙 openspec/specs/project-thread-delete,
// 서버 lib/roomTrash.js · routes/roomTrash.js. 2026-12-05 사용자: 「프로젝트나 채팅 쓰레드를 삭제할 방법?」. 사람 · 회사는 지어낸 것이다.
//   RT-I-01 프로젝트 지우기: 프로젝트 목록(kind=project)과 「옮길 프로젝트」에서 빠지고 휴지통 목록에 보임, 메시지는 그대로, 같은 것을 또 누르면 already
//   RT-I-02 프로젝트 되돌리기: 목록으로 돌아오고 메시지 · 제목 그대로, 휴지통에서 빠짐
//   RT-I-03 막는 것: 답을 쓰는 중 409 busy · 예약 작업이 결과를 쓰는 프로젝트 409 scheduled(멈춘 예약 작업은 막지 않음) · 남의 프로젝트 404
//   RT-I-04 대화 지우기: 그 대화의 메시지(파일 카드 포함)만 채팅에서 빠지고 다른 대화 · 대화 목록은 그대로, 휴지통 목록에 메시지 수와 함께
//   RT-I-05 대화 되돌리기: 메시지가 채팅으로, 화면 규칙(convOf)으로 다시 그 대화에 묶임(다른 대화를 끌고 가지 않음), 대화 목록에 다시 보임
//   RT-I-06 대화 막는 것: 예약 작업 대화 409 standing · 이 대화에서 답을 쓰는 중 409 busy · 남의 대화 404
//   RT-I-07 영구 삭제: 휴지통에 있는 것만(아니면 404) · 프로젝트는 방 · 메시지 · 주제 행까지, 대화는 행 · 메시지까지 사라지고 되돌리기 404
//   RT-I-08 라우트: POST …/trash · …/restore · DELETE · GET /trash 가 같은 답(남의 것 404)
//   RT-I-10 검색(GET /api/search)은 휴지통에 있는 프로젝트 · 대화의 메시지를 찾지 않고, 되돌리면 다시 찾음
//   RT-I-09 채팅에서 옮겨 온 대화가 있는 프로젝트: 지워도(휴지통) 그 대화는 프로젝트와 함께 숨고, 영구 삭제하면 먼저 채팅으로 돌아옴(스펙 thread-to-project) —
//           프로젝트에서 이어 나눈 메시지도 함께, 「채팅에서 옮겨 온 대화예요」 칩은 지움, 대화 목록에 다시 보임
// Run: node --test --test-concurrency=1 test/roomTrash.integration.test.js  (needs the local Supabase)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const ROOT = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-room-trash-'))
const TENANT = `room-trash-test-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_FOLDERS_ROOT = path.join(ROOT, 'folders')
process.env.PRO_ONTOLOGY_BOLT_URL = ''
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_MEMENTO_URL = 'http://127.0.0.1:9'
process.env.PRO_JUDGE_URL = ''
process.env.PRO_DEEPAGENTS_URL = 'https://deepagents.fake.example'
process.env.PRO_LLM_BASE_URL = 'https://llm.fake.example/v1'
process.env.PRO_LLM_API_KEY = 'test'
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_LLM_MODEL = 'fake'

const { q, pool } = await import('../lib/supa.js')
const RT = await import('../lib/roomTrash.js')
const CM = await import('../lib/conversationMove.js')
const { searchMessages } = await import('../lib/search.js')
const turns = await import('../lib/turns.js')
const { mainThread } = await import('../lib/store.js')
const PAGE = await import('../../src/convOf.js')

const users = [], closers = []
after(async () => {
  for (const c of closers) c()
  for (const u of users) {
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
    await q('delete from pro_schedules where user_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_threads where user_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_profile where user_id=$1', [u.id]).catch(() => {})
    await q('delete from users where id=$1', [u.id]).catch(() => {})
  }
  await q('delete from context_threads where tenant_id=$1', [TENANT]).catch(() => {})
  await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  await pool.end()
  await fs.rm(ROOT, { recursive: true, force: true })
})

async function person(name) {
  const id = crypto.randomUUID()
  const u = { id, email: `rt-${id.slice(0, 8)}@lite.example`, name }
  users.push(u)
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)`, [id, u.email, `pgpt-${id.slice(0, 6)}`, TENANT])
  await q(`insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing`, [id, name, u.email])
  return u
}
let base = null
async function call(u, method, p, body) {
  if (!base) {
    const express = (await import('express')).default
    const { roomTrashRoutes } = await import('../routes/roomTrash.js')
    const app = express()
    app.use(express.json())
    const auth = (req, res, next) => {
      const me = users.find((x) => x.id === req.headers['x-test-user'])
      if (!me) return res.status(401).json({ error: 'unauthorized' })
      req.user = { id: me.id, email: me.email, name: me.name }; req.session = { access_token: 'test' }; next()
    }
    app.use('/api', roomTrashRoutes(auth))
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
const msgs = (tid) => q('select id, role, kind, content, created_at from pro_messages where thread_id=$1 order by created_at', [tid])
const rowOf = async (key, conv) => (await q('select * from context_threads where tenant_id=$1 and user_id=$2 and conversation_id=$3', [TENANT, String(key), conv]))[0] || null
const projectsOf = async (u) => (await q(`select id from pro_threads where user_id=$1 and kind='project'`, [u.id])).map((r) => r.id)
const T0 = Date.now() - 3600_000
const ts = (s) => new Date(T0 + s * 1000).toISOString()
const rid = (p) => `${p}-${crypto.randomBytes(4).toString('hex')}`

// 정하윤's chat: conversations A · B · C (interleaved), a scheduled task's (S); two projects of hers; 김서연 with a conversation and a project
let cast = null
async function setup() {
  if (cast) return cast
  const { ensureTenantRow } = await import('../lib/tenant.js')
  await ensureTenantRow(TENANT).catch(() => {})
  const me = await person('정하윤'), sy = await person('김서연')
  const chat = await mainThread(me.id)
  const conv = { A: rid('conv-a'), B: rid('conv-b'), C: rid('conv-c'), S: rid('sched'), Y: rid('conv-y') }
  const titles = { A: '가나정밀 교육 요청 조사', B: '주간 회의록 정리', C: '견적 비교' }
  const ins = async (tid, role, kind, content, s) => (await q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,$2,$3,$4,$5) returning *`, [tid, role, kind, content, ts(s)]))[0]
  const ctx = (k, action = 'continue') => ({ conversationId: conv[k], action, title: titles[k] })
  const m = {}
  m.a1 = await ins(chat.id, 'user', 'text', { text: '받은 메일의 교육 요청을 조사해 줘' }, 10)
  m.a2 = await ins(chat.id, 'agent', 'doc', { text: '# 데이터 분석 실무 교육안\n\n3일 과정으로 정리했어요.', context: ctx('A', 'new') }, 11)
  m.a3 = await ins(chat.id, 'agent', 'file', { name: '교육안.md', url: 'http://127.0.0.1:9/x/교육안.md' }, 12)
  m.b1 = await ins(chat.id, 'user', 'text', { text: '이번 주 회의록 정리해 줘' }, 20)
  m.b2 = await ins(chat.id, 'agent', 'text', { text: '회의록을 정리했어요. 결정 3건, 할 일 5건이에요.', context: ctx('B', 'new') }, 21)
  m.s1 = await ins(chat.id, 'agent', 'text', { text: '주간 시장 동향 예약 실행 결과예요.', context: { conversationId: conv.S, action: 'aside', kind: 'schedule', title: '주간 시장 동향' } }, 25)
  m.a4 = await ins(chat.id, 'user', 'text', { text: '교육안 2일차를 더 자세히' }, 30)
  m.a5 = await ins(chat.id, 'agent', 'text', { text: '2일차 실습을 세 단계로 나눴어요.', context: ctx('A') }, 31)
  m.c1 = await ins(chat.id, 'user', 'text', { text: '견적 세 곳 비교해 줘' }, 40)
  m.c2 = await ins(chat.id, 'agent', 'text', { text: '세 곳의 견적을 표로 비교했어요.', context: ctx('C', 'new') }, 41)
  await q('update pro_threads set conversation_id=$2 where id=$1', [chat.id, conv.C])
  for (const k of ['A', 'B', 'C']) {
    await q(`insert into context_threads(tenant_id,user_id,conversation_id,title,summary,gist,kind,turns,updated_at) values ($1,$2,$3,$4,$5,'','conversation',2,now())`,
      [TENANT, me.id, conv[k], titles[k], `최근 요청: ${titles[k]}\n최근 답: …`])
  }
  await q(`insert into context_threads(tenant_id,user_id,conversation_id,title,summary,gist,kind,turns,updated_at) values ($1,$2,$3,'주간 시장 동향','','','schedule',3,now())`, [TENANT, me.id, conv.S])
  const proj = async (who, title) => (await q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning *`, [who.id, title]))[0]
  const P1 = await proj(me, '가나정밀 1차 교육'), P2 = await proj(me, '견적 모음'), P3 = await proj(me, '월간 보고'), PY = await proj(sy, '김서연의 프로젝트')
  m.p1 = await ins(P1.id, 'user', 'text', { text: '교육 일정 잡아 줘' }, 50)
  m.p2 = await ins(P1.id, 'agent', 'text', { text: '3월 첫 주로 잡았어요.' }, 51)
  // 김서연's own chat and conversation
  const ychat = await mainThread(sy.id)
  await ins(ychat.id, 'agent', 'text', { text: '김서연의 대화', context: { conversationId: conv.Y, action: 'new', title: '김서연 대화' } }, 60)
  await q(`insert into context_threads(tenant_id,user_id,conversation_id,title,summary,gist,kind,turns,updated_at) values ($1,$2,$3,'김서연 대화','','','conversation',1,now())`, [TENANT, sy.id, conv.Y])
  cast = { me, sy, chat, conv, m, P1, P2, P3, PY }
  return cast
}

test('RT-I-01 프로젝트를 지우면 목록에서 빠지고 휴지통에 보임', async () => {
  const { me, P1 } = await setup()
  assert.ok((await projectsOf(me)).includes(P1.id))
  const r = await RT.trashProject(me, P1.id)
  assert.equal(r.trashed, true)
  assert.equal(r.project.title, '가나정밀 1차 교육')
  assert.ok(!(await projectsOf(me)).includes(P1.id), 'not in the project list')
  // its messages stay with it (nothing is lost on the first press)
  assert.equal((await msgs(P1.id)).length, 2)
  const { items } = await RT.list(me)
  const it = items.find((x) => x.type === 'project' && x.id === P1.id)
  assert.ok(it, 'in the trash list')
  assert.equal(it.title, '가나정밀 1차 교육')
  assert.ok(Date.now() - new Date(it.at).getTime() < 60_000)
  // a second press: already
  const again = await RT.trashProject(me, P1.id)
  assert.equal(again.already, true)
})

test('RT-I-02 프로젝트 되돌리기', async () => {
  const { me, P1 } = await setup()
  const r = await RT.restoreProject(me, P1.id)
  assert.equal(r.restored, true)
  assert.equal(r.project.kind, 'project')
  assert.equal(r.project.title, '가나정밀 1차 교육')
  assert.ok((await projectsOf(me)).includes(P1.id))
  assert.deepEqual((await msgs(P1.id)).map((x) => x.content.text), ['교육 일정 잡아 줘', '3월 첫 주로 잡았어요.'])
  assert.ok(!(await RT.list(me)).items.some((x) => x.id === P1.id), 'out of the trash')
  assert.equal((await RT.restoreProject(me, P1.id)).already, true)
})

test('RT-I-03 프로젝트를 지우지 못하는 때', async () => {
  const { me, sy, P2, P3, PY } = await setup()
  // an answer being written there
  const t = turns.enqueue({ userId: me.id, threadId: P2.id })
  try {
    await assert.rejects(RT.trashProject(me, P2.id), (e) => e.status === 409 && e.code === 'busy')
  } finally { t.finish() }
  // a scheduled task whose runs go there
  const [s] = await q(`insert into pro_schedules(user_id,name,cron,prompt,thread_id) values ($1,'월간 보고 정리','0 9 1 * *','보고 정리',$2) returning id`, [me.id, P3.id])
  await assert.rejects(RT.trashProject(me, P3.id), (e) => e.status === 409 && e.code === 'scheduled' && /월간 보고 정리/.test(e.message))
  // paused: no longer writes there
  await q('update pro_schedules set paused=true where id=$1', [s.id])
  assert.equal((await RT.trashProject(me, P3.id)).trashed, true)
  await RT.restoreProject(me, P3.id)
  // someone else's project
  await assert.rejects(RT.trashProject(me, PY.id), (e) => e.status === 404)
  assert.ok((await projectsOf(sy)).includes(PY.id))
  await assert.rejects(RT.trashProject(me, 'not-a-uuid'), (e) => e.status === 404)
})

test('RT-I-04 대화를 지우면 그 대화의 메시지만 채팅에서 빠짐', async () => {
  const { me, chat, conv, m } = await setup()
  const r = await RT.trashConversation(me, conv.A)
  assert.equal(r.trashed, true)
  assert.equal(r.conversation.title, '가나정밀 교육 요청 조사')
  // A's five lines (its question, the doc, the file card, the follow-up and its answer) — no other conversation's
  assert.deepEqual(new Set(r.ids), new Set([m.a1.id, m.a2.id, m.a3.id, m.a4.id, m.a5.id]))
  const left = await msgs(chat.id)
  assert.deepEqual(left.map((x) => x.id), [m.b1.id, m.b2.id, m.s1.id, m.c1.id, m.c2.id])
  // the screen's own filing of what is left: B and C as they were
  const of = PAGE.convOf(left)
  assert.equal(of[m.b2.id], conv.B)
  assert.equal(of[m.c2.id], conv.C)
  // the chat's list (the person's own key) has no A; the trash key has it
  assert.equal(await rowOf(me.id, conv.A), null)
  assert.ok(await rowOf(RT.trashKey(me.id), conv.A))
  assert.ok(await rowOf(me.id, conv.B))
  const it = (await RT.list(me)).items.find((x) => x.type === 'conversation' && x.id === conv.A)
  assert.equal(it.count, 5)
  assert.equal((await RT.trashConversation(me, conv.A)).already, true)
})

test('RT-I-05 대화 되돌리기', async () => {
  const { me, chat, conv, m } = await setup()
  const r = await RT.restoreConversation(me, conv.A)
  assert.equal(r.restored, true)
  assert.equal(r.count, 5)
  const all = await msgs(chat.id)
  assert.equal(all.length, 10)
  assert.ok(all.every((x) => !x.content.trashed))
  // filed again under A by the screen's rules — and A takes none of B's or C's lines with it
  const of = PAGE.convOf(all)
  for (const k of ['a1', 'a2', 'a3', 'a4', 'a5']) assert.equal(of[m[k].id], conv.A, k)
  assert.equal(of[m.b2.id], conv.B)
  assert.equal(of[m.c1.id], conv.C)
  assert.ok(await rowOf(me.id, conv.A))
  assert.equal(await rowOf(RT.trashKey(me.id), conv.A), null)
  await assert.rejects(RT.restoreConversation(me, conv.A), (e) => e.status === 404)
})

test('RT-I-06 대화를 지우지 못하는 때', async () => {
  const { me, sy, chat, conv } = await setup()
  await assert.rejects(RT.trashConversation(me, conv.S), (e) => e.status === 409 && e.code === 'standing')
  const t = turns.enqueue({ userId: me.id, threadId: chat.id, conv: conv.B })
  try {
    await assert.rejects(RT.trashConversation(me, conv.B), (e) => e.status === 409 && e.code === 'busy')
  } finally { t.finish() }
  // 김서연's conversation is not in 정하윤's chat
  await assert.rejects(RT.trashConversation(me, conv.Y), (e) => e.status === 404)
  assert.ok(await rowOf(sy.id, conv.Y))
  await assert.rejects(RT.trashConversation(me, 'sched-old-x'), (e) => e.status === 404)
})

test('RT-I-07 영구 삭제는 휴지통에 있는 것만', async () => {
  const { me, conv, P2 } = await setup()
  // not in the trash: refused
  await assert.rejects(RT.purgeProject(me, P2.id), (e) => e.status === 404)
  await assert.rejects(RT.purgeConversation(me, conv.C), (e) => e.status === 404)
  // a project: its room and messages, its sub-topics' rows
  await q(`insert into context_threads(tenant_id,user_id,conversation_id,title,summary,gist,kind,turns,updated_at) values ($1,$2,'topic-x','주제','','','conversation',1,now())`, [TENANT, `${me.id}/project/${P2.id}`])
  await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','text','{"text":"견적 세 건"}')`, [P2.id])
  await RT.trashProject(me, P2.id)
  const p = await RT.purgeProject(me, P2.id)
  assert.equal(p.purged, true)
  assert.equal((await q('select 1 from pro_threads where id=$1', [P2.id])).length, 0)
  assert.equal((await msgs(P2.id)).length, 0)
  assert.equal(await rowOf(`${me.id}/project/${P2.id}`, 'topic-x'), null)
  assert.ok(!(await RT.list(me)).items.some((x) => x.id === P2.id))
  await assert.rejects(RT.restoreProject(me, P2.id), (e) => e.status === 404)
  // a conversation: its row and the messages that went with it
  const t = await RT.trashConversation(me, conv.C)
  assert.equal(t.count, 2)
  const room = await RT.trashRoom(me.id)
  assert.equal((await q(`select 1 from pro_messages where thread_id=$1 and content->'trashed'->>'conv'=$2`, [room.id, conv.C])).length, 2)
  const c = await RT.purgeConversation(me, conv.C)
  assert.equal(c.messages, 2)
  assert.equal((await q(`select 1 from pro_messages where thread_id=$1 and content->'trashed'->>'conv'=$2`, [room.id, conv.C])).length, 0)
  assert.equal(await rowOf(RT.trashKey(me.id), conv.C), null)
  await assert.rejects(RT.restoreConversation(me, conv.C), (e) => e.status === 404)
})

test('RT-I-08 라우트', async () => {
  const { me, sy, conv, P1, PY } = await setup()
  assert.equal((await call(me, 'POST', `/threads/${P1.id}/trash`)).body.trashed, true)
  const l = await call(me, 'GET', '/trash')
  assert.equal(l.status, 200)
  assert.ok(l.body.items.some((x) => x.id === P1.id))
  // 김서연 sees nothing of it, and cannot touch it
  assert.ok(!(await call(sy, 'GET', '/trash')).body.items.some((x) => x.id === P1.id))
  assert.equal((await call(sy, 'POST', `/threads/${P1.id}/restore`)).status, 404)
  assert.equal((await call(sy, 'DELETE', `/threads/${P1.id}`)).status, 404)
  assert.equal((await call(me, 'POST', `/threads/${PY.id}/trash`)).status, 404)
  assert.equal((await call(me, 'POST', `/threads/${P1.id}/restore`)).body.restored, true)
  // a conversation
  const t = await call(me, 'POST', `/conversations/${encodeURIComponent(conv.B)}/trash`)
  assert.equal(t.status, 200)
  assert.equal(t.body.count, 2)
  const s = await call(me, 'POST', `/conversations/${encodeURIComponent(conv.S)}/trash`)
  assert.equal(s.status, 409)
  assert.equal(s.body.code, 'standing')
  assert.equal((await call(me, 'DELETE', `/conversations/${encodeURIComponent(conv.A)}`)).status, 404)
  assert.equal((await call(me, 'POST', `/conversations/${encodeURIComponent(conv.B)}/restore`)).body.restored, true)
  assert.equal((await call(sy, 'POST', `/conversations/${encodeURIComponent(conv.B)}/trash`)).status, 404)
})

test('RT-I-09 옮겨 온 대화는 프로젝트를 영구 삭제하기 전에 채팅으로 돌아옴', async () => {
  const { me, chat } = await setup()
  const D = rid('conv-d')
  const ins = async (tid, role, kind, content) => (await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,$2,$3,$4) returning *`, [tid, role, kind, content]))[0]
  const d1 = await ins(chat.id, 'user', 'text', { text: '거래처 미팅 메모 정리해 줘' })
  const d2 = await ins(chat.id, 'agent', 'text', { text: '미팅 메모를 정리했어요. 다음 단계는 견적서 송부예요.', context: { conversationId: D, action: 'new', title: '거래처 미팅 메모' } })
  await q(`insert into context_threads(tenant_id,user_id,conversation_id,title,summary,gist,kind,turns,updated_at) values ($1,$2,$3,'거래처 미팅 메모','','','conversation',1,now())`, [TENANT, me.id, D])
  const [PM] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','거래처 후속') returning *`, [me.id])
  const mv = await CM.move(me, D, { project: PM.id })
  assert.equal(mv.moved, 2)
  // a line said in the project since, in that sub-topic
  const d3 = await ins(PM.id, 'agent', 'text', { text: '견적서 초안을 만들었어요.', conv: D })
  assert.equal(await rowOf(me.id, D), null)
  // to the trash: hidden with the project (the chat does not get it back)
  await RT.trashProject(me, PM.id)
  assert.equal(await rowOf(me.id, D), null)
  assert.ok(!(await msgs(chat.id)).some((x) => x.id === d1.id))
  // deleted for good: it comes back to the chat first, with the line said in the project; the chip about the move is gone with the project
  const r = await RT.purgeProject(me, PM.id)
  assert.deepEqual(r.returned, [{ conv: D, count: 3 }])
  const all = await msgs(chat.id)
  const of = PAGE.convOf(all)
  for (const m of [d1, d2, d3]) assert.equal(of[m.id], D, m.content.text)
  assert.ok(all.every((x) => !x.content.moved))
  assert.ok(await rowOf(me.id, D))
  assert.equal(await rowOf(`${me.id}/project/${PM.id}`, D), null)
  assert.equal((await q('select 1 from pro_threads where id=$1', [PM.id])).length, 0)
})

test('RT-I-10 검색은 휴지통에 있는 것을 찾지 않음', async () => {
  const { me, conv, P1 } = await setup()
  const found = async (w) => (await searchMessages(me.id, w)).map((r) => r.text)
  assert.ok((await found('3월 첫 주')).length, 'the project line is found first')
  assert.ok((await found('세 단계로 나눴어요')).length, 'the conversation line is found first')
  await RT.trashProject(me, P1.id)
  await RT.trashConversation(me, conv.A)
  assert.deepEqual(await found('3월 첫 주'), [])
  assert.deepEqual(await found('세 단계로 나눴어요'), [])
  await RT.restoreProject(me, P1.id)
  await RT.restoreConversation(me, conv.A)
  assert.ok((await found('3월 첫 주')).length)
  assert.ok((await found('세 단계로 나눴어요')).length)
})
