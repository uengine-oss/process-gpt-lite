// 채팅에 붙인 녹음 → 에이전트가 받는 메시지(lib/agent.js delegate). 2026-12-03 운영(M-1203-05): 통화 녹음을 받아써 달라는 요청에 에이전트가
// 샌드박스에 음성 모델을 내려받다 프로세스가 죽고 다시 돌기를 20분, 메모는 영어였다. 실제 DB(로컬 Supabase) · 실제 턴(runTurn) · 실제 첨부 올리기
// (saveAttachment), deepagents · 모델은 가짜 fetch. 사람 · 회사 이름은 지어낸 것이다.
//   TA-I-01 이름도 종류도 말하지 않은 녹음(application/octet-stream)을 올리면 파일 내용으로 audio/mp4 가 되고, 에이전트 메시지에 「녹음 · 영상 첨부」 줄 —
//           transcribe_audio 와 그 첨부의 file 값, 샌드박스에 모델을 설치하지 말라는 말
//   TA-I-02 문서(PDF)만 붙이면 그 줄이 없다
//   TA-I-04 이 회사의 에이전트에 pgpt-models 가 이어져 있지 않으면(공통 목록에 없음 — Lite 가 공통 목록보다 먼저 나간 동안) 녹음 줄은 「아직 연결되어
//           있지 않아요」로, transcribe_audio 와 그 주소 없이
//   TA-I-03 진행 메모: 주 언어가 한국어인 사람의 말 있는 메시지에도 사람의 말 뒤에 「[진행 메모] … 한국어」가 간다 — 주 언어가 일본어면 그 이름으로
// Run: cd server && node --test --test-concurrency=1 test/chatTranscribe.integration.test.js  (needs the local Supabase)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const TENANT = `chat-transcribe-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_ONTOLOGY_BOLT_URL = ''
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_MEMENTO_URL = 'http://127.0.0.1:9'
process.env.PRO_JUDGE_URL = ''
process.env.PRO_DEEPAGENTS_URL = 'https://deepagents.fake.example'
process.env.PRO_LLM_BASE_URL = 'https://llm.fake.example/v1'
process.env.PRO_LLM_API_KEY = 'test'
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_LLM_MODEL = 'fake'
process.env.PRO_LLM_FAST_MODEL = 'fake'
process.env.PRO_WORK_FOLDERS = '0'

const here = path.dirname(fileURLToPath(import.meta.url))
const CALL = fs.readFileSync(path.join(here, '../fixtures/stt/call-ko.m4a')) // macOS say -v Yuna, a made-up call
const { config } = await import('../config.js')
const { q, pool, admin } = await import('../lib/supa.js')
const up = await q('select 1').then(() => true, () => false)

// ---------- the fakes: deepagents answers at once and keeps what it was sent; every model call gets '{}' ----------
// (its common MCP list — GET /mcp/common — is what decides here whether pgpt-models reaches the company: no hub answers)
const agentCalls = []
let common = ['pgpt-folders', 'pgpt-models']
const real = globalThis.fetch
globalThis.fetch = async (url, init = {}) => {
  const u = String(url)
  if (u.startsWith(config.llm.baseUrl)) return Response.json({ choices: [{ message: { content: '{}' }, finish_reason: 'stop' }] })
  if (u.startsWith(config.deepagentsUrl)) {
    const body = init.body ? JSON.parse(init.body) : {}
    if (u.endsWith('/chat/stream')) {
      agentCalls.push(body)
      const enc = new TextEncoder()
      const ev = (e, d) => enc.encode(`event: ${e}\ndata: ${JSON.stringify(d)}\n\n`)
      const rs = new ReadableStream({ start(c) { if (body.conversation_id) c.enqueue(ev('metadata', { conversation_id: body.conversation_id })); c.enqueue(ev('message', { type: 'token', content: '받아쓴 글이에요.' })); c.close() } })
      return new Response(rs, { headers: { 'Content-Type': 'text/event-stream' } })
    }
    if (u.endsWith('/mcp/common')) return Response.json({ servers: common })
    return Response.json(u.endsWith('/chat/stop') ? { stopped: false } : [])
  }
  // (no mcp-hub: it would only filter — lib/agentTools.js)
  if (/\/servers$|\/bindings$/.test(u)) return Response.json({ detail: 'no hub here' }, { status: 404 })
  if (/\/skills\?/.test(u)) return Response.json([])
  return real(url, init)
}

const users = [], objects = [], dirs = []
after(async () => {
  if (objects.length) await admin.storage.from('files').remove(objects).catch(() => {})
  for (const d of dirs) fs.rmSync(d, { recursive: true, force: true })
  for (const u of users) {
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
    await q('delete from pro_threads where user_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_profile where user_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_team_members where user_id=$1', [u.id]).catch(() => {})
    await q('delete from users where id=$1', [u.id]).catch(() => {})
  }
  await q('delete from context_threads where tenant_id=$1', [TENANT]).catch(() => {})
  await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  await pool.end()
  globalThis.fetch = real
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology().catch(() => {})
})

