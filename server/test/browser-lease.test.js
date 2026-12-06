// A browser task's card when the server that ran it is gone (2026-12-03, M-1202-08 — lib/browserLease.js; spec browser-handoff 「서버가
// 다시 시작돼도 기다리던 작업 카드는 정직하게 끊김으로 보이고 다시 하기로 이어진다」, ADR openspec/changes/archive/2026-12-03-browser-task-lease/design.md).
//   BL-U-01…06  the rule (no database): which open card is whose, what a cut-off card says (Korean · English), the sweep's routing, the
//               cards it closes, looking again at the cards another server still holds
//   BL-D-01…04  the same on the database (a made-up person's thread): a dead holder's waiting card is cut off with its question, its
//               question card closes, a live holder's is left — and cut off once that holder goes silent; a card from before leases;
//               a development server's sweep keeps to its own company
//   BL-U-07     a sweep that fails at start (the database in recovery) is tried again, later and later, until one goes through — and
//               so is the start's vault reset (retrying)
//   BL-D-05…07  independent review 12-03: a sweep that read a card before its holder said so again never cuts it (nor one another server
//               claimed meanwhile); 「다시 하기」 claims the card in one statement (queued, held) — a claim whose server is gone is swept and
//               cut again, and a resume that does not get going puts the card back, both ready for 「다시 하기」 again; the room's
//               status says what its other tasks under way say (「입력 필요」 while one waits), else nothing
//   BL-D-08     confirmation review 12-03: two presses at once claim the card once; a claim's resume that lost the card to another run
//               never cuts it off (release cuts only while the card is still held by that claim — held.run, in the cut's own UPDATE)
//   node --test test/browser-lease.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const L = await import('../lib/browserLease.js')
const { withLang } = await import('../lib/lang.js')

const LEASE = 90_000
const NOW = Date.parse('2026-12-03T05:00:00Z')
const ago = (ms) => new Date(NOW - ms).toISOString()

test('BL-U-01 열린 카드는 누가 쥐었나: 이 서버 · 임대 안의 다른 서버 · 말이 끊긴 서버 · 쥔 이가 없는 카드 · 끝난 카드', () => {
  const me = 'pod-b:1:aaa'
  assert.equal(L.verdict({ state: 'needs_input', held: { by: me, at: ago(200_000) } }, { me, now: NOW, leaseMs: LEASE }), 'mine', '이 서버가 쥔 카드는 오래돼도 이 서버의 것')
  assert.equal(L.verdict({ state: 'running', held: { by: 'pod-a:1:xyz', at: ago(30_000) } }, { me, now: NOW, leaseMs: LEASE }), 'held', '다른 서버가 30초 전에 쥐었다고 함 — 그대로')
  assert.equal(L.verdict({ state: 'needs_input', held: { by: 'pod-a:1:xyz', at: ago(91_000) } }, { me, now: NOW, leaseMs: LEASE }), 'gone', '임대(90초)를 넘겨 말이 없는 서버')
  assert.equal(L.verdict({ state: 'queued' }, { me, now: NOW, leaseMs: LEASE }), 'gone', '쥔 이를 적지 않은 카드(임대 전에 만든 카드)')
  assert.equal(L.verdict({ state: 'running', held: { by: 'pod-a', at: 'not a time' } }, { me, now: NOW, leaseMs: LEASE }), 'gone')
  for (const state of ['done', 'failed', 'needs_review', 'cancelled']) assert.equal(L.verdict({ state, held: { by: 'pod-a', at: ago(1) } }, { me, now: NOW }), 'over')
  assert.notEqual(L.SERVER_ID, '', '이 프로세스의 이름')
  assert.equal(L.heldNow('x').by, 'x')
})

