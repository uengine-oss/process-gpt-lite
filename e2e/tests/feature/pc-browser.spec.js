// 「Claude Code · 내 PC」가 앱의 브라우저를 쓴다 — 데스크톱 앱이 실행의 CLI 에 준 MCP 도구(browser_open · browser_click …)로 (change
// local-agent-browser-mcp, 녹화 2026-12-14 20:23:55 「클로드 코드 로컬 … 브라우저를 접근을 못한다 … MCP 로 이걸 얘가 제공해 주면 되거든」).
// 지어낸 사람: 정하윤. 그 PC 는 데스크톱 앱의 runner 그대로(도구 · 앱 MCP 서버), CLI 는 가짜 Claude Code(desktop/test/fixtures/fake-tui.js —
// 실제 stdio 로 앱의 MCP 서버를 부른다). 가상 상점(server/test/fixtures/pcShop.mjs)은 이 맥에서 돈다. 작업은 서버의 브라우저(이 시험 데스크톱은
// PC 브라우저를 알리지 않는다)에서 돌고, 사이트 읽기 · 동작 판정은 가짜 모델 · 가짜 판정이다.
// F-PCB-01 그 사람의 말이 가상 상점을 말한 실행: CLI 의 browser_open → 채팅에 작업 카드(「Claude Code · 내 PC — 최근 주문 번호 확인」, 실시간 화면),
//          CLI 의 「공유하기」 누르기 → 그 카드에 승인(「공유하기」 …) → 사람이 「취소」 → CLI 는 누르지 않았다고 듣고 browser_done → 카드가 끝남
// F-PCB-02 휴대폰 390(밝게 · 어둡게): 끝난 카드가 화면 안에 있다, 옆으로 밀리지 않는다
//   cd e2e && npx playwright test --project=feature tests/feature/pc-browser.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { startStack, SHOTS as LA_SHOTS, waitFor, desktopRequire, SERVER } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(LA_SHOTS, 'pc-browser')
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const DESK = { viewport: { width: 1280, height: 900 }, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const SAID = '가상 상점에서 최근 주문 번호를 확인해 줘'
let S, HY, pc, main, shop, fake, home

// the model: only the reading of which sites the person's words name; the judge: sharing is sending, a reorder a shopping step, the rest looks
function fakeModel() {
  return http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      const b = JSON.parse(raw || '{}')
      if (req.url.startsWith('/judge')) {
        const keys = (b.options || []).map((o) => o.key)
        const control = /Control: "([^"]*)"/.exec(String(b.state || ''))?.[1] || ''
        const p = keys.includes('irreversible') ? (/공유/.test(control) ? { send: 0.92 } : /주문/.test(control) ? { shop: 0.92 } : { look: 0.9 })
          : keys.includes('login_needed') ? { ok: 1 } : keys.includes('none') ? { none: 1 } : keys.includes('new') ? { new: 1 } : { [keys.at(-1) || 'other']: 1 }
        return res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ probabilities: p, model: 'scripted' }))
      }
      const sys = String(b.messages?.[0]?.content || '')
      let content = b.response_format ? '{}' : 'OK'
      if (sys.includes("Name the website(s) the person's own words ask")) content = JSON.stringify({ sites: /가상 상점/.test(String(b.messages?.at(-1)?.content || '')) ? ['127.0.0.1'] : [], skills: [] })
      else if (sys.startsWith('You weigh one situation')) {
        const keys = (String(b.messages?.[1]?.content || '').split('\nOptions:\n')[1] || '').split('\n').map((l) => /^- ([a-z_0-9]+):/.exec(l)?.[1]).filter(Boolean)
        content = JSON.stringify({ probabilities: Object.fromEntries(keys.map((k) => [k, k === 'outside' ? 0.9 : 0.1 / Math.max(1, keys.length - 1)])) })
      }
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }))
    })
  })
}