async function person(name, main = null) {
  await q('insert into tenants(id) values ($1) on conflict (id) do nothing', [TENANT])
  const id = crypto.randomUUID()
  const u = { id, email: `ta-i-${id.slice(0, 8)}@lite.example`, name }
  users.push(u)
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)`, [id, u.email, `pgpt-${id.slice(0, 6)}`, TENANT])
  await q(`insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing`, [id, name, u.email])
  if (main) await q('update pro_profile set main_lang=$2 where user_id=$1', [id, main])
  return u
}
async function turn(me, text, files) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title,conversation_id) values ($1,'project','달빛 커피 주문',$2) returning *`, [me.id, `ta-${crypto.randomBytes(3).toString('hex')}`])
  const { runTurn } = await import('../lib/agent.js')
  const n = agentCalls.length
  await runTurn({ user: me, session: { access_token: 'test' }, threadId: t.id, text, files })
  assert.equal(agentCalls.length, n + 1, 'the turn went to the agent')
  return agentCalls.at(-1)
}
// a chat attachment as the composer uploads it (POST /api/attachments → saveAttachment), and as the page sends it back with the message
async function attach(me, name, type, buf) {
  const { saveAttachment } = await import('../lib/attachments.js')
  const f = await saveAttachment(me, name, type, buf)
  objects.push(f.key)
  if (f.path) { const { workspaceHostPath } = await import('../lib/missions.js'); const h = await workspaceHostPath(f.path).catch(() => null); if (h) dirs.push(path.dirname(h)) }
  return f
}

test('TA-I-01 종류를 말하지 않은 녹음도 파일 내용으로 녹음이 되고, 에이전트는 transcribe_audio 와 그 file 값을 받는다', { skip: !up }, async () => {
  const me = await person('김하늘')
  const f = await attach(me, '통화 녹음', 'application/octet-stream', CALL)
  assert.equal(f.type, 'audio/mp4', 'the type its bytes show')
  const body = await turn(me, '이 통화 녹음을 받아써 줘', [f])
  const m = body.message
  assert.ok(m.includes(`「통화 녹음」 file: "${f.url}"`), m.slice(-1500))
  assert.match(m, /transcribe_audio 도구에 이 file 값을 그대로/)
  assert.match(m, /샌드박스에 음성 인식 모델\(whisper 등\)을 설치하거나 내려받지 마세요/)
  // (the attachment itself still goes as before: the files list and the attached-files line)
  assert.equal(body.files[0].fileUrl, f.url)
  assert.match(m, /\(첨부 파일: /)
})

test('TA-I-02 문서만 붙이면 녹음 줄이 없다', { skip: !up }, async () => {
  const me = await person('오지후')
  const f = await attach(me, '견적서.pdf', 'application/pdf', Buffer.from('%PDF-1.4 견적'))
  const body = await turn(me, '이 견적서를 요약해 줘', [f])
  assert.doesNotMatch(body.message, /transcribe_audio/)
  assert.doesNotMatch(body.message, /녹음 · 영상 첨부/)
})

test('TA-I-03 진행 메모는 사람의 주 언어로 — 말이 있는 한국어 메시지에도', { skip: !up }, async () => {
  const me = await person('윤도하')
  const m = (await turn(me, '내일 미팅 준비할 것 정리해 줘', [])).message
  const at = m.indexOf('[진행 메모]')
  assert.ok(at > 0, m.slice(-800))
  assert.match(m.slice(at), /메모도 답과 같은 언어로 쓰세요\. 이 사람의 주 언어는 한국어예요/)
  assert.ok(at > m.indexOf('내일 미팅 준비할 것 정리해 줘'), 'after what the person said')
  // a person whose main language is Japanese (Korean screens): named in English, with its own name
  const hasMain = await q(`select 1 from information_schema.columns where table_name='pro_profile' and column_name='main_lang'`).then((r) => r.length > 0)
  if (hasMain) {
    const ja = await person('사토 하루', 'ja')
    const mj = (await turn(ja, '内容をまとめてください', [])).message
    assert.match(mj, /\[Progress notes\].*Japanese \(日本語\)/s)
  }
})

test('TA-I-04 pgpt-models 가 이 회사에 이어져 있지 않으면 녹음 줄은 그렇다고 말하고, 없는 도구를 가리키지 않는다', { skip: !up }, async () => {
  const { agentTools } = await import('../lib/agentTools.js')
  common = ['pgpt-folders']
  agentTools.forget()
  try {
    const me = await person('한서연')
    const f = await attach(me, '통화 녹음.m4a', 'audio/mp4', CALL)
    const m = (await turn(me, '이 통화 녹음 받아써 줘', [f])).message
    assert.match(m, /녹음 · 영상 첨부 — 「통화 녹음\.m4a」\. 이 작업 공간에는 아직 받아쓰기\(음성 → 글\) 도구가 연결되어 있지 않아요/)
    assert.match(m, /설치하거나 내려받지 마세요/)
    assert.doesNotMatch(m, /transcribe_audio 도구에/)
  } finally { common = ['pgpt-folders', 'pgpt-models']; agentTools.forget() }
})
