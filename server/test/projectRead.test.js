// 전체 읽기의 순수한 부분(change goals-board, 갈래 A) — 문서에서 본문 · 표 · 그림을 자리와 함께 꺼내기, 조각내기, 옮긴 구절 찾기, 합치기, 보드의 연산. DB 도 모델도 없이. 자료는 지어낸 것이다.
//   GB-R-01 docx · pptx · xlsx · md · csv: 표의 행은 한 줄로, 색칠한 셀은 그 위의 머리글로, 자리가 붙는다 · 그림은 큰 것만, 되풀이되는 장식은 빼고
//   GB-R-02 깨진 파일 · 모르는 형식 · 모델이 볼 수 없는 그림은 까닭과 함께 · PDF 는 쪽마다의 글과 그림이 있는 쪽
//   GB-R-03 조각: 상한을 넘지 않고, 빠지는 글이 없고, 가운데를 고쳐도 먼 조각은 그대로다 · 갈린 표에는 머리글이 다시 붙는다
//   GB-R-04 후보: 조각에 없는 구절 · 틀린 날짜는 버린다 · 표시를 빼고 옮긴 구절은 찾는다
//   GB-R-05 합치기: 같은 날짜는 하나로, 다른 날짜는 둘 다 · 없는 번호와 빠뜨린 일은 알려 준다 · 나눠 보낸 답은 더해진다
//   GB-R-06 연산: 준비하는 일은 「일」 줄 앞 단계 · 날짜와 담당과 자리는 정리의 것 · 아무도 말하지 않은 일도 들어간다 · 못 하는 연산만 빠진다
//   GB-R-07 다시 읽기: 있는 것은 덮어쓰지 않고 빈 칸만 채운다 · 사람이 뺀 것은 다시 내지 않는다 · 날짜가 다르면 알린다
//   GB-R-08 초안이 더한 줄(custom)은 줄을 더하는 연산과 그 줄의 확인할 것 · 마일스톤의 단계가 되고, 보드가 쓰지 않은 날짜는 unplaced 로 남는다
// Run: cd server && node --test test/projectRead.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { execFileSync } from 'node:child_process'

process.env.PRO_BACKGROUND = '0'
const F = await import('../lib/projectReadFiles.js'), RD = await import('../lib/projectRead.js'), M = await import('../lib/projectReadMerge.js'), O = await import('../lib/projectReadOps.js')
const { applyOps, boardOf } = await import('../shared/boardOps.js')
const { docx, pptx, pdf, picture, ROOMS, plan } = await import('../eval/goalsStart/rooms.mjs')
const { breaks } = await import('./fixtures/goalsModel.mjs')
const RULES = JSON.parse(fs.readFileSync(new URL('../../skills/project-goals/rules.json', import.meta.url), 'utf8')), K = RULES.read
const M1 = '11111111-1111-4111-8111-111111111111'
const PNG = (w, h) => { const b = Buffer.alloc(40); b.write('\x89PNG\r\n\x1a\n', 0, 'latin1'); b.writeUInt32BE(13, 8); b.write('IHDR', 12); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b }

