// 「프로젝트로 시작」 카드 중복 방지는 DB 에서 — 파일 묶음 · 메일 · 대화(「새 프로젝트로」)마다 열린 카드 하나를 서버 메모리(filesOffering ·
// mailOffering · moveOffering)가 아니라 pro_messages 의 부분 고유 색인 + insert … on conflict do nothing 이 지킨다(change
// openspec/changes/arch-offer-dedupe-db · 아키텍처 점검 V-43 · 규칙 C4 「정확성에 필요한 상태는 공유 저장소에」, 운영 SQL
// server/sql/087_offer_once.sql, 스펙 chat-to-project). 사람 · 회사 · 메일은 지어낸 것이다(윤가람 · 가나정밀 · 한빛상사 이도현).
//   OD-U-01 색인의 열쇠 · 조건이 열린 카드를 찾는 질의(lib/chatProject.js)와 같다 · 서버 메모리에 카드 점유 Map 이 없다
//   OD-I-01 색인 셋이 있다(확인 질의 그대로) · 같은 방 같은 열쇠의 열린 카드를 하나 더 넣으면 데이터베이스가 거절한다 · 닫힌 카드는 몇이든 · 다른 방은 따로
//   OD-I-02 서버 두 대(두 프로세스) · 같은 파일 묶음: 둘이 동시에 모델에게 묻는 중이어도 카드 하나, 두 응답이 같은 카드 · 다시 누르면 같은 카드(모델 안 부름)
//   OD-I-03 서버 두 대 · 같은 메일: 같음
//   OD-I-04 서버 두 대 · 같은 대화의 「새 프로젝트로」: 같음
//   OD-I-05 이미 겹친 열린 카드(색인 전): 087 이 열린 것 하나만 남기고(만드는 중 → 가장 새것) 나머지를 닫은 뒤 색인을 만든다 · 두 번 돌려도 같음
// Run: node --test --test-concurrency=1 --test-timeout=180000 test/offerOnce.integration.test.js  (needs the local Supabase, 087 applied)
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { spawn } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const HERE = path.dirname(fileURLToPath(import.meta.url))
const SERVER = path.join(HERE, '..')
const ROOT = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-offer-once-'))
const TENANT = `offer-once-test-${crypto.randomBytes(3).toString('hex')}`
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
process.env.PRO_LLM_API_KEY = 'test'
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_LLM_MODEL = 'fake'
process.env.PRO_LLM_FAST_MODEL = 'fake'
process.env.PRO_PROJECT_OFFERS_PER_MIN = '200'

// ---------- the fake model (one for both servers): the card's JSON; a draft waits until `want` drafts are being asked at once ----------
// (two servers both asking the model at the same moment = both looked for an open card, found none, and are writing one — the race itself)
const llm = { want: 1, drafts: 0, held: [], draft: { title: '가나정밀 신규 교육 과정', intent: '교육 과정 초안을 만든다', background: '고른 자료에서 시작했어요', deliverables: ['교육 과정 초안'] } }
const fake = http.createServer(async (req, res) => {
  let body = ''
  for await (const c of req) body += c
  let b = {}
  try { b = JSON.parse(body || '{}') } catch { /* not json */ }
  const sys = String(b.messages?.[0]?.content || '')
  if (!sys.startsWith('너는 채팅에서 하던 이야기를')) { res.writeHead(503); res.end('down'); return }
  llm.drafts++
  const answer = () => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(llm.draft) }, finish_reason: 'stop' }] })) }
  llm.held.push(answer)
  if (llm.held.length >= llm.want) { for (const f of llm.held.splice(0)) f(); return }
  // (never forever: the one that waited longest answers anyway)
  setTimeout(() => { const i = llm.held.indexOf(answer); if (i >= 0) { llm.held.splice(i, 1); answer() } }, 8000)
})
await new Promise((ok) => fake.listen(0, '127.0.0.1', ok))
process.env.PRO_LLM_BASE_URL = `http://127.0.0.1:${fake.address().port}/v1`

const { q, pool } = await import('../lib/supa.js')
const db = await q('select 1 from pro_demo_mail limit 1').then(() => true, () => false)
const skip = !db && 'no database'

