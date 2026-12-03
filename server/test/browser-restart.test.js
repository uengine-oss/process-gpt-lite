// A browser task waiting on the person's card when its server is told to stop (a deploy's SIGTERM), inside this test's process — a real
// Chromium on the local test shop and a scripted stand-in for the model (like browser-tasks.test.js). 2026-12-03, M-1202-08:
//   BR-I-01 the server says it holds the card, with what changed of the work done so far (beat) · told to stop, it stops the task first
//           and then cuts the card off honestly (「끊김」, the question it waited on kept, its question card closed — interruptHeld), and
//           the task it let go writes nothing more · 「다시 하기」 (lib/browserLease.js again — what POST /api/browser/again runs, through
//           lib/agent.js resumeTask) goes on from the card: the agent is told what was done, that the list may miss the last action and
//           that the question was never answered, asks again, and finishes — a second press is 409
//   BR-I-02 another server's sweep cut the card off (this one's beats hung past the lease): the task's next write is refused, the task
//           here stops, and the card stays 「끊김」 (independent review 12-03 — before, its writes put 「진행 중」 back)
//   BR-I-03 another server took the card (its 「다시 하기」 claim): the next beat finds it no longer this server's and stops the task here
//   BR-I-04 a 「다시 하기」 and the chat's 「다시 시도」 for the same card on one server (confirmation review 12-03): only the press's own resume
//           takes the claimed card, the other says nothing in the chat, and the press's put-back never cuts off the run that has it
//   node --test test/browser-restart.test.js
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import path from 'node:path'
import fs from 'node:fs'
import { startShop } from './fixtures/shop.mjs'
process.env.PRO_BROWSER_PRIVATE_ALLOW ??= '127.0.0.1,localhost'
// (the resumed task runs as POST /api/browser/again starts it — no gates argument there: the gates are off for this scripted shop)
process.env.PRO_BROWSER_GATES = 'off'

const ACCOUNTS = ['개인 계정', '회사 계정']
const QUESTION = '어느 계정으로 올릴까요?'
const seen = [] // what the model was told, per call: {resumed, cut}
let shopUrl = ''
const llm = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', () => {
    const body = JSON.parse(raw)
    let message
    if (body.response_format) message = { role: 'assistant', content: JSON.stringify({ title: '상점에 파일 올리기', steps: ['상점 열기', '계정 고르기', '올리기'] }) }
    else {
      const all = body.messages.map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
      const resumed = /It is resumed now with a fresh budget of actions/.test(all)
      const cut = /When it was cut off it was waiting for the person to answer: "([^"]+)"/.exec(all)?.[1] || ''
      const tools = body.messages.filter((m) => m.role === 'tool').map((m) => String(m.content || ''))
      seen.push({ resumed, cut, did: /What was already done \(oldest first\):\n- (.*)/.exec(all)?.[1] || '',
        mayMiss: /중단되기 직전의 마지막 동작이 빠져 있을 수 있어요|may miss the last action/.test(all), redo: /do not redo what is already done/.test(all) })
      const chose = tools.map((t) => /chose: (.*?)\. Continue/.exec(t)?.[1]).find(Boolean)
      const move = !resumed
        ? (tools.length === 0 ? ['goto', { url: `${shopUrl}/login` }] : ['need_user', { reason: QUESTION, options: ACCOUNTS, need: 'other' }])
        : chose ? ['finish', { summary: `${chose}으로 올렸어요.` }] : ['need_user', { reason: QUESTION, options: ACCOUNTS, need: 'other' }]
      message = { role: 'assistant', content: null, tool_calls: [{ id: 'call_' + crypto.randomUUID().slice(0, 8), type: 'function', function: { name: move[0], arguments: JSON.stringify(move[1]) } }] }
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message }] }))
  })
})
await new Promise((r) => llm.listen(0, '127.0.0.1', r))
process.env.PRO_LLM_BASE_URL = `http://127.0.0.1:${llm.address().port}`
process.env.PRO_LLM_API_KEY = 'test'

