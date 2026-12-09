// 채팅 턴(lib/agent.js runTurn)이 ArtCraft 판정(lib/craftIntent.js)대로 가는지 — 실제 DB 위에서, 판정 · 라우터 모델 · deepagents 는 대역.
// 변경 openspec/changes/craft-intent-by-judge.
//   CIJ-I-01 웹 서비스에 시키는 말(「NotebookLM 에서 … 오디오 오버뷰 만들어 줘」) → 라우터가 정한다(ArtCraft 도구 · 안내 없음)
//   CIJ-I-02 ArtCraft 일(「배경음 만들어 줘」) → 에이전트에 SoundCraft 도구 · 안내, 곁에서 묻던 라우터의 답(브라우저 작업)은 쓰지 않음
//   CIJ-I-03 앱 이름(「SoundCraft 로 …」) → 판정도 라우터도 없이 에이전트
//   CIJ-I-04 반복(「매주 월요일 …」) → 라우터
//   CIJ-I-05 문서를 열어 둔 채 한 말 → 지금처럼 에이전트(라우터 없음), 그 문서를 두고도 웹 서비스에 시키면 라우터
//   CIJ-I-06 판정 실패 → 라우터(ArtCraft 도구 · 안내 없음)
// 데이터베이스(supabase-db)가 없으면 건너뜀. 시험 사용자는 무작위 id(로그인 계정 아님), 끝나면 지움.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import crypto from 'node:crypto'

