// 레인 설정(lib/ontology/lanes.js — 계약 lib/ontology/contracts.md, 녹화 rec-1815): 저장할 값 거르기, 이력 표의 「가장 늦은 줄이 지금 설정」,
// 읽는 순서(일 정의 → 프로세스 → 회사 → 없음), 건에 고정한 레인, 단계의 꼴(사람 · 초안 · 에이전트)과 로컬 CLI 설정. 모두 순수 — DB · 그래프 없음.
// Run: node --test test/ontology-lanes.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import * as LN from '../lib/ontology/lanes.js'
import { normalize } from '../lib/localAgents/agents.js'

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
  // a lane saved without a mode: the definition says who
  assert.equal(LN.laneFor({ roles: { 영업: { mode: null, agents: [], folders: [], from: 'company' } } }, '영업', { runner: 'draft' }).mode, 'draft')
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
  assert.deepEqual(LN.companyLanes(latest), { lanes: [{ role: '영업', mode: 'draft', agents: ['local:codex', 'onto'], waitMinutes: null, folders: [], from: 'company' }], processFolders: [] })
  assert.deepEqual(LN.companyLanes(latest, ['대표', '영업', '*']).lanes.map((l) => [l.role, l.from]), [['영업', 'company'], ['대표', null]])
})
