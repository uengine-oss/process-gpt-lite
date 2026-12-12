// 새 프로젝트의 「작업할 지식」에 스킬 · 업무 키트도 — 유형 아이콘 · 유형 고르기 (openspec/changes/project-start-pick-types — 스펙 knowledge-types
// 「새 프로젝트의 「작업할 지식」에서 지식 · 스킬 · 업무 키트를 고른다」, ADR design.md). 요청(2026-12-13 태블릿 녹화): 「프로젝트를 시작할 때 지식을
// 고르기가 나오는데 여기에 지금 보면 지식 유형만 나와있어요 … 스킬도 고를 수가 있고 … 워크키트도 선택을 할 수 있어야 돼요 여기에 뭐 이렇게 아이콘이
// 있든지 선택 버튼이 있든지」.
//   F-PSP-01 태블릿 가로 1280×800(터치): 정하윤의 「지식 고르기」 → 유형 고르기 「전체 · 지식 · 스킬 · 업무 키트」와 세 유형의 행(행마다 유형 아이콘) →
//            「스킬」 → 스킬만 → 「견적서-쓰기」(체크) + 지식 「가나정밀 견적 안내」(체크) → 「완료」 → 칩 둘 「· 참조」 → 보내면 프로젝트는 자기 프로젝트 지식에서 일하고 스킬 · 지식은 그
//            지식의 참조 자리(띠 「스킬 · 지식 · 참조는 읽기만」), 턴은 짧은 스킬 목록(이름 · 설명 · SKILL.md 자리)을 받고, 스킬에는 변형이 생기지 않는다(사용자 · PO 12-13)
//   F-PSP-02 휴대폰 390(밝은 · 밤): 김서연 — 정하윤의 비공개 스킬은 없고 구성원 공개 「회의록-정리」는 있다 → 「업무 키트」 → 키트 → 칩 「· 업무 키트로
//            시작」 → 업무 키트는 라디오(하나) + 스킬 「회의록-정리」 → 키트가 프로젝트 지식의 바탕으로 깔린다(작업 공간 없음), 유형 고르기가 넘치지 않음
//   F-PSP-03 PC 1280: 박도윤 — 보기 권한인 「회의록-정리」는 없고, 아무도 열지 않은 설치 스킬 「회사-발표」를 고르면 항목이 생기고 프로젝트 지식이 읽는다 ·
//            영어 화면(All · Knowledge · Skill · Work kit)
//   F-PSP-04 채팅의 「지식 붙이기」는 그대로 — 유형 고르기 · 스킬 없음
// 자기 스택(lib/localStack.js: 회사 project-start-pick-types 의 BFF + Vite — RT_PSP_PORTS=<BFF>,<Vite>,<모델 대역> 기본 8961,5361,59961 부터 빈 곳)을
// 띄우고 지운다. 모델 · deepagents 는 이 파일의 대역이다(제목 · 계획 · 라우터는 정해 둔 답, 프로젝트 턴은 「알겠어요」). 사람 · 회사는 지어낸
// 것(가나정밀 · 정하윤 · 김서연 · 박도윤).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run psp-e2e -- npx playwright test --project=feature tests/feature/project-start-pick-types.spec.js --workers=1
import { test, expect as expectAt } from '@playwright/test'
import { execFileSync } from 'node:child_process'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, waitFor, freePort, REPO } from '../../lib/localStack.js'

