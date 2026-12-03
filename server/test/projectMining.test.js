// 프로젝트 안의 일이 프로세스 마이닝의 재료가 된다(2026-12-04 녹화 지적 8 — 「이렇게 프로젝트 안에서 동작을 할 때, 이거는 일종의 프로세스로 나중에
// 정립할… 프로세스 마이닝에 좋은 하나의 한 턴이 되는 거지」 · 「여기에 새로 발견된 프로세스라고 해서 뭔가 뉴 해가지고 나오고」 · 「여기 프로젝트에서 직접
// 이 내용을 프로세스 마이닝으로 전달, 이렇게 말로 우리가 전달할 수도 있겠지」). 서버 lib/projectMining.js · lib/ontology/fresh.js, 화면
// src/components/ontology/fresh.js. 모델 · DB 없음 — 질의 함수 · 계획 · 제안 넣기는 시험의 것이다.
//   MN-U-01 일한 턴 → 사건: 사람의 요청(앞단 계획이 알아들은 말) 다음 끝낸 단계 순서대로, 요청은 사람 · 단계는 에이전트, 시각은 턴 안에 차례로, 만든 파일은 마지막 단계에
//   MN-U-02 일한 턴만: 계획 없음 · 되물음 · 멈춤 · 가벼운 턴(파일 없이) · 끝낸 단계 없음 · 도구도 파일도 없음 → 사건 없음, 앞단이 못 읽은 계획은 사람의 첫 줄을 요청으로
//   MN-U-03 행: 출처는 표가 받으면 project, 아니면 Process GPT 의 출처(요청 chat_handover · 단계 agent_delegation) + 참조의 표시(origin project) — 둘 다 프로젝트 행
//   MN-U-04 표가 받는 출처: CHECK 정의에 'project' 가 있을 때만(출처 CHECK 가 없으면 아무거나), 읽지 못하면 받지 않는 것으로
//   MN-U-05 턴마다 한 번: 같은 턴의 행이 이미 있으면 쓰지 않고, 처음엔 사건 순서대로 쓴다(앞 행에서 잰 대기 시간)
//   MN-U-06 표가 그 사이 project 를 거절하면(23514) 그 행부터 허용된 출처 + 표시로 다시 쓴다
//   MN-U-07 새로 발견(서버): 지금 제안이고 14일 전엔 제안이 아니던 것만 fresh(루틴 · 채택 · 14일 전에도 제안 → 아님), 그 시각으로 한 번 읽는다
//   MN-U-08 새로 발견(화면): 이 사람이 열어 본 적 없는 fresh 제안만 「새로」, 사람마다 이 기기에 · 오래된 것부터 SEEN_MAX 넘으면 버림 · 깨진 값은 빈 것
//   MN-U-09 말로 보내기: 프로젝트 · 직접 적은 말 → 카드(보내는 중) → 계획(재료 kind project: 요청과 끝낸 단계 순서대로, 파일 카드는 그 턴에) → 제안 넣기(프로젝트마다
//           같은 키 · 띠 project) → 카드 applied
//   MN-U-10 말로 보내기를 하지 않는 때: 프로젝트가 아님 · 직접 적은 말이 아님 · 지도 연결 없음 · 보낼 일이 없음 → 안내 한 줄(카드 없음), 계획에 새 프로세스가
//           없거나 제안 넣기가 거절하면 카드 failed(까닭과 함께)
//   MN-U-11 라우터 도구 send_to_process_map: 이름 · ack 하나(뜻은 모델이 고른다 — 낱말 규칙 없음)
// 사람 · 회사는 지어낸 것이다(한서윤, 가람컨설팅).
//   node --test test/projectMining.test.js
import test from 'node:test'
import assert from 'node:assert/strict'

const PM = await import('../lib/projectMining.js')
const F = await import('../lib/ontology/fresh.js')
const S = await import('../../src/components/ontology/fresh.js')

const T0 = '2026-12-04T01:00:00.000Z'
const T1 = '2026-12-04T01:04:00.000Z'
const said = { id: 'u-1', created_at: T0, content: { text: '가람컨설팅 계약서 초안을 만들고 조항을 검토해서 보내 줘\n금액은 지난번과 같게' } }
const workPlan = (over = {}) => ({
  understood: '계약서 초안을 만들고 조항을 검토한 뒤 보내는 일', tier: 'standard', source: 'front', state: 'done',
  steps: [{ id: 1, text: '계약서 초안 작성', state: 'done' }, { id: 2, text: '계약 조건 검토', state: 'done' }, { id: 3, text: '계약서 발송', state: 'done' }], ...over,
})
const answer = (plan = workPlan(), extra = {}) => ({ id: 'a-1', created_at: T1, content: { text: '보냈어요', plan, work: [{ tool: 'docs_create' }], ...extra } })

