// 정식 프로세스 화면의 순수 도우미(src/components/ontology/formal.js — 녹화 rec-1815: 지도 · BPMN 탭, 레인 시트, 단계 패널의 체크포인트(완료 기준),
// 시뮬레이션, 채택 전 점검, 새 프로세스의 재료, Classic 옮기기 미리 보기).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  agentLabel, devicesOf, agentProblem, moveItem, addableAgents, whyKo, modeKo, fromKo, laneBadge, laneForElement, laneElementIds,
  taskForElement, elementForTask, cleanList, sameList, simMarkers, simTaskMarks, minutesKo, simSummary, adoptCheck, groupWarnings, toggleMaterial, materialRefs,
  classicPlanSummary, lossyText, mergeText, readOpen, writeOpen, checkInitial, uncheckedOf, withChecked, checkResultOf, overText, LIST_MAX, READ_MAX, noHandoff, allWarnings, materialRequest,
  MATERIALS_MAX, stepRunner, laneAgents, classicOutcome, classicNote, CLASSIC_TRIMMED_KO, simBody, ADOPT_SIM, laneOfTask,
} from '../../src/components/ontology/formal.js'

const catalog = {
  local: [{ id: 'local:claude-code', label: 'Claude Code', devices: 2 }, { id: 'local:codex', label: 'Codex', devices: 0 }, { id: 'local:openhands', label: 'OpenHands', devices: 0 }],
  server: [{ id: 'onto', label: '업무 에이전트' }, { id: 'deepagents', label: 'deepagents' }, { id: 'cliagents', label: 'Claude Code (서버)' }],
}

test('에이전트 이름 · 지금 돌릴 수 있는 컴퓨터 수 — 카탈로그가 있으면 그 이름, 서버 에이전트는 컴퓨터 수가 없다', () => {
  assert.equal(agentLabel('local:codex', catalog), 'Codex')
  assert.equal(agentLabel('onto'), '업무 에이전트')
  assert.equal(agentLabel('local:mystery'), 'mystery')
  assert.equal(devicesOf('local:claude-code', catalog), 2)
  assert.equal(devicesOf('local:codex', catalog), 0)
  assert.equal(devicesOf('onto', catalog), null)
})

test('우선순위: deepagents · cliagents 는 1순위로 못 두고(2순위는 됨), 같은 것 두 번도 막는다', () => {
  assert.match(agentProblem(['deepagents', 'onto']), /1순위로 못 둬요/)
  assert.match(agentProblem(['cliagents']), /Claude Code \(서버\)/)
  assert.equal(agentProblem(['local:claude-code', 'deepagents']), '')
  assert.match(agentProblem(['onto', 'onto']), /두 번/)
  assert.equal(agentProblem([]), '')
})

test('순서 바꾸기는 새 목록을 돌려주고, 범위 밖이면 그대로', () => {
  const a = ['local:claude-code', 'local:codex', 'onto']
  assert.deepEqual(moveItem(a, 2, 0), ['onto', 'local:claude-code', 'local:codex'])
  assert.deepEqual(moveItem(a, 0, 1), ['local:codex', 'local:claude-code', 'onto'])
  assert.deepEqual(moveItem(a, 0, 9), a)
  assert.deepEqual(a, ['local:claude-code', 'local:codex', 'onto'], '원래 목록은 그대로')
  assert.deepEqual(addableAgents(a, catalog), ['local:openhands', 'deepagents', 'cliagents'])
  assert.deepEqual(addableAgents([], null).slice(0, 3), ['local:claude-code', 'local:codex', 'local:openhands'])
})

test('화면 말: 건너뛴 까닭 · 누가 · 어디서 온 설정', () => {
  assert.match(whyKo('no_device'), /꺼져/)
  assert.equal(whyKo('something_new'), 'something_new')
  assert.equal(modeKo('draft'), 'AI 초안 먼저')
  assert.equal(modeKo(undefined), '일 정의대로', '레인에 정하지 않음(mode null)')
  assert.equal(modeKo('weird'), '사람')
  assert.equal(fromKo('company'), '회사 기본을 따름')
  assert.match(fromKo(null), /아직 정하지 않았어요/)
})

