// 프로젝트 방에 보낸 링크의 사이트: 묻지 않고 내 PC 에서 연다 — 그 사이트만, 그 사람이 보낸 것만 (A-1228-02, change browser-finish-across-pc)
//   SL-U-01 링크만 보낸 말 + 프로젝트 원칙은 노트 사이트뿐 + 내 PC 가 받음 → 내 작업으로(읽기만이 아님), 링크의 사이트는 linkSites 에만
//   SL-U-02 음성: 에이전트가 고른 다른 주소(다른 사이트) · 페이지나 파일에서 읽은 링크 → 읽기만, 예전 그대로
//   SL-U-03 음성: 다른 사람이 방에 보낸 링크 → 내 말에 없으니 읽기만
//   SL-U-04 음성: PC 가 받지 않음 · 프로젝트 방이 아님 · 지켜보는 사람 없음 → 읽기만
//   SL-U-05 회사 가드레일(내 계정으로 하는 작업)은 링크의 사이트까지 읽는다 — 「차단」이면 읽기만, 「묻기」면 시작 전에 한 번
//   SL-U-06 「이어서」(carrySites)도 같은 규칙
//   SL-U-07 프로젝트 도구의 스킬이 붙은 작업도 같다: PC 로만 열고, 링크의 사이트의 가드레일을 읽는다
//   cd server && node --test test/agentBrowserSentLink.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

const skillsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sl-skills-'))
fs.mkdirSync(path.join(skillsDir, 'fake-notes'))
fs.writeFileSync(path.join(skillsDir, 'fake-notes', 'SKILL.md'), `---
name: fake-notes
description: 시험용 노트 사이트에 파일을 소스로 넣는다.
metadata:
  runs_in: browser
  label: 노트
  start_url: https://notes.example/
---
본문.
`)
process.env.PRO_BROWSER_SKILLS_DIR = skillsDir
process.env.SERVICE_ROLE_KEY ||= 'test-service-key'
process.env.ANON_KEY ||= 'test-anon-key'
const { q, pool } = await import('../lib/supa.js')
const turns = await import('../lib/turns.js')
await import('../lib/agent.js')
const AB = await import('../lib/agentBrowser.js')
const { _resetBrowserSkills } = await import('../lib/browserSkills.js')
_resetBrowserSkills()

