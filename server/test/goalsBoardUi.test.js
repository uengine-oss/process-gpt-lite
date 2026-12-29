// 목표 보드의 화면 계산(src/goalsBoard.js — change goals-board, 갈래 B): 견본 보드(fixtures/goals-board.json)로, 서버 · DB · 화면 없이. 세는 규칙과 고치는
// 규칙은 server/shared/boardOps.js 의 것이고 goalsBoard.test.js 가 본다.
//   GBU-U-01 관점마다의 줄, 카드의 상태(이룸 · 진행 중 · 아직 · 비어 있음) · 센 수 · 과제가 서 있는 단계, 어디에도 퍼센트가 없다
//   GBU-U-02 마일스톤: 처음 보일 선, 줄이 얼마나 못 미치는지, 선의 모양은 가려도 바뀌지 않음
//   GBU-U-03 선의 길: 줄마다 자리가 다르면 줄 사이에서 꺾이고, 정하지 않은 줄에서 끊김
//   GBU-U-04 고친 것의 목록: 같은 것을 여러 번 고치면 하나, 되돌아오면 없음, 결과가 달라지면 줄이지 않음
//   GBU-U-05 새 보드에 다시 얹기: 할 수 없는 것만 빠지고 까닭이 남음
//   GBU-U-06 밖에서 온 연산의 새 id 가 겹치면 새로 이름을 붙임
//   GBU-U-07 끌어 놓기 · 화살표: 같은 자리면 아무것도 아님, 끝에서는 더 가지 않음
//   GBU-U-08 글: 날짜 · 늦음 · 오르내림(조사) · 화면 읽기 이름, 한국어와 영어
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as G from '../../src/goalsBoard.js'
import { applyOps, boardOf, findCheck } from '../shared/boardOps.js'

const board = () => JSON.parse(fs.readFileSync(new URL('./fixtures/goals-board.json', import.meta.url), 'utf8'))
const wire = (b, id) => b.wires.find((w) => w.id === id)
const line = (level, ms = 'ms-demo', w = 'result') => ({ op: 'set_target', milestone: ms, wire: w, level })

test('GBU-U-01 줄과 카드', () => {
  const b = board()
  assert.deepEqual(G.blocksOf(b).map((v) => [v.key, v.rows.length]), [['customer', 2], ['solution', 2], ['work', 3]])
  assert.equal(G.columnsOf(b), 6)
  const w = wire(b, 'result'), st = (x) => x.levels.map((l) => G.cellState(x, l))
  assert.deepEqual(st(w), ['reached', 'now', 'later', 'later', 'later'])
  assert.deepEqual(G.countsOf(w.levels[1]), { all: 3, done: 2, left: 1, asks: 1 })
  assert.deepEqual(G.standingAt(w, 2).map((p) => p.initiative), ['in', 'stock'])
  assert.deepEqual(G.stillBehind(w), ['cs'])
  assert.deepEqual(G.stillBehind(wire(b, 'team')), [])
  w.levels[3].checks = []
  assert.equal(st(w)[3], 'empty')
  // one initiative's: what is not its concern is not an empty level, and a row it has nothing in asks nothing
  const own = boardOf(board(), 'cs')
  assert.equal(G.cellState(wire(own, 'result'), wire(own, 'result').levels[3]), 'later')
  assert.deepEqual(st(wire(own, 'work')), Array(6).fill('later'))
  assert.equal(G.against(own, wire(own, 'work'), 'ms-demo'), null)
  // a row of a viewpoint the board does not name is still shown
  const odd = board(); odd.wires[6].view = 'none'
  assert.equal(G.blocksOf(odd).at(-1).rest, true)
})

test('GBU-U-02 마일스톤과 견주기', () => {
  const b = board()
  assert.deepEqual(G.firstShown(b), ['ms-demo', 'ms-pilot', 'ms-open'])
  assert.deepEqual(G.against(b, wire(b, 'result'), 'ms-pilot'), { want: 3, gap: 2, met: false })
  assert.equal(G.against(b, wire(b, 'team'), 'ms-demo').met, true)
  assert.equal(G.leftFor(b, 'ms-demo'), 6)
  assert.equal(G.focusOf(b, ['ms-open', 'ms-pilot']).id, 'ms-pilot')
  const look = G.lookOf(b, 'ms-open')
  b.milestones[0].done = true
  assert.equal(G.focusOf(b, ['ms-demo', 'ms-open']).id, 'ms-open')
  b.milestones.push({ id: 'ms-4', title: '넷째', date: '2027-04-30', done: false }, { id: 'ms-5', title: '줄 없음', date: '2027-05-30', done: false })
  b.targets['ms-4'] = { result: 5 }
  assert.deepEqual(G.firstShown(b), ['ms-pilot', 'ms-open', 'ms-4'])
  assert.equal(G.lookOf(b, 'ms-open'), look)
  assert.deepEqual(G.newLine(b, 'ms-5').map((o) => o.level), [2, 3, 3, 1, 3, 3, 2])
})

