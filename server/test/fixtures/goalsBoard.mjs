// 목표 보드의 견본 — 지어낸 회사 「다온유통」의 「스마트 창고 전환 시범」: 과제 셋 · 마일스톤 셋 · 줄 일곱 (change goals-board).
//   OPS      빈 틀에서 이 보드를 만드는 연산의 목록 — AI 초안이 내는 것과 같은 꼴이다
//   sample() 그 보드(GET /api/threads/:id/board 의 답 그대로) — goals-board.json 은 이것을 적어 둔 것이고 시험(goalsBoard.test.js GB-U-10)이 같은지 본다
// 다시 적기: node server/test/fixtures/goalsBoard.mjs > server/test/fixtures/goals-board.json
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { applyOps, derive, LIMITS } from '../../shared/boardOps.js'

export const RULES = JSON.parse(fs.readFileSync(new URL('../../../skills/project-goals/rules.json', import.meta.url), 'utf8'))
export const TODAY = '2027-01-20'
export const PEOPLE = [{ id: '00000000-0000-4000-8000-000000000001', name: '정하윤' }, { id: '00000000-0000-4000-8000-000000000002', name: '한서준' }, { id: '00000000-0000-4000-8000-000000000003', name: '윤가람' }]
export const MILESTONES = [
  { id: 'ms-demo', title: '1차 시연', date: '2027-01-29', end: null, done: false, status: 'soon' },
  { id: 'ms-pilot', title: '시범 운영 시작', date: '2027-02-26', end: null, done: false, status: 'ahead' },
  { id: 'ms-open', title: '전 센터 적용', date: '2027-03-31', end: null, done: false, status: 'ahead' }]
