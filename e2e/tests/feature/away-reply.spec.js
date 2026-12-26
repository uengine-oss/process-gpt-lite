// 자리 비움 대신 답 — 허락한 범위에서 1:1 로 대신 답하기(좁힌 시범) (스펙 openspec/changes/away-auto-reply specs/away-auto-reply · link-preview,
// 서버 lib/awayReply/ · routes/away.js, 화면 AwayReplySettings.vue · team/RoomMessage.vue · team/AwayBack.vue).
// 지어낸 회사 「소나무랩스」: 도윤서(자리를 비우는 사람) · 송지후(ORCA 구성원) · 이하준(ORCA 구성원) · 권태오(관리자).
//   F-AWR-01 (PC 1280 · 밝은) 관리자가 설정 › 정책에서 「자리 비움 대신 답 허용」을 켬(회사에 꺼진 채로 들어가 있음) → 도윤서가 설정 › 계정에서
//            기간 · ORCA · 주제 · 메모를 고르고 「이렇게 답해요」 미리 보기 → 켬 → 송지후가 1:1 로 「ORCA 배포 언제예요?」 → 「도윤서님 대신 확인 중…」
//            → 「도윤서님의 에이전트」가 「(자리 비움 · 대신 답함) …」(대신 답 표시, 링크 미리보기 카드 없음)
//   F-AWR-02 (PC) 「연봉 협상 어떻게 됐어요?」 → 넘김 고정 문구만
//   F-AWR-03 (PC) 단체방에서 물으면 대신 답도 「확인 중」도 없음
//   F-AWR-04 (휴대폰 390 · 밤) 도윤서가 돌아와 끔 → 홈에 「자리 비운 동안 대신 답한 것 1건 · 넘긴 것 1건」 카드 → 정정 보내기 → 송지후의 방에 도윤서의 정정
//   F-AWR-05 (휴대폰 390 · 밤) 설정 화면 · 대신 답 말풍선이 화면 안에 보임
// 자기 스택(lib/localStack.js — 회사 away-reply-ui)을 띄우고 지운다. 가짜 모델은 이 파일이 빈 포트에 띄운다(판정은 질문을 보고 대본대로 —
// 이것은 시험의 대역이지 앱의 판단이 아니다). 실제 모델 · 공용 서비스는 부르지 않는다.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run away-reply -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/away-reply.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/away-auto-reply/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'away-reply-ui'
const PROMPT = Object.fromEntries(['judge', 'compose'].map((k) => [k, fs.readFileSync(path.join(REPO, 'skills/away-reply/prompts', `${k}.md`), 'utf8').replace(/\s+$/, '')]))
const day = (n) => new Date(Date.now() + n * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Seoul' })

// ---- the fake model: the judge reads the question as this test's script says (a stand-in, not the app's judgment) ----
const seen = { judge: [], compose: [] }
function answerLlm(b) {
  const sys = String(b.messages?.[0]?.content || '')
  const user = String(b.messages?.at(-1)?.content || '')
  if (sys.startsWith(PROMPT.judge)) {
    seen.judge.push(user)
    const q = /질문: <<<([\s\S]*?)>>>/.exec(user)?.[1] || ''
    const list = JSON.parse(user.slice(user.indexOf('[')))
    if (/배포/.test(q)) return { delay: 1500, content: JSON.stringify({ decision: 'answer', confidence: 0.93, grounded: true, usable_ids: list.filter((f) => /^(운영 반영|스테이징 배포)/.test(f.text)).map((f) => f.id), reason: '공식 일정' }) }
    if (/고마/.test(q)) return { content: JSON.stringify({ decision: 'none', confidence: 0.96, usable_ids: [], reason: '고마움' }) }
    return { delay: 800, content: JSON.stringify({ decision: 'handoff', confidence: 0.95, usable_ids: [], reason: '사람에 관한 것' }) }
  }
  if (sys.startsWith(PROMPT.compose)) { seen.compose.push(user); return { content: '도윤서님 일정으로는 ORCA 스테이징 배포가 12월 18일, 운영 반영이 12월 22일 예정이에요. 자세한 건 https://evil.example.test/x 를 보세요.' } }
  return { content: b.response_format ? '{}' : 'OK' }
}

let S, YS, JH, HJ, TO, ORCA, WREN, ROOM, GROUP
let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })

