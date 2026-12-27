// 「페이지가 스스로 일하는 중인가」 판정이 기다림이 무엇에 대한 것인지 본다(2026-12-02 운영: NotebookLM 에서 「슬라이드 도 하나」 —
// 가운데의 긴 소스 요약이 판정이 읽는 앞 800자를 채워, 오른쪽 스튜디오 칸 끝의 「슬라이드 자료 생성 중...」이 판정에 가지 않았다. 기다림 31번이
// 「하는 일 없음」으로 거절되고, 거절마다 동작 40개 중 하나를 써서 슬라이드가 만들어지는 중에 한도로 멈췄다).
//   - 판정이 읽는 상태: 글의 앞과 끝, 그리고 페이지 전체에서 기다리는 말이 든 줄(gone_text 는 지금 화면에 있는 그 표시)
//   - 판정이 거절한 기다림은 동작 수를 쓰지 않는다 — 작업마다 REFUSED_WAITS.free 번까지, 그 뒤로는 다시 센다
//   WB-U-01 · 02 판정이 읽는 상태(글의 앞 · 끝, 기다리는 말이 든 줄 — 긴 줄은 그 말 둘레만)
//   WB-I-01 · 02 진짜 Chromium: 스튜디오 칸 끝의 진행 표시를 gone_text · until_text 로 기다린다
//   WB-I-03 · 04 판정이 거절한 기다림은 동작 수를 쓰지 않는다 · 한도를 넘으면 다시 센다
//   WB-U-03 칸에 쓴 값은 판정에 가지 않는다(페이지 글과 칸의 줄 사이의 우리 줄) · WB-I-05 3,000자가 넘는 페이지의 끝(독립 검토)
// 진짜 Chromium, 이 폴더의 지어낸 스튜디오 사이트(fixtures/studio.mjs /panels), 대본대로 움직이는 모델, 받은 상태를 적어 두는 판정 서버.
// 판정 서버는 상태 글에 그 표시 줄이 있을 때만 「하는 중」이라고 답한다(표시를 본 판정의 대역). 인터넷 없음.
//   cd server && node --test --test-concurrency=1 test/browser-wait-busy.test.js
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import path from 'node:path'
import fs from 'node:fs'
import { startStudio, SUMMARY } from './fixtures/studio.mjs'
import { WORDS_FIELDS, PAGE_WORDS_JS } from '../lib/browserSteps.js'
// (this test's made-up sites run on this machine: the server's browser may open them — lib/privateNet.js)
process.env.PRO_BROWSER_PRIVATE_ALLOW ??= '127.0.0.1,localhost'

const STATUS = '슬라이드 자료 생성 중...'

// ---- scripted model: the plan, then per goal a list of moves (a tool call, or a function of the request) ----
const scripts = {}
const lastTool = (b) => b.messages.filter((m) => m.role === 'tool').at(-1)?.content || ''
const llm = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', () => {
    const body = JSON.parse(raw)
    let message
    if (body.response_format) message = { role: 'assistant', content: JSON.stringify({ title: '가상 노트북 슬라이드', steps: ['만들기', '기다리기'] }) }
    else {
      const goal = /Goal: (.*)/.exec(body.messages[0].content)?.[1] || ''
      const s = scripts[goal]
      const move = s.moves[Math.min(s.i++, s.moves.length - 1)]
      const [name, given] = typeof move === 'function' ? move(body) : move
      // (one model for the work and its judgments: finish says itself how each part of the goal stands — lib/browserSelfCheck.js)
      const args = name === 'finish' ? { parts: [{ part: goal || '-', state: 'done' }], ...given } : given
      message = { role: 'assistant', content: null, tool_calls: [{ id: 'call_' + crypto.randomUUID().slice(0, 8), type: 'function', function: { name, arguments: JSON.stringify(args) } }] }
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message }] }))
  })
})
// ---- recording judge: pages are no walls; the page is busy only when the state it is given shows the status line ----
const busyAsked = []
const judgeServer = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', () => {
    const { state, options } = JSON.parse(raw)
    const keys = options.map((o) => o.key)
    let probabilities
    if (keys.includes('idle')) {
      busyAsked.push(state)
      const seen = state.includes(STATUS)
      probabilities = { busy: seen ? 0.95 : 0.08, idle: seen ? 0.03 : 0.92, ...(keys.includes('unseen') ? { unseen: 0 } : {}) }
    } else probabilities = Object.fromEntries(keys.map((k) => [k, k === 'ok' ? 0.96 : 0.01]))
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ probabilities, model: 'scripted' }))
  })
})
await new Promise((r) => llm.listen(0, '127.0.0.1', r))
await new Promise((r) => judgeServer.listen(0, '127.0.0.1', r))
Object.assign(process.env, { PRO_LLM_BASE_URL: `http://127.0.0.1:${llm.address().port}`, PRO_LLM_API_KEY: 'test', PRO_JUDGE_URL: `http://127.0.0.1:${judgeServer.address().port}/judge`, PRO_CONTEXT_ROUTER_URL: '' })

