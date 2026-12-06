// 프로젝트에서 찾아낸 흐름(lib/projectFlow.js) — DB · 모델 없이. 스펙 openspec/changes/project-process-preview(project-room 「찾아낸 흐름」), 설계 design.md.
//   PF-U-01 사건 모으기: 원천마다 같은 꼴(원천 · 상태 · 때 · 역할 · 대상), 모르는 원천 · 상태 · 때 없는 것은 버림, 때 순서 · 번호 e1…, 최근 maxEvents 개
//   PF-U-02 폴더 맡기기는 상태 이름만 받는다: 「맡김 · 받음 · 돌려줌 · 반영 · 되돌림」(또는 그 영어 키), 그 밖의 말(merged 등)은 버림 · 원천을 붙였다 뗌
//   PF-U-03 역할: 주인 · 참여자 · AI(사람 없음) · 일정(날짜가 지남), 모델이 읽는 줄에 사람 이름이 없음
//   PF-U-04 충분한 사건: minEvents 개 이상 · 원천 minSources 가지 이상, 찾은 뒤에는 refreshEvents 개 늘 때 다시(stale)
//   PF-U-05 모델의 답은 꼴만 본다: 보여 준 번호만, 한 사건은 한 단계에만, 사건 없는 단계는 버림, 같은 이름은 하나로, 단계 수 · 확신 기준, 꼴이 아니면 null
//   PF-U-06 흐름: 순서와 넘김은 사건의 때로(되돌아간 길 포함), 단계의 역할은 그 사건들의 역할 가운데 많은 것, BPMN(시작 · 단계 · 지금, 위아래 · 옆으로)
//   PF-U-07 판단 코드에 낱말 목록 · 뜻을 맞히는 정규식이 없고, 프롬프트는 스킬 파일에 한국어 · 영어로
//   PF-U-08 사건이 maxEvents 개를 넘어도 다시 찾는다: 전체 수(total)와 흐름이 읽은 마지막 사건(upTo) 뒤의 수로 셈
//   PF-U-09 사람 이름은 모델에 가지 않는다: 대상 글(칩의 「○○ 님이 …」, 포크의 「○○의 작업본」) 속 프로젝트 사람의 이름은 역할로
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

test('PF-U-01 사건 모으기: 같은 꼴 · 버릴 것 · 때 순서 · 번호 · 최근 maxEvents 개', () => {
  const ev = F.collect({
    member: [{ state: 'joined', at: at(3), actor: { id: MEMBER, name: '서하린' } }, { state: 'waved', at: at(3) }],
    milestone: [{ state: 'added', at: at(2), actor: { id: OWNER }, subject: '1차 교육' }, { state: 'added', at: 'not a time', actor: { id: OWNER } }],
    fork: [{ state: 'made', at: at(4), actor: { id: MEMBER }, subject: '견적 작업' }],
    calendar: [{ state: 'added', at: at(1) }],
  }, { ownerId: OWNER })
  assert.deepEqual(ev.map((e) => [e.id, e.source, e.state, e.role]), [['e1', 'milestone', 'added', 'owner'], ['e2', 'member', 'joined', 'member'], ['e3', 'fork', 'made', 'member']])
  assert.equal(ev[0].subject, '1차 교육')
  assert.equal(ev[1].actor.name, '서하린')
  const many = F.collect({ milestone: Array.from({ length: 10 }, (_, i) => ({ state: 'changed', at: at(i + 1), actor: { id: OWNER }, subject: `m${i + 1}` })) }, { ownerId: OWNER, maxEvents: 4 })
  assert.deepEqual(many.map((e) => [e.id, e.subject]), [['e1', 'm7'], ['e2', 'm8'], ['e3', 'm9'], ['e4', 'm10']])
})

