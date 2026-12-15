// 멈추기가 몇 초 안에 끝난다 (2026-12-14 녹화 19:52 「링크 슬라이드 팟캐스트」: ■ 멈추는 중이 한참 이어짐) — 실제 턴으로(lib/agent.js runTurn →
// delegate, 실제 DB). deepagents 와 모델은 이 파일이 흉내 낸다(fetch 를 바꿔 끼움). 에이전트의 스트림은 0.3초마다 도구 소식을 보내고, 에이전트의
// 브라우저 기다림(browser_task_wait — lib/agentBrowser.js follow)이 멈추기 때 열려 있다:
//   · 이 턴이 시작한 작업 · 앞 턴이 시작하고 이 턴이 기다리는 작업 · 사람이 시작한 작업 카드(ownTask 모양)
//   TS-I-01 deepagents 의 /chat/stop 이 15초 걸림 — POST 는 곧바로, 카드는 「멈추는 중」, 턴의 끝(turn.end)은 2초 안쪽, 기다림은 곧바로 돌아옴,
//           이 턴이 시작했거나 기다린 에이전트의 작업은 멈추고 사람의 카드는 그대로
//   TS-I-02 deepagents 가 곧바로 「멈췄다」고 답하지만 스트림은 계속 — Lite 가 제 스트림을 2초 안쪽에 끊음(예전: 8초)
//   TS-I-03 프로젝트 방: 턴의 끝(turn.end)이 프로젝트 폴더 정리(finishProjectWork)보다 먼저
// 잰 값은 한 줄 JSON 으로 남는다([turn-stop] …). 데이터베이스가 없으면 건너뜀. 시험 사용자는 무작위 id, 끝나면 지움.
//   cd server && node --test --test-concurrency=1 test/turnStop.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { config } from '../config.js'
import { q, pool } from '../lib/supa.js'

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

