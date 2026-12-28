// 사람 PC 의 브라우저(데스크톱 앱)에서 막힌 브라우저 작업을 사람에게 넘기고 다시 받는다(change browser-stuck-handoff — 2026-12-14 녹화 세 편:
// 가나정밀 로그인 화면에서 볼트가 열리지 않고 「화면 내리기」 다섯 번 끝에 「같은 화면에서 멈춤」, 「이 PC에서 보기」로 사람이 해 준 뒤 돌려줄 길이
// 없음, 기다리는 작업 위에 「login.gana.example에서 이어서 하는 중」). 진짜 데스크톱 앱 코드(Electron)가 이 시험 서버의 링크에 붙고, 모델은 대본,
// 판정은 「회사 게이트웨이 모델」처럼 답하지 않거나(빈 답 · finish_reason length) 자신 있게 틀리는 시험 서버, 사이트는 fixtures/drivers.mjs.
//   BSH-I-01 로그인 화면 · 판정이 답하지 않음 · 저장된 로그인 없음 → 모델에게 묻기 전에 보관함 카드(로그인 정보 저장)와 「직접 로그인」 —
//            「이 PC에서 보기」를 누르면 카드에 pcShown(「계속하기」), 창을 내려도 「…에서 이어서 하는 중」은 뜨지 않고, 「계속하기」로 이어서
//            (같은 로그인 폼에서 다시 묻지 않고 모델이 진행)
//   BSH-I-02 판정이 「진행 가능」이라고 자신 있게 틀려도: 로그인 폼에서 두 번 바뀌지 않으면 로그인 흐름 — 저장된 로그인을 보관함이 넣고 들어간다
//            (「같은 화면에서 멈춤」 없이)
//   BSH-I-03 같은 화면 다섯 번 → 기다림(이유: 「이 PC에서 보기」 → 「계속하기」) → 이 PC에서 보기 → 「계속하기」: 모델이 그 사실과 「지금 화면에서
//            이어서」를 듣고 이어서 끝낸다 — 기다리는 동안 「이어서 하는 중」 없음
// Run: node --test test/browser-stuck-handoff.local.test.js  (로컬 DB, desktop/ 의 npm ci)
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { startDriverSite, PASSWORD } from './fixtures/drivers.mjs'
import { startDesktopBrowser, haveElectron, needsWindow } from './fixtures/desktopBrowser.mjs'
process.env.PRO_BROWSER_PRIVATE_ALLOW ??= '127.0.0.1,localhost'

const skip = haveElectron() ? false : 'desktop/ 에 Electron 이 없다(npm ci)'
const WALL_QUESTION = 'A browser agent is doing the task above'

// ---- the scripted model: per goal a list of moves (a tool call, or a function of the request) ----
const scripts = {}
const bodies = []
const lastSnap = (body) => JSON.parse([...body.messages].reverse().find((m) => m.role === 'user' && typeof m.content === 'string' && m.content.startsWith('{')).content.split('\n')[0])
const pick = (body, text) => {
  const e = lastSnap(body).els.find((x) => x.text === text)
  if (!e) throw new Error(`no element ${text}`)
  return e.i
}
// how the page's wall check answers: 'gateway' — no answer (a weight on no option), 'sureOk' — 「the agent can go on」 at 0.96 even on a
// sign-in form
const walls = { mode: 'sureOk' }
const llm = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', async () => {
    const body = JSON.parse(raw)
    bodies.push(body)
    let message, finish = 'stop'
    if (body.response_format && JSON.stringify(body.messages).includes(WALL_QUESTION)) { message = { role: 'assistant', content: '' }; finish = 'length' }
    else if (body.response_format) message = { role: 'assistant', content: JSON.stringify({ title: 'PC 브라우저 작업', steps: ['열기', '하기', '정리'] }) }
    else {
      const goal = /Goal: (.*)/.exec(body.messages[0].content)?.[1] || ''
      const s = scripts[goal]
      const step = s.moves[Math.min(s.i++, s.moves.length - 1)]
      let move
      try { move = typeof step === 'function' ? await step(body) : step } catch (e) { move = ['text', `script error: ${e.message}`] }
      const [name, given] = move
      // (one model for the work and its judgments: finish says itself how each part of the goal stands — lib/browserSelfCheck.js)
      const args = name === 'finish' ? { parts: [{ part: goal || '-', state: 'done' }], ...given } : given
      message = name === 'text' ? { role: 'assistant', content: args }
        : { role: 'assistant', content: null, tool_calls: [{ id: 'call_' + crypto.randomUUID().slice(0, 8), type: 'function', function: { name, arguments: JSON.stringify(args) } }] }
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message, finish_reason: finish }] }))
  })
})
const judgeServer = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', () => {
    const { options, state = '' } = JSON.parse(raw)
    const keys = options.map((o) => o.key)
    // (no answer: a weight on no option — what the company's model gives when it thinks its tokens away; its failure shapes on the model
    // itself are browser-stuck-handoff.test.js'. A judge server that fails is taken as down for a minute — every check then goes to the model)
    if (keys.includes('login_needed') && walls.mode === 'gateway') { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ probabilities: {}, model: 'gateway' })) }
    const probabilities = keys.includes('idle') ? { idle: 0.05, busy: 0.95 }
      : keys.includes('signed_in') ? Object.fromEntries(keys.map((k) => [k, k === (/환영합니다/.test(state) ? 'signed_in' : 'pending') ? 0.95 : 0.01]))
        : Object.fromEntries(keys.map((k) => [k, k === 'ok' ? 0.96 : 0.01]))
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ probabilities, model: 'scripted' }))
  })
})
await new Promise((r) => llm.listen(0, '127.0.0.1', r))
await new Promise((r) => judgeServer.listen(0, '127.0.0.1', r))
Object.assign(process.env, { PRO_LLM_BASE_URL: `http://127.0.0.1:${llm.address().port}`, PRO_LLM_API_KEY: 'test', PRO_JUDGE_URL: `http://127.0.0.1:${judgeServer.address().port}/judge`, PRO_CONTEXT_ROUTER_URL: '' })
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-stuck-handoff-'))
const kek = crypto.randomBytes(32)
const kid = crypto.createHash('sha256').update(kek).digest('hex').slice(0, 12)
fs.writeFileSync(path.join(tmp, 'keyring.json'), JSON.stringify({ current: kid, keys: [{ id: kid, key: kek.toString('base64') }] }), { mode: 0o600 })
process.env.PRO_VAULT_KEYRING = path.join(tmp, 'keyring.json')
delete process.env.PRO_VAULT_KEK

