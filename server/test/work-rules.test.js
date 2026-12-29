// 지금 단계 업무 화면의 규칙 — 데이터베이스 없이(change process-board-first-workitem-view, server/lib/boards/workRules.js · rules.js hubOrder ·
// processes.js describe, design.md). 무엇이 어느 단계에 왜 있는지는 엔진의 칸과 정의의 화살표로만 읽는다(사람 · 에이전트가 쓴 글의 뜻은 읽지 않는다).
//   WR-U-01 여는 단계: 고른 열(병렬이면 여럿 가운데) · 없으면 내 차례 단계 · 없으면 첫 단계 · 끝난 건은 없음 / 같은 단계의 가장 최근 할 일
//   WR-U-02 다음 단계: 정의의 화살표 · 갈림길이면 그 뒤까지
//   WR-U-03 까닭: 녹화의 멈춘 건(끝났는데 다음이 안 열림) · 제출 직후 · 함께 진행 중 · 할 일 없음 · 에이전트 멈춤 · 하는 중 · 기다림 · 다른 사람 · 끝남
//   WR-U-04 할 수 있는 일: 다시 진행(관리자 · 참여자) · 알리기(관리자가 아닌 사람) · 다시 시도(멈춘 에이전트)
//   WR-U-05 에이전트 초안: 양식의 칸만 · 체크포인트 판단 · 없으면 null
//   WR-U-06 앞 단계 산출물 탭: 낸 단계마다 하나(다시 돈 단계는 마지막 것) · 최근 것부터 · 양식의 칸 이름 · 순서 · 파일 · 결과 문서 · 메타 값 빼기 · 취소 · 이 단계 빼기
//   WR-U-07 피드백: 엔진의 에이전트가 쓰는 단계인지 · 보낸 줄(Classic 꼴) · 버림은 관리자나 지금 단계를 맡은 사람(끝난 건 · 지도 건은 아님)
//   WR-U-08 대화로 고친 값: 양식의 칸만 · 고르기는 보기만 · 숫자 · 파일 · 읽기 전용은 그대로
//   WR-U-09 보드 목록 순서(최근 움직임 · 진행 중 많은 순 · 정의 순서 · 건이 없으면 맨 뒤) · 설명(Classic 변환기의 「process.description」은 설명이 아님)
//   cd server && node --test test/work-rules.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import * as W from '../lib/boards/workRules.js'
import { hubOrder } from '../lib/boards/rules.js'
import { describe, DESCRIPTION_PLACEHOLDER } from '../lib/processes.js'

const H = 3600e3
const NOW = Date.parse('2026-12-25T09:00:00Z')

test('WR-U-01 여는 단계 · 가장 최근 할 일', () => {
  const where = { stages: ['a_demo', 'a_sec'], primary: 'a_demo', closed: false }
  assert.equal(W.pickStep(where, { asked: 'a_sec' }), 'a_sec')
  assert.equal(W.pickStep(where, { asked: 'a_none', mineAt: new Set(['a_sec']) }), 'a_sec', '없는 열이면 내 차례 단계')
  assert.equal(W.pickStep(where, {}), 'a_demo')
  assert.equal(W.pickStep({ stages: [], primary: null, closed: true }, { asked: 'a_demo' }), null)
  const todos = [{ id: 1, activity_id: 'a', start_date: '2026-12-01' }, { id: 2, activity_id: 'a', start_date: '2026-12-03' }, { id: 3, activity_id: 'b', start_date: '2026-12-05' }]
  assert.equal(W.newestTodo(todos, 'a').id, 2)
  assert.equal(W.newestTodo(todos, 'c'), null)
})

test('WR-U-02 다음 단계 — 화살표 · 갈림길 뒤까지', () => {
  const def = { steps: [{ id: 'a', name: '비용 분석', kind: 'agent' }, { id: 'gw', name: '비용 초과 여부 확인', kind: 'gateway' }, { id: 'b', name: '담당자 확인', kind: 'human' }, { id: 'end', name: '끝', kind: 'end' }],
    flows: [{ source: 'a', target: 'gw' }, { source: 'gw', target: 'b' }, { source: 'gw', target: 'end' }] }
  assert.deepEqual(W.nextOf(def, 'a'), [{ id: 'gw', name: '비용 초과 여부 확인', kind: 'gateway', then: [{ id: 'b', name: '담당자 확인', kind: 'human' }, { id: 'end', name: '끝', kind: 'end' }] }])
  assert.deepEqual(W.nextOf(def, 'b'), [])
})