// ---- the stand-in judge and model (one server), set before config.js reads the environment ----
const craftAnswers = new Map() // the message → the judge's probabilities (or 'fail')
const craftAsked = [] // the messages the ArtCraft question was asked about
const routerAsked = [] // the messages the router model was asked about
const routerAnswer = new Map() // the message → { tool, args, delayMs }
const said = (state) => /(?:이번 메시지|This message): ([^\n]*)$/.exec(String(state || ''))?.[1] || ''
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
const json = (res, o, status = 200) => { if (res.writableEnded) return; res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
const message = (res, m) => json(res, { choices: [{ message: { role: 'assistant', ...m }, finish_reason: 'stop' }] })
const fakes = http.createServer(async (req, res) => {
  const b = await bodyOf(req)
  if (req.url.startsWith('/judge')) {
    const keys = (b.options || []).map((o) => o.key)
    if (keys.includes('soundcraft') && keys.includes('web')) {
      const t = said(b.state)
      craftAsked.push(t)
      const a = craftAnswers.get(t)
      return a === 'fail' ? json(res, { error: 'down' }, 500) : json(res, { probabilities: a || { other: 1 }, model: 'stand-in' })
    }
    return json(res, { probabilities: { other: 1 }, model: 'stand-in' })
  }
  const sys = String(b.messages?.[0]?.content || '')
  const names = (b.tools || []).map((t) => t.function?.name)
  if (b.logprobs) return message(res, { content: 'B' })
  if (sys.includes('what you understood and how the work will go')) return message(res, { content: JSON.stringify({ understood: '해 드릴게요.', steps: ['하기'], tier: 'standard', certainty: 'sure' }) })
  if (names.includes('browser_task')) {
    const t = String([...b.messages].reverse().find((m) => m.role === 'user')?.content || '').split('\n\n')[0]
    routerAsked.push(t)
    const r = routerAnswer.get(t)
    if (r?.delayMs) await new Promise((ok) => setTimeout(ok, r.delayMs))
    if (r?.tool) return message(res, { content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name: r.tool, arguments: JSON.stringify(r.args) } }] })
    return message(res, { content: 'DELEGATE' })
  }
  return message(res, { content: b.response_format ? '{}' : 'OK' })
})
await new Promise((ok) => fakes.listen(0, '127.0.0.1', ok))
const FAKE = `http://127.0.0.1:${fakes.address().port}`
const NOWHERE = 'http://127.0.0.1:9'
Object.assign(process.env, {
  PRO_JUDGE_URL: `${FAKE}/judge`, PRO_JUDGE_LLM: '0', PRO_LLM_BASE_URL: `${FAKE}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off',
  PRO_CONTEXT_ROUTER_URL: '', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9/cij-agent', PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE,
  PRO_MCP_HUB_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_EMBED_URL: '', PRO_ONTOLOGY_BOLT_URL: 'bolt://127.0.0.1:9',
})

const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const up = await q('select 1').then(() => true, () => false)

// ---- a scripted deepagents: every /chat/stream answers at once; what it was sent is kept ----
const realFetch = globalThis.fetch
const agentGot = [] // the messages the agent was sent
const enc = new TextEncoder()
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.deepagentsUrl)) {
    const body = opts.body ? JSON.parse(opts.body) : {}
    if (u.endsWith('/chat/stream')) {
      agentGot.push(String(body.message || ''))
      const rs = new ReadableStream({ start(c) {
        if (body.conversation_id) c.enqueue(enc.encode(`event: metadata\ndata: ${JSON.stringify({ conversation_id: body.conversation_id })}\n\n`))
        c.enqueue(enc.encode(`event: message\ndata: ${JSON.stringify({ type: 'token', content: '대역 답이에요.' })}\n\n`))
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
const user = { id: crypto.randomUUID(), email: `pro-fix-a-cij-${stamp}@uengine.org`, name: '윤가람' }
const session = { access_token: 'test-token' }
const threads = []
async function room() {
  const [t] = await q(`insert into pro_threads(user_id,kind,title,conversation_id) values ($1,'project','가나정밀 분기 보고',$2) returning id`, [user.id, `cij-${stamp}-${threads.length}`])
  threads.push(t.id)
  return t.id
}
const tasksIn = async (tid) => (await q(`select id from pro_messages where thread_id=$1 and kind='task'`, [tid])).length
// one turn: what the judgment, the router and the agent saw of it
async function turn(text, { judged, router, openDoc } = {}) {
  if (judged) craftAnswers.set(text, judged)
  if (router) routerAnswer.set(text, router)
  const [c0, r0, a0] = [craftAsked.length, routerAsked.length, agentGot.length]
  const tid = await room()
  await runTurn({ user, session, threadId: tid, text, ...(openDoc ? { openDoc } : {}) })
  return { tid, judged: craftAsked.slice(c0).filter((t) => t === text).length, routed: routerAsked.slice(r0).some((t) => t === text), agent: agentGot.slice(a0) }
}
const SOUND_HINT = /soundcraft_bounce_mix/
const ANY_CRAFT_HINT = /(cadcraft|vectorcraft|photocraft|soundcraft|filmcraft)_/

after(async () => {
  globalThis.fetch = realFetch
  if (up && threads.length) await q('delete from pro_threads where id = any($1)', [threads])
  await pool.end()
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology()
  await new Promise((ok) => { fakes.closeAllConnections?.(); fakes.close(ok) })
})

test('CIJ-I-01 웹 서비스에 시키는 말은 라우터가 정한다 — ArtCraft 도구 · 안내 없음', { skip: !up }, async () => {
  const t = await turn('NotebookLM 에서 이 노트북으로 오디오 오버뷰 만들어 줘', { judged: { web: 0.93, soundcraft: 0.04 } })
  assert.equal(t.judged, 1, 'judged once for the turn')
  assert.equal(t.routed, true, 'the router was asked')
  assert.equal(t.agent.length, 1, 'the router left it to the agent (this stand-in router answers no tool)')
  assert.doesNotMatch(t.agent[0], ANY_CRAFT_HINT)
})

test('CIJ-I-02 ArtCraft 일은 에이전트에 SoundCraft 도구 · 안내 — 곁에서 묻던 라우터의 브라우저 작업은 쓰지 않음', { skip: !up }, async () => {
  const text = '분기 보고에 깔 배경음 만들어 줘'
  const t = await turn(text, { judged: { soundcraft: 0.91, web: 0.03 }, router: { tool: 'browser_task', args: { goal: text, ack: '사이트에서 할게요.' }, delayMs: 1500 } })
  assert.equal(t.judged, 1)
  assert.equal(t.agent.length, 1)
  assert.match(t.agent[0], SOUND_HINT)
  assert.equal(await tasksIn(t.tid), 0, 'no browser task card')
})

test('CIJ-I-03 앱 이름을 부른 말은 판정도 라우터도 없이 그 앱으로', { skip: !up }, async () => {
  const t = await turn('SoundCraft 로 알림음 하나 만들어 줘')
  assert.equal(t.judged, 0, 'no judgment')
  assert.equal(t.routed, false, 'no router')
  assert.equal(t.agent.length, 1)
  assert.match(t.agent[0], SOUND_HINT)
})

test('CIJ-I-04 반복(예약)은 라우터로', { skip: !up }, async () => {
  const t = await turn('매주 월요일 아침마다 배경음 만들어 줘', { judged: { schedule: 0.88, soundcraft: 0.1 } })
  assert.equal(t.judged, 1)
  assert.equal(t.routed, true)
  for (const m of t.agent) assert.doesNotMatch(m, ANY_CRAFT_HINT)
})

test('CIJ-I-05 문서를 열어 둔 채 한 말은 지금처럼 에이전트 — 웹 서비스에 시키면 라우터', { skip: !up }, async () => {
  const openDoc = { app: 'ieumoffice', file: '분기 보고.docx', editor: 'docs' }
  const a = await turn('제목을 굵게 해 줘', { judged: { other: 0.9 }, openDoc })
  assert.equal(a.judged, 1)
  assert.equal(a.routed, false, 'no router: the open document is what it is about')
  assert.equal(a.agent.length, 1)
  assert.doesNotMatch(a.agent[0], ANY_CRAFT_HINT)
  const b = await turn('이 문서로 NotebookLM 에서 오디오 오버뷰 만들어 줘', { judged: { web: 0.9 }, openDoc })
  assert.equal(b.routed, true, 'the router: a web service is to do it')
})

// (last: a judge server that failed is not asked again for a minute — lib/judge.js)
test('CIJ-I-06 판정이 실패하면 라우터로 — ArtCraft 도구 · 안내 없음', { skip: !up }, async () => {
  const t = await turn('분기 보고에 깔 효과음 만들어 줘', { judged: 'fail' })
  assert.equal(t.judged, 1)
  assert.equal(t.routed, true)
  for (const m of t.agent) assert.doesNotMatch(m, ANY_CRAFT_HINT)
})
