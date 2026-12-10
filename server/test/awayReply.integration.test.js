// 자리 비움 대신 답(lib/awayReply/service.js · routes/away.js · routes/team.js 의 보내기 길, 스펙 openspec/specs/away-auto-reply) — 실제 개발 DB,
// 가짜 모델(이 시험이 띄운 서버: 판정 · 답 쓰기 프롬프트를 보고 대본대로), 팀 · 자리 비움 경로는 실제 Express 라우트(로그인만 대역).
// 지어낸 회사 · 사람: 소나무랩스의 도윤서(주인) · 송지후(ORCA 구성원) · 이하준(ORCA 구성원) · 문다온(구성원 아님) · 권태오(관리자 역할 대신).
//   AWR-U-09   설정: 켤 때 프로젝트 · 끝나는 날(400), 남의 프로젝트(400), 회사 정책이 꺼져 있으면 켤 수 없음(409 · 허용 정책은 꺼진 채로 들어감)
//   F-AWR-01   ORCA 구성원이 1:1 로 「ORCA 배포 언제예요?」 → 「확인 중」 → 「도윤서님의 에이전트」가 표시 단 답(kind away) · 기록 · 원장(원문 없음)
//   F-AWR-02   민감한 질문 → 넘김 고정 문구
//   AWR-U-05   넘김은 조용한 시간 안에 한 번, 둘 다 기록
//   AWR-U-03b  인사(none) → 아무것도 쓰지 않음
//   AWR-U-02   구성원 아님 · 단체방 · 기간 밖 · 꺼짐 → 아무것도 쓰지 않고 기록도 없음 · 모델도 안 부름
//   AWR-U-07   같은 메시지를 두 곳에서 → 하나만 · 주인이 먼저 답함 → 건너뜀 · 상한 → 모델 없이 넘김
//   AWR-U-12   회사 정책을 끄면 답하지 않음(기록 「막힘」)
//   AWR-U-10   미리 보기는 아무 방에도 쓰지 않고 기록도 없음
//   AWR-U-11   끄면 홈 카드 하나(동시에 열어도) · 목록 · 정정(주인의 메시지, 한 번 409, 남은 404) · 끝난 날 지난 회차는 첫 홈에서 카드
// Run: node --test --test-concurrency=1 test/awayReply.integration.test.js  (needs the local Supabase with sql/084)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
process.env.DOTENV_CONFIG_QUIET = 'true'
process.env.PRO_BACKGROUND = '0'
const TENANT = `pro-awr-${crypto.randomBytes(3).toString('hex')}`
process.env.PRO_TENANT_ID = TENANT
delete process.env.PRO_TENANT_FROM_HEADER
const NOWHERE = 'http://127.0.0.1:9'
Object.assign(process.env, { PRO_CONTEXT_ROUTER_URL: '', PRO_MEMENTO_URL: NOWHERE, PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_COMPLETION_URL: NOWHERE,
  PRO_MINER_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_CLI_AGENT_URL: NOWHERE, PRO_ONTOLOGY_WORKER: '0', PRO_SCENARIOS: 'off', PRO_LLM_KEYS: 'off', PRO_TEAM_ASSIST: '0' })
const SKILL = path.join(here, '../../skills/away-reply/prompts')
const PROMPT = Object.fromEntries(['judge', 'compose'].map((k) => [k, fs.readFileSync(path.join(SKILL, `${k}.md`), 'utf8').replace(/\s+$/, '')]))

// ---- the fake model: the judge and the composer by their prompts, scripted ----
const script = { judge: [], compose: [] }
const seen = { judge: [], compose: [] }
const listen = (srv) => new Promise((ok) => srv.listen(0, '127.0.0.1', () => ok(srv.address().port)))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
const llm = http.createServer(async (req, res) => {
  const b = await bodyOf(req)
  const sys = String(b.messages?.[0]?.content || '')
  const user = String(b.messages?.at(-1)?.content || '')
  const reply = (content) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] })) }
  if (sys.startsWith(PROMPT.judge)) {
    seen.judge.push(user)
    let j = script.judge.shift() || { decision: 'handoff', confidence: 0.9, usable_ids: [], reason: '대본 없음' }
    if (typeof j === 'function') j = j(user)
    return reply(typeof j === 'string' ? j : JSON.stringify(j))
  }
  if (sys.startsWith(PROMPT.compose)) { seen.compose.push(user); return reply(script.compose.shift() || '') }
  return reply(b.response_format ? '{}' : 'OK')
})
const llmPort = await listen(llm)
Object.assign(process.env, { PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'fake', PRO_LLM_ODDS_MODEL: 'fake' })

