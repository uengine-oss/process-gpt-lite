// 프로젝트 목표(lib/projectGoals.js) — 순수 함수만, DB · 모델 없이.  change project-goals-alignment
//   PG-U-01 단계: 아래에서부터 체크가 모두 done 인 단계의 수 — 위가 다 됐어도 아래가 비면 오르지 않음, proposed 는 세지 않음, 체크 없는 단계는 이르지 않은 것
//   PG-U-02 다음 마일스톤: 지난 것 · 끝난 것 · 목표 단계 없는 것은 건너뜀, 갖춤 · 남음 · 멈춤(stuckDays 는 날짜로) · 목표 단계가 없으면 none
//   PG-U-03 저장 모양: 꼴이 아닌 것은 버림(근거 없는 proposed 는 open, 없는 줄 · 단계 번호 · 글로 쓴 숫자), id 는 하나씩, 다시 읽어도 같음
//   PG-U-04 확인 · 아니에요 · 직접 체크 · 풀기: 단계가 오르고 내림(leveled), 아니라고 한 근거는 다시 제안하지 않음, 할 것이 없으면 409
//   PG-U-05 KPI 의 지금 값: 제안 → 확인하면 값과 근거, 아니라고 하면 그대로
//   PG-U-06 제안 얹기: 그사이 사람이 바꾼 것은 그대로, 열린 것만, 다시 열기(reopen)는 확인된 체크에만
//   PG-U-07 사람의 문서(PUT): 있던 체크의 상태는 문서로 못 바꿈, 새 체크는 근거와 함께 proposed, 400 들
//   PG-U-08 모델의 초안: 보여 준 번호만 · 인용은 그 자료에 있을 때만 · done 은 없음 · 빠진 단계는 채움 · 꼴이 아니면 null
//   PG-U-09 모델의 고치기 답: 보여 준 번호 · 확신 기준 · 숫자만
//   PG-U-10 되돌리기: 그 변경만, 그 뒤에 바뀐 것은 그대로 — 저장을 거쳐 열쇠 순서가 바뀐 JSON 이어도
//   PG-U-11 보이는 것: 퍼센트 없음, 읽는 사람의 언어로 단계 이름, 아니라고 한 근거는 내보내지 않음
//   PG-U-13 함께하는 사람에게: 메일을 가리키는 근거는 어디에 있든 구절 없이 ownerOnly, 메시지의 근거는 그대로, 받은 것은 바꾸지 않음
//   PG-U-12 판단 코드에 낱말 규칙이 없고 프롬프트는 스킬 파일에 한국어 · 영어로, 인터뷰 답
//   cd server && node --test test/projectGoals.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const G = await import('../lib/projectGoals.js')
const PMS = await import('../lib/projectMilestones.js')
const { withLang } = await import('../lib/lang.js')
const { pool } = await import('../lib/supa.js')
after(async () => { await pool.end().catch(() => {}) })
const { rules: R, prompts } = (await import('../lib/skillPack.js')).readSkillDir(new URL('../../skills/project-goals', import.meta.url).pathname)

const M1 = '11111111-2222-4333-8444-555555555555', M2 = '11111111-2222-4333-8444-666666666666', MAIL = '99999999-2222-4333-8444-555555555555', ME = '77777777-2222-4333-8444-555555555555'
const OLD = '2026-12-01T03:00:00.000Z', NOW = '2026-12-26T03:00:00.000Z', TODAY = '2026-12-26'
const id = (n) => n.toString(16).padStart(8, '0')
const ev = (messageId = M1, text = '범위에 동의했어요') => ({ messageId, text })
let n = 0
const ck = (state = 'open', o = {}) => ({ id: id(0xc0000000 + ++n), text: `체크 ${n}`, state, by: 'assistant', at: OLD, ...(state === 'done' ? { manual: true } : state === 'proposed' ? { evidence: ev() } : {}), ...o })
const wire = (w, key, ...levels) => ({ id: id(w), key, view: 'customer', title: key, levels: levels.map((checks, i) => ({ id: id(w * 16 + i + 1), name: `단계 ${i + 1}`, checks })) })
const doc = (o) => G.normalize({ goals: [], wires: [], targets: {}, ...o })
const thrown = (fn) => { try { fn(); return 'ok' } catch (e) { return `${e.status} ${e.code || ''}`.trim() } }

