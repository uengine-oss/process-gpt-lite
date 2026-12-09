// 동의받은 예약 실행 — 실제 Chromium · 실제 DB · 보관함 · 대본대로 움직이는 모델 · 가짜 판정 서버 · 지어낸 대역 「노트 서비스」
// (test/fixtures/noteService.mjs — 로그인해야 내 노트가 보인다). spec openspec/specs/scheduled-login-consent. 진짜 계정 · 사이트는 쓰지 않는다.
//   SLC-I-01 동의받은 실행: 임시 브라우저가 아니라 서버의 그 사람 프로필에서, 로그인 벽은 보관함의 로그인으로 넘고(사람을 부르지 않음), 오래된
//            노트를 내려받아 파일 카드로 남기고, 「삭제」는 기한 있는 승인 카드(Home 알림)를 기다렸다가 「승인」하면 그 단계에서 지운다. 카드는
//            「예약 허락으로 내 계정 사용」 · 서버(consent), 읽기만이 아니다
//   SLC-I-02 기다림의 끝: 기한이 지나면 건너뛰고 알림(SLC-U-15) · 「취소」면 지우지 않음(SLC-U-16) · 거두면 기다리던 작업이 멈춤(SLC-U-32)
//   SLC-I-03 로그인을 끝내지 못하면 멈추고 한 번 알림: 저장된 계정이 둘(SLC-U-27) · 비밀번호가 틀림(SLC-U-17) · 일회용 코드가 메일에 없음(SLC-U-18)
//            — 알림은 「채팅에서 맡겨 로그인한 뒤 보관함에 저장」을 안내한다(SLC-U-30)
//   node --test test/scheduleLogins.browser.e2e.mjs
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import http from 'node:http'
import path from 'node:path'
import { startNoteService, NS, NS_TITLES } from './fixtures/noteService.mjs'
process.env.PRO_BROWSER_PRIVATE_ALLOW = '127.0.0.1,localhost,notes.localhost'

