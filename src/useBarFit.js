// A document editor's header that fits its width (OfficeEditorFrame · CraftEditorFrame — the decision is src/barFit.js): this measures.
// Every item that can give way carries data-fit="<id>" and the class fit-<form> from here; the header's CSS draws each form (a badge's
// short words or its dot, a button's icon alone, an item folded into 「더 보기(⋯)」 or hidden). Measured is each item in each of its forms
// (its class swapped for a moment, read, put back — nothing is painted in between), what is always there (the format tile, the name's least,
// 닫기), the gap and the padding — again whenever the header's width changes (ResizeObserver) or what is in it changes (MutationObserver:
// a badge's words, a button coming or going — the English screen's translations too), and once the page's fonts are in.
// data-fit="name": the file's name (its least: src/barFit.js nameLeast); data-fit-more: 「더 보기(⋯)」 (as wide as 닫기 — data-fit-close).
import { ref, onMounted, onBeforeUnmount, nextTick } from 'vue'
import { fitBar, formsOf, nameLeast, BAR_STEPS, NAME_LEAST } from './barFit.js'

const FORM_CLASSES = ['fit-full', 'fit-short', 'fit-dot', 'fit-icon', 'fit-menu', 'fit-hide']

export function useBarFit(bar, { steps = BAR_STEPS, least = NAME_LEAST } = {}) {
  const FORMS = formsOf(steps)
  const forms = ref({})
  const menu = ref([])
  // the name's least width (px), for its min-width
  const nameMin = ref(least)
  const fits = ref(true)
  let ro = null
  let mo = null
  let alive = true

  function measure(el) {
    const cs = getComputedStyle(el)
    const gap = parseFloat(cs.columnGap) || 0
    const width = el.clientWidth - (parseFloat(cs.paddingLeft) || 0) - (parseFloat(cs.paddingRight) || 0)
    const fixed = []
    const items = []
    let more = 0
    let nameW = 0
    for (const c of el.children) {
      if (c.hasAttribute('data-fit-more')) continue
      const id = c.getAttribute('data-fit')
      if (c.hasAttribute('data-fit-close')) more = c.getBoundingClientRect().width
      if (!id || !FORMS[id]) {
        if (id === 'name') { nameW = nameLeast(c.scrollWidth, least); fixed.push(nameW); continue }
        // (the spacer stretches: it holds nothing)
        if (c.classList.contains('sp')) { fixed.push(0); continue }
        if (getComputedStyle(c).display !== 'none') fixed.push(c.getBoundingClientRect().width)
        continue
      }
      const was = FORM_CLASSES.filter((k) => c.classList.contains(k))
      c.classList.remove(...was)
      const w = {}
      for (const f of FORMS[id]) {
        if (f === 'menu' || f === 'hide') continue
        c.classList.add(`fit-${f}`)
        w[f] = c.getBoundingClientRect().width
        c.classList.remove(`fit-${f}`)
      }
      c.classList.add(...was)
      items.push({ id, w })
    }
    return { width, gap, fixed, items, more, nameW }
  }
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b)
  function apply(plan, m) {
    if (!same(plan.forms, forms.value)) forms.value = plan.forms
    if (!same(plan.menu, menu.value)) menu.value = plan.menu
    if (nameMin.value !== m.nameW) nameMin.value = m.nameW
    fits.value = plan.fits
  }
  function update() {
    const el = bar.value
    if (!alive || !el?.isConnected || !el.clientWidth) return
    const m = measure(el)
    const plan = fitBar({ ...m, steps })
    apply(plan, m)
    // (what was measured and decided, on the element: the screen tests record it — e2e office-close-always-visible)
    el.__barFit = { ...m, plan }
    // once drawn so: what is still wider than the header (a width read a pixel short) gives way one step further
    nextTick(() => {
      if (!alive || bar.value !== el) return
      const over = el.scrollWidth - el.clientWidth
      if (over > 0.5) apply(fitBar({ ...m, width: m.width - over, steps }), m)
    })
  }
  /** the class for an item: fit-full · fit-short · fit-dot · fit-icon · fit-menu · fit-hide */
  const fit = (id) => `fit-${forms.value[id] || 'full'}`
  onMounted(() => {
    const el = bar.value
    if (!el) return
    ro = new ResizeObserver(() => update())
    ro.observe(el)
    // (the forms are classes: attribute changes are not watched — only words and items coming or going)
    mo = new MutationObserver(() => update())
    mo.observe(el, { childList: true, subtree: true, characterData: true })
    document.fonts?.ready?.then(() => update())
    update()
  })
  onBeforeUnmount(() => { alive = false; ro?.disconnect(); mo?.disconnect() })
  return { forms, menu, nameMin, fits, fit, update }
}
