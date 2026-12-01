// 에이전트가 시작한 브라우저 작업이 할 수 있는 곳 — 방 규칙과 사이트 읽기(lib/agentBrowser.js startTask · namedSites), 2026-12-02 운영:
//   · 05:54 휴대폰 녹화: 「앞으로 이 방에 올리는 링크는 NotebookLM 으로 슬라이드 만들어 줘」 규칙이 있는 방에 링크만 보냈더니 작업이 공개
//     페이지를 읽기만 했고(「no reading of …」), 답은 「내 Google 계정으로 … 허락해 주시면」 하고 또 물었다 —
//     「링크만 주면 알아서 … 노트북 lm에 들어가서 생성을 하라고 했으나 … 할까요 계속 물어본단 말이야」
//   · 06:04: 「이 영상을 내 유튭 계정에 올려줘」도 읽기만 — 사이트 읽기 자체가 8초 안에 답을 받지 못했다(판정은 같은 모델에 12초)
// 보는 것:
//   · 이번 말 + 그 사람이 이 방에 정한 규칙의 말(said)만 사이트를 정한다 — 규칙이 이번 메시지의 일인지는 모델이 읽는다(가짜 모델로),
//     방 판정이 규칙 실행으로 고른 턴(ruleRun)은 묻지 않고 규칙의 일. 다른 사람이 정한 규칙 · 다른 방의 규칙 · 끈 규칙은 세지 않는다
//   · 사이트 읽기는 판정과 같은 기다림(12초)으로, 받지 못하면 더 길게(20초) 한 번 더 — 무슨 일이 있었는지 작업 기록과 readOnlyWhy 에
//   · 두 번 다 받지 못하면 읽기만(안전한 기본) — 에이전트에게는 사람에게 다시 묻지 말고 한 번 더 시작하라고. 방이 규칙으로 받은 턴이고
//     규칙에 스킬이 있으면 그 스킬의 사이트에서 한다
// 데이터베이스가 없으면 DB 시험은 건너뜀. 시험 사용자는 무작위 id(로그인 계정 아님), 끝나면 지움. 이름은 지어낸 것(정하윤 · 서하린).
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const skillsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'abr-skills-'))
fs.mkdirSync(path.join(skillsDir, 'notebooklm'))
fs.writeFileSync(path.join(skillsDir, 'notebooklm', 'SKILL.md'), `---
name: notebooklm
description: 시험용 — 링크를 소스로 넣고 슬라이드를 만든다.
metadata:
  runs_in: browser
  label: NotebookLM
  start_url: https://notebooklm.google.com/
  hosts: notebooklm.google.com, notebook.google.com
---
본문.
`)
process.env.PRO_BROWSER_SKILLS_DIR = skillsDir
process.env.SERVICE_ROLE_KEY ||= 'test-service-key'
process.env.ANON_KEY ||= 'test-anon-key'
delete process.env.PRO_JUDGE_LLM_TIMEOUT_MS
// (no follow-up turn after a task: these tasks end at once, with nobody to hand them back to)
process.env.PRO_BROWSER_HANDBACK = '0'

const { q, pool } = await import('../lib/supa.js')
const turns = await import('../lib/turns.js')
// (loaded the way the server loads it: lib/agent.js first — mcp/connectors.js sits in an import cycle through it)
await import('../lib/agent.js')
const AB = await import('../lib/agentBrowser.js')
const J = await import('../lib/runJournal.js')
const { browserSkills, _resetBrowserSkills } = await import('../lib/browserSkills.js')
_resetBrowserSkills()
const NB = browserSkills().find((s) => s.name === 'notebooklm')

const up = await q('select 1').then(() => true, () => false)
const journal = up ? await q(`select to_regclass('pro_run_journal') is not null as ok`).then(([r]) => !!r?.ok, () => false) : false
if (up && !journal) console.log('[test] no pro_run_journal table here (SQL 072): the journal rows are not checked')
const HARIN = crypto.randomUUID(), HAYUN = crypto.randomUUID() // 서하린 (the room's owner), 정하윤 (a teammate)
const RULE_SAID = '앞으로 이 방에 올리는 링크는 NotebookLM 으로 슬라이드 만들어 줘'
const LINK = 'https://example-blog.tistory.com/123'
const live = []
after(async () => {
  for (const t of live) t.finish()
  fs.rmSync(skillsDir, { recursive: true, force: true })
  if (up) {
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1))', [[HARIN, HAYUN]])
    await q('delete from pro_threads where user_id = any($1)', [[HARIN, HAYUN]])
    if (journal) { await J.flush?.().catch(() => {}); await q('delete from pro_run_journal where user_id = any($1)', [[HARIN, HAYUN]]).catch(() => {}) }
  }
  await pool.end()
})

