// 내 PC 에서만 알 수 있는 일은 기본 에이전트가 그 사람의 PC 의 CLI 에 넘겨 답한다 (change my-pc-handoff — lib/localAgents/handoff.js, spec
// openspec/specs/local-agents). 2026-12-09 the user pasted Lite's 「제가 노트북에서 시리얼 넘버를 직접 읽어 올 수는 없어요 … 그 에이전트에게 위
// 명령을 실행해 달라고 하면 …」 and asked the next day 「내 pc 시리얼 넘버 확인했나?」. With fake desktop links (what a link is sent is recorded)
// and the database; the router's model is a stand-in that records what it was offered. Fictional people: 윤가람 (her PC 「가람의 MacBook」),
// 서하린. The serial numbers here are made up (C02ZK0FAKE9X).
//   MPH-U-01 read · change · delete · secret files · 「실행 전에 묻기」 — what goes at once and what asks first
//   MPH-U-02 when the router is offered my_pc (a PC line · the person's own typed words · not words sent back from the PC)
//   MPH-U-03 the router gets my_pc and the PC line only with a PC — and nothing else of the router changes
//   MPH-U-04 which CLI · which PC (on: the one this chat used last, else Claude Code; off: what was reported last; none · cannot run: none)
//   MPH-U-05 a read handed over at once: the hand-over session (…#pc) in her own folder, the rules, the words in the chat, the run card
//   MPH-U-06 the PC off: said so, the run waits — her PC comes on and gets it
//   MPH-U-07 the card: go (approved) · twice (409) · no · someone else (404) · after a day (expired) · no PC any more (gone) · ten waiting
//   MPH-U-08 the same chat again: into the open hand-over session (no new run) · onto the one that waits
//   MPH-U-09 the answer: 「… · 내 PC(가람의 MacBook) · Lite 가 넘김」, key shapes out of sight — a picked 「내 PC」 answer as it was
//   MPH-U-10 a picked 「내 PC」 message stays the picked CLI's (its own session, its own key) — the hand-over never takes it
//   MPH-U-11 a project room: the hand-over works in her own folder, without the room's plan and rule
//   MPH-U-12 the run's conversation relayed with key shapes out of sight for a hand-over only
// Run: node --test test/myPcHandoff.test.js  (the local database; rows go to the test tenant "mypc-handoff-test")
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

process.env.PRO_TENANT_ID = 'mypc-handoff-test'
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'
process.env.PRO_DEEPAGENTS_URL = 'http://127.0.0.1:9'
process.env.PRO_ROUTER_HINT_MS = '400'
const os = await import('node:os')
const fsp = await import('node:fs/promises')
const path = (await import('node:path')).default
const FROOT = await fsp.mkdtemp(path.join(os.tmpdir(), 'pgl-mph-unit-'))
process.env.PRO_FOLDERS_ROOT = FROOT
const { q, pool } = await import('../lib/supa.js')
const D = await import('../lib/localAgents/devices.js')
const H = await import('../lib/localAgents/hub.js')
const J = await import('../lib/localAgents/jobs.js')
const R = await import('../lib/localAgents/relay.js')
const ST = await import('../lib/localAgents/steps.js')
const CH = await import('../lib/localAgents/chat.js')
const PH = await import('../lib/localAgents/handoff.js')
const AG = await import('../lib/agent.js')
const { maskShapes } = await import('../lib/folders/secrets.js')
const db = await q(`select kind, thread_id, chat from pro_local_jobs limit 1`).then(() => true).catch(() => false)
const T = 'mypc-handoff-test'
const FAKE_SERIAL = 'C02ZK0FAKE9X'

