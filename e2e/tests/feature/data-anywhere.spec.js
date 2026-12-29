// 어디서 묻든 같은 길로, 원본을 읽어 답하고 모아 본다 (change openspec/changes/data-ask-anywhere, 묶음 2). 모델만 대역이고 나머지는 모두 실제 서버와 DB 다.
//   F-DAA-01 (PC) 글을 읽어야 답할 수 있는 물음: 몇 건을 읽었는지 보이고, 멈추면 숫자 없이 「멈췄다」, 다시 찾으면 센 답과 그렇게 정한 건 · 읽은 자리. 읽어 낸 답은 통계로 저장하지 않는다
//   F-DAA-02 (PC · 휴대폰) 보드의 「묻기」: 그 프로세스의 건만 보고, 「모든 프로세스에서 찾기」로 넓힌다. 휴대폰은 아래에서 올라온다
//   F-DAA-03 (PC) 말로 모아 보는 테이블을 만들고, 값을 고치고, 되돌리고, 지우고, 이름을 바꾸고, 치웠다 되살린다
//   F-DAA-04 (PC) 모아 보는 테이블을 회사 테이블로 만들고 「바뀐 기록」에서 되돌린다. 뺀 행은 몇 개인지 보이고 다시 넣는다
//   F-DAA-05 (PC) 말로 회사 테이블을 만들고, 「자료가 온 곳」을 보고 말로 바로잡는다(달라질 건 수 · 예 · 되돌리기). 관리하지 않는 사람은 제안한다
//   F-DAA-06 (PC) 채팅: 계획 자리에 읽은 건 수와 「멈추기」, 답 아래 건 목록. 프로젝트 방에서는 모두가 볼 수 있는 것만, 물은 사람에게만 「내가 볼 수 있는 것까지 보기」
//   F-DAA-07 (휴대폰 · 어둡게 · 영어) 넘치지 않고, 누를 곳이 40px 이상, 영어에 한국어가 남지 않는다
// 서버 규칙은 server/test/data-{reading,gather,source,anywhere}.integration.test.js 가 본다. 회사 · 사람 · 건은 모두 지어낸 것(lib/dataAnywhereWorld.js).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run daa -- npx playwright test --project=feature tests/feature/data-anywhere.spec.js --workers=1
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { REPO } from '../../lib/localStack.js'

const TENANT = 'sor-test-daa'
process.env.PRO_TENANT_ID = TENANT; process.env.PRO_BACKGROUND = '0'
const { world, PLANS, TALKS, SUPPORT, electric } = await import('../../lib/dataAnywhereWorld.js')
test.describe.configure({ mode: 'serial', timeout: 240_000 })
const expect = baseExpect.configure({ timeout: 25_000 })
test.use({ actionTimeout: 25_000, navigationTimeout: 90_000 })
const SHOTS = process.env.DAA_SHOTS || path.join(REPO, 'e2e/reports/data-anywhere')
const WIDE = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }, PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const READ = '원인이 전기 문제인 요청은 몇 건이야?', STEPS = '지금 처리를 기다리는 건은 몇 건이야?', ROOM = '이 프로젝트의 건은 몇 건이야?', COST = '이 건의 예상 비용은 얼마야?'
const GATHER = '설비 지원 요청을 제목, 요청 부서, 원인, 예상 비용으로 모아 줘', TABLE = '거래처를 회사 테이블로 관리해 줘'
let X, hits
test.beforeAll(async () => {
  test.setTimeout(400_000); fs.mkdirSync(SHOTS, { recursive: true }); X = await world({ tenant: TENANT, apiFrom: 9681, webFrom: 6081 }); Object.assign(X.M.answers, PLANS); Object.assign(X.M.talks, TALKS); for (const t of [READ, STEPS, ROOM]) X.M.chat.add(t)
  hits = X.LIST.filter((c, i) => i % 11 !== 10 && electric(c.cause)).length
})
test.afterAll(async () => { if (!X) return; fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true }); fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), X.S.logs.join('')); await X.stop() })
test.beforeEach(() => { Object.assign(X.M, { read: 0, batch: 0, readFail: false, talkMs: 0 }) })
const shot = async (p, n) => { await p.waitForTimeout(450); await p.screenshot({ path: path.join(SHOTS, `${n}.png`) }) }
const fits = (p) => p.evaluate(() => document.scrollingElement.scrollWidth <= window.innerWidth + 1)
const done = async (p) => { expect(p.errors).toEqual([]); expect(await fits(p)).toBe(true); await p.context().close() }
const open = (b, who, opts, url, look) => X.open(b, who, opts, url, look)
const ask = async (p, t) => { await p.getByTestId('data-question').fill(t); await p.getByTestId('data-question-go').click() }
const say = async (p, t) => { await p.getByTestId('data-talk-input').fill(t); await p.getByTestId('data-talk-send').click() }
const top = (p) => p.getByTestId('data-questions'), cell = (p, row, col) => p.getByTestId('data-gathered-row').filter({ hasText: row }).locator(`[data-testid="data-gathered-cell"][data-column="${col}"]`)
const chat = async (p, t) => { const b = p.locator('[data-test="chat-composer"] textarea').last(); await b.fill(t); await b.press('Enter') }