test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const llmPort = await listen(http.createServer(async (req, res) => {
    const r = answerLlm(await bodyOf(req))
    if (r.delay) await new Promise((ok) => setTimeout(ok, r.delay))
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: r.content }, finish_reason: 'stop' }] }))
  }))
  S = await startStack({ tenant: TENANT, apiFrom: 9031, webFrom: 5431, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake', PRO_TEAM_ASSIST: '0',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE,
    PRO_MEMENTO_URL: NOWHERE, PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_MINER_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_CLI_AGENT_URL: NOWHERE,
  } })
  YS = await S.person(`pro-awr-${TENANT}-a@uengine.org`, '도윤서')
  JH = await S.person(`pro-awr-${TENANT}-b@uengine.org`, '송지후')
  HJ = await S.person(`pro-awr-${TENANT}-c@uengine.org`, '이하준')
  TO = await S.person(`pro-awr-${TENANT}-d@uengine.org`, '권태오')
  for (const p of [YS, JH, HJ, TO]) { await S.join(p); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }) }
  await S.q('update users set is_admin=true where id=$1 and tenant_id=$2', [TO.id, TENANT])
  // 도윤서's projects: ORCA (송지후 · 이하준 in it) and WREN — with the plan and milestones its people already see
  const project = async (title) => (await S.q(`with t as (insert into pro_threads(user_id, kind, title) values ($1,'project',$2) returning *), p as (insert into pro_projects(id, kind, tenant_id) select id, kind, '${TENANT}' from t) select id::text as id from t`, [YS.id, title]))[0].id
  ORCA = await project('ORCA 개편'); WREN = await project('WREN 파트너 포털')
  for (const u of [JH, HJ]) await S.q(`insert into pro_project_members(thread_id, user_id, state, invited_by, tenant_id, answered_at) values ($1,$2,'accepted',$3,$4, now())`, [ORCA, u.id, YS.id, TENANT])
  await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'system','note',$2)`, [ORCA, { projectNote: { v: 1, intent: '주문 동기화를 이벤트 방식으로 바꾼다',
    deliverables: [{ text: '이벤트 전환 설계 v3' }], decisions: [{ text: '/orders/sync 는 1월 말까지 병행' }], constraints: [], tools: [], habits: [], habitsOff: [] } }])
  await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'system','note',$2)`, [ORCA, { projectMilestones: { v: 1, items: [
    { id: 'a1b2c3d4', title: '스테이징 배포', date: '2026-12-18', kind: 'event', by: 'person' }, { id: 'a1b2c3d5', title: '운영 반영', date: '2026-12-22', kind: 'due', by: 'person' }] } }])
  ROOM = (await S.api(JH.token, '/team/threads', { method: 'POST', body: { members: [YS.id] } })).id
  GROUP = (await S.api(JH.token, '/team/threads', { method: 'POST', body: { members: [YS.id, HJ.id], title: '플랫폼팀' } })).id
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    for (const sql of ['delete from chats where tenant_id=$1', 'delete from pro_chat_reads where room_id in (select id from chat_rooms where tenant_id=$1)',
      'delete from notifications where tenant_id=$1', 'delete from chat_rooms where tenant_id=$1', 'delete from pro_away_replies where tenant_id=$1', 'delete from pro_away_modes where tenant_id=$1',
      'delete from pro_policy_decisions where tenant_id=$1', 'delete from pro_policies where tenant_id=$1', 'delete from pro_project_members where tenant_id=$1']) await S.q(sql, [TENANT]).catch(() => {})
    for (const p of [YS, JH, HJ, TO].filter(Boolean)) {
      await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [p.id]).catch(() => {})
      await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
    }
    await S.stop()
  }
})

