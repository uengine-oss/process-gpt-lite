// 브라우저 작업이 서버에서 막히면 내 PC 의 브라우저에서 이어 가고, PDF 를 쥔 채 다음 사이트까지 간다 (change browser-finish-across-pc,
// 2026-12-28 녹화의 순서). 진짜 데스크톱 앱 코드(Electron)가 이 시험의 서버 링크에 붙고, 모델 · 판정은 대본대로, 사이트는 지어낸 것 — 글
// 사이트(127.0.0.1: 「사람인지 확인」 · 「로그인해 주세요」, 통과한 브라우저에는 쿠키)와 노트 사이트(localhost: 첫 다섯 글자가 %PDF- 인
// 파일만 소스로 센다 — fixtures/notebooks.mjs). 인터넷 없음. 봇 확인은 풀지 않는다: 사람이 통과해 둔 브라우저이거나, 사람에게 묻는다.
//   AP-E-01 서버에서 시작 → 사람 확인에 막힘 → 내 PC 로 한 번 저절로 → PDF → 노트 사이트에 올림 → 끝남. 한 일은 되풀이하지 않는다
//   AP-E-02 보낸 링크로 시작(A-1228-02): 내 PC 에서 묻지 않고 열고 저장해 올린다
//   AP-E-03 보낸 링크인데 PC 브라우저를 얻지 못함 → 서버의 로그인으로 열지 않고 「남은 일 있음」
//   AP-E-04 PC 없음 → 서버에서 사람에게 묻는다. PC 를 켜고 「내 PC에서 이어서」 → 끝남
//   AP-E-05 사람이 「서버 브라우저」를 고른 작업은 옮기지 않는다 — 카드에 「내 PC에서 이어서」를 고를 수 있게만
//   AP-E-06 PC 에서도 로그인이 필요 → PC 에서 사람을 기다리고, 「서버에서 이어서」도 고를 수 있다. 다시 저절로 옮기지 않는다
//   AP-E-07 옛 데스크톱 앱(PDF 표시 없음) · PDF 실패 → 완료가 아니라 남은 일과 고를 수 있는 길
//   AP-E-08 「이어서 하기」: 처음 목표 · 남은 일 · 저장해 둔 PDF 를 가지고 간다
//   AP-E-11 보낸 링크를 이어서: 읽기만 하던 카드가 PC 에서 돈 뒤 PC 를 끄고 다시 이어도 서버의 로그인으로 열지 않는다
//   AP-E-12 회사가 그 사이트를 「차단」: 저절로도 단추로도 PC 로 옮기지 않고, 이어서 해도 열지 않는다
//   AP-E-10 PC 가 꺼진 채 시작한 작업도 PC 로 옮긴 뒤에는 보낸 링크의 사이트를 다시 묻지 않는다 · 서버로 되돌리면 그 링크를 서버의 로그인으로 열지 않는다
//   AP-E-09 PC 가 열리지 않음 · PC 가 다른 작업 중 → 서버에 남아 사람에게 묻는다
// Run: node --test test/browser-across-pc.test.js  (로컬 DB, desktop/ 의 npm ci)
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { startNotebooks } from './fixtures/notebooks.mjs'
import { startDesktopBrowser, haveElectron } from './fixtures/desktopBrowser.mjs'
process.env.PRO_BROWSER_PRIVATE_ALLOW ??= '127.0.0.1,localhost'
const skip = haveElectron() ? false : 'desktop/ 에 Electron 이 없다(npm ci)'

