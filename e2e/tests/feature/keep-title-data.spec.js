// 옮긴 이음에서 제목의 짝을 잃어 비어 있던 테이블이 저절로 채워지고, 사람이 채워야 하는 건은 테이블에서 바로 보인다 (change openspec/changes/keep-title-on-moved-binding).
//   F-KTD-01 (PC) 0건이던 테이블이 몇 건이 무엇을 기다리는지 말한다 → 서버가 차례가 되면 지난 건 네 개가 건마다 한 줄 · 「단계나 칸이 바뀌었어요」 없음 · 확인할 것 없음 · 보드에서 새로 시작한 건도 저절로 한 줄
//   F-KTD-02 (PC) 사람이 제목을 빼고 확인한 이음 — 테이블에서 열어 빈 칸을 채우면 그 자리에서 한 줄 · 이음 화면에서 건 이름을 고를 수 있다
//   F-KTD-04 (PC) 고치기 전 화면에서 사람이 칸을 더해 저장한 이음 — 서버가 제목만 더하고, 더한 칸의 값까지 건마다 한 줄 (change title-after-saved-link)
//   F-KTD-03 (접이식 720 · 휴대폰 390 · 어둡게 · 영어) 같은 화면, 가로로 넘치지 않고 영어에 한국어 글이 남지 않음
// 서버 규칙은 server/test/keep-title-data.integration.test.js(KT)가 본다. 자기 스택(회사 sor-test-ktd, 회사 그래프는 대역, 모델은 부르지 않음). 회사 · 사람은 지어낸 것.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run ktd -- npx playwright test --project=feature tests/feature/keep-title-data.spec.js --workers=1
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { REPO } from '../../lib/localStack.js'
import { boot } from '../../lib/keepTitleSeed.js'