test('레인 배지: 사람 / 에이전트 순서 · 폴더 n, 맡을 사람이 없으면 경고', () => {
  const b = laneBadge({ role: '영업', people: ['정하윤'], agents: ['local:claude-code', 'local:codex', 'onto'], folders: 1, mode: 'draft' }, catalog)
  assert.equal(b.who, '정하윤')
  assert.equal(b.agents, 'Claude Code → Codex → 업무 에이전트')
  assert.equal(b.folders, 1)
  assert.equal(b.mode, 'AI 초안 먼저')
  assert.equal(b.warn, false)
  const none = laneBadge({ role: '대표', people: [], agents: [], folders: [{ folderId: 'f' }, { folderId: 'g' }] })
  assert.equal(none.warn, true)
  assert.equal(none.who, '맡을 사람 없음')
  assert.equal(none.folders, 2, '폴더 목록이면 그 수')
  assert.equal(laneBadge({ people: [{ name: '가' }, { name: '나' }, { name: '다' }, { name: '라' }] }).who, '가 · 나 +2')
  assert.equal(laneBadge({ people: ['가'], warn: true }).warn, true, '서버가 경고라 하면 경고')
  // 트랙 B 의 레인: 사람은 {id, name}, warn 은 까닭, kind person · agent · starter
  const sev = laneBadge({ role: '영업', kind: 'person', people: [{ id: '1', name: '정하윤' }, { id: '2', name: '김도현' }], warn: 'several' })
  assert.deepEqual([sev.who, sev.warn, sev.note], ['정하윤 · 김도현', true, '건마다 골라요'])
  const ai = laneBadge({ role: '업무 에이전트', kind: 'agent', people: [], agents: ['onto'], mode: 'complete' })
  assert.deepEqual([ai.who, ai.warn, ai.mode], ['AI 가 해요', false, ''], '업무 에이전트 레인은 사람이 없어도 된다')
  assert.equal(laneBadge({ role: '요청 접수', kind: 'starter', people: [] }).warn, false)
  const solo = laneBadge({ role: '재무', kind: 'person', people: [], agents: ['onto'], mode: 'complete' })
  assert.deepEqual([solo.who, solo.why], ['넘길 사람 없음', 'no_handoff'], 'AI 끝까지 · 서버 에이전트뿐 · 사람 없음 — 서버는 경고하지 않지만 넘길 사람이 없다')
  assert.equal(laneBadge({ role: '영업', people: [], agents: ['local:codex'], mode: 'complete' }).why, 'no_person', '로컬 CLI 는 담당자 컴퓨터가 있어야')
})

test('넘길 사람 없는 AI 레인: 레인의 모든 단계를 서버 에이전트가 끝까지 하고 사람이 없을 때만', () => {
  const steps = [
    { task: '재무 검토', lane: '재무', kind: 'agent', agent: 'onto' },
    { task: '대표 승인', lane: '대표', kind: 'person', person: { id: 'x', name: '문태경' } },
    { task: '견적서 작성', lane: '영업', kind: 'draft', agent: 'local:claude-code', person: { id: 'y', name: '정하윤' } },
    { task: '세금계산서', lane: '회계', kind: 'agent', agent: 'local:codex' },
    { task: '정산', lane: '정산', kind: 'agent', agent: 'onto' }, { task: '정산 확인', lane: '정산', kind: 'person' },
  ]
  assert.deepEqual(noHandoff(steps).map((w) => w.at), ['재무'])
  const all = allWarnings({ steps, warnings: [{ kind: 'no_checkpoints', at: '재무 검토', text: 'x' }, { kind: 'no_handoff', at: '재무', text: '서버가 이미' }] })
  assert.equal(all.length, 2, '같은 종류 · 같은 곳은 한 번')
  assert.equal(adoptCheck({ steps, warnings: [] }).n, 1, '채택 전 점검에도')
})