export function frame({ people = PEOPLE, milestones = MILESTONES } = {}) {
  return derive({ rev: null, empty: true, canEdit: true, people, milestones, initiatives: [], targets: {}, wires: RULES.wires.map((w) => ({ id: w.key, key: w.key, view: w.view, title: w.ko, frame: w.ko, renamed: false,
    levels: w.levels.ko.map((name, i) => ({ id: `${w.key}.${i + 1}`, n: i + 1, name, about: null, abouts: {}, checks: [] })) })) })
}
const [IN, STOCK, CS] = ['new:in', 'new:stock', 'new:cs']
const DOC = (place, text) => ({ file: 'folder:daon-warehouse:기획/추진 계획서.docx', name: '추진 계획서.docx', place, text })
// a row: its levels, each [this project's words for it, …checks: [text, initiative, state: 1 done · '?' found, waiting, assignee, due, starts]]
const ROWS = {
  opportunity: [
    ['센터마다 검수에 하루가 걸리는 것을 확인했다', ['센터 세 곳의 검수 시간을 쟀다', null, 1]],
    ['사람을 늘리지 않고 줄일 방법이 필요하다', ['검수 자동화가 필요하다고 센터장 회의에서 정했다', null, 1]],
    ['검수 시간과 재고 오차로 효과를 잰다', ['검수 한 건 12분 → 4분 목표를 정했다', IN, 1], ['재고 오차 3% → 1% 목표를 정했다', STOCK, 1], ['문의 첫 답 2시간 → 20분 목표를 정했다', CS, 0, '고객팀', '2027-01-27']],
    ['예산과 기간 안에서 할 수 있다', ['시범 센터의 장비 견적이 예산 안이다', IN, '?', '구매 담당', '2027-02-05']],
    ['시범 센터에서 검수 시간이 줄었다', ['시범 센터의 검수 시간이 4분 아래다', IN, 0, '입고팀', '2027-03-12'], ['시범 센터의 재고 오차가 1% 아래다', STOCK, 0, '재고팀', '2027-03-12']],
    ['세 센터 모두에서 효과가 이어진다', ['석 달 동안 목표를 지켰다', null, 0]]],
  stakeholders: [
    ['센터장 · 작업자 · 고객사 담당', ['함께할 센터와 부서를 정했다', null, 1]],
    ['센터마다 대표 한 명', ['센터 세 곳의 대표를 정했다', null, 1]],
    ['대표가 매주 화면을 본다', ['주간 점검에 세 대표가 참여했다', null, 1], ['고객사 담당이 문의 유형을 확인했다', CS, 1]],
    ['시범 범위에 모두 동의한다', ['시범 범위와 역할에 동의를 받았다', null, 0, '총괄', '2027-01-28']],
    ['시범 결과를 보고 넓혀도 좋다고 한다', ['센터장이 전 센터 적용에 동의했다', null, 0, '총괄', '2027-03-19']],
    ['작업자가 계속 쓰겠다고 한다', ['작업자 설문에서 계속 쓰겠다고 했다', null, 0]]],
  requirements: [
    ['검수 · 재고 · 문의에서 할 일을 모았다', ['현장에서 나온 요청을 한곳에 모았다', null, 1]],
    ['시범에서 할 것과 하지 않을 것', ['냉장 창고는 시범에서 뺐다', null, 1]],
    ['세 과제의 요구가 서로 맞는다', ['입고 수량이 재고 화면에 그대로 이어진다', STOCK, 1], ['검수 결과의 이름을 문의 답변과 맞췄다', CS, 1]],
    ['현장이 이 요구면 된다고 한다', ['검수 화면 요구를 입고팀이 확인했다', IN, 1], ['재고 화면 요구를 재고팀이 확인했다', STOCK, 0, '재고팀', '2027-02-03'], ['문의 답변 기준을 고객팀이 확인했다', CS, 1]],
    ['시연에서 나온 요구를 채워 간다', ['1차 시연에서 나온 요구를 반영했다', null, 0, '개발팀', '2027-02-19', '2027-02-01']],
    ['정한 요구를 모두 채웠다', ['시범 요구 목록에 남은 것이 없다', null, 0, '개발팀', '2027-03-24']]],
  result: [
    ['카메라 검수 + 재고 화면 + 문의 답변', ['세 과제가 함께 쓰는 구조를 정했다', null, 1]],
    ['한 센터에서 끝까지 보여 줄 수 있다', ['상자 열 개를 카메라로 검수해 보였다', IN, 1], ['검수한 수량이 재고 화면에 나타난다', STOCK, 1, '재고팀', '2027-01-26'], ['문의 하나에 재고를 찾아 답한다', CS, '?', '고객팀', '2027-02-02']],
    ['시범 센터가 매일 쓸 수 있다', ['하루 입고량을 멈추지 않고 검수한다', IN, 0, '입고팀', '2027-02-19', '2027-02-01'], ['재고 화면이 1분 안에 맞춰진다', STOCK, 0, '재고팀', '2027-02-24'], ['자주 묻는 문의 열 가지에 답한다', CS, 0, '고객팀', '2027-02-24']],
    ['다른 센터에 설치할 준비가 됐다', ['설치 안내와 문제 대응 방법이 있다', null, 0, '개발팀', '2027-03-17']],
    ['세 센터가 쓰고 있다', ['세 센터가 일주일 동안 날마다 썼다', null, 0, '총괄', '2027-03-30']]],
  work: [
    ['제안과 계약을 마쳤다', ['계약서에 서명했다', null, 1]],
    ['일정과 맡을 사람을 정했다', ['추진 계획서에 과제별 일정이 있다', null, 1]],
    ['세 과제가 함께 시작했다', ['세 과제의 첫 주 작업을 끝냈다', null, 1]],
    ['주마다 진척과 위험을 본다', ['밀린 일을 주간 점검에서 다시 잡는다', null, 1], ['장비가 늦을 때의 대안을 정했다', IN, 0, '구매 담당', '2027-01-29']],
    ['시범의 결과를 정리했다', ['시범 결과 보고를 마쳤다', null, 0, '총괄', '2027-03-19']],
    ['운영팀에 넘겼다', ['운영팀이 문서와 권한을 받았다', null, 0, '운영팀', '2027-03-31']]],
  team: [
    ['필요한 역할을 안다', ['필요한 역할을 적었다', null, 1]],
    ['과제마다 맡은 팀이 있다', ['입고팀에서 두 명이 참여한다', IN, 1], ['재고팀에서 한 명이 참여한다', STOCK, 1], ['고객팀에서 두 명이 참여한다', CS, 1]],
    ['세 팀이 한 화면에서 일한다', ['세 팀이 같은 과제 목록을 쓴다', null, 1]],
    ['막힌 일을 하루 안에 푼다', ['두 주 동안 막힌 일을 하루 안에 풀었다', null, 0, '총괄', '2027-02-12']],
    ['시범 팀을 마치고 돌아갔다', ['배운 것을 정리하고 팀을 마쳤다', null, 0]]],
  way: [
    ['현장에서 먼저 확인하고 만든다', ['일하는 원칙 다섯 가지에 동의했다', null, 1]],
    ['점검 회의 · 과제 목록 · 자료 폴더', ['주간 점검과 과제 목록을 열었다', null, 1]],
    ['세 팀이 같은 방식으로 일한다', ['세 팀이 주간 점검을 두 번 했다', null, 0, '총괄', '2027-01-29']],
    ['점검 없이도 목록이 새것이다', ['한 달 동안 목록이 하루 넘게 밀리지 않았다', null, 0, '총괄', '2027-02-26']],
    ['다른 센터도 같은 방식으로 시작한다', ['다음 센터가 이 방식으로 시작했다', null, 0, '총괄', '2027-03-26']]],
}
const LINES = { 'ms-demo': { opportunity: 3, stakeholders: 4, requirements: 4, result: 2, work: 4, team: 3, way: 3 }, 'ms-pilot': { opportunity: 4, stakeholders: 4, requirements: 5, result: 3, work: 4, team: 4, way: 4 }, 'ms-open': { opportunity: 5, stakeholders: 5, requirements: 6, result: 5, work: 6, team: 4, way: 5 } }
const id = (w, l, i) => `new:${w}-${l + 1}-${i + 1}`
export const OPS = [
  { op: 'add_initiative', id: IN, title: '입고 검수 자동화', about: '카메라로 상자를 읽어 검수 시간을 줄인다', lead: { text: '입고팀' }, starts: '2027-01-04', due: '2027-03-12', from: DOC('표 2', '입고 검수 자동화 1/4~3/12'), by: 'assistant' },
  { op: 'add_initiative', id: STOCK, title: '실시간 재고', about: '검수한 수량을 바로 재고에 잇는다', lead: { userId: PEOPLE[1].id }, starts: '2027-01-11', due: '2027-03-19', from: DOC('표 2', '실시간 재고 1/11~3/19'), by: 'assistant' },
  { op: 'add_initiative', id: CS, title: '문의 응대', about: '재고를 찾아 문의에 답한다', lead: { text: '고객팀' }, starts: '2027-01-18', due: '2027-02-26', from: DOC('12쪽 그림', '문의 응대 1/18~2/26'), by: 'assistant' },
  ...Object.entries(ROWS).flatMap(([wire, levels]) => levels.flatMap(([about, ...checks], l) => [
    { op: 'describe_level', wire, level: l + 1, about },
    ...checks.map(([text, initiative, state, assignee, due, starts], i) => ({ op: 'add_check', id: id(wire, l, i), wire, level: l + 1, text, initiative, ...(assignee ? { assignee: { text: assignee } } : {}), ...(starts ? { starts } : {}), ...(due ? { due, from: DOC('12쪽 그림', text) } : {}),
      ...(state === '?' ? { found: DOC('3쪽', text), confidence: 0.8 } : {}), by: 'assistant' }))])),
  { op: 'describe_level', wire: 'result', level: 3, initiative: IN, about: '하루 입고량 1,200상자를 멈추지 않고 읽는다' },
  { op: 'describe_level', wire: 'result', level: 3, initiative: CS, about: '자주 묻는 문의 열 가지에 스스로 답한다' },
  ...Object.entries(LINES).flatMap(([milestone, t]) => Object.entries(t).map(([wire, level]) => ({ op: 'set_target', milestone, wire, level })))]