test('PG-U-01 단계', () => {
  const lv = (...l) => G.levelOf(wire(1, 'work', ...l))
  assert.equal(lv([ck('done'), ck('done')], [ck('done')], [ck()]), 2)
  assert.equal(lv([ck('done'), ck()], [ck('done')], [ck('done')]), 0, '아래가 비면 위는 세지 않는다')
  assert.equal(lv([ck('proposed')]), 0, '제안은 단계를 올리지 않는다')
  assert.equal(lv([ck('done')], [], [ck('done')]), 1)
  assert.equal(lv([ck('done')], [ck('done')]), 2)
})

test('PG-U-02 다음 마일스톤', () => {
  const ms = [{ id: id(1), title: '지난 것', date: '2026-12-20', kind: 'due' }, { id: id(2), title: '끝난 것', date: '2026-12-27', done: true, kind: 'due' },
    { id: id(3), title: '목표 단계 없음', date: '2026-12-28', kind: 'due' }, { id: id(4), title: '시범', date: '2027-01-10', kind: 'due' }, { id: id(5), title: '나중', date: '2027-02-10', kind: 'due' }]
  const met = wire(10, 'opportunity', [ck('done')], [ck()]), stuck = wire(11, 'work', [ck()], [ck()]), left = wire(12, 'team', [ck('open', { at: '2026-12-20T03:00:00Z' })], [ck()]), none = wire(13, 'way', [ck()])
  const t = { [met.id]: 1, [stuck.id]: 1, [left.id]: 2 }
  const d = doc({ wires: [met, stuck, left, none], targets: { [id(1)]: t, [id(2)]: t, [id(4)]: t, [id(5)]: t } })
  const x = G.nextOf(d, ms, { today: TODAY, stuckDays: 7 })
  assert.equal(x.milestone.title, '시범')
  assert.deepEqual(x.counts, { met: 1, left: 1, stuck: 1 })
  assert.deepEqual(x.wires.map((w) => [w.want, w.status]), [[1, 'met'], [1, 'stuck'], [2, 'left'], [null, 'none']])
  // exactly stuckDays days is stuck, a day less is not; a new proposal is movement
  const at = (day) => G.wireStatus(wire(14, 'work', [ck('open', { at: `${day}T03:00:00Z` })]), 1, { today: TODAY, stuckDays: 7 })
  assert.deepEqual([at('2026-12-19'), at('2026-12-20')], ['stuck', 'left'])
  assert.equal(G.nextOf(doc({ wires: [met] }), ms, { today: TODAY }), null)
})

test('PG-U-03 저장 모양', () => {
  const w = wire(20, 'work', [ck('proposed', { evidence: { messageId: 'nope', text: 'x' } }), ck('done', { manual: false, evidence: { mail: MAIL, text: 'a'.repeat(300) } }), { text: '' }, { id: 'zz', text: ' 새   체크 ', state: 'whatever' }])
  const d = doc({ goals: [{ title: '목표', wire: 'nowhere', milestone: 'x', kpi: { name: '걸리는 날', unit: '일', base: '10', target: 3, now: 5, nowAt: OLD, nowFrom: ev() } }, { title: ' ' }, { id: id(9), title: '둘', wire: w.id }],
    wires: [w, { ...w }, wire(21, 'custom', [ck()]), wire(22, 'custom', [ck()]), { key: 'work', title: 'x', levels: [] }, null], targets: { [id(5)]: { [w.id]: 1, [id(21)]: 9, [id(22)]: 1.5 }, bad: { [w.id]: 1 } } })
  assert.deepEqual(d.wires.map((x) => x.key), ['work', 'custom', 'custom'], '표의 줄은 하나씩')
  const [a, b, c] = d.wires[0].levels[0].checks
  assert.deepEqual([a.state, a.evidence], ['open', undefined])
  assert.deepEqual([b.state, b.evidence.mail, b.evidence.text.length, b.manual], ['done', MAIL, 160, undefined])
  assert.match(c.id, /^[0-9a-f]{8}$/); assert.equal(c.text, '새 체크')
  assert.deepEqual(d.goals.map((g) => [g.title, g.wire, g.milestone]), [['목표', null, null], ['둘', w.id, null]])
  assert.deepEqual([d.goals[0].kpi.base, d.goals[0].kpi.target, d.goals[0].kpi.now], [null, 3, 5])
  assert.deepEqual(d.targets, { [id(5)]: { [w.id]: 1 } })
  assert.deepEqual(G.normalize(JSON.parse(JSON.stringify(d))), d, '다시 읽어도 같다')
  assert.deepEqual(G.normalize('garbage'), { v: 1, goals: [], wires: [], targets: {} })
})

