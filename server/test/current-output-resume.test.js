// 이어 한 브라우저 작업도 이번 턴의 산출물을 받는다(openspec/changes/browser-current-output-picker — 2026-12-25 독립 검증 B2-1).
// 작업 카드에는 파일의 자리만 남고 에이전트 스트림 사본 주소는 남지 않는다(keptFiles). 끝난 작업 카드를 「다시 하기」와 같은 길
// (runBrowserTask resume)로 이어 간다. 실제 DB · 실제 Chromium · 시험용 노트북 사이트(test/fixtures/notebooks.mjs), 모델은 대본대로 답하는
// 대역. 작업 공간이 다른 기계에 있어 방의 저장본을 읽는 경우는 current-output-picker.test.js 가 본다(이 시험은 이 맥의 작업 공간을 쓴다).
//   CO-R-01 이어 한 작업의 이번 파일은 그 턴이 게시한 카드로 이어지고(같은 자리의 지난 카드는 아님), 그 파일이 페이지에 올라간다
//   CO-R-02 그 턴의 카드가 아직 없으면 같은 자리의 지난 카드로 바꾸지 않고, 작업 공간에 그 자리의 파일이 있어도 아무 파일도 올리지 않는다
//   CO-R-03 그 뒤 나중 턴이 같은 자리에 다시 게시했으면(어느 턴의 바이트인지 모름) 바꾸지 않고 올리지 않는다
// 시험 사용자는 무작위 id(로그인 계정 아님), 끝나면 지움. DB 가 없으면 건너뜀.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { startNotebooks } from './fixtures/notebooks.mjs'
process.env.PRO_BROWSER_PRIVATE_ALLOW ??= '127.0.0.1,localhost'
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_JUDGE_LLM = '0'

const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const { workspaceHostPath } = await import('../lib/missions.js')
const up = await q('select 1').then(() => true, () => false)

const realFetch = globalThis.fetch
const json = (v) => new Response(JSON.stringify(v), { headers: { 'Content-Type': 'application/json' } })
const answer = (message) => json({ choices: [{ message: { role: 'assistant', ...message }, finish_reason: 'stop' }] })
const call = (name, args) => answer({ content: null, tool_calls: [{ id: `c_${crypto.randomUUID().slice(0, 8)}`, type: 'function', function: { name, arguments: JSON.stringify(args) } }] })
const lastPage = (b) => { const m = [...b.messages].reverse().find((x) => x.role === 'user' && typeof x.content === 'string' && x.content.startsWith('{')); return m ? JSON.parse(m.content.split('\n')[0]) : { els: [], text: '' } }
const pick = (b, text) => lastPage(b).els.find((e) => e.text === text)?.i
const byType = (b, type) => lastPage(b).els.find((e) => e.type === type)?.i
const lastTool = (b) => String([...b.messages].reverse().find((m) => m.role === 'tool')?.content || '')
const heard = []
let moves = []
let step = 0
globalThis.fetch = async (url, opts = {}) => {
  const u = String(url)
  if (u.startsWith(config.deepagentsUrl)) return json([])
  if (u.startsWith(config.llm.baseUrl)) {
    const body = JSON.parse(opts.body)
    const sys = String(body.messages?.[0]?.content || '')
    if (/Break a web task/.test(sys)) return answer({ content: JSON.stringify({ title: '이번 보고서 넣기', steps: ['파일 업로드', '확인'] }) })
    const names = (body.tools || []).map((t) => t.function.name)
    if (names.includes('finish')) {
      if (step) heard.push(lastTool(body))
      if (body.tool_choice?.function?.name === 'finish') return call('finish', { summary: '끝났어요.' })
      const move = moves[Math.min(step++, moves.length - 1)]
      const [name, args] = typeof move === 'function' ? move(body) : move
      return call(name, args)
    }
    return answer({ content: 'DELEGATE' })
  }
  if (/\/servers$|\/bindings$/.test(u)) return json([])
  return realFetch(url, opts)
}
const browser = await import('../lib/browser.js')

