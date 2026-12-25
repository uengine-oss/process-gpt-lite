// 「마이닝」을 회사 프로세스 지도에 흡수(change openspec/changes/mining-admin-project-cases — 승인 요청 A-1207-08 B로 시작해, 2026-12-09 PO 2차 검수
// 「보니까... 마이닝은 기존 프로세스 지도 내에 있는 기능에 중복인거 같다 … 거기에 흡수되어야지 별도 메뉴로 존재할 필요가 뭐가 있는지??」로 바뀜 — D-1209-03).
// 따로 있던 「마이닝」 화면(/mining)과 그 들어가는 곳은 없어졌고, 지도에 없던 것 — 원천 필터(메일 · 프로젝트)와 켠 원천만 센 숫자 — 만 지도로 옮겼다:
// 서버 lib/ontology/procSources.js(GET /ontology/process-sources — 지도의 셈에서 센 숫자) → 화면 views/ProcessMapView.vue · components/ontology/
// sourceFilter.js. 옛 주소는 지도의 알맞은 자리로(main.js): /mining → 지도, /mining/project/<키> → 지도의 그 프로세스, /mining/<추천> → 「새 프로세스」의 재료.
//   F-MAP-01 PC 1280 · 관리자: 지도 머리 출처 줄 아래 원천 필터가 둘 다 켜져 있고 숫자(메일 흐름 · 건, 프로젝트 흐름 1 · 3건)는 서버가 센 것과 같다.
//            프로젝트 흐름(「새로 발견」 칩)을 고르면 지도에 맡기기 → … → 병합, 주인(윤가람)에게는 근거에 그 일을 한 사람이 보인다
//   F-MAP-02 PC 1280 · 관리자: 「프로젝트」를 끄면 프로젝트에서만 나온 흐름이 칩 줄 · 「새로 발견」에서 빠지고(보고 있던 흐름이면 전체 지도로), 새로
//            고쳐도 꺼진 채, 마지막 하나(메일)는 끌 수 없다. 다시 켜면 돌아온다
//   F-MAP-03 휴대폰 390 · 밤 · 관리자: 원천 필터 · 칩 줄이 옆으로 넘치지 않는다
//   F-MAP-04 구성원(관리자 아님, PC 1280 · 휴대폰 390 밤): 같은 필터 · 숫자를 보고, 정하는 것(단계 바꾸기 · 다시 셈하기)은 없다. 프로젝트 흐름의 근거는
//            「프로젝트 주인만 볼 수 있어요」, 메일 흐름의 근거에 남의 메일의 고객 · 제목이 없다(지도 근거의 규칙 그대로)
//   F-MAP-05 「마이닝」은 따로 없다: 지도 머리 · 프로세스 목록 머리 어디에도 「프로세스 마이닝」 문이 없다(관리자 · 구성원, PC · 휴대폰). 옛 주소 /mining ·
//            /mining/project/<키> · /mining/<추천>은 지도의 알맞은 자리로 가고(위 탭 「프로세스」 켜짐), 관리자의 /mining/<추천>은 「새 프로세스」 패널에
//            그 추천을 재료로 고른 채 열린다(구성원은 지도만) — 지도가 비었거나 셈하는 중이어도. 지도가 없는 설치에서는 「프로세스」 탭이 목록이고 「회사 프로세스 지도를 연결하면
//            반복 업무를 찾아 드려요」 한 줄만 있다(알림 아님 — 주기 찾기 · 추천 알림은 꺼짐)
// 자기 스택(lib/localStack.js: 회사 mapa-ui 의 BFF + Vite — 9261~ · 5661~ 의 빈 곳, 회사 그래프는 메모리 대역 graph: true)을 띄우고 지운다. 모델은 이 파일이
// 빈 포트에 띄우는 대역(일 이름은 글 그대로, 프로세스 이름은 정해 둔 것), 마이닝 서비스는 없음 — 메일 추천 · 사례는 DB 에 심는다(메일 업무의 건은
// lib/mining/recorder.js 의 모양 mail:<…>). 프로젝트 건의 기록은 서버가 쓰는 그대로(lib/projectMining.js rowOf), 지도는 관리자의 「다시 셈하기」
// (POST /ontology/build — 실제 셈)로 센다. 세 프로젝트의 주인은 윤가람, 「설비 부품 견적」의 첫 메일 건은 정하윤의 메일함. 사람 · 회사는 지어낸 것이다
// (가나정밀 · 윤가람 — 관리자 · 생산 팀장, 정하윤 — 견적 담당).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run mapa -- npx playwright test --project=feature tests/feature/mining-admin-project-cases.spec.js --workers=1
// 흡수 전 코드(따로 된 「마이닝」 화면이 있던 판)에서 돌리면(MAPA_BEFORE=1 — 사진 이름만 바뀜) 지도에 원천 필터가 없어 F-MAP-01 이 실패한다.
import { test, expect as baseExpect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial', timeout: 600_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
const SHOTS = path.join(REPO, 'openspec/specs/mining-suggestion/e2e/results')
const BEFORE = !!process.env.MAPA_BEFORE
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'mapa-ui'
const NAME = '견적 작업 맡기기 · 병합'
const FLOW = ['작업 맡기기', '작업 가져가기', '도면 확인', '견적서 초안 작성', '병합 요청', '병합']
// the mail side: two recommendations the miner made before (seeded — no miner here), and one case it could not place (확인 필요)
const MAIL = [
  { key: 'mapa-mail-parts', name: '설비 부품 견적', status: 'suggested', steps: ['견적 요청 메일 접수', '부품 도면 검토', '부품 견적서 작성', '견적 회신'], cases: 5, ago: 2 },
  { key: 'mapa-mail-lead', name: '시제품 납기 문의', status: 'registered', steps: ['납기 문의 접수', '생산 일정 확인', '납기 회신'], cases: 4, ago: 5 },
]

// ---- the fake model: names in words are the text itself; the process's name: the project flow's when its steps are the fork's, else the first step's ----
function answerLlm(b) {
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const user = (b.messages || []).filter((m) => m.role === 'user').map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  if (b.logprobs) {
    const options = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => ({ letter: m[1], label: m[2] }))
    const pick = (options.at(-1) || { letter: 'A' }).letter
    return { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }] }] } }] }
  }
  let input = null
  try { input = JSON.parse(user) } catch { /* not JSON */ }
  let content = b.response_format ? '{}' : 'OK'
  if (input?.ask === 'names') content = JSON.stringify({ names: input.items.map(({ i }) => ({ i, p: 0.05, name: '' })) })
  else if (Array.isArray(input?.items)) content = JSON.stringify({ items: input.items.map((x) => ({ i: x.i, task: String(x.text).slice(0, 30), act: 'notify' })) })
  else if (Array.isArray(input?.steps) && input && 'starts_with' in input) {
    content = input.steps.includes('작업 가져가기')
      ? JSON.stringify({ name: NAME, summary: '팀장이 맡긴 견적 작업을 담당자가 작업본에서 하고 병합 요청하면, 팀장이 병합하는 흐름이에요.' })
      : JSON.stringify({ name: `${input.starts_with} 흐름`, summary: '' })
  }
  return { choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }
}