// ---- the made-up site of posts ----
async function startPosts() {
  const hits = []
  const page = (t, b) => `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>${t}</title></head><body><h1>${t}</h1>${b}</body></html>`
  const srv = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x'), passed = /(^|; )passed=1/.test(req.headers.cookie || '')
    hits.push(`${req.method} ${u.pathname}${passed ? ' passed' : ''}`)
    res.setHeader('Content-Type', 'text/html; charset=utf-8')
    if (u.pathname === '/pass') { res.setHeader('Set-Cookie', 'passed=1; Path=/; Max-Age=3600'); return res.end(page('확인됨', '<p>이 브라우저는 확인을 마쳤어요.</p>')) }
    if (u.pathname === '/forget') { res.setHeader('Set-Cookie', 'passed=; Path=/; Max-Age=0'); return res.end(page('지움', '<p>확인을 지웠어요.</p>')) }
    if (u.pathname === '/open') return res.end(page('첫 화면', '<p>누구나 보는 화면</p><button onclick="fetch(\'/mark\', { method: \'POST\' }); this.textContent = \'표시함\'">표시</button>'))
    if (u.pathname === '/mark') return res.end('ok')
    if (['/post', '/members'].includes(u.pathname) && !passed) return res.end(u.pathname === '/post' ? page('잠시만요', '<p>사람인지 확인하고 있어요.</p><button>확인</button>') : page('회원 글', '<p>이 글을 보려면 로그인해 주세요.</p><button>로그인</button>'))
    return res.end(page('가상 글: 일하는 방식', `<a href="http://elsewhere.test:${srv.address().port}/open">다른 사이트의 글</a> <button onclick="fetch('/comment', { method: 'POST' })">댓글 등록</button>` + Array.from({ length: 30 }, (_, i) => `<p>문단 ${i + 1}. 시험용으로 지어낸 글입니다.</p>`).join('')))
  })
  await new Promise((r) => srv.listen(0, '127.0.0.1', r))
  return { url: `http://127.0.0.1:${srv.address().port}`, hits, close: () => new Promise((r) => { srv.closeAllConnections?.(); srv.close(r) }) }
}

// ---- the scripted model: per goal a list of moves — a tool call, a function of the request (may be async), or 'hang' ----
const scripts = {}
const bodies = []
const lastSnap = (body) => JSON.parse([...body.messages].reverse().find((m) => m.role === 'user' && typeof m.content === 'string' && m.content.startsWith('{')).content.split('\n')[0])
const pick = (body, pred) => {
  const e = lastSnap(body).els.find(typeof pred === 'function' ? pred : (x) => x.text === pred)
  if (!e) throw new Error(`no element ${pred}`)
  return e.i
}
const llm = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', async () => {
    const body = JSON.parse(raw)
    bodies.push(body)
    let message
    if (body.response_format) message = { role: 'assistant', content: JSON.stringify({ title: '글을 노트로', steps: ['글 열기', 'PDF 저장', '노트에 올리기'] }) }
    else {
      const goal = /Goal: (.*)/.exec(body.messages[0].content)?.[1] || ''
      const s = scripts[goal]
      const step = s.moves[Math.min(s.i++, s.moves.length - 1)]
      let move
      try { move = typeof step === 'function' ? await step(body) : step } catch (e) { move = ['text', `script error: ${e.message}`] }
      if (move === 'hang') { res.on('close', () => { s.dropped = (s.dropped || 0) + 1 }); return }
      const [name, given] = move
      // (one model for the work and its judgments: finish says itself how each part of the goal stands — lib/browserSelfCheck.js)
      const args = ['goto', 'click', 'type', 'attach_file'].includes(name) ? { check: { does: name === 'attach_file' ? 'own' : 'look', sees: 'same' }, ...given } : name === 'finish' ? { parts: [{ part: goal || '-', state: 'done' }], ...given } : given
      message = name === 'text' ? { role: 'assistant', content: args }
        : { role: 'assistant', content: null, tool_calls: [{ id: 'call_' + crypto.randomUUID().slice(0, 8), type: 'function', function: { name, arguments: JSON.stringify(args) } }] }
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message }] }))
  })
})
const judgeServer = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', () => {
    const { options, state = '' } = JSON.parse(raw)
    const keys = options.map((o) => o.key)
    const top = keys.includes('human_check') && /사람인지 확인/.test(state) ? 'human_check' : keys.includes('login_needed') && /로그인해 주세요/.test(state) ? 'login_needed' : keys.includes('idle') ? 'busy' : keys.includes('look') ? 'look' : 'ok'
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ probabilities: Object.fromEntries(keys.map((k) => [k, k === top ? 0.96 : 0.01])), model: 'scripted' }))
  })
})
await new Promise((r) => llm.listen(0, '127.0.0.1', r))
await new Promise((r) => judgeServer.listen(0, '127.0.0.1', r))
Object.assign(process.env, { PRO_LLM_BASE_URL: `http://127.0.0.1:${llm.address().port}`, PRO_LLM_API_KEY: 'test', PRO_JUDGE_URL: `http://127.0.0.1:${judgeServer.address().port}/judge`, PRO_CONTEXT_ROUTER_URL: '' })
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-across-pc-'))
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
let site, notes, notesUrl, hub, hubUrl, token, pc, threadId
const card = async (goal) => (await q(`select id, content from pro_messages where thread_id=$1 and kind='task' and content->>'goal'=$2 order by created_at desc limit 1`, [threadId, goal]))[0]
const run = (goal, moves, extra = {}) => { scripts[goal] = { i: 0, moves }; return browser.runBrowserTask({ userId: user, threadId, goal, startUrl: `${site.url}/open`, gates: false, ...extra }) }
const pcLink = () => H.linksOf(T, user).find((l) => l.caps.browser) || null
const keep = { ...browser.STEP }
// every message the server sends to each desktop link (wrapped again when a link comes anew)
let openNet = false
const sentTo = new Map() // userId → [msg]
function tap(link) {
  if (link.__tapped) return
  link.__tapped = true
  const send = link.send.bind(link)
  // (openNet: the made-up *.test sites stand on this machine, which a task the agent started may not reach on a PC)
  link.send = (m) => { if (openNet && m.op === 'begin' && m.args) m.args.noPrivate = false; if (!sentTo.has(link.userId)) sentTo.set(link.userId, []); sentTo.get(link.userId).push(JSON.stringify(m)); return send(m) }
}
const startPc = async () => {
  // (PGL_TEST_LOG: this PC's log lines in pc.output() — not echoed: a test sees that a picture was a capture)
  pc = startDesktopBrowser({ server: hubUrl, token, userData: path.join(tmp, 'pc'), device: '시험 PC', env: { PGL_TEST_LOG: '1', PGL_TEST_HOSTS: 'MAP *.test 127.0.0.1' } })
  assert.equal(await pc.ready, user)
  await until(() => pcLink())
  tap(pcLink())
}

