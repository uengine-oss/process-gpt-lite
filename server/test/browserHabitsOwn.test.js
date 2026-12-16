// 그 사람의 브라우저 습관(사이트별) — lib/browserHabitsOwn.js (2026-12-14 change browser-learn-from-pc-view). 스펙 openspec/specs/agent-browser
// 「프로젝트 밖에서 보여 준 것은 그 사람의 브라우저 습관으로 남는다」.
//   BHO-U-01 넣기 · 같은 줄(띄어쓰기 · 대소문자만 다른) · 방의 칩(「배웠어요: … 」, 습관의 id · 사이트 · 줄) · 사이트마다 HOST_MAX 개(오래된 것부터 빠짐)
//   BHO-U-02 되돌리기: 그 줄은 빠지고 「되돌린 줄」로 — 같은 줄은 다시 넣지 않는다(undone), 판정은 되돌린 줄을 읽는다 · 남의 id 는 0
//   BHO-U-03 같은 칸(pro_profile.browser_allows)의 지우기 승인 기억과 서로 밀어내지 않는다 — 지우기 승인 기억은 습관을 읽지도 세지도 않는다
//   BHO-U-04 한 사람의 작업 여럿이 한꺼번에 끝나도 넣은 줄을 잃지 않는다(읽은 그대로일 때만 쓰기)
//   BHO-U-05 다른 회사의 것은 읽지 않는다 · 칸이 없으면(sql/081 전) 아무것도 넣지 않고 그렇다고 말한다
// 로컬 Supabase 가 있으면 실제 테이블로(없으면 BHO-U-05 만).   cd server && node --test test/browserHabitsOwn.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const OH = await import('../lib/browserHabitsOwn.js')
const BA = await import('../lib/browserAllows.js')
const { q, pool } = await import('../lib/supa.js')
const { config } = await import('../config.js')
const db = await q('select browser_allows from pro_profile limit 1').then(() => true).catch(() => false)
const T = config.tenantId
const made = []
async function person() {
  const id = crypto.randomUUID()
  const tag = crypto.randomBytes(3).toString('hex')
  await q('insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,false)', [id, `pro-bho-${tag}@uengine.org`, `bho-${tag}`, T])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, '습관 시험', `pro-bho-${tag}@uengine.org`])
  made.push(id)
  return id
}
after(async () => {
  if (made.length) {
    await q('delete from pro_profile where user_id = any($1)', [made]).catch(() => {})
    await q('delete from users where id = any($1)', [made]).catch(() => {})
  }
  await pool.end()
})
const live = { skip: !db && '로컬 Supabase 가 없다' }
const LINE = '보관함이 가득 차면 소스가 0개인 빈 묶음을 지우고 새로 만든다'

test('BHO-U-01 넣기 · 같은 줄 · 방의 칩 · 사이트마다 여섯 개', live, async () => {
  const u = await person()
  const chips = []
  const post = async (uid, th, c) => { chips.push({ uid, th, c }); return { id: 'm-1' } }
  const r = await OH.addHabit({ userId: u, threadId: 'th-1', text: `  ${LINE} `, site: 'www.Notes.example', how: 'shown', taskId: 't-1' }, { post })
  assert.equal(r.saved, true)
  assert.deepEqual([r.item.host, r.item.line, r.item.how, r.item.cls, r.item.tenant], ['notes.example', LINE, 'shown', 'habit', String(T)])
  assert.deepEqual(chips, [{ uid: u, th: 'th-1', c: { icon: 'check', text: chips[0].c.text, habitLearned: { id: r.item.id, host: 'notes.example', line: LINE, how: 'shown', who: String(u) } } }])
  assert.match(chips[0].c.text, /notes\.example — 보관함이 가득 차면/)
  // the same line, its spacing and case aside: not twice, no chip
  const again = await OH.addHabit({ userId: u, threadId: 'th-1', text: LINE.replace(/ /g, '  '), site: 'notes.example' }, { post })
  assert.equal(again.already, true)
  assert.equal(chips.length, 1)
  // no room: kept, no chip
  assert.equal((await OH.addHabit({ userId: u, text: '다른 사이트의 습관', site: 'shop.example' }, { post })).saved, true)
  assert.equal(chips.length, 1)
  assert.deepEqual(await OH.habitList(u), [{ site: 'notes.example', text: LINE }, { site: 'shop.example', text: '다른 사이트의 습관' }])
  // a site keeps the newest HOST_MAX
  for (let i = 0; i < OH.HOST_MAX + 1; i++) assert.equal((await OH.addHabit({ userId: u, text: `줄 ${i}`, site: 'notes.example' })).saved, true)
  const l = await OH.list(u)
  assert.equal(l.kept, true)
  const notes = l.hosts.find((h) => h.host === 'notes.example')
  assert.equal(notes.habits.length, OH.HOST_MAX)
  assert.deepEqual(notes.habits.map((h) => h.line), ['줄 6', '줄 5', '줄 4', '줄 3', '줄 2', '줄 1'], '새것부터, 오래된 것이 빠졌다')
  assert.deepEqual(l.hosts.find((h) => h.host === 'shop.example').habits.map((h) => h.line), ['다른 사이트의 습관'])
  // nothing without a line or a site
  assert.deepEqual(await OH.addHabit({ userId: u, text: ' ', site: 'notes.example' }), { why: 'no line' })
  assert.deepEqual(await OH.addHabit({ userId: u, text: 'x', site: '' }), { why: 'no line' })
})