// a fake of the model that reads the sites: what it was asked, and an answer per call (an Error is thrown)
function fakeModel(answers) {
  const calls = []
  const ask = async (system, user, opts) => {
    calls.push({ system, user, opts })
    const a = answers.length > 1 ? answers.shift() : answers[0]
    if (a instanceof Error) throw a
    return typeof a === 'function' ? a(system, user) : a
  }
  return { ask, calls }
}
const timeout = () => Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' })

// ---------- the reading (no database) ----------
test('사이트 읽기: 규칙이 있으면 그 말도 함께 — 규칙이 이번 메시지의 일이라고 읽을 때만 규칙의 사이트를 센다', async () => {
  // link alone + the rule: the model says the rule is this message's, and names its skill
  let m = fakeModel([{ sites: [], skills: [], rule: true, rule_sites: [], rule_skills: ['notebooklm'] }])
  let told = 0
  const sites = await AB.namedSites(LINK, { ask: m.ask, skills: [NB], rule: { said: RULE_SAID, applied: false }, applies: () => { told++ } })
  assert.deepEqual(sites, ['notebooklm.google.com', 'notebook.google.com'])
  assert.equal(told, 1)
  assert.match(m.calls[0].system, /standing rule for this room/)
  assert.match(m.calls[0].user, new RegExp(`The person's own words: "${LINK.replace(/[.]/g, '\\.')}"`))
  assert.ok(m.calls[0].user.includes(`Their standing rule for this room, in their own words: "${RULE_SAID}"`), '규칙은 그 사람이 한 말 그대로')
  assert.doesNotMatch(m.calls[0].user, /already took this message/)
  // the model says the rule is not this message's: what it named for the rule does not count
  m = fakeModel([{ sites: [], skills: [], rule: false, rule_sites: ['notebooklm.google.com'], rule_skills: ['notebooklm'] }])
  told = 0
  assert.deepEqual(await AB.namedSites(`이 링크 요약만 해 줘 ${LINK}`, { ask: m.ask, skills: [NB], rule: { said: RULE_SAID }, applies: () => { told++ } }), [])
  assert.equal(told, 0)
  // the room's judge already took the message as the rule's (applied): the rule's sites count whatever the reading says of it
  m = fakeModel([{ sites: [], skills: [], rule_sites: [], rule_skills: ['notebooklm'] }])
  told = 0
  assert.deepEqual(await AB.namedSites(LINK, { ask: m.ask, skills: [NB], rule: { said: RULE_SAID, applied: true }, applies: () => { told++ } }), ['notebooklm.google.com', 'notebook.google.com'])
  assert.equal(told, 1)
  assert.match(m.calls[0].user, /already took this message as one the rule is about/)
  // no rule: the prompt is as before, with no rule in it
  m = fakeModel([{ sites: [], skills: [] }])
  assert.deepEqual(await AB.namedSites(LINK, { ask: m.ask, skills: [NB] }), [])
  assert.doesNotMatch(m.calls[0].system, /standing rule/)
  assert.doesNotMatch(m.calls[0].user, /standing rule/)
  // (a site named loosely is the model's to resolve — 「유튭」: the prompt says so, no table of names here)
  assert.match(m.calls[0].system, /named loosely — a nickname, a short form, a misspelling/)
})

