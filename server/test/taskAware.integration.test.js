// 2026-12-01 녹화(휴대폰): NotebookLM 작업이 팟캐스트를 받는 단계에서 멈춰 사람을 기다리는데, 「왜 podcast 는 만들어놓고 안줘?」가 같은 방의
// 예전 대화(로컬 음성 합성 팟캐스트를 만든 대화)로 가서 그 대화 기준으로 답했다. 프로젝트 방의 작업 카드를 실제 DB 에서 읽어
//   - 라우터 후보: 작업이 일하는 대화(카드의 conv, 없으면 카드 바로 앞 메시지의 conv)를 「진행 중」으로, 받은 파일 · 마지막 움직임과 함께
//   - 에이전트 자료: 「이 방의 브라우저 작업」(멈춘 까닭 · 할 일 · 받은 파일 · 사람이 직접 받은 것)
// 실제 DB(로컬 Supabase), 모델 · 라우터 없음.   cd server && node --test test/taskAware.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_ID = `task-aware-test-${crypto.randomBytes(3).toString('hex')}`
process.env.PRO_CONTEXT_ROUTER_URL = ''
const { q, pool } = await import('../lib/supa.js')
const PT = await import('../lib/projectTopics.js')

const USER = crypto.randomUUID()
after(async () => {
  await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [USER]).catch(() => {})
  await q('delete from pro_threads where user_id=$1', [USER]).catch(() => {})
  await pool.end().catch(() => {})
})