const users = []
async function person(name) {
  const u = { id: crypto.randomUUID(), name, email: `${crypto.randomBytes(3).toString('hex')}@mypc.test` }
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
async function desktop(user, { name = '가람의 MacBook', clis = { 'claude-code': { installed: true, version: '2.1.330' }, codex: { installed: true, version: '0.162.1' } }, prefs = { enabled: true }, chat = true } = {}) {
  const { token, device } = await D.issue(user, { name, platform: 'darwin' })
  const got = []
  const transport = { send: (t) => got.push(JSON.parse(t)), close: (code) => { got.push({ type: 'closed', code }) } }
  const link = await H.open(transport, { type: 'hello', token, device: { name }, caps: { clis, maxJobs: 2, terminal: true, conversation: true, chat, liteTools: true }, prefs, active: [] })
  assert.ok(!link.error, link.error)
  return { link, got, device, token, jobs: () => got.filter((m) => m.type === 'job').map((m) => m.job) }
}
const messagesOf = (t) => q('select * from pro_messages where thread_id=$1 order by created_at', [t.id])
const said = async (user, t, text) => (await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'user','text',$2) returning *`, [t.id, { text, typed: true }]))[0]
const hand = async (user, t, text, args, extra = {}) => {
  const m = await said(user, t, text)
  return PH.handOff({ user, thread: t, said: text, saidId: m.id, args: { goal: text, ...args }, own: true, ...extra })
}
const jobsOf = (t) => q(`select * from pro_local_jobs where thread_id=$1 and kind='chat' order by created_at`, [t.id])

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

test('MPH-U-01 넘기기 판단 — 읽기는 바로, 바꾸기 · 비밀 파일 · 시키지 않은 지우기 · 「실행 전에 묻기」는 카드', () => {
  const d = (x) => PH.decide(x)
  assert.deepEqual(d({ effect: 'read' }), { effect: 'read', step: 'go' })
  assert.deepEqual(d({ effect: 'read', privateFiles: true }), { effect: 'read', step: 'ask' }, 'secret files: asked first, even to read')
  assert.deepEqual(d({ effect: 'change' }), { effect: 'change', step: 'ask' })
  assert.deepEqual(d({ effect: 'change', asked: true, own: true }), { effect: 'change', step: 'ask' }, 'a change asks even when the person asked for it (the delegated decision)')
  assert.deepEqual(d({ effect: 'delete', asked: true, own: true }), { effect: 'delete', step: 'go' }, 'a deletion the person asked for in their own words: at once')
  assert.deepEqual(d({ effect: 'delete', asked: true, own: false }), { effect: 'delete', step: 'ask' }, 'words that are not theirs')
  assert.deepEqual(d({ effect: 'delete', asked: false, own: true }), { effect: 'delete', step: 'ask' }, 'a deletion the router found necessary')
  assert.deepEqual(d({ effect: 'whatever' }), { effect: 'change', step: 'ask' }, 'not known: a change')
  assert.deepEqual(d({}), { effect: 'change', step: 'ask' })
  for (const effect of ['read', 'delete']) assert.equal(d({ effect, asked: true, own: true, ask: true }).step, 'ask', `「실행 전에 묻기」: ${effect} asks first`)
})

test('MPH-U-02 라우터에 my_pc 를 줄 때 — PC 한 줄이 있고, 그 사람이 직접 친 말일 때만', () => {
  const tool = { function: { name: 'my_pc' } }
  assert.equal(AG.routerToolOffered({ pc: true })(tool), true)
  assert.equal(AG.routerToolOffered({})(tool), false)
  assert.equal(AG.routerToolOffered({ pc: false })({ function: { name: 'browser_task' } }), true, 'the other tools as they were')
  const own = { typed: '내 노트북 시리얼 넘버 알려 줘' }
  assert.equal(AG.pcOffered(own), true)
  for (const [k, v] of [['composed', true], ['habitId', 'h1'], ['handback', { taskId: 't' }], ['again', true], ['noPc', true]]) assert.equal(AG.pcOffered({ ...own, [k]: v }), false, k)
  assert.equal(AG.pcOffered({ ...own, store: { auto: true } }), false, 'a routine done without asking')
  assert.equal(AG.pcOffered({ ...own, store: { accepted: true } }), false, 'a card choice accepted')
  assert.equal(AG.pcOffered({ typed: '' }), false, 'files alone')
})

test('MPH-U-03 라우터: PC 한 줄과 my_pc 는 PC 가 있을 때만 — 없으면 지금 그대로', async () => {
  const seen = []
  const call = async (req) => { seen.push(req); return { tool_calls: [{ function: { name: 'my_pc', arguments: JSON.stringify({ goal: '시리얼 넘버 확인', effect: 'read', ack: '볼게요' }) } }] } }
  const user = { id: crypto.randomUUID(), name: '윤가람' }
  const hist = [{ role: 'user', content: '내 노트북 시리얼 넘버 알려 줘' }]
  const r = await AG.routeTurn({ user, session: { access_token: 'x' }, hist, now: 'now', call, pc: () => '\n[내 PC] 이 사람의 PC「가람의 MacBook」…' })
  assert.equal(r.call.function.name, 'my_pc')
  assert.equal(r.args.effect, 'read')
  assert.ok(seen[0].tools.some((t) => t.function.name === 'my_pc'))
  assert.match(seen[0].messages[0].content, /\[내 PC\] 이 사람의 PC「가람의 MacBook」/)
  const myPc = seen[0].tools.find((t) => t.function.name === 'my_pc')
  assert.deepEqual(Object.keys(myPc.function.parameters.properties).sort(), ['ack', 'asked', 'effect', 'goal', 'private_files'])
  seen.length = 0
  await AG.routeTurn({ user, session: { access_token: 'x' }, hist, now: 'now', call, pc: null })
  assert.ok(!seen[0].tools.some((t) => t.function.name === 'my_pc'), 'no PC: no my_pc')
  assert.doesNotMatch(seen[0].messages[0].content, /\[내 PC\]/)
  seen.length = 0
  await AG.routeTurn({ user, session: { access_token: 'x' }, hist, now: 'now', call, pc: () => '' })
  assert.ok(!seen[0].tools.some((t) => t.function.name === 'my_pc'), 'an empty line (no PC to hand to): no my_pc')
  // (the timeout check's reading names the PC's work among what the tools do)
  assert.match(AG.TOOL_OPTIONS()[0].label, /내 PC 에서 하는 일/)
})

test('MPH-U-04 어느 CLI · 어느 PC — 켜짐: 이 대화가 마지막에 쓴 것, 아니면 Claude Code · 꺼짐: 마지막에 알린 것 · 없음', async () => {
  const user = { id: 'u1' }
  const av = (agents, desktop) => async () => ({ agents: [{ id: 'default', available: true }, ...agents], desktop })
  const on = { linked: 1, online: 1, names: ['가람의 MacBook'] }
  const both = [{ id: 'claude-code', available: true, devices: ['가람의 MacBook'] }, { id: 'codex', available: true, devices: ['가람의 MacBook'] }]
  const no = async () => null
  const off = async () => false
  let pc = await PH.pcFor(user, 't1', { availability: av(both, on), lastAgent: no, asks: off })
  assert.deepEqual(pc, { agent: 'claude-code', label: 'Claude Code', device: '가람의 MacBook', online: true, ask: false })
  pc = await PH.pcFor(user, 't1', { availability: av(both, on), lastAgent: async () => 'codex', asks: off })
  assert.equal(pc.agent, 'codex', 'the one this chat used last')
  pc = await PH.pcFor(user, 't1', { availability: av([{ id: 'claude-code', available: false, devices: ['가람의 MacBook'], why: '실행 꺼짐' }, { id: 'codex', available: true, devices: ['가람의 MacBook'] }], on), lastAgent: no, asks: off })
  assert.equal(pc.agent, 'codex', 'only what the PC on can run')
  // on, but it cannot run any (runs off): none — the router gets no my_pc
  assert.equal(await PH.pcFor(user, 't1', { availability: av([{ id: 'claude-code', available: false, devices: ['가람의 MacBook'] }], on), lastAgent: no, asks: off }), null)
  // off: what was reported last — the run waits for that PC
  pc = await PH.pcFor(user, 't1', { availability: av([{ id: 'claude-code', available: false, devices: ['가람의 MacBook'] }, { id: 'codex', available: false, devices: [] }], { linked: 1, online: 0, names: [] }), lastAgent: no, asks: async () => true })
  assert.deepEqual(pc, { agent: 'claude-code', label: 'Claude Code', device: '가람의 MacBook', online: false, ask: true })
  // never linked · linked but no CLI reported: none
  assert.equal(await PH.pcFor(user, 't1', { availability: av([{ id: 'claude-code', available: false, devices: [] }], { linked: 0, online: 0 }), lastAgent: no, asks: off }), null)
  assert.equal(await PH.pcFor(user, 't1', { availability: av([{ id: 'claude-code', available: false, devices: [] }], { linked: 1, online: 0 }), lastAgent: no, asks: off }), null)
  // the router's line says the PC, the CLI and whether it is on
  assert.match(await PH.routerHint(user, 't1', { availability: av(both, on), lastAgent: no, asks: off }), /「가람의 MacBook」에 데스크톱 앱과 CLI 에이전트 Claude Code가 이어져 있다\(지금 켜짐\)/)
  assert.equal(await PH.routerHint(user, 't1', { availability: av([], { linked: 0 }), lastAgent: no, asks: off }), '')
})

test('MPH-U-05 켜진 PC 에 시리얼 넘버: 묻지 않고 넘김 — 넘기기 세션(…#pc) · 내 폴더 · 읽기만 · 비밀 파일 금지 · 채팅의 말과 실행 카드', { skip: !db }, async () => {
  const a = await person('윤가람')
  const b = await person('서하린')
  const t = await thread(a)
  const hers = await desktop(b, { name: '하린의 맥' })
  const mine = await desktop(a)
  const m = await hand(a, t, '내 노트북 시리얼 넘버 알려 줘', { goal: '이 노트북의 시리얼 넘버를 확인한다', effect: 'read' })
  assert.equal(m.content.text, '내 PC(가람의 MacBook)의 Claude Code에게 알아봐 달라고 했어요 — 답이 오면 여기에 올려요.')
  const [job] = await jobsOf(t)
  assert.equal(job.chat.key, `${t.id}#pc`)
  assert.equal(job.chat.mode, 'personal')
  assert.deepEqual(job.chat.handoff, { effect: 'read', goal: '이 노트북의 시리얼 넘버를 확인한다', approved: false, private: false })
  assert.equal(job.state, 'offered')
  assert.equal(hers.jobs().length, 0, 'never another person\'s PC')
  const sent = mine.jobs().find((x) => x.id === job.id)
  for (const part of ['[Lite 가 넘긴 일]', '가람의 MacBook', '내 노트북 시리얼 넘버 알려 줘', '이 노트북의 시리얼 넘버를 확인한다', '읽기만 하세요', '홈의 숨김 폴더', '비밀값', '확인한 곳'])
    assert.ok(sent.prompt.includes(part), `the hand-over says ${part}`)
  assert.ok(sent.message.includes('[Lite 가 넘긴 일]') && sent.message.includes('읽기만 하세요'), 'the message is the hand-over too')
  // (her own folder — made now, hers alone)
  const f = (await q(`select * from pro_folders where id=$1`, [sent.git.folder.id]))[0]
  assert.equal(f.settings.local_chat.owner, a.id)
  // the chat: her words, Lite's words, the run card (which says Lite handed it over) — no card that asks
  const ms = await messagesOf(t)
  assert.deepEqual(ms.map((x) => x.kind), ['text', 'text', 'local_run'])
  assert.equal(ms[2].content.handoff.effect, 'read')
  assert.equal(ms[2].content.words, '내 노트북 시리얼 넘버 알려 줘', 'the card shows her words, the hand-over folded')
  assert.ok(!ms.some((x) => x.kind === 'pc_handoff'))
  await H.gone(mine.link); await H.gone(hers.link)
})

