// 일 정의가 읽는 엑셀 칸(spec pgpt-pro_process-ontology, 「에이전트가 만든 견적서와 배운 조건」): 점검 항목은 사람이 보는 글자로
// 판단해야 한다 — LibreOffice 가 글꼴이 섞인 칸을 rich text 로 저장하면 빈칸으로 읽혀 점검이 모두 ✗ 가 됐다(2026-11-13).
import { test } from 'node:test'
import assert from 'node:assert/strict'
import ExcelJS from 'exceljs'
import { cellText, sheetText, formNameChoice, ruleFormName } from '../lib/ontology/taskdef.js'

test('칸 하나: rich text · 수식 결과 · 날짜 · 빈칸', () => {
  assert.equal(cellText({ richText: [{ text: '달빛커피 ' }, { font: { name: '맑은 고딕' }, text: '2' }, { text: '호점' }] }), '달빛커피 2호점')
  assert.equal(cellText({ formula: 'D13*F13', result: 34000000 }), '34000000')
  assert.equal(cellText({ formula: 'F2+30' }), '=F2+30')
  assert.equal(cellText({ text: { richText: [{ text: '링크' }] }, hyperlink: 'https://x' }), '링크')
  assert.equal(cellText(new Date('2026-11-12T00:00:00Z')), '2026-11-12')
  assert.equal(cellText(null), '')
  assert.equal(cellText(0), '0')
})

test('시트: 병합 칸은 한 번, 값이 같은 이웃 칸은 그대로', async () => {
  const wb = new ExcelJS.Workbook()
  const ws = wb.addWorksheet('견적서')
  ws.getCell('A1').value = '수 신'
  ws.getCell('B1').value = { richText: [{ text: '달빛커피 ' }, { text: '한서윤' }] }
  ws.mergeCells('B1:D1')
  ws.getRow(2).values = ['설계비', 1, '식', 3500000, { formula: 'B2*D2', result: 3500000 }]
  const back = new ExcelJS.Workbook()
  await back.xlsx.load(await wb.xlsx.writeBuffer())
  assert.equal(sheetText(back), '수 신 | 달빛커피 한서윤\n설계비 | 1 | 식 | 3500000 | 3500000')
})

// 「다른 일의 양식에서 고르기」(GET /ontology/forms/company)는 모델을 부르지 않고 읽기만 한다 — 붙여 둔 이름이 있으면 그 이름,
// 없으면 규칙 이름(파일 이름에서 문서 종류를 말하는 부분, 없으면 파일 이름 앞부분)에 아직 이름 붙이기 전(unnamed) 표시(2026-11-16).
test('양식 이름 고르기: 붙여 둔 이름 → 규칙 이름(임시)', () => {
  const names = ['다온켐_AI 도입_제안서.docx', '가온텍_AI 도입_제안서.docx']
  // the same files named before (the same key) — or most of them
  assert.deepEqual(formNameChoice({ names, known: [{ names_key: names.slice().sort().join('|'), names, name: 'AI 도입 제안서' }], stem: '다온켐' }), { name: 'AI 도입 제안서', unnamed: false })
  assert.deepEqual(formNameChoice({ names: [...names, '라온텍_AI 도입_제안서.docx'], known: [{ names_key: 'x', names, name: 'AI 도입 제안서' }], stem: '다온켐' }), { name: 'AI 도입 제안서', unnamed: false })
  // none kept: the part that says a kind of document, marked unnamed
  assert.deepEqual(formNameChoice({ names, known: [{ names_key: 'y', names: ['딴_파일.xlsx'], name: '견적서' }], stem: '다온켐' }), { name: '제안서', unnamed: true })
  assert.equal(ruleFormName(['다온켐_AI 도입 제안서.docx'], '다온켐'), 'AI 도입 제안서')
  // no part says one: the file's first part
  assert.deepEqual(formNameChoice({ names: ['가온텍.docx'], known: [], stem: '가온텍' }), { name: '가온텍', unnamed: true })
  assert.equal(ruleFormName(['나루테크(2차)_과제 정의서.docx', '라온텍_과제 정의서.docx', '라온텍_진행 보고.docx']), '과제 정의서')
  assert.equal(ruleFormName(['ACME_quote_v2.xlsx'], 'ACME'), 'quote')
  assert.equal(ruleFormName([], ''), '')
})

