// 프로젝트를 여럿이 (스펙 openspec/specs/project-room 「프로젝트를 여럿이」, 서버 lib/projectMembers.js · routes/projectMembers.js, 화면
// ProjectMembers.vue · ProjectInviteSheet.vue · NotificationCard.vue · Message.vue · ProjectList.vue · AnswerShareSheet.vue). 2026-12-04 06:36 녹화:
// 「이 프로젝트는 나 혼자 소유하는게 아니라 여러 사람이 하는거지」 · 「이 자체가 하나의 단톡방이지」 — 그리고 초대해 달라는 말에 AI 가 없는 「참여자 메뉴」를 말했다.
// 2026-12-05 재작업(장진영: 「메신저를 프로젝트가 선택된 상태에서 누르면 프로젝트 대화방탭이 있어서 단톡이 가능한」 · 「참여자 목록은 산출물.원칙 아이콘
// 내에 같이 보이는게 좋겠고」): 사람들은 방 위의 줄이 아니라 「산출물 · 원칙」 상자(넓으면 오른쪽 목록, 좁으면 입력창 옆 더미를 펼친 상자) 안에 있다.
//   F-PM-01 PC 1280: 주인(한서윤)이 「산출물 · 원칙」 › 「사람」의 「초대」 → 메신저의 사람 고르기 → 문태오 → 「문태오 님께 초대를 보냈어요」 → 흐린 얼굴(「초대함 · 수락 전」)
//           · 방 위에는 사람 줄이 없다 · 파일이 하나도 없어도 상자가 있다(「원칙 · 사람」)
//   F-PM-02 휴대폰 390: 문태오의 홈 카드 「한서윤 님이 프로젝트 「…」에 초대했어요」 → 「수락」 → 그 프로젝트가 열리고 「문태오 님이 참여했어요」 · 목록에
//           「한서윤님의 프로젝트」 → 문태오가 보낸 말에 AI 가 답한다
//   F-PM-03 PC 1280: 주인의 방에 문태오의 말이 왼쪽에 그의 얼굴 · 이름과 함께, AI 답은 그대로
//   F-PM-04 휴대폰 390: 다섯 사람이면 상자 안에 얼굴 다섯과 「초대」 · 「대화방」이 화면 안 · 옆으로 밀리지 않음 · 얼굴을 누르면 사람 시트(내 줄에 「나가기」)
//   F-PM-05 PC 1280: AI 답의 메뉴 「이 프로젝트에 사람 초대」 → 같은 사람 고르기
//   F-PM-06 휴대폰 390: 「나가기」 두 번 → 프로젝트 목록으로, 그 프로젝트가 목록에서 빠진다 · 프로젝트 대화방에서도 빠진다
//   F-PM-07 PC 1280 · 휴대폰 390, 낮 · 밤: 초대 카드와 방의 사람들 밑에 「AI 가 이 방에 가져온 내용은(각자의 메일 · 드라이브 · 브라우저 작업에서 가져온 것도)
//           방 사람 모두가 봐요」 — 잘리지 않고 화면 안에
//   F-PM-08 PC 1280: 프로젝트에서 위의 「메시지」 → 「프로젝트 대화방」 탭이 맨 앞에 골라져 있고 그 방이 열린다(프로젝트 사람들 · 「프로젝트」 표) → 보낸 말을
//           다른 참여자가 받는다 · 방의 「초대」는 프로젝트 초대 · 채팅에서 열면 그 탭이 없다
//   F-PM-09 휴대폰 390: 「산출물 · 원칙」 › 「사람」의 「대화방」 → 메신저가 그 프로젝트 대화방으로 열린다 → ‹ 를 누르면 「프로젝트 대화방」 탭에 그 방 하나
// 자기 스택(lib/localStack.js: 회사 project-members-ui 의 BFF + Vite — 8791 · 5191 에서 빈 곳)을 띄우고 지운다. 가짜 모델 · 가짜 deepagents 는 이 파일이
// 빈 포트에 띄운다. 사람 · 회사는 지어낸 것이다(한서윤 · 문태오 · 윤하람 · 서지안 · 백도현, 가람컨설팅).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-members.spec.js
import { test, expect as baseExpect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial', timeout: 600_000 })
// (a busy Mac answers slowly: each check waits up to 30 s, not Playwright's 5 s; actions · pages · pictures longer too)
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
const SHOTS = path.join(REPO, 'openspec/specs/project-room/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'project-members-ui'
const TITLE = '가람컨설팅 제안서'
const ANSWER = '# 제안서 목차\n\n1. 배경\n2. 제안 범위\n3. 일정과 비용'

// ---- the fake model: the router always says DELEGATE; the plan card's model a small plan; a judge its last option ----
function answerLlm(b) {
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) {
    const options = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => ({ letter: m[1], label: m[2] }))
    const pick = (options.at(-1) || { letter: 'A' }).letter
    const other = options.find((o) => o.letter !== pick)?.letter || 'Z'
    return { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.88), top_logprobs: [{ token: pick, logprob: Math.log(0.88) }, { token: other, logprob: Math.log(0.12) }] }] } }] }
  }
  let content = b.response_format ? '{}' : 'OK'
  if (sys.includes('what you understood and how the work will go')) content = JSON.stringify({ understood: '제안서 목차를 정리하려는 것으로 이해했어요.', steps: ['목차 정리'], tier: 'light', certainty: 'sure' })
  else if (b.tools) content = 'DELEGATE'
  return { choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }
}
let servers = []
const agentBodies = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let S, SEO, TAEO, HARAM, JIAN, DOHYUN, PRJ, ANS

