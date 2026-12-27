// 더 높은 모델로 올리기를 실제 턴으로 (change raise-model-and-learn, spec raise-model RM-01~RM-25): lib/agent.js runTurn → delegate 와 routes/raise.js,
// 실제 DB. 에이전트 서비스와 모델 게이트웨이는 이 파일이 흉내 낸다(fetch 를 바꿔 끼움) — 에이전트의 도구가 바깥에 한 일은 world 에 남는다.
// 회사는 시험용 무작위 id 라 다른 서버의 설정을 건드리지 않는다. 데이터베이스가 없으면 건너뜀. 끝나면 만든 것을 지운다.
//   cd server && node --test --test-concurrency=1 test/raise.integration.test.js
import test, { after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import express from 'express'
const stamp = crypto.randomBytes(3).toString('hex')
const { config } = await import('../config.js')
const { tenantStore } = await import('../lib/tenantStore.js')
const T = `raise-${stamp}`
config.defaultTenantId = T
config.agentModelSecret = 's'.repeat(40)
config.contextRouterUrl = ''
process.env.PRO_PLAN_GUARD = 'off'
const { q, pool } = await import('../lib/supa.js')

const up = await q('select 1 from pro_model_consents limit 1').then(() => true, () => false)
const it = (name, fn) => test(name, { skip: up ? false : 'no database (or sql/100 not applied)' }, fn)
const realFetch = globalThis.fetch
const enc = new TextEncoder()
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn, ms = 9000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return v; await sleep(25) } }

// ---- the gateway: which models, what they cost, and the fast model that reads the tool calls ----
const llm = async (body) => {
  const sys = String(body.messages?.[0]?.content || ''), user = String(body.messages?.[1]?.content || '')
  if (sys.includes('what you understood and how the work will go')) return json({ choices: [{ message: { content: JSON.stringify({ understood: '보고서를 만들게요.', steps: ['자료 읽기', '보고서 쓰기'], tier: 'standard', certainty: 'sure' }) }, finish_reason: 'stop' }] })
  if (sys.includes('list of tool calls an assistant made')) {
    const n = [...user.matchAll(/^(\d+)\. tool: (\S+)/gm)]
    return json({ choices: [{ message: { content: JSON.stringify({ calls: n.map((m) => ({ n: Number(m[1]), outward: !/execute/.test(m[2]) })) }) }, finish_reason: 'stop' }] })
  }
  if (body.tools) return json({ choices: [{ message: { content: 'DELEGATE' }, finish_reason: 'stop' }] })
  return json({ choices: [{ message: { content: body.response_format ? '{}' : 'OK' }, finish_reason: 'stop' }] })
}
let models = ['low', 'mid', 'high']
let capable = true
// ---- the agent service ----
const streams = []
const stops = []
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.llm.baseUrl)) {
    if (u.endsWith('/models')) return json({ data: models.map((id) => ({ id })) })
    if (u.endsWith('/model/info')) return json({ data: models.map((m, i) => ({ model_name: m, model_info: { input_cost_per_token: 5 ** i, output_cost_per_token: 5 ** i, litellm_provider: i ? 'openai' : 'hosted' } })) })
    return llm(opts.body ? JSON.parse(opts.body) : {})
  }
  if (u.startsWith(config.deepagentsUrl)) {
    if (u.endsWith('/mcp/common')) return json({ mcpServers: {}, capabilities: ['hidden_tools', ...(capable ? ['model_ticket'] : [])], ...(capable ? { models: { current: 'low', allowed: ['low', 'mid', 'high'] } } : {}) })
    const body = opts.body ? JSON.parse(opts.body) : {}
    if (u.endsWith('/chat/stop')) {
      const h = streams.find((s) => s.conv === body.conversation_id && !s.closed)
      stops.push(body.conversation_id)
      if (h) { h.push({ type: 'error', error: 'turn cancelled' }); h.end() }
      return json({ stopped: !!h })
    }
    if (u.endsWith('/chat/stream')) {
      let ctl
      const conv = body.conversation_id || `rm-${crypto.randomBytes(6).toString('hex')}`
      const ticket = body.metadata?.model_ticket
      const h = { body, conv, closed: false, at: Date.now(), model: ticket ? JSON.parse(Buffer.from(ticket.split('.')[0], 'base64url')).model : 'low', hidden: body.metadata?.hidden_tools || [], tags: body.metadata?.llm_tags || [] }
      const rs = new ReadableStream({ start(c) { ctl = c } })
      h.push = (data, event = 'message') => { if (!h.closed) ctl.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)) }
      h.end = () => { if (!h.closed) { h.closed = true; ctl.close() } }
      h.tool = (tool, input = {}, extra = {}) => { h.push({ type: 'tool_start', tool, input, ...extra }); return () => h.push({ type: 'tool_end', tool, output: 'ok' }) }
      h.answer = (text) => { h.push({ type: 'token', content: text }); h.push({ type: 'done', content: text }); h.end() }
      h.fail = (error) => { h.push({ type: 'error', error }); h.end() }
      opts.signal?.addEventListener('abort', () => { if (!h.closed) { h.closed = true; ctl.error(Object.assign(new Error('aborted'), { name: 'AbortError' })) } })
      h.push({ conversation_id: conv }, 'metadata')
      streams.push(h)
      return new Response(rs, { headers: { 'Content-Type': 'text/event-stream' } })
    }
    return json({})
  }
  if (/\/servers$|\/bindings$|\/skills\?/.test(u)) return json([])
  return realFetch(url, opts)
}

