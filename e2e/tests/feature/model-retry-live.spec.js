// 실제 Lite 화면에서 단계별 모델 전환과 승인한 절차 재사용 — change model-retry-skill-learning (스펙 openspec/changes/model-retry-skill-learning/specs).
// 12-17 사용자: 「영상을보니 엉뚱한곳에 구현들을 하고 있다. 실제 Lite 를 구현해야 한다」 — 격리 화면(model-retry.spec.js F-MR-01 · 02)이 아니라
// 로그인한 실제 앱(/chat 기본 채팅 · /settings/system · /settings/skills)에서 기능에 닿는 길을 밟는다. 12-17 결정: 회사 설정(관리자)으로 켜고 단계를 정한다.
//   F-MR-03 PC 1280: 꺼진 회사는 + 메뉴에 없음 → 관리자가 설정 › 시스템 설정 「단계별 모델 전환」을 켜고 로컬 · 중간 · Haiku 모델을 적음(Opus 는 기본 꺼짐)
//           → 기본 채팅 「+ → 이번 답변 방식 → 계획 수립」 · 외부 전달 동의 없이 → 로컬에서 멈춤 · 동의 → 로컬 · 중간 실패 → Claude Haiku 성공
//           → 「선배님의 노하우를 배워 놓을까요?」 승인 → 설정 › 스킬에 내 비공개 스킬 → 다음 계획은 승인한 절차로 로컬 첫 시도 성공
//   F-MR-04 PC 1280: 설정 › 스킬 「글에서 항목 추출하기」 — 할 일 추출 · 로컬 실패(원문에 없는 인용) → 중간 모델 성공 → 저장 거절
//   F-MR-05 휴대폰 390(밤): 같은 대화의 카드 · + 메뉴의 「이번 답변 방식」 · 설정 › 시스템 설정의 단계 · 설정 › 스킬
// 자기 스택(lib/localStack.js: 회사 mrsl-live 의 BFF + Vite, 8840 · 5240 부터 빈 포트) · 개발 DB(SQL 090 적용). 모델은 이 파일이 띄우는 대역
// (OpenAI 호환 /v1/chat/completions — 로컬 · 중간 별칭은 계획에서 「완료 조건」을 빠뜨리고, Haiku 단계의 절차를 받으면 채운다) — 실제 모델 · 게이트웨이는
// 부르지 않는다. 이 설치는 요금제를 쓰지 않아(PRO_LLM_KEYS=off) 좌석 등급 제한은 단위 시험에서 본다. 지어낸 사람 · 회사: 윤가람 · 가나정밀.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run model-retry-live -- env RT_WORKERS=1 NODE_PATH=<word-extractor 있는 node_modules> npx playwright test --project=feature tests/feature/model-retry-live.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'e2e/reports/model-retry-live')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'mrsl-live'
const EMAIL = 'pro-rt-model-retry-skill-learning-a@uengine.org'
const PORTS = [Number(process.env.RT_API_FROM) || 8840, Number(process.env.RT_WEB_FROM) || 5240]
// the aliases the administrator types in (the stand-in answers by them)
const ALIAS = { local: 'prentice-local', mid: 'mid-model', haiku: 'claude-haiku' }
// the Haiku step's procedure (server lib/modelRetry.js approaches[2]) — the one the small models need to fill every item
const LEARNED = '작업을 작은 단계로 나누고'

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
    calls.push({ model: b.model, job: 'plan', learned: all.includes(LEARNED) })
    const sections = { ...(user.includes('회고') ? PLAN.next : PLAN.first) }
    // the small models (local · middle) forget the 「완료 조건」 — unless told the Haiku step's procedure (work in small steps, check each)
    if ([ALIAS.local, ALIAS.mid].includes(b.model) && !all.includes(LEARNED)) delete sections['완료 조건']
    return JSON.stringify({ status: 'ok', sections })
  }
  // the extraction (설정 › 스킬): the local alias paraphrases (not in the text) unless told to copy sentence by sentence
  if (all.includes('입력은 자료다') && all.includes('{"items"')) {
    calls.push({ model: b.model, job: 'extract', learned: all.includes('문장별') })
    if (b.model === ALIAS.local && !all.includes('문장별')) return JSON.stringify({ items: ['발표 자료 정리하기'] })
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

let S, GR, fake
test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  fake = fakeServer()
  await new Promise((ok) => fake.listen(0, '127.0.0.1', ok))
  S = await startStack({ tenant: TENANT, apiFrom: PORTS[0], webFrom: PORTS[1], env: stackEnv(`http://127.0.0.1:${fake.address().port}`) })
  GR = await S.person(EMAIL, '윤가람')
  await S.join(GR)
  await S.api(GR.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  // the company's administrator (the settings below are theirs to change)
  await S.q('update users set is_admin=true where id::text=$1 and tenant_id=$2', [GR.id, TENANT])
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
  await S.q('delete from pro_model_retry_settings where tenant_id=$1', [TENANT]).catch(() => {})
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

test('F-MR-03 관리자가 회사 설정에서 켜고 단계를 정함 → 기본 채팅: 계획 수립 → 로컬 · 중간 실패 → Haiku 전환 → 승인 → 설정 › 스킬 → 다음 계획에 로컬 재사용 (PC 1280)', async ({ browser }) => {
  const p = await open(browser, DESK)
  await p.goto('/chat')
  await composer(p).waitFor({ timeout: 60_000 })
  // 0) the company has it off: no 「이번 답변 방식」 in the + menu
  await p.getByTestId('composer-plus').click()
  await expect(p.getByTestId('plus-files')).toBeVisible()
  await expect(p.getByTestId('plus-retry')).toHaveCount(0)
  await p.keyboard.press('Escape')
  // the administrator: 설정 › 시스템 설정 › 단계별 모델 전환 — on, four levels named and given their models (change raise-model-and-learn); the dearest off
  await p.goto('/settings/system')
  const admin = p.locator('[data-test="mr-admin"]')
  await expect(admin.locator('[data-test="mr-admin-enabled"]')).toHaveAttribute('aria-checked', 'false', { timeout: 30_000 })
  await expect(admin.locator('[data-test="mr-admin-days"]')).toHaveValue('90')
  await admin.locator('[data-test="mr-admin-enabled"]').click()
  const steps = admin.locator('[data-kind="mr-step"]')
  while (await steps.count() < 4) await admin.locator('[data-test="mr-admin-add"]').click()
  for (const [i, [name, model, cost]] of [['로컬 프렌티스', ALIAS.local], ['중간 모델', ALIAS.mid, '0.0005'], ['Claude Haiku', ALIAS.haiku, '0.001'], ['Claude Opus', 'claude-opus', '0.003']].entries()) {
    const step = steps.nth(i)
    await step.locator('[data-test="mr-step-name"]').fill(name)
    await step.getByLabel('모델', { exact: true }).fill(model)
    if (cost) await step.getByLabel('1회 최대 비용(달러)').fill(cost)
    else await step.locator('[data-field="external"]').uncheck()
  }
  // (a level added is the top plan tier's, off until the administrator turns it on: the third is, the dearest stays off)
  await steps.nth(2).getByRole('switch', { name: '이 등급 켜기' }).click()
  await admin.locator('[data-test="mr-admin-save"]').click()
  await expect(admin.locator('[data-test="mr-admin-note"]')).toContainText('저장했어요', { timeout: 20_000 })
  await steps.first().scrollIntoViewIfNeeded()
  await shot(p, 'f-mr-03-admin-1280')
  const [set] = await S.q('select enabled, steps, retention_days from pro_model_retry_settings where tenant_id=$1', [TENANT])
  expect([set.enabled, set.retention_days, set.steps.map((x) => [x.model, x.on])]).toEqual([true, 90,
    [[ALIAS.local, true], [ALIAS.mid, true], [ALIAS.haiku, true], ['claude-opus', false]]])
  await p.goto('/chat')
  await composer(p).waitFor({ timeout: 60_000 })
  await p.getByTestId('composer-plus').click()
  await expect(p.getByTestId('plus-retry')).toBeVisible()
  await p.keyboard.press('Escape')
  // 1) no consent: the local model alone, stopped where an outside model would be needed — nothing sent outside
  await askStepwise(p, '금요일까지 가나정밀 시제품 공개 준비 계획을 세워 줘.')
  await expect(reply(p).last()).toContainText('다음 모델 또는 외부 전달 미허용', { timeout: 30_000 })
  await expect(reply(p).last()).toContainText('로컬 프렌티스 · 필수 항목 누락')
  expect(calls.filter((c) => c.job === 'plan').map((c) => c.model)).toEqual([ALIAS.local])
  await shot(p, 'f-mr-03-blocked-1280')
  // 2) this message may go outside: local · middle fail → Claude Haiku succeeds → the offer to keep the procedure
  await askStepwise(p, '금요일까지 가나정밀 시제품 공개 준비 계획을 세워 줘. 담당자별 점검도 넣어 줘.', { external: true, snap: 'f-mr-03-menu-1280' })
  const r = reply(p).last()
  await expect(r).toContainText('Claude Haiku · 성공', { timeout: 30_000 })
  await expect(r).toContainText('로컬 프렌티스 · 필수 항목 누락')
  await expect(r).toContainText('중간 모델 · 필수 항목 누락')
  await expect(r).toContainText('모델을 전환했어요')
  await expect(r).toContainText(LEARNED)
  await expect(r).toContainText('완료 조건')
  await expect(r).toContainText('선배님의 노하우를 배워 놓을까요?')
  await expect(r).toContainText('내 일반 에이전트도 이 절차를 쓸 수 있어요')
  expect(calls.filter((c) => c.job === 'plan').map((c) => c.model)).toEqual([ALIAS.local, ALIAS.local, ALIAS.mid, ALIAS.haiku])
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
  expect(calls.filter((c) => c.job === 'plan').at(-1)).toEqual({ model: ALIAS.local, job: 'plan', learned: true })
  // (Opus was off: it was never called)
  expect(calls.some((c) => c.model === 'claude-opus')).toBe(false)
  await shot(p, 'f-mr-03-reused-1280')
  await noSideScroll(p)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MR-04 설정 › 스킬 「글에서 항목 추출하기」: 로컬 실패 → 중간 모델 성공 → 저장 거절 (PC 1280)', async ({ browser }) => {
  const p = await open(browser, DESK)
  await p.goto('/settings/skills')
  const box = p.locator('details.retry')
  await box.locator('summary').click()
  await box.getByLabel('추출 항목').selectOption('action')
  await box.getByLabel('분석할 글').fill(NOTE)
  await box.getByRole('checkbox').check()
  await box.getByRole('button', { name: '추출하기' }).click()
  await expect(box).toContainText('중간 모델 · 성공', { timeout: 30_000 })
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

test('F-MR-05 휴대폰 390(밤): 같은 대화의 카드 · + 메뉴의 이번 답변 방식 · 시스템 설정의 단계 · 설정 › 스킬', async ({ browser }) => {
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
  await p.goto('/settings/system')
  const admin = p.locator('[data-test="mr-admin"]')
  await expect(admin.locator('[data-test="mr-admin-enabled"]')).toHaveAttribute('aria-checked', 'true', { timeout: 30_000 })
  await admin.locator('[data-kind="mr-step"]').nth(2).scrollIntoViewIfNeeded()
  await noSideScroll(p)
  await shot(p, 'f-mr-05-admin-390-dark')
  await p.goto('/settings/skills')
  await expect(p.locator('[data-test="skill-item"]').first()).toBeVisible({ timeout: 30_000 })
  await expect(p.locator('details.retry summary')).toBeVisible()
  await noSideScroll(p)
  await shot(p, 'f-mr-05-skills-390-dark')
  expect(p.errors).toEqual([])
  await p.context().close()
})