test('MN-U-01 일한 턴 → 요청 다음 끝낸 단계 순서대로, 요청은 사람 · 단계는 에이전트, 시각은 턴 안에서 차례로, 파일은 마지막 단계에', () => {
  const ev = PM.turnEvents({ said, answer: answer(), files: [{ name: '계약서.docx', url: '/f/1' }] })
  assert.deepEqual(ev.map((e) => [e.kind, e.label, e.actor]), [
    ['request', '계약서 초안을 만들고 조항을 검토한 뒤 보내는 일', 'person'],
    ['step', '계약서 초안 작성', 'agent'], ['step', '계약 조건 검토', 'agent'], ['step', '계약서 발송', 'agent'],
  ])
  assert.equal(ev[0].at, T0, '요청은 사람이 말한 때')
  assert.equal(ev[0].msg, 'u-1')
  assert.equal(ev.at(-1).at, T1, '마지막 단계는 답이 나온 때')
  for (let i = 1; i < ev.length; i++) assert.ok(ev[i].at > ev[i - 1].at, '시각이 차례로')
  assert.deepEqual(ev.slice(1).map((e) => [e.msg, e.step]), [['a-1', 1], ['a-1', 2], ['a-1', 3]])
  assert.deepEqual(ev.at(-1).files, [{ name: '계약서.docx', url: '/f/1' }])
  assert.equal(ev[1].files, undefined)
  // a step left undone is not a step of the case
  const part = PM.turnEvents({ said, answer: answer(workPlan({ steps: [{ text: '계약서 초안 작성', state: 'done' }, { text: '계약 조건 검토', state: 'todo' }] })) })
  assert.deepEqual(part.filter((e) => e.kind === 'step').map((e) => e.label), ['계약서 초안 작성'])
})

test('MN-U-02 일한 턴만 — 계획 없음 · 되물음 · 멈춤 · 가벼운 턴 · 끝낸 단계 없음 · 도구도 파일도 없음은 사건이 없다', () => {
  assert.deepEqual(PM.turnEvents({ said, answer: { id: 'a', created_at: T1, content: { text: '네' } } }), [])
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan({ state: 'asked' })) }), [])
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan({ state: 'stopped' })) }), [])
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan(), { stopped: true }) }), [])
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan({ tier: 'light' })) }), [], '가벼운 턴(아는 것으로 짧게 답함)')
  assert.equal(PM.turnEvents({ said, answer: answer(workPlan({ tier: 'light' })), files: [{ name: '표.xlsx' }] }).length, 4, '가벼운 턴이라도 파일을 만들었으면 일')
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan({ steps: [{ text: '읽기', state: 'todo' }] })) }), [])
  assert.deepEqual(PM.turnEvents({ said, answer: answer(workPlan(), { work: [] }) }), [], '도구도 파일도 없음')
  assert.equal(PM.didWork({ plan: workPlan(), work: [{ tool: 'x' }] }), true)
  // 앞단 계획이 없던 턴(fallback): 요청은 사람이 적은 첫 줄
  const fb = PM.turnEvents({ said, answer: answer(workPlan({ source: 'fallback' })) })
  assert.equal(fb[0].label, '가람컨설팅 계약서 초안을 만들고 조항을 검토해서 보내 줘')
})

