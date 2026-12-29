// 목표 보드의 셈과 고치기 — 순수 함수 (change goals-board, server/shared/boardOps.js). 사람 · 회사는 지어낸 것이다(fixtures/goalsBoard.mjs).
//   GB-U-01 전체 보드의 단계 = 가장 늦은 과제, 끝낸 과제는 붙잡지 않음, 빈 단계에서 멈춤   GB-U-02 과제의 보드
//   GB-U-03 옮기면 확인한 표시와 근거가 따라가고 오르내림이 미리 보임                    GB-U-04 하나라도 안 되면 아무것도 안 바뀜 · 까닭과 자리
//   GB-U-05 권한   GB-U-06 마일스톤 선 · 어긋난 날짜는 알리기만   GB-U-07 되돌리기: 칸마다, 뒤에 바뀐 것은 그대로   GB-U-08 과제를 빼도 확인할 것은 남음
//   GB-U-09 줄 이름   GB-U-10 견본 JSON = 연산으로 만든 것   GB-U-11 화면 빌드가 이 파일을 갖는다 · import 없음
//   GB-U-12 줄 더하기: 주인만 · 둘까지 · 단계 셋에서 여섯 · 되돌리면 줄도 사라지고, 그 뒤에 더한 것이 있으면 남는다
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as O from '../shared/boardOps.js'
import { sample, frame, OPS } from './fixtures/goalsBoard.mjs'

const W = (b, k) => b.wires.find((w) => w.key === k)
const code = (fn) => { try { fn(); return null } catch (e) { return e instanceof O.BoardError ? [e.code, e.at] : e } }
const does = (b, ...ops) => O.applyOps(b, ops)

test('GB-U-01 단계 세기: 전체 = 가장 늦은 과제', () => {
  const b = sample(), w = W(b, 'result')
  assert.deepEqual([w.level, w.parts.map((p) => [p.initiative, p.level, p.last]), w.behind], [1, [[null, 3, 5], ['in', 2, 3], ['stock', 2, 3], ['cs', 1, 3]], ['cs']])
  // 끝낸 과제는 더 붙잡지 않는다
  assert.deepEqual(W(b, 'requirements').parts.map((p) => [p.initiative, p.finished]), [[null, false], ['in', true], ['stock', false], ['cs', true]])
  // whatever the checks say, the whole is where the one furthest behind is
  let seed = 7
  const rnd = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n }
  for (let t = 0; t < 300; t++) {
    const x = { levels: Array.from({ length: 5 }, (_, i) => ({ n: i + 1, checks: Array.from({ length: rnd(4) }, () => ({ initiative: [null, 'a', 'b'][rnd(3)], state: ['done', 'done', 'done', 'open', 'proposed'][rnd(5)] })) })) }
    assert.equal(O.levelOf(x), Math.min(...[null, 'a', 'b'].map((id) => O.levelOf(x, id))))
  }
  // 확인할 것이 없는 단계는 이룬 것이 아니다
  assert.equal(O.levelOf({ levels: [{ n: 1, checks: [] }, { n: 2, checks: [{ initiative: null, state: 'done' }] }] }), 0)
  assert.ok(!/percent|ratio|progress/i.test(JSON.stringify(b)), "퍼센트 칸이 없다")
})

test('GB-U-02 과제의 보드는 같은 틀에 그 과제의 것만', () => {
  const b = sample(), mine = O.boardOf(b, 'cs')
  assert.deepEqual(mine.wires.map((w) => w.key), b.wires.map((w) => w.key))
  assert.ok(mine.wires.flatMap((w) => w.levels).flatMap((l) => l.checks).every((c) => c.initiative === 'cs'))
  assert.deepEqual([W(mine, 'result').level, W(mine, 'result').levels[2].about, W(mine, 'way').none], [1, '자주 묻는 문의 열 가지에 스스로 답한다', true])
  assert.equal(W(O.boardOf(b, 'stock'), 'result').levels[2].about, '시범 센터가 매일 쓸 수 있다', '그 과제의 말이 없으면 전체의 말')
  assert.deepEqual(mine.targets, b.targets, '마일스톤 선은 프로젝트의 것 하나')
  assert.equal(b.initiative, undefined)
})

