// 검색 결과 → 그 메시지 (스펙 openspec/specs/chat-search — 변경 openspec/changes/search-result-jump, 화면 src/searchJump.js). 2026-12-10 휴대폰
// 녹화: 「초밥」 검색 결과를 누르면 채팅으로 돌아갈 뿐 그 메시지가 보이지 않았다. 브라우저 없이, 결과를 어디서 열지 · 결과 줄의 있는 곳과
// 잘라 낸 글 · 찾기 띠의 순서 · 화면에 그려진 줄 · 화면에 없을 때 할 일을 본다. DB · 모델 없음. 지어낸 가게 · 회사(가나초밥 · 가나정밀).
//   SRJ-U-01 결과 → 주소: 채팅(전체 · 그 대화를 보고 있으면 그대로) · 프로젝트 주제 · 주제 없음 · 프로세스 건 · 갈 곳 없음, 방 전체 주소
//   SRJ-U-02 결과 줄: 있는 곳(채팅 · 대화 제목 · 프로젝트 · 프로세스) · 찾은 낱말 쪽을 잘라 표시(대소문자 무시 · 여러 번 · 마크다운 표시 빼기)
//   SRJ-U-03 찾기 띠: 맞는 메시지는 최신이 1 · ↑ 더 옛 · ↓ 더 새 · 끝에서 멈춤 · 「N개 중 k」
//   SRJ-U-04 그려진 줄 · 화면에 없을 때: 파일 묶음의 일원 → 묶음 카드, 작업 카드가 답하는 고르기 카드 → 작업 카드, 방에만 있음 → 방 전체로,
//            방에도 없음 → 한 번 다시 읽기 → 그래도 없으면 알림
//   SRJ-U-05 영어 사전: 띠 · 안내 문구
//   cd server && node --test test/searchJump.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { jumpPath, wholePath, placeLabel, placeParts, snippet, findMatches, stepFind, findCount, focusTarget, placeOf, FIND_COUNT, NOT_FOUND } from '../../src/searchJump.js'
import { fileRuns } from '../../src/fileGroups.js'
import { create } from '../../src/i18n/translate.js'

const MAIN = '11111111-1111-4111-8111-111111111111'
const PID = '22222222-2222-4222-8222-222222222222'
let t = Date.parse('2026-10-01T09:00:00+09:00')
const msg = (id, role, text, extra = {}) => ({ id, thread_id: MAIN, role, kind: 'text', content: { text, ...(extra.content || {}) }, created_at: new Date(t += 60_000).toISOString(), ...extra.row })

test('SRJ-U-01 결과 → 주소', () => {
  const r = { id: 'm1', thread_id: MAIN, kind: 'chat' }
  assert.equal(jumpPath(r), '/chat')
  // the chat narrowed to the conversation the message is in: it stays there; to another one: the whole chat
  assert.equal(jumpPath(r, { convFilter: 'c-lunch', convOf: { m1: 'c-lunch' } }), '/chat/c/c-lunch')
  assert.equal(jumpPath(r, { convFilter: 'c-other', convOf: { m1: 'c-lunch' } }), '/chat')
  assert.equal(jumpPath({ id: 'p1', thread_id: PID, kind: 'project', conv: 'rt party/1' }), `/projects/${PID}/t/rt%20party%2F1`)
  assert.equal(jumpPath({ id: 'p2', thread_id: PID, kind: 'project', conv: null }), `/projects/${PID}`)
  assert.equal(jumpPath({ id: 'x1', thread_id: 't9', kind: 'process', inst: 'def_a.0c6d-1' }), '/routines/def_a.0c6d-1')
  // nowhere to go: a room with no screen of its own, a process result without its case
  assert.equal(jumpPath({ id: 'x2', thread_id: 't8', kind: 'team' }), null)
  assert.equal(jumpPath({ id: 'x3', thread_id: 't9', kind: 'process' }), null)
  assert.equal(jumpPath(null), null)
  // the whole room (a project's sub-topic that does not show the message)
  assert.equal(wholePath({ kind: 'project', thread_id: PID, conv: 'rt-party' }), `/projects/${PID}`)
  assert.equal(wholePath({ kind: 'chat', thread_id: MAIN }), '/chat')
  assert.equal(wholePath({ kind: 'process', inst: 'def_a.0c6d-1' }), '/routines/def_a.0c6d-1')
})