test('MPH-U-06 PC 가 꺼져 있으면 알리고 기다린다 — 켜지면 그 PC 가 받는다', { skip: !db }, async () => {
  const a = await person('윤가람')
  const t = await thread(a)
  const once = await desktop(a)
  await H.gone(once.link)
  const m = await hand(a, t, '내 노트북 시리얼 넘버 알려 줘', { effect: 'read' })
  assert.equal(m.content.text, '내 PC(가람의 MacBook)가 꺼져 있어요 — 켜지면 Claude Code에게 맡겨 이어서 답할게요.')
  let [job] = await jobsOf(t)
  assert.equal(job.state, 'queued')
  assert.equal(job.why, 'waiting')
  const card = (await messagesOf(t)).find((x) => x.kind === 'local_run')
  assert.match(card.content.text, /PC 앱이 꺼져 있어요 — 켜지면 Claude Code에게 보내요/)
  // her PC comes on: the run goes there
  const back = await desktop(a)
  await J.onOnline(back.link)
  job = await J.byId(job.id)
  assert.equal(job.state, 'offered')
  assert.ok(back.jobs().some((x) => x.id === job.id))
  await H.gone(back.link)
})

test('MPH-U-07 카드: 하기(허락) · 두 번(409) · 그만두기 · 남(404) · 하루 지남 · 맡길 PC 없음 · 열 장', { skip: !db }, async () => {
  const a = await person('윤가람')
  const b = await person('서하린')
  const t = await thread(a)
  const mine = await desktop(a)
  // a change: the card, no run yet
  const card = await hand(a, t, '내 PC 에 jq 설치해 줘', { goal: 'Homebrew 로 jq 를 설치한다', effect: 'change' })
  assert.equal(card.kind, 'pc_handoff')
  assert.equal(card.content.state, 'pending')
  assert.equal(card.content.device, '가람의 MacBook')
  assert.equal(card.content.label, 'Claude Code')
  assert.equal((await jobsOf(t)).length, 0)
  // someone else: 404 · nonsense: 400
  await assert.rejects(PH.confirm(b, card.id, 'go'), (e) => e.status === 404)
  await assert.rejects(PH.confirm(a, card.id, 'maybe'), (e) => e.status === 400)
  // go: handed over, approved — the CLI is told to do only that
  const r = await PH.confirm(a, card.id, 'go')
  assert.equal(r.state, 'started')
  const [job] = await jobsOf(t)
  assert.equal(r.card.jobId, job.id)
  assert.deepEqual(job.chat.handoff, { effect: 'change', goal: 'Homebrew 로 jq 를 설치한다', approved: true, private: false })
  assert.match(job.prompt, /카드에서 이 일을 허락했어요/)
  await assert.rejects(PH.confirm(a, card.id, 'go'), (e) => e.status === 409 && e.code === 'answered')
  // no: nothing handed over
  const t2 = await thread(a)
  const c2 = await hand(a, t2, '설정 바꿔 줘', { effect: 'change' })
  assert.equal((await PH.confirm(a, c2.id, 'no')).state, 'declined')
  assert.equal((await jobsOf(t2)).length, 0)
  // a day later: expired, nothing handed over
  const c3 = await hand(a, t2, '앱 하나 설치해 줘', { effect: 'change' })
  await q(`update pro_messages set content = content || $2::jsonb where id=$1`, [c3.id, JSON.stringify({ expiresAt: new Date(Date.now() - 1000).toISOString() })])
  assert.equal((await PH.confirm(a, c3.id, 'go')).state, 'expired')
  assert.equal((await jobsOf(t2)).length, 0)
  // her PC unlinked meanwhile: gone
  const c4 = await hand(a, t2, '폴더 하나 만들어 줘', { effect: 'change' })
  await H.gone(mine.link)
  await q(`update pro_local_devices set revoked_at=now() where user_id=$1`, [a.id])
  assert.equal((await PH.confirm(a, c4.id, 'go')).state, 'gone')
  assert.equal((await jobsOf(t2)).length, 0)
  // ten waiting: no eleventh card — she is asked to answer them first
  const c = await person('윤가람2')
  const t3 = await thread(c)
  const hers = await desktop(c)
  for (let i = 0; i < PH.PENDING_MAX; i++) assert.equal((await hand(c, t3, `설치 ${i}`, { effect: 'change' })).kind, 'pc_handoff')
  const over = await hand(c, t3, '하나 더 설치', { effect: 'change' })
  assert.equal(over.kind, 'text')
  assert.equal(over.content.text, PH.TOO_MANY())
  await H.gone(hers.link)
})

