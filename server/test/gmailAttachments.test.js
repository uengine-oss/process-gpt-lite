// 메일의 첨부를 에이전트가 읽고, 필요하면 파일로 이 대화에 받는다 (2026-12-03 운영 실행 기록: 고객에게 보냈던 「[컨설팅 계약관련]」 메일에
// 계약서 .doc 와 비밀유지 계약서 .docx 가 붙어 있었는데, gmail_read 는 본문만 돌려주어 에이전트가 첨부를 열 길이 없었다 — Drive 를 뒤지고,
// 다른 서버의 내려받기 도구, Google 로그인이 없는 브라우저 작업까지 쓰다가 초안 없이 멈췄다).
// lib/google.js gmailRead · gmailAttachmentRead, lib/gmailFiles.js saveAttachment, mcp/connectors/google.js 의 도구 설명.
// Gmail 은 부르지 않는다 — fetch 를 가짜로 바꾸고(메일을 읽을 때마다 첨부 id 가 바뀌는 Gmail 의 버릇까지) 보낸 주소를 본다. DB 도 쓰지 않는다
// (토큰을 직접 주고, 채팅 · 저장소는 deps 로). 회사 · 사람 · 파일은 지어낸 것이다 — 달빛상사 · 별무리컨설팅 · 한도윤.
//   cd server && node --test test/gmailAttachments.test.js
import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import crypto from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { config } from '../config.js'
import * as G from '../lib/google.js'
import * as GF from '../lib/gmailFiles.js'
import * as P from '../lib/privateStore.js'
import { savePrivateCard } from '../lib/mailAttachments.js'
import { google as connector } from '../mcp/connectors/google.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const DOC = fs.readFileSync(path.join(here, 'fixtures/legacy/moonlit-contract.doc'))
const XLS = fs.readFileSync(path.join(here, 'fixtures/legacy/moonlit-quote.xls'))
const TOKEN = { token: 'test-access-token' }
const USER = { id: '0b6f4c1e-2a1d-4c55-9d1e-7a8b9c0d1e2f', email: 'doyun.han@example.test' }
const realFetch = globalThis.fetch
afterEach(() => { globalThis.fetch = realFetch })
const b64 = (s) => Buffer.from(s).toString('base64url')
const SUBJECT = '[컨설팅 계약관련] 달빛상사 계약서 보내 드립니다'

// A fake Gmail: one message; every full read gives the attachments new ids (as Gmail does), and every id it ever gave still fetches
function fakeGmail({ bytes = { 1: Buffer.from('PNG'), 2: DOC, 3: XLS, 5: Buffer.from('PNG') } } = {}) {
  const calls = []
  let round = 0
  const message = () => {
    round += 1
    const att = (partId, extra) => ({ partId, body: { attachmentId: `ANGjdJ-${round}-${partId}`, size: (bytes[partId] || Buffer.alloc(3)).length }, ...extra })
    return { id: 'm1', snippet: '계약서와 견적을 보내 드립니다', payload: { mimeType: 'multipart/mixed',
      headers: [{ name: 'From', value: '한도윤 <doyun.han@example.test>' }, { name: 'To', value: 'ceo@moonlit.example' }, { name: 'Subject', value: SUBJECT }, { name: 'Date', value: 'Mon, 3 Feb 2025 10:00:00 +0900' }],
      parts: [
        { partId: '0', mimeType: 'multipart/alternative', parts: [
          { partId: '0.0', mimeType: 'text/plain', body: { data: b64('대표님, 지난번 말씀드린 컨설팅 계약서와 견적을 첨부합니다.'), size: 60 } },
          { partId: '0.1', mimeType: 'text/html', body: { data: b64('<p>대표님 …</p><img src="cid:logo">'), size: 40 } }] },
        att('1', { mimeType: 'image/png', filename: 'logo.png', headers: [{ name: 'Content-Disposition', value: 'inline; filename="logo.png"' }, { name: 'Content-ID', value: '<logo>' }] }),
        att('2', { mimeType: 'application/msword', filename: '달빛상사 컨설팅 계약서.doc', headers: [{ name: 'Content-Disposition', value: 'attachment; filename="contract.doc"' }] }),
        att('3', { mimeType: 'application/vnd.ms-excel', filename: '견적.xls' }),
        { partId: '4', mimeType: 'message/rfc822', filename: '', body: { size: 0 }, parts: [{ partId: '4.0', mimeType: 'multipart/mixed', parts: [
          { partId: '4.0.1', mimeType: 'text/plain', filename: '전달된 메모.txt', body: { data: b64('전달된 메모: 6월 말까지 개선 실행'), size: 40 } }] }] },
        att('5', { mimeType: 'image/png', filename: '사진.png' }),
      ] } }
  }
  globalThis.fetch = async (input, opts = {}) => {
    const url = new URL(String(input))
    calls.push({ url, auth: opts.headers?.Authorization })
    const m = /^\/gmail\/v1\/users\/me\/messages\/([^/]+)(?:\/attachments\/([^/]+))?$/.exec(url.pathname)
    if (!m || m[1] !== 'm1') return Response.json({ error: { code: 404, message: 'Requested entity was not found.' } }, { status: 404 })
    if (!m[2]) return Response.json(message())
    const id = decodeURIComponent(m[2])
    const part = /^ANGjdJ-(\d+)-(\d)$/.exec(id)
    if (!part || Number(part[1]) > round || !bytes[part[2]]) return Response.json({ error: { code: 400, message: 'Invalid attachment token' } }, { status: 400 })
    const buf = bytes[part[2]]
    return Response.json({ size: buf.length, data: buf.toString('base64url') })
  }
  return calls
}
const isAttGet = (c) => /\/attachments\//.test(c.url.pathname)