test.use({ channel: 'chromium' })
test.describe.configure({ mode: 'serial' })
const expect = expectAt.configure({ timeout: 15_000 })
const TENANT = 'project-start-pick-types'
const SHOTS = path.join(REPO, 'openspec/changes/project-start-pick-types/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 } }
const TABLET = { viewport: { width: 1280, height: 800 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true }
const NOWHERE = 'http://127.0.0.1:9'
const [API_FROM, WEB_FROM, FAKE_FROM] = String(process.env.RT_PSP_PORTS || '8961,5361,59961').split(',').map(Number)
const { PGPT_ROOT } = await import(path.join(REPO, 'server/lib/paths.js'))
const WORKSPACE = path.join(PGPT_ROOT, 'services/deepagents/workspace', TENANT)
const INSTALLED = path.join(PGPT_ROOT, 'services/deepagents/skills', TENANT)
const { batchBody } = await import(path.join(REPO, 'src/folderDrop.js'))

const MD = (name, desc) => `---\nname: ${name}\ndescription: ${desc}\n---\n# ${name}\n\n1. 고객 · 품목 · 수량을 확인해요.\n2. 양식.md 의 표로 써요.\n`
const QUOTE = '견적서-쓰기'
const MEETING = '회의록-정리'
const PITCH = '회사-발표'
const GUIDE = '가나정밀 견적 안내'
const KIT = '가나정밀 영업 키트'

// ---- the model stand-in: plan · router (DELEGATE) · odds (the last option) · titles ----
function answerLlm(b) {
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) {
    const options = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => m[1])
    const pick = options.at(-1) || 'A'
    return { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }, { token: options[0] || 'B', logprob: Math.log(0.05) }] }] } }] }
  }
  let content = b.response_format ? '{}' : 'OK'
  if (sys.startsWith('You read one agent skill')) content = JSON.stringify({ calls: [] })
  else if (/known_tasks/.test(all)) content = JSON.stringify({ items: [] })
  else if (sys.includes('what you understood and how the work will go')) content = JSON.stringify({ understood: '고른 스킬의 방법대로 견적서를 쓸게요.', steps: ['SKILL.md 읽기', '견적서 쓰기'], tier: 'light', certainty: 'sure' })
  else if (b.tools) content = 'DELEGATE'
  else if (/제목을|A title for|프로젝트 제목|project title/.test(sys)) content = '다라테크 견적'
  return { id: 'x', object: 'chat.completion', created: 0, model: b.model || 'stand-in', choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }
}
const agent = { bodies: [] }
function stub(req, res, raw) {
  let body = {}
  try { body = JSON.parse(raw || '{}') } catch { /* not json */ }
  if (/\/chat\/completions$/.test(req.url)) {
    const out = answerLlm(body)
    if (!body.stream) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(out)) }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', choices: [{ index: 0, delta: { role: 'assistant', content: out.choices[0].message.content }, finish_reason: null }] })}\n\n`)
    res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`)
    return res.end()
  }
  if (req.url.startsWith('/chat/stream')) {
    agent.bodies.push(body)
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: body.conversation_id || `psp-${Date.now().toString(36)}` })}\n\n`)
    res.write(`data: ${JSON.stringify({ type: 'token', content: '알겠어요.' })}\n\n`)
    res.write(`data: ${JSON.stringify({ type: 'done', content: '알겠어요.' })}\n\n`)
    return res.end()
  }
  res.writeHead(200, { 'content-type': 'application/json' })
  res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]')
}

