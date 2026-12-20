// The files a chat made (src/artifactScope.js — spec openspec/specs/chat-artifacts): which files the view on screen has, their order
// and search, where they show (the right column's list · its rail · the pile · nothing) and where the pile sits by the composer.
// No database, no model.
//   cd server && node --test test/chatArtifacts.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { artifactScope, artifactItems, filterArtifacts, artifactLayout, sideWidth, pilePlace, pileRoom, readFolded, saveFolded, FOLD_KEY, LIST_W, RAIL_W, CHAT_MIN, CAPTION,
  pilePlan, pileName, planSections, PILE_GAP, ROW, PILE_AIR, boxFit, boxTop, boxWidth, BOX_COLS, BOX_COLS_MAX, BOX_AIR, BOX_EDGE } from '../../src/artifactScope.js'
import { windowButtons, TITLE_H } from '../../src/appWindow.js'

const t0 = Date.parse('2026-11-24T10:00:00Z')
const msg = (id, kind, name, sec) => ({ id, kind, content: kind === 'file' ? { name, url: `/f/${id}` } : { text: name }, created_at: new Date(t0 + sec * 1000).toISOString() })
const MAIN = [
  msg('u1', 'text', '숙소 알아봐 줘', 0), msg('a1', 'text', '표로 정리했어요', 1), msg('f1', 'file', '숙소.xlsx', 2), msg('f2', 'file', '지도.png', 3),
  msg('u2', 'text', '영상 목록', 4), msg('a2', 'text', '정리했어요', 5), msg('f3', 'file', '영상.md', 6),
  { id: 'f4', kind: 'file', content: { url: '/f/noname' }, created_at: new Date(t0 + 7000).toISOString() },
]
const convOf = { u1: 'trip', a1: 'trip', f1: 'trip', f2: 'trip', u2: 'yt', a2: 'yt', f3: 'yt' }
const titles = { trip: '출장 숙소', yt: '유튜브 채널' }

test('AS-U-01 범위: 전체 채팅 · 고른 대화 · 프로젝트 방, 그 밖(루틴 · 새 프로젝트 · 다른 방)은 없음', () => {
  assert.equal(artifactScope({ mode: 'chat', activeId: 'm', mainId: 'm' }), 'chat')
  assert.equal(artifactScope({ mode: 'chat', activeId: 'm', mainId: 'm', convFilter: 'trip' }), 'conv')
  assert.equal(artifactScope({ mode: 'project', activeId: 'p1', mainId: 'm', projectIds: ['p1'] }), 'project')
  assert.equal(artifactScope({ mode: 'project', activeId: 'draft-x', mainId: 'm', projectIds: ['p1'] }), null)
  assert.equal(artifactScope({ mode: 'project', activeId: null, mainId: 'm', projectIds: ['p1'] }), null)
  assert.equal(artifactScope({ mode: 'routine', activeId: 'inst-thread', mainId: 'm' }), null)
  // (one sub-topic of a project — spec project-room 「프로젝트 안의 주제」, test/projectTopics.test.js PT-U-11; a working copy's sub-room —
  // openspec/changes/project-fork-thread 「이 작업본의 산출물」)
  assert.deepEqual(Object.keys(CAPTION), ['chat', 'conv', 'project', 'topic', 'fork'])
})

test('AS-U-02 파일: 최근 순, 이름 없는 파일은 뺌, 전체 채팅은 나온 대화를 붙이고 고른 대화는 그 대화 것만', () => {
  const all = artifactItems({ scope: 'chat', messages: MAIN, convOf, titles })
  assert.deepEqual(all.map((x) => x.msg.id), ['f3', 'f2', 'f1'])
  assert.deepEqual(all.map((x) => x.convTitle), ['유튜브 채널', '출장 숙소', '출장 숙소'])
  assert.deepEqual(artifactItems({ scope: 'conv', messages: MAIN, convOf, convFilter: 'trip', titles }).map((x) => x.msg.id), ['f2', 'f1'])
  assert.deepEqual(artifactItems({ scope: 'project', messages: MAIN, convOf, titles }).map((x) => [x.msg.id, x.conv]), [['f3', null], ['f2', null], ['f1', null]])
  assert.deepEqual(artifactItems({ scope: null, messages: MAIN }), [])
  // same time: the later in the chat first; no time: last
  const same = [msg('x', 'file', 'a.md', 1), msg('y', 'file', 'b.md', 1), { id: 'z', kind: 'file', content: { name: 'c.md' } }]
  assert.deepEqual(artifactItems({ scope: 'project', messages: same }).map((x) => x.msg.id), ['y', 'x', 'z'])
  // the chat's own list is left as it was
  assert.equal(MAIN[0].id, 'u1')
})