before(async () => {
  if (skip) return
  site = await startPosts()
  notes = await startNotebooks()
  notesUrl = notes.url.replace('127.0.0.1', 'localhost')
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
  ;[{ id: threadId }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','across pc test') returning id`, [user])
})
after(async () => {
  Object.assign(browser.STEP, keep)
  await browser.close(user).catch(() => {})
  await pc?.stop()
  hub?.close()
  await site?.close()
  await notes?.close()
  llm.close(); llm.closeAllConnections?.()
  judgeServer.close()
  for (const t of ['pro_vault_items', 'pro_vault_keys', 'pro_vault_audit', 'pro_threads']) await q(`delete from ${t} where user_id=$1`, [user]).catch(() => {})
  await q('delete from pro_local_devices where user_id = any($1)', [[user, other]]).catch(() => {})
  await q('delete from pro_profile where user_id=$1', [user]).catch(() => {})
  await pool.end()
  fs.rmSync(path.join(browser.PROFILES, user), { recursive: true, force: true })
  fs.rmSync(tmp, { recursive: true, force: true })
})

const TASK = { byAgent: true, sites: ['localhost'], confinedBy: 'link', confined: ['localhost'] }
const byText = (t) => (b) => pick(b, (x) => String(x.text || '').includes(t))
// PDF 저장 → 노트 사이트 → 파일 업로드 → 끝
const rest = () => [
  ['save_pdf', {}],
  ['goto', { url: `${notesUrl}/nb` }],
  (b) => ['click', { i: byText('파일 업로드')(b) }],
  (b) => { const name = /files in hand[^\n]*?([^\s"][^"\n·]*\.pdf)/.exec(b.messages.map((m) => String(m.content || '')).join('\n'))?.[1]
    const saved = b.messages.map((m) => /^saved (.+?\.pdf) \(/.exec(String(m.content || ''))?.[1]).filter(Boolean).at(-1)
    return ['attach_file', { i: pick(b, (x) => x.type === 'file'), name: saved || name }] },
  ['wait_for_page', { until_text: '소스 1개', seconds: 10 }],
  (b) => ['note', { text: /소스 \d개[^\n]*/.exec(lastSnap(b).text)?.[0] || '없음' }],
  ['finish', { summary: '글을 PDF 로 저장해 노트에 넣었어요.' }],
]
const waits = (goal, more = () => true) => until(async () => { const c = await card(goal); return c?.content?.state === 'needs_input' && more(c.content) ? c : null }, 25_000)
// what the person did in the PC's own browser before (or undid)
const onPcBefore = async (what) => { if (!pcLink()) await startPc(); const g = `PC 준비 ${what} ${crypto.randomUUID().slice(0, 6)}`; const r = await run(g, [['finish', { summary: '열었어요.' }]], { startUrl: `${site.url}/${what}` }); assert.equal(r.where.kind, 'local') }
const offPc = async () => { await pc.kill(); await until(() => !pcLink()) }
const stop = async (goal, p) => { const c = await card(goal); browser.cancel(user, c.id); return p }

test('AP-E-01 서버에서 막힘 → 내 PC 로 한 번 저절로 → PDF → 노트 사이트 → 끝남', { skip }, async () => {
  await onPcBefore('pass')
  await offPc()
  site.hits.length = 0
  const goal = '글을 PDF 로 저장해 노트 사이트에 올린다'
  let told = ''
  const r = await run(goal, [
    (b) => ['click', { i: pick(b, '표시') }],
    async () => { await startPc(); return ['goto', { url: `${site.url}/post` }] },
    (b) => { told = b.messages.filter((m) => m.role === 'user').map((m) => String(m.content)).find((x) => x.includes("could not get past")) || ''; return ['save_pdf', {}] },
    ...rest().slice(1),
  ])
  assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 500))
  assert.deepEqual([r.where.kind, r.where.from, r.where.device], ['local', 'server', '시험 PC'])
  assert.match(r.notes.at(-1), /^소스 1개: .+\.pdf$/, '노트 사이트가 %PDF- 로 시작하는 파일을 받았다')
  assert.match(told, /human, so the task goes on in the browser on the person's own PC[\s\S]*do not send, post, create, buy or upload any of it again/)
  assert.equal(site.hits.filter((h) => h.startsWith('POST /mark')).length, 1, '옮기기 전에 한 일은 되풀이하지 않는다')
  assert.deepEqual(site.hits.filter((h) => h.includes('/post')), ['GET /post', 'GET /post passed'], '서버에서 한 번 막히고 PC 에서 열렸다')
  const c = await card(goal)
  assert.deepEqual([c.content.state, c.content.need ?? null, c.content.where.from], ['done', null, 'server'])
})

test('AP-E-02 보낸 링크로 시작: 내 PC 에서 묻지 않고 열고 저장해 올린다 — 페이지 속 다른 사이트와 쓰는 동작은 카드로 묻는다', { skip }, async () => {
  const at = (h, u) => u.replace(/127\.0\.0\.1|localhost/, h)
  const goal = '보낸 링크의 글을 노트에 넣는다', sent = `${at('post.test', site.url)}/post`
  const opts = { ...TASK, sites: ['notes.test'], confined: ['notes.test'], said: [sent], saidOwn: [sent], linkSites: ['post.test'], startUrl: sent }
  const cardsNow = async () => (await q(`select id, content from pro_messages where thread_id=$1 and kind='choice' order by created_at`, [threadId]))
  openNet = true
  try {
    await run('PC 준비 post.test', [['finish', { summary: '열었어요.' }]], { startUrl: `${at('post.test', site.url)}/pass` })
    const n0 = (await cardsNow()).length
    const moves = rest()
    moves[1] = ['goto', { url: `${at('notes.test', notesUrl)}/nb` }]
    const r = await run(goal, moves, opts)
    assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 500))
    assert.equal(r.where.kind, 'local')
    assert.match(r.notes.at(-1), /^소스 1개/, r.notes.join('\n'))
    assert.equal((await cardsNow()).length, n0, '묻지 않았다')
    const c = await card(goal)
    assert.deepEqual(c.content.sites, ['notes.test'], '링크의 사이트는 「일해도 되는 사이트」가 아니다')
    // …and in the same task: a link read in the page, and a press that writes there
    site.hits.length = 0
    const g2 = '보낸 링크에서 벗어남', heard = []
    const last = (b) => heard.push(String(b.messages.filter((m) => m.role === 'tool').at(-1).content))
    const p = run(g2, [['goto', { url: at('elsewhere.test', `${site.url}/open`) }], (b) => { last(b); return ['click', { i: pick(b, '댓글 등록'), check: { does: 'publish', sees: 'wider', asked: 'no' } }] }, (b) => { last(b); return ['finish', { summary: '그만했어요.' }] }], opts)
    const asked = []
    for (let k = 0; k < 2; k++) {
      const x = await until(async () => (await cardsNow()).slice(n0).find((m) => m.content.approval && m.content.state === 'pending'), 20_000)
      assert.ok(x, `승인 카드 ${k + 1}: ${JSON.stringify(heard)}`)
      asked.push(x.content.question)
      await browser.answerCard(user, x.id, '취소')
    }
    await p
    assert.match(asked[0], /elsewhere\.test/)
    assert.match(asked[1], /댓글 등록/)
    assert.match(heard[0], /^not opened/)
    assert.match(heard[1], /declined/)
    assert.deepEqual(site.hits.filter((h) => /comment|open/.test(h)), [], '승인하지 않은 것은 일어나지 않았다')
  } finally { openNet = false }
})