test('PF-U-02 폴더 맡기기는 상태 이름만: 맡김 · 받음 · 돌려줌 · 반영 · 되돌림(또는 영어 키), 다른 말은 버림 · 원천 붙이고 떼기', () => {
  const ev = F.collect({ folder: [
    { state: '맡김', at: at(5), actor: { id: OWNER }, to: { id: MEMBER }, subject: '2장 실습' }, { state: '받음', at: at(5, 10), actor: { id: MEMBER } },
    { state: '돌려줌', at: at(6), actor: { id: MEMBER } }, { state: '반영', at: at(6, 11), actor: { id: OWNER } }, { state: '되돌림', at: at(7), actor: { id: OWNER } },
    { state: 'applied', at: at(8), actor: { id: OWNER } }, { state: 'merged', at: at(8) }, { state: 'offered', at: at(8) },
  ] }, { ownerId: OWNER })
  assert.deepEqual(ev.map((e) => e.state), ['handed', 'accepted', 'returned', 'applied', 'reverted', 'applied'])
  assert.equal(ev[0].to.id, MEMBER)
  assert.throws(() => F.registerSource('calendar', () => []))
  const off = F.registerSource('folder', () => [])
  assert.equal(F._test.plugged.has('folder'), true)
  off()
  assert.equal(F._test.plugged.has('folder'), false)
})

test('PF-U-03 역할 · 모델이 읽는 줄에 사람 이름이 없음', () => {
  const ev = F.collect({
    milestone: [{ state: 'filled', at: at(1), actor: null, subject: '마일스톤을 채웠어요: 12. 18.(금) 1차 교육' }, { state: 'passed', at: at(18, 12), subject: '1차 교육' }],
    member: [{ state: 'invited', at: at(2), actor: { id: OWNER, name: '정하윤' } }, { state: 'joined', at: at(3), actor: { id: MEMBER, name: '서하린' } }],
  }, { ownerId: OWNER })
  assert.deepEqual(ev.map((e) => e.role), ['ai', 'owner', 'member', 'schedule'])
  const lines = ev.map((e) => F.eventLine(e))
  assert.ok(lines.every((l) => !l.includes('정하윤') && !l.includes('서하린')), lines.join('\n'))
  assert.match(lines[2], /^e3 · 2026-12-03 09:00 · 참여자 · 참여$/)
  assert.ok(lines[0].includes('「마일스톤을 채웠어요: 12. 18.(금) 1차 교육」'))
  withLang('en', () => assert.match(F.eventLine(ev[1]), /^e2 · 2026-12-02 09:00 · Owner · Invited someone$/))
})

test('PF-U-04 충분한 사건 · 다시 찾을 때', () => {
  const mk = (n, sources = ['milestone']) => F.collect(Object.fromEntries(sources.map((s, k) => [s, Array.from({ length: Math.ceil(n / sources.length) },
    (_, i) => ({ state: F.STATES[s][0], at: at(1 + i, 8 + k), actor: { id: OWNER } }))])), { ownerId: OWNER }).slice(0, n)
  assert.equal(F.enough(mk(6, ['milestone'])), false, '원천 한 가지')
  assert.equal(F.enough(mk(5, ['milestone', 'member'])), false, '사건 5개')
  assert.equal(F.enough(mk(6, ['milestone', 'member'])), true)
  const six = mk(6, ['milestone', 'member'])
  assert.equal(F.stale(six, null), true, '처음')
  assert.equal(F.stale(six, { flow: { count: 6 } }), false)
  assert.equal(F.stale(mk(8, ['milestone', 'member']), { flow: { count: 6 } }), false, '2개 늘면 아직')
  assert.equal(F.stale(mk(10, ['milestone', 'member']), { flow: { count: 6 } }), true, '3개 넘게 늘면 다시')
  assert.equal(F.sigOf(six), `6:${six.at(-1).at}`)
})