test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const llmPort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(answerLlm(b)))
  }))
  const agentPort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    agentBodies.push(b)
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    if (b.conversation_id) res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: b.conversation_id })}\n\n`)
    res.write(`data: ${JSON.stringify({ type: 'done', content: '목차를 세 부분으로 정리했어요.' })}\n\n`)
    res.end()
  }))
  S = await startStack({ tenant: TENANT, apiFrom: 8791, webFrom: 5191, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
  } })
  console.log(`[project-members] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  // (a busy Mac: a sign-in right after the BFF came up can be cut off — ECONNRESET — asked again, a few times)
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  SEO = await again(() => S.person(`pro-members-${TENANT}-owner@uengine.org`, '한서윤'))
  TAEO = await again(() => S.person(`pro-members-${TENANT}-lead@uengine.org`, '문태오'))
  HARAM = await again(() => S.person(`pro-members-${TENANT}-haram@uengine.org`, '윤하람'))
  JIAN = await again(() => S.person(`pro-members-${TENANT}-jian@uengine.org`, '서지안'))
  DOHYUN = await again(() => S.person(`pro-members-${TENANT}-dohyun@uengine.org`, '백도현'))
  for (const p of [SEO, TAEO, HARAM, JIAN, DOHYUN]) await again(() => S.join(p))
  ;[PRJ] = await S.q(`insert into pro_threads(user_id,kind,title,conversation_id) values ($1,'project',$2,$3) returning *`, [SEO.id, TITLE, `pm-ui-${Date.now().toString(36)}`])
  await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'user','text',$2, now() - interval '2 minutes')`, [PRJ.id, { text: '가람컨설팅 제안서 목차를 잡아 줘', typed: true }])
  ;[ANS] = await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent','text',$2, now() - interval '1 minute') returning id`, [PRJ.id, { text: ANSWER }])
  // (a busy Mac compiles the app slowly the first time — Vite's dependency pass, then each page's modules: warm it once, so the tests'
  // own waits measure the app and not the first compile)
  const w = await open(browser, SEO, DESK)
  await w.goto('/chat', { timeout: 300_000 })
  await w.locator('[data-test="chat-composer"]').first().waitFor({ timeout: 300_000 }).catch(() => {})
  await w.goto(`/projects/${PRJ.id}`, { timeout: 300_000 })
  await w.locator('[data-test="pile"], [data-testid="artifact-list"]').first().waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  for (const p of [SEO, TAEO, HARAM, JIAN, DOHYUN].filter(Boolean)) {
    await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
    await S.q('delete from pro_profile where user_id=$1', [p.id]).catch(() => {})
  }
  // (the project's group room — server lib/projectRoom.js — and what was said in it)
  await S.q('delete from chats where id in (select id from chat_rooms where tenant_id=$1)', [TENANT]).catch(() => {})
  await S.q('delete from chat_rooms where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from notifications where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  await S.stop()
})

