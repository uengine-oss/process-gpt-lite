// 프로젝트에서 맡기고 · 스스로 가져가 하고 · 병합한 일이 기존 마이닝으로 「프로세스」 탭의 「새로 발견」이 된다(change openspec/changes/project-process-preview,
// 피드백 12-07 08:20 — 「프로젝트에서의 위임행위나 자발적으로 가져가서 처리하는 흐름이 그냥 기존 프로세스 탭에서 그냥 마이닝 할 대상으로 주어져서 새롭게
// 식별된 프로세스로 제안되는 방법이 좋겠음」). 서버 lib/projectForks.js → lib/projectMining.js recordFork · recordTurn → handover_events →
// lib/ontology/build.js(관리자의 「다시 셈하기」) → 화면 views/ProcessMapView.vue(「새로 발견」). 이 change 가 더한 화면 · 경로 · 테이블은 없다.
//   F-PFV-01 세 프로젝트에서 같은 일: 주인(한서윤 · 영업 팀장)이 방에서 「견적서 초안은 … 님이 맡아 주세요」 → 참여자(문태오 · 견적 담당, 윤하람 · 설계 담당)가
//            그 말에서 포크 → 하위 방에서 「견적서 만들어 줘」(AI가 작업본에 견적서) → 병합 요청 → 주인이 병합. 건마다 handover_events 에 차례로
//            작업 맡기기(주인) · 작업 가져가기(참여자) · 그 사람의 에이전트 단계 · 병합 요청(참여자) · 병합(주인)
//   F-PFV-02 PC 1280: 주인(관리자)이 「프로세스」 탭 → 「다시 셈하기」 → 「새로 발견 1 ›」 · 모델이 지은 이름의 칩에 「새로 발견」 · 출처 줄 「프로젝트 3건」 →
//            흐름에 맡기기 → 가져가기 → 작업 → 병합 요청 → 병합, 단계의 담당은 그 일을 한 사람들의 역할
//   F-PFV-03 휴대폰 390 · 밤: 같은 「새로 발견」이 옆으로 넘치지 않는다 · 참여자(관리자 아님)도 프로세스 탭에서 본다
// 자기 스택(lib/localStack.js: 회사 pfv-ui 의 BFF + Vite — 8790~8799 · 5190~5199 의 빈 곳, 회사 그래프는 메모리 대역 graph: true)을 띄우고 지운다.
// 가짜 모델 · 가짜 deepagents 는 이 파일이 빈 포트에 띄운다(project-fork-thread.spec.js 와 같은 방법). 사람 · 회사는 지어낸 것이다(한서윤 · 문태오 · 윤하람,
// 바다상사).
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-process-preview.spec.js
import { test, expect as baseExpect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial', timeout: 600_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
const SHOTS = path.join(REPO, 'openspec/specs/project-room/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'pfv-ui'
const NAME = '견적 작업 맡기기 · 병합'
const FLOW = ['작업 맡기기', '작업 가져가기', '단가표 확인', '견적서 초안 작성', '병합 요청', '병합']
const { PGPT_ROOT } = await import(path.join(REPO, 'server/lib/paths.js'))
const WORKSPACE = path.join(PGPT_ROOT, 'services/deepagents/workspace', TENANT)

// ---- the fake model ----
// the front plan: 「견적서 만들어」 is work of two steps, anything else a light answer; the end check: every step done; the router: DELEGATE;
// mining: names in words (the made-up people · company are names), step names as they are, the process's name
const NAMED = /한서윤|문태오|윤하람|바다상사/
const mining = []
function answerLlm(b) {
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const sys = String(b.messages?.[0]?.content || '')
  const user = (b.messages || []).filter((m) => m.role === 'user').map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  if (b.logprobs) {
    const options = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => ({ letter: m[1], label: m[2] }))
    const pick = (options.at(-1) || { letter: 'A' }).letter
    const other = options.find((o) => o.letter !== pick)?.letter || 'Z'
    return { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.88), top_logprobs: [{ token: pick, logprob: Math.log(0.88) }, { token: other, logprob: Math.log(0.12) }] }] } }] }
  }
  let input = null
  try { input = JSON.parse(user) } catch { /* not JSON */ }
  let content = b.response_format ? '{}' : 'OK'
  if (sys.includes('what you understood and how the work will go')) {
    content = /견적서 만들어/.test(user) ? JSON.stringify({ understood: '단가표를 보고 견적서 초안을 만드는 일로 이해했어요.', steps: ['단가표 확인', '견적서 초안 작성'], tier: 'standard', certainty: 'sure' })
      : JSON.stringify({ understood: '알려 주신 내용을 확인했어요.', steps: ['확인'], tier: 'light', certainty: 'sure' })
  } else if (sys.includes("You watch an assistant's work")) {
    // (each step done — a reading of more steps than the plan has keeps the plan's own)
    content = JSON.stringify({ off: false, step: 0, kind: 'none', what: '', question: '', options: [], confidence: 0.1, steps: Array.from({ length: 6 }, (_, i) => ({ n: i + 1, state: 'done' })) })
  } else if (input?.ask === 'names') {
    mining.push(user)
    content = JSON.stringify({ names: input.items.map(({ i, text }) => { const m = String(text).match(NAMED); return { i, p: m ? 0.95 : 0.05, name: m ? m[0] : '' } }) })
  } else if (Array.isArray(input?.items)) {
    mining.push(user)
    content = JSON.stringify({ items: input.items.map((x) => ({ i: x.i, task: String(x.text).slice(0, 30), act: 'notify' })) })
  } else if (Array.isArray(input?.steps) && input && 'starts_with' in input) {
    mining.push(user)
    content = JSON.stringify({ name: NAME, summary: '주인이 맡긴 견적 작업을 참여자가 작업본에서 하고 병합 요청하면, 주인이 병합하는 흐름이에요.' })
  } else if (b.tools) content = 'DELEGATE'
  return { choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }
}