test('WR-U-03 까닭', () => {
  const inst = { status: 'RUNNING', current_activity_ids: ['a_analyze'] }
  const step = { id: 'a_analyze', kind: 'agent' }
  const done = { id: 't1', activity_id: 'a_analyze', status: 'DONE', end_date: new Date(NOW - 367 * 24 * H).toISOString(), agent_orch: 'deepagents', agent_mode: 'COMPLETE' }
  // 녹화의 건: 「비용 분석」은 끝났는데 다음(갈림길 뒤)이 열리지 않음 — 다른 열린 할 일도 없음
  assert.deepEqual(W.explain({ inst, step, todo: done, others: [done], now: NOW }), { code: 'not_advanced', at: NOW - 367 * 24 * H })
  // 막 제출 — 엔진이 받는 중 · 오래 지나면 멈춘 것
  const sub = { ...done, status: 'SUBMITTED', end_date: new Date(NOW - 60e3).toISOString() }
  assert.equal(W.explain({ inst, step, todo: sub, others: [sub], now: NOW }).code, 'submitted')
  assert.equal(W.explain({ inst, step, todo: { ...sub, end_date: new Date(NOW - 11 * 60e3).toISOString() }, others: [], now: NOW }).code, 'not_advanced')
  // 누가 취소한 단계 — 못 넘어간 것은 같지만 cancelled 로 표시(「다시 진행」 없음)
  assert.deepEqual(W.explain({ inst, step, todo: { ...done, status: 'CANCELLED' }, others: [], now: NOW }), { code: 'not_advanced', at: NOW - 367 * 24 * H, cancelled: true })
  // 함께 진행 중인 다른 단계가 열려 있으면 기다림
  const other = { id: 't2', activity_id: 'a_sec', status: 'IN_PROGRESS' }
  assert.deepEqual(W.explain({ inst, step, todo: done, others: [done, other], now: NOW }).on, ['a_sec'])
  // 할 일 없음 · 아직 안 옴
  assert.equal(W.explain({ inst, step, todo: null }).code, 'no_todo')
  assert.equal(W.explain({ inst, step: { id: 'a_review' }, todo: null }).code, 'not_reached')
  // 에이전트 단계: 멈춤 · 하는 중 · 기다림
  const open = { id: 't3', activity_id: 'a_analyze', status: 'IN_PROGRESS', agent_orch: 'deepagents', agent_mode: 'COMPLETE', start_date: '2026-12-25T08:00:00Z' }
  assert.equal(W.explain({ inst, step, todo: { ...open, draft_status: 'FAILED' } }).code, 'agent_failed')
  assert.equal(W.explain({ inst, step, todo: open, running: true }).code, 'agent_running')
  assert.equal(W.explain({ inst, step, todo: open }).code, 'agent_queued')
  // 사람 단계(초안 단계 포함 — 에이전트는 초안만 쓴다): 내 차례 · 다른 사람
  const human = { id: 't4', activity_id: 'a_review', status: 'IN_PROGRESS', agent_mode: 'DRAFT', agent_orch: 'deepagents' }
  assert.equal(W.explain({ inst, step: { id: 'a_review' }, todo: human, mine: true }).code, 'mine')
  assert.equal(W.explain({ inst, step: { id: 'a_review' }, todo: human }).code, 'others')
  assert.equal(W.explain({ inst, step: { id: 'a_review' }, todo: human, held: true }).code, 'held')
  assert.equal(W.explain({ inst: { status: 'COMPLETED' }, step, todo: done }).code, 'closed')
})

test('WR-U-04 할 수 있는 일', () => {
  assert.deepEqual(W.actionsFor('not_advanced', { admin: true }), ['resend'])
  assert.deepEqual(W.actionsFor('not_advanced', { involved: true }), ['resend', 'notify'])
  assert.deepEqual(W.actionsFor('not_advanced', {}), ['notify'])
  // 취소된 단계는 다음으로 못 넘어갔어도 그 값을 다시 넘기지 않음(검증 B4-2)
  assert.deepEqual(W.actionsFor('not_advanced', { admin: true, cancelled: true }), [])
  assert.deepEqual(W.actionsFor('not_advanced', { involved: true, cancelled: true }), ['notify'])
  assert.deepEqual(W.actionsFor('agent_failed', {}), ['retry', 'notify'])
  assert.deepEqual(W.actionsFor('agent_queued', { admin: true }), [])
  assert.deepEqual(W.actionsFor('others', {}), [])
  assert.deepEqual(W.actionsFor('mine', { admin: true }), [])
})

