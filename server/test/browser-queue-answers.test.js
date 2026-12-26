// 기다리는 브라우저 작업과 입력창의 말 · 줄 · 「마치고 해」 · 되풀이하는 일 · 짧은 결과 · 작업에 주는 지시 · 방 규칙 확인
// (2026-11-25 녹화 세 개, 프로젝트 방 「링크 슬라이드 팟캐스트」 — 「계속 이렇게 막히는 문제가 있어 … 여기서 마치고 해라 라고 했는데 마치기
// 전에 자꾸 다음 일을 하려고」 · 「이런거 필요없고 보고싶으면 볼 수 있겠으나」 · 「이걸 안하네요 … 끊김없이 이어져야 됩니다」).
// runTurn(lib/agent.js)부터 실제 Chromium 까지, 모델 없이:
//   · 판정은 가짜 판정 서버(PRO_JUDGE_URL) — 보기 키로 어떤 질문인지 알아보고 시험이 정한 확률을 돌려준다. 무엇을 물었는지도 본다
//   · 라우터 · 계획 · 브라우저 에이전트 · 규칙 받아 적기는 가짜 모델(fetch 가로채기), deepagents 는 빈 응답
//   · 사이트는 test/fixtures/notebooks.mjs(지어낸 노트북 목록 · 노트 사이트)
// 시험 사용자는 무작위 id(로그인 계정 아님), 끝나면 지움. DB 가 없으면 건너뜀.
//   BQ-I-01 기다리는 카드 + 입력창의 답 → 그 카드로(새 작업 없음, 라우터에 가지 않음), 보기와 맞으면 그 보기
//   BQ-I-02 답이 아닌 말 → 새 작업은 줄에 서고 카드가 세 갈래를 보여 줌(첫 단추 = 판정), 「뒤에 줄 서기」 · 「앞 작업 멈추고 이것부터」
//   BQ-I-03 카드의 「이 말을 앞 작업의 답으로」 → 그 말이 앞 작업으로 가고 새 작업은 시작하지 않음
//   BQ-I-04 「작업을 마치고 …」 → ① 멈춘 작업을 그 자리부터 새 한도로 → ② 다음 작업, 답이 순서를 말함
//   BQ-I-05 되풀이하는 삭제는 40번을 넘어 끝까지(진행 중 · N개 처리), 목록이 그대로인 되풀이는 「같은 화면에서 멈춤」
//   BQ-I-06 끝난 작업의 결과 메시지는 한두 줄, 한 일 · 긴 설명은 「자세히」 칸(did · detail)
//   BQ-I-07 기다리는 동안 준 지시(steer) → 그 작업으로, 기다림이 끊기고 다음 턴이 그 말을 읽음, 카드에 「받은 지시」
//   BQ-I-08 방금 끝난 작업이 제안한 다음 일을 시키는 말 → 원래 목표 · 입력 + 그 말로 새 작업 하나
//   BQ-I-09 규칙이 있는 방: 작업이 있을 때 규칙을 정하는 말은 0.85 에서만, 그래도 말없이 바꾸지 않고 확인 카드 — 「이번 작업에만」은 작업으로
//   BQ-R-15i 에이전트가 시작해 읽기만 하다 로그인 화면에서 끝난 작업에 「다시시도」: 다시 정해도 읽기만이면 그 작업을 다시 돌리지 않고 에이전트 턴으로
//            (그 작업을 시작한 대화로, 처음 요청과 앞선 시도의 기록을 붙여) — 내가 시작한 작업의 「다시시도」는 예전처럼 그 작업을 이어 간다(M-1203-07)
//   BQ-R-16i 로그인 때문이 아니게 멈춘 에이전트 작업(공개 페이지에서 사람이 멈춤)에 「이어서 해」 → 예전처럼 그 작업을 멈춘 자리부터 이어 간다 ·
//            로그인에서 멈춘 작업이 있는 방에서 「계획에 넣기」로 읽힌 말은 에이전트 턴을 시작하지 않는다(#205 독립 검토)
//   BQ-R-17i 입력창에서 「Claude Code · 내 PC」를 골라 둔 방에서도 멈춘 브라우저 작업에 「다시해봐」는 그 작업으로(change browser-stuck-handoff,
//            2026-12-14 녹화) — 같은 판정으로 한 번만 읽고(taskWordsOf → runTurn taskRead), 작업과 상관없는 말 · 「마치고 해」는 고른 CLI 로, 작업이
//            없는 방은 판정을 묻지도 않는다
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import http from 'node:http'
import { startNotebooks } from './fixtures/notebooks.mjs'
// (this test's made-up sites run on this machine: the server's browser may open them — lib/privateNet.js)
process.env.PRO_BROWSER_PRIVATE_ALLOW ??= '127.0.0.1,localhost'

// ---- the judge: scripted answers by what is asked (its option keys) ----
const judged = { active: [], resume: [], room: [], file: [], upload: [] }
const judgeDelay = {} // kind → ms the judge takes (BQ-R-11i)
const judgeCalls = []
const kindOf = (keys) => keys.includes('set_rule') ? 'room' : keys.includes('steer') && keys.includes('replace') ? 'active'
  : keys.includes('none') && keys.some((k) => /^(then|only|more)\d+$/.test(k)) ? 'resume' : keys.includes('none') && keys.some((k) => /^f\d+$/.test(k)) ? 'file'
    : keys.includes('named') && keys.includes('not') ? 'upload'
    : keys.includes('login_needed') ? 'wall' : keys.includes('idle') ? 'busy' : 'other'
const judgeServer = await new Promise((r) => {
  const s = http.createServer((req, res) => {
    if (!req.url.startsWith('/judge')) { req.resume(); res.writeHead(404); return res.end() }
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      const b = JSON.parse(raw)
      // (the ArtCraft question every turn asks once — lib/craftIntent.js: not this test's — something else, not counted)
      if (b.options.some((o) => o.key === 'soundcraft')) { res.writeHead(200, { 'Content-Type': 'application/json' }); return res.end(JSON.stringify({ probabilities: { other: 1 }, model: 'scripted' })) }
      const kind = kindOf(b.options.map((o) => o.key))
      const call = { ...b, kind, at: Date.now() }
      judgeCalls.push(call)
      const p = kind === 'wall' ? { ok: 1 } : kind === 'busy' ? { busy: 1 } : (judged[kind] || []).shift() || (kind === 'room' ? { other: 1 } : ['resume', 'file'].includes(kind) ? { none: 1 } : kind === 'active' ? { other: 1 } : kind === 'upload' ? { not: 1 } : { new: 1 })
      setTimeout(() => {
        call.doneAt = Date.now()
        res.writeHead(200, { 'Content-Type': 'application/json' })
        res.end(JSON.stringify({ probabilities: p, model: 'scripted' }))
      }, judgeDelay[kind] || 0)
    })
  })
  s.listen(0, '127.0.0.1', () => r(s))
})
// Never inherit a developer's account policy. BQ-R-14i installs its own approval rule.
const tenant = 'bq-test-' + crypto.randomUUID()
process.env.PRO_TENANT_ID = tenant
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_JUDGE_URL = `http://127.0.0.1:${judgeServer.address().port}/judge`
process.env.PRO_JUDGE_LLM = '0'
const skillsDir = fs.mkdtempSync(path.join(process.env.TMPDIR || '/tmp', 'bq-skills-'))
process.env.PRO_BROWSER_SKILLS_DIR = skillsDir
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const R = await import('../lib/roomRules.js')
const up = await q('select 1').then(() => true, () => false)

// ---- the scripted model ----
const realFetch = globalThis.fetch
const routes = [] // the router's browser_task arguments (null: DELEGATE)
const routerCalls = []
// the reading of which sites the person's words mean (lib/agentBrowser.js namedSites): what it was asked, and its answers in turn
const sitesCalls = [], sitesAnswers = []
const scripts = {} // goal (first line) → moves
const bodies = [] // the browser agent's requests
const titles = {} // goal (first line) → plan title
const actions = []
const json = (v) => new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } })
const answer = (message) => json({ choices: [{ message: { role: 'assistant', ...message }, finish_reason: 'stop' }] })
const call = (name, args) => answer({ content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
const goalOf = (body) => (/Goal: (.*)/.exec(String(body.messages?.[0]?.content || ''))?.[1] || '').trim()
// the agent service's requests (/chat/stream — what an agent turn was sent: BQ-R-15i)
const agentCalls = []
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.deepagentsUrl)) { if (u.endsWith('/chat/stream')) agentCalls.push(JSON.parse(opts.body || '{}')); return json([]) }
  if (u.startsWith(config.llm.baseUrl)) {
    const body = JSON.parse(opts.body)
    const sys = String(body.messages?.[0]?.content || '')
    if (/Break a web task/.test(sys)) {
      const g = String(body.messages[1].content).split('\n')[0]
      return answer({ content: JSON.stringify({ title: titles[g] || g.slice(0, 30), steps: ['하나', '둘'] }) })
    }
    if (/^Name the website\(s\) the person's own words ask/.test(sys)) { sitesCalls.push(body); return answer({ content: JSON.stringify(sitesAnswers.shift() || { sites: [], skills: [] }) }) }
    const names = (body.tools || []).map((t) => t.function.name)
    if (names.includes('browser_task')) {
      routerCalls.push(body)
      const a = routes.shift()
      return a ? call('browser_task', a) : answer({ content: 'DELEGATE' })
    }
    if (names.includes('finish')) {
      bodies.push(body)
      const g = goalOf(body)
      const s = scripts[g]
      if (!s) return call('finish', { summary: '끝.' })
      if (body.tool_choice?.function?.name === 'finish') return (s.closingDelay ? sleep(s.closingDelay) : Promise.resolve()).then(() => call('finish', { summary: s.closing || '끝났어요.' }))
      const move = s.moves[Math.min(s.i++, s.moves.length - 1)]
      if (move === 'hang') return new Promise(() => {})
      const [name, args] = typeof move === 'function' ? move(body) : move
      return call(name, args)
    }
    if (body.response_format && sys.includes(R.ruleActionPrompt('').split('\n')[0])) return answer({ content: JSON.stringify(actions.shift() || {}) })
    return answer({ content: 'DELEGATE' })
  }
  if (/\/servers$|\/bindings$/.test(u)) return json([])
  return realFetch(url, opts)
}
const { runTurn } = await import('../lib/agent.js')
const browser = await import('../lib/browser.js')
// (this file tests the line itself: one task at a time — PRO_BROWSER_PARALLEL=1; side by side is test/browser-parallel-tabs.test.js)
browser.PARALLEL.person = 1
const { PGPT_ROOT } = await import('../lib/paths.js')

