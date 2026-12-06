// The open document edited where it is open, and what is selected in it carried to the agent (2026-12-05 screen recording — a .md
// syllabus open beside the chat with 「대화와 연결됨」: the agent's edit came as a separate version card, the open editor stayed on the first
// one and the answer said 「열려 있는 편집 화면에는 바로 반영되지 않을 수 있어요」; two items selected in its reference list were no chip and
// the agent took 「이 부분」 for the table it had just made). Spec openspec/specs/office-live-edit. No browser, no database, no model.
//   - which formats the agent edits in place (워드 · 엑셀 · 한글 · 마크다운), the same on the page and the server; a .txt is not
//   - the open document of the message's own page first (its opening — the same file open on a PC and a phone is edited where asked)
//   - the agent's hint for a 마크다운 document (its ops, by block number, read first) and, for a format it cannot edit in place, what
//     really happens (a new version, switched to in the open editor) — never 「read and answer」 beside the work folder's 「edit in place」
//   - the work folder's note says the open document is not its copy to edit; a file of the open document's name is no new card when the
//     turn edited it in its editor
//   - a 마크다운 · 엑셀 selection → the chip and the turn's mention; a new version of the open document is offered on the sheet
//   cd server && node --test test/openDocLive.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { LIVE_EDIT as PAGE_LIVE, liveEditable as pageLiveEditable } from '../../src/editorKinds.js'
import { docSelectionOf, selectionMention, mentionContext } from '../../src/docSelection.js'
import { versionIds, newVersionOf, sameFile } from '../../src/openDocVersion.js'

// (the workroom first, as the server loads them: craftLive.js and mcp/craft.js import each other through it)
await import('../lib/workroom.js')
const { LIVE_EDIT, liveEditable, openDocOf, openForTurn, liveHint, sameDocName } = await import('../lib/craftLive.js')
const { besideOpenDoc } = await import('../lib/workFolder.js')

test('OA-U-10 바로 고치는 형식: 워드 · 엑셀 · 한글 · 마크다운(.md) — 화면과 서버가 같고, .txt · 파워포인트 · PDF · HTML · 마인드맵은 아니다', () => {
  assert.deepEqual([...PAGE_LIVE].sort(), [...LIVE_EDIT].sort())
  for (const f of ['회의록.docx', '예산.xlsx', '공문.hwpx', '강의계획서.md', 'notes.markdown']) assert.equal(pageLiveEditable(f), true, f)
  for (const f of ['발표.pptx', '보고서.pdf', '소개.html', '구상.xmind', 'memo.txt', '그림.png']) assert.equal(pageLiveEditable(f), false, f)
  const open = (file, editor) => openDocOf({ app: 'ieumoffice', file, editor })
  assert.equal(liveEditable(open('강의계획서.md', 'markdown')), true)
  assert.equal(liveEditable(open('memo.txt', 'markdown')), false)
  assert.equal(liveEditable(open('발표.pptx', 'slides')), false)
  assert.equal(liveEditable({ app: 'photocraft', file: 'a.psd', editor: 'docs' }), false)
  assert.equal(liveEditable(null), false)
})

test('OA-U-11 메시지의 열린 문서: 여는 번호(opening)를 지니고, 같은 파일이 열린 다른 화면보다 메시지를 보낸 화면이 먼저다', () => {
  const opening = '6f1c2a9e-1b2c-4d3e-8f90-0a1b2c3d4e5f'
  const d = openDocOf({ app: 'ieumoffice', file: '강의계획서.md', editor: 'markdown', opening })
  assert.equal(d.opening, opening)
  assert.equal(d.fromPage, true)
  // junk is not carried
  assert.equal(openDocOf({ app: 'ieumoffice', file: 'a.md', editor: 'markdown', opening: 'a b<script>' }).opening, undefined)
  assert.equal(openDocOf({ app: 'ieumoffice', file: 'a.md', editor: 'markdown', opening: 'x'.repeat(81) }).opening, undefined)
  // the live link says the same file: one document, the message's opening on it (not 「from the page」 — the link is there)
  const link = { app: 'ieumoffice', title: '이음오피스', file: '강의계획서.md', editor: 'markdown' }
  assert.deepEqual(openForTurn(d, link), { ...link, ...d, fromPage: false })
  // another file open live elsewhere (a phone): the message's own document wins
  assert.equal(openForTurn(d, { ...link, file: '다른문서.docx', editor: 'docs' }).file, '강의계획서.md')
  // a message without one: what is open right now
  assert.equal(openForTurn(null, link), link)
  assert.equal(openForTurn(null, null), null)
})

