// 작업 기록 — 브라우저 작업 카드 아래 접힌 「작업 기록」(components/RunJournal.vue): 서버가 남긴 그 작업의 기록(GET /api/journal?task=<카드 id>,
// server lib/runJournal.js)을 한 행 한 줄로 — 포스트모템. 2026-12-01 휴대폰: NotebookLM 작업이 몇 분째 「페이지 읽는 중」인데 어디서 멈췄는지 알 길이
// 없었다 — 「시스템 내에도 뭔가 로그를 남겨서 포스트모템이 가능하도록 해봐」.
//   F-RJ-01 PC: 펼치면 그 카드의 기록이 읽을 수 있는 줄로 — 동작(모델 · 동작 시간) · 멈춤 · 되풀이 · 물음 · 답(기다린 시간) · 토큰 거절 · 끝(총 시간 · 동작 수),
//           모르는 종류는 종류와 key=value, 시각은 그 PC 의 HH:MM:SS
//   F-RJ-02 「기록 복사」 → 클립보드에 한 행 한 줄(ISO 시각 · 출처/종류 · 줄 · 원자료 JSON), 맨 위에 카드 id
//   F-RJ-03 기록이 없으면 「기록이 없어요」(복사 단추 없음), 요청이 실패하면 오류 줄
//   F-RJ-04 휴대폰 390: 긴 주소 · 긴 까닭도 감겨 가로로 넘치지 않음
//   F-RJ-05 실행 중이면 5초마다 since=<마지막 행 시각>으로 다시 물어 덧붙이고, 접으면 그친다 · 작업이 끝나면 한 번 처음부터 읽고 그친다
//   F-RJ-06 결과 메시지의 「자세히」 안에도 같은 기록(content.taskId)
//   F-RJ-07 영어 화면: 단추와 줄이 영어
// /api/journal 은 page.route 로 고정한다(서버의 기록 표는 다른 시험 — server/test). 자기 스택(lib/localStack.js: 회사 runjournal-ui 의 BFF + Vite,
// 8881 · 5281 부터 빈 포트)을 띄우고 지운다. 모델은 부르지 않는다. 사람은 지어낸 이름(윤서아).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/run-journal.spec.js
// 화면 사진: RJ_SHOTS(없으면 시험의 출력 폴더).
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack } from '../../lib/localStack.js'
import { PNG } from '../../lib/seed.js'

