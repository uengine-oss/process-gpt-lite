// 실제 모델로 한 번 — 공개 페이지(한국어 위키백과)를 조사한 답에 근거 카드가 서는지, 근거 모으기가 조사 시간 · 모델 호출을 얼마나 늘리는지
// (change web-answer-evidence, record.md 「시간 · 비용」). 기본 실행에는 들지 않는다: RT_REAL_LLM=1 일 때만.
//   F-WAE-07 PC: 브라우저 에이전트는 회사 게이트웨이의 실제 모델(pgpt-pro/server/.env 의 PRO_LLM_* — 읽기만, 값은 출력하지 않음), 판정도
//            같은 게이트웨이(PRO_JUDGE_LLM). 에이전트 서비스(deepagents)만 대역 — browser_task 를 부르고 결과의 요약을 답으로 쓴다.
//            RT_WAE_EVIDENCE=0 이면 같은 조사를 근거 도구 없이(PRO_BROWSER_EVIDENCE=0) — 두 번의 작업 기록(pro_run_journal)을 비교한다.
//   RT_REAL_LLM=1 [RT_WAE_EVIDENCE=0] npx playwright test --project=feature tests/feature/web-answer-evidence-live.spec.js --workers=1
import { test, expect } from '@playwright/test'
import http from 'node:http'
import fs from 'node:fs'
import path from 'node:path'
import { startStack, REPO, SERVER } from '../../lib/localStack.js'

test.use({ channel: 'chromium', trace: 'off', video: 'off' })
test.skip(process.env.RT_REAL_LLM !== '1', '실제 모델 시험(RT_REAL_LLM=1)')
const ON = process.env.RT_WAE_EVIDENCE !== '0'
const SHOTS = path.join(REPO, 'openspec/specs/web-answer-evidence/e2e/results')
const DESK = { viewport: { width: 1280, height: 860 }, locale: 'ko-KR' }
const NOWHERE = 'http://127.0.0.1:9'
const TENANT = 'webevidence-live'
const AGENT_PORT = Number(process.env.RT_FAKE_AGENT_PORT || 9197)
const ASK = '경복궁이랑 창덕궁 중에 어디를 먼저 가 볼지, 언제 지었고 어떤 곳인지 비교해 줘'
const GOAL = '한국어 위키백과에서 경복궁과 창덕궁 문서를 읽고, 각각 언제 지었는지 · 어떤 곳인지 비교한다'
const START = 'https://ko.wikipedia.org/wiki/%EA%B2%BD%EB%B3%B5%EA%B6%81'

