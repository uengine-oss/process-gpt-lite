// 문서 창 머리줄이 폭에 맞춰 줄이는 판단(src/barFit.js — change office-close-always-visible, 스펙 openspec/specs/office-live-edit 「문서 창 머리줄은
// 어떤 폭에서도 닫기와 이름을 보여 준다」). 2026-12-08 사용자: 「닫기 버튼이 없다.」 — 태블릿에서 채팅 옆 PDF 창의 머리줄에 닫기와 이름이 없었다.
// 폭과 칸 목록(재 둔 너비)을 넣으면 무엇이 그대로 · 짧게 · 점 · 아이콘 · 「더 보기」로 가는지 나온다. 화면 시험은 e2e office-close-always-visible.spec.js.
//   BF-U-01 넉넉하면 아무것도 줄이지 않는다
//   BF-U-02 사용자 화면(태블릿 1000 → 창 668px · PDF · 연결 끊김 · 새 판으로 고쳐요): 고친 뒤에는 장식 → 배지 짧은 글 → 대화 배지 점 → 리본 글자
//           순서로 줄여 맞고 「연결 끊김」은 글로 남는다. 고치기 전의 칸 너비 합은 머리줄보다 넓다(닫기가 밀려나던 까닭)
//   BF-U-03 줄이는 순서: 배지 글 → 대화 배지 점 → 단추 글자 → 「더 보기」 → 저장 배지 점, 그리고 내려받기 · 공유는 「더 보기」로 가지 않는다
//   BF-U-04 폭이 좁아질수록 줄인 단계가 줄지 않는다(360~1600 모든 폭) · 쓰는 너비는 남은 자리 이하
//   BF-U-05 없는 칸 · 너비가 없는 꼴 · 더 넓어지는 꼴의 단계는 건너뛴다 · 짧은 글이 긴 글과 같으면 짧은 글로 두고 다음 단계로
//   BF-U-06 「더 보기」 단추 너비는 한 번만 센다
//   BF-U-07 어떻게 해도 안 맞으면 fits=false, 줄일 수 있는 데까지 줄인다
//   BF-U-08 이름의 최소 폭(몇 글자 + …): 이름이 더 짧으면 그 이름 폭
//   BF-U-09 단계 목록에서 칸마다 가질 수 있는 꼴
import test from 'node:test'
import assert from 'node:assert/strict'
import { fitBar, formsOf, nameLeast, BAR_STEPS, NAME_LEAST } from '../../src/barFit.js'

// Chromium 에서 잰 너비(2026-12-08, e2e office-close-always-visible F-OC-01 태블릿 1000 — openspec/specs/office-live-edit/e2e/results/oc-forms.json
// 의 measured, 소수 첫째 자리까지)
const GAP = 6
const FIXED_TABLET = [28.6, NAME_LEAST, 0, 30] // 형식 칸 · 이름 최소 · 사이 띄움 · 닫기
const PDF_ITEMS = () => [
  { id: 'save', w: { full: 117.5, short: 68.7, dot: 22 } }, // 연결 끊김 · 다시 열기 → 연결 끊김 → ●
  { id: 'live', w: { full: 167.7, short: 69.4, dot: 22 } }, // 대화와 연결됨 · 새 판으로 고쳐요 → 새 판으로 → ○
  { id: 'logo', w: { full: 68.2 } },
  { id: 'download', w: { full: 84, icon: 30 } },
  { id: 'share', w: { full: 62.5, icon: 30 } },
  { id: 'ribbon', w: { full: 86.2, icon: 30 } },
  { id: 'maximize', w: { full: 72.7, icon: 30 } },
  { id: 'fullscreen', w: { full: 87.2, icon: 30 } },
]
const widthOf = (items, forms) => items.reduce((a, it) => a + (['menu', 'hide'].includes(forms[it.id]) ? 0 : it.w[forms[it.id]] + GAP), 0)
const inner = (sheet) => sheet - 22 // padding 14 + 8
const rank = (plan) => plan.step

test('BF-U-01 넉넉하면 아무것도 줄이지 않는다', () => {
  const p = fitBar({ width: inner(1568), gap: GAP, fixed: FIXED_TABLET, items: PDF_ITEMS(), more: 30 })
  assert.equal(p.fits, true)
  assert.deepEqual(p.menu, [])
  for (const [id, f] of Object.entries(p.forms)) assert.equal(f, 'full', id)
  assert.equal(p.step, 0)
})