test('WR-U-05 에이전트 초안', () => {
  const form = { id: 'f_review', fields: [{ key: 'review' }, { key: 'action' }] }
  const todo = { draft: { f_review: { review: '의견', action: '', extra: 'x', checkpointCheck: { met: ['원인'], unmet: [] } } } }
  assert.deepEqual(W.draftOf(todo, form), { values: { review: '의견' }, check: { checkpointCheck: { met: ['원인'], unmet: [] } } })
  assert.deepEqual(W.draftOf({ draft: { review: '평평한 초안' } }, form).values, { review: '평평한 초안' })
  assert.equal(W.draftOf({ draft: null }, form), null)
  assert.equal(W.draftOf({ draft: { f_review: { action: '' } } }, form), null)
})

test('WR-U-06 앞 단계 산출물 탭', () => {
  const forms = {
    a_request: { id: 'f_req', fields: [{ key: 'account', text: '점검 대상 계정' }, { key: 'limit', text: '기준 금액(만 원)' }] },
    a_analyze: { id: 'f_an', fields: [{ key: 'analysis', text: '비용 분석 보고서' }, { key: 'over', text: '기준 초과' }] },
    a_files: { id: 'f_files', fields: [{ key: 'sheet', text: '청구 내역' }] },
  }
  const todos = [
    { id: 'r', activity_id: 'a_request', activity_name: '점검 요청', status: 'DONE', end_date: '2026-12-20T01:00:00Z', username: '요청자', output: { f_req: { limit: 500, account: '운영 계정', checkpointsChecked: ['x'] } } },
    { id: 'a1', activity_id: 'a_analyze', activity_name: '비용 분석', status: 'DONE', end_date: '2026-12-21T01:00:00Z', agent_orch: 'deepagents', agent_mode: 'COMPLETE', output: { f_an: { analysis: '처음 분석', over: '아니요' } } },
    // a loop back (「다시 분석」): the step's newest work item only
    { id: 'a2', activity_id: 'a_analyze', activity_name: '비용 분석', status: 'DONE', end_date: '2026-12-22T01:00:00Z', agent_orch: 'deepagents', agent_mode: 'COMPLETE', output: { f_an: { analysis: '다시 한 분석', over: '예', note: '덧붙임' } } },
    { id: 'f', activity_id: 'a_files', activity_name: '청구서 받기', status: 'SUBMITTED', end_date: '2026-12-23T01:00:00Z', output: { f_files: { sheet: { name: '청구.xlsx', url: 'https://example.test/a.xlsx' } } }, output_url: 'https://docs.example.test/d/1/edit' },
    { id: 'c', activity_id: 'a_cancel', activity_name: '취소된 단계', status: 'CANCELLED', output: { x: 'y' } },
    { id: 'me', activity_id: 'a_review', activity_name: '담당자 확인', status: 'DONE', output: { r: 'mine' } },
    { id: 'o', activity_id: 'a_open', activity_name: '열린 단계', status: 'IN_PROGRESS', output: {} },
  ]
  const h = W.historyOf(todos, forms, { exclude: 'me' })
  assert.deepEqual(h.map((x) => [x.todoId, x.name]), [['f', '청구서 받기'], ['a2', '비용 분석'], ['r', '점검 요청']])
  assert.deepEqual(h[1].fields.map((f) => [f.label, f.text]), [['비용 분석 보고서', '다시 한 분석'], ['기준 초과', '예'], ['note', '덧붙임']], '양식의 칸 순서 · 이름, 양식에 없는 값은 뒤에')
  assert.equal(h[1].agent, true)
  assert.deepEqual(h[2].fields.map((f) => f.label), ['점검 대상 계정', '기준 금액(만 원)'], '체크 기록 같은 메타 값은 탭에 없음')
  assert.equal(h[2].by, '요청자')
  assert.deepEqual(h[0].fields.map((f) => [f.kind, f.file?.name]), [['file', '청구.xlsx'], ['file', '결과 문서']])
  // 긴 글은 잘라 보여 줌
  const long = W.historyOf([{ id: 'l', activity_id: 'a_analyze', status: 'DONE', output: { f_an: { analysis: 'ㄱ'.repeat(7000) } } }], forms)[0].fields[0]
  assert.equal(long.text.length, 6000)
  assert.equal(long.cut, true)
  // 결정만 묻는 양식을 화면으로 낸 단계 — 낸 항목은 「결과」에 이름으로, 거부한 까닭과 문서는 따로(정의가 적은 이름으로). 고른 보기는 그 말로
  const pair = { id: 'f_p', fields: [{ key: 'decision', text: '결정', type: 'radio', items: [{ go: '보내기' }] }, { key: 'decision_reason', text: '거부하는 까닭' }] }
  const sent = { decision: 'go', amount: 12, result: '결정: 보내기\n금액: 12', doc: { name: '답변.docx', url: 'https://example.test/d.docx' }, a2ui: { event: 'way_1' } }
  const viaUi = (vals) => W.historyOf([{ id: 'p', activity_id: 'a_p', status: 'DONE', output: { f_p: vals } }], { a_p: pair }, { outputs: { a_p: [{ key: 'doc', name: '답변서' }] } })[0].fields.map((f) => [f.label, f.text || f.file.name])
  assert.deepEqual(viaUi(sent), [['결과', '결정: 보내기\n금액: 12'], ['답변서', '답변.docx']])
  assert.deepEqual(viaUi({ ...sent, decision_reason: '다루지 않는 부품' }).map((x) => x[0]), ['결과', '거부하는 까닭', '답변서'])
  assert.deepEqual(viaUi({ decision: 'go' }), [['결정', '보내기']])
  // 양식이 없는 단계 — 값의 이름으로
  assert.deepEqual(W.historyOf([{ id: 'n', activity_id: 'zz', activity_name: '무양식', status: 'DONE', output: { total_cost: 12 } }], {})[0].fields.map((f) => [f.label, f.text]), [['total cost', '12']])
})

