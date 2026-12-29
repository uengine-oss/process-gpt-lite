// The page driver for this server's own Chromium (Playwright): one persistent profile per person, the live view by CDP
// screencast, secret fields masked on screen and in the model's pictures, logins typed during takeover reported for the
// vault. lib/browser.js — the agent loop: model, judge, vault, skills, cards — drives a page only through a driver, this
// one or lib/browserRemote.js (a browser on the person's own PC, over their desktop's link). Both have the same small set
// of operations (navigate · look · describe · isSecret · box · click · fill · fillSecret · press · scroll · shot · frameShot ·
// words · text · stop · attach · input · healthy · closeOtherTabs · close); test/browserDriver.test.js runs one suite
// against both.
//
// A driver does not know about tasks: what it sees on its own (a live frame, a download, a login typed by the person, the
// work moving to a new tab) goes to the hooks it was given — on.frame(d, data, url), on.download(d, {name, read}),
// on.wantsDownload(d), on.capture(d, payload), on.moved(d, host).
//
// Tabs (2026-11-29, docs/browser-parallel-tabs.md): ServerDriver is the person's browser and the driver of its first tab. A task that
// runs beside another task of the same person gets a ServerTab (newTab): a tab of its own in the same browser — the same profile, so the
// same sign-ins — with its own page, live view, dialogs, refusals and the pages it opens; its downloads and the logins typed in it go to
// its own hooks. Each page belongs to one driver (owners): a page a tab's page opens is that tab's.
//
// It never signs in to this app (lib/signInSteps.js: the auth server's sign-in steps, Lite's sign-in API and the sign-in screens),
// and it does not open this server's own network (lib/privateNet.js: loopback, private addresses, a container's or a Service's
// name, a mailbox — but this app's own address, and what PRO_BROWSER_PRIVATE_ALLOW allows): such a request — the agent's own goto, a
// link, a hop of a redirect, a new tab, a frame of another site, a page's own fetch, the person's takeover — is refused before it is
// sent, in every tab of this browser (guardSignIn).
import { chromium } from 'playwright'
import { signInPlaces, isSignInStep, stepPatterns } from './signInSteps.js'
import { allowedPrivate, privateRefusal, privatePatterns, hostRules, proxyHosts } from './privateNet.js'
import path from 'node:path'
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import { STEP, navigate, settleAfter, lookAll, throttledScreencast, releaseProfile, lockHolder, browserPidFor, pause,
  SECRET_SELECTOR, IS_SECRET_JS, DESCRIBE_JS, SIGN_IN_JS, PAGE_WORDS_JS } from './browserSteps.js'
import { clipOf, PIC } from './webEvidence.js'
// what a press at a point lands on: the nearest control holding the element there (PageDriver.pressedAt)
export const PRESS_AT = 'button,a[href],[role=button],[role=link],[role=menuitem],[role=menuitemradio],[role=menuitemcheckbox],[role=option],[role=tab],[role=checkbox],[role=radio],[role=switch],input,select,textarea,summary'

const here = path.dirname(fileURLToPath(import.meta.url))

// Where the profiles (and so the sign-ins people made in them) live: PRO_BROWSER_PROFILES, else the
// data volume when there is one (production mounts an empty PVC at /data — a profile inside the
// container is lost on every deploy), else next to the server.
export function profilesDir(env = process.env, data = '/data') {
  if (env.PRO_BROWSER_PROFILES) return path.resolve(env.PRO_BROWSER_PROFILES)
  try {
    if (fs.statSync(data).isDirectory()) { fs.accessSync(data, fs.constants.W_OK); return path.join(data, 'browser-profiles') }
  } catch { /* no data volume here */ }
  return path.join(here, '..', '.browser-profiles')
}
export const PROFILES = profilesDir()
// the profile folders a browser of this server has open, or is opening (lib/browserProfiles.js never empties one of them)
export const PROFILES_IN_USE = new Set()
const inUseBy = new Map() // folder → the launch that marked it (a late close of the browser before does not clear a newer launch's mark)
try { fs.mkdirSync(PROFILES, { recursive: true }) } catch (e) { console.warn('[browser] profiles', PROFILES, e.message) }

export const VIEW = { width: 1280, height: 800 }
// the data volume is shared with other features: Chromium's cache stays small
export const LAUNCH_ARGS = ['--disk-cache-size=52428800']
// what a refused request was, as the agent's next look and the log say it
const REFUSED = { 'sign-in': "a way into this app's own sign-in", private: "an address on this server's own network", mailbox: 'a mailbox on this server\'s own network' }
// The live view: at most this many frames a second (PRO_BROWSER_LIVE_FPS, default 3). An animated page made Chromium
// encode up to 9 frames a second at 1280×800 for every viewer (≈ 0.9 MB/s; 2026-11-24 measurement) — on a phone's
// connection, and on a pod with 2 CPUs shared with the page itself.
export const LIVE = { minMs: Math.round(1000 / Math.max(0.5, Number(process.env.PRO_BROWSER_LIVE_FPS) || 3)), width: 1024, height: 640 }
// The agent's view of the page (lib/browserSteps.js SNAPSHOT_JS: 120 elements, 3000 characters, 1.5 s of scanning)
export const SNAP_OPTS = { maxEls: 120, maxText: 3000, budgetMs: 1500 }

