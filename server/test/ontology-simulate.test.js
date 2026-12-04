// 시뮬레이션(lib/ontology/simulate.js — 순수): 지도 그대로 건 하나를 걸어 보기. 모델 · DB · 그래프 없음. 지도는 말로 만든 프로세스의
// 흐름(refine.js normFix → baseOf → refinedView), 레인 · 맡을 사람 · 컴퓨터는 시험이 넣는다. 회사 · 사람은 지어낸 것(한빛정밀 · 정하윤 · 문태경).
//   SIM-01 1,200만 원: 재무 검토를 지나 · 견적서 작성은 영업 레인(AI 초안 먼저)의 Claude Code · 템플릿 폴더 · 양식 · 체크포인트(완료 기준 —
//          목록 하나, 옛 done 을 합친 것)
//   SIM-02 500만 원: 재무 검토를 건너뜀 · 갈림은 금액으로
//   SIM-03 컴퓨터 꺼짐: 다음 순위(업무 에이전트)로, 건너뛴 까닭 no_device · 설치 안 됨 · 로그인 안 됨
//   SIM-04 멈추는 곳: 제안(단계마다 확인)은 사람 단계가 묻고, 자동은 책임 단계만 · 되돌릴 수 없는 에이전트 단계는 초안 먼저
//   SIM-05 채택 전 점검: 체크포인트 없음(no_checkpoints) · 맡을 사람 없음 · 돌릴 에이전트 없음(deepagents 1순위) · 읽을 수 없는 폴더 · 조건 없는 갈림
//   SIM-06 사람이 고른 길이 금액보다 먼저 · 끝도 고를 수 있음
//   SIM-07 요약: 사람 수 · 에이전트 단계 · 멈춤 · 보통 시간
//   SIM-08 되풀이는 세 번까지 · 나란히 하는 두 일은 둘 다 한 뒤 합류
//   SIM-09 pickFallback(트랙 A pickAgent 와 같은 꼴): 1순위 deepagents 거절 · 모르는 이름 · 일 받기 끔
process.env.PRO_ONTOLOGY_BOLT_URL = ''
import test from 'node:test'
import assert from 'node:assert/strict'
import { simulate, pickFallback, planFallback, agentsOf, choicesOf, DEFAULT_LANE } from '../lib/ontology/simulate.js'
import { normFix, baseOf, refinedView } from '../lib/ontology/refine.js'
import { toDefinition, taskDefinition } from '../lib/ontology/taskdef.js'
import { END } from '../lib/ontology/stats.js'

