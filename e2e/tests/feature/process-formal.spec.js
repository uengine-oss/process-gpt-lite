// 정식 프로세스 — 지도 · BPMN 두 보기, 레인(역할)마다 에이전트 우선순위 · 템플릿 폴더, 단계의 체크포인트(완료 기준), 시뮬레이션, 채택 전 점검,
// 새 프로세스 패널(문서 첨부), Classic 정의 옮기기(녹화 rec-1815 2026-11-29: 「클래식에서 라이트로 넘어올 때는 기존의 프로세스들을 마이그레이션 할
// 수 있는 기능이 있어야 합니다」 · 「BPMN으로 보기가 아예 있는 게 낫겠지. 위에 상단에.」 · 「클로드 코드를 쓸 건지 코덱스가 될 건지, 우리가 설정을
// 여기서 곧바로 할 수 있어야 해」 · 「Definition of done이 있어야 하는데」 · 「시뮬레이션 해볼 수 있는 기능」).
// 스펙 openspec/specs/process-map-formal (e2e/README.md 의 표) · 단위 server/test/ontology-{lanes,classic,simulate,procbpmn,formalview}.test.js.
//   F-PO-24 BPMN 탭 · 레인 배지 · 읽히는 단계 이름 · 보기만 해서는 정의가 늘지 않음
//   F-PO-25 레인 시트(AI 초안 먼저 · Claude Code → Codex → 업무 에이전트 · 템플릿 폴더 · 프로세스 전체 폴더) 저장 → 지도 보기의 단계 패널에도
//   F-PO-26 단계 패널 순서(일하는 방법 → 고정 → 양식 → 체크포인트(완료 기준 — 목록 하나) → 접힌 흐름 정보 → 접힌 원문) · 체크포인트 저장 · 접힘 기억
//   F-PO-34 사람 단계: Classic 처럼 체크포인트를 모두 체크해야 낸다(화면이 막고 서버는 막지 않음) · 초안이 채운 것은 처음부터 체크(2026-11-30
//   「체크 포인트와 던의 자료 구조가 … 그냥 하나로 가도 될 것 같은데」, docs/process-interop/design.md §4.1 · PI-05)
//   F-PO-27 시뮬레이션: 금액에 따라 길이 갈림 · 담당자 컴퓨터가 꺼지면 다음 순위 · 아무것도 쓰지 않음
//   F-PO-28 채택 전 점검(경고 · 확인) → 자동으로 → 결정 원장에 까닭 · 경고 수
//   F-PO-29 새 프로세스 패널(왼쪽 넓은 패널) — 문서를 붙이면 그 절차가 재료로, 미리 보기 → 적용
//   F-PO-30 Classic 정의 옮기기: 미리 보기(잃는 것) → 적용, 두 번 옮겨도 프로세스 하나
//   F-PO-31 휴대폰 390: BPMN 탭은 레인 목록, 레인 시트 · 단계 패널은 화면 전체, 가로 넘침 없음
//   (검토 반영 · PR #161) F-PO-25b 프로세스 안의 레인 시트는 「이 프로세스」로 시작 · 회사 기본은 고르고 확인해야 · 기다리기는 분을 적어야 · 「사람」은
//   에이전트 없이 · F-PO-26b 단계 패널의 「누가」는 실제로 돌 것(레인이 정하면 레인에서) · F-PO-28a 「운영 › 단계」의 올리기 단추도 채택 전 점검을 거침 ·
//   F-PO-30b 정의가 바뀐 것을 다시 고르면 지금 정의대로 다시 옮기고, 정의마다의 결과(다시 옮김 · 찾지 못함)를 보이며 옮긴 것만 센다
//   (검토 2회차) F-PO-28 에 채택 전 점검은 시뮬레이션의 입력 없이 서버와 같은 몸 · 서버가 409 면 다시 점검하고 확인을 비움
//   F-PO-33 병목 보기를 BPMN 위에(2026-11-30 「지금 라이트 버전에 만들어 놓은 기존 BPMN 위에다가 뿌리던 병목 그 표시 방법하고 에이전트의 그 뭐 구간
//   분석하고 … 다 연동이 되면 좋겠어요」): 건 · 할 일을 넣고 병목 보기 → BPMN — 병목 칠 · 꼬리표 · 굵은 흔한 길 · 범례 · 에이전트 구간, 지도 ↔ BPMN 에서
//   패널은 그대로(다시 읽지 않음), 단계를 누르면 단계 패널, 고쳐 보기의 「→」, 시뮬레이션이 칠하는 동안은 시뮬레이션 · 닫으면 돌아옴, 휴대폰은 단계 단추마다
//   F-PO-38 병목 보기의 열은 개선 화면의 열지도처럼 등고선 같은 색 띠(2026-12-04 「기존의 히트맵은 등고선 같은 색상 스타일이었는데.. 그게 좀더
//   멋있었어..」): 지도 · BPMN 탭 · 휴대폰 단계 단추가 같은 색 함수(lib/heatGlow.js) — 병목만 빨간 가운데, 띠는 상자 아래 · 상자는 비쳐 보임(화면 픽셀)
//   F-PO-36 휴대폰 가로(915×412): 지도 · BPMN 화면이 아래로 스크롤되어 지도 칸이 화면 가득 — 큰 창은 그대로 한 화면(2026-12-01 08:45 녹화)
//   F-PO-37 휴대폰 가로(915×412 · 844×390 · 주소 창이 보이는 915×340)의 BPMN 설정: 그림 전체 + 레인 목록, 손가락으로 밀어 맨 아래 레인 · 마지막 단계의
//   설정을 열고 단계 패널 · 레인 시트 · 시뮬레이션 · 채택 전 점검 · 전체 화면의 레인 시트를 마지막 단추까지(2026-12-03 「가로 모드에서 bpmn 설정시에는
//   여전히 스크롤 안됨」)
//   (검토 반영) F-PO-37b 돌려도 배치는 한 번만 바뀐다(세로 412×915 → 가로 915×412 → 큰 창, 손가락) · 화면 키보드가 올라온 동안은 그대로(태블릿 1280×800 →
//   1280×500) · 마우스로 쓰는 낮은 창(1280×540)은 데스크톱 배치
// 자기 스택을 띄운다(lib/localStack.js — 실제 BFF(테넌트 pf-formal-e2e, PRO_BACKGROUND=0) + 로컬 Supabase + Vite, BFF :9141 · 웹 :5541). 로컬에는
// Ontological 이 없어 회사 그래프만 BFF 안의 대역(server/test/fixtures/graphBoot.mjs, 제어 문 :9146)이고, 모델은 대역(:9147 — 문서 읽기에
// 정해 둔 절차를 돌려준다)이다. 회사 · 사람은 지어낸 것(한빛정밀(주): 김도현 관리자 · 정하윤 영업 · 오세린 재무 · 문태경 대표).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run pf-d -- npx playwright test --project=feature tests/feature/process-formal.spec.js
// 찍은 화면: openspec/specs/process-map-formal/e2e/results/
import { test, expect } from '@playwright/test'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import { startStack, waitFor, REPO } from '../../lib/localStack.js'
import { QUOTE_DEF } from '../../../server/test/fixtures/classicQuote.mjs'

test.use({ channel: 'chromium' })
test.describe.configure({ mode: 'serial' })

const TENANT = 'pf-formal-e2e'
const SHOTS = path.join(REPO, 'openspec/specs/process-map-formal/e2e/results')
const WIDE = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const MODEL_PORT = 9147
const DEF = 'hanbit_quote'
const DEF2 = 'hanbit_delivery'
// a second Classic definition (납품 검수) — F-PO-30 moves it through the screen
const DELIVERY_DEF = () => ({
  processDefinitionId: DEF2, processDefinitionName: '납품 검수', description: '납품된 부품을 검수하고 대금을 지급해요',
  roles: [{ name: '품질', endpoint: '', resolutionRule: '' }, { name: '재무', endpoint: '', resolutionRule: '' }],
  events: [{ id: 'start', name: '납품 도착', type: 'startEvent' }, { id: 'end', name: '끝', type: 'endEvent' }],
  gateways: [],
  activities: [
    { id: 'inspect', name: '입고 검사', role: '품질', type: 'userTask', agentMode: 'none', description: '수량 · 외관을 확인해요.', tool: 'formHandler:hanbit_delivery_inspect_form' },
    { id: 'report', name: '검사 성적서 작성', role: '품질', type: 'userTask', agentMode: 'draft', description: '측정값으로 성적서를 채워요.' },
    { id: 'pay', name: '대금 지급', role: '재무', type: 'userTask', agentMode: 'none' },
  ],
  sequences: [
    { id: 's1', source: 'start', target: 'inspect' }, { id: 's2', source: 'inspect', target: 'report' },
    { id: 's3', source: 'report', target: 'pay' }, { id: 's4', source: 'pay', target: 'end' },
  ],
})
// what the model stand-in reads out of 「출장비 정산 규정」 (PDF2BPMN's entities — the document reader's own format)
const DOC_NAME = '출장비 정산 규정.txt'
const DOC_TEXT = '출장비 정산 규정\n1. 출장자는 출장을 마치면 3일 안에 출장비 정산서를 작성한다.\n2. 팀장은 정산서와 영수증을 확인한다.\n3. 재무는 확인된 정산서로 출장비를 지급한다.\n'
const TRAVEL = {
  processes: [{ name: '출장비 정산', description: '출장을 마친 뒤 경비를 정산해요' }],
  tasks: [{ name: '출장비 정산서 작성', order: 1, description: '출장 3일 안에 작성' }, { name: '정산서 확인', order: 2, description: '영수증과 함께 확인' }, { name: '출장비 지급', order: 3 }],
  roles: [{ name: '출장자' }, { name: '팀장' }, { name: '재무' }],
  gateways: [], events: [], decisions: [], rules: [], skills: [],
  task_role_mappings: [{ task_name: '출장비 정산서 작성', role_name: '출장자' }, { task_name: '정산서 확인', role_name: '팀장' }, { task_name: '출장비 지급', role_name: '재무' }],
  task_process_mappings: ['출장비 정산서 작성', '정산서 확인', '출장비 지급'].map((t) => ({ task_name: t, process_name: '출장비 정산' })),
  role_skill_mappings: [],
  sequence_flows: [{ from_task: '출장비 정산서 작성', to_task: '정산서 확인' }, { from_task: '정산서 확인', to_task: '출장비 지급' }],
}

// ---------- the model stand-in (OpenAI chat completions): the document reader's prompt gets TRAVEL, naming gets nothing ----------
let model = null
const asked = []
function startModel() {
  return new Promise((ok) => {
    model = http.createServer((req, res) => {
      let s = ''
      req.on('data', (d) => { s += d })
      req.on('end', () => {
        let b = {}
        try { b = JSON.parse(s || '{}') } catch { /* not JSON */ }
        const text = JSON.stringify(b.messages || [])
        const kind = /task_role_mappings|sequence_flows/.test(text) ? 'extract' : /known_tasks/.test(text) ? 'names' : 'other'
        asked.push(kind)
        const content = kind === 'extract' ? JSON.stringify(TRAVEL) : kind === 'names' ? JSON.stringify({ items: [] }) : '{}'
        if (b.stream) {
          res.writeHead(200, { 'Content-Type': 'text/event-stream' })
          res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', choices: [{ index: 0, delta: { role: 'assistant', content }, finish_reason: null }] })}\n\n`)
          res.write(`data: ${JSON.stringify({ id: 'x', object: 'chat.completion.chunk', choices: [{ index: 0, delta: {}, finish_reason: 'stop' }] })}\n\ndata: [DONE]\n\n`)
          return res.end()
        }
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ id: 'x', object: 'chat.completion', created: 0, model: b.model || 'stand-in',
          choices: [{ index: 0, message: { role: 'assistant', content }, finish_reason: 'stop' }], usage: { prompt_tokens: 1, completion_tokens: 1, total_tokens: 2 } }))
      })
    }).listen(MODEL_PORT, '127.0.0.1', ok)
  })
}

let S, KIM, HA, OH, MUN, KEY, FOLDERS
const ppl = () => [KIM, HA, OH, MUN].filter(Boolean)
// everything of the test company, in any table that has a tenant_id (several passes: foreign keys)
async function cleanTenant(q) {
  const tables = (await q(`select c.table_name as t from information_schema.columns c join information_schema.tables t on t.table_name=c.table_name and t.table_schema=c.table_schema
                           where c.column_name='tenant_id' and c.table_schema='public' and t.table_type='BASE TABLE'`)).map((r) => r.t).filter((t) => t !== 'tenants')
  for (let pass = 0; pass < 3; pass++) for (const t of tables) await q(`delete from "${t}" where tenant_id=$1`, [TENANT]).catch(() => {})
  await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
}
const count = async (sql) => Number((await S.q(sql, [TENANT]))[0].n)
const calm = (page) => page.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 2500)),
]))
async function shot(page, name) {
  await calm(page)
  fs.mkdirSync(SHOTS, { recursive: true })
  await page.screenshot({ path: path.join(SHOTS, `${name}.png`) })
}
async function open(browser, who, opts = WIDE, url = `/process-map?proc=${encodeURIComponent(KEY)}`) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript((s) => { if (window.top === window) localStorage.setItem('pgpt-pro-session', s) }, JSON.stringify(who.session))
  const page = await ctx.newPage()
  page.errors = []
  page.on('pageerror', (e) => page.errors.push(String(e?.message || e)))
  await page.goto(url)
  await expect(page.getByTestId('onto-view-tabs')).toBeVisible({ timeout: 30_000 })
  return page
}
async function bpmnTab(page) {
  await page.getByTestId('onto-view-bpmn').click()
  await expect(page.getByTestId('onto-bpmn-tab')).toBeVisible()
  await expect(page.locator('.bpmn[data-ready="1"]')).toBeVisible({ timeout: 20_000 })
}
const laneEl = (page, role) => page.locator(`[data-testid=bpmn-lane][data-role="${role}"]`)
async function laneBadge(page, role) {
  const id = await laneEl(page, role).getAttribute('data-element-id')
  return page.locator(`[data-testid=bpmn-badge][data-element="${id}"]:visible`).first()
}
async function jobDone(token, id) {
  return waitFor(async () => { const j = await S.api(token, `/ontology/jobs/${id}`); return j.status !== 'running' ? j : null }, 60_000, `job ${id}`)
}

