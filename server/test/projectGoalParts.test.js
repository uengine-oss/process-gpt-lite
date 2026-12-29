// 목표 초안의 모양(change goals-draft-in-parts) — 스키마는 규칙에서 나오고, strict 의 제약을 지키고, 모델의 답은 꼴만 본다. DB 도 모델도 없이.
//   PG-S-01 줄 · 단계 · 물을 것은 규칙(회사의 표)에서만 · 모든 칸 required · additionalProperties false · 개수와 길이는 스키마에 없다
//   PG-S-02 한 줄의 답: 준 적 없는 번호 · 없는 자리의 근거는 버리고, 비면 답이 아니다 · 스키마 없이 온 답(목록)도 읽는다
//   PG-S-03 뼈대의 답: 확인한 목표는 id 로 · 자료는 다시 읽어도 같은 이름으로 · 모르는 번호는 버린다
//   PG-S-05 단계마다의 날짜는 뼈대가 정한 것에서 · 그 단계의 것이 아닌 마일스톤을 말하는 체크는 버리고, 근거는 제자리를 따라간다 (change goals-draft-milestones-agree)
//   PG-S-04 프롬프트에는 모양을 적지 않는다(한곳에만)
// Run: cd server && node --test test/projectGoalParts.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { breaks } from './fixtures/goalsModel.mjs'

process.env.PRO_BACKGROUND = '0'
const P = await import('../lib/projectGoalParts.js')
const { withLang } = await import('../lib/lang.js')
const DIR = new URL('../../skills/project-goals/', import.meta.url), R = JSON.parse(fs.readFileSync(new URL('rules.json', DIR), 'utf8'))
const M1 = '11111111-1111-4111-8111-111111111111'
const refs = new Map([['m1', { messageId: M1, full: '지금은 견적에 10일이 걸려요' }], ['f1', { kind: 'file', name: '계획.docx', messageId: M1, full: '계획의 글' }], ['plan', { kind: 'principles', full: '원칙' }], ['k1', { kind: 'milestone', name: '시범', full: '시범' }]])
const m = { refs, msKeys: new Map([['k1', M1]]) }
const each = function* (s) { yield s; for (const x of Object.values(s.properties || {})) yield* each(x); if (s.items) yield* each(s.items) }

test('PG-S-01 스키마는 규칙에서 나오고 strict 의 제약을 지킨다', () => {
  const own = { ...R, wires: [{ key: 'contract', view: 'work', ko: '계약', en: 'Contract', levels: { ko: ['초안', '검토', '체결'], en: ['Drafted', 'Reviewed', 'Signed'] } }] }
  for (const rules of [R, own]) {
    const [def] = P.linesOf({ wires: {} }, rules)
    for (const s of [P.startSchema(rules), P.startSchema(rules, ['asks']), P.interviewSchema(rules), P.frameSchema(rules, { ms: ['k1'], found: true }), P.frameSchema(rules, { confirmed: 2 }), P.wireSchema(def), P.wireSchema(def, 2, 3), P.frameSchema(rules, { ms: ['k1'], items: ['s1', 'p1'] }), P.wireSchema(def, 1, 3, null, { initiatives: [], items: ['s1'] }), P.wireSchema(def, 1, 3, [['k1'], [], ['k1']], { initiatives: ['i1'], items: [] })]) for (const x of each(s)) {
      if (x.type === 'object') assert.deepEqual([x.additionalProperties, x.required], [false, Object.keys(x.properties)])
      assert.ok(!['minItems', 'maxItems', 'minimum', 'maximum', 'minLength', 'maxLength', 'pattern'].some((k) => k in x))
      if (x.enum) assert.ok(x.enum.length)
    }
    assert.deepEqual(Object.keys(P.frameSchema(rules).properties.wires.properties), rules.wires.map((w) => w.key))
    assert.ok([...each(P.frameSchema(rules, { ms: ['k1'], found: true }))].filter((x) => Array.isArray(x.type)).length <= 16, '비울 수 있는 칸의 수')
  }
  const levels = (l) => withLang(l, () => Object.values(P.wireSchema(P.linesOf({ wires: {} }, own)[0]).properties.levels.properties).map((x) => x.description))
  assert.deepEqual([levels('ko'), levels('en')], [own.wires[0].levels.ko, own.wires[0].levels.en])
  assert.deepEqual([Object.keys(P.frameSchema(R).properties), P.frameSchema(R, { confirmed: 2 }).properties.goals.items.properties.id.enum], [['goals', 'stakeholders', 'custom', 'wires'], ['g1', 'g2']], '마일스톤이 없으면 그 칸도 없다')
  assert.equal(breaks({ asks: [{ id: 'goal', answer: '', from: '', quote: '', question: '', hint: '' }] }, P.startSchema(R, ['asks'])), '')
})

test('PG-S-02 한 줄의 답', () => {
  const j = { levels: { l1: ['가', '나', '다', '라'], l2: [''], l3: ['마'] }, evidence: [{ level: 1, check: 2, from: 'm1', quote: '10일이 걸려요', confidence: 0.9 }, { level: 1, check: 1, from: 'm9', quote: 'x', confidence: 1 }, { level: 2, check: 1, from: 'm1', quote: 'x', confidence: 1 }, { level: 9, check: 1, from: 'm1', confidence: 1 }] }
  const got = P.readLine(j, R, refs, 1, 3)
  assert.deepEqual(got.map((l) => l.checks), [['가', '나', '다'], [], ['마']])
  assert.deepEqual(got.flatMap((l) => l.evidence), [{ check: 2, evidence: { messageId: M1, text: '10일이 걸려요' }, confidence: 0.9 }])
  assert.deepEqual(P.readLine({ levels: [['가'], ['나']] }, R, refs, 4, 5).map((l) => l.checks), [['가'], ['나']])
  for (const bad of [{}, { levels: {} }, { levels: { l1: [] } }, { levels: 'x' }]) assert.equal(P.readLine(bad, R, refs, 1, 3), null)
})