const browser = await import('../lib/browser.js')
const bus = await import('../lib/bus.js')
const vault = await import('../lib/vault.js')
const H = await import('../lib/localAgents/hub.js')
const D = await import('../lib/localAgents/devices.js')
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')

const T = config.tenantId
const user = crypto.randomUUID()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn, ms = 15_000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await sleep(100) } }
let site, hub, pc, threadId
const card = async (goal) => (await q(`select id, content from pro_messages where thread_id=$1 and kind='task' and content->>'goal'=$2 order by created_at desc limit 1`, [threadId, goal]))[0]
const run = (goal, moves, extra = {}) => { scripts[goal] = { i: 0, moves }; return browser.runBrowserTask({ userId: user, threadId, goal, startUrl: `${site.url}/shop`, gates: false, ...extra }) }
const pcLink = () => H.linksOf(T, user).find((l) => l.caps.browser) || null
// the line above the composer (lib/browser.js say → 'status'), as the page gets it
const statuses = []
let off = null

before(async () => {
  if (skip) return
  site = await startDriverSite()
  hub = http.createServer()
  H.attach(hub)
  await new Promise((r) => hub.listen(0, '127.0.0.1', r))
  const { token } = await D.issue({ id: user }, { name: '시험 PC', platform: process.platform, appVersion: '0.2.8' })
  pc = startDesktopBrowser({ server: `http://127.0.0.1:${hub.address().port}`, token, userData: path.join(tmp, 'pc'), device: '시험 PC' })
  assert.equal(await pc.ready, user)
  await until(() => pcLink())
  ;[{ id: threadId }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','stuck handoff test') returning id`, [user])
  off = bus.subscribe(user, { writableLength: 0, write(l) { if (l.startsWith('event: status')) statuses.push({ at: Date.now(), ...JSON.parse(l.split('\ndata: ')[1]) }); return true } })
})
after(async () => {
  off?.()
  await browser.close(user).catch(() => {})
  await pc?.stop()
  hub?.close()
  await site?.close()
  llm.close(); llm.closeAllConnections?.()
  judgeServer.close()
  for (const t of ['pro_vault_items', 'pro_vault_keys', 'pro_vault_audit', 'pro_threads']) await q(`delete from ${t} where user_id=$1`, [user]).catch(() => {})
  await q('delete from pro_local_devices where user_id=$1', [user]).catch(() => {})
  await q('delete from pro_profile where user_id=$1', [user]).catch(() => {})
  await pool.end()
  fs.rmSync(path.join(browser.PROFILES, user), { recursive: true, force: true })
  fs.rmSync(tmp, { recursive: true, force: true })
})

const goingOn = (from) => statuses.filter((x) => x.at >= from && x.threadId === threadId && /이어서 하는 중|Going on in/.test(String(x.text || '')))

test('BSH-I-01 로그인 화면 · 판정이 답하지 않음 · 저장된 로그인 없음 → 보관함 카드와 「직접 로그인」, 「이 PC에서 보기」 뒤 「계속하기」로 이어서', { skip: needsWindow() }, async () => {
  walls.mode = 'gateway'
  const goal = '로그인 화면에서 판정 없음'
  const n0 = bodies.length
  try {
    const p = run(goal, [
      (b) => ['note', { text: lastSnap(b).title }],
      ['finish', { summary: '이어서 했어요.' }],
    ], { startUrl: `${site.origin2}/login` })
    const c = await until(async () => { const x = await card(goal); return x?.content?.state === 'needs_input' ? x : null })
    assert.ok(c, '사람을 기다린다')
    assert.equal(c.content.need, 'login', '「같은 화면에서 멈춤」이 아니라 로그인')
    assert.match(c.content.reason, /로그인 정보를 저장/)
    const [vc] = await q(`select content from pro_messages where thread_id=$1 and kind='vault' and content->>'taskId'=$2`, [threadId, c.id])
    assert.deepEqual([vc?.content?.kind, vc?.content?.mode, vc?.content?.state, vc?.content?.site], ['login', 'request', 'pending', 'localhost'], '보관함 카드(로그인 정보 저장)')
    // the model was not asked before the card: the wall came first
    assert.equal(bodies.slice(n0).filter((b) => !b.response_format && /Goal: 로그인 화면에서 판정 없음/.test(b.messages?.[0]?.content || '')).length, 0)
    assert.equal(c.content.pcShown ?? null, null)
    // 「이 PC에서 보기」 → the card offers 「계속하기」
    const t0 = Date.now()
    assert.equal(await browser.showOnPc(user, c.id), true)
    assert.equal(await until(async () => (await card(goal)).content.pcShown === true), true, 'pcShown')
    // the window hidden again (a fresh tab takes its place there — the work's tab moves): nothing says it is going on
    assert.equal(await browser.showOnPc(user, c.id, false), true)
    await sleep(800)
    assert.deepEqual(goingOn(t0), [], '기다리는 동안 「…에서 이어서 하는 중」 없음')
    // 「계속하기」
    browser.resume(user, 'The person did this part by hand in the window on their PC and pressed Continue.', c.id)
    const r = await p
    assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 300))
    // the same sign-in form with no sure judgment is not a wall again: asked once, then the model goes on
    assert.match(r.notes[0], /가상 상점 로그인/)
    assert.ok(r.stats.wall_checks.some((w) => w.structure), JSON.stringify(r.stats.wall_checks))
    const done = await card(goal)
    assert.equal(done.content.pcShown ?? null, null, '기다림이 끝나면 지운다')
    assert.equal(r.stats.stuck, 0)
  } finally { walls.mode = 'sureOk' }
})

