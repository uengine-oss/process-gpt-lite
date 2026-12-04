// 메일의 첨부를 에이전트가 읽고, 필요하면 파일로 받는다 · 옛 Word(.doc) 도 읽는다 (스펙 openspec/specs/google-connect 「에이전트는 메일의 첨부를
// 읽고 …」, 서버 lib/google.js gmailRead · gmailAttachmentRead, lib/gmailFiles.js, lib/legacyOffice.js, 도구 mcp/connectors/google.js).
// 2026-12-03 운영 실행 기록: 고객 대표에게 보냈던 「[컨설팅 계약관련]」 메일에 계약서 .doc 가 붙어 있었는데 gmail_read 는 본문만 주었고,
// drive_read 는 .doc 를 읽지 못했다. 에이전트는 Google 로그인이 없는 브라우저 작업까지 쓰다가 4분 뒤 사람에게 묻고 초안 없이 멈췄다.
//   F-GA-01 (MCP) 사람의 토큰으로 /mcp/google: 도구 목록에 첨부 읽기 · 받기가 있고 설명은 브라우저 작업으로 Google 파일을 열 수 없다고 말한다 ·
//           gmail_read 가 첨부 목록(id · 이름 · 형식 · 크기)을 주고 · gmail_attachment_read 가 .doc · .xls 첨부의 글을, drive_read 가 Drive 의 .doc 글을 준다
//   F-GA-02 (화면) 「달빛상사에 보낸 계약서 메일 찾아서 새 계약서 초안」 → 가짜 에이전트가 gmail_search → gmail_read → gmail_attachment_read 로
//           .doc 첨부를 읽음 → 답에 그 계약서의 조항이 그대로 나온다
//   F-GA-03 (화면) 가짜 에이전트가 gmail_attachment_save → 채팅에 그 첨부의 비공개 파일 카드(「나만 볼 수 있어요」, 공개 주소 없음, 한 번만) ·
//           에이전트는 작업 폴더에서 그 파일(같은 바이트)을 받는다
// 자기 스택(lib/localStack.js — 테넌트 gmailatt-ui, BFF 8881~ · Vite 5281~), 이 파일이 띄우는 가짜 Google(Gmail · Drive), 가짜 deepagents(사람의 토큰으로
// 이 BFF 의 /mcp/google 을 부름), 가짜 모델(라우터는 늘 DELEGATE). 실제 모델 · Google · 공용 deepagents 는 부르지 않는다. 에이전트 작업 공간은 임시 폴더
// (PGPT_ROOT 를 그 옆으로). 회사 · 사람 · 파일은 지어낸 것이다 — 달빛상사 · 별무리컨설팅 · 한도윤.
//   cd e2e && RT_WORKERS=1 npx playwright test --project=feature tests/feature/gmail-attachments.spec.js
import { test, expect } from '@playwright/test'
import http from 'node:http'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { startStack, freePort, REPO, SERVER } from '../../lib/localStack.js'

test.describe.configure({ mode: 'serial' })
const SHOTS = path.join(REPO, 'openspec/specs/google-connect/e2e/results/shots')
const TENANT = 'gmailatt-ui'
const DESK = { viewport: { width: 1280, height: 860 }, deviceScaleFactor: 1, locale: 'ko-KR' }
const sleep = (ms) => new Promise((ok) => setTimeout(ok, ms))
const FX = path.join(SERVER, 'test/fixtures/legacy')
const DOC = fs.readFileSync(path.join(FX, 'moonlit-contract.doc'))
const XLS = fs.readFileSync(path.join(FX, 'moonlit-quote.xls'))
const DOC_NAME = '달빛상사 컨설팅 계약서.doc'
const SUBJECT = '[컨설팅 계약관련] 달빛상사 계약서 보내 드립니다'
const CLAUSE = '제3조 (용역 대금) 금 일천이백만 원(₩12,000,000, 부가세 별도)으로 한다.'
const ASK = { read: '달빛상사 대표님께 보냈던 컨설팅 계약서 메일 찾아서, 이번 일에 맞게 새 계약서 초안 만들어 줘', save: '그 계약서 첨부 파일을 이 대화로 가져와 줘' }
const AT = 'at-e2e-gmailatt'

