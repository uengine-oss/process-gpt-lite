// Bounded steps for a browser agent on a Playwright page (2026-11-24, 「브라우저가 먹통이 된」): every look, move and
// wait has a limit; a page that never goes quiet is not waited on; the page read is capped and puts what is on screen
// first; the live view sends a bounded number of frames; a watchdog notices when nothing has moved for a while.
// Nothing here knows about tasks, cards or the database — the server's browser agent (lib/browser.js) uses it through
// either page driver (lib/browserServer.js, this server's Chromium; lib/browserRemote.js, a browser on the person's PC).
// The scripts that run inside the page (SNAPSHOT_JS, DESCRIBE_JS, PAGE_WORDS_JS, IS_SECRET_JS) have a twin in the desktop
// app (desktop/src/browser/pageScripts.js — the desktop runs its own copy, never code the server sends); a test keeps them
// the same (test/browserDriver.test.js).
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

// The stall bar (2026-12-09 「…오래 걸릴 때 나오는 요 팝업은 … 10분 이상 걸릴 때 그때 트리거 되도록 해주자」 — 20 s before):
// PRO_BROWSER_STALL_MS, read once when the server starts; empty, not a number or under a second is the default, ten minutes
export const STALL_DEFAULT_MS = 10 * 60_000
export function stallMsOf(env = process.env) {
  const n = Number(env?.PRO_BROWSER_STALL_MS)
  return Number.isFinite(n) && n >= 1000 ? Math.round(n) : STALL_DEFAULT_MS
}

// The limits, in ms (tests shorten them). A step that runs over is stopped and reported, never waited on without end.
export const STEP = {
  navMs: 20000, // a navigation, until the document is there (DOMContentLoaded) — never 'load' or 'networkidle'
  settleMs: 1500, // then at most this long for 'load': a page that keeps loading is read as it is
  snapMs: 6000, // reading the page
  shotMs: 6000, // its picture
  actMs: 15000, // one click, typing, scrolling (a navigation it starts has navMs of its own)
  modelMs: 90000, // one model turn (asked once more when it runs out)
  planMs: 30000, // the plan (the task goes on without one)
  stallMs: stallMsOf(), // nothing moved for this long (PRO_BROWSER_STALL_MS, 10 minutes): the card says what it is waiting on and offers 다시 시도 · 그만두기
  launchMs: 30000, // starting Chromium
}

// kind: 'timeout' (the limit passed), 'cancel' (the task was cancelled), 'retry' (the person asked to do this step again)
export class StepError extends Error {
  constructor(kind, label, ms = 0) {
    super(kind === 'timeout' ? `${label} took longer than ${Math.round(ms / 1000)} s` : `${label}: ${kind}`)
    this.kind = kind
    this.label = label
    this.ms = ms
  }
}
export const isStop = (e) => e instanceof StepError && (e.kind === 'cancel' || e.kind === 'retry')
const stopOf = (signal, label) => new StepError(signal?.reason === 'retry' ? 'retry' : 'cancel', label)

// work (a promise, or a function returning one) within ms; an aborted signal ends the wait at once. The work itself
// may go on in the background (a Playwright call keeps its own timeout): only the waiting stops.
export function bounded(work, ms, { signal, label = 'step' } = {}) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(stopOf(signal, label))
    let settled = false
    const timer = Number.isFinite(ms) && ms > 0 ? setTimeout(() => done(reject, new StepError('timeout', label, ms)), ms) : null
    const onAbort = () => done(reject, stopOf(signal, label))
    function done(fn, v) {
      if (settled) return
      settled = true
      clearTimeout(timer)
      signal?.removeEventListener('abort', onAbort)
      fn(v)
    }
    signal?.addEventListener('abort', onAbort, { once: true })
    let p
    try { p = typeof work === 'function' ? work() : work } catch (e) { return done(reject, e) }
    Promise.resolve(p).then((v) => done(resolve, v), (e) => done(reject, e))
  })
}

// a pause that a cancel or a retry ends early
export function pause(ms, signal) {
  return bounded(() => new Promise((r) => { const t = setTimeout(r, ms); t.unref?.() }), Infinity, { signal, label: 'pause' })
}

