// 프로젝트에서 찾아낸 흐름 — 실제 DB · 실제 Express 라우트(로그인만 헤더 대역), 모델은 가짜(사건 번호를 읽고 원천별로 단계를 묶어 답한다).
// 2026-12-07 change project-process-preview: 프로젝트의 사건(마일스톤 · 참여 · 포크 · 인계 · 폴더 맡기기)에서 진행 흐름을 찾아 프로젝트 카드에
// 미리 보여 주고, 처음 찾았을 때 방에 한 번 알리고, 주인은 「틀로 저장」한다. 스펙 openspec/changes/project-process-preview/specs/project-room.
// 사람 · 프로젝트는 지어낸 것이다(pro-* 계정).
//   PF-I-01 사건이 모자라면 few(몇 개 더) · 원천이 하나뿐이어도 few · 모이면 뒤에서 찾고(finding) 찾으면 found — 모델은 역할만 읽고 이름은 읽지 않음 ·
//           단계 · 넘김 · BPMN · 방에 칩 한 번과 projectFlow 소식
//   PF-I-02 다시 찾기: 사건이 refreshEvents 개 늘기 전에는 모델을 부르지 않고, 늘면 다시 찾되 칩은 다시 달지 않음 · 인계(handover_events)도 사건 ·
//           흐름 행은 keepRows 개까지
//   PF-I-03 누가: 함께하는 사람은 읽기만(canSave 없음 · 틀로 저장 403 not_owner) · 모르는 사람 · 잘못된 번호 404 · 흐름 없으면 409 no_flow ·
//           주인의 틀로 저장(칩 · 다시 저장해도 하나) · 내 틀 목록
//   PF-I-04 실패: 모델 답이 JSON 이 아니면 쉬었다가(그동안 열어도 묻지 않음, rested) · 확신이 낮으면 흐름 없음, 같은 사건으로는 다시 묻지 않고
//           사건이 refreshEvents 개 늘면 다시
//   PF-I-05 폴더 맡기기 원천 없이도 돎 · 붙이면(registerSource) 상태 이름(맡김 · 반영 …)으로만 받음 · 모르는 상태는 버림 · 원천 하나가 실패해도 나머지로
//   PF-I-06 턴 뒤 살펴보기(checkSoon): 모자라면 부르지 않고, 모이면 찾음 · checkSeconds 안에는 다시 보지 않음
//   PF-I-07 이름은 모델에 가지 않음: 함께하는 사람이 고친 칩(「○○ 님이 …」) · 기본 이름의 포크(「○○의 작업본」)는 역할로 · 내보낸 사람은 주인의 일 ·
//           영어를 쓰는 함께하는 사람이 열어 찾아도 칩 · 단계 · 그림은 주인의 말(한국어)로
// Run: cd server && node --test --test-concurrency=1 --test-timeout=180000 test/projectFlow.integration.test.js  (needs the local Supabase)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const ROOT = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-flow-'))
const TENANT = `flow-test-${crypto.randomBytes(3).toString('hex')}`

delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_FOLDERS_ROOT = path.join(ROOT, 'folders')
process.env.PRO_ONTOLOGY_BOLT_URL = ''
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_MEMENTO_URL = 'http://127.0.0.1:9'
process.env.PRO_JUDGE_URL = 'http://127.0.0.1:9/judge'
process.env.PRO_JUDGE_LLM = '0'
process.env.PRO_DEEPAGENTS_URL = 'https://deepagents.fake.example'
process.env.PRO_LLM_BASE_URL = 'https://llm.fake.example/v1'
process.env.PRO_LLM_API_KEY = 'test'
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_LLM_MODEL = 'fake'
process.env.PRO_LLM_FAST_MODEL = 'fake'

const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const PF = await import('../lib/projectFlow.js')
const db = await q('select 1 from pro_threads limit 1').then(() => true, () => false)
const forks = db && await q(`select to_regclass('public.pro_project_forks') as t`).then((r) => r[0].t != null, () => false)
if (db) await q(`insert into tenants (id) values ($1) on conflict (id) do nothing`, [TENANT])

