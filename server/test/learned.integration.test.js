// 배운 방식을 실제 턴으로 (change learn-from-raised-model, spec learned-ways LW-01~LW-18): lib/agent.js runTurn → delegate, routes/raise.js · learned.js,
// 실제 DB 와 git. 에이전트 서비스와 모델은 이 파일이 흉내 낸다(fetch 를 바꿔 끼움). folder_read 만은 진짜 MCP 도구를 부른다. 회사는 무작위 id 이고 사람 ·
// 고객 이름은 지어낸 것이다. 데이터베이스가 없으면 건너뜀. 끝나면 만든 것을 지운다.
//   cd server && node --test --test-concurrency=1 test/learned.integration.test.js
import test, { after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fsp from 'node:fs/promises'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import express from 'express'
const stamp = crypto.randomBytes(3).toString('hex').replace(/\d/g, (d) => 'ghijklmnop'[d]) // (letters only: five digits in a row read as an amount, and names with it go into cases)
const T = `learn-${stamp}`
const ROOT = await fsp.mkdtemp(path.join(os.tmpdir(), 'pgl-learn-'))
await fsp.mkdir(path.join(ROOT, 'pgpt', 'services'), { recursive: true })
const { config } = await import('../config.js')
Object.assign(config, { defaultTenantId: T, agentModelSecret: 's'.repeat(40), contextRouterUrl: '', foldersRoot: path.join(ROOT, 'folders') })
process.env.PRO_PLAN_GUARD = 'on'
const { tenantStore } = await import('../lib/tenantStore.js')
const { q, pool } = await import('../lib/supa.js')
const up = await q('select 1 from pro_learned_ways limit 1').then(() => true, () => false)
const it = (name, fn) => test(name, { skip: up ? false : 'no database (or sql/106 not applied)' }, fn)
const realFetch = globalThis.fetch, enc = new TextEncoder()
const json = (o, status = 200) => new Response(JSON.stringify(o), { status, headers: { 'Content-Type': 'application/json' } })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn, ms = 12000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await sleep(25) } }
const inT = (fn) => tenantStore.run({ tenant: T }, fn)

const STEPS = ['시트 읽기', '하나로 모으기']
const GOOD = { name: '여러 시트 모으기', when: '여러 사람이 준 시트를 하나로 모을 때. 요약만 바라면 쓰지 않는다.', steps: ['각 시트의 열 이름을 먼저 맞춘다', '행을 이어 붙이고 겹친 행을 뺀다'], tools: ['read_file'], check: ['행 수의 합이 맞는지 본다'], stuck: ['열 이름이 다르면 멈춘다 → 뜻이 같은 열끼리 먼저 짝짓는다'] }
const W0 = () => ({ wait: null, check: 'done', drafts: [], draft: () => GOOD, left: () => [], judge: true, prompts: [], calls: [], decide: null, situation: null, mark: () => true, pick: null, tie: null })
let W = W0()
const reply = (content) => json({ choices: [{ message: { content: typeof content === 'string' ? content : JSON.stringify(content) }, finish_reason: 'stop' }] })
const llm = async (b) => {
  const sys = String(b.messages?.[0]?.content || ''), user = String(b.messages?.[1]?.content || '')
  if (sys.includes('what you understood and how the work will go')) return reply({ understood: '시트를 하나로 모을게요.', steps: STEPS, tier: 'standard', certainty: 'sure' })
  if (sys.includes("You watch an assistant's work")) return W.check === 'none' ? json({ error: { message: 'x' } }, 500) : reply({ off: false, kind: 'none', confidence: 0.1, steps: STEPS.map((_, i) => ({ n: i + 1, state: W.check === 'missed' && i ? 'missed' : 'done', why: '' })) })
  if (sys.includes('list of tool calls an assistant made')) return reply({ calls: [...user.matchAll(/^(\d+)\. tool: (\S+)/gm)].map((m) => ({ n: Number(m[1]), outward: false })) })
  if (sys.startsWith('A higher model finished a job')) { W.prompts.push({ sys, user }); return reply(W.draft(W.drafts.push(user))) }
  // (배우기의 판단 · 확인을 하는 모델: 부탁에 그 방식의 이름이 들어 있으면 그 방식을 고른다)
  const key = Object.entries({ case: 'You turn one finished job', decide: 'You look after one person', near: 'You narrow a long list', try: 'You are about to do a job', mark: 'You check a plan', pick: 'You choose which way', tie: 'Two ways of working' }).find(([, x]) => sys.startsWith(x))?.[0]
  if (key) W.calls.push({ key, sys, user, tools: b.tools })
  if (key && W.wait) { const said = await W.wait(key, sys); if (said) return reply(said) }
  if (key === 'case') return reply({ situation: W.situation || `${skillName(W.draft(0).name || '빈')} 일을 해 달라`, must: ['열을 맞춘다'], steps: ['맞춘다'], stuck: [] })
  if (key === 'decide') { const used = /done with "([^"]+)"/.exec(user)?.[1], id = used && [...user.matchAll(/^- ([WC]\d+) "([^"]*)":/gm)].find((x) => x[2] === used)?.[1]; return reply(W.decide ? W.decide(user) : id ? { do: 'add', to: [id], alike: [], why: '같은 일이에요' } : { do: 'new', to: [], alike: [], why: '처음 보는 일이에요' }) }
  if (key === 'near') return reply({ near: [] })
  if (key === 'try') return reply({ steps: ['열을 맞춘다'] })
  if (key === 'mark') return reply({ ok: user.split('PLAN:')[0].trim().split('\n').slice(1).map((x) => W.mark(x, user)) })
  if (key === 'pick') { const [ways, reqs] = user.split('REQUESTS:\n'), names = [...ways.matchAll(/- (W\d+) "([^"]*)"/g)].sort((a, b) => b[2].length - a[2].length); return reply({ open: reqs.trim().split('\n').map((l) => (W.pick ? W.pick(l, names, ways) : names.find((x) => l.includes(`${x[2]} 일`))?.[1] || null)) }) }
  if (key === 'tie') return W.tie ? reply(W.tie(user)) : reply({ do: 'none', why: '따로 두면 돼요' })
  if (sys.startsWith('You check a reusable work procedure')) return W.judge ? reply({ left: W.left(user.split('PROCEDURE:\n')[1]) }) : json({ error: { message: 'x' } }, 500)
  if (b.tools) return reply('DELEGATE')
  return reply(b.response_format ? '{}' : 'OK')
}
const streams = []
const { callTool } = await import('../mcp/folders.js')
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.llm.baseUrl)) {
    if (u.endsWith('/models')) return json({ data: ['low', 'mid'].map((id) => ({ id })) })
    if (u.endsWith('/model/info')) return json({ data: ['low', 'mid'].map((m, i) => ({ model_name: m, model_info: { input_cost_per_token: 5 ** i, output_cost_per_token: 5 ** i } })) })
    return llm(opts.body ? JSON.parse(opts.body) : {})
  }
  if (u.startsWith(config.deepagentsUrl)) {
    if (u.endsWith('/mcp/common')) return json({ mcpServers: {}, capabilities: ['hidden_tools', 'model_ticket'], models: { current: 'low', allowed: ['low', 'mid'] } })
    const body = opts.body ? JSON.parse(opts.body) : {}
    if (u.endsWith('/chat/stop')) { const h = streams.find((s) => s.conv === body.conversation_id && !s.closed); if (h) { h.push({ type: 'error', error: 'turn cancelled' }); h.end() } return json({ stopped: !!h }) }
    if (u.endsWith('/chat/stream')) {
      let ctl
      const ticket = body.metadata?.model_ticket
      const h = { body, conv: body.conversation_id || `lw-${crypto.randomBytes(6).toString('hex')}`, closed: false, message: String(body.message), model: ticket ? JSON.parse(Buffer.from(ticket.split('.')[0], 'base64url')).model : 'low', tags: body.metadata?.llm_tags || [] }
      const rs = new ReadableStream({ start(c) { ctl = c } })
      h.push = (data, event = 'message') => { if (!h.closed) ctl.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)) }
      h.end = () => { if (!h.closed) { h.closed = true; ctl.close() } }
      h.tool = (tool, input = {}, output = 'ok') => { h.push({ type: 'tool_start', tool, input }); h.push({ type: 'tool_end', tool, output }) }
      h.answer = (text = '다 모았어요.') => { h.push({ type: 'token', content: text }); h.push({ type: 'done', content: text }); h.end() }
      h.fail = (error) => { h.push({ type: 'error', error }); h.end() }
      // (the agent reads the way it was told of, with the real tool)
      h.readWay = async (skill = '') => {
        const slug = new RegExp(`'${skill || '[^\']+'}': .*folder "([^"]+)", path "SKILL.md"`).exec(h.message)?.[1]
        const input = { folder: slug, path: 'SKILL.md' }
        const out = await inT(() => callTool(me, 'folder_read', input)).catch((e) => ({ content: [{ type: 'text', text: e.message }] }))
        h.tool('folder_read', input, out.content[0].text)
        return out.content[0].text
      }
      opts.signal?.addEventListener('abort', () => { if (!h.closed) { h.closed = true; ctl.error(Object.assign(new Error('aborted'), { name: 'AbortError' })) } })
      streams.push(h)
      h.push({ conversation_id: h.conv }, 'metadata')
      return new Response(rs, { status: 200, headers: { 'Content-Type': 'text/event-stream' } })
    }
    return json({})
  }
  return realFetch(url, opts)
}
const { runTurn } = await import('../lib/agent.js')
const { raiseRoutes } = await import('../routes/raise.js')
const { learnedRoutes } = await import('../routes/learned.js')
const { saveSettings } = await import('../lib/modelRetrySettings.js')
const ladderMod = await import('../lib/raise/ladder.js')
const LW = await import('../lib/learned/ways.js')
const SK = await import('../lib/folders/skills.js')
const G = await import('../lib/folders/git.js')
const TP = await import('../lib/turnPlan.js')
const { agentTools } = await import('../lib/agentTools.js')
const { turnThread } = await import('../lib/projectMembers.js')
const { roomRows } = await import('../lib/store.js')
const { subscribe } = await import('../lib/bus.js')
const { skillName } = await import('../lib/skills.js')
const ST = await import('../lib/learned/study.js')
ST.LIMITS.live = 500 // (이 파일은 한 사람이 방식을 수십 개 배운다. 상한은 LW-23 에서 본다)

const person = (n) => ({ id: crypto.randomUUID(), email: `pro-rt-learn-${stamp}-${crypto.randomBytes(2).toString('hex')}@uengine.org`, name: n })
const me = person('윤가람'), other = person('정하윤')
const session = { access_token: 'test-token' }
async function company(raise = {}) {
  await saveSettings(q, T, { enabled: false, raise: { enabled: true, dayLimit: 100, learn: true, learnDay: 500, ...raise }, steps: [['low', '빠른', 'fast'], ['mid', '높은', 'standard']].map(([key, name, tier]) => ({ key, name, model: key, tier, external: false, maxCost: 0, on: true })) }, null)
  ladderMod.forgetOn(T); ladderMod.forgetModels(); agentTools.forget()
}
const app = express()
app.use(express.json())
const auth = (req, _res, next) => { req.user = req.get('x-user') === 'other' ? other : me; req.session = session; inT(next) }
app.use(raiseRoutes(auth, { room: (u, id) => turnThread(u.id, id), start: ({ user, session: s, threadId, row, raise }) => runTurn({ user, session: s, threadId, text: '', raise: { ...raise, row } }), takeMs: 1500 }))
app.use(learnedRoutes(auth, { isAdmin: async (u) => u.id === other.id }))
const server = http.createServer(app).listen(0, '127.0.0.1')
await new Promise((r) => server.once('listening', r))
const api = async (p, body, who = 'me') => { const r = await realFetch(`http://127.0.0.1:${server.address().port}${p}`, { method: body ? 'POST' : 'GET', headers: { 'Content-Type': 'application/json', 'x-user': who }, ...(body ? { body: JSON.stringify(body) } : {}) }); return { status: r.status, ...(await r.json().catch(() => ({}))) } }