// Opens url without waiting for the page to go quiet: the response has to start within the limit (waitUntil
// 'commit'), then the document is given what is left of it (DOMContentLoaded), then at most settleMs for 'load'.
// A page still loading after that is stopped (window.stop) and read as it is.
// → { ok, partial, ms, error }: ok when the page is there (partial: it never finished loading); error when it never came.
export async function navigate(page, url, { timeoutMs = STEP.navMs, settleMs = STEP.settleMs, signal } = {}) {
  const t0 = Date.now()
  let committed = false
  let error = null
  try {
    await bounded(page.goto(url, { waitUntil: 'commit', timeout: timeoutMs }), timeoutMs + 1000, { signal, label: 'open' })
    committed = true
    const left = Math.max(1000, timeoutMs - (Date.now() - t0))
    await bounded(page.waitForLoadState('domcontentloaded', { timeout: left }), left + 500, { signal, label: 'document' })
  } catch (e) {
    if (isStop(e)) throw e
    error = e
  }
  if (!error) {
    try { await bounded(page.waitForLoadState('load', { timeout: settleMs }), settleMs + 500, { signal, label: 'load' }) } catch (e) { if (isStop(e)) throw e }
  }
  // still loading — or a navigation that never got an answer, which would otherwise be left pending and make the
  // next one fail at once (net::ERR_ABORTED): stopped. What is there is what the agent gets.
  if (error) await stopLoading(page)
  const ms = Date.now() - t0
  if (committed) return { ok: true, partial: !!error, ms, error: '' }
  return { ok: false, partial: false, ms, error: String(error?.message || error || 'not opened').split('\n')[0].slice(0, 160) }
}

// Stops what the page is loading, a navigation still waiting for its answer included: CDP Page.stopLoading needs nothing
// from the page itself (window.stop would wait for a document to run in); outside Chromium, window.stop.
export async function stopLoading(page) {
  try {
    const cdp = await bounded(page.context().newCDPSession(page), 2000)
    await bounded(cdp.send('Page.stopLoading'), 2000)
    cdp.detach().catch(() => {})
  } catch { await bounded(page.evaluate(() => window.stop()), 2000).catch(() => {}) }
}

// After a press: a short pause for the page to react and, when it started a navigation, the new document — bounded.
export async function settleAfter(page, { pauseMs = 500, docMs = 5000, signal } = {}) {
  await pause(pauseMs, signal)
  try { await bounded(page.waitForLoadState('domcontentloaded', { timeout: docMs }), docMs + 500, { signal, label: 'document' }) } catch (e) { if (isStop(e)) throw e }
}