// ---- the fake deepagents: 「견적서 만들어」 writes 견적서.md in the turn's working folder (the fork's working copy) and leaves it in the room's storage ----
let admin
const SAFE = /^[A-Za-z0-9_/!\-.*'() &$@=;:+,?]*$/
const seg = (s) => (SAFE.test(s) && !s.startsWith('__u8__') ? s : `__u8__${Buffer.from(s, 'utf8').toString('base64url')}`)
const seedKey = (rel) => (rel.includes('/') ? `__u8__${Buffer.from(rel, 'utf8').toString('base64url')}` : seg(rel))
const walk = (root, sub = '') => fs.readdirSync(path.join(root, sub), { withFileTypes: true }).flatMap((e) => (e.name === '.git' ? [] : e.isDirectory() ? walk(root, sub ? `${sub}/${e.name}` : e.name) : [sub ? `${sub}/${e.name}` : e.name]))
async function uploadRoom(container, local) {
  admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin
  const m = /^\/workspace\/\.bpmn\/([^/]+)\/(.*)$/.exec(container)
  const prefix = `skills/${TENANT}/${m[1]}/${m[2].split('/').map(seg).join('/')}`
  for (const rel of walk(local)) await admin.storage.from('files').upload(`${prefix}/${seedKey(rel)}`, fs.readFileSync(path.join(local, rel)), { upsert: true, contentType: 'application/octet-stream' })
}
async function runAgent(body, res) {
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const conv = body.conversation_id || `pfv-${Date.now().toString(36)}`
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  const msg = String(body.message || '')
  const container = /(\/workspace\/\.bpmn\/[^\s'"]+\/folders\/[^\s'")]+)/.exec(msg)?.[1]
  const local = container && path.join(WORKSPACE, container.slice('/workspace/'.length))
  let answer = '알겠어요.'
  if (local && msg.split('\n')[0].includes('견적서 만들어')) {
    say({ type: 'tool_start', tool: 'write_file', input: { file_path: container } })
    fs.mkdirSync(local, { recursive: true })
    fs.writeFileSync(path.join(local, '견적서.md'), '# 견적서 (초안)\n\n| 항목 | 금액 |\n|---|---|\n| 설계 2주 | 800만 원 |\n| 시공 관리 | 400만 원 |\n')
    await uploadRoom(container, local)
    say({ type: 'tool_end', tool: 'write_file', output: 'ok' })
    answer = '단가표를 보고 견적서 초안을 작업본에 담았어요 — 「견적서.md」.'
  }
  say({ type: 'token', content: answer })
  say({ type: 'done', content: answer })
  res.end()
}

let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let S, SEO, TAEO, HARAM
const projects = []
async function call(who, method, p, body) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method, headers: { Authorization: `Bearer ${who.token}`, ...(body ? { 'Content-Type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined })
  const t = await r.text()
  let j = t
  try { j = JSON.parse(t) } catch { /* text or a stream */ }
  return { status: r.status, body: j }
}
const rowsOf = (tid) => S.q(`select from_user_id, from_user_name, from_is_agent, activity_label, artifact_refs from handover_events where tenant_id=$1 and case_id=$2 order by occurred_at`,
  [TENANT, `project:${tid}`])

test.beforeAll(async () => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const port = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (/\/chat\/completions$/.test(req.url)) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(answerLlm(b))) }
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    runAgent(b, res).catch((e) => { console.warn('[fake agent]', e.message); res.end() })
  }))
  S = await startStack({ tenant: TENANT, apiFrom: 8790, webFrom: 5190, graph: true, graphPort: 9146, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${port}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${port}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
    PRO_MINER_URL: NOWHERE, PRO_FAKE_GRAPH_VALID_READS: '1',
  } })
  if (S.apiPort > 8799 || S.webPort > 5199) throw new Error(`no free port in 8790~8799 · 5190~5199 (got ${S.apiPort} · ${S.webPort})`)
  console.log(`[project-process-preview] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  SEO = await again(() => S.person(`pro-pfv-${TENANT}-owner@uengine.org`, '한서윤'))
  TAEO = await again(() => S.person(`pro-pfv-${TENANT}-taeo@uengine.org`, '문태오'))
  HARAM = await again(() => S.person(`pro-pfv-${TENANT}-haram@uengine.org`, '윤하람'))
  for (const p of [SEO, TAEO, HARAM]) await again(() => S.join(p))
  // the company: the owner runs the map (관리자), each person's role (설정 › 팀 · 역할)
  await S.q('update users set is_admin=true where id=$1', [SEO.id])
  for (const [p, role] of [[SEO, '영업 팀장'], [TAEO, '견적 담당'], [HARAM, '설계 담당']]) {
    await S.q(`insert into pro_role_assignments(tenant_id,proc_def_id,role,user_id,updated_by) values ($1,'*',$2,$3,$3) on conflict (tenant_id,proc_def_id,role) do update set user_id=excluded.user_id`, [TENANT, role, p.id])
  }
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (!S) return
  fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
  fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
  const keys = (await S.q(`select name from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`skills/${TENANT}/`]).catch(() => [])).map((r) => r.name)
  if (keys.length) { admin ||= (await import(path.join(REPO, 'server/lib/supa.js'))).admin; await admin.storage.from('files').remove(keys).catch(() => {}) }
  fs.rmSync(WORKSPACE, { recursive: true, force: true })
  for (const t of ['handover_events', 'pro_onto_labels', 'pro_onto_jobs', 'pro_corrections', 'pro_role_assignments']) await S.q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
  for (const p of [SEO, TAEO, HARAM].filter(Boolean)) {
    for (const f of await S.q(`select id, repo_path from pro_folders where tenant_id=$1 and settings->>'project' in (select id::text from pro_threads where user_id=$2)`, [TENANT, p.id]).catch(() => [])) {
      await S.q('delete from pro_folders where id=$1', [f.id]).catch(() => {})
      fs.rmSync(f.repo_path, { recursive: true, force: true })
    }
    await S.q('delete from pro_threads where user_id=$1', [p.id]).catch(() => {})
    await S.q(`delete from context_threads where tenant_id=$1 and (user_id=$2 or user_id like $3)`, [TENANT, p.id, `${p.id}/project/%`]).catch(() => {})
    await S.q('delete from pro_profile where user_id=$1', [p.id]).catch(() => {})
  }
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
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(300); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
const chip = (p, name) => p.locator('[data-testid=onto-proc-chip]', { hasText: name })

