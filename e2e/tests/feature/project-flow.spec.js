// 프로젝트에서 찾아낸 흐름 — 프로젝트 패널의 「찾아낸 흐름」: 이미 있는 프로젝트 마이닝(handover_events 의 건 project:<방>)과 마일스톤 · 참여 · 포크 ·
// 인계를 어댑터가 마이닝 입력 꼴로 바꿔, 회사 지도와 같은 셈 · 그림으로 미리 보여 준다(스펙 openspec/specs/project-room 「찾아낸 흐름」 — change
// openspec/changes/project-process-preview, 서버 lib/projectFlow.js, 화면 ProjectFlow.vue). 2026-12-07 휴대폰 녹화: 「여기서 식별된 프로세스를
// 미리 좀 볼 수 있어도 좋고」, 피드백: 「기존에 존재하던 마이닝 기능과 추가될 부분을 명확히 해야함. 거의 추가될게 없어야 맞음」.
//   F-PFV-01 사건이 모자란 프로젝트(PC 1280): 「마일스톤」 아래 · 「사람」 위에 「찾아낸 흐름」 — 「사건이 N개 더 쌓이면 …」
//   F-PFV-02 사건이 모인 프로젝트를 열면 곧바로 단계(이름 · 역할) — 에이전트가 한 일(프로젝트 마이닝의 기록)이 AI 단계로, 모델 호출 · 저장 행 없음
//   F-PFV-03 「흐름도」: 지도 건 화면과 같은 BPMN(역할 레인) → 「접기」
//   F-PFV-04 주인의 「프로세스 지도로 보내기」: 이미 있는 「프로세스 지도로 보내」(sendByWords)가 방에 답함 · 「보낸 결과는 대화방의 카드에 나와요」
//   F-PFV-05 열어 둔 채 프로젝트가 움직이면(마일스톤을 더함) 새로 고치지 않아도 다시 셈
//   F-PFV-06 함께하는 사람: 같은 흐름을 보지만 「프로세스 지도로 보내기」는 없음(서버도 403)
//   F-PFV-07 휴대폰 390(밝은): 산출물 상자 안 「마일스톤」 아래에 흐름, 단계는 줄을 바꿔 옆으로 밀리지 않음
//   F-PFV-08 밤 테마(휴대폰 390 · PC 1280): 단계 이름이 배경보다 또렷함
// 자기 스택(lib/localStack.js: 회사 flow-ui 의 BFF + Vite, 8790 · 5190 부터 빈 포트)을 띄우고 지운다. 가짜 모델 · 판정 · deepagents 는 이 파일이 빈 포트에
// 띄운다 — 흐름에는 모델을 쓰지 않는다. 지어낸 사람: pro-rt-pfv-* 계정 둘(주인 · 참여자).
//   cd e2e && ~/.claude/tools/lite/reclock.sh run project-flow -- env RT_WORKERS=1 npx playwright test --project=feature tests/feature/project-flow.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/project-room/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR', timezoneId: 'Asia/Seoul' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'flow-ui'
const PORTS = [Number(process.env.RT_API_FROM) || 8790, Number(process.env.RT_WEB_FROM) || 5190]

// ---- the fake model: the page's other calls only (the flow asks none) ----
async function answerLlm(b) {
  if (b.logprobs) {
    const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
    const pick = [...all.matchAll(/^([A-Z])\) /gm)].map((m) => m[1]).at(-1) || 'A'
    return { body: { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.9), top_logprobs: [{ token: pick, logprob: Math.log(0.9) }] }] } }] } }
  }
  if (b.tools) return { content: 'DELEGATE' }
  return { content: b.response_format ? '{}' : 'OK' }
}
let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let S, OWN, MEM

