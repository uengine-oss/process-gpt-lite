// What a document editor's header (OfficeEditorFrame · CraftEditorFrame) keeps as it is, says shorter, or folds into 「더 보기(⋯)」, so that
// 닫기 (×) and the file's name are in it at any width (2026-12-08 사용자: 「닫기 버튼이 없다.」 — a tablet, a PDF beside the chat: the header
// showed 「PDF · 연결 끊김 · 대화와 연결됨 · 새 판으로 고쳐요 · ↓ · 공유 · ↑ · 최대화 · 전체 화면」 and neither 닫기 nor the name. Every item
// of the header kept its width (flex: none), the panel clips what goes past its edge (overflow: hidden), and the only rules were fixed
// widths (@container 520 · 640 · 800 · 960 · 1000) that could not know how long the badges were at that moment).
// Here the widths are measured (src/useBarFit.js — each item in each of its forms) and this decides; no DOM here (server/test/barFit.test.js,
// spec openspec/specs/office-live-edit 「문서 창 머리줄」).
//
// The steps, in the order things give way — each step is one item going to one form; a step for an item the header does not have
// (no live link, no 가리키기 on a PDF) or a form it has no width for is passed over. The header stops at the first step that fits.

/** the order things give way: [item id, form] */
export const BAR_STEPS = [
  // 1) what only decorates or repeats: the IeumOffice lockup, the ArtCraft app's name
  ['logo', 'hide'], ['app', 'hide'],
  // 2) the badges say it short — the link to the chat first, the save last (it may be the button that saves or reopens)
  ['live', 'short'], ['link', 'short'], ['warn', 'short'], ['save', 'short'],
  // 3) the link to the chat as its dot alone (its title still says all of it)
  ['live', 'dot'], ['link', 'dot'],
  // 4) the buttons lose their words, the least used first
  ['ribbon', 'icon'], ['mention', 'icon'], ['thumbs', 'icon'], ['fullscreen', 'icon'], ['maximize', 'icon'], ['share', 'icon'], ['download', 'icon'],
  // 5) …then go into 「더 보기(⋯)」 (내려받기 · 공유 stay: the arrow and the people are small, and their own popups hang from them)
  ['fullscreen', 'menu'], ['maximize', 'menu'], ['mention', 'menu'], ['ribbon', 'menu'], ['thumbs', 'menu'],
  // 6) last, how the person's work is saved — 「저장 안 됨」 · 「연결 끊김」 · 「자동 저장」 — as its dot alone: it is what the person acts on
  // (e2e F-CS-07: a phone of 390 still reads 「저장 안 됨」)
  ['warn', 'dot'], ['auto', 'dot'], ['save', 'dot'],
]

/** the name keeps at least this much (a few letters and …), or its own width when it is shorter */
export const NAME_LEAST = 80

const EPS = 0.5
// forms with no width in the header: folded into ⋯, or not shown
const AWAY = new Set(['menu', 'hide'])

/** the forms an item can take, by the steps: {id: ['full', …]} */
export function formsOf(steps = BAR_STEPS) {
  const out = {}
  for (const [id, form] of steps) (out[id] ||= ['full']).includes(form) || out[id].push(form)
  return out
}

/**
 * width: the header's inside width (its padding off); gap: the space between two items;
 * fixed: the widths of what is always there and never changes — the format tile, the name's least (nameLeast), the spacer (0), 닫기;
 * items: [{id, w: {full, short?, dot?, icon?}}] — the rest in header order, w measured for each form it has;
 * more: the width of 「더 보기(⋯)」 (shown once anything is folded into it).
 * → {forms: {id: form}, menu: [id…] (in header order), used, room, fits, step}
 * Each item starts 'full'; steps are taken in order until what is shown fits the room left by the fixed parts. A step never makes its
 * item wider than it is (a form it has no width for, or one wider than where it is, is passed over; one as wide is taken — 「저장 안 됨」
 * says the same short), so a narrower header never takes fewer steps than a wider one. When even the last step does not fit, fits is
 * false (the header's own CSS keeps 닫기 in sight then).
 */
export function fitBar({ width, gap = 0, fixed = [], items = [], more = 0, steps = BAR_STEPS } = {}) {
  const list = items.filter((it) => it && it.id)
  const byId = new Map(list.map((it) => [it.id, it]))
  const forms = Object.fromEntries(list.map((it) => [it.id, 'full']))
  const room = (Number(width) || 0) - fixed.reduce((a, b) => a + (Number(b) || 0), 0) - gap * Math.max(0, fixed.length - 1)
  const wide = (it, form) => (AWAY.has(form) ? 0 : Number(it.w?.[form]))
  const used = () => {
    let u = 0
    let folded = false
    for (const it of list) {
      const f = forms[it.id]
      if (f === 'menu') folded = true
      if (AWAY.has(f)) continue
      u += wide(it, f) + gap
    }
    return folded ? u + more + gap : u
  }
  let u = used()
  let step = 0
  while (u > room + EPS && step < steps.length) {
    const [id, form] = steps[step++]
    const it = byId.get(id)
    if (!it || forms[id] === form || AWAY.has(forms[id])) continue
    const to = wide(it, form)
    if (!Number.isFinite(to) || (!AWAY.has(form) && to > wide(it, forms[id]) + EPS)) continue
    forms[id] = form
    u = used()
  }
  return { forms, menu: list.filter((it) => forms[it.id] === 'menu').map((it) => it.id), used: u, room, fits: u <= room + EPS, step }
}

/** the name's least: a few letters and … , or the whole name when it is shorter */
export const nameLeast = (natural, least = NAME_LEAST) => Math.max(0, Math.min(Number(natural) || 0, least))