test('GB-U-03 끌어 옮기기', () => {
  const b = sample(), was = JSON.stringify(b)
  const r = does(b, { op: 'move_check', check: 'result-2-2', wire: 'result', level: 3, before: 'result-3-1' })
  const at = O.findCheck(r.board, 'result-2-2')
  assert.deepEqual([at.level.n, at.i, at.check.state, at.check.manual, at.check.from.place], [3, 0, 'done', true, '12쪽 그림'])
  assert.equal(JSON.stringify(b), was, '받은 보드는 그대로')
  // an open one goes from the next level to a later one: the row goes up, and that is told before anything is saved
  const up = does(b, { op: 'move_check', check: 'result-2-3', level: 3 })
  assert.deepEqual(up.leveled, [{ wire: 'result', initiative: null, from: 1, to: 2 }, { wire: 'result', initiative: 'cs', from: 1, to: 2 }])
  // taking it out raises the row the same way, told before anything is saved; undone, the check and the level are both back
  const out = does(b, { op: 'remove_check', check: 'result-2-3' })
  assert.deepEqual(out.leveled, up.leveled)
  const back = O.undoOn(out.board, JSON.parse(JSON.stringify(O.diffOf(b, out.board, out.touched))), new Map([['result-2-3', O.findCheck(b, 'result-2-3').check]])).board
  assert.deepEqual([O.findCheck(back, 'result-2-3').level.n, O.levelOf(W(out.board, 'result')), O.levelOf(W(back, 'result'))], [2, 2, 1])
  const down = does(b, { op: 'move_check', check: 'work-4-2', level: 1 })
  assert.deepEqual(down.leveled.find((l) => !l.initiative), { wire: 'work', initiative: null, from: 3, to: 0 })
  assert.match(up.changes[0].ko, /옮김: 프로덕트\(시스템 · 서비스\) 보여 줄 수 있음 → 프로덕트\(시스템 · 서비스\) 쓸 수 있음/)
  assert.equal(does(b, { op: 'move_check', check: 'result-2-3', wire: 'work', level: 2, initiative: null }).board.wires.find((w) => w.key === 'work').levels[1].checks.at(-1).initiative, null)
})

test('GB-U-04 하나라도 안 되면 아무것도', () => {
  const b = sample(), was = JSON.stringify(b), ok = { op: 'edit_check', check: 'result-2-1', text: '고친 말' }
  const cases = [[{ op: 'move_check', check: 'none', level: 1 }, 'no_check'], [{ op: 'move_check', check: 'result-2-1', level: 9 }, 'no_level'], [{ op: 'add_check', id: 'new:a', wire: 'x', level: 1, text: 'a' }, 'no_wire'],
    [{ op: 'add_check', id: 'a', wire: 'work', level: 1, text: 'a' }, 'bad_id'], [{ op: 'add_check', id: 'new:a', wire: 'work', level: 1, text: ' ' }, 'no_text'], [{ op: 'edit_check', check: 'result-2-1', due: '2027-02-30' }, 'bad_date'],
    [{ op: 'edit_check', check: 'result-2-1', starts: '2027-02-02', due: '2027-02-01' }, 'dates_order'], [{ op: 'edit_check', check: 'result-2-1', assignee: { userId: 'stranger' } }, 'bad_person'], [{ op: 'edit_check', check: 'result-2-1', initiative: 'none' }, 'no_initiative'],
    [{ op: 'set_target', milestone: 'none', wire: 'work', level: 1 }, 'no_milestone'], [{ op: 'confirm', check: 'result-2-1' }, 'bad_op'], [{ op: 'constructor' }, 'bad_op'], [null, 'bad_op'], [{ op: 'add_initiative', id: 'new:i', title: '' }, 'no_title']]
  for (const [op, want] of cases) assert.deepEqual(code(() => does(b, ok, op)), [want, 1], want)
  assert.equal(code(() => O.applyOps(b, []))[0], 'bad_op')
  assert.equal(code(() => O.applyOps(b, Array(O.LIMITS.ops + 1).fill(ok)))[0], 'too_many_ops')
  const last = b.wires.find((w) => w.key === 'way').levels.flatMap((l) => l.checks.map((c) => ({ op: 'remove_check', check: c.id })))
  assert.deepEqual(code(() => O.applyOps(b, last)), ['empty_wire', last.length - 1])
  assert.equal(JSON.stringify(b), was)
  for (const c of Object.keys(O.WORDS)) assert.ok(O.wordOf(c) && O.wordOf(c, true) && O.wordOf(c) !== O.wordOf(c, true))
  // (no op says a thing is done)
  assert.equal(O.findCheck(does(b, { op: 'edit_check', check: 'result-3-1', state: 'done', manual: true }).board, 'result-3-1').check.state, 'open')
})