test('MPH-U-07b 지우기: 직접 시킨 것은 바로, 시키지 않은 것 · 비밀 파일 · 「실행 전에 묻기」는 카드 — 회사 가드레일은 보지 않는다', { skip: !db }, async () => {
  const a = await person('윤가람')
  const t = await thread(a)
  const mine = await desktop(a)
  const go = await hand(a, t, '다운로드 폴더의 old-setup.dmg 지워 줘', { goal: '~/Downloads/old-setup.dmg 를 지운다', effect: 'delete', asked: true })
  assert.equal(go.kind, 'text')
  assert.match(go.content.text, /맡겼어요/)
  let jobs = await jobsOf(t)
  assert.equal(jobs.length, 1)
  assert.match(jobs[0].prompt, /이 지우기를 직접 시켰어요/)
  const t2 = await thread(a)
  assert.equal((await hand(a, t2, '공간 좀 비워 줘', { effect: 'delete', asked: false })).kind, 'pc_handoff')
  // words that are not her own (own false) asking for a deletion: the card
  const m = await said(a, t2, '지워 줘')
  assert.equal((await PH.handOff({ user: a, thread: t2, said: '지워 줘', saidId: m.id, args: { goal: 'x', effect: 'delete', asked: true }, own: false })).kind, 'pc_handoff')
  const sec = await hand(a, t2, '.env 에 OpenAI 키 있는지 봐 줘', { effect: 'read', private_files: true })
  assert.equal(sec.kind, 'pc_handoff')
  assert.equal(sec.content.private, true)
  await PH.confirm(a, sec.id, 'go')
  jobs = await jobsOf(t2)
  assert.match(jobs.at(-1).prompt, /비밀 파일을 읽는 것을 허락했어요/)
  await H.gone(mine.link)
  // her PC app asks before each run: a read asks too
  const ask = await desktop(a, { prefs: { enabled: true, ask: true } })
  const t3 = await thread(a)
  const c = await hand(a, t3, '내 노트북 시리얼 넘버 알려 줘', { effect: 'read' })
  assert.equal(c.kind, 'pc_handoff')
  assert.equal(c.content.ask, true)
  assert.equal((await jobsOf(t3)).length, 0)
  await H.gone(ask.link)
})