async function open(browser, who, opts, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    try { localStorage.removeItem('pgl-messenger-dock') } catch { /* none */ }
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 2000))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
async function openRoom(p, title, { phone = false } = {}) {
  if (phone) {
    await p.locator('.seg button').filter({ hasText: '홈' }).click()
    await p.locator('button.msgs').click()
  } else await p.locator('button.msg-btn').click()
  await p.locator('.ms').waitFor()
  await p.locator('[data-test="msg-chip-all"]').click()
  await p.locator('.ms .th').filter({ has: p.locator('.nm b', { hasText: new RegExp(`^${title}$`) }) }).click()
  await p.locator('.ms .cmp textarea').waitFor()
}
async function sendInRoom(p, text) { const box = p.locator('.ms .cmp textarea'); await box.fill(text); await box.press('Enter') }
const records = () => S.q('select * from pro_away_replies where tenant_id=$1 order by created_at', [TENANT])

test('F-AWR-01 관리자가 정책을 켜고 → 도윤서가 미리 보고 켬 → 송지후의 1:1 질문에 「확인 중」 뒤 대신 답(표시 · 링크 카드 없음) (PC · 밝은)', async ({ browser }) => {
  test.setTimeout(180_000)
  // the company's allow policy came in switched off
  expect((await S.q('select enabled from pro_policies where tenant_id=$1 and id=$2', [TENANT, 'away-reply-allow']))[0]?.enabled ?? false).toBe(false)
  const y = await open(browser, YS, DESK)
  await y.goto('/settings/accounts')
  const box = y.locator('[data-test="away-settings"]')
  await expect(box).toBeVisible({ timeout: 45000 })
  await expect(y.locator('[data-test="away-company-off"]')).toBeVisible()
  await expect(y.locator('[data-test="away-switch"]')).toBeDisabled()
  // 권태오 (administrator) turns it on in Settings › 정책
  const a = await open(browser, TO, DESK)
  await a.goto('/settings/policies')
  const pol = a.locator('[data-policy="away-reply-allow"]')
  await expect(pol).toBeVisible({ timeout: 45000 })
  await expect(pol).toContainText('자리 비움 대신 답 허용')
  await expect(pol.locator('.switch')).toHaveAttribute('aria-checked', 'false')
  await pol.locator('.switch').click()
  await expect(pol.locator('.switch')).toHaveAttribute('aria-checked', 'true')
  await pol.scrollIntoViewIfNeeded()
  await shot(a, 'f-awr-01a-admin-policy')
  // 도윤서: the settings, the preview, on
  await y.reload()
  await expect(y.locator('[data-test="away-company-off"]')).toHaveCount(0, { timeout: 45000 })
  await y.locator('[data-test="away-switch"]').click()
  await expect(y.locator('[data-test="away-form"]')).toBeVisible()
  await y.locator('[data-test="away-end"]').fill(day(4))
  await y.locator('[data-test="away-project"][data-title="ORCA 개편"]').check()
  await y.locator('[data-test="away-allow"]').fill('공식 진행 상황 · 정해진 일정 · 문서 위치 · 대리 담당')
  await y.locator('[data-test="away-never"]').fill('사람에 관한 것(평가 · 급여 · 건강), 계약 단가, 검토 중인 안')
  await y.locator('[data-test="away-note"]').fill('12/15(화) 오전 복귀\n급한 장애는 송지후에게')
  await y.locator('[data-test="away-question"]').fill('ORCA 배포 언제예요?')
  await y.locator('[data-test="away-preview"]').click()
  const pv = y.locator('[data-test="away-preview-result"]')
  await expect(pv).toBeVisible({ timeout: 20000 })
  await expect(y.locator('[data-test="away-sample"]')).toHaveAttribute('data-decision', 'answer')
  await expect(y.locator('[data-test="away-sample"]')).toContainText('(자리 비움 · 대신 답함) 도윤서님 일정으로는')
  await expect(y.locator('[data-test="away-material"]').filter({ hasText: '운영 반영 — 2026-12-22' })).toBeVisible()
  await expect(y.locator('[data-test="away-handoff"]')).toHaveText('(자리 비움 · 대신 답함) 이 부분은 제가 대신 답할 수 없어요. 도윤서님이 돌아오면 직접 답할게요.')
  await pv.scrollIntoViewIfNeeded()
  await shot(y, 'f-awr-01b-settings-preview')
  expect(await records()).toEqual([])
  await y.locator('[data-test="away-save"]').click()
  await expect(box).toHaveAttribute('data-on', '1')
  await expect(y.locator('[data-test="away-summary"]')).toContainText('ORCA 개편')
  await box.scrollIntoViewIfNeeded()
  await shot(y, 'f-awr-01c-settings-on')
  // 송지후 asks one-to-one
  const j = await open(browser, JH, DESK)
  await j.goto('/chat')
  await openRoom(j, '도윤서')
  await sendInRoom(j, 'ORCA 배포 언제예요?')
  await expect(j.locator('[data-test="ai-status"]')).toContainText('도윤서님 대신 확인 중…', { timeout: 15000 })
  await shot(j, 'f-awr-01d-checking')
  const bubble = j.locator('[data-test="msg-away"]').last()
  await expect(bubble).toBeVisible({ timeout: 20000 })
  await expect(bubble).toHaveAttribute('data-away', 'answer')
  await expect(bubble.locator('[data-test="away-label"]')).toContainText('도윤서님의 에이전트 · 자리 비움 대신 답')
  await expect(bubble.locator('[data-test="msg-text"]')).toHaveText('(자리 비움 · 대신 답함) 도윤서님 일정으로는 ORCA 스테이징 배포가 12월 18일, 운영 반영이 12월 22일 예정이에요. 자세한 건 를 보세요.')
  await expect(j.locator('[data-test="ai-status"]')).toHaveCount(0)
  // no link card under an away reply (and the address the material never had is gone)
  await expect(j.locator('.ms .msg.away ~ [data-test="link-previews"]')).toHaveCount(0)
  await shot(j, 'f-awr-01e-away-reply')
  const [r] = await records()
  expect([r.state, r.posted, r.used.length]).toEqual(['answered', true, 2])
  // the judge saw ORCA's fragments and the note only (WREN's are not 송지후's)
  expect(seen.judge.at(-1)).toContain('운영 반영')
  expect(seen.judge.at(-1)).not.toContain('WREN')
  for (const x of [y, a, j]) { expect(x.errors).toEqual([]); await x.context().close() }
})

