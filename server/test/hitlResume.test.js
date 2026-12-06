// 에이전트가 사람에게 물은 뒤의 답은 그 실행을 이어 간다(lib/hitlResume.js · lib/turnPlan.js resume · lib/planGuard.js before) — 데이터베이스 없이.
// Process GPT Classic(ChatRoomPage.vue)처럼: 같은 /chat/stream, conversation_id = 물은 대화, metadata.run_state + metadata.human_response_answer.
//   HR-U-01 run_state: deepagents 가 보낸 것의 필요한 칸만 · 길이 제한 · 없으면 Classic 이 보내는 최소 모양
//   HR-U-02 질문 메시지에 남기는 것(run_state · 물은 대화 · 요청) — 대화를 모르면 남기지 않음
//   HR-U-03 이어 가기 metadata 의 답은 사람이 쓴 말 그대로(힌트 없음) · 빈 답 · run_state 없는 질문은 null
//   HR-U-04 이어 갈 수 있는 질문: 에이전트 자신의 질문만 — 지킴이의 질문 · 멈춘 턴 · run_state 없는 질문 · 이미 답해 이어 간 질문은 아님
//   HR-U-05 답으로 받을 수 있는 턴: 사람이 이 방에 직접 쓴 말 — 습관 실행 · 습관 턴 · 서버가 만든 말 · 다시 보내기 · 넘겨받기 · 첨부 ·
//           화면 맥락(인스턴스 화면 · 열린 문서) · 더 이상 기다리지 않는 카드의 단추 · 스킬 만들기 · 예약/백그라운드 · 빈 말은 아님 (뜻은 읽지 않음)
//   HR-U-06 지킴이가 읽는 요청: 처음 요청 + 물은 것 · 답 — 요청이 1500자여도 가장 최근의 질문 · 답은 남고, 앞의 질문 · 답은 자리가 있는 만큼
//   HR-U-07 이어 가는 턴의 계획 카드: 앞단 계획 호출을 멈추고 물었던 턴의 계획을 다시 보여 줌, 에이전트에게 계획 블록 없음, 저장되는 계획에 resumed
//   HR-U-08 물었던 턴의 단계가 할 일 목록이었으면 그 상태 그대로(한 일은 한 일) · 계획이 없던 질문이면 계획 없음(turn.plan none → 화면 off)
//   HR-U-09 human_input_required 의 run_state 를 읽음
//   HR-U-10 지킴이의 기록은 질문 전에 한 일을 따로(결과 없음이 실패가 아님을 밝히고) 보이고, 이번 턴의 도구 결과가 그 앞 기록에 붙지 않음
//   HR-U-11 기다리는 질문의 수명: 기본 24시간, PRO_HITL_RESUME_HOURS
//   cd server && node --test test/hitlResume.test.js
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'

// a fake OpenAI-style server that never answers in time (the front call is the one a resumed turn stops)
const calls = []
const server = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (d) => { raw += d })
  req.on('end', () => {
    calls.push({ body: JSON.parse(raw || '{}'), aborted: false })
    const me = calls.at(-1)
    req.on('close', () => { me.aborted = true })
    res.on('close', () => { me.aborted = true })
    setTimeout(() => { if (!res.writableEnded) { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: '{}' } }] })) } }, 3000)
  })
})

let HR, TP, PG, T, bus, TS
before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  process.env.PRO_LLM_BASE_URL = `http://127.0.0.1:${server.address().port}/v1`
  process.env.PRO_LLM_API_KEY = 'test'
  process.env.PRO_LLM_FRONT_MODEL = 'front-m'
  process.env.PRO_LLM_FAST_MODEL = 'front-m'
  process.env.PRO_LLM_KEYS = 'off'
  // (no database: the front call's history read fails at once and is not what these tests are about)
  process.env.PRO_DB_PORT = '9'
  HR = await import('../lib/hitlResume.js')
  TP = await import('../lib/turnPlan.js')
  PG = await import('../lib/planGuard.js')
  T = await import('../lib/turns.js')
  bus = await import('../lib/bus.js')
  TS = await import('../../src/turnState.js')
})
after(async () => {
  server.close()
  const { pool } = await import('../lib/supa.js')
  await pool.end().catch(() => {})
})

const RS = { pending_field: 'human_response', tool_name: 'request_human_input', last_question: '어떤 형식으로 정리할까요?', checkpoint_thread_id: 'conv-a' }