test.beforeAll(async ({ browser }) => {
  test.setTimeout(420_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const judgePort = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (!req.url.startsWith('/judge')) { res.writeHead(404); return res.end() }
    const keys = (b.options || []).map((o) => o.key)
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify({ probabilities: { [keys.at(-1) || 'other']: 1 }, model: 'fake' }))
  }))
  const llmPort = await listen(http.createServer(async (req, res) => {
    const r = await answerLlm(await bodyOf(req))
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(JSON.stringify(r.body || { choices: [{ message: { role: 'assistant', content: r.content }, finish_reason: 'stop' }] }))
  }))
  const agentPort = await listen(http.createServer(async (req, res) => {
    await bodyOf(req)
    res.writeHead(200, { 'content-type': 'application/json' })
    res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]')
  }))
  S = await startStack({ tenant: TENANT, apiFrom: PORTS[0], webFrom: PORTS[1], env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${llmPort}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${agentPort}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE,
    PRO_JUDGE_URL: `http://127.0.0.1:${judgePort}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_TZ: 'Asia/Seoul',
  } })
  OWN = await S.person(`pro-rt-pfv-${TENANT}-owner@uengine.org`, '주인 가')
  MEM = await S.person(`pro-rt-pfv-${TENANT}-member@uengine.org`, '참여 나')
  for (const p of [OWN, MEM]) { await S.join(p); await S.api(p.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } }) }
  // (a fresh stack compiles the app the first time: warmed once, so the tests' own waits measure the app)
  const w = await open(browser, OWN, DESK)
  await w.goto('/chat', { timeout: 300_000 })
  await w.locator('[data-test="chat-composer"]').first().waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
})
test.afterAll(async () => {
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (S) {
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    if (OWN) {
      await S.q(`delete from handover_events where case_id in (select 'project:' || id::text from pro_threads where user_id=$1)`, [OWN.id]).catch(() => {})
      await S.q('delete from pro_project_forks where thread_id in (select id from pro_threads where user_id=$1)', [OWN.id]).catch(() => {})
      await S.q('delete from pro_project_members where thread_id in (select id from pro_threads where user_id=$1)', [OWN.id]).catch(() => {})
      await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [OWN.id]).catch(() => {})
      await S.q('delete from pro_threads where user_id=$1', [OWN.id]).catch(() => {})
    }
    await S.stop()
  }
})


// ---- a project and its events (an hour apart, ending an hour ago) ----
let clock = 0
const tick = () => new Date((clock += 3600_000)).toISOString()
const day = (n) => new Date(Date.now() + n * 86400000).toISOString().slice(0, 10)
const ITEMS = [{ id: 'a0000001', kind: 'due', title: '교재 초안 마감', date: day(5) }, { id: 'a0000002', kind: 'event', title: '1차 신입 교육', date: day(12) }]
async function project(title) {
  clock = Date.now() - 20 * 3600_000
  const [{ id }] = await S.q(`insert into pro_threads(user_id,kind,title,created_at) values ($1,'project',$2,$3) returning id`, [OWN.id, title, new Date(clock - 3600_000).toISOString()])
  return id
}
// a milestone change as projectMilestones.js keeps it (a note row: the list and what changed — the AI's fill, the owner's add)
async function milestone(tid, kind, by = 'assistant') {
  const at = tick()
  await S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'system','note',$2,$3)`,
    [tid, { projectMilestones: { v: 1, editedBy: by, updatedAt: at, items: ITEMS, change: { kind, by, at, text: kind } } }, at])
}
// the agent's work in the project as the process mining records it (server lib/projectMining.js — the case project:<room>)
async function work(tid, label) {
  await S.q(`insert into handover_events (tenant_id, case_id, origin_room_id, source, is_explicit, from_user_id, from_user_name, from_is_agent, to_user_id, to_user_name, to_is_agent,
    agent_orch, activity_label, next_activity_label, norm_activity_label, reason, artifact_refs, trigger_message_uuid, occurred_at)
    values ($1,$2,$2,'agent_delegation',false,$3,'agent',true,$3,'agent',true,'deepagents',$4,$4,$4,'프로젝트에서 한 일',$5,$6,$7)`,
    [TENANT, `project:${tid}`, OWN.id, label, JSON.stringify([{ type: 'origin', origin: 'project', thread: tid, kind: 'step', step: 1, by: OWN.id }]), `pfv-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, tick()])
}
// an invite and a join, two steps of the agent's work, a fork asked to merge and merged
async function grow(tid) {
  // (the room's lines, as projectMembers.js writes them, and the member's row — who may open the room)
  const line = (text, members) => S.q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'system','divider',$2,$3)`, [tid, { text, members }, tick()])
  await line('주인 가 님이 참여 나 님을 초대했어요 · 수락하면 함께해요', { event: 'invited', by: OWN.id, ids: [MEM.id] })
  await line('참여 나 님이 참여했어요', { event: 'joined', id: MEM.id })
  await S.q(`insert into pro_project_members(thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4) on conflict do nothing`, [tid, MEM.id, OWN.id, TENANT])
  await work(tid, '교재 초안 작성')
  await work(tid, '실습 자료 정리')
  const made = tick(), asked = tick(), merged = tick()
  await S.q(`insert into pro_project_forks(tenant_id, thread_id, conv, user_id, title, status, created_at, requested_at, merged_at, merged_by, updated_at)
    values ($1,$2,$3,$4,'교재 초안 손보기','merged',$5,$6,$7,$8,$7)`, [TENANT, tid, `conv-pfv-${Date.now().toString(36)}`, MEM.id, made, asked, merged, OWN.id])
}
const STEPS = ['AI가 마일스톤을 채움', '마일스톤 더함', '사람 초대', '참여', '교재 초안 작성', '실습 자료 정리', '작업본 만듦', '병합 요청', '병합']
const ROLES = ['AI', '주인', '주인', '참여자', 'AI', 'AI', '참여자', '참여자', '주인']
const flowRows = async (tid) => (await S.q(`select 1 from pro_messages where thread_id=$1 and (content ? 'projectFlow' or content ? 'projectFlowFound' or content ? 'projectFlowTemplate')`, [tid])).length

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
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
// the flow: in the right column's list where the page has room, else in the pile's box by the composer (opened)
async function flowBox(p) {
  await p.locator('[data-test="pile"], [data-testid="artifact-list"]').first().waitFor({ timeout: 90000 })
  if (await p.locator('[data-testid="artifact-list"]').count()) {
    const g = p.locator('[data-testid="artifact-list"] [data-test="project-flow"]')
    await g.waitFor({ timeout: 20000 })
    return g
  }
  const pile = p.locator('[data-test="pile"]')
  if ((await pile.getAttribute('aria-expanded')) !== 'true') await pile.click({ force: true })
  const g = p.locator('[data-test="pile-box"] [data-test="project-flow"]')
  await g.waitFor({ timeout: 20000 })
  return g
}
const stepNames = (g) => g.locator('[data-test="flow-step-name"]').allTextContents()
// WCAG 2 contrast: the text's colour against the average of its pill's pixels (mostly its background)
const lum = (c) => { const l = c.map((v) => { const x = v / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4 }); return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2] }
const contrast = (a, b) => { const [x, y] = [lum(a), lum(b)]; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05) }
async function inkOn(p, loc) {
  const ink = (await loc.evaluate((e) => getComputedStyle(e).color)).match(/\d+(\.\d+)?/g).slice(0, 3).map(Number)
  const box = await loc.evaluate((e) => { const r = e.closest('.sb').getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height } })
  const png = await p.screenshot({ clip: box })
  const probe = await p.context().newPage()
  try {
    const bg = await probe.evaluate(async (b64) => {
      const img = new Image(); img.src = `data:image/png;base64,${b64}`; await img.decode()
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height
      const x = c.getContext('2d'); x.drawImage(img, 0, 0)
      const d = x.getImageData(0, 0, c.width, c.height).data
      const s = [0, 0, 0]
      for (let k = 0; k < d.length; k += 4) { s[0] += d[k]; s[1] += d[k + 1]; s[2] += d[k + 2] }
      return s.map((v) => v / (d.length / 4))
    }, png.toString('base64'))
    return contrast(ink, bg)
  } finally { await probe.close() }
}

