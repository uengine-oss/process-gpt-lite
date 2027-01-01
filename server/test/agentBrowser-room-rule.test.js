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
  sign_in: accounts.google.com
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
  assert.deepEqual(a.sites, ['notebooklm.google.com', 'notebook.google.com'])
  // (its sites came only from the rule: it stays on them and the skill's sign-in host — lib/browser.js leaveGate)
  assert.deepEqual(a.confined, ['notebooklm.google.com', 'notebook.google.com', 'accounts.google.com'])
  assert.deepEqual(a.said, [LINK, RULE_SAID], '이번 말과 규칙의 말')
  assert.doesNotMatch(a.goal, /읽기만/)
  assert.ok(m.calls[0].user.includes(RULE_SAID), '사이트 읽기가 규칙의 말을 받았다')
  const d = await journalOf(rec)
  if (journal) assert.deepEqual({ read: d?.sites_read, rule: d?.room_rule, why: d?.read_only_why ?? null }, { read: 'first try', rule: 'applied', why: null })
  AB._tasks.delete(rec.id)
  // the rule gave the only sites: another task the agent starts in that turn — for the page the link opens, no skill — only reads
  // (independent review: the rule's site must not make every task of the turn the person's own)
  const m2 = linkReader()
  const r2 = await AB.startTask({ user: { id: HARIN, email: '', name: '서하린' }, conv, goal: '링크의 글을 읽어 요약한다', startUrl: LINK }, { run, sitesOf: reading(m2) })
  assert.deepEqual({ attended: r2.attended, why: r2.readOnlyWhy, unattended: runs.at(-1).unattended, noVault: runs.at(-1).noVault },
    { attended: false, why: "the room's rule names another site than this task's", unattended: true, noVault: true })
  assert.match(AB.resultShape({ ...r2, result: { state: 'done' } }).note, /come from the room's rule or the project's plan the person set, and this task is not for one of them/)
  const d2 = await journalOf(r2)
  if (journal) assert.equal(d2?.room_rule, "applied, not to this task's site")
  AB._tasks.delete(r2.id)
  // …and one that starts on the rule's site, with no skill, acts — confined to the rule's sites (no skill: no sign-in host of its own)
  const r3 = await AB.startTask({ user: { id: HARIN, email: '', name: '서하린' }, conv, goal: '노트북을 만든다', startUrl: 'https://notebooklm.google.com/' }, { run, sitesOf: reading(linkReader()) })
  assert.deepEqual({ attended: r3.attended, confined: runs.at(-1).confined }, { attended: true, confined: ['notebooklm.google.com', 'notebook.google.com', 'accounts.google.com'] })
  AB._tasks.delete(r3.id)
  // a reading that names the link's own host as this message's site (the rule is this message's): the link is the rule's object, not a
  // place to work — the link-reading task still only reads, and the rule's task is still confined (independent review)
  const hostReader = () => fakeModel([{ sites: ['example-blog.tistory.com'], skills: [], rule: true, rule_sites: [], rule_skills: ['notebooklm'] }])
  const r4 = await AB.startTask({ user: { id: HARIN, email: '', name: '서하린' }, conv, goal: '링크의 글을 읽어 요약한다', startUrl: LINK }, { run, sitesOf: reading(hostReader()) })
  assert.deepEqual({ attended: r4.attended, why: r4.readOnlyWhy }, { attended: false, why: "the room's rule names another site than this task's" })
  AB._tasks.delete(r4.id)
  const r5 = await call(HARIN, conv, hostReader())
  assert.deepEqual({ attended: r5.attended, sites: runs.at(-1).sites, confined: runs.at(-1).confined },
    { attended: true, sites: ['notebooklm.google.com', 'notebook.google.com'], confined: ['notebooklm.google.com', 'notebook.google.com', 'accounts.google.com'] })
  AB._tasks.delete(r5.id)
  t.finish()
})

