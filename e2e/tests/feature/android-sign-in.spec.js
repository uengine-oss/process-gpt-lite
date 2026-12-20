// 안드로이드 앱의 Google 로그인 (change android-google-login-in-app, 스펙 android-app · google-connect): Google 은 앱의 WebView 안 로그인을
// 막으므로 앱은 휴대폰 브라우저(Custom Tab)에서 로그인시키고, 그 브라우저의 /auth/done 은 세션을 받지 않고 앱의 공개 키로 봉해 이 앱의
// 패키지로만 넘긴다(intent://signin). 앱은 개인 키로 열어 WebView 에서 Lite 자신의 돌아오는 길(/auth/done?n=…#<세션>)로 넣는다.
// 여기서는 두 브라우저 맥락이 앱(가짜 window.AndroidBridge — signInOutside · raiseAlarm · openAwarenessSettings …)과 휴대폰 브라우저를
// 맡고, 시험이 앱의 몫(키 쌍 · 봉한 것 열기)을 node:crypto 로 한다. Google · 게이트웨이 Supabase 의 단계는 auth-done.spec.js 처럼 가로챈다.
// 실제 앱 · Custom Tab · 가짜 Google 동의 화면은 에뮬레이터에서 따로 확인한다(openspec/specs/android-app/e2e/README.md AG-E).
//   node e2e/android/sign-in-stack.mjs &   # web :5243 → BFF :8843 (이 작업 트리)
//   PGPT_URL=http://localhost:5243 API_URL=http://localhost:8843 npx playwright test tests/feature/android-sign-in.spec.js --project=feature
import crypto from 'node:crypto'
import { test, expect } from '../../lib/fixtures.js'
import * as api from '../../lib/api.js'
import { PGPT_URL } from '../../lib/env.js'

const KEY = 'pgpt-pro-session'
const ORIGIN = new URL(PGPT_URL).origin
const PHONE = { width: 390, height: 844 }
const SHOTS = new URL('../../../openspec/specs/android-app/e2e/results/', import.meta.url).pathname
const CHROME_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const APP_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 pgpt-lite-android/0.3.0'
const sessionOf = (page) => page.evaluate((k) => JSON.parse(localStorage.getItem(k) || 'null'), KEY)
const doneUrl = (n, login) => `${PGPT_URL}/auth/done${n ? `?n=${n}` : ''}#${encodeURIComponent(JSON.stringify(login))}`
const supabaseFragment = (s) => `access_token=${s.access_token}&expires_at=${s.expires_at}&expires_in=3600&refresh_token=${s.refresh_token}&token_type=bearer`
const landed = (page) => page.waitForURL((u) => /\/(chat|welcome)/.test(u.pathname), { timeout: 20_000 })

