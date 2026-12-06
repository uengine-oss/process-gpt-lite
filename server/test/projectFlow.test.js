// 프로젝트에서 찾아낸 흐름(lib/projectFlow.js) — DB · 모델 없이. 스펙 openspec/changes/project-process-preview(project-room 「찾아낸 흐름」), 설계 design.md.
// 새로 만든 것은 어댑터(프로젝트 사건 → 마이닝 입력 꼴)뿐이고, 셈과 그림은 회사 지도의 것(stats.js · casebpmn.js)이다.
//   PF-U-01 어댑터: 원천마다 같은 꼴(마이닝 입력 { case, task, at, role, source }), 모르는 원천 · 상태 · 때 없는 것은 버림, 때 순서
//   PF-U-02 폴더 맡기기는 상태 이름만 받는다: 「맡김 · 받음 · 돌려줌 · 반영 · 되돌림」(또는 그 영어 키), 그 밖의 말은 버림 · 붙일 수 있는 원천은 folder 하나
//   PF-U-03 역할: 프로젝트에서 한 일(work)은 AI, 사람이 없으면 AI, 날짜가 지나면 일정, 주인 · 참여자
//   PF-U-04 충분한 사건: 사건 6개 이상 · 원천 2가지 이상
//   PF-U-05 흐름: 회사 지도의 셈(toCases · graphOf) 그대로 — 처음 만난 차례, 이어진 같은 일은 한 단계, 단계의 역할은 많은 쪽 · 그림은 지도 건의
//           생성기(caseBpmn) — 역할 레인 · 되풀이한 곳은 갈림길 · 위아래 · 옆으로 · 그림 없이도(bpmn false) · 끝 표시와 같은 이름 · 목록이 아닌 원천은 버림
//   PF-U-06 새로 만든 코드는 모델 · 스킬 · 저장을 쓰지 않는다(llm · skillPack · insert 없음), 낱말 목록 · 뜻을 맞히는 정규식 없음
//   cd server && node --test test/projectFlow.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const F = await import('../lib/projectFlow.js')
const { withLang } = await import('../lib/lang.js')
const { pool } = await import('../lib/supa.js')
after(async () => { await pool.end().catch(() => {}) })

const OWNER = '11111111-2222-4333-8444-000000000001'
const MEMBER = '11111111-2222-4333-8444-000000000002'
const at = (d, h = 9) => `2026-12-${String(d).padStart(2, '0')}T${String(h).padStart(2, '0')}:00:00.000Z`
const CASE = 'project:11111111-2222-4333-8444-00000000000f'

test('PF-U-01 어댑터: 마이닝 입력 꼴 · 버릴 것 · 때 순서', () => {
  const ev = F.eventsFrom({
    member: [{ state: 'joined', at: at(3), actor: MEMBER }, { state: 'waved', at: at(3) }],
    milestone: [{ state: 'added', at: at(2), actor: OWNER }, { state: 'added', at: 'not a time', actor: OWNER }],
    work: [{ task: '교재 초안 작성', at: at(4) }, { task: '', at: at(4) }],
    fork: [{ state: 'made', at: at(5), actor: MEMBER }],
    calendar: [{ state: 'added', at: at(1) }],
  }, { caseId: CASE, ownerId: OWNER })
  assert.deepEqual(ev.map((e) => [e.case, e.task, e.source, e.role]), [
    [CASE, '마일스톤 더함', 'milestone', 'owner'], [CASE, '참여', 'member', 'member'], [CASE, '교재 초안 작성', 'work', 'ai'], [CASE, '작업본 만듦', 'fork', 'member']])
  assert.deepEqual(Object.keys(ev[0]).sort(), ['at', 'case', 'role', 'source', 'task'])
  // (the names in English for an English owner)
  assert.equal(withLang('en', () => F.labelOf({ source: 'fork', state: 'merged' })), 'Merged')
})

test('PF-U-02 폴더 맡기기는 상태 이름만 · 붙일 수 있는 원천은 folder 하나', () => {
  const ev = F.eventsFrom({ folder: [
    { state: '맡김', at: at(1), actor: OWNER }, { state: '받음', at: at(2), actor: MEMBER }, { state: '돌려줌', at: at(3), actor: MEMBER },
    { state: 'applied', at: at(4), actor: OWNER }, { state: '되돌림', at: at(5), actor: OWNER }, { state: 'merged', at: at(6), actor: OWNER }, { state: '반영함', at: at(7) },
  ] }, { caseId: CASE, ownerId: OWNER })
  assert.deepEqual(ev.map((e) => e.task), ['폴더 맡김', '맡은 폴더 받음', '폴더 돌려줌', '맡긴 폴더 반영', '반영 되돌림'])
  assert.deepEqual(Object.keys(F.FOLDER_STATES).filter((k) => /[가-힣]/.test(k)), ['맡김', '받음', '돌려줌', '반영', '되돌림'])
  const off = F.registerSource('folder', () => [])
  assert.equal(F._test.plugged.size, 1)
  off()
  assert.equal(F._test.plugged.size, 0)
  assert.throws(() => F.registerSource('milestone', () => []))
  assert.throws(() => F.registerSource('folder', 'not a function'))
})

