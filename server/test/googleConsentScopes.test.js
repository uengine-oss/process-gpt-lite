// Google 이 함께 받지 않는 권한은 한 동의 화면에 묻지 않는다 (2026-12-11, change drive-sync-consent-scope · spec google-connect).
// 실제 동의 화면에서 drive.file 과 youtube.readonly 가 한 요청에 있으면(또는 include_granted_scopes=true 로 앞서 허용한 youtube.readonly 가
// 합쳐지면) 「This request contains scopes that cannot be requested together」 400 이었다(research/google-scope-probe.md). 가짜 Google 의 같은
// 규칙(fixtures/fake-google.mjs refusedTogether)으로 Lite 가 만드는 모든 동의 주소를 잰다. DB · 네트워크 없음.
//   GS-SC-01 기본 연결 · GS-SC-02 「Drive 에 올리기 허용」 · GS-SC-03 이미 있는 시트 쓰기 · 고치기 전 주소는 거절됨
// Run: node --test test/googleConsentScopes.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { googleAuthUrl, consentScopes, heldExtras, GOOGLE_SCOPES, EXTRA_SCOPES, DRIVE_FILE_SCOPE, OWN_GRANT } from '../lib/mail.js'
import { refusedTogether } from './fixtures/fake-google.mjs'

const A = 'https://www.googleapis.com/auth/'
const client = { clientId: 'cid.apps.googleusercontent.com', clientSecret: 's' }
const params = (o) => new URL(googleAuthUrl('st', { client, redirectUri: 'https://a.example/lite/api/auth/google/callback', connectMail: true, verifier: 'v', ...o })).searchParams
// what Google weighs a request with: the scopes asked, plus with include_granted_scopes=true everything the account granted before
const weighed = (p, before = []) => new Set([...p.get('scope').split(' '), ...(p.get('include_granted_scopes') === 'true' ? before : [])])
// an account that connected before: the main scopes (youtube.readonly among them) and sheet writing
const BEFORE = [...GOOGLE_SCOPES, EXTRA_SCOPES.sheets]

test('GS-SC-00 Google 의 규칙(가짜 Google): drive.file 과 YouTube 범위를 한 요청에 — 고치기 전 주소는 모두 거절', () => {
  assert.deepEqual(refusedTogether([`${A}drive.file`, `${A}youtube.readonly`]), [`${A}drive.file`, `${A}youtube.readonly`])
  assert.ok(refusedTogether([`${A}drive.file`, `${A}youtube.upload`]))
  assert.equal(refusedTogether([`${A}drive.readonly`, `${A}youtube.readonly`]), null, 'Drive 읽기와 YouTube 는 함께 된다(탐침 E)')
  assert.equal(refusedTogether([`${A}spreadsheets`, `${A}youtube.readonly`]), null, '시트 쓰기와 YouTube 는 함께 된다(탐침 I)')
  assert.equal(refusedTogether([`${A}spreadsheets`, `${A}drive.file`]), null, '시트 쓰기와 drive.file 은 함께 된다(탐침 K)')
  // the address 「Drive 에 올리기 허용」 made until 12-11 (main scopes + drive.file + drive.file again, include_granted_scopes=true) and the new
  // connection's of 11-30 (drive.file among the main scopes)
  const old = new URLSearchParams({ scope: [...GOOGLE_SCOPES, DRIVE_FILE_SCOPE, DRIVE_FILE_SCOPE].join(' '), include_granted_scopes: 'true' })
  assert.ok(refusedTogether(weighed(old, BEFORE)))
  assert.ok(refusedTogether(new Set([...GOOGLE_SCOPES, DRIVE_FILE_SCOPE])))
  // drive.file alone with include_granted_scopes=true is refused too: the account's earlier youtube.readonly is folded in (탐침 H)
  assert.ok(refusedTogether(weighed(new URLSearchParams({ scope: `openid email ${DRIVE_FILE_SCOPE}`, include_granted_scopes: 'true' }), BEFORE)))
})

