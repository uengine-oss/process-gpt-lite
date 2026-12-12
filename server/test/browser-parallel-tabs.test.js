// 한 사람의 브라우저 작업 여러 개를 그 사람의 브라우저 탭으로 함께 돌린다(2026-11-29 휴대폰 사진 — NotebookLM 작업 카드가 「대기 · …」로
// 「앞 작업 'AI PMO 과정·PMO 협회 교재 흐름 조사'이(가) 끝나면 시작해요」, 사용자 「지금 브라우저 파드가 1개밖에 없나? 브라우저 세션 1개밖에 못
// 써? 파드를 여러 개 띄우고 할 수가 없나?」). 설계는 docs/browser-parallel-tabs.md.
// 진짜 Chromium · 실제 DB · 대본대로 움직이는 모델(답을 붙잡아 두었다가 놓을 수 있다) · 대본대로 답하는 판정 서버 · 이 폴더의 시험 사이트
// (fixtures/tabs.mjs, 지어낸 페이지). 인터넷 없음. 시험 사용자는 무작위 id(로그인 계정 아님), 끝나면 지운다.
//   BT-P-01 한 사람의 두 작업이 함께 돈다 — 각자 탭에서 사이트에 닿고 시간이 겹치며, 어느 카드도 줄에 서지 않는다
//   BT-P-02 사람마다 상한 3 — 넷째는 줄에 서고 카드가 까닭을 말하며, 하나가 끝나면 시작한다
//   BT-P-03 서버 전체 상한 — 다른 사람의 작업으로 자리가 없으면 줄에 서고(「앞 작업 멈추고 이것부터」 없음), 자리가 나면 시작한다
//   BT-P-04 하나를 멈춰도 다른 하나는 이어서 끝난다
//   BT-P-05 답 카드는 자기 작업의 것 — 두 작업이 함께 물을 때, 한 카드의 답은 그 작업으로만 간다 · 입력창의 말은 판정이 고른 작업으로
//   BT-P-06 받은 파일은 그 파일을 받은 작업의 것이다
//   BT-P-07 실시간 화면은 작업마다 따로 · 새 탭은 그 탭을 연 작업을 따라간다
//   BT-P-08 같은 사이트의 로그인은 한 작업씩 — 다른 작업이 로그인하는 동안 기다렸다가, 그 로그인으로 이어 간다 · 직접 제어는 한 작업씩
//   BT-P-09 두 작업이 함께 승인 카드를 띄워도, 알림의 「취소」는 그 카드의 작업에만 간다
//   BT-P-10 사람의 답을 기다리는 작업은 서버 전체 자리에 세지 않는다 — 답이 없는 카드가 다른 사람의 작업을 막지 않는다
//   BT-P-11 카드를 쓰다 DB 가 실패해도 자리 · 탭이 남지 않는다
//   BT-P-12 에이전트가 시작한 작업 곁의 사람의 작업 — 승인 판정과 카드는 에이전트 작업의 것만
//   BT-P-13 사람을 기다리며 끝난 작업의 탭은 잠시 남아 「직접 제어」가 닿고, 때가 지나면 닫힌다
//   BT-P-14 열려 있는 작업 전체의 상한 — 답을 기다리는 작업도 세어 새 작업은 까닭과 함께 대기, 답을 받은 작업은 새 자리 없이 이어 가 넘지 않는다
//   BT-P-U  상한 판단(lib/browserCapacity.js) · 여러 작업 중 어느 작업에 하는 말인지(판정의 보기와 고르기)
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import path from 'node:path'
import fs from 'node:fs'
import { startTabs } from './fixtures/tabs.mjs'
// (this test's made-up sites run on this machine: the server's browser may open them — lib/privateNet.js)
process.env.PRO_BROWSER_PRIVATE_ALLOW ??= '127.0.0.1,localhost'