test('새 프로세스 패널의 보내기: 재료는 모두 참조로 재료 경로에(서버가 다시 읽는다) — 이름 · 글은 보내지 않고, Classic 은 재료가 아니다', () => {
  // (R12: 메일 · 문서도 이름만 말에 덧붙이지 않고 {kind, id} 로 — 서버가 그 사람의 권한으로 다시 읽는다)
  assert.deepEqual(materialRequest('팀장 승인도 넣어 줘', [{ kind: 'mail', id: 'm1', label: 'RE: 출장비' }, { kind: 'procedure', id: 'p1', label: '출장비 정산 절차' }]),
    { path: '/ontology/edit/material', body: { materials: [{ kind: 'mail', id: 'm1' }, { kind: 'procedure', id: 'p1' }], words: '팀장 승인도 넣어 줘' } })
  assert.deepEqual(materialRequest('', [{ kind: 'suggestion', id: 's1', label: '샘플' }]), { path: '/ontology/edit/material', body: { materials: [{ kind: 'suggestion', id: 's1' }], words: '' } }, '말이 없으면 서버가 모델 없이')
  assert.deepEqual(materialRequest('견적 프로세스', []), { path: '/ontology/edit/plan', body: { words: '견적 프로세스' } })
  assert.deepEqual(materialRequest('', [{ kind: 'document', id: 'a.pdf', label: 'a.pdf' }]), { path: '/ontology/edit/material', body: { materials: [{ kind: 'document', id: 'a.pdf' }], words: '' } })
  assert.deepEqual(materialRequest('그려 줘', [{ kind: 'classic', id: 'd1' }]), { path: '/ontology/edit/plan', body: { words: '그려 줘' } }, 'Classic 정의는 재료로 보내지 않는다(가져오기로)')
  const many = Array.from({ length: 8 }, (_, i) => ({ kind: 'procedure', id: `p${i}` }))
  assert.equal(materialRequest('', many).body.materials.length, MATERIALS_MAX, `${MATERIALS_MAX}개까지`)
})

test('단계 패널의 「누가」: 실제로 돌 것 — 레인이 정하면 레인, 이 일이 스스로 정하거나 레인이 안 정하면 일 정의, 서버의 effectiveMode 가 먼저', () => {
  // C2: 일 정의의 runner 는 늘 있다(taskDefinition 기본 person) — 그래도 레인(프로세스 · 회사)이 mode 를 정하면 그 레인이 돈다
  assert.deepEqual(stepRunner({ runner: 'person', lane: { mode: 'draft', from: 'process' } }), { mode: 'draft', fromLane: true })
  assert.deepEqual(stepRunner({ runner: 'person', lane: { mode: 'complete', from: 'company' } }), { mode: 'agent', fromLane: true })
  assert.deepEqual(stepRunner({ runner: 'agent', own: true, lane: { mode: 'person', from: 'process' } }), { mode: 'agent', fromLane: false }, '이 일만(lane: own): 일 정의')
  assert.deepEqual(stepRunner({ runner: 'draft', lane: { mode: null, from: 'process' } }), { mode: 'draft', fromLane: false }, '레인에 mode 가 없으면 일 정의')
  assert.deepEqual(stepRunner({ runner: 'agent', lane: null }), { mode: 'agent', fromLane: false }, '「AI 끝까지」는 「AI 초안 먼저」로 보이지 않는다(autonomy 와 섞지 않음)')
  assert.deepEqual(stepRunner({ runner: 'person', lane: { mode: 'draft', from: 'process' }, effective: 'complete' }), { mode: 'agent', fromLane: true }, '서버가 준 effectiveMode')
  assert.equal(stepRunner({ runner: 'person', own: true, effective: 'draft' }).mode, 'draft')
})

test('「사람」 레인은 에이전트 순서를 보이지 않는다(예전 설정에 목록이 남아 있어도)', () => {
  assert.deepEqual(laneAgents({ mode: 'person', agents: ['local:codex', 'onto'] }), [])
  assert.deepEqual(laneAgents({ mode: 'draft', agents: ['local:codex'] }), ['local:codex'])
  assert.equal(laneBadge({ role: '대표', people: ['문태경'], mode: 'person', agents: ['local:codex', 'onto'] }, catalog).agents, '')
})