async function page(browser, who, opts, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto('/chat')
  // (Vite's first look at a new work tree bundles its dependencies first — the first page may take a while)
  if (opts === PHONE) await p.locator('.seg button').filter({ hasText: '채팅' }).click({ timeout: 90_000 })
  await p.locator('[data-test="chat-composer"] textarea').last().waitFor({ timeout: 90_000 })
  return p
}
const shot = async (p, name) => { await p.waitForTimeout(700); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const taskRow = (p) => p.locator('.row.k-task').last()
// what she says, and the fake CLI's directives on the lines after it (the real CLI picks the tool from its description — fake-tui)
const say = (text, ...directives) => S.api(HY.token, `/threads/${main.id}/messages`, { method: 'POST', body: { text: [text, ...directives].join('\n'), agent: 'claude-code' } }).catch(() => null)
const mcp = (tool, args) => `MCP process_gpt_lite.${tool} :: ${JSON.stringify(args)}`
const fakeLog = () => { try { return fs.readFileSync(S.fakeEnv.FAKE_CLI_LOG, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) } catch { return [] } }
const tasks = () => S.q(`select m.id, m.content from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.kind='task' order by m.created_at`, [HY.id])

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  fake = fakeModel()
  await new Promise((r) => fake.listen(Number(process.env.PCB_PORT || 0), '127.0.0.1', r))
  const port = fake.address().port
  const { startPcShop } = await import(pathToFileURL(path.join(SERVER, 'test/fixtures/pcShop.mjs')).href)
  shop = await startPcShop()
  S = await startStack({ tenant: `pcbrowser-ui-${process.pid}`, apiFrom: 19410, webFrom: 19411, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${port}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_LLM_FRONT_MODEL: 'front-fake',
    PRO_JUDGE_URL: `http://127.0.0.1:${port}/judge`, PRO_JUDGE_LLM: '1', PRO_EFFECT_JUDGE_MODEL: 'fast', PRO_EMBED_URL: '',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
    PRO_BROWSER_PROFILES: fs.mkdtempSync(path.join(os.tmpdir(), 'pcb-profiles-')), PRO_BROWSER_SKILLS_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'pcb-skills-')),
    PRO_BROWSER_PRIVATE_ALLOW: '127.0.0.1,localhost',
    // (a call waits this long for what came of its action — 4 minutes in production; the CLI looks again)
    PRO_PC_BROWSER_WAIT_MS: '5000',
  } })
  HY = await S.person(`pro-rt-pcbrowser-ui-${process.pid}@uengine.org`, '정하윤')
  await S.join(HY)
  await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [HY.id])
  await S.q(`delete from pro_chat_agents where user_id=$1`, [HY.id])
  ;[main] = await S.api(HY.token, '/threads')
  await S.api(HY.token, '/local-agents/chat/choice', { method: 'PUT', body: { key: main.id, agent: 'claude-code' } })
  // her PC: the desktop app's runner with its tools (caps liteTools · liteBrowser), the fake Claude Code first on its path
  home = fs.realpathSync(fs.mkdtempSync(path.join(process.platform === 'darwin' ? '/tmp' : os.tmpdir(), 'pgl-pcbrowser-home-')))
  // (Claude Code's own config folder for her: the app marks the folders it makes trusted there)
  fs.mkdirSync(path.join(home, '.claude'), { recursive: true })
  const dev = await S.api(HY.token, '/local-agents/devices', { method: 'POST', body: { name: '정하윤의 맥', platform: 'darwin', appVersion: '0.2.14' } })
  Object.assign(process.env, S.fakeEnv)
  const { createLocalRunner } = desktopRequire('./src/runner/index.js')
  const m = new Map()
  pc = createLocalRunner({ server: `http://127.0.0.1:${S.apiPort}`, token: dev.token, dataDir: path.join(S.root, 'pc', 'data'), device: { name: '정하윤의 맥', appVersion: '0.2.14' },
    prefs: () => ({ enabled: true, ask: false }), searchPath: `${S.bin}${path.delimiter}/usr/bin${path.delimiter}/bin`, log: () => {}, sessionEnv: { ...S.cliEnv, CLAUDE_CONFIG_DIR: path.join(home, '.claude') }, settleMs: 600_000,
    folders: { get: (id) => m.get(String(id)) || null, put: (e) => m.set(String(e.folderId), e), all: () => [...m.values()], drop: (id) => m.delete(String(id)) }, userId: HY.id, toolOpts: { home } })
  await pc.start()
  await waitFor(() => pc.status().connected, 15000, 'her PC linked')
  const [d] = await S.q('select caps from pro_local_devices where tenant_id=$1 and user_id=$2', [S.tenant, HY.id])
  expect(d.caps.liteBrowser).toBe(true)
})
test.afterAll(async () => {
  try { pc?.stop() } catch { /* gone */ }
  if (S) {
    await S.q(`delete from pro_chat_agents where tenant_id=$1`, [S.tenant]).catch(() => {})
    await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [HY?.id]).catch(() => {})
    await S.stop()
  }
  await shop?.close()
  fake?.close()
  if (home) fs.rmSync(home, { recursive: true, force: true })
})