test('AS-U-03 찾기: 파일 이름 · 나온 대화, 낱말마다, 대소문자 무시', () => {
  const all = artifactItems({ scope: 'chat', messages: MAIN, convOf, titles })
  const ids = (q) => filterArtifacts(all, q).map((x) => x.msg.id)
  assert.deepEqual(ids(''), ['f3', 'f2', 'f1'])
  assert.deepEqual(ids('숙소'), ['f2', 'f1'])
  assert.deepEqual(ids('출장 PNG'), ['f2'])
  assert.deepEqual(ids('유튜브'), ['f3'])
  assert.deepEqual(ids('없음'), [])
})

test('AS-U-04 자리: 채팅 칸(512px + 양옆 40px)이 남으면 오른쪽 목록 · 접으면 띠, 모자라면 더미, 휴대폰은 더미, 문서가 열리면 없음', () => {
  assert.equal(CHAT_MIN, 592)
  assert.equal(artifactLayout({ pageW: 1440, leftW: 420, count: 3 }), 'list')
  assert.equal(artifactLayout({ pageW: 1312, leftW: 420, count: 3 }), 'list')
  assert.equal(artifactLayout({ pageW: 1311, leftW: 420, count: 3 }), 'pile')
  assert.equal(artifactLayout({ pageW: 1280, leftW: 420, count: 3 }), 'pile')
  assert.equal(artifactLayout({ pageW: 1280, leftW: 0, count: 3 }), 'list')
  assert.equal(artifactLayout({ pageW: 1440, leftW: 420, count: 3, folded: true }), 'rail')
  assert.equal(artifactLayout({ pageW: 1100, leftW: 420, count: 3, folded: true }), 'pile')
  assert.equal(artifactLayout({ pageW: 390, leftW: 0, wide: false, count: 3 }), 'pile')
  assert.equal(artifactLayout({ pageW: 1440, leftW: 420, count: 3, docOpen: true }), 'none')
  assert.equal(artifactLayout({ pageW: 390, wide: false, count: 3, docOpen: true }), 'none')
  assert.equal(artifactLayout({ pageW: 1440, count: 0 }), 'none')
  // a docked messenger (400 + 12) narrows the page: 1600 − 412 = 1188
  assert.equal(artifactLayout({ pageW: 1188, leftW: 420, count: 3 }), 'pile')
  assert.equal(artifactLayout({ pageW: 1188, leftW: 0, count: 3 }), 'list')
  assert.deepEqual([sideWidth('list'), sideWidth('rail'), sideWidth('pile'), sideWidth('none')], [LIST_W, RAIL_W, 0, 0])
})

test('AS-U-05 더미의 자리: 입력창 오른쪽에 넉넉하면 옆, 아니면 입력 상자 바로 위 — 휴대폰은 작게', () => {
  // 1280 with Home: the chat column 860 → 174px right of the composer
  assert.deepEqual(pilePlace({ gutter: 174, footTop: 84 }), { mode: 'beside', size: 64, right: 55, bottom: 30, clear: 0 })
  assert.equal(pilePlace({ gutter: 112, footTop: 84 }).mode, 'beside')
  // 1100 with Home: 84px — right over the box, its right edges in line; the row over the box ends 72px short of the composer's right edge
  assert.deepEqual(pilePlace({ gutter: 84, footTop: 84 }), { mode: 'above', size: 64, right: 84, bottom: 94, clear: 72 })
  // a grown composer (typed lines) pushes it up
  assert.equal(pilePlace({ gutter: 84, footTop: 230 }).bottom, 240)
  // a phone: 16px from the edge, small
  assert.deepEqual(pilePlace({ gutter: 16, footTop: 84, small: true }), { mode: 'above', size: 48, right: 16, bottom: 94, clear: 56 })
  assert.equal(pilePlace({ gutter: 400, small: true }).mode, 'above')
  assert.equal(pilePlace({ gutter: 0, footTop: 84 }).right, 16)
  // a turn's row over the box (36px) comes and goes: the pile stays where it was (PR #119 review) — the row keeps left of it
  assert.equal(pilePlace({ gutter: 84, footTop: 120, boxTop: 84, rowH: 36 }).bottom, 94)
  assert.equal(pilePlace({ gutter: 16, footTop: 120, boxTop: 84, rowH: 36, small: true }).bottom, 94)
  // something else over the box (chips 116px tall): over it and over the row's place
  assert.equal(pilePlace({ gutter: 84, footTop: 200, boxTop: 84 }).bottom, 200 + ROW + PILE_GAP)
  // a notice of two lines (62px, 12px over the composer): clear of it
  assert.equal(pilePlace({ gutter: 84, footTop: 84, boxTop: 84, noticeH: 62 }).bottom, 168)
})

