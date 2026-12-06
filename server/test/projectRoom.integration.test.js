// 프로젝트 대화방 (2026-12-05 — 장진영: 「메신저를 프로젝트가 선택된 상태에서 누르면 프로젝트 대화방탭이 있어서 단톡이 가능한」; spec
// openspec/specs/project-room 「프로젝트 대화방」, server lib/projectRoom.js · lib/team/messenger.js · routes/projectMembers.js GET /threads/:id/room).
// 지어낸 사람(한서윤 — 주인, 문태오 · 윤하람 — 팀원, 바깥사람 — 팀 밖)으로 로컬 Supabase 에 대고 돈다.
//   PM-I-23 프로젝트의 사람이 대화방의 사람: 혼자면 방 없음 → 수락하면 방이 생기고 둘이 → 여럿이 동시에 맞춰도 방은 하나 → 들어오고 나가면 따라
//           바뀐다 → 나간 사람은 참여자 칸에 남아 있어도 못 연다 → 다시 들어오면 같은 방(지난 말도) · 이름은 프로젝트 제목 · 메신저의 초대 · 이름
//           바꾸기는 프로젝트의 것 · 남의 프로젝트는 404
//   PM-I-24 관리자가 팀에서 빼면(leaveTeam) 프로젝트 대화방에서도 바로 빠진다 · 사람이 아닌 참여자(에이전트 · System)는 그대로
// Run: node --test --test-concurrency=1 test/projectRoom.integration.test.js   (로컬 Supabase — sql/077)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const { q, pool } = await import('../lib/supa.js')
const { config } = await import('../config.js')
const db = await q('select 1 from pro_project_members limit 1').then(() => q('select 1 from chat_rooms limit 1')).then(() => true).catch(() => false)
const T = config.tenantId
const stamp = crypto.randomBytes(3).toString('hex')
const made = { users: [], threads: [] }

async function person(name, role, { team = true } = {}) {
  const id = crypto.randomUUID()
  const email = `pro-room-${role}-${stamp}@people.test`
  await q('insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,false)', [id, email, `${role}-${stamp}`, T])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  if (team) await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [T, id])
  made.users.push(id)
  return { id, email, name }
}
async function project(owner, title) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project',$2) returning *`, [owner.id, title])
  made.threads.push(t.id)
  return t
}
let PM, PR, M, bus, SEO, TAEO, HARAM, OUT
async function setup() {
  if (PM) return
  PM = await import('../lib/projectMembers.js')
  PR = await import('../lib/projectRoom.js')
  M = await import('../lib/team/messenger.js')
  bus = await import('../lib/bus.js')
  SEO = await person('한서윤', 'owner')
  TAEO = await person('문태오', 'lead')
  HARAM = await person('윤하람', 'haram')
  OUT = await person('바깥사람', 'out', { team: false })
}
const rooms = (tid) => q(`select * from chat_rooms where tenant_id=$1 and context->'pgpt'->>'project'=$2`, [T, String(tid)])
const humans = (r) => M.split(r.participants).humans.map((p) => String(p.id))
const roomEvents = async (who, roomId) => (await bus.poll(who.id, 0, 0)).filter((e) => e.type === 'team' && e.data?.type === 'room' && e.data.threadId === roomId)

after(async () => {
  if (db) {
    for (const t of made.threads) {
      for (const r of await rooms(t).catch(() => [])) {
        await q('delete from chats where id=$1', [r.id]).catch(() => {})
        await q('delete from pro_chat_reads where room_id=$1', [r.id]).catch(() => {})
        await q('delete from notifications where url like $1', [`%${r.id}%`]).catch(() => {})
        await q('delete from chat_rooms where id=$1', [r.id]).catch(() => {})
      }
      await q('delete from notifications where url like $1', [`%${t}%`]).catch(() => {})
      await q('delete from pro_project_members where thread_id=$1', [t]).catch(() => {})
      await q('delete from pro_messages where thread_id=$1', [t]).catch(() => {})
      await q('delete from pro_threads where id=$1', [t]).catch(() => {})
    }
    for (const id of made.users) {
      await q('delete from notifications where user_id=$1', [id]).catch(() => {})
      await q('delete from pro_team_members where user_id=$1', [id]).catch(() => {})
      await q('delete from pro_team_removed where user_id=$1', [id]).catch(() => {})
      await q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
      await q('delete from users where id=$1', [id]).catch(() => {})
    }
  }
  await pool.end()
})