export const DONE = Object.entries(ROWS).flatMap(([w, levels]) => levels.flatMap(([, ...checks], l) => checks.flatMap((c, i) => (c[2] === 1 ? [id(w, l, i)] : []))))
export function sample() {
  const { board } = applyOps(frame(), OPS, { owner: true, max: LIMITS.startOps }), plain = (x) => (typeof x === 'string' && x.startsWith('new:') ? x.slice(4) : x), at = '2027-01-18T01:00:00.000Z'
  for (const w of board.wires) for (const l of w.levels) for (const c of l.checks) { delete c.confidence; if (DONE.includes(c.id)) Object.assign(c, { state: 'done', manual: true, by: 'person', who: PEOPLE[0].id }); c.at = at }
  // (as rows: ids of their own)
  const b = JSON.parse(JSON.stringify(board, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.entries(v).map(([k, x]) => [plain(k), plain(x)])) : Array.isArray(v) ? v.map(plain) : v)))
  return { ...derive(b), rev: '00000000-0000-4000-8000-0000000000aa', empty: false, at, today: TODAY, canEdit: true, canPlan: true, views: RULES.views.map((v) => ({ key: v.key, title: v.ko })), planners: [PEOPLE[1].id],
    history: [{ id: '00000000-0000-4000-8000-0000000000aa', at, kind: 'plan', by: 'person', text: '계획을 고쳤어요: 「1차 시연」까지: 기회 → 가치를 확인함', current: true, revertable: true }], limits: LIMITS }
}
if (process.argv[1] === fileURLToPath(import.meta.url)) process.stdout.write(`${JSON.stringify(sample(), null, 1)}\n`)