test('F-PCB-01 CLI 가 앱 브라우저로 연다 → 작업 카드 · 실시간 화면, 「공유하기」는 그 카드에서 승인 → 「취소」 → 누르지 않음 → 끝', async ({ browser }) => {
  const p = await page(browser, HY, DESK)
  await expect(p.locator('[data-test=chat-agent]').first()).toHaveAttribute('data-title', /Claude Code/, { timeout: 20000 })
  // her words name the shop; her Claude Code opens it, then presses 「공유하기」 (element 3 of the page as read)
  await say(SAID, mcp('browser_open', { url: shop.url, purpose: '최근 주문 번호 확인' }), mcp('browser_click', { i: 3 }))
  const row = taskRow(p)
  // (its card in her chat: the live screen; its title names her Claude Code and what it does there)
  await expect(row.locator('.screen img')).toBeVisible({ timeout: 60_000 })
  await expect.poll(async () => (await tasks()).at(-1)?.content?.title, { timeout: 30_000 }).toBe('Claude Code · 내 PC — 최근 주문 번호 확인')
  // the CLI read the page: the order number in what it got
  await waitFor(() => fakeLog().find((l) => l.mcp === 'browser_open' && /A-1234/.test(l.text)), 30000, 'the CLI read the page')
  const opened = fakeLog().find((l) => l.mcp === 'browser_open')
  expect(opened.tools).toEqual(expect.arrayContaining(['browser_open', 'browser_click', 'browser_look', 'browser_done', 'lite_propose_skill']))
  // sharing waits for her, on that card
  await expect(row.getByTestId('task-reason')).toContainText('공유하기', { timeout: 60_000 })
  await expect(row.getByTestId('task-approve')).toHaveText('승인')
  await row.scrollIntoViewIfNeeded()
  await shot(p, 'pcb01-pc-approval')
  await row.getByTestId('task-decline').click()
  await waitFor(() => fakeLog().find((l) => l.mcp === 'browser_click'), 30000, 'the click came back')
  // the CLI looks again (its call came back while she was asked) and ends the task
  await say('취소했어. 마무리해 줘', mcp('browser_look', { screenshot: false }), mcp('browser_done', { summary: '최근 주문 번호는 A-1234 예요. 공유는 하지 않았어요.' }))
  await waitFor(() => fakeLog().find((l) => l.mcp === 'browser_done'), 60000, 'browser_done')
  const looked = fakeLog().filter((l) => l.mcp === 'browser_look').at(-1)
  expect(looked.text).toMatch(/declined/)
  expect(looked.text).not.toMatch(/친구에게 보냈어요/)
  await expect.poll(async () => (await tasks()).at(-1)?.content?.state, { timeout: 30_000 }).toBe('done')
  // (the card ends with the CLI's words as its result; its pill is the task's title again)
  expect((await tasks()).at(-1).content.summary).toMatch(/^최근 주문 번호는 A-1234 예요\.\s*공유는 하지 않았어요\./)
  await expect(row.getByTestId('task-pill')).toHaveText('Claude Code · 내 PC — 최근 주문 번호 확인', { timeout: 30_000 })
  await row.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await p.waitForTimeout(400)
  await shot(p, 'pcb01-pc-done')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PCB-02 휴대폰 390 밝게 · 어둡게: 끝난 작업 카드가 화면 안에', async ({ browser }) => {
  for (const theme of ['light', 'dark']) {
    const p = await page(browser, HY, PHONE, { theme })
    const row = taskRow(p)
    await expect(row.getByTestId('task-pill')).toHaveText('Claude Code · 내 PC — 최근 주문 번호 확인', { timeout: 30_000 })
    await row.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await p.waitForTimeout(400)
    expect(await noOverflow(p)).toBe(true)
    await shot(p, `pcb02-phone-${theme}`)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})
