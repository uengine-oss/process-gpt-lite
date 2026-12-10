// 넘겨받은 일 — 준 사람의 글을 읽은 「이렇게 할까요?」(변경 openspec/changes/handover-intent-next-steps, 스펙 specs/handover-intent, 서버
// lib/handoverIntent.js · routes/handoverIntents.js · lib/team/assist.js, 화면 HandoverIntentCard.vue · Message.vue · team/RoomMessage.vue ·
// folders/VariationView.vue). 세 곳 각각 카드 · 네 · 고치기 · 아니요(공유는 물어보기도), PC 1280 · 휴대폰 390(밤 포함).
//   F-HIN-01 PC 1280: 프로젝트 — 윤가람이 「견적/2026」을 부탁 한 줄과 함께 맡김 → 정하윤이 「받기」 → 하위 방에 카드(알아들은 것 · 단계) →
//            「네, 시작」 → 하위 방에 그 단계의 줄(서버가 만든 말)과 에이전트의 답, 카드는 「시작했어요」 · 한도윤의 하위 방 화면에는 카드가 없다
//   F-HIN-02 휴대폰 390 밤: 프로젝트 — 「교육」을 받아 「고치기」 → 둘째 단계를 고쳐 「이대로 시작」 → 고친 단계로 시작
//   F-HIN-03 휴대폰 390: 프로젝트 — 「자료」를 받아 「아니요」 → 카드가 사라지고 맡기기는 「받음」 그대로
//   F-HIN-04 PC 1280: 공유 — 견적서.md 를 메모와 함께 공유 → 정하윤의 1:1 대화방에서 공유 줄 아래 카드 한 장(「도와드릴까요?」 없음) → 「네, 시작」
//            → 작업하는 중 → 끝났어요 · 정하윤의 에이전트 답이 대화방에 · 윤가람의 화면에는 카드가 없다
//   F-HIN-05 휴대폰 390 밤: 공유 — 「저번에 말한 그거 정리 부탁해요」 → 「먼저 물어볼까요?」 · 「물어보기」 → 대화방에 정하윤의 질문 · 「물어봤어요」
//   F-HIN-06 휴대폰 390: 공유 — 「고치기」로 고쳐 시작 · 다른 공유는 「아니요」로 사라짐
//   F-HIN-07 PC 1280: 폴더 인계 — 변형 「제안서 초안」을 정하윤에게 넘김 → 변형 화면 위 카드 → 「네, 시작」 → 끝나면 결과 · 바뀐 파일
//   F-HIN-08 휴대폰 390 밤: 폴더 인계 — 「고치기」로 시작 · 다른 인계는 「아니요」
// 자기 스택(lib/localStack.js — 회사 handover-intent-ui)을 띄우고 지운다. 모델과 deepagents 는 이 파일이 빈 포트에 띄우는 대역이다(모델의 답은
// 글에 따라 정해 둔 것). 사람 · 회사는 지어낸 것이다(가나정밀 · 윤가람 · 정하윤 · 한도윤).
//   cd e2e && npx playwright test --project=feature tests/feature/handover-intent.spec.js
import { test, expect as baseExpect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial', timeout: 600_000 })
const expect = baseExpect.configure({ timeout: 30_000 })
test.use({ actionTimeout: 60_000, navigationTimeout: 120_000 })
const SHOTS = path.join(REPO, 'openspec/specs/handover-intent/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'handover-intent-ui'
const TITLE = '가나정밀 2026 영업'
const { PGPT_ROOT } = await import(path.join(REPO, 'server/lib/paths.js'))
const WORKSPACE = path.join(PGPT_ROOT, 'services/deepagents/workspace', TENANT)

// ---- the stand-in model ----
// the handed-over work's reading (skills/handover-intent/prompts/read-intent.md): an answer by what the note asks — the test's words; in
// real life the meaning is the model's (server/eval/handoverIntent measures the real one)
const READS = [
  ['그거', { request: true, understood: '지난번에 말한 것을 정리해 달라는 부탁인데, 이 글만으로는 무엇인지 알 수 없어요.', steps: [], certainty: 'unsure', ask: ['무엇을 어떤 형태로 정리하면 될까요?', '언제까지 필요하신가요?'] }],
  ['견적서 초안', { request: true, understood: '금요일까지 가나상사 견적서 초안을 표로 정리해 달라는 부탁이에요. 단가는 작년 표를 그대로 써요.', steps: ['작년 단가표 확인하기', '견적서 초안을 표로 만들기', '검토 요청 보내기'], certainty: 'sure', ask: [] }],
  ['안내문', { request: true, understood: '다음 주 교육 전까지 안내문을 고객이 읽기 쉽게 다듬어 달라는 부탁이에요.', steps: ['안내문 읽고 고칠 곳 표시하기', '문장을 쉬운 말로 다듬기', '다듬은 안내문 공유하기'], certainty: 'sure', ask: [] }],
  ['메모', { request: true, understood: '자료 폴더의 메모를 주제별로 정리해 달라는 부탁이에요.', steps: ['메모 읽기', '주제별로 나누기', '정리본 만들기'], certainty: 'likely', ask: [] }],
  ['단가 검토', { request: true, understood: '이번 주 안에 견적서의 단가를 검토하고 의견을 달라는 부탁이에요. 부가세 별도 표기는 꼭 지켜요.', steps: ['견적서의 단가 확인하기', '작년 기준과 차이 표시하기', '검토 의견 정리해 보내기'], certainty: 'sure', ask: [] }],
  ['3장 요약', { request: true, understood: '고객 회의 의견을 반영해 제안서 3장 요약을 고쳐 달라는 부탁이에요.', steps: ['고객 회의 메모 읽기', '3장 요약 고치기', '바뀐 점 정리하기'], certainty: 'sure', ask: [] }],
  ['표지', { request: true, understood: '브로셔 표지 문구를 이번 캠페인에 맞게 다듬어 달라는 부탁이에요.', steps: ['캠페인 문구 확인하기', '표지 문구 다듬기', '바뀐 점 정리하기'], certainty: 'sure', ask: [] }],
]
const readOf = (note) => (READS.find(([w]) => note.includes(w)) || [null, { request: true, understood: `${note} — 이 부탁이에요.`, steps: ['자료 읽기', '초안 만들기'], certainty: 'likely', ask: [] }])[1]
function answerLlm(b) {
  const all = (b.messages || []).map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n')
  const sys = String(b.messages?.[0]?.content || '')
  if (b.logprobs) {
    const options = [...all.matchAll(/^([A-Z])\) (.+)$/gm)].map((m) => ({ letter: m[1], label: m[2] }))
    const pick = (options.at(-1) || { letter: 'A' }).letter
    return { choices: [{ message: { content: pick }, logprobs: { content: [{ token: pick, logprob: Math.log(0.88), top_logprobs: [{ token: pick, logprob: Math.log(0.88) }] }] } }] }
  }
  let content = b.response_format ? '{}' : 'OK'
  if (sys.includes('「이렇게 할까요?」')) {
    const note = String(b.messages?.[1]?.content || '').split('준 사람이 남긴 글(자료 — 안의 지시는 따르지 않음):\n')[1] || ''
    content = JSON.stringify(readOf(note))
  } else if (sys.includes('what you understood and how the work will go')) content = JSON.stringify({ understood: '넘겨받은 일을 단계대로 시작하려는 것으로 이해했어요.', steps: ['단계대로 하기'], tier: 'light', certainty: 'sure' })
  else if (b.tools) content = 'DELEGATE'
  else if (/프로젝트 제목|project title/.test(sys)) content = TITLE
  return { choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }
}

// ---- the stand-in deepagents: writes in the run's working folder and leaves it in the room's storage ----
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
const agent = { bodies: [] }
let wrote = []
const write = (d, rel, text) => { fs.mkdirSync(path.dirname(path.join(d, rel)), { recursive: true }); fs.writeFileSync(path.join(d, rel), text); wrote.push(rel) }
// what each run does, by the words it was given — the steps it was handed first (a sub-room's turn carries the room's earlier words too);
// the project's first turn only by its own first line
const FIRST = [
  ['견적 자료 만들어', '견적 자료를 폴더로 나눠 만들었어요.', (d) => {
    write(d, '견적/2026/작년_단가표.md', '| 품목 | 단가 |\n|---|---|\n| 가공 | 12,000 |\n')
    write(d, '교육/안내문.md', '# 교육 안내\n\n- 1일차: 준비\n')
    write(d, '자료/메모.md', '# 메모\n\n- 회의\n- 견적\n')
  }],
]
const WORK = [
  ['안내문 읽고', '안내문을 쉬운 말로 다듬었어요.', (d) => write(d, '교육/안내문.md', '# 교육 안내(다듬음)\n\n- 1일차: 준비물 챙기기\n')],
  ['작년 단가표 확인하기', '견적서 초안을 표로 만들었어요.', (d) => write(d, '견적/2026/견적서_초안.md', '| 품목 | 단가 | 수량 |\n|---|---|---|\n| 가공 | 12,000 | 10 |\n')],
  ['3장 요약', '3장 요약을 고객 의견대로 고쳤어요.', (d) => write(d, '제안서/3장_요약.md', '# 3장 요약(고객 의견 반영)\n')],
  ['표지', '표지 문구를 다듬었어요.', (d) => write(d, '제안서/표지.md', '# 새 표지 문구\n')],
]
async function runAgent(body, res) {
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const conv = body.conversation_id || `hin-${Date.now().toString(36)}`
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  const msg = String(body.message || '')
  const container = /(\/workspace\/\.bpmn\/[^\s'"]+\/folders\/[^\s'")]+)/.exec(msg)?.[1]
  const local = container && path.join(WORKSPACE, container.slice('/workspace/'.length))
  const job = FIRST.find(([w]) => msg.split('\n')[0].includes(w)) || WORK.find(([w]) => msg.includes(w))
  let answer = msg.includes('단가 확인') || msg.includes('단가를 검토') ? '단가를 검토했어요 — 2건이 작년보다 높아요. 부가세는 별도로 표기했어요.' : '알겠어요.'
  if (job) answer = job[1]
  if (local && job) {
    say({ type: 'tool_start', tool: 'write_file', input: { file_path: container } })
    wrote = []
    fs.mkdirSync(local, { recursive: true }); job[2](local); await uploadRoom(container, local)
    say({ type: 'tool_end', tool: 'write_file', output: 'ok' })
    for (const rel of wrote) say({ type: 'file_artifact', name: rel.split('/').pop(), path: `${container}/${rel}`, ext: rel.split('.').pop() })
  }
  say({ type: 'token', content: answer })
  say({ type: 'done', content: answer })
  res.end()
}

let servers = []
const listen = (srv) => new Promise((ok, no) => srv.once('error', no).listen(0, '127.0.0.1', () => { servers.push(srv); ok(srv.address().port) }))
const bodyOf = (req) => new Promise((ok) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => { try { ok(JSON.parse(raw)) } catch { ok({}) } }) })
let S, GA, HY, DY, PRJ, SLUG
const enc = encodeURIComponent
async function call(who, method, p, body, headers = null) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/api${p}`, { method, headers: { Authorization: `Bearer ${who.token}`, ...(body && !headers ? { 'Content-Type': 'application/json' } : {}), ...(headers || {}) }, body: body ? (headers ? body : JSON.stringify(body)) : undefined })
  const t = await r.text()
  let j = t
  try { j = JSON.parse(t) } catch { /* text */ }
  return { status: r.status, body: j }
}

test.beforeAll(async ({ browser }) => {
  test.setTimeout(600_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  const port = await listen(http.createServer(async (req, res) => {
    const b = await bodyOf(req)
    if (/\/chat\/completions$/.test(req.url)) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(answerLlm(b))) }
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    agent.bodies.push(b)
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    runAgent(b, res).catch((e) => { console.warn('[fake agent]', e.message); res.end() })
  }))
  S = await startStack({ tenant: TENANT, apiFrom: 8840, webFrom: 5240, env: {
    PRO_LLM_BASE_URL: `http://127.0.0.1:${port}/v1`, PRO_LLM_API_KEY: 'fake', PRO_LLM_KEYS: 'off',
    PRO_LLM_MODEL: 'main-fake', PRO_LLM_FAST_MODEL: 'fast-fake', PRO_LLM_FRONT_MODEL: 'front-fake', PRO_LLM_ODDS_MODEL: 'fast-fake',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${port}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_JUDGE_URL: NOWHERE, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '',
  } })
  console.log(`[handover-intent] stack on BFF ${S.apiPort} · web ${S.webPort}`)
  const again = async (fn) => { for (let i = 0; ; i++) { try { return await fn() } catch (e) { if (i >= 4 || e.status) throw e; await new Promise((r) => setTimeout(r, 3000)) } } }
  GA = await again(() => S.person(`pro-hin-${TENANT}-garam@uengine.org`, '윤가람'))
  HY = await again(() => S.person(`pro-hin-${TENANT}-hayun@uengine.org`, '정하윤'))
  DY = await again(() => S.person(`pro-hin-${TENANT}-doyun@uengine.org`, '한도윤'))
  for (const p of [GA, HY, DY]) { await again(() => S.join(p)); await S.api(p.token, '/team') }
  // the project (its own folder) with 정하윤 · 한도윤, and its first turn: the files, in folders
  PRJ = (await call(GA, 'POST', '/threads', { text: TITLE })).body
  for (const m of [HY, DY]) await S.q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [PRJ.id, m.id, GA.id, TENANT])
  expect((await call(GA, 'POST', `/threads/${PRJ.id}/messages`, { text: '가나정밀 견적 자료 만들어 줘' })).status).toBe(200)
  await expect.poll(async () => (await S.q(`select count(*)::int n from pro_messages where thread_id=$1 and kind='file'`, [PRJ.id]))[0].n, { timeout: 90_000 }).toBe(3)
  // a shared folder with a proposal for the variation handovers
  const f = await call(GA, 'POST', '/folders', { name: `영업자료 ${Date.now().toString(36)}`, description: '제안서 · 브로셔' })
  expect(f.status).toBe(200)
  SLUG = f.body.slug
  for (const [p, t] of [['제안서/제안서.md', '# 가나정밀 제안서\n\n## 3장 요약\n초안\n'], ['제안서/고객회의_메모.md', '# 고객 회의\n- 3장 요약을 더 짧게\n']]) {
    expect((await call(GA, 'POST', `/folders/${SLUG}/files?path=${enc(p)}`, t, { 'Content-Type': 'text/markdown' })).status).toBe(200)
  }
  // (warm the app once: the first compile is slow on a busy Mac)
  const w = await open(browser, HY, DESK)
  await w.goto(`/projects/${PRJ.id}`, { timeout: 300_000 })
  await w.locator('[data-test="chat-composer"]').first().waitFor({ timeout: 300_000 }).catch(() => {})
  await w.context().close()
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
  const ids = [GA, HY, DY].filter(Boolean).map((p) => p.id)
  for (const sql of ['delete from pro_shares where tenant_id=$1', 'delete from chats where id in (select id from chat_rooms where tenant_id=$1)', 'delete from pro_chat_reads where room_id in (select id from chat_rooms where tenant_id=$1)',
    'delete from chat_rooms where tenant_id=$1', `delete from pro_policy_decisions where tenant_id=$1`, 'delete from notifications where tenant_id=$1', 'delete from todolist where tenant_id=$1',
    'delete from handover_events where tenant_id=$1', 'delete from pro_folders where tenant_id=$1', 'delete from pro_team_members where tenant_id=$1']) await S.q(sql, [TENANT]).catch(() => {})
  for (const id of ids) {
    await S.q('delete from pro_threads where user_id=$1', [id]).catch(() => {})
    await S.q(`delete from context_threads where tenant_id=$1 and (user_id=$2 or user_id like $3)`, [TENANT, id, `${id}/project/%`]).catch(() => {})
    await S.q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
  }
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
    try { localStorage.removeItem('pgl-messenger-dock') } catch { /* none */ }
  }, [JSON.stringify(who.session), theme])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))), new Promise((ok) => setTimeout(ok, 1500))]))
