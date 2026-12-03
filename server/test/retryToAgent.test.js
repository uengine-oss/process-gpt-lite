// 에이전트가 시작한 브라우저 작업을 「다시시도」하면 에이전트에게 돌아간다 · 사람의 Google 계정 도구가 먼저 · 읽기만 하는 Google 드라이브 작업은 시작하지 않는다
// (2026-12-03 운영 실행 기록, M-1203-07: 에이전트가 사람의 Google 도구로 메일 · 드라이브를 찾았지만 옛 Word 계약서 둘을 읽지 못했고, 브라우저
//  작업을 시작했다. 그 작업은 사람의 말이 사이트를 가리키지 않아 로그인 없는 빈 브라우저에서 읽기만 했고, Google 로그인 화면에서 멈췄다.
//  여덟 시간 뒤 「다시시도」는 그 브라우저 작업을 그대로 다시 돌렸다(16초, 로그인 화면, 아무것도 못 함). 에이전트 턴은 돌지 않아 그사이
//  .doc 를 읽게 된 도구는 쓰이지 않았다. 사용자: 「구글 드라이브가 아직도 연결이 안된다. 브라우저로도 안되며, API 로 사실 원래 되었어야 했다.
//  회사계정이 아닌 본인계정으로」)
//   RA-U-01 다시시도의 갈래(retryRoute): 사람이 시작한 작업 · 에이전트가 내 사이트에서 일한 작업 · 사람의 말이 없으면 작업이 이어 간다 —
//           에이전트가 시작해 읽기만 한 작업은 처음 말 + 지금 말로 다시 정해, 내 계정으로 일하게 되면 그 결정으로 작업이 이어 가고(다시 읽지
//           않음), 다시 읽기만 하게 되면(판단이 실패해도) 에이전트에게
//   RA-U-02 에이전트에게 붙는 기록(retryNote): 처음 요청 · 작업 제목과 끝난 모양 · 읽기만 한 까닭 · 끝난 페이지가 로그인 화면(스킬의 sign_in
//           호스트, 또는 작업이 만난 벽) · 다시 해도 읽기만 · 다른 길을 고르라는 말 — 로그인 화면이 아닌 페이지는 그렇게 부르지 않는다
//   RA-U-03 사람의 계정 도구(apiToolsFor): 브라우저 스킬의 api · api_tools(데이터) — 연결돼 있고 권한이 있는 도구만, 연결이 없거나 권한이
//           없으면 없음, 스킬을 주지 않으면 시작 주소의 호스트로 그 서비스를 찾고, 다른 서비스의 작업(NotebookLM)은 해당 없음
//   RA-U-04 읽기만 하게 될 드라이브 작업은 시작하지 않는다(startTask): 「시작하지 않았어요 … drive_search, drive_read …」(409, 작업 없음) — 사람이
//           준 링크 · 내 계정으로 일하는 작업 · 계정이 연결되지 않은 사람은 예전처럼 시작
//   RA-U-05 Google 도구 설명: 사람 자신의 계정(회사 · 서비스 계정 아님)이고, 그 사람의 메일 · 드라이브 파일에는 다른 드라이브 도구보다 먼저
//   RA-U-06 끝난 작업의 줄(recentEnded)은 카드의 필드를 함께 준다 — 판정이 읽는 줄(taskLine)은 그대로
// DB 가 없으면 DB 시험은 건너뜀. 시험 사용자는 무작위 id(로그인 계정 아님), 끝나면 지움. 회사 · 사람은 지어낸 것(달빛상사 · 한서윤).
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const skillsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ra-skills-'))
const skill = (name, label, hosts, more = '') => {
  fs.mkdirSync(path.join(skillsDir, name))
  fs.writeFileSync(path.join(skillsDir, name, 'SKILL.md'), `---\nname: ${name}\ndescription: 시험용 ${label}.\nmetadata:\n  runs_in: browser\n  label: ${label}\n  start_url: https://${hosts[0]}/\n  hosts: ${hosts.join(', ')}\n${more}---\n본문.\n`)
}
skill('notebooklm', 'NotebookLM', ['notebooklm.google.com'], '  sign_in: accounts.google.com\n')
skill('google-drive', 'Google 드라이브', ['drive.google.com', 'docs.google.com'], '  shared_content: docs.google.com\n  sign_in: accounts.google.com\n  api: google\n  api_tools: drive_search, drive_read, gmail_attachment_read\n')
skill('google-sign-in', 'Google 로그인', ['accounts.google.com'])
process.env.PRO_BROWSER_SKILLS_DIR = skillsDir
process.env.SERVICE_ROLE_KEY ||= 'test-service-key'
process.env.ANON_KEY ||= 'test-anon-key'
process.env.PRO_BROWSER_HANDBACK = '0'

