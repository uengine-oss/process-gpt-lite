// The run's terminal inside the desktop app that runs it — spec openspec/specs/local-agents 「내 PC 앱 안의 내 실행 터미널은 서버를 거치지
// 않는다」 (change local-agent-run-view; the 2026-12-14 recording: 「터미널이 엄청 느리던데 … 로컬에 있는 거라서 이렇게 느릴 이유가 없는데, 서버를
// 갔다 오나? … 서버에 보내는 건 따로 보내는 거고, 이 로컬에서 보는 건 곧바로」).
// One person (윤가람) in the real desktop app (desktop/, Electron — its own runner, node-pty, the fake Claude Code of
// desktop/test/fixtures/fake-tui.js), signed in to a Lite whose /api goes through a delay of our own (a TCP proxy: what each way to the server
// costs — 0 ms, and 25 ms each way ≈ the 50 ms round trip measured to uengine.process-gpt.io). A chat message to Claude Code opens a run;
// its card's 「터미널」:
//   D-LAV-01 inside the app: the PTY's bytes come from the app itself (data-term-way=local) — keys typed show up without the server
//   D-LAV-02 key → screen: the time from a key in the terminal to its echo on the screen, measured in the page (keydown → .xterm-rows), in
//            the app (its own path) and in a browser of the same person (through the server) — at 0 ms and at 25 ms each way
//   D-LAV-03 Hangul in the app's terminal: the syllables close up (the glyph fills most of its two cells)
// LAV_BASELINE=1: the same measurement on a build from before this change (a worktree of origin/main with this file copied in) — the app's
// terminal then goes through the server, nothing asserts the local path. LAV_BENCH_OUT=<file>: the numbers as JSON (record.md).
//   cd e2e && npx playwright test --project=desktop tests/desktop/local-agent-run-view.spec.js
import { test, expect, _electron } from '@playwright/test'
import { createRequire } from 'node:module'
import fs from 'node:fs'
import net from 'node:net'
import path from 'node:path'
import { startStack, SHOTS, DESKTOP, waitFor, freePort } from '../../lib/localStack.js'

const require = createRequire(path.join(DESKTOP, 'package.json'))
let ELECTRON = ''
try { ELECTRON = require('electron') } catch { /* not installed */ }
const BASELINE = process.env.LAV_BASELINE === '1'
const KEYS = Number(process.env.LAV_KEYS || 30)

test.describe.configure({ mode: 'serial' })
test.skip(!ELECTRON || !fs.existsSync(ELECTRON), 'desktop/ 에 Electron 이 없음 (cd desktop && npm install)')

// ---------- a delay between Vite and the BFF: every chunk waits `delay` ms each way (in order) ----------
let delay = 0
const socks = new Set()
function delayProxy(target) {
  const srv = net.createServer((a) => {
    const b = net.connect(target)
    socks.add(a); socks.add(b)
    // (each chunk, and the end after it, keeps its place: one timer per chunk, all of the same length, in order)
    const later = (fn) => (delay ? setTimeout(fn, delay) : fn())
    const pipe = (from, to) => {
      from.on('data', (d) => later(() => { if (!to.destroyed) to.write(d) }))
      from.on('end', () => later(() => { if (!to.destroyed) to.end() }))
      from.on('close', () => { socks.delete(from); later(() => to.destroy()) })
      from.on('error', () => to.destroy())
    }
    pipe(a, b); pipe(b, a)
  })
  return srv
}

