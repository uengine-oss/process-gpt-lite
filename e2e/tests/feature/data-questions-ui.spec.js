// 데이터 화면에서 묻기 · 답 · 저장한 통계 치우기 (change openspec/changes/data-grows-from-questions, 묶음 1 — DG-01 · DG-02 · DG-03 · DG-08 · DG-18 의 화면)
//   F-DGU-01 (PC) 묻고 답을 읽는다: 찾는 중 → 첫 줄 · 수 · 어디서 · 무엇을 · 사람이 뺀 것 → 통계에 저장, 이어 묻기
//   F-DGU-02 (PC) 자리가 없을 때: 기다림 · 그만두기 · 다시 물으면 앞의 것을 그만둔다 · 붐빔 → 다시 세기(모델 없이) · 떠나면 그만둔다
//   F-DGU-03 (PC) 목록 · 되묻는 말 · 물어볼 만한 것 · 내가 물은 것(다시 물어보기 · 하나 · 모두 지우기)
//   F-DGU-04 (PC) 저장한 통계: 카드마다 기다림과 다시 세기 · 치우기와 되살리기 · 프로세스의 통계만 · 설정이 저절로 뜨지 않음
//   F-DGU-05 (PC) 말로 하기의 수도 같은 답 카드
//   F-DGU-06 (휴대폰 390 · 접이식 720 · 어둡게 · 영어) 넘치지 않고, 누를 곳이 40px 이상이고, 영어에 한국어가 남지 않는다
// 묻는 길의 서버는 server/test 가 본다. 여기서는 D14 의 약속대로 답하는 대역(한 줄에 JSON 하나씩 흘린다)에 page.route 로 잇는다. 회사 · 사람 · 수는 지어낸 것.
//   cd e2e && ~/.claude/tools/lite/reclock.sh run dgfq-ui -- npx playwright test --project=feature tests/feature/data-questions-ui.spec.js --workers=1
import { test, expect as baseExpect } from '@playwright/test'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

const TENANT = 'sor-test-dgu', NOWHERE = 'http://127.0.0.1:9'
process.env.PRO_TENANT_ID = TENANT; process.env.PRO_BACKGROUND = '0'
const FX = await import(path.join(REPO, 'server/test/fixtures/sor.mjs'))
test.describe.configure({ mode: 'serial', timeout: 240_000 })
const expect = baseExpect.configure({ timeout: 20_000 })
test.use({ actionTimeout: 20_000, navigationTimeout: 90_000 })
const SHOTS = process.env.DGU_SHOTS || path.join(REPO, 'e2e/reports/data-questions')
const WIDE = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const FOLD = { viewport: { width: 720, height: 812 }, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, locale: 'ko-KR' }

