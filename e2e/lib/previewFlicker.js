// The live browser preview's flicker measurement (change browser-late-menu-flicker — e2e/tests/feature/browser-preview-flicker.spec.js).
// A stack of its own (lib/localStack.js), one made-up person with a running browser task card in the chat, and frames pushed the way the
// server's live view pushes them (the app store's `frames[taskId]`, three a second — what the `browser.frame` event does). measure() records,
// while the preview is shown (small card · the dock's round view and its card · the enlarged view):
//   - every screen frame the page paints (CDP screencast) and whether the preview's place on it is blank (not the page being shown)
//   - every animation frame: whether the preview's picture is there and decoded
//   - the glass (backdrop-filter) layers that lie over the preview, and how many frames the sky drew meanwhile
import crypto from 'node:crypto'
import { startStack } from './localStack.js'
import { PNG } from './seed.js'

export const TASK_TITLE = 'Gemini Deep Research 실행 및 Docs 내보내기'
const NOWHERE = 'http://127.0.0.1:9'

export async function startPreview({ tenant, email, apiFrom = 8981, webFrom = 5581 } = {}) {
  const run = crypto.randomBytes(3).toString('hex')
  const S = await startStack({ tenant: tenant || `preview-${run}`, apiFrom, webFrom,
    env: { PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_MEMENTO_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_JUDGE_URL: '',
      PRO_ONTOLOGY_BOLT_URL: '', PRO_EMBED_URL: '', PRO_TERMINAL_KEY: '' } })
  try {
    const ME = await S.person(email || `pro-rt-pv-${run}@uengine.org`, '윤가람')
    await S.join(ME)
    const [room] = await S.q(`insert into pro_threads(user_id, kind, title) values ($1, 'chat', '채팅') returning id`, [ME.id])
    const shot = PNG(320, 200, [11, 18, 48]).toString('base64')
    await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1, 'user', 'text', $2, now() - interval '5 seconds')`, [room.id, { text: '제미나이 딥 리서치 돌려서 독스로 내보내 줘' }])
    const [task] = await S.q(`insert into pro_messages(thread_id, role, kind, content, created_at) values ($1, 'agent', 'task', $2, now() - interval '3 seconds') returning id`,
      [room.id, { title: TASK_TITLE, goal: 'g', steps: [{ text: '도구 열기', done: true }, { text: 'Deep Research 고르기', done: false }], state: 'running', shot, where: { kind: 'local', device: '테스트 맥', deviceId: 'dev-1' } }])
    return {
      S, ME, room: room.id, taskId: task.id,
      async stop() {
        await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [ME.id]).catch(() => {})
        await S.q('delete from pro_threads where user_id=$1', [ME.id]).catch(() => {})
        await S.q('delete from pro_profile where user_id=$1', [ME.id]).catch(() => {})
        await S.q('delete from pro_team_members where tenant_id=$1', [S.tenant]).catch(() => {})
        await S.q('delete from users where tenant_id=$1', [S.tenant]).catch(() => {})
        await S.q('delete from auth.users where email=$1', [ME.email]).catch(() => {})
        await S.stop()
      },
    }
  } catch (e) { await S.stop().catch(() => {}); throw e }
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

// In the page: frames shaped like the live view's (a dark page, 1280×800 JPEG, a few hundred KB), pushed into the app's store as the
// `browser.frame` event does. → { stop() → pushed }
export const startFrames = ({ taskId, fps = 3 }) => {
  const app = document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app')
  const mk = (n) => {
    const c = document.createElement('canvas')
    c.width = 1280; c.height = 800
    const g = c.getContext('2d')
    const grad = g.createLinearGradient(0, 0, 1280, 800)
    grad.addColorStop(0, '#0b1230'); grad.addColorStop(1, `hsl(${(n * 29) % 360} 60% 22%)`)
    g.fillStyle = grad; g.fillRect(0, 0, 1280, 800)
    for (let i = 0; i < 160; i++) { g.fillStyle = `hsl(${(i * 47 + n * 13) % 360} 50% ${30 + (i % 4) * 8}%)`; g.fillRect((i * 83 + n * 31) % 1200, (i * 59) % 760, 60 + (i % 5) * 20, 14 + (i % 3) * 10) }
    g.fillStyle = '#e8eefc'; g.font = '64px sans-serif'; g.fillText(`Gemini · 도구 · 더보기 · ${n}`, 60, 400)
    return c.toDataURL('image/jpeg', 0.8).split(',')[1]
  }
  const pool = Array.from({ length: 10 }, (_, i) => mk(i))
  let n = 0
  const timer = setInterval(() => { app.frames[taskId] = { taskId, data: pool[n++ % pool.length], url: 'https://gemini.google.com/app' } }, Math.round(1000 / fps))
  window.__framesPushed = () => n
  return { size: pool[0].length }
}
export const stopFrames = () => { /* the interval dies with the page */ }

// In the page, until stop(): per animation frame, whether the picture of the live screen inside `root` is there and decoded; how often its
// <img> element was replaced or its source changed. root: a selector of the card that shows it.
export const startProbe = ({ root }) => {
  const st = { raf: 0, noImg: 0, undecoded: 0, replaced: 0, srcChanges: 0, hidden: 0 }
  let last = null, lastSrc = ''
  let on = true
  const tick = () => {
    if (!on) return
    st.raf++
    const img = document.querySelector(`${root} .screen img`)
    if (!img) st.noImg++
    else {
      if (!img.complete || !img.naturalWidth) st.undecoded++
      const r = img.getBoundingClientRect(), cs = getComputedStyle(img)
      if (r.width < 4 || r.height < 4 || cs.visibility === 'hidden' || Number(cs.opacity) < 0.05) st.hidden++
      if (last && last !== img) st.replaced++
      if (lastSrc && lastSrc !== img.src) st.srcChanges++
      last = img; lastSrc = img.src
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
  window.__probe = { st, stop: () => { on = false; return st } }
}

// the glass layers that sample the live picture: elements with a backdrop-filter that are shown and either hold the picture or lie above it
// (at the middle and the four corners of its place — the layers under it blur what is under them, not the picture)
export const glassOver = (sel) => {
  const target = document.querySelector(sel)
  if (!target) return null
  const img = target.querySelector('img') || target
  const a = target.getBoundingClientRect()
  const pts = [[0.5, 0.5], [0.08, 0.08], [0.92, 0.08], [0.08, 0.92], [0.92, 0.92]].map(([x, y]) => [a.left + a.width * x, a.top + a.height * y])
  const found = new Map()
  for (const [x, y] of pts) {
    const stack = document.elementsFromPoint(x, y)
    const at = stack.indexOf(img)
    for (const [i, e] of stack.entries()) {
      if (!(i < at || e.contains(img))) continue
      const cs = getComputedStyle(e)
      const f = cs.backdropFilter || cs.webkitBackdropFilter
      if (!f || f === 'none') continue
      if (Number(cs.opacity) < 0.02 || cs.visibility === 'hidden') continue
      const r = e.getBoundingClientRect()
      found.set(e, { el: `${e.tagName.toLowerCase()}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).join('.') : ''}`, filter: f, w: Math.round(r.width), h: Math.round(r.height) })
    }
  }
  return { rect: { x: Math.round(a.left), y: Math.round(a.top), w: Math.round(a.width), h: Math.round(a.height) }, layers: [...found.values()] }
}

// Screen frames (CDP screencast) of the page while fn() runs → a list of JPEG frames in base64
export async function screencast(page, fn) {
  const cdp = await page.context().newCDPSession(page)
  const frames = []
  cdp.on('Page.screencastFrame', (f) => { frames.push(f.data); cdp.send('Page.screencastFrameAck', { sessionId: f.sessionId }).catch(() => {}) })
  await cdp.send('Page.startScreencast', { format: 'jpeg', quality: 70, everyNthFrame: 1 })
  try { await fn() } finally { await cdp.send('Page.stopScreencast').catch(() => {}); await cdp.detach().catch(() => {}) }
  return frames
}

// Counts the screen frames whose place of the preview is blank: the live screen shown there is dark (pushed frames are a dark page), a
// blank frame shows white or the pale placeholder there. Frames are read in a page of their own. rect: in CSS pixels of the screencast's view
export async function blankFrames(browser, frames, rect, { scale = 1 } = {}) {
  const ctx = await browser.newContext()
  const p = await ctx.newPage()
  try {
    return await p.evaluate(async ({ frames, rect, scale }) => {
      let blank = 0, dark = 0
      const lum = []
      for (const b64 of frames) {
        const img = new Image()
        img.src = `data:image/jpeg;base64,${b64}`
        await img.decode()
        const c = document.createElement('canvas')
        const k = scale
        c.width = Math.max(1, Math.round(rect.w * k / 4)); c.height = Math.max(1, Math.round(rect.h * k / 4))
        const g = c.getContext('2d', { willReadFrequently: true })
        // the card's picture without the pill row at its foot and the label on top: its middle
        const sx = (rect.x + rect.w * 0.15) * k, sy = (rect.y + rect.h * 0.2) * k, sw = rect.w * 0.7 * k, sh = rect.h * 0.5 * k
        g.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height)
        const d = g.getImageData(0, 0, c.width, c.height).data
        let s = 0
        for (let i = 0; i < d.length; i += 4) s += 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2]
        const m = s / (d.length / 4)
        lum.push(Math.round(m))
        if (m > 170) blank++
        else dark++
      }
      return { frames: frames.length, blank, dark, minLum: Math.min(...lum), maxLum: Math.max(...lum) }
    }, { frames, rect, scale })
  } finally { await ctx.close() }
}