test('PM-I-23 프로젝트의 사람이 대화방의 사람 — 혼자면 없음, 수락하면 생기고, 들어오고 나가면 따라 바뀐다', { skip: !db, timeout: 120_000 }, async () => {
  await setup()
  const t = await project(SEO, `가람컨설팅 제안서 ${stamp}`)
  // 혼자인 프로젝트: 방이 없고 만들지도 않는다
  assert.deepEqual(await PR.roomFor(SEO, t.id), { room: null, people: 1, mine: true })
  assert.equal((await rooms(t.id)).length, 0)
  // 초대만 받은 사람은 아직 방의 사람이 아니다
  await PM.invite(SEO, t.id, [TAEO.id])
  assert.equal((await PR.roomFor(SEO, t.id)).room, null)
  await assert.rejects(PR.roomFor(TAEO, t.id), (e) => e.status === 404, '수락 전에는 열 수 없다')
  // 수락하면 방이 생기고 둘이 들어간다 — 이름은 프로젝트 제목, 종류는 project
  await PM.answer(TAEO, t.id, 'accept')
  const [r1] = await rooms(t.id)
  assert.ok(r1, '수락하면 방이 생긴다')
  assert.deepEqual(humans(r1), [SEO.id, TAEO.id], '주인 먼저')
  assert.equal(r1.context.pgpt.kind, 'project')
  assert.equal(r1.context.pgpt.project, String(t.id))
  assert.equal(r1.name, `가람컨설팅 제안서 ${stamp}`)
  const got = await PR.roomFor(TAEO, t.id)
  assert.equal(got.room.id, r1.id)
  assert.deepEqual(got.room.members.map((m) => m.name), ['한서윤', '문태오'])
  assert.equal(got.mine, false)
  assert.equal(got.people, 2)
  // 이 프로젝트의 사람이 아니면 같은 404 — 남의 프로젝트도, 팀 밖 사람도
  for (const who of [HARAM, OUT]) await assert.rejects(PR.roomFor(who, t.id), (e) => e.status === 404, who.name)
  await assert.rejects(PR.roomFor(SEO, crypto.randomUUID()), (e) => e.status === 404)
  // 여럿이 동시에 맞춰도(서버 둘 · 수락 둘) 방은 하나
  await Promise.all([PR.sync(t.id), PR.sync(t.id), PR.sync(t.id), PR.roomFor(SEO, t.id)])
  assert.equal((await rooms(t.id)).length, 1)
  // 메신저: 목록에 프로젝트의 방으로 — 이름은 지금의 프로젝트 제목
  let list = await M.listThreads(TAEO)
  let row = list.find((x) => x.id === r1.id)
  assert.equal(row.kind, 'project')
  assert.equal(row.project, String(t.id))
  await q('update pro_threads set title=$2 where id=$1', [t.id, `가람컨설팅 제안서(2차) ${stamp}`])
  list = await M.listThreads(SEO)
  assert.equal(list.find((x) => x.id === r1.id).title, `가람컨설팅 제안서(2차) ${stamp}`, '프로젝트 이름을 바꾸면 목록의 이름도')
  // 말을 주고받는다 — 여느 단체방처럼
  await M.post(TAEO, r1.id, { body: '목차 초안 올렸어요, 확인 부탁드려요' })
  const seen = await M.messages(SEO, r1.id)
  assert.equal(seen.thread.kind, 'project')
  assert.equal(seen.thread.project, String(t.id))
  assert.ok(seen.messages.some((m) => m.body === '목차 초안 올렸어요, 확인 부탁드려요' && m.sender.name === '문태오'))
  // 메신저의 초대 · 이름 바꾸기는 프로젝트의 것(사람은 프로젝트 초대로, 이름은 프로젝트에서)
  await assert.rejects(M.invite(SEO, r1.id, [HARAM.id]), (e) => e.status === 400 && /프로젝트에 초대/.test(e.message))
  await assert.rejects(M.rename(SEO, r1.id, '다른 이름'), (e) => e.status === 400 && /프로젝트/.test(e.message))
  // 세 번째 사람이 들어오면 방에도 — 방의 사람들에게 바로 알린다
  await PM.invite(TAEO, t.id, [HARAM.id])
  await PM.answer(HARAM, t.id, 'accept')
  let [r2] = await rooms(t.id)
  assert.deepEqual(humans(r2), [SEO.id, TAEO.id, HARAM.id])
  assert.ok((await roomEvents(SEO, r1.id)).some((e) => (e.data.members || []).some((m) => m.id === HARAM.id)), '주인의 메신저가 새 사람을 듣는다')
  assert.equal(r2.name, `가람컨설팅 제안서(2차) ${stamp}`, '맞출 때 이름도 프로젝트 제목으로')
  // 나가면 방에서도 빠지고, 그 사람의 메신저 목록에서 바로 사라진다(gone)
  await PM.leave(HARAM, t.id)
  ;[r2] = await rooms(t.id)
  assert.deepEqual(humans(r2), [SEO.id, TAEO.id])
  assert.ok((await roomEvents(HARAM, r1.id)).some((e) => e.data.gone === true))
  assert.equal(await M.memberThread(HARAM, r1.id), null)
  await assert.rejects(M.messages(HARAM, r1.id), (e) => e.status === 404)
  // 방을 맞추지 못한 채(참여자 칸에 남아 있어도) 프로젝트에서 빠진 사람은 열지 못한다 — 메신저가 프로젝트에 묻는다
  await q('update chat_rooms set participants = participants || $2::jsonb where id=$1', [r1.id, JSON.stringify([M.participant({ id: HARAM.id, email: HARAM.email, name: HARAM.name })])])
  assert.equal(await M.memberThread(HARAM, r1.id), null)
  await assert.rejects(M.post(HARAM, r1.id, { body: '아직 있나요' }), (e) => e.status === 404)
  // (다음에 맞추면 다시 빠진다)
  await PR.sync(t.id)
  ;[r2] = await rooms(t.id)
  assert.deepEqual(humans(r2), [SEO.id, TAEO.id])
  // 주인이 마지막 사람을 빼면 방은 주인 혼자: 탭은 「아직 없음」, 메신저 목록에도 없다(두 사람 이상인 방만)
  await PM.remove(SEO, t.id, TAEO.id)
  ;[r2] = await rooms(t.id)
  assert.deepEqual(humans(r2), [SEO.id])
  assert.equal((await PR.roomFor(SEO, t.id)).room, null)
  assert.ok(!(await M.listThreads(SEO)).some((x) => x.id === r1.id))
  // 다시 들어오면 같은 방 — 지난 말도 보인다(늦게 들어온 사람이 프로젝트의 지난 대화를 보듯)
  await PM.invite(SEO, t.id, [TAEO.id])
  await PM.answer(TAEO, t.id, 'accept')
  const back = await PR.roomFor(TAEO, t.id)
  assert.equal(back.room.id, r1.id)
  assert.ok((await M.messages(TAEO, r1.id)).messages.some((m) => m.body === '목차 초안 올렸어요, 확인 부탁드려요'))
  assert.equal((await rooms(t.id)).length, 1)
})

