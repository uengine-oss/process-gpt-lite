// 브라우저 작업이 사람 PC 의 브라우저에서 돈다(데스크톱 앱 0.2.3 — lib/browserRemote.js, desktop/src/browser): 서버의 에이전트 루프(모델 ·
// 판정 · 보관함 · 카드)는 그대로, 페이지만 링크 너머 데스크톱의 브라우저다. 진짜 데스크톱 앱 코드(Electron — 로컬 러너 + 브라우저)가 이 시험의
// 서버 링크에 기기 토큰으로 붙고, 모델 · 판정은 대본대로 답하는 시험 서버, 사이트는 fixtures/drivers.mjs(지어낸 가게). 인터넷 없음.
//   - 작업이 PC 에서 돌고 끝난다: 카드에 어디서 도는지, 실시간 화면은 그 카드로
//   - 멈추면 「기다리는 중」 → 「다시 시도」 · 「그만두기」는 2초 안에
//   - 보관함 값은 그 사람의 PC 로만, 한 번 — 로그 · 이벤트 · 모델 · 대화에는 없고, 모델의 그림에서는 칠해져 있다
//   - PC 가 꺼지면 카드가 멈추고(「PC 연결 끊김」) 사람이 고른다: 「PC가 다시 켜지면」 → 그 PC 에서 이어서 · 「서버에서 이어서」 → 서버 브라우저가
//     같은 페이지에서 이어서. 저절로 옮기지 않는다
//   - 설정을 끄면 PC 가 켜져 있어도 서버에서
// Run: node --test test/browser-local.test.js  (로컬 DB, desktop/ 의 npm ci)
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { createRequire } from 'node:module'
import { startDriverSite, PASSWORD } from './fixtures/drivers.mjs'
import { startDesktopBrowser, haveElectron, needsWindow } from './fixtures/desktopBrowser.mjs'
// (this test's made-up sites run on this machine: the server's browser may open them — lib/privateNet.js)
process.env.PRO_BROWSER_PRIVATE_ALLOW ??= '127.0.0.1,localhost'

const { jpegjs } = createRequire(import.meta.url)('playwright-core/lib/utilsBundle')
const skip = haveElectron() ? false : 'desktop/ 에 Electron 이 없다(npm ci)'

// ---- the scripted model: per goal a list of moves — a tool call, a function of the request (may be async), or 'hang' ----
const scripts = {}
const bodies = []
const lastSnap = (body) => JSON.parse([...body.messages].reverse().find((m) => m.role === 'user' && typeof m.content === 'string' && m.content.startsWith('{')).content.split('\n')[0])
const pick = (body, pred) => {
  const e = lastSnap(body).els.find(typeof pred === 'function' ? pred : (x) => x.text === pred)
  if (!e) throw new Error(`no element ${pred}`)
  return e.i
}
// a plan held until the test lets it go (a task cancelled while it plans)
const planHold = { goal: null, wait: null }
// the judgments a test answers itself (lib/judge.js on the LLM — a judgment with a model of its own: the habit question, the reading of a
// step shown by hand): fn(body) → the answer's JSON, or null (not this test's)
const judgeHook = { fn: null }
const llm = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', async () => {
    const body = JSON.parse(raw)
    bodies.push(body)
    let message
    if (body.response_format && planHold.goal && JSON.stringify(body.messages).includes(planHold.goal)) await planHold.wait
    const judged = judgeHook.fn && /^You (classify one remark|weigh one situation) for an assistant\./.test(String(body.messages?.[0]?.content || '')) ? judgeHook.fn(body) : null
    if (judged) message = { role: 'assistant', content: JSON.stringify(judged) }
    else if (body.response_format) message = { role: 'assistant', content: JSON.stringify({ title: 'PC 브라우저 작업', steps: ['열기', '하기', '정리'] }) }
    else {
      const goal = /Goal: (.*)/.exec(body.messages[0].content)?.[1] || ''
      const s = scripts[goal]
      const step = s.moves[Math.min(s.i++, s.moves.length - 1)]
      let move
      try { move = typeof step === 'function' ? await step(body) : step } catch (e) { move = ['text', `script error: ${e.message}`] }
      if (move === 'hang') { res.on('close', () => { s.dropped = (s.dropped || 0) + 1 }); return }
      const [name, given] = move
      // (one model for the work and its judgments: finish says itself how each part of the goal stands — lib/browserSelfCheck.js)
      const args = name === 'finish' ? { parts: [{ part: goal || '-', state: 'done' }], ...given } : given
      message = name === 'text' ? { role: 'assistant', content: args }
        : { role: 'assistant', content: null, tool_calls: [{ id: 'call_' + crypto.randomUUID().slice(0, 8), type: 'function', function: { name, arguments: JSON.stringify(args) } }] }
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message }] }))
  })
})
const walls = { login: false }
const judgeServer = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', () => {
    const { options, state = '' } = JSON.parse(raw)
    const keys = options.map((o) => o.key)
    // a sign-in form on the made-up shop is a login wall (when walls.login is on); after the vault's login, the welcome page is signed in
    const wall = walls.login && keys.includes('login_needed') && /Has a password field: yes/.test(state)
    const probabilities = keys.includes('idle') ? { idle: 0.05, busy: 0.95 }
      : keys.includes('signed_in') ? Object.fromEntries(keys.map((k) => [k, k === (/환영합니다/.test(state) ? 'signed_in' : 'pending') ? 0.95 : 0.01]))
        : Object.fromEntries(keys.map((k) => [k, k === (wall ? 'login_needed' : 'ok') ? 0.96 : 0.01]))
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ probabilities, model: 'scripted' }))
  })
})
await new Promise((r) => llm.listen(0, '127.0.0.1', r))
await new Promise((r) => judgeServer.listen(0, '127.0.0.1', r))
Object.assign(process.env, { PRO_LLM_BASE_URL: `http://127.0.0.1:${llm.address().port}`, PRO_LLM_API_KEY: 'test', PRO_JUDGE_URL: `http://127.0.0.1:${judgeServer.address().port}/judge`, PRO_CONTEXT_ROUTER_URL: '' })
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-local-browser-'))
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
const R = await import('../lib/browserRemote.js')
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')

const T = config.tenantId
const user = crypto.randomUUID(), other = crypto.randomUUID()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn, ms = 15_000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v || Date.now() > end) return v; await sleep(100) } }
let site, hub, hubUrl, token, pc, threadId
const card = async (goal) => (await q(`select id, content from pro_messages where thread_id=$1 and kind='task' and content->>'goal'=$2 order by created_at desc limit 1`, [threadId, goal]))[0]
const run = (goal, moves, extra = {}) => { scripts[goal] = { i: 0, moves }; return browser.runBrowserTask({ userId: user, threadId, goal, startUrl: `${site.url}/shop`, gates: false, ...extra }) }
const pcLink = () => H.linksOf(T, user).find((l) => l.caps.browser) || null
const keep = { ...browser.STEP }
// every message the server sends to each desktop link (wrapped again when a link comes anew)
const sentTo = new Map() // userId → [msg]
function tap(link) {
  if (link.__tapped) return
  link.__tapped = true
  const send = link.send.bind(link)
  link.send = (m) => { if (!sentTo.has(link.userId)) sentTo.set(link.userId, []); sentTo.get(link.userId).push(JSON.stringify(m)); return send(m) }
}
const startPc = async () => {
  // (PGL_TEST_LOG: this PC's log lines in pc.output() — not echoed: a test sees that a picture was a capture)
  pc = startDesktopBrowser({ server: hubUrl, token, userData: path.join(tmp, 'pc'), device: '시험 PC', env: { PGL_TEST_LOG: '1' } })
  assert.equal(await pc.ready, user)
  await until(() => pcLink())
  tap(pcLink())
}