test('OA-U-12 마크다운 안내: 편집기 연산을 번호로(읽은 뒤), 골라 둔 블록만, 같은 화면의 세션만, 작업실 사본은 고치지 않는다', () => {
  const hint = liveHint(openForTurn(openDocOf({ app: 'ieumoffice', file: '강의계획서.md', editor: 'markdown', opening: 'op-1' }), null))
  assert.match(hint, /이음오피스 마크다운 편집기에서 '강의계획서\.md' 을 열어 두었어요/)
  assert.match(hint, /office_live_documents 로 그 문서의 session_id 를 찾고 office_live_read 로 지금 내용을 읽은 뒤, 사람이 보는 화면에서 바로 고치세요/)
  assert.match(hint, /"op":"setLink","target":\{"start":N,"end":M\},"find":"링크를 걸 글","href":"https:\/\/…"\}/)
  assert.match(hint, /"op":"replaceText"/)
  assert.match(hint, /target 은 번호로만 주세요\("selection" 은/)
  assert.match(hint, /골라 둔 부분이 있으면 그 blockIndex~blockEnd 가 target 이에요/)
  assert.match(hint, /번호로 고치기 전에는 꼭 office_live_read 로 읽으세요: 그 사이 사람이 그 블록을 고쳤으면 편집기가 고치지 않고 알려 주니/)
  assert.match(hint, /되돌리기\(⌘Z\)/)
  // the session of the page the message came from
  assert.match(hint, /opening 이 'op-1' 인 세션이 이 메시지를 보낸 화면이에요/)
  // never the workroom's copy, and 「이 부분」 is the selection, not the last turn's output
  assert.match(hint, /작업실\(작업 폴더\)에 같은 이름의 파일이 있어도 그 사본을 고치거나 새로 쓰지 마세요/)
  assert.match(hint, /"이 부분" · "여기" 는 앞 턴의 결과물이 아니라 그 골라 둔 부분이에요/)
  assert.doesNotMatch(hint, /이 형식은 열린 화면/)
  // 워드 keeps its own guidance (and gets the same two lines)
  const docs = liveHint(openDocOf({ app: 'ieumoffice', file: '회의록.docx', editor: 'docs' }))
  assert.match(docs, /setTableCellFormat/)
  assert.doesNotMatch(docs, /opening 이 '/)
  assert.match(docs, /그 사본을 고치거나 새로 쓰지 마세요/)
})

test('OA-U-13 바로 고칠 수 없는 형식(.pptx · .txt): 「읽고 답하라」가 아니라 같은 파일의 새 판으로 고치고, 열린 편집기에서 바꿀 수 있다고 그대로 알린다', () => {
  for (const [file, editor] of [['발표.pptx', 'slides'], ['memo.txt', 'markdown']]) {
    const hint = liveHint(openDocOf({ app: 'ieumoffice', file, editor }))
    assert.match(hint, /이 형식은 열린 화면을 바로 고치는 도구가 없어요/, file)
    assert.match(hint, /같은 이름의 파일을 새 판으로 고쳐 두세요\(작업실의 그 파일을 고치고, 다른 이름의 사본은 만들지 마세요\)/)
    assert.match(hint, /「AI가 이 문서의 새 판을 만들었어요 · 이 판으로 바꾸기」/)
    assert.doesNotMatch(hint, /무엇을 바꿀지 알려 주세요/)
    assert.doesNotMatch(hint, /office_live_documents 로 그 문서의 session_id/)
    assert.doesNotMatch(hint, /새 문서를 만들거나 파일로 내려받지 말고/)
  }
})

test('OA-U-14 작업 폴더 안내 옆의 열린 문서: 그 파일은 폴더의 사본이 아니라 편집기에서 — 같은 이름 파일은 이 턴의 새 카드가 아니다', () => {
  const revise = '\n\n(작업 폴더: 이번 요청은 이미 만든 파일을 고치는 일이에요. 고칠 파일을 그 자리에서 고치고, 같은 내용의 새 파일이나 사본(-v2 · -수정본 같은)은 만들지 마세요.)'
  const note = besideOpenDoc(revise, '/workspace/out/강의/강의계획서.md')
  assert.ok(note.startsWith(revise))
  assert.match(note, /지금 열려 있는 '강의계획서\.md' 는 작업 폴더의 사본이 아니라 열린 편집기에서 고치세요\(office_live_\*\)/)
  // no note, or no open document it edits in place: as it was
  assert.equal(besideOpenDoc('', '강의계획서.md'), '')
  assert.equal(besideOpenDoc(revise, null), revise)
  // the same document by name: a workroom path or a card's name against the open one, case and folders aside
  assert.equal(sameDocName('/workspace/conv-1/강의/강의계획서.md', '강의계획서.md'), true)
  assert.equal(sameDocName('Syllabus.MD', 'syllabus.md'), true)
  assert.equal(sameDocName('강의계획서-v2.md', '강의계획서.md'), false)
  assert.equal(sameDocName('', ''), false)
})

const LIST_SEL = { editor: 'markdown', kind: 'list', label: '5. 참고 자료 · 목록 2항목', heading: '5. 참고 자료', text: '온라인 강의 A 온라인 강의 B', blockIndex: 5, blockEnd: 5, from: 210, to: 232 }
const RANGE_SEL = { editor: 'sheets', kind: 'range', label: '1월!B3:D4', cells: 'B3:D4', sheet: '1월', text: '매출 120 130 / 비용 80 90' }

test('OA-U-15 마크다운 · 엑셀에서 고른 부분 → 칩(가장 가까운 제목 · 종류 · 고른 글, 시트 · 범위 · 값)과 턴의 맥락', () => {
  const md = docSelectionOf(LIST_SEL, '강의계획서.md')
  assert.deepEqual(md, { ...LIST_SEL, file: '강의계획서.md' })
  const chip = selectionMention(md)
  assert.equal(chip.label, '5. 참고 자료 · 목록 2항목 "온라인 강의 A 온라인 강의 B"')
  assert.equal(chip.where, 'list')
  const ctx = mentionContext([chip])
  assert.match(ctx, /사용자가 열린 문서 '강의계획서\.md' 에서 골라 둔 부분이에요/)
  assert.match(ctx, /"editor":"markdown"/)
  assert.match(ctx, /"blockIndex":5,"blockEnd":5/)
  assert.match(ctx, /"heading":"5\. 참고 자료"/)
  const xl = docSelectionOf(RANGE_SEL, '예산.xlsx')
  assert.deepEqual(xl, { ...RANGE_SEL, file: '예산.xlsx' })
  assert.equal(selectionMention(xl).label, '1월!B3:D4 "매출 120 130 / 비용 80 90"')
  assert.match(mentionContext([selectionMention(xl)]), /"cells":"B3:D4","sheet":"1월"/)
  // junk: not a range, a heading of spaces
  const odd = docSelectionOf({ ...RANGE_SEL, cells: 'B3:D4; DROP', sheet: '  ', heading: ' ' }, 'a.xlsx')
  assert.equal(odd.cells, undefined)
  assert.equal(odd.sheet, undefined)
  assert.equal(odd.heading, undefined)
})

test('OA-U-16 열린 문서의 새 판: 열 때 있던 카드는 새 판이 아니고, 그 뒤 같은 이름의 에이전트 파일 카드가 오면 그것이 새 판이다', () => {
  const card = (id, name, role = 'agent') => ({ id, role, kind: 'file', content: { name, url: `https://x/${id}` } })
  const before = [card('m1', '발표.pptx'), { id: 't1', role: 'agent', kind: 'text', content: { text: '만들었어요' } }, card('m2', '다른.docx')]
  const doc = { msgId: 'm1', name: '발표.pptx', url: 'https://x/m1' }
  const known = versionIds(before, doc.name)
  assert.deepEqual([...known], ['m1'])
  assert.equal(newVersionOf(before, doc, known), null)
  // the turn's card of the same name
  const after = [...before, { id: 'u1', role: 'user', kind: 'text', content: { text: '3쪽 제목을 바꿔 줘' } }, card('m3', '발표.pptx')]
  assert.equal(newVersionOf(after, doc, known)?.id, 'm3')
  // (a person's own upload of that name is not the agent's version; a folder's file or a preview offers none)
  assert.equal(newVersionOf([...before, card('m4', '발표.pptx', 'user')], doc, known), null)
  assert.equal(newVersionOf(after, { ...doc, folder: { slug: 'f' } }, known), null)
  assert.equal(newVersionOf(after, { ...doc, readOnly: true }, known), null)
  // opened from the newest card already: nothing new
  assert.equal(newVersionOf(after, { ...doc, msgId: 'm3' }, versionIds(after, doc.name)), null)
  assert.equal(sameFile('folder/발표.PPTX', '발표.pptx'), true)
})
