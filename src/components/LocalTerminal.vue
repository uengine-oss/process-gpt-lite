<script setup>
// The terminal of a step run by the person's own CLI on their computer (server lib/localAgents/relay.js): xterm.js over agent-share's
// protocol, as WorkroomTerminal.vue — input · resize out; session · output · exit in; the screen so far replayed on attach, so every
// viewer (another person's browser, a phone, the owner's own window) sees the same screen.
//   the owner (whose CLI it is): types into it (the server passes only theirs on); keys a phone has not (Esc, Tab, ↑↓, Ctrl-C, Enter);
//     a second Ctrl+C / Ctrl+D right after the first is held back (it would quit the CLI and end the run — agent-share's guard); on a
//     phone, a tap on an item of Claude Code's 「/」 list picks it (agent-share).
//   everyone else: read only — no cursor, no keyboard; their input would be dropped by the server anyway.
// On a touch screen the terminal scrolls with inertia (agent-share's touch handling). The screen keeps the CLI's own width: on a narrow
// screen the letters get smaller and the box scrolls sideways inside itself (never the page).
// Its look is Lite's (src/localTermTheme.js): the colours of the light or dark theme, switched live with <html data-theme>, a monospace
// face with a Korean fallback, a card frame. The connection is the run card's (src/localRelay.js — shared with the 「대화」 view).
// full (the run card's 「전체 화면」): the box takes the window's height. The owner's CLI takes the size of that box (a resize — the relay
// passes only the owner's; the CLI redraws to it, every viewer gets the new size) at about 12 px letters, so a phone reads it without
// scrolling sideways; closing gives the CLI back its size from before. Everyone else: the letters grow to fill the box (up to 18 px).
// Its own computer (change local-agent-run-view — 2026-12-14 사용자 「터미널이 엄청 느리던데 … 로컬에서 보는 건 곧바로」): inside the desktop app
// whose runner runs this very CLI (window.pglDesktop.localTerm — desktop/src/localTerm.js), the owner's screen and keys go straight
// between this page and that PTY through the app (attach: the screen so far, then every chunk as the PTY writes it; input: into the PTY)
// — never through the server and back. The server still gets the same bytes from the runner for every other viewer (its own stream, as
// before); the session, its size, the 「대화」 and what the CLI waits for still come from the relay. When the CLI ends the view takes the
// server's kept screen (the last turn's — relay.js term-keep). Another computer's run, a browser, an older app: the relay as before.
import { ref, computed, watch, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { Terminal } from '@xterm/xterm'
import '@xterm/xterm/css/xterm.css'
import { TERM_FONT, MIN_CONTRAST, themeFor, themeMode, watchTheme } from '../localTermTheme.js'
import { TERM_KEYS } from '../localRelay.js'

// jobId · mine: the run, and whether it is this person's own (the card's worker) — only then is the app asked for its PTY
const props = defineProps({ relay: { type: Object, required: true }, agent: String, full: Boolean, jobId: String, mine: Boolean })
const el = ref(null)
const box = ref(null)
const local = ref(null)   // {token} while this view shows the PTY straight from the app (below)
// (the owner: the relay says so — or this view shows their own CLI from their own computer, even while the server is away)
const owner = computed(() => !!props.relay.st.owner || !!local.value)
const state = computed(() => props.relay.st.state) // connecting · live · detached · ended · failed
const why = computed(() => props.relay.st.why)
const mode = ref(themeMode())
const notice = ref('')
let term, ro, stopTheme, size = { cols: 80, rows: 28 }
const offs = []

const send = (m) => props.relay.send(m)
// ---------- the owner's own computer: the PTY through the app (window.pglDesktop.localTerm), else the relay ----------
const bridge = () => (typeof window !== 'undefined' ? window.pglDesktop?.localTerm || null : null)
const way = computed(() => (local.value ? 'local' : 'relay'))
let localOff = false      // the CLI ended (or the app let go): the relay's kept screen from now on
let attaching = null
async function attachLocal() {
  const b = bridge()
  if (!b || !props.mine || !props.jobId || local.value || localOff || attaching) return false
  attaching = (async () => {
    let r = null
    try { r = await b.attach(props.jobId, onLocal) } catch { r = null }
    if (!r?.token) return false
    if (!term || r.exited) { try { b.detach(r.token) } catch { /* gone */ } return false }
    local.value = { token: r.token }
    if (r.cols) fitTo(r.cols, r.rows)
    term.reset()
    if (r.replay) term.write(r.replay)
    return true
  })().finally(() => { attaching = null })
  return attaching
}
function onLocal(m) {
  if (!local.value || m?.token !== local.value.token) return
  if (m.type === 'data' && typeof m.data === 'string') term?.write(m.data)
  else if (m.type === 'exit' || m.type === 'gone') dropLocal()
}
// back to the relay (the CLI ended, or the app let go of it): its stream from the start — the kept screen of the last turn once the server
// has the CLI's end (relay.js term-exit sends it again)
function dropLocal() {
  const l = local.value
  if (!l) return
  local.value = null
  localOff = true
  try { bridge()?.detach(l.token) } catch { /* gone */ }
  props.relay.subscribe(['term'], { replay: true })
}
// what the owner types: into the PTY here, or through the relay (the server passes only theirs on)
function typeIn(data) {
  if (local.value) { try { bridge()?.input(local.value.token, data) } catch { /* the app went */ } return true }
  return send({ type: 'input', data })
}
// the theme's colours; the cursor only for the owner (nobody else types here)
function paint() {
  const t = themeFor(mode.value)
  term.options.theme = { ...t, ...(owner.value ? {} : { cursor: 'rgba(0,0,0,0)', cursorAccent: 'rgba(0,0,0,0)' }) }
  term.options.disableStdin = !owner.value
  term.options.cursorInactiveStyle = owner.value ? 'outline' : 'none'
}

// the CLI's own size; the letters as large as the box allows (between 8 and 12.5 px — full screen: its height too, up to 18 px)
// (a cell is about 0.61 of the font size wide and lineHeight 1.12 × 1.17 high)
function fitTo(cols, rows) {
  size = { cols: cols || size.cols, rows: rows || size.rows }
  const w = box.value?.clientWidth || 600
  const byW = (w - 12) / (size.cols * 0.61)
  const byH = props.full ? ((box.value?.clientHeight || 0) - 16) / (size.rows * 1.12 * 1.17) : Infinity
  // (full screen for someone who does not own the CLI: its size stays, so its letters may go down to 6 px — every row in the box)
  const lo = props.full && !owner.value ? 6 : 8
  const fs = Math.max(lo, Math.min(props.full ? 18 : 12.5, Math.floor(Math.min(byW, byH) * 2) / 2))
  if (term.options.fontSize !== fs) term.options.fontSize = fs
  if (term.cols !== size.cols || term.rows !== size.rows) term.resize(size.cols, size.rows)
}

// ---------- 전체 화면: the owner's CLI takes this box's size (and gets its own back after) ----------
const FULL_FONT = 12
let before = null, owed = null, rt = 0
const within = (n, lo, hi) => Math.max(lo, Math.min(hi, n))
function wantSize() {
  const b = box.value
  const w = (b?.clientWidth || 0) - 18, h = (b?.clientHeight || 0) - 16
  if (w < 120 || h < 80) return null
  return { cols: within(Math.floor(w / (FULL_FONT * 0.61)), 40, 240), rows: within(Math.floor(h / (FULL_FONT * 1.12 * 1.17)), 12, 100) }
}
function fitCli() {
  clearTimeout(rt)
  rt = setTimeout(() => {
    if (!props.full || !owner.value || state.value !== 'live') return
    const s = wantSize()
    if (!s || (s.cols === size.cols && s.rows === size.rows)) return
    if (!before) before = { ...size }
    send({ type: 'resize', cols: s.cols, rows: s.rows })
  }, 180)
}
function giveBack() {
  clearTimeout(rt)
  if (before && owner.value) {
    // (not connected now — a phone back from the background: sent when the connection is back; the server also gives it back when the
    // connection that resized goes)
    if (state.value === 'live') send({ type: 'resize', cols: before.cols, rows: before.rows }); else owed = before
  }
  before = null
}

// ---------- the owner's keys ----------
// (its bar: these keys, in this order — their bytes are the shared ones)
const KEYS = Object.fromEntries(['esc', 'tab', '↑', '↓', 'ctrl-c', 'enter'].map((k) => [k, TERM_KEYS[k]]))
const EXIT_GUARD_MS = 3000
let exitKey = { data: '', at: -Infinity }
function guardExitKey(data) {
  if (data !== '\x03' && data !== '\x04') return false
  const now = performance.now(), twice = exitKey.data === data && now - exitKey.at < EXIT_GUARD_MS
  exitKey = { data, at: now }
  if (twice) { notice.value = `${data === '\x03' ? 'Ctrl+C' : 'Ctrl+D'}를 잇달아 누르면 CLI가 꺼져 실행이 끝나서 두 번째는 막았어요. 멈추려면 Esc 를 누르세요.`; setTimeout(() => { notice.value = '' }, 5000) }
  return twice
}
function key(k) { if (!owner.value) return; if (!guardExitKey(KEYS[k])) typeIn(KEYS[k]); term.focus() }

// ---------- touch: inertia scroll, and a tap on Claude Code's 「/」 list (agent-share static/index.html) ----------
function touch(host) {
  const ours = () => term.modes.mouseTrackingMode === 'none' && term.buffer.active.type === 'normal'
  const cellH = () => { const s = term.element?.querySelector('.xterm-screen'); return s ? s.getBoundingClientRect().height / term.rows : 16 }
  let t = null, fling = 0, acc = 0
  const stop = () => { cancelAnimationFrame(fling); fling = 0 }
  const scrollPx = (px) => { acc += px / cellH(); const n = Math.trunc(acc); if (n) { term.scrollLines(n); acc -= n } }
  host.addEventListener('touchstart', (e) => {
    stop(); t = null
    if (e.touches.length !== 1 || !ours()) return
    const p = e.touches[0], now = performance.now()
    t = { x0: p.clientX, y0: p.clientY, y: p.clientY, t0: now, moved: false, samples: [[now, p.clientY]] }
    acc = 0
  }, { capture: true, passive: true })
  host.addEventListener('touchmove', (e) => {
    if (!t || e.touches.length !== 1) return
    const p = e.touches[0], now = performance.now()
    // (sideways: the box scrolls itself — a terminal wider than a phone)
    if (!t.moved && Math.abs(p.clientX - t.x0) > Math.abs(p.clientY - t.y0)) { t = null; return }
    e.preventDefault(); e.stopPropagation()
    if (!t.moved && Math.hypot(p.clientX - t.x0, p.clientY - t.y0) < 8) return
    t.moved = true
    scrollPx(t.y - p.clientY); t.y = p.clientY
    t.samples.push([now, p.clientY])
    while (t.samples.length > 2 && now - t.samples[0][0] > 100) t.samples.shift()
  }, { capture: true, passive: false })
  host.addEventListener('touchend', () => {
    const x = t; t = null
    if (!x) return
    if (!x.moved) { if (performance.now() - x.t0 < 400) pickFromSlashMenu(x.y0); return }
    const [t1, y1] = x.samples[0], [t2, y2] = x.samples[x.samples.length - 1]
    let v = t2 > t1 ? (y1 - y2) / (t2 - t1) : 0
    if (Math.abs(v) < 0.3) return
    let last = performance.now()
    const step = (now) => {
      const dt = Math.min(now - last, 50); last = now
      scrollPx(v * dt)
      v *= Math.pow(0.95, dt / 16)
      const b = term.buffer.active, edge = (v < 0 && b.viewportY <= 0) || (v > 0 && b.viewportY >= b.baseY)
      fling = Math.abs(v) > 0.03 && !edge ? requestAnimationFrame(step) : 0
    }
    fling = requestAnimationFrame(step)
  }, { capture: true, passive: true })
  host.addEventListener('touchcancel', () => { t = null }, { capture: true, passive: true })
}
const ITEM = /^\s*(?:❯\s*)?[/…]\S/, RULE = /^\s*─{3}/
function pickFromSlashMenu(clientY) {
  if (!owner.value || props.agent !== 'claude-code') return
  const screen = term.element?.querySelector('.xterm-screen')
  if (!screen) return
  const r = screen.getBoundingClientRect(), b = term.buffer.active
  const row = b.viewportY + Math.floor((clientY - r.top) / (r.height / term.rows))
  const text = (y) => b.getLine(y)?.translateToString(true) ?? ''
  if (!text(row).trim() || RULE.test(text(row))) return
  let top = row, end = row
  while (top > 0 && text(top - 1).trim() && !RULE.test(text(top - 1))) top--
  while (end + 1 < b.length && text(end + 1).trim() && !RULE.test(text(end + 1))) end++
  const items = []
  for (let y = top; y <= end; y++) if (ITEM.test(text(y))) items.push(y)
  const selected = items.findIndex((y) => /^\s*❯/.test(text(y)))
  const target = items.findLastIndex((y) => y <= row)
  if (items.length < 2 || selected < 0 || target < 0 || items[0] <= b.baseY + b.cursorY) return
  const diff = target - selected
  const keys = [...Array(Math.abs(diff)).fill(diff > 0 ? KEYS['↓'] : KEYS['↑']), KEYS.tab]
  keys.forEach((k, i) => setTimeout(() => typeIn(k), i * 40))
}

defineExpose({ way: () => way.value, text: () => { const b = term.buffer.active; const out = []; for (let y = 0; y < b.length; y++) out.push(b.getLine(y)?.translateToString(true) ?? ''); return out.join('\n') } })

onMounted(() => {
  term = new Terminal({ fontFamily: TERM_FONT, fontSize: 11, lineHeight: 1.12, cols: 80, rows: 28, scrollback: 4000, cursorBlink: false, disableStdin: true,
    theme: themeFor(mode.value), minimumContrastRatio: MIN_CONTRAST, allowProposedApi: false })
  term.open(el.value)
  paint()
  term.onData((d) => { if (owner.value && !guardExitKey(d)) typeIn(d) })
  touch(el.value)
  ro = new ResizeObserver(() => { fitTo(); if (props.full) fitCli() })
  ro.observe(box.value)
  stopTheme = watchTheme((m) => { mode.value = m; paint() })
  const r = props.relay
  // (the terminal opened — maybe after this view did: the owner's own computer is asked for it then)
  offs.push(r.on('signed-out', () => term?.reset()))
  offs.push(r.on('session', (m) => { fitTo(m.cols, m.rows); paint(); if (m.live !== false && !local.value) attachLocal() }))
  // (the screen from the app: what the relay sends of it is not written twice)
  offs.push(r.on('output', (m) => { if (local.value) return; if (m.replay) term.reset(); term.write(m.data) }))
  offs.push(r.on('size', (m) => fitTo(m.cols, m.rows)))
  // (the CLI ended: the relay's kept screen — the last turn's, not the one the CLI leaves when it closes)
  offs.push(r.on('exit', () => { if (local.value) dropLocal() }))
  if (r.st.cols) fitTo(r.st.cols, r.st.rows)
  // (the screen so far, from the start — this view may come after the card's connection did; the owner's own computer first)
  attachLocal().then((ok) => { if (!ok) r.subscribe(['term'], { replay: true }) })
})
// (the cursor and the keyboard follow who may type — the app's own PTY makes this view its owner's)
watch(local, () => { if (term) paint() })
watch(() => props.full, (on) => nextTick(() => {
  if (!term) return
  if (on) fitCli(); else giveBack()
  fitTo(); term.scrollToBottom()
}))
// (the size the CLI had before this view went full: back when it closes, or when the view goes while still full)
watch(state, (v) => {
  if (v !== 'live') return
  if (props.full) { owed = null; fitCli() } else if (owed && owner.value) { send({ type: 'resize', cols: owed.cols, rows: owed.rows }); owed = null }
})
onBeforeUnmount(() => { giveBack(); for (const off of offs) off(); if (local.value) { try { bridge()?.detach(local.value.token) } catch { /* gone */ } local.value = null } ro?.disconnect(); stopTheme?.(); term?.dispose(); term = null })
</script>

<template>
  <div class="lt" :class="[state, mode, { full }]" data-test="local-run-terminal" :data-term-state="state" :data-owner="owner ? 'yes' : 'no'" :data-theme-mode="mode" :data-term-way="way">
    <div ref="box" class="box"><div ref="el" class="xt" /></div>
    <div v-if="owner && (state === 'live' || local)" class="keys" data-test="local-run-keys">
      <button v-for="(v, k) in KEYS" :key="k" type="button" class="k press" @click="key(k)">{{ k }}</button>
    </div>
    <small v-if="(state !== 'live' && !local) || notice" class="note" data-test="local-run-term-note">{{ notice || { connecting: '터미널에 연결하는 중…', detached: '데스크톱 연결이 끊겼어요 — 다시 이어지면 계속 보여요', ended: '끝난 화면이에요 — 마지막 턴이 끝났을 때의 화면', failed: why || '터미널을 열지 못했어요' }[state] }}</small>
  </div>
</template>

<style scoped>
.lt { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
/* a Lite card around the terminal: the theme's terminal colour, the hairline, the card radius */
.box { overflow-x: auto; overflow-y: hidden; border-radius: 14px; background: #1d1d1f; border: 1px solid var(--hairline); padding: 8px 6px 6px 10px; min-width: 0;
  -webkit-overflow-scrolling: touch; box-shadow: inset 0 1px 0 rgba(255 255 255 / .04); }
.light .box { background: #fbfbfd; box-shadow: inset 0 1px 0 rgba(0 0 0 / .02); }
.xt { width: max-content; }
/* 전체 화면: the box takes the height left over (the letters grow to it — fitTo), the screen in its middle */
.full .box { flex: 1 1 auto; min-height: 0; display: flex; overflow-y: auto; }
.full .xt { margin: auto; }
.keys { display: none; gap: 6px; overflow-x: auto; }
.k { flex: none; height: 28px; padding: 0 10px; border-radius: 8px; background: var(--button-bg); color: var(--text-primary); font: 12px/28px "SF Mono", Menlo, monospace; }
.note { color: var(--text-secondary); font-size: 11.5px; }
.connecting .note::before { content: ''; display: inline-block; width: 8px; height: 8px; margin-right: 6px; border-radius: 50%; border: 1.5px solid currentColor; border-right-color: transparent; animation: spin .8s linear infinite; vertical-align: -1px; }
@media (max-width: 760px), (pointer: coarse) { .keys { display: flex; } }
</style>

<style>
/* The Mac's Hangul in the terminal, drawn so a syllable fills its two cells (src/localTermTheme.js TERM_HANGUL · TERM_HANGUL_SCALE — 125 %:
   the system face's 「가」 is 0.865 of the font size, two Menlo cells 1.204). Only the Hangul ranges: the Latin letters and the cell grid keep
   Menlo's. */
@font-face { font-family: "PGL Term Hangul"; src: local("Apple SD Gothic Neo"), local("AppleSDGothicNeo-Regular"); font-weight: 400;
  unicode-range: U+1100-11FF, U+3130-318F, U+A960-A97F, U+AC00-D7AF, U+D7B0-D7FF; size-adjust: 125%; }
@font-face { font-family: "PGL Term Hangul"; src: local("Apple SD Gothic Neo Bold"), local("AppleSDGothicNeo-Bold"); font-weight: 700;
  unicode-range: U+1100-11FF, U+3130-318F, U+A960-A97F, U+AC00-D7AF, U+D7B0-D7FF; size-adjust: 125%; }
</style>