// 체크포인트(완료 기준 — 목록 하나, docs/process-interop/design.md §4.1, 사용자 2026-11-30 「그냥 하나로 가도 될 것 같은데」) · 「이 일만」:
// PUT /ontology/tasks/:key/settings 는 일 정의의 머리말만 바꾼다 — 본문 · 다른 키(양식 · 에이전트 · 스킬)는 그대로, 빈 목록은 그 키를 지운다.
// 머리말 → 글 → 머리말이 같은 값으로 돌아오고, 쓴 글에는 done 이 없다.
test('체크포인트 왕복: 머리말만 바뀌고 본문은 그대로, 쓴 글에 done 이 없다', async () => {
  const { parseDefinition, toDefinition, settingsPatch, taskDefinition } = await import('../lib/ontology/taskdef.js')
  const { withFront } = await import('../lib/localAgents/agents.js')
  const md = toDefinition({ name: '견적서 작성', kind: 'task', role: '영업', runner: 'draft', skills: ['form-fill'], agent: 'local:claude-code', when_offline: 'server',
    outputs: [{ name: '견적서', format: 'xlsx', template: '견적서.xlsx' }], checkpoints: ['품목마다 단가'] }, '## 하는 일\n1. 요청 품목을 견적서 양식에 채운다\n2. 합계를 확인한다')
  const before = parseDefinition(md)
  const patch = settingsPatch({ checkpoints: ['품목마다 단가', '고객사 이름과 담당자가 적혀 있다', '합계: 품목 금액의 합과 같다', ' 유효기간  30일이 적혀 있다 ', '고객사 이름과 담당자가 적혀 있다'], lane: 'own' })
  assert.deepEqual(patch.checkpoints, ['품목마다 단가', '고객사 이름과 담당자가 적혀 있다', '합계: 품목 금액의 합과 같다', '유효기간 30일이 적혀 있다'])
  assert.equal(patch.done, null, '옛 done 키는 늘 지운다')
  const md2 = toDefinition(withFront(before.front, patch), before.body)
  assert.doesNotMatch(md2, /^done:/m)
  const after = parseDefinition(md2)
  assert.equal(after.body, before.body)
  assert.deepEqual(after.front.checkpoints, patch.checkpoints)
  assert.equal(after.front.lane, 'own')
  for (const k of ['name', 'kind', 'role', 'runner', 'agent', 'when_offline']) assert.equal(after.front[k], before.front[k], k)
  assert.deepEqual(after.front.skills, ['form-fill'])
  assert.deepEqual(after.front.outputs, [{ name: '견적서', format: 'xlsx', template: '견적서.xlsx' }])
  // what a step reads of it (run.js · mapengine.js — the act's checkpoints · lane): one list, no done
  const d = await taskDefinition('견적서 작성', { definition_md: md2 })
  assert.deepEqual(d.checkpoints, patch.checkpoints)
  assert.equal(d.done, undefined)
  assert.equal(d.lane, 'own')
  assert.equal(d.local.agent, 'claude-code')
  // an empty list removes the key, 'follow' removes lane, a key not named stays
  const md3 = toDefinition(withFront(after.front, settingsPatch({ checkpoints: [], lane: 'follow' })), after.body)
  const back = parseDefinition(md3)
  assert.equal(back.front.checkpoints, undefined)
  assert.equal(back.front.lane, undefined)
  assert.deepEqual(back.front.skills, ['form-fill'])
  assert.deepEqual((await taskDefinition('견적서 작성', { definition_md: md3 })).checkpoints, [])
  // a definition with no checkpoints: an empty list
  assert.deepEqual((await taskDefinition('x', {})).checkpoints, [])
})