// ---- the page after an action that opens something (change browser-late-menu-flicker, 2026-12-20) ----
// A menu, a dropdown or a popup a press opens often fills in a moment after it appears (a list that loads, an animation, an item added later: Gemini's
// 「도구 → 더보기」 shows 「Deep Research」 about a second late). The agent used to read the page 0.5 s after the press and judge from that.
// So after an action the look is repeated until the page holds still, up to a cap, and the agent reads that one. By the page's structure only —
// the numbered elements it would choose among (tag · name · text) and the address — never by what a word means or which site it is.
export const SETTLE = {
  pollMs: 100, // between two looks
  quietMs: 200, // the elements have to stay the same this long to count as still
  capMs: 3000, // never longer than this from the end of the action (a page that never holds still — a clock, a spinner — is read as it is)
  popupMs: 1300, // an action that made the page's elements grow on the same page (a menu, a list, a dialog opened — not a list that only shrank or was swapped): read no earlier than this after it —
  //               the page that holds still for a moment before a late item comes is not yet finished
}
const keyOf = (e) => `${e.tag}|${e.type || ''}|${e.name || ''}|${e.text || ''}`
// the page's shape for the settle: its address and the numbered elements, in order
export function snapSig(snap) {
  if (!snap || !Array.isArray(snap.els)) return ''
  return `${snap.url || ''}\n${snap.els.map(keyOf).join('\n')}`
}
// elements the second look has that the first did not (as a multiset of their keys)
export function addedBy(before, after) {
  const have = new Map()
  for (const e of before?.els || []) have.set(keyOf(e), (have.get(keyOf(e)) || 0) + 1)
  let n = 0
  for (const e of after?.els || []) {
    const k = keyOf(e)
    if (have.get(k) > 0) have.set(k, have.get(k) - 1)
    else n++
  }
  return n
}
// Reads the page again until it holds still, after an action. first: the look just taken; before: the look the action was chosen from (its
// elements tell whether the action opened something); look(): one more look; endedAt: when the action ended (a look must not be older
// than the floor from it). → { snap, waited (ms), looks, still (held still), capped (the cap passed first), opened (new elements on the same page) }
export async function settleLook({ first, before = null, look, endedAt = Date.now(), now = Date.now, wait = pause, signal, opts = {} } = {}) {
  const o = { ...SETTLE, ...opts }
  const t0 = now()
  let cur = first
  let sig = snapSig(cur)
  let since = now()
  let looks = 1
  const openedBy = (snap) => !!before && !!snap && before.url === snap.url && snap.els.length > before.els.length && addedBy(before, snap) > 0
  let opened = openedBy(cur)
  for (;;) {
    const t = now()
    const floor = opened ? endedAt + o.popupMs : 0
    if (t - since >= o.quietMs && t >= floor) return { snap: cur, waited: t - t0, looks, still: true, capped: false, opened }
    if (t - endedAt >= o.capMs) return { snap: cur, waited: t - t0, looks, still: false, capped: true, opened }
    await wait(o.pollMs, signal)
    const next = await look()
    looks++
    const s = snapSig(next)
    if (s !== sig) { sig = s; since = now(); cur = next; opened = opened || openedBy(cur) }
  }
}