// ---------- F-PFV-01: too few events ----------
test('F-PFV-01 사건이 모자란 프로젝트: 마일스톤 아래 · 사람 위에 「찾아낸 흐름」 — 「사건이 N개 더 쌓이면」', async ({ browser }) => {
  const tid = await project('교육장 섭외')
  await milestone(tid, 'fill')
  await milestone(tid, 'add', 'person')
  const p = await open(browser, OWN, DESK)
  await p.goto(`/projects/${tid}`)
  const g = await flowBox(p)
  await expect(g).toHaveAttribute('data-state', 'few')
  await expect(g.locator('[data-test="flow-few"]')).toHaveText('에이전트가 한 일 · 마일스톤 · 참여 · 포크 같은 사건이 4개 더 쌓이면 흐름을 보여 드려요.')
  await expect(g.locator('[data-test="flow-steps"]')).toHaveCount(0)
  await expect.poll(() => p.evaluate(() => {
    const fl = document.querySelector('[data-test="project-flow"]')
    const box = fl?.closest('[data-testid="artifact-list"], [data-test="pile-box"]')
    const ms = box?.querySelector('[data-test="project-milestones"]')
    const people = box?.querySelector('[data-test="project-members"]')
    const before = (a, b) => !!(a && b && (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING))
    return { afterMilestones: before(ms, fl), beforePeople: !people || before(fl, people) }
  }), { timeout: 15000 }).toEqual({ afterMilestones: true, beforePeople: true })
  await g.scrollIntoViewIfNeeded()
  await shot(p, 'f-pfv-01-few')
  expect(p.errors).toEqual([])
  await p.context().close()
})