test('GB-U-05 주인만 하는 것', () => {
  const b = { ...sample(), canEdit: false }
  assert.deepEqual(code(() => does(b, { op: 'rename_wire', wire: 'work', title: '일정' })), ['owner_only', 0])
  assert.deepEqual(code(() => does(b, { op: 'add_check', id: 'new:a', wire: 'work', level: 1, text: 'a', found: { messageId: 'x', text: 'y' } })), ['owner_only', 0])
  assert.equal(code(() => does(b, { op: 'move_check', check: 'result-2-1', level: 3 })), null)
})

test('GB-U-06 마일스톤 선과 어긋난 날짜', () => {
  const b = sample()
  assert.deepEqual(b.warnings.map((w) => [w.kind, w.check]), [['after_milestone', 'requirements-4-2'], ['after_milestone', 'result-2-3']])
  const r = does(b, { op: 'set_target', milestone: 'ms-demo', wire: 'result', level: 1 }, { op: 'set_target', milestone: 'ms-demo', wire: 'way', level: null })
  assert.deepEqual([r.board.targets['ms-demo'].result, r.board.targets['ms-demo'].way, r.board.warnings.map((w) => w.check)], [1, undefined, ['requirements-4-2']])
  assert.equal(O.findCheck(r.board, 'result-2-3').check.due, '2027-02-02', '확인할 것의 날짜는 그대로')
  assert.deepEqual(r.leveled, [])
  assert.ok(does(b, { op: 'edit_check', check: 'result-3-3', due: '2027-03-05' }).board.warnings.some((w) => w.kind === 'after_initiative' && w.initiative === 'cs'))
  assert.ok(does(b, { op: 'move_check', check: 'way-3-1', level: 4 }).board.warnings.some((w) => w.kind === 'empty_level' && w.level === 3))
})

test('GB-U-07 되돌리기', () => {
  const b = sample(), all = [{ op: 'move_check', check: 'result-2-1', wire: 'work', level: 2, before: 'work-2-1' }, { op: 'edit_check', check: 'result-2-3', text: '바꾼 말', due: '2027-01-28' }, { op: 'remove_check', check: 'team-2-1' },
    { op: 'add_check', id: 'new:n', wire: 'team', level: 3, text: '새 확인할 것' }, { op: 'describe_level', wire: 'work', level: 1, about: '다르게' }, { op: 'set_target', milestone: 'ms-demo', wire: 'work', level: 5 },
    { op: 'edit_initiative', initiative: 'in', title: '새 이름' }, { op: 'rename_wire', wire: 'way', title: '우리 방식' }, { op: 'add_initiative', id: 'new:i', title: '넷째' }, { op: 'edit_check', check: 'team-3-1', initiative: 'new:i' }]
  const r = O.applyOps(b, all), d = JSON.parse(JSON.stringify(O.diffOf(b, r.board, r.touched))), gone = new Map([['team-2-1', O.findCheck(b, 'team-2-1').check]])
  const u = O.undoOn(r.board, d, gone)
  assert.equal(O.diffOf(b, u.board, r.touched), null, '모두 처음대로, 자리까지')
  assert.equal(u.n, Object.keys(d.after).length)
  // changed since: that field stays, the others go back. Confirmed since: stays confirmed where it goes back to
  const later = does(r.board, { op: 'edit_check', check: 'result-2-3', text: '또 바꾼 말' }).board
  O.findCheck(later, 'result-2-1').check.state = 'open'
  const v = O.undoOn(later, d, gone).board
  assert.deepEqual([O.findCheck(v, 'result-2-3').check.text, O.findCheck(v, 'result-2-3').check.due, O.findCheck(v, 'result-2-1').wire.key, O.findCheck(v, 'result-2-1').check.state], ['또 바꾼 말', '2027-02-02', 'result', 'open'])
  assert.equal(O.undoOn(b, d, gone).n, 0, '이미 처음대로면 되돌릴 것이 없다')
  // the others of a level only shifted: no change of theirs
  assert.deepEqual(Object.keys(O.diffOf(b, does(b, { op: 'remove_check', check: 'result-3-1' }).board, ['result-3-1']).after), ['k:result-3-1'])
})

test('GB-U-08 과제를 빼도 확인할 것은 남는다', () => {
  const b = sample(), n = (x) => x.wires.flatMap((w) => w.levels.flatMap((l) => l.checks)).length
  const r = does(b, { op: 'remove_initiative', initiative: 'cs' })
  assert.deepEqual([n(r.board), r.board.initiatives.length, O.findCheck(r.board, 'result-2-3').check.initiative, W(r.board, 'result').level], [n(b), 2, null, 1])
  const u = O.undoOn(r.board, O.diffOf(b, r.board, r.touched), new Map())
  assert.deepEqual([O.findCheck(u.board, 'result-2-3').check.initiative, W(u.board, 'result').levels[2].abouts.cs], ['cs', '자주 묻는 문의 열 가지에 스스로 답한다'])
})