// ---- the fake deepagents: every /chat/stream call becomes a stream the test writes into ----
// stopMode: how its /chat/stop answers — 'slow' (after 15 s, then the stream ends with "turn cancelled"), 'ack' (stopped at once, but the
// stream goes on — a run inside a long tool call), 'quick' (stopped at once, the stream ends)
let stopMode = 'quick'
const stops = []
const streams = []
let wake = []
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.llm.baseUrl)) return fakeLlm(opts.body ? JSON.parse(opts.body) : {})
  if (u.startsWith(config.deepagentsUrl) || (config.contextRouterUrl && u.startsWith(config.contextRouterUrl))) {
    const body = opts.body ? JSON.parse(opts.body) : {}
    if (u.endsWith('/chat/stop')) {
      const at = Date.now()
      stops.push({ conv: body.conversation_id, at })
      const h = streams.find((s) => s.conv === body.conversation_id && !s.closed)
      const cancel = () => { if (h && !h.closed) { h.push({ type: 'error', error: 'turn cancelled' }); h.end() } }
      if (stopMode === 'slow') {
        await new Promise((r) => setTimeout(r, 15_000).unref())
        cancel()
        return json({ stopped: !!h })
      }
      if (stopMode === 'quick') cancel()
      return json({ stopped: !!h })
    }
    if (u.endsWith('/chat/stream')) {
      let ctl
      // (a routed turn sends no conversation: the agent names one, as deepagents does)
      const conv = body.conversation_id || `ts-${crypto.randomBytes(6).toString('hex')}`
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

const { runTurn, stopTurns, STOPPED_TEXT } = await import('../lib/agent.js')
const { subscribe } = await import('../lib/bus.js')
const turns = await import('../lib/turns.js')
const AB = await import('../lib/agentBrowser.js')

const stamp = crypto.randomBytes(3).toString('hex')
const user = { id: crypto.randomUUID(), email: `pro-fix-tsi-${stamp}@uengine.org`, name: '시험' }
const session = { access_token: 'test-token' }
const threads = []
async function room(kind = 'chat', conv = null) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title,conversation_id) values ($1,$2,'시험',$3) returning id`, [user.id, kind, conv])
  threads.push(t.id)
  return t.id
}
const recs = []
after(async () => {
  globalThis.fetch = realFetch
  for (const id of recs) AB._tasks.delete(id)
  if (up && threads.length) await q('delete from pro_threads where id = any($1)', [threads]).catch(() => {})
  await pool.end()
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology().catch(() => {})
})

// the turn's events on the person's bus, with when they came
function listen() {
  const seen = []
  const off = subscribe(user.id, { write: (line) => {
    const t = /^event: (.*)$/m.exec(line)?.[1]
    const d = /^data: (.*)$/m.exec(line)?.[1]
    if (t?.startsWith('turn.')) seen.push({ t, d: JSON.parse(d), at: Date.now() })
  } })
  return { seen, off }
}

// A run that keeps going (a tool call every 0.3 s) with three browser waits open — what the agent's browser_task_wait does (follow)
async function startRun(tid, tag) {
  const n0 = streams.length
  const bus = listen()
  const p = runTurn({ user, session, threadId: tid, text: `이 링크 내용 확인해서 슬라이드랑 팟캐스트 만들어 줘 https://example.com/post-${tag}` })
  const h = await nth(n0 + 1)
  const turn = await until(() => turns.agentTurnsOf(user.id).find((t) => t.threadId === tid && t.conv))
  assert.ok(turn, 'the agent turn is under way')
  h.push({ type: 'plan_todos', todos: [{ content: '링크 내용 확인', status: 'in_progress' }, { content: 'NotebookLM 소스 등록', status: 'pending' }] })
  h.tick = setInterval(() => {
    h.push({ type: 'tool_start', tool: 'execute', input: { command: 'ls' } })
    h.push({ type: 'tool_end', tool: 'execute', output: 'ok' })
  }, 300)
  const mk = (over) => {
    const rec = { id: crypto.randomUUID(), userId: String(user.id), tenant: config.tenantId, threadId: tid, conv: turn.conv, how: 'turn', attended: true, byAgent: true,
      label: '브라우저 · NotebookLM', run: new Promise(() => {}), result: null, delivered: false, seenSeq: 0, startedAt: Date.now(), endedAt: 0, stopped: false, from: 'turn', ...over }
    AB._tasks.set(rec.id, rec)
    recs.push(rec.id)
    return rec
  }
  // started by this turn · started by an earlier turn of the conversation (this one waits on it) · a card the person started (ownTask's shape — not
  // in this server's records)
  const own = mk({ turn })
  const earlier = mk({ turn: { id: `earlier-${tag}`, finished: true, stopped: false } })
  const card = { id: crypto.randomUUID(), userId: String(user.id), threadId: tid, attended: false, fromCard: true, byAgent: false, turn: null, run: null, result: null, delivered: false, seenSeq: 0, label: '브라우저' }
  const live = () => ({ state: 'running', doing: '노트북을 만드는 중', progress: ['소스 추가'] })
  h.push({ type: 'tool_start', tool: 'browser_task_wait', input: { task_id: own.id } })
  const waits = [own, earlier, card].map((rec) => AB.follow(rec, 20_000, { state: live }).then((out) => ({ out, at: Date.now() })))
  await sleep(400)
  return { p, h, turn, bus, own, earlier, card, waits }
}

async function measure(name, run, tid) {
  const t0 = Date.now()
  const r = await stopTurns({ user, session, threadId: tid })
  const post = Date.now() - t0
  const m = await run.p
  const done = Date.now() - t0
  const waits = await Promise.all(run.waits)
  run.bus.off()
  clearInterval(run.h.tick)
  run.h.end()
  const of = (type, pick = () => true) => run.bus.seen.find((e) => e.t === type && e.d.turnId === run.turn.id && pick(e.d))
  const end = of('turn.end')
  const stopping = of('turn.stage', (d) => d.stage === 'stopping')
  const out = { case: name, post_ms: post, stopping_ms: stopping ? stopping.at - t0 : null, turn_end_ms: end ? end.at - t0 : null, answered_ms: done,
    wait_ms: { own: waits[0].at - t0, earlier: waits[1].at - t0, card: waits[2].at - t0 }, stopped: { own: !!run.own.stopped, earlier: !!run.earlier.stopped, card: !!run.card.stopped } }
  console.log(`[turn-stop] ${JSON.stringify(out)}`)
  return { r, m, end, out }
}

