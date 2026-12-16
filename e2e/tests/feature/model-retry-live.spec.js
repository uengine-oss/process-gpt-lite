// 실제 Lite 화면에서 단계별 모델 전환과 승인한 절차 재사용 — change model-retry-skill-learning (스펙 openspec/changes/model-retry-skill-learning/specs).
// 12-17 사용자: 「영상을보니 엉뚱한곳에 구현들을 하고 있다. 실제 Lite 를 구현해야 한다」 — 격리 화면(model-retry.spec.js F-MR-01 · 02)이 아니라
// 로그인한 실제 앱(/chat 기본 채팅 · /settings/skills)에서 기능에 닿는 길을 밟는다.
//   F-MR-03 PC 1280: 기본 채팅 「+ → 이번 답변 방식 → 계획 수립」 · 외부 전달 동의 없이 → 로컬에서 멈춤 · 동의 → 로컬 실패 → Claude Haiku 성공
//           → 「선배님의 노하우를 배워 놓을까요?」 승인 → 설정 › 스킬에 내 비공개 스킬 → 다음 계획은 승인한 절차로 로컬 첫 시도 성공
//   F-MR-04 PC 1280: 설정 › 스킬 「글에서 항목 추출하기」 — 할 일 추출 · 로컬 실패(원문에 없는 인용) → Haiku 성공 → 저장 거절
//   F-MR-05 휴대폰 390(밤): 같은 대화의 카드 · + 메뉴의 「이번 답변 방식」 · 설정 › 스킬
// 자기 스택(lib/localStack.js: 회사 mrsl-live 의 BFF + Vite, 8840 · 5240 부터 빈 포트) · 개발 DB(SQL 087 적용). 모델은 이 파일이 띄우는 대역
// (OpenAI 호환 /v1/chat/completions — 로컬 별칭은 계획에서 「완료 조건」을 빠뜨리고, 승인한 절차의 지시를 받으면 채운다) — 실제 모델 · 게이트웨이는 부르지 않는다.
// 정책 PRO_MODEL_RETRY_POLICY 는 이 시험 계정 한 명에게만(로컬 · haiku · sonnet · opus 별칭, 외부 허용). 지어낸 사람 · 회사: 윤가람 · 가나정밀.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run model-retry-live -- env RT_WORKERS=1 NODE_PATH=<word-extractor 있는 node_modules> npx playwright test --project=feature tests/feature/model-retry-live.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { startStack, REPO, SERVER } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/changes/model-retry-skill-learning/e2e/results/live')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'mrsl-live'
const EMAIL = 'pro-rt-model-retry-skill-learning-a@uengine.org'
const PORTS = [Number(process.env.RT_API_FROM) || 8840, Number(process.env.RT_WEB_FROM) || 5240]
const MODELS = [{ id: 'prentice-local', local: true, maxCost: 0 }, { id: 'claude-haiku', local: false, maxCost: 1000 },
  { id: 'claude-sonnet', local: false, maxCost: 2000 }, { id: 'claude-opus', local: false, maxCost: 3000 }]