test('BL-U-02 끊긴 카드가 하는 말: 「끊김」 — 다시 하기로 이어진다는 것, 기다리던 물음, 끝난 상태(이어 가기가 받는 상태), 낡은 줄은 지움', () => {
  const p = withLang('ko', () => L.interruptPatch({ state: 'needs_input', need: 'approve', reason: '카드에서 승인하면 이어서 해요.', stall: { what: 'x' } }, { at: '2026-12-03T05:00:00Z', question: '이 파일을 올릴까요?' }))
  assert.equal(p.state, 'failed', '「다시 하기」 · 「다시 시도」 가 이어 갈 수 있는 끝난 상태')
  assert.equal(p.need, 'restart')
  assert.match(p.reason, /서버가 다시 시작되면서 이 작업이 끊겼어요\. 「다시 하기」를 누르면 멈춘 자리부터 이어서 해요\./)
  assert.equal(p.summary, p.reason, '예전 「승인하면 이어서 해요」를 남기지 않는다')
  assert.deepEqual(p.interrupted, { at: '2026-12-03T05:00:00Z', by: 'restart', was: 'needs_input', need: 'approve', question: '이 파일을 올릴까요?' })
  for (const k of ['stall', 'blocked', 'offer', 'held', 'resumedAt', 'answered', 'steered']) assert.equal(p[k], null, `${k} 지움`)
  const en = withLang('en', () => L.interruptPatch({ state: 'running' }, { by: 'stop', extra: { did: [{ kind: 'goto', text: 'a' }] } }))
  assert.match(en.reason, /^The server restarted and this task was cut off\. Press "Do it again"/, '단추 「다시 하기」의 영어 이름(Do it again) 그대로 — 「다시 시도」(Try again)가 아님')
  assert.equal(en.interrupted.by, 'stop')
  assert.equal(en.interrupted.question, undefined)
  assert.deepEqual(en.did, [{ kind: 'goto', text: 'a' }], '멈추는 서버가 아는 한 일도 함께')
  // a claim (「다시 하기」) cut off again before it got going: it still says what the first cut waited for
  const claimed = { state: 'queued', resumedAt: 'x', held: { by: 'gone' }, interrupted: { by: 'restart', was: 'needs_input', need: 'choice', question: '어느 계정으로 할까요?' } }
  const again = withLang('ko', () => L.interruptPatch(claimed, { at: 'now', by: 'restart' }))
  assert.deepEqual(again.interrupted, { at: 'now', by: 'restart', was: 'needs_input', need: 'choice', question: '어느 계정으로 할까요?' })
  assert.equal(again.resumedAt, null, '「다시 하기」를 다시 누를 수 있다')
  const back = withLang('ko', () => L.interruptPatch(claimed, { by: 'again' }))
  assert.match(back.reason, /「다시 하기」/)
  assert.doesNotMatch(back.reason, /서버가 다시 시작되면서/, '시작되지 못한 「다시 하기」는 서버 재시작이라고 말하지 않음')
  assert.equal(back.interrupted.question, '어느 계정으로 할까요?')
})

// a stand-in for the database: answers by the SQL's first words, keeps what was written
function fakeDb({ open = [], pending = [] } = {}) {
  const written = { tasks: [], closed: null, threads: null }
  const query = async (sql, params) => {
    if (/from pro_messages where kind in \('choice','vault'\)/.test(sql)) return pending.filter((c) => params[0].includes(c.task))
    if (/^\s*select m\.id::text as id, m\.thread_id/.test(sql)) return open.filter((r) => !params[1] || params[1].includes(r.id))
    if (/update pro_messages set content = content \|\| \$2::jsonb\s+where id=\$1::uuid and kind='task'/.test(sql)) {
      written.tasks.push({ id: params[0], patch: JSON.parse(params[1]), holder: params[3], lease: params[4] })
      return [{ id: params[0], thread_id: 'th', content: JSON.parse(params[1]) }]
    }
    if (/update pro_messages m set content = m\.content \|\| '\{"state":"expired","cutOff":true\}'/.test(sql)) { written.closed = params[0]; return [] }
    if (/update pro_threads t set status = r\.next/.test(sql)) { written.threads = params[0]; return [] }
    throw new Error(`unexpected SQL: ${sql.slice(0, 60)}`)
  }
  return { query, written }
}
const id = () => crypto.randomUUID()

