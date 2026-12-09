// 입력창 「+」 하나로 에이전트 변경 · 파일 첨부 · 패널 등록 — 에이전트 칩 줄 없애기 (변경 openspec/changes/composer-plus-menu, 화면
// Composer.vue · ComposerPlus.vue · ComposerAgent.vue, 판단 src/composerPlus.js). 2026-12-09 사용자(휴대폰 프로젝트 방 사진): 「에이전트 선택
// 칩이 화면의 높이를 다 잡아먹고 있구나. 지금 입력창 부분의 첨부 클립 아이콘을 그냥 + 버튼으로 바꾸고 에이전트 변경, 파일첨부, 패널등록이 나오게 바꾸자」
//   F-CPL-01 휴대폰 390 프로젝트 방(파일 더미 있음): 입력창 위 칩 줄 · 클립이 없고, 입력창 안 왼쪽에 「+」 하나 — 대화가 보이는 높이를 잰다
//            (고치기 전 코드에서는 실패한다: 칩 줄이 있음 — CPL_BEFORE=1 로 같은 시험을 고치기 전 작업 트리에서 돌려 높이를 잰다)
//   F-CPL-02 휴대폰 390 「+」 → 입력창 위 시트(입력창 폭): 에이전트 변경 · 파일 첨부 · 폴더 붙이기(프로젝트라 패널 등록 없음) — 「+」는 가리지 않고,
//            자판이 올라오지 않으며(입력창에 초점 없음), 「+」(×) · 바깥 · Esc 로 닫힌다 — 밝은 · 밤
//   F-CPL-03 휴대폰 390 에이전트 변경 → 목록(시트)에서 「Claude Code · 내 PC」 → 「+」에 점과 이름, 메뉴에 지금 에이전트 → 다시 기본이면 점 없음
//   F-CPL-04 휴대폰 390 파일 첨부 → 파일 고르기 창(filechooser) → 첨부 칩 · 폴더 붙이기 → 폴더 목록
//   F-CPL-05 휴대폰 390 채팅: 「+」에 패널 등록까지 넷 → 누르면 새 패널 만들기, 입력창에 따로 있던 「새 패널 만들기」 ＋ 는 없다
//   F-CPL-06 PC 1280: 같은 「+」(입력창 안 칩 없음), 메뉴는 「+」 위 작은 메뉴 — 키보드(↓ ↑ Enter Esc Tab)로 열고 고르고, 채팅의 패널 등록 — 밝은 · 밤
//   F-CPL-07 「+」는 자리를 옮기지 않는다: 글을 쓰면 보내기는 「+」와 🎤 사이에 오고, 🎤 는 끝 그대로 — 휴대폰 · PC
// 자기 스택(lib/localStack.js: 회사 plus-menu-ui 의 BFF + Vite, 8936 · 5336 부터 빈 곳)을 띄우고 지운다. 모델 · 에이전트는 부르지 않는다(방 · 메시지 ·
// 파일 카드는 DB 에 바로 넣는다). 내 PC 는 데스크톱 앱의 실행기 + 가짜 Claude Code · Codex(S.pc). 사람 · 회사는 지어낸 것이다(윤가람, 가나정밀).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run plus-menu -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/composer-plus-menu.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial', timeout: 300_000 })
test.use({ actionTimeout: 30_000, navigationTimeout: 120_000 })
const SHOTS = path.join(REPO, 'openspec/specs/chat-composer/e2e/results')
// (the same test on the code before this change: its pictures and numbers are 「before」)
const BEFORE = !!process.env.CPL_BEFORE
const PFX = BEFORE ? 'cpl-00-before-' : 'cpl-'
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'plus-menu-ui'
const PORTS = [Number(process.env.RT_API_FROM) || 8936, Number(process.env.RT_WEB_FROM) || 5336]
const TITLE = '가나정밀 설비 점검'
const FILES = ['라인1 점검표.xlsx', '유압 점검 기록.md', '1차 보고서 초안.docx']