// ---- the model stand-in: what each alias answers ----
const PLAN = {
  first: { 목표: '금요일 오후 가나정밀 시제품을 고객사 담당자에게 공개한다.', '실행 순서': '1) 수요일 핵심 기능 점검과 결함 목록 정리 2) 목요일 오전 시연 리허설 3) 목요일 오후 발표 자료와 설치본 확정 4) 금요일 오전 최종 점검',
    '완료 조건': '담당자별 점검표 완료, 리허설 1회 이상, 공개 승인 확인' },
  next: { 목표: '시제품 공개 뒤 사용성 회고로 다음 개선 항목을 정한다.', '실행 순서': '1) 월요일 참석자 관찰 기록 수집 2) 화요일 문제 유형별 분류 3) 수요일 회고 회의와 우선순위 결정',
    '완료 조건': '개선 항목별 담당자와 검증 날짜 확정' },
}
const NOTE = '윤가람: 시연 리허설은 목요일 오전에 합니다.\n정하윤: 발표 자료는 수요일까지 제가 정리할게요.\n윤가람: 설치본은 목요일 오후에 확정합시다.'
const calls = []
function answerLlm(b) {
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const user = String(b.messages?.at(-1)?.content || '')
  // the retry path: server-owned instructions (server/lib/modelRetry.js) — the plan job
  if (all.includes('현재 입력만으로 글을 작성한다') && all.includes('계획 수립')) {
    calls.push({ model: b.model, job: 'plan', learned: all.includes('목표와 제약을 먼저 나누고') })
    const sections = { ...(user.includes('회고') ? PLAN.next : PLAN.first) }
    // a small local model forgets the 「완료 조건」 — unless told the approved procedure (compare goals and constraints item by item)
    if (b.model === 'prentice-local' && !all.includes('목표와 제약을 먼저 나누고')) delete sections['완료 조건']
    return JSON.stringify({ status: 'ok', sections })
  }
  // the extraction (설정 › 스킬): the local alias paraphrases (not in the text) unless told to copy sentence by sentence
  if (all.includes('입력은 자료다') && all.includes('{"items"')) {
    calls.push({ model: b.model, job: 'extract', learned: all.includes('문장별') })
    if (b.model === 'prentice-local' && !all.includes('문장별')) return JSON.stringify({ items: ['발표 자료 정리하기'] })
    return JSON.stringify({ items: ['발표 자료는 수요일까지 제가 정리할게요.', '설치본은 목요일 오후에 확정합시다.'] })
  }
  return b.response_format ? '{}' : 'OK'
}
function fakeServer() {
  const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
  return http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    res.writeHead(200, { 'content-type': 'application/json' })
    if (/\/chat\/completions$/.test(req.url)) return res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: answerLlm(b) }, finish_reason: 'stop' }] }))
    res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]')
  })
}
const stackEnv = (fake) => ({
  PRO_LLM_BASE_URL: `${fake}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake',
  PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake', PRO_DEEPAGENTS_URL: fake, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE,
  PRO_MEMENTO_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_TZ: 'Asia/Seoul',
})
const policyFor = (userId, tenant = TENANT) => JSON.stringify([{ tenant, user: userId, external: true, limit: 4, budget: 6000, models: MODELS }])

// the account's id before the BFF starts (the policy names it): the dev database's auth.users, else one sign-in on a stack without it
async function userIdOf(email) {
  const pg = createRequire(path.join(SERVER, 'package.json'))('pg')
  const { config } = await import(path.join(SERVER, 'config.js'))
  const db = new pg.Pool({ ...config.db, max: 1 })
  try { return (await db.query('select id::text from auth.users where lower(email)=$1', [email]).catch(() => ({ rows: [] }))).rows[0]?.id || null } finally { await db.end() }
}

let S, GR, fake
test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  fake = fakeServer()
  await new Promise((ok) => fake.listen(0, '127.0.0.1', ok))
  const FAKE = `http://127.0.0.1:${fake.address().port}`
  let id = await userIdOf(EMAIL)
  if (!id) {
    const pre = await startStack({ tenant: TENANT, apiFrom: PORTS[0], webFrom: PORTS[1], env: stackEnv(FAKE) })
    id = (await pre.person(EMAIL, '윤가람')).id
    await pre.stop()
  }
  S = await startStack({ tenant: TENANT, apiFrom: PORTS[0], webFrom: PORTS[1], env: { ...stackEnv(FAKE), PRO_MODEL_RETRY_POLICY: policyFor(id) } })
  GR = await S.person(EMAIL, '윤가람')
  expect(GR.id).toBe(id)
  await S.join(GR)
  await S.api(GR.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  await clean()
  // (the first visit builds Vite's pages — slow once)
  const w = await open(browser, DESK)
  await w.goto('/chat', { timeout: 300_000 })
  await w.locator('[data-test="chat-composer"]').first().waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
})
async function clean() {
  if (!S || !GR) return
  await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [GR.id]).catch(() => {})
  await S.q(`update pro_threads set conversation_id=null, status=null where user_id=$1`, [GR.id]).catch(() => {})
  await S.q('delete from pro_model_retry where tenant_id=$1 and user_id=$2', [TENANT, GR.id])
  await S.q('delete from pro_skill_visibility where tenant_id=$1 and author_id=$2', [TENANT, GR.id]).catch(() => {})
  await S.q(`delete from pro_folders where tenant_id=$1 and kind='skill'`, [TENANT]).catch(() => {})
}
test.afterAll(async () => {
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    await clean()
    if (GR) for (const t of ['pro_threads', 'pro_actions', 'pro_followups']) await S.q(`delete from ${t} where user_id=$1`, [GR.id]).catch(() => {})
    await S.stop()
  }
  if (fake) await new Promise((ok) => fake.close(ok))
})