test('BL-U-03 쓸기: 말이 끊긴 서버의 카드만 끊고, 살아 있는 서버의 카드는 다시 볼 목록으로', async () => {
  const [a, b, c, d] = [id(), id(), id(), id()]
  const nowMs = Date.now()
  const at = (ms) => new Date(nowMs - ms).toISOString()
  const open = [
    { id: a, content: { state: 'needs_input', need: 'choice', held: { by: 'old-pod', at: at(5 * 60_000) } }, user_id: 'u1', lang: 'ko', db_now: nowMs },
    { id: b, content: { state: 'running', held: { by: 'live-pod', at: at(10_000) } }, user_id: 'u1', lang: 'ko', db_now: nowMs },
    { id: c, content: { state: 'queued' }, user_id: 'u2', lang: 'en', db_now: nowMs },
    { id: d, content: { state: 'running', held: { by: 'me', at: at(5 * 60_000) } }, user_id: 'u2', lang: 'ko', db_now: nowMs },
  ]
  const got = []
  const r = await L.sweep({ me: 'me', leaseMs: LEASE, query: fakeDb({ open }).query, interrupt: async (rows) => { got.push(...rows.map((x) => x.id)); return rows.map((x) => x.id) } })
  assert.deepEqual(got.sort(), [a, c].sort(), '말이 끊긴 서버(5분) · 쥔 이 없는 카드만')
  assert.deepEqual(r.interrupted.sort(), [a, c].sort())
  assert.deepEqual(r.watching, [b], '10초 전에 말한 서버의 카드는 다시 볼 것')
  const none = await L.sweep({ ids: ['not-a-uuid'], query: async () => { throw new Error('no query for no ids') } })
  assert.deepEqual(none, { interrupted: [], watching: [] })
})

test('BL-U-04 끊을 때: 카드마다 그 사람의 말로, 기다리던 물음을 카드에, 물음 카드는 닫고, 방의 「입력 필요」 · 알림 · 작업 기록', async () => {
  const [a, c] = [id(), id()]
  const { query, written } = fakeDb({ pending: [{ id: id(), task: a, question: '어느 계정으로 할까요?' }] })
  const notes = []
  let settled = 0
  let flushed = 0
  const done = await L.interruptRows([
    { id: a, thread_id: 't1', content: { state: 'needs_input', need: 'choice', held: { by: 'old-pod', at: '2026-12-03T04:00:00Z' } }, user_id: 'u1', lang: 'ko' },
    { id: c, thread_id: 't2', content: { state: 'running' }, user_id: 'u2', lang: 'en' },
    { id: 'not-a-card', content: { state: 'running' } },
  ], { query, leaseMs: LEASE, note: (x) => notes.push(x), settle: () => { settled++ }, flush: () => { flushed++ } })
  assert.deepEqual(done, [a, c])
  // (cut off only as seen: the same holder and — another server's — still silent past the lease; a card nobody holds: no lease to wait)
  assert.deepEqual(written.tasks.map((t) => [t.id, t.holder, t.lease]), [[a, 'old-pod', LEASE], [c, '', null]])
  assert.equal(flushed, 1, '작업 기록은 알림 정리와 함께 씀')
  const pa = written.tasks.find((t) => t.id === a).patch, pc = written.tasks.find((t) => t.id === c).patch
  assert.match(pa.reason, /^서버가 다시 시작되면서/)
  assert.equal(pa.interrupted.question, '어느 계정으로 할까요?')
  assert.match(pc.reason, /^The server restarted/, '영어 모드인 사람은 영어로')
  assert.deepEqual(written.closed, [a, c], '두 작업의 남은 물음 카드를 닫음')
  assert.deepEqual(written.threads, [a, c])
  assert.equal(settled, 1, '알림 정리 한 번')
  assert.deepEqual(notes.map((n) => [n.taskId, n.kind, n.data.was]), [[a, 'interrupted', 'needs_input'], [c, 'interrupted', 'running']])
  assert.deepEqual(await L.interruptRows([], { query }), [])
})

test('BL-U-05 시작할 때 다른 서버가 쥐고 있던 카드는 그 카드만 다시 보고, 끝나거나 끊기면 멈춘다', async () => {
  const calls = []
  const answers = [{ interrupted: [], watching: ['x', 'y'] }, { interrupted: ['x'], watching: ['y'] }, { interrupted: ['y'], watching: [] }]
  const h = L.startSweep({ everyMs: 20, run: async (o = {}) => { calls.push(o.ids || null); return answers[calls.length - 1] || { interrupted: [], watching: [] } } })
  assert.deepEqual((await h.first).watching, ['x', 'y'])
  await new Promise((r) => setTimeout(r, 200))
  assert.deepEqual(calls, [null, ['x', 'y'], ['y']], '처음은 모두, 그다음은 남은 카드만, 남은 것이 없으면 그만')
  h.stop()
})