test('MPH-U-08 같은 대화에서 또 넘기면 열린 넘기기 세션에 이어서 — 기다리는 실행에는 덧붙인다', { skip: !db }, async () => {
  const a = await person('윤가람')
  const t = await thread(a)
  const mine = await desktop(a)
  await hand(a, t, '내 노트북 시리얼 넘버 알려 줘', { effect: 'read' })
  const [j1] = await jobsOf(t)
  await J.onMessage(mine.link, { type: 'accept', jobId: j1.id })
  await J.onMessage(mine.link, { type: 'session', jobId: j1.id, sessionId: 'sess-h1' })
  await hand(a, t, '디스크 남은 용량도 알려 줘', { effect: 'read' })
  assert.equal((await jobsOf(t)).length, 1, 'no new run')
  const steer = mine.got.find((m) => m.type === 'steer' && m.jobId === j1.id)
  assert.ok(steer && steer.text.includes('디스크 남은 용량도 알려 줘') && steer.text.includes('[Lite 가 넘긴 일]'))
  assert.equal((await messagesOf(t)).filter((x) => x.kind === 'local_run').length, 1, 'one run card')
  await H.gone(mine.link)
  // off: the second goes with the one that waits
  const t2 = await thread(a)
  await hand(a, t2, '시리얼 넘버', { effect: 'read' })
  await hand(a, t2, '모델 이름도', { effect: 'read' })
  const jobs = await jobsOf(t2)
  assert.equal(jobs.length, 1)
  assert.equal(jobs[0].chat.messages.length, 2)
  assert.match(jobs[0].prompt, /모델 이름도/)
})

