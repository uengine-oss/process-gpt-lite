// A browser task's card when the server that ran it is gone (2026-12-03, M-1202-08 — lib/browserLease.js; spec browser-handoff 「서버가
// 다시 시작돼도 기다리던 작업 카드는 정직하게 끊김으로 보이고 다시 하기로 이어진다」, ADR 2026-12-03-browser-task-lease).
//   BL-U-01…06  the rule (no database): which open card is whose, what a cut-off card says (Korean · English), the sweep's routing, the
//               cards it closes, looking again at the cards another server still holds
//   BL-D-01…03  the same on the database (a made-up person's thread): a dead holder's waiting card is cut off with its question, its
//               question card closes, a live holder's is left — and cut off once that holder goes silent; a card from before leases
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
  assert.match(en.reason, /^The server restarted and this task was cut off\. Press "Try again"/)
  assert.equal(en.interrupted.by, 'stop')
  assert.equal(en.interrupted.question, undefined)
  assert.deepEqual(en.did, [{ kind: 'goto', text: 'a' }], '멈추는 서버가 아는 한 일도 함께')
})

// a stand-in for the database: answers by the SQL's first words, keeps what was written
function fakeDb({ open = [], pending = [] } = {}) {
  const written = { tasks: [], closed: null, threads: null }
  const query = async (sql, params) => {
    if (/from pro_messages where kind in \('choice','vault'\)/.test(sql)) return pending.filter((c) => params[0].includes(c.task))
    if (/^\s*select m\.id::text as id, m\.thread_id/.test(sql)) return open.filter((r) => !params[1] || params[1].includes(r.id))
    if (/update pro_messages set content = content \|\| \$2::jsonb where id=\$1::uuid and kind='task'/.test(sql)) {
      written.tasks.push({ id: params[0], patch: JSON.parse(params[1]) })
      return [{ id: params[0], thread_id: 'th', content: JSON.parse(params[1]) }]
    }
    if (/update pro_messages m set content = m\.content \|\| '\{"state":"expired","cutOff":true\}'/.test(sql)) { written.closed = params[0]; return [] }
    if (/update pro_threads set status=null/.test(sql)) { written.threads = params[0]; return [] }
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
  const done = await L.interruptRows([
    { id: a, thread_id: 't1', content: { state: 'needs_input', need: 'choice' }, user_id: 'u1', lang: 'ko' },
    { id: c, thread_id: 't2', content: { state: 'running' }, user_id: 'u2', lang: 'en' },
    { id: 'not-a-card', content: { state: 'running' } },
  ], { query, note: (x) => notes.push(x), settle: () => { settled++ } })
  assert.deepEqual(done, [a, c])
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
  assert.equal((await q('select status from pro_threads where id=$1', [thread]))[0].status, null, '방의 「입력 필요」도 끝')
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