test('BL-U-07 시작할 때 쓸기가 실패하면(데이터베이스 recovery) 한 번 지나갈 때까지 점점 길게 다시 한다', async () => {
  let n = 0
  const h = L.startSweep({ everyMs: 20, retryMs: [15, 30], run: async (o = {}) => {
    n++
    if (!o.ids && n <= 2) throw new Error('the database system is in recovery mode')
    return { interrupted: [], watching: [] }
  } })
  assert.deepEqual(await h.first, { interrupted: [], watching: [], failed: true }, '첫 시도의 답: 실패 — 서버 시작은 막지 않음')
  await new Promise((r) => setTimeout(r, 200))
  assert.equal(n, 3, '두 번 실패 · 세 번째에 지나감, 그 뒤로는 다시 하지 않음')
  h.stop()
  // the start's other reset (vault requests) goes the same way: the start goes on, the reset goes through later
  let m = 0
  const v = L.retrying(async () => { if (++m === 1) throw new Error('recovery'); return 'done' }, { retryMs: [15], fallback: 'later' })
  assert.equal(await v.first, 'later')
  await new Promise((r) => setTimeout(r, 80))
  assert.equal(m, 2)
  v.stop()
})

test('BL-U-06 박동 간격 · 임대 기간은 환경 값으로(기본 30초 · 90초)', () => {
  const was = { b: process.env.PRO_BROWSER_BEAT_MS, l: process.env.PRO_BROWSER_LEASE_MS }
  delete process.env.PRO_BROWSER_BEAT_MS; delete process.env.PRO_BROWSER_LEASE_MS
  assert.deepEqual(L.LIMITS(), { beatMs: 30_000, leaseMs: 90_000 })
  process.env.PRO_BROWSER_BEAT_MS = '1000'; process.env.PRO_BROWSER_LEASE_MS = 'x'
  assert.deepEqual(L.LIMITS(), { beatMs: 1000, leaseMs: 90_000 })
  if (was.b === undefined) delete process.env.PRO_BROWSER_BEAT_MS; else process.env.PRO_BROWSER_BEAT_MS = was.b
  if (was.l === undefined) delete process.env.PRO_BROWSER_LEASE_MS; else process.env.PRO_BROWSER_LEASE_MS = was.l
})

// ---- on the database ----
const { q, pool } = await import('../lib/supa.js')
const user = crypto.randomUUID()
let thread = null
const card = async (content) => (await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','task',$2) returning id::text as id`, [thread, content]))[0].id
const read = async (mid) => (await q('select content from pro_messages where id=$1', [mid]))[0].content
after(async () => { if (thread) await q('delete from pro_threads where user_id=$1', [user]); await pool.end() })

test('BL-D-01 DB: 죽은 서버가 기다리던 카드는 끊김으로, 그 물음 카드는 닫힘으로 — 살아 있는 서버의 카드는 그대로', async () => {
  ;[{ id: thread }] = await q(`insert into pro_threads(user_id, kind, title) values ($1,'chat','browser lease test') returning id::text as id`, [user])
  await q(`update pro_threads set status='needs_input' where id=$1`, [thread])
  const dead = await card({ title: '파일 올리기', goal: 'g', state: 'needs_input', need: 'approve', reason: '카드에서 승인하면 이어서 해요.', held: { by: 'gone-pod:1:aaa', at: new Date(Date.now() - 10 * 60_000).toISOString() } })
  const [{ id: ask }] = await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','choice',$2) returning id::text as id`,
    [thread, { taskId: dead, question: '이 파일을 사이트에 올릴까요?', options: ['승인', '취소'], approval: true, state: 'pending' }])
  const live = await card({ title: '살아 있는 작업', goal: 'g', state: 'running' })
  await q(`update pro_messages set content = content || jsonb_build_object('held', jsonb_build_object('by', 'live-pod:1:bbb', 'at', now())) where id=$1`, [live])
  const r = await L.sweep({ ids: [dead, live], me: 'this-pod:1:ccc' })
  assert.deepEqual(r.interrupted, [dead])
  assert.deepEqual(r.watching, [live])
  const c = await read(dead)
  assert.equal(c.state, 'failed')
  assert.equal(c.need, 'restart')
  assert.match(c.reason, /서버가 다시 시작되면서 이 작업이 끊겼어요/)
  assert.equal(c.interrupted.was, 'needs_input')
  assert.equal(c.interrupted.need, 'approve')
  assert.equal(c.interrupted.question, '이 파일을 사이트에 올릴까요?')
  assert.equal(c.held, null)
  const a = await read(ask)
  assert.equal(a.state, 'expired')
  assert.equal(a.cutOff, true)
  assert.equal((await q('select status from pro_threads where id=$1', [thread]))[0].status, 'working', '방의 「입력 필요」도 끝 — 같은 방에서 아직 진행 중인 작업이 있어 「작업 중」')
  assert.equal((await read(live)).state, 'running', '살아 있는 서버의 카드는 건드리지 않음')
})