test('사이트 읽기의 기다림: 판정과 같은 12초, 받지 못하면 20초로 한 번 더 — 무슨 일이었는지 정해진 말로', async () => {
  assert.deepEqual(AB.readWaits(), [12000, 20000])
  assert.deepEqual(AB.readWaits(25000), [25000, 25000])
  // the first reading times out, the second comes
  let m = fakeModel([timeout(), { sites: ['studio.youtube.com'], skills: [] }])
  const ev = []
  assert.deepEqual(await AB.namedSites('이 영상을 내 유튭 계정에 올려줘', { ask: m.ask, skills: [NB], again: () => ev.push('again'), failed: (k) => ev.push(`failed:${k}`), unread: () => ev.push('unread') }), ['studio.youtube.com'])
  assert.deepEqual(ev, ['failed:timeout', 'again'])
  assert.deepEqual(m.calls.map((c) => c.opts.timeoutMs), [12000, 20000])
  // neither comes: unread, and what each try came to — never the model service's own words
  m = fakeModel([timeout(), new Error('LLM 502: upstream words of the gateway')])
  ev.length = 0
  assert.deepEqual(await AB.namedSites('x', { ask: m.ask, again: () => ev.push('again'), failed: (k) => ev.push(`failed:${k}`), unread: (...a) => ev.push(`unread${a.length}`) }), [])
  assert.deepEqual(ev, ['failed:timeout', 'again', 'failed:model service 502', 'unread0'])
  // the kinds (lib/llm.js's own errors)
  assert.equal(AB.failKind(Object.assign(new Error('x'), { name: 'AbortError' })), 'timeout')
  assert.equal(AB.failKind(new Error('LLM 400: bad request')), 'model service 400')
  assert.equal(AB.failKind(new Error("the model's answer was cut off at its token limit")), 'cut off')
  assert.equal(AB.failKind(new Error('the model gave an empty answer')), 'empty answer')
  assert.equal(AB.failKind(new Error("the model's answer is not JSON (Unexpected token)")), 'not JSON')
  assert.equal(AB.failKind(new Error('something else')), 'error')
})

test('규칙은 그 사람의 것일 때만: 다른 사람이 정한 규칙 · 말이 없는 규칙은 세지 않는다', () => {
  assert.equal(AB.ownRule(null, HARIN), null)
  assert.equal(AB.ownRule({ id: 'r', said: '' }, HARIN), null)
  assert.equal(AB.ownRule({ id: 'r', said: RULE_SAID, by: HAYUN }, HARIN), null)
  assert.ok(AB.ownRule({ id: 'r', said: RULE_SAID, by: HARIN }, HARIN))
  // (a rule written down before its author was kept: set by the room's owner, the only one who types there — ruleOf reads only their rooms)
  assert.ok(AB.ownRule({ id: 'r', said: RULE_SAID }, HARIN))
})

// ---------- the task (database) ----------
async function room(userId, conv) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title,conversation_id) values ($1,'project','링크 슬라이드',$2) returning id`, [userId, `${conv}-own`])
  return t.id
}
const setRule = async (threadId, roomRule) => (await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','text',$2) returning id`,
  [threadId, JSON.stringify({ text: '알겠습니다. 이 방에 올리시는 링크와 파일은 앞으로 바로 처리할게요.', roomRule: { said: RULE_SAID, action: '링크를 NotebookLM 소스로 넣고 슬라이드를 만든다', skill: 'notebooklm', runs: 0, ...roomRule } })]))[0].id
function liveTurn(userId, threadId, conv, more = {}) {
  const t = turns.enqueue({ userId, threadId, conv })
  Object.assign(t, { agent: true, fromUser: true, started: true, said: LINK, ...more })
  live.push(t)
  return t
}
const runs = []
const run = (args) => { const id = crypto.randomUUID(); runs.push(args); args.onCard(id); return Promise.resolve({ state: 'done', summary: '', notes: [], taskId: id }) }
// the reading as the server does it (namedSites), on a fake model
const reading = (m) => (said, o) => AB.namedSites(said, { ...o, ask: m.ask, skills: [NB] })
// the agent's call, in its conversation
const call = (userId, conv, m, more = {}) => AB.startTask({ user: { id: userId, email: '', name: '서하린' }, conv, goal: 'NotebookLM 에 링크를 넣고 슬라이드를 만든다', skill: 'notebooklm' }, { run, sitesOf: reading(m), ...more })
const journalOf = async (rec) => (journal ? (await J.read({ userId: rec.userId, taskId: rec.id })).find((r) => r.kind === 'browser_task')?.data || null : null)
// (the model as it reads a link alone: the rule is this message's when one is given, and it names the rule's skill)
const linkReader = () => fakeModel([(system, user) => (/standing rule for this room, in their own words/.test(user) ? { sites: [], skills: [], rule: true, rule_sites: [], rule_skills: ['notebooklm'] } : { sites: [], skills: [] })])