test('SRJ-U-02 결과 줄: 있는 곳과 찾은 낱말 쪽', () => {
  assert.equal(placeLabel({ kind: 'chat' }), '채팅')
  assert.equal(placeLabel({ kind: 'chat' }, { convTitle: '점심 장소' }), '채팅 · 점심 장소')
  assert.equal(placeLabel({ kind: 'project', title: '가나정밀 송년회' }), '가나정밀 송년회')
  assert.equal(placeLabel({ kind: 'process', title: '가나정밀 회식 예약' }), '프로세스 · 가나정밀 회식 예약')
  assert.equal(placeLabel({ kind: 'process', title: '' }), '프로세스')
  // the kind in the screen's words (translated in English mode), a name as it was written (never translated)
  assert.deepEqual(placeParts({ kind: 'chat' }, { convTitle: '점심 장소' }), { kind: '채팅', name: '점심 장소' })
  assert.deepEqual(placeParts({ kind: 'project', title: '가나정밀 송년회' }), { kind: '', name: '가나정밀 송년회' })
  assert.deepEqual(placeParts({ kind: 'project', title: '' }), { kind: '프로젝트', name: '' })
  // the found words near the end of a long text: cut to them, 「…」 before, marked (case aside), every time they come
  const long = `${'회의록 정리 '.repeat(30)}그리고 점심은 가나초밥에서 먹어요. 가나초밥 예약은 12시예요.`
  const s = snippet(long, '초밥')
  assert.equal(s.cut, true)
  assert.ok(s.parts.length >= 3)
  assert.deepEqual(s.parts.filter((p) => p.hit).map((p) => p.t), ['초밥', '초밥'])
  assert.ok(s.parts.map((p) => p.t).join('').includes('점심은 가나초밥에서'))
  assert.ok(s.parts[0].t.length <= 40, '찾은 낱말 앞은 몇 글자만')
  const en = snippet('Lunch at GANA Sushi, then Sushi again', 'sushi')
  assert.deepEqual(en.parts.filter((p) => p.hit).map((p) => p.t), ['Sushi', 'Sushi'])
  assert.equal(en.cut, false)
  // markdown's marks are not shown (the text is drawn as text, never as HTML)
  const md = snippet('# 점심 추천\n**가나초밥**은 `중앙로 12`에 있어요', '초밥')
  assert.equal(md.parts.map((p) => p.t).join(''), '점심 추천 가나초밥은 중앙로 12에 있어요')
  // the words not in the text (an old row): its beginning
  assert.deepEqual(snippet('견적서 정리', '초밥').parts, [{ t: '견적서 정리', hit: false }])
  assert.deepEqual(snippet('<b>가나초밥</b>', '초밥').parts.map((p) => p.t), ['<b>가나', '초밥', '</b>'])
})