test('PG-U-04 확인 · 아니에요 · 직접 체크 · 풀기', () => {
  const p = ck('proposed'), o = ck(), d = doc({ wires: [wire(30, 'work', [ck('done')], [p, o], [ck('done')])] })
  const a = G.actOnCheck(d, p.id, 'confirm', { userId: ME, at: NOW })
  assert.deepEqual([a.check.state, a.check.evidence.messageId, a.check.manual, a.check.who, a.check.at, a.leveled], ['done', M1, undefined, ME, NOW, null])
  assert.equal(d.wires[0].levels[1].checks[0].state, 'proposed', '받은 것은 그대로')
  const b = G.actOnCheck(a.doc, o.id, 'check', { userId: ME, at: NOW })
  assert.deepEqual([b.check.manual, b.check.evidence, b.leveled], [true, undefined, { wire: id(30), from: 1, to: 3 }])
  const c = G.actOnCheck(b.doc, p.id, 'uncheck', { userId: ME, at: NOW })
  assert.deepEqual([c.check.state, c.check.evidence, c.check.rejected, c.leveled], ['open', undefined, [M1], { wire: id(30), from: 3, to: 1 }])
  const r = G.actOnCheck(d, p.id, 'reject', { userId: ME, at: NOW }).doc
  assert.equal(G.propose(r, { checks: [{ id: p.id, evidence: ev(M1, '다른 구절') }] }).n, 0, '아니라고 한 메시지는 다시 제안하지 않는다')
  assert.equal(G.propose(r, { checks: [{ id: p.id, evidence: ev(M2) }] }).n, 1, '새 메시지는 된다')
  assert.deepEqual([thrown(() => G.actOnCheck(d, o.id, 'confirm')), thrown(() => G.actOnCheck(d, o.id, 'reject')), thrown(() => G.actOnCheck(d, o.id, 'uncheck')), thrown(() => G.actOnCheck(a.doc, p.id, 'check')), thrown(() => G.actOnCheck(d, 'none', 'check')), thrown(() => G.actOnCheck(d, o.id, 'finish'))],
    ['409 not_proposed', '409 not_proposed', '409 already', '409 already', '404', '400 bad_action'])
})

test('PG-U-05 KPI 의 지금 값', () => {
  const g = { id: id(40), title: '견적을 빨리', kpi: { name: '걸리는 날', unit: '일', base: 10, target: 3, now: 10 } }
  const p = G.propose(doc({ goals: [g] }), { kpis: [{ id: g.id, now: 6, evidence: ev() }] }, { at: NOW })
  assert.deepEqual([p.kpis, p.doc.goals[0].kpi.now, p.doc.goals[0].kpi.proposed.now], [[g.id], 10, 6])
  const y = G.actOnKpi(p.doc, g.id, 'confirm', { at: NOW }).goal.kpi
  assert.deepEqual([y.now, y.nowAt, y.nowFrom, y.proposed], [6, NOW, ev(), undefined])
  const no = G.actOnKpi(p.doc, g.id, 'reject').doc
  assert.deepEqual([no.goals[0].kpi.now, G.propose(no, { kpis: [{ id: g.id, now: 6, evidence: ev() }] }).n], [10, 0])
  assert.equal(G.propose(doc({ goals: [g] }), { kpis: [{ id: g.id, now: 10, evidence: ev() }] }).n, 0, '같은 값은 제안이 아니다')
  assert.equal(thrown(() => G.actOnKpi(no, g.id, 'confirm')), '409 not_proposed')
})

