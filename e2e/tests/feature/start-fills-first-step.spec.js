// 시작이 첫 단계의 결과가 되고, 완료 기준은 AI 가 먼저 보고, 자료가 실제로 쌓인다 (change openspec/changes/start-fills-first-step). PO 12-27 녹화의 차례 그대로:
// 프로세스의 자료를 켠다 → 보드의 「＋ 신규」에 적는다 → 시작 → 다음 단계가 열려 있다 → 「데이터」의 테이블에 한 줄.
//   F-SFF-01 (PC) 회사 지도의 프로세스        F-SFF-02 (PC) 패키지로 설치한 프로세스        F-SFF-03 (PC) 등록된 정의(양식 있음)
//   F-SFF-04 (PC) 완료 기준: 모자란 까닭 → 고쳐서 시작 → 업무 화면에서 그대로 내기 · AI 가 답하지 못하면 직접 체크
//   F-SFF-05 (PC) 자료를 켤 때: 말로 하고 제안을 기다리는 동안 · 만들지 못한 까닭과 다시 하기 · 이미 쌓는 프로세스는 자료가 온 곳을 연다
//   F-SFF-07 (PC) 채팅의 프로세스 카드: 시작 단추는 하나, 적은 것이 첫 단계의 결과
//   F-SFF-06 (접이식 720 · 휴대폰 390 · 어둡게 · 영어) 같은 길, 가로로 넘치지 않고 영어에 한국어 글이 남지 않음
// 서버 규칙은 server/test/start-first-step.integration.test.js(SF-S) · start-fills-data.integration.test.js(SF-D)가 본다.
// 자기 스택(회사 sor-test-sff, 회사 그래프 · 엔진 · 모델은 대역 — 모델은 이 시험이 정한 답). 회사 · 사람은 지어낸 것.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run sff -- npx playwright test --project=feature tests/feature/start-fills-first-step.spec.js --workers=1
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'
import { keepData } from '../../lib/companyTables.js'
import { startFakeCompletion } from '../../lib/fakeCompletion.js'