test('BHO-U-02 되돌리기: 빠지고 「되돌린 줄」로 — 같은 줄은 다시 넣지 않는다, 판정은 그것을 읽는다, 남의 id 는 0', live, async () => {
  const u = await person()
  const other = await person()
  const r = await OH.addHabit({ userId: u, text: LINE, site: 'notes.example' })
  assert.deepEqual(await OH.takeBack(other, r.item.id), { removed: 0 }, '남의 것은 되돌리지 못한다')
  assert.deepEqual(await OH.takeBack(u, 'not-an-id'), { removed: 0 })
  assert.deepEqual(await OH.takeBack(u, r.item.id), { removed: 1, host: 'notes.example', line: LINE })
  assert.deepEqual(await OH.takeBack(u, r.item.id), { removed: 0 }, '두 번째는 없음')
  assert.deepEqual(await OH.habitList(u), [])
  const f = await OH.habitsFor(u)
  assert.deepEqual(f, { habits: [], off: [`notes.example — ${LINE}`] })
  assert.equal((await OH.addHabit({ userId: u, text: LINE, site: 'notes.example' })).undone, true, '되돌린 줄은 다시 넣지 않는다')
  assert.equal((await OH.addHabit({ userId: u, text: LINE, site: 'shop.example' })).saved, true, '다른 사이트에서는 따로')
})

test('BHO-U-03 지우기 승인 기억과 같은 칸 — 서로 밀어내지 않고, 지우기 승인 기억은 습관을 읽지 않는다', live, async () => {
  const u = await person()
  await OH.addHabit({ userId: u, text: LINE, site: 'notes.example' })
  // many remembered removals (more than that list keeps): the habit stays
  for (let i = 0; i < 62; i++) await BA.remember(u, { host: 'notes.example', line: `지우기 ${i}` })
  assert.deepEqual(await OH.habitList(u), [{ site: 'notes.example', text: LINE }])
  assert.equal((await BA.linesFor(u, 'notes.example')).some((x) => x.line === LINE), false)
  assert.equal((await BA.list(u)).hosts[0].lines.some((x) => x.line === LINE), false)
  const [row] = await q('select browser_allows b from pro_profile where user_id=$1', [u])
  assert.equal(row.b.filter((e) => e.cls === 'irreversible').length, 60, '지우기 승인 기억은 그대로 60개까지')
  // a removal remembered after: the habits stay too; 거두기 of that host's removals leaves the habit
  await BA.revoke(u, 'notes.example')
  assert.deepEqual(await OH.habitList(u), [{ site: 'notes.example', text: LINE }])
})

test('BHO-U-04 한꺼번에 넣어도 잃지 않는다', live, async () => {
  const u = await person()
  const got = await Promise.all(Array.from({ length: 4 }, (_, i) => OH.addHabit({ userId: u, text: `동시 ${i}`, site: `s${i}.example` })))
  assert.deepEqual(got.map((r) => !!r.saved), [true, true, true, true], JSON.stringify(got.map((r) => r.why || '')))
  assert.equal((await OH.habitList(u)).length, 4)
})

test('BHO-U-05 다른 회사의 것은 읽지 않는다 · 칸이 없으면 아무것도 넣지 않는다', async () => {
  const mine = { id: crypto.randomUUID(), tenant: String(T), host: 'notes.example', cls: 'habit', line: '내 것', at: '2026-12-14T01:00:00Z' }
  const theirs = { ...mine, id: crypto.randomUUID(), tenant: `${T}-other`, line: '다른 회사의 것' }
  const query = async () => [{ browser_allows: [mine, theirs] }]
  assert.deepEqual(await OH.habitList('u', { query }), [{ site: 'notes.example', text: '내 것' }])
  assert.deepEqual((await OH.list('u', { query })).hosts, [{ host: 'notes.example', habits: [{ id: mine.id, line: '내 것', how: 'approved', at: mine.at }] }])
  const none = async () => { throw Object.assign(new Error('column "browser_allows" does not exist'), { code: '42703' }) }
  assert.deepEqual(await OH.addHabit({ userId: 'u', text: 'x', site: 'notes.example' }, { query: none }), { why: 'no_column' })
  assert.deepEqual(await OH.list('u', { query: none }), { kept: false, hosts: [] })
  assert.deepEqual(await OH.habitList('u', { query: none }), [])
  assert.deepEqual(await OH.takeBack('u', mine.id, { query: none }), { removed: 0, why: 'no_column' })
  // no profile row: nothing kept
  assert.deepEqual(await OH.addHabit({ userId: 'u', text: 'x', site: 'notes.example' }, { query: async () => [] }), { why: 'no profile' })
  // nowhere to keep one (no column · no profile row): the judgment gets null — and asks no model (lib/browserHabits.js learnHabits)
  assert.equal(await OH.habitsFor('u', { query: none }), null)
  assert.equal(await OH.habitsFor('u', { query: async () => [] }), null)
  assert.deepEqual(await OH.habitsFor('u', { query }), { habits: ['notes.example — 내 것'], off: [] })
  const { learnHabits } = await import('../lib/browserHabits.js')
  let asked = 0
  const task = { id: 't', userId: 'u', threadId: 'th', byAgent: true, approvedActs: [], shownSteps: [{ at: 1, ask: '', steps: [{ what: '검색', host: 'shop.example', at: 1 }] }] }
  const out = await learnHabits(task, { browser: { intentModel: () => 'front', gateModel: () => 'front', signInHost: () => false, habitBarred: () => false, GATE_JUDGE_MS: 1 },
    model: 'front', project: async () => null, own: (u) => OH.habitsFor(u, { query: none }), ask: async () => { asked++; return { probabilities: { habit: 1 } } },
    readStep: async () => { asked++; return { pick: 'look' } }, policy: async () => ({}), journal: () => {} })
  assert.deepEqual([out, asked], [[], 0], '둘 곳이 없으면 어떤 모델도 부르지 않는다')
})
