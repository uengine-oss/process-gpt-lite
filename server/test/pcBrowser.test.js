// 내 PC 의 Claude Code · Codex 가 앱의 브라우저를 쓴다 — 서버 쪽 조각(lib/localAgents/pcBrowser.js, change local-agent-browser-mcp), DB · 브라우저 없이:
//   PB-U-01 작업의 모델에게 주던 것(동작의 결과 · 읽은 페이지 JSON + 힌트 · 화면 사진)을 그대로 골라 CLI 에 돌려준다
//   PB-U-02 조종사(Pilot): 첫 열기는 첫 페이지 읽기가 답하고, CLI 의 동작은 기다리던 작업 루프에 넘어가 그 뒤 페이지로 답한다 —
//           앞 동작이 아직이면 busy, 루프가 바쁠 때 온 동작은 줄에 섰다 다음 물음에 넘어간다, 작업이 끝나면 기다리던 호출은 over
//   PB-U-03 CLI 가 한동안 쓰지 않거나(idle) 실행이 끝나면(stillOn false) 작업은 그 말로 끝난다 — 브라우저를 헛되이 잡아 두지 않는다
//   PB-U-04 작업을 부른 이 = 그 실행의 채팅 · 그 실행에 사람이 한 말(최근 셋) — 말이 없으면 읽기만(why)
//   PB-U-05 call(): 열기 → 동작 → 보기 → 끝, 작업 카드 id 로 조종사를 등록하고 끝나면 지운다, 읽기만 작업은 그 까닭을 한 번 말한다,
//           주소가 아닌 열기 · 열지 않은 채 동작 · 모르는 도구는 거절, 끝난 작업은 한 번 말한 뒤 새로 열 수 있다
//   PB-U-06 동작의 인자는 그 동작이 받는 것만 넘어간다(서버만 정하는 값은 CLI 가 못 넣는다)
//   PB-U-07 실행의 도구 토큰을 받는 데스크톱에만 browser 를 알린다(caps liteBrowser)
//   PB-U-09 서버도 그 실행의 데스크톱이 브라우저 도구를 알렸는지 본다(아니면 403 no_browser)
//   PB-U-10 다른 작업 뒤 줄 · 카드에서 묻는 중 · 한 사람의 작업 상한 — 호출이 그 까닭을 듣는다
//   PB-U-11 끝난 작업은 잠시 뒤 서버의 메모리에서 지우고, 그림은 바로 버린다
//   PB-U-08 구매 관문은 작업의 목표(CLI 가 쓴 하려는 일 + 사람의 말)로 살 것이 있는지, 사람의 말로 묻지 않고 살지를 본다 — CLI 의 말만으로는 묻는다
// Run: node --test test/pcBrowser.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { buyJudge } from './buyJudge.mjs'

const PB = await import('../lib/localAgents/pcBrowser.js')
const PT = await import('../lib/localAgents/pcTools.js')
const D = await import('../lib/localAgents/devices.js')
const { withLang } = await import('../lib/lang.js')