// ---------- the stand-in for the way of asking ----------
const one = (title, value, more = {}) => ({ title, explain: `${title} · 버린 건은 빼고 셌어요`, plan: { table: '@cases', name: title }, connection: null, chart: 'number', measures: [{ op: 'count', label: title, unit: '건', kind: 'number', counted: value, of: value, total: String(value) }], groups: [], rows: [{ keys: [], labels: [], values: [String(value)], counted: [value], n: value }], n: value, notes: [], limited: false, first: null, whole: true, source: 'state', from: '지금 확인한 건의 정보로 셌어요', how: null, cases: null, out: null, list: null, ...more })
const bars = (title, pairs, more = {}) => one(title, 0, { chart: 'bar', plan: { table: '@steps', name: title }, groups: [{ label: '단계', table: '단계', column: 'step', ref: null, by: null, currency: false }], measures: [{ op: 'count', label: title, unit: '건', kind: 'number', counted: 9, of: 9, total: String(pairs.reduce((a, x) => a + x[1], 0)) }], rows: pairs.map(([k, v]) => ({ keys: [k], labels: [k], values: [String(v)], counted: [v], n: v })), ...more })
const SUM = one('요청 금액의 합', 0, { plan: { table: '@steps', name: '요청 금액의 합' }, measures: [{ op: 'sum', label: '요청 금액의 합', unit: '원', kind: 'money', counted: 8, of: 10, total: '8400000' }], rows: [{ keys: [], labels: [], values: ['8400000'], counted: [8], n: 8 }], first: '10건 가운데 8건만으로 셌어요', whole: false, source: 'step', from: '단계에 적힌 값으로 셌어요', how: '단가에 수량을 곱했어요', notes: ['내가 함께한 건만 셌어요. 다른 사람이 물으면 숫자가 다를 수 있어요.'], out: { n: 2, cases: [{ id: 'a', name: '모니터 요청(가상)', url: '/boards?case=a' }, { id: 'b', name: '의자 요청(가상)', url: '/boards?case=b' }] } })
const STEPS = bars('단계별 건 수', [['접수', 5], ['검토', 3], ['승인', 1]], { cases: 7 })
const LIST = one('아직 승인되지 않은 요청', 0, { measures: [], rows: [], list: { columns: [{ label: '건', kind: 'text' }, { label: '지금 단계', kind: 'text' }, { label: '요청 금액', kind: 'money', unit: '원' }], rows: [{ url: '/boards?case=c1', cells: ['회의실 화면 교체 요청(가상)', '검토', '1250000'] }, { url: '/boards?case=c2', cells: ['복합기 임대 연장(가상)', '접수', null] }], total: 64 } })
const M = { calls: [], open: 0, most: 0, gone: 0, hold: null, stats: [], away: [], mine: [], fail: null }
const ASKS = { '요청 금액을 모두 더하면 얼마야?': SUM, '단계별로 몇 건이야?': STEPS, '아직 승인되지 않은 것을 보여 줘': LIST }
const T0 = Date.now(), ago = (d) => new Date(T0 - d * 86400000).toISOString()
function fresh(procs) {
  const [a, b] = procs, st = (id, name, r, p) => ({ id, name, mine: true, plan: { ...r.plan, name }, connection: null, table: '@cases', explain: r.explain, processes: [p], r })
  Object.assign(M, { calls: [], most: 0, gone: 0, hold: null, fail: null, away: [{ ...st('s9', '거래처별 요청 수', STEPS, a), put_away_at: ago(10), by_me: true }],
    stats: [st('s1', '이번 달 끝난 건', one('이번 달 끝난 건', 6), a), st('s2', '단계별 건 수', STEPS, a), st('s3', '요청 금액의 합', SUM, a), { ...st('s4', '진행 중인 건', one('진행 중인 건', 4), b), mine: false }, st('s5', '승인까지 걸린 날', one('승인까지 걸린 날', 3), b), st('s6', '지난주에 시작한 건', one('지난주에 시작한 건', 5), b)],
    mine: [{ id: 'q1', said: '단계별로 몇 건이야?', at: ago(0.1), plan: STEPS.plan, connection: null, source: 'state', whole: true }, { id: 'q2', said: '요청 금액을 모두 더하면 얼마야?', at: ago(2), plan: SUM.plan, connection: null, source: 'step', whole: false }] })
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const fake = http.createServer((req, res) => {
  let b = ''; req.on('data', (d) => (b += d)); req.on('end', async () => {
    const u = new URL(req.url, 'http://x'), p = u.pathname.replace('/api/data/', ''), body = b ? JSON.parse(b) : null, call = { how: req.method, p, q: u.search, body, accept: req.headers.accept, gone: false }
    M.calls.push(call)
    const json = (x) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)) }, [k, id, end] = p.split('/')
    if (k === 'hints') return json({ asks: (u.searchParams.get('process') ? ['단계별로 몇 건이야?', '아직 승인되지 않은 것을 보여 줘'] : ['단계별로 몇 건이야?', '요청 금액을 모두 더하면 얼마야?', '아직 승인되지 않은 것을 보여 줘', '이번 달에 끝난 건은 몇 건이야?', '다섯째 말']).map((text) => ({ text, process: null })) })
    if (k === 'questions') { if (req.method === 'DELETE') M.mine = id ? M.mine.filter((x) => x.id !== id) : []; return json(req.method === 'GET' ? { list: M.mine } : { ok: true }) }
    if (k === 'talk') return json({ kind: 'query', say: '단계별로 셌어요.', result: STEPS })
    if (k === 'stats' && id !== 'run') {
      if (req.method === 'POST' && end === 'back') { const s = M.away.find((x) => x.id === id); M.away = M.away.filter((x) => x !== s); M.stats = [...M.stats, s].sort((x, y) => x.id.localeCompare(y.id)); return json({ ok: true }) }
      if (req.method === 'DELETE') { const s = M.stats.find((x) => x.id === id); M.stats = M.stats.filter((x) => x !== s); M.away = [{ ...s, put_away_at: new Date().toISOString(), by_me: true }, ...M.away]; return json({ ok: true }) }
      if (req.method === 'POST') { M.stats = [...M.stats, { id: `s${M.stats.length + 10}`, name: body.name, mine: true, plan: body.plan, connection: body.connection, processes: [], r: STEPS }]; return json({ id: 'new' }) }
      const bare = (list) => list.map(({ r: _, ...s }) => s); return json({ list: bare(M.stats), away: bare(M.away) })
    }
    // ask · stats/run: one JSON a line
    res.writeHead(200, { 'Content-Type': 'application/x-ndjson', 'X-Accel-Buffering': 'no' }); const say = (x) => res.write(`${JSON.stringify(x)}\n`)
    M.open++; M.most = Math.max(M.most, M.open); let over = false
    res.on('close', () => { if (!over) { M.open--; M.gone++; call.gone = true; over = true } })
    const finish = (x) => { if (over) return; over = true; M.open--; res.end(`${JSON.stringify(x)}\n`) }, asked = k === 'ask', plan = body.plan || ASKS[body.text]?.plan || null
    if (asked) { say({ phase: 'plan' }); await sleep(250) }
    const how = M.hold?.(call)
    if (how) { say({ phase: 'wait' }); const r = await how; if (r === 'busy') return finish({ answer: { kind: 'busy', said: body.text || null, id: 'q7', plan, connection: null } }) }
    if (M.fail?.(call)) return finish({ error: '지금은 회사 자료에 연결되지 않아 답하지 못해요. 잠시 뒤에 다시 물어봐 주세요.', code: 'reach' })
    say({ phase: 'count' }); await sleep(150)
    const r = asked ? ASKS[body.text] : [SUM, STEPS, LIST, ...M.stats.map((s) => ({ ...s.r, title: s.r.title, was: s.plan.name }))].find((x) => (x.was || x.title) === plan?.name)
    finish({ answer: r ? { kind: 'answer', said: body.text || null, id: 'q7', result: r } : { kind: 'say', said: body.text, id: 'q8', say: '어느 기간의 요청을 셀까요? 이번 달이나 지난달처럼 적어 주세요.' } })
  })
})
const asked = (p) => M.calls.filter((c) => c.p === p)