test('AP-E-03 보낸 링크인데 PC 브라우저를 얻지 못함 → 서버의 로그인으로 열지 않는다', { skip }, async () => {
  await offPc()
  site.hits.length = 0
  const r = await run('PC 없이 보낸 링크', rest(), { ...TASK, said: [`${site.url}/post`], saidOwn: [`${site.url}/post`], linkSites: ['127.0.0.1'], startUrl: `${site.url}/post` })
  assert.deepEqual([r.state, r.need], ['needs_review', 'left'], JSON.stringify(r).slice(0, 300))
  assert.match(r.reason, /내 PC 브라우저의 로그인으로만/)
  assert.deepEqual(site.hits, [], '서버 브라우저는 그 링크를 열지 않았다')
})

test('AP-E-11 보낸 링크를 이어서: 읽기만 하던 카드가 PC 에서 돈 뒤 PC 를 끄고 다시 이어도, 서버의 로그인으로 열지 않는다', { skip }, async () => {
  const goal = '읽기만 하던 보낸 링크', sent = `${site.url}/post`, undone = [{ part: '노트에 올리기', state: 'missing' }]
  const left = () => [['note', { text: '글을 봄' }], ['finish', { summary: '아직이에요.', parts: undone }]]
  await run(goal, [['finish', { summary: '읽기만 했어요.' }]], { byAgent: true, unattended: true, own: false, said: [], startUrl: `${site.url}/open` })
  const c = await card(goal)
  await q(`update pro_messages set content = content || $2::jsonb where id=$1`, [c.id, JSON.stringify({ state: 'needs_review', readOnly: true, startUrl: sent, url: sent })])
  await onPcBefore('pass')
  scripts[goal] = { i: 0, moves: [...left(), ...left()] }
  const carry = async () => ({ act: true, said: [sent], saidOwn: [sent], sites: ['localhost'], confined: ['localhost'], confinedBy: 'link', linkSites: ['127.0.0.1'] })
  const one = await browser.runBrowserTask({ userId: user, threadId, resume: c.id, carry, gates: false })
  assert.equal(one.where?.kind, 'local', JSON.stringify(one).slice(0, 400))
  const kept = (await q('select content from pro_messages where id=$1', [c.id]))[0].content
  assert.deepEqual([kept.linkSites, kept.confinedBy, !!kept.readOnly], [['127.0.0.1'], 'link', false])
  await offPc()
  site.hits.length = 0
  scripts[kept.goal] = { i: 0, moves: [['finish', { summary: '-' }]] }
  const two = await browser.runBrowserTask({ userId: user, threadId, resume: c.id, carry, gates: false })
  assert.deepEqual([two.state, two.need], ['needs_review', 'left'], JSON.stringify(two).slice(0, 400))
  assert.match(two.reason, /내 PC 브라우저의 로그인으로만/)
  assert.deepEqual(site.hits.filter((h) => h.includes('/post')), [])
})