const { runTurn, stopTurns } = await import('../lib/agent.js')
const { saveSettings } = await import('../lib/modelRetrySettings.js')
const { raiseRoutes } = await import('../routes/raise.js')
const S = await import('../lib/raise/store.js')
const { raisable } = await import('../../src/raise.js')
const RR = await import('../lib/raise/run.js')
const ladderMod = await import('../lib/raise/ladder.js')
const { agentTools } = await import('../lib/agentTools.js')
const TP = await import('../lib/turnPlan.js')
const AB = await import('../lib/agentBrowser.js')
const { turnThread } = await import('../lib/projectMembers.js')

const person = (n) => ({ id: crypto.randomUUID(), email: `pro-rt-raise-${stamp}-${n}@uengine.org`, name: n })
const me = person('윤가람'), other = person('정하윤')
const session = { access_token: 'test-token' }
const ladder = (over = {}) => ({ enabled: false, raise: { enabled: true, dayLimit: 50, ...over.raise },
  steps: [{ key: 'low', name: '빠른', model: 'low', tier: 'fast', external: false }, { key: 'mid', name: '중간', model: 'mid', tier: 'standard', external: true, provider: 'OpenAI' }, { key: 'high', name: '높은', model: 'high', tier: 'pro', external: true, provider: 'OpenAI' }].map((x) => ({ maxCost: 0, on: true, ...x, ...(over[x.key] || {}) })) })
async function company(over) { await saveSettings(q, T, ladder(over), null); ladderMod.forgetOn(T); ladderMod.forgetModels(); agentTools.forget() }

// two servers of the page's API: the same process (the turn's own), and one that does not know the turn (server B)
const app = express()
app.use(express.json())
const auth = (req, _res, next) => { req.user = req.get('x-user') === 'other' ? other : me; req.session = session; tenantStore.run({ tenant: req.get('x-company') || T }, next) }
app.use(raiseRoutes(auth, { room: (u, id) => turnThread(u.id, id), start: ({ user, session: s, threadId, row, raise }) => runTurn({ user, session: s, threadId, text: '', raise: { ...raise, row } }), takeMs: 1500 }))
const server = http.createServer(app).listen(0, '127.0.0.1')
await new Promise((r) => server.once('listening', r))
const base = `http://127.0.0.1:${server.address().port}`
const api = async (path, body, who = 'me', company = T) => { const r = await realFetch(base + path, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'x-user': who, 'x-company': company }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, ...(await r.json().catch(() => ({}))) } }

const threads = []
async function room(kind = 'chat', owner = me) {
  const conv = `rm-${crypto.randomBytes(6).toString('hex')}`
  const [t] = await q(`insert into pro_threads(user_id,kind,title,conversation_id) values ($1,$2,'시험',$3) returning id`, [owner.id, kind, conv])
  threads.push(t.id)
  return { id: t.id, conv }
}
const rows = (tid) => q(`select * from pro_messages where thread_id=$1 order by created_at`, [tid])
const answers = async (tid) => (await rows(tid)).filter((m) => m.role === 'agent')
const record = async (id) => (await q(`select * from pro_model_retry where tenant_id=$1 and run_id=$2`, [T, id]))[0]
const settledOut = (tid) => until(async () => { const a = (await answers(tid)).at(-1); return a?.content?.raise && !a.content.raise.out.some((o) => o.state === 'unknown') ? a : null })
// a turn that reached the agent: → {p: its end, h: its stream, view: its live state}
async function begin(t, text = '이 자료로 보고서를 만들어 줘') {
  const n = streams.length
  const p = tenantStore.run({ tenant: T }, () => runTurn({ user: me, session, threadId: t.id, text }))
  const h = await until(() => streams[n])
  assert.ok(h, 'the agent was called')
  const view = await until(() => TP.snapshot(me.id, t.id).find((v) => v.raise?.state === 'ready'))
  return { p, h, view }
}
const nextStream = (n) => until(() => streams[n])
// the raise card asks → the person picks
async function choose(id, choice) {
  const c = await until(async () => { const r = await api(`/api/raise/${id}`); return r.state === 'choosing' ? r : null })
  assert.ok(c, 'the person was asked')
  assert.equal((await api(`/api/raise/${id}/choice`, { choice })).status, 200)
  return c
}

beforeEach(async () => { if (!up) return; models = ['low', 'mid', 'high']; capable = true; await q('delete from pro_model_retry where tenant_id=$1', [T]); await company() })
after(async () => {
  globalThis.fetch = realFetch
  server.close()
  if (up) {
    if (threads.length) await q('delete from pro_threads where id = any($1)', [threads])
    for (const t of ['pro_model_retry', 'pro_model_retry_settings', 'pro_model_consents']) await q(`delete from ${t} where tenant_id=$1`, [T])
  }
  await pool.end()
  await (await import('../lib/ontology/store.js')).closeOntology().catch(() => {})
})