// ---------- two servers: two processes, each its own modules (its own memory), the same database ----------
const servers = []
async function serverProcess() {
  const child = spawn(process.execPath, [path.join(HERE, 'fixtures', 'offerServer.mjs')], { cwd: SERVER, env: { ...process.env }, stdio: ['ignore', 'pipe', 'pipe'] })
  let log = ''
  child.stderr.on('data', (d) => { log += d })
  const port = await new Promise((ok, no) => {
    child.stdout.on('data', (d) => { log += d; const m = /READY (\d+)/.exec(log); if (m) ok(Number(m[1])) })
    child.on('exit', (code) => no(new Error(`server exited ${code}: ${log.slice(-800)}`)))
    setTimeout(() => no(new Error(`server did not start: ${log.slice(-800)}`)), 30_000)
  })
  const s = { child, base: `http://127.0.0.1:${port}/api`, log: () => log }
  servers.push(s)
  return s
}
async function call(server, u, method, p, body) {
  const r = await fetch(`${server.base}${p}`, { method, headers: { 'x-test-user': u.id, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const text = await r.text()
  let json = null
  try { json = JSON.parse(text) } catch { /* not json */ }
  return { status: r.status, body: json, text }
}

// ---------- people, rooms ----------
const users = []
after(async () => {
  for (const s of servers) s.child.kill('SIGTERM')
  if (db) {
    for (const u of users) {
      await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
      await q('delete from pro_thread_folders where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
      for (const t of ['pro_threads', 'pro_actions', 'pro_mail_accounts', 'pro_demo_mail', 'pro_team_members', 'pro_profile']) await q(`delete from ${t} where user_id=$1`, [u.id]).catch(() => {})
      await q('delete from users where id=$1', [u.id]).catch(() => {})
    }
    await q('delete from context_threads where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  }
  await pool.end()
  fake.close()
  fs.rmSync(ROOT, { recursive: true, force: true })
})

async function person(name) {
  const id = crypto.randomUUID()
  const u = { id, email: `od-${id.slice(0, 8)}@lite.example`, name }
  users.push(u)
  await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)', [id, u.email, `pgpt-${id.slice(0, 6)}`, TENANT])
  await q('insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing', [id, name, u.email])
  await q('insert into pro_team_members(tenant_id,user_id,added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, id])
  return u
}
const T0 = Date.now() - 3600_000
const ts = (s) => new Date(T0 + s * 1000).toISOString()
const ins = async (tid, role, kind, content, s) => (await q('insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,$2,$3,$4,$5) returning *', [tid, role, kind, content, ts(s)]))[0]
const cards = (tid, sql, params = []) => q(`select id, content from pro_messages where thread_id=$1 and kind='project_offer' and ${sql} order by created_at`, [tid, ...params])

let cast = null
async function setup() {
  if (cast) return cast
  const { ensureTenantRow } = await import('../lib/tenant.js')
  await ensureTenantRow(TENANT).catch(() => {})
  const { mainThread } = await import('../lib/store.js')
  const me = await person('윤가람')
  const chat = await mainThread(me.id)
  const [A, B] = [await serverProcess(), await serverProcess()]
  cast = { me, chat, A, B }
  return cast
}
// both servers at once, the model held until both are asking it
async function race(make) {
  const { A, B } = await setup()
  llm.want = 2
  const before = llm.drafts
  try {
    const marks = [A, B].map((s) => (s.log().match(/kept=/g) || []).length)
    const both = await Promise.all([make(A), make(B)])
    await new Promise((ok) => setTimeout(ok, 100))
    // (the server whose card did not go in says so: it kept the one that got in first)
    const kept = [A, B].map((s, i) => (s.log().match(/kept=/g) || []).length - marks[i])
    return { both, drafts: llm.drafts - before, kept }
  } finally { llm.want = 1 }
}

before(async () => { if (db) await setup() })

// ---------- OD-I-02 files ----------
test('OD-I-02 서버 두 대 · 같은 파일 묶음: 둘이 동시에 모델에게 묻는 중이어도 카드 하나, 두 응답이 같은 카드 · 다시 누르면 같은 카드', { skip }, async () => {
  const { me, chat, A, B } = await setup()
  const f1 = await ins(chat.id, 'agent', 'file', { name: '교육과정_초안.pdf', url: 'http://127.0.0.1:9/x/교육과정_초안.pdf' }, 10)
  const f2 = await ins(chat.id, 'agent', 'file', { name: '강사_명단.xlsx', url: 'http://127.0.0.1:9/x/강사_명단.xlsx' }, 11)
  const { both, drafts, kept } = await race((s) => call(s, me, 'POST', '/files/project-offer', { ids: s === A ? [f1.id, f2.id] : [f2.id, f1.id], threadId: chat.id }))
  assert.deepEqual(both.map((x) => x.status), [200, 200], both.map((x) => x.text).join(' | '))
  assert.equal(drafts, 2, '두 서버 모두 열린 카드가 없다고 보고 모델에게 묻는 중이었다(경쟁 그대로)')
  assert.deepEqual(kept.sort(), [0, 1], '한 대는 먼저 들어간 카드를 그대로 돌려줬다')
  assert.equal(both[0].body.offer.id, both[1].body.offer.id, '두 응답이 같은 카드')
  const key = both[0].body.offer.content.source.filesKey
  const open = await cards(chat.id, `content->>'via' = 'files' and content->'source'->>'filesKey' = $2`, [key])
  assert.equal(open.length, 1, `카드는 하나: ${open.map((x) => x.id).join(', ')}`)
  assert.equal(open[0].content.state, 'offered')
  // pressed again on either server: the same card, the model not asked
  const n = llm.drafts
  assert.equal((await call(B, me, 'POST', '/files/project-offer', { ids: [f1.id, f2.id], threadId: chat.id })).body.offer.id, open[0].id)
  assert.equal(llm.drafts, n)
})

// ---------- OD-I-03 a mail ----------
test('OD-I-03 서버 두 대 · 같은 메일: 카드 하나, 두 응답이 같은 카드 · 다시 누르면 같은 카드', { skip }, async () => {
  const { me, chat, A, B } = await setup()
  await q(`insert into pro_mail_accounts(user_id, provider, address) values ($1,'demo',$2) on conflict (user_id) do update set provider='demo', address=$2`, [me.id, me.email])
  const mailId = `demo-od-${crypto.randomBytes(5).toString('hex')}`
  await q('insert into pro_demo_mail(user_id, mail_id, sender, subject, body) values ($1,$2,$3,$4,$5)', [me.id, mailId, '이도현 <dohyun@hanbit-trading.example>', '물류센터 이전 협력 요청드립니다',
    '윤가람 님, 한빛상사 이도현입니다. 내년 2월 물류센터 이전을 앞두고 재고 이관 계획을 함께 세우고 싶습니다.'])
  const [card] = await q(`insert into pro_actions(user_id, verb, text, prompt, source) values ($1,'Review',$2,$3,$4) returning *`,
    [me.id, '한빛상사 물류센터 이전 협력 요청 검토', '협력 요청을 검토해 주세요.', { mail_id: mailId, from: '이도현 <dohyun@hanbit-trading.example>', subject: '물류센터 이전 협력 요청드립니다' }])
  const { both, drafts, kept } = await race((s) => call(s, me, 'POST', `/actions/${card.id}/project-offer`))
  assert.deepEqual(both.map((x) => x.status), [200, 200], both.map((x) => x.text).join(' | '))
  assert.equal(drafts, 2)
  assert.deepEqual(kept.sort(), [0, 1])
  assert.equal(both[0].body.offer.id, both[1].body.offer.id)
  const open = await cards(chat.id, `content->>'via' = 'mail' and content->'source'->'mail'->>'actionId' = $2`, [card.id])
  assert.equal(open.length, 1, `카드는 하나: ${open.map((x) => x.id).join(', ')}`)
  assert.equal(open[0].content.source.mail.actionId, card.id)
  const n = llm.drafts
  assert.equal((await call(A, me, 'POST', `/actions/${card.id}/project-offer`)).body.offer.id, open[0].id)
  assert.equal(llm.drafts, n)
})

// ---------- OD-I-04 a conversation's 「새 프로젝트로」 ----------
test('OD-I-04 서버 두 대 · 같은 대화의 「새 프로젝트로」: 카드 하나, 두 응답이 같은 카드 · 다시 누르면 같은 카드', { skip }, async () => {
  const { me, chat, A, B } = await setup()
  const G = `conv-od-${crypto.randomBytes(4).toString('hex')}`
  await ins(chat.id, 'user', 'text', { text: '거래처 미팅 메모 정리해 줘' }, 70)
  await ins(chat.id, 'agent', 'text', { text: '거래처 미팅 메모를 정리했어요. 다음 단계는 견적서 송부예요. 담당은 정하윤이에요.', context: { conversationId: G, action: 'new', title: '거래처 미팅 메모' } }, 71)
  await q(`insert into context_threads(tenant_id,user_id,conversation_id,title,summary,gist,kind,turns,updated_at) values ($1,$2,$3,'거래처 미팅 메모','','','conversation',1,now())`, [TENANT, me.id, G])
  const { both, drafts, kept } = await race((s) => call(s, me, 'POST', `/conversations/${G}/move/offer`))
  assert.deepEqual(both.map((x) => x.status), [200, 200], both.map((x) => x.text).join(' | '))
  assert.equal(drafts, 2)
  assert.deepEqual(kept.sort(), [0, 1])
  assert.equal(both[0].body.offer.id, both[1].body.offer.id)
  const open = await cards(chat.id, `content->'move'->>'conversationId' = $2`, [G])
  assert.equal(open.length, 1, `카드는 하나: ${open.map((x) => x.id).join(', ')}`)
  assert.equal(open[0].content.move.conversationId, G)
  const n = llm.drafts
  assert.equal((await call(B, me, 'POST', `/conversations/${G}/move/offer`)).body.offer.id, open[0].id)
  assert.equal(llm.drafts, n)
})

// ---------- OD-U-01 the index and the query agree; no claim in memory ----------
test('OD-U-01 색인의 열쇠 · 조건이 열린 카드를 찾는 질의와 같다 · 서버 메모리에 카드 점유 Map 이 없다', () => {
  const flat = (x) => x.replace(/\s+/g, '')
  const src = fs.readFileSync(path.join(SERVER, 'lib', 'chatProject.js'), 'utf8')
  const sql = fs.readFileSync(path.join(SERVER, 'sql', '087_offer_once.sql'), 'utf8')
  const fn = (name) => flat(src.slice(src.indexOf(`async function ${name}(`), src.indexOf('return m || null', src.indexOf(`async function ${name}(`))))
  const idx = (name) => { const i = sql.indexOf(`create unique index if not exists ${name}`); return flat(sql.slice(i, sql.indexOf(';', i))) }
  const open = flat(`content->>'state' in ('offered','making')`)
  for (const [name, query, key, only] of [
    ['pro_messages_offer_files_open', 'openOfferForFiles', `content->'source'->>'filesKey'`, `content->>'via' = 'files'`],
    ['pro_messages_offer_mail_open', 'openOfferForMail', `content->'source'->'mail'->>'actionId'`, `content->>'via' = 'mail'`],
    ['pro_messages_offer_move_open', 'openMoveOffer', `content->'move'->>'conversationId'`, null],
  ]) {
    const i = idx(name), f = fn(query)
    assert.ok(i.includes(flat(`(thread_id, (${key}))`)), `${name}: 열쇠 (방, ${key})`)
    assert.ok(f.includes(flat(`${key} = $2`)) && f.includes('thread_id=$1'), `${query} 도 같은 열쇠로 찾는다`)
    assert.ok(i.includes(flat(`kind = 'project_offer'`)) && f.includes(flat(`kind='project_offer'`)))
    assert.ok(i.includes(open) && f.includes(open), `${name}: 열린 카드(offered · making)만`)
    if (only) assert.ok(i.includes(flat(only)) && f.includes(flat(only)), `${name}: ${only}`)
  }
  assert.ok(idx('pro_messages_offer_move_open').includes(flat(`content ? 'move'`)))
  // nothing of the kind in this server's memory any more (rule C4)
  assert.doesNotMatch(src, /\b(files|mail|move)Offering\b/)
})

// ---------- OD-I-01 the indexes in the database ----------
test('OD-I-01 색인 셋이 있다 · 같은 방 같은 열쇠의 열린 카드는 하나만(데이터베이스가 거절) · 닫힌 카드는 몇이든 · 다른 방 · 다른 종류는 따로', { skip }, async () => {
  const verify = fs.readFileSync(path.join(SERVER, 'sql', 'verify', '087_offer_once.sql'), 'utf8')
  await q(verify).catch((e) => assert.fail(`087 을 개발 DB 에 먼저 적용: ${e.message}`))
  const { me, chat } = await setup()
  const [other] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','가나정밀 교육') returning *`, [me.id])
  const key = crypto.randomBytes(8).toString('hex')
  const files = (state, extra = {}) => ({ text: '이 파일로 프로젝트를 시작할까요?', title: '교육', via: 'files', state, source: { threadId: chat.id, filesKey: key, files: [] }, ...extra })
  const put = (tid, content) => q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','project_offer',$2) returning id`, [tid, content])
  const [first] = await put(chat.id, files('offered'))
  await assert.rejects(put(chat.id, files('offered')), { code: '23505' }, '같은 방 · 같은 묶음의 열린 카드 둘째는 거절')
  await assert.rejects(put(chat.id, files('making')), { code: '23505' }, '만드는 중도 열린 카드')
  await put(chat.id, files('made'))
  await put(chat.id, files('declined'))
  await put(other.id, files('offered'))
  await put(chat.id, files('offered', { via: 'button' }))
  // the same through addMessage once: the first card back, nothing new written; without once the database refuses
  const { addMessage } = await import('../lib/store.js')
  const n = async () => (await q(`select count(*)::int n from pro_messages where thread_id=$1 and kind='project_offer'`, [chat.id]))[0].n
  const before = await n()
  let asked = 0
  const got = await addMessage(me.id, chat.id, 'agent', 'project_offer', files('offered'), { once: async (tid) => { asked++; assert.equal(tid, chat.id); return { id: first.id } } })
  assert.equal(got.id, first.id)
  assert.equal(asked, 1)
  assert.equal(await n(), before)
  await assert.rejects(addMessage(me.id, chat.id, 'agent', 'project_offer', files('offered')), { code: '23505' })
  // once finding none (closed meanwhile): tried again, three rounds, then null — still nothing written
  let rounds = 0
  assert.equal(await addMessage(me.id, chat.id, 'agent', 'project_offer', files('offered'), { once: async () => { rounds++; return null } }), null)
  assert.equal(rounds, 3)
  // closed: the next card goes in
  await q(`update pro_messages set content = content || '{"state":"declined"}' where id=$1`, [first.id])
  const fresh = await addMessage(me.id, chat.id, 'agent', 'project_offer', files('offered'), { once: async () => assert.fail('no conflict') })
  assert.notEqual(fresh.id, first.id)
})

// ---------- OD-I-05 cards that overlap already (before the index) ----------
test('OD-I-05 이미 겹친 열린 카드: 087 이 하나만 남기고(만드는 중 → 가장 새것) 나머지는 닫은 뒤 색인을 만든다 · 두 번 돌려도 같다', { skip }, async () => {
  const sql = fs.readFileSync(path.join(SERVER, 'sql', '087_offer_once.sql'), 'utf8')
  // a table of this session only, in front of public.pro_messages (pg_temp is looked in first): the file runs as it is, on rows of its own
  const c = await pool.connect()
  try {
    await c.query('create temp table pro_messages (like public.pro_messages including defaults)')
    const T1 = crypto.randomUUID(), T2 = crypto.randomUUID()
    const at = (s) => new Date(T0 + s * 1000).toISOString()
    const row = async (tag, tid, content, s) => (await c.query(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent','project_offer',$2,$3) returning id`, [tid, { tag, ...content }, at(s)])).rows[0].id
    const F = (k, state) => ({ via: 'files', state, source: { filesKey: k } })
    await row('a', T1, F('K1', 'offered'), 1)
    await row('b', T1, F('K1', 'offered'), 3)
    await row('c', T1, { ...F('K1', 'making'), making_id: 'tok' }, 2)
    await row('d', T1, F('K2', 'offered'), 1)
    await row('e', T1, F('K2', 'offered'), 2)
    await row('f', T2, F('K1', 'offered'), 1)
    await row('g', T1, F('K1', 'made'), 0)
    await row('h', T1, { via: 'mail', state: 'offered', source: { mail: { actionId: 'M1' } } }, 1)
    await row('i', T1, { via: 'mail', state: 'offered', source: { mail: { actionId: 'M1' } } }, 2)
    await row('j', T1, { via: 'move', state: 'offered', move: { conversationId: 'C1' } }, 1)
    await row('k', T1, { via: 'move', state: 'offered', move: { conversationId: 'C1' } }, 2)
    await row('l', T1, { via: 'button', state: 'offered', source: { mail: { actionId: 'M1' } } }, 3)
    await c.query(sql)
    const states = async () => Object.fromEntries((await c.query(`select content->>'tag' t, content->>'state' s, content->>'closed' x, content->>'making_id' mk from pro_messages order by 1`)).rows.map((r) => [r.t, `${r.s}${r.x ? `/${r.x}` : ''}${r.mk ? `/${r.mk}` : ''}`]))
    const want = { a: 'declined/duplicate', b: 'declined/duplicate', c: 'making/tok', d: 'declined/duplicate', e: 'offered', f: 'offered', g: 'made',
      h: 'declined/duplicate', i: 'offered', j: 'declined/duplicate', k: 'offered', l: 'offered' }
    assert.deepEqual(await states(), want)
    const idx = (await c.query(`select indexname from pg_indexes where schemaname like 'pg_temp%' and tablename = 'pro_messages' order by 1`)).rows.map((r) => r.indexname)
    assert.deepEqual(idx, ['pro_messages_offer_files_open', 'pro_messages_offer_mail_open', 'pro_messages_offer_move_open'])
    // again: nothing changes
    await c.query(sql)
    assert.deepEqual(await states(), want)
    await assert.rejects(row('m', T1, F('K2', 'offered'), 5), { code: '23505' })
  } finally {
    await c.query('drop table if exists pg_temp.pro_messages').catch(() => {})
    c.release()
  }
})
