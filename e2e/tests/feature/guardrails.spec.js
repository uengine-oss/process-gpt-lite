// 브라우저 에이전트의 가드레일 — 설정 화면 · 채팅 · 증거 (spec openspec/specs/guardrails). 2026-12-02 사용자: 「올릴때 또 물어본다.. 이것도
// 가드레일짓인가? 이러면 못쓴다.」 · 「조직설정에서 가드레일 항목들 설정하는 화면을 제공해주고 관리자는 채팅으로도 가드레일 설정을 할 수 있다. 그
// 결정순간의 지시했던 순간은 증거로 기록한다」. Fictional people:
//   정하윤 — the company's administrator: changes items on the screen (1280 · 390) and by words in her chat (a confirm card)
//   윤태호 — a teammate: reads the items, asks in the chat and gets 「관리자에게 부탁하기」 — nothing changes
// The chat's router is a fake OpenAI-compatible server of this file: a request that offers the change_guardrail tool gets that tool with
// {item: publish, decision: allow, sites: [studio.youtube.com]} — the model's own reading in production; the judge's question 「does this
// change a guardrail?」 (asked of an administrator's words that name a service, before the shortcut to the agent) is answered yes; every
// other model call 503.
// F-GR-01 정하윤 (1280): Settings › 정책·가드레일 — the 「브라우저 에이전트」 group, eight items at today's defaults; 「확실하지 않은 동작」 →
//         허용 on studio.youtube.com with a reason → the chip, the site, the history (화면 · 정하윤 · the reason); the evidence row
// F-GR-02 정하윤 (390, dark too): 「결제 · 구매」 → 허용 takes one more confirmation (저장 stays off until 「알고 바꿉니다」); no sideways scroll
// F-GR-03 정하윤 (1280): in the chat 「유튜브 스튜디오에서는 공개로 바꾸는 것도 묻지 말고 바로 해 줘」 → the card 「가드레일 바꾸기: 게시 · 공개 범위
//         바꾸기 묻기 → 허용(studio.youtube.com에서만)」 with her words → nothing changed yet → 「바꾸기」 → changed → 「설정에서 보기」 → the
//         item's history: 채팅, her words, 「지시한 메시지 보기」 → her message in the chat
// F-GR-04 윤태호 (390): the same words → 「가드레일은 회사 관리자만 바꿀 수 있어요」 and 「관리자에게 부탁하기」 → 정하윤 gets a notice; nothing
//         changed. His settings are read only, and the history shows who and when but not her words
// F-GR-05 (change browser-agent-keeps-goal) 「물어야 할지 에이전트가 스스로 판정」: 켜진 채로 시작 · 정하윤(1280)이 끄고 다시 켜면 변경 기록 두 줄 ·
//         390 밝은 · 어두운 화면에서 옆으로 넘치지 않음 · 윤태호는 읽기만
// It starts its own stack (lib/localStack.js: a BFF in tenant guardrails-e2e and Vite, on free ports from 8850 · 5250; PRO_SCENARIOS=off as
// in production — the 정책·가드레일 tab is there anyway). The local database needs server/sql/075_guardrail_changes.sql.
//   cd e2e && npx playwright test --project=feature tests/feature/guardrails.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/guardrails/e2e/results')
const DESK = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 1, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const SAID = '유튜브 스튜디오에서는 공개로 바꾸는 것도 묻지 말고 바로 해 줘'
const LINE = '가드레일 바꾸기: 게시 · 공개 범위 바꾸기 묻기 → 허용(studio.youtube.com에서만)'
// (the router's own acknowledgement — never posted for a guardrail change: the card is the answer)
const ACK = '아래 카드에서 확인하면 바꿀게요.'
let S, HY, TH, model
const routed = [] // the router calls the fake model answered
const judged = [] // the judge's readings of an administrator's words (a shortcut would have taken them past the router)