test('GBU-U-03 선의 길', () => {
  const rows = [{ top: 20, bottom: 60, x: 100 }, { top: 70, bottom: 110, x: 100 }, { top: 120, bottom: 160, x: 200 }]
  assert.equal(G.linePath(rows, { gap: 10, from: 5 }), 'M100 5 V60 V110 V109 Q100 115 106 115 H194 Q200 115 200 121 V160')
  assert.equal(G.linePath([rows[0], { ...rows[1], x: null }, rows[2]], { gap: 10 }), 'M100 20 V60 M200 115 V160')
  assert.equal(G.linePath([]), '')
  assert.deepEqual([0, 1, 2].map((i) => G.laneShift(i, 3, 6)), [-6, 0, 6])
  assert.equal(G.nearestLevel([{ n: 1, x: 50 }, { n: 2, x: 150 }, { n: 3, x: 250 }], 190), 2)
  assert.equal(G.nearestLevel([], 1), null)
})

test('GBU-U-04 고친 것의 목록', () => {
  const b = board(), was = JSON.stringify(b)
  let ops = [line(3), line(4), line(5)].reduce((l, o) => G.addOp(b, l, o), [])
  assert.deepEqual(ops, [line(5)])
  assert.deepEqual(G.addOp(b, ops, line(2)), [])
  ops = G.addOp(b, G.addOp(b, [], { op: 'edit_check', check: 'result-4-1', text: '안내서가 있다' }), { op: 'edit_check', check: 'result-4-1', due: '2027-03-18' })
  assert.deepEqual(ops, [{ op: 'edit_check', check: 'result-4-1', text: '안내서가 있다', due: '2027-03-18' }])
  // added and taken out again: nothing happened
  const id = G.newId()
  ops = G.addOp(b, G.addOp(b, [], { op: 'add_check', id, wire: 'result', level: 3, text: '새 것' }), { op: 'edit_check', check: id, text: '고친 것' })
  assert.deepEqual(G.addOp(b, ops, { op: 'remove_check', check: id }), [])
  // two moves of one checkpoint are one — with the initiative the first one gave it
  ops = [{ op: 'move_check', check: 'result-2-3', level: 3, initiative: 'in' }, { op: 'move_check', check: 'result-2-3', level: 4 }].reduce((l, o) => G.addOp(b, l, o), [])
  assert.equal(ops.length, 1)
  assert.equal(findCheck(applyOps(b, ops).board, 'result-2-3').check.initiative, 'in')
  // what cannot be done throws, and leaves the list as it was
  assert.throws(() => G.addOp(b, ops, line(9)), { code: 'no_level' })
  assert.equal(JSON.stringify(b), was)
})

test('GBU-U-04 줄여도 결과는 줄이지 않은 것과 같다', () => {
  const b = board(), ids = b.wires.flatMap((w) => w.levels.flatMap((l) => l.checks.map((c) => c.id)))
  // (a fixed run of numbers: the same moves every time)
  let seed = 7; const rnd = (n) => { seed = (seed * 48271) % 2147483647; return seed % n }
  let short = []; const all = []
  for (let i = 0; i < 120; i += 1) {
    const w = b.wires[rnd(7)], level = 1 + rnd(w.levels.length), check = ids[rnd(12)]
    const op = [{ op: 'move_check', check, wire: w.id, level, ...(rnd(2) ? { before: ids[rnd(ids.length)] } : {}) }, line(level, 'ms-pilot', w.id), { op: 'edit_check', check, initiative: ['in', 'cs', null][rnd(3)] }, { op: 'describe_level', wire: w.id, level, about: `말 ${rnd(3)}` }][rnd(4)]
    try { short = G.addOp(b, short, op) } catch (e) { if (!e.code) throw e; continue }
    all.push(op)
    assert.ok(G.sameBoard(applyOps(b, all, { max: Infinity }).board, short.length ? applyOps(b, short, { max: Infinity }).board : b), `${i}`)
  }
  assert.ok(short.length < all.length, `${short.length} < ${all.length}`)
})

test('GBU-U-05 새 보드에 다시 얹기', () => {
  const b = board(), gone = board(), ops = [{ op: 'edit_check', check: 'result-4-1', text: '안내서' }, line(4), { op: 'add_initiative', id: 'new:a', title: '반품' }, { op: 'move_check', check: 'result-3-1', initiative: 'new:a' }]
  assert.equal(G.layOps(b, ops).dropped.length, 0)
  wire(gone, 'result').levels[3].checks = []
  gone.milestones = gone.milestones.filter((m) => m.id !== 'ms-demo'); delete gone.targets['ms-demo']
  const r = G.layOps(gone, ops)
  assert.deepEqual(r.dropped.map((d) => [d.op.op, d.code]), [['edit_check', 'no_check'], ['set_target', 'no_milestone']])
  assert.deepEqual(r.ops, ops.slice(2))
  assert.equal(findCheck(r.board, 'result-3-1').check.initiative, 'new:a')
  assert.equal(G.layOps(b, []).board, b)
  // what depends on something left out goes with it
  assert.deepEqual(G.layOps(b, ops.slice(3)).dropped.map((d) => d.code), ['no_initiative'])
  // only the owner's
  b.canEdit = false
  assert.deepEqual(G.layOps(b, [{ op: 'rename_wire', wire: 'result', title: '서비스' }]).dropped.map((d) => d.code), ['owner_only'])
})