// Runs in every page: masks secret fields on screen and reports logins/cards the user submits
// (during takeover) so the server can seal them into the vault. Values the vault itself filled
// are remembered on the element and not reported back.
const PAGE_GUARD = () => {
  const css = () => {
    const root = document.head || document.documentElement
    if (!root || document.getElementById('__pro_guard')) return // too early: DOMContentLoaded adds it
    const st = document.createElement('style')
    st.id = '__pro_guard'
    st.textContent = '[data-pro-secret],input[autocomplete^="cc-"],input[autocomplete="one-time-code"]{-webkit-text-security:disc!important}'
    root.appendChild(st)
  }
  document.addEventListener('DOMContentLoaded', css)
  css()
  const typed = (el) => el && el.value && el.value !== el.__proFilled
  const field = (scope, test) => [...scope.querySelectorAll('input')].find(test)
  let last = ''
  const report = (scope) => {
    if (typeof window.__proVaultCapture !== 'function') return
    const pw = field(scope, (e) => e.type === 'password' && e.value)
    const cc = field(scope, (e) => /cc-number/.test(e.autocomplete) || /card.?(no|num)|cardnumber/i.test(e.name || e.id))
    let payload = null
    if (pw && typed(pw)) {
      const user = [...scope.querySelectorAll('input')].filter((e) => /^(text|email|tel)$/.test(e.type) && e.value && !/search/i.test(e.name || ''))
        .find((e) => /user|email|login|id|account/i.test(`${e.name} ${e.id} ${e.autocomplete}`)) ||
        [...scope.querySelectorAll('input')].find((e) => /^(text|email|tel)$/.test(e.type) && e.value)
      payload = { kind: 'login', host: location.hostname, username: user ? user.value : '', password: pw.value }
    } else if (cc && typed(cc)) {
      const v = (test) => (field(scope, test) || {}).value || ''
      payload = { kind: 'card', host: location.hostname, number: cc.value,
        exp: v((e) => /cc-exp$/.test(e.autocomplete) || /exp/i.test(e.name || e.id)),
        cvv: v((e) => /cc-csc/.test(e.autocomplete) || /cvc|cvv|csc/i.test(e.name || e.id)),
        name: v((e) => /cc-name/.test(e.autocomplete) || /holder|cardname/i.test(e.name || e.id)) }
    }
    if (!payload) return
    const key = JSON.stringify(payload)
    if (key === last) return
    last = key
    window.__proVaultCapture(payload)
  }
  const scopeOf = (el) => (el && el.closest && el.closest('form')) || document
  document.addEventListener('submit', (e) => report(e.target), true)
  document.addEventListener('click', (e) => { const b = e.target.closest && e.target.closest('button,[type=submit],[role=button]'); if (b) report(scopeOf(b)) }, true)
  document.addEventListener('keydown', (e) => { if (e.key === 'Enter' && e.target.tagName === 'INPUT') report(scopeOf(e.target)) }, true)
}

// A page busy with its own scripts must not hold a task for minutes: every look at it has a limit.
export const within = (p, ms, fallback) => Promise.race([Promise.resolve(p), new Promise((r) => setTimeout(() => r(fallback), ms).unref?.())]).catch(() => fallback)

// a page that does not answer in time (a script holding it) reads as empty, and says so
export const blankOf = (url) => ({ title: '', url, text: '', els: [], more: { unread: true } })
// the agent's view of any Playwright page (the live wall check, test/browser-walls.live.mjs)
export const lookAt = (page) => within(lookAll(page, { ...SNAP_OPTS, timeoutMs: STEP.snapMs, view: VIEW }), STEP.snapMs + 1000, null).then((x) => x || blankOf(page.url()))

// One tab of the person's browser, as a task drives it: its page (and the pages it opened), its live view, what it was told since its
// last look. ServerDriver (the browser, and its first tab) and ServerTab (another tab of it) are both one.
class PageDriver {
  // on: { frame, download, wantsDownload, capture, moved } (see the top of this file)
  constructor(userId, on = {}) {
    this.kind = 'server'
    this.userId = userId
    this.on = on
    this.page = null
    this.cdp = null
    this.frameOf = new Map() // the last look: element number → the frame that holds it
    this.dialogs = [] // a page's alert · confirm · prompt since the last look (answered at once: dismissed, a beforeunload accepted)
    this.refused = [] // what was refused since the last look: { where, why } (guardSignIn)
    this.refusals = 0
    this.frames = new Map() // each of its pages → the CDP ids of the frames in it (its main frame's is the page's target id): a refusal of the
    // guard goes to the tab it was for (gone with the page)
  }

  get tab() { return this.page } // changes when the work moves to another tab
  url() { return this.page?.url() || '' }
  viewport() { return this.page?.viewportSize() || VIEW }
  async title() { return this.page.title().catch(() => '') }