// ---------- the fake Google: one mail with a .doc and an .xls attached, a .doc in Drive; attachment ids change on every read ----------
const google = { calls: [], round: 0 }
const b64 = (s) => Buffer.from(s).toString('base64url')
function message() {
  google.round += 1
  const att = (partId, mimeType, filename, buf) => ({ partId, mimeType, filename, headers: [{ name: 'Content-Disposition', value: 'attachment' }], body: { attachmentId: `ANGjdJ-${google.round}-${partId}`, size: buf.length } })
  return { id: 'm-moonlit-1', snippet: '대표님, 컨설팅 계약서를 보내 드립니다', payload: { mimeType: 'multipart/mixed',
    headers: [{ name: 'From', value: '한도윤 <pro-rt-gmailatt@uengine.org>' }, { name: 'To', value: 'ceo@moonlit.example' }, { name: 'Subject', value: SUBJECT }, { name: 'Date', value: 'Mon, 3 Feb 2025 10:00:00 +0900' }],
    parts: [{ partId: '0', mimeType: 'text/plain', body: { data: b64('대표님, 말씀드린 컨설팅 계약서와 견적을 첨부합니다.\n별무리컨설팅 한도윤 드림'), size: 80 } },
      att('1', 'application/msword', DOC_NAME, DOC), att('2', 'application/vnd.ms-excel', '견적.xls', XLS)] } }
}
function startGoogle(port) {
  const srv = http.createServer((rq, res) => {
    const u = new URL(rq.url, 'http://x')
    google.calls.push({ path: u.pathname, auth: rq.headers.authorization })
    const json = (o, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
    if (rq.headers.authorization !== `Bearer ${AT}`) return json({ error: { code: 401, message: 'Invalid Credentials' } }, 401)
    if (u.pathname === '/gmail/v1/users/me/messages') return json({ messages: [{ id: 'm-moonlit-1' }] })
    if (u.pathname === '/gmail/v1/users/me/messages/m-moonlit-1') return json(message())
    const a = /^\/gmail\/v1\/users\/me\/messages\/m-moonlit-1\/attachments\/ANGjdJ-(\d+)-(\d)$/.exec(u.pathname)
    if (a && Number(a[1]) <= google.round) { const buf = a[2] === '1' ? DOC : XLS; return json({ size: buf.length, data: buf.toString('base64url') }) }
    if (u.pathname === '/drive/v3/files/d-moonlit') {
      if (u.searchParams.get('alt') === 'media') { res.writeHead(200, { 'content-type': 'application/msword' }); return res.end(DOC) }
      return json({ id: 'd-moonlit', name: DOC_NAME, mimeType: 'application/msword', size: String(DOC.length), webViewLink: 'https://drive.google.com/file/d/d-moonlit' })
    }
    json({ error: { code: 404, message: 'Requested entity was not found.' } }, 404)
  })
  return new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => ok(srv)))
}

// ---------- the fake model: the chat router always hands the turn to the agent ----------
function startModel(port) {
  const srv = http.createServer((rq, res) => {
    let raw = ''
    rq.on('data', (c) => { raw += c })
    rq.on('end', () => {
      let body = {}
      try { body = JSON.parse(raw) } catch { /* not json */ }
      res.writeHead(200, { 'content-type': 'application/json' })
      res.end(JSON.stringify({ choices: [{ message: { role: 'assistant', content: body.tools ? 'DELEGATE' : '{}' }, finish_reason: 'stop' }] }))
    })
  })
  return new Promise((ok, no) => srv.once('error', no).listen(port, '127.0.0.1', () => ok(srv)))
}

