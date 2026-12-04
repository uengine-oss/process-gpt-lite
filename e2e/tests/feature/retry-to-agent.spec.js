// 에이전트가 시작한 브라우저 작업을 「다시시도」하면 에이전트에게 돌아간다 (스펙 openspec/specs/agent-browser 「에이전트가 시작해 읽기만 하던 작업을
// 다시 하라는 말은 에이전트에게 돌아간다」 · 「사람의 계정 도구가 읽는 사이트의 읽기만 하는 작업은 시작하지 않는다」, 서버 lib/agentBrowser.js
// retryRoute · retryNote · apiToolsFor, lib/agent.js retryTurn, 도구 mcp/connectors/google.js).
// 2026-12-03 운영 실행 기록(M-1203-07): 에이전트가 사람의 Google 도구로 고객 계약서를 찾았지만 옛 Word 파일을 읽지 못해 브라우저 작업을 시작했다.
// 그 작업은 로그인 없는 빈 브라우저에서 읽기만 하다 Google 로그인 화면에서 멈췄다. 여덟 시간 뒤 사람이 「다시시도」하자 Lite 는 「… 작업을 말씀하신
// 대로 이어서 할게요」라며 그 브라우저 작업을 그대로 다시 돌렸고(16초, 로그인 화면) 에이전트 턴은 돌지 않았다 — 그사이 .doc 를 읽게 된 drive_read 는
// 쓰이지 않았다. 사용자: 「구글 드라이브가 아직도 연결이 안된다. 브라우저로도 안되며, API 로 사실 원래 되었어야 했다. 회사계정이 아닌 본인계정으로」.
//   F-RA-01 PC: 프로젝트 방에 그 상태(에이전트가 시작해 읽기만 하다 accounts.google.com 에서 끝난 작업 카드)를 두고 「다시시도」 → 「이어서 할게요」도
//           새 브라우저 작업도 없이 에이전트 턴이 그 작업을 시작한 대화로 돌고(처음 요청 · 앞선 시도의 기록이 함께 감), 가짜 에이전트가 사람의 토큰으로
//           drive_read(가짜 Google 의 .doc) → 답에 그 계약서의 조항
//   F-RA-02 휴대폰 390: 같은 상태에서 가짜 에이전트가 먼저 그 문서 주소로 browser_task 를 부르면 「시작하지 않았어요 … drive_read …」로 거절(작업 카드
//           없음) → drive_read 로 읽어 답한다 · 화면이 옆으로 밀리지 않는다
// 자기 스택(lib/localStack.js — 테넌트 retryagent-ui, BFF 8911~ · Vite 5311~), 이 파일이 띄우는 가짜 Google(Drive), 가짜 deepagents(사람의 토큰으로
// 이 BFF 의 /mcp/google · /mcp/browser 를 부름), 가짜 모델 · 판정(라우터는 늘 DELEGATE, 사이트 읽기는 늘 없음, 「다시시도」는 끝난 작업을 이어 가는
// 말로). 실제 모델 · Google · 공용 deepagents 는 부르지 않는다. 회사 · 사람 · 파일은 지어낸 것이다 — 달빛상사 · 별무리컨설팅 · 한도윤.
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/retry-to-agent.spec.js   (공용 녹화 잠금 안에서)
import { test, expect } from '@playwright/test'
import http from 'node:http'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { startStack, freePort, REPO, SERVER } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/agent-browser/e2e/results')
const TENANT = 'retryagent-ui'
const DESK = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1, locale: 'ko-KR' }
const PHONE = { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'ko-KR' }
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
const DOC = fs.readFileSync(path.join(SERVER, 'test/fixtures/legacy/moonlit-contract.doc'))
const DOC_NAME = '달빛상사 컨설팅 계약서.doc'
const CLAUSE = '제2조 (계약 기간) 2026년 1월 5일부터 2026년 6월 30일까지로 한다.'
const FIRST = '달빛상사 대표님께 보냈던 컨설팅 계약서 찾아서, 이번 일에 맞게 새 계약서 초안 만들어 줘'
const TITLE = 'Google 드라이브 계약서 2건 다운로드'
const AT = 'at-e2e-retryagent'
// (a Drive file id as Drive gives them — the address of a file the person's own tools read: skills/google-drive api_files)
const FILE_ID = '1MoonlitConsultingContractDocE2e0'