  // A page of this driver's (its first one, a tab it opened): a page that page opens is this driver's too, and the work follows it
  own(page) {
    if (!page || this.browser.owners.get(page) === this) return page
    this.browser.owners.set(page, this)
    page.on('popup', (p) => {
      this.own(p)
      if (this.page && !this.closed && p.context() === this.ctx) this.follow(p).catch((e) => console.warn('[browser] new page', e.message))
    })
    return page
  }
  // a page's alert · confirm · prompt (as Playwright does by itself — dismissed — and the agent's next look says what it said: the same on
  // the person's PC)
  dialog(d) {
    this.dialogs.push(`${d.type()}: ${String(d.message() || '').slice(0, 200)}`)
    if (this.dialogs.length > 5) this.dialogs.shift()
    ;(d.type() === 'beforeunload' ? d.accept() : d.dismiss()).catch(() => {})
  }
  ownsFrame(id) { for (const ids of this.frames.values()) if (ids.has(id)) return true; return false }
  // a request the guard refused for this tab (exact: it was this tab's own page — the next navigate() says so; else the look only)
  noteRefused(where, why, exact) {
    if (exact) { this.refusals++; this.refusedWhy = why }
    this.refused.push({ where, why })
    if (this.refused.length > 5) this.refused.shift()
  }

  // A file the page downloads: kept by the hooks (lib/browser.js keepDownload) while a task holds the browser, else dropped.
  async download(d, from) {
    try {
      if (!this.on.wantsDownload?.(this)) return await d.cancel().catch(() => {})
      await this.on.download?.(this, { name: d.suggestedFilename(), size: async () => (await fs.promises.stat(await d.path())).size, read: async () => fs.promises.readFile(await d.path()) })
    } finally {
      // (kept in storage by now — its file card — or refused: the browser's own copy goes. A person's browser on this server stays open
      // for the server's life, and Playwright removes a download's file only when its browser closes: every file a task downloaded
      // stayed in the pod's temporary folder until the next deploy)
      await d.delete().catch(() => {})
      await this.dropDownloadTabs(from)
    }
  }

  // A link that downloads into a new tab leaves that tab with no page of its own (the download is the opener's);
  // Chrome closes it. Kept open, the work and the live view stayed on a blank tab, and the finished card had no
  // last screen to show (2026-11-22, NotebookLM audio overview). Once the file is kept, the tabs this page opened
  // that never got a page close, and follow() goes back.
  async dropDownloadTabs(from) {
    for (const p of this.closed ? [] : this.ctx.pages()) {
      if (p === from || p.isClosed() || (p.url() && p.url() !== 'about:blank')) continue
      if ((await p.opener().catch(() => null)) === from) await p.close().catch(() => {})
    }
  }

  async follow(p) {
    if (p === this.page || p.isClosed()) return
    const from = this.page
    p.once('close', () => {
      if (this.page !== p || this.closed) return
      const back = !from.isClosed() ? from : this.ctx.pages().filter((x) => !x.isClosed()).at(-1)
      if (back) this.use(back).catch((e) => console.warn('[browser] back to page', e.message))
    })
    await this.use(p)
    await p.waitForLoadState('domcontentloaded', { timeout: 10000 }).catch(() => {})
  }

  async use(p) {
    this.page = p
    await p.bringToFront().catch(() => {})
    const old = this.cdp
    this.cdp = null
    await within(old?.send('Page.stopScreencast'), 2000, null)
    await within(old?.detach(), 2000, null)
    // (a tab that has only just opened may not take it yet: once more a moment later)
    const live = () => this.live().then(() => true)
    const ok = await within(live().catch(() => false), 5000, false) || (this.page === p && await within(new Promise((r) => setTimeout(r, 300)).then(live).catch((e) => { console.warn('[browser] screencast', e.message); return false }), 5000, false))
    if (!ok && this.page === p) console.warn('[browser] no live view for this tab')
    this.on.moved?.(this, hostOf(p.url()))
  }