let S, GARAM, PRJ, MAIN, pc
test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: PORTS[0], webFrom: PORTS[1], env: {
    PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE,
    PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_TZ: 'Asia/Seoul',
  } })
  console.log(`[${TENANT}] stack on BFF ${S.apiPort} · web ${S.webPort}${BEFORE ? ' (before this change)' : ''}`)
  GARAM = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  await S.join(GARAM)
  await S.api(GARAM.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  await S.q('delete from pro_chat_agents where user_id=$1', [GARAM.id]).catch(() => {})
  ;[MAIN] = await S.api(GARAM.token, '/threads')
  await S.q('delete from pro_messages where thread_id=$1', [MAIN.id])
  await S.q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'user','text',$2), ($1,'agent','text',$3)`,
    [MAIN.id, { text: '이번 주 가나정밀 점검 일정 알려 줘' }, { text: '목요일 오전에 라인1, 금요일 오후에 라인2 점검이 있어요.' }])
  // the room of the user's photo: a conversation, then files the agent made (the pile floats over the composer)
  await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [GARAM.id])
  ;[{ id: PRJ }] = await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning id`, [GARAM.id, TITLE])
  await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'user','text',$2, now() - interval '20 minutes'), ($1,'agent','text',$3, now() - interval '19 minutes')`,
    [PRJ, { text: '라인1 · 라인2 점검 자료를 정리해 줘' }, { text: '라인1 점검표와 유압 점검 기록을 정리하고, 1차 보고서 초안을 만들었어요. 파일 카드가 왔는지 확인해 주세요.' }])
  for (const [i, name] of FILES.entries()) {
    await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent','file',$2, now() - ($3 || ' minutes')::interval)`,
      [PRJ, { name, type: 'application/octet-stream' }, String(18 - i)])
  }
  // (a fresh stack compiles the app the first time: warmed once)
  const w = await open(browser, PHONE)
  await w.goto(`/projects/${PRJ}`, { timeout: 300_000 })
  await composer(w).locator('textarea').waitFor({ timeout: 300_000 })
  await w.context().close()
})
test.afterAll(async () => {
  try { pc?.stop() } catch { /* gone */ }
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  if (GARAM) {
    // the file F-CPL-04 attached: its stored copy and the agent workspace's (lib/attachments.js saveAttachment)
    const keys = (await S.q(`select name from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`pgpt-pro/${GARAM.id}/att/`]).catch(() => [])).map((r) => r.name)
    if (keys.length) { const { admin } = await import(path.join(REPO, 'server/lib/supa.js')); await admin.storage.from('files').remove(keys).catch(() => {}) }
    const { PGPT_ROOT } = await import(path.join(REPO, 'server/lib/paths.js'))
    fs.rmSync(path.join(PGPT_ROOT, 'services/deepagents/workspace', TENANT, 'uploads', GARAM.id), { recursive: true, force: true })
    await S.q('delete from pro_chat_agents where user_id=$1', [GARAM.id]).catch(() => {})
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [GARAM.id]).catch(() => {})
    await S.q('delete from pro_thread_folders where user_id=$1', [GARAM.id]).catch(() => {})
    await S.q(`delete from pro_threads where user_id=$1 and kind='project'`, [GARAM.id]).catch(() => {})
  }
  await S.stop()
})

// ---- the page ----
async function open(browser, opts, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(GARAM.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const composer = (p) => p.locator('.col > .foot [data-test="chat-composer"]').first()
const ta = (p) => composer(p).locator('textarea')
const plus = (p) => composer(p).getByTestId('composer-plus')
const menu = (p) => composer(p).getByTestId('composer-plus-menu')
const agentList = (p) => composer(p).locator('[data-test="chat-agent-menu"]')
const option = (p, id) => composer(p).locator(`[data-test="chat-agent-option"][data-agent="${id}"]`)
const mic = (p) => composer(p).getByTestId('composer-mic')
async function room(p, to = `/projects/${PRJ}`) {
  await p.goto(to)
  await ta(p).waitFor({ timeout: 60_000 })
  await settle(p)
}
async function chat(p) {
  await p.goto('/chat')
  // (a phone opens on 홈: the chat is its own tab)
  if (p.viewportSize().width <= 760) await p.locator('.seg button').filter({ hasText: '채팅' }).click()
  await ta(p).waitFor({ timeout: 60_000 })
  await settle(p)
}
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 2000)),
]))
const settle = async (p) => { await calm(p); await p.waitForTimeout(500); await p.evaluate(() => new Promise((ok) => requestAnimationFrame(() => requestAnimationFrame(ok)))) }
const shot = async (p, name) => { await settle(p); await p.screenshot({ path: path.join(SHOTS, `${PFX}${name}.png`) }) }
const bb = async (loc) => { const b = await loc.boundingBox(); expect(b, 'on screen').toBeTruthy(); return b }
const overlaps = (a, b) => a.x < b.x + b.width - 0.5 && b.x < a.x + a.width - 0.5 && a.y < b.y + b.height - 0.5 && b.y < a.y + a.height - 0.5
const inScreen = (b, p) => { const v = p.viewportSize(); expect(b.x).toBeGreaterThanOrEqual(-0.5); expect(b.y).toBeGreaterThanOrEqual(-0.5); expect(b.x + b.width).toBeLessThanOrEqual(v.width + 0.5); expect(b.y + b.height).toBeLessThanOrEqual(v.height + 0.5) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
// what the element under a point is (the + it was pressed at — nothing of the menu)
const under = (p, b) => p.evaluate(([x, y]) => { const e = document.elementFromPoint(x, y); return e?.closest('[data-testid], [data-test]')?.getAttribute('data-testid') || e?.closest('[data-test]')?.getAttribute('data-test') || e?.tagName }, [b.x + b.width / 2, b.y + b.height / 2])

// The heights the composer leaves the conversation, at the list's bottom (the same code on both sides of the change):
//   composer   from the screen's bottom to the top of the highest thing the composer shows (the row over the box, the box)
//   pile       … to the top of the files' pile floating over the composer (a project room)
//   listEnd    the list's bottom room: where its last card stops (ChatColumn .msgs — the composer's top, the pile's, at least 130)
//   convo      the conversation's own height: the list's box less its top room (under the top bar) and listEnd
const heights = (p) => p.evaluate(() => {
  const H = window.innerHeight
  const foot = document.querySelector('.col > .foot')
  let top = Infinity
  for (const el of foot.querySelectorAll('*')) {
    const cs = getComputedStyle(el), r = el.getBoundingClientRect()
    if (!r.height || !r.width || cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0 || el.closest('.menu, .pmenu, .turn-panel, .pglhint')) continue
    top = Math.min(top, r.top)
  }
  const msgs = document.querySelector('.col > .msgs')
  const cs = getComputedStyle(msgs)
  const pile = document.querySelector('.astack')?.getBoundingClientRect()
  return { composer: Math.round(H - top), pile: pile?.height ? Math.round(H - pile.top) : null, listEnd: Math.round(parseFloat(cs.paddingBottom)),
    convo: Math.round(msgs.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom)), chipRow: !!foot.querySelector('.agentrow [data-test="chat-agent"]') }
})

test('F-CPL-01 휴대폰 390 프로젝트 방: 입력창 위 에이전트 칩 줄과 클립이 없고 입력창 안 왼쪽에 「+」 하나 — 대화가 보이는 높이', async ({ browser }) => {
  for (const theme of ['light', 'dark']) {
    const p = await open(browser, PHONE, { theme })
    await room(p)
    await expect(p.locator('.astack')).toBeVisible({ timeout: 30_000 })
    await ta(p).blur()
    await settle(p)
    const h = await heights(p)
    console.log(`[F-CPL-01] ${theme}${BEFORE ? ' BEFORE' : ''} project room: ${JSON.stringify(h)}`)
    await shot(p, `01-phone-room-${theme}`)
    if (theme === 'light') {
      // 채팅 too (no pile there): the same numbers, then back to the room
      await chat(p)
      await ta(p).blur()
      await settle(p)
      const c = await heights(p)
      console.log(`[F-CPL-01] ${theme}${BEFORE ? ' BEFORE' : ''} chat: ${JSON.stringify(c)}`)
      await shot(p, '01-phone-chat-light')
      fs.writeFileSync(path.join(SHOTS, `${PFX}01-heights.json`), JSON.stringify({ viewport: '390x844', project: h, chat: c }, null, 1))
      await room(p)
      await ta(p).blur()
    }
    // no row over the box any more (no turn, no dictation): the box is the composer's top; no chip, no 📎
    await expect(composer(p).locator('.agentrow')).toHaveCount(0)
    await expect(p.locator('[data-test="chat-agent-chip"]')).toHaveCount(0)
    await expect(composer(p).getByTestId('composer-clip')).toHaveCount(0)
    // the +: inside the box at its left, the words right of it, the mic last
    const box = await bb(composer(p).locator('.box')), pb = await bb(plus(p)), tb = await bb(ta(p)), mb = await bb(mic(p))
    expect(pb.x).toBeGreaterThanOrEqual(box.x - 0.5)
    expect(pb.x - box.x).toBeLessThanOrEqual(10)
    expect(pb.x + pb.width).toBeLessThanOrEqual(tb.x + 0.5)
    expect(tb.x + tb.width).toBeLessThanOrEqual(mb.x + 0.5)
    expect(box.x + box.width - (mb.x + mb.width)).toBeLessThanOrEqual(10)
    await expect(plus(p)).toHaveAttribute('aria-label', '추가 메뉴')
    await expect(plus(p)).toHaveAttribute('aria-haspopup', 'menu')
    await expect(plus(p)).toHaveAttribute('aria-expanded', 'false')
    await expect(plus(p)).toHaveAttribute('data-mark', '')
    // who answers is still known (the list's root keeps it): 기본
    await expect(composer(p).locator('[data-test="chat-agent"]')).toHaveAttribute('data-agent', 'default')
    // the box and what floats over it fit: the composer's top is the box's (bottom 32 + box 48)
    expect(h.chipRow).toBe(false)
    expect(h.composer).toBeLessThanOrEqual(84)
    for (const b of [box, pb, mb]) inScreen(b, p)
    await noSideScroll(p)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-CPL-02 휴대폰 390 「+」 → 입력창 위 시트: 에이전트 변경 · 파일 첨부 · 폴더 붙이기 — 「+」를 가리지 않고 자판도 올리지 않음, 다시 누르기 · 바깥 · Esc 로 닫힘', async ({ browser }) => {
  for (const theme of ['light', 'dark']) {
    const p = await open(browser, PHONE, { theme })
    await room(p)
    await ta(p).blur()
    await plus(p).tap()
    await expect(menu(p)).toBeVisible()
    await expect(menu(p)).toHaveAttribute('data-sheet', 'yes')
    await expect(menu(p)).toHaveAttribute('role', 'menu')
    await expect(menu(p).getByRole('menuitem')).toHaveText([/^에이전트 변경\s*기본$/, '파일 첨부', '폴더 붙이기'])
    await expect(menu(p).getByTestId('plus-panel')).toHaveCount(0)
    await expect(menu(p).getByTestId('plus-agent-now')).toHaveText('기본')
    await expect(plus(p)).toHaveAttribute('aria-expanded', 'true')
    // the keyboard stays down: the focus is on the menu's first item, not in the box
    await expect(menu(p).getByRole('menuitem').first()).toBeFocused()
    await expect(ta(p)).not.toBeFocused()
    await calm(p)
    // as wide as the box, over it: the + stays uncovered — the finger that opened it is on no item
    const mb = await bb(menu(p)), box = await bb(composer(p).locator('.box')), pb = await bb(plus(p))
    expect(Math.abs(mb.x - box.x)).toBeLessThanOrEqual(1)
    expect(Math.abs(mb.width - box.width)).toBeLessThanOrEqual(1)
    expect(mb.y + mb.height).toBeLessThanOrEqual(box.y + 0.5)
    for (const it of await menu(p).getByRole('menuitem').all()) {
      const ib = await bb(it)
      expect(overlaps(ib, pb)).toBe(false)
      expect(ib.height).toBeGreaterThanOrEqual(44)
    }
    expect(await under(p, pb)).toBe('composer-plus')
    inScreen(mb, p)
    await noSideScroll(p)
    await shot(p, `02-phone-menu-${theme}`)
    // the + (now ×) again: put away
    await plus(p).tap()
    await expect(menu(p)).toHaveCount(0)
    await expect(plus(p)).toHaveAttribute('aria-expanded', 'false')
    // a tap outside (the conversation) puts it away
    await plus(p).tap()
    await expect(menu(p)).toBeVisible()
    await p.locator('.col > .msgs').tap({ position: { x: 30, y: 180 } })
    await expect(menu(p)).toHaveCount(0)
    // Esc: away, the focus back on the + (never the box)
    await plus(p).tap()
    await expect(menu(p)).toBeVisible()
    await p.keyboard.press('Escape')
    await expect(menu(p)).toHaveCount(0)
    await expect(plus(p)).toBeFocused()
    await expect(ta(p)).not.toBeFocused()
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-CPL-03 휴대폰 390 에이전트 변경 → 목록에서 「Claude Code · 내 PC」 → 「+」에 점과 이름 → 다시 기본이면 점 없음', async ({ browser }) => {
  // his PC: the desktop app's runner with the fake Claude Code · Codex
  pc = await S.pc(GARAM, { name: '윤가람의 맥', settleMs: 60_000 })
  const p = await open(browser, PHONE)
  await room(p)
  await ta(p).blur()
  await plus(p).tap()
  await menu(p).getByTestId('plus-agent').tap()
  // the list: a sheet over the box (the menu gone), its current agent focused
  await expect(menu(p)).toHaveCount(0)
  await expect(agentList(p)).toBeVisible()
  await expect(agentList(p)).toHaveAttribute('data-sheet', 'yes')
  await expect(option(p, 'claude-code')).toHaveAttribute('aria-disabled', 'false', { timeout: 15_000 })
  await expect(option(p, 'claude-code')).toContainText('윤가람의 맥')
  await expect(option(p, 'default')).toBeFocused()
  await expect(ta(p)).not.toBeFocused()
  await calm(p)
  const lb = await bb(agentList(p)), box = await bb(composer(p).locator('.box')), pb = await bb(plus(p))
  expect(lb.y + lb.height).toBeLessThanOrEqual(box.y + 0.5)
  expect(Math.abs(lb.width - box.width)).toBeLessThanOrEqual(1)
  expect(overlaps(lb, pb)).toBe(false)
  inScreen(lb, p)
  await shot(p, '03-phone-agents-light')
  await option(p, 'claude-code').tap()
  await expect(agentList(p)).toHaveCount(0)
  // who answers now, on the +: a green dot and its name; the focus back on the + (the keyboard stays down)
  await expect(composer(p).locator('[data-test="chat-agent"]')).toHaveAttribute('data-agent', 'claude-code')
  await expect(plus(p)).toHaveAttribute('data-mark', 'on')
  await expect(plus(p)).toHaveAttribute('aria-label', '추가 메뉴 · 에이전트 Claude Code · 내 PC')
  await expect(composer(p).getByTestId('composer-plus-mark')).toBeVisible()
  await expect(plus(p)).toBeFocused()
  await expect(ta(p)).not.toBeFocused()
  await shot(p, '03-phone-marked-light')
  // the server keeps it (a reload shows the same)
  await expect.poll(async () => (await S.q('select agent from pro_chat_agents where user_id=$1 and chat_key=$2', [GARAM.id, String(PRJ)]).catch(() => []))[0]?.agent, { timeout: 10_000 }).toBe('claude-code')
  await p.reload()
  await ta(p).waitFor()
  await expect(plus(p)).toHaveAttribute('data-mark', 'on', { timeout: 15_000 })
  // the menu says who answers now
  await plus(p).tap()
  await expect(menu(p).getByTestId('plus-agent-now')).toHaveText('Claude Code · 내 PC')
  await shot(p, '03-phone-menu-marked-light')
  // back to 기본: no dot, the plain name
  await menu(p).getByTestId('plus-agent').tap()
  await option(p, 'default').tap()
  await expect(plus(p)).toHaveAttribute('data-mark', '')
  await expect(plus(p)).toHaveAttribute('aria-label', '추가 메뉴')
  await expect(composer(p).getByTestId('composer-plus-mark')).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-CPL-04 휴대폰 390 파일 첨부 → 파일 고르기 창 → 첨부 칩 · 폴더 붙이기 → 폴더 목록', async ({ browser }) => {
  const p = await open(browser, PHONE)
  await room(p)
  await ta(p).blur()
  await plus(p).tap()
  const [chooser] = await Promise.all([p.waitForEvent('filechooser'), menu(p).getByTestId('plus-files').tap()])
  expect(chooser.isMultiple()).toBe(true)
  await expect(menu(p)).toHaveCount(0)
  await chooser.setFiles({ name: '라인2 점검 메모.md', mimeType: 'text/markdown', buffer: Buffer.from('# 라인2 점검 메모\n- 컨베이어 벨트 장력: 재점검 필요\n') })
  const att = composer(p).locator('[data-test="chat-attachment"][data-file="라인2 점검 메모.md"]')
  await expect(att).toBeVisible()
  await expect(ta(p)).not.toBeFocused()
  await shot(p, '04-phone-attached-light')
  await att.getByRole('button', { name: '빼기' }).tap()
  await expect(att).toHaveCount(0)
  // 폴더 붙이기: the composer's folder list (FolderAttach) opens
  await plus(p).tap()
  await menu(p).getByTestId('plus-folder').tap()
  await expect(p.getByTestId('folder-picker')).toBeVisible()
  await expect(menu(p)).toHaveCount(0)
  await p.getByTestId('folder-picker').getByRole('button', { name: '닫기' }).tap()
  await expect(p.getByTestId('folder-picker')).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-CPL-05 휴대폰 390 채팅: 「+」에 패널 등록까지 넷 → 누르면 새 패널 만들기 — 입력창의 「새 패널 만들기」 ＋ 단추는 따로 없다', async ({ browser }) => {
  const p = await open(browser, PHONE)
  await chat(p)
  await ta(p).blur()
  await expect(composer(p).getByRole('button', { name: '새 패널 만들기' })).toHaveCount(0)
  await expect(composer(p).locator('.agentrow')).toHaveCount(0)
  await plus(p).tap()
  await expect(menu(p).getByRole('menuitem')).toHaveText([/^에이전트 변경/, '파일 첨부', '폴더 붙이기', '패널 등록'])
  await shot(p, '05-phone-chat-menu-light')
  await menu(p).getByTestId('plus-panel').tap()
  // 새 패널 만들기: its label and 취소, the + gone (nothing to offer while the panel is described), the keyboard down
  await expect(composer(p)).toHaveClass(/\bpanel\b/)
  await expect(composer(p).locator('.label')).toHaveText('새 패널 만들기')
  await expect(plus(p)).toHaveCount(0)
  await expect(ta(p)).not.toBeFocused()
  await shot(p, '05-phone-panel-mode-light')
  await composer(p).getByRole('button', { name: '취소' }).tap()
  await expect(composer(p)).not.toHaveClass(/\bpanel\b/)
  await expect(plus(p)).toBeVisible()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-CPL-06 PC 1280: 입력창 안 칩 없이 같은 「+」, 「+」 위 작은 메뉴 — 키보드로 열고 고르고 닫음, 채팅의 패널 등록', async ({ browser }) => {
  for (const theme of ['light', 'dark']) {
    const p = await open(browser, DESK, { theme })
    await room(p)
    await expect(composer(p).locator('.box [data-test="chat-agent-chip"]')).toHaveCount(0)
    await expect(composer(p).locator('.agentrow')).toHaveCount(0)
    await plus(p).click()
    await expect(menu(p)).toBeVisible()
    await expect(menu(p)).toHaveAttribute('data-sheet', 'no')
    await expect(menu(p).getByRole('menuitem')).toHaveText([/^에이전트 변경/, '파일 첨부', '폴더 붙이기'])
    await calm(p)
    const mb = await bb(menu(p)), box = await bb(composer(p).locator('.box')), pb = await bb(plus(p))
    // a small menu over the +, from its left edge — the + uncovered
    expect(Math.round(mb.width)).toBe(260)
    expect(Math.abs(mb.x - box.x)).toBeLessThanOrEqual(1)
    expect(mb.x).toBeLessThanOrEqual(pb.x + 0.5)
    expect(mb.y + mb.height).toBeLessThanOrEqual(box.y + 0.5)
    expect(await under(p, pb)).toBe('composer-plus')
    await shot(p, `06-desk-menu-${theme}`)
    // the mouse: the same + again puts it away
    await plus(p).click()
    await expect(menu(p)).toHaveCount(0)
    if (theme === 'dark') { expect(p.errors).toEqual([]); await p.context().close(); continue }
    // the keyboard: ↓ on the + opens it on its first item, ↓ ↑ move, End the last, Esc back to the +
    await plus(p).focus()
    await p.keyboard.press('ArrowDown')
    await expect(menu(p).getByTestId('plus-agent')).toBeFocused()
    await p.keyboard.press('ArrowDown')
    await expect(menu(p).getByTestId('plus-files')).toBeFocused()
    await p.keyboard.press('ArrowUp')
    await expect(menu(p).getByTestId('plus-agent')).toBeFocused()
    await p.keyboard.press('End')
    await expect(menu(p).getByTestId('plus-folder')).toBeFocused()
    await p.keyboard.press('Escape')
    await expect(menu(p)).toHaveCount(0)
    await expect(plus(p)).toBeFocused()
    // ↑ opens it on its last item; Tab closes it and goes on
    await p.keyboard.press('ArrowUp')
    await expect(menu(p).getByTestId('plus-folder')).toBeFocused()
    await p.keyboard.press('Tab')
    await expect(menu(p)).toHaveCount(0)
    // Enter on the + · Enter on 에이전트 변경: the list, on the agent chosen now; Esc: back to the +
    await plus(p).focus()
    await p.keyboard.press('Enter')
    await expect(menu(p).getByTestId('plus-agent')).toBeFocused()
    await p.keyboard.press('Enter')
    await expect(agentList(p)).toBeVisible()
    await expect(agentList(p)).toHaveAttribute('data-sheet', 'no')
    await expect(option(p, 'default')).toBeFocused()
    const lb = await bb(agentList(p))
    expect(Math.abs(lb.x - box.x)).toBeLessThanOrEqual(1)
    expect(lb.y + lb.height).toBeLessThanOrEqual(box.y + 0.5)
    await shot(p, '06-desk-agents-light')
    await p.keyboard.press('Escape')
    await expect(agentList(p)).toHaveCount(0)
    await expect(plus(p)).toBeFocused()
    // 채팅: 패널 등록 by the keyboard — 새 패널 만들기, the words go straight into the box (a mouse screen)
    await chat(p)
    await plus(p).focus()
    await p.keyboard.press('ArrowUp')
    await expect(menu(p).getByTestId('plus-panel')).toBeFocused()
    await p.keyboard.press('Enter')
    await expect(composer(p)).toHaveClass(/\bpanel\b/)
    await expect(ta(p)).toBeFocused()
    await shot(p, '06-desk-panel-mode-light')
    await p.keyboard.press('Escape')
    await expect(composer(p)).not.toHaveClass(/\bpanel\b/)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-CPL-07 「+」는 자리를 옮기지 않는다 — 글을 쓰면 보내기는 「+」와 🎤 사이, 🎤 는 끝 그대로 (휴대폰 · PC)', async ({ browser }) => {
  for (const opts of [PHONE, DESK]) {
    const p = await open(browser, opts)
    await chat(p)
    const p0 = await bb(plus(p)), m0 = await bb(mic(p))
    await ta(p).fill('라인2 점검 결과를 정리해 줘')
    const send = composer(p).getByRole('button', { name: '보내기' })
    await expect(send).toBeVisible()
    await calm(p)
    const p1 = await bb(plus(p)), m1 = await bb(mic(p)), sb = await bb(send), tb = await bb(ta(p))
    expect(Math.abs(p1.x - p0.x)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(m1.x - m0.x)).toBeLessThanOrEqual(0.5)
    expect(sb.x).toBeGreaterThanOrEqual(tb.x + tb.width - 0.5)
    expect(sb.x + sb.width).toBeLessThanOrEqual(m1.x + 0.5)
    for (const [a, b] of [[p1, tb], [tb, sb], [sb, m1]]) expect(overlaps(a, b)).toBe(false)
    // emptied again: the send button goes, the + and the mic stay
    await ta(p).fill('')
    await expect(send).toHaveCount(0)
    const p2 = await bb(plus(p)), m2 = await bb(mic(p))
    expect(Math.abs(p2.x - p0.x)).toBeLessThanOrEqual(0.5)
    expect(Math.abs(m2.x - m0.x)).toBeLessThanOrEqual(0.5)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})
