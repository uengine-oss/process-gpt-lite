// 프로세스 보드 — 프로세스별 칸반 · 신청 · 카드 대화(change process-kanban-sales-example, 설계 openspec/changes/process-kanban-sales-example/design.md,
// 서버 server/lib/boards/* · routes/boards.js, 화면 src/views/BoardView.vue · components/board/*).
// 지어낸 회사 「가나소프트(가상)」: 정하윤(관리자 · 영업 팀장) · 윤가람(영업 담당) · 도윤서(프리세일즈) · 한지우(마케팅 — 보드 참여자 아님).
//   F-PB-01 (PC 1280 · 밝게) 회사 프로세스 지도의 「영업 관리(가상)」 → 「보드」 → 보드가 없으니 만들기: 프로세스의 단계에서 초안 → 템플릿 「영업 관리」로 채우기
//           → 예제 건(가상) 넣기 → 칸반(열 = 단계, 예제 7건)
//   F-PB-02 (PC) 한지우가 보드 목록에서 영업 관리 → 「＋ 신청」 → 양식(필수 빠짐은 거절) → 카드가 「리드」에 생기고 자기 건만 보임 → 담당(윤가람)에게 알림
//   F-PB-03 (PC) 윤가람이 카드에서 질문 — 안내에 있는 것은 AI 가 근거와 함께 답, 할인 결정은 영업 팀장(정하윤)에게 넘김 → 정하윤이 답 → 메시지
//   F-PB-04 (PC · 휴대폰 390 밝게) 윤가람이 끌어 옮김(리드 → 상담) · 견적은 「견적 금액」을 채우며 · 계약은 계약 예정일을 채우고 승인 요청 →
//           정하윤 휴대폰 Home 의 「승인」 알림 → 열기 → 승인 → 카드가 계약으로 · 한지우 휴대폰 Home 에 「→ 계약」 알림
//   F-PB-05 (휴대폰 390 · 어둡게) 윤가람: 열을 옆으로 넘기는 칸반 · 카드 서랍 · 「단계 옮기기」(끌기 없음) · 화면 밖으로 넘치지 않음
//   F-PB-06 (PC 1280 · 어둡게 · 영어) 보드와 카드 서랍이 어두운 화면 · 영어 화면에서 보임
// 자기 스택(lib/localStack.js — 회사 process-board-ui, 회사 그래프는 메모리 대역 graph: true)을 띄우고 지운다. 판정 · 모델은 이 파일이 띄운 대역이다
// (질문의 글을 보고 대본대로 — 시험의 대역이지 앱의 판단이 아니다). 실제 모델 · 공용 서비스는 부르지 않는다.
//   cd e2e && NODE_PATH=<word-extractor 가 든 server/node_modules> ~/.claude/tools/lite/reclock.sh run process-board -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/process-board.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/changes/process-kanban-sales-example/e2e')
const WIDE = { viewport: { width: 1280, height: 800 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'process-board-ui'
const PROC = 'sales-demo'
const STEPS = [['리드 접수', '영업 담당'], ['상담 · 요구 파악', '영업 담당'], ['제안 · 데모', '프리세일즈'], ['견적', '영업 담당'], ['계약', '영업 팀장'], ['인도', '영업 담당']]

// ---- the stand-in judge and model: the question is read as this test's script says (a stand-in, not the app's judgment) ----
const seen = []
const said = (state) => /\[(?:질문|Question)\] (.*)$/m.exec(String(state || ''))?.[1] || ''
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
function stand(req, res, b) {
  const send = (o) => { res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
  if (req.url.startsWith('/judge')) {
    const q = said(b.state)
    const keys = (b.options || []).map((o) => o.key)
    seen.push({ q, keys })
    if (keys.includes('ai')) return send({ probabilities: /유효|valid/.test(q) ? { ai: 0.93, person: 0.07 } : { ai: 0.12, person: 0.88 }, model: 'stand-in' })
    return send({ probabilities: Object.fromEntries(keys.map((k) => [k, /할인|discount/.test(q) ? (k === 'role_lead' ? 0.86 : 0.04) : (k === 'owner' ? 0.8 : 0.05)])), model: 'stand-in' })
  }
  const q = said(String(b.messages?.at(-1)?.content || ''))
  const content = /유효|valid/.test(q) ? { found: true, answer: '견적은 보낸 날부터 30일 동안 유효해요.', basis: '안내 · 견적 유효 기간' } : { found: false, answer: '', basis: '' }
  send({ choices: [{ message: { role: 'assistant', content: JSON.stringify(content) }, finish_reason: 'stop' }] })
}

let S, HAYUN, GARAM, YUNSEO, JIWOO, BOARD, CARD
test.beforeAll(async () => {
  test.setTimeout(300_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const port = await listen(http.createServer(async (req, res) => stand(req, res, await bodyOf(req))))
  S = await startStack({ tenant: TENANT, apiFrom: 9431, webFrom: 5831, graph: true, graphPort: 9196, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${port}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_JUDGE_URL: `http://127.0.0.1:${port}/judge`, PRO_JUDGE_LLM: '0',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_TEAM_ASSIST: '0',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE,
    PRO_EMBED_URL: '', PRO_MINER_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_CLI_AGENT_URL: NOWHERE,
  } })
  console.log(`[process-board] BFF ${S.apiPort} · web ${S.webPort}`)
  await S.graph.seed({
    tasks: STEPS.map(([key, role], i) => ({ key, role, n: 12, entry_share: i ? 0 : 1 })),
    processes: [{ key: PROC, name: '영업 관리(가상)', tasks: STEPS.map(([k]) => k), entries: [STEPS[0][0]], status: 'adopted', cases: 12, band: 'said' }],
    next: [...STEPS.slice(1).map(([k], i) => ({ from: STEPS[i][0], to: k, p: 1, n: 12 })), { from: STEPS.at(-1)[0], to: '__end__', p: 1, n: 12 }],
  })
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  HAYUN = await again(() => S.person('pro-rt-process-kanban-sales-example-a@uengine.org', '정하윤'))
  GARAM = await again(() => S.person('pro-rt-process-kanban-sales-example-b@uengine.org', '윤가람'))
  YUNSEO = await again(() => S.person('pro-rt-process-kanban-sales-example-c@uengine.org', '도윤서'))
  JIWOO = await again(() => S.person('pro-rt-process-kanban-sales-example-d@uengine.org', '한지우'))
  for (const p of [HAYUN, GARAM, YUNSEO, JIWOO]) { await again(() => S.join(p)); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}) }
  await S.q('update users set is_admin=(id=$1) where tenant_id=$2 and id = any($3::uuid[])', [HAYUN.id, TENANT, [HAYUN.id, GARAM.id, YUNSEO.id, JIWOO.id]])
  // the company's role holders (설정 › 팀 · 역할): the board takes them for its roles of the same name
  for (const [role, p] of [['영업 담당', GARAM], ['영업 팀장', HAYUN], ['프리세일즈', YUNSEO]]) {
    await S.q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3) on conflict (tenant_id,proc_def_id,role) do update set user_id=excluded.user_id`, [TENANT, role, p.id])
  }
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  for (const sql of ['delete from pro_boards where tenant_id=$1', 'delete from notifications where tenant_id=$1', 'delete from pro_role_assignments where tenant_id=$1',
    'delete from pro_team_members where tenant_id=$1']) await S.q(sql, [TENANT]).catch(() => {})
  for (const p of [HAYUN, GARAM, YUNSEO, JIWOO].filter(Boolean)) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [p.id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
  }
  await S.stop()
})

async function open(browser, who, opts, url, { theme = 'light', lang = 'ko' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s, th, lg]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', lg)
  }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  if (url) await p.goto(url)
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 2000))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const col = (p, stage) => p.locator(`section.col[data-stage="${stage}"]`)
const cardIn = (p, stage, text) => col(p, stage).getByTestId('board-card-item').filter({ hasText: text })
const notices = (who) => S.api(who.token, '/notifications')

test('F-PB-01 프로세스 지도 → 보드 → 단계 초안 → 영업 템플릿 · 예제 → 칸반', async ({ browser }) => {
  const p = await open(browser, HAYUN, WIDE, `/process-map?proc=${encodeURIComponent(PROC)}`)
  await expect(p.getByTestId('onto-board-button')).toBeVisible({ timeout: 30_000 })
  await shot(p, 'pb01-map-1280')
  await p.getByTestId('onto-board-button').click()
  const setup = p.getByTestId('board-setup')
  await expect(setup).toBeVisible()
  // the draft: one column per step of the process, then 완료 · 중단
  await expect(setup.getByTestId('board-setup-steps')).toContainText('리드 접수')
  await expect(setup.locator('[data-stage]')).toHaveCount(STEPS.length + 2)
  await expect(setup.locator('[data-stage="s1"] input.nm')).toHaveValue('리드 접수')
  await shot(p, 'pb01-draft-1280')
  await setup.getByTestId('board-setup-template-sales').click()
  await expect(setup.locator('[data-stage="contract"]')).toBeVisible()
  await expect(setup.getByTestId('board-setup-examples')).toBeChecked()
  await shot(p, 'pb01-template-1280')
  await setup.getByTestId('board-setup-save').click()
  await expect(p.getByTestId('board')).toBeVisible({ timeout: 20_000 })
  BOARD = await p.getByTestId('board').getAttribute('data-board')
  await expect(p.getByTestId('board-card-item')).toHaveCount(7)
  await expect(col(p, 'quote').getByTestId('board-card-item')).toHaveCount(2)
  await expect(col(p, 'contract').locator('.gate')).toHaveText('승인')
  // the board belongs to the process: the map's 「보드」 now opens it
  expect((await S.api(HAYUN.token, `/boards/for?kind=map&key=${PROC}`)).board).toBe(BOARD)
  await shot(p, 'pb01-board-1280')
  expect(p.errors).toEqual([])
})

test('F-PB-02 한지우의 신청 → 리드에 카드 · 자기 건만 · 담당에게 알림', async ({ browser }) => {
  const p = await open(browser, JIWOO, WIDE, '/boards')
  await expect(p.getByTestId('board-hub-item')).toHaveCount(1)
  await p.getByTestId('board-hub-item').click()
  await expect(p.getByTestId('board')).toBeVisible()
  // not on the board: their own cards only (none yet)
  await expect(p.getByTestId('board-card-item')).toHaveCount(0)
  await expect(p.locator('.tiles .own')).toBeVisible()
  await p.getByTestId('board-request-open').click()
  const sheet = p.getByTestId('board-request')
  await sheet.locator('[data-field="contact"] input').fill('홍가은(가상)')
  await sheet.getByTestId('board-request-send').click()
  await expect(sheet.getByTestId('board-request-error')).toBeVisible()
  await expect(sheet.locator('[data-field="company"] .msg')).toBeVisible()
  await sheet.locator('[data-field="company"] input').fill('자람소프트(가상)')
  await sheet.locator('[data-field="email"] input').fill('contact@jaram.example')
  await sheet.locator('[data-field="product"] select').selectOption('Process GPT Lite')
  await sheet.locator('[data-field="size"] input').fill('900')
  await sheet.locator('[data-field="source"] select').selectOption('전시회')
  await sheet.locator('[data-field="need"] textarea').fill('사내 결재 흐름을 한곳에서 보고 싶다고 해요(가상)')
  await shot(p, 'pb02-request-1280')
  await sheet.getByTestId('board-request-send').click()
  await expect(p.getByTestId('board-card')).toBeVisible()
  await expect(p.getByTestId('board-card-stage')).toHaveText(/리드/)
  CARD = await p.getByTestId('board-card').getAttribute('data-card')
  await p.getByTestId('board-card-close').click()
  await expect(p.getByTestId('board-card-item')).toHaveCount(1)
  await expect(cardIn(p, 'lead', '자람소프트(가상)')).toBeVisible()
  await shot(p, 'pb02-mine-only-1280')
  // the owner: 윤가람 (the only 영업 담당), told on Home
  const n = await notices(GARAM)
  expect(n.some((x) => x.type === 'board_request' && /자람소프트/.test(x.title)), JSON.stringify(n.map((x) => x.title))).toBe(true)
  expect(p.errors).toEqual([])
})

test('F-PB-03 카드에서 질문 — AI 답(근거) · 영업 팀장에게 넘김 · 답 · 메시지', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE, `/boards/${BOARD}?card=${CARD}`)
  const d = p.getByTestId('board-card')
  await expect(d).toBeVisible()
  await expect(d.getByTestId('board-card-owner')).toHaveValue(GARAM.id)
  await d.getByTestId('board-mode-question').click()
  await d.getByTestId('board-compose').fill('견적은 며칠 동안 유효해요?')
  await d.getByTestId('board-send').click()
  await expect(d.getByTestId('board-answer').filter({ hasText: '30일' })).toBeVisible({ timeout: 15_000 })
  await expect(d.locator('[data-by="ai"] .basis')).toContainText('안내 · 견적 유효 기간')
  await d.getByTestId('board-compose').fill('이 고객이 할인 15%를 원해요. 해 줘도 될까요?')
  await d.getByTestId('board-send').click()
  await expect(d.getByTestId('board-route').filter({ hasText: '영업 팀장(정하윤)에게 물었어요' })).toBeVisible({ timeout: 15_000 })
  await shot(p, 'pb03-question-1280')
  // 정하윤 answers where the notice opens
  const n = await notices(HAYUN)
  const qn = n.find((x) => x.type === 'board_question')
  expect(qn, JSON.stringify(n.map((x) => x.title))).toBeTruthy()
  const h = await open(browser, HAYUN, WIDE, qn.url)
  const hd = h.getByTestId('board-card')
  await expect(hd.getByTestId('board-reply')).toBeVisible()
  await hd.getByTestId('board-reply').fill('10%까지는 바로 되고, 15%는 1년 계약이면 괜찮아요.')
  await hd.getByTestId('board-reply-send').click()
  await expect(hd.getByTestId('board-answer').filter({ hasText: '1년 계약' })).toBeVisible()
  await h.close()
  // the asker sees it live (the board event) and writes a message to the card
  await expect(d.getByTestId('board-answer').filter({ hasText: '1년 계약' })).toBeVisible({ timeout: 15_000 })
  await d.getByTestId('board-mode-message').click()
  await d.getByTestId('board-compose').fill('1년 계약으로 제안해 볼게요.')
  await d.getByTestId('board-send').click()
  await expect(d.locator('[data-kind="message"]').filter({ hasText: '1년 계약으로 제안' })).toBeVisible()
  await shot(p, 'pb03-talk-1280')
  expect((await notices(JIWOO)).some((x) => x.type === 'board_message')).toBe(true)
  expect(p.errors).toEqual([])
})

test('F-PB-04 옮기기 — 끌기 · 채울 칸 · 승인 요청 → 승인 → 계약 · 신청자 알림', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE, `/boards/${BOARD}`)
  await expect(cardIn(p, 'lead', '자람소프트')).toBeVisible()
  // a wide screen drags a card onto another column
  await cardIn(p, 'lead', '자람소프트').dragTo(col(p, 'discovery'))
  await expect(cardIn(p, 'discovery', '자람소프트')).toBeVisible({ timeout: 10_000 })
  // 견적 asks for the quote amount: the card opens with that question
  await cardIn(p, 'discovery', '자람소프트').dragTo(col(p, 'quote'))
  const d = p.getByTestId('board-card')
  await expect(d.getByTestId('board-move-need')).toContainText('견적 금액')
  await d.locator('[data-testid="board-move-need"] [data-field="amount"] input').fill('810')
  await shot(p, 'pb04-needs-field-1280')
  await d.getByTestId('board-move-fill').click()
  await expect(d.getByTestId('board-card-stage')).toHaveText(/견적/)
  // 계약: the contract date, then the sales lead's approval
  await d.getByTestId('board-move-to').selectOption('contract')
  await d.getByTestId('board-move-go').click()
  await expect(d.getByTestId('board-move-need')).toContainText('계약 예정일')
  await d.locator('[data-testid="board-move-need"] [data-field="contract_date"] input').fill('2027-01-20')
  await d.getByRole('button', { name: '채우고 승인 요청' }).click()
  await expect(d.getByTestId('board-pending')).toContainText('계약', { timeout: 10_000 })
  // (the one who asked never decides it — 네 눈)
  await expect(d.getByTestId('board-pending')).toContainText('자기가 낸 승인 요청은 다른 사람이 결정해요')
  await shot(p, 'pb04-approval-asked-1280')
  // 정하윤 on her phone: the Home card 「승인」 opens the card; approving moves it
  const h = await open(browser, HAYUN, PHONE, '/chat')
  await h.locator('.seg button').filter({ hasText: /^(홈|Home)$/ }).click()
  const nc = h.locator('[data-test="notice-card"]').filter({ hasText: '승인 요청' }).filter({ hasText: '자람소프트' })
  await expect(nc.first()).toBeVisible({ timeout: 20_000 })
  await expect(nc.first().locator('.verb')).toHaveText('승인')
  await shot(h, 'pb04-home-approval-390')
  await nc.first().getByRole('button', { name: '열기' }).click()
  const hd = h.getByTestId('board-card')
  await expect(hd.getByTestId('board-approve')).toBeVisible()
  await hd.getByTestId('board-decide-note').fill('1년 계약 조건이면 좋아요.')
  await hd.getByTestId('board-approve').click()
  await expect(hd.getByTestId('board-card-stage')).toHaveText(/계약/)
  await shot(h, 'pb04-approved-390')
  await h.close()
  await expect(cardIn(p, 'contract', '자람소프트')).toBeVisible({ timeout: 15_000 })
  // the requester hears of it on Home
  const j = await open(browser, JIWOO, PHONE, '/chat')
  await j.locator('.seg button').filter({ hasText: /^(홈|Home)$/ }).click()
  const jn = j.locator('[data-test="notice-card"]').filter({ hasText: '→ 계약' })
  await expect(jn.first()).toBeVisible({ timeout: 20_000 })
  await shot(j, 'pb04-requester-home-390')
  await j.close()
  expect(p.errors).toEqual([])
})

test('F-PB-05 휴대폰 390 · 어둡게 — 칸반 · 서랍 · 단계 옮기기', async ({ browser }) => {
  const p = await open(browser, GARAM, PHONE, `/boards/${BOARD}`, { theme: 'dark' })
  await expect(p.getByTestId('board')).toBeVisible()
  expect(await noOverflow(p)).toBe(true)
  await shot(p, 'pb05-board-390-dark')
  // the columns go sideways, one at a time
  await col(p, 'discovery').scrollIntoViewIfNeeded()
  await shot(p, 'pb05-board-swipe-390-dark')
  await cardIn(p, 'lead', '가나정밀').click()
  const d = p.getByTestId('board-card')
  await expect(d).toBeVisible()
  expect(await noOverflow(p)).toBe(true)
  await d.getByTestId('board-move-to').selectOption('discovery')
  await shot(p, 'pb05-drawer-390-dark')
  await d.getByTestId('board-move-go').click()
  await expect(d.getByTestId('board-card-stage')).toHaveText(/상담/)
  await d.getByTestId('board-mode-question').click()
  await d.getByTestId('board-compose').fill('견적 유효 기간이 어떻게 돼요?')
  await d.getByTestId('board-send').click()
  await expect(d.getByTestId('board-answer').filter({ hasText: '30일' })).toBeVisible({ timeout: 15_000 })
  await shot(p, 'pb05-drawer-answer-390-dark')
  // a stopped case needs a reason
  await d.getByTestId('board-move-to').selectOption('lost')
  await d.getByTestId('board-move-go').click()
  await expect(d.getByTestId('board-move-reason')).toBeVisible()
  await d.getByTestId('board-move-reason').fill('다른 제품으로 정했다고 해요(가상)')
  await d.getByRole('button', { name: '까닭과 함께 옮기기' }).click()
  await expect(d.getByTestId('board-card-stage')).toHaveText(/실패/)
  expect(await noOverflow(p)).toBe(true)
  expect(p.errors).toEqual([])
})

test('F-PB-06 PC 어둡게 · 영어 화면', async ({ browser }) => {
  const p = await open(browser, HAYUN, WIDE, `/boards/${BOARD}?card=${CARD}`, { theme: 'dark' })
  await expect(p.getByTestId('board-card')).toBeVisible()
  await expect(p.getByTestId('board-card').locator('[data-kind="approval_request"]')).toBeVisible()
  await shot(p, 'pb06-card-1280-dark')
  await p.getByTestId('board-card-close').click()
  await shot(p, 'pb06-board-1280-dark')
  const e = await open(browser, HAYUN, WIDE, `/boards/${BOARD}`, { lang: 'en' })
  await expect(e.getByTestId('board')).toBeVisible()
  await expect(e.getByTestId('board-request-open')).toContainText('Request')
  await shot(e, 'pb06-board-1280-en')
  expect([...p.errors, ...e.errors]).toEqual([])
})