  // The live view: CDP screencast frames, at most one per LIVE.minMs (lib/browserSteps.js throttledScreencast), to
  // whoever watches (lib/bus.js drops frames for a viewer whose connection has not taken the last ones yet).
  async live() {
    const page = this.page
    const cdp = await this.ctx.newCDPSession(page)
    this.cdp = cdp
    // (which tab a request the guard refuses is for: the page's frames — its main frame's id is the page's target id, then the frames it
    // has and attaches)
    let ids = this.frames.get(page)
    if (!ids) { ids = new Set(); this.frames.set(page, ids); page.once('close', () => this.frames.delete(page)) }
    cdp.on('Page.frameAttached', (e) => { if (e?.frameId) ids.add(e.frameId) })
    cdp.on('Page.frameNavigated', (e) => { if (e?.frame?.id) ids.add(e.frame.id) })
    const info = await within(cdp.send('Target.getTargetInfo'), 2000, null)
    if (info?.targetInfo?.targetId) ids.add(info.targetInfo.targetId)
    await within(cdp.send('Page.enable'), 2000, null)
    const tree = await within(cdp.send('Page.getFrameTree'), 2000, null)
    const walk = (t) => { if (t?.frame?.id) ids.add(t.frame.id); for (const c of t?.childFrames || []) walk(c) }
    walk(tree?.frameTree)
    throttledScreencast(cdp, {
      minMs: LIVE.minMs,
      onFrame: (f) => { if (this.page === page && this.cdp === cdp) this.on.frame?.(this, f.data, page.url()) },
    })
    // 1024×640 at quality 50: half the bytes of 1280×800 at 60 (≈100 KB a frame on a map page, 2026-11-24), the same 16:10 —
    // the card and the full view never show it wider than 1024, and takeover clicks are fractions of it
    await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 50, maxWidth: LIVE.width, maxHeight: LIVE.height, everyNthFrame: 1 })
  }

  // A page that stopped answering (a renderer stuck in a page's script): it is ended and the work goes on in a fresh tab of this
  // driver's — or null when that one does not answer either.
  async freshPage() {
    const answers = (p) => within(p.evaluate(() => 1).then(() => true), 3000, false)
    // the stuck renderer is ended first (CDP Page.crash runs on its IO thread, which a looping script does not hold):
    // a new tab of the same site would otherwise be put in that same process and be stuck as well. Not while another task works in a tab
    // of this browser — a renderer may hold that tab's page too, and it would go with it: then only this page is closed
    const old = this.page
    if (this.browser.othersWork(this)) await within(old.close({ runBeforeUnload: false }), 3000, null)
    else {
      const cdp = this.cdp || await within(this.ctx.newCDPSession(old), 2000, null)
      await within(cdp?.send('Page.crash'), 2000, null)
    }
    const p = await within(this.ctx.newPage(), 5000, null)
    if (!p || !await answers(p)) return null
    this.own(p)
    if (this.page !== p) await this.use(p)
    old.close().catch(() => {}) // (a stuck page may never confirm it closed)
    console.warn('[browser] the page stopped answering: going on in a fresh tab', this.userId)
    return p
  }
  answers() { return within(this.page.evaluate(() => 1).then(() => true), 3000, false) }

  // After a task: tabs it left open (links that opened new tabs, popups) close, all but the one it ended on —
  // each one is a renderer holding memory in a pod with a memory limit. (Only this driver's own: another task's tab, and the
  // pages it opened, stay.)
  async closeOtherTabs() {
    if (this.closed) return
    for (const p of this.ctx.pages()) if (p !== this.page && !p.isClosed() && this.browser.ownerOf(p) === this) await within(p.close(), 3000, null)
  }

  // ---- the page ----
  // (a load that was a way into this app's sign-in — the address itself or a hop on the way — says so: guardSignIn)
  async navigate(url, { signal } = {}) {
    const before = this.refusals
    const r = await navigate(this.page, url, { signal })
    if (!r.ok && this.refusals > before) {
      r.error = this.refusedWhy === 'sign-in' ? 'refused: this browser does not sign in to this app (its sign-in pages and steps are not opened)'
        : 'refused: this browser does not open addresses on this server\'s own network (loopback, private addresses, internal names, a mailbox)'
      // (the refusal's own page comes a moment later: the next load must not be cut off by it)
      await this.page.waitForURL((u) => u.protocol === 'chrome-error:', { waitUntil: 'commit', timeout: 1000 }).catch(() => {})
    }
    return r
  }
  async look() {
    const snap = await lookAt(this.page)
    this.frameOf = snap.frameOf || new Map()
    const said = this.dialogs.splice(0)
    if (said.length) snap.text = `${snap.text || ''}\n${said.map((d) => `[dialog] ${d}`).join('\n')}`
    const refused = [...new Map(this.refused.splice(0).map((r) => [`${r.where} ${r.why}`, r])).values()]
    if (refused.length) snap.text = `${snap.text || ''}\n${refused.map((r) => `[not opened] ${r.where} — ${REFUSED[r.why] || REFUSED['sign-in']}, which this browser does not ${r.why === 'sign-in' ? 'take' : 'open'}`).join('\n')}`
    return snap
  }
  // the element numbered i in the last look, in whichever frame holds it
  el(i) { return (this.frameOf.get(Number(i)) || this.page).locator(`[data-pro-idx="${i}"]`).first() }
  // what an element is (DESCRIBE_JS) — {} when it does not answer in time, null with strict when it is gone
  async describe(i, { strict = false, ms = 1500 } = {}) {
    const p = this.el(i).evaluate(DESCRIBE_JS, undefined, { timeout: ms })
    return strict ? p.catch(() => null) : within(p, ms + 1000, {})
  }
  async isSecret(i) { return this.el(i).evaluate(IS_SECRET_JS, SECRET_SELECTOR, { timeout: 3000 }) }
  // Where element i is, in page pixels of the live view (scrolled into view first, as the click itself would) → {x, y, w, h}
  async box(i) {
    const loc = this.el(i)
    await loc.scrollIntoViewIfNeeded({ timeout: 2000 })
    const b = await loc.boundingBox({ timeout: 2000 })
    if (!b) return null
    const { width: w, height: h } = this.viewport()
    return { x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2), w, h }
  }
  // After a press: a short pause for the page to react, and the new page's load when it navigated (bounded)
  settle(signal) { return settleAfter(this.page, { pauseMs: 500, docMs: 5000, signal }) }
  // → { picker } — picker: the press opened the page's file picker (a control that makes its file field when pressed, as NotebookLM's
  // 「파일 업로드」 does). A press gives it no file, and this browser shows no picker: lib/browser.js tells the agent to use attach_file,
  // which presses it itself (2026-11-29 production: the agent pressed 「파일 업로드」, nothing came, and the upload never happened)
  async click(i, { signal } = {}) {
    // (heard while the press and its settling last — no wait of its own; a picker heard is not answered, so nothing is chosen)
    let picker = false
    const page = this.page
    const heard = () => { picker = true }
    page.on('filechooser', heard)
    try {
      await this.el(i).click({ timeout: 8000 })
      await this.settle(signal)
    } finally { page.off('filechooser', heard) }
    return { picker }
  }
  async fill(i, text, { enter = false, signal } = {}) {
    await this.el(i).fill(text, { timeout: 8000 })
    if (enter) { await this.el(i).press('Enter', { timeout: 8000 }); await this.settle(signal) }
  }
  // a vault value into the page: the element remembers it (so the page guard does not "capture" it back) and is masked.
  // keys: typed key by key as a person types (masked first; 40–100 ms between keys) — sign-in pages that read the keys
  // their fields get (lib/browser.js typeSecret)
  async fillSecret(i, value, { keys = false, signal } = {}) {
    const loc = this.el(i)
    const v = String(value)
    if (!keys) {
      await loc.fill(v)
      await loc.evaluate((e, x) => { e.__proFilled = x; e.setAttribute('data-pro-secret', '') }, v)
      return
    }
    await loc.evaluate((e, x) => { e.__proFilled = x; e.setAttribute('data-pro-secret', '') }, v, { timeout: 3000 })
    await loc.fill('', { timeout: 5000 })
    for (const ch of v) {
      await loc.pressSequentially(ch, { timeout: 5000 })
      await pause(40 + Math.floor(Math.random() * 60), signal)
    }
  }
  // a key on element i (Enter sends a sign-in form), then the page's answer (bounded)
  async press(i, key, { signal } = {}) {
    await this.el(i).press(key, { timeout: 5000 })
    await this.settle(signal)
  }
  // the wheel turns what is under the pointer: over the element given (its list, its frame), else the middle of the page
  async scroll(i, dy, { signal } = {}) {
    const box = i != null && i !== '' ? await within(this.el(i).boundingBox({ timeout: 1500 }), 2500, null) : null
    const { width, height } = this.viewport()
    await this.page.mouse.move(box ? box.x + box.width / 2 : width / 2, box ? box.y + box.height / 2 : height / 2)
    await this.page.mouse.wheel(0, dy)
    await pause(300, signal) // (the page scrolls a moment after the wheel: the next look sees where it went)
  }
  // the model's picture: secret fields painted over
  async shot() {
    return this.page.screenshot({ type: 'jpeg', quality: 50, mask: [this.page.locator(SECRET_SELECTOR)], maskColor: '#1d1d1f', timeout: STEP.shotMs }).catch(() => null)
  }
  // A part of the screen as a small picture, for the evidence under an answer (lib/webEvidence.js — change web-answer-evidence): element
  // i's box (scrolled into view first, as a press would), or box — fractions of the model's screenshot —, cut and capped by clipOf; secret
  // fields painted over as in the model's picture → {jpeg, x, y, width, height}, or null (nothing on screen there, or too small)
  async clipShot({ i = null, box = null, limits = PIC } = {}) {
    let rect = null
    if (i != null && i !== '') {
      const loc = this.el(i)
      await loc.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {})
      rect = await within(loc.boundingBox({ timeout: 2000 }), 2500, null)
      if (!rect) return null
    }
    const clip = clipOf({ rect, box: rect ? null : box, view: this.viewport(), limits })
    if (!clip) return null
    const take = (quality) => this.page.screenshot({ type: 'jpeg', quality, clip, mask: [this.page.locator(SECRET_SELECTOR)], maskColor: '#1d1d1f', timeout: STEP.shotMs }).catch(() => null)
    let jpeg = await take(limits.quality)
    if (jpeg && jpeg.length > limits.maxBytes) jpeg = await take(limits.lowQuality)
    return jpeg && jpeg.length <= limits.maxBytes ? { jpeg, ...clip } : null
  }
  // the live view's picture now (base64), or null
  async frameShot() {
    const shot = await this.page.screenshot({ type: 'jpeg', quality: 55, timeout: STEP.shotMs }).catch(() => null)
    return shot ? shot.toString('base64') : null
  }
  words() { return within(this.page.evaluate(PAGE_WORDS_JS), 5000, null) }
  text() { return within(this.page.evaluate(() => document.body.innerText.slice(0, 6000)), STEP.snapMs, '') }
  stop() { return within(this.page.evaluate(() => window.stop()), 2000, null) }
  // the page on screen as a PDF, as the site prints it (this browser is headless Chromium, which prints; the page is the person's
  // signed-in one) — bounded like an action
  // (fails with the same codes as the browser on the person's PC — browserRemote.js pdf)
  async pdf() {
    const buf = await within(this.page.pdf({ format: 'A4', printBackground: true }).catch((e) => { throw Object.assign(e, { code: 'pdf-failed' }) }), STEP.actMs, null)
    if (!buf?.length) throw Object.assign(new Error('the page was not printed in time'), { code: 'pdf-timeout' })
    return buf
  }
  // a file (a path on this machine) into a file field, or through the file picker the control opens
  async attach(i, file, _name, expectedUrl = '') {
    const page = this.page
    const check = (frame) => {
      if (!expectedUrl) return
      if (frame === undefined) frame = this.frameOf.get(Number(i))
      if (page !== this.page || page.url() !== expectedUrl || (frame !== undefined && frame !== page.mainFrame())) throw new Error('upload destination changed')
    }
    check()
    if (await this.el(i).evaluate((e) => e.tagName === 'INPUT' && e.type === 'file', undefined, { timeout: 3000 })) { check(); await this.el(i).setInputFiles(file); return }
    // the file fields already there (in the control's frame) are marked first: if no picker comes, only a field this press made is used
    const scope = this.frameOf.get(Number(i)) || this.page
    const fields = scope.locator('input[type=file]')
    // (a page that will not run the mark is left unmarked: then no field counts as the press's own, and nothing is filled without a picker)
    let marked = false
    await Promise.resolve().then(() => fields.evaluateAll((els) => { for (const e of els) e.__proFieldBefore = true })).then(() => { marked = true }, () => {})
    const urlOf = () => { try { return scope.url() } catch { return '' } }
    const before = urlOf()
    check()
    const opened = this.page.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null)
    await this.el(i).click({ timeout: 8000 })
    const chooser = await opened
    if (chooser) {
      if (expectedUrl) check(await chooser.element().ownerFrame())
      await chooser.setFiles(file)
      return
    }
    // no picker came: the control made its file field in the page instead (hidden) — exactly one new field, else nothing is filled.
    // Not when the press moved the page to another view (a single-page site's route: its fields are not this control's)
    if (!marked || urlOf() !== before) throw new Error('the control opened no file picker and made no file field of its own')
    const fresh = []
    const n = await fields.count()
    for (let k = 0; k < n; k++) if (!(await fields.nth(k).evaluate((e) => !!e.__proFieldBefore).catch(() => true))) fresh.push(k)
    if (fresh.length !== 1) throw new Error('the control opened no file picker and made no file field of its own')
    check()
    await fields.nth(fresh[0]).setInputFiles(file)
  }
  // Takeover: raw input forwarded from the live view (coords are 0..1 of the viewport).
  // What a press of the person's at (x, y) — 0..1 of the viewport, as input gets it — is about to press, before it is pressed (「직접 제어」 —
  // lib/browser.js input keeps it for the project's browser habits): the control under the point (its nearest button, link, menu item,
  // option, tab or field) as DESCRIBE_JS reads it — {name, what, around, secret, …, signIn, pageTitle} — or null (nothing there, a frame, no
  // answer in time). signIn: the page is a sign-in page by its structure (SIGN_IN_JS); pageTitle: the page's title as it is now
  async pressedAt(x, y, { ms = 800 } = {}) {
    const { width, height } = this.viewport()
    // (one call, sent before the press: the element under the point and what it is — DESCRIBE_JS, without the text typed in an editor)
    const src = `((D, SI, px, py) => { const e = document.elementFromPoint(px, py); const PRESS = ${JSON.stringify(PRESS_AT)}; `
      + `const el = (e && e.closest && e.closest(PRESS)) || e; return el ? { ...D(el, { noEditable: true }), signIn: SI(el), pageTitle: String(document.title || '') } : null })`
      + `(${DESCRIBE_JS.toString()}, ${SIGN_IN_JS.toString()}, ${Number(x * width)}, ${Number(y * height)})`
    return within(this.page.evaluate(src).catch(() => null), ms, null)
  }
  async input(ev) {
    const { width, height } = this.viewport()
    if (ev.type === 'click') await this.page.mouse.click(ev.x * width, ev.y * height)
    if (ev.type === 'key') await this.page.keyboard.press(ev.key)
    if (ev.type === 'text') await this.page.keyboard.type(ev.text)
    if (ev.type === 'scroll') await this.page.mouse.wheel(0, ev.dy)
  }
  addCookies(list) { return this.ctx.addCookies(list) }
}