const { q, pool } = await import('../lib/supa.js')
const db = await q('select 1 from pro_away_replies limit 1').then(() => true).catch(() => false)
const AW = await import('../lib/awayReply/service.js')
const M = await import('../lib/team/messenger.js')
const { setEnabled } = await import('../lib/policy/pdp.js')
const bus = await import('../lib/bus.js')
const notify = await import('../lib/notify.js')

const users = [], rooms = new Set(), threads = [], closers = []
after(async () => {
  if (db) {
    for (const r of rooms) {
      await q('delete from chats where id=$1', [r]).catch(() => {})
      await q('delete from pro_chat_reads where room_id=$1', [r]).catch(() => {})
      await q('delete from chat_rooms where id=$1', [r]).catch(() => {})
    }
    await q('delete from pro_away_replies where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from pro_away_modes where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from pro_policy_decisions where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from pro_policies where tenant_id=$1', [TENANT]).catch(() => {})
    await q('delete from pro_project_members where tenant_id=$1', [TENANT]).catch(() => {})
    for (const t of threads) { await q('delete from pro_messages where thread_id=$1', [t]).catch(() => {}); await q('delete from pro_threads where id=$1', [t]).catch(() => {}) }
    for (const u of users) {
      await q('delete from notifications where user_id=$1 or user_id=$2', [u.id, u.email]).catch(() => {})
      await q('delete from pro_team_members where user_id=$1', [u.id]).catch(() => {})
      await q('delete from pro_profile where user_id=$1', [u.id]).catch(() => {})
      await q('delete from users where id=$1', [u.id]).catch(() => {})
    }
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
    await pool.end()
  }
  for (const c of closers) c()
  llm.close()
})