const browser = await import('../lib/browser.js')
const lease = await import('../lib/browserLease.js')
const { resumeTask } = await import('../lib/agent.js')
const { q, pool } = await import('../lib/supa.js')
const user = crypto.randomUUID()
let shop, threadId
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn, ms = 40_000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await sleep(150) } }
const cardOf = async (id) => (await q('select content from pro_messages where id=$1', [id]))[0]?.content
const choices = async (taskId) => q(`select id::text as id, content from pro_messages where thread_id=$1 and kind='choice' and content->>'taskId'=$2 order by created_at`, [threadId, taskId])

before(async () => {
  shop = await startShop(0, {})
  shopUrl = shop.url
  ;[{ id: threadId }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','browser restart test') returning id`, [user])
})
after(async () => {
  await browser.close(user)
  await shop.close()
  llm.close()
  await q('delete from pro_threads where user_id=$1', [user])
  await pool.end()
  fs.rmSync(path.join(browser.PROFILES, user), { recursive: true, force: true })
})

// what POST /api/browser/again does for this person (index.js — never imported in tests)
const pressAgain = (taskId, o = {}) => lease.again({ userId: user, taskId, live: (x) => browser.heldTasks().has(x), resume: ({ threadId: th, id, claim }) => resumeTask({ user: { id: user }, threadId: th, id, claim }), ...o })
const waiting = async () => until(async () => (await q(`select id::text as id from pro_messages where thread_id=$1 and kind='task' and content->>'state'='needs_input' order by created_at desc`, [threadId]))[0]?.id)

test('BR-I-01 카드를 기다리는 작업: 박동에 「쥔 서버 · 바뀐 한 일」, 멈추라는 신호에 작업부터 멈추고 「끊김」(물음 남김 · 물음 카드 닫힘), 다시 하기로 이어서 끝', async () => {
  const goal = '상점에 파일을 올려 줘'
  const run = browser.runBrowserTask({ userId: user, threadId, goal, gates: false })
  const id = await waiting()
  assert.ok(id, '작업이 카드에서 사람을 기다린다')
  let c = await cardOf(id)
  assert.equal(c.held?.by, lease.SERVER_ID, '카드는 처음부터 이 서버가 쥐었다고 말한다')
  assert.ok(c.did?.some((d) => /127\.0\.0\.1/.test(d.text)), `기다리는 카드에 여기까지 한 일: ${JSON.stringify(c.did)}`)
  assert.ok(browser.heldTasks().has(id))
  assert.equal(browser.waitingFor(user, id), true)
  // the beat: the database's time — and the work only when it changed
  await q(`update pro_messages set content = content || jsonb_build_object('held', jsonb_build_object('by', $2::text, 'at', '2000-01-01T00:00:00Z')) where id=$1`, [id, lease.SERVER_ID])
  assert.ok(await browser.beat() >= 1)
  c = await cardOf(id)
  assert.equal(c.held.by, lease.SERVER_ID)
  assert.ok(Date.now() - Date.parse(c.held.at) < 60_000, '박동이 지금 시각으로 고쳐 씀')
  await q(`update pro_messages set content = content || '{"did":[{"kind":"mark","text":"그대로"}]}'::jsonb where id=$1`, [id])
  assert.ok(await browser.beat() >= 1)
  assert.deepEqual((await cardOf(id)).did, [{ kind: 'mark', text: '그대로' }], '바뀐 것이 없으면 한 일을 다시 쓰지 않음(held 만)')
  const [ask] = await choices(id)
  assert.equal(ask.content.state, 'pending')

  // SIGTERM: this server stops the task first, then cuts off what it holds — the snapshot is taken from a task that no longer acts
  const t = browser.heldTasks().get(id)
  let atSnapshot = null
  const cut = await browser.interruptHeld({ interrupt: (rows, o) => { atSnapshot = { aborted: t.abort.signal.aborted, cancelled: t.cancelled }; return lease.interruptRows(rows, o) } })
  assert.deepEqual(cut, [id])
  assert.deepEqual(atSnapshot, { aborted: true, cancelled: true }, '읽기 전에 작업이 멈췄다')
  c = await cardOf(id)
  assert.equal(c.state, 'failed')
  assert.equal(c.need, 'restart')
  assert.match(c.reason, /「다시 하기」를 누르면 멈춘 자리부터 이어서 해요/)
  assert.equal(c.interrupted.by, 'stop')
  assert.equal(c.interrupted.was, 'needs_input')
  assert.equal(c.interrupted.question, QUESTION)
  assert.ok(c.did?.some((d) => /127\.0\.0\.1/.test(d.text)), '한 일이 카드에 남음')
  const closed = (await choices(id))[0].content
  assert.equal(closed.state, 'expired')
  assert.equal(closed.cutOff, true)
  // (the task it let go ends on its own and writes nothing more: no 「취소함」 over 「끊김」, nothing for the chat)
  const left = await cardOf(id)
  const r0 = await run
  assert.equal(r0.lost, true)
  assert.equal(r0.summary, '')
  assert.deepEqual(await cardOf(id), left)
  assert.equal(browser.heldTasks().has(id), false)

  // 「다시 하기」 (the next server — here, this process again): the same card, from where it stopped
  seen.length = 0
  const again = await pressAgain(id)
  assert.equal(again.status, 200)
  assert.equal((await pressAgain(id)).status, 409, '두 번째 누름은 409')
  const asked = await until(async () => (await choices(id)).find((x) => x.content.state === 'pending'))
  assert.ok(asked, '이어 간 작업이 물음을 다시 묻는다')
  assert.ok(seen.some((x) => x.resumed && x.cut === QUESTION), `모델은 끊기기 전에 묻던 물음을 듣는다: ${JSON.stringify(seen)}`)
  assert.ok(seen.some((x) => /127\.0\.0\.1/.test(x.did)), '모델은 한 일을 듣는다')
  assert.ok(seen.some((x) => x.resumed && x.mayMiss && !x.redo), '목록이 마지막 동작을 빠뜨렸을 수 있다고 듣고, 「이미 한 일」을 완전한 것처럼 듣지 않는다')
  c = await cardOf(id)
  assert.equal(c.state, 'needs_input')
  assert.equal(c.need, 'choice')
  assert.equal(c.held.by, lease.SERVER_ID)
  assert.ok(c.resumedAt)
  assert.equal(c.held.run, again.claim, '누름의 표를 이어 간 작업이 이어받음')
  assert.equal(c.interrupted, null, '이어 간 작업이 카드를 다시 가져감')
  assert.equal(c.shot ?? null, null)
  browser.resume(user, browser.choseLine(ACCOUNTS[1]), id)
  const r = await again.run
  assert.equal(r.state, 'done')
  assert.match(r.summary, /회사 계정으로 올렸어요/)
  assert.deepEqual(await again.settled, [], '끝난 작업의 카드는 되돌리지 않음')
  assert.equal((await cardOf(id)).state, 'done')
  assert.ok(await until(async () => (await q(`select 1 from pro_messages where thread_id=$1 and kind='text' and content->>'text' like '%회사 계정으로 올렸어요%'`, [threadId])).length, 10_000), '결과가 채팅에')
  assert.equal(browser.heldTasks().has(id), false, '끝난 작업은 더 쥐지 않음')
})

test('BR-I-02 다른 서버의 쓸기가 카드를 끊었으면(이 서버의 박동이 임대를 넘겨 멈춤) — 작업의 다음 쓰기는 거절되고 여기의 작업은 멈춘다, 카드는 「끊김」 그대로', async () => {
  const run = browser.runBrowserTask({ userId: user, threadId, goal: '상점에 두 번째 파일을 올려 줘', gates: false })
  const id = await waiting()
  assert.ok(id)
  await q(`update pro_messages set content = jsonb_set(content, '{held,at}', to_jsonb(now() - interval '5 minutes')) where id=$1`, [id])
  const r = await lease.sweep({ ids: [id], me: 'other-pod:1:zzz', leaseMs: 90_000 })
  assert.deepEqual(r.interrupted, [id])
  const left = await cardOf(id)
  assert.equal(left.need, 'restart')
  // the person answers it here meanwhile: the task goes on — and its first write finds the card no longer this server's
  browser.resume(user, browser.choseLine(ACCOUNTS[0]), id)
  const out = await run
  assert.equal(out.lost, true, '여기의 작업은 멈춤')
  assert.equal(out.summary, '')
  const c = await cardOf(id)
  assert.equal(c.state, 'failed')
  assert.equal(c.need, 'restart')
  assert.deepEqual(c, left, '「진행 중」 · 「완료」로 되살아나지 않음')
  assert.equal(browser.heldTasks().has(id), false)
})

test('BR-I-03 다른 서버가 「다시 하기」로 카드를 가져갔으면 — 다음 박동이 알아채고 여기의 작업을 멈춘다', async () => {
  const run = browser.runBrowserTask({ userId: user, threadId, goal: '상점에 세 번째 파일을 올려 줘', gates: false })
  const id = await waiting()
  assert.ok(id)
  await q(`update pro_messages set content = jsonb_set(content, '{held,at}', to_jsonb(now() - interval '5 minutes')) where id=$1`, [id])
  assert.deepEqual((await lease.sweep({ ids: [id], me: 'other-pod:1:zzz', leaseMs: 90_000 })).interrupted, [id])
  const taken = await lease.again({ userId: user, taskId: id, me: 'other-pod:1:zzz', resume: () => new Promise(() => {}) })
  assert.equal(taken.status, 200)
  assert.equal(browser.waitingFor(user, id), true, '여기의 작업은 아직 모르고 기다린다')
  assert.equal(await browser.beat(), 0)
  const out = await run
  assert.equal(out.lost, true)
  const c = await cardOf(id)
  assert.equal(c.state, 'queued')
  assert.equal(c.held.by, 'other-pod:1:zzz', '가져간 서버의 카드 그대로')
  assert.equal(browser.waitingFor(user, id), false)
  assert.ok((await choices(id)).every((x) => x.content.state !== 'pending'))
})

test('BR-I-04 한 서버에서 「다시 하기」와 채팅의 「다시 시도」가 겹치면 — 누름의 이어 가기만 카드를 가져가고, 다른 쪽은 채팅에 아무 말도 남기지 않으며, 되돌리기는 카드를 끊지 않는다', async () => {
  const reason = '서버가 다시 시작되면서 이 작업이 끊겼어요. 「다시 하기」를 누르면 멈춘 자리부터 이어서 해요.'
  const [{ id }] = await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','task',$2) returning id::text as id`, [threadId, {
    title: '네 번째 올리기', goal: '상점에 네 번째 파일을 올려 줘', steps: [{ text: '상점 열기', done: true }], state: 'failed', need: 'restart', reason, summary: reason,
    interrupted: { at: new Date().toISOString(), by: 'restart', was: 'needs_input', need: 'other', question: QUESTION }, url: `${shopUrl}/login`, did: [{ kind: 'goto', text: '127.0.0.1 열기' }] }])
  const before = (await q(`select count(*)::int as n from pro_messages where thread_id=$1 and kind='text'`, [threadId]))[0].n
  const press = await pressAgain(id)
  assert.equal(press.status, 200)
  // the chat's 「다시 시도해 줘: …」 for the same card, on this server, while the press's resume starts
  const chat = await resumeTask({ user: { id: user }, threadId, id })
  assert.equal(chat.taken, true, '채팅의 이어 가기는 가져간 카드를 받지 않는다')
  assert.equal(chat.summary, '')
  assert.ok(await until(async () => (await cardOf(id))?.state === 'needs_input'), '누름의 이어 가기가 다시 묻는다')
  const c = await cardOf(id)
  assert.equal(c.held.run, press.claim)
  await sleep(300)
  assert.equal((await q(`select count(*)::int as n from pro_messages where thread_id=$1 and kind='text'`, [threadId]))[0].n, before, '「이어서 할 작업을 찾지 못했어요」 같은 줄이 채팅에 없다')
  browser.cancel(user, id)
  const r = await press.run
  assert.equal(r.state, 'cancelled')
  assert.deepEqual(await press.settled, [], '끝난 카드는 되돌리지 않음')
  assert.equal((await cardOf(id)).state, 'cancelled')
})
