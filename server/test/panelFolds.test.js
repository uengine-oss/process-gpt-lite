// A project room's panel folds 원칙 · 목표 · 마일스톤 · 사람 so the files get the room (src/panelFolds.js — change project-panel-files-room, spec
// chat-artifacts 「프로젝트 패널의 원칙 · 마일스톤 · 사람은 접히고 산출물이 남는 높이를 쓴다」): what is kept in the browser, the defaults,
// 「크게 보기」 and which group folds first on a short page. No DOM — the panel (ArtifactList.vue) measures, these decide.
//   node --test test/panelFolds.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { FOLDS_KEY, DEFAULT_FOLDED, AUTO_ORDER, MIN_FILE_ROWS, emptyFolds, readPanelFolds, savePanelFolds, foldedOf, choosePanelFold, toggleBigFiles, isBig, autoFolds }
  from '../../src/panelFolds.js'

const memory = (init = {}) => {
  const m = new Map(Object.entries(init))
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), map: m }
}

test('PPF-U-01 기본값: 원칙 · 목표 · 마일스톤은 펼침, 사람은 접힘 — 사람이 고른 것이 없을 때', () => {
  assert.deepEqual(DEFAULT_FOLDED, { plan: false, goals: false, milestones: false, members: true })
  const s = emptyFolds()
  assert.equal(foldedOf('plan', s), false)
  assert.equal(foldedOf('goals', s), false)
  assert.equal(foldedOf('milestones', s), false)
  assert.equal(foldedOf('members', s), true)
  assert.equal(isBig(s), false)
  assert.equal(s.notes, 'shown')
  assert.equal(MIN_FILE_ROWS, 6)
  assert.deepEqual(AUTO_ORDER, ['members', 'milestones', 'goals', 'plan'])
})

test('PPF-U-02 머리를 누른 선택은 저장되고 다시 읽힌다(새로고침) · 저장소가 없거나 깨져도 기본값', () => {
  const st = memory()
  let s = readPanelFolds(st)
  assert.deepEqual(s, emptyFolds())
  s = choosePanelFold(s, 'members', false)
  s = choosePanelFold(s, 'plan', true)
  savePanelFolds(s, st)
  assert.deepEqual(JSON.parse(st.map.get(FOLDS_KEY)), { chosen: { members: 'open', plan: 'folded' }, big: null, notes: 'shown' })
  const again = readPanelFolds(st)
  assert.equal(foldedOf('members', again), false)
  assert.equal(foldedOf('plan', again), true)
  assert.equal(foldedOf('milestones', again), false)
  // (a private window that refuses storage, a value someone else wrote)
  assert.deepEqual(readPanelFolds(null), emptyFolds())
  assert.deepEqual(readPanelFolds(memory({ [FOLDS_KEY]: '{not json' })), emptyFolds())
  assert.deepEqual(readPanelFolds(memory({ [FOLDS_KEY]: JSON.stringify({ chosen: { members: 'wide', nope: 'open', plan: 'open' }, notes: 'x' }) })), { chosen: { plan: 'open' }, big: null, notes: 'shown' })
  assert.doesNotThrow(() => savePanelFolds(s, { setItem: () => { throw new Error('quota') } }))
  // (a key that is not a group: nothing changes)
  assert.equal(choosePanelFold(s, 'files', true), s)
})

test('PPF-U-03 사람의 선택이 높이 규칙보다 먼저다 — 펼친 칸은 자동으로 접히지 않는다', () => {
  const chosen = { milestones: 'open' }
  assert.equal(foldedOf('milestones', { chosen, auto: ['milestones'] }), false)
  assert.equal(foldedOf('plan', { chosen: { plan: 'folded' }, auto: [] }), true)
  assert.equal(foldedOf('plan', { chosen: {}, auto: ['plan'] }), true)
})

test('PPF-U-04 「크게 보기」: 모두 한꺼번에 접고, 다시 누르면 누르기 전 그대로 — 그 사이 머리를 누르면 크게 보기는 풀린다', () => {
  let s = choosePanelFold(emptyFolds(), 'members', false)
  s = toggleBigFiles(s)
  assert.equal(isBig(s), true)
  for (const k of ['plan', 'goals', 'milestones', 'members']) assert.equal(foldedOf(k, s), true, k)
  const st = memory()
  savePanelFolds(s, st)
  const kept = readPanelFolds(st)
  assert.equal(isBig(kept), true)
  s = toggleBigFiles(kept)
  assert.equal(isBig(s), false)
  assert.deepEqual(s.chosen, { members: 'open' })
  assert.equal(foldedOf('plan', s), false)
  assert.equal(foldedOf('members', s), false)
  // (nothing chosen before: back to the defaults)
  const fresh = toggleBigFiles(toggleBigFiles(emptyFolds()))
  assert.deepEqual(fresh.chosen, {})
  assert.equal(foldedOf('members', fresh), true)
  // (a head pressed while 「크게 보기」 is in force: the person's from now on, the button lets go)
  const mid = choosePanelFold(toggleBigFiles(emptyFolds()), 'milestones', false)
  assert.equal(isBig(mid), false)
  assert.deepEqual(mid.chosen, { plan: 'folded', goals: 'folded', milestones: 'open', members: 'folded' })
  // (the notes' choice rides along)
  assert.equal(toggleBigFiles({ ...emptyFolds(), notes: 'hidden' }).notes, 'hidden')
})

