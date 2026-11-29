// 레인 설정(lib/ontology/lanes.js — 계약 lib/ontology/contracts.md, 녹화 rec-1815): 저장할 값 거르기, 이력 표의 「가장 늦은 줄이 지금 설정」,
// 읽는 순서(일 정의 → 프로세스 → 회사 → 없음), 건에 고정한 레인, 단계의 꼴(사람 · 초안 · 에이전트)과 로컬 CLI 설정. 모두 순수 — DB · 그래프 없음.
// Run: node --test test/ontology-lanes.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as LN from '../lib/ontology/lanes.js'
import { normalize } from '../lib/localAgents/agents.js'
import { flowOrder, END } from '../lib/ontology/refine.js'

const F1 = '11111111-1111-4111-8111-111111111111'
const F2 = '22222222-2222-4222-8222-222222222222'
const F3 = '33333333-3333-4333-8333-333333333333'
const row = (proc, role, x = {}, at = '2026-11-29T09:00:00Z') => ({ proc_key: proc, role, mode: null, agents: [], wait_minutes: null, folders: [], cleared: false, at, ...x })

test('저장할 값: 모드 · 에이전트 이름 · 순서 · 1순위 제한 · 기다림 · 폴더', () => {
  assert.deepEqual(LN.cleanLane({ mode: 'draft', agents: ['local:claude-code', 'local:codex', 'onto', 'local:codex'], waitMinutes: '30', folders: [{ folderId: F1, label: ' 견적  템플릿 ' }, { folderId: F1 }] }, { role: '영업' }),
    { mode: 'draft', agents: ['local:claude-code', 'local:codex', 'onto'], waitMinutes: 30, folders: [{ folderId: F1, label: '견적 템플릿' }] })
  assert.deepEqual(LN.cleanLane({}, { role: '영업' }), { mode: null, agents: [], waitMinutes: null, folders: [] })
  assert.throws(() => LN.cleanLane({ mode: 'auto' }), { status: 400 })
  assert.throws(() => LN.cleanLane({ agents: ['claude'] }), { status: 400, message: /모르는 에이전트/ })
  // deepagents · cliagents: second place and after only
  assert.throws(() => LN.cleanLane({ agents: ['deepagents', 'onto'] }), { status: 400, message: /1순위/ })
  assert.throws(() => LN.cleanLane({ agents: ['cliagents'] }), { status: 400 })
  assert.deepEqual(LN.cleanLane({ agents: ['onto', 'deepagents', 'cliagents'] }).agents, ['onto', 'deepagents', 'cliagents'])
  assert.throws(() => LN.cleanLane({ waitMinutes: 0 }), { status: 400 })
  assert.throws(() => LN.cleanLane({ waitMinutes: 'x' }), { status: 400 })
  assert.equal(LN.cleanLane({ waitMinutes: 10 ** 9 }).waitMinutes, LN.MAX_WAIT)
  assert.throws(() => LN.cleanLane({ folders: [{ folderId: 'not-a-uuid' }] }), { status: 400 })
  assert.throws(() => LN.cleanLane({ folders: Array.from({ length: 11 }, (_, i) => ({ folderId: `${String(i).padStart(8, '0')}-1111-4111-8111-111111111111` })) }), { status: 400 })
  assert.throws(() => LN.cleanLane({ agents: ['local:claude-code', 'local:codex', 'local:openhands', 'onto', 'deepagents', 'cliagents', 'x'] }), { status: 400 })
  // the process as a whole ('*'): folders only
  assert.deepEqual(LN.cleanLane({ mode: 'complete', agents: ['onto'], waitMinutes: 5, folders: [{ folderId: F2, label: '회사 규정' }] }, { role: '*' }),
    { mode: null, agents: [], waitMinutes: null, folders: [{ folderId: F2, label: '회사 규정' }] })
})