test('HR-U-01 run_state: 필요한 칸만 · 길이 제한 · 없으면 최소 모양', () => {
  assert.deepEqual(HR.runStateOf({ ...RS, secret_extra: 'x', nested: { a: 1 } }, { question: 'q', conv: 'other' }), RS, 'deepagents\' own values win, nothing else kept')
  assert.deepEqual(HR.runStateOf(null, { question: '어느 쪽으로 할까요?', conv: 'conv-b' }),
    { tool_name: 'request_human_input', pending_field: 'human_response', last_question: '어느 쪽으로 할까요?', checkpoint_thread_id: 'conv-b' })
  const long = HR.runStateOf({ last_question: 'ㄱ'.repeat(5000), checkpoint_thread_id: 'c'.repeat(900), tool_name: 't'.repeat(300) })
  assert.equal(long.last_question.length, 1000)
  assert.equal(long.checkpoint_thread_id.length, 200)
  assert.equal(long.tool_name.length, 60)
  // (not an object: the minimal shape)
  assert.equal(HR.runStateOf(['x'], { question: 'q', conv: 'c' }).tool_name, 'request_human_input')
  assert.equal(HR.runStateOf('x', { question: 'q', conv: 'c' }).checkpoint_thread_id, 'c')
})

test('HR-U-02 질문 메시지에 남기는 것 — 대화를 모르면 없음', () => {
  const parts = { question: '어떤 형식으로 정리할까요?', options: ['세 줄 요약'], run_state: RS }
  assert.deepEqual(HR.askResume(parts, { conv: 'conv-a', request: '이 글 정리해 줘' }), { run_state: RS, conv: 'conv-a', request: '이 글 정리해 줘' })
  // (no conversation known: deepagents' checkpoint thread is the conversation)
  assert.equal(HR.askResume(parts, { conv: null }).conv, 'conv-a')
  assert.deepEqual(HR.askResume({ ...parts, run_state: null }, { conv: null }), {})
  assert.deepEqual(HR.askResume(null, { conv: 'x' }), {})
  assert.equal(HR.askResume(parts, { conv: 'c', request: '가'.repeat(3000) }).request.length, 1500)
  // (a question asked again by a resumed run: the first request and the questions answered on the way, newest 3, each bounded)
  const qa = [1, 2, 3, 4].map((i) => ({ q: `질문 ${i}`, a: `답 ${i}` }))
  assert.deepEqual(HR.askResume(parts, { conv: 'c', request: '처음 요청', qa }).qa, qa.slice(1))
  assert.equal(HR.askResume(parts, { conv: 'c', qa: [{ q: 'ㄱ'.repeat(900), a: '' }] }).qa, undefined, 'a pair without its answer is not kept')
  assert.deepEqual(HR.qaAfter({ question: '세 번째?', qa: [{ q: '첫째?', a: 'A' }, { q: '둘째?', a: 'B' }] }, ' C '), [{ q: '첫째?', a: 'A' }, { q: '둘째?', a: 'B' }, { q: '세 번째?', a: 'C' }])
  // (a run_state without the conversation: the conversation it was asked in fills it)
  assert.equal(HR.askResume({ question: 'q?', run_state: null }, { conv: 'conv-z' }).run_state.checkpoint_thread_id, 'conv-z')
  // (whose turn asked: only that person's answer resumes it — a project several people share)
  assert.equal(HR.askResume(parts, { conv: 'c', by: 'u-1' }).by, 'u-1')
  assert.equal(HR.askResume(parts, { conv: 'c' }).by, undefined)
})

test('HR-U-03 이어 가기 metadata: 사람이 쓴 말 그대로', () => {
  const ask = { run_state: RS, conv: 'conv-a' }
  assert.deepEqual(HR.resumeMeta(ask, '  세 줄 요약  '), { run_state: RS, human_response_answer: '세 줄 요약' })
  assert.notEqual(HR.resumeMeta(ask, '세 줄 요약').run_state, RS, 'a copy, not the saved object')
  assert.equal(HR.resumeMeta(ask, '   '), null)
  assert.equal(HR.resumeMeta(ask, ''), null)
  assert.equal(HR.resumeMeta({ conv: 'conv-a' }, '네'), null)
  assert.equal(HR.resumeMeta({ run_state: RS }, '네'), null)
  assert.equal(HR.resumeMeta(ask, 'ㄱ'.repeat(9000)).human_response_answer.length, 4000)
})