// The agent's view of the page, run inside it (in one frame: lookAll below reads the frames on screen too). Bounded by itself (budgetMs of scanning) and capped (maxEls numbered
// elements, maxText characters): on a page of tens of thousands of nodes it stops early and says so (more.cut).
//  - numbers from an earlier look are taken off first, so a number never points at an element of an older look
//  - only elements on the screen are numbered; when there are more than maxEls, fields and buttons go before links
//  - the text is what is on the screen and the screen below it (scrolling shows the agent new text), not the top of
//    the document; the title and the page's own name (og:site_name / application-name) come along
//  - fields: whether a password or sign-in field is on screen (what the wall check reads besides the text)
export const SNAPSHOT_JS = (opts) => {
  const { maxEls = 120, maxText = 3000, budgetMs = 1500, below = 1, base = 0 } = opts || {}
  const t0 = performance.now()
  const over = () => performance.now() - t0 > budgetMs
  const H = innerHeight, W = innerWidth
  let cut = false
  for (const e of document.querySelectorAll('[data-pro-idx]')) e.removeAttribute('data-pro-idx')
  const meta = (n) => (document.querySelector(`meta[property="${n}"], meta[name="${n}"]`)?.content || '').trim()
  const fields = { password: false, signIn: false }
  const SEL = 'a,button,input,textarea,select,summary,[role=button],[role=link],[role=tab],[role=menuitem],[role=option],[role=checkbox],[role=radio],[role=switch],[role=combobox],[role=searchbox],[role=textbox],[contenteditable=true]'
  const cands = []
  let n = 0
  for (const el of document.querySelectorAll(SEL)) {
    if ((++n & 63) === 0 && over()) { cut = true; break }
    if (el.type === 'hidden') continue
    const r = el.getBoundingClientRect()
    if (r.width < 4 || r.height < 4 || r.bottom < 0 || r.top > H || r.right < 0 || r.left > W) continue
    const st = getComputedStyle(el)
    if (st.visibility === 'hidden' || st.display === 'none') continue
    const tag = el.tagName.toLowerCase()
    const role = el.getAttribute('role') || ''
    const field = tag === 'input' || tag === 'textarea' || tag === 'select' || el.isContentEditable || /^(combobox|searchbox|textbox)$/.test(role)
    cands.push({ el, rank: field ? 0 : tag === 'a' || role === 'link' ? 2 : 1, order: cands.length })
  }
  const visible = cands.length
  const kept = visible > maxEls ? cands.slice().sort((a, b) => a.rank - b.rank || a.order - b.order).slice(0, maxEls).sort((a, b) => a.order - b.order) : cands
  const els = []
  kept.forEach(({ el }, k) => {
    const i = base + k
    el.setAttribute('data-pro-idx', String(i))
    // a secret field shows what it is for and whether it is filled, never its value
    const secret = el.type === 'password' || el.hasAttribute('data-pro-secret') || /^cc-|one-time-code/.test(el.autocomplete || '') ||
      /card.?(no|num)|cardnumber|cvc|cvv|csc|otp/i.test(`${el.name || ''} ${el.id || ''}`)
    const label = el.placeholder || el.getAttribute('aria-label') || ''
    if (el.type === 'password') fields.password = true
    if (el.tagName === 'INPUT' && (el.type === 'email' || String(el.autocomplete || '').split(/\s+/).some((t) => t === 'username' || t === 'email'))) fields.signIn = true
    const own = secret ? label : (el.tagName === 'SELECT' ? el.options[el.selectedIndex]?.text || label : (el.innerText || el.value || label))
    els.push({ i, tag: el.tagName.toLowerCase(), type: el.type || '', name: el.name || '', text: String(own || '').replace(/\s+/g, ' ').trim().slice(0, 60),
      ...(secret ? { secret: true, filled: !!el.value } : {}) })
  })
  // the text on the screen and below it, in document order
  const bottom = H * (1 + below)
  const seen = new Map()
  const shown = (el) => {
    let v = seen.get(el)
    if (v === undefined) {
      const r = el.getBoundingClientRect()
      v = r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < bottom && r.right > 0 && r.left < W && getComputedStyle(el).visibility !== 'hidden'
      seen.set(el, v)
    }
    return v
  }
  const parts = []
  let len = 0, last = null, k = 0
  const root = document.body || document.documentElement
  const walk = root ? document.createTreeWalker(root, NodeFilter.SHOW_TEXT) : null
  for (let node = walk?.nextNode(); node; node = walk.nextNode()) {
    if ((++k & 255) === 0 && over()) { cut = true; break }
    const s = node.nodeValue
    if (!s || !s.trim()) continue
    const p = node.parentElement
    if (!p || /^(SCRIPT|STYLE|NOSCRIPT|TEMPLATE)$/.test(p.tagName) || !shown(p)) continue
    const t = s.replace(/\s+/g, ' ').trim()
    parts.push(p === last ? ` ${t}` : `\n${t}`)
    last = p
    len += t.length + 1
    if (len >= maxText) { cut = true; break }
  }
  return { title: document.title, url: location.href, site: meta('og:site_name') || meta('application-name'), fields,
    text: parts.join('').trim().slice(0, maxText), els,
    ...(cut || visible > els.length ? { more: { visible, cut, scanned: n, ms: Math.round(performance.now() - t0) } } : {}) }
}

// Fields whose value must never reach the model, the live view or (a browser on the person's PC) the server.
export const SECRET_SELECTOR = 'input[type=password], [data-pro-secret], input[autocomplete^="cc-"], input[autocomplete="one-time-code"]'

// Whether element e is a secret field (the type gate: the model never types into one): run inside the page.
export const IS_SECRET_JS = (e, sel) => e.matches(sel) || /card.?(no|num)|cardnumber|cvc|cvv|csc|otp/i.test(`${e.name} ${e.id}`)

// Whether a press of the person's lands on a sign-in page, read from the page's structure — never from its host (confirmation review
// 2026-12-04: login.microsoftonline.com, an Okta tenant, a site's own sign-in form all passed a list of hosts): the pressed control's form,
// or anywhere on the page, holds a field for a password, a one-time code or a user name (as the page marks it for the browser's autofill).
// Hidden ones count too — an account picker keeps its user-name field hidden — so a page that only hides a sign-in form also counts: what is
// lost is one habit not learned (lib/browser.js noteShown)
export const SIGN_IN_JS = (e) => {
  const SEL = 'input[type=password i], input[autocomplete~="one-time-code" i], input[autocomplete~="username" i], input[autocomplete~="current-password" i], input[autocomplete~="new-password" i], input[autocomplete~="webauthn" i]'
  const form = e && e.closest ? e.closest('form') : null
  if (form && form.querySelector(SEL)) return true
  return !!document.querySelector(SEL)
}