test.describe.configure({ mode: 'serial' })
const NOWHERE = 'http://127.0.0.1:9'
const DESK = { viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const shot = PNG(640, 400, [40, 120, 200]).toString('base64')
const steps = [{ text: '노트북 열기', done: true }, { text: '오디오 개요 만들기', done: false }]
const card = (state) => ({ title: 'NotebookLM 오디오 개요 만들기', goal: 'g', steps, state, shot })
let S, P

// a NotebookLM task's record (fictional): 2026-12-01 14:12:00 KST onwards
const T0 = Date.parse('2026-12-01T05:12:00.000Z')
const at = (s) => new Date(T0 + s * 1000).toISOString()
const rowsOf = (task) => [
  { at: at(0), source: 'agent', kind: 'browser_task', task_id: task, data: { attended: true, how: 'asked', sites: 1, skill: 'notebooklm', host: 'notebooklm.google.com' } },
  { at: at(1), source: 'browser', kind: 'start', task_id: task, data: { where: 'server', title: 'NotebookLM 오디오 개요 만들기', steps: 4, plan_ms: 2100, url: 'https://notebooklm.google.com/', skill: 'notebooklm', files: 0 } },
  { at: at(9), source: 'browser', kind: 'act', task_id: task, data: { n: 3, tool: 'click', target: 'view_headline', host: 'notebooklm.google.com', page: 'NotebookLM', ms: { snap: 300, judge: 0, shot: 200, llm: 4200, act: 800 } } },
  { at: at(30), source: 'browser', kind: 'stall', task_id: task, data: { what: '페이지 읽기', for_ms: 25000 } },
  { at: at(48), source: 'browser', kind: 'stuck', task_id: task, data: { how: 'same_screen', tries: 4, site: 'notebooklm.google.com', last: "click 'view_headline'", waits: 1 } },
  { at: at(49), source: 'browser', kind: 'ask', task_id: task, data: { need: 'stuck', card: 'm1', reason: '같은 화면에서 4번 해 봤지만 화면이 바뀌지 않았어요' } },
  { at: at(114), source: 'browser', kind: 'answer', task_id: task, data: { need: 'stuck', waited_ms: 65000, value: '목록 말고 첫 노트북을 열어 줘' } },
  { at: at(200), source: 'mcp', kind: 'refused_token', task_id: task, conv: 'conv-rj-1', data: { path: '/mcp/browser', left_s: -42 } },
  { at: at(230), source: 'browser', kind: 'walls', task_id: task, data: { site: 'accounts.google.com', n: 2 } },
  { at: at(240), source: 'browser', kind: 'end', task_id: task, data: { state: 'done', ms: 239000, turns: 24, avg_ms: 7900, llm: 18 } },
]
const KO = [
  '에이전트가 맡긴 작업 · 사람이 지켜봄 · notebooklm.google.com',
  '시작 · 서버 브라우저 · 「NotebookLM 오디오 개요 만들기」 · 계획 4단계 (2.1s) · notebooklm.google.com · 스킬 notebooklm',
  "3번째 동작 · click 'view_headline' · notebooklm.google.com · 모델 4.2s · 동작 0.8s",
  '움직임 없음 · 페이지 읽기 · 25s 동안',
  "같은 화면에서 되풀이해 멈춤 (마지막: click 'view_headline') · 4번 시도 · notebooklm.google.com",
  '사람에게 물음 · 같은 화면에서 멈춤 · 같은 화면에서 4번 해 봤지만 화면이 바뀌지 않았어요',
  '답을 받음 · 「목록 말고 첫 노트북을 열어 줘」 · 1분 5초 기다림',
  '로그인 토큰 거절 · 만료 42s 후 · /mcp/browser',
  'walls · site=accounts.google.com n=2',
  '끝 · 완료 · 총 3분 59초 · 동작 24번 · 평균 7.9s',
]
const TIMES = ['14:12:00', '14:12:01', '14:12:09', '14:12:30', '14:12:48', '14:12:49', '14:13:54', '14:15:20', '14:15:50', '14:16:00']

test.beforeAll(async () => {
  test.setTimeout(240_000)
  S = await startStack({ tenant: 'runjournal-ui', apiFrom: 8881, webFrom: 5281, env: { PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: NOWHERE } })
  P = await S.person('pro-rt-runjournal-ui-a@uengine.org', '윤서아')
  await S.join(P)
})
test.afterAll(async () => {
  if (S) {
    if (P) await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P.id]).catch(() => {})
    await S.stop()
  }
})

// her main chat with just these messages → the rows as saved
async function seed(list, { clear = true } = {}) {
  let [t] = await S.q(`select id from pro_threads where user_id=$1 and kind='chat' order by created_at limit 1`, [P.id])
  if (!t) [t] = await S.q(`insert into pro_threads (user_id, kind, title) values ($1, 'chat', '채팅') returning id`, [P.id])
  if (clear) await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P.id])
  const out = []
  let ts = Date.now() - list.length * 1000
  for (const m of list) {
    const [row] = await S.q(`insert into pro_messages (thread_id, role, kind, content, created_at) values ($1, $2, $3, $4, to_timestamp($5 / 1000.0)) returning *`,
      [t.id, m.role || 'agent', m.kind, m.content, ts += 1000])
    out.push(row)
  }
  return out
}
async function open(browser, opts, { lang = 'ko', theme = 'light', clipboard = false } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  if (clipboard) await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: S.web })
  await ctx.addInitScript(([s, l, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', l)
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(P.session), lang, theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
// GET /api/journal answered here: answer(url) → {status, body}; every request kept
async function journal(p, answer) {
  const seen = []
  await p.route('**/api/journal?**', async (route) => {
    const u = new URL(route.request().url())
    seen.push({ task: u.searchParams.get('task'), since: u.searchParams.get('since'), at: Date.now() })
    const r = await answer(u)
    await route.fulfill({ status: r.status || 200, contentType: 'application/json', body: JSON.stringify(r.body) })
  })
  return seen
}
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 2000)),
]))
async function photo(p, testInfo, name) {
  const dir = process.env.RJ_SHOTS || testInfo.outputDir
  fs.mkdirSync(dir, { recursive: true })
  await calm(p)
  await p.waitForTimeout(200)
  const file = path.join(dir, `${name}.png`)
  await p.screenshot({ path: file })
  await testInfo.attach(name, { path: file, contentType: 'image/png' })
}
// the page's own store (pinia 'app'): what an SSE event does
const emit = (p, type, data) => p.evaluate(([t, d]) => document.querySelector('#app').__vue_app__.config.globalProperties.$pinia._s.get('app').onEvent(t, d), [type, data])
const lines = (box) => box.locator('[data-testid="run-journal-row"] .ln')

