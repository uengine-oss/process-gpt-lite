// 내 PC 의 Claude Code 가 앱의 브라우저를 쓴다 — 실제 DB · 실제 실행 토큰 · 실제 HTTP(/api/local-agents/tools/browser) · 실제 Chromium, 모델 없이
// (change local-agent-browser-mcp, 녹화 2026-12-14 20:23:55 「클로드 코드 로컬 … 브라우저를 접근을 못한다 … MCP 로 이걸 얘가 제공해 주면 되거든」).
// 데스크톱 앱의 MCP 서버(desktop/src/mcp)가 보내는 그대로 실행의 도구 토큰으로 부른다. 작업은 서버의 브라우저에서 돈다(시험 데스크톱은 PC 브라우저가
// 없는 옛 판 — 어디서 돌지는 PC 의 「브라우저 작업」 설정이 정하고 그 규칙은 그대로다: test/browser-local.test.js). 판정은 가짜 판정 서버, 사이트 읽기는 가짜 모델.
//   PB-I-01 사람의 말이 가상 상점을 말한 실행: 열면 그 채팅방에 작업 카드(「Claude Code · 내 PC — …」)가 서고 페이지 글 · 화면 사진이 돌아온다.
//           「공유하기」는 승인 카드에서 기다리고(CLI 의 호출은 기다린다고 듣는다) 사람이 「취소」하면 누르지 않았다고 듣는다. 말이 사라고 하지 않았으면
//           「다시 주문하기」는 누르지 않는다(구매 관문). browser_done 이면 카드가 끝난다
//   PB-I-02 사람의 말이 다시 주문하라고 한 실행: 「다시 주문하기」는 승인 카드 → 「승인」 뒤에 눌려 새 주문 번호. 저장된 로그인은 페이지에만 채워지고
//           CLI 에 돌아가는 어떤 답에도 아이디 · 비밀번호가 없다(페이지가 되비춘 값도 가려 읽힌다). 실행이 끝나면 같은 토큰은 403, 열려 있던 작업도 끝난다
//   PB-I-03 사이트를 말하지 않은 실행: 따로 연 빈 브라우저에서 읽기만(그 까닭을 한 번), 서명이 틀린 토큰은 401, CLI 가 한동안 쓰지 않으면 작업이 끝난다
// 시험 사람은 이 파일의 회사(pcbrowser-test)에 만들고 끝나면 지운다. DB 가 없으면 건너뜀.
// Run: node --test --test-concurrency=1 test/pcBrowser.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { startPcShop } from './fixtures/pcShop.mjs'

const TENANT = 'pcbrowser-test-' + crypto.randomBytes(4).toString('hex')
const port = offset => process.env.PCB_PORT ? Number(process.env.PCB_PORT) + offset : 0
// (this test's made-up site runs on this machine: the server's browser may open it — lib/privateNet.js)
process.env.PRO_BROWSER_PRIVATE_ALLOW = '127.0.0.1,localhost'

