// 파일 여러 개 고르기 · 고른 파일을 프로젝트로 (change openspec/changes/file-multi-select, spec file-multi-select · chat-to-project, 서버
// lib/fileSend.js · lib/chatProject.js, 화면 규칙 src/fileSelectRules.js). 사람 · 회사는 지어낸 것이다(윤가람 · 정하윤 · 문태오, 가나정밀).
//   FMS-U-01 Shift 범위 · 누르면 고르고 빼기 · 범위는 더하기만
//   FMS-U-02 사례 JSON(file-multi-select-cases.json): 파일 꼴마다 공유 · 내려받기 · 프로젝트(화면과 서버가 같은 답), 띠의 줄 수
//   FMS-U-02b 동작 가능 여부(비공개 · 작업실 · id 없는 카드) · 화면 열쇠 · zip 이름 · 뺀 파일 글
//   FMS-U-03 서버의 순수한 부분: ids(중복 · 21개 413) · 묶음 열쇠(순서 무관) · 무엇을 넣나(비공개 · 이미 있음) · 파일 카드의 대화 · 이름
//   FMS-I-01 남의 파일 · 비공개 · 사라진 파일(보내기 · 카드)
//   FMS-I-02 상한: 파일 하나 한도 · 합계 413 · 같은 사람 동시 409 busy · 서버 전체 동시 수
//   FMS-I-03 함께 보는 사람 확인(409 confirm_members) · 남의 프로젝트 404 · 다시 보내면 「이미 있어요」 · 칩
//   CP-U-30  파일 카드: 모델 없이 첫 파일 이름 · 같은 묶음은 같은 카드 · 만들기는 사본을 넣고 원래 메시지를 가리킴 · 이어받아도 겹치지 않음
// Run: node --test test/fileSend.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'

const TENANT = `file-send-test-${crypto.randomBytes(3).toString('hex')}`
delete process.env.PRO_TENANT_FROM_HEADER
process.env.PRO_BACKGROUND = '0'
process.env.PRO_TENANT_ID = TENANT
process.env.PRO_TENANT_HOSTS = ''
process.env.PRO_ONTOLOGY_BOLT_URL = ''
process.env.PRO_CONTEXT_ROUTER_URL = ''
process.env.PRO_JUDGE_URL = ''
process.env.PRO_LLM_BASE_URL = 'http://127.0.0.1:9/v1'
process.env.PRO_LLM_API_KEY = 'test'
process.env.PRO_LLM_KEYS = 'off'
process.env.PRO_PROJECT_OFFERS_PER_MIN = '200'
process.env.PRO_PROJECT_MAKING_STALE_MS = '1500'
process.env.PRO_FILE_SEND_PER_MIN = '200'

const R = await import('../../src/fileSelectRules.js')
const FS = await import('../lib/fileSend.js')
const CP = await import('../lib/chatProject.js')

const UID = () => crypto.randomUUID()
const file = (content, id = UID()) => ({ id, kind: 'file', content })

test('FMS-U-01 Shift 범위 · 누르면 고르고 빼기 · 범위는 더하기만', () => {
  const [a, b, c, d] = [UID(), UID(), UID(), UID()]
  const order = [a, b, c, d]
  assert.deepEqual(R.rangeIds(order, b, d), [b, c, d])
  assert.deepEqual(R.rangeIds(order, d, b), [b, c, d])
  assert.equal(R.rangeIds(order, b, UID()), null, '목록에 없는 파일(같은 경로의 예전 카드)은 범위가 아니다')
  assert.deepEqual(R.afterPress([a], b), [a, b])
  assert.deepEqual(R.afterPress([a, b], a), [b])
  assert.deepEqual(R.afterPress([a], d, { range: [b, c, d] }), [a, b, c, d])
  assert.deepEqual(R.afterPress([a, c], d, { range: [c, d] }), [a, c, d], '범위는 빼지 않고 더하기만')
})

