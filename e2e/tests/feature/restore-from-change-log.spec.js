// 지난날의 표를 변경 기록으로 만들어 날마다 견준 결과가 「바뀐 기록」에 보인다 (change openspec/changes/restore-from-change-log).
//   F-RFC-01 (PC) 견주기 앞 → 실제로 견준 뒤 몇 일 맞았는지 · 기준 사본 · 하루 사본 → 사본을 멈춰도 됨 · 되돌리기는 그대로 된다 · 관리자가 아니면 보이지 않음
//   F-RFC-02 (PC) 사본과 다르면 어느 테이블이 다른지 말하고 관리자에게 알림이 온다. 알림을 누르면 이 화면
//   F-RFC-03 (접이식 720 · 휴대폰 390 · 어둡게 · 영어) 가로로 넘치지 않고 영어에 한국어 글이 남지 않음
// 서버 규칙은 server/test/restore-from-log(RL) · keep-base-and-check(KB)가 본다. 자기 스택(회사 sor-test-rfcl), 모델은 부르지 않음. 회사 · 사람은 지어낸 것.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run rfcl -- npx playwright test --project=feature tests/feature/restore-from-change-log.spec.js --workers=1
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { REPO } from '../../lib/localStack.js'
import { boot } from '../../lib/keepingSeed.js'

test.describe.configure({ mode: 'serial', timeout: 240_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
// (a worker of its own: the seed's modules are bound to this file's company)
test.use({ launchOptions: { args: ['--disable-background-networking', '--no-first-run'] } })
test.use({ actionTimeout: 30_000, navigationTimeout: 120_000 })
const SHOTS = process.env.RFC_SHOTS || path.join(REPO, 'e2e/reports/restore-from-change-log')
const WIDE = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const small = (width, height) => ({ viewport: { width, height }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' })
let K
test.beforeAll(async () => { test.setTimeout(600_000); fs.mkdirSync(SHOTS, { recursive: true }); K = await boot({ apiFrom: 9661, webFrom: 6061 }) })
test.afterAll(async () => { await K?.stop() })

async function open(browser, opts, url, { theme = 'light', lang = 'ko', who = K.BOSS } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: K.S.web, colorScheme: theme })
  await ctx.addInitScript(([s, th, lg]) => { if (window.top !== window) return; localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', th); localStorage.setItem('pgl-lang', lg); localStorage.setItem('pgl-install', JSON.stringify({ never: true })) }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(url); return p
}
const shot = async (p, n) => { await p.waitForTimeout(600); await p.screenshot({ path: path.join(SHOTS, `${n}.png`) }) }
const done = async (p) => { expect(p.errors).toEqual([]); expect(await p.evaluate(() => document.scrollingElement.scrollWidth <= window.innerWidth + 1)).toBe(true); await p.context().close() }
const URL = '/data?tab=changes'

test('F-RFC-01 견준 결과와 기준 사본이 보이고, 열나흘이 차면 사본을 멈춰도 된다고 말한다', async ({ browser }) => {
  let p = await open(browser, WIDE, URL); const box = p.getByTestId('data-keeping')
  await expect(box).toHaveAttribute('data-state', 'new')
  await K.day(); await K.work(1); await K.day(); await K.work(2); await K.CK.turn(K.conn);
  await p.reload(); await expect(box).toHaveAttribute('data-state', 'going'); await expect(box).toContainText('14일 가운데 1일 맞음'); await p.getByTestId('data-keeping-open').click()
  await expect(box).toContainText('2벌'); await expect(box.locator('dl')).not.toContainText('아직 없어요'); await shot(p, 'a1-going-1280')
  await K.days(13, { kinds: ['day', 'week'] }); await K.days(1, { kinds: ['base'] }); await p.reload(); await expect(box).toHaveAttribute('data-state', 'ready'); await expect(box).toContainText('14일 맞음'); await p.getByTestId('data-keeping-open').click(); await shot(p, 'a2-ready-1280')
  // undoing goes on by the copies, as before
  const ops = [{ op: 'drop_column', table: 't-order', column: 'o-amount' }], v = await K.SOR.preview(K.me, { ops }); await K.SOR.apply(K.me, { ops, token: v.token })
  await p.reload(); await p.getByTestId('data-undo').first().click(); await p.getByTestId('data-undo-go').click(); await expect(p.getByText('되돌렸어요.', { exact: true })).toBeVisible(); expect((await K.sql('select count(amount)::int as n from $co.orders'))[0].n).toBe(14); await done(p)
  p = await open(browser, WIDE, URL, { who: K.MATE }); await expect(p.getByTestId('data-changes')).toBeAttached(); await p.waitForTimeout(1500); await expect(p.getByTestId('data-keeping')).toHaveCount(0); expect((await K.S.api(K.MATE.token, '/data/keeping', { raw: true }).catch((e) => e)).places).toBeUndefined(); await done(p)
})
test('F-RFC-02 사본과 다르면 어느 테이블인지 말하고 알림이 온다', async ({ browser }) => {
  const id = await K.day(); await K.day(); const [b] = await K.sql(`select copy from $sys.backups where change_id=$1 and table_id='t-order'`, [id]); await K.sql(`update $sys."${b.copy}" set amount = 1 where id in (select id from $sys."${b.copy}" limit 2)`)
  await K.CK.look(K.conn); const [n] = await K.S.q(`select url from notifications where user_id=$1 and type='company_data'`, [K.BOSS.id]); expect(n.url).toContain('/data?tab=changes')
  const p = await open(browser, WIDE, n.url), box = p.getByTestId('data-keeping'); await expect(box).toHaveAttribute('data-state', 'different'); await expect(box).toContainText('주문'); await expect(box).toContainText('2개 행이 달라요'); await expect(box).toContainText('14일 가운데 0일 맞음'); await expect(box).toContainText('지금 자료와 되돌리기는 그대로예요'); await shot(p, 'b1-different-1280'); await done(p)
})
test('F-RFC-03 접이식 · 휴대폰 · 어둡게 · 영어', async ({ browser }) => {
  for (const [name, opts, look] of [['fold-720', small(720, 812), {}], ['phone-390-dark', small(390, 844), { theme: 'dark' }], ['phone-390-en', small(390, 844), { lang: 'en' }]]) {
    const p = await open(browser, opts, URL, look); await expect(p.getByTestId('data-keeping')).toBeVisible(); await p.getByTestId('data-keeping-open').click(); await shot(p, `c1-${name}`)
    if (look.lang === 'en') expect(await p.evaluate(() => { const w = document.createTreeWalker(document.querySelector('[data-testid=data-keeping]'), NodeFilter.SHOW_TEXT), out = []; for (let n; (n = w.nextNode());) if (/[가-힣]/.test(n.data) && !n.parentElement.closest('[data-no-i18n]')) out.push(n.data.trim()); return out })).toEqual([])
    await done(p)
  }
})
