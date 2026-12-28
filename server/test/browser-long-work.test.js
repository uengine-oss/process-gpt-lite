// 브라우저 에이전트의 오래 걸리는 일(spec pgpt-pro_room-rules): 실제 Chromium, 작은 스튜디오 사이트, 대본대로 움직이는 모델.
//   - 생성이 끝날 때까지 동작 수를 쓰지 않고 기다린다 / 끝내 안 끝나면 그렇게 말한다 / 취소하면 바로 멈춘다
//   - 사이트가 내려 주는 파일이 파일 카드로 온다 / 사람이 올린 파일을 사이트에 넣는다 / 진행을 말한다
//   - 사이트 지식은 브라우저 스킬로: 모델은 이름·설명만 먼저 보고 본문은 read_skill 로 읽는다(프롬프트에 넣지 않음)
import test, { before, after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'
import path from 'node:path'
import fs from 'node:fs'
import { startStudio } from './fixtures/studio.mjs'
import { dropFiles } from './fixtures/walls.mjs'
// (this test's made-up sites run on this machine: the server's browser may open them — lib/privateNet.js)
process.env.PRO_BROWSER_PRIVATE_ALLOW ??= '127.0.0.1,localhost'

const scripts = {}
const bodies = []
let slowPlan = null
// the numbered element whose text is this, in the page the model was last shown
const pick = (body, text) => {
  const last = [...body.messages].reverse().find((m) => m.role === 'user' && typeof m.content === 'string' && m.content.startsWith('{'))
  const el = JSON.parse(last.content.split('\n')[0]).els.find((e) => e.text === text || e.name === text)
  if (!el) throw new Error(`no element "${text}"`)
  return el.i
}
const llm = http.createServer((req, res) => {
  let raw = ''
  req.on('data', (c) => { raw += c })
  req.on('end', () => {
    const body = JSON.parse(raw)
    bodies.push(body)
    let message
    if (slowPlan && body.response_format) return void setTimeout(() => {
      res.writeHead(slowPlan.fail ? 500 : 200, { 'Content-Type': 'application/json' })
      res.end(slowPlan.fail ? '{"error":{"message":"down"}}' : JSON.stringify({ choices: [{ message: { role: 'assistant', content: JSON.stringify({ title: '느린 계획', steps: ['하나'] }) } }] }))
    }, slowPlan.ms)
    if (body.logprobs) message = { role: 'assistant', content: 'A' } // 확률 없이 답한다: 확률을 주지 않는 모델
    else if (body.response_format) message = { role: 'assistant', content: JSON.stringify({ title: '스튜디오 작업', steps: ['생성', '기다리기', '받기'] }) }
    else {
      const goal = /Goal: (.*)/.exec(body.messages[0].content)?.[1] || ''
      const s = scripts[goal]
      const move = s.moves[Math.min(s.i++, s.moves.length - 1)]
      const [name, given] = typeof move === 'function' ? move(body) : move
      // (one model for the work and its judgments: finish says itself how each part of the goal stands — lib/browserSelfCheck.js)
      const args = name === 'finish' ? { parts: [{ part: goal, state: 'done' }], ...given } : given
      message = { role: 'assistant', content: null, tool_calls: [{ id: 'call_' + crypto.randomUUID().slice(0, 8), type: 'function', function: { name, arguments: JSON.stringify(args) } }] }
    }
    res.writeHead(200, { 'Content-Type': 'application/json' })
    res.end(JSON.stringify({ choices: [{ message }] }))
  })
})
await new Promise((r) => llm.listen(0, '127.0.0.1', r))
process.env.PRO_LLM_BASE_URL = `http://127.0.0.1:${llm.address().port}`
process.env.PRO_LLM_API_KEY = 'test'
// like production: no judge server, the page check asks the (scripted) model — it gives no sure answer here
process.env.PRO_JUDGE_URL = ''

const browser = await import('../lib/browser.js')
const { saveAttachment } = await import('../lib/attachments.js')
const { q, pool } = await import('../lib/supa.js')

const user = crypto.randomUUID()
let site, threadId
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const rows = (kind) => q(`select content from pro_messages where thread_id=$1 and kind=$2 order by created_at`, [threadId, kind])
const task = (goal, moves, extra = {}) => {
  scripts[goal] = { i: 0, moves }
  return browser.runBrowserTask({ userId: user, threadId, goal, startUrl: `${site.url}${extra.query || ''}`, files: extra.files || [], skill: extra.skill })
}

before(async () => {
  browser.WAIT.everyMs = 150
  site = await startStudio()
  ;[{ id: threadId }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','browser long work test') returning id`, [user])
})
after(async () => {
  await browser.close(user)
  await site.close()
  llm.close()
  await q('delete from pro_threads where user_id=$1', [user])
  await dropFiles(user)
  await pool.end()
  fs.rmSync(path.join(browser.PROFILES, user), { recursive: true, force: true })
})

test('생성을 기다렸다가 받은 파일이 파일 카드로 온다. 기다림은 동작 하나다', async () => {
  const r = await task('기다렸다 받기', [
    (b) => ['click', { i: pick(b, '생성') }],
    ['tell_user', { text: '생성을 시작했어요. 몇 분 걸려요.' }],
    ['wait_for_page', { minutes: 1, gone_text: '생성 중' }],
    (b) => ['click', { i: pick(b, '다운로드') }],
    ['finish', { summary: '받았어요.' }],
  ], { query: '?ms=1200' })
  assert.equal(r.state, 'done', JSON.stringify(r))
  assert.equal(r.stats.turns, 5, '기다리는 동안 모델을 부르지 않는다')
  // (the file card comes when the file is kept: up to about five seconds)
  let files = []
  for (const end = Date.now() + 5000; Date.now() < end; await sleep(100)) if ((files = await rows('file')).length) break
  assert.equal(files.length, 1)
  assert.match(files[0].content.name, /보고서\.pdf$/)
  assert.match(files[0].content.url, /^https?:/)
  assert.ok((await rows('text')).some((m) => /몇 분 걸려요/.test(m.content.text)), '진행을 말하지 않았다')
  assert.match(r.summary, /받기/, r.summary)
})
test('모델은 받은 파일을 다음 화면에서 안다', async () => {
  const seen = bodies.flatMap((b) => b.messages || []).some((m) => typeof m.content === 'string' && m.content.includes('Downloaded and shown to the person'))
  assert.ok(seen)
})
test('글자가 나타날 때까지도 기다린다', async () => {
  const r = await task('나타날 때까지', [
    (b) => ['click', { i: pick(b, '생성') }],
    ['wait_for_page', { minutes: 1, until_text: '완료' }],
    ['finish', { summary: '끝났어요.' }],
  ], { query: '?ms=500' })
  assert.equal(r.state, 'done', JSON.stringify(r))
})
test('시간 안에 안 끝나면 그렇다고 알려 준다', async () => {
  let told = ''
  const r = await task('안 끝남', [
    (b) => ['click', { i: pick(b, '생성') }],
    ['wait_for_page', { minutes: 0.01, gone_text: '생성 중' }],
    (b) => { told = String(b.messages.at(-3)?.content || b.messages.map((m) => m.content).join(' ')); return ['finish', { summary: '아직 생성 중이에요.' }] },
  ], { query: '?ms=60000' })
  assert.equal(r.state, 'done')
  assert.ok(bodies.flatMap((b) => b.messages || []).some((m) => m.role === 'tool' && /still waiting after/.test(m.content)), told.slice(0, 200))
})
test('기다리는 동안 취소하면 바로 멈춘다', async () => {
  const t0 = Date.now()
  const run = task('취소', [
    (b) => ['click', { i: pick(b, '생성') }],
    ['wait_for_page', { minutes: 5, gone_text: '생성 중' }],
    ['finish', { summary: '끝.' }],
  ], { query: '?ms=600000' })
  await sleep(1500)
  assert.ok(browser.cancel(user))
  const r = await run
  assert.equal(r.state, 'cancelled')
  assert.ok(Date.now() - t0 < 15000, '취소가 바로 듣지 않는다')
})
test('한 작업이 기다릴 수 있는 시간에는 끝이 있다', async () => {
  const keep = browser.WAIT.taskMaxMinutes
  browser.WAIT.taskMaxMinutes = 0
  try {
    await task('한도', [['wait_for_page', { minutes: 5 }], ['finish', { summary: '끝.' }]])
    assert.ok(bodies.flatMap((b) => b.messages || []).some((m) => m.role === 'tool' && /already waited/.test(m.content)))
  } finally { browser.WAIT.taskMaxMinutes = keep }
})
test('계획을 받기 전에 카드가 먼저 뜨고, 받으면 채워진다', async () => {
  slowPlan = { ms: 1500 }
  const running = task('느린 계획', [['finish', { summary: '끝' }]])
  const card = async () => (await rows('task')).filter((m) => m.content.goal === '느린 계획').at(-1)?.content
  for (let i = 0; i < 40 && !await card(); i++) await sleep(25)
  const early = await card()
  assert.ok(early, '카드가 계획 전에 떠야 한다')
  assert.equal(early.title, '느린 계획')
  assert.deepEqual(early.steps, [])
  await running
  slowPlan = null
  assert.deepEqual((await card()).steps.map((s) => s.text), ['하나'])
})

test('계획이 실패해도 일은 한다', async () => {
  slowPlan = { ms: 10, fail: true }
  const out = await task('계획 없이', [['finish', { summary: '계획 없이 끝냈어요' }]])
  slowPlan = null
  assert.notEqual(out.state, 'failed')
})

test('계획을 기다리는 동안 카드에서 취소하면 시작하지 않는다', async () => {
  slowPlan = { ms: 1500 }
  const running = task('곧 취소', [['finish', { summary: '돌면 안 됨' }]])
  let card
  for (let i = 0; i < 40 && !card; i++) { card = (await q(`select id from pro_messages where thread_id=$1 and kind='task' and content->>'goal'='곧 취소'`, [threadId]))[0]; await sleep(25) }
  assert.equal(browser.cancel(user, card.id), true)
  const out = await running
  slowPlan = null
  assert.equal(out.state, 'cancelled')
})

test('모델이 확률을 주지 못하면 규칙으로 삼지 않는다', async () => {
  const { readRoomRule, ruleOf } = await import('../lib/roomRules.js')
  assert.equal(await readRoomRule({ id: user }, threadId, '앞으로 이 방에 올리는 링크는 곧바로 영어로 번역해 줘'), null)
  assert.equal(await ruleOf(user, threadId), null)
})

test('사람이 올린 파일을 사이트의 파일 칸에 넣는다', async () => {
  const file = await saveAttachment({ id: user }, '회의록.pdf', 'application/pdf', Buffer.from('%PDF-1.4 test'))
  const r = await task('파일 넣기', [
    (b) => ['attach_file', { i: pick(b, '파일 고르기'), name: '회의록.pdf' }],
    ['wait_for_page', { minutes: 0.2, until_text: '소스 1개: 회의록.pdf' }],
    ['finish', { summary: '넣었어요.' }],
  ], { files: [file] })
  assert.equal(r.state, 'done', JSON.stringify(r))
  assert.ok(bodies.flatMap((b) => b.messages || []).some((m) => m.role === 'tool' && /done: "소스 1개: 회의록\.pdf"/.test(m.content)), '파일이 사이트에 들어가지 않았다')
})
// 2026-11-29 운영: NotebookLM 의 「파일 업로드」는 페이지에 파일 칸이 없고, 누를 때 숨은 칸을 만들어 파일 고르는 창을 연다. 에이전트가 그 단추를
// 그냥 눌렀고(창은 화면 없는 브라우저에서 아무것도 보이지 않는다) 파일은 끝내 들어가지 않았다 — 시험 사이트들의 파일 칸은 처음부터 페이지에 있어 이 경우가 없었다
test('NotebookLM 처럼 누를 때 파일 칸을 만드는 단추: 그냥 누르면 파일 고르는 창이라고 알려 주고, attach_file 이 그 단추로 파일을 넣는다', async () => {
  const file = await saveAttachment({ id: user }, '그래프 메모.pdf', 'application/pdf', Buffer.from('%PDF-1.4 nlm'))
  const before = bodies.length
  const r = await task('누르면 생기는 파일 칸', [
    (b) => ['click', { i: pick(b, '파일 업로드') }],
    (b) => ['attach_file', { i: pick(b, '파일 업로드'), name: '그래프 메모.pdf' }],
    ['wait_for_page', { minutes: 0.2, until_text: '소스 1개: 그래프 메모.pdf' }],
    ['finish', { summary: '넣었어요.' }],
  ], { files: [file] })
  assert.equal(r.state, 'done', JSON.stringify(r))
  const said = bodies.slice(before).flatMap((b) => b.messages || []).filter((m) => m.role === 'tool').map((m) => m.content)
  assert.ok(said.some((x) => /^ok, but this control opens a file picker, and a press puts no file in it .*call attach_file with i \d+ .*this task's files: 그래프 메모\.pdf/.test(x)), said.join(' | '))
  assert.ok(said.some((x) => /done: "소스 1개: 그래프 메모\.pdf"/.test(x)), '파일이 사이트에 들어가지 않았다 — ' + said.join(' | '))
})
test('파일 고르는 창을 열지 않고 페이지에 숨은 파일 칸만 만드는 단추: attach_file 은 그 새 칸에 파일을 넣는다', async () => {
  const file = await saveAttachment({ id: user }, '칸 메모.pdf', 'application/pdf', Buffer.from('%PDF-1.4 field'))
  const before = bodies.length
  const r = await task('창 없는 파일 칸', [
    (b) => ['attach_file', { i: pick(b, '파일 칸 열기'), name: '칸 메모.pdf' }],
    ['wait_for_page', { minutes: 0.2, until_text: '소스 1개: 칸 메모.pdf' }],
    ['finish', { summary: '넣었어요.' }],
  ], { files: [file] })
  assert.equal(r.state, 'done', JSON.stringify(r))
  const said = bodies.slice(before).flatMap((b) => b.messages || []).filter((m) => m.role === 'tool').map((m) => m.content)
  assert.ok(said.some((x) => /done: "소스 1개: 칸 메모\.pdf"/.test(x)), said.join(' | '))
})
test('파일 고르는 창도 열지 않고 새 파일 칸도 만들지 않는 단추면 attach_file 은 아무 칸에도 넣지 않는다(이미 있던 다른 파일 칸 포함)', async () => {
  const file = await saveAttachment({ id: user }, '엉뚱한 단추.pdf', 'application/pdf', Buffer.from('%PDF-1.4 wrong'))
  const before = bodies.length
  await task('엉뚱한 단추', [
    (b) => ['attach_file', { i: pick(b, '생성'), name: '엉뚱한 단추.pdf' }],
    ['finish', { summary: '넣지 못했어요.' }],
  ], { files: [file] })
  const said = bodies.slice(before).flatMap((b) => b.messages || []).filter((m) => m.role === 'tool').map((m) => m.content)
  assert.ok(said.some((x) => /made no file field of its own/.test(x)), said.join(' | '))
  assert.ok(!said.some((x) => /^attached /.test(x)), said.join(' | '))
})
test('누름이 같은 문서에서 다른 화면으로 가고 그 화면에 파일 칸 하나가 생기면 attach_file 은 그 칸에 넣지 않는다(한 페이지짜리 사이트의 경로)', async () => {
  const file = await saveAttachment({ id: user }, '다른 화면.pdf', 'application/pdf', Buffer.from('%PDF-1.4 route'))
  const before = bodies.length
  await task('다른 화면으로 가는 단추', [
    (b) => ['attach_file', { i: pick(b, '내 정보'), name: '다른 화면.pdf' }],
    ['finish', { summary: '넣지 못했어요.' }],
  ], { files: [file] })
  const said = bodies.slice(before).flatMap((b) => b.messages || []).filter((m) => m.role === 'tool').map((m) => m.content)
  assert.ok(said.some((x) => /made no file field of its own/.test(x)), said.join(' | '))
  assert.ok(!said.some((x) => /^attached /.test(x)), said.join(' | '))
})
// (2026-11-25: never "attach it to this task" — the agent is pointed at pick_file, the conversation's own files: lib/browserFiles.js)
test('올린 파일이 없으면 넣지 못한다고 답하고, 이 대화의 파일을 찾는 길(pick_file)을 알려 준다', async () => {
  await task('없는 파일', [(b) => ['attach_file', { i: pick(b, '파일 고르기') }], ['finish', { summary: '없어요.' }]])
  const said = bodies.flatMap((b) => b.messages || []).filter((m) => m.role === 'tool').map((m) => m.content)
  assert.ok(said.some((t) => /^error: this task has no file yet — call pick_file with what file the work needs; never ask the person to attach a file to this task$/.test(t)), said.join(' | '))
})
test('스킬로 맡긴 일(skills/notebooklm): 모델은 이름·설명만 먼저 보고, 본문은 read_skill 로 읽는다 — 시스템 프롬프트에는 없다', async () => {
  const { browserSkill, readBrowserSkill } = await import('../lib/browserSkills.js')
  const sk = browserSkill('notebooklm')
  assert.ok(sk, 'skills/notebooklm 이 브라우저 스킬로 읽힌다')
  const body = readBrowserSkill('notebooklm')
  const n = bodies.length
  const r = await task('스킬로 슬라이드 만들기', [['read_skill', { name: 'notebooklm' }], ['note', { text: '읽었어요' }], ['finish', { summary: '끝.' }]], { skill: 'notebooklm' })
  assert.equal(r.state, 'done', JSON.stringify(r))
  const asks = bodies.slice(n).filter((b) => b.tools && /Goal: 스킬로 슬라이드/.test(b.messages?.[0]?.content))
  const sys = asks[0].messages[0], first = asks[0].messages.find((m) => m.role === 'user' && String(m.content).startsWith('Browser skill for this task:'))
  assert.ok(!sys.content.includes(body.slice(0, 40)) && !sys.content.includes('notebooklm'), '스킬은 시스템 프롬프트에 없다')
  assert.equal(first?.content, `Browser skill for this task: notebooklm — ${sk.description}\nBefore you act, read it with read_skill("notebooklm") and follow it.`)
  assert.equal(asks[1].messages.filter((m) => m.role === 'tool').at(-1).content, body, 'read_skill 이 본문을 돌려준다')
  assert.deepEqual(r.stats.skills_read, ['notebooklm'])
})
