// 후행 습관 · 원칙 — 실제 데이터베이스로(change followups-doc-code-gaps). 지어낸 사람 둘, 끝나면 모두 지운다.
//   FG-I-01 지운 습관은 흔적(state removed)으로 남아 목록 · 묻기에서 빠지고, 같은 일을 또 해도 다시 배우지 않는다 · 사람이 직접 말하면 돌아온다 · 남의 것은 못 지움 · 흔적은 100개
//   FG-I-01c 습관을 지우면 그 습관을 묻던 카드가 닫혀, 남은 카드가 지운 습관을 되살리지 못한다
//   FG-I-02 프로젝트 원칙은 지금 것 + 이력 20개(21행)만 남는다
//   FG-I-03 개인 습관 공개를 끄면(habit_publish off) 설정 읽기가 off 로 나온다(그래프에 쓰지 않는 길의 문)
// Run: node --test --test-concurrency=1 test/followups-doc-gaps.integration.test.js   (로컬 Supabase)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const { q, pool } = await import('../lib/supa.js')
const { config } = await import('../config.js')
const db = await q('select 1 from pro_followups limit 1').then(() => true).catch(() => false)
const T = config.tenantId
const stamp = crypto.randomBytes(3).toString('hex')
const made = { users: [], threads: [] }
let settingsBefore
async function person(role) {
  const id = crypto.randomUUID()
  await q('insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,false)', [id, `fg-${role}-${stamp}@people.test`, `fg-${role}-${stamp}`, T])
  made.users.push(id)
  return { id }
}
after(async () => {
  if (db) {
    if (made.threads.length) await q('delete from pro_messages where thread_id = any($1::uuid[])', [made.threads]).catch(() => {})
    if (made.threads.length) await q('delete from pro_threads where id = any($1::uuid[])', [made.threads]).catch(() => {})
    if (made.users.length) await q('delete from pro_followups where user_id = any($1::uuid[])', [made.users]).catch(() => {})
    if (made.users.length) await q('delete from users where id = any($1::uuid[])', [made.users]).catch(() => {})
    if (settingsBefore !== undefined) {
      await q('delete from pro_onto_settings where tenant_id=$1', [T]).catch(() => {})
      if (settingsBefore) await q('insert into pro_onto_settings (tenant_id, habit_publish, habit_min_people) values ($1,$2,$3)', [T, settingsBefore.habit_publish, settingsBefore.habit_min_people]).catch(() => {})
    }
  }
  await pool.end()
})

test('FG-I-01 지운 습관은 흔적으로 남고 다시 배우지 않는다', { skip: !db }, async () => {
  const F = await import('../lib/followups.js')
  const a = await person('a'), b = await person('b')
  const action = '로고를 유엔진으로 바꿔 줘'
  const first = await F.recordPair(a, 'slides', action, [])
  assert.equal(first.seen, 1)
  assert.equal((await F.recordPair(a, 'slides', action + '.', [])).seen, 2)
  // 남의 것은 못 지운다
  await assert.rejects(() => F.removeHabit(b.id, first.id), (e) => e.status === 404)
  assert.equal((await F.listHabits(a.id)).length, 1)
  // 지우면: 목록 · 켜고 끄기에서 빠지고 흔적만 남는다(파일 · 묻는 말은 비움)
  assert.deepEqual(await F.removeHabit(a.id, first.id), { ok: true })
  assert.equal((await F.listHabits(a.id)).length, 0)
  const [t] = await q('select state, files, ask, action from pro_followups where id=$1', [first.id])
  assert.deepEqual({ state: t.state, files: t.files, ask: t.ask, action: t.action }, { state: 'removed', files: [], ask: null, action })
  await assert.rejects(() => F.setHabit(a.id, first.id, 'on'), (e) => e.status === 404)
  await assert.rejects(() => F.removeHabit(a.id, first.id), (e) => e.status === 404)
  // 같은 일을 또 해도 배우지 않는다(흔적만 있고 새 행은 없다)
  assert.equal(await F.recordPair(a, 'slides', action), null)
  assert.equal(await F.recordPair(a, 'slides', action), null)
  assert.equal((await q(`select count(*)::int as n from pro_followups where user_id=$1`, [a.id]))[0].n, 1)
  assert.equal((await F.listHabits(a.id)).length, 0)
  // 다른 종류의 같은 말, 다른 사람은 배운다
  assert.ok(await F.recordPair(a, 'doc', action))
  assert.ok(await F.recordPair(b, 'slides', action))
  // 회사 루틴을 받아들이는 것은 사람이 직접 고른 것이라 돌아온다
  const back = await F.recordPair(a, 'slides', action, [], { explicit: true })
  assert.equal(back.state, 'on')
  assert.equal(back.id, first.id)
  assert.equal((await F.listHabits(a.id)).filter((h) => h.event_cls === 'slides').length, 1)
})