// The element an action is about, as the person would name it: a button by its text, a field by its
// label or placeholder (never its value), a secret field only by its kind. `what` is for the purchase gate.
// o.noEditable: the text around it leaves out what is typed in an editor on the page (contenteditable — a press the person makes by hand,
// read for the project's habits: lib/browser.js noteShown)
export const DESCRIBE_JS = (e, o) => {
  const tag = e.tagName.toLowerCase()
  const field = tag === 'input' || tag === 'textarea' || tag === 'select' || e.isContentEditable
  const auto = e.autocomplete || ''
  const id = `${e.name || ''} ${e.id || ''}`
  const secret = e.type === 'password' ? 'password' : /^cc-number/.test(auto) || /card.?(no|num)|cardnumber/i.test(id) ? 'card'
    : /^cc-csc/.test(auto) || /cvc|cvv|csc/i.test(id) ? 'cvc' : /^cc-exp/.test(auto) ? 'exp' : /one-time-code/.test(auto) || /otp/i.test(id) ? 'otp'
      : e.hasAttribute('data-pro-secret') || /^cc-/.test(auto) ? 'secret' : ''
  const label = e.getAttribute('aria-label') || (e.labels && e.labels[0] && e.labels[0].innerText) || e.placeholder || e.getAttribute('title') || ''
  const button = tag === 'input' && /^(submit|button|reset)$/.test(e.type) ? e.value : ''
  const name = (field && !button ? label || e.name || '' : e.innerText || label || button || e.getAttribute('alt') || '').replace(/\s+/g, ' ').trim()
  const what = field && !button ? '' : [e.innerText, e.value, e.getAttribute('aria-label'), e.getAttribute('title')].filter(Boolean).join(' ').trim().slice(0, 80)
  // where a press goes: a link's address, or the address a submit control sends its form to
  const link = e.closest && e.closest('a[href]')
  const submits = (tag === 'button' && (e.type || 'submit') === 'submit') || (tag === 'input' && /^(submit|image)$/.test(e.type))
  // (a submit control's own formaction wins over its form's action — the button's formAction property gives the one that applies)
  const to = link ? link.href : submits && e.form ? (e.formAction || e.form.action) : ''
  // what is around it, by the page's structure only (the intent question reads it against what the person picked — lib/browser.js aroundOf):
  // the text of the nearest dialog, row, list item or menu that holds it, else of the nearest box with a little more text than it (300
  // characters at most); a menu or a list box the page opened from a control (aria-controls · aria-owns) has that control's row before it;
  // inMenu: a menu whose opener the page does not name (the server puts the last press's row before it). 200 characters at most
  // (its shown words one by one, a space between — a dialog's 「취소」 and 「삭제」 side by side are two words, not 「취소삭제」; 400 at most)
  const T = (x) => {
    if (!x) return ''
    const walk = document.createTreeWalker(x, NodeFilter.SHOW_TEXT)
    const out = []
    for (let t = walk.nextNode(), n = 0; t && n < 400; t = walk.nextNode()) {
      const v = t.nodeValue.replace(/\s+/g, ' ').trim()
      const p = t.parentElement
      // (hidden by opacity or visibility too — words the page does not show are not around it: confirmation review 2026-12-04; the older
      // names of the same checks for an older Chromium)
      if (!v || (p && p.checkVisibility && !p.checkVisibility({ opacityProperty: true, visibilityProperty: true, checkOpacity: true, checkVisibilityCSS: true }))) continue
      if (o && o.noEditable && p && p.isContentEditable) continue
      out.push(v)
      n += v.length + 1
    }
    return out.join(' ')
  }
  const HOLD = '[role=dialog],[role=alertdialog],dialog,[role=row],tr,li,[role=listitem],[role=option],[role=menu],[role=listbox]'
  const holder = (x) => {
    const box = x.parentElement && x.parentElement.closest(HOLD)
    if (box) return box
    const own = T(x).length
    for (let p = x.parentElement, k = 0; p && p !== document.body && k < 4; p = p.parentElement, k++) {
      const n = T(p).length
      if (n > own) return n <= 300 ? p : null
    }
    return null
  }
  const box = holder(e)
  const role = box ? box.getAttribute('role') || '' : ''
  const menu = role === 'menu' || role === 'listbox'
  // (its opener: the one control that names it and that the page marks open — aria-expanded; none marked open, or several: not known — a
  // menu every row's button names would otherwise read as the first row's, and a lone control that names it is not said to have opened it:
  // confirmation review 2026-12-04)
  const openers = menu && box.id ? [...document.querySelectorAll(`[aria-controls="${CSS.escape(box.id)}"],[aria-owns="${CSS.escape(box.id)}"]`)] : []
  const shown = openers.filter((x) => x.getAttribute('aria-expanded') === 'true')
  const opener = shown.length === 1 ? shown[0] : null
  const from = opener ? holder(opener) : null
  const around = `${from ? `${T(from)} › ` : ''}${T(box)}`.slice(0, 200)
  return { name: name.length > 30 ? `${name.slice(0, 29)}…` : name, field: !!field && !button, secret, what, ...(to ? { to: String(to).slice(0, 2000) } : {}),
    ...(around ? { around } : {}), ...(menu && e.getAttribute('role') === 'menuitem' ? { menuItem: true } : {}), ...(menu && !from ? { inMenu: true } : {}) }
}