// ---------- F-PFV-02 ~ 06: one project with enough events ----------
let PRJ = null
test('F-PFV-02 사건이 모인 프로젝트를 열면 곧바로 단계와 역할 — 에이전트가 한 일은 AI 단계 · 모델 호출 · 저장 행 없음', async ({ browser }) => {
  PRJ = await project('신입 교육 준비')
  await milestone(PRJ, 'fill')
  await milestone(PRJ, 'add', 'person')
  await grow(PRJ)
  const p = await open(browser, OWN, DESK)
  await p.goto(`/projects/${PRJ}`)
  const g = await flowBox(p)
  await expect(g).toHaveAttribute('data-state', 'found')
  expect(await stepNames(g)).toEqual(STEPS)
  expect(await g.locator('[data-test="flow-step"] .sr').allTextContents()).toEqual(ROLES)
  await expect(g.locator('[data-test="flow-count"]')).toHaveText(String(STEPS.length))
  await expect(g.locator('[data-test="flow-meta"]')).toHaveText('사건 9개에서 찾았어요')
  await expect(g.locator('[data-test="flow-send"]')).toHaveText('프로세스 지도로 보내기')
  expect(await flowRows(PRJ)).toBe(0)
  await g.scrollIntoViewIfNeeded()
  await shot(p, 'f-pfv-02-found')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PFV-03 「흐름도」: 지도 건 화면과 같은 BPMN(역할 레인) → 「접기」', async ({ browser }) => {
  const p = await open(browser, OWN, DESK)
  await p.goto(`/projects/${PRJ}`)
  const g = await flowBox(p)
  await expect(g).toHaveAttribute('data-state', 'found')
  await g.locator('[data-test="flow-open"]').click()
  const bp = g.locator('[data-test="flow-bpmn"]')
  await expect(bp.locator('.bpmn').first()).toHaveAttribute('data-ready', '1', { timeout: 20000 })
  await expect(bp.locator('.djs-container')).toBeVisible()
  const all = (await bp.locator('.djs-element .djs-label, .djs-element text').allTextContents()).join(' ')
  for (const w of ['교재 초안 작성', '병합', '주인', '참여자', 'AI', '프로젝트 시작']) expect(all).toContain(w)
  await expect(g.locator('[data-test="flow-open"]')).toHaveText('접기')
  await g.scrollIntoViewIfNeeded()
  await shot(p, 'f-pfv-03-bpmn')
  await g.locator('[data-test="flow-open"]').click()
  await expect(bp).toHaveCount(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PFV-04 주인의 「프로세스 지도로 보내기」: 이미 있는 「프로세스 지도로 보내」가 방에 답함', async ({ browser }) => {
  const p = await open(browser, OWN, DESK)
  await p.goto(`/projects/${PRJ}`)
  const g = await flowBox(p)
  await g.locator('[data-test="flow-send"]').click()
  await expect(g.locator('[data-test="flow-sent"]')).toHaveText(/보낸 결과는 대화방의 카드에 나와요/)
  // (this stack has no company map: lib/projectMining.js sendByWords answers that in the room — with one, its onto-edit card)
  await expect(p.getByText('지금 회사 프로세스 지도가 연결되어 있지 않아 보내지 못했어요.')).toBeVisible({ timeout: 15000 })
  await g.scrollIntoViewIfNeeded()
  await shot(p, 'f-pfv-04-sent')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PFV-05 열어 둔 채 프로젝트가 움직이면 새로 고치지 않아도 다시 셈', async ({ browser }) => {
  const p = await open(browser, OWN, DESK)
  await p.goto(`/projects/${PRJ}`)
  const g = await flowBox(p)
  await expect(g.locator('[data-test="flow-meta"]')).toHaveText('사건 9개에서 찾았어요')
  // the owner adds a milestone (the milestones' own route — the room hears projectMilestones)
  await S.api(OWN.token, `/threads/${PRJ}/milestones`, { method: 'POST', body: { title: '리허설', date: day(9) } })
  await expect(g.locator('[data-test="flow-meta"]')).toHaveText('사건 10개에서 찾았어요', { timeout: 15000 })
  await g.scrollIntoViewIfNeeded()
  await shot(p, 'f-pfv-05-live')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PFV-06 함께하는 사람: 같은 흐름을 보지만 「프로세스 지도로 보내기」는 없음', async ({ browser }) => {
  const p = await open(browser, MEM, DESK)
  await p.goto(`/projects/${PRJ}`)
  const g = await flowBox(p)
  await expect(g).toHaveAttribute('data-state', 'found')
  expect((await stepNames(g)).slice(0, STEPS.length)).toEqual(STEPS)
  await expect(g.locator('[data-test="flow-send"]')).toHaveCount(0)
  const no = await S.api(MEM.token, `/threads/${PRJ}/flow/send`, { method: 'POST', body: {} }).catch((e) => e)
  expect(no.status).toBe(403)
  await g.scrollIntoViewIfNeeded()
  await shot(p, 'f-pfv-06-member')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PFV-07 휴대폰 390(밝은): 산출물 상자 안 마일스톤 아래 · 단계는 줄을 바꿔 옆으로 밀리지 않음', async ({ browser }) => {
  const p = await open(browser, OWN, PHONE)
  await p.goto(`/projects/${PRJ}`)
  const g = await flowBox(p)
  await expect(g).toHaveAttribute('data-place', 'pile')
  await expect(g).toHaveAttribute('data-state', 'found')
  await expect(g.locator('[data-test="flow-step"]')).toHaveCount(STEPS.length)
  const right = await g.evaluate((e) => e.getBoundingClientRect().right)
  expect(right).toBeLessThanOrEqual(390 + 1)
  await noSideScroll(p)
  await g.scrollIntoViewIfNeeded()
  await shot(p, 'f-pfv-07-phone')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-PFV-08 밤 테마(휴대폰 390 · PC 1280): 단계 이름이 배경보다 또렷함', async ({ browser }) => {
  const p = await open(browser, OWN, PHONE, { theme: 'dark' })
  await p.goto(`/projects/${PRJ}`)
  const g = await flowBox(p)
  await expect(g).toHaveAttribute('data-state', 'found')
  await g.scrollIntoViewIfNeeded()
  expect(await inkOn(p, g.locator('[data-test="flow-step-name"]').first())).toBeGreaterThanOrEqual(4.5)
  await noSideScroll(p)
  await shot(p, 'f-pfv-08-phone-dark')
  await p.context().close()
  const d = await open(browser, OWN, DESK, { theme: 'dark' })
  await d.goto(`/projects/${PRJ}`)
  const gd = await flowBox(d)
  await expect(gd).toHaveAttribute('data-state', 'found')
  await gd.scrollIntoViewIfNeeded()
  expect(await inkOn(d, gd.locator('[data-test="flow-step-name"]').first())).toBeGreaterThanOrEqual(4.5)
  await shot(d, 'f-pfv-08-desk-dark')
  expect(d.errors).toEqual([])
  await d.context().close()
})