it('RM-01 · 04 · 05 · 16 끝난 답에서 올린다: 새 메시지 없이 다음 등급이 다시 하고, 다음 요청은 시작 등급이다', async () => {
  const t = await room()
  const a = await begin(t)
  a.h.answer('자료를 찾지 못했어요.')
  const first = await a.p
  assert.equal(first.content.raise.rung, 'low')
  assert.equal(first.content.raise.by, me.id)
  // 회사 밖으로 처음 나가므로 먼저 묻는다 — 아무것도 보내지 않은 채
  const ask = await api(`/api/threads/${t.id}/raise`, { msgId: first.id })
  assert.deepEqual([ask.status, ask.code, ask.provider], [409, 'external', 'OpenAI'])
  assert.equal(streams.length, 1)
  const at = Date.now()
  const r = await api(`/api/threads/${t.id}/raise`, { msgId: first.id, external: true, note: '표도 넣어 주세요' })
  assert.equal(r.status, 202)
  const h = await nextStream(1)
  assert.ok(Date.now() - at < 5000)
  assert.equal(h.model, 'mid')
  assert.equal(h.conv, a.h.conv)
  assert.ok(h.tags.includes(`run:${r.id}`))
  assert.ok(!a.h.tags.some((x) => x.startsWith('run:')))
  assert.match(h.body.message, /이 자료로 보고서를 만들어 줘/)
  assert.match(h.body.message, /표도 넣어 주세요/)
  h.answer('보고서를 만들었어요.')
  const second = await until(async () => { const x = await answers(t.id); return x.length === 2 ? x[1] : null })
  assert.equal(second.content.text, '보고서를 만들었어요.')
  assert.deepEqual([second.content.raise.rung, second.content.raise.up, second.content.raise.of], ['mid', 'low', first.id])
  assert.equal((await rows(t.id)).filter((m) => m.role === 'user').length, 1)
  const row = await until(async () => { const x = await record(r.id); return x.state === 'done' ? x : null })
  assert.ok(row)
  assert.equal(row.note, null)
  assert.ok(!JSON.stringify(row).includes('보고서'))
  // 앞 답에서는 더 올릴 수 없고, 같은 방 · 같은 제공자는 다시 묻지 않는다
  assert.equal((await api(`/api/threads/${t.id}/raise`, { msgId: first.id })).code, 'not_last')
  const third = await api(`/api/threads/${t.id}/raise`, { msgId: second.id })
  assert.equal(third.status, 202)
  const top = await nextStream(2)
  assert.equal(top.model, 'high')
  top.answer('더 좋은 보고서예요.')
  const last = await until(async () => (await answers(t.id))[2])
  assert.equal((await api(`/api/threads/${t.id}/raise`, { msgId: last.id })).code, 'top')
  // 맨 위에서는 아쉬운 점을 적었을 때만 같은 등급이 한 번 더 한다
  await until(async () => (await record(third.id)).state === 'done')
  const more = await api(`/api/threads/${t.id}/raise`, { msgId: last.id, note: '출처도 적어 주세요' })
  assert.equal(more.status, 202)
  const same = await nextStream(3)
  assert.equal(same.model, 'high')
  assert.match(same.body.message, /출처도 적어 주세요/)
  same.answer('출처를 적었어요.')
  await until(async () => (await record(more.id)).state === 'done')
  // 새 메시지는 시작 등급
  const n = await begin(t, '고마워, 다른 자료도 정리해 줘')
  assert.equal(n.h.model, 'low')
  assert.equal((await api(`/api/threads/${t.id}/raise`, { msgId: last.id })).code, 'not_last')
  n.h.answer('정리했어요.')
  await n.p
})

it('RM-02 · 03 · 09 · 25 일하는 중에 올린다: 바깥에 한 일은 두고 이어 하고, 두 번 눌러도 한 번이다', async () => {
  const t = await room()
  await S.consent(T, me.id, t.id, 'OpenAI')
  const a = await begin(t)
  a.h.tool('calendar_create_event', { title: '회의' }, { connectors: ['calendar'] })()
  a.h.push({ type: 'file_artifact', name: '초안.docx', path: `/workspace/${a.h.conv}/초안.docx`, ext: 'docx' })
  const both = await Promise.all([1, 2].map(() => api(`/api/threads/${t.id}/raise`, { turnId: a.view.turnId })))
  assert.deepEqual(both.map((x) => x.status), [202, 202])
  assert.equal(new Set(both.map((x) => x.id)).size, 1)
  const c = await choose(both[0].id, 'keep')
  assert.deepEqual(c.tools, [{ tool: 'calendar_create_event', state: 'done' }])
  const h = await nextStream(streams.length)
  assert.equal(h.model, 'mid')
  assert.equal(h.conv, a.h.conv)
  assert.ok(h.hidden.includes('calendar_create_event'))
  assert.match(h.body.message, /calendar_create_event — 끝났어요/)
  assert.match(h.body.message, /초안\.docx/)
  h.answer('이어서 끝냈어요.')
  const m = await a.p
  assert.equal(m.content.text, '이어서 끝냈어요.')
  assert.equal((await answers(t.id)).filter((x) => x.kind === 'text').length, 1)
  assert.deepEqual(m.content.raise.out, [{ tool: 'calendar_create_event', state: 'done' }])
  assert.equal((await q(`select count(*)::int n from pro_model_retry where tenant_id=$1 and job='raise'`, [T]))[0].n, 1)
})

it('RM-10 끝나지 않는 도구는 결과 모름으로 보이고 고른 뒤에만 이어 간다 · RM-20 올리지 않기는 하던 모델이 같은 도구를 막고 잇는다', async () => {
  const { stopRun } = RR
  // (30초를 기다리는 규칙은 짧은 시간으로 바꿔 본다)
  const cut = new AbortController(), turn = { raise: { row: {} }, ran: [] }
  const t0 = Date.now()
  await stopRun({ turn, openTools: [{ tool: 'slow_send' }], cut, stop: async () => true, waitMs: 300 })
  assert.ok(Date.now() - t0 >= 290 && cut.signal.aborted)
  const fast = Date.now(), cut2 = new AbortController()
  await stopRun({ turn: { raise: { row: {} }, ran: [] }, openTools: [{ tool: 'lite_browser_task_wait' }], cut: cut2, stop: async () => true, waitMs: 5000 })
  assert.ok(Date.now() - fast < 500, 'a browser wait is not waited for')

  const t = await room()
  await S.consent(T, me.id, t.id, 'OpenAI')
  const a = await begin(t)
  a.h.tool('sheet_append', { row: 1 }, { connectors: ['sheets'] })
  const n = streams.length
  const r = await api(`/api/threads/${t.id}/raise`, { turnId: a.view.turnId })
  await sleep(300)
  a.h.push({ type: 'tool_end', tool: 'sheet_append', output: 'ok' })
  await choose(r.id, 'stay')
  const h = await nextStream(n)
  assert.equal(h.model, 'low')
  assert.ok(!h.body.metadata.model_ticket)
  assert.ok(h.hidden.includes('sheet_append'))
  h.answer('하던 모델이 끝냈어요.')
  const m = await a.p
  assert.equal(m.content.raise.rung, 'low')
  const row = await record(r.id)
  assert.deepEqual([row.state, row.counted, row.reason], ['closed', false, 'stay'])
  assert.equal(await S.usedToday(T, me.id), 0)
})