before(async () => {
  if (skip) return
  site = await startDriverSite()
  hub = http.createServer()
  H.attach(hub)
  await new Promise((r) => hub.listen(0, '127.0.0.1', r))
  hubUrl = `http://127.0.0.1:${hub.address().port}`
  ;({ token } = await D.issue({ id: user }, { name: '시험 PC', platform: process.platform, appVersion: '0.2.3' }))
  await startPc()
  // another person's desktop is on too (a fake link): nothing of this person's may ever go there
  const t2 = (await D.issue({ id: other }, { name: '남의 PC' })).token
  const otherLink = await H.open({ send: () => {}, close: () => {} }, { type: 'hello', token: t2, caps: { browser: true, browserGuard: true }, prefs: {} })
  tap(otherLink)
  ;[{ id: threadId }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','local browser test') returning id`, [user])
})
after(async () => {
  Object.assign(browser.STEP, keep)
  await browser.close(user).catch(() => {})
  await pc?.stop()
  hub?.close()
  await site?.close()
  llm.close(); llm.closeAllConnections?.()
  judgeServer.close()
  for (const t of ['pro_vault_items', 'pro_vault_keys', 'pro_vault_audit', 'pro_threads']) await q(`delete from ${t} where user_id=$1`, [user]).catch(() => {})
  await q('delete from pro_local_devices where user_id = any($1)', [[user, other]]).catch(() => {})
  await q('delete from pro_profile where user_id=$1', [user]).catch(() => {})
  await pool.end()
  fs.rmSync(path.join(browser.PROFILES, user), { recursive: true, force: true })
  fs.rmSync(tmp, { recursive: true, force: true })
})

test('PC 에서 돈다: 카드에 「내 PC · 시험 PC」, 실시간 화면이 이 카드로 오고, 작업이 끝난다', { skip }, async () => {
  const frames = []
  const off = bus.subscribe(user, { writableLength: 0, write(l) { if (l.startsWith('event: browser.frame')) frames.push(JSON.parse(l.split('\ndata: ')[1])); return true } })
  const t0 = Date.now()
  const r = await run('PC 에서 찾기', [
    (b) => ['type', { i: pick(b, (x) => x.name === 'q'), text: '가상 사과', enter: true }],
    (b) => ['note', { text: lastSnap(b).text.split('\n').find((l) => l.startsWith('찾은 것')) || '없음' }],
    ['finish', { summary: '가상 사과를 찾았어요.' }],
  ])
  off()
  assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 300))
  assert.deepEqual(r.where, { kind: 'local', device: '시험 PC', deviceId: pcLink().id })
  assert.deepEqual(r.notes, ['찾은 것: 가상 사과'])
  const c = await card('PC 에서 찾기')
  assert.equal(c.content.where.kind, 'local')
  assert.equal(c.content.where.device, '시험 PC')
  assert.ok(c.content.shot, '끝난 카드에 마지막 화면')
  assert.ok(frames.length >= 2 && frames.every((f) => f.taskId === c.id && f.data.length > 1000), `프레임 ${frames.length}`)
  assert.ok(Date.now() - t0 < 15_000, `${Date.now() - t0}ms`)
  assert.equal(r.stats.step_timeouts, 0)
})

test('멈추면 카드에 「기다리는 중 · AI 모델의 답」, 「다시 시도」는 그 걸음만 · 「그만두기」는 2초 안에', { skip }, async () => {
  browser.STEP.stallMs = 1500
  try {
    const p = run('PC 에서 멈춤', ['hang', (b) => ['note', { text: lastSnap(b).title }], ['finish', { summary: '이어서 끝냈어요.' }]])
    const stalled = await until(async () => (await card('PC 에서 멈춤'))?.content?.stall?.what, 10_000)
    assert.match(stalled, /AI 모델의 답/)
    assert.equal(browser.retryStep(user, (await card('PC 에서 멈춤')).id), true)
    const r = await p
    assert.equal(r.state, 'done')
    assert.equal(r.stats.retries, 1)
    assert.ok(r.stats.stalls >= 1)
    assert.equal((await card('PC 에서 멈춤')).content.stall, null)
    // stop while the model does not answer
    const p2 = run('PC 에서 그만두기', ['hang'])
    await until(async () => (await card('PC 에서 그만두기'))?.content?.state === 'running' && browser.lastFrame(user)?.running)
    await sleep(800)
    const t0 = Date.now()
    assert.equal(browser.cancel(user, (await card('PC 에서 그만두기')).id), true)
    const r2 = await p2
    assert.ok(Date.now() - t0 < 2000, `${Date.now() - t0}ms`)
    assert.equal(r2.state, 'cancelled')
    assert.equal((await card('PC 에서 그만두기')).content.state, 'cancelled')
  } finally { browser.STEP.stallMs = keep.stallMs }
})

test('보관함 로그인: 값은 그 사람의 PC 로 한 번만 가고 로그 · 이벤트 · 모델 · 대화에는 없다 — 모델의 그림에서는 칠해져 있다', { skip }, async () => {
  await vault.putItem(user, 'login', vault.normSite('127.0.0.1'), { username: 'hong-gildong', password: PASSWORD }, { actor: 'test' })
  sentTo.clear()
  const logs = []
  const keepLog = { log: console.log, warn: console.warn, error: console.error }
  for (const k of Object.keys(keepLog)) console[k] = (...a) => { logs.push(a.map(String).join(' ')); keepLog[k](...a) }
  const events = []
  const off = bus.subscribe(user, { writableLength: 0, write(l) { events.push(l); return true } })
  let picture = null
  let afterFill = null
  try {
    const r = await run('PC 에서 로그인', [
      (b) => ['fill_secret', { i: pick(b, '아이디'), field: 'username' }],
      (b) => ['fill_secret', { i: pick(b, '비밀번호'), field: 'password' }],
      (b) => {
        afterFill = lastSnap(b)
        const img = [...b.messages].reverse().find((m) => Array.isArray(m.content))?.content?.[0]?.image_url?.url
        picture = img ? Buffer.from(img.split(',')[1], 'base64') : null
        return ['click', { i: pick(b, '로그인') }]
      },
      (b) => ['note', { text: lastSnap(b).text }],
      ['finish', { summary: '로그인했어요.' }],
    ], { startUrl: `${site.url}/login` })
    assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 300))
    // (the username is a vault value too: blanked out of what the model reads, as on the server)
    assert.match(r.notes.join(' '), /환영합니다, \[vault\]/)
  } finally {
    off()
    Object.assign(console, keepLog)
  }
  // to this person's PC, once, as the fill itself — and to nobody else
  const mine = (sentTo.get(user) || []).filter((m) => m.includes(PASSWORD))
  assert.equal(mine.length, 1)
  assert.equal(JSON.parse(mine[0]).op, 'fillSecret')
  assert.ok(!(sentTo.get(other) || []).some((m) => m.includes(PASSWORD) || m.includes('hong-gildong')), '남의 PC 에는 아무것도')
  // nowhere else
  assert.ok(!logs.some((l) => l.includes(PASSWORD)), '로그에 없다')
  assert.ok(!events.some((l) => l.includes(PASSWORD)), '이벤트에 없다')
  assert.ok(!bodies.some((b) => JSON.stringify(b).includes(PASSWORD)), '모델에 없다')
  const rows = await q('select content::text as c from pro_messages where thread_id=$1', [threadId])
  assert.ok(!rows.some((x) => x.c.includes(PASSWORD)), '대화에 없다')
  // masked in what the PC sent back: the look says only that it is filled; the model's picture has it painted over
  const pw = afterFill.els.find((x) => x.type === 'password')
  assert.deepEqual([pw.secret, pw.filled], [true, true])
  const img = jpegjs.decode(picture, { useTArray: true })
  let dark = 0
  for (let y = 0; y < Math.min(img.height, 120); y++) for (let x = 0; x < img.width; x++) { const o = (y * img.width + x) * 4; if (Math.abs(img.data[o] - 29) < 8 && Math.abs(img.data[o + 1] - 29) < 8 && Math.abs(img.data[o + 2] - 31) < 8) dark++ }
  assert.ok(dark > 1000, `칠한 칸 ${dark}px`)
  // a login typed on the PC is not taken into the vault (none is reported from there)
  assert.equal((await q(`select count(*)::int as n from pro_vault_items where user_id=$1 and status='captured'`, [user]))[0].n, 0)
})