// ---- scripted model: the plan, then per goal a list of moves — a tool call, a function of the request, or 'hold' (the answer waits
// until the test lets it go: release) ----
const scripts = {}
const held = new Set() // goals whose model call is held now
const holds = new Map() // goal → resolve
const release = (goal) => { const r = holds.get(goal); holds.delete(goal); held.delete(goal); r?.() }
const bodies = {} // goal → the browser agent's requests
const goalOf = (body) => /Goal: (.*)/.exec(body.messages[0].content)?.[1] || ''
const llm = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', async () => {
    const body = JSON.parse(raw)
    let message
    // (a goal that asks for it gets a title the DB will not take — a lone surrogate: the card's write fails, BT-P-11)
    const first = String(body.messages[1]?.content || '').split('\n')[0]
    if (body.response_format) message = { role: 'assistant', content: JSON.stringify({ title: /깨진 제목/.test(first) ? `${first} \uD800` : first, steps: ['열기', '보기', '정리'] }) }
    else {
      const goal = goalOf(body)
      ;(bodies[goal] ||= []).push(body)
      const s = scripts[goal]
      let step = s.moves[Math.min(s.i++, s.moves.length - 1)]
      while (step === 'hold') {
        await new Promise((r) => { holds.set(goal, r); held.add(goal) })
        step = s.moves[Math.min(s.i++, s.moves.length - 1)]
      }
      const [name, args] = typeof step === 'function' ? step(body) : step
      message = { role: 'assistant', content: null, tool_calls: [{ id: 'call_' + crypto.randomUUID().slice(0, 8), type: 'function', function: { name, arguments: JSON.stringify(args) } }] }
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message }] }))
  })
})
// ---- scripted judge: the made-up sign-in page is a sign-in wall (by what is on it), every other page is fine; which task words are for
// (several tasks' options) is what judged.tasks says ----
const judged = { tasks: [], asked: [] }
const judgeServer = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', () => {
    const { options, state } = JSON.parse(raw)
    const keys = options.map((o) => o.key)
    judged.asked.push({ keys, state })
    let p
    if (keys.includes('login_needed')) p = /로그인해 주세요/.test(state) ? { login_needed: 0.92, ok: 0.04 } : { ok: 0.96 }
    // (the effect gate of a task the agent started: 「지우기」 cannot be undone, anything else only looks)
    else if (keys.includes('irreversible')) p = /Control: "지우기"/.test(state) ? { irreversible: 0.92, look: 0.04 } : { look: 0.94 }
    else if (keys.includes('idle')) p = { busy: 0.95, idle: 0.05 }
    else if (keys.some((k) => /^t\d+steer$/.test(k))) p = judged.tasks.shift() || { other: 1 }
    // (a pick-one question the task is about to ask — is it decided by the context? lib/carryOn.js: not here — the card asks, as these tests expect)
    else if (keys.includes('ask') && keys.some((k) => /^o\d+$/.test(k))) p = { ask: 0.96 }
    else p = { [['ok', 'none', 'other', 'not'].find((k) => keys.includes(k)) || keys[0]]: 0.96 }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ probabilities: p, model: 'scripted' }))
  })
})
await new Promise((r) => llm.listen(0, '127.0.0.1', r))
await new Promise((r) => judgeServer.listen(0, '127.0.0.1', r))
Object.assign(process.env, { PRO_LLM_BASE_URL: `http://127.0.0.1:${llm.address().port}`, PRO_LLM_API_KEY: 'test', PRO_JUDGE_URL: `http://127.0.0.1:${judgeServer.address().port}/judge`, PRO_JUDGE_LLM: '0', PRO_CONTEXT_ROUTER_URL: '' })

const browser = await import('../lib/browser.js')
const { claimPc, _laneFor, _dropLane, KEPT } = browser
const BQ = await import('../lib/browserQueue.js')
const { capacity, PARALLEL } = await import('../lib/browserCapacity.js')
const bus = await import('../lib/bus.js')
const { q, pool } = await import('../lib/supa.js')

const user = crypto.randomUUID()
const other = crypto.randomUUID()
let site, threadId, otherThread
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn, ms = 20_000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await sleep(80) } }
const card = async (goal, t = threadId) => (await q(`select id, content from pro_messages where thread_id=$1 and kind='task' and content->>'goal'=$2 order by created_at desc limit 1`, [t, goal]))[0]
const run = (goal, moves, startUrl, { u = user, t = threadId } = {}) => { scripts[goal] = { i: 0, moves }; return browser.runBrowserTask({ userId: u, threadId: t, goal, startUrl, gates: false }) }
const lastTool = (b) => String([...b.messages].reverse().find((m) => m.role === 'tool')?.content || '')
const lastPage = (b) => JSON.parse([...b.messages].reverse().find((m) => m.role === 'user' && typeof m.content === 'string' && m.content.startsWith('{')).content.split('\n')[0])
const pick = (b, text) => { const el = lastPage(b).els.find((e) => e.text === text); if (!el) throw new Error(`no element "${text}"`); return el.i }
// every event this person's screens get
function listen(u = user) {
  const events = []
  const off = bus.subscribe(u, { writableLength: 0, write(l) { const m = /^event: (\S+)\ndata: (.*)\n\n$/s.exec(l); if (m) events.push({ type: m[1], data: JSON.parse(m[2]) }); return true } })
  return { events, off, states: (id) => events.filter((e) => e.type === 'message' && e.data.id === id).map((e) => e.data.content.state) }
}
const keep = { ...PARALLEL }