// 2026-12-02 (independent review of feat/service-hosts): a link alone in a room with the NotebookLM rule, read as a service whose skill has
// other hosts — a Google Docs link read as the Drive skill, a youtu.be link as YouTube's — must not leave that skill's other host
// (drive.google.com, studio.youtube.com) as this message's own site: the link-reading task would then act as the person, unconfined
const DRIVE = { name: 'google-drive', label: 'Google 드라이브', hosts: ['drive.google.com', 'docs.google.com'], signIn: 'accounts.google.com', sharedContent: ['docs.google.com'] }
const YT = { name: 'youtube-studio', label: 'YouTube', hosts: ['studio.youtube.com', 'youtube.com', 'youtu.be'], signIn: 'accounts.google.com', sharedContent: [] }
const skillsOf = () => [NB, DRIVE, YT]
const readingWith = (m) => (said, o) => AB.namedSites(said, { ...o, ask: m.ask, skills: [NB, DRIVE, YT] })
test('규칙이 있는 방의 링크가 다른 호스트를 가진 서비스(드라이브의 문서 · YouTube 짧은 주소)로 읽혀도 — 그 서비스의 호스트는 이번 말의 사이트가 아니다: 링크를 읽는 작업은 읽기만, 규칙의 작업은 규칙의 사이트에 머문다', { skip: !up }, async () => {
  const conv = `conv-rr-svc-${HARIN}`
  const tid = await room(HARIN, conv)
  await setRule(tid, { by: HARIN })
  // (m.youtube.com: a host under one of the skill's hosts is that service too — confirmation review)
  for (const [link, skill] of [['https://docs.google.com/document/d/XYZ/edit', 'google-drive'], ['https://youtu.be/abc123XYZ', 'youtube-studio'], ['https://m.youtube.com/watch?v=abc', 'youtube-studio']]) {
    const t = liveTurn(HARIN, tid, conv, { said: link })
    // (the model reads the link as its service's skill, and the rule as this message's)
    const svcReader = () => fakeModel([{ sites: [], skills: [skill], rule: true, rule_sites: [], rule_skills: ['notebooklm'] }])
    const r1 = await AB.startTask({ user: { id: HARIN, email: '', name: '서하린' }, conv, goal: '링크의 글을 읽어 요약한다', startUrl: link }, { run, sitesOf: readingWith(svcReader()), skillsOf })
    assert.deepEqual({ attended: r1.attended, why: r1.readOnlyWhy, unattended: runs.at(-1).unattended }, { attended: false, why: "the room's rule names another site than this task's", unattended: true }, `${skill}: 링크를 읽는 작업은 읽기만`)
    AB._tasks.delete(r1.id)
    const r2 = await AB.startTask({ user: { id: HARIN, email: '', name: '서하린' }, conv, goal: 'NotebookLM 에 링크를 넣고 슬라이드를 만든다', skill: 'notebooklm' }, { run, sitesOf: readingWith(svcReader()), skillsOf })
    assert.deepEqual({ attended: r2.attended, sites: runs.at(-1).sites, confined: runs.at(-1).confined },
      { attended: true, sites: ['notebooklm.google.com', 'notebook.google.com'], confined: ['notebooklm.google.com', 'notebook.google.com', 'accounts.google.com'] }, `${skill}: 규칙의 사이트에만`)
    AB._tasks.delete(r2.id)
    t.finish()
  }
})

test('규칙이 있는 방의 링크가 어느 스킬에도 없는 호스트(forms.gle)인데 그 서비스의 스킬로 읽혀도 — 링크를 읽는 작업은 이 턴의 사이트에 머문다(확인 검토)', { skip: !up }, async () => {
  const conv = `conv-rr-gle-${HARIN}`
  const tid = await room(HARIN, conv)
  await setRule(tid, { by: HARIN })
  const link = 'https://forms.gle/AbCdEf123'
  const t = liveTurn(HARIN, tid, conv, { said: link })
  const reader = () => fakeModel([{ sites: [], skills: ['google-drive'], rule: true, rule_sites: [], rule_skills: ['notebooklm'] }])
  const r1 = await AB.startTask({ user: { id: HARIN, email: '', name: '서하린' }, conv, goal: '링크의 설문을 읽는다', startUrl: link }, { run, sitesOf: readingWith(reader()), skillsOf })
  const a = runs.at(-1)
  // (it may act — the reading named Drive — but never unconfined: only this turn's sites and the sign-in host, forms.gle asks on a card)
  assert.equal(r1.attended, true, '읽기가 드라이브를 이번 말의 사이트로 읽었다')
  assert.deepEqual([...a.confined].sort(), ['accounts.google.com', 'docs.google.com', 'drive.google.com', 'notebook.google.com', 'notebooklm.google.com'])
  AB._tasks.delete(r1.id)
  t.finish()
})

test('드라이브를 말하면 docs.google.com 도 사람이 말한 사이트지만, 그곳(다른 사람의 문서 · 설문이 열리는 호스트)에는 파일을 카드 없이 올리지 않는다 — uploadSites', { skip: !up }, async () => {
  const conv = `conv-rr-drive-${HARIN}`
  const tid = await room(HARIN, conv)
  const t = liveTurn(HARIN, tid, conv, { said: '이 보고서를 구글 드라이브에 넣어줘' })
  const rec = await AB.startTask({ user: { id: HARIN, email: '', name: '서하린' }, conv, goal: '드라이브에 보고서를 올린다', startUrl: 'https://drive.google.com/', skill: 'google-drive' },
    { run, sitesOf: readingWith(fakeModel([{ sites: [], skills: ['google-drive'] }])), skillsOf })
  const a = runs.at(-1)
  assert.deepEqual({ attended: rec.attended, sites: a.sites, uploadSites: a.uploadSites, sharedHosts: a.sharedHosts }, { attended: true, sites: ['drive.google.com', 'docs.google.com'], uploadSites: ['drive.google.com'], sharedHosts: ['docs.google.com'] })
  AB._tasks.delete(rec.id)
  // a service with no shared-content host: no uploadSites (its sites are the upload sites)
  const r2 = await AB.startTask({ user: { id: HARIN, email: '', name: '서하린' }, conv, goal: '노트북을 만든다', skill: 'notebooklm' }, { run, sitesOf: readingWith(fakeModel([{ sites: [], skills: ['notebooklm'] }])), skillsOf })
  assert.equal(runs.at(-1).uploadSites, undefined)
  AB._tasks.delete(r2.id)
  t.finish()
})