const { q, pool } = await import('../lib/supa.js')
const turns = await import('../lib/turns.js')
await import('../lib/agent.js')
const AB = await import('../lib/agentBrowser.js')
const BQ = await import('../lib/browserQueue.js')
const { google } = await import('../mcp/connectors/google.js')
const { _resetBrowserSkills } = await import('../lib/browserSkills.js')
_resetBrowserSkills()

const up = await q('select 1').then(() => true, () => false)
const SEOYUN = crypto.randomUUID() // 한서윤
const live = []
after(async () => {
  for (const t of live) t.finish()
  fs.rmSync(skillsDir, { recursive: true, force: true })
  if (up) {
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id = $1)', [SEOYUN])
    await q('delete from pro_threads where user_id = $1', [SEOYUN])
    await q('delete from pro_run_journal where user_id = $1', [SEOYUN]).catch(() => {})
  }
  await pool.end()
})

const FIRST = '달빛상사 대표님께 보냈던 컨설팅 계약서 찾아서 이번 일에 맞게 새 계약서 만들어 줘'
// a card as lib/agentBrowser.js startTask → lib/browser.js leaves it: the agent's task that only read, ended on Google's sign-in page
const agentCard = (more = {}) => ({ id: crypto.randomUUID(), thread_id: crypto.randomUUID(), content: { title: 'Google 드라이브 계약서 2건 다운로드', goal: '계약서 두 개를 받는다', state: 'done',
  byAgent: true, readOnly: true, readOnlyWhy: "the person's words name no site", sites: [], said: [FIRST], skill: 'google-drive',
  url: 'https://accounts.google.com/v3/signin/identifier', conv: 'conv-ra-1', did: [{ text: '로그인 화면을 봤다' }], ...more } })
const ended = (card) => ({ id: card.id, title: card.content.title, state: card.content.state, need: card.content.need || '', done: card.content.state === 'done',
  outcome: '로그인 화면이 나와 파일을 받지 못했어요.', closing: '', last: (card.content.did || []).map((d) => d.text), count: 0, card })