// ---------- the fake Google: one old Word contract in Drive ----------
const google = { calls: [] }
function startGoogle(port) {
  const srv = http.createServer((rq, res) => {
    const u = new URL(rq.url, 'http://x')
    google.calls.push({ path: u.pathname, auth: rq.headers.authorization })
    const json = (o, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
    if (rq.headers.authorization !== `Bearer ${AT}`) return json({ error: { code: 401, message: 'Invalid Credentials' } }, 401)
    if (u.pathname === `/drive/v3/files/${FILE_ID}`) {
      if (u.searchParams.get('alt') === 'media') { res.writeHead(200, { 'content-type': 'application/msword' }); return res.end(DOC) }
      return json({ id: FILE_ID, name: DOC_NAME, mimeType: 'application/msword', size: String(DOC.length), webViewLink: `https://docs.google.com/document/d/${FILE_ID}/edit` })
    }
    json({ error: { code: 404, message: 'Requested entity was not found.' } }, 404)
  })
  return new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => ok(srv)))
}

// ---------- the fake model and judge: the router hands the turn to the agent, no site is named, 「다시시도」 goes on with the task that ended ----------
const judged = []
function startModel(port) {
  const srv = http.createServer((rq, res) => {
    let raw = ''
    rq.on('data', (c) => { raw += c })
    rq.on('end', () => {
      let b = {}
      try { b = JSON.parse(raw) } catch { /* not json */ }
      res.writeHead(200, { 'content-type': 'application/json' })
      if (rq.url.startsWith('/judge')) {
        const keys = (b.options || []).map((o) => o.key)
        const state = String(b.state || '')
        const p = keys.includes('more0') && keys.includes('none') ? (state.includes('사용자가 이번에 한 말: 다시시도') ? { more0: 0.95, none: 0.05 } : { none: 1 })
          : keys.includes('login_needed') ? { ok: 1 } : keys.includes('idle') ? { busy: 1 } : keys.includes('none') ? { none: 1 } : keys.includes('new') ? { new: 1 } : { other: 1 }
        judged.push({ keys, p })
        return res.end(JSON.stringify({ probabilities: p, model: 'scripted' }))
      }
      const sys = String(b.messages?.[0]?.content || '')
      const content = sys.includes("Name the website(s) the person's own words ask") ? JSON.stringify({ sites: [], skills: [] })
        : b.tools ? 'DELEGATE' : b.response_format ? '{}' : 'OK'
      res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }))
    })
  })
  return new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => ok(srv)))
}

// ---------- the fake deepagents: Lite's /mcp/google (and /mcp/browser) with the person's own token, as the agent does ----------
const agent = { calls: [], tools: [], tryBrowser: false }
let S, OW, root
async function mcp(jwt, conv, server, name, args) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/mcp/${server}`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
    Authorization: `Bearer ${jwt}`, ...(conv ? { 'X-Conversation-Id': conv } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }) })
  const j = await r.json()
  const text = j.result?.content?.[0]?.text || j.error?.message || ''
  let out = null
  try { out = JSON.parse(text) } catch { /* an error's words */ }
  agent.tools.push({ name, error: !!(j.error || j.result?.isError), text: text.slice(0, 600) })
  return { error: !!(j.error || j.result?.isError), out, text }
}
async function runAgent(body, res) {
  const msg = String(body.message || '')
  const conv = body.conversation_id || `c${crypto.randomUUID().slice(0, 12)}`
  const jwt = body.user_jwt
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const tool = async (server, name, args) => { say({ type: 'tool_start', tool: name, input: args }); const r = await mcp(jwt, conv, server, name, args); say({ type: 'tool_end', tool: name, output: r.text.slice(0, 400) }); return r }
  const answer = (text) => { say({ type: 'token', content: text }); say({ type: 'done', content: text }); res.end() }
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  agent.calls.push({ conv, msg })
  await sleep(400)
  if (!msg.includes('[앞선 시도')) return answer('무엇을 도와드릴까요?')
  // (F-RA-02: the agent reaches for the browser again first — the document's address, the Drive skill)
  if (agent.tryBrowser) await tool('browser', 'browser_task', { goal: '계약서 문서를 열어 내용을 읽는다', start_url: `https://docs.google.com/document/d/${FILE_ID}/edit`, skill: 'google-drive' })
  const r = await tool('google', 'drive_read', { fileId: FILE_ID })
  if (r.error || !r.out?.text) return answer(`계약서를 읽지 못했어요: ${r.text.slice(0, 200)}`)
  const clause = r.out.text.split('\n').find((l) => l.startsWith('제2조')) || ''
  answer(`기존 계약서(「${r.out.name}」)를 내 Google 계정으로 읽었어요. 새 계약서 초안의 기간 조항은 이렇게 시작해요 — ${clause}`)
}