const TENANT = 'sor-test-sff'
process.env.PRO_TENANT_ID = TENANT; process.env.PRO_BACKGROUND = '0'
const FX = await import(path.join(REPO, 'server/test/fixtures/sor.mjs')), X = await import(path.join(REPO, 'server/test/fixtures/packages.mjs'))
test.describe.configure({ mode: 'serial', timeout: 300_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 30_000, navigationTimeout: 120_000 })
const SHOTS = process.env.SFF_SHOTS || path.join(REPO, 'openspec/changes/start-fills-first-step/e2e')
const WIDE = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const FOLD = { viewport: { width: 720, height: 812 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9', DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'sff-ui-'))
const CUSTOMER = X.exampleOf('customer-register')
const ASK = 'p:sff-ask', ASKED = '가공 의뢰(가상)', ITEM = 'p:sff-item', ITEMS = '품목 접수(가상)'
const START = ['어떤 품목인지 알 수 있다', '원하는 납기가 있다'], LOOK = ['가공할 수 있는지 적혀 있다', '걸리는 날짜가 적혀 있다']
const boardOf = (key) => `/boards/map/${encodeURIComponent(key)}`

let S, W, FC, GH, SK, LLM, SEO, GARAM, DEF
// the model's stand-in: what it says of the criteria is each test's to set (null: no answer); a table proposal comes after `slow` ms, only while `offer`
let judge = null, slow = 0, offer = false
// what it says in the talk box, and the table it proposes: one column a field
const talks = (a) => (a.tables && a.processes && a.text?.includes('회사 테이블로 관리해 줘') ? { kind: 'table', process: a.processes.find((p) => a.text.startsWith(p.name))?.id, why: '들어온 품목을 여러 일에서 함께 봐요.', say: '테이블을 만들게요.' }
  : a.process && a.steps && offer ? (() => { const f = a.steps.flatMap((s) => s.fields.map((x) => ({ ...x, step: s.step }))).filter((x) => x.source !== '$case'); return { tables: [{ key: 't', name: 'items', label: '품목 접수', see: 'team', rows: 'case', title: 'c0', columns: f.map((x, i) => ({ key: `c${i}`, label: x.name, kind: 'text', sensitive: false })) }], links: f.map((x, i) => ({ step: x.step, source: x.source, table: 't', column: `c${i}` })) } })() : null)
const says = (unmet = {}) => (a) => ({ results: a.checkpoints.map((x) => ({ i: x.i, ok: !unmet[x.c], note: unmet[x.c] || '적혀 있어요' })) })
const startLlm = () => new Promise((ok) => {
  const srv = http.createServer((req, res) => { let b = ''; req.on('data', (d) => (b += d)); req.on('end', () => {
    let a = {}; try { a = JSON.parse(JSON.parse(b).messages.at(-1).content) } catch { /* not a question of ours */ }
    const out = a.checkpoints ? judge?.(a) : talks(a)
    setTimeout(() => { if (!out) { res.writeHead(400); return res.end('{}') }
      res.writeHead(200, { 'content-type': 'application/json' }); res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(out) }, finish_reason: 'stop' }] })) }, a.checkpoints ? 1500 : a.text ? 0 : slow) }) })
  srv.listen(0, '127.0.0.1', () => ok({ url: `http://127.0.0.1:${srv.address().port}/v1`, close: () => new Promise((d) => { srv.closeAllConnections?.(); srv.close(d) }) }))
})
test.beforeAll(async () => {
  test.setTimeout(600_000); fs.mkdirSync(SHOTS, { recursive: true })
  const pg = (await import('node:module')).createRequire(path.join(REPO, 'server/package.json'))('pg'), { config } = await import(path.join(REPO, 'server/config.js'))
  const db = new pg.Pool({ ...config.db, max: 3 }), ask = async (t, p) => (await db.query(t, p)).rows
  FC = Object.assign(await startFakeCompletion({ q: ask }), { db }); LLM = await startLlm(); GH = await X.startPackageRepo(); SK = await X.startSkillServer({ q: ask, tenant: () => TENANT })
  S = await startStack({ tenant: TENANT, apiFrom: 9611, webFrom: 6011, graph: true, graphPort: 9326, env: {
    PRO_ONTO_ENGINE: 'map', PRO_SOR_TICK_MS: '700', PRO_LLM_BASE_URL: LLM.url, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_COMPLETION_URL: FC.url, PRO_DEEPAGENTS_URL: SK.url, PRO_FOLDERS_GITHUB_STANDIN: GH.url, PRO_PACKAGES_REPO: '', PRO_PACKAGES_REF: '',
    PRO_FOLDERS_ROOT: path.join(DIR, 'folders'), PRO_WORKSPACE_DIR: path.join(DIR, 'workspace'), PGPT_ROOT: X.enginesHome(path.join(DIR, 'pgpt')), PRO_CONTEXT_ROUTER_URL: '', PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_MINER_URL: NOWHERE, PRO_TEAM_ASSIST: '0', PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_CLI_AGENT_URL: NOWHERE,
  } })
  W = await FX.world({ admin: '백도현' })
  SEO = await S.person('pro-rt-sff-seo@example.test', '한서윤'); GARAM = await S.person('pro-rt-sff-garam@example.test', '윤가람')
  for (const p of [SEO, GARAM]) { await S.join(p); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}); W.made.users.push(p.id) }
  await S.q('update users set is_admin=(id=$1) where id = any($2::uuid[])', [SEO.id, [SEO.id, GARAM.id]])
  for (const role of ['영업', '생산']) await S.q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3)`, [TENANT, role, GARAM.id])
  const task = (key, role, more = '') => ({ key, role, n: 9, definition_md: `---\nrole: ${role}\n${more}---\n${key}(가상)` }), crit = (l) => `checkpoints:\n${l.map((c) => `  - ${c}`).join('\n')}\n`
  await S.graph.seed({
    tasks: [task('의뢰 받기', '영업'), task('가공 검토', '생산'), task('품목 접수', '영업', `outputs:\n  - name: 품목\n  - name: 수량\n    type: number\n  - name: 납기\n${crit(START)}`), task('납기 검토', '생산', crit(LOOK)), task('회신', '영업')],
    processes: [{ key: ASK, name: ASKED, tasks: ['의뢰 받기', '가공 검토'], entries: ['의뢰 받기'], status: 'suggested', cases: 9 }, { key: ITEM, name: ITEMS, tasks: ['품목 접수', '납기 검토', '회신'], entries: ['품목 접수'], status: 'suggested', cases: 9 }],
    next: [{ from: '의뢰 받기', to: '가공 검토', p: 1, n: 9 }, { from: '가공 검토', to: '__end__', p: 1, n: 9 }, { from: '품목 접수', to: '납기 검토', p: 1, n: 9 }, { from: '납기 검토', to: '회신', p: 1, n: 9 }, { from: '회신', to: '__end__', p: 1, n: 9 }], roles: [],
  })
  DEF = await W.define('visit', { name: '방문 신청(가상)', owner: SEO.id, steps: [['ask', '신청', '영업'], ['look', '확인', '영업']], forms: { ask: [{ key: 'who', text: '방문하는 곳', type: 'text' }, { key: 'day', text: '방문하는 날', type: 'date' }], look: [{ key: 'memo', text: '확인한 내용', type: 'textarea' }] } })
})
test.afterAll(async () => {
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true }); fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    const ids = [SEO, GARAM].filter(Boolean).map((p) => p.id)
    for (const t of ['pro_case_steps', 'pro_case_runs', 'pro_case_lanes', 'pro_onto_answers', 'pro_policy_decisions', 'handover_events', 'pro_role_assignments', 'pro_step_ui', 'pro_packages', 'tenant_skills', 'pro_skill_visibility']) await S.q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
    for (const id of ids) { await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [id]).catch(() => {}); await S.q('delete from pro_threads where user_id=$1', [id]).catch(() => {}) }
    await S.q('delete from bpm_proc_inst where tenant_id=$1', [TENANT]).catch(() => {})
    await W?.clean(); await S.q('delete from auth.users where id::text = any($1)', [ids]).catch(() => {}); await S.stop()
  }
  await GH?.close().catch(() => {}); await SK?.close(); await LLM?.close(); if (FC) { await FC.close(); await FC.db.end().catch(() => {}) }
  fs.rmSync(DIR, { recursive: true, force: true })
})

async function open(browser, who, opts, url, { theme = 'light', lang = 'ko' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, colorScheme: theme })
  await ctx.addInitScript(([s, th, lg]) => { if (window.top !== window) return; localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', th); localStorage.setItem('pgl-lang', lg); localStorage.setItem('pgl-install', JSON.stringify({ never: true })) }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(url); return p
}
const shot = async (p, n) => { await p.waitForTimeout(700); await p.screenshot({ path: path.join(SHOTS, `${n}.png`) }) }
const noSide = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
const done = async (p) => { expect(p.errors).toEqual([]); await noSide(p); await p.context().close() }
const T = (p, n) => p.locator(`[data-test="todo-checkpoints-${n}"]`)
const field = (box, name) => box.locator('.f, .field, label').filter({ hasText: name }).locator('input, textarea').first()
const instOf = (p) => decodeURIComponent(new URL(p.url()).pathname.split('/')[2])
const steps = async (inst) => (await S.q('select activity_name as n, status::text as s from todolist where proc_inst_id=$1 order by start_date, status', [inst])).map((x) => `${x.n} ${x.s}`).sort()
// an administrator turns the process's data on
async function keep(p, name) { await keepData(S, SEO.token, name); await p.goto('/data') }
const newCase = async (p, url) => { await p.goto(url); await p.getByTestId('board-request-open').click(); await expect(p.getByTestId('board-request')).toBeVisible(); return p.getByTestId('board-request') }
const go = (sheet, name = '시작하기') => sheet.getByRole('button', { name, exact: true }).click()
// the case it opened: the step after the first, hers to do
async function opened(p, step) { await expect(p.getByTestId('work-panel')).toHaveAttribute('data-state', 'mine', { timeout: 60_000 }); await expect(p.getByTestId('work-step')).toContainText(step); return instOf(p) }
// the process's table on the 「데이터」 screen: its rows
async function table(p, label) {
  await p.goto('/data'); await p.getByTestId('data-node').filter({ hasText: label }).first().click()
  if (await p.getByTestId('data-picked-rows').isVisible().catch(() => false)) await p.getByTestId('data-picked-rows').click()
  return p.getByTestId('data-row')
}

test('F-SFF-01 회사 지도의 프로세스 — 새 건의 글이 첫 단계의 결과가 되고, 다음 단계가 열리고, 테이블에 한 줄', async ({ browser }) => {
  const a = await open(browser, SEO, WIDE, '/data'); await keep(a, ASKED)
  const p = await open(browser, GARAM, WIDE, '/boards')
  const sheet = await newCase(p, boardOf(ASK))
  await expect(p.getByTestId('board-request-next')).toBeVisible(); await expect(sheet.getByRole('button', { name: '시작하기' })).toBeDisabled()
  await sheet.locator('textarea').fill('브래킷 200개, 알루미늄으로 다음 달 10일까지'); await shot(p, 'a1-new-1280')
  await go(sheet)
  const inst = await opened(p, '가공 검토')
  expect(await steps(inst)).toEqual(['가공 검토 IN_PROGRESS', '의뢰 받기 DONE'])
  await shot(p, 'a2-next-step-1280')
  const rows = await table(a, ASKED.replace('(가상)', ''))
  await expect(rows).toHaveCount(1); await expect(rows.first()).toContainText('브래킷 200개'); await shot(a, 'a3-row-1280') // (by itself, the page not read again)
  // the next step's result goes into the same row
  await p.getByTestId('work-output').locator('textarea').first().fill('3축 가공으로 할 수 있어요'); await p.getByTestId('work-output').getByRole('button', { name: '승인', exact: true }).click()
  await expect.poll(async () => (await steps(inst)).filter((x) => x.endsWith('DONE')).length).toBe(2)
  await expect(async () => { await a.reload(); await expect(a.getByTestId('data-row').first()).toContainText('3축 가공', { timeout: 3000 }) }).toPass({ timeout: 30_000 })
  await expect(a.getByTestId('data-row')).toHaveCount(1); await shot(a, 'a4-row-filled-1280')
  await done(p); await done(a)
})

test('F-SFF-02 패키지로 설치한 프로세스 — 같은 길', async ({ browser }) => {
  const a = await open(browser, SEO, WIDE, `/packages/${CUSTOMER.id}`)
  await expect(a.getByTestId('package-install')).toBeEnabled({ timeout: 60_000 })
  for (const el of await a.getByTestId('package-role').all()) await el.selectOption(GARAM.id)
  await a.getByTestId('package-install').click(); await expect(a.getByTestId('package-done')).toBeVisible({ timeout: 60_000 })
  const p = await open(browser, GARAM, WIDE, '/boards')
  const sheet = await newCase(p, `/boards/${CUSTOMER.pid}`), form = p.getByTestId('board-request-form').first(); await expect(form).toBeVisible()
  for (const el of await form.locator('input:visible, textarea:visible, select:visible').all()) {
    const [tag, type, val] = await el.evaluate((x) => [x.tagName, x.type, x.value]); if (val || type === 'file' || type === 'radio' || type === 'checkbox') continue
    if (tag === 'SELECT') await el.selectOption({ index: 1 }); else await el.fill(type === 'email' ? 'buy@example.test' : type === 'tel' ? '02-000-1000' : type === 'number' ? '10' : type === 'date' ? '2027-03-02' : type === 'url' ? 'https://example.test/' : '가나정밀')
  }
  await shot(p, 'b1-new-package-1280'); await go(sheet)
  await opened(p, CUSTOMER.steps[1].name); await shot(p, 'b2-next-step-1280')
  const rows = await table(a, '고객'); await expect(rows).toHaveCount(1); await expect(rows.first()).toContainText('가나정밀'); await shot(a, 'b3-row-1280')
  await done(p); await done(a)
})

test('F-SFF-03 등록된 정의 — 같은 길', async ({ browser }) => {
  const a = await open(browser, SEO, WIDE, '/data'); await keep(a, '방문 신청')
  const p = await open(browser, GARAM, WIDE, '/boards')
  const sheet = await newCase(p, `/boards/${DEF}`)
  await sheet.locator('[data-field="who"] input').fill('다라전자'); await sheet.locator('[data-field="day"] input').fill('2027-01-12'); await shot(p, 'c1-new-definition-1280')
  await go(sheet); const inst = await opened(p, '확인'); expect(await steps(inst)).toEqual(['신청 DONE', '확인 IN_PROGRESS'])
  const rows = await table(a, '방문 신청'); await expect(rows).toHaveCount(1); await expect(rows.first()).toContainText('다라전자'); await shot(a, 'c2-row-1280')
  await done(p); await done(a)
})

test('F-SFF-04 완료 기준 — 모자란 까닭을 보고 고치거나 그대로, AI 가 답하지 못하면 직접 체크', async ({ browser }) => {
  const p = await open(browser, GARAM, WIDE, '/boards')
  let sheet = await newCase(p, boardOf(ITEM))
  const item = () => sheet.getByTestId('board-request-form').locator('textarea, input')
  await expect(sheet.locator('[data-test="todo-checkpoint-item"]')).toHaveCount(2)
  judge = says({ [START[1]]: '납기 칸이 비어 있어요' })
  await item().nth(0).fill('알루미늄 브래킷'); await item().nth(1).fill('200')
  await go(sheet); await expect(T(p, 'checking')).toBeVisible(); await shot(p, 'd1-checking-1280')
  await expect(T(p, 'short')).toContainText(START[1]); await expect(T(p, 'short')).toContainText('납기 칸이 비어 있어요'); await expect(sheet.getByRole('checkbox', { name: START[0] })).toBeChecked()
  expect(await S.q('select 1 from todolist where tenant_id=$1 and activity_name=$2', [TENANT, '품목 접수'])).toHaveLength(0) // nothing started
  await shot(p, 'd2-short-1280')
  // corrected: looked at again, and on
  judge = says(); await item().nth(2).fill('다음 달 10일'); await go(sheet)
  await opened(p, '납기 검토')
  // the same at a step of the case: as it is, with the reason seen
  judge = says({ [LOOK[1]]: '며칠 걸리는지 적혀 있지 않아요' })
  const out = p.getByTestId('work-output'), ok = () => out.getByRole('button', { name: '승인', exact: true }).click()
  await out.locator('textarea').first().fill('3축 가공으로 할 수 있어요'); await ok()
  await expect(T(p, 'short')).toContainText('며칠 걸리는지'); await T(p, 'short').scrollIntoViewIfNeeded(); await shot(p, 'd3-step-short-1280')
  const inst = instOf(p); await T(p, 'as-is').click(); await expect(p.getByTestId('work-step')).toContainText('회신')
  const [kept] = await S.q(`select output::text as o from todolist where proc_inst_id=$1 and activity_name='납기 검토'`, [inst]); expect(kept.o).toContain('며칠 걸리는지')
  // no answer from the model: the person's own ticks
  judge = null; sheet = await newCase(p, boardOf(ITEM)); await item().nth(0).fill('축'); await item().nth(1).fill('10'); await item().nth(2).fill('이번 달'); await go(sheet)
  await expect(T(p, 'failed')).toBeVisible(); await expect(T(p, 'block')).toBeVisible(); await expect(T(p, 'as-is')).toHaveCount(0); await shot(p, 'd4-no-answer-1280')
  for (const c of START) await sheet.getByRole('checkbox', { name: c }).check()
  await go(sheet); await opened(p, '납기 검토'); await done(p)
})

test('F-SFF-05 자료 켜기 — 제안을 기다리는 동안 · 만들지 못한 까닭과 다시 하기 · 이미 쌓는 프로세스', async ({ browser }) => {
  const a = await open(browser, SEO, WIDE, '/data'), say = async (t) => { await a.getByTestId('data-talk-input').fill(t); await a.getByTestId('data-talk-send').click() }, tables = async () => (await S.q("select count(*)::int as n from pro_sor_processes where tenant_id=$1 and binding_version > 0", [TENANT]))[0].n, was = await tables()
  // no usable proposal: said why, nothing is made, and it can be asked again
  slow = 3500; offer = false; await say(`${ITEMS}를 회사 테이블로 관리해 줘`)
  await expect(a.getByTestId('data-talk-wait')).toContainText('초'); await shot(a, 'e2-wait-1280')
  await expect(a.getByTestId('data-talk')).toContainText('아무것도 만들지 않았어요'); expect(await tables()).toBe(was); await shot(a, 'e3-no-proposal-1280')
  slow = 0; offer = true; await a.getByTestId('data-talk-retry').click(); await expect(a.getByTestId('data-bind')).toBeVisible(); expect(await tables()).toBe(was)
  // the cases of the test before are brought in too
  await a.getByTestId('data-bind-go').click(); await expect(a.getByTestId('data-talk-over')).toContainText('만들었어요')
  const rows = await table(a, '품목 접수'); await expect(async () => { await a.reload(); await expect(a.getByTestId('data-row')).toHaveCount(2, { timeout: 3000 }) }).toPass({ timeout: 30_000 }); await expect(rows.filter({ hasText: '알루미늄 브래킷' })).toHaveCount(1); await shot(a, 'e4-brought-in-1280')
  // kept already: where its columns come from, not a second proposal
  await a.goto('/data'); await say(`${ITEMS}를 회사 테이블로 관리해 줘`); await expect(a.getByTestId('data-source')).toBeVisible(); await expect(a.getByTestId('data-source-column').first()).toContainText('단계의'); await expect(a.getByTestId('data-bind')).toHaveCount(0); await shot(a, 'e5-kept-1280'); await done(a)
})

test('F-SFF-07 채팅의 프로세스 카드 — 시작 단추는 하나, 적은 것으로 첫 단계를 끝낸다', async ({ browser }) => {
  const PLAIN = await W.define('spot', { name: '현장 점검(가상)', owner: SEO.id, steps: [['see', '점검', '영업'], ['tell', '알림', '영업']], forms: { see: [], tell: [{ key: 'memo', text: '알린 내용', type: 'textarea' }] } })
  await S.q('delete from form_def where proc_def_id=$1 and activity_id=$2', [PLAIN, 'see'])
  const put = async (defId, name) => {
    const [t] = await S.q(`select id from pro_threads where user_id=$1 and kind='chat' order by created_at limit 1`, [GARAM.id]), id = t?.id || (await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','채팅') returning id`, [GARAM.id]))[0].id
    await S.q('delete from pro_messages where thread_id=$1', [id]); await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','process',$2)`, [id, { defId, name, mode: 'start' }])
  }
  await put(DEF, '방문 신청(가상)')
  const p = await open(browser, GARAM, WIDE, '/chat'), card = p.locator('.proc').last(), starts = card.getByRole('button', { name: '시작', exact: true })
  await expect(card.locator('[data-field="who"] input')).toBeVisible({ timeout: 60_000 }); await expect(starts).toHaveCount(1)
  await card.locator('[data-field="who"] input').fill('마바물산'); await card.locator('[data-field="day"] input').fill('2027-02-01'); await shot(p, 'g1-chat-card-1280'); await starts.click()
  await expect(p).toHaveURL(/\/routines\//, { timeout: 60_000 }); expect(await steps(decodeURIComponent(new URL(p.url()).pathname.split('/')[2]))).toEqual(['신청 DONE', '확인 IN_PROGRESS'])
  // a first step without a form: one text to write in, still one button
  await put(PLAIN, '현장 점검(가상)'); await p.goto('/chat'); await expect(p.locator('.proc').last().locator('textarea')).toBeVisible({ timeout: 60_000 }); await expect(p.locator('.proc').last().getByRole('button', { name: '시작', exact: true })).toHaveCount(1); await done(p)
})