test('Classic 옮기기 결과: 정의마다 옮김 · 다시 옮김 · 이미 옮김 · 그대로 · 못 함(까닭) · 없음, 실제로 옮긴 것만 센다', () => {
  const results = [
    { id: 'a', state: 'linked', name: '견적' }, { id: 'a', state: 'made', name: '견적', steps: 6, proc: 'said:a' },
    { id: 'b', state: 'failed', name: '구매', why: '적용은 관리자만 할 수 있어요' }, { id: 'c', state: 'missing' }, { id: 'd', state: 'reimported', name: '납품', proc: 'said:d' },
    { id: 'zz', state: 'made', name: '남의 요청' },
  ]
  const o = classicOutcome(results, ['a', 'b', 'c', 'd'], { c: '없는 정의' })
  assert.deepEqual(o.rows.map((r) => [r.id, r.state]), [['a', 'made'], ['b', 'failed'], ['c', 'missing'], ['d', 'reimported']], '같은 정의는 마지막 결과, 남의 정의는 빼고')
  assert.deepEqual([o.moved, o.reimported, o.failed, o.done, o.all], [2, 1, 2, true, false])
  assert.equal(o.rows[1].why, '적용은 관리자만 할 수 있어요')
  assert.equal(o.rows[2].name, '없는 정의')
  assert.match(classicNote(o), /^Classic 정의 2개를 지도로 옮겼어요\(다시 옮김 1개\) — 「제안」 단계예요\..* · 2개는 옮기지 못했어요\.$/)
  const none = classicOutcome([{ id: 'x', state: 'failed', why: 'x' }], ['x'])
  assert.equal(none.moved, 0)
  assert.doesNotMatch(classicNote(none), /지도로 옮겼어요/, '모두 실패면 「옮겼어요」라 하지 않는다')
  assert.equal(classicOutcome([], ['q']).done, false, '아직 결과가 없으면 기다림')
  assert.equal(classicNote(classicOutcome([{ id: 'k', state: 'made' }], ['k'])), 'Classic 정의 1개를 지도로 옮겼어요 — 「제안」 단계예요. BPMN 으로 보고 레인을 정한 뒤 채택하세요.')
})

// (검토 N4) 이 요청(req)의 결과만: 앞선 요청의 같은 정의 「실패」로 기다림이 바로 끝나지 않고, 결과가 밀려나 남지 않은 정의(줄 · 손에 든 것에도
// 없음)는 기다리지 않고 gone
test('Classic 옮기기 결과는 이 요청의 것만 — 앞선 요청의 실패로 끝나지 않고, 밀려난 결과는 기다리지 않음', () => {
  const req = 'b6f1c2a7-0b9d-4c55-9a3e-2d7b8c1f0e11', old = '0a1b2c3d-0000-4000-8000-000000000000'
  const ids = ['a', 'b', 'c']
  const results = [{ id: 'a', state: 'failed', why: '앞선 요청', req: old }, { id: 'b', state: 'made', req }]
  const queue = [{ id: 'a', req }], batch = [{ id: 'z', req: old }]
  const o = classicOutcome(results, ids, {}, { req, queue, batch })
  assert.deepEqual(o.rows.map((r) => [r.id, r.state]), [['a', 'pending'], ['b', 'made'], ['c', 'gone']], 'a 는 아직 줄에(앞선 요청의 실패는 이 요청의 것이 아님) · c 는 밀려남')
  assert.deepEqual([o.done, o.gone, o.failed], [false, 1, 0])
  const later = classicOutcome([...results, { id: 'a', state: 'made', req }], ids, {}, { req, queue: [], batch: [] })
  assert.deepEqual([later.done, later.moved, later.gone, later.all], [true, 2, 1, false], '남은 것이 다 끝나면 끝 — 밀려난 것은 기다리지 않음')
  assert.match(classicNote(later), new RegExp(`${CLASSIC_TRIMMED_KO} — 1개는 결과를 볼 수 없어요\\.$`))
  assert.equal(later.rows[2].text, '결과가 남지 않았어요')
  // an older server (no req): each id's latest, as before — queue · batch not given: never gone
  assert.deepEqual(classicOutcome(results, ['a'], {}).rows.map((r) => r.state), ['failed'])
  assert.deepEqual(classicOutcome([], ['q']).rows.map((r) => r.state), ['pending'])
})

// (검토 N8) 채택 전 점검은 한 걸음씩 보기의 입력을 쓰지 않는다 — 서버가 자동으로 올릴 때 거는 점검과 같은 몸
test('시뮬레이션 요청: 채택 전 점검은 서버의 점검과 같은 몸만, 한 걸음씩 보기는 입력대로', () => {
  const inputs = { start: '견적서 작성', amountMan: '1,200', offline: ['p1'], allOff: false, stage: 'suggested' }
  assert.deepEqual(simBody('adopt', inputs), { mode: 'adopted', typical: false })
  assert.deepEqual(simBody('adopt', { ...inputs, allOff: true }), ADOPT_SIM)
  assert.deepEqual(simBody('sim', inputs), { start: '견적서 작성', offline: ['p1'], mode: 'suggested', amount: 12_000_000 })
  assert.deepEqual(simBody('sim', { allOff: true, stage: 'adopted' }), { start: undefined, offline: true, mode: 'adopted' })
  assert.throws(() => { ADOPT_SIM.mode = 'x' }, TypeError, '고정된 몸')
})