// ---- the judge: the effect gate (lib/browser.js EFFECT_OPTIONS) reads sharing as sending, a reorder as a shopping step, the rest looks ----
const effects = []
const judge = await new Promise((r) => {
  const s = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      const b = JSON.parse(raw || '{}')
      const keys = (b.options || []).map((o) => o.key)
      const state = String(b.state || '')
      const control = /Control: "([^"]*)"/.exec(state)?.[1] || ''
      let p
      if (keys.includes('irreversible')) {
        effects.push({ control, state })
        p = /공유/.test(control) ? { send: 0.92 } : /주문/.test(control) ? { shop: 0.92 } : { look: 0.9 }
      } else p = keys.includes('buy') ? { buy: /주문해/.test(state) ? 1 : 0, no: /주문해/.test(state) ? 0 : 1 } : keys.includes('login_needed') ? { ok: 1 } : keys.includes('none') ? { none: 1 } : keys.includes('new') ? { new: 1 } : { [keys.at(-1) || 'other']: 1 }
      res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ probabilities: p, model: 'scripted' }))
    })
  })
  s.listen(port(0), '127.0.0.1', () => r(s))
})
// ---- the model: only the reading of which sites the person's words name (lib/agentBrowser.js namedSites); the browser's model is the CLI ----
const modelAsked = []
const llm = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', () => {
    const b = JSON.parse(raw || '{}')
    const sys = String(b.messages?.[0]?.content || '')
    modelAsked.push(sys.slice(0, 80))
    let content = b.response_format ? '{}' : 'OK'
    if (sys.includes("Name the website(s) the person's own words ask")) content = JSON.stringify({ sites: /가상 상점/.test(String(b.messages?.at(-1)?.content || '')) ? ['127.0.0.1'] : [], skills: [] })
    else if (sys.startsWith('You weigh one situation')) {
      const keys = (String(b.messages?.[1]?.content || '').split('\nOptions:\n')[1] || '').split('\n').map((l) => /^- ([a-z_0-9]+):/.exec(l)?.[1]).filter(Boolean)
      content = JSON.stringify({ probabilities: Object.fromEntries(keys.map((k) => [k, k === 'outside' ? 0.9 : 0.1 / Math.max(1, keys.length - 1)])) })
    } else if (sys.startsWith('You classify one remark')) content = JSON.stringify({ key: 'look', confidence: 0.9 })
    res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ choices: [{ message: { role: 'assistant', content }, finish_reason: 'stop' }] }))
  })
})
await new Promise((r) => llm.listen(port(1), '127.0.0.1', r))
const NOWHERE = 'http://127.0.0.1:9'
// throwaway vault keyring (as test/browser-vault.test.js)
const KEYS = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-pcbrowser-vault-'))
{
  const k = crypto.randomBytes(32)
  const kid = crypto.createHash('sha256').update(k).digest('hex').slice(0, 12)
  fs.writeFileSync(path.join(KEYS, 'keyring.json'), JSON.stringify({ current: kid, keys: [{ id: kid, key: k.toString('base64') }] }), { mode: 0o600 })
}
Object.assign(process.env, {
  PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '', PRO_DESKTOP_LATEST: '0.2.8',
  PRO_LLM_BASE_URL: `http://127.0.0.1:${llm.address().port}/v1`, PRO_LLM_API_KEY: 'test', PRO_LLM_KEYS: 'off', PRO_LLM_FRONT_MODEL: 'front-fake',
  PRO_JUDGE_URL: `http://127.0.0.1:${judge.address().port}/judge`, PRO_JUDGE_LLM: '1', PRO_EFFECT_JUDGE_MODEL: 'fast', PRO_EMBED_URL: '',
  PRO_CONTEXT_ROUTER_URL: '', PRO_DEEPAGENTS_URL: NOWHERE, PRO_MCP_HUB_URL: NOWHERE, PRO_COMPLETION_URL: NOWHERE, PRO_MEMENTO_URL: NOWHERE, PRO_ONTOLOGY_BOLT_URL: '',
  PRO_BROWSER_SKILLS_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-pcbrowser-skills-')),
  // (a call waits this long for what came of its action — 4 minutes in production; the CLI looks again)
  PRO_PC_BROWSER_WAIT_MS: '4000', PRO_PC_BROWSER_IDLE_MS: '5000',
  PRO_VAULT_KEYRING: path.join(KEYS, 'keyring.json'),
})
delete process.env.PRO_VAULT_KEK

const { q, pool } = await import('../lib/supa.js')
const D = await import('../lib/localAgents/devices.js')
const H = await import('../lib/localAgents/hub.js')
const ST = await import('../lib/localAgents/steps.js')
const CH = await import('../lib/localAgents/chat.js')
const PB = await import('../lib/localAgents/pcBrowser.js')
const browser = await import('../lib/browser.js')
const vault = await import('../lib/vault.js')
const up = await q('select 1 from pro_local_jobs limit 1').then(() => true, () => false)
if (up) { await q('insert into tenants (id) values ($1) on conflict do nothing', [TENANT]); ST.wire(); CH.wireChat() }