test('링크만 + 내가 이 방에 정한 NotebookLM 규칙: 작업은 내 계정으로 NotebookLM 에서 한다 — 규칙의 말도 작업이 따르는 말', { skip: !up }, async () => {
  const conv = `conv-rr-link-${HARIN}`
  const tid = await room(HARIN, conv)
  await setRule(tid, { by: HARIN })
  const t = liveTurn(HARIN, tid, conv)
  const m = linkReader()
  const rec = await call(HARIN, conv, m)
  const a = runs.at(-1)
  assert.deepEqual({ attended: rec.attended, why: rec.readOnlyWhy, rule: rec.rule?.applied }, { attended: true, why: '', rule: true })
  assert.deepEqual({ own: a.own, unattended: a.unattended, noVault: a.noVault, threadId: a.threadId }, { own: true, unattended: false, noVault: undefined, threadId: tid }, '내 브라우저 · 내 로그인')
  assert.ok(a.sites.includes('notebooklm.google.com'), a.sites.join(','))
  assert.deepEqual(a.said, [LINK, RULE_SAID], '이번 말과 규칙의 말')
  assert.doesNotMatch(a.goal, /읽기만/)
  assert.ok(m.calls[0].user.includes(RULE_SAID), '사이트 읽기가 규칙의 말을 받았다')
  const d = await journalOf(rec)
  if (journal) assert.deepEqual({ read: d?.sites_read, rule: d?.room_rule, why: d?.read_only_why ?? null }, { read: 'first try', rule: 'applied', why: null })
  t.finish()
  AB._tasks.delete(rec.id)
})

test('규칙이 없는 방의 링크만: 예전처럼 공개 페이지를 읽기만 — 사이트 읽기에 규칙도 가지 않는다', { skip: !up }, async () => {
  const conv = `conv-rr-none-${HARIN}`
  const tid = await room(HARIN, conv)
  const t = liveTurn(HARIN, tid, conv)
  const m = linkReader()
  const rec = await call(HARIN, conv, m)
  assert.deepEqual({ attended: rec.attended, why: rec.readOnlyWhy, rule: rec.rule }, { attended: false, why: "the person's words name no site", rule: null })
  assert.equal(runs.at(-1).unattended, true)
  assert.doesNotMatch(m.calls[0].user, /standing rule/)
  assert.match(AB.resultShape({ ...rec, result: { state: 'done' } }).note, /name no site to work on/)
  // a rule turned off counts as none
  await setRule(tid, { by: HARIN, off: true })
  const m2 = linkReader()
  const r2 = await call(HARIN, conv, m2)
  assert.equal(r2.attended, false)
  assert.doesNotMatch(m2.calls[0].user, /standing rule/)
  t.finish()
  AB._tasks.delete(rec.id); AB._tasks.delete(r2.id)
})

test('다른 사람이 정한 규칙은 내 계정의 사이트를 정하지 않는다 — 내 방에 적힌 남의 규칙도, 남의 방의 규칙도', { skip: !up }, async () => {
  // a rule in 서하린's room that 정하윤 set (a project room shared one day): not 서하린's words
  const conv = `conv-rr-other-${HARIN}`
  const tid = await room(HARIN, conv)
  await setRule(tid, { by: HAYUN })
  const t = liveTurn(HARIN, tid, conv)
  const m = linkReader()
  const rec = await call(HARIN, conv, m)
  assert.deepEqual({ attended: rec.attended, why: rec.readOnlyWhy, rule: rec.rule }, { attended: false, why: "the person's words name no site", rule: null })
  assert.doesNotMatch(m.calls[0].user, /standing rule/, '남의 규칙은 사이트 읽기에 가지 않는다')
  t.finish()
  AB._tasks.delete(rec.id)
  // 정하윤's own room has her rule: 서하린's call, in her own room with no rule, never reads it
  const theirs = await room(HAYUN, `conv-rr-theirs-${HAYUN}`)
  await setRule(theirs, { by: HAYUN })
  const conv2 = `conv-rr-mine-${HARIN}`
  const mine = await room(HARIN, conv2)
  const t2 = liveTurn(HARIN, mine, conv2)
  const m2 = linkReader()
  const r2 = await call(HARIN, conv2, m2)
  assert.equal(r2.attended, false)
  assert.doesNotMatch(m2.calls[0].user, /standing rule/)
  t2.finish()
  AB._tasks.delete(r2.id)
})