const user = crypto.randomUUID()
const PDF = Buffer.from('%PDF-1.4\n% 12월판 보고서\n')
const name = '이번 조사.pdf'
let site
const threads = []
const made = []
after(async () => {
  for (const d of made) fs.rmSync(d, { recursive: true, force: true })
  await browser.close(user).catch(() => {})
  await site?.close()
  if (threads.length) await q('delete from pro_threads where id = any($1)', [threads])
  await pool.end()
  fs.rmSync(path.join(browser.PROFILES || '/nonexistent', user), { recursive: true, force: true })
})
const at = (min) => new Date(Date.now() + min * 60_000)
// the file at that place in this Mac's workspace (what a server that sees the workspace would read)
async function inWorkspace(rel) {
  const root = await workspaceHostPath('/workspace')
  const host = path.join(root, rel.slice('/workspace/'.length))
  fs.mkdirSync(path.dirname(host), { recursive: true })
  fs.writeFileSync(host, PDF)
  made.push(path.dirname(host))
}
const insert = async (tid, kind, content, created) => (await q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent',$2,$3,$4) returning id`, [tid, kind, content, created]))[0].id
// an ended task card the way a run leaves it: the file it took from the live turn kept by its place only (keptFiles — no stream)
async function endedTask(room) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','이어 하기 시험') returning id`, [user])
  threads.push(t.id)
  const rel = `/workspace/.bpmn/${room}/${name}`
  const kept = browser.keptFiles([{ name, cid: `turn:${rel}`, from: 'artifact', path: rel, origin: 'agent', stream: 'https://storage.example/signed' }])
  assert.equal(kept[0].stream, undefined)
  // (the same place's card of an earlier turn: older bytes — never what this task gives)
  const oldCard = await insert(t.id, 'file', { name, path: rel }, at(-24 * 60))
  const taskId = await insert(t.id, 'task', { state: 'failed', goal: 'NotebookLM 에 방금 만든 보고서를 소스로 넣기', title: '이번 보고서 넣기', startUrl: `${site.url}/nb`, files: kept,
    reason: '끊겼어요', summary: '끊겼어요' }, at(-10))
  return { tid: t.id, rel, taskId, oldCard }
}
const uploader = () => [(b) => ['click', { i: pick(b, '파일 업로드') }], (b) => ['attach_file', { i: byType(b, 'file'), name }],
  ['wait_for_page', { minutes: 0.15, until_text: '소스 1개' }], (b) => ['note', { text: lastPage(b).text.split('\n').find((l) => l.startsWith('소스')) || '소스 없음' }], ['finish', { summary: '넣었어요.' }]]

test('CO-R-01 이어 한 작업: 카드에 남은 이번 파일은 그 턴이 게시한 카드로 이어지고, 그 파일이 페이지에 올라간다', { skip: !up }, async () => {
  site = site || await startNotebooks()
  const room = `co-r-${crypto.randomBytes(3).toString('hex')}`
  const { tid, rel, taskId, oldCard } = await endedTask(room)
  // the card that turn posted when it ended — after the task's card — and its file in the workspace
  const thisCard = await insert(tid, 'file', { name, path: rel, size: PDF.length }, at(-5))
  await inWorkspace(rel)
  moves = uploader(); step = 0; heard.length = 0
  const r = await browser.runBrowserTask({ userId: user, threadId: tid, resume: taskId, own: true, gates: false })
  assert.equal(r.state, 'done', JSON.stringify(r).slice(0, 400))
  const [c] = await q('select content from pro_messages where id=$1', [taskId])
  assert.deepEqual(c.content.files.map((f) => f.cid), [`card:${thisCard}`], '이어 한 작업의 파일은 그 턴의 카드')
  assert.notEqual(c.content.files[0].cid, `card:${oldCard}`)
  assert.ok(heard.some((x) => x === `attached ${name}`), heard.join(' | '))
  assert.equal(c.content.notes.at(-1), `소스 1개: ${name}`)
})

const notGiven = async (tid, rel, taskId) => {
  moves = uploader(); step = 0; heard.length = 0
  const r = await browser.runBrowserTask({ userId: user, threadId: tid, resume: taskId, own: true, gates: false })
  const [c] = await q('select content from pro_messages where id=$1', [taskId])
  assert.deepEqual(c.content.files.map((f) => f.cid), [`turn:${rel}`], '다른 카드로 바꾸지 않는다')
  assert.ok(heard.some((x) => /^not uploaded: .*written by an earlier turn of the agent and has no file card in this chat for that turn/.test(x)), heard.join(' | '))
  assert.ok(!heard.some((x) => x.startsWith('attached ')), '아무 파일도 올리지 않는다')
  assert.notEqual(c.content.notes?.at(-1), `소스 1개: ${name}`)
  assert.ok(['done', 'needs_review', 'failed'].includes(r.state))
}

test('CO-R-02 그 턴의 카드가 아직 없으면 같은 자리의 지난 카드로 바꾸지 않고, 작업 공간에 그 자리의 파일이 있어도 올리지 않는다', { skip: !up }, async () => {
  site = site || await startNotebooks()
  const { tid, rel, taskId } = await endedTask(`co-r-${crypto.randomBytes(3).toString('hex')}`)
  await inWorkspace(rel)
  await notGiven(tid, rel, taskId)
})

test('CO-R-03 그 뒤 나중 턴이 같은 자리에 다시 게시했으면 어느 카드로도 바꾸지 않고 올리지 않는다', { skip: !up }, async () => {
  site = site || await startNotebooks()
  const { tid, rel, taskId } = await endedTask(`co-r-${crypto.randomBytes(3).toString('hex')}`)
  await insert(tid, 'file', { name, path: rel, size: PDF.length }, at(-5))
  await insert(tid, 'file', { name, path: rel, size: PDF.length }, at(-2))
  await inWorkspace(rel)
  await notGiven(tid, rel, taskId)
})
