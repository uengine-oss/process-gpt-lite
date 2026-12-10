// 위 검색(GET /api/search)이 찾는 범위 — 실제 DB(로컬 Supabase), 모델 없음. 스펙 openspec/specs/chat-search 「검색 결과는 열어 볼 수 있는 곳의
// 메시지만 …」, 서버 lib/search.js. 2026-12-10: 메신저 도우미가 일하는 방과 프로젝트 계획 줄이 「채팅」 결과로 나와 눌러도 갈 곳이 없었고, 프로세스
// 건의 메시지는 채팅으로 갔다. 지어낸 회사 · 사람 · 가게(가나정밀 · 윤가람 · 가나초밥).
//   SRJ-I-01 찾는 곳: 채팅 · 내 프로젝트(주제와 함께) · 내 프로세스 건(건 번호 inst 와 함께) — 메신저 도우미 방(team) · 파일 방(files) · 계획 줄(note) ·
//            휴지통은 빼고, 다른 사람의 방도 빼고, 최신순
//   SRJ-I-02 검색어의 % · _ 는 글자 그대로 · 대소문자 무시 · 빈 검색어는 빈 결과
// Run: cd server && node --test --test-concurrency=1 test/searchJump.integration.test.js  (needs the local Supabase)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const TENANT = `search-jump-test-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_ONTOLOGY_BOLT_URL = ''
process.env.PRO_CONTEXT_ROUTER_URL = ''

const { q, pool } = await import('../lib/supa.js')
const { searchMessages } = await import('../lib/search.js')

const users = []
await q(`insert into tenants (id) values ($1) on conflict (id) do nothing`, [TENANT])
after(async () => {
  for (const u of users) {
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id=$1)', [u.id]).catch(() => {})
    await q('delete from pro_threads where user_id=$1', [u.id]).catch(() => {})
    await q('delete from users where id=$1', [u.id]).catch(() => {})
  }
  await q('delete from tenants where id=$1', [TENANT]).catch(() => {})
  await pool.end()
})
async function person(name) {
  const id = crypto.randomUUID()
  const u = { id, name }
  users.push(u)
  await q(`insert into users (id, email, username, tenant_id) values ($1,$2,$3,$4)`, [id, `srj-${id.slice(0, 8)}@lite.example`, `srj-${id.slice(0, 6)}`, TENANT])
  return u
}
const room = async (u, kind, title, ref = null) => (await q(`insert into pro_threads (user_id, kind, title, ref) values ($1,$2,$3,$4) returning id`, [u.id, kind, title, ref]))[0].id
let ago = 100
const say = async (thread, text, { kind = 'text', role = 'agent', conv } = {}) =>
  (await q(`insert into pro_messages (thread_id, role, kind, content, created_at) values ($1,$2,$3,$4, now() - ($5 || ' minutes')::interval) returning id`,
    [thread, role, kind, { text, ...(conv ? { conv } : {}) }, String(ago--)]))[0].id

test('SRJ-I-01 찾는 곳: 화면이 있는 방의 대화 줄만, 있는 곳과 함께', async () => {
  const me = await person('윤가람')
  const other = await person('정하윤')
  const chat = await room(me, 'chat', '채팅')
  const proj = await room(me, 'project', '가나정밀 송년회')
  const inst = `srj_def.${crypto.randomUUID()}`
  const proc = await room(me, 'process', '가나정밀 회식 예약', inst)
  const team = await room(me, 'team', '팀 대화 · 회식', 'assist:srj')
  const files = await room(me, 'files', '메신저로 보낸 파일')
  const trash = await room(me, 'trash', '휴지통')
  const theirs = await room(other, 'chat', '채팅')
  const ids = {
    chat: await say(chat, '가나초밥은 가나시 중앙로 12 2층에 있어요'),
    proj: await say(proj, '송년회 장소는 가나초밥 2층 단체석', { conv: 'rt-party' }),
    projObj: await say(proj, '가나초밥 예약금은 없어요', { conv: { id: 'rt-party', title: '송년회 장소' } }),
    proc: await say(proc, '회식은 가나초밥 단체석으로 예약 요청'),
    team: await say(team, '팀원 대화방 요청: 가나초밥 예약 시간'),
    files: await say(files, '가나초밥 메뉴판.pdf'),
    note: await say(proj, '프로젝트 계획: 가나초밥 예약 확인', { kind: 'note' }),
    trash: await say(trash, '지운 대화: 가나초밥'),
    theirs: await say(theirs, '정하윤의 가나초밥 메모'),
  }
  const r = await searchMessages(me.id, '초밥')
  assert.deepEqual(r.map((x) => x.id), [ids.proc, ids.projObj, ids.proj, ids.chat], '최신순, 화면이 있는 방의 대화 줄만')
  const by = Object.fromEntries(r.map((x) => [x.id, x]))
  assert.equal(by[ids.chat].kind, 'chat')
  assert.equal(by[ids.chat].inst, null)
  assert.equal(by[ids.proj].kind, 'project')
  assert.equal(by[ids.proj].title, '가나정밀 송년회')
  assert.equal(by[ids.proj].conv, 'rt-party')
  assert.equal(by[ids.projObj].conv, 'rt-party')
  assert.equal(by[ids.proc].kind, 'process')
  assert.equal(by[ids.proc].inst, inst)
  assert.equal(by[ids.proc].title, '가나정밀 회식 예약')
})

test('SRJ-I-02 검색어는 글자 그대로 · 대소문자 무시 · 빈 검색어', async () => {
  const me = await person('윤가람')
  const chat = await room(me, 'chat', '채팅')
  const pct = await say(chat, '할인율 50% 적용')
  await say(chat, '500개 주문')
  const under = await say(chat, 'file_a.xlsx 보냈어요')
  await say(chat, 'fileXa.xlsx 보냈어요')
  const bs = await say(chat, '경로는 C:\\가나\\견적 이에요')
  const en = await say(chat, 'Lunch at GANA Sushi')
  assert.deepEqual((await searchMessages(me.id, '50%')).map((x) => x.id), [pct])
  assert.deepEqual((await searchMessages(me.id, 'file_a')).map((x) => x.id), [under])
  assert.deepEqual((await searchMessages(me.id, 'C:\\가나')).map((x) => x.id), [bs])
  assert.deepEqual((await searchMessages(me.id, 'gana sushi')).map((x) => x.id), [en])
  assert.deepEqual((await searchMessages(me.id, '  sushi ')).map((x) => x.id), [en])
  assert.deepEqual(await searchMessages(me.id, '   '), [])
  assert.deepEqual(await searchMessages(me.id, ''), [])
})
