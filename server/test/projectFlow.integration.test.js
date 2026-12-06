// 프로젝트에서 찾아낸 흐름 — 실제 DB · 실제 Express 라우트(로그인만 헤더 대역). 모델은 부르지 않는다(부르면 실패하는 가짜 주소).
// 2026-12-07 change project-process-preview(피드백 뒤 범위): 이미 있는 프로젝트 마이닝(handover_events 의 건 `project:<방>` — projectMining.js
// recordTurn)과 마일스톤 · 참여 · 포크 · 인계 · 폴더 맡기기를 어댑터로 마이닝 입력 꼴로 바꿔, 회사 지도의 셈과 그림으로 보여 준다. 저장하지
// 않는다. 「프로세스 지도로 보내기」는 이미 있는 sendByWords 를 부른다. 사람 · 프로젝트는 지어낸 것이다(pro-* 계정).
//   PF-I-01 모자라면 few(몇 개 더) · 원천이 하나뿐이어도 few · 모이면 found — 프로젝트에서 한 일(건 project:<방>)이 단계로 · 역할 · BPMN 은
//           물을 때만(?bpmn=1) · 모델 호출 없음 · 방에 남는 행 없음
//   PF-I-02 일 이름은 회사 지도가 맞춘 이름(pro_onto_labels)을 그대로, 맞춘 적 없으면 기록된 이름 · 다른 회사의 같은 건 번호 행은 읽지 않음
//   PF-I-03 누가: 함께하는 사람은 읽기만(canSend 없음 · 보내기 403 not_owner) · 모르는 사람 · 잘못된 번호 404 · 주인의 보내기는 이미 있는
//           「프로세스 지도로 보내기」(sendByWords)가 방에 답함
//   PF-I-04 폴더 맡기기 원천 없이도 돎 · 붙이면(registerSource) 상태 이름(맡김 · 반영 …)으로만 받음 · 모르는 상태는 버림 · 원천 하나가 실패해도
//           나머지로 · 프로젝트 폴더의 인계도 사건
//   PF-I-05 참여 기록(방의 사람 구분선): 나간 사람은 그 사람의 일, 내보낸 것은 주인의 일, 팀에서 빠진 것은 그 사람의 일 · 나가도 참여는 남음 ·
//           지난 마일스톤 날짜는 일정 · 에이전트가 한 일이 없으면 보내기 단추 없음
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
const PMI = await import('../lib/projectMining.js')
const { hashOf } = await import('../lib/ontology/names.js')
const db = await q('select 1 from pro_threads limit 1').then(() => true, () => false)
const forks = db && await q(`select to_regclass('public.pro_project_forks') as t`).then((r) => r[0].t != null, () => false)
if (db) await q(`insert into tenants (id) values ($1) on conflict (id) do nothing`, [TENANT])

// ---- no model is called here: a call to it is counted (and answered with nothing) ----
const real = globalThis.fetch
const json = (v) => new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } })
const llmCalls = []
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.llm.baseUrl)) { llmCalls.push(u); return json({ choices: [{ message: { role: 'assistant', content: '{}' }, finish_reason: 'stop' }] }) }
  if (u.startsWith(config.deepagentsUrl) || /\/servers$|\/bindings$|\/skills\?/.test(u)) return json([])
  return real(url, opts)
}