test('RA-U-01 다시시도의 갈래: 사람이 시작한 작업 · 내 사이트에서 일한 에이전트 작업 · 말이 없는 턴은 작업이 이어 가고, 읽기만 한 에이전트 작업은 다시 정해 — 내 계정으로 일하게 되면 그 결정으로 이어 가고, 다시 읽기만이면 에이전트에게', async () => {
  const calls = []
  const carry = (d) => async (x) => { calls.push(x); return d }
  const never = async () => { throw new Error('carry must not be asked') }
  // the person's own task (no byAgent): today's behaviour
  const own = ended({ id: crypto.randomUUID(), thread_id: 't', content: { title: '노트 정리', goal: '노트 정리', state: 'done' } })
  assert.deepEqual(await AB.retryRoute({ userId: 'u', threadId: 't', task: own, words: '다시시도' }, { carry: never }), { to: 'task' })
  // the agent's task that worked as the person on their site: goes on, as before (#196 — sites it had are kept)
  const acted = ended(agentCard({ readOnly: undefined, readOnlyWhy: undefined, sites: ['drive.google.com'] }))
  assert.deepEqual(await AB.retryRoute({ userId: 'u', threadId: 't', task: acted, words: '다시시도' }, { carry: never }), { to: 'task' })
  // …or stayed confined to the rule's sites
  const confined = ended(agentCard({ readOnly: undefined, sites: [], confined: ['notebooklm.google.com'] }))
  assert.deepEqual(await AB.retryRoute({ userId: 'u', threadId: 't', task: confined, words: '다시시도' }, { carry: never }), { to: 'task' })
  // no words of the person's (a turn Lite composed, a routine): the task goes on and reads only, as it did
  const card = agentCard()
  assert.deepEqual(await AB.retryRoute({ userId: 'u', threadId: 't', task: ended(card), words: '  ' }, { carry: never }), { to: 'task' })
  // the words decide it again to work as the person (#196): the task goes on with that decision — the first words and these, the card's skill
  // and the page it ended on
  const act = { act: true, sites: ['drive.google.com'], said: [FIRST, '드라이브에서 다시 해'], saidOwn: [FIRST, '드라이브에서 다시 해'] }
  const go = await AB.retryRoute({ userId: 'u', threadId: 't', task: ended(card), words: '드라이브에서 다시 해' }, { carry: carry(act), wordsOf: async (u, c) => c.content.said })
  assert.deepEqual(go, { to: 'task', decided: act })
  assert.deepEqual(calls.at(-1), { userId: 'u', threadId: 't', said: [FIRST], words: ['드라이브에서 다시 해'], skill: 'google-drive', startUrl: 'https://accounts.google.com/v3/signin/identifier' })
  // decided to read only again — the same browser with no sign-in: back to the agent, with the first request and why
  const back = await AB.retryRoute({ userId: 'u', threadId: 't', task: ended(card), words: '다시시도' },
    { carry: carry({ act: false, readOnlyWhy: "the person's words name no site" }), wordsOf: async (u, c) => c.content.said })
  assert.deepEqual(back, { to: 'agent', request: [FIRST], why: "the person's words name no site" })
  // (a decision that cannot be made: back to the agent too — it decides anything it starts again)
  const failed = await AB.retryRoute({ userId: 'u', threadId: 't', task: ended(card), words: '다시시도' }, { carry: never, wordsOf: async () => [FIRST] })
  assert.deepEqual(failed, { to: 'agent', request: [FIRST], why: "the person's words name no site" })
  // a card that went on with no site of the person's and was not confined (#196's carry case) is decided again too
  const noSite = ended(agentCard({ readOnly: undefined, readOnlyWhy: undefined, sites: [] }))
  assert.equal((await AB.retryRoute({ userId: 'u', threadId: 't', task: noSite, words: '다시시도' }, { carry: carry({ act: false, readOnlyWhy: 'x' }), wordsOf: async () => [] })).to, 'agent')
})

test('RA-U-02 에이전트에게 붙는 기록: 처음 요청 · 작업과 끝난 모양 · 읽기만 한 까닭 · 로그인 화면에서 끝남 · 다시 해도 읽기만 · 다른 길을 고르라는 말', () => {
  const card = agentCard()
  const note = AB.retryNote({ task: ended(card), request: [FIRST], why: "the person's words name no site" })
  assert.match(note, /^\[앞선 시도 — Lite 가 붙인 기록\]/)
  assert.ok(note.includes(`처음 요청(사람의 말): 「${FIRST}」`), note)
  assert.ok(note.includes('브라우저 작업: 「Google 드라이브 계약서 2건 다운로드」 — 끝남 · 결과: 로그인 화면이 나와 파일을 받지 못했어요.'), note)
  assert.ok(note.includes("읽기만 한 까닭: 로그인 없는 빈 브라우저에서 읽기만 했어요(the person's words name no site)"), note)
  assert.ok(note.includes('끝난 페이지: accounts.google.com — 로그인 화면이에요.'), note)
  assert.ok(note.includes("같은 작업을 다시 하면: 다시 로그인 없는 빈 브라우저에서 읽기만 해요(the person's words name no site)"), note)
  assert.match(note, /같은 브라우저 작업을 되풀이하지 말고 처음 요청을 이어서 하세요/)
  // a page that is no skill's sign-in page is named as it is — unless the task met a sign-in wall on it (the card's wall)
  const plain = AB.retryNote({ task: ended(agentCard({ url: 'https://intranet.example.test/files' })), request: [], why: 'x' })
  assert.ok(plain.includes('끝난 페이지: intranet.example.test\n') && !plain.includes('로그인 화면이에요'), plain)
  assert.ok(!plain.includes('처음 요청(사람의 말)'), '처음 말이 없는 카드는 그 줄이 없다')
  const walled = AB.retryNote({ task: ended(agentCard({ url: 'https://intranet.example.test/login', wall: { kind: 'login', host: 'intranet.example.test' } })), request: [], why: 'x' })
  assert.ok(walled.includes('끝난 페이지: intranet.example.test — 로그인 화면이에요.'), walled)
  const bot = AB.retryNote({ task: ended(agentCard({ url: 'https://shop.example.test/', wall: { kind: 'captcha', host: 'shop.example.test' } })), request: [], why: 'x' })
  assert.ok(bot.includes('사람인지 확인하는 화면'), bot)
})

