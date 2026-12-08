// 이 대화방의 파일 읽기(chat_file_read) — 실제 DB · 로컬 Storage. 2026-12-07 운영 기록: 앞 턴의 첨부(공문 PDF · 단가표 그림)를 다시 보낸 요청이 다른
// 대화(새 주제)로 가자 에이전트가 「지정된 업로드 경로에서 파일 내용이 열리지 않습니다」. 회사 · 사람 이름은 가상.
//   CR-I-01 앞 턴에 올린 파일을, 같은 방의 다른 대화(그 방의 메시지가 달린 주제 대화)에서 부른 도구가 이름 · card 로 읽는다 — Storage 의 사본을 키로
//   CR-I-02 그림은 그 바이트가 모델에 간다(모델은 대역), 없는 이름은 found: false
//   CR-I-03 다른 사람의 대화 id 로 부르면 읽지 않는다
//   CR-I-04 도구 목록(tools/list)에 chat_file_read
// Run: node --test --test-timeout=180000 test/chatFileRead.integration.test.js  (needs the local Supabase)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_ID = 'localhost'
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_DEEPAGENTS_URL = 'http://127.0.0.1:9'
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_MEMENTO_URL = 'http://127.0.0.1:9'
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'

const { q, pool, admin } = await import('../lib/supa.js')
const db = await q('select 1 from pro_threads limit 1').then(() => true).catch(() => false)
const CR = await import('../lib/chatFileRead.js')
const MCP = await import('../mcp/folders.js')

const users = []
after(async () => {
  for (const u of users) {
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
    await q('delete from pro_threads where user_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_profile where user_id=$1', [u.id]).catch(() => {})
    await q('delete from users where id=$1', [u.id]).catch(() => {})
    const objs = (await q(`select name from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`pgpt-pro/${u.id}/`]).catch(() => [])).map((r) => r.name)
    if (objs.length) await admin.storage.from('files').remove(objs).catch(() => {})
  }
  await pool.end()
})

async function person(name) {
  const id = crypto.randomUUID()
  const u = { id, email: `cr-${id.slice(0, 8)}@example.test` }
  users.push(u)
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,'localhost')`, [id, u.email, name])
  await q(`insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing`, [id, name, u.email])
  return u
}
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)])

test('CR-I-01 · 02 · 03 앞 턴의 첨부를 같은 방의 다른 대화에서 읽는다', { skip: !db && 'local Supabase not running' }, async () => {
  const { saveAttachment } = await import('../lib/attachments.js')
  const { addMessage } = await import('../lib/store.js')
  const me = await person('검토자')
  const first = `cr-conv-${crypto.randomUUID().slice(0, 8)}`, topic = `cr-topic-${crypto.randomUUID().slice(0, 8)}`
  const [t] = await q(`insert into pro_threads (user_id, kind, title, conversation_id) values ($1,'chat','단가 조정',$2) returning id`, [me.id, first])
  // the first turn: the person's text and the two file cards, as handleTurn leaves them (that turn then failed)
  const memo = await saveAttachment(me, '단가 메모.txt', 'text/plain', Buffer.from('IT 컨설턴트 특급 일 단가 000,000원\n'))
  const pic = await saveAttachment(me, 'image.png', 'image/png', PNG)
  await addMessage(me.id, t.id, 'user', 'text', { text: '이 공문을 첨부한 단가로 맞춰', conv: first, files: [memo, pic] })
  const memoCard = await addMessage(me.id, t.id, 'user', 'file', { name: memo.name, url: memo.url, path: memo.path, attached: true })
  await addMessage(me.id, t.id, 'user', 'file', { name: pic.name, url: pic.url, path: pic.path, attached: true })
  // the retried request went to another topic of the same room: a message of the room tagged with that conversation
  await addMessage(me.id, t.id, 'user', 'text', { text: '다시 해 줘', conv: topic })

  const looked = []
  const deps = { look: async (buf, type) => { looked.push({ type, n: buf.length }); return '| 등급 | 일 단가 |\n|---|---|\n| 특급 | 000,000 |' } }
  const r = await CR.readChatFile(me, { name: '단가 메모.txt' }, { conv: topic }, deps)
  // (a .txt is one of the readable documents — google.js fileKind, as drive_read — so its text comes back through the document reader)
  assert.equal(r.kind, 'document')
  assert.match(r.text, /IT 컨설턴트 특급/)
  const byCard = await CR.readChatFile(me, { name: String(memoCard.id) }, { conv: topic }, deps)
  assert.equal(byCard.name, '단가 메모.txt')
  const img = await CR.readChatFile(me, { name: 'image.png' }, { conv: topic }, deps)
  assert.equal(img.kind, 'image')
  assert.deepEqual(looked, [{ type: 'image/png', n: PNG.length }])
  const none = await CR.readChatFile(me, { name: '없는 파일.pdf' }, { conv: topic }, deps)
  assert.equal(none.found, false)

  // CR-I-03 someone else calling with this conversation's id
  const other = await person('다른 사람')
  await assert.rejects(CR.readChatFile(other, { name: 'image.png' }, { conv: first }, deps), (e) => e.code === 'folder_no_chat')
})

test('CR-I-04 도구 목록에 chat_file_read', async () => {
  const express = (await import('express')).default
  const app = express()
  app.use(express.json())
  MCP.mountFolders(app)
  const srv = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
  const res = await fetch(`http://127.0.0.1:${srv.address().port}/mcp/folders`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }) })
  const tools = (await res.json()).result?.tools || []
  srv.close()
  const t = tools.find((x) => x.name === 'chat_file_read')
  assert.ok(t, tools.map((x) => x.name).join(','))
  assert.deepEqual(t.inputSchema.required, ['name'])
})