// (2026-11-28 · PR #118 후속 회귀 F-CP-03: 390 휴대폰에서 확인 카드의 「만들기」가 더미 밑에 깔림) 더미가 채팅 위에 떠 있으면 목록 끝은 그 위까지 비운다
test('AS-U-05b 더미가 채팅 위에 있으면(입력창 위) 목록이 비워 둘 높이 — 더미 · 이름 · 개수 배지 · 흔들림까지, 입력창 옆이면 0', () => {
  // a phone: the small pile 94px over the bottom — 48 tall, its name under it (6 + 16), the count's badge (6) and the bob (4) over it
  assert.equal(pileRoom(pilePlace({ gutter: 16, footTop: 84, small: true })), 94 + 48 + 32)
  // a narrow window: the big pile above the composer
  assert.equal(pileRoom(pilePlace({ gutter: 84, footTop: 84 })), 94 + 64 + 32)
  // a composer grown by typing raises the pile, and the room with it
  assert.equal(pileRoom(pilePlace({ gutter: 16, footTop: 230, small: true })), 240 + 48 + 32)
  // beside the composer (a desktop with a gutter): clear of the list — nothing changes there
  assert.equal(pileRoom(pilePlace({ gutter: 174, footTop: 84 })), 0)
  assert.equal(pileRoom(null), 0)
  // (change mobile-outputs-button-overlap) the same room while the on-screen keyboard is up — MOO-U-01
})

// 묶음을 입력 상자 바로 위로(2026-12-09 #249 검수 피드백 「산출물 다이얼도 좀 아래로 내려주면 산출물 보는 높이가 좀더 확보될거 같다」 —
// change pile-lower-more-room). 휴대폰 390 · 360 의 입력 상자는 화면 아래 32px 에서 48px: 상자 윗변이 아래에서 80px.
const PHONE_FOOT = { gutter: 16, footTop: 80, boxTop: 80, small: true }
test('PLR-U-01 알림이 없으면 묶음은 입력 상자 바로 위(10px) — 알림 한 줄 자리(50px)를 늘 비우던 고치기 전보다 50px 낮고, 대화가 그만큼 길다', () => {
  const p = pilePlace(PHONE_FOOT)
  assert.equal(p.bottom, 80 + PILE_GAP)
  // before: max(boxTop + 12 + 38 + 10, footTop + 10) = 140 — the list kept 140 + 48 + 32 = 220 under its last card
  assert.equal(140 - p.bottom, 50)
  assert.equal(pileRoom(p), 90 + 48 + 32)
  assert.equal(220 - pileRoom(p), 50)
  // 360 is the same composer: the same place
  assert.deepEqual(pilePlace({ ...PHONE_FOOT }), p)
})