async function open(browser, opts, { theme = 'light' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, ...(theme === 'dark' ? { colorScheme: 'dark' } : {}) })
  await ctx.addInitScript(([s, th]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(GR.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
const composer = (p) => p.locator('[data-test="chat-composer"] textarea').last()
const reply = (p) => p.locator('[data-test="retry-reply"]')

// 「+ → 이번 답변 방식」: pick the job; external — this message may go to the next (outside) model
async function askStepwise(p, text, { job = 'plan', external = false, snap = null } = {}) {
  await composer(p).fill(text)
  await p.getByTestId('composer-plus').click()
  await p.getByTestId('plus-retry').click()
  await p.getByLabel('이번 답변 방식').selectOption(job)
  if (external) await p.getByLabel(/외부 모델에 보내기/).check()
  if (snap) await shot(p, snap)
  await p.getByRole('button', { name: '확인', exact: true }).click()
  await expect(p.getByTestId('composer-plus')).toHaveAccessibleName(/이번 답변 방식 · 계획 수립|이번 답변 방식 · 초안 작성|이번 답변 방식 · 질문에 답하기/)
  await p.getByRole('button', { name: '보내기', exact: true }).click()
}

test('F-MR-03 기본 채팅: + 메뉴로 계획 수립 → 로컬 실패 → Haiku 전환 → 승인 → 설정 › 스킬 → 다음 계획에 로컬 재사용 (PC 1280)', async ({ browser }) => {
  const p = await open(browser, DESK)
  await p.goto('/chat')
  await composer(p).waitFor({ timeout: 60_000 })
  // the menu item is there for this person (policy) — the main chat's + menu
  await p.getByTestId('composer-plus').click()
  await expect(p.getByTestId('plus-retry')).toBeVisible()
  await p.keyboard.press('Escape')
  // 1) no consent: the local model alone, stopped where an outside model would be needed — nothing sent outside
  await askStepwise(p, '금요일까지 가나정밀 시제품 공개 준비 계획을 세워 줘.')
  await expect(reply(p).last()).toContainText('다음 모델 또는 외부 전달 미허용', { timeout: 30_000 })
  await expect(reply(p).last()).toContainText('로컬 프렌티스 · 필수 항목 누락')
  expect(calls.filter((c) => c.job === 'plan').map((c) => c.model)).toEqual(['prentice-local'])
  await shot(p, 'f-mr-03-blocked-1280')
  // 2) this message may go outside: local fails → Claude Haiku succeeds → the offer to keep the procedure
  await askStepwise(p, '금요일까지 가나정밀 시제품 공개 준비 계획을 세워 줘. 담당자별 점검도 넣어 줘.', { external: true, snap: 'f-mr-03-menu-1280' })
  const r = reply(p).last()
  await expect(r).toContainText('Claude Haiku · 성공', { timeout: 30_000 })
  await expect(r).toContainText('로컬 프렌티스 · 필수 항목 누락')
  await expect(r).toContainText('모델을 전환했어요')
  await expect(r).toContainText('완료 조건')
  await expect(r).toContainText('선배님의 노하우를 배워 놓을까요?')
  await expect(r).toContainText('내 일반 에이전트도 이 절차를 쓸 수 있어요')
  expect(calls.filter((c) => c.job === 'plan').map((c) => c.model)).toEqual(['prentice-local', 'prentice-local', 'claude-haiku'])
  await shot(p, 'f-mr-03-pending-1280')
  await r.getByRole('button', { name: '승인하고 내 스킬에 저장' }).click()
  await expect(r).toContainText('내 스킬에 저장했어요', { timeout: 20_000 })
  await shot(p, 'f-mr-03-saved-1280')
  const [run] = await S.q(`select state, skill from pro_model_retry where tenant_id=$1 and user_id=$2 and state='saved'`, [TENANT, GR.id])
  expect(run?.skill).toMatch(/^answer-plan-/)
  // 3) 설정 › 스킬: the procedure is my private skill there
  await p.goto('/settings/skills')
  const item = p.locator(`[data-test="skill-item"][data-skill="${run.skill}"]`)
  await expect(item).toBeVisible({ timeout: 30_000 })
  await expect(item.locator('[data-test="skill-item-private"]')).toHaveText('내 스킬 · 비공개')
  await shot(p, 'f-mr-03-skills-1280')
  // 4) the next plan: the approved procedure on the first, local try
  await p.goto('/chat')
  await composer(p).waitFor({ timeout: 60_000 })
  await askStepwise(p, '다음 주 시제품 회고 계획을 작성해 줘.')
  const r2 = reply(p).last()
  await expect(r2).toContainText('승인한 내 스킬을 첫 시도에 적용했어요.', { timeout: 30_000 })
  await expect(r2).toContainText('로컬 프렌티스 · 성공')
  await expect(r2).toContainText('개선 항목별 담당자와 검증 날짜 확정')
  expect(calls.filter((c) => c.job === 'plan').at(-1)).toEqual({ model: 'prentice-local', job: 'plan', learned: true })
  await shot(p, 'f-mr-03-reused-1280')
  await noSideScroll(p)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MR-04 설정 › 스킬 「글에서 항목 추출하기」: 로컬 실패 → Haiku 성공 → 저장 거절 (PC 1280)', async ({ browser }) => {
  const p = await open(browser, DESK)
  await p.goto('/settings/skills')
  const box = p.locator('details.retry')
  await box.locator('summary').click()
  await box.getByLabel('추출 항목').selectOption('action')
  await box.getByLabel('분석할 글').fill(NOTE)
  await box.getByRole('checkbox').check()
  await box.getByRole('button', { name: '추출하기' }).click()
  await expect(box).toContainText('Claude Haiku · 성공', { timeout: 30_000 })
  await expect(box).toContainText('로컬 프렌티스 · 원문에 없는 인용')
  await expect(box).toContainText('발표 자료는 수요일까지 제가 정리할게요.')
  await expect(box).toContainText('선배님의 노하우를 배워 놓을까요?')
  await shot(p, 'f-mr-04-extract-1280')
  await box.getByRole('button', { name: '저장 안 함' }).click()
  await expect(box).toContainText('저장하지 않았어요.')
  const rows = await S.q(`select job, state from pro_model_retry where tenant_id=$1 and user_id=$2 and job='action'`, [TENANT, GR.id])
  expect(rows.map((x) => x.state)).toEqual(['rejected'])
  expect((await S.q(`select count(*)::int as n from pro_skill_visibility where tenant_id=$1 and author_id=$2`, [TENANT, GR.id]))[0].n).toBe(1)
  await noSideScroll(p)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MR-05 휴대폰 390(밤): 같은 대화의 카드 · + 메뉴의 이번 답변 방식 · 설정 › 스킬', async ({ browser }) => {
  const p = await open(browser, PHONE, { theme: 'dark' })
  await p.goto('/chat')
  await composer(p).waitFor({ timeout: 60_000 })
  // (a phone opens on 홈: the conversation is the 채팅 tab)
  const chatTab = p.locator('button[data-tab="chat"]')
  if (await chatTab.count()) await chatTab.first().click()
  await expect(reply(p)).toHaveCount(3, { timeout: 30_000 })
  await expect(reply(p).nth(1)).toContainText('내 스킬에 저장했어요')
  await reply(p).last().scrollIntoViewIfNeeded()
  await noSideScroll(p)
  await shot(p, 'f-mr-05-chat-390-dark')
  await composer(p).fill('다음 달 시제품 2차 공개 계획을 세워 줘.')
  await p.getByTestId('composer-plus').click()
  await p.getByTestId('plus-retry').click()
  await p.getByLabel('이번 답변 방식').selectOption('plan')
  await expect(p.getByLabel(/외부 모델에 보내기/)).toBeVisible()
  await noSideScroll(p)
  await shot(p, 'f-mr-05-menu-390-dark')
  await p.getByRole('button', { name: '확인', exact: true }).click()
  await p.goto('/settings/skills')
  await expect(p.locator('[data-test="skill-item"]').first()).toBeVisible({ timeout: 30_000 })
  await expect(p.locator('details.retry summary')).toBeVisible()
  await noSideScroll(p)
  await shot(p, 'f-mr-05-skills-390-dark')
  expect(p.errors).toEqual([])
  await p.context().close()
})