test('PG-S-03 뼈대의 답', () => {
  const j = { goals: [{ id: 'g2', wire: 'team', milestone: 'k1', kpi: { name: '' } }, { id: 'g1', wire: 'nope', milestone: 'k9', kpi: { name: '회신', base: 3 } }], wires: { team: { about: '팀', sources: ['f1', 'm1', 'm77', 'plan', 'f1'] } }, custom: { title: '만족', levels: ['하나', '둘'] }, targets: [{ milestone: 'k1', levels: [{ wire: 'team', level: 2 }] }, { milestone: 'k5', levels: [] }] }
  const b = P.readFrame(j, R, m, [{ title: '첫째', by: 'person', kpi: { name: '사람의 수', target: 1 } }, { title: '둘째', by: 'assistant' }])
  assert.deepEqual(b.goals.map((g) => [g.title, g.wire, g.milestone, g.kpi?.name, g.by]), [['첫째', 'nope', null, '사람의 수', 'person'], ['둘째', 'team', M1, undefined, 'assistant']])
  assert.deepEqual([b.wires.team.sources, b.wires.work, b.custom, b.targets], [['file:계획.docx', `message:${M1}`, 'plan'], { about: '', sources: [] }, null, { [M1]: { team: 2 } }])
  assert.equal(P.readFrame({ goals: [] }, R, m), null)
  const { set, missing } = P.assemble(b, {}, R)
  assert.deepEqual([set.wires.length, missing.length, set.goals[0].wire, set.goals[1].wire], [7, 7, null, set.wires.find((w) => w.key === 'team').id], '모르는 줄에는 잇지 않는다')
})

test('PG-S-04 모양은 한곳에만', () => {
  for (const f of ['start', 'interview', 'frame', 'wire', 'fill', 'read', 'merge', 'merge-new', 'read-picture'].flatMap((x) => [`${x}.md`, `${x}-en.md`])) assert.ok(!fs.readFileSync(new URL(`prompts/${f}`, DIR), 'utf8').includes('{"'), f)
})

test('PG-S-05 단계의 날짜와 어긋나는 마일스톤', () => {
  const [A, B, C] = [1, 2, 3].map((n) => `${n}`.repeat(8) + '-1111-4111-8111-111111111111'), def = { key: 'team', levels: ['가', '나', '다', '라', '마'] }
  const at = { ms: [{ key: 'k1', id: A }, { key: 'k2', id: B }, { key: 'k3', id: C }] }, due = (targets) => P.dueOf(def, { targets }, at)?.map((x) => x?.key || null) ?? null
  assert.deepEqual(due({ [A]: { team: 2 }, [B]: { team: 2 }, [C]: { team: 4 } }), ['k1', 'k1', 'k3', 'k3', null], '단계는 거기까지 이르는 첫 마일스톤의 것')
  assert.deepEqual(due({ [B]: { team: 3 }, gone: { team: 5 } }), ['k2', 'k2', 'k2', null, null], '없어진 마일스톤은 세지 않는다')
  for (const none of [undefined, {}, { [A]: { work: 3 } }, { [A]: { team: 0 }, [B]: { team: 9 }, [C]: { team: '2' } }]) assert.equal(due(none), null, '이 줄에 정한 것이 없다 — 없는 단계 번호도')
  const may = [['k1'], ['k1'], []], x = (text, milestone = '') => ({ text, milestone })
  const items = P.wireSchema(def, 2, 3, may).properties.levels.properties
  assert.deepEqual([items.l2.items.properties.milestone.enum, items.l3.items.properties.milestone.enum], [['k1', ''], ['']])
  for (const y of each(P.wireSchema(def, 1, 3, may))) if (y.type === 'object') assert.deepEqual([y.additionalProperties, y.required], [false, Object.keys(y.properties)])
  const j = { levels: { l1: [x('늦은 것', 'k3'), x('맞는 것', 'k1'), x('없는 것', 'k9')], l2: [x('말하지 않음'), '글로만 온 것'], l3: [x('단계가 뼈대와 다름', 'k1')] }, evidence: [{ level: 1, check: 2, from: 'm1', quote: '10일이 걸려요', confidence: 0.9 }, { level: 1, check: 1, from: 'm1', quote: '10일이 걸려요', confidence: 0.9 }] }
  const got = P.readLine(j, R, refs, 1, 3, may)
  assert.deepEqual(got.map((l) => l.checks), [['맞는 것'], ['말하지 않음', '글로만 온 것'], []])
  assert.deepEqual(got.flatMap((l) => l.evidence.map((e) => e.check)), [1], '버린 것의 근거는 버리고, 남은 것의 근거는 그 체크에 붙는다')
  assert.deepEqual(P.readLine(j, R, refs, 1, 3).map((l) => l.checks.length), [3, 2, 1], '마일스톤이 없는 프로젝트에서는 견줄 것이 없다')
  assert.equal(P.readLine({ levels: { l3: [x('다', 'k1')] } }, R, refs, 1, 3, may), null)
})