test('GB-U-09 줄 이름', () => {
  const b = sample(), r = does(b, { op: 'rename_wire', wire: 'result', title: '창고 시스템' })
  assert.deepEqual([W(b, 'result').title, W(r.board, 'result').title, W(r.board, 'result').renamed], ['프로덕트(시스템 · 서비스)', '창고 시스템', true])
  const back = does(r.board, { op: 'rename_wire', wire: 'result', title: null }).board
  assert.deepEqual([W(back, 'result').title, W(back, 'result').renamed], ['프로덕트(시스템 · 서비스)', false])
})

test('GB-U-10 견본', () => {
  assert.deepEqual(JSON.parse(fs.readFileSync(new URL('./fixtures/goals-board.json', import.meta.url), 'utf8')), JSON.parse(JSON.stringify(sample())), '다시 적기: node server/test/fixtures/goalsBoard.mjs > server/test/fixtures/goals-board.json')
  const b = sample()
  assert.deepEqual([b.initiatives.length, b.milestones.length, b.wires.length], [3, 3, 7])
  assert.ok(b.wires.every((w) => w.levels.every((l) => l.about && l.checks.length)))
  assert.equal(O.applyOps(frame(), OPS, { max: O.LIMITS.startOps }).board.wires.every((w) => w.level === 0), true, '초안만으로는 아무것도 이룬 것이 아니다')
})

test('GB-U-11 한 벌', () => {
  assert.ok(!/^\s*import\b|\brequire\(/m.test(fs.readFileSync(new URL('../shared/boardOps.js', import.meta.url), 'utf8')))
  assert.match(fs.readFileSync(new URL('../../install/docker/pgpt.Dockerfile', import.meta.url), 'utf8'), /AS web-build[\s\S]*COPY server\/shared \.\/server\/shared[\s\S]*vite build/)
})

test('GB-U-12 줄 더하기', () => {
  const b = sample(), row = (o = {}) => ({ op: 'add_wire', id: 'new:x', title: '안전', view: 'work', levels: ['앎', '배움', '이어짐'], ...o }), check = { op: 'add_check', id: 'new:c', wire: 'new:x', level: 1, text: '위험한 자리를 적었다' }
  const r = O.applyOps(b, [row(), check, { op: 'set_target', milestone: 'ms-demo', wire: 'new:x', level: 1 }]), w = r.board.wires.at(-1)
  assert.deepEqual([r.board.wires.length, w.key, w.title, w.view, w.levels.map((l) => [l.n, l.name, l.checks.length]), w.level, r.changes[0].ko], [8, 'custom', '안전', 'work', [[1, '앎', 1], [2, '배움', 0], [3, '이어짐', 0]], 0, '줄 더함: 안전'])
  assert.deepEqual(code(() => O.applyOps({ ...b, canEdit: false }, [row()])), ['owner_only', 0])
  for (const [o, why] of [[{ title: ' ' }, 'no_title'], [{ levels: ['가', '나'] }, 'bad_levels'], [{ levels: [...'가나다라마바사'] }, 'bad_levels'], [{ levels: ['가', '', '다'] }, 'bad_levels'], [{ id: 'result' }, 'bad_id']]) assert.deepEqual(code(() => O.applyOps(b, [row(o)])), [why, 0], why)
  assert.deepEqual(code(() => O.applyOps(b, [row(), row()])), ['bad_id', 1])
  assert.deepEqual(code(() => O.applyOps(b, ['a', 'b', 'c'].map((k) => row({ id: `new:${k}` })))), ['too_many_wires', 2])
  assert.equal(O.applyOps(b, [row({ view: '없는 관점' })]).board.wires.at(-1).view, 'customer', '모르는 관점이면 첫 관점')
  const d = O.diffOf(b, r.board, r.touched)
  assert.equal(O.diffOf(b, O.undoOn(r.board, d).board), null)
  // (something was put on it since: the row stays for it)
  const later = O.applyOps(r.board, [{ ...check, id: 'new:later', level: 2 }]).board, left = O.undoOn(later, d).board.wires.at(-1)
  assert.deepEqual([left.id, left.levels.map((l) => l.checks.map((c) => c.id))], ['new:x', [[], ['new:later'], []]])
})