const person = { id: 'u-han', name: '한서윤' }
const agent = { id: 'deepagents', name: '한서윤님의 에이전트', role: '에이전트' }
test('MN-U-03 행 — 출처는 project 또는 허용된 출처 + 표시, 누가 했는지는 행의 from', () => {
  const [req, step] = PM.turnEvents({ said, answer: answer() })
  const r1 = PM.rowOf(req, { caseId: 'project:t1', threadId: 't1', person, agent, ok: false })
  const r2 = PM.rowOf(step, { caseId: 'project:t1', threadId: 't1', person, agent, prev: { occurred_at: req.at }, ok: false })
  assert.equal(r1.source, 'chat_handover')
  assert.equal(r2.source, 'agent_delegation')
  assert.equal(r1.from_user_id, 'u-han'); assert.equal(r1.from_is_agent, false); assert.equal(r1.is_explicit, true)
  assert.equal(r2.from_user_id, 'deepagents'); assert.equal(r2.from_is_agent, true); assert.equal(r2.to_role, '에이전트')
  assert.equal(r1.to_user_id, 'deepagents'); assert.equal(r1.to_is_agent, true)
  assert.equal(r1.case_id, 'project:t1'); assert.equal(r1.activity_label, req.label)
  assert.deepEqual(r1.artifact_refs[0], { type: 'origin', origin: 'project', thread: 't1', msg: 'u-1', kind: 'request' })
  assert.equal(r2.artifact_refs[0].step, 1)
  assert.ok(r2.latency > 0, '앞 행에서 잰 시간')
  assert.equal(r1.latency, null)
  assert.ok(PM.isProjectRow(r1) && PM.isProjectRow(r2), '표시로 프로젝트 행')
  const r3 = PM.rowOf(step, { caseId: 'project:t1', threadId: 't1', person, agent, ok: true })
  assert.equal(r3.source, 'project')
  assert.ok(PM.isProjectRow({ source: 'project', artifact_refs: [] }))
  assert.ok(!PM.isProjectRow({ source: 'chat_handover', artifact_refs: [{ type: 'file', name: 'a' }] }))
  assert.equal(PM.caseOfProject('t1'), 'project:t1')
})

test('MN-U-04 표가 받는 출처 — CHECK 에 project 가 있을 때만', async () => {
  const old = "CHECK ((source = ANY (ARRAY['chat_handover'::text, 'agent_delegation'::text, 'todolist'::text])))"
  const next = "CHECK ((source = ANY (ARRAY['chat_handover'::text, 'agent_delegation'::text, 'todolist'::text, 'project'::text])))"
  assert.equal(PM.allowsSource([old]), false)
  assert.equal(PM.allowsSource([next]), true)
  assert.equal(PM.allowsSource(['CHECK ((latency >= 0))']), true, '출처 CHECK 가 없으면 아무거나')
  PM._resetSource()
  assert.equal(await PM.sourceAllowed(async () => [{ def: old }]), false)
  PM._resetSource()
  assert.equal(await PM.sourceAllowed(async () => [{ def: next }]), true)
  PM._resetSource()
  assert.equal(await PM.sourceAllowed(async () => { throw new Error('no table') }), false, '읽지 못하면 받지 않는 것으로')
  PM._resetSource()
})

// a fake query function: rows already there for the turn (had) · what the last row of the case was · INSERTs recorded
const fakeRun = ({ had = false, prev = null, refuse = false } = {}) => {
  const ins = []
  const run = async (sql, args) => {
    if (/^select 1 from handover_events/.test(sql)) return had ? [{ '?column?': 1 }] : []
    if (/^select to_user_id/.test(sql)) return prev ? [prev] : []
    if (/^insert into handover_events/.test(sql)) {
      if (refuse && args[2] === 'project') throw Object.assign(new Error('new row violates check constraint "handover_events_source_check"'), { code: '23514' })
      ins.push(args); return []
    }
    throw new Error(`unexpected ${sql}`)
  }
  return { run, ins }
}
test('MN-U-05 턴마다 한 번 — 같은 턴의 행이 있으면 쓰지 않고, 처음엔 사건 순서대로', async () => {
  const ev = PM.turnEvents({ said, answer: answer() })
  const a = fakeRun()
  assert.equal(await PM.writeEvents('t1', ev, { person, agent }, { run: a.run, ok: false }), 4)
  assert.deepEqual(a.ins.map((x) => [x[2], x[4], x[12]]), [
    ['chat_handover', 'u-han', '계약서 초안을 만들고 조항을 검토한 뒤 보내는 일'], ['agent_delegation', 'deepagents', '계약서 초안 작성'],
    ['agent_delegation', 'deepagents', '계약 조건 검토'], ['agent_delegation', 'deepagents', '계약서 발송'],
  ])
  assert.deepEqual(a.ins.map((x) => x[1]), Array(4).fill('project:t1'))
  assert.deepEqual(a.ins.map((x) => x[15]), ['u-1', 'a-1:1', 'a-1:2', 'a-1:3'], '턴의 메시지(단계는 그 번호까지)가 행의 trigger — (방, 받는 이, trigger) 하나에 행 하나')
  const b = fakeRun({ had: true })
  assert.equal(await PM.writeEvents('t1', ev, { person, agent }, { run: b.run, ok: false }), 0)
  assert.equal(b.ins.length, 0, '같은 턴을 두 번 쓰지 않는다')
  assert.equal(await PM.writeEvents('t1', [], { person, agent }, { run: b.run, ok: false }), 0)
  // the same turn written meanwhile (unique row per room · agent · trigger, 23505): stops there, no error
  let n = 0
  const race = async (sql, args) => { if (/^insert/.test(sql) && ++n === 2) throw Object.assign(new Error('duplicate key value violates unique constraint "uq_handover_events_agent_delegation"'), { code: '23505' }); return [] }
  assert.equal(await PM.writeEvents('t1', ev, { person, agent }, { run: race, ok: false }), 1)
})