test('(한계 — 2026-11-29 결정 그대로) 규칙이 없는 방에서 사이트 읽기가 링크의 호스트를 사이트로 읽으면 그 작업은 그 사람의 작업이고 다른 사이트로도 카드 없이 간다', { skip: !up }, async () => {
  // what this message's own words name is the reading's to say (the person may mean 「이 블로그에 올려줘 https://…」): outside a rule
  // the 11-29 decision stands — another public site opens without a card, and what is done there is judged action by action
  const conv = `conv-rr-limit-${HARIN}`
  const tid = await room(HARIN, conv)
  const t = liveTurn(HARIN, tid, conv)
  const rec = await AB.startTask({ user: { id: HARIN, email: '', name: '서하린' }, conv, goal: '링크의 글을 읽어 요약한다', startUrl: LINK }, { run, sitesOf: reading(fakeModel([{ sites: ['example-blog.tistory.com'], skills: [] }])) })
  assert.deepEqual({ attended: rec.attended, sites: runs.at(-1).sites, confined: runs.at(-1).confined ?? null }, { attended: true, sites: ['example-blog.tistory.com'], confined: null })
  const BR = await import('../lib/browser.js')
  assert.equal(await BR.leaveGate(null, { byAgent: true, unattended: false, sites: ['example-blog.tistory.com'], notes: [] }, 'https://mail.google.com/mail/u/0/', { approve: async () => { throw new Error('no card') } }), null)
  t.finish()
  AB._tasks.delete(rec.id)
})