test.describe.configure({ mode: 'serial', timeout: 300_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
// (a worker of its own: the seed's modules are bound to this file's company)
test.use({ launchOptions: { args: ['--disable-background-networking'] } })
test.use({ actionTimeout: 30_000, navigationTimeout: 120_000 })
const SHOTS = process.env.KTD_SHOTS || path.join(REPO, 'e2e/reports/keep-title')
const WIDE = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const FOLD = { viewport: { width: 720, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
let K, first, kept
test.beforeAll(async () => { test.setTimeout(600_000); fs.mkdirSync(SHOTS, { recursive: true }); K = await boot({ apiFrom: 9641, webFrom: 6041, graphPort: 9336 }) })
test.afterAll(async () => { await K?.stop() })

async function open(browser, opts, url, { theme = 'light', lang = 'ko' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: K.S.web, colorScheme: theme })
  await ctx.addInitScript(([s, th, lg]) => { if (window.top !== window) return; localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', th); localStorage.setItem('pgl-lang', lg); localStorage.setItem('pgl-install', JSON.stringify({ never: true })) }, [JSON.stringify(K.SEO.session), theme, lang])
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(url); return p
}
const shot = async (p, n) => { await p.waitForTimeout(700); await p.screenshot({ path: path.join(SHOTS, `${n}.png`) }) }
const done = async (p) => { expect(p.errors).toEqual([]); expect(await p.evaluate(() => document.scrollingElement.scrollWidth <= window.innerWidth + 1)).toBe(true); await p.context().close() }

test('F-KTD-01 비어 있던 테이블이 기다리는 건을 말하고, 서버가 바로잡아 건마다 한 줄이 된다', async ({ browser }) => {
  first = await K.stuck('p:ktd-a', '비품 요청 자료')
  const p = await open(browser, WIDE, '/data'), node = p.getByTestId('data-node').filter({ hasText: '비품 요청 자료' })
  await expect(node.getByTestId('data-node-waits')).toHaveText('3건이 기다리는 중'); await expect(p.getByText('단계나 칸이 바뀌었어요')).toBeVisible(); await shot(p, 'a1-waits-map-1280')
  await node.click(); await p.getByTestId('data-picked-rows').click()
  await expect(p.getByTestId('data-rows-waits')).toContainText('3건이 아직 들어오지 못했어요.'); await expect(p.getByTestId('data-rows-waits')).toContainText('「제목」'); await expect(p.getByTestId('data-row')).toHaveCount(0); await shot(p, 'a2-waits-table-1280')
  await K.letGo(first.id)
  await expect(p.getByTestId('data-row')).toHaveCount(4); await expect(p.getByTestId('data-row').filter({ hasText: '모니터 요청' })).toContainText('모니터 두 대')
  await expect(p.getByTestId('data-rows-waits')).toHaveCount(0, { timeout: 5_000 }); await shot(p, 'a3-rows-1280')
  await p.goto('/data'); await expect(node).toBeVisible(); await expect(p.getByText('단계나 칸이 바뀌었어요')).toHaveCount(0); await expect(p.getByTestId('data-node-waits')).toHaveCount(0); await expect(p.getByTestId('data-tab-issues')).toHaveText('확인할 것'); await shot(p, 'a4-map-clean-1280')
  // a new case, started on the board: its row comes in by itself, named by the case
  await p.goto(`/boards/map/${encodeURIComponent('p:ktd-a')}`); await p.getByTestId('board-request-open').click(); const sheet = p.getByTestId('board-request'); await sheet.locator('textarea, input[type=text]').first().fill('화이트보드 둘, 회의실에 둘 것'); await sheet.getByRole('button', { name: '시작하기', exact: true }).click(); await expect(p.getByTestId('work-panel')).toBeVisible({ timeout: 60_000 })
  await p.goto(`/data/${first.t}`); await expect(async () => { await p.reload(); await expect(p.getByTestId('data-row')).toHaveCount(5, { timeout: 3000 }) }).toPass({ timeout: 40_000 })
  await expect(p.getByTestId('data-row').filter({ hasText: '화이트보드 둘' })).toHaveCount(1); await expect(p.getByTestId('data-rows-waits')).toHaveCount(0); await shot(p, 'a5-new-case-1280')
  await done(p)
})
test('F-KTD-02 사람이 확인한 이음은 그대로 — 테이블에서 열어 채우면 그 자리에서 한 줄', async ({ browser }) => {
  kept = await K.dropped('p:ktd-b', '수리 요청 자료')
  const p = await open(browser, WIDE, `/data/${kept.t}`)
  await expect(p.getByTestId('data-rows-waits')).toContainText('4건이 아직 들어오지 못했어요.'); await p.getByTestId('data-rows-waits-open').click()
  const ask = p.getByTestId('data-issue'); await expect(ask).toHaveCount(4); await expect(ask.filter({ hasText: '모니터 요청' })).toHaveCount(1); await shot(p, 'b1-open-1280')
  await ask.first().locator('input').first().fill('사무실 전등 수리'); await ask.first().getByTestId('data-issue-fill').click()
  await expect(ask).toHaveCount(3); await expect(p.getByTestId('data-row')).toHaveCount(1); await expect(p.getByTestId('data-row')).toContainText('사무실 전등 수리'); await expect(p.getByTestId('data-rows-waits')).toContainText('3건이'); await shot(p, 'b2-filled-1280')
  // the case's name can be chosen for the title: the rest come in by themselves
  // (the old address opens this process's statistics, nothing over it: its settings are opened by hand, from the page)
  await p.goto(`/data?process=${kept.id}`); await expect(p.getByTestId('data-tab-stats')).toHaveAttribute('aria-selected', 'true'); await expect(p.getByTestId('data-setup')).toHaveCount(0)
  await p.goto('/data'); await p.getByTestId('data-process').filter({ hasText: '수리 요청(가상)' }).click(); const line = p.locator('.ln').filter({ hasText: '건 이름' }).locator('select'); await expect(line).toHaveValue('-')
  await line.selectOption({ label: '수리 요청 자료 · 제목' }); await shot(p, 'b3-case-name-1280'); await p.getByTestId('data-setup-go').click(); await expect(p.getByTestId('data-setup')).toHaveCount(0)
  await p.goto(`/data/${kept.t}`); await expect(async () => { await p.reload(); await expect(p.getByTestId('data-row')).toHaveCount(4, { timeout: 3000 }) }).toPass({ timeout: 40_000 })
  await expect(p.getByTestId('data-row').filter({ hasText: '사무실 전등 수리' })).toHaveCount(1); await done(p)
})
test('F-KTD-03 접이식 · 휴대폰 · 어둡게 · 영어', async ({ browser }) => {
  const x = await K.stuck('p:ktd-c', '회의실 요청 자료')
  for (const [name, opts, look] of [['fold-720', FOLD, {}], ['phone-390-dark', PHONE, { theme: 'dark' }], ['phone-390-en', PHONE, { lang: 'en' }]]) {
    const p = await open(browser, opts, '/data', look); await expect(p.getByTestId('data-node-waits')).toBeVisible(); await shot(p, `c1-${name}`)
    await p.goto(`/data/${x.t}`); await expect(p.getByTestId('data-rows-waits')).toBeVisible(); await p.getByTestId('data-rows-waits-open').click(); await expect(p.getByTestId('data-issue').first()).toBeVisible(); await shot(p, `c2-${name}`)
    if (look.lang === 'en') expect(await p.evaluate(() => { const w = document.createTreeWalker(document.querySelector('.dataview .page'), NodeFilter.SHOW_TEXT), out = []; for (let n; (n = w.nextNode());) if (/[가-힣]/.test(n.data) && !n.parentElement.closest('[data-no-i18n]')) out.push(n.data.trim()); return out })).toEqual([])
    await done(p)
  }
})
test('F-KTD-04 고치기 전 화면에서 사람이 저장한 이음 — 저절로 건마다 한 줄, 사람이 더한 칸도 그대로', async ({ browser }) => {
  const x = await K.saved('p:ktd-d', '공구 요청 자료'), p = await open(browser, WIDE, `/data/${x.t}`), rows = p.getByTestId('data-row')
  await expect(p.getByTestId('data-rows-waits')).toContainText('「제목」'); await expect(rows).toHaveCount(0); await shot(p, 'd1-saved-waits-1280')
  await K.letGo(x.id)
  await expect(rows).toHaveCount(4); await expect(p.getByTestId('data-rows-waits')).toHaveCount(0, { timeout: 15_000 }); await expect(rows.filter({ hasText: '의자 하나' })).toContainText('창고에 있음'); await shot(p, 'd2-saved-rows-1280')
  await p.goto('/data'); await expect(p.getByTestId('data-node').filter({ hasText: '공구 요청 자료' })).toBeVisible(); await expect(p.getByText('「공구 요청(가상)」의 단계나 칸이 바뀌었어요')).toHaveCount(0)
  await done(p)
})
