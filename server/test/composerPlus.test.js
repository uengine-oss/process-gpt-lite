// The composer's 「+」 (src/composerPlus.js · components/ComposerPlus.vue — change openspec/changes/composer-plus-menu). 2026-12-09 사용자,
// a phone's project room: 「에이전트 선택 칩이 화면의 높이를 다 잡아먹고 있구나. 지금 입력창 부분의 첨부 클립 아이콘을 그냥 + 버튼으로 바꾸고
// 에이전트 변경, 파일첨부, 패널등록이 나오게 바꾸자」. Each item shows where its button showed before (the 「기본」 chip, the 📎 and its folder item,
// 채팅's ＋ 새 패널 만들기) — the rules below are the old buttons' conditions, written out from Composer.vue · ComposerClip.vue as they were
// (origin/main a8b9f232), and every place is checked against them. No browser, no database.
//   cd server && node --test test/composerPlus.test.js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { agentKeyOf, folderOffer, plusItems, plusMark, agentTitle, plusName } from '../../src/composerPlus.js'

// the places a composer is in: what the store says there (app.mode · activeId · mainThread · convFilter · projects · instance · active)
const MAIN = 'm-1', PRJ = 'p-1', OWN = 'p-2'
const PLACES = [
  { name: '채팅', mode: 'chat', activeId: MAIN, kind: 'chat' },
  { name: '채팅의 대화 하나(/chat/c/:cid)', mode: 'chat', activeId: MAIN, conv: 'c-7', kind: 'chat' },
  { name: '프로젝트(폴더 없음 · 참고 폴더)', mode: 'project', activeId: PRJ, kind: 'project' },
  { name: '프로젝트(자기 폴더에서 일함)', mode: 'project', activeId: OWN, kind: 'project', folderMode: 'project' },
  { name: '새 프로젝트', mode: 'project', activeId: null, kind: null },
  { name: '인스턴스 화면', mode: 'routine', activeId: 'i-1', instance: true, kind: 'instance' },
  { name: '프로젝트 방의 인스턴스', mode: 'project', activeId: PRJ, instance: true, kind: 'project' },
  { name: '새 패널 만들기 중', mode: 'chat', activeId: MAIN, kind: 'chat', panelMode: true },
  { name: '열린 앱 위 입력창(overlay)', mode: 'chat', activeId: MAIN, kind: 'chat', overlay: true },
  { name: '채팅 · 답을 쓰는 중(■)', mode: 'chat', activeId: MAIN, kind: 'chat', busy: true },
  { name: '프로젝트 · 답을 쓰는 중(■)', mode: 'project', activeId: PRJ, kind: 'project', busy: true },
]
const store = (p) => ({ overlay: !!p.overlay, panelMode: !!p.panelMode, mode: p.mode, activeId: p.activeId, mainId: MAIN, conv: p.conv || null, projectIds: [PRJ, OWN] })
const newProjectOf = (p) => p.mode === 'project' && !p.activeId && !p.instance
const menuOf = (p) => plusItems({ agentKey: agentKeyOf(store(p)), overlay: !!p.overlay, panelMode: !!p.panelMode, mode: p.mode, busy: !!p.busy,
  folder: folderOffer({ overlay: !!p.overlay, instance: !!p.instance, newProject: newProjectOf(p), kind: p.kind, folderMode: p.folderMode }) })

// ---- the old buttons (origin/main a8b9f232) ----
// Composer.vue agentKey → ComposerAgent (the chip): overlay · panelMode · no room: none; 채팅 main thread; a project of mine
function oldChip(p) {
  if (p.overlay || p.panelMode || !p.activeId) return false
  if (p.mode === 'chat' && p.activeId === MAIN) return true
  return p.mode === 'project' && [PRJ, OWN].includes(p.activeId)
}
// <ComposerClip v-if="!app.panelMode" :folders="!overlay" /> and its menu (ComposerClip.vue offer)
const oldClip = (p) => !p.panelMode
const oldFolder = (p) => oldClip(p) && !p.overlay && !p.instance && (newProjectOf(p) || p.kind === 'chat' || (p.kind === 'project' && p.folderMode !== 'project'))
// <button v-else-if="!overlay && app.mode === 'chat' && plusShown"> — after <button v-if="sendable">; panelMode makes sendable, ■ hides it
// (the 1 s hold after ■ and the send button taking its place were where it stood, not whether it could be pressed — the menu has no place)
const oldPanel = (p) => !p.overlay && p.mode === 'chat' && !p.panelMode && !p.busy

test('CPL-U-01 누가 답할지 고를 수 있는 곳: 채팅 · 채팅의 대화 하나 · 내 프로젝트 — 새 프로젝트 · 인스턴스 · 패널 만들기 중 · overlay 는 아님', () => {
  assert.equal(agentKeyOf(store(PLACES[0])), MAIN)
  assert.equal(agentKeyOf(store(PLACES[1])), `${MAIN}:c-7`)
  assert.equal(agentKeyOf(store(PLACES[2])), PRJ)
  assert.equal(agentKeyOf(store(PLACES[3])), OWN)
  for (const name of ['새 프로젝트', '인스턴스 화면', '새 패널 만들기 중', '열린 앱 위 입력창(overlay)']) assert.equal(agentKeyOf(store(PLACES.find((x) => x.name === name))), null, name)
  // a project that is not in my list (someone else's room I only look at) has no choice either
  assert.equal(agentKeyOf({ mode: 'project', activeId: 'p-9', mainId: MAIN, projectIds: [PRJ] }), null)
  // another thread in 채팅 mode (not the main one)
  assert.equal(agentKeyOf({ mode: 'chat', activeId: 'x-1', mainId: MAIN, projectIds: [] }), null)
})