test('PM-I-24 관리자가 팀에서 빼면 프로젝트 대화방에서도 바로 빠진다 · 사람이 아닌 참여자는 그대로', { skip: !db, timeout: 120_000 }, async () => {
  await setup()
  const t = await project(SEO, `팀 밖 확인 ${stamp}`)
  const LEAD = await person('백도현', 'dohyun')
  await PM.invite(SEO, t.id, [LEAD.id])
  await PM.answer(LEAD, t.id, 'accept')
  const [r] = await rooms(t.id)
  assert.deepEqual(humans(r), [SEO.id, LEAD.id])
  // Process GPT 화면에서 붙인 에이전트(사람이 아닌 참여자)는 프로젝트의 사람과 상관없이 남는다
  const bot = { id: `agent-${stamp}`, username: '도우미', is_agent: true, agent_type: 'agent' }
  await q('update chat_rooms set participants = participants || $2::jsonb where id=$1', [r.id, JSON.stringify([bot])])
  // 관리자가 팀에서 뺀다(lib/team.js removeMember 가 부르는 것)
  await q('delete from pro_team_members where tenant_id=$1 and user_id=$2', [T, LEAD.id])
  await PM.leaveTeam(LEAD.id)
  const [after1] = await rooms(t.id)
  assert.deepEqual(humans(after1), [SEO.id])
  assert.ok(after1.participants.some((p) => p.id === bot.id), '에이전트는 그대로')
  assert.equal(await M.memberThread(LEAD, r.id), null)
  assert.ok((await roomEvents(LEAD, r.id)).some((e) => e.data.gone === true))
})