it('RM-25 · 21 고르기 전에 새 메시지가 오거나 막을 도구가 너무 많으면 닫고 한 데까지를 답으로 남긴다', async () => {
  const t = await room()
  await S.consent(T, me.id, t.id, 'OpenAI')
  const a = await begin(t)
  a.h.push({ type: 'token', content: '여기까지 정리했어요.' })
  a.h.tool('calendar_create_event', {}, { connectors: ['calendar'] })()
  const r = await api(`/api/threads/${t.id}/raise`, { turnId: a.view.turnId })
  assert.ok(await until(async () => (await record(r.id)).state === 'choosing'))
  const n = streams.length
  const second = tenantStore.run({ tenant: T }, () => runTurn({ user: me, session, threadId: t.id, text: '그냥 됐고 이것만 알려 줘' }))
  const m = await a.p
  assert.match(m.content.text, /새 메시지가 와서 올리기를 닫았어요/)
  assert.equal(m.content.stopped, true)
  assert.deepEqual(m.content.raise.out, [{ tool: 'calendar_create_event', state: 'done' }])
  const h = await nextStream(n)
  assert.equal(h.model, 'low')
  h.answer('네.')
  await second
  assert.equal((await record(r.id)).counted, false)

  const turn = { id: crypto.randomUUID(), abort: new AbortController(), raise: { stopping: Promise.resolve(true), row: (await S.claim({ tenant: T, userId: me.id, threadId: t.id, target: crypto.randomUUID(), from: 'low', to: 'mid', limit: 50 })).row } }
  turn.raise.row = await S.move(turn.raise.row, ['asked'], 'taken')
  const many = Array.from({ length: 60 }, (_, i) => ({ tool: `send_${i}`, state: 'done' }))
  const deciding = RR.settle({ turn, user: me, threadId: t.id, ran: [], read: async () => many })
  await until(async () => (await record(turn.raise.row.run_id)).state === 'choosing')
  await q(`update pro_model_retry set choice='keep' where run_id=$1`, [turn.raise.row.run_id])
  assert.equal((await deciding).go, 'close')
  // 10분(여기서는 0.3초) 동안 고르지 않음
  const { row } = await S.claim({ tenant: T, userId: me.id, threadId: t.id, target: crypto.randomUUID(), from: 'low', to: 'mid', limit: 50 })
  const late = await RR.settle({ turn: { ...turn, raise: { stopping: Promise.resolve(true), row: await S.move(row, ['asked'], 'taken') } }, user: me, threadId: t.id, ran: [], read: async () => many.slice(0, 1), chooseMs: 300 })
  assert.equal(late.go, 'close')
  assert.match(late.why, /10분/)
})