// The person's browser — one persistent profile, so one set of sign-ins — and the driver of its first tab. Other tabs of it (newTab)
// are ServerTabs; the guard, the vault's capture and the watchers of every page are this one's, and send what they see to the
// driver whose page it is (owners).
export class ServerDriver extends PageDriver {
  constructor(userId, on = {}) {
    super(userId, on)
    this.ctx = null
    this.pid = 0
    this.paused = 0 // requests the guard looked at (tests: what an ordinary page's loads cost)
    this.owners = new WeakMap() // page → the driver it belongs to (none: this one)
    this.tabs = new Set() // the other tabs open now (ServerTab)
    this.watched = new WeakSet()
    this.gen = 0 // how many times this browser was launched: a task that took it before a restart finds its pages gone
  }

  // dir: a profile folder of its own (a browser with nothing stored — lib/browser.js takeBrowser fresh), else the person's
  static async open(userId, on, { dir = null } = {}) {
    const d = new ServerDriver(userId, on)
    if (dir) d.ownDir = dir
    await d.launch()
    return d
  }

  get browser() { return this }
  get closed() { return !this.ctx || !!this.ctx._closed }
  get dir() { return this.ownDir || path.join(PROFILES, this.userId) }
  ownerOf(page) { return (page && this.owners.get(page)) || this }
  // another task works in a tab of this browser now (held: lib/browser.js sets it on the tab a task takes — its first tab too)
  othersWork(but = null) { return [this, ...this.tabs].some((d) => d !== but && d.held) }