let S, TH, proxy, proxyPort, app, win, main, job, jobId
const results = { baseline: BASELINE, keys: KEYS, at: new Date().toISOString(), rows: [] }
const shot = (p, name) => p.screenshot({ path: path.join(SHOTS, `${name}.png`) })
const cliLog = () => (fs.existsSync(S.fakeEnv.FAKE_CLI_LOG) ? fs.readFileSync(S.fakeEnv.FAKE_CLI_LOG, 'utf8').trim().split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [])

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  // (the proxy needs the BFF's port before the stack starts: it is picked here and handed over as the stack's own)
  proxyPort = freePort(19440)
  const apiGuess = freePort(19441)
  proxy = delayProxy({ host: '127.0.0.1', port: apiGuess })
  await new Promise((r) => proxy.listen(proxyPort, '127.0.0.1', r))
  S = await startStack({ tenant: 'localagent-runview-d', apiFrom: apiGuess, webFrom: 19442, apiTarget: `http://127.0.0.1:${proxyPort}`,
    env: { PRO_DEEPAGENTS_URL: 'http://127.0.0.1:9', PRO_COMPLETION_URL: 'http://127.0.0.1:9', PRO_CONTEXT_ROUTER_URL: 'http://127.0.0.1:9' } })
  expect(S.apiPort, 'the BFF took the port the proxy points at').toBe(apiGuess)
  TH = await S.person('pro-rt-runview-d@uengine.org', '윤가람')
  await S.join(TH)
  await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [TH.id])
  await S.q(`delete from pro_local_devices where tenant_id=$1 and user_id=$2`, [S.tenant, TH.id])
  ;[main] = await S.api(TH.token, '/threads')
})
test.afterAll(async () => {
  if (process.env.LAV_BENCH_OUT) fs.writeFileSync(process.env.LAV_BENCH_OUT, JSON.stringify(results, null, 2))
  await app?.close().catch(() => {})
  for (const s of socks) s.destroy()
  proxy?.close()
  if (S) {
    await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [TH?.id]).catch(() => {})
    await S.q(`delete from pro_thread_folders where user_id=$1`, [TH?.id]).catch(() => {})
    await S.stop()
  }
})

async function launch() {
  const userData = path.join(S.root, 'app-th')
  const env = { ...process.env, PGL_DESKTOP_USER_DATA: userData, PGL_DESKTOP_EXTERNAL: 'log', PGL_RUNNER_PATH: S.bin, PGL_RUNNER_LOG: '1', PGL_RUNNER_DEVICE_NAME: '윤가람의 맥',
    ...S.fakeEnv, ...S.cliEnv,
    // (the run waits long after its turn: the measurement types into a CLI that is on)
    PGL_RUNNER_SETTLE_MS: '600000' }
  delete env.ELECTRON_RUN_AS_NODE
  app = await _electron.launch({ executablePath: ELECTRON, args: [DESKTOP], env, timeout: 60_000 })
  win = await app.firstWindow()
  win.errors = []
  win.on('pageerror', (e) => win.errors.push(String(e?.message || e)))
  await win.locator('[data-test=server-url]').fill(`127.0.0.1:${S.webPort}`)
  await win.click('[data-test=setup-connect]')
  await win.waitForURL(/\/login/)
  await win.fill('input[type=email]', TH.email)
  await win.getByRole('button', { name: '계속', exact: true }).click()
  await win.locator('.code input').first().waitFor()
  await win.locator('.code input').first().fill('000000')
  await win.waitForURL(/\/chat/)
  await waitFor(async () => (await win.evaluate(() => window.pglDesktop.localRunner.status()))?.connected, 30000, 'the app linked')
}

