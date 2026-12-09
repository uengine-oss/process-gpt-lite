// 예약마다 로그인 동의 — 실제 데이터베이스에서 (lib/scheduleLogins.js, spec openspec/specs/scheduled-login-consent). 모델은 없다(사이트 읽기 · 판정 ·
// 회사 가드레일은 가짜를 건넨다). 지어낸 사람 둘(윤가람 · 다른 사람), 두 회사(sched-login-int-a · -b) — 끝나면 지운다.
//   SLC-U-03 「안 함」 · SLC-U-05 거두기(그 예약의 동의받은 작업도 멈춤) · SLC-U-06 예약을 지우면 동의도 · SLC-U-08 다른 사람 404 · SLC-U-09 두 번 답하기
//   SLC-U-21 「기록」 회사: 허락 줄(allow_audit) · SLC-U-25 「묻기」 회사: 카드에 정책 줄, 허락하면 원장에 require_approval · approved 한 줄
//   SLC-U-29 목록은 지금 회사의 예약만 · SLC-U-33 「묻기」 회사에서 설정의 「허락하기」도 카드와 같다 · 다시 묻기(만료) · 막힘 409 capped
//   cd server && node --test test/scheduleLogins.integration.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

process.env.PRO_TENANT_FROM_HEADER = '1'
process.env.PRO_TENANT_ID = 'sched-login-int-a'
delete process.env.PRO_SCHEDULE_LOGINS
const { pool, q } = await import('../lib/supa.js')
const SL = await import('../lib/scheduleLogins.js')
const T = await import('../lib/tenant.js')
const S = await import('../lib/scheduler.js')
const { mainThread } = await import('../lib/store.js')

const up = await q('select 1').then(() => true, () => false)
const A = crypto.randomUUID()
const B = crypto.randomUUID()
const TA = 'sched-login-int-a'
const TB = 'sched-login-int-b'
const made = []
const read = async () => ({ sites: ['notes.localhost'], labels: ['노트 서비스'], skills: ['notes-service'], signIns: [] })
const need = async () => ({ need: true, p: 0.9, via: 'fake' })
const capWith = (guard) => async () => ({ capped: guard === 'deny' ? 'guarded' : null, guard })