test('PLR-U-02 진행 알약 · 받아쓰기 줄(입력 상자 바로 위 한 줄)은 묶음을 움직이지 않는다 — 그 줄은 묶음 왼쪽에서 끝난다', () => {
  const still = pilePlace(PHONE_FOOT)
  // a turn starts: the pill's row (30 + 6) over the box; it ends: gone — the pile stays
  assert.deepEqual(pilePlace({ ...PHONE_FOOT, footTop: 116, rowH: 36 }), still)
  // dictation's reason on two lines (a taller row): still where it was, the reason wraps left of it
  assert.deepEqual(pilePlace({ ...PHONE_FOOT, footTop: 140, rowH: 60 }), still)
  // where the row ends: the pile (48) and 8px of air left of the composer's right edge — its name under it when that is wider
  assert.equal(still.clear, 48 + PILE_AIR)
  assert.equal(pilePlace({ ...PHONE_FOOT, width: 62 }).clear, 62 + PILE_AIR)
  assert.equal(pilePlace({ ...PHONE_FOOT, width: 108 }).clear, 108 + PILE_AIR)
  // a pile further in than the composer's edge (a gutter under 16px): the row ends past it all the same
  assert.equal(pilePlace({ ...PHONE_FOOT, gutter: 0, width: 62 }).clear, 16 + 62 + PILE_AIR)
})

test('PLR-U-03 알림이 뜨면 그동안만 알림 위로 비키고, 알림이 가면 입력 상자 바로 위로 돌아온다 — 목록의 아래 여백도 따라간다', () => {
  const one = pilePlace({ ...PHONE_FOOT, noticeH: 38 })
  assert.equal(one.bottom, 80 + 12 + 38 + PILE_GAP)
  assert.equal(pileRoom(one), 140 + 48 + 32)
  const two = pilePlace({ ...PHONE_FOOT, noticeH: 62 })
  assert.equal(two.bottom, 80 + 12 + 62 + PILE_GAP)
  assert.deepEqual(pilePlace({ ...PHONE_FOOT, noticeH: 0 }), pilePlace(PHONE_FOOT))
  // a notice while dictation's row shows (the progress pill gives its place to a notice): over the notice, over the row
  assert.equal(pilePlace({ ...PHONE_FOOT, footTop: 116, rowH: 36, noticeH: 38 }).bottom, 116 + 12 + 38 + PILE_GAP)
})

test('PLR-U-04 입력 상자 위에 다른 것(첨부 칩 · 멘션 · 보내지 못한 글)이 있으면 그 위로, 줄 자리까지 — 턴이 와도 가도 그대로', () => {
  // an attachment's chips (40px) over the box: over them and the row's place
  const chips = pilePlace({ ...PHONE_FOOT, footTop: 120 })
  assert.equal(chips.bottom, 120 + ROW + PILE_GAP)
  // the turn's row comes under the chips (they move up 36px): the pile stays
  assert.deepEqual(pilePlace({ ...PHONE_FOOT, footTop: 156, rowH: 36 }), chips)
  // the box grown by typing (no row, nothing else): right over it
  assert.equal(pilePlace({ ...PHONE_FOOT, footTop: 137, boxTop: 137 }).bottom, 137 + PILE_GAP)
})

// (2026-12-17 · change mobile-outputs-button-overlap — lite/local-agent-followup-progress 녹화: 휴대폰에서 「산출물」 더미가 「내 PC」 실행 카드의 아래쪽을
// 가렸다) 자판이 올라와 있어도 목록은 더미 몫의 공간을 그대로 둔다 — 예전(PR #122 검토)에는 0 이라 맨 아래 카드의 오른쪽 아래가 더미 밑에 깔렸다
test('MOO-U-01 자판이 올라와 있어도 목록이 더미 몫으로 비우는 높이는 그대로 — 맨 아래 카드가 더미 위에서 끝난다', () => {
  const place = pilePlace(PHONE_FOOT)
  // (the old second argument — { keyboard: true } — no longer takes the room away)
  assert.equal(pileRoom(place, { keyboard: true }), pileRoom(place))
  assert.equal(pileRoom(place), place.bottom + place.size + 32)
  // the list's bottom room (ChatColumn .msgs: room + 12) is over the pile's top with its badge (bottom + size + 6 + bob 4)
  assert.ok(pileRoom(place) + 12 >= place.bottom + place.size + 10)
  // a composer grown by typing (the keyboard up, words on two lines): the pile rises over it, the room with it
  const grown = pilePlace({ ...PHONE_FOOT, footTop: 120, boxTop: 120 })
  assert.equal(pileRoom(grown) - pileRoom(place), grown.bottom - place.bottom)
  // beside the composer: still 0
  assert.equal(pileRoom(pilePlace({ gutter: 174, footTop: 84 })), 0)
})