test('AP-E-12 회사가 그 사이트를 「차단」: 저절로도 단추로도 PC 로 옮기지 않고, 이어서 해도 열지 않는다', { skip }, async () => {
  const BA = await import('../lib/browserApprovals.js'), sent = `${site.url}/post`
  await onPcBefore('pass')
  const one = '차단되기 전의 보낸 링크'
  await run(one, [['note', { text: '글을 봄' }], ['finish', { summary: '아직', parts: [{ part: '올리기', state: 'missing' }] }], ['finish', { summary: '아직', parts: [{ part: '올리기', state: 'missing' }] }]], { ...TASK, linkSites: ['127.0.0.1'], said: [sent], saidOwn: [sent], startUrl: sent })
  const c1 = await card(one)
  assert.equal(c1.content.where.kind, 'local')
  await q(`insert into pro_policies(tenant_id, id, spec, enabled) values ($1,'browser-as-person',$2,true) on conflict (tenant_id, id) do update set spec=excluded.spec, enabled=true`, [T, JSON.stringify({ id: 'browser-as-person', decide: 'deny', sites: ['127.0.0.1'] })])
  BA.forget(T)
  try {
    assert.equal((await BA.approvalPolicy(T, { host: '127.0.0.1' })).account, 'deny')
    site.hits.length = 0
    scripts[one] = { i: 0, moves: [['finish', { summary: '-' }]] }
    const again = await browser.runBrowserTask({ userId: user, threadId, resume: c1.id, gates: false })
    assert.deepEqual([again.state, again.need], ['needs_review', 'left'], JSON.stringify(again).slice(0, 300))
    assert.match(again.reason, /회사 가드레일/)
    assert.deepEqual(site.hits.filter((h) => h.includes('/post')), [])
    const two = '차단된 사이트에서 막힘'
    // (the project tool's task, its link opened in this server's browser: PC off when it starts, on while it waits)
    await offPc()
    const p = run(two, [['finish', { summary: '-' }]], { ...TASK, confinedBy: 'plan', linkSites: ['127.0.0.1'], said: [sent], saidOwn: [sent], startUrl: sent })
    const c2 = await waits(two, (x) => x.need === 'captcha')
    assert.ok(c2)
    await startPc()
    await sleep(3500)
    assert.equal((await card(two)).content.pcCan ?? null, null)
    assert.equal(await browser.routeTo(user, c2.id, 'pc'), false)
    assert.equal((await stop(two, p)).state, 'cancelled')
  } finally { await q(`delete from pro_policies where tenant_id=$1 and id='browser-as-person'`, [T]); BA.forget(T) }
})