let servers = []
const keep = (srv) => { servers.push(srv); return srv }
test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-retryagent-'))
  // the vault's keyring of this test (the server and this process seal and open the same Google connection)
  const keyring = path.join(root, 'keyring.json')
  fs.writeFileSync(keyring, JSON.stringify({ current: 'k1', keys: [{ id: 'k1', key: crypto.randomBytes(32).toString('base64') }] }), { mode: 0o600 })
  process.env.PRO_VAULT_KEYRING = keyring
  const F = Number(process.env.RT_FAKE_FROM) || 0
  const gp = F ? freePort(F, 6) : freePort(9171, 4)
  keep(await startGoogle(gp))
  const ap = freePort(gp + 1, 6)
  keep(await new Promise((ok, no) => {
    const srv = http.createServer((rq, res) => {
      let raw = ''
      rq.on('data', (c) => { raw += c })
      rq.on('end', () => {
        let body = {}
        try { body = JSON.parse(raw) } catch { /* not json */ }
        if (!rq.url.startsWith('/chat/stream')) { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(rq.url.startsWith('/chat/stop') ? '{"stopped":false}' : '[]') }
        res.writeHead(200, { 'content-type': 'text/event-stream' })
        runAgent(body, res).catch((e) => { res.write(`data: ${JSON.stringify({ type: 'done', content: `오류: ${e.message}` })}\n\n`); res.end() })
      })
    })
    srv.once('error', no).listen(ap, '127.0.0.1', () => ok(srv))
  }))
  const lp = freePort(ap + 1, 6)
  keep(await startModel(lp))
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM) || 8911, webFrom: Number(process.env.RT_WEB_FROM) || 5311,
    env: { PRO_VAULT_KEYRING: keyring, PRO_GOOGLE_GMAIL_URL: `http://127.0.0.1:${gp}/gmail/v1`, PRO_GOOGLE_DRIVE_URL: `http://127.0.0.1:${gp}/drive/v3`,
      GOOGLE_CLIENT_ID: 'cid-e2e-retryagent', GOOGLE_CLIENT_SECRET: 'secret-e2e-retryagent',
      PRO_DEEPAGENTS_URL: `http://127.0.0.1:${ap}`, PRO_CONTEXT_ROUTER_URL: '', PRO_LLM_BASE_URL: `http://127.0.0.1:${lp}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off',
      PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_LLM_FRONT_MODEL: 'fake', PRO_LLM_ODDS_MODEL: 'fake', PRO_COMPLETION_URL: 'http://127.0.0.1:9', PRO_MEMENTO_URL: 'http://127.0.0.1:9',
      PRO_MCP_HUB_URL: 'http://127.0.0.1:9', PRO_JUDGE_URL: `http://127.0.0.1:${lp}/judge`, PRO_JUDGE_LLM: '0', PRO_EMBED_URL: '', PRO_ONTOLOGY_BOLT_URL: '', PRO_BROWSER_HANDBACK: '0' } })
  OW = await S.person('pro-rt-retryagent@uengine.org', '한도윤')
  await S.join(OW)
  await S.api(OW.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  // 한도윤's own Google connection (this server's Google is the fake above): reading mail and Drive
  const vault = await import(path.join(SERVER, 'lib/vault.js'))
  const { config } = await import(path.join(SERVER, 'config.js'))
  for (const t of ['pro_vault_items', 'pro_vault_keys']) await S.q(`delete from ${t} where user_id=$1`, [OW.id])
  await vault.putItem(OW.id, 'oauth', config.google.vaultSite, { username: OW.email, access_token: AT, refresh_token: 'rt-e2e', expires_at: Date.now() + 6 * 3600_000,
    scope: 'openid email https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/drive.readonly', client_id: 'cid-e2e-retryagent' }, { actor: 'mail' })
})
test.afterAll(async () => {
  if (S) {
    if (OW) {
      for (const t of ['pro_vault_items', 'pro_vault_keys', 'pro_vault_audit']) await S.q(`delete from ${t} where user_id=$1`, [OW.id]).catch(() => {})
      await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [OW.id]).catch(() => {})
      await S.q('delete from context_threads where tenant_id=$1 and user_id like $2', [TENANT, `${OW.id}%`]).catch(() => {})
      await S.q('delete from pro_threads where user_id=$1 and kind=$2', [OW.id, 'project']).catch(() => {})
    }
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    await S.stop()
  }
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (root) fs.rmSync(root, { recursive: true, force: true })
})