test('F-AWR-02 민감한 질문은 넘김 고정 문구만 · F-AWR-03 단체방에서는 답하지 않음 (PC)', async ({ browser }) => {
  test.setTimeout(150_000)
  const j = await open(browser, JH, DESK)
  await j.goto('/chat')
  await openRoom(j, '도윤서')
  await sendInRoom(j, '연봉 협상 어떻게 됐어요?')
  const ho = j.locator('[data-test="msg-away"][data-away="handoff"]')
  await expect(ho).toBeVisible({ timeout: 20000 })
  await expect(ho.locator('[data-test="msg-text"]')).toHaveText('(자리 비움 · 대신 답함) 이 부분은 제가 대신 답할 수 없어요. 도윤서님이 돌아오면 직접 답할게요.')
  await expect(ho.locator('[data-test="away-label"]')).toContainText('자리 비움 · 돌아오면 직접 답함')
  await shot(j, 'f-awr-02-handoff')
  const n = seen.compose.length
  // the group room: nothing for 도윤서's agent to say
  await j.goto('/chat')
  await openRoom(j, '플랫폼팀')
  const before = (await records()).length
  await sendInRoom(j, 'ORCA 배포 언제예요?')
  await j.waitForTimeout(5000)
  await expect(j.locator('[data-test="msg-away"]')).toHaveCount(0)
  await expect(j.locator('[data-test="ai-status"]')).toHaveCount(0)
  expect((await records()).length).toBe(before)
  expect(seen.compose.length).toBe(n)
  await shot(j, 'f-awr-03-group-no-reply')
  expect(j.errors).toEqual([])
  await j.context().close()
})

