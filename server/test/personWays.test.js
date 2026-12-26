// 다른 프로젝트에서 익힌 내 방식을 새 프로젝트도 (change person-habits-across-projects — lib/personWays.js, lib/turnPlan.js frontMessages,
// lib/agent.js routeTurn · delegate, lib/agentBrowser.js standingSitesOf). 2026-12-19 휴대폰 녹화: 다른 프로젝트들에서 NotebookLM 으로 팟캐스트 ·
// 슬라이드를 만들어 온 사람이 새 프로젝트에서 「학습 노트북 … 팟캐스트와 슬라이드」를 시켰는데 비서가 다른 방식으로 갔다 — 「그 언급을 굳이 해줘야만
// 지금 동작하고 있다」. 모델 없이(그 말이 어느 방식의 일인지는 모델이 읽는다 — 실제 모델은 eval/personWays, PERSON_WAYS_EVAL=1):
//   PW-U-01 waysFrom — 다른 프로젝트 원칙의 스킬 도구(브라우저 · 에이전트)와 하는 일, 끝낸 작업의 스킬(두 번 이상), 이 방은 빼고, 없는 스킬 · 다른
//           종류의 도구는 빼고, 다른 프로젝트의 브라우저 습관, 끈 것은 all: false
//   PW-U-02 waysNote — 머리 · 읽는 법(이 프로젝트의 원칙이 이긴다) · 자료는 JSON 한 줄, 없거나 모두 끄면 ''
//   PW-U-03 forTurn · list · setAll (DB) — 새 프로젝트는 다른 프로젝트의 방식을 받고, 채팅 방은 받지 않고, 「모든 프로젝트에 적용」을 끄면 빠지고
//           목록에는 꺼진 채 남고, 다시 켜면 돌아온다 · 남의 것은 읽지 않는다 · 함께 쓰는 프로젝트에서 끝낸 작업은 주인의 방식으로 세지 않는다
//   PW-U-04 앞단 계획 · 라우터 — 방식이 있을 때만 시스템 한 줄과 자료 메시지(지금 메시지 바로 앞, 시스템에는 자료를 넣지 않음), 없으면 이 change 전과 같다
//   PW-U-05 standingSitesOf · siteDecision — 그 방식의 스킬로 시작한 작업만 그 사이트에서 그 사람으로(로그인 사이트까지 가둠), 다른 스킬은 넓히지
//           않고, 프로젝트 원칙에 있는 스킬은 원칙의 것
//   PW-U-06 다른 프로젝트의 브라우저 습관 — 작업의 ownHabits 로 그 사이트에서만(habitsHere)
//   cd server && node --test test/personWays.test.js
import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import crypto from 'node:crypto'

const calls = []
let respond = () => ({ content: 'DELEGATE' })
const server = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (d) => { raw += d })
  req.on('end', async () => {
    const b = JSON.parse(raw || '{}')
    calls.push(b)
    const r = (await respond(b)) || {}
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: r.content ?? null, ...(r.tool_calls ? { tool_calls: r.tool_calls } : {}) }, finish_reason: 'stop' }] }))
  })
})