function startModel() {
  const srv = http.createServer(async (req, res) => {
    let raw = ''
    for await (const c of req) raw += c
    const b = (() => { try { return JSON.parse(raw) } catch { return {} } })()
    const tools = (b.tools || []).map((t) => t.function?.name)
    const user = String([...(b.messages || [])].reverse().find((m) => m.role === 'user')?.content || '')
    // the judge's reading of an administrator's words before a shortcut (lib/guardrailChat.js guardrailAsked): these are a guardrail change
    if (req.url.includes('/chat/completions') && /- guardrail: /.test(user)) {
      judged.push(user)
      res.writeHead(200, { 'content-type': 'application/json' })
      return res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify({ key: 'guardrail', confidence: 0.95 }) }, finish_reason: 'stop' }] }))
    }
    if (!req.url.includes('/chat/completions') || !tools.includes('change_guardrail')) { res.writeHead(503); return res.end('{}') }
    routed.push(String([...(b.messages || [])].reverse().find((m) => m.role === 'user')?.content || ''))
    const args = { item: 'publish', decision: 'allow', sites: ['studio.youtube.com'], ack: ACK }
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: null, tool_calls: [{ id: 'c1', type: 'function', function: { name: 'change_guardrail', arguments: JSON.stringify(args) } }] }, finish_reason: 'tool_calls' }] }))
  })
  return new Promise((resolve) => srv.listen(0, '127.0.0.1', () => resolve(srv)))
}
async function page(browser, who, { phone = false, dark = false } = {}) {
  const ctx = await browser.newContext({ ...(phone ? PHONE : DESK), baseURL: S.web, colorScheme: dark ? 'dark' : 'light' })
  await ctx.addInitScript(([s, theme]) => { if (window.top === window) { localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', theme) } }, [JSON.stringify(who.session), dark ? 'dark' : 'light'])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const shot = async (p, name) => { await p.waitForTimeout(400); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const item = (p, key) => p.locator(`[data-guardrail="${key}"]`)
const changes = (id) => S.q('select * from pro_guardrail_changes where tenant_id=$1 and policy_id=$2 order by created_at', [S.tenant, id])
const send = async (p, text) => { await p.locator('.composer textarea').first().fill(text); await p.keyboard.press('Enter') }

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  model = await startModel()
  S = await startStack({ tenant: 'guardrails-e2e', apiFrom: 8850, webFrom: 5250, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${model.address().port}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '1',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_ROUTER_TIMEOUT_MS: '15000' } })
  const [t] = await S.q(`select to_regclass('public.pro_guardrail_changes') is not null as on`)
  if (!t.on) throw new Error('the local database has no pro_guardrail_changes — run server/sql/075_guardrail_changes.sql on it first')
  HY = await S.person('pro-rt-guardrails-hy@uengine.org', '정하윤')
  TH = await S.person('pro-rt-guardrails-th@uengine.org', '윤태호')
  for (const p of [HY, TH]) await S.join(p)
  await S.q('update users set is_admin=true where id=$1 and tenant_id=$2', [HY.id, S.tenant])
  await S.q('update users set is_admin=false where id=$1 and tenant_id=$2', [TH.id, S.tenant])
  await S.q('update tenants set owner=$1 where id=$2', [HY.id, S.tenant])
  // (a clean company: today's defaults, no history, empty chats)
  await S.q('delete from pro_policies where tenant_id=$1', [S.tenant])
  await S.q('delete from pro_guardrail_changes where tenant_id=$1', [S.tenant])
  await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1))', [[HY.id, TH.id]])
  await S.q(`delete from notifications where tenant_id=$1 and type='policy'`, [S.tenant])
})
// (a failure leaves the BFF's own log beside the report)
test.afterEach(async ({}, info) => {
  if (info.status !== info.expectedStatus && S) fs.writeFileSync(info.outputPath('bff.log'), S.logs.join(''))
})
test.afterAll(async () => {
  if (S) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1))', [[HY?.id, TH?.id]]).catch(() => {})
    await S.stop()
  }
  model?.close()
})

