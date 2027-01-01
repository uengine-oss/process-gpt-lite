// 프로젝트 목표의 화면 계산(src/goals.js — change project-goals-alignment): 패널(ProjectGoals.vue)과 전체 시트(ProjectGoalsSheet.vue)가 보이는 줄의
// 단계 · 알 · 갖춤/남음/멈춤 · 세는 말 · 숫자 · 고친 문서. 서버 · DB · 화면 없이.
//   GOU-U-01 단계 = 아래부터 이어서 다 확인된 단계 수(제안은 세지 않음), 초안에서 찾은 것은 「확인하면 N단계」로만 말함(이룬 것으로 보이지 않음)
//   GOU-U-02 줄: 알(이룸 · 고리) · 상태 · 남은 단계 — 다음 마일스톤이 바라지 않는 줄은 none
//   GOU-U-03 남은 줄은 멈춘 것 먼저, 띠는 갖춤 → 남음 → 멈춤, 줄 하나에 한 칸
//   GOU-U-04 세는 말: 0 은 빼고, 접은 머리는 짧게, 영어 · 어디에도 퍼센트가 없다
//   GOU-U-05 확인할 것: 제안된 체크 · 다시 볼 체크 · KPI 제안을 셈
//   GOU-U-06 화면 읽기 이름 · 관점의 이름
//   GOU-U-07 숫자: 쉼표 · 빈칸 · 숫자 아님, 단위 붙이기
//   GOU-U-08 목표 고치기: 사람의 것으로 고정 · 지금 숫자가 바뀌면 근거를 떼고 날을 적음 · 그대로면 남김 · PUT 문서에 서버가 셈한 것은 없음
//   GOU-U-09 스킬: 입력창 글 · 여는 링크는 https github.com 뿐
//   GOU-U-10 「목표 정하기」의 첫 화면: 고친 칸은 근거를 떼고 보내고 · 닫았다 열면 그대로 돌아오고 · 무엇을 읽는지의 줄
//   GOU-U-11 초안의 연산을 빈 보드에: 얹지 못한 것은 빼고 셈 · 비어 온 줄은 단계마다 하나 · 보내는 목표의 줄은 key (change goals-board 4.3)
//   GOU-U-12 열 수 없는 근거의 말 · 문서의 자리 · 읽은 것과 못 읽은 것 · 물음에 답한 말
import test from 'node:test'
import assert from 'node:assert/strict'
import * as G from '../../src/goals.js'
import { frame, OPS } from './fixtures/goalsBoard.mjs'
import { applyOps } from '../shared/boardOps.js'

const ck = (id, state, more = {}) => ({ id, text: `체크 ${id}`, state, by: 'assistant', ...more })
const lv = (name, ...checks) => ({ id: name, name, checks })
const OPP = { id: 'w1', key: 'opportunity', view: 'customer', title: '기회', levels: [lv('찾음', ck('a', 'done')), lv('해결책이 필요함', ck('b', 'done')), lv('가치를 확인함', ck('c', 'open'), ck('d', 'done')), lv('해 볼 만함', ck('e', 'open'))] }
const STK = { id: 'w2', key: 'stakeholders', view: 'customer', title: '이해관계자', levels: [lv('누구인지 앎', ck('f', 'done')), lv('대표가 정해짐', ck('g', 'proposed', { evidence: { text: '말' } })), lv('함께 참여함', ck('h', 'proposed'))] }
const WORK = { id: 'w3', key: 'work', view: 'work', title: '일', levels: [lv('시작함', ck('i', 'done')), lv('준비됨', ck('j', 'open'))] }
const REQ = { id: 'w4', key: 'requirements', view: 'solution', title: '요구', levels: [lv('떠올림', ck('k', 'open'))] }
const S = { id: 'row1', canEdit: true, today: '2026-12-26', goals: [{ id: 'g1', title: '회신을 하루로', kpi: { name: '회신', unit: '일', base: 3, now: 2.2, target: 1, nowFrom: { text: 'x' }, nowAt: 't0' } }],
  wires: [WORK, OPP, REQ, STK], targets: { m1: { w1: 3, w2: 2, w3: 1 } }, next: { milestone: { id: 'm1', title: '시범 운영 시작', date: '2027-01-12' }, wires: [{ id: 'w1', want: 3, status: 'stuck' }, { id: 'w2', want: 2, status: 'left' }, { id: 'w3', want: 1, status: 'met' }] } }