test('이력 표: (프로세스, 역할)마다 가장 늦은 줄 · 비운 줄 · 회사 기본으로 내려가기', () => {
  // newest first, as the table is read
  const rows = [
    row('p1', '영업', { mode: 'complete', agents: ['onto'] }, '2026-11-29T10:00:00Z'),
    row('p1', '영업', { mode: 'draft', agents: ['local:codex'] }, '2026-11-29T09:00:00Z'),
    row('p1', '재무', { cleared: true }, '2026-11-29T10:00:00Z'),
    row('p1', '재무', { mode: 'complete', agents: ['onto'] }, '2026-11-29T08:00:00Z'),
    row('*', '재무', { mode: 'draft', agents: ['onto'], folders: [{ folderId: F3, label: '재무 양식' }] }),
    row('*', '대표', { mode: 'person' }),
    row('p1', '*', { folders: [{ folderId: F2, label: '회사 규정' }] }),
  ]
  const latest = LN.latestOf(rows)
  assert.deepEqual(LN.settingOf(latest, 'p1', '영업'), { mode: 'complete', agents: ['onto'], waitMinutes: null, folders: [], from: 'process' })
  // the process's own row cleared → the company's default for that role
  assert.deepEqual(LN.settingOf(latest, 'p1', '재무'), { mode: 'draft', agents: ['onto'], waitMinutes: null, folders: [{ folderId: F3, label: '재무 양식' }], from: 'company' })
  assert.equal(LN.settingOf(latest, 'p1', '대표').from, 'company')
  assert.equal(LN.settingOf(latest, 'p1', '고객'), null)
  // another process: only the company's
  assert.equal(LN.settingOf(latest, 'p2', '영업'), null)
  assert.equal(LN.settingOf(latest, 'p2', '재무').from, 'company')
  // the screen's list: the map's roles in order, then a role of this process the map no longer has
  const v = LN.lanesView(LN.latestOf([...rows, row('p1', '옛 역할', { mode: 'person' })]), 'p1', ['영업', '재무', '대표', '고객', '영업'])
  assert.deepEqual(v.lanes.map((l) => [l.role, l.mode, l.from, !!l.extra]), [['영업', 'complete', 'process', false], ['재무', 'draft', 'company', false], ['대표', 'person', 'company', false], ['고객', null, null, false], ['옛 역할', 'person', 'process', true]])
  assert.deepEqual(v.processFolders, [{ folderId: F2, label: '회사 규정' }])
  // the case's frozen lanes: only roles with a setting, with the process's folders
  const fz = LN.frozenOf(latest, 'p1', ['영업', '재무', '고객'], new Date('2026-11-29T11:00:00Z'))
  assert.equal(fz.at, '2026-11-29T11:00:00.000Z')
  assert.deepEqual(Object.keys(fz.roles).sort(), ['대표', '영업', '재무'])
  assert.deepEqual(LN.foldersOf(fz), [{ folderId: F2, label: '회사 규정' }, { folderId: F3, label: '재무 양식' }])
  assert.deepEqual(LN.foldersOf(fz, ['영업']), [{ folderId: F2, label: '회사 규정' }])
})

test('읽는 순서: 일 정의가 직접 정한 것 → 레인 → 없음, 고정한 레인이 없는 건은 레인 없이', () => {
  const frozen = { roles: { 영업: { mode: 'draft', agents: ['local:claude-code', 'local:codex', 'onto'], waitMinutes: 20, folders: [{ folderId: F1, label: '견적 템플릿' }], from: 'process' } } }
  // the lane
  assert.deepEqual(LN.laneFor(frozen, '영업', { runner: 'person', local: null }),
    { mode: 'draft', agents: ['local:claude-code', 'local:codex', 'onto'], waitMinutes: 20, folders: [{ folderId: F1, label: '견적 템플릿' }], from: 'process' })
  // the task's own local CLI (「이 일만」) wins over the lane — the lane's folders still come along
  const own = { runner: 'draft', local: normalize({ agent: 'local:codex', offline: 'wait', waitMinutes: 60 }) }
  assert.deepEqual(LN.laneFor(frozen, '영업', own), { mode: 'draft', agents: ['local:codex', 'onto'], waitMinutes: 60, folders: [{ folderId: F1, label: '견적 템플릿' }], from: 'task' })
  // lane: own with the business agent
  assert.deepEqual(LN.laneFor(frozen, '영업', { runner: 'agent', lane: 'own' }), { mode: 'complete', agents: ['onto'], waitMinutes: null, folders: [{ folderId: F1, label: '견적 템플릿' }], from: 'task' })
  // a role with no lane, and a case started before lanes were kept
  assert.deepEqual(LN.laneFor(frozen, '재무', { runner: 'agent' }), { mode: 'complete', agents: [], waitMinutes: null, folders: [], from: null })
  assert.deepEqual(LN.laneFor(null, '영업', { runner: 'person' }), { mode: 'person', agents: [], waitMinutes: null, folders: [], from: null })
  // a lane saved without a mode keeps it null (the definition says who — stepPlan, review C1)
  assert.equal(LN.laneFor({ roles: { 영업: { mode: null, agents: [], folders: [], from: 'company' } } }, '영업', { runner: 'draft' }).mode, null)
  assert.equal(LN.laneFor({ roles: { 영업: { mode: 'auto', agents: [], folders: [], from: 'company' } } }, '영업', { runner: 'draft' }).mode, null, '모르는 모드는 없는 것')
})