test('GB-R-01 문서의 본문 · 표 · 그림을 자리와 함께', async () => {
  let d = await F.readDocument('docx', await docx(['머리말', [['과제', '1월', '2월', '3월'], ['입고', { fill: '3B7DD8' }, { fill: '3B7DD8' }, ''], [{ text: '함께', span: 2 }, '끝', '']], '맺음말', { picture: picture() }, { picture: PNG(40, 40) }]))
  assert.deepEqual(d.units.map((u) => [u.text, u.place]), [['머리말', ''], ['과제 | 1월 | 2월 | 3월', '표 1'], ['입고 | ■ 1월 ~ 2월', '표 1'], ['함께 |  | 끝', '표 1'], ['맺음말', '']])
  assert.equal(d.units[3].head, '과제 | 1월 | 2월 | 3월\n입고 | ■ 1월 ~ 2월')
  assert.deepEqual([d.pictures.map((p) => [p.place, p.type]), d.unread], [[['그림 1', 'image/png']], []], '작은 그림은 읽지 않는다')
  const logo = { text: ['쪽'], picture: PNG(900, 400) }
  d = await F.readDocument('pptx', await pptx([{ text: ['표지'] }, { text: ['둘째', '셋째'], picture: picture() }]))
  assert.deepEqual([d.units.map((u) => [u.text, u.place]), d.pictures.map((p) => p.place)], [[['표지', '1쪽'], ['둘째', '2쪽'], ['셋째', '2쪽']], ['2쪽 그림']])
  assert.equal((await F.readDocument('pptx', await pptx([logo]))).pictures.length, 1)
  const fair = await ROOMS.fair()
  d = await F.readDocument('xlsx', fair.files[0].buf)
  assert.deepEqual([d.units[2].place, d.units[2].text], ['시트 「일정」', '전시 | 부스 도면 그리기 | ■ 2027-02-08 주 ~ 2027-02-22 주'])
  assert.deepEqual(F.lines('# 제목\n\n글\n| 가 | 나 |\n| 다 | 라 |\n| 마 | 바 |', 'md').map((u) => [u.text, u.place, !!u.head]), [['# 제목', '「제목」', false], ['글', '「제목」', false], ['| 가 | 나 |', '「제목」', false], ['| 다 | 라 |', '「제목」', true], ['| 마 | 바 |', '「제목」', true]])
  assert.deepEqual(F.lines('이름,날\n가,1', 'csv')[1], { text: '가,1', place: '2행', head: '이름,날' })
})

const have = (c) => { try { execFileSync(c, ['-v'], { stdio: 'ignore' }); return true } catch { return false } }
test('GB-R-02 읽을 수 없는 것은 까닭과 함께', async (t) => {
  for (const [ext, buf, why] of [['docx', Buffer.from('zip 이 아니다'), 'open'], ['pptx', await docx(['글']), 'open'], ['xlsx', Buffer.from('x'), 'open'], [null, Buffer.from([0, 1, 2]), 'kind']]) await assert.rejects(F.readDocument(ext, buf), (e) => e.unread === why, String(ext))
  const emf = await F.readDocument('docx', await docx([{ picture: Buffer.alloc(30_000, 7) }]))
  assert.deepEqual([emf.pictures, emf.unread], [[], [{ why: 'picture', place: '그림 1' }]])
  await t.test('pdf', { skip: !have('pdftotext') && 'poppler 가 없다' }, async () => {
    const d = await F.readDocument('pdf', pdf([{ text: 'First page words' }, { text: 'Schedule below', picture: true }]))
    assert.deepEqual([d.units.map((u) => [u.text.trim(), u.place]), d.pictures, d.pages], [[['First page words', '1쪽'], ['Schedule below', '2쪽']], [{ place: '2쪽', page: 2 }], 2])
  })
})

test('GB-R-03 조각', async () => {
  const units = (await F.readDocument('docx', await plan())).units, all = (list) => list.map((p) => p.map((u) => u.text).join('\n'))
  for (const max of [3000, K.chunkChars]) { const p = RD.pieces(units, max); assert.ok(all(p).every((x) => x.length <= max)); assert.equal(RD.bare(all(p).join('')), RD.bare(units.map((u) => u.text).join('')), '빠지는 글이 없다') }
  const was = all(RD.pieces(units, 3000)), now = all(RD.pieces(units.map((u, i) => (i === 40 ? { ...u, text: `${u.text} 새로 적은 말이다.` } : u)), 3000))
  assert.ok(was.length > 8 && now.filter((x) => !was.includes(x)).length <= 3, `고친 곳 가까이만: ${now.filter((x) => !was.includes(x)).length}`)
  assert.equal(all(RD.pieces([{ text: '가'.repeat(9000) }], 3000)).join('').replace(/\n/g, '').length, 9000, '한 문단이 길어도')
})

