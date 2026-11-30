// 메일에서 채팅 · 프로젝트로 이어서 (스펙 openspec/specs/mail-card-actions · openspec/specs/chat-to-project, 화면 MailFollowRow.vue · MailReplySheet.vue ·
// ProjectOfferCard.vue, 서버 lib/mailFollow.js PROJECT_FOLLOW · lib/chatProject.js offerFromMail). 2026-11-30 휴대폰 녹화(갤럭시, 운영):
//   「채팅에서 이어서 누르면 채팅 열게 하면 아무 반응이 안 일어나 … 채팅으로 가긴 하는데 이게 열려 있어서 그런지 화면이 이런식이야. 이게 닫으면 이렇게
//   나오긴 하네」 · 「저기 화면이 닫히든지 해야 모바일에서는 특히 저게 가려지거든」 — Home › 팀 메시지 › 메일 에서 연 메일의 「채팅 열기」 뒤에도 메일함(메신저)이
//   채팅을 덮고 있었다.
//   「여러가지 이메일을 받았을 때 채팅으로 시작하기도 있지만 프로젝트를 시작할 수도 있거든 … 프로젝트로 시작하기 또 하나 만들어주는 게 좋을 거 같아」 ·
//   「혹은 프로젝트 룸에서 해가지고 어떤 특정 프로젝트를 선택해서 들어갈 수도 있어」.
//   F-MJ-01 휴대폰 390: 메일함(메신저 › 메일)에서 연 메일 → 「채팅에서 이어서」 · 「채팅 열기」 → 시트도 메일함도 닫히고 채팅이 보임, 입력창에 메일 칩, 입력창에 초점 ·
//           할 일 줄에 「채팅에서 이어서」 바로 뒤 「프로젝트로 시작」 · 「프로젝트에서 이어서」(줄은 옆으로 밀림, 화면은 옆으로 밀리지 않음)
//   F-MJ-02 휴대폰 390: 「프로젝트로 시작」 → 「카드 만들기」 → 시트 · 메일함이 닫히고 채팅에 확인 카드(출처 = 이 메일, 아직 아무것도 만들지 않음) → 「만들기」 →
//           「프로젝트」 탭에 생김 · 프로젝트에 「받은 메일 「…」에서 시작한 프로젝트예요」와 메일 칩 · 칩을 누르면 그 메일
//   F-MJ-03 휴대폰 390: 「프로젝트에서 이어서」 → 내 프로젝트 목록(새것이 위, 길면 찾기) → 하나를 누르면 그 프로젝트 방이 열리고 입력창에 메일 칩 · 초점
//   F-MJ-04 PC 1280: 떠 있는 메일함은 닫히고(채팅을 덮음), 옆에 붙인 메일함은 그대로(채팅을 덮지 않음) — 어느 쪽이든 채팅 입력창에 메일 칩
// 자기 스택(lib/localStack.js — 회사 mail-project-ui, BFF 9071 · Vite 5471 부터 빈 곳)을 띄우고 지운다. 가짜 모델 · 가짜 deepagents 는 이 파일이 빈 포트에
// 띄운다 — 실제 모델 · 에이전트는 부르지 않는다. 메일함은 데모 메일함(보내지 않음). 사람 · 회사 · 메일은 지어낸 것이다(정하윤, 한빛상사 이도현).
//   ~/.claude/tools/lite/reclock.sh run mail-to-project -- bash -c 'cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/mail-to-project.spec.js'
import { test, expect } from '@playwright/test'
import http from 'node:http'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/mail-card-actions/e2e/results')
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'mail-project-ui'
const SENDER = '이도현 <dohyun@hanbit-trading.example>'
const SUBJECT = '물류센터 이전 협력 요청드립니다'
const BODY = '정하윤 님, 안녕하세요. 한빛상사 이도현입니다.\n내년 2월 물류센터 이전을 앞두고 재고 이관 계획을 함께 세우고 싶습니다.\n이관 대상 품목 목록과 일정표 초안을 다음 주까지 받아 볼 수 있을까요?\n\n이도현 드림'
const DRAFT = { title: '한빛상사 물류센터 이전', intent: '재고 이관 계획과 일정표 초안을 만든다', background: '한빛상사의 협력 요청 메일에서 시작했어요', deliverables: ['이관 대상 품목 목록', '일정표 초안'], templates: [] }