test('F-RJ-01 PC: 「작업 기록」을 펼치면 그 작업의 기록이 읽을 수 있는 줄로 — 동작 · 멈춤 · 물음 · 답 · 끝, 시각은 HH:MM:SS', async ({ browser }, testInfo) => {
  const [, task] = await seed([{ role: 'user', kind: 'text', content: { text: 'NotebookLM 에서 오디오 개요 만들어 줘' } }, { kind: 'task', content: card('done') }])
  const p = await open(browser, DESK)
  const seen = await journal(p, () => ({ body: { rows: rowsOf(task.id) } }))
  await p.goto('/chat')
  const row = p.locator(`.row[data-id="${task.id}"]`)
  const rj = row.getByTestId('run-journal')
  await expect(rj.getByTestId('run-journal-toggle')).toHaveText(/^작업 기록/, { timeout: 20_000 })
  // folded: nothing asked yet
  await expect(rj.getByTestId('run-journal-body')).toHaveCount(0)
  expect(seen).toEqual([])
  await rj.getByTestId('run-journal-toggle').click()
  await expect(rj.getByTestId('run-journal-toggle')).toHaveAttribute('aria-expanded', 'true')
  await expect(lines(rj)).toHaveText(KO)
  await expect(rj.locator('[data-testid="run-journal-row"] time')).toHaveText(TIMES)
  await expect(rj.getByTestId('run-journal-count')).toHaveText('10줄')
  expect(seen).toHaveLength(1)
  expect(seen[0]).toMatchObject({ task: task.id, since: null })
  // what went wrong stands out; a routine action is quiet
  const tones = await rj.locator('[data-testid="run-journal-row"]').evaluateAll((li) => li.map((x) => `${x.dataset.kind}:${x.className}`))
  expect(tones).toEqual(['browser_task:ev', 'start:ev', 'act:quiet', 'stall:ev', 'stuck:bad', 'ask:ev', 'answer:ev', 'refused_token:bad', 'walls:ev', 'end:ev'])
  await rj.scrollIntoViewIfNeeded()
  await photo(p, testInfo, 'f-rj-01-desk')
  // a finished task is not asked again
  await p.waitForTimeout(6000)
  expect(seen).toHaveLength(1)
  // folded again
  await rj.getByTestId('run-journal-toggle').click()
  await expect(rj.getByTestId('run-journal-body')).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-RJ-02 「기록 복사」 → 클립보드에 한 행 한 줄(ISO 시각 · 출처/종류 · 줄 · 원자료 JSON)', async ({ browser }) => {
  const [task] = await seed([{ kind: 'task', content: card('needs_review') }])
  const p = await open(browser, DESK, { clipboard: true })
  const rows = rowsOf(task.id)
  await journal(p, () => ({ body: { rows } }))
  await p.goto('/chat')
  const rj = p.locator(`.row[data-id="${task.id}"]`).getByTestId('run-journal')
  await rj.getByTestId('run-journal-toggle').click({ timeout: 20_000 })
  await expect(lines(rj)).toHaveCount(rows.length)
  const btn = rj.getByTestId('run-journal-copy')
  await expect(btn).toHaveText('기록 복사')
  await btn.click()
  await expect(btn).toHaveText('복사했어요')
  const text = await p.evaluate(() => navigator.clipboard.readText())
  const got = text.split('\n')
  expect(got).toHaveLength(rows.length + 1)
  expect(got[0]).toMatch(new RegExp(`^# run journal · task=${task.id} · ${rows.length} rows · copied \\d{4}-\\d\\d-\\d\\dT`))
  rows.forEach((r, i) => {
    const line = got[i + 1]
    expect(line.startsWith(`${r.at}  ${r.source}/${r.kind}  ${KO[i]}  `)).toBe(true)
    expect(line.endsWith(JSON.stringify(r.data))).toBe(true)
  })
  expect(got[8]).toContain('  conv=conv-rj-1  ')
  expect(got[3]).toBe(`${rows[2].at}  browser/act  ${KO[2]}  {"n":3,"tool":"click","target":"view_headline","host":"notebooklm.google.com","page":"NotebookLM","ms":{"snap":300,"judge":0,"shot":200,"llm":4200,"act":800}}`)
  // the label comes back
  await expect(btn).toHaveText('기록 복사', { timeout: 5000 })
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-RJ-03 기록이 없으면 「기록이 없어요」(복사 단추 없음) · 요청이 실패하면 오류 줄', async ({ browser }, testInfo) => {
  const [task] = await seed([{ kind: 'task', content: card('done') }])
  const p = await open(browser, DESK)
  let fail = false
  await journal(p, () => (fail ? { status: 500, body: { error: 'journal unavailable' } } : { body: { rows: [] } }))
  await p.goto('/chat')
  const rj = p.locator(`.row[data-id="${task.id}"]`).getByTestId('run-journal')
  await rj.getByTestId('run-journal-toggle').click({ timeout: 20_000 })
  await expect(rj.getByTestId('run-journal-empty')).toHaveText('기록이 없어요')
  await expect(rj.getByTestId('run-journal-copy')).toHaveCount(0)
  await expect(rj.getByTestId('run-journal-error')).toHaveCount(0)
  await photo(p, testInfo, 'f-rj-03-empty')
  // folded and opened again while the server cannot read it
  await rj.getByTestId('run-journal-toggle').click()
  fail = true
  await rj.getByTestId('run-journal-toggle').click()
  await expect(rj.getByTestId('run-journal-error')).toHaveText('기록을 불러오지 못했어요 · journal unavailable')
  await expect(rj.getByTestId('run-journal-empty')).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-RJ-04 휴대폰 390: 긴 주소 · 긴 까닭도 감겨 가로로 넘치지 않는다', async ({ browser }, testInfo) => {
  const [task] = await seed([{ kind: 'task', content: card('needs_review') }])
  const long = 'https://notebooklm.google.com/notebook/7f3c2a1e-4b9d-4c11-9a8e-2f6b1d0c5e77/audio-overview?authuser=0&pli=1&hl=ko&source=chat-task-run-journal'
  const rows = [...rowsOf(task.id).slice(0, 3),
    { at: at(60), source: 'browser', kind: 'act', task_id: task.id, data: { n: 4, tool: 'goto', host: 'notebooklm.google.com', url: long, ms: { snap: 900, judge: 1200, shot: 400, llm: 6300, act: 2100 }, out: 'error: navigation timeout of 30000 ms exceeded while waiting for the page to settle' } },
    ...rowsOf(task.id).slice(3),
    { at: at(241), source: 'browser', kind: 'end', task_id: task.id, data: { state: 'needs_review', need: 'stuck', ms: 241000, turns: 25, avg_ms: 8100, reason: '같은 화면에서 4번 해 봤지만 화면이 바뀌지 않아 멈췄어요. 카드의 「직접 제어」로 다음 화면까지 넘긴 뒤 「제어 돌려주기」를 누르면 이어서 해요.' } }]
  const p = await open(browser, PHONE)
  await journal(p, () => ({ body: { rows } }))
  await p.goto('/chat')
  const chat = p.locator('button, a').filter({ hasText: /^채팅$/ }).first()
  if (await chat.isVisible().catch(() => false)) await chat.click()
  const rj = p.locator(`.row[data-id="${task.id}"]`).getByTestId('run-journal')
  await rj.getByTestId('run-journal-toggle').click({ timeout: 20_000 })
  await expect(lines(rj)).toHaveCount(rows.length)
  await expect(lines(rj).nth(3)).toContainText('4번째 동작 · goto https://notebooklm.google.com/notebook/')
  await expect(lines(rj).nth(3)).toContainText('화면 1.3s · 판단 1.2s · 모델 6.3s · 동작 2.1s · error: navigation timeout')
  await expect(lines(rj).last()).toContainText('끝 · 확인 필요 (같은 화면에서 멈춤) · 총 4분 1초 · 동작 25번 · 평균 8.1s · 같은 화면에서 4번')
  await rj.scrollIntoViewIfNeeded()
  // nothing wider than the phone: the page, the chat column, the box and every line
  const over = await p.evaluate(() => {
    const m = document.querySelector('.msgs')
    return { doc: document.documentElement.scrollWidth - window.innerWidth, msgs: m ? m.scrollWidth - m.clientWidth : 0 }
  })
  expect(over.doc).toBeLessThanOrEqual(0)
  expect(over.msgs).toBeLessThanOrEqual(0)
  for (const loc of [rj.getByTestId('run-journal-body'), rj.getByTestId('run-journal-copy'), ...(await rj.locator('[data-testid="run-journal-row"]').all())]) {
    const b = await loc.boundingBox()
    expect(b.x).toBeGreaterThanOrEqual(0)
    expect(b.x + b.width).toBeLessThanOrEqual(390.5)
  }
  // the long address wraps (more than one line high), never cut
  const goto = await lines(rj).nth(3).boundingBox()
  expect(goto.height).toBeGreaterThan(30)
  // a task that has ended reads from its start; the list scrolls inside the card (the page does not grow with it)
  const list = rj.getByTestId('run-journal-list')
  expect(await list.evaluate((el) => [el.scrollTop, el.scrollHeight > el.clientHeight])).toEqual([0, true])
  await photo(p, testInfo, 'f-rj-04-phone')
  // scrolled to its end: the last rows in sight
  await list.evaluate((el) => { el.scrollTop = el.scrollHeight })
  await photo(p, testInfo, 'f-rj-04-phone-end')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-RJ-05 실행 중: 5초마다 since=<마지막 행 시각>으로 덧붙이고, 접으면 그친다 · 끝나면 한 번 처음부터 읽고 그친다', async ({ browser }, testInfo) => {
  test.setTimeout(120_000)
  const [task] = await seed([{ kind: 'task', content: card('running') }])
  const all = rowsOf(task.id)
  const first = all.slice(0, 3)
  const later = all[3]
  const p = await open(browser, DESK, { theme: 'dark' })
  let gave = false
  const seen = await journal(p, (u) => {
    const since = u.searchParams.get('since')
    if (!since) return { body: { rows: gave ? [...first, later] : first } }
    // what came after `since` — the stall row, once
    if (!gave && since === first.at(-1).at) { gave = true; return { body: { rows: [later] } } }
    return { body: { rows: [] } }
  })
  await p.goto('/chat')
  const rj = p.locator(`.row[data-id="${task.id}"]`).getByTestId('run-journal')
  await rj.getByTestId('run-journal-toggle').click({ timeout: 20_000 })
  await expect(lines(rj)).toHaveText(KO.slice(0, 3))
  // about five seconds on: asked again for what came after the last row, and it is added below
  await expect(lines(rj)).toHaveText(KO.slice(0, 4), { timeout: 9000 })
  expect(seen[0].since).toBeNull()
  expect(seen[1]).toMatchObject({ task: task.id, since: first.at(-1).at })
  expect(seen[1].at - seen[0].at).toBeGreaterThanOrEqual(4500)
  await expect.poll(() => seen.length, { timeout: 9000 }).toBeGreaterThanOrEqual(3)
  expect(seen[2].since).toBe(later.at)
  await expect(lines(rj)).toHaveCount(4)
  await photo(p, testInfo, 'f-rj-05-running-dark')
  // folded: no more asking
  await rj.getByTestId('run-journal-toggle').click()
  const n = seen.length
  await p.waitForTimeout(6500)
  expect(seen.length).toBe(n)
  // open again, then the task ends: read once more from the start, then quiet
  await rj.getByTestId('run-journal-toggle').click()
  await expect(lines(rj)).toHaveCount(4)
  await expect.poll(() => seen.length).toBe(n + 1)
  const [msg] = await S.q('select * from pro_messages where id=$1', [task.id])
  await emit(p, 'message', { ...msg, content: { ...msg.content, state: 'done' } })
  await expect.poll(() => seen.length, { timeout: 5000 }).toBe(n + 2)
  expect(seen.at(-1).since).toBeNull()
  await p.waitForTimeout(6500)
  expect(seen.length).toBe(n + 2)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-RJ-06 결과 메시지의 「자세히」 안에도 그 작업의 기록(content.taskId)', async ({ browser }) => {
  const [task] = await seed([{ kind: 'task', content: card('done') }])
  const [result] = await seed([{ kind: 'text', content: { text: '오디오 개요를 만들었어요.', taskId: task.id, did: [{ text: '노트북 열기' }, { text: '오디오 개요 만들기' }] } }], { clear: false })
  const p = await open(browser, DESK)
  const seen = await journal(p, (u) => ({ body: { rows: u.searchParams.get('task') === task.id ? rowsOf(task.id) : [] } }))
  await p.goto('/chat')
  const row = p.locator(`.row[data-id="${result.id}"]`)
  await row.getByTestId('task-detail-toggle').click({ timeout: 20_000 })
  const rj = row.getByTestId('task-detail').getByTestId('run-journal')
  await rj.getByTestId('run-journal-toggle').click()
  await expect(lines(rj)).toHaveText(KO)
  expect(seen.map((s) => s.task)).toEqual([task.id])
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-RJ-07 영어 화면: 단추와 줄이 영어', async ({ browser }, testInfo) => {
  const [task] = await seed([{ kind: 'task', content: card('done') }])
  const p = await open(browser, DESK, { lang: 'en' })
  await journal(p, () => ({ body: { rows: rowsOf(task.id) } }))
  await p.goto('/chat')
  const rj = p.locator(`.row[data-id="${task.id}"]`).getByTestId('run-journal')
  await expect(rj.getByTestId('run-journal-toggle')).toHaveText(/^Run log/, { timeout: 20_000 })
  await rj.getByTestId('run-journal-toggle').click()
  await expect(rj.getByTestId('run-journal-copy')).toHaveText('Copy log')
  await expect(rj.getByTestId('run-journal-count')).toHaveText('10 lines')
  await expect(lines(rj).nth(2)).toHaveText("Action 3 · click 'view_headline' · notebooklm.google.com · model 4.2s · act 0.8s")
  await expect(lines(rj).nth(4)).toHaveText("Stopped — same screen again and again (last: click 'view_headline') · 4 tries · notebooklm.google.com")
  await expect(lines(rj).nth(5)).toHaveText('Asked you · stuck on the same screen · 같은 화면에서 4번 해 봤지만 화면이 바뀌지 않았어요')
  await expect(lines(rj).nth(6)).toHaveText('Got the answer · "목록 말고 첫 노트북을 열어 줘" · waited 1m 5s')
  await expect(lines(rj).nth(7)).toHaveText('Sign-in token refused · 42s after expiry · /mcp/browser')
  await expect(lines(rj).nth(9)).toHaveText('Ended · done · total 3m 59s · 24 actions · avg 7.9s')
  await rj.scrollIntoViewIfNeeded()
  await photo(p, testInfo, 'f-rj-07-english')
  expect(p.errors).toEqual([])
  await p.context().close()
  // (back to Korean for her)
  await S.api(P.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {})
})
