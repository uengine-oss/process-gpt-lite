// 한 할 일이 오래 이어질 때 — 실제 턴으로(lib/agent.js runTurn → delegate, 실제 DB). deepagents 와 모델은 이 파일이 흉내 낸다(fetch 를 바꿔 끼움):
// 에이전트는 「링크 내용 확인」을 진행 중으로 두고 0.3초마다 도구를 부르고 할 일 목록을 다시 보낸다(2026-12-14 녹화: 47분, 소식은 몇 초마다).
//   LS-I-01 기준 시간(PRO_TURN_STEP_NOTICE_MS=1500) 넘게 같은 할 일 → turn.notice {longStep} 한 번(소식이 계속 와도 진행 중이 된 때부터 셈),
//           할 일이 바뀌면 거둠(longStep null) · 새 할 일은 다시 셈, 턴은 멈추지 않고 제 답으로 끝남
// 데이터베이스가 없으면 건너뜀. 시험 사용자는 무작위 id, 끝나면 지움.
//   cd server && node --test --test-concurrency=1 test/turnLongStep.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { config } from '../config.js'
import { q, pool } from '../lib/supa.js'

process.env.PRO_TURN_STEP_NOTICE_MS = '1500'
const up = await q('select 1').then(() => true, () => false)
const realFetch = globalThis.fetch
const enc = new TextEncoder()
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))

// ---- the fake model: the front plan, the router (DELEGATE), the judges (the last option) ----
async function fakeLlm(body) {
  if (body.logprobs) {
    const text = (body.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
    const letter = [...text.matchAll(/^([A-Z])\) /gm)].map((m) => m[1]).at(-1) || 'A'
    const other = letter === 'A' ? 'B' : 'A'
    return json({ choices: [{ message: { content: letter }, logprobs: { content: [{ token: letter, logprob: Math.log(0.95), top_logprobs: [{ token: letter, logprob: Math.log(0.95) }, { token: other, logprob: Math.log(0.03) }] }] } }] })
  }
  if (String(body.messages?.[0]?.content || '').includes('what you understood and how the work will go')) {
    return json({ choices: [{ message: { role: 'assistant', content: JSON.stringify({ understood: '링크 내용을 확인해 슬라이드를 만들게요.', steps: ['링크 내용 확인', '슬라이드 만들기'], tier: 'standard', certainty: 'sure' }) }, finish_reason: 'stop' }] })
  }
  if (body.tools) return json({ choices: [{ message: { role: 'assistant', content: 'DELEGATE' }, finish_reason: 'stop' }] })
  return json({ choices: [{ message: { role: 'assistant', content: body.response_format ? '{}' : 'OK' }, finish_reason: 'stop' }] })
}

// ---- the fake deepagents ----
const streams = []
let wake = []
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.llm.baseUrl)) return fakeLlm(opts.body ? JSON.parse(opts.body) : {})
  if (u.startsWith(config.deepagentsUrl) || (config.contextRouterUrl && u.startsWith(config.contextRouterUrl))) {
    const body = opts.body ? JSON.parse(opts.body) : {}
    if (u.endsWith('/chat/stop')) return json({ stopped: false })
    if (u.endsWith('/chat/stream')) {
      let ctl
      const conv = body.conversation_id || `ls-${crypto.randomBytes(6).toString('hex')}`
      const h = { body, conv, closed: false }
      const rs = new ReadableStream({ start(c) { ctl = c } })
      h.push = (data, event = 'message') => { if (!h.closed) ctl.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)) }
      h.end = () => { if (!h.closed) { h.closed = true; clearInterval(h.tick); ctl.close() } }
      opts.signal?.addEventListener('abort', () => { if (!h.closed) { h.closed = true; clearInterval(h.tick); ctl.error(Object.assign(new Error('aborted'), { name: 'AbortError' })) } })
      h.push({ conversation_id: conv }, 'metadata')
      streams.push(h)
      for (const w of wake.splice(0)) w()
      return new Response(rs, { headers: { 'Content-Type': 'text/event-stream' } })
    }
    if (u.includes('/route')) return json({})
  }
  if (/\/servers$|\/bindings$|\/skills\?/.test(u)) return json([])
  return realFetch(url, opts)
}
const nth = async (n) => { while (streams.length < n) await new Promise((r) => wake.push(r)); return streams[n - 1] }
const until = async (fn, ms = 8000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return v; await sleep(30) } }

const { runTurn } = await import('../lib/agent.js')
const { subscribe } = await import('../lib/bus.js')
const turns = await import('../lib/turns.js')
const TP = await import('../lib/turnPlan.js')