test('FG-I-01b 흔적은 사람마다 100개까지만', { skip: !db }, async () => {
  const F = await import('../lib/followups.js')
  const a = await person('c')
  for (let i = 0; i < 100; i++) await q(`insert into pro_followups(tenant_id,user_id,event_cls,action,state,last_seen_at) values ($1,$2,'pdf',$3,'removed', now() - ($4 || ' minutes')::interval)`, [T, a.id, `일 ${i}`, String(i + 10)])
  const h = await F.recordPair(a, 'sheet', '합계 열을 맨 끝에 넣어 줘')
  await F.removeHabit(a.id, h.id)
  const rows = await q(`select action from pro_followups where user_id=$1 and state='removed'`, [a.id])
  assert.equal(rows.length, F.REMOVED_KEEP)
  assert.ok(rows.some((r) => r.action === '합계 열을 맨 끝에 넣어 줘'), '방금 지운 것은 남는다')
  assert.ok(!rows.some((r) => r.action === '일 99'), '가장 오래된 흔적이 밀려난다')
})

test('FG-I-01d 오래전에 지운 습관도 같은 말이면 다시 배우지 않는다(흔적 전부와 같은 말 대조)', { skip: !db }, async () => {
  const F = await import('../lib/followups.js')
  const a = await person('f')
  for (let i = 0; i < 40; i++) await q(`insert into pro_followups(tenant_id,user_id,event_cls,action,state,last_seen_at) values ($1,$2,'doc',$3,'removed', now() - ($4 || ' minutes')::interval)`, [T, a.id, `표지에 쪽수 ${i}번 넣어 줘`, String(i + 1)])
  assert.equal(await F.recordPair(a, 'doc', '표지에 쪽수 39번 넣어 줘'), null, '가장 오래된 흔적과 같은 말')
  assert.equal((await q(`select count(*)::int as n from pro_followups where user_id=$1 and state <> 'removed'`, [a.id]))[0].n, 0)
})

test('FG-I-01c 지우면 묻던 카드가 닫히고, 지운 습관은 카드로도 바뀌지 않는다', { skip: !db }, async () => {
  const F = await import('../lib/followups.js')
  const a = await person('e')
  const [th] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat',$2) returning *`, [a.id, '지어낸 대화'])
  made.threads.push(th.id)
  const h = await F.recordPair(a, 'pdf', '쪽 번호를 아래 가운데로 넣어 줘')
  const card = async (state) => (await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'agent','followup',$2) returning id`,
    [th.id, { text: '지난번처럼 …드릴까요?', followupId: h.id, state, for: String(a.id) }]))[0].id
  const open = await card('pending')
  await F.removeHabit(a.id, h.id)
  assert.equal((await q('select content->>\'state\' as s from pro_messages where id=$1', [open]))[0].s, 'passed')
  // 남아 있던 카드(지우기 전에 이미 떠 있던 것의 사본)로 「다시 묻지 않기」 · 「네」 · 「아니요」를 눌러도 흔적은 그대로다
  const stale = await card('pending')
  for (const choice of ['mute', 'accept', 'decline']) {
    await q(`update pro_messages set content = content || '{"state":"pending"}'::jsonb where id=$1`, [stale])
    const res = await F.answerCard(a, stale, choice)
    assert.ok(res.state, `${choice}: 카드가 닫힌다(실행 없음)`)
    assert.equal(res.action, undefined, `${choice}: 지운 습관은 실행되지 않는다`)
    const [t] = await q('select state, accepted, declined from pro_followups where id=$1', [h.id])
    assert.deepEqual({ ...t }, { state: 'removed', accepted: 0, declined: 0 }, choice)
  }
  assert.equal((await F.listHabits(a.id)).length, 0)
})

test('FG-I-02 프로젝트 원칙의 바뀐 기록은 모두 남고, 시트에는 21개까지 보인다 — 대화방에는 원칙의 행이 없다', { skip: !db }, async () => {
  const PN = await import('../lib/projectNote.js')
  const a = await person('d')
  const th = await (await import('../lib/projectStore.js')).createProject({ userId: a.id, title: '지어낸 프로젝트' })
  made.threads.push(th.id)
  for (let i = 0; i < 25; i++) await PN.saveNote(a.id, th.id, { intent: `목적 ${i}` }, { editedBy: 'person' })
  const rows = await q(`select id from pro_messages where thread_id=$1 and kind='note' and jsonb_typeof(content->'projectNote')='object'`, [th.id])
  assert.equal(rows.length, 0)
  assert.equal((await q(`select count(*)::int as n from pro_project_changes where project_id=$1 and subject='principles'`, [th.id]))[0].n, 25)
  const hist = await PN.historyOf(th.id)
  assert.equal(hist.length, 21)
  assert.equal(hist.filter((x) => x.current).length, 1)
})

test('FG-I-03 habit_publish off 는 셈의 문에서 off 로 읽힌다', { skip: !db }, async () => {
  const B = await import('../lib/ontology/build.js')
  settingsBefore = (await q('select habit_publish, habit_min_people from pro_onto_settings where tenant_id=$1', [T]))[0] || null
  await q(`insert into pro_onto_settings (tenant_id, habit_publish, habit_min_people) values ($1,'off',3) on conflict (tenant_id) do update set habit_publish='off'`, [T])
  assert.equal(await B.habitPublishOff(), true)
  await q(`update pro_onto_settings set habit_publish='threshold' where tenant_id=$1`, [T])
  assert.equal(await B.habitPublishOff(), false)
  await q(`update pro_onto_settings set habit_publish='all' where tenant_id=$1`, [T])
  assert.equal(await B.habitPublishOff(), false)
})