test('PLR-U-05 넓은 화면은 그대로 — 입력창 옆(beside)의 자리 · 목록 여백 0 · 줄 비움 0, 오른쪽 목록 칸이면 더미 없음', () => {
  for (const foot of [{ gutter: 174, footTop: 84 }, { gutter: 174, footTop: 120, boxTop: 84, rowH: 36 }, { gutter: 174, footTop: 84, noticeH: 38 }]) {
    const b = pilePlace(foot)
    assert.deepEqual(b, { mode: 'beside', size: 64, right: 55, bottom: 30, clear: 0 })
    assert.equal(pileRoom(b), 0)
  }
  assert.equal(artifactLayout({ pageW: 1280, leftW: 0, count: 3 }), 'list')
  assert.equal(artifactLayout({ pageW: 1280, leftW: 0, room: true }), 'list')
})

test('AS-U-06 접은 채인지: 이 브라우저에 「rail」 · 「list」, 저장소가 막혀도 오류 없이 펼침', () => {
  const mem = new Map()
  const storage = { getItem: (k) => (mem.has(k) ? mem.get(k) : null), setItem: (k, v) => mem.set(k, String(v)) }
  assert.equal(readFolded(storage), false)
  saveFolded(true, storage)
  assert.equal(mem.get(FOLD_KEY), 'rail')
  assert.equal(readFolded(storage), true)
  saveFolded(false, storage)
  assert.equal(readFolded(storage), false)
  const blocked = { getItem() { throw new Error('SecurityError') }, setItem() { throw new Error('QuotaExceeded') } }
  assert.equal(readFolded(blocked), false)
  assert.doesNotThrow(() => saveFolded(true, blocked))
})

// 2026-12-02 사용자: 「여기 산출물 열기를 했을 때 거기에 프로젝트 계획 보기 같은 게 있으면 같이 볼 수 있을 것 같아. 산출물 및 계획 뭐 이런 식으로
// 아이콘 줄어들었을 때 그 조그만한 다이얼로그 부분에는 그렇게 표시해주면 좋겠네」
test('AS-U-07 더미의 계획: 프로젝트 방 · 그 주제에서 읽을 수 있는 계획만, 이름은 「산출물 · 원칙」(2026-12-04 부터 — 화면 이름 「프로젝트 원칙」)', () => {
  const got = { note: { intent: '링크로 슬라이드를 만든다' }, id: 'n1', skills: [], history: [] }
  const plans = { p1: got, p2: null }
  assert.equal(pilePlan({ scope: 'project', activeId: 'p1', plans }), got)
  // a sub-topic of the project (/projects/:id/t/:tid): the project's plan
  assert.equal(pilePlan({ scope: 'topic', activeId: 'p1', plans }), got)
  // another person's room (GET answered 404 — ProjectNote.vue keeps null) · not loaded yet · no room on screen
  assert.equal(pilePlan({ scope: 'project', activeId: 'p2', plans }), null)
  assert.equal(pilePlan({ scope: 'project', activeId: 'p3', plans }), null)
  assert.equal(pilePlan({ scope: 'project', activeId: null, plans }), null)
  // the chat and one conversation of it have no plan
  assert.equal(pilePlan({ scope: 'chat', activeId: 'p1', plans }), null)
  assert.equal(pilePlan({ scope: 'conv', activeId: 'p1', plans }), null)
  assert.equal(pilePlan({ scope: 'project', activeId: 'p1' }), null)
  assert.equal(pileName(got), '산출물 · 원칙')
  assert.equal(pileName(null), '산출물')
})