test('GOU-U-01 단계는 아래부터 이어서 다 확인된 단계 수', () => {
  assert.equal(G.levelOf(OPP), 2)
  assert.equal(G.levelName(OPP), '해결책이 필요함')
  assert.equal(G.levelOf(STK), 1)
  assert.equal(G.foundLevel(STK), 3)
  assert.equal(G.ifConfirmed(STK), '확인하면 3단계 「함께 참여함」')
  assert.equal(G.ifConfirmed(STK, true), 'Level 3, “함께 참여함”, once confirmed')
  assert.equal(G.ifConfirmed({ ...STK, level: 3 }), '')
  assert.deepEqual([G.ifConfirmed(OPP), G.ifConfirmed(REQ)], ['', ''], '한 단계를 다 채우지 못하면 말하지 않는다')
  assert.equal(G.levelOf(REQ), 0)
  // (the server's own count wins; a level with no checkpoint is never climbed by itself)
  assert.equal(G.levelOf({ ...OPP, level: 1 }), 1)
  assert.equal(G.levelOf({ levels: [lv('빈', )] }), 0)
})
test('GOU-U-02 줄의 알 · 상태 · 남은 단계, 관점 순서', () => {
  const rows = G.rowsOf(S)
  assert.deepEqual(rows.map((r) => r.title), ['기회', '이해관계자', '요구', '일'])
  const [o, , q] = rows
  assert.deepEqual(o.beads.map((b) => [b.on, b.want]), [[true, false], [true, false], [false, true], [false, false]])
  assert.deepEqual([o.status, o.gap, o.wantName], ['stuck', 1, '가치를 확인함'])
  assert.deepEqual([q.status, q.gap, q.beads.some((b) => b.want)], ['none', 0, false])
  assert.deepEqual(G.rowsOf(null), [])
})
test('GOU-U-03 멈춘 것 먼저 · 띠는 줄 하나에 한 칸', () => {
  const rows = G.rowsOf({ ...S, next: { ...S.next, wires: [{ id: 'w1', want: 3, status: 'left' }, { id: 'w2', want: 2, status: 'stuck' }, { id: 'w3', want: 1, status: 'met' }] } })
  assert.deepEqual(G.todoRows(rows).map((r) => r.title), ['이해관계자', '기회'])
  assert.deepEqual(G.segments(rows).map((x) => x.status), ['met', 'left', 'stuck'])
  assert.deepEqual(G.countsOf(rows), { met: 1, left: 1, stuck: 1 })
  assert.deepEqual(G.metRows(rows).map((r) => r.title), ['일'])
})
test('GOU-U-04 세는 말 — 퍼센트는 어디에도 없다', () => {
  assert.equal(G.countsText({ met: 3, left: 3, stuck: 1 }), '3개 갖춤 · 3개 남음 · 1개 멈춤')
  assert.equal(G.countsText({ met: 3, left: 3, stuck: 1 }, { short: true }), '3 갖춤 · 3 남음 · 1 멈춤')
  assert.equal(G.countsText({ met: 7, left: 0, stuck: 0 }), '7개 갖춤')
  assert.equal(G.countsText({}), '0개 갖춤')
  assert.equal(G.countsText({ met: 1, left: 2, stuck: 0 }, { en: true }), '1 reached · 2 to go')
  const words = G.rowsOf(S).flatMap((r) => [G.rowWord(r), G.rowWord(r, true), G.rowLabel(r), G.rowLabel(r, true)]).join(' ')
  assert.ok(!words.includes('%'))
})
test('GOU-U-05 확인할 것의 수', () => {
  assert.equal(G.asksCount(S), 2)
  assert.equal(G.asksCount({ ...S, goals: [{ id: 'g', kpi: { proposed: { now: 2 } } }], wires: [{ ...OPP, levels: [lv('찾음', ck('a', 'done', { reopen: { text: '아님' } }))] }] }), 2)
  assert.ok(G.isEmpty(null) && G.isEmpty({ empty: true }) && !G.isEmpty(S))
})
test('GOU-U-06 화면 읽기 이름 · 관점의 이름', () => {
  assert.equal(G.rowLabel(G.rowsOf(S)[0]), '기회, 4단계 가운데 2단계 해결책이 필요함, 멈춤, 「가치를 확인함」까지 필요')
  assert.deepEqual(G.VIEWS.map((v) => G.viewName(v)), ['고객', '솔루션', '일하는 방식'])
})
test('GOU-U-07 숫자', () => {
  assert.equal(G.numOf('1,200'), 1200)
  assert.equal(G.numOf(' '), null)
  assert.ok(Number.isNaN(G.numOf('하루')))
  assert.equal(G.kpiText(0, '건'), '0건')
  assert.equal(G.kpiText(2.2, '일'), '2.2일')
  assert.equal(G.kpiText(1200, 'days'), '1,200 days')
  assert.equal(G.kpiText(null, '일'), '')
  assert.equal(G.formBad({ title: ' ' }), 'title')
  assert.equal(G.formBad({ title: '줄이기', base: '셋' }), 'number')
  assert.equal(G.formBad({ title: '줄이기', base: '', now: '2', target: '1' }), null)
})
test('GOU-U-08 목표 고치기와 보내는 문서', () => {
  const was = S.goals[0]
  const same = G.goalFrom({ ...G.formOf(was), title: '회신을 하루 안에' }, was, 't1')
  assert.deepEqual([same.id, same.title, same.by, same.pinned, same.kpi.nowAt, same.kpi.nowFrom.text], ['g1', '회신을 하루 안에', 'person', true, 't0', 'x'])
  const moved = G.goalFrom({ ...G.formOf(was), now: '1.8', milestone: 'm1' }, was, 't1')
  assert.deepEqual([moved.kpi.now, moved.kpi.nowAt, moved.kpi.nowFrom, moved.milestone], [1.8, 't1', undefined, 'm1'])
  const bare = G.goalFrom({ title: '확대 결정', name: '', base: '', now: '', target: '' }, null, 't1')
  assert.match(bare.id, /^[0-9a-f]{8}$/)
  assert.equal(bare.kpi, undefined)
  const doc = G.docOf({ ...S, wires: [{ ...OPP, level: 2, levelName: 'x', proposed: 0, lastChangeAt: 't' }] })
  assert.deepEqual(Object.keys(doc), ['goals', 'wires', 'targets'])
  assert.deepEqual(Object.keys(doc.wires[0]).sort(), ['id', 'key', 'levels', 'title', 'view'])
  assert.equal(G.withGoal(doc, moved).goals.length, 1)
  assert.equal(G.withGoal(doc, bare).goals.length, 2)
  assert.equal(G.withoutGoal(doc, 'g1').goals.length, 0)
})
test('GOU-U-09 스킬의 글과 링크', () => {
  assert.equal(G.trySkill({ name: 'proposal-draft', label: '제안서 초안 쓰기' }, '이득을 적은 자료'), '「제안서 초안 쓰기」 스킬 (proposal-draft)로 해 줘: 이득을 적은 자료')
  assert.equal(G.trySkill({ name: 'memo' }, ''), '「memo」 스킬로 해 줘:')
  assert.equal(G.githubUrl('https://github.com/a/b/tree/main/x'), 'https://github.com/a/b/tree/main/x')
  for (const bad of ['javascript:alert(1)', 'http://github.com/a/b', 'https://github.com.evil.test/a/b', 'https://evil.test', '', null]) assert.equal(G.githubUrl(bad), '', String(bad))
  assert.equal(G.repoOf('https://github.com/a/b/tree/main/x'), 'a/b')
  assert.equal(G.daysStill({ lastChangeAt: '2026-12-01T00:00:00Z' }, Date.parse('2026-12-10T12:00:00Z')), 9)
  assert.equal(G.daysStill({}), null)
})
test('GOU-U-10 채워진 첫 화면', () => {
  const ev = { messageId: 'm', kind: 'file', name: '계획.docx', text: '월 3건 이하' }
  const first = { purpose: { text: '왜', evidence: ev }, goals: [{ id: 'g1', title: '하나', evidence: ev, success: { text: '', question: '무엇을 보면?' } }, { id: 'g2', title: '둘', evidence: ev, success: { text: '기준', evidence: ev } }],
    asks: [{ id: 'way', label: '일하는 방법', text: '', question: '어떻게?' }] }
  const f = G.firstForm(first)
  assert.deepEqual([G.sourceNow(f.purpose), f.goals[0].success.question, f.goals[0].success.was], [ev, '무엇을 보면?', ''])
  f.purpose.text = '고친 까닭'
  assert.equal(G.firstForm({ ...first, purposeWas: '전' }).purposeWas, '전')
  assert.equal(G.sourceNow(f.purpose), null, '사람이 고친 말에는 그 근거를 붙이지 않는다')
  f.goals[0].goal = { ...f.goals[0].goal, title: '고친 하나', by: 'person' }
  f.goals[0].success.text = ' 열 건 가운데 여덟 '
  const sent = G.confirmedForm(f)
  assert.deepEqual(sent.goals.map((g) => [g.title, g.success, !!g.evidence, g.by]), [['고친 하나', '열 건 가운데 여덟', false, 'person'], ['둘', '기준', true, 'assistant']])
  assert.deepEqual(sent.answers, [{ id: 'way', q: '어떻게?', skipped: true }])
  // closed and opened again: what the server kept
  const back = G.backToForm(first, { ...sent, answers: [{ id: 'way', q: '어떻게?', a: '매주' }] })
  assert.deepEqual([back.purpose.text, back.goals.map((g) => g.goal.title), back.goals[0].success.text, back.asks[0].text, G.sourceNow(back.goals[1].success)], ['고친 까닭', ['고친 하나', '둘'], '열 건 가운데 여덟', '매주', ev])
  assert.equal(G.sourceText(ev), '파일에서 · 계획.docx')
  assert.equal(G.sourceText({ kind: 'mail' }, true), 'From a received mail')
  const at = (progress) => G.readingSteps({ kind: 'start', progress }).map((x) => x.state)
  assert.deepEqual([at({}), at({ step: 'files', files: 9, file: 3, name: 'x' }), at({ step: 'write', messages: 30, files: 9 })], [['now', 'next', 'next'], ['done', 'now', 'next'], ['done', 'done', 'now']])
  assert.equal(G.readingSteps({ progress: { step: 'files', files: 9, file: 3, name: '계획.docx' } })[1].text, '산출물 3/9 · 계획.docx')
  assert.deepEqual(G.readingSteps({ kind: 'start', status: 'queued', progress: {} }).map((x) => x.text), ['차례를 기다리고 있어요. 앞의 초안이 끝나면 시작해요'])
  const put = (progress) => G.readingSteps({ kind: 'draft', progress })
  assert.deepEqual([put({ step: 'write', messages: 3 }).map((x) => x.state), put({ step: 'lines', messages: 3, done: 3, total: 8 }).map((x) => x.state)], [['done', 'done', 'now', 'next'], ['done', 'done', 'done', 'now']])
  assert.ok(put({ step: 'lines', done: 3, total: 8 })[3].text.endsWith(' 3/8') && put({ step: 'write' })[3].text.length > 3)
  assert.deepEqual([ev, { mail: 'a' }, { kind: 'file', key: 'k' }, { kind: 'note' }].map(G.staysWith), [true, true, false, false], '정한 뒤에도 남는 근거')
})
test('GOU-U-11 초안의 연산을 빈 보드에', () => {
  const all = G.layDraft(frame(), OPS, 'draft-1')
  assert.deepEqual([all.dropped, all.ops.length, all.board.rev, all.board.initiatives.length, all.board.wires.every((w) => w.level === 0)], [0, OPS.length, 'draft-1', 3, true])
  assert.equal(all.board.wires.flatMap((w) => w.levels.flatMap((l) => l.checks)).filter((c) => c.state === 'proposed').length, 2, '찾은 것은 제안일 뿐')
  // a milestone taken out since the draft was made: its lines go, the rest stands
  const less = G.layDraft(frame({ milestones: frame().milestones.slice(0, 2) }), OPS)
  assert.deepEqual([less.dropped, Object.keys(less.board.targets).length, less.ops.length], [7, 2, OPS.length - 7])
  assert.deepEqual([G.layDraft(frame(), []).ops, G.layDraft(frame(), null).board.wires.length], [[], 7])
  // a row whose answer did not come
  const some = G.layDraft(frame(), OPS.filter((o) => o.wire !== 'team')), fill = G.fillOps(some.board)
  assert.deepEqual([fill.length, new Set(fill.map((o) => o.wire)).size, fill[0].text], [5, 1, '「씨앗」에 이르렀는지 확인했어요'])
  assert.deepEqual(G.fillOps(some.board, [{ op: 'add_check', wire: 'team', level: 1 }]), [], '사람이 넣은 줄에는 더하지 않는다')
  assert.ok(applyOps(some.board, fill, { owner: true }).board.wires.every((w) => w.levels.some((l) => l.checks.length)))
  assert.deepEqual(G.fillOps(all.board), [])
  const doc = G.draftDoc({ goals: [{ id: 'g', title: '하나', wire: 'w9' }, { id: 'h', title: '둘', wire: 'x' }], stakeholders: [{ id: 's', role: '센터장', wire: 'stakeholders' }], wires: [{ id: 'w9', key: 'result' }, { id: 'x', key: 'custom' }, { id: 'st', key: 'stakeholders' }] })
  assert.deepEqual([doc.goals.map((g) => g.wire), doc.stakeholders[0].wire, Object.keys(doc)], [['result', 'new:x'], 'stakeholders', ['goals', 'stakeholders']])
})
test('GOU-U-12 근거와 읽은 것의 말', () => {
  const texts = [{ mail: 'a', ownerOnly: true }, { file: 'hidden', ownerOnly: true }, { messageId: 'm', ownerOnly: true }].map((e) => G.shutText(e))
  assert.ok(texts[0].includes('메일') && texts[1].includes('문서') && !texts[1].includes('메일') && texts[2].includes('메시지'))
  assert.equal(G.shutText({ mail: 'a', text: '말' }), '')
  assert.deepEqual(G.folderFile('folder:daon-warehouse:기획/계획: 초안.docx'), { slug: 'daon-warehouse', path: '기획/계획: 초안.docx' })
  assert.deepEqual([G.folderFile('hidden'), G.folderFile(null)], [null, null])
  assert.deepEqual(G.unreadText({ name: '일정.pdf', place: '21~40쪽', why: 'limit' }), { name: '일정.pdf · 21~40쪽', why: '너무 길거나 많아서 다 읽지 못했어요' })
  assert.ok(G.unreadText({ name: 'x', why: '새 까닭' }).why.length > 3)
  assert.equal(G.unreadText({ name: '점심 메뉴.xlsx', why: 'skip' }).why, '목표와 관련이 없어 보여 건너뛰었어요')
  assert.equal(G.readingSteps({ kind: 'reread', progress: { step: 'files', files: 0, file: 0, name: '읽은 내용을 합치는 중' } })[1].text, '읽은 내용을 합치는 중')
  assert.deepEqual([G.readText({ messages: 420, files: 14 }), G.readText({ messages: 0, files: 1 }, true), G.readText(null)], ['대화 420개와 문서 14개를 읽었어요.', 'Read 1 document.', ''])
  assert.equal(G.answeredText('시연을 옮겨 줘', [{ text: '어느 시연인가요?', answer: ' 1차 시연 ' }]), '시연을 옮겨 줘\n(물음: 어느 시연인가요? 답: 1차 시연)')
})