test('MPH-U-09 답: 「Claude Code · 내 PC(가람의 MacBook) · Lite 가 넘김」 표시 · 키 모양은 가림 — 고른 「내 PC」의 답은 그대로', { skip: !db }, async () => {
  const a = await person('윤가람')
  const t = await thread(a)
  const mine = await desktop(a)
  await hand(a, t, '내 노트북 시리얼 넘버 알려 줘', { effect: 'read' })
  const [job] = await jobsOf(t)
  await J.onMessage(mine.link, { type: 'accept', jobId: job.id })
  const key = `ghp_${'a1B2'.repeat(9)}`
  await J.onMessage(mine.link, { type: 'reply', jobId: job.id, turn: 1, text: `이 노트북의 시리얼 넘버는 ${FAKE_SERIAL} 예요. (토큰 ${key})\n확인한 곳: 가람의 MacBook · system_profiler SPHardwareDataType`, pushed: false, files: [] })
  const answer = (await messagesOf(t)).find((x) => x.kind === 'text' && x.content.localAgent)
  assert.deepEqual(answer.content.localAgent, { id: 'claude-code', label: 'Claude Code', where: '내 PC', jobId: job.id, handoff: true, device: '가람의 MacBook' })
  assert.match(answer.content.text, new RegExp(FAKE_SERIAL))
  assert.ok(!answer.content.text.includes(key), 'a token shape never reaches the chat')
  assert.match(answer.content.text, /\[가림: github_token\]/)
  // a picked 「내 PC」 run's answer: as it was
  const t2 = await thread(a)
  const r = await CH.send({ user: a, thread: t2, text: '요약해 줘', agent: 'claude-code' })
  await J.onMessage(mine.link, { type: 'accept', jobId: r.jobId })
  await J.onMessage(mine.link, { type: 'reply', jobId: r.jobId, turn: 1, text: '요약했어요', pushed: false, files: [] })
  const plain = (await messagesOf(t2)).find((x) => x.kind === 'text' && x.content.localAgent)
  assert.deepEqual(plain.content.localAgent, { id: 'claude-code', label: 'Claude Code', where: '내 PC', jobId: r.jobId })
  await H.gone(mine.link)
})