// the company gateway (read, never printed)
const envOf = (file) => Object.fromEntries(fs.readFileSync(file, 'utf8').split('\n').map((l) => /^\s*(PRO_LLM_[A-Z_]+)\s*=\s*(.*)\s*$/.exec(l)).filter(Boolean).map((m) => [m[1], m[2].replace(/^["']|["']$/g, '')]))
const GATE = envOf(path.join(REPO, '../pgpt-pro/server/.env'))

const agent = { results: [] }
let S, A, srv
async function mcp(jwt, conv, name, args) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/mcp/browser`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${jwt}`, 'X-Conversation-Id': conv },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })
  const j = await r.json()
  const text = j.result?.content?.[0]?.text || j.error?.message || ''
  let out = null
  try { out = JSON.parse(text) } catch { /* words */ }
  return { out, text }
}
async function runAgent(body, res) {
  const conv = body.conversation_id || `c${Math.random().toString(36).slice(2, 12)}`
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  say({ type: 'tool_start', tool: 'browser_task', input: { goal: GOAL } })
  let r = await mcp(body.user_jwt, conv, 'browser_task', { goal: GOAL, start_url: START })
  while (r.out && !['done', 'failed', 'needs_review', 'cancelled'].includes(r.out.state)) r = await mcp(body.user_jwt, conv, 'browser_task_wait', { task_id: r.out.task_id, seconds: 240 })
  say({ type: 'tool_end', tool: 'browser_task', output: r.text.slice(0, 400) })
  agent.results.push(r.out)
  const text = String(r.out?.summary || r.text).trim()
  say({ type: 'token', content: text }); say({ type: 'done', content: text }); res.end()
}

test.beforeAll(async () => {
  test.setTimeout(240_000)
  expect(GATE.PRO_LLM_BASE_URL && GATE.PRO_LLM_API_KEY, 'pgpt-pro/server/.env 의 PRO_LLM_*').toBeTruthy()
  fs.mkdirSync(SHOTS, { recursive: true })
  srv = http.createServer(async (req, res) => {
    let raw = ''
    for await (const c of req) raw += c
    const body = (() => { try { return JSON.parse(raw) } catch { return {} } })()
    if (!req.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(req.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
    res.writeHead(200, { 'content-type': 'text/event-stream' })
    runAgent(body, res).catch((e) => { console.warn('[fake agent]', e.message); res.end() })
  })
  await new Promise((ok) => srv.listen(AGENT_PORT, '127.0.0.1', ok))
  S = await startStack({ tenant: TENANT, apiFrom: 9191, webFrom: 5591, env: {
    ...GATE, PRO_LLM_KEYS: 'off', PRO_JUDGE_URL: '', PRO_EMBED_URL: '', PRO_FRONT_PLAN: 'off',
    PRO_DEEPAGENTS_URL: `http://127.0.0.1:${AGENT_PORT}`, PRO_CONTEXT_ROUTER_URL: '', PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE,
    PRO_MCP_HUB_URL: NOWHERE, PRO_OFFICE_MCP_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
    PRO_BROWSER_PROFILES: fs.mkdtempSync(path.join(REPO, 'e2e/reports/wae-live-profiles-')), PRO_BROWSER_TOOL_MS: '240000',
    PRO_BROWSER_EVIDENCE: ON ? '1' : '0',
  } })
  A = await S.person(`pro-rt-${TENANT}-a@uengine.org`, '윤가람')
  await S.join(A)
  await S.api(A.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
})
test.afterAll(async () => {
  await new Promise((ok) => (srv ? srv.close(ok) : ok()))
  if (S) {
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}-${ON ? 'on' : 'off'}.log`), S.logs.join(''))
    if (A) {
      await S.q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [A.id]).catch(() => {})
      await S.q(`delete from pro_threads where user_id=$1 and kind <> 'chat'`, [A.id]).catch(() => {})
      await S.q('delete from context_threads where tenant_id=$1 and user_id=$2', [TENANT, A.id]).catch(() => {})
      await S.q('delete from pro_run_journal where tenant_id=$1 and user_id=$2', [TENANT, A.id]).catch(() => {})
    }
    await S.stop()
  }
})

test(`F-WAE-07 실제 모델 · 공개 페이지(위키백과) — 근거 ${ON ? '켬' : '끔'}`, async ({ browser }) => {
  test.setTimeout(600_000)
  const ctx = await browser.newContext({ ...DESK, baseURL: S.web })
  await ctx.addInitScript(([s]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s); localStorage.setItem('pgpt-pro-theme', 'light'); localStorage.setItem('pgl-lang', 'ko'); localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(A.session)])
  const p = await ctx.newPage()
  await p.goto('/chat')
  const ta = p.locator('[data-test="chat-composer"] textarea').last()
  await ta.fill(ASK)
  await ta.press('Enter')
  // (whichever answers it — the agent (deepagents, here a stand-in that calls browser_task) or Lite's own browser turn: the task's record says)
  const endRow = async () => (await S.q(`select task_id, data from pro_run_journal where tenant_id=$1 and user_id=$2 and source='browser' and kind='end' order by at desc limit 1`, [TENANT, A.id]))[0]
  await expect.poll(async () => !!(await endRow()), { timeout: 560_000, intervals: [3000] }).toBe(true)
  const task = await endRow()
  const rows = await S.q(`select kind, data from pro_run_journal where tenant_id=$1 and task_id=$2 order by at`, [TENANT, task.task_id])
  const end = task.data || {}
  const start = rows.find((r) => r.kind === 'start')?.data || {}
  const acts = rows.filter((r) => r.kind === 'act').map((r) => r.data.tool)
  await expect.poll(async () => (await S.q(`select count(*)::int as n from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.role='agent' and m.kind in ('text','doc') and m.created_at > (select created_at from pro_messages where id=$2)`, [A.id, task.task_id]))[0].n, { timeout: 120_000 }).toBeGreaterThan(0)
  const [msg] = await S.q(`select m.content from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.role='agent' and m.kind in ('text','doc') order by m.created_at desc limit 1`, [A.id])
  const out = agent.results[0] || null
  const ev = msg?.content?.evidence || null
  const measure = { evidence_on: ON, answered_by: out ? 'agent' : 'lite-browser-turn', state: end.state, ms: end.ms, turns: end.turns, llm: end.llm, plan_ms: start.plan_ms, avg_ms: end.avg_ms, acts,
    kept: end.evidence || 0, pictures: end.pictures || 0, unseen: (ev?.items || []).flatMap((e) => e.values).filter((v) => !v.seen).length, sources: (ev?.sources || []).length,
    evidence: (ev?.items || []).map((e) => ({ title: e.title, values: e.values.map((v) => `${v.label ? `${v.label}: ` : ''}${v.text}${v.seen ? '' : ' (출처에 없음)'}`), source: e.url, picture: !!e.pic, size: e.pic ? `${e.w}×${e.h}` : '' })),
    sources_list: (ev?.sources || []).map((x) => x.url), answer: String(msg?.content?.text || '').slice(0, 600) }
  fs.writeFileSync(path.join(SHOTS, `f-wae-07-live-${ON ? 'on' : 'off'}.json`), `${JSON.stringify(measure, null, 2)}\n`)
  console.log('[F-WAE-07]', JSON.stringify({ ...measure, evidence: undefined, answer: undefined }))
  expect(end.state).toBe('done')
  const ans = p.locator('.row.r-agent').filter({ has: p.locator('.bubble.agent, .doc') }).last()
  await expect(ans).toBeVisible({ timeout: 30_000 })
  if (ON) {
    expect(measure.kept).toBeGreaterThan(0)
    await expect(ans.locator('[data-test="evidence-card"]').first()).toBeVisible()
  } else await expect(ans.locator('[data-test="evidence"]')).toHaveCount(0)
  // (the cards and the references in view — the bottom of the answer)
  await (ON ? ans.locator('[data-test="evidence-refs"]') : ans).scrollIntoViewIfNeeded()
  await p.waitForTimeout(800)
  await p.screenshot({ path: path.join(SHOTS, `f-wae-07-live-${ON ? 'on' : 'off'}-pc.png`) })
  await ctx.close()
})