  // Chromium on the person's profile. The profile is freed first: lock links a Chromium that is gone left behind (another
  // pod, a crash), and a Chromium of this server's own that stopped answering (lib/browserSteps.js releaseProfile). A launch
  // that fails is tried once more after freeing it again.
  async launch() {
    this.gen++
    const dir = this.dir
    fs.mkdirSync(dir, { recursive: true })
    const mark = Symbol('launch')
    PROFILES_IN_USE.add(dir); inUseBy.set(dir, mark)
    const unmark = () => { if (inUseBy.get(dir) === mark) { inUseBy.delete(dir); PROFILES_IN_USE.delete(dir) } }
    // (a profile being emptied of all but its sign-ins — lib/browserProfiles.js — is opened once that is done)
    await (await import('./browserProfiles.js')).emptied(dir)
    const freed = await releaseProfile(dir, { pid: this.pid })
    if (freed.stopped || freed.cleared.length) console.log('[browser] freed the profile', this.userId, freed.stopped ? `stopped ${freed.stopped}` : '', freed.cleared.join(','))
    // (names of one label resolve to nothing in this browser but the allowed ones: lib/privateNet.js hostRules)
    // (its own forward proxy, by however short a name, still resolves: lib/privateNet.js proxyHosts)
    this.allow = allowedPrivate()
    const options = { headless: true, viewport: VIEW, locale: 'ko-KR', args: LAUNCH_ARGS, timeout: STEP.launchMs }
    options.args = [...LAUNCH_ARGS, `--host-resolver-rules=${hostRules(this.allow, { proxies: proxyHosts({ args: LAUNCH_ARGS, proxy: options.proxy }) })}`]
    let ctx
    try { ctx = await chromium.launchPersistentContext(dir, options) } catch (e) {
      console.warn('[browser] launch failed, once more:', String(e.message).split('\n')[0])
      await releaseProfile(dir)
      ctx = await chromium.launchPersistentContext(dir, options).catch((err) => { unmark(); throw err })
    }
    ctx.on('close', () => { ctx._closed = true; unmark() })
    // (before any page loads: a browser whose guard cannot be turned on is not used)
    this.places = signInPlaces()
    try { await this.guardSignIn(ctx) } catch (e) {
      console.warn(`[browser] ${e.message} — the browser of ${this.userId} is closed`)
      await within(ctx.close(), 5000, null)
      throw e
    }
    this.ctx = ctx
    // the Chromium this driver runs (its lock link names it, else its command line): stopped by releaseProfile should it
    // stop answering and not close
    this.pid = lockHolder(dir)?.pid || browserPidFor(dir)
    await ctx.addInitScript(PAGE_GUARD)
    // (a login typed into a page goes to the driver of that page — the task whose tab it is)
    await ctx.exposeBinding('__proVaultCapture', (src, payload) => { const o = this.ownerOf(src?.page); return Promise.resolve(o.on.capture?.(o, payload)).catch((e) => console.warn('[vault capture]', e.message)) })
    // every page's downloads and dialogs go to the driver whose page it is
    const watch = (page) => {
      if (this.watched.has(page)) return
      this.watched.add(page)
      page.on('download', (d) => this.ownerOf(page).download(d, page).catch((e) => console.warn('[browser] download', e.message)))
      page.on('dialog', (d) => this.ownerOf(page).dialog(d))
    }
    // a link that opens a new tab, a sign-in popup: the work (and the live view) of the tab it came from moves there, and back when it
    // closes (own: the popup of a page is its driver's)
    this.page = null
    ctx.on('page', watch)
    this.page = ctx.pages()[0] || await ctx.newPage()
    watch(this.page)
    this.own(this.page)
    await within(this.page.evaluate(PAGE_GUARD), 3000, null)
    await within(this.live(), 5000, null)
    return this
  }