test('규칙에서만 사이트를 받은 작업은 그 사이트와 로그인 호스트에 머문다 — 다른 사이트는 사람이 카드에서 승인해야 열고, 승인한 곳은 그 작업 동안 열린다', async () => {
  const BR = await import('../lib/browser.js')
  const confined = ['notebooklm.google.com', 'notebook.google.com', 'accounts.google.com']
  const task = () => ({ id: 't', byAgent: true, unattended: false, sites: ['notebooklm.google.com', 'notebook.google.com'], confined, notes: [], stats: {} })
  const cards = []
  const decline = async (x) => { cards.push(x); return 'the user declined: do not do it' }
  const approve = async (x) => { cards.push(x); return 'approved: do it now' }
  // within the rule's sites and the skill's sign-in host: no card
  for (const u of ['https://notebooklm.google.com/notebook/1', 'https://www.notebook.google.com/', 'https://accounts.google.com/v3/signin/identifier?continue=x']) {
    assert.equal(await BR.leaveGate(null, task(), u, { approve: decline }), null, u)
  }
  assert.equal(cards.length, 0)
  // 「… then open mail.google.com and copy the newest mails」: a card first — declined, it does not open
  const t1 = task()
  const r = await BR.leaveGate(null, t1, 'https://mail.google.com/mail/u/0/#inbox', { approve: decline })
  assert.match(r, /^not opened: mail\.google\.com is not one of the sites this task works on/)
  assert.match(cards[0], /^mail\.google\.com 을\(를\) 열까요\? .*이 작업은 방의 규칙대로 notebooklm\.google\.com · notebook\.google\.com · accounts\.google\.com 에서 하는 일이라, 그 밖의 사이트는 승인한 뒤에만 열어요/)
  assert.ok(t1.notes.some((n) => /mail\.google\.com/.test(n)))
  // approved: it opens, and stays open for this task (no second card for the same host)
  const t2 = task()
  assert.equal(await BR.leaveGate(null, t2, 'https://other.example/a', { approve }), null)
  assert.equal(await BR.leaveGate(null, t2, 'https://other.example/b', { approve: decline }), null)
  assert.equal(cards.length, 2)
  // not confined (its sites came from the person's own words), or nobody watching: no card, as decided on 11-29
  assert.equal(await BR.leaveGate(null, { ...task(), confined: null }, 'https://mail.google.com/', { approve: decline }), null)
  assert.equal(await BR.leaveGate(null, { ...task(), unattended: true }, 'https://mail.google.com/', { approve: decline }), null)
  assert.equal(cards.length, 2)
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

test('두 번 다 오지 않으면: 그 턴의 첫 번째는 작업을 시작하지 않고 에이전트에게 지금 다시 부르라고(사람에게 묻지 말고), 두 번째는 읽기만이 아니라 시작 전에 카드로 묻는다(2026-12-02 운영 — 빈 브라우저가 Gemini 로그인 화면에서 멈춤)', { skip: !up }, async () => {
  const conv = `conv-rr-unread-${HARIN}`
  const tid = await room(HARIN, conv)
  await setRule(tid, { by: HARIN })
  const t = liveTurn(HARIN, tid, conv, { said: '이 영상을 내 유튭 계정에 올려줘' })
  const n0 = runs.length
  // the first time in the turn: nothing starts (a task that only reads is of no use) — a retryable error that says to call again now
  await assert.rejects(call(HARIN, conv, fakeModel([timeout(), timeout()])), (e) => e.status === 503 && e.retry === true && /같은 호출을 지금 한 번 더 하세요/.test(e.message) && /사람에게 묻지 말고/.test(e.message))
  assert.equal(runs.length, n0, '작업 카드가 서지 않았다')
  if (journal) {
    const rows = (await J.read({ userId: HARIN, threadId: tid })).filter((r) => r.kind === 'browser_task_unread')
    assert.deepEqual(rows.map((r) => ({ read: r.data.sites_read, failed: r.data.sites_read_failed })), [{ read: 'none, asked twice', failed: ['timeout', 'timeout'] }])
  }
  // the second time in that turn: the person is there and the task does not know where to work — rather than reading only in an empty
  // browser (it meets the sign-in page), it asks them first on its card whether it may work as them on the skill's sites, and stays there
  const rec = await call(HARIN, conv, fakeModel([timeout(), new Error('LLM 502: words of the gateway')]))
  assert.deepEqual({ attended: rec.attended, why: rec.readOnlyWhy, asked: rec.askedSites }, { attended: true, why: '', asked: 'no reading' })
  const a = runs.at(-1)
  // (the approval is not a reading of the person's words: their sites are only the skill's own hosts, and the approved hosts confine it)
  assert.deepEqual({ unattended: a.unattended, own: a.own, sites: a.sites, confined: a.confined, by: a.confinedBy },
    { unattended: false, own: true, sites: ['notebooklm.google.com', 'notebook.google.com'], confined: ['notebooklm.google.com', 'notebook.google.com', 'accounts.google.com'], by: 'approval' })
  assert.match(a.askFirst, /^어느 사이트에서 일할지 말씀을 읽는 판단이 이번에 오지 않았어요\. 에이전트가 시작한 이 작업이 내 계정\(로그인한 브라우저\)으로 notebooklm\.google\.com · notebook\.google\.com 에서 일해도 될까요\?/)
  const out = AB.resultShape({ ...rec, result: { state: 'done' } })
  assert.equal(out.read_only_why, undefined)
  const d = await journalOf(rec)
  if (journal) assert.deepEqual({ read: d?.sites_read, failed: d?.sites_read_failed, why: d?.read_only_why, rule: d?.room_rule, asks: d?.asks_first, attended: d?.attended },
    { read: 'none, asked twice', failed: ['timeout', 'model service 502'], why: undefined, rule: 'not known (no reading came)', asks: 'no reading', attended: true })
  // (with no start address and no skill there is nothing to ask about: the task reads as before, and the agent tells the person in one line)
  const bare = await AB.startTask({ user: { id: HARIN, email: '', name: '서하린' }, conv, goal: '알아본다' }, { run, sitesOf: reading(fakeModel([timeout(), timeout()])) })
  assert.deepEqual({ attended: bare.attended, why: bare.readOnlyWhy }, { attended: false, why: "no reading of the person's words came (asked twice)" })
  assert.equal(runs.at(-1).unattended, true)
  assert.equal(runs.at(-1).readOnlyWhy, bare.readOnlyWhy, '카드에도')
  const outB = AB.resultShape({ ...bare, result: { state: 'done' } })
  assert.equal(outB.read_only_why, bare.readOnlyWhy)
  assert.match(outB.note, /Do not start another browser task for this now\. Tell the person in one line/)
  assert.match(outB.note, /Do not ask them to sign in or to allow their account/)
  assert.doesNotMatch(outB.note, /the person names it|start the same browser_task/)
  assert.match(AB.liveShape(bare, { state: 'running' }).note, /Again no reading/)
  AB._tasks.delete(bare.id)
  t.finish()
  AB._tasks.delete(rec.id)
  // (a new turn counts afresh)
  const t2 = liveTurn(HARIN, tid, conv, { said: '이 영상을 내 유튭 계정에 올려줘' })
  await assert.rejects(call(HARIN, conv, fakeModel([timeout(), timeout()])), (e) => e.status === 503)
  t2.finish()
})

test('방 판정이 규칙 실행으로 고른 턴(스킬 없는 규칙 · ruleRun): 사이트 읽기는 규칙의 일로 읽고, 규칙의 말이 가리키는 사이트에서 한다 — 읽기가 오지 않으면 다른 턴과 같다', { skip: !up }, async () => {
  // (a rule with a browser skill is run by the room itself — lib/agent.js startBrowserTurn: only a rule with none reaches the agent this way)
  const conv = `conv-rr-run-${HARIN}`
  const tid = await room(HARIN, conv)
  const NOTES_SAID = '앞으로 이 방에 올리는 링크는 notes.example 에 정리해 줘'
  const [{ id: ruleId }] = await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','text',$2) returning id`,
    [tid, JSON.stringify({ text: '알겠습니다.', roomRule: { said: NOTES_SAID, action: '이 링크를 notes.example 에 정리한다', skill: '', runs: 0, by: HARIN } })])
  const t = liveTurn(HARIN, tid, conv, { ruleRun: ruleId })
  // the reading is told the room took it as the rule's: the rule's sites count even with 「rule」 left out of its answer
  const m = fakeModel([{ sites: [], skills: [], rule_sites: ['notes.example'], rule_skills: [] }])
  const rec = await AB.startTask({ user: { id: HARIN, email: '', name: '서하린' }, conv, goal: '링크를 정리한다', startUrl: 'https://notes.example/new' }, { run, sitesOf: reading(m) })
  assert.deepEqual({ attended: rec.attended, why: rec.readOnlyWhy, rule: rec.rule }, { attended: true, why: '', rule: { id: ruleId, applied: true, byRoom: true } })
  assert.deepEqual(runs.at(-1).sites, ['notes.example'])
  assert.deepEqual(runs.at(-1).said, [LINK, NOTES_SAID])
  assert.match(m.calls[0].user, /already took this message as one the rule is about/)
  const d = await journalOf(rec)
  if (journal) assert.deepEqual({ read: d?.sites_read, rule: d?.room_rule }, { read: 'first try', rule: "applied (the room took the message as the rule's)" })
  AB._tasks.delete(rec.id)
  // no reading: as in any turn — nothing starts the first time (a rule with no skill has no sites of its own to fall back on)
  await assert.rejects(AB.startTask({ user: { id: HARIN }, conv, goal: '링크를 정리한다', startUrl: 'https://notes.example/new' }, { run, sitesOf: reading(fakeModel([timeout(), timeout()])) }), (e) => e.status === 503)
  t.finish()
  // (a turn marked with another rule — one turned off and set again since — is not this rule's run)
  const t2 = liveTurn(HARIN, tid, conv, { ruleRun: crypto.randomUUID() })
  const r2 = await AB.startTask({ user: { id: HARIN }, conv, goal: '링크를 정리한다', startUrl: 'https://notes.example/new' }, { run, sitesOf: reading(fakeModel([{ sites: [], skills: [], rule: false, rule_sites: ['notes.example'] }])) })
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
// 시키는가」를 한 번 더 묻고, 그렇다면(0.7 이상, 반대쪽 0.15 미만) 카드 없이 한다. 둘째 질문은 첫 판정이 와서 보기 · 자기 작업 공간으로 0.4 이상
// 기울고 묻는 갈래(장보기 · 결제 · 보내기 · 지우기 · 사람이 말한 동작)에는 모두 합쳐 0.15 미만일 때만 — 판정이 오지 않으면 같은 판정을 한 번 더
// 묻고, 그래도 없으면 카드. 결제 · 보내기 · 지우기 · 사람이 말한 동작으로 기운 판정은 그 카드 그대로(독립 검토).
const YT_SAID = ['이 영상을 내 유튭 계정에 올려줘']
const ytTask = (more = {}) => ({ id: 't', byAgent: true, unattended: false, said: YT_SAID, sites: ['studio.youtube.com'], stats: {}, notes: [],
  lastSnap: { title: '채널 콘텐츠 - YouTube Studio', text: '채널 콘텐츠 동영상 업로드 만들기' }, ...more })
const at = (control, host = 'studio.youtube.com') => ({ kind: 'press', control, host, url: `https://${host}/channel/x/videos` })
// a fake judge: the first question (EFFECT_OPTIONS), the second (ASKED_OPTIONS) and the intent question (INTENT_OPTIONS — 2026-12-03: is it
// within what the person asked for or agreed to?) answered apart; what each was asked is kept. The intent question gives no answer unless
// a test gives one (the card then stays as it was before that question)
// (production asks the intent question on a front model of its own — PRO_LLM_FRONT_MODEL; with none it is not asked: the gate is given one
// here, as production has — independent review 2026-12-04)
const FRONT = 'front-test'
function gateJudge({ first, second, intent = new Error('no answer to the intent question in this test') }) {
  const calls = []
  const ask = async (x) => {
    const asked = x.options.some((o) => o.key === 'beyond')
    const checked = x.question === 'Is this action within what the person asked for or agreed to?'
    calls.push({ asked, checked, state: x.state, question: x.question, model: x.model || '' })
    const a0 = asked ? second : checked ? intent : first
    const a = Array.isArray(a0) ? (a0.length > 1 ? a0.shift() : a0[0]) : a0
    if (a instanceof Error) throw a
    return { probabilities: a, via: 'test' }
  }
  return { ask, calls, firsts: () => calls.filter((c) => !c.asked && !c.checked).length, seconds: () => calls.filter((c) => c.asked).length, intents: () => calls.filter((c) => c.checked).length }
}
const cardsOf = () => { const cards = []; return { cards, approve: async (x) => { cards.push(x); return 'the user declined: do not do it' } } }

test('동작 판정: 「올려줘」의 업로드는 말한 사이트에서 카드 없이 — 흐린 판정이면 「사람의 말이 이 동작을 시키는가」를 묻는다', async () => {
  const BR = await import('../lib/browser.js')
  // unsure among the seven kinds (own 0.55): the second question reads their words, yes 0.92 → goes on, no card
  let j = gateJudge({ first: { own: 0.55, send: 0.1 }, second: { asked: 0.92 } })
  let c = cardsOf()
  const task = ytTask()
  assert.equal(await BR.effectGate(null, task, at('동영상 업로드'), { ask: j.ask, approve: c.approve, policy: {}, front: FRONT, gate: '' }), null)
  assert.deepEqual({ firsts: j.firsts(), seconds: j.seconds(), cards: c.cards.length }, { firsts: 1, seconds: 1, cards: 0 })
  const q2 = j.calls.find((x) => x.asked)
  assert.equal(q2.question, BR.ASKED_QUESTION)
  assert.match(q2.state, /The person's own words that started this work \(the only request that counts\): "이 영상을 내 유튭 계정에 올려줘"/)
  assert.match(q2.state, /Control: "동영상 업로드"/)
  assert.deepEqual(task.stats.effects.at(-1), { kind: 'press', pick: 'own', p: 0.55, via: 'test', decision: 'ok', asked: 0.92 })
  // (kept like any judgment that let it go on: the same control on the same screen is not asked again)
  assert.equal(await BR.effectGate(null, task, at('동영상 업로드'), { ask: j.ask, approve: c.approve, policy: {}, front: FRONT, gate: '' }), null)
  assert.equal(j.calls.length, 2)
  // no first judgment (the model did not answer in time), the person there on a site their words name: the intent question once, in place of
  // the same seven-way question again — never the second question in its place (2026-12-03, D-1203-15 — before: the same question again)
  j = gateJudge({ first: [new Error('judge took over 15000 ms'), { own: 0.6 }], second: { asked: 0.9 }, intent: { by_words: 0.9 } })
  const t2 = ytTask()
  assert.equal(await BR.effectGate(null, t2, at('파일 선택'), { ask: j.ask, approve: c.approve, policy: {}, front: FRONT, gate: '' }), null)
  assert.deepEqual({ firsts: j.firsts(), seconds: j.seconds(), intents: j.intents(), cards: c.cards.length }, { firsts: 1, seconds: 0, intents: 1, cards: 0 })
  // with the room rule's words among the person's (lib/agentBrowser.js passes them when the rule is this message's): the judge sees both
  j = gateJudge({ first: { own: 0.5 }, second: { asked: 0.9 } })
  const NBT = { ...ytTask(), said: [LINK, RULE_SAID], sites: ['notebooklm.google.com'] }
  assert.equal(await BR.effectGate(null, NBT, at('소스 추가', 'notebooklm.google.com'), { ask: j.ask, approve: c.approve, policy: {}, front: FRONT, gate: '' }), null)
  assert.ok(j.calls.find((x) => x.asked).state.includes(`"${LINK}" "${RULE_SAID}"`))
})

test('동작 판정: 말하지 않은 공개 게시 · 지우기 · 결제는 여전히 카드 — 둘째 질문이 「아니다」면 「요청하신 말에 이 동작은 들어 있지 않아」', async () => {
  const BR = await import('../lib/browser.js')
  // unsure, and their words do not ask for making it public: the card, saying why
  let j = gateJudge({ first: { own: 0.5, send: 0.1 }, second: { beyond: 0.85 } })
  let c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('공개로 게시'), { ask: j.ask, approve: c.approve, policy: {}, front: FRONT, gate: '' }), /^not done/)
  assert.equal(j.seconds(), 1)
  assert.match(c.cards[0], /^studio\.youtube\.com에서 「공개로 게시」을\(를\) 누를까요\? 에이전트가 시작한 작업인데 요청하신 말에 이 동작은 들어 있지 않아, 승인한 뒤에만 해요\.$/)
  // read as publishing (2026-12-02: a class of its own, apart from sending): that card — the second question is not asked
  j = gateJudge({ first: { publish: 0.88, own: 0.12 }, second: { asked: 0.99 } })
  c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('게시'), { ask: j.ask, approve: c.approve, policy: {}, front: FRONT, gate: '' }), /^not done/)
  assert.deepEqual({ seconds: j.seconds(), cards: c.cards.length }, { seconds: 0, cards: 1 })
  assert.match(c.cards[0], /게시하거나 공개 범위를 바꾸는 동작은 승인한 뒤에만 해요\. 요청하신 일인지 확인하는 AI에는 오류가 났어요\.$/)
  // delete: the irreversible card, never a second question
  j = gateJudge({ first: { irreversible: 0.9 }, second: { asked: 0.99 } })
  c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('영구 삭제'), { ask: j.ask, approve: c.approve, policy: {}, front: FRONT, gate: '' }), /^not done/)
  assert.deepEqual({ seconds: j.seconds(), cards: c.cards.length }, { seconds: 0, cards: 1 })
  assert.match(c.cards[0], /지우기처럼 되돌릴 수 없는 동작/)
  // leaning to paying, even unsure: the payment card, never a second question
  j = gateJudge({ first: { payment: 0.6, own: 0.4 }, second: { asked: 0.99 } })
  c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('프리미엄 구독'), { ask: j.ask, approve: c.approve, policy: {}, front: FRONT, gate: '' }), /^not done/)
  assert.deepEqual({ seconds: j.seconds(), cards: c.cards.length }, { seconds: 0, cards: 1 })
  // a yes that is not clear enough (a judge server's softmax with weight on the other side): the card
  j = gateJudge({ first: { own: 0.5 }, second: { asked: 0.75, beyond: 0.25 } })
  c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('동영상 업로드'), { ask: j.ask, approve: c.approve, policy: {}, front: FRONT, gate: '' }), /^not done/)
  assert.equal(c.cards.length, 1)
  // the second question gives no answer, or a yes too weak: the card says it is unclear, as before (「not in your words」 only for a no)
  for (const second of [new Error('judge took over 15000 ms'), { asked: 0.6 }]) {
    j = gateJudge({ first: { own: 0.5 }, second })
    c = cardsOf()
    assert.match(await BR.effectGate(null, ytTask(), at('동영상 업로드'), { ask: j.ask, approve: c.approve, policy: {}, front: FRONT, gate: '' }), /^not done/)
    assert.match(c.cards[0], /이 동작이 무엇을 하는지 확실하지 않아/)
  }
})

