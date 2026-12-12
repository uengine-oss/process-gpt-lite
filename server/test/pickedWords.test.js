// 글도 고르기 — 고른 글(AI 답 · 내 글)과 파일을 한 맥락으로 새 프로젝트 · 프로젝트로 보내기 · 팀원에게 공유 (change
// openspec/changes/multi-select-messages, spec file-multi-select · chat-to-project, 서버 lib/pickedWords.js · lib/fileSend.js · lib/chatProject.js,
// 화면 규칙 src/fileSelectRules.js). 사람 · 회사는 지어낸 것이다(윤가람 · 정하윤 · 문태오, 가나정밀).
//   MSM-U-01 사례 JSON(multi-select-messages-cases.json): 메시지 꼴마다 고를 수 있는지(화면과 서버가 같은 답) · 동작 · 섞은 묶음의 띠
//   MSM-U-02 맥락 문서: 대화 차례 · 누가 썼는지 · 글은 쓴 그대로(작업 공간 경로 · 서명 주소만 이름으로) · 파일 자리 · 이름 · 공유 글의 한도
//   MSM-I-01 읽는 권한: 내 방 · 참여한 프로젝트 방은 읽고, 남의 방 · 남의 비공개 글은 세지도 이름을 말하지도 않음
//   MSM-I-02 카드: 글 · 파일 묶음 → 「가져갈 글」 · 모델이 읽는 글(대화 줄 대신) · 이름은 사람의 첫 글 · 같은 묶음은 같은 카드
//   MSM-I-03 만들기: 프로젝트 방에 「고른 맥락」 문서(대화 차례, 파일 자리) → 파일 사본 · 원칙에 출처 고정 · 카드에 「글 N개」 · 이어받아도 한 번
//   MSM-I-04 프로젝트로 보내기: 칩 「채팅에서 글 2개 · 파일 1개를 가져왔어요」 · 문서 + 사본 · 다시 보내면 「이미 있어요」 · 글만 · 비공개 글은 뺌
//   MSM-U-03 프로젝트 이름 다듬기(한 줄 · 40자)
//   MSM-I-05 고른 것으로 만든 프로젝트의 이름은 그 방의 첫 말로(모델 대역) — 뜻이 없는 말은 두고 3번까지, 주인이 고친 이름 · 카드에 적은 이름은 덮지 않음
//   MSM-I-06 프로젝트 이름은 주인만 고친다 — 함께하는 사람 403 · 남 404 · 빈 이름 400 · 채팅 404
// Run: NODE_PATH=<word-extractor> node --test test/pickedWords.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'

const TENANT = `picked-words-test-${crypto.randomBytes(3).toString('hex')}`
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
const PW = await import('../lib/pickedWords.js')
const FS = await import('../lib/fileSend.js')
const CP = await import('../lib/chatProject.js')