const HA = 'a0a0a0a0-0000-4000-8000-0000000000a1', MUN = 'a0a0a0a0-0000-4000-8000-0000000000a2'
const md = (front, body = '') => toDefinition({ kind: 'task', ...front }, body)
const QUOTE = {
  name: '견적 요청 처리', start: '요청 접수',
  steps: [{ name: '요청 접수', role: '영업' }, { name: '견적서 작성', role: '영업' }, { name: '재무 검토', role: '재무' }, { name: '대표 승인', role: '대표' }, { name: '고객 회신', role: '영업' }],
  ways: [{ from: '요청 접수', to: '견적서 작성' }, { from: '견적서 작성', to: '재무 검토', when: { amount: { op: '>=', value: 10_000_000 } } },
    { from: '견적서 작성', to: '대표 승인', when: { amount: { op: '<', value: 10_000_000 } } }, { from: '재무 검토', to: '대표 승인' }, { from: '대표 승인', to: '고객 회신' }, { from: '고객 회신', to: '끝' }],
}
// (체크포인트 하나: 견적서 작성 · 재무 검토는 옛 모양 그대로의 글 — checkpoints 와 done 둘, done 만 — 마이그레이션 없이 합쳐 읽힌다)
const DEFS = {
  '요청 접수': md({ name: '요청 접수', checkpoints: ['요청 품목 · 수량 확인'] }),
  '견적서 작성': '---\nname: 견적서 작성\nkind: task\ncheckpoints:\n  - 단가는 지난 견적과 비교\n  - 납기 기재\ndone:\n  - 견적서.xlsx 첨부\n  - 합계 금액 확인\n  - 유효기간 기재\noutputs:\n  - name: 견적서\n    template: 견적서.xlsx\n---\n',
  '재무 검토': '---\nname: 재무 검토\nkind: task\ndone:\n  - 마진 15% 이상\n---\n',
  '대표 승인': md({ name: '대표 승인', checkpoints: ['승인 또는 반려'] }),
}
function viewOf(args = QUOTE, { pinned = [], defs = DEFS } = {}) {
  const np = normFix({ op: 'new_process', args })
  const tasks = np.args.steps.map((s) => ({ key: s.name, role: s.role, n: 0, status: 'active', kind: 'said', pinned: pinned.includes(s.name), ...(defs[s.name] ? { definition_md: defs[s.name] } : {}) }))
  const proc = { key: 'said:hanbit', name: args.name, kind: 'flow', status: 'suggested', theta: 0.05, entries: [args.start], tasks: tasks.map((t) => t.key) }
  const cs = [{ id: 'n', ...np }]
  return refinedView(baseOf({ tasks, edges: [], processes: [proc] }, proc, cs), cs)
}
async function defsOf(view) {
  const out = new Map()
  for (const [k, t] of view.tasks) out.set(k, await taskDefinition(k, t))
  return out
}
const DEVICE = { caps: { clis: { 'claude-code': { installed: true, loggedIn: true }, codex: { installed: true, loggedIn: true } } }, prefs: { enabled: true } }
const LANES = () => new Map([
  ['영업', { mode: 'draft', agents: ['local:claude-code', 'local:codex', 'onto'], waitMinutes: null, folders: [{ folderId: 'f-quote', label: '견적 템플릿' }], from: 'process' }],
  ['재무', { mode: 'complete', agents: ['onto'], waitMinutes: null, folders: [], from: 'process' }],
])
const BINDINGS = () => new Map([['영업', { role: '영업', userId: HA, name: '정하윤', from: 'settings' }], ['대표', { role: '대표', userId: MUN, name: '문태경', from: 'settings' }],
  ['재무', { role: '재무', userId: null, name: '', from: 'none' }]])
async function run(over = {}, view = viewOf()) {
  return simulate({ view, entry: '요청 접수', theta: 0.05, defs: await defsOf(view), lanes: LANES(), processFolders: [{ folderId: 'f-rules', label: '회사 규정' }], bindings: BINDINGS(),
    devices: new Map([[HA, DEVICE]]), mode: 'hotl', ...over })
}
const at = (r, k) => r.steps.find((s) => s.task === k)

test('SIM-01 1,200만 원: 재무 검토를 지나고, 견적서 작성은 영업 레인의 Claude Code 가 초안 · 폴더 · 양식 · 체크포인트(완료 기준) 하나', async () => {
  const r = await run({ amount: 12_000_000 })
  assert.deepEqual(r.steps.map((s) => s.task), ['요청 접수', '견적서 작성', '재무 검토', '대표 승인', '고객 회신'])
  const q = at(r, '견적서 작성')
  assert.equal(q.kind, 'draft')
  assert.equal(q.agent, 'local:claude-code')
  assert.deepEqual(q.tried, [])
  assert.deepEqual(q.person, { id: HA, name: '정하윤', from: 'settings' })
  assert.deepEqual(q.folders, [{ folderId: 'f-quote', label: '견적 템플릿', readable: true }, { folderId: 'f-rules', label: '회사 규정', readable: true }])
  assert.equal(q.form, '견적서.xlsx')
  assert.deepEqual(q.checkpoints, ['단가는 지난 견적과 비교', '납기 기재', '견적서.xlsx 첨부', '합계 금액 확인', '유효기간 기재'], '옛 done 은 checkpoints 뒤에')
  assert.equal(q.checklist, undefined)
  assert.equal(q.done, undefined)
  assert.deepEqual(at(r, '재무 검토').checkpoints, ['마진 15% 이상'], 'done 만 있던 옛 정의')
  assert.equal(q.next.how, 'amount')
  assert.equal(q.next.to, '재무 검토')
  const f = at(r, '재무 검토')
  assert.deepEqual([f.kind, f.agent, f.person], ['agent', 'onto', undefined], '재무 레인은 업무 에이전트가 끝까지 — 맡을 사람 없어도 멈추지 않음')
  assert.equal(at(r, '요청 접수').kind, 'draft', '레인 설정은 그 역할의 모든 단계에')
  assert.equal(at(r, '대표 승인').kind, 'person')
  assert.equal(r.summary.ended, 'end')
  assert.equal(at(r, '고객 회신').next.to, '끝')
})