let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let S, GARAM, HAYUN, PM
async function call(who, method, p, body) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method, headers: { Authorization: `Bearer ${who.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text()
  let j = t
  try { j = JSON.parse(t) } catch { /* text */ }
  return { status: r.status, body: j }
}

// a project row as the server writes it (lib/projectMining.js rowOf), into this company
const INSERT = `insert into handover_events (tenant_id, case_id, origin_room_id, source, is_explicit, from_room_id, to_room_id,
                  from_user_id, from_user_name, from_is_agent, to_user_id, to_user_name, to_role, to_is_agent, agent_orch,
                  activity_label, next_activity_label, norm_activity_label, instruction, reason, artifact_refs, trigger_message_uuid, occurred_at, returned_at)
                values ($1,$2,$2,$3,$4,$2,$2,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$20)`
let okSource = null
async function put(r) {
  const args = (src) => [TENANT, r.case_id, src, r.is_explicit, r.from_user_id, r.from_user_name, r.from_is_agent, r.to_user_id, r.to_user_name, r.to_role,
    r.to_is_agent, r.agent_orch, r.activity_label, r.next_activity_label, r.norm_activity_label, r.instruction, r.reason, JSON.stringify(r.artifact_refs), r.trigger_message_uuid, r.occurred_at]
  if (okSource !== false) {
    try { await S.q(INSERT, args('project')); okSource = true; return } catch (e) { if (e.code !== '23514') throw e; okSource = false }
  }
  await S.q(INSERT, args('agent_delegation'))
}
// one project: the 팀장 hands the quote over, the 담당 takes it on (fork), their agent checks the drawing and drafts the quote, asks to merge, the 팀장 merges
async function projectRound(hoursAgo) {
  const thread = crypto.randomUUID()
  // (the project room — 윤가람's: the owner sees each case's steps and people)
  await S.q(`insert into pro_threads (id, user_id, kind, title) values ($1,$2,'project',$3)`, [thread, GARAM.id, '가나정밀 견적'])
  const at = (m) => new Date(Date.now() - hoursAgo * 3_600_000 + m * 60_000).toISOString()
  const who = (p) => ({ id: p.id, name: p.name, person: true })
  const agent = (p) => ({ id: 'deepagents', name: `${p.name}님의 에이전트`, role: '에이전트' })
  const steps = [[GARAM, true], [HAYUN, true], [HAYUN, false], [HAYUN, false], [HAYUN, true], [GARAM, true]]
  for (const [i, [p, human]] of steps.entries()) {
    await put(PM.rowOf({ label: FLOW[i], at: at(i * 7), msg: null, turn: `mapa-${thread}-${i}`, step: i + 1, kind: human ? 'fork' : 'step' },
      { caseId: PM.caseOfProject(thread), threadId: thread, agent: human ? who(p) : agent(p), by: p.id }))
  }
}
// a mail case of a recommendation (as lib/mining/recorder.js keeps one: pro_mining_cases + its handover steps, case mail:<…>)
async function mailCase(caseId, steps, daysAgo, { subject, customer, ask = null, owner = null } = {}) {
  const t0 = Date.now() - daysAgo * 86_400_000
  await S.q(`insert into pro_mining_cases (case_id, tenant_id, user_id, customer, subject, category, category_by, category_ask, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`,
    [caseId, TENANT, (owner || GARAM).id, customer, subject, ask ? null : subject.split(' ')[0], ask ? null : 'ai', ask, new Date(t0).toISOString()])
  for (const [i, label] of steps.entries()) {
    await S.q(`insert into handover_events (tenant_id, case_id, origin_room_id, source, is_explicit, to_user_id, to_user_name, to_is_agent, to_role,
                 activity_label, next_activity_label, norm_activity_label, occurred_at) values ($1,$2,$2,'chat_handover',true,$3,$4,false,'생산 팀장',$5,$5,$5,$6)`,
    [TENANT, caseId, GARAM.id, GARAM.name, label, new Date(t0 + i * 20 * 60_000).toISOString()])
  }
}

test.beforeAll(async () => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const port = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(/\/chat\/completions$/.test(req.url) ? answerLlm(b) : []))
  }))
  S = await startStack({ tenant: TENANT, apiFrom: 9261, webFrom: 5661, graph: true, graphPort: 9166, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${port}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_MINER_URL: NOWHERE, PRO_FAKE_GRAPH_VALID_READS: '1',
  } })
  console.log(`[mining-admin-project-cases] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  PM = await import(path.join(REPO, 'server/lib/projectMining.js'))
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  GARAM = await again(() => S.person(`pro-mapa-${TENANT}-garam@uengine.org`, '윤가람'))
  HAYUN = await again(() => S.person(`pro-mapa-${TENANT}-hayun@uengine.org`, '정하윤'))
  for (const p of [GARAM, HAYUN]) await again(() => S.join(p))
  await S.q('update users set is_admin=true where id=$1', [GARAM.id])
  for (const [p, role] of [[GARAM, '생산 팀장'], [HAYUN, '견적 담당']]) {
    await S.q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3) on conflict (tenant_id,proc_def_id,role) do update set user_id=excluded.user_id`, [TENANT, role, p.id])
  }
  // the mail side
  for (const m of MAIL) {
    const ids = Array.from({ length: m.cases }, (_, i) => `mail:mapa-${m.key}-${i}`)
    // (the first case of 「설비 부품 견적」 is in 정하윤's mailbox: she sees it whole, and only the date and steps of the others)
    for (const [i, id] of ids.entries()) await mailCase(id, m.steps, m.ago + 1 + i * 0.5, { subject: `${m.name} 요청 ${i + 1}`, customer: `거래처 ${i + 1}`, owner: m === MAIL[0] && i === 0 ? HAYUN : null })
    await S.q(`insert into pro_mining_suggestions (tenant_id, pattern_key, process_id, name, summary, pattern, status, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [TENANT, m.key, `mined_${m.key.replace(/-/g, '_')}`, m.name, `${m.name} 요청을 처리하는 일이에요.`, {
        case_ids: ids, case_count: m.cases, event_count: m.cases * m.steps.length, main_variant: m.steps, category: m.name, automation_rate: 0,
        first_seen: new Date(Date.now() - (m.ago + 1 + m.cases * 0.5) * 86_400_000).toISOString(), last_seen: new Date(Date.now() - (m.ago + 1) * 86_400_000).toISOString(),
        variants: [{ trace: m.steps, count: m.cases }], steps: m.steps.map((a) => ({ activity: a, role: '생산 팀장', tools: [], skills: [], performers: [GARAM.name], total: m.cases, by_agent: 0, cases: m.cases })),
      }, m.status, new Date(Date.now() - m.ago * 86_400_000).toISOString()])
  }
  await mailCase('mail:mapa-ask-0', ['금형 수리 문의 접수', '수리 일정 확인'], 1, { subject: '금형 수리 일정 문의', customer: '거래처 9', ask: 'no_category' })
  // the project side: three projects, the same round each, then the admin's 「다시 셈하기」 counts the map
  for (const h of [30, 18, 6]) await projectRound(h)
  const b = await call(GARAM, 'POST', '/ontology/build')
  expect(b.status, JSON.stringify(b.body)).toBe(200)
  await expect.poll(async () => (await call(GARAM, 'GET', `/ontology/jobs/${b.body.job}`)).body.status, { timeout: 180_000, intervals: [1000, 2000] }).toBe('done')
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  for (const t of ['handover_events', 'pro_mining_cases', 'pro_mining_suggestions', 'pro_onto_labels', 'pro_onto_jobs', 'pro_corrections', 'pro_role_assignments', 'notifications']) {
    await S.q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
  }
  for (const p of [GARAM, HAYUN].filter(Boolean)) {
    await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
    await S.q(`delete from context_threads where tenant_id=$1 and user_id=$2`, [TENANT, p.id]).catch(() => {})
    await S.q('delete from pro_profile where user_id=$1', [p.id]).catch(() => {})
  }
  await S.q('delete from pro_team_members where tenant_id=$1', [TENANT]).catch(() => {})
  await S.q('delete from users where tenant_id=$1', [TENANT]).catch(() => {})
  // (a person signed in through the demo code is a users row of the login's own tenant, not this company's — and 윤가람 was made an admin
  // there: the two accounts go by their ids, and their sign-in rows)
  const ids = [GARAM, HAYUN].filter(Boolean).map((p) => p.id)
  await S.q('delete from users where id::text = any($1)', [ids]).catch(() => {})
  await S.q('delete from auth.users where id::text = any($1)', [ids]).catch(() => {})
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
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name, full = false) => { await calm(p); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), fullPage: full, timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.querySelector('.content.scroll')?.scrollWidth || document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
// ---- the map, as a person sees it ----
const KO = { mail: '메일', project: '프로젝트' }
const filter = (p) => p.getByTestId('onto-source-filter')
const srcBtn = (p, k) => p.getByTestId(`onto-source-${k}`)
const chips = (p) => p.getByTestId('onto-proc-chip')
const chipOf = (p, name) => chips(p).filter({ hasText: name })
const MAILFLOW = '견적 요청 메일 접수'
async function mapReady(p) {
  await expect(p.getByTestId('onto-menu')).toBeVisible({ timeout: 90_000 })
  await expect(filter(p)).toBeVisible({ timeout: 60_000 })
}
// what the server counted (GET /ontology/process-sources), and the project flow's key on the map
let SRC = null
let PROJ = ''
const numText = (k) => `${KO[k]} 흐름 ${SRC.totals[k].flows} · ${SRC.totals[k].cases}건`
async function counted() {
  if (SRC) return
  const r = await call(GARAM, 'GET', '/ontology/process-sources')
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  SRC = r.body
  PROJ = Object.keys(SRC.processes).find((k) => SRC.processes[k].project > 0) || ''
}
const ev = (p) => p.getByTestId('onto-task-panel').getByTestId('onto-evidence')