// The project room as production left it at 12:33: the person's request, the agent's answer that asked, and the task the agent started for the
// two files — it only read (the words named no site), in a browser with no sign-in, and ended on Google's sign-in page. The task was started
// from the room's sub-topic for the contract (the agent's conversation then).
async function incidentRoom(label) {
  const conv = `conv-ra-${label}-${crypto.randomUUID().slice(0, 8)}`
  const [room] = await S.q(`insert into pro_threads (user_id, kind, title, conversation_id) values ($1, 'project', $2, $3) returning id`, [OW.id, `달빛상사 계약(${label})`, `conv-ra-room-${crypto.randomUUID().slice(0, 8)}`])
  await S.q(`insert into context_threads(tenant_id,user_id,conversation_id,title,summary,gist,kind,turns,updated_at) values ($1,$2,$3,'달빛상사 계약서','','','conversation',1,now())`, [TENANT, `${OW.id}/project/${room.id}`, conv])
  const add = (role, kind, content) => S.q(`insert into pro_messages(thread_id, role, kind, content) values ($1, $2, $3, $4) returning id`, [room.id, role, kind, content])
  await add('user', 'text', { text: FIRST, typed: true, conv })
  const [card] = await add('agent', 'task', { title: TITLE, goal: `${TITLE}\n\n(읽기만 하세요. 글을 올리거나 메시지를 보내거나 지우거나 사거나 예약하거나 설정을 바꾸지 마세요.)`, steps: [], state: 'done',
    url: 'https://accounts.google.com/v3/signin/identifier?continue=https%3A%2F%2Fdocs.google.com', skill: 'google-drive', conv, byAgent: true, sites: [], said: [FIRST],
    readOnly: true, readOnlyWhy: "the person's words name no site", need: null, reason: '', summary: 'Google 로그인 화면에서 멈춰 계약서 두 건을 받지 못했어요.',
    did: [{ kind: 'open', text: 'docs.google.com 열기' }, { kind: 'look', text: 'Google 로그인 화면' }], notes: ['로그인 화면이 나와 파일을 열 수 없었다'], files: [] })
  await add('agent', 'text', { text: 'Google 로그인 화면에서 멈춰 계약서 두 건을 받지 못했어요.', taskId: card.id })
  await add('agent', 'text', { text: '드라이브의 계약서 두 건을 열지 못했어요. 어떻게 할까요?', conv })
  return { room: room.id, card: card.id, conv }
}
async function openRoom(browser, roomId, opts) {
  const ctx = await browser.newContext({ ...opts, baseURL: S.web })
  await ctx.addInitScript(([s]) => {
    if (window.top !== window) return
    localStorage.setItem('pgpt-pro-session', s)
    localStorage.setItem('pgpt-pro-theme', 'light')
    localStorage.setItem('pgl-lang', 'ko')
    localStorage.setItem('pgl-install', JSON.stringify({ never: true }))
  }, [JSON.stringify(OW.session)])
  const p = await ctx.newPage()
  p.errors = []
  p.on('pageerror', (e) => p.errors.push(String(e?.message || e)))
  await p.goto(`/projects/${roomId}`)
  await p.locator('[data-test="chat-composer"] textarea').last().waitFor()
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 1500)),
]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
async function send(p, text) {
  const ta = p.locator('[data-test="chat-composer"] textarea').last()
  await ta.fill(text)
  await ta.press('Enter')
}
const answers = (p) => p.locator('.row.r-agent.k-text')
const noOverflow = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1)
const tasksIn = (roomId) => S.q(`select id, content from pro_messages where thread_id=$1 and kind='task' order by created_at`, [roomId])