// 2026-12-04 녹화(오른쪽 「산출물 3」의 첫 줄 「프로젝트 계획」): 「여기 산출물이라고 표현하기 보다는 프로젝트 원칙? 이런식으로 가는게 좋을 것 같고」
// — spec chat-artifacts 「프로젝트 원칙은 산출물이 아니다」 · 시나리오 「프로젝트 원칙은 산출물에 세지 않는다」
test('AS-U-09 프로젝트 원칙은 산출물에 세지 않는다: 원칙의 행 · 바뀐 칩은 산출물이 아니고, 「산출물 N」 · 자리 · 더미 이름은 파일만으로', () => {
  const at = (sec) => new Date(t0 + sec * 1000).toISOString()
  const ROOM = [
    // the room's plan (role system, kind note — the server leaves it out of the room's messages; here it is in, and still not an output)
    { id: 'n1', role: 'system', kind: 'note', content: { projectNote: { intent: '가람컨설팅과의 컨설팅 계약서 초안을 정리한다' } }, created_at: at(0) },
    { id: 'c1', role: 'agent', kind: 'chip', content: { text: '원칙에 넣었어요: 날인은 MOU 다음', planChange: { noteId: 'n1' } }, created_at: at(1) },
    msg('u1', 'text', '계약서 두 건 찾아 줘', 2), msg('f1', 'file', '업무협약서(MOU)_초안.docx', 3), msg('f2', 'file', '용역계약서(2차업무)_초안.docx', 4),
    { ...msg('f3', 'file', '용역계약서(2차업무)_초안.docx', 5), content: { name: '용역계약서(2차업무)_초안.docx', url: '/f/f3', path: '/workspace/계약/용역계약서(2차업무)_초안.docx' } },
  ]
  const plan = { note: { intent: '가람컨설팅과의 컨설팅 계약서 초안을 정리한다' }, id: 'n1', skills: [], history: [] }
  const items = artifactItems({ scope: 'project', messages: ROOM })
  assert.deepEqual(items.map((x) => x.msg.id), ['f3', 'f2', 'f1'], '파일만 — 원칙의 행 · 그 칩은 산출물이 아니다')
  assert.ok(items.every((x) => x.msg.kind === 'file'))
  // the list's 「산출물 N」 and where it shows: the files alone — the principles do not make a list of their own
  assert.equal(artifactLayout({ pageW: 1600, count: items.length }), 'list')
  assert.equal(artifactLayout({ pageW: 1600, count: artifactItems({ scope: 'project', messages: ROOM.slice(0, 3) }).length }), 'none', '원칙만 있는 방: 목록 · 더미 없음(원칙은 방 맨 위의 칩)')
  assert.equal(pilePlan({ scope: 'project', activeId: 'p1', plans: { p1: plan } }), plan)
  // the pile's name: its files and the principles with them; the principles alone when there are no files; files alone where there is no plan
  assert.equal(pileName(plan, items.length), '산출물 · 원칙')
  assert.equal(pileName(plan, 0), '프로젝트 원칙')
  assert.equal(pileName(null, items.length), '산출물')
  assert.equal(pileName(null, 0), '산출물')
  // the captions name outputs only — never the principles
  for (const c of Object.values(CAPTION)) assert.ok(!/원칙|계획/.test(c), c)
})

test('AS-U-08 읽는 계획: 시트의 순서(목적 · 쓰는 도구 · 만들 것 · 지킬 것 · 정한 것), 빈 항목 · 빈 칸은 빠지고 스킬은 이름표로', () => {
  const note = {
    intent: '  링크를 받아 NotebookLM 으로 슬라이드를 만든다 ',
    tools: [{ name: 'NotebookLM', kind: 'browser_skill', ref: 'notebooklm', how: '소스로 넣고 슬라이드' }, { name: ' ', how: '이름 없는 도구' }, { name: '사내 위키', kind: 'service', ref: '', how: '' },
      { name: '옛 스킬', ref: 'gone' }],
    deliverables: [{ text: '슬라이드 PDF' }, { text: '  ' }],
    constraints: [],
    decisions: [{ text: '원문 링크를 함께 남긴다', pinned: true }],
  }
  const s = planSections(note, [{ name: 'notebooklm', label: 'NotebookLM 슬라이드' }])
  assert.equal(s.intent, '링크를 받아 NotebookLM 으로 슬라이드를 만든다')
  assert.deepEqual(s.tools, [{ name: 'NotebookLM', skill: 'NotebookLM 슬라이드', how: '소스로 넣고 슬라이드' }, { name: '사내 위키', skill: '', how: '' }, { name: '옛 스킬', skill: 'gone', how: '' }])
  assert.deepEqual(s.lists.map((l) => [l.key, l.label, l.items]), [['deliverables', '만들 것', ['슬라이드 PDF']], ['decisions', '정한 것', ['원문 링크를 함께 남긴다']]])
  assert.equal(s.empty, false)
  // an empty plan (a room whose plan is not filled yet) · nothing at all
  assert.equal(planSections({ intent: '', tools: [], deliverables: [{ text: '' }], constraints: [], decisions: [] }).empty, true)
  assert.deepEqual(planSections(null), { intent: '', tools: [], lists: [], empty: true })
  assert.equal(planSections({ intent: '목적만' }, null).empty, false)
})