const piece = { units: [{ text: '새로 | 2027-01-04 | 끝', place: '표 2', head: '과제 | 시작 | 끝' }, { text: '**하루** 안에\n나간다', place: '「목표」' }] }
test('GB-R-04 후보는 꼴만 본다', () => {
  const none = { about: '', lead: '', starts: '', due: '', when: '', from: '' }, f = (x) => RD.readFound({ found: [{ ...none, kind: 'task', text: '일', quote: '새로 | 2027-01-04', ...x }] }, piece, 9)
  assert.equal(f({}).length, 1)
  for (const bad of [{ quote: '없는 구절이다' }, { quote: '하루' }, { kind: 'x' }, { text: ' ' }]) assert.equal(f(bad).length, 0, JSON.stringify(bad))
  assert.deepEqual([f({ starts: '2027-01-04', due: '2027-01-01' })[0].starts, f({ starts: '2027-02-31', due: '2027-03-01' })[0].starts, f({ due: '1월 4일' })[0].due, f({ starts: '2027-01-04' })[0].starts], [undefined, undefined, undefined, '2027-01-04'])
  assert.deepEqual([RD.locate(piece, '', '하루 안에 나간다').place, RD.locate(piece, '', '2027-01-04 | 끝').place, RD.locate(piece, '', '과제 | 시작').place], ['「목표」', '표 2', '표 2'])
  const chat = { chat: true, units: [{ ref: 'm1', text: '같은 말이에요', messageId: 'a' }, { ref: 'm2', text: '같은 말이에요', messageId: 'b' }] }
  assert.deepEqual([RD.locate(chat, 'm2', '같은 말이에요').messageId, RD.locate(chat, 'm9', '같은 말이에요').messageId], ['b', 'a'])
  assert.equal(breaks({ found: [{ ...none, kind: 'aim', text: '', quote: '' }] }, RD.readSchema()), '')
})

const doc = (place, text) => ({ messageId: M1, kind: 'file', name: '계획.docx', place, text }), told = (text) => ({ messageId: M1, kind: 'message', text })
const FINDS = [{ kind: 'task', text: '계약서 초안', from: told('계약서 초안을 써 줘') }, { kind: 'aim', text: '기록을 빨리 찾는다', from: doc('', '사흘에서 10분으로') }, { kind: 'task', text: '화면을 만든다', lead: '개발팀', starts: '2027-01-04', due: '2027-02-05', from: doc('표 1', '화면 | 개발팀') },
  { kind: 'date', text: '화면 끝', due: '2027-02-05', from: told('화면은 2월 5일까지') }, { kind: 'date', text: '모의 감사', due: '2027-04-16', from: doc('표 1', '모의 감사 | 4-16') }, { kind: 'date', text: '모의 감사', due: '2027-04-23', from: told('모의 감사는 23일') }, { kind: 'done', text: '도장을 찍음', from: told('도장은 1월 8일에 찍었어') }].map((c, i) => ({ id: `c${i + 1}`, ...c }))
const ANSWER = { purpose: { text: '품질 기록을 빨리 찾는다', refs: ['c2', 'c99'] }, initiatives: [{ title: '기록 전산화', about: '', lead: '', refs: ['c3'], dated: [] }, { title: '근거 없는 과제', about: '', lead: '', refs: [], dated: [] }], prepare: [{ text: '계약을 맺었다', done: true, refs: ['c1', 'c7'], dated: [] }],
  steps: [{ text: '화면을 만들었다', initiative: 1, lead: '개발팀', done: false, refs: ['c3', 'c4'], dated: ['c3', 'c4'] }, { text: '모의 감사를 마쳤다', initiative: 2, lead: '', done: false, refs: ['c5', 'c6'], dated: ['c5', 'c6'] }, { text: '지어낸 일', initiative: 0, lead: '', done: false, refs: ['c50'], dated: [] }], keep: [], drop: [] }
