// 프로젝트 마일스톤(lib/projectMilestones.js · 화면의 날 src/milestones.js · 방 판정 lib/roomRules.js · 앞단 계획 lib/turnPlan.js) — DB · 모델 없이.
// 스펙 openspec/changes/project-milestones (project-room 「프로젝트 마일스톤」), 설계 design.md.
//   PMS-U-01 날짜 꼴: 있는 날만(2026-02-30 아님), 요일, 「12. 18.(금)」 · 해가 다르면 해 · 영어 「Dec 18 (Fri)」, 기간
//   PMS-U-02 상태: 지남 · 오늘 · 진행 중(기간) · 곧(soonDays 안) · 나중, 남은 날
//   PMS-U-03 저장 모양: 날짜가 아니면 버림, 끝날이 첫날 앞이면 끝날만 버림, 같은 날 같은 이름은 하나, 날짜순, 넘치면 지난 · 고정 아닌 것부터
//   PMS-U-04 모델의 답은 꼴만 본다: 확신 기준, 보여 준 메시지 · 메일만 근거(m3 · mail), 목록의 번호(k1)만 고침 · 뺌, 없는 번호는 버림
//   PMS-U-05 고치기: 모델은 고정 항목을 고치거나 빼지 못함, 사람의 말은 고정 항목도 바꾸고 고정함, 날짜를 옮기면 기간의 길이를 지킴, 같은 것은 두 번 넣지 않음
//   PMS-U-06 바뀐 것(diff) · 칩의 글 · 되돌리기(undoOn — 그 뒤에 바뀐 것은 그대로)
//   PMS-U-07 방 판정 보기에 milestone(계획과 함께 읽을 때만), 0.7 에서 따름, 앞단 계획은 프로젝트 방에서 dates 를 답함
//   PMS-U-08 판단 코드에 낱말 목록 · 날짜 말을 맞히는 정규식이 없고, 프롬프트는 스킬 파일에 한국어 · 영어로
//   PMS-U-09 화면(src/milestones.js): 날 · 기간 끝 · 배지(오늘 · 진행 중 · 내일 · D-3 · 지남) · 접은 목록(지난 것은 세어 접고 앞의 몇 개)
//   PMS-U-10 (2026-12-07 milestone-end-date-edit) 누가 고치나: 주인은 모두, 함께하는 사람은 자기가 넣은 것만(createdBy) — AI 가 찾은 것 · 주인이 넣은 것은
//            주인만 · 넣은 사람은 꼴(uuid)만 남김 · 고친 칩의 글(이름만 · 날만 · 둘 다) · 사람이 고친 것은 고정 · 끝날을 비우면 하루짜리
//   cd server && node --test test/projectMilestones.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

process.env.PRO_JUDGE_URL = 'http://127.0.0.1:9/judge'
process.env.PRO_JUDGE_LLM = '0'
const M = await import('../lib/projectMilestones.js')
const R = await import('../lib/roomRules.js')
const TP = await import('../lib/turnPlan.js')
const UI = await import('../../src/milestones.js')
const { withLang } = await import('../lib/lang.js')
const { pool } = await import('../lib/supa.js')
after(async () => { await pool.end().catch(() => {}) })

const MID = '11111111-2222-4333-8444-555555555555'
const MID2 = '11111111-2222-4333-8444-666666666666'
const ACT = '99999999-2222-4333-8444-555555555555'
const it = (o) => ({ id: o.id || 'a0000001', title: '사내 교육 1차', date: '2026-12-18', kind: 'event', by: 'assistant', ...o })