// ---- the open pile's box on a tablet · a computer (change artifact-popup-taller — spec chat-artifacts 「좁으면 입력창을 가리지 않는 더미」) ----
// What ArtifactStack measures on a page with the pile beside the composer (pilePlace beside: 30px up, the box 92px over the stack's bottom —
// its bottom 122px over the window's), the chat as wide as the window (no left column), its tiles as the CSS draws them: a cell of a
// two-line name 91px high, 12px between rows, the box's padding and its 「N개 · 모두 공유」 line 58px.
const CELL = { rowH: 91, headH: 58, gapY: 12, gapX: 8, padX: 24 }
function tablet(W, H, n, more = {}) {
  const right = W - Math.round(((W - 512) / 2 - 64) / 2)
  return boxFit({ top: 0, bottom: H - 122, left: 0, right, viewW: W, groups: [{ n, label: false }], ...CELL, ...more })
}
const tall = (f) => CELL.headH + Math.ceil(21 / f.cols) * CELL.rowH + (Math.ceil(21 / f.cols) - 1) * CELL.gapY

test('APT-U-01 태블릿의 산출물 21개: 위로는 화면 맨 위 8px 아래까지, 4열로 들어가면 4열 그대로 · 낮은 화면은 열을 늘려 스크롤 없이', () => {
  // 1200×900 · 834×1194: four columns (as wide as before, 420px) hold the six rows
  for (const [W, H] of [[1200, 900], [834, 1194]]) {
    const f = tablet(W, H, 21)
    assert.deepEqual([f.cols, f.width, f.fits], [4, 420, true], `${W}×${H}`)
    assert.equal(f.maxH, H - 122 - BOX_AIR, `${W}×${H}: up to the top less 8px`)
    assert.ok(tall(f) <= f.maxH)
  }
  // 1024×768: six rows of four (664px) are over the room (638px) — five columns, five rows
  const m = tablet(1024, 768, 21)
  assert.deepEqual([m.cols, m.width, m.maxH, m.fits], [5, 521, 638, true])
  // the device of the recording (about 920×610): only six columns hold them (four rows, 458px of 480)
  const r = tablet(920, 610, 21)
  assert.deepEqual([r.cols, r.width, r.maxH, r.fits], [6, 622, 480, true])
  assert.ok(boxFit({ ...CELL, top: 0, bottom: 488, left: 0, right: 852, viewW: 920, groups: [{ n: 21 }] }).cols === 6)
  // never wider than the chat's room left of the pile (16px in from its edge): a narrow room keeps four columns — and scrolls
  const tight = tablet(1024, 768, 21, { left: 928 - boxWidth(4) - BOX_EDGE - 10 })
  assert.deepEqual([tight.cols, tight.fits], [4, false])
  assert.equal(BOX_COLS, 4)
  // a phone · a phone held sideways (small): as before — nothing here
  assert.equal(boxFit({ ...CELL, small: true, bottom: 700, right: 380, groups: [{ n: 21 }] }), null)
})