test('PG-U-06 제안 얹기 · 다시 열기', () => {
  const open = ck(), hand = ck('done'), conf = ck('done', { manual: undefined, evidence: ev() })
  const d = doc({ wires: [wire(50, 'work', [conf], [open, hand])] })
  const p = G.propose(d, { checks: [{ id: open.id, evidence: ev(M2) }, { id: hand.id, evidence: ev(M2) }, { id: id(1), evidence: ev(M2) }], reopen: [{ id: conf.id, evidence: ev(M2, '동의를 거뒀어요') }, { id: open.id, evidence: ev(M2) }] }, { at: NOW })
  assert.deepEqual([p.checks, p.reopen, p.n], [[open.id], [conf.id], 2])
  assert.equal(G.levelOf(p.doc.wires[0]), 1, '다시 열기 제안만으로 내려가지 않는다')
  const yes = G.actOnCheck(p.doc, conf.id, 'confirm', { at: NOW })
  assert.deepEqual([yes.check.state, yes.check.reopen, yes.leveled], ['open', undefined, { wire: id(50), from: 1, to: 0 }])
  const no = G.actOnCheck(p.doc, conf.id, 'reject', { at: NOW })
  assert.deepEqual([no.check.state, no.check.reopen, no.check.evidence.messageId], ['done', undefined, M1])
  assert.equal(G.propose(d, { reopen: [{ id: conf.id, evidence: ev(M1) }] }).n, 0, '확인한 바로 그 말로는 다시 열지 않는다')
})

test('PG-U-07 사람의 문서', () => {
  const draft = (o = {}) => ({ goals: [{ id: id(60), title: '견적을 3일 안에', wire: id(61), milestone: id(7), by: 'assistant', kpi: { name: '걸리는 날', unit: '일', base: 10, target: 3, now: 9 } }],
    wires: [{ id: id(61), key: 'team', title: '아무 이름', levels: R.wires.find((w) => w.key === 'team').levels.ko.map((name, i) => ({ id: id(620 + i), name, checks: [{ id: id(630 + i), text: `팀 ${i}`, state: 'open' }] })) }], targets: { [id(7)]: { [id(61)]: 2 }, [id(8)]: { [id(61)]: 3 } }, ...o })
  const opt = { milestoneIds: new Set([id(7)]), userId: ME, at: NOW }
  const input = draft()
  Object.assign(input.wires[0].levels[0].checks[0], { state: 'proposed', evidence: ev() })
  const a = G.normalize(G.fromPerson(input, null, R, opt))
  assert.deepEqual([a.wires[0].title, a.wires[0].view, a.wires[0].levels[0].checks[0].state, a.wires[0].levels[0].checks[0].at, a.goals[0].by, a.goals[0].kpi.nowAt], ['팀', 'work', 'proposed', NOW, 'assistant', NOW])
  assert.deepEqual(a.targets, { [id(7)]: { [id(61)]: 2 } }, '이 프로젝트의 마일스톤만')
  // what is stored keeps its state whatever the page sends; only the words change
  const back = structuredClone(a)
  Object.assign(back.wires[0].levels[0].checks[0], { state: 'done', evidence: ev(M2), text: '팀이 꾸려졌어요' })
  back.goals[0].title = '견적을 2일 안에'
  const b = G.fromPerson(back, a, R, { ...opt, at: '2026-12-27T03:00:00.000Z' })
  assert.deepEqual([b.wires[0].levels[0].checks[0].state, b.wires[0].levels[0].checks[0].evidence.messageId, b.wires[0].levels[0].checks[0].text], ['proposed', M1, '팀이 꾸려졌어요'])
  assert.deepEqual([b.goals[0].by, b.goals[0].pinned, b.goals[0].kpi.nowAt], ['person', true, NOW])
  const again = G.fromPerson(structuredClone(a), a, R, { ...opt, at: '2026-12-27T03:00:00.000Z' })
  assert.deepEqual(G.patchOf(a, G.normalize(again)), [], '그대로 보내면 바뀐 것이 없다')
  const bad = (f) => { const x = draft(); f(x); return thrown(() => G.fromPerson(x, null, R, opt)) }
  assert.equal(thrown(() => G.fromPerson(null, null, R, opt)), '400 bad_doc')
  assert.equal(bad((x) => { x.goals = Array.from({ length: 6 }, () => ({ title: 'x' })) }), '400 too_many_goals')
  assert.equal(bad((x) => { x.goals[0].title = ' ' }), '400 no_title')
  assert.equal(bad((x) => { x.wires[0].levels.pop() }), '400 bad_levels')
  assert.equal(bad((x) => { x.wires[0].levels[1].checks = [] }), '400 empty_level')
  assert.equal(bad((x) => { x.wires.push({ key: 'custom', title: '결정권자의 만족', levels: [{ name: 'a', checks: [{ text: 'x' }] }] }) }), '400 bad_levels')
})