let PW, TP, A, AB, B, q, lang, tenant
const user = { id: crypto.randomUUID(), email: `pro-rt-person-ways-${crypto.randomBytes(3).toString('hex')}@uengine.org`, name: '윤가람' }
const other = { id: crypto.randomUUID() }
const made = []
before(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r))
  Object.assign(process.env, { PRO_LLM_BASE_URL: `http://127.0.0.1:${server.address().port}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_FAST_MODEL: 'fast-m', PRO_LLM_FRONT_MODEL: 'front-m',
    PRO_LLM_KEYS: 'off', PRO_ROUTER_HINT_MS: '300', PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9', PRO_JUDGE_URL: '' })
  PW = await import('../lib/personWays.js')
  TP = await import('../lib/turnPlan.js')
  A = await import('../lib/agent.js')
  AB = await import('../lib/agentBrowser.js')
  B = await import('../lib/browser.js')
  lang = await import('../lib/lang.js')
  q = (await import('../lib/supa.js')).q
  tenant = String((await import('../config.js')).config.tenantId || '')
})
after(async () => {
  server.close()
  for (const id of made) await q('delete from pro_threads where id=$1', [id]).catch(() => {})
  await q('delete from pro_profile where user_id = any($1::uuid[])', [[user.id, other.id]]).catch(() => {})
  await q('delete from users where id = $1', [user.id]).catch(() => {})
  const { pool } = await import('../lib/supa.js')
  await pool.end().catch(() => {})
  const { closeOntology } = await import('../lib/ontology/store.js')
  await closeOntology().catch(() => {})
})
const dbUp = async () => q('select 1').then(() => true, () => false)

const NLM = { name: 'notebooklm', label: 'NotebookLM', hosts: ['notebooklm.google.com', 'notebook.google.com'], signIn: 'accounts.google.com', startUrl: 'https://notebook.google.com/' }
const GSIGN = { name: 'google-sign-in', label: 'Google 로그인', hosts: ['accounts.google.com'], signIn: '' }
const YT = { name: 'youtube-studio', label: 'YouTube Studio', hosts: ['studio.youtube.com'], signIn: 'accounts.google.com' }
const SKILLS = [NLM, GSIGN, YT]
const plan = (tools, habits = []) => ({ v: 1, intent: '자료를 학습 자료로', deliverables: [], tools, constraints: [], decisions: [], habits })
const NLM_TOOL = { name: 'NotebookLM', kind: 'browser_skill', ref: 'notebooklm', how: '받은 자료로 학습 노트북 · 팟캐스트 · 슬라이드 만들기' }

test('PW-U-01 waysFrom — 다른 프로젝트의 스킬 도구 · 끝낸 작업 · 브라우저 습관, 이 방 · 없는 스킬 · 다른 종류는 빼고, 끈 것은 all: false', () => {
  const src = {
    projects: [
      { id: 'p1', title: '강의 자료 팟캐스트', note: plan([NLM_TOOL, { name: '사내 메신저', kind: 'connector', ref: '', how: '알림' }], [{ text: '소스 추가 창의 「삽입」은 묻지 않고 누른다', site: 'notebooklm.google.com' }]) },
      { id: 'p2', title: '세미나 정리', note: plan([{ ...NLM_TOOL, how: '링크로 슬라이드와 팟캐스트' }, { name: '보고서 스킬', kind: 'agent_skill', ref: 'report-writer', how: '주간 보고서 쓰기' }]) },
      { id: 'p3', title: '지금 방', note: plan([{ name: 'YouTube Studio', kind: 'browser_skill', ref: 'youtube-studio', how: '영상 올리기' }]) },
      { id: 'p4', title: '없어진 스킬', note: plan([{ name: '옛 사이트', kind: 'browser_skill', ref: 'gone-site', how: '무엇' }]) },
    ],
    used: [{ skill: 'notebooklm', thread: 'p1', n: 3 }, { skill: 'youtube-studio', thread: 'c1', n: 1 }, { skill: 'youtube-studio', thread: 'p3', n: 5 }],
  }
  const r = PW.waysFrom(src, { except: 'p3', skills: SKILLS })
  const nlm = r.ways.find((w) => w.skill === 'notebooklm')
  assert.ok(nlm, 'NotebookLM is a way')
  assert.deepEqual([nlm.kind, nlm.label, nlm.projects, nlm.uses, nlm.all], ['browser_skill', 'NotebookLM', 2, 3, true])
  assert.deepEqual(nlm.hows, ['받은 자료로 학습 노트북 · 팟캐스트 · 슬라이드 만들기', '링크로 슬라이드와 팟캐스트'])
  assert.deepEqual(nlm.from.map((f) => f.title), ['강의 자료 팟캐스트', '세미나 정리'])
  assert.ok(r.ways.find((w) => w.skill === 'report-writer' && w.kind === 'agent_skill'), 'an agent skill of a plan is a way')
  // (this room's own plan is not 「another project's」; a use outside it once is not a way yet; a skill gone from the server is no way; a
  // connector is no skill)
  assert.equal(r.ways.some((w) => w.skill === 'youtube-studio'), false)
  assert.equal(r.ways.some((w) => w.skill === 'gone-site'), false)
  assert.equal(r.ways.some((w) => w.kind === 'connector' || w.skill === ''), false)
  assert.equal(nlm, r.ways[0], 'the way of more projects first')
  assert.deepEqual(r.habits, [{ site: 'notebooklm.google.com', text: '소스 추가 창의 「삽입」은 묻지 않고 누른다', from: { id: 'p1', title: '강의 자료 팟캐스트' }, all: true }])
  // used again and again with no plan of it: a way too
  const used = PW.waysFrom({ projects: [], used: [{ skill: 'youtube-studio', thread: 'c1', n: 1 }, { skill: 'youtube-studio', thread: 'c2', n: 1 }] }, { skills: SKILLS })
  assert.deepEqual(used.ways.map((w) => [w.skill, w.uses, w.projects]), [['youtube-studio', 2, 0]])
  // turned off for every project (this company's marks only)
  const offs = [{ cls: PW.OFF, tenant, skill: 'notebooklm' }, { cls: PW.OFF, tenant, host: 'notebooklm.google.com', line: '소스 추가 창의 「삽입」은 묻지 않고 누른다' }]
  const off = PW.waysFrom(src, { except: 'p3', skills: SKILLS, offs })
  assert.equal(off.ways.find((w) => w.skill === 'notebooklm').all, false)
  assert.equal(off.habits[0].all, false)
  const elsewhere = PW.waysFrom(src, { except: 'p3', skills: SKILLS, offs: offs.map((o) => ({ ...o, tenant: `${tenant}-other` })) })
  assert.equal(elsewhere.ways.find((w) => w.skill === 'notebooklm').all, true)
})

test('PW-U-02 waysNote — 머리 · 읽는 법 · JSON 자료, 없거나 모두 끄면 빈 글', () => {
  const r = PW.waysFrom({ projects: [{ id: 'p1', title: 'x', note: plan([NLM_TOOL]) }], used: [{ skill: 'notebooklm', thread: 'p1', n: 2 }] }, { skills: SKILLS })
  const ko = PW.waysNote(r, { lang: 'ko' })
  assert.ok(ko.startsWith(PW.HEAD.ko))
  assert.match(ko, /이 프로젝트의 원칙을 따른다/)
  const data = JSON.parse(ko.split('\n').pop())
  assert.deepEqual(data, [{ skill: 'notebooklm', kind: 'browser skill', label: 'NotebookLM', work: ['받은 자료로 학습 노트북 · 팟캐스트 · 슬라이드 만들기'], projects: 1, done_tasks: 2, why: '2번 같은 작업을 끝냄' }])
  const en = PW.waysNote(r, { lang: 'en' })
  assert.ok(en.startsWith(PW.HEAD.en))
  assert.match(en, /this project's principles/)
  assert.equal(PW.waysNote({ ways: [] }), '')
  assert.equal(PW.waysNote({ ways: r.ways.map((w) => ({ ...w, all: false })) }), '')
})

test('PW-U-03 forTurn · list · setAll — 새 프로젝트는 받고 채팅 방은 받지 않고, 끄면 빠지고 목록에 꺼진 채, 다시 켜면 돌아온다', async (t) => {
  if (!(await dbUp())) return t.skip('no database')
  await q('insert into pro_profile(user_id, name) values ($1, $2) on conflict (user_id) do nothing', [user.id, user.name])
  // (their account in this company: whose a project made before pro_projects is — lib/projectStore.js)
  await q('insert into tenants(id) values ($1) on conflict do nothing', [tenant])
  await q('insert into users(id, email, username, tenant_id) values ($1,$2,$3,$4) on conflict do nothing', [user.id, `${user.id}@ways.example`, user.name, tenant])
  const room = async (kind, title, note = null) => {
    const [{ id }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,$2,$3) returning id`, [user.id, kind, title])
    made.push(id)
    if (note) await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'system','note',$2)`, [id, { projectNote: note }])
    return id
  }
  const old = await room('project', '강의 자료 팟캐스트', plan([NLM_TOOL], [{ text: '소스 추가 창의 「삽입」은 묻지 않고 누른다', site: 'notebooklm.google.com' }]))
  const fresh = await room('project', '광선로 온톨로지 공부')
  const chat = await room('chat', '채팅')
  // a done task with the skill in the old project (counts as a use)
  await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','task',$2)`, [old, { state: 'done', skill: 'notebooklm', title: '노트북 만들기' }])
  PW.forget(user.id)
  const got = await PW.forTurn(user.id, fresh)
  assert.deepEqual(got.ways.map((w) => [w.skill, w.projects, w.uses]), [['notebooklm', 1, 1]])
  assert.deepEqual(PW.waySkills(got), ['notebooklm'])
  assert.deepEqual(PW.wayHabits(got), [{ site: 'notebooklm.google.com', text: '소스 추가 창의 「삽입」은 묻지 않고 누른다' }])
  assert.deepEqual(await PW.forTurn(user.id, chat), { ways: [], habits: [] }, 'not in a chat room')
  // in the project it came from: not 「another project's」
  assert.deepEqual((await PW.forTurn(user.id, old)).ways, [])
  // someone else's ways are never read
  assert.deepEqual(await PW.forTurn(other.id, fresh, { project: true }), { ways: [], habits: [] })
  // 「모든 프로젝트에 적용」 off
  assert.deepEqual(await PW.setAll(user.id, { skill: 'notebooklm', all: false }), { ok: true, all: false })
  assert.deepEqual(await PW.setAll(user.id, { site: 'notebooklm.google.com', text: '소스 추가 창의 「삽입」은 묻지 않고 누른다', all: false }), { ok: true, all: false })
  assert.deepEqual(await PW.forTurn(user.id, fresh), { ways: [], habits: [] })
  const l = await PW.list(user.id)
  assert.equal(l.kept, true)
  assert.deepEqual(l.ways.map((w) => [w.skill, w.all]), [['notebooklm', false]])
  assert.deepEqual(l.habits.map((h) => h.all), [false])
  // the same column as the browser habits and the delete approvals — those read nothing of this class
  const OH = await import('../lib/browserHabitsOwn.js')
  assert.deepEqual(await OH.habitList(user.id), [])
  // on again
  await PW.setAll(user.id, { skill: 'notebooklm', all: true })
  assert.deepEqual((await PW.forTurn(user.id, fresh)).ways.map((w) => w.skill), ['notebooklm'])
  assert.equal((await PW.forTurn(user.id, fresh)).habits.length, 0, 'the habit stays off')
  assert.deepEqual(await PW.setAll(user.id, { all: false }), { ok: false, why: 'nothing named' })
  // a project shared with someone: the browser tasks done there are not counted as the owner's way (a card does not say who started it —
  // a member's task is theirs; independent review A1-3)
  // a habit line this room took back (its own principles' habitsOff), or the person took back as their own (habit_off), is not brought in
  // again from another project (spec-check A1-2)
  await PW.setAll(user.id, { site: 'notebooklm.google.com', text: '소스 추가 창의 「삽입」은 묻지 않고 누른다', all: true })
  assert.equal((await PW.forTurn(user.id, fresh)).habits.length, 1)
  await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'system','note',$2)`, [fresh, { projectNote: { ...plan([], []), habitsOff: [{ text: '소스 추가 창의 「삽입」은 묻지 않고 누른다', site: 'notebooklm.google.com' }] } }])
  assert.equal((await PW.forTurn(user.id, fresh)).habits.length, 0, 'this room took it back')
  const other2 = await room('project', '표준 공부 셋')
  assert.equal((await PW.forTurn(user.id, other2)).habits.length, 1)
  await q(`update pro_profile set browser_allows = coalesce(browser_allows, '[]'::jsonb) || $2::jsonb where user_id=$1`,
    [user.id, JSON.stringify([{ id: crypto.randomUUID(), tenant, host: 'notebooklm.google.com', cls: 'habit_off', line: '소스 추가 창의 「삽입」은 묻지 않고 누른다', at: new Date().toISOString() }])])
  assert.equal((await PW.forTurn(user.id, other2)).habits.length, 0, 'the person took it back as their own')
  const shared = await room('project', '함께 쓰는 프로젝트')
  for (let i = 0; i < 3; i++) await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','task',$2)`, [shared, { state: 'done', skill: 'youtube-studio', title: '영상 올리기' }])
  PW.forget(user.id)
  assert.deepEqual((await PW.list(user.id)).ways.filter((w) => w.skill === 'youtube-studio').map((w) => w.uses), [3], 'a room of their own: theirs')
  const members = await q(`select to_regclass('pro_project_members') as t`)
  if (members[0]?.t) {
    await q(`insert into pro_project_members(thread_id, user_id, state, tenant_id) values ($1, $2, 'accepted', $3)`, [shared, other.id, tenant])
    PW.forget(user.id)
    assert.equal((await PW.list(user.id)).ways.some((w) => w.skill === 'youtube-studio'), false, 'a room someone else is in: not counted')
  }
})