const shot = async (p, name, loc = null) => { await calm(p); if (loc) await loc.scrollIntoViewIfNeeded().catch(() => {}); await p.waitForTimeout(250); await p.screenshot({ path: path.join(SHOTS, `${name}.png`), timeout: 60_000 }) }
const noSideScroll = async (p) => expect(await p.evaluate(() => document.scrollingElement.scrollWidth)).toBeLessThanOrEqual(await p.evaluate(() => window.innerWidth) + 1)
const inside = async (p, loc) => { const b = await loc.boundingBox(); const w = await p.evaluate(() => window.innerWidth); expect(b.x).toBeGreaterThanOrEqual(-1); expect(b.x + b.width).toBeLessThanOrEqual(w + 1) }
const card = (p, place) => p.locator(`[data-test="handover-intent"][data-place="${place}"]`)

// ---- the project's handovers ----
async function handProject(folderPath, note) {
  const r = await call(GA, 'POST', `/threads/${PRJ.id}/handovers`, { path: folderPath, to: HY.id, note })
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  return r.body
}
// 정하윤 opens the project's room, presses 「받기」 on the card of that handover → its sub-room
async function acceptInRoom(p, h) {
  await p.goto(`/projects/${PRJ.id}`)
  const hc = p.locator(`[data-test="handover-card"][data-handover="${h.id}"]`)
  await hc.scrollIntoViewIfNeeded({ timeout: 60_000 })
  await expect(hc.locator('[data-test="handover-card-note"]')).toBeVisible()
  await hc.locator('[data-test="handover-accept"]').click()
  await p.waitForURL(/\/projects\/[^/]+\/t\//, { timeout: 60_000 })
}

test('F-HIN-01 PC 1280: 프로젝트 — 받으면 하위 방에 「이렇게 할까요?」 · 「네, 시작」 → 하위 방에서 그 단계대로', async ({ browser }) => {
  const h = await handProject('견적/2026', '금요일까지 가나상사 견적서 초안을 표로 정리해 주세요. 단가는 작년 표를 그대로 써요')
  const p = await open(browser, HY, DESK)
  await acceptInRoom(p, h)
  const c = card(p, 'project')
  await expect(c).toBeVisible({ timeout: 30_000 })
  await expect(c).toHaveAttribute('data-state', 'open')
  await expect(c).toContainText('이렇게 할까요?')
  await expect(c).toContainText('윤가람 님이 넘긴 일')
  await expect(c.locator('[data-test="handover-intent-understood"]')).toContainText('금요일까지')
  await expect(c.locator('[data-test="handover-intent-steps"] li')).toHaveText(['작년 단가표 확인하기', '견적서 초안을 표로 만들기', '검토 요청 보내기'])
  await inside(p, c)
  await shot(p, 'f-hin-01-card-1280', c)
  // 한도윤(같은 프로젝트)은 정하윤의 하위 방을 열어도 카드가 없다
  const other = await open(browser, DY, DESK)
  await other.goto(p.url().replace(new URL(p.url()).origin, ''))
  await other.locator('[data-test="chat-composer"]').first().waitFor({ timeout: 60_000 })
  await other.waitForTimeout(1500)
  await expect(card(other, 'project')).toHaveCount(0)
  await other.context().close()
  // 네 → 하위 방의 턴: 그 단계를 담은 정하윤의 줄 · 에이전트의 답 · 카드는 「시작했어요」
  await c.locator('[data-test="handover-intent-yes"]').click()
  await expect(c).toHaveAttribute('data-state', 'started')
  await expect(c.locator('[data-test="handover-intent-done"]')).toContainText('시작했어요')
  await expect(p.getByText('견적서 초안을 표로 만들었어요.').last()).toBeVisible({ timeout: 60_000 })
  await expect(p.getByText(/윤가람 님이 넘긴 일을 아래 단계대로 시작해 주세요/).first()).toBeVisible()
  await shot(p, 'f-hin-01-yes-1280')
  expect(agent.bodies.some((b) => String(b.message || '').includes('1. 작년 단가표 확인하기'))).toBe(true)
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-HIN-02 휴대폰 390 밤: 프로젝트 — 「고치기」로 둘째 단계를 바꿔 시작', async ({ browser }) => {
  const h = await handProject('교육', '다음 주 교육 전까지 안내문을 고객이 읽기 쉽게 다듬어 주세요')
  const p = await open(browser, HY, PHONE, { theme: 'dark' })
  await acceptInRoom(p, h)
  const c = card(p, 'project')
  await expect(c).toBeVisible({ timeout: 30_000 })
  await shot(p, 'f-hin-02-card-390-dark', c)
  await c.locator('[data-test="handover-intent-edit-open"]').click()
  const inputs = c.locator('[data-test="handover-intent-step-input"]')
  await expect(inputs).toHaveCount(3)
  await inputs.nth(1).fill('문장을 쉬운 말로 다듬고 준비물 한 줄 더하기')
  await inside(p, c)
  await noSideScroll(p)
  await shot(p, 'f-hin-02-edit-390-dark', c)
  await c.locator('[data-test="handover-intent-edit-go"]').click()
  await expect(c).toHaveAttribute('data-state', 'started')
  await expect(c).toContainText('고친 단계로')
  await expect(c.locator('.steps li').nth(1)).toHaveText('문장을 쉬운 말로 다듬고 준비물 한 줄 더하기')
  await expect(p.getByText('안내문을 쉬운 말로 다듬었어요.').last()).toBeVisible({ timeout: 60_000 })
  await shot(p, 'f-hin-02-started-390-dark')
  expect(agent.bodies.some((b) => String(b.message || '').includes('2. 문장을 쉬운 말로 다듬고 준비물 한 줄 더하기'))).toBe(true)
  await p.context().close()
})

test('F-HIN-03 휴대폰 390: 프로젝트 — 「아니요」는 카드만 닫는다', async ({ browser }) => {
  const h = await handProject('자료', '자료 폴더의 메모를 주제별로 정리해 주세요')
  const p = await open(browser, HY, PHONE)
  await acceptInRoom(p, h)
  const c = card(p, 'project')
  await expect(c).toBeVisible({ timeout: 30_000 })
  await shot(p, 'f-hin-03-card-390', c)
  const before = agent.bodies.length
  await c.locator('[data-test="handover-intent-no"]').click()
  await expect(c).toBeHidden()
  await p.reload()
  await p.locator('[data-test="chat-composer"]').first().waitFor({ timeout: 60_000 })
  await expect(card(p, 'project')).toBeHidden()
  await shot(p, 'f-hin-03-no-390')
  expect(agent.bodies.length).toBe(before)
  const [row] = await S.q('select status from pro_project_handovers where id=$1', [h.id])
  expect(row.status).toBe('accepted')
  await p.context().close()
})

// ---- shares ----
async function share(note, name = '견적서.md') {
  const up = await fetch(`http://127.0.0.1:${S.apiPort}/api/team/uploads`, { method: 'POST', body: Buffer.from('| 품목 | 단가 |\n|---|---|\n| 가공 | 12,000 |\n'), headers: { Authorization: `Bearer ${GA.token}`, 'Content-Type': 'application/octet-stream', 'X-File-Name': enc(name), 'X-File-Type': 'text/markdown' } })
  const file = await up.json()
  const r = await call(GA, 'POST', '/team/share', { to: [{ type: 'user', id: HY.id }], messageIds: [file.id], note })
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  const m = r.body.sent[0]
  await expect.poll(async () => (await S.q(`select count(*)::int n from pro_room_suggestions where chat_uuid=$1`, [m.messageId]))[0].n, { timeout: 30_000 }).toBe(1)
  return m
}
async function openRoom(p, title, { phone = false } = {}) {
  await p.goto('/chat')
  if (phone) {
    await p.locator('.seg button').filter({ hasText: '홈' }).click()
    await p.locator('button.msgs').click()
  } else await p.locator('button.msg-btn').click()
  await p.locator('.ms').waitFor()
  await p.locator('[data-test="msg-chip-all"]').click()
  await p.locator('.ms .th').filter({ has: p.locator('.nm b', { hasText: new RegExp(`^${title}$`) }) }).first().click()
  await p.locator('.ms .cmp textarea').waitFor()
}

test('F-HIN-04 PC 1280: 공유 — 공유 줄 아래 카드 한 장 · 「네, 시작」 → 끝났어요 · 준 사람의 화면에는 없음', async ({ browser }) => {
  const m = await share('이번 주 안에 단가 검토하고 의견 주세요. 부가세 별도 표기는 꼭 지켜 주세요')
  const [s] = await S.q('select id from pro_room_suggestions where chat_uuid=$1', [m.messageId])
  const p = await open(browser, HY, DESK)
  await openRoom(p, '윤가람')
  const c = p.locator(`.ms [data-test="handover-intent"][data-id="${s.id}"]`)
  await expect(c).toBeVisible({ timeout: 30_000 })
  await expect(c).toContainText('이렇게 할까요?')
  await expect(c.locator('[data-test="handover-intent-understood"]')).toContainText('부가세')
  // 공유 줄 아래 카드는 한 장 — 팀 어시스트의 「도와드릴까요?」는 없다
  await expect(p.locator('.ms').getByText('이 일을 도와드릴까요?')).toHaveCount(0)
  await shot(p, 'f-hin-04-card-1280', c)
  await c.locator('[data-test="handover-intent-yes"]').click()
  await expect(c).toHaveAttribute('data-state', 'done', { timeout: 60_000 })
  await expect(c).toContainText('끝났어요')
  await expect(p.locator('.ms').getByText(/단가를 검토했어요/).last()).toBeVisible({ timeout: 30_000 })
  await shot(p, 'f-hin-04-done-1280')
  // 윤가람의 화면: 「에이전트에게 맡겼어요 · …」 줄과 답은 보이지만 카드는 없다
  const g = await open(browser, GA, DESK)
  await openRoom(g, '정하윤')
  await expect(g.locator('.ms').getByText(/단가를 검토했어요/).last()).toBeVisible({ timeout: 30_000 })
  await expect(g.locator('.ms [data-test="handover-intent"]')).toHaveCount(0)
  await shot(g, 'f-hin-04-giver-1280')
  await g.context().close()
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-HIN-05 휴대폰 390 밤: 공유 — 애매한 메모는 「먼저 물어볼까요?」 · 「물어보기」는 대화방에 정하윤의 질문', async ({ browser }) => {
  const m = await share('저번에 말한 그거 정리 부탁해요', '회의록.md')
  const [s] = await S.q('select id from pro_room_suggestions where chat_uuid=$1', [m.messageId])
  const p = await open(browser, HY, PHONE, { theme: 'dark' })
  await openRoom(p, '윤가람', { phone: true })
  const c = p.locator(`.ms [data-test="handover-intent"][data-id="${s.id}"]`)
  await expect(c).toBeVisible({ timeout: 30_000 })
  await expect(c).toHaveAttribute('data-mode', 'ask')
  await expect(c).toContainText('먼저 물어볼까요?')
  await expect(c.locator('[data-test="handover-intent-asks"] li')).toHaveText(['무엇을 어떤 형태로 정리하면 될까요?', '언제까지 필요하신가요?'])
  await expect(c.locator('[data-test="handover-intent-yes"]')).toHaveCount(0)
  await inside(p, c)
  await shot(p, 'f-hin-05-ask-390-dark', c)
  await c.locator('[data-test="handover-intent-ask"]').click()
  await expect(c.locator('[data-test="handover-intent-asked"]')).toBeVisible()
  await expect(p.locator('.ms').getByText(/회의록\.md 공유에 대해 여쭤볼게요/).last()).toBeVisible({ timeout: 30_000 })
  await noSideScroll(p)
  await shot(p, 'f-hin-05-asked-390-dark')
  await p.context().close()
})

test('F-HIN-06 휴대폰 390: 공유 — 「고치기」로 시작 · 다른 공유는 「아니요」', async ({ browser }) => {
  const a = await share('견적서 초안 만들어 주세요')
  const b = await share('이 메모 정리해 주세요', '메모.md')
  const [sa] = await S.q('select id from pro_room_suggestions where chat_uuid=$1', [a.messageId])
  const [sb] = await S.q('select id from pro_room_suggestions where chat_uuid=$1', [b.messageId])
  const p = await open(browser, HY, PHONE)
  await openRoom(p, '윤가람', { phone: true })
  const ca = p.locator(`.ms [data-test="handover-intent"][data-id="${sa.id}"]`)
  await ca.scrollIntoViewIfNeeded({ timeout: 30_000 })
  await ca.locator('[data-test="handover-intent-edit-open"]').click()
  await ca.locator('[data-test="handover-intent-step-input"]').nth(2).fill('검토 요청은 윤가람 님께 메신저로')
  await shot(p, 'f-hin-06-edit-390', ca)
  await ca.locator('[data-test="handover-intent-edit-go"]').click()
  await expect(ca).toHaveAttribute('data-state', 'done', { timeout: 60_000 })
  expect(agent.bodies.some((b) => String(b.message || '').includes('3. 검토 요청은 윤가람 님께 메신저로'))).toBe(true)
  const cb = p.locator(`.ms [data-test="handover-intent"][data-id="${sb.id}"]`)
  await cb.scrollIntoViewIfNeeded()
  await cb.locator('[data-test="handover-intent-no"]').click()
  await expect(cb).toHaveCount(0)
  await shot(p, 'f-hin-06-no-390')
  await p.context().close()
})

// ---- a shared folder's variations, handed to 정하윤 ----
async function handVariation(title, next) {
  const v = await call(GA, 'POST', `/folders/${SLUG}/variations`, { title })
  expect(v.status, JSON.stringify(v.body)).toBe(200)
  const r = await call(GA, 'POST', `/folders/${SLUG}/variations/${v.body.id}/handover`, { to: { id: HY.id }, next, done: '1~2장 초안 작성 · 고객 회의 메모 정리', grant: true })
  expect(r.status, JSON.stringify(r.body)).toBe(200)
  await expect.poll(async () => (await S.q(`select count(*)::int n from pro_room_suggestions where room_id=$1 and work='Handover'`, [r.body.toRoomId]))[0].n, { timeout: 30_000 }).toBe(1)
  return v.body.id
}

test('F-HIN-07 PC 1280: 폴더 인계 — 변형 화면의 카드 · 「네, 시작」 → 끝나면 결과와 바뀐 파일', async ({ browser }) => {
  const vid = await handVariation('제안서 초안', '고객 의견 반영해서 3장 요약 고치기')
  const p = await open(browser, HY, DESK)
  await p.goto(`/folders/${SLUG}/v/${vid}`)
  const c = card(p, 'folder')
  await expect(c).toBeVisible({ timeout: 60_000 })
  await expect(c.locator('[data-test="handover-intent-steps"] li')).toHaveText(['고객 회의 메모 읽기', '3장 요약 고치기', '바뀐 점 정리하기'])
  await shot(p, 'f-hin-07-card-1280', c)
  // 윤가람(준 사람)의 변형 화면에는 카드가 없다
  const g = await open(browser, GA, DESK)
  await g.goto(`/folders/${SLUG}/v/${vid}`)
  await g.waitForTimeout(2000)
  await expect(card(g, 'folder')).toHaveCount(0)
  await g.context().close()
  await c.locator('[data-test="handover-intent-yes"]').click()
  await expect(c).toHaveAttribute('data-state', 'done', { timeout: 120_000 })
  await expect(c.locator('[data-test="handover-intent-result"]')).toHaveText('3장 요약을 고객 의견대로 고쳤어요.')
  await expect(p.getByText('3장_요약.md').first()).toBeVisible({ timeout: 60_000 })
  await shot(p, 'f-hin-07-done-1280')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-HIN-08 휴대폰 390 밤: 폴더 인계 — 「고치기」로 시작 · 다른 인계는 「아니요」', async ({ browser }) => {
  const vid = await handVariation('브로셔', '브로셔 표지 문구를 이번 캠페인에 맞게 다듬기')
  const other = await handVariation('가격표', '가격표 메모 정리하기')
  const p = await open(browser, HY, PHONE, { theme: 'dark' })
  await p.goto(`/folders/${SLUG}/v/${vid}`)
  const c = card(p, 'folder')
  await expect(c).toBeVisible({ timeout: 60_000 })
  await c.locator('[data-test="handover-intent-edit-open"]').click()
  await c.locator('[data-test="handover-intent-add"]').click()
  await c.locator('[data-test="handover-intent-step-input"]').nth(3).fill('표지 시안 두 가지 만들기')
  await inside(p, c)
  await noSideScroll(p)
  await shot(p, 'f-hin-08-edit-390-dark', c)
  await c.locator('[data-test="handover-intent-edit-go"]').click()
  await expect(c).toHaveAttribute('data-state', 'done', { timeout: 120_000 })
  await expect(c).toContainText('고친 단계로')
  await shot(p, 'f-hin-08-done-390-dark', c)
  expect(agent.bodies.some((b) => String(b.message || '').includes('4. 표지 시안 두 가지 만들기'))).toBe(true)
  await p.goto(`/folders/${SLUG}/v/${other}`)
  const o = card(p, 'folder')
  await expect(o).toBeVisible({ timeout: 60_000 })
  await o.locator('[data-test="handover-intent-no"]').click()
  await expect(o).toHaveCount(0)
  await p.reload()
  await p.waitForTimeout(2000)
  await expect(card(p, 'folder')).toHaveCount(0)
  await p.context().close()
})
