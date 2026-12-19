// 아는 것으로 답하는 질문은 계획 · 보고서 없이 곧바로 (change router-quick-knowledge-answers) — 채팅 턴(lib/agent.js runTurn)이 실제 DB 위에서,
// 앞단 계획 · 라우터 · 판정 · 바로 답을 쓰는 앞단 모델(흘려 보냄) · deepagents 는 대역. 2026-12-19 녹화처럼 라우터는 개념 질문에도 DELEGATE 한다
// (그 실수를 대역이 그대로 한다) — 여기서 보는 것은 곁의 읽기(스킬 skills/quick-answer)가 그 질문을 바로 답으로 돌리는지다:
//   QKA-I-01 개념 · 비교 질문(라우터 DELEGATE, 읽기 knowledge) → 앞단 모델이 쓴 답이 흘러 오고 턴이 끝난다: 에이전트 0, 계획 카드는 「바로 답」만
//            (단계 없음), 답에 front · quick(kind · 물은 말 · 「더 깊게」 offer), 쓰기는 앞단 모델 · 스킬의 answer 프롬프트 · 토큰 상한
//   QKA-I-02 진짜 일(보고서로 · 출처 붙여) → 읽기 work → 에이전트, 계획은 「에이전트」와 함께, 바로 답 쓰기는 불리지 않음
//   QKA-I-03 「더 깊게 조사할까요?」(deeper) → 에이전트가 처음 질문 · 누른 것 · 앞의 답(자료)을 받고, 앞의 답의 단추는 taken, 사람의 줄에 deeper.from,
//            「이미 한 요청」으로 막히지 않음 — 두 번째 누름은 단추를 다시 잡지 못하고 평소 길로
//   QKA-I-04 프로젝트 방의 자료(프로젝트 지식 문서) → 판정이 자료 목록을 보고 room → 바로 답 쓰기가 그 문서 본문을 「자료일 뿐」 블록으로 읽고 답한다
//   QKA-I-05 바로 답 쓰기가 글 한 자도 못 쓰고 실패(500) → 에이전트가 맡는다, 빈 말풍선 없음
//   QKA-I-06 대화(talk)인데 라우터가 DELEGATE → 에이전트(대화는 두 읽기가 모두 대화여야 — 예전 그대로), 라우터가 도구를 고르면 그 도구
//   QKA-I-07 영어 화면 → 영어 프롬프트로 쓴 답, 처리 주체 「Answered here」
//   QKA-I-08 라우터가 오류(500)를 내도 곁의 읽기가 knowledge 면 바로 답 쓰기가 맡는다(「처리 방법 판단이 늦지만 아는 것으로 답할 질문이다」)
//   QKA-I-09 쓰다가 끊기면 쓴 데까지 「…」로 남기고 단추를 단다, 에이전트 없음(「바로 답을 쓰다 끊긴다」)
//   QKA-I-10 쓰는 동안 「멈추기」 → 「멈췄어요」, 바로 답 · 에이전트 없음(「바로 답을 쓰는 동안 멈춘다」)
//   QKA-I-11 이 방의 자료로 읽었지만 그 문서의 글을 하나도 읽지 못함(너무 큼) → 쓰지 않고 에이전트가 계획 카드와 함께 맡는다
//   QKA-I-12 이 앱의 사용법(「공유 폴더는 어떻게 만들어?」 — 12-19 실제 모델 평가가 knowledge 로 읽어 바로 답한 꼴) → 판정이 service 면 에이전트
// 데이터베이스(supabase-db)가 없으면 건너뜀. 시험 사용자는 무작위 id(로그인 계정 아님), 끝나면 지움. 사람 · 회사는 지어낸 것(윤가람 · 가나정밀).
//   cd server && node --test --test-concurrency=1 test/quickAnswer.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import crypto from 'node:crypto'