before(async () => {
  site = await startTabs()
  ;[{ id: threadId }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','browser tabs test') returning id`, [user])
  ;[{ id: otherThread }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','browser tabs test (other)') returning id`, [other])
  Object.assign(PARALLEL, { person: 3, all: 6, open: 12 })
})
after(async () => {
  Object.assign(PARALLEL, keep)
  for (const g of [...held]) release(g)
  await browser.close(user)
  await browser.close(other)
  await site.close()
  llm.close(); llm.closeAllConnections?.()
  judgeServer.close(); judgeServer.closeAllConnections?.()
  await q('delete from pro_threads where user_id = any($1)', [[user, other]])
  await pool.end()
  for (const u of [user, other]) fs.rmSync(path.join(browser.PROFILES, u), { recursive: true, force: true })
})

test('BT-P-01 한 사람의 두 작업이 함께 돈다 — 각자 탭에서 사이트에 닿고 시간이 겹치며, 어느 카드도 줄에 서지 않는다', async () => {
  const seen = listen()
  const A = 'P1 가 동시 작업', B = 'P1 나 동시 작업'
  const moves = (n) => [['goto', { url: `${site.url}/slow/${n}?ms=1500` }], 'hold', ['note', { text: `${n} 열림` }], ['finish', { summary: `${n}을(를) 열었어요.` }]]
  const t0 = Date.now()
  const ra = run(A, moves('p1a'), `${site.url}/page/p1a`)
  const rb = run(B, moves('p1b'), `${site.url}/page/p1b`)
  assert.ok(await until(() => held.has(A) && held.has(B)), '두 작업이 모두 모델에게 닿지 않았다')
  // both are under way at once, each in a tab of the person's one browser
  const [ca, cb] = [await card(A), await card(B)]
  assert.deepEqual([ca.content.state, cb.content.state], ['running', 'running'])
  const ctx = await browser.contextFor(user)
  assert.ok(ctx.pages().length >= 2, `탭 ${ctx.pages().length}개`)
  assert.equal(browser.activeAllIn(user, threadId).length, 2)
  release(A); release(B)
  const [a, b] = await Promise.all([ra, rb])
  seen.off()
  assert.equal(a.state, 'done', JSON.stringify(a).slice(0, 300))
  assert.equal(b.state, 'done', JSON.stringify(b).slice(0, 300))
  // both reached the site, and their slow pages were open at the same time
  const sa = site.hits.find((h) => h.path === '/slow/p1a'), sb = site.hits.find((h) => h.path === '/slow/p1b')
  assert.ok(sa && sb, '두 작업이 사이트에 닿지 않았다')
  assert.ok(sa.at < sb.end && sb.at < sa.end, `겹치지 않음: a ${sa.at - t0}–${sa.end - t0} ms, b ${sb.at - t0}–${sb.end - t0} ms`)
  assert.match(a.url, /\/slow\/p1a/)
  assert.match(b.url, /\/slow\/p1b/)
  // no card ever stood in line
  assert.ok(![...seen.states(ca.id), ...seen.states(cb.id)].includes('queued'), '줄에 선 카드가 있었다')
  // the extra tab is closed when its task is over (memory): only the first tab is left
  assert.ok(await until(() => ctx.pages().length === 1, 5000), `남은 탭 ${ctx.pages().length}개`)
})

test('BT-P-02 사람마다 상한 3 — 넷째는 줄에 서고 카드가 까닭을 말하며, 하나가 끝나면 시작한다', async () => {
  const goals = ['P2 하나', 'P2 둘', 'P2 셋', 'P2 넷']
  const go = (i) => run(goals[i], ['hold', ['note', { text: `${i + 1}` }], ['finish', { summary: `${goals[i]} 끝` }]], `${site.url}/page/p2${i}`)
  const runs = [go(0), go(1), go(2)]
  assert.ok(await until(() => goals.slice(0, 3).every((g) => held.has(g))), '셋이 함께 돌지 않았다')
  runs.push(go(3))
  const fourth = await until(async () => { const c = await card(goals[3]); return c?.content.state === 'queued' ? c : null })
  assert.ok(fourth, '넷째가 줄에 서지 않았다')
  assert.match(fourth.content.reason, /브라우저 작업 3개가 동시에 진행 중이에요\. 하나가 끝나면 시작해요\./)
  assert.ok(!fourth.content.noFront, '자기 작업이 앞에 있으면 「앞 작업 멈추고 이것부터」가 있어야 한다')
  assert.equal(held.has(goals[3]), false)
  release(goals[1])
  assert.equal((await runs[1]).state, 'done')
  assert.ok(await until(() => held.has(goals[3])), '자리가 났는데 넷째가 시작하지 않았다')
  assert.equal((await card(goals[3])).content.state, 'running')
  for (const g of [goals[0], goals[2], goals[3]]) release(g)
  const all = await Promise.all(runs)
  assert.deepEqual(all.map((r) => r.state), ['done', 'done', 'done', 'done'])
})

test('BT-P-03 서버 전체 상한 — 다른 사람의 작업으로 자리가 없으면 줄에 서고(「앞 작업 멈추고 이것부터」 없음), 자리가 나면 시작한다', async () => {
  PARALLEL.all = 2
  try {
    const mine = ['P3 내 하나', 'P3 내 둘'], theirs = 'P3 다른 사람'
    const runs = mine.map((g, i) => run(g, ['hold', ['note', { text: `${i + 1}` }], ['finish', { summary: `${g} 끝` }]], `${site.url}/page/p3${i}`))
    assert.ok(await until(() => mine.every((g) => held.has(g))))
    const rt = run(theirs, [['note', { text: '열림' }], ['finish', { summary: '다른 사람 끝' }]], `${site.url}/page/p3x`, { u: other, t: otherThread })
    const c = await until(async () => { const x = await card(theirs, otherThread); return x?.content.state === 'queued' ? x : null })
    assert.ok(c, '서버 자리가 없는데 줄에 서지 않았다')
    assert.match(c.content.reason, /지금 이 서버에서 브라우저 작업이 많이 돌고 있어요\. 자리가 나면 바로 시작해요\./)
    assert.equal(c.content.noFront, true, '멈출 자기 작업이 없으면 「앞 작업 멈추고 이것부터」를 내지 않는다')
    assert.deepEqual(await browser.queueAction(other, c.id, 'first'), { ok: false, error: 'nothing of yours ahead to stop' })
    release(mine[0])
    assert.equal((await rt).state, 'done')
    release(mine[1])
    assert.deepEqual((await Promise.all(runs)).map((r) => r.state), ['done', 'done'])
  } finally { PARALLEL.all = 6 }
})

test('BT-P-04 하나를 멈춰도 다른 하나는 이어서 끝난다', async () => {
  const A = 'P4 멈출 작업', B = 'P4 이어 갈 작업'
  const ra = run(A, ['hold', ['finish', { summary: '안 됨' }]], `${site.url}/page/p4a`)
  const rb = run(B, ['hold', ['note', { text: '이어서 함' }], ['finish', { summary: '이어서 끝냈어요.' }]], `${site.url}/page/p4b`)
  assert.ok(await until(() => held.has(A) && held.has(B)))
  const ca = await card(A), cb = await card(B)
  assert.equal(browser.cancel(user, ca.id), true)
  const a = await ra
  assert.equal(a.state, 'cancelled')
  assert.equal((await card(B)).content.state, 'running')
  assert.equal(browser.taskState(user, cb.id)?.state, 'running')
  release(B)
  const b = await rb
  assert.equal(b.state, 'done')
  assert.deepEqual(b.notes, ['이어서 함'])
  release(A)
})

test('BT-P-05 답 카드는 자기 작업의 것 — 두 작업이 함께 물을 때, 한 카드의 답은 그 작업으로만 간다 · 입력창의 말은 판정이 고른 작업으로', async () => {
  const A = 'P5 가 묻는 작업', B = 'P5 나 묻는 작업'
  const ask = (opts) => [['need_user', { reason: '어느 쪽으로 할까요?', options: opts }], (b) => ['note', { text: `받은 답: ${lastTool(b)}` }], ['finish', { summary: '골랐어요.' }]]
  const ra = run(A, ask(['가-1', '가-2']), `${site.url}/page/p5a`)
  const ca = await until(async () => { const c = await card(A); return c?.content.state === 'needs_input' ? c : null })
  const rb = run(B, ask(['나-1', '나-2']), `${site.url}/page/p5b`)
  const cb = await until(async () => { const c = await card(B); return c?.content.state === 'needs_input' ? c : null })
  assert.ok(ca && cb, '두 작업이 함께 묻지 않았다')
  const choices = await q(`select id, content from pro_messages where thread_id=$1 and kind='choice' and content->>'state'='pending'`, [threadId])
  const of = (id) => choices.find((m) => m.content.taskId === id)
  assert.ok(of(ca.id) && of(cb.id), '카드마다 보기 카드가 없다')
  // the composer: words for B among the two — the judge reads which task (all of them listed), never words in code
  const list = browser.activeAllIn(user, threadId)
  assert.deepEqual(list.map((x) => x.taskId), [ca.id, cb.id])
  judged.tasks.push({ t2o1: 0.86, t1answer: 0.04, other: 0.05 })
  const read = await BQ.readActive(list, '나는 두 번째로')
  assert.equal(read.pick, 'answer')
  assert.equal(read.task.taskId, cb.id)
  assert.equal(read.option, 1)
  const asked = judged.asked.at(-1)
  assert.ok(asked.keys.includes('t1steer') && asked.keys.includes('t2o1') && asked.state.includes(A) && asked.state.includes(B))
  assert.equal(await browser.answerWaiting(user, read.task.taskId, { option: read.option, seq: read.task.seq }), true)
  const b = await rb
  assert.equal(b.state, 'done')
  assert.match(b.notes[0], /나-2/)
  // A still waits on its own card: B's answer did not reach it
  assert.equal((await card(A)).content.state, 'needs_input')
  // A's card answered the way the screen answers it (POST /api/choices/:id → its own task)
  browser.resume(user, 'The user chose: 가-1. Continue with that choice.', of(ca.id).content.taskId)
  const a = await ra
  assert.equal(a.state, 'done')
  assert.match(a.notes[0], /가-1/)
  assert.doesNotMatch(a.notes[0], /나-/)
})

test('BT-P-06 받은 파일은 그 파일을 받은 작업의 것이다', async () => {
  const A = 'P6 받는 작업', B = 'P6 받지 않는 작업'
  const ra = run(A, [(b) => ['click', { i: pick(b, '받기') }], ['wait_for_page', { minutes: 0.05 }], ['finish', { summary: '받았어요.' }]], `${site.url}/page/p6a`)
  const rb = run(B, ['hold', ['note', { text: '보기만 함' }], ['finish', { summary: '봤어요.' }]], `${site.url}/page/p6b`)
  const a = await ra
  assert.equal(a.state, 'done', JSON.stringify(a).slice(0, 300))
  release(B)
  const b = await rb
  assert.deepEqual(a.files.map((f) => f.name), ['p6a.txt'])
  assert.deepEqual(b.files, [])
  const ca = await card(A)
  const files = await q(`select content from pro_messages where thread_id=$1 and kind='file' and content->>'name'='p6a.txt'`, [threadId])
  assert.equal(files.length, 1)
  assert.equal(files[0].content.taskId, ca.id)
  assert.match(a.summary, /p6a\.txt 받기/)
})

test('BT-P-07 실시간 화면은 작업마다 따로 · 새 탭은 그 탭을 연 작업을 따라간다', async () => {
  const seen = listen()
  const A = 'P7 가만히 있는 작업', B = 'P7 새 탭 여는 작업'
  const ra = run(A, ['hold', ['note', { text: '그대로' }], ['finish', { summary: '그대로예요.' }]], `${site.url}/page/p7a`)
  const rb = run(B, [(b) => ['click', { i: pick(b, '새 탭') }], 'hold', (b) => ['note', { text: lastPage(b).url }], ['finish', { summary: '새 탭에서 봤어요.' }]], `${site.url}/page/p7b`)
  assert.ok(await until(() => held.has(A) && held.has(B)))
  const ca = await card(A), cb = await card(B)
  // each task's own address in its live view (lastFrame by its card)
  assert.match(browser.lastFrame(user, ca.id).url, /\/page\/p7a/)
  assert.match(browser.lastFrame(user, cb.id).url, /\/pop\/p7b/)
  release(B)
  const b = await rb
  assert.match(b.notes[0], /\/pop\/p7b/, 'B 의 다음 보기가 B 가 연 새 탭이 아니었다')
  release(A)
  const a = await ra
  seen.off()
  assert.equal(a.state, 'done')
  const frames = (id) => seen.events.filter((e) => e.type === 'browser.frame' && e.data.taskId === id)
  assert.ok(frames(ca.id).length && frames(cb.id).length, '작업마다 프레임이 오지 않았다')
  // (a task's frames never show the other task's page — before its own page opens they may show what its tab showed before)
  assert.ok(frames(ca.id).some((f) => /\/page\/p7a/.test(f.data.url)))
  assert.ok(!frames(ca.id).some((f) => /p7b/.test(f.data.url)), `A 의 프레임에 B 의 주소: ${[...new Set(frames(ca.id).map((f) => f.data.url))]}`)
  assert.ok(!frames(cb.id).some((f) => /p7a/.test(f.data.url)), `B 의 프레임에 A 의 주소: ${[...new Set(frames(cb.id).map((f) => f.data.url))]}`)
  assert.ok(frames(cb.id).some((f) => /\/pop\/p7b/.test(f.data.url)), 'B 의 화면이 새 탭으로 가지 않았다')
})

test('BT-P-08 같은 사이트의 로그인은 한 작업씩 — 다른 작업이 로그인하는 동안 기다렸다가 그 로그인으로 이어 간다 · 직접 제어는 한 작업씩', async () => {
  const seen = listen()
  const A = 'P8 먼저 로그인하는 작업', B = 'P8 기다리는 작업'
  const done = (n) => [['note', { text: `${n} 로그인 뒤` }], ['finish', { summary: `${n} 끝` }]]
  const ra = run(A, done('가'), `${site.url}/login`)
  await until(async () => (await card(A))?.content.state === 'needs_input')
  const rb = run(B, done('나'), `${site.url}/login`)
  // B comes to the same sign-in while A waits for the person there: it waits for A's turn, without asking the person
  const cb = await until(async () => { const c = await card(B); return c?.content.state === 'running' ? c : null })
  await until(() => seen.events.some((e) => e.type === 'status' && /로그인하는 중이라 기다리는 중/.test(e.data.text || '')), 10_000)
  assert.ok(seen.events.some((e) => e.type === 'status' && /'P8 먼저 로그인하는 작업' 작업이 127\.0\.0\.1에 로그인하는 중이라 기다리는 중/.test(e.data.text || '')), 'B 의 줄에 기다리는 까닭이 없다')
  const ca = await card(A)
  assert.equal(ca.content.need, 'login')
  // the person signs in in A's tab (직접 로그인: the big 「로그인」 at the top of that page) — and 직접 제어 is one task's at a time
  assert.deepEqual(await browser.input(user, { taskId: ca.id, type: 'click', x: 0.5, y: 0.1 }), { ok: true })
  const busy = await browser.input(user, { taskId: cb.id, type: 'scroll', dy: 10 })
  assert.equal(busy.ok, false)
  assert.equal(busy.busy, A)
  const a = await ra
  assert.equal(a.state, 'done', JSON.stringify(a).slice(0, 300))
  const b = await rb
  seen.off()
  assert.equal(b.state, 'done', JSON.stringify(b).slice(0, 300))
  // B never asked the person: it went on with the sign-in A's tab made (its page loaded again, with the browser's cookie)
  assert.ok(!seen.states(cb.id).includes('needs_input'), 'B 가 사람에게 로그인을 물었다')
  const reload = site.hits.filter((h) => h.path === '/login' && /signed=1/.test(h.cookie))
  assert.ok(reload.length >= 2, `로그인 뒤 다시 연 /login ${reload.length}번`)
  // after A gave control back, B's screen takes input
  browser.resume(user, 'given back', ca.id)
  assert.equal((await browser.input(user, { taskId: cb.id, type: 'scroll', dy: 10 })).ok, false) // (B is over: its page is closed)
})

test('BT-P-09 두 작업이 함께 승인 카드를 띄워도, 알림의 「취소」는 그 카드의 작업에만 간다', async () => {
  const A = 'P9 가 승인 작업', B = 'P9 나 승인 작업'
  const asks = (what) => [['approve', { summary: `${what}을(를) 보낼까요?` }], (b) => ['note', { text: `승인: ${lastTool(b)}` }], ['finish', { summary: '답을 받았어요.' }]]
  const ra = run(A, asks('가 메일'), `${site.url}/page/p9a`)
  const ca = await until(async () => { const c = await card(A); return c?.content.state === 'needs_input' ? c : null })
  const rb = run(B, asks('나 메일'), `${site.url}/page/p9b`)
  const cb = await until(async () => { const c = await card(B); return c?.content.state === 'needs_input' ? c : null })
  assert.ok(ca && cb, '두 작업이 함께 승인을 묻지 않았다')
  const approvals = await q(`select id, content from pro_messages where thread_id=$1 and kind='choice' and content->>'state'='pending' and (content->>'approval')::boolean`, [threadId])
  const of = (id) => approvals.find((m) => m.content.taskId === id)
  // the notification's 「취소」 for B's card (lib/askPerson.js → answerCard): B only
  assert.equal(await browser.answerCard(user, of(cb.id).id, '취소'), true)
  const b = await rb
  assert.match(b.notes[0], /declined/)
  assert.equal((await card(A)).content.state, 'needs_input', 'B 의 답이 A 에 갔다')
  // a card of A answered as if it were B's: refused (the card names its own task)
  assert.equal(await browser.answerCard(user, of(cb.id).id, '취소'), false)
  assert.equal(await browser.answerCard(user, of(ca.id).id, '취소'), true)
  const a = await ra
  assert.match(a.notes[0], /declined/)
})

test('BT-P-10 사람의 답을 기다리는 작업은 서버 전체 자리에 세지 않는다 — 답이 없는 카드가 다른 사람의 작업을 막지 않는다', async () => {
  PARALLEL.all = 2
  try {
    const mine = ['P10 내 묻는 작업 하나', 'P10 내 묻는 작업 둘'], theirs = 'P10 다른 사람의 작업'
    const runs = mine.map((g, i) => run(g, [['need_user', { reason: '어느 쪽?', options: ['하나', '둘'] }], (b) => ['note', { text: lastTool(b) }], ['finish', { summary: '골랐어요.' }]], `${site.url}/page/p10${i}`))
    for (const g of mine) assert.ok(await until(async () => (await card(g))?.content.state === 'needs_input'), `${g} 가 묻지 않았다`)
    // two places taken by tasks waiting on their person: the server's cap (2) does not hold the other person's task
    const rt = run(theirs, [['note', { text: '열림' }], ['finish', { summary: '다른 사람 끝' }]], `${site.url}/page/p10x`, { u: other, t: otherThread })
    const t = await rt
    assert.equal(t.state, 'done')
    const states = await q(`select content->>'state' s from pro_messages where id=$1`, [(await card(theirs, otherThread)).id])
    assert.equal(states[0].s, 'done')
    // the person's own cap still counts them
    assert.equal(browser.underWayCount(user), 2)
    for (const g of mine) {
      const c = (await q(`select id, content from pro_messages where thread_id=$1 and kind='choice' and content->>'state'='pending' and content->>'taskId'=$2`, [threadId, (await card(g)).id]))[0]
      browser.resume(user, 'The user chose: 하나. Continue with that choice.', c.content.taskId)
    }
    assert.deepEqual((await Promise.all(runs)).map((r) => r.state), ['done', 'done'])
  } finally { PARALLEL.all = 6 }
})

test('BT-P-11 카드를 쓰다 DB 가 실패해도 자리 · 탭이 남지 않는다', async () => {
  const A = 'P11 첫 탭을 쥔 작업', B = 'P11 깨진 제목 작업'
  const ra = run(A, ['hold', ['note', { text: '그대로' }], ['finish', { summary: '끝.' }]], `${site.url}/page/p11a`)
  assert.ok(await until(() => held.has(A)))
  const ctx = await browser.contextFor(user)
  const pages0 = ctx.pages().length
  // B takes a tab of its own while it plans; its card's next write fails (the title the DB will not take)
  await assert.rejects(run(B, [['finish', { summary: '안 됨' }]], `${site.url}/page/p11b`))
  assert.equal(browser.underWayCount(user), 1, '실패한 작업의 자리가 남았다')
  assert.ok(await until(() => ctx.pages().length === pages0, 5000), `탭 ${ctx.pages().length}개 (전 ${pages0})`)
  // the places are there for the next tasks: two more start at once beside A
  const more = ['P11 다음 하나', 'P11 다음 둘'].map((g, i) => run(g, [['note', { text: 'ok' }], ['finish', { summary: '끝.' }]], `${site.url}/page/p11${i}`))
  assert.deepEqual((await Promise.all(more)).map((r) => r.state), ['done', 'done'])
  release(A)
  assert.equal((await ra).state, 'done')
})

test('BT-P-12 에이전트가 시작한 작업 곁의 사람의 작업 — 승인 판정과 카드는 에이전트 작업의 것만', async () => {
  const A = 'P12 에이전트가 시작한 작업', B = 'P12 사람이 시킨 작업'
  const press = [(b) => ['click', { i: pick(b, '지우기') }], (b) => ['finish', { summary: /^not done/.test(lastTool(b)) ? '누르지 않았어요.' : '눌렀어요.' }]]
  scripts[A] = { i: 0, moves: press }
  scripts[B] = { i: 0, moves: press }
  const asked0 = judged.asked.filter((x) => x.keys.includes('irreversible')).length
  const ra = browser.runBrowserTask({ userId: user, threadId, goal: A, startUrl: `${site.url}/page/p12a`, gates: false, own: true, byAgent: true, said: ['테스트 페이지를 정리해 줘'], sites: ['127.0.0.1'] })
  const approval = await until(async () => (await q(`select id, content from pro_messages where thread_id=$1 and kind='choice' and content->>'state'='pending' and (content->>'approval')::boolean`, [threadId])).find((m) => /지우기/.test(m.content.question || '')))
  assert.ok(approval, '에이전트 작업의 승인 카드')
  const b = await run(B, press, `${site.url}/page/p12b`)
  assert.equal(b.state, 'done')
  assert.match(b.summary, /^눌렀어요/)
  assert.ok(await until(() => site.hits.some((h) => h.path === '/did/p12b'), 3000), '사람의 작업은 눌렀다')
  assert.equal(judged.asked.filter((x) => x.keys.includes('irreversible')).length - asked0, 1, '판정은 에이전트 작업의 누르기에만')
  const ca = await card(A)
  assert.equal(ca.content.state, 'needs_input', '사람의 작업이 에이전트 작업의 기다림을 풀었다')
  assert.equal(approval.content.taskId, ca.id)
  assert.equal(await browser.answerCard(user, approval.id, '취소'), true)
  const a = await ra
  assert.match(a.summary, /^누르지 않았어요/)
  assert.ok(!site.hits.some((h) => h.path === '/did/p12a'), '에이전트 작업은 누르지 않았다')
})

test('BT-P-13 사람을 기다리며 끝난 작업의 탭은 잠시 남아 「직접 제어」가 닿고, 때가 지나면 닫힌다', async () => {
  const keepMs = KEPT.ms
  KEPT.ms = 1500
  try {
    const A = 'P13 첫 탭을 쥔 작업', B = 'P13 아무것도 못 한 작업'
    const ra = run(A, ['hold', ['note', { text: '그대로' }], ['finish', { summary: '끝.' }]], `${site.url}/page/p13a`)
    assert.ok(await until(() => held.has(A)))
    const ctx = await browser.contextFor(user)
    const pages0 = ctx.pages().length
    // B did nothing in the browser: it ends needing the person (확인 필요) — its tab stays for 「직접 제어」 on its card
    const b = await run(B, [['finish', { summary: '했어요.' }]], `${site.url}/page/p13b`)
    assert.equal(b.state, 'needs_review')
    const cb = await card(B)
    assert.equal(ctx.pages().length, pages0 + 1, '끝난 작업의 탭이 남지 않았다')
    assert.deepEqual(await browser.input(user, { taskId: cb.id, type: 'scroll', dy: 10 }), { ok: true })
    // the time is up: the tab closes, and its card's screen is gone
    assert.ok(await until(() => ctx.pages().length === pages0, 5000), `탭 ${ctx.pages().length}개`)
    assert.deepEqual(await browser.input(user, { taskId: cb.id, type: 'scroll', dy: 10 }), { ok: false, gone: true })
    release(A)
    assert.equal((await ra).state, 'done')
  } finally { KEPT.ms = keepMs }
})

test('BT-P-14 열려 있는 작업 전체의 상한 — 답을 기다리는 작업도 세어 새 작업은 까닭과 함께 대기, 답을 받은 작업은 새 자리 없이 이어 가 넘지 않는다', async () => {
  Object.assign(PARALLEL, { all: 6, open: 2 })
  try {
    const mine = ['P14 내 묻는 작업 하나', 'P14 내 묻는 작업 둘'], theirs = 'P14 다른 사람의 작업'
    const runs = mine.map((g, i) => run(g, [['need_user', { reason: '어느 쪽?', options: ['하나', '둘'] }], 'hold', (b) => ['note', { text: lastTool(b) }], ['finish', { summary: '골랐어요.' }]], `${site.url}/page/p14${i}`))
    for (const g of mine) assert.ok(await until(async () => (await card(g))?.content.state === 'needs_input'), `${g} 가 묻지 않았다`)
    // two tasks open (both waiting on their person): the other person's task waits, and says why — nothing of theirs to stop for it
    const rt = run(theirs, [['note', { text: '열림' }], ['finish', { summary: '다른 사람 끝' }]], `${site.url}/page/p14x`, { u: other, t: otherThread })
    const c = await until(async () => { const x = await card(theirs, otherThread); return x?.content.state === 'queued' ? x : null })
    assert.ok(c, '열린 작업이 상한인데 대기하지 않았다')
    assert.match(c.content.reason, /^지금 이 서버에 열려 있는 브라우저 작업이 많아요\(답을 기다리는 작업 포함\)\. 하나가 끝나면 시작해요\.$/)
    assert.equal(c.content.noFront, true)
    // the first one is answered: it goes on in the place it holds — the other person's task still waits (never three open)
    const answer = async (g) => {
      const x = (await q(`select content from pro_messages where thread_id=$1 and kind='choice' and content->>'state'='pending' and content->>'taskId'=$2`, [threadId, (await card(g)).id]))[0]
      browser.resume(user, 'The user chose: 하나. Continue with that choice.', x.content.taskId)
    }
    await answer(mine[0])
    assert.ok(await until(() => held.has(mine[0])), '답을 받은 작업이 이어 가지 않았다')
    assert.equal((await card(mine[0])).content.state, 'running')
    assert.equal((await card(theirs, otherThread)).content.state, 'queued', '열린 작업이 셋이 되었다')
    // it ends: its place goes to the one in line
    release(mine[0])
    assert.equal((await runs[0]).state, 'done')
    assert.equal((await rt).state, 'done')
    await answer(mine[1])
    assert.ok(await until(() => held.has(mine[1])))
    release(mine[1])
    assert.equal((await runs[1]).state, 'done')
  } finally { Object.assign(PARALLEL, { all: 6, open: 12 }) }
})

test('BT-P-U PC 의 브라우저는 기다림 없이 잡는다 — 먼저 잡은 작업이 있으면 다른 작업은 잡지 못하고, 놓으면 잡을 수 있다', () => {
  const who = crypto.randomUUID()
  const a = _laneFor(who), b = _laneFor(who)
  b.session = a.session
  try {
    assert.equal(claimPc(a), true)
    // (a has not opened the PC's browser yet — no driver: its claim alone keeps b off it)
    assert.equal(a.driver, null)
    assert.equal(claimPc(b), false)
    _dropLane(a)
    assert.equal(claimPc(b), true)
  } finally { _dropLane(a); _dropLane(b) }
})

test('BT-P-U 상한 판단 — 사람마다 · PC 는 하나씩 · 서버 전체(0 = 없음)', () => {
  Object.assign(PARALLEL, { person: 3, all: 6, open: 12 })
  assert.deepEqual(capacity({ mine: 2, all: 5 }), { ok: true })
  assert.deepEqual(capacity({ mine: 3, all: 3 }), { ok: false, why: 'person' })
  assert.deepEqual(capacity({ mine: 1, all: 6 }), { ok: false, why: 'all' })
  assert.deepEqual(capacity({ mine: 1, all: 2, pc: true, toPc: true }), { ok: false, why: 'pc' })
  assert.deepEqual(capacity({ mine: 1, all: 2, pc: true, toPc: false }), { ok: true })
  assert.deepEqual(capacity({ mine: 1, all: 2, open: 12 }), { ok: false, why: 'open' })
  assert.deepEqual(capacity({ mine: 1, all: 2, open: 11 }), { ok: true })
  PARALLEL.all = 0
  PARALLEL.open = 0
  assert.deepEqual(capacity({ mine: 0, all: 500, open: 500 }), { ok: true })
  PARALLEL.person = 1
  assert.deepEqual(capacity({ mine: 1, all: 1 }), { ok: false, why: 'person' })
  Object.assign(PARALLEL, { person: 3, all: 6, open: 12 })
})

test('BT-P-U 여러 작업 중 어느 작업에 하는 말인지 — 보기는 작업마다, 잠긴 기다림에는 답이 없고, 고르기는 한 작업만', () => {
  const list = [
    { taskId: 'a', title: '노트북 만들기', waiting: true, question: '어느 노트북?', options: ['하나', '둘'], seq: 2 },
    { taskId: 'b', title: '결제', waiting: true, question: '결제할까요?', options: ['승인', '취소'], locked: true, seq: 1 },
    { taskId: 'c', title: '검색', waiting: false },
  ]
  const keys = BQ.tasksOptions(list).map((o) => o.key)
  assert.deepEqual(keys, ['t1o0', 't1o1', 't1answer', 't1steer', 't2steer', 't3steer', 'replace', 'other'])
  // the likeliest task, then the single-task rule for it
  assert.deepEqual(BQ.tasksPick({ t3steer: 0.8, t1answer: 0.1 }, list).task?.taskId, 'c')
  assert.equal(BQ.tasksPick({ t3steer: 0.8 }, list).pick, 'steer')
  const one = BQ.tasksPick({ t1o1: 0.75, t1answer: 0.1 }, list)
  assert.deepEqual([one.pick, one.task.taskId, one.option], ['answer', 'a', 1])
  // spread between tasks, none at the bar: nobody's
  assert.deepEqual(BQ.tasksPick({ t1steer: 0.4, t3steer: 0.4 }, list).task, null)
  // a locked wait (an approval) never takes an answer from the composer
  assert.equal(BQ.tasksPick({ t2steer: 0.1, t2answer: 0.85 }, list).pick, 'other')
  // what queueDefault reads: the same shares as one task's
  assert.equal(BQ.queueDefault(BQ.tasksPick({ replace: 0.8, t1steer: 0.1 }, list).p), 'first')
  // the room judge reads them all
  const ctx = BQ.taskContext(list, [])
  assert.ok(ctx.includes('노트북 만들기') && ctx.includes('결제') && ctx.includes('검색'))
})