let S, W, SEO, HA, PROCS
test.beforeAll(async () => {
  test.setTimeout(400_000); fs.mkdirSync(SHOTS, { recursive: true })
  await new Promise((r) => fake.listen(0, '127.0.0.1', r))
  S = await startStack({ tenant: TENANT, apiFrom: 9681, webFrom: 6081, env: { PRO_SOR_TICK_MS: '500', PRO_LLM_BASE_URL: `${NOWHERE}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off', PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_MINER_URL: NOWHERE, PRO_TEAM_ASSIST: '0', PRO_MCP_HUB_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_CLI_AGENT_URL: NOWHERE } })
  W = await FX.world({ admin: '백도현' })
  SEO = await S.person('sor-dgu-seo@example.test', '정하윤'); HA = await S.person('sor-dgu-ha@example.test', '문하준')
  for (const p of [SEO, HA]) { await S.join(p); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}); W.made.users.push(p.id) }
  await S.q('update users set is_admin=(id=$1) where id = any($2::uuid[])', [SEO.id, [SEO.id, HA.id]])
  const { installPack } = await import(path.join(REPO, 'server/lib/sor/index.js'))
  for (const f of ['customer', 'incident']) { W[f] = await W.define(f, { owner: SEO.id }); await installPack(W[f], FX.PACKS[f]); const x = await S.api(SEO.token, '/data/processes/propose', { method: 'POST', body: { kind: 'def', key: W[f] } }); await S.api(SEO.token, '/data/processes', { method: 'POST', body: x }) }
  PROCS = (await S.api(SEO.token, '/data')).processes
})
test.beforeEach(() => fresh(PROCS.map((p) => p.id)))
test.afterAll(async () => {
  fake.closeAllConnections(); fake.close(); if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true }); fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  await W?.clean(); await S.q('delete from auth.users where id::text = any($1)', [[SEO, HA].filter(Boolean).map((p) => p.id)]).catch(() => {}); await S.stop()
})
async function open(browser, opts, url, { who = SEO, theme = 'light', lang = 'ko' } = {}) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, colorScheme: theme })
  await ctx.addInitScript(([s, th, lg]) => { if (window.top !== window) return; localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', th); localStorage.setItem('pgl-lang', lg); localStorage.setItem('pgl-install', JSON.stringify({ never: true })) }, [JSON.stringify(who.session), theme, lang])
  await ctx.route(/\/api\/data\/(ask|hints|questions|stats|talk)(\/|\?|$)/, (r) => { const u = new URL(r.request().url()); return r.continue({ url: `http://127.0.0.1:${fake.address().port}${u.pathname}${u.search}` }) })
  const p = await ctx.newPage(); p.errors = []; p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(url); return p
}
const shot = async (p, n) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(SHOTS, `${n}.png`) }) }
const fits = (p) => p.evaluate(() => { const g = document.querySelector('.dataview .page'); return document.scrollingElement.scrollWidth <= window.innerWidth + 1 && g.scrollWidth <= g.clientWidth + 1 })
const done = async (p) => { expect(p.errors).toEqual([]); expect(await fits(p)).toBe(true); await p.context().close() }
const ask = async (p, t) => { await p.getByTestId('data-question').fill(t); await p.getByTestId('data-question').press('Enter') }
const answer = (p) => p.getByTestId('data-questions').getByTestId('data-answer')
const card = (p, name) => p.locator(`[data-testid="data-saved"][data-name="${name}"]`)

test('F-DGU-01 묻고 답을 읽고 저장한다', async ({ browser }) => {
  const p = await open(browser, WIDE, '/data')
  for (const t of ['map', 'stats', 'issues', 'changes']) { await p.getByTestId(`data-tab-${t}`).click(); await expect(p.getByRole('textbox', { name: '회사 일과 자료에 대해 물어보세요' })).toBeVisible() }
  await expect(p.getByTestId('data-hint')).toHaveCount(4); await expect(p.getByTestId('data-question-go')).toBeDisabled()
  await p.getByTestId('data-tab-map').click(); await shot(p, '01-map-1280')
  await ask(p, '요청 금액을 모두 더하면 얼마야?')
  await expect(p.getByTestId('data-answer-phase')).toHaveText('찾는 중…'); await expect(answer(p)).not.toContainText(/\d/)
  await expect(answer(p).getByTestId('data-stat-number')).toHaveText('8,400,000 원'); await expect(p.getByTestId('data-said')).toHaveText('요청 금액을 모두 더하면 얼마야?')
  // the first line comes before the number
  expect((await answer(p).innerText()).trim().startsWith('10건 가운데 8건만으로 셌어요')).toBe(true)
  for (const t of ['단계에 적힌 값으로 셌어요', '버린 건은 빼고 셌어요', '단가에 수량을 곱했어요', '내가 함께한 건만 셌어요. 다른 사람이 물으면 숫자가 다를 수 있어요.']) await expect(answer(p)).toContainText(t)
  await expect(p.getByTestId('data-stat-out-case')).toHaveCount(0); await answer(p).getByRole('button', { name: '사람이 뺀 것 2건' }).click(); await expect(p.getByTestId('data-stat-out-case')).toHaveCount(2); await expect(p.getByTestId('data-stat-out-case').first()).toHaveAttribute('href', '/boards?case=a'); await shot(p, '02-answer-1280')
  // the next one leans on it: what was said and its plan go along
  await ask(p, '단계별로 몇 건이야?'); await expect(answer(p).getByTestId('data-stat-row')).toHaveCount(3); await expect(answer(p)).toContainText('여러 단계에 있는 건을 한 번씩만 세면 모두 7건이에요.'); await expect(answer(p)).not.toContainText('8,400,000')
  expect(asked('ask')[1].body).toMatchObject({ text: '단계별로 몇 건이야?', about: SUM.plan }); expect(asked('ask')[1].body.history).toHaveLength(2)
  await p.getByTestId('data-stat-name').fill('단계별 요청 수'); await p.getByTestId('data-stat-keep').click(); await expect(p.getByTestId('data-stat-kept')).toBeVisible()
  expect(asked('stats').find((c) => c.how === 'POST').body).toEqual({ name: '단계별 요청 수', plan: STEPS.plan, connection: null })
  await p.getByTestId('data-tab-stats').click(); await expect(card(p, '단계별 요청 수')).toBeVisible(); await expect(p.getByTestId('data-said')).toBeVisible()
  await done(p)
})
test('F-DGU-02 자리가 없을 때', async ({ browser }) => {
  const p = await open(browser, WIDE, '/data'); let free
  M.hold = (c) => (c.p === 'ask' ? new Promise((r) => { free = r }) : null)
  await ask(p, '요청 금액을 모두 더하면 얼마야?'); await expect(p.getByTestId('data-answer-phase')).toHaveText('차례를 기다리고 있어요'); await expect(answer(p)).not.toContainText(/\d/); await shot(p, '03-wait-1280')
  await p.getByTestId('data-answer-stop').click(); await expect(answer(p)).toContainText('그만뒀어요.'); await expect.poll(() => asked('ask')[0].gone).toBe(true)
  // a turn comes: it goes on by itself
  await p.getByTestId('data-answer-again').click(); await expect(p.getByTestId('data-answer-phase')).toHaveText('차례를 기다리고 있어요'); free(); await expect(answer(p).getByTestId('data-stat-number')).toHaveText('8,400,000 원')
  // asked again before the answer: the first is given up, and only the second is on the screen
  await ask(p, '요청 금액을 모두 더하면 얼마야?'); await expect(p.getByTestId('data-answer-phase')).toHaveText('차례를 기다리고 있어요'); const was = asked('ask').at(-1); M.hold = null
  await ask(p, '단계별로 몇 건이야?'); await expect.poll(() => was.gone).toBe(true); await expect(answer(p).getByTestId('data-stat-row')).toHaveCount(3)
  // no room for ten seconds: no number, and counting again goes by the plan
  M.hold = (c) => (c.p === 'ask' ? Promise.resolve('busy') : null)
  await ask(p, '요청 금액을 모두 더하면 얼마야?'); await expect(answer(p)).toContainText('묻는 사람이 많아 아직 세지 못했어요. 옆의 단추로 다시 세어 보세요'); await expect(answer(p)).not.toContainText(/\d/); await shot(p, '04-busy-1280')
  const n = asked('ask').length; await answer(p).getByRole('button', { name: '다시 세기' }).click(); await expect(answer(p).getByTestId('data-stat-number')).toHaveText('8,400,000 원')
  expect(asked('ask')).toHaveLength(n); expect(asked('stats/run').at(-1)).toMatchObject({ accept: 'application/x-ndjson', body: { plan: SUM.plan, connection: null, question: 'q7' } })
  // it can't be reached: said so, no number
  M.hold = null; M.fail = () => true; await ask(p, '단계별로 몇 건이야?'); await expect(p.getByTestId('data-answer-error')).toHaveText('지금은 회사 자료에 연결되지 않아 답하지 못해요. 잠시 뒤에 다시 물어봐 주세요.'); await expect(answer(p)).not.toContainText(/\d/); M.fail = null
  // leaving the screen gives it up
  M.hold = () => new Promise(() => {}); await ask(p, '단계별로 몇 건이야?'); await expect(p.getByTestId('data-answer-phase')).toHaveText('차례를 기다리고 있어요'); await p.getByRole('link', { name: '프로세스 보드로' }).click(); await expect.poll(() => asked('ask').at(-1).gone).toBe(true)
  expect(p.errors).toEqual([]); await p.context().close()
})
test('F-DGU-03 목록 · 되묻기 · 내가 물은 것', async ({ browser }) => {
  const p = await open(browser, WIDE, '/data')
  await p.getByTestId('data-hint').filter({ hasText: '아직 승인되지 않은' }).click(); await expect(p.getByTestId('data-stat-item')).toHaveCount(2); await expect(p.getByTestId('data-stat-item').first()).toContainText('1,250,000 원'); await expect(p.getByTestId('data-stat-item').nth(1)).toContainText('—'); await expect(answer(p)).toContainText('모두 64건 가운데 앞의 2건만 보여 드려요.'); await shot(p, '05-list-1280')
  await p.getByTestId('data-stat-item').first().locator('td').nth(1).click(); await expect(p).toHaveURL(/\/boards\?case=c1/); await expect(p.getByTestId('data-question')).toHaveCount(0); await p.goBack()
  await ask(p, '요청이 몇 건이야?'); await expect(p.getByTestId('data-answer-say')).toContainText('어느 기간의 요청을 셀까요?'); await expect(p.getByTestId('data-stat-keep')).toHaveCount(0)
  await expect(p.getByTestId('data-mine-row')).toHaveCount(0); await p.getByTestId('data-mine').click(); await expect(p.getByTestId('data-mine')).toHaveAttribute('aria-expanded', 'true'); await expect(p.getByTestId('data-mine-row')).toHaveCount(2); await shot(p, '06-mine-1280')
  await p.getByTestId('data-mine-again').first().click(); await expect(answer(p).getByTestId('data-stat-row')).toHaveCount(3); expect(asked('ask').at(-1).body).toMatchObject({ text: '단계별로 몇 건이야?', history: [], about: null })
  await p.getByTestId('data-mine-drop').first().click(); await expect(p.getByTestId('data-mine-row')).toHaveCount(1); expect(asked('questions/q1')[0].how).toBe('DELETE')
  await p.getByTestId('data-mine-all').click(); await expect(p.getByText('물은 말을 모두 지울까요?')).toBeVisible(); expect(M.mine).toHaveLength(1); await p.getByTestId('data-mine-all-go').click(); await expect(p.getByText('아직 물은 것이 없어요.')).toBeVisible(); expect(M.mine).toHaveLength(0)
  await done(p)
})
test('F-DGU-04 저장한 통계', async ({ browser }) => {
  let free; const gate = new Promise((r) => { free = r }); M.hold = () => gate
  const p = await open(browser, WIDE, '/data?tab=stats')
  await expect(p.getByTestId('data-saved')).toHaveCount(6); await expect(p.getByText('차례를 기다리고 있어요')).toHaveCount(6); await expect(p.getByTestId('data-stat-number')).toHaveCount(0); await shot(p, '07-stats-wait-1280')
  // one is given up while it waits in line; the rest are filled as turns come
  await card(p, '지난주에 시작한 건').getByTestId('data-answer-stop').click(); await expect(card(p, '지난주에 시작한 건')).toContainText('그만뒀어요.')
  M.hold = (c) => (c.body.plan.name === '승인까지 걸린 날' && asked('stats/run').filter((x) => x.body.plan.name === c.body.plan.name).length === 1 ? Promise.resolve('busy') : null); free()
  await expect(card(p, '요청 금액의 합')).toContainText('8,400,000 원'); await expect(card(p, '요청 금액의 합').getByTestId('data-stat-first')).toHaveText('10건 가운데 8건만으로 셌어요'); expect(M.most).toBeLessThanOrEqual(3)
  await expect(card(p, '승인까지 걸린 날')).toContainText('아직 세지 못했어요'); await expect(card(p, '승인까지 걸린 날')).not.toContainText(/\d/); await shot(p, '08-stats-1280')
  await card(p, '승인까지 걸린 날').getByTestId('data-answer-again').click(); await expect(card(p, '승인까지 걸린 날').getByTestId('data-stat-number')).toHaveText('3 건')
  await card(p, '지난주에 시작한 건').getByTestId('data-answer-again').click(); await expect(card(p, '지난주에 시작한 건').getByTestId('data-stat-number')).toHaveText('5 건')
  // put away, and back: from its own place, and later from 「치운 통계」
  await expect(card(p, '진행 중인 건').getByTestId('data-saved-put')).toHaveCount(0); await expect(p.getByTestId('data-away')).toHaveText('치운 통계 (1)')
  await card(p, '단계별 건 수').getByTestId('data-saved-put').click(); const gone = p.getByTestId('data-saved-gone'); await expect(gone).toContainText('회사 사람 모두의 목록에서 치웠어요. 30일 뒤에 완전히 지워져요.'); await expect(p.getByTestId('data-away')).toHaveText('치운 통계 (2)'); await shot(p, '09-put-away-1280')
  const runs = asked('stats/run').length; await gone.getByTestId('data-saved-back').click(); await expect(card(p, '단계별 건 수').getByTestId('data-stat-row')).toHaveCount(3); expect(asked('stats/run')).toHaveLength(runs + 1)
  await card(p, '단계별 건 수').getByTestId('data-saved-put').click(); await expect(gone).toHaveCount(1); await p.getByTestId('data-tab-map').click(); await p.getByTestId('data-tab-stats').click(); await expect(p.getByTestId('data-saved')).toHaveCount(5)
  await p.getByTestId('data-away').click(); await expect(p.getByTestId('data-away-row').filter({ hasText: '거래처별' })).toContainText('20일 뒤 완전히 삭제'); await shot(p, '10-away-1280'); await p.getByRole('button', { name: '「단계별 건 수」 되살리기' }).click(); await expect(p.getByTestId('data-saved')).toHaveCount(6); await expect(p.getByTestId('data-away')).toHaveText('치운 통계 (1)')
  // the statistics of one process: from the board, a package, an old address. No sheet comes up by itself
  for (const u of [`/data?tab=stats&process=${PROCS[1].id}`, `/data?process=${PROCS[1].id}`]) { await p.goto(u); await expect(p.getByTestId('data-saved')).toHaveCount(3); await expect(p.getByTestId('data-stats-only')).toContainText(PROCS[1].name); await expect(p.getByTestId('data-tab-stats')).toHaveAttribute('aria-selected', 'true'); await expect(p.getByTestId('data-hint')).toHaveCount(2); await expect(p.getByTestId('data-setup')).toHaveCount(0) }
  expect(asked('hints').at(-1).q).toBe(`?process=${PROCS[1].id}`); await shot(p, '11-process-1280')
  await p.getByTestId('data-stats-all').click(); await expect(p.getByTestId('data-saved')).toHaveCount(6); await expect(p.getByTestId('data-stats-only')).toHaveCount(0); await expect(p.getByTestId('data-hint')).toHaveCount(4)
  // (the way to where its values come from is still there; no sheet to pair fields with columns)
  await p.getByTestId('data-tab-map').click(); await expect(p.getByTestId('data-process').first()).toBeVisible(); await expect(p.getByTestId('data-setup')).toHaveCount(0)
  await done(p)
})
test('F-DGU-05 말로 하기의 수도 같은 답 카드', async ({ browser }) => {
  const p = await open(browser, WIDE, '/data'), t = p.getByTestId('data-talk')
  await p.getByTestId('data-talk-input').fill('단계별로 몇 건이야'); await p.getByTestId('data-talk-send').click(); await expect(t.getByTestId('data-stat-row')).toHaveCount(3); await expect(t.getByTestId('data-stat-from')).toHaveText('지금 확인한 건의 정보로 셌어요'); await shot(p, '12-talk-1280')
  await t.getByTestId('data-stat-keep').click(); await expect(t.getByText('통계에 저장했어요')).toBeVisible(); await done(p)
})
test('F-DGU-06 휴대폰 · 접이식 · 어둡게 · 영어', async ({ browser }) => {
  for (const [name, opts, look] of [['phone-390', PHONE, {}], ['phone-390-dark', PHONE, { theme: 'dark' }], ['phone-390-en', PHONE, { lang: 'en' }], ['fold-720', FOLD, {}], ['fold-720-dark', FOLD, { theme: 'dark' }], ['pc-1280-dark', WIDE, { theme: 'dark' }], ['pc-1280-en', WIDE, { lang: 'en' }]]) {
    fresh(PROCS.map((x) => x.id)); const p = await open(browser, opts, '/data?tab=stats', look)
    const sound = async (at) => {
      expect.soft(await fits(p), `${name} ${at}: 넘침`).toBe(true)
      if (opts.isMobile) expect.soft(await p.evaluate(() => [...document.querySelectorAll('[data-testid="data-questions"] :is(button, input, a), [data-testid="data-stats"] :is(button, a)')].map((e) => [e.innerText || e.getAttribute('aria-label'), Math.round(e.getBoundingClientRect().height)]).filter((x) => x[1] < 40)), `${name} ${at}: 누를 곳`).toEqual([])
      if (look.lang === 'en') expect.soft(await p.evaluate(() => { const w = document.createTreeWalker(document.querySelector('.dataview .page'), NodeFilter.SHOW_TEXT), out = []; for (let n; (n = w.nextNode());) if (/[가-힣]/.test(n.data) && !n.parentElement.closest('[data-no-i18n]')) out.push(n.data.trim()); for (const e of document.querySelectorAll('.dataview .page :is([aria-label], [placeholder], [title])')) for (const a of ['aria-label', 'placeholder', 'title']) if (/[가-힣]/.test((e.getAttribute(a) || '').replace(/“.*”/, '')) && !e.closest('[data-no-i18n]')) out.push(e.getAttribute(a)); return out }), `${name} ${at}: 한국어`).toEqual([])
    }
    await expect(p.getByTestId('data-stat-first').first()).toBeVisible(); await expect(p.getByTestId('data-answer-phase')).toHaveCount(0); await sound('통계'); await shot(p, `20-stats-${name}`)
    await ask(p, '요청 금액을 모두 더하면 얼마야?'); await expect(answer(p).getByTestId('data-stat-number')).toBeVisible(); await p.getByTestId('data-stat-out').first().click(); await sound('답'); await shot(p, `21-answer-${name}`)
    await ask(p, '아직 승인되지 않은 것을 보여 줘'); await expect(p.getByTestId('data-stat-item')).toHaveCount(2); await p.getByTestId('data-mine').click(); await expect(p.getByTestId('data-mine-row').first()).toBeVisible(); await p.getByTestId('data-mine-all').click(); await sound('목록과 내가 물은 것'); await shot(p, `22-list-${name}`)
    M.hold = (c) => (c.p === 'ask' ? Promise.resolve('busy') : null); await ask(p, '단계별로 몇 건이야?'); await expect(p.getByTestId('data-answer-again')).toBeVisible(); await p.getByTestId('data-mine').click(); await p.getByTestId('data-saved-put').first().click(); await expect(p.getByTestId('data-saved-gone')).toBeVisible(); await p.getByTestId('data-away').click(); await sound('붐빔과 치운 통계'); await shot(p, `23-busy-${name}`); await p.getByTestId('data-away-row').last().scrollIntoViewIfNeeded(); await shot(p, `24-away-${name}`)
    await done(p)
  }
})