test('PF-U-03 역할: work 는 AI · 사람 없음 AI · 지난 날짜는 일정 · 주인 · 참여자', () => {
  assert.equal(F.roleOf({ source: 'work', actor: OWNER }, OWNER), 'ai')
  assert.equal(F.roleOf({ source: 'milestone', state: 'filled', actor: null }, OWNER), 'ai')
  assert.equal(F.roleOf({ source: 'milestone', state: 'passed', actor: OWNER }, OWNER), 'schedule')
  assert.equal(F.roleOf({ source: 'fork', state: 'merged', actor: OWNER }, OWNER), 'owner')
  assert.equal(F.roleOf({ source: 'member', state: 'joined', actor: MEMBER }, OWNER), 'member')
  assert.deepEqual(F.ROLES.map(F.roleLabel), ['주인', '참여자', 'AI', '일정'])
})

test('PF-U-04 충분한 사건: 6개 이상 · 원천 2가지 이상', () => {
  const ms = (n) => Array.from({ length: n }, (_, i) => ({ state: 'changed', at: at(i + 1), actor: OWNER }))
  assert.equal(F.enough(F.eventsFrom({ milestone: ms(5), member: [{ state: 'joined', at: at(9), actor: MEMBER }] }, { ownerId: OWNER })), true)
  assert.equal(F.enough(F.eventsFrom({ milestone: ms(4), member: [{ state: 'joined', at: at(9), actor: MEMBER }] }, { ownerId: OWNER })), false)
  assert.equal(F.enough(F.eventsFrom({ milestone: ms(8) }, { ownerId: OWNER })), false, '원천이 하나뿐')
  assert.deepEqual(F.sourcesOf(F.eventsFrom({ milestone: ms(2), work: [{ task: '조사', at: at(9) }] }, { ownerId: OWNER })), { milestone: 2, work: 1 })
})

test('PF-U-05 흐름: 지도의 셈(toCases · graphOf)과 지도 건의 그림(caseBpmn) 그대로', async () => {
  const ev = F.eventsFrom({
    milestone: [{ state: 'filled', at: at(1) }],
    member: [{ state: 'invited', at: at(2), actor: OWNER }, { state: 'joined', at: at(3), actor: MEMBER }],
    work: [{ task: '자료 조사', at: at(4, 9) }, { task: '자료 조사', at: at(4, 10) }, { task: '초안 작성', at: at(4, 11) }],
    fork: [{ state: 'requested', at: at(5), actor: MEMBER }, { state: 'requested', at: at(7), actor: MEMBER }, { state: 'merged', at: at(8), actor: OWNER }],
    handover: [{ state: 'handed', at: at(6), actor: OWNER }],
  }, { caseId: CASE, ownerId: OWNER })
  const f = await F.flowOf(ev, { id: 'project_flow_test' })
  // (the same task twice in a row is one step — stats.js toCases; the order is the order the project first met them)
  assert.deepEqual(f.steps.map((s) => [s.name, s.role]), [['AI가 마일스톤을 채움', 'ai'], ['사람 초대', 'owner'], ['참여', 'member'], ['자료 조사', 'ai'],
    ['초안 작성', 'ai'], ['병합 요청', 'member'], ['인계', 'owner'], ['병합', 'owner']])
  assert.equal(f.steps.find((s) => s.name === '병합 요청').n, 2)
  for (const xml of [f.xml, f.xmlWide]) {
    assert.match(xml, /<bpmn:definitions/)
    for (const lane of ['AI', '주인', '참여자']) assert.match(xml, new RegExp(`<bpmn:lane id="[^"]+" name="${lane}"`))
    for (const s of f.steps) assert.ok(xml.includes(`name="${s.name}"`), s.name)
    assert.match(xml, /name="프로젝트 시작"/)
  }
  // (병합 요청 went on two ways — 인계, then 병합: the map's diagram puts a split there)
  assert.match(f.xml, /<bpmn:exclusiveGateway/)
  assert.notEqual(f.xml, f.xmlWide)
  assert.equal(await F.flowOf([]), null)
  // (without the diagram — the panel asks for it only when 「흐름도」 opens)
  const lean = await F.flowOf(ev, { bpmn: false })
  assert.deepEqual(lean.steps, f.steps)
  assert.equal(lean.xml, undefined)
  // (a step named like the mining's end mark is left out — it would end the diagram there)
  assert.deepEqual(F.eventsFrom({ work: [{ task: '__end__', at: at(1) }, { task: '조사', at: at(2) }] }, { caseId: CASE, ownerId: OWNER }).map((e) => e.task), ['조사'])
  // (a plugged source that hands back something other than a list counts as none)
  assert.deepEqual(F.eventsFrom({ folder: { state: '맡김' } }, { caseId: CASE, ownerId: OWNER }), [])
})

test('PF-U-06 새로 만든 코드는 모델 · 스킬 · 저장을 쓰지 않는다 · 낱말 목록 없음', () => {
  const src = fs.readFileSync(new URL('../lib/projectFlow.js', import.meta.url), 'utf8')
  const code = src.split('\n').filter((l) => !l.trim().startsWith('//')).join('\n')
  for (const no of ['llm.js', 'chatJson', 'skillPack', 'insert into', 'update pro_', 'delete from', 'addMessage']) assert.ok(!code.includes(no), no)
  // the mining and the drawing are the map's
  for (const yes of ["from './ontology/stats.js'", "import('./ontology/casebpmn.js')", "from './ontology/names.js'", 'pro_onto_labels', 'caseOfProject', 'sendByWords']) assert.ok(src.includes(yes), yes)
  // (no word lists, no regular expressions that guess what was meant)
  assert.ok(!/new RegExp|\.test\(|\.match\(/.test(code))
})