test('HR-U-04 이어 갈 수 있는 질문은 에이전트 자신의 질문만', () => {
  const own = { role: 'agent', content: { text: 'q', ask: { question: 'q', options: [], run_state: RS, conv: 'conv-a' } } }
  assert.equal(HR.resumable(own), true)
  // the plan guard's question: Lite stopped that run — no interrupt waits, no run_state
  assert.equal(HR.resumable({ role: 'agent', content: { ask: { question: 'q', options: [] }, guard: { stopped: true } } }), false)
  assert.equal(HR.resumable({ role: 'agent', content: { ...own.content, guard: { stopped: true } } }), false)
  assert.equal(HR.resumable({ role: 'agent', content: { ...own.content, stopped: true } }), false)
  // (answered: its run went on with the answer — never resumed again)
  assert.equal(HR.resumable({ role: 'agent', content: { ...own.content, ask: { ...own.content.ask, answered: 'u1' } } }), false)
  assert.equal(HR.resumable({ role: 'agent', content: { ask: { ...own.content.ask, conv: '' } } }), false)
  assert.equal(HR.resumable({ role: 'user', content: own.content }), false)
  assert.equal(HR.resumable(null), false)
})

test('HR-U-05 답으로 받을 수 있는 턴 — 누가 무엇으로 보냈는지만', () => {
  const base = { adopted: true, typed: '2번으로 해 주세요' }
  assert.equal(HR.eligible(base), true)
  for (const [k, v] of [['adopted', false], ['auto', true], ['habit', true], ['composed', true], ['again', true], ['handback', true], ['stale', true], ['page', true], ['mode', 'skill'], ['silent', true],
    ['divider', 'x'], ['background', true], ['narrow', true], ['folder', true], ['files', 1], ['refs', 2], ['typed', '  ']]) {
    assert.equal(HR.eligible({ ...base, [k]: v }), false, k)
  }
})

test('HR-U-06 지킴이가 읽는 요청: 처음 요청 · 물은 것 · 답', () => {
  const r = HR.resumedRequest({ request: '드라이브의 교육 자료로 보고서를 만들어 줘', question: '어떤 자료로 만들까요?' }, '공개 자료로 만들어 줘')
  assert.equal(r, '드라이브의 교육 자료로 보고서를 만들어 줘\n\n(The assistant asked: "어떤 자료로 만들까요?" — the person answered: "공개 자료로 만들어 줘")')
  assert.equal(HR.resumedRequest({ request: '', question: 'q' }, 'a'), '(The assistant asked: "q" — the person answered: "a")')
  assert.ok(HR.resumedRequest({ request: 'ㄱ'.repeat(3000), question: 'q' }, 'a').length <= 1500)
  // a request at its full 1500 characters: the answer is never the part cut off
  const long = HR.resumedRequest({ request: '가'.repeat(1500), question: '어떤 자료로 만들까요?' }, '공개 자료로 만들어 줘')
  assert.ok(long.length <= 1500, String(long.length))
  assert.ok(long.endsWith('(The assistant asked: "어떤 자료로 만들까요?" — the person answered: "공개 자료로 만들어 줘")'))
  assert.ok(long.startsWith('가'.repeat(100)), 'the request keeps its start')
  // questions asked one after another: the latest always, the earlier ones in order while there is room, the request after them cut
  const ask = { request: '나'.repeat(1500), question: '셋째?', qa: [{ q: '첫째?', a: 'A' }, { q: '둘째?', a: 'B' }] }
  const chained = HR.resumedRequest(ask, 'C')
  assert.ok(chained.length <= 1500)
  assert.match(chained, /answered: "A"\)\n\n\(The assistant asked: "둘째\?" — the person answered: "B"\)\n\n\(The assistant asked: "셋째\?" — the person answered: "C"\)$/)
  // long earlier pairs give way to the latest one and to at least 300 characters of the request
  const big = { request: '다'.repeat(1500), question: '넷째?', qa: [1, 2, 3].map((i) => ({ q: `${i}${'질'.repeat(299)}`, a: '답'.repeat(300) })) }
  const cut = HR.resumedRequest(big, 'D')
  assert.ok(cut.length <= 1500, String(cut.length))
  assert.ok(cut.endsWith('the person answered: "D")'))
  assert.ok(cut.startsWith('다'.repeat(300)), 'the request keeps at least 300 characters')
})