test('로그인 벽에서 보관함 먼저(PR #48): PC 의 브라우저가 저장된 로그인을 키 하나씩 쳐서 들어가고, 사람에게 묻지 않는다', { skip }, async () => {
  walls.login = true
  sentTo.clear()
  try {
    const r = await run('PC 에서 로그인 벽', [
      (b) => ['note', { text: lastSnap(b).text }],
      ['finish', { summary: '로그인한 뒤 환영 화면을 봤어요.' }],
    ], { startUrl: `${site.url}/login` })
    assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 300))
    assert.match(r.notes.join(' '), /환영합니다/)
    assert.equal(r.where.kind, 'local')
    // the model never filled anything: the vault did, before it was asked anything (its first look is the welcome page)
    assert.ok(!bodies.some((b) => /Goal: PC 에서 로그인 벽/.test(b.messages?.[0]?.content || '') && JSON.stringify(b.messages).includes('"fill_secret"')))
    const fills = (sentTo.get(user) || []).map((m) => JSON.parse(m)).filter((m) => m.op === 'fillSecret')
    assert.equal(fills.length, 2, '아이디 · 비밀번호')
    assert.ok(fills.every((m) => m.args.keys === true), '키 하나씩')
    assert.equal(fills.filter((m) => m.args.value === PASSWORD).length, 1)
    assert.ok((sentTo.get(user) || []).some((m) => JSON.parse(m).op === 'press'), 'Enter 로 보냄')
    assert.ok(!(sentTo.get(other) || []).some((m) => m.includes(PASSWORD)))
    const c = await card('PC 에서 로그인 벽')
    assert.equal(c.content.need ?? null, null, '사람에게 묻지 않았다')
  } finally { walls.login = false }
})

test('PC 가 꺼지면 카드가 멈춘다(「PC 연결 끊김」) — 저절로 옮기지 않고, 「PC가 다시 켜지면」 그 PC 에서 이어서 끝낸다', { skip }, async () => {
  const goal = 'PC 꺼짐 후 PC'
  const p = run(goal, [
    (b) => ['type', { i: pick(b, (x) => x.name === 'q'), text: '가상 배', enter: true }],
    async () => { await pc.kill(); return ['note', { text: 'PC 를 껐다' }] },
    (b) => ['note', { text: `${lastSnap(b).url} ${lastSnap(b).text.split('\n').find((l) => l.startsWith('찾은 것')) || ''}` }],
    ['finish', { summary: '이어서 끝냈어요.' }],
  ])
  const c = await until(async () => { const x = await card(goal); return x?.content?.need === 'offline' ? x : null }, 15_000)
  assert.ok(c, '「PC 연결 끊김」 카드')
  assert.equal(c.content.state, 'needs_input')
  assert.equal(c.content.offline.device, '시험 PC')
  assert.match(c.content.reason, /서버에서 이어서/)
  // nothing moves by itself
  await sleep(2500)
  const still = await card(goal)
  assert.deepEqual([still.content.state, still.content.need, still.content.where.kind], ['needs_input', 'offline', 'local'])
  // 「PC가 다시 켜지면」 → the card says it waits for the PC; the PC comes back → the task goes on there
  assert.equal(await browser.routeTo(user, c.id, 'wait'), true)
  assert.equal((await card(goal)).content.offline.waiting, true)
  await startPc()
  const r = await p
  assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 300))
  assert.equal(r.where.kind, 'local')
  assert.equal(r.stats.offline, 1)
  assert.match(r.notes.at(-1), /\/shop/)
  const done = await card(goal)
  assert.equal(done.content.offline, null)
  assert.equal(done.content.need, null)
})

test('PC 가 꺼진 채 「서버에서 이어서」: 서버 브라우저가 같은 페이지를 열어 이어서 끝낸다(모델도 그 사실을 듣는다)', { skip }, async () => {
  const goal = 'PC 꺼짐 후 서버'
  let told = ''
  const p = run(goal, [
    async () => { await pc.kill(); return ['note', { text: 'PC 를 껐다' }] },
    (b) => { told = b.messages.filter((m) => m.role === 'user' && typeof m.content === 'string' && m.content.includes("The person's PC went offline")).map((m) => m.content).join(' '); return ['note', { text: lastSnap(b).url }] },
    ['finish', { summary: '서버에서 이어서 끝냈어요.' }],
  ], { startUrl: `${site.url}/shop?from=pc` })
  const c = await until(async () => { const x = await card(goal); return x?.content?.need === 'offline' ? x : null }, 15_000)
  assert.ok(c)
  assert.equal(await browser.routeTo(user, c.id, 'server'), true)
  const r = await p
  assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 300))
  assert.deepEqual(r.where, { kind: 'server', from: 'local', device: '시험 PC' })
  assert.equal(r.notes.at(-1), `${site.url}/shop?from=pc`)
  assert.match(told, /server's browser, which opened .*\/shop\?from=pc/)
  const done = await card(goal)
  assert.deepEqual(done.content.where, { kind: 'server', from: 'local', device: '시험 PC' })
  await startPc()
})

// ---- 서버 브라우저를 고르기 (2026-12-02 사용자: 「pc 에 연결된 브라우저에서 동작하길 원치 않고 서버 파드에서 돌리고 싶은 경우도 지원」) ----
test('PC 에서 일하는 작업의 「서버에서 이어서」(PC 는 켜진 채): 그 걸음은 바로 멈추고 서버 브라우저가 같은 페이지에서 이어서 끝낸다 — PC 의 브라우저는 놓이고, 모델은 옮긴 까닭을 듣고, 같은 카드를 다시 하면 서버에서', { skip }, async () => {
  if (!pcLink()) await startPc()
  const goal = 'PC 에서 서버로 옮기기'
  let told = ''
  const from = (sentTo.get(user) || []).length
  const p = run(goal, [
    'hang',
    (b) => { told = b.messages.filter((m) => m.role === 'user' && typeof m.content === 'string' && m.content.includes('moved this task')).map((m) => m.content).join(' '); return ['note', { text: lastSnap(b).url }] },
    ['finish', { summary: '서버에서 이어서 끝냈어요.' }],
  ], { startUrl: `${site.url}/shop?from=pc-move` })
  // working on the PC, its model step under way
  const c = await until(async () => { const x = await card(goal); return x?.content?.where?.kind === 'local' && scripts[goal].i >= 1 ? x : null })
  assert.ok(c, 'PC 에서 일하는 중')
  assert.equal(await browser.routeTo(user, c.id, 'server'), true)
  assert.equal(await browser.routeTo(user, c.id, 'server'), false, '이미 옮기는 중이면 다시 옮기지 않는다')
  const r = await p
  assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 300))
  assert.deepEqual(r.where, { kind: 'server', from: 'local', device: '시험 PC', asked: true })
  assert.equal(r.notes.at(-1), `${site.url}/shop?from=pc-move`, '서버 브라우저가 같은 페이지를 열었다')
  assert.match(told, /moved this task from their PC's browser to the server's browser/)
  assert.ok(await until(() => scripts[goal].dropped === 1, 3000), 'PC 에서 기다리던 모델 걸음은 버렸다')
  const ops = (sentTo.get(user) || []).slice(from).map((m) => JSON.parse(m).op).filter(Boolean)
  assert.ok(ops.includes('idle'), `PC 의 브라우저를 놓았다: ${ops.join(',')}`)
  const done = await card(goal)
  assert.deepEqual(done.content.where, { kind: 'server', from: 'local', device: '시험 PC', asked: true })
  // the same card again: on this server (the person moved it there), not back on the PC
  scripts[goal] = { i: 0, moves: [['finish', { summary: '다시 했어요.' }]] }
  const again = await browser.runBrowserTask({ userId: user, threadId, resume: c.id, gates: false })
  assert.deepEqual(again.where, { kind: 'server', why: 'asked' })
})