// R14(design §4.8): done 과 checkpoints 를 따로 가진 옛 일 정의를 읽으면 합친 목록이고(순서 유지 · 같은 글 하나), 저장하면 checkpoints 만
// 남으며, 두 번 저장해도 같다. 마이그레이션 없이 옛 정의가 그대로 돈다.
test('R14 옛 정의: done 은 checkpoints 뒤에 합쳐 읽고, 쓰면 checkpoints 만 — 두 번 써도 같다', async () => {
  const { parseDefinition, toDefinition, taskDefinition } = await import('../lib/ontology/taskdef.js')
  const old = '---\nname: 견적서 작성\nkind: task\nrole: 영업\ncheckpoints:\n  - 단가는 지난 견적과 비교\n  - 납기 기재\ndone:\n  - 견적서.xlsx 첨부\n  - 납기  기재\n  - "합계: 품목 금액의 합"\nrunner: draft\n---\n\n## 하는 일\n1. 견적서를 쓴다\n'
  const want = ['단가는 지난 견적과 비교', '납기 기재', '견적서.xlsx 첨부', '합계: 품목 금액의 합']
  // read: one list, the done items after the checkpoints, the same text once (spaces folded)
  const p = parseDefinition(old)
  assert.deepEqual(p.front.checkpoints, want)
  assert.equal(Object.hasOwn(p.front, 'done'), false)
  assert.deepEqual(Object.keys(p.front), ['name', 'kind', 'role', 'checkpoints', 'runner'], '키 순서는 그대로, checkpoints 는 제자리')
  assert.deepEqual((await taskDefinition('견적서 작성', { definition_md: old })).checkpoints, want)
  // the text as written (the fold job reads it so)
  assert.deepEqual(parseDefinition(old, { fold: false }).front.done, ['견적서.xlsx 첨부', '납기  기재', '합계: 품목 금액의 합'])
  // write: checkpoints only — once more: the same text
  const w1 = toDefinition(parseDefinition(old, { fold: false }).front, p.body)
  assert.doesNotMatch(w1, /^done:/m)
  assert.deepEqual(parseDefinition(w1, { fold: false }).front.checkpoints, want)
  const w2 = toDefinition(parseDefinition(w1).front, parseDefinition(w1).body)
  assert.equal(w2, w1, '두 번 써도 같다')
  // done only (no checkpoints key): checkpoints takes done's place
  const only = parseDefinition('---\nname: x\ndone:\n  - 승인 또는 반려\nrole: 대표\n---\n')
  assert.deepEqual(Object.keys(only.front), ['name', 'checkpoints', 'role'])
  assert.deepEqual(only.front.checkpoints, ['승인 또는 반려'])
  // nothing in either: neither key
  assert.deepEqual(parseDefinition('---\nname: x\ndone:\ncheckpoints:\n---\n').front, { name: 'x' })
})

// PI-06: 합친 목록은 20개를 넘을 수 있다 — 읽기는 40개까지 자르지 않고, 그 너머는 checkpointsOver 로 알린다. 저장할 때 보낸 목록마다 20개.
test('PI-06 합쳐서 20개를 넘으면 40개까지 읽고, 그 너머는 수를 알린다', async () => {
  const { toDefinition, taskDefinition, settingsPatch, READ_MAX, LIST_MAX } = await import('../lib/ontology/taskdef.js')
  const n = (k, i) => `${k} ${i + 1}`
  const md = toDefinition({ name: 'x', kind: 'task', checkpoints: Array.from({ length: 20 }, (_, i) => n('점검', i)), done: Array.from({ length: 15 }, (_, i) => n('기준', i)) }, '')
  const d = await taskDefinition('x', { definition_md: md })
  assert.equal(d.checkpoints.length, 35, '20 + 15 — 20 에서 자르지 않는다')
  assert.equal(d.checkpointsOver, undefined)
  const big = toDefinition({ name: 'x', kind: 'task', checkpoints: Array.from({ length: 45 }, (_, i) => n('항목', i)) }, '')
  const b = await taskDefinition('x', { definition_md: big })
  assert.equal(b.checkpoints.length, READ_MAX)
  assert.equal(b.checkpointsOver, 45)
  // an older screen sending both lists, each up to 20: folded (more than 20 is fine), the done key dropped
  const both = settingsPatch({ checkpoints: Array.from({ length: LIST_MAX }, (_, i) => n('a', i)), done: Array.from({ length: LIST_MAX }, (_, i) => n('b', i)) })
  assert.equal(both.checkpoints.length, 40)
  assert.equal(both.done, null)
})