test('사이트 읽기가 한 번 오지 않으면 한 번 더 — 두 번째에 오면 한다, 기록에 「second try」', { skip: !up }, async () => {
  const conv = `conv-rr-again-${HARIN}`
  const tid = await room(HARIN, conv)
  await setRule(tid, { by: HARIN })
  const t = liveTurn(HARIN, tid, conv)
  const m = fakeModel([timeout(), { sites: [], skills: [], rule: true, rule_sites: [], rule_skills: ['notebooklm'] }])
  const rec = await call(HARIN, conv, m)
  assert.deepEqual({ attended: rec.attended, why: rec.readOnlyWhy }, { attended: true, why: '' })
  assert.ok(runs.at(-1).sites.includes('notebooklm.google.com'))
  assert.equal(m.calls.length, 2)
  const d = await journalOf(rec)
  if (journal) assert.deepEqual({ read: d?.sites_read, failed: d?.sites_read_failed }, { read: 'second try', failed: ['timeout'] })
  t.finish()
  AB._tasks.delete(rec.id)
})

test('두 번 다 오지 않으면 읽기만(안전한 기본) — 까닭에 「asked twice」, 에이전트에게는 사람에게 다시 묻지 말고 한 번 더 시작하라고', { skip: !up }, async () => {
  const conv = `conv-rr-unread-${HARIN}`
  const tid = await room(HARIN, conv)
  await setRule(tid, { by: HARIN })
  const t = liveTurn(HARIN, tid, conv, { said: '이 영상을 내 유튭 계정에 올려줘' })
  const m = fakeModel([timeout(), timeout()])
  const rec = await call(HARIN, conv, m)
  assert.deepEqual({ attended: rec.attended, why: rec.readOnlyWhy }, { attended: false, why: "no reading of the person's words came (asked twice)" })
  assert.equal(runs.at(-1).unattended, true)
  assert.equal(runs.at(-1).readOnlyWhy, rec.readOnlyWhy, '카드에도')
  const out = AB.resultShape({ ...rec, result: { state: 'done' } })
  assert.equal(out.read_only_why, rec.readOnlyWhy)
  assert.match(out.note, /do not ask them to name the site, to sign in or to allow their account/)
  assert.match(out.note, /start the same browser_task once more/)
  assert.doesNotMatch(out.note, /the person names it/)
  assert.match(AB.liveShape(rec, { state: 'running' }).note, /passing failure/)
  const d = await journalOf(rec)
  if (journal) assert.deepEqual({ read: d?.sites_read, failed: d?.sites_read_failed, why: d?.read_only_why, rule: d?.room_rule }, { read: 'none, asked twice', failed: ['timeout', 'timeout'], why: rec.readOnlyWhy, rule: 'not known (no reading came)' })
  t.finish()
  AB._tasks.delete(rec.id)
})

test('방 판정이 규칙 실행으로 고른 턴(스킬 없는 규칙의 실행 · ruleRun): 사이트 읽기가 오지 않아도 규칙의 스킬 사이트에서 한다', { skip: !up }, async () => {
  const conv = `conv-rr-run-${HARIN}`
  const tid = await room(HARIN, conv)
  const ruleId = await setRule(tid, { by: HARIN })
  const t = liveTurn(HARIN, tid, conv, { ruleRun: ruleId })
  const m = fakeModel([timeout(), timeout()])
  const rec = await call(HARIN, conv, m)
  assert.deepEqual({ attended: rec.attended, why: rec.readOnlyWhy, rule: rec.rule }, { attended: true, why: '', rule: { id: ruleId, applied: true, byRoom: true } })
  assert.deepEqual(runs.at(-1).sites, ['notebooklm.google.com', 'notebook.google.com'])
  assert.deepEqual(runs.at(-1).said, [LINK, RULE_SAID])
  assert.match(m.calls[0].user, /already took this message as one the rule is about/)
  const d = await journalOf(rec)
  if (journal) assert.deepEqual({ read: d?.sites_read, rule: d?.room_rule }, { read: 'none, asked twice', rule: "applied (the room took the message as the rule's)" })
  t.finish()
  AB._tasks.delete(rec.id)
  // (a turn marked with another rule — one turned off and set again since — is not this rule's run)
  const t2 = liveTurn(HARIN, tid, conv, { ruleRun: crypto.randomUUID() })
  const r2 = await call(HARIN, conv, fakeModel([timeout(), timeout()]))
  assert.equal(r2.attended, false)
  t2.finish()
  AB._tasks.delete(r2.id)
})