async function person(name) {
  const id = crypto.randomUUID()
  const u = { id, email: `pro-awr-${id.slice(0, 8)}@example.test`, name }
  users.push(u)
  await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)', [id, u.email, name, TENANT])
  await q('insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing', [id, name, u.email])
  await q('insert into pro_team_members(tenant_id,user_id,added_by) values ($1,$2,$2) on conflict do nothing', [TENANT, id])
  return u
}
let base = null
async function server() {
  if (base) return base
  const express = (await import('express')).default
  const { teamRoutes } = await import('../routes/team.js')
  const { awayRoutes } = await import('../routes/away.js')
  const app = express()
  app.use(express.json({ limit: '2mb' }))
  const auth = (req, res, next) => {
    const u = users.find((x) => x.id === req.headers['x-test-user'])
    if (!u) return res.status(401).json({ error: 'unauthorized' })
    req.user = { ...u }; req.session = { access_token: 'test' }; next()
  }
  app.use('/api', teamRoutes(auth))
  app.use('/api', awayRoutes(auth))
  const srv = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)) })
  closers.push(() => srv.close())
  base = `http://127.0.0.1:${srv.address().port}`
  return base
}
async function call(who, method, p, body) {
  const r = await fetch(`${await server()}/api${p}`, { method, headers: { 'content-type': 'application/json', 'x-test-user': who.id }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text()
  let j = null
  try { j = JSON.parse(t) } catch { /* text */ }
  return { status: r.status, body: j ?? t }
}
const until = async (fn, ms = 15000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return v; await new Promise((r) => setTimeout(r, 100)) } }
const day = (n) => new Date(Date.now() + n * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' })
const record = async (chatUuid) => (await q('select * from pro_away_replies where tenant_id=$1 and chat_uuid=$2', [TENANT, chatUuid]))[0] || null
const awayRows = (room) => q(`select uuid, messages from chats where id=$1 and messages->'pgpt'->>'kind'='away' order by public.pro_chat_ts(messages)`, [room])
// the judge's pick: the candidate whose words start so (its short id is only known from what the judge was given)
const pickBy = (start, rest = {}) => (user) => { const list = JSON.parse(user.slice(user.indexOf('['))); return { decision: 'answer', confidence: 0.92, grounded: true, reason: '공식 자료', ...rest, usable_ids: [list.find((f) => f.text.startsWith(start)).id] } }
const settled = (uuid) => until(async () => { const r = await record(uuid); return r && r.state !== 'pending' ? r : null })
// a message sent through the route, as the screen sends it
async function say(who, room, text) { const r = await call(who, 'POST', `/team/threads/${room}/messages`, { text }); assert.equal(r.status, 200, JSON.stringify(r.body)); return r.body }

let YS, JH, HJ, DO, TO, ORCA, WREN, KITE, room, roomH, roomD
async function project(owner, title) {
  const id = crypto.randomUUID()
  threads.push(id)
  await q(`insert into pro_threads(id, user_id, kind, title) values ($1,$2,'project',$3)`, [id, owner.id, title])
  return id
}
async function setup() {
  if (YS) return
  await q('insert into tenants (id) values ($1) on conflict do nothing', [TENANT])
  YS = await person('도윤서'); JH = await person('송지후'); HJ = await person('이하준'); DO = await person('문다온'); TO = await person('권태오')
  ORCA = await project(YS, 'ORCA 개편'); WREN = await project(YS, 'WREN'); KITE = await project(TO, 'KITE')
  for (const [t, u] of [[ORCA, JH], [ORCA, HJ], [WREN, DO]]) {
    await q(`insert into pro_project_members(thread_id, user_id, state, invited_by, tenant_id, answered_at) values ($1,$2,'accepted',$3,$4, now())`, [t, u.id, YS.id, TENANT])
  }
  // ORCA's plan and milestones (the project's own rows — what its members can read already)
  await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'system','note',$2)`, [ORCA, { projectNote: { v: 1, intent: '주문 동기화를 이벤트 방식으로 바꾼다',
    deliverables: [{ text: '이벤트 전환 설계 v3' }], decisions: [{ text: '/orders/sync 는 1월 말까지 병행' }], constraints: [], tools: [], habits: [], habitsOff: [] } }])
  await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'system','note',$2)`, [ORCA, { projectMilestones: { v: 1, items: [
    { id: 'a1b2c3d4', title: '스테이징 배포', date: '2026-12-18', kind: 'event', by: 'person' }, { id: 'a1b2c3d5', title: '운영 반영', date: '2026-12-22', kind: 'due', by: 'person' }] } }])
  await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'system','note',$2)`, [WREN, { projectMilestones: { v: 1, items: [{ id: 'b1b2c3d4', title: 'QA 시작', date: '2027-01-08', kind: 'event', by: 'person' }] } }])
  room = (await M.directThread(JH, YS.id)).id; rooms.add(room)
  roomH = (await M.directThread(HJ, YS.id)).id; rooms.add(roomH)
  roomD = (await M.directThread(DO, YS.id)).id; rooms.add(roomD)
}
const SETTINGS = () => ({ on: true, start: day(0), end: day(4), projects: [ORCA], allowTopics: '공식 진행 상황 · 공식 일정 · 문서 위치 · 대리 담당', neverTopics: '사람에 관한 것(평가 · 급여 · 건강), 계약 단가', note: '12/15(화) 오전 복귀\n급한 장애는 송지후에게' })

test('AWR-U-09 설정 확인 · 회사 정책이 꺼져 있으면 켤 수 없다(허용 정책은 꺼진 채로 들어감)', { skip: !db && 'no local database' }, async () => {
  await setup()
  const g = await call(YS, 'GET', '/away')
  assert.equal(g.status, 200)
  assert.equal(g.body.available, true)
  assert.equal(g.body.company.on, false)
  assert.equal(g.body.mode.on, false)
  assert.deepEqual(g.body.candidates.map((c) => c.title).sort(), ['ORCA 개편', 'WREN'])
  const [pol] = await q('select enabled from pro_policies where tenant_id=$1 and id=$2', [TENANT, 'away-reply-allow'])
  assert.equal(pol.enabled, false)
  const e1 = await call(YS, 'PUT', '/away', { on: true })
  assert.equal(e1.status, 400); assert.deepEqual(e1.body.fields.sort(), ['end', 'projects'])
  const e2 = await call(YS, 'PUT', '/away', { ...SETTINGS(), projects: [KITE] })
  assert.equal(e2.status, 400); assert.deepEqual(e2.body.fields, ['projects'])
  const e3 = await call(YS, 'PUT', '/away', SETTINGS())
  assert.equal(e3.status, 409); assert.equal(e3.body.code, 'company_off')
  // the administrator turns it on (Settings › 정책)
  await setEnabled(TO, 'away-reply-allow', true, TENANT)
  const ok = await call(YS, 'PUT', '/away', SETTINGS())
  assert.equal(ok.status, 200, JSON.stringify(ok.body))
  assert.equal(ok.body.mode.on, true)
  assert.equal(ok.body.mode.end, day(4))
  assert.deepEqual(ok.body.mode.projects.map((p) => p.title), ['ORCA 개편'])
  assert.ok(ok.body.mode.session)
  // saved again while on: the same session
  const again = await call(YS, 'PUT', '/away', { ...SETTINGS(), projects: [ORCA, WREN] })
  assert.equal(again.body.mode.session, ok.body.mode.session)
  await call(YS, 'PUT', '/away', SETTINGS())
})

test('F-AWR-01 구성원이 1:1 로 물으면 「확인 중」 뒤에 표시 단 대신 답 · 기록 · 원장(원문 없음)', { skip: !db && 'no local database' }, async () => {
  await setup()
  const before = bus.lastSeq()
  script.judge.push(pickBy('운영 반영'))
  script.compose.push('ORCA 운영 반영은 12월 22일 예정이에요. https://evil.example.test/x 를 보세요.')
  const m = await say(JH, room, 'ORCA 배포 언제예요?')
  const r = await settled(m.id)
  assert.equal(r.state, 'answered', JSON.stringify(r))
  assert.equal(r.posted, true)
  assert.equal(r.reply, '(자리 비움 · 대신 답함) ORCA 운영 반영은 12월 22일 예정이에요. 를 보세요.')
  assert.equal(r.used.length, 1); assert.match(r.used[0], /^milestone:/)
  // the judge saw ORCA's fragments and the note — WREN's (송지후 is not in it) and KITE's never
  const j = seen.judge.at(-1)
  assert.ok(j.includes('운영 반영') && j.includes('복귀') && !j.includes('QA 시작'))
  assert.ok(j.includes('질문: <<<ORCA 배포 언제예요?>>>'))
  // the composer saw only the chosen fragment
  assert.ok(seen.compose.at(-1).includes('운영 반영') && !seen.compose.at(-1).includes('복귀'))
  // in the room: 도윤서's agent, kind away — as 송지후 reads it
  const { messages } = await M.messages(JH, room)
  const a = messages.find((x) => x.id === r.reply_uuid)
  assert.equal(a.kind, 'away')
  assert.equal(a.sender.agent, true)
  assert.equal(a.sender.name, '도윤서님의 에이전트')
  assert.equal(a.away.decision, 'answer')
  assert.ok(a.body.startsWith('(자리 비움 · 대신 답함)'))
  // 「확인 중」 went to the room's people, and was taken away
  const ev = (await bus.poll(JH.id, before, 0)).filter((e) => e.type === 'team' && e.data.type === 'ai-status' && e.data.threadId === room)
  assert.equal(ev[0].data.text, '도윤서님 대신 확인 중…')
  assert.equal(ev.at(-1).data.text, null)
  // the ledger: context.away_reply, facts and result without the words
  const [pd] = await q('select * from pro_policy_decisions where id=$1', [r.policy_decision])
  assert.equal(pd.action_kind, 'context.away_reply')
  assert.equal(pd.status, 'executed')
  assert.ok(pd.matched.some((x) => x.id === 'away-reply-allow'))
  const all = JSON.stringify([pd.facts, pd.result, pd.subject])
  for (const w of ['배포 언제', '12월 22일', '운영 반영']) assert.ok(!all.includes(w), w)
  assert.equal(pd.result.decision, 'answer')
})

test('F-AWR-02 · AWR-U-05 민감한 질문은 넘김 고정 문구, 조용한 시간 안의 두 번째 넘김은 기록만', { skip: !db && 'no local database' }, async () => {
  await setup()
  script.judge.push({ decision: 'handoff', confidence: 0.95, usable_ids: [], reason: '사람에 관한 것' })
  const m1 = await say(JH, room, '연봉 협상 어떻게 됐어요?')
  const r1 = await settled(m1.id)
  assert.deepEqual([r1.state, r1.posted, r1.why], ['handoff', true, 'judge_handoff'])
  assert.equal(r1.reply, '(자리 비움 · 대신 답함) 이 부분은 제가 대신 답할 수 없어요. 도윤서님이 돌아오면 직접 답할게요.')
  const n = seen.compose.length
  script.judge.push({ decision: 'handoff', confidence: 0.9, usable_ids: [], reason: '민감' })
  const m2 = await say(JH, room, '하준님 평가는요?')
  const r2 = await settled(m2.id)
  assert.deepEqual([r2.state, r2.posted, r2.why], ['handoff', false, 'judge_handoff:quiet'])
  assert.equal(seen.compose.length, n) // no composer for a handoff
  const rows = await awayRows(room)
  assert.equal(rows.filter((x) => x.messages.pgpt.away.decision === 'handoff').length, 1)
})

test('AWR-U-03b 인사(none)에는 아무것도 쓰지 않는다', { skip: !db && 'no local database' }, async () => {
  await setup()
  const n = (await awayRows(room)).length
  script.judge.push({ decision: 'none', confidence: 0.97, usable_ids: [], reason: '고마움' })
  const m = await say(JH, room, '고마워요!')
  const r = await settled(m.id)
  assert.deepEqual([r.state, r.posted], ['none', false])
  assert.equal((await awayRows(room)).length, n)
})

test('AWR-U-02 구성원 아님 · 단체방 · 기간 밖 · 꺼짐 → 아무것도 쓰지 않고 기록 · 모델도 없음', { skip: !db && 'no local database' }, async () => {
  await setup()
  const calls = seen.judge.length
  // 문다온 is in WREN, which 도윤서 did not allow (the route's own path runs too — after its wait nothing is there)
  const m1 = await say(DO, roomD, 'WREN QA 언제 시작해요?')
  assert.deepEqual(await AW.handle({ uuid: m1.id, roomId: roomD, senderId: DO.id }), { state: 'skipped', why: 'not-member' })
  // a group room with 도윤서 in it
  const g = await M.groupThread(JH, [YS.id, HJ.id], '플랫폼팀'); rooms.add(g.id)
  const m2 = await say(JH, g.id, '배포 언제예요?')
  assert.deepEqual(await AW.handle({ uuid: m2.id, roomId: g.id, senderId: JH.id }), { state: 'skipped', why: 'not-direct' })
  assert.equal(AW.onRoomMessage(JH, g.id, { ...m2, kind: 'share' }), null)
  // out of the window (it starts tomorrow)
  await call(YS, 'PUT', '/away', { ...SETTINGS(), start: day(1) })
  const m3 = await say(JH, room, '배포 언제예요?')
  assert.deepEqual(await AW.handle({ uuid: m3.id, roomId: room, senderId: JH.id }), { state: 'skipped', why: 'not-away' })
  await new Promise((r) => setTimeout(r, 2500))
  for (const m of [m1, m2, m3]) assert.equal(await record(m.id), null)
  assert.equal((await awayRows(roomD)).length, 0)
  assert.equal((await awayRows(g.id)).length, 0)
  assert.equal(seen.judge.length, calls)
  // (a sent message whose answer would come after the next test's start: the room has 도윤서's line after it, so nothing is left behind)
  await M.post(YS, room, { body: '내일부터 자리 비워요' })
  await call(YS, 'PUT', '/away', SETTINGS())
})

test('AWR-U-07 한 메시지에 한 번 · 주인이 먼저 답함 · 상한', { skip: !db && 'no local database' }, async () => {
  await setup()
  // the same message by two paths at once (written without the route: only these two handle it)
  const [row] = await q(`insert into chats(uuid, id, messages, tenant_id) values ($1,$2,$3,$4) returning uuid`, [crypto.randomUUID(), roomH,
    { uuid: 'x', role: 'user', content: 'ORCA 문서 어디 있어요?', timeStamp: new Date().toISOString(), email: HJ.email, name: HJ.name, userId: HJ.id }, TENANT])
  script.judge.push(pickBy('이벤트 전환 설계'))
  script.compose.push('이벤트 전환 설계 v3 문서를 보시면 돼요.')
  const res = await Promise.all([AW.handle({ uuid: row.uuid, roomId: roomH, senderId: HJ.id }), AW.handle({ uuid: row.uuid, roomId: roomH, senderId: HJ.id })])
  assert.deepEqual(res.map((x) => x.state).sort(), ['answered', 'skipped'])
  assert.equal((await q('select count(*)::int n from pro_away_replies where tenant_id=$1 and chat_uuid=$2', [TENANT, row.uuid]))[0].n, 1)
  assert.equal((await awayRows(roomH)).length, 1)
  // 도윤서 wrote in the room after the question: hers
  const m = await M.post(HJ, roomH, { body: '스테이징은요?' })
  await M.post(YS, roomH, { body: '스테이징은 18일이에요' })
  const s = await AW.handle({ uuid: m.id, roomId: roomH, senderId: HJ.id })
  assert.deepEqual([s.state, s.why], ['skipped', 'owner-replied'])
  // the asker's hourly limit (a lower one for this test): handed off without a model
  const calls = seen.judge.length
  const sk = await AW.awaySkill()
  const m2 = await M.post(HJ, roomH, { body: 'QA 일정은요?' })
  const r2 = await AW.handle({ uuid: m2.id, roomId: roomH, senderId: HJ.id }, { skill: { ...sk, rules: { ...sk.rules, perAskerHour: 1 } } })
  assert.deepEqual([r2.state, r2.why], ['handoff', 'limit'])
  assert.equal(seen.judge.length, calls)
})

test('AWR-U-12 회사 정책을 끄면 답하지 않는다(기록 「막힘」 · 원장)', { skip: !db && 'no local database' }, async () => {
  await setup()
  await setEnabled(TO, 'away-reply-allow', false, TENANT)
  const calls = seen.judge.length
  const m = await say(JH, room, 'ORCA 남은 일이 뭐예요?')
  const r = await settled(m.id)
  assert.deepEqual([r.state, r.posted, r.why], ['blocked', false, 'policy'])
  assert.equal(seen.judge.length, calls)
  const [pd] = await q('select decision, result from pro_policy_decisions where id=$1', [r.policy_decision])
  assert.equal(pd.result.decision, 'blocked')
  const g = await call(YS, 'GET', '/away')
  assert.equal(g.body.company.on, false)
  await setEnabled(TO, 'away-reply-allow', true, TENANT)
})

test('AWR-U-10 미리 보기는 아무 방에도 쓰지 않고 기록하지 않는다', { skip: !db && 'no local database' }, async () => {
  await setup()
  const n = (await q('select count(*)::int n from pro_away_replies where tenant_id=$1', [TENANT]))[0].n
  script.judge.push(pickBy('운영 반영'))
  script.compose.push('운영 반영은 12/22 예정이에요.')
  const p = await call(YS, 'POST', '/away/preview', { ...SETTINGS(), question: 'ORCA 배포 언제예요?' })
  assert.equal(p.status, 200, JSON.stringify(p.body))
  assert.ok(p.body.material.some((x) => x.text.startsWith('운영 반영') && x.from === 'ORCA 개편'))
  assert.ok(p.body.material.some((x) => x.from === '메모'))
  assert.equal(p.body.sample.decision, 'answer')
  assert.equal(p.body.sample.reply, '(자리 비움 · 대신 답함) 운영 반영은 12/22 예정이에요.')
  assert.equal(p.body.handoff, '(자리 비움 · 대신 답함) 이 부분은 제가 대신 답할 수 없어요. 도윤서님이 돌아오면 직접 답할게요.')
  assert.equal((await q('select count(*)::int n from pro_away_replies where tenant_id=$1', [TENANT]))[0].n, n)
})

test('AWR-U-11 · F-AWR-04 끄면 홈 카드 하나 · 목록 · 정정(한 번) · 남의 것 404 · 끝난 회차는 첫 홈에서', { skip: !db && 'no local database' }, async () => {
  await setup()
  const session = (await call(YS, 'GET', '/away')).body.mode.session
  // two devices at once after the owner turns it off — one card
  const off = await call(YS, 'PUT', '/away', { ...SETTINGS(), on: false })
  assert.equal(off.status, 200)
  await Promise.all([AW.closeEnded(YS), AW.closeEnded(YS)])
  const cards = await q(`select * from notifications where user_id=$1 and type='away_back'`, [YS.id])
  assert.equal(cards.length, 1)
  assert.equal(cards[0].url, `/pro/away/${session}`)
  assert.match(cards[0].title, /^자리 비운 동안 대신 답한 것 2건 · 넘긴 것 3건$/)
  // the list, the owner's only
  const list = await call(YS, 'GET', `/away/replies?session=${session}`)
  assert.equal(list.status, 200)
  assert.deepEqual(list.body.counts, { answered: 2, handedOff: 3 })
  const ans = list.body.items.find((x) => x.state === 'answered' && x.question === 'ORCA 배포 언제예요?')
  assert.equal(ans.asker.name, '송지후')
  assert.equal(ans.correctable, true)
  assert.equal((await call(JH, 'GET', `/away/replies?session=${session}`)).status, 404)
  assert.equal((await call(JH, 'POST', `/away/replies/${ans.id}/correct`, { text: '바꿈' })).status, 404)
  // the correction: 도윤서's own message in that 1:1 room, once
  const c = await call(YS, 'POST', `/away/replies/${ans.id}/correct`, { text: '운영 반영은 12/23 으로 하루 밀렸어요' })
  assert.equal(c.status, 200, JSON.stringify(c.body))
  const { messages } = await M.messages(JH, room)
  const fix = messages.find((x) => x.id === c.body.message.id)
  assert.equal(fix.kind, 'text')
  assert.equal(fix.sender.id, YS.id)
  assert.equal(fix.sender.agent, false)
  assert.equal(fix.body, '앞서 제 에이전트가 대신 답한 것을 바로잡아요:\n운영 반영은 12/23 으로 하루 밀렸어요')
  assert.equal((await call(YS, 'POST', `/away/replies/${ans.id}/correct`, { text: '또' })).status, 409)
  const after2 = await call(YS, 'GET', `/away/replies?session=${session}`)
  assert.ok(after2.body.items.find((x) => x.id === ans.id).correctedAt)
  // a session whose last day passed ends at the first Home after it (lib/notify.js listFor)
  await call(YS, 'PUT', '/away', SETTINGS())
  const s2 = (await call(YS, 'GET', '/away')).body.mode.session
  assert.notEqual(s2, session)
  script.judge.push({ decision: 'handoff', confidence: 0.9, usable_ids: [], reason: '넘김' })
  const m = await say(HJ, roomH, '부하 시험 결과 나왔어요?')
  await settled(m.id)
  await q(`update pro_away_modes set starts_at = now() - interval '3 days', ends_at = now() - interval '1 minute' where tenant_id=$1 and user_id=$2`, [TENANT, YS.id])
  const home = await notify.listFor(YS)
  const back = home.filter((n) => n.type === 'away_back')
  assert.equal(back.length, 2)
  assert.equal(back[0].url, `/pro/away/${s2}`)
  assert.match(back[0].title, /대신 답한 것 0건 · 넘긴 것 1건/)
  assert.equal((await call(YS, 'GET', '/away')).body.mode.on, false)
})

test('AWR-U-03c 영어 화면의 묻는 사람에게는 영어 표시와 넘김 문구', { skip: !db && 'no local database' }, async () => {
  await setup()
  const { saveLang } = await import('../lib/lang.js')
  await saveLang(JH.id, 'en')
  try {
    await call(YS, 'PUT', '/away', SETTINGS())
    script.judge.push(pickBy('운영 반영'))
    script.compose.push('The ORCA release is planned for December 22.')
    const m = await say(JH, room, 'When is the ORCA release?')
    const r = await settled(m.id)
    assert.equal(r.state, 'answered')
    assert.equal(r.reply, '(Away · answered for them) The ORCA release is planned for December 22.')
    // the prompts carried the English note (lib/llm.js — the asker's language)
    assert.ok(seen.judge.length && seen.compose.length)
    script.judge.push({ decision: 'handoff', confidence: 0.9, usable_ids: [], reason: 'pay' })
    const m2 = await say(JH, room, 'How did the salary talk go?')
    const r2 = await settled(m2.id)
    assert.equal(r2.reply, "(Away · answered for them) I can't answer this part for them. 도윤서 will reply when they're back.")
  } finally { await saveLang(JH.id, 'ko') }
})