const digest = () => M.sorted(ANSWER, FINDS, K).digest
test('GB-R-05 합치기', () => {
  const d = digest()
  assert.equal(breaks(ANSWER, M.mergeSchema()), '')
  assert.deepEqual([d.purpose.refs, d.initiatives.map((i) => i.title), d.steps.map((s) => [s.text, s.initiative])], [['c2'], ['기록 전산화'], [['화면을 만들었다', 'i1'], ['모의 감사를 마쳤다', '']]], '근거가 없는 것은 싣지 않는다')
  assert.deepEqual([d.steps[0].starts, d.steps[0].due, d.steps[1].due, d.steps[1].conflict.map((c) => [c.due, c.from.kind])], ['2027-01-04', '2027-02-05', undefined, [['2027-04-16', 'file'], ['2027-04-23', 'message']]])
  assert.deepEqual([d.prepare[0].proof, [...M.onlyPrepare(d)]], ['c7', ['c1', 'c7']])
  assert.deepEqual(M.conflictsOf(d).map((c) => [c.title, c.dates.length]), [['모의 감사를 마쳤다', 2]])
  const { problems } = M.sorted(ANSWER, [...FINDS, { id: 'c8', kind: 'task', text: '교육', due: '2027-05-07', from: doc('', '교육') }], K)
  assert.ok(problems.length === 3 && problems[0].includes('c99, c50') && problems[1].includes('근거 없는 과제 / 지어낸 일') && problems[2].endsWith(': c8 교육'), JSON.stringify(problems))
  // sent in parts: put together, and the same thing sent again takes the place of the one before
  const [one, two] = [{ ...ANSWER, steps: ANSWER.steps.slice(0, 1) }, { steps: [{ ...ANSWER.steps[0], lead: '품질팀' }, ANSWER.steps[1]], keep: ['c2'], skip: ['r4'] }], all = M.added(M.added(null, one), two)
  assert.deepEqual([all.purpose.text, all.initiatives.length, all.steps.map((x) => x.lead), all.keep, all.skip], [ANSWER.purpose.text, 2, ['품질팀', ''], ['c2'], ['r4']])
  assert.equal(M.sorted({}, [], K).digest, null)
  // a task that went into the purpose or among the rest is on no row: told, and put in by its own words when it is left out again; not to be done is said (drop)
  const late = { id: 'c8', kind: 'task', text: '교육을 마친다', lead: '교육팀', starts: '2027-05-03', due: '2027-05-07', from: doc('', '교육') }, all8 = [...FINDS, late], hid = { ...ANSWER, purpose: { text: '교육을 마친다', refs: ['c8'] }, keep: ['c8'] }
  assert.ok(M.sorted(hid, all8, K).problems.at(-1).includes('c8') && !M.sorted(hid, all8, K).digest.steps.some((x) => x.due === '2027-05-07'))
  const put = M.sorted(hid, all8, K, { fill: true })
  assert.deepEqual([put.filled, put.digest.steps.filter((x) => x.due === '2027-05-07').map((x) => [x.text, x.lead, x.starts])], [['c8'], [['교육을 마친다', '교육팀', '2027-05-03']]])
  assert.ok(!M.sorted({ ...hid, drop: ['c8'] }, all8, K).problems.some((x) => x.includes('c8')) && !M.sorted({ ...hid, drop: ['c8'] }, all8, K, { fill: true }).filled)
  // never put in order at all: what was found, as it was found
  const as = M.plain([...all8, { ...late, id: 'c9' }], K)
  assert.deepEqual([as.purpose.text, as.steps.map((x) => x.text), as.keep], ['', ['계약서 초안', '화면을 만든다', '교육을 마친다'], ['c2']])
})