// ---- helpers ----
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const until = async (fn, ms = 30000) => { const end = Date.now() + ms; for (;;) { const v = await fn(); if (v) return v; if (Date.now() > end) return v; await sleep(80) } }
const stamp = crypto.randomBytes(3).toString('hex')
const user = { id: crypto.randomUUID(), email: `pro-bq-${stamp}@uengine.org`, name: '시험' }
const session = { access_token: 'test-token' }
let site
const threads = []
async function thread(kind = 'project') {
  const [t] = kind === 'project' ? [await (await import('../lib/projectStore.js')).createProject({ userId: user.id, title: '링크 슬라이드 팟캐스트' })] : await q(`insert into pro_threads(user_id,kind,title) values ($1,$2,'링크 슬라이드 팟캐스트') returning id`, [user.id, kind])
  threads.push(t.id)
  return t.id
}
const msgs = (tid) => q('select id, role, kind, content, created_at from pro_messages where thread_id=$1 order by created_at', [tid])
const tasks = async (tid) => (await msgs(tid)).filter((m) => m.kind === 'task')
const cardOf = async (tid, title) => (await tasks(tid)).filter((m) => m.content.title === title).at(-1)
const lastPage = (b) => { const m = [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); return m ? JSON.parse(m.content.split('\n')[0]) : { els: [], text: '' } }
const lastUserText = (b) => [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{'))?.content || ''
const pick = (b, text) => { const el = lastPage(b).els.find((e) => e.text === text); if (!el) throw new Error(`no element "${text}"`); return el.i }
const lastTool = (b) => String([...b.messages].reverse().find((m) => m.role === 'tool')?.content || '')
const Q = '기존 노트북 중 어느 것에 만들까요? 목록에 없으면 아까 쓰던 소스를 알려 주세요.'
const OPTS = ['AX 컨설팅 해설 1 · Capgemini', 'AX 컨설팅 해설 2 · Accenture']
// a task that asks a pick-one question on a card, then writes down the answer it got and finishes
function asker(goal, title) {
  titles[goal] = title
  scripts[goal] = { i: 0, moves: [['need_user', { reason: Q, options: OPTS }], (b) => ['note', { text: `받은 답: ${lastTool(b)}` }], ['finish', { summary: `${title}을(를) 마쳤어요.` }]] }
}
// the deletion rounds of the recording: the dialog's 「삭제」, else the menu's 「delete 삭제」, else a row's 「more_vert」, else finish
const deleter = (b) => {
  const els = lastPage(b).els
  const hit = (t) => els.find((e) => e.text === t)
  const e = hit('삭제') || hit('delete 삭제') || hit('more_vert')
  return e ? ['click', { i: e.i }] : ['finish', { summary: '제목 없는 노트북을 모두 삭제했어요.' }]
}
async function startAsker(tid, goal, title) {
  asker(goal, title)
  routes.push({ goal, start_url: `${site.url}/ask`, ack: '노트 사이트에서 할게요.' })
  await runTurn({ user, session, threadId: tid, text: `${title} 해 줘` })
  const card = await until(async () => { const c = await cardOf(tid, title); return c?.content.state === 'needs_input' && c })
  assert.ok(card, `${title} 카드가 입력을 기다린다`)
  const choice = await until(async () => (await msgs(tid)).find((m) => m.kind === 'choice' && m.content.taskId === card.id && m.content.state === 'pending'))
  assert.ok(choice, '보기 카드')
  return { card, choice }
}
const done = (tid, title, state = 'done') => until(async () => { const c = await cardOf(tid, title); return c?.content.state === state && c }, 60000)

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

test('BQ-I-01 기다리는 보기 카드에 입력창으로 「새로 만들어」 → 그 카드의 답(채팅으로 답함), 새 작업 없음 · 라우터에 가지 않음 — 보기와 맞는 말은 그 보기로', { skip: !up }, async () => {
  const tid = await thread()
  const { card, choice } = await startAsker(tid, 'NotebookLM 슬라이드 오디오 만들기', 'NotebookLM 슬라이드·오디오 오버뷰 생성')
  const r0 = routerCalls.length, j0 = judgeCalls.length
  judged.active.push({ o0: 0.02, o1: 0.03, answer: 0.88, steer: 0.03, replace: 0.02, other: 0.02 })
  const ack = await runTurn({ user, session, threadId: tid, text: '새로 만들어' })
  assert.equal(ack.content.text, "'NotebookLM 슬라이드·오디오 오버뷰 생성' 작업의 답으로 전했어요.")
  assert.equal(routerCalls.length, r0, '라우터에 가지 않는다')
  // what the judge read: the task, its question and options, and the words
  const jc = judgeCalls.slice(j0).find((c) => c.kind === 'active')
  assert.match(jc.state, /작업이 사람에게 물은 것: 기존 노트북 중 어느 것에/)
  assert.match(jc.state, /1\) AX 컨설팅 해설 1/)
  assert.match(jc.state, /사용자가 입력창에 쓴 말: 새로 만들어/)
  assert.deepEqual(jc.options.map((o) => o.key), ['o0', 'o1', 'answer', 'steer', 'replace', 'other'])
  const c = (await msgs(tid)).find((m) => m.id === choice.id)
  assert.equal(c.content.state, 'answered')
  assert.equal(c.content.value, '새로 만들어')
  assert.equal(c.content.typed, true)
  const end = await done(tid, card.content.title)
  assert.equal((await tasks(tid)).length, 1, '새 브라우저 작업을 만들지 않는다')
  assert.match(end.content.notes.join(' '), /answered in the chat instead of on the card: "새로 만들어"/)

  // the same with words that pick one of its options: the option itself
  const tid2 = await thread()
  const second = await startAsker(tid2, 'NotebookLM 두 번째 노트북', '두 번째 노트북에 만들기')
  judged.active.push({ o0: 0.03, o1: 0.85, answer: 0.06, steer: 0.02, replace: 0.02, other: 0.02 })
  await runTurn({ user, session, threadId: tid2, text: '액센츄어 걸로 해' })
  assert.equal((await msgs(tid2)).find((m) => m.id === second.choice.id).content.value, OPTS[1])
  const end2 = await done(tid2, second.card.content.title)
  assert.match(end2.content.notes.join(' '), /The user chose: AX 컨설팅 해설 2 · Accenture\./)
})

test('BQ-I-02 기다리는 작업 뒤의 새 작업은 말없이 줄 서지 않는다 — 카드에 앞 작업이 물은 것과 세 갈래(첫 단추 = 판정), 「뒤에 줄 서기」 · 「앞 작업 멈추고 이것부터」', { skip: !up }, async () => {
  const tid = await thread()
  const { card: a } = await startAsker(tid, '노트북 고르기 작업', '노트북 고르기')
  judged.active.push({ o0: 0.02, o1: 0.02, answer: 0.06, steer: 0.05, replace: 0.1, other: 0.75 })
  const goal = '노트 사이트 첫 화면 열고 제목 적기'
  titles[goal] = '노트 사이트 제목 적기'
  scripts[goal] = { i: 0, moves: [(b) => ['note', { text: lastPage(b).title }], ['finish', { summary: '제목을 적었어요.' }]] }
  routes.push({ goal, start_url: `${site.url}/ask`, ack: '노트 사이트를 열게요.' })
  await runTurn({ user, session, threadId: tid, text: '노트 사이트 제목도 적어 줘' })
  const b = await until(async () => { const c = await cardOf(tid, '노트 사이트 제목 적기'); return c?.content.state === 'queued' && c.content.offer && c })
  assert.ok(b, '줄에 선 카드')
  assert.deepEqual(b.content.offer, { default: 'after' })
  assert.equal(b.content.blocked.title, '노트북 고르기')
  assert.equal(b.content.blocked.question, Q)
  assert.match(b.content.reason, /앞 작업 '노트북 고르기'이\(가\) 입력을 기다리고 있어요/)
  assert.ok(!(await msgs(tid)).some((m) => m.kind === 'text' && /한 번에 한 작업만/.test(m.content.text)), '따로 채팅 줄 없음')
  // 「앞 작업 뒤에 줄 세우기」: it stays in line, the card stops offering
  assert.deepEqual(await browser.queueAction(user.id, b.id, 'after'), { ok: true })
  assert.equal((await cardOf(tid, '노트 사이트 제목 적기')).content.offer, null)
  // 「앞 작업 멈추고 이것부터」: the one ahead stops (saying why), this one runs
  assert.deepEqual(await browser.queueAction(user.id, b.id, 'first'), { ok: true })
  const stopped = await done(tid, a.content.title, 'cancelled')
  assert.match(stopped.content.summary, /'노트 사이트 제목 적기'부터 하려고 멈췄어요/)
  const ran = await done(tid, '노트 사이트 제목 적기')
  assert.deepEqual(ran.content.notes, ['노트 사이트'])
})

test('BQ-I-03 카드의 「이 말을 앞 작업의 답으로」 → 그 말이 앞 작업의 답이 되고, 새 작업은 시작하지 않는다(첫 단추가 그것이었다)', { skip: !up }, async () => {
  const tid = await thread()
  const { card: a, choice } = await startAsker(tid, '노트북 정하기 작업', '노트북 정하기')
  // the judge leans to an answer but not surely (0.62): nothing is delivered by itself, the card offers it first
  judged.active.push({ o0: 0.01, o1: 0.01, answer: 0.6, steer: 0.02, replace: 0.06, other: 0.3 })
  const goal = '새 노트북을 만든다'
  titles[goal] = '새 노트북 만들기'
  scripts[goal] = { i: 0, moves: [['finish', { summary: '시작되면 안 됨' }]] }
  routes.push({ goal, start_url: `${site.url}/ask`, ack: '새로 만들게요.' })
  await runTurn({ user, session, threadId: tid, text: '그냥 새 노트북으로' })
  const c = await until(async () => { const x = await cardOf(tid, '새 노트북 만들기'); return x?.content.state === 'queued' && x.content.offer && x })
  assert.deepEqual(c.content.offer, { default: 'answer' })
  assert.deepEqual(await browser.queueAction(user.id, c.id, 'answer'), { ok: true })
  const gone = await done(tid, '새 노트북 만들기', 'cancelled')
  assert.equal(gone.content.summary, "이 말은 앞 작업 '노트북 정하기'의 답으로 보냈어요.")
  assert.equal(scripts[goal].i, 0, '새 작업은 브라우저를 쓰지 않았다')
  assert.equal((await msgs(tid)).find((m) => m.id === choice.id).content.value, '그냥 새 노트북으로')
  const end = await done(tid, a.content.title)
  assert.match(end.content.notes.join(' '), /"그냥 새 노트북으로"/)
})

test('BQ-I-04 「작업을 마치고 아까 … 진행해」 → ① 멈춘 삭제를 그 자리부터 새 한도로 마저 끝내고 → ② 다음 작업, 답이 순서를 말한다', { skip: !up }, async () => {
  const tid = await thread()
  // the deletion, stopped part way by the person (one notebook gone)
  const del = "NotebookLM '제목없음' 노트북 모두 삭제"
  titles[del] = del
  scripts[del] = { i: 0, moves: [deleter, deleter, deleter, 'hang'] }
  const first = browser.runBrowserTask({ userId: user.id, threadId: tid, goal: del, startUrl: `${site.url}/notebooks?n=4`, own: true })
  const card = await until(async () => { const c = await cardOf(tid, del); return c && scripts[del].i >= 4 && c })
  browser.cancel(user.id, card.id)
  assert.equal((await first).state, 'cancelled')
  const stopped = await cardOf(tid, del)
  assert.equal(stopped.content.did.length, 3, '한 일은 카드에 남는다(이어서 할 때 쓴다)')
  // now: finish that, then the NotebookLM work
  scripts[del] = { i: 0, moves: [deleter] }
  const nb = 'NotebookLM 슬라이드·오디오 오버뷰 이어서 완료'
  titles[nb] = '슬라이드·오디오 오버뷰 완료'
  scripts[nb] = { i: 0, moves: [['note', { text: '슬라이드 시작' }], ['finish', { summary: '만들었어요.' }]] }
  const mark = bodies.length
  judged.resume.push({ then0: 0.91, only0: 0.04, more0: 0.02, none: 0.03 })
  routes.push({ goal: nb, skill: '', start_url: `${site.url}/ask`, ack: '네, 제목없음 노트북 삭제 작업이 끝나면 아까 하던 노트북LM 슬라이드·오디오 생성을 이어서 진행할게요.' })
  const j0 = judgeCalls.length
  const ack = await runTurn({ user, session, threadId: tid, text: '작업을 마치고 아까 노트북 엘엠 만들던거 진행해.' })
  assert.equal(ack.content.text, `① '${del}' 마저 끝내고 → ② '${nb}' 시작할게요.`)
  const jc = judgeCalls.slice(j0).find((c) => c.kind === 'resume')
  assert.match(jc.state, /NotebookLM '제목없음' 노트북 모두 삭제」 — 사람이 멈춤/)
  assert.match(jc.state, /마지막 동작: 'more_vert' 누르기, 'delete 삭제' 누르기, '삭제' 누르기/)
  // ② waits behind ①, saying so
  const second = await until(async () => { const c = await cardOf(tid, '슬라이드·오디오 오버뷰 완료'); return c?.content.state === 'queued' && c })
  assert.deepEqual(second.content.order, { n: 2, after: del })
  assert.match(second.content.reason, /① 'NotebookLM '제목없음' 노트북 모두 삭제'을\(를\) 마저 끝내면 이어서 시작해요/)
  // ① is the same card, again, and finishes the list
  const a = await done(tid, del)
  assert.equal(a.id, card.id, '같은 카드가 다시 돈다')
  assert.match(a.content.summary, /모두 삭제했어요/)
  const resumedBody = bodies.find((b) => goalOf(b) === del && b.messages.some((m) => typeof m.content === 'string' && m.content.startsWith('This task was stopped before it was finished')))
  assert.ok(resumedBody, '멈춘 자리와 한 일을 알고 이어서 한다')
  assert.match(resumedBody.messages.find((m) => typeof m.content === 'string' && m.content.startsWith('This task was stopped')).content, /'more_vert' 누르기/)
  await done(tid, '슬라이드·오디오 오버뷰 완료')
  // the model's turns in order: every one of ① before the first of ②
  const seq = bodies.slice(mark).map(goalOf)
  assert.ok(seq.lastIndexOf(del) < seq.indexOf(nb), seq.join(' · '))
  const order = (await tasks(tid)).map((t) => t.content.title)
  assert.deepEqual(order, [del, '슬라이드·오디오 오버뷰 완료'])
})

test('BQ-I-05 되풀이하는 삭제는 동작 40번을 넘어 끝까지 간다(「진행 중 · N개 처리」) — 목록이 그대로인 되풀이는 그대로 「같은 화면에서 멈춤」', { skip: !up }, async () => {
  const tid = await thread()
  const goal = '제목 없는 노트북 16개 모두 삭제'
  titles[goal] = goal
  scripts[goal] = { i: 0, moves: [deleter] }
  const seen = new Set()
  const watch = setInterval(async () => { const c = await cardOf(tid, goal).catch(() => null); if (c?.content.need) seen.add(c.content.need); if (c?.content.progress?.count) seen.add(`n${c.content.progress.count}`) }, 150)
  const r = await browser.runBrowserTask({ userId: user.id, threadId: tid, goal, startUrl: `${site.url}/notebooks?n=16`, own: true })
  clearInterval(watch)
  assert.equal(r.state, 'done', r.summary)
  assert.ok(r.stats.turns > 40, `${r.stats.turns} 턴`)
  assert.ok(r.stats.extended >= 1, '한도가 늘었다')
  const c = await cardOf(tid, goal)
  assert.equal(c.content.state, 'done')
  assert.ok(c.content.progress.count >= 14, JSON.stringify(c.content.progress))
  assert.ok(![...seen].some((x) => ['stuck', 'limit'].includes(x)), `멈춤이 없었다: ${[...seen]}`)
  assert.ok([...seen].some((x) => /^n\d+$/.test(x)), '돌 때 처리한 수를 보였다')
  // the same rounds on a list that never changes: stuck, as before
  const stuck = '삭제가 안 되는 목록'
  titles[stuck] = stuck
  scripts[stuck] = { i: 0, moves: [deleter] }
  const run = browser.runBrowserTask({ userId: user.id, threadId: tid, goal: stuck, startUrl: `${site.url}/notebooks?n=5&broken=1`, own: true })
  const s = await until(async () => { const x = await cardOf(tid, stuck); return x?.content.state === 'needs_input' && x })
  assert.equal(s.content.need, 'stuck')
  assert.match(s.content.reason, /같은 화면으로 돌아와 같은 동작을 세 번 되풀이해 멈췄어요/)
  assert.ok(scripts[stuck].i <= 12, `${scripts[stuck].i}번 움직이고서야 멈췄다`)
  browser.cancel(user.id, s.id)
  assert.equal((await run).state, 'cancelled')
})

test('BQ-I-06 끝난 작업의 결과 메시지는 한두 줄 — 한 일과 긴 설명은 「자세히」(did · detail), 에이전트가 다시 읽는 글에는 클릭 기록이 없다', { skip: !up }, async () => {
  const tid = await thread()
  const goal = 'Medium 글로 새 노트북 만들기'
  titles[goal] = 'NotebookLM 새 노트북 생성 및 소스 추가'
  const summary = '새 노트북은 만들었지만, Medium 글은 소스로 들어가지 않았습니다. 사이트가 가져오기를 막아 소스 0개로 남았어요. 글 본문을 복사해 텍스트 소스로 넣거나 PDF로 저장해 올리면 추가할 수 있습니다. 원하시면 그 방식으로 이어서 해 드릴게요.'
  scripts[goal] = { i: 0, moves: [(b) => ['click', { i: pick(b, '새 노트북') }], ['scroll', { dy: 300 }], ['note', { text: '노트북 만듦' }], ['finish', { summary }]] }
  routes.push({ goal, start_url: `${site.url}/ask`, ack: '노트 사이트에서 할게요.' })
  await runTurn({ user, session, threadId: tid, text: '이 글로 노트북 만들어 줘 https://blocked.example/agentic' })
  const msg = await until(async () => (await msgs(tid)).find((m) => m.kind === 'text' && m.role === 'agent' && m.content.taskId), 60000)
  assert.equal(msg.content.text, '새 노트북은 만들었지만, Medium 글은 소스로 들어가지 않았습니다.\n원하시면 그 방식으로 이어서 해 드릴게요.')
  assert.doesNotMatch(msg.content.text, /실제로 한 일|누르기/)
  assert.deepEqual(msg.content.did.map((d) => d.text), ["'새 노트북' 누르기", '화면 내리기'])
  assert.equal(msg.content.detail, summary)
  const card = await cardOf(tid, 'NotebookLM 새 노트북 생성 및 소스 추가')
  assert.equal(card.content.summary, msg.content.text, '카드의 결과도 짧다')
  assert.equal(card.content.did.length, 2)
})

test('BQ-I-07 기다리는 동안 준 지시(steer) → 그 작업으로: 2분 기다림이 바로 끊기고 다음 턴이 그 말을 읽으며, 카드에 「받은 지시」', { skip: !up }, async () => {
  const tid = await thread()
  const goal = 'Medium 글을 소스로 넣기'
  titles[goal] = 'NotebookLM 새 노트북 생성 및 소스 추가'
  let heard = ''
  scripts[goal] = { i: 0, moves: [['wait_for_page', { minutes: 2, gone_text: '노트 사이트' }], (b) => { heard = lastUserText(b); return ['note', { text: '지시를 받음' }] }, ['finish', { summary: '지시대로 했어요.' }]] }
  routes.push({ goal, start_url: `${site.url}/ask`, ack: '할게요.' })
  await runTurn({ user, session, threadId: tid, text: '이 글을 소스로 넣어 줘' })
  await until(async () => scripts[goal].i >= 1 && browser.activeIn(user.id, tid))
  await sleep(600)
  const said = '미디엄은 접근 권한 문제가 있으니, 내 계정으로 접근해서 인쇄시킨 후, pdf 등으로 만든후에 노트북엘엠에 넣어야 해.'
  judged.active.push({ steer: 0.86, replace: 0.04, other: 0.1 })
  const t0 = Date.now()
  const ack = await runTurn({ user, session, threadId: tid, text: said })
  assert.equal(ack.content.text, "'NotebookLM 새 노트북 생성 및 소스 추가' 작업에 그대로 전했어요. 그 말대로 이어서 해요.")
  const card = await until(async () => (await cardOf(tid, 'NotebookLM 새 노트북 생성 및 소스 추가'))?.content.steered && await cardOf(tid, 'NotebookLM 새 노트북 생성 및 소스 추가'))
  assert.equal(card.content.steered.text, said)
  const end = await done(tid, 'NotebookLM 새 노트북 생성 및 소스 추가')
  assert.ok(Date.now() - t0 < 20000, '2분을 다 기다리지 않았다')
  assert.match(heard, /The person said in the chat while you were working/)
  assert.ok(heard.includes(said))
  assert.equal(end.content.steered, null, '끝나면 줄은 지운다')
})

test('BQ-I-08 방금 끝난 작업이 제안한 다음 일 → 원래 목표 · 입력 · 페이지에 그 말을 더한 새 작업 하나(방 규칙으로 받아 적지 않음)', { skip: !up }, async () => {
  const tid = await thread()
  const goal = 'https://blocked.example/agentic 글로 노트북 만들기'
  titles[goal] = '노트북 만들기(Medium)'
  scripts[goal] = { i: 0, moves: [(b) => ['click', { i: pick(b, '새 노트북') }], ['finish', { summary: '새 노트북은 만들었지만 Medium 글은 소스로 들어가지 않았어요. 원하시면 PDF 로 저장해 올리는 방식으로 이어서 해 드릴게요.' }]] }
  routes.push({ goal, start_url: `${site.url}/ask`, ack: '할게요.' })
  await runTurn({ user, session, threadId: tid, text: goal })
  const a = await done(tid, '노트북 만들기(Medium)')
  await until(async () => (await msgs(tid)).some((m) => m.content?.taskId === a.id))
  const said = '미디엄은 접근 권한 문제가 있으니 인쇄해서 pdf 로 만든 후에 넣어'
  const cont = `${goal}\n\n이어서 할 일: ${said}`
  titles[goal] = '노트북에 PDF 넣기'
  let context = ''
  scripts[goal] = { i: 0, moves: [(b) => { context = b.messages.map((m) => (typeof m.content === 'string' ? m.content : '')).join('\n'); return ['note', { text: 'ok' }] }, ['finish', { summary: 'PDF 로 넣었어요.' }]] }
  judged.resume.push({ more0: 0.9, none: 0.1 })
  const j0 = judgeCalls.length
  const r0 = routerCalls.length
  const ack = await runTurn({ user, session, threadId: tid, text: said })
  assert.equal(ack.content.text, "'노트북 만들기(Medium)' 작업을 말씀하신 대로 이어서 할게요.")
  const jc = judgeCalls.slice(j0).find((c) => c.kind === 'resume')
  assert.match(jc.state, /끝맺은 말: 원하시면 PDF 로 저장해 올리는 방식으로 이어서 해 드릴게요\./)
  assert.ok(!judgeCalls.slice(j0).some((c) => c.kind === 'room'), '방 판정까지 가지 않는다')
  assert.equal(routerCalls.length, r0)
  const b = await done(tid, '노트북에 PDF 넣기')
  assert.notEqual(b.id, a.id, '새 작업 하나')
  assert.equal(b.content.from, a.id)
  assert.equal(b.content.goal, cont)
  assert.match(context, /This continues an earlier browser task \("노트북 만들기\(Medium\)"\)/)
  assert.match(context, /The person's new instruction for it: 미디엄은/)
  assert.match(context, /The page it was on last: http:\/\/127\.0\.0\.1:\d+\/ask/)
  assert.equal(await R.ruleOf(user.id, tid), null, '규칙이 생기지 않았다')
})

test('BQ-I-09 규칙이 있는 방: 작업이 있으면 규칙을 정하는 말은 0.85 에서만, 그래도 말없이 바꾸지 않고 「규칙을 바꿀까요?」 — 「이번 작업에만 적용」은 작업으로, 「바꾸기」는 새 규칙', { skip: !up }, async () => {
  const tid = await thread()
  await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','text',$2)`, [tid, { text: '알겠습니다.', roomRule: { said: '링크는 슬라이드 팟캐스트로', action: '이 링크로 노트북 LM 의 슬라이드와 팟캐스트를 만든다', skill: '', runs: 3 } }])
  const goal = '노트북에 소스 넣기'
  titles[goal] = goal
  scripts[goal] = { i: 0, moves: [['note', { text: '소스 0개' }], ['finish', { summary: '소스가 들어가지 않았어요. 원하시면 다른 방식으로 이어서 해 드릴게요.' }]] }
  await browser.runBrowserTask({ userId: user.id, threadId: tid, goal, startUrl: `${site.url}/ask`, own: true })
  const said = '미디엄은 접근 권한 문제가 있으니 pdf 로 만든 후에 넣어야 해'
  // 0.8 while a task just ended here: below the 0.85 the rule needs then — not a rule (the usual path, DELEGATE)
  judged.room.push({ set_rule: 0.8, run_rule: 0.05, steer: 0.1, other: 0.05 })
  let j0 = judgeCalls.length
  await runTurn({ user, session, threadId: tid, text: said })
  const rc = judgeCalls.slice(j0).find((c) => c.kind === 'room')
  // (a project room is read with its plan: 계획에 넣기 is offered too — lib/projectNote.js)
  assert.deepEqual(rc.options.map((o) => o.key), ['set_rule', 'plan', 'milestone', 'run_rule', 'steer', 'other'])
  assert.match(rc.state, /최근에 끝났거나 멈춘 브라우저 작업:\n1\. 「노트북에 소스 넣기」 — 끝남/)
  assert.match(rc.state, /끝맺은 말: 원하시면 다른 방식으로 이어서 해 드릴게요\./)
  assert.equal((await R.ruleOf(user.id, tid)).action, '이 링크로 노트북 LM 의 슬라이드와 팟캐스트를 만든다')
  // 0.9: a rule — but the room has one: asked, never replaced silently
  judged.room.push({ set_rule: 0.9, run_rule: 0.02, steer: 0.05, other: 0.03 })
  actions.push({ action: '이 링크는 PDF 로 저장해 노트북 LM 에 넣는다', skill: '' })
  const ask = await runTurn({ user, session, threadId: tid, text: said })
  assert.deepEqual(ask.content.ruleConfirm, { said, now: '이 링크로 노트북 LM 의 슬라이드와 팟캐스트를 만든다', next: '이 링크는 PDF 로 저장해 노트북 LM 에 넣는다', skill: '', state: 'pending' })
  assert.equal(ask.content.text, '규칙을 바꿀까요?\n지금: 이 링크로 노트북 LM 의 슬라이드와 팟캐스트를 만든다\n새: 이 링크는 PDF 로 저장해 노트북 LM 에 넣는다')
  assert.equal((await R.ruleOf(user.id, tid)).action, '이 링크로 노트북 LM 의 슬라이드와 팟캐스트를 만든다', '아직 그대로')
  // 「이번 작업에만 적용」: the rule stays, the words go to the task that just ended (it carries on with them)
  const { onceTurn } = await import('../lib/agent.js')
  const settled = await R.settleRuleConfirm(user.id, ask.id, 'once')
  assert.equal(settled.message.content.ruleConfirm.state, 'once')
  scripts[`${goal}`] = { i: 0, moves: [['note', { text: 'pdf' }], ['finish', { summary: 'PDF 로 넣었어요.' }]] }
  const once = await onceTurn({ user, session, threadId: tid, text: settled.said })
  assert.equal(once.content.text, "'노트북에 소스 넣기' 작업을 말씀하신 대로 이어서 할게요.")
  await until(async () => (await tasks(tid)).length === 2 && (await tasks(tid))[1].content.state === 'done', 30000)
  assert.equal((await tasks(tid))[1].content.goal, `${goal}\n\n이어서 할 일: ${said}`)
  assert.equal((await R.ruleOf(user.id, tid)).action, '이 링크로 노트북 LM 의 슬라이드와 팟캐스트를 만든다')
  assert.equal((await R.settleRuleConfirm(user.id, ask.id, 'replace')).already, true, '한 번 고른 카드는 다시 고르지 않는다')
  // 「바꾸기」: that card holds the new rule
  judged.room.push({ set_rule: 0.95, other: 0.05 })
  actions.push({ action: '이 링크는 PDF 로 저장해 노트북 LM 에 넣는다', skill: '' })
  j0 = judgeCalls.length
  const ask2 = await runTurn({ user, session, threadId: tid, text: '앞으로 이 방 링크는 PDF 로 저장해서 노트북에 넣어' })
  assert.equal(ask2.content.ruleConfirm.state, 'pending')
  await R.settleRuleConfirm(user.id, ask2.id, 'replace')
  assert.equal((await R.ruleOf(user.id, tid)).action, '이 링크는 PDF 로 저장해 노트북 LM 에 넣는다')
})

test('BQ-I-10 웹사이트 소스가 「소스 0개」에 머무는 사이트: 글을 열어 PDF 로 저장(save_pdf)하고 「파일 업로드」로 넣는다 — 진짜 Chromium 의 인쇄 · 파일 선택', { skip: !up }, async () => {
  const tid = await thread()
  const goal = 'blocked.example 글을 NotebookLM 소스로 넣기'
  titles[goal] = goal
  const byType = (b, type) => lastPage(b).els.find((e) => e.type === type)?.i
  scripts[goal] = { i: 0, moves: [
    (b) => ['click', { i: pick(b, '웹사이트') }],
    (b) => ['type', { i: pick(b, 'URL 붙여넣기'), text: `${site.url}/article?host=blocked` }],
    (b) => ['click', { i: pick(b, '삽입') }],
    ['wait_for_page', { minutes: 0.05, gone_text: '소스 0개' }],
    ['goto', { url: `${site.url}/article` }],
    ['save_pdf', { name: 'Agentic AI in practice' }],
    ['goto', { url: `${site.url}/nb` }],
    (b) => ['click', { i: pick(b, '파일 업로드') }],
    (b) => ['attach_file', { i: byType(b, 'file'), name: 'Agentic AI in practice.pdf' }],
    ['wait_for_page', { minutes: 0.2, until_text: '소스 1개' }],
    (b) => ['note', { text: lastPage(b).text.split('\n').find((l) => l.startsWith('소스')) }],
    ['finish', { summary: 'Medium 글을 PDF 로 저장해 소스로 넣었어요.' }],
  ] }
  // the PDF this task printed is one of its own files: with the person there it goes up without a card (2026-11-29 — lib/browserApprovals.js)
  const r = await browser.runBrowserTask({ userId: user.id, threadId: tid, goal, startUrl: `${site.url}/nb`, own: true })
  assert.equal(r.state, 'done', r.summary)
  assert.ok(!(await msgs(tid)).some((m) => m.kind === 'choice' && m.content.upload), '올리기 카드는 없다')
  assert.ok(bodies.some((b) => goalOf(b) === goal && /still waiting after/.test(lastTool(b))), '웹사이트 소스는 들어가지 않았다')
  assert.equal(r.notes.at(-1), '소스 1개: Agentic AI in practice.pdf')
  const file = (await msgs(tid)).find((m) => m.kind === 'file' && m.content.type === 'application/pdf')
  assert.equal(file.content.name, 'Agentic AI in practice.pdf')
  // kept private: no address on the card, the bytes in the private bucket only
  assert.equal(file.content.url, undefined)
  assert.match(file.content.private.key, /^browser\//)
  const { bytes } = await import('../lib/privateStore.js')
  assert.ok((await bytes(file.content.private.key)).buf.subarray(0, 5).equals(Buffer.from('%PDF-')))
  const card = await cardOf(tid, goal)
  assert.ok(card.content.files.some((f) => f.name === 'Agentic AI in practice.pdf'), '카드가 이 작업의 파일로 기억한다')
  assert.deepEqual(card.content.did.map((d) => d.text).filter((t) => /PDF|저장|올리기/.test(t)), ['Agentic AI in practice.pdf 저장', 'Agentic AI in practice.pdf 올리기'])
})

// ---- the conversation's files (2026-11-25 production: 「AI 로 만든 문서나 대화창에 올려진 파일 내용을 브라우저 쪽으로 업로드를 못시키네」) ----
const PDF = Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n')
// a PDF the agent made in this room: in its workspace, and its file card in the chat
async function madePdf(tid, name, dir) {
  const rel = `/workspace/.bpmn/bq-${stamp}-${dir}/${name}`
  const host = path.join(PGPT_ROOT, 'services/deepagents/workspace', config.tenantId, rel.slice('/workspace/'.length))
  fs.mkdirSync(path.dirname(host), { recursive: true })
  fs.writeFileSync(host, PDF)
  made.push(path.dirname(host))
  await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','file',$2)`, [tid, { name, path: rel, size: PDF.length }])
}
const made = []
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }) })
const byType = (b, type) => lastPage(b).els.find((e) => e.type === type)?.i
const uploader = (goal, file, extra = []) => ({ i: 0, moves: [...extra, (b) => ['click', { i: pick(b, '파일 업로드') }], (b) => ['attach_file', { i: byType(b, 'file'), name: file }],
  ['wait_for_page', { minutes: 0.2, until_text: '소스 1개' }], (b) => ['note', { text: lastPage(b).text.split('\n').find((l) => l.startsWith('소스')) }], ['finish', { summary: '소스로 넣었어요.' }]] })