async function withConfig(page, over) {
  await page.route('**/api/config', async (r) => {
    const res = await r.fetch()
    await r.fulfill({ response: res, json: { ...(await res.json()), ...over } })
  })
}
// the app's side: a key pair per sign-in, and opening what came back (android SignInHandoff)
const keyPair = () => crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
const spkiOf = (kp) => kp.publicKey.export({ type: 'spki', format: 'der' }).toString('base64url')
function openSealed(kp, href) {
  const q = new URL(href.replace(/^intent:\/\//, 'https://x/').replace(/#Intent;.*$/, '')).searchParams
  const aes = crypto.privateDecrypt({ key: kp.privateKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, Buffer.from(q.get('k'), 'base64url'))
  const raw = Buffer.from(q.get('c'), 'base64url')
  const d = crypto.createDecipheriv('aes-256-gcm', aes, Buffer.from(q.get('iv'), 'base64url'))
  d.setAuthTag(raw.subarray(raw.length - 16))
  return JSON.parse(Buffer.concat([d.update(raw.subarray(0, raw.length - 16)), d.final()]).toString('utf8'))
}
// the app's WebView: its user agent and bridge (what the app's MainActivity.Bridge gives the page)
async function appContext(browser) {
  const ctx = await browser.newContext({ viewport: PHONE, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', userAgent: APP_UA })
  await ctx.addInitScript(() => {
    const asked = []
    window.__asked = asked
    window.AndroidBridge = {
      getAppVersion: () => '0.3.0', getServerUrl: () => location.origin, getFcmToken: () => '',
      signInOutside: (n) => { asked.push(['signInOutside', n]); return 'open' },
      raiseAlarm: () => 'ring', takeAcked: () => '[]', alarmSupport: () => '{}', openAlarmSettings: () => asked.push(['openAlarmSettings']),
      awarenessSupport: () => '{"awareness":true,"supported":true,"on":false}', pendingClues: () => '[]', cluesSent: () => 0, setAwarenessSkill: () => 'same',
      openAwarenessSettings: () => asked.push(['openAwarenessSettings']),
    }
  })
  return ctx
}
// the phone's browser (Chrome, the Custom Tab): another context — its own storage, no bridge
const phoneBrowser = (browser) => browser.newContext({ viewport: PHONE, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', userAgent: CHROME_UA })
// where the phone's browser hands the sign-in to the app: the 「앱으로 돌아가기」 button's address (the page also goes there by itself; a
// desktop Chromium does not know the scheme, so the test reads the address)
async function handedOver(page) {
  await expect(page.locator('[data-test="auth-to-app"]')).toBeVisible({ timeout: 20_000 })
  return page.locator('[data-test="auth-to-app-button"]').getAttribute('href')
}

test.describe('안드로이드 앱의 Google 로그인 — 휴대폰 브라우저에서 하고 앱으로 돌아온다', () => {
  test('AG-F-01 설치형: 앱 → 휴대폰 브라우저(/auth/app) → Google → 봉한 세션이 앱으로, 앱의 WebView 가 로그인되고 앱 전용 단추가 보인다', async ({ browser, as }) => {
    await as('applogin-a')
    const me = await api.login('applogin-a')
    const app = await appContext(browser)
    const phone = await phoneBrowser(browser)
    try {
      // 1. the app's sign-in screen: 「Google로 계속하기」 asks the app (no navigation to Google inside the WebView)
      const page = await app.newPage()
      await withConfig(page, { googleLogin: true, google: true, sso: null })
      let wentToGoogle = false
      await page.route('**/api/auth/google/start*', (r) => { wentToGoogle = true; return r.abort() })
      await page.goto(`${PGPT_URL}/login`)
      await page.getByRole('button', { name: 'Google로 계속하기' }).click()
      await expect(page.locator('[data-test="login-outside"]')).toHaveText('브라우저에서 Google 로그인을 마치면 이 앱으로 돌아와요.')
      const asked = await page.evaluate(() => window.__asked)
      expect(asked[0][0]).toBe('signInOutside')
      const n = asked[0][1]
      expect(n).toMatch(/^[0-9a-f]{48}$/)
      expect(wentToGoogle).toBe(false)
      await page.screenshot({ path: `${SHOTS}ag-f-01-app-login-outside.png` })

      // 2. the app opens <server>/auth/app#k=<its public key> in the phone's browser; that page starts its own sign-in and goes to Google
      const kp = keyPair()
      const tab = await phone.newPage()
      await withConfig(tab, { googleLogin: true, google: true, sso: null })
      let sent = ''
      await tab.route('**/api/auth/google/start*', (r) => {
        sent = new URL(r.request().url()).searchParams.get('n') || ''
        return r.fulfill({ status: 302, headers: { Location: doneUrl(sent, me) } })
      })
      await tab.goto(`${PGPT_URL}/auth/app#k=${spkiOf(kp)}`)
      // 3. back on /auth/done in the phone's browser: handed to the app, not taken there
      const href = await handedOver(tab)
      expect(sent).toMatch(/^[0-9a-f]{48}$/)
      expect(sent).not.toBe(n)
      expect(href).toMatch(/^intent:\/\/signin\?v=1&k=[\w-]+&iv=[\w-]+&c=[\w-]+#Intent;scheme=pgptlite;package=org\.uengine\.pgptpro;S\.browser_fallback_url=[^;]+;end$/)
      expect(href).not.toContain(me.session.access_token)
      expect(href).not.toContain(me.session.refresh_token)
      expect(await sessionOf(tab)).toBeNull()
      expect(tab.url()).toBe(`${PGPT_URL}/auth/done`)
      expect(await tab.evaluate(() => localStorage.getItem('pgl-android-app'))).toContain('"at"')
      await tab.screenshot({ path: `${SHOTS}ag-f-01-browser-back-to-app.png` })

      // 4. the app opens it and the WebView takes it the way Lite's own sign-in comes back
      const got = openSealed(kp, href)
      expect(got.v).toBe(1)
      expect(got.login.session.access_token).toBe(me.session.access_token)
      await page.goto(doneUrl(n, got.login))
      await landed(page)
      expect((await sessionOf(page))?.session?.access_token).toBe(me.session.access_token)
      // the app's own buttons are there (설정 › 계정 › 연결 › 이 기기의 알림)
      await page.goto(`${PGPT_URL}/settings/accounts`)
      await expect(page.locator('[data-test="awareness-settings"]')).toBeVisible({ timeout: 20_000 })
      await expect(page.locator('[data-test="alarm-test"]')).toBeVisible()
      await page.locator('[data-test="awareness-settings"]').scrollIntoViewIfNeeded()
      await page.screenshot({ path: `${SHOTS}ag-f-01-app-settings.png` })
      await page.locator('[data-test="awareness-settings"]').click()
      expect((await page.evaluate(() => window.__asked)).map((a) => a[0])).toContain('openAwarenessSettings')
    } finally { await app.close(); await phone.close() }
  })

  test('AG-F-02 게이트웨이: 휴대폰 브라우저의 Supabase 로그인(redirect_to 는 그대로의 /auth/done)도 앱으로 봉해 넘긴다', async ({ browser, as }) => {
    await as('applogin-a')
    const me = await api.login('applogin-a')
    const phone = await phoneBrowser(browser)
    try {
      const kp = keyPair()
      const tab = await phone.newPage()
      // (the night theme here — the person chose 「밤」)
      await tab.addInitScript(() => localStorage.setItem('pgpt-pro-theme', 'dark'))
      await withConfig(tab, { googleLogin: false, google: false, sso: { google: `${ORIGIN}/__fake-auth/auth/v1/authorize?provider=google` } })
      let redirectTo = ''
      await tab.route('**/__fake-auth/**', (r) => {
        redirectTo = new URL(r.request().url()).searchParams.get('redirect_to') || ''
        return r.fulfill({ status: 302, headers: { Location: `${redirectTo}#${supabaseFragment(me.session)}` } })
      })
      await tab.goto(`${PGPT_URL}/auth/app#k=${spkiOf(kp)}`)
      const href = await handedOver(tab)
      expect(redirectTo).toBe(`${PGPT_URL}/auth/done`)
      const got = openSealed(kp, href)
      expect(got.login).toMatchObject({ session: { access_token: me.session.access_token, refresh_token: me.session.refresh_token }, sso: true })
      expect(await sessionOf(tab)).toBeNull()
      await tab.screenshot({ path: `${SHOTS}ag-f-02-browser-back-to-app-dark.png` })
    } finally { await phone.close() }
  })

  test('AG-F-03 앱이 시작하지 않은 것: 키 없는 /auth/app 은 Google 로 가지 않고, 그 탭이 시작하지 않은 /auth/done 은 실패만 앱에 알린다(세션 없이)', async ({ browser }) => {
    const other = await api.login('applogin-b')
    const phone = await phoneBrowser(browser)
    try {
      const tab = await phone.newPage()
      let wentToGoogle = false
      await tab.route('**/api/auth/google/start*', (r) => { wentToGoogle = true; return r.abort() })
      await tab.goto(`${PGPT_URL}/auth/app#k=short`)
      await expect(tab.getByText('앱에서 「Google로 계속하기」를 다시 눌러 주세요.')).toBeVisible()
      expect(wentToGoogle).toBe(false)
      // a key kept in this tab, but a session that this tab's sign-in did not bring back (another value)
      const kp = keyPair()
      await tab.evaluate((k) => sessionStorage.setItem('pgl-app-sign-in', JSON.stringify({ k, at: Date.now() })), spkiOf(kp))
      await tab.goto(doneUrl('ab'.repeat(24), other))
      const href = await handedOver(tab)
      expect(href).toBe(`intent://signin?v=1&error=1#Intent;scheme=pgptlite;package=org.uengine.pgptpro;S.browser_fallback_url=${encodeURIComponent(`${PGPT_URL}/login`)};end`)
      expect(await tab.evaluate(() => document.querySelector('[data-test="auth-to-app"]')?.textContent || '')).toContain('로그인을 마치지 못했어요. 앱에서 다시 해 주세요.')
      expect(await sessionOf(tab)).toBeNull()
    } finally { await phone.close() }
  })

  test('AG-F-04 「앱에서 열기」: 앱이 로그인을 거쳐 간 안드로이드 브라우저에서만, 이 자리를 앱으로 — 앱 안 · 다른 브라우저 · 닫은 뒤엔 없음', async ({ browser, as }) => {
    await as('applogin-a')
    const me = await api.login('applogin-a')
    const phone = await phoneBrowser(browser)
    const app = await appContext(browser)
    try {
      const tab = await phone.newPage()
      await tab.goto(`${PGPT_URL}/login`)
      await expect(tab.locator('[data-test="login-outside"]')).toHaveCount(0)
      await expect(tab.locator('[data-test="open-in-app"]')).toHaveCount(0)
      // signed in to Lite in this browser before (the old way), and the app has signed in through it since
      await tab.evaluate(([k, v]) => { localStorage.setItem(k, v); localStorage.setItem('pgl-android-app', JSON.stringify({ at: Date.now() })) }, [KEY, JSON.stringify(me)])
      await tab.goto(`${PGPT_URL}/chat`)
      await expect(tab.locator('[data-test="open-in-app"]')).toBeVisible({ timeout: 20_000 })
      const href = await tab.locator('[data-test="open-in-app-go"]').getAttribute('href')
      expect(href).toBe(`intent://open?path=${encodeURIComponent('/chat')}&server=${encodeURIComponent(PGPT_URL)}#Intent;scheme=pgptlite;package=org.uengine.pgptpro;S.browser_fallback_url=${encodeURIComponent(`${PGPT_URL}/chat`)};end`)
      await tab.screenshot({ path: `${SHOTS}ag-f-04-open-in-app.png` })
      // (on the sign-in screen it opens the app's own start)
      await tab.evaluate(() => document.querySelector('#app').__vue_app__.config.globalProperties.$router.push('/login'))
      await expect.poll(() => tab.locator('[data-test="open-in-app-go"]').getAttribute('href')).toContain(`intent://open?path=${encodeURIComponent('/chat')}&`)
      await tab.locator('[data-test="open-in-app"]').getByRole('button', { name: '닫기' }).click()
      await expect(tab.locator('[data-test="open-in-app"]')).toHaveCount(0)
      await tab.reload()
      await expect(tab.locator('body')).toBeVisible()
      await expect(tab.locator('[data-test="open-in-app"]')).toHaveCount(0)
      // inside the app: never
      const page = await app.newPage()
      await page.goto(`${PGPT_URL}/login`)
      await page.evaluate(() => localStorage.setItem('pgl-android-app', JSON.stringify({ at: Date.now() })))
      await page.reload()
      await expect(page.getByRole('button', { name: 'Google로 계속하기' })).toBeVisible()
      await expect(page.locator('[data-test="open-in-app"]')).toHaveCount(0)
    } finally { await phone.close(); await app.close() }
  })
  test('AG-F-05 앱이 거쳐 간 Android Chrome: 브라우저가 설치를 제안해도 「앱 설치」 카드 대신 「앱에서 열기」, 기록이 없으면 예전처럼 카드', async ({ browser }) => {
    const phone = await phoneBrowser(browser)
    try {
      const tab = await phone.newPage()
      const offer = () => tab.evaluate(() => {
        const e = new Event('beforeinstallprompt', { cancelable: true })
        e.prompt = () => Promise.resolve(); e.userChoice = Promise.resolve({ outcome: 'dismissed', platform: 'web' })
        window.dispatchEvent(e)
      })
      // no record of the app here: the browser's offer makes the card, as before (install-nudge F-IN-01)
      await tab.goto(`${PGPT_URL}/login`)
      await expect(tab.locator('.login .inner')).toBeVisible()
      await offer()
      await expect(tab.locator('[data-test="install-nudge"]')).toBeVisible()
      await expect(tab.locator('[data-test="open-in-app"]')).toHaveCount(0)
      // the app has signed in through this browser
      await tab.evaluate(() => localStorage.setItem('pgl-android-app', JSON.stringify({ at: Date.now() })))
      await tab.reload()
      await expect(tab.locator('.login .inner')).toBeVisible()
      await offer()
      await expect(tab.locator('[data-test="open-in-app"]')).toBeVisible()
      await tab.waitForTimeout(800)
      await expect(tab.locator('[data-test="install-nudge"]')).toHaveCount(0)
      await tab.screenshot({ path: `${SHOTS}ag-f-05-open-in-app-not-install.png` })
    } finally { await phone.close() }
  })
})