const setOf = () => ({ wires: RULES.wires.map((w) => ({ id: `id-${w.key}`, key: w.key, levels: w.levels.ko.map((n) => ({ checks: [{ text: `「${n}」 확인` }] })) })), targets: { ms1: { 'id-result': 2 }, gone: { 'id-work': 1 } } })
const draftOps = async (got = {}, steps = { result: [{ ref: 's1', level: 2 }], work: [{ ref: 'p1', level: 1 }] }) => O.opsOf({ d: digest(), bones: { steps }, got, set: setOf(), R: RULES, milestones: [{ id: 'ms1', title: '시연', date: '2027-03-01' }] })
test('GB-R-06 정리에서 보드의 연산까지', async () => {
  const { toBoard } = await import('../lib/projectBoardStore.js'), empty = toBoard(null, { initiatives: [], abouts: [], milestones: [] }, { R: RULES, milestones: [{ id: 'ms1', title: '시연', date: '2027-03-01' }], set: false }).board
  const got = { result: RULES.wires.find((w) => w.key === 'result').levels.ko.map((_, i) => ({ checks: i === 1 ? ['기록 화면을 보여 주었다', '검사실이 써 보았다'] : [], fields: i === 1 ? [{ ref: 's1' }, { initiative: 'i1' }] : [], about: i === 1 ? '한 공장에서 끝까지 보인다' : '', evidence: i === 1 ? [{ check: 2, confidence: 0.9, evidence: told('써 봤어') }] : [] })) }
  const { ops, unplaced } = await draftOps(got), { board } = applyOps(empty, ops, { owner: true, max: 1500 }), row = (k) => board.wires.find((w) => w.key === k)
  const [a, b] = row('result').levels[1].checks
  assert.deepEqual([a.text, a.starts, a.due, a.assignee, a.from.place, a.initiative, a.state], ['기록 화면을 보여 주었다', '2027-01-04', '2027-02-05', { text: '개발팀' }, '표 1', 'new:i1', 'open'], '날짜 · 담당 · 자리는 정리의 것')
  assert.deepEqual([b.state, b.confidence, b.initiative, row('result').levels[1].about], ['proposed', 0.9, 'new:i1', '한 공장에서 끝까지 보인다'])
  const p = row('work').levels[0].checks[0]
  assert.deepEqual([p.text, p.state, p.evidence.text], ['계약을 맺었다', 'proposed', '도장은 1월 8일에 찍었어'], '계약은 「일」 줄의 앞 단계 — 이루었다는 말이 있어도 주인이 확인한다')
  assert.ok(board.wires.every((w) => w.levels.every((l) => l.checks.length)), '빈 단계가 없다')
  assert.deepEqual([board.targets, unplaced.map((x) => x.text)], [{ ms1: { result: 2 } }, ['모의 감사를 마쳤다']])
  assert.equal(boardOf(board, 'new:i1').wires.find((w) => w.key === 'result').levels[1].checks.length, 2)
  // no line came at all: the steps stand where the frame put them, both days are written
  const bones = await draftOps({}, { result: [{ ref: 's1', level: 2 }, { ref: 's2', level: 4 }], work: [] }), adds = bones.ops.filter((o) => o.op === 'add_check')
  assert.ok(adds.some((o) => o.wire === 'result' && o.level === 4 && !o.due && o.text.includes('~ 2027-04-16 또는 ~ 2027-04-23')))
  assert.ok(adds.some((o) => o.wire === 'work' && o.level === 1 && o.text === '계약을 맺었다'), '뼈대가 빠뜨려도')
  const { ops: ok, left } = O.able(empty, [{ op: 'add_check', id: 'new:a', wire: 'work', level: 9, text: 'x' }, { op: 'add_check', id: 'new:b', wire: 'work', level: 1, text: 'x' }])
  assert.deepEqual([ok.length, left], [1, 1])
})

