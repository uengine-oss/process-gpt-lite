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
  const names = ['바이켐_AI 도입_제안서.docx', '고모텍_AI 도입_제안서.docx']
  // the same files named before (the same key) — or most of them
  assert.deepEqual(formNameChoice({ names, known: [{ names_key: names.slice().sort().join('|'), names, name: 'AI 도입 제안서' }], stem: '바이켐' }), { name: 'AI 도입 제안서', unnamed: false })
  assert.deepEqual(formNameChoice({ names: [...names, '윈텍_AI 도입_제안서.docx'], known: [{ names_key: 'x', names, name: 'AI 도입 제안서' }], stem: '바이켐' }), { name: 'AI 도입 제안서', unnamed: false })
  // none kept: the part that says a kind of document, marked unnamed
  assert.deepEqual(formNameChoice({ names, known: [{ names_key: 'y', names: ['딴_파일.xlsx'], name: '견적서' }], stem: '바이켐' }), { name: '제안서', unnamed: true })
  assert.equal(ruleFormName(['바이켐_AI 도입 제안서.docx'], '바이켐'), 'AI 도입 제안서')
  // no part says one: the file's first part
  assert.deepEqual(formNameChoice({ names: ['고모텍.docx'], known: [], stem: '고모텍' }), { name: '고모텍', unnamed: true })
  assert.equal(ruleFormName(['디케이(2차)_과제 정의서.docx', '윈텍_과제 정의서.docx', '윈텍_진행 보고.docx']), '과제 정의서')
  assert.equal(ruleFormName(['ACME_quote_v2.xlsx'], 'ACME'), 'quote')
  assert.equal(ruleFormName([], ''), '')
})

// 완료 기준(Definition of Done, 녹화 rec-1815 「완료 기준이 있어야 하지」) · 체크리스트 · 「이 일만」: PUT /ontology/tasks/:key/settings 는 일 정의의
// 머리말만 바꾼다 — 본문 · 다른 키(양식 · 에이전트 · 스킬)는 그대로, 빈 목록은 그 키를 지운다. 머리말 → 글 → 머리말이 같은 값으로 돌아온다.
test('완료 기준 · 체크리스트 왕복: 머리말만 바뀌고 본문은 그대로', async () => {
  const { parseDefinition, toDefinition, settingsPatch, taskDefinition } = await import('../lib/ontology/taskdef.js')
  const { withFront } = await import('../lib/localAgents/agents.js')
  const md = toDefinition({ name: '견적서 작성', kind: 'task', role: '영업', runner: 'draft', skills: ['form-fill'], agent: 'local:claude-code', when_offline: 'server',
    outputs: [{ name: '견적서', format: 'xlsx', template: '견적서.xlsx' }], checkpoints: ['품목마다 단가'] }, '## 하는 일\n1. 요청 품목을 견적서 양식에 채운다\n2. 합계를 확인한다')
  const before = parseDefinition(md)
  const patch = settingsPatch({ done: ['고객사 이름과 담당자가 적혀 있다', '합계: 품목 금액의 합과 같다', ' 유효기간  30일이 적혀 있다 ', '고객사 이름과 담당자가 적혀 있다'],
    checkpoints: ['품목마다 단가', '부가세 별도 표시'], lane: 'own' })
  assert.deepEqual(patch.done, ['고객사 이름과 담당자가 적혀 있다', '합계: 품목 금액의 합과 같다', '유효기간 30일이 적혀 있다'])
  const md2 = toDefinition(withFront(before.front, patch), before.body)
  const after = parseDefinition(md2)
  assert.equal(after.body, before.body)
  assert.deepEqual(after.front.done, patch.done)
  assert.deepEqual(after.front.checkpoints, ['품목마다 단가', '부가세 별도 표시'])
  assert.equal(after.front.lane, 'own')
  for (const k of ['name', 'kind', 'role', 'runner', 'agent', 'when_offline']) assert.equal(after.front[k], before.front[k], k)
  assert.deepEqual(after.front.skills, ['form-fill'])
  assert.deepEqual(after.front.outputs, [{ name: '견적서', format: 'xlsx', template: '견적서.xlsx' }])
  // what a step reads of it (run.js · mapengine.js — the act's done · lane)
  const d = await taskDefinition('견적서 작성', { definition_md: md2 })
  assert.deepEqual(d.done, patch.done)
  assert.equal(d.lane, 'own')
  assert.deepEqual(d.checkpoints, ['품목마다 단가', '부가세 별도 표시'])
  assert.equal(d.local.agent, 'claude-code')
  // an empty list removes the key, 'follow' removes lane, a key not named stays
  const md3 = toDefinition(withFront(after.front, settingsPatch({ done: [], lane: 'follow' })), after.body)
  const back = parseDefinition(md3)
  assert.equal(back.front.done, undefined)
  assert.equal(back.front.lane, undefined)
  assert.deepEqual(back.front.checkpoints, ['품목마다 단가', '부가세 별도 표시'])
  assert.deepEqual((await taskDefinition('견적서 작성', { definition_md: md3 })).done, [])
  // a definition with no done: an empty list
  assert.deepEqual((await taskDefinition('x', {})).done, [])
})

test('단계 설정 거르기: 목록 · 개수 · 길이 · runner · lane', async () => {
  const { settingsPatch, LIST_MAX, LIST_CHARS } = await import('../lib/ontology/taskdef.js')
  assert.deepEqual(settingsPatch({}), {})
  assert.deepEqual(settingsPatch({ runner: 'agent' }), { runner: 'agent' })
  assert.deepEqual(settingsPatch({ checkpoints: null }), { checkpoints: null })
  assert.throws(() => settingsPatch({ done: '하나' }), { status: 400 })
  assert.throws(() => settingsPatch({ done: Array.from({ length: LIST_MAX + 1 }, (_, i) => `기준 ${i}`) }), { status: 400 })
  assert.throws(() => settingsPatch({ checkpoints: ['가'.repeat(LIST_CHARS + 1)] }), { status: 400 })
  assert.throws(() => settingsPatch({ runner: 'robot' }), { status: 400 })
  assert.throws(() => settingsPatch({ lane: 'mine' }), { status: 400 })
})