const user = { id: crypto.randomUUID(), email: `pro-fix-lsi-${crypto.randomBytes(3).toString('hex')}@uengine.org`, name: '시험' }
const session = { access_token: 'test-token' }
const threads = []
after(async () => {
  globalThis.fetch = realFetch
  if (up && threads.length) await q('delete from pro_threads where id = any($1)', [threads]).catch(() => {})
  await pool.end()
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology().catch(() => {})
})

test('LS-I-01 같은 할 일이 1.5초 넘게 진행 중 → 알림 한 번, 할 일이 바뀌면 거둠, 턴은 제 답으로 끝남', { skip: !up, timeout: 60_000 }, async () => {
  const [room] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','시험') returning id`, [user.id])
  threads.push(room.id)
  const tid = room.id
  const seen = []
  const off = subscribe(user.id, { write: (line) => {
    const t = /^event: (.*)$/m.exec(line)?.[1]
    const d = /^data: (.*)$/m.exec(line)?.[1]
    if (t?.startsWith('turn.')) seen.push({ t, d: JSON.parse(d), at: Date.now() })
  } })
  const n0 = streams.length
  const p = runTurn({ user, session, threadId: tid, text: '이 링크 내용 확인해서 슬라이드랑 팟캐스트 만들어 줘 https://example.com/long-step' })
  const h = await nth(n0 + 1)
  const turn = await until(() => turns.agentTurnsOf(user.id).find((t) => t.threadId === tid))
  const notices = () => seen.filter((e) => e.t === 'turn.notice' && e.d.turnId === turn.id)
  const first = [{ content: '링크 내용 확인', status: 'in_progress' }, { content: 'NotebookLM 소스 등록', status: 'pending' }, { content: '슬라이드·팟캐스트 생성', status: 'pending' }]
  const t0 = Date.now()
  h.push({ type: 'plan_todos', todos: first })
  // news every 0.3 s: a tool call, and every third time the whole list again (as write_todos does)
  let list = first, k = 0
  h.tick = setInterval(() => {
    h.push({ type: 'tool_start', tool: 'browser_task_wait', input: { task_id: 'x' } })
    h.push({ type: 'tool_end', tool: 'browser_task_wait', output: '{"state":"running"}' })
    if (++k % 3 === 0) h.push({ type: 'plan_todos', todos: list })
  }, 300)
  const got = await until(() => notices().find((e) => e.d.longStep), 5000)
  assert.ok(got, 'the long-step notice came')
  const ms = got.at - t0
  console.log(`[long-step] notice after ${ms} ms (bar 1500, news every 300 ms)`)
  assert.ok(ms >= 1400 && ms < 2600, `${ms} ms`)
  assert.equal(got.d.longStep.todo, '링크 내용 확인')
  assert.equal(got.d.longStep.after, 1500)
  assert.ok(Math.abs(got.d.longStep.since - t0) < 1000, 'counted from when the to-do became active')
  // (the page opened now: the same notice, and the to-do with when it became active)
  const snap = TP.snapshot(user.id, tid).find((v) => v.turnId === turn.id)
  assert.equal(snap.longStep.todo, '링크 내용 확인')
  assert.equal(snap.todos[0].since, got.d.longStep.since)
  // more news, no second notice for the same to-do
  await sleep(1200)
  assert.equal(notices().length, 1, JSON.stringify(notices().map((e) => e.d.longStep)))
  // the next to-do: the notice goes, and the new one counts from now
  list = [{ content: '링크 내용 확인', status: 'completed' }, { content: 'NotebookLM 소스 등록', status: 'in_progress' }, { content: '슬라이드·팟캐스트 생성', status: 'pending' }]
  const t1 = Date.now()
  h.push({ type: 'plan_todos', todos: list })
  const cleared = await until(() => notices().find((e) => e.d.longStep === null), 2000)
  assert.ok(cleared && cleared.at - t1 < 800, 'taken back when the to-do changed')
  const second = await until(() => notices().find((e) => e.d.longStep?.todo === 'NotebookLM 소스 등록'), 4000)
  assert.ok(second && second.at - t1 >= 1400, `the new to-do counts from when it became active (${second ? second.at - t1 : '-'} ms)`)
  // a notice only: the run goes on to its own answer
  clearInterval(h.tick)
  h.push({ type: 'token', content: '슬라이드와 팟캐스트를 만들었어요.' })
  h.end()
  const m = await p
  off()
  assert.equal(m.content.stopped, undefined)
  assert.equal(m.content.text, '슬라이드와 팟캐스트를 만들었어요.')
  const end = seen.find((e) => e.t === 'turn.end' && e.d.turnId === turn.id)
  assert.equal(end.d.state, 'done')
  assert.equal(notices().filter((e) => e.d.longStep).length, 2)
})