test('BL-D-02 DB: 쥔 서버가 임대 동안 말이 없으면 다음 쓸기에서 끊김 — 이미 끝난 카드는 그대로', async () => {
  const live = await card({ title: '조용해진 서버의 작업', goal: 'g', state: 'running', held: { by: 'live-pod:1:bbb', at: new Date(Date.now() - 2 * 60_000).toISOString() } })
  const done = await card({ title: '끝난 작업', goal: 'g', state: 'done', held: { by: 'gone', at: new Date(0).toISOString() } })
  const r = await L.sweep({ ids: [live, done], me: 'this-pod:1:ccc', leaseMs: 90_000 })
  assert.deepEqual(r.interrupted, [live])
  assert.equal((await read(live)).need, 'restart')
  assert.equal((await read(done)).state, 'done')
})

test('BL-D-03 DB: 임대가 생기기 전 카드(쥔 이 없음)는 예전처럼 끝내되, 이제는 「끊김」으로 정직하게', async () => {
  const old = await card({ title: '예전 카드', goal: 'g', state: 'queued', reason: '앞 작업이 끝나면 시작해요', blocked: { title: 'x' } })
  const r = await L.sweep({ ids: [old], me: 'this-pod:1:ccc' })
  assert.deepEqual(r.interrupted, [old])
  const c = await read(old)
  assert.equal(c.state, 'failed')
  assert.equal(c.interrupted.was, 'queued')
  assert.equal(c.blocked, null)
})

test('BL-D-04 DB: 개발 · 시험 서버의 쓸기(PRO_BROWSER_SWEEP=1)는 그 회사 사람의 카드만 — 다른 회사(또는 회사가 없는) 사람의 카드는 그대로', async () => {
  const other = await card({ title: '다른 회사의 작업', goal: 'g', state: 'running' })
  const r = await L.sweep({ ids: [other], me: 'this-pod:1:ccc', tenant: `no-such-tenant-${crypto.randomBytes(3).toString('hex')}` })
  assert.deepEqual(r, { interrupted: [], watching: [] })
  assert.equal((await read(other)).state, 'running')
})

// ---- independent review 12-03 ----
const stale = () => new Date(Date.now() - 5 * 60_000).toISOString()
const cutCard = async (extra = {}) => card({ title: '끊긴 작업', goal: 'g', state: 'failed', need: 'restart', reason: '서버가 다시 시작되면서 이 작업이 끊겼어요.',
  interrupted: { at: new Date().toISOString(), by: 'restart', was: 'needs_input', need: 'choice', question: '어느 계정으로 할까요?' }, ...extra })