test('MN-U-06 표가 project 를 거절하면(23514) 허용된 출처 + 표시로 다시 쓴다', async () => {
  const ev = PM.turnEvents({ said, answer: answer() })
  const a = fakeRun({ refuse: true })
  assert.equal(await PM.writeEvents('t1', ev, { person, agent }, { run: a.run, ok: true }), 4)
  assert.deepEqual(a.ins.map((x) => x[2]), ['chat_handover', 'agent_delegation', 'agent_delegation', 'agent_delegation'])
  assert.ok(a.ins.every((x) => JSON.parse(x[14])[0].origin === 'project'), '참조에 프로젝트 표시')
  const c = fakeRun()
  assert.equal(await PM.writeEvents('t2', ev, { person, agent }, { run: c.run, ok: true }), 4)
  assert.deepEqual([...new Set(c.ins.map((x) => x[2]))], ['project'], '받는 표에는 project 그대로')
  PM._resetSource()
})

test('MN-U-07 새로 발견(서버) — 지금 제안이고 14일 전엔 제안이 아니던 것만', async () => {
  const now = Date.parse('2026-12-04T00:00:00Z')
  const procs = [
    { key: 'said:project-a', status: 'suggested' }, // 14일 전엔 없었다
    { key: 'proc:b', status: 'suggested' }, // 14일 전엔 관찰 → 제안으로
    { key: 'proc:c', status: 'suggested' }, // 14일 전에도 제안
    { key: 'proc:d', status: 'adopted' },
    { key: 'r:e', status: 'suggested', kind: 'routine' },
  ]
  const asked = []
  const read = async (query, params, meta) => { asked.push(meta); return [{ key: 'proc:b', status: 'paused' }, { key: 'proc:c', status: 'suggested' }, { key: 'proc:d', status: 'suggested' }] }
  const out = await F.markFresh(procs, { now, read })
  assert.deepEqual(out.filter((p) => p.fresh).map((p) => p.key), ['said:project-a', 'proc:b'])
  assert.equal(asked.length, 1, '한 번 읽는다')
  assert.equal(asked[0].validAt, '2026-11-20T00:00:00.000Z', '14일 전')
  assert.equal(F.FRESH_DAYS, 14)
  assert.deepEqual([...F.freshKeys(procs, new Map())], ['said:project-a', 'proc:b', 'proc:c'])
})

const memStore = () => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), m } }
test('MN-U-08 새로 발견(화면) — 열어 본 적 없는 fresh 제안만, 사람마다 이 기기에', () => {
  const procs = [
    { key: 'said:project-a', status: 'suggested', fresh: true },
    { key: 'proc:b', status: 'suggested', fresh: true },
    { key: 'proc:c', status: 'suggested' },
    { key: 'proc:d', status: 'adopted', fresh: true },
    { key: 'r:e', status: 'suggested', fresh: true, kind: 'routine' },
  ]
  const st = memStore()
  assert.deepEqual(S.newOnes(procs, S.readSeen(st, 'u1')).map((p) => p.key), ['said:project-a', 'proc:b'])
  S.markSeen(st, 'u1', ['proc:b'])
  assert.deepEqual(S.newOnes(procs, S.readSeen(st, 'u1')).map((p) => p.key), ['said:project-a'])
  assert.deepEqual(S.newOnes(procs, S.readSeen(st, 'u2')).map((p) => p.key), ['said:project-a', 'proc:b'], '다른 사람은 따로')
  assert.equal(st.m.has('onto.seen.u1'), true)
  // the oldest go past SEEN_MAX; a key opened again moves to the newest
  const many = Array.from({ length: S.SEEN_MAX + 5 }, (_, i) => `k${i}`)
  S.markSeen(st, 'u3', many)
  const kept = S.readSeen(st, 'u3')
  assert.equal(kept.size, S.SEEN_MAX)
  assert.ok(!kept.has('k0') && kept.has(`k${S.SEEN_MAX + 4}`))
  st.setItem('onto.seen.u4', '{broken')
  assert.equal(S.readSeen(st, 'u4').size, 0, '깨진 값은 빈 것')
  assert.equal(S.readSeen(null, 'u4').size, 0)
  assert.equal(S.isNew({ key: 'x', status: 'suggested', fresh: true }, new Set(['x'])), false)
})