it('RM-26 고르기를 기다리는 동안 다른 사람이나 다른 하위 대화의 메시지로는 닫히지 않는다', async () => {
  const t = await room('project')
  const say = (by, conv) => q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'user','text',$2)`, [t.id, { text: '다른 말', by: { id: by.id, name: by.name }, ...(conv ? { conv } : {}) }])
  const choosing = async (opts = {}) => {
    const { row } = await S.claim({ tenant: T, userId: me.id, threadId: t.id, target: crypto.randomUUID(), conv: t.conv, from: 'low', to: 'mid', limit: 50 })
    const turn = { id: crypto.randomUUID(), conv: t.conv, abort: new AbortController(), raise: { stopping: Promise.resolve(true), row: await S.move(row, ['asked'], 'taken') } }
    const end = RR.settle({ turn, user: me, threadId: t.id, ran: [], read: async () => [{ tool: 'calendar_create_event', state: 'done' }], ...opts })
    assert.ok(await until(async () => (await record(row.run_id)).state === 'choosing'))
    return { id: row.run_id, end }
  }
  const a = await choosing()
  await say(other, t.conv); await say(other, null); await say(me, 'rm-another'); await say(me, null)
  await sleep(2500)
  assert.equal((await record(a.id)).state, 'choosing')
  await say(me, t.conv)
  assert.match((await a.end).why, /새 메시지가 와서/)
  // 어느 대화인지 오래 정해지지 않은 내 메시지는 이 대화의 것으로 본다
  const b = await choosing({ untoldMs: 300 })
  await say(me, null)
  assert.match((await b.end).why, /새 메시지가 와서/)
})

it('RM-12 올린 등급이 두 번 실패하면 하던 모델이 한 번 잇고, 거절 오류는 다시 하지 않고, 끝난 답이면 앞 답이 남는다', async () => {
  const t = await room()
  await S.consent(T, me.id, t.id, 'OpenAI')
  const a = await begin(t)
  let n = streams.length
  const r = await api(`/api/threads/${t.id}/raise`, { turnId: a.view.turnId })
  for (const i of [0, 1]) { const h = await nextStream(n + i); assert.equal(h.model, 'mid'); h.fail('Error code: 500 - InternalServerError') }
  const back = await nextStream(n + 2)
  assert.equal(back.model, 'low')
  back.answer('하던 모델이 끝냈어요.')
  const m = await a.p
  assert.equal(m.content.raise.fellBack, true)
  assert.deepEqual([(await record(r.id)).state, (await record(r.id)).counted], ['failed', false])
  // 끝난 답에서: 거절(403) — 한 번만 부르고 하던 모델로 잇지 않는다
  n = streams.length
  const x = await api(`/api/threads/${t.id}/raise`, { msgId: m.id })
  assert.equal(x.status, 202)
  ;(await nextStream(n)).fail('Error code: 403 - PermissionDeniedError')
  const said = await until(async () => { const l = (await answers(t.id)).at(-1); return l.id !== m.id ? l : null })
  assert.match(said.content.text, /앞 답은 그대로 있어요/)
  assert.equal(said.content.raise.rung, 'low')
  assert.equal(said.content.raise.of, undefined)
  await sleep(200)
  assert.equal(streams.length, n + 1)
  assert.equal(await S.usedToday(T, me.id), 0)
})

it('RM-31 두 번 올린 뒤 실패하면 바로 앞에 하던 등급이 한 번만 잇고, 답에 실제로 한 등급이 적힌다', async () => {
  const t = await room()
  await S.consent(T, me.id, t.id, 'OpenAI')
  for (const again of [false, true]) {
    const a = await begin(t)
    const n = streams.length
    await api(`/api/threads/${t.id}/raise`, { turnId: a.view.turnId })
    const mid = await nextStream(n)
    assert.equal(mid.model, 'mid')
    assert.ok(await until(() => TP.snapshot(me.id, t.id).find((v) => v.raise?.state === 'ready' && v.raise.rung === 'mid')))
    const r = await api(`/api/threads/${t.id}/raise`, { turnId: a.view.turnId })
    assert.equal(r.to, 'high')
    const high = await nextStream(n + 1)
    assert.equal(high.model, 'high')
    high.fail('Error code: 403 - PermissionDeniedError')
    const back = await nextStream(n + 2)
    assert.equal(back.model, 'mid')
    if (again) back.fail('Error code: 403 - PermissionDeniedError')
    else back.answer('중간 모델이 끝냈어요.')
    const m = await a.p
    assert.equal(m.content.raise.rung, 'mid')
    assert.equal(m.content.raise.fellBack, true)
    assert.equal((await record(r.id)).state, 'failed')
    await sleep(200)
    assert.equal(streams.length, n + 3) // 더 아래로 내려가며 되풀이하지 않는다
  }
})

it('다른 회사에서는 올리기 기록을 읽지도 고르지도 못하고, 그 회사의 하루 횟수에도 세지 않는다', async () => {
  const t = await room()
  const { row } = await S.claim({ tenant: T, userId: me.id, threadId: t.id, target: crypto.randomUUID(), conv: t.conv, from: 'low', to: 'mid', limit: 50 })
  await q(`update pro_model_retry set state='choosing' where run_id=$1`, [row.run_id])
  assert.equal((await api(`/api/raise/${row.run_id}`)).state, 'choosing')
  assert.equal((await api(`/api/raise/${row.run_id}`, null, 'me', `${T}-b`)).status, 404)
  assert.notEqual((await api(`/api/raise/${row.run_id}/choice`, { choice: 'keep' }, 'me', `${T}-b`)).status, 200)
  assert.equal((await record(row.run_id)).choice, null)
  assert.equal(await S.usedToday(`${T}-b`, me.id), 0)
})

it('RM-32 올린 실행이 묻고 답을 받은 뒤 실패해도 바로 앞 등급이 잇고, 끝난 답에서 올린 것이면 앞 답을 둔다', async () => {
  const t = await room()
  await S.consent(T, me.id, t.id, 'OpenAI')
  const asks = (h) => { h.push({ type: 'done', content: JSON.stringify({ type: 'human_input_required', question: '어느 팀인가요?', options: ['영업', '개발'], run_state: { tool_name: 'request_human_input', checkpoint_thread_id: h.conv } }) }); h.end() }
  const reply = () => tenantStore.run({ tenant: T }, () => runTurn({ user: me, session, threadId: t.id, text: '영업' }))
  // 일하는 중: 낮은 → 중간 → 높은, 높은이 묻는다
  const a = await begin(t)
  let n = streams.length
  await api(`/api/threads/${t.id}/raise`, { turnId: a.view.turnId })
  await nextStream(n)
  assert.ok(await until(() => TP.snapshot(me.id, t.id).find((v) => v.raise?.state === 'ready' && v.raise.rung === 'mid')))
  await api(`/api/threads/${t.id}/raise`, { turnId: a.view.turnId })
  asks(await nextStream(n + 1))
  assert.equal((await a.p).content.ask.raise.rung, 'high')
  let p = reply()
  const high = await nextStream(n + 2)
  assert.equal(high.model, 'high')
  high.fail('Error code: 403 - PermissionDeniedError')
  const back = await nextStream(n + 3)
  assert.equal(back.model, 'mid')
  back.answer('중간 모델이 끝냈어요.')
  const m = await p
  assert.deepEqual([m.content.raise.rung, m.content.raise.fellBack], ['mid', true])
  // 끝난 답에서 올린 것이 묻고, 답을 받은 뒤 실패한다
  n = streams.length
  assert.equal((await api(`/api/threads/${t.id}/raise`, { msgId: m.id })).status, 202)
  const again = await nextStream(n)
  assert.equal(again.model, 'high')
  asks(again)
  assert.ok(await until(async () => (await answers(t.id)).at(-1).content.ask))
  await until(() => !TP.snapshot(me.id, t.id).length)
  p = reply()
  ;(await nextStream(n + 1)).fail('Error code: 403 - PermissionDeniedError')
  const said = await p
  assert.match(said.content.text, /앞 답은 그대로 있어요/)
  assert.equal(said.content.raise.rung, 'mid')
  await sleep(200)
  assert.equal(streams.length, n + 2)
})

it('RM-33 올린 등급이 바깥에 일을 하고 오류로 끝나면, 한 번 더 할 때와 하던 등급이 이을 때 그 도구를 잠근다', async () => {
  const t = await room()
  await S.consent(T, me.id, t.id, 'OpenAI')
  const a = await begin(t)
  const n = streams.length
  await api(`/api/threads/${t.id}/raise`, { turnId: a.view.turnId })
  const first = await nextStream(n)
  assert.ok(!first.hidden.includes('calendar_create_event'))
  first.tool('calendar_create_event', { title: '회의' }, { connectors: ['calendar'] })()
  await sleep(50)
  first.fail('Error code: 500 - InternalServerError')
  const second = await nextStream(n + 1)
  assert.equal(second.model, 'mid')
  assert.ok(second.hidden.includes('calendar_create_event'))
  assert.match(second.body.message, /calendar_create_event — 끝났어요/)
  second.fail('Error code: 500 - InternalServerError')
  const back = await nextStream(n + 2)
  assert.equal(back.model, 'low')
  assert.ok(back.hidden.includes('calendar_create_event'))
  back.answer('했어요.')
  assert.ok((await a.p).content.raise.out.some((o) => o.tool === 'calendar_create_event'))
})

it('RM-34 이름이 할 일 목록처럼 시작하는 연결 도구도 끝나기를 기다리고, 한 일로 묻고 잠근다', async () => {
  const t = await room()
  await S.consent(T, me.id, t.id, 'OpenAI')
  const a = await begin(t)
  const over = a.h.tool('todoist_create_task', { content: '회의 준비' }, { connectors: ['todoist'] })
  const n = streams.length
  const r = await api(`/api/threads/${t.id}/raise`, { turnId: a.view.turnId })
  await sleep(700)
  assert.equal(a.h.closed, false) // 도는 동안에는 멈추지 않는다
  over()
  const c = await choose(r.id, 'keep')
  assert.deepEqual(c.tools, [{ tool: 'todoist_create_task', state: 'done' }])
  const h = await nextStream(n)
  assert.ok(h.hidden.includes('todoist_create_task'))
  h.answer('했어요.')
  await a.p
})

it('RM-13 · 14 · 15 · 22 권한과 횟수: 좌석 밖 403, 하루 횟수, 남의 일, 읽지 못함 — 하던 일은 그대로', async () => {
  const t = await room()
  await S.consent(T, me.id, t.id, 'OpenAI')
  const a = await begin(t)
  const { check } = await import('../lib/raise/access.js')
  const rungs = (await tenantStore.run({ tenant: T }, () => ladderMod.ladderFor(T, me.id)))
  const locked = { ...rungs, rungs: rungs.rungs.map((r, i) => ({ ...r, locked: i > 0 })) }
  const codeOf = (o) => check({ user: me, threadId: t.id, tenant: T, ladder: async () => rungs, admit: async () => null, ...o }).then(() => 'ok', (e) => `${e.status} ${e.code}`)
  assert.equal(await codeOf({ ladder: async () => locked }), '403 seat')
  assert.equal(await codeOf({ ladder: async () => { throw new Error('db') } }), '503 unread')
  assert.equal(await codeOf({ admit: async () => { throw Object.assign(new Error('다 썼어요'), { code: 'quota_exceeded' }) } }), '429 quota_exceeded')
  assert.equal(await codeOf({ admit: async () => { throw new Error('db') } }), '503 unread')
  assert.equal(await codeOf({ from: 'mid', to: 'low' }), '409 rung')
  // 남의 턴
  const bad = await api(`/api/threads/${t.id}/raise`, { turnId: a.view.turnId }, 'other')
  assert.equal(bad.status, 404)
  // 하루 두 번: 여러 대에서 한꺼번에 눌러도 넘지 않는다
  await company({ raise: { dayLimit: 2 } })
  const many = await Promise.all(Array.from({ length: 8 }, () => S.claim({ tenant: T, userId: me.id, threadId: t.id, target: crypto.randomUUID(), from: 'low', to: 'mid', limit: 2 })))
  assert.equal(many.filter((x) => x.row).length, 2)
  const over = await api(`/api/threads/${t.id}/raise`, { turnId: a.view.turnId })
  assert.deepEqual([over.status, over.code], [429, 'over'])
  assert.ok(new Date(over.resetsAt) > new Date())
  assert.equal((await api('/api/raise')).left, 0)
  assert.equal(a.h.closed, false)
  a.h.answer('끝냈어요.')
  const m = await a.p
  assert.equal(m.content.text, '끝냈어요.')
  // 프로젝트의 다른 사람 · 끝난 답
  const { answerToRaise } = await import('../routes/raise.js')
  await assert.rejects(answerToRaise({ userId: other.id, threadId: t.id, msgId: m.id }), (e) => e.status === 403 && e.code === 'not_yours')
})

it('RM-08 에이전트 서비스가 옛 판이거나 회사가 끄면 단추도 표도 없다', async () => {
  capable = false
  ladderMod.forgetOn(T); agentTools.forget()
  assert.equal((await api('/api/raise')).enabled, false)
  const t = await room()
  const n = streams.length
  const p = tenantStore.run({ tenant: T }, () => runTurn({ user: me, session, threadId: t.id, text: '정리해 줘' }))
  const h = await nextStream(n)
  assert.equal(TP.snapshot(me.id, t.id)[0].raise, null)
  h.answer('했어요.')
  const m = await p
  assert.equal(m.content.raise, undefined)
  // 비밀을 넣지 않은 설치: 물어보지도 않고, 일은 예전처럼 끝난다
  const secret = config.agentModelSecret
  config.agentModelSecret = ''
  try {
    const n2 = streams.length
    const p2 = tenantStore.run({ tenant: T }, () => runTurn({ user: me, session, threadId: t.id, text: '하나 더' }))
    ;(await nextStream(n2)).answer('또 했어요.')
    const m2 = await p2
    assert.deepEqual([m2.content.text, m2.content.raise], ['또 했어요.', undefined])
  } finally { config.agentModelSecret = secret }
  capable = true
  await company({ raise: { enabled: false } })
  assert.equal((await api('/api/raise')).enabled, false)
})

it('RM-18 다른 서버가 요청을 적으면 턴의 주인이 5초 안에 한 번만 가져간다 · 아무도 없으면 닫는다', async () => {
  const t = await room()
  const a = await begin(t)
  const { row } = await S.claim({ tenant: T, userId: me.id, threadId: t.id, target: a.view.turnId, from: 'low', to: 'mid', limit: 50 })
  const at = Date.now()
  const n = streams.length
  const h = await nextStream(n)
  assert.ok(Date.now() - at < 5000, `${Date.now() - at} ms`)
  assert.equal(h.model, 'mid')
  h.answer('했어요.')
  await a.p
  assert.equal((await record(row.run_id)).state, 'done')
  // 남이 적은 요청은 가져가지 않는다
  const b = await begin(t, '또 해 줘')
  const theirs = await S.claim({ tenant: T, userId: other.id, threadId: t.id, target: b.view.turnId, from: 'low', to: 'mid', limit: 50 })
  assert.ok(await until(async () => (await record(theirs.row.run_id)).state === 'closed'))
  assert.equal(b.h.closed, false)
  b.h.answer('했어요.')
  await b.p
  await S.consent(T, me.id, t.id, 'OpenAI')
  const none = await api(`/api/threads/${t.id}/raise`, { turnId: crypto.randomUUID() })
  assert.equal(none.status, 202)
  assert.ok(await until(async () => { const r = await record(none.id); return r.state === 'closed' && !r.counted }))
})

it('RM-19 서버가 사라진 올리기는 저절로 다시 보내지 않고 알리며, 그 자리에서 다시 올릴 수 있다', async () => {
  const t = await room()
  await S.consent(T, me.id, t.id, 'OpenAI')
  const a = await begin(t)
  a.h.answer('했어요.')
  const m = await a.p
  const { row } = await S.claim({ tenant: T, userId: me.id, threadId: t.id, target: crypto.randomUUID(), saidId: m.content.raise.said, conv: m.content.conv, from: 'low', to: 'mid', limit: 50 })
  await q(`update pro_model_retry set state='taken', tools='[{"tool":"calendar_create_event","state":"unknown"}]', beat_at=now() - interval '2 minutes' where run_id=$1`, [row.run_id])
  const n = streams.length
  await Promise.all([RR.sweep(), RR.sweep()])
  const lost = (await answers(t.id)).filter((x) => x.content.raiseLost)
  assert.equal(lost.length, 1)
  assert.equal(streams.length, n)
  assert.deepEqual([(await record(row.run_id)).state, (await record(row.run_id)).counted], ['failed', false])
  const again = await api(`/api/threads/${t.id}/raise`, { msgId: lost[0].id })
  assert.deepEqual([again.status, again.code], [409, 'outward'])
  assert.equal((await api(`/api/threads/${t.id}/raise`, { msgId: lost[0].id, choice: 'keep' })).status, 202)
  const h = await nextStream(n)
  assert.ok(h.hidden.includes('calendar_create_event'))
  h.answer('다시 했어요.')
  await until(async () => (await answers(t.id)).at(-1).content.text === '다시 했어요.')
})

it('RM-29 다른 서버가 받은 올리기도 주인 서버가 사라진 뒤 그 자리에서 다시 올릴 수 있다', async () => {
  const t = await room()
  await S.consent(T, me.id, t.id, 'OpenAI')
  const a = await begin(t)
  // 받은 서버는 이 턴의 대화도 메시지도 모른다
  const { row } = await S.claim({ tenant: T, userId: me.id, threadId: t.id, target: a.view.turnId, from: 'low', to: 'mid', limit: 50 })
  assert.deepEqual([row.conv, row.said_id], [null, null])
  const h = await nextStream(streams.length)
  h.answer('했어요.')
  const m = await a.p
  const kept = await record(row.run_id)
  assert.deepEqual([kept.conv, String(kept.said_id)], [m.content.conv, String(m.content.raise.said)])
  // 주인 서버가 하던 중에 사라졌다
  await q(`update pro_model_retry set state='taken', beat_at=now() - interval '2 minutes' where run_id=$1`, [row.run_id])
  await RR.sweep()
  const lost = (await answers(t.id)).at(-1)
  assert.equal(lost.content.raiseLost, true)
  assert.deepEqual([...raisable(await rows(t.id), me.id)], [lost.id])
  const n = streams.length
  assert.equal((await api(`/api/threads/${t.id}/raise`, { msgId: lost.id, choice: 'keep' })).status, 202)
  ;(await nextStream(n)).answer('다시 했어요.')
  assert.ok(await until(async () => (await answers(t.id)).at(-1).content.text === '다시 했어요.'))
})

it('RM-30 에이전트 없이 처리된 다른 사람의 메시지는 마지막 답의 단추를 없애지 않는다', async () => {
  const t = await room('project')
  await S.consent(T, me.id, t.id, 'OpenAI')
  const put = async (role, content, ago) => (await q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,$2,'text',$3,now() - make_interval(secs => $4)) returning *`, [t.id, role, content, ago]))[0]
  const said = await put('user', { text: '해 줘', conv: t.conv, by: { id: me.id } }, 90)
  const ans = await put('agent', { text: '했어요.', conv: t.conv, raise: { rung: 'low', by: me.id, said: said.id, out: [] } }, 80)
  // 다른 하위 대화의 메시지, 그리고 끝내 대화가 정해지지 않은 메시지(작업 카드에 말로 답함)
  await put('user', { text: '다른 일', conv: 'rm-another', by: { id: other.id } }, 70)
  await put('user', { text: '그건 이렇게 해 줘', by: { id: other.id } }, 60)
  assert.deepEqual([...raisable(await rows(t.id), me.id)], [ans.id])
  // 막 온 메시지는 어느 대화로 갈지 아직 모른다
  const fresh = await put('user', { text: '하나 더', by: { id: other.id } }, 0)
  assert.equal((await api(`/api/threads/${t.id}/raise`, { msgId: ans.id })).code, 'not_last')
  await q('delete from pro_messages where id=$1', [fresh.id])
  const n = streams.length
  assert.equal((await api(`/api/threads/${t.id}/raise`, { msgId: ans.id })).status, 202)
  ;(await nextStream(n)).answer('다시 했어요.')
  assert.ok(await until(async () => (await answers(t.id)).at(-1).content.text === '다시 했어요.'))
  // 같은 대화에 새 메시지가 오면 앞 답에서는 올리지 못한다
  assert.equal((await api(`/api/threads/${t.id}/raise`, { msgId: ans.id })).code, 'not_last')
})