test('GS-SC-01 기본 연결: Gmail · 캘린더 · Drive 읽기 · YouTube 읽기, drive.file 과 include_granted_scopes 는 없다 — Google 이 받는다', () => {
  for (const o of [{}, { hint: 'me@example.test' }, { extra: ['sheets'] }, { held: ['sheets'] }]) {
    const p = params(o)
    const scope = p.get('scope').split(' ')
    for (const s of ['gmail.readonly', 'calendar.events', 'gmail.compose', 'drive.readonly', 'youtube.readonly']) assert.ok(scope.includes(`${A}${s}`), s)
    assert.ok(!scope.includes(DRIVE_FILE_SCOPE), JSON.stringify(o))
    assert.equal(p.get('include_granted_scopes'), null)
    assert.equal(refusedTogether(weighed(p, [...BEFORE, DRIVE_FILE_SCOPE])), null, JSON.stringify(o))
    assert.deepEqual([p.get('access_type'), p.get('prompt')], ['offline', 'consent'])
  }
  assert.ok(!GOOGLE_SCOPES.includes(DRIVE_FILE_SCOPE))
  // sign-in only: who the person is, nothing more
  assert.equal(new URL(googleAuthUrl('st', { client, redirectUri: 'https://a.example/cb', extra: ['drive_upload'] })).searchParams.get('scope'), 'openid email profile')
})

test('GS-SC-02 「Drive 에 올리기 허용」: openid · email · drive.file 만, 오프라인 갱신 · 동의 화면, include_granted_scopes 없음 — 이미 YouTube 를 허용한 계정에도 Google 이 받는다', () => {
  const p = params({ extra: ['drive_upload'], hint: 'seo@example.test' })
  assert.deepEqual(p.get('scope').split(' '), ['openid', 'email', DRIVE_FILE_SCOPE])
  assert.equal(p.get('include_granted_scopes'), null)
  assert.deepEqual([p.get('access_type'), p.get('prompt'), p.get('login_hint')], ['offline', 'consent', 'seo@example.test'])
  assert.equal(refusedTogether(weighed(p, BEFORE)), null)
  // held extras never ride with it (sheet writing stays on the main connection)
  assert.deepEqual(params({ extra: ['drive_upload'], held: ['sheets'] }).get('scope').split(' '), ['openid', 'email', DRIVE_FILE_SCOPE])
  assert.deepEqual(OWN_GRANT.drive_upload, ['openid', 'email', DRIVE_FILE_SCOPE])
  assert.deepEqual(consentScopes({ connectMail: true, extra: ['drive_upload'] }), ['openid', 'email', DRIVE_FILE_SCOPE])
})

test('GS-SC-03 이미 있는 시트 쓰기는 같은 계정으로 다시 물을 때 직접 넣는다(drive.file 은 넣지 않는다)', () => {
  assert.deepEqual(heldExtras(BEFORE.join(' ')), ['sheets'])
  assert.deepEqual(heldExtras([...GOOGLE_SCOPES, DRIVE_FILE_SCOPE].join(' ')), [], 'drive.file 은 따로 된 동의 — 기본 동의에 다시 넣지 않는다')
  assert.deepEqual(heldExtras(''), [])
  const scope = params({ held: heldExtras(BEFORE.join(' ')) }).get('scope').split(' ')
  assert.ok(scope.includes(EXTRA_SCOPES.sheets))
  assert.ok(!scope.includes(DRIVE_FILE_SCOPE))
  // nothing is asked twice
  assert.equal(new Set(params({ extra: ['sheets'], held: ['sheets'] }).get('scope').split(' ')).size, params({ extra: ['sheets'], held: ['sheets'] }).get('scope').split(' ').length)
})

// the real Google's answers, case by case (test/google-scope-cases.json — the 12-11 probe): the fake's rule must give the same answer, so a
// test that passes on the fake passes on Google
test('GS-SC-10 가짜 Google 의 규칙이 실제 Google 탐침 사례 17개를 그대로 맞힌다', async () => {
  const { default: fs } = await import('node:fs')
  const { cases, earlierGrant } = JSON.parse(fs.readFileSync(new URL('./google-scope-cases.json', import.meta.url), 'utf8'))
  assert.equal(cases.length, 17)
  for (const c of cases) {
    const p = new URLSearchParams({ scope: c.scope.join(' '), ...(c.include_granted_scopes ? { include_granted_scopes: 'true' } : {}) })
    assert.equal(refusedTogether(weighed(p, earlierGrant)) ? 'blocked' : 'consent', c.result, `${c.id} ${c.what}`)
  }
  // and the three the fixed code makes are the very requests Lite sends now
  const sameSet = (a, b) => assert.deepEqual([...new Set(a)].sort(), [...new Set(b)].sort())
  sameSet(params({}).get('scope').split(' '), cases.find((c) => c.id === 'fixed-main').scope.concat('profile'))
  sameSet(params({ extra: ['drive_upload'] }).get('scope').split(' '), cases.find((c) => c.id === 'fixed-drive-upload').scope)
  sameSet(params({ extra: ['sheets'], held: ['sheets'] }).get('scope').split(' '), cases.find((c) => c.id === 'fixed-sheets-held').scope.concat('profile'))
})