// ---- the fake model: reads the numbered events and groups them by what happened (a stand-in for the model's judgment) ----
const real = globalThis.fetch
const json = (v) => new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } })
const sk = await PF.flowSkill()
const isSteps = (sys) => sys === sk.prompts.steps || sys === sk.prompts['steps-en']
const GROUP = { milestone: '일정 잡기', member: '팀 꾸리기', fork: '작업 나눠 맡기', handover: '넘겨 맡기기', folder: '넘겨 맡기기' }
const sourceOfLabel = new Map(Object.entries(PF.STATES).flatMap(([s, states]) => states.map((st) => [PF.labelOf({ source: s, state: st }), s])))
const calls = []
const script = { raw: null, delay: 0, confidence: 0.9 }
function grouped(user) {
  const steps = new Map()
  for (const line of user.split('\n')) {
    const parts = line.split(' · ')
    if (!/^e\d+$/.test(parts[0])) continue
    const name = GROUP[sourceOfLabel.get(parts[3])]
    if (!name) continue
    if (!steps.has(name)) steps.set(name, [])
    steps.get(name).push(parts[0])
  }
  return { name: '교육 준비 진행', steps: [...steps].map(([name, events]) => ({ name, events })), confidence: script.confidence }
}
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.llm.baseUrl)) {
    const b = opts.body ? JSON.parse(opts.body) : {}
    const sys = String(b.messages?.[0]?.content || '')
    const user = String(b.messages?.at(-1)?.content || '')
    const answer = (content) => json({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] })
    if (!isSteps(sys)) return answer('{}')
    calls.push({ user, at: Date.now() })
    if (script.delay) await new Promise((r) => setTimeout(r, script.delay))
    return answer(script.raw != null ? script.raw : JSON.stringify(grouped(user)))
  }
  if (u.startsWith(config.deepagentsUrl) || /\/servers$|\/bindings$|\/skills\?/.test(u)) return json([])
  return real(url, opts)
}
const until = async (fn, ms = 8000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return v; await new Promise((r) => setTimeout(r, 30)) } }

const { subscribe } = await import('../lib/bus.js')