const threads = []
async function room(kind = 'chat', title = '시험', owner = me) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title,conversation_id) values ($1,$2,$3,$4) returning id`, [owner.id, kind, title, `lw-${crypto.randomBytes(6).toString('hex')}`])
  threads.push(t.id)
  return t
}
const answers = (tid) => q(`select * from pro_messages where thread_id=$1 and role='agent' and kind in ('text','doc') order by created_at`, [tid])
const msg = async (id) => (await q('select * from pro_messages where id=$1', [id]))[0]
const runsOf = (skill) => q(`select * from pro_model_retry where tenant_id=$1 and job='way' and skill=$2 order by created_at`, [T, skill])
const wayOf = async (skill) => (await q('select * from pro_learned_ways where tenant_id=$1 and skill=$2', [T, skill]))[0]
async function begin(t, text = '받은 시트들을 하나로 모아 줘', who = me) {
  const n = streams.length
  const p = inT(() => runTurn({ user: who, session, threadId: t.id, text }))
  const h = await until(() => streams[n])
  assert.ok(h, 'the agent was called')
  return { p, h }
}
// a low answer that did not do it, then raised and done by the higher model → the raised answer, its end check read
async function raisedAnswer(t, { text, check = 'done', tools = [['read_file', { file_path: '/workspace/a.xlsx' }], ['write_file', { file_path: '/workspace/all.xlsx' }]] } = {}) {
  W.check = 'missed'
  const a = await begin(t, text)
  a.h.answer('자료를 찾지 못했어요.')
  const low = await a.p
  await until(async () => !(await msg(low.id)).content.plan?.checking)
  return raise(t, low, { check, tools })
}
async function raise(t, low, { check = 'done', tools = [['read_file', {}]] } = {}) {
  W.check = check
  const n = streams.length, had = (await answers(t.id)).length
  const r = await api(`/api/threads/${t.id}/raise`, { msgId: low.id })
  assert.equal(r.status, 202, JSON.stringify(r))
  const h = await until(() => streams[n])
  assert.equal(h.model, 'mid')
  for (const [tool, input] of tools) h.tool(tool, input)
  h.answer('시트를 하나로 모았어요.')
  await until(async () => (await answers(t.id)).length > had)
  const m = (await answers(t.id)).at(-1)
  await until(async () => !(await msg(m.id)).content.plan?.checking)
  await sleep(120)
  return { m: await msg(m.id), h, low, run: r.id }
}
const learnUrl = (id, x = '') => `/api/learned/answers/${id}${x}`
async function drafted(id) {
  const r = await api(learnUrl(id, '/draft'), {})
  assert.equal(r.status, 200, JSON.stringify(r))
  return until(async () => { const d = await api(learnUrl(id, '/draft')); return d.state !== 'making' ? d : null })
}
// a kept way, by the whole path
async function kept(name) {
  const t = await room()
  W.draft = () => ({ ...GOOD, name })
  const { m, run } = await raisedAnswer(t)
  const d = await drafted(m.id)
  assert.equal(d.state, 'ready', JSON.stringify(d))
  const s = await api(learnUrl(m.id, '/save'), d)
  assert.equal(s.status, 200, JSON.stringify(s))
  return { skill: s.skill, m, t, run }
}
// one job that used the way, ending as said
async function used(t, end, skill) {
  W.check = end
  const a = await begin(t, '다른 사람들이 준 표도 합쳐 줘')
  await a.h.readWay(skill)
  a.h.answer()
  const m = await a.p
  await until(async () => !(await msg(m.id)).content.plan?.checking)
  await sleep(120)
  return msg(m.id)
}

beforeEach(() => { W = W0() })
if (up) {
  await q('insert into tenants (id) values ($1) on conflict do nothing', [T])
  for (const u of [me, other]) await q('insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)', [u.id, u.email, u.name, T])
  await company()
}
after(async () => {
  for (const h of streams) h.end()
  await sleep(3000) // (what the last turns still do on their own needs the database)
  globalThis.fetch = realFetch
  server.close()
  if (up) {
    if (threads.length) await q('delete from pro_threads where id = any($1)', [threads])
    for (const t of ['pro_model_retry', 'pro_model_retry_settings', 'pro_model_consents', 'pro_learned_ways', 'pro_learned_drafts', 'pro_learned_cases', 'pro_learned_reads', 'pro_learned_links', 'pro_learned_days', 'pro_skill_visibility', 'pro_billing_usage', 'pro_folders', 'tenant_skills', 'users']) await q(`delete from ${t} where tenant_id=$1`, [T]).catch((e) => console.log('cleanup', t, e.message))
    await q('delete from tenants where id=$1', [T]).catch(() => {})
  }
  await fsp.rm(ROOT, { recursive: true, force: true })
  await pool.end()
  // (a turn's later work — a digest 20 s on — finds no database any more: it waits, and does not fail the file)
  pool.query = pool.connect = () => new Promise(() => {})
  await (await import('../lib/ontology/store.js')).closeOntology().catch(() => {})
})

it('LW-01 · 03 해낸 뒤 한 번 묻고, 아니요면 아무것도 저장하지 않는다. 올리지 않은 답 · 못 한 답 · 도구를 쓰지 않은 답에는 묻지 않는다', async () => {
  const t = await room()
  const { m, low, run } = await raisedAnswer(t)
  assert.equal((await msg(low.id)).content.learn, undefined)
  assert.deepEqual([m.content.learn.state, m.content.learn.kind, m.content.learn.tools, m.content.raise.run], ['offer', 'new', ['read_file', 'write_file'], run])
  assert.equal((await api(learnUrl(m.id), { answer: 'no' }, 'other')).status, 404)
  assert.equal((await api(learnUrl(m.id), { answer: 'no' })).state, 'declined')
  assert.equal((await api(learnUrl(m.id, '/draft'), {})).code, 'decided')
  assert.equal((await q('select 1 from pro_learned_drafts where msg_id=$1', [m.id])).length, 0)
  assert.equal((await raisedAnswer(await room(), { check: 'missed' })).m.content.learn, undefined)
  assert.equal((await raisedAnswer(await room(), { tools: [] })).m.content.learn, undefined)
  await company({ learn: false })
  assert.equal((await raisedAnswer(await room())).m.content.learn, undefined)
  await company()
})

it('LW-02 확인하지 못한 답은 먼저 잘 됐는지 묻는다', async () => {
  const a = (await raisedAnswer(await room(), { check: 'none' })).m
  assert.equal(a.content.learn.state, 'ask')
  assert.equal((await api(learnUrl(a.id, '/draft'), {})).status, 409)
  assert.equal((await api(learnUrl(a.id), { answer: 'good' })).state, 'offer')
  const b = (await raisedAnswer(await room(), { check: 'none' })).m
  assert.equal((await api(learnUrl(b.id), { answer: 'no' })).state, 'declined')
  assert.equal((await api(learnUrl(b.id), { answer: 'good' })).state, 'declined')
})

it('LW-04 · 13 초안에 이름 · 금액 · 파일 · 비밀값이 남으면 저장하지 못한다. 고치면 저장된다. 거르기가 답하지 못해도 저장하지 않는다', async () => {
  const t = await room('project', '가온상사 정산')
  await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','file',$2)`, [t.id, { name: '12월매출정리본.xlsx' }])
  const key = `sk-${'proj'}-${'A1b2'.repeat(10)}`
  W.draft = () => ({ ...GOOD, name: '거래처 정산', steps: ['정하윤 님의 12월매출정리본.xlsx 를 연다', '가온상사 정산 방의 1,250,000원을 뺀다', `키 ${key} 로 부른다`, '새벽별물산 표를 붙인다'] })
  W.left = (text) => (text.includes('새벽별물산') ? [{ text: '새벽별물산', why: 'customer' }] : [])
  const { m } = await raisedAnswer(t, { text: '새벽별물산 표를 모아 줘' })
  const d = await drafted(m.id)
  assert.equal(d.state, 'blocked')
  assert.equal(W.drafts.length, 2, 'drafted once more')
  assert.match(W.prompts[1].sys, /새벽별물산/)
  for (const x of ['정하윤', '12월매출정리본', '가온상사 정산', '1,250,000', key, '새벽별물산']) assert.ok(d.marks.some((k) => k.text.includes(x)), x)
  const no = await api(learnUrl(m.id, '/save'), d)
  assert.deepEqual([no.status, no.code], [409, 'marks'])
  assert.equal(await SKvis('거래처-정산'), null)
  const clean = { ...d, body: '## 순서\n\n1. 거래처 표의 열을 맞춘다\n2. 행을 이어 붙인다' }
  W.judge = false
  assert.equal((await api(learnUrl(m.id, '/save'), clean)).code, 'unchecked')
  assert.equal(await SKvis('거래처-정산'), null)
  W.judge = true
  const [a, b] = await Promise.all([api(learnUrl(m.id, '/save'), clean), api(learnUrl(m.id, '/save'), clean)])
  assert.ok([a, b].some((x) => x.status === 200), JSON.stringify([a, b]))
  assert.equal((await q(`select 1 from pro_folders where tenant_id=$1 and kind='skill' and settings->>'skill_name'='거래처-정산'`, [T])).length, 1)
  const [row] = await q('select * from pro_learned_drafts where msg_id=$1', [m.id])
  assert.deepEqual([row.state, row.body, row.marks], ['saved', null, []])
  // 초안을 만들지 못하면 다시 해 볼 수 있다
  const f = (await raisedAnswer(await room())).m
  W.draft = () => ({ name: '빈' })
  assert.equal((await drafted(f.id)).state, 'failed')
  W.draft = () => GOOD
  assert.equal((await drafted(f.id)).state, 'ready')
})
const SKvis = (name) => inT(() => SK.visibility(name))

it('LW-14 같은 이름이면 덮어쓰지 않고 다른 이름을 적게 한다', async () => {
  const a = await kept('겹치는 이름')
  const m = (await raisedAnswer(await room())).m
  W.draft = () => ({ ...GOOD, name: '겹치는 이름' })
  W.situation = '다른 부탁'; W.pick = (l, names) => (l.includes('다른 부탁') ? names.find((x) => x[2].endsWith('-2'))?.[1] || null : names.find((x) => l.includes(`${x[2]} 일`))?.[1] || null)
  const d = { ...await drafted(m.id) }
  assert.equal(d.name, '겹치는-이름-2')
  d.name = '겹치는 이름'
  const r = await api(learnUrl(m.id, '/save'), d)
  assert.deepEqual([r.status, r.code], [409, 'taken'])
  assert.equal((await api(learnUrl(m.id, '/draft'))).state, 'ready')
  assert.equal((await api(learnUrl(m.id, '/save'), { ...d, name: '다른 이름' })).skill, '다른-이름')
  assert.equal((await wayOf(a.skill)).version, 1)
})
it('LW-27 배운 방식은 요청 글의 말로 찾아 넘기지 않는다. 이름으로 부를 때만 찾는다', async () => {
  const { skill } = await kept('말로 부른 방식')
  assert.equal(await inT(() => SK.privateSkillFor(me, `${skill} 스킬로 합쳐 줘`)), null)
  assert.equal((await inT(() => SK.privateSkillFor(me, `/${skill} 합쳐 줘`))).name, skill)
})

it('LW-05 · 06 · 08 · DA-UT-03 다음 일에 시작 등급이 읽고 한다. 읽은 실행만 세고, 다른 사람에게는 가지 않는다', async () => {
  const { skill } = await kept('표 합치기')
  const t = await room()
  W.check = 'done'
  const a = await begin(t, '사람마다 준 표를 합쳐 줘')
  assert.equal(a.h.model, 'low')
  assert.ok(a.h.message.includes(`'${skill}'`))
  assert.match(await a.h.readWay(skill), /각 시트의 열 이름을 먼저 맞춘다/)
  a.h.answer()
  const m = await a.p
  const run = m.content.way.run
  assert.equal(m.content.way.skill, skill)
  assert.ok(a.h.tags.includes(`run:${run}`))
  assert.ok(!a.h.tags.some((x) => x.includes(skill)))
  const w = await until(async () => (await runsOf(skill)).find((r) => r.state === 'watching'))
  assert.deepEqual([w.run_id, w.version, w.target], [run, 1, m.id])
  assert.ok(!JSON.stringify(w).includes('합쳐'))
  // 읽지 않은 실행 · 읽지 못한 실행은 쓴 것이 아니다
  const b = await begin(t, '이 표를 요약해 줘')
  b.h.answer('요약이에요.')
  assert.equal((await b.p).content.way, undefined)
  const c = await begin(t, '또 합쳐 줘')
  c.h.tool('folder_read', { folder: /folder "([^"]+)"/.exec(c.h.message)[1], path: 'SKILL.md' }, '저장소가 답하지 않아요')
  c.h.answer()
  assert.equal((await c.p).content.way, undefined)
  assert.equal((await runsOf(skill)).length, 1)
  // 다른 사람
  const o = await begin(await room('chat', '시험', other), '표를 합쳐 줘', other)
  assert.ok(!o.h.message.includes(skill))
  assert.ok(!o.h.tags.some((x) => x.startsWith('run:')))
  const slug = (await q(`select slug from pro_folders where tenant_id=$1 and settings->>'skill_name'=$2`, [T, skill]))[0].slug
  assert.ok(!String((await inT(() => callTool(other, 'folder_read', { folder: slug, path: 'SKILL.md' })).catch((e) => ({ content: [{ text: e.message }] }))).content[0].text).includes('열 이름'))
  assert.equal((await api(`/api/learned/ways/${encodeURIComponent(skill)}`, null, 'other')).status, 404)
  o.h.answer(); await o.p
})

it('LW-09 · 10 · 15 앞뒤의 횟수와 비용을 본다. 관리자는 합계만 본다', async () => {
  const { skill, run } = await kept('앞뒤 보기')
  await q(`insert into pro_billing_usage(request_id,tenant_id,run_id,cost_usd,at) values ($1,$2,$3,0.10,now()),($4,$2,$3,0.05,now())`, [`a-${stamp}`, T, run, `b-${stamp}`])
  const put = async (state, usd) => { const id = crypto.randomUUID(); await q(`insert into pro_model_retry(tenant_id,user_id,run_id,job,state,skill,version) values ($1,$2,$3,'way',$4,$5,1)`, [T, me.id, id, state, skill]); if (usd) await q(`insert into pro_billing_usage(request_id,tenant_id,run_id,cost_usd,at) values ($1,$2,$3,$4,now())`, [id, T, id, usd]) }
  for (const [s, usd] of [['did', 0.02], ['did', 0.04], ['did'], ['did'], ['did'], ['did'], ['missed'], ['unknown']]) await put(s, usd)
  const w = (await api('/api/learned/ways')).ways.find((x) => x.skill === skill)
  assert.deepEqual([w.did, w.missed, w.unknown, w.used], [6, 1, 1, 8])
  assert.ok(Math.abs(w.before - 0.15) < 1e-9 && Math.abs(w.after - 0.03) < 1e-9)
  assert.equal((await api('/api/admin/learned')).status, 403)
  const all = await api('/api/admin/learned', null, 'other')
  assert.ok(all.did >= 6 && all.ways >= 1)
  assert.ok(!JSON.stringify(all).includes(skill) && !JSON.stringify(all).includes(me.id))
})