test.beforeAll(async () => {
  test.setTimeout(300_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  await startModel()
  // (PF_API · PF_WEB: where to look for free ports first — e2e/README)
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.PF_API) || 9141, webFrom: Number(process.env.PF_WEB) || 5541, graph: true, graphPort: 9146, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${MODEL_PORT}/v1`, PRO_LLM_API_KEY: 'stand-in', PRO_LLM_KEYS: 'off', PRO_LLM_MODEL: 'stand-in', PRO_LLM_FAST_MODEL: 'stand-in',
    PRO_DEEPAGENTS_URL: NOWHERE, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_MEMENTO_URL: NOWHERE,
  } })
  console.log(`[process-formal] BFF ${S.apiPort} · web ${S.webPort}`)
  await cleanTenant(S.q)
  await S.q('insert into tenants (id) values ($1) on conflict (id) do nothing', [TENANT])
  KIM = await S.person('pro-rt-pf-formal-kim@uengine.org', '김도현')
  HA = await S.person('pro-rt-pf-formal-ha@uengine.org', '정하윤')
  OH = await S.person('pro-rt-pf-formal-oh@uengine.org', '오세린')
  MUN = await S.person('pro-rt-pf-formal-mun@uengine.org', '문태경')
  for (const p of ppl()) { await S.join(p); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }).catch(() => {}) }
  await S.q('update users set is_admin=true where id=$1', [KIM.id])
  for (const [role, who] of [['영업', HA], ['재무', OH], ['대표', MUN]]) {
    await S.q(`insert into pro_role_assignments (tenant_id, proc_def_id, role, user_id) values ($1,'*',$2,$3)`, [TENANT, role, who.id])
  }
  // 정하윤's computer: Claude Code and Codex installed (as the desktop app reports them)
  await S.q(`insert into pro_local_devices (tenant_id, user_id, name, token_hash, caps, prefs) values ($1,$2,'정하윤 맥북',$3,$4,$5)`,
    [TENANT, HA.id, `pf-formal-${Date.now()}`, { clis: { 'claude-code': { installed: true, loggedIn: true }, codex: { installed: true, loggedIn: true } } }, { enabled: true }])
  await S.q(`insert into proc_def (id, name, definition, tenant_id, type, isdeleted, saved_at) values ($1,$2,$3,$4,'bpmn',false, now() - interval '30 days')`, [DEF, '견적 요청 처리', QUOTE_DEF(), TENANT])
  await S.q(`insert into proc_def (id, name, definition, tenant_id, type, isdeleted, saved_at) values ($1,$2,$3,$4,'bpmn',false, now() - interval '20 days')`, [DEF2, '납품 검수', DELIVERY_DEF(), TENANT])
  // template folders (managed, marked 「템플릿으로 쓰기」)
  FOLDERS = {}
  for (const name of ['견적 템플릿', '회사 규정']) {
    const f = await S.api(KIM.token, '/folders', { method: 'POST', body: { name, description: name === '견적 템플릿' ? '견적서.xlsx · 단가표' : '출장 · 구매 · 견적 규정' } })
    await S.api(KIM.token, `/folders/${f.slug}`, { method: 'PATCH', body: { template: true } })
    FOLDERS[name] = f
  }
  // 「견적 요청 처리」 is on the map already (the same move F-PO-30 makes through the screen)
  const r = await S.api(KIM.token, '/ontology/classic/apply', { method: 'POST', body: { ids: [DEF] } })
  const j = await jobDone(KIM.token, r.job)
  expect(j.status, JSON.stringify(j)).toBe('done')
  KEY = j.detail.results[0].proc
})

test.afterAll(async () => {
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    await cleanTenant(S.q).catch(() => {})
    await S.stop()
  }
  model?.close()
})

test('F-PO-24 BPMN 탭 — 같은 지도를 BPMN 으로, 레인 배지 · 읽히는 단계 이름, 보기만 해서는 정의가 늘지 않음', async ({ browser }) => {
  const defs0 = await count('select count(*) n from proc_def where tenant_id=$1')
  const page = await open(browser, KIM)
  // 제목 줄의 보기 탭: 지도 | BPMN — 「보기 › 스냅샷 보기」는 없다
  await expect(page.getByTestId('onto-view-tabs')).toHaveAttribute('data-view', 'map')
  await page.getByTestId('onto-group-view').click()
  await expect(page.getByTestId('onto-group-view-menu')).toBeVisible()
  await expect(page.getByTestId('onto-group-view-menu')).not.toContainText('스냅샷')
  await page.getByTestId('onto-group-view').click()
  await expect(page.getByTestId('onto-group-view-menu')).toBeHidden()
  await bpmnTab(page)
  await expect(page).toHaveURL(/view=bpmn/)
  await expect(page.getByTestId('onto-view-tabs')).toHaveAttribute('data-view', 'bpmn')
  // 레인마다 머리 배지: 맡을 사람(설정의 팀 · 역할 담당자)
  for (const [role, name] of [['영업', '정하윤'], ['재무', '오세린'], ['대표', '문태경']]) {
    await expect(laneEl(page, role)).toHaveCount(1)
    await expect(await laneBadge(page, role)).toContainText(name)
  }
  await expect(page.locator('[data-testid=bpmn-task]')).toHaveCount(6)
  // 단계 이름이 읽히는 크기(rec-1815 1280 화면에서 5px 남짓이던 것): 화면 위 글자 높이 11px 이상, 긴 흐름은 앞에서부터
  const h = await page.locator('[data-testid=bpmn-task][data-task="견적서 작성"] text').first().evaluate((el) => el.getBoundingClientRect().height)
  expect(h).toBeGreaterThanOrEqual(11)
  await shot(page, '1280-24-bpmn-tab')
  // 보기만 해서는 proc_def 가 늘지 않는다(스냅샷 보기는 볼 때마다 저장했다)
  expect(await count('select count(*) n from proc_def where tenant_id=$1')).toBe(defs0)
  // 지도로 돌아가면 ?view 가 빠진다
  await page.getByTestId('onto-view-map').click()
  await expect(page).not.toHaveURL(/view=bpmn/)
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-PO-25 레인 시트 — AI 초안 먼저 · Claude Code → Codex → 업무 에이전트 · 템플릿 폴더, 저장하면 BPMN 배지와 지도 보기 단계 패널에 같은 설정', async ({ browser }) => {
  const page = await open(browser, KIM, WIDE, `/process-map?proc=${encodeURIComponent(KEY)}&view=bpmn`)
  await expect(page.locator('.bpmn[data-ready="1"]')).toBeVisible({ timeout: 20_000 })
  await (await laneBadge(page, '영업')).click()
  const sheet = page.locator('[data-testid=onto-lane-sheet][data-role="영업"]')
  await expect(sheet).toBeVisible()
  await sheet.getByTestId('onto-lane-mode-draft').click()
  for (const a of ['local:claude-code', 'local:codex', 'onto']) {
    await sheet.getByTestId('onto-lane-agent-add').click()
    await sheet.locator(`[data-testid=onto-lane-agent-opt][data-agent="${a}"]`).click()
  }
  await expect(sheet.getByTestId('onto-lane-agent')).toHaveText([/Claude Code/, /Codex/, /업무 에이전트/])
  // 로컬 CLI 는 지금 돌릴 수 있는 컴퓨터 수
  await expect(sheet.locator('[data-testid=onto-lane-agent][data-agent="local:claude-code"]')).toContainText('컴퓨터')
  await sheet.getByTestId('onto-lane-folder-add').click()
  await sheet.locator(`[data-testid=onto-lane-folder-opt][data-folder="${FOLDERS['견적 템플릿'].id}"]`).click()
  await expect(sheet.getByTestId('onto-lane-folders')).toContainText('견적 템플릿')
  await shot(page, '1280-25-lane-sheet')
  await sheet.getByTestId('onto-lane-save').click()
  await expect(sheet.getByTestId('onto-lane-note')).toContainText('새로 시작하는 건부터')
  // 프로세스 전체 템플릿 폴더
  await sheet.getByTestId('onto-lane-proc-folder-add').click()
  await sheet.locator(`[data-testid=onto-lane-folder-opt][data-folder="${FOLDERS['회사 규정'].id}"]`).click()
  await sheet.getByTestId('onto-lane-proc-folders-save').click()
  await expect(sheet.getByTestId('onto-lane-note')).toContainText('프로세스 전체 업무 키트')
  const rows = await S.q(`select role, mode, agents, folders from pro_lane_agents where tenant_id=$1 and proc_key=$2 order by at`, [TENANT, KEY])
  const sales = rows.filter((r) => r.role === '영업').pop()
  expect([sales.mode, sales.agents, sales.folders.map((f) => f.label)]).toEqual(['draft', ['local:claude-code', 'local:codex', 'onto'], ['견적 템플릿']])
  expect(rows.filter((r) => r.role === '*').pop().folders.map((f) => f.label)).toEqual(['회사 규정'])
  // (재무 레인: 업무 에이전트가 끝까지 — 시연 시나리오, API 로)
  await S.api(KIM.token, `/ontology/processes/${encodeURIComponent(KEY)}/lanes`, { method: 'PUT', body: { role: '재무', scope: 'process', mode: 'complete', agents: ['onto'] } })
  // 같은 설정이 BPMN 배지에
  await page.reload()
  await expect(page.locator('.bpmn[data-ready="1"]')).toBeVisible({ timeout: 20_000 })
  await expect(await laneBadge(page, '영업')).toContainText('Claude Code → Codex → 업무 에이전트')
  await expect(await laneBadge(page, '영업')).toContainText('키트 1')
  // … 그리고 지도 보기의 단계 패널 「일하는 방법」에
  await page.getByTestId('onto-view-map').click()
  await page.locator('g[data-task="견적서 작성"]').first().click()
  const panel = page.getByTestId('onto-task-panel')
  await expect(panel).toBeVisible()
  await expect(panel.getByTestId('onto-task-lane-summary')).toContainText('AI 초안 먼저 · Claude Code → Codex → 업무 에이전트')
  await expect(panel.getByTestId('onto-task-folders')).toContainText('회사 규정')
  await expect(panel.getByTestId('onto-task-folders')).toContainText('견적 템플릿')
  await shot(page, '1280-25-map-step-panel')
  // 회사 기본(프로세스 없이 — 「운영 › 역할」 전체 지도): GET · PUT /ontology/processes/*/lanes
  const co = await S.api(KIM.token, `/ontology/processes/*/lanes?role=${encodeURIComponent('대표')}`)
  expect(co.lanes.map((l) => [l.role, l.from])).toEqual([['대표', null]])
  const put = await S.api(KIM.token, '/ontology/processes/*/lanes', { method: 'PUT', body: { role: '대표', scope: 'process', mode: 'person' } })
  expect(put.lanes.find((l) => l.role === '대표')).toMatchObject({ mode: 'person', from: 'company' })
  await S.api(KIM.token, '/ontology/processes/*/lanes', { method: 'PUT', body: { role: '대표', clear: true } })
  await expect(S.api(HA.token, '/ontology/processes/*/lanes', { method: 'PUT', body: { role: '대표', mode: 'person' } })).rejects.toThrow(/403/)
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-PO-25b 프로세스 안에서 연 레인 시트는 「이 프로세스」로 — 회사 기본은 고르고 확인해야 바뀌고, 기다리기는 분을 적어야, 「사람」은 에이전트 없이', async ({ browser }) => {
  // 회사 기본 「대표」: 사람(「운영 › 역할」 전체 지도에서 정해 둔 것)
  await S.api(KIM.token, '/ontology/processes/*/lanes', { method: 'PUT', body: { role: '대표', mode: 'person' } })
  const coRow = async () => (await S.q(`select mode, cleared from pro_lane_agents where tenant_id=$1 and proc_key='*' and role='대표' order by at desc limit 1`, [TENANT]))[0]
  const ownRow = async () => (await S.q(`select mode, agents, wait_minutes, cleared from pro_lane_agents where tenant_id=$1 and proc_key=$2 and role='대표' order by at desc limit 1`, [TENANT, KEY]))[0]
  const page = await open(browser, KIM, WIDE, `/process-map?proc=${encodeURIComponent(KEY)}&view=bpmn`)
  await expect(page.locator('.bpmn[data-ready="1"]')).toBeVisible({ timeout: 20_000 })
  await (await laneBadge(page, '대표')).click()
  const sheet = page.locator('[data-testid=onto-lane-sheet][data-role="대표"]')
  await expect(sheet.getByTestId('onto-lane-from')).toContainText('회사 기본을 따름')
  await expect(sheet.getByTestId('onto-lane-scope'), '회사 기본을 따르는 레인도 이 프로세스로 시작').toHaveAttribute('data-scope', 'process')
  await expect(sheet.getByTestId('onto-lane-clear'), '이 프로세스에서 회사 기본을 지우지 않는다').toHaveCount(0)
  // AI 초안 먼저 · Codex → 업무 에이전트 · 기다리기를 골랐는데 분이 비면 저장하지 않는다(「바로 넘김」으로 저장되지 않게)
  await sheet.getByTestId('onto-lane-mode-draft').click()
  for (const a of ['local:codex', 'onto']) {
    await sheet.getByTestId('onto-lane-agent-add').click()
    await sheet.locator(`[data-testid=onto-lane-agent-opt][data-agent="${a}"]`).click()
  }
  await sheet.getByTestId('onto-lane-wait').check()
  await sheet.getByTestId('onto-lane-wait-min').fill('')
  await expect(sheet.getByTestId('onto-lane-problem')).toContainText('1분 이상')
  await expect(sheet.getByTestId('onto-lane-save')).toBeDisabled()
  await sheet.getByTestId('onto-lane-wait-min').fill('20')
  await expect(sheet.getByTestId('onto-lane-problem')).toHaveCount(0)
  // 회사 전체를 고르면 저장 전에 한 번 더 — 그만두면 회사 기본은 그대로
  await sheet.getByTestId('onto-lane-scope-company').click()
  await expect(sheet.getByTestId('onto-lane-save')).toContainText('회사 기본으로 저장')
  await sheet.getByTestId('onto-lane-save').click()
  await expect(sheet.getByTestId('onto-lane-company-confirm')).toContainText('회사 기본을 바꾸면 「대표」 역할이 있는 모든 프로세스에 적용돼요')
  await shot(page, '1280-25b-lane-company-confirm')
  await sheet.getByTestId('onto-lane-company-no').click()
  await expect(sheet.getByTestId('onto-lane-company-confirm')).toHaveCount(0)
  expect((await coRow()).mode).toBe('person')
  // 이 프로세스로 저장: 이 프로세스에만, 회사 기본은 그대로
  await sheet.getByTestId('onto-lane-scope-process').click()
  await sheet.getByTestId('onto-lane-save').click()
  await expect(sheet.getByTestId('onto-lane-note')).toContainText('새로 시작하는 건부터')
  const own = await ownRow()
  expect([own.mode, own.agents, own.wait_minutes]).toEqual(['draft', ['local:codex', 'onto'], 20])
  expect((await coRow()).mode).toBe('person')
  await expect(sheet.getByTestId('onto-lane-from')).toContainText('이 프로세스에서 정함')
  // 「사람」으로 바꾸면 에이전트 순서는 보이지도 저장되지도 않는다
  await sheet.getByTestId('onto-lane-mode-person').click()
  await expect(sheet.getByTestId('onto-lane-agents')).toHaveCount(0)
  await sheet.getByTestId('onto-lane-save').click()
  await expect(sheet.getByTestId('onto-lane-note')).toContainText('저장했어요')
  const person = await ownRow()
  expect([person.mode, person.agents, person.wait_minutes]).toEqual(['person', [], null])
  // 「이 프로세스 설정 지우기」: 이 프로세스의 것만 — 다시 회사 기본을 따른다
  await sheet.getByTestId('onto-lane-clear').click()
  await expect(sheet.getByTestId('onto-lane-from')).toContainText('회사 기본을 따름')
  expect((await ownRow()).cleared).toBe(true)
  expect((await coRow())).toEqual({ mode: 'person', cleared: false })
  // (시연 상태로: 회사 기본도 지운다)
  await S.api(KIM.token, '/ontology/processes/*/lanes', { method: 'PUT', body: { role: '대표', clear: true } })
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-PO-26 단계 패널 — 설정이 먼저(일하는 방법 → 고정 → 양식 → 체크포인트(완료 기준)), 흐름 정보 · 원문은 접힘, 체크포인트 저장', async ({ browser }) => {
  const page = await open(browser, KIM)
  await page.evaluate(() => { localStorage.removeItem('onto.flowInfoOpen'); localStorage.removeItem('onto.taskDefOpen') })
  await page.locator('g[data-task="견적서 작성"]').first().click()
  const panel = page.getByTestId('onto-task-panel')
  await expect(panel).toBeVisible()
  const y = async (id) => (await page.getByTestId(id).first().boundingBox())?.y ?? -1
  const order = ['onto-task-how', 'onto-task-pin', 'onto-forms', 'onto-step-checkpoints', 'onto-task-def', 'onto-task-flow-info']
  const ys = []
  for (const id of order) ys.push(await y(id))
  expect(ys.every((v) => v >= 0), `${order} → ${ys}`).toBe(true)
  for (let i = 1; i < 5; i++) expect(ys[i], `${order[i - 1]} 다음에 ${order[i]}`).toBeGreaterThan(ys[i - 1])
  expect(ys[5], '흐름 정보는 설정들 아래').toBeGreaterThan(ys[3])
  // (체크포인트 하나: 체크리스트 · 완료 기준 두 칸이 아니라 한 칸)
  await expect(page.getByTestId('onto-step-done')).toHaveCount(0)
  await expect(page.getByTestId('onto-step-checkpoints')).toContainText('체크포인트(완료 기준)')
  // 흐름 정보(다음 일 · 앞 일)와 일 정의 원문은 접혀 있다
  await expect(page.getByTestId('onto-task-flow-toggle')).toHaveAttribute('aria-expanded', 'false')
  await expect(page.getByTestId('onto-task-def-toggle')).toHaveAttribute('aria-expanded', 'false')
  // Classic 에서 옮긴 체크포인트 두 줄에 세 줄을 더해 저장 — 같은 목록 하나
  await expect(page.getByTestId('onto-step-checkpoints-item')).toHaveCount(2)
  for (const d of ['견적서.xlsx 첨부', '합계 금액 확인', '유효기간 기재']) {
    await page.getByTestId('onto-step-checkpoints-input').fill(d)
    await page.getByTestId('onto-step-checkpoints-add').click()
  }
  await page.getByTestId('onto-step-settings-save').click()
  await expect(page.getByTestId('onto-step-settings-note')).toHaveText('저장했어요. 다음에 열리는 단계부터 이 체크포인트로 확인해요.')
  const t = await S.api(KIM.token, `/ontology/tasks/${encodeURIComponent('견적서 작성')}`)
  expect(t.parsed.checkpoints).toEqual(['단가는 지난 견적과 비교', '납기 기재', '견적서.xlsx 첨부', '합계 금액 확인', '유효기간 기재'])
  expect(t.parsed.done).toBeUndefined()
  expect(t.definition).not.toMatch(/^done:/m) // 쓰는 것은 checkpoints 하나
  expect(t.definition).toMatch(/지난 견적 단가를 먼저 확인한다/) // 본문은 그대로
  // 흐름 정보를 펼치면 이 기기에 기억
  await page.getByTestId('onto-task-flow-toggle').click()
  await expect(page.getByTestId('onto-task-flow-toggle')).toHaveAttribute('aria-expanded', 'true')
  await page.getByTestId('onto-step-checkpoints').scrollIntoViewIfNeeded()
  await shot(page, '1280-26-step-panel')
  await page.reload()
  await expect(page.getByTestId('onto-view-tabs')).toBeVisible({ timeout: 30_000 })
  await page.locator('g[data-task="견적서 작성"]').first().click()
  await expect(page.getByTestId('onto-task-flow-toggle')).toHaveAttribute('aria-expanded', 'true')
  await expect(page.getByTestId('onto-step-checkpoints-item')).toHaveCount(5)
  // (고객 회신 · 대표 승인 · 재무 검토의 체크포인트는 API 로 — 시연 시나리오; 재무 검토는 옛 화면처럼 done 으로 보내도 checkpoints 에 합쳐진다)
  const f = await S.api(KIM.token, `/ontology/tasks/${encodeURIComponent('재무 검토')}/settings`, { method: 'PUT', body: { done: ['마진 15% 이상 확인'] } })
  expect(f.parsed.checkpoints).toEqual(['마진 15% 이상 확인'])
  expect(f.definition).not.toMatch(/^done:/m)
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-PO-26b 단계 패널의 「누가」는 실제로 돌 것 — 레인이 정하면 「레인에서 정해요」(여기서 못 바꿈), 「이 일만」이면 이 일의 runner, AI 끝까지는 AI 끝까지', async ({ browser }) => {
  const page = await open(browser, KIM)
  const task = () => page.locator('g[data-task="견적서 작성"]').first().click()
  await task()
  const panel = page.getByTestId('onto-task-panel')
  const runner = panel.getByTestId('onto-task-runner')
  // 영업 레인은 AI 초안 먼저(F-PO-25) — 이 일은 레인을 따르므로 레인의 것이 돈다
  await expect(runner).toHaveAttribute('data-runner', 'draft')
  await expect(runner).toHaveAttribute('data-from-lane', '1')
  for (const k of ['person', 'draft', 'agent']) await expect(panel.getByTestId(`onto-task-runner-${k}`)).toBeDisabled()
  await expect(panel.getByTestId('onto-task-runner-lane')).toContainText('레인에서 정해요')
  await shot(page, '1280-26b-runner-from-lane')
  await panel.getByTestId('onto-task-runner-lane-open').click()
  await expect(page.locator('[data-testid=onto-lane-sheet][data-role="영업"]')).toBeVisible()
  // 이 일만 따로 정하면 이 일의 것이 돈다 — 「AI 끝까지」를 고르면 「AI 끝까지」(「AI 초안 먼저」로 보이지 않음). 프로세스 안에서는 그 프로세스가
  // 이 단계에 정한 것(Classic 에서 옮긴 단계는 「AI 초안 먼저」를 지님)이 일 정의보다 먼저라, 그 자리(고친 기록 set_runner)에 남는다
  await task()
  await panel.getByTestId('onto-task-own-agent').click()
  await expect(runner).toHaveAttribute('data-from-lane', '0')
  await expect(runner).toHaveAttribute('data-runner', 'draft')
  await panel.getByTestId('onto-task-runner-agent').click()
  await expect(runner).toHaveAttribute('data-runner', 'agent')
  const t = await S.api(KIM.token, `/ontology/tasks/${encodeURIComponent('견적서 작성')}`)
  expect(t.parsed.lane).toBe('own')
  const said = await S.q(`select args from pro_corrections where tenant_id=$1 and proc_key=$2 and op='set_runner'`, [TENANT, KEY])
  expect(said.map((x) => [x.args.task, x.args.runner])).toEqual([['견적서 작성', 'agent']])
  const lanes = await S.api(KIM.token, `/ontology/processes/${encodeURIComponent(KEY)}/lanes`)
  const step = (lanes.lanes.find((l) => l.role === '영업')?.steps || []).find((x) => x.task === '견적서 작성')
  if (step) expect([step.effectiveMode, step.from]).toEqual(['complete', 'task']) // (서버가 실제로 돌 것을 알려 줄 때 — 레인 · 단계 설정 응답의 effectiveMode)
  await shot(page, '1280-26b-runner-own')
  // 레인 설정 따르기 → 다시 레인의 것
  await panel.getByTestId('onto-task-follow-lane').click()
  await expect(runner).toHaveAttribute('data-from-lane', '1')
  await expect(runner).toHaveAttribute('data-runner', 'draft')
  // (시연 상태로: 이 프로세스가 이 단계에 정한 것을 되돌림 — 시험이 만든 행)
  await S.q(`delete from pro_corrections where tenant_id=$1 and proc_key=$2 and op='set_runner'`, [TENANT, KEY])
  expect(page.errors).toEqual([])
  await page.context().close()
})