test('BQ-I-11 이 방에서 AI 가 만든 PDF 하나 → 「이 PDF로 NotebookLM 팟캐스트」: 묻지 않고 그 파일이 작업의 파일이 되어 사이트에 올라간다', { skip: !up }, async () => {
  const tid = await thread()
  const name = '통신망 장애 온톨로지·광선로 단선 진단 보고서.pdf'
  await madePdf(tid, name, 'one')
  const goal = 'NotebookLM 에 그 PDF 를 소스로 넣고 팟캐스트 만들기'
  titles[goal] = 'NotebookLM 팟캐스트'
  scripts[goal] = uploader(goal, name)
  routes.push({ goal, start_url: `${site.url}/nb`, ack: '네, NotebookLM 브라우저를 열어 PDF를 소스로 넣고 팟캐스트를 만들게요.' })
  judged.file.push({ f0: 0.93, none: 0.07 })
  const j0 = judgeCalls.length
  await runTurn({ user, session, threadId: tid, text: '이 PDF로 NotebookLM 팟캐스트 만들어 줘' })
  const c = await done(tid, 'NotebookLM 팟캐스트')
  // the upload of a file the person did not attach: one of this conversation's, found for the task — up without a card and without a
  // judgment of the person's words (2026-11-29 — lib/browserApprovals.js)
  assert.ok(!judgeCalls.slice(j0).some((x) => x.kind === 'upload'), '올리기 판정은 묻지 않는다')
  const fc = judgeCalls.slice(j0).find((x) => x.kind === 'file')
  assert.match(fc.options[0].label, /통신망 장애 온톨로지·광선로 단선 진단 보고서\.pdf · pdf · 1 KB · 이 방에서 AI 가 만든 파일/)
  assert.deepEqual(c.content.files.map((f) => f.name), [name])
  assert.equal(c.content.notes.at(-1), `소스 1개: ${name}`)
  assert.ok(!(await msgs(tid)).some((m) => m.kind === 'choice'), '하나뿐이면 묻지 않는다')
  assert.ok(bodies.some((b) => goalOf(b) === goal && /Files of this task \(give them to a site with attach_file\): 통신망/.test(b.messages[0].content)))
})