it('LW-11 · 16 답을 올리면 못 함이다. 두 번에 묻고 세 번에 쉬며, 부르면 쉬는 것도 쓴다', async () => {
  const { skill } = await kept('쉬는 방식')
  const t = await room()
  let m = await used(t, 'missed', skill)
  assert.equal(m.content.wayNotice, undefined)
  // 다 했다고 했지만 사람이 올렸다 → 못 함, 새 답 아래에서 묻는다
  m = await used(t, 'done', skill)
  assert.equal((await runsOf(skill)).at(-1).state, 'watching')
  const up2 = await raise(t, m)
  assert.equal((await runsOf(skill)).at(-1).state, 'missed')
  assert.deepEqual(up2.m.content.wayNotice, { skill, kind: 'twice' })
  assert.deepEqual([up2.m.content.learn.kind, up2.m.content.learn.skill], ['again', skill])
  assert.ok(!up2.h.message.includes('[배운 방식]'))
  // 확인하지 못한 것은 넣지도 끊지도 않는다
  assert.equal((await used(t, 'none', skill)).content.wayNotice, undefined)
  m = await used(t, 'missed', skill)
  assert.deepEqual(m.content.wayNotice, { skill, kind: 'paused' })
  assert.equal((await wayOf(skill)).paused, true)
  const n = await begin(t, '표를 합쳐 줘')
  assert.ok(!n.h.message.includes(`'${skill}'`))
  n.h.answer(); await n.p
  const c = await begin(t, `/${skill} 이 표들로 해 줘`)
  assert.match(c.h.message, new RegExp(`'${skill}'`))
  c.h.answer(); await c.p
  // 말로만 부르면(「○○ 스킬로」) 쉬는 방식은 가지 않는다
  const s = await begin(t, `${skill} 스킬로 해 줘`)
  assert.ok(!s.h.message.includes('path "SKILL.md"') || !s.h.message.includes(`'${skill}': `))
  s.h.answer(); await s.p
  const back = await api(`/api/learned/ways/${encodeURIComponent(skill)}`, { do: 'resume' })
  assert.deepEqual([back.paused, back.failures], [false, 0])
  assert.equal((await used(t, 'missed', skill)).content.wayNotice, undefined)
  assert.equal((await wayOf(skill)).paused, false)
})

it('LW-12 · 17 다시 배우면 새 판의 횟수는 0부터이고, 이전 판으로 돌아갈 수 있다. 거두면 가지 않고 되살릴 수 있다', async () => {
  const { skill } = await kept('판이 둘')
  const t = await room()
  const m = await used(t, 'missed', skill)
  const r = await raise(t, m)
  W.situation = `${skill} 일을 하는데 열 이름이 다르다`
  W.draft = () => ({ ...GOOD, name: '무시', steps: ['열 이름의 짝을 표로 만든다', '짝대로 행을 붙인다'] })
  const d = await drafted(r.m.id)
  assert.deepEqual([d.kind, d.name], ['again', skill])
  assert.match(W.drafts.at(-1), /각 시트의 열 이름을 먼저 맞춘다/)
  assert.equal((await api(learnUrl(r.m.id, '/save'), d)).status, 200)
  let w = (await api('/api/learned/ways')).ways.find((x) => x.skill === skill)
  assert.deepEqual([w.version, w.used, w.versions.length, w.versions[0].missed], [2, 0, 2, 1])
  const url = `/api/learned/ways/${encodeURIComponent(skill)}`
  assert.match((await api(url)).body, /짝을 표로/)
  assert.match((await api(`${url}?v=1`)).body, /열 이름을 먼저 맞춘다/)
  w = await api(url, { do: 'version', v: 1 })
  assert.deepEqual([w.version, w.missed], [1, 1])
  assert.match((await api(url)).body, /열 이름을 먼저 맞춘다/)
  await api(url, { do: 'remove' })
  assert.ok(!(await inT(() => LW.turnNote(me))).text.includes(skill))
  const c = await begin(t, `/${skill} 이 표도 합쳐 줘`)
  assert.ok(c.h.message.includes('거둔 방식이에요') && !c.h.message.includes(`'${skill}':`) && !c.h.message.includes(`'${skill}' 로 처리`))
  c.h.answer(); await c.p
  // (새 판을 적은 뒤 서버가 멈췄다가 다시 저장해도 판이 하나 더 생기지 않고, 그사이 사람이 돌아간 판도 그대로다)
  await q(`update pro_learned_drafts set state='saving', body=$3, description=$4, updated_at=now() - interval '5 minutes' where tenant_id=$1 and msg_id=$2`, [T, r.m.id, d.body, d.description])
  assert.equal((await api(learnUrl(r.m.id, '/save'), d)).status, 200)
  const again = await wayOf(skill)
  assert.deepEqual([again.version, again.versions.map((x) => x.v)], [1, [1, 2]])
  await api(url, { do: 'version', v: 1 })
  await api(url, { do: 'restore' })
  assert.ok((await inT(() => LW.turnNote(me))).text.includes(skill))
})

it('LW-18 하루가 지나야 해냄이고, 세 번 해내면 본인 채팅에서 공유를 한 번 묻는다. 말로 한 번 썼다고 묻지 않는다', async () => {
  const { skill } = await kept('공유 묻기')
  const main = (await q(`select id from pro_threads where user_id=$1 and kind='chat' order by created_at limit 1`, [me.id]))[0].id
  const asks = () => q(`select 1 from pro_messages where thread_id=$1 and kind='skill_share' and content->>'skill'=$2`, [main, skill])
  const t = await room()
  for (let i = 0; i < 3; i++) await used(t, 'done', skill)
  await inT(() => LW.sweep())
  assert.ok((await runsOf(skill)).every((r) => r.state === 'watching'))
  assert.equal((await asks()).length, 0)
  await q(`update pro_model_retry set created_at = now() - interval '25 hours' where tenant_id=$1 and skill=$2`, [T, skill])
  // (보관 기한이 더 짧아도 지켜보는 중인 것은 지우지 않는다)
  const { sweepExpired } = await import('../lib/modelRetrySettings.js')
  await q('update pro_model_retry_settings set retention_days=1 where tenant_id=$1', [T])
  await sweepExpired(q)
  await q('update pro_model_retry_settings set retention_days=90 where tenant_id=$1', [T])
  assert.equal((await runsOf(skill)).length, 3)
  await Promise.all([inT(() => LW.sweep()), inT(() => LW.sweep())])
  assert.ok((await runsOf(skill)).every((r) => r.state === 'did'))
  assert.equal((await asks()).length, 1)
  // 하루가 지난 답을 올려도 해냄은 그대로다
  assert.equal(await inT(async () => LW.raisedFrom({ skill, run: (await runsOf(skill))[0].run_id })), null)
  assert.equal((await runsOf(skill))[0].state, 'did')
})

it('LW-19 회사 스킬로 한 일은 그 스킬의 내 fork 에 고칠 점을 담는다', async () => {
  const name = `회사-정산-${stamp}`
  const dir = path.join(ROOT, 'co'); await fsp.mkdir(dir, { recursive: true })
  await fsp.writeFile(path.join(dir, 'SKILL.md'), `---\nname: ${name}\ndescription: 정산\n---\n\n1. 표를 연다\n`)
  await q(`insert into pro_skill_visibility (tenant_id, skill_name, visibility, author_id) values ($1,$2,'tenant',$3)`, [T, name, other.id])
  const f = await inT(() => SK.ensureSkillFolder(name, { fromDir: dir, author: other, cards: false }))
  const t = await room()
  const { m } = await raisedAnswer(t, { tools: [['read_file', { file_path: `/skills/${T}/local/${name}/SKILL.md` }], ['write_file', {}]] })
  assert.deepEqual([m.content.learn.kind, m.content.learn.skill], ['fork', name])
  const d = await drafted(m.id)
  assert.equal(d.state, 'ready', JSON.stringify(d))
  const r = await api(learnUrl(m.id, '/save'), d)
  assert.equal(r.status, 200, JSON.stringify(r))
  const [v] = await q(`select * from pro_folder_variations where folder_id=$1 and holder_id=$2`, [f.id, me.id])
  assert.match((await G.show(f.repo_path, v.branch, 'SKILL.md')).toString(), /1\. 표를 연다[\s\S]*높은 모델이 해낸 방식[\s\S]*열 이름을 먼저/)
  assert.ok(!(await G.show(f.repo_path, 'main', 'SKILL.md')).toString().includes('높은 모델'))
  assert.equal(await wayOf(name), undefined)
  // LW-65 같은 스킬의 초안 둘: 하나를 저장해 fork가 바뀌면, 나중 것은 바뀐 글로 다시 확인한 뒤에만 더한다
  const tools = [['read_file', { file_path: `/skills/${T}/local/${name}/SKILL.md` }], ['write_file', {}]]
  const two = []
  for (const k of ['가', '나']) { const x = await raisedAnswer(await room(), { tools }); W.draft = () => ({ ...GOOD, name: '무시', steps: [`갈래 ${k}를 본다`, '붙인다'] }); W.situation = `${name} 갈래 ${k}`; two.push({ m: x.m, d: await drafted(x.m.id) }) }
  assert.deepEqual(two.map((x) => [x.d.state, x.d.kind]), [['ready', 'fork'], ['ready', 'fork']])
  assert.equal((await api(learnUrl(two[0].m.id, '/save'), two[0].d)).status, 200)
  W = W0(); W.calls = []; W.mark = () => false
  const text = async () => (await G.show(f.repo_path, v.branch, 'SKILL.md')).toString(), was = await text()
  const bad = await api(learnUrl(two[1].m.id, '/save'), two[1].d)
  assert.ok(W.calls.some((c) => c.key === 'try' && c.user.includes('갈래 가를')), '먼저 더한 글로 확인한다')
  assert.deepEqual([bad.status, bad.code, await text()], [409, 'broken', was], JSON.stringify(bad))
  W = W0()
  assert.equal((await api(learnUrl(two[1].m.id, '/save'), two[1].d)).status, 200)
  assert.match(await text(), /갈래 가를[\s\S]*갈래 나를/)
  // 확인한 뒤 쓰기 직전에 바뀐 fork에는 더하지 않는다
  await assert.rejects(inT(async () => (await import('../lib/folders/skillForks.js')).addSection(f, me, '## 다른 글', { expect: '옛 글' })), (e) => e.code === 'changed')
})

it('LW-20 일하는 중에 올리면 배운 방식은 못 함이고, 낮은 모델이 쓴 도구도 재료가 된다', async () => {
  const { skill } = await kept('도중 올리기')
  const t = await room()
  const a = await begin(t, '표를 합쳐 줘')
  await a.h.readWay(skill)
  a.h.tool('read_file', { file_path: '/workspace/x.xlsx' })
  const view = await until(() => TP.snapshot(me.id, t.id).find((v) => v.raise?.state === 'ready'))
  await until(async () => (await runsOf(skill)).length)
  const n = streams.length
  assert.equal((await api(`/api/threads/${t.id}/raise`, { turnId: view.turnId, from: 'low' })).status, 202)
  const h = await until(() => streams[n])
  assert.equal((await runsOf(skill))[0].state, 'missed')
  W.check = 'done'
  h.tool('write_file', {}); h.answer()
  const m = await a.p
  const fin = await until(async () => { const x = await msg(m.id); return x.content.learn ? x : null })
  assert.deepEqual([fin.content.learn.kind, fin.content.learn.below], ['again', ['folder_read', 'read_file']])
  assert.equal(fin.content.way, undefined)
})
it('LW-35 이름으로 부른 방식도 일하는 중에 올리면 높은 모델에 가지 않는다. 내 fork가 있어도 같다', async () => {
  const SF = await import('../lib/folders/skillForks.js')
  const { skill } = await kept('부르고 올리기'), { slug } = await inT(() => SK.skillFolder(skill))
  for (const fork of [false, true]) {
    if (fork) await inT(async () => SF.addSection(await SK.skillFolder(skill), me, '## 더한 줄\n\n합계를 다시 본다'))
    const t = await room(), a = await begin(t, `/${skill} 표를 합쳐 줘`)
    assert.ok(a.h.message.includes(`'${skill}' 로 처리`) && a.h.message.includes(`folder "${slug}", line "my-fork"`) === fork)
    const view = await until(() => TP.snapshot(me.id, t.id).find((v) => v.raise?.state === 'ready')), n = streams.length
    assert.equal((await api(`/api/threads/${t.id}/raise`, { turnId: view.turnId, from: 'low' })).status, 202)
    const h = await until(() => streams[n])
    assert.ok(h.model === 'mid' && h.message.includes('표를 합쳐 줘') && !h.message.includes(skill) && !h.message.includes('[배운 방식]'))
    W.check = 'done'; h.answer(); await a.p
  }
  // (모델 오류로 한 번 더 보낸 뒤에 올려도 같다)
  for (const ask of ['표를 합쳐 줘', `/${skill} 표를 합쳐 줘`]) {
    const t = await room(), a = await begin(t, ask), k = streams.length
    a.h.fail('Error code: 500 - InternalServerError')
    const again = await until(() => streams[k])
    assert.ok(again.model === 'low' && again.message.split('[배운 방식]').length === 2)
    const view = await until(() => TP.snapshot(me.id, t.id).find((v) => v.raise?.state === 'ready')), n = streams.length
    assert.equal((await api(`/api/threads/${t.id}/raise`, { turnId: view.turnId, from: 'low' })).status, 202)
    const h = await until(() => streams[n])
    assert.ok(h.model === 'mid' && h.message.includes('표를 합쳐 줘') && !h.message.includes(skill) && !h.message.includes('[배운 방식]'))
    W.check = 'done'; h.answer(); await a.p
  }
})