// (검토 N6) 단계 패널의 레인은 레인마다의 steps[] 에서 일 키로 — 역할 없는 일(「담당자」 레인) · 역할을 고친 일도
test('단계의 레인: steps[] 에서 일 키로 찾고, 없으면 역할 이름(비면 담당자)', () => {
  const lanes = [
    { role: '영업', steps: [{ task: '견적서 작성' }] },
    { role: '재무', steps: [{ task: '재무 검토' }, { task: '견적서 검토' }] }, // 견적서 검토: 그래프에서는 영업, 말로 고쳐 재무
    { role: '담당자', steps: [{ task: '자료 정리' }] },
  ]
  assert.equal(laneOfTask(lanes, '견적서 검토', '영업').role, '재무', '고친 역할의 레인')
  assert.equal(laneOfTask(lanes, '자료 정리', '').role, '담당자', '역할 없는 일')
  assert.equal(laneOfTask([{ role: '영업' }, { role: '담당자' }], '새 일', '').role, '담당자', 'steps 없는 응답: 역할 이름(비면 담당자)')
  assert.equal(laneOfTask([{ role: '영업' }], '새 일', '대표'), null)
  assert.equal(laneOfTask(null, 'x', 'y'), null)
})

test('BPMN 요소 → 레인: 이름이 맞는 것 먼저, 없으면 Lane_i 의 순서', () => {
  const lanes = [{ role: '영업', label: '영업 · 정하윤' }, { role: '재무', label: '재무' }, { role: '대표' }]
  assert.equal(laneForElement(lanes, { id: 'Lane_9', name: '재무' }).role, '재무')
  assert.equal(laneForElement(lanes, { id: 'Lane_0', name: '영업 · 정하윤' }).role, '영업')
  assert.equal(laneForElement(lanes, { id: 'Lane_2', name: '' }).role, '대표')
  assert.equal(laneForElement(lanes, { id: 'Task_1', name: '견적서 작성' }), null)
  const ids = laneElementIds(lanes, [{ id: 'Lane_0', type: 'bpmn:Lane', name: '영업 · 정하윤' }, { id: 'Lane_1', type: 'bpmn:Lane', name: '재무' }, { id: 'Lane_2', type: 'bpmn:Lane', name: '' }])
  assert.deepEqual([...ids], [['영업', 'Lane_0'], ['재무', 'Lane_1'], ['대표', 'Lane_2']])
  const tasks = [{ key: '견적서 작성', elementId: 'Activity_2' }]
  assert.equal(taskForElement(tasks, 'Activity_2'), '견적서 작성')
  assert.equal(taskForElement(tasks, 'Activity_9'), null)
  assert.equal(elementForTask(tasks, '견적서 작성'), 'Activity_2')
})

test('체크포인트 목록은 서버와 같이 다듬는다(공백 · 빈 것 · 같은 것 · 20개 · 200자) — 옛 완료 기준을 합친 목록은 40개까지 자르지 않고 줄이라고 알린다', () => {
  assert.deepEqual(cleanList(['  견적 금액 확인 ', '', '견적 금액 확인', '  할인율  10% 이하 ']), ['견적 금액 확인', '할인율 10% 이하'])
  assert.equal(cleanList(Array.from({ length: 30 }, (_, i) => `항목 ${i}`)).length, LIST_MAX)
  assert.equal(cleanList(['가'.repeat(300)])[0].length, 200)
  assert.equal(sameList(['a ', 'b'], ['a', 'b', '']), true)
  assert.equal(sameList(['a'], ['b']), false)
  // (PI-06) a folded list: read up to READ_MAX, the panel asks to shorten it (and saves nothing until it is 20 or fewer)
  const folded = Array.from({ length: 25 }, (_, i) => `항목 ${i}`)
  assert.equal(cleanList(folded, READ_MAX).length, 25)
  assert.equal(sameList(folded, [...folded]), true, '20개를 넘어도 같은 목록은 같다')
  assert.match(overText(folded), /체크포인트가 25개예요 — 옛 완료 기준을 합치며 늘었어요\. 20개까지로 줄여 주세요/)
  assert.equal(overText(folded.slice(0, LIST_MAX)), '')
})