test('F-DAA-01 글을 읽어야 답할 수 있는 물음', async ({ browser }) => {
  const p = await open(browser, X.SEO, WIDE, '/data')
  X.M.read = 1500; await ask(p, READ)
  await expect(top(p).getByTestId('data-answer-phase')).toContainText(/46건 가운데 \d+건 읽었어요/); await expect(top(p).getByTestId('data-stat-number')).toHaveCount(0); await shot(p, 'a1-reading-1280')
  await top(p).getByTestId('data-answer-stop').click(); await expect(top(p).getByTestId('data-answer-unread')).toHaveAttribute('data-kind', 'stopped'); await expect(top(p).getByTestId('data-answer')).not.toContainText(/\d+건/); await shot(p, 'a2-stopped-1280')
  X.M.read = 0; X.M.batch = 0; const calls = X.M.seen.filter((x) => x.text === READ).length
  await top(p).getByTestId('data-answer-again').click(); await expect(top(p).getByTestId('data-stat-number')).toHaveText(`${hits} 건`)
  expect(X.M.seen.filter((x) => x.text === READ)).toHaveLength(calls) // (by the plan it had: the question is not read again)
  await expect(top(p)).toContainText('AI가 읽고 정한 값'); await expect(top(p).getByTestId('data-stat-matches')).toContainText('분석 · 원인'); await expect(top(p).getByTestId('data-stat-keep')).toHaveCount(0); await shot(p, 'a3-answer-1280')
  // a reading that can't be finished says so, with no number
  X.M.readFail = true; await ask(p, `${READ} `.trim().replace('요청', '요청들')); await expect(top(p).getByTestId('data-stat-number')).toHaveCount(0); await done(p)
})
test('F-DAA-02 보드에서 묻기', async ({ browser }) => {
  const p = await open(browser, X.SEO, WIDE, `/boards/${X.ask}`)
  await p.getByTestId('board-ask').click(); await expect(p.getByTestId('data-ask-scope')).toContainText(SUPPORT); await ask(p, STEPS)
  await expect(top(p).getByTestId('data-stat-row').first()).toBeVisible(); await shot(p, 'b1-board-1280')
  await top(p).getByTestId('data-answer-wide').click(); await expect(top(p).getByTestId('data-stat-row').first()).toBeVisible(); await expect(top(p).getByTestId('data-answer-wide')).toHaveCount(0)
  await p.getByTestId('board-ask').click(); await expect(p.getByTestId('board-ask-box')).toHaveCount(0); await done(p)
  const m = await open(browser, X.GARAM, PHONE, `/boards/${X.ask}`)
  await m.getByTestId('board-ask').click(); await ask(m, STEPS); await expect(top(m).getByTestId('data-answer')).toContainText('내가 볼 수 있는'); await shot(m, 'b2-board-phone'); await m.getByTestId('board-ask-close').click(); await expect(m.getByTestId('board-ask-box')).toHaveCount(0); await done(m)
})
test('F-DAA-03 말로 모아 보는 테이블', async ({ browser }) => {
  const p = await open(browser, X.SEO, WIDE, '/data')
  X.M.talkMs = 3500; await say(p, GATHER); await expect(p.getByTestId('data-talk-wait')).toContainText('초'); X.M.talkMs = 0
  const plan = p.getByTestId('data-gather'); await expect(plan).toContainText('원본에서 바로 모아 보는 테이블'); await expect(p.getByTestId('data-gather-why')).toBeVisible(); await shot(p, 'c1-plan-1280')
  await p.getByTestId('data-gather-go').click(); await expect(p).toHaveURL(/\/data\/view\//); await expect(p.getByTestId('data-gathered-row').first()).toBeVisible(); await expect(p.getByTestId('data-gathered-badge')).toContainText('원본에서 바로 모아 보는 테이블'); await shot(p, 'c2-table-1280')
  expect((await X.S.q("select count(*)::int as n from pro_sor_processes where tenant_id=$1 and binding_version>0", [TENANT]))[0].n).toBe(0) // (no company table came of it)
  const search = async (t) => { await p.getByTestId('data-gathered-search').fill(t); await expect(p.getByTestId('data-gathered-row')).toHaveCount(1) }
  await search('도장 부스'); await cell(p, '도장 부스', '예상 비용').click(); await p.getByTestId('data-cell').locator('input').first().fill('195000'); await shot(p, 'c3-cell-1280'); await p.getByTestId('data-cell-save').click()
  await expect(cell(p, '도장 부스', '예상 비용')).toContainText('195,000'); await expect(cell(p, '도장 부스', '예상 비용')).toContainText('고친 값')
  await cell(p, '도장 부스', '예상 비용').click(); await expect(p.getByTestId('data-cell-history')).toContainText('한서윤'); await shot(p, 'c4-history-1280'); await p.getByTestId('data-cell-undo').click(); await expect(cell(p, '도장 부스', '예상 비용')).toContainText('180,000')
  await search('라벨 인쇄'); await cell(p, '라벨 인쇄', '요청 부서').click(); await p.getByTestId('data-cell-erase').click(); await p.getByTestId('data-cell-erase-go').click(); await expect(p.getByTestId('data-cell')).toContainText('값을 지웠어요'); await shot(p, 'c5-erased-1280'); await p.getByTestId('data-cell-close').click(); await expect(cell(p, '라벨 인쇄', '요청 부서')).toContainText('지워진 값')
  await p.getByTestId('data-gathered-more').click(); await p.getByTestId('data-gathered-rename').click(); await p.getByTestId('data-gathered-name').fill('설비 요청 한눈에'); await p.getByTestId('data-gathered-name-go').click(); await expect(p.getByRole('heading', { name: '설비 요청 한눈에' })).toBeVisible()
  await p.getByTestId('data-gathered-more').click(); await p.getByTestId('data-gathered-away').click(); await p.getByTestId('data-gathered-away-go').click(); await expect(p.getByTestId('data-gathered-gone')).toBeVisible()
  await p.goto('/data'); await p.getByTestId('data-gathered-olds').click(); await expect(p.getByTestId('data-gathered-list')).toContainText('일 뒤 완전히 삭제'); await p.getByTestId('data-gathered-back').click(); await expect(p.locator('[data-testid="data-gathered-item"][data-name="설비 요청 한눈에"]')).toBeVisible(); await shot(p, 'c6-list-1280'); await done(p)
})
test('F-DAA-04 회사 테이블로 만들고 되돌리기 · 뺀 행 다시 넣기', async ({ browser }) => {
  const p = await open(browser, X.SEO, WIDE, '/data')
  await p.getByTestId('data-gathered-item').click(); await p.getByTestId('data-gathered-more').click(); await p.getByTestId('data-gathered-raise').click(); await expect(p.getByTestId('data-raise-rows')).toContainText('46건'); await shot(p, 'd1-raise-1280'); await p.getByTestId('data-raise-go').click()
  await expect(p).toHaveURL(/\/data\/(?!view)/); await expect(async () => { await p.reload(); await expect(p.getByTestId('data-row').first()).toBeVisible({ timeout: 3000 }) }).toPass({ timeout: 40_000 }); await shot(p, 'd2-company-1280')
  const t = decodeURIComponent(new URL(p.url()).pathname.split('/')[2]), rows = async () => (await X.S.api(X.SEO.token, `/data/tables/${t}/rows`))
  await expect.poll(async () => (await rows()).total ?? (await rows()).rows.length).toBe(46)
  const one = (await rows()).rows[0]; await X.S.api(X.SEO.token, `/data/tables/${t}/rows/${one.id}`, { method: 'DELETE' })
  await p.reload(); await expect(p.getByTestId('data-taken')).toContainText('사람이 뺀 행 1개'); await p.getByTestId('data-taken-open').click(); await shot(p, 'd3-taken-1280'); await p.getByTestId('data-taken-back').click(); await expect(p.getByTestId('data-taken')).toContainText('다시 넣었어요.'); await expect(p.getByTestId('data-taken-open')).toHaveCount(0); await expect.poll(async () => (await rows()).total ?? (await rows()).rows.length).toBe(46)
  await p.goto('/data?tab=changes'); await p.getByTestId('data-undo').first().click(); await expect(p.getByTestId('data-undo-look')).toBeVisible(); if (await p.getByTestId('data-undo-look').getByText('알고 있어요').count()) await p.getByTestId('data-undo-look').getByText('알고 있어요').click(); await shot(p, 'd4-undo-1280'); await p.getByTestId('data-undo-go').click()
  await p.goto('/data'); await expect(p.getByTestId('data-gathered-item')).toHaveCount(1); await done(p)
})
test('F-DAA-05 말로 만든 회사 테이블과 자료가 온 곳', async ({ browser }) => {
  const p = await open(browser, X.SEO, WIDE, '/data'); await say(p, TABLE)
  await expect(p.getByTestId('data-bind')).toContainText('「거래처 등록」 단계의 「거래처 이름」'); await expect(p.getByTestId('data-bind-cases')).toContainText('3건'); await expect(p.getByTestId('data-bind-why')).toBeVisible(); await shot(p, 'e1-bind-1280'); await p.getByTestId('data-bind-go').click()
  const node = p.getByTestId('data-node').filter({ hasText: '거래처' }).first(); await expect(node).toBeVisible(); await node.click(); await p.getByTestId('data-picked-source').click()
  const sheet = p.getByTestId('data-source'); await expect(p.locator('[data-testid="data-source-column"][data-name="등급"]')).toContainText('「거래처 등록」 단계의 「등급」'); await expect(sheet.locator('select')).toHaveCount(0); await shot(p, 'e2-source-1280')
  const table = (await X.S.api(X.SEO.token, '/data')).places.find((x) => x.kind === 'inside').tables.find((x) => x.label === '거래처'), rows = async () => (await X.S.api(X.SEO.token, `/data/tables/${table.id}/rows`)).rows, col = table.columns.find((c) => c.label === '연락처'), grade = table.columns.find((c) => c.label === '등급')
  await expect.poll(async () => (await rows()).length).toBe(3)
  X.M.talks['연락처는 거래처 이름에서 가져와'] = (a) => ({ kind: 'source', table: a.x.tables.find((t) => t.label === '거래처').name, column: a.x.tables.find((t) => t.label === '거래처').columns.find((c) => c.label === '연락처').name, from: a.f('거래처 등록', '거래처 이름'), say: '이름에서 가져올게요.' })
  await sheet.getByTestId('data-talk-input').fill('연락처는 거래처 이름에서 가져와'); await sheet.getByTestId('data-talk-send').click()
  await expect(p.getByTestId('data-source-n')).toHaveText('3건의 값이 달라져요.'); await expect(p.getByTestId('data-source-examples')).toContainText('가나정밀(가상)'); await shot(p, 'e3-preview-1280'); expect((await rows())[0].vals[col.id]).toBe('02-000-1000')
  await p.getByTestId('data-source-go').click(); await expect.poll(async () => (await rows()).filter((r) => r.vals[col.id] === '02-000-1000').length).toBe(0); await expect(p.locator('[data-testid="data-source-column"][data-name="연락처"]')).toContainText('「거래처 이름」'); await p.getByTestId('data-source-close').click(); void grade
  await p.goto('/data?tab=changes'); await p.getByTestId('data-undo').first().click(); await expect(p.getByTestId('data-undo-look')).toBeVisible(); if (await p.getByTestId('data-undo-look').getByText('알고 있어요').count()) await p.getByTestId('data-undo-look').getByText('알고 있어요').click(); await shot(p, 'e4-undo-1280'); await p.getByTestId('data-undo-go').click(); await expect.poll(async () => (await rows()).filter((r) => r.vals[col.id] === '02-000-1000').length).toBe(3); await done(p)
  // someone who doesn't manage it: a suggestion, with no numbers and no values
  const g = await open(browser, X.GARAM, WIDE, `/data/${table.id}`); await g.getByTestId('data-rows-source').click(); await g.getByTestId('data-source').getByTestId('data-talk-input').fill('연락처는 거래처 이름에서 가져와'); await g.getByTestId('data-source').getByTestId('data-talk-send').click()
  await expect(g.getByTestId('data-source-go')).toHaveText('관리하는 사람에게 제안하기'); await expect(g.getByTestId('data-source-n')).toHaveCount(0); await shot(g, 'e5-suggest-1280'); await g.getByTestId('data-source-go').click(); await expect(g.getByTestId('data-source')).toContainText('제안을 보냈어요'); await done(g)
  const s = await open(browser, X.SEO, WIDE, '/data?tab=changes'); await s.getByTestId('data-change-see').first().click(); await expect(s.getByTestId('data-changes')).toContainText('3건'); await shot(s, 'e6-asked-1280'); await s.getByTestId('data-change-no').click(); await done(s)
})
test('F-DAA-06 채팅과 프로젝트 방', async ({ browser }) => {
  const p = await open(browser, X.SEO, WIDE, '/chat')
  X.M.read = 2500; await chat(p, READ); await expect(p.getByText(/46건 가운데 \d+건 읽었어요/).first()).toBeVisible({ timeout: 60_000 }); await shot(p, 'f1-chat-reading-1280'); await p.getByTestId('turn-data-stop').click()
  const last = p.getByTestId('data-chat-answer').last(); await expect(last).toHaveAttribute('data-kind', 'stopped'); await expect(p.getByText('이 요청을 처리하지 못했어요')).toHaveCount(0); await shot(p, 'f2-chat-stopped-1280')
  X.M.read = 0; X.M.batch = 0; await last.getByTestId('data-chat-read').click(); await expect(last).toHaveAttribute('data-kind', 'answer'); await last.getByTestId('data-chat-list').click(); await expect(last).toContainText('분석 · 원인'); await shot(p, 'f3-chat-answer-1280'); await done(p)
  const id = await X.room('설비 안정화(가상)', 5), r = await open(browser, X.SEO, WIDE, `/projects/${id}`)
  await chat(r, ROOM); const a = r.getByTestId('data-chat-answer').last(); await expect(r.getByText('방의 모두').first()).toBeVisible({ timeout: 60_000 }); await expect(a.getByTestId('data-chat-alone')).toBeVisible(); await shot(r, 'f4-room-1280')
  const g = await open(browser, X.GARAM, WIDE, `/projects/${id}`); await expect(g.getByText('방의 모두').first()).toBeVisible(); await expect(g.getByTestId('data-chat-alone')).toHaveCount(0); await done(g)
  await a.getByTestId('data-chat-alone').click(); await expect(a.getByTestId('data-chat-sent')).toBeVisible(); await a.getByRole('button', { name: '내 대화 열기' }).click(); await expect(r.getByText('방에서 물은 것').last()).toBeVisible(); await shot(r, 'f5-alone-1280'); await done(r)
  // one case: a value written in it is read off, not the whole company's
  const c = await open(browser, X.SEO, WIDE, `/routines/${encodeURIComponent(X.LIST[3].id)}/work`); await c.getByTestId('work-ask').click(); await c.getByTestId('work-ask-box').locator('textarea, input').first().fill(COST); await c.getByTestId('work-ask-send').click(); await expect(c.getByTestId('work-answers')).toContainText('150,000'); await shot(c, 'f6-case-1280')
  X.M.read = 1500; X.M.batch = 0; await c.getByTestId('work-ask-box').locator('textarea').fill(READ); await c.getByTestId('work-ask-send').click(); await expect(c.getByTestId('work-ask-reading')).toBeVisible(); await shot(c, 'f7-case-reading-1280'); await c.getByTestId('work-ask-stop').click(); await expect(c.getByTestId('work-answers').getByTestId('data-chat-answer').first()).toHaveAttribute('data-kind', 'stopped')
  X.M.read = 0; X.M.batch = 0; await c.getByTestId('work-answers').getByTestId('data-chat-wide').first().click(); await expect(c.getByTestId('work-answers')).toContainText(`${hits}`); await shot(c, 'f8-case-wide-1280'); await done(c)
})
test('F-DAA-07 휴대폰 · 어둡게 · 영어', async ({ browser }) => {
  const view = (await X.S.api(X.SEO.token, '/data/gathered')).list[0].id, table = (await X.S.api(X.SEO.token, '/data')).places.find((x) => x.kind === 'inside').tables.find((x) => x.label === '거래처').id
  for (const [name, look] of [['phone', {}], ['phone-dark', { theme: 'dark' }], ['phone-en', { lang: 'en' }]]) {
    if (look.lang) await X.S.api(X.SEO.token, '/me/lang', { method: 'PUT', body: { lang: 'en' } })
    const p = await open(browser, X.SEO, PHONE, '/data', look)
    const sound = async (at) => {
      expect.soft(await fits(p), `${name} ${at}: 넘침`).toBe(true)
      expect.soft(await p.evaluate(() => [...document.querySelectorAll('.dataview :is(button, a, input:not([type=radio]), select, textarea)')].filter((e) => e.offsetParent && !e.closest('.topbar')).map((e) => [e.innerText || e.getAttribute('aria-label'), Math.round(e.getBoundingClientRect().height)]).filter((x) => x[1] < 40)), `${name} ${at}: 누를 곳`).toEqual([])
      if (look.lang) expect.soft(await p.evaluate(() => { const w = document.createTreeWalker(document.querySelector('.dataview'), NodeFilter.SHOW_TEXT), out = []; for (let n; (n = w.nextNode());) if (/[가-힣]/.test(n.data) && !n.parentElement.closest('[data-no-i18n]')) out.push(n.data.trim()); for (const e of document.querySelectorAll('.dataview :is([aria-label], [placeholder], [title])')) for (const a of ['aria-label', 'placeholder', 'title']) if (/[가-힣]/.test((e.getAttribute(a) || '').replace(/[“「].*[”」]/, '')) && !e.closest('[data-no-i18n]')) out.push(e.getAttribute(a)); return [...new Set(out)] }), `${name} ${at}: 한국어`).toEqual([])
    }
    await expect(p.getByTestId('data-gathered-item')).toBeVisible(); await sound('목록'); await shot(p, `g1-list-${name}`)
    await ask(p, READ); await expect(top(p).getByTestId('data-stat-number')).toContainText(String(hits)); await sound('읽은 답'); await shot(p, `g2-answer-${name}`)
    await p.getByTestId('data-ask').click(); await say(p, GATHER); await expect(p.getByTestId('data-gather')).toBeVisible(); await sound('모으기'); await shot(p, `g3-gather-${name}`)
    await p.goto(`/data/view/${view}`); await expect(p.getByTestId('data-gathered-row').first()).toBeVisible(); await sound('모아 보는 테이블'); await shot(p, `g4-view-${name}`)
    await cell(p, '포장기', '예상 비용').click(); await expect(p.getByTestId('data-cell')).toBeVisible(); await sound('값'); await shot(p, `g5-cell-${name}`); await p.getByTestId('data-cell-close').click()
    await p.getByTestId('data-gathered-more').click(); await p.getByTestId('data-gathered-raise').click(); await expect(p.getByTestId('data-raise-rows')).toBeVisible(); await sound('회사 테이블로'); await shot(p, `g6-raise-${name}`)
    await p.goto(`/data/${table}`); await p.getByTestId('data-rows-source').click(); await expect(p.getByTestId('data-source-column').first()).toBeVisible(); await sound('자료가 온 곳'); await shot(p, `g7-source-${name}`)
    await done(p)
  }
})