test('PMS-U-01 날짜 꼴: 있는 날만, 요일, 「12. 18.(금)」 · 해가 다르면 해 · 영어, 기간', () => {
  assert.ok(M.isDay('2026-12-18'))
  for (const bad of ['2026-02-30', '2026-13-01', '26-12-18', '2026/12/18', '다음 주 금요일', '', null, '1999-12-31', '2026-12-18T00:00']) assert.ok(!M.isDay(bad), String(bad))
  assert.equal(M.weekday('2026-12-18'), '금')
  assert.equal(M.weekday('2026-12-06'), '일')
  assert.equal(M.dayLabel('2026-12-18', { now: '2026-12-06', en: false }), '12. 18.(금)')
  assert.equal(M.dayLabel('2027-03-18', { now: '2026-12-06', en: false }), '2027. 3. 18.(목)')
  assert.equal(M.dayLabel('2026-12-18', { now: '2026-12-06', en: true }), 'Dec 18 (Fri)')
  assert.equal(M.spanLabel({ date: '2026-12-18', end: '2026-12-20' }, { now: '2026-12-06', en: false }), '12. 18.(금) ~ 12. 20.(일)')
  assert.equal(M.addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(M.daysBetween('2026-12-06', '2026-12-18'), 12)
  // (the company's day: a moment just after midnight in Seoul is already the next day there)
  assert.equal(M.dayOf(Date.parse('2026-12-06T15:30:00Z'), 'Asia/Seoul'), '2026-12-07')
})

test('PMS-U-02 상태: 지남 · 오늘 · 진행 중 · 곧 · 나중', () => {
  const now = '2026-12-06'
  assert.deepEqual(M.statusOf({ date: '2026-12-05' }, now), { status: 'past', days: -1 })
  assert.deepEqual(M.statusOf({ date: '2026-12-06' }, now), { status: 'today', days: 0 })
  assert.deepEqual(M.statusOf({ date: '2026-12-04', end: '2026-12-08' }, now), { status: 'today', days: -2 }, '기간이 오늘을 지나는 중')
  assert.deepEqual(M.statusOf({ date: '2026-12-13' }, now), { status: 'soon', days: 7 })
  assert.deepEqual(M.statusOf({ date: '2026-12-14' }, now), { status: 'later', days: 8 })
  assert.equal(M.statusOf({ date: '2026-12-10' }, now, 3).status, 'later', 'soonDays 는 스킬의 것')
})

test('PMS-U-03 저장 모양: 날짜가 아니면 버림 · 끝날 · 같은 것은 하나 · 날짜순 · 넘치면 지난 고정 아닌 것부터', () => {
  const n = M.normalize({ items: [
    it({ id: 'a0000003', title: '결과 보고', date: '2027-03-20' }),
    it({ id: 'a0000001', title: '사내 교육 1차', date: '2026-12-18', end: '2026-12-20' }),
    it({ id: 'a0000002', title: '사내 교육 1차', date: '2026-12-18' }),
    { id: 'a0000004', title: '날짜 없음', date: '다음 주' },
    { id: 'a0000005', title: '', date: '2026-12-01' },
    it({ id: 'a0000006', title: '거꾸로', date: '2026-12-10', end: '2026-12-09' }),
    it({ id: 'a0000007', title: '  여러    칸  ', date: '2026-12-11', from: { messageId: MID, text: 'x' }, confidence: 1.7 }),
    it({ id: 'a0000008', title: '근거가 이상함', date: '2026-12-12', from: { messageId: 'not-a-uuid' } }),
  ] })
  assert.deepEqual(n.items.map((x) => x.title), ['거꾸로', '여러 칸', '근거가 이상함', '사내 교육 1차', '결과 보고'])
  assert.equal(n.items.find((x) => x.title === '거꾸로').end, undefined, '끝날이 첫날 앞이면 끝날만 버린다')
  assert.equal(n.items.find((x) => x.title === '사내 교육 1차').end, '2026-12-20')
  assert.equal(n.items.find((x) => x.title === '여러 칸').confidence, 1)
  assert.deepEqual(n.items.find((x) => x.title === '여러 칸').from, { messageId: MID, text: 'x' })
  assert.equal(n.items.find((x) => x.title === '근거가 이상함').from, undefined)
  const many = M.normalize({ items: [it({ id: 'b0000000', title: '고정된 옛 일', date: '2026-01-01', pinned: true }),
    ...Array.from({ length: 31 }, (_, i) => it({ id: `c${String(i).padStart(7, '0')}`, title: `일 ${i}`, date: M.addDays('2026-02-01', i) }))] })
  assert.equal(many.items.length, 30)
  assert.ok(many.items.some((x) => x.title === '고정된 옛 일'), '고정한 것은 남는다')
  assert.ok(!many.items.some((x) => x.title === '일 0') && !many.items.some((x) => x.title === '일 1'), '가장 이른 고정 아닌 것부터 빠진다')
})

test('PMS-U-04 모델의 답은 꼴만: 확신 · 근거 · 번호', () => {
  const refs = new Map([['m1', { messageId: MID, text: '교육은 12월 18일부터' }], ['mail', { mail: ACT, text: '교육 안내' }]])
  const keys = new Map([['k1', 'a0000001'], ['k2', 'a0000002']])
  const o = M.opsFromModel({
    milestones: [
      { title: '사내 교육 1차', date: '2026-12-18', end: '2026-12-20', kind: 'event', from: 'mail', confidence: 0.92 },
      { title: '교재 초안 마감', date: '2026-12-11', end: null, kind: 'due', from: 'm1', confidence: 0.8 },
      { title: '애매한 것', date: '2026-12-25', from: 'm1', confidence: 0.3 },
      { title: '날짜 말만', date: '다음 주 금요일', confidence: 0.9 },
      { title: '없는 근거', date: '2026-12-24', from: 'm9', confidence: 0.9 },
      { title: '이상한 종류', date: '2026-12-26', kind: 'party' },
    ],
    change: [{ id: 'k2', date: '2026-12-19', confidence: 0.9 }, { id: 'k7', date: '2026-12-19' }, { id: 'k1', confidence: 0.9 }, { id: 'k1', date: '2026-12-21', confidence: 0.2 }],
    remove: [{ id: 'k1', confidence: 0.95 }, { id: 'zz' }],
  }, { keys, refs, min: 0.6 })
  assert.deepEqual(o.add.map((x) => x.title), ['사내 교육 1차', '교재 초안 마감', '없는 근거', '이상한 종류'])
  assert.deepEqual(o.add[0].from, { mail: ACT, text: '교육 안내' })
  assert.deepEqual(o.add[1].from, { messageId: MID, text: '교육은 12월 18일부터' })
  assert.equal(o.add[2].from, undefined, '보여 주지 않은 메시지는 근거가 아니다')
  assert.equal(o.add[3].kind, 'event')
  assert.deepEqual(o.change, [{ id: 'a0000002', date: '2026-12-19' }], '없는 번호 · 바꿀 칸 없음 · 낮은 확신은 버린다')
  assert.deepEqual(o.remove, [{ id: 'a0000001' }])
  assert.equal(o.work, false)
  assert.equal(M.opsFromModel({ none: true, work: true }).none, true)
  assert.deepEqual(M.opsFromModel('not json'), { add: [], change: [], remove: [], work: false, none: false })
})

test('PMS-U-05 고치기: 모델은 고정 항목을 못 고침, 사람의 말은 고치고 고정, 기간 길이를 지킴, 같은 것은 한 번', () => {
  const base = M.normalize({ items: [it({ id: 'a0000001', title: '사내 교육 1차', date: '2026-12-18', end: '2026-12-20' }), it({ id: 'a0000002', title: '결과 보고', date: '2027-03-20', pinned: true, by: 'person' })] })
  const byModel = M.applyOps(base, { change: [{ id: 'a0000002', date: '2027-03-23' }, { id: 'a0000001', date: '2026-12-19' }], remove: [{ id: 'a0000002' }],
    add: [{ title: '사내 교육 1차', date: '2026-12-19' }, { title: '교재 초안 마감', date: '2026-12-11', kind: 'due' }] })
  const r = byModel.items.find((x) => x.id === 'a0000002')
  assert.equal(r?.date, '2027-03-20', '고정 항목은 모델이 옮기지도 빼지도 않는다')
  const edu = byModel.items.find((x) => x.id === 'a0000001')
  assert.deepEqual([edu.date, edu.end], ['2026-12-19', '2026-12-21'], '「하루 미뤄」는 기간의 끝날도 함께')
  assert.equal(byModel.items.filter((x) => x.title === '사내 교육 1차').length, 1, '옮긴 뒤의 같은 날 같은 이름은 다시 넣지 않는다')
  assert.equal(byModel.items.find((x) => x.title === '교재 초안 마감').by, 'assistant')
  const byPerson = M.applyOps(base, { change: [{ id: 'a0000002', date: '2027-03-23' }], add: [{ title: '중간 점검', date: '2027-01-15' }] }, { person: true })
  assert.equal(byPerson.items.find((x) => x.id === 'a0000002').date, '2027-03-23', '사람의 말은 고정 항목도 옮긴다')
  const added = byPerson.items.find((x) => x.title === '중간 점검')
  assert.ok(added.pinned && added.by === 'person', '사람이 넣은 것은 고정')
  assert.deepEqual(M.applyOps(base, { change: [{ id: 'a0000001', end: null }] }, { person: true }).items.find((x) => x.id === 'a0000001').end, undefined, '끝날을 지우라는 말')
  assert.equal(M.applyOps(base, { remove: [{ id: 'a0000002' }] }, { person: true }).items.length, 1, '사람은 고정 항목도 뺀다')
})

test('PMS-U-06 바뀐 것 · 칩의 글 · 되돌리기', () => withLang('ko', () => {
  const a = M.normalize({ items: [it({ id: 'a0000001', title: '사내 교육 1차', date: '2026-12-18', end: '2026-12-20' }), it({ id: 'a0000002', title: '결과 보고', date: '2027-03-20' })] })
  const b = M.applyOps(a, { change: [{ id: 'a0000002', date: '2027-03-23' }], add: [{ title: '교재 초안 마감', date: '2026-12-11', kind: 'due' }], remove: [{ id: 'a0000001' }] }, { person: true })
  const d = M.diff(a, b)
  assert.deepEqual([d.added.length, d.removed.length, d.changed.length], [1, 1, 1])
  assert.ok(M.changed(d))
  assert.ok(!M.changed(M.diff(a, a)))
  assert.equal(M.changeText(d, { now: '2026-12-06' }), '마일스톤에 넣었어요: 12. 11.(금) 교재 초안 마감 외 2개')
  assert.equal(M.changeText({ added: [], removed: [], changed: [d.changed[0]] }, { now: '2026-12-06' }), '마일스톤을 옮겼어요: 결과 보고 2027. 3. 20.(토) → 2027. 3. 23.(화)')
  assert.equal(M.changeText({ added: [], removed: [a.items[0]], changed: [] }, { now: '2026-12-06' }), '마일스톤에서 뺐어요: 12. 18.(금) ~ 12. 20.(일) 사내 교육 1차')
  assert.equal(M.changeText(M.diff(null, a), { kind: 'fill', now: '2026-12-06' }), '마일스톤을 채웠어요: 12. 18.(금) ~ 12. 20.(일) 사내 교육 1차 외 1개')
  assert.equal(M.changeText(M.diff(null, M.emptyList()), { kind: 'fill' }), '', '찾은 것이 없으면 칩도 없다')
  // a change taken back, with a later change on top: only what it did goes back
  const later = M.applyOps(b, { add: [{ title: '오픈', date: '2027-04-01' }] }, { person: true })
  const back = M.undoOn(later, d)
  assert.deepEqual(back.items.map((x) => `${x.date} ${x.title}`), ['2026-12-18 사내 교육 1차', '2027-03-20 결과 보고', '2027-04-01 오픈'])
  // (what it changed was moved again since: left as it is now)
  const moved = M.applyOps(b, { change: [{ id: 'a0000002', date: '2027-03-30' }] }, { person: true })
  assert.equal(M.undoOn(moved, d).items.find((x) => x.id === 'a0000002').date, '2027-03-30')
  assert.ok(withLang('en', () => M.changeText(d, { now: '2026-12-06' })).startsWith('Added to the milestones: Dec 11 (Fri)'))
}))

test('PMS-U-07 방 판정 보기 milestone · 0.7 · 앞단 계획의 dates', () => withLang('ko', () => {
  assert.deepEqual(R.roomOptions(null, { plan: true }).map((o) => o.key), ['set_rule', 'plan', 'milestone', 'other'])
  assert.deepEqual(R.roomOptions(null).map((o) => o.key), ['set_rule', 'other'], '계획 없이 읽으면(프로젝트 밖) 보기에 없다')
  assert.match(R.roomOptions(null, { plan: true }).find((o) => o.key === 'milestone').label, /마일스톤/)
  assert.match(withLang('en', () => R.roomOptions(null, { plan: true }).find((o) => o.key === 'milestone').label), /milestones/)
  assert.equal(R.roomPick({ milestone: 0.82, other: 0.1 }, { plan: true }), 'milestone')
  assert.equal(R.roomPick({ milestone: 0.6, other: 0.3 }, { plan: true }), 'other', '0.7 아래면 평소 길')
  assert.equal(R.roomPick({ milestone: 0.9 }, { plan: false }), 'other', '프로젝트 방이 아니면 보기에 없다')
  const project = TP.frontMessages({ text: '교육은 다음 주 금요일부터예요', project: true })
  assert.match(project[0].content, /"dates": true\|false/)
  assert.ok(!TP.frontMessages({ text: 'x' })[0].content.includes('dates'), '프로젝트가 아니면 묻지 않는다')
  assert.equal(TP.readPlan(JSON.stringify({ understood: '알겠어요', steps: ['a'], dates: true })).dates, true)
  assert.equal(TP.readPlan(JSON.stringify({ understood: '알겠어요', steps: ['a'], dates: 'yes' })).dates, undefined)
}))

test('PMS-U-08 판단 코드에 낱말 목록이 없고, 프롬프트는 스킬 파일에 한국어 · 영어로', async () => {
  const src = fs.readFileSync(new URL('../lib/projectMilestones.js', import.meta.url), 'utf8')
  // (the only patterns: a date's form YYYY-MM-DD, a UUID, our own 8-hex ids — never words such as 「까지」 · 「마감」 · 「다음 주」)
  const patterns = [...src.matchAll(/\/\^?\(?[^/\n]{2,}\/[gimsuy]*\.test|\/\^[^/\n]+\$\/[gimsuy]*/g)].map((m) => m[0])
  for (const p of patterns) assert.ok(!/[가-힣]/.test(p), `낱말을 맞히는 정규식: ${p}`)
  for (const w of ['까지', '마감일', '다음 주', '모레', 'deadline|', 'due date']) assert.ok(!src.includes(`'${w}'`) && !src.includes(`/${w}`), w)
  const sk = await M.milestoneSkill()
  assert.equal(sk.name, 'project-milestones')
  for (const p of ['fill', 'fill-en', 'update', 'update-en', 'say', 'say-en']) assert.ok(sk.prompts[p]?.length > 300, p)
  for (const k of ['everyTurns', 'minConfidence', 'soonDays', 'keepRows', 'max']) assert.ok(k in sk.rules, k)
})

test('PMS-U-09 화면의 날: 날(해는 따로) · 기간 끝 · 배지 · 접은 목록', () => {
  const today = '2026-12-06'
  assert.equal(UI.dayLabel('2026-12-18', { today }), '12. 18.(금)')
  assert.equal(UI.dayLabel('2027-01-05', { today }), '2027. 1. 5.(화)')
  assert.equal(UI.dayLabel('2026-12-18', { today, en: true }), 'Dec 18 (Fri)')
  // 해가 다른 날은 해를 따로(패널은 해를 날 위 작은 줄에 — 날 칸이 좁아 「2027. 1. 15.(금)」 이 이름을 덮던 것), 이어 붙이면 같은 글
  assert.deepEqual(UI.dayParts('2027-01-15', { today }), { year: '2027. ', main: '1. 15.(금)' })
  assert.deepEqual(UI.dayParts('2026-12-18', { today }), { year: '', main: '12. 18.(금)' })
  assert.deepEqual(UI.dayParts('2027-01-15', { today, en: true }), { year: '2027', main: 'Jan 15 (Fri)' })
  for (const d of ['2026-12-18', '2027-01-15']) { const p = UI.dayParts(d, { today }); assert.equal(p.year + p.main, UI.dayLabel(d, { today })) }
  assert.equal(UI.endLabel({ date: '2026-12-18', end: '2026-12-20' }, { today }), '~ 20.(일)')
  assert.equal(UI.endLabel({ date: '2026-12-30', end: '2027-01-02' }, { today }), '~ 2027. 1. 2.(토)')
  assert.equal(UI.endLabel({ date: '2026-12-18' }, { today }), '')
  assert.equal(UI.badgeOf({ date: '2026-12-06' }, today), '오늘')
  assert.equal(UI.badgeOf({ date: '2026-12-04', end: '2026-12-08' }, today), '진행 중')
  assert.equal(UI.badgeOf({ date: '2026-12-07' }, today), '내일')
  assert.equal(UI.badgeOf({ date: '2026-12-09' }, today), 'D-3')
  assert.equal(UI.badgeOf({ date: '2026-12-01' }, today), '지남')
  assert.equal(UI.badgeOf({ date: '2026-12-09' }, today, 7, true), 'D-3')
  const items = [{ date: '2026-12-01', title: 'a' }, { date: '2026-12-03', title: 'b' }, { date: '2026-12-06', title: 'c' }, { date: '2026-12-09', title: 'd' },
    { date: '2026-12-20', title: 'e' }, { date: '2027-01-10', title: 'f' }, { date: '2027-02-10', title: 'g' }]
  const folded = UI.shownRows(items, { today, max: 4 })
  assert.deepEqual([folded.rows.map((x) => x.title), folded.past, folded.more], [['c', 'd', 'e', 'f'], 2, 1])
  assert.deepEqual(UI.shownRows(items, { today, open: true }).rows.map((x) => x.title), ['a', 'b', 'c', 'd', 'e', 'f', 'g'])
  assert.equal(UI.statusOf({ date: '2026-12-13' }, today).status, 'soon')
})

test('PMS-U-10 누가 고치나 · 고친 칩의 글 · 넣은 사람은 남고 고친 것은 고정', () => withLang('ko', () => {
  const OWNER = '11111111-1111-4111-8111-111111111111', MEMBER = '22222222-2222-4222-8222-222222222222', OTHER = '33333333-3333-4333-8333-333333333333'
  const ai = it({ id: 'a0000001' })
  const owners = it({ id: 'a0000002', title: '1차', by: 'person', pinned: true, createdBy: OWNER })
  const theirs = it({ id: 'a0000003', title: '2차', date: '2026-12-21', by: 'person', pinned: true, createdBy: MEMBER })
  for (const x of [ai, owners, theirs]) assert.equal(M.mayChange(x, { userId: OWNER, isOwner: true }), true, `주인은 ${x.title}`)
  assert.deepEqual([ai, owners, theirs].map((x) => M.mayChange(x, { userId: MEMBER })), [false, false, true], '함께하는 사람은 자기가 넣은 것만')
  assert.deepEqual([ai, owners, theirs].map((x) => M.mayChange(x, { userId: OTHER })), [false, false, false])
  assert.equal(M.mayChange(theirs, {}), false, '누군지 모르면 아니다')
  // 넣은 사람은 uuid 꼴만 남는다
  assert.equal(M.normItem(theirs).createdBy, MEMBER)
  assert.equal(M.normItem({ ...theirs, createdBy: 'someone' }).createdBy, undefined)
  // 패널에서 고치기: 끝날을 넣고(기간), 이름을 바꾸고, 끝날을 비움
  const list = M.normalize({ items: [ai, theirs] })
  const ranged = M.applyOps(list, { change: [{ id: theirs.id, title: '2차', date: '2026-12-21', end: '2026-12-23' }] }, { person: true })
  const d1 = M.diff(list, ranged)
  assert.equal(d1.changed.length, 1)
  assert.equal(M.changeText(d1, { kind: 'edit', now: '2026-12-07' }), '마일스톤을 고쳤어요: 2차 12. 21.(월) → 12. 21.(월) ~ 12. 23.(수)')
  const after = ranged.items.find((x) => x.id === theirs.id)
  assert.deepEqual([after.end, after.pinned, after.by, after.createdBy], ['2026-12-23', true, 'person', MEMBER], '고친 것은 고정, 넣은 사람은 그대로')
  const renamed = M.applyOps(ranged, { change: [{ id: theirs.id, title: '2차 교육', date: '2026-12-21', end: '2026-12-23' }] }, { person: true })
  assert.equal(M.changeText(M.diff(ranged, renamed), { kind: 'edit', now: '2026-12-07' }), '마일스톤을 고쳤어요: 2차 → 2차 교육 (12. 21.(월) ~ 12. 23.(수))')
  const both = M.applyOps(renamed, { change: [{ id: theirs.id, title: '2차 실습', date: '2026-12-22', end: null }] }, { person: true })
  assert.equal(M.changeText(M.diff(renamed, both), { kind: 'edit', now: '2026-12-07' }), '마일스톤을 고쳤어요: 2차 교육 12. 21.(월) ~ 12. 23.(수) → 2차 실습 12. 22.(화)')
  assert.equal(both.items.find((x) => x.id === theirs.id).end, undefined, '끝날을 비우면 하루짜리')
  const same = M.applyOps(both, { change: [{ id: theirs.id, title: '2차 실습', date: '2026-12-22', end: '2026-12-22' }] }, { person: true })
  assert.equal(M.changed(M.diff(both, same)), false, '끝날 = 시작날은 하루짜리 — 바뀐 것 없음')
  assert.ok(withLang('en', () => M.changeText(d1, { kind: 'edit', now: '2026-12-07' })).startsWith('Changed a milestone: 2차 Dec 21 (Mon) → Dec 21 (Mon) ~ Dec 23 (Wed)'))
  // 바뀐 기록에는 한 사람(who) — uuid 일 때만. 주인이 아니면 그 이름이 글의 앞에
  const log = M.logOf(d1, { kind: 'edit', by: 'person', who: MEMBER, from: { messageId: MID } })
  assert.deepEqual([log.kind, log.byKind, log.byUser, log.fromMessageId], ['edit', 'person', MEMBER, MID])
  assert.ok(log.summary.startsWith('마일스톤을 고쳤어요: '), log.summary)
  assert.equal(M.logOf(d1, { kind: 'edit', by: 'person', who: 'x' }).byUser, null)
  assert.ok(M.logOf(d1, { kind: 'edit', by: 'person', who: MEMBER, name: '서하린' }).summary.startsWith('서하린 님이 마일스톤을 고쳤어요: '))
}))

test('PMS-U-11 항목의 id: 옛 8자도 행의 uuid 도 그대로, 그 밖의 것은 새 uuid', () => {
  assert.equal(M.normItem(it({ id: 'a0000001' })).id, 'a0000001')
  assert.equal(M.normItem(it({ id: MID2 })).id, MID2)
  const made = M.normItem(it({ id: 'k1' })).id
  assert.match(made, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[0-9a-f]{4}-[0-9a-f]{12}$/)
  const list = M.normalize({ items: [it({ id: MID2, title: '새 것', date: '2026-12-20' }), it({ id: 'a0000001' })] })
  assert.deepEqual(M.applyOps(list, { change: [{ id: MID2, date: '2026-12-21' }], remove: [{ id: 'a0000001' }] }, { person: true }).items.map((x) => [x.id, x.date]), [[MID2, '2026-12-21']])
})