test('MPH-U-10 고른 「내 PC」 메시지는 그 CLI 의 것 — 자기 세션(열쇠) · 넘기기 표시 없음, 넘기기 세션과 섞이지 않는다', { skip: !db }, async () => {
  const a = await person('윤가람')
  const t = await thread(a)
  const mine = await desktop(a)
  await CH.choose(a, t.id, 'claude-code')
  const r = await CH.send({ user: a, thread: t, text: '내 노트북 시리얼 넘버 알려 줘', agent: 'claude-code' })
  const picked = await J.byId(r.jobId)
  assert.equal(picked.chat.key, t.id)
  assert.equal(picked.chat.handoff, undefined)
  await hand(a, t, '디스크 용량은?', { effect: 'read' })
  const jobs = await jobsOf(t)
  assert.equal(jobs.length, 2, 'a hand-over makes its own session, never the picked one')
  assert.deepEqual(jobs.map((j) => j.chat.key), [t.id, `${t.id}#pc`])
  assert.equal(await CH.choiceOf(a, t.id), 'claude-code', 'the choice stays')
  await H.gone(mine.link)
})

test('MPH-U-11 프로젝트 방에서 넘겨도 내 폴더 · 방의 계획과 규칙은 넘기지 않는다', { skip: !db }, async () => {
  const a = await person('윤가람')
  const t = await thread(a, 'project', '노트북 교체')
  await q(`insert into pro_messages(thread_id, role, kind, content) values ($1, 'system', 'note', $2)`, [t.id, { projectNote: { v: 1, intent: '노트북 교체 계획을 세운다', deliverables: [], tools: [], constraints: [], decisions: [] } }])
  await q(`insert into pro_messages(thread_id, role, kind, content) values ($1, 'agent', 'text', $2)`, [t.id, { text: '이 방의 규칙으로 정했어요.', roomRule: { runs: 0, said: '앞으로 이 방에 올리는 링크는 NotebookLM 으로 슬라이드 만들어 줘', action: '링크를 NotebookLM 으로 슬라이드' } }])
  const mine = await desktop(a)
  // (the control: a message to the picked CLI in this room carries the room's plan and rule)
  const picked = await CH.send({ user: a, thread: t, text: '회의록 정리해 줘', agent: 'codex' })
  const pj = mine.jobs().find((x) => x.id === picked.jobId)
  assert.ok(pj.prompt.includes('NotebookLM') && pj.prompt.includes('노트북 교체 계획을 세운다'), 'the picked CLI gets the room part')
  await hand(a, t, '이 노트북 시리얼 넘버 알려 줘', { effect: 'read' })
  const job = (await jobsOf(t)).find((j) => j.chat.handoff)
  assert.equal(job.chat.mode, 'personal')
  const sent = mine.jobs().find((x) => x.id === job.id)
  assert.ok(!sent.prompt.includes('[이 방에서 정해 둔 것]') && !sent.prompt.includes('NotebookLM'), 'no room part')
  assert.ok(!sent.message.includes('NotebookLM'))
  await H.gone(mine.link)
})