// heights from the 1280×800 measure (design 「높이별 줄 수」): the principles' row 64, milestones 2 open 148 / folded 50, people 3 open 210 / folded 50
const SECTIONS = [{ key: 'plan', open: 64, folded: 0 }, { key: 'milestones', open: 148, folded: 50 }, { key: 'members', open: 210, folded: 50 }]
const ROW = 52

test('PPF-U-05 높이가 넉넉하면 아무것도 접지 않는다 · 산출물이 적으면 접지 않는다', () => {
  assert.deepEqual(autoFolds({ room: 262 + 6 * ROW + 40, need: 6 * ROW, sections: SECTIONS, chosen: {} }), [])
  // (three files: their need is their own height)
  assert.deepEqual(autoFolds({ room: 262 + 3 * ROW, need: 3 * ROW, sections: SECTIONS, chosen: {} }), [])
})

test('PPF-U-06 모자라면 사람 → 마일스톤 → 원칙 순서로, 필요한 만큼만 접는다(기본으로 접힌 사람은 이미 접힘)', () => {
  // 800 tall: room 545 — base (plan 64 + milestones 148 + people folded 50 = 262) leaves 283 < 312: the milestones fold (283 + 98 = 381)
  assert.deepEqual(autoFolds({ room: 545, need: 6 * ROW, sections: SECTIONS, chosen: {} }), ['milestones'])
  // shorter still: the principles too
  assert.deepEqual(autoFolds({ room: 400, need: 6 * ROW, sections: SECTIONS, chosen: {} }), ['milestones', 'plan'])
  // the people opened by the person: never folded for the files — the next ones go
  assert.deepEqual(autoFolds({ room: 600, need: 6 * ROW, sections: SECTIONS, chosen: { members: 'open' } }), ['milestones', 'plan'])
  // the milestones opened by the person: the principles go
  assert.deepEqual(autoFolds({ room: 545, need: 6 * ROW, sections: SECTIONS, chosen: { milestones: 'open' } }), ['plan'])
  // everything the person's: nothing to fold even if short
  assert.deepEqual(autoFolds({ room: 100, need: 6 * ROW, sections: SECTIONS, chosen: { plan: 'open', milestones: 'open', members: 'open' } }), [])
  // a group not on the panel (another person's project — no principles): skipped
  assert.deepEqual(autoFolds({ room: 300, need: 6 * ROW, sections: SECTIONS.filter((x) => x.key !== 'plan'), chosen: {} }), ['milestones'])
  // (folding that gains nothing — a group whose open height is unknown — is not a fold)
  assert.deepEqual(autoFolds({ room: 100, need: 6 * ROW, sections: [{ key: 'milestones', open: 50, folded: 50 }], chosen: {} }), [])
})

test('PPF-U-07 「크게 보기」 중에는 모두 사람의 선택(접힘)이라 높이 규칙이 할 일이 없다', () => {
  const s = toggleBigFiles(emptyFolds())
  assert.deepEqual(autoFolds({ room: 100, need: 6 * ROW, sections: SECTIONS, chosen: s.chosen }), [])
})

test('PPF-U-08 목표는 마일스톤 다음, 원칙보다 먼저 접힌다 — 사람이 펼친 목표는 접히지 않는다 (change project-goals-alignment)', () => {
  const four = [SECTIONS[0], { key: 'goals', open: 300, folded: 40 }, ...SECTIONS.slice(1)]
  // base 64 + 300 + 148 + 50 = 562: the milestones give 98, the goals 260
  assert.deepEqual(autoFolds({ room: 780, need: 6 * ROW, sections: four, chosen: {} }), ['milestones'])
  assert.deepEqual(autoFolds({ room: 640, need: 6 * ROW, sections: four, chosen: {} }), ['milestones', 'goals'])
  assert.deepEqual(autoFolds({ room: 480, need: 6 * ROW, sections: four, chosen: {} }), ['milestones', 'goals', 'plan'])
  assert.deepEqual(autoFolds({ room: 480, need: 6 * ROW, sections: four, chosen: { goals: 'open' } }), ['milestones', 'plan'])
})

test('PPF-U-09 접힌 머리가 붙어 서면 그만큼 자리가 남는다 — 그 자리까지 세어 필요한 만큼만 접는다', () => {
  const sections = [{ key: 'plan', open: 60, folded: 0 }, { key: 'goals', open: 150, folded: 51 }, { key: 'milestones', open: 130, folded: 51, tight: 19 }, { key: 'members', open: 200, folded: 51, tight: 19 }]
  // milestones and goals folded: 60 + 51 + (51 - 19) + (51 - 19) = 175
  assert.deepEqual(autoFolds({ room: 475, need: 300, sections }), ['milestones', 'goals'])
  assert.deepEqual(autoFolds({ room: 474, need: 300, sections }), ['milestones', 'goals', 'plan'])
  // the goals open: only the people stand against the milestones — 60 + 150 + 51 + 32 = 293
  assert.deepEqual(autoFolds({ room: 593, need: 300, sections }), ['milestones'])
  // the person's own choice is never folded, and gives nothing back
  assert.deepEqual(autoFolds({ room: 474, need: 300, sections, chosen: { milestones: 'open' } }), ['goals', 'plan'])
})