it('질문으로 멈춘 올린 실행: 답한 뒤에도 올린 등급과 막은 도구가 이어진다', async () => {
  const t = await room()
  await S.consent(T, me.id, t.id, 'OpenAI')
  const a = await begin(t)
  a.h.tool('calendar_create_event', {}, { connectors: ['calendar'] })()
  const n = streams.length
  const r = await api(`/api/threads/${t.id}/raise`, { turnId: a.view.turnId })
  await choose(r.id, 'keep')
  const h = await nextStream(n)
  h.push({ type: 'done', content: JSON.stringify({ type: 'human_input_required', question: '어느 팀인가요?', options: ['영업', '개발'], run_state: { tool_name: 'request_human_input', checkpoint_thread_id: h.conv } }) })
  h.end()
  const m = await a.p
  assert.equal(m.content.ask?.question, '어느 팀인가요?', JSON.stringify(m.content).slice(0, 300))
  assert.equal(m.content.ask.raise.rung, 'mid')
  const p = tenantStore.run({ tenant: T }, () => runTurn({ user: me, session, threadId: t.id, text: '영업' }))
  const g = await nextStream(n + 1)
  assert.equal(g.model, 'mid')
  assert.ok(g.body.metadata.run_state)
  assert.ok(g.hidden.includes('calendar_create_event'))
  g.answer('영업팀으로 했어요.')
  await p
})

