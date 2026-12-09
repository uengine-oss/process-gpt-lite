// 「마이닝」 화면에도 프로젝트 건(위임 · 포크 · 병합) — 원천 필터(메일 · 프로젝트)(change openspec/changes/mining-admin-project-cases, 승인 요청
// A-1207-08 「B. 관리자 마이닝 화면에도 프로젝트 건을 원천별로 함께 보입니다」 — 2026-12-09 PO 승인, 같은 날 PO 검수 피드백 「마이닝은 자동으로 되는
// 것이며 관리자만 나오는건 아니다」로 구성원 누구나 보게). 서버 lib/mining/projectFlows.js(지도가 센 프로세스 + 그 셈이 읽은 사건, 새 데이터 없음) ·
// routes/mining.js → 화면 views/MiningView.vue · components/mining/sources.js.
//   F-MAP-01 PC 1280: 관리자가 「마이닝」을 열면 원천 필터가 둘 다 켜져 있고, 메일 추천 둘과 프로젝트 흐름 하나가 한 목록에 원천 표시와 함께(프로젝트 쪽은
//            「새로 발견」 · 3건) — 숫자는 「보이는 흐름 3개 · 사례 12건」. 프로젝트 흐름을 열면 맡기기 → 가져가기 → 작업 → 병합 요청 → 병합의 단계 카드와
//            프로젝트 세 건(건마다 단계 · 그 일을 한 사람), 「프로세스 탭에서 보기」는 지도의 그 프로세스를 연다
//   F-MAP-02 PC 1280: 「프로젝트」를 끄면 예전 화면(메일 추천 목록 · 확인 필요 그대로, 숫자도 메일만) · 새로 고쳐도 꺼진 채 · 마지막 하나(메일)는 끌 수
//            없음 · 「프로젝트」만 켜면 확인 필요(메일 건)는 숨고 숫자는 프로젝트만
//   F-MAP-03 휴대폰 390 · 밤: 같은 목록 · 필터 · 흐름이 옆으로 넘치지 않는다
//   F-MAP-04 구성원(관리자 아님, PC 1280 · 휴대폰 390): 같은 목록 · 필터 · 숫자를 보고, 정하는 단추(지금 다시 찾기 · 확인 필요 · 정식 등록 · 보류 ·
//            대화)는 없다. 메일 추천을 열면 자기 메일 건은 고객 · 제목까지, 남의 메일 건은 「다른 사람의 메일 건」(날짜 · 단계 이름만), 프로젝트 흐름을
//            열면 단계 카드는 같고 건은 「단계와 사람은 그 프로젝트 주인에게만」. 정식 등록 · 보류 API 는 403
//   F-MAP-05 메뉴에서 들어가기(12-09 피드백 「이 마이닝 기능이 어디서 지금 볼 수 있는 거야」): 「프로세스」 탭 → 지도 제목 아래 「프로세스 마이닝 ›」 →
//            목록(「프로세스」 탭이 켜진 채), 휴대폰 390 에서도 같은 자리 · 한 번 눌러, 프로세스 목록 머리(지도가 없는 회사의 「프로세스」 탭)에도
//            「프로세스 마이닝 →」. 구성원(관리자 아님)에게도 같은 문이 있다
// 자기 스택(lib/localStack.js: 회사 mapa-ui 의 BFF + Vite — 9261~ · 5661~ 의 빈 곳, 회사 그래프는 메모리 대역 graph: true)을 띄우고 지운다. 모델은 이 파일이
// 빈 포트에 띄우는 대역(일 이름은 글 그대로, 프로세스 이름은 정해 둔 것), 마이닝 서비스(메일 추천을 찾는 쪽)는 없음 — 메일 추천 · 사례는 DB 에 심는다.
// 프로젝트 건의 기록은 서버가 쓰는 그대로(lib/projectMining.js rowOf — 포크 · 병합은 사람 단계, 작업본의 일은 그 사람의 에이전트 단계)를 심고, 지도는
// 관리자의 「다시 셈하기」(POST /ontology/build — 실제 셈)로 센다. 세 프로젝트의 주인은 윤가람(그 방 행 — 건의 단계 · 사람은 주인에게만), 「설비 부품
// 견적」의 첫 메일 건은 정하윤의 메일함. 사람 · 회사는 지어낸 것이다(가나정밀 · 윤가람 — 관리자 · 생산 팀장, 정하윤 — 견적 담당).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run mapa -- npx playwright test --project=feature tests/feature/mining-admin-project-cases.spec.js --workers=1
// 고치기 전 코드에서 F-MAP-01 을 돌리면(MAPA_BEFORE=1 — 사진 이름만 바뀜) 프로젝트 흐름 줄이 없어 실패한다.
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
// a mail case of a recommendation (as lib/mining/recorder.js keeps one: pro_mining_cases + its handover steps)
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
    const ids = Array.from({ length: m.cases }, (_, i) => `mapa:${m.key}:${i}`)
    // (the first case of 「설비 부품 견적」 is in 정하윤's mailbox: she sees it whole, and only the date and steps of the others)
    for (const [i, id] of ids.entries()) await mailCase(id, m.steps, m.ago + 1 + i * 0.5, { subject: `${m.name} 요청 ${i + 1}`, customer: `거래처 ${i + 1}`, owner: m === MAIL[0] && i === 0 ? HAYUN : null })
    await S.q(`insert into pro_mining_suggestions (tenant_id, pattern_key, process_id, name, summary, pattern, status, created_at) values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [TENANT, m.key, `mined_${m.key.replace(/-/g, '_')}`, m.name, `${m.name} 요청을 처리하는 일이에요.`, {
        case_ids: ids, case_count: m.cases, event_count: m.cases * m.steps.length, main_variant: m.steps, category: m.name, automation_rate: 0,
        first_seen: new Date(Date.now() - (m.ago + 1 + m.cases * 0.5) * 86_400_000).toISOString(), last_seen: new Date(Date.now() - (m.ago + 1) * 86_400_000).toISOString(),
        variants: [{ trace: m.steps, count: m.cases }], steps: m.steps.map((a) => ({ activity: a, role: '생산 팀장', tools: [], skills: [], performers: [GARAM.name], total: m.cases, by_agent: 0, cases: m.cases })),
      }, m.status, new Date(Date.now() - m.ago * 86_400_000).toISOString()])
  }
  await mailCase('mapa:ask:0', ['금형 수리 문의 접수', '수리 일정 확인'], 1, { subject: '금형 수리 일정 문의', customer: '거래처 9', ask: 'no_category' })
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
// (the list's rows as the screen has always drawn them — the code before this change too)
const rows = (p) => p.locator('.mv button.row')
const rowOf = (p, name) => rows(p).filter({ hasText: name })
const chip = (p, k) => p.locator(`[data-testid=mining-source-${k}]`)
const total = (p) => p.locator('[data-testid=mining-total]')
// a row as the old screen read it: status · name · steps · count (the mail list GET /mining/suggestions gave)
const rowText = (p) => rows(p).evaluateAll((els) => els.map((e) => [e.querySelector('.st')?.textContent.trim(), e.querySelector('b')?.childNodes[0]?.textContent.trim(),
  e.querySelector('small')?.textContent.trim(), e.querySelector('.n')?.childNodes[0]?.textContent.trim(), e.dataset.source]))

test('F-MAP-01 PC: 관리자(프로젝트 주인)의 마이닝 화면 — 메일 추천과 프로젝트 흐름이 한 목록에 원천 표시와 함께, 열면 단계 · 프로젝트 건, 프로세스 탭으로', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK)
  await p.goto('/mining')
  await expect(p.locator('.mv h1')).toHaveText('프로세스 마이닝')
  await expect(rowOf(p, MAIL[0].name)).toBeVisible({ timeout: 60_000 })
  await shot(p, BEFORE ? 'f-map-00-before-main-1280' : 'f-map-01-list-1280')
  // the project flow among the mail recommendations (the code before this change: mail only — this fails), both sources on at first
  const pr = rowOf(p, NAME)
  await expect(pr, '프로젝트 흐름 줄이 메일 추천과 한 목록에').toBeVisible({ timeout: 10_000 })
  await expect(chip(p, 'mail')).toHaveAttribute('aria-pressed', 'true')
  await expect(chip(p, 'project')).toHaveAttribute('aria-pressed', 'true')
  await expect(pr).toHaveAttribute('data-source', 'project')
  await expect(pr.locator('.src')).toHaveText('프로젝트')
  await expect(pr.locator('.newtag')).toHaveText('새로 발견')
  await expect(pr.locator('.st')).toHaveText('제안')
  await expect(pr.locator('.n')).toHaveText('3건')
  await expect(pr.locator('small')).toHaveText(FLOW.join(' → '))
  for (const m of MAIL) {
    await expect(rowOf(p, m.name).locator('.src')).toHaveText('메일')
    await expect(rowOf(p, m.name).locator('.n')).toHaveText(`${m.cases}건`)
  }
  await expect(rows(p)).toHaveCount(3)
  // newest first: the project flow (6 hours ago), then the mail ones (2 · 5 days ago)
  expect((await rowText(p)).map((r) => r[1])).toEqual([NAME, MAIL[0].name, MAIL[1].name])
  // the numbers: per source on its button, and what is shown
  await expect(chip(p, 'mail')).toContainText('흐름 2 · 9건')
  await expect(chip(p, 'project')).toContainText('흐름 1 · 3건')
  await expect(total(p)).toHaveText('보이는 흐름 3개 · 사례 12건')
  await expect(p.locator('.askbox')).toContainText('금형 수리 일정 문의')
  // the mail-only process the map also found (from the mail cases' steps) is not a project flow
  const flows = (await call(GARAM, 'GET', '/mining/project-flows')).body
  expect(flows.map((f) => [f.name, f.case_count, f.fresh, f.status])).toEqual([[NAME, 3, true, 'suggested']])
  // open it: the steps (who did each, the role the map read) and the three projects
  await pr.click()
  await expect(p).toHaveURL(new RegExp(`/mining/project/${encodeURIComponent(flows[0].key).replace(/[%.]/g, '\\$&')}$`))
  await expect(p.locator('.hero h1')).toHaveText(NAME)
  await expect(p.locator('.hero .badge')).toHaveText('프로젝트에서 찾은 반복 흐름')
  await expect(p.locator('.hero .newtag')).toHaveText('새로 발견')
  await expect(p.locator('.hero .stats')).toContainText('3건 반복')
  await expect(p.locator('.flow .step .nm')).toHaveText(FLOW)
  await expect(p.locator('.flow .step .role')).toHaveText(['생산 팀장', '견적 담당', '에이전트', '에이전트', '견적 담당', '생산 팀장'])
  await expect(p.locator('.flow .step').nth(2).locator('.kind')).toHaveText('에이전트')
  const cases = p.locator('[data-testid=mining-project-case]')
  await expect(cases).toHaveCount(3)
  await expect(cases.first().locator('.ch b')).toHaveText('프로젝트')
  await expect(cases.first().locator('.subj')).toHaveText('윤가람 · 정하윤 · 정하윤님의 에이전트')
  await expect(cases.first().locator('.dot')).toHaveText(FLOW)
  // no project title, no words of the request on the page (the map does not keep them)
  expect(await p.locator('.mv').innerText()).not.toMatch(/맡아 주세요/)
  await shot(p, 'f-map-01-flow-1280', true)
  // the map's own process, picked on the 「프로세스」 tab
  await p.getByTestId('mining-open-map').click()
  await expect(p).toHaveURL(/\/process-map\?proc=/)
  await expect(p.locator('[data-testid=onto-proc-chip]', { hasText: NAME })).toHaveClass(/\bon\b/, { timeout: 60_000 })
  await shot(p, 'f-map-01-map-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MAP-02 PC: 「프로젝트」를 끄면 예전 화면(메일만) · 새로 고쳐도 그대로 · 마지막 하나는 켜 둠 · 「프로젝트」만이면 확인 필요는 숨는다', async ({ browser }) => {
  const p = await open(browser, GARAM, DESK)
  await p.goto('/mining')
  await expect(rows(p)).toHaveCount(3, { timeout: 60_000 })
  await chip(p, 'project').click()
  await expect(chip(p, 'project')).toHaveAttribute('aria-pressed', 'false')
  // the rows, their order and the numbers are the mail list's — what the screen showed before this change
  const mail = (await call(GARAM, 'GET', '/mining/suggestions')).body
  const status = { suggested: '추천', registered: '정식 등록됨', held: '보류' }
  await expect.poll(() => rowText(p)).toEqual(mail.map((m) => [status[m.status], m.name, m.steps.join(' → '), `${m.case_count}건`, 'mail']))
  await expect(total(p)).toHaveText('보이는 흐름 2개 · 사례 9건')
  await expect(chip(p, 'project')).toContainText('흐름 1 · 3건')
  await expect(p.locator('.askbox')).toContainText('금형 수리 일정 문의')
  await expect(p.getByText('프로젝트 건은 「프로세스」 탭의')).toHaveCount(0)
  await shot(p, 'f-map-02-mail-only-1280')
  // kept for this person: a reload keeps it off
  expect(await p.evaluate((u) => localStorage.getItem(`mining.sources.${u}`), GARAM.id)).toBe('["mail"]')
  await p.reload()
  await expect(rows(p)).toHaveCount(2, { timeout: 60_000 })
  await expect(chip(p, 'project')).toHaveAttribute('aria-pressed', 'false')
  await expect(rowOf(p, NAME)).toHaveCount(0)
  await shot(p, 'f-map-02-reloaded-1280')
  // the last one on stays on
  await chip(p, 'mail').click()
  await expect(chip(p, 'mail')).toHaveAttribute('aria-pressed', 'true')
  await expect(rows(p)).toHaveCount(2)
  // the project alone: the mail side's 확인 필요 goes with it, the numbers are the project's
  await chip(p, 'project').click()
  await chip(p, 'mail').click()
  await expect(chip(p, 'mail')).toHaveAttribute('aria-pressed', 'false')
  await expect(rows(p)).toHaveCount(1)
  await expect(rowOf(p, NAME)).toBeVisible()
  await expect(p.locator('.askbox')).toHaveCount(0)
  await expect(total(p)).toHaveText('보이는 흐름 1개 · 사례 3건')
  await shot(p, 'f-map-02-project-only-1280')
  // back to both (and the next test starts from both)
  await chip(p, 'mail').click()
  await expect(rows(p)).toHaveCount(3)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MAP-03 휴대폰 390 · 밤: 목록 · 필터 · 프로젝트 흐름이 옆으로 넘치지 않는다', async ({ browser }) => {
  const p = await open(browser, GARAM, PHONE, { theme: 'dark' })
  await p.goto('/mining')
  await expect(rows(p)).toHaveCount(3, { timeout: 60_000 })
  await expect(rowOf(p, NAME).locator('.src')).toBeVisible()
  // the long name is cut short, its 「새로 발견」 is not
  const tag = await rowOf(p, NAME).locator('.newtag').boundingBox()
  const name = await rowOf(p, NAME).locator('.nmt').boundingBox()
  expect(tag.width).toBeGreaterThan(40)
  expect(tag.x).toBeGreaterThanOrEqual(name.x + name.width - 1)
  await expect(total(p)).toHaveText('보이는 흐름 3개 · 사례 12건')
  await noSideScroll(p)
  await shot(p, 'f-map-03-list-390-dark')
  await rowOf(p, NAME).click()
  await expect(p.locator('[data-testid=mining-project-case]')).toHaveCount(3)
  await noSideScroll(p)
  await shot(p, 'f-map-03-flow-390-dark')
  // the note at the end does not ride over the cases (it is not sticky): the cases, then the note under them
  await p.locator('[data-testid=mining-project-case]').first().evaluate((e) => e.scrollIntoView({ block: 'start' }))
  const note = await p.locator('.decide.pnote').boundingBox()
  const last = await p.locator('[data-testid=mining-project-case]').last().boundingBox()
  expect(note.y).toBeGreaterThanOrEqual(last.y + last.height)
  await shot(p, 'f-map-03-cases-390-dark')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-MAP-05 메뉴에서 들어가기: 「프로세스」 탭 지도 제목 아래 「프로세스 마이닝 ›」(PC · 휴대폰)과 프로세스 목록 머리에서 — 구성원에게도 같은 문', async ({ browser }) => {
  // PC: the 「프로세스」 tab → the map → 「프로세스 마이닝 ›」 → the list, the tab stays lit
  const p = await open(browser, GARAM, DESK)
  await p.goto('/chat')
  await p.locator('[data-tab=routine]').first().click()
  await expect(p).toHaveURL(/\/process-map/)
  const link = p.getByTestId('onto-mining-link')
  await expect(link).toBeVisible({ timeout: 60_000 })
  await expect(link).toHaveText('프로세스 마이닝 ›')
  await shot(p, 'f-map-05-entry-1280')
  await link.click()
  await expect(p).toHaveURL(/\/mining$/)
  await expect(rows(p)).toHaveCount(3, { timeout: 60_000 })
  await expect(p.locator('[data-tab=routine]').first()).toHaveClass(/\bon\b/)
  await shot(p, 'f-map-05-entered-1280')
  // the process list's head — the 「프로세스」 tab of a company without a map
  await p.goto('/routines')
  const rl = p.getByTestId('routine-mining-link')
  await expect(rl).toBeVisible({ timeout: 60_000 })
  await expect(rl).toHaveText('프로세스 마이닝 →')
  await rl.click()
  await expect(p).toHaveURL(/\/mining$/)
  expect(p.errors).toEqual([])
  await p.context().close()
  // a phone: the same place under the map's title, one tap
  const m = await open(browser, GARAM, PHONE)
  await m.goto('/process-map')
  const ml = m.getByTestId('onto-mining-link')
  await expect(ml).toBeVisible({ timeout: 60_000 })
  const box = await ml.boundingBox()
  expect(box.x + box.width).toBeLessThanOrEqual(390)
  await shot(m, 'f-map-05-entry-390')
  await ml.tap()
  await expect(m).toHaveURL(/\/mining$/)
  await expect(rows(m)).toHaveCount(3, { timeout: 60_000 })
  expect(m.errors).toEqual([])
  await m.context().close()
  // a member (not an admin): the same doors
  const h = await open(browser, HAYUN, DESK)
  await h.goto('/process-map')
  const hl = h.getByTestId('onto-mining-link')
  await expect(hl).toBeVisible({ timeout: 60_000 })
  await shot(h, 'f-map-05-member-1280')
  await hl.click()
  await expect(h).toHaveURL(/\/mining$/)
  await expect(rows(h)).toHaveCount(3, { timeout: 60_000 })
  await h.goto('/routines')
  await expect(h.getByTestId('routine-mining-link')).toBeVisible({ timeout: 60_000 })
  expect(h.errors).toEqual([])
  await h.context().close()
})

test('F-MAP-04 구성원(관리자 아님): 같은 목록 · 필터를 보고 정하는 단추는 없다 — 남의 메일 건 · 프로젝트 건은 날짜 · 단계 수만', async ({ browser }) => {
  const [f] = (await call(GARAM, 'GET', '/mining/project-flows')).body
  const sg = (await call(GARAM, 'GET', '/mining/suggestions')).body.find((x) => x.name === MAIL[0].name)
  // deciding stays the admin's
  for (const u of [`/mining/suggestions/${sg.id}/register`, `/mining/suggestions/${sg.id}/hold`, '/mining/scan']) expect((await call(HAYUN, 'POST', u, {})).status).toBe(403)
  expect((await call(HAYUN, 'GET', '/mining/unclassified')).status).toBe(403)
  const p = await open(browser, HAYUN, DESK)
  await p.goto('/mining')
  await expect(rows(p)).toHaveCount(3, { timeout: 60_000 })
  await expect(total(p)).toHaveText('보이는 흐름 3개 · 사례 12건')
  await expect(p.getByTestId('mining-rescan')).toHaveCount(0)
  await expect(p.locator('.askbox')).toHaveCount(0)
  await expect(p.locator('.mv .first')).toHaveCount(0)
  await shot(p, 'f-map-04-member-list-1280')
  // a mail recommendation: her own case whole, another's the date and the steps' names
  await rowOf(p, MAIL[0].name).click()
  const mc = p.getByTestId('mining-mail-case')
  await expect(mc).toHaveCount(MAIL[0].cases, { timeout: 60_000 })
  await expect(mc.filter({ hasText: '거래처 1' })).toHaveCount(1)
  await expect(mc.filter({ hasText: `${MAIL[0].name} 요청 1` })).toHaveCount(1)
  await expect(p.locator('[data-testid=mining-mail-case][data-hidden="1"]')).toHaveCount(MAIL[0].cases - 1)
  await expect(p.locator('[data-testid=mining-mail-case][data-hidden="1"] .ch b').first()).toHaveText('다른 사람의 메일 건')
  expect(await p.locator('.mv').innerText()).not.toMatch(new RegExp(`거래처 [2-5]|${MAIL[0].name} 요청 [2-5]`))
  await expect(p.getByTestId('mining-member-note')).toBeVisible()
  await expect(p.getByTestId('mining-decide')).toHaveCount(0)
  await expect(p.locator('.dial')).toHaveCount(0)
  await shot(p, 'f-map-04-member-mail-1280', true)
  // a project flow: the same step cards; each case's steps and people are its owner's (윤가람's)
  await p.goto(`/mining/project/${encodeURIComponent(f.key)}`)
  await expect(p.locator('[data-testid=mining-project-case]')).toHaveCount(3, { timeout: 60_000 })
  await expect(p.locator('.flow .step .nm')).toHaveText(FLOW)
  await expect(p.locator('[data-testid=mining-project-case][data-hidden="1"]')).toHaveCount(3)
  await expect(p.locator('[data-testid=mining-project-case] .subj').first()).toHaveText('단계 6개 · 단계와 사람은 그 프로젝트 주인에게만 보여요')
  await expect(p.locator('[data-testid=mining-project-case] .dot')).toHaveCount(0)
  await shot(p, 'f-map-04-member-flow-1280', true)
  expect(p.errors).toEqual([])
  await p.context().close()
  // a phone, at night: the same list for a member
  const m = await open(browser, HAYUN, PHONE, { theme: 'dark' })
  await m.goto('/mining')
  await expect(rows(m)).toHaveCount(3, { timeout: 60_000 })
  await expect(m.getByTestId('mining-rescan')).toHaveCount(0)
  await noSideScroll(m)
  await shot(m, 'f-map-04-member-list-390-dark')
  expect(m.errors).toEqual([])
  await m.context().close()
})