// ---------- the fake deepagents: Lite's /mcp/google with the person's own token, as the agent does ----------
const agent = { calls: [], got: null }
let S, OW, pgptRoot, root
async function mcp(jwt, conv, name, args) {
  const r = await fetch(`http://127.0.0.1:${S.apiPort}/mcp/google`, { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream',
    Authorization: `Bearer ${jwt}`, ...(conv ? { 'X-Conversation-Id': conv } : {}) }, body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: name === 'tools/list' ? 'tools/list' : 'tools/call', params: name === 'tools/list' ? {} : { name, arguments: args } }) })
  const j = await r.json()
  if (name === 'tools/list') return j.result?.tools || []
  const text = j.result?.content?.[0]?.text || j.error?.message || ''
  let out = null
  try { out = JSON.parse(text) } catch { /* an error's words */ }
  agent.calls.push({ name, args, error: !!(j.error || j.result?.isError), text: text.slice(0, 300) })
  return { error: !!(j.error || j.result?.isError), out, text }
}
async function runAgent(body, res) {
  const msg = String(body.message || '')
  const conv = body.conversation_id || `c${crypto.randomUUID().slice(0, 12)}`
  const jwt = body.user_jwt
  const say = (o) => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(o)}\n\n`) }
  const tool = async (name, args) => { say({ type: 'tool_start', tool: name, input: args }); const r = await mcp(jwt, conv, name, args); say({ type: 'tool_end', tool: name, output: r.text.slice(0, 400) }); return r }
  const answer = (text) => { say({ type: 'token', content: text }); say({ type: 'done', content: text }); res.end() }
  res.write(`event: metadata\ndata: ${JSON.stringify({ conversation_id: conv })}\n\n`)
  await sleep(400)
  const found = await tool('gmail_search', { query: 'subject:컨설팅 계약' })
  const id = found.out?.[0]?.id
  const mail = id ? await tool('gmail_read', { id }) : null
  const doc = (mail?.out?.attachments || []).find((a) => /\.doc$/.test(a.name))
  if (!doc) return answer(`메일에서 계약서 첨부를 찾지 못했어요. (${mail?.text?.slice(0, 120) || found.text.slice(0, 120)})`)
  if (msg.includes(ASK.save)) {
    const r = await tool('gmail_attachment_save', { messageId: id, attachmentId: doc.attachmentId })
    if (r.error) return answer(`첨부를 가져오지 못했어요: ${r.text.slice(0, 200)}`)
    const ws = path.join(pgptRoot, 'services', 'deepagents', 'workspace', TENANT)
    const buf = r.out.path ? fs.readFileSync(path.join(ws, r.out.path.slice('/workspace'.length))) : Buffer.from(await (await fetch(r.out.url)).arrayBuffer())
    agent.got = { how: r.out.path ? 'path' : 'url', same: buf.equals(DOC), card: r.out.card }
    return answer(`첨부 「${r.out.file}」를 이 대화로 가져왔어요(${buf.length} 바이트). 이 파일로 새 계약서를 만들 수 있어요.`)
  }
  const r = await tool('gmail_attachment_read', { messageId: id, attachmentId: doc.attachmentId })
  if (r.error || !r.out?.text) return answer(`첨부를 읽지 못했어요: ${r.text.slice(0, 200)}`)
  const clause = r.out.text.split('\n').find((l) => l.startsWith('제3조')) || ''
  answer(`기존 계약서(「${r.out.name}」)를 읽고 새 계약서 초안을 만들었어요. 대금 조항은 기존 그대로 두었어요 — ${clause}`)
}

let servers = []
const keep = (srv) => { servers.push(srv); return srv }
test.beforeAll(async () => {
  test.setTimeout(240_000)
  fs.mkdirSync(SHOTS, { recursive: true })
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-gmailatt-'))
  // the vault's keyring of this test (the server and this process seal and open the same Google connection)
  const keyring = path.join(root, 'keyring.json')
  fs.writeFileSync(keyring, JSON.stringify({ current: 'k1', keys: [{ id: 'k1', key: crypto.randomBytes(32).toString('base64') }] }), { mode: 0o600 })
  process.env.PRO_VAULT_KEYRING = keyring
  // a process-gpt root of its own: the keys (.env) as they are, the agent's workspace in a temporary folder
  const { PGPT_ROOT } = await import('../../lib/env.js')
  pgptRoot = path.join(root, 'pgpt')
  fs.mkdirSync(path.join(pgptRoot, 'services', 'deepagents', 'workspace'), { recursive: true })
  const realRoot = PGPT_ROOT || path.join(os.homedir(), 'process-gpt')
  if (fs.existsSync(path.join(realRoot, '.env'))) fs.symlinkSync(path.join(realRoot, '.env'), path.join(pgptRoot, '.env'))
  const F = Number(process.env.RT_FAKE_FROM) || 0
  const gp = F ? freePort(F, 6) : freePort(8971, 4)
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
  S = await startStack({ tenant: TENANT, apiFrom: Number(process.env.RT_API_FROM) || 8881, webFrom: Number(process.env.RT_WEB_FROM) || 5281,
    env: { PGPT_ROOT: pgptRoot, PRO_VAULT_KEYRING: keyring, PRO_GOOGLE_GMAIL_URL: `http://127.0.0.1:${gp}/gmail/v1`, PRO_GOOGLE_DRIVE_URL: `http://127.0.0.1:${gp}/drive/v3`,
      GOOGLE_CLIENT_ID: 'cid-e2e-gmailatt', GOOGLE_CLIENT_SECRET: 'secret-e2e-gmailatt',
      PRO_DEEPAGENTS_URL: `http://127.0.0.1:${ap}`, PRO_CONTEXT_ROUTER_URL: '', PRO_LLM_BASE_URL: `http://127.0.0.1:${lp}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off',
      PRO_LLM_MODEL: 'fake', PRO_LLM_FAST_MODEL: 'fake', PRO_LLM_FRONT_MODEL: 'fake', PRO_LLM_ODDS_MODEL: 'fake', PRO_COMPLETION_URL: 'http://127.0.0.1:9', PRO_MEMENTO_URL: 'http://127.0.0.1:9',
      PRO_MCP_HUB_URL: 'http://127.0.0.1:9', PRO_JUDGE_URL: '', PRO_EMBED_URL: '', PRO_ONTOLOGY_BOLT_URL: '' } })
  OW = await S.person('pro-rt-gmailatt@uengine.org', '한도윤')
  await S.join(OW)
  await S.api(OW.token, '/me/lang', { method: 'PUT', body: { lang: 'ko' } })
  // 한도윤's Google connection (this server's Google is the fake above): reading mail and Drive, as Lite's connect asks for
  const vault = await import(path.join(SERVER, 'lib/vault.js'))
  const { config } = await import(path.join(SERVER, 'config.js'))
  for (const t of ['pro_vault_items', 'pro_vault_keys']) await S.q(`delete from ${t} where user_id=$1`, [OW.id])
  await vault.putItem(OW.id, 'oauth', config.google.vaultSite, { username: OW.email, access_token: AT, refresh_token: 'rt-e2e', expires_at: Date.now() + 6 * 3600_000,
    scope: 'openid email https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/drive.readonly', client_id: 'cid-e2e-gmailatt' }, { actor: 'mail' })
})
test.afterAll(async () => {
  if (S) {
    if (OW) {
      for (const t of ['pro_vault_items', 'pro_vault_keys', 'pro_vault_audit']) await S.q(`delete from ${t} where user_id=$1`, [OW.id]).catch(() => {})
      await S.q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [OW.id]).catch(() => {})
      await S.q('delete from context_threads where tenant_id=$1 and user_id like $2', [TENANT, `${OW.id}%`]).catch(() => {})
      const keys = (await S.q(`select name from storage.objects where bucket_id='lite-private' and starts_with(name, $1)`, [`gmail/${TENANT}/${OW.id}/`]).catch(() => [])).map((x) => x.name)
      if (keys.length) await (await import(path.join(SERVER, 'lib/supa.js'))).admin.storage.from('lite-private').remove(keys).catch(() => {})
    }
    fs.mkdirSync(path.join(REPO, 'e2e/reports'), { recursive: true })
    fs.writeFileSync(path.join(REPO, 'e2e/reports', `bff-${TENANT}.log`), S.logs.join(''))
    await S.stop()
  }
  for (const s of servers) await new Promise((ok) => s.close(ok))
  servers = []
  if (root) fs.rmSync(root, { recursive: true, force: true })
})

async function page(browser) {
  const ctx = await browser.newContext({ ...DESK, baseURL: S.web })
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
  return p
}
const calm = (p) => p.evaluate(() => Promise.race([
  Promise.all(document.getAnimations().filter((a) => a.effect?.getComputedTiming?.().iterations !== Infinity).map((a) => a.finished.catch(() => {}))),
  new Promise((ok) => setTimeout(ok, 2000)),
]))
const shot = async (p, name) => { await calm(p); await p.waitForTimeout(200); await p.screenshot({ path: path.join(SHOTS, `${name}.png`) }) }
async function ask(p, text) {
  const ta = p.locator('[data-test="chat-composer"] textarea').last()
  await ta.waitFor()
  await ta.fill(text)
  await ta.press('Enter')
}

test('F-GA-01 (MCP) 첨부 읽기 · 받기 도구와 설명 · gmail_read 의 첨부 목록 · .doc · .xls 첨부의 글 · Drive 의 .doc', async () => {
  const tools = await mcp(OW.token, null, 'tools/list')
  const named = Object.fromEntries(tools.map((t) => [t.name, t]))
  expect(Object.keys(named)).toEqual(expect.arrayContaining(['gmail_read', 'gmail_attachment_read', 'gmail_attachment_save', 'drive_search', 'drive_read']))
  expect(Object.keys(named.gmail_attachment_read.inputSchema.properties).sort()).toEqual(['attachmentId', 'messageId'])
  for (const n of ['gmail_read', 'drive_search']) expect(named[n].description).toContain("is not signed in to this person's Google")
  expect(named.drive_read.description).toContain('the old .ppt, .doc and .xls')

  const mail = await mcp(OW.token, null, 'gmail_read', { id: 'm-moonlit-1' })
  expect(mail.error).toBe(false)
  expect(mail.out.attachments.map((a) => [a.name, a.mimeType, a.size])).toEqual([[DOC_NAME, 'application/msword', DOC.length], ['견적.xls', 'application/vnd.ms-excel', XLS.length]])
  expect(mail.out.attachments[0].attachmentId).toMatch(/^ANGjdJ-\d+-1$/)
  expect(mail.out.note).toContain('gmail_attachment_read')
  expect(JSON.stringify(mail.out)).not.toContain(DOC.subarray(0, 64).toString('base64url'))

  const doc = await mcp(OW.token, null, 'gmail_attachment_read', { messageId: 'm-moonlit-1', attachmentId: mail.out.attachments[0].attachmentId })
  expect(doc.error).toBe(false)
  expect(doc.out.name).toBe(DOC_NAME)
  expect(doc.out.text).toContain(CLAUSE)
  const xls = await mcp(OW.token, null, 'gmail_attachment_read', { messageId: 'm-moonlit-1', attachmentId: mail.out.attachments[1].attachmentId })
  expect(xls.out.text).toContain('합계\t\t\t12000000')
  const drive = await mcp(OW.token, null, 'drive_read', { fileId: 'd-moonlit' })
  expect(drive.error).toBe(false)
  expect(drive.out.text).toContain('제2조 (계약 기간) 2026년 1월 5일부터 2026년 6월 30일까지로 한다.')
  // every call to Google with the person's own token
  expect(google.calls.length).toBeGreaterThan(4)
  expect(google.calls.every((c) => c.auth === `Bearer ${AT}`)).toBe(true)
  fs.writeFileSync(path.join(SHOTS, 'f-ga-01-mcp.json'), JSON.stringify({ tools: tools.filter((t) => /^gmail_|^drive_(read|search)$/.test(t.name)).map((t) => ({ name: t.name, description: t.description })),
    gmail_read: { ...mail.out, text: mail.out.text.slice(0, 80) }, gmail_attachment_read: { ...doc.out, text: doc.out.text.slice(0, 200) } }, null, 1))
})

test('F-GA-02 (화면) 메일의 .doc 계약서 첨부를 읽고 그 조항으로 초안을 쓴다', async ({ browser }) => {
  const p = await page(browser)
  await p.goto('/chat')
  agent.calls = []
  await ask(p, ASK.read)
  const answer = p.locator('.row.r-agent .bubble.agent').filter({ hasText: '새 계약서 초안을 만들었어요' })
  await expect(answer).toContainText(CLAUSE, { timeout: 60_000 })
  await expect(answer).toContainText(DOC_NAME)
  expect(agent.calls.map((c) => [c.name, c.error])).toEqual([['gmail_search', false], ['gmail_read', false], ['gmail_attachment_read', false]])
  await shot(p, 'f-ga-02-answer-from-doc-attachment')
  expect(p.errors).toEqual([])
  await p.context().close()
})

test('F-GA-03 (화면) 첨부를 이 대화로 받으면 비공개 파일 카드 하나 · 에이전트는 같은 바이트를 작업 폴더에서 받는다', async ({ browser }) => {
  const p = await page(browser)
  await p.goto('/chat')
  agent.got = null
  await ask(p, ASK.save)
  await expect(p.locator('.row.r-agent .bubble.agent').filter({ hasText: '이 대화로 가져왔어요' })).toContainText(DOC_NAME, { timeout: 60_000 })
  expect(agent.got).toEqual({ how: 'path', same: true, card: true })
  const card = p.locator('[data-test="file-card"]', { hasText: DOC_NAME }).last()
  await expect(card).toBeVisible({ timeout: 20_000 })
  await expect(card).toContainText('나만 볼 수 있어요')
  const rows = await S.q(`select m.content from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.kind='file' and m.content ? 'gmailAtt'`, [OW.id])
  expect(rows.length).toBe(1)
  expect(rows[0].content.url).toBeUndefined()
  expect(rows[0].content.private.key).toMatch(new RegExp(`^gmail/${TENANT}/${OW.id}/m-moonlit-1-[0-9a-f]{16}/attachment\\.doc$`))
  expect(rows[0].content.gmailAtt).toMatchObject({ messageId: 'm-moonlit-1', name: DOC_NAME, subject: SUBJECT })
  await shot(p, 'f-ga-03-private-file-card')
  // asked again: the same card, not a second one
  await ask(p, ASK.save)
  await expect(p.locator('.row.r-agent .bubble.agent').filter({ hasText: '이 대화로 가져왔어요' })).toHaveCount(2, { timeout: 60_000 })
  expect((await S.q(`select 1 from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.kind='file' and m.content ? 'gmailAtt'`, [OW.id])).length).toBe(1)
  // nothing of it at a public address
  expect((await S.q(`select 1 from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.kind='file' and m.content->>'url' like '%/object/public/%' and m.content->>'name' like '%.doc'`, [OW.id])).length).toBe(0)
  expect(p.errors).toEqual([])
  await p.context().close()
})