it('사람의 멈추기는 올리는 중에도 듣고, 브라우저 작업은 올리기로는 멈추지 않는다', async () => {
  const t = await room()
  await S.consent(T, me.id, t.id, 'OpenAI')
  const a = await begin(t)
  const { agentTurnsOf } = await import('../lib/turns.js')
  const turn = agentTurnsOf(me.id).find((x) => x.threadId === t.id)
  const rec = { id: crypto.randomUUID(), userId: me.id, tenant: T, threadId: t.id, conv: turn.conv, turn, attended: true, byAgent: true, label: '브라우저', run: new Promise(() => {}), result: null, delivered: false, seenSeq: 0, startedAt: Date.now(), endedAt: 0, stopped: false }
  AB._tasks.set(rec.id, rec)
  a.h.tool('browser_task_wait', { task: rec.id })
  a.h.tool('calendar_create_event', {}, { connectors: ['calendar'] })()
  const r = await api(`/api/threads/${t.id}/raise`, { turnId: a.view.turnId })
  await choose(r.id, 'keep')
  const n = streams.length
  const h = await nextStream(n)
  assert.equal(rec.stopped, false)
  assert.ok(h.hidden.includes('browser_task'))
  assert.match(h.body.message, /browser_task_wait/)
  await stopTurns({ user: me, session, threadId: t.id })
  const m = await a.p
  AB._tasks.delete(rec.id)
  assert.equal(m.content.stopped, true)
  assert.equal(rec.stopped, true)
  assert.equal((await record(r.id)).state, 'stopped')
})