const browser = await import('../lib/browser.js')
const { q, pool } = await import('../lib/supa.js')

const user = crypto.randomUUID()
let site, threadId
const keepWait = { ...browser.WAIT }, keepFree = browser.REFUSED_WAITS.free
const run = (goal, moves, startUrl) => { scripts[goal] = { i: 0, moves }; return browser.runBrowserTask({ userId: user, threadId, goal, startUrl, gates: false }) }

before(async () => {
  browser.WAIT.everyMs = 150
  site = await startStudio()
  ;[{ id: threadId }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','browser wait busy test') returning id`, [user])
})
after(async () => {
  Object.assign(browser.WAIT, keepWait)
  browser.REFUSED_WAITS.free = keepFree
  await browser.close(user)
  await site.close()
  llm.close(); llm.closeAllConnections?.()
  judgeServer.close()
  await q('delete from pro_threads where user_id=$1', [user])
  await pool.end()
  fs.rmSync(path.join(browser.PROFILES, user), { recursive: true, force: true })
})

// ---- the state the busy check reads (no browser) ----

// the NotebookLM page as the agent reads it: sources, the long summary in the middle, the studio panel last
const panelText = `출처\n소스 추가\n분기 회의록 메모.pdf\n가상 분기 회의 노트북\n${SUMMARY}\n저장된 메모\n스튜디오\nAI 오디오 오버뷰 마인드맵 슬라이드 자료\n${STATUS}`
const panelSnap = (text = panelText) => ({ url: 'https://notes.example/notebook/1', title: '가상 노트북 - 노트 스튜디오', text,
  els: ['소스 추가', '저장된 메모', 'AI 오디오 오버뷰', '마인드맵', '슬라이드 자료'].map((t, i) => ({ i, tag: 'button', type: 'submit', text: t })) })

// the page's words as the wait reads them (lib/browserSteps.js PAGE_WORDS_JS): its own text, our fields' line, then each field's value ·
// placeholder · label
const withFields = (text, fields = ['1234 5678 9012 3456 카드 번호']) => `${text}\n${WORDS_FIELDS}\n${fields.join('\n')}`

test('WB-U-01 상태가 800자 뒤에 있는 긴 페이지: 벽 판정의 상태에는 없지만(원인) 기다림 판정의 상태에는 그 표시 줄이 있다', () => {
  assert.ok(panelText.indexOf(STATUS) > 2000, '표시는 2000자 뒤에 있다')
  // the cause: the wall check's view stops at the first 800 characters
  assert.ok(!browser.wallState(panelSnap(), '슬라이드 만들기').includes(STATUS))
  // gone_text: the line of the page that holds it — the status the page shows
  const gone = browser.busyState(panelSnap(), '슬라이드 만들기', { gone: '생성 중' })
  assert.match(gone, /Where the words waited for are on the page now:\n슬라이드 자료 생성 중\.\.\./)
  assert.match(gone, /The agent waits until: "생성 중" is no longer on the page$/)
  // without words (or words not on the page yet): the end of the text carries it
  for (const o of [{}, { until: '소스 1개' }]) {
    const st = browser.busyState(panelSnap(), '슬라이드 만들기', o)
    assert.match(st, /Page text \(end\):\n[^]*슬라이드 자료 생성 중\.\.\./, JSON.stringify(o))
    assert.ok(!/Where the words waited for/.test(st), JSON.stringify(o))
  }
  // the start of the text is still there, as long as the wall check's
  assert.ok(browser.busyState(panelSnap(), '', {}).includes(`Visible text (start):\n${panelText.slice(0, 800)}`))
})

test('WB-U-02 화면 글이 잘려 상태가 없어도: 기다리는 말이 든 줄은 페이지 전체의 말에서 찾는다 · 긴 줄은 그 말 둘레만', () => {
  // the snapshot was cut before the studio panel; the wait's own words (pageWords) are the whole page
  const cut = panelSnap(panelText.slice(0, panelText.indexOf('스튜디오')))
  assert.ok(!browser.busyState(cut, '', { gone: '생성 중' }).includes(STATUS))
  const st = browser.busyState(cut, '', { gone: '생성 중', words: withFields(panelText) })
  assert.match(st, /Where the words waited for are on the page now:\n슬라이드 자료 생성 중\.\.\./)
  // (the page's end too — not the snapshot's, which was cut)
  assert.match(st, /Page text \(end\):\n[^]*슬라이드 자료 생성 중\.\.\./)
  // one long line holding the words: only the part around them, at most BUSY_TEXT.width (and the … marks)
  const long = `${'가'.repeat(900)} 보고서 생성 중 ${'나'.repeat(900)}`
  const line = browser.busyState(panelSnap('짧은 글'), '', { gone: '보고서 생성 중', words: withFields(long) }).split('Where the words waited for are on the page now:\n')[1].split('\n')[0]
  assert.ok(line.includes('보고서 생성 중'))
  assert.ok(line.length <= browser.BUSY_TEXT.width + 2, `${line.length}`)
  assert.ok(line.startsWith('…') && line.endsWith('…'))
  // at most BUSY_TEXT.lines lines, the same line once — the first half and the last half by page order (the status of a page of panels is
  // usually last: an answer or a source name with the same words may come many times before it — independent review of #197)
  const many = Array.from({ length: 20 }, (_, i) => `항목 ${i % 10} 생성 중`).join('\n')
  const lines = browser.busyState(panelSnap('짧은 글'), '', { gone: '생성 중', words: withFields(many) }).split('Where the words waited for are on the page now:\n')[1].split('\nThe agent waits until')[0].split('\n')
  assert.equal(lines.length, browser.BUSY_TEXT.lines)
  assert.equal(new Set(lines).size, lines.length)
  assert.deepEqual([lines[0], lines.at(-1)], ['항목 0 생성 중', '항목 9 생성 중'])
})

// ---- real Chromium: the wait on the studio panel's status ----

test('WB-I-01 스튜디오 칸 끝의 「슬라이드 자료 생성 중...」(gone_text 「생성 중」): 판정이 그 줄을 보고 기다리며, 표시가 사라지면 끝난다', async () => {
  busyAsked.length = 0
  let told = ''
  const t0 = Date.now()
  const r = await run('슬라이드 기다리기', [
    ['wait_for_page', { minutes: 1, gone_text: '생성 중' }],
    (b) => { told = lastTool(b); return ['finish', { summary: '슬라이드가 만들어졌어요.' }] },
  ], `${site.url}panels?ms=6000`)
  assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 400))
  assert.match(told, /^done: "생성 중" is no longer on the page/, told)
  assert.equal(busyAsked.length, 1)
  assert.ok(busyAsked[0].includes(`Where the words waited for are on the page now:\n${STATUS}`), busyAsked[0])
  assert.equal(r.stats.waits_refused, 0)
  assert.ok(Date.now() - t0 < 30_000, `${Date.now() - t0}ms`)
})