let S, fake
let J, K, P            // 정하윤 · 김서연 · 박도윤
let quote, meeting, guide, kit
const enc = encodeURIComponent
const busy = (p) => { try { execFileSync('lsof', ['-nP', `-iTCP:${p}`, '-sTCP:LISTEN'], { stdio: 'ignore' }); return true } catch { return false } }
async function upload(who, slug, p, body) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/${slug}/files?path=${enc(p)}`, { method: 'POST', headers: { Authorization: `Bearer ${who.token}`, 'Content-Type': 'application/octet-stream' }, body })
  if (!r.ok) throw new Error(`upload ${p}: ${r.status} ${await r.text()}`)
}
const indexed = (id, n) => waitFor(async () => Number((await S.q('select count(*)::int n from pro_folder_files where folder_id=$1', [id]))[0].n) >= n, 60_000, `index of ${id}`)
const member = (owner, f, who, role) => S.api(owner.token, `/folders/${f.slug}/members`, { method: 'POST', body: { type: 'user', id: who.id, role } })
async function knowledge(who, name, files, extra = {}) {
  const f = await S.api(who.token, '/folders', { method: 'POST', body: { name, ...extra } })
  for (const [p, body] of Object.entries(files)) await upload(who, f.slug, p, body)
  await indexed(f.id, Object.keys(files).length)
  return f
}
// a skill made as one — the page's 「＋ 스킬 추가」 request (src/foldersApi.js skillImport): private, its author
async function importSkill(who, files) {
  const batch = Object.entries(files).map(([p, t]) => { const b = Buffer.from(t); return { path: p, size: b.length, file: new Blob([b]) } })
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/skills/import`, { method: 'POST', body: batchBody(batch, { needs: [] }), headers: { 'Content-Type': 'application/x-pgl-batch', Authorization: `Bearer ${who.token}` } })
  const j = await r.json().catch(() => ({}))
  if (!r.ok) throw new Error(`skill import: ${r.status} ${JSON.stringify(j)}`)
  return j
}
const bySkill = async (name) => (await S.q(`select * from pro_folders where tenant_id=$1 and kind='skill' and settings->>'skill_name'=$2`, [TENANT, name]))[0]
const linkOf = async (threadId) => (await S.q('select * from pro_thread_folders where thread_id=$1', [threadId]))[0]
const ownOf = async (threadId) => (await S.q('select f.* from pro_thread_folders l join pro_folders f on f.id=l.folder_id where l.thread_id=$1', [threadId]))[0]
const slotsOf = async (folderId) => (await S.q('select slot, source_folder_id::text as src from pro_folder_refs where folder_id=$1 order by created_at', [folderId])).map((r) => [r.slot, r.src])
const varsOf = async (folderId) => Number((await S.q('select count(*)::int n from pro_folder_variations where folder_id=$1', [folderId]))[0].n)
async function cleanTenant() {
  for (const u of await S.q('select id::text as id from users where tenant_id=$1', [TENANT]).catch(() => [])) {
    await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
    await S.q('delete from pro_thread_folders where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
    await S.q('delete from pro_threads where user_id=$1', [u.id]).catch(() => {})
    await S.q('delete from pro_actions where user_id=$1', [u.id]).catch(() => {})
  }
  const tables = (await S.q(`select c.table_name as t from information_schema.columns c join information_schema.tables t on t.table_name=c.table_name and t.table_schema=c.table_schema
                             where c.column_name='tenant_id' and c.table_schema='public' and t.table_type='BASE TABLE'`)).map((r) => r.t).filter((t) => t !== 'tenants')
  for (let pass = 0; pass < 3; pass++) for (const t of tables) await S.q(`delete from "${t}" where tenant_id=$1`, [TENANT]).catch(() => {})
  await S.q(`delete from storage.objects where bucket_id='files' and starts_with(name, $1)`, [`skills/${TENANT}/`]).catch(() => {})
  await S.q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  for (const d of [WORKSPACE, INSTALLED]) fs.rmSync(d, { recursive: true, force: true })
}

test.beforeAll(async () => {
  test.setTimeout(300_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const fakePort = freePort(FAKE_FROM, 10)
  if (!fakePort || busy(fakePort)) throw new Error('no free port for the model stand-in')
  fake = await new Promise((ok, no) => {
    const srv = http.createServer((req, res) => { let b = ''; req.on('data', (c) => { b += c }); req.on('end', () => stub(req, res, b)) })
    srv.once('error', no).listen(fakePort, '127.0.0.1', () => ok(srv))
  })
  S = await startStack({ tenant: TENANT, apiFrom: API_FROM, webFrom: WEB_FROM, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${fakePort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${fakePort}`, PRO_CONTEXT_ROUTER_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0',
    PRO_EMBED_URL: '', PRO_MEMENTO_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE } })
  console.log(`[project-start-pick-types] BFF ${S.apiPort} · web ${S.webPort}`)
  await cleanTenant()
  await S.q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  J = await S.person('pro-rt-psp-j@uengine.org', '정하윤')
  K = await S.person('pro-rt-psp-k@uengine.org', '김서연')
  P = await S.person('pro-rt-psp-p@uengine.org', '박도윤')
  for (const p of [J, K, P]) await S.join(p)
  // 정하윤's: a skill made as one (private), a knowledge whose type became a skill (구성원 공개 — 김서연 runner · 박도윤 viewer), a knowledge, a kit
  await importSkill(J, { 'SKILL.md': MD(QUOTE, '가나정밀 견적서를 회사 양식(양식.md)으로 써요'), '양식.md': '# 가나정밀 견적서\n\n| 품목 | 수량 | 단가 | 금액 |\n|---|---|---|---|\n' })
  quote = await bySkill(QUOTE)
  const m = await knowledge(J, `${MEETING} 자료`, { 'SKILL.md': MD(MEETING, '회의 메모를 가나정밀 회의록 양식으로 정리해요'), '양식.md': '# 회의록 양식\n\n- 일시\n- 참석자\n- 결정\n' })
  await member(J, m, K, 'runner')
  await member(J, m, P, 'viewer')
  await S.api(J.token, `/folders/${m.slug}/type`, { method: 'POST', body: { to: 'skill' } })
  meeting = await bySkill(MEETING)
  guide = await knowledge(J, GUIDE, { '견적 안내.md': '# 견적 안내\n\n- 납기는 3주예요.\n- 단가는 단가표를 따라요.\n' })
  kit = await knowledge(J, KIT, { '.claude/skills/견적서-정리/SKILL.md': MD('견적서-정리', '견적서를 회사 양식으로 정리해요'), '.claude/agents/견적-검토.md': '---\nname: 견적-검토\ndescription: 견적서의 단가와 납기를 검토해요\n---\n# 견적 검토\n', '양식/견적서.md': '# 견적서 양식\n' }, { type: 'kit' })
  for (const f of [guide, kit]) for (const who of [K, P]) await member(J, f, who, 'runner')
  // a company skill installed before anyone opened it — no item until it is picked
  fs.mkdirSync(path.join(INSTALLED, 'local', PITCH), { recursive: true })
  fs.writeFileSync(path.join(INSTALLED, 'local', PITCH, 'SKILL.md'), MD(PITCH, '가나정밀 발표 자료를 회사 슬라이드 양식으로 만들어요'))
  expect(quote?.kind).toBe('skill')
  expect(meeting?.settings?.from_knowledge).toBeTruthy()
  expect(await bySkill(PITCH)).toBeFalsy()
})
test.afterAll(async () => {
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    await cleanTenant().catch((e) => console.warn('[project-start-pick-types] clean', e.message))
    await S.stop()
  }
  if (fake) await new Promise((ok) => fake.close(ok))
})

async function open(browser, who, opts, { theme = 'light', lang = 'ko' } = {}) {
  await S.api(who.token, '/me/lang', { method: 'PUT', body: { lang } }).catch(() => {})
  const ctx = await browser.newContext({ ...opts, baseURL: S.web, locale: lang === 'en' ? 'en-US' : 'ko-KR' })
  await ctx.addInitScript(([s, th, lg]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', th)
    localStorage.setItem('pgl-lang', lg)
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(who.session), theme, lang])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  const go = p.goto.bind(p)
  p.goto = async (u, o) => { const r = await go(u, o); await expect(p.locator('html')).toHaveAttribute('data-theme', theme, { timeout: 20_000 }); return r }
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 2000)),
]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
const noSideways = async (p, where = '') => expect(await p.evaluate(() => Math.max(document.documentElement.scrollWidth, document.body.scrollWidth) - window.innerWidth), `sideways ${where}`).toBeLessThanOrEqual(1)
const picker = (p) => p.getByTestId('folder-picker')
const rowIn = (p, name) => picker(p).locator('[data-test="picker-row"]').filter({ has: p.locator('.nm', { hasText: new RegExp(`^${name}$`) }) })
const box = (p) => p.locator('.composer textarea').first()
const tap = async (loc, touch) => (touch ? loc.tap() : loc.click())
async function openPicker(p, touch = false) {
  await p.goto('/projects')
  await tap(p.getByTestId('project-folder-pick'), touch)
  await expect(picker(p)).toBeVisible()
  await expect(picker(p).locator('[data-test="picker-row"]').first()).toBeVisible()
}
// the types the rows show, in order (each row's own type and its icon's)
const rowTypes = (p) => picker(p).locator('[data-test="picker-row"]').evaluateAll((els) => els.map((e) => `${e.dataset.type}:${e.querySelector('.ric')?.className.replace(/.*kt-/, '')}`))
async function startWith(p, text, touch = false) {
  await box(p).fill(text)
  await box(p).press('Enter')
  await expect(p).toHaveURL(/\/projects\/[0-9a-f-]{36}$/, { timeout: 30_000 })
  return p.url().split('/').pop()
}

test('F-PSP-01 태블릿 가로: 유형 고르기와 유형 아이콘 → 「스킬」 → 처음부터 스킬인 「견적서-쓰기」와 지식을 여럿 골라 시작하면 프로젝트 지식이 참조로 읽는다(결과물은 프로젝트에)', async ({ browser }) => {
  const p = await open(browser, J, TABLET)
  await openPicker(p, true)
  // the type pick: 전체 · 지식 · 스킬 · 업무 키트 — 전체 first, chosen
  const types = picker(p).locator('[data-test="picker-types"]').locator('[role="radio"]')
  await expect(types).toHaveText(['전체', '지식', '스킬', '업무 키트'])
  await expect(picker(p).locator('[data-test="picker-type-all"]')).toHaveAttribute('aria-checked', 'true')
  // the three types in one list, each with its type's icon (지식 → 스킬 → 업무 키트)
  for (const [name, type] of [[GUIDE, 'knowledge'], [QUOTE, 'skill'], [MEETING, 'skill'], [PITCH, 'skill'], [KIT, 'kit']]) {
    await expect(rowIn(p, name), name).toHaveAttribute('data-type', type)
    await expect(rowIn(p, name).locator(`.ric.kt-${type}`), `${name} 아이콘`).toHaveCount(1)
  }
  await expect(rowIn(p, KIT).locator('[data-test="picker-template"]')).toHaveText('업무 키트')
  await expect(rowIn(p, QUOTE).locator('[data-test="picker-skill"]')).toHaveText('스킬')
  await expect(rowIn(p, QUOTE)).toContainText('내 스킬')
  await expect(rowIn(p, MEETING)).toContainText('구성원 공개')
  const order = (await rowTypes(p)).map((t) => t.split(':')[0])
  expect(order.indexOf('skill')).toBeGreaterThan(order.lastIndexOf('knowledge'))
  expect(order.indexOf('kit')).toBeGreaterThan(order.lastIndexOf('skill'))
  for (const t of await rowTypes(p)) { const [type, icon] = t.split(':'); expect(icon, t).toBe(type) }
  await shot(p, 'f-psp-01-all-tablet')
  // 「스킬」: skills only, 「＋ 새 지식」 not offered there
  await picker(p).locator('[data-test="picker-type-skill"]').tap()
  await expect(picker(p).locator('[data-test="picker-type-skill"]')).toHaveAttribute('aria-checked', 'true')
  expect(new Set((await rowTypes(p)).map((t) => t.split(':')[0]))).toEqual(new Set(['skill']))
  await expect(picker(p).locator('[data-test="picker-hint"]')).toContainText('지식 · 스킬은 여러 개 골라 참조로 읽어요')
  await shot(p, 'f-psp-01-skills-tablet')
  // 「업무 키트」 and 「지식」 each its own
  await picker(p).locator('[data-test="picker-type-kit"]').tap()
  await expect(picker(p).locator('[data-test="picker-row"]')).toHaveCount(1)
  await picker(p).locator('[data-test="picker-type-knowledge"]').tap()
  expect(new Set((await rowTypes(p)).map((t) => t.split(':')[0]))).toEqual(new Set(['knowledge']))
  await picker(p).locator('[data-test="picker-type-skill"]').tap()
  // knowledge · skills: any number, each a check — the list stays open
  await rowIn(p, QUOTE).tap()
  await expect(rowIn(p, QUOTE)).toHaveAttribute('aria-checked', 'true')
  await expect(rowIn(p, QUOTE)).toHaveAttribute('role', 'checkbox')
  await picker(p).locator('[data-test="picker-type-knowledge"]').tap()
  await rowIn(p, GUIDE).tap()
  await expect(picker(p).locator('[data-test="picker-count"]')).toHaveText('참조 2')
  await picker(p).locator('[data-test="picker-done"]').tap()
  await expect(picker(p)).toHaveCount(0)
  const chips = p.getByTestId('project-folder-chip')
  await expect(chips).toHaveCount(2)
  await expect(chips.nth(0)).toHaveAttribute('data-type', 'skill')
  await expect(chips.nth(0)).toContainText(QUOTE)
  await expect(chips.nth(0)).toContainText('· 참조')
  await expect(chips.nth(0).locator('.cic.kt-skill')).toHaveCount(1)
  await expect(chips.nth(1)).toHaveAttribute('data-type', 'knowledge')
  await expect(p.getByTestId('project-folder-pick')).toContainText('더 고르기')
  await shot(p, 'f-psp-01-chip-tablet')
  const id = await startWith(p, '다라테크 견적서 써 줘 — 도면 검토 2건', true)
  const bar = p.locator('[data-test="project-source-bar"]')
  await expect(bar).toContainText(QUOTE, { timeout: 30_000 })
  await expect(bar.locator('[data-test="project-source-type"]')).toHaveText(['스킬', '지식'])
  await expect(bar).toContainText('참조는 읽기만 · 결과물은 이 프로젝트에')
  // the project's own folder; the skill a reference slot of it — read only
  const l = await linkOf(id)
  expect(l.mode).toBe('project')
  expect(String(l.folder_id)).not.toBe(String(quote.id))
  expect((await ownOf(id))?.settings?.project).toBe(id)
  expect(await slotsOf(l.folder_id)).toEqual([[QUOTE, String(quote.id)], [GUIDE, String(guide.id)]])
  // the turn: in the project's folder, told the skill is how it works; nothing made of the skill
  // the turn gets the short index (name · description · where its SKILL.md is) and reads one when the work needs it
  await waitFor(async () => agent.bodies.some((b) => String(b.message || '').includes(`- '${QUOTE}': 가나정밀 견적서를 회사 양식(양식.md)으로 써요 — SKILL.md:`)), 30_000, 'skill index')
  expect(agent.bodies.some((b) => String(b.message || '').includes('[이 프로젝트가 고른 지식]'))).toBe(true)
  expect(await varsOf(quote.id)).toBe(0)
  await shot(p, 'f-psp-01-project-tablet')
  await noSideways(p, 'tablet')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PSP-02 휴대폰 390: 김서연의 목록(남의 비공개 스킬 없음 · 구성원 공개 스킬 있음) → 업무 키트 하나(바탕) + 스킬 참조로 시작', async ({ browser }) => {
  for (const theme of ['dark', 'light']) {
    const p = await open(browser, K, PHONE, { theme })
    await openPicker(p, true)
    await expect(rowIn(p, QUOTE)).toHaveCount(0)
    await expect(rowIn(p, MEETING)).toHaveAttribute('data-type', 'skill')
    await expect(rowIn(p, PITCH)).toHaveCount(1)
    // the type pick fits the phone: inside the picker, the page never sideways
    const pb = await picker(p).boundingBox()
    for (const t of ['all', 'knowledge', 'skill', 'kit']) {
      const b = await picker(p).locator(`[data-test="picker-type-${t}"]`).boundingBox()
      expect(b.x, t).toBeGreaterThanOrEqual(pb.x - 0.5)
      expect(b.x + b.width, t).toBeLessThanOrEqual(pb.x + pb.width + 0.5)
      expect(b.height, `${t} 누르기 높이`).toBeGreaterThanOrEqual(30)
    }
    await noSideways(p, `phone ${theme}`)
    await shot(p, `f-psp-02-all-phone-${theme}`)
    if (theme === 'dark') { await p.context().close(); continue }
    await picker(p).locator('[data-test="picker-type-kit"]').tap()
    await expect(rowIn(p, KIT)).toHaveAttribute('data-type', 'kit')
    await shot(p, 'f-psp-02-kits-phone')
    // a work kit: one — a radio; tapped again it is off, tapped once more on
    await rowIn(p, KIT).tap()
    await expect(rowIn(p, KIT)).toHaveAttribute('role', 'radio')
    await expect(rowIn(p, KIT)).toHaveAttribute('aria-checked', 'true')
    await rowIn(p, KIT).tap()
    await expect(rowIn(p, KIT)).toHaveAttribute('aria-checked', 'false')
    await rowIn(p, KIT).tap()
    await picker(p).locator('[data-test="picker-type-skill"]').tap()
    await rowIn(p, MEETING).tap()
    await expect(picker(p).locator('[data-test="picker-count"]')).toHaveText('업무 키트 1 · 참조 1')
    await picker(p).locator('[data-test="picker-done"]').tap()
    const chip = p.getByTestId('project-folder-chip').first()
    await expect(chip).toHaveAttribute('data-type', 'kit')
    await expect(chip).toContainText('· 바탕')
    await noSideways(p, 'phone chips')
    await shot(p, 'f-psp-02-chip-phone')
    const id = await startWith(p, '다라테크 4분기 제안 준비', true)
    const bar = p.locator('[data-test="project-source-bar"]')
    await expect(bar.locator('[data-test="project-kit-base"]')).toContainText(KIT, { timeout: 30_000 })
    await expect(bar.locator('[data-test="project-source-type"]')).toHaveText('스킬')
    await expect(p.locator('[data-test="project-workspace-bar"]')).toHaveCount(0)
    const l = await linkOf(id)
    // the kit laid down in the project's own folder (its files, its origin), the skill a reference; nothing made of the kit
    expect((await ownOf(id)).settings?.kit?.slug).toBe(kit.slug)
    await waitFor(async () => (await S.q('select 1 from pro_folder_files where folder_id=$1 and path=$2', [l.folder_id, '양식/견적서.md'])).length > 0, 30_000, 'kit files in the project')
    expect(await slotsOf(l.folder_id)).toEqual([[MEETING, String(meeting.id)]])
    expect(await varsOf(kit.id)).toBe(0)
    await shot(p, 'f-psp-02-project-phone')
    await noSideways(p, 'phone project')
    expect(p.errors).toEqual([])
    await p.context().close()
  }
})

test('F-PSP-03 PC 1280: 박도윤 — 보기 권한 스킬은 없고, 아무도 열지 않은 설치 스킬을 고르면 항목이 생겨 프로젝트 지식이 읽는다 · 영어 화면', async ({ browser }) => {
  const p = await open(browser, P, DESK)
  await openPicker(p)
  await expect(rowIn(p, MEETING)).toHaveCount(0)
  await expect(rowIn(p, QUOTE)).toHaveCount(0)
  await expect(rowIn(p, PITCH)).toContainText('전사 공유')
  await shot(p, 'f-psp-03-all-desk')
  await rowIn(p, PITCH).click()
  await picker(p).locator('[data-test="picker-done"]').click()
  const chip = p.getByTestId('project-folder-chip')
  await expect(chip).toContainText('· 참조')
  const made = await waitFor(() => bySkill(PITCH), 10_000, 'installed skill item')
  const id = await startWith(p, '4분기 실적 발표 자료 만들어 줘')
  const bar = p.locator('[data-test="project-source-bar"]')
  await expect(bar).toContainText(PITCH, { timeout: 30_000 })
  await expect(bar.locator('[data-test="project-source-type"]')).toHaveText('스킬')
  expect(await slotsOf((await linkOf(id)).folder_id)).toEqual([[PITCH, String(made.id)]])
  await shot(p, 'f-psp-03-project-desk')
  expect(p.errors).toEqual([])
  await p.context().close()
  // English: All · Knowledge · Skill · Work kit, and the chip's words
  const e = await open(browser, J, DESK, { lang: 'en' })
  await openPicker(e)
  await expect(picker(e).locator('[data-test="picker-types"]').locator('[role="radio"]')).toHaveText(['All', 'Knowledge', 'Skill', 'Work kit'])
  await picker(e).locator('[data-test="picker-type-skill"]').click()
  await rowIn(e, QUOTE).click()
  await picker(e).locator('[data-test="picker-done"]').click()
  await expect(e.getByTestId('project-folder-chip')).toContainText('reference')
  await shot(e, 'f-psp-03-chip-desk-en')
  await S.api(J.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {})
  expect(e.errors).toEqual([])
  await e.context().close()
})

test('F-PSP-04 채팅의 「지식 붙이기」는 그대로 — 유형 고르기 · 스킬 없음', async ({ browser }) => {
  const p = await open(browser, J, DESK)
  await p.goto('/chat')
  await p.getByTestId('composer-plus').click()
  await p.getByTestId('plus-folder').click()
  await expect(picker(p)).toBeVisible()
  await expect(picker(p).locator('[data-test="picker-row"]').first()).toBeVisible()
  await expect(picker(p).locator('[data-test="picker-types"]')).toHaveCount(0)
  await expect(picker(p).locator('[data-test="picker-row"][data-type="skill"]')).toHaveCount(0)
  await expect(rowIn(p, GUIDE)).toHaveAttribute('data-type', 'knowledge')
  await expect(rowIn(p, KIT)).toHaveAttribute('data-type', 'kit')
  await shot(p, 'f-psp-04-chat-attach-desk')
  expect(p.errors).toEqual([])
  await p.context().close()
})