// 검토 C1(리뷰어의 시험): 모드를 정하지 않은 레인(폴더만, 에이전트만)이 자동(채택) 프로세스의 사람 단계를 사람 단계로 만들어 AI 초안이 꺼졌다 —
// laneFor 가 빈 모드를 일 정의의 runner 로 채워 stepPlan 이 「지금처럼」(채택하면 사람 단계도 초안 먼저)으로 가지 못했다.
test('모드 없는 레인: 자동 프로세스의 사람 단계는 초안 먼저 그대로 — 레인 없음과 같다', () => {
  const person = { runner: 'person', local: null }
  const kind = (frozen, def = person, adopted = true) => LN.stepPlan(def, LN.laneFor(frozen, '영업', def), { adopted }).kind
  // no lane → draft (as before)
  assert.equal(kind(null), 'draft')
  assert.equal(kind({ roles: {} }), 'draft')
  // folders only → draft on an adopted process, person on a suggested one
  const folders = { roles: { 영업: { mode: null, agents: [], waitMinutes: null, folders: [{ folderId: F1, label: '견적 템플릿' }], from: 'process' } } }
  assert.equal(kind(folders), 'draft')
  assert.equal(kind(folders, person, false), 'person')
  // agents only → draft on an adopted process, and its first local CLI drafts it
  const agents = { roles: { 영업: { mode: null, agents: ['local:claude-code', 'onto'], waitMinutes: null, folders: [], from: 'company' } } }
  assert.deepEqual(LN.stepPlan(person, LN.laneFor(agents, '영업', person), { adopted: true }), { kind: 'draft',
    local: { agent: 'claude-code', offline: 'server', serverAgent: 'onto', waitMinutes: null, agents: ['local:claude-code', 'onto'] } })
  // the definition's own runner still decides on a lane without a mode: an agent's step, a draft
  assert.equal(kind(folders, { runner: 'agent' }), 'agent')
  assert.equal(kind(folders, { runner: 'draft' }, false), 'draft')
  // a lane that says 사람 is a person's step even on an adopted process
  assert.equal(kind({ roles: { 영업: { mode: 'person', agents: [], folders: [], from: 'process' } } }), 'person')
  // what runs, as the screens read it (effectiveMode), and the lane as a whole (laneModes)
  assert.equal(LN.effectiveModeOf(person, LN.laneFor(folders, '영업', person), { adopted: true }), 'draft')
  const tasks = [{ key: '견적서 작성', role: '영업', def: person }, { key: '자료 조사', role: '영업', def: { runner: 'agent' } }, { key: '대표 승인', role: '대표', def: person }]
  const setting = folders.roles['영업']
  assert.deepEqual(LN.laneModes(setting, '영업', tasks, { adopted: true }), { effectiveMode: 'mixed', steps: [
    { task: '견적서 작성', effectiveMode: 'draft', from: 'process' }, { task: '자료 조사', effectiveMode: 'complete', from: 'process' }] })
  assert.deepEqual(LN.laneModes(setting, '영업', tasks.slice(0, 1), { adopted: true }).effectiveMode, 'draft')
  assert.deepEqual(LN.laneModes(null, '대표', tasks, { adopted: false }), { effectiveMode: 'person', steps: [{ task: '대표 승인', effectiveMode: 'person', from: null }] })
  // a step that decides for itself is its own, and the lane's mode is what the others share
  const own = [{ key: '견적서 작성', role: '영업', def: { runner: 'agent', lane: 'own' } }, { key: '고객 회신', role: '영업', def: person }]
  assert.deepEqual(LN.laneModes({ ...setting, mode: 'draft' }, '영업', own), { effectiveMode: 'draft', steps: [
    { task: '견적서 작성', effectiveMode: 'complete', from: 'task' }, { task: '고객 회신', effectiveMode: 'draft', from: 'process' }] })
  // no step of the lane: what a person's step of it would run as
  assert.equal(LN.laneModes(setting, '재무', tasks, { adopted: true }).effectiveMode, 'draft')
  assert.equal(LN.laneModes({ ...setting, mode: 'complete' }, '재무', []).effectiveMode, 'complete')
  // the lanes view: mode as saved (null), effectiveMode as run
  const latest = LN.latestOf([row('p1', '영업', { folders: [{ folderId: F1, label: '견적 템플릿' }] })])
  const v = LN.lanesView(latest, 'p1', ['영업', '대표'], { tasks, adopted: true })
  assert.deepEqual(v.lanes.map((l) => [l.role, l.mode, l.effectiveMode, l.from]), [['영업', null, 'mixed', 'process'], ['대표', null, 'draft', null]])
  assert.equal(v.adopted, true)
})