const refs = new Map([['m1', { messageId: M1, full: '공장장이 견적 자동화 범위에 동의했어요. 지금은 견적에 10일이 걸려요.' }], ['mail', { mail: MAIL, full: '견적 자동화 요청 본문' }]])
const answer = () => ({ goals: [{ title: '견적을 3일 안에 낸다', wire: 'result', milestone: 'k1', kpi: { name: '견적에 걸리는 날', unit: '일', base: 10, target: 3, now: 10 }, from: 'm1', quote: '지금은 견적에 10일이 걸려요' }, { title: '둘째', wire: 'nope', milestone: 'k9', kpi: { name: '모름', base: null, target: null, now: null }, from: 'm9' }],
  wires: Object.fromEntries(R.wires.map((w) => [w.key, { about: `${w.ko} 설명`, levels: w.levels.ko.map((_, i) => [`${w.key} ${i + 1}-1`, `${w.key} ${i + 1}-2`]) }])),
  custom: { title: '결정권자의 만족', view: 'customer', levels: [{ name: '듣고 있음', checks: ['a'] }, { name: '써 봄', checks: ['b'] }, { name: '권함', checks: [] }] },
  targets: [{ milestone: 'k1', levels: { result: 2, custom: 1, work: 99, nope: 1 } }, { milestone: 'k7', levels: { result: 1 } }],
  evidence: [{ wire: 'requirements', level: 2, check: 1, from: 'm1', quote: '범위에 동의했어요', confidence: 0.9 }, { wire: 'requirements', level: 1, check: 1, from: 'm1', quote: '없는 말을 지어냄', confidence: 0.9 },
    { wire: 'team', level: 1, check: 1, from: 'm7', quote: 'x', confidence: 1 }, { wire: 'way', level: 1, check: 1, from: 'm1', confidence: 0.2 }, { wire: 'way', level: 9, check: 9, from: 'm1', confidence: 1 }, null] })