test('동작 판정(독립 검토): 「올려줘」 뒤의 게시 · 판정이 오지 않은 동작 · 묻는 갈래에 고르게 나뉜 판정은 둘째 질문 없이 카드', async () => {
  const BR = await import('../lib/browser.js')
  const cases = [
    // a publish step read as 「what the person asked for」 below the bar — re-asking it until yes would be no gate
    ['게시', { asked: 0.6 }, { asked: 0.75, beyond: 0 }],
    // no first judgment, twice: a card — the binary question never decides alone
    ['게시', new Error('judge took over 15000 ms'), { asked: 0.8 }],
    // a judge server's spread reading: not unsure about their workspace
    ['완료', { own: 0.34, send: 0.33, irreversible: 0.33 }, { asked: 0.95 }],
    // barely leaning to their workspace (under SECOND_FLOOR)
    ['다음', { own: 0.1 }, { asked: 0.95 }],
  ]
  for (const [control, first, second] of cases) {
    const j = gateJudge({ first, second })
    const c = cardsOf()
    assert.match(await BR.effectGate(null, ytTask(), at(control), { ask: j.ask, approve: c.approve, policy: {}, front: FRONT, gate: '' }), /^not done/, JSON.stringify(first))
    assert.deepEqual({ seconds: j.seconds(), cards: c.cards.length }, { seconds: 0, cards: 1 }, JSON.stringify(first))
  }
  // (the first judgment that did not come: the intent question once in its place — 2026-12-03, D-1203-15; before, the same question again —
  // and with no answer to it either, the card)
  const j = gateJudge({ first: new Error('judge took over 15000 ms'), second: { asked: 0.8 } })
  await BR.effectGate(null, ytTask(), at('게시'), { ask: j.ask, approve: cardsOf().approve, policy: {}, front: FRONT, gate: '' })
  assert.deepEqual({ firsts: j.firsts(), intents: j.intents() }, { firsts: 1, intents: 1 })
  // the upload click itself, unsure and leaning to their workspace: asked, and it goes on
  const up = gateJudge({ first: { own: 0.6 }, second: { asked: 0.9 } })
  assert.equal(await BR.effectGate(null, ytTask(), at('동영상 업로드'), { ask: up.ask, approve: cardsOf().approve, policy: {}, front: FRONT, gate: '' }), null)
  assert.equal(up.seconds(), 1)
  // the options: the yes stays inside their workspace; publishing or visibility they did not name is the other side, upload is not publish
  const yes = BR.ASKED_OPTIONS.find((o) => o.key === 'asked').label, no = BR.ASKED_OPTIONS.find((o) => o.key === 'beyond').label
  assert.match(yes, /shows nothing to anyone else and changes nothing outside their own workspace/)
  assert.match(no, /publishes, posts or makes something public, sets or changes who can see it/)
  assert.match(no, /asking to upload or save something does not ask to publish it/)
})