test('SIM-02 500만 원: 재무 검토를 건너뛴다', async () => {
  const r = await run({ amount: 5_000_000 })
  assert.deepEqual(r.steps.map((s) => s.task), ['요청 접수', '견적서 작성', '대표 승인', '고객 회신'])
  assert.match(at(r, '견적서 작성').next.why, /5,000,000원/)
  // no amount: the most common way, unsure (no model reads it)
  const r2 = await run({})
  assert.equal(at(r2, '견적서 작성').next.how, 'common')
  assert.equal(at(r2, '견적서 작성').next.unsure, true)
})

test('SIM-03 담당자 컴퓨터 꺼짐 · CLI 없음 · 로그인 안 됨: 다음 순위로, 건너뛴 까닭과 함께', async () => {
  const off = await run({ amount: 5_000_000, offline: new Set([HA]) })
  assert.equal(at(off, '견적서 작성').agent, 'onto')
  assert.deepEqual(at(off, '견적서 작성').tried, [{ agent: 'local:claude-code', why: 'no_device' }, { agent: 'local:codex', why: 'no_device' }])
  const all = await run({ amount: 5_000_000, offline: new Set(['*']) })
  assert.equal(at(all, '견적서 작성').agent, 'onto')
  const half = await run({ amount: 5_000_000, devices: new Map([[HA, { caps: { clis: { 'claude-code': { installed: true, loggedIn: false } } }, prefs: {} }]]) })
  assert.deepEqual(at(half, '견적서 작성').tried, [{ agent: 'local:claude-code', why: 'not_runnable' }, { agent: 'local:codex', why: 'not_installed' }])
  // a lane that waits before the next one: the wait is shown on the step that would wait
  const lanes = LANES(); lanes.set('영업', { ...lanes.get('영업'), waitMinutes: 30 })
  const wait = await run({ amount: 5_000_000, offline: new Set([HA]), lanes })
  assert.equal(at(wait, '견적서 작성').waitMinutes, 30)
})

test('SIM-04 멈추는 곳: 제안은 사람 단계마다 묻고, 자동은 책임 · 되돌릴 수 없는 단계만', async () => {
  const hitl = await run({ amount: 5_000_000, mode: 'hitl' })
  assert.equal(at(hitl, '대표 승인').stop, 'ask')
  assert.match(at(hitl, '대표 승인').why, /단계마다 사람이 정해요/)
  assert.equal(at(hitl, '견적서 작성').stop, 'ask', '초안 단계도 제안에서는 묻는다')
  const hotl = await run({ amount: 5_000_000 })
  assert.equal(at(hotl, '대표 승인').stop, undefined)
  assert.equal(at(hotl, '견적서 작성').stop, undefined)
  const facts = new Map([['재무 검토', { responsible: { on: true, why: ['다듬기에서 「사람이 꼭」으로 정했어요'] }, irreversible: { on: false } }]])
  const r = await run({ amount: 12_000_000, facts })
  assert.equal(at(r, '재무 검토').stop, 'ask')
  assert.match(at(r, '재무 검토').why, /책임 단계/)
  const out = new Map([['재무 검토', { responsible: { on: false }, irreversible: { on: true } }]])
  assert.equal(at(await run({ amount: 12_000_000, facts: out }), '재무 검토').stop, 'draft_first')
})