// (검토 N5) 단계가 스스로 고른 「사람」은 채택(자동) 프로세스의 「AI 초안 먼저」보다 먼저: 프로세스가 그 단계에 말한 set_runner person(새 프로세스
// 행이 모든 단계에 준 runner 와 달리 runnerSaid), 「이 일만」(lane: own)의 사람. 나머지는 그대로(정하지 않은 사람 단계는 초안 먼저)
test('단계가 스스로 고른 「사람」은 자동 프로세스에서도 사람 — set_runner person · 이 일만', async () => {
  const kind = (def, adopted = true) => LN.stepPlan(def, LN.laneFor(null, '영업', def), { adopted }).kind
  assert.equal(kind({ runner: 'person' }), 'draft', '정하지 않은 사람 단계: 초안 먼저(그대로)')
  assert.equal(kind({ runner: 'person', runnerOwn: true }), 'person', 'set_runner person')
  assert.equal(kind({ runner: 'person', lane: 'own', runnerOwn: true }), 'person', '이 일만 · 사람')
  assert.equal(kind({ runner: 'draft', runnerOwn: true }), 'draft')
  assert.equal(kind({ runner: 'agent', runnerOwn: true }), 'agent')
  assert.equal(kind({ runner: 'person', runnerOwn: true }, false), 'person')
  // a lane without a mode: as the step says — its own 「사람」 too
  const folders = { roles: { 영업: { mode: null, agents: [], folders: [{ folderId: F1, label: 't' }], from: 'process' } } }
  assert.equal(LN.stepPlan({ runner: 'person', runnerOwn: true }, LN.laneFor(folders, '영업', { runner: 'person', runnerOwn: true }), { adopted: true }).kind, 'person')
  // a lane with a mode still decides (the panel sends to the lane)
  const draftLane = { roles: { 영업: { mode: 'draft', agents: ['onto'], folders: [], from: 'process' } } }
  assert.equal(LN.stepPlan({ runner: 'person', runnerOwn: true }, LN.laneFor(draftLane, '영업', { runner: 'person', runnerOwn: true }), { adopted: true }).kind, 'draft')
  assert.equal(LN.effectiveModeOf({ runner: 'person', runnerOwn: true }, null, { adopted: true }), 'person', '단계 패널이 읽는 것(effectiveMode)')
  // the simulation's own fallback (simulate.js — when track A's stepPlan is not there) says the same
  const { planFallback } = await import('../lib/ontology/simulate.js')
  assert.equal(planFallback({ runner: 'person', runnerOwn: true }, null, { adopted: true }).kind, 'person')
  assert.equal(planFallback({ runner: 'person' }, null, { adopted: true }).kind, 'draft')
  // refine.js: a set_runner over the runner a 새 프로세스 row gave the step is still said (runnerSaid) — said twice, refused
  const { applyCorrections } = await import('../lib/ontology/refine.js')
  const np = { id: 'n1', op: 'new_process', args: { name: '견적', start: '견적서 작성', steps: [{ name: '견적서 작성', role: '영업', runner: 'person' }, { name: '고객 회신', role: '영업', runner: 'person' }], ways: [{ from: '견적서 작성', to: '고객 회신' }] } }
  const r = applyCorrections({ tasks: [], edges: [] }, [np, { id: 's1', op: 'set_runner', args: { task: '견적서 작성', runner: 'person' } }])
  assert.deepEqual(r.skipped, [], '새 프로세스가 준 「사람」 위에 말한 「사람」도 적용')
  assert.deepEqual(r.tasks.map((t) => [t.key, t.runner, !!t.runnerSaid]), [['견적서 작성', 'person', true], ['고객 회신', 'person', false]])
  const twice = applyCorrections({ tasks: [], edges: [] }, [np, { id: 's1', op: 'set_runner', args: { task: '견적서 작성', runner: 'person' } }, { id: 's2', op: 'set_runner', args: { task: '견적서 작성', runner: 'person' } }])
  assert.deepEqual(twice.skipped.map((x) => x.id), ['s2'], '두 번 말하면 「이미 사람이 해요」')
  // taskdef.js: the process's say (runnerSaid on the step) or lane: own → runnerOwn
  const TD = await import('../lib/ontology/taskdef.js')
  assert.equal((await TD.taskDefinition('견적서 작성', { runner: 'person', runnerSaid: true })).runnerOwn, true)
  assert.equal((await TD.taskDefinition('견적서 작성', { runner: 'person' })).runnerOwn, false, '새 프로세스 행의 runner 만으로는 아님')
  assert.equal((await TD.taskDefinition('견적서 작성', { definition_md: '---\nname: 견적서 작성\nkind: task\nlane: own\n---\n' })).runnerOwn, true)
})