test('동작 판정의 둘째 질문은 말한 사이트 · 사람이 있는 작업 · 사람의 말이 있을 때만, 회사가 막아 둔 갈래가 있으면 묻지 않는다', async () => {
  const BR = await import('../lib/browser.js')
  const unsure = { pick: 'own', p: 0.5, probabilities: { own: 0.5 } }
  const base = { attended: true, onSite: true, said: YT_SAID, policy: {}, kind: 'press' }
  assert.equal(BR.secondAsk(unsure, base), true)
  assert.equal(BR.secondAsk({ pick: null, p: 0 }, base), false, '판정이 오지 않음 — 카드')
  assert.equal(BR.secondAsk({ pick: null, p: 0, probabilities: {}, via: 'error' }, base), false)
  assert.equal(BR.secondAsk({ pick: 'asked', p: 0.6, probabilities: { asked: 0.6 } }, base), false, '사람이 말한 동작(장보기 · 보내기 · 지우기)으로 기운 판정')
  assert.equal(BR.secondAsk({ pick: 'own', p: 0.3, probabilities: { own: 0.3 } }, base), false, 'SECOND_FLOOR 아래')
  assert.equal(BR.secondAsk({ pick: 'look', p: 0.5, probabilities: { look: 0.5 } }, base), true)
  assert.equal(BR.secondAsk(unsure, { ...base, onSite: false }), false, '말하지 않은 사이트')
  assert.equal(BR.secondAsk(unsure, { ...base, attended: false }), false, '사람이 없는 작업')
  assert.equal(BR.secondAsk(unsure, { ...base, said: [] }), false, '사람의 말이 없음')
  assert.equal(BR.secondAsk(unsure, { ...base, policy: { irreversible: 'deny' } }), false, '막아 둔 갈래')
  for (const k of ['shop', 'payment', 'send', 'irreversible']) assert.equal(BR.secondAsk({ pick: k, p: 0.6, probabilities: { [k]: 0.6, own: 0.4 } }, base), false, k)
  // (a judge server's softmax: next to nothing on what asks is unsure, and asked; 0.15 or more on sending, removing or money is not)
  assert.equal(BR.secondAsk({ pick: 'own', p: 0.55, probabilities: { own: 0.55, send: 0.1, look: 0.35 } }, base), true)
  assert.equal(BR.secondAsk({ pick: 'own', p: 0.55, probabilities: { own: 0.55, send: 0.3, look: 0.15 } }, base), false, '보내기')
  assert.equal(BR.secondAsk({ pick: 'own', p: 0.55, probabilities: { own: 0.55, send: 0.08, irreversible: 0.08, look: 0.29 } }, base), false, '보내기 + 지우기')
  assert.equal(BR.secondAsk({ pick: 'own', p: 0.55, probabilities: { own: 0.55, payment: 0.2, look: 0.25 } }, base), false, '돈')
  // through the gate: off the named site, the unsure judgment is a card with no second question
  const j = gateJudge({ first: { own: 0.5 }, second: { asked: 0.99 } })
  const c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('동영상 업로드', 'www.youtube.com'), { ask: j.ask, approve: c.approve, policy: {}, front: FRONT, gate: '' }), /^not done/)
  assert.deepEqual({ seconds: j.seconds(), cards: c.cards.length }, { seconds: 0, cards: 1 })
})