// 사람 단계의 체크포인트(F-PO-34): 지도에서 바로 도는 건의 「계약서 검토」 — 목록 하나 전에 시작한 건이라 단계 기록에 checkpoints 와 옛 done 이
// 따로 있다(합쳐서 세 줄). 에이전트 초안은 「계약 금액 확인」을 채우고 「서명란 확인」을 못 채웠다. 정하윤의 채팅에 할 일 카드.
// (이 일은 지도의 일이 아니다 — 병목 보기의 할 일 수에 들지 않는다)
async function personStep() {
  const ITEMS = ['계약 금액 확인', '서명란 확인', '납기 조항 확인']
  const inst = `onto-map.${globalThis.crypto.randomUUID()}`
  const aid = 't_pf_contract', formId = `onto-map_${aid}_form`
  const [c] = await S.q(`insert into pro_po_cases (tenant_id, bundle, entry_task, started_by, trigger, engine, instances, status, run_mode) values ($1,'said:pf-checkpoints','계약서 검토',$2,$3,'map',$4,'running','hotl') returning id::text as id`,
    [TENANT, KIM.id, { kind: 'manual', subject: '계약서 검토 · 달빛커피' }, [inst]])
  await S.q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, tenant_id, status, start_date, participants, current_activity_ids, updated_at) values ($1,'계약서 검토 · 달빛커피',null,$2,'RUNNING',now(),$3,'{}',now())`, [inst, TENANT, [HA.id]])
  const draft = { [formId]: { result: '달빛커피 계약서 초안을 검토했어요. 계약 금액 1,200만 원.', checkpointCheck: { met: ['계약 금액 확인'], unmet: ['서명란 확인'], notes: { '서명란 확인': '서명란이 비어 있어요' } } } }
  const [t] = await S.q(`insert into todolist (id, tenant_id, user_id, username, proc_inst_id, root_proc_inst_id, activity_id, activity_name, status, tool, draft, start_date)
                         values (gen_random_uuid(),$1,$2,'정하윤',$3,$3,$4,'계약서 검토','IN_PROGRESS',$5,$6,now()) returning id::text as id`, [TENANT, HA.id, inst, aid, `formHandler:${formId}`, draft])
  const act = { id: aid, name: '계약서 검토', role: '영업', tool: `formHandler:${formId}`, skills: [], checkpoints: ITEMS.slice(0, 2), done: ITEMS.slice(2), agentMode: 'none', runner: 'person' }
  await S.q(`insert into pro_case_steps (tenant_id, case_id, proc_inst_id, todo_id, task, kind, mode, state, act) values ($1,$2,$3,$4,'계약서 검토','person','hotl','released',$5)`, [TENANT, c.id, inst, t.id, act])
  // (no input screen for this step — the classic field)
  await S.q(`insert into pro_step_ui (todo_id, tenant_id, proc_inst_id, status) values ($1,$2,$3,'fallback')`, [t.id, TENANT, inst])
  // (her main chat as the chat screen opens it — the test account's, emptied first as e2e/lib/db.js clearMain does)
  const [th] = await S.q(`select id from pro_threads where user_id=$1 and kind='chat' order by created_at limit 1`, [HA.id])
  const thread = th?.id || (await S.q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','채팅') returning id`, [HA.id]))[0].id
  await S.q('delete from pro_messages where thread_id=$1', [thread])
  await S.q(`update pro_threads set conversation_id=null, status=null where id=$1`, [thread])
  await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, HA.id]).catch(() => {})
  const [m] = await S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','todo',$2) returning id`, [thread, { todoId: t.id, name: '계약서 검토' }])
  return { ITEMS, inst, todo: t.id, formId, message: m.id }
}

test('F-PO-34 사람 단계 — 체크포인트를 모두 체크해야 낸다(화면이 막고 서버는 막지 않음), 초안이 채운 것은 처음부터 체크', async ({ browser }) => {
  const P = await personStep()
  try {
    for (const [opts, w] of [[PHONE, 390], [WIDE, 1280]]) {
      const ctx = await browser.newContext({ ...opts, baseURL: S.web })
      await ctx.addInitScript((x) => { if (window.top === window) localStorage.setItem('pgpt-pro-session', x) }, JSON.stringify(HA.session))
      const page = await ctx.newPage()
      page.errors = []
      page.on('pageerror', (e) => page.errors.push(String(e?.message || e)))
      const posts = []
      page.on('request', (r) => { if (r.method() === 'POST' && r.url().includes(`/todos/${P.todo}/submit`)) posts.push(r.postDataJSON()) })
      await page.goto('/chat')
      // (a phone opens on Home — its card for the step is there too: the chat tab has the work item's card)
      if (w === 390) await page.locator('.seg button').filter({ hasText: '채팅' }).click()
      // (this step's card — the newest 계약서 검토 card of her chat)
      const card = page.locator('.todo').filter({ has: page.locator('[data-test=todo-checkpoints]') }).filter({ hasText: '계약서 검토' }).last()
      const list = card.locator('[data-test=todo-checkpoints]')
      await expect(list).toBeVisible({ timeout: 30_000 })
      await list.scrollIntoViewIfNeeded()
      // one list: the step's checkpoints, then the old done of its step record — 「체크포인트(완료 기준)」
      await expect(list.locator('h5')).toContainText('체크포인트(완료 기준)')
      await expect(list.locator('[data-test=todo-checkpoint-item]')).toHaveText(P.ITEMS)
      const box = (i) => list.locator('[data-test=todo-checkpoint-item]').nth(i).locator('input')
      await expect(box(0)).toBeChecked() // 초안이 채운 것
      await expect(box(1)).not.toBeChecked()
      await expect(list.locator('[data-test=todo-checkpoints-unmet]')).toContainText('에이전트가 채우지 못한 체크포인트 1개')
      await expect(list.locator('[data-test=todo-checkpoints-unmet]')).toContainText('서명란 확인 — 서명란이 비어 있어요')
      const send = card.getByTestId('step-screen').getByRole('button', { name: '제출' })
      // two left: the screen stops the hand-in (no request), says how many
      await send.click()
      await expect(list.locator('[data-test=todo-checkpoints-block]')).toHaveText('체크포인트 2개를 아직 체크하지 않았어요 — 모두 체크해야 낼 수 있어요.')
      await expect(list.locator('.ck.miss')).toHaveCount(2)
      await box(1).check()
      await send.click()
      await expect(list.locator('[data-test=todo-checkpoints-block]')).toContainText('체크포인트 1개를')
      expect(posts, '모두 체크하기 전에는 내지 않는다').toEqual([])
      expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '가로 넘침 없음').toBe(true)
      await shot(page, `${w}-34-person-checkpoints`)
      if (w === 390) { expect(page.errors).toEqual([]); await ctx.close(); continue }
      // all ticked: handed in, with what was ticked (the server keeps it with the result)
      await box(2).check()
      await expect(list.locator('[data-test=todo-checkpoints-block]')).toHaveCount(0)
      await send.click()
      await expect(page.locator('.sent').filter({ hasText: '계약서 검토 제출됨' }).last()).toBeVisible({ timeout: 20_000 })
      expect(posts.length).toBe(1)
      expect(posts[0].values.checkpointsChecked).toEqual(P.ITEMS)
      const [row] = await S.q(`select status::text as status, output from todolist where id=$1`, [P.todo])
      expect(row.status).toBe('DONE')
      expect(row.output[P.formId].checkpointsChecked).toEqual(P.ITEMS)
      expect(page.errors).toEqual([])
      await ctx.close()
    }
    // the server does not stop a hand-in without every checkpoint (Classic's way — the screen does): an older screen's hand-in goes through
    const Q = await personStep()
    const r = await S.api(HA.token, `/todos/${Q.todo}/submit`, { method: 'POST', body: { values: { result: '옛 화면에서 냄' } } })
    expect(r.ok).toBe(true)
    expect((await S.q(`select status::text as status from todolist where id=$1`, [Q.todo]))[0].status).toBe('DONE')
    await S.q('delete from pro_messages where id=$1', [Q.message])
  } finally {
    await S.q('delete from pro_messages where id=$1', [P.message]).catch(() => {})
  }
})