// one project's round, all through the server's own routes: the owner's words → the person forks from them → 「견적서 만들어 줘」 in the sub-room →
// 「병합 요청」 → the owner's 「병합」
async function round(title, taker) {
  const prj = (await call(SEO, 'POST', '/threads', { text: title })).body
  projects.push(prj)
  for (const m of [TAEO, HARAM]) await S.q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [prj.id, m.id, SEO.id, TENANT])
  const said = await call(SEO, 'POST', `/threads/${prj.id}/messages`, { text: `견적서 초안은 ${taker.name} 님이 맡아 주세요` })
  expect(said.status).toBe(200)
  const [asked] = await S.q(`select id::text as id from pro_messages where thread_id=$1 and role='user' order by created_at desc limit 1`, [prj.id])
  const f = await call(taker, 'POST', `/threads/${prj.id}/forks`, { from: asked.id, title: '견적 작업', key: `k-${prj.id}` })
  expect(f.status, JSON.stringify(f.body)).toBe(200)
  const work = await call(taker, 'POST', `/threads/${prj.id}/messages`, { text: '단가표 보고 견적서 만들어 줘', conversation: { id: f.body.conv } })
  expect(work.status).toBe(200)
  await expect.poll(async () => (await call(taker, 'POST', `/threads/${prj.id}/forks/${f.body.id}/request`, {})).status, { timeout: 60_000, intervals: [1000, 2000] }).toBe(200)
  const m = await call(SEO, 'POST', `/threads/${prj.id}/forks/${f.body.id}/merge`)
  expect(m.status, JSON.stringify(m.body)).toBe(200)
  expect(m.body.status).toBe('merged')
  await expect.poll(async () => (await rowsOf(prj.id)).map((r) => r.activity_label), { timeout: 90_000, intervals: [500, 1000, 2000] }).toEqual(FLOW)
  return { prj, fork: f.body }
}