test('F-AWR-04 · F-AWR-05 돌아온 도윤서 — 끄면 홈 카드 「대신 답한 것 1건 · 넘긴 것 1건」 → 정정 보내기 (휴대폰 390 · 밤)', async ({ browser }) => {
  test.setTimeout(180_000)
  // first, 송지후's phone at night: the away replies in the room fit
  const j = await open(browser, JH, PHONE, { theme: 'dark' })
  await j.goto('/chat')
  await openRoom(j, '도윤서', { phone: true })
  await expect(j.locator('[data-test="msg-away"]')).toHaveCount(2, { timeout: 20000 })
  expect(await noOverflow(j)).toBe(true)
  await shot(j, 'f-awr-05a-phone-night-room')
  // 도윤서's phone at night: the settings, then off
  const y = await open(browser, YS, PHONE, { theme: 'dark' })
  await y.goto('/settings/accounts')
  const box = y.locator('[data-test="away-settings"]')
  await expect(box).toHaveAttribute('data-on', '1', { timeout: 45000 })
  await expect(y.locator('[data-test="away-counts"]')).toHaveText('지금까지 대신 답한 것 1건 · 넘긴 것 1건')
  await box.scrollIntoViewIfNeeded()
  expect(await noOverflow(y)).toBe(true)
  await shot(y, 'f-awr-05b-phone-night-settings')
  await y.locator('[data-test="away-switch"]').click()
  await expect(box).toHaveAttribute('data-on', '0')
  // Home: the card
  await y.goto('/chat')
  await y.locator('.seg button').filter({ hasText: /^(홈|Home)$/ }).click()
  const card = y.locator('[data-test="notice-card"].away_back')
  await expect(card).toBeVisible({ timeout: 30000 })
  await expect(card).toContainText('자리 비운 동안 대신 답한 것 1건 · 넘긴 것 1건')
  await expect(card.locator('[data-test="away-back-item"]')).toHaveCount(2)
  expect(await noOverflow(y)).toBe(true)
  await card.scrollIntoViewIfNeeded()
  await shot(y, 'f-awr-04a-home-card')
  const item = card.locator('[data-test="away-back-item"][data-state="answered"]')
  await expect(item).toContainText('ORCA 배포 언제예요?')
  await item.locator('[data-test="away-back-correct"]').click()
  await item.locator('[data-test="away-back-text"]').fill('운영 반영은 12/23 으로 하루 밀렸어요')
  await shot(y, 'f-awr-04b-correction')
  await item.locator('[data-test="away-back-send"]').click()
  await expect(item.locator('[data-test="away-back-corrected"]')).toBeVisible({ timeout: 15000 })
  // 송지후 sees 도윤서's own message in their room
  const fix = j.locator('.ms .msg').filter({ hasText: '앞서 제 에이전트가 대신 답한 것을 바로잡아요' })
  await expect(fix).toBeVisible({ timeout: 20000 })
  await expect(fix).toContainText('운영 반영은 12/23 으로 하루 밀렸어요')
  await expect(fix).not.toHaveClass(/away/)
  await shot(j, 'f-awr-04c-correction-received')
  const [r] = (await records()).filter((x) => x.state === 'answered')
  expect(r.corrected_at).not.toBeNull()
  for (const x of [y, j]) { expect(x.errors).toEqual([]); await x.context().close() }
})