test('단계의 꼴: 레인의 모드와 우선순위의 첫 로컬 CLI', () => {
  const lane = (x) => ({ mode: 'draft', agents: [], waitMinutes: null, folders: [], from: 'process', ...x })
  // AI 초안 먼저 · Claude Code → Codex → 업무 에이전트: a draft that starts on the desktop, the whole list along
  assert.deepEqual(LN.stepPlan({ runner: 'person' }, lane({ agents: ['local:claude-code', 'local:codex', 'onto'] })),
    { kind: 'draft', local: { agent: 'claude-code', offline: 'server', serverAgent: 'onto', waitMinutes: null, agents: ['local:claude-code', 'local:codex', 'onto'] } })
  // AI 끝까지 with a wait, deepagents as the server fallback
  assert.deepEqual(LN.stepPlan({ runner: 'person' }, lane({ mode: 'complete', agents: ['local:codex', 'deepagents'], waitMinutes: 45 })),
    { kind: 'agent', local: { agent: 'codex', offline: 'wait', serverAgent: 'deepagents', waitMinutes: 45, agents: ['local:codex', 'deepagents'] } })
  // the business agent first: no local CLI
  assert.deepEqual(LN.stepPlan({ runner: 'person' }, lane({ mode: 'complete', agents: ['onto', 'local:codex'] })), { kind: 'agent', local: null })
  // 사람: even when the definition says an agent, and even when the process is adopted (no draft)
  assert.deepEqual(LN.stepPlan({ runner: 'agent' }, lane({ mode: 'person', agents: ['onto'] }), { adopted: true }), { kind: 'person', local: null })
  // no mode on the lane: the definition (and the adopted process's drafts) decide the kind, the lane's list the agent
  assert.deepEqual(LN.stepPlan({ runner: 'person' }, lane({ mode: null, agents: ['local:claude-code'] }), { adopted: true }).kind, 'draft')
  assert.deepEqual(LN.stepPlan({ runner: 'person' }, lane({ mode: null, agents: ['local:claude-code'] })), { kind: 'person', local: null })
  // the task's own say, or no lane: as before
  const local = normalize({ agent: 'local:codex' })
  assert.deepEqual(LN.stepPlan({ runner: 'draft', local }, { from: 'task', mode: 'draft', agents: ['local:codex', 'onto'] }), { kind: 'draft', local })
  assert.deepEqual(LN.stepPlan({ runner: 'person', local: null }, null, { adopted: true }), { kind: 'draft', local: null })
  assert.deepEqual(LN.stepPlan({ runner: 'person' }, { from: null, mode: 'person', agents: [] }), { kind: 'person', local: null })
  assert.deepEqual(LN.stepPlan({ runner: 'agent' }, null), { kind: 'agent', local: null })
})