test('SIM-05 채택 전 점검: 체크포인트 · 맡을 사람 · 돌릴 에이전트 · 폴더 · 조건 없는 갈림', async () => {
  const b = BINDINGS(); b.set('대표', { role: '대표', userId: null, name: '', from: 'none' })
  const lanes = LANES(); lanes.set('재무', { mode: 'complete', agents: ['deepagents'], waitMinutes: null, folders: [], from: 'process' })
  const r = await run({ amount: 12_000_000, bindings: b, lanes, folders: { exists: new Set(['f-quote']), readable: new Map([[HA, new Set(['f-quote'])]]) } })
  const kinds = r.warnings.map((w) => `${w.kind}:${w.at}`)
  assert.ok(kinds.includes('no_checkpoints:고객 회신'))
  assert.ok(!kinds.some((k) => /^no_checkpoints:(견적서 작성|재무 검토)$/.test(k)), '옛 done 만 있던 단계도 체크포인트가 있다')
  assert.ok(!kinds.some((k) => k.startsWith('no_done')))
  assert.match(r.warnings.find((w) => w.kind === 'no_checkpoints').text, /「고객 회신」에 체크포인트\(완료 기준\)가 없어요/)
  assert.ok(kinds.includes('no_person:대표'))
  assert.ok(kinds.includes('no_agent:재무 검토'))
  assert.ok(kinds.includes('folder_unreadable:f-rules'), '없어진 프로세스 폴더')
  assert.ok(!kinds.includes('no_person:재무'), '에이전트가 끝까지 하는 레인은 사람이 없어도 됨')
  assert.ok(!kinds.some((k) => k.startsWith('no_condition')), '금액 갈림은 조건이 있음')
  assert.equal(at(r, '재무 검토').stop, 'no_agent')
  assert.deepEqual(at(r, '재무 검토').tried, [{ agent: 'deepagents', why: 'not_first' }])
  assert.equal(at(r, '대표 승인').stop, 'no_person')
  assert.ok(r.warnings.every((w) => w.text))
  // a split nobody gave a condition
  const bare = viewOf({ ...QUOTE, ways: QUOTE.ways.map(({ when, ...w }) => w) })
  const r2 = await run({}, bare)
  assert.ok(r2.warnings.some((w) => w.kind === 'no_condition' && w.at === '견적서 작성'))
  // warnings cover the whole process, not only the way walked (500만 원 does not pass 재무 검토)
  const r3 = await run({ amount: 5_000_000, lanes })
  assert.ok(r3.warnings.some((w) => w.kind === 'no_agent' && w.at === '재무 검토'))
})

test('SIM-06 사람이 고른 길이 금액보다 먼저 · 끝도 고를 수 있다', async () => {
  const r = await run({ amount: 12_000_000, choices: { '견적서 작성': '대표 승인' } })
  assert.deepEqual(r.steps.map((s) => s.task), ['요청 접수', '견적서 작성', '대표 승인', '고객 회신'])
  assert.equal(at(r, '견적서 작성').next.how, 'chosen')
  assert.deepEqual([...choicesOf([{ at: '대표 승인', to: '끝' }])], [['대표 승인', END]])
  const v = viewOf({ ...QUOTE, ways: [...QUOTE.ways, { from: '대표 승인', to: '끝', when: { text: '반려' } }] })
  const r2 = await run({ amount: 5_000_000, choices: [{ at: '대표 승인', to: '끝' }] }, v)
  assert.equal(r2.steps.at(-1).task, '대표 승인')
  assert.equal(r2.steps.at(-1).next.to, '끝')
  // a choice that is not a way out of the step is not taken
  const r3 = await run({ amount: 5_000_000, choices: { '견적서 작성': '고객 회신' } })
  assert.equal(at(r3, '견적서 작성').next.how, 'amount')
})

test('SIM-07 요약: 사람 · 에이전트 단계 · 멈춤 · 보통 시간', async () => {
  const typical = new Map([['요청 접수', 10], ['견적서 작성', 90], ['재무 검토', 20], ['대표 승인', 30], ['고객 회신', 15]])
  const r = await run({ amount: 12_000_000, typical, mode: 'hitl' })
  assert.equal(r.summary.people, 2, '정하윤 · 문태경')
  assert.equal(r.summary.agents, 4, '영업 레인의 초안 셋 · 재무 검토')
  assert.equal(r.summary.stops, r.steps.filter((s) => s.stop).length)
  assert.equal(r.summary.minutes, 165)
  assert.equal(at(r, '견적서 작성').typicalMin, 90)
  const pinned = await run({ amount: 5_000_000 }, viewOf(QUOTE, { pinned: ['요청 접수'] }))
  assert.equal(at(pinned, '요청 접수').pinned, true)
  assert.equal(at(pinned, '고객 회신').pinned, false)
})