const UID = () => crypto.randomUUID()
const CASES = JSON.parse(fs.readFileSync(new URL('./multi-select-messages-cases.json', import.meta.url), 'utf8'))
const SHAREABLE = (m) => m?.kind === 'file' && (/\/storage\/v1\/object\/public\//.test(m.content?.url || '') || /^\/workspace\//.test(m.content?.path || ''))

test('MSM-U-01 사례 JSON: 메시지 꼴마다 고르기 · 동작, 섞은 묶음의 띠', () => {
  assert.ok(CASES.messages.length >= 10 && CASES.mixes.length >= 4)
  const byId = {}
  for (const c of CASES.messages) {
    const m = { id: UID(), role: c.role, kind: c.kind, content: c.content }
    byId[c.id] = m
    assert.equal(R.isPickable(m), c.pickable, `${c.id} pickable`)
    if (c.kind !== 'file') assert.equal(PW.isWordsRow(m), c.pickable, `${c.id} server isWordsRow — the page's rule`)
    assert.equal(R.canProject(m), c.project, `${c.id} project`)
    assert.equal(R.canShare(m, SHAREABLE), c.share, `${c.id} share`)
    assert.equal(R.canDownload(m), c.download, `${c.id} download`)
  }
  for (const x of CASES.mixes) {
    const msgs = x.pick.map((k) => byId[k])
    const ab = R.abilities(msgs, { shareable: SHAREABLE })
    assert.deepEqual([ab.n, ab.project, ab.share, ab.download], [x.n, x.project, x.share, x.download], `${x.id} counts`)
    assert.equal(R.pickedText(msgs), x.text, `${x.id} text`)
    for (const [k, v] of Object.entries(x.why)) assert.equal(ab.why[k], v, `${x.id} why ${k}`)
  }
  // (files only: the words of the file selection, as before)
  const priv = { id: UID(), kind: 'file', content: { name: '첨부.pdf', private: { key: 'mail/x' } } }
  assert.equal(R.abilities([priv]).why.project, '비공개 파일이라 할 수 없어요')
})

test('MSM-U-02 맥락 문서: 차례 · 누가 · 글은 쓴 그대로 · 파일 자리 · 이름 · 공유 글의 한도', () => {
  const at = (m) => new Date(Date.UTC(2026, 11, 12, 1, m))
  const mine = { id: UID(), role: 'user', kind: 'text', created_at: at(3), content: { text: '가나정밀 미팅 자료 정리해 줘' } }
  const ans = { id: UID(), role: 'agent', kind: 'text', created_at: at(4), content: { text: '## 정리\n견적은 [견적서](</workspace/.bpmn/r1/견적서.md>) 에 있어요. 화요일까지.' } }
  const mate = { id: UID(), role: 'user', kind: 'text', created_at: at(1), content: { text: '시제품 일정은 제가 맡을게요', by: { id: UID(), name: '정하윤' } } }
  // (out of order on purpose: the document follows the times — a Date from the database, a day apart too)
  const later = { id: UID(), role: 'agent', kind: 'text', created_at: new Date(Date.UTC(2026, 11, 13, 0, 0)), content: { text: '다음 날 답' } }
  const order = PW.inOrder([{ at: later.created_at, words: later }, { at: ans.created_at, words: ans }, { at: at(2), file: { name: '견적서_가나정밀.md' } }, { at: mine.created_at, words: mine }, { at: mate.created_at, words: mate }])
  assert.deepEqual(order.map((x) => x.words?.content.text.split('\n')[0].slice(0, 6) || x.file.name), ['시제품 일정', '견적서_가나정밀.md', '가나정밀 미', '## 정리', '다음 날 답'])
  const doc = PW.contextDoc(order.map((x) => (x.words ? { words: x.words, author: PW.authorOf(x.words, { ownerName: '윤가람' }) } : x)), { title: PW.titleOf([mine, ans]) })
  assert.equal(doc.title, '고른 맥락 · 가나정밀 미팅 자료 정리해 줘')
  assert.equal(doc.words, 4)
  assert.equal(doc.files, 1)
  const t = doc.text
  assert.ok(t.startsWith('# 고른 맥락 · 가나정밀 미팅 자료 정리해 줘\n'))
  assert.match(t, /고른 글 4개 · 파일 1개 — 대화에 나온 차례대로예요/)
  const pos = ['**정하윤**', '📎 **파일** · 견적서_가나정밀.md', '**윤가람**\n\n가나정밀 미팅 자료 정리해 줘', '**AI**\n\n## 정리', '**AI**\n\n다음 날 답'].map((s) => t.indexOf(s))
  assert.ok(pos.every((p) => p > 0), `every piece is there: ${pos}`)
  assert.deepEqual([...pos].sort((a, b) => a - b), pos, '대화 차례대로')
  assert.ok(!t.includes('/workspace/'), '작업 공간 경로는 파일 이름으로')
  assert.match(t, /견적서/)
  assert.equal(PW.authorOf(ans), 'AI')
  assert.equal(PW.authorOf(mate, { ownerName: '윤가람' }), '정하윤', '함께하는 프로젝트에서는 쓴 사람')
  assert.equal(PW.authorOf(mine, { ownerName: '윤가람' }), '윤가람', '이름이 없는 줄은 방 주인')
  assert.equal(PW.docName('가나정밀 미팅 / 자료?'), '고른 맥락 · 가나정밀 미팅 자료.md')
  assert.equal(PW.docName(''), '고른 맥락.md')
  assert.equal(PW.titleOf([ans, mine]), '가나정밀 미팅 자료 정리해 줘', '사람의 글이 있으면 그 첫 줄')
  assert.equal(PW.titleOf([ans]), '정리')
  assert.equal(PW.whatText(2, 1), '글 2개 · 파일 1개')
  assert.equal(PW.whatText(0, 2), '파일 2개')
  // the share to a teammate: the same document, cut at the messenger's limit and marked so
  const long = { ...ans, content: { text: '가'.repeat(PW.SHARE_LIMIT + 500) } }
  const s = PW.shareText([{ words: long }])
  assert.equal(s.kind, 'doc')
  assert.equal(s.truncated, true)
  assert.ok(s.text.length <= PW.SHARE_LIMIT + 20)
  assert.equal(PW.shareText([{ words: mine }]).truncated, undefined)
  // (a teammate gets the files as a share after it — never 「사본으로 있어요」; the messenger says 「고른 글」 for it: bundle)
  const sh = PW.shareText([{ words: mine }, { file: { name: '견적서_가나정밀.md' } }])
  assert.match(sh.text, /파일은 이 메시지 다음에 따로 보내요/)
  assert.ok(!sh.text.includes('사본으로'))
  assert.equal(sh.bundle, true)
  assert.match(doc.text, /파일은 이 프로젝트에 사본으로 있어요/)
})

// ---------- with the local Supabase ----------
const { config } = await import('../config.js')
const { q, pool, admin } = await import('../lib/supa.js')
const db = await q('select 1 from pro_project_members limit 1').then(() => true).catch(() => false)
const T = config.tenantId
const stamp = crypto.randomBytes(3).toString('hex')
const made = { users: [], threads: [], keys: [] }
if (db) await q(`insert into tenants (id) values ($1) on conflict (id) do nothing`, [T])
async function person(name, role) {
  const id = UID()
  const email = `pro-msm-${role}-${stamp}@uengine.org`
  await q('insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,false)', [id, email, `msm-${role}-${stamp}`, T])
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
let tick = 0
const row = async (t, role, kind, content) => (await q(`insert into pro_messages (thread_id, role, kind, content, created_at) values ($1,$2,$3,$4, now() - make_interval(secs => $5)) returning id`,
  [t.id, role, kind, content, 3600 - (tick++) * 2]))[0].id
const put = async (key, data) => {
  const { error } = await admin.storage.from('files').upload(key, Buffer.from(data), { upsert: true, contentType: 'application/octet-stream' })
  assert.equal(error, null)
  made.keys.push(key)
  return `${config.supabaseUrl}/storage/v1/object/public/files/${key.split('/').map(encodeURIComponent).join('/')}`
}
const filesIn = async (pid) => q(`select id, content from pro_messages where thread_id=$1 and kind='file' order by created_at`, [pid])
const bytesAt = async (url) => Buffer.from(await (await fetch(url)).arrayBuffer()).toString()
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
const base = `e2e-msm-${stamp}`
const noDb = !db && 'no local database'
const deps = { call: async () => null, templates: async () => [] }

test('MSM-I-01 읽는 권한: 내 방 · 참여한 프로젝트 방, 남의 방 · 남의 비공개 글은 없음', { skip: noDb }, async () => {
  const GARAM = await person('윤가람', 'owner1')
  const HAYUN = await person('정하윤', 'member1')
  const TAEO = await person('문태오', 'other1')
  const chat = await thread(GARAM, 'chat', '채팅')
  const prj = await thread(HAYUN, 'project', '시제품 일정')
  await q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [prj.id, GARAM.id, HAYUN.id, T])
  const theirs = await thread(TAEO, 'chat', '채팅')
  const a = await row(chat, 'user', 'text', { text: '가나정밀 미팅 자료 정리해 줘' })
  const b = await row(chat, 'agent', 'text', { text: '미팅 자료를 정리했어요.' })
  const inPrj = await row(prj, 'user', 'text', { text: '시제품 일정은 제가 맡을게요', by: { id: HAYUN.id, name: '정하윤' } })
  const other = await row(theirs, 'user', 'text', { text: '문태오의 메모' })
  const hisPriv = await row(prj, 'agent', 'text', { text: '정하윤에게 온 메일 요약', private: { owner: HAYUN.id } })
  const stopped = await row(chat, 'agent', 'text', { text: '정리하던 중', stopped: true })
  const got = await PW.wordsFor(GARAM, [a, b, inPrj, other, hisPriv, stopped, UID()])
  assert.deepEqual([...got.keys()].sort(), [a, b, inPrj].map((x) => x.toLowerCase()).sort())
  assert.equal(got.get(inPrj.toLowerCase()).owner_name, '정하윤', '방 주인의 이름도 함께(이름 없는 줄의 쓴 사람)')
  assert.equal((await PW.wordsFor(TAEO, [a, b])).size, 0, '남의 방 글은 없다')
  // a send never names what it may not read
  const mine = await thread(GARAM, 'project', '강의 기획')
  const r = await FS.toProject(GARAM, { ids: [a, other], project: mine.id }, { publish })
  assert.equal(r.words, 1)
  assert.ok(!JSON.stringify(r).includes('문태오'), '남의 글은 세지도 이름을 말하지도 않는다')
  const [docCard] = await filesIn(mine.id)
  assert.ok(!(await bytesAt(docCard.content.url)).includes('문태오'))
})

test('MSM-I-02 카드: 가져갈 글 · 모델이 읽는 글 · 이름은 사람의 첫 글 · 같은 묶음은 같은 카드', { skip: noDb }, async () => {
  const GARAM = await person('윤가람', 'owner2')
  const chat = await thread(GARAM, 'chat', '채팅')
  await row(chat, 'user', 'text', { text: '부산 숙소 알아봐 줘', context: { conversationId: 'c-busan', action: 'new' } })
  const q1 = await row(chat, 'user', 'text', { text: '가나정밀 미팅 자료 정리해 줘', context: { conversationId: 'c-gana', action: 'new' } })
  const a1 = await row(chat, 'agent', 'text', { text: '미팅 자료 네 가지를 정리했어요. 견적은 화요일까지 보내기로 했어요.', context: { conversationId: 'c-gana', action: 'continue' } })
  const f1 = await row(chat, 'agent', 'file', { name: '견적서_가나정밀.md', url: await put(`${base}/q2.md`, '# 견적서'), context: { conversationId: 'c-gana', action: 'continue' } })
  let asked = ''
  const call = async (_sys, user) => { asked = user; return null }
  const { offer } = await FS.offerFiles(GARAM, { ids: [f1, a1, q1], threadId: chat.id }, { ...deps, call })
  const c = offer.content
  assert.equal(c.via, 'files')
  assert.equal(c.text, '고른 글과 파일로 프로젝트를 시작할까요?')
  assert.equal(c.title, '가나정밀 미팅 자료 정리해 줘', '모델이 답하지 않으면 사람의 첫 글')
  assert.deepEqual(c.source.words.map((w) => [w.messageId, w.role, w.by]), [[q1, 'user', '윤가람'], [a1, 'agent', 'AI']], '대화 차례 · 누가 썼는지')
  assert.deepEqual(c.source.files.map((f) => f.name), ['견적서_가나정밀.md'])
  assert.equal(c.source.conversationId, 'c-gana')
  assert.match(asked, /사람이 고른 글/)
  assert.match(asked, /윤가람: 가나정밀 미팅 자료 정리해 줘/)
  assert.match(asked, /AI: 미팅 자료 네 가지를 정리했어요/)
  assert.ok(!asked.includes('부산 숙소'), '다른 대화 줄은 읽지 않는다')
  assert.ok(!/대화\(오래된 것부터\):\n비서/.test(asked), '고른 글이 있으면 대화 줄 대신 고른 글')
  const again = await FS.offerFiles(GARAM, { ids: [q1, f1, a1], threadId: chat.id }, deps)
  assert.equal(again.offer.id, offer.id, '같은 묶음(순서만 다름)은 같은 카드')
  // words only: the card says so, no file line
  const only = await FS.offerFiles(GARAM, { ids: [a1], threadId: chat.id }, deps)
  assert.equal(only.offer.content.text, '고른 글로 프로젝트를 시작할까요?')
  assert.deepEqual(only.offer.content.source.files, [])
  // a private message is left out (its person's only)
  const pv = await row(chat, 'agent', 'text', { text: '메일 요약', private: { owner: GARAM.id } })
  await assert.rejects(FS.offerFiles(GARAM, { ids: [pv], threadId: chat.id }, deps), (e) => e.status === 400)
  const mixed = await FS.offerFiles(GARAM, { ids: [pv, q1], threadId: chat.id }, deps)
  assert.deepEqual(mixed.skipped.map((s) => s.why), ['private'])
})

test('MSM-I-03 만들기: 「고른 맥락」 문서 → 사본 · 원칙의 출처 · 카드의 글 수 · 이어받아도 한 번', { skip: noDb }, async () => {
  const GARAM = await person('윤가람', 'owner3')
  const chat = await thread(GARAM, 'chat', '채팅')
  const q1 = await row(chat, 'user', 'text', { text: '가나정밀 미팅 자료 정리해 줘' })
  const a1 = await row(chat, 'agent', 'text', { text: '미팅 자료를 정리했어요. 견적은 [견적서](</workspace/.bpmn/r1/견적서.md>) 에 있어요.' })
  const f1 = await row(chat, 'agent', 'file', { name: '견적서_가나정밀.md', url: await put(`${base}/q3.md`, '# 견적서 바이트') })
  const a2 = await row(chat, 'agent', 'doc', { text: '# 미팅 요약\n- 견적 화요일\n- 시제품 12월' })
  const { offer } = await FS.offerFiles(GARAM, { ids: [a2, f1, q1, a1], threadId: chat.id }, deps)
  // 「만들기」 held at its second publish (the copy after the document) until it goes stale; another takes it over — one document, one copy
  let open, calls = 0
  const gate = new Promise((ok) => { open = ok })
  const slow = async (...args) => { calls++; if (calls === 2) await gate; return publish(...args) }
  const first = CP.make(GARAM, offer.id, { title: '가나정밀 미팅' }, { publish: slow, milestones: false }).then((r) => ({ ok: r }), (e) => ({ err: e }))
  // (the takeover: once the held claim has gone stale — the card's making_at older than MAKING_STALE_MS)
  for (let i = 0; i < 40; i++) {
    await new Promise((ok) => setTimeout(ok, 250))
    const [st] = await q(`select (content->>'making_at')::timestamptz < now() - make_interval(secs => $2) as stale from pro_messages where id=$1`, [offer.id, CP.MAKING_STALE_MS / 1000 + 0.3])
    if (st?.stale && calls >= 2) break
  }
  const takeover = CP.make(GARAM, offer.id, { title: '가나정밀 미팅' }, { publish, milestones: false })
  await new Promise((ok) => setTimeout(ok, 300))
  open()
  const done = await takeover
  assert.equal((await first).err?.code, 'taken')
  const files = await filesIn(done.project.id)
  assert.equal(files.length, 2, '문서 하나 + 사본 하나(겹치지 않음)')
  const [docCard, copy] = files
  assert.equal(docCard.content.name, '고른 맥락 · 가나정밀 미팅 자료 정리해 줘.md')
  assert.deepEqual(docCard.content.bundle.items.map((x) => x.messageId), [q1, a1, a2], '대화 차례')
  assert.equal(docCard.content.bundle.files, 1)
  const text = await bytesAt(docCard.content.url)
  const pos = ['**윤가람**', '**AI**\n\n미팅 자료를 정리했어요', '📎 **파일** · 견적서_가나정밀.md', '**AI**\n\n# 미팅 요약'].map((s) => text.indexOf(s))
  assert.ok(pos.every((p) => p > 0), `pieces: ${pos}`)
  assert.deepEqual([...pos].sort((a, b) => a - b), pos, '글과 파일이 대화 차례대로')
  assert.ok(!text.includes('/workspace/'))
  assert.equal(copy.content.fromChat.messageId, f1)
  assert.equal(await bytesAt(copy.content.url), '# 견적서 바이트')
  const [now] = await q('select content from pro_messages where id=$1', [offer.id])
  assert.equal(now.content.state, 'made')
  assert.equal(now.content.words.count, 3)
  assert.equal(now.content.files.count, 1)
  // the plan says where the context is, pinned
  const PN = await import('../lib/projectNote.js')
  const note = (await PN.noteRow(GARAM.id, done.project.id)).note
  assert.ok(note.decisions.some((d) => d.pinned && /고른 글 3개 · 파일 1개 — 프로젝트 방의 「고른 맥락」 문서/.test(d.text)), JSON.stringify(note.decisions))
  // the originals stay where they were
  assert.equal((await q(`select count(*)::int n from pro_messages where id = any($1::uuid[]) and thread_id=$2`, [[q1, a1, f1, a2], chat.id]))[0].n, 4)
  // a message deleted before 「만들기」: left out and said on the card
  const q2 = await row(chat, 'user', 'text', { text: '시제품 일정도 넣어 줘' })
  const a3 = await row(chat, 'agent', 'text', { text: '시제품은 12월이에요.' })
  const two = (await FS.offerFiles(GARAM, { ids: [q2, a3], threadId: chat.id }, deps)).offer
  await q('delete from pro_messages where id=$1', [a3])
  const r2 = await CP.make(GARAM, two.id, {}, { publish, milestones: false })
  const [card2] = await q('select content from pro_messages where id=$1', [two.id])
  assert.equal(card2.content.words.count, 1)
  assert.deepEqual(card2.content.words.skipped.map((s) => s.why), ['gone'])
  assert.equal((await filesIn(r2.project.id)).length, 1)
})

test('MSM-I-04 프로젝트로 보내기: 칩 · 문서 + 사본 · 다시 보내면 이미 있어요 · 글만 · 비공개 글', { skip: noDb }, async () => {
  const GARAM = await person('윤가람', 'owner4')
  const HAYUN = await person('정하윤', 'member4')
  const chat = await thread(GARAM, 'chat', '채팅')
  const prj = await thread(GARAM, 'project', '강의 기획')
  await q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [prj.id, HAYUN.id, GARAM.id, T])
  const q1 = await row(chat, 'user', 'text', { text: '가나정밀 미팅 자료 정리해 줘', context: { conversationId: 'c-gana', action: 'new' } })
  const a1 = await row(chat, 'agent', 'text', { text: '미팅 자료를 정리했어요.', context: { conversationId: 'c-gana', action: 'continue' } })
  const f1 = await row(chat, 'agent', 'file', { name: '견적서_가나정밀.md', url: await put(`${base}/q4.md`, '# 견적') })
  await assert.rejects(FS.toProject(GARAM, { ids: [q1, a1, f1], project: prj.id }), (e) => e.status === 409 && e.code === 'confirm_members')
  const r = await FS.toProject(GARAM, { ids: [f1, a1, q1], project: prj.id, membersOk: true }, { publish })
  assert.equal(r.words, 2)
  assert.deepEqual(r.copied, ['견적서_가나정밀.md'])
  const [chip] = await q(`select content from pro_messages where thread_id=$1 and kind='chip'`, [prj.id])
  assert.equal(chip.content.text, '채팅에서 글 2개 · 파일 1개를 가져왔어요')
  assert.equal(chip.content.fromChat.messageId, q1, '첫 것은 대화 차례의 첫 것')
  assert.equal(chip.content.fromChat.conversationId, 'c-gana')
  assert.deepEqual([chip.content.filesIn.count, chip.content.wordsIn.count], [1, 2])
  const files = await filesIn(prj.id)
  assert.equal(files.length, 2)
  assert.ok(files[0].content.bundle, '문서가 먼저, 사본이 뒤')
  // again: nothing twice
  const again = await FS.toProject(GARAM, { ids: [q1, a1, f1], project: prj.id, membersOk: true }, { publish })
  assert.equal(again.words, 0)
  assert.deepEqual(again.copied, [])
  assert.deepEqual(again.skipped.map((s) => s.why).sort(), ['already', 'already', 'already'])
  assert.equal((await filesIn(prj.id)).length, 2)
  // words only, into another project: one document, a chip of words
  const p2 = await thread(GARAM, 'project', '개인 메모')
  const only = await FS.toProject(GARAM, { ids: [a1], project: p2.id }, { publish })
  assert.equal(only.words, 1)
  const [chip2] = await q(`select content from pro_messages where thread_id=$1 and kind='chip'`, [p2.id])
  assert.equal(chip2.content.text, '채팅에서 글 1개를 가져왔어요')
  // a private message is never sent
  const pv = await row(chat, 'agent', 'text', { text: '메일 요약', private: { owner: GARAM.id } })
  const p3 = await thread(GARAM, 'project', '비공개 시험')
  const priv = await FS.toProject(GARAM, { ids: [pv], project: p3.id }, { publish })
  assert.equal(priv.words, 0)
  assert.deepEqual(priv.skipped.map((s) => s.why), ['private'])
  assert.equal((await filesIn(p3.id)).length, 0)
})