test('WR-U-07 피드백 · 버림', () => {
  assert.equal(W.agentWrites({ agent_mode: 'DRAFT' }), true)
  assert.equal(W.agentWrites({ agent_mode: 'COMPLETE' }), true)
  assert.equal(W.agentWrites({ agent_mode: null }), false)
  assert.equal(W.agentWrites(null), false)
  assert.deepEqual(W.feedbackOf([{ time: '2026-12-25T00:00:00Z', content: '절감 방안을 넣어 주세요', user_id: 'u1' }, { content: ' ' }, '옛 글']),
    [{ at: Date.parse('2026-12-25T00:00:00Z'), text: '절감 방안을 넣어 주세요', by: 'u1' }, { at: null, text: '옛 글', by: null }])
  assert.deepEqual(W.feedbackOf('[{"content":"문자열로 저장된 것"}]').map((f) => f.text), ['문자열로 저장된 것'])
  assert.deepEqual(W.feedbackOf(null), [])
  assert.equal(W.canDiscard({ admin: true }), true)
  assert.equal(W.canDiscard({ mineOpen: true }), true)
  assert.equal(W.canDiscard({}), false, '지켜보기만 하는 사람')
  assert.equal(W.canDiscard({ admin: true, closed: true }), false)
  assert.equal(W.canDiscard({ admin: true, map: true }), false)
})

test('WR-U-08 대화로 고친 값', () => {
  const fields = [{ key: 'review', type: 'textarea' }, { key: 'action', type: 'radio', items: [{ 승인: '승인' }, { '다시 분석': '다시 분석' }] }, { key: 'amount', type: 'number' },
    { key: 'file', type: 'file' }, { key: 'locked', type: 'text', readonly: 'true' }, { key: 'tags', type: 'multiselect', items: [{ a: 'A' }, { b: 'B' }] }]
  const r = W.cleanRedraft(fields, { review: '전', action: '승인', amount: 1 }, { review: '후', action: '보류', amount: '42', file: 'x', locked: 'y', tags: ['a', 'z'], extra: 1 })
  assert.deepEqual(r.values, { review: '후', action: '승인', amount: 42, tags: ['a'] })
  assert.deepEqual(r.changed, ['review', 'amount', 'tags'])
  assert.deepEqual(W.cleanRedraft(fields, { review: '같음' }, { review: '같음' }).changed, [])
})

test('WR-U-09 보드 목록 순서 · 설명', () => {
  const order = hubOrder([{ id: 'a', open: 2, last: 10, order: 0 }, { id: 'b', open: 2, last: 50, order: 1 }, { id: 'c', open: 5, last: 1, order: 2 }, { id: 'd', open: 0, last: null, order: 3 }, { id: 'e', open: 0, last: null, order: 4 },
    { id: 'f', open: 0, last: 90, order: 5 }, { id: 'g', open: 3, last: 10, order: 6 }, { id: 'h', open: 2, last: 10, order: 7 }])
  assert.deepEqual(order.map((b) => b.id), ['f', 'b', 'g', 'a', 'h', 'c', 'd', 'e'])
  assert.equal(DESCRIPTION_PLACEHOLDER, 'process.description')
  assert.equal(describe('process.description', {}), '')
  assert.equal(describe('', { description: 'process.description', shortDescription: { text: '출장비를 정산한다' } }), '출장비를 정산한다')
  assert.equal(describe('', { shortDescription: '글로 된 요약' }), '글로 된 요약')
  assert.equal(describe('정의 열의 설명', { description: '정의 안의 설명' }), '정의 열의 설명')
  assert.equal(describe(null, { description: '  ' }), '')
})