const users = []
async function person(name) {
  const u = { id: crypto.randomUUID(), name, email: `${crypto.randomBytes(3).toString('hex')}@pcbrowser.test` }
  users.push(u.id)
  await q(`insert into pro_profile (user_id, name, email) values ($1,$2,$3) on conflict (user_id) do update set name=$2`, [u.id, name, u.email])
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)`, [u.id, u.email, name, TENANT])
  return u
}
// a desktop as the hub sees it: the tools (0.2.8) and the browser through them (liteBrowser), no app browser of its own for tasks (caps.browser)
async function desktop(user) {
  const { token } = await D.issue(user, { name: `${user.name}의 맥`, platform: 'darwin', appVersion: '0.2.8' })
  const got = []
  const transport = { send: (t) => got.push(JSON.parse(t)), close: (code) => got.push({ type: 'closed', code }) }
  const link = await H.open(transport, { type: 'hello', token, device: { name: `${user.name}의 맥`, appVersion: '0.2.8' },
    caps: { clis: { 'claude-code': { installed: true, version: '2.1.341' } }, maxJobs: 2, terminal: true, conversation: true, chat: true, leaveOffSettings: true,
      liteTools: true, liteBrowser: true }, prefs: { enabled: true }, active: [] })
  assert.ok(!link.error, link.error)
  return { link, jobs: () => got.filter((m) => m.type === 'job').map((m) => m.job) }
}
// the person's message to their Claude Code: a chat run on their desktop, with its tool token (what the desktop's MCP server sends)
async function chatRun(user, pc, text) {
  const [thread] = await q(`insert into pro_threads (user_id, kind, title) values ($1,'chat','채팅') returning *`, [user.id])
  const r = await CH.send({ user, thread, text, agent: 'claude-code' })
  const payload = pc.jobs().find((j) => j.id === r.jobId)
  assert.ok(payload?.tools?.token, 'the run has its tool token')
  return { jobId: r.jobId, thread, tools: payload.tools }
}
// the tool routes as the BFF mounts them, on a port of their own
const express = (await import('express')).default
const { pcToolRoutes } = await import('../routes/pcProposals.js')
const app = express()
app.use('/api/local-agents/tools', pcToolRoutes())
const srv = up ? await new Promise((ok) => { const x = app.listen(port(2), '127.0.0.1', () => ok(x)) }) : null
const BASE = srv ? `http://127.0.0.1:${srv.address().port}/api/local-agents/tools` : ''
// one call, as desktop/src/runner/tools.js browserCall makes it
async function tool(token, name, args = {}) {
  const r = await fetch(`${BASE}/browser`, { method: 'POST', headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', 'X-PGL-Lang': 'ko' }, body: JSON.stringify({ tool: name, args }) })
  const body = await r.json().catch(() => ({}))
  return { status: r.status, ...body }
}
// the page as the CLI read it: its numbered elements
const pageOf = (out) => { const line = String(out.text || '').split('\n\n').find((l) => l.startsWith('{')); return line ? JSON.parse(line) : { els: [], text: '' } }
const elOf = (out, text) => pageOf(out).els.find((e) => e.text === text || e.name === text)
const until = async (fn, ms = 20000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return v; await new Promise((r) => setTimeout(r, 100)) } }
const msgs = (tid) => q('select id, role, kind, content from pro_messages where thread_id=$1 order by created_at, id', [tid])
const cardOf = async (tid, id) => (await msgs(tid)).find((m) => String(m.id) === String(id))
const pendingApproval = (tid) => until(async () => (await msgs(tid)).find((m) => m.kind === 'choice' && m.content.approval && m.content.state === 'pending'))
// 「승인」 on the card itself (as /api/choices/:id does — an approval is never given from a notification)
const approveOnCard = async (userId, card) => {
  await q(`update pro_messages set content = content || $2::jsonb where id=$1`, [card.id, JSON.stringify({ state: 'answered', value: '승인' })])
  browser.resume(userId, 'The user chose: 승인. Continue with that choice.')
}
// the CLI looks again while the action waits (on the person's card, or the page)
async function settled(token, r) {
  for (let n = 0; n < 15 && ['waiting_for_person', 'running', 'queued', 'busy'].includes(r.state); n++) r = await tool(token, 'browser_look', { screenshot: false })
  return r
}

after(async () => {
  for (const id of [...PB._runs.keys()]) PB._runs.get(id)?.pilot?.end('test over')
  if (up) {
    for (const u of users) {
      try { browser.cancel(u, null, { all: true }) } catch { /* none */ }
      await browser.close(u).catch(() => {})
      fs.rmSync(path.join(browser.PROFILES, u), { recursive: true, force: true })
      await q(`delete from pro_vault_items where user_id=$1`, [u]).catch(() => {})
      await q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)`, [u]).catch(() => {})
      await q(`delete from pro_threads where user_id=$1`, [u]).catch(() => {})
      await q(`delete from pro_profile where user_id=$1`, [u]).catch(() => {})
      await q(`delete from users where id=$1`, [u]).catch(() => {})
    }
    for (const t of ['pro_local_jobs', 'pro_local_devices', 'pro_chat_agents']) await q(`delete from ${t} where tenant_id=$1`, [TENANT]).catch(() => {})
  }
  H.reset()
  srv?.close()
  llm.close()
  judge.close()
  await pool.end()
  fs.rmSync(KEYS, { recursive: true, force: true })
  setTimeout(() => process.exit(0), 300).unref()
})

test('PB-I-01 말한 사이트: 카드 · 페이지 · 사진, 공유는 승인 카드에서 취소, 사라는 말 없이는 주문 안 함, 끝', { skip: !up, timeout: 120_000 }, async () => {
  const shop = await startPcShop()
  try {
    const a = await person('정하윤')
    const pc = await desktop(a)
    const run = await chatRun(a, pc, '가상 상점에서 최근 주문 번호를 확인해 줘')
    assert.equal(run.tools.browser, true, 'a desktop that gives the browser is told it may')
    const T = run.tools.token
    // open: the page, its picture, a task card in the run's chat
    const o = await tool(T, 'browser_open', { url: shop.url, purpose: '최근 주문 번호 확인' })
    assert.equal(o.status, 200, JSON.stringify(o))
    assert.equal(o.state, 'page', o.text)
    assert.match(o.text, /A-1234/)
    assert.ok(o.image && Buffer.from(o.image, 'base64').length > 1000, 'the picture of the page')
    assert.equal(o.read_only, undefined, 'the words name the site: it works as the person')
    const card = await cardOf(run.thread.id, o.task_id)
    assert.equal(card?.kind, 'task', 'its card in the run\'s chat')
    assert.match(String(card.content.title || card.content.goal), /^Claude Code · 내 PC — 최근 주문 번호 확인/)
    // a search: typed on the site the words name — no card
    const typed = await tool(T, 'browser_type', { i: elOf(o, '상품 검색').i, text: '무선 마우스' })
    assert.equal(typed.state, 'page', typed.text)
    const found = await tool(T, 'browser_click', { i: elOf(typed, '검색').i })
    assert.match(found.text, /검색 결과: 무선 마우스 3건/)
    // sharing waits on the person's approval card; the CLI's call hears that it waits
    const share = tool(T, 'browser_click', { i: elOf(found, '공유하기').i })
    const ask = await pendingApproval(run.thread.id)
    assert.ok(ask, 'an approval card')
    assert.match(ask.content.question, /공유하기/)
    const waiting = await share
    assert.equal(waiting.state, 'waiting_for_person', waiting.text)
    assert.match(waiting.text, /asking the person on its card/)
    // 「취소」: not pressed
    assert.equal(await browser.answerCard(a.id, ask.id, '취소'), true)
    const declined = await settled(T, await tool(T, 'browser_look', { screenshot: false }))
    assert.match(declined.text, /Result: not (done|pressed)[^\n]*declined/, declined.text)
    assert.doesNotMatch(declined.text, /친구에게 보냈어요/)
    assert.ok(effects.some((e) => e.control === '공유하기' && e.state.includes('가상 상점에서 최근 주문 번호를 확인해 줘')), "the gate read the person's own words")
    // no words of the person's ask to buy: 「다시 주문하기」 is not pressed (lib/browser.js purchaseGate)
    const re = await tool(T, 'browser_click', { i: elOf(declined, '다시 주문하기').i })
    assert.match(re.text, /does not ask to buy/)
    assert.doesNotMatch(re.text, /B-5678/)
    // done: the card ends with the CLI's words
    const d = await tool(T, 'browser_done', { summary: '최근 주문 번호는 A-1234 예요.' })
    assert.equal(d.state, 'done', d.text)
    const end = await until(async () => { const c = await cardOf(run.thread.id, o.task_id); return ['done', 'needs_review'].includes(c?.content?.state) && c })
    assert.ok(end, 'the card ended')
    assert.match(String(end.content.summary || ''), /A-1234/)
  } finally { await shop.close() }
})

test('PB-I-02 다시 주문하라는 말: 승인 뒤 주문 · 저장된 로그인은 페이지에만 · 실행이 끝나면 403', { skip: !up, timeout: 120_000 }, async () => {
  const shop = await startPcShop()
  const PASS = `Pc-Browser-${crypto.randomBytes(4).toString('hex')}`
  try {
    const a = await person('윤가람')
    const pc = await desktop(a)
    await vault.putItem(a.id, 'login', new URL(shop.url).hostname, { username: 'doyun@shop.test', password: PASS })
    const run = await chatRun(a, pc, '가상 상점에서 무선 마우스 다시 주문해 줘')
    const T = run.tools.token
    const all = []
    const call = async (name, args) => { const r = await tool(T, name, args); all.push(r); return r }
    const o = await call('browser_open', { url: shop.url, purpose: '무선 마우스 다시 주문' })
    assert.equal(o.state, 'page', o.text)
    // 「다시 주문하기」: the person asked for it — still on the approval card (a shopping step of a task an agent started)
    const press = call('browser_click', { i: elOf(o, '다시 주문하기').i })
    const ask = await pendingApproval(run.thread.id)
    assert.ok(ask, 'an approval card')
    await approveOnCard(a.id, ask)
    const ordered = await settled(T, await press)
    assert.match(ordered.text, /주문을 넣었어요: 주문번호 B-5678/, ordered.text)
    // a saved sign-in: filled on the page, never in what the CLI gets
    const login = await call('browser_open', { url: `${shop.url}login` })
    assert.equal(login.state, 'page', login.text)
    const u = await settled(T, await call('browser_fill_saved', { i: elOf(login, '아이디').i, field: 'username' }))
    const p = await settled(T, await call('browser_fill_saved', { i: elOf(u, '비밀번호').i, field: 'password' }))
    assert.equal(p.state, 'page', p.text)
    // (the page echoes what was filled — what the CLI reads of it is masked; the fields only say they are filled)
    assert.match(p.text, /입력한 아이디: \[vault\]/, 'the value reached the page; its echo is masked')
    assert.deepEqual(pageOf(p).els.filter((e) => e.filled).map((e) => e.text), ['아이디', '비밀번호'])
    await call('browser_look', { screenshot: true })
    for (const r of all) {
      const said = JSON.stringify({ ...r, image: undefined })
      assert.ok(!said.includes(PASS) && !said.includes('doyun@shop.test'), `no saved sign-in in what the CLI got (${r.state})`)
    }
    // the run is over: the token closes with it — and the task open on it ends too
    await q(`update pro_local_jobs set state='done' where id=$1`, [run.jobId])
    const after = await tool(T, 'browser_look')
    assert.equal(after.status, 403)
    assert.equal(after.code, 'job_over')
    const end = await until(async () => { const c = await cardOf(run.thread.id, o.task_id); return !['running', 'needs_input', 'queued'].includes(c?.content?.state) && c }, 30000)
    assert.ok(end, 'the task ended with the run')
    assert.match(JSON.stringify(end.content), /실행이 끝나 브라우저 작업도 마쳤어요/)
  } finally { await shop.close() }
})

test('PB-I-03 사이트를 말하지 않은 실행은 읽기만 · 틀린 토큰 401 · 한동안 안 쓰면 끝', { skip: !up, timeout: 120_000 }, async () => {
  const shop = await startPcShop()
  try {
    const a = await person('정하윤')
    const pc = await desktop(a)
    const run = await chatRun(a, pc, '이 페이지에 무슨 내용이 있는지 읽어 줘')
    const T = run.tools.token
    // a forged token: nothing
    const bad = await tool(`${T.slice(0, -4)}AAAA`, 'browser_open', { url: shop.url })
    assert.equal(bad.status, 401)
    const o = await tool(T, 'browser_open', { url: shop.url, purpose: '페이지 읽기' })
    assert.equal(o.state, 'page', o.text)
    assert.equal(o.read_only, true)
    assert.match(o.text, /^This browser task only reads public pages/)
    const card = await cardOf(run.thread.id, o.task_id)
    assert.equal(card.content.readOnly, true)
    // the CLI goes quiet: the task ends after IDLE_MS (5 s here) with its words on the card
    const end = await until(async () => { const c = await cardOf(run.thread.id, o.task_id); return !['running', 'needs_input', 'queued'].includes(c?.content?.state) && c }, 30000)
    assert.ok(end, 'ended')
    assert.match(JSON.stringify(end.content), /한동안 브라우저를 쓰지 않아 작업을 마쳤어요/)
    const told = await tool(T, 'browser_look')
    assert.match(told.text, /The browser task is over|ended/)
    const reopened = await tool(T, 'browser_look')
    assert.equal(reopened.state, 'none', 'told once: then nothing is open')
  } finally { await shop.close() }
})

test('PB-I-04 카드에서 멈춘 뒤 같은 실행은 새로 직접 쓴 말이 있어야 다시 계정으로 작업한다', { skip: !up, timeout: 60_000 }, async () => {
  const shop = await startPcShop()
  try {
    const a = await person('윤가람')
    const pc = await desktop(a)
    const run = await chatRun(a, pc, '가상 상점에서 다시 주문해 줘')
    const T = run.tools.token
    const open = () => tool(T, 'browser_open', { url: shop.url, purpose: '가상 상점 주문 조회' })
    const o = await open()
    assert.equal(o.state, 'page', o.text)
    assert.equal(o.read_only, undefined)
    const [stale] = await q('select * from pro_local_jobs where id=$1', [run.jobId])
    assert.ok(browser.cancel(a.id, o.task_id))
    assert.equal((await until(async () => {
      const r = await tool(T, 'browser_look')
      return r.state === 'cancelled' && r
    }, 5000))?.state, 'cancelled')

    // The request had read its job before the stop, but reaches the pilot just after it.
    const reopened = await PB.call({ user: a, job: stale, device: { id: stale.device_id } },
      { tool: 'browser_open', args: { url: shop.url, purpose: '가상 상점' } })
    assert.equal(reopened.read_only, true)
    const card = await cardOf(run.thread.id, reopened.task_id)
    assert.equal(card.content.readOnly, true)
    assert.doesNotMatch(card.content.goal, /다시 주문해 줘/)
    await tool(T, 'browser_done', { summary: '공개 페이지만 확인' })
    const [saved] = await q('select chat from pro_local_jobs where id=$1', [run.jobId])
    assert.ok(saved.chat.browserStoppedAt, '실행에 중지 시각을 보존한다')
    const turn = await CH.send({ user: a, thread: run.thread, text: '가상 상점에서 최근 주문을 확인해 줘', agent: 'claude-code' })
    assert.equal(turn.jobId, run.jobId)
    const fresh = await open()
    assert.equal(fresh.state, 'page', fresh.text)
    assert.equal(fresh.read_only, undefined)
    const next = await cardOf(run.thread.id, fresh.task_id)
    assert.match(next.content.goal, /최근 주문을 확인해 줘/)
    assert.doesNotMatch(next.content.goal, /다시 주문해 줘/)
    await tool(T, 'browser_done', { summary: '최근 주문 확인' })
  } finally { await shop.close() }
})


test('PB-I-05 멈춤 저장 실패 뒤에는 재시작과 새 입력에도 같은 실행은 읽기 전용이다', { skip: !up, timeout: 60000 }, async () => {
  const shop = await startPcShop()
  const query = pool.query
  try {
    const user = await person('정하윤')
    const run = await chatRun(user, await desktop(user), '가상 상점에서 다시 주문해 줘')
    const open = { tool: 'browser_open', args: { url: shop.url, purpose: '가상 상점' } }
    const first = await tool(run.tools.token, open.tool, open.args)
    assert.equal(first.state, 'page')
    assert.equal(first.read_only, undefined)
    let failed = false
    pool.query = function (sql, values, ...rest) {
      if (values?.[0] === run.jobId && String(sql).includes("chat - 'browserGuard'") && values[2]) {
        failed = true
        // Run the actual UPDATE, forcing PostgreSQL to roll it back while returning the row.
        return query.call(this, sql.replace('returning id', 'returning id, 1 / ($3::bigint - $3::bigint)'), values)
      }
      return query.call(this, sql, values, ...rest)
    }
    assert.ok(browser.cancel(user.id, first.task_id))
    assert.ok(await until(async () => (await tool(run.tools.token, 'browser_look')).state === 'cancelled', 5000))
    pool.query = query
    assert.ok(failed)
    const turn = await CH.send({ user, thread: run.thread, text: '가상 상점에서 주문을 확인해 줘', agent: 'claude-code' })
    assert.equal(turn.jobId, run.jobId)
    const [job] = await q('select * from pro_local_jobs where id=$1', [run.jobId])
    assert.ok(job.chat.browserGuard)
    const fresh = await import('../lib/localAgents/pcBrowser.js?restart')
    const ctx = { user, job, device: { id: job.device_id } }
    const next = await fresh.call(ctx, open)
    assert.equal(next.read_only, true)
    assert.doesNotMatch((await cardOf(run.thread.id, next.task_id)).content.goal, /주문해 줘|주문을 확인/)
    await fresh.call(ctx, { tool: 'browser_done', args: { summary: '조회만' } })
    assert.equal((await tool(run.tools.token, open.tool, open.args)).read_only, true)
    await tool(run.tools.token, 'browser_done', { summary: '조회만' })
  } finally { pool.query = query; await shop.close() }
})

test('PB-I-06 실행 카드 멈추기는 대기 중인 공유 승인도 취소하고 CLI 세션은 유지한다', { skip: !up, timeout: 60000 }, async () => {
  const shop = await startPcShop()
  try {
    const user = await person('정하윤')
    const pc = await desktop(user)
    const text = '가상 상점에서 최근 주문을 확인해 줘'
    const run = await chatRun(user, pc, text)
    const sid = crypto.randomUUID()
    await H.receive(pc.link, { type: 'term-open', sid, kind: 'chat', ref: run.jobId, agent: 'claude-code', cols: 80, rows: 24 })
    await H.receive(pc.link, { type: 'tx', sid, items: [{ id: 'u1', t: 'user', text, first: true, at: new Date().toISOString() }] })
    const token = run.tools.token
    const open = () => tool(token, 'browser_open', { url: shop.url })
    const first = await open()
    const click = tool(token, 'browser_click', { i: elOf(first, '공유하기').i })
    const ask = await pendingApproval(run.thread.id)
    assert.ok(ask)
    const [job] = await q('select * from pro_local_jobs where id=$1', [run.jobId])
    await assert.rejects(ST.interruptNow({ id: crypto.randomUUID() }, job), e => e.status === 403)
    await ST.interruptNow(user, job)
    assert.equal(await browser.answerCard(user.id, ask.id, '승인'), false)
    assert.equal((await settled(token, await click)).state, 'cancelled')
    assert.equal((await open()).read_only, true)
    await tool(token, 'browser_done', { summary: '조회만' })
    const relay = await import('../lib/localAgents/relay.js')
    assert.equal(relay.stats(relay.get(TENANT, sid)).exited, false)
    await H.receive(pc.link, { type: 'term-exit', sid, code: 0 })
  } finally { await shop.close() }
})

test('PB-I-07 정상 종료 뒤 처리한 요청은 재사용하지 않고 작업 도중의 새 지시는 남긴다', { skip: !up, timeout: 60000 }, async () => {
  const shop = await startPcShop()
  try {
    const user = await person('윤가람')
    const run = await chatRun(user, await desktop(user), '가상 상점에서 주문 내역을 공유해 줘')
    const token = run.tools.token
    const open = () => tool(token, 'browser_open', { url: shop.url, purpose: '가상 상점' })
    const done = () => tool(token, 'browser_done', { summary: '조회 완료' })
    assert.equal((await open()).read_only, undefined)
    assert.equal((await done()).state, 'done')
    const again = await open()
    assert.equal(again.read_only, true)
    assert.doesNotMatch((await cardOf(run.thread.id, again.task_id)).content.goal, /공유해 줘/)
    const turn = await CH.send({ user, thread: run.thread, text: '가상 상점에서 배송 상태를 확인해 줘', agent: 'claude-code' })
    assert.equal(turn.jobId, run.jobId)
    await done()
    const fresh = await open()
    assert.equal(fresh.state, 'page')
    assert.equal(fresh.read_only, undefined)
    const card = await cardOf(run.thread.id, fresh.task_id)
    assert.match(card.content.goal, /배송 상태를 확인해 줘/)
    assert.doesNotMatch(card.content.goal, /공유해 줘/)
    await done()
  } finally { await shop.close() }
})