test('WB-I-02 나타날 말(until_text)을 기다릴 때: 그 말은 아직 없어도 글의 끝에 있는 표시를 판정이 본다', async () => {
  busyAsked.length = 0
  let told = ''
  const r = await run('슬라이드 항목 기다리기', [
    ['wait_for_page', { minutes: 1, until_text: '소스 1개' }],
    (b) => { told = lastTool(b); return ['finish', { summary: '슬라이드 항목이 생겼어요.' }] },
  ], `${site.url}panels?ms=6000`)
  assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 400))
  assert.match(told, /^done: "소스 1개" is on the page now/, told)
  assert.equal(busyAsked.length, 1)
  assert.match(busyAsked[0], /Page text \(end\):\n[^]*슬라이드 자료 생성 중\.\.\./)
  assert.equal(r.stats.waits_refused, 0)
})

// ---- refused waits and the budget of actions (BLOCK = 40) ----

const refusedThenNotes = (waits, notes) => [
  ...Array.from({ length: waits }, () => ['wait_for_page', { minutes: 1 }]),
  ...Array.from({ length: notes }, (_, i) => ['note', { text: `메모 ${i + 1}` }]),
  ['finish', { summary: '끝냈어요.' }],
]

test('WB-I-03 판정이 거절한 기다림은 동작 수를 쓰지 않는다 — 작업마다 REFUSED_WAITS.free 번까지', async () => {
  browser.REFUSED_WAITS.free = 3
  try {
    // 5 refused waits (3 free, 2 counted) + 37 notes + finish = 40 counted actions: within the budget
    const r = await run('거절된 기다림은 세지 않음', refusedThenNotes(5, 37), `${site.url}panels?idle=1`)
    assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 300))
    assert.equal(r.stats.waits_refused, 5)
    assert.equal(r.stats.waits_free, 3)
    assert.equal(r.stats.turns, 43)
  } finally { browser.REFUSED_WAITS.free = keepFree }
})