test('F-PO-27 시뮬레이션 — 금액에 따라 길이 갈리고, 담당자 컴퓨터가 꺼지면 다음 순위, 아무것도 쓰지 않음', async ({ browser }) => {
  const tables = ['proc_def', 'todolist', 'bpm_proc_inst', 'pro_po_cases', 'pro_local_jobs', 'pro_lane_agents']
  const before = {}
  for (const t of tables) before[t] = await count(`select count(*) n from ${t} where tenant_id=$1`)
  const w0 = await S.graph.writes()
  const page = await open(browser, KIM, WIDE, `/process-map?proc=${encodeURIComponent(KEY)}&view=bpmn`)
  await expect(page.locator('.bpmn[data-ready="1"]')).toBeVisible({ timeout: 20_000 })
  await page.getByTestId('onto-bpmn-sim').click()
  const sim = page.locator('[data-testid=onto-sim-panel][data-mode=sim]')
  await expect(sim).toBeVisible()
  const path = () => sim.getByTestId('onto-sim-step').evaluateAll((els) => els.map((e) => e.dataset.task))
  // (one walk at a time: the answer of this press, then the rows it drew)
  const runIt = async () => {
    const answered = page.waitForResponse((r) => r.url().includes('/simulate') && r.request().method() === 'POST')
    await sim.getByTestId('onto-sim-run').click()
    await answered
    await expect(sim.getByTestId('onto-sim-run')).toHaveText('다시 돌려 보기')
  }
  await expect(sim.getByTestId('onto-sim-run')).toHaveText('다시 돌려 보기')
  await sim.getByTestId('onto-sim-amount').fill('1200')
  await runIt()
  await expect.poll(path).toEqual(['요청 접수', '자료 조사', '견적서 작성', '재무 검토', '대표 승인', '고객 회신'])
  await sim.locator('[data-testid=onto-sim-step][data-task="견적서 작성"]').click()
  const det = sim.getByTestId('onto-sim-detail')
  await expect(det.locator('.dh b')).toHaveText('견적서 작성')
  await expect(det).toContainText('Claude Code')
  await expect(det).not.toContainText('건너뜀')
  await expect(det).toContainText('정하윤')
  await expect(det).toContainText('견적서.xlsx 첨부')
  // (체크포인트 하나: Classic 에서 온 체크포인트와 더한 것이 한 목록에)
  await expect(det.getByTestId('onto-sim-checkpoints')).toContainText('단가는 지난 견적과 비교')
  await expect(det).toContainText('견적 템플릿')
  // BPMN 위에 지금 단계가 칠해진다
  await expect(page.locator('[data-testid=bpmn-task][data-task="견적서 작성"].cs-running, [data-testid=bpmn-task][data-task="견적서 작성"].cs-waiting')).toHaveCount(1)
  await shot(page, '1280-27-simulation')
  await sim.getByTestId('onto-sim-amount').fill('500')
  await runIt()
  await expect.poll(path).toEqual(['요청 접수', '자료 조사', '견적서 작성', '대표 승인', '고객 회신'])
  // 정하윤의 컴퓨터를 꺼 두면: Claude Code · Codex 를 건너뛰고 다음 순위(업무 에이전트)
  await sim.locator(`[data-testid=onto-sim-offline][data-person="${HA.id}"]`).click()
  await runIt()
  await sim.locator('[data-testid=onto-sim-step][data-task="견적서 작성"]').click()
  await expect(det.locator('.dh b')).toHaveText('견적서 작성')
  await expect(det).toContainText('업무 에이전트')
  await expect(det).toContainText('Claude Code 건너뜀')
  await expect(det).toContainText('Codex 건너뜀')
  await shot(page, '1280-27-simulation-offline')
  // 모델 없이 · 쓰기 없이
  for (const t of tables) expect(await count(`select count(*) n from ${t} where tenant_id=$1`), t).toBe(before[t])
  expect(await S.graph.writes()).toBe(w0)
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-PO-28a 「운영 › 이 프로세스의 단계」에서 「자동」을 눌러도 바로 바꾸지 않고 채택 전 점검을 거친다', async ({ browser }) => {
  const led0 = await count(`select count(*) n from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.promote'`)
  const page = await open(browser, KIM)
  await expect(page.getByTestId('onto-adopt-box')).toHaveAttribute('data-status', 'suggested')
  await page.getByTestId('onto-group-run').click()
  await page.getByTestId('onto-ladder-adopted').click()
  const sim = page.locator('[data-testid=onto-sim-panel][data-mode=adopt]')
  await expect(sim).toBeVisible()
  await expect(sim.getByTestId('onto-sim-warnings')).toBeVisible()
  await expect(sim.getByTestId('onto-adopt-adopted')).toBeDisabled()
  await expect(sim.getByTestId('onto-adopt-adopted')).toHaveClass(/want/)
  await shot(page, '1280-28a-ladder-check')
  // 아무것도 바뀌지 않았다
  await expect(page.getByTestId('onto-adopt-box')).toHaveAttribute('data-status', 'suggested')
  expect((await S.api(KIM.token, '/ontology/map')).processes.find((p) => p.key === KEY).status).toBe('suggested')
  expect(await count(`select count(*) n from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.promote'`)).toBe(led0)
  // (서버도: 화면의 점검이 확인 없이 자동으로 올리면 409)
  await expect(S.api(KIM.token, '/ontology/processes/status', { method: 'POST', body: { key: KEY, status: 'adopted', ack: false, warnings: 0 } })).rejects.toThrow(/409/)
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-PO-28 채택 — 시뮬레이션 점검의 경고를 보고 확인한 뒤 「자동으로」, 결정 원장에 까닭 · 경고 수', async ({ browser }) => {
  // (검토 N8) 한 걸음씩 보기에서 바꾼 입력(금액 · 꺼 둔 컴퓨터)은 채택 전 점검에 쓰지 않는다 — 서버가 자동으로 올릴 때 다시 거는 점검과 같은 몸만
  const page = await open(browser, KIM, WIDE, `/process-map?proc=${encodeURIComponent(KEY)}&view=bpmn`)
  await expect(page.locator('.bpmn[data-ready="1"]')).toBeVisible({ timeout: 20_000 })
  await expect(page.getByTestId('onto-adopt-box')).toHaveAttribute('data-status', 'suggested')
  await page.getByTestId('onto-bpmn-sim').click()
  const walk = page.locator('[data-testid=onto-sim-panel][data-mode=sim]')
  await expect(walk.getByTestId('onto-sim-run')).toHaveText('다시 돌려 보기')
  await walk.getByTestId('onto-sim-amount').fill('500')
  await walk.locator(`[data-testid=onto-sim-offline][data-person="${HA.id}"]`).click()
  const checkReq = page.waitForRequest((r) => r.url().includes('/simulate') && r.method() === 'POST' && r.postDataJSON()?.mode === 'adopted')
  await page.getByTestId('onto-adopt-button').click()
  expect((await checkReq).postDataJSON(), '점검은 서버의 점검과 같은 몸만').toEqual({ mode: 'adopted', typical: false })
  const sim = page.locator('[data-testid=onto-sim-panel][data-mode=adopt]')
  await expect(sim).toBeVisible()
  await expect(sim.getByTestId('onto-sim-warnings')).toBeVisible()
  await expect(sim.getByTestId('onto-sim-warnings')).toContainText('체크포인트(완료 기준) 없는 단계')
  await expect(sim.getByTestId('onto-adopt-adopted')).toBeDisabled()
  await sim.getByTestId('onto-adopt-ack').check()
  await shot(page, '1280-28-adopt-check')
  // (검토 N8) the map changes after the check — 견적서 작성 loses its checkpoints, one more warning on the server's check: 409, and the screen walks
  // the check again (the same body) and asks again for the new count
  const seen = Number(/경고 (\d+)개/.exec(await sim.locator('label.ack').textContent())[1])
  const ALL = ['단가는 지난 견적과 비교', '납기 기재', '견적서.xlsx 첨부', '합계 금액 확인', '유효기간 기재']
  await S.api(KIM.token, `/ontology/tasks/${encodeURIComponent('견적서 작성')}/settings`, { method: 'PUT', body: { checkpoints: [] } })
  try {
    const rechecked = page.waitForRequest((r) => r.url().includes('/simulate') && r.method() === 'POST')
    await sim.getByTestId('onto-adopt-adopted').click()
    expect((await rechecked).postDataJSON()).toEqual({ mode: 'adopted', typical: false })
    await expect(sim.getByTestId('onto-adopt-recheck')).toContainText(`점검한 뒤 경고가 늘었어요(${seen}개 → ${seen + 1}개)`)
    await expect(sim.getByTestId('onto-adopt-recheck')).toContainText(`지금 경고 ${seen + 1}개를 보고 다시 확인해 주세요`)
    await expect(sim.getByTestId('onto-adopt-ack')).not.toBeChecked()
    await expect(sim.getByTestId('onto-adopt-adopted')).toBeDisabled()
    await expect(page.getByTestId('onto-adopt-box')).toHaveAttribute('data-status', 'suggested')
    await shot(page, '1280-28b-adopt-recheck')
    await sim.getByTestId('onto-adopt-ack').check()
    await sim.getByTestId('onto-adopt-adopted').click()
    await expect(page.getByTestId('onto-runmode-note')).toBeVisible()
  } finally {
    // (견적서 작성's checkpoints back — F-PO-31 reads them)
    await S.api(KIM.token, `/ontology/tasks/${encodeURIComponent('견적서 작성')}/settings`, { method: 'PUT', body: { checkpoints: ALL } })
  }
  await expect(page.getByTestId('onto-adopt-box')).toHaveAttribute('data-status', 'adopted')
  const map = await S.api(KIM.token, '/ontology/map')
  expect(map.processes.find((p) => p.key === KEY).status).toBe('adopted')
  const [led] = await S.q(`select subject, facts from pro_policy_decisions where tenant_id=$1 and action_kind='ontology.promote' order by created_at desc limit 1`, [TENANT])
  expect(led.facts.process).toBe(KEY)
  expect(led.facts.warnings).toBeGreaterThan(0)
  expect(led.facts.reason).toMatch(/경고 \d+개를 보고 채택/)
  expect(led.subject).toMatch(/채택 전 점검 경고 \d+개를 보고/)
  await shot(page, '1280-28-adopted')
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-PO-29 새 프로세스 패널 — 왼쪽 넓은 패널, 문서를 붙이면 그 절차가 재료로, 미리 보기 → 적용', async ({ browser }) => {
  const page = await open(browser, KIM, WIDE, '/process-map')
  await page.getByTestId('onto-new-proc').click()
  const cp = page.getByTestId('onto-create-panel')
  await expect(cp).toBeVisible()
  const box = await cp.boundingBox()
  expect(box.width).toBeGreaterThanOrEqual(380)
  expect(box.x).toBeLessThan(80) // 왼쪽 — 지도는 오른쪽으로 밀린다
  await expect(page.getByTestId('onto-create-input')).toBeFocused()
  await page.getByTestId('onto-create-file').setInputFiles({ name: DOC_NAME, mimeType: 'text/plain', buffer: Buffer.from(DOC_TEXT, 'utf8') })
  await expect(page.getByTestId('onto-create-upload')).toHaveAttribute('data-status', 'done', { timeout: 90_000 })
  await expect(page.getByTestId('onto-create-materials')).toContainText('출장비 정산')
  expect(asked).toContain('extract')
  await shot(page, '1280-29-create-panel')
  await page.getByTestId('onto-create-send').click()
  // 미리 보기: 오른쪽 패널(새 프로세스 「출장비 정산」, 일 3개)과 지도에 그 흐름 — 아직 지도는 그대로
  const pv = page.getByTestId('onto-edit-preview')
  await expect(pv).toBeVisible({ timeout: 30_000 })
  await expect(pv).toContainText('출장비 정산')
  await expect(pv).toContainText('일 3개')
  await expect(page.getByTestId('onto-preview-tag')).toBeVisible()
  for (const s of ['출장비 정산서 작성', '정산서 확인', '출장비 지급']) await expect(page.locator(`g[data-task="${s}"]`).first()).toBeVisible()
  await shot(page, '1280-29-create-preview')
  await pv.getByTestId('onto-edit-preview-apply').click()
  await expect(page.locator('[data-testid=onto-proc-chip]', { hasText: '출장비 정산' })).toBeVisible({ timeout: 30_000 })
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-PO-30 Classic 정의 옮기기 — 미리 보기(잃는 것) → 적용, 두 번 옮겨도 프로세스 하나', async ({ browser }) => {
  const defs0 = await S.q(`select id, definition from proc_def where tenant_id=$1 order by id`, [TENANT])
  const page = await open(browser, KIM, WIDE, '/process-map')
  await page.getByTestId('onto-new-proc').click()
  await page.getByTestId('onto-create-tab-classic').click()
  const ci = page.getByTestId('onto-classic-import')
  await expect(ci).toBeVisible()
  // 이미 옮긴 정의는 고를 수 없다(「견적 요청 처리」)
  await expect(ci.locator(`[data-testid=onto-classic-def][data-def="${DEF}"]`)).toBeDisabled()
  await ci.locator(`[data-testid=onto-classic-def][data-def="${DEF2}"]`).click()
  await ci.getByTestId('onto-classic-preview').click()
  const plan = ci.locator(`[data-testid=onto-classic-plan][data-def="${DEF2}"]`)
  await expect(plan).toBeVisible()
  await expect(plan.getByTestId('onto-classic-lossy')).toBeVisible()
  await shot(page, '1280-30-classic-preview')
  await ci.getByTestId('onto-classic-apply').click()
  // 다 옮기면 패널이 닫히고 옮긴 프로세스로 — 「제안」 단계(채택 전에는 저절로 시작하지 않음)
  await expect(page.getByTestId('onto-edit-note')).toContainText('Classic 정의 1개를 지도로 옮겼어요 — 「제안」 단계예요', { timeout: 60_000 })
  await expect(page.locator('[data-testid=onto-proc-chip]', { hasText: '납품 검수' })).toBeVisible({ timeout: 30_000 })
  await expect(page.getByTestId('onto-adopt-box')).toHaveAttribute('data-status', 'suggested')
  for (const t of ['입고 검사', '검사 성적서 작성', '대금 지급']) await expect(page.locator(`g[data-task="${t}"]`).first()).toBeVisible()
  await shot(page, '1280-30-classic-applied')
  // 두 번째: 화면은 옮긴 정의를 막고, 서버에 다시 보내도 같은 프로세스 하나
  await page.reload()
  await expect(page.getByTestId('onto-view-tabs')).toBeVisible({ timeout: 30_000 })
  await page.getByTestId('onto-new-proc').click()
  await page.getByTestId('onto-create-tab-classic').click()
  await expect(page.locator(`[data-testid=onto-classic-def][data-def="${DEF2}"]`)).toBeDisabled()
  const again = await S.api(KIM.token, '/ontology/classic/apply', { method: 'POST', body: { ids: [DEF2] } })
  const j = await jobDone(KIM.token, again.job)
  expect(j.status).toBe('done')
  const procs = Object.values((await S.graph.snapshot()).nodes.Process || []).filter((p) => p.name === '납품 검수' && p.status !== 'gone')
  expect(procs.length).toBe(1)
  expect(await count(`select count(*) n from pro_def_links where tenant_id=$1 and proc_def_id='${DEF2}'`)).toBe(1)
  // 원 정의는 그대로
  expect(await S.q(`select id, definition from proc_def where tenant_id=$1 order by id`, [TENANT])).toEqual(defs0)
  const map = await S.api(KIM.token, '/ontology/map')
  expect(map.processes.filter((p) => p.name === '납품 검수').length).toBe(1)
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-PO-30b 정의가 바뀐 것을 다시 고르면 지금 정의대로 다시 옮기고, 정의마다의 결과를 보이며 옮긴 것만 센다', async ({ browser }) => {
  // 「납품 검수」를 Classic 에서 고쳤다(대금 지급 → 대금 지급 요청), 「출하 점검」은 미리 본 뒤 Classic 에서 지워진다
  const def = DELIVERY_DEF()
  def.activities.find((a) => a.id === 'pay').name = '대금 지급 요청'
  await S.q(`update proc_def set definition=$3 where tenant_id=$1 and id=$2`, [TENANT, DEF2, def])
  await S.q(`insert into proc_def (id, name, definition, tenant_id, type, isdeleted, saved_at) values ('hanbit_ship_check','출하 점검',$1,$2,'bpmn',false, now() - interval '1 day')`,
    [{ activities: [{ id: 'a', name: '출하 점검표 작성', role: '물류' }, { id: 'b', name: '출하 승인', role: '물류' }], sequences: [{ source: 'a', target: 'b' }], events: [], gateways: [], roles: [] }, TENANT])
  const page = await open(browser, KIM, WIDE, '/process-map')
  await page.getByTestId('onto-new-proc').click()
  await page.getByTestId('onto-create-tab-classic').click()
  const ci = page.getByTestId('onto-classic-import')
  const d2 = ci.locator(`[data-testid=onto-classic-def][data-def="${DEF2}"]`)
  await expect(d2).toHaveAttribute('data-state', 'stale')
  await expect(d2).toBeEnabled()
  await expect(d2).toContainText('고르면 지금 정의대로 다시 옮겨요')
  await d2.click()
  await ci.locator('[data-testid=onto-classic-def][data-def="hanbit_ship_check"]').click()
  await ci.getByTestId('onto-classic-preview').click()
  await expect(ci.locator(`[data-testid=onto-classic-plan][data-def="${DEF2}"]`).getByTestId('onto-classic-again')).toBeVisible()
  // (미리 본 뒤 Classic 에서 지워짐)
  await S.q(`update proc_def set isdeleted=true where tenant_id=$1 and id='hanbit_ship_check'`, [TENANT])
  await ci.getByTestId('onto-classic-apply').click()
  const res = ci.getByTestId('onto-classic-results')
  await expect(res).toBeVisible({ timeout: 60_000 })
  await expect(res).toHaveAttribute('data-moved', '1')
  await expect(res.locator(`[data-testid=onto-classic-result][data-def="${DEF2}"]`)).toHaveAttribute('data-state', 'reimported')
  await expect(res.locator('[data-testid=onto-classic-result][data-def="hanbit_ship_check"]')).toHaveAttribute('data-state', 'missing')
  await expect(res).toBeInViewport() // (결과는 미리 보기 아래에 — 저절로 보이는 곳으로)
  await shot(page, '1280-30b-classic-results')
  // 모두 옮기지는 못해 패널에 남는다 — 「지도에서 보기」: 옮긴 것만 센 한 줄
  await ci.getByTestId('onto-classic-show').click()
  await expect(page.getByTestId('onto-edit-note')).toContainText('Classic 정의 1개를 지도로 옮겼어요(다시 옮김 1개)')
  await expect(page.getByTestId('onto-edit-note')).toContainText('1개는 옮기지 못했어요')
  await expect(page.locator('g[data-task="대금 지급 요청"]').first()).toBeVisible({ timeout: 30_000 })
  const procs = Object.values((await S.graph.snapshot()).nodes.Process || []).filter((p) => p.name === '납품 검수' && p.status !== 'gone')
  expect(procs.length).toBe(1)
  expect(procs[0].tasks).toContain('대금 지급 요청')
  expect(await count(`select count(*) n from pro_def_links where tenant_id=$1 and proc_def_id='${DEF2}' and state='linked'`)).toBe(1)
  // (검토 N9) 「새 프로세스」 기록: 처음 옮긴 것은 그대로(그 전에 시작한 건 · 그때의 지도가 쓴다), 다시 옮긴 것이 하나 더 — 가장 늦은 것이 지금
  const np = await S.q(`select args from pro_corrections where tenant_id=$1 and op='new_process' and proc_key=$2 order by at, id`, [TENANT, procs[0].key])
  expect(np.map((x) => x.args.steps.map((st) => st.name).includes('대금 지급 요청'))).toEqual([false, true])
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-PO-31 휴대폰 390 — BPMN 탭은 레인 목록, 레인 시트 · 단계 패널, 가로 넘침 없음', async ({ browser }) => {
  const page = await open(browser, KIM, PHONE, `/process-map?proc=${encodeURIComponent(KEY)}&view=bpmn`)
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
  await expect(page.getByTestId('onto-bpmn-lanes')).toBeVisible({ timeout: 20_000 })
  await expect(page.locator('[data-testid=onto-bpmn-lane-row][data-role="영업"]')).toContainText('Claude Code → Codex → 업무 에이전트')
  expect(await noOverflow()).toBe(true)
  await shot(page, '390-31-bpmn-lanes')
  await page.locator('[data-testid=onto-bpmn-lane-row][data-role="영업"]').click()
  const sheet = page.locator('[data-testid=onto-lane-sheet][data-role="영업"]')
  await expect(sheet).toBeVisible()
  await expect(sheet.getByTestId('onto-lane-agent')).toHaveCount(3)
  await expect(sheet.getByTestId('onto-lane-scope')).toHaveAttribute('data-scope', 'process')
  const sb = await sheet.boundingBox()
  expect(sb.x).toBeGreaterThanOrEqual(0)
  expect(sb.x + sb.width).toBeLessThanOrEqual(391)
  expect(await noOverflow()).toBe(true)
  await shot(page, '390-31-lane-sheet')
  // 회사 기본으로 바꾸려면 한 번 더(휴대폰에서도 넘치지 않게)
  await sheet.getByTestId('onto-lane-scope-company').click()
  await sheet.getByTestId('onto-lane-save').click()
  await expect(sheet.getByTestId('onto-lane-company-confirm')).toBeVisible()
  await sheet.getByTestId('onto-lane-company-confirm').scrollIntoViewIfNeeded()
  expect(await noOverflow()).toBe(true)
  await shot(page, '390-31-lane-company-confirm')
  await sheet.getByTestId('onto-lane-company-no').click()
  await page.keyboard.press('Escape')
  await page.goto(`/process-map?proc=${encodeURIComponent(KEY)}&view=bpmn`)
  await expect(page.getByTestId('onto-bpmn-lanes')).toBeVisible({ timeout: 20_000 })
  await page.locator('[data-testid=onto-bpmn-step][data-task="견적서 작성"]').click()
  await expect(page.getByTestId('onto-task-panel')).toBeVisible()
  await expect(page.getByTestId('onto-step-checkpoints-item')).toHaveCount(5)
  expect(await noOverflow()).toBe(true)
  await shot(page, '390-31-step-panel')
  expect(page.errors).toEqual([])
  await page.context().close()
})

