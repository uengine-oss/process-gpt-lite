// The doc panel scroll test's own world (change doc-panel-scroll-flicker — e2e/tests/feature/doc-panel-scroll.spec.js · tests/desktop/
// doc-panel-scroll.spec.js): a stack of its own (lib/localStack.js), a real IeumOffice editor host (lib/officeHost.js), a made-up photo
// site standing for Wikimedia Commons (one night photo), one person (윤가람, 가나정밀 — made up) with a project room whose chat has a
// 17-page DOCX full of tables in fonts a Mac does not have (fixtures/long-tables-doc.docx — the editor substitutes them and says so).
// measure(): the page's own record of every frame while the document scrolls — the panel and its editor stay the same elements, shown,
// the page number moves one step at a time; the glass (backdrop-filter) around the scrolling document; how many frames the sky drew.
import http from 'node:http'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, freePort, REPO } from './localStack.js'
import { startOfficeHost, officeHostDir } from './officeHost.js'

export const DOC_NAME = '가나정밀 데이터 연동 설계서.docx'
const DOCX_TYPE = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
const NOWHERE = 'http://127.0.0.1:9'
export const hasOfficeHost = () => !!officeHostDir()

// a made-up night photo (a starry sky over dark hills), any width
const nightPhoto = (w, h) => {
  const stars = Array.from({ length: 140 }, (_, i) => `<circle cx="${(i * 97) % w}" cy="${(i * 53) % (h * 0.55)}" r="${1 + (i % 3) * 0.7}" fill="#fff" fill-opacity="${0.35 + (i % 5) / 9}"/>`).join('')
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
<defs><linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#070b1d"/><stop offset="1" stop-color="#26315c"/></linearGradient></defs>
<rect width="${w}" height="${h}" fill="url(#s)"/>${stars}
<path d="M0 ${h * 0.64} L${w * 0.2} ${h * 0.44} L${w * 0.36} ${h * 0.6} L${w * 0.55} ${h * 0.38} L${w * 0.72} ${h * 0.58} L${w * 0.88} ${h * 0.47} L${w} ${h * 0.56} L${w} ${h} L0 ${h}Z" fill="#141a30"/>
<path d="M0 ${h * 0.8} Q${w * 0.3} ${h * 0.7} ${w * 0.55} ${h * 0.79} T${w} ${h * 0.74} L${w} ${h} L0 ${h}Z" fill="#0b0f1f"/></svg>`
}

function photoSite(port) {
  const server = http.createServer((req, res) => {
    const m = /^\/thumb\/a\/ab\/Night_over_the_ridge\.jpg\/(\d+)px-Night_over_the_ridge\.jpg$/.exec(new URL(req.url, 'http://x').pathname)
    if (!m) { res.writeHead(404); return res.end() }
    const w = Number(m[1])
    res.writeHead(200, { 'Content-Type': 'image/svg+xml', 'Cache-Control': 'no-store' })
    res.end(nightPhoto(w, Math.round(w / 1.5)))
  })
  return new Promise((ok, no) => server.once('error', no).listen(port, '127.0.0.1', () => ok(server)))
}

// email: the person's address (a demo's own account — default pro-rt-ds-<run>@uengine.org)
export async function startDocScroll({ tenant, email, apiFrom = 8951, webFrom = 5481, officeFrom = 5491, siteFrom = 59981 } = {}) {
  const run = crypto.randomBytes(3).toString('hex')
  const host = await startOfficeHost({ from: officeFrom })
  const sitePort = freePort(siteFrom, 10)
  const site = await photoSite(sitePort)
  const SITE = `http://127.0.0.1:${sitePort}`
  let S
  try {
    S = await startStack({ tenant: tenant || `doc-scroll-${run}`, apiFrom, webFrom, officeTarget: host.url,
      env: { PRO_OFFICE_HOST_URL: host.url, PRO_BG_COMMONS_API: `${SITE}/w/api.php`, PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '',
        PRO_MEMENTO_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_JUDGE_URL: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_EMBED_URL: '', PRO_TERMINAL_KEY: '' } })
  } catch (e) { site.close(); await host.stop(); throw e }
  try { return await seed({ S, host, site, SITE, run, email }) } catch (e) {
    await S.stop().catch(() => {}); site.close(); await host.stop()
    throw e
  }
}