test('CPL-U-02 폴더는 📎 메뉴가 주던 곳에서만: 채팅 · 자기 폴더 없는 프로젝트(붙이기) · 새 프로젝트(고르기)', () => {
  assert.equal(folderOffer({ kind: 'chat' }), 'attach')
  assert.equal(folderOffer({ kind: 'project' }), 'attach')
  assert.equal(folderOffer({ kind: 'project', folderMode: 'reference' }), 'attach')
  assert.equal(folderOffer({ kind: 'project', folderMode: 'project' }), null)
  assert.equal(folderOffer({ newProject: true }), 'pick')
  assert.equal(folderOffer({ kind: 'chat', instance: true }), null)
  assert.equal(folderOffer({ kind: 'chat', overlay: true }), null)
})

test('CPL-U-03 곳마다 「+」 메뉴 = 그 곳에 있던 단추들(칩 → 에이전트 변경 · 📎 → 파일 첨부 · 폴더 → 폴더 · ＋ → 패널 등록)', () => {
  for (const p of PLACES) {
    const want = [oldChip(p) && 'agent', oldClip(p) && 'files', oldFolder(p) && 'folder', oldPanel(p) && 'panel'].filter(Boolean)
    assert.deepEqual(menuOf(p).map((i) => i.id), want, p.name)
  }
})

test('CPL-U-04 메뉴 모양: 순서는 에이전트 변경 · 파일 첨부 · 폴더 · 패널 등록, 이름은 사용자 말 그대로', () => {
  const at = (name) => menuOf(PLACES.find((x) => x.name === name))
  assert.deepEqual(at('채팅').map((i) => i.label), ['에이전트 변경', '파일 첨부', '지식 붙이기', '패널 등록'])
  // the user's photo: a project room — no 패널 등록 (panels are made in 채팅)
  assert.deepEqual(at('프로젝트(폴더 없음 · 참고 폴더)').map((i) => i.label), ['에이전트 변경', '파일 첨부', '지식 붙이기'])
  assert.deepEqual(at('프로젝트(자기 폴더에서 일함)').map((i) => i.label), ['에이전트 변경', '파일 첨부'])
  assert.deepEqual(at('새 프로젝트').map((i) => i.label), ['파일 첨부', '지식 고르기'])
  assert.deepEqual(at('인스턴스 화면').map((i) => i.label), ['파일 첨부'])
  assert.deepEqual(at('열린 앱 위 입력창(overlay)').map((i) => i.label), ['파일 첨부'])
  // making a panel: nothing in the menu — no + (the box asks for the panel's description; 취소 is its own button)
  assert.deepEqual(at('새 패널 만들기 중'), [])
  // ■ in the box: 패널 등록 waits for the answer, the rest stays
  assert.deepEqual(at('채팅 · 답을 쓰는 중(■)').map((i) => i.id), ['agent', 'files', 'folder'])
  assert.deepEqual(at('프로젝트 · 답을 쓰는 중(■)').map((i) => i.id), ['agent', 'files', 'folder'])
})

test('CPL-U-05 기본이 아닌 에이전트는 「+」에 점: 쓸 수 있는 내 PC CLI 는 on, PC 앱이 꺼진 것은 off, 기본 · 고를 수 없는 곳은 없음', () => {
  const cc = { id: 'claude-code', label: 'Claude Code', where: '내 PC', available: true }
  assert.equal(plusMark(PRJ, 'default', { id: 'default', label: '기본', available: true }), null)
  assert.equal(plusMark(PRJ, 'claude-code', cc), 'on')
  assert.equal(plusMark(PRJ, 'claude-code', { ...cc, available: false }), 'off')
  assert.equal(plusMark(PRJ, 'codex', null), 'on')
  assert.equal(plusMark(null, 'claude-code', cc), null)
})

test('CPL-U-06 「+」의 이름: 기본이면 「추가 메뉴」, 아니면 「추가 메뉴 · 에이전트 Claude Code · 내 PC」', () => {
  const cc = { id: 'claude-code', label: 'Claude Code', where: '내 PC', available: true }
  assert.equal(agentTitle('default', { id: 'default', label: '기본' }), '기본')
  assert.equal(agentTitle('default', null), '기본')
  assert.equal(agentTitle('claude-code', cc), 'Claude Code · 내 PC')
  assert.equal(plusName(null, '기본'), '추가 메뉴')
  assert.equal(plusName('on', 'Claude Code · 내 PC'), '추가 메뉴 · 에이전트 Claude Code · 내 PC')
  assert.equal(plusName('off', 'Codex · 내 PC'), '추가 메뉴 · 에이전트 Codex · 내 PC')
  // (its PC app off: why the message waits, as the chip's name said)
  assert.equal(plusName('off', 'Codex · 내 PC', 'PC 앱이 꺼져 있어요'), '추가 메뉴 · 에이전트 Codex · 내 PC — PC 앱이 꺼져 있어요')
  assert.equal(plusName('on', 'Codex · 내 PC', 'PC 앱이 꺼져 있어요'), '추가 메뉴 · 에이전트 Codex · 내 PC')
})

test('이번 답변 방식은 권한 있는 기본 채팅의 추가 메뉴에서만 연다', () => {
  const at = { agentKey: MAIN, mode: 'chat', retry: true }
  const available = opts => plusItems({ ...at, ...opts }).some(item => item.id === 'retry')
  assert.equal(available({}), true)
  for (const change of [{ retry: false }, { mode: 'project' }, { panelMode: true }, { overlay: true }, { agentKey: null }]) assert.equal(available(change), false)
})