test('검토 1: 하던 동작(느린 페이지 열기)은 끊지 않고 끝까지 하고, 그 뒤에 서버로 옮긴다 — 놓은 PC 에는 그 작업의 동작이 가지 않는다', { skip }, async () => {
  if (!pcLink()) await startPc()
  const goal = '느린 동작 중 옮기기'
  const slow = `${site.url}/slow?ms=3000&from=move-slow`
  const from = (sentTo.get(user) || []).length
  let result = '', told = ''
  const p = run(goal, [
    ['goto', { url: slow }],
    (b) => {
      // the goto's own answer, and what the agent was told after it
      result = String([...b.messages].reverse().find((m) => m.role === 'tool')?.content || '')
      told = b.messages.filter((m) => m.role === 'user' && typeof m.content === 'string' && m.content.includes('moved this task')).map((m) => m.content).join(' ')
      return ['note', { text: lastSnap(b).url }]
    },
    ['finish', { summary: '서버에서 끝냈어요.' }],
  ])
  // the slow page is on its way on the PC: the move is asked for in the middle of that action
  assert.ok(await until(() => (sentTo.get(user) || []).slice(from).some((m) => m.includes('/slow?ms=3000'))), 'PC 가 느린 페이지를 열기 시작했다')
  const c = await card(goal)
  assert.equal(await browser.routeTo(user, c.id, 'server'), true)
  const r = await p
  assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 300))
  assert.equal(r.where.kind, 'server')
  assert.doesNotMatch(result, /^stopped/, `그 동작은 끊기지 않았다: ${result.slice(0, 120)}`)
  assert.match(told, /moved this task from their PC's browser/)
  assert.equal(r.notes.at(-1), slow, '서버 브라우저가 같은 페이지를 열었다')
  // (the PC is let go after that action — and no action of this task goes to it after)
  const sent = (sentTo.get(user) || []).slice(from).map((m) => JSON.parse(m))
  const idle = sent.findIndex((m) => m.op === 'idle')
  const nav = sent.findIndex((m) => m.op === 'navigate' && String(m.args?.url || '').includes('/slow'))
  assert.ok(nav >= 0 && idle > nav, `느린 페이지 열기 뒤에 놓았다: ${sent.map((m) => m.op).join(',')}`)
  assert.ok(!sent.slice(idle + 1).some((m) => ['click', 'fill', 'fillSecret', 'navigate', 'type', 'key', 'attach'].includes(m.op)), `놓은 뒤 PC 에 간 동작 없음: ${sent.slice(idle + 1).map((m) => m.op).join(',')}`)
})

test('확인 검토: 페이지를 기다리는 동작(wait_for_page, 5분)은 옮기기를 누르면 곧 끝나고 서버로 옮긴다 — 읽기만 하는 기다림은 옮기기를 붙잡지 않는다', { skip }, async () => {
  if (!pcLink()) await startPc()
  const goal = '기다리는 중 옮기기'
  let result = ''
  const p = run(goal, [
    ['wait_for_page', { minutes: 5, until_text: '절대 나오지 않는 글' }],
    (b) => { result = String([...b.messages].reverse().find((m) => m.role === 'tool')?.content || ''); return ['note', { text: lastSnap(b).url }] },
    ['finish', { summary: '서버에서 끝냈어요.' }],
  ], { startUrl: `${site.url}/shop?from=move-wait` })
  // the wait is under way on the PC (the model asked for it)
  const c = await until(async () => { const x = await card(goal); return x?.content?.where?.kind === 'local' && scripts[goal].i >= 1 ? x : null })
  assert.ok(c)
  await sleep(1500)
  const t0 = Date.now()
  assert.equal(await browser.routeTo(user, c.id, 'server'), true)
  const r = await p
  assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 300))
  assert.equal(r.where.kind, 'server')
  assert.ok(Date.now() - t0 < 15_000, `5분 기다림을 다 채우지 않았다(${Date.now() - t0} ms)`)
  assert.match(result, /^stopped: the person moved this task/, result.slice(0, 120))
})

test('검토 2: 서버 브라우저가 열리지 않으면 옮기지 않고 PC 에서 이어서 끝낸다 — PC 는 놓이지 않는다', { skip }, async () => {
  if (!pcLink()) await startPc()
  const { ServerDriver } = await import('../lib/browserServer.js')
  const keepOpen = ServerDriver.open, keepRelaunch = ServerDriver.prototype.relaunch
  const probe = browser._laneFor(user)
  const sess = probe.session
  browser._dropLane(probe)
  const goal = '서버가 안 열릴 때 옮기기'
  const from = (sentTo.get(user) || []).length
  const p = run(goal, ['hang', ['note', { text: 'PC 에서 이어서' }], ['finish', { summary: 'PC 에서 끝냈어요.' }]], { startUrl: `${site.url}/shop?from=move-fail` })
  try {
    const c = await until(async () => { const x = await card(goal); return x?.content?.where?.kind === 'local' && scripts[goal].i >= 1 ? x : null })
    assert.ok(c)
    const fail = async () => { throw new Error('launch failed (test)') }
    ServerDriver.open = fail
    ServerDriver.prototype.relaunch = fail
    if (sess.server && !sess.server.closed) await sess.server.ctx.close().catch(() => {})
    assert.equal(await browser.routeTo(user, c.id, 'server'), true)
    const r = await p
    assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 300))
    assert.equal(r.where.kind, 'local', 'PC 에서 끝났다')
    const ops = (sentTo.get(user) || []).slice(from).map((m) => JSON.parse(m).op).filter(Boolean)
    const firstIdle = ops.indexOf('idle')
    assert.ok(firstIdle === -1 || firstIdle === ops.length - 1 || ops.slice(firstIdle + 1).every((o) => o === 'idle'), `작업이 끝나기 전에는 PC 를 놓지 않았다: ${ops.join(',')}`)
    assert.equal((await card(goal)).content.where.kind, 'local')
  } finally {
    ServerDriver.open = keepOpen
    ServerDriver.prototype.relaunch = keepRelaunch
  }
})

test('채팅에서 이 작업만 서버로(browser_task where: server): PC 가 켜져 있어도 서버 브라우저 — 카드에 그렇게 남는다', { skip }, async () => {
  if (!pcLink()) await startPc()
  const r = await run('말로 서버', [['note', { text: '서버' }], ['finish', { summary: '서버에서 했어요.' }]], { where: 'server' })
  assert.deepEqual(r.where, { kind: 'server', why: 'asked' })
  assert.deepEqual((await card('말로 서버')).content.where, { kind: 'server', why: 'asked' })
})

