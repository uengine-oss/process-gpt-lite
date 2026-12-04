// 프로젝트 안의 일 → 프로세스 마이닝의 재료 → 지도의 「새로 발견」 — 실제 DB(로컬 Supabase) · 회사 그래프는 메모리 대역(test/fixtures/fakeGraph.mjs,
// 유효 시각 읽기를 켜서) · 모델은 가짜 fetch. 서버 lib/projectMining.js · lib/ontology/build.js loadEvents · lib/ontology/editmap.js planEdit ·
// proposeNew · lib/ontology/fresh.js (2026-12-04 녹화 지적 8).
//   MN-I-01 프로젝트의 일한 턴 → handover_events 에 건 하나(case project:<thread>): 요청 다음 끝낸 단계, 표가 받는 출처(이 DB 는 project 를
//           받지 않아 agent_delegation + 참조의 표시 — 요청 줄은 is_explicit false · 정규화 라벨 없음, 문장은 instruction), 같은 답은 다시 쓰지
//           않음(trigger = 답 · 단계 번호), 가벼운 턴은 쓰지 않음, 파일은 이름 · 형식만
//   MN-I-02 지도의 사건 읽기(loadEvents): 그 행들이 출처 project 로, 한 사람은 요청한 사람 · 단계는 에이전트(행의 from) — meta.sources.project 의 근거
//   MN-I-03 말로 보내기: 프로젝트의 요청 · 끝낸 단계가 재료(kind project)로 모델에 가고, 모델이 지은 이름의 프로세스가 제안 단계 · 띠 project 로 그래프에
//           (관리자 아님 — 적용이 아니라 제안 넣기), 카드 applied · 고친 기록 한 줄
//   MN-I-04 다시 보내면 같은 프로세스(키 하나)가 새 흐름으로(replaced), 채택된 뒤엔 보내지 않고 카드 failed(까닭)
//   MN-I-05 새로 발견: 방금 제안이 된 프로세스는 fresh, 오래전부터 제안이던 것은 아님(14일 전 그래프를 그 유효 시각으로 읽어 견줌)
//   MN-I-06 관리자가 지도에서 내린(gone) 것은 다시 보내지 않고(카드 failed · 관리자에게), 프로젝트에서 새 프로세스는 하루 5개까지(장부로 셈 → 429),
//           장부 · 고친 기록에 프로젝트 제목이 없다, 보낸 제안은 짝짓기 후보가 아니다(events.js candidatesOf)
// 사람 · 회사는 지어낸 것이다(한서윤, 가람컨설팅).
// Run: node --test --test-concurrency=1 --experimental-test-module-mocks test/projectMining.integration.test.js  (needs the local Supabase)
import test, { after, mock } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = `projmining-test-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_ONTOLOGY_BOLT_URL = ''
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_JUDGE_URL = ''
process.env.PRO_CANDIDATES_JUDGE = 'gateway'
process.env.PRO_LLM_BASE_URL = 'https://llm.fake.example/v1'
process.env.PRO_LLM_API_KEY = 'test'
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_LLM_MODEL = 'fake'
process.env.PRO_LLM_FAST_MODEL = 'fake'

const { fakeGraph } = await import('./fixtures/fakeGraph.mjs')
const G = await fakeGraph(mock, { validReads: true })
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const PM = await import('../lib/projectMining.js')
const B = await import('../lib/ontology/build.js')
const F = await import('../lib/ontology/fresh.js')
const { readGraph, cypher } = await import('../lib/ontology/store.js')

// the fake model: name-labels → each text is its own name; edit-map → one new_process (the name is the model's), the input kept
const llm = { editInputs: [] }
const NEW = { name: '계약 처리', summary: '계약 요청을 확인하고 계약서를 만들어 검토한 뒤 보낸다', start: '계약 요청 확인',
  steps: [{ name: '계약 요청 확인', role: '영업' }, { name: '계약서 초안 작성', role: '영업', runner: 'agent' }, { name: '계약 조건 검토', role: '법무' }, { name: '계약서 발송', role: '영업' }],
  ways: [{ from: '계약 요청 확인', to: '계약서 초안 작성' }, { from: '계약서 초안 작성', to: '계약 조건 검토' }, { from: '계약 조건 검토', to: '계약서 발송' }, { from: '계약서 발송', to: '끝' }] }
let next = NEW
const real = globalThis.fetch
globalThis.fetch = async (url, init = {}) => {
  const u = String(url)
  if (!u.startsWith(config.llm.baseUrl)) return real(url, init)
  const b = JSON.parse(init.body || '{}')
  const user = (b.messages || []).filter((m) => m.role === 'user').map((m) => m.content).join('\n')
  let input = null
  try { input = JSON.parse(user) } catch { /* not JSON */ }
  let out = {}
  if (Array.isArray(input?.items)) out = { items: input.items.map((x) => ({ i: x.i, task: String(x.text).slice(0, 30), act: 'notify' })) }
  else if (input?.scope === 'new') { llm.editInputs.push(input); out = { ops: [{ op: 'new_process', args: next }], question: '', note: '' } }
  return Response.json({ choices: [{ message: { content: JSON.stringify(out) }, finish_reason: 'stop' }] })
}

const users = []
after(async () => {
  for (const u of users) {
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
    await q('delete from pro_threads where user_id=$1', [u.id]).catch(() => {})
    await q('delete from pro_profile where user_id=$1', [u.id]).catch(() => {})
  }
  for (const t of ['handover_events', 'pro_onto_labels', 'pro_corrections', 'pro_policy_decisions']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
  for (const u of users) await q('delete from users where id=$1', [u.id]).catch(() => {})
  await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  await pool.end()
  globalThis.fetch = real
})

async function person(name) {
  await q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  const id = crypto.randomUUID()
  const u = { id, email: `pro-projmining-${id.slice(0, 8)}@uengine.org`, name }
  users.push(u)
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)`, [id, u.email, `pgpt-${id.slice(0, 6)}`, TENANT])
  await q(`insert into pro_profile(user_id,name,email) values ($1,$2,$3) on conflict (user_id) do nothing`, [id, name, u.email])
  const [t] = await q(`insert into pro_threads(user_id, kind, title) values ($1,'project','가람컨설팅 계약') returning id::text as id`, [id])
  u.project = t.id
  return u
}
let clock = Date.parse('2026-12-01T01:00:00Z')
const at = (min = 1) => { clock += min * 60_000; return new Date(clock).toISOString() }
const add = async (u, role, kind, content, when = at()) => (await q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1,$2,$3,$4,$5) returning id::text as id, created_at, content`,
  [u.project, role, kind, content, when]))[0]
const plan = (understood, steps, over = {}) => ({ understood, tier: 'standard', source: 'front', state: 'done', steps: steps.map((text, i) => ({ id: i + 1, text, state: 'done' })), ...over })
const rowsOf = (u) => q(`select source, is_explicit, from_user_id, from_is_agent, to_user_id, activity_label, next_activity_label, norm_activity_label, instruction, reason, artifact_refs, trigger_message_uuid, occurred_at
                            from handover_events where tenant_id=$1 and case_id=$2 order by occurred_at`,
  [TENANT, PM.caseOfProject(u.project)])

let han = null
test('MN-I-01 프로젝트의 일한 턴 → handover_events 에 건 하나, 턴마다 한 번, 가벼운 턴은 쓰지 않음', async () => {
  han = await person('한서윤')
  const s1 = await add(han, 'user', 'text', { text: '가람컨설팅 계약 요청 메일을 확인해 줘' })
  const a1 = await add(han, 'agent', 'text', { text: '확인했어요', plan: plan('계약 요청 메일 확인', ['계약 요청 확인']), work: [{ tool: 'mail_read' }] }, at(2))
  assert.equal(await PM.recordTurn({ user: han, threadId: han.project, msg: a1, saidId: s1.id }), 2)
  const s2 = await add(han, 'user', 'text', { text: '계약서 초안 만들어서 검토하고 보내 줘' })
  const a2 = await add(han, 'agent', 'text', { text: '보냈어요', plan: plan('계약서 초안을 만들고 검토해 보내는 일', ['계약서 초안 작성', '계약 조건 검토', '계약서 발송']), work: [{ tool: 'docs_create' }] }, at(6))
  const f2 = await add(han, 'agent', 'file', { name: '계약서.docx', url: '/f/2' }, at(0))
  // the end check settles the plan later (lib/agent.js settlePlan): the settled message is what is read
  assert.equal(await PM.recordTurn({ user: han, threadId: han.project, msg: { ...a2, content: { ...a2.content, plan: { ...a2.content.plan, state: 'checking' } } }, saidId: s2.id, files: [f2], settled: Promise.resolve(a2) }), 4)
  assert.equal(await PM.recordTurn({ user: han, threadId: han.project, msg: a2, saidId: s2.id, files: [f2] }), 0, '같은 답은 다시 쓰지 않는다')
  const s3 = await add(han, 'user', 'text', { text: '고마워' })
  const a3 = await add(han, 'agent', 'text', { text: '네', plan: plan('인사', ['인사'], { tier: 'light' }), work: [] })
  assert.equal(await PM.recordTurn({ user: han, threadId: han.project, msg: a3, saidId: s3.id }), 0, '가벼운 턴')

  const rows = await rowsOf(han)
  assert.deepEqual(rows.map((r) => r.activity_label || r.instruction), ['계약 요청 메일 확인', '계약 요청 확인', '계약서 초안을 만들고 검토해 보내는 일', '계약서 초안 작성', '계약 조건 검토', '계약서 발송'])
  const ok = await PM.sourceAllowed()
  assert.deepEqual(rows.map((r) => r.source), Array(6).fill(ok ? 'project' : 'agent_delegation'), '요청 줄도 chat_handover 가 아니다')
  assert.ok(rows.every((r) => r.is_explicit === false))
  // the requests: a sentence — no next · norm label (Process GPT's miner reads only those under agent_delegation: it skips them); the steps: their names
  assert.deepEqual(rows.map((r) => [r.norm_activity_label, r.next_activity_label]), [[null, null], ['계약 요청 확인', '계약 요청 확인'], [null, null],
    ['계약서 초안 작성', '계약서 초안 작성'], ['계약 조건 검토', '계약 조건 검토'], ['계약서 발송', '계약서 발송']])
  assert.equal(rows[0].instruction, '계약 요청 메일 확인')
  assert.ok(rows.every((r) => !String(r.reason).includes('가람컨설팅')), '까닭에 프로젝트 제목 없음')
  assert.ok(rows.every((r) => PM.isProjectRow(r)), '모두 프로젝트 행')
  assert.deepEqual(rows.map((r) => [r.from_user_id === han.id, r.from_is_agent]), [[true, false], [false, true], [true, false], [false, true], [false, true], [false, true]])
  assert.deepEqual(rows.at(-1).artifact_refs.filter((x) => x.type === 'file'), [{ type: 'file', origin: 'project', name: '계약서.docx', kind: 'docx' }], '파일은 이름 · 형식만(주소 없음)')
  assert.deepEqual(rows.map((r) => r.trigger_message_uuid), [`${a1.id}:0`, `${a1.id}:1`, `${a2.id}:0`, `${a2.id}:1`, `${a2.id}:2`, `${a2.id}:3`])
  for (let i = 1; i < rows.length; i++) assert.ok(new Date(rows[i].occurred_at) > new Date(rows[i - 1].occurred_at), '건 안에서 차례로')
})

test('MN-I-02 지도의 사건 읽기 — 출처 project, 요청은 사람 · 단계는 에이전트', async () => {
  const evs = (await B.loadEvents()).filter((e) => e.case === PM.caseOfProject(han.project))
  assert.equal(evs.length, 6)
  assert.ok(evs.every((e) => e.source === 'project'))
  assert.deepEqual(evs.map((e) => [e.who === han.id ? 'person' : e.who, e.actor?.agent]), [['person', false], ['deepagents', true], ['person', false], ['deepagents', true], ['deepagents', true], ['deepagents', true]])
  assert.equal(evs[1].role, '에이전트')
})

test('MN-I-03 말로 보내기 — 재료는 프로젝트의 요청 · 끝낸 단계, 모델이 지은 이름의 프로세스가 제안 · 띠 project 로', async () => {
  const card = await PM.sendByWords(han, { threadId: han.project, said: '이 프로젝트 내용을 프로세스 지도로 보내 줘', own: true }, { wait: true })
  const input = llm.editInputs.at(-1)
  assert.equal(input.scope, 'new')
  const mats = input.materials || [input.material]
  assert.equal(mats[0].kind, 'project')
  assert.equal(mats[0].text, ['요청 1: 계약 요청 메일 확인', '  - 끝낸 단계: 계약 요청 확인', '요청 2: 계약서 초안을 만들고 검토해 보내는 일',
    '  - 끝낸 단계: 계약서 초안 작성', '  - 끝낸 단계: 계약 조건 검토', '  - 끝낸 단계: 계약서 발송'].join('\n'))
  const [m] = await q('select kind, content from pro_messages where id=$1', [card.id])
  assert.equal(m.kind, 'onto-edit')
  assert.equal(m.content.state, 'applied', m.content.error)
  assert.equal(m.content.from, 'project')
  const key = PM.processKeyOf(han.project)
  assert.equal(m.content.applied.proc.key, key)
  assert.equal(m.content.applied.proc.name, '계약 처리')
  assert.equal(m.content.fresh, true, '방금 제안이 된 것 — 「새로 발견」에 나온다')
  const g = await readGraph({})
  const p = g.processes.find((x) => x.key === key)
  assert.ok(p, '그래프에 프로세스')
  assert.equal(p.status, 'suggested')
  assert.equal(p.band, 'project')
  assert.deepEqual(p.tasks, ['계약 요청 확인', '계약서 초안 작성', '계약 조건 검토', '계약서 발송'])
  const cs = await q(`select op, source from pro_corrections where tenant_id=$1 and proc_key=$2`, [TENANT, key])
  assert.deepEqual(cs.map((c) => [c.op, c.source]), [['new_process', 'said']], '고친 기록 한 줄')
})

test('MN-I-04 다시 보내면 같은 프로세스가 새 흐름으로, 채택된 뒤엔 보내지 않는다', async () => {
  next = { ...NEW, steps: [...NEW.steps.slice(0, 3), { name: '전자 서명 요청', role: '영업' }], ways: [...NEW.ways.slice(0, 2), { from: '계약 조건 검토', to: '전자 서명 요청' }, { from: '전자 서명 요청', to: '끝' }] }
  const card = await PM.sendByWords(han, { threadId: han.project, said: '프로세스 마이닝으로 다시 전달해', own: true }, { wait: true })
  const [m] = await q('select content from pro_messages where id=$1', [card.id])
  assert.equal(m.content.state, 'applied', m.content.error)
  assert.equal(m.content.applied.replaced, true)
  const key = PM.processKeyOf(han.project)
  const g = await readGraph({})
  assert.equal(g.processes.filter((x) => x.band === 'project').length, 1, '프로젝트 하나에 프로세스 하나')
  assert.deepEqual(g.processes.find((x) => x.key === key).tasks, ['계약 요청 확인', '계약서 초안 작성', '계약 조건 검토', '전자 서명 요청'])
  await cypher('MATCH (b:Process {key:$key}) SET b.status=$status', { key, status: 'adopted' })
  const card2 = await PM.sendByWords(han, { threadId: han.project, said: '한 번 더 지도로 보내', own: true }, { wait: true })
  const [m2] = await q('select content from pro_messages where id=$1', [card2.id])
  assert.equal(m2.content.state, 'failed')
  assert.match(m2.content.error, /이미 「계약 처리」 프로세스로 지도에 보냈고, 지금은 채택 단계/)
  await cypher('MATCH (b:Process {key:$key}) SET b.status=$status', { key, status: 'suggested' })
  next = NEW
})

test('MN-I-05 새로 발견 — 방금 제안이 된 것만 fresh', async () => {
  G.seed(TENANT, { tasks: [{ key: '세금계산서 발행' }], processes: [{ key: 'proc:tax', name: '세금계산서 · 정산', tasks: ['세금계산서 발행'], status: 'suggested' }] })
  const g = await readGraph({})
  const out = await F.markFresh(g.processes)
  const fresh = out.filter((p) => p.fresh).map((p) => p.key)
  assert.deepEqual(fresh, [PM.processKeyOf(han.project)], '오래전부터 제안이던 것은 아님')
  // fifteen days on, the same process is no longer new
  const later = await F.markFresh(g.processes, { now: Date.now() + 15 * 86_400_000 })
  assert.equal(later.filter((p) => p.fresh).length, 0)
})

test('MN-I-06 내린 것은 다시 보내지 않고, 하루 5개까지, 장부에 프로젝트 제목 없음, 짝짓기 후보 아님', async () => {
  const key = PM.processKeyOf(han.project)
  // 보낸 제안은 동료의 짝짓기 · 시작 카드 후보가 아니다
  const { candidatesOf } = await import('../lib/ontology/events.js')
  assert.ok(!candidatesOf((await readGraph({})).processes).some((p) => p.key === key), '채택 전엔 후보가 아니다')
  // the ledger and the correction rows: the person's words and the process's name — never the project's title
  const led = await q(`select subject, facts from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.edit' and facts->>'from'='project'`, [TENANT])
  assert.ok(led.length >= 2)
  assert.ok(led.every((r) => !JSON.stringify(r).includes('가람컨설팅')), '장부에 프로젝트 제목 없음')
  const cs = await q(`select why from pro_corrections where tenant_id=$1 and proc_key=$2`, [TENANT, key])
  assert.ok(cs.every((c) => !String(c.why).includes('가람컨설팅')))
  // an administrator took it off the map: sending it again does not put it back
  await cypher('MATCH (b:Process {key:$key}) SET b.status=$status', { key, status: 'gone' })
  const card = await PM.sendByWords(han, { threadId: han.project, said: '지도로 다시 보내 줘', own: true }, { wait: true })
  const [m] = await q('select content from pro_messages where id=$1', [card.id])
  assert.equal(m.content.state, 'failed')
  assert.match(m.content.error, /관리자가 지도에서 내렸어요 — 다시 올리려면 관리자에게/)
  assert.deepEqual(await cypher('MATCH (b:Process {key:$key}) RETURN b.status AS status', { key }), [{ status: 'gone' }], '그대로 내린 채')
  // five new processes sent from projects in a day: the sixth is refused (429) — counted from the ledger
  const moon = await person('문태오')
  const E = await import('../lib/ontology/editmap.js')
  for (let i = 0; i < 5; i++) {
    await q(`insert into pro_policy_decisions (tenant_id, user_id, action_kind, subject, facts, decision, status, ref) values ($1,$2,'ontology.edit','x',$3,'allow','executed','process-ontology')`,
      [TENANT, moon.id, { op: 'new_process', from: 'project', proc: `said:project-x${i}` }])
  }
  assert.equal(await E.sentToday(moon), 5)
  assert.equal(await E.sentToday(han), 1, '다시 보낸 것(again)은 새 프로세스로 세지 않는다')
  const s1 = await add(moon, 'user', 'text', { text: '교육 신청 메일을 확인해 줘' })
  await add(moon, 'agent', 'text', { text: '확인했어요', plan: plan('교육 신청 확인', ['교육 신청 확인']), work: [{ tool: 'mail_read' }] }, at(2))
  void s1
  const c2 = await PM.sendByWords(moon, { threadId: moon.project, said: '이 프로젝트 내용을 지도로 보내 줘', own: true }, { wait: true })
  const [m2] = await q('select content from pro_messages where id=$1', [c2.id])
  assert.equal(m2.content.state, 'failed')
  assert.match(m2.content.error, /하루에 5개까지/)
  assert.ok(!(await readGraph({})).processes.some((p) => p.key === PM.processKeyOf(moon.project)), '그래프에 넣지 않았다')
})