const PAGE = (text, extra = {}) => JSON.stringify({ url: 'http://127.0.0.1/shop', title: '가상 상점', text, els: [{ i: 1, tag: 'button', text: '다시 주문하기' }], ...extra })
const SHOT = 'AAAA'
// what the loop (lib/browser.js drive) gives its model after an action: the action's result, the page as read (JSON, then hints), its picture
const after = (result, text, hint = '') => [
  { role: 'system', content: 'Goal: …' },
  { role: 'assistant', content: null, tool_calls: [{ id: 'x', type: 'function', function: { name: 'click', arguments: '{}' } }] },
  { role: 'tool', tool_call_id: 'x', content: result },
  { role: 'user', content: `${PAGE(text)}${hint ? `\n${hint}` : ''}` },
  { role: 'user', content: [{ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${SHOT}` } }] },
]
const first = (text) => [{ role: 'system', content: 'Goal: …' }, { role: 'user', content: PAGE(text) }, { role: 'user', content: [{ type: 'image_url', image_url: { url: `data:image/jpeg;base64,${SHOT}` } }] }]
const callOf = (m) => ({ name: m.tool_calls[0].function.name, args: JSON.parse(m.tool_calls[0].function.arguments) })
const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms))

test('PB-U-01 모델에게 주던 것 그대로: 결과 · 페이지 JSON · 힌트 · 사진', () => {
  const o = PB.observe(after('clicked', '주문번호 B-5678', 'Hint: the page changed'))
  assert.equal(o.result, 'clicked')
  assert.equal(JSON.parse(o.snap).text, '주문번호 B-5678')
  assert.equal(o.hint, 'Hint: the page changed')
  assert.equal(o.image, SHOT)
  // the first read: no action came before it
  const f = PB.observe(first('주문번호 A-1234'))
  assert.equal(f.result, null)
  assert.equal(JSON.parse(f.snap).text, '주문번호 A-1234')
  assert.equal(f.image, SHOT)
  // no picture (the screenshot failed): none
  assert.equal(PB.observe(after('ok', 'x').slice(0, 4)).image, '')
})

test('PB-U-02 조종사: 열기 → 동작 → busy · 줄 서기 → 끝나면 over', async () => {
  const p = new PB.Pilot({ idleMs: 60_000, checkMs: 60_000 })
  const open = { name: 'open', args: {}, promise: null, resolve: null }
  open.promise = new Promise((r) => { open.resolve = r })
  p.inflight = open
  // the loop's first ask answers the open with the page, and waits for the next action
  const ask1 = p.next(first('주문번호 A-1234'))
  const opened = await open.promise
  assert.equal(opened.kind, 'page')
  assert.match(opened.snap, /A-1234/)
  // an action → the parked loop gets it as a model's tool call
  const clicked = p.act('click', { i: 1 })
  const m1 = await ask1
  assert.deepEqual(callOf(m1), { name: 'click', args: { i: 1 } })
  // a second action while the first is not seen through: busy (one at a time)
  assert.deepEqual(await p.act('click', { i: 2 }), { kind: 'busy' })
  // a look meanwhile waits for the same answer
  const look = p.pending()
  assert.ok(look)
  // the loop reads the page after it: the click's call and the look get it
  const ask2 = p.next(after('clicked', '주문번호 B-5678'))
  const r1 = await clicked
  assert.equal(r1.kind, 'page')
  assert.equal(r1.result, 'clicked')
  assert.equal((await look).result, 'clicked')
  // the loop is busy (not parked): an action now waits in line and is handed at its next ask
  const parked = p.parked
  p.parked = null
  const typed = p.act('type', { i: 3, text: '마우스' })
  assert.ok(p.queued)
  parked.resolve(null)
  void ask2
  const m2 = await p.next(after('nothing', '같은 페이지'))
  assert.deepEqual(callOf(m2), { name: 'type', args: { i: 3, text: '마우스' } })
  // the task ended while the type waited: it hears so; after that every action is over
  p.settle({ state: 'cancelled', summary: '사람이 멈췄어요' })
  assert.deepEqual(await typed, { kind: 'over' })
  assert.deepEqual(await p.act('click', { i: 1 }), { kind: 'over' })
  assert.equal(p.over.state, 'cancelled')
})

test('PB-U-03 CLI 가 조용하거나 실행이 끝나면 작업이 그 말로 끝난다', async () => {
  // idle: the loop waiting, nothing from the CLI for idleMs
  const p = new PB.Pilot({ idleMs: 40, checkMs: 10, idleText: '한동안 쓰지 않아 마쳤어요' })
  const m = await p.next(first('x'))
  assert.deepEqual(callOf(m), { name: 'finish', args: { summary: '한동안 쓰지 않아 마쳤어요' } })
  // the run over (checked while it waits)
  let on = true
  const q = new PB.Pilot({ idleMs: 60_000, checkMs: 10, stillOn: async () => on, offText: '실행이 끝나 마쳤어요' })
  const waiting = q.next(first('x'))
  await tick(30)
  assert.equal(q.ending, '', 'still on: it waits')
  on = false
  assert.deepEqual(callOf(await waiting), { name: 'finish', args: { summary: '실행이 끝나 마쳤어요' } })
  // asked to end while the loop is busy: the finish is its next answer
  const r = new PB.Pilot({ idleMs: 60_000, checkMs: 60_000 })
  r.end('그만')
  assert.deepEqual(callOf(await r.next(first('x'))), { name: 'finish', args: { summary: '그만' } })
})

test('PB-U-04 작업을 부른 이: 그 실행의 채팅과 사람이 그 실행에 직접 친 말(30분 안 · 파일만 보낸 메시지의 채움 문구는 빼고)', () => {
  const ago = (min) => new Date(Date.now() - min * 60_000).toISOString()
  const job = { id: 'j1', thread_id: 't1', chat: { messages: [
    { id: 'm0', typed: '한 시간 전의 말', text: '한 시간 전의 말', at: ago(60) },
    { id: 'm1', text: '넘겨준 목표(라우터가 쓴 말)', at: ago(9) }, { id: 'm2', typed: '첨부한 파일을 확인해 줘', text: '첨부한 파일을 확인해 줘\n\n<파일 주소>', filler: true, at: ago(8) },
    { id: 'm3', typed: '가상 상점에서 다시 주문해 줘', text: '가상 상점에서 다시 주문해 줘 (첨부 …)', at: ago(7) },
    { id: 'm4', typed: '두 번째', text: '두 번째', at: ago(6) }, { id: 'm5', typed: '세 번째', text: '세 번째', at: ago(5) }, { id: 'm6', typed: '표시 없는 때', text: '표시 없는 때' }] } }
  const w = PB.runWords(job)
  assert.equal(w.msgId, 'm5')
  assert.equal(w.said, '가상 상점에서 다시 주문해 줘\n\n두 번째\n\n세 번째', 'the last three they typed — not the CLI\'s words, not the filler, not an hour ago, not without a time')
  assert.deepEqual(PB.callerOfRun(job), { threadId: 't1', turn: null, how: 'thread', request: { msgId: 'm5', said: w.said } })
  // only a files-only message, or words an hour old: nobody's words — it only reads
  assert.match(PB.callerOfRun({ id: 'j3', thread_id: 't3', chat: { messages: [job.chat.messages[2]] } }).why, /no words/)
  assert.match(PB.callerOfRun({ id: 'j4', thread_id: 't4', chat: { messages: [job.chat.messages[0]] } }).why, /no words/)
  const none = PB.callerOfRun({ id: 'j2', thread_id: 't2', chat: { messages: [] } })
  assert.equal(none.request, undefined)
  assert.match(none.why, /no words/)
})

// a fake task: startTask calls run with the pilot registered on its card; the loop is the one above, scripted
function fakeDeps({ attended = true, readOnlyWhy = '', script = null } = {}) {
  const seen = { starts: [], cards: [], loopCalls: [] }
  const B = { pilot: null }
  const start = async (input, { run, callerOf }) => {
    const who = await callerOf()
    seen.starts.push({ input, who })
    const running = run({ goal: input.goal, byAgent: true, onCard: (id) => seen.cards.push(id) })
    return { id: 'task-1', run: running, attended, readOnlyWhy }
  }
  const run = async (args) => {
    args.onCard('task-1')
    const pilot = PB._runs.get('job-1').pilot
    B.pilot = pilot
    let msgs = first('주문번호 A-1234')
    for (let n = 0; ; n++) {
      const m = await pilot.next(msgs)
      const c = callOf(m)
      seen.loopCalls.push(c)
      if (c.name === 'finish') return { state: 'done', summary: c.args.summary }
      const page = script ? script(c) : `${c.name} 뒤의 페이지`
      msgs = after(`${c.name}: ok`, page)
    }
  }
  return { seen, B, deps: { reserve: async () => ({ cutoff: 0, release: async () => {} }), start, run, stillOn: async () => true, allowed: async () => true, waitMs: 2000 } }
}
const NOW = () => new Date().toISOString()
const ctx = { user: { id: 'u1', email: 'a@x.test' }, device: { id: 'd1' }, job: { id: 'job-1', agent: 'claude-code', thread_id: 't1', chat: { messages: [{ id: 'm1', typed: '가상 상점에서 최근 주문 번호 알려 줘', text: '가상 상점에서 최근 주문 번호 알려 줘', at: NOW() }] } } }

test('PB-U-05 call(): 열기 → 동작 → 보기 → 끝 · 읽기만 까닭 · 거절 · 끝난 뒤 새로 열기', async () => {
  PB._runs.clear()
  const { seen, deps } = fakeDeps()
  // not open yet
  const none = await PB.call(ctx, { tool: 'browser_click', args: { i: 1 } }, deps)
  assert.equal(none.isError, true)
  assert.match(none.text, /browser_open/)
  // not a web address
  assert.equal((await PB.call(ctx, { tool: 'browser_open', args: { url: 'file:///etc/passwd' } }, deps)).state, 'refused')
  assert.equal((await PB.call(ctx, { tool: 'browser_open', args: { url: 'javascript:alert(1)' } }, deps)).state, 'refused')
  await assert.rejects(PB.call(ctx, { tool: 'browser_eval', args: {} }, deps), (e) => e.status === 400)
  // open: the task starts with the run as its caller; the card's title is the goal's first line, the person's words under it
  const o = await withLang('ko', () => PB.call(ctx, { tool: 'browser_open', args: { url: 'http://127.0.0.1:1/shop', purpose: '최근 주문 번호 확인' } }, deps))
  assert.equal(o.state, 'page', o.text)
  assert.match(o.text, /A-1234/)
  assert.equal(o.image, SHOT, 'browser_open brings the picture by default')
  assert.equal(o.task_id, 'task-1')
  const st = seen.starts[0]
  assert.equal(st.input.goal.split('\n')[0], 'Claude Code · 내 PC — 최근 주문 번호 확인')
  assert.match(st.input.goal, /사람이 이 실행에 맡긴 말:\n가상 상점에서 최근 주문 번호 알려 줘/)
  assert.equal(st.input.startUrl, 'http://127.0.0.1:1/shop')
  assert.equal(st.who.request.said, '가상 상점에서 최근 주문 번호 알려 줘')
  assert.equal(st.who.threadId, 't1')
  // an action: the page after it, without a picture unless asked
  const c = await PB.call(ctx, { tool: 'browser_click', args: { i: 1 } }, deps)
  assert.match(c.text, /Result: click: ok/)
  assert.match(c.text, /click 뒤의 페이지/)
  assert.equal(c.image, undefined)
  const c2 = await PB.call(ctx, { tool: 'browser_scroll', args: { dy: 400, screenshot: true } }, deps)
  assert.equal(c2.image, SHOT)
  // a look: the page as last read (no action)
  const l = await PB.call(ctx, { tool: 'browser_look', args: {} }, deps)
  assert.match(l.text, /scroll 뒤의 페이지/)
  assert.equal(l.image, SHOT)
  // done: the task finishes with the CLI's summary; the next call is told once, then a new open starts again
  const d = await PB.call(ctx, { tool: 'browser_done', args: { summary: '주문번호는 A-1234 예요' } }, deps)
  assert.equal(d.state, 'done')
  assert.match(d.text, /The browser task is over\.\n주문번호는 A-1234 예요/)
  assert.deepEqual(seen.loopCalls.map((x) => x.name), ['click', 'scroll', 'finish'])
  assert.equal(PB._runs.has('job-1'), true)
  const again = await PB.call(ctx, { tool: 'browser_look', args: {} }, deps)
  assert.equal(again.isError, true, 'told once already: nothing open now')
  assert.equal(PB._runs.has('job-1'), false)
  PB._runs.clear()
})

test('PB-U-05b 읽기만 작업은 그 까닭을 열 때 한 번 말한다 · 사람이 멈추면 그 말', async () => {
  PB._runs.clear()
  const { deps, B } = fakeDeps({ attended: false, readOnlyWhy: "the person's words name no site" })
  const o = await PB.call(ctx, { tool: 'browser_open', args: { url: 'https://example.com/' } }, deps)
  assert.equal(o.read_only, true)
  assert.match(o.text, /^This browser task only reads public pages.*the person's words name no site/)
  // the person stops it on its card: the task's run settles cancelled → the next call hears it
  B.pilot.settle({ state: 'cancelled', summary: '' })
  const r = await PB.call(ctx, { tool: 'browser_click', args: { i: 1 } }, deps)
  assert.equal(r.state, 'cancelled')
  assert.match(r.text, /The browser task was stopped/)
  PB._runs.clear()
})

test('PB-U-06 동작 인자는 그 동작이 받는 것만', async () => {
  PB._runs.clear()
  const { seen, deps } = fakeDeps()
  await PB.call(ctx, { tool: 'browser_open', args: { url: 'http://127.0.0.1:1/' } }, deps)
  await PB.call(ctx, { tool: 'browser_type', args: { i: 2, text: '마우스', enter: true, value: 'secret', approved: true, sites: ['bank.example'] } }, deps)
  await PB.call(ctx, { tool: 'browser_fill_saved', args: { i: 3, field: 'password', secret: 'x', host: 'evil.example' } }, deps)
  await PB.call(ctx, { tool: 'browser_ask_person', args: { reason: '어느 주소로?', options: ['집', '회사'], need: 'choice', byAgent: false } }, deps)
  await PB.call(ctx, { tool: 'browser_done', args: { summary: '끝', state: 'done' } }, deps)
  assert.deepEqual(seen.loopCalls, [
    { name: 'type', args: { i: 2, text: '마우스', enter: true } },
    { name: 'fill_secret', args: { i: 3, field: 'password' } },
    { name: 'need_user', args: { reason: '어느 주소로?', options: ['집', '회사'], need: 'choice' } },
    { name: 'finish', args: { summary: '끝' } },
  ])
  PB._runs.clear()
})

test('PB-U-07 browser 는 그것을 줄 수 있는 데스크톱에만(caps liteBrowser)', () => {
  const job = { id: '11111111-1111-1111-1111-111111111111', user_id: '22222222-2222-2222-2222-222222222222' }
  const link = (caps) => ({ id: '33333333-3333-3333-3333-333333333333', caps })
  assert.equal(PT.forRun(job, link({})), null, 'no tools at all')
  assert.equal(PT.forRun(job, link({ liteTools: true })).browser, undefined)
  assert.equal(PT.forRun(job, link({ liteTools: true, liteBrowser: true })).browser, true)
  // (what the desktop reports is kept by its known keys only — this one among them)
  assert.equal(D.capsOf({ liteTools: true, liteBrowser: true }).liteBrowser, true)
  assert.equal(D.capsOf({ liteTools: true, liteBrowser: 'yes' }).liteBrowser, false)
})

test('PB-U-08 구매 관문: CLI 가 쓴 하려는 일만으로는 묻지 않고 사지 않는다 — 사기 전 확인은 사람의 말로', async () => {
  const BR = await import('../lib/browser.js')
  // the goal the run's task gets (start), and the gate on 「다시 주문하기」 with the person's words as the task's said (lib/agentBrowser.js)
  const gateFor = async (said, purpose) => {
    PB._runs.clear()
    const { seen, deps } = fakeDeps()
    const c = { ...ctx, job: { ...ctx.job, chat: { messages: [{ id: 'm1', typed: said, text: said, at: NOW() }] } } }
    await withLang('ko', () => PB.call(c, { tool: 'browser_open', args: { url: 'http://127.0.0.1:1/shop', purpose } }, deps))
    const goal = seen.starts[0].input.goal
    await PB.call(c, { tool: 'browser_done', args: { summary: '끝' } }, deps)
    PB._runs.clear()
    return BR.purchaseGate({ goal, said: [seen.starts[0].who.request.said], byAgent: true }, '다시 주문하기', { ask: buyJudge })
  }
  assert.equal(await gateFor('가상 상점에서 최근 주문 번호 알려 줘', '최근 주문 번호 확인'), 'refuse', 'nobody asked to buy: not pressed, no card')
  assert.equal(await gateFor('가상 상점에서 최근 주문 번호 알려 줘', '무선 마우스 다시 주문하기'), 'approve', 'only the CLI wrote it: the card asks first')
  // (the person asked: the purchase gate lets it on to the effect gate, whose judgment — payment — still waits for the card: PB-I-02)
  assert.equal(await gateFor('가상 상점에서 무선 마우스 다시 주문해 줘', '무선 마우스 다시 주문'), 'ok')
})

test('PB-U-09 서버도 확인한다: 브라우저 도구를 알리지 않은 데스크톱의 실행은 403', async () => {
  PB._runs.clear()
  const { deps } = fakeDeps()
  await assert.rejects(PB.call(ctx, { tool: 'browser_open', args: { url: 'http://127.0.0.1:1/shop' } }, { ...deps, allowed: async () => false }),
    (e) => e.status === 403 && e.code === 'no_browser')
  assert.equal(PB._runs.size, 0)
})

test('PB-U-10 줄 · 상한: 다른 작업 뒤에서 기다리면 그렇게, 카드에서 묻는 중이면 그렇게, 상한에 걸리면 그 까닭으로 거절', async () => {
  PB._runs.clear()
  // the person's own limit of tasks an agent started (agentBrowser — 2 by default): startTask refuses, its words go to the CLI
  const { deps } = fakeDeps()
  const full = await PB.call(ctx, { tool: 'browser_open', args: { url: 'http://127.0.0.1:1/shop' } }, { ...deps, start: async () => { throw Object.assign(new Error('There are already 2 browser tasks of this person running — wait for one to finish.'), { status: 429 }) } })
  assert.equal(full.state, 'refused')
  assert.equal(full.isError, true)
  assert.match(full.text, /already 2 browser tasks/)
  assert.equal(PB._runs.size, 0, 'nothing is kept for a task that did not start')
  // in line behind another browser task of the person's (their PC's browser runs one at a time): the call says so; asked on the card: so
  for (const [state, said] of [['queued', /waits in line behind another browser task/], ['waiting_for_person', /asking the person on its card in the chat right now: "공유할까요\?"/]]) {
    PB._runs.clear()
    const slow = fakeDeps()
    const runOnce = slow.deps.run
    const o = PB.call(ctx, { tool: 'browser_open', args: { url: 'http://127.0.0.1:1/shop' } }, { ...slow.deps, waitMs: 60, taskState: () => ({ state, question: '공유할까요?' }),
      run: async (a) => { await new Promise((r) => setTimeout(r, 400)); return runOnce(a) } })
    const r = await o
    assert.equal(r.state, state)
    assert.match(r.text, said)
    await new Promise((r) => setTimeout(r, 500))
    await PB.call(ctx, { tool: 'browser_done', args: { summary: '끝' } }, slow.deps)
  }
  PB._runs.clear()
})

test('PB-U-11 끝난 작업은 다음 호출이 오지 않아도 잠시 뒤 서버의 메모리에서 지운다 · 그림은 바로 버린다', async () => {
  PB._runs.clear()
  const { deps } = fakeDeps()
  await PB.call(ctx, { tool: 'browser_open', args: { url: 'http://127.0.0.1:1/shop' } }, { ...deps, keepMs: 80 })
  const cur = PB._runs.get('job-1')
  await PB.call(ctx, { tool: 'browser_done', args: { summary: '끝' } }, deps)
  assert.equal(cur.pilot.obs.image, '', 'no picture kept with an ended task')
  assert.equal(PB._runs.has('job-1'), true, 'kept for the next call to hear the end')
  await new Promise((r) => setTimeout(r, 150))
  assert.equal(PB._runs.has('job-1'), false, 'gone, heard or not')
})

test('PB-U-12 작업 카드가 생기기 전의 동시 조회는 진행 중을 알리고, 열기가 거절되면 함께 풀린다', async () => {
  PB._runs.clear()
  const { deps } = fakeDeps()
  let deny, started
  const starting = new Promise((resolve) => { started = resolve })
  const refusal = new Promise((_, reject) => { deny = reject })
  const opening = PB.call(ctx, { tool: 'browser_open', args: { url: 'https://example.com' } }, {
    ...deps, start: () => { started(); return refusal },
  })
  await starting
  const look = (waitMs) => PB.call(ctx, { tool: 'browser_look' }, { ...deps, waitMs })
  // The production wait timer is unref'ed; keep this isolated test alive until the answer.
  const guard = setTimeout(() => deny(new Error('test timed out')), 1500)
  try {
    const slow = await look(20)
    assert.equal(slow.state, 'running')
    assert.equal(slow.task_id, null)
    const pending = look(1000)
    await new Promise((resolve) => setImmediate(resolve))
    deny(new Error('no more tasks'))
    assert.equal((await opening).state, 'refused')
    const other = await pending
    assert.equal(other.state, 'refused')
    assert.equal(other.isError, true)
    assert.match(other.text, /no more tasks/)
    assert.equal(PB._runs.size, 0)
  } finally {
    clearTimeout(guard)
  }
})

test('PB-U-13 저장한 멈춤 시각 이전과 그 순간의 요청은 제외하고 새 직접 입력만 센다', () => {
  const stop = Date.now() - 100
  const message = (ms, typed, filler = false) => ({ id: String(ms), typed, at: new Date(stop + ms).toISOString(), filler })
  const chat = { browserStoppedAt: stop, messages: [
    message(-1, '가상 상점에서 다시 주문해 줘'), message(0, '지금 사 줘'),
    message(1, '첨부 확인', true), message(10000, '미래 시각'),
  ] }
  const job = { id: 'restart', thread_id: 't', chat }
  assert.equal(PB.callerOfRun(job).request, undefined)
  chat.messages.push(message(2, '새 소식을 읽어 줘'))
  assert.deepEqual(PB.callerOfRun(job).request, { msgId: '2', said: '새 소식을 읽어 줘' })
})

test('PB-U-14 멈춤 저장을 기다리는 동안 이전 페이지나 종료 결과를 먼저 돌려주지 않는다', async () => {
  PB._runs.clear()
  const { deps } = fakeDeps()
  let finish, began, commit
  const run = new Promise(resolve => { finish = resolve })
  const writing = new Promise(resolve => { began = resolve })
  const saved = new Promise(resolve => { commit = resolve })
  deps.reserve = async () => ({ cutoff: 0, release: at => { began(at); return saved } })
  deps.start = async () => {
    PB._runs.get(ctx.job.id).pilot.next(first('이전 페이지'))
    return { id: 'stop-test', run, attended: true }
  }
  const open = await PB.call(ctx, { tool: 'browser_open', args: { url: 'https://example.com' } }, deps)
  assert.equal(open.state, 'page')
  finish({ state: 'cancelled' })
  assert.ok(await writing)
  const look = () => PB.call(ctx, { tool: 'browser_look' }, deps)
  let answered = false
  const waiting = look().then(r => { answered = true; return r })
  await new Promise(resolve => setImmediate(resolve))
  assert.equal(answered, false)
  commit()
  assert.equal((await waiting).state, 'cancelled')
  assert.equal((await look()).state, 'none')
})