// the line PAGE_WORDS_JS puts between the page's own text and the fields' words (it is written into the function's source, which runs in
// the page: kept the same by test/browserDriver.test.js)
export const WORDS_FIELDS = '\u2063pgl-fields\u2063'
// The words on the page a wait looks for: its text, and what fields hold or show (a value typed in, a placeholder) —
// the model picks until_text from the snapshot, where a field shows itself by those (2026-11-24: waits for the
// placeholder 「어디로 떠나시나요?」 and for 「계룡시」 typed into a field each ran their full minute). A secret field's value is
// never among them (a browser on the person's PC sends these words to the server).
export const PAGE_WORDS_JS = () => {
  const b = document.body
  if (!b) return ''
  const fields = [...document.querySelectorAll('input:not([type=hidden]):not([type=password]):not([data-pro-secret]):not([autocomplete^="cc-"]):not([autocomplete="one-time-code"]),textarea:not([data-pro-secret]),select')].slice(0, 300)
    .map((e) => [e.tagName === 'SELECT' ? e.options[e.selectedIndex]?.text : e.value, e.placeholder, e.getAttribute('aria-label')].filter(Boolean).join(' '))
  // (a fixed line of ours between the page's own text and the fields' words: the busy check reads only what comes before it — a value typed
  // into a field never goes to the judge — lib/browser.js busyState, WORDS_FIELDS)
  return `${b.innerText}\n\u2063pgl-fields\u2063\n${fields.join('\n')}`
}