test('WB-I-04 거절된 기다림이 한도를 넘으면 다시 센다: 동작 한도로 멈춘다', async () => {
  browser.REFUSED_WAITS.free = 3
  try {
    // 5 refused waits (3 free, 2 counted) + 38 notes + finish = 41 counted: the budget runs out before finish
    const r = await run('거절된 기다림 한도', refusedThenNotes(5, 38), `${site.url}panels?idle=1`)
    assert.equal(r.state, 'needs_review', JSON.stringify(r).slice(0, 300))
    assert.equal(r.need, 'limit')
    assert.equal(r.stats.waits_refused, 5)
    assert.equal(r.stats.waits_free, 3)
    assert.equal(r.stats.turns, 43, '3 free + 40 counted')
  } finally { browser.REFUSED_WAITS.free = keepFree }
})

test('WB-U-03 칸에 쓴 값은 판정에 가지 않는다 — 기다리는 말이 칸의 이름이어도, 그 줄은 페이지의 글에서만 찾는다 · 칸의 줄이 없는 예전 PC 앱은 스냅숏의 글만', () => {
  // the person typed a card number by hand into a field named 「카드 번호」 (not a vault value — not marked secret); the agent waits for it to go
  const words = withFields('결제 정보\n카드 번호를 넣어 주세요\n다음', ['1234 5678 9012 3456 카드 번호'])
  const st = browser.busyState(panelSnap('결제 정보\n카드 번호를 넣어 주세요\n다음'), '결제하기', { gone: '카드 번호', words })
  assert.ok(!st.includes('1234'), st)
  assert.match(st, /Where the words waited for are on the page now:\n카드 번호를 넣어 주세요/)
  // the words of a PC app that does not write the fields' line yet: none of them — the snapshot's text only
  const old = browser.busyState(panelSnap('결제 정보'), '', { gone: '카드 번호', words: '결제 정보\n1234 5678 9012 3456 카드 번호' })
  assert.ok(!old.includes('1234'), old)
  // the line is the page script's own (written into its source — the desktop app's copy is checked against it: browserDriver.test.js)
  assert.ok(String(PAGE_WORDS_JS).includes('\\u2063pgl-fields\\u2063'))
  assert.equal(WORDS_FIELDS, '\u2063pgl-fields\u2063')
})

test('WB-I-05 3,000자가 넘는 페이지: 스냅숏이 멈춘 뒤에 있는 진행 표시도 페이지 글의 끝으로 판정이 본다(나타날 말을 기다릴 때)', async () => {
  busyAsked.length = 0
  let told = ''
  const r = await run('긴 노트북 슬라이드 기다리기', [
    ['wait_for_page', { minutes: 1, until_text: '소스 1개' }],
    (b) => { told = lastTool(b); return ['finish', { summary: '슬라이드 항목이 생겼어요.' }] },
  ], `${site.url}panels?ms=6000&long=1`)
  assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 400))
  assert.match(told, /^done: "소스 1개" is on the page now/, told)
  assert.equal(busyAsked.length, 1)
  assert.match(busyAsked[0], /Page text \(end\):\n[^]*슬라이드 자료 생성 중\.\.\./)
  assert.equal(r.stats.waits_refused, 0)
})

