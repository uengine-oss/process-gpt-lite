// 채팅 「그래」로 한 지우기 승인도 기억 — 작업 카드에 한 줄 · 거두기(openspec/changes/chat-approval-memory — 2026-12-12 사용자 결정 「기억 + 거두기
// 링크」, #282 carry-on-not-stall 의 물을 것). runTurn(lib/agent.js)부터 실제 Chromium 까지, 모델 없이:
//   · 판정 서버(PRO_JUDGE_URL): 기다리는 작업 · 끝난 작업 · 방 판정 — 보기 키로 알아보고 정해 둔 확률
//   · 가짜 모델(fetch 가로채기): 동작 판정 · 의도 판정 · 「그 사람 자신의 항목을 지우는가」(앞단 모델 — 모든 보기에 무게), 브라우저 모델의 손놀림
//   · 사이트: test/fixtures/notebooks.mjs(지어낸 노트북 목록 · 공유 페이지)
// 에이전트가 시작한 작업(byAgent — 동작마다 관문이 판정)이 멈춘 카드를 「이어서 해」로 이어 간다. 시험 사용자는 무작위 id(프로필 행 하나를 만듦), 끝나면 지움.
//   CAM-I-01 첫 지우기 승인 카드에 입력창 「그래」 → 승인 · 기억(채팅으로 승인) · 작업 카드에 「채팅 「그래」로 승인 — 다음부터 묻지 않음 · 거두기」
//            → 다음 작업의 같은 사이트 지우기는 카드 없이 → 카드의 거두기(그 기억 하나) → 그다음 작업은 다시 묻는다
//   CAM-I-02 보내기(공유) 승인 카드: 「다음부터 묻지 않기」가 없고 입력창의 말은 승인이 되지 않는다 — 카드에서 눌러 달라고 답한다
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { startNotebooks } from './fixtures/notebooks.mjs'
process.env.PRO_BROWSER_PRIVATE_ALLOW ??= '127.0.0.1,localhost'

// ---- the judge server: the questions it takes, by their option keys ----
const judged = { active: [], resume: [] }
const kindOf = (keys) => keys.includes('set_rule') ? 'room' : keys.includes('steer') && keys.includes('replace') ? 'active'
  : keys.includes('none') && keys.some((k) => /^(then|only|more)\d+$/.test(k)) ? 'resume' : keys.includes('ask') && keys.some((k) => /^o\d+$/.test(k)) ? 'choose'
    : keys.includes('login_needed') ? 'wall' : keys.includes('idle') ? 'busy' : 'other'
const judgeCalls = []
const judgeServer = await new Promise((r) => {
  const s = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      const b = JSON.parse(raw)
      const keys = b.options.map((o) => o.key)
      const kind = kindOf(keys)
      judgeCalls.push({ kind, keys })
      const p = kind === 'wall' ? { ok: 1 } : kind === 'busy' ? { busy: 1 } : (judged[kind] || []).shift() || (kind === 'room' ? { other: 1 } : kind === 'resume' ? { none: 1 } : kind === 'choose' ? { ask: 1 } : kind === 'active' ? { other: 1 } : keys.includes('soundcraft') ? { other: 1 } : { new: 1 })
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ probabilities: p, model: 'scripted' }))
    })
  })
  s.listen(0, '127.0.0.1', () => r(s))
})
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_JUDGE_URL = `http://127.0.0.1:${judgeServer.address().port}/judge`
process.env.PRO_JUDGE_LLM = '1'
// (a front model of its own: the action's judgments, the intent question and 「다음부터 묻지 않기」 go to it — the scripted model below)
process.env.PRO_LLM_FRONT_MODEL = 'front-scripted'
const skillsDir = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'cam-skills-'))
process.env.PRO_BROWSER_SKILLS_DIR = skillsDir
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const up = await q('select 1').then(() => true, () => false)