// the Google connector as mcp/connectors.js CONNECTORS has it, with the connection given here (no vault)
const connectorWith = (sec) => [{ ...google, load: async () => sec }]
const SCOPES = (...names) => names.map((n) => `https://www.googleapis.com/auth/${n}`).join(' ')

test('RA-U-03 사람의 계정 도구: 스킬의 api · api_tools 가운데 연결돼 있고 권한이 있는 것만 — 연결이 없거나 권한이 없으면 없음, 서비스는 스킬이나 시작 주소의 호스트로', async () => {
  const sk = (await import('../lib/browserSkills.js')).browserSkill('google-drive')
  assert.equal(sk.api, 'google')
  assert.deepEqual(sk.apiTools, ['drive_search', 'drive_read', 'gmail_attachment_read'])
  const drive = connectorWith({ access_token: 'at', refresh_token: 'rt', scope: SCOPES('drive.readonly', 'gmail.readonly') })
  assert.deepEqual(await AB.apiToolsFor('u', { sk, startUrl: 'https://docs.google.com/document/d/abc/edit' }, { connectorsOf: async () => drive }), ['drive_search', 'drive_read', 'gmail_attachment_read'])
  // (no skill given: the start address's host finds the service)
  assert.deepEqual(await AB.apiToolsFor('u', { startUrl: 'https://drive.google.com/drive/my-drive' }, { connectorsOf: async () => drive }), ['drive_search', 'drive_read', 'gmail_attachment_read'])
  // a connection without the Drive scopes: only the tool it allows
  assert.deepEqual(await AB.apiToolsFor('u', { sk }, { connectorsOf: async () => connectorWith({ access_token: 'at', scope: SCOPES('gmail.readonly') }) }), ['gmail_attachment_read'])
  // not connected: none
  assert.deepEqual(await AB.apiToolsFor('u', { sk }, { connectorsOf: async () => connectorWith(null) }), [])
  // another service's task (NotebookLM — no api), a page on no skill's host, no connector of that name: none
  const nb = (await import('../lib/browserSkills.js')).browserSkill('notebooklm')
  assert.deepEqual(await AB.apiToolsFor('u', { sk: nb, startUrl: 'https://docs.google.com/document/d/abc' }, { connectorsOf: async () => drive }), [])
  assert.deepEqual(await AB.apiToolsFor('u', { startUrl: 'https://news.example.test/a' }, { connectorsOf: async () => drive }), [])
  assert.deepEqual(await AB.apiToolsFor('u', { sk }, { connectorsOf: async () => [] }), [])
})