// 옛 화면 · 옛 데스크톱 앱(PUT …/settings 에 done): 한동안 받아 checkpoints 에 합친다 — checkpoints 를 함께 보내면 그 뒤에, done 만 보내면 정의의
// 지금 checkpoints(current) 뒤에.
test('옛 화면의 done: checkpoints 에 합쳐 저장하고 done 키는 지운다', async () => {
  const { settingsPatch } = await import('../lib/ontology/taskdef.js')
  assert.deepEqual(settingsPatch({ checkpoints: ['a', 'b'], done: ['b', 'c'] }), { checkpoints: ['a', 'b', 'c'], done: null })
  assert.deepEqual(settingsPatch({ done: ['c'] }, { current: ['a', 'b'] }), { checkpoints: ['a', 'b', 'c'], done: null })
  assert.deepEqual(settingsPatch({ done: [] }, { current: ['a'] }), { checkpoints: ['a'], done: null })
  assert.deepEqual(settingsPatch({ checkpoints: [], done: [] }), { checkpoints: null, done: null })
  assert.deepEqual(settingsPatch({ runner: 'agent' }), { runner: 'agent' }, '목록을 말하지 않으면 그대로')
})

test('단계 설정 거르기: 목록 · 개수 · 길이 · runner · lane', async () => {
  const { settingsPatch, LIST_MAX, LIST_CHARS } = await import('../lib/ontology/taskdef.js')
  assert.deepEqual(settingsPatch({}), {})
  assert.deepEqual(settingsPatch({ runner: 'agent' }), { runner: 'agent' })
  assert.deepEqual(settingsPatch({ checkpoints: null }), { checkpoints: null, done: null })
  assert.throws(() => settingsPatch({ checkpoints: '하나' }), { status: 400 })
  assert.throws(() => settingsPatch({ done: '하나' }), { status: 400 })
  assert.throws(() => settingsPatch({ checkpoints: Array.from({ length: LIST_MAX + 1 }, (_, i) => `기준 ${i}`) }), { status: 400 })
  assert.throws(() => settingsPatch({ done: Array.from({ length: LIST_MAX + 1 }, (_, i) => `기준 ${i}`) }), { status: 400 })
  assert.throws(() => settingsPatch({ checkpoints: ['가'.repeat(LIST_CHARS + 1)] }), { status: 400 })
  assert.throws(() => settingsPatch({ runner: 'robot' }), { status: 400 })
  assert.throws(() => settingsPatch({ lane: 'mine' }), { status: 400 })
})