// ---- the fake model: the project card's JSON; every reading (the follow-up judge, the card's kind …) its last option (none · other) ----
const llm = { drafts: [] }
function answerLlm(b) {
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) {
    const options = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => ({ letter: m[1], label: m[2] }))
    const pick = (options.at(-1) || { letter: 'A' }).letter
    const other = options.find((o) => o.letter !== pick)?.letter || 'Z'
    return { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }, { token: other, logprob: Math.log(0.1) }] }] } }] }
  }
  let content = b.response_format ? '{}' : 'OK'
  if (sys.startsWith('너는 채팅에서 하던 이야기를')) { llm.drafts.push(String(b.messages?.[1]?.content || '')); content = JSON.stringify(DRAFT) }
  else if (b.tools) content = 'DELEGATE'
  return { choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }
}
let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let S, HY, CARD, PROJECTS = []

async function cleanData() {
  if (!HY) return
  await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [HY.id]).catch(() => {})
  await S.q('delete from pro_thread_folders where thread_id in (select id from pro_threads where user_id=$1)', [HY.id]).catch(() => {})
  await S.q(`delete from pro_threads where user_id=$1 and kind <> 'chat'`, [HY.id]).catch(() => {})
  for (const t of ['pro_actions', 'pro_demo_mail', 'pro_mail_accounts']) await S.q(`delete from ${t} where user_id=$1`, [HY.id]).catch(() => {})
}
test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const llmPort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(answerLlm(b)))
  }))
  const agentPort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    if (b.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: b.conversation_id })}\n\n`)
    res.write(`data: ${JSON.stringify({ type: 'done', content: '확인했어요.' })}\n\n`)
    res.end()
  }))
  S = await startStack({ tenant: TENANT, apiFrom: 9071, webFrom: 5471, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
  } })
  // (the BFF itself answers there — not another server on the same port)
  const cfg = await S.api(null, '/config')
  if (!cfg || typeof cfg !== 'object' || Array.isArray(cfg)) throw new Error(`port ${S.apiPort} answers as another server, not this stack's BFF`)
  console.log(`[mail-project] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  HY = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '정하윤')
  await S.join(HY)
  await S.api(HY.token, '/team')
  await S.api(HY.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  await cleanData()
  // a demo mailbox with the mail, and the card the triage made from it (a task card: 「에이전트에게 맡기기」 is its own work)
  await S.q(`insert into pro_mail_accounts(user_id, provider, address) values ($1,'demo',$2) on conflict (user_id) do update set provider='demo', address=$2`, [HY.id, HY.email])
  const mailId = `demo-mj-${crypto.randomBytes(4).toString('hex')}`
  await S.q('insert into pro_demo_mail(user_id, mail_id, sender, subject, body) values ($1,$2,$3,$4,$5)', [HY.id, mailId, SENDER, SUBJECT, BODY])
  ;[CARD] = await S.q(`insert into pro_actions(user_id, verb, text, prompt, source) values ($1,'Review',$2,$3,$4) returning *`,
    [HY.id, '한빛상사 물류센터 이전 협력 요청 검토', '한빛상사의 물류센터 이전 협력 요청을 검토해 주세요.', { mail_id: mailId, from: SENDER, subject: SUBJECT, kind: 'task' }])
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  await cleanData()
  if (HY) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [HY.id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [HY.id]).catch(() => {})
    await S.q('delete from pro_team_members where user_id=$1', [HY.id]).catch(() => {})
    await S.q('delete from pro_profile where user_id=$1', [HY.id]).catch(() => {})
  }
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

async function open(browser, who, opts, { theme = 'light', dock = null } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th, d]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    try { if (d) localStorage.setItem('pgl-messenger-dock', d); else localStorage.removeItem('pgl-messenger-dock') } catch { /* none */ }
  }, [JSON.stringify(who.session), theme, dock ? JSON.stringify(dock) : ''])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
const sheetOf = (p) => p.locator('[data-test="mail-sheet"]')
const composer = (p) => p.locator('[data-test="chat-composer"]').last()
const mailChip = (p) => composer(p).locator('[data-test="chat-ref-chip"][data-kind="mail"]')
// the mailbox as in the recording: (phone) Home › 팀 메시지 · (PC) the top bar's 메시지 → the 메일 chip → the mail's card → its sheet
async function sheetFromInbox(p, { phone = true } = {}) {
  await p.goto('/chat')
  if (phone) {
    await p.locator('.seg button').filter({ hasText: /^(홈|Home)$/ }).click()
    await p.locator('button.msgs').click()
  } else await p.locator('button.msg-btn').click()
  await p.locator('[data-test="messenger"]').waitFor()
  await p.locator('[data-test="msg-chip-mail"]').click()
  await p.locator('[data-test="msg-mail-card"]').filter({ hasText: SUBJECT }).click()
  const sheet = sheetOf(p)
  await expect(sheet.locator('[data-test="follow-chat"]')).toBeVisible({ timeout: 20000 })
  return sheet
}

test('F-MJ-01 휴대폰 390: 메일함에서 연 메일 → 「채팅에서 이어서」 · 「채팅 열기」 → 시트도 메일함도 닫히고 채팅에 메일 칩 · 초점, 줄에 프로젝트 두 가지', async ({ browser }) => {
  const p = await open(browser, HY, PHONE)
  const sheet = await sheetFromInbox(p)
  // the row: 「프로젝트로 시작」 · 「프로젝트에서 이어서」 right after 「채팅에서 이어서」 — a full row scrolls sideways, the page does not
  const row = sheet.locator('[data-test="follow-row"]')
  const labels = await row.locator('[data-test^="follow-"][data-do]').allTextContents()
  const at = labels.indexOf('채팅에서 이어서')
  expect(at).toBeGreaterThanOrEqual(0)
  expect(labels.slice(at, at + 3)).toEqual(['채팅에서 이어서', '프로젝트로 시작', '프로젝트에서 이어서'])
  expect(await row.evaluate((el) => el.scrollWidth > el.clientWidth), '줄은 옆으로 밀림').toBe(true)
  await noSideScroll(p)
  await shot(p, 'f-mj-01a-row-phone')
  await row.locator('[data-test="follow-chat"]').click()
  await expect(sheet.locator('[data-test="follow-say"]')).toContainText('채팅 입력창에 이 메일을 멘션으로 붙여요')
  await sheet.locator('[data-test="follow-go"]').click()
  // what covered the chat is gone: the sheet, the mailbox (the messenger), Home
  await expect(sheetOf(p)).toHaveCount(0)
  await expect(p.locator('[data-test="messenger"]')).toHaveCount(0)
  await expect(p.locator('button.msgs')).toHaveCount(0)
  await expect(mailChip(p)).toHaveAttribute('data-state', 'ready', { timeout: 15000 })
  await expect(mailChip(p)).toContainText(SUBJECT)
  await expect(mailChip(p)).toContainText('이도현')
  await expect(composer(p).locator('textarea')).toBeFocused()
  await expect(composer(p)).toBeInViewport()
  await noSideScroll(p)
  await shot(p, 'f-mj-01b-chat-with-mail-phone')
  // (the chip is the chat's: taken off again so the next test starts clean)
  await mailChip(p).locator('button.x').click()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MJ-02 휴대폰 390: 「프로젝트로 시작」 → 채팅에 확인 카드(출처 = 이 메일) → 「만들기」 → 「프로젝트」 탭 · 프로젝트에 메일 칩', async ({ browser }) => {
  test.setTimeout(180_000)
  const p = await open(browser, HY, PHONE)
  const sheet = await sheetFromInbox(p)
  await sheet.locator('[data-test="follow-project"]').click()
  const say = sheet.locator('[data-test="follow-say"]')
  await expect(say).toHaveAttribute('data-key', 'project')
  await expect(say).toContainText('카드에서 확인하고 「만들기」를 눌러야 프로젝트가 생겨요')
  await expect(say.locator('[data-test="follow-go"]')).toHaveText('카드 만들기')
  await shot(p, 'f-mj-02a-project-says-phone')
  const drafts = llm.drafts.length
  await say.locator('[data-test="follow-go"]').click()
  // the sheet and the mailbox close; the chat shows the card about this mail — nothing made yet
  const card = p.locator('[data-test="project-offer"][data-state="offered"]').last()
  await expect(card).toBeVisible({ timeout: 30000 })
  await expect(sheetOf(p)).toHaveCount(0)
  await expect(p.locator('[data-test="messenger"]')).toHaveCount(0)
  await expect(card).toBeInViewport()
  expect(llm.drafts.length).toBe(drafts + 1)
  expect(llm.drafts.at(-1)).toContain('재고 이관 계획을 함께 세우고 싶습니다')
  await expect(card.locator('[data-test="offer-title"]')).toHaveValue(DRAFT.title)
  await expect(card.locator('[data-test="offer-source"]')).toHaveText(`받은 메일 「${SUBJECT}」 · 이도현`)
  await expect(card.locator('[data-test="offer-doc"]')).toHaveCount(0)
  expect((await S.api(HY.token, '/threads?kind=project')).length).toBe(0)
  await noSideScroll(p)
  await shot(p, 'f-mj-02b-offer-card-phone')
  await card.locator('[data-test="offer-make"]').click()
  const made = p.locator('[data-test="project-offer"][data-state="made"]').last()
  await expect(made).toBeVisible({ timeout: 20000 })
  const pid = await made.locator('[data-test="offer-made"]').getAttribute('data-project')
  await expect(p.locator(`[data-test="moved-to-project"][data-project="${pid}"]`)).toContainText(`프로젝트를 만들었어요 · ${DRAFT.title}`)
  await shot(p, 'f-mj-02c-made-phone')
  // the 프로젝트 tab
  await p.locator('.seg button').filter({ hasText: /^(프로젝트|Projects)$/ }).click()
  await expect(p.locator(`.plist [data-project="${pid}"]`)).toContainText(DRAFT.title, { timeout: 20000 })
  await shot(p, 'f-mj-02d-projects-tab-phone')
  // the project: where it came from — the mail's chip, which opens that mail
  await p.locator(`.plist [data-project="${pid}"]`).click()
  await expect(p).toHaveURL(new RegExp(`/projects/${pid}`))
  const line = p.locator('.bubble.agent').filter({ hasText: `받은 메일 「${SUBJECT}」에서 시작한 프로젝트예요.` })
  await expect(line).toBeVisible({ timeout: 20000 })
  await shot(p, 'f-mj-02e-project-from-mail-phone')
  const chip = p.locator('[data-test="mail-chip"]')
  await expect(chip).toHaveCount(1)
  await expect(chip).toContainText('한빛상사 물류센터 이전 협력 요청 검토')
  await chip.click()
  await expect(sheetOf(p).locator('[data-test="mail-text"]')).toContainText('재고 이관 계획', { timeout: 15000 })
  PROJECTS.push(pid)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MJ-03 휴대폰 390: 「프로젝트에서 이어서」 → 내 프로젝트(새것이 위, 길면 찾기) → 고른 프로젝트 방에 메일 칩 · 초점', async ({ browser }) => {
  // seven more projects of 정하윤's, each a little older than the one before (the one F-MJ-02 made is the newest)
  const names = ['창고 임대 검토', '거래처 정산 정리', '분기 재고 실사', '운송 계약 갱신', '포장재 단가 비교', '반품 절차 개선', '신규 거래처 등록']
  for (const [i, n] of names.entries()) {
    const [t] = await S.q(`insert into pro_threads(user_id,kind,title,updated_at) values ($1,'project',$2, now() - make_interval(mins => $3)) returning id`, [HY.id, n, 10 + i * 10])
    PROJECTS.push(t.id)
  }
  const target = (await S.q(`select id from pro_threads where user_id=$1 and title='운송 계약 갱신'`, [HY.id]))[0].id
  const p = await open(browser, HY, PHONE)
  const sheet = await sheetFromInbox(p)
  await sheet.locator('[data-test="follow-inproject"]').click()
  const say = sheet.locator('[data-test="follow-say"]')
  await expect(say).toContainText('고른 프로젝트의 입력창에 이 메일을 멘션으로 붙여요')
  await expect(say.locator('[data-test="follow-go"]')).toHaveCount(0)
  const items = say.locator('[data-test="follow-project"]')
  await expect(items).toHaveCount(8)
  // the newest first
  await expect(items.nth(0)).toContainText(DRAFT.title)
  await expect(items.nth(1)).toContainText('창고 임대 검토')
  await expect(items.nth(7)).toContainText('신규 거래처 등록')
  await noSideScroll(p)
  await shot(p, 'f-mj-03a-project-picker-phone')
  // long: a search box
  const find = say.locator('[data-test="follow-project-find"]')
  await expect(find).toBeVisible()
  await find.fill('운송')
  await expect(items).toHaveCount(1)
  await find.fill('없는 이름')
  await expect(say.locator('[data-test="follow-project-nomatch"]')).toBeVisible()
  await find.fill('계약')
  await shot(p, 'f-mj-03b-project-search-phone')
  await items.filter({ hasText: '운송 계약 갱신' }).click()
  // that project's room, the mail in its composer, the sheet and the mailbox gone
  await expect(p).toHaveURL(new RegExp(`/projects/${target}`))
  await expect(sheetOf(p)).toHaveCount(0)
  await expect(p.locator('[data-test="messenger"]')).toHaveCount(0)
  await expect(mailChip(p)).toHaveAttribute('data-state', 'ready', { timeout: 15000 })
  await expect(mailChip(p)).toContainText(SUBJECT)
  await expect(composer(p).locator('textarea')).toBeFocused()
  await noSideScroll(p)
  await shot(p, 'f-mj-03c-project-room-with-mail-phone')
  await mailChip(p).locator('button.x').click()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MJ-04 PC 1280: 떠 있는 메일함은 닫히고, 옆에 붙인 메일함은 그대로 — 채팅 입력창에 메일 칩', async ({ browser }) => {
  // floating (over a veil — it covers the chat): closed
  let p = await open(browser, HY, DESK)
  let sheet = await sheetFromInbox(p, { phone: false })
  await expect(p.locator('[data-test="messenger"]')).toHaveAttribute('data-dock', 'float')
  await sheet.locator('[data-test="follow-chat"]').click()
  await sheet.locator('[data-test="follow-go"]').click()
  await expect(sheetOf(p)).toHaveCount(0)
  await expect(p.locator('[data-test="messenger"]')).toHaveCount(0)
  await expect(mailChip(p)).toHaveAttribute('data-state', 'ready', { timeout: 15000 })
  await expect(composer(p).locator('textarea')).toBeFocused()
  await shot(p, 'f-mj-04a-float-closed-desk')
  await mailChip(p).locator('button.x').click()
  expect(p.errors).toEqual([])
  await p.context().close()
  // docked beside the page (it does not cover the chat): it stays
  p = await open(browser, HY, DESK, { dock: { dock: 'left', width: 420 } })
  sheet = await sheetFromInbox(p, { phone: false })
  await expect(p.locator('[data-test="messenger"]')).toHaveAttribute('data-dock', 'left')
  await sheet.locator('[data-test="follow-chat"]').click()
  await sheet.locator('[data-test="follow-go"]').click()
  await expect(sheetOf(p)).toHaveCount(0)
  await expect(p.locator('[data-test="messenger"]')).toBeVisible()
  await expect(mailChip(p)).toHaveAttribute('data-state', 'ready', { timeout: 15000 })
  await expect(composer(p)).toBeInViewport()
  await expect(composer(p).locator('textarea')).toBeFocused()
  await shot(p, 'f-mj-04b-docked-stays-desk')
  expect(p.errors).toEqual([])
  await p.context().close()
})