test('BSH-I-02 판정이 「진행 가능」이라고 자신 있게 틀려도: 로그인 폼에서 두 번 바뀌지 않으면 보관함의 로그인으로 들어간다', { skip }, async () => {
  await vault.putItem(user, 'login', vault.normSite('127.0.0.1'), { username: 'hong-gildong', password: PASSWORD }, { actor: 'test' })
  const goal = '로그인 화면에서 화면 내리기'
  const r = await run(goal, [
    ['scroll', { dy: 400 }],
    ['scroll', { dy: 400 }],
    (b) => ['note', { text: lastSnap(b).text }],
    ['finish', { summary: '로그인한 뒤 환영 화면을 봤어요.' }],
  ], { startUrl: `${site.url}/login` })
  assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 300))
  assert.match(r.notes.join(' '), /환영합니다/)
  assert.equal(r.stats.signin_stuck, 1)
  assert.equal(r.stats.stuck, 0, '「같은 화면에서 멈춤」 없이')
  // the scripted model scrolled twice, then read the welcome page: the vault typed the login in between
  assert.equal(scripts[goal].i, 4)
  assert.ok(!bodies.some((b) => JSON.stringify(b).includes(PASSWORD)), '모델에 비밀번호 없음')
})

test('BSH-I-03 같은 화면 다섯 번 → 「이 PC에서 보기」 → 「계속하기」: 모델이 그 사실을 듣고 지금 화면에서 이어서 끝낸다', { skip: needsWindow() }, async () => {
  const goal = '같은 화면에서 계속하기'
  let told = ''
  const p = run(goal, [
    ...Array.from({ length: 5 }, () => (b) => ['click', { i: pick(b, '홀로 선 단추') }]),
    (b) => { told = b.messages.filter((m) => m.role === 'user' && typeof m.content === 'string').map((m) => m.content).join('\n'); return ['finish', { summary: '이어서 끝냈어요.' }] },
  ], { startUrl: `${site.url}/rows` })
  const c = await until(async () => { const x = await card(goal); return x?.content?.state === 'needs_input' ? x : null }, 30_000)
  assert.ok(c)
  assert.equal(c.content.need, 'stuck')
  assert.match(c.content.reason, /「이 PC에서 보기」로 그 PC 창에서 다음 화면까지 넘긴 뒤 「계속하기」/)
  assert.doesNotMatch(c.content.reason, /직접 제어/)
  const t0 = Date.now()
  assert.equal(await browser.showOnPc(user, c.id), true)
  assert.equal(await until(async () => (await card(goal)).content.pcShown === true), true)
  await sleep(500)
  assert.deepEqual(goingOn(t0), [])
  browser.resume(user, 'The person did this part by hand in the window on their PC and pressed Continue.', c.id)
  const r = await p
  assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 300))
  assert.match(told, /pressed Continue/)
  assert.match(told, /look at it as it is now and go on from there/)
  assert.equal(r.stats.stuck, 1)
  assert.equal((await card(goal)).content.pcShown ?? null, null)
  await browser.showOnPc(user, c.id, false).catch(() => {})
})
