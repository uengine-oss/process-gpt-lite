// 파일을 카톡 · SNS 로 공유 — 받은 사람은 Lite 링크로 들어와 로그인한 뒤 본다(change openspec/changes/file-share-external-link, 스펙 file-share-link ·
// chat-artifacts 「파일 공유는 파일 메뉴에 있다」). 2026-12-11 휴대폰 녹화: 「팀원에게 공유도 있지만 이거를 그냥 카톡이나 이런 걸로 공유할 수도 있잖아」 ·
// 「로그인을 해야만 이 컨텐츠를 볼 수 있지」.
//   F-FSL-00 파일 메뉴 순서(휴대폰 길게 누르기 · PC 오른쪽 클릭) — 비공개 카드에는 「팀원에게 공유」 · 「다른 앱으로 보내기」가 없다
//   F-FSL-01 휴대폰 390(밤 · 밝은): 「다른 앱으로 보내기」 → 공유 창(가짜 navigator.share)에 글과 링크, 취소하면 아무 말 없음
//   F-FSL-02 PC 1280(공유 창 없음): 「링크 복사」 → 클립보드에 글과 링크, 다시 열면 같은 링크
//   F-FSL-03 로그인 전(휴대폰): 보낸 사람 · 파일 이름만, 내용(그림 · 내용 주소)은 없다 · 카톡 안 브라우저는 「Chrome 에서 열기」
//   F-FSL-04 처음 가입: 「로그인하고 보기」 → 메일 코드로 가입 → 처음 안내 없이 그 파일로, 팀에는 들지 않는다
//   F-FSL-05 이미 로그인한 팀원: 곧바로 파일 · PDF 는 새 창(브라우저의 보기)
//   F-FSL-06 다른 회사 주소(호스트 이름으로 나눈 회사)에 같은 값 · 추측한 값: 「꺼졌거나 기간이 끝났어요」
//   F-FSL-07 보낸 사람: 열어 본 사람(이름 · 주소 · 횟수) → 「링크 끄기」 → 받은 사람의 화면은 꺼짐 → 「새 링크 만들기」는 다른 주소
//   F-FSL-08 30일이 지난 링크: 꺼짐과 같은 화면
//   F-FSL-09 Google 로그인으로 돌아오는 /auth/done 도 그 파일로(/api/me 없이)
//   F-FSL-10 나이 확인(사용자 결정 12-12 (나)): 처음 가입한 사람이 「올해−13년 이후」를 고르면 「만 14세 이상만 볼 수 있어요」 · 기록 없음
//            (확인 → 파일 · 기록은 F-FSL-04, 처음 안내를 마친 사람은 묻지 않음은 F-FSL-05 · 07 · 09)
// 자기 스택(lib/localStack.js: 회사 file-share-external-link 의 BFF + Vite, PRO_TENANT_HOSTS=localhost=<다른 회사>)을 띄우고 지운다. 모델은 쓰지 않는다.
// 사람 · 회사는 지어낸 것이다(정하윤 · 서도윤 · 가나정밀). 사진: openspec/changes/file-share-external-link/e2e/results/
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/file-share-external-link.spec.js
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial', timeout: 300_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 30_000, navigationTimeout: 60_000 })
const TENANT = 'file-share-external-link'
const OTHER = 'fsl-other-co'
// (the change is archived — openspec/changes/archive/2026-12-12-file-share-external-link: new photos go to the spec's evidence folder)
const SHOTS = path.join(REPO, 'openspec/specs/file-share-link/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR',
  userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S918N) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36' }
const KAKAO = { ...PHONE, userAgent: 'Mozilla/5.0 (Linux; Android 14; SM-S918N Build/UP1A.231005.007; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/131.0.0.0 Mobile Safari/537.36 KAKAOTALK 10.9.0' }
const NOWHERE = 'http://127.0.0.1:9'
const QUOTE = '가나정밀 견적서.png'
const PLAN = '납품 일정표.pdf'
const SECRET = '메일 첨부 편집본.docx'
const stamp = Date.now().toString(36)
const NEW_EMAIL = `pro-rt-${TENANT}-new-${stamp}@uengine.org`
const YOUNG_EMAIL = `pro-rt-${TENANT}-young-${stamp}@uengine.org`

let S, HAYUN, DOYUN, main
const made = []