test('BF-U-02 사용자 화면: 태블릿 창 668px · PDF · 연결 끊김 · 새 판으로 고쳐요 → 덜 중요한 것부터 줄여 맞는다', () => {
  const items = PDF_ITEMS()
  const width = inner(668)
  // 고치기 전: 모든 칸이 제 너비 그대로(flex: none) — 줄여 둔 것은 저장 배지 짧은 글 · 로고 숨김 · 단추 글자 숨김(리본만)뿐이었다. 그 합이 머리줄보다 넓어 닫기가 밀려났다
  const before = { save: 'short', live: 'full', logo: 'hide', download: 'icon', share: 'full', ribbon: 'icon', maximize: 'full', fullscreen: 'full' }
  const room = width - FIXED_TABLET.reduce((a, b) => a + b, 0) - GAP * (FIXED_TABLET.length - 1)
  assert.ok(widthOf(items, before) > room, `고치기 전 ${widthOf(items, before)} > 자리 ${room}`)
  const p = fitBar({ width, gap: GAP, fixed: FIXED_TABLET, items, more: 30 })
  assert.equal(p.fits, true)
  assert.ok(p.used <= p.room)
  assert.equal(p.forms.logo, 'hide')
  // 「연결 끊김」은 짧은 글로 남고, 대화 배지는 점, 리본만 글자를 뗀다 — 나머지 단추 글자는 그대로, 「더 보기」 없음
  assert.equal(p.forms.save, 'short')
  assert.equal(p.forms.live, 'dot')
  assert.equal(p.forms.ribbon, 'icon')
  for (const id of ['download', 'share', 'maximize', 'fullscreen']) assert.equal(p.forms[id], 'full', id)
  assert.deepEqual(p.menu, [])
  // 리본 글자까지 남기면 넘친다(바로 앞 단계)
  assert.ok(widthOf(items, { ...p.forms, ribbon: 'full' }) > room)
  // PC 1280(창 864px): 대화 배지만 짧은 글, 저장 배지는 「연결 끊김 · 다시 열기」 그대로
  const pc = fitBar({ width: inner(864), gap: GAP, fixed: FIXED_TABLET, items: PDF_ITEMS(), more: 30 })
  assert.equal(pc.forms.save, 'full')
  assert.equal(pc.forms.live, 'short')
})

test('BF-U-03 줄이는 순서: 배지 글 → 대화 배지 점 → 단추 글자 → 「더 보기」 → 저장 배지 점, 내려받기 · 공유는 접지 않는다', () => {
  const items = [...PDF_ITEMS(), { id: 'mention', w: { full: 84, icon: 30 } }]
  const seen = []
  for (let sheet = 1600; sheet >= 240; sheet -= 2) {
    const p = fitBar({ width: inner(sheet), gap: GAP, fixed: FIXED_TABLET, items, more: 30 })
    seen.push(p)
    const anyIcon = ['download', 'share', 'ribbon', 'maximize', 'fullscreen', 'mention'].some((id) => p.forms[id] === 'icon' || p.forms[id] === 'menu')
    const anyMenu = p.menu.length > 0
    if (['save', 'live'].some((id) => p.forms[id] !== 'full')) assert.equal(p.forms.logo, 'hide', `${sheet}: 배지보다 로고가 먼저`)
    if (anyIcon) assert.ok(p.forms.live === 'dot' && p.forms.save !== 'full', `${sheet}: 단추 글자보다 배지 짧은 글 · 대화 배지 점이 먼저 ${JSON.stringify(p.forms)}`)
    if (anyMenu) assert.ok(['download', 'share', 'ribbon', 'maximize', 'fullscreen', 'mention'].every((id) => p.forms[id] !== 'full'), `${sheet}: 접기 전에 단추 글자를 모두 뗀다`)
    if (p.forms.save === 'dot') assert.ok(['ribbon', 'maximize', 'fullscreen', 'mention'].every((id) => p.forms[id] === 'menu'), `${sheet}: 저장 배지는 모두 접은 뒤에야 점으로`)
    assert.ok(!p.menu.includes('download') && !p.menu.includes('share'), `${sheet}: 내려받기 · 공유는 머리줄에`)
  }
  // 「더 보기」로 가는 차례: 전체 화면 → 최대화 → 가리키기 → 리본
  const firstMenu = (id) => seen.findIndex((p) => p.menu.includes(id))
  const order = ['fullscreen', 'maximize', 'mention', 'ribbon'].map(firstMenu)
  assert.ok(order.every((i) => i >= 0), `모두 접힌 적이 있다 ${order}`)
  assert.deepEqual([...order].sort((a, b) => a - b), order)
})

test('BF-U-04 폭이 좁아질수록 줄인 단계는 줄지 않고, 맞으면 쓰는 너비는 자리 이하', () => {
  for (const items of [PDF_ITEMS(), [...PDF_ITEMS(), { id: 'mention', w: { full: 84, icon: 30 } }, { id: 'thumbs', w: { full: 110, icon: 30 } }]]) {
    let last = -1
    for (let sheet = 1600; sheet >= 360; sheet--) {
      const p = fitBar({ width: inner(sheet), gap: GAP, fixed: FIXED_TABLET, items, more: 30 })
      assert.ok(rank(p) >= last, `${sheet}: 단계 ${rank(p)} < ${last}`)
      last = rank(p)
      if (p.fits) assert.ok(p.used <= p.room + 0.5, `${sheet}: ${p.used} > ${p.room}`)
      // 360 휴대폰 폭(padding 14, 간격 2)에서도 맞는다
    }
  }
  const phone = fitBar({ width: 360 - 14, gap: 2, fixed: [30, NAME_LEAST, 0, 30], items: [...PDF_ITEMS(), { id: 'mention', w: { full: 84, icon: 30 } }], more: 30 })
  assert.equal(phone.fits, true, JSON.stringify(phone))
})