test('설정 「브라우저 작업 위치」 = 늘 서버: PC 가 켜져 있어도 서버에서, 「PC 에서 해 줘」라고 한 작업만 PC — 되돌리면 다시 PC', { skip }, async () => {
  if (!pcLink()) await startPc()
  const W = await import('../lib/browserWhere.js')
  await W.setPersonWhere({ id: user }, 'server')
  try {
    assert.deepEqual((await R.whereFor({ id: user })).own, { where: 'server', why: 'person', device: null })
    let r = await run('기본값 서버', [['note', { text: '서버' }], ['finish', { summary: '서버에서 했어요.' }]])
    assert.deepEqual(r.where, { kind: 'server', why: 'person' })
    r = await run('기본값 서버인데 PC', [['note', { text: 'PC' }], ['finish', { summary: 'PC 에서 했어요.' }]], { where: 'pc' })
    assert.equal(r.where.kind, 'local', '이 작업은 PC 에서라고 한 말이 먼저')
  } finally { await W.setPersonWhere({ id: user }, 'pc') }
  const r = await run('기본값 PC', [['note', { text: 'PC' }], ['finish', { summary: 'PC 에서 했어요.' }]])
  assert.equal(r.where.kind, 'local')
})

test('PC 브라우저를 기다리며 줄 선 작업의 「서버에서 바로 시작」: 앞 작업이 PC 에서 일하는 동안 서버에서 시작해 끝낸다', { skip }, async () => {
  if (!pcLink()) await startPc()
  let release
  const hold = new Promise((r) => { release = r })
  const a = run('줄 앞 PC', [async () => { await hold; return ['note', { text: 'A' }] }, ['finish', { summary: 'A 끝' }]])
  try {
    assert.ok(await until(async () => (await card('줄 앞 PC'))?.content?.where?.kind === 'local'), '앞 작업이 PC 에서 일한다')
    const b = run('줄 뒤 서버로', [['note', { text: 'B' }], ['finish', { summary: 'B 끝' }]])
    const qc = await until(async () => { const x = await card('줄 뒤 서버로'); return x?.content?.state === 'queued' && x.content.pcLine ? x : null })
    assert.ok(qc, 'PC 를 기다리며 줄 섰다 — 카드가 「서버에서 바로 시작」을 낸다(pcLine)')
    assert.equal(await browser.routeTo(user, qc.id, 'server'), true)
    const rb = await b
    assert.equal(rb.state, 'done', JSON.stringify(rb).slice(0, 300))
    assert.deepEqual(rb.where, { kind: 'server', why: 'asked' })
    assert.equal((await card('줄 뒤 서버로')).content.pcLine ?? null, null)
  } finally { release() }
  assert.equal((await a).where.kind, 'local')
})

// this PC's own setting, as the desktop app reports it with its runner settings (caps.prefs — desktop/src/settings.js runnerPrefs)
const setPc = (prefs) => H.receive(pcLink(), { type: 'caps', prefs: { enabled: true, ...prefs } })

test('그 PC 의 설정 「브라우저 작업」: 쓰지 않음이면 PC 가 켜져 있어도 서버에서, 내가 시킨 작업만이면 다시 PC 에서 — 설정 화면이 보는 그대로', { skip }, async () => {
  if (!pcLink()) await startPc()
  await setPc({ browser: 'off' })
  let w = await R.whereFor({ id: user })
  assert.deepEqual(w.own, { where: 'server', why: 'off', device: null })
  assert.deepEqual(w.devices.find((x) => x.id === pcLink().id), { id: pcLink().id, name: '시험 PC', browser: true, pref: 'off', enabled: true })
  let r = await run('설정 끔', [['note', { text: '서버' }], ['finish', { summary: '서버에서 했어요.' }]])
  assert.deepEqual(r.where, { kind: 'server', why: 'off' })
  await setPc({ browser: 'own' })
  w = await R.whereFor({ id: user })
  assert.deepEqual(w.own, { where: 'local', why: null, device: { id: pcLink().id, name: '시험 PC' } })
  assert.deepEqual(w.unattended, { where: 'server', why: 'not-own', device: null })
  r = await run('설정 켬', [['note', { text: 'PC' }], ['finish', { summary: 'PC 에서 했어요.' }]])
  assert.equal(r.where.kind, 'local')
})

test('「이 컴퓨터에서 단계 실행」을 끈 PC 로는 브라우저 작업도 가지 않는다(브라우저 설정이 「모두」여도)', { skip }, async () => {
  await H.receive(pcLink(), { type: 'caps', prefs: { enabled: false, browser: 'all' } })
  try {
    assert.equal((await R.whereFor({ id: user })).own.why, 'off')
    const r = await run('단계 실행 끔', [['note', { text: '서버' }], ['finish', { summary: '서버에서 했어요.' }]])
    assert.deepEqual(r.where, { kind: 'server', why: 'off' })
  } finally { await setPc({ browser: 'own' }) }
})

test('사람이 없는 작업(단계 · 예약)은 기본으로 서버에서 — PC 의 설정이 「모두」일 때만 PC 에서, 그때도 PC 의 내부망 주소는 열지 않는다', { skip }, async () => {
  // the default ('own'): a task the person did not start here stays on this server
  let r = await run('사람 없는 작업 기본', [['note', { text: '서버' }], ['finish', { summary: '서버에서 했어요.' }]], { unattended: true })
  assert.deepEqual(r.where, { kind: 'server', why: 'not-own' })
  // started by someone else for this person (own: false) — the same
  r = await run('남이 시킨 작업', [['note', { text: '서버' }], ['finish', { summary: '서버에서 했어요.' }]], { own: false })
  assert.deepEqual(r.where, { kind: 'server', why: 'not-own' })
  // the person said so on that PC: 'all'
  await setPc({ browser: 'all' })
  try {
    sentTo.clear()
    const goal = '사람 없는 작업 PC'
    r = await run(goal, [
      ['goto', { url: `${site.url}/shop?inside=1` }],
      ['goto', { url: 'http://192.168.0.1/admin' }],
      (b) => ['note', { text: b.messages.filter((m) => m.role === 'tool').map((m) => String(m.content)).join(' | ') }],
      ['finish', { summary: 'PC 에서 했어요.' }],
    ], { unattended: true })
    assert.equal(r.where.kind, 'local', JSON.stringify(r.where))
    assert.match(r.notes.join(' '), /내부망 주소는 열지 않음/, '시작 페이지(127.0.0.1)는 열지 않았다')
    assert.equal((r.notes.at(-1).match(/refused: this task runs with nobody watching/g) || []).length, 2, r.notes.at(-1))
    const ops = (sentTo.get(user) || []).map((m) => JSON.parse(m)).filter((m) => m.type === 'browser')
    assert.deepEqual(ops.filter((m) => m.op === 'begin').map((m) => m.args.noPrivate), [true], 'PC 에도 「내부망 금지」로 시작')
    assert.ok(!ops.some((m) => m.op === 'navigate' && /127\.0\.0\.1|192\.168/.test(m.args.url)), '내부망 주소로 가라는 말이 PC 로 가지 않았다')
  } finally { await setPc({ browser: 'own' }) }
})

