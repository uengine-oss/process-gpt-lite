// Google 로그인 in the Android app (src/appSignIn.js — change android-google-login-in-app): the page asks the app, the phone's browser keeps
// the app's key with its own sign-in, and what comes back to /auth/done there is sealed for the app (RSA-OAEP-256 + AES-GCM-256) and sent
// to this app's package only. A fake bridge and in-memory storage stand in for the app and the browser; the seal is opened here with
// node:crypto the way the app opens it (android SignInHandoff.open — the same vector is opened by the JVM test SignInHandoffTest).
//   cd server && node --test test/appSignIn.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import * as AS from '../../src/appSignIn.js'
import { SIGN_IN_MS } from '../../src/signInNonce.js'
import { detect } from '../../src/installEnv.js'

const memStore = () => { const m = new Map(); return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) } }
const keyPair = () => crypto.generateKeyPairSync('rsa', { modulusLength: 2048 })
const spkiOf = (kp) => kp.publicKey.export({ type: 'spki', format: 'der' }).toString('base64url')
// what the app does with a sealed sign-in (SignInHandoff.open)
function openSealed(kp, { k, iv, c }) {
  const aes = crypto.privateDecrypt({ key: kp.privateKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, Buffer.from(k, 'base64url'))
  const raw = Buffer.from(c, 'base64url')
  const d = crypto.createDecipheriv('aes-256-gcm', aes, Buffer.from(iv, 'base64url'))
  d.setAuthTag(raw.subarray(raw.length - 16))
  return JSON.parse(Buffer.concat([d.update(raw.subarray(0, raw.length - 16)), d.final()]).toString('utf8'))
}
const login = { user: { id: 'u-1', email: 'yun.garam@ganaprecision.example' }, session: { access_token: 'eyJ.at.x', refresh_token: 'rt-1', expires_at: 1797700000 } }

test('canSignInOutside · askApp: signInOutside 가 있는 앱만, 페이지의 값을 넘기고 앱의 답을 돌려준다', () => {
  assert.equal(AS.canSignInOutside(null), false)
  assert.equal(AS.canSignInOutside({ raiseAlarm() {} }), false)
  const asked = []
  const bridge = { signInOutside: (n) => { asked.push(n); return 'open' } }
  assert.equal(AS.canSignInOutside(bridge), true)
  assert.equal(AS.askApp('ab'.repeat(24), bridge), 'open')
  assert.deepEqual(asked, ['ab'.repeat(24)])
  assert.equal(AS.askApp('', bridge), '')
  assert.equal(AS.askApp('ab'.repeat(24), { signInOutside: () => { throw new Error('no') } }), '')
  // (no window here: outside the app)
  assert.equal(AS.askApp('ab'.repeat(24)), '')
})

test('googleStart: 설치형은 /api/auth/google/start?n=, 게이트웨이는 Supabase authorize 에 그대로의 /auth/done, 없으면 null', () => {
  const kept = []
  const start = ({ via }) => { kept.push(via); return 'cd'.repeat(24) }
  assert.equal(AS.googleStart({ googleLogin: true }, { origin: 'https://x.example', base: '/lite', start }), `/lite/api/auth/google/start?n=${'cd'.repeat(24)}`)
  assert.equal(AS.googleStart({ googleLogin: false, sso: { google: 'https://sb.example/auth/v1/authorize?provider=google' } }, { origin: 'https://acme.process-gpt.io', base: '/lite', start }),
    `https://sb.example/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent('https://acme.process-gpt.io/lite/auth/done')}`)
  assert.deepEqual(kept, ['own', 'sso'])
  assert.equal(AS.googleStart({ googleLogin: false, google: false, sso: null }, { origin: 'x', start }), null)
  assert.equal(AS.hasGoogle({ google: true }), true)
  assert.equal(AS.hasGoogle({ googleLogin: false, sso: { google: 'u' } }), true)
  assert.equal(AS.hasGoogle({ googleLogin: false, google: true }), false)
})

test('keepAppKey · takeAppKey: 공개 키 꼴만, 한 번만, 로그인 시간 안에만', () => {
  const store = memStore()
  const k = spkiOf(keyPair())
  assert.equal(AS.keepAppKey('#k=not-a-key', store, 1000), false)
  assert.equal(AS.keepAppKey('', store, 1000), false)
  assert.equal(AS.keepAppKey(`#k=${k}`, store, 1000), true)
  assert.equal(AS.takeAppKey(store, 2000), k)
  assert.equal(AS.takeAppKey(store, 3000), null, 'once')
  AS.keepAppKey(`#k=${k}`, store, 1000)
  assert.equal(AS.takeAppKey(store, 1000 + SIGN_IN_MS + 1), null, 'too late')
  AS.keepAppKey(`#k=${k}`, store, 5000)
  assert.equal(AS.takeAppKey(store, 4000), null, 'from the future')
  assert.equal(AS.takeAppKey(memStore()), null, 'none kept')
})

test('seal: 앱의 개인 키로만 열리고, 다른 키로는 열리지 않는다', async () => {
  const kp = keyPair()
  const sealed = await AS.seal(spkiOf(kp), { v: 1, login })
  for (const v of Object.values(sealed)) assert.match(v, /^[A-Za-z0-9_-]+$/)
  assert.deepEqual(openSealed(kp, sealed), { v: 1, login })
  assert.ok(!JSON.stringify(sealed).includes('rt-1'))
  assert.throws(() => openSealed(keyPair(), sealed))
  // the same session twice: different every time (a fresh AES key and IV)
  const again = await AS.seal(spkiOf(kp), { v: 1, login })
  assert.notEqual(again.c, sealed.c)
  await assert.rejects(AS.seal(spkiOf(kp), {}, null))
})

test('returnUrl · openInAppUrl: 이 앱의 패키지로만 가는 intent:// 주소, 실패는 이유를 싣지 않는다', () => {
  const u = AS.returnUrl({ k: 'K', iv: 'I', c: 'C' }, 'https://x.example/lite/login')
  assert.equal(u, `intent://signin?v=1&k=K&iv=I&c=C#Intent;scheme=pgptlite;package=org.uengine.pgptpro;S.browser_fallback_url=${encodeURIComponent('https://x.example/lite/login')};end`)
  assert.equal(AS.returnUrl({ error: true }), 'intent://signin?v=1&error=1#Intent;scheme=pgptlite;package=org.uengine.pgptpro;end')
  assert.equal(AS.openInAppUrl('/chat/c/7?x=1', 'https://acme.process-gpt.io/lite'),
    `intent://open?path=${encodeURIComponent('/chat/c/7?x=1')}&server=${encodeURIComponent('https://acme.process-gpt.io/lite')}#Intent;scheme=pgptlite;package=org.uengine.pgptpro;end`)
})

test('offerOpenInApp: 앱이 로그인을 거쳐 간 안드로이드 휴대폰 브라우저에서만(installEnv.detect 의 읽기), 「닫기」 뒤 하루는 안 보임', () => {
  const store = memStore()
  const chrome = 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Mobile Safari/537.36'
  // the app's own WebView: both marks (MainActivity) — and each alone
  const app = 'Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 pgpt-pro-android/0.3.0 pgpt-lite-android/0.3.0'
  const kakao = 'Mozilla/5.0 (Linux; Android 14; Pixel 7; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0 Mobile Safari/537.36 KAKAOTALK 10.8.0'
  const env = (ua, more = {}) => detect({ ua, ...more })
  assert.equal(AS.offerOpenInApp(env(chrome), { store, now: 10 }), false, 'the app never signed in here')
  assert.equal(AS.appInsteadOfInstall(env(chrome), store), false)
  AS.markAppHere(store, 5)
  assert.equal(AS.appInsteadOfInstall(env(chrome), store), true)
  assert.equal(AS.offerOpenInApp(env(chrome), { store, now: 10 }), true)
  assert.equal(AS.offerOpenInApp(env(app), { store, now: 10 }), false, 'the app itself')
  assert.equal(AS.offerOpenInApp(env(app.replace(' pgpt-pro-android/0.3.0', '')), { store, now: 10 }), false, 'the lite mark alone')
  assert.equal(AS.offerOpenInApp(env(chrome, { androidBridge: true }), { store, now: 10 }), false)
  assert.equal(AS.offerOpenInApp(env(chrome, { standalone: true }), { store, now: 10 }), false, 'an installed web app')
  assert.equal(AS.offerOpenInApp(env(kakao), { store, now: 10 }), false, "another app's in-app browser")
  assert.equal(AS.offerOpenInApp(env('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) Safari/604.1'), { store, now: 10 }), false)
  assert.equal(AS.offerOpenInApp(env('Mozilla/5.0 (Macintosh; Intel Mac OS X 15_0) Chrome/131.0'), { store, now: 10 }), false)
  AS.putAwayOpenInApp(store, 100)
  assert.equal(AS.offerOpenInApp(env(chrome), { store, now: 100 + 3600 * 1000 }), false)
  assert.equal(AS.offerOpenInApp(env(chrome), { store, now: 100 + 25 * 3600 * 1000 }), true)
  // (put away or not, the app is here: no 「앱 설치」 card — src/install.js nudgeHere)
  assert.equal(AS.appInsteadOfInstall(env(chrome), store), true)
  // the portal's app window (a lite-mode phone forwarded from the portal — install-nudge F-IN-11) keeps its 「Lite 앱을 따로 설치」 card
  const portal = env(chrome, { standalone: true, fromOutside: true })
  assert.equal(portal.otherApp, true)
  assert.equal(AS.appInsteadOfInstall(portal, store), false)
  assert.equal(AS.offerOpenInApp(portal, { store, now: 100 + 25 * 3600 * 1000 }), false)
  // the app itself and another app's in-app browser: never in place of anything
  assert.equal(AS.appInsteadOfInstall(env(app), store), false)
  assert.equal(AS.appInsteadOfInstall(env(kakao), store), false)
})

// the vector the app's JVM test opens (android SignInHandoffTest): written when PGL_WRITE_SIGNIN_VECTOR=1 (a throwaway key — tests only)
test('JVM 시험용 벡터(SignInHandoffTest)를 이 seal 로 만든다', async (t) => {
  const file = new URL('../../android/app/src/test/resources/signin-vector.json', import.meta.url)
  if (process.env.PGL_WRITE_SIGNIN_VECTOR === '1') {
    const kp = keyPair()
    const sealed = await AS.seal(spkiOf(kp), { v: 1, login })
    fs.mkdirSync(new URL('.', file), { recursive: true })
    fs.writeFileSync(file, JSON.stringify({ note: 'tests only — a throwaway key (server/test/appSignIn.test.js)', private: kp.privateKey.export({ type: 'pkcs8', format: 'der' }).toString('base64url'),
      public: spkiOf(kp), sealed, login }, null, 1) + '\n')
  }
  if (!fs.existsSync(file)) return t.skip('no vector yet')
  const v = JSON.parse(fs.readFileSync(file, 'utf8'))
  const kp = { privateKey: crypto.createPrivateKey({ key: Buffer.from(v.private, 'base64url'), format: 'der', type: 'pkcs8' }) }
  assert.deepEqual(openSealed(kp, v.sealed), { v: 1, login: v.login })
})