const up = await q('select 1').then(() => true, () => false)
const A = crypto.randomUUID(), OTHER = crypto.randomUUID()
const live = []
after(async () => {
  for (const t of live) t.finish()
  fs.rmSync(skillsDir, { recursive: true, force: true })
  if (up) await q('delete from pro_threads where user_id = any($1)', [[A, OTHER]])
  await pool.end()
})
const LINK = 'https://post.example/a/123'
const PC = async () => ({ kind: 'local', link: { id: 'l', name: '시험 PC' } })
async function start({ said = LINK, startUrl = LINK, skill = '', by = A, more = {}, turn = {} } = {}) {
  const conv = `conv-sl-${crypto.randomUUID()}`
  const [{ id: tid }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','시험 방') returning id`, [A])
  // (another person's message in the room, before this one's turn)
  await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'user','text',$2)`, [tid, { text: '이것도 https://theirs.example/x', by: OTHER }])
  const t = turns.enqueue({ userId: by, threadId: tid, conv })
  Object.assign(t, { agent: true, fromUser: true, started: true, said, ...turn })
  live.push(t)
  let got = null
  const run = (args) => { const id = crypto.randomUUID(); got = args; args.onCard(id); return Promise.resolve({ state: 'done', summary: '-', notes: [], taskId: id }) }
  const rec = await AB.startTask({ user: { id: by, email: 'a@example.test', name: '시험' }, conv, goal: '글을 PDF 로 저장한다', startUrl, skill }, {
    // (a link alone names no site; the project's plan lists the note site's skill only — the recording's case)
    run, sitesOf: async () => [], planOf: async () => ['fake-notes'],
    guardOf: async () => 'auto', routeOf: PC, projectOf: async () => true, waysOf: async () => null, ruleOf: async () => null, ...more })
  t.finish()
  await rec.run
  AB._tasks.delete(rec.id)
  return { a: got, rec }
}
const acts = (x) => x.a.own === true && x.a.unattended === false
const onlyReads = (x, why) => { assert.deepEqual([!!x.a.own, x.a.unattended, x.a.linkSites ?? null], [false, true, null], why); assert.match(x.a.goal, /읽기만/, why) }

test('SL-U-01 링크만 보냄: 내 작업으로, 링크의 사이트는 linkSites 에만', { skip: !up }, async () => {
  const x = await start()
  assert.ok(acts(x), JSON.stringify({ own: x.a.own, un: x.a.unattended, why: x.rec.readOnlyWhy }))
  assert.deepEqual(x.a.linkSites, ['post.example'])
  assert.deepEqual(x.a.sites, ['notes.example'])
  assert.ok(!(x.a.sites || []).includes('post.example'), '「일해도 되는 사이트」가 아니다 — 그곳의 쓰기 · 올리기는 판정과 카드')
  assert.ok(Array.isArray(x.a.confined) && !x.a.confined.includes('post.example'), '내 PC 를 얻은 뒤에야 열린다')
  assert.equal(x.a.confinedBy, 'link')
  assert.doesNotMatch(x.a.goal, /읽기만/)
})
test('SL-U-02 음성: 다른 사이트 · 페이지나 파일에서 읽은 링크', { skip: !up }, async () => {
  onlyReads(await start({ startUrl: 'https://other.example/b' }), '에이전트가 고른 다른 사이트')
  onlyReads(await start({ startUrl: 'https://in-the-page.example/c' }), '페이지 속 링크')
  onlyReads(await start({ said: '첨부한 글을 정리해 줘', startUrl: LINK }), '파일에서 읽은 링크 — 사람의 말에 없다')
  onlyReads(await start({ startUrl: 'https://post.example.evil.example/a' }), '닮은 다른 주소')
})
test('SL-U-03 음성: 다른 사람이 방에 보낸 링크', { skip: !up }, async () => {
  onlyReads(await start({ startUrl: 'https://theirs.example/x' }), '남이 보낸 링크')
})
test('SL-U-04 음성: PC 가 받지 않음 · 프로젝트 방이 아님 · 지켜보는 사람 없음', { skip: !up }, async () => {
  onlyReads(await start({ more: { routeOf: async () => ({ kind: 'server', why: 'off' }) } }), 'PC 없음')
  onlyReads(await start({ more: { projectOf: async () => false } }), '프로젝트 방이 아님')
  onlyReads(await start({ turn: { habitId: 'h1' } }), '습관에서 온 말은 보낸 링크가 아니다')
  onlyReads(await start({ turn: { fromUser: false } }), '사람이 시작하지 않은 턴')
})
test('SL-U-05 회사 가드레일은 링크의 사이트까지', { skip: !up }, async () => {
  let read = null
  const guard = (mode) => ({ guardOf: async (hosts) => { read = hosts; return hosts.includes('post.example') ? mode : 'auto' } })
  onlyReads(await start({ more: guard('deny') }), '차단')
  assert.ok(read.includes('post.example'))
  const ask = await start({ more: guard('ask') })
  assert.ok(acts(ask))
  assert.match(ask.a.askFirst, /post\.example/)
})
test('SL-U-07 프로젝트 도구의 스킬이 붙은 작업도 같다: PC 로만 열고, 링크의 사이트의 가드레일을 읽는다', { skip: !up }, async () => {
  const skill = 'fake-notes', guard = (mode) => ({ guardOf: async (hosts) => (hosts.includes('post.example') ? mode : 'auto') })
  const x = await start({ skill })
  assert.ok(acts(x))
  assert.deepEqual([x.a.confinedBy, x.a.linkSites, x.a.sites], ['link', ['post.example'], ['notes.example']])
  onlyReads(await start({ skill, more: guard('deny') }), '차단')
  assert.match((await start({ skill, more: guard('ask') })).a.askFirst, /post\.example/)
  // no PC when it starts: this permission is not used — a task of the project's tool starts as it did before it (2026-11-29)
  assert.equal((await start({ skill, more: { routeOf: async () => ({ kind: 'server' }) } })).a.confinedBy, 'plan')
  const deps = { sitesOf: async () => [], planOf: async () => [skill], guardOf: async () => 'auto', ruleOf: async () => null, waysOf: async () => null, routeOf: PC, projectOf: async () => true }
  const [{ id: threadId }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','시험 방') returning id`, [A])
  const go = (more) => AB.carrySites({ userId: A, threadId, said: [LINK], words: ['이어서 해 줘'], skill, startUrl: LINK }, { ...deps, ...more })
  assert.equal((await go({})).confinedBy, 'link')
  assert.equal((await go(guard('deny'))).act, false)
  assert.match((await go(guard('ask'))).askFirst, /post\.example/)
})
test('SL-U-06 「이어서」도 같은 규칙', { skip: !up }, async () => {
  const deps = { sitesOf: async () => [], planOf: async () => ['fake-notes'], guardOf: async () => 'auto', ruleOf: async () => null, waysOf: async () => null, routeOf: PC, projectOf: async () => true }
  const [{ id: threadId }] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','시험 방') returning id`, [A])
  const yes = await AB.carrySites({ userId: A, threadId, said: [LINK], words: ['이어서 해 줘'], startUrl: LINK }, deps)
  assert.deepEqual([yes.act, yes.linkSites, yes.confinedBy], [true, ['post.example'], 'link'])
  const no = await AB.carrySites({ userId: A, threadId, said: ['정리해 줘'], words: ['이어서 해 줘'], startUrl: LINK }, deps)
  assert.deepEqual([no.act, no.linkSites], [false, undefined])
  // a task that acts on the project's site while the PC is off keeps the link's site for when it goes on on the PC — not where the company asks or blocks
  const acts = { ...deps, routeOf: async () => ({ kind: 'server' }) }
  const mine = await AB.carrySites({ userId: A, threadId, said: [`노트에 넣어 줘 ${LINK}`], words: ['이어서'], startUrl: 'https://notes.example/' }, acts)
  assert.ok(mine.act)
  assert.deepEqual([mine.sites, mine.linkSites], [['notes.example'], ['post.example']])
  const asked = await AB.carrySites({ userId: A, threadId, said: [`노트에 넣어 줘 ${LINK}`], words: ['이어서'], startUrl: 'https://notes.example/' }, { ...acts, guardOf: async (h) => (h.includes('post.example') ? 'ask' : 'auto') })
  assert.equal(asked.linkSites, undefined)
  const off = await AB.carrySites({ userId: A, threadId, said: [LINK], words: ['이어서 해 줘'], startUrl: LINK }, { ...deps, routeOf: async () => ({ kind: 'server' }) })
  assert.equal(off.act, false)
})
