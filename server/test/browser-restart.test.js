// A browser task waiting on the person's card when its server is told to stop (a deploy's SIGTERM), inside this test's process — a real
// Chromium on the local test shop and a scripted stand-in for the model (like browser-tasks.test.js). 2026-12-03, M-1202-08:
//   BR-I-01 the server says it holds the card, with the work done so far (beat) · told to stop, it cuts the card off honestly (「끊김」,
//           the question it waited on kept, its question card closed — interruptHeld) · 「다시 하기」 goes on from the card on the next
//           server: the agent is told what was done and that the question was never answered, asks again, and finishes
//   node --test test/browser-restart.test.js
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import path from 'node:path'
import fs from 'node:fs'
import { startShop } from './fixtures/shop.mjs'
process.env.PRO_BROWSER_PRIVATE_ALLOW ??= '127.0.0.1,localhost'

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
      seen.push({ resumed, cut, did: /What was already done \(oldest first\):\n- (.*)/.exec(all)?.[1] || '' })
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

test('BR-I-01 카드를 기다리는 작업: 박동에 「쥔 서버 · 한 일」, 멈추라는 신호에 「끊김」(물음 남김 · 물음 카드 닫힘), 다시 하기로 이어서 끝', async () => {
  const goal = '상점에 파일을 올려 줘'
  const run = browser.runBrowserTask({ userId: user, threadId, goal, gates: false })
  const id = await until(async () => (await q(`select id::text as id from pro_messages where thread_id=$1 and kind='task' and content->>'state'='needs_input'`, [threadId]))[0]?.id)
  assert.ok(id, '작업이 카드에서 사람을 기다린다')
  let c = await cardOf(id)
  assert.equal(c.held?.by, lease.SERVER_ID, '카드는 처음부터 이 서버가 쥐었다고 말한다')
  assert.ok(c.did?.some((d) => /127\.0\.0\.1/.test(d.text)), `기다리는 카드에 여기까지 한 일: ${JSON.stringify(c.did)}`)
  assert.ok(browser.heldTasks().has(id))
  assert.equal(browser.waitingFor(user, id), true)
  // the beat: the database's time, the same holder
  await q(`update pro_messages set content = content || '{"held":{"by":"x","at":"2000-01-01T00:00:00Z"}}'::jsonb where id=$1`, [id])
  assert.ok(await browser.beat() >= 1)
  c = await cardOf(id)
  assert.equal(c.held.by, lease.SERVER_ID)
  assert.ok(Date.now() - Date.parse(c.held.at) < 60_000, '박동이 지금 시각으로 고쳐 씀')
  const [ask] = await choices(id)
  assert.equal(ask.content.state, 'pending')

  // SIGTERM: this server cuts off what it holds
  const cut = await browser.interruptHeld()
  assert.deepEqual(cut, [id])
  c = await cardOf(id)
  assert.equal(c.state, 'failed')
  assert.equal(c.need, 'restart')
  assert.match(c.reason, /「다시 하기」를 누르면 멈춘 자리부터 이어서 해요/)
  assert.equal(c.interrupted.by, 'stop')
  assert.equal(c.interrupted.was, 'needs_input')
  assert.equal(c.interrupted.question, QUESTION)
  assert.ok(c.did?.length, '한 일이 카드에 남음')
  const closed = (await choices(id))[0].content
  assert.equal(closed.state, 'expired')
  assert.equal(closed.cutOff, true)

  // (this process goes on, where a stopped server would be gone: its task is let go here, and its card put back as the stopping server left it)
  const left = await cardOf(id)
  browser.cancel(user, id)
  await run
  await q('update pro_messages set content=$2 where id=$1', [id, left])

  // 「다시 하기」 on the next server: the same card, from where it stopped
  seen.length = 0
  const again = browser.runBrowserTask({ userId: user, threadId, resume: id, gates: false })
  const asked = await until(async () => (await choices(id)).find((x) => x.content.state === 'pending'))
  assert.ok(asked, '이어 간 작업이 물음을 다시 묻는다')
  assert.ok(seen.some((s) => s.resumed && s.cut === QUESTION), `모델은 끊기기 전에 묻던 물음을 듣는다: ${JSON.stringify(seen)}`)
  assert.ok(seen.some((s) => /127\.0\.0\.1/.test(s.did)), '모델은 한 일을 듣는다')
  c = await cardOf(id)
  assert.equal(c.state, 'needs_input')
  assert.equal(c.need, 'choice')
  assert.equal(c.held.by, lease.SERVER_ID)
  browser.resume(user, browser.choseLine(ACCOUNTS[1]), id)
  const r = await again
  assert.equal(r.state, 'done')
  assert.match(r.summary, /회사 계정으로 올렸어요/)
  assert.equal((await cardOf(id)).state, 'done')
  assert.equal(browser.heldTasks().has(id), false, '끝난 작업은 더 쥐지 않음')
})