test('F-GR-01 정하윤(1280): 정책·가드레일 › 브라우저 에이전트 — 여덟 항목이 오늘의 기본값, 「확실하지 않은 동작」을 스튜디오에서만 허용으로 바꾸면 변경 기록에 화면 · 이름 · 까닭', async ({ browser }) => {
  const p = await page(browser, HY)
  await p.goto('/settings/policies')
  const g = p.getByTestId('guardrails')
  await expect(g).toContainText('브라우저 에이전트')
  await expect(g.locator('[data-guardrail]')).toHaveCount(8)
  const chips = async () => Object.fromEntries(await Promise.all(['asked', 'publish', 'send', 'payment', 'irreversible', 'unclear', 'leave', 'account'].map(async (k) => [k, (await item(p, k).getByTestId('guardrail-decision').textContent()).trim()])))
  expect(await chips()).toEqual({ asked: '허용', publish: '묻기', send: '묻기', payment: '묻기', irreversible: '묻기', unclear: '묻기', leave: '묻기', account: '허용' })
  await expect(item(p, 'asked')).toContainText('사람이 시킨 동작(올리기 · 제출 · 저장)')
  const u = item(p, 'unclear')
  await u.getByTestId('guardrail-edit').click()
  await u.getByTestId('guardrail-decide-allow').click()
  await u.getByTestId('guardrail-sites').fill('studio.youtube.com')
  await u.getByTestId('guardrail-reason').fill('스튜디오 화면이 자주 바뀌어 판정이 흐려서')
  await shot(p, 'gr01-edit-1280')
  await u.getByTestId('guardrail-save').click()
  await expect(u.getByTestId('guardrail-decision')).toHaveText('허용')
  await expect(u.getByTestId('guardrail-site')).toHaveText('studio.youtube.com')
  await expect(u).toContainText('그 밖의 사이트')
  const h = u.getByTestId('guardrail-history')
  await expect(h.getByTestId('guardrail-change')).toHaveCount(1)
  await expect(h).toContainText('정하윤')
  await expect(h).toContainText('화면')
  await expect(h.getByTestId('guardrail-change-said')).toHaveText('스튜디오 화면이 자주 바뀌어 판정이 흐려서')
  await shot(p, 'gr01-history-1280')
  const [c] = await changes('browser-ask-unclear')
  expect({ via: c.via, actor: c.actor_id, name: c.actor_name, before: c.before.decide, after: c.after, said: c.instruction, thread: c.thread_id })
    .toEqual({ via: 'settings', actor: HY.id, name: '정하윤', before: 'require_approval', after: { decide: 'allow', sites: ['studio.youtube.com'] }, said: '스튜디오 화면이 자주 바뀌어 판정이 흐려서', thread: null })
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-GR-02 정하윤(390): 「결제 · 구매」를 허용으로 — 한 번 더 확인해야 저장되고, 옆으로 넘치지 않는다(밝은 · 어두운 화면)', async ({ browser }) => {
  for (const dark of [false, true]) {
    const p = await page(browser, HY, { phone: true, dark })
    await p.goto('/settings/policies')
    const pay = item(p, 'payment')
    await expect(pay.getByTestId('guardrail-decision')).toHaveText(dark ? '허용' : '묻기')
    if (!dark) {
      await pay.getByTestId('guardrail-edit').click()
      await pay.getByTestId('guardrail-decide-allow').click()
      await expect(pay.getByTestId('guardrail-floor')).toBeVisible()
      await expect(pay.getByTestId('guardrail-save')).toBeDisabled()
      await pay.getByTestId('guardrail-floor').scrollIntoViewIfNeeded()
      await shot(p, 'gr02-floor-390')
      await pay.getByTestId('guardrail-floor-confirm').check()
      await pay.getByTestId('guardrail-save').click()
      await expect(pay.getByTestId('guardrail-decision')).toHaveText('허용')
      await expect(pay.getByTestId('guardrail-history').getByTestId('guardrail-change')).toHaveCount(1)
      expect((await changes('browser-ask-payment')).map((c) => c.after.decide)).toEqual(['allow'])
    } else {
      await pay.getByTestId('guardrail-history-toggle').click()
      await expect(pay.getByTestId('guardrail-change')).toHaveCount(1)
    }
    expect(await noOverflow(p)).toBe(true)
    await pay.scrollIntoViewIfNeeded()
    await shot(p, dark ? 'gr02-history-390-dark' : 'gr02-history-390')
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-GR-03 정하윤(1280): 채팅의 말 → 확인 카드(그 말 그대로) → 「바꾸기」에서만 바뀌고, 그 항목의 변경 기록에 채팅 · 그 말 · 「지시한 메시지 보기」', async ({ browser }) => {
  const p = await page(browser, HY)
  await p.goto('/chat')
  await send(p, SAID)
  const card = p.getByTestId('guardrail-card').last()
  await expect(card).toBeVisible({ timeout: 60000 })
  await expect(card).toHaveAttribute('data-state', 'pending')
  await expect(p.getByText(LINE).first()).toBeVisible()
  await expect(card.getByTestId('guardrail-card-said')).toHaveText(SAID)
  // (no acknowledgement of the router's own: the card is the answer — independent review)
  await expect(p.getByText(ACK)).toHaveCount(0)
  expect(routed.some((x) => x.includes(SAID))).toBe(true)
  // (「유튜브」 names a connected service: without the judge's reading the message would have gone straight to the agent)
  expect(judged.some((x) => x.includes(SAID))).toBe(true)
  // nothing changed before 「바꾸기」
  expect(await changes('browser-ask-publish')).toEqual([])
  await card.scrollIntoViewIfNeeded()
  await shot(p, 'gr03-card-1280')
  await card.getByTestId('guardrail-card-apply').click()
  await expect(card).toHaveAttribute('data-state', 'applied')
  await expect(card.getByTestId('guardrail-card-done')).toHaveText('바꿨어요. 변경 기록에 이 말과 함께 남았어요.')
  await shot(p, 'gr03-applied-1280')
  const [said] = await S.q(`select m.id from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.role='user' and m.content->>'text'=$2`, [HY.id, SAID])
  const [c] = await changes('browser-ask-publish')
  expect({ via: c.via, said: c.instruction, message: c.message_id, after: c.after, actor: c.actor_id }).toEqual({ via: 'chat', said: SAID, message: said.id, after: { decide: 'allow', sites: ['studio.youtube.com'] }, actor: HY.id })
  // the settings: the item, its history opened by the card's link
  await card.getByTestId('guardrail-card-open').click()
  await expect(p).toHaveURL(/\/settings\/policies\?g=browser-ask-publish/)
  const pub = item(p, 'publish')
  await expect(pub.getByTestId('guardrail-decision')).toHaveText('허용')
  await expect(pub.getByTestId('guardrail-site')).toHaveText('studio.youtube.com')
  const h = pub.getByTestId('guardrail-history')
  await expect(h).toContainText('채팅')
  await expect(h.getByTestId('guardrail-change-said')).toHaveText(SAID)
  await pub.scrollIntoViewIfNeeded()
  await shot(p, 'gr03-history-1280')
  await h.getByTestId('guardrail-change-link').click()
  await expect(p).toHaveURL(new RegExp(`/chat\\?m=${said.id}`))
  const row = p.locator(`.row[data-id="${said.id}"]`)
  await expect(row).toBeVisible({ timeout: 15000 })
  await expect(row).toContainText(SAID)
  await shot(p, 'gr03-message-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-GR-04 윤태호(390): 같은 말 → 「관리자만 바꿀 수 있어요」와 「관리자에게 부탁하기」, 바뀌는 것 없음 — 그의 설정은 읽기만, 지시한 말은 보이지 않는다', async ({ browser }) => {
  const before = (await S.q('select count(*)::int n from pro_guardrail_changes where tenant_id=$1', [S.tenant]))[0].n
  const p = await page(browser, TH, { phone: true })
  await p.goto('/chat')
  await send(p, '게시하는 것도 묻지 말고 해 줘')
  const card = p.getByTestId('guardrail-card').last()
  await expect(card).toBeVisible({ timeout: 60000 })
  await expect(card).toHaveAttribute('data-state', 'not_admin')
  await expect(p.getByText('가드레일은 회사 관리자만 바꿀 수 있어요.', { exact: false }).first()).toBeVisible()
  await expect(card.getByTestId('guardrail-card-apply')).toHaveCount(0)
  await expect(p.getByText(ACK)).toHaveCount(0)
  await card.scrollIntoViewIfNeeded()
  await shot(p, 'gr04-not-admin-390')
  await card.getByTestId('guardrail-card-ask-admin').click()
  await expect(card).toHaveAttribute('data-state', 'asked')
  await expect.poll(async () => (await S.q(`select count(*)::int n from notifications where tenant_id=$1 and type='policy' and user_id::text=$2 and url like '%g=browser-ask-publish%'`, [S.tenant, HY.id]))[0].n).toBe(1)
  expect((await S.q('select count(*)::int n from pro_guardrail_changes where tenant_id=$1', [S.tenant]))[0].n).toBe(before)
  // his settings: read only; the history says who and when, not her words
  await p.goto('/settings/policies')
  const pub = item(p, 'publish')
  await expect(pub.getByTestId('guardrail-decision')).toHaveText('허용')
  await expect(p.getByTestId('guardrail-edit')).toHaveCount(0)
  await pub.getByTestId('guardrail-history-toggle').click()
  const h = pub.getByTestId('guardrail-history')
  await expect(h).toContainText('정하윤')
  await expect(h).toContainText('지시한 말은 관리자만 볼 수 있어요')
  await expect(h.getByTestId('guardrail-change-said')).toHaveCount(0)
  await expect(h.getByTestId('guardrail-change-link')).toHaveCount(0)
  expect(await noOverflow(p)).toBe(true)
  await pub.scrollIntoViewIfNeeded()
  await shot(p, 'gr04-readonly-390')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-GR-05 에이전트가 스스로 판정: 켜진 채로 시작하고, 관리자가 끄고 켜면 변경 기록에 남는다 · 휴대폰 · 읽기만', async ({ browser }) => {
  await S.q('delete from pro_policies where tenant_id=$1 and id=$2', [S.tenant, 'browser-self-check'])
  const p = await page(browser, HY)
  await p.goto('/settings/policies')
  const c = p.getByTestId('self-check'), sw = c.getByTestId('self-check-switch')
  await expect(sw).toHaveAttribute('aria-checked', 'true')
  await expect(c).toContainText('따로 확인하는 것보다 약해요')
  await expect(c).toContainText('결제 · 구매는 늘 먼저 물어요(장바구니에 담는 것은')
  await expect(c.getByTestId('self-check-unused')).toHaveCount(0)
  await shot(p, 'gr05-self-check-1280')
  await c.getByTestId('self-check-history').click()
  await expect(c.getByTestId('guardrail-history')).toContainText('기본값 그대로예요')
  await sw.click()
  await expect(sw).toHaveAttribute('aria-checked', 'false')
  await expect(c.getByTestId('guardrail-change')).toHaveCount(1)
  await expect(c.getByTestId('guardrail-change')).toContainText('꺼짐')
  await sw.click()
  await expect(sw).toHaveAttribute('aria-checked', 'true')
  await expect(c.getByTestId('guardrail-change')).toHaveCount(2)
  expect((await changes('browser-self-check')).map((x) => [x.actor_name, x.before.enabled, x.after.enabled])).toEqual([['정하윤', true, false], ['정하윤', false, true]])
  expect(p.errors).toEqual([])
  await p.context().close()
  for (const dark of [false, true]) {
    const m = await page(browser, HY, { phone: true, dark })
    await m.goto('/settings/policies')
    await expect(m.getByTestId('self-check-switch')).toBeVisible()
    expect(await noOverflow(m)).toBe(true)
    await shot(m, `gr05-self-check-390${dark ? '-dark' : ''}`)
    await m.context().close()
  }
  const t = await page(browser, TH, { phone: true })
  await t.goto('/settings/policies')
  await expect(t.getByTestId('self-check-state')).toHaveText('켜짐')
  await expect(t.getByTestId('self-check-switch')).toHaveCount(0)
  await t.context().close()
})