// ---- people, rooms, the routes ----
const users = [], closers = [], folders = [], cases = []
after(async () => {
  for (const c of closers) c()
  globalThis.fetch = real
  if (db) {
    for (const c of cases) await q('delete from handover_events where case_id=$1', [c]).catch(() => {})
    await q('delete from pro_onto_labels where tenant_id=$1', [TENANT]).catch(() => {})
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
let clock = Date.now() - 48 * 3600_000
const tick = () => new Date((clock += 3600_000)).toISOString()
async function room(u, title) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title,created_at) values ($1,'project',$2,$3) returning id`, [u.id, title, new Date(clock - 3600_000).toISOString()])
  return t.id
}
const put = (tid, role, kind, content, when = tick()) => q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,$2,$3,$4,$5) returning id`, [tid, role, kind, content, when]).then((r) => r[0].id)
// a milestone change as projectMilestones.js keeps it (a note row: the list and what changed)
const milestone = (tid, kind, by = 'assistant', items = []) => { const when = tick(); return put(tid, 'system', 'note', { projectMilestones: { v: 1, items, change: { kind, by, at: when, text: kind } } }, when) }
// the room's lines as projectMembers.js writes them (content.members), and the member's row (who may open the room)
async function invite(tid, owner, m) {
  await q(`insert into pro_project_members(thread_id, user_id, state, invited_by, invited_at, tenant_id) values ($1,$2,'invited',$3,$4,$5)`, [tid, m.id, owner.id, tick(), TENANT])
  await put(tid, 'system', 'divider', { text: '초대', members: { event: 'invited', by: owner.id, ids: [m.id] } })
}
async function answer(tid, m, event, extra = {}) {
  const state = { joined: 'accepted', left: 'left', removed: 'removed' }[event]
  await q(`update pro_project_members set state=$3, answered_at=$4 where thread_id=$1 and user_id=$2`, [tid, m.id, state, tick()])
  await put(tid, 'system', 'divider', { text: event, members: { event, id: m.id, ...extra } })
}
async function fork(tid, m, title, { requested = false, merged = null } = {}) {
  const made = tick()
  const req = requested ? tick() : null
  const mer = merged ? tick() : null
  await q(`insert into pro_project_forks(tenant_id, thread_id, conv, user_id, title, status, created_at, requested_at, merged_at, merged_by, updated_at)
    values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11)`, [TENANT, tid, `conv-${crypto.randomBytes(4).toString('hex')}`, m.id, title, mer ? 'merged' : req ? 'requested' : 'working', made, req, mer, merged?.id || null, mer || req || made])
}
// the project's work as the mining records it (projectMining.js rowOf — a step the person's agent finished)
async function work(tid, owner, label, { tenant = TENANT } = {}) {
  const caseId = PMI.caseOfProject(tid)
  if (!cases.includes(caseId)) cases.push(caseId)
  const r = PMI.rowOf({ label, at: tick(), msg: crypto.randomUUID(), step: 1 }, { caseId, threadId: tid, agent: { id: owner.id, name: 'agent' }, by: owner.id, ok: false })
  await q(`insert into handover_events (tenant_id, case_id, origin_room_id, source, is_explicit, from_user_id, from_user_name, from_is_agent, to_user_id, to_user_name, to_is_agent,
    agent_orch, activity_label, next_activity_label, norm_activity_label, reason, artifact_refs, trigger_message_uuid, occurred_at)
    values ($1,$2,$2,$3,false,$4,$5,true,$4,$5,true,$6,$7,$7,$7,$8,$9,$10,$11)`,
    [tenant, caseId, r.source, r.from_user_id, r.from_user_name, r.agent_orch, label, r.reason, JSON.stringify(r.artifact_refs), `${r.trigger_message_uuid}:${crypto.randomBytes(3).toString('hex')}`, r.occurred_at])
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
const read = (u, tid) => call(u, 'GET', `/threads/${tid}/flow`)
const roomRows = async (tid) => (await q(`select kind, content from pro_messages where thread_id=$1 and (content ? 'projectFlow' or content ? 'projectFlowFound' or content ? 'projectFlowTemplate')`, [tid])).length

// a project with its owner and one more: the AI filled the milestones and the owner added one — 2 events, 1 source
async function project(title = '신입 교육 준비') {
  const owner = await person('주인 가')
  const member = await person('참여 나')
  const tid = await room(owner, title)
  await milestone(tid, 'fill')
  await milestone(tid, 'add', 'person')
  return { owner, member, tid }
}
// … then an invite and a join, the agent's work (two steps the mining recorded), a fork asked to merge and merged
async function grow({ owner, member, tid }) {
  await invite(tid, owner, member)
  await answer(tid, member, 'joined')
  await work(tid, owner, '교재 초안 작성')
  await work(tid, owner, '실습 자료 정리')
  if (forks) await fork(tid, member, '교재 초안 손보기', { requested: true, merged: owner })
}

test('PF-I-01 모자라면 few · 원천 하나도 few · 모이면 found — 프로젝트 마이닝의 일이 단계로 · 역할 · BPMN · 모델 호출 없음 · 남는 행 없음', { skip: !db && 'no database' }, async () => {
  const p = await project()
  const { owner, tid } = p
  const few = await read(owner, tid)
  assert.equal(few.status, 200)
  assert.equal(few.body.state, 'few')
  assert.equal(few.body.count, 2)
  assert.equal(few.body.need, 4)
  assert.equal(few.body.steps, undefined)
  assert.equal(few.body.canSend, false)

  // (enough events, but from one source only: still few — need 0)
  for (let i = 0; i < 4; i++) await milestone(tid, 'change', 'person')
  const one = await read(owner, tid)
  assert.equal(one.body.state, 'few')
  assert.equal(one.body.need, 0)
  assert.deepEqual(one.body.sources, { milestone: 6 })

  await grow(p)
  const r = await read(owner, tid)
  assert.equal(r.body.state, 'found')
  const names = r.body.steps.map((s) => [s.name, s.role])
  assert.deepEqual(names.slice(0, 4), [['AI가 마일스톤을 채움', 'ai'], ['마일스톤 더함', 'owner'], ['마일스톤 바꿈', 'owner'], ['사람 초대', 'owner']])
  assert.ok(names.some(([n, role]) => n === '교재 초안 작성' && role === 'ai'), '프로젝트 마이닝이 기록한 일이 단계로')
  assert.ok(names.some(([n, role]) => n === '참여' && role === 'member'))
  if (forks) assert.deepEqual(names.slice(-3), [['작업본 만듦', 'member'], ['병합 요청', 'member'], ['병합', 'owner']])
  assert.equal(r.body.count, forks ? 13 : 10)
  assert.equal(r.body.sources.work, 2)
  assert.equal(r.body.canSend, true)
  assert.equal(r.body.xml, undefined, '그림은 물을 때만')
  const drawn = await call(owner, 'GET', `/threads/${tid}/flow?bpmn=1`)
  for (const lane of ['AI', '주인', '참여자']) assert.match(drawn.body.xml, new RegExp(`<bpmn:lane id="[^"]+" name="${lane}"`))
  assert.match(drawn.body.xmlWide, /교재 초안 작성/)
  assert.equal(llmCalls.length, 0, '모델을 부르지 않는다')
  assert.equal(await roomRows(tid), 0, '방에 저장하는 행이 없다')
})

test('PF-I-02 일 이름은 회사 지도가 맞춘 이름 그대로 · 맞춘 적 없으면 기록된 이름 · 다른 회사의 같은 건 번호 행은 읽지 않음', { skip: !db && 'no database' }, async () => {
  const p = await project('워크숍 준비')
  const { owner, tid } = p
  await grow(p)
  // the map has matched 「실습 자료 정리」 to the company's name 「교육 자료 정리」 (names.js — pro_onto_labels)
  await q(`insert into pro_onto_labels (tenant_id, raw_hash, raw, task, how, act) values ($1,$2,$3,$4,'alias','deliver')`, [TENANT, hashOf('실습 자료 정리'), '실습 자료 정리', '교육 자료 정리'])
  const other = `other-${crypto.randomBytes(3).toString('hex')}`
  await q(`insert into tenants (id) values ($1) on conflict (id) do nothing`, [other])
  try {
    await work(tid, owner, '다른 회사의 일', { tenant: other })
    const r = await read(owner, tid)
    const names = r.body.steps.map((s) => s.name)
    assert.ok(names.includes('교육 자료 정리'), names.join(' · '))
    assert.ok(!names.includes('실습 자료 정리'))
    assert.ok(names.includes('교재 초안 작성'), '맞춘 적 없는 이름은 그대로')
    assert.ok(!names.includes('다른 회사의 일'))
    assert.equal(llmCalls.length, 0)
  } finally {
    await q('delete from handover_events where tenant_id=$1', [other]).catch(() => {})
    await q('delete from tenants where id=$1', [other]).catch(() => {})
  }
})

test('PF-I-03 누가: 함께하는 사람은 읽기만 · 모르는 사람 · 잘못된 번호 404 · 주인의 보내기는 이미 있는 sendByWords', { skip: !db && 'no database' }, async () => {
  const p = await project('교재 개편')
  const { owner, member, tid } = p
  await grow(p)
  const stranger = await person('모르는 다')
  const m = await read(member, tid)
  assert.equal(m.status, 200)
  assert.equal(m.body.state, 'found')
  assert.equal(m.body.canSend, false)
  assert.deepEqual(m.body.steps, (await read(owner, tid)).body.steps)
  assert.equal((await read(stranger, tid)).status, 404)
  assert.equal((await call(owner, 'GET', '/threads/not-a-uuid/flow')).status, 404)

  const no = await call(member, 'POST', `/threads/${tid}/flow/send`, {})
  assert.equal(no.status, 403)
  assert.equal(no.body.code, 'not_owner')
  assert.equal((await call(stranger, 'POST', `/threads/${tid}/flow/send`, {})).status, 404)

  // the owner's 「프로세스 지도로 보내기」 is projectMining.js sendByWords: here the company map is not connected — it says so in the room
  const before = Date.now()
  const ok = await call(owner, 'POST', `/threads/${tid}/flow/send`, {})
  assert.equal(ok.status, 200)
  assert.equal(ok.body.ok, true)
  const said = await q(`select content from pro_messages where thread_id=$1 and kind='text' and role='agent' and created_at >= $2`, [tid, new Date(before - 1000).toISOString()])
  assert.equal(said.length, 1)
  assert.match(said[0].content.text, /프로세스 지도가 연결되어 있지 않아/)
  // and it still goes through the same function with a map: a fake send gets the owner and the room
  const seen = []
  const r = await PF.sendToMap({ id: owner.id }, tid, { send: async (u, a) => { seen.push([u.id, a.threadId, a.own]); return { id: 'm1' } } })
  assert.deepEqual(r, { ok: true, message: 'm1' })
  assert.deepEqual(seen, [[owner.id, tid, true]])
})

test('PF-I-04 폴더 맡기기 원천 없이도 · 붙이면 상태 이름으로만 · 모르는 상태 버림 · 원천 하나가 실패해도 · 폴더 인계도 사건', { skip: !db && 'no database' }, async () => {
  const p = await project('현장 실습')
  const { owner, member, tid } = p
  await grow(p)
  await handover(tid, owner, member, '실습 자료 검토')
  const plain = await read(owner, tid)
  assert.equal(plain.body.state, 'found')
  assert.equal(plain.body.sources.folder, undefined)
  assert.equal(plain.body.sources.handover, 1)
  assert.ok(plain.body.steps.some((s) => s.name === '인계' && s.role === 'owner'))

  const [later, last] = [tick(), tick()]
  const off = PF.registerSource('folder', ({ thread }) => {
    assert.equal(thread.id, tid)
    return [{ state: '맡김', at: later, actor: owner.id }, { state: '반영', at: last, actor: owner.id }, { state: 'merged', at: later }]
  })
  try {
    const r = await read(member, tid)
    assert.equal(r.body.sources.folder, 2)
    assert.deepEqual(r.body.steps.slice(-2).map((s) => s.name), ['폴더 맡김', '맡긴 폴더 반영'])
  } finally { off() }

  const off2 = PF.registerSource('folder', () => { throw new Error('not ready') })
  try {
    const r = await read(owner, tid)
    assert.equal(r.body.state, 'found')
    assert.equal(r.body.count, plain.body.count)
  } finally { off2() }
})

test('PF-I-05 참여 기록: 나간 사람은 그 사람의 일 · 내보낸 것은 주인의 일 · 지난 마일스톤 날짜는 일정', { skip: !db && 'no database' }, async () => {
  const p = await project('교재 번역')
  const { owner, member, tid } = p
  const third = await person('참여 다')
  const fourth = await person('참여 라')
  await invite(tid, owner, member)
  await answer(tid, member, 'joined')
  await answer(tid, member, 'left')
  await invite(tid, owner, third)
  await answer(tid, third, 'joined')
  await answer(tid, third, 'removed')
  await invite(tid, owner, fourth)
  await answer(tid, fourth, 'joined')
  await answer(tid, fourth, 'removed', { why: 'team' })
  // (a day that passed after the project began: the project is ten days old here)
  await q(`update pro_threads set created_at = now() - interval '10 days' where id=$1`, [tid])
  const yesterday = new Date(Date.now() - 2 * 24 * 3600_000).toISOString().slice(0, 10)
  await milestone(tid, 'change', 'person', [{ id: 'i1', title: '교재 1차', date: yesterday, kind: 'deadline' }])
  const r = await read(owner, tid)
  assert.equal(r.body.state, 'found')
  // (one left on their own — theirs; one was taken out — the owner's; one off the team — their own)
  const [t] = await q('select * from pro_threads where id=$1', [tid])
  const evs = await PF.eventsOf(t)
  assert.deepEqual(evs.filter((e) => e.task === '나감').map((e) => e.role), ['member', 'owner', 'member'])
  assert.equal(evs.filter((e) => e.task === '참여').length, 3, '나간 사람의 참여도 남는다')
  // (no work by the agent here: nothing for 「프로세스 지도로 보내기」 to send — the owner is not offered it)
  assert.equal(r.body.canSend, false)
  assert.ok(r.body.steps.some((s) => s.name === '마일스톤 날짜가 지남' && s.role === 'schedule'))
})