test('시뮬레이션 칠하기: 지나온 단계 done, 지금 running(멈춤이면 waiting), 남은 길 next — 되풀이면 지금이 이긴다', () => {
  const tasks = [{ key: 'A', elementId: 'E_A' }, { key: 'B', elementId: 'E_B' }, { key: 'C', elementId: 'E_C' }]
  const steps = [{ task: 'A' }, { task: 'B', stop: true }, { task: 'A' }, { task: 'C' }]
  assert.deepEqual(simMarkers(steps, tasks, 1), { E_A: 'done', E_B: 'waiting', E_C: 'next' })
  assert.deepEqual(simMarkers(steps, tasks, 2), { E_A: 'running', E_B: 'done', E_C: 'next' })
  assert.deepEqual(simMarkers(steps, tasks, -1), { E_A: 'next', E_B: 'next', E_C: 'next' })
  assert.deepEqual(simMarkers([{ task: 'X' }], tasks, 0), {}, '그림에 없는 단계는 건너뛴다')
  // 지도 쪽 칠: 일 key 로(그림의 요소 없이) — 같은 걸음, 관문처럼 일이 아닌 걸음은 건너뛴다
  assert.deepEqual([...simTaskMarks(steps, 1)], [['A', 'simdone'], ['B', 'simwait'], ['C', 'simnext']])
  assert.deepEqual([...simTaskMarks(steps, 2)], [['A', 'simrun'], ['B', 'simdone'], ['C', 'simnext']])
  assert.deepEqual([...simTaskMarks([{ elementId: 'G1' }, { task: 'A' }], 0)], [['A', 'simnext']])
})

test('걸리는 시간 · 요약 조각', () => {
  assert.equal(minutesKo(45), '45분')
  assert.equal(minutesKo(200), '약 3시간 20분')
  assert.equal(minutesKo(180), '약 3시간')
  assert.equal(minutesKo(60 * 24 * 2 + 300), '약 2일')
  assert.equal(minutesKo(0), '')
  assert.deepEqual(simSummary({ people: 2, agents: 3, stops: 1, minutes: 90 }), ['사람 2명', '에이전트 3번', '멈춤 1곳', '예상 약 1시간 30분'])
  assert.deepEqual(simSummary({}), ['사람 0명', '에이전트 0번', '멈춤 0곳'])
  assert.deepEqual(simSummary({ steps: 5, people: 1, agents: 2, stops: 1, ended: 'loop' }), ['단계 5개', '사람 1명', '에이전트 2번', '멈춤 1곳', '되풀이 상한에서 멈춤'])
})

test('채택 전 점검: 경고가 없으면 ok, 있으면 결정 기록에 남길 까닭', () => {
  assert.deepEqual(adoptCheck({ warnings: [] }), { ok: true, n: 0, reason: '' })
  const c = adoptCheck({ warnings: [{ kind: 'no_person', text: '「대표」 레인에 맡을 사람이 없어요' }, { kind: 'no_checkpoints' }] })
  assert.equal(c.ok, false)
  assert.equal(c.n, 2)
  assert.match(c.reason, /경고 2개를 보고 채택: 「대표」 레인에 맡을 사람이 없어요 \/ 체크포인트\(완료 기준\) 없는 단계/)
})

test('경고는 종류마다 한 묶음, 모르는 종류는 서버 글만', () => {
  const g = groupWarnings([{ kind: 'no_checkpoints', at: 'A', text: '「A」에 체크포인트(완료 기준)가 없어요.' }, { kind: 'no_person', at: '대표', text: 'x' }, { kind: 'no_checkpoints', at: 'B' }, { kind: 'mystery', text: '새 경고' }])
  assert.deepEqual(g.map((x) => [x.kind, x.title, x.items.length]), [['no_checkpoints', '체크포인트(완료 기준) 없는 단계', 2], ['no_person', '맡을 사람 없는 레인', 1], ['mystery', '', 1]])
  assert.equal(g[0].items[1].text, '체크포인트(완료 기준) 없는 단계', '글이 없으면 종류 이름')
  assert.deepEqual(groupWarnings(undefined), [])
})

