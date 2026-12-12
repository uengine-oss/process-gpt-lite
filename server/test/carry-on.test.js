// 할 일이 확인 · 계획에서 멈추지 않고 이어 가기(openspec/changes/carry-on-not-stall — 2026-12-12 휴대폰 캡처: NotebookLM 작업이 한도로 멈춘
// 뒤 「삭제할 노트북 선택하자」 → 「…말씀하신 대로 이어서 할게요」 → 「그래」 → 계획 카드 「① 지울 노트북 선택 확인」 · 「요청을 읽는 중」에서
// 멈춤. 「추측하여 이어서 목적에 맞게 수행하도록 하자. 어떤 부분에서 저렇게 멈추는 일이 벌어진걸까」).
// runTurn(lib/agent.js)부터 실제 Chromium 까지, 모델 없이 — browser-queue-answers.test.js 와 같은 판:
//   · 판정은 가짜 판정 서버(PRO_JUDGE_URL) — 보기 키로 어떤 질문인지 알아보고 시험이 정한 확률을 돌려준다
//   · 라우터 · 브라우저 에이전트는 가짜 모델(fetch 가로채기), deepagents 는 빈 응답
//   · 사이트는 test/fixtures/notebooks.mjs(지어낸 노트북 목록)
// 시험 사용자는 무작위 id(로그인 계정 아님), 끝나면 지움. DB 가 없으면 건너뜀.
//   CO-I-01 캡처 흐름: 한도로 멈춘 작업 + 「삭제할 노트북 선택하자」 → 그 작업을 이어서, 지울 노트북은 맥락으로 고르고(카드 없음, 고른 것을
//           카드에 적음), 지우기는 처음 한 번 승인 카드 → 입력창의 「그래」가 그 승인이 되어 지우고 끝까지(새 요청 · 라우터 없음)
//   CO-I-02 입력창의 「아니, 지우지 마」 → 그 승인 카드의 거절, 지우지 않고 끝남
//   CO-I-03 결제가 될 수 있는 작업의 승인 카드에는 입력창의 말이 승인이 되지 않는다 — 카드는 그대로 기다리고, 답은 「카드에서 눌러 주세요」
//   CO-I-04 사람이 고르겠다고 한 것(맥락이 정하지 않음)은 예전처럼 보기 카드로 묻는다
//   CO-P-01 측정: 기다리는 작업이 있는 프로젝트 방에서 답이 아닌 말의 앞단(「요청을 읽는 중」) 단계와 시간(판정 하나에 1.2 초)
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { startNotebooks } from './fixtures/notebooks.mjs'
process.env.PRO_BROWSER_PRIVATE_ALLOW ??= '127.0.0.1,localhost'

// ---- the judge: scripted answers by what is asked (its option keys) ----
const judged = { active: [], resume: [], room: [], choose: [] }
const judgeDelay = {} // kind → ms
const judgeCalls = []
const kindOf = (keys) => keys.includes('set_rule') ? 'room' : keys.includes('steer') && keys.includes('replace') ? 'active'
  : keys.includes('none') && keys.some((k) => /^(then|only|more)\d+$/.test(k)) ? 'resume' : keys.includes('ask') && keys.some((k) => /^o\d+$/.test(k)) ? 'choose'
    : keys.includes('login_needed') ? 'wall' : keys.includes('idle') ? 'busy' : 'other'