test('GBS-V-01 다시 읽어 찾은 것: 보드에 이미 있는 것은 빼고, 고른 것만', async () => {
  const { sample } = await import('./fixtures/goalsBoard.mjs'), b = sample(), old = b.wires[0].levels[0].checks[0]
  const ops = [{ op: 'add_initiative', id: 'new:i1', title: b.initiatives[0].title }, { op: 'add_initiative', id: 'new:i2', title: '반품 처리' }, { op: 'add_check', id: 'new:k1', wire: 'work', level: 2, text: old.text }, { op: 'add_check', id: 'new:k2', wire: 'work', level: 2, text: '반품 규칙을 정했다', initiative: 'new:i1' },
    { op: 'add_check', id: 'new:k3', wire: 'work', level: 2, text: '반품 상자를 읽는다', initiative: 'new:i2' }, { op: 'edit_check', check: 'result-3-1', due: '2027-05-01', assignee: { text: '다른 팀' } }, { op: 'edit_check', check: old.id, due: '2027-05-01' }, { op: 'edit_check', check: 'gone', due: '2027-05-01' }]
  const left = G.stillNew(b, ops)
  assert.deepEqual(left.map((o) => [G.foundKey(o), o.initiative || null]), [['new:i2', null], ['new:k2', b.initiatives[0].id], ['new:k3', 'new:i2'], [`edit_check:${old.id}`, null]])
  assert.deepEqual(G.chosenOf(left, ['new:k3', 'new:k2']).map((x) => [x.key, x.op.initiative]), [['new:k2', b.initiatives[0].id], ['new:k3', null]], '과제를 고르지 않으면 모두의 것으로')
  assert.deepEqual(G.chosenOf(left, ['new:i2', 'new:k3']).map((x) => x.op.initiative), [undefined, 'new:i2'])
  assert.deepEqual(G.foundOf(null), { read: null, unread: [], conflicts: [], unplaced: [] })
  const going = G.readingSteps({ kind: 'reread', status: 'running', progress: { step: 'files', files: 9, file: 3, name: '계획.docx', chunk: 4, chunks: 40 } })
  assert.deepEqual(going.map((x) => [x.text, x.state]), [['대화 · 원칙 · 마일스톤을 읽었어요', 'done'], ['산출물 3/9 · 계획.docx (4/40)', 'now'], ['지금 보드와 비교하기', 'next']])
  assert.deepEqual([G.aboutText({ about: 176, seconds: 10 }), G.aboutText({ about: 930, seconds: 600 }), G.aboutText({ about: 176, seconds: 177 }), G.aboutText({ seconds: 5 }), G.aboutText(null), G.aboutText({ about: 930 }, true)], ['전체 3분쯤 걸려요', '전체 16분쯤 걸려요', '예상보다 오래 걸리고 있어요', '', '', 'About 16 min in all'])
  assert.deepEqual([G.sinceText({ seconds: 59 }), G.sinceText({ seconds: 185 })], ['', '시작한 지 3분 됐어요'])
  assert.deepEqual([G.placeText({ name: 'a.docx', place: '표 2' }), G.placeText({ messageId: 'm' }), G.placeText({ mail: 'm' }), G.placeText(null)], ['a.docx · 표 2', '대화에서', '받은 메일에서', ''])
})
test('GOU-U-13 찾아 둔 초안을 보드의 변경으로: 더한 줄 · 근거가 있는 것만 찾음 · 단계 목표 (goals-show-stored)', () => {
  const lv = (name, checks = []) => ({ name, checks })
  const d = { wires: [
    { id: 'w1', key: 'work', title: '업무', levels: [lv('찾음', [{ id: 'c1', text: '흐름을 그렸다', state: 'proposed', evidence: { messageId: 'm1' } }, { id: 'c2', text: '담당을 정했다', state: 'open' }]), lv('맞춤')] },
    { id: 'w2', key: 'custom', title: '안전', view: 'result', about: '현장', levels: [lv('시작', [{ id: 'c3', text: '점검표', state: 'proposed' }])] },
  ], targets: { ms1: { w1: 2, gone: 1 } } }
  const by = 'assistant'
  assert.deepEqual(G.draftOps(d), [
    { op: 'add_wire', id: 'new:w2', title: '안전', view: 'result', about: '현장', levels: ['시작'], by },
    { op: 'add_check', id: 'new:c1', wire: 'work', level: 1, text: '흐름을 그렸다', found: { messageId: 'm1' }, by },
    { op: 'add_check', id: 'new:c2', wire: 'work', level: 1, text: '담당을 정했다', by },
    { op: 'add_check', id: 'new:c3', wire: 'new:w2', level: 1, text: '점검표', by },
    { op: 'set_target', milestone: 'ms1', wire: 'work', level: 2 },
  ])
  assert.deepEqual([G.draftOps(null), G.draftOps({})], [[], []])
})