test('F-PO-32 데스크톱 CLI — 레인의 템플릿 폴더가 담당자 컴퓨터의 단계에 읽기 전용으로 닿는다', async () => {
  test.setTimeout(180_000)
  // 정하윤 may read 「견적 템플릿」 (viewer) — 「회사 규정」 she may not: it is left out
  const tpl = FOLDERS['견적 템플릿']
  await S.api(KIM.token, `/folders/${tpl.slug}/members`, { method: 'POST', body: { type: 'user', id: HA.id, role: 'viewer' } })
  const up = await fetch(`http://127.0.0.1:${S.apiPort}/api/folders/${tpl.slug}/files?path=${encodeURIComponent('견적서 양식.md')}`, {
    method: 'POST', headers: { Authorization: `Bearer ${KIM.token}`, 'Content-Type': 'application/octet-stream' }, body: Buffer.from('# 견적서\n| 품목 | 수량 | 단가 |\n') })
  expect(up.ok).toBe(true)
  // a case of 「견적 요청 처리」 whose lanes were kept when it started (the lanes saved in F-PO-25), its 견적서 작성 step on 정하윤's computer
  const rows = await S.q(`select distinct on (role) role, mode, agents, wait_minutes, folders from pro_lane_agents where tenant_id=$1 and proc_key=$2 order by role, at desc`, [TENANT, KEY])
  const lane = (r) => ({ mode: r.mode, agents: r.agents, waitMinutes: r.wait_minutes, folders: r.folders, from: 'process' })
  const lanes = { at: new Date().toISOString(), processFolders: rows.find((r) => r.role === '*').folders, roles: Object.fromEntries(rows.filter((r) => r.role !== '*').map((r) => [r.role, lane(r)])) }
  const inst = await S.instance('견적 요청 처리 · 달빛커피 세미나', [{ id: 'quote', name: '견적서 작성', role: '영업',
    instruction: ['THINK :: 템플릿 폴더의 견적서 양식을 먼저 보자', 'WRITE_OUT 견적서.md :: | 대관 | 1 | 1,000,000원 |', 'SAY :: 견적서 초안을 만들었어요'].join('\n') }], [HA], { owner: KIM.id })
  // (an adopted process's case: 사람이 지켜봄)
  await S.q(`insert into pro_po_cases (tenant_id, bundle, entry_task, started_by, trigger, engine, instances, lanes, status, run_mode) values ($1,$2,'요청 접수',$3,$4,'bpm',$5,$6,'running','hotl')`,
    [TENANT, KEY, KIM.id, { kind: 'manual', subject: '달빛커피 세미나 견적' }, [inst.inst], JSON.stringify(lanes)])
  // her desktop app, linked (the computer the simulation knew only from the database is put away)
  await S.q(`update pro_local_devices set revoked_at=now() where tenant_id=$1 and user_id=$2`, [TENANT, HA.id])
  const log = []
  const pc = await S.pc(HA, { name: '정하윤 맥북 프로', log })
  const todo = await inst.step({ id: 'quote', name: '견적서 작성' }, HA, { agent: 'claude-code', offline: 'server', serverAgent: 'onto', agents: ['local:claude-code', 'local:codex', 'onto'] })
  try {
    // 견적서 작성 decides the amount's branch — a responsibility step: the case waits for a person even when 사람이 지켜봄; 김도현 says 「진행」
    const step = await waitFor(async () => (await S.q(`select id::text as id, state, why from pro_case_steps where todo_id=$1 and state='waiting'`, [todo]))[0], 60_000, 'the step waits')
    expect(step.why).toContain('responsible')
    await S.api(KIM.token, `/ontology/steps/${step.id}`, { method: 'POST', body: { action: 'go' } })
    const job = await S.settled(todo, 90_000).catch(async (e) => {
      console.log('[F-PO-32] jobs', JSON.stringify(await S.q('select state, agent, device_id, offline, error, sent_templates from pro_local_jobs where todo_id=$1', [todo])))
      console.log('[F-PO-32] todo', JSON.stringify(await S.q('select status, agent_orch, agent_config from todolist where id=$1', [todo])))
      console.log('[F-PO-32] runner', log.slice(-30).join('\n'))
      throw e
    })
    expect(job.state, JSON.stringify(job).slice(0, 400)).toBe('done')
    expect(job.agent).toBe('claude-code')
    expect((job.sent_templates || []).map((t) => t.label)).toEqual(['견적 템플릿'])
    // on the computer: <work folder>/.pgl-templates/견적 템플릿/견적서 양식.md, read only, not committed
    const found = []
    const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { const p = path.join(d, e.name); if (e.isDirectory()) walk(p); else if (e.name === '견적서 양식.md' && p.includes(`${path.sep}.pgl-templates${path.sep}견적 템플릿${path.sep}`)) found.push(p) } }
    walk(S.root)
    expect(found.length, '작업 폴더의 .pgl-templates/견적 템플릿/').toBeGreaterThan(0)
    expect(fs.statSync(found[0]).mode & 0o222).toBe(0)
    expect(fs.readFileSync(found[0], 'utf8')).toContain('| 품목 | 수량 | 단가 |')
    // the CLI was told where they are
    const calls = fs.readFileSync(S.fakeEnv.FAKE_CLI_LOG, 'utf8').trim().split('\n').map((l) => JSON.parse(l))
    expect(JSON.stringify(calls)).toContain('.pgl-templates/견적 템플릿/')
    expect(log.join('\n')).not.toMatch(/template .*:/)
  } finally { pc.stop() }
})