test('레인 이름 · 모드 글', () => {
  assert.equal(LN.laneRoleOf({ role: ' 영업  담당 ' }), '영업 담당')
  assert.equal(LN.laneRoleOf({}), '담당자')
  assert.equal(LN.runnerMode('agent'), 'complete')
  assert.equal(LN.runnerMode('draft'), 'draft')
  assert.equal(LN.runnerMode(undefined), 'person')
  assert.equal(LN.laneText({ mode: 'draft', agents: ['local:claude-code', 'onto'], waitMinutes: 10, folders: [{ folderId: F1 }] }), 'AI 초안 먼저 · local:claude-code → onto · 못 쓰면 10분 기다림 · 템플릿 폴더 1')
  assert.equal(LN.laneText(null), '설정 없음')
})

test('회사 기본(프로세스 *): 회사 줄이 있는 역할 + 물은 역할, 프로세스 줄 · 프로세스 전체 폴더는 섞이지 않음', () => {
  const latest = LN.latestOf([
    row('*', '영업', { mode: 'draft', agents: ['local:codex', 'onto'] }),
    row('*', '재무', { cleared: true }),
    row('said:a', '대표', { mode: 'person' }),
    row('said:a', '*', { folders: [{ folderId: F1, label: '회사 규정' }] }),
  ])
  assert.deepEqual(LN.companyLanes(latest), { lanes: [{ role: '영업', mode: 'draft', effectiveMode: 'draft', steps: [], agents: ['local:codex', 'onto'], waitMinutes: null, folders: [], from: 'company' }], processFolders: [] })
  assert.deepEqual(LN.companyLanes(latest, ['대표', '영업', '*']).lanes.map((l) => [l.role, l.from]), [['영업', 'company'], ['대표', null]])
})

// (2026-11-29 실제 엔진 점검 scripts/check-formal-graph.mjs: ontological-outside 는 순서 없는 MATCH 를 저장 순서로 답하고, 그 순서는 일을 쓸
// 때마다 바뀐다 — 지도의 역할 순서 · 건에 고정한 레인이 그 순서를 따르면 안 된다)
test('그래프가 일을 내놓는 순서와 상관없이: 레인 목록은 흐름 순서, 건에 고정한 레인은 같은 꼴', () => {
  // the tasks as the engine gave them after a few writes (재무 검토 · 요청 접수 written last), the flow the corrections draw
  const t = (key, role) => [key, { key, role, n: 0 }]
  const view = {
    proc: { key: 'said:q', entries: ['요청 접수'] },
    tasks: new Map([t('대표 승인', '대표'), t('고객 회신', '영업'), t('재무 검토', '재무'), t('견적서 작성', '영업'), t('자료 조사', 'AI 리서처'), t('요청 접수', '영업')]),
    edges: [['요청 접수', '자료 조사'], ['자료 조사', '견적서 작성'], ['견적서 작성', '재무 검토'], ['견적서 작성', '대표 승인'], ['재무 검토', '대표 승인'], ['대표 승인', '고객 회신'], ['고객 회신', END]]
      .map(([from, to]) => ({ from, to, n: 0, p: 1 })),
  }
  assert.deepEqual(LN.rolesInFlow(view, flowOrder), ['영업', 'AI 리서처', '재무', '대표'])
  // the same tasks in another storage order: the same lanes
  const shuffled = { ...view, tasks: new Map([...view.tasks].reverse()) }
  assert.deepEqual(LN.rolesInFlow(shuffled, flowOrder), ['영업', 'AI 리서처', '재무', '대표'])
  assert.deepEqual(LN.rolesInFlow({ proc: {}, tasks: new Map(), edges: [] }, flowOrder), [])
  // a case's frozen lanes (and the snapshot key that hashes them — run.js) do not depend on the order the roles came in
  const latest = LN.latestOf([row('p1', '영업', { mode: 'draft', agents: ['onto'] }), row('*', '재무', { mode: 'complete', agents: ['onto'] }), row('p1', '대표', { mode: 'person' })])
  const at = new Date('2026-11-29T11:00:00Z')
  const a = LN.frozenOf(latest, 'p1', ['재무', '대표', '영업'], at), b = LN.frozenOf(latest, 'p1', ['영업', '재무', '대표'], at)
  assert.equal(JSON.stringify(a), JSON.stringify(b))
  assert.deepEqual(Object.keys(a.roles), ['대표', '영업', '재무'])
})