const madeTenants = []
if (up) {
  for (const id of [TA, TB]) { const r = await q('insert into public.tenants (id) values ($1) on conflict do nothing returning id', [id]); if (r.length) madeTenants.push(id) }
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,'윤가람',$5), ($1,$2,'윤가람',$6), ($3,$4,'다른 사람',$5)`,
    [A, `sched-login-int-a-${A.slice(0, 8)}@example.test`, B, `sched-login-int-b-${B.slice(0, 8)}@example.test`, TA, TB])
}
after(async () => {
  if (up) {
    if (made.length) await q('delete from pro_schedules where id = any($1::uuid[])', [made]).catch(() => {})
    await q(`delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1::uuid[]))`, [[A, B]]).catch(() => {})
    await q('delete from pro_threads where user_id = any($1::uuid[])', [[A, B]]).catch(() => {})
    await q('delete from pro_policy_decisions where user_id = any($1::uuid[])', [[A, B]]).catch(() => {})
    await q('delete from users where id = any($1::uuid[])', [[A, B]]).catch(() => {})
    if (madeTenants.length) await q('delete from public.tenants where id = any($1::text[])', [madeTenants]).catch(() => {})
  }
  await pool.end()
})
const inA = (fn) => T.withTenant(TA, fn)
async function schedule(userId = A, tenant = TA, more = {}) {
  const s = await T.withTenant(tenant, () => S.createSchedule({ userId, name: '노트 정리', cron: '0 9 1 * *', prompt: '노트 서비스에서 2개월이 넘은 노트를 내려받아 백업한 뒤 지운다', threadId: null, notify: 'always' }))
  made.push(s.id)
  if (more.params) await q('update pro_schedules set params=$2 where id=$1', [s.id, more.params])
  return (await q('select * from pro_schedules where id=$1', [s.id]))[0]
}
const loginOf = async (id) => (await q('select state->\'login\' as l from pro_schedules where id=$1', [id]))[0]?.l
const asked = async (s, guard = 'auto') => inA(async () => {
  const th = (await mainThread(A)).id
  const r = await SL.afterSchedule({ userId: A, threadId: th, s, text: '매월 노트 서비스 정리해 줘' }, { read, decide: need, cap: capWith(guard) })
  assert.equal(r.asked, true)
  return { ...r, th }
})
const ledgerOf = (userId) => q(`select decision, status, approved_by::text as by, subject, facts from pro_policy_decisions where user_id=$1 order by created_at`, [userId])

test('예약을 만든 뒤 카드 · 「허락」하면 허락 · 만료일, 카드는 「허락했어요」 · SLC-U-03 「안 함」', { skip: !up }, async () => {
  const s = await schedule()
  const { login, card } = await asked(s)
  assert.equal(card.kind, 'chip')
  assert.equal(card.content.loginAsk.id, login.id)
  assert.deepEqual(card.content.loginAsk.sites, ['notes.localhost'])
  assert.equal(card.content.loginAsk.guard, undefined, 'no policy line in a company that does not ask first')
  assert.equal((await loginOf(s.id)).cardId, card.id)
  const g = await inA(() => SL.answer({ id: A }, s.id, { consentId: login.id, answer: 'grant' }, { cap: capWith('auto') }))
  assert.equal(g.status, 'granted')
  const l = await loginOf(s.id)
  assert.equal(l.status, 'granted')
  assert.ok(Date.parse(l.until) - Date.now() > 89 * 86_400_000 && Date.parse(l.until) - Date.now() < 91 * 86_400_000)
  assert.equal((await q('select content from pro_messages where id=$1', [card.id]))[0].content.loginAsk.state, 'granted')
  assert.equal((await ledgerOf(A)).length, 0, 'no ledger line in a company that allows working as the person')
  // SLC-U-03
  const s2 = await schedule()
  const a2 = await asked(s2)
  const d = await inA(() => SL.answer({ id: A }, s2.id, { consentId: a2.login.id, answer: 'decline' }))
  assert.equal(d.status, 'declined')
  assert.deepEqual(await inA(() => SL.consentFor({ userId: A, scheduleId: s2.id, sk: { hosts: ['notes.localhost'] } }, { cap: capWith('auto') })), { why: SL.WHY.none })
  assert.equal((await loginOf(s2.id)).status, 'declined', 'not asked again over the person\'s 「안 함」')
})

test('SLC-U-08 다른 사람의 예약은 404 · SLC-U-09 같은 카드에 두 번 답하면 하나만 남고 409 answered', { skip: !up }, async () => {
  const s = await schedule()
  const { login } = await asked(s)
  for (const fn of [() => SL.answer({ id: B }, s.id, { consentId: login.id, answer: 'grant' }), () => SL.revoke({ id: B }, s.id), () => SL.grant({ id: B }, s.id)]) {
    await assert.rejects(inA(fn), (e) => e.status === 404)
  }
  assert.equal((await loginOf(s.id)).status, 'asked')
  const two = await Promise.allSettled([
    inA(() => SL.answer({ id: A }, s.id, { consentId: login.id, answer: 'grant' }, { cap: capWith('auto') })),
    inA(() => SL.answer({ id: A }, s.id, { consentId: login.id, answer: 'decline' }, { cap: capWith('auto') })),
  ])
  assert.equal(two.filter((x) => x.status === 'fulfilled').length, 1)
  const lost = two.find((x) => x.status === 'rejected')
  assert.equal(lost.reason.status, 409); assert.equal(lost.reason.code, 'answered')
  const kept = two.find((x) => x.status === 'fulfilled').value.status
  assert.equal((await loginOf(s.id)).status, kept)
})

test('SLC-U-05 거두기: 그 뒤에는 쓰지 않고 다시 묻지 않으며, 그 예약의 동의받은 작업도 멈춘다 · SLC-U-06 예약을 지우면 동의도 없어진다', { skip: !up }, async () => {
  const s = await schedule()
  const { login } = await asked(s)
  await inA(() => SL.answer({ id: A }, s.id, { consentId: login.id, answer: 'grant' }, { cap: capWith('auto') }))
  assert.ok((await inA(() => SL.consentFor({ userId: A, scheduleId: s.id, sk: { hosts: ['notes.localhost'] } }, { cap: capWith('auto') }))).use)
  const stopped = []
  const r = await inA(() => SL.revoke({ id: A }, s.id, { stop: async (u, id) => { stopped.push([u, id]); return 1 } }))
  assert.equal(r.status, 'revoked')
  assert.deepEqual(stopped, [[A, s.id]])
  assert.deepEqual(await inA(() => SL.consentFor({ userId: A, scheduleId: s.id, sk: { hosts: ['notes.localhost'] } }, { cap: capWith('auto') })), { why: SL.WHY.none })
  assert.equal((await loginOf(s.id)).status, 'revoked')
  await inA(() => S.deleteSchedule(A, s.id))
  assert.ok(!(await inA(() => SL.list({ id: A }, { cap: capWith('auto') }))).some((x) => x.scheduleId === s.id))
})

test('SLC-U-25 「묻기」 회사: 카드에 정책 줄, 허락하면 결정 원장에 require_approval · approved(그 사람) 한 줄 · SLC-U-21 「기록」은 allow_audit 줄', { skip: !up }, async () => {
  const s = await schedule()
  const { login, card } = await asked(s, 'ask')
  assert.equal(card.content.loginAsk.guard, 'ask')
  assert.match(card.content.loginAsk.policy, /회사 정책: 내 계정으로 하는 작업은 먼저 묻기/)
  const before = (await ledgerOf(A)).length
  await inA(() => SL.answer({ id: A }, s.id, { consentId: login.id, answer: 'grant' }, { cap: capWith('ask') }))
  const lines = (await ledgerOf(A)).slice(before)
  assert.equal(lines.length, 1)
  assert.equal(lines[0].decision, 'require_approval'); assert.equal(lines[0].status, 'approved'); assert.equal(lines[0].by, A)
  assert.match(lines[0].subject, /notes\.localhost: 예약 「노트 정리」의 내 계정 로그인 허락/)
  assert.equal(lines[0].facts.class, 'account')
  assert.equal((await loginOf(s.id)).guard, 'ask')
  assert.ok((await inA(() => SL.consentFor({ userId: A, scheduleId: s.id, sk: { hosts: ['notes.localhost'] } }, { cap: capWith('ask') }))).use, 'asked with the policy shown: used, not asked again')
  // SLC-U-21
  const s2 = await schedule()
  const a2 = await asked(s2, 'audit')
  await inA(() => SL.answer({ id: A }, s2.id, { consentId: a2.login.id, answer: 'grant' }, { cap: capWith('audit') }))
  const l2 = (await ledgerOf(A)).at(-1)
  assert.equal(l2.decision, 'allow_audit'); assert.equal(l2.status, 'executed')
})

test('SLC-U-33 「묻기」 회사에서 설정의 「허락하기」: 카드와 같이 정책을 저장하고 원장에 한 줄 · 다시 묻기 고리에 빠지지 않는다 · 막혔으면 409 capped', { skip: !up }, async () => {
  const s = await schedule()
  const before = (await ledgerOf(A)).length
  const g = await inA(() => SL.grant({ id: A }, s.id, { read, cap: capWith('ask') }))
  assert.equal(g.status, 'granted'); assert.equal(g.guard, 'ask'); assert.equal(g.via, 'settings')
  assert.equal((await ledgerOf(A)).length, before + 1)
  assert.equal((await ledgerOf(A)).at(-1).decision, 'require_approval')
  assert.ok((await inA(() => SL.consentFor({ userId: A, scheduleId: s.id, sk: { hosts: ['notes.localhost'] } }, { cap: capWith('ask') }))).use)
  const s2 = await schedule()
  await assert.rejects(inA(() => SL.grant({ id: A }, s2.id, { read, cap: capWith('deny') })), (e) => e.status === 409 && e.code === 'capped')
  // (no site in its words: nothing to allow)
  await assert.rejects(inA(() => SL.grant({ id: A }, s2.id, { read: async () => ({ sites: [] }), cap: capWith('auto') })), (e) => e.status === 422 && e.code === 'no_sites')
})

test('SLC-U-29 목록은 지금 회사(요청의 회사)의 내 예약만 · SLC-U-07 할 일이 바뀌면 쓰지 않고 그 예약의 대화에 카드를 한 번 다시', { skip: !up }, async () => {
  const sa = await schedule(A, TA)
  const sb = await schedule(A, TB)
  const la = await inA(() => SL.list({ id: A }, { cap: capWith('auto') }))
  assert.ok(la.some((x) => x.scheduleId === sa.id))
  assert.ok(!la.some((x) => x.scheduleId === sb.id))
  const lb = await T.withTenant(TB, () => SL.list({ id: A }, { cap: capWith('auto') }))
  assert.ok(lb.some((x) => x.scheduleId === sb.id) && !lb.some((x) => x.scheduleId === sa.id))
  // (another company's address: its schedule is not found here)
  await assert.rejects(inA(() => SL.revoke({ id: A }, sb.id)), (e) => e.status === 404)
  // SLC-U-07 — the schedule's inputs change after the grant
  const { login } = await asked(sa)
  await inA(() => SL.answer({ id: A }, sa.id, { consentId: login.id, answer: 'grant' }, { cap: capWith('auto') }))
  await q('update pro_schedules set params=$2 where id=$1', [sa.id, { region: '바뀐 입력' }])
  const r = await inA(() => SL.consentFor({ userId: A, scheduleId: sa.id, sk: { hosts: ['notes.localhost'] } }, { cap: capWith('auto') }))
  assert.deepEqual(r, { why: SL.WHY.changed })
  const l = await loginOf(sa.id)
  assert.equal(l.status, 'asked')
  assert.equal(l.again, 'changed')
  const [card] = await q('select content from pro_messages where id=$1', [l.cardId])
  assert.match(card.content.text, /^예약의 할 일이 바뀌어 다시 여쭤요/)
  assert.equal(card.content.context?.action, 'aside', 'in the schedule\'s own conversation')
  // (once: asked already — not a second card)
  await inA(() => SL.consentFor({ userId: A, scheduleId: sa.id, sk: { hosts: ['notes.localhost'] } }, { cap: capWith('auto') }))
  assert.equal((await loginOf(sa.id)).id, l.id)
})