// The agent's view of a page and of the frames on its screen (a map's result list, a booking form, a sign-in box are
// often an iframe — 2026-11-24: the agent pressed 「주변 키워드 더보기」 six times on a map whose results it could not see).
// Elements are numbered across frames; snap.frameOf (not part of the JSON the model reads) says which frame holds a
// number. A frame that does not answer within its share of the limit is left out, never waited on.
export async function lookAll(page, { maxEls = 120, maxText = 3000, budgetMs = 1500, timeoutMs = STEP.snapMs, view = { width: 1280, height: 800 } } = {}) {
  const t0 = Date.now()
  const left = () => timeoutMs - (Date.now() - t0)
  const main = await bounded(page.evaluate(SNAPSHOT_JS, { maxEls, maxText, budgetMs }), timeoutMs).catch(() => null)
  if (!main) return null
  const frameOf = new Map()
  let n = main.els.length
  const extra = []
  for (const f of page.frames()) {
    if (f === page.mainFrame() || n >= maxEls || left() < 500 || f.isDetached()) continue
    const box = await bounded(async () => (await f.frameElement()).boundingBox(), Math.min(1000, left())).catch(() => null)
    // frames on screen that are big enough to hold content (not trackers, not a 1×1 pixel)
    if (!box || box.width < 120 || box.height < 60 || box.y >= view.height || box.y + box.height <= 0 || box.x >= view.width || box.x + box.width <= 0) continue
    const sub = await bounded(f.evaluate(SNAPSHOT_JS, { maxEls: maxEls - n, maxText: Math.max(500, Math.floor(maxText / 2)), budgetMs: Math.min(budgetMs, 800), base: n }), Math.min(3000, left())).catch(() => null)
    if (!sub || (!sub.els.length && !sub.text)) continue
    for (const e of sub.els) frameOf.set(e.i, f)
    main.els.push(...sub.els)
    n += sub.els.length
    main.fields = { password: main.fields.password || sub.fields.password, signIn: main.fields.signIn || sub.fields.signIn }
    let host = ''
    try { host = new URL(sub.url).host } catch { /* about:blank, srcdoc */ }
    if (sub.text) extra.push(`[frame${host ? ` ${host}` : ''}]\n${sub.text}`)
  }
  if (extra.length) main.text = [main.text, ...extra].join('\n').slice(0, maxText + 1500)
  Object.defineProperty(main, 'frameOf', { value: frameOf, enumerable: false })
  return main
}

// Nothing moved for stallMs: onStall({ what, kind, since }) once, onResume() when something moves again.
//   beat(kind, what, at) — a new phase started (progress): the clock starts again. With `at`, the phase goes on from an earlier one
//                    (the same words waited for again after a wait ran out its own limit: lib/browser.js waitForPage) — the clock
//                    counts from `at`, and a stall already reported stays
//   label(what)      — the same phase says more about itself (a wait counting up): the clock goes on
//   hold() / go()    — waiting on the person is not a stall (its card asks them already)
export function watchdog({ stallMs = STEP.stallMs, onStall, onResume, every = 1000, now = Date.now } = {}) {
  let kind = null, what = '', since = now(), stalled = false, held = false
  const check = () => {
    if (!kind || held || stalled) return false
    if (now() - since < stallMs) return false
    stalled = true
    onStall?.({ kind, what, since })
    return true
  }
  const resume = () => { if (stalled) { stalled = false; onResume?.() } }
  const timer = every ? setInterval(check, every) : null
  timer?.unref?.()
  return {
    beat(k, w = '', at) { kind = k; what = w; if (at === undefined) { since = now(); resume() } else since = at },
    label(w) { what = w },
    hold() { held = true; resume() },
    go(k, w) { held = false; if (k) this.beat(k, w); else since = now() },
    check,
    get state() { return { kind, what, since, stalled, held } },
    stop() { clearInterval(timer); kind = null },
  }
}

// The live view from a CDP screencast, at most one frame per minMs: Chromium sends the next frame only after the last
// one is acknowledged, so holding the acknowledgement holds the rate (and the work of encoding frames nobody needs).
export function throttledScreencast(cdp, { minMs = 333, onFrame } = {}) {
  let last = 0
  let held = null
  cdp.on('Page.screencastFrame', (f) => {
    const wait = Math.max(0, last + minMs - Date.now())
    const deliver = () => {
      held = null
      last = Date.now()
      try { onFrame?.(f) } catch { /* a viewer's trouble is not the page's */ }
      cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {})
    }
    if (!wait) return deliver()
    clearTimeout(held)
    held = setTimeout(deliver, wait)
    held.unref?.()
  })
  return { stop: () => clearTimeout(held) }
}

// ---- the profile lock: a Chromium of this server's own that stopped answering must not keep the profile ----