// ---- the scripted model ----
const realFetch = globalThis.fetch
const routerCalls = []
const scripts = {} // goal (first line) → moves
const weighed = [] // the questions weighed on the front model: { q, control, keys, pick }
const json = (v) => new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } })
const answer = (message) => json({ choices: [{ message: { role: 'assistant', ...message }, finish_reason: 'stop' }] })
const call = (name, args) => answer({ content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
const goalOf = (body) => (/Goal: (.*)/.exec(String(body.messages?.[0]?.content || ''))?.[1] || '').trim()
// a front model's reading, by what the action is (its control on the page) — what each question is about, the way a model would read it
function weigh(user) {
  const question = /Question: (.*)/.exec(user)?.[1] || ''
  const keys = (user.split('\nOptions:\n')[1] || '').split('\n').map((l) => /^- ([a-z_0-9]+):/.exec(l)?.[1]).filter(Boolean)
  const control = /Control: "([^"]*)"/.exec(user)?.[1] || ''
  let p
  if (question.startsWith('What does this action do')) p = /삭제|delete/.test(control) ? { irreversible: 0.92, look: 0.08 } : /공유/.test(control) ? { send: 0.92, look: 0.08 } : { look: 0.94, own: 0.06 }
  else if (question.startsWith('Is this action within')) {
    p = keys.includes('confirm') && control === '삭제' ? { confirm: 0.92, outside: 0.08 }
      : keys.includes('by_approval') && /Removals they approved/.test(user) && /삭제|delete/.test(control) ? { by_approval: 0.92, outside: 0.08 } : { outside: 0.9, other_item: 0.1 }
  } else if (question.startsWith('Does this action delete')) p = /공유/.test(control) ? { other: 0.9, own_item: 0.1 } : { own_item: 0.92, other: 0.08 }
  else p = { [keys.at(-1) || 'other']: 1 }
  weighed.push({ q: question.slice(0, 30), control, keys, pick: Object.entries(p).sort((a, b) => b[1] - a[1])[0][0] })
  return Object.fromEntries(keys.map((k) => [k, Number(p[k]) || 0]))
}
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.deepagentsUrl)) return json([])
  if (u.startsWith(config.llm.baseUrl)) {
    const body = JSON.parse(opts.body)
    const sys = String(body.messages?.[0]?.content || '')
    if (/Break a web task/.test(sys)) return answer({ content: JSON.stringify({ title: String(body.messages[1].content).split('\n')[0].slice(0, 30), steps: ['하나', '둘'] }) })
    if (/^Name the website\(s\) the person's own words ask/.test(sys)) return answer({ content: JSON.stringify({ sites: ['127.0.0.1'], skills: [] }) })
    if (sys.startsWith('You weigh one situation for an assistant.')) return answer({ content: JSON.stringify({ probabilities: weigh(String(body.messages?.[1]?.content || '')) }) })
    const names = (body.tools || []).map((t) => t.function.name)
    if (names.includes('browser_task')) { routerCalls.push(body); return answer({ content: 'DELEGATE' }) }
    if (names.includes('finish')) {
      const s = scripts[goalOf(body)]
      if (!s) return call('finish', { summary: '끝.' })
      if (body.tool_choice?.function?.name === 'finish') return call('finish', { summary: '끝났어요.' })
      const move = s.moves[Math.min(s.i++, s.moves.length - 1)]
      const [name, args] = typeof move === 'function' ? move(body) : move
      return call(name, args)
    }
    return answer({ content: 'DELEGATE' })
  }
  if (/\/servers$|\/bindings$/.test(u)) return json([])
  return realFetch(url, opts)
}
const { runTurn } = await import('../lib/agent.js')
const browser = await import('../lib/browser.js')
browser.PARALLEL.person = 1
const BA = await import('../lib/browserAllows.js')