// the turn's view, its events, and the reducer the page applies them with
function viewTurn(threadId) {
  const userId = `u-hr-${Math.random().toString(36).slice(2, 8)}`
  const seen = []
  const off = bus.subscribe(userId, { write: (line) => { const t = /^event: (.*)$/m.exec(line)?.[1]; const d = /^data: (.*)$/m.exec(line)?.[1]; if (t?.startsWith('turn.')) seen.push({ t, d: JSON.parse(d) }) } })
  const turn = T.enqueue({ userId, threadId })
  return { userId, turn, seen, off }
}
const ASKED_PLAN = { understood: '드라이브의 교육 자료로 보고서를 만들어 드릴게요.', steps: [{ id: 'p1', text: '자료 찾기', state: 'pending' }, { id: 'p2', text: '보고서 쓰기', state: 'pending' }],
  tier: 'standard', model: 'front-m', source: 'front', state: 'asked', fromTodos: false }

test('HR-U-07 이어 가는 턴: 앞단 계획 호출을 멈추고 물었던 턴의 계획으로, 계획 블록 없음', async () => {
  const { turn, seen, off } = viewTurn('00000000-0000-0000-0000-0000000000a1')
  const n0 = calls.length
  const v = TP.begin({ turn, userId: turn.userId, threadId: turn.threadId, msgId: 'm1', text: '2번으로 해 주세요' })
  // (the front call is on its way)
  for (let i = 0; i < 100 && calls.length === n0; i++) await new Promise((r) => setTimeout(r, 20))
  assert.equal(calls.length, n0 + 1, 'the front call started')
  TP.resume(turn, ASKED_PLAN)
  const plan = await v.ready
  assert.equal(plan.understood, ASKED_PLAN.understood, 'the front call did not overwrite it')
  for (let i = 0; i < 50 && !calls.at(-1).aborted; i++) await new Promise((r) => setTimeout(r, 20))
  assert.equal(calls.at(-1).aborted, true, 'the front call was stopped')
  assert.equal(await TP.planBlock(turn), '', 'no plan block for the agent')
  const shown = seen.filter((e) => e.t === 'turn.plan').at(-1).d
  assert.equal(shown.understood, ASKED_PLAN.understood)
  assert.deepEqual(shown.steps.map((s) => s.text), ['자료 찾기', '보고서 쓰기'])
  // the page's card shows that plan
  const ended = new Map()
  let all = {}
  for (const e of seen) all = TS.applyTurnEvent(all, e.t, e.d, ended)
  assert.equal(all[turn.id].plan.understood, ASKED_PLAN.understood)
  assert.equal(all[turn.id].planState, 'planned')
  const s = TP.saved(turn, 'done', '보고서를 만들었어요.')
  assert.equal(s.plan.understood, ASKED_PLAN.understood)
  assert.equal(s.plan.resumed, true)
  assert.equal(s.plan.state, 'done')
  assert.deepEqual(s.plan.steps.map((x) => x.state), ['done', 'done'])
  off(); TP.end(turn, 'done'); turn.finish()
})

test('HR-U-08 물었던 턴의 할 일 목록은 그 상태 그대로 · 계획이 없던 질문은 계획 없음', async () => {
  const a = viewTurn('00000000-0000-0000-0000-0000000000a2')
  TP.begin({ turn: a.turn, userId: a.turn.userId, threadId: a.turn.threadId, msgId: 'm2', text: '공개 자료로 해 줘', plan: false })
  TP.resume(a.turn, { ...ASKED_PLAN, fromTodos: true, steps: [{ id: 't1', text: '자료 찾기', state: 'done' }, { id: 't2', text: '보고서 쓰기', state: 'active' }, { id: 't3', text: '전달', state: 'pending' }] })
  const todos = a.seen.filter((e) => e.t === 'turn.todos').at(-1).d.todos
  assert.deepEqual(todos.map((t) => t.state), ['done', 'active', 'pending'])
  // (asked again, or stopped: the agent's to-dos as they stand; ran to its end: done, as any finished turn's without the end check)
  assert.deepEqual(TP.saved(a.turn, 'asked').plan.steps.map((x) => x.state), ['done', 'active', 'pending'], 'the agent\'s to-dos as they stand')
  assert.deepEqual(TP.saved(a.turn, 'done').plan.steps.map((x) => x.state), ['done', 'done', 'done'])
  assert.equal(TP.saved(a.turn, 'done').plan.fromTodos, true)
  a.off(); TP.end(a.turn, 'done'); a.turn.finish()

  const b = viewTurn('00000000-0000-0000-0000-0000000000a3')
  const v = TP.begin({ turn: b.turn, userId: b.turn.userId, threadId: b.turn.threadId, msgId: 'm3', text: '네', plan: false })
  TP.resume(b.turn, null)
  assert.equal(v.plan, null)
  const ev = b.seen.filter((e) => e.t === 'turn.plan').at(-1)
  assert.equal(ev.d.none, true)
  let all = {}
  // (a plan the front call had shown first goes)
  all = TS.applyTurnEvent(all, 'turn.plan', { turnId: 'x', at: Date.now(), understood: '네 라고 하셨어요', steps: [{ id: 'p1', text: '확인' }] }, new Map())
  all = TS.applyTurnEvent(all, 'turn.plan', { turnId: 'x', at: Date.now(), none: true }, new Map())
  assert.equal(all.x.plan, null)
  assert.equal(all.x.planState, 'off')
  assert.deepEqual(TP.saved(b.turn, 'done'), {}, 'no plan kept')
  b.off(); TP.end(b.turn, 'done'); b.turn.finish()
})