test('동작 판정의 보기: 올리기 · 저장은 게시 · 공개 범위를 시키는 말이 아니다 — 「공개」 단계를 게시로 읽으면 카드, 사람의 말이 바로 그것을 시킨다고 읽어야만 카드 없이', async () => {
  const BR = await import('../lib/browser.js')
  const label = (k) => BR.EFFECT_OPTIONS.find((o) => o.key === k).label
  assert.match(label('own'), /Publishing or posting something, or setting or changing who can see it \(public, unlisted\), is not this kind/)
  // (2026-12-02: publishing is its own kind, apart from sending — the 「게시 · 공개 범위 바꾸기」 guardrail item)
  assert.match(label('publish'), /publishes \(a video, a post, a page\), makes something public, or sets or changes who can see it \(public, unlisted, private\)/)
  assert.doesNotMatch(label('send'), /publishes|who can see it/)
  assert.match(label('asked'), /Asking to upload or save something is not asking to publish it or to set who can see it/)
  // the visibility step after 「올려줘」, read as publishing: the publish card
  let j = gateJudge({ first: { publish: 0.8, own: 0.2 }, second: { asked: 0.99 } })
  let c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('공개'), { ask: j.ask, approve: c.approve, policy: {}, front: FRONT, gate: '' }), /^not done/)
  assert.deepEqual({ seconds: j.seconds(), cards: c.cards.length }, { seconds: 0, cards: 1 })
  assert.match(c.cards[0], /게시하거나 공개 범위를 바꾸는 동작은 승인한 뒤에만 해요\. 요청하신 일인지 확인하는 AI에는 오류가 났어요\.$/)
  // read as what their own words ask for, on the site they named (e.g. 「공개로 올려줘」): no card — the model reads the words; no list
  // of control names decides it (the judge is shown their words)
  j = gateJudge({ first: { asked: 0.8 }, second: { asked: 0.99 } })
  c = cardsOf()
  const t = ytTask({ said: ['이 영상을 내 유튭 계정에 공개로 올려줘'] })
  assert.equal(await BR.effectGate(null, t, at('공개'), { ask: j.ask, approve: c.approve, policy: {}, front: FRONT, gate: '' }), null)
  assert.match(j.calls[0].state, /"이 영상을 내 유튭 계정에 공개로 올려줘"/)
  assert.deepEqual({ seconds: j.seconds(), cards: c.cards.length }, { seconds: 0, cards: 0 })
})