it('LW-21 회사가 배우기를 켜지 않았으면 묻지도, 배운 방식을 전달하지도 않는다. 올리기는 그대로 된다', async () => {
  const { skill } = await kept('꺼진 회사의 방식')
  try {
    await company({ learn: false })
    const t = await room(), { m, h } = await raisedAnswer(t)
    assert.equal(h.model, 'mid')
    assert.equal(m.content.learn, undefined)
    const a = await begin(t, `/${skill} 이 표도 합쳐 줘`)
    assert.ok(!a.h.message.includes('[배운 방식]') && !a.h.message.includes(`'${skill}' 로 처리`))
    assert.ok(a.h.message.includes('켜지 않았어요'))
    a.h.answer(); await a.p
    assert.equal((await runsOf(skill)).length, 0)
    // LW-66 끄기 전에 나온 물음과 초안: 모델을 부르지 않고 까닭을 보인다
    await company()
    W = W0(); W.draft = () => ({ ...GOOD, name: '끈 뒤 저장' })
    const asked = (await raisedAnswer(await room())).m, made = (await raisedAnswer(await room())).m, d = await drafted(made.id)
    await company({ learn: false })
    W.calls = []
    const no = [await api(learnUrl(asked.id, '/draft'), {}), await api(learnUrl(made.id, '/save'), d)]
    assert.deepEqual(no.map((x) => [x.status, x.code]), [[409, 'learn_off'], [409, 'learn_off']])
    assert.equal(W.calls.length, 0)
    assert.equal((await api(learnUrl(made.id, '/draft'))).state, 'ready', JSON.stringify([d, (await msg(made.id)).content.learn]))
    const l = await api('/api/learned/ways')
    assert.equal(l.on, false)
    assert.ok(l.ways.some((w) => w.skill === skill))
  } finally { await company() }
})
it('LW-22 두 번 이어 못 한 뒤 고른 것은 그 답에 남는다. 남의 답에는 남길 수 없다. 버린 초안은 지워진다', async () => {
  const { skill } = await kept('두 번 못 한 방식'), t = await room(), url = `/api/learned/ways/${encodeURIComponent(skill)}`
  await used(t, 'missed', skill)
  const m = await used(t, 'missed', skill)
  assert.deepEqual(m.content.wayNotice, { skill, kind: 'twice' })
  assert.equal((await api(url, { do: 'rest', msgId: m.id }, 'other')).status, 404)
  assert.equal((await msg(m.id)).content.wayNotice.done, undefined)
  await api(url, { do: 'keep', msgId: m.id })
  assert.equal((await msg(m.id)).content.wayNotice.done, 'keep')
  assert.equal((await wayOf(skill)).paused, false)
  const x = await raisedAnswer(await room())
  W.draft = () => ({ ...GOOD, name: '버릴 초안' })
  await drafted(x.m.id)
  assert.equal((await q('select 1 from pro_learned_cases where tenant_id=$1 and msg_id=$2', [T, x.m.id])).length, 1)
  assert.equal((await api(learnUrl(x.m.id), { answer: 'no' })).state, 'declined')
  assert.equal((await q('select 1 from pro_learned_drafts where tenant_id=$1 and msg_id=$2', [T, x.m.id])).length, 0)
  assert.equal((await q('select 1 from pro_learned_cases where tenant_id=$1 and msg_id=$2', [T, x.m.id])).length, 0)
})