test('GB-R-07 다시 읽기는 덮어쓰지 않는다', async () => {
  const d = digest(), check = (id, o) => ({ id, text: id, state: 'open', initiative: null, assignee: null, starts: null, due: null, ...o })
  const board = { canEdit: true, people: [], milestones: [], targets: {}, initiatives: [{ id: 'old', title: '전산화', about: null, lead: { text: '품질팀' }, starts: null, due: null }], warnings: [],
    wires: ['work', 'result'].map((k) => ({ id: `w-${k}`, key: k, view: 'work', title: k, frame: k, levels: [1, 2].map((n) => ({ id: `${k}.${n}`, n, name: `${n}`, about: null, abouts: {}, checks: n === 1 ? [check(`${k}-1`, k === 'result' ? { assignee: { text: '사람이 정한 팀' }, due: '2027-02-10' } : {})] : [] })) })) }
  let r = O.rereadOps({ d, board, R: RULES, same: { i1: 'old', s1: 'result-1' }, place: { s2: { wire: 'w-result', level: 2 } } })
  assert.deepEqual(r.ops.map((o) => o.op).sort(), ['add_check', 'add_check', 'edit_check'])
  const edit = r.ops.find((o) => o.op === 'edit_check')
  assert.deepEqual([edit.starts, 'due' in edit, 'assignee' in edit], ['2027-01-04', false, false], '사람이 정한 날짜와 담당은 그대로')
  assert.deepEqual(r.conflicts.map((c) => [c.title, c.now?.due || null, c.dates.map((x) => x.due)]), [['result-1', '2027-02-10', ['2027-02-05']], ['모의 감사를 마쳤다', null, ['2027-04-16', '2027-04-23']]])
  assert.deepEqual(r.ops.filter((o) => o.op === 'add_check').map((o) => [o.wire, o.level]), [['w-work', 1], ['w-result', 2]])
  r = O.rereadOps({ d, board, R: RULES, same: { i1: 'gone', p1: 'gone', s1: 'gone', s2: 'gone' }, place: {} })
  assert.deepEqual(r.ops, [], '사람이 뺀 것은 다시 내지 않는다')
})

test('GB-R-08 더한 줄과 남은 날짜', async () => {
  const set = setOf(), d = await digest(), milestones = [{ id: 'ms1', title: '시연', date: '2027-03-01', end: null }], empty = (await import('../lib/projectBoardStore.js')).toBoard(null, { initiatives: [], abouts: [], milestones }, { R: RULES, milestones, set: false }).board
  set.wires.push({ id: 'wx', key: 'custom', view: 'work', title: '안전', levels: [{ name: '위험을 앎', checks: [{ text: '위험한 자리를 적었다', evidence: told('다 적었어'), confidence: 0.9 }] }, { name: '교육을 마침', checks: [{ text: '교육을 받았다' }] }, { name: '이어짐', checks: [] }] })
  set.targets.ms1.wx = 2
  d.cands.push({ id: 'c90', kind: 'date', text: '전산 심사', due: '2027-05-20', from: doc('표 3', '전산 심사 5/20') }, { id: 'c91', kind: 'date', text: '시연', due: '2027-03-01', from: doc('표 3', '시연 3/1') })
  const { ops, unplaced } = O.opsOf({ d, bones: { steps: {} }, got: {}, set, R: RULES, milestones }), { board } = applyOps(empty, ops, { owner: true, max: 1500 }), row = board.wires.at(-1)
  assert.deepEqual([row.id, row.key, row.title, row.levels.map((l) => l.name), row.levels.map((l) => l.checks.map((c) => [c.text, c.state]))], ['new:wx', 'custom', '안전', ['위험을 앎', '교육을 마침', '이어짐'], [[['위험한 자리를 적었다', 'proposed']], [['교육을 받았다', 'open']], []]])
  assert.equal(board.targets.ms1['new:wx'], 2)
  assert.deepEqual(unplaced.filter((x) => ['전산 심사', '시연'].includes(x.text)).map((x) => [x.text, x.due, x.from.place]), [['전산 심사', '2027-05-20', '표 3']], '이미 있는 마일스톤의 날은 빼고')
  const again = O.rereadOps({ d, board: { ...board, rev: 'r' }, R: RULES, same: {}, place: {} })
  assert.ok(again.unplaced.some((x) => x.text === '전산 심사') && again.unplaced.some((x) => x.text === d.steps[0].text), '줄을 정하지 못한 일도 남는다')
})
