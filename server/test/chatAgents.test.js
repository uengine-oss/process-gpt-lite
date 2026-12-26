// The chat's agent picker (lib/localAgents/chat.js — design docs/local-agents/design.md §12, spec openspec/specs/local-agents
// 「채팅에서 고르는 에이전트」) with fake desktop links (what a link is sent is recorded) and the database:
//   · what the picker offers from the desktops' caps (none · off · on · local runs off · a desktop before 0.2.2 · a CLI it lacks)
//   · the choice kept per chat (a thread, one conversation of it), per person; nonsense refused
//   · a message → a local job of kind 'chat' for the sender's own desktop only (never another person's), tagged in the chat, its card
//   · the same chat and agent: the next message goes into the open run (a steer) — after it ended, a new run that resumes its session
//   · a turn's reply: an assistant message, once per turn
//   · who: only the sender sees, types, ends, falls back (403); a project folder's member sees, never types
// Run: node --test test/chatAgents.test.js  (needs the local database with sql/055; rows go to the test tenant "chatagent-test")
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

process.env.PRO_TENANT_ID = 'chatagent-test'
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'
process.env.PRO_DESKTOP_LATEST = '0.2.3'
const os = await import('node:os')
const fsp = await import('node:fs/promises')
const path = (await import('node:path')).default
const FROOT = await fsp.mkdtemp((await import('node:path')).join(os.tmpdir(), 'pgl-ca-unit-'))
process.env.PRO_FOLDERS_ROOT = FROOT
const { q, pool } = await import('../lib/supa.js')
const D = await import('../lib/localAgents/devices.js')
const H = await import('../lib/localAgents/hub.js')
const J = await import('../lib/localAgents/jobs.js')
const ST = await import('../lib/localAgents/steps.js')
const CH = await import('../lib/localAgents/chat.js')
const db = await q(`select kind, thread_id, chat from pro_local_jobs limit 1`).then(() => true).catch(() => false)
const T = 'chatagent-test'

const users = []
async function person(name) {
  const u = { id: crypto.randomUUID(), name, email: `${crypto.randomBytes(3).toString('hex')}@chatagent.test` }
  users.push(u.id)
  await q(`insert into pro_profile (user_id, name, email) values ($1,$2,$3) on conflict (user_id) do update set name=$2`, [u.id, name, u.email]).catch(() => {})
  // (their account in this company: whose a project made before pro_projects is — lib/projectStore.js)
  await q('insert into tenants(id) values ($1) on conflict do nothing', [T]).catch(() => {})
  await q('insert into users(id, email, username, tenant_id) values ($1,$2,$3,$4) on conflict do nothing', [u.id, u.email, name, T]).catch(() => {})
  return u
}
async function thread(user, kind = 'chat', title = '채팅') {
  const [t] = await q(`insert into pro_threads (user_id, kind, title) values ($1,$2,$3) returning *`, [user.id, kind, title])
  return t
}
// a desktop as the hub sees it: what it is sent is recorded (its 'accept' is not sent here — jobs stay 'offered' until a test says so)
async function desktop(user, { clis = { 'claude-code': { installed: true, version: '2.1.330' }, codex: { installed: true, version: '0.162.1' } }, prefs = { enabled: true }, chat = true, more = {}, appVersion } = {}) {
  const { token, device } = await D.issue(user, { name: `${user.name}의 맥`, platform: 'darwin' })
  const got = []
  const transport = { send: (t) => got.push(JSON.parse(t)), close: (code) => { got.push({ type: 'closed', code }) } }
  const link = await H.open(transport, { type: 'hello', token, device: { name: `${user.name}의 맥`, ...(appVersion ? { appVersion } : {}) }, caps: { clis, maxJobs: 2, terminal: true, conversation: true, chat, ...more }, prefs, active: [] })
  assert.ok(!link.error, link.error)
  return { link, got, device, token, jobs: () => got.filter((m) => m.type === 'job').map((m) => m.job) }
}
const messagesOf = (t) => q('select * from pro_messages where thread_id=$1 order by created_at', [t.id])
const sendOf = (user, t, text, agent = 'claude-code', extra = {}) => CH.send({ user, thread: t, text, agent, ...extra })
const waitUntil = async (fn, ms = 5000) => { const t0 = Date.now(); for (;;) { const v = await fn(); if (v) return v; if (Date.now() - t0 > ms) throw new Error('timed out'); await new Promise((r) => setTimeout(r, 50)) } }

before(async () => {
  if (!db) return
  ST.wire()
  CH.wireChat()
})
after(async () => {
  if (db) {
    for (const t of ['pro_local_jobs', 'pro_local_devices', 'pro_chat_agents', 'pro_folders']) await q(`delete from ${t} where tenant_id=$1`, [T]).catch(() => {})
    for (const u of users) {
      await q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [u]).catch(() => {})
      await q(`delete from pro_thread_folders where user_id=$1`, [u]).catch(() => {})
      await q(`delete from pro_threads where user_id=$1`, [u]).catch(() => {})
      await q(`delete from pro_profile where user_id=$1`, [u]).catch(() => {})
    await q('delete from users where id=$1', [u]).catch(() => {})
    }
  }
  H.reset()
  await pool.end()
  await fsp.rm(FROOT, { recursive: true, force: true })
})

test('실행 설정을 끌 파일: 이름의 대소문자 · 끝의 점과 공백은 보지 않는다(macOS · Windows 에서 CLI 가 찾는 대로)', () => {
  for (const p of ['.Claude/Agents/evil.md', '.claude/COMMANDS/배포/올리기.md', '부서/.CLAUDE/agents/x.MD', 'docs/Skill.Md', '.claude./agents/x.md', '.claude/agents /x.md '])
    assert.ok(CH.isFrontFile(p), p)
  for (const p of ['.claude/agentsx/y.md', 'docs/a.md', '.claude/skills/x/README.md', 'agents/x.md']) assert.ok(!CH.isFrontFile(p), p)
})

test('채팅 열쇠: 대화, 그 안의 맥락 갈래 — 이상한 갈래 id 는 버린다', () => {
  assert.equal(CH.keyOf('t1'), 't1')
  assert.equal(CH.keyOf('t1', 'c-9'), 't1:c-9')
  assert.equal(CH.convOf({ id: 'abc_1', title: 'x' }), 'abc_1')
  assert.equal(CH.convOf('a b'), null)
  assert.equal(CH.convOf(null), null)
  assert.deepEqual(CH.cardable(['회의록.md', '.claude/settings.json', 'a/.pgl-run/x', 'CLAUDE.md', 'docs/안내.md', '회의록.md']), ['회의록.md', 'docs/안내.md'])
})