// keydown in the terminal → the echo on its screen, in the page: each key is a letter that the screen gets once more
async function measure(p, n = KEYS) {
  const term = p.locator(`[data-test=local-run][data-job="${jobId}"] [data-test=local-run-terminal]`).first()
  await term.locator('.xterm-rows').click()
  await p.evaluate((id) => {
    const root = document.querySelector(`[data-test=local-run][data-job="${id}"] [data-test=local-run-terminal]`)
    const rows = root.querySelector('.xterm-rows')
    const ta = root.querySelector('.xterm-helper-textarea')
    const count = () => (rows.textContent.match(/q/g) || []).length
    const st = { base: count(), sent: [], lat: [] }
    ta.addEventListener('keydown', (e) => { if (e.key === 'q') st.sent.push(performance.now()) }, true)
    new MutationObserver(() => {
      const c = count() - st.base
      while (st.lat.length < Math.min(c, st.sent.length)) st.lat.push(performance.now() - st.sent[st.lat.length])
    }).observe(rows, { childList: true, subtree: true, characterData: true })
    window.__lav = st
  }, jobId)
  for (let i = 0; i < n; i++) {
    await p.keyboard.press('q')
    await p.waitForFunction((k) => window.__lav.lat.length > k, i, { timeout: 5000 })
    await p.waitForTimeout(60)
  }
  const lat = await p.evaluate(() => window.__lav.lat)
  // (the letters go: the CLI's line is empty again)
  for (let i = 0; i < n; i++) await p.keyboard.press('Backspace')
  const s = [...lat].sort((a, b) => a - b)
  const at = (f) => s[Math.min(s.length - 1, Math.floor(f * s.length))]
  return { n: s.length, median: +at(0.5).toFixed(1), p90: +at(0.9).toFixed(1), max: +s[s.length - 1].toFixed(1), min: +s[0].toFixed(1) }
}