test('TS-I-01 /chat/stop 이 15초 걸려도: POST 는 곧바로 · 「멈추는 중」 · 턴의 끝은 2초 안쪽 · 기다림은 곧바로 · 이 턴이 기다린 작업만 멈춤', { skip: !up, timeout: 60_000 }, async () => {
  stopMode = 'slow'
  const tid = await room('chat')
  const run = await startRun(tid, `1-${stamp}`)
  const { r, m, end, out } = await measure('TS-I-01 slow /chat/stop', run, tid)
  assert.equal(r.stopped, 1)
  assert.deepEqual(r.turnIds, [run.turn.id])
  assert.ok(stops.some((s) => s.conv === run.turn.conv), 'deepagents was still asked to stop')
  assert.ok(out.post_ms < 1000, `POST ${out.post_ms} ms`)
  assert.ok(out.stopping_ms != null && out.stopping_ms < 1000, `stopping stage ${out.stopping_ms}`)
  assert.ok(end && end.d.state === 'stopped', 'turn.end stopped')
  assert.ok(out.turn_end_ms < 3500, `turn.end ${out.turn_end_ms} ms`)
  for (const k of ['own', 'earlier', 'card']) assert.ok(out.wait_ms[k] < 1500, `${k} wait ${out.wait_ms[k]} ms`)
  assert.deepEqual(out.stopped, { own: true, earlier: true, card: false })
  assert.equal(m.content.stopped, true)
  assert.ok(m.content.text.includes(STOPPED_TEXT))
  // (after the stop the panel never went back to 「다음 단계를 쓰는 중」)
  const stages = run.bus.seen.filter((e) => e.t === 'turn.stage' && e.d.turnId === run.turn.id).map((e) => e.d.stage)
  const i = stages.indexOf('stopping')
  assert.ok(i >= 0 && stages.slice(i + 1).every((s) => ['stopped', 'done', 'failed', 'asked'].includes(s)), JSON.stringify(stages))
})

test('TS-I-02 deepagents 가 「멈췄다」고 답해도 스트림이 이어지면, Lite 가 제 스트림을 2초 안쪽에 끊음', { skip: !up, timeout: 60_000 }, async () => {
  stopMode = 'ack'
  const tid = await room('chat')
  const run = await startRun(tid, `2-${stamp}`)
  const { m, end, out } = await measure('TS-I-02 stopped but the stream goes on', run, tid)
  assert.ok(out.post_ms < 1000, `POST ${out.post_ms} ms`)
  assert.ok(end && out.turn_end_ms < 3500, `turn.end ${out.turn_end_ms} ms`)
  assert.equal(m.content.stopped, true)
  assert.ok(m.content.text.includes(STOPPED_TEXT))
})

test('TS-I-03 프로젝트 방: 턴의 끝(turn.end)이 폴더 정리보다 먼저 나간다', { skip: !up, timeout: 90_000 }, async () => {
  stopMode = 'quick'
  const conv = `ts-p-${stamp}`
  const tid = await room('project', conv)
  const run = await startRun(tid, `3-${stamp}`)
  const { m, end, out } = await measure('TS-I-03 project room', run, tid)
  assert.ok(end, 'turn.end')
  assert.equal(m.content.stopped, true)
  // the turn's answer (and its folder work) settles after its card went
  assert.ok(out.turn_end_ms <= out.answered_ms, JSON.stringify(out))
  assert.ok(out.turn_end_ms < 3500, `turn.end ${out.turn_end_ms} ms`)
})