test('새 프로세스의 재료: 같은 것을 다시 누르면 빠지고, 서버에는 참조 {kind, id} 만', () => {
  let m = toggleMaterial([], { kind: 'procedure', id: 'p1', label: '출장비 정산 규정' })
  m = toggleMaterial(m, { kind: 'mail', id: 'a9', label: '견적 요청' })
  assert.equal(m.length, 2)
  m = toggleMaterial(m, { kind: 'procedure', id: 'p1' })
  assert.deepEqual(materialRefs(m), [{ kind: 'mail', id: 'a9' }])
  let full = []
  for (let i = 0; i < MATERIALS_MAX + 2; i++) full = toggleMaterial(full, { kind: 'procedure', id: `p${i}` })
  assert.equal(full.length, MATERIALS_MAX, `${MATERIALS_MAX}개가 차면 더 넣지 않는다`)
})

test('Classic 옮기기 미리 보기: new_process 를 이름 · 단계 · 역할로, 잃는 것 · 같은 일로 봄은 글로', () => {
  const s = classicPlanSummary({ id: 'd1', ops: [{ op: 'new_process', args: { name: '견적 요청 처리', start: '요청 접수', steps: [{ name: '요청 접수', role: '영업', runner: 'person' }, { name: '견적서 작성', role: '영업' }, { name: '재무 검토', role: '재무' }, { name: '초안', runner: 'agent', role: '' }], ways: [{ from: '요청 접수', to: '견적서 작성' }] } }] })
  assert.equal(s.name, '견적 요청 처리')
  assert.equal(s.steps, 4)
  assert.equal(s.agents, 1)
  assert.deepEqual(s.roles, ['영업', '재무'])
  assert.equal(s.ways, 1)
  assert.equal(lossyText('양식 칸 배치'), '양식 칸 배치')
  assert.equal(lossyText({ kind: 'due', at: '대표 승인' }), '기한 「대표 승인」')
  assert.equal(lossyText({ kind: 'x', text: '그대로' }), '그대로')
  assert.equal(mergeText({ into: '견적서 작성', from: ['견적서 작성하기', '견적서 작성'] }), '「견적서 작성하기」 → 「견적서 작성」')
  assert.equal(mergeText('「A」 = 「B」'), '「A」 = 「B」')
  assert.equal(mergeText({ kind: 'company', name: '견적', task: '견적서 작성', text: '회사 지도에 이미 있는 일 「견적서 작성」과 같은 일이 돼요' }), '회사 지도에 이미 있는 일 「견적서 작성」과 같은 일이 돼요', '서버 글이 있으면 그대로')
})

test('제출 화면의 체크포인트(PI-05): 에이전트 초안이 채운 것은 처음부터 체크, 남은 것이 있으면 막고, values 에 checkpointsChecked', () => {
  const items = ['모든 칸이 채워짐', '합계가 맞음', '고객 이름이 바름']
  assert.deepEqual(checkInitial(items, { met: ['합계가 맞음', '딴 것'], unmet: ['모든 칸이 채워짐'] }), ['합계가 맞음'])
  assert.deepEqual(checkInitial(items, null), [])
  assert.deepEqual(checkInitial(items, checkResultOf({ checkpoints: [{ checkpoint: '고객 이름이 바름', ok: true }] })), ['고객 이름이 바름'], '옛 결과의 checkpoints 행도')
  assert.deepEqual(uncheckedOf(items, ['합계가 맞음']), ['모든 칸이 채워짐', '고객 이름이 바름'])
  assert.deepEqual(uncheckedOf([], ['x']), [])
  assert.deepEqual(withChecked({ a: 1 }, items, ['고객 이름이 바름', '모든 칸이 채워짐', '합계가 맞음']), { a: 1, checkpointsChecked: items }, '체크포인트 순서대로')
  assert.deepEqual(withChecked({ a: 1 }, [], ['x']), { a: 1 }, '체크포인트가 없으면 그대로')
})

test('접어 둔 칸의 상태는 이 기기에 기억하고, 저장소가 막혀도 기본값', () => {
  const m = new Map()
  const store = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, v) }
  assert.equal(readOpen('onto.flowInfo', false, store), false)
  writeOpen('onto.flowInfo', true, store)
  assert.equal(readOpen('onto.flowInfo', false, store), true)
  const broken = { getItem: () => { throw new Error('private') }, setItem: () => { throw new Error('private') } }
  assert.equal(readOpen('x', true, broken), true)
  assert.doesNotThrow(() => writeOpen('x', true, broken))
})