test('APT-U-02 6열로도 넘치면 6열에서 넘친 만큼만 스크롤 · 적으면 4열 그대로 · 폴더 이름 줄도 한 줄로 센다', () => {
  // 30 on the recording's device: six columns, five rows (561px) over 480 → it scrolls, at most six columns
  const r = tablet(920, 610, 30)
  assert.deepEqual([r.cols, r.fits, r.maxH], [BOX_COLS_MAX, false, 480])
  // 30 on 1200×900 · 834×1194: they fit (five columns · four columns)
  assert.deepEqual([tablet(1200, 900, 30).cols, tablet(1200, 900, 30).fits], [5, true])
  assert.deepEqual([tablet(834, 1194, 30).cols, tablet(834, 1194, 30).fits], [4, true])
  // 40 on 1024×768: over even at six — the box reaches the top (8px under it) and scrolls
  const f = tablet(1024, 768, 40)
  assert.deepEqual([f.cols, f.fits, f.maxH], [6, false, 638])
  // a few: four columns, as high as they are (the box's height is its content's; maxH only bounds it)
  assert.deepEqual([tablet(1024, 768, 5).cols, tablet(1024, 768, 5).fits], [4, true])
  // folders' groups: each name a row of its own (labelH), each group's files from a new row
  const g = boxFit({ ...CELL, top: 0, bottom: 646, left: 0, right: 928, viewW: 1024, labelH: 22, groups: [{ n: 9, label: true }, { n: 9, label: true }] })
  // four columns: 2 × (name + 3 rows) = 8 rows — 58 + 2·22 + 6·91 + 7·12 = 732 > 638; five: 2 × (name + 2 rows) = 6 rows — 58 + 44 + 364 + 60 = 526
  assert.deepEqual([g.cols, g.fits], [5, true])
})

test('APT-U-03 화면이 바뀌면 다시: 창 높이가 줄면 열이 늘고 돌아오면 4열 · 창 단추 영역에 걸치면 그 아래 8px · 위 끝은 보이는 영역의 맨 위', () => {
  assert.equal(tablet(1200, 610, 21).cols, 6)
  assert.equal(tablet(1200, 900, 21).cols, 4)
  // the installed app with Chrome's title bar hidden: its buttons on the right, 138px wide, 33px high
  const bars = { left: 0, right: 138, height: 33 }
  // 1024: the box's right edge (928) is past where the buttons start (886) — its top keeps 8px under them
  const w = tablet(1024, 768, 40, { bars })
  assert.equal(w.maxH, 646 - 33 - BOX_AIR)
  assert.equal(boxTop({ top: 0, right: 928, width: 622, viewW: 1024, bars }), 41)
  // 1200: its right edge (1060) is short of them (1062) — up to the top as without them
  assert.equal(tablet(1200, 900, 40, { bars }).maxH, 778 - BOX_AIR)
  // the desktop app's traffic lights on the left (78px): the box on the right never reaches across them …
  const left = { left: 78, right: 0, height: TITLE_H }
  assert.equal(tablet(1024, 768, 40, { bars: left }).maxH, 638)
  // … unless it grows that far left (a window whose chat starts at the left edge, the box 622px wide ending at 690)
  assert.equal(boxTop({ top: 0, right: 690, width: 622, viewW: 800, bars: left }), TITLE_H + BOX_AIR)
  // what is visible starts lower (the page panned under an on-screen keyboard, the page below the buttons — pgl-wco-stack): the top follows it
  const kb = boxFit({ ...CELL, top: 300, bottom: 488, left: 0, right: 852, viewW: 920, groups: [{ n: 21 }] })
  assert.deepEqual([kb.maxH, kb.cols, kb.fits], [180, 6, false])
})

test('APT-U-04 창 단추 영역 읽기: 데스크톱 앱 · 제목 줄을 숨긴 설치한 앱만, 높이가 없으면 머리줄 끌기 띠(40px), 좌우 0(단추 아래에서 시작하는 꼴)이면 없음', () => {
  const el = (classes, vars = {}) => ({ classList: { contains: (c) => classes.includes(c) }, style: { getPropertyValue: (k) => vars[k] ?? '' } })
  assert.deepEqual(windowButtons(el(['pgl-wco', 'pgl-wco-r'], { '--pgl-tb-left': '0px', '--pgl-tb-right': '138px', '--pgl-tb-h': '33px' })), { left: 0, right: 138, height: 33 })
  assert.deepEqual(windowButtons(el(['pgl-desktop', 'pgl-os-darwin'], { '--pgl-tb-left': '78px', '--pgl-tb-right': '0px' })), { left: 78, right: 0, height: TITLE_H })
  assert.equal(windowButtons(el(['pgl-wco', 'pgl-wco-stack'], { '--pgl-tb-left': '0px', '--pgl-tb-right': '0px', '--pgl-tb-h': '33px' })), null)
  assert.equal(windowButtons(el([], { '--pgl-tb-right': '138px' })), null)
  assert.equal(windowButtons(null), null)
})