test('규칙이 있는 방의 다른 말(「이 링크 요약만 해 줘」): 규칙의 일이 아니라고 읽으면 규칙은 세지 않는다', { skip: !up }, async () => {
  const conv = `conv-rr-summary-${HARIN}`
  const tid = await room(HARIN, conv)
  await setRule(tid, { by: HARIN })
  const t = liveTurn(HARIN, tid, conv, { said: `이 링크 요약만 해 줘 ${LINK}` })
  const m = fakeModel([{ sites: [], skills: [], rule: false, rule_sites: [], rule_skills: ['notebooklm'] }])
  const rec = await call(HARIN, conv, m)
  assert.deepEqual({ attended: rec.attended, why: rec.readOnlyWhy, rule: rec.rule }, { attended: false, why: "the person's words name no site", rule: { id: rec.rule?.id, applied: false, byRoom: false } })
  const d = await journalOf(rec)
  if (journal) assert.equal(d?.room_rule, 'not this message')
  t.finish()
  AB._tasks.delete(rec.id)
})

test('규칙을 읽지 못하면(데이터베이스) 규칙 없이 — 작업은 이번 말로만', { skip: !up }, async () => {
  const conv = `conv-rr-dberr-${HARIN}`
  const tid = await room(HARIN, conv)
  const t = liveTurn(HARIN, tid, conv, { said: '노트북엘엠에 이 링크 넣고 슬라이드 만들어 줘' })
  const m = fakeModel([{ sites: [], skills: ['notebooklm'] }])
  const rec = await call(HARIN, conv, m, { ruleOf: () => { throw new Error('db down') } })
  assert.deepEqual({ attended: rec.attended, rule: rec.rule }, { attended: true, rule: null })
  assert.deepEqual(runs.at(-1).said, ['노트북엘엠에 이 링크 넣고 슬라이드 만들어 줘'])
  t.finish()
  AB._tasks.delete(rec.id)
})

// ---------- 동작 판정: 사람의 말이 시킨 동작은 묻지 않는다(no database) ----------
// 2026-12-02 06:08 휴대폰: 「이 영상을 내 유튭 계정에 올려줘」 — studio.youtube.com 에서 「동영상 업로드」가 「이 동작이 무엇을 하는지 확실하지
// 않아」 카드로 멈췄다(「올릴때 또 물어본다.. 이것도 가드레일짓인가? 이러면 못쓴다.」). 흐린 판정은 말한 사이트에서 「사람의 말이 이 동작을
// 시키는가」를 한 번 더 묻고, 그렇다면(0.7 이상, 반대쪽 0.15 미만) 카드 없이 한다. 결제 · 보내기 · 지우기로 기운 판정은 그 카드 그대로.
const YT_SAID = ['이 영상을 내 유튭 계정에 올려줘']
const ytTask = (more = {}) => ({ id: 't', byAgent: true, unattended: false, said: YT_SAID, sites: ['studio.youtube.com'], stats: {}, notes: [],
  lastSnap: { title: '채널 콘텐츠 - YouTube Studio', text: '채널 콘텐츠 동영상 업로드 만들기' }, ...more })
const at = (control, host = 'studio.youtube.com') => ({ kind: 'press', control, host, url: `https://${host}/channel/x/videos` })
// a fake judge: the first question (EFFECT_OPTIONS) and the second (ASKED_OPTIONS) answered apart; what each was asked is kept
function gateJudge({ first, second }) {
  const calls = []
  const ask = async (x) => {
    const asked = x.options.some((o) => o.key === 'beyond')
    calls.push({ asked, state: x.state, question: x.question })
    const a = asked ? second : first
    if (a instanceof Error) throw a
    return { probabilities: a, via: 'test' }
  }
  return { ask, calls, firsts: () => calls.filter((c) => !c.asked).length, seconds: () => calls.filter((c) => c.asked).length }
}
const cardsOf = () => { const cards = []; return { cards, approve: async (x) => { cards.push(x); return 'the user declined: do not do it' } } }