const EVENTS = F.collect({
  member: [{ state: 'invited', at: at(1), actor: { id: OWNER } }, { state: 'joined', at: at(2), actor: { id: MEMBER } }],
  milestone: [{ state: 'added', at: at(3), actor: { id: OWNER }, subject: '1차 교육' }, { state: 'added', at: at(3, 10), actor: { id: OWNER }, subject: '2차 실습' },
    { state: 'changed', at: at(8), actor: { id: OWNER }, subject: '2차 실습' }],
  fork: [{ state: 'made', at: at(4), actor: { id: MEMBER }, subject: '실습 자료' }, { state: 'requested', at: at(6), actor: { id: MEMBER }, subject: '실습 자료' },
    { state: 'merged', at: at(7), actor: { id: OWNER }, subject: '실습 자료' }, { state: 'made', at: at(9), actor: { id: MEMBER }, subject: '후기' }],
}, { ownerId: OWNER })
// e1 invited · e2 joined · e3 added · e4 added · e5 made · e6 requested · e7 merged · e8 changed · e9 made

test('PF-U-05 모델의 답은 꼴만 본다', () => {
  const ok = { name: '교육 준비', confidence: 0.8, steps: [
    { name: '팀 꾸리기', events: ['e1', 'e2'] }, { name: '일정 잡기', events: ['e3', 'e4', 'e1'] }, { name: '작업 나눠 맡기', events: ['e5', 'e6', 'e9', 'e99'] },
    { name: '검토 · 병합', events: ['e7'] }, { name: '빈 단계', events: ['e42'] }, { name: '일정 잡기', events: ['e8'] }, { name: '', events: ['e8'] }] }
  const s = F.stepsFromModel(ok, EVENTS)
  assert.deepEqual(s.map((x) => [x.key, x.name, x.events]), [['s1', '팀 꾸리기', ['e1', 'e2']], ['s2', '일정 잡기', ['e3', 'e4', 'e8']], ['s3', '작업 나눠 맡기', ['e5', 'e6', 'e9']], ['s4', '검토 · 병합', ['e7']]])
  assert.equal(F.stepsFromModel({ ...ok, confidence: 0.3 }, EVENTS), null, '확신이 낮음')
  assert.equal(F.stepsFromModel({ steps: [{ name: '하나', events: ['e1'] }] }, EVENTS), null, '단계 하나')
  assert.equal(F.stepsFromModel('{"steps": []}', EVENTS), null)
  assert.equal(F.stepsFromModel({ steps: 'e1' }, EVENTS), null)
  assert.equal(F.stepsFromModel(null, EVENTS), null)
  const long = F.stepsFromModel({ steps: [{ name: '가'.repeat(40), events: ['e1'] }, { name: '나', events: ['e2'] }] }, EVENTS)
  assert.equal(long[0].name.length, F.DEFAULTS.stepMax)
})

test('PF-U-06 흐름: 때 순서 · 되돌아간 길 · 역할 · BPMN', () => {
  const steps = F.stepsFromModel({ steps: [{ name: '팀 꾸리기', events: ['e1', 'e2'] }, { name: '일정 잡기', events: ['e3', 'e4', 'e8'] },
    { name: '작업 나눠 맡기', events: ['e5', 'e6', 'e9'] }, { name: '검토 · 병합', events: ['e7'] }] }, EVENTS)
  const f = F.flowOf(EVENTS, steps, { name: '교육 준비 진행' })
  assert.deepEqual(f.steps.map((s) => [s.name, s.role, s.n]), [['팀 꾸리기', 'owner', 2], ['일정 잡기', 'owner', 3], ['작업 나눠 맡기', 'member', 3], ['검토 · 병합', 'owner', 1]])
  const names = Object.fromEntries(f.steps.map((s) => [s.key, s.name]))
  const ways = f.edges.map((e) => `${names[e.from]}→${names[e.to]}`).sort()
  assert.deepEqual(ways, ['검토 · 병합→일정 잡기', '일정 잡기→작업 나눠 맡기', '작업 나눠 맡기→검토 · 병합', '팀 꾸리기→일정 잡기'].sort())
  assert.equal(names[f.first], '팀 꾸리기')
  assert.equal(names[f.last], '작업 나눠 맡기')
  assert.equal(f.name, '교육 준비 진행')
  for (const n of ['팀 꾸리기', '일정 잡기', '작업 나눠 맡기', '검토 · 병합', '주인', '참여자']) assert.ok(f.xml.includes(n), n)
  assert.ok(f.xml.includes('startEvent') && f.xml.includes('endEvent'))
  assert.ok(f.xmlWide && f.xmlWide !== f.xml, '옆으로 그린 것')
  assert.equal(F.flowOf(EVENTS, [{ key: 's1', name: 'x', events: ['e404'] }]), null)
})