async function room(userId) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title,conversation_id) values ($1,'project','달빛상사 계약',$2) returning id`, [userId, `conv-ra-${crypto.randomUUID()}`])
  return t.id
}
function liveTurn(userId, threadId, conv, said) {
  const t = turns.enqueue({ userId, threadId, conv })
  Object.assign(t, { agent: true, fromUser: true, started: true, said })
  live.push(t)
  return t
}
const runs = []
const run = (args) => { const id = crypto.randomUUID(); runs.push(args); args.onCard(id); return Promise.resolve({ state: 'done', summary: '', notes: [], taskId: id }) }

test('RA-U-04 로그인 없이 읽기만 하게 될 드라이브 작업은 시작하지 않고 사람의 계정 도구를 알려 준다 — 사람이 준 링크 · 내 계정으로 일하는 작업 · 연결이 없는 사람은 예전처럼', { skip: !up }, async () => {
  const tid = await room(SEOYUN)
  const conv = `conv-ra4-${crypto.randomUUID()}`
  await q('update pro_threads set conversation_id=$2 where id=$1', [tid, `${conv}-own`])
  liveTurn(SEOYUN, tid, conv, FIRST)
  const user = { id: SEOYUN, email: '', name: '한서윤' }
  const deps = { run, sitesOf: async () => [], planOf: async () => [], ruleOf: async () => null }
  const tools = ['drive_search', 'drive_read', 'gmail_attachment_read']
  const n0 = runs.length
  await assert.rejects(AB.startTask({ user, conv, goal: '계약서 두 개를 받는다', startUrl: 'https://docs.google.com/document/d/abc/edit', skill: 'google-drive' }, { ...deps, apiOf: async () => tools }),
    (e) => e.status === 409 && e.message.includes('시작하지 않았어요') && e.message.includes('drive_search, drive_read, gmail_attachment_read') && e.message.includes('다시 하지 마세요') && JSON.stringify(e.instead) === JSON.stringify(tools))
  assert.equal(runs.length, n0, '브라우저 작업이 돌지 않았다')
  // (no skill given, the Drive host itself: the same)
  await assert.rejects(AB.startTask({ user, conv, goal: '계약서를 받는다', startUrl: 'https://drive.google.com/file/d/abc' }, { ...deps, apiOf: async () => tools }), (e) => e.status === 409)
  assert.equal(runs.length, n0)
  // a link the person's own words give: read as before (a form or a file shared by link)
  liveTurn(SEOYUN, tid, `${conv}-link`, '이 설문 내용 읽어 줘 https://docs.google.com/forms/d/e/xyz/viewform')
  const linked = await AB.startTask({ user, conv: `${conv}-link`, goal: '설문을 읽는다', startUrl: 'https://docs.google.com/forms/d/e/xyz/viewform' }, { ...deps, apiOf: async () => { throw new Error('must not be asked') } })
  assert.equal(linked.attended, false)
  assert.equal(runs.length, n0 + 1)
  AB._tasks.delete(linked.id)
  // a task that works as the person (their words name the Drive): runs as before
  liveTurn(SEOYUN, tid, `${conv}-acts`, '구글 드라이브에서 계약서 받아 줘')
  const acting = await AB.startTask({ user, conv: `${conv}-acts`, goal: '계약서를 받는다', skill: 'google-drive' }, { ...deps, sitesOf: async () => ['drive.google.com'], apiOf: async () => { throw new Error('must not be asked') } })
  assert.equal(acting.attended, true)
  AB._tasks.delete(acting.id)
  // the person has not connected Google (no tools of theirs read it): reads only, as before
  const plain = await AB.startTask({ user, conv, goal: '계약서를 받는다', startUrl: 'https://docs.google.com/document/d/abc/edit', skill: 'google-drive' }, { ...deps, apiOf: async () => [] })
  assert.equal(plain.attended, false)
  assert.equal(runs.at(-1).unattended, true)
  AB._tasks.delete(plain.id)
})

test('RA-U-05 Google 도구 설명: 사람 자신이 연결한 계정(회사 · 서비스 계정 아님) — 그 사람의 메일 · 드라이브 파일에는 다른 드라이브 · 메일 도구보다 먼저', () => {
  const named = Object.fromEntries(google.tools.map((t) => [t.name, t]))
  for (const n of ['gmail_search', 'gmail_read', 'gmail_attachment_read', 'drive_search', 'drive_read', 'drive_list']) {
    const d = named[n].description
    assert.ok(d.includes("this person's OWN Google account"), `${n}: ${d}`)
    assert.ok(d.includes('not a company or shared service account'), n)
    assert.ok(d.includes('before any other Drive or Gmail tool in your list'), n)
  }
  // (the earlier words stay: a browser task cannot open their Google)
  for (const n of ['gmail_read', 'drive_search']) assert.ok(named[n].description.includes("is not signed in to this person's Google"), n)
})

test('RA-U-06 끝난 작업의 줄은 카드의 필드를 함께 준다(누가 시작했는지 · 읽기만 · 처음 말) — 판정이 읽는 줄은 그대로', { skip: !up }, async () => {
  const tid = await room(SEOYUN)
  const c = agentCard().content
  await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','task',$2)`, [tid, JSON.stringify(c)])
  const [t] = await BQ.recentEnded(SEOYUN, tid)
  assert.ok(t, '끝난 작업')
  assert.deepEqual({ byAgent: t.card.content.byAgent, readOnly: t.card.content.readOnly, said: t.card.content.said, thread: t.card.thread_id, id: t.card.id }, { byAgent: true, readOnly: true, said: [FIRST], thread: tid, id: t.id })
  assert.equal(BQ.taskLine(t, 0), '1. 「Google 드라이브 계약서 2건 다운로드」 — 끝남 · 마지막 동작: 로그인 화면을 봤다')
})