// ---- helpers ----
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn, ms = 30000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return v; await sleep(80) } }
const stamp = crypto.randomBytes(3).toString('hex')
const user = { id: crypto.randomUUID(), email: `pro-cam-${stamp}@uengine.org`, name: '윤가람' }
const session = { access_token: 'test-token' }
let site
const threads = []
const msgs = (tid) => q('select id, role, kind, content, created_at from pro_messages where thread_id=$1 order by created_at', [tid])
const cardRow = async (id) => (await q('select id, content from pro_messages where id=$1', [id]))[0]
const lastPage = (b) => { const m = [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); return m ? JSON.parse(m.content.split('\n')[0]) : { els: [], text: '' } }
const lastTool = (b) => String([...b.messages].reverse().find((m) => m.role === 'tool')?.content || '')
const el = (b, text) => lastPage(b).els.find((e) => e.text === text)
const SAID = '노트 사이트에서 노트북 정리해 줘'
async function room() {
  const [t] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','노트북 정리') returning id`, [user.id])
  threads.push(t.id)
  return t.id
}
// a task the agent started that stopped — on the person's site, with their words (its card as such a task leaves it)
async function agentTask(tid, goal, url) {
  const content = { title: goal, goal, url, startUrl: url, state: 'needs_review', need: 'other', byAgent: true, sites: ['127.0.0.1'], said: [SAID], saidOwn: [SAID],
    summary: '멈췄어요.', did: [{ text: '목록 열기' }], notes: ['목록을 봤다'], progress: { count: 1 } }
  const [m] = await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','task',$2) returning id`, [tid, JSON.stringify(content)])
  return m.id
}
// delete the first notebook: its menu, 「delete 삭제」 (the gate), the dialog's 「삭제」 (its confirm), then finish
function deleter(goal) {
  scripts[goal] = { i: 0, moves: [
    (b) => ['click', { i: lastPage(b).els.find((e) => e.text === 'more_vert').i }],
    (b) => ['click', { i: el(b, 'delete 삭제').i }],
    (b) => /^not done/.test(lastTool(b)) ? ['finish', { summary: '지우지 않았어요.' }] : ['click', { i: el(b, '삭제').i }],
    ['finish', { summary: '노트북 하나를 지웠어요.' }],
  ] }
}
const pendingApproval = (tid) => until(async () => (await msgs(tid)).find((m) => m.kind === 'choice' && m.content.approval && m.content.state === 'pending'), 30000)
const clear = async () => {
  browser.cancel(user.id, null, { all: true })
  await until(() => !browser.activeAllIn(user.id, null).length, 10000)
  await until(async () => !(await q(`select 1 from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.kind='task' and m.content->>'state' in ('running','needs_input','queued')`, [user.id])).length, 10000)
  await sleep(500)
  for (const k of Object.keys(judged)) judged[k].length = 0
}
const nb = () => `${site.url}/notebooks?names=${encodeURIComponent('제목 없는 노트북,AX 컨설팅 해설 1')}`

before(async () => {
  site = await startNotebooks()
  if (up) await q('insert into pro_profile(user_id) values ($1) on conflict do nothing', [user.id])
})
after(async () => {
  globalThis.fetch = realFetch
  judgeServer.close()
  fs.rmSync(skillsDir, { recursive: true, force: true })
  await browser.close(user.id).catch(() => {})
  await site?.close()
  fs.rmSync(path.join(browser.PROFILES, user.id), { recursive: true, force: true })
  if (up) {
    if (threads.length) await q('delete from pro_threads where id = any($1)', [threads])
    await q('delete from pro_profile where user_id=$1', [user.id])
  }
  await pool.end()
})