const judgeServer = await new Promise((r) => {
  const s = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      const b = JSON.parse(raw)
      const keys = b.options.map((o) => o.key)
      if (keys.includes('soundcraft')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ probabilities: { other: 1 }, model: 'scripted' })) }
      const kind = kindOf(keys)
      const call = { ...b, kind, keys, at: Date.now() }
      judgeCalls.push(call)
      // (a scripted answer names the keys it is for: an answer for keys the question does not offer is not given — the question as it was)
      const i = (judged[kind] || []).findIndex((x) => !x.when || x.when(keys))
      const v = i >= 0 ? judged[kind].splice(i, 1)[0].p : null
      const p = kind === 'wall' ? { ok: 1 } : kind === 'busy' ? { busy: 1 } : v || (kind === 'room' ? { other: 1 } : kind === 'resume' ? { none: 1 } : kind === 'choose' ? { ask: 1 } : kind === 'active' ? { other: 1 } : { new: 1 })
      setTimeout(() => { call.doneAt = Date.now(); res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify({ probabilities: p, model: 'scripted' })) }, judgeDelay[kind] ?? judgeDelay.all ?? 0)
    })
  })
  s.listen(0, '127.0.0.1', () => r(s))
})
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_JUDGE_URL = `http://127.0.0.1:${judgeServer.address().port}/judge`
// (the judge server for every question it takes; the LLM — a front model of its own — only for a weight on every option: whether an approval
// card deletes one of the person's own items, lib/browser.js approvalTypable — answered by the scripted model below)
process.env.PRO_JUDGE_LLM = '1'
process.env.PRO_LLM_FRONT_MODEL = 'front-scripted'
const skillsDir = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'co-skills-'))
process.env.PRO_BROWSER_SKILLS_DIR = skillsDir
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const up = await q('select 1').then(() => true, () => false)