it('LW-23 쓰는 방식이 상한만큼이면 모두 안내에 있고, 더 배우거나 다시 켜서 넘길 수 없다', async () => {
  const day = (n) => new Date(Date.now() - n * 864e5)
  const fresh = await kept('막 배운 방식')
  const mine = (await q('select skill from pro_learned_ways where tenant_id=$1 and user_id=$2 and removed_at is null and not paused and skill<>$3', [T, me.id, fresh.skill])).map((r) => r.skill)
  await q('update pro_learned_ways set paused=true where tenant_id=$1 and skill = any($2)', [T, mine])
  const old = []
  try {
    for (let i = 0; i < 9; i++) {
      const name = `전에 쓴 방식 ${i}`, dir = await fsp.mkdtemp(path.join(ROOT, 'w-'))
      await fsp.writeFile(path.join(dir, 'SKILL.md'), `---\nname: ${name.replace(/ /g, '-')}\ndescription: 전에 쓴 것 ${i}\n---\n\n1. 한다\n`)
      await inT(() => SK.saveDraftPrivate(me, dir, name.replace(/ /g, '-'), { cards: false }))
      await q('insert into pro_learned_ways (tenant_id, skill, user_id, created_at, last_used_at) values ($1,$2,$3,$4,$5)', [T, name.replace(/ /g, '-'), me.id, day(30), day(i + 1)])
      old.push(name.replace(/ /g, '-'))
    }
    const { ways } = await inT(() => LW.turnNote(me))
    assert.equal(ways.length, 10)
    assert.equal(ways[0].skill, fresh.skill)
    assert.ok(old.every((x) => ways.some((w) => w.skill === x)))
    ST.LIMITS.live = 10
    const m = (await raisedAnswer(await room())).m
    W.draft = () => ({ ...GOOD, name: '열한 번째' })
    W.decide = (user) => { assert.ok(!W.calls.at(-1).sys.includes('new —')); return { do: 'none', to: [], alike: [], why: '' } }
    assert.equal((await drafted(m.id)).state, 'skip')
    assert.deepEqual([(await msg(m.id)).content.learn.state, (await msg(m.id)).content.learn.why], ['noted', 'full'])
    const back = await api(`/api/learned/ways/${encodeURIComponent(mine[0])}`, { do: 'resume' })
    assert.deepEqual([back.status, back.code], [409, 'full'])
    // LW-64 이전 버전으로 돌아가도 쉬는 방식은 쉰 채이고, 마지막 한 자리에 둘이 동시에 와도 하나만 든다
    const v = await api(`/api/learned/ways/${encodeURIComponent(mine[0])}`, { do: 'version', v: 1 })
    assert.deepEqual([v.version, v.paused], [1, true], JSON.stringify(v))
    ST.LIMITS.live = 11
    const two = await Promise.all(mine.slice(0, 4).map((x) => api(`/api/learned/ways/${encodeURIComponent(x)}`, { do: 'resume' })))
    assert.equal(two.filter((x) => x.paused === false).length, 1)
    assert.equal(two.filter((x) => x.code === 'full').length, 3)
  } finally {
    ST.LIMITS.live = 500
    await q('update pro_learned_ways set removed_at=now() where tenant_id=$1 and skill = any($2)', [T, old])
    await q('update pro_learned_ways set paused=false where tenant_id=$1 and skill = any($2)', [T, mine])
  }
})
it('LW-24 프로젝트의 다른 구성원은 답만 보고, 물음 · 도구 이름 · 배운 방식의 이름은 응답에도 실시간 알림에도 없다', async () => {
  const { skill } = await kept('나만 아는 방식'), t = await room('project', '함께 보는 방')
  await q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [t.id, other.id, me.id, T])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2), ($1,$3,$2) on conflict do nothing', [T, me.id, other.id])
  const seen = { me: [], other: [] }, off = [[me, seen.me], [other, seen.other]].map(([u, to]) => subscribe(u.id, { write: (s) => { to.push(String(s)); return true } }))
  try {
    const u = await used(t, 'done', skill)
    const { m } = await raisedAnswer(t)
    assert.ok(u.content.way && m.content.learn)
    const bits = (rows) => rows.flatMap((r) => ['learn', 'learned', 'way', 'wayNotice'].filter((k) => k in (r.content || {})))
    const theirs = await inT(() => roomRows(t.id, other.id)), mine = await inT(() => roomRows(t.id, me.id))
    assert.deepEqual(bits(theirs), [])
    assert.deepEqual(bits(mine).sort(), ['learn', 'way'])
    assert.ok(theirs.some((r) => r.id === m.id && r.content.text === m.content.text))
    assert.ok(seen.me.join('').includes('"learn":{'), 'the owner hears of it')
    assert.ok(seen.other.join('').includes(m.id), 'the member hears of the answer')
    assert.ok(!/"(learn|learned|way|wayNotice)":/.test(seen.other.join('')))
    assert.equal((await api(learnUrl(m.id, '/draft'), {}, 'other')).status, 404)
  } finally { for (const f of off) f(); await q('delete from pro_team_members where tenant_id=$1', [T]) }
})
it('LW-25 폴더에 쓰지 못하면 저장됐다고 하지 않고 초안이 남는다. 다시 저장하면 파일까지 저장된다', async () => {
  const { m } = await raisedAnswer(await room())
  W.draft = () => ({ ...GOOD, name: '쓰지 못한 방식' })
  const d = await drafted(m.id), had = config.foldersRoot
  await fsp.writeFile(path.join(ROOT, 'not-a-folder'), 'x')
  config.foldersRoot = path.join(ROOT, 'not-a-folder')
  const no = await api(learnUrl(m.id, '/save'), d)
  config.foldersRoot = had
  assert.deepEqual([no.status, no.code], [500, 'failed'])
  const left = await api(learnUrl(m.id, '/draft'))
  assert.deepEqual([left.state, left.body], ['ready', d.body])
  assert.equal((await msg(m.id)).content.learned, undefined)
  // (a server that went away between the two writes: the visibility row and the way are there, the folder is not)
  await q(`insert into pro_skill_visibility (tenant_id, skill_name, visibility, author_id) values ($1,$2,'private',$3) on conflict do nothing`, [T, '쓰지-못한-방식', me.id])
  await q('insert into pro_learned_ways (tenant_id, skill, user_id, msg_id) values ($1,$2,$3,$4) on conflict do nothing', [T, '쓰지-못한-방식', me.id, m.id])
  const ok = await api(learnUrl(m.id, '/save'), d)
  assert.equal(ok.status, 200, JSON.stringify(ok))
  const f = await inT(() => SK.skillFolder(ok.skill))
  assert.match((await G.show(f.repo_path, f.default_branch, 'SKILL.md')).toString('utf8'), /열 이름을 먼저 맞춘다/)
  assert.equal((await wayOf(ok.skill)).versions.length, 1)
  assert.ok((await inT(() => LW.turnNote(me, { called: ok.skill }))).ways.some((w) => w.skill === ok.skill))
})
it('LW-26 한 답에서 초안과 저장은 스무 번까지이고, 다른 회사에서는 그 답을 배울 수 없다', async () => {
  const { m } = await raisedAnswer(await room())
  const d = await drafted(m.id)
  await assert.rejects(tenantStore.run({ tenant: `${T}-x` }, () => LW.save(me, m.id, d)), { status: 404 })
  await assert.rejects(tenantStore.run({ tenant: `${T}-x` }, () => LW.makeDraft(me, m.id)), { status: 404 })
  assert.equal((await q('select tries from pro_learned_drafts where tenant_id=$1 and msg_id=$2', [T, m.id]))[0].tries, 1)
  await q('update pro_learned_drafts set tries=20 where tenant_id=$1 and msg_id=$2', [T, m.id])
  const n = W.prompts.length, r = await api(learnUrl(m.id, '/save'), d)
  assert.deepEqual([r.status, r.code], [429, 'tries'])
  assert.equal(W.prompts.length, n)
  assert.equal((await api(learnUrl(m.id, '/draft'))).body, d.body)
})
it('LW-28 저장하다 서버가 멈추면 고친 초안이 다시 열리고, 다시 저장해도 이 답의 방식은 하나다', async () => {
  const { m } = await raisedAnswer(await room())
  W.draft = () => ({ ...GOOD, name: '멈춘 저장' })
  const d = await drafted(m.id), mine = { ...d, body: `${d.body}\n\n내가 고친 줄` }
  assert.equal((await api(learnUrl(m.id, '/save'), mine)).status, 200)
  // (the server went away after the folder was made, before the draft was put down as saved)
  await q(`update pro_learned_drafts set state='saving', body=$3, description=$4, skill=null, updated_at=now() - interval '5 minutes' where tenant_id=$1 and msg_id=$2`, [T, m.id, mine.body, d.description])
  const back = await api(learnUrl(m.id, '/draft'))
  assert.deepEqual([back.state, back.body], ['ready', mine.body])
  // (멈췄는지는 데이터베이스의 시계로만 본다: 서버의 시계가 10분 빨라도 방금 시작한 저장은 저장하는 중이다)
  const real = Date.now
  await q(`update pro_learned_drafts set updated_at=now() where tenant_id=$1 and msg_id=$2`, [T, m.id])
  Date.now = () => real() + 600_000
  try { assert.equal((await inT(() => LW.draftOf(me, m.id))).state, 'saving') } finally { Date.now = real }
  await q(`update pro_learned_drafts set updated_at=now() - interval '5 minutes' where tenant_id=$1 and msg_id=$2`, [T, m.id])
  assert.equal((await api(learnUrl(m.id, '/draft'), {})).status, 409)
  await q(`update pro_messages set content = jsonb_set(content, '{learn,state}', '"draft"') where id=$1`, [m.id])
  await api(learnUrl(m.id, '/draft'), {})
  assert.equal((await api(learnUrl(m.id, '/draft'))).body, mine.body)
  assert.equal((await api(learnUrl(m.id, '/save'), { ...mine, name: '다른 이름으로' })).skill, '멈춘-저장')
  assert.equal((await q('select 1 from pro_learned_ways where tenant_id=$1 and msg_id=$2', [T, m.id])).length, 1)
})
it('LW-29 · 30 담당자 컴퓨터에는 쓰는 방식만 보내고, 예약 작업이 거둔 방식을 부르면 까닭만 전달한다', async () => {
  const { skillNames } = await import('../lib/localAgents/steps.js')
  const a = (await kept('내 PC에서 쓰는 방식')).skill, b = (await kept('내 PC에서 쉬는 방식')).skill, url = `/api/learned/ways/${encodeURIComponent(b)}`
  await api(url, { do: 'rest' })
  const sent = async (act = {}) => { const { shared, own } = await inT(() => skillNames(act, me.id)); return [a, b].map((x) => shared.includes(x) || own.includes(x)) }
  assert.deepEqual(await sent(), [true, false])
  assert.deepEqual(await sent({ skills: [b] }), [true, true])
  await api(url, { do: 'remove' })
  assert.deepEqual(await sent({ skills: [b] }), [true, false])
  await company({ learn: false })
  try { assert.deepEqual(await sent({ skills: [a] }), [false, false]) } finally { await company() }
  // 예약 작업: 회사 에이전트도 CLI 에이전트도 거둔 방식의 글을 받지 않고 까닭을 받는다
  const { skillGiven } = await import('../lib/missions.js')
  for (const cli of [false, true]) {
    assert.deepEqual(await inT(() => skillGiven(me, b, cli)), { own: null, offWay: { skill: b, why: '직접 거둔 방식이에요' }, gitSkills: null })
    const on = await inT(() => skillGiven(me, a, cli))
    assert.ok(!on.offWay && (cli ? on.gitSkills[a] : on.own.path))
  }
})
it('LW-31 · 35 프로젝트가 고른 배운 방식은 「배운 방식」 안내의 맨 앞에만 있고, 쉬거나 거두면 빠진다. 올린 실행에는 없다', async () => {
  const TF = await import('../lib/folders/threadFolders.js')
  const { skill } = await kept('프로젝트가 고른 방식'), url = `/api/learned/ways/${encodeURIComponent(skill)}`
  const t = await room('project', '고른 방'), [th] = await q('select * from pro_threads where id=$1', [t.id])
  await inT(async () => TF.linkStart(me, th, { refs: [await SK.skillFolder(skill)] }))
  const told = async () => { const { p, h } = await begin(t); h.answer(); await p; assert.ok(!h.message.split('[이 프로젝트가 고른 스킬]')[1]?.split('[배운 방식]')[0].includes(`'${skill}'`)); return !!h.message.split('[배운 방식]')[1]?.split('\n- ')[1]?.startsWith(`'${skill}'`) }
  for (let i = 0; i < 2; i++) await kept(`나중 방식 ${i}`)
  assert.equal(await told(), true)
  await api(url, { do: 'rest' }); assert.equal(await told(), false)
  await api(url, { do: 'resume' }); assert.equal(await told(), true)
  // (no file written: the project's turn would wait for it)
  const { low } = await raisedAnswer(t, { tools: [['read_file', {}]] }), up = streams.at(-1)
  assert.ok(low && up.model === 'mid' && !up.message.includes(`'${skill}'`))
})
it('LW-32 · 33 · SFL-U-20 쉬거나 꺼진 방식은 내 fork 안내에도 없다. 회사에 공유한 뒤에는 회사 스킬로 그대로 쓰인다', async () => {
  const SF = await import('../lib/folders/skillForks.js'), { skillNames } = await import('../lib/localAgents/steps.js')
  const { skill } = await kept('다듬은 방식'), url = `/api/learned/ways/${encodeURIComponent(skill)}`
  await inT(async () => SF.addSection(await SK.skillFolder(skill), me, '## 더한 줄\n\n합계를 다시 본다'))
  const forked = () => inT(async () => (await SF.turnNote(me)).forks.some((f) => f.skill === skill))
  const told = async () => { assert.equal(await forked(), false); return inT(async () => (await LW.turnNote(me)).forks.some((f) => f.skill === skill)) }
  assert.equal(await told(), true)
  await api(url, { do: 'rest' }); assert.equal(await told(), false)
  await api(url, { do: 'resume' }); assert.equal(await told(), true)
  await api(url, { do: 'remove' }); assert.equal(await told(), false)
  await api(url, { do: 'restore' }); await api(url, { do: 'rest' })
  await company({ learn: false })
  try {
    assert.equal(await told(), false)
    await q(`update pro_skill_visibility set visibility='tenant' where tenant_id=$1 and skill_name=$2`, [T, skill])
    assert.equal(await forked(), true)
    assert.deepEqual((await inT(() => skillNames({ skills: [skill] }, me.id))).shared, [skill])
    assert.equal(await inT(() => LW.offCalled(me, `/${skill}`)), null)
  } finally { await company() }
})
it('LW-36 거둔 방식과 앞부분이 같은 회사 스킬을 부르면 회사 스킬 그대로다', async () => {
  const { skillGiven } = await import('../lib/missions.js')
  const { skill } = await kept('견적서'), firm = (await kept('견적서 정리')).skill, joined = (await kept('견적서정리')).skill
  await q(`update pro_skill_visibility set visibility='tenant' where tenant_id=$1 and skill_name = any($2)`, [T, [firm, joined]])
  await q('delete from pro_learned_ways where tenant_id=$1 and skill = any($2)', [T, [firm, joined]])
  await api(`/api/learned/ways/${encodeURIComponent(skill)}`, { do: 'remove' })
  // (설치만 되어 폴더 행이 아직 없는 회사 스킬)
  const bare = '견적서검토'
  await q('insert into tenant_skills (tenant_id, skill_name, owner_id) values ($1,$2,$3)', [T, bare, me.id])
  for (const name of [firm, joined, bare]) {
    assert.ok(name.startsWith(skill) && name !== skill)
    assert.deepEqual(await inT(() => LW.calledIn(me, `/${name} 해 줘`)), { calledWay: null, words: '' })
    assert.deepEqual(await inT(() => skillGiven(me, name, false)), { own: null, offWay: null, gitSkills: null })
    const t = await room(), a = await begin(t, `/${name} 해 줘`)
    assert.ok(a.h.message.includes(`/${name}`) && !a.h.message.includes('거둔 방식이에요'))
    a.h.answer(); await a.p
  }
  assert.match((await inT(() => LW.calledIn(me, `/${skill}로 해 줘`))).words, /거둔 방식이에요/)
})
it('LW-37 「구성원」에게 연 방식을 거두면 배운 사람의 안내에서만 빠진다', async () => {
  const { skill } = await kept('구성원에게 연 방식'), f = await inT(() => SK.skillFolder(skill))
  await q(`update pro_folders set settings = settings || '{"skill_audience":"members"}' where id=$1`, [f.id])
  await q(`insert into pro_folder_members (folder_id, principal_type, principal_id, role, added_by) values ($1,'user',$2,'runner',$3)`, [f.id, other.id, me.id])
  const mine = () => inT(async () => (await LW.turnNote(me)).ways.some((w) => w.skill === skill))
  assert.equal(await mine(), true)
  await api(`/api/learned/ways/${encodeURIComponent(skill)}`, { do: 'remove' })
  assert.equal(await mine(), false)
  assert.ok((await inT(() => SK.memberSkillsNote(other))).skills.some((s) => s.name === skill))
  assert.ok(!(await inT(() => SK.memberSkillsNote(me))).skills.some((s) => s.name === skill))
})
// 높은 모델이 해낸 새 일을, 있는 방식에 더하는 초안까지
async function added(skill, steps, situation = `${skill} 일을 조금 다르게 해 달라`) {
  const { m } = await raisedAnswer(await room())
  Object.assign(W, { situation, draft: () => ({ ...GOOD, name: '무시', steps }), decide: (user) => ({ do: 'add', to: [[...user.matchAll(/^- (W\d+) "([^"]*)":/gm)].find((x) => x[2] === skill)?.[1]], alike: [], why: '같은 일이에요' }) })
  const said = W.mark
  W.calls = []
  // (지금 글로는 이 일이 안 된다 — 그래야 고칠 까닭이 있다)
  W.mark = (x, u) => (W.calls.filter((c) => c.key === 'try').length === 1 ? false : said(x, u))
  return { m, d: await drafted(m.id) }
}
const casesOf = (skill) => q('select * from pro_learned_cases where tenant_id=$1 and skill=$2 order by created_at', [T, skill])
const textOf = async (skill) => (await api(`/api/learned/ways/${encodeURIComponent(skill)}`)).body
it('LW-39 · 52 앞선 사례가 나빠지면 저장할 초안이 나오지 않고 글은 그대로다. 통과하면 사례가 함께 쌓인다', async () => {
  const { skill } = await kept('사례가 쌓이는 방식'), was = await textOf(skill)
  assert.equal((await casesOf(skill)).length, 1)
  // 앞선 사례만 새 글에서 안 된다: 옛 글(첫 확인) 뒤의 앞선 사례 확인은 모두 못 함
  const t = await raisedAnswer(await room())
  Object.assign(W, { situation: `${skill} 일인데 갈래가 다르다`, draft: () => ({ ...GOOD, name: '무시', steps: ['새 순서만 적는다', '끝낸다'] }), decide: (user) => ({ do: 'add', to: [[...user.matchAll(/^- (W\d+) "([^"]*)":/gm)].find((x) => x[2] === skill)[1]], alike: [], why: '' }) })
  W.mark = () => { const tries = W.calls.filter((c) => c.key === 'try'), last = tries.at(-1); return last.user.includes('새 순서만') ? last.user.includes('갈래가 다르다') : !last.user.includes('갈래가 다르다') }
  assert.equal((await drafted(t.m.id)).state, 'skip')
  const n = (await msg(t.m.id)).content.learn
  assert.deepEqual([n.state, n.why], ['noted', 'broken'])
  assert.deepEqual([await textOf(skill), (await wayOf(skill)).version, (await casesOf(skill)).length], [was, 1, 1])
  assert.equal((await q('select skill from pro_learned_cases where tenant_id=$1 and msg_id=$2', [T, t.m.id]))[0].skill, null)
  assert.equal((await api(learnUrl(t.m.id, '/save'), { name: 'x', description: 'x', body: 'x' })).status, 404)
  // 통과하는 고침
  W = W0()
  const { m, d } = await added(skill, ['열 이름을 맞춘다', '갈래마다 나눈다'])
  assert.deepEqual([d.state, d.kind, d.name, d.checked.cases, d.checked.broken.length], ['ready', 'again', skill, 1, 0], JSON.stringify(d))
  assert.equal((await api(learnUrl(m.id, '/save'), d)).status, 200)
  const cs = await casesOf(skill)
  assert.deepEqual([cs.length, cs.every((c) => c.base?.sha === ST.sha(d.body)), (await wayOf(skill)).version], [2, true, 2])
  assert.ok(W.calls.length && W.calls.every((c) => !c.tools), '도구를 주지 않는다')
})
it('LW-53 같은 방식의 초안 둘: 먼저 저장한 것을 나중 것이 덮지 않는다. 고친 글이 앞선 사례를 깨면 저장하지 않는다', async () => {
  const { skill } = await kept('둘이 고치는 방식')
  const a = await added(skill, ['하나로 모은다', '갈래 가를 본다'])
  W = W0()
  const b = await added(skill, ['하나로 모은다', '갈래 나를 본다'])
  assert.deepEqual([a.d.state, b.d.state], ['ready', 'ready'])
  // 사람이 글을 고쳤는데 앞선 사례가 안 되면
  W = W0(); W.mark = () => W.calls.filter((c) => c.key === 'try').at(-1).user.includes('엉뚱한') === false
  const bad = await api(learnUrl(a.m.id, '/save'), { ...a.d, body: '1. 엉뚱한 순서' })
  assert.deepEqual([bad.status, bad.code, bad.broken.length > 0], [409, 'broken', true])
  assert.ok(!(await textOf(skill)).includes('엉뚱한'))
  const left = await api(learnUrl(a.m.id, '/draft'))
  assert.deepEqual([left.state, left.doing.why, left.body], ['ready', 'broken', '1. 엉뚱한 순서'])
  W = W0()
  assert.equal((await api(learnUrl(a.m.id, '/save'), a.d)).status, 200)
  const no = await api(learnUrl(b.m.id, '/save'), b.d)
  assert.deepEqual([no.status, no.code], [409, 'moved'])
  assert.match(await textOf(skill), /갈래 가를 본다/)
  assert.equal((await api(learnUrl(b.m.id, '/draft'))).state, 'failed')
})
it('LW-59 같은 방식을 동시에 저장하면 하나만 되고, 진 쪽은 덮지 않고 다시 만들게 한다. 되돌리기도 겹치지 않는다', async () => {
  for (let i = 0; i < 3; i++) {
    const { skill } = await kept(`동시에 고치는 방식 ${i}`)
    const a = await added(skill, ['하나로 모은다', '갈래 가를 본다'])
    W = W0()
    const b = await added(skill, ['하나로 모은다', '갈래 나를 본다'])
    W = W0()
    const rs = await Promise.all([[a, '가'], [b, '나']].map(([x, k]) => api(learnUrl(x.m.id, '/save'), { ...x.d, body: `${x.d.body}\n- 고친 줄 ${k}` })))
    assert.deepEqual(rs.map((r) => r.status).sort(), [200, 409], JSON.stringify(rs))
    const won = rs[0].status === 200 ? '가' : '나', lost = won === '가' ? '나' : '가', no = rs.find((r) => r.status === 409), w = await wayOf(skill), text = await textOf(skill)
    assert.ok(['moved', 'writing'].includes(no.code), no.code)
    assert.ok(text.includes(`고친 줄 ${won}`) && !text.includes(`고친 줄 ${lost}`))
    assert.deepEqual([w.version, w.versions.length, w.writing, w.writing_at], [2, 2, null, null])
    // 진 쪽이 다시 저장해도 덮지 않는다
    const again = await api(learnUrl((won === '가' ? b : a).m.id, '/save'), (won === '가' ? b : a).d)
    assert.notEqual(again.status, 200)
    assert.equal(await textOf(skill), text)
  }
  // 다른 서버가 쓰는 중이면 되돌리지 않는다. 그 서버가 멈춘 지 오래면 된다
  const { skill } = await kept('되돌리는 방식'), c = await added(skill, ['하나로 모은다', '갈래 다를 본다']), url = `/api/learned/ways/${encodeURIComponent(skill)}`
  W = W0()
  assert.equal((await api(learnUrl(c.m.id, '/save'), c.d)).status, 200)
  await q(`update pro_learned_ways set writing='{"by":"someone"}', writing_at=now() where tenant_id=$1 and skill=$2`, [T, skill])
  const busy = await api(url, { do: 'version', v: 1 })
  assert.deepEqual([busy.status, busy.code, (await wayOf(skill)).version], [409, 'writing', 2])
  await q(`update pro_learned_ways set writing_at=now() - interval '10 minutes' where tenant_id=$1 and skill=$2`, [T, skill])
  assert.equal((await api(url, { do: 'version', v: 1 })).status, 200)
  assert.ok(!(await textOf(skill)).includes('갈래 다'))
  assert.deepEqual([(await wayOf(skill)).version, (await wayOf(skill)).writing], [1, null])
})
it('LW-63 세 번 못 해 쉬는 방식을 다시 배우면 새 방식을 늘리지 않고 그 방식을 고치며, 저장할 때 다시 켜진다', async () => {
  const { skill } = await kept('쉬다가 다시 배우는 방식'), t = await room()
  let m
  for (let i = 0; i < 3; i++) m = await used(t, 'missed', skill)
  assert.deepEqual([m.content.wayNotice.kind, (await wayOf(skill)).paused], ['paused', true])
  const n = (await q('select count(*)::int as n from pro_learned_ways where tenant_id=$1', [T]))[0].n, r = await raise(t, m)
  assert.deepEqual([r.m.content.learn.kind, r.m.content.learn.skill], ['again', skill])
  W.situation = `${skill} 일을 하는데 머리글이 두 줄이다`; W.draft = () => ({ ...GOOD, name: '무시', steps: ['머리글을 한 줄로 합친다', '붙인다'] })
  const d = await drafted(r.m.id)
  assert.deepEqual([d.state, d.kind, d.name], ['ready', 'again', skill], JSON.stringify(d))
  assert.equal((await wayOf(skill)).paused, true, '저장하기 전에는 쉰다')
  assert.equal((await api(learnUrl(r.m.id, '/save'), d)).status, 200)
  const w = await wayOf(skill)
  assert.deepEqual([w.paused, w.failures, w.version, (await q('select count(*)::int as n from pro_learned_ways where tenant_id=$1', [T]))[0].n], [false, 0, 2, n])
  assert.match(await textOf(skill), /머리글을 한 줄로/)
})
it('LW-60 고친 글이 폴더에만 쓰이고 멈추면, 다시 저장할 때 이어서 끝낸다', async () => {
  const { skill } = await kept('쓰다가 멈춘 방식'), a = await added(skill, ['하나로 모은다', '갈래 가를 본다'])
  W = W0()
  const before = await wayOf(skill)
  assert.equal((await api(learnUrl(a.m.id, '/save'), a.d)).status, 200)
  const text = await textOf(skill)
  // 폴더에는 새 글이 있고, 데이터베이스에는 아직 적지 못한 때로 되돌린다
  const [d] = await q('select checked, body from pro_learned_drafts where tenant_id=$1 and msg_id=$2', [T, a.m.id])
  await q(`update pro_learned_ways set version=1, versions=$3::jsonb, writing=$4::jsonb, writing_at=null where tenant_id=$1 and skill=$2`, [T, skill, JSON.stringify(before.versions), JSON.stringify({ by: a.m.id, sha: ST.sha(a.d.description, a.d.body) })])
  await q(`update pro_learned_drafts set state='ready', body=$3, description=$4 where tenant_id=$1 and msg_id=$2`, [T, a.m.id, a.d.body, a.d.description])
  await q(`update pro_messages set content = jsonb_set(content, '{learn,state}', '"draft"') where id=$1`, [a.m.id])
  assert.ok(d)
  const r = await api(learnUrl(a.m.id, '/save'), a.d), w = await wayOf(skill)
  assert.deepEqual([r.status, w.version, w.versions.length, w.writing], [200, 2, 2, null], JSON.stringify(r))
  assert.equal(await textOf(skill), text)
})
it('LW-61 방식에 들지 않은 사례도 본인이 보고 지운다. 이미 있는 배운 방식을 가리키면 그 방식의 확인용 사례로 남는다', async () => {
  const { skill } = await kept('이미 있는 방식')
  W = W0(); W.decide = (user) => ({ do: 'none', to: [[...user.matchAll(/^- (W\d+) "([^"]*)":/gm)].find((x) => x[2] === skill)[1]], alike: [], why: '이 방식에 있어요' })
  const { m } = await raisedAnswer(await room())
  assert.equal((await drafted(m.id)).state, 'skip')
  assert.deepEqual((await casesOf(skill)).map((c) => c.hidden), [false, true])
  await q('delete from pro_learned_cases where tenant_id=$1 and (skill is null or skill=$2)', [T, '회사 스킬 하나'])
  await q(`insert into pro_learned_cases (tenant_id, user_id, skill, situation, must) values ($1,$2,null,'따로 남긴 부탁','["조건"]'), ($1,$2,'회사 스킬 하나','회사 스킬의 부탁','["조건"]'), ($1,$3,null,'남의 부탁','["조건"]')`, [T, me.id, other.id])
  const { loose } = await api('/api/learned/ways'), seen = loose.map((c) => c.situation)
  assert.ok(seen.includes('따로 남긴 부탁') && seen.includes('회사 스킬의 부탁') && !seen.includes('남의 부탁'))
  const id = loose.find((c) => c.situation === '따로 남긴 부탁').id, del = (who) => realFetch(`http://127.0.0.1:${server.address().port}/api/learned/cases/${id}`, { method: 'DELETE', headers: { 'x-user': who } }).then((r) => r.status)
  assert.deepEqual([await del('other'), await del('me')], [404, 200])
  await q(`update pro_learned_cases set created_at = now() - interval '100 days' where tenant_id=$1 and skill='회사 스킬 하나'`, [T])
  await inT(() => LW.sweep())
  assert.equal((await casesOf('회사 스킬 하나')).length, 0)
  assert.equal((await casesOf(skill)).length, 2, '방식의 사례는 남는다')
})
it('LW-54 판단은 본인이 볼 수 있는 것만 읽는다. 남의 비공개 스킬 · 습관 · 사례는 어느 글에도 없다', async () => {
  const mine = await kept('내 사례가 있는 방식')
  await q(`insert into pro_followups (tenant_id, user_id, event_cls, action) values ($1,$2,'sheet','내 습관대로 팀에 알리기'), ($1,$3,'sheet','남의 습관대로 보내기')`, [T, me.id, other.id])
  await q(`insert into pro_skill_visibility (tenant_id, skill_name, visibility, author_id) values ($1,'남의-비공개-스킬','private',$2)`, [T, other.id])
  await q('insert into tenant_skills (tenant_id, skill_name, owner_id) values ($1,$2,$3) on conflict do nothing', [T, '남의-비공개-스킬', other.id])
  await q(`insert into pro_learned_cases (tenant_id, user_id, situation, must) values ($1,$2,'남의 사례 부탁','["남의 조건"]')`, [T, other.id])
  await q(`insert into proc_def (id, name, tenant_id, definition) values ($1,'시험 정산 프로세스',$2,'{"activities":[{"id":"a"}]}')`, [`p-${stamp}`, T])
  try {
    W = W0(); W.decide = () => ({ do: 'none', to: ['P1'], alike: [], why: '프로세스에 있어요' })
    const { m } = await raisedAnswer(await room())
    assert.equal((await drafted(m.id)).state, 'skip')
    const all = JSON.stringify(W.calls), read = W.calls.find((c) => c.key === 'decide').user
    for (const x of ['남의 습관', '남의-비공개', '남의 사례', '남의 조건']) assert.ok(!all.includes(x), x)
    for (const x of ['내 습관대로', '시험 정산 프로세스', mine.skill]) assert.ok(read.includes(x), x)
    const l = (await msg(m.id)).content.learn
    assert.deepEqual([l.state, l.to[0].type, l.to[0].name], ['noted', 'process', '시험 정산 프로세스'])
    assert.equal((await q('select 1 from pro_learned_cases where msg_id=$1', [m.id])).length, 0)
  } finally { await q('delete from proc_def where tenant_id=$1', [T]); await q('delete from pro_followups where tenant_id=$1', [T]) }
  const [c] = await casesOf(mine.skill), url = `/api/learned/ways/${encodeURIComponent(mine.skill)}/cases`
  assert.equal((await api(url, null, 'other')).status, 404)
  const del = (who) => realFetch(`http://127.0.0.1:${server.address().port}/api/learned/cases/${c.id}`, { method: 'DELETE', headers: { 'x-user': who } }).then((r) => r.status)
  assert.equal(await del('other'), 404)
  assert.equal((await casesOf(mine.skill)).length, 1)
  assert.equal(await del('me'), 200)
  assert.equal((await casesOf(mine.skill)).length, 0)
})
it('LW-55 답을 지우면 그 사례도 지워지고 방식의 글은 남는다. 보관 기한이 지난 따로 둔 사례는 정리된다', async () => {
  const { skill, m } = await kept('답을 지운 방식'), was = await textOf(skill)
  await q('delete from pro_messages where id=$1', [m.id])
  assert.equal((await casesOf(skill)).length, 0)
  assert.equal(await textOf(skill), was)
  // 확인할 앞선 사례가 없으니 글을 바꾸지 않고 옆 방식으로 나눈다
  const { d } = await added(skill, ['전혀 다른 순서', '끝'], '무시 일')
  assert.deepEqual([d.state, d.kind, d.decided.split.why], ['ready', 'new', 'untested'])
  await q(`insert into pro_learned_cases (tenant_id, user_id, situation, created_at) values ($1,$2,'오래된 따로 둔 사례', now() - interval '100 days'), ($1,$2,'새 따로 둔 사례', now())`, [T, me.id])
  await inT(() => LW.sweep())
  const left = (await q(`select situation from pro_learned_cases where tenant_id=$1 and skill is null and situation like '%따로 둔 사례'`, [T])).map((r) => r.situation)
  assert.deepEqual(left, ['새 따로 둔 사례'])
})
it('LW-56 · 62 하루 횟수: 동시에 눌러도 회사와 한 사람의 상한만큼만 돌고, 넘으면 모델을 부르지 않는다', async () => {
  const ms = []
  for (let i = 0; i < 3; i++) ms.push((await raisedAnswer(await room())).m)
  await q('delete from pro_learned_days where tenant_id=$1', [T])
  await company({ learnDay: 6 }) // 한 사람은 그 3분의 1, 두 번까지
  try {
    W.draft = () => ({ ...GOOD, name: `하루 ${crypto.randomBytes(2).toString('hex')}` }); W.calls = []
    const rs = await Promise.all(ms.map((m) => api(learnUrl(m.id, '/draft'), {})))
    assert.deepEqual(rs.map((r) => r.status).sort(), [200, 200, 429])
    await until(async () => (await q(`select 1 from pro_learned_drafts where tenant_id=$1 and msg_id = any($2) and state='making'`, [T, ms.map((m) => m.id)])).length === 0)
    assert.equal(W.calls.filter((c) => c.key === 'case').length, 2)
    const no = ms[rs.findIndex((r) => r.status === 429)]
    assert.equal((await msg(no.id)).content.learn.state, 'offer', '내일 다시 누를 수 있다')
    const { today } = await api('/api/learned/ways')
    assert.deepEqual([today.jobs, today.limit, today.mine, today.share, today.each], [2, 6, 2, 2, ST.LIMITS.calls])
    assert.ok(today.calls > 0)
    assert.match(rs.find((r) => r.status === 429).error, /한 사람이 배울 수 있는 2번/)
    // 다른 사람 셋이 두 번씩 더 눌러도 회사는 여섯 번까지다
    const { takeDay } = await import('../lib/learned/cases.js')
    const more = await inT(() => Promise.all(['가', '나', '다', '가', '나', '다', '가'].map((x) => takeDay(6, x))))
    assert.equal(more.filter(Boolean).length, 4)
    const [day] = await q('select jobs, people from pro_learned_days where tenant_id=$1', [T])
    assert.equal(day.jobs, 6)
    assert.ok(Object.values(day.people).every((n) => n <= 2))
  } finally { await company(); await q('delete from pro_learned_days where tenant_id=$1', [T]) }
})
it('LW-51 · 57 두 방식을 세 번 함께 읽으면 상위 방식을 한 번 제안한다. 저장하면 둘 앞에 서고, 하나가 쉬면 빠진다', async () => {
  const a = (await kept('모으기')).skill, b = (await kept('그리기')).skill, t = await room()
  let last
  for (let i = 0; i < 3; i++) {
    const x = await begin(t, '모아서 그려 줘')
    await x.h.readWay(a); await x.h.readWay(b)
    x.h.answer(); last = await x.p
    await until(async () => !(await msg(last.id)).content.plan?.checking)
    if (i === 1) { await inT(() => LW.sweep()); assert.equal((await q('select 1 from pro_learned_links where tenant_id=$1', [T])).length, 0) }
  }
  await until(async () => (await q(`select 1 from pro_model_retry where tenant_id=$1 and target=$2`, [T, last.id])).length)
  W.tie = () => ({ do: 'link', why: '늘 이어서 써요', name: '표 다루기', when: '표를 모으거나 그릴 때', rules: [`흩어진 표면 → '${a}'`, `그림이 필요하면 → '${b}'`] })
  W.pick = (l, names, ways) => names.find((x) => l.includes(`${x[2]} 일`))?.[1] || null
  await Promise.all([inT(() => LW.sweep()), inT(() => LW.sweep())])
  await Promise.all([inT(() => LW.tieNext()), inT(() => LW.tieNext())])
  assert.equal(W.calls.filter((c) => c.key === 'tie').length, 1)
  const [l] = (await api('/api/learned/ways')).links
  assert.deepEqual([[l.a, l.b].sort(), l.name, l.times], [[a, b].sort(), '표-다루기', 3])
  assert.deepEqual((await msg(last.id)).content.wayNotice.kind, 'link')
  assert.ok(!(await inT(() => LW.turnNote(me))).text.includes('표-다루기'), '저장하기 전에는 쓰지 않는다')
  assert.equal((await api(`/api/learned/links/${l.id}`, { keep: true }, 'other')).status, 404)
  const ks = await Promise.all([api(`/api/learned/links/${l.id}`, { keep: true }), api(`/api/learned/links/${l.id}`, { keep: true })])
  assert.ok(ks.every((k) => k.status === 200))
  const note = await inT(() => LW.turnNote(me)), names = note.ways.map((w) => w.skill), at = names.indexOf('표-다루기')
  assert.deepEqual([names.filter((x) => x.startsWith('표-다루기')).length, new Set(names.slice(at + 1, at + 3))], [1, new Set([a, b])])
  // 안내를 읽고 그 방식을 읽은 실행은 그 방식의 횟수다
  const x = await begin(t, '그려 줘'); await x.h.readWay('표-다루기'); await x.h.readWay(b); x.h.answer()
  assert.equal((await x.p).content.way.skill, b)
  await api(`/api/learned/ways/${encodeURIComponent(a)}`, { do: 'rest' })
  assert.ok(!(await inT(() => LW.turnNote(me))).ways.some((w) => w.skill === '표-다루기'))
  // 다시 제안하지 않는다
  await api(`/api/learned/ways/${encodeURIComponent(a)}`, { do: 'resume' })
  await inT(() => LW.sweep()); await inT(() => LW.tieNext())
  assert.equal(W.calls.filter((c) => c.key === 'tie').length, 1)
})
it('LW-68 하루는 설치의 시간대로 센다: 자정을 넘기면 횟수와 호출 수가 새로 시작한다', async () => {
  const C = await import('../lib/learned/cases.js'), { dayOf } = await import('../lib/raise/store.js'), who = 'day-person'
  const days = ['2020-03-01T14:59:00Z', '2020-03-01T15:00:00Z'].map((x) => dayOf(new Date(x), 'Asia/Seoul'))
  assert.deepEqual(days, ['2020-03-01', '2020-03-02'])
  try {
    await inT(async () => {
      for (const [day, yes] of [[days[0], [true, true, false]], [days[1], [true, true, false]]]) for (const ok of yes) assert.equal(await C.takeDay(6, who, day), ok, day)
      await C.spentCalls(7, days[1])
      assert.deepEqual([await C.today(who, days[0]), await C.today(who, days[1])], [{ jobs: 2, calls: 0, mine: 2 }, { jobs: 2, calls: 7, mine: 2 }])
      // 날짜를 주지 않으면 올리기와 같은 오늘이다(데이터베이스의 날짜가 아니다)
      const was = await C.today(who)
      assert.equal(await C.takeDay(500, who), true)
      assert.equal((await C.today(who, dayOf())).mine, was.mine + 1)
    })
  } finally { await q('delete from pro_learned_days where tenant_id=$1', [T]) }
})
it('LW-69 상위 방식을 저장하다 멈췄다: 다시 제안하고, 이미 만들어졌으면 그 방식으로 끝낸다', async () => {
  const a = (await kept('멈춘 짝 하나')).skill, b = (await kept('멈춘 짝 둘')).skill, name = '멈춘-안내', [x, y] = [a, b].sort()
  const [l] = await q(`insert into pro_learned_links (tenant_id, user_id, a, b, state, name, description, body, updated_at) values ($1,$2,$3,$4,'saved',$5,'언제','1. 고른다', now()) returning id`, [T, me.id, x, y, name])
  const state = async () => (await q('select state, skill from pro_learned_links where id=$1', [l.id]))[0]
  const late = () => q(`update pro_learned_links set state='saved', skill=null, updated_at=now() - interval '11 minutes' where id=$1`, [l.id])
  // 행만 만들고 멈췄다
  await q('insert into pro_learned_ways (tenant_id, skill, user_id, links) values ($1,$2,$3,$4)', [T, name, me.id, [x, y]])
  await inT(() => LW.sweep())
  assert.deepEqual(await state(), { state: 'saved', skill: null }, '저장하는 중일 수 있어 10분은 기다린다')
  await late(); await inT(() => LW.sweep())
  assert.deepEqual(await state(), { state: 'ready', skill: null })
  assert.equal((await api(`/api/learned/links/${l.id}`, { keep: true })).skill, name, '만들던 것을 이어서 끝낸다')
  assert.deepEqual([(await wayOf(name)).versions.length, (await q(`select 1 from pro_learned_ways where tenant_id=$1 and links = $2`, [T, [x, y]])).length], [1, 1])
  // 방식은 다 만들었는데 제안에 적지 못했다
  await late(); await inT(() => LW.sweep())
  assert.deepEqual(await state(), { state: 'saved', skill: name })
})
it('LW-70 저장하며 다시 확인하는 사이 다른 방식이 생기면 저장하지 않고, 다시 저장하면 그 방식까지 넣어 확인한다', async () => {
  const { skill } = await kept('함께 저장하는 방식'), a = await added(skill, ['하나로 모은다', '갈래 가를 본다'])
  const { m } = await raisedAnswer(await room())
  W = W0(); W.draft = () => ({ ...GOOD, name: '그사이 생긴 방식' })
  const d = await drafted(m.id), was = await textOf(skill), pick = W.pick
  assert.equal(d.kind, 'new')
  // 고친 글이라 다시 확인한다. 확인하는 모델이 답하기 전에 다른 초안이 저장된다
  let once
  const edited = { ...a.d, body: `${a.d.body}\n- 고친 줄` }, slow = globalThis.fetch
  globalThis.fetch = async (url, o = {}) => { if (!once && String(url).startsWith(config.llm.baseUrl) && String(o.body).includes('You choose which way')) { once = api(learnUrl(m.id, '/save'), d); await once } return slow(url, o) }
  let r
  try { r = await api(learnUrl(a.m.id, '/save'), edited) } finally { globalThis.fetch = slow }
  assert.equal((await once).status, 200)
  assert.deepEqual([r.status, r.code, await textOf(skill)], [409, 'list', was], JSON.stringify(r))
  W = W0(); W.pick = pick
  assert.equal((await api(learnUrl(a.m.id, '/save'), edited)).status, 200)
  assert.ok(W.calls.some((c) => c.key === 'pick' && c.user.includes('그사이-생긴-방식')))
})
it('LW-71 프로젝트의 원칙에 배운 방식이 적혀 있어도 다른 프로젝트의 「내 방식」으로 권하지 않는다. 회사에 공유하면 회사 스킬이라 권한다', async () => {
  const PW = await import('../lib/personWays.js'), { skill } = await kept('원칙에 적힌 방식'), note = { thread_id: crypto.randomUUID(), title: '가', here: true, old: { id: crypto.randomUUID(), at: new Date().toISOString(), note: { tools: [{ name: '모으기', kind: 'agent_skill', ref: skill, how: '모은다' }, { name: '회사 것', kind: 'agent_skill', ref: '회사-스킬', how: '쓴다' }] } } }
  const query = async (sql, args) => (sql.includes('pro_learned_ways') ? q(sql, args) : sql.includes("m.kind='task'") ? [] : sql.includes('pro_profile') ? [] : [note])
  const names = async () => { inT(() => PW.forget(me.id)); return (await inT(() => PW.list(me.id, { query }))).ways.map((w) => w.skill) }
  assert.deepEqual(await names(), ['회사-스킬'])
  await q(`update pro_skill_visibility set visibility='tenant' where tenant_id=$1 and skill_name=$2`, [T, skill])
  assert.deepEqual((await names()).sort(), ['회사-스킬', skill].sort())
  inT(() => PW.forget(me.id))
})
it('LW-34 말로 적은 예약 작업: 부른 방식만 전달하고 세지 않는다. 거둔 방식이면 까닭을 전달한다', async (ctx) => {
  const { runMission } = await import('../lib/missions.js')
  // (a schedule signs its owner in by itself: the account has to be there)
  const { admin } = await import('../lib/supa.js')
  const meta = { tenant_id: T }, { data, error } = await admin.auth.admin.createUser({ id: me.id, email: me.email, email_confirm: true, user_metadata: meta, app_metadata: meta })
  assert.ok(!error && data.user.id === me.id, error?.message)
  await q('insert into pro_profile(user_id, email, name) values ($1,$2,$3) on conflict do nothing', [me.id, me.email, me.name])
  ctx.after(async () => { await q('delete from pro_profile where user_id=$1', [me.id]); await q('delete from public.users where id=$1', [me.id]).catch(() => {}); await admin.auth.admin.deleteUser(me.id) })
  const { skill } = await kept('예약이 부르는 방식'), url = `/api/learned/ways/${encodeURIComponent(skill)}`, t = await room()
  const SF = await import('../lib/folders/skillForks.js')
  const run = async (prompt, read, named = null) => {
    const [s] = await q(`insert into pro_schedules (user_id, name, cron, prompt, thread_id, tenant_id, notify, skill) values ($1,'자료 모으기','0 9 * * 1',$2,$3,$4,'always',$5) returning id`, [me.id, prompt, t.id, T, named])
    try {
      const n = streams.length, p = inT(() => runMission(s.id, 'manual')), h = await until(() => streams[n])
      assert.ok(h, (await q('select summary from pro_mission_runs where schedule_id=$1', [s.id]))[0]?.summary)
      if (read) await h.readWay(skill)
      h.answer(); await p
      return h.message
    } finally { await q('delete from pro_schedules where id=$1', [s.id]) }
  }
  assert.ok(!(await run('자료를 모아 줘')).includes(`'${skill}'`))
  await api(url, { do: 'rest' })
  assert.ok((await run(`/${skill} 자료를 모아 줘`, true)).includes(`'${skill}':`))
  assert.equal((await runsOf(skill)).length, 0)
  assert.equal((await q(`select 1 from pro_messages where thread_id=$1 and content ? 'way'`, [t.id])).length, 0)
  // (겹치는 이름은 긴 쪽이다)
  const long = (await kept(`${skill} 월말`)).skill
  assert.equal((await inT(() => LW.calledIn(me, `/${long} 해 줘`))).calledWay, long)
  await api(`/api/learned/ways/${encodeURIComponent(long)}`, { do: 'remove' })
  assert.match((await inT(() => LW.calledIn(me, `/${long} 해 줘`))).words, /거둔 방식이에요/)
  // LW-32 내 fork가 있으면 채팅에서도 예약에서도 fork를 가리킨다
  await inT(async () => SF.addSection(await SK.skillFolder(skill), me, '## 더한 줄\n\n합계를 다시 본다'))
  const slug = (await inT(() => SK.skillFolder(skill))).slug, chat = await begin(await room(), `/${skill} 자료를 모아 줘`)
  chat.h.answer(); await chat.p
  for (const m of [chat.h.message, await run(`/${skill} 자료를 모아 줘`)]) {
    assert.ok(m.includes(`folder "${slug}", line "my-fork", path "SKILL.md"`))
    assert.ok(!m.includes(`folder "${slug}", path "SKILL.md"`))
  }
  const plain = await run('자료를 모아 줘')
  assert.ok(!plain.includes(`'${skill}'`) && !plain.includes(`folder "${slug}"`))
  await api(url, { do: 'remove' })
  // (스킬로 지정한 예약도 까닭을 받는다)
  assert.ok((await run('모으기', false, skill)).includes('거둔 방식이에요'))
  const off = await run(`/${skill} 자료를 모아 줘`)
  assert.ok(off.includes('거둔 방식이에요') && !off.includes(`'${skill}':`))
})

// ---- 배우는 동안의 주인 (2026-12-28: 실제 모델로는 한 번에 2~4분이 걸린다) ----
const row = async (id) => (await q('select state, tries, body, case_id, updated_at > now() - interval \'1 minute\' as fresh from pro_learned_drafts where tenant_id=$1 and msg_id=$2', [T, id]))[0]
// (그 단계를 적은 뒤에 되돌린다: 적는 갱신이 나중에 오면 시각이 다시 새것이 된다)
const at = (id, step) => until(async () => (await q('select 1 from pro_learned_drafts where tenant_id=$1 and msg_id=$2 and doing->>\'step\'=$3', [T, id, step])).length)
const age = (id, by = '5 minutes') => q(`update pro_learned_drafts set updated_at=now() - $3::interval where tenant_id=$1 and msg_id=$2`, [T, id, by])
const gate = () => { let open; const p = new Promise((r) => { open = r }); return { p, open } }
const caseText = async (id) => (await q('select id, situation, skill from pro_learned_cases where tenant_id=$1 and msg_id=$2', [T, id]))
// (살아 있으면 every 마다 시각을 찍는다. 멈춘 서버는 찍지 못하는 것으로 흉내 낸다)
const beating = async (every, fn) => { const was = LW.HOLD.every; LW.HOLD.every = every; try { return await fn() } finally { LW.HOLD.every = was } }

it('LW-72 오래 걸려도 살아 있으면 만드는 중이다: 4분이 지나도 실패로 보이지 않고, 다시 눌러도 두 번 돌지 않는다. 저장도 같다', () => beating(40, async () => {
  const { m } = await raisedAnswer(await room()), g = gate()
  W = W0(); W.draft = () => ({ ...GOOD, name: '오래 걸리는 방식' }); W.wait = (key) => (key === 'case' ? g.p : null)
  await api(learnUrl(m.id, '/draft'), {})
  await until(() => W.calls.length); await age(m.id)
  assert.ok(await until(async () => (await row(m.id)).fresh, 2000), '도는 동안 시각을 새로 찍는다')
  assert.equal((await api(learnUrl(m.id, '/draft'))).state, 'making')
  assert.equal((await api(learnUrl(m.id, '/draft'), {})).state, 'making')
  await sleep(100)
  assert.deepEqual([(await row(m.id)).tries, W.calls.filter((c) => c.key === 'case').length], [1, 1])
  g.open()
  const d = await until(async () => { const x = await api(learnUrl(m.id, '/draft')); return x.state !== 'making' && x })
  assert.equal(d.state, 'ready', JSON.stringify(d))
  // 끝난 뒤에는 더 찍지 않는다
  await age(m.id); await sleep(200)
  assert.equal((await row(m.id)).fresh, false)
  // 고친 글을 다시 확인하느라 오래 걸리는 저장
  const h = gate(); W.wait = (key) => (key === 'try' ? h.p : null); W.calls = []
  const saving = api(learnUrl(m.id, '/save'), { ...d, body: `${d.body}\n- 고친 줄` })
  await until(() => W.calls.some((c) => c.key === 'try')); await age(m.id)
  assert.ok(await until(async () => (await row(m.id)).fresh, 2000))
  assert.equal((await api(learnUrl(m.id, '/draft'))).state, 'saving')
  assert.equal((await api(learnUrl(m.id, '/save'), d)).code, 'busy')
  // LW-81 다른 창에서 버리려 해도 저장이 이긴다: 거절했다고 해 놓고 저장하지 않는다
  assert.equal((await api(learnUrl(m.id), { answer: 'no' })).code, 'busy')
  assert.equal((await msg(m.id)).content.learn.state, 'draft')
  h.open(); assert.equal((await saving).status, 200)
  assert.equal((await msg(m.id)).content.learn.state, 'saved')
}))
it('LW-73 정말 죽은 배우기는 4분 뒤 실패로 보이고 이어받을 수 있다', async () => {
  const { m } = await raisedAnswer(await room())
  W = W0(); W.draft = () => ({ ...GOOD, name: '이어받은 방식' })
  await q(`insert into pro_learned_drafts (tenant_id, msg_id, user_id, kind, state, tries, updated_at) values ($1,$2,$3,'new','making',1, now() - interval '3 minutes')`, [T, m.id, me.id])
  assert.equal((await api(learnUrl(m.id, '/draft'))).state, 'making')
  await age(m.id)
  assert.equal((await api(learnUrl(m.id, '/draft'))).state, 'failed')
  assert.equal((await drafted(m.id)).state, 'ready')
  assert.equal((await row(m.id)).tries, 2)
})
for (const [how, name, late] of [['초안이 나온', '새 실행', null], ['두지 않기로 한', '이어 간 실행', { do: 'none', to: [], alike: [], why: '한 번뿐이에요' }]])
  it(`LW-74 멈췄다가 늦게 깨어난 옛 실행은 새 실행의 초안과 사례를 건드리지 못한다 — ${how} 때`, () => beating(3_600_000, async () => {
    const { m } = await raisedAnswer(await room()), g = gate(), old = W0(), now = W0()
    let olds = 0
    W = old; W.draft = () => ({ ...GOOD, name: '옛 실행' }); W.situation = `옛 실행이 적은 ${skillName(name)} 일`
    // (옛 실행은 판단에서 멈춘다. 깨어나면 그때 정한 것으로 끝까지 간다)
    let made
    W.wait = async (key) => { if (key !== 'decide') return null; await g.p; olds++; return late || { do: 'new', to: [], alike: [], why: '옛 판단' } }
    const done = inT(() => LW.makeDraft(me, m.id)).then((r) => { made = r.done })
    await done; await until(() => old.calls.some((c) => c.key === 'decide')); await at(m.id, 'decide'); await age(m.id)
    W = now; W.draft = () => ({ ...GOOD, name, steps: ['새 순서 하나', '새 순서 둘'] }); W.situation = `새 실행이 적은 ${skillName(name)} 일`
    const d = await drafted(m.id)
    assert.equal(d.state, 'ready', JSON.stringify(d))
    const before = [await row(m.id), await caseText(m.id)]
    g.open(); await made
    assert.equal(olds, 1)
    assert.deepEqual([await row(m.id), await caseText(m.id)], before)
    assert.deepEqual((await msg(m.id)).content.learn.state, 'draft')
    const s = await api(learnUrl(m.id, '/save'), d)
    assert.deepEqual([s.status, s.skill], [200, skillName(name)], JSON.stringify(s))
  }))
it('LW-75 늦게 깨어난 옛 저장은 아무것도 쓰지 않고, 새 저장이 끝까지 간다', () => beating(3_600_000, async () => {
  const { m } = await raisedAnswer(await room()), g = gate(), h = gate()
  W = W0(); W.draft = () => ({ ...GOOD, name: '두 번 저장한 방식' })
  const d = await drafted(m.id)
  const waits = [g.p, h.p]
  W.wait = (key) => (key === 'try' ? waits.shift() : null)
  const old = api(learnUrl(m.id, '/save'), { ...d, body: `${d.body}\n- 옛 저장` })
  await until(() => waits.length === 1); await at(m.id, 'check'); await age(m.id)
  const now = api(learnUrl(m.id, '/save'), { ...d, body: `${d.body}\n- 새 저장` })
  await until(() => waits.length === 0)
  // 옛 저장이 먼저 끝나도 새 저장은 저장하는 중 그대로다
  g.open(); assert.notEqual((await old).status, 200)
  assert.deepEqual([(await row(m.id)).state, (await row(m.id)).tries], ['saving', 3])
  assert.equal((await q('select 1 from pro_learned_ways where tenant_id=$1 and msg_id=$2', [T, m.id])).length, 0)
  h.open(); const s = await now
  assert.equal(s.status, 200, JSON.stringify(s))
  assert.match(await textOf(s.skill), /새 저장/)
  assert.deepEqual([(await wayOf(s.skill)).versions.length, (await row(m.id)).state, (await casesOf(s.skill)).length], [1, 'saved', 1])
}))
it('LW-76 만드는 중에 버리면 더는 모델을 부르지 않고, 초안도 사례도 남지 않는다', () => beating(40, async () => {
  const { m } = await raisedAnswer(await room()), g = gate()
  W = W0(); W.wait = (key) => (key === 'decide' ? g.p : null)
  const r = await inT(() => LW.makeDraft(me, m.id))
  await until(() => W.calls.some((c) => c.key === 'decide'))
  await api(learnUrl(m.id), { answer: 'no' }); await sleep(200)
  const n = W.calls.length + W.prompts.length
  g.open(); await r.done
  assert.deepEqual([W.calls.length + W.prompts.length, await row(m.id), await caseText(m.id), (await msg(m.id)).content.learn.state], [n, undefined, [], 'declined'])
}))
it('LW-77 상위 방식 살펴보기도 살아 있으면 하나만 돌고, 늦게 깨어난 옛 것은 새 제안을 바꾸지 못한다', async () => {
  const a = (await kept('오래 보는 짝 하나')).skill, b = (await kept('오래 보는 짝 둘')).skill, [x, y] = [a, b].sort()
  await q(`delete from pro_learned_links where tenant_id=$1`, [T])
  const [l] = await q(`insert into pro_learned_links (tenant_id, user_id, a, b, times) values ($1,$2,$3,$4,3) returning id`, [T, me.id, x, y])
  const late = () => q(`update pro_learned_links set updated_at=now() - interval '11 minutes' where id=$1`, [l.id]), link = async () => (await q('select state, name, tries from pro_learned_links where id=$1', [l.id]))[0]
  const g = gate(), guide = (name) => ({ do: 'link', why: '늘 이어서 써요', name, when: '짝을 볼 때', rules: [`하나면 → '${a}'`, `둘이면 → '${b}'`] })
  W = W0(); W.tie = () => guide('짝 안내')
  let first = true
  W.wait = async (key) => { if (key !== 'tie' || !first) return null; first = false; await g.p; return { do: 'none', why: '옛 판단' } }
  W.pick = (line, names) => names.find((n) => line.includes(`${n[2]} 일`))?.[1] || null
  let old
  await beating(40, async () => {
    old = inT(() => LW.tieNext())
    await until(() => !first); await late(); await sleep(200)
    assert.equal(await inT(() => LW.tieNext()), null, '살아 있는 것은 이어받지 않는다')
  })
  // (그 서버가 멈춘 줄 알고 다른 서버가 이어받아 살펴보는 중이다)
  await q(`update pro_learned_links set tries=2, updated_at=now() where id=$1`, [l.id])
  g.open(); await old
  assert.deepEqual(await link(), { state: 'making', name: null, tries: 2 })
})
it('LW-79 오늘 횟수를 다 쓴 사람의 짝은 기다리다가 다음 날 살펴보고, 다른 사람의 짝은 오늘 살펴본다', async () => {
  const C = await import('../lib/learned/cases.js'), [d1, d2] = ['2020-04-01', '2020-04-02']
  await q('delete from pro_learned_links where tenant_id=$1', [T])
  const pair = async (who, k) => {
    for (const x of [`${k}-하나`, `${k}-둘`]) await q('insert into pro_learned_ways (tenant_id, skill, user_id) values ($1,$2,$3)', [T, x, who.id])
    await q(`insert into pro_learned_links (tenant_id, user_id, a, b, times, created_at) values ($1,$2,$3,$4,3, now() - $5::interval)`, [T, who.id, `${k}-둘`, `${k}-하나`, who === me ? '2 hours' : '1 hour'])
  }
  await pair(me, '내-짝'); await pair(other, '남의-짝')
  try {
    await inT(async () => {
      for (let i = 0; i < 2; i++) assert.equal(await C.takeDay(6, me.id, d1), true)
      assert.equal((await C.claimLink(6, d1)).user_id, other.id, '먼저 생긴 내 짝이 막지 않는다')
      assert.equal(await C.claimLink(6, d1), null)
      assert.equal((await C.claimLink(6, d2)).user_id, me.id)
    })
  } finally { await q(`delete from pro_learned_links where tenant_id=$1`, [T]); await q(`delete from pro_learned_days where tenant_id=$1`, [T]); await q(`delete from pro_learned_ways where tenant_id=$1 and skill like '%-짝-%'`, [T]) }
})