// a one-page PDF with a line of text (offsets counted, so a viewer takes it)
function PDF(text) {
  const stream = `BT /F1 24 Tf 72 760 Td (${text}) Tj ET`
  const objs = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>',
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`, '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>']
  let out = '%PDF-1.4\n'
  const offs = []
  objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n` })
  const x = out.length
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((n) => `${String(n).padStart(10, '0')} 00000 n \n`).join('')}`
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${x}\n%%EOF\n`
  return Buffer.from(out, 'latin1')
}
// the quotation as a picture (drawn by the browser — a made-up company)
async function quotePng(browser) {
  const p = await browser.newPage({ viewport: { width: 720, height: 520 }, deviceScaleFactor: 1 })
  await p.setContent(`<html><body style="margin:0;font-family:'Apple SD Gothic Neo',sans-serif;background:#fff;color:#222">
    <div style="padding:36px 44px"><div style="font-size:30px;font-weight:700;letter-spacing:6px;text-align:center">견 적 서</div>
    <div style="display:flex;justify-content:space-between;margin:26px 0 14px;font-size:15px"><div>수신: 하늘테크 구매팀 귀하<br>견적일: 2026. 12. 11.</div><div style="text-align:right">가나정밀 주식회사<br>영업팀 정하윤</div></div>
    <table style="width:100%;border-collapse:collapse;font-size:15px" border="1" cellpadding="8"><tr style="background:#eef3fb"><th>품목</th><th>수량</th><th>단가</th><th>금액</th></tr>
    <tr><td>정밀 가공 브래킷 A-120</td><td align="right">400</td><td align="right">3,200</td><td align="right">1,280,000</td></tr>
    <tr><td>알루미늄 하우징 H-35</td><td align="right">150</td><td align="right">12,500</td><td align="right">1,875,000</td></tr>
    <tr><td colspan="3" align="right"><b>합계(부가세 별도)</b></td><td align="right"><b>3,155,000</b></td></tr></table>
    <div style="margin-top:18px;font-size:14px;color:#555">납기: 발주 후 3주 · 유효기간: 30일</div></div></body></html>`)
  const buf = await p.screenshot({ type: 'png' })
  await p.close()
  return buf
}
async function rawPost(token, p, buf, headers) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method: 'POST', body: buf, headers: { Authorization: `Bearer ${token}`, ...headers } })
  const t = await r.text()
  if (!r.ok) throw new Error(`POST ${p} → ${r.status} ${t.slice(0, 200)}`)
  return JSON.parse(t)
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(300_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM) || 8941, webFrom: Number(process.env.RT_WEB_FROM) || 5341,
    env: { PRO_TENANT_HOSTS: `localhost=${OTHER}`, PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_MEMENTO_URL: NOWHERE,
      PRO_MCP_HUB_URL: NOWHERE, PRO_JUDGE_URL: '', PRO_ONTOLOGY_BOLT_URL: '' } })
  HAYUN = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '정하윤')
  DOYUN = await S.person(`pro-rt-${TENANT}-b@uengine.org`, '서도윤')
  await S.join(HAYUN)
  await S.join(DOYUN)
  await clean()
  ;[main] = await S.api(HAYUN.token, '/threads')
  const files = [[QUOTE, await quotePng(browser), 'image/png'], [PLAN, PDF('Delivery plan - Ganajeongmil'), 'application/pdf']]
  for (const [name, buf, type] of files) {
    const a = await rawPost(HAYUN.token, '/attachments', buf, { 'Content-Type': type, 'X-File-Name': encodeURIComponent(name) })
    await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1, 'agent', 'file', $2)`, [main.id, { name: a.name, url: a.url, type }])
  }
  // a private card (a mail attachment's edit — mine only): no 팀원에게 공유, no 다른 앱으로 보내기
  await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1, 'agent', 'file', $2)`, [main.id, { name: SECRET, private: { key: `pgpt-pro/${HAYUN.id}/private/e2e.docx`, by: HAYUN.id } }])
})