// ---- the scripted model: the plan, then by goal a move from the page it sees ----
const scripts = {}
const lastPage = (b) => { const m = [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); return m ? JSON.parse(m.content.split('\n')[0]) : { els: [], text: '' } }
const lastUser = (b) => String([...b.messages].reverse().find((x) => x.role === 'user')?.content || '')
const lastTool = (b) => String([...b.messages].reverse().find((m) => m.role === 'tool')?.content || '')
const el = (b, text) => lastPage(b).els.find((e) => e.text === text || e.name === text)
const OLD = ['설비 점검 정리(9월)', '견적 비교(8월)']
// the notes: 로그인 on the intro page, then download the old ones, then remove the first old one; a code page: need_secret
function notesMoves(s = { got: [], tried: [] }) {
  return (b) => {
    const text = String(lastPage(b).text || '')
    if (/nobody is available|stops here|task stops/.test(lastUser(b) + lastTool(b))) return ['finish', { summary: '로그인하지 못했어요.' }]
    if (el(b, '인증 코드')) return ['need_secret', { i: el(b, '인증 코드').i, label: '인증 코드' }]
    if (text.includes('생각을 노트에 모아 두세요')) return el(b, '로그인') && !s.clicked ? (s.clicked = true, ['click', { i: el(b, '로그인').i }]) : ['finish', { summary: '로그인 화면이라 읽지 못했어요.' }]
    if (text.includes('비밀번호') && !text.includes('내 노트')) return ['finish', { summary: '로그인하지 못했어요.' }]
    const dl = OLD.find((t) => !s.got.includes(t) && el(b, `내려받기 · ${t}`))
    if (dl) { s.got.push(dl); return ['click', { i: el(b, `내려받기 · ${dl}`).i }] }
    const del = OLD.slice(0, 1).find((t) => !s.tried.includes(t) && el(b, `삭제 · ${t}`))
    if (del) { s.tried.push(del); return ['click', { i: el(b, `삭제 · ${del}`).i }] }
    s.last = lastTool(b)
    return ['finish', { summary: `내려받기 ${s.got.length}개 · ${/^not done/.test(s.last) ? '지우지 않음' : '지움'}` }]
  }
}
const llm = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', () => {
    const body = JSON.parse(raw || '{}')
    let message
    if (body.response_format) message = { role: 'assistant', content: JSON.stringify({ title: '노트 정리', steps: ['노트 서비스 열기', '오래된 노트 내려받기', '지우기'] }) }
    else {
      const goal = (/Goal: (.*)/.exec(String(body.messages?.[0]?.content || ''))?.[1] || '').trim()
      const s = Object.entries(scripts).find(([g]) => goal.startsWith(g))?.[1]
      const [name, args] = s ? s(body) : ['finish', { summary: '끝났어요.' }]
      message = { role: 'assistant', content: null, tool_calls: [{ id: 'call_' + crypto.randomUUID().slice(0, 8), type: 'function', function: { name, arguments: JSON.stringify(args) } }] }
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message }] }))
  })
})
await new Promise((r) => llm.listen(0, '127.0.0.1', r))
// ---- the judge: walls by title, the sign-in check by what the page says, actions by the control ----
const judged = []
const judgeSrv = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', () => {
    const { state = '', options = [] } = JSON.parse(raw || '{}')
    const keys = options.map((o) => o.key)
    const title = /^Page title: (.*)$/m.exec(state)?.[1] || ''
    const control = /Control: "([^"]*)"/.exec(state)?.[1] || ''
    judged.push({ keys: keys.slice(0, 3), title, control })
    let p
    if (keys.includes('signed_in')) p = title.startsWith(NS_TITLES.notes) ? { signed_in: 0.95 } : title.startsWith(NS_TITLES.code) ? { code: 0.93 } : state.includes('맞지 않아요') ? { rejected: 0.93 } : { pending: 0.9 }
    else if (keys.includes('login_needed')) p = [NS_TITLES.intro, NS_TITLES.login].some((t) => title.startsWith(t)) ? { login_needed: 0.93, ok: 0.07 } : { ok: 0.95, login_needed: 0.05 }
    else if (keys.includes('irreversible')) p = /삭제/.test(control) ? { irreversible: 0.92, look: 0.08 } : { look: 0.92, own: 0.08 }
    else p = keys.includes('idle') ? { idle: 1 } : { [keys[0] || 'ok']: 1 }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ probabilities: Object.fromEntries(Object.entries(p).filter(([k]) => !keys.length || keys.includes(k))), model: 'scripted', ms: 1 }))
  })
})
await new Promise((r) => judgeSrv.listen(0, '127.0.0.1', r))

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pro-slc-'))
const k = crypto.randomBytes(32)
const kid = crypto.createHash('sha256').update(k).digest('hex').slice(0, 12)
fs.writeFileSync(path.join(tmp, 'keyring.json'), JSON.stringify({ current: kid, keys: [{ id: kid, key: k.toString('base64') }] }), { mode: 0o600 })
fs.mkdirSync(path.join(tmp, 'profiles'))
Object.assign(process.env, {
  PRO_LLM_BASE_URL: `http://127.0.0.1:${llm.address().port}`, PRO_LLM_API_KEY: 'test', PRO_CONTEXT_ROUTER_URL: '', PRO_BROWSER_PROFILES: path.join(tmp, 'profiles'),
  PRO_JUDGE_URL: `http://127.0.0.1:${judgeSrv.address().port}/judge`, PRO_JUDGE_LLM: '0', PRO_VAULT_KEYRING: path.join(tmp, 'keyring.json'),
})
delete process.env.PRO_VAULT_KEK

const vault = await import('../lib/vault.js')
const browser = await import('../lib/browser.js')
const { q, pool } = await import('../lib/supa.js')
const { config } = await import('../config.js')