test('GA-01 gmail_read 는 본문과 함께 첨부 목록(첨부 id · 이름 · 형식 · 크기, 내용은 없이)을 준다 — 본문 속 그림은 빼고, 전달된 메일 안의 첨부까지', async () => {
  const calls = fakeGmail()
  const r = await G.gmailRead('u1', { id: 'm1' }, TOKEN)
  assert.equal(r.subject, SUBJECT)
  assert.match(r.text, /컨설팅 계약서와 견적을 첨부합니다/)
  assert.deepEqual(r.attachments, [
    { attachmentId: 'ANGjdJ-1-2', name: '달빛상사 컨설팅 계약서.doc', mimeType: 'application/msword', size: DOC.length },
    { attachmentId: 'ANGjdJ-1-3', name: '견적.xls', mimeType: 'application/vnd.ms-excel', size: XLS.length },
    { attachmentId: 'part:4.0.1', name: '전달된 메모.txt', mimeType: 'text/plain', size: 40 },
    { attachmentId: 'ANGjdJ-1-5', name: '사진.png', mimeType: 'image/png', size: 3 },
  ])
  assert.match(r.note, /gmail_attachment_read/)
  assert.match(r.note, /gmail_attachment_save/)
  assert.match(r.note, /브라우저 작업\(browser_task\)은 이 사람의 Google 에 로그인되어 있지 않아/)
  assert.ok(!calls.some(isAttGet), '목록만 — 첨부 내용은 받지 않는다')
  assert.ok(calls.every((c) => c.auth === 'Bearer test-access-token'), '그 사람의 토큰으로')
  assert.ok(calls[0].url.href.startsWith(`${config.google.gmailUrl}/users/me/messages/m1?format=full`))
})