// 1.8 정해 둔 중간 올리기 20번: 앞 실행이 바깥에 한 일을 다음 등급이 되풀이하려 해도(막힌 도구는 부를 수 없다) 겹친 것이 0건
it('RM-09 중간 올리기 20번 · 바깥에 남는 일이 겹친 것 0건', async () => {
  await company({ raise: { dayLimit: 100 } })
  const tools = ['calendar_create_event', 'sheet_append', 'mail_send', 'drive_upload', 'crm_update']
  let twice = 0
  for (let i = 0; i < 20; i++) {
    const t = await room()
    await S.consent(T, me.id, t.id, 'OpenAI')
    const world = []
    const a = await begin(t, `일 ${i}`)
    const mine = tools.slice(i % 5, (i % 5) + 1 + (i % 2))
    // (every third one is still answering when the person presses)
    const ends = mine.map((x) => { world.push(x); return a.h.tool(x, { n: i }, { connectors: ['svc'] }) })
    if (i % 3) for (const e of ends) e()
    const n = streams.length
    const r = await api(`/api/threads/${t.id}/raise`, { turnId: a.view.turnId })
    if (!(i % 3)) { await sleep(50); for (const e of ends) e() }
    await choose(r.id, i % 4 === 3 ? 'stay' : 'keep')
    const h = await nextStream(n)
    // the next model tries every one of them again; the agent service gives it only what is not held back
    for (const x of tools) if (!h.hidden.includes(x)) { world.push(x); h.tool(x, {}, { connectors: ['svc'] })() }
    h.answer('끝')
    await a.p
    twice += world.length - new Set(world).size
  }
  assert.equal(twice, 0)
  console.log('[raise] 20 raises on the way · outside work done twice: 0')
})