test('BQ-I-12 그럴듯한 PDF 가 둘이면 작업 안의 「파일 고르기」 카드 — 고른 파일이 올라가고, 맞는 것이 없으면 어디서 찾았는지 말한다(「이 작업에 첨부」라고 하지 않음)', { skip: !up }, async () => {
  const tid = await thread()
  await madePdf(tid, '온톨로지 보고서 1부.pdf', 'two-a')
  await madePdf(tid, '온톨로지 보고서 2부.pdf', 'two-b')
  const goal = 'NotebookLM 에 온톨로지 보고서를 소스로 넣기'
  titles[goal] = '보고서 소스 넣기'
  scripts[goal] = uploader(goal, '온톨로지 보고서 1부.pdf', [['pick_file', { want: '온톨로지 보고서 PDF' }]])
  judged.file.push({ f0: 0.45, f1: 0.45, none: 0.1 }) // at planning: none sure
  judged.file.push({ f0: 0.46, f1: 0.44, none: 0.1 }) // pick_file: still two — the person picks
  const run = browser.runBrowserTask({ userId: user.id, threadId: tid, goal, startUrl: `${site.url}/nb`, own: true })
  const choice = await until(async () => (await msgs(tid)).find((m) => m.kind === 'choice' && m.content.state === 'pending'))
  assert.equal(choice.content.question, '127.0.0.1에 올릴 파일 고르기 · 온톨로지 보고서 PDF', '고르는 카드가 올릴 곳을 말한다 — 고르면 그곳에 올려도 된다는 뜻')
  assert.deepEqual([...choice.content.options].sort(), ['온톨로지 보고서 1부.pdf', '온톨로지 보고서 2부.pdf'])
  browser.resume(user.id, 'The user chose: 온톨로지 보고서 1부.pdf. Continue with that choice.')
  assert.equal((await run).state, 'done')
  const c = await done(tid, '보고서 소스 넣기')
  assert.equal(c.content.notes.at(-1), '소스 1개: 온톨로지 보고서 1부.pdf')
  assert.ok(c.content.did.some((d) => d.text === '파일 고르기: 온톨로지 보고서 1부.pdf'))
  // nothing of this conversation fits: the agent hears where it looked, never "attach it to this task"
  const t2 = await thread()
  const g2 = '빈 방에서 PDF 올리기'
  titles[g2] = g2
  let heard = ''
  scripts[g2] = { i: 0, moves: [['pick_file', { want: 'PDF' }], (b) => { heard = lastTool(b); return ['attach_file', { i: 1, name: '없는 파일.pdf' }] }, (b) => { heard += `\n${lastTool(b)}`; return ['finish', { summary: '파일이 없어요.' }] }] }
  await browser.runBrowserTask({ userId: user.id, threadId: t2, goal: g2, startUrl: `${site.url}/nb`, own: true })
  assert.match(heard, /^none: no file of this conversation fits \(looked in the files posted in this chat, what the AI made in this room, the room's linked folder and files teammates shared\)/)
  assert.match(heard, /this task has no file yet — call pick_file with what file the work needs; never ask the person to attach a file to this task/)
  assert.doesNotMatch(heard, /no file was attached to this task/)
})

// ---- the independent review (2026-11-25): regressions that need the browser and the database (the rest: browser-queue-review.test.js) ----
test('BQ-R-01i 승인 카드를 기다리는 작업에 입력창으로 「응 결제해」 — 판정이 헷갈려도 답으로 넘기지 않고, 카드는 그대로, 승인은 카드를 눌러야', { skip: !up }, async () => {
  const tid = await thread()
  const goal = '가상 상품 결제 승인 받기'
  titles[goal] = goal
  scripts[goal] = { i: 0, moves: [['approve', { summary: '39,000원을 결제할까요?' }], (b) => ['note', { text: lastTool(b) }], ['finish', { summary: '끝.' }]] }
  const run = browser.runBrowserTask({ userId: user.id, threadId: tid, goal, startUrl: `${site.url}/ask`, own: true })
  const card = await until(async () => (await msgs(tid)).find((m) => m.kind === 'choice' && m.content.approval && m.content.state === 'pending'))
  assert.ok(card)
  const w = browser.waitingIn(user.id, tid)
  assert.equal(w.locked, true)
  // a confused judge: it even names an option it was not offered
  judged.active.push({ o0: 0.95, answer: 0.9, steer: 0.02, other: 0.03 })
  const j0 = judgeCalls.length
  await runTurn({ user, session, threadId: tid, text: '응 결제해' })
  assert.deepEqual(judgeCalls.slice(j0).find((c) => c.kind === 'active').options.map((o) => o.key), ['steer', 'replace', 'other'], '판정 보기에 답이 없다')
  assert.equal(await browser.answerWaiting(user.id, w.taskId, { text: '승인', option: 0 }), false, '직접 넘겨도 받지 않는다')
  assert.equal((await msgs(tid)).find((m) => m.id === card.id).content.state, 'pending', '카드는 그대로')
  assert.equal((await cardOf(tid, goal)).content.state, 'needs_input')
  // the card press approves
  browser.resume(user.id, 'The user chose: 승인. Continue with that choice.')
  const r = await run
  assert.equal(r.notes[0], 'the user approved: do it now')
})

test('BQ-R-02i 사람이 붙이지 않은 이 대화의 파일(작업이 찾은 것)은 사람이 있으면 카드 없이 올라간다(2026-11-29) — 이름으로 다른 파일을 가져오지는 않는다', { skip: !up }, async () => {
  const tid = await thread()
  const name = '내부 보고서.pdf'
  await madePdf(tid, name, 'r02')
  await madePdf(tid, '다른 방의 것 같은 파일.pdf', 'r02b')
  const goal = '노트북에 보고서 넣기'
  titles[goal] = goal
  let said = []
  scripts[goal] = { i: 0, moves: [
    // by a name it was never given: not one of this task's files
    (b) => ['click', { i: pick(b, '파일 업로드') }],
    (b) => ['attach_file', { i: byType(b, 'file'), name: '다른 방의 것 같은 파일.pdf' }],
    (b) => { said.push(lastTool(b)); return ['attach_file', { i: byType(b, 'file'), name }] },
    (b) => { said.push(lastTool(b)); return ['finish', { summary: '끝.' }] }] }
  judged.file.push({ f0: 0.05, f1: 0.9, none: 0.05 }) // at the start: the report (picked — not attached by the person)
  const r = await browser.runBrowserTask({ userId: user.id, threadId: tid, goal, startUrl: `${site.url}/nb`, own: true })
  assert.equal(r.state, 'done')
  // by a name it was never given: refused — only the files the existing rules resolved are the task's
  assert.match(said[0], /^error: no file named '다른 방의 것 같은 파일\.pdf' among this task's files \(내부 보고서\.pdf\)/)
  // the file it found among this conversation's: up without a card, and without asking the judge
  assert.equal(said[1], `attached ${name}`)
  assert.ok(!(await msgs(tid)).some((m) => m.kind === 'choice' && m.content.upload), '올리기 카드는 없다')
  assert.ok(!judgeCalls.some((c) => c.kind === 'upload' && c.state.includes(name)), '올리기 판정도 묻지 않는다')
  assert.match(r.pageText, /소스 1개/, '올라갔다')
})

test('BQ-R-05i 프로젝트 방의 「A 마치고 B」: 순서가 정해지면 방 판정은 묻지 않는다(규칙 · 지시로 새지 않음)', { skip: !up }, async () => {
  const tid = await thread()
  const del = '목록 지우기 R05'
  titles[del] = del
  scripts[del] = { i: 0, moves: [deleter, deleter, deleter, 'hang'] }
  const first = browser.runBrowserTask({ userId: user.id, threadId: tid, goal: del, startUrl: `${site.url}/notebooks?n=3`, own: true })
  const c = await until(async () => { const x = await cardOf(tid, del); return x && scripts[del].i >= 4 && x })
  browser.cancel(user.id, c.id)
  await first
  scripts[del] = { i: 0, moves: [deleter] }
  const nb = '다음 일 R05'
  titles[nb] = nb
  scripts[nb] = { i: 0, moves: [['note', { text: 'b' }], ['finish', { summary: '했어요.' }]] }
  judged.resume.push({ then0: 0.92, none: 0.08 })
  judged.room.push({ set_rule: 0.97, other: 0.03 }) // would have made it the room's rule
  routes.push({ goal: nb, start_url: `${site.url}/ask`, ack: '할게요.' })
  const j0 = judgeCalls.length
  const ack = await runTurn({ user, session, threadId: tid, text: '그거 마치고 앞으로 이 방 링크는 다 노트로 해 줘' })
  assert.equal(ack.content.text, `① '${del}' 마저 끝내고 → ② '${nb}' 시작할게요.`)
  assert.ok(!judgeCalls.slice(j0).some((x) => x.kind === 'room'), '방 판정에 묻지 않았다')
  judged.room.splice(0)
  await done(tid, nb)
  assert.equal(await R.ruleOf(user.id, tid), null)
})

test('BQ-R-07i 「규칙을 바꿀까요?」는 한 번만 — 동시에 눌러도 하나만, 다른 방에서는 안 되고, 오래된 카드의 「바꾸기」도 그 카드가 규칙이 된다', { skip: !up }, async () => {
  const tid = await thread(), other = await thread()
  const card = async (next) => (await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','text',$2) returning id`,
    [tid, { text: '규칙을 바꿀까요?', ruleConfirm: { said: next, now: '옛 규칙', next, skill: '', state: 'pending' } }]))[0].id
  const a = await card('카드 A 의 규칙'), b = await card('카드 B 의 규칙')
  // twice at once: one wins
  const both = await Promise.all([R.settleRuleConfirm(user.id, a, 'once', { threadId: tid }), R.settleRuleConfirm(user.id, a, 'replace', { threadId: tid })])
  assert.equal(both.filter((x) => !x.already).length, 1, JSON.stringify(both.map((x) => x.already)))
  // from another room: nothing
  assert.equal(await R.settleRuleConfirm(user.id, b, 'replace', { threadId: other }), null)
  // B replaces; then a newer rule comes; the older card C pressed later still becomes the rule
  await R.settleRuleConfirm(user.id, b, 'replace', { threadId: tid })
  const c = await card('카드 C 의 규칙')
  await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'agent','text',$2)`, [tid, { text: '새 규칙', roomRule: { said: 'x', action: '더 새 규칙', skill: '', runs: 0 } }])
  assert.equal((await R.ruleOf(user.id, tid)).action, '더 새 규칙')
  await R.settleRuleConfirm(user.id, c, 'replace', { threadId: tid })
  assert.equal((await R.ruleOf(user.id, tid)).action, '카드 C 의 규칙')
})

test('BQ-R-08i 답은 그 질문에만(질문 번호) — 그리고 턴이 끝나 마무리하는 작업에는 지시가 가지 않는다', { skip: !up }, async () => {
  const tid = await thread()
  const { card } = await startAsker(tid, '질문 번호 작업', '질문 번호')
  const w = browser.waitingIn(user.id, tid)
  assert.ok(w.seq >= 1)
  assert.equal(await browser.answerWaiting(user.id, card.id, { text: '늦게 온 말', seq: w.seq + 1 }), false, '다른 질문의 번호로는 답하지 않는다')
  assert.equal(await browser.answerWaiting(user.id, card.id, { text: '새로 만들어', seq: w.seq }), true)
  await done(tid, '질문 번호')
  // the closing call (its turns are over): nothing under way any more for the chat
  const goal = '마무리 중인 작업'
  titles[goal] = goal
  scripts[goal] = { i: 0, closingDelay: 1500, closing: '마쳤어요.', moves: [(b) => ['click', { i: pick(b, '새 노트북') }], ['finish', { summary: '' }]] }
  const run = browser.runBrowserTask({ userId: user.id, threadId: tid, goal, startUrl: `${site.url}/ask`, own: true })
  await until(() => scripts[goal].i >= 2)
  await sleep(300)
  assert.equal(browser.activeIn(user.id, tid), null, '마무리하는 작업은 진행 중이 아니다')
  const t = (await cardOf(tid, goal)).id
  assert.equal(await browser.steer(user.id, t, '이것도 해 줘'), false)
  assert.equal((await run).state, 'done')
})

test('BQ-R-11i 진행 중인 작업과 멈춘 작업이 있는 방: 두 판정은 함께 묻는다(차례로 기다리지 않음)', { skip: !up }, async () => {
  const tid = await thread()
  const stop = '멈출 작업 R11'
  titles[stop] = stop
  scripts[stop] = { i: 0, moves: [(b) => ['click', { i: pick(b, '새 노트북') }], 'hang'] }
  const first = browser.runBrowserTask({ userId: user.id, threadId: tid, goal: stop, startUrl: `${site.url}/ask`, own: true })
  const c = await until(async () => { const x = await cardOf(tid, stop); return x && scripts[stop].i >= 2 && x })
  browser.cancel(user.id, c.id)
  await first
  await startAsker(tid, '기다리는 작업 R11', '기다리는 작업')
  judgeDelay.active = 600
  judgeDelay.resume = 600
  const j0 = judgeCalls.length
  const t0 = Date.now()
  await runTurn({ user, session, threadId: tid, text: '날씨는 어때' })
  delete judgeDelay.active; delete judgeDelay.resume
  const a = judgeCalls.slice(j0).find((x) => x.kind === 'active'), r = judgeCalls.slice(j0).find((x) => x.kind === 'resume')
  assert.ok(a && r)
  assert.ok(Math.abs(a.at - r.at) < 300, `두 판정이 ${Math.abs(a.at - r.at)}ms 차이로 왔다`)
  // (both answered within 1150 ms of the turn's start — one after the other would take 1200 ms. Up to the answers, not the whole turn:
  // a project's turn also checks out and puts away its project folder now — openspec/changes/project-fork-thread)
  const ms = Math.max(a.doneAt, r.doneAt) - t0
  assert.ok(ms < 1150, `${ms}ms — 600ms 판정 둘을 차례로 기다리지 않았다`)
  browser.cancel(user.id, (await cardOf(tid, '기다리는 작업')).id)
})

test('BQ-R-12i 보기 카드를 기다리는 동안 취소하면 작업 카드는 「취소함」에 머문다(「진행 중」으로 돌아가지 않음)', { skip: !up }, async () => {
  const tid = await thread()
  const { card } = await startAsker(tid, '취소될 작업 R12', '취소될 작업')
  assert.ok(browser.cancel(user.id, card.id))
  await done(tid, '취소될 작업', 'cancelled')
  await sleep(1000)
  const c = await cardOf(tid, '취소될 작업')
  assert.equal(c.content.state, 'cancelled', JSON.stringify({ state: c.content.state }))
})

test('BQ-R-13i 앞단 계획(turn plan) 안에서: 기다리는 카드에 답한 말 · 「다시 시도」로 이어 가는 말은 그 자리에서 턴을 끝낸다(계획 카드가 「진행 중」에 남지 않음)', { skip: !up }, async () => {
  const { subscribe } = await import('../lib/bus.js')
  const seen = []
  const off = subscribe(user.id, { writableLength: 0, write: (line) => { const t = /^event: (.*)$/m.exec(line)?.[1]; const d = /^data: (.*)$/m.exec(line)?.[1]; if (t?.startsWith('turn.')) seen.push({ t, d: JSON.parse(d) }); return true } })
  try {
    const tid = await thread()
    const { card } = await startAsker(tid, '계획 안의 답 작업', '계획 안의 답')
    judged.active.push({ o0: 0.01, o1: 0.01, answer: 0.9, steer: 0.03, replace: 0.02, other: 0.03 })
    const n0 = seen.length
    const ack = await runTurn({ user, session, threadId: tid, text: '새로 만들어' })
    assert.equal(ack.content.answered, card.id)
    const ends = () => seen.slice(n0).filter((e) => e.t === 'turn.end' && e.d.threadId === tid)
    assert.equal((await until(() => ends().length && ends()))[0].d.state, 'done', '답한 턴이 끝났다')
    await done(tid, '계획 안의 답')
    // a stopped task, gone on with from the chat (「다시 시도해 줘: …」): that turn ends here too
    const del = '목록 지우기 R13'
    titles[del] = del
    scripts[del] = { i: 0, moves: [deleter, deleter, deleter, 'hang'] }
    const first = browser.runBrowserTask({ userId: user.id, threadId: tid, goal: del, startUrl: `${site.url}/notebooks?n=3`, own: true })
    const c = await until(async () => { const x = await cardOf(tid, del); return x && scripts[del].i >= 4 && x })
    browser.cancel(user.id, c.id)
    await first
    scripts[del] = { i: 0, moves: [deleter] }
    judged.resume.push({ only0: 0.9, none: 0.1 })
    const n1 = seen.length
    const again = await runTurn({ user, session, threadId: tid, text: `다시 시도해 줘: ${del}` })
    assert.equal(again.content.continued, c.id)
    const ends2 = () => seen.slice(n1).filter((e) => e.t === 'turn.end' && e.d.threadId === tid)
    assert.equal((await until(() => ends2().length && ends2()))[0].d.state, 'done')
    await done(tid, del)
  } finally { off() }
})

// 2026-12-02 운영(프로젝트 「링크 슬라이드 팟캐스트」): 사이트 판단이 오지 않아 읽기만 하던 에이전트 작업을 「다시해봐」가 이어 받았는데 사람이 말한
// 사이트가 하나도 없이 그 사람의 브라우저에서 일했다. 이제 처음 말과 이 말로 다시 읽어 정한다(lib/agent.js goOn → lib/agentBrowser.js carrySites).
test('BQ-R-14i 읽기만 하던 에이전트 작업에 「다시해봐」: 처음 말과 이 말로 사이트를 다시 읽고, 정해지면 그 사이트에서 내 계정으로 — 새 카드에 처음 말과 이 말', { skip: !up }, async (t) => {
  const G = await import('../lib/policy/guardrails.js')
  const BA = await import('../lib/browserApprovals.js')
  assert.equal(config.tenantId, tenant)
  await q('insert into pro_policies(tenant_id, id, spec, enabled) values ($1,$2,$3,true)',
    [tenant, G.ID.account, { ...G.catalogSpec(G.ID.account), decide: 'require_approval' }])
  BA._reset()
  t.after(async () => {
    await q('delete from pro_policies where tenant_id=$1 and id=$2', [tenant, G.ID.account])
    BA._reset()
  })
  const tid = await thread()
  const goal = '노트 사이트에서 오디오 만들기 R14'
  titles[goal] = '오디오 만들기 R14'
  scripts[goal] = { i: 0, moves: [['note', { text: '노트 목록을 봤다' }], ['finish', { summary: '읽기만 했어요.' }]] }
  const SAID = '노트 사이트 127.0.0.1 에서 오디오 만들어 줘'
  // the agent's task that only read (no reading of the person's words came then — lib/agentBrowser.js startTask)
  const first = await browser.runBrowserTask({ userId: user.id, threadId: tid, goal: `${goal}${browser.readOnlyNote()}`, startUrl: `${site.url}/notebooks?n=1`, unattended: true, byAgent: true, noVault: true,
    readOnlyWhy: "no reading of the person's words came", said: [SAID] })
  const a = await until(async () => (await tasks(tid)).find((m) => ['done', 'needs_review', 'failed'].includes(m.content.state)))
  assert.equal(a.content.state, 'done', JSON.stringify({ reason: a.content.reason, summary: a.content.summary }))
  assert.deepEqual({ readOnly: a.content.readOnly, said: a.content.said }, { readOnly: true, said: [SAID] })
  // A direct runBrowserTask returns its card ID. Only the chat wrapper posts a separate result message.
  assert.equal(first.taskId, a.id)
  scripts[goal] = { i: 0, moves: [['note', { text: '다시 봤다' }], ['finish', { summary: '만들었어요.' }]] }
  sitesAnswers.push({ sites: ['127.0.0.1'], skills: [] })
  judged.resume.push({ more0: 0.9, none: 0.1 })
  const s0 = sitesCalls.length
  const ack = await runTurn({ user, session, threadId: tid, text: '다시해봐' })
  assert.equal(ack.content.continued, a.id)
  const pending = await until(async () => (await tasks(tid)).find((m) => m.content.from === a.id && m.content.state === 'needs_input'))
  assert.ok(pending, '내 계정으로 일하기 전 승인을 기다린다')
  t.after(() => { browser.cancel(user.id, pending.id) })
  const approval = await until(async () => (await msgs(tid)).find((m) => m.kind === 'choice' && m.content.taskId === pending.id && m.content.approval && m.content.state === 'pending'))
  assert.match(approval.content.question, /내 계정.*127\.0\.0\.1/)
  assert.equal(scripts[goal].i, 0, '승인 전에는 실행하지 않는다')
  assert.ok(await until(() => browser.waitingIn(user.id, tid)?.card === approval.id))
  assert.equal(await browser.answerCard(user.id, approval.id, '승인'), false, '알림에서 바로 승인할 수 없다')
  browser.resume(user.id, browser.choseLine('승인'), pending.id)
  const b = await until(async () => (await tasks(tid)).find((m) => m.id === pending.id && m.content.from === a.id && m.content.state === 'done'))
  assert.ok(b, '이어 받은 작업이 끝났다')
  assert.equal(b.content.askedOk, true)
  assert.ok(String(sitesCalls[s0]?.messages?.[1]?.content || '').includes(`${SAID}\n다시해봐`), '처음 말과 이 말을 함께 읽었다')
  assert.deepEqual({ readOnly: b.content.readOnly ?? null, sites: b.content.sites, said: b.content.said, byAgent: b.content.byAgent },
    { readOnly: null, sites: ['127.0.0.1'], said: [SAID, '다시해봐'], byAgent: true })
  assert.doesNotMatch(b.content.goal, /읽기만 하세요/)
})

// 2026-12-03 운영(M-1203-07): 에이전트가 시작해 읽기만 하다 Google 로그인 화면에서 끝난 작업에 「다시시도」 → 그 브라우저 작업을 그대로 다시 돌렸고
// (16초, 로그인 화면) 에이전트 턴은 돌지 않았다. 이제 다시 정해도 읽기만이면 에이전트에게 돌아간다(lib/agentBrowser.js retryRoute · retryNote).
test('BQ-R-15i 에이전트가 시작해 읽기만 하던 작업에 「다시시도」: 다시 정해도 읽기만이면 그 작업을 다시 돌리지 않고 에이전트 턴으로(그 대화로, 처음 요청과 앞선 시도의 기록) — 내가 시작한 작업은 예전처럼 이어 간다', { skip: !up }, async () => {
  const tid = await thread()
  const goal = '드라이브 계약서 두 건 받기 R15'
  titles[goal] = '드라이브 계약서 2건 다운로드 R15'
  scripts[goal] = { i: 0, moves: [['note', { text: '로그인 화면이 나왔다' }], ['finish', { summary: '로그인 화면이 나와 파일을 받지 못했어요.' }]] }
  const SAID = '달빛상사 대표님께 보냈던 컨설팅 계약서 찾아서 새 계약서 만들어 줘'
  const CONV = `conv-bq15-${stamp}`
  // (the project room stands in a conversation of its own; the task was started from one of its sub-topics — the agent's conversation then)
  const PT = await import('../lib/projectTopics.js')
  await q('update pro_threads set conversation_id=$2 where id=$1', [tid, `conv-bq15-room-${stamp}`])
  await q(`insert into context_threads(tenant_id,user_id,conversation_id,title,summary,gist,kind,turns,updated_at) values ($1,$2,$3,'계약서','','','conversation',1,now())`, [config.tenantId, PT.scopeKey(user.id, tid), CONV])
  // the agent's task that only read: the person's words named no site (lib/agentBrowser.js startTask), started from the agent's conversation
  const first = await browser.runBrowserTask({ userId: user.id, threadId: tid, goal: `${goal}${browser.readOnlyNote()}`, startUrl: `${site.url}/notebooks?n=1`, unattended: true, byAgent: true, noVault: true,
    readOnlyWhy: "the person's words name no site", said: [SAID], conv: CONV })
  const a = await until(async () => (await tasks(tid)).find((m) => ['done', 'needs_review', 'failed'].includes(m.content.state)))
  assert.deepEqual({ readOnly: a.content.readOnly, byAgent: a.content.byAgent, conv: a.content.conv }, { readOnly: true, byAgent: true, conv: CONV })
  assert.equal(first.taskId, a.id)
  // (it ended on a sign-in wall — as lib/browser.js pageGate records it on the card; the page check runs through the context router, off here)
  await signInWall(a.id)
  // 「다시시도」: the judge reads it as going on with that task (more0); the words and the first request name no site
  sitesAnswers.push({ sites: [], skills: [] })
  judged.resume.push({ more0: 0.9, none: 0.1 })
  const s0 = sitesCalls.length, g0 = agentCalls.length, b0 = bodies.length
  const reply = await runTurn({ user, session, threadId: tid, text: '다시시도' })
  assert.equal(reply.content.continued, undefined, '「이어서 할게요」가 아니다')
  assert.ok(String(sitesCalls[s0]?.messages?.[1]?.content || '').includes(`${SAID}\n다시시도`), '처음 말과 이 말로 다시 정했다')
  const sent = agentCalls.slice(g0).find((b) => String(b.message || '').startsWith('다시시도'))
  assert.ok(sent, '에이전트 턴이 돌았다')
  assert.equal(sent.conversation_id, CONV, '그 작업을 시작한 대화(그 주제)로 — 방의 대화가 아니라')
  for (const piece of ['[앞선 시도 — Lite 가 붙인 기록]', `처음 요청(사람의 말): 「${SAID}」`, '「드라이브 계약서 2건 다운로드 R15」 — 끝남', "the person's words name no site", '같은 브라우저 작업을 되풀이하지 말고']) {
    assert.ok(sent.message.includes(piece), `에이전트에게 간 말에 ${piece}`)
  }
  await sleep(1500)
  assert.equal((await tasks(tid)).length, 1, '브라우저 작업을 다시 돌리지 않았다')
  assert.equal(bodies.length, b0, '브라우저 에이전트가 불리지 않았다')

  // the person's own task, retried the same way: goes on with that task, as before
  const mine = '내 노트 목록 보기 R15'
  titles[mine] = mine
  scripts[mine] = { i: 0, moves: [['note', { text: '노트 목록을 봤다' }], ['finish', { summary: '목록을 봤어요.' }]] }
  const ownResult = await browser.runBrowserTask({ userId: user.id, threadId: tid, goal: mine, startUrl: `${site.url}/notebooks?n=1`, own: true })
  const m = await until(async () => { const c = await cardOf(tid, mine); return c?.content.state === 'done' && c })
  assert.equal(ownResult.taskId, m.id)
  scripts[mine] = { i: 0, moves: [['note', { text: '다시 봤다' }], ['finish', { summary: '다시 봤어요.' }]] }
  judged.resume.push({ more0: 0.9, none: 0.1 })
  const g1 = agentCalls.length
  const again = await runTurn({ user, session, threadId: tid, text: '다시시도' })
  assert.equal(again.content.continued, m.id)
  const b = await until(async () => (await tasks(tid)).find((x) => x.content.from === m.id && ['done', 'needs_review', 'failed'].includes(x.content.state)))
  assert.ok(b, '내 작업은 이어 받은 작업으로')
  assert.equal(b.content.byAgent, undefined, '내 작업으로')
  assert.equal(agentCalls.slice(g1).length, 0, '에이전트 턴은 없다')
  await q('delete from context_threads where tenant_id=$1 and user_id=$2', [config.tenantId, PT.scopeKey(user.id, tid)])
})

// (a card that ended on a sign-in wall, as lib/browser.js pageGate records it: the page check said 「login wall」 with nobody there)
const signInWall = (id) => q(`update pro_messages set content = content || jsonb_build_object('wall', jsonb_build_object('kind', 'login', 'host', '127.0.0.1')) where id=$1`, [id])

// #205 독립 검토: 로그인 때문이 아니게 멈춘 작업의 「이어서 해」는 예전처럼 새 한도로 이어 가고, 「계획에 넣기」 길은 다시시도의 판정이 아니므로
// 에이전트 턴을 시작하지 않는다
test('BQ-R-16i 공개 페이지에서 멈춘 에이전트 작업에 「이어서 해」 → 그 작업을 멈춘 자리부터(에이전트 턴 없음) · 로그인에서 멈춘 작업이 있는 방의 「계획에 넣기」는 에이전트 턴을 시작하지 않는다', { skip: !up }, async () => {
  // 1) the agent's task that only read on a public page, stopped by the person: 「이어서 해」 goes on with it, as before
  const tid = await thread()
  const goal = '공개 노트 목록 읽기 R16'
  titles[goal] = goal
  scripts[goal] = { i: 0, moves: [['note', { text: '노트 목록을 읽었다' }], 'hang'] }
  const run = browser.runBrowserTask({ userId: user.id, threadId: tid, goal: `${goal}${browser.readOnlyNote()}`, startUrl: `${site.url}/notebooks?n=1`, unattended: true, byAgent: true, noVault: true,
    readOnlyWhy: "the person's words name no site", said: ['노트 목록 읽어 줘'] })
  const c = await until(async () => { const x = await cardOf(tid, goal); return x && scripts[goal].i >= 2 && x })
  browser.cancel(user.id, c.id)
  await run
  scripts[goal] = { i: 0, moves: [['note', { text: '다시 읽었다' }], ['finish', { summary: '다 읽었어요.' }]] }
  judged.resume.push({ only0: 0.9, none: 0.1 })
  const g0 = agentCalls.length
  const again = await runTurn({ user, session, threadId: tid, text: '이어서 해' })
  assert.equal(again.content.continued, c.id, '「… 멈춘 자리부터 이어서 할게요」')
  assert.ok(await until(async () => { const x = (await tasks(tid)).find((m) => m.id === c.id); return x?.content.state === 'done' && x }), '같은 카드가 이어서 끝났다')
  assert.equal(agentCalls.slice(g0).length, 0, '에이전트 턴은 없다')

  // 2) a project room with the agent's task that stopped on a sign-in wall: words the room's judge reads as the plan's do not start an agent turn
  const tid2 = await thread()
  const PN = await import('../lib/projectNote.js')
  await PN.saveNote(user.id, tid2, { intent: '고객 계약서를 정리하는 방', tools: [], constraints: [], decisions: [] }, { editedBy: 'person' })
  const g2 = '드라이브 계약서 받기 R16'
  titles[g2] = g2
  scripts[g2] = { i: 0, moves: [['note', { text: '로그인 화면이 나왔다' }], ['finish', { summary: '로그인 화면이 나와 받지 못했어요.' }]] }
  const first = await browser.runBrowserTask({ userId: user.id, threadId: tid2, goal: `${g2}${browser.readOnlyNote()}`, startUrl: `${site.url}/notebooks?n=1`, unattended: true, byAgent: true, noVault: true,
    readOnlyWhy: "the person's words name no site", said: ['계약서 받아 줘'] })
  const a2 = await until(async () => (await tasks(tid2)).find((m) => ['done', 'needs_review', 'failed'].includes(m.content.state)))
  assert.equal(first.taskId, a2.id)
  await signInWall(a2.id)
  judged.room.push({ plan: 0.9, set_rule: 0.02, steer: 0.05, other: 0.03 })
  scripts[g2] = { i: 0, moves: [['note', { text: '다시 봤다' }], ['finish', { summary: '봤어요.' }]] }
  const g3 = agentCalls.length
  await runTurn({ user, session, threadId: tid2, text: '앞으로 견적서는 부가세 별도로 적어 줘' })
  // (as before #205: the words go on to that task — it carries on, deciding again inside the run — and no agent turn starts for them)
  await until(async () => (await tasks(tid2)).find((m) => m.content.from === a2.id && ['done', 'needs_review', 'failed'].includes(m.content.state)))
  await sleep(800)
  assert.equal(agentCalls.slice(g3).filter((b) => String(b.message || '').includes('[앞선 시도')).length, 0, '다시시도의 에이전트 턴은 없다')
})

test('BQ-R-17i 「Claude Code · 내 PC」를 골라 둔 방의 「다시해봐」: 멈춘 브라우저 작업이 이어 받는다 — 판정은 한 번, 다른 말은 고른 CLI 로, 작업 없는 방은 묻지 않음', { skip: !up }, async () => {
  const { taskWordsOf } = await import('../lib/agent.js')
  const tid = await thread('chat')
  const goal = '가나정밀 물 한 박스 R17'
  titles[goal] = goal
  scripts[goal] = { i: 0, moves: [['note', { text: '상품 페이지를 열었다' }], 'hang'] }
  const run = browser.runBrowserTask({ userId: user.id, threadId: tid, goal, startUrl: `${site.url}/notebooks?n=1` })
  const c = await until(async () => { const x = await cardOf(tid, goal); return x && scripts[goal].i >= 2 && x })
  browser.cancel(user.id, c.id)
  await run
  // the words, read once by the same judgment as any message (what the composer's picked CLI would have got: index.js postMessage)
  judged.resume.push({ only0: 0.9, none: 0.1 })
  const n0 = judgeCalls.length
  const read = await taskWordsOf(user.id, tid, '다시해봐')
  assert.equal(read?.endedRead?.pick, 'only')
  assert.equal(judgeCalls.slice(n0).filter((x) => x.kind === 'resume').length, 1)
  scripts[goal] = { i: 0, moves: [['note', { text: '다시 열었다' }], ['finish', { summary: '장바구니까지 했어요.' }]] }
  const g0 = agentCalls.length
  const again = await runTurn({ user, session, threadId: tid, text: '다시해봐', taskRead: read })
  assert.equal(again.content.continued, c.id, '그 작업을 멈춘 자리부터')
  assert.equal(judgeCalls.slice(n0).filter((x) => x.kind === 'resume').length, 1, '판정을 다시 묻지 않는다')
  assert.ok(await until(async () => { const x = (await tasks(tid)).find((m) => m.id === c.id); return x?.content.state === 'done' && x }), '같은 카드가 이어서 끝났다')
  assert.equal(agentCalls.slice(g0).length, 0, '에이전트 턴은 없다')
  // words for something else, and 「그 작업을 마치고 …」 (② is the picked CLI's): null — the CLI as picked
  judged.resume.push({ none: 1 })
  assert.equal(await taskWordsOf(user.id, tid, '이 폴더의 파일 이름을 정리해 줘'), null)
  judged.resume.push({ then0: 0.9, none: 0.1 })
  assert.equal(await taskWordsOf(user.id, tid, '그 작업 마치고 README 고쳐 줘'), null)
  // a room with no browser task: nothing is read
  const tid2 = await thread('chat')
  const n1 = judgeCalls.length
  assert.equal(await taskWordsOf(user.id, tid2, '다시해봐'), null)
  assert.equal(judgeCalls.length, n1, '판정을 묻지 않는다')
})