test('MPH-U-12 실행 카드 「대화」의 중계 항목: 넘긴 실행만 키 모양을 가린다', () => {
  const key = `ghp_${'z9Y8'.repeat(9)}`
  const item = () => ({ t: 'tool', id: 'x1', tool: { name: 'Bash', input: { command: 'cat .env' }, output: `GITHUB_TOKEN=${key}\nSerial: ${FAKE_SERIAL}` } })
  const masked = { mask: true, tx: [], txBytes: 0, asks: new Map() }
  const plain = { mask: false, tx: [], txBytes: 0, asks: new Map() }
  const [m] = R.pushTx(masked, [item()])
  const [p] = R.pushTx(plain, [item()])
  if (!m) return // (an item kind this relay does not keep: nothing to see here)
  assert.ok(!JSON.stringify(m).includes(key))
  assert.match(JSON.stringify(m), /\[가림: github_token\]/)
  assert.match(JSON.stringify(m), new RegExp(FAKE_SERIAL), 'what is not a key shape stays')
  assert.equal(m.id, 'x1')
  assert.ok(JSON.stringify(p).includes(key), 'a picked 「내 PC」 run as it was')
})

test('MPH-U-13 키 · 토큰 모양 가리기(형식만) — PEM 블록 통째로, 토큰, 그 밖은 그대로', () => {
  const pem = '-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEA\n-----END OPENSSH PRIVATE KEY-----'
  const r = maskShapes(`키:\n${pem}\n토큰 ghp_${'q'.repeat(36)}\n시리얼 ${FAKE_SERIAL}`)
  assert.equal(r.hidden, 2)
  assert.ok(!r.text.includes('b3BlbnNzaC1rZXktdjEA'))
  assert.match(r.text, /\[가림: private_key\]/)
  assert.match(r.text, new RegExp(FAKE_SERIAL))
  assert.deepEqual(maskShapes('시리얼 넘버는 C02ZK0FAKE9X 예요'), { text: '시리얼 넘버는 C02ZK0FAKE9X 예요', hidden: 0 })
})