test('D-LAV-01 앱 안의 내 실행: 터미널의 바이트를 앱에서 곧바로 받고(data-term-way=local), 친 키가 화면에 나온다', async () => {
  test.setTimeout(180_000)
  await launch()
  // (the message as the composer sends it — its answer is a stream)
  await (await fetch(`http://127.0.0.1:${S.apiPort}/api/threads/${main.id}/messages`, { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TH.token}` },
    body: JSON.stringify({ text: '터미널이 얼마나 빨리 따라오는지 볼게요', agent: 'claude-code' }) })).text()
  job = await waitFor(async () => (await S.q(`select * from pro_local_jobs where tenant_id=$1 and kind='chat' and user_id=$2 order by created_at desc limit 1`, [S.tenant, TH.id]))[0], 20000, 'the chat run')
  jobId = job.id
  await waitFor(() => cliLog().some((x) => x.received), 30000, 'its CLI took the message')
  await waitFor(async () => (await S.q('select state from pro_local_jobs where id=$1', [jobId]))[0]?.state === 'running', 20000, 'running')
  await win.goto(`http://127.0.0.1:${S.webPort}/chat`)
  const c = win.locator(`[data-test=local-run][data-job="${jobId}"]`).first()
  await expect(c).toBeVisible({ timeout: 30000 })
  await c.locator('[data-test=local-run-view][data-view=term]').click()
  const term = c.locator('[data-test=local-run-terminal]')
  await expect(term.locator('.xterm-rows')).toContainText('요약:', { timeout: 20000 })
  if (!BASELINE) {
    await expect(term).toHaveAttribute('data-term-way', 'local')
    await expect(term).toHaveAttribute('data-owner', 'yes')
  }
  await c.scrollIntoViewIfNeeded()
  await shot(win, 'lav-d01-app-terminal-local')
  expect(win.errors).toEqual([])
})

for (const ms of [0, 25]) {
  test(`D-LAV-02 키 → 화면: 앱 안(자기 길)과 브라우저(서버를 거침) — 한쪽 ${ms} ms`, async ({ browser }) => {
    test.setTimeout(180_000)
    delay = ms
    // (connections made before keep their own pace: the change of delay is for every chunk from now on)
    const app1 = await measure(win)
    results.rows.push({ delayEachWay: ms, where: 'app', way: BASELINE ? 'relay' : await win.locator(`[data-test=local-run][data-job="${jobId}"] [data-test=local-run-terminal]`).first().getAttribute('data-term-way'), ...app1 })
    // the same person in a browser: the terminal through the server (the runner's link → the server → the page)
    const ctx = await browser.newContext({ baseURL: S.web, viewport: { width: 1280, height: 900 }, locale: 'ko-KR' })
    await ctx.addInitScript((s) => { if (window.top === window) localStorage.setItem('pgpt-pro-session', s) }, JSON.stringify(TH.session))
    const b = await ctx.newPage()
    await b.goto('/chat')
    const c = b.locator(`[data-test=local-run][data-job="${jobId}"]`).first()
    await expect(c).toBeVisible({ timeout: 30000 })
    await c.locator('[data-test=local-run-view][data-view=term]').click()
    await expect(c.locator('[data-test=local-run-terminal]')).toHaveAttribute('data-term-state', 'live', { timeout: 20000 })
    await expect(c.locator('[data-test=local-run-terminal] .xterm-rows')).toContainText('요약:', { timeout: 20000 })
    const br = await measure(b)
    results.rows.push({ delayEachWay: ms, where: 'browser', way: 'relay', ...br })
    await ctx.close()
    console.log(`[D-LAV-02] ${BASELINE ? 'before' : 'after'} · ${ms} ms each way · app ${JSON.stringify(app1)} · browser ${JSON.stringify(br)}`)
    if (!BASELINE) {
      // the app's own path does not wait for the server: well under one round trip to it at 25 ms each way
      if (ms) expect(app1.median).toBeLessThan(2 * ms)
    }
  })
}

test('D-LAV-03 앱의 터미널에서 한글: 글자 사이가 벌어지지 않는다(두 칸의 대부분을 채움)', async () => {
  delay = 0
  if (BASELINE) test.skip()
  const c = win.locator(`[data-test=local-run][data-job="${jobId}"]`).first()
  await c.locator('[data-test=local-run-terminal] .xterm-rows').click()
  await win.keyboard.insertText('견적서를 부가세 포함으로 고쳐 주세요')
  await expect(c.locator('[data-test=local-run-terminal] .xterm-rows')).toContainText('견적서를 부가세 포함으로 고쳐 주세요', { timeout: 10000 })
  const ratio = await win.evaluate(async (id) => {
    const root = document.querySelector(`[data-test=local-run][data-job="${id}"] [data-test=local-run-terminal] .xterm-rows`)
    const cs = getComputedStyle(root)
    await document.fonts.load(`${cs.fontSize} "PGL Term Hangul"`, '가')
    const cx = document.createElement('canvas').getContext('2d')
    cx.font = `${cs.fontSize} ${cs.fontFamily}`
    return cx.measureText('가').width / (2 * cx.measureText('M').width)
  }, jobId)
  expect(ratio).toBeGreaterThan(0.85)
  await shot(win, 'lav-d03-app-terminal-hangul')
  for (let i = 0; i < 20; i++) await win.keyboard.press('Backspace')
})

test('D-LAV-04 웹 로그인만 바뀌면 이전 실행의 앱 연결도 끝나고 재연결할 수 없다', async () => {
  if (BASELINE) test.skip()
  const other = await S.person('pro-rt-runview-second@uengine.org', '정하윤')
  await S.join(other)
  const gone = await win.evaluate(async ({ id, next }) => {
    const { localTerm, session } = window.pglDesktop
    let done
    const dropped = new Promise((resolve) => { done = resolve })
    const v = await localTerm.attach(id, (m) => { if (m.type === 'gone') done(true) })
    if (!v || !session.set(JSON.stringify(next))) return false
    if (await localTerm.attach(id, () => {})) return false
    return Promise.race([dropped, new Promise((resolve) => setTimeout(() => resolve(false), 2000))])
  }, { id: jobId, next: other.session })
  expect(gone).toBe(true)
  const term = win.locator(`[data-test=local-run][data-job="${jobId}"] [data-test=local-run-terminal]`).first()
  await expect(term).toHaveAttribute('data-owner', 'no')
  await expect(term).toHaveAttribute('data-term-state', 'failed')
  await expect(term.locator('.xterm-rows')).not.toContainText('요약:')
})