// ---- the scripted model ----
const realFetch = globalThis.fetch
const routerCalls = []
const scripts = {} // goal (first line) → moves
const bodies = []
const json = (v) => new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } })
const answer = (message) => json({ choices: [{ message: { role: 'assistant', ...message }, finish_reason: 'stop' }] })
const call = (name, args) => answer({ content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
const goalOf = (body) => (/Goal: (.*)/.exec(String(body.messages?.[0]?.content || ''))?.[1] || '').trim()
const agentCalls = []
const ownCalls = [] // the own-removal question's LLM calls
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.deepagentsUrl)) { if (u.endsWith('/chat/stream')) agentCalls.push(JSON.parse(opts.body || '{}')); return json([]) }
  if (u.startsWith(config.llm.baseUrl)) {
    const body = JSON.parse(opts.body)
    const sys = String(body.messages?.[0]?.content || '')
    if (/Break a web task/.test(sys)) return answer({ content: JSON.stringify({ title: String(body.messages[1].content).split('\n')[0].slice(0, 30), steps: ['하나', '둘'] }) })
    if (/^Name the website\(s\) the person's own words ask/.test(sys)) return answer({ content: JSON.stringify({ sites: [], skills: [] }) })
    // (does the approval card delete one of the person's own items? — lib/browser.js approvalTypable)
    if (sys.startsWith('You weigh one situation for an assistant.')) {
      const user = String(body.messages?.[1]?.content || '')
      const q = /Question: (.*)/.exec(user)?.[1] || ''
      ownCalls.push({ q, user })
      const keys = (user.split('\nOptions:\n')[1] || '').split('\n').map((l) => /^- ([a-z_0-9]+):/.exec(l)?.[1]).filter(Boolean)
      // (the card that pays is no removal of the person's own items — read from what the card asks, as a front model would)
      const p = user.includes('결제할까요') ? { own_item: 0.03, account: 0.05, others: 0.02, other: 0.9 } : { own_item: 0.92, account: 0.02, others: 0.02, other: 0.04 }
      return answer({ content: JSON.stringify({ probabilities: Object.fromEntries(keys.map((k) => [k, Number(p[k]) || 0])) }) })
    }
    const names = (body.tools || []).map((t) => t.function.name)
    if (names.includes('browser_task')) { routerCalls.push(body); return answer({ content: 'DELEGATE' }) }
    if (names.includes('finish')) {
      bodies.push(body)
      const s = scripts[goalOf(body)]
      if (!s) return call('finish', { summary: '끝.' })
      if (body.tool_choice?.function?.name === 'finish') return call('finish', { summary: s.closing || '끝났어요.' })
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
const bus = await import('../lib/bus.js')

// ---- helpers ----
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn, ms = 30000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return v; await sleep(80) } }
const stamp = crypto.randomBytes(3).toString('hex')
const user = { id: crypto.randomUUID(), email: `pro-co-${stamp}@uengine.org`, name: '시험' }
const session = { access_token: 'test-token' }
let site
const threads = []
async function room() {
  const [t] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','링크 슬라이드 팟캐스트') returning id`, [user.id])
  threads.push(t.id)
  return t.id
}
const msgs = (tid) => q('select id, role, kind, content, created_at from pro_messages where thread_id=$1 order by created_at', [tid])
const cardRow = async (id) => (await q('select id, content from pro_messages where id=$1', [id]))[0]
const lastPage = (b) => { const m = [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); return m ? JSON.parse(m.content.split('\n')[0]) : { els: [], text: '' } }
const lastTool = (b) => String([...b.messages].reverse().find((m) => m.role === 'tool')?.content || '')
const el = (b, text) => lastPage(b).els.find((e) => e.text === text)
const observe = (what, v) => console.log(`[observe] ${what}: ${typeof v === 'string' ? v : JSON.stringify(v)}`)
// the stages a turn's card goes through (turn.stage on the person's bus), ms from its start
function stages() {
  const seen = []
  const t0 = Date.now()
  const off = bus.subscribe(user.id, { write: (line) => {
    const m = /^event: (turn\.[a-z]+)\ndata: (.*)\n\n$/s.exec(line)
    if (!m) return
    const d = JSON.parse(m[2])
    if (m[1] === 'turn.stage') seen.push({ ms: Date.now() - t0, stage: d.stage, text: d.text })
    if (m[1] === 'turn.end') seen.push({ ms: Date.now() - t0, stage: 'end', text: d.state })
  } })
  return { seen, off }
}

// A task that stopped at NotebookLM's own limit (made up: the site holds no more notebooks) — its card as a stopped task leaves it: the
// goal, where it was, what it did, its closing words that offer to go on once a notebook is picked to delete
const G = 'NotebookLM 에서 링크 두 개로 슬라이드와 팟캐스트 만들기'
const T = 'NotebookLM 슬라이드·팟캐스트 만들기'
async function stoppedTask(tid, { names = ['제목 없는 노트북', 'AX 컨설팅 해설 1'] } = {}) {
  const url = `${site.url}/notebooks?names=${encodeURIComponent(names.join(','))}`
  const content = { title: T, goal: G, url, startUrl: url, state: 'needs_review', need: 'other', steps: [{ text: '노트북 만들기' }, { text: '슬라이드 · 팟캐스트 만들기' }],
    summary: '노트북이 한도에 차서 새 노트북을 만들지 못했어요. 지울 노트북을 정하면 이어서 만들게요.', reason: '노트북 한도',
    did: [{ text: '노트북 목록 열기' }, { text: '「새 노트북」 누르기 — 한도 안내' }], notes: ['노트북 한도에 참: 새 노트북을 만들 수 없음'], progress: { count: 2 } }
  const [m] = await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','task',$2) returning id`, [tid, JSON.stringify(content)])
  return m.id
}
// the resumed task: asks which notebook to delete (need_user with options), deletes the one it has, asks to approve the deletion first
// (its own approve — a task the person started), then finishes with what came of it
function deleterScript({ options = ['제목 없는 노트북 · 소스 0개', 'AX 컨설팅 해설 1 · 소스 0개'], money = false } = {}) {
  const s = { i: 0, moves: [
    ['need_user', { reason: '어느 노트북을 지울까요?', options }],
    (b) => ['note', { text: `고른 것: ${lastTool(b).slice(0, 200)}` }],
    (b) => ['click', { i: lastPage(b).els.find((e) => e.text === 'more_vert').i }],
    (b) => ['click', { i: el(b, 'delete 삭제').i }],
    ['approve', { summary: money ? '노트북 플러스(월 9,900원)를 결제할까요?' : '「제목 없는 노트북」 노트북을 영구적으로 삭제할까요?' }],
    (b) => /approved/.test(lastTool(b)) ? ['click', { i: el(b, '삭제').i }] : ['finish', { summary: '사람이 거절해서 노트북을 지우지 않았어요.' }],
    (b) => ['note', { text: lastPage(b).text.slice(0, 200) }],
    ['finish', { summary: '「제목 없는 노트북」을 지우고 새 노트북을 만들 자리를 만들었어요.' }],
  ] }
  scripts[G] = s
  return s
}
const waitingCard = (tid) => until(async () => (await msgs(tid)).find((m) => m.kind === 'choice' && m.content.state === 'pending' && m.content.approval), 30000)
// (each test starts with no task of this person's under way: one left waiting by a test before would hold the browser — PARALLEL.person = 1)
const clear = async () => {
  browser.cancel(user.id, null, { all: true })
  await until(() => !browser.activeAllIn(user.id, null).length, 10000)
  // (and the cancelled ones written to their cards — a task asked for while one is still ending waits in line behind it)
  await until(async () => !(await q(`select 1 from pro_messages m join pro_threads t on t.id=m.thread_id where t.user_id=$1 and m.kind='task' and m.content->>'state' in ('running','needs_input','queued')`, [user.id])).length, 10000)
  await sleep(500)
  for (const k of Object.keys(judged)) judged[k].length = 0
}

before(async () => { site = await startNotebooks() })
after(async () => {
  globalThis.fetch = realFetch
  judgeServer.close()
  fs.rmSync(skillsDir, { recursive: true, force: true })
  await browser.close(user.id).catch(() => {})
  await site?.close()
  fs.rmSync(path.join(browser.PROFILES, user.id), { recursive: true, force: true })
  if (up && threads.length) await q('delete from pro_threads where id = any($1)', [threads])
  await pool.end()
})

test('CO-I-01 캡처 흐름: 「삭제할 노트북 선택하자」 → 그 작업을 이어서, 지울 것은 맥락으로 고르고, 첫 지우기 승인 카드에 입력창의 「그래」 → 지우고 끝까지', { skip: !up }, async () => {
  await clear()
  // (each check is kept and all are asserted at the end: run on the code before this change, the log shows every place it stops — research/)
  const problems = []
  const check = (ok, what) => { if (!ok) problems.push(what) }
  const tid = await room()
  const card = await stoppedTask(tid)
  deleterScript()
  // 「삭제할 노트북 선택하자」: the stopped task, as told (its closing words offered to go on once a notebook is picked)
  judged.resume.push({ p: { more0: 0.86, none: 0.1 } })
  // the pick-one question the task asks: the person's words and the work decide it — the untitled notebook with no sources
  judged.choose.push({ p: { o0: 0.84, o1: 0.06, ask: 0.1 } })
  const r0 = routerCalls.length
  const ack = await runTurn({ user, session, threadId: tid, text: '삭제할 노트북 선택하자' })
  observe('1 답', ack.content.text)
  check(ack.content.text === `'${T}' 작업을 말씀하신 대로 이어서 할게요.`, '1 답')
  // the deletion asks once — the first removal — on its card; which notebook is the context's to decide (no pick-one card)
  let approval = await until(async () => (await msgs(tid)).find((m) => m.kind === 'choice' && m.content.state === 'pending' && m.content.approval), 10000)
  const pickCards = (await msgs(tid)).filter((m) => m.kind === 'choice' && !m.content.approval)
  observe('1 보기 카드(지울 노트북을 묻는 것)', pickCards.map((m) => `${m.content.question} → ${m.content.state}`))
  check(pickCards.length === 0, '지울 노트북을 사람에게 묻는다(보기 카드)')
  if (!approval && pickCards.some((m) => m.content.state === 'pending')) {
    observe('1 보기 카드가 사람을 기다림', '시험이 첫 보기를 대신 골라 다음 자리까지 간다')
    await browser.answerWaiting(user.id, card, { option: 0 })
    approval = await waitingCard(tid)
  }
  observe('1 승인 카드', approval ? `${approval.content.question} (${approval.content.state})` : '없음')
  assert.ok(approval, '지우기는 처음 한 번 승인 카드로 묻는다')
  const c1 = await cardRow(card)
  observe('1 작업 카드의 고른 것', c1.content.chose || null)
  check(c1.content.chose?.label === '제목 없는 노트북 · 소스 0개', '작업 카드에 맥락으로 고른 것이 없다')
  // 「그래」 typed in the chat while the approval card waits: that card's approval
  judged.active.push({ when: (keys) => keys.includes('approve'), p: { approve: 0.9, decline: 0.02, steer: 0.04, replace: 0.02, other: 0.02 } })
  // (the question as it was before this change — no approve to pick: words for the task, as a judge reads 「그래」)
  judged.active.push({ when: (keys) => !keys.includes('approve'), p: { steer: 0.72, replace: 0.03, other: 0.25 } })
  const st = stages()
  const t0 = Date.now()
  const ok = await runTurn({ user, session, threadId: tid, text: '그래' })
  const ms = Date.now() - t0
  st.off()
  observe('2 답', ok.content.text)
  observe('2 앞단 단계', st.seen)
  observe('2 턴 시간 ms', String(ms))
  const after2 = await until(async () => { const c = await cardRow(approval.id); return c.content.state !== 'pending' && c }, 8000)
  observe('2 승인 카드 8초 뒤', after2 ? `${after2.content.state} ${after2.content.value || ''}` : 'pending — 아직 기다림')
  check(ok.content.text === `'${T}' 작업의 승인 카드에 「승인」으로 답했어요. 이어서 해요.`, '2 답')
  check(after2?.content?.state === 'answered' && after2.content.value === '승인' && after2.content.typed === true, '입력창의 「그래」가 승인 카드의 답이 되지 않는다')
  check(routerCalls.length === r0, '새 요청으로 라우터에 간다')
  if (!after2) {
    const t = await cardRow(card)
    observe('2 작업 카드', `${t.content.state} · ${t.content.need || ''} · 받은 지시: ${t.content.steered?.text || '-'}`)
    browser.cancel(user.id, card)
  } else {
    const end = await until(async () => { const c = await cardRow(card); return c.content.state === 'done' && c }, 30000)
    observe('3 작업 끝', end ? `${end.content.state} · ${end.content.summary}` : 'done 아님')
    check(!!end && /제목 없는 노트북」을 지우고/.test(end.content.summary), '작업이 끝까지 가지 않는다')
    check(!!end && end.content.did.some((d) => /삭제/.test(d.text)), '지우기를 하지 않았다')
  }
  // the person's 「그래」 is marked as words that went to that task (an agent that started the task is still handed it back: lib/agentBrowser.js)
  const said = (await msgs(tid)).find((m) => m.role === 'user' && m.content.text === '그래')
  check(said.content.toTask === card, '「그래」가 그 작업에 간 말로 표시되지 않는다')
  observe('문제', problems)
  assert.deepEqual(problems, [])
})

test('CO-I-02 입력창의 「아니, 지우지 마」 → 그 승인 카드의 거절, 지우지 않는다', { skip: !up }, async () => {
  await clear()
  const tid = await room()
  const card = await stoppedTask(tid)
  deleterScript()
  judged.resume.push({ p: { more0: 0.86, none: 0.1 } })
  judged.choose.push({ p: { o0: 0.84, o1: 0.06, ask: 0.1 } })
  await runTurn({ user, session, threadId: tid, text: '지울 노트북 골라서 정리해' })
  const approval = await waitingCard(tid)
  assert.ok(approval)
  judged.active.push({ when: (keys) => keys.includes('decline'), p: { approve: 0.02, decline: 0.9, steer: 0.04, replace: 0.02, other: 0.02 } })
  const no = await runTurn({ user, session, threadId: tid, text: '아니, 지우지 마' })
  observe('답', no.content.text)
  assert.equal(no.content.text, `'${T}' 작업의 승인 카드에 「취소」로 답했어요. 하지 않아요.`)
  const end = await until(async () => { const c = await cardRow(card); return c.content.state === 'done' && c }, 30000)
  assert.match(end.content.summary, /지우지 않았어요/)
  assert.equal((await cardRow(approval.id)).content.value, '취소')
})

test('CO-I-03 결제가 될 수 있는 작업의 승인 카드: 입력창의 말은 승인이 되지 않고, 카드에서 눌러 달라고 답한다', { skip: !up }, async () => {
  await clear()
  const tid = await room()
  // a goal that asks to buy: its approvals may be a payment
  const goal = 'NotebookLM 플러스 구독 결제하기'
  const url = `${site.url}/notebooks?names=${encodeURIComponent('제목 없는 노트북')}`
  scripts[goal] = { i: 0, moves: [(b) => ['click', { i: lastPage(b).els.find((e) => e.text === 'more_vert').i }], ['approve', { summary: '노트북 플러스(월 9,900원)를 결제할까요?' }], (b) => ['finish', { summary: /approved/.test(lastTool(b)) ? '결제했어요.' : '결제하지 않았어요.' }]] }
  const [m] = await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','task',$2) returning id`, [tid, JSON.stringify({ title: '플러스 구독', goal, url, startUrl: url, state: 'needs_review', need: 'other', summary: '결제 전에 멈췄어요.', did: [{ text: '요금제 열기' }], notes: [] })])
  judged.resume.push({ p: { only0: 0.88, none: 0.1 } })
  await runTurn({ user, session, threadId: tid, text: '이어서 해' })
  const approval = await waitingCard(tid)
  assert.ok(approval)
  const keys0 = judgeCalls.length
  judged.active.push({ p: { steer: 0.8, replace: 0.05, other: 0.15 } })
  const r = await runTurn({ user, session, threadId: tid, text: '그래' })
  const asked = judgeCalls.slice(keys0).find((c) => c.kind === 'active')
  observe('물은 보기', asked?.keys)
  assert.ok(!asked.keys.includes('approve'), '결제가 될 수 있는 카드에는 승인 보기가 없다')
  assert.equal(r.content.text, "'플러스 구독' 작업에 전했어요. 이 작업은 카드에서 누르는 답을 기다리고 있어요 — 작업 카드에서 눌러 주세요.")
  await sleep(1500)
  assert.equal((await cardRow(approval.id)).content.state, 'pending', '카드는 그대로 기다린다')
  browser.cancel(user.id, m.id)
})

test('CO-I-04 맥락이 정하지 않는 고르기(사람이 고르겠다고 함)는 예전처럼 보기 카드로 묻는다', { skip: !up }, async () => {
  await clear()
  const tid = await room()
  const card = await stoppedTask(tid)
  deleterScript()
  judged.resume.push({ p: { more0: 0.86, none: 0.1 } })
  judged.choose.push({ p: { o0: 0.3, o1: 0.2, ask: 0.5 } })
  await runTurn({ user, session, threadId: tid, text: '지울 노트북은 내가 고를게' })
  const pick = await until(async () => (await msgs(tid)).find((m) => m.kind === 'choice' && m.content.state === 'pending' && !m.content.approval), 30000)
  assert.ok(pick, '보기 카드')
  assert.equal(pick.content.question, '어느 노트북을 지울까요?')
  assert.equal((await cardRow(card)).content.chose ?? null, null)
  browser.cancel(user.id, card)
})

test('CO-P-01 측정: 기다리는 작업이 있는 프로젝트 방에서 답이 아닌 말 — 앞단 단계와 시간(판정마다 1.2 초)', { skip: !up }, async () => {
  await clear()
  const tid = await room()
  const card = await stoppedTask(tid)
  deleterScript()
  judged.resume.push({ p: { more0: 0.86, none: 0.1 } })
  judged.choose.push({ p: { o0: 0.84, o1: 0.06, ask: 0.1 } })
  await runTurn({ user, session, threadId: tid, text: '삭제할 노트북 선택하자' })
  // (the task waits on the person — its approval card, or, on the code before this change, the pick-one card)
  const waiting = await until(async () => (await msgs(tid)).find((m) => m.kind === 'choice' && m.content.state === 'pending'), 30000)
  assert.ok(waiting)
  judgeDelay.all = 1200
  const st = stages()
  const t0 = Date.now()
  const r = await runTurn({ user, session, threadId: tid, text: '오늘 날씨 어때?' })
  const ms = Date.now() - t0
  st.off()
  delete judgeDelay.all
  observe('답', r?.content?.text || '')
  observe('앞단 단계', st.seen)
  observe('턴 시간 ms', String(ms))
  const readingMs = (st.seen.find((x) => x.stage !== 'reading') || { ms }).ms
  observe('「요청을 읽는 중」 ms', String(readingMs))
  browser.cancel(user.id, card)
})