test('GBU-U-06 밖에서 온 연산', () => {
  const mine = [{ op: 'add_initiative', id: 'new:1', title: '내 것' }], more = [{ op: 'add_initiative', id: 'new:1', title: '온 것' }, { op: 'add_check', id: 'new:2', wire: 'result', level: 3, text: '할 것', initiative: 'new:1' }]
  const r = G.renamed(more, mine), b = board()
  assert.notEqual(r[0].id, 'new:1'); assert.equal(r[1].initiative, r[0].id); assert.equal(r[1].id, 'new:2')
  assert.equal(more[0].id, 'new:1')
  assert.deepEqual(G.layOps(b, [...mine, ...r]).dropped, [])
  assert.ok(G.isTemp(G.newId()))
})

test('GBU-U-07 옮기기', () => {
  const b = board(), id = 'result-2-2'
  assert.deepEqual(G.nudge(b, id, 'ArrowRight'), { op: 'move_check', check: id, wire: 'result', level: 3 })
  assert.equal(G.nudge(b, 'result-1-1', 'ArrowLeft'), null)
  const order = (op) => findCheck(applyOps(b, [op]).board, id).level.checks.map((c) => c.id)
  assert.deepEqual(order(G.nudge(b, id, 'ArrowUp')), [id, 'result-2-1', 'result-2-3'])
  assert.deepEqual(order(G.nudge(b, id, 'ArrowDown')), ['result-2-1', 'result-2-3', id])
  assert.equal(G.nudge(b, 'result-2-3', 'ArrowDown'), null)
  assert.equal(G.dropOp(b, id, { wire: 'result', level: 2, before: 'result-2-3' }), null)
  assert.equal(G.dropOp(b, 'result-2-3', { wire: 'result', level: 2 }), null)
  assert.deepEqual(G.dropOp(b, id, { wire: 'team', level: 1, before: 'team-1-1' }), { op: 'move_check', check: id, wire: 'team', level: 1, before: 'team-1-1' })
  const rows = b.wires
  assert.deepEqual(G.moveCell(rows, { wire: 'requirements', n: 6 }, 'ArrowDown'), { wire: 'result', n: 5 })
  assert.deepEqual(G.moveCell(rows, { wire: 'opportunity', n: 0 }, 'ArrowLeft'), { wire: 'opportunity', n: 0 })
  assert.equal(G.moveCell(rows, { wire: 'opportunity', n: 0 }, 'a'), null)
})

test('GBU-U-08 글', () => {
  const b = board(), w = wire(b, 'result')
  assert.equal(G.warnText(b.warnings[1], b), '2. 2.(화)까지라서 「1차 시연」(1. 29.(금))보다 늦어요')
  assert.equal(G.spanOf({ starts: '2027-02-01', due: '2027-02-19' }, b), '2. 1.(월) ~ 2. 19.(금)')
  assert.equal(G.leveledText({ wire: 'opportunity', initiative: null, from: 2, to: 1 }, b), '기회: 「해결책이 필요함」에서 「찾음」으로 내려가요')
  assert.equal(G.leveledText({ wire: 'team', initiative: 'cs', from: 2, to: 0 }, b, true), '문의 응대 · 팀: down from 꾸려짐 to Not started')
  assert.equal(G.cellLabel(b, w, w.levels[1], { lines: ['1차 시연'] }), '프로덕트(시스템 · 서비스), 2단계 보여 줄 수 있음, 진행 중, 한 센터에서 끝까지 보여 줄 수 있다, 3개 가운데 2개 확인함, 주인이 볼 것 1개, 살펴볼 것 1개, 1차 시연까지, 지금 여기: 입고 검수 자동화, 실시간 재고')
  assert.match(G.rowLabel(b, w, b.milestones[0]), /5단계 가운데 1단계 틀을 정함, 「1차 시연」까지 1단계 남음, 늦은 과제: 문의 응대/)
  assert.equal(G.whoOf({ userId: b.people[1].id, text: '옛 이름' }, b), '한서준')
  for (const en of [false, true]) for (const x of b.wires) for (const l of x.levels) assert.doesNotMatch(G.cellLabel(b, x, l, { en }), /%|undefined|null/)
})