test('PG-U-08 모델의 초안', () => {
  const d = G.readDraft(answer(), R, { refs, msKeys: new Map([['k1', id(7)]]), at: NOW })
  assert.deepEqual(d.wires.map((w) => [w.key, w.levels.length]), [...R.wires.map((w) => [w.key, w.levels.ko.length]), ['custom', 3]])
  const w = (k) => d.wires.find((x) => x.key === k)
  assert.deepEqual([w('requirements').levels[1].checks[0].state, w('requirements').levels[1].checks[0].evidence], ['proposed', { messageId: M1, text: '범위에 동의했어요' }])
  assert.equal(w('requirements').levels[1].checks[0].confidence, 0.9)
  assert.equal(w('requirements').levels[0].checks[0].evidence.text, refs.get('m1').full, '자료에 없는 인용은 쓰지 않고 그 자료의 글을')
  assert.equal(d.wires.flatMap((x) => x.levels).flatMap((l) => l.checks).filter((c) => c.state !== 'open').length, 2, '보이지 않은 번호 · 확신 낮은 것 · 없는 자리는 버린다')
  assert.ok(w('custom').levels[2].checks[0].text.includes('권함'), '빠진 단계도 확인할 것이 하나')
  assert.deepEqual(d.goals.map((g) => [g.wire, g.milestone, !!g.kpi, g.from?.messageId]), [[w('result').id, id(7), true, M1], [null, null, false, undefined]])
  assert.deepEqual(d.targets, { [id(7)]: { [w('result').id]: 2, [w('custom').id]: 1 } })
  const all = { ...answer(), evidence: [{ wire: 'work', level: 1, check: 1, from: 'm1', confidence: 1, state: 'done' }] }
  assert.ok(!JSON.stringify(G.readDraft(all, R, { refs })).includes('"done"'))
  for (const bad of [null, 'x', [], {}, { wires: {} }, { ...answer(), goals: [] }, { ...answer(), wires: { work: answer().wires.work } }]) assert.equal(G.readDraft(bad, R, { refs }), null)
})

test('PG-U-09 모델의 고치기 답', () => {
  const o = ck(), dn = ck('done'), later = ck()
  const d = doc({ goals: [{ id: id(80), title: 'g', kpi: { name: 'k', target: 3 } }, { id: id(81), title: 'no kpi' }], wires: [wire(82, 'work', [dn], [o, ck('proposed')], [later])] })
  const a = G.askUpdate(d)
  assert.deepEqual([...a.keys], [['c1', o.id], ['d1', dn.id], ['g1', id(80)]], '다음 단계의 열린 것 · 지금 단계의 확인된 것 · KPI')
  assert.ok(!a.text.includes(later.text))
  const u = (j) => G.readUpdate(j, R, { keys: a.keys, refs })
  assert.deepEqual(u({ checks: [{ id: 'c1', from: 'm1', quote: '범위에 동의했어요', confidence: 0.8 }, { id: 'c1', from: 'mail', confidence: 1 }], kpis: [{ id: 'g1', now: 7, from: 'mail', confidence: 0.9 }], reopen: [{ id: 'd1', from: 'm1', confidence: 0.7 }] }),
    { checks: [{ id: o.id, evidence: { messageId: M1, text: '범위에 동의했어요' }, confidence: 0.8 }], kpis: [{ id: id(80), now: 7, evidence: { mail: MAIL, text: '견적 자동화 요청 본문' } }], reopen: [{ id: dn.id, evidence: { messageId: M1, text: refs.get('m1').full }, confidence: 0.7 }] })
  const none = { checks: [], kpis: [], reopen: [] }
  assert.deepEqual(u({ checks: [{ id: 'c1', from: 'm1', confidence: 0.3 }, { id: 'c1', from: 'm1' }, { id: 'c9', from: 'm1', confidence: 1 }, { id: 'd1', from: 'm1', confidence: 1 }, { id: 'c1', from: 'm8', confidence: 1 }], kpis: [{ id: 'g1', now: '7일', from: 'm1', confidence: 1 }] }), none)
  for (const bad of [null, 'x', { checks: 'all' }, { checks: [null, 3] }]) assert.deepEqual(u(bad), none)
})