  // This browser never signs in to this app (lib/signInSteps.js) and does not open this server's own network (lib/privateNet.js). One
  // CDP session on the browser itself turns on Fetch for the whole browser — every tab and every frame, from its first request: a new
  // tab, a popup, a frame of another site in a process of its own — pausing only page loads (documents: a page, a frame, each hop of a
  // redirect), every request to the auth server's and this app's hosts, and every request that goes by name or number to a private
  // address; those refused fail (net::ERR_BLOCKED_BY_CLIENT), the rest go on as they were. Every other request — what an ordinary
  // site's page loads — is never paused, and the HTTP cache works as it does without it (a Playwright route would take every request
  // through this process and turn the cache off). The next look says what was refused and why. When it cannot be turned on, the
  // browser is not used (launch).
  async guardSignIn(ctx) {
    const patterns = [...privatePatterns(), ...stepPatterns(this.places)]
    const cdp = await within(ctx.browser()?.newBrowserCDPSession(), 5000, null)
    if (!cdp) throw new Error('the sign-in guard could not be turned on (no session on the browser)')
    cdp.on('Fetch.requestPaused', async (e) => {
      const url = e.request?.url || ''
      this.paused++
      const document = e.resourceType === 'Document'
      let why = null
      try { why = await privateRefusal(url, { document, allow: this.allow }) || (isSignInStep(url, this.places, { document }) ? 'sign-in' : null) } catch { why = 'private' }
      if (!why) return cdp.send('Fetch.continueRequest', { requestId: e.requestId }).catch(() => {})
      this.refuse(url, why, e.frameId)
      cdp.send('Fetch.failRequest', { requestId: e.requestId, errorReason: 'BlockedByClient' }).catch(() => {})
    })
    if (!await within(cdp.send('Fetch.enable', { patterns }).then(() => true), 5000, false)) throw new Error('the sign-in guard could not be turned on')
  }
  // why: 'sign-in' · 'private' · 'mailbox' (only where it was — host and path — is said and logged: never the query)
  // frameId: the frame the request was for — the tab whose page holds that frame hears it (the next look, and navigate() for its own page's
  // load); with other tabs open, one no tab's frames name is only logged, never told to another task
  refuse(url, why = 'sign-in', frameId = '') {
    let where = ''
    try { const u = new URL(url); where = `${u.host}${u.pathname}` } catch { /* not an address */ }
    const mine = frameId ? [this, ...this.tabs].find((d) => d.ownsFrame(frameId)) : null
    if (mine) mine.noteRefused(where, why, true)
    else if (!this.tabs.size) this.noteRefused(where, why, true)
    console.warn(`[browser] refused (${REFUSED[why] || REFUSED['sign-in']}): ${where}`)
  }