// (the cases the browser test walks too — F-FMS-05 · its bars)
const CASES = JSON.parse(fs.readFileSync(new URL('./file-multi-select-cases.json', import.meta.url), 'utf8'))
// (the share picker's rule — src/stores/team.js shareable, a Pinia store that does not load here: a storage public address or a workspace path)
const SHAREABLE = (m) => m?.kind === 'file' && (/\/storage\/v1\/object\/public\//.test(m.content?.url || '') || /^\/workspace\//.test(m.content?.path || ''))

test('FMS-U-02 사례 JSON: 파일 꼴마다 공유 · 내려받기 · 프로젝트', () => {
  assert.ok(CASES.abilities.length >= 6 && CASES.bars.length >= 4)
  for (const c of CASES.abilities) {
    const m = file(c.content)
    assert.equal(R.canShare(m, SHAREABLE), c.share, `${c.id} share`)
    assert.equal(R.canDownload(m), c.download, `${c.id} download`)
    assert.equal(R.canProject(m), c.project, `${c.id} project`)
    // (the server's rule for a copy into a project is the page's)
    assert.equal(FS.copyable({ ...m, kind: 'file' }), c.project, `${c.id} server copyable`)
  }
  for (const b of CASES.bars) assert.equal(b.rows, b.w <= 760 ? 2 : 1, `${b.id} rows`)
})

test('FMS-U-02b 동작 가능 여부 · 화면 열쇠 · zip 이름 · 뺀 파일 글', () => {
  const url = 'http://x/storage/v1/object/public/files/a.pdf'
  const pdf = file({ name: '슬라이드_요약.pdf', url })
  const att = file({ name: '견적서.pdf', private: { key: 'mail/x/y.pdf' } })
  const ws = file({ name: '원고.md', path: '/workspace/.bpmn/r/원고.md' })
  const noId = { id: 'pending', kind: 'file', content: { name: 'x.md', url } }
  const nowhere = file({ name: '빈.md' })
  assert.equal(R.isCard(noId), false)
  assert.equal(R.isCard({ id: UID(), kind: 'text' }), false)
  assert.equal(R.canProject(pdf), true)
  assert.equal(R.canProject(att), false, '비공개는 프로젝트로 가지 않는다')
  assert.equal(R.canDownload(att), true, '비공개도 그 사람은 내려받는다')
  assert.equal(R.canProject(nowhere), false)
  const shareable = (m) => !!m.content.url
  assert.equal(R.canShare(ws, shareable), false)
  const ab = R.abilities([pdf, att, ws], { shareable })
  assert.deepEqual([ab.n, ab.share, ab.download, ab.project], [3, 1, 3, 2])
  assert.equal(R.abilities([att], { shareable }).why.project, '비공개 파일이라 할 수 없어요')
  assert.equal(R.abilities([nowhere], { shareable }).why.share, '고른 파일로는 할 수 없어요')
  const k = { mode: 'project', activeId: 'p1', convFilter: null, topicFilter: '', fork: '' }
  assert.equal(R.viewKey(k), R.viewKey({ ...k }))
  assert.notEqual(R.viewKey(k), R.viewKey({ ...k, topicFilter: 't2' }))
  assert.notEqual(R.viewKey(k), R.viewKey({ ...k, mode: 'chat' }))
  assert.equal(R.zipNameFor(3), '고른 파일 3개.zip')
  assert.equal(R.zipNameFor(3, true), 'Selected files (3).zip')
  assert.equal(R.leftOutText([{ why: 'already' }, { why: 'already' }, { why: 'private' }, { why: 'gone' }]), '2개는 이미 있어요 · 1개는 비공개라 뺐어요 · 1개는 넣지 못했어요')
  assert.equal(R.leftOutText([]), '')
})

test('FMS-U-03 서버의 순수한 부분: ids · 묶음 열쇠 · 무엇을 넣나 · 파일 카드의 대화 · 이름', () => {
  const [a, b] = [UID(), UID()]
  assert.deepEqual(FS.idsOf([a, a.toUpperCase(), 'x', null, b]), [a, b])
  assert.throws(() => FS.idsOf(Array.from({ length: 21 }, UID)), (e) => e.status === 413 && e.code === 'too-many')
  assert.equal(FS.idsOf(Array.from({ length: 20 }, UID)).length, 20)
  assert.equal(FS.filesKey([a, b]), FS.filesKey([b, a.toUpperCase()]))
  assert.notEqual(FS.filesKey([a]), FS.filesKey([a, b]))
  const url = 'http://x/storage/v1/object/public/files/a.pdf'
  const rows = [file({ name: 'a.pdf', url }, a), file({ name: 'b.pdf', private: { key: 'k' } }, b), file({ name: 'c.md', url }), file({ name: 'd.md' })]
  assert.deepEqual(FS.plan(rows, new Set([rows[2].id])).map((x) => x.why), [null, 'private', 'already', 'gone'])
  assert.equal(CP.stemOf('슬라이드_요약.pdf'), '슬라이드_요약')
  assert.equal(CP.stemOf('README'), 'README')
  // the conversation of the newest file, its lines up to it — no answer
  const conv = (id, cid, kind = 'text', role = 'agent', text = '…') => ({ id, role, kind, content: { text, context: { conversationId: cid, action: 'new' } } })
  const f1 = { id: UID(), role: 'agent', kind: 'file', content: { name: 'x.pdf', context: { conversationId: 'c2', action: 'aside' } } }
  const list = [conv(UID(), 'c1', 'text', 'user', '부산 숙소'), conv(UID(), 'c1', 'text', 'agent', '부산 숙소 후보예요'), conv(UID(), 'c2', 'text', 'user', '현금자판기 부업 자료 정리'), conv(UID(), 'c2'), f1]
  const got = CP.filesFrom(list, f1.id)
  assert.equal(got.answer, null)
  assert.ok(got.rows.length >= 1)
  assert.ok(got.rows.every((r) => !String(r.content.text).includes('부산')), '다른 대화의 줄은 읽지 않는다')
  assert.equal(got.conv, 'c2')
  assert.deepEqual(CP.filesFrom(list, null), { answer: null, rows: [], conv: null })
})

// ---------- with the local Supabase: the access rule, real storage objects, the card and 「만들기」 ----------
const { config } = await import('../config.js')
const { q, pool, admin } = await import('../lib/supa.js')
const db = await q('select 1 from pro_project_members limit 1').then(() => true).catch(() => false)
const T = config.tenantId
const stamp = crypto.randomBytes(3).toString('hex')
const made = { users: [], threads: [], keys: [] }
if (db) await q(`insert into tenants (id) values ($1) on conflict (id) do nothing`, [T])
async function person(name, role) {
  const id = UID()
  const email = `pro-fms-${role}-${stamp}@uengine.org`
  await q('insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,false)', [id, email, `fms-${role}-${stamp}`, T])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [T, id])
  made.users.push(id)
  return { id, email, name }
}
async function thread(owner, kind, title) {
  const [t] = await q('insert into pro_threads(user_id,kind,title) values ($1,$2,$3) returning *', [owner.id, kind, title])
  made.threads.push(t.id)
  return t
}
const card = async (t, content) => (await q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'agent','file',$2) returning id`, [t.id, content]))[0].id
const put = async (key, data) => {
  const { error } = await admin.storage.from('files').upload(key, Buffer.from(data), { upsert: true, contentType: 'application/octet-stream' })
  assert.equal(error, null)
  made.keys.push(key)
  return `${config.supabaseUrl}/storage/v1/object/public/files/${key.split('/').map(encodeURIComponent).join('/')}`
}
const filesIn = async (pid) => q(`select id, content from pro_messages where thread_id=$1 and kind='file' order by created_at`, [pid])
const bytesAt = async (url) => Buffer.from(await (await fetch(url)).arrayBuffer()).toString()
// the copies' storage objects (made under each person's prefix) go after the run
const keep = (pub) => { const k = decodeURIComponent(String(pub.url).split('/object/public/files/')[1] || ''); if (k) made.keys.push(k); return pub }
const publish = async (...a) => keep(await (await import('../lib/office.js')).publishBuffer(...a))
after(async () => {
  if (!db) return pool.end().catch(() => {})
  if (made.keys.length) await admin.storage.from('files').remove(made.keys).catch(() => {})
  for (const id of made.threads) await q('delete from pro_threads where id=$1', [id]).catch(() => {})
  for (const id of made.users) {
    for (const t of await q(`select id from pro_threads where user_id=$1`, [id]).catch(() => [])) await q('delete from pro_threads where id=$1', [t.id]).catch(() => {})
    await q('delete from pro_project_members where user_id=$1', [id]).catch(() => {})
    await q('delete from pro_team_members where user_id=$1', [id]).catch(() => {})
    await q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
    await q('delete from users where id=$1', [id]).catch(() => {})
  }
  await q('delete from pro_project_members where tenant_id=$1', [T]).catch(() => {})
  await q('delete from pro_team_members where tenant_id=$1', [T]).catch(() => {})
  await q('delete from tenants where id=$1', [T]).catch(() => {})
  await pool.end().catch(() => {})
})
const base = `e2e-fms-${stamp}`
const noDb = !db && 'no local database'

test('FMS-I-01 남의 파일 · 비공개 · 사라진 파일', { skip: noDb }, async () => {
  const GARAM = await person('윤가람', 'owner1')
  const TAEO = await person('문태오', 'other1')
  const chat = await thread(GARAM, 'chat', '채팅')
  const other = await thread(TAEO, 'chat', '채팅')
  const prj = await thread(GARAM, 'project', '강의 기획')
  const a = await card(chat, { name: '슬라이드_요약.pdf', url: await put(`${base}/a.pdf`, 'PDFDATA') })
  const b = await card(chat, { name: '원고.md', url: await put(`${base}/b.md`, '# 원고') })
  const theirs = await card(other, { name: '문태오 메모.md', url: await put(`${base}/t.md`, '남의 것') })
  const priv = await card(chat, { name: '견적서.pdf', private: { key: `mail/${T}/${GARAM.id}/a/0/x/attachment.pdf`, owner: GARAM.id } })
  const gone = await card(chat, { name: '지난주 메모.md', url: `${config.supabaseUrl}/storage/v1/object/public/files/${base}/none.md` })
  const r = await FS.toProject(GARAM, { ids: [a, b, theirs, priv, gone], project: prj.id }, { publish })
  assert.deepEqual(r.copied.sort(), ['슬라이드_요약.pdf', '원고.md'])
  assert.deepEqual(r.skipped.map((s) => [s.name, s.why]).sort(), [['견적서.pdf', 'private'], ['지난주 메모.md', 'gone']])
  assert.ok(!JSON.stringify(r).includes('문태오 메모'), '남의 파일은 세지도 이름을 말하지도 않는다')
  const copies = await filesIn(prj.id)
  assert.equal(copies.length, 2)
  for (const c of copies) {
    assert.ok([a, b].includes(c.content.fromChat.messageId))
    assert.notEqual(c.content.url, undefined)
    assert.equal(await bytesAt(c.content.url), c.content.name === '원고.md' ? '# 원고' : 'PDFDATA', '원래 파일과 같은 바이트')
  }
  // the card: names the two it may bring
  const { offer, skipped } = await FS.offerFiles(GARAM, { ids: [a, b, theirs, priv], threadId: chat.id }, { call: async () => null, templates: async () => [] })
  assert.equal(offer.thread_id, chat.id)
  assert.deepEqual(offer.content.source.files.map((f) => f.name).sort(), ['슬라이드_요약.pdf', '원고.md'])
  assert.deepEqual(skipped.map((s) => s.why), ['private'])
  await assert.rejects(FS.offerFiles(GARAM, { ids: [theirs], threadId: chat.id }), (e) => e.status === 404)
  await assert.rejects(FS.offerFiles(GARAM, { ids: [priv], threadId: chat.id }), (e) => e.status === 400 && /비공개/.test(e.message))
  await assert.rejects(FS.toProject(TAEO, { ids: [theirs], project: prj.id }), (e) => e.status === 404, '남의 프로젝트는 404')
})

test('FMS-I-02 상한: 파일 하나 한도 · 합계 413 · 같은 사람 동시 · 서버 전체 동시 수', { skip: noDb }, async () => {
  const GARAM = await person('윤가람', 'owner2')
  const HAYUN = await person('정하윤', 'owner2b')
  const chat = await thread(GARAM, 'chat', '채팅')
  const prj = await thread(GARAM, 'project', '큰 파일')
  const big = await card(chat, { name: '영상.mp4', url: await put(`${base}/big.mp4`, 'x'.repeat(2 * 1024 * 1024)) })
  const small = await card(chat, { name: '메모.md', url: await put(`${base}/s.md`, '작은 파일') })
  process.env.PRO_FILE_SEND_FILE_MB = '1'
  try {
    const r = await FS.toProject(GARAM, { ids: [big, small], project: prj.id }, { publish })
    assert.deepEqual(r.copied, ['메모.md'])
    assert.deepEqual(r.skipped.map((s) => s.why), ['too-big'])
  } finally { delete process.env.PRO_FILE_SEND_FILE_MB }
  process.env.PRO_FILE_SEND_TOTAL_MB = '1'
  try {
    await assert.rejects(FS.toProject(GARAM, { ids: [big], project: (await thread(GARAM, 'project', '합계')).id }, { publish }), (e) => e.status === 413 && e.code === 'too-big')
  } finally { delete process.env.PRO_FILE_SEND_TOTAL_MB }
  await assert.rejects(FS.toProject(GARAM, { ids: Array.from({ length: 21 }, UID), project: prj.id }), (e) => e.status === 413 && e.code === 'too-many')
  // the same person twice at once: the second is busy (the first held in its publish)
  let open
  const gate = new Promise((ok) => { open = ok })
  const slow = (...a) => gate.then(() => publish(...a))
  const p2 = await thread(GARAM, 'project', '동시')
  const first = FS.toProject(GARAM, { ids: [small], project: p2.id }, { publish: slow })
  await new Promise((ok) => setTimeout(ok, 300))
  await assert.rejects(FS.toProject(GARAM, { ids: [small], project: p2.id }, { publish }), (e) => e.status === 409 && e.code === 'busy')
  // the server's own limit: another person while PRO_FILE_SEND_AT_ONCE (1 here) is taken
  process.env.PRO_FILE_SEND_AT_ONCE = '1'
  const hchat = await thread(HAYUN, 'chat', '채팅')
  const hp = await thread(HAYUN, 'project', '정하윤 프로젝트')
  const hs = await card(hchat, { name: '정하윤 메모.md', url: await put(`${base}/h.md`, '메모') })
  await assert.rejects(FS.toProject(HAYUN, { ids: [hs], project: hp.id }, { publish }), (e) => e.status === 409 && e.code === 'busy' && /많아요/.test(e.message))
  delete process.env.PRO_FILE_SEND_AT_ONCE
  open()
  assert.deepEqual((await first).copied, ['메모.md'])
  assert.deepEqual(FS.busyNow().active, 0, '끝나면 자리를 돌려준다')
})

test('FMS-I-03 함께 보는 사람 확인 · 다시 보내면 이미 있어요 · 칩', { skip: noDb }, async () => {
  const GARAM = await person('윤가람', 'owner3')
  const HAYUN = await person('정하윤', 'member3')
  const chat = await thread(GARAM, 'chat', '채팅')
  const prj = await thread(GARAM, 'project', '강의 기획')
  await q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [prj.id, HAYUN.id, GARAM.id, T])
  const a = await card(chat, { name: '슬라이드_요약.pdf', url: await put(`${base}/c3a.pdf`, 'A'), context: { conversationId: 'rt-conv-fms', action: 'aside' } })
  const b = await card(chat, { name: '원고.md', url: await put(`${base}/c3b.md`, 'B') })
  const list = await FS.targets(GARAM)
  const row = list.projects.find((p) => p.id === prj.id)
  assert.deepEqual(row.people.map((p) => p.name), ['정하윤'])
  await assert.rejects(FS.toProject(GARAM, { ids: [a, b], project: prj.id }), (e) => e.status === 409 && e.code === 'confirm_members' && e.members[0].name === '정하윤')
  assert.equal((await filesIn(prj.id)).length, 0, '확인 없이는 아무것도 넣지 않는다')
  const r = await FS.toProject(GARAM, { ids: [a, b], project: prj.id, membersOk: true }, { publish })
  assert.equal(r.copied.length, 2)
  const chips = await q(`select content from pro_messages where thread_id=$1 and kind='chip'`, [prj.id])
  assert.equal(chips.length, 1)
  assert.equal(chips[0].content.text, '채팅에서 파일 2개를 가져왔어요')
  assert.equal(chips[0].content.fromChat.conversationId, 'rt-conv-fms')
  // the member reads the copies (a room's card: the project's people open it — lib/fileCards.js)
  const FC = await import('../lib/fileCards.js')
  const copies = await filesIn(prj.id)
  assert.equal((await FC.cardsFor(GARAM, copies.map((c) => c.id))).size, 2)
  const again = await FS.toProject(GARAM, { ids: [a, b], project: prj.id, membersOk: true }, { publish })
  assert.deepEqual(again.copied, [])
  assert.deepEqual(again.skipped.map((s) => s.why), ['already', 'already'])
  assert.equal((await filesIn(prj.id)).length, 2)
  // a project's own files sent on: the chip names that project
  const p2 = await thread(GARAM, 'project', '개인 메모')
  await FS.toProject(GARAM, { ids: [copies[0].id], project: p2.id }, { publish })
  const [chip2] = await q(`select content from pro_messages where thread_id=$1 and kind='chip'`, [p2.id])
  assert.equal(chip2.content.project.id, prj.id)
  assert.match(chip2.content.text, /「강의 기획」에서 파일 1개를 가져왔어요/)
})

test('CP-U-30 파일 카드: 첫 파일 이름 · 같은 묶음은 같은 카드 · 만들기는 사본 · 이어받아도 겹치지 않음', { skip: noDb }, async () => {
  const GARAM = await person('윤가람', 'owner4')
  const chat = await thread(GARAM, 'chat', '채팅')
  const a = await card(chat, { name: '슬라이드_요약.pdf', url: await put(`${base}/d1.pdf`, 'PDF-1') })
  const b = await card(chat, { name: '오디오_요약.m4a', url: await put(`${base}/d2.m4a`, 'AUDIO-2') })
  const deps = { call: async () => null, templates: async () => [] }
  const { offer } = await FS.offerFiles(GARAM, { ids: [a, b], threadId: chat.id }, deps)
  assert.equal(offer.content.title, '슬라이드_요약', '모델이 답하지 않으면 첫 파일 이름(확장자 뺌)')
  assert.equal(offer.content.via, 'files')
  assert.equal(offer.content.source.answer, undefined, '첫 문서(답)는 없다')
  const again = await FS.offerFiles(GARAM, { ids: [b, a], threadId: chat.id }, deps)
  assert.equal(again.offer.id, offer.id, '같은 묶음(순서만 다름)은 같은 카드')
  // two at once: one card
  const [x, y] = await Promise.all([FS.offerFiles(GARAM, { ids: [a], threadId: chat.id }, deps), FS.offerFiles(GARAM, { ids: [a], threadId: chat.id }, deps)])
  assert.equal(x.offer.id, y.offer.id)
  // 「만들기」 held after the first copy until it goes stale; another takes it over and brings the rest — never twice
  let open, calls = 0
  const gate = new Promise((ok) => { open = ok })
  const slow = async (...args) => { calls++; if (calls === 2) await gate; return publish(...args) }
  const first = CP.make(GARAM, offer.id, { title: '현금자판기 강의 영상' }, { publish: slow, milestones: false }).then((r) => ({ ok: r }), (e) => ({ err: e }))
  await new Promise((ok) => setTimeout(ok, CP.MAKING_STALE_MS + 800))
  const takeover = CP.make(GARAM, offer.id, { title: '현금자판기 강의 영상' }, { publish, milestones: false })
  await new Promise((ok) => setTimeout(ok, 300))
  open()
  const done = await takeover
  const was = await first
  assert.equal(was.err?.code, 'taken', '먼저 누른 쪽은 이어받혔다고')
  const copies = await filesIn(done.project.id)
  assert.equal(copies.length, 2, '고른 파일 수와 같다(겹치지 않음)')
  assert.deepEqual(copies.map((c) => c.content.fromChat.messageId).sort(), [a, b].sort())
  for (const c of copies) assert.equal(await bytesAt(c.content.url), c.content.name.endsWith('.pdf') ? 'PDF-1' : 'AUDIO-2')
  const [now] = await q('select content from pro_messages where id=$1', [offer.id])
  assert.equal(now.content.state, 'made')
  assert.equal(now.content.files.count, 2)
  const [line] = await q(`select content from pro_messages where thread_id=$1 and kind='chip' and content->'project'->>'id' = $2`, [chat.id, done.project.id])
  assert.match(line.content.text, /^프로젝트를 만들었어요 · /)
  // the originals stay where they were
  assert.equal((await q(`select count(*)::int n from pro_messages where id = any($1::uuid[]) and thread_id=$2`, [[a, b], chat.id]))[0].n, 2)
})