test('AP-E-04 PC 없음 → 서버에서 묻고, PC 를 켠 뒤 「내 PC에서 이어서」 → 끝남', { skip }, async () => {
  if (pcLink()) await offPc()
  const goal = 'PC 없이 막힘'
  const p = run(goal, rest(), { startUrl: `${site.url}/post` })
  const c = await waits(goal)
  assert.ok(c, '사람에게 묻는다')
  assert.deepEqual([c.content.need, c.content.where.kind, c.content.pcCan ?? null], ['captcha', 'server', null])
  assert.equal(await browser.routeTo(user, c.id, 'pc'), false, 'PC 가 없으면 옮기지 않는다')
  await startPc()
  assert.ok(await waits(goal, (x) => x.pcCan === '시험 PC'), '기다리는 동안 PC 를 켜면 단추가 생긴다')
  await offPc()
  assert.ok(await waits(goal, (x) => !x.pcCan), 'PC 를 끄면 단추가 사라진다')
  await startPc()
  assert.ok(await waits(goal, (x) => x.pcCan === '시험 PC'))
  assert.equal(await browser.routeTo(other, c.id, 'pc'), false, '다른 사람은 그 작업의 id 를 알아도 옮기지 못한다')
  assert.equal((await card(goal)).content.where.kind, 'server')
  assert.deepEqual((await Promise.all([browser.routeTo(user, c.id, 'pc'), browser.routeTo(user, c.id, 'pc')])).sort(), [false, true], '동시에 두 번 눌러도 한 번만 옮긴다')
  const r = await p
  assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 400))
  assert.deepEqual([r.where.kind, r.where.asked], ['local', true])
  assert.match(r.notes.at(-1), /^소스 1개/)
})

