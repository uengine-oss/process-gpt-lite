// 요일은 날짜로 계산(change weekday-from-date) — 실제 DB · 실제 Express 라우트(로그인만 헤더 대역) · 실제 턴(lib/agent.js runTurn), 모델 · 판정 ·
// deepagents 는 가짜. 스펙 openspec/changes/weekday-from-date/specs/date-weekday · project-room. 사람 · 교육 이름은 지어낸 것이다(정하윤).
//   WD-I-01 에이전트로 가는 턴의 메시지에 달력(오늘 · 날짜별 요일 · 「날짜를 따른다」) — 스킬을 만드는 턴에는 없다
//   WD-I-02 앞단 라우터의 지금 시각에 요일
//   WD-I-03 잘못 적힌 요일로 채운 마일스톤: 날짜로 계산한 요일 · 칩 끝의 알림 · 모델 입력에 12달 달력
//   WD-I-04 요일이 맞거나 없으면 알리지 않는다
//   WD-I-05 말로 고치기(사람의 말에 적힌 틀린 요일 → 알림) · 패널에서 날짜를 고치면 지움(칩에 알림 없음) · 되돌리면 돌아온다
// Run: cd server && node --test --test-concurrency=1 --test-timeout=180000 test/weekdayFromDate.integration.test.js  (needs the local Supabase)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'

const ROOT = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-weekday-'))
const TENANT = `weekday-test-${crypto.randomBytes(3).toString('hex')}`

const roomJudged = []
const judgeServer = await new Promise((r) => {
  const s = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      const b = JSON.parse(raw || '{}')
      const room = (b.options || []).some((o) => o.key === 'set_rule')
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ probabilities: room ? roomJudged.shift() || { other: 1 } : { [(b.options || []).at(-1)?.key || 'other']: 1 }, model: 'scripted' }))
    })
  })
  s.listen(0, '127.0.0.1', () => r(s))
})

delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_FOLDERS_ROOT = path.join(ROOT, 'folders')
process.env.PRO_ONTOLOGY_BOLT_URL = ''
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_MEMENTO_URL = 'http://127.0.0.1:9'
process.env.PRO_JUDGE_URL = `http://127.0.0.1:${judgeServer.address().port}/judge`
process.env.PRO_JUDGE_LLM = '0'
process.env.PRO_DEEPAGENTS_URL = 'https://deepagents.fake.example'
process.env.PRO_LLM_BASE_URL = 'https://llm.fake.example/v1'
process.env.PRO_LLM_API_KEY = 'test'
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_LLM_MODEL = 'fake'
process.env.PRO_LLM_FAST_MODEL = 'fake'
process.env.PRO_TZ = 'Asia/Seoul'

const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const PMS = await import('../lib/projectMilestones.js')
const DC = await import('../lib/dayCalendar.js')
const db = await q('select 1 from pro_threads limit 1').then(() => true, () => false)

const TODAY = PMS.today()
const D = (n) => PMS.addDays(TODAY, n)
const ko = (day) => { const [, m, d] = day.split('-').map(Number); return `${m}월 ${d}일` }
const KO = ['일', '월', '화', '수', '목', '금', '토']
// a weekday that the day does not have (the day before's)
const wrong = (day) => (DC.weekdayIndex(day) + 6) % 7
// this month's calendar line, as the server writes it
const thisMonth = () => DC.monthLines({ before: 0, after: 0, en: false })[0]