test('F-PFV-01 세 프로젝트에서 맡김 → 포크 → 작업본에서 AI 일 → 병합 요청 → 병합: 건마다 차례로, 한 사람 · 그 사람의 에이전트', async () => {
  await round('바다상사 매장 견적', TAEO)
  await round('바다상사 2호점 견적', HARAM)
  await round('바다상사 3호점 견적', TAEO)
  const rows = await rowsOf(projects[1].id)
  expect(rows.map((r) => [r.activity_label, r.from_user_name, r.from_is_agent])).toEqual([
    ['작업 맡기기', '한서윤', false], ['작업 가져가기', '윤하람', false], ['단가표 확인', '윤하람님의 에이전트', true], ['견적서 초안 작성', '윤하람님의 에이전트', true],
    ['병합 요청', '윤하람', false], ['병합', '한서윤', false]])
  expect(rows.map((r) => r.artifact_refs.find((x) => x.type === 'origin')?.kind)).toEqual(['fork', 'fork', 'step', 'step', 'fork', 'fork'])
  // the shared table holds step names and people only — no project title, no words of the request, no file content
  expect(JSON.stringify(rows)).not.toMatch(/바다상사|맡아 주세요|견적 작업|800만/)
  expect(mining.join('\n')).not.toMatch(/맡아 주세요|800만|견적 작업/)
})

test('F-PFV-02 PC: 관리자가 「프로세스」 탭에서 「다시 셈하기」 → 「새로 발견」 — 맡기기 → 가져가기 → 작업 → 병합 요청 → 병합, 담당은 한 사람들의 역할', async ({ browser }) => {
  const p = await open(browser, SEO, DESK)
  await p.goto('/')
  await p.getByRole('button', { name: '프로세스' }).first().click()
  // (「프로세스」 opens the process boards — change process-board-first-workitem-view; the map is the link on them)
  await expect(p).toHaveURL(/\/boards$/)
  await p.getByTestId('board-hub-map').click()
  await expect(p).toHaveURL(/\/process-map/)
  const go = p.locator('button.hbtn', { hasText: '다시 셈하기' })
  await expect(go).toBeVisible({ timeout: 60_000 })
  await shot(p, 'f-pfv-02-before-1280')
  await go.click()
  const head = p.locator('[data-testid=onto-new-found]')
  await expect(head).toBeVisible({ timeout: 180_000 })
  await expect(head).toHaveText('새로 발견 1 ›')
  const c = chip(p, NAME)
  await expect(c).toBeVisible()
  await expect(c.locator('[data-testid=onto-proc-new]')).toHaveText('새로 발견')
  await expect(p.locator('.src')).toContainText('프로젝트 3건')
  await shot(p, 'f-pfv-02-found-1280')
  await head.click()
  await expect(c).toHaveClass(/\bon\b/)
  // (a long step name wraps inside its box: the words are read without the spaces)
  const flat = async () => (await p.locator('body').innerText()).replace(/\s+/g, '')
  await expect.poll(async () => { const all = await flat(); return FLOW.filter((t) => !all.includes(t.replace(/\s+/g, ''))) }).toEqual([])
  for (const r of ['영업 팀장', '견적 담당', '에이전트']) await expect(p.getByText(r, { exact: true }).first()).toBeVisible()
  await shot(p, 'f-pfv-02-flow-1280')
  // the map's graph: the process is a suggestion (관리자가 채택하기 전), its steps' roles are the performers'
  const g = await S.graph.snapshot()
  const proc = g.nodes.Process.find((x) => x.name === NAME)
  expect(proc.status).toBe('suggested')
  expect(FLOW.every((t) => proc.tasks.includes(t))).toBe(true)
  const role = (k) => g.nodes.Task.find((t) => t.key === k)?.role
  expect(FLOW.map(role)).toEqual(['영업 팀장', '견적 담당', '에이전트', '에이전트', '견적 담당', '영업 팀장'])
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PFV-03 휴대폰 390 · 밤: 참여자(관리자 아님)도 「프로세스」 탭에서 같은 「새로 발견」 — 옆으로 넘치지 않는다', async ({ browser }) => {
  const p = await open(browser, TAEO, PHONE, { theme: 'dark' })
  await p.goto('/process-map')
  const head = p.locator('[data-testid=onto-new-found]')
  await expect(head).toBeVisible({ timeout: 60_000 })
  await expect(chip(p, NAME).locator('[data-testid=onto-proc-new]')).toBeVisible()
  await noSideScroll(p)
  await shot(p, 'f-pfv-03-found-390-dark')
  await head.click()
  await expect.poll(async () => (await p.locator('body').innerText()).replace(/\s+/g, '')).toContain('작업가져가기')
  await noSideScroll(p)
  await shot(p, 'f-pfv-03-flow-390-dark')
  expect(p.errors).toEqual([])
  await p.context().close()
})