// (the shared dev database now and then answers 「Database error checking email」 while it recovers: the sign-in is tried again)
async function person(S, email, name) {
  for (let i = 0; ; i++) {
    try { return await S.person(email, name) } catch (e) { if (i >= 5 || !/Database error|5\d\d/.test(e.message)) throw e }
    await new Promise((ok) => setTimeout(ok, 4000))
  }
}

async function seed({ S, host, site, SITE, run, email }) {
  const ME = await person(S, email || `pro-rt-ds-${run}@uengine.org`, '윤가람')
  await S.join(ME)
  // the project room and the document card in it (as the agent leaves one)
  const [room] = await S.q(`insert into pro_threads(user_id, kind, title) values ($1, 'project', '가나정밀 데이터 연동') returning id`, [ME.id])
  const bytes = fs.readFileSync(path.join(REPO, 'e2e/fixtures/long-tables-doc.docx'))
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/attachments`, { method: 'POST', body: bytes, headers: { Authorization: `Bearer ${ME.token}`, 'Content-Type': DOCX_TYPE, 'X-File-Name': encodeURIComponent(DOC_NAME) } })
  if (!r.ok) throw new Error(`attachment → ${r.status}`)
  const att = await r.json()
  await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1, 'user', 'text', $2)`, [room.id, { text: '연동 설계서를 같이 검토해요' }])
  await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1, 'agent', 'file', $2)`, [room.id, { name: DOC_NAME, url: att.url, type: DOCX_TYPE }])
  const photo = {
    id: 'commons:930001', provider: 'commons', title: 'Night over the ridge', author: 'Jiho Kang', license: 'CC0', sourceName: 'Wikimedia Commons',
    sourceUrl: 'https://commons.wikimedia.org/wiki/File:Night_over_the_ridge.jpg', width: 6000, height: 4000,
    thumb: `${SITE}/thumb/a/ab/Night_over_the_ridge.jpg/330px-Night_over_the_ridge.jpg`,
    src: Object.fromEntries([960, 1280, 1920, 2560, 3840].map((w) => [w, `${SITE}/thumb/a/ab/Night_over_the_ridge.jpg/${w}px-Night_over_the_ridge.jpg`])),
  }
  const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
  return {
    S, host, ME, room: room.id, site: SITE,
    // the background this person chose: the night photo (as the person in the recording had) · a solid colour · the sky
    usePhoto: () => S.api(ME.token, '/background', { method: 'PUT', body: { photo, keep: 'always', date: today() } }),
    useColor: (color) => S.api(ME.token, '/background', { method: 'PUT', body: { color } }),
    useSky: () => S.api(ME.token, '/background', { method: 'DELETE' }),
    async stop() {
      const { admin } = await import(path.join(REPO, 'server/lib/supa.js'))
      for (const dir of [`pgpt-pro/${ME.id}/att`, `pgpt-pro/${ME.id}/copies`]) {
        const l = await admin.storage.from('files').list(dir, { limit: 1000 }).catch(() => ({ data: [] }))
        if (l.data?.length) await admin.storage.from('files').remove(l.data.map((o) => `${dir}/${o.name}`)).catch(() => {})
      }
      await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [ME.id]).catch(() => {})
      await S.q('delete from pro_threads where user_id=$1', [ME.id]).catch(() => {})
      await S.q('delete from pro_profile where user_id=$1', [ME.id]).catch(() => {})
      await S.q('delete from pro_team_members where tenant_id=$1', [S.tenant]).catch(() => {})
      await S.q('delete from users where tenant_id=$1', [S.tenant]).catch(() => {})
      await S.q('delete from auth.users where email=$1', [ME.email]).catch(() => {})
      await S.stop()
      await new Promise((ok) => { site.closeAllConnections?.(); site.close(ok) })
      await host.stop()
    },
  }
}

// counts the frames the animated sky draws (its canvas is data-test="sky"); before the page's own scripts
export const countSkyDraws = () => {
  if (window.top !== window) return
  window.__skyDraws = 0
  const orig = WebGLRenderingContext.prototype.drawArrays
  WebGLRenderingContext.prototype.drawArrays = function (...a) {
    if (this.canvas?.dataset?.test === 'sky') window.__skyDraws++
    return orig.apply(this, a)
  }
}

// the project room, its document opened beside the chat (the card's 「눌러서 바로 편집」), the editor drawn and joined to the chat
// (base: the web app's address when the page has no baseURL of its own — the desktop app's window)
export async function openDoc(page, room, base = '') {
  await page.goto(`${base}/projects/${room}`)
  const card = page.locator(`[data-test="file-card"][data-file="${DOC_NAME}"] button.file`).last()
  await card.waitFor({ timeout: 60_000 })
  await card.click()
  await page.locator('.oef .bar').waitFor({ timeout: 60_000 })
  await page.locator('[data-testid="oef-opening"]').waitFor({ state: 'detached', timeout: 120_000 })
  await page.locator('[data-testid="oef-live"]').waitFor({ timeout: 60_000 })
  // the pages laid out (the status bar says 1/N)
  await page.waitForFunction(() => /\b1\s*\/\s*\d+/.test(document.querySelector('.oef iframe')?.contentDocument?.querySelector('.status-bar')?.textContent || ''), null, { timeout: 60_000 })
}

// Starts the page's record of every frame (requestAnimationFrame): which panel · editor frame · editor page it is, whether the panel is
// shown, the page number in the editor's status bar, where its pages have scrolled to. Every 20th frame also: the elements with a
// backdrop-filter around the scrolling document — one that holds it (the panel itself was one) or lies over part of it (what is painted
// above it there: document.elementsFromPoint). Glass under the panel (a phone's chat page beneath the full-screen sheet) is not counted:
// the panel covers it, and the scroll changes nothing behind it.
export const startRecord = (page) => page.evaluate(() => {
  const ids = new WeakMap()
  let n = 0
  const id = (o) => { if (!o) return 0; if (!ids.has(o)) ids.set(o, ++n); return ids.get(o) }
  const rec = (window.__ds = { frames: [], glass: [], on: true, phase: 0, draws0: window.__skyDraws ?? null })
  let sc = null
  const scroller = (d) => {
    let best = null
    for (const el of d.querySelectorAll('*')) {
      if (el.scrollHeight > el.clientHeight + 200 && /(auto|scroll)/.test(getComputedStyle(el).overflowY) && (!best || el.scrollHeight > best.scrollHeight)) best = el
    }
    return best
  }
  const glassAround = (fr) => {
    const b = fr.getBoundingClientRect()
    const out = []
    for (const el of document.querySelectorAll('body *')) {
      const cs = getComputedStyle(el)
      const f = cs.backdropFilter || cs.webkitBackdropFilter
      if (!f || f === 'none' || cs.display === 'none' || cs.visibility === 'hidden') continue
      const r = el.getBoundingClientRect()
      if (!(r.width && r.height && r.left < b.right && r.right > b.left && r.top < b.bottom && r.bottom > b.top)) continue
      let around = el.contains(fr)
      if (!around) {
        // a few points of the overlap: is it above the document there?
        const x0 = Math.max(r.left, b.left), x1 = Math.min(r.right, b.right), y0 = Math.max(r.top, b.top), y1 = Math.min(r.bottom, b.bottom)
        for (const [fx, fy] of [[0.5, 0.5], [0.15, 0.15], [0.85, 0.15], [0.15, 0.85], [0.85, 0.85]]) {
          const stack = document.elementsFromPoint(x0 + (x1 - x0) * fx, y0 + (y1 - y0) * fy)
          const i = stack.findIndex((e) => el === e || el.contains(e))
          const j = stack.indexOf(fr)
          if (i >= 0 && (j < 0 || i < j)) { around = true; break }
        }
      }
      if (around) out.push({ el: `${el.tagName.toLowerCase()}.${[...el.classList].join('.')}`, w: Math.round(r.width), h: Math.round(r.height), f })
    }
    return out
  }
  function tick(t) {
    if (!rec.on) return
    const sheet = document.querySelector('.office-sheet')
    const panel = sheet?.querySelector('.sheet')
    const fr = document.querySelector('.oef iframe')
    const d = fr?.contentDocument
    if (d && (!sc || !sc.isConnected)) sc = scroller(d)
    const cs = panel ? getComputedStyle(panel) : null
    const shown = !!cs && cs.display !== 'none' && cs.visibility !== 'hidden' && Number(cs.opacity) > 0.99 && !!panel.getBoundingClientRect().width
    const pg = /(\d+)\s*\/\s*(\d+)/.exec(d?.querySelector('.status-bar')?.textContent || '')
    rec.frames.push([Math.round(t), id(sheet), id(fr), id(fr?.contentWindow), shown ? 1 : 0, pg ? +pg[1] : 0, pg ? +pg[2] : 0, sc ? Math.round(sc.scrollTop) : -1, rec.phase])
    if (fr && rec.frames.length % 20 === 1) rec.glass.push(glassAround(fr))
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
})

export const stopRecord = (page) => page.evaluate(() => { const r = window.__ds; r.on = false; return { ...r, draws1: window.__skyDraws ?? null } })

// a person scrolling the document with the wheel: down through every page, then back up (steps · deltas of a mouse wheel's notches)
export async function scrollThrough(page, { down = 260, up = 130, dy = 48, gap = 16 } = {}) {
  const fr = await page.locator('.oef iframe').boundingBox()
  await page.mouse.move(fr.x + fr.width / 2, fr.y + fr.height / 2)
  await page.evaluate(() => { if (window.__ds) window.__ds.phase = 1 })
  for (let i = 0; i < down; i++) { await page.mouse.wheel(0, dy); await page.waitForTimeout(gap) }
  await page.waitForTimeout(300)
  await page.evaluate(() => { if (window.__ds) window.__ds.phase = 2 })
  for (let i = 0; i < up; i++) { await page.mouse.wheel(0, -dy * 2); await page.waitForTimeout(gap) }
  await page.waitForTimeout(500)
}

// what the record says: frames, the panel and its editor kept (no new element, no reload), frames it was not shown, page steps bigger than
// one, the pages seen in order, the glass met around the document (largest box), and the sky's frames drawn meanwhile
export function summary(rec) {
  const f = rec.frames.filter((x) => x[2])
  const uniq = (i) => [...new Set(f.map((x) => x[i]))]
  let jumps = 0
  let backwards = 0
  let last = 0
  for (let i = 1; i < f.length; i++) {
    const a = f[i - 1][5], b = f[i][5]
    if (!a || !b) continue
    if (Math.abs(b - a) > 1) jumps++
    // scrolling down (phase 1) a page never comes back; scrolling up (phase 2) it never goes on
    if ((f[i][8] === 1 && b < a) || (f[i][8] === 2 && b > a)) backwards++
    last = Math.max(last, b)
  }
  const glass = rec.glass.flat()
  const big = glass.sort((a, b) => b.w * b.h - a.w * a.h)[0] || null
  return {
    frames: f.length, ms: f.length ? f.at(-1)[0] - f[0][0] : 0, fps: f.length > 1 ? Math.round(((f.length - 1) * 1000) / (f.at(-1)[0] - f[0][0])) : 0, sheets: uniq(1).length, editors: uniq(2).length, editorPages: uniq(3).length, hiddenFrames: f.filter((x) => !x[4]).length,
    pageJumps: jumps, pageBackwards: backwards, lastPage: last, pages: f[0]?.[6] || 0, glassAround: new Set(glass.map((g) => g.el)).size, glassEls: [...new Set(glass.map((g) => `${g.el} ${g.f}`))], biggestGlass: big,
    skyDraws: rec.draws0 == null || rec.draws1 == null ? null : rec.draws1 - rec.draws0,
  }
}