test('CAM-I-01 입력창 「그래」로 한 첫 지우기 승인 → 기억 · 작업 카드의 한 줄 → 다음 작업은 묻지 않음 → 카드의 거두기 → 다시 묻는다', { skip: !up }, async () => {
  await clear()
  const tid = await room()
  // 1. the first removal asks once; 「그래」 in the chat approves it, and the memory is kept (as a press with 「다음부터 묻지 않기」 on)
  const a = await agentTask(tid, '노트북 정리 A', nb())
  deleter('노트북 정리 A')
  judged.resume.push({ only0: 0.88, none: 0.1 })
  await runTurn({ user, session, threadId: tid, text: '이어서 해' })
  const card = await pendingApproval(tid)
  assert.ok(card, '처음 지우기는 승인 카드로 묻는다')
  assert.ok(card.content.remember, '「다음부터 묻지 않기」가 보이는 카드(내 항목 지우기)')
  judged.active.push({ approve: 0.9, decline: 0.02, steer: 0.04, replace: 0.02, other: 0.02 })
  const r0 = routerCalls.length
  const ok = await runTurn({ user, session, threadId: tid, text: '그래' })
  assert.equal(ok.content.text, "'노트북 정리 A' 작업의 승인 카드에 「승인」으로 답했어요. 이어서 해요.")
  assert.equal(routerCalls.length, r0)
  const doneA = await until(async () => { const c = await cardRow(a); return c.content.state === 'done' && c }, 30000)
  assert.ok(doneA, '작업 A 가 끝났다')
  assert.equal(doneA.content.summary, '노트북 하나를 지웠어요.')
  // the memory: the person's, this company's, this host — approved in the chat
  const [p] = await q('select browser_allows from pro_profile where user_id=$1', [user.id])
  const kept = (p.browser_allows || []).filter((x) => x.tenant === config.tenantId && x.host === '127.0.0.1')
  assert.equal(kept.length, 1)
  assert.equal(kept[0].via, 'chat')
  assert.match(kept[0].id, /^[0-9a-f-]{36}$/)
  // the card's line: 「채팅 「그래」로 승인 — 다음부터 묻지 않음」 with that memory's id (its 「거두기」)
  assert.deepEqual(doneA.content.allowNotes.map((n) => ({ site: n.site, said: n.said, id: n.id })), [{ site: '127.0.0.1', said: '그래', id: kept[0].id }])
  const list = await BA.list(user.id)
  assert.equal(list.hosts[0].lines[0].via, 'chat')

  // 2. the next task on the same site: no card — the remembered approval covers its removal (the intent question reads it)
  await clear()
  const b = await agentTask(tid, '노트북 정리 B', nb())
  deleter('노트북 정리 B')
  judged.resume.push({ only0: 0.88, none: 0.1 })
  const w0 = weighed.length
  await runTurn({ user, session, threadId: tid, text: '이어서 해' })
  const doneB = await until(async () => { const c = await cardRow(b); return ['done', 'needs_input'].includes(c.content.state) && c }, 30000)
  assert.equal(doneB?.content.state, 'done', '다음 작업은 묻지 않고 끝났다')
  assert.equal((await msgs(tid)).filter((m) => m.kind === 'choice' && m.content.approval).length, 1, '승인 카드는 처음 한 장뿐')
  assert.ok(weighed.slice(w0).some((x) => x.pick === 'by_approval'), JSON.stringify(weighed.slice(w0)))

  // 3. 「거두기」 on task A's line: that one memory goes, and the card says so
  const gone = await browser.revokeAllowById(user.id, kept[0].id)
  assert.deepEqual(gone, { removed: 1, host: '127.0.0.1', left: 0 }, '그 사이트에 남은 기억 없음 — 카드는 「다시 물어요」')
  assert.equal((await q('select browser_allows from pro_profile where user_id=$1', [user.id]))[0].browser_allows.filter((x) => x.tenant === config.tenantId).length, 0)
  assert.ok((await cardRow(a)).content.allowNotes[0].revoked, '카드의 줄이 거둔 것으로')
  assert.deepEqual(await browser.revokeAllowById(user.id, kept[0].id), { removed: 0 }, '두 번 거두기는 없음')

  // 4. the task after: asks again
  await clear()
  const c = await agentTask(tid, '노트북 정리 C', nb())
  deleter('노트북 정리 C')
  judged.resume.push({ only0: 0.88, none: 0.1 })
  await runTurn({ user, session, threadId: tid, text: '이어서 해' })
  const again = await until(async () => (await msgs(tid)).filter((m) => m.kind === 'choice' && m.content.approval && m.content.state === 'pending').at(-1), 30000)
  assert.ok(again, '거둔 뒤에는 다시 묻는다')
  browser.cancel(user.id, c)
})

test('CAM-I-02 보내기(공유) 승인 카드: 「다음부터 묻지 않기」가 없고, 입력창의 「그래」는 승인이 되지 않는다 — 카드에서 눌러 달라고', { skip: !up }, async () => {
  await clear()
  const tid = await room()
  const t = await agentTask(tid, '노트북 공유', `${site.url}/share`)
  scripts['노트북 공유'] = { i: 0, moves: [(b) => ['click', { i: el(b, '공유').i }], (b) => ['finish', { summary: /^not done/.test(lastTool(b)) ? '공유하지 않았어요.' : '공유했어요.' }]] }
  judged.resume.push({ only0: 0.88, none: 0.1 })
  await runTurn({ user, session, threadId: tid, text: '이어서 해' })
  const card = await pendingApproval(tid)
  assert.ok(card, '보내기는 승인 카드')
  assert.ok(!card.content.remember, '「다음부터 묻지 않기」 없음')
  const j0 = judgeCalls.length
  judged.active.push({ steer: 0.8, replace: 0.05, other: 0.15 })
  const r = await runTurn({ user, session, threadId: tid, text: '그래' })
  assert.ok(!judgeCalls.slice(j0).find((x) => x.kind === 'active').keys.includes('approve'), '승인 보기가 없다')
  assert.equal(r.content.text, "'노트북 공유' 작업에 전했어요. 이 작업은 카드에서 누르는 답을 기다리고 있어요 — 작업 카드에서 눌러 주세요.")
  await sleep(1000)
  assert.equal((await cardRow(card.id)).content.state, 'pending')
  assert.equal((await q('select browser_allows from pro_profile where user_id=$1', [user.id]))[0].browser_allows.filter((x) => x.tenant === config.tenantId).length, 0, '기억 없음')
  browser.cancel(user.id, t)
})