  // The same driver on a new Chromium: the old one is closed (stopped, when closing hangs) and the profile freed. (One at a time: the tabs
  // of a browser that closed all find it so — each one opens a page of its own in the new one, ServerTab.healthy)
  relaunch(why) {
    this.relaunching ||= (async () => {
      console.warn(`[browser] restarting the browser of ${this.userId}: ${why}`)
      const old = this.ctx
      this.cdp = null
      if (old && !old._closed) { old._closed = true; await within(old.close(), 5000, null) }
      await this.launch()
      return this
    })().finally(() => { this.relaunching = null })
    return this.relaunching
  }

  // Before a task drives the browser: the page has to answer (a renderer stuck in a page's script does not, and every
  // look at it would run out its limit). Else a fresh tab; else a fresh browser on the same profile — not while another task works in a
  // tab of it (that task's page would go too): this task stops instead, saying the page stopped answering.
  async healthy() {
    if (this.closed) return this.relaunch('the browser closed')
    if (await this.answers()) return this
    if (await this.freshPage()) return this
    if (this.othersWork(this)) throw new Error('the page stopped answering')
    return this.relaunch('the page stopped answering')
  }

  // Another tab of this browser for a task beside the one on this tab (on: its hooks — the same ones, by default)
  async newTab(on = this.on) {
    const t = new ServerTab(this, on)
    this.tabs.add(t)
    try { return await t.open() } catch (e) { this.tabs.delete(t); throw e }
  }

  // Closes the browser (the profile stays on disk); a Chromium that does not close (stuck) is stopped, so the profile opens
  // again next time
  async close() {
    if (!this.ctx) return
    this.tabs.clear()
    const closed = await within(this.ctx.close().then(() => true), 5000, false)
    if (!closed) await releaseProfile(this.dir, { pid: this.pid })
  }
}

// A tab of the person's browser for one task beside another (ServerDriver newTab): the same profile — the same sign-ins, cookies and
// storage — with a page, live view, dialogs and refusals of its own; the pages it opens are its own. Closed with those pages when its
// task is over (close).
export class ServerTab extends PageDriver {
  constructor(browser, on = {}) {
    super(browser.userId, on)
    this.base = browser
    this.gone = false
    this.held = false // a task works in it now (lib/browser.js): the browser is not restarted under it
  }
  get browser() { return this.base }
  get ctx() { return this.base.ctx }
  // (a tab whose page is of a browser that was opened again since — it crashed — is as good as closed)
  get closed() { return this.gone || this.base.closed || (!!this.page && this.page.context() !== this.base.ctx) }
  get dir() { return this.base.dir }

  async open() {
    const p = await within(this.ctx.newPage(), 5000, null)
    if (!p) throw new Error('a new tab of the browser did not open')
    this.own(p)
    this.page = p
    await within(this.live(), 5000, null)
    return this
  }

  // the page has to answer before its task drives it: a browser that closed (crashed) opens again — once, for every tab of it — and this
  // tab gets a page there; a page stuck in its script is ended and the work goes on in a fresh tab of its own (never a new browser: the
  // other tasks' tabs are in this one)
  async healthy() {
    if (this.gone) throw new Error('this tab is closed')
    if (this.base.closed) await this.base.relaunch('the browser closed')
    if (!this.page || this.page.isClosed() || this.page.context() !== this.ctx) return this.open()
    if (await this.answers()) return this
    if (await this.freshPage()) return this
    throw new Error('the page stopped answering')
  }

  async close() {
    if (this.gone) return
    this.gone = true
    this.held = false
    this.base.tabs.delete(this)
    const cdp = this.cdp
    this.cdp = null
    await within(cdp?.send('Page.stopScreencast'), 2000, null)
    await within(cdp?.detach(), 2000, null)
    if (this.base.closed) return
    for (const p of this.ctx.pages()) if (this.base.ownerOf(p) === this && !p.isClosed()) await within(p.close(), 3000, null)
  }
}

export const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, '') } catch { return String(u || '').slice(0, 60) } }