// ---------- 프로젝트 이름(PO 피드백 2026-12-12): 그 방의 첫 말로 다시 짓기 · 주인이 고치기 ----------
const PTL = await import('../lib/projectTitle.js')

test('MSM-U-03 이름 다듬기: 한 줄 · 제어 문자 · 40자 · 이모지를 자르지 않음', () => {
  assert.equal(PTL.cleanTitle('  가나정밀\n시제품   준비  '), '가나정밀 시제품 준비')
  assert.equal(PTL.cleanTitle('\u0000\u0007'), '')
  assert.equal([...PTL.cleanTitle('가'.repeat(50))].length, 40)
  assert.equal(PTL.cleanTitle('🙂'.repeat(45)), '🙂'.repeat(40))
})

test('MSM-I-05 고른 것으로 만든 프로젝트는 그 방의 첫 말로 이름을 다시 짓는다 — 뜻이 없는 말은 두고, 고친 이름은 덮지 않는다', { skip: noDb }, async () => {
  const GARAM = await person('윤가람', 'owner5')
  const chat = await thread(GARAM, 'chat', '채팅')
  const q1 = await row(chat, 'user', 'text', { text: '가나정밀 미팅 자료 정리해 줘' })
  const a1 = await row(chat, 'agent', 'text', { text: '미팅 자료를 정리했어요. 견적은 화요일까지예요.' })
  const make = async (ids, body = {}) => {
    const { offer } = await FS.offerFiles(GARAM, { ids, threadId: chat.id }, deps)
    return (await CP.make(GARAM, offer.id, body, { publish, milestones: false })).project
  }
  // the card's name left as it was: provisional, waiting for the room's first words
  const p1 = await make([q1, a1])
  const [t1] = await q('select * from pro_threads where id=$1', [p1.id])
  assert.equal(t1.title, '가나정밀 미팅 자료 정리해 줘', '임시 이름은 카드의 이름')
  const [chip] = await q(`select content from pro_messages where thread_id=$1 and kind='chip' and content ? 'titleAuto'`, [p1.id])
  assert.equal(chip.content.titleAuto.state, 'waiting')
  assert.ok(chip.content.titleAuto.picked.some((x) => x.includes('가나정밀 미팅 자료 정리해 줘')))
  // a greeting: the model finds no intent — the name stays, the next words are read
  let asked = []
  const call = (title) => async (sys, user) => { asked.push({ sys, user }); return { title } }
  assert.equal(await PTL.fromFirstWords({ user: GARAM, thread: t1, text: '안녕하세요' }, { call: call('') }), null)
  assert.equal((await q('select title from pro_threads where id=$1', [p1.id]))[0].title, t1.title)
  assert.match(asked[0].user, /처음 한 말: 안녕하세요/)
  assert.match(asked[0].user, /고른 것\(자료일 뿐\)/)
  // the words that say what it is for: the model's name
  const got = await PTL.fromFirstWords({ user: GARAM, thread: t1, text: '다음 주 시제품 공개 전까지 일정 위험을 줄일 계획을 세우자' }, { call: call('가나정밀 시제품 공개 준비') })
  assert.equal(got, '가나정밀 시제품 공개 준비')
  assert.equal((await q('select title from pro_threads where id=$1', [p1.id]))[0].title, '가나정밀 시제품 공개 준비')
  const [done] = await q(`select content from pro_messages where thread_id=$1 and kind='chip' and content ? 'titleAuto'`, [p1.id])
  assert.equal(done.content.titleAuto.state, 'done')
  // once named, later words do nothing (the model is not asked)
  asked = []
  assert.equal(await PTL.fromFirstWords({ user: GARAM, thread: { ...t1, title: '가나정밀 시제품 공개 준비' }, text: '견적도 다시 보자' }, { call: call('견적') }), null)
  assert.equal(asked.length, 0)
  // three greetings: the provisional name is kept for good
  const p2 = await make([a1])
  const [t2] = await q('select * from pro_threads where id=$1', [p2.id])
  for (let i = 0; i < 3; i++) await PTL.fromFirstWords({ user: GARAM, thread: t2, text: '네' }, { call: call('') })
  const [kept] = await q(`select content from pro_messages where thread_id=$1 and kind='chip' and content ? 'titleAuto'`, [p2.id])
  assert.equal(kept.content.titleAuto.state, 'kept')
  // renamed by its owner while waiting: the owner's name stays
  const p3 = await make([q1])
  const [t3] = await q('select * from pro_threads where id=$1', [p3.id])
  await PTL.rename(GARAM, p3.id, '내가 정한 이름')
  assert.equal(await PTL.fromFirstWords({ user: GARAM, thread: t3, text: '시제품 일정 계획' }, { call: call('모델 이름') }), null)
  assert.equal((await q('select title from pro_threads where id=$1', [p3.id]))[0].title, '내가 정한 이름')
  // a member's words are not read for it (the name is the owner's); a claim left in 'naming' (a server gone) is taken again after a minute
  const HAYUN = await person('정하윤', 'member5')
  const p5 = await make([q1, a1])
  const [t5] = await q('select * from pro_threads where id=$1', [p5.id])
  asked = []
  assert.equal(await PTL.fromFirstWords({ user: HAYUN, thread: t5, text: '시제품 공개 준비를 하자' }, { call: call('정하윤의 이름') }), null)
  assert.equal(asked.length, 0, '함께하는 사람의 말로는 묻지 않는다')
  await q(`update pro_messages set content = jsonb_set(jsonb_set(content, '{titleAuto,state}', '"naming"'), '{titleAuto,at}', to_jsonb(now() - interval '5 minutes')) where thread_id=$1 and kind='chip' and content ? 'titleAuto'`, [p5.id])
  assert.equal(await PTL.fromFirstWords({ user: GARAM, thread: t5, text: '시제품 공개 일정을 다시 잡자' }, { call: call('가나정밀 시제품 공개 일정') }), '가나정밀 시제품 공개 일정', '멈춘 naming 은 다음 말이 이어서 읽는다')
  // (a fresh 'naming' — another server reading now: not taken)
  const p6 = await make([q1])
  const [t6] = await q('select * from pro_threads where id=$1', [p6.id])
  await q(`update pro_messages set content = jsonb_set(jsonb_set(content, '{titleAuto,state}', '"naming"'), '{titleAuto,at}', to_jsonb(now())) where thread_id=$1 and kind='chip' and content ? 'titleAuto'`, [p6.id])
  assert.equal(await PTL.fromFirstWords({ user: GARAM, thread: t6, text: '시제품 공개 준비' }, { call: call('다른 이름') }), null)
  // the name written on the card by the person: no waiting at all
  const { offer } = await FS.offerFiles(GARAM, { ids: [q1, a1], threadId: chat.id }, deps)
  const p4 = (await CP.make(GARAM, offer.id, { title: '가나정밀 시제품' }, { publish, milestones: false })).project
  assert.equal((await q(`select count(*)::int n from pro_messages where thread_id=$1 and content ? 'titleAuto'`, [p4.id]))[0].n, 0)
})