test('AP-E-05 사람이 「서버 브라우저」를 고른 작업은 저절로 옮기지 않는다', { skip }, async () => {
  const goal = '서버를 고른 작업'
  const p = run(goal, rest(), { startUrl: `${site.url}/post`, where: 'server' })
  const c = await waits(goal)
  assert.deepEqual([c.content.need, c.content.where.kind, c.content.pcCan], ['captcha', 'server', '시험 PC'])
  assert.equal((await stop(goal, p)).state, 'cancelled')
})

test('AP-E-06 PC 에서도 로그인이 필요 → PC 에서 기다리고, 「서버에서 이어서」도 고를 수 있다', { skip }, async () => {
  await onPcBefore('forget')
  await offPc()
  const goal = 'PC 에서도 로그인'
  const p = run(goal, [async () => { await startPc(); return ['goto', { url: `${site.url}/members` }] }, ['finish', { summary: '봤어요.' }]])
  const c = await waits(goal, (x) => x.where?.kind === 'local')
  assert.ok(c, JSON.stringify((await card(goal))?.content).slice(0, 400))
  assert.deepEqual([c.content.need, c.content.where.from], ['login', 'server'])
  assert.equal(await browser.routeTo(user, c.id, 'server'), true)
  const back = await waits(goal, (x) => x.where?.kind === 'server')
  assert.ok(back, '서버에서 다시 묻는다 — 저절로 PC 로 되돌아가지 않는다')
  assert.equal((await stop(goal, p)).state, 'cancelled')
})

test('AP-E-07 옛 데스크톱 앱 · PDF 실패 → 완료가 아니라 남은 일과 고를 수 있는 길', { skip }, async () => {
  await onPcBefore('pass')
  const link = pcLink(), was = link.caps
  const undone = [{ part: '글 열기', state: 'done' }, { part: '노트에 올리기', state: 'blocked' }]
  let heard = ''
  try {
    link.caps = { ...was, browserPdf: false }
    const r = await run('옛 앱에서 PDF', [['save_pdf', {}], (b) => { heard = String(b.messages.filter((m) => m.role === 'tool').at(-1).content); return ['finish', { summary: '이 브라우저에서는 저장하지 못했어요.', parts: undone }] },
      ['note', { text: '내려받기 단추가 없다' }], ['finish', { summary: '저장하지 못했어요.', parts: undone }]], { startUrl: `${site.url}/post` })
    assert.match(heard, /older one that cannot save/)
    assert.deepEqual([r.state, r.need, r.left], ['needs_review', 'left', ['노트에 올리기']], JSON.stringify(r).slice(0, 400))
    assert.ok(r.ways.some((w) => /PC 앱을/.test(w)) && r.ways.some((w) => /직접 PDF로 저장해/.test(w)), r.ways.join('\n'))
    const c = await card('옛 앱에서 PDF')
    assert.deepEqual([c.content.state, c.content.left], ['needs_review', ['노트에 올리기']])
    assert.match(c.content.summary, /^아직 끝나지 않았어요/)
  } finally { link.caps = was }
})

test('AP-E-08 「이어서 하기」: 처음 목표 · 남은 일 · 저장해 둔 PDF 를 가지고 간다', { skip }, async () => {
  const goal = '글을 저장하고 노트까지 간다'
  const undone = [{ part: '글 저장', state: 'done' }, { part: '노트에 올리기', state: 'missing' }]
  const first = await run(goal, [['save_pdf', {}], ['finish', { summary: '저장했어요.', parts: undone }], ['finish', { summary: '저장했어요.', parts: undone }]], { startUrl: `${site.url}/post` })
  assert.deepEqual([first.state, first.left], ['needs_review', ['노트에 올리기']], JSON.stringify(first).slice(0, 300))
  const c = await card(goal)
  let all = ''
  scripts[goal] = { i: 0, moves: [(b) => { all = b.messages.map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n'); return ['goto', { url: `${notesUrl}/nb` }] }, (b) => ['click', { i: byText('파일 업로드')(b) }],
    (b) => ['attach_file', { i: pick(b, (x) => x.type === 'file'), name: c.content.files.find((f) => /\.pdf$/.test(f.name)).name }], ...rest().slice(4)] }
  const r = await browser.runBrowserTask({ userId: user, threadId, from: c.id, instruction: '이어서 노트에 올려 줘', gates: false })
  assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 400))
  assert.match(all, /글을 저장하고 노트까지 간다/)
  assert.match(all, /이어서 노트에 올려 줘/)
  assert.match(all, /still not done[\s\S]*- 노트에 올리기/)
  assert.match(all, /already saved, still this task's[^\n]*\.pdf[^\n]*Do not save them again/)
  assert.match(r.notes.at(-1), /^소스 1개/)
})