test('브라우저가 열리지 않으면 카드는 「실패」로 끝나고 줄 선 다음 작업이 이어서 시작한다 — 「진행 중」으로 남거나 줄이 멈추지 않는다', { skip }, async () => {
  const third = crypto.randomUUID()
  const [{ id: th }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','launch failure') returning id`, [third])
  const { ServerDriver } = await import('../lib/browserServer.js')
  const keepOpen = ServerDriver.open, keepRelaunch = ServerDriver.prototype.relaunch
  const made = []
  ServerDriver.open = async (...a) => { const d = await keepOpen.apply(ServerDriver, a); made.push(d); return d }
  let release
  const gate = new Promise((r) => { release = r })
  const go = (goal, moves) => { scripts[goal] = { i: 0, moves }; return browser.runBrowserTask({ userId: third, threadId: th, goal, startUrl: `${site.url}/shop`, gates: false }) }
  const cardOf = async (goal) => (await q(`select content from pro_messages where thread_id=$1 and kind='task' and content->>'goal'=$2 order by created_at desc limit 1`, [th, goal]))[0]?.content
  try {
    const a = go('열리지 않음 A', [
      async () => { await gate; return ['note', { text: 'A' }] },
      async () => {
        // this server's browser goes, and cannot be launched again
        const fail = async () => { throw new Error("browserType.launchPersistentContext: Executable doesn't exist (test)") }
        ServerDriver.open = fail
        ServerDriver.prototype.relaunch = fail
        await made.at(-1).ctx.close()
        return ['finish', { summary: 'A 끝' }]
      },
    ])
    assert.ok(await until(async () => (await cardOf('열리지 않음 A'))?.where?.kind === 'server'), 'A 가 브라우저를 잡았다')
    const b = go('열리지 않음 B', [['finish', { summary: 'B' }]])
    const c = go('열리지 않음 C', [['finish', { summary: 'C' }]])
    assert.ok(await until(async () => (await cardOf('열리지 않음 B'))?.state === 'queued' && (await cardOf('열리지 않음 C'))?.state === 'queued'), 'B · C 가 줄 섰다')
    release()
    const ra = await a.catch((e) => ({ state: 'threw', error: e.message }))
    assert.notEqual(ra.state, 'threw', ra.error)
    const t0 = Date.now()
    const [rb, rc] = await Promise.all([b, c])
    assert.ok(Date.now() - t0 < 10_000, `${Date.now() - t0}ms`)
    for (const [goal, r] of [['열리지 않음 B', rb], ['열리지 않음 C', rc]]) {
      assert.equal(r.state, 'failed', goal)
      const k = await cardOf(goal)
      assert.equal(k.state, 'failed', `${goal} 카드`)
      assert.match(k.reason, /브라우저를 열지 못해/)
    }
  } finally {
    ServerDriver.open = keepOpen
    ServerDriver.prototype.relaunch = keepRelaunch
    release()
    await browser.close(third).catch(() => {})
    await q('delete from pro_threads where user_id=$1', [third]).catch(() => {})
    fs.rmSync(path.join(browser.PROFILES, third), { recursive: true, force: true })
  }
})

test('이어진 PC 의 브라우저가 거듭 열리지 않으면 3번까지만 다시 열고 카드가 멈춘다 — 끝없이 다시 열지 않는다', { skip }, async () => {
  const fourth = crypto.randomUUID()
  const [{ id: th }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','reopen cap') returning id`, [fourth])
  const tok = (await D.issue({ id: fourth }, { name: '고장 난 PC', platform: 'test', appVersion: '0.2.3' })).token
  // a desktop whose browser opens and then says, at every look, that it is not open
  const ops = []
  let link
  const answer = (m) => {
    if (m.type !== 'browser') return
    ops.push(m.op)
    const at = { url: `${site.url}/shop`, title: '가상 상점', vp: { width: 1280, height: 800 }, tab: 1, tabs: 1 }
    const reply = m.op === 'look' ? { type: 'browser-reply', id: m.id, ok: false, error: 'the browser is not open on this PC', code: 'closed', at: null }
      : { type: 'browser-reply', id: m.id, ok: true, value: m.op === 'navigate' ? { ok: true, partial: false, ms: 5 } : m.op === 'open' ? { shown: false } : null, at }
    setImmediate(() => H.receive(link, reply))
  }
  link = await H.open({ send: (text) => answer(JSON.parse(text)), close: () => {} }, { type: 'hello', token: tok, caps: { browser: true, browserGuard: true }, prefs: { enabled: true, browser: 'own' } })
  const goal = '고장 난 PC 에서'
  scripts[goal] = { i: 0, moves: [['note', { text: '아무거나' }]] }
  const cardOf = async () => (await q(`select id, content from pro_messages where thread_id=$1 and kind='task' and content->>'goal'=$2 order by created_at desc limit 1`, [th, goal]))[0]
  try {
    const p = browser.runBrowserTask({ userId: fourth, threadId: th, goal, startUrl: 'https://example.com/', gates: false })
    const c = await until(async () => { const x = await cardOf(); return x?.content?.need === 'offline' ? x : null }, 20_000)
    assert.ok(c, '멈춘 카드')
    assert.match(c.content.reason, /거듭 열리지 않아/)
    assert.equal(c.content.where.kind, 'local')
    assert.equal(ops.filter((o) => o === 'open').length, 1 + browser.MAX_REOPENS, ops.join(','))
    await sleep(1500)
    assert.equal(ops.filter((o) => o === 'open').length, 1 + browser.MAX_REOPENS, '멈춘 뒤에는 다시 열지 않는다')
    assert.equal(browser.cancel(fourth, c.id), true)
    assert.equal((await p).state, 'cancelled')
  } finally {
    await H.gone(link).catch(() => {})
    await browser.close(fourth).catch(() => {})
    await q('delete from pro_threads where user_id=$1', [fourth]).catch(() => {})
    await q('delete from pro_local_devices where user_id=$1', [fourth]).catch(() => {})
  }
})

// ---- 2026-11-25 re-review ----
const opsSent = () => (sentTo.get(user) || []).map((m) => JSON.parse(m)).filter((m) => m.type === 'browser')

test('계획하는 동안 취소한 작업: 그동안 쥔 PC 의 브라우저를 놓는다(begin 뒤에 idle)', { skip }, async () => {
  if (!pcLink()) await startPc()
  sentTo.clear()
  const goal = 'PC 계획 중 취소'
  let release
  planHold.goal = goal
  planHold.wait = new Promise((r) => { release = r })
  try {
    const p = run(goal, [['finish', { summary: '안 해요.' }]])
    const c = await until(() => card(goal))
    assert.ok(await until(() => opsSent().some((m) => m.op === 'begin')), '계획하는 동안 브라우저를 쥐었다')
    assert.equal(browser.cancel(user, c.id), true)
    release()
    const r = await p
    assert.equal(r.state, 'cancelled')
    const ops = opsSent().map((m) => m.op)
    assert.ok(ops.lastIndexOf('idle') > ops.indexOf('begin'), ops.join(','))
  } finally { release?.(); planHold.goal = null }
})

test('PC 에서 사람이 필요한 채로 끝난 작업: 페이지는 그 PC 에 남고(idle keep) 「이 PC에서 보기」가 된다 — 이유도 「직접 제어」가 아니라 그렇게 말한다', { skip: needsWindow() }, async () => {
  sentTo.clear()
  const goal = 'PC 에서 아무것도 안 함'
  const r = await run(goal, [['finish', { summary: '끝났어요.' }]])
  assert.equal(r.state, 'needs_review', JSON.stringify(r).slice(0, 300))
  assert.equal(r.where.kind, 'local')
  assert.match(r.reason, /「이 PC에서 보기」/)
  assert.doesNotMatch(r.reason, /직접 제어/)
  const c = await card(goal)
  assert.equal(c.content.pcKept, true)
  assert.deepEqual(opsSent().filter((m) => m.op === 'idle').map((m) => m.args.keep), [true], '페이지를 남긴다')
  // after the task: shown on the PC from the card, and hidden again
  assert.equal(await browser.showOnPc(user, c.id), true)
  assert.equal(await browser.showOnPc(user, c.id, false), true)
  // another task takes that browser: the kept page goes, and the old card says so
  const r2 = await run('다음 PC 작업', [['note', { text: '다음' }], ['finish', { summary: '했어요.' }]])
  assert.equal(r2.state, 'done')
  assert.equal(await until(async () => (await card(goal)).content.pcKept === false), true)
  assert.equal(await browser.showOnPc(user, c.id), false)
  assert.equal((await card('다음 PC 작업')).content.pcKept, false, '제대로 끝난 작업은 남기지 않는다')
})

test('사람이 시키지 않은 작업(own: false — 회사 루틴의 자동 실행)은 PC 가 「모두」여도 그 PC 의 내부망을 열지 않는다', { skip }, async () => {
  await setPc({ browser: 'all' })
  try {
    sentTo.clear()
    const goal = '자동 루틴 PC'
    const r = await run(goal, [
      ['goto', { url: `${site.url}/shop?auto=1` }],
      (b) => ['note', { text: b.messages.filter((m) => m.role === 'tool').map((m) => String(m.content)).join(' | ') }],
      ['finish', { summary: 'PC 에서 했어요.' }],
    ], { own: false })
    assert.equal(r.where.kind, 'local', JSON.stringify(r.where))
    assert.deepEqual(opsSent().filter((m) => m.op === 'begin').map((m) => m.args.noPrivate), [true])
    assert.match(r.notes.at(-1), /refused: this task runs with nobody watching/)
    assert.ok(!opsSent().some((m) => m.op === 'navigate' && /127\.0\.0\.1/.test(m.args.url)))
  } finally { await setPc({ browser: 'own' }) }
})

test('PC 의 브라우저는 그 데스크톱이 연결한 Lite 서버의 주소를 열지 않는다 — 이 PC 의 다른 이름으로도, 에이전트는 까닭을 받는다 (데스크톱 0.2.6)', { skip }, async () => {
  const goal = 'PC 에서 Lite 열기'
  const r = await run(goal, [
    ['goto', { url: `${hubUrl}/login` }],
    ['goto', { url: `${hubUrl.replace('127.0.0.1', 'localhost')}/chat` }],
    (b) => ['note', { text: `${lastSnap(b).url} | ${b.messages.filter((m) => m.role === 'tool').map((m) => String(m.content)).join(' | ')}` }],
    ['finish', { summary: '열지 않았어요.' }],
  ])
  assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 300))
  assert.equal(r.where.kind, 'local')
  const [where, ...told] = r.notes.at(-1).split(' | ')
  assert.equal(where, `${site.url}/shop`, '페이지는 시작한 사이트 그대로')
  assert.equal(told.length, 2)
  for (const t of told) assert.match(t, /^error: could not open .*this browser does not open the Process GPT Lite app/)
})