test('GA-02 gmail_attachment_read: 옛 Word .doc 첨부의 글 — 앞서 받은 첨부 id 가 바뀌었어도 그 첨부를 이름과 함께 읽는다 · .xls · 메일 안에 든 작은 첨부', async () => {
  const calls = fakeGmail()
  const listed = await G.gmailRead('u1', { id: 'm1' }, TOKEN)
  const doc = listed.attachments[0]
  const r = await G.gmailAttachmentRead('u1', { messageId: 'm1', attachmentId: doc.attachmentId }, TOKEN)
  assert.equal(r.name, '달빛상사 컨설팅 계약서.doc')
  assert.equal(r.mimeType, 'application/msword')
  assert.equal(r.subject, SUBJECT)
  assert.match(r.text, /제3조 \(용역 대금\) 금 일천이백만 원\(₩12,000,000, 부가세 별도\)으로 한다/)
  assert.equal(r.no_text, undefined)
  const got = calls.find(isAttGet)
  assert.equal(got.url.pathname, `/gmail/v1/users/me/messages/m1/attachments/${doc.attachmentId}`, '받은 id 그대로')
  assert.equal(got.auth, 'Bearer test-access-token')
  const x = await G.gmailAttachmentRead('u1', { messageId: 'm1', attachmentId: listed.attachments[1].attachmentId }, TOKEN)
  assert.equal(x.name, '견적.xls')
  assert.match(x.text, /## 견적\n항목\t단가\t수량\t금액/)
  const before = calls.filter(isAttGet).length
  const memo = await G.gmailAttachmentRead('u1', { messageId: 'm1', attachmentId: 'part:4.0.1' }, TOKEN)
  assert.equal(memo.text, '전달된 메모: 6월 말까지 개선 실행')
  assert.equal(calls.filter(isAttGet).length, before, '메일 안에 든 첨부는 따로 받지 않는다')
})

test('GA-03 너무 큰 첨부는 받지 않고(Gmail 이 id 를 바꾼 뒤에도), 글이 없는 첨부는 형식을 말한다 · 이름은 그 부분의 것만', async () => {
  const cap = G.DRIVE_READ.maxBytes
  try {
    // every part of the mail is over the limit: refused before a byte is fetched, though the id was given by an earlier read
    G.DRIVE_READ.maxBytes = 2
    let calls = fakeGmail()
    let { attachments } = await G.gmailRead('u1', { id: 'm1' }, TOKEN)
    const r = await G.gmailAttachmentRead('u1', { messageId: 'm1', attachmentId: attachments[0].attachmentId }, TOKEN)
    assert.equal(r.too_big, true)
    assert.match(r.note, /너무 커서/)
    assert.ok(!calls.some(isAttGet), '어느 부분이든 한도를 넘으면 내려받지 않는다')
    // some part is small: the download stops at what an attachment of the limit takes (not the whole answer)
    G.DRIVE_READ.maxBytes = 1000
    calls = fakeGmail()
    ;({ attachments } = await G.gmailRead('u1', { id: 'm1' }, TOKEN))
    const big = await G.gmailAttachmentRead('u1', { messageId: 'm1', attachmentId: attachments[0].attachmentId }, TOKEN)
    assert.equal(big.too_big, true)
    assert.equal(calls.filter(isAttGet).length, 1)
  } finally { G.DRIVE_READ.maxBytes = cap }
  fakeGmail({ bytes: { 1: Buffer.from('PNG'), 2: DOC, 3: XLS, 5: Buffer.from('PNG-PHOTO') } })
  let listed = (await G.gmailRead('u1', { id: 'm1' }, TOKEN)).attachments
  const pic = await G.gmailAttachmentRead('u1', { messageId: 'm1', attachmentId: listed[3].attachmentId }, TOKEN)
  assert.equal(pic.no_text, true)
  assert.match(pic.note, /image\/png/)
  // two attachments of one size: the name is not guessed — the bytes say it is an old Office file
  fakeGmail({ bytes: { 1: Buffer.from('PNG'), 2: DOC, 3: DOC, 5: Buffer.from('PNG') } })
  listed = (await G.gmailRead('u1', { id: 'm1' }, TOKEN)).attachments
  const anon = await G.gmailAttachmentRead('u1', { messageId: 'm1', attachmentId: listed[1].attachmentId }, TOKEN)
  assert.equal(anon.name, '')
  assert.match(anon.text, /달빛상사 경영 컨설팅 계약서/)
  // (review 12-03) a picture in the body that has a listed file's size is not named as that file: one part of the size — its own headers
  const LOGO = Buffer.from('LOGO-1'), SAME = Buffer.from('PHOTO1')
  fakeGmail({ bytes: { 1: LOGO, 2: DOC, 3: XLS, 5: SAME } })
  await G.gmailRead('u1', { id: 'm1' }, TOKEN)
  // (the logo is not listed; its id as Gmail gave it in that first read — the next read gives it another)
  const logo = await G.gmailAttachmentRead('u1', { messageId: 'm1', attachmentId: 'ANGjdJ-1-1' }, TOKEN)
  assert.deepEqual([logo.name, logo.mimeType], ['', ''], '로고와 사진이 같은 크기: 어느 쪽 이름도 붙이지 않는다')
  fakeGmail({ bytes: { 1: Buffer.from('LOGO-12'), 2: DOC, 3: XLS, 5: SAME } })
  await G.gmailRead('u1', { id: 'm1' }, TOKEN)
  const own = await G.gmailAttachmentRead('u1', { messageId: 'm1', attachmentId: 'ANGjdJ-1-1' }, TOKEN)
  assert.deepEqual([own.name, own.mimeType], ['logo.png', 'image/png'], '크기가 하나뿐이면 그 부분 자신의 머리글')
})

test('GA-04 id 가 아닌 값은 Gmail 을 부르기 전에 거절한다 · Gmail 의 거절은 그대로 전한다', async () => {
  const calls = fakeGmail()
  for (const bad of [{ messageId: '../m1', attachmentId: 'a' }, { messageId: 'm1', attachmentId: 'a/b' }, { messageId: 'm1', attachmentId: '' }, { messageId: 'm1', attachmentId: 'part:x' }]) {
    await assert.rejects(G.gmailAttachmentRead('u1', bad, TOKEN), (e) => e.code === 'gmail_bad_id' && /gmail_read 가 돌려준 값을 그대로/.test(e.message))
  }
  assert.equal(calls.length, 0)
  await assert.rejects(G.gmailAttachmentRead('u1', { messageId: 'm1', attachmentId: 'ANGjdJ-9-2' }, TOKEN), /Google 400: Invalid attachment token/)
  await assert.rejects(G.gmailAttachmentRead('u1', { messageId: 'part:9', attachmentId: 'part:9' }, TOKEN), (e) => e.code === 'gmail_bad_id')
})

// the chat and the store as gmailFiles.js uses them, kept here
function place({ thread = 'th-1', turn = { conv: 'conv-1', handed: { paths: new Set(), hashes: new Set() } }, workspace = '/workspace/uploads/u/mail/r1/달빛상사 컨설팅 계약서.doc', how = 'turn' } = {}) {
  const st = { puts: [], posts: [], signed: [], cards: new Map(), workspaces: [] }
  const deps = {
    token: 'test-access-token',
    who: async () => (thread ? { threadId: thread, turn, how } : { threadId: null, turn: null, how: 'classic' }),
    thread: async () => ({ id: thread, kind: 'chat', user_id: USER.id }),
    had: async (t, key) => st.cards.get(`${t}:${key}`) || null,
    post: async (userId, t, content) => { const m = { id: `msg-${st.posts.length + 1}`, thread_id: t, content }; st.posts.push({ userId, t, content }); st.cards.set(`${t}:${content.private.key}`, m); return m },
    exists: async (key) => st.puts.some((p) => p.key === key),
    put: async (key, buf, type) => { st.puts.push({ key, size: buf.length, type }) },
    signed: async (key, s) => { st.signed.push({ key, s }); return `${config.supabaseUrl}/storage/v1/object/sign/${P.BUCKET}/${key}?token=t` },
    workspace: async (user, copy) => { st.workspaces.push(copy.name); return workspace },
  }
  return { st, deps, turn }
}

test('GA-05 gmail_attachment_save: 비공개 사본 · 이 채팅의 비공개 파일 카드(주소 없음, 한 번만) · 에이전트에게는 작업 폴더 경로 · 이번 턴은 그 파일을 결과물 카드로 만들지 않는다', async () => {
  fakeGmail()
  const { st, deps, turn } = place()
  const doc = (await G.gmailRead('u1', { id: 'm1' }, TOKEN)).attachments[0]
  const r = await GF.saveAttachment(USER, { messageId: 'm1', attachmentId: doc.attachmentId }, { conv: 'conv-1' }, deps)
  const sha = crypto.createHash('sha256').update(DOC).digest('hex')
  const key = P.gmailKey({ tenant: config.tenantId, userId: USER.id, messageId: 'm1', sha }, 'x.doc')
  assert.deepEqual(st.puts, [{ key, size: DOC.length, type: 'application/msword' }], '비공개 저장소에 한 번')
  assert.ok(key.startsWith(`gmail/${P.seg(config.tenantId)}/${USER.id}/m1-${sha.slice(0, 16)}/`))
  assert.equal(st.posts.length, 1)
  const c = st.posts[0].content
  assert.deepEqual([c.name, c.ext, c.size, c.private.key, c.url], ['달빛상사 컨설팅 계약서.doc', 'doc', DOC.length, key, undefined], '주소 없는 비공개 카드')
  assert.deepEqual(c.gmailAtt, { messageId: 'm1', name: '달빛상사 컨설팅 계약서.doc', mimeType: 'application/msword', subject: SUBJECT, from: '한도윤 <doyun.han@example.test>' })
  assert.deepEqual([c.conv, c.context], ['conv-1', { conversationId: 'conv-1', action: 'aside' }], '턴의 맥락에 함께')
  assert.deepEqual([r.saved, r.file, r.card, r.path, r.url], [true, '달빛상사 컨설팅 계약서.doc', true, '/workspace/uploads/u/mail/r1/달빛상사 컨설팅 계약서.doc', undefined])
  assert.match(r.note, /drive_upload · folder_put · browser_task 에는 file\(s\) 로 이 이름을/)
  assert.ok(turn.handed.hashes.has(sha) && turn.handed.paths.has(r.path), '이번 턴이 넘겨받은 파일 — 끝에 공개 카드로 만들지 않는다')
  // the same file again: the same card
  await GF.saveAttachment(USER, { messageId: 'm1', attachmentId: doc.attachmentId }, { conv: 'conv-1' }, deps)
  assert.equal(st.posts.length, 1, '카드는 하나')
  assert.equal(st.puts.length, 1, '사본도 하나')
})

test('GA-06 작업 폴더가 이 서버에 없으면 비공개 주소(30분) · Lite 채팅이 아닌 대화면 카드 없이 에이전트에게만 · 너무 큰 첨부는 받지 않는다 · 실행되는 형식은 바이트로', async () => {
  const listed = async () => (await G.gmailRead('u1', { id: 'm1' }, TOKEN)).attachments
  fakeGmail()
  const a = place({ workspace: null })
  a.deps.workspace = async () => null
  const r = await GF.saveAttachment(USER, { messageId: 'm1', attachmentId: (await listed())[0].attachmentId }, { conv: 'conv-1' }, a.deps)
  assert.equal(r.path, undefined)
  assert.ok(P.isSignedUrl(r.url), '서명한 비공개 주소')
  assert.equal(r.expires_in_minutes, 30)
  assert.deepEqual(a.st.signed.map((x) => x.s), [30 * 60])
  fakeGmail()
  const b = place({ thread: null })
  const r2 = await GF.saveAttachment(USER, { messageId: 'm1', attachmentId: (await listed())[1].attachmentId }, { conv: 'pgpt-classic' }, b.deps)
  assert.deepEqual([r2.card, b.st.posts.length], [false, 0])
  assert.match(r2.note, /파일 카드를 올릴 곳이 없어/)
  const cap = G.DRIVE_READ.maxBytes
  G.DRIVE_READ.maxBytes = 1000
  try {
    const calls = fakeGmail()
    const c = place()
    const id = (await listed())[0].attachmentId
    await assert.rejects(GF.saveAttachment(USER, { messageId: 'm1', attachmentId: id }, {}, c.deps), (e) => e.code === 'gmail_too_big')
    assert.deepEqual([c.st.puts.length, c.st.posts.length], [0, 0])
    assert.ok(calls.filter(isAttGet).length <= 1)
  } finally { G.DRIVE_READ.maxBytes = cap }
  // (review 12-03) a type a browser runs, as the sender wrote it (a page, an SVG): kept and served as plain bytes; the card keeps the sender's
  fakeGmail({ bytes: { 1: Buffer.from('PNG'), 2: Buffer.from('<html><script>alert(1)</script></html>'), 3: XLS, 5: Buffer.from('PNG') } })
  const h = place()
  const page = (await listed())[0]
  await GF.saveAttachment(USER, { messageId: 'm1', attachmentId: page.attachmentId }, {}, h.deps)
  assert.equal(h.st.puts[0].type, 'application/msword', '메일이 말한 형식이 안전하면 그대로')
  for (const t of ['text/html', 'image/svg+xml', 'application/xhtml+xml', 'text/javascript', 'multipart/related', 'text/html; charset=utf-8', '']) {
    assert.equal(GF.servedType(t), 'application/octet-stream', t)
  }
  for (const t of ['application/pdf', 'application/msword', 'image/png', 'text/plain']) assert.equal(GF.servedType(t), t)
  // a mail that says its attachment is HTML
  const html = place()
  html.deps.bytes = async () => ({ message: { messageId: 'm1', subject: SUBJECT, from: '' }, meta: { attachmentId: 'x', name: '안내.html', mimeType: 'text/html', size: 40 }, buf: Buffer.from('<html><script>alert(1)</script></html>') })
  await GF.saveAttachment(USER, { messageId: 'm1', attachmentId: 'x' }, {}, html.deps)
  assert.equal(html.st.puts[0].type, 'application/octet-stream')
  assert.deepEqual([html.st.posts[0].content.type, html.st.posts[0].content.gmailAtt.mimeType], ['application/octet-stream', 'text/html'])
  // a mail's file name is one plain name
  assert.equal(GF.fileName('../../etc/pass\nwd.doc', DOC), '.._.._etc_pass_wd.doc')
  assert.equal(GF.fileName('', DOC), 'attachment.doc')
})

test('GA-07 이음오피스에서 고친 사본은 그 카드의 사본 옆(이 사람의 gmail/ 아래)에 있을 때만 받는다', async () => {
  const sha = crypto.createHash('sha256').update(DOC).digest('hex')
  const key = P.gmailKey({ tenant: config.tenantId, userId: USER.id, messageId: 'm1', sha }, 'x.doc')
  const card = { id: 'msg-1', content: { name: '달빛상사 컨설팅 계약서.doc', private: { key }, gmailAtt: { messageId: 'm1' } } }
  const url = (k) => `${config.supabaseUrl}/storage/v1/object/public/${P.BUCKET}/${k}`
  const other = P.gmailKey({ tenant: config.tenantId, userId: '11111111-2222-4333-8444-555555555555', messageId: 'm1', sha }, 'x.doc')
  for (const k of [`${P.dirOf(other)}/edited-x_1.doc`, `${P.dirOf(key)}/sub/edited-x_1.doc`, `${P.dirOf(key)}/attachment.doc`]) {
    await assert.rejects(savePrivateCard(USER, card, { url: url(k) }), (e) => e.status === 400, k)
  }
  // a card that names no Gmail mail is held to the mail cards' prefix
  await assert.rejects(savePrivateCard(USER, { id: 'm', content: { private: { key } } }, { url: url(`${P.dirOf(key)}/edited-x_1.doc`) }), (e) => e.status === 400)
})

test('GA-08 도구 목록과 설명: 첨부 읽기 · 받기가 있고, Gmail · Drive 는 브라우저 작업으로 열 수 없다고 말한다 · drive_search 결과도', async () => {
  const tool = (n) => connector.tools.find((t) => t.name === n)
  assert.ok(tool('gmail_attachment_read') && tool('gmail_attachment_save'))
  assert.deepEqual(Object.keys(tool('gmail_attachment_read').input).sort(), ['attachmentId', 'messageId'])
  assert.match(tool('gmail_read').description, /attachments: attachmentId, name, mimeType, size/)
  for (const n of ['gmail_read', 'drive_search']) assert.match(tool(n).description, /browser task \(browser_task\) is not signed in to this person's Google/, n)
  assert.match(tool('gmail_attachment_read').description, /old Word 97-2003 \.doc, Excel \.xls and PowerPoint \.ppt/)
  assert.match(tool('drive_read').description, /the old \.ppt, \.doc and \.xls/)
  assert.match(tool('gmail_attachment_save').description, /private file card/)
  // reading an attachment needs no other scope than reading the mail (gmail.readonly, asked for at connect — lib/mail.js GOOGLE_SCOPES)
  assert.equal(connector.scopes.gmail_attachment_read, undefined)
  assert.equal(connector.scopes.gmail_read, undefined)
  globalThis.fetch = async (input) => {
    const u = new URL(String(input))
    if (u.pathname === '/drive/v3/files') return Response.json({ files: [{ id: 'd1', name: '달빛상사 계약서.doc', mimeType: 'application/msword' }] })
    return Response.json({ name: 'x' })
  }
  const found = await G.driveSearch('u1', { query: '달빛상사 계약서' }, TOKEN)
  assert.match(found.note, /drive_read\(fileId\)로 읽어요/)
  assert.match(found.note, /브라우저 작업\(browser_task\)은 이 사람의 Google 에 로그인되어 있지 않아/)
})

test('GA-09 받은 첨부의 비공개 사본은 그 사람의 것 — 받아쓰기 도구(transcribe_audio)도 읽고, 다른 사람의 gmail/ 사본은 읽지 않는다', async () => {
  const { ownObject } = await import('../lib/speechFile.js')
  const sha = crypto.createHash('sha256').update(DOC).digest('hex')
  const mine = P.gmailKey({ tenant: config.tenantId, userId: USER.id, messageId: 'm1', sha }, 'call.m4a')
  const theirs = P.gmailKey({ tenant: config.tenantId, userId: '11111111-2222-4333-8444-555555555555', messageId: 'm1', sha }, 'call.m4a')
  assert.equal(ownObject(USER, { bucket: P.BUCKET, key: mine }), true)
  assert.equal(ownObject(USER, { bucket: P.BUCKET, key: theirs }), false)
  assert.equal(ownObject(USER, { bucket: 'files', key: mine }), false, '공개 버킷의 같은 경로는 아니다')
})

test('GA-10 여럿이 쓰는 프로젝트(남의 방)에서 받은 첨부는 그 방이 아니라 이 사람의 채팅에 — 카드는 그 사람의 것(private.owner) · privateOwnerOf', async () => {
  fakeGmail()
  const { st, deps } = place({ thread: 'room-of-owner' })
  deps.thread = async () => ({ id: 'room-of-owner', kind: 'project', member: true })
  deps.main = async () => ({ id: 'main-of-member' })
  const doc = (await G.gmailRead('u1', { id: 'm1' }, TOKEN)).attachments[0]
  const r = await GF.saveAttachment(USER, { messageId: 'm1', attachmentId: doc.attachmentId }, { conv: 'conv-1' }, deps)
  assert.equal(st.posts.length, 1)
  assert.equal(st.posts[0].t, 'main-of-member', '남이 주인인 방에는 올리지 않는다')
  const c = st.posts[0].content
  assert.equal(c.private.owner, USER.id)
  assert.equal(c.conv, undefined, '그 방의 대화로 묶지 않는다')
  assert.equal(r.card, true)
  assert.match(r.note, /이 사람의 채팅에만 올려 두었어요/)
  // whose a private card is: private.owner, else the person its key names; a shared folder's copy names no one
  assert.equal(P.privateOwnerOf(c), USER.id)
  assert.equal(P.privateOwnerOf({ private: { key: c.private.key } }), USER.id)
  assert.equal(P.privateOwnerOf({ private: { key: `browser/t/${USER.id}/11111111-2222-4333-8444-555555555555/page.pdf` } }), USER.id)
  assert.equal(P.privateOwnerOf({ private: { key: 'folders/t/11111111-2222-4333-8444-555555555555/abc.doc' } }), null)
  assert.equal(P.privateSeenBy({ private: { key: c.private.key } }, '11111111-2222-4333-8444-555555555555'), false)
  assert.equal(P.privateSeenBy({ private: { key: c.private.key } }, USER.id.toUpperCase()), true)
  assert.equal(P.privateSeenBy({ name: '공개 카드' }, 'anyone'), true)
  // a room this person can no longer reach (just taken out — or not read just now): their own chat too, never that room
  const gone = place({ thread: 'room-of-owner' })
  gone.deps.thread = async () => null
  gone.deps.main = async () => ({ id: 'main-of-member' })
  await GF.saveAttachment(USER, { messageId: 'm1', attachmentId: doc.attachmentId }, { conv: 'conv-1' }, gone.deps)
  assert.equal(gone.st.posts[0].t, 'main-of-member', '읽지 못한 방에도 올리지 않는다')
  // the owner's own room: as before, into that room
  const own = place()
  await GF.saveAttachment(USER, { messageId: 'm1', attachmentId: doc.attachmentId }, { conv: 'conv-1' }, own.deps)
  assert.equal(own.st.posts[0].t, 'th-1')
})