test('SIM-08 되풀이는 세 번까지 · 나란히 하는 두 일은 둘 다 한 뒤 합류', async () => {
  // 보완 요청이 잦은 흐름: 검토 → 작성(90%) — 세 번째 뒤에는 끝으로
  const loop = viewOf({ name: '보완', start: '초안 작성', steps: [{ name: '초안 작성', role: '영업' }, { name: '초안 검토', role: '대표' }],
    ways: [{ from: '초안 작성', to: '초안 검토' }, { from: '초안 검토', to: '초안 작성' }, { from: '초안 검토', to: '끝' }] }, { defs: {} })
  for (const e of loop.edges) if (e.from === '초안 검토') e.p = e.to === END ? 0.1 : 0.9
  const r = simulate({ view: loop, entry: '초안 작성', theta: 0.05, bindings: BINDINGS(), mode: 'hotl' })
  assert.deepEqual(r.steps.map((s) => s.task), ['초안 작성', '초안 검토', '초안 작성', '초안 검토', '초안 작성', '초안 검토'])
  assert.equal(r.steps.at(-1).next.to, '끝')
  const par = viewOf({ ...QUOTE, steps: [...QUOTE.steps, { name: '법무 검토', role: '법무' }],
    ways: [{ from: '요청 접수', to: '견적서 작성' }, { from: '견적서 작성', to: '재무 검토' }, { from: '재무 검토', to: '법무 검토' }, { from: '법무 검토', to: '대표 승인' }, { from: '대표 승인', to: '고객 회신' }, { from: '고객 회신', to: '끝' }],
    parallel: [['재무 검토', '법무 검토']] })
  const r2 = await run({}, par)
  assert.deepEqual(r2.steps.map((s) => s.task), ['요청 접수', '견적서 작성', '재무 검토', '법무 검토', '대표 승인', '고객 회신'])
  assert.equal(at(r2, '견적서 작성').next.how, 'parallel')
  assert.deepEqual([at(r2, '재무 검토').parallel, at(r2, '법무 검토').parallel], ['견적서 작성', '견적서 작성'])
  assert.equal(at(r2, '대표 승인').via.how, 'join')
  assert.throws(() => simulate({ view: par, entry: '없는 일' }), /이 프로세스에 없어요/)
})

test('SIM-09 에이전트 고르기(pickFallback)와 하는 이', () => {
  assert.deepEqual(pickFallback(['deepagents', 'onto'], null).tried, [{ agent: 'deepagents', why: 'not_first' }])
  assert.equal(pickFallback(['deepagents', 'onto'], null).agent, 'onto')
  assert.equal(pickFallback(['onto', 'deepagents'], null).agent, 'onto')
  assert.deepEqual(pickFallback(['robot', 'onto'], null).tried, [{ agent: 'robot', why: 'unknown' }])
  assert.deepEqual(pickFallback(['local:codex', 'deepagents'], { caps: DEVICE.caps, prefs: { enabled: false } }), { agent: 'deepagents', serverAgent: 'deepagents', local: false, offline: 'server', waitMinutes: null, tried: [{ agent: 'local:codex', why: 'disabled' }] })
  const p = pickFallback(['local:codex', 'deepagents'], DEVICE, { waitMinutes: 20 })
  assert.deepEqual([p.agent, p.local, p.serverAgent, p.offline, p.waitMinutes], ['local:codex', true, 'deepagents', 'wait', 20])
  assert.equal(pickFallback([], DEVICE).agent, null)
  // who does it (트랙 A stepPlan 과 같은 규칙): 레인 설정이 있으면 레인이, 없거나 일이 스스로 정했으면 일 정의 · 자동 프로세스는 초안
  assert.equal(planFallback({ runner: 'agent' }, { mode: 'complete', from: null }).kind, 'agent', '레인 설정이 없으면 일 정의대로')
  assert.equal(planFallback({ runner: 'agent' }, { mode: 'person', from: 'process' }).kind, 'person', '레인이 정하면 레인대로')
  assert.equal(planFallback({ runner: 'person' }, { mode: 'draft', from: 'company' }).kind, 'draft')
  assert.equal(planFallback({ runner: 'draft' }, { mode: 'person', from: 'task' }).kind, 'draft', '「이 일만」은 일 정의대로')
  assert.equal(planFallback({}, DEFAULT_LANE).kind, 'person')
  assert.equal(planFallback({}, DEFAULT_LANE, { adopted: true }).kind, 'draft', '자동 프로세스는 사람 단계도 초안 먼저')
  // a person with several desktops: one that can run it is enough
  assert.equal(pickFallback(['local:codex', 'onto'], [{ caps: {}, prefs: {} }, DEVICE]).agent, 'local:codex')
  assert.deepEqual(pickFallback(['local:codex', 'onto'], [{ caps: DEVICE.caps, prefs: { enabled: false } }]).tried, [{ agent: 'local:codex', why: 'disabled' }])
  assert.deepEqual(agentsOf({ local: { agent: 'codex', serverAgent: 'deepagents' } }, DEFAULT_LANE), ['local:codex', 'deepagents'])
  assert.deepEqual(agentsOf({ agent: 'cliagents' }, { mode: 'complete', agents: ['onto'] }), ['onto'], '레인의 순서가 먼저')
})