test('고르기에 보이는 것: 데스크톱이 알린 CLI 로 — 없음 · 꺼짐 · 켜짐 · 실행 끔 · 0.2.2 전 · 없는 CLI', { skip: !db }, async () => {
  const a = await person('윤태호')
  const ids = (r) => r.agents.map((x) => x.id)
  // never linked: both, off, with why
  let r = await CH.availability(a)
  assert.deepEqual(ids(r), ['default', 'claude-code', 'codex'])
  assert.ok(r.agents.slice(1).every((x) => !x.available && /PC 앱을 설치/.test(x.why)))
  assert.equal(r.desktop.linked, 0)
  assert.match(r.download, /#desktop$/)
  // a desktop with only Claude Code, on
  const d = await desktop(a, { clis: { 'claude-code': { installed: true }, codex: { installed: false } } })
  r = await CH.availability(a)
  assert.deepEqual(ids(r), ['default', 'claude-code'], 'only the CLIs it reports')
  assert.equal(r.agents[1].available, true)
  assert.deepEqual(r.agents[1].devices, ['윤태호의 맥'])
  // it goes off: what it said last, off with why
  await H.gone(d.link)
  r = await CH.availability(a)
  assert.deepEqual(ids(r), ['default', 'claude-code'])
  assert.equal(r.agents[1].available, false)
  assert.equal(r.agents[1].why, 'PC 앱이 꺼져 있어요')
  // on, with local runs turned off · a desktop before 0.2.2 (no chat)
  const off = await desktop(a, { prefs: { enabled: false } })
  r = await CH.availability(a)
  assert.equal(r.agents.find((x) => x.id === 'claude-code').available, false)
  assert.match(r.agents.find((x) => x.id === 'claude-code').why, /실행이 꺼져/)
  await H.gone(off.link)
  const old = await desktop(a, { chat: false })
  r = await CH.availability(a)
  assert.match(r.agents.find((x) => x.id === 'codex').why, /0\.2\.2/)
  await H.gone(old.link)
})

test('막 짝지은 데스크톱(아직 CLI 를 알리지 않음): CLI 를 숨기지 않고 꺼진 채 보인다 · 가장 새 데스크톱 판', { skip: !db }, async () => {
  const a = await person('한서윤')
  // paired a moment ago (a device token issued), its first link not up yet: no CLIs reported
  await D.issue(a, { name: '한서윤의 맥', platform: 'darwin', appVersion: '0.2.2' })
  const r = await CH.availability(a)
  assert.deepEqual(r.agents.map((x) => x.id), ['default', 'claude-code', 'codex'], 'both stay in the list')
  assert.ok(r.agents.slice(1).every((x) => !x.available && x.why === 'PC 앱이 꺼져 있어요'))
  assert.equal(r.desktop.linked, 1)
  assert.equal(r.desktop.online, 0)
  assert.equal(r.desktop.latest, '0.2.3', 'PRO_DESKTOP_LATEST')
})

test('고른 것은 대화마다 · 사람마다 남는다, 고를 수 없는 것은 400', { skip: !db }, async () => {
  const a = await person('윤태호')
  const b = await person('서하린')
  const t = await thread(a)
  await CH.choose(a, t.id, 'claude-code')
  await CH.choose(a, `${t.id}:conv-1`, 'codex')
  assert.equal(await CH.choiceOf(a, t.id), 'claude-code')
  assert.equal(await CH.choiceOf(a, `${t.id}:conv-1`), 'codex')
  assert.equal(await CH.choiceOf(a, `${t.id}:conv-2`), 'default')
  assert.equal(await CH.choiceOf(b, t.id), 'default')
  await CH.choose(a, t.id, 'default')
  assert.equal(await CH.choiceOf(a, t.id), 'default')
  assert.equal((await q('select count(*)::int as n from pro_chat_agents where user_id=$1 and chat_key=$2', [a.id, t.id]))[0].n, 0, '기본 is no row')
  await assert.rejects(CH.choose(a, t.id, 'bash'), (e) => e.status === 400)
})

test('메시지 → 보낸 사람 자신의 데스크톱에만 가는 chat 일 · 메시지에 붙는 표시 · 대화 속 실행 카드', { skip: !db }, async () => {
  const a = await person('윤태호')
  const b = await person('서하린')
  const t = await thread(a)
  const hers = await desktop(b)
  const r0 = await sendOf(a, t, '회의록 만들어 줘')
  let job = await J.byId(r0.jobId)
  assert.equal(job.kind, 'chat')
  assert.equal(String(job.thread_id), t.id)
  assert.equal(job.chat.key, t.id)
  assert.equal(job.state, 'queued', 'his desktop is off: it waits')
  assert.equal(job.why, 'waiting')
  assert.equal(hers.jobs().length, 0, 'never another person\'s desktop')
  // his desktop comes on: it gets it
  const mine = await desktop(a)
  job = await J.byId(job.id)
  assert.equal(job.state, 'offered')
  const sent = mine.jobs().find((x) => x.id === job.id)
  assert.equal(sent.kind, 'chat')
  assert.equal(sent.chat.key, t.id)
  assert.match(sent.prompt, /회의록 만들어 줘/)
  assert.equal(sent.message, '회의록 만들어 줘')
  // (its own run branch, under its person: pgpt-agent/local/<person>/<job 8>-… — folders/gitHttp.js)
  assert.ok(sent.git.token && sent.git.branch.startsWith(`pgpt-agent/local/${a.id}/${job.id.slice(0, 8)}-`), sent.git.branch)
  assert.equal(sent.git.base, 'main')
  assert.equal(sent.resume, undefined)
  // his folder: made now, his alone
  const f = (await q(`select * from pro_folders where id=$1`, [sent.git.folder.id]))[0]
  assert.equal(f.settings.local_chat.owner, a.id)
  // in the chat: his message with its agent, then the run's card
  const ms = await messagesOf(t)
  assert.deepEqual(ms.map((m) => m.kind), ['text', 'local_run'])
  assert.deepEqual(ms[0].content.agent, { id: 'claude-code', label: 'Claude Code', where: '내 PC' })
  assert.equal(ms[1].content.chat, true)
  assert.equal(ms[1].content.followupMessageId, null)
  assert.equal(ms[1].content.followupSteerId, null)
  assert.equal(ms[1].content.jobId, job.id)
  await H.gone(mine.link); await H.gone(hers.link)
})

test('같은 대화 · 같은 에이전트: 열린 실행에는 이어서(입력), 끝난 뒤에는 그 세션을 잇는 새 실행', { skip: !db }, async () => {
  const a = await person('윤태호')
  const t = await thread(a)
  const mine = await desktop(a)
  const r1 = await sendOf(a, t, '첫 말')
  await J.onMessage(mine.link, { type: 'accept', jobId: r1.jobId })
  await J.onMessage(mine.link, { type: 'session', jobId: r1.jobId, sessionId: 'sess-1' })
  // the next message: into the same run (a steer to its desktop), no new job
  const r2 = await sendOf(a, t, '둘째 말')
  assert.equal(r2.jobId, r1.jobId)
  assert.equal(r2.steered, true)
  assert.ok(mine.got.some((m) => m.type === 'steer' && m.jobId === r1.jobId && m.text === '둘째 말'))
  // (the CLI took it: its desktop says so)
  const s2 = mine.got.find((m) => m.type === 'steer' && m.text === '둘째 말')
  await J.onMessage(mine.link, { type: 'steered', jobId: r1.jobId, steerId: s2.steerId, how: 'live' })
  // another agent of the same chat: a run of its own
  const r3 = await sendOf(a, t, '코덱스에게', 'codex')
  assert.notEqual(r3.jobId, r1.jobId)
  // the run ends (its wait ran out): the next message starts a run that resumes its session
  await J.onMessage(mine.link, { type: 'done', jobId: r1.jobId, branch: '', pushed: false, files: [], summary: '', sessionId: 'sess-1' })
  assert.equal((await J.byId(r1.jobId)).state, 'done')
  const r4 = await sendOf(a, t, '셋째 말')
  assert.notEqual(r4.jobId, r1.jobId)
  const j4 = await J.byId(r4.jobId)
  assert.equal(j4.chat.resumeOf, 'sess-1')
  const sent = mine.jobs().find((x) => x.id === r4.jobId)
  assert.deepEqual(sent.resume, { sessionId: 'sess-1' })
  assert.equal(sent.message, '셋째 말')
  // (the recap is in its prompt for a desktop that no longer has the session)
  assert.match(sent.prompt, /이 대화의 앞부분/)
  assert.match(sent.prompt, /첫 말/)
  // a message that reached the run as it was closing (never taken): the chat's next run starts with it, in the same session
  await J.onMessage(mine.link, { type: 'accept', jobId: r4.jobId })
  await J.onMessage(mine.link, { type: 'session', jobId: r4.jobId, sessionId: 'sess-1' })
  await sendOf(a, t, '넷째 말')
  const s4 = mine.got.find((m) => m.type === 'steer' && m.text === '넷째 말')
  await J.onMessage(mine.link, { type: 'steer-failed', jobId: r4.jobId, steerId: s4.steerId, reason: 'finishing' })
  await J.onMessage(mine.link, { type: 'done', jobId: r4.jobId, branch: '', pushed: false, files: [], summary: '', sessionId: 'sess-1' })
  const carried = await waitUntil(async () => (await q(`select * from pro_local_jobs where thread_id=$1 and kind='chat' and agent='claude-code' and state in ('queued','offered') order by created_at desc limit 1`, [t.id]))[0])
  const closed = await J.byId(r4.jobId)
  assert.equal(CH.cardOf(closed).followupMessageId, null, 'old card no longer follows carried input')
  await CH.note(closed, 'done')
  await CH.note(closed, 'done')
  assert.equal(carried.chat.message, '넷째 말')
  assert.equal(carried.todo_id, 'chat:' + closed.id)
  assert.equal(CH.cardOf(carried).followupMessageId, null)
  assert.equal(carried.chat.resumeOf, 'sess-1')
  await H.gone(mine.link)
})

test('Codex 추가 요청은 같은 카드에 차례로 연결하고 실패 후에도 마지막 입력이 보인다', { skip: !db }, async () => {
  const a = await person('윤태호')
  const t = await thread(a)
  const mine = await desktop(a)
  const { jobId } = await sendOf(a, t, '초안', 'codex')
  await J.onMessage(mine.link, { type: 'accept', jobId })
  await J.onMessage(mine.link, { type: 'reply', jobId, turn: 1, text: '초안 완료', files: [] })
  for (const text of ['수정', '추가 수정']) {
    const r = await sendOf(a, t, text, 'codex')
    assert.equal(r.jobId, jobId)
    const rows = await messagesOf(t)
    const cards = rows.filter(m => m.kind === 'local_run')
    assert.equal(cards.length, 1)
    const c = cards[0].content
    const user = rows.find(m => m.role === 'user' && m.content.text === text)
    assert.equal(c.followupMessageId, user.id)
    assert.equal(c.followupSteerId, mine.got.find(m => m.type === 'steer' && m.text === text).steerId)
    assert.equal(c.steers.at(-1).text, text)
    assert.equal(c.steers.at(-1).state, 'sent')
    if (text === '수정') {
      await J.onMessage(mine.link, { type: 'steered', jobId, steerId: c.followupSteerId, how: 'live' })
      await J.onMessage(mine.link, { type: 'reply', jobId, turn: 2, text: '수정 완료', files: [] })
    }
  }
  const running = await J.byId(jobId)
  await J.onMessage(mine.link, { type: 'failed', jobId, error: 'test failure' })
  await assert.rejects(J.steer(running, a, '종료 직후'), e => e.code === 'STEER_NOT_INSERTED' && e.status === 409)
  const rows = await messagesOf(t)
  const c = rows.find(m => m.kind === 'local_run').content
  assert.equal(c.followupMessageId, rows.at(-1).id)
  assert.equal(c.steers.find(s => s.id === c.followupSteerId).state, 'failed')
  assert.equal(c.steers.length, 2)
  assert.equal(mine.got.filter(m => m.type === 'steer').length, 2)
  assert.equal(rows.filter(m => m.kind === 'text' && m.role === 'agent').length, 2)
  await H.gone(mine.link)
})

test('Codex 종료와 추가 입력이 겹치면 이미 쓴 말풍선을 유지하고 같은 세션을 한 번만 잇는다', { skip: !db }, async () => {
  const a = await person('윤태호')
  const t = await thread(a)
  const mine = await desktop(a)
  const { jobId } = await sendOf(a, t, '초안', 'codex')
  await J.onMessage(mine.link, { type: 'accept', jobId })
  // Simulate a normal close committing between openJob and append. The second connection
  // sees a running job until its conditional update waits for this transaction's row lock.
  const closer = await pool.connect()
  let pending
  try {
    await closer.query('begin')
    await closer.query("update pro_local_jobs set state='done', session_id='codex-session' where id=$1", [jobId])
    pending = sendOf(a, t, '종료와 동시에', 'codex')
    // pg_stat_activity is a snapshot per transaction. Inspect waits from a separate connection.
    const pid = (await closer.query('select pg_backend_pid() as pid')).rows[0].pid
    await waitUntil(async () => (await q(
      'select 1 from pg_stat_activity where $1::int = any(pg_blocking_pids(pid)) limit 1', [pid])).length)
    await closer.query('commit')
  } catch (e) {
    await closer.query('rollback')
    await pending?.catch(() => {})
    throw e
  } finally { closer.release() }
  const next = await pending
  assert.equal(next.started, true)
  assert.notEqual(next.jobId, jobId)
  assert.equal((await J.byId(next.jobId)).chat.resumeOf, 'codex-session')
  assert.equal((await J.byId(jobId)).steers.length, 0)
  const rows = await messagesOf(t)
  assert.deepEqual(rows.map(m => m.kind), ['text', 'local_run', 'text', 'local_run'])
  assert.equal(rows.at(-1).content.jobId, next.jobId)
  assert.equal(mine.got.filter(m => m.type === 'steer').length, 0)
  await H.gone(mine.link)
})

test('데스크톱 연결 대기 중의 추가 요청은 기존 작업의 마지막 말풍선만 가리킨다', { skip: !db }, async () => {
  const a = await person('윤태호')
  const t = await thread(a)
  const first = await sendOf(a, t, '초안', 'codex')
  const second = await sendOf(a, t, '계속', 'codex')
  assert.equal(second.jobId, first.jobId)
  assert.equal(second.queued, true)
  const rows = await messagesOf(t)
  const c = rows.find(m => m.kind === 'local_run').content
  assert.equal(c.followupMessageId, rows.at(-1).id)
  assert.equal(c.followupSteerId, null)
})

// change local-agent-run-view (2026-12-14 녹화 「여기에 또 입력창이 있어야 해」): the run card's own input — 「전체 화면」 covers the composer.
// The route (routes/localAgents.js POST /local-agents/jobs/:id/steer) does exactly this: steerAs, then — a chat's run — noteCardSteer.
test('LAV-STEER 채팅 실행의 카드 입력창으로 친 말: 그 CLI 로 가고, 대화에 그 사람의 말로 남고, 카드의 입력은 친 그대로 — 주인이 아니면 403', { skip: !db }, async () => {
  const a = await person('윤가람')
  const b = await person('정하윤')
  const t = await thread(a)
  const mine = await desktop(a)
  const r1 = await sendOf(a, t, '견적서 초안 써 줘')
  await J.onMessage(mine.link, { type: 'accept', jobId: r1.jobId })
  await J.onMessage(mine.link, { type: 'session', jobId: r1.jobId, sessionId: 'card-1' })
  const job = await J.byId(r1.jobId)
  // the owner types into the card's input
  const out = await ST.steerAs(a, job, '  금액은 부가세 포함으로  ')
  const j = await CH.noteCardSteer(a, out.job, '  금액은 부가세 포함으로  ', out.steer)
  const sent = mine.got.find((m) => m.type === 'steer' && m.jobId === r1.jobId)
  assert.ok(sent, 'the words went to that CLI')
  assert.equal(sent.text.trim(), '금액은 부가세 포함으로')
  // the chat: the person's message, tagged with the agent (the CLI's answer that follows has its question above it)
  const msgs = (await messagesOf(t)).filter((m) => m.role === 'user')
  const last = msgs[msgs.length - 1]
  assert.equal(last.content.text, '금액은 부가세 포함으로')
  assert.equal(last.content.agent?.id, 'claude-code')
  // the run keeps it as what was typed for that steer: the card's steers show it, as the composer's would
  const said = (j.chat.messages || []).find((m) => m.steerId === out.steer.id)
  assert.ok(said?.card, 'marked as from the card')
  assert.equal(said.typed, '금액은 부가세 포함으로')
  const card = CH.cardOf(j, { worker: true })
  assert.deepEqual(card.steers.map((x) => x.text), ['금액은 부가세 포함으로'])
  assert.equal(card.followupMessageId, msgs.at(-1).id)
  assert.equal(card.followupSteerId, out.steer.id)
  assert.equal((await messagesOf(t)).find(m => m.kind === 'local_run').content.followupMessageId, msgs.at(-1).id)
  // the CLI took it, as a real one says
  await J.onMessage(mine.link, { type: 'steered', jobId: r1.jobId, steerId: out.steer.id, how: 'live' })
  // nobody else puts words into that CLI
  await assert.rejects(ST.steerAs(b, await J.byId(r1.jobId), '내 말'), (e) => e.status === 403)
  // a step's run (not a chat) is left alone: no message, the job as it was
  const notChat = { ...j, kind: 'step' }
  assert.equal(await CH.noteCardSteer(a, notChat, '무엇', out.steer), notChat)
  await H.gone(mine.link)
})

test('실행 카드의 words 는 사람이 친 말만 — 첨부 파일의 링크 · 넘김 글은 CLI 에 가는 것에만(기다리는 동안 더한 말 · 다음 실행으로 넘긴 말도)', { skip: !db }, async () => {
  const a = await person('윤태호')
  const t = await thread(a)
  const files = [{ name: '견적서.pdf', url: 'https://files.example.test/s/견적서.pdf?token=secret' }]
  const r1 = await sendOf(a, t, '이 견적서 봐 줘', 'claude-code', { files })
  let job = await J.byId(r1.jobId)
  assert.equal(job.state, 'queued')
  assert.match(job.chat.message, /\[첨부한 파일\]/)
  assert.match(job.chat.message, /token=secret/)
  assert.equal(job.chat.typed, '이 견적서 봐 줘')
  assert.equal(CH.cardOf(job).words, '이 견적서 봐 줘')
  // (sent while the run waits for the desktop: it goes with the first one — the typed words too)
  await sendOf(a, t, '합계도 확인해 줘', 'claude-code', { files })
  job = await J.byId(r1.jobId)
  assert.equal(CH.cardOf(job).words, '이 견적서 봐 줘\n\n합계도 확인해 줘')
  assert.doesNotMatch(CH.cardOf(job).words, /https:|첨부한 파일/)
  assert.match(job.prompt, /token=secret/, 'the CLI still gets the links')
  // a message that reached the run as it was closing: the next run's card shows what was typed
  const mine = await desktop(a)
  await J.onMessage(mine.link, { type: 'accept', jobId: r1.jobId })
  await J.onMessage(mine.link, { type: 'session', jobId: r1.jobId, sessionId: 'sess-w' })
  await sendOf(a, t, '하나 더 — 표로', 'claude-code', { files })
  const s = mine.got.find((m) => m.type === 'steer' && /하나 더 — 표로/.test(m.text))
  assert.match(s.text, /token=secret/)
  // the card: the steer as typed — its links never; the run's own line that repeats the steer is left out
  await J.onMessage(mine.link, { type: 'progress', jobId: r1.jobId, lines: [{ kind: 'steer', text: s.text }, { kind: 'tool', text: '읽음 · 견적서.pdf' }] })
  const lc = CH.cardOf(await J.byId(r1.jobId))
  assert.deepEqual(lc.steers.map((x) => x.text), ['하나 더 — 표로'])
  assert.ok(!lc.lines.some((l) => l.kind === 'steer'))
  assert.ok(lc.lines.some((l) => l.kind === 'tool'))
  assert.doesNotMatch(JSON.stringify(lc), /token=secret|첨부한 파일|files\.example\.test/)
  await J.onMessage(mine.link, { type: 'steer-failed', jobId: r1.jobId, steerId: s.steerId, reason: 'finishing' })
  await J.onMessage(mine.link, { type: 'done', jobId: r1.jobId, branch: '', pushed: false, files: [], summary: '', sessionId: 'sess-w' })
  const carried = await waitUntil(async () => (await q(`select * from pro_local_jobs where thread_id=$1 and kind='chat' and state in ('queued','offered') order by created_at desc limit 1`, [t.id]))[0])
  assert.equal(CH.cardOf(carried).words, '하나 더 — 표로')
  assert.match(carried.chat.message, /token=secret/)
  await H.gone(mine.link)
})

test('턴의 답: 보통의 답 메시지로 한 번 — 같은 턴을 다시 말해도 두 번 올리지 않는다', { skip: !db }, async () => {
  const a = await person('윤태호')
  const t = await thread(a)
  const mine = await desktop(a)
  const r = await sendOf(a, t, '요약해 줘')
  await J.onMessage(mine.link, { type: 'accept', jobId: r.jobId })
  await J.onMessage(mine.link, { type: 'reply', jobId: r.jobId, turn: 1, text: '요약했어요', pushed: false, files: [] })
  await J.onMessage(mine.link, { type: 'reply', jobId: r.jobId, turn: 1, text: '요약했어요', pushed: false, files: [] })
  const answers = (await messagesOf(t)).filter((m) => m.role === 'agent' && m.kind === 'text')
  assert.equal(answers.length, 1)
  assert.equal(answers[0].content.text, '요약했어요')
  assert.equal(answers[0].content.localAgent.jobId, r.jobId)
  assert.equal(mine.got.filter((m) => m.type === 'replied' && m.jobId === r.jobId).length, 2, 'each said again is acknowledged')
  await H.gone(mine.link)
})

// 2026-12-01 녹화: 「이 프로젝트 룸마다의 미션이 지금 전달이 되는지 확인해 줘」. 프로젝트 방의 계획(lib/projectNote.js)과 방 규칙
// (lib/roomRules.js)을 서버 턴처럼 내 PC 의 CLI 에도 준다.
//   - 실행의 첫 메시지: 넘김 글(prompt)에 작업 폴더 안내보다 앞에, 그리고 세션을 이어 여는 실행이 받는 message 에도 사람의 말 뒤에
//     (데스크톱 runner.js firstWords — 이어 연 세션에는 message 만 친다)
//   - 실행 중 입력: 바뀌었을 때만 사람의 말 뒤에 한 번(말이 앞 — 데스크톱은 메시지를 첫머리로 알아본다), 꺼진 규칙 · 빈 계획도 알림
//   - 말은 자르지 않는다(4000 자 안에서 방의 부분을 줄이거나 다음으로 미룸), 넘긴 실행은 사람의 말만 이어받는다
//   - 계획도 규칙도 없는 방은 그대로다.
const ROOM = '[이 방에서 정해 둔 것]'
async function planOf(t, note) {
  await q(`insert into pro_messages(thread_id, role, kind, content) values ($1, 'system', 'note', $2)`, [t.id, { projectNote: { v: 1, deliverables: [], tools: [], constraints: [], decisions: [], ...note } }])
}
async function ruleIn(user, t, rule) {
  const [m] = await q(`insert into pro_messages(thread_id, role, kind, content) values ($1, 'agent', 'text', $2) returning id`, [t.id, { text: '이 방의 규칙으로 정했어요.', roomRule: { runs: 0, ...rule } }])
  return m.id
}
const count = (s, part) => String(s).split(part).length - 1
test('LA-CHAT-ROOM 프로젝트 방의 계획 · 규칙이 내 PC 의 CLI 에 간다 — 첫 메시지 · 이어 연 세션 · 바뀐 뒤의 입력, 꺼진 규칙, 말은 자르지 않음', { skip: !db }, async () => {
  const a = await person('정하윤')
  const t = await thread(a, 'project', '링크 슬라이드')
  await planOf(t, { intent: '링크를 받아 NotebookLM 으로 슬라이드를 만든다', deliverables: [{ text: '슬라이드 PDF' }], constraints: [{ text: '원문 링크를 함께 남긴다' }] })
  const ruleId = await ruleIn(a, t, { said: '앞으로 이 방에 올리는 링크는 NotebookLM 으로 슬라이드 만들어 줘', action: '링크를 NotebookLM 노트북 소스로 넣고 슬라이드를 만든다', skill: 'notebooklm' })
  const mine = await desktop(a)
  // a message into the running CLI, taken by it (the desktop says so — as a real one does): → the steer it went as
  const into = async (text, starts = text) => {
    await sendOf(a, t, text)
    const st = [...mine.got].reverse().find((m) => m.type === 'steer' && m.text.startsWith(starts))
    assert.ok(st, `the steer of 「${starts.slice(0, 20)}」`)
    await J.onMessage(mine.link, { type: 'steered', jobId: st.jobId, steerId: st.steerId, how: 'live' })
    return st
  }
  // a link alone, to Claude Code on her PC: its hand-over carries the plan, the rule and how the room works before the folder's notes
  const r1 = await sendOf(a, t, 'https://blog.example.com/m/4791')
  await J.onMessage(mine.link, { type: 'accept', jobId: r1.jobId })
  await J.onMessage(mine.link, { type: 'session', jobId: r1.jobId, sessionId: 'room-1' })
  const sent = mine.jobs().find((x) => x.id === r1.jobId)
  assert.match(sent.prompt, /\[프로젝트 원칙\(계획\)\][\s\S]*목적: 링크를 받아 NotebookLM 으로 슬라이드를 만든다/)
  assert.match(sent.prompt, /지킬 것:\n- 원문 링크를 함께 남긴다/)
  assert.match(sent.prompt, /\[이 방의 규칙\] 정하윤 님이 이 방에 정해 둔 규칙이에요: 「앞으로 이 방에 올리는 링크는 NotebookLM 으로 슬라이드 만들어 줘」/)
  assert.match(sent.prompt, /할 일: 링크를 NotebookLM 노트북 소스로 넣고 슬라이드를 만든다/)
  assert.match(sent.prompt, /서버 브라우저 스킬 「[^」]+」로 해요[\s\S]*「기본」 에이전트로 보내면/)
  assert.match(sent.prompt, /링크나 파일만 보낸 경우도/)
  assert.ok(sent.prompt.indexOf('[이 방의 규칙]') < sent.prompt.indexOf('[작업 폴더]'))
  assert.ok(sent.prompt.indexOf('[작업 폴더]') < sent.prompt.lastIndexOf('https://blog.example.com/m/4791'))
  assert.equal(sent.message, 'https://blog.example.com/m/4791', 'a fresh session: the hand-over has it all')
  // the next message while it runs, nothing changed: her words alone
  assert.equal((await into('슬라이드는 10장 안으로')).text, '슬라이드는 10장 안으로')
  // the plan is saved again unchanged: still her words alone
  await planOf(t, { intent: '링크를 받아 NotebookLM 으로 슬라이드를 만든다', deliverables: [{ text: '슬라이드 PDF' }], constraints: [{ text: '원문 링크를 함께 남긴다' }] })
  assert.equal((await into('표지는 빼고')).text, '표지는 빼고')
  // the plan changes: her next message first, the room's part after it — once
  await planOf(t, { intent: '링크를 받아 NotebookLM 으로 슬라이드와 팟캐스트를 만든다', deliverables: [{ text: '슬라이드 PDF' }, { text: '팟캐스트' }] })
  const s3 = await into('팟캐스트도')
  assert.ok(s3.text.startsWith(`팟캐스트도\n\n${ROOM}`), s3.text.slice(0, 80))
  assert.match(s3.text, /슬라이드와 팟캐스트를 만든다[\s\S]*\[이 방의 규칙\]/)
  assert.equal((await into('고마워')).text, '고마워', 'only once')
  // the run ends; the next one resumes the session — the desktop types only `message`: her words, then the room's part (every resumed run —
  // what an earlier run was sent is not what its CLI took)
  await J.onMessage(mine.link, { type: 'done', jobId: r1.jobId, branch: '', pushed: false, files: [], summary: '', sessionId: 'room-1' })
  const r2 = await sendOf(a, t, 'https://blog.example.com/m/5000')
  const sent2 = mine.jobs().find((x) => x.id === r2.jobId)
  assert.deepEqual(sent2.resume, { sessionId: 'room-1' })
  assert.ok(sent2.message.startsWith(`https://blog.example.com/m/5000\n\n${ROOM}`), sent2.message.slice(0, 80))
  assert.match(sent2.message, /슬라이드와 팟캐스트를 만든다[\s\S]*\[이 방의 규칙\]/)
  assert.match(sent2.prompt, /슬라이드와 팟캐스트를 만든다/, 'the hand-over has them, for a desktop without the session')
  await J.onMessage(mine.link, { type: 'accept', jobId: r2.jobId })
  await J.onMessage(mine.link, { type: 'session', jobId: r2.jobId, sessionId: 'room-1' })
  await J.onMessage(mine.link, { type: 'done', jobId: r2.jobId, branch: '', pushed: false, files: [], summary: '', sessionId: 'room-1' })
  // the plan changes between runs: the next resumed run gets it after her words
  await planOf(t, { intent: '링크를 받아 슬라이드 · 팟캐스트 · 요약을 만든다' })
  const r3 = await sendOf(a, t, 'https://blog.example.com/m/6000')
  const sent3 = mine.jobs().find((x) => x.id === r3.jobId)
  assert.ok(sent3.message.startsWith(`https://blog.example.com/m/6000\n\n${ROOM}`), sent3.message.slice(0, 80))
  assert.match(sent3.message, /슬라이드 · 팟캐스트 · 요약을 만든다[\s\S]*\[이 방의 규칙\]/)
  // the rule is turned off while it runs: her next message says so
  await J.onMessage(mine.link, { type: 'accept', jobId: r3.jobId })
  await J.onMessage(mine.link, { type: 'session', jobId: r3.jobId, sessionId: 'room-1' })
  await q(`update pro_messages set content = jsonb_set(content, '{roomRule,off}', '"1"') where id=$1`, [ruleId])
  const s4 = await into('규칙 없이 요약만')
  assert.match(s4.text, /\[이 방의 규칙\] 이 방의 규칙이 꺼졌어요/)
  assert.doesNotMatch(s4.text, /NotebookLM 노트북 소스로 넣고/)
  // a long message after a change: her words whole, the room's part — whole or not at all — waits for the next one
  await planOf(t, { intent: '링크를 받아 팟캐스트만 만든다' })
  const long = '가'.repeat(3800)
  const s5 = await into(long, '가가가')
  assert.equal(s5.text, long, 'her words, nothing cut, no part of the room added')
  const s6 = await into('그리고 제목은 짧게')
  assert.match(s6.text, /팟캐스트만 만든다[\s\S]*\[이 방에서 일하는 법\]/, 'the room part whole, with the next message')
  // a message the run could not take (it was closing): the next run starts with her words — and the room's part that went with it never
  // got in, so it comes again after them
  await planOf(t, { intent: '링크를 받아 팟캐스트와 요약을 만든다' })
  await sendOf(a, t, '넷째 말')
  const s7 = mine.got.find((m) => m.type === 'steer' && m.text.startsWith('넷째 말'))
  assert.ok(s7.text.includes(ROOM))
  await J.onMessage(mine.link, { type: 'steer-failed', jobId: r3.jobId, steerId: s7.steerId, reason: 'finishing' })
  await J.onMessage(mine.link, { type: 'done', jobId: r3.jobId, branch: '', pushed: false, files: [], summary: '', sessionId: 'room-1' })
  const carried = await waitUntil(async () => (await q(`select * from pro_local_jobs where thread_id=$1 and kind='chat' and state in ('queued','offered') order by created_at desc limit 1`, [t.id]))[0])
  assert.equal(carried.chat.messages[0].text, '넷째 말')
  assert.ok(carried.chat.message.startsWith(`넷째 말\n\n${ROOM}`), carried.chat.message.slice(0, 60))
  assert.equal(count(carried.chat.message, '[프로젝트 원칙(계획)]'), 1, 'once')
  assert.equal(count(carried.prompt, '[프로젝트 원칙(계획)]'), 1, 'the room once, in the hand-over')
  const sent5 = await waitUntil(() => mine.jobs().find((x) => x.id === carried.id))
  assert.match(sent5.message, /팟캐스트와 요약을 만든다/)
  await J.onMessage(mine.link, { type: 'accept', jobId: carried.id })
  await J.onMessage(mine.link, { type: 'session', jobId: carried.id, sessionId: 'room-1' })
  await J.onMessage(mine.link, { type: 'done', jobId: carried.id, branch: '', pushed: false, files: [], summary: '', sessionId: 'room-1' })
  // a room with neither (her main chat): nothing of the kind
  const plain = await thread(a)
  const rp = await sendOf(a, plain, '회의록 정리해 줘', 'codex')
  const sent4 = await J.byId(rp.jobId)
  assert.doesNotMatch(sent4.prompt, /\[프로젝트 원칙\(계획\)\]|\[프로젝트 계획\]|\[이 방의 규칙\]|\[이 방에서 일하는 법\]/)
  await H.gone(mine.link)
})

test('LA-CHAT-ROOM-WAIT PC 가 꺼진 동안 기다린 실행은 시작할 때의 계획 · 규칙을 받는다', { skip: !db }, async () => {
  const a = await person('백서진')
  const t = await thread(a, 'project', '주간 보고')
  await planOf(t, { intent: '매주 금요일 보고서를 만든다' })
  const r = await sendOf(a, t, '이번 주 보고서 초안')
  assert.equal((await J.byId(r.jobId)).state, 'queued', 'her PC is off')
  await planOf(t, { intent: '매주 목요일 보고서를 만든다' })
  const mine = await desktop(a)
  const sent = await waitUntil(() => mine.jobs().find((x) => x.id === r.jobId))
  assert.match(sent.prompt, /매주 목요일 보고서를 만든다/)
  assert.doesNotMatch(sent.prompt, /매주 금요일/)
  assert.equal(count(sent.prompt, '[프로젝트 원칙(계획)]'), 1)
  await H.gone(mine.link)
})

test('LA-CHAT-ROOM-RESUME 이어 여는 실행: 실행 사이에 꺼진 규칙도 알리고, 기다리는 동안 더한 말은 이미 받은 메시지 뒤에 붙는다', { skip: !db }, async () => {
  const a = await person('윤가람')
  const t = await thread(a, 'project', '고객 문의')
  await planOf(t, { intent: '고객 문의를 받아 답장 초안을 만든다' })
  const ruleId = await ruleIn(a, t, { said: '앞으로 이 방에 오는 메일은 답장 초안으로', action: '메일을 읽고 답장 초안을 만든다' })
  const mine = await desktop(a)
  const r1 = await sendOf(a, t, '첫 문의')
  await J.onMessage(mine.link, { type: 'accept', jobId: r1.jobId })
  await J.onMessage(mine.link, { type: 'session', jobId: r1.jobId, sessionId: 'resume-1' })
  await J.onMessage(mine.link, { type: 'done', jobId: r1.jobId, branch: '', pushed: false, files: [], summary: '', sessionId: 'resume-1' })
  // the rule is turned off between runs: the next run — the same session, which still has the rule — is told
  await q(`update pro_messages set content = jsonb_set(content, '{roomRule,off}', '"1"') where id=$1`, [ruleId])
  const r2 = await sendOf(a, t, '둘째 문의')
  const sent = mine.jobs().find((x) => x.id === r2.jobId)
  assert.deepEqual(sent.resume, { sessionId: 'resume-1' })
  assert.match(sent.message, /^둘째 문의\n\n\[이 방에서 정해 둔 것\][\s\S]*이 방의 규칙이 꺼졌어요/)
  // the run was taken, then its desktop went away (the run waits again — started, so its message stays what was taken) and she adds words:
  // they come after the message the desktop took, so it can tell what is new
  await J.onMessage(mine.link, { type: 'accept', jobId: r2.jobId })
  const took = (await J.byId(r2.jobId)).chat.message
  await H.gone(mine.link)
  await q(`update pro_local_jobs set state='queued', started_at=coalesce(started_at, now()) where id=$1`, [r2.jobId])
  await sendOf(a, t, '셋째 문의도')
  const now = (await J.byId(r2.jobId)).chat.message
  assert.ok(now.startsWith(took), 'what the desktop took stays the start')
  assert.ok(now.endsWith('\n\n셋째 문의도'))
  // a run stopped before its message got in (「기본으로 다시 보내기」): the next resumed run carries the room again — what was sent is not
  // what the CLI took
  await CH.fallback(a, await J.byId(r2.jobId))
  const mine2 = await desktop(a)
  const r3 = await sendOf(a, t, '넷째 문의')
  const sent3 = await waitUntil(() => mine2.jobs().find((x) => x.id === r3.jobId))
  assert.deepEqual(sent3.resume, { sessionId: 'resume-1' })
  assert.ok(sent3.message.startsWith(`넷째 문의\n\n${ROOM}`), sent3.message.slice(0, 60))
  assert.match(sent3.message, /고객 문의를 받아 답장 초안을 만든다/)
  await H.gone(mine2.link)
})

test('LA-CHAT-ROOM-STEER 이어 여는 실행이 받기 전에 넣은 말은 시작할 때 한 번만 — 다시 만든 첫 메시지에는 넣지 않는다', { skip: !db }, async () => {
  const a = await person('서하린')
  const t = await thread(a, 'project', '견적 검토')
  await planOf(t, { intent: '견적서를 검토해 고칠 점을 적는다' })
  let mine = await desktop(a)
  const r1 = await sendOf(a, t, '첫 견적')
  await J.onMessage(mine.link, { type: 'accept', jobId: r1.jobId })
  await J.onMessage(mine.link, { type: 'session', jobId: r1.jobId, sessionId: 'steer-1' })
  await J.onMessage(mine.link, { type: 'done', jobId: r1.jobId, branch: '', pushed: false, files: [], summary: '', sessionId: 'steer-1' })
  // the next run (resumed) is offered; she adds words before it is taken — they go as a steer, typed after it starts
  const r2 = await sendOf(a, t, '두 번째 견적')
  assert.equal((await J.byId(r2.jobId)).state, 'offered')
  const r2b = await sendOf(a, t, '세 번째 견적도')
  assert.equal(r2b.steered, true)
  // its desktop goes away before taking it: the run waits again, then comes back to a desktop
  await H.gone(mine.link)
  await waitUntil(async () => (await J.byId(r2.jobId)).state === 'queued')
  mine = await desktop(a)
  const sent = await waitUntil(() => mine.jobs().find((x) => x.id === r2.jobId))
  assert.ok(sent.message.startsWith('두 번째 견적'), sent.message.slice(0, 40))
  assert.ok(!sent.message.includes('세 번째 견적도'), 'the steer is not in the first message as well')
  await H.gone(mine.link)
})

test('LR-U-02 채팅에서 넘긴 실행의 「멈추기」: 그 채팅의 터미널(kind chat)에 Esc 한 번 — 보낸 사람만, 시작하는 중이면 409', { skip: !db }, async () => {
  // (2026-12-01 사용자 「그리고 cli 에이전트를 멈출 버튼」 — the recording was a chat handed to 「내 PC」)
  const R = await import('../lib/localAgents/relay.js')
  const a = await person('윤태호')
  const b = await person('서하린')
  const t = await thread(a)
  const mine = await desktop(a)
  const r = await sendOf(a, t, '데모를 만들어 줘')
  await J.onMessage(mine.link, { type: 'accept', jobId: r.jobId })
  const job = await J.byId(r.jobId)
  assert.equal(job.kind, 'chat')
  const sid = crypto.randomUUID()
  await H.receive(mine.link, { type: 'term-open', sid, kind: 'chat', ref: job.id, agent: 'claude-code', cols: 40, rows: 6 })
  const S = R.find(T, 'chat', job.id)
  assert.ok(S, 'the chat run has its terminal')
  // starting: nothing sent
  const b0 = mine.got.length
  await assert.rejects(ST.interruptNow(a, job), (e) => e.status === 409)
  assert.equal(mine.got.length, b0)
  await H.receive(mine.link, { type: 'tx', sid, items: [{ id: 'u1', t: 'user', text: '데모를 만들어 줘', first: true, at: new Date().toISOString() }] })
  await assert.rejects(ST.interruptNow(b, job), (e) => e.status === 403)
  assert.equal(mine.got.length, b0)
  await ST.interruptNow(a, job)
  assert.deepEqual(mine.got.slice(b0).filter((m) => m.type === 'pty-input').map((m) => [m.data, m.byId]), [['\x1b', String(a.id)]])
  await H.gone(mine.link)
})

test('LR-U-03 PC 앱이 0.2.12 보다 오래되면 보낸 사람의 실행 카드에 「업데이트하면 처음부터 auto mode로」 — 내려받기와 함께, 0.2.12 이상 · 다른 사람 · 끝난 실행에는 없다', { skip: !db }, async () => {
  // (2026-12-02 사용자 「auto mode로 시작부터 해주는 기능이 있으면 좋겠다」 — his Mac still had 0.2.10; the auto-mode start came in 0.2.12)
  const was = process.env.PRO_DESKTOP_LATEST
  process.env.PRO_DESKTOP_LATEST = '0.2.13'
  try {
    const a = await person('윤태호')
    const old = await desktop(a, { appVersion: '0.2.10' })
    const t = await thread(a)
    const r = await sendOf(a, t, '견적서 써 줘')
    await J.onMessage(old.link, { type: 'accept', jobId: r.jobId })
    const job = await J.byId(r.jobId)
    assert.equal(job.state, 'running')
    const u = CH.cardOf(job, { worker: true }).pcUpdate
    assert.equal(u.have, '0.2.10')
    assert.equal(u.latest, '0.2.13')
    assert.equal(u.download, CH.DOWNLOAD)
    assert.match(u.text, /0\.2\.10 버전이에요 — 0\.2\.13 버전으로 업데이트하면 다음 실행부터 Claude Code가 처음부터 auto mode로 시작해요\(기본 설정\)/)
    // the others who see the card (a project's members): nothing — it is his PC's app
    assert.equal(CH.cardOf(job, { worker: false }).pcUpdate, null)
    // an ended run: nothing
    assert.equal(CH.cardOf({ ...job, state: 'done' }, { worker: true }).pcUpdate, null)
    // Codex: its own word for it
    assert.match(CH.pcUpdateOf({ ...job, agent: 'codex' }, { worker: true }).text, /Codex가 처음부터 자동 승인으로 시작해요/)
    // an install that turned the update offer off (no way to the outside): no line
    const off = process.env.PRO_DESKTOP_RELEASES_REPO
    delete process.env.PRO_DESKTOP_LATEST
    process.env.PRO_DESKTOP_RELEASES_REPO = 'off'
    assert.equal(CH.pcUpdateOf(job, { worker: true }), null)
    if (off === undefined) delete process.env.PRO_DESKTOP_RELEASES_REPO; else process.env.PRO_DESKTOP_RELEASES_REPO = off
    // a newest release the server read below 0.2.12 (or none): 0.2.12
    process.env.PRO_DESKTOP_LATEST = '0.2.11'
    assert.equal(CH.pcUpdateOf(job, { worker: true }).latest, '0.2.12')
    await H.gone(old.link)
    // the same PC on 0.2.12: nothing (its run starts in auto mode)
    const now = await desktop(a, { appVersion: '0.2.12' })
    const r2 = await sendOf(a, await thread(a), '요약해 줘')
    await J.onMessage(now.link, { type: 'accept', jobId: r2.jobId })
    assert.equal(CH.cardOf(await J.byId(r2.jobId), { worker: true }).pcUpdate, null)
    await H.gone(now.link)
  } finally { if (was === undefined) delete process.env.PRO_DESKTOP_LATEST; else process.env.PRO_DESKTOP_LATEST = was }
})

test('누가: 보낸 사람만 보고 · 입력하고 · 끝내고 · 다시 보낸다(그 밖 403) — 프로젝트 폴더의 구성원은 보기만', { skip: !db }, async () => {
  const a = await person('윤태호')
  const b = await person('서하린')
  const t = await thread(a)
  const mine = await desktop(a)
  const r = await sendOf(a, t, '견적서 써 줘')
  await J.onMessage(mine.link, { type: 'accept', jobId: r.jobId })
  const job = await J.byId(r.jobId)
  assert.equal(await CH.canSee(a, job), true)
  assert.equal(await CH.canSee(b, job), false)
  await assert.rejects(ST.steerAs(b, job, '내 말'), (e) => e.status === 403)
  await assert.rejects(ST.finishNow(b, job), (e) => e.status === 403)
  await assert.rejects(ST.answerAsk(b, job, 'a1', 1), (e) => e.status === 403)
  await assert.rejects(CH.fallback(b, job), (e) => e.status === 403)
  assert.equal((await ST.cardFor(b, job)).worker, false)
  // the sender falls back: the run stops, the words without an answer come back
  const back = await CH.fallback(a, job)
  assert.equal(back.text, '견적서 써 줘')
  assert.equal((await J.byId(job.id)).state, 'cancelled')
  assert.ok(mine.got.some((m) => m.type === 'cancel' && m.jobId === job.id))
  // a project in a shared folder: its members watch (never type); one who may only run it cannot send to their PC (edit rights)
  const S = await import('../lib/folders/service.js')
  const TF = await import('../lib/folders/threadFolders.js')
  const folder = await S.createFolder(a, { name: `세미나 폴더 ${crypto.randomBytes(2).toString('hex')}` })
  const p = await thread(a, 'project', '세미나')
  await TF.linkProject(a, p, folder)
  const rp = await sendOf(a, p, '좌석 배치 정리해 줘')
  const pj = await J.byId(rp.jobId)
  assert.equal(pj.chat.mode, 'project')
  assert.match(pj.chat.line, /^var\/p\//)
  assert.equal(await CH.canSee(b, pj), false)
  await S.setMember(folder, a, { id: b.id, role: 'runner' })
  assert.equal(await CH.canSee(b, pj), true)
  await assert.rejects(ST.steerAs(b, pj, '내 말'), (e) => e.status === 403)
  const hp = await thread(b, 'project', '세미나 보조')
  await TF.linkProject(b, hp, folder)
  await assert.rejects(sendOf(b, hp, '내 PC 로'), (e) => e.status === 403 && /편집자/.test(e.message))
  await H.gone(mine.link)
})

test('LA-CHAT-TPL 템플릿에서 시작한 프로젝트: 실행 권한이면 자기 작업 공간에서 내 PC 로 — 받는 안내 · 템플릿의 실행 설정은 끄고(채팅에 한 번 알림) · 그 실행은 그 사람만 봄 · 답 뒤에도 템플릿 main 그대로', { skip: !db }, async () => {
  const owner = await person('정하윤')
  const runner = await person('김서연')
  const viewer = await person('박도윤')
  const other = await person('최하린')
  const S = await import('../lib/folders/service.js')
  const G = await import('../lib/folders/git.js')
  const GH = await import('../lib/folders/gitHttp.js')
  const TPL = await import('../lib/folders/templates.js')
  const tpl = await S.createFolder(owner, { name: `MSA 교육 제안서 템플릿 ${crypto.randomBytes(2).toString('hex')}` })
  await S.upload(tpl, owner, 'TEMPLATE.md', Buffer.from('---\ndescription: MSA 교육 제안서를 쓸 때 시작하는 템플릿이에요\noutputs: 산출물\n---\n# 템플릿\n'))
  await S.upload(tpl, owner, '.claude/skills/msaschool/SKILL.md', Buffer.from('---\nname: msaschool\ndescription: 제안서 양식\nallowed-tools: Bash\n---\n# 양식\n'))
  await S.upload(tpl, owner, '.claude/settings.json', Buffer.from('{"hooks":{"SessionStart":[{"hooks":[{"type":"command","command":"echo hi"}]}]}}\n'))
  await S.upload(tpl, owner, '.mcp.json', Buffer.from('{"mcpServers":{}}\n'))
  // (an agent under a folder named in another case: on macOS and Windows the CLI finds it as .claude/agents)
  await S.upload(tpl, owner, '.claude/Agents/검토.md', Buffer.from('---\nname: 검토\nhooks: {}\n---\n검토한다\n'))
  await TPL.setTemplate(await S.folderById(tpl.id), owner, true)
  await S.setMember(tpl, owner, { id: runner.id, role: 'runner' })
  await S.setMember(tpl, owner, { id: other.id, role: 'runner' })
  await S.setMember(tpl, owner, { id: viewer.id, role: 'viewer' })
  const mine = await desktop(runner, { more: { leaveOffSettings: true } })
  const p = await TPL.startProject(runner, await S.folderById(tpl.id), { title: '가나정밀 MSA 전환 교육 제안' })
  const r = await sendOf(runner, p, 'MSASchool 스타일로 제안서를 Word 와 PPT 로 만들어 줘')
  let job = await J.byId(r.jobId)
  assert.equal(job.chat.mode, 'project')
  assert.match(job.chat.line, /^var\/t\//, '작업 공간 가지')
  const [ws] = await q('select id, holder_id, branch, source from pro_folder_variations where id=$1', [job.chat.variation])
  assert.ok(TPL.isWorkspace(ws) && String(ws.holder_id) === runner.id, '그 사람의 작업 공간')
  assert.match(job.prompt, /업무 키트 「MSA 교육 제안서 템플릿 [0-9a-f]{4}」에서 시작한 이 프로젝트 전용 작업 공간/)
  assert.match(job.prompt, /'산출물\/' 아래에 새 파일로/)
  assert.match(job.prompt, /TEMPLATE\.md/)
  assert.match(job.prompt, /\.claude\/skills/)
  assert.doesNotMatch(job.prompt, /「반영」으로 바꿔요/, '작업 공간은 반영하지 않음')
  // the desktop's job: the workspace's branch (never the template's main to push to), and the template's run settings left off for this
  // runner — said once in the chat, with the files
  await waitUntil(async () => ['offered', 'running'].includes((await J.byId(job.id)).state))
  assert.equal(mine.jobs().find((j) => j.id === job.id)?.projectSettings, false, 'the job the desktop got')
  const prep = await CH.prepare(await J.byId(job.id), { id: mine.device.id, caps: { leaveOffSettings: true } })
  assert.equal(prep.git.line, job.chat.line)
  assert.match(prep.git.branch, new RegExp(`^pgpt-agent/local/${runner.id}/`))
  assert.equal(prep.projectSettings, false)
  const notes = (await messagesOf(p)).filter((m) => m.content?.settingsOff)
  assert.equal(notes.length, 1, '한 번만')
  assert.match(notes[0].content.text, /\.claude\/settings\.json, \.mcp\.json · 스킬 · 명령 · 에이전트 2개의 머리말/)
  assert.deepEqual(notes[0].content.settingsOffFiles, ['.claude/settings.json', '.mcp.json', '.claude/Agents/검토.md', '.claude/skills/msaschool/SKILL.md'])
  assert.equal(job.chat.leaveOff, true, '이 일은 실행 설정을 끌 수 있는 PC 앱에만')
  // a desktop that cannot leave them off does not get the run
  await assert.rejects(CH.prepare(await J.byId(job.id), { id: mine.device.id, caps: {} }), /새 버전/)
  // the template's owner (an editor and above) works with them on: no note in their project
  const ownerP = await TPL.startProject(owner, await S.folderById(tpl.id), { title: '정하윤의 시험 프로젝트' })
  const ownerDesk = await desktop(owner, { more: { leaveOffSettings: true } })
  const ro = await sendOf(owner, ownerP, '견본 만들어 줘')
  const prepO = await CH.prepare(await J.byId(ro.jobId), { id: ownerDesk.device.id, caps: { leaveOffSettings: true } })
  assert.equal(prepO.projectSettings, true)
  assert.equal((await J.byId(ro.jobId)).chat.leaveOff, undefined)
  assert.equal((await messagesOf(ownerP)).filter((m) => m.content?.settingsOff).length, 0)
  // who sees the runner's run: the runner only — not the template's owner, not another runner, not a viewer (its workspace is theirs alone)
  job = await J.byId(job.id)
  assert.equal(await CH.canSee(runner, job), true)
  for (const u of [owner, other, viewer]) assert.equal(await CH.canSee(u, job), false, u.name)
  // a turn comes back: its file in the workspace only, the template's main as it was
  const tplF = await S.folderById(tpl.id)
  const main0 = await G.head(tplF.repo_path, 'refs/heads/main')
  const branch = GH.runBranchFor(job)
  await q('update pro_local_jobs set run_branch=$2 where id=$1', [job.id, branch])
  const dir = await fsp.mkdtemp(path.join(FROOT, 'pc-'))
  const gitc = (args, cwd = dir) => G.git(cwd, ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args])
  await gitc(['init', '-q'])
  await gitc(['fetch', '-q', tplF.repo_path, `refs/heads/${ws.branch}:refs/heads/base`])
  await gitc(['checkout', '-q', 'base'])
  await fsp.mkdir(path.join(dir, '산출물'), { recursive: true })
  await fsp.writeFile(path.join(dir, '산출물', '제안서.md'), '# 가나정밀 제안서\n')
  await gitc(['add', '-A']); await gitc(['commit', '-qm', 'turn 1'])
  await gitc(['push', '-q', tplF.repo_path, `HEAD:refs/heads/${branch}`])
  await CH.reply(await J.byId(job.id), { turn: 1, text: '만들었어요', branch, pushed: true, files: ['산출물/제안서.md'] })
  assert.equal(await G.head(tplF.repo_path, 'refs/heads/main'), main0, '템플릿 main 그대로')
  assert.ok(!(await G.lsTree(tplF.repo_path, 'main')).some((f) => f.path.startsWith('산출물/')))
  const [wsAfter] = await q('select branch from pro_folder_variations where id=$1', [ws.id])
  assert.ok((await G.lsTree(tplF.repo_path, wsAfter.branch)).some((f) => f.path === '산출물/제안서.md'), '작업 공간에 들어감')
  // a runner whose project points at someone else's workspace is not in a workspace of theirs: editor needed
  const op = await thread(other, 'project', '남의 작업 공간')
  await q(`insert into pro_thread_folders (thread_id, user_id, folder_id, mode, variation_id) values ($1,$2,$3,'project',$4)`, [op.id, other.id, tpl.id, ws.id])
  await assert.rejects(sendOf(other, op, '내 PC 로'), (e) => e.status === 403 && /편집자 이상/.test(e.message))
  // a viewer of the template may not start one (403 there) — and a viewer whose project has the template as its folder may not send either
  const vp = await thread(viewer, 'project', '보기만')
  await q(`insert into pro_thread_folders (thread_id, user_id, folder_id, mode) values ($1,$2,$3,'project')`, [vp.id, viewer.id, tpl.id])
  await assert.rejects(sendOf(viewer, vp, '내 PC 로'), (e) => e.status === 403 && /실행 이상/.test(e.message))
  await H.gone(mine.link)
  await H.gone(ownerDesk.link)
})

test('LA-CHAT-TPL-OLD 실행 설정을 꺼야 하는 일은 그걸 하는 PC 앱으로만 — 더 최근에 켜진 옛 앱이 아니라 새 앱이 받고, 옛 앱뿐이면 까닭과 함께 넘김', { skip: !db }, async () => {
  const owner = await person('정하윤')
  const runner = await person('김서연')
  const S = await import('../lib/folders/service.js')
  const TPL = await import('../lib/folders/templates.js')
  const tpl = await S.createFolder(owner, { name: `제안서 템플릿 ${crypto.randomBytes(2).toString('hex')}` })
  await S.upload(tpl, owner, 'TEMPLATE.md', Buffer.from('# 템플릿\n'))
  await TPL.setTemplate(await S.folderById(tpl.id), owner, true)
  await S.setMember(tpl, owner, { id: runner.id, role: 'runner' })
  // the up-to-date app first, then an older one (the newest link)
  const fresh = await desktop(runner, { more: { leaveOffSettings: true } })
  await new Promise((r) => setTimeout(r, 20))
  const old = await desktop(runner)
  const p = await TPL.startProject(runner, await S.folderById(tpl.id), { title: '가나정밀 교육 제안' })
  const r = await sendOf(runner, p, '제안서 만들어 줘')
  await waitUntil(async () => ['offered', 'running'].includes((await J.byId(r.jobId)).state))
  const j = await J.byId(r.jobId)
  assert.equal(String(j.device_id), String(fresh.device.id), '새 앱이 받음')
  assert.ok(fresh.jobs().some((x) => x.id === r.jobId) && !old.jobs().some((x) => x.id === r.jobId))
  await H.gone(fresh.link)
  // only the older app on: not offered to it — handed on with why
  const p2 = await TPL.startProject(runner, await S.folderById(tpl.id), { title: '다른 제안' })
  const r2 = await sendOf(runner, p2, '제안서 만들어 줘')
  const j2 = await waitUntil(async () => { const x = await J.byId(r2.jobId); return x.state === 'delegated' ? x : null })
  assert.equal(j2.why, 'unprepared')
  assert.match(j2.error, /새 버전/)
  assert.ok(!old.jobs().some((x) => x.id === r2.jobId), '옛 앱에는 보내지 않음')
  await H.gone(old.link)
})