const shuffled = (x) => (Array.isArray(x) ? x.map(shuffled) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).reverse().map(([k, v]) => [k, shuffled(v)])) : x)
test('PG-U-10 되돌리기', () => {
  const a = ck(), b = ck()
  const d0 = doc({ goals: [{ id: id(90), title: '하나', by: 'person', at: OLD }], wires: [wire(91, 'work', [a, b]), wire(92, 'team', [ck()])], targets: { [id(7)]: { [id(91)]: 1 } } })
  const d1 = G.normalize(G.propose(d0, { checks: [{ id: a.id, evidence: ev() }, { id: b.id, evidence: ev() }] }, { at: NOW }).doc)
  const patch = shuffled(JSON.parse(JSON.stringify(G.patchOf(d0, d1))))
  assert.deepEqual(G.undoOn(d1, patch).doc, d0)
  const d2 = G.normalize(G.actOnCheck(d1, a.id, 'confirm', { userId: ME, at: NOW }).doc)
  const u = G.undoOn(d2, patch)
  assert.equal(u.n, 1)
  assert.deepEqual(u.doc.wires[0].levels[0].checks.map((c) => c.state), ['done', 'open'], '그 뒤에 확인한 것은 그대로')
  // a wire, a goal and targets taken out, then back while something else changed
  const gone = doc({ goals: [], wires: [d0.wires[1]], targets: {} })
  const p2 = G.patchOf(d0, gone)
  const later = G.normalize(G.actOnCheck(gone, d0.wires[1].levels[0].checks[0].id, 'check', { userId: ME, at: NOW }).doc)
  const r = G.undoOn(later, p2).doc
  assert.deepEqual([r.goals.length, r.wires.find((w) => w.key === 'work'), r.targets, G.levelOf(r.wires.find((w) => w.key === 'team'))], [1, d0.wires[0], d0.targets, 1])
  const added = G.patchOf(gone, d0)
  assert.deepEqual(G.undoOn(d0, added).doc, gone, '더한 것은 빠진다')
  assert.equal(G.undoOn(gone, added).n, 0)
  assert.deepEqual([G.canRevert({ kind: 'set', revertable: true }, true), G.canRevert({ kind: 'set', revertable: true }, false), G.canRevert({ kind: 'edit', revertable: true }, false), G.canRevert({ kind: 'fill', revertable: false }, true), G.canRevert({ kind: 'edit', revertable: false }, true)], [true, false, true, false, false])
})

test('PG-U-11 보이는 것', () => {
  const d = G.readDraft(answer(), R, { refs, at: NOW })
  const c = d.wires[0].levels[0].checks[0]
  Object.assign(c, { rejected: [M2] })
  const ko = withLang('ko', () => G.viewSet(d, R)), en = withLang('en', () => G.viewSet(d, R))
  assert.deepEqual([ko.wires[0].title, ko.wires[0].level, ko.wires[0].levelName, ko.wires[0].nextLevel.name, ko.wires[2].proposed], ['기회', 0, null, '찾음', 2])
  assert.deepEqual([en.wires[0].title, en.wires[0].nextLevel.name, en.wires.at(-1).title], ['Opportunity', 'Identified', '결정권자의 만족'])
  const text = JSON.stringify(ko)
  assert.ok(!text.includes('rejected') && !text.includes('%') && !text.includes('percent') && !text.includes('progress'))
})

test('PG-U-13 함께하는 사람에게 메일의 구절은 가지 않는다', () => {
  const mail = { mail: MAIL, text: '메일의 구절' }
  const d = doc({ goals: [{ id: id(95), title: 'g', from: mail, kpi: { name: 'k', now: 3, nowAt: OLD, nowFrom: mail, proposed: { now: 2, evidence: mail } } }],
    wires: [wire(96, 'work', [ck('done', { manual: undefined, evidence: mail }), ck('done', { evidence: ev(), reopen: { evidence: mail, at: OLD } })], [ck('proposed', { evidence: mail }), ck('proposed')])] })
  const v = G.viewSet(d, R), before = structuredClone(v), m = G.forMember(v), kept = { mail: MAIL, ownerOnly: true }
  assert.deepEqual(v, before)
  assert.ok(!JSON.stringify(m).includes('메일의 구절'))
  const [l1, l2] = m.wires[0].levels
  assert.deepEqual([m.goals[0].from, m.goals[0].kpi.nowFrom, m.goals[0].kpi.proposed.evidence, l1.checks[0].evidence, l1.checks[1].reopen.evidence, l2.checks[0].evidence], Array(6).fill(kept))
  assert.deepEqual([l1.checks[1].evidence, l2.checks[1].evidence, m.goals[0].kpi.now, m.wires[0].level, m.wires[0].proposed], [ev(), ev(), 3, 1, 3])
})