async function clean() {
  for (const p of [HAYUN, DOYUN].filter(Boolean)) {
    await S.q('delete from pro_share_links where owner_id=$1', [p.id]).catch(() => {})
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [p.id]).catch(() => {})
  }
}
test.afterAll(async () => {
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  await clean()
  const { admin } = await import(path.join(REPO, 'server/lib/supa.js'))
  const [n] = await S.q('select id from auth.users where email=$1', [NEW_EMAIL]).catch(() => [])
  const [yg] = await S.q('select id from auth.users where email=$1', [YOUNG_EMAIL]).catch(() => [])
  for (const id of [n?.id, yg?.id, HAYUN?.id, DOYUN?.id].filter(Boolean)) {
    await S.q('delete from pro_share_link_views where viewer_id=$1', [id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [id]).catch(() => {})
    await S.q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
    const keys = (await S.q(`select name from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`pgpt-pro/${id}/`]).catch(() => [])).map((r) => r.name)
    if (keys.length) await admin.storage.from('files').remove(keys).catch(() => {})
  }
  for (const id of [n?.id, yg?.id].filter(Boolean)) await admin.auth.admin.deleteUser(id).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  for (const c of made) await c.close().catch(() => {})
  await S.stop()
})

// a page: signed in as who (or nobody), a theme; share: what navigator.share does here ('take' — keeps what it got, 'cancel', 'none' — no such thing)
async function open(browser, who, opts, { theme = 'light', share = 'none', host = '127.0.0.1' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web.replace('127.0.0.1', host), acceptDownloads: true })
  made.push(ctx)
  await ctx.addInitScript(([s, th, sh]) => {
    if (window.top !== window) return
    if (s) localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    if (sh === 'none') Object.defineProperty(Navigator.prototype, 'share', { value: undefined, configurable: true })
    else Object.defineProperty(Navigator.prototype, 'share', { configurable: true, value: async (d) => {
      window.__shared = d
      if (sh === 'cancel') throw new DOMException('cancelled', 'AbortError')
    } })
  }, [who ? JSON.stringify(who.session) : '', theme, share])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  p.urls = []
  p.on('request', (r) => p.urls.push(r.url()))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
const card = (p, name) => p.locator(`[data-test="file-card"][data-file="${name}"] button.file`).last()
const menu = (p) => p.locator('[data-test="file-menu"]')
const items = (p) => menu(p).locator('[role="menuitem"] b')
async function openChat(p, { phone = false } = {}) {
  await p.goto('/chat')
  if (phone) await p.locator('header.top .seg button', { hasText: '채팅' }).click()
  await expect(card(p, QUOTE)).toBeVisible({ timeout: 60_000 })
}
async function longPress(p, el, ms = 700) {
  await el.evaluate((e) => e.scrollIntoView({ block: 'center' }))
  await calm(p)
  const b = await el.boundingBox()
  const x = b.x + Math.min(b.width / 2, 60), y = b.y + b.height / 2
  const cdp = await p.context().newCDPSession(p)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x, y }] })
  await p.waitForTimeout(ms)
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  await cdp.detach().catch(() => {})
}
async function menuOf(p, name, { phone = false } = {}) {
  if (phone) await longPress(p, card(p, name))
  else await card(p, name).click({ button: 'right' })
  await expect(menu(p)).toBeVisible()
}
const linkOf = async (who, name) => {
  const [m] = await S.q(`select id from pro_messages where thread_id=$1 and content->>'name'=$2`, [main.id, name])
  return S.api(who.token, '/share-links', { method: 'POST', body: { messageId: m.id } })
}
const tokenOf = (link) => link.path.slice(3)

test('F-FSL-00 파일 메뉴의 순서 — 비공개 카드에는 바깥 공유가 없다', async ({ browser }) => {
  const p = await open(browser, HAYUN, PHONE, { theme: 'dark' })
  await openChat(p, { phone: true })
  await menuOf(p, QUOTE, { phone: true })
  const want = ['열기', '언급하기', '팀원에게 공유', '내려받기', '다른 앱으로 보내기']
  expect((await items(p).allInnerTexts()).slice(0, 5)).toEqual(want)
  // the last, under a line after 「지식에 정리」: 「내 산출물 목록에서 삭제」 (change artifact-list-remove — the order above stays)
  const endsWithRemove = async (pg) => {
    await expect(menu(pg).locator('[role="menuitem"]').last()).toHaveAttribute('data-test', 'file-menu-remove')
    await expect(menu(pg).locator('[data-test="file-menu-filing"] ~ [data-test="file-menu-list"]')).toHaveCount(1)
    // every item in view without sliding the menu — the bottom one too (spec 「항목이 모두 화면 안에 있다」)
    await expect(menu(pg).locator('[role="menuitem"]').last()).toBeInViewport({ ratio: 1 })
  }
  await endsWithRemove(p)
  await noSideScroll(p)
  await shot(p, 'f-fsl-00-menu-phone-390-dark')
  await p.keyboard.press('Escape')
  await expect(menu(p)).toHaveCount(0)
  await menuOf(p, SECRET, { phone: true })
  const secret = await items(p).allInnerTexts()
  expect(secret).not.toContain('팀원에게 공유')
  expect(secret).not.toContain('다른 앱으로 보내기')
  const d = await open(browser, HAYUN, DESK)
  await openChat(d)
  await menuOf(d, QUOTE)
  expect((await items(d).allInnerTexts()).slice(0, 5)).toEqual(want)
  await endsWithRemove(d)
  await shot(d, 'f-fsl-00-menu-pc-1280')
  expect([...p.errors, ...d.errors]).toEqual([])
})

test('F-FSL-01 휴대폰 — 공유 창에 글과 링크, 취소하면 아무 말 없음', async ({ browser }) => {
  for (const theme of ['dark', 'light']) {
    const p = await open(browser, HAYUN, PHONE, { theme, share: theme === 'dark' ? 'take' : 'cancel' })
    await openChat(p, { phone: true })
    await menuOf(p, QUOTE, { phone: true })
    await menu(p).locator('[data-test="file-menu-send-out"]').click()
    const step = p.locator('[data-test="share-link-step"]')
    await expect(step).toHaveAttribute('data-state', 'ready')
    await expect(menu(p).locator('h2')).toHaveText('다른 앱으로 보내기')
    await expect(step.locator('[data-test="share-link-until"]')).toContainText('까지 열려요')
    await expect(step.locator('[data-test="share-link-nobody"]')).toHaveText('아직 열어 본 사람이 없어요')
    await step.locator('[data-test="share-link-send"]').click()
    const got = await p.evaluate(() => window.__shared)
    expect(got.title).toBe(QUOTE)
    expect(got.text).toBe(`정하윤님이 「${QUOTE}」을 보냈어요. 로그인하면 볼 수 있어요.`)
    expect(got.url).toMatch(new RegExp(`^${S.web.replace(/[.]/g, '\\.')}/s/[A-Za-z0-9_-]{54}$`))
    await expect(step.locator('[data-test="share-link-error"]')).toHaveCount(0)
    await noSideScroll(p)
    const box = await menu(p).boundingBox()
    expect(box.x).toBeGreaterThanOrEqual(-1)
    expect(box.x + box.width).toBeLessThanOrEqual(391)
    await shot(p, `f-fsl-01-step-phone-390-${theme}`)
    expect(p.errors).toEqual([])
  }
})

test('F-FSL-02 PC — 링크 복사, 다시 열면 같은 링크', async ({ browser }) => {
  const p = await open(browser, HAYUN, DESK)
  await p.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin: S.web })
  await openChat(p)
  await menuOf(p, QUOTE)
  await menu(p).locator('[data-test="file-menu-send-out"]').click()
  const step = p.locator('[data-test="share-link-step"]')
  await expect(step).toHaveAttribute('data-state', 'ready')
  await expect(step.locator('[data-test="share-link-send"]')).toHaveCount(0)
  await step.locator('[data-test="share-link-copy"]').click()
  await expect(step.locator('[data-test="share-link-note"]')).toHaveText('링크를 복사했어요')
  const clip = await p.evaluate(() => navigator.clipboard.readText())
  const [words, url] = clip.split('\n')
  expect(words).toBe(`정하윤님이 「${QUOTE}」을 보냈어요. 로그인하면 볼 수 있어요.`)
  expect(url).toMatch(/\/s\/[A-Za-z0-9_-]{54}$/)
  await shot(p, 'f-fsl-02-copied-pc-1280')
  await p.keyboard.press('Escape')
  await menuOf(p, QUOTE)
  await menu(p).locator('[data-test="file-menu-send-out"]').click()
  await expect(step).toHaveAttribute('data-state', 'ready')
  await expect(step.locator('[data-test="share-link-addr"] .u')).toHaveAttribute('title', url)
  expect((await S.q(`select count(*)::int as n from pro_share_links where owner_id=$1 and revoked_at is null`, [HAYUN.id]))[0].n).toBe(1)
})

test('F-FSL-03 로그인 전 — 보낸 사람과 이름만, 카톡 안 브라우저는 바깥 브라우저로', async ({ browser }) => {
  const link = await linkOf(HAYUN, QUOTE)
  const p = await open(browser, null, PHONE, { theme: 'dark' })
  await p.goto(`/s/${tokenOf(link)}`)
  const page = p.locator('[data-test="share-link-page"]')
  await expect(page).toHaveAttribute('data-state', 'peek')
  await expect(page.locator('[data-test="share-link-from"]')).toHaveText('정하윤님이 파일을 보냈어요')
  await expect(page.locator('[data-test="share-link-file"]')).toContainText(QUOTE)
  await expect(page.locator('[data-test="share-link-sign-in"]')).toBeVisible()
  await expect(page.locator('img, video, audio, iframe')).toHaveCount(0)
  expect(p.urls.filter((u) => /\/raw\b|\/storage\/v1\//.test(u))).toEqual([])
  await expect(page.locator('[data-test="share-link-inapp"]')).toHaveCount(0)
  await noSideScroll(p)
  await shot(p, 'f-fsl-03-before-sign-in-phone-390-dark')
  // inside KakaoTalk: Google's sign-in is refused there — the same address in Chrome
  const k = await open(browser, null, KAKAO)
  await k.goto(`/s/${tokenOf(link)}`)
  const inapp = k.locator('[data-test="share-link-inapp"]')
  await expect(inapp).toContainText('카카오톡 안의 브라우저에서는 Google 로그인이 되지 않아요')
  const out = inapp.locator('[data-test="share-link-open-browser"]')
  await expect(out).toHaveText('Chrome 에서 열기')
  expect(await out.getAttribute('href')).toMatch(new RegExp(`^intent://[^#]+/s/${tokenOf(link)}#Intent;scheme=http;package=com\\.android\\.chrome;`))
  await shot(k, 'f-fsl-03-kakaotalk-phone-390')
  expect([...p.errors, ...k.errors]).toEqual([])
})

test('F-FSL-04 처음 가입하고 바로 본다 — 처음 안내 없이, 팀에는 들지 않는다', async ({ browser }) => {
  const link = await linkOf(HAYUN, QUOTE)
  const p = await open(browser, null, PHONE)
  await p.goto(`/s/${tokenOf(link)}`)
  await p.locator('[data-test="share-link-sign-in"]').click()
  await expect(p).toHaveURL(/\/login$/)
  await expect(p.locator('[data-test="login-for-link"]')).toContainText('정하윤님이 보낸 파일을 보려면 로그인해 주세요.')
  await shot(p, 'f-fsl-04-login-phone-390')
  await p.locator('input[type="email"]').fill(NEW_EMAIL)
  await p.getByRole('button', { name: '계속', exact: true }).click()
  await p.locator('.code input').first().fill('000000')
  await expect(p).toHaveURL(new RegExp(`/s/${tokenOf(link)}$`), { timeout: 60_000 })
  const view = p.locator('[data-test="share-link-page"]')
  // new here: the year of birth first (the onboarding's years — this year − 14 at the top); nothing recorded yet
  await expect(view).toHaveAttribute('data-state', 'age')
  await expect(view.locator('[data-test="share-link-age"]')).toHaveText('태어난 해가 언제인가요?')
  await expect(view.locator('[data-test="share-link-age-from"]')).toContainText('정하윤')
  const top = new Date().getFullYear() - 14
  expect((await view.locator('[data-test="share-link-age-year"] option').allInnerTexts()).slice(1, 3)).toEqual([String(top), String(top - 1)])
  expect((await S.q('select count(*)::int as n from pro_share_link_views v join auth.users a on a.id=v.viewer_id where a.email=$1', [NEW_EMAIL]))[0].n).toBe(0)
  await shot(p, 'f-fsl-04-age-phone-390')
  await view.locator('[data-test="share-link-age-year"]').selectOption(String(top - 20))
  await view.locator('[data-test="share-link-age-go"]').click()
  await expect(view).toHaveAttribute('data-state', 'view')
  const img = view.locator('[data-test="share-link-image"]')
  await expect(img).toBeVisible()
  await expect.poll(() => img.evaluate((i) => i.complete && i.naturalWidth)).toBeGreaterThan(100)
  await expect(view.locator('[data-test="share-link-download"]')).toBeVisible()
  expect(await p.evaluate(() => sessionStorage.getItem('pgl-share-link'))).toBeNull()
  expect(p.urls.some((u) => u.includes('/welcome/'))).toBe(false)
  await noSideScroll(p)
  await shot(p, 'f-fsl-04-signed-up-view-phone-390')
  const [u] = await S.q('select id from auth.users where email=$1', [NEW_EMAIL])
  expect((await S.q('select count(*)::int as n from pro_team_members where tenant_id=$1 and user_id=$2', [TENANT, u.id]))[0].n).toBe(0)
  expect(p.errors).toEqual([])
})

test('F-FSL-05 이미 로그인한 팀원 — 곧바로 파일, PDF 는 새 창', async ({ browser }) => {
  const link = await linkOf(HAYUN, PLAN)
  const p = await open(browser, DOYUN, DESK, { theme: 'dark' })
  await p.goto(`/s/${tokenOf(link)}`)
  const view = p.locator('[data-test="share-link-page"]')
  await expect(view).toHaveAttribute('data-state', 'view')
  await expect(view.locator('[data-test="share-link-name"]')).toHaveText(PLAN)
  await expect(view.locator('[data-test="share-link-seen"]')).toHaveText('내가 연 것은 보낸 사람에게 내 이름 · 주소와 함께 보여요')
  const [tab] = await Promise.all([p.context().waitForEvent('page'), view.locator('[data-test="share-link-pdf"]').click()])
  // (headless Chrome hands a PDF tab to its viewer or a download — the address and what it answers are what count)
  await expect.poll(() => tab.url()).toMatch(/\/api\/share-links\/[0-9a-f-]{36}\/raw\?u=.+&inline=1&sig=/)
  const res = await p.request.get(tab.url())
  expect(res.status()).toBe(200)
  expect(res.headers()['content-type']).toBe('application/pdf')
  expect(res.headers()['content-disposition']).toMatch(/^inline;/)
  expect((await res.body()).subarray(0, 5).toString()).toBe('%PDF-')
  await shot(p, 'f-fsl-05-teammate-pdf-pc-1280-dark')
  await tab.close()
  expect(p.errors).toEqual([])
})

test('F-FSL-06 다른 회사 주소 · 추측한 값 — 꺼졌거나 기간이 끝났어요', async ({ browser }) => {
  const link = await linkOf(HAYUN, QUOTE)
  const p = await open(browser, null, PHONE, { host: 'localhost' })
  await p.goto(`/s/${tokenOf(link)}`)
  await expect(p.locator('[data-test="share-link-gone"]')).toHaveText('이 링크는 꺼졌거나 기간이 끝났어요.')
  const q = await open(browser, null, PHONE)
  const t = tokenOf(link)
  await q.goto(`/s/${t.slice(0, 40)}${t[40] === 'A' ? 'B' : 'A'}${t.slice(41)}`)
  await expect(q.locator('[data-test="share-link-gone"]')).toBeVisible()
  await shot(q, 'f-fsl-06-gone-phone-390')
})

test('F-FSL-07 보낸 사람 — 열어 본 사람, 끄기, 새 링크', async ({ browser }) => {
  const link = await linkOf(HAYUN, QUOTE)
  // 서도윤 looks once more (signed in)
  const d = await open(browser, DOYUN, PHONE)
  await d.goto(`/s/${tokenOf(link)}`)
  await expect(d.locator('[data-test="share-link-page"]')).toHaveAttribute('data-state', 'view')
  const p = await open(browser, HAYUN, PHONE)
  await openChat(p, { phone: true })
  await menuOf(p, QUOTE, { phone: true })
  await menu(p).locator('[data-test="file-menu-send-out"]').click()
  const step = p.locator('[data-test="share-link-step"]')
  const rows = step.locator('[data-test="share-link-viewer"]')
  await expect(rows).toHaveCount(2)
  await expect(rows.filter({ hasText: '서도윤' })).toContainText('열어 봄 · 방금 · 1번')
  await expect(rows.filter({ hasText: NEW_EMAIL })).toContainText('1번')
  await shot(p, 'f-fsl-07-viewers-phone-390')
  await step.locator('[data-test="share-link-turn-off"]').click()
  await expect(step.locator('[data-test="share-link-confirm"]')).toContainText('끌까요? 이 링크로는 아무도 볼 수 없게 돼요.')
  await step.locator('[data-test="share-link-confirm-off"]').click()
  await expect(step).toHaveAttribute('data-state', 'off')
  await shot(p, 'f-fsl-07-off-phone-390')
  await d.reload()
  await expect(d.locator('[data-test="share-link-gone"]')).toBeVisible()
  await step.locator('[data-test="share-link-new"]').click()
  await expect(step).toHaveAttribute('data-state', 'ready')
  const fresh = await step.locator('[data-test="share-link-addr"] .u').getAttribute('title')
  expect(fresh).not.toContain(tokenOf(link))
  await expect(step.locator('[data-test="share-link-nobody"]')).toBeVisible()
  await d.goto(`/s/${tokenOf(link)}`)
  await expect(d.locator('[data-test="share-link-gone"]')).toBeVisible()
})

test('F-FSL-08 30일이 지난 링크', async ({ browser }) => {
  const link = await linkOf(HAYUN, PLAN)
  await S.q(`update pro_share_links set expires_at = now() - interval '1 second' where id=$1`, [link.id])
  const p = await open(browser, DOYUN, PHONE)
  await p.goto(`/s/${tokenOf(link)}`)
  await expect(p.locator('[data-test="share-link-gone"]')).toBeVisible()
})

test('F-FSL-09 Google 로그인(돌아오는 /auth/done)도 그 파일로 — 처음 화면 · /api/me 없이', async ({ browser }) => {
  const link = await linkOf(HAYUN, QUOTE)
  const p = await open(browser, null, PHONE)
  await p.goto(`/s/${tokenOf(link)}`)
  await p.locator('[data-test="share-link-sign-in"]').click()
  await expect(p).toHaveURL(/\/login$/)
  // Google's part stood in for: the sign-in this tab started (src/signInNonce.js) comes back to /auth/done with a real session
  const n = 'ab'.repeat(24)
  await p.evaluate((v) => sessionStorage.setItem('pgl-sign-in', JSON.stringify({ n: v, at: Date.now(), via: 'own' })), n)
  const login = await S.api(null, '/auth/email/verify', { method: 'POST', body: { email: DOYUN.email, code: '000000' } })
  await p.goto(`/auth/done?n=${n}#${encodeURIComponent(JSON.stringify(login))}`)
  await expect(p).toHaveURL(new RegExp(`/s/${tokenOf(link)}$`))
  await expect(p.locator('[data-test="share-link-page"]')).toHaveAttribute('data-state', 'view')
  expect(p.urls.some((u) => /\/api\/me\b/.test(u))).toBe(false)
  expect(p.errors).toEqual([])
})

test('F-FSL-10 나이 확인 — 만 14세 미만은 보지 못하고 기록도 남지 않는다', async ({ browser }) => {
  const link = await linkOf(HAYUN, QUOTE)
  const p = await open(browser, null, PHONE)
  await p.goto(`/s/${tokenOf(link)}`)
  await p.locator('[data-test="share-link-sign-in"]').click()
  await p.locator('input[type="email"]').fill(YOUNG_EMAIL)
  await p.getByRole('button', { name: '계속', exact: true }).click()
  await p.locator('.code input').first().fill('000000')
  const view = p.locator('[data-test="share-link-page"]')
  await expect(view).toHaveAttribute('data-state', 'age', { timeout: 60_000 })
  const younger = new Date().getFullYear() - 13
  await view.locator('[data-test="share-link-age-year"]').selectOption(String(younger))
  await view.locator('[data-test="share-link-age-go"]').click()
  await expect(view.locator('[data-test="share-link-under-age"]')).toHaveText('만 14세 이상만 볼 수 있어요.')
  await expect(view.locator('img, video, audio')).toHaveCount(0)
  expect(p.urls.filter((u) => /\/raw\?/.test(u))).toEqual([])
  const [u] = await S.q('select id from auth.users where email=$1', [YOUNG_EMAIL])
  expect((await S.q('select count(*)::int as n from pro_share_link_views where viewer_id=$1', [u.id]))[0].n).toBe(0)
  expect((await S.q('select birth_year from pro_profile where user_id=$1', [u.id]))[0]?.birth_year ?? null).toBeNull()
  await shot(p, 'f-fsl-10-under-age-phone-390')
  // back again: still asked, still nothing shown
  await p.reload()
  await expect(view).toHaveAttribute('data-state', 'age')
  expect(p.errors).toEqual([])
})