// The Chromium named in a profile's lock link (<host>-<pid>): { host, pid, here, alive } or null without a lock.
export function lockHolder(dir) {
  let link = ''
  try { link = fs.readlinkSync(path.join(dir, 'SingletonLock')) } catch { return null }
  const m = /^(.+)-(\d+)$/.exec(link)
  if (!m) return { host: '', pid: 0, here: false, alive: false }
  const pid = Number(m[2])
  const here = m[1] === os.hostname()
  return { host: m[1], pid, here, alive: here && alive(pid) }
}
const alive = (pid) => { try { process.kill(pid, 0); return true } catch (e) { return e.code === 'EPERM' } }
// a process's parent: /proc on Linux (the container has no ps), else ps
export function parentOf(pid) {
  try { return Number(fs.readFileSync(`/proc/${pid}/stat`, 'utf8').replace(/^.*\)\s+\S+\s+/, '').split(' ')[0]) || 0 } catch { /* not Linux */ }
  try { return Number(execFileSync('ps', ['-o', 'ppid=', '-p', String(pid)], { encoding: 'utf8', timeout: 2000 }).trim()) || 0 } catch { return 0 }
}

// A process's command line: /proc on Linux, else ps ('' when it cannot be read)
export function commandOf(pid) {
  try { return fs.readFileSync(`/proc/${pid}/cmdline`, 'utf8').split('\0').join(' ') } catch { /* not Linux */ }
  try { return execFileSync('ps', ['-ww', '-o', 'command=', '-p', String(pid)], { encoding: 'utf8', timeout: 2000 }).trim() } catch { return '' }
}
const onProfile = (cmd, dir) => cmd.includes(`--user-data-dir=${dir}`) && !/\s--type=/.test(cmd)
// The Chromium browser process running on profile dir (not its renderers), when it is a child of this process: the
// headless shell keeps no lock link to read it from.
// the profile folders any Chromium on this machine runs on now (whoever started it) → Set of folders
export function profilesRunning() {
  const out = new Set()
  let cmds = []
  try { cmds = fs.readdirSync('/proc').filter((d) => /^\d+$/.test(d)).map((d) => commandOf(d)) } catch {
    try { cmds = execFileSync('ps', ['-axww', '-o', 'command='], { encoding: 'utf8', timeout: 3000, maxBuffer: 8 << 20 }).split('\n') } catch { return out }
  }
  for (const c of cmds) { const m = /--user-data-dir=(\S+)/.exec(c); if (m) out.add(path.resolve(m[1])) }
  return out
}
export function browserPidFor(dir) {
  let list = []
  try { list = fs.readdirSync('/proc').filter((d) => /^\d+$/.test(d)).map((d) => [Number(d), commandOf(d)]) } catch {
    try { list = execFileSync('ps', ['-axww', '-o', 'pid=,command='], { encoding: 'utf8', timeout: 3000, maxBuffer: 8 << 20 }).split('\n').map((l) => /^\s*(\d+)\s+(.*)$/.exec(l)).filter(Boolean).map((m) => [Number(m[1]), m[2]]) } catch { return 0 }
  }
  return list.find(([pid, cmd]) => onProfile(cmd, dir) && parentOf(pid) === process.pid)?.[0] || 0
}

// Frees a profile for the next launch: a Chromium holding it that is this server's own (its pid known — the session's —
// or a child of this process) is stopped; one any other program runs is left alone. The holder is the one the lock link
// names, else (the headless shell keeps no lock) the session's own Chromium if it still runs on this profile. Lock links
// left by a Chromium that is gone (another pod, a crash) are removed. → { stopped, kept, cleared }
export async function releaseProfile(dir, { pid: known = 0, waitMs = 3000 } = {}) {
  const h = lockHolder(dir)
  let stopped = 0
  const holder = h?.alive ? h.pid : known && alive(known) && onProfile(commandOf(known), dir) ? known : 0
  if (holder) {
    const ours = holder !== process.pid && ((known && holder === known) || parentOf(holder) === process.pid)
    if (!ours) return { stopped: 0, kept: holder, cleared: [] }
    try { process.kill(holder, 'SIGKILL') } catch { /* gone meanwhile */ }
    stopped = holder
    const end = Date.now() + waitMs
    while (alive(holder) && parentOf(holder) !== 0 && Date.now() < end) await new Promise((r) => setTimeout(r, 50))
  }
  const cleared = []
  for (const f of ['SingletonLock', 'SingletonSocket', 'SingletonCookie']) {
    try { fs.unlinkSync(path.join(dir, f)); cleared.push(f) } catch { /* not there */ }
  }
  return { stopped, kept: 0, cleared }
}