// ---- people, rooms, the routes ----
const users = [], closers = [], folders = []
after(async () => {
  for (const c of closers) c()
  globalThis.fetch = real
  await Promise.allSettled([...PF._test.finding.values()])
  if (db) {
    for (const f of folders) {
      await q(`delete from handover_events where artifact_refs @> jsonb_build_array(jsonb_build_object('folder_id', $1::text))`, [f]).catch(() => {})
      await q('delete from pro_folders where id=$1', [f]).catch(() => {})
    }
    for (const u of users) {
      if (forks) await q('delete from pro_project_forks where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
      await q('delete from pro_project_members where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
      await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
      for (const t of ['pro_threads', 'pro_team_members', 'pro_profile']) await q(`delete from ${t} where user_id=$1`, [u.id]).catch(() => {})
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
  const u = { id, email: `pro-flow-${id.slice(0, 8)}@lite.example`, name }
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
    const { projectFlowRoutes } = await import('../routes/projectFlow.js')
    const app = express()
    app.use(express.json())
    const auth = (req, res, next) => {
      const me = users.find((x) => x.id === req.headers['x-test-user'])
      if (!me) return res.status(401).json({ error: 'unauthorized' })
      req.user = { id: me.id, email: me.email, name: me.name }; req.session = { access_token: 'test' }; next()
    }
    app.use('/api', projectFlowRoutes(auth))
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
// (the times: an hour apart from a day ago, so the order is the order they were put in)
let clock = Date.now() - 24 * 3600_000
const tick = () => new Date((clock += 3600_000)).toISOString()
async function room(u, title) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title,created_at) values ($1,'project',$2,$3) returning id`, [u.id, title, new Date(clock - 3600_000).toISOString()])
  return t.id
}
const put = (tid, role, kind, content) => q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,$2,$3,$4,$5) returning id`, [tid, role, kind, content, tick()]).then((r) => r[0].id)
const milestone = (tid, kind, text, by) => put(tid, 'agent', 'chip', { icon: 'calendar', text, milestoneChange: { rowId: crypto.randomUUID(), prevId: null, kind, added: [], removed: [], changed: [], ...(by ? { who: by.id } : {}) }, ...(by ? { by: { id: by.id, name: by.name } } : {}) })
const invited = (tid, owner, ids) => put(tid, 'system', 'divider', { text: '초대', members: { event: 'invited', by: owner.id, ids } })
async function joined(tid, owner, m) {
  await q(`insert into pro_project_members(thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [tid, m.id, owner.id, TENANT])
  return put(tid, 'system', 'divider', { text: '참여', members: { event: 'joined', id: m.id } })
}
async function fork(tid, m, title, { requested = false, merged = null } = {}) {
  const made = tick()
  const req = requested ? tick() : null
  const mer = merged ? tick() : null
  await q(`insert into pro_project_forks(tenant_id, thread_id, conv, user_id, title, status, created_at, requested_at, merged_at, merged_by, updated_at)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [TENANT, tid, `conv-${crypto.randomBytes(4).toString('hex')}`, m.id, title, mer ? 'merged' : req ? 'requested' : 'working', made, req, mer, merged?.id || null, mer || req || made])
}
async function handover(tid, from, to, label) {
  const [f] = await q(`insert into pro_folders(tenant_id, slug, name, repo_path, settings) values ($1,$2,$3,$4,$5) returning id`,
    [TENANT, `flow-${crypto.randomBytes(4).toString('hex')}`, '교육 자료', path.join(ROOT, 'repo'), { project: String(tid) }])
  folders.push(String(f.id))
  const ref = [{ type: 'folder_variation', folder_id: String(f.id) }]
  await q(`insert into handover_events (tenant_id, case_id, origin_room_id, source, is_explicit, from_user_id, from_user_name, to_user_id, to_user_name, to_is_agent,
    activity_label, next_activity_label, artifact_refs, occurred_at) values ($1,$2,$2,'chat_handover',true,$3,$4,$5,$6,false,$7,$7,$8,$9)`,
    [TENANT, String(tid), from.id, from.name, to.id, to.name, label, JSON.stringify(ref), tick()])
}
const flowChips = async (tid) => (await q(`select content from pro_messages where thread_id=$1 and kind='chip' and (content ? 'projectFlowFound' or content ? 'projectFlowSaved') order by created_at`, [tid])).map((r) => r.content)
const flowRows = async (tid) => (await q(`select id from pro_messages where thread_id=$1 and kind='note' and content ? 'projectFlow'`, [tid])).length
const found = (u, tid) => until(async () => { const r = await call(u, 'GET', `/threads/${tid}/flow`); return r.body?.state === 'found' && !r.body.finding ? r : null })

// a project with its owner and one more: two milestone chips, an invite and a join, a fork asked to merge and merged — 7 events, 3 sources
async function project(title = '신입 교육 준비') {
  const owner = await person('주인 가')
  const member = await person('참여 나')
  const tid = await room(owner, title)
  await milestone(tid, 'fill', 'AI가 마일스톤 두 개를 채웠어요')
  await milestone(tid, 'add', '「교재 초안」을 더했어요', owner)
  return { owner, member, tid }
}
async function grow({ owner, member, tid }) {
  await invited(tid, owner, [member.id])
  await joined(tid, owner, member)
  if (forks) await fork(tid, member, '교재 초안 손보기', { requested: true, merged: owner })
  else { await milestone(tid, 'update', '마일스톤을 고쳤어요'); await milestone(tid, 'add', '「리허설」을 더했어요', owner); await milestone(tid, 'add', '「회고」를 더했어요', member) }
}

test('PF-I-01 모자라면 few · 원천 하나도 few · 모이면 뒤에서 찾고 found — 역할만 읽힘 · 단계 · 넘김 · BPMN · 칩 한 번 · 소식', { skip: !db && 'no database' }, async () => {
  const p = await project()
  const { owner, member, tid } = p
  const events = []
  subscribe(owner.id, { write: (line) => { const m = /^event: (.+)\ndata: (.+)\n/.exec(line); if (m) events.push({ type: m[1], data: JSON.parse(m[2]) }) } })

  const few = await call(owner, 'GET', `/threads/${tid}/flow`)
  assert.equal(few.status, 200)
  assert.equal(few.body.state, 'few')
  assert.equal(few.body.count, 2)
  assert.equal(few.body.need, 4)
  assert.equal(few.body.flow, null)
  assert.equal(calls.length, 0, '모자라면 모델을 부르지 않는다')

  // (enough events, but from one source only: still few — need 0, the line that asks for other kinds)
  for (let i = 0; i < 4; i++) await milestone(tid, 'add', `「점검 ${i + 1}」을 더했어요`, owner)
  const one = await call(owner, 'GET', `/threads/${tid}/flow`)
  assert.equal(one.body.state, 'few', '원천이 하나뿐이면 찾지 않는다 — 사건 수는 넘었으니 need 0')
  assert.equal(one.body.need, 0)
  assert.deepEqual(Object.keys(one.body.sources), ['milestone'])
  assert.equal(calls.length, 0)
  await q(`delete from pro_messages where thread_id=$1 and kind='chip' and content->>'text' like '「점검%'`, [tid])

  await grow(p)
  script.delay = 300
  const first = await call(owner, 'GET', `/threads/${tid}/flow`)
  assert.equal(first.body.state, 'finding', '모이면 뒤에서 찾는다')
  assert.equal(first.body.finding, true)
  assert.ok(first.body.count >= 6)
  const again = await call(owner, 'GET', `/threads/${tid}/flow`)
  assert.equal(again.body.state, 'finding')
  const done = await found(owner, tid)
  script.delay = 0
  assert.ok(done, '찾아낸 흐름이 저장된다')
  assert.equal(calls.length, 1, '찾는 동안 다시 열어도 모델은 한 번')

  // what the model read: numbered lines with roles — never a person's name or address
  const read = calls[0].user
  assert.match(read, /신입 교육 준비/)
  assert.match(read, /^e1 · /m)
  assert.ok(read.includes('주인') && read.includes('참여자') && read.includes('AI'), read)
  for (const x of [owner.name, member.name, owner.email, member.email, owner.id, member.id]) assert.ok(!read.includes(x), `모델에 ${x} 가 가지 않는다`)

  const f = done.body.flow
  const names = f.steps.map((s) => s.name)
  assert.deepEqual(names.slice(0, 2), ['일정 잡기', '팀 꾸리기'], '단계는 처음 일어난 때의 순서')
  if (forks) assert.ok(names.includes('작업 나눠 맡기'))
  assert.equal(f.first, f.steps[0].key)
  assert.ok(f.edges.some((e) => e.from === f.steps[0].key && e.to === f.steps[1].key), '넘김이 있다')
  assert.ok(f.steps.every((s) => PF.ROLES.includes(s.role) && s.n >= 1), '단계마다 역할 하나 · 사건 수')
  assert.match(f.xml, /<bpmn:startEvent/)
  assert.match(f.xml, /<bpmn:endEvent/)
  assert.match(f.xml, /일정 잡기/)
  assert.ok(f.xmlWide && f.xmlWide !== f.xml)
  assert.equal(f.name, '교육 준비 진행')
  assert.equal(done.body.canSave, true)
  assert.equal(done.body.mine, true)
  assert.equal(done.body.template, null)

  const chips = await flowChips(tid)
  assert.equal(chips.length, 1, '처음 찾았을 때 방에 한 번')
  assert.match(chips[0].text, /^이 프로젝트의 진행 흐름을 찾았어요: 일정 잡기 → 팀 꾸리기/)
  assert.equal(chips[0].projectFlowFound.steps, f.steps.length)
  assert.ok(events.some((e) => e.type === 'projectFlow' && e.data.threadId === tid), '방에 projectFlow 소식')
  assert.equal(await flowRows(tid), 1)
})

test('PF-I-02 다시 찾기: refreshEvents 개 늘기 전에는 부르지 않음 · 늘면 다시(칩은 한 번) · 인계도 사건 · keepRows', { skip: !db && 'no database' }, async () => {
  const p = await project('행사 준비')
  const { owner, member, tid } = p
  await grow(p)
  await call(owner, 'GET', `/threads/${tid}/flow`)
  await found(owner, tid)
  const n0 = calls.length

  await handover(tid, owner, member, '자료 검토')
  await handover(tid, member, owner, '최종 확인')
  const two = await call(owner, 'GET', `/threads/${tid}/flow`)
  assert.equal(two.body.state, 'found')
  assert.equal(two.body.finding, false, '두 개 늘었을 뿐 — 다시 찾지 않는다')
  assert.equal(two.body.sources.handover, 2, '인계(handover_events)도 사건')
  assert.equal(calls.length, n0)

  await milestone(tid, 'remove', '「예비일」을 뺐어요', owner)
  const three = await call(owner, 'GET', `/threads/${tid}/flow`)
  assert.equal(three.body.state, 'found', '다시 찾는 동안에도 앞의 흐름을 보여 준다')
  assert.equal(three.body.finding, true)
  const done = await until(async () => { const r = await call(owner, 'GET', `/threads/${tid}/flow`); return !r.body.finding && r.body.flow.count === three.body.count ? r : null })
  assert.ok(done)
  assert.equal(calls.length, n0 + 1)
  assert.ok(done.body.flow.steps.some((s) => s.name === '넘겨 맡기기'), '인계가 단계가 된다')
  const handed = calls.at(-1).user
  assert.ok(handed.includes('인계') && handed.includes('「자료 검토」'))
  assert.equal((await flowChips(tid)).length, 1, '두 번째 찾기에는 칩을 다시 달지 않는다')
  assert.equal(await flowRows(tid), 2)

  // only keepRows flow rows stay
  const t = (await q('select * from pro_threads where id=$1', [tid]))[0]
  for (let i = 0; i < 6; i++) { await milestone(tid, 'add', `「추가 ${i}」을 더했어요`, owner); await milestone(tid, 'add', `「추가 ${i}b」을 더했어요`, owner); await milestone(tid, 'add', `「추가 ${i}c」을 더했어요`, owner); await PF.findOnce(t, await PF.eventsOf(t)) }
  assert.equal(await flowRows(tid), PF.DEFAULTS.keepRows)
})

test('PF-I-03 누가: 함께하는 사람은 읽기만 · 모르는 사람 · 잘못된 번호 404 · 흐름 없으면 409 · 주인의 틀로 저장 · 다시 저장해도 하나 · 내 틀 목록', { skip: !db && 'no database' }, async () => {
  const p = await project('워크숍 준비')
  const { owner, member, tid } = p
  const stranger = await person('모르는 다')

  const none = await call(owner, 'POST', `/threads/${tid}/flow/template`, {})
  assert.equal(none.status, 409)
  assert.equal(none.body.code, 'no_flow')

  await grow(p)
  await call(owner, 'GET', `/threads/${tid}/flow`)
  await found(owner, tid)

  const seen = await call(member, 'GET', `/threads/${tid}/flow`)
  assert.equal(seen.status, 200, '함께하는 사람도 흐름을 본다')
  assert.equal(seen.body.state, 'found')
  assert.equal(seen.body.canSave, false)
  assert.equal(seen.body.mine, false)
  const no = await call(member, 'POST', `/threads/${tid}/flow/template`, {})
  assert.equal(no.status, 403)
  assert.equal(no.body.code, 'not_owner')
  assert.equal((await call(stranger, 'GET', `/threads/${tid}/flow`)).status, 404)
  assert.equal((await call(stranger, 'POST', `/threads/${tid}/flow/template`, {})).status, 404)
  assert.equal((await call(owner, 'GET', '/threads/not-a-room/flow')).status, 404)
  const [chat] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','그냥 대화') returning id`, [owner.id])
  assert.equal((await call(owner, 'GET', `/threads/${chat.id}/flow`)).status, 404, '프로젝트가 아닌 대화')

  const saved = await call(owner, 'POST', `/threads/${tid}/flow/template`, {})
  assert.equal(saved.status, 200)
  assert.equal(saved.body.template.name, '교육 준비 진행', '이름이 없으면 흐름의 이름')
  const chips = await flowChips(tid)
  assert.equal(chips.at(-1).projectFlowSaved.id, saved.body.template.id)
  assert.match(chips.at(-1).text, /^이 흐름을 틀로 저장했어요: 교육 준비 진행/)
  const after1 = await call(owner, 'GET', `/threads/${tid}/flow`)
  assert.equal(after1.body.template.id, saved.body.template.id)
  assert.equal((await call(member, 'GET', `/threads/${tid}/flow`)).body.template.name, '교육 준비 진행', '함께하는 사람도 저장된 것을 본다')

  const renamed = await call(owner, 'POST', `/threads/${tid}/flow/template`, { name: '  워크숍 준비 흐름  ' })
  assert.equal(renamed.body.template.name, '워크숍 준비 흐름')
  const tpl = await q(`select id from pro_messages where thread_id=$1 and kind='note' and content ? 'projectFlowTemplate'`, [tid])
  assert.equal(tpl.length, 1, '프로젝트마다 틀 하나')

  const mine = await call(owner, 'GET', '/project-flow/templates')
  const it = mine.body.templates.find((x) => x.from.threadId === tid)
  assert.ok(it)
  assert.equal(it.name, '워크숍 준비 흐름')
  assert.ok(it.steps.length >= 2 && it.steps.every((s) => s.name && s.role))
  assert.equal((await call(member, 'GET', '/project-flow/templates')).body.templates.length, 0, '남의 프로젝트의 틀은 내 목록에 없다')
})

test('PF-I-04 실패: JSON 이 아니면 쉬었다가(그동안 열어도 묻지 않음 · rested) · 확신이 낮아도 흐름 없음', { skip: !db && 'no database' }, async () => {
  const p = await project('세미나 준비')
  const { owner, tid } = p
  await grow(p)
  const n0 = calls.length
  script.raw = '흐름을 모르겠어요'
  const r = await call(owner, 'GET', `/threads/${tid}/flow`)
  assert.equal(r.body.state, 'finding')
  const rested = await until(async () => { const x = await call(owner, 'GET', `/threads/${tid}/flow`); return x.body.state === 'rested' ? x : null })
  assert.ok(rested, '실패하면 rested')
  assert.equal(rested.body.flow, null)
  assert.equal(calls.length, n0 + 1)
  await call(owner, 'GET', `/threads/${tid}/flow`)
  assert.equal(calls.length, n0 + 1, '쉬는 동안 다시 묻지 않는다')
  assert.equal((await flowChips(tid)).length, 0)

  // rested over; the model unsure (confidence under minConfidence): no flow either — and not asked again for the same events
  script.raw = null
  script.confidence = 0.2
  PF._test.failedUntil.delete(tid)
  await call(owner, 'GET', `/threads/${tid}/flow`)
  await until(async () => (await call(owner, 'GET', `/threads/${tid}/flow`)).body.state === 'rested')
  assert.equal(calls.length, n0 + 2)
  assert.equal(await flowRows(tid), 0, '확신이 낮으면 저장하지 않는다')
  assert.ok(!PF._test.failedUntil.has(tid), '답은 왔으니 쉬지 않고')
  await call(owner, 'GET', `/threads/${tid}/flow`)
  assert.equal(calls.length, n0 + 2, '같은 사건으로는 다시 묻지 않는다')

  // refreshEvents more events: asked again
  script.confidence = 0.9
  for (const x of ['가', '나', '다']) await milestone(tid, 'add', `「점검 ${x}」을 더했어요`, owner)
  await call(owner, 'GET', `/threads/${tid}/flow`)
  assert.ok(await found(owner, tid), '사건이 늘면 다시 찾는다')
  assert.equal(calls.length, n0 + 3)
})

test('PF-I-05 폴더 맡기기 원천 없이도 돎 · 붙이면 상태 이름으로만 · 모르는 상태 버림 · 원천 하나가 실패해도 나머지로', { skip: !db && 'no database' }, async () => {
  assert.equal(PF._test.plugged.size, 0, '이 변경은 폴더 맡기기 원천을 스스로 붙이지 않는다')
  const p = await project('교재 개편')
  const { owner, member, tid } = p
  await grow(p)
  const t = (await q('select * from pro_threads where id=$1', [tid]))[0]
  const plain = await PF.eventsOf(t)
  assert.ok(!plain.some((e) => e.source === 'folder'))
  assert.ok(PF.enough(plain), '폴더 원천 없이도 충분하다')

  const at = (h) => new Date(Date.now() - h * 3600_000).toISOString()
  const off = PF.registerSource('folder', async ({ thread }) => {
    assert.equal(thread.id, tid)
    return [
      { state: '맡김', at: at(3), actor: { id: owner.id, name: owner.name }, to: { id: member.id }, subject: '교재 폴더' },
      { state: '받음', at: at(2.5), actor: { id: member.id } },
      { state: '반영', at: at(2), actor: { id: owner.id }, subject: '교재 폴더' },
      { state: '되돌림', at: at(1.5), actor: { id: owner.id } },
      { state: 'approved-maybe', at: at(1), actor: { id: owner.id } },
      { state: '맡김', at: 'not a time' },
    ]
  })
  try {
    const evs = await PF.eventsOf(t)
    const fold = evs.filter((e) => e.source === 'folder')
    assert.deepEqual(fold.map((e) => e.state), ['handed', 'accepted', 'applied', 'reverted'], '상태 이름만 받고, 모르는 상태 · 때 없는 사건은 버린다')
    assert.deepEqual(fold.map((e) => e.role), ['owner', 'member', 'owner', 'owner'])
    await call(owner, 'GET', `/threads/${tid}/flow`)
    const done = await found(owner, tid)
    assert.ok(done.body.sources.folder === 4)
    const read = calls.at(-1).user
    assert.ok(read.includes('폴더 맡김') && read.includes('맡긴 폴더 반영'))
    assert.ok(!read.includes(owner.name))
  } finally { off() }
  assert.equal(PF._test.plugged.size, 0, '떼면 없어진다')
  assert.throws(() => PF.registerSource('mail', () => []), /unknown source/)

  // a source that fails is left out; the rest still count
  const off2 = PF.registerSource('folder', async () => { throw new Error('폴더 원천 고장') })
  try {
    const evs = await PF.eventsOf(t)
    assert.ok(evs.length >= 6 && !evs.some((e) => e.source === 'folder'))
  } finally { off2() }
})

test('PF-I-06 턴 뒤 살펴보기: 모자라면 부르지 않음 · 모이면 찾음 · checkSeconds 안에는 다시 보지 않음', { skip: !db && 'no database' }, async () => {
  const p = await project('교육 운영')
  const { owner, tid } = p
  const n0 = calls.length
  assert.equal(await PF.checkSoon({ threadId: tid }), null, '사건이 모자라면 찾지 않는다')
  await grow(p)
  assert.equal(await PF.checkSoon({ threadId: tid }), null, 'checkSeconds 안에는 다시 보지 않는다')
  PF._test.looked.delete(tid)
  const saved = await PF.checkSoon({ threadId: tid })
  assert.ok(saved?.flow?.steps?.length >= 2)
  assert.equal(calls.length, n0 + 1)
  assert.equal((await flowChips(tid)).length, 1)
  assert.equal(await PF.checkSoon({ threadId: 'nope' }), null)
  const got = await call(owner, 'GET', `/threads/${tid}/flow`)
  assert.equal(got.body.state, 'found')
  assert.equal(got.body.finding, false)
})

test('PF-I-07 이름은 모델에 가지 않음 · 내보낸 사람은 주인의 일 · 영어를 쓰는 함께하는 사람이 열어도 주인의 말로', { skip: !db && 'no database' }, async () => {
  const owner = await person('정하윤')
  const member = await person('서하린')
  const gone = await person('윤지후')
  const tid = await room(owner, '사내 교육 준비')
  await milestone(tid, 'fill', 'AI가 마일스톤 두 개를 채웠어요')
  await invited(tid, owner, [member.id, gone.id])
  await joined(tid, owner, member)
  await milestone(tid, 'add', `${member.name} 님이 마일스톤을 더했어요: 실습 자료 마감`, member)
  await put(tid, 'system', 'divider', { text: '내보냄', members: { event: 'removed', id: gone.id, by: owner.id } })
  if (forks) await fork(tid, member, `${member.name}의 작업본`, { requested: true, merged: owner })
  else for (const x of ['가', '나', '다']) await milestone(tid, 'add', `${member.name} 님이 「${x}」을 더했어요`, member)
  const english = await q(`update pro_profile set lang='en' where user_id=$1`, [member.id]).then(() => true, () => false)

  const r = await call(member, 'GET', `/threads/${tid}/flow`)
  assert.equal(r.status, 200)
  assert.equal(r.body.state, 'finding', '함께하는 사람이 열어도 찾는다')
  const done = await found(member, tid)
  assert.ok(done)
  const read = calls.at(-1).user
  for (const x of [owner.name, member.name, gone.name, member.email]) assert.ok(!read.includes(x), `모델에 ${x} 가 가지 않는다:\n${read}`)
  assert.ok(read.includes('참여자 님이 마일스톤을 더했어요'), read)
  if (forks) assert.ok(read.includes('「참여자의 작업본」'), read)
  const t = (await q('select * from pro_threads where id=$1', [tid]))[0]
  const out = (await PF.eventsOf(t)).find((e) => e.source === 'member' && e.state === 'left')
  assert.equal(out.role, 'owner', '내보낸 것은 주인의 일')
  if (english) {
    assert.match(read, /^e1 · .* · (AI|주인|참여자) · /m, '사건 줄은 주인의 말(한국어)로')
    const [chip] = await flowChips(tid)
    assert.match(chip.text, /^이 프로젝트의 진행 흐름을 찾았어요: /)
    assert.match(done.body.flow.xml, /주인|참여자/)
  }
})