test('BL-D-05 DB: 쓸기가 낡은 카드를 읽은 뒤 쥔 서버가 다시 말하면(박동) 끊지 않는다 — 그사이 다른 서버가 가져간 카드도', async () => {
  const beaten = await card({ title: '방금 박동한 작업', goal: 'g', state: 'needs_input', held: { by: 'live-pod:1:bbb', at: stale() } })
  // the sweep reads it (5 minutes silent: 'gone') — and before its cut lands, the holder beats
  const r = await L.sweep({ ids: [beaten], me: 'this-pod:1:ccc', leaseMs: LEASE, interrupt: async (rows, o) => {
    await q(`update pro_messages set content = jsonb_set(content, '{held}', jsonb_build_object('by', 'live-pod:1:bbb', 'at', now())) where id=$1`, [beaten])
    return L.interruptRows(rows, o)
  } })
  assert.deepEqual(r.interrupted, [], '쥔 서버가 방금 말했다 — 끊지 않음')
  let c = await read(beaten)
  assert.equal(c.state, 'needs_input')
  assert.equal(c.held.by, 'live-pod:1:bbb')
  // the same, but another server took it meanwhile (its 「다시 하기」 claim): not this sweep's to cut either
  const taken = await card({ title: '다른 서버가 가져간 작업', goal: 'g', state: 'running', held: { by: 'old-pod:1:aaa', at: stale() } })
  const r2 = await L.sweep({ ids: [taken], me: 'this-pod:1:ccc', leaseMs: LEASE, interrupt: async (rows, o) => {
    await q(`update pro_messages set content = jsonb_set(content, '{held}', jsonb_build_object('by', 'new-pod:1:ddd', 'at', '2000-01-01T00:00:00Z'::timestamptz)) where id=$1`, [taken])
    return L.interruptRows(rows, o)
  } })
  assert.deepEqual(r2.interrupted, [], '본 쥔 서버와 다름 — 끊지 않음')
  c = await read(taken)
  assert.equal(c.state, 'running')
  // and the holder that is still silent is cut off as before
  const silent = await card({ title: '말이 없는 서버의 작업', goal: 'g', state: 'needs_input', held: { by: 'live-pod:1:bbb', at: stale() } })
  assert.deepEqual((await L.sweep({ ids: [silent], me: 'this-pod:1:ccc', leaseMs: LEASE })).interrupted, [silent])
})

test('BL-D-06 DB: 「다시 하기」는 한 문장으로 카드를 가져간다(대기 · 쥔 서버) — 그 서버가 사라지면 쓸기가 다시 끊고, 시작되지 못한 이어 가기는 카드를 되돌린다', async () => {
  const id = await cutCard()
  // claimed by a server that is gone before its task gets going (the resume never settles)
  const first = await L.again({ userId: user, taskId: id, me: 'gone-pod:1:eee', resume: () => new Promise(() => {}) })
  assert.equal(first.status, 200)
  let c = await read(id)
  assert.equal(c.state, 'queued', '누른 순간 카드는 「대기」 — 단추 없음')
  assert.equal(c.need, null)
  assert.equal(c.held.by, 'gone-pod:1:eee')
  assert.ok(c.resumedAt)
  assert.equal(c.held.run, first.claim, '누름마다 제 표(held.run)')
  assert.equal(c.interrupted.question, '어느 계정으로 할까요?', '처음 끊길 때 묻던 것은 그대로')
  assert.equal((await L.again({ userId: user, taskId: id, me: 'this-pod:1:ccc', resume: () => null })).status, 409, '두 번째 누름은 409')
  assert.equal((await L.again({ userId: crypto.randomUUID(), taskId: id, resume: () => null })).status, 409, '다른 사람의 카드는 409')
  assert.equal((await L.again({ userId: user, taskId: 'x', resume: () => null })).status, 400)
  // the next sweep (past the lease of that claim) cuts it off again — the button is back
  await new Promise((r) => setTimeout(r, 30))
  const r = await L.sweep({ ids: [id], me: 'this-pod:1:ccc', leaseMs: 10 })
  assert.deepEqual(r.interrupted, [id])
  c = await read(id)
  assert.equal(c.state, 'failed')
  assert.equal(c.need, 'restart')
  assert.equal(c.resumedAt, null, '「다시 하기」를 다시 누를 수 있다')
  assert.equal(c.held, null)
  assert.deepEqual([c.interrupted.was, c.interrupted.need, c.interrupted.question], ['needs_input', 'choice', '어느 계정으로 할까요?'])
  // pressed again on a live server whose resume does not get going (it fails before the task is under way): the card is put back
  const again = await L.again({ userId: user, taskId: id, me: 'this-pod:1:ccc', resume: async () => { throw new Error('the plan could not be read') } })
  assert.equal(again.status, 200)
  assert.deepEqual(await again.settled, [id])
  c = await read(id)
  assert.equal(c.state, 'failed')
  assert.equal(c.need, 'restart')
  assert.equal(c.interrupted.by, 'again')
  assert.match(c.reason, /「다시 하기」/)
  assert.equal(c.resumedAt, null)
  // …and a resume still under way here (live) is left alone
  const third = await L.again({ userId: user, taskId: id, me: 'this-pod:1:ccc', resume: async () => ({ state: 'done' }), live: () => true })
  assert.deepEqual(await third.settled, [])
  assert.equal((await read(id)).state, 'queued')
  // …and so is a run let go here (this server's stop cuts its card off itself, with what it asked)
  const other = await cutCard()
  const fourth = await L.again({ userId: user, taskId: other, me: 'this-pod:1:ccc', resume: async () => ({ state: 'cancelled', lost: true }) })
  assert.deepEqual(await fourth.settled, [])
  assert.equal((await read(other)).state, 'queued')
})