// 머리말 값의 따옴표 · # (검토 C5): 따옴표로 감싼 값은 통째로 읽은 뒤에야 주석을 본다 — 「"PO #1234 기재"」가 「PO」로, 「"정확히" 기재」가
// 「정확히" 기재」로 읽히던 것. toDefinition 이 쓴 값은 parseDefinition 이 같은 글로 읽는다(목록 · 맵 목록 · 위 키 모두).
test('머리말 왕복: # · 따옴표 · 콜론 · 앞 대시 · 한글 · true 같은 글 · 줄바꿈', async () => {
  const { parseDefinition, toDefinition, taskDefinition } = await import('../lib/ontology/taskdef.js')
  const hard = ['PO #1234 기재', '"정확히" 기재', "고객의 '확정' 문구", '합계: 품목 금액의 합', '- 앞에 대시', '-5% 할인 반영', '견적서.xlsx 첨부', '[참고] 지난 견적',
    '{중괄호} 그대로', 'true', 'false', '#처음부터 샵', '끝에 샵 #', 'C:\\양식\\견적.xlsx', '줄바꿈\n두 줄', '탭\t하나', '  앞뒤 빈칸  ', '그냥 한글 문장', 'a "b" c', '\'', '"']
  const front = { name: '견적서 작성', kind: 'task', description: hard[1], runner: 'draft', checkpoints: hard,
    outputs: [{ name: hard[0], format: 'xlsx', template: hard[3] }, { name: '- 대시 이름', note: '"따옴표" #샵' }], pinned: true, skills: ['form-fill', 'doc-draft'] }
  const md = toDefinition(front, '## 하는 일\n1. 견적서를 쓴다')
  const back = parseDefinition(md)
  assert.deepEqual(back.front, front, md)
  assert.equal(back.body, '\n## 하는 일\n1. 견적서를 쓴다\n')
  // and once more: the same text again
  assert.equal(toDefinition(back.front, '## 하는 일\n1. 견적서를 쓴다'), md)
  // what a step reads of it: the checkpoints as written (listOf only folds their spaces)
  const d = await taskDefinition('견적서 작성', { definition_md: md })
  assert.equal(d.checkpoints[0], 'PO #1234 기재')
  assert.equal(d.checkpoints[1], '"정확히" 기재')
  assert.equal(d.description, '"정확히" 기재')
  // hand-written front matter: a quoted value with a comment after it, single quotes, a plain value's comment — an old done list too, folded
  const hand = parseDefinition(`---\nname: x\nkind: task\ndone:\n  - "PO #1234 기재"  # 발주 번호\n  - 'it''s fine'\n  - 유효기간 30일 # 주석\n  - "정확히" 기재\ndescription: "a # b" # c\nflag: true\n---\n본문`)
  assert.deepEqual(hand.front.checkpoints, ['PO #1234 기재', "it's fine", '유효기간 30일', '"정확히" 기재'])
  assert.equal(hand.front.description, 'a # b')
  assert.equal(hand.front.flag, true)
})

test('옛 완료 기준을 합쳐 다시 쓰는 것은 이 작성기가 쓴 글만 — 손으로 쓴 글(주석 · 여러 줄 글 · 안쪽 묶음)은 그대로 두고 읽을 때만 합친다', async () => {
  const { parseDefinition, toDefinition, sameAsWritten } = await import('../lib/ontology/taskdef.js')
  const written = toDefinition({ name: '견적서 작성', kind: 'task', role: '영업', checkpoints: ['단가 확인'], done: ['견적서.xlsx 첨부', '수량: 단위까지'] }, '## 하는 일\n1. 쓴다', { fold: false })
  assert.match(written, /^done:/m)
  assert.equal(sameAsWritten(written), true)
  assert.equal(sameAsWritten(written + '\n\n'), true, '끝의 빈 줄은 같은 글')
  const hand = '---\nname: 견적서 작성\n# 손으로 단 주석\nkind: task\ndescription: |\n  첫 줄\n  둘째 줄\ndone:\n  - 견적서.xlsx 첨부\n---\n\n본문\n'
  assert.equal(sameAsWritten(hand), false)
  // 읽을 때는 어느 글이든 합쳐서 읽는다
  assert.deepEqual(parseDefinition(hand).front.checkpoints, ['견적서.xlsx 첨부'])
  assert.deepEqual(parseDefinition(written).front.checkpoints, ['단가 확인', '견적서.xlsx 첨부', '수량: 단위까지'])
})