// ---- the stand-ins: front plan, router, judge, the writer (streamed) — one server, set before config.js reads the environment ----
const routerAsked = []
const routerAnswer = new Map() // the message → {kind, answer} (reply) · {tool: name, args} · nothing (DELEGATE)
const judgeAnswer = new Map() // the message → probabilities · 'fail'
const judgeAsked = []
const talkOf = new Map()
const writerAsked = []
const writerAnswer = new Map() // the question → [chunks] · {status}
const lastUser = (b) => String([...(b.messages || [])].reverse().find((m) => m.role === 'user')?.content || '').split('\n\n')[0]
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
const json = (res, o, status = 200) => { if (res.writableEnded) return; res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
const message = (res, m) => json(res, { choices: [{ message: { role: 'assistant', ...m }, finish_reason: 'stop' }] })
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
const fakes = http.createServer(async (req, res) => {
  const b = await bodyOf(req)
  if (req.url.startsWith('/judge')) {
    if ((b.options || []).some((o) => o.key === 'talk')) {
      const said = /(?:이번 메시지|The message now): (.*)$/m.exec(String(b.state || ''))?.[1] || ''
      judgeAsked.push({ said, state: String(b.state || ''), keys: b.options.map((o) => o.key), question: b.question })
      const a = judgeAnswer.get(said)
      if (a === 'fail') return json(res, { error: 'down' }, 500)
      return json(res, { probabilities: a || { talk: 0.05, knowledge: 0.05, work: 0.9 }, model: 'stand-in' })
    }
    return json(res, { probabilities: { other: 1 }, model: 'stand-in' })
  }
  const sys = String(b.messages?.[0]?.content || '')
  const names = (b.tools || []).map((t) => t.function?.name)
  if (b.stream) {
    // the answer written here (lib/quickAnswer.js writeQuick): streamed in pieces
    const q = String(b.messages?.at(-1)?.content || '')
    writerAsked.push({ q, body: b })
    const a = writerAnswer.get(q) || ['답이에요.']
    if (a.status) return json(res, { error: { message: 'down' } }, a.status)
    const chunks = Array.isArray(a) ? a : a.chunks
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    for (const d of chunks) { if (res.destroyed) return; res.write(`data: ${JSON.stringify({ choices: [{ delta: { content: d } }] })}\n\n`); await sleep(a.gapMs || 30) }
    // (cut off mid-answer: the connection goes)
    if (a.drop) return res.destroy()
    res.write(`data: ${JSON.stringify({ choices: [{ delta: {}, finish_reason: 'stop' }] })}\n\n`)
    return res.end('data: [DONE]\n\n')
  }
  if (b.logprobs) return message(res, { content: 'B' })
  if (sys.includes('what you understood and how the work will go')) {
    const now = String(b.messages?.at(-1)?.content || '').split('The message now:\n').pop().split('\n')[0]
    return message(res, { content: JSON.stringify({ understood: '질문을 이해했어요.', steps: ['개념 정리', '비교', '결론'], tier: 'light', certainty: 'sure', talk: !!talkOf.get(now) }) })
  }
  if (names.includes('browser_task')) {
    const t = lastUser(b)
    routerAsked.push({ text: t, body: b })
    const r = routerAnswer.get(t)
    await sleep(300)
    if (r?.status) return json(res, { error: { message: 'down' } }, r.status)
    if (r?.tool) return message(res, { content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name: r.tool, arguments: JSON.stringify(r.args || {}) } }] })
    if (r) return message(res, { content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name: 'reply', arguments: JSON.stringify(r) } }] })
    return message(res, { content: 'DELEGATE' })
  }
  return message(res, { content: b.response_format ? '{}' : 'OK' })
})
await new Promise((ok) => fakes.listen(0, '127.0.0.1', ok))
const FAKE = `http://127.0.0.1:${fakes.address().port}`
const NOWHERE = 'http://127.0.0.1:9'
Object.assign(process.env, {
  PRO_JUDGE_URL: `${FAKE}/judge`, PRO_JUDGE_LLM: '0', PRO_LLM_BASE_URL: `${FAKE}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off',
  PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_ROUTER_TIMEOUT_MS: '3000',
  PRO_CONTEXT_ROUTER_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9/qka-agent', PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE,
  PRO_MCP_HUB_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_EMBED_URL: '', PRO_ONTOLOGY_BOLT_URL: 'bolt://127.0.0.1:9',
})

const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const bus = await import('../lib/bus.js')
const lang = await import('../lib/lang.js')
const SA = await import('../lib/shortAnswer.js')
const up = await q('select 1').then(() => true, () => false)

// ---- a scripted deepagents: every /chat/stream answers at once; what it was sent is kept ----
const realFetch = globalThis.fetch
const agentGot = []
const enc = new TextEncoder()
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.deepagentsUrl)) {
    const body = opts.body ? JSON.parse(opts.body) : {}
    if (u.endsWith('/chat/stream')) {
      agentGot.push(String(body.message || ''))
      const rs = new ReadableStream({ start(c) {
        if (body.conversation_id) c.enqueue(enc.encode(`event: metadata\ndata: ${JSON.stringify({ conversation_id: body.conversation_id })}\n\n`))
        c.enqueue(enc.encode(`event: message\ndata: ${JSON.stringify({ type: 'token', content: '에이전트의 답이에요.' })}\n\n`))
        c.close()
      } })
      return new Response(rs, { headers: { 'Content-Type': 'text/event-stream' } })
    }
    return new Response(u.endsWith('/chat/stop') ? '{"stopped":false}' : '[]', { headers: { 'Content-Type': 'application/json' } })
  }
  return realFetch(url, opts)
}

const { runTurn } = await import('../lib/agent.js')
const stamp = crypto.randomBytes(3).toString('hex')
const user = { id: crypto.randomUUID(), email: `pro-fix-a-qka-${stamp}@uengine.org`, name: '윤가람' }
const session = { access_token: 'test-token' }
const threads = []
const folders = []
async function room(kind = 'chat', title = '채팅') {
  const [t] = await q(`insert into pro_threads(user_id,kind,title,conversation_id) values ($1,$2,$3,$4) returning id`, [user.id, kind, title, `qka-${stamp}-${threads.length}`])
  threads.push(t.id)
  return t.id
}
const msgs = (tid) => q('select id, role, kind, content from pro_messages where thread_id=$1 order by created_at', [tid])
const answers = async (tid) => (await msgs(tid)).filter((m) => m.role === 'agent' && m.kind === 'text')
async function turn(text, { tid, router, judged, talk = false, writer, en = false, deeper = null } = {}) {
  if (router) routerAnswer.set(text, router)
  if (judged) judgeAnswer.set(text, judged)
  if (writer) writerAnswer.set(text, writer)
  talkOf.set(text, talk)
  const [r0, a0, j0, w0] = [routerAsked.length, agentGot.length, judgeAsked.length, writerAsked.length]
  tid = tid || await room()
  const seen = []
  const deltas = []
  const off = bus.subscribe(user.id, { write: (line) => seen.push(line) })
  const t0 = Date.now()
  const run = () => runTurn({ user, session, threadId: tid, text, onDelta: (d) => deltas.push(d), ...(deeper ? { deeper } : {}) })
  const m = en ? await lang.withLang('en', run) : await run()
  const ms = Date.now() - t0
  off()
  const evs = seen.map((l) => ({ type: /^event: (.*)$/m.exec(l)?.[1], data: JSON.parse(/^data: (.*)$/m.exec(l)?.[1] || 'null') })).filter((e) => e.data?.threadId === tid || e.data?.thread_id === tid)
  return { tid, m, ms, deltas, routed: routerAsked.slice(r0).filter((x) => x.text === text), agent: agentGot.slice(a0), judged: judgeAsked.slice(j0).filter((x) => x.said === text),
    wrote: writerAsked.slice(w0), plans: evs.filter((e) => e.type === 'turn.plan').map((e) => e.data), events: evs }
}

after(async () => {
  globalThis.fetch = realFetch
  if (up && threads.length) {
    await q('delete from pro_messages where thread_id = any($1)', [threads]).catch(() => {})
    await q('delete from pro_thread_folders where thread_id = any($1)', [threads]).catch(() => {})
    await q('delete from pro_threads where id = any($1)', [threads])
  }
  if (up && folders.length) await q('delete from pro_folders where id = any($1)', [folders]).catch(() => {})
  await pool.end()
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology()
  await new Promise((ok) => { fakes.closeAllConnections?.(); fakes.close(ok) })
})

const CONCEPT = '스크럼이랑 칸반은 어떻게 달라? 우리처럼 요청이 수시로 들어오는 팀엔 어느 쪽이 유리할까?'
const ANSWER = ['결론부터 말하면 요청이 수시로 들어오는 팀에는 칸반이 더 잘 맞아요.\n\n', '스크럼은 2주 같은 스프린트 단위로 계획하고 돌아보는 방식이라 ', '중간에 끼어드는 일이 많으면 계획이 자주 깨져요.']
let firstAnswer = null

test('QKA-I-01 개념 · 비교 질문 — 라우터가 DELEGATE 해도 곁의 읽기가 knowledge 면 앞단 모델이 바로 답, 에이전트 · 계획 단계 없음', { skip: !up }, async () => {
  const t = await turn(CONCEPT, { talk: true, judged: { talk: 0.05, knowledge: 0.88, work: 0.07 }, writer: ANSWER })
  assert.equal(t.routed.length, 1, 'the router was asked (and said DELEGATE — the 12-19 failure)')
  assert.equal(t.judged.length, 1)
  assert.deepEqual(t.judged[0].keys, ['talk', 'knowledge', 'service', 'work'], 'no room option: the chat has no materials')
  assert.equal(t.agent.length, 0, 'no agent')
  assert.equal(t.wrote.length, 1, 'written here once')
  const w = t.wrote[0].body
  assert.equal(w.model, 'front-fake')
  assert.equal(w.stream, true)
  assert.equal(w.max_tokens, 1900)
  assert.match(w.messages[0].content, /핵심\(결론\)부터 말한다/, "the skill's answer prompt")
  assert.equal(w.messages.at(-1).content, CONCEPT)
  assert.deepEqual(t.deltas, ANSWER, 'streamed as it was written')
  const [a] = await answers(t.tid)
  assert.equal(a.content.text, ANSWER.join('').trim())
  assert.equal(a.content.front, true)
  assert.deepEqual(a.content.quick, { kind: 'knowledge', asked: CONCEPT, deeper: 'offer' })
  assert.equal(a.content.plan, undefined, 'no plan kept on the answer')
  assert.equal(t.m.id, a.id)
  // the card: never steps or 「에이전트」 — only none with 「바로 답」
  assert.ok(t.plans.every((p) => p.none), JSON.stringify(t.plans))
  assert.equal(t.plans.at(-1)?.handler?.label, '바로 답')
  firstAnswer = { tid: t.tid, id: a.id }
  console.log(`[QKA-I-01] answered in ${t.ms} ms`)
})

test('QKA-I-02 진짜 일(보고서로 · 출처 붙여) — 읽기 work → 에이전트, 계획은 「에이전트」와 함께, 바로 답 쓰기 없음', { skip: !up }, async () => {
  const text = '스크럼이랑 칸반 비교해서 출처 붙인 보고서로 정리해 줘'
  const t = await turn(text, { judged: { talk: 0.02, knowledge: 0.18, work: 0.8 } })
  assert.equal(t.agent.length, 1)
  assert.match(t.agent[0], /^스크럼이랑 칸반 비교해서 출처 붙인 보고서로 정리해 줘/)
  assert.equal(t.wrote.length, 0)
  const shown = t.plans.filter((p) => !p.none)
  assert.equal(shown.at(-1)?.handler?.label, '에이전트')
  assert.ok(!t.plans.some((p) => p.none))
  const [a] = await answers(t.tid)
  assert.equal(a.content.front, undefined)
  assert.equal(a.content.quick, undefined)
})

test('QKA-I-03 「더 깊게 조사할까요?」 — 질문 · 누른 것 · 앞의 답이 에이전트로, 단추는 한 번만', { skip: !up }, async () => {
  assert.ok(firstAnswer, 'QKA-I-01 first')
  const t = await turn('더 깊게 조사해 줘', { tid: firstAnswer.tid, deeper: firstAnswer.id })
  assert.equal(t.routed.length, 0, 'nothing reads it first — not the router')
  assert.equal(t.judged.length, 0)
  assert.equal(t.agent.length, 1, 'the agent took it')
  const parts = t.agent[0].split('\n\n')
  assert.equal(parts[0], CONCEPT, 'the question first')
  assert.match(t.agent[0], /「더 깊게 조사할까요\?」를 눌렀어요/)
  assert.match(t.agent[0], /\[앞의 바로 답\] \(자료\)\n결론부터 말하면 요청이 수시로 들어오는 팀에는 칸반이/)
  assert.ok(!/이미 (같은|한) 요청/.test((await answers(t.tid)).at(-1).content.text), 'not 「이미 한 요청」')
  const rows = await msgs(t.tid)
  const before = rows.find((m) => m.id === firstAnswer.id)
  assert.equal(before.content.quick.deeper, 'taken', 'the button is taken')
  const mine = rows.filter((m) => m.role === 'user').at(-1)
  assert.deepEqual([mine.content.text, mine.content.deeper], ['더 깊게 조사해 줘', { from: firstAnswer.id }])
  assert.ok(t.events.some((e) => e.type === 'message' && e.data?.id === firstAnswer.id && e.data.content?.quick?.deeper === 'taken'), 'the room was told')
  // a second press: the button is taken — the words go the usual way (the router, the reading), never with the answer again
  const again = await turn('더 깊게 조사해 줘', { tid: firstAnswer.tid, deeper: firstAnswer.id })
  assert.equal(again.routed.length, 1)
  assert.equal(again.agent.length, 1)
  assert.doesNotMatch(again.agent[0], /앞의 바로 답/)
})

test('QKA-I-04 프로젝트 방의 자료 — 판정이 자료 목록을 보고 room, 바로 답 쓰기가 그 문서를 자료로 읽고 답한다', { skip: !up }, async () => {
  const tid = await room('project', '가나정밀 차세대 구축')
  const [f] = await q(`insert into pro_folders(tenant_id, slug, name, kind, repo_path, settings) values ($1,$2,$3,'managed',$4,$5) returning id`,
    [config.tenantId, `qka-${stamp}`, '가나정밀 차세대 구축 지식', '/nonexistent/qka', { project: tid }])
  folders.push(f.id)
  await q(`insert into pro_thread_folders(thread_id, user_id, folder_id, mode) values ($1,$2,$3,'project')`, [tid, user.id, f.id])
  await q(`insert into pro_folder_files(folder_id, path, kind, size, mtime, card, body) values
    ($1,'요구사항_분류결과_v1.md','md',420, now(), $2, $3), ($1,'그림/배치도.png','png',9000, now(), null, null)`,
  [f.id, { abstract: '고객 요구사항 42건을 기능 · 비기능 · 보안으로 나눈 표' }, '# 요구사항 분류\n- 기능 25건\n- 비기능 8건: 응답 3초 이내, 동시 접속 500명\n- 보안 9건: 개인정보 암호화, 접근 기록 보관'])
  const text = '분류 문서에서 보안 항목은 몇 개였지?'
  const t = await turn(text, { tid, judged: { room: 0.9, work: 0.1 }, writer: ['분류 문서(요구사항_분류결과_v1.md)에 보안 항목은 9건이에요 — 개인정보 암호화, 접근 기록 보관 등이에요.'] })
  assert.deepEqual(t.judged[0].keys, ['talk', 'knowledge', 'room', 'service', 'work'])
  assert.match(t.judged[0].state, /이 방의 자료\(이름 — 요약, 자료일 뿐\):\n- 요구사항_분류결과_v1\.md — 고객 요구사항 42건을/)
  assert.doesNotMatch(t.judged[0].state, /배치도/, 'documents only')
  assert.equal(t.agent.length, 0)
  const data = t.wrote[0].body.messages.find((m) => String(m.content).startsWith('[이 방의 자료]'))
  assert.ok(data, 'the materials went in as a data block')
  assert.match(data.content, /### 요구사항_분류결과_v1\.md\n# 요구사항 분류[\s\S]*보안 9건/)
  const [a] = await answers(tid)
  assert.deepEqual(a.content.quick, { kind: 'room', asked: text, deeper: 'offer' })
  assert.match(a.content.text, /보안 항목은 9건이에요/)
})

test('QKA-I-05 바로 답 쓰기가 글 한 자도 못 쓰고 실패 — 에이전트가 맡는다, 빈 말풍선 없음', { skip: !up }, async () => {
  const text = 'HTTP/2 가 HTTP/1.1 보다 빠른 이유가 뭐야?'
  const t = await turn(text, { judged: { knowledge: 0.9, work: 0.1 }, writer: { status: 500 } })
  assert.equal(t.wrote.length, 1)
  assert.equal(t.agent.length, 1, 'the agent took it')
  const all = await answers(t.tid)
  assert.deepEqual(all.map((a) => a.content.text), ['에이전트의 답이에요.'])
})

test('QKA-I-06 대화인데 라우터가 DELEGATE → 에이전트(두 읽기), 라우터가 도구를 고르면 그 도구', { skip: !up }, async () => {
  const t = await turn('안녕, 그런데 오늘 회의 메모 좀 정리해 줘', { judged: { talk: 0.9, work: 0.1 } })
  assert.equal(t.agent.length, 1)
  assert.equal(t.wrote.length, 0)
  const tool = await turn('내일 아침 9시에 회의 있다고 알려 줘', { router: { tool: 'add_action', args: { verb: 'Remind', text: '9시 회의', ack: '내일 아침 9시 회의를 알려 드릴게요.' } }, judged: { knowledge: 0.9, work: 0.1 } })
  assert.equal(tool.agent.length, 0)
  assert.equal(tool.wrote.length, 0, 'a tool the router picked is that tool’s, whatever the reading')
  assert.equal((await answers(tool.tid))[0].content.text, '내일 아침 9시 회의를 알려 드릴게요.')
})

test('QKA-I-07 영어 화면 — 영어 프롬프트로 쓴 답, 처리 주체 「Answered here」', { skip: !up }, async () => {
  const text = 'What is the difference between a process and a thread?'
  const t = await turn(text, { en: true, judged: { knowledge: 0.93, work: 0.07 }, writer: ['A process has its own memory; threads share their process’s memory.'] })
  assert.equal(t.agent.length, 0)
  assert.match(t.wrote[0].body.messages[0].content, /^You are the person's work assistant\./)
  assert.equal(t.plans.at(-1)?.handler?.label, 'Answered here')
  const [a] = await answers(t.tid)
  assert.equal(a.content.quick.kind, 'knowledge')
})

test('QKA-I-08 라우터가 오류를 내도 곁의 읽기가 knowledge 면 바로 답 쓰기가 맡는다', { skip: !up }, async () => {
  const text = '주휴수당이 뭐야?'
  const t = await turn(text, { router: { status: 500 }, judged: { knowledge: 0.9, work: 0.1 }, writer: ['주휴수당은 한 주에 정해진 날을 다 일한 근로자에게 쉬는 날에도 주는 하루치 임금이에요.'] })
  assert.equal(t.agent.length, 0)
  assert.equal(t.wrote.length, 1)
  const [a] = await answers(t.tid)
  assert.equal(a.content.quick.kind, 'knowledge')
})

test('QKA-I-09 쓰다가 끊기면 쓴 데까지 「…」로 남기고 단추를 단다', { skip: !up }, async () => {
  const text = '감가상각을 정액법으로 하면 정률법보다 뭐가 유리해?'
  const t = await turn(text, { judged: { knowledge: 0.9, work: 0.1 }, writer: { chunks: ['정액법은 해마다 같은 금액을 비용으로 잡아서 ', '이익이 고르게 보여요.'], drop: true } })
  assert.equal(t.agent.length, 0, 'no agent: the answer came, cut short')
  const [a] = await answers(t.tid)
  assert.equal(a.content.text, '정액법은 해마다 같은 금액을 비용으로 잡아서 이익이 고르게 보여요.…')
  assert.equal(a.content.quick.deeper, 'offer', 'the button is there to go on')
})

test('QKA-I-10 쓰는 동안 「멈추기」 → 「멈췄어요」, 바로 답 · 에이전트 없음', { skip: !up }, async () => {
  const { stopTurns } = await import('../lib/agent.js')
  const text = 'HTTP/3 은 왜 TCP 대신 UDP 를 써?'
  judgeAnswer.set(text, { knowledge: 0.9, work: 0.1 })
  writerAnswer.set(text, { chunks: ['QUIC 은 ', 'UDP 위에서 ', '자기 방식으로 ', '연결을 관리해서 …'], gapMs: 600 })
  talkOf.set(text, true)
  const tid = await room()
  const [a0, w0] = [agentGot.length, writerAsked.length]
  const run = runTurn({ user, session, threadId: tid, text })
  // (once the writing has begun)
  for (let i = 0; i < 100 && writerAsked.length === w0; i++) await sleep(50)
  await sleep(400)
  const r = await stopTurns({ user, session, threadId: tid })
  assert.ok(r.stopped >= 1, JSON.stringify(r))
  await run
  const all = await answers(tid)
  assert.equal(all.length, 1, JSON.stringify(all.map((x) => x.content.text)))
  assert.equal(all[0].content.stopped, true, '「멈췄어요」')
  assert.equal(all[0].content.quick, undefined, 'no answer written here')
  assert.equal(agentGot.length - a0, 0)
})

test('QKA-I-11 이 방의 자료로 읽었지만 그 문서의 글을 하나도 읽지 못함 → 쓰지 않고 에이전트', { skip: !up }, async () => {
  const tid = await room('project', '가나정밀 설비 도입')
  const [f] = await q(`insert into pro_folders(tenant_id, slug, name, kind, repo_path, settings) values ($1,$2,$3,'managed',$4,$5) returning id`,
    [config.tenantId, `qka-big-${stamp}`, '가나정밀 설비 도입 지식', '/nonexistent/qka-big', { project: tid }])
  folders.push(f.id)
  await q(`insert into pro_thread_folders(thread_id, user_id, folder_id, mode) values ($1,$2,$3,'project')`, [tid, user.id, f.id])
  // (an index row with no kept text, its file far over the size the writing reads)
  await q(`insert into pro_folder_files(folder_id, path, kind, size, mtime, card) values ($1,'설비_사양서.pdf','pdf',$2, now(), $3)`, [f.id, 50 * 1024 * 1024, { abstract: '설비 사양 — 전력 · 크기 · 소음' }])
  const text = '사양서에 적힌 소음 기준이 몇 dB 였지?'
  const t = await turn(text, { tid, judged: { room: 0.9, work: 0.1 } })
  assert.equal(t.wrote.length, 0, 'nothing written from a guess')
  assert.equal(t.agent.length, 1, 'the agent reads it')
  assert.ok(!t.plans.some((p) => p.none), 'never 「바로 답」')
})

test('QKA-I-12 이 앱의 사용법은 service — 바로 답하지 않고 에이전트가 맡는다', { skip: !up }, async () => {
  const text = '공유 폴더는 어떻게 만들어?'
  const t = await turn(text, { judged: { talk: 0.02, knowledge: 0.08, service: 0.85, work: 0.05 } })
  assert.ok(t.judged[0].keys.includes('service'))
  assert.equal(t.wrote.length, 0, 'not written here from general knowledge')
  assert.equal(t.agent.length, 1, 'the agent, which reads this app\u2019s guide, takes it')
})