test('SRJ-U-03 찾기 띠: 최신이 1 · ↑ 더 옛 · ↓ 더 새 · 끝에서 멈춤', () => {
  const list = [
    msg('a', 'user', '가나역 근처 점심 먹을 곳 알려줘'),
    msg('old', 'agent', '가나초밥은 가나시 중앙로 12 2층에 있어요'),
    msg('b', 'agent', '견적서 3번을 정리했어요'),
    msg('mid', 'agent', '점심 추천: 가나초밥 · 바다회관'),
    msg('file', 'agent', '', { row: { kind: 'file' }, content: { name: '초밥.xlsx' } }),
    msg('recent', 'user', '어제 간 가나초밥 영수증 정리해 줘'),
    msg('c', 'agent', '영수증 3장을 정리했어요'),
  ]
  const m = findMatches(list, '초밥')
  assert.deepEqual(m, ['recent', 'mid', 'old'])
  assert.deepEqual(findMatches(list, '  '), [])
  assert.deepEqual(findMatches(list, 'GANA'), [])
  assert.deepEqual(findMatches([msg('e', 'agent', 'Gana SUSHI')], 'sushi'), ['e'])
  assert.equal(stepFind(m, 'recent', 'older'), 'mid')
  assert.equal(stepFind(m, 'mid', 'older'), 'old')
  assert.equal(stepFind(m, 'old', 'older'), null)
  assert.equal(stepFind(m, 'old', 'newer'), 'mid')
  assert.equal(stepFind(m, 'recent', 'newer'), null)
  // the chosen one not among them (its words gone from the view): ↑ from the newest, ↓ none
  assert.equal(stepFind(m, 'zzz', 'older'), 'recent')
  assert.deepEqual(findCount(m, 'recent'), { n: 3, k: 1 })
  assert.deepEqual(findCount(m, 'old'), { n: 3, k: 3 })
  assert.deepEqual(findCount(m, 'zzz'), { n: 3, k: 0 })
  assert.equal(FIND_COUNT(3, 1), '3개 중 1')
})

test('SRJ-U-04 그려진 줄과 화면에 없을 때', () => {
  // one turn's four documents are one card (src/fileGroups.js): its later files are drawn as the card
  const files = ['f1', 'f2', 'f3', 'f4'].map((id) => ({ id, thread_id: MAIN, role: 'agent', kind: 'file', content: { name: `${id}.docx`, text: id === 'f3' ? '가나초밥 메뉴판' : undefined }, created_at: new Date(t += 1000).toISOString() }))
  const task = { id: 'task1', thread_id: MAIN, role: 'agent', kind: 'task', content: { state: 'needs_input' }, created_at: new Date(t += 1000).toISOString() }
  const choice = { id: 'ch1', thread_id: MAIN, role: 'agent', kind: 'choice', content: { state: 'pending', taskId: 'task1', text: '가나초밥 예약할까요?' }, created_at: new Date(t += 1000).toISOString() }
  const list = [...files, task, choice]
  const runs = fileRuns(list)
  assert.equal(focusTarget(list, runs, 'f3'), 'f1')
  assert.equal(focusTarget(list, runs, 'f1'), 'f1')
  assert.equal(focusTarget(list, runs, 'ch1'), 'task1')
  assert.equal(focusTarget(list, runs, 'task1'), 'task1')
  // where the message is: on screen · only in the room (a project's sub-topic not showing it) · not even in the room
  const shown = [{ id: 'a' }, { id: 'b' }]
  const room = [{ id: 'a' }, { id: 'b' }, { id: 'c' }]
  assert.equal(placeOf('b', { shown, room }), 'shown')
  assert.equal(placeOf('c', { shown, room }), 'room')
  assert.equal(placeOf('d', { shown, room, reloaded: false }), 'reload')
  assert.equal(placeOf('d', { shown, room, reloaded: true }), 'missing')
  // the room not read yet (a project just being opened): wait
  assert.equal(placeOf('d', { shown: [], room: null }), 'wait')
  assert.match(NOT_FOUND, /그 메시지를 찾지 못했어요/)
})

test('SRJ-U-05 영어 사전: 찾기 띠 · 안내 문구', () => {
  const dict = JSON.parse(fs.readFileSync(new URL('../../src/i18n/ko-en.json', import.meta.url), 'utf8'))
  const { tr } = create(dict)
  assert.equal(tr('3개 중 1'), '1 of 3')
  assert.equal(tr('12개 중 7'), '7 of 12')
  assert.equal(tr('더 옛 메시지'), 'Older message')
  assert.equal(tr('더 새 메시지'), 'Newer message')
  assert.equal(tr('찾기 닫기'), 'Close find')
  assert.equal(tr(NOT_FOUND), "Couldn't find that message — it may have been deleted or moved")
  assert.equal(tr('채팅'), 'Chat')
})