const thread = async () => (await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','링크 슬라이드 팟캐스트') returning *`, [USER]))[0]
const msg = (threadId, role, kind, content, at) => q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,$2,$3,$4,$5) returning *`, [threadId, role, kind, content, at]).then((r) => r[0])
const ago = (min) => new Date(Date.now() - min * 60_000).toISOString()

test('TA-I-01 사람을 기다리는 작업: 카드에 conv 가 없어도 앞의 요청 대화로, 받은 파일 · 마지막 움직임 · 사람이 직접 받은 표시까지', async () => {
  const t = await thread()
  // the older sub-topic (a podcast made some other way, days ago)
  await msg(t.id, 'user', 'text', { conv: 'old-conv', text: 'https://medium.com/…' }, ago(9000))
  await msg(t.id, 'agent', 'doc', { conv: 'old-conv', text: '# 슬라이드와 팟캐스트를 만들었습니다' }, ago(8999))
  // the request the task was started for, then the task card (no conv of its own, as in production)
  await msg(t.id, 'user', 'text', { conv: 'task-conv', text: 'NotebookLM에서 내 계정으로 진행해 줘' }, ago(600))
  const card = await msg(t.id, 'agent', 'task', { title: 'NotebookLM 슬라이드·팟캐스트 만들기', state: 'needs_input', need: 'stuck', reason: '같은 화면에서 5번 해 봤지만 화면이 바뀌지 않아 멈췄어요',
    steps: [{ text: '슬라이드 자료 만들고 받기', done: false }, { text: '오디오 오버뷰 만들고 받기', done: false }] }, ago(599))
  await msg(t.id, 'agent', 'choice', { taskId: card.id, value: '승인' }, ago(500))
  await msg(t.id, 'agent', 'file', { taskId: card.id, name: 'OKF_v0.3_Knowledge_Architecture.pdf', type: 'application/pdf', fromTask: { title: 'NotebookLM 슬라이드·팟캐스트 만들기', by: 'agent' } }, ago(480))
  await msg(t.id, 'agent', 'file', { taskId: card.id, name: 'OKF v0.3 - Gemini Notebook.m4a', type: 'audio/mp4', fromTask: { title: 'NotebookLM 슬라이드·팟캐스트 만들기', by: 'person' } }, ago(2))
  // a later message of the old sub-topic must not become the task's conversation
  await msg(t.id, 'user', 'text', { conv: 'old-conv', text: '왜 podcast 는 만들어놓고 안줘?' }, ago(1))

  const rows = await PT.taskRows(t.id)
  assert.equal(rows.length, 1)
  assert.equal(rows[0].conv, 'task-conv')
  assert.deepEqual(rows[0].files.map((f) => [f.name, f.by]), [['OKF_v0.3_Knowledge_Architecture.pdf', 'agent'], ['OKF v0.3 - Gemini Notebook.m4a', 'person']])
  assert.ok(Date.now() - new Date(rows[0].last_at).getTime() < 3 * 60_000, 'its last sign of life is the file that came 2 minutes ago')

  const [c] = await PT.taskContexts(t.id)
  assert.equal(c.conversation_id, 'task-conv')
  assert.equal(c.active, true)
  assert.match(c.summary, /받은 파일: OKF_v0\.3_Knowledge_Architecture\.pdf, OKF v0\.3 - Gemini Notebook\.m4a/)

  const note = await PT.taskNoteFor(t.id)
  assert.match(note, /「NotebookLM 슬라이드·팟캐스트 만들기」 · 사람을 기다림: 같은 화면에서/)
  assert.match(note, /Gemini Notebook\.m4a \(audio\/mp4\) \d\d:\d\dZ — 사람이 작업 화면을 직접 제어하며 받음/)
})

test('TA-I-02 카드의 conv 가 먼저 · 오래전에 끝난 작업과 작업 없는 방은 아무것도 없다', async () => {
  const t = await thread()
  await msg(t.id, 'user', 'text', { conv: 'before', text: '…' }, ago(30))
  await msg(t.id, 'agent', 'task', { conv: 'tagged', title: '예약 작업', state: 'running' }, ago(29))
  const old = await thread()
  await msg(old.id, 'user', 'text', { conv: 'c1', text: '…' }, ago(5000))
  await msg(old.id, 'agent', 'task', { title: '오래된 작업', state: 'done' }, ago(4999))
  const [c] = await PT.taskContexts(t.id)
  assert.equal(c.conversation_id, 'tagged')
  assert.deepEqual(await PT.taskContexts(old.id), [])
  assert.equal(await PT.taskNoteFor(old.id), '')
  const none = await thread()
  assert.deepEqual(await PT.taskContexts(none.id), [])
})

test('TA-I-03 작업의 주제: 카드에 적힌 것 > 이어 하기 메시지의 것 > 앞 메시지의 것, 후속 카드의 {id, title} 모양은 id (검토 #179-1 · 2)', async () => {
  const t = await thread()
  // a follow-up card ahead of the task, its conv an object (lib/followups.js)
  await msg(t.id, 'agent', 'followup', { conv: { id: 'fu-conv', title: '후속' }, text: '…' }, ago(60))
  const a = await msg(t.id, 'agent', 'task', { title: '앞 메시지의 주제', state: 'needs_input' }, ago(59))
  // a card whose handback went to its own conversation, while a message of another sub-topic came in between (tagged ahead of its turn)
  await msg(t.id, 'user', 'text', { conv: 'other-conv', text: '다른 얘기' }, ago(50))
  const b = await msg(t.id, 'agent', 'task', { title: '이어 하기의 주제', state: 'running' }, ago(49))
  await msg(t.id, 'user', 'text', { conv: 'task-conv-b', text: '브라우저 작업이 끝났어요.', handback: { taskId: b.id } }, ago(40))
  // a card made since this change: its own conv wins
  const c = await msg(t.id, 'agent', 'task', { title: '카드의 주제', state: 'queued', conv: 'card-conv' }, ago(30))
  const rows = await PT.taskRows(t.id)
  const conv = Object.fromEntries(rows.map((r) => [r.id, r.conv]))
  assert.equal(conv[a.id], 'fu-conv')
  assert.equal(conv[b.id], 'task-conv-b')
  assert.equal(conv[c.id], 'card-conv')
  // the agent's note does not need them (and does not read them)
  const bare = await PT.taskRows(t.id, { conv: false })
  assert.ok(bare.every((r) => r.conv === null))
  assert.equal(bare.length, 3)
})