test('PF-U-07 판단 코드에 낱말 목록이 없고, 프롬프트는 스킬 파일에 한국어 · 영어로', async () => {
  const src = fs.readFileSync(new URL('../lib/projectFlow.js', import.meta.url), 'utf8')
  const patterns = [...src.matchAll(/\/\^?\(?[^/\n]{2,}\/[gimsuy]*\.(test|exec)|\.(replace|match)\(\/[^/\n]+\//g)].map((m) => m[0])
  for (const p of patterns) assert.ok(!/[가-힣]/.test(p), `낱말을 맞히는 정규식: ${p}`)
  const sk = await F.flowSkill()
  assert.ok(F.promptOf(sk, 'steps').includes('JSON'))
  withLang('en', () => assert.ok(F.promptOf(sk, 'steps').startsWith('You read the events')))
  assert.equal(sk.rules.minEvents, 6)
})

test('PF-U-08 사건이 maxEvents 개를 넘어도 다시 찾는다 — total · upTo', () => {
  const lists = { milestone: Array.from({ length: 10 }, (_, i) => ({ state: 'changed', at: at(i + 1), actor: { id: OWNER }, subject: `m${i + 1}` })),
    member: [{ state: 'joined', at: at(1, 7), actor: { id: MEMBER } }] }
  const ev = F.collect(lists, { ownerId: OWNER, maxEvents: 4 })
  assert.equal(ev.length, 4)
  assert.equal(ev.total, 11, '자르기 전 전체 수')
  // a flow found when the latest event was m6: m7…m10 came since — 4, more than refreshEvents
  assert.equal(F.newSince(ev, at(6)), 4)
  assert.equal(F.stale(Object.assign(ev, {}), { flow: { count: 7, upTo: at(6) } }, { ...F.DEFAULTS, minSources: 1, minEvents: 4 }), true)
  assert.equal(F.stale(ev, { flow: { count: 9, upTo: at(8) } }, { ...F.DEFAULTS, minSources: 1, minEvents: 4 }), false, '두 개 뒤면 아직')
  // a row from before upTo was kept: the totals (11 - 4 = 7)
  assert.equal(F.newSince(ev, null, 4), 7)
  assert.equal(F.sigOf(ev), `11:${at(10)}`)
})

test('PF-U-09 사람 이름은 모델에 가지 않는다 — 대상 글 속 이름은 역할로', () => {
  const ev = F.collect({
    milestone: [{ state: 'changed', at: at(2), actor: { id: MEMBER, name: '서하린' }, subject: '서하린 님이 마일스톤을 고쳤어요: 2차 실습' }],
    fork: [{ state: 'made', at: at(3), actor: { id: MEMBER }, subject: '서하린의 작업본' }, { state: 'merged', at: at(4), actor: { id: OWNER }, subject: '정하윤 님이 합친 서하린의 작업본' }],
    member: [{ state: 'joined', at: at(1), actor: { id: 'x' }, subject: '김 가' }],
  }, { ownerId: OWNER })
  const masked = F.maskNames(ev, [{ name: '정하윤', role: 'owner' }, { name: '서하린', role: 'member' }, { name: '김', role: 'member' }])
  assert.deepEqual(masked.map((e) => e.subject), ['김 가', '참여자 님이 마일스톤을 고쳤어요: 2차 실습', '참여자의 작업본', '주인 님이 합친 참여자의 작업본'])
  assert.equal(masked.total, ev.total)
  for (const e of masked) for (const n of ['서하린', '정하윤']) assert.ok(!F.eventLine(e).includes(n), F.eventLine(e))
  assert.equal(F.maskNames(ev, []).length, ev.length, '아는 이름이 없어도 그대로')
})