test('HR-U-09 human_input_required 의 run_state 를 읽는다', () => {
  const p = TP.humanInputParts(JSON.stringify({ type: 'human_input_required', question: '어떤 형식으로?', context: '', options: ['a', 'b'], run_state: RS }))
  assert.deepEqual(p.run_state, RS)
  assert.equal(TP.humanInputParts(JSON.stringify({ type: 'human_input_required', question: 'q', run_state: 'x' })).run_state, null)
  assert.equal(TP.humanInputParts(JSON.stringify({ type: 'human_input_required', question: 'q' })).run_state, null)
})

test('HR-U-10 지킴이의 기록: 질문 전에 한 일은 따로, 이번 턴의 결과는 이번 턴의 호출에', async () => {
  const asks = []
  const view = { plan: { understood: 'u', steps: [{ id: 'p1', text: '자료 찾기' }, { id: 'p2', text: '쓰기' }], source: 'front' }, todos: [] }
  const g = PG.createGuard({ view, request: 'r', every: 2, gap: 0, ask: async (system, user) => { asks.push(user); return { off: false, kind: 'none', confidence: 0.1 } },
    before: [{ tool: 'drive_search', phase: '드라이브 찾는 중', query: '가나정밀 교육', n: 1 }, { tool: null }, { tool: 'read_file', file: 'a.md' }] })
  // (a result of a tool the earlier work also called goes to this turn's call)
  g.tool({ tool: 'read_file', phase: '파일 읽는 중', file: 'b.md' })
  g.result('# b', 'read_file')
  g.tool({ tool: 'fetch_url', phase: '페이지 읽는 중', hosts: ['example.com'] })
  g.result('<html>public</html>', 'fetch_url')
  await g.settle()
  assert.equal(asks.length, 1)
  const [, rest] = asks[0].split('What the assistant did before it stopped to ask the person')
  const [earlier, now] = rest.split('What the assistant did after the person answered')
  assert.match(earlier, /not a sign the call failed/)
  assert.match(earlier, /drive_search · 드라이브 찾는 중 · "가나정밀 교육"\n- read_file · a\.md\n*$/, 'the earlier work, apart, with no result attached')
  assert.match(now, /read_file · 파일 읽는 중 · b\.md\n {2}→ # b/, 'this turn\'s result on this turn\'s call')
  assert.match(now, /fetch_url · 페이지 읽는 중 · example\.com\n {2}→ <html>public<\/html>/)
  // (no tool of its own yet: said so, not 「has not called any tool」)
  const { user } = PG.guardMessages({ request: 'r', plan: view.plan, steps: view.plan.steps, evidence: [{ tool: 'drive_search', earlier: true }] })
  assert.match(user, /Since the person answered, the assistant has not called any tool yet\./)
})

test('HR-U-11 기다리는 질문의 수명: 기본 24시간 · PRO_HITL_RESUME_HOURS', () => {
  const was = process.env.PRO_HITL_RESUME_HOURS
  delete process.env.PRO_HITL_RESUME_HOURS
  assert.equal(HR.resumeHours(), 24)
  process.env.PRO_HITL_RESUME_HOURS = '2.5'
  assert.equal(HR.resumeHours(), 2.5)
  for (const bad of ['0', '-3', 'x']) { process.env.PRO_HITL_RESUME_HOURS = bad; assert.equal(HR.resumeHours(), 24, bad) }
  if (was === undefined) delete process.env.PRO_HITL_RESUME_HOURS
  else process.env.PRO_HITL_RESUME_HOURS = was
})