test('BF-U-05 없는 칸 · 너비 없는 꼴 · 넓어지는 꼴의 단계는 건너뛰고, 같은 너비의 짧은 글은 짧은 글로 둔다', () => {
  // 저장 안 됨: 짧은 글이 긴 글과 같다 → 짧은 글로 두고(휴대폰에서도 「저장 안 됨」을 읽는다 — e2e F-CS-07) 다음 단계로
  const items = [{ id: 'save', w: { full: 60, short: 60, dot: 22 } }, { id: 'ribbon', w: { full: 87, icon: 30 } }]
  const s = fitBar({ width: 100, gap: 0, fixed: [], items, more: 30 })
  assert.equal(s.forms.save, 'short')
  assert.equal(s.forms.ribbon, 'icon')
  assert.equal(s.fits, true)
  // 그래도 모자라면 리본을 접고(⋯), 마지막에 점
  const p = fitBar({ width: 200, gap: GAP, fixed: [30, 80, 30], items, more: 30 })
  assert.equal(p.forms.save, 'dot')
  // 짧은 글이 더 넓으면 그 단계는 건너뛴다
  const w = fitBar({ width: 50, gap: 0, fixed: [], items: [{ id: 'live', w: { full: 60, short: 70, dot: 22 } }], more: 30 })
  assert.equal(w.forms.live, 'dot')
  assert.equal(w.used, 22)
  // 자동 저장 배지(짧은 글 없음): 점으로만
  const a = fitBar({ width: 200, gap: GAP, fixed: [30, 80, 30], items: [{ id: 'auto', w: { full: 64, dot: 22 } }, { id: 'ribbon', w: { full: 87, icon: 30 } }], more: 30 })
  assert.equal(a.forms.auto, 'dot')
  // 단계 목록에 없는 칸은 늘 그대로
  const b = fitBar({ width: 100, gap: GAP, fixed: [30], items: [{ id: 'other', w: { full: 200 } }], more: 30 })
  assert.equal(b.forms.other, 'full')
  assert.equal(b.fits, false)
})

test('BF-U-06 「더 보기」 단추 너비는 한 번만 센다', () => {
  // 아이콘만으로 90 > 85 → 전체 화면을 접으면 60 + ⋯ 30 = 90 (아직 넘침) → 최대화도 접으면 30 + ⋯ 30 = 60
  const items = [{ id: 'fullscreen', w: { full: 95, icon: 30 } }, { id: 'maximize', w: { full: 81, icon: 30 } }, { id: 'mention', w: { full: 84, icon: 30 } }]
  const p = fitBar({ width: 85, gap: 0, fixed: [], items, more: 30 })
  assert.deepEqual(p.menu, ['fullscreen', 'maximize'])
  assert.equal(p.used, 60)
  assert.equal(p.fits, true)
  // 아이콘만으로 맞으면 아무것도 접지 않는다
  const q = fitBar({ width: 90, gap: 0, fixed: [], items, more: 30 })
  assert.deepEqual(q.menu, [])
  assert.equal(q.used, 90)
})

test('BF-U-07 어떻게 해도 안 맞으면 fits=false, 줄일 수 있는 데까지 줄인다', () => {
  const p = fitBar({ width: inner(200), gap: GAP, fixed: FIXED_TABLET, items: PDF_ITEMS(), more: 30 })
  assert.equal(p.fits, false)
  assert.equal(p.step, BAR_STEPS.length)
  assert.equal(p.forms.save, 'dot')
  assert.equal(p.forms.download, 'icon')
  assert.deepEqual(p.menu, ['ribbon', 'maximize', 'fullscreen'])
})

test('BF-U-08 이름의 최소 폭: 몇 글자 + …, 더 짧은 이름은 제 폭', () => {
  assert.equal(nameLeast(240), NAME_LEAST)
  assert.equal(nameLeast(44), 44)
  assert.equal(nameLeast(0), 0)
  assert.equal(nameLeast(undefined), 0)
  assert.equal(nameLeast(120, 64), 64)
})

test('BF-U-09 칸마다 가질 수 있는 꼴(단계 목록에서)', () => {
  const f = formsOf()
  assert.deepEqual(f.save, ['full', 'short', 'dot'])
  assert.deepEqual(f.live, ['full', 'short', 'dot'])
  assert.deepEqual(f.auto, ['full', 'dot'])
  assert.deepEqual(f.download, ['full', 'icon'])
  assert.deepEqual(f.share, ['full', 'icon'])
  assert.deepEqual(f.fullscreen, ['full', 'icon', 'menu'])
  assert.deepEqual(f.logo, ['full', 'hide'])
  assert.equal(f.close, undefined)
  assert.equal(f.name, undefined)
})