for (const [id, label, opts] of [['F-RA-01', 'PC', DESK], ['F-RA-02', '휴대폰 390', PHONE]]) {
  const phone = opts === PHONE
  test(`${id} ${label}: 에이전트가 시작해 로그인 화면에서 끝난 작업에 「다시시도」 — 그 작업을 다시 돌리지 않고 에이전트 턴이 내 Google 계정 도구(drive_read)로 계약서를 읽는다${phone ? ' · 다시 부른 브라우저 작업은 거절' : ''}`, async ({ browser }) => {
    test.setTimeout(150_000)
    const s = await incidentRoom(phone ? 'phone' : 'pc')
    agent.calls = []
    agent.tools = []
    agent.tryBrowser = phone
    const p = await openRoom(browser, s.room, opts)
    await expect(p.locator('.row.k-task')).toHaveCount(1)
    await send(p, '다시시도')
    const answer = answers(p).filter({ hasText: '내 Google 계정으로 읽었어요' })
    await expect(answer).toContainText(CLAUSE, { timeout: 60_000 })
    await expect(answer).toContainText(DOC_NAME)
    // not 「… 이어서 할게요」, and no browser task ran again
    await expect(answers(p).filter({ hasText: '이어서 할게요' })).toHaveCount(0)
    expect((await tasksIn(s.room)).map((t) => t.id)).toEqual([s.card])
    await expect(p.locator('.row.k-task')).toHaveCount(1)
    // the agent turn: in the conversation that task was started from, with the first request and what that attempt came to
    const sent = agent.calls.find((c) => c.msg.startsWith('다시시도'))
    expect(sent?.conv).toBe(s.conv)
    for (const piece of ['[앞선 시도 — Lite 가 붙인 기록]', `처음 요청(사람의 말): 「${FIRST}」`, `「${TITLE}」 — 끝남`, '끝난 페이지: accounts.google.com — 로그인 화면이에요.', '같은 브라우저 작업을 되풀이하지 말고']) expect(sent.msg).toContain(piece)
    // the person's own Google tools, with their own token
    if (phone) {
      // the browser task the agent asked for again (the Drive document, read only — no sign-in) was not started: the person's own tools instead
      expect(agent.tools.map((t) => [t.name, t.error])).toEqual([['browser_task', true], ['drive_read', false]])
      expect(agent.tools[0].text).toContain('시작하지 않았어요')
      expect(agent.tools[0].text).toContain('drive_search, drive_read, gmail_attachment_read')
      expect(await noOverflow(p)).toBe(true)
    } else {
      expect(agent.tools.map((t) => [t.name, t.error])).toEqual([['drive_read', false]])
    }
    expect(google.calls.length).toBeGreaterThan(0)
    expect(google.calls.every((c) => c.auth === `Bearer ${AT}`)).toBe(true)
    await answer.scrollIntoViewIfNeeded()
    await shot(p, `f-ra-${phone ? '02-phone' : '01-pc'}-retry-to-agent`)
    expect(p.errors).toEqual([])
    await p.context().close()
  })
}