test('PG-U-12 규칙은 스킬에, 판단은 모델에', async () => {
  for (const f of ['projectGoals.js', 'projectGoalParts.js', 'projectGoalStart.js', 'projectGoalJobs.js', 'projectGoalAgent.js', 'projectBoardSay.js', 'projectBoardChat.js', 'projectRead.js', 'projectReadFiles.js', 'skillFinder.js']) {
    const src = fs.readFileSync(new URL(`../lib/${f}`, import.meta.url), 'utf8')
    const patterns = [...src.matchAll(/\/\^?\(?[^/\n]{2,}\/[gimsuy]*\.(?:test|exec)|\/\^[^/\n]+\$\/[gimsuy]*/g)].map((m) => m[0])
    for (const p of patterns) assert.ok(!/[가-힣]/.test(p), `낱말을 맞히는 정규식: ${p}`)
  }
  for (const p of ['interview', 'start', 'frame', 'wire', 'fill', 'update', 'need', 'rank', 'agent', 'agent-more', 'read', 'read-picture', 'merge', 'merge-new', 'board-say']) for (const l of ['', '-en']) assert.ok(prompts[`${p}${l}`]?.length > 100, `${p}${l}`)
  for (const w of R.wires) { assert.equal(w.levels.ko.length, w.levels.en.length); assert.ok(R.views.some((v) => v.key === w.view)) }
  assert.ok(G.promptOf({ rules: R, prompts }, 'frame').includes('5개까지'))
  const q = G.readInterview({ questions: [{ id: 'way', text: '어떻게 일하나요?' }, { id: 'goal', text: '무엇이 이루어져야 하나요?', suggestion: '견적을 빨리', from: 'm1', quote: '지금은 견적에 10일이 걸려요' }, { id: 'other', text: 'x' }, null] }, R, refs)
  assert.deepEqual(q, [{ id: 'goal', text: '무엇이 이루어져야 하나요?', suggestion: '견적을 빨리', evidence: { messageId: M1, text: '지금은 견적에 10일이 걸려요' } }, { id: 'way', text: '어떻게 일하나요?' }])
  assert.deepEqual(G.readInterview('x', R), [])
  const a = G.answersOf([{ id: 'goal', q: '무엇이?', text: ' 견적 ' }, { id: 'way', skipped: true, text: 'x' }, 5], R)
  assert.deepEqual(a.map((x) => [x.id, x.a]), [['goal', '견적'], ['way', '']])
  assert.ok(a[1].q.includes('팀이 어떻게 일할지'))
  assert.equal(PMS.isDay(PMS.today()), true)
})

test('PG-U-16 첫 초안이 읽는 파일: 대화의 파일과 폴더의 파일을 함께 새것부터, 이름마다 가장 새것 하나', async () => {
  const { newestFiles } = await import('../lib/projectGoalStart.js'), day = (n) => new Date(Date.UTC(2026, 11, n)).toISOString()
  const old = Array.from({ length: 12 }, (_, i) => ({ name: `가${i}.md`, from: 'folder', mtime: day(1) }))
  const got = newestFiles([{ name: '계획.docx', from: 'artifact', at: day(5), id: 'card' }, { name: '회의.md', from: 'artifact', at: day(3) }, { name: '남의 것.md', from: 'share' }, ...old,
    { name: '계획.docx', from: 'folder', mtime: day(9), id: 'folder' }, { name: '하.md', from: 'folder', mtime: day(8) }])
  assert.deepEqual(got.slice(0, 3).map((c) => c.id || c.name), ['folder', '하.md', '회의.md'])
  assert.equal(got.length, 15)
})