test('F-MAP-01 PC · 관리자: 지도 머리의 원천 필터(둘 다 켬 · 서버가 센 숫자), 프로젝트 흐름은 「새로 발견」 칩 — 고르면 지도에 그 흐름, 주인은 근거에 사람까지', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK)
  await p.goto('/process-map')
  await expect(p.getByTestId('onto-menu')).toBeVisible({ timeout: 90_000 })
  // (the code before the absorption: the map has no source filter — its picture is kept as the before)
  if (BEFORE) { await p.waitForTimeout(3000); await shot(p, 'f-map-00-before-map-1280') }
  await expect(filter(p)).toBeVisible({ timeout: 60_000 })
  await counted()
  expect(SRC.totals.project).toEqual({ flows: 1, cases: 3 })
  expect(SRC.totals.mail.flows).toBeGreaterThanOrEqual(1)
  expect(SRC.totals.mail.cases).toBeGreaterThanOrEqual(MAIL[0].cases)
  expect(PROJ).not.toBe('')
  for (const k of ['mail', 'project']) {
    await expect(srcBtn(p, k)).toHaveAttribute('aria-pressed', 'true')
    await expect(srcBtn(p, k)).toHaveText(numText(k))
  }
  const pc = chipOf(p, NAME)
  await expect(pc).toHaveCount(1)
  await expect(pc.getByTestId('onto-proc-new')).toBeVisible()
  await expect(chipOf(p, MAILFLOW)).toHaveCount(1)
  await shot(p, 'f-map-01-map-1280')
  await pc.click()
  for (const t of FLOW) await expect(p.locator(`g[data-task="${t}"]`).first()).toBeVisible({ timeout: 30_000 })
  // the projects' owner: the evidence names who did it
  await p.locator('g[data-task="병합"]').first().click()
  await expect(ev(p).getByTestId('onto-evidence-item').first()).toBeVisible({ timeout: 60_000 })
  await expect(ev(p).getByTestId('onto-evidence-hidden')).toHaveCount(0)
  await expect(ev(p)).toContainText('윤가람')
  await ev(p).scrollIntoViewIfNeeded()
  await shot(p, 'f-map-01-flow-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MAP-02 PC · 관리자: 「프로젝트」를 끄면 프로젝트에서만 나온 흐름이 빠지고(보던 흐름이면 전체 지도로) · 새로 고쳐도 그대로 · 마지막 하나는 켜 둠 · 다시 켜면 돌아옴', async ({ browser }) => {
  await counted()
  const p = await open(browser, GARAM, DESK)
  await p.goto(`/process-map?proc=${encodeURIComponent(PROJ)}`)
  await mapReady(p)
  await expect(chipOf(p, NAME)).toHaveClass(/\bon\b/)
  await srcBtn(p, 'project').click()
  await expect(srcBtn(p, 'project')).toHaveAttribute('aria-pressed', 'false')
  await expect(chipOf(p, NAME)).toHaveCount(0)
  await expect(chipOf(p, MAILFLOW)).toHaveCount(1)
  // the flow it showed went out with its source: the whole map
  await expect(p.locator('.bchip.on')).toContainText('전체')
  await shot(p, 'f-map-02-project-off-1280')
  await p.reload()
  await mapReady(p)
  await expect(srcBtn(p, 'project')).toHaveAttribute('aria-pressed', 'false')
  await expect(chipOf(p, NAME)).toHaveCount(0)
  // the map does not open on a flow that is filtered out (the 「새로 발견」 project flow would be first)
  await expect(p.locator('.bchip.on')).toHaveCount(1)
  await expect(p.locator('.bchip.on')).not.toContainText(NAME)
  expect(new URL(p.url()).searchParams.get('proc')).not.toBe(PROJ)
  // the last one on stays on
  await srcBtn(p, 'mail').click()
  await expect(srcBtn(p, 'mail')).toHaveAttribute('aria-pressed', 'true')
  // only the projects
  await srcBtn(p, 'project').click()
  await srcBtn(p, 'mail').click()
  await expect(srcBtn(p, 'mail')).toHaveAttribute('aria-pressed', 'false')
  await expect(chipOf(p, NAME)).toHaveCount(1)
  await expect(chipOf(p, MAILFLOW)).toHaveCount(0)
  await shot(p, 'f-map-02-project-only-1280')
  await srcBtn(p, 'mail').click()
  await expect(chipOf(p, MAILFLOW)).toHaveCount(1)
  await expect(chipOf(p, NAME)).toHaveCount(1)
  // a flow opened by a link stays on the map though its source is off (its chip hidden) — the person came to see it
  await srcBtn(p, 'project').click()
  await expect(srcBtn(p, 'project')).toHaveAttribute('aria-pressed', 'false')
  await p.goto(`/process-map?proc=${encodeURIComponent(PROJ)}`)
  await mapReady(p)
  await expect(srcBtn(p, 'project')).toHaveAttribute('aria-pressed', 'false')
  await expect(chipOf(p, NAME)).toHaveCount(0)
  for (const t of FLOW) await expect(p.locator(`g[data-task="${t}"]`).first()).toBeVisible({ timeout: 30_000 })
  await shot(p, 'f-map-02-linked-off-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MAP-03 휴대폰 390 · 밤 · 관리자: 원천 필터 · 칩 줄이 옆으로 넘치지 않는다', async ({ browser }) => {
  await counted()
  const m = await open(browser, GARAM, PHONE, { theme: 'dark' })
  await m.goto('/process-map')
  await mapReady(m)
  const box = await filter(m).boundingBox()
  expect(box.x).toBeGreaterThanOrEqual(0)
  expect(box.x + box.width).toBeLessThanOrEqual(390)
  for (const k of ['mail', 'project']) {
    const b = await srcBtn(m, k).boundingBox()
    expect(b.x + b.width).toBeLessThanOrEqual(390)
    await expect(srcBtn(m, k)).toHaveText(numText(k))
  }
  await noSideScroll(m)
  await shot(m, 'f-map-03-map-390-dark')
  expect(m.errors).toEqual([])
  await m.context().close()
})

test('F-MAP-04 구성원(관리자 아님): 같은 필터 · 숫자, 정하는 것은 없음 — 프로젝트 근거는 주인만, 메일 근거에 남의 고객 · 제목 없음', async ({ browser }) => {
  await counted()
  const r = await call(HAYUN, 'GET', '/ontology/process-sources')
  expect(r.status).toBe(200)
  expect(r.body).toEqual(SRC)
  const p = await open(browser, HAYUN, DESK)
  await p.goto(`/process-map?proc=${encodeURIComponent(PROJ)}`)
  await mapReady(p)
  for (const k of ['mail', 'project']) await expect(srcBtn(p, k)).toHaveText(numText(k))
  // deciding stays the admin's: no 다시 셈하기, the process's stage can't be changed
  await p.getByTestId('onto-group-run').click()
  await expect(p.getByTestId('onto-group-run-menu')).toBeVisible()
  await expect(p.getByTestId('onto-rebuild')).toHaveCount(0)
  await expect(p.getByTestId('onto-ladder-adopted')).toBeDisabled()
  await shot(p, 'f-map-04-member-run-1280')
  await p.getByTestId('onto-group-run').click()
  await expect(p.getByTestId('onto-group-run-menu')).toHaveCount(0)
  // a project's work: the step's people are the project owner's to see
  await p.locator('g[data-task="병합"]').first().click()
  await expect(ev(p).getByTestId('onto-evidence-hidden').first()).toBeVisible({ timeout: 60_000 })
  await expect(ev(p)).not.toContainText('윤가람')
  await ev(p).scrollIntoViewIfNeeded()
  await shot(p, 'f-map-04-member-project-1280')
  // a mail flow: no one's customer or subject on the map
  await chipOf(p, MAILFLOW).click()
  await p.locator(`g[data-task="${MAILFLOW}"]`).first().click()
  await expect(ev(p).getByTestId('onto-evidence-item').first()).toBeVisible({ timeout: 60_000 })
  expect(await ev(p).innerText()).not.toMatch(new RegExp(`거래처|${MAIL[0].name} 요청`))
  await ev(p).scrollIntoViewIfNeeded()
  await shot(p, 'f-map-04-member-mail-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
  // a phone, at night
  const m = await open(browser, HAYUN, PHONE, { theme: 'dark' })
  await m.goto('/process-map')
  await mapReady(m)
  await noSideScroll(m)
  await shot(m, 'f-map-04-member-390-dark')
  expect(m.errors).toEqual([])
  await m.context().close()
})

test('F-MAP-05 「마이닝」은 따로 없다: 어디에도 「프로세스 마이닝」 문이 없고, 옛 주소는 지도의 알맞은 자리로(관리자의 추천 링크는 「새 프로세스」의 재료)', async ({ browser }) => {
  await counted()
  for (const [who, opts, name] of [[GARAM, DESK, 'f-map-05-no-entry-1280'], [HAYUN, DESK, ''], [GARAM, PHONE, 'f-map-05-no-entry-390']]) {
    const p = await open(browser, who, opts)
    if (opts === DESK) {
      await p.goto('/chat')
      await p.locator('[data-tab=routine]').first().click()
      await expect(p).toHaveURL(/\/boards$/)
      await p.getByTestId('board-hub-map').click()
      await expect(p).toHaveURL(/\/process-map/)
    } else await p.goto('/process-map')
    await mapReady(p)
    await expect(p.getByTestId('onto-mining-link')).toHaveCount(0)
    expect(await p.getByTestId('onto-menu').innerText()).not.toContain('프로세스 마이닝')
    if (name) await shot(p, name)
    await p.goto('/routines')
    await expect(p.getByTestId('routine-list')).toBeVisible({ timeout: 60_000 })
    await expect(p.getByTestId('routine-mining-link')).toHaveCount(0)
    expect(await p.getByTestId('routine-list').innerText()).not.toContain('프로세스 마이닝')
    expect(p.errors).toEqual([])
    await p.context().close()
  }
  // the old addresses (links and notices already sent)
  const a = await open(browser, GARAM, DESK)
  await a.goto('/mining')
  // (the map writes the process it opened with into the address: ?proc=…)
  await expect(a).toHaveURL(/\/process-map(\?proc=[^&]+)?$/)
  await mapReady(a)
  await expect(a.locator('[data-tab=routine]').first()).toHaveClass(/\bon\b/)
  await a.goto(`/mining/project/${encodeURIComponent(PROJ)}`)
  await expect(a).toHaveURL(/\/process-map\?proc=/)
  await mapReady(a)
  await expect(chipOf(a, NAME)).toHaveClass(/\bon\b/)
  const sg = (await call(GARAM, 'GET', '/mining/suggestions')).body.find((x) => x.name === MAIL[0].name)
  await a.goto(`/mining/${sg.id}`)
  await expect(a).toHaveURL(new RegExp(`/process-map\\?suggestion=${sg.id}`))
  const cp = a.getByTestId('onto-create-panel')
  await expect(cp).toBeVisible({ timeout: 60_000 })
  await expect(cp.getByTestId('onto-create-tab-suggestion')).toHaveAttribute('aria-selected', 'true')
  await expect(cp.getByTestId('onto-create-materials')).toContainText(MAIL[0].name, { timeout: 30_000 })
  await shot(a, 'f-map-05-old-link-1280')
  // a recommendation that is gone: the panel opens on its tab with nothing chosen, no error
  await a.goto(`/mining/${crypto.randomUUID()}`)
  await expect(a.getByTestId('onto-create-panel')).toBeVisible({ timeout: 60_000 })
  await expect(a.getByTestId('onto-create-tab-suggestion')).toHaveAttribute('aria-selected', 'true')
  await expect(a.getByTestId('onto-create-list')).toBeVisible()
  await expect(a.getByTestId('onto-create-materials')).toHaveCount(0)
  await expect(a.getByTestId('onto-create-error')).toHaveCount(0)
  expect(a.errors).toEqual([])
  await a.context().close()
  // the same link on an empty map (nothing counted yet) and while the map is being counted: the panel still opens with the recommendation
  // chosen (design 결정 3 — 위임 판단), the counting shown above as 「셈하는 중…」
  const e = await open(browser, GARAM, DESK)
  await e.route('**/api/ontology/map*', async (r) => { const res = await r.fetch(); r.fulfill({ response: res, json: { ...(await res.json()), tasks: [], edges: [], processes: [], events: [] } }) })
  await e.goto(`/mining/${sg.id}`)
  await expect(e.getByTestId('onto-create-panel')).toBeVisible({ timeout: 60_000 })
  await expect(e.getByTestId('onto-create-materials')).toContainText(MAIL[0].name, { timeout: 30_000 })
  await expect(e.getByTestId('onto-proc-chip')).toHaveCount(0)
  await shot(e, 'f-map-05-old-link-empty-1280')
  expect(e.errors).toEqual([])
  await e.context().close()
  const c = await open(browser, GARAM, DESK)
  await c.route('**/api/ontology/status', async (r) => { const res = await r.fetch(); r.fulfill({ response: res, json: { ...(await res.json()), build: { id: 'mapa-counting', kind: 'build', status: 'running' } } }) })
  await c.route('**/api/ontology/jobs/mapa-counting', (r) => r.fulfill({ json: { id: 'mapa-counting', kind: 'build', status: 'running' } }))
  await c.goto(`/mining/${sg.id}`)
  await expect(c.getByTestId('onto-create-panel')).toBeVisible({ timeout: 60_000 })
  await expect(c.getByTestId('onto-create-materials')).toContainText(MAIL[0].name, { timeout: 30_000 })
  await expect(c.locator('.busyl')).toContainText('셈하는 중')
  await shot(c, 'f-map-05-old-link-counting-1280')
  expect(c.errors).toEqual([])
  await c.context().close()
  // a member: the map, without the panel (the recommendations are an administrator's material)
  const h = await open(browser, HAYUN, DESK)
  await h.goto(`/mining/${sg.id}`)
  await mapReady(h)
  await expect(h.getByTestId('onto-create-panel')).toHaveCount(0)
  expect(h.errors).toEqual([])
  await h.context().close()
  // an install without the map (no Ontological — 「설정하지 않는 경우는 어쩔 수 없이 Off」): the 「프로세스」 tab is the list, with one line
  // that mining needs the map — a line, not a notice
  const o = await open(browser, GARAM, DESK)
  // (as the server says it there: /api/me ontology false · /api/ontology/status enabled false)
  await o.route('**/api/me', async (r) => { const res = await r.fetch(); r.fulfill({ response: res, json: { ...(await res.json()), ontology: false } }) })
  await o.route('**/api/ontology/status', (r) => r.fulfill({ json: { enabled: false, admin: true } }))
  await o.goto('/mining')
  await expect(o).toHaveURL(/\/routines/, { timeout: 60_000 })
  await expect(o.getByTestId('routine-map-off')).toHaveText('회사 프로세스 지도를 연결하면 반복 업무를 찾아 드려요.')
  await expect(o.getByTestId('routine-map-link')).toHaveCount(0)
  await expect(o.getByTestId('routine-mining-link')).toHaveCount(0)
  await shot(o, 'f-map-05-map-off-1280')
  expect(o.errors).toEqual([])
  await o.context().close()
})