// 레인 입력(검토): 「기다리기」를 고르고 분을 비우면 조용히 「다음 순위로 바로」로 저장되던 것 → 400. 「사람」으로 바꾸면 에이전트 목록 · 기다림은
// 서버에서 버린다(나중에 모드를 바꿨을 때 묵은 목록이 살아나지 않게). 폴더 이름이 점과 빈칸뿐이면 400(검토 S1 — 그 이름은 작업 폴더 자체).
test('레인 입력: 기다리기 분 · 사람 모드 · 점뿐인 폴더 이름 · 영어 문구', async () => {
  // wait chosen, no minutes: refused; minutes given: kept; wait false: minutes dropped; no wait field: the minutes alone say it (as before)
  assert.throws(() => LN.cleanLane({ mode: 'draft', agents: ['local:codex'], wait: true, waitMinutes: '' }), { status: 400, message: /몇 분/ })
  assert.throws(() => LN.cleanLane({ mode: 'draft', agents: ['local:codex'], wait: true, waitMinutes: null }), { status: 400 })
  assert.throws(() => LN.cleanLane({ mode: 'draft', agents: ['local:codex'], wait: true, waitMinutes: 0 }), { status: 400 })
  assert.equal(LN.cleanLane({ mode: 'draft', agents: ['local:codex'], wait: true, waitMinutes: '45' }).waitMinutes, 45)
  assert.equal(LN.cleanLane({ mode: 'draft', agents: ['local:codex'], wait: false, waitMinutes: '45' }).waitMinutes, null)
  assert.equal(LN.cleanLane({ mode: 'draft', agents: ['local:codex'], waitMinutes: '45' }).waitMinutes, 45)
  assert.equal(LN.cleanLane({ mode: 'draft', agents: ['local:codex'], waitMinutes: '' }).waitMinutes, null)
  // 사람: no agents, no wait kept (folders stay — the case's work folder still gets them)
  assert.deepEqual(LN.cleanLane({ mode: 'person', agents: ['local:claude-code', 'onto'], waitMinutes: 30, folders: [{ folderId: F1, label: '견적 템플릿' }] }),
    { mode: 'person', agents: [], waitMinutes: null, folders: [{ folderId: F1, label: '견적 템플릿' }] })
  // a person's lane with deepagents first is not refused for a list it does not keep… but a bad name still is
  assert.throws(() => LN.cleanLane({ mode: 'person', agents: ['local:x'] }), { status: 400 })
  // template folder names of dots and spaces only
  for (const label of ['. ..', '..', '.', ' .', '...', '. . .']) assert.throws(() => LN.cleanLane({ folders: [{ folderId: F1, label }] }), { status: 400, message: /점/ }, JSON.stringify(label))
  assert.deepEqual(LN.cleanLane({ folders: [{ folderId: F1, label: '  ' }] }).folders, [{ folderId: F1, label: '' }], '빈 이름은 폴더 이름으로(checkFolders)')
  assert.deepEqual(LN.cleanLane({ folders: [{ folderId: F1, label: '.claude' }] }).folders, [{ folderId: F1, label: '.claude' }], '앞 점은 이름에서 지워질 뿐(.pgl-templates/claude/)')
  // the screens' texts in English mode (lib/lang.js)
  const { withLang } = await import('../lib/lang.js')
  await withLang('en', async () => {
    assert.throws(() => LN.cleanLane({ mode: 'auto' }), { status: 400, message: /^mode is one of/ })
    assert.throws(() => LN.cleanLane({ agents: ['claude'] }), { message: /^Unknown agent/ })
    assert.throws(() => LN.cleanLane({ agents: ['deepagents'] }), { message: /cannot come first/ })
    assert.throws(() => LN.cleanLane({ wait: true }), { message: /how many minutes/ })
    assert.throws(() => LN.cleanLane({ folders: [{ folderId: F1, label: '..' }] }), { message: /dots and spaces/ })
  })
})