// ---------- 말로 보내기 ----------
const THREAD = 't-proj'
const rows = () => [
  { id: 'm1', role: 'user', kind: 'text', created_at: '2026-12-01T01:00:00Z', content: { text: '가람컨설팅 계약 요청 메일을 확인해 줘' } },
  { id: 'm2', role: 'agent', kind: 'text', created_at: '2026-12-01T01:02:00Z', content: { text: '확인했어요', plan: workPlan({ understood: '계약 요청 메일 확인', steps: [{ text: '계약 요청 확인', state: 'done' }] }), work: [{ tool: 'mail_read' }] } },
  { id: 'm3', role: 'user', kind: 'text', created_at: '2026-12-01T02:00:00Z', content: { text: '그럼 계약서 초안 만들어서 검토하고 보내 줘' } },
  { id: 'm4', role: 'agent', kind: 'text', created_at: '2026-12-01T02:06:00Z', content: { text: '보냈어요', plan: workPlan(), work: [{ tool: 'docs_create' }] } },
  { id: 'm5', role: 'agent', kind: 'file', created_at: '2026-12-01T02:06:01Z', content: { name: '계약서.docx', url: '/f/2' } },
  { id: 'm6', role: 'user', kind: 'text', created_at: '2026-12-01T03:00:00Z', content: { text: '고마워' } },
  { id: 'm7', role: 'agent', kind: 'text', created_at: '2026-12-01T03:00:05Z', content: { text: '네', plan: workPlan({ tier: 'light', steps: [{ text: '인사', state: 'done' }] }), work: [] } },
]
const harness = ({ kind = 'project', plan = null, propose = null, enabled = true, list = rows } = {}) => {
  const posted = [], updated = [], calls = { plan: [], propose: [] }
  const deps = {
    thread: async () => ({ id: THREAD, kind, title: '가람컨설팅 계약' }),
    rows: async () => list(),
    post: async (u, t, role, k, content) => { const m = { id: `p${posted.length + 1}`, kind: k, content }; posted.push(m); return m },
    update: async (u, id, content) => { updated.push({ id, content }); return { id, content } },
    plan: async (u, args) => { calls.plan.push(args); return plan ? plan(args) : { scope: 'new', name: '계약 처리', ops: [{ op: 'new_process', args: { name: '계약 처리', steps: [{ name: '계약 요청 확인' }, { name: '계약서 초안 작성' }] } }], after: { tasks: [], edges: [] } } },
    propose: async (u, args) => { calls.propose.push(args); if (propose) return propose(args); return { proc: { key: args.key, name: '계약 처리' }, applied: [{ id: 'c1', op: 'new_process', label: '새 프로세스 「계약 처리」' }], suggested: true } },
    enabled, wait: true,
  }
  return { deps, posted, updated, calls }
}
const me = { id: 'u-han', email: 'pro-projmining-han@uengine.org' }