test('F-SFF-06 접이식 · 휴대폰 · 어둡게 · 영어', async ({ browser }) => {
  const walk = async (opts, name, { theme = 'light', lang = 'ko' } = {}) => {
    const en = lang === 'en', p = await open(browser, GARAM, opts, '/boards', { theme, lang }), sheet = await newCase(p, boardOf(ITEM)), f = sheet.getByTestId('board-request-form').locator('textarea, input')
    judge = says({ [START[1]]: en ? 'No date is given' : '납기 칸이 비어 있어요' }); await f.nth(0).fill('플랜지'); await f.nth(1).fill('30'); await noSide(p); await shot(p, `f-${name}-1-new`)
    await go(sheet, en ? 'Start' : '시작하기'); await expect(T(p, 'short')).toBeVisible(); await T(p, 'as-is').scrollIntoViewIfNeeded(); await noSide(p); await shot(p, `f-${name}-2-short`)
    if (en) expect(await sheet.evaluate((el) => [...el.querySelectorAll('*')].filter((x) => !x.children.length && !x.closest('[data-no-i18n]') && /[가-힣]/.test(x.textContent)).map((x) => x.textContent.trim()).filter((t) => !['품목', '수량', '납기', '어떤 품목인지 알 수 있다', '원하는 납기가 있다'].includes(t)))).toEqual([])
    await T(p, 'as-is').click(); await opened(p, '납기 검토'); await noSide(p); await shot(p, `f-${name}-3-next`); await done(p)
  }
  await walk(FOLD, '720-light'); await walk(FOLD, '720-dark', { theme: 'dark' }); await walk(PHONE, '390-light'); await walk(PHONE, '390-dark', { theme: 'dark' }); await walk(WIDE, '1280-dark', { theme: 'dark' }); await walk(WIDE, '1280-en', { lang: 'en' })
  for (const [opts, n, theme] of [[FOLD, '720-light', 'light'], [PHONE, '390-dark', 'dark']]) { const a = await open(browser, SEO, opts, '/data', { theme }); const rows = await table(a, '품목 접수'); await expect(rows.first()).toBeVisible(); await noSide(a); await shot(a, `f-${n}-4-rows`); await done(a) }
})