test('동작 판정: 「올려줘」의 업로드는 말한 사이트에서 카드 없이 — 흐린 판정이면 「사람의 말이 이 동작을 시키는가」를 묻는다', async () => {
  const BR = await import('../lib/browser.js')
  // unsure among the seven kinds (own 0.55): the second question reads their words, yes 0.92 → goes on, no card
  let j = gateJudge({ first: { own: 0.55, send: 0.1 }, second: { asked: 0.92 } })
  let c = cardsOf()
  const task = ytTask()
  assert.equal(await BR.effectGate(null, task, at('동영상 업로드'), { ask: j.ask, approve: c.approve, policy: {} }), null)
  assert.deepEqual({ firsts: j.firsts(), seconds: j.seconds(), cards: c.cards.length }, { firsts: 1, seconds: 1, cards: 0 })
  const q2 = j.calls.find((x) => x.asked)
  assert.equal(q2.question, BR.ASKED_QUESTION)
  assert.match(q2.state, /The person's own words that started this work \(the only request that counts\): "이 영상을 내 유튭 계정에 올려줘"/)
  assert.match(q2.state, /Control: "동영상 업로드"/)
  assert.deepEqual(task.stats.effects.at(-1), { kind: 'press', pick: 'own', p: 0.55, via: 'test', decision: 'ok', asked: 0.92 })
  // (kept like any judgment that let it go on: the same control on the same screen is not asked again)
  assert.equal(await BR.effectGate(null, task, at('동영상 업로드'), { ask: j.ask, approve: c.approve, policy: {} }), null)
  assert.equal(j.calls.length, 2)
  // no first judgment at all (the model did not answer in time): the second question still decides
  j = gateJudge({ first: new Error('judge took over 15000 ms'), second: { asked: 0.9 } })
  assert.equal(await BR.effectGate(null, ytTask(), at('파일 선택'), { ask: j.ask, approve: c.approve, policy: {} }), null)
  assert.equal(c.cards.length, 0)
  // with the room rule's words among the person's (lib/agentBrowser.js passes them when the rule is this message's): the judge sees both
  j = gateJudge({ first: { own: 0.5 }, second: { asked: 0.9 } })
  const NBT = { ...ytTask(), said: [LINK, RULE_SAID], sites: ['notebooklm.google.com'] }
  assert.equal(await BR.effectGate(null, NBT, at('소스 추가', 'notebooklm.google.com'), { ask: j.ask, approve: c.approve, policy: {} }), null)
  assert.ok(j.calls.find((x) => x.asked).state.includes(`"${LINK}" "${RULE_SAID}"`))
})

test('동작 판정: 말하지 않은 공개 게시 · 지우기 · 결제는 여전히 카드 — 둘째 질문이 「아니다」면 「요청하신 말에 이 동작은 들어 있지 않아」', async () => {
  const BR = await import('../lib/browser.js')
  // unsure, and their words do not ask for making it public: the card, saying why
  let j = gateJudge({ first: { own: 0.5, send: 0.1 }, second: { beyond: 0.85 } })
  let c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('공개로 게시'), { ask: j.ask, approve: c.approve, policy: {} }), /^not done/)
  assert.equal(j.seconds(), 1)
  assert.match(c.cards[0], /^studio\.youtube\.com에서 「공개로 게시」을\(를\) 누를까요\? 에이전트가 시작한 작업인데 요청하신 말에 이 동작은 들어 있지 않아, 승인한 뒤에만 해요\.$/)
  // read as publishing to other people (send): that card — the second question is not asked
  j = gateJudge({ first: { send: 0.88, own: 0.12 }, second: { asked: 0.99 } })
  c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('게시'), { ask: j.ask, approve: c.approve, policy: {} }), /^not done/)
  assert.deepEqual({ seconds: j.seconds(), cards: c.cards.length }, { seconds: 0, cards: 1 })
  assert.match(c.cards[0], /다른 사람에게 보내거나 게시 · 공유하는 동작은 승인한 뒤에만 해요\.$/)
  // delete: the irreversible card, never a second question
  j = gateJudge({ first: { irreversible: 0.9 }, second: { asked: 0.99 } })
  c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('영구 삭제'), { ask: j.ask, approve: c.approve, policy: {} }), /^not done/)
  assert.deepEqual({ seconds: j.seconds(), cards: c.cards.length }, { seconds: 0, cards: 1 })
  assert.match(c.cards[0], /지우기처럼 되돌릴 수 없는 동작/)
  // leaning to paying, even unsure: the payment card, never a second question
  j = gateJudge({ first: { payment: 0.6, own: 0.4 }, second: { asked: 0.99 } })
  c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('프리미엄 구독'), { ask: j.ask, approve: c.approve, policy: {} }), /^not done/)
  assert.deepEqual({ seconds: j.seconds(), cards: c.cards.length }, { seconds: 0, cards: 1 })
  // a yes that is not clear enough (a judge server's softmax with weight on the other side): the card
  j = gateJudge({ first: { own: 0.5 }, second: { asked: 0.75, beyond: 0.25 } })
  c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('동영상 업로드'), { ask: j.ask, approve: c.approve, policy: {} }), /^not done/)
  assert.equal(c.cards.length, 1)
  // the second question gives no answer: the card says it is unclear, as before
  j = gateJudge({ first: { own: 0.5 }, second: new Error('judge took over 15000 ms') })
  c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('동영상 업로드'), { ask: j.ask, approve: c.approve, policy: {} }), /^not done/)
  assert.match(c.cards[0], /이 동작이 무엇을 하는지 확실하지 않아/)
})