test('MN-U-09 말로 보내기 — 프로젝트의 요청 · 끝낸 단계로 계획 → 제안 넣기(프로젝트마다 같은 키, 띠 project) → 카드 applied', async () => {
  const h = harness()
  const card = await PM.sendByWords(me, { threadId: THREAD, said: '이 프로젝트 내용을 프로세스 지도로 보내 줘', own: true, tag: { conv: 'c9' } }, h.deps)
  assert.equal(card.kind, 'onto-edit')
  assert.deepEqual({ ...card.content, words: undefined }, { state: 'pending', words: undefined, proc: null, from: 'project', project: { id: THREAD, title: '가람컨설팅 계약' }, conv: 'c9' })
  const [args] = h.calls.plan
  assert.equal(args.materials.length, 1)
  const mat = args.materials[0]
  assert.equal(mat.kind, 'project'); assert.equal(mat.name, '가람컨설팅 계약')
  const lines = mat.text.split('\n')
  assert.deepEqual(lines, ['요청 1: 계약 요청 메일 확인', '  - 끝낸 단계: 계약 요청 확인', '요청 2: 계약서 초안을 만들고 조항을 검토한 뒤 보내는 일',
    '  - 끝낸 단계: 계약서 초안 작성', '  - 끝낸 단계: 계약 조건 검토', '  - 끝낸 단계: 계약서 발송'], '일한 턴만, 순서대로(인사 턴 없음)')
  assert.ok(args.words.startsWith('이 프로젝트 내용을 프로세스 지도로 보내 줘'))
  const [p] = h.calls.propose
  assert.equal(p.key, PM.processKeyOf(THREAD)); assert.match(p.key, /^said:project-[0-9a-f]{10}$/)
  assert.equal(p.band, 'project'); assert.equal(p.from, 'project')
  assert.equal(p.ops[0].op, 'new_process')
  assert.equal(h.updated.length, 1)
  assert.equal(h.updated[0].id, card.id)
  assert.equal(h.updated[0].content.state, 'applied')
  assert.equal(h.updated[0].content.applied.proc.key, p.key)
  assert.equal(h.updated[0].content.plan.name, '계약 처리', '이름은 모델이 지은 것')
  assert.equal(PM.processKeyOf(THREAD), p.key, '같은 프로젝트는 같은 키')
  assert.notEqual(PM.processKeyOf('t-other'), p.key)
  // a file card of a turn goes with that turn's answer (the light turn's would not make it a work turn here: it had none)
  const turns = PM.projectTurns([{ ...rows()[2] }, { ...rows()[3], made: [{ name: '계약서.docx' }] }])
  assert.equal(turns.length, 1); assert.equal(turns[0].steps.length, 3)
})

test('MN-U-10 말로 보내기를 하지 않는 때 — 안내 한 줄 또는 카드 failed', async () => {
  const say = async (opts, words = '프로세스 마이닝으로 전달해', own = true) => { const h = harness(opts); await PM.sendByWords(me, { threadId: THREAD, said: words, own }, h.deps); return h }
  let h = await say({ kind: 'chat' })
  assert.equal(h.posted.length, 1); assert.equal(h.posted[0].kind, 'text'); assert.match(h.posted[0].content.text, /프로젝트 안에서/)
  assert.equal(h.calls.plan.length, 0)
  h = await say({}, '프로세스 마이닝으로 전달해', false)
  assert.equal(h.posted[0].kind, 'text'); assert.match(h.posted[0].content.text, /직접 적은 말/); assert.equal(h.calls.plan.length, 0)
  h = await say({ enabled: false })
  assert.equal(h.posted[0].kind, 'text'); assert.match(h.posted[0].content.text, /연결되어 있지 않아/)
  h = await say({ list: () => rows().slice(5) })
  assert.equal(h.posted[0].kind, 'text'); assert.match(h.posted[0].content.text, /아직 지도로 보낼 만한 일이 없어요/); assert.equal(h.calls.plan.length, 0)
  h = await say({ plan: () => ({ scope: 'new', ops: [], question: '어떤 일을 프로세스로 볼까요?' }) })
  assert.equal(h.posted[0].kind, 'onto-edit')
  assert.deepEqual(h.updated.map((u) => [u.content.state, u.content.error]), [['failed', '어떤 일을 프로세스로 볼까요?']])
  assert.equal(h.calls.propose.length, 0)
  h = await say({ propose: () => { throw Object.assign(new Error('이 프로젝트는 이미 「계약 처리」 프로세스로 지도에 보냈고, 지금은 채택 단계예요'), { status: 409 }) } })
  assert.deepEqual(h.updated.map((u) => u.content.state), ['failed'])
  assert.match(h.updated[0].content.error, /이미 「계약 처리」/)
})

test('MN-U-11 라우터 도구 send_to_process_map — ack 하나, 뜻은 모델이 고른다', () => {
  assert.equal(PM.ROUTER_TOOL.function.name, 'send_to_process_map')
  assert.deepEqual(PM.ROUTER_TOOL.function.parameters.required, ['ack'])
  const m = PM.materialOf('가람컨설팅 계약', [{ request: 'a', steps: Array(100).fill('b') }])
  assert.equal(m.text.split('\n').length, 60, '재료는 60줄까지')
})