test('MSM-I-06 프로젝트 이름은 주인만 고친다 — 함께하는 사람 403 · 남 404 · 빈 이름 400 · 작업본 이름도 함께', { skip: noDb }, async () => {
  const GARAM = await person('윤가람', 'owner6')
  const HAYUN = await person('정하윤', 'member6')
  const TAEO = await person('문태오', 'other6')
  const prj = await thread(GARAM, 'project', '강의 기획')
  await q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [prj.id, HAYUN.id, GARAM.id, T])
  const r = await PTL.rename(GARAM, prj.id, '  가나정밀 강의 기획\n')
  assert.equal(r.thread.title, '가나정밀 강의 기획')
  await assert.rejects(PTL.rename(HAYUN, prj.id, '정하윤의 이름'), (e) => e.status === 403 && e.code === 'not_owner')
  await assert.rejects(PTL.rename(TAEO, prj.id, '문태오의 이름'), (e) => e.status === 404)
  await assert.rejects(PTL.rename(GARAM, prj.id, '   '), (e) => e.status === 400)
  await assert.rejects(PTL.rename(GARAM, crypto.randomUUID(), '없음'), (e) => e.status === 404)
  const chatT = await thread(GARAM, 'chat', '채팅')
  await assert.rejects(PTL.rename(GARAM, chatT.id, '채팅 이름'), (e) => e.status === 404, '채팅은 프로젝트가 아니다')
  assert.equal((await q('select title from pro_threads where id=$1', [prj.id]))[0].title, '가나정밀 강의 기획')
})