// 2026-12-02 06:08 휴대폰 화면(사용자: 「그리고 브라우저 다른탭에서 작업하는건지 화면에 기존 노트북 엘엠 화면이고 작업은 유튜브에서 작업중이라고
// 나온다. 화면 캡쳐가 다은탭을 보여주는건가?」): 앞 작업이 남긴 페이지에서 사람이 「이 PC에서 보기」로 본 창을 내려 둔 채, 다음 작업이 다른 사이트로
// 갔다. 그 창은 그리지 않았고 카드는 앞 페이지를 보였다. 이제 카드의 화면 · 끝난 카드의 마지막 화면은 그 작업의 페이지다.
test('앞 작업이 남긴 페이지 · 이 PC 에서 내려 둔 창: 다음 작업이 다른 사이트로 가면 카드의 화면과 마지막 화면은 그 사이트 — 앞 페이지의 그림은 그 작업 카드로 오지 않는다', { skip: needsWindow() }, async () => {
  const colorOf = (b64) => {
    const img = jpegjs.decode(Buffer.from(String(b64), 'base64'), { useTArray: true })
    const o = (Math.floor(img.height * 0.6) * img.width + Math.floor(img.width / 2)) * 4
    const [r, g, b] = [img.data[o], img.data[o + 1], img.data[o + 2]]
    return r > 150 && g < 80 && b < 80 ? 'red' : b > 150 && r < 80 && g < 80 ? 'blue' : 'other'
  }
  // the earlier task: on the red page, it ends needing the person (it did nothing) — the page stays on the PC
  const first = '앞 작업 — 빨간 페이지'
  const r1 = await run(first, [['finish', { summary: '봤어요.' }]], { startUrl: `${site.url}/red` })
  assert.equal(r1.state, 'needs_review', JSON.stringify(r1).slice(0, 300))
  const c1 = await card(first)
  assert.equal(c1.content.pcKept, true)
  // the person shows it on the PC from the card and minimizes the window
  assert.equal(await browser.showOnPc(user, c1.id), true)
  assert.equal(await pc.window('minimize'), 'minimize')
  await sleep(600)
  const frames = []
  const off = bus.subscribe(user, { writableLength: 0, write(l) { if (l.startsWith('event: browser.frame')) frames.push(JSON.parse(l.split('\ndata: ')[1])); return true } })
  const from = pc.output().length
  try {
    // the next task goes to another site in that tab and works there a few turns
    const next = '다음 작업 — 파란 페이지'
    const r2 = await run(next, [['scroll', { dy: 200 }], ['scroll', { dy: -200 }], (b) => ['note', { text: lastSnap(b).title }], ['finish', { summary: '파란 페이지에서 했어요.' }]], { startUrl: `${site.origin2}/blue` })
    assert.equal(r2.state, 'done', JSON.stringify(r2).slice(0, 300))
    assert.equal(r2.where.kind, 'local')
    assert.deepEqual(r2.notes, ['이 작업의 페이지'])
    const c2 = await card(next)
    const mine = frames.filter((f) => f.taskId === c2.id)
    const pics = mine.filter((f) => f.data)
    assert.ok(pics.length >= 1, `이 작업 카드의 그림 ${pics.length}장`)
    // every picture under the blue page's address is blue; the last picture of the card is blue
    const wrong = pics.filter((f) => f.url.endsWith('/blue') && colorOf(f.data) !== 'blue')
    assert.equal(wrong.length, 0, `파란 페이지 주소로 온 다른 그림 ${wrong.length}장: ${wrong.map((f) => colorOf(f.data)).join(' ')}`)
    assert.equal(colorOf(pics.at(-1).data), 'blue', '카드의 마지막 그림')
    assert.ok(c2.content.shot, '끝난 카드에 마지막 화면')
    assert.equal(colorOf(c2.content.shot), 'blue', '끝난 카드의 마지막 화면은 파란 페이지')
    // (desktop 0.2.13: the next task does not work in the window the person minimized — it goes on in a fresh hidden tab, which draws:
    // no capture needed — 2026-12-02 측정, desktop/src/browser/host.js begin)
    assert.match(pc.output().slice(from), /was shown on this PC and nobody sees it now .*: the task goes on in a fresh hidden tab/, '내려 둔 창 대신 새 숨은 탭(이 PC 의 로그)')
  } finally {
    off()
    await pc.window('restore').catch(() => {})
    await browser.showOnPc(user, null, false).catch(() => {})
  }
})