test('BL-D-08 DB: 동시에 두 번 눌러도 카드는 한 번만 가져가고, 다른 실행에게 카드를 내준 「다시 하기」는 그 카드를 끊지 않는다', async () => {
  const id = await cutCard()
  const both = await Promise.all([1, 2].map(() => L.again({ userId: user, taskId: id, me: 'this-pod:1:ccc', resume: () => new Promise(() => {}) })))
  assert.deepEqual(both.map((x) => x.status).sort(), [200, 409], '동시에 누른 둘 가운데 하나만')
  // a claim whose resume lost the card: another run of it holds it now (the chat's resume came first here, or a later claim's run)
  const other = await cutCard()
  let finish
  const a = await L.again({ userId: user, taskId: other, me: 'this-pod:1:ccc', resume: () => new Promise((r) => { finish = r }) })
  assert.equal(a.status, 200)
  await q(`update pro_messages set content = content || jsonb_build_object('state', 'running', 'held', jsonb_build_object('by', 'this-pod:1:ccc', 'at', now(), 'run', 'the-winning-run')) where id=$1`, [other])
  finish({ state: 'cancelled', taken: true, summary: '' })
  assert.deepEqual(await a.settled, [], '진 쪽의 되돌리기는 이긴 실행의 카드를 끊지 않음')
  const c = await read(other)
  assert.equal(c.state, 'running')
  assert.equal(c.held.run, 'the-winning-run')
})

test('BL-D-07 DB: 끊을 때 방의 상태는 그 방에 남은 작업을 따른다 — 다른 작업이 묻고 있으면 「입력 필요」 그대로, 없으면 지움', async () => {
  const [{ id: room }] = await q(`insert into pro_threads(user_id, kind, title) values ($1,'chat','browser lease room') returning id::text as id`, [user])
  await q(`update pro_threads set status='needs_input' where id=$1`, [room])
  const inRoom = async (content) => (await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','task',$2) returning id::text as id`, [room, content]))[0].id
  const dead = await inRoom({ title: '죽은 서버의 작업', goal: 'g', state: 'needs_input', held: { by: 'gone-pod:1:aaa', at: stale() } })
  const other = await inRoom({ title: '살아 있는 작업', goal: 'g', state: 'needs_input' })
  await q(`update pro_messages set content = content || jsonb_build_object('held', jsonb_build_object('by', 'live-pod:1:bbb', 'at', now())) where id=$1`, [other])
  assert.deepEqual((await L.sweep({ ids: [dead, other], me: 'this-pod:1:ccc', leaseMs: LEASE })).interrupted, [dead])
  assert.equal((await q('select status from pro_threads where id=$1', [room]))[0].status, 'needs_input', '다른 작업이 아직 묻고 있다')
  await q(`update pro_messages set content = content || '{"state":"done"}'::jsonb where id=$1`, [other])
  const late = await inRoom({ title: '또 끊긴 작업', goal: 'g', state: 'running', held: { by: 'gone-pod:1:aaa', at: stale() } })
  assert.deepEqual((await L.sweep({ ids: [late], me: 'this-pod:1:ccc', leaseMs: LEASE })).interrupted, [late])
  assert.equal((await q('select status from pro_threads where id=$1', [room]))[0].status, null, '이제 진행 중인 작업이 없다')
})
