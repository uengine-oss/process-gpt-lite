// 끝까지 하지 못한 브라우저 작업의 카드와, 두 브라우저 사이를 오가는 단추(변경 browser-finish-across-pc — 2026-12-28 녹화: 내 PC 에서 페이지만 열고
// 「열람 가능」이라며 ✓ 로 끝난 작업). 스펙 browser-handoff.
//   F-BFP-01 PC 1280 · 영어: 남은 일이 있는 채 끝난 카드 — 「남은 일 있음 · …」(✓ 가 아니다), 남은 일 · 이어서 할 수 있는 방법, 「이어서 하기」 → 「이어서 해 줘: …」
//   F-BFP-02 휴대폰 390 · 밤 테마: 같은 카드가 넘치지 않는다 · 로그인에 막혀 끝난 카드에도 목록(단추는 「다시 시도」) · 옛 카드(목록 없음)는 그대로
//   F-BFP-03 서버 브라우저에서 로그인 · 사람 확인을 기다리는 카드: 받을 PC 가 있으면(pcCan) 「내 PC에서 이어서」 → { to: 'pc' }, 못 옮기면 그 말.
//           받을 PC 가 없거나 다른 까닭으로 기다리면 단추가 없다. 확장 화면에도 있다
//   F-BFP-04 내 PC 에서 로그인을 기다리는 카드: 「서버에서 이어서」 → { to: 'server' }
//   F-BFP-05 서버에서 막혀 저절로 옮긴 카드의 표시, 사람이 골라 옮긴 카드에는 「막혀」가 없다, 앱이 옛것이면 지금 쓰는 업데이트 안내
//   F-BFP-06 「작업 기록」: 옮김 · 옮기지 못함 · 그대로 남은 까닭 · PDF 실패 · 마치기 전 확인의 막힘과 남은 일(한국어 · 영어)
// 카드는 DB 에 넣고(지어낸 회사 · 사람), 단추가 보내는 것과 기록은 page.route 로 받는다. 모델은 부르지 않는다. 자기 스택(lib/localStack.js)을 띄우고 지운다.
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/browser-finish-across-pc.spec.js
// 사진: openspec/specs/browser-handoff/e2e/results/bfap*.png (BFAP_SHOTS=<폴더> 로 바꿈)
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.use({ channel: 'chromium', trace: 'off', video: 'off' })
test.describe.configure({ mode: 'serial' })
const SHOTS = process.env.BFAP_SHOTS || path.join(REPO, 'openspec/specs/browser-handoff/e2e/results')
const NOWHERE = 'http://127.0.0.1:9'
const DESK = { viewport: { width: 1280, height: 900 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const TITLE = '가나정밀 안내서를 NotebookLM에 넣기'
const LEFT = ['가나정밀 설비 안내서 페이지를 PDF로 저장하기', 'NotebookLM에 그 파일을 소스로 넣기']
const WAYS = ['PC 앱을 0.2.14 버전으로 올리면 이 PC에서 페이지를 PDF로 저장할 수 있어요.', '그 페이지를 직접 PDF로 저장해 이 방에 올려 주면 그 파일로 이어서 해요.']
const steps = [{ text: '안내서 페이지 열기', done: true }, { text: 'PDF로 저장', done: false }, { text: 'NotebookLM에 넣기', done: false }]
const MAC = { kind: 'local', device: '가나 맥', deviceId: 'dev-1' }
const FROM_SERVER = { ...MAC, from: 'server' }
let S, P, shot

const task = (more) => ({ role: 'agent', kind: 'task', content: { title: TITLE, goal: 'g', url: 'https://docs.gana.example/guide', site: 'docs.gana.example', steps, shot, ...more } })
const user = (text) => ({ role: 'user', kind: 'text', content: { text } })
const leftCard = (more = {}) => task({ state: 'needs_review', need: 'left', reason: '이 브라우저나 사이트에서 막혀 끝까지 하지 못했어요.', summary: '로그인 없이 볼 수 있는 페이지예요.', left: LEFT, ways: WAYS, where: { kind: 'server' }, ...more })
const waiting = (more = {}) => task({ state: 'needs_input', need: 'login', reason: '안내서 페이지가 로그인을 물어요. 「직접 로그인」을 눌러 로그인하면 이어서 해요.', where: { kind: 'server' }, ...more })

test.beforeAll(async ({ browser }) => {
  test.setTimeout(240_000)
  // (what the task's screen shows: a made-up page)
  const pg = await browser.newPage({ viewport: { width: 1280, height: 800 } })
  await pg.setContent(`<body style="margin:0;font:18px/1.7 system-ui;color:#223"><header style="background:#17406d;color:#fff;padding:26px 60px;font-size:26px">가나정밀 설비 안내서</header>
    <main style="padding:36px 60px;max-width:900px"><h1>CNC 3호기 점검 순서</h1><p>아침마다 절삭유와 공기압을 확인합니다. 이상이 있으면 생산팀에 알립니다.</p><h2>1. 전원을 켜기 전</h2><p>문이 닫혔는지, 공구가 제자리에 있는지 봅니다.</p></main>`)
  shot = (await pg.screenshot({ type: 'jpeg', quality: 70 })).toString('base64')
  await pg.close()
  S = await startStack({ tenant: 'finishacross-ui', apiFrom: 26883, webFrom: 26886, env: { PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: 'bolt://127.0.0.1:9' } })
  P = await S.person('pro-rt-finishacross-ui-a@uengine.org', '윤가람')
  await S.join(P)
})
test.afterAll(async () => {
  if (!S) return
  if (P) {
    await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [P.id]).catch(() => {})
    await S.q(`delete from pro_threads where user_id=$1`, [P.id]).catch(() => {})
  }
  await S.stop()
})

// a room of its own with these messages → their rows
async function seed(...list) {
  const [t] = await S.q(`insert into pro_threads(user_id, kind, title) values ($1,'project','설비 안내서 정리') returning id`, [P.id])
  const out = []
  let ts = Date.now() - list.length * 1000
  for (const m of list) out.push((await S.q(`insert into pro_messages (thread_id, role, kind, content, created_at) values ($1,$2,$3,$4,to_timestamp($5 / 1000.0)) returning id`, [t.id, m.role, m.kind, m.content, ts += 1000]))[0].id)
  return { room: t.id, ids: out }
}
async function open(browser, opts, room, { lang = 'ko', theme = 'light', ok = true } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, ...(theme === 'dark' ? { colorScheme: 'dark' } : {}) })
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
  p.sent = []
  await p.route(/\/api\/browser\/(show|route|resume|cancel)$/, (r) => {
    p.sent.push([r.request().url().split('/').pop(), r.request().postDataJSON()])
    return r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok }) })
  })
  // (no model here: what is said in the room is kept and answered at once)
  p.said = []
  await p.route(`**/api/threads/${room}/messages`, (r) => {
    if (r.request().method() !== 'POST') return r.continue()
    p.said.push(r.request().postDataJSON().text)
    return r.fulfill({ status: 200, headers: { 'Content-Type': 'text/event-stream' }, body: 'event: done\ndata: {}\n\n' })
  })
  await p.goto(`/projects/${room}`)
  return p
}
const cardOf = (p, id) => p.locator(`.row[data-id="${id}"]`)
const buttons = (card) => card.locator('.ask .acts button')
async function photo(p, name, el) {
  fs.mkdirSync(SHOTS, { recursive: true })
  // (its end above the composer, which floats over the list)
  if (el) await el.evaluate((n) => { n.style.scrollMarginBottom = '130px'; n.scrollIntoView({ block: 'end' }) })
  await p.waitForTimeout(700)
  await p.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
// nothing of the card sticks out of it, and the page does not scroll sideways
async function fits(p, card) {
  expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  expect(await card.locator('.ask').evaluate((box) => {
    const b = box.getBoundingClientRect()
    return [...box.querySelectorAll('button, li, p, small')].filter((n) => { const r = n.getBoundingClientRect(); return r.left < b.left - 1 || r.right > b.right + 1 || n.scrollWidth > n.clientWidth + 1 }).map((n) => n.textContent)
  })).toEqual([])
}

test('F-BFP-01 남은 일이 있는 채 끝난 카드: 「남은 일 있음」, 남은 일과 이어서 할 수 있는 방법, 「이어서 하기」 → 「이어서 해 줘: …」', async ({ browser }) => {
  const { room, ids } = await seed(user('이 안내서를 NotebookLM에 넣어 줘'), leftCard())
  const p = await open(browser, DESK, room)
  const card = cardOf(p, ids[1])
  await expect(card.locator('.ctl .tt')).toHaveText(`남은 일 있음 · ${TITLE}`, { timeout: 20_000 })
  await expect(card.locator('.ctl .title')).toHaveClass(/review/) // the alert pill, not the finished one with ✓
  await expect(card.getByTestId('task-pill')).toHaveCount(0)
  await expect(card.getByTestId('task-reason')).toHaveText('이 브라우저나 사이트에서 막혀 끝까지 하지 못했어요.')
  await expect(card.getByTestId('task-left').locator('small')).toHaveText('남은 일')
  await expect(card.getByTestId('task-left').locator('li')).toHaveText(LEFT)
  await expect(card.getByTestId('task-ways').locator('small')).toHaveText('이어서 할 수 있는 방법')
  await expect(card.getByTestId('task-ways').locator('li')).toHaveText(WAYS)
  await expect(buttons(card)).toHaveText(['이어서 하기'])
  await fits(p, card)
  await photo(p, 'bfap01-left-1280', card)
  await card.getByTestId('task-go-on').click()
  await expect.poll(() => p.said).toEqual([`이어서 해 줘: ${TITLE}`])
  expect(p.errors).toEqual([])
  await p.context().close()

  const e = await open(browser, DESK, room, { lang: 'en' })
  const en = cardOf(e, ids[1])
  await expect(en.locator('.ctl .tt')).toHaveText(`Not finished · ${TITLE}`, { timeout: 20_000 })
  await expect(en.getByTestId('task-reason')).toHaveText('This browser or the site did not let me finish.')
  await expect(en.getByTestId('task-left').locator('small')).toHaveText('Still to do')
  await expect(en.getByTestId('task-ways').locator('small')).toHaveText('Ways to go on')
  await expect(en.getByTestId('task-ways').locator('li')).toHaveText(['Update the desktop app to 0.2.14: it can save a page as a PDF on this PC.', 'Save the page as a PDF yourself and put it in this room: I go on with that file.'])
  await expect(buttons(en)).toHaveText(['Continue'])
  await photo(e, 'bfap01-left-en-1280', en)
  await en.getByTestId('task-go-on').click()
  await expect.poll(() => e.said).toEqual([`Continue: ${TITLE}`])
  await e.context().close()
})

test('F-BFP-02 휴대폰 · 밤 테마: 넘치지 않는다 · 로그인에 막혀 끝난 카드에도 목록 · 옛 카드는 그대로', async ({ browser }) => {
  const { room, ids } = await seed(user('이 안내서를 NotebookLM에 넣어 줘'),
    task({ state: 'needs_review', need: 'other', reason: '확인이 필요해요.', where: { kind: 'server' } }),
    task({ state: 'needs_review', need: 'login', reason: '로그인을 기다리다 끝났어요.', where: { kind: 'server' }, left: LEFT, ways: ['「내 PC 브라우저로 이어서 해 줘」라고 말하면 내 PC에서 이어서 해요.'] }),
    leftCard({ where: MAC, pcKept: true, left: [...LEFT, 'https://docs.gana.example/guide/cnc-3/very-long-address-that-never-breaks-by-itself/2026-12-28/index.html 의 표 옮기기'] }))
  const p = await open(browser, PHONE, room)
  const old = cardOf(p, ids[1]), login = cardOf(p, ids[2]), left = cardOf(p, ids[3])
  await expect(left.locator('.ctl .tt')).toHaveText(`남은 일 있음 · ${TITLE}`, { timeout: 20_000 })
  await expect(buttons(left)).toHaveText(['이어서 하기', '이 PC에서 보기'])
  await expect(old.getByTestId('task-left')).toHaveCount(0)
  await expect(old.getByTestId('task-ways')).toHaveCount(0)
  await expect(buttons(old)).toHaveText(['다시 시도'])
  await expect(login.locator('.ctl .tt')).toHaveText('로그인 필요 · docs.gana.example')
  await expect(login.getByTestId('task-left').locator('li')).toHaveText(LEFT)
  await expect(login.getByTestId('task-ways').locator('li')).toHaveCount(1)
  await expect(buttons(login)).toHaveText(['다시 시도'])
  await fits(p, left)
  await fits(p, login)
  await photo(p, 'bfap02-left-390', left)
  expect(p.errors).toEqual([])
  await p.context().close()
  const n = await open(browser, PHONE, room, { theme: 'dark' })
  await expect(cardOf(n, ids[3]).getByTestId('task-left')).toBeVisible({ timeout: 20_000 })
  await photo(n, 'bfap02-left-390-dark', cardOf(n, ids[3]))
  await n.context().close()
})

test('F-BFP-03 서버에서 로그인 · 사람 확인을 기다리는 카드: 받을 PC 가 있으면 「내 PC에서 이어서」, 못 옮기면 그렇게 말한다', async ({ browser }) => {
  const { room, ids } = await seed(user('이 안내서를 NotebookLM에 넣어 줘'),
    waiting(), // no PC takes it
    task({ state: 'needs_input', need: 'choice', reason: '어느 노트북에 넣을까요?', where: { kind: 'server' }, pcCan: '가나 맥' }), // not a wall
    waiting({ need: 'captcha', reason: '사람인지 확인하는 화면이에요.', pcCan: '가나 맥' }),
    waiting({ pcCan: '가나 맥' }))
  const p = await open(browser, PHONE, room)
  const card = cardOf(p, ids[4])
  await expect(buttons(card)).toHaveText(['직접 로그인', '내 PC에서 이어서', '멈추기'], { timeout: 20_000 })
  await expect(buttons(cardOf(p, ids[3]))).toHaveText(['직접 확인', '내 PC에서 이어서', '멈추기'])
  await expect(buttons(cardOf(p, ids[1]))).toHaveText(['직접 로그인', '멈추기'])
  await expect(cardOf(p, ids[2]).getByTestId('task-go-pc')).toHaveCount(0)
  await fits(p, card)
  await photo(p, 'bfap03-wait-server-390', card)
  await card.getByTestId('task-go-pc').click()
  await expect.poll(() => p.sent).toEqual([['route', { taskId: ids[4], to: 'pc' }]])
  await expect(card.getByTestId('task-pc-error')).toHaveCount(0)
  // the full view has it too
  await card.locator('.attn').click()
  await p.locator('.handoff').getByTestId('task-move-pc').click()
  await expect.poll(() => p.sent.length).toBe(2)
  expect(p.sent[1]).toEqual(['route', { taskId: ids[4], to: 'pc' }])
  expect(p.errors).toEqual([])
  await p.context().close()
  // the server says it cannot
  const no = await open(browser, PHONE, room, { ok: false, theme: 'dark' })
  const same = cardOf(no, ids[4])
  await same.getByTestId('task-go-pc').click({ timeout: 20_000 })
  await expect(same.getByTestId('task-pc-error')).toHaveText('내 PC로 옮기지 못했어요. PC 앱이 켜져 있는지, 그 PC에서 다른 브라우저 작업 중인지 확인해 주세요.')
  await fits(no, same)
  await photo(no, 'bfap03-wait-server-failed-390-dark', same)
  await same.locator('.attn').click()
  await no.locator('.handoff').getByTestId('task-move-pc').click()
  await expect(no.locator('.handoff').getByTestId('task-move-error')).toContainText('내 PC로 옮기지 못했어요')
  await no.context().close()
})

test('F-BFP-04 내 PC 에서 로그인을 기다리는 카드: 「서버에서 이어서」', async ({ browser }) => {
  const { room, ids } = await seed(user('이 안내서를 NotebookLM에 넣어 줘'), waiting({ where: MAC, pcShown: true }), waiting({ where: MAC }))
  const p = await open(browser, DESK, room, { ok: false })
  const card = cardOf(p, ids[2])
  await expect(buttons(card)).toHaveText(['직접 로그인', '이 PC에서 보기', '서버에서 이어서', '멈추기'], { timeout: 20_000 })
  await expect(buttons(cardOf(p, ids[1]))).toHaveText(['계속하기', '이 PC에서 보기', '서버에서 이어서', '멈추기'])
  await fits(p, card)
  await photo(p, 'bfap04-wait-pc-1280', card)
  await card.getByTestId('task-server').click()
  await expect.poll(() => p.sent).toEqual([['route', { taskId: ids[2], to: 'server' }]])
  await expect(card.getByTestId('task-pc-error')).toHaveText('지금은 옮길 수 없어요 — 이미 이어서 하고 있거나 끝났어요.')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-BFP-05 서버에서 막혀 저절로 옮긴 작업의 표시 · 사람이 고른 것에는 「막혀」가 없다 · 옛 앱의 업데이트 안내', async ({ browser }) => {
  const { room, ids } = await seed(user('이 안내서를 NotebookLM에 넣어 줘'),
    task({ state: 'running', where: { ...FROM_SERVER, asked: true }, shot: null }),
    task({ state: 'running', where: FROM_SERVER }))
  const update = { have: '0.2.10', latest: '0.2.14', download: 'https://example.com/app' }
  await S.q(`update pro_messages set content = jsonb_set(content::jsonb, '{where,update}', $2::jsonb) where id=$1`, [ids[1], JSON.stringify(update)])
  for (const [opts, theme, name] of [[DESK, 'light', 'bfap05-moved-1280'], [PHONE, 'dark', 'bfap05-moved-390-dark']]) {
    const p = await open(browser, opts, room, { theme })
    await p.route(/\/api\/browser\/frame\?taskId=/, (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: null, taskId: ids[1], noDraw: true }) }))
    await p.reload()
    const auto = cardOf(p, ids[2]), asked = cardOf(p, ids[1])
    await expect(auto.getByTestId('task-where')).toHaveText('내 PC에서 이어서 · 가나 맥', { timeout: 20_000 })
    await expect(auto.getByTestId('task-went-pc')).toHaveText('서버 브라우저에서 막혀 내 PC로 옮겼어요')
    await expect(asked.getByTestId('task-where')).toHaveText('내 PC에서 이어서 · 가나 맥')
    await expect(asked.getByTestId('task-went-pc')).toHaveCount(0)
    await expect(asked.getByTestId('task-pc-update')).toContainText('PC 앱을 0.2.14 버전으로 올리면')
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
    await photo(p, name, auto)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-BFP-06 「작업 기록」: 옮김 · 남은 까닭 · PDF 실패 · 막힘과 남은 일', async ({ browser }) => {
  const { room, ids } = await seed(user('이 안내서를 NotebookLM에 넣어 줘'), leftCard())
  const at = (s) => new Date(Date.parse('2026-12-28T00:12:00.000Z') + s * 1000).toISOString()
  const events = [
    ['stays_here', { need: 'captcha', why: 'no PC (off)' }, '서버 브라우저에 그대로 남음 · 사람 확인 필요 · 지금 작업을 받을 내 PC가 없음', 'Stayed in the server browser · human check needed · no PC of mine takes tasks now'],
    ['stays_here', { need: 'login', why: 'the PC is busy' }, '서버 브라우저에 그대로 남음 · 로그인 필요 · 내 PC 브라우저가 다른 작업 중', "Stayed in the server browser · sign-in needed · my PC's browser is on another task"],
    ['to_pc_failed', { why: 'action' }, '내 PC 브라우저로 옮기지 못해 서버에서 이어서 함 · 브라우저에서 하던 동작이 끝나지 않음', "Couldn't move to my PC's browser — goes on on the server · the action under way did not end"],
    ['to_pc', { device: '가나 맥', need: 'login' }, '내 PC 브라우저로 옮김 · 가나 맥 · 로그인 필요', "Moved to my PC's browser · 가나 맥 · sign-in needed"],
    ['pdf_failed', { why: 'pdf-unsupported', where: 'local' }, 'PDF로 저장하지 못함 · 내 PC · PC 앱이 이전 버전이라 PDF 저장 기능 없음', "Couldn't save as a PDF · my PC · the desktop app is an older version that cannot save PDFs"],
    ['pdf_failed', { why: 'pdf-timeout', where: 'server' }, 'PDF로 저장하지 못함 · 서버 브라우저 · 정해진 시간 안에 PDF를 만들지 못함', "Couldn't save as a PDF · server browser · the PDF was not made in time"],
    ['pdf_failed', { why: 'pdf-too-large', where: 'local' }, 'PDF로 저장하지 못함 · 내 PC · PDF 파일이 받을 수 있는 크기보다 큼', "Couldn't save as a PDF · my PC · the PDF is larger than can be kept"],
    ['pdf_failed', { why: 'pdf-failed', where: 'local' }, 'PDF로 저장하지 못함 · 내 PC · 페이지를 PDF로 만들지 못함', "Couldn't save as a PDF · my PC · the page could not be made into a PDF"],
    ['finish_check', { self: true, parts: 3, missing: 1, blocked: 1, back: true }, '마치기 전 확인 · 에이전트가 스스로 · 시킨 일 3가지 · 빠진 것 1 · 막힌 것 1 · 돌려보냄', 'Check before finishing · by the agent itself · 3 parts asked for · 1 missing · 1 blocked · sent back'],
    ['finish_check', { missing: 0.1, blocked: 0.72, left: 2 }, '마치기 전 확인 · 막혀서 못 한 일이 있을 확률 0.72 · 남은 일 2가지 알리고 끝냄', 'Check before finishing · chance something was blocked 0.72 · ended saying 2 left'],
    ['to_server_failed', { why: 'server' }, '서버 브라우저로 옮기지 못해 내 PC에서 이어서 함 · 서버 브라우저를 열지 못함', "Couldn't move to the server browser — goes on on my PC · the server's browser did not open"],
    ['end', { state: 'needs_review', need: 'left' }, '끝 · 확인 필요 (남은 일 있음)', 'Ended · needs review (something left to do)'],
  ]
  const rows = events.map(([kind, data], i) => ({ at: at(i * 7), source: 'browser', kind, task_id: ids[1], data }))
  for (const [opts, lang, name] of [[DESK, 'ko', 'bfap06-journal-1280'], [PHONE, 'ko', 'bfap06-journal-390'], [DESK, 'en', '']]) {
    const p = await open(browser, opts, room, { lang })
    await p.route('**/api/journal?**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ rows }) }))
    const card = cardOf(p, ids[1])
    await card.getByTestId('run-journal-toggle').click({ timeout: 20_000 })
    await expect(card.locator('[data-testid="run-journal-row"] .ln')).toHaveText(events.map((e) => e[lang === 'en' ? 3 : 2]))
    await expect(card.locator('[data-kind="pdf_failed"]').first()).toHaveClass(/bad/)
    expect(await p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
    if (name) await photo(p, name, card)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})