async function open(browser, who, opts, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
    // (the panel's 「사람」 opened as before — folded by default since change project-panel-files-room; these tests use its rows)
    localStorage.setItem('pgl-panel-folds', JSON.stringify({ chosen: { members: 'open' }, big: null, notes: 'shown' }))
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
// The project's people (2026-12-05): in the files' box — the right column's list where the page has room, else the pile by the composer,
// opened. → the people group (data-test project-members)
async function people(p) {
  await p.locator('[data-test="pile"], [data-testid="artifact-list"]').first().waitFor({ timeout: 90000 })
  const inList = p.locator('[data-testid="artifact-list"] [data-test="project-members"]')
  if (await p.locator('[data-testid="artifact-list"]').count()) { await inList.waitFor({ timeout: 15000 }); return inList }
  const pile = p.locator('[data-test="pile"]')
  if ((await pile.getAttribute('aria-expanded')) !== 'true') await pile.click({ force: true }) // (it bobs: never 「stable」)
  const g = p.locator('[data-test="pile-box"] [data-test="project-members"]')
  await g.waitFor({ timeout: 15000 })
  return g
}
// the pile's box put away (Esc) before the room is used
async function closeBox(p) { if ((await p.locator('[data-test="pile"][aria-expanded="true"]').count())) { await p.keyboard.press('Escape'); await expect(p.locator('[data-test="pile-box"]')).toHaveCount(0) } }
const composer = (p) => p.locator('[data-test="chat-composer"] textarea').last()
// what sharing the room means (spec 「방 사람 모두가 보는 것」): in the room under its people, and on the invitation before anyone accepts
const SHARED_LINE = '누가 맡겼든 AI가 이 방에 가져온 내용은, 각자의 메일 · 드라이브 · 브라우저 작업에서 가져온 것도 방 사람 모두가 봐요.'
const INVITE_LINE = '함께하면 누가 맡겼든 AI가 이 방에 가져온 내용은, 각자의 메일 · 드라이브 · 브라우저 작업에서 가져온 것도 방 사람 모두가 봐요.'

test('F-PM-01 PC: 주인이 「산출물 · 원칙」 › 「사람」의 「초대」 → 사람 고르기 → 문태오 → 초대를 보냈어요 → 흐린 얼굴', async ({ browser }) => {
  const p = await open(browser, SEO, DESK)
  await p.goto(`/projects/${PRJ.id}`)
  // (no files yet: the box is there for the principles and the people — 「원칙 · 사람」 under the pile)
  const pile = p.locator('[data-test="pile"]')
  if (await pile.count()) await expect(p.locator('[data-test="pile-name"]')).toHaveText('원칙 · 사람')
  const g = await people(p)
  await expect(g.locator('[data-test="project-member-face"]')).toHaveCount(1)
  // (the people are in the box only — no row of faces over the room any more)
  await expect(p.locator('[data-test="project-members"]')).toHaveCount(1)
  await shot(p, 'f-pm-01-header-alone')
  await g.locator('[data-test="project-invite-btn"]').click()
  const sheet = p.locator('[data-test="project-invite-sheet"]')
  await expect(sheet).toHaveAttribute('data-step', 'pick')
  await expect(sheet.locator('[data-test="people-picker"]')).toBeVisible()
  // (what inviting shows the invitee: the room's earlier conversation and outputs too)
  await expect(sheet.locator('[data-test="project-invite-history"]')).toHaveText('초대하면 이 프로젝트의 지난 대화 · 산출물도 함께 보여요.')
  // (the owner and I are not offered)
  await expect(sheet.locator(`[data-test="people-row"][data-person="${SEO.id}"]`)).toHaveCount(0)
  await sheet.locator(`[data-test="people-row"][data-person="${TAEO.id}"]`).click()
  await shot(p, 'f-pm-01-picker')
  await sheet.locator('[data-test="people-confirm"]').click()
  await expect(sheet).toHaveAttribute('data-step', 'sent')
  await expect(sheet.locator('[data-test="project-invite-sent"]')).toContainText('문태오 님께 초대를 보냈어요')
  await shot(p, 'f-pm-01-sent')
  await sheet.locator('[data-test="project-invite-done"]').click()
  const waiting = (await people(p)).locator('[data-test="project-member-face"][data-state="invited"]')
  await expect(waiting).toHaveCount(1)
  await expect(waiting).toHaveAttribute('title', '초대함 · 수락 전')
  expect(Number(await waiting.evaluate((el) => getComputedStyle(el).opacity))).toBeLessThan(1)
  await shot(p, 'f-pm-01-header-invited')
  // the room says who was invited
  await closeBox(p)
  await expect(p.locator('.divider').filter({ hasText: '문태오 님을 초대했어요' })).toBeVisible()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PM-02 휴대폰 390: 홈 카드 「수락」 → 그 프로젝트가 열리고 참여 줄 · 목록에 주인 이름 → 보낸 말에 AI 가 답한다', async ({ browser }) => {
  const p = await open(browser, TAEO, PHONE)
  await p.goto('/chat')
  await p.locator('.seg button').filter({ hasText: '홈' }).click()
  const card = p.locator('[data-test="notice-card"]').filter({ hasText: '한서윤 님이 프로젝트' })
  await expect(card).toBeVisible({ timeout: 30000 })
  await expect(card).toContainText(`「${TITLE}」에 초대했어요`)
  await expect(card.locator('[data-test="project-invite-says"]')).toContainText('지난 대화 · 산출물도 함께 보이고')
  await expect(card.locator('[data-test="project-invite-shared"]')).toHaveText(INVITE_LINE)
  // (the invitation's text once, not twice)
  await expect(card.getByText('지난 대화 · 산출물도 함께 보이고')).toHaveCount(1)
  await expect(card.locator('[data-test="project-invite-accept"]')).toBeVisible()
  await expect(card.locator('[data-test="project-invite-decline"]')).toBeVisible()
  await noSideScroll(p)
  await shot(p, 'f-pm-02-home-card-390')
  await card.locator('[data-test="project-invite-accept"]').click()
  await expect(p).toHaveURL(new RegExp(`/projects/${PRJ.id}`), { timeout: 20000 })
  await expect(p.locator('.divider').filter({ hasText: '문태오 님이 참여했어요' })).toBeVisible({ timeout: 20000 })
  const g = await people(p)
  await expect(g.locator('[data-test="project-member-face"]')).toHaveCount(2)
  await expect(g.locator('[data-test="project-member-face"][data-state="invited"]')).toHaveCount(0)
  // (two in the project: its group room is there — 「대화방」)
  await expect(g.locator('[data-test="project-room-open"]')).toBeVisible()
  await closeBox(p)
  // the owner's earlier message is hers: on the left with her name
  await expect(p.locator('.row.by-other [data-test="msg-by"]').first()).toContainText('한서윤')
  await noSideScroll(p)
  await shot(p, 'f-pm-02-joined-390')
  // the member asks in the room: the AI answers there, as for the owner
  await composer(p).waitFor({ timeout: 30000 })
  await composer(p).fill('제안 범위를 두 줄로 줄여 줘')
  await composer(p).press('Enter')
  await expect(p.locator('.row.r-agent').filter({ hasText: '목차를 세 부분으로 정리했어요.' })).toBeVisible({ timeout: 60000 })
  const asked = agentBodies.find((b) => String(b.message || '').startsWith('제안 범위를 두 줄로 줄여 줘'))
  expect(asked?.user_uid).toBe(TAEO.id)
  expect(asked?.conversation_id).toBe(PRJ.conversation_id)
  expect(asked?.message).toContain('[이 프로젝트의 사람들] 주인: 한서윤')
  await shot(p, 'f-pm-02-asked-390')
  // the project list: whose it is
  await p.goto('/projects')
  const badge = p.locator(`[data-project="${PRJ.id}"] [data-test="project-shared-badge"]`)
  await expect(badge).toContainText('한서윤님의 프로젝트')
  await shot(p, 'f-pm-02-list-390')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PM-03 PC: 주인의 방에 문태오의 말이 그의 얼굴 · 이름과 함께 왼쪽에, AI 답은 그대로', async ({ browser }) => {
  const p = await open(browser, SEO, DESK)
  await p.goto(`/projects/${PRJ.id}`)
  const theirs = p.locator('.row.r-user.by-other').filter({ hasText: '제안 범위를 두 줄로 줄여 줘' })
  await expect(theirs).toBeVisible({ timeout: 30000 })
  await expect(theirs.locator('[data-test="msg-by"]')).toContainText('문태오')
  await expect(theirs.locator('[data-test="msg-by"]')).toHaveAttribute('data-person', TAEO.id)
  // my own message stays mine (right, no name)
  const mine = p.locator('.row.r-user').filter({ hasText: '가람컨설팅 제안서 목차를 잡아 줘' })
  await expect(mine).not.toHaveClass(/by-other/)
  await expect(mine.locator('[data-test="msg-by"]')).toHaveCount(0)
  const left = await theirs.locator('.bubble.user').boundingBox()
  const right = await mine.locator('.bubble.user').boundingBox()
  expect(left.x).toBeLessThan(right.x)
  await expect(p.locator('.row.r-agent').filter({ hasText: '목차를 세 부분으로 정리했어요.' })).toBeVisible()
  await expect((await people(p)).locator('[data-test="project-member-face"]')).toHaveCount(2)
  await closeBox(p)
  await theirs.scrollIntoViewIfNeeded()
  await shot(p, 'f-pm-03-owner-sees-member')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PM-04 휴대폰 390: 다섯 사람 — 상자 안에 얼굴 다섯과 「초대」 · 「대화방」이 화면 안, 얼굴을 누르면 사람 시트', async ({ browser }) => {
  await S.api(SEO.token, `/threads/${PRJ.id}/members`, { method: 'POST', body: { userIds: [HARAM.id, JIAN.id, DOHYUN.id] } })
  for (const who of [HARAM, JIAN]) await S.api(who.token, `/threads/${PRJ.id}/members/answer`, { method: 'POST', body: { choice: 'accept' } })
  for (const theme of ['light', 'dark']) {
    const p = await open(browser, TAEO, PHONE, { theme })
    await p.goto(`/projects/${PRJ.id}`)
    const g = await people(p)
    await expect(g).toHaveAttribute('data-count', '5', { timeout: 30000 })
    await expect(g.locator('[data-test="project-member-face"]')).toHaveCount(5)
    await expect(g.locator('[data-test="project-members-more"]')).toHaveCount(0)
    for (const el of [g, g.locator('[data-test="project-invite-btn"]'), g.locator('[data-test="project-room-open"]')]) {
      const box = await el.boundingBox()
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(390)
    }
    await noSideScroll(p)
    await shot(p, `f-pm-04-five-390-${theme}`)
    await g.locator('[data-test="project-members-faces"]').click()
    const sheet = p.locator('[data-test="project-invite-sheet"]')
    await expect(sheet).toHaveAttribute('data-step', 'members')
    await expect(sheet.locator('[data-test="project-member-row"]')).toHaveCount(5)
    await expect(sheet.locator(`[data-test="project-member-row"][data-person="${DOHYUN.id}"]`)).toHaveAttribute('data-state', 'invited')
    // a member: only their own row can be taken out (나가기)
    await expect(sheet.locator('[data-test="project-member-out"]')).toHaveCount(1)
    await expect(sheet.locator(`[data-test="project-member-row"][data-person="${TAEO.id}"] [data-test="project-member-out"]`)).toHaveText('나가기')
    // (a member's invitation brings no folder role — said where they invite)
    await expect(sheet.locator('[data-test="project-invite-no-folder"]')).toHaveText('내가 초대한 사람은 프로젝트 지식의 편집 권한은 받지 않아요 · 지식 권한은 주인이 초대할 때만 함께 가요.')
    const sb = await sheet.boundingBox()
    expect(sb.x + sb.width).toBeLessThanOrEqual(390.5)
    await shot(p, `f-pm-04-people-sheet-390-${theme}`)
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-PM-05 PC: AI 답의 메뉴 「이 프로젝트에 사람 초대」 → 같은 사람 고르기', async ({ browser }) => {
  const p = await open(browser, SEO, DESK)
  await p.goto(`/projects/${PRJ.id}`)
  const row = p.locator(`.row[data-id="${ANS.id}"]`)
  const body = row.locator('.bubble.agent, .doc').first()
  await expect(body).toBeVisible({ timeout: 30000 })
  await body.evaluate((el) => el.scrollIntoView({ block: 'center' }))
  await body.hover()
  await row.locator('[data-test="msg-more"]').click()
  const menu = p.locator('[data-test="answer-share"]')
  await expect(menu).toHaveAttribute('data-step', 'menu')
  const item = menu.locator('[data-test="answer-share-invite"]')
  await expect(item).toContainText('이 프로젝트에 사람 초대')
  await expect(item).toContainText('답 하나가 아니라 프로젝트에 함께하도록 초대해요')
  await shot(p, 'f-pm-05-answer-menu')
  await item.click()
  const sheet = p.locator('[data-test="project-invite-sheet"]')
  await expect(sheet).toHaveAttribute('data-step', 'pick')
  // (people already in it or invited are not offered again)
  for (const who of [TAEO, HARAM, JIAN, DOHYUN]) await expect(sheet.locator(`[data-test="people-row"][data-person="${who.id}"]`)).toHaveCount(0)
  await shot(p, 'f-pm-05-picker-from-answer')
  expect(p.errors).toEqual([])
  await p.context().close()
})

// (what the project's people say to each other in its group room — F-PM-08 sends it, F-PM-09 reads it)
const TALK = '제안서 목차 초안 올렸어요. 오늘 안에 봐 주세요.'
test('F-PM-08 PC: 프로젝트에서 「메시지」 → 「프로젝트 대화방」 탭에 그 방 — 보낸 말을 다른 참여자가 받는다 · 채팅에서는 탭이 없다', async ({ browser }) => {
  const p = await open(browser, SEO, DESK)
  const ms = p.locator('[data-test="messenger"]')
  // in the chat: no project, no such chip
  await p.goto('/chat')
  await p.locator('.msg-btn').click()
  await expect(ms.locator('[data-test="msg-chip-all"]')).toBeVisible({ timeout: 30000 })
  await expect(ms.locator('[data-test="msg-chip-project"]')).toHaveCount(0)
  await shot(p, 'f-pm-08-chat-no-tab-1280')
  await ms.locator('[data-test="msg-close"]').click()
  // in the project: the chip comes first, chosen, with the project's room open
  await p.goto(`/projects/${PRJ.id}`)
  await people(p)
  await closeBox(p)
  await p.locator('.msg-btn').click()
  const chip = ms.locator('[data-test="msg-chip-project"]')
  await expect(chip).toHaveAttribute('aria-selected', 'true', { timeout: 20000 })
  await expect(chip).toHaveText('프로젝트 대화방')
  await expect(ms.locator('[data-test="msg-chips"] button').first()).toHaveAttribute('data-test', 'msg-chip-project')
  const row = ms.locator('[data-test="msg-project-room"]')
  await expect(row).toContainText(TITLE)
  await expect(ms.locator('[data-test="msg-project-says"]')).toContainText('이 프로젝트에 함께하는 사람들의 대화방이에요')
  // its people are the project's: the owner and who accepted — not who is only invited
  const head = ms.locator('[data-test="msg-thread-head"]')
  await expect(head.locator('[data-test="msg-thread-project"]')).toHaveText('프로젝트')
  await expect(head).toContainText(TITLE)
  const who = head.locator('[data-test="msg-thread-members"]')
  for (const n of ['한서윤', '문태오', '윤하람', '서지안']) await expect(who).toContainText(n)
  await expect(who).not.toContainText('백도현')
  // a group chat as any: what one says, the others get in the same room
  await ms.locator('.cmp textarea').fill(TALK)
  await ms.locator('[data-test="msg-send"]').click()
  await expect(ms.locator('.msgs').getByText(TALK)).toBeVisible({ timeout: 15000 })
  await shot(p, 'f-pm-08-project-room-1280')
  const roomId = await row.getAttribute('data-room')
  const theirs = await S.api(HARAM.token, `/team/threads/${roomId}/messages`)
  expect(theirs.messages.some((m) => m.body === TALK && m.sender.name === '한서윤')).toBe(true)
  // 「초대」 there is the project's invitation (they come into the room once they accept)
  await head.locator('[data-test="room-project-invite"]').click()
  const sheet = p.locator('[data-test="project-invite-sheet"]')
  await expect(sheet).toHaveAttribute('data-step', 'pick')
  await shot(p, 'f-pm-08-invite-from-room-1280')
  await sheet.locator('[data-test="project-invite-close"]').click()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PM-09 휴대폰 390: 「사람」의 「대화방」 → 메신저가 그 프로젝트 대화방으로 · ‹ 를 누르면 탭에 그 방 하나', async ({ browser }) => {
  const p = await open(browser, HARAM, PHONE)
  await p.goto(`/projects/${PRJ.id}`)
  const g = await people(p)
  await expect(g.locator('[data-test="project-room-open"]')).toBeVisible()
  await noSideScroll(p)
  await shot(p, 'f-pm-09-people-box-390')
  await g.locator('[data-test="project-room-open"]').click()
  const ms = p.locator('[data-test="messenger"]')
  await expect(ms.locator('[data-test="msg-thread-head"]')).toContainText(TITLE, { timeout: 20000 })
  await expect(ms.locator('.msgs').getByText(TALK)).toBeVisible({ timeout: 15000 })
  // (the box went away as the messenger came up)
  await expect(p.locator('[data-test="pile-box"]')).toHaveCount(0)
  await noSideScroll(p)
  await shot(p, 'f-pm-09-room-390')
  await ms.locator('[data-test="msg-thread-head"] .back').click()
  await expect(ms.locator('[data-test="msg-chip-project"]')).toHaveAttribute('aria-selected', 'true')
  await expect(ms.locator('[data-test="msg-project-room"]')).toHaveCount(1)
  await expect(ms.locator('[data-test="msg-project-says"]')).toBeVisible()
  await noSideScroll(p)
  await shot(p, 'f-pm-09-tab-390')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PM-06 휴대폰 390: 「나가기」 두 번 → 프로젝트 목록으로, 그 프로젝트가 빠진다', async ({ browser }) => {
  const p = await open(browser, TAEO, PHONE)
  await p.goto(`/projects/${PRJ.id}`)
  const room = (await S.api(SEO.token, `/threads/${PRJ.id}/room`)).room
  expect(room?.members.map((m) => m.id)).toContain(TAEO.id)
  await (await people(p)).locator('[data-test="project-members-faces"]').click()
  const out = p.locator(`[data-test="project-member-row"][data-person="${TAEO.id}"] [data-test="project-member-out"]`)
  await out.click()
  await expect(out).toHaveText('정말 나가기')
  await shot(p, 'f-pm-06-leave-ask-390')
  await out.click()
  await expect(p).toHaveURL(/\/projects\/?$/, { timeout: 20000 })
  await expect(p.locator(`[data-project="${PRJ.id}"]`)).toHaveCount(0)
  const [row] = await S.q('select state from pro_project_members where thread_id=$1 and user_id=$2', [PRJ.id, TAEO.id])
  expect(row.state).toBe('left')
  // out of the project's group room too: it leaves their messenger (the others stay in it)
  expect((await S.api(TAEO.token, '/team/threads')).some((t) => t.id === room.id)).toBe(false)
  expect((await S.api(SEO.token, `/threads/${PRJ.id}/room`)).room.members.map((m) => m.id)).not.toContain(TAEO.id)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PM-07 PC 1280 · 휴대폰 390, 낮 · 밤: 초대 카드와 방의 사람들 밑에 — AI 가 가져온 내용은 방 사람 모두가 본다', async ({ browser }) => {
  for (const [label, opts] of [['1280', DESK], ['390', PHONE]]) {
    for (const theme of ['light', 'dark']) {
      // the room (윤하람, a member): one plain line under the people, whole and inside the screen
      const p = await open(browser, HARAM, opts, { theme })
      await p.goto(`/projects/${PRJ.id}`)
      // (it sits with the people, in the 「산출물 · 원칙」 box: once the room has settled on its latest message, the box opened, it is in view)
      await calm(p); await p.waitForTimeout(800)
      const line = (await people(p)).locator('[data-test="project-members-shared"]')
      await expect(line).toHaveText(SHARED_LINE, { timeout: 30000 })
      await line.scrollIntoViewIfNeeded()
      await expect(line).toBeInViewport()
      const box = await line.boundingBox()
      expect(box.x).toBeGreaterThanOrEqual(0)
      expect(box.x + box.width).toBeLessThanOrEqual(opts.viewport.width + 0.5)
      expect(await line.evaluate((el) => el.scrollHeight <= el.clientHeight + 1 && el.scrollWidth <= el.clientWidth + 1)).toBe(true)
      await noSideScroll(p)
      await shot(p, `f-pm-07-room-shared-${label}-${theme}`)
      await expect(line).toBeInViewport() // (still in view when the picture was taken)
      expect(p.errors).toEqual([])
      await p.context().close()
      // the invitation (백도현, invited, not answered): the same, before accepting
      const d = await open(browser, DOHYUN, opts, { theme })
      await d.goto('/chat')
      if (opts === PHONE) await d.locator('.seg button').filter({ hasText: '홈' }).click()
      const card = d.locator('[data-test="notice-card"]').filter({ hasText: '한서윤 님이 프로젝트' })
      await expect(card).toBeVisible({ timeout: 30000 })
      const said = card.locator('[data-test="project-invite-shared"]')
      await expect(said).toHaveText(INVITE_LINE)
      expect(await said.evaluate((el) => el.scrollHeight <= el.clientHeight + 1)).toBe(true)
      const cb = await said.boundingBox()
      expect(cb.x + cb.width).toBeLessThanOrEqual(opts.viewport.width + 0.5)
      await noSideScroll(d)
      await card.scrollIntoViewIfNeeded()
      await shot(d, `f-pm-07-invite-shared-${label}-${theme}`)
      expect(d.errors).toEqual([])
      await d.context().close()
    }
  }
})
