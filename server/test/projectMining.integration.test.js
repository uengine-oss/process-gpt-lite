// 프로젝트 안의 일 → 프로세스 마이닝의 재료 → 지도의 「새로 발견」 — 실제 DB(로컬 Supabase) · 회사 그래프는 메모리 대역(test/fixtures/fakeGraph.mjs,
// 유효 시각 읽기를 켜서) · 모델은 가짜 fetch. 서버 lib/projectMining.js · lib/ontology/build.js loadEvents · lib/ontology/editmap.js planEdit ·
// proposeNew · lib/ontology/fresh.js · lib/ontology/evidence.js · lib/ontology/streams.js · lib/ontology/run.js startCase (2026-12-04 녹화 지적 8).
//   MN-I-01 프로젝트의 일한 턴 → handover_events 에 건 하나(case project:<thread>): 끝낸 단계마다 한 줄(에이전트), 표가 받는 출처(이 DB 는 project 를
//           받지 않아 agent_delegation + 참조의 표시), 글은 단계 이름뿐 — 요청 문장 · 프로젝트 제목 · 고객 이름 · 파일 이름이 없다(이 건만의 낱말이 든 말은
//           뺀 단계 이름, 파일은 형식만), 같은 답은 다시 쓰지 않음(trigger = 답 · 단계 번호), 가벼운 턴은 쓰지 않음
//   MN-I-02 지도의 사건 읽기(loadEvents): 그 행들이 출처 project 로, 단계는 에이전트(행의 from) — meta.sources.project 의 근거. 이름 맞추기(pro_onto_labels)에
//           간 글은 단계 이름뿐, 건 이어 묶기의 목록(streams.js caseCatalog)에 프로젝트의 건은 없다
//   MN-I-03 말로 보내기: 프로젝트의 요청 · 끝낸 단계가 재료(kind project — 이 건만의 낱말 없이, 제목 없이)로 모델에 가고, 모델이 지은 이름의 프로세스가
//           제안 단계 · 띠 project 로 그래프에(관리자 아님 — 적용이 아니라 제안 넣기), 카드 applied · 고친 기록 한 줄
//   MN-I-04 다시 보내면 같은 프로세스(키 하나)가 새 흐름으로(replaced), 채택된 뒤엔 보내지 않고 카드 failed(까닭)
//   MN-I-05 새로 발견: 방금 제안이 된 프로세스는 fresh, 오래전부터 제안이던 것은 아님(14일 전 그래프를 그 유효 시각으로 읽어 견줌)
//   MN-I-06 보낸 제안은 짝짓기 후보가 아니고 시작 경로(run.js startCase)도 409, 관리자가 지도에서 내린(gone) 것은 다시 보내지 않고(카드 failed · 관리자에게),
//           프로젝트에서 보내기는 하루 5번까지(다시 보내기도 — 장부로 셈 → 429), 장부 · 고친 기록에 프로젝트 제목이 없다
//   MN-I-07 모델이 이름에 이 건만의 낱말을 넣으면(「가람컨설팅 계약 처리」) 지도에 넣지 않는다 — 카드 failed, 그래프 · 장부 · 고친 기록 그대로
//   MN-I-08 한 사람이 두 프로젝트에서 동시에 보내도 하루 한도를 함께 넘지 못한다(사람마다 잠금 안에서 세고 넣고 장부에)
//   MN-I-09 근거: 프로젝트 주인에게는 단계가 답한 요청 문장(그 프로젝트의 메시지에서), 다른 사람에게는 날짜 · 출처만
//   MN-I-10 건의 차례는 답의 차례 — 나중 답의 턴이 먼저 쓰여도 앞 답의 턴이 그 앞에, 같은 답을 동시에 두 번 남겨도 한 벌
// 사람 · 회사는 지어낸 것이다(한서윤, 문태오, 서지안, 가람컨설팅, 온새미로 베이커리).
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
  for (const t of ['handover_events', 'pro_onto_labels', 'pro_corrections', 'pro_policy_decisions', 'pro_mining_cases']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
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
const rowsOf = (u, project = u.project) => q(`select source, is_explicit, from_user_id, from_user_name, from_is_agent, to_user_id, to_user_name, activity_label, next_activity_label, norm_activity_label, instruction, reason, artifact_refs, trigger_message_uuid, occurred_at
                            from handover_events where tenant_id=$1 and case_id=$2 order by occurred_at`,
  [TENANT, PM.caseOfProject(project)])
// a turn that did work: the person's message, then the answer (its plan's steps done) — minutes apart
async function turn(u, said, understood, steps, { project = u.project, files = [] } = {}) {
  const s = await add({ project }, 'user', 'text', { text: said })
  const a = await add({ project }, 'agent', 'text', { text: '했어요', plan: plan(understood, steps), work: [{ tool: 'docs_create' }] }, at(3))
  const f = []
  for (const name of files) f.push(await add({ project }, 'agent', 'file', { name, url: '/f/x' }, at(0)))
  return { s, a, f }
}

let han = null
const PRIVATE = /가람컨설팅|온새미로|베이커리|계약서 초안을 만들고/
test('MN-I-01 프로젝트의 일한 턴 → handover_events 에 건 하나, 글은 단계 이름뿐, 턴마다 한 번, 가벼운 턴은 쓰지 않음', async () => {
  han = await person('한서윤')
  // the company: its work names have 「계약서」 (so 「계약」 is the company's word, not this case's), a customer from the mail mining
  await q(`insert into pro_onto_labels (tenant_id, raw_hash, raw, task, act, how) values ($1, md5('seed-1'), '계약서 작성해서 보냈어요', '계약서 작성', 'deliver', 'model')`, [TENANT])
  await q(`insert into pro_mining_cases (case_id, tenant_id, user_id, customer, subject) values ($1, $2, $3, '온새미로 베이커리', '견적 요청')`, [`mail:pm-${TENANT}`, TENANT, han.id])
  const words = await PM.privateWordsOf('가람컨설팅 계약')
  assert.ok(words.includes('가람컨설팅') && words.includes('한서윤') && words.includes('온새미로') && words.includes('베이커리'), '제목 · 사람 · 고객의 낱말')
  assert.ok(!words.includes('계약'), '회사의 일 이름에 있는 낱말은 아니다')

  const s1 = await add(han, 'user', 'text', { text: '가람컨설팅 계약 요청 메일을 확인해 줘' })
  const a1 = await add(han, 'agent', 'text', { text: '확인했어요', plan: plan('가람컨설팅 계약 요청 메일 확인', ['가람컨설팅 계약 요청 확인']), work: [{ tool: 'mail_read' }] }, at(2))
  assert.equal(await PM.recordTurn({ user: han, threadId: han.project, msg: a1, saidId: s1.id }), 1)
  const s2 = await add(han, 'user', 'text', { text: '가람컨설팅 계약서 초안 만들어서 검토하고 보내 줘' })
  const a2 = await add(han, 'agent', 'text', { text: '보냈어요', plan: plan('계약서 초안을 만들고 검토해 보내는 일', ['계약서 초안 작성', '계약 조건 검토', '가람컨설팅에 계약서 발송', '온새미로 베이커리']), work: [{ tool: 'docs_create' }] }, at(6))
  const f2 = await add(han, 'agent', 'file', { name: '가람컨설팅_계약서.docx', url: '/f/2' }, at(0))
  // the end check settles the plan later (lib/agent.js settlePlan): the settled message is what is read
  assert.equal(await PM.recordTurn({ user: han, threadId: han.project, msg: { ...a2, content: { ...a2.content, plan: { ...a2.content.plan, state: 'checking' } } }, saidId: s2.id, files: [f2], settled: Promise.resolve(a2) }), 3,
    '이 건만의 낱말뿐인 단계(「온새미로 베이커리」)는 쓰지 않는다')
  assert.equal(await PM.recordTurn({ user: han, threadId: han.project, msg: a2, saidId: s2.id, files: [f2] }), 0, '같은 답은 다시 쓰지 않는다')
  const s3 = await add(han, 'user', 'text', { text: '고마워' })
  const a3 = await add(han, 'agent', 'text', { text: '네', plan: plan('인사', ['인사'], { tier: 'light' }), work: [] })
  assert.equal(await PM.recordTurn({ user: han, threadId: han.project, msg: a3, saidId: s3.id }), 0, '가벼운 턴')

  const rows = await rowsOf(han)
  assert.deepEqual(rows.map((r) => r.activity_label), ['계약 요청 확인', '계약서 초안 작성', '계약 조건 검토', '계약서 발송'], '단계 이름 — 이 건만의 낱말이 든 말은 빼고')
  assert.ok(rows.every((r) => !PRIVATE.test(JSON.stringify(r))), '요청 문장 · 프로젝트 제목 · 고객 이름 · 파일 이름이 함께 쓰는 테이블에 없다')
  const ok = await PM.sourceAllowed()
  assert.deepEqual(rows.map((r) => r.source), Array(4).fill(ok ? 'project' : 'agent_delegation'))
  assert.ok(rows.every((r) => r.is_explicit === false && r.instruction === null))
  assert.ok(rows.every((r) => r.norm_activity_label === r.activity_label && r.next_activity_label === r.activity_label), '단계 이름이 활동')
  assert.ok(rows.every((r) => r.reason === '프로젝트에서 한 일'), '까닭은 중립 문구')
  assert.ok(rows.every((r) => PM.isProjectRow(r)), '모두 프로젝트 행')
  assert.ok(rows.every((r) => r.from_user_id === 'deepagents' && r.from_is_agent && r.from_user_name === '한서윤님의 에이전트'), '단계는 그 사람의 에이전트가 한 일')
  assert.deepEqual(rows.at(-1).artifact_refs.filter((x) => x.type === 'file'), [{ type: 'file', origin: 'project', kind: 'docx' }], '파일은 형식만(이름 · 주소 없음)')
  assert.deepEqual(PM.originOf(rows[1]), { type: 'origin', origin: 'project', thread: han.project, msg: a2.id, said: s2.id, kind: 'step', step: 1 }, '표시는 id 만')
  assert.deepEqual(rows.map((r) => r.trigger_message_uuid), [`${a1.id}:1`, `${a2.id}:1`, `${a2.id}:2`, `${a2.id}:3`])
  for (let i = 1; i < rows.length; i++) assert.ok(new Date(rows[i].occurred_at) > new Date(rows[i - 1].occurred_at), '건 안에서 차례로')
  han.turns = { s1, a1, s2, a2 }
})

test('MN-I-02 지도의 사건 읽기 — 출처 project, 단계는 에이전트, 이름 맞추기에 간 글은 단계 이름뿐, 건 이어 묶기에 프로젝트는 없다', async () => {
  const evs = (await B.loadEvents()).filter((e) => e.case === PM.caseOfProject(han.project))
  assert.equal(evs.length, 4)
  assert.ok(evs.every((e) => e.source === 'project'))
  assert.ok(evs.every((e) => e.who === 'deepagents' && e.actor?.agent === true && e.role === '에이전트'))
  assert.ok(evs.every((e) => !PRIVATE.test(e.said)))
  const raws = (await q(`select raw from pro_onto_labels where tenant_id=$1`, [TENANT])).map((r) => r.raw)
  assert.ok(raws.includes('계약서 초안 작성'))
  assert.ok(raws.every((r) => !PRIVATE.test(r)), '회사 사람 누구나 보는 「이름 맞춘 기록」에 요청 문장 · 제목 · 고객 이름이 없다')
  const { caseCatalog } = await import('../lib/ontology/streams.js')
  assert.ok(!(await caseCatalog()).some((c) => PM.isProjectCase(c.id)), '건 이어 묶기의 모델에 프로젝트의 건이 가지 않는다')
})

test('MN-I-03 말로 보내기 — 재료는 프로젝트의 요청 · 끝낸 단계(이 건만의 낱말 · 제목 없이), 모델이 지은 이름의 프로세스가 제안 · 띠 project 로', async () => {
  const card = await PM.sendByWords(han, { threadId: han.project, said: '가람컨설팅 건 이 프로젝트 내용을 프로세스 지도로 보내 줘', own: true }, { wait: true })
  const input = llm.editInputs.at(-1)
  assert.equal(input.scope, 'new')
  const mats = input.materials || [input.material]
  assert.equal(mats[0].kind, 'project')
  assert.equal(mats[0].text, ['요청 1: 계약 요청 메일 확인', '  - 끝낸 단계: 계약 요청 확인', '요청 2: 계약서 초안을 만들고 검토해 보내는 일',
    '  - 끝낸 단계: 계약서 초안 작성', '  - 끝낸 단계: 계약 조건 검토', '  - 끝낸 단계: 계약서 발송'].join('\n'))
  assert.ok(!/가람컨설팅|온새미로|베이커리/.test(JSON.stringify(input)), '모델에 프로젝트 제목 · 고객 이름이 가지 않는다')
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
  const cs = await q(`select op, source, why from pro_corrections where tenant_id=$1 and proc_key=$2`, [TENANT, key])
  assert.deepEqual(cs.map((c) => [c.op, c.source]), [['new_process', 'said']], '고친 기록 한 줄')
  assert.equal(cs[0].why, '건 이 프로젝트 내용을 프로세스 지도로 보내 줘', '사람의 말에서도 이 건만의 낱말은 뺀다')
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

test('MN-I-06 짝짓기 후보 · 시작이 아니고, 내린 것은 다시 보내지 않고, 하루 5번까지(다시 보내기도), 장부에 프로젝트 제목 없음', async () => {
  const key = PM.processKeyOf(han.project)
  // 보낸 제안은 동료의 짝짓기 · 시작 카드 후보가 아니고, 시작 경로로 바로 시작해도 409
  const { candidatesOf, listableOf } = await import('../lib/ontology/events.js')
  const procs = (await readGraph({})).processes
  assert.ok(!candidatesOf(procs).some((p) => p.key === key), '채택 전엔 후보가 아니다')
  assert.ok(listableOf(procs).some((p) => p.key === key), '채팅의 보기 · 목록에는 있다')
  const R = await import('../lib/ontology/run.js')
  await assert.rejects(R.startCase(han, { procKey: key, entry: '계약 요청 확인' }), (e) => e.status === 409 && /관리자가 채택하기 전에는 시작하지 않아요/.test(e.message))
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
  // five sends from projects in a day: the sixth is refused (429) — counted from the ledger, a re-send too
  assert.equal(await (await import('../lib/ontology/editmap.js')).sentToday(han), 2, '처음 보낸 것과 다시 보낸 것')
  const moon = await person('문태오')
  const E = await import('../lib/ontology/editmap.js')
  for (let i = 0; i < 5; i++) {
    await q(`insert into pro_policy_decisions (tenant_id, user_id, action_kind, subject, facts, decision, status, ref) values ($1,$2,'ontology.edit','x',$3,'allow','executed','process-ontology')`,
      [TENANT, moon.id, { op: 'new_process', from: 'project', proc: `said:project-x${i}`, ...(i ? { again: true } : {}) }])
  }
  assert.equal(await E.sentToday(moon), 5)
  await turn(moon, '교육 신청 메일을 확인해 줘', '교육 신청 확인', ['교육 신청 확인'])
  const c2 = await PM.sendByWords(moon, { threadId: moon.project, said: '이 프로젝트 내용을 지도로 보내 줘', own: true }, { wait: true })
  const [m2] = await q('select content from pro_messages where id=$1', [c2.id])
  assert.equal(m2.content.state, 'failed')
  assert.match(m2.content.error, /하루에 5번까지/)
  assert.ok(!(await readGraph({})).processes.some((p) => p.key === PM.processKeyOf(moon.project)), '그래프에 넣지 않았다')
})

test('MN-I-07 모델이 이름에 이 건만의 낱말을 넣으면 지도에 넣지 않는다', async () => {
  const seo = await person('서지안')
  await turn(seo, '가람컨설팅 계약서 만들어 줘', '계약서를 만드는 일', ['계약서 초안 작성'])
  next = { ...NEW, name: '가람컨설팅 계약 처리' }
  const before = (await readGraph({})).processes.length
  const card = await PM.sendByWords(seo, { threadId: seo.project, said: '이 프로젝트를 지도로 보내 줘', own: true }, { wait: true })
  next = NEW
  const [m] = await q('select content from pro_messages where id=$1', [card.id])
  assert.equal(m.content.state, 'failed')
  assert.match(m.content.error, /이 프로젝트만의 낱말\(「가람컨설팅」\)이 들어 있어 보내지 않았어요/)
  assert.equal((await readGraph({})).processes.length, before, '그래프 그대로')
  assert.ok(!(await readGraph({})).processes.some((p) => String(p.name).includes('가람컨설팅')))
  assert.deepEqual(await q(`select 1 from pro_policy_decisions where tenant_id=$1 and user_id=$2`, [TENANT, seo.id]), [], '장부 그대로')
  assert.deepEqual(await q(`select 1 from pro_corrections where tenant_id=$1 and proc_key=$2`, [TENANT, PM.processKeyOf(seo.project)]), [], '고친 기록 그대로')
})

test('MN-I-08 한 사람이 두 프로젝트에서 동시에 보내도 하루 한도를 함께 넘지 못한다', async () => {
  const yun = await person('윤하람')
  const [t2] = await q(`insert into pro_threads(user_id, kind, title) values ($1,'project','교육 운영') returning id::text as id`, [yun.id])
  await turn(yun, '교육 신청 메일을 확인해 줘', '교육 신청 확인', ['교육 신청 확인'])
  await turn(yun, '수료증 만들어 줘', '수료증을 만드는 일', ['수료증 작성'], { project: t2.id })
  for (let i = 0; i < 4; i++) {
    await q(`insert into pro_policy_decisions (tenant_id, user_id, action_kind, subject, facts, decision, status, ref) values ($1,$2,'ontology.edit','x',$3,'allow','executed','process-ontology')`,
      [TENANT, yun.id, { op: 'new_process', from: 'project', proc: `said:project-y${i}` }])
  }
  const [c1, c2] = await Promise.all([
    PM.sendByWords(yun, { threadId: yun.project, said: '지도로 보내 줘', own: true }, { wait: true }),
    PM.sendByWords(yun, { threadId: t2.id, said: '지도로 보내 줘', own: true }, { wait: true }),
  ])
  const states = (await q('select content from pro_messages where id = any($1::uuid[])', [[c1.id, c2.id]])).map((m) => m.content.state).sort()
  assert.deepEqual(states, ['applied', 'failed'], '다섯째 하나만 — 둘이 함께 넷을 세고 넘어가지 않는다')
  assert.equal(await (await import('../lib/ontology/editmap.js')).sentToday(yun), 5)
})

test('MN-I-09 근거 — 주인에게는 단계가 답한 요청 문장(프로젝트의 메시지에서), 다른 사람에게는 날짜 · 출처만', async () => {
  const EVD = await import('../lib/ontology/evidence.js')
  const mine = await EVD.taskEvidence(han, '계약서 초안 작성')
  const item = mine.items.find((x) => x.source === 'project')
  assert.ok(item, '프로젝트 줄')
  assert.equal(item.subject, '계약서 초안을 만들고 검토해 보내는 일', '주인에게는 그 단계가 답한 요청')
  assert.equal(item.raw, '계약서 초안 작성')
  assert.equal(mine.counts.project, 1)
  const moon = users.find((u) => u.name === '문태오')
  const theirs = await EVD.taskEvidence(moon, '계약서 초안 작성')
  const other = theirs.items.find((x) => x.source === 'project')
  assert.equal(other.hidden, true)
  assert.deepEqual([other.raw, other.subject, other.from], [null, null, null])
  assert.ok(!JSON.stringify(theirs).includes('계약서 초안을 만들고'), '다른 사람에게는 요청 문장이 가지 않는다')
})

test('MN-I-10 건의 차례는 답의 차례 — 나중 답의 턴이 먼저 쓰여도, 같은 답을 동시에 두 번 남겨도', async () => {
  const x = await turn(han, '조건 다시 검토해 줘', '계약 조건을 다시 검토하는 일', ['계약 조건 재검토'])
  const y = await turn(han, '수정본 보내 줘', '수정본을 보내는 일', ['수정본 발송'])
  // the later turn's end check finished first: it is written first
  assert.equal(await PM.recordTurn({ user: han, threadId: han.project, msg: y.a, saidId: y.s.id }), 1)
  const [one, two] = await Promise.all([
    PM.recordTurn({ user: han, threadId: han.project, msg: x.a, saidId: x.s.id }),
    PM.recordTurn({ user: han, threadId: han.project, msg: x.a, saidId: x.s.id }),
  ])
  assert.equal(one + two, 1, '같은 답은 한 벌만')
  const rows = await rowsOf(han)
  assert.deepEqual(rows.slice(-2).map((r) => r.activity_label), ['계약 조건 재검토', '수정본 발송'], '앞 답의 턴이 앞에')
  assert.ok(new Date(rows.at(-2).occurred_at) <= new Date(x.a.created_at) && new Date(rows.at(-2).occurred_at) > new Date(han.turns.a2.created_at))
  assert.ok(new Date(rows.at(-1).occurred_at) > new Date(x.a.created_at), '나중 답의 턴은 앞 답 뒤에서')
})
