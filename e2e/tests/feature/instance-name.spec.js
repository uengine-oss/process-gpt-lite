// 건 이름 — 보드 · 업무 화면에서 건을 이름으로 구분한다 (change instance-name-ai · completion instance-semantic-naming, 설계
// openspec/changes/instance-name-ai/design.md, 서버 server/lib/instanceName.js). 2026-12-25 PO 녹화: 보드 카드가
// 「영업활동 프로세스_5beb2108-…」처럼 uuid 로 보여 서로 구분되지 않았다 — 옛 엔진이 「<정의 이름>_<uuid>」로 이름을 붙였고, 그 뒤 코드는
// 정의 이름과 같을 때만 다시 지어 그 이름이 남았다. 이제 이름 짓기는 completion 의 한 단계가 맡고, Lite 는 아직 기계적인 이름이면
// 「<프로세스> · <시작 시각>」을 보인다.
// 지어낸 회사 「가나소프트(가상)」: 정하윤(관리자) · 윤가람(영업 담당). 「영업 관리(가상)」 정의와 가상 건 10건(server/scripts/salesBoardDemo.mjs)
// 가운데 셋은 옛 엔진이 남긴 이름(「<정의 이름>_<uuid>」 둘 · 정의 이름 그대로 하나)으로 덮어쓴다.
//   F-IN-01 (PC 1280 · 밝게) 보드: 옛 이름 셋은 「영업 관리(가상) · <시작 시각>」, 나머지는 제 이름 그대로 · 어느 카드에도 uuid 가 없음
//   F-IN-02 (PC) 카드 → 지금 단계 업무 화면: 건 이름 줄도 같은 이름(uuid 아님)
//   F-IN-03 (PC) 윤가람의 「＋ 신청」 → 엔진(대역)이 정의 이름을 자리 표시로 넣고 → 새 카드는 「<프로세스> · <시작 시각>」 → 이름 짓기 단계가
//           지은 이름으로 바뀜 · 엔진에 name_language 'ko'
//   F-IN-04 (PC · 영어) 같은 신청을 영어 화면에서: 엔진에 name_language 'en' · 이름 짓기 단계에 language 'en' · 카드에 그 이름(Lite 가 한글을
//           찾아 바꾸지 않음)
//   F-IN-05 (휴대폰 390 · 어둡게) 보드의 이름 · 넘침 없음
// 자기 스택(lib/localStack.js — 회사 instance-name-ui, 회사 그래프는 메모리 대역)과 엔진 대역(lib/fakeCompletion.js — 시작 · 제출을 받아 다음
// 단계로, 이름은 엔진처럼 정의 이름 → 이름 짓기 단계). 이름 짓기 단계: IN_NAMING_URL 을 주면 실제 completion 의 POST /generate-name(그
// 모델), 없으면 대역의 답 「<프로세스> · <처음 값 둘>」. 실제 모델 · 공용 서비스는 부르지 않는다(IN_NAMING_URL 을 줄 때만).
//   cd e2e && NODE_PATH=<word-extractor 가 든 server/node_modules> ~/.claude/tools/lite/reclock.sh run instance-name -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/instance-name.spec.js
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { startFakeCompletion } from '../../lib/fakeCompletion.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/changes/instance-name-ai/e2e')
const WIDE = { viewport: { width: 1280, height: 800 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'instance-name-ui'
const SD = await import(path.join(REPO, 'server/scripts/salesBoardDemo.mjs'))
const PROC = SD.DEFINITION.processDefinitionName
const LABEL = new RegExp(`^${PROC.replace(/[()]/g, '\\$&')} · \\d+월 \\d+일 \\d\\d:\\d\\d$`)
const NAME_DELAY = Number(process.env.IN_NAME_DELAY_MS || 4000)

let S, FC, HAYUN, GARAM, CASES, LEGACY
const CAST = () => [HAYUN, GARAM].filter(Boolean)
test.beforeAll(async () => {
  test.setTimeout(300_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const pg = (await import('node:module')).createRequire(path.join(REPO, 'server/package.json'))('pg')
  const { config } = await import(path.join(REPO, 'server/config.js'))
  const db = new pg.Pool({ ...config.db, max: 3 })
  // the engine names a new case a moment after the start (its polling) — the screen shows the placeholder first
  FC = await startFakeCompletion({ q: async (t, p) => (await db.query(t, p)).rows, naming: process.env.IN_NAMING_URL || null, nameDelayMs: NAME_DELAY })
  FC.db = db
  S = await startStack({ tenant: TENANT, apiFrom: 9451, webFrom: 5851, graph: true, graphPort: 9206, env: {
    PRO_COMPLETION_URL: FC.url, PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_JUDGE_URL: '', PRO_JUDGE_LLM: '0', PRO_TEAM_ASSIST: '0',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_MEMENTO_URL: NOWHERE, PRO_EMBED_URL: '', PRO_MINER_URL: NOWHERE,
    PRO_OFFICE_MCP_URL: NOWHERE, PRO_CLI_AGENT_URL: NOWHERE,
  } })
  console.log(`[instance-name] BFF ${S.apiPort} · web ${S.webPort} · engine stand-in ${FC.port}${process.env.IN_NAMING_URL ? ` · naming ${process.env.IN_NAMING_URL}` : ''}`)
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  HAYUN = await again(() => S.person('pro-rt-instance-name-ai-a@uengine.org', '정하윤'))
  GARAM = await again(() => S.person('pro-rt-instance-name-ai-b@uengine.org', '윤가람'))
  for (const p of CAST()) { await again(() => S.join(p)); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}) }
  await S.q('update users set is_admin=(id=$1) where tenant_id=$2 and id = any($3::uuid[])', [HAYUN.id, TENANT, CAST().map((p) => p.id)])
  for (const [role, p] of [['영업 담당', GARAM], ['프리세일즈', HAYUN], ['보안 담당', HAYUN], ['영업 팀장', HAYUN]]) {
    await S.q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3) on conflict (tenant_id,proc_def_id,role) do update set user_id=excluded.user_id`, [TENANT, role, p.id])
  }
  await SD.removeSales(S.q, TENANT)
  await SD.seedSalesDefinition(S.q, TENANT)
  CASES = await SD.seedSalesInstances(S.q, TENANT, { sales: GARAM.id, presales: HAYUN.id, security: HAYUN.id, lead: HAYUN.id })
  // what the old engine left on three of them: 「<정의 이름>_<uuid>」 (two) and the definition's own name (one)
  const uuid = (x) => x.inst.split('.').pop()
  LEGACY = [CASES[0], CASES[3], CASES[4]]
  await S.q('update bpm_proc_inst set proc_inst_name=$2 where proc_inst_id=$1', [LEGACY[0].inst, `${PROC}_${uuid(LEGACY[0])}`])
  await S.q('update bpm_proc_inst set proc_inst_name=$2 where proc_inst_id=$1', [LEGACY[1].inst, `${PROC}_${uuid(LEGACY[1])}`])
  await S.q('update bpm_proc_inst set proc_inst_name=$2 where proc_inst_id=$1', [LEGACY[2].inst, PROC])
})
test.afterAll(async () => {
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    await SD.removeSales(S.q, TENANT).catch(() => {})
    for (const sql of ['delete from notifications where tenant_id=$1', 'delete from pro_role_assignments where tenant_id=$1', 'delete from pro_team_members where tenant_id=$1']) await S.q(sql, [TENANT]).catch(() => {})
    for (const p of CAST()) {
      await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [p.id]).catch(() => {})
      await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
    }
    await S.stop()
  }
  if (FC) { await FC.close(); await FC.db.end().catch(() => {}) }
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
const card = (p, inst) => p.locator(`[data-testid="board-card-item"][data-inst="${inst}"]:not([data-shadow])`)
const titles = (p) => p.locator('[data-testid="board-card-item"] .t').allInnerTexts()
const UUID = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/i

test('F-IN-01 보드 — 옛 uuid 이름은 「프로세스 · 시작 시각」, 제 이름은 그대로', async ({ browser }) => {
  const p = await open(browser, HAYUN, WIDE, `/boards/${SD.PID}`)
  await expect(p.getByTestId('board')).toBeVisible({ timeout: 30_000 })
  for (const x of LEGACY) await expect(card(p, x.inst).locator('.t')).toHaveText(LABEL)
  const labels = await Promise.all(LEGACY.map((x) => card(p, x.inst).locator('.t').innerText()))
  expect(new Set(labels).size).toBe(labels.length) // told apart by when they started
  for (const x of CASES.filter((c) => !LEGACY.includes(c) && c.at.length)) await expect(card(p, x.inst).locator('.t')).toHaveText(x.name)
  expect((await titles(p)).filter((t) => UUID.test(t))).toEqual([])
  await shot(p, 'in01-board-1280')
  expect(p.errors).toEqual([])
})

test('F-IN-02 카드 → 업무 화면의 건 이름도 같은 이름', async ({ browser }) => {
  const p = await open(browser, HAYUN, WIDE, `/boards/${SD.PID}`)
  const x = LEGACY[0]
  const label = await card(p, x.inst).locator('.t').innerText()
  await card(p, x.inst).locator('button.cb').click()
  await expect(p).toHaveURL(/\/routines\/sales_mgmt_demo\.[^/]+\/work/)
  await expect(p.locator('p.case')).toHaveText(label, { timeout: 20_000 })
  await expect(p.locator('p.case')).not.toHaveText(UUID)
  await shot(p, 'in02-work-1280')
  expect(p.errors).toEqual([])
})

async function request(p, { company, contact, need, send = '시작하기' }) {
  await p.getByTestId('board-request-open').click()
  const sheet = p.getByTestId('board-request')
  await sheet.locator('[data-field="company"] input').fill(company)
  await sheet.locator('[data-field="contact"] input').fill(contact)
  await sheet.locator('[data-field="product"] .choice').filter({ hasText: 'Process GPT Lite' }).click()
  await sheet.locator('[data-field="size"] input').fill('900')
  await sheet.locator('[data-field="need"] textarea').fill(need)
  await sheet.getByRole('button', { name: send }).click()
  await expect(sheet).toHaveCount(0, { timeout: 20_000 })
  // (the case it started opens: back to the board for its card)
  await expect(p.getByTestId('work-panel')).toBeVisible({ timeout: 30_000 })
  await p.goto(`/boards/${SD.PID}`)
}
const newest = async () => (await S.q(`select proc_inst_id, proc_inst_name from bpm_proc_inst where tenant_id=$1 and proc_def_id=$2 order by start_date desc, updated_at desc limit 1`, [TENANT, SD.PID]))[0]
const named = async (instId, not) => expect.poll(async () => (await S.q('select proc_inst_name from bpm_proc_inst where proc_inst_id=$1', [instId]))[0]?.proc_inst_name, { timeout: 60_000 }).not.toBe(not)

test('F-IN-03 신청 → 처음엔 「프로세스 · 시작 시각」 → 이름 짓기 단계의 이름', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE, `/boards/${SD.PID}`)
  await expect(p.getByTestId('board')).toBeVisible({ timeout: 30_000 })
  const before = FC.names.length
  await request(p, { company: '자람소프트(가상)', contact: '홍가은(가상)', need: '사내 결재 흐름을 한곳에서(가상)' })
  expect(FC.calls.at(-1).name_language).toBe('ko')
  const inst = (await newest()).proc_inst_id
  // the placeholder: the definition's name in the row, 「<process> · <start time>」 on the card
  await expect(card(p, inst).locator('.t')).toHaveText(LABEL, { timeout: 20_000 })
  await shot(p, 'in03-placeholder-1280')
  await named(inst, PROC)
  const name = (await S.q('select proc_inst_name from bpm_proc_inst where proc_inst_id=$1', [inst]))[0].proc_inst_name
  expect(FC.names[before]).toMatchObject({ kind: 'instance', language: 'ko', process_name: PROC })
  expect(name).toContain('자람소프트')
  await p.reload()
  await expect(card(p, inst).locator('.t')).toHaveText(name, { timeout: 20_000 })
  await shot(p, 'in03-named-1280')
  expect(p.errors).toEqual([])
})

test('F-IN-04 영어 화면의 신청 — 이름 언어 en, Lite 는 이름을 바꾸지 않는다', async ({ browser }) => {
  await S.api(GARAM.token, '/me/lang', { method: 'PUT', body: { lang: 'en' } })
  try {
    const p = await open(browser, GARAM, WIDE, `/boards/${SD.PID}`, { lang: 'en' })
    await expect(p.getByTestId('board')).toBeVisible({ timeout: 30_000 })
    const before = FC.names.length
    await request(p, { company: 'Jaram Soft (fictional)', contact: 'Gaeun Hong', need: 'One place for approvals', send: 'Start' })
    expect(FC.calls.at(-1).name_language).toBe('en')
    const inst = (await newest()).proc_inst_id
    await named(inst, PROC)
    expect(FC.names[before]).toMatchObject({ kind: 'instance', language: 'en' })
    const name = (await S.q('select proc_inst_name from bpm_proc_inst where proc_inst_id=$1', [inst]))[0].proc_inst_name
    await p.reload()
    await expect(card(p, inst).locator('.t')).toHaveText(name, { timeout: 20_000 })
    // a while later it is still the engine's name (no Hangul rewrite on Lite's side)
    await p.waitForTimeout(6000)
    expect((await S.q('select proc_inst_name from bpm_proc_inst where proc_inst_id=$1', [inst]))[0].proc_inst_name).toBe(name)
    await shot(p, 'in04-named-1280-en')
    expect(p.errors).toEqual([])
  } finally { await S.api(GARAM.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}) }
})

test('F-IN-05 휴대폰 390 · 어둡게 — 보드의 이름 · 넘침 없음', async ({ browser }) => {
  const m = await open(browser, HAYUN, PHONE, `/boards/${SD.PID}`, { theme: 'dark' })
  await expect(m.getByTestId('board')).toBeVisible({ timeout: 30_000 })
  await expect(card(m, LEGACY[0].inst).locator('.t')).toHaveText(LABEL)
  expect((await titles(m)).filter((t) => UUID.test(t))).toEqual([])
  expect(await noOverflow(m)).toBe(true)
  await card(m, LEGACY[0].inst).scrollIntoViewIfNeeded()
  await shot(m, 'in05-board-390-dark')
  expect(m.errors).toEqual([])
})