test('PW-U-04 앞단 계획 · 라우터 — 방식이 있을 때만 시스템 한 줄과 자료 메시지(지금 메시지 바로 앞), 없으면 그대로', async () => {
  const ways = PW.waysNote(PW.waysFrom({ projects: [{ id: 'p1', title: 'x', note: plan([NLM_TOOL]) }], used: [] }, { skills: SKILLS }), { lang: 'ko' })
  const said = '위 자료로 내가 공부할 수 있게 학습 노트북 하나 만들어서 항목별로 팟캐스트랑 슬라이드로 만들어 줘'
  const withWays = TP.frontMessages({ text: said, project: true, note: '', ways })
  const without = TP.frontMessages({ text: said, project: true, note: '' })
  assert.match(withWays[0].content, /The person's ways from their other projects, when given, are background/)
  assert.ok(withWays[1].content.includes(PW.HEAD.ko), 'the block is data in the user message')
  assert.equal(withWays[0].content.includes(PW.HEAD.ko), false, 'never in the system message')
  assert.equal(without[0].content.includes("person's ways"), false)
  assert.equal(without[1].content.includes(PW.HEAD.ko), false)
  // the router: the same message, with and without ways (a fake model — which way the words mean is the real model's: eval/personWays)
  calls.length = 0
  respond = () => ({ tool_calls: [{ id: 'c1', type: 'function', function: { name: 'browser_task', arguments: JSON.stringify({ goal: 'NotebookLM 에 학습 노트북', skill: 'notebooklm', ack: '네' }) } }] })
  const hist = [{ role: 'user', content: '광선로 온톨로지 자료 정리해 줘' }, { role: 'assistant', content: '정리했어요.' }, { role: 'user', content: said }]
  const r = await A.routeTurn({ user, session: { access_token: '' }, hist, now: '오늘', inProject: true, plan: '[프로젝트 원칙(계획)] 목적: 공부', ways: () => Promise.resolve(ways) })
  assert.equal(r.call.function.name, 'browser_task')
  const b = calls.at(-1)
  assert.match(b.messages[0].content, /\[내가 다른 프로젝트에서 쓰는 방식\] 이라고 적힌 사용자 메시지는/)
  assert.equal(b.messages[0].content.includes('"skill":"notebooklm"'), false, 'the data is not in the system message')
  const tail = b.messages.slice(-3).map((m) => m.content)
  assert.ok(tail[0].startsWith('[프로젝트 원칙(계획)]'))
  assert.ok(tail[1].startsWith(PW.HEAD.ko))
  assert.equal(tail[2], said, 'the message now is last')
  respond = () => ({ content: 'DELEGATE' })
  await A.routeTurn({ user, session: { access_token: '' }, hist, now: '오늘', inProject: true })
  const b0 = calls.at(-1)
  assert.equal(b0.messages[0].content.includes('[내가 다른 프로젝트에서 쓰는 방식]'), false, 'no ways: the router reads as before')
  assert.equal(b0.messages.some((m) => String(m.content).startsWith(PW.HEAD.ko)), false)
})

test('PW-U-05 standingSitesOf · siteDecision — 그 방식의 스킬로 시작한 작업만 그 사람으로, 가둠, 다른 스킬은 넓히지 않음, 원칙에 있으면 원칙의 것', async () => {
  const ways = { ways: [{ skill: 'notebooklm', kind: 'browser_skill', projects: 2, uses: 3, all: true }, { skill: 'youtube-studio', kind: 'browser_skill', projects: 0, uses: 4, all: true }], habits: [] }
  // (a way from done tasks alone — no project's principles list it — helps the choice but widens nothing: spec-check 2026-12-19)
  assert.deepEqual(PW.waySkills(ways), ['notebooklm', 'youtube-studio'])
  assert.deepEqual(PW.waySkills(ways, { sites: true }), ['notebooklm'])
  const skillsOf = () => SKILLS
  const nlm = await AB.standingSitesOf('u', 't', NLM, { planOf: () => [], skillsOf, ways })
  assert.deepEqual(nlm, { names: ['notebooklm'], skills: [NLM], sites: ['notebooklm.google.com', 'notebook.google.com'], signIns: ['accounts.google.com'], from: 'ways' })
  // (another skill: nothing added)
  assert.deepEqual(await AB.standingSitesOf('u', 't', YT, { planOf: () => [], skillsOf, ways }), { names: [], skills: [], sites: [], signIns: [] })
  // (no ways, no task skill: as before)
  assert.deepEqual((await AB.standingSitesOf('u', 't', NLM, { planOf: () => [], skillsOf, ways: null })).names, [])
  assert.deepEqual((await AB.standingSitesOf('u', 't', null, { planOf: () => [], skillsOf, ways })).names, [])
  // (the project's own principles list it: the plan's — no 'ways' mark)
  const p = await AB.standingSitesOf('u', 't', NLM, { planOf: () => ['notebooklm'], skillsOf, ways })
  assert.equal(p.from, undefined)
  assert.deepEqual(p.names, ['notebooklm'])
  // the person's words name no site (「학습 노트북 … 팟캐스트와 슬라이드」): the NotebookLM task works as them there, confined to its sites and sign-in
  const d = await AB.siteDecision({ said: '학습 노트북 만들어 줘', sk: NLM, plan: nlm, person: true }, { sitesOf: async () => [], skillsOf })
  assert.deepEqual([d.planOnly, d.forRule, d.uncovered], [true, true, false])
  assert.deepEqual(d.sites, ['notebooklm.google.com', 'notebook.google.com'])
  assert.deepEqual(d.confine, ['notebooklm.google.com', 'notebook.google.com', 'accounts.google.com'])
  // a task of another skill in that turn is not the person's on those sites
  const d2 = await AB.siteDecision({ said: '학습 노트북 만들어 줘', sk: YT, plan: await AB.standingSitesOf('u', 't', YT, { planOf: () => [], skillsOf, ways }), person: true }, { sitesOf: async () => [], skillsOf })
  assert.equal(d2.uncovered, true)
})

test('PW-U-06 다른 프로젝트의 브라우저 습관은 그 사이트의 작업에서만', () => {
  const task = { ownHabits: PW.wayHabits({ habits: [{ site: 'notebooklm.google.com', text: '소스 추가 창의 「삽입」은 묻지 않고 누른다' }] }), projectHabits: [] }
  assert.deepEqual(B.habitsHere(task, 'notebooklm.google.com'), ['notebooklm.google.com — 소스 추가 창의 「삽입」은 묻지 않고 누른다'])
  assert.deepEqual(B.habitsHere(task, 'studio.youtube.com'), [])
  assert.equal(B.habitsFrom(task, 'notebooklm.google.com'), 'own')
  void lang
})