// 검토 C4: 레인 목록에서 아무것도 돌릴 수 없을 때 — 실행(localAgents/steps.js take)과 같은 답. 기다리는 레인은 담당자 컴퓨터를 기다리고
// (stop 'wait'), 아니면 그 레인의 담당자가 직접 한다(stop 'no_agent') — 목록에 없는 서버 에이전트(업무 에이전트)로 가지 않는다. 빈 목록은
// 업무 에이전트(서버의 기본): 멈춤도 경고도 없다.
test('SIM-10 돌릴 에이전트가 없을 때: 기다림 · 담당자 · 빈 목록은 업무 에이전트 (실행과 같은 규칙)', async () => {
  const { pickAgent } = await import('../lib/localAgents/agents.js')
  const { stepPlan } = await import('../lib/ontology/lanes.js')
  const cliOnly = (x = {}) => { const l = LANES(); l.set('영업', { mode: 'draft', agents: ['local:claude-code', 'local:codex'], waitMinutes: null, folders: [], from: 'process', ...x }); return l }
  // the person's computer off: nothing in the list runs → the person, no business agent
  const off = await run({ amount: 5_000_000, lanes: cliOnly(), offline: [HA], pick: pickAgent, plan: stepPlan })
  const q = at(off, '견적서 작성')
  assert.deepEqual([q.kind, q.agent, q.stop, q.then], ['draft', null, 'no_agent', 'person'])
  assert.match(q.why, /담당자가 직접/)
  assert.deepEqual(q.tried.map((x) => x.why), ['no_device', 'no_device'])
  assert.ok(off.warnings.some((w) => w.kind === 'no_agent' && w.at === '견적서 작성'))
  // the lane waits: it waits for the computer first
  const wait = await run({ amount: 5_000_000, lanes: cliOnly({ waitMinutes: 45 }), offline: [HA], pick: pickAgent, plan: stepPlan })
  assert.deepEqual([at(wait, '견적서 작성').stop, at(wait, '견적서 작성').then, at(wait, '견적서 작성').waitMinutes], ['wait', 'wait', 45])
  assert.match(at(wait, '견적서 작성').why, /45분/)
  // the computer on: its CLI drafts it, no stop
  const on = await run({ amount: 5_000_000, lanes: cliOnly(), pick: pickAgent, plan: stepPlan })
  assert.deepEqual([at(on, '견적서 작성').agent, at(on, '견적서 작성').stop], ['local:claude-code', undefined])
  // an AI lane with an empty list: the business agent, no stop, no warning (and no 「AI 레인인데 에이전트 없음」 badge — procbpmn)
  const empty = LANES(); empty.set('재무', { mode: 'complete', agents: [], waitMinutes: null, folders: [], from: 'process' })
  const e = await run({ amount: 12_000_000, lanes: empty, pick: pickAgent, plan: stepPlan })
  assert.deepEqual([at(e, '재무 검토').kind, at(e, '재무 검토').agent, at(e, '재무 검토').stop], ['agent', 'onto', undefined])
  assert.ok(!e.warnings.some((w) => w.kind === 'no_agent'))
  // an activity's own deepagents (no lane list) runs on the business agent, as the engines run it
  const { agentsOf } = await import('../lib/ontology/simulate.js')
  assert.deepEqual(agentsOf({ agent: 'deepagents' }, DEFAULT_LANE), ['onto'])
  // the runtime's pick says the same: nothing runs → fallback the person; a list with a server agent → that one
  assert.deepEqual([pickAgent(['local:claude-code', 'local:codex'], null).agent, pickAgent(['local:claude-code', 'local:codex'], null).fallback], [null, 'person'])
  assert.equal(pickAgent(['local:claude-code', 'deepagents'], DEVICE).fallback, 'deepagents')
  assert.equal(pickAgent(['local:claude-code', 'local:codex'], DEVICE).fallback, 'person', '목록에 서버 에이전트가 없으면 데스크톱이 꺼져도 담당자에게')
  assert.equal(pickAgent([], DEVICE).fallback, 'onto')
})