// ---- 사람이 보여 준 손 단계(change browser-learn-from-pc-view, 2026-12-14): 「이 PC에서 보기」 창에서 사람이 손으로 누른 것 ----
// (the desktop's own part — a press by hand in the shown window becomes browser-event hand, never a key, a field or a sign-in page — is
// server/test/browserDriver.test.js with the real window. Here the server's part, from that event on: the PC's link says what the desktop
// says. An agent's task never opens this PC's own network — lib/browser.js noPrivateFor — so the made-up site is a public name that does
// not resolve here: what matters is the task waiting for the person, the window shown, and the event.)
test('이 PC에서 보기: 작업이 사람 손을 기다리는 동안 그 창에서 손으로 누른 단추가 그 작업의 단계로(via pc · 일지 「hand」) — 끝나면 그 사람의 브라우저 습관과 칩, 다음 작업의 계획 · 모델에 그 습관이 데이터로', { skip: needsWindow() }, async () => {
  const J = await import('../lib/runJournal.js')
  const OH = await import('../lib/browserHabitsOwn.js')
  const LINE = '검색어 칸 옆의 「검색」 단추로 찾는다'
  const SHOP = 'https://shop.example'
  const was = process.env.PRO_LLM_FRONT_MODEL
  process.env.PRO_LLM_FRONT_MODEL = config.llm.fastModel === 'front-test' ? 'front-test-2' : 'front-test'
  await q(`insert into pro_profile (user_id, name, email) values ($1, '손 시험', 'pro-hand-test@uengine.org') on conflict (user_id) do nothing`, [user])
  await q(`update pro_profile set browser_allows = null where user_id=$1`, [user])
  const asked = []
  const keysOf = (b) => (String(b.messages?.[1]?.content || '').split('\nOptions:\n')[1] || '').split('\n').map((l) => /^- ([a-z_0-9]+):/.exec(l)?.[1]).filter(Boolean)
  judgeHook.fn = (b) => {
    const u = String(b.messages?.[1]?.content || '')
    if (u.includes('Question: Should what the person did here become one of their own browser habits')) { asked.push(u); return { key: 'habit', confidence: 0.9, say: LINE } }
    // (the reading of a step shown by hand, as the gate reads an action: their own workspace)
    const keys = keysOf(b)
    if (keys.includes('irreversible')) return { probabilities: Object.fromEntries(keys.map((k) => [k, k === 'own' ? 0.94 : 0.06 / (keys.length - 1)])) }
    return null
  }
  J._test.reset()
  if (!pcLink()) await startPc()
  try {
    const goal = 'PC 에서 보여 주기'
    scripts[goal] = { i: 0, moves: [['need_user', { reason: '어느 단추로 찾는지 모르겠어요 — 이 PC 창에서 한 번 보여 주세요', need: 'stuck' }], ['note', { text: '찾은 것: 사과' }], ['finish', { summary: '보여 주신 단추로 찾았어요.' }]] }
    const r = browser.runBrowserTask({ userId: user, threadId, goal, startUrl: `${SHOP}/`, gates: false, byAgent: true, said: ['가상 상점에서 사과 찾아 줘'], sites: ['shop.example'] })
    const w = await until(() => browser.waitingIn(user, threadId), 30_000)
    assert.ok(w, '작업이 사람 손을 기다린다')
    const c = await card(goal)
    assert.equal(c.content.where.kind, 'local', 'PC 에서 도는 작업')
    assert.equal(await browser.showOnPc(user, c.id), true, '「이 PC에서 보기」')
    // the desktop tells what the person pressed there (as host.js hand sends it) — and a press on a sign-in page, a field: nothing kept
    const at = { url: `${SHOP}/search?q=x&token=abc`, title: '가상 상점', vp: { width: 1280, height: 800 }, tab: 1, tabs: 1 }
    H.receive(pcLink(), { type: 'browser-event', kind: 'hand', el: { name: '로그인', what: '로그인', field: false, secret: false, signIn: true, pageTitle: '가상 상점' }, at })
    H.receive(pcLink(), { type: 'browser-event', kind: 'hand', el: { name: '검색어', what: '', field: true, secret: false, signIn: false, pageTitle: '가상 상점' }, at })
    H.receive(pcLink(), { type: 'browser-event', kind: 'hand', el: { name: '검색', what: '검색', field: false, secret: false, signIn: false, pageTitle: '가상 상점', around: '검색어 검색' }, at })
    await sleep(200)
    assert.equal(await browser.answerWaiting(user, c.id, { text: '이렇게 하면 돼요', seq: w.seq }), true)
    const out = await r
    assert.equal(out.state, 'done', JSON.stringify(out).slice(0, 300))
    await browser.showOnPc(user, c.id, false).catch(() => {})
    // the run journal: the press of their hand in the PC window — the control, the site, the path; never the page's title, its query
    const hands = J._test.pending().filter((x) => x.kind === 'hand' && x.task_id === c.id)
    assert.deepEqual(hands.map((x) => [x.data.via, x.data.control, x.data.host, x.data.from]), [['pc', '검색', 'shop.example', '/search']])
    assert.doesNotMatch(JSON.stringify(hands), /가상 상점|token|abc/)
    // learned (the task ended done, in the person's chat — not a project of theirs): their own habit, its chip in the room, the judgment's row
    assert.ok(await until(async () => (await OH.habitList(user)).length > 0 || null, 15_000), '그 사람의 브라우저 습관으로')
    assert.deepEqual(await OH.habitList(user), [{ site: 'shop.example', text: LINE }])
    assert.equal(asked.length, 1)
    assert.match(asked[0], /they pressed controls by their own hand \(in the browser window on their own computer\)/)
    assert.match(asked[0], /"control":"검색"/)
    assert.doesNotMatch(asked[0], /"control":"(로그인|검색어)"/, '로그인 화면 · 칸은 후보가 아니다')
    const [chip] = await q(`select content from pro_messages where thread_id=$1 and kind='chip' and content ? 'habitLearned' order by created_at desc limit 1`, [threadId])
    assert.deepEqual([chip?.content.habitLearned.host, chip?.content.habitLearned.line, chip?.content.habitLearned.how], ['shop.example', LINE, 'shown'])
    assert.match(chip.content.text, /배웠어요: shop\.example — /)
    const judged = J._test.pending().filter((x) => x.kind === 'habit' && x.task_id === c.id)
    assert.deepEqual(judged.map((x) => [x.data.how, x.data.via, x.data.pick, x.data.saved, x.data.scope]), [['shown', 'pc', 'habit', true, 'own']])
    // the next task there: its plan and its model read the habit — data, after the goal (the person's habits come with the task as
    // lib/agentBrowser.js gives them)
    const n0 = bodies.length
    const goal2 = 'PC 에서 다시 찾기'
    scripts[goal2] = { i: 0, moves: [['note', { text: '찾은 것: 배' }], ['finish', { summary: '찾았어요.' }]] }
    const r2 = await browser.runBrowserTask({ userId: user, threadId, goal: goal2, startUrl: `${SHOP}/`, gates: false, byAgent: true, said: ['가상 상점에서 배 찾아 줘'], sites: ['shop.example'], ownHabits: await OH.habitList(user) })
    assert.equal(r2.state, 'done')
    const later = bodies.slice(n0).map((b) => JSON.stringify(b.messages))
    assert.ok(later.some((m) => m.includes('How the person did steps on this site before') && m.includes(LINE) && m.includes(goal2)), '다음 작업의 계획 · 모델에 습관이')
    // a task nobody watches: none
    const n1 = bodies.length
    scripts['PC 에서 혼자 찾기'] = { i: 0, moves: [['note', { text: '찾은 것: 감' }], ['finish', { summary: '찾았어요.' }]] }
    await browser.runBrowserTask({ userId: user, threadId, goal: 'PC 에서 혼자 찾기', startUrl: `${SHOP}/`, gates: false, unattended: true, ownHabits: await OH.habitList(user) })
    assert.ok(!bodies.slice(n1).some((b) => JSON.stringify(b.messages).includes(LINE)), '사람이 없는 작업에는 없다')
  } finally {
    judgeHook.fn = null
    if (was === undefined) delete process.env.PRO_LLM_FRONT_MODEL
    else process.env.PRO_LLM_FRONT_MODEL = was
    J._test.reset()
  }
})