// 병목 보기의 재료(F-PO-33): 「견적 요청 처리」의 지도 건 — 끝난 건 8개(요청 접수 → 자료 조사(업무 에이전트가 끝까지) → 견적서 작성 → 대표 승인 →
// 고객 회신)와 열린 건 9개(견적서 작성에 6 · 대표 승인에 2 · 요청 접수에 1). 할 일(todolist)의 일 이름이 지도의 일이고, 시각 열은 한국 시각 벽시계.
// 걸린 시간은 근무 시간(평일 9~18시)으로 재므로, 건은 지난 평일의 근무 시간에 두고 견적서 작성은 2~6시간으로 고르지 않게(빠른 건 = 일, 나머지 = 기다림).
// 맡은 이가 여럿인 할 일도 엔진처럼(mapengine.js — user_id · username 은 쉼표 목록): 자료 조사 둘은 정하윤 컴퓨터의 Claude Code 가 끝까지
// [Claude Code, 정하윤], 열린 견적서 작성 둘은 AI 초안 [업무 에이전트, 정하윤]. 에이전트는 users.is_agent 인 사용자다
const FLOW_SEED = 'pf-flow'
const AGENT_ID = '00000000-0000-4000-8000-00000000a9e1'
const CLI_ID = '00000000-0000-4000-8000-00000000a9e2'
let flowSeeded = false
async function seedFlow() {
  // (F-PO-38 reads the same cases: seeded once)
  if (flowSeeded) return
  flowSeeded = true
  for (const [id, name, alias] of [[AGENT_ID, '업무 에이전트', 'onto-agent'], [CLI_ID, 'Claude Code', 'local-claude-code']]) {
    await S.q(`insert into users (id, username, email, tenant_id, is_agent, is_admin, is_draft, agent_type, alias, permission_ids) values ($1,$2,$3,$4,true,false,false,'agent',$5,'{}')
               on conflict (id, tenant_id) do nothing`, [id, name, `${alias}@${TENANT}`, TENANT, alias])
  }
  const CLI = { id: `${CLI_ID},${HA.id}`, name: 'Claude Code,정하윤', agent: true }
  const DRAFT = { id: `${AGENT_ID},${HA.id}`, name: '업무 에이전트,정하윤', mode: 'DRAFT' }
  const H = 3_600_000, D = 24 * H, KST = 9 * H, now = Date.now()
  // the weekdays before today, each at its midnight in Korea's clock
  const days = []
  for (let d = Math.floor((now + KST) / D) * D - KST - D; days.length < 12; d -= D) { const wd = new Date(d + KST).getUTCDay(); if (wd !== 0 && wd !== 6) days.push(d) }
  const ORDER = ['요청 접수', '자료 조사', '견적서 작성', '대표 승인', '고객 회신']
  const who = { '요청 접수': HA, '자료 조사': { id: AGENT_ID, name: '업무 에이전트', agent: true }, '견적서 작성': HA, '대표 승인': MUN, '고객 회신': HA }
  const hours = (task, i) => ({ '요청 접수': 0.5, '자료 조사': 0.1, '견적서 작성': [2, 3, 3.5, 4, 4.5, 5, 5.5, 6][i % 8], '대표 승인': 1, '고객 회신': 0.5 }[task])
  // open: the step index a case waits at (ORDER.length: done)
  const plan = [
    ...Array.from({ length: 8 }, (_, i) => ({ start: days[i + 1] + 9.5 * H, open: ORDER.length })),
    ...Array.from({ length: 6 }, (_, i) => ({ start: days[i % 3] + (10 + i * 0.5) * H, open: 2 })),
    ...Array.from({ length: 2 }, (_, i) => ({ start: days[i + 4] + 11 * H, open: 3 })),
    { start: days[0] + 16 * H, open: 0 },
  ]
  const kst = (ms) => `(to_timestamp(${(ms / 1000).toFixed(3)}) at time zone 'Asia/Seoul')`
  let n = 0
  for (const c of plan) {
    const i = n, inst = `${FLOW_SEED}-${n++}-${now}`
    const done = c.open >= ORDER.length
    await S.q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, status, tenant_id, participants) values ($1,$2,null,$3,$4,$5)`,
      [inst, `견적 요청 처리 · 시험 ${n}`, done ? 'COMPLETED' : 'RUNNING', TENANT, [HA.id, MUN.id]])
    await S.q(`insert into pro_po_cases (tenant_id, bundle, entry_task, started_by, trigger, engine, instances, status, run_mode, created_at) values ($1,$2,'요청 접수',$3,$4,'map',$5,$6,'hitl', to_timestamp($7))`,
      [TENANT, KEY, KIM.id, { kind: 'manual', subject: `시험 견적 ${n}`, seed: FLOW_SEED }, [inst], done ? 'done' : 'running', c.start / 1000])
    let t = c.start
    for (let k = 0; k <= Math.min(c.open, ORDER.length - 1); k++) {
      const task = ORDER[k], open = k === c.open
      const w = task === '자료 조사' && i < 2 ? CLI : task === '견적서 작성' && open && i >= 8 && i < 10 ? DRAFT : who[task]
      const end = open ? null : t + hours(task, i) * H
      await S.q(`insert into todolist (id, tenant_id, user_id, username, proc_inst_id, root_proc_inst_id, activity_id, activity_name, status, agent_mode, start_date, end_date)
                 values (gen_random_uuid(), $1, $2, $3, $4, $4, $5, $6, $7::todo_status, $8, ${kst(t)}, ${end ? kst(end) : 'null'})`,
        [TENANT, w.id, w.name, inst, `${FLOW_SEED}-${k}`, task, open ? 'IN_PROGRESS' : 'DONE', w.agent ? 'COMPLETE' : w.mode || null])
      if (end) t = end
    }
  }
}

test('F-PO-33 병목 보기를 BPMN 위에 — 병목 칠 · 꼬리표 · 굵은 흔한 길 · 범례, 지도 ↔ BPMN 에서 같은 패널, 시뮬레이션이 칠하는 동안은 시뮬레이션', async ({ browser }) => {
  test.setTimeout(180_000)
  await seedFlow()
  // the same analysis the panel reads: 견적서 작성 is the bottleneck (6 open, a person's step), 자료 조사 an agent's (its runs)
  const f = await S.api(KIM.token, `/ontology/flow?proc=${encodeURIComponent(KEY)}`)
  expect(f.bottleneck?.key, JSON.stringify(f.bottleneck)).toBe('견적서 작성')
  // (F-PO-32's desktop case may still hold its 견적서 작성 when this runs after it)
  const W = f.bottleneck.wip
  expect(W).toBeGreaterThanOrEqual(6)
  expect(f.agentSteps.map((a) => a.key)).toContain('자료 조사')
  expect(f.tasks.find((t) => t.key === '견적서 작성').time.grade).toBe('run')
  const keys = f.path.steps.map((s) => s.key)
  expect(keys.slice(0, 3), keys.join(' → ')).toEqual(['요청 접수', '자료 조사', '견적서 작성'])
  // 사람 · 에이전트마다(관리자): 정하윤은 한 줄(자기 행 · AI 초안 행 · 컴퓨터의 CLI 행이 한 사람) — 할 일 6 이상, 에이전트 줄은 에이전트의 이름만
  const R = f.resources.list
  expect(R.filter((r) => r.kind === 'person' && r.name === '정하윤')).toHaveLength(1)
  expect(R.find((r) => r.kind === 'person' && r.name === '정하윤').wip).toBeGreaterThanOrEqual(6)
  expect(R.find((r) => r.kind === 'agent' && r.name === '업무 에이전트')?.steps).toEqual(['자료 조사'])
  expect(R.find((r) => r.kind === 'agent' && r.name === 'Claude Code')?.userId).toBe(CLI_ID)
  expect(R.filter((r) => /,/.test(`${r.name}${r.userId || ''}`)), JSON.stringify(R)).toHaveLength(0)
  // 관리자가 아닌 사람(정하윤): 누가 어떤 할 일을 쥐고 있는지는 빼고 — 에이전트 줄(사용자 id 없이)과 사람 수만
  const fh = await S.api(HA.token, `/ontology/flow?proc=${encodeURIComponent(KEY)}`)
  expect(fh.resources.limited).toBe(true)
  expect(fh.resources.list.map((r) => r.name).sort()).toEqual(['Claude Code', '업무 에이전트'])
  expect(fh.resources.list.every((r) => r.kind === 'agent' && !('userId' in r))).toBe(true)
  expect(fh.resources.people, '정하윤 · 문태경 — 초안 행의 [에이전트, 사람] 을 두 사람으로 세지 않는다').toBe(2)
  for (const leak of ['정하윤', '문태경', HA.id, MUN.id]) expect(JSON.stringify(fh.resources)).not.toContain(leak)

  const page = await open(browser, KIM, WIDE, `/process-map?proc=${encodeURIComponent(KEY)}&view=flow`)
  const flowReads = []
  page.on('request', (r) => { if (r.url().includes('/api/ontology/flow?')) flowReads.push(Date.now()) })
  const panel = page.getByTestId('onto-flow')
  await expect(panel.getByTestId('onto-flow-bottleneck')).toHaveAttribute('data-task', '견적서 작성')
  await expect(panel.getByTestId('onto-flow-resources')).toContainText('정하윤')
  // 지도: 꼬리표 · 범례
  await expect(page.locator('[data-testid=onto-flow-badge][data-kind=bott]')).toHaveCount(1)
  await expect(page.getByTestId('onto-flow-legend')).toBeVisible()
  // the panel's element: still the same one after the switch (not mounted again — no second count)
  await panel.evaluate((el) => { el.dataset.keep = 'same' })
  const reads0 = flowReads.length
  await bpmnTab(page)
  const tab = page.getByTestId('onto-bpmn-tab')
  const task = (k) => tab.locator(`[data-testid=bpmn-task][data-task="${k}"]`)
  await expect(task('견적서 작성')).toHaveClass(/cs-fl-bott/)
  await expect(task('자료 조사')).toHaveClass(/cs-fl-agent/)
  await expect(task('대표 승인')).toHaveClass(/cs-fl-heat/)
  const bott = tab.locator('[data-testid=bpmn-flow-badge][data-kind=bott]:visible')
  await expect(bott).toHaveCount(1)
  await expect(bott).toContainText(`병목 · 할 일 ${W}`)
  await expect(bott).toContainText('보통')
  await expect(tab.locator('[data-testid=bpmn-flow-badge][data-kind=agent]:visible')).toContainText('에이전트')
  await expect(task('견적서 작성').locator('title')).toContainText(`지금 할 일 ${W}`)
  // 흔한 길: 요청 접수 → 자료 조사 의 흐름이 굵게(지도와 같은 색), 흔한 길이 아닌 흐름은 흐리게
  const idOf = (k) => task(k).getAttribute('data-element-id')
  const way = tab.locator(`[data-testid=bpmn-flow][data-source="${await idOf('요청 접수')}"][data-target="${await idOf('자료 조사')}"]`)
  await expect(way).toHaveClass(/cs-fl-path/)
  expect(await way.locator('.djs-visual > path').first().evaluate((el) => parseFloat(getComputedStyle(el).strokeWidth))).toBeGreaterThanOrEqual(3)
  expect(await tab.locator('.djs-connection.cs-fl-path').count()).toBeGreaterThanOrEqual(keys.length - 1)
  await expect(tab.getByTestId('onto-flow-legend')).toBeVisible()
  await expect(tab.getByTestId('onto-flow-legend')).toContainText('흔한 길')
  // the same panel (not mounted again), nothing read again by switching — at most the panel's own 10 s refresh may land in between
  await expect(panel).toHaveAttribute('data-keep', 'same')
  expect(flowReads.length - reads0, '탭을 바꿔도 병목 보기를 다시 셈하지 않는다').toBeLessThanOrEqual(1)
  await shot(page, '1280-33-bpmn-flow')
  // 고쳐 보기: 「견적서 작성」 AI 초안 먼저(사람의 일이 반으로) → BPMN 의 병목 꼬리표에도 「할 일 6 → n」
  await panel.locator('[data-testid=onto-plan-chip][data-kind=draft][data-task="견적서 작성"]').click()
  await expect(panel.getByTestId('onto-plan-result')).toBeVisible({ timeout: 20_000 })
  await expect(bott).toContainText('→')
  await shot(page, '1280-33-bpmn-flow-plan')
  // 지도로 돌아가도 같은 패널 · 같은 칠
  await page.getByTestId('onto-view-map').click()
  await expect(page.locator('[data-testid=onto-flow-badge][data-kind=bott]')).toContainText('→')
  await expect(panel).toHaveAttribute('data-keep', 'same')
  await bpmnTab(page)
  // 칠한 단계를 누르면 지도와 같은 단계 패널(칠은 그대로)
  await task('견적서 작성').click()
  await expect(page.getByTestId('onto-task-panel')).toBeVisible()
  await expect(page.locator('aside.side .tt b')).toHaveText('견적서 작성')
  await expect(task('견적서 작성')).toHaveClass(/cs-fl-bott/)
  await expect(task('견적서 작성')).toHaveClass(/cs-picked/)
  await page.locator('aside.side button[aria-label="닫기"]').click()
  await expect(panel).toBeVisible()
  // 시뮬레이션이 한 걸음씩 칠하는 동안은 시뮬레이션의 색만 — 병목 칠 · 꼬리표 · 범례는 쉰다
  await page.getByTestId('onto-bpmn-sim').click()
  const sim = page.locator('[data-testid=onto-sim-panel][data-mode=sim]')
  await expect(sim.getByTestId('onto-sim-run')).toHaveText('다시 돌려 보기', { timeout: 20_000 })
  await expect(tab.locator('[data-testid=bpmn-task][class*="cs-running"], [data-testid=bpmn-task][class*="cs-waiting"], [data-testid=bpmn-task][class*="cs-next"]').first()).toBeVisible()
  await expect(tab.locator('[data-testid=bpmn-task][class*="cs-fl-"]')).toHaveCount(0)
  await expect(tab.locator('[data-testid=bpmn-flow-badge]')).toHaveCount(0)
  await expect(tab.getByTestId('onto-flow-legend')).toHaveCount(0)
  await shot(page, '1280-33-bpmn-flow-sim')
  // 시뮬레이션을 닫으면 병목 보기가 돌아온다
  await page.locator('aside.side button[aria-label="닫기"]').click()
  await expect(panel).toBeVisible()
  await expect(task('견적서 작성')).toHaveClass(/cs-fl-bott/)
  await expect(bott).toHaveCount(1)
  await expect(tab.getByTestId('onto-flow-legend')).toBeVisible()
  expect(page.errors).toEqual([])
  await page.context().close()

  // 휴대폰 390: 그림 아래 레인 목록의 단계 단추마다 같은 색 · 꼬리표, 범례는 그림 아래, 가로 넘침 없음
  const phone = await open(browser, KIM, PHONE, `/process-map?proc=${encodeURIComponent(KEY)}&view=flow`)
  await expect(phone.getByTestId('onto-flow')).toBeVisible({ timeout: 20_000 })
  await phone.getByTestId('onto-view-bpmn').click()
  await expect(phone.getByTestId('onto-bpmn-lanes')).toBeVisible({ timeout: 20_000 })
  const step = phone.locator('[data-testid=onto-bpmn-step][data-task="견적서 작성"]').first()
  await expect(step).toHaveAttribute('data-mark', 'bott')
  await expect(step.getByTestId('onto-bpmn-step-flow')).toHaveText(`병목 · 할 일 ${W}`)
  await expect(phone.locator('[data-testid=onto-bpmn-step][data-task="자료 조사"]').first()).toHaveAttribute('data-mark', 'agent')
  await expect(phone.getByTestId('onto-bpmn-tab').getByTestId('onto-flow-legend')).toBeVisible()
  await expect(phone.locator('[data-testid=bpmn-task][data-task="견적서 작성"]')).toHaveClass(/cs-fl-bott/)
  expect(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  // the page makes room under the 병목 보기 sheet: the lane list scrolls up above it, the sheet stays open
  await phone.getByTestId('onto-bpmn-tab').getByTestId('onto-flow-legend').evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await calm(phone)
  const sheet = await phone.locator('aside.side.sheet').boundingBox()
  const box = await step.boundingBox()
  expect(box.y + box.height, '견적서 작성 단추가 시트 위에 보인다').toBeLessThanOrEqual(sheet.y)
  await shot(phone, '390-33-bpmn-flow')
  expect(phone.errors).toEqual([])
  await phone.context().close()
  // (the seed goes with the company at the end — afterAll)
})

// one pixel of what the screen shows: the screenshot decoded in the page (the suite has no PNG library) — [r, g, b, a]
async function pixel(page, x, y) {
  const b64 = (await page.screenshot({ clip: { x: Math.round(x), y: Math.round(y), width: 1, height: 1 } })).toString('base64')
  return page.evaluate(async (s) => {
    const bin = atob(s), a = new Uint8Array(bin.length)
    for (let i = 0; i < bin.length; i++) a[i] = bin.charCodeAt(i)
    const bmp = await createImageBitmap(new Blob([a], { type: 'image/png' }))
    const c = new OffscreenCanvas(bmp.width, bmp.height), g = c.getContext('2d')
    g.drawImage(bmp, 0, 0)
    return [...g.getImageData(0, 0, 1, 1).data]
  }, b64)
}
// the heat's red · orange · yellow (warm), or a plain box — light or dark, its red and blue about the same
const warm = ([r, , b]) => r - b >= 50
// a radial gradient's stops as drawn (the glow rect's fill url(#id) → its <stop>s)
const stopsOf = (glow) => glow.evaluate((el) => {
  const id = el.getAttribute('fill').slice(5, -1)
  return [...document.getElementById(id).querySelectorAll('stop')].map((s) => [s.getAttribute('offset'), s.getAttribute('stop-color'), Number(s.getAttribute('stop-opacity'))])
})
// the improve page's hottest bands (v ≥ 0.8): red core → orange → yellow → lime → green → clear
const RED_STOPS = [['0%', 'rgb(234,67,53)', 0.85], ['25%', 'rgb(251,140,0)', 0.75], ['45%', 'rgb(251,188,4)', 0.65], ['65%', 'rgb(156,204,101)', 0.55], ['80%', 'rgb(76,175,80)', 0.45], ['100%', 'rgb(76,175,80)', 0]]

test('F-PO-38 병목 보기의 열은 등고선 같은 색 띠 — 지도 · BPMN 탭 · 휴대폰 단계 단추가 개선 화면 열지도의 색으로, 병목만 빨간 가운데', async ({ browser }) => {
  test.setTimeout(180_000)
  await seedFlow()
  const page = await open(browser, KIM, WIDE, `/process-map?proc=${encodeURIComponent(KEY)}&view=flow`)
  await expect(page.getByTestId('onto-flow').getByTestId('onto-flow-bottleneck')).toHaveAttribute('data-task', '견적서 작성')
  // 지도: 일 아래 색 띠 — 견적서 작성(병목)은 빨간 가운데(띠 5개), 할 일이 없는 고객 회신은 초록만, 띠는 일보다 먼저(아래에) 그린다
  const mapGlow = (k) => page.locator(`[data-testid=onto-heat-glow][data-task="${k}"]`)
  await expect(mapGlow('견적서 작성')).toHaveAttribute('data-level', '4')
  await expect(mapGlow('고객 회신')).toHaveAttribute('data-level', '0')
  expect(Number(await mapGlow('대표 승인').getAttribute('data-level')), '병목이 아닌 일은 빨간 가운데에 닿지 않는다').toBeLessThan(4)
  expect(await stopsOf(mapGlow('견적서 작성'))).toEqual(RED_STOPS)
  expect((await stopsOf(mapGlow('고객 회신')))[0]).toEqual(['0%', 'rgb(76,175,80)', 0.45])
  expect(await page.getByTestId('onto-heat-layer').evaluate((g) => !!(g.compareDocumentPosition(document.querySelector('.map .nodes')) & Node.DOCUMENT_POSITION_FOLLOWING)), '띠는 일 아래').toBe(true)
  await expect(mapGlow('요청 접수')).toHaveAttribute('data-level', '0')
  // 화면 픽셀: 견적서 작성 상자 안(이름 왼쪽 여백)과 아래 둘레는 따뜻한 색 — 상자가 띠를 비춘다, 할 일 하나뿐인 요청 접수 상자 안은 그대로 밝다
  const mapBox = async (k) => { const r = page.locator(`.node[data-task="${k}"] > rect`).last(); await r.scrollIntoViewIfNeeded(); await calm(page); return r.boundingBox() }
  const mb = await mapBox('견적서 작성')
  expect(warm(await pixel(page, mb.x + 5, mb.y + mb.height / 2)), `견적서 작성 상자 안 ${await pixel(page, mb.x + 5, mb.y + mb.height / 2)}`).toBe(true)
  expect(warm(await pixel(page, mb.x + mb.width * 0.25, mb.y + mb.height + 9)), '견적서 작성 둘레').toBe(true)
  const mc = await mapBox('요청 접수')
  expect(warm(await pixel(page, mc.x + 5, mc.y + mc.height / 2)), `요청 접수 상자 안 ${await pixel(page, mc.x + 5, mc.y + mc.height / 2)}`).toBe(false)
  // 범례: 초록 → 빨강 띠
  expect(await page.getByTestId('onto-flow-legend-heat').evaluate((el) => getComputedStyle(el).backgroundImage)).toMatch(/linear-gradient.*rgba\(76, 175, 80, 0\.45\).*rgba\(234, 67, 53, 0\.85\)/)
  await expect(page.getByTestId('onto-flow-legend')).toContainText('붉을수록 많아요')
  await shot(page, '1280-38-map-heat-contour')

  // BPMN 탭: 같은 띠를 그림 아래 층에(단계 상자 · 이름은 위에), 칠의 뜻(cs-fl-*)과 꼬리표는 그대로
  await bpmnTab(page)
  const tab = page.getByTestId('onto-bpmn-tab')
  const task = (k) => tab.locator(`[data-testid=bpmn-task][data-task="${k}"]`)
  const bGlow = async (k) => tab.locator(`[data-testid=bpmn-heat-glow][data-element="${await task(k).getAttribute('data-element-id')}"]`)
  await expect(task('견적서 작성')).toHaveClass(/cs-fl-bott/)
  await expect(task('견적서 작성')).toHaveClass(/heat-glow/)
  await expect(await bGlow('견적서 작성')).toHaveAttribute('data-level', '4')
  await expect(await bGlow('고객 회신')).toHaveAttribute('data-level', '0')
  expect(await stopsOf(await bGlow('견적서 작성')), '지도와 같은 띠').toEqual(RED_STOPS)
  expect(await tab.locator('.layer-pgl-heat').evaluate((g) => !!(g.compareDocumentPosition(g.parentNode.querySelector('.djs-element')) & Node.DOCUMENT_POSITION_FOLLOWING)), '띠는 단계 아래 층').toBe(true)
  await expect(tab.locator('[data-testid=bpmn-flow-badge][data-kind=bott]:visible')).toHaveCount(1)
  await calm(page)
  const bb = await task('견적서 작성').locator('.djs-visual > rect').first().boundingBox(), bc = await task('요청 접수').locator('.djs-visual > rect').first().boundingBox()
  // inside a box, its lower left: the top left holds the user task's person mark (bpmn-js draws it there — a dark icon, not the box)
  const inside = (b) => [b.x + 10, b.y + b.height - 10]
  expect(warm(await pixel(page, ...inside(bb))), `BPMN 견적서 작성 상자 안 ${await pixel(page, ...inside(bb))}`).toBe(true)
  expect(warm(await pixel(page, bb.x + bb.width / 2, bb.y - 8)), 'BPMN 견적서 작성 위 둘레').toBe(true)
  expect(warm(await pixel(page, ...inside(bc))), `BPMN 요청 접수 상자 안 ${await pixel(page, ...inside(bc))}`).toBe(false)
  await shot(page, '1280-38-bpmn-heat-contour')
  // 시뮬레이션이 칠하는 동안은 띠도 쉬고, 닫으면 돌아온다
  await page.getByTestId('onto-bpmn-sim').click()
  await expect(page.locator('[data-testid=onto-sim-panel][data-mode=sim]').getByTestId('onto-sim-run')).toHaveText('다시 돌려 보기', { timeout: 20_000 })
  await expect(tab.locator('[data-testid=bpmn-heat-glow]')).toHaveCount(0)
  await expect(tab.locator('[data-testid=bpmn-task].heat-glow')).toHaveCount(0)
  await page.locator('aside.side button[aria-label="닫기"]').click()
  await expect(await bGlow('견적서 작성')).toHaveAttribute('data-level', '4')
  expect(page.errors).toEqual([])
  await page.context().close()

  // 휴대폰 390: 단계 단추의 바탕이 같은 띠 — 견적서 작성은 빨간 가운데, 고객 회신은 초록
  const phone = await open(browser, KIM, PHONE, `/process-map?proc=${encodeURIComponent(KEY)}&view=flow`)
  await expect(phone.getByTestId('onto-flow')).toBeVisible({ timeout: 20_000 })
  await phone.getByTestId('onto-view-bpmn').click()
  await expect(phone.getByTestId('onto-bpmn-lanes')).toBeVisible({ timeout: 20_000 })
  const step = (k) => phone.locator(`[data-testid=onto-bpmn-step][data-task="${k}"]`).first()
  await expect(step('견적서 작성')).toHaveAttribute('data-heat', '4')
  await expect(step('고객 회신')).toHaveAttribute('data-heat', '0')
  const bg = (k) => step(k).evaluate((el) => getComputedStyle(el).backgroundImage)
  expect(await bg('견적서 작성')).toMatch(/radial-gradient\(.*rgba\(234, 67, 53, 0\.85\) 0%, rgba\(251, 140, 0, 0\.75\) 25%/)
  expect(await bg('고객 회신')).toMatch(/radial-gradient\(.*rgba\(76, 175, 80, 0\.45\) 0%, rgba\(76, 175, 80, 0\) 100%\)/)
  await expect(step('견적서 작성')).toHaveAttribute('data-mark', 'bott')
  // the 병목 보기 sheet stays open over the bottom of the screen: scroll the lane list up above it (as F-PO-33) — scrollIntoViewIfNeeded
  // leaves the button where it already is, under the sheet, and the pixel read is the sheet's
  await phone.getByTestId('onto-bpmn-tab').getByTestId('onto-flow-legend').evaluate((el) => el.scrollIntoView({ block: 'start' }))
  await calm(phone)
  const sb = await step('견적서 작성').boundingBox()
  expect(sb.y + sb.height, '견적서 작성 단추가 시트 위에 보인다').toBeLessThanOrEqual((await phone.locator('aside.side.sheet').boundingBox()).y)
  expect(warm(await pixel(phone, sb.x + sb.width / 2, sb.y + 4)), '단추 가운데 위쪽').toBe(true)
  expect(await phone.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)).toBe(true)
  await shot(phone, '390-38-bpmn-heat-contour')
  expect(phone.errors).toEqual([])
  await phone.context().close()
})

test('F-PO-35 전체 화면은 BPMN 탭에서도 같은 것, 시뮬레이션은 지도 탭에서도 — 지도의 일 위에 한 걸음씩, 탭을 옮겨도 이어짐', async ({ browser }) => {
  const page = await open(browser, KIM, WIDE)
  const node = (k) => page.locator(`.node[data-task="${k}"]`)
  // 지도 탭: 시뮬레이션 단추 — 탭을 옮기지 않고 지도의 일을 칠한다
  await page.getByTestId('onto-map-sim').click()
  const sim = page.locator('[data-testid=onto-sim-panel][data-mode=sim]')
  await expect(sim.getByTestId('onto-sim-run')).toHaveText('다시 돌려 보기', { timeout: 20_000 })
  await expect(page.getByTestId('onto-view-tabs')).toHaveAttribute('data-view', 'map')
  await sim.getByTestId('onto-sim-amount').fill('1200')
  const answered = page.waitForResponse((r) => r.url().includes('/simulate') && r.request().method() === 'POST')
  await sim.getByTestId('onto-sim-run').click()
  await answered
  await sim.locator('[data-testid=onto-sim-step][data-task="견적서 작성"]').click()
  await expect(node('견적서 작성')).toHaveClass(/mk-sim(run|wait)/)
  await expect(node('요청 접수')).toHaveClass(/mk-simdone/)
  await expect(node('고객 회신')).toHaveClass(/mk-simnext/)
  // (꺼 둘 컴퓨터의 사람은 BPMN 탭을 거치지 않아도 보인다)
  await expect(sim.locator('[data-testid=onto-sim-offline]').first()).toBeVisible()
  await shot(page, '1280-35-map-simulation')
  // BPMN 탭으로 옮겨도 같은 걸음이 이어진다(패널은 그대로, 칠은 BPMN 의 단계에)
  await bpmnTab(page)
  await expect(sim).toBeVisible()
  const tab = page.getByTestId('onto-bpmn-tab')
  await expect(tab.locator('[data-testid=bpmn-task][data-task="견적서 작성"].cs-running, [data-testid=bpmn-task][data-task="견적서 작성"].cs-waiting')).toHaveCount(1)
  await page.locator('aside.side button[aria-label="닫기"]').click()
  await expect(sim).toHaveCount(0)
  // BPMN 탭의 전체 화면: 지도와 같은 전체 화면(이 그림만의 「크게 보기」는 없다) — 그림이 화면을 채운다
  await expect(tab.getByTestId('bpmn-big')).toHaveCount(0)
  const before = await tab.locator('.bpmn').boundingBox()
  await tab.getByTestId('onto-bpmn-fullscreen').click()
  await expect(page.locator('.pmap.full')).toBeVisible()
  await expect.poll(async () => (await tab.locator('.bpmn').boundingBox()).height).toBeGreaterThan(before.height + 80)
  const big = await tab.locator('.bpmn').boundingBox()
  expect(big.width, '그림이 화면 폭을 채운다').toBeGreaterThan(1280 - 40)
  expect(big.height, '그림이 화면 높이를 거의 채운다').toBeGreaterThan(860 - 160)
  await expect(tab.getByTestId('onto-bpmn-fullscreen')).toHaveText(/나가기/)
  await shot(page, '1280-35-bpmn-fullscreen')
  // Esc 로 나가고, BPMN 탭의 시뮬레이션 단추는 BPMN 탭에 머문다
  await page.keyboard.press('Escape')
  await expect(page.locator('.pmap.full')).toHaveCount(0)
  await tab.getByTestId('onto-bpmn-sim').click()
  await expect(sim).toBeVisible()
  await expect(page.getByTestId('onto-view-tabs')).toHaveAttribute('data-view', 'bpmn')
  expect(page.errors).toEqual([])
  await page.context().close()
})

// 2026-12-01 08:45 휴대폰 녹화: 「여기 세로모드에서는 스크롤이 되는데 이 프로세스 지도 메뉴에서 이렇게 가로 모드가 되면 스크롤이 안됩니다」 — 가로로 돌린
// 휴대폰(폭 915 > 휴대폰 배치 760, 높이 412)은 데스크톱 배치가 되는데, 그 배치는 창 높이에 묶여 스크롤이 없어 지도 칸이 아래로 잘려 있었다.
const LANDSCAPE = { viewport: { width: 915, height: 412 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2.625, locale: 'ko-KR' }
test('F-PO-36 휴대폰 가로 — 지도 · BPMN 화면이 아래로 스크롤되어 지도 칸이 화면 가득 보이고, 큰 창은 스크롤 없이 그대로', async ({ browser }) => {
  for (const [view, name] of [['', 'map'], ['&view=bpmn', 'bpmn']]) {
    const page = await open(browser, KIM, LANDSCAPE, `/process-map?proc=${encodeURIComponent(KEY)}${view}`)
    if (view) await expect(page.locator('.bpmn[data-ready="1"]')).toBeVisible({ timeout: 20_000 })
    const content = page.locator('.pmap > .content')
    const card = page.locator('.pmap > .content > .card')
    await expect(card).toBeVisible()
    const before = await content.evaluate((el) => ({ top: el.scrollTop, sh: el.scrollHeight, ch: el.clientHeight, oy: getComputedStyle(el).overflowY }))
    expect(before.oy).toBe('auto')
    expect(before.sh, '창보다 긴 화면').toBeGreaterThan(before.ch)
    await shot(page, `915x412-36-${name}-top`)
    // 손가락으로 올리듯(지도 칸 밖 — 제목 위에서): 화면이 내려가 지도 칸의 아래 끝까지 보인다
    const title = await page.locator('.pmap .head h1').boundingBox()
    await page.mouse.move(title.x + 20, title.y + 10)
    for (let i = 0; i < 6; i++) await page.mouse.wheel(0, 250)
    await expect.poll(() => content.evaluate((el) => el.scrollTop)).toBeGreaterThan(before.top + 100)
    await content.evaluate((el) => { el.scrollTop = el.scrollHeight })
    const box = await card.boundingBox()
    expect(box.height, '지도 칸은 화면 가득(가로 휴대폰 높이 412 - 96)').toBeGreaterThanOrEqual(300)
    expect(box.y + box.height, '지도 칸의 아래 끝이 화면 안').toBeLessThanOrEqual(412 + 1)
    // (the card's top too: a card taller than what is visible below the top bar would pass the bottom check alone — review #175)
    const below = await content.evaluate((el) => [...el.children].filter((c) => c.getBoundingClientRect().top >= el.querySelector(':scope > .card').getBoundingClientRect().bottom - 1)
      .map((c) => `${c.className}:${Math.round(c.getBoundingClientRect().height)}`).join(' '))
    expect(box.y, `지도 칸의 위 끝이 위 메뉴(76) 아래 — 칸 아래: ${below}`).toBeGreaterThanOrEqual(75)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '가로 넘침 없음').toBe(true)
    await shot(page, `915x412-36-${name}-scrolled`)
    // 도구 메뉴(보기 · 고치기)가 화면 왼쪽 밖으로 나가지 않는다 — 단추 줄이 따로 내려온 폭에서는 줄의 왼쪽에서 연다(review #175)
    await content.evaluate((el) => { el.scrollTop = 0 })
    for (const [g, label] of [['view', '보기'], ['fix', '고치기']]) {
      const btn = page.getByTestId(`onto-group-${g}`)
      await btn.click()
      await expect(btn).toHaveAttribute('aria-expanded', 'true')
      const pb = await page.locator('.tpop:visible').first().boundingBox()
      expect(pb.x, `「${label}」 메뉴의 왼쪽 끝`).toBeGreaterThanOrEqual(0)
      expect(pb.x + pb.width, `「${label}」 메뉴의 오른쪽 끝`).toBeLessThanOrEqual(915 + 1)
      await btn.click()
      await expect(btn).toHaveAttribute('aria-expanded', 'false')
    }
    expect(page.errors).toEqual([])
    await page.context().close()
  }
  // 큰 창(1280×860)은 예전처럼 한 화면 — 스크롤이 생기지 않고 지도 칸이 남은 높이를 채운다
  const wide = await open(browser, KIM, WIDE)
  const w = await wide.locator('.pmap > .content').evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight }))
  expect(w.sh).toBeLessThanOrEqual(w.ch + 1)
  const wb = await wide.locator('.pmap > .content > .card').boundingBox()
  expect(wb.height).toBeGreaterThan(400)
  await wide.context().close()
})

// 2026-12-03 시트(M-1201-09 다시): 「가로 모드에서 bpmn 설정시에는 여전히 스크롤 안됨」 — 가로로 돌린 휴대폰의 BPMN 탭은 데스크톱 배치였다: 그림은
// 읽히는 크기에서 흐름의 앞부분만 보이고 나머지는 마우스로 끌어야 했는데, 손가락으로는 끌리지 않았고(밀면 화면만 움직임) 그림 칸이 지도 칸
// 아래로 잘려 있었다. 아래 레인(재무 · 대표)과 오른쪽 단계의 설정(레인 시트 · 단계 패널)에 닿을 수 없었다. 높이 400 남짓의 창은 주소 창이
// 있는 휴대폰 브라우저(915×340)에서 지도 칸이 보이는 곳보다 커서, 연 패널의 머리(닫기)와 끝을 함께 볼 수 없었다.
const LANDSCAPES = [
  LANDSCAPE,
  { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 3, locale: 'ko-KR' },
  { viewport: { width: 915, height: 340 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2.625, locale: 'ko-KR' }, // 주소 창이 보이는 브라우저
]
// a finger's drag (Chromium's own touch scroll gesture — touch-action, the inner scroller first, then the page): dy < 0 brings up what is below
async function finger(page, x, y, dy) {
  page.cdp ||= await page.context().newCDPSession(page)
  await page.cdp.send('Input.synthesizeScrollGesture', { x: Math.round(x), y: Math.round(y), yDistance: Math.round(dy), gestureSourceType: 'touch', speed: 1600 })
}
// where an element shows: its box clipped by every box around it that clips (scroll panes, the card, the page under the top bar) and the window
const shown = (loc) => loc.evaluate((el) => {
  const r = el.getBoundingClientRect()
  let top = 0, bottom = innerHeight, left = 0, right = innerWidth
  for (let n = el.parentElement; n; n = n.parentElement) {
    const cs = getComputedStyle(n)
    if (cs.overflowY === 'visible' && cs.overflowX === 'visible') continue
    const b = n.getBoundingClientRect()
    top = Math.max(top, b.top); bottom = Math.min(bottom, b.bottom); left = Math.max(left, b.left); right = Math.min(right, b.right)
  }
  return { top: Math.round(r.top), bottom: Math.round(r.bottom), clipTop: Math.round(top), clipBottom: Math.round(bottom),
    whole: r.height > 0 && r.top >= top - 1 && r.bottom <= bottom + 1 && r.left >= left - 1 && r.right <= right + 1 }
})
// drag with a finger inside `area` until `target` shows whole — a drag at a time, at the middle of what shows of the area
async function dragTo(page, area, target, what, tries = 12) {
  for (let i = 0; ; i++) {
    const t = await shown(target)
    if (t.whole) return i
    expect(i, `${what}: 손가락으로 ${tries}번 밀어도 다 보이지 않음 ${JSON.stringify(t)}`).toBeLessThan(tries)
    const a = await shown(area)
    const b = await area.boundingBox()
    const y = (Math.max(a.top, a.clipTop) + Math.min(a.bottom, a.clipBottom)) / 2
    await finger(page, b.x + Math.min(b.width / 2, 160), y, t.bottom > t.clipBottom ? -170 : 170)
    await page.waitForTimeout(150)
  }
}
// screenshots: every step at 915×412, the tab and the lane sheet at 844×390 (915×340 is checked, not shot)
const snap = (page, name, what) => (name.startsWith('915x412') || (name.startsWith('844x390') && ['bpmn', 'lane-sheet-end'].includes(what)) ? shot(page, `${name}-${what}`) : null)
// the flow fitted whole in the diagram's box: no 「끌거나 스크롤해서 나머지를 봐요」, every step inside the box (after the fit that follows a resize)
async function fittedWhole(page, what) {
  await expect(page.getByTestId('bpmn-clipped'), `${what}: 잘린 그림 안내 없음`).toHaveCount(0)
  await expect.poll(() => page.locator('.bt .dg').evaluate((dg) => {
    const b = dg.getBoundingClientRect()
    const steps = [...dg.querySelectorAll('[data-testid=bpmn-task]')].map((t) => t.getBoundingClientRect())
    return `${steps.length}:${steps.every((r) => r.left >= b.left - 1 && r.right <= b.right + 1 && r.top >= b.top - 1 && r.bottom <= b.bottom + 1)}`
  }), { message: `${what}: 단계 6개가 모두 그림 칸 안` }).toBe('6:true')
}
// the desktop layout: no lane list, and each lane exactly one badge showing on the diagram
async function desktopLayout(page, what) {
  await expect(page.getByTestId('onto-bpmn-lanes'), `${what}: 레인 목록 없음`).toHaveCount(0)
  await expect(page.getByTestId('onto-bpmn-tab')).not.toHaveClass(/compact/)
  for (const role of ['영업', 'AI 리서처', '재무', '대표']) {
    const id = await laneEl(page, role).getAttribute('data-element-id')
    await expect(page.locator(`[data-testid=bpmn-badge][data-element="${id}"]:visible`), `${what}: 「${role}」 레인의 배지 하나`).toHaveCount(1)
  }
}
// the panel's last control (buttons, folds, pickers — whatever is last in it)
const lastControl = (side) => side.locator('.body').locator('button:visible, summary:visible, select:visible, input:visible, textarea:visible, a:visible').last()
// the page at its end (the map's card under the top bar): the panel's head — its close button — shows together with its last control
async function wholePanel(page, side, what) {
  await page.locator('.pmap > .content').evaluate((el) => { el.scrollTop = el.scrollHeight })
  expect((await shown(side.locator('header .x'))).whole, `${what}: 닫기 단추`).toBe(true)
  expect((await shown(lastControl(side))).whole, `${what}: 마지막 단추`).toBe(true)
}
test('F-PO-37 휴대폰 가로 — BPMN 탭은 그림 전체와 레인 목록, 손가락으로 밀어 맨 아래 레인 · 마지막 단계의 설정을 열고 패널마다 마지막 단추까지(전체 화면도), 큰 창은 그대로', async ({ browser }) => {
  test.setTimeout(600_000)
  for (const size of LANDSCAPES) {
    const { width: W, height: H } = size.viewport
    const name = `${W}x${H}-37`
    const page = await open(browser, KIM, size, `/process-map?proc=${encodeURIComponent(KEY)}&view=bpmn`)
    await expect(page.locator('.bpmn[data-ready="1"]')).toBeVisible({ timeout: 20_000 })
    const card = page.locator('.pmap > .content > .card')
    const side = page.locator('aside.side')
    // 그림은 흐름 전체를 낮게 — 지도 칸 아래로 잘리지 않고, 그 아래 레인 목록(휴대폰과 같은 것: 레인마다 배지와 단계 단추)
    const lanes = page.getByTestId('onto-bpmn-lanes')
    await expect(lanes, `${name}: BPMN 그림 아래 레인 목록`).toBeVisible()
    await expect(page.getByTestId('onto-bpmn-lane-row')).toHaveCount(4)
    await fittedWhole(page, name)
    const dg = await page.locator('.bt .dg').boundingBox()
    const cb = await card.boundingBox()
    expect(dg.y + dg.height, `${name}: 그림 칸의 아래 끝이 지도 칸 안`).toBeLessThanOrEqual(cb.y + cb.height + 1)
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1), '가로 넘침 없음').toBe(true)
    await snap(page, name, 'bpmn')
    // 손가락으로 밀어 맨 아래 레인의 마지막 단계(대표 승인)까지 — 누르면 단계 패널, 패널 안을 밀어 마지막 단추까지(닫기 단추도 함께 보임)
    const lastStep = page.getByTestId('onto-bpmn-step').last()
    await expect(lastStep).toHaveAttribute('data-task', '대표 승인')
    await dragTo(page, card, lastStep, `${name} 마지막 단계`)
    await snap(page, name, 'lanes-end')
    await lastStep.click()
    await expect(side).toBeVisible()
    await expect(side.getByTestId('onto-task-panel')).toBeVisible()
    await dragTo(page, side.locator('.body'), lastControl(side), `${name} 단계 패널의 마지막 단추`)
    await wholePanel(page, side, `${name} 단계 패널`)
    await snap(page, name, 'step-panel-end')
    await side.locator('header .x').click()
    await expect(side).toHaveCount(0)
    // 맨 아래 레인(대표)의 레인 시트 — 마지막 단추(프로세스 전체 템플릿 폴더)까지, 저장 단추도 손가락으로 닿는다
    const lastRow = page.getByTestId('onto-bpmn-lane-row').last()
    await dragTo(page, card, lastRow, `${name} 맨 아래 레인`)
    await lastRow.click()
    const sheet = page.locator('[data-testid=onto-lane-sheet][data-role="대표"]')
    await expect(sheet).toBeVisible()
    await dragTo(page, side.locator('.body'), sheet.getByTestId('onto-lane-save'), `${name} 레인 시트의 저장`)
    await dragTo(page, side.locator('.body'), lastControl(side), `${name} 레인 시트의 마지막 단추`)
    expect(await lastControl(side).evaluate((el) => !!el.closest('[data-testid=onto-lane-proc-folders]')), '레인 시트의 끝은 프로세스 전체 템플릿 폴더').toBe(true)
    await wholePanel(page, side, `${name} 레인 시트`)
    await snap(page, name, 'lane-sheet-end')
    await side.locator('header .x').click()
    // 시뮬레이션(탭의 도구 줄 — 목록을 내린 뒤에는 위로 밀어서) · 채택 전 점검(제목 줄)도 패널의 마지막 단추까지
    for (const [btn, what, file] of [['onto-bpmn-sim', '시뮬레이션', 'simulation'], ['onto-adopt-button', '채택 전 점검', 'adopt']]) {
      const b = page.getByTestId(btn)
      await dragTo(page, page.locator('.pmap > .content'), b, `${name} ${what} 단추`)
      await b.click()
      await expect(side.getByTestId('onto-sim-panel')).toBeVisible()
      await dragTo(page, side.locator('.body'), lastControl(side), `${name} ${what} 패널의 마지막 단추`)
      await wholePanel(page, side, `${name} ${what} 패널`)
      await snap(page, name, `${file}-end`)
      await side.locator('header .x').click()
      await expect(side).toHaveCount(0)
    }
    // 전체 화면: 그림 아래 레인 목록을 밀어 맨 아래 레인의 시트를 열고 마지막 단추까지
    const fsb = page.getByTestId('onto-bpmn-fullscreen')
    await dragTo(page, page.locator('.pmap > .content'), fsb, `${name} 전체 화면 단추`)
    await fsb.click()
    await expect(fsb).toHaveText(/나가기/)
    await expect(lanes).toBeVisible()
    // (전체 화면의 그림은 손가락 끌기를 그림이 받는다 — bpmn-touch-pan: 그림을 옮기고, 탭은 그림 아래 레인 목록을 밀어 내린다)
    await dragTo(page, lanes, lastRow, `${name} 전체 화면의 맨 아래 레인`)
    await lastRow.click()
    await expect(sheet).toBeVisible()
    await dragTo(page, side.locator('.body'), lastControl(side), `${name} 전체 화면 레인 시트의 마지막 단추`)
    await snap(page, name, 'full-lane-sheet-end')
    await side.locator('header .x').click()
    await page.keyboard.press('Escape')
    await expect(fsb).toHaveText(/전체 화면/)
    expect(page.errors).toEqual([])
    await page.context().close()
  }
  // 큰 창(1280×860)은 그대로: 그림 위 레인 배지, 레인 목록은 없음, 한 화면
  const wide = await open(browser, KIM, WIDE, `/process-map?proc=${encodeURIComponent(KEY)}&view=bpmn`)
  await expect(wide.locator('.bpmn[data-ready="1"]')).toBeVisible({ timeout: 20_000 })
  await expect(wide.getByTestId('onto-bpmn-lanes')).toHaveCount(0)
  await expect(await laneBadge(wide, '대표')).toBeVisible()
  const w = await wide.locator('.pmap > .content').evaluate((el) => ({ sh: el.scrollHeight, ch: el.clientHeight }))
  expect(w.sh).toBeLessThanOrEqual(w.ch + 1)
  await wide.context().close()
})

// 독립 검토(M-1201-09 다시): 배치는 「손가락 화면의 낮은 창」에서만 휴대폰처럼 — 마우스로 쓰는 낮은 데스크톱 창(DevTools를 붙인 창 · 확대한 노트북)은 데스크톱 배치.
// 휴대폰을 돌리면 폭(좁은 화면)과 높이(낮은 창)가 한 번에 바뀌어 그 사이에 데스크톱 배치가 한 번 그려지지 않고(목록을 다시 만들지 않고 그림 위 배지를
// 그리지 않음), 화면 키보드가 올라와 창이 낮아진 동안(안드로이드 앱의 태블릿)은 배치를 바꾸지 않는다.
test('F-PO-37b 돌려도 배치는 한 번만 바뀌고, 화면 키보드가 올라온 동안은 그대로, 마우스로 쓰는 낮은 창(1280×540)은 데스크톱 배치', async ({ browser }) => {
  const url = `/process-map?proc=${encodeURIComponent(KEY)}&view=bpmn`
  const page = await open(browser, KIM, { viewport: { width: 412, height: 915 }, hasTouch: true, isMobile: true, deviceScaleFactor: 2.625, locale: 'ko-KR' }, url)
  await expect(page.locator('.bpmn[data-ready="1"]')).toBeVisible({ timeout: 20_000 })
  const lanes = page.getByTestId('onto-bpmn-lanes')
  await expect(lanes).toBeVisible()
  // 세로 → 가로: 같은 목록이 그대로 남고(다시 만들지 않음), 그 사이에 그림 위 배지를 그리지 않는다
  await lanes.evaluate((el) => { el.dataset.keep = '1' })
  await page.evaluate(() => {
    window.__badges = 0
    new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) if (n.nodeType === 1 && (n.matches('[data-testid=bpmn-badge]') || n.querySelector('[data-testid=bpmn-badge]'))) window.__badges++ })
      .observe(document.body, { childList: true, subtree: true })
  })
  await page.setViewportSize({ width: 915, height: 412 })
  // (the turn has been processed: `low` appears only once the window is no longer narrow — before it, every check below already holds)
  await expect(page.getByTestId('onto-bpmn-tab')).toHaveClass(/\blow\b/)
  await expect(page.getByTestId('onto-bpmn-tab')).toHaveClass(/compact/)
  await expect(page.locator('[data-testid=onto-bpmn-lanes][data-keep="1"]'), '돌리는 동안 레인 목록을 다시 만들지 않음').toHaveCount(1)
  await fittedWhole(page, '915×412로 돌린 뒤')
  expect(await page.evaluate(() => window.__badges), '돌리는 동안 그림 위 배지를 그리지 않음').toBe(0)
  // 큰 창(손가락 화면 그대로): 데스크톱 배치 — 레인마다 배지 하나, 목록 없음
  await page.setViewportSize({ width: 1280, height: 860 })
  await desktopLayout(page, '1280×860으로 바꾼 뒤')
  // 태블릿(1280×800)에서 칸에 입력하는 중 화면 키보드가 올라와 창이 500으로 낮아져도 배치는 그대로, 키보드가 내려가면(입력을 마치면) 낮은 창의 배치로
  await page.setViewportSize({ width: 1280, height: 800 })
  await desktopLayout(page, '1280×800')
  await page.getByTestId('onto-bpmn-entry').focus()
  await page.setViewportSize({ width: 1280, height: 500 })
  await page.waitForTimeout(400)
  await desktopLayout(page, '키보드가 올라온 동안(1280×500)')
  await page.getByTestId('onto-bpmn-entry').evaluate((el) => el.blur())
  await expect(lanes, '키보드가 내려간 뒤 낮은 손가락 화면').toBeVisible()
  expect(page.errors).toEqual([])
  await page.context().close()
  // 마우스로 쓰는 낮은 창(1280×540 — DevTools를 붙인 창 · 확대한 노트북): 데스크톱 배치(그림 위 레인 배지, 레인 목록 없음)
  const desk = await open(browser, KIM, { viewport: { width: 1280, height: 540 }, locale: 'ko-KR' }, url)
  await expect(desk.locator('.bpmn[data-ready="1"]')).toBeVisible({ timeout: 20_000 })
  await desktopLayout(desk, '마우스 1280×540')
  await shot(desk, '1280x540-37b-mouse')
  expect(desk.errors).toEqual([])
  await desk.context().close()
})