// ---- the fake model and deepagents ----
const real = globalThis.fetch
const enc = new TextEncoder()
const json = (v) => new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } })
const msk = await PMS.milestoneSkill()
const modeOf = (sys) => ['fill', 'update', 'say'].find((k) => sys === msk.prompts[k] || sys === msk.prompts[`${k}-en`])
const llm = { fill: [], update: [], say: [], router: [] }
const script = { fill: [], update: [], say: [] }
const streams = []
async function fakeLlm(b) {
  const sys = String(b.messages?.[0]?.content || '')
  const user = String(b.messages?.at(-1)?.content || '')
  const answer = (content) => json({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] })
  if (b.logprobs) {
    const text = (b.messages || []).map((m) => m.content).join('\n')
    const letter = [...text.matchAll(/^([A-Z])\) /gm)].map((m) => m[1]).at(-1) || 'A'
    return json({ choices: [{ message: { content: letter }, logprobs: { content: [{ token: letter, logprob: Math.log(0.95), top_logprobs: [{ token: letter, logprob: Math.log(0.95) }] }] } }] })
  }
  const mode = modeOf(sys)
  if (mode) {
    llm[mode].push({ user })
    return answer(JSON.stringify(script[mode].shift() || { add: [], change: [], remove: [], work: false, none: true }))
  }
  if (sys.includes('what you understood and how the work will go')) return answer(JSON.stringify({ understood: '요청을 살펴볼게요.', steps: ['읽기'], tier: 'light', certainty: 'sure', memory: false, dates: false }))
  if (b.tools?.length) { llm.router.push({ sys }); return answer('DELEGATE') }
  return answer(b.response_format ? '{}' : 'OK')
}
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.llm.baseUrl)) return fakeLlm(opts.body ? JSON.parse(opts.body) : {})
  if (u.startsWith(config.deepagentsUrl)) {
    const body = opts.body ? JSON.parse(opts.body) : {}
    if (u.endsWith('/chat/stream')) {
      let ctl
      const h = { body, closed: false }
      const rs = new ReadableStream({ start(c) { ctl = c } })
      h.push = (event, data) => ctl.enqueue(enc.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`))
      h.end = () => { if (!h.closed) { h.closed = true; ctl.close() } }
      opts.signal?.addEventListener('abort', () => { if (!h.closed) { h.closed = true; ctl.error(Object.assign(new Error('aborted'), { name: 'AbortError' })) } })
      if (body.conversation_id) h.push('metadata', { conversation_id: body.conversation_id })
      streams.push(h)
      return new Response(rs, { headers: { 'Content-Type': 'text/event-stream' } })
    }
    return json(u.endsWith('/chat/stop') ? { stopped: false } : [])
  }
  if (/\/servers$|\/bindings$|\/skills\?/.test(u)) return json([])
  return real(url, opts)
}
const until = async (fn, ms = 8000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return v; await new Promise((r) => setTimeout(r, 30)) } }

const { runTurn } = await import('../lib/agent.js')
const { mainThread } = await import('../lib/store.js')

const users = [], closers = []
after(async () => {
  for (const c of closers) c()
  judgeServer.close()
  globalThis.fetch = real
  await Promise.allSettled([...(PMS._test?.filling?.values?.() || [])])
  if (db) {
    for (const u of users) {
      await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
      await q('delete from pro_thread_folders where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
      for (const t of ['pro_threads', 'pro_actions', 'pro_team_members', 'pro_profile', 'pro_followups']) await q(`delete from ${t} where user_id=$1`, [u.id]).catch(() => {})
      await q('delete from context_threads where user_id like $1', [`${u.id}%`]).catch(() => {})
      await q('delete from users where id=$1', [u.id]).catch(() => {})
    }
    await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  }
  await pool.end()
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology().catch(() => {})
  await fs.rm(ROOT, { recursive: true, force: true })
})

async function person(name) {
  const id = crypto.randomUUID()
  const u = { id, email: `pro-wd-${id.slice(0, 8)}@lite.example`, name }
  users.push(u)
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)`, [id, u.email, `pgpt-${id.slice(0, 6)}`, TENANT])
  await q(`insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing`, [id, name, u.email])
  await q(`insert into pro_team_members(tenant_id,user_id,added_by) values ($1,$2,$2) on conflict do nothing`, [TENANT, id])
  return u
}
let base = null
async function call(u, method, p, body) {
  if (!base) {
    const express = (await import('express')).default
    const { projectMilestoneRoutes } = await import('../routes/projectMilestones.js')
    const app = express()
    app.use(express.json())
    const auth = (req, res, next) => {
      const me = users.find((x) => x.id === req.headers['x-test-user'])
      if (!me) return res.status(401).json({ error: 'unauthorized' })
      req.user = { id: me.id, email: me.email, name: me.name }; req.session = { access_token: 'test' }; next()
    }
    app.use('/api', projectMilestoneRoutes(auth))
    const s = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
    closers.push(() => s.close())
    base = `http://127.0.0.1:${s.address().port}/api`
  }
  const r = await real(`${base}${p}`, { method, headers: { 'x-test-user': u.id, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const text = await r.text()
  let j = null
  try { j = JSON.parse(text) } catch { /* not json */ }
  return { status: r.status, body: j, text }
}
const msgs = (tid) => q('select id, role, kind, content, created_at from pro_messages where thread_id=$1 order by created_at, id', [tid])
const chips = async (tid) => (await msgs(tid)).filter((m) => m.kind === 'chip' && m.content?.milestoneChange)
const room = async (u, title) => (await q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning id`, [u.id, title]))[0].id
const say = (tid, role, text) => q(`insert into pro_messages(thread_id,role,kind,content) values ($1,$2,'text',$3) returning id`, [tid, role, { text }]).then((r) => r[0].id)
const items = async (u, tid) => (await PMS.rowOf(u.id, tid))?.list.items || []
const session = { access_token: 'test' }
let me = null
async function setup() {
  if (me) return me
  const { ensureTenantRow } = await import('../lib/tenant.js')
  await ensureTenantRow(TENANT).catch(() => {})
  me = await person('정하윤')
  return me
}
async function agentTurn(u, tid, text) {
  const n0 = streams.length
  const p = runTurn({ user: u, session, threadId: tid, text })
  const h = await until(() => streams[n0], 30000)
  assert.ok(h, '에이전트에게 간다')
  h.push('message', { type: 'token', content: '네.' }); h.end()
  await p
  return h
}

test('WD-I-01 · WD-I-02 에이전트로 가는 턴에 달력 · 라우터의 지금 시각에 요일 · 스킬을 만드는 턴에는 없다', { skip: !db && 'no database' }, async () => {
  const u = await setup()
  const t = await mainThread(u.id)
  const r0 = llm.router.length
  const h = await agentTurn(u, t.id, `사내 교육 ${ko(D(7))}(${KO[wrong(D(7))]})부터 3일 일정표 만들어 줘`)
  const m = h.body.message
  assert.ok(m.includes('[달력 — 서버가 날짜로 계산한 요일(회사 시간대)]'), '달력 머리')
  assert.ok(m.includes(`오늘: ${TODAY}(${DC.weekdayName(TODAY, false)}) · Asia/Seoul`), '오늘 · 요일 · 시간대')
  assert.ok(m.includes(thisMonth()), '이번 달 날짜별 요일')
  const [, mo, dd] = D(7).split('-').map(Number)
  assert.ok(m.split('\n').some((l) => l.startsWith(D(7).slice(0, 7)) && l.includes(` ${dd}(${DC.weekdayName(D(7), false)})`)), `${mo}월 ${dd}일의 요일`)
  assert.ok(m.includes((await DC.calendarSkill()).prompts.turn), '「날짜를 따른다」 지시(스킬 turn.md)')
  // the router: its 「지금」 has the weekday (a question that goes through it — the document request above went straight to the agent)
  await agentTurn(u, t.id, '다음 주 목요일에 무슨 일이 있었지?')
  assert.ok(llm.router.length > r0, '라우터를 거친다')
  const sys = llm.router.at(-1).sys
  const now = /지금 시각: ([^\n]+)/.exec(sys)?.[1] || ''
  assert.ok(now.includes(`(${DC.weekdayName(DC.todayOf(), false)})`), `라우터의 지금 시각: ${now}`)
  // a skill being authored: no calendar
  const h2 = await agentTurn(u, t.id, '교육 일정 정리 스킬 만들어 줘')
  assert.ok(!h2.body.message.includes('[달력'), '스킬을 만드는 턴에는 달력이 없다')
})

test('WD-I-03 · WD-I-04 잘못 적힌 요일로 채운 마일스톤: 날짜의 요일 · 칩 끝의 알림, 맞거나 없으면 알리지 않음', { skip: !db && 'no database' }, async () => {
  const u = await setup()
  const tid = await room(u, '사내 교육 준비')
  const a = D(7), b = D(9)
  await say(tid, 'user', `1차 교육은 ${ko(a)}(${KO[wrong(a)]})부터 ${ko(b)}(${KO[wrong(b)]})까지예요.`)
  await say(tid, 'user', `결과 보고는 ${ko(D(20))}(${KO[DC.weekdayIndex(D(20))]})이고, 설문 마감은 ${ko(D(15))}이에요.`)
  script.fill.push({ milestones: [
    { title: '1차 교육', date: a, end: b, kind: 'event', from: 'm1', confidence: 0.9, saidWeekday: wrong(a), saidEndWeekday: wrong(b) },
    { title: '결과 보고', date: D(20), end: null, kind: 'event', from: 'm2', confidence: 0.9, saidWeekday: DC.weekdayIndex(D(20)) },
    { title: '설문 마감', date: D(15), end: null, kind: 'due', from: 'm2', confidence: 0.9, saidWeekday: null },
  ] })
  const saved = await PMS.fill({ user: u, threadId: tid })
  assert.ok(saved)
  // what the model read: today and twelve months ahead of this one, and the instruction
  const read = llm.fill.at(-1).user
  assert.ok(read.includes(`오늘: ${TODAY}(${DC.weekdayName(TODAY, false)})`) && read.includes(thisMonth()), '달력')
  const ahead = DC.monthLines({ before: 0, after: 12, en: false }).at(-1).slice(0, 7)
  assert.ok(read.includes(`${ahead} | `), `12달 뒤(${ahead})까지`)
  assert.ok(read.includes((await DC.calendarSkill()).prompts.read), '날짜 읽기 지시(스킬 read.md)')
  const list = await items(u, tid)
  const one = list.find((x) => x.title === '1차 교육')
  assert.deepEqual(one.said, { weekday: wrong(a), endWeekday: wrong(b) }, '어긋난 요일만 남는다')
  assert.equal(list.find((x) => x.title === '결과 보고').said, undefined, '맞으면 없다')
  assert.equal(list.find((x) => x.title === '설문 마감').said, undefined, '적힌 요일이 없으면 없다')
  const [chip] = await chips(tid)
  const [, am, ad] = a.split('-').map(Number)
  assert.ok(chip.content.text.startsWith('마일스톤을 채웠어요: '), chip.content.text)
  assert.ok(chip.content.text.endsWith(` · 글에는 (${KO[wrong(a)]})${'목금'.includes(KO[wrong(a)]) ? '으로' : '로'} 적혀 있었지만 ${am}. ${ad}.은 (${DC.weekdayName(a, false)})이에요`), chip.content.text)
  // the panel reads the same days with their own weekdays, and the written one
  const g = await call(u, 'GET', `/threads/${tid}/milestones`)
  assert.equal(g.status, 200, g.text)
  assert.deepEqual(g.body.items.find((x) => x.title === '1차 교육').said, { weekday: wrong(a), endWeekday: wrong(b) })
})

test('WD-I-05 말로 고치기의 틀린 요일 → 알림 · 패널에서 날짜를 고치면 지움 · 되돌리면 돌아온다', { skip: !db && 'no database' }, async () => {
  const u = await setup()
  const tid = await room(u, '결과 보고 준비')
  await say(tid, 'user', '보고 자료를 준비해요.')
  script.fill.push({ milestones: [] })
  await PMS.fill({ user: u, threadId: tid })
  const day = D(10)
  roomJudged.push({ set_rule: 0.02, plan: 0.03, milestone: 0.92, other: 0.03 })
  script.say.push({ add: [{ title: '결과 보고', date: day, end: null, kind: 'event', saidWeekday: wrong(day) }], change: [], remove: [], work: false, none: false })
  const r = await runTurn({ user: u, session, threadId: tid, text: `${ko(day)}(${KO[wrong(day)]})에 결과 보고 마일스톤에 넣어` })
  assert.equal(r.kind, 'chip', r.content?.text)
  const [, dm, dd] = day.split('-').map(Number)
  assert.ok(r.content.text.startsWith('마일스톤에 넣었어요: ') && r.content.text.includes(` · 글에는 (${KO[wrong(day)]})`) && r.content.text.endsWith(`${dm}. ${dd}.은 (${DC.weekdayName(day, false)})이에요`), r.content.text)
  const it = (await items(u, tid)).find((x) => x.title === '결과 보고')
  assert.deepEqual(it.said, { weekday: wrong(day) })
  // the panel: a new first day — gone, and no note on its chip
  const e = await call(u, 'PATCH', `/threads/${tid}/milestones/${it.id}`, { title: '결과 보고', date: D(11), end: null })
  assert.equal(e.status, 200, e.text)
  assert.equal(e.body.item.said, undefined, '패널에서 날짜를 고치면 지움')
  assert.ok(e.body.chip.content.text.startsWith('마일스톤을 고쳤어요: ') && !e.body.chip.content.text.includes('글에는'), e.body.chip.content.text)
  // only the name: kept (back to the day first, through undo)
  const back = await call(u, 'POST', `/threads/${tid}/milestones/revert`, { chipId: e.body.chip.id })
  assert.equal(back.status, 200, back.text)
  const again = (await items(u, tid)).find((x) => x.id === it.id)
  assert.equal(again.date, day)
  assert.deepEqual(again.said, { weekday: wrong(day) }, '되돌리면 적힌 요일도 돌아온다')
  const rn = await call(u, 'PATCH', `/threads/${tid}/milestones/${it.id}`, { title: '최종 결과 보고', date: day, end: null })
  assert.equal(rn.status, 200, rn.text)
  assert.deepEqual(rn.body.item.said, { weekday: wrong(day) }, '이름만 고치면 그대로')
})