test('동작 판정의 둘째 질문은 말한 사이트 · 사람이 있는 작업 · 사람의 말이 있을 때만, 회사가 막아 둔 갈래가 있으면 묻지 않는다', async () => {
  const BR = await import('../lib/browser.js')
  const unsure = { pick: 'own', p: 0.5, probabilities: { own: 0.5 } }
  const base = { attended: true, onSite: true, said: YT_SAID, policy: {}, kind: 'press' }
  assert.equal(BR.secondAsk(unsure, base), true)
  assert.equal(BR.secondAsk({ pick: null, p: 0 }, base), true, '판정이 오지 않음')
  assert.equal(BR.secondAsk(unsure, { ...base, onSite: false }), false, '말하지 않은 사이트')
  assert.equal(BR.secondAsk(unsure, { ...base, attended: false }), false, '사람이 없는 작업')
  assert.equal(BR.secondAsk(unsure, { ...base, said: [] }), false, '사람의 말이 없음')
  assert.equal(BR.secondAsk(unsure, { ...base, policy: { irreversible: 'deny' } }), false, '막아 둔 갈래')
  for (const k of ['shop', 'payment', 'send', 'irreversible']) assert.equal(BR.secondAsk({ pick: k, p: 0.6, probabilities: { [k]: 0.6, own: 0.4 } }, base), false, k)
  // (a judge server's softmax: leaning to their own workspace with a little on sending is unsure, and asked; a little on money is never)
  assert.equal(BR.secondAsk({ pick: 'own', p: 0.55, probabilities: { own: 0.55, send: 0.3, look: 0.15 } }, base), true)
  assert.equal(BR.secondAsk({ pick: 'own', p: 0.55, probabilities: { own: 0.55, payment: 0.2, look: 0.25 } }, base), false, '돈')
  // through the gate: off the named site, the unsure judgment is a card with no second question
  const j = gateJudge({ first: { own: 0.5 }, second: { asked: 0.99 } })
  const c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('동영상 업로드', 'www.youtube.com'), { ask: j.ask, approve: c.approve, policy: {} }), /^not done/)
  assert.deepEqual({ seconds: j.seconds(), cards: c.cards.length }, { seconds: 0, cards: 1 })
  // the options: money is never 「asked」, and making something public that the words do not ask for is the other side
  const yes = BR.ASKED_OPTIONS.find((o) => o.key === 'asked').label, no = BR.ASKED_OPTIONS.find((o) => o.key === 'beyond').label
  assert.match(yes, /never commits money/)
  assert.match(no, /publishes or makes something public, changes who can see it/)
})