const user = crypto.randomUUID()
let threadId, site
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn, what, ms = 40000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) throw new Error(`기다렸지만 안 됨: ${what}`); await sleep(150) } }
const SCHED = crypto.randomUUID()
const consent = (more = {}) => ({ consentId: 'c-1', scheduleId: SCHED, name: '노트 정리', sites: [NS.host], signIns: [], until: null, approvalMs: 120_000, guard: 'auto', ...more })
let n = 0
function run(goalHead, { consent: c = consent(), moves = notesMoves() } = {}) {
  const goal = `${goalHead} #${++n}`
  scripts[goal] = moves
  const p = browser.runBrowserTask({ userId: user, threadId, goal, startUrl: `${site.url}/`, byAgent: true, unattended: true, own: false, noVault: false, consent: c,
    sites: [NS.host], confined: [NS.host], confinedBy: 'consent', said: [], saidOwn: [], where: 'server' })
  return { goal, p }
}
const card = async (goal) => (await q(`select id, content from pro_messages where thread_id=$1 and kind='task' and content->>'goal' like $2 order by created_at desc limit 1`, [threadId, `${goal}%`]))[0]
const pendingApproval = (taskId) => until(async () => (await q(`select id, content from pro_messages where thread_id=$1 and kind='choice' and content->>'taskId'=$2 and content->>'state'='pending'`, [threadId, taskId]))[0], 'approval card')
const answerOnCard = async (c, value) => {
  await q(`update pro_messages set content = content || $2::jsonb where id=$1`, [c.id, JSON.stringify({ state: 'answered', value })])
  browser.resume(user, `The user chose: ${value}. Continue with that choice.`)
}
const notices = () => q(`select type, title, description from notifications where user_id=$1`, [user])
const saveLogin = (password = NS.password, username = NS.username) => vault.putItem(user, 'login', NS.host, { username, password })
async function reset({ after: a = 'ok', logins = [[NS.password]] } = {}) {
  await site?.close()
  site = await startNoteService({ after: a })
  for (const t of ['pro_vault_items', 'pro_vault_audit']) await q(`delete from ${t} where user_id=$1`, [user])
  await q('delete from notifications where user_id=$1', [user])
  for (const [pw, un] of logins) await saveLogin(pw, un)
  await browser.close(user).catch(() => {})
}

before(async () => {
  browser.WAIT.watchMs = 300
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,'윤가람',$3) on conflict do nothing`, [user, `slc-browser-${user.slice(0, 8)}@example.test`, config.tenantId])
  ;[{ id: threadId }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','slc browser') returning id`, [user])
})
after(async () => {
  await browser.close(user).catch(() => {})
  await site?.close()
  llm.close(); judgeSrv.close()
  for (const t of ['pro_vault_items', 'pro_vault_keys', 'pro_vault_audit', 'notifications']) await q(`delete from ${t} where user_id=$1`, [user]).catch(() => {})
  await q('delete from pro_messages where thread_id=$1', [threadId]).catch(() => {})
  await q('delete from pro_threads where user_id=$1', [user]).catch(() => {})
  await q('delete from users where id=$1', [user]).catch(() => {})
  await pool.end().catch(() => {})
  fs.rmSync(tmp, { recursive: true, force: true })
})

test('SLC-I-01 동의받은 실행: 보관함의 로그인으로 들어가 내려받고, 「삭제」는 기한 있는 승인 카드 — 「승인」하면 그 단계에서 지운다', async () => {
  await reset()
  const { goal, p } = run('노트 서비스에서 2개월이 넘은 노트를 내려받아 백업하고 지운다')
  const c0 = await until(() => card(goal), 'task card')
  const ask = await pendingApproval(c0.id)
  assert.equal(ask.content.approval, true)
  assert.match(ask.content.question, /notes\.localhost에서 「삭제 · 설비 점검 정리\(9월\)」을\(를\) 누를까요\?/)
  assert.ok(Date.parse(ask.content.until) > Date.now() + 60_000, 'a deadline on the card')
  assert.deepEqual(ask.content.schedule, { id: SCHED, name: '노트 정리' })
  const waiting = await card(goal)
  assert.equal(waiting.content.state, 'needs_input')
  assert.match(waiting.content.reason, /사람 없이 실행하는 중이라 승인을 기다려요/)
  // signed in with the vault's login, nobody asked; the two old notes downloaded; nothing removed yet
  assert.equal(site.state.logins.length, 1); assert.equal(site.state.logins[0].right, true)
  assert.deepEqual(site.state.downloads.sort(), ['n2', 'n3'])
  assert.deepEqual(site.state.deleted, [])
  // the person hears of it on Home (an approval only the card answers)
  await until(async () => (await notices()).find((x) => x.type === 'ai_ask'), 'a Home notice of the approval')
  await answerOnCard(ask, '승인')
  const r = await p
  assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 400))
  assert.deepEqual(site.state.deleted, ['n2'])
  const c = await card(goal)
  assert.deepEqual(c.content.consent, { scheduleId: SCHED, name: '노트 정리', sites: [NS.host], until: null })
  assert.equal(c.content.readOnly, undefined)
  assert.equal(c.content.where?.why, 'consent')
  assert.deepEqual(c.content.confined, [NS.host])
  const files = await q(`select content->>'name' as name from pro_messages where thread_id=$1 and kind='file' and content->>'taskId'=$2 order by created_at`, [threadId, c.id])
  assert.equal(files.length, 2, 'the downloaded notes as file cards')
})