test('AP-E-09 PC 가 열리지 않음 · 다른 작업 중 → 서버에 남아 사람에게 묻는다', { skip }, async () => {
  await offPc()
  const goal = 'PC 가 열리지 않음'
  let link = null, send = null
  const p = run(goal, [async () => { await startPc(); link = pcLink(); send = link.send; link.send = (m) => (m.op === 'begin' ? (() => { throw new Error('no browser there') })() : send(m)); return ['goto', { url: `${site.url}/post` }] }, ['finish', { summary: '-' }]])
  const c = await waits(goal)
  link.send = send
  assert.ok(c, JSON.stringify((await card(goal))?.content).slice(0, 400))
  assert.equal(c.content.where.kind, 'server')
  assert.equal((await stop(goal, p)).state, 'cancelled')
  // the PC is taken by another task of theirs by the time this one meets the wall
  await offPc()
  const g2 = 'PC 가 바쁨', busy = 'PC 를 쓰는 작업'
  let a = null
  const b = run(g2, [async () => {
    await startPc()
    a = run(busy, ['hang'], { startUrl: `${site.url}/open` })
    await until(async () => (await card(busy))?.content?.where?.kind === 'local' && scripts[busy].i)
    return ['goto', { url: `${site.url}/post` }]
  }, ['finish', { summary: '-' }]])
  const c2 = await waits(g2)
  assert.ok(c2, JSON.stringify((await card(g2))?.content).slice(0, 400))
  assert.deepEqual([c2.content.where.kind, c2.content.pcCan ?? null], ['server', null], '바쁜 PC 로는 고르게 하지도 않는다')
  await stop(g2, b)
  await stop(busy, a)
})

test('AP-E-10 보낸 링크: PC 로 옮긴 뒤에는 묻지 않고, 서버로 되돌리면 서버의 로그인으로 열지 않는다', { skip }, async () => {
  if (!pcLink()) await startPc()
  await onPcBefore('forget')
  await offPc()
  const goal = '꺼진 채 시작한 보낸 링크', sent = `${site.url}/post`
  const approvals = async () => (await q(`select id, content from pro_messages where thread_id=$1 and kind='choice' and content->>'approval' is not null order by created_at`, [threadId]))
  const p = run(goal, [['finish', { summary: '-' }]], { ...TASK, confinedBy: 'plan', linkSites: ['127.0.0.1'], said: [sent], saidOwn: [sent], startUrl: sent })
  const c = await waits(goal, (x) => x.need === 'captcha')
  assert.ok(c, JSON.stringify((await card(goal))?.content).slice(0, 600))
  assert.equal(c.content.where.kind, 'server')
  const n0 = (await approvals()).length
  openNet = true
  try {
    await startPc()
    assert.equal(await browser.routeTo(user, c.id, 'pc'), true)
    assert.ok(await waits(goal, (x) => x.where?.kind === 'local' && x.need === 'captcha'), 'PC 에서 그 페이지가 열려 사람을 기다린다')
    assert.equal((await approvals()).length, n0, '그 사이트를 열어도 되는지 다시 묻지 않는다')
    assert.ok((await card(goal)).content.confined.includes('127.0.0.1'))
    site.hits.length = 0
    assert.equal(await browser.routeTo(user, c.id, 'server'), true)
    await until(async () => (await card(goal)).content.where?.kind === 'server')
    await sleep(1500)
    assert.deepEqual(site.hits.filter((h) => h.includes('/post')), [], '서버 브라우저는 그 링크를 저절로 열지 않는다')
    assert.ok(!(await card(goal)).content.confined.includes('127.0.0.1'))
  } finally { openNet = false }
  const k = await card(goal)
  if (!['done', 'needs_review', 'failed', 'cancelled'].includes(k.content.state)) browser.cancel(user, k.id)
  await p
})