// 검토 S3: 회사 관리자가 아니면 사람마다의 폴더 읽기 권한 · 컴퓨터에서 에이전트를 건너뛴 까닭을 보이지 않는다 — 걸음 · 하는 이 · 고른 에이전트 ·
// 멈춤과 그 까닭은 그대로(procbpmn.js limitedView)
test('SIM-11 관리자가 아닌 사람의 시뮬레이션: 걸음은 같고 사람마다의 사정은 빠진다', async () => {
  const { limitedView } = await import('../lib/ontology/procbpmn.js')
  const full = await run({ amount: 12_000_000, offline: [HA], folders: { exists: new Set(['f-quote']), readable: new Map([[HA, new Set()]]) } })
  assert.ok(full.steps.some((s) => s.tried.length))
  assert.ok(full.steps.some((s) => s.folders.some((f) => f.readable === false)))
  assert.ok(full.warnings.some((w) => w.kind === 'folder_unreadable'))
  const lim = limitedView(full)
  assert.deepEqual(lim.steps.map((s) => [s.task, s.kind, s.agent, s.stop, s.why, s.person?.id]), full.steps.map((s) => [s.task, s.kind, s.agent, s.stop, s.why, s.person?.id]))
  assert.ok(lim.steps.every((s) => Array.isArray(s.tried) && !s.tried.length))
  assert.ok(lim.steps.every((s) => s.folders.every((f) => !('readable' in f) && f.folderId)))
  assert.ok(!lim.warnings.some((w) => w.kind === 'folder_unreadable'))
  assert.deepEqual(lim.warnings, full.warnings.filter((w) => w.kind !== 'folder_unreadable'))
  assert.deepEqual(lim.summary, full.summary)
})

test('SIM-12 영어 모드의 경고 · 멈춤 글', async () => {
  const { withLang } = await import('../lib/lang.js')
  const b = BINDINGS(); b.set('대표', { role: '대표', userId: null, name: '', from: 'none' })
  const r = await withLang('en', () => run({ amount: 12_000_000, bindings: b, lanes: (() => { const l = LANES(); l.set('재무', { mode: 'complete', agents: ['deepagents'], folders: [], from: 'process' }); return l })() }))
  const text = (kind) => r.warnings.find((w) => w.kind === kind)?.text || ''
  assert.match(text('no_person'), /^Nobody holds "대표"/)
  assert.match(text('no_agent'), /^No agent can run "재무 검토"/)
  assert.match(text('no_checkpoints'), /has no checkpoints \(definition of done\)/)
  assert.match(at(r, '재무 검토').why, /assignee does it/)
  assert.ok(r.warnings.every((w) => !/[가-힣]{2,}(이에요|어요|해요)/.test(w.text)), r.warnings.map((w) => w.text).join(' / '))
})