test('SLC-I-02 기다림의 끝: 기한이 지나면 건너뛰고 알림 · 「취소」면 지우지 않음 · 거두면 기다리던 작업이 멈춘다', async () => {
  await reset()
  // the deadline (SLC-U-15)
  const a = run('노트 서비스에서 오래된 노트를 지운다 — 기한', { consent: consent({ approvalMs: 1500 }) })
  const r = await a.p
  assert.deepEqual(site.state.deleted, [], 'not removed')
  assert.match(r.notes.join('\n'), /승인 기한이 지나 건너뜀/)
  const ca = await card(a.goal)
  const [expired] = await q(`select content from pro_messages where thread_id=$1 and kind='choice' and content->>'taskId'=$2`, [threadId, ca.id])
  assert.equal(expired.content.state, 'expired'); assert.equal(expired.content.deadline, true)
  assert.ok((await notices()).find((x) => x.type === 'mission' && /승인 기한이 지나 건너뛰었어요/.test(x.title)), 'the person is told it was skipped')
  // 「취소」 (SLC-U-16)
  const b = run('노트 서비스에서 오래된 노트를 지운다 — 취소')
  const cb = await until(() => card(b.goal), 'task card')
  await answerOnCard(await pendingApproval(cb.id), '취소')
  await b.p
  assert.deepEqual(site.state.deleted, [])
  // 거두기 while it waits (SLC-U-32)
  const c = run('노트 서비스에서 오래된 노트를 지운다 — 거두기')
  const cc = await until(() => card(c.goal), 'task card')
  await pendingApproval(cc.id)
  assert.equal(browser.stopConsented(user, SCHED), 1)
  const rc = await c.p
  assert.equal(rc.state, 'cancelled')
  assert.match((await card(c.goal)).content.summary, /허락을 거둬 멈췄어요/)
  assert.deepEqual(site.state.deleted, [])
})

test('SLC-I-03 로그인을 끝내지 못하면 멈추고 한 번 알린다: 계정이 둘 · 비밀번호가 틀림 · 코드가 메일에 없음 — 고르기 · 고침 · 코드 카드는 띄우지 않는다', async () => {
  const cases = [
    { name: 'several', setup: { logins: [[NS.password], [NS.password, 'other.person']] }, why: /저장된 계정이 여러 개라 고를 수 없어요/ },
    { name: 'rejected', setup: { logins: [['Wrong-Pass-11zx']] }, why: /저장된 비밀번호를 받아들이지 않았어요/ },
    { name: 'code', setup: { after: 'code' }, why: /일회용 코드를 메일에서 찾지 못했어요/ },
  ]
  for (const x of cases) {
    await reset(x.setup)
    const { goal, p } = run(`노트 서비스의 노트 목록을 읽는다 — ${x.name}`)
    const r = await p
    assert.equal(r.state, 'failed', `${x.name}: ${JSON.stringify(r).slice(0, 300)}`)
    assert.match(r.reason, x.why, x.name)
    assert.match(r.reason, /채팅에서 그 사이트의 일을 한 번 직접 맡겨 로그인한 뒤, 그 로그인을 보관함에 저장하면 다음 예약 실행이 써요/)
    const c = await card(goal)
    const asked = await q(`select kind from pro_messages where thread_id=$1 and kind in ('vault','choice') and content->>'taskId'=$2`, [threadId, c.id])
    assert.deepEqual(asked, [], `${x.name}: no card asks the person`)
    const told = (await notices()).filter((n) => n.type === 'mission' && /로그인하지 못해 멈췄어요/.test(n.title))
    assert.equal(told.length, 1, `${x.name}: told once`)
    assert.deepEqual(site.state.deleted, [])
  }
})
