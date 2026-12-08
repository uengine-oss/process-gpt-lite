// 열어 둔 문서에 반영 · 에이전트가 이음오피스로 직접 열기 (change open-doc-apply-in-office, 2026-12-07 휴대폰 녹화 두 편):
//   ① 「이음 오피스로 열어서 해」에 에이전트가 「… 「이음 오피스로 열기」를 선택해 여시면 됩니다」라고 사람에게 열라고 했다 — 중계 서버의 빈 도구
//      설명이 「채팅 카드에서 열어 달라고 하세요」였고, 대화의 파일을 편집기에 여는 도구가 없었다.
//   ② PDF 를 열어 둔 채 단가표 그림을 붙이고 반영하라고 하니 브라우저를 열었다 — 계획은 열린 문서를 몰랐고(「이음 오피스 PDF 편집 기능 확인」),
//      그림은 주소 글자로만 갔고, PDF 안내는 작업실에 없는 파일을 「작업실의 그 파일」이라 했다.
// 사용자의 덧붙인 말: 「서버 사이드에서 그냥 알아서 PDF 수정이 벌어지거나 그게 여의치 않다면 그 이음 오피스를 순간 열어서 알아서 편집을 해줘도 되지」.
//   OAP-U-01 PDF: office_open 이 대화의 그 파일을 사람 화면의 편집기에 열고(office.open), 고칠 길은 서버(작업실)의 새 판 — 주소 · PyMuPDF 방법 ·
//            같은 이름, 결과는 카드를 따로 만들지 않는다
//   OAP-U-02 워드: 편집기의 세션이 뜨기를 기다려 session_id 로 그 자리에서 — 화면이 이 대화를 보고 있지 않으면 열리지 않았다고 하고 새 판으로
//   OAP-U-03 찾는 것은 이 대화의 파일 카드만(이름 · card id 그대로): 여럿 · 없음 · 공유 폴더(folder_open) · 동료 공유 · 이번 턴 파일 ·
//            문서가 아닌 형식 · 남의 대화 · Process GPT 채팅방은 열지 않고 까닭을, 화면에는 아무것도 보내지 않는다
//   OAP-U-04 도구 설명: 빈 도구는 「열어 달라고」 하지 않고 office_open 을 가리킨다 · office_open 은 늘 있다 · 브라우저 작업 설명은 대화의 파일을
//            읽지 말라고 한다
//   OAP-U-05 문서가 있는 방(카드 · 이번 첨부)은 턴 처음부터 이음오피스 도구를 편다
//   OAP-U-06 앞단 계획(가짜 모델)이 열린 문서를 받는다 — 그 문서에 대한 일로, 브라우저 단계 없이
//   OAP-U-07 열린 PDF 안내: office_open 으로 주소를 받아 작업실에서 고치는 길 · PyMuPDF 방법 · 브라우저 금지(파워포인트에는 PDF 방법 없음)
//   OAP-U-08 첨부 그림은 모델이 보는 그림으로([InputData] images — deepagents 가 읽는 모양), 경로가 있는 것 · 모델이 못 읽는 형식은 빼고
//   OAP-U-09 같은 문서에 두 번째 반영(12-08 데모에서 찾음): 사람의 PDF 와 첫 새 판이 같은 이름이어도, 사람이 지금 열어 둔 판(턴의 openDoc
//            msgId)을 고른다 — 그 판의 주소 · 카드로 열고, 답에 어느 판인지 · 작업실 사본이 아닐 수 있다고 말한다. 열린 PDF 안내도 그 판의
//            card id 로 office_open 을 부르게 한다
//   OAP-U-10 그래도 모호하면(열린 문서 없음 · 다른 이름이 열림) 거절 글에 판마다 card id · 원본/새 판 N · 만든 때(서울) · 어디서 — 그 card id
//            로 다시 부르면 바로 열린다. 브라우저 작업의 「여럿」 목록에도 card id 와 때가 실린다
//   OAP-H-01 /mcp/office HTTP: 빈 목록은 office_live_status · office_open, office_open 은 X-Conversation-Id 의 대화로 열고(가짜 office-host 의
//            세션), 그 뒤 목록은 office-host 의 편집 도구 + office_open, 못 찾으면 오류, 토큰 없이는 unauthorized
// 데이터베이스 · 모델 · 브라우저 없이. 사람 · 회사 이름은 지어낸 것.
//   cd server && node --test test/officeOpen.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

// ---- a fake office-host MCP (POST /office/mcp): its catalog and one person's open documents ----
const { McpServer } = await import('@modelcontextprotocol/sdk/server/mcp.js')
const { StreamableHTTPServerTransport } = await import('@modelcontextprotocol/sdk/server/streamableHttp.js')
const { z } = await import('zod')
const express = (await import('express')).default
const hostSeen = []
let hostDocs = []
const host = express()
host.use(express.json())
host.post('/office/mcp', async (req, res) => {
  const s = new McpServer({ name: 'fake-office-host', version: '1.0.0' })
  const text = (o) => ({ content: [{ type: 'text', text: JSON.stringify(o) }] })
  s.registerTool('office_live_documents', { description: '열린 문서 목록', inputSchema: {} }, async () => { hostSeen.push({ auth: req.headers.authorization }); return text({ documents: hostDocs }) })
  s.registerTool('office_live_read', { description: '열린 문서 읽기', inputSchema: { session_id: z.string() } }, async () => text({}))
  s.registerTool('office_guide', { description: '연산 설명서', inputSchema: { format: z.string() } }, async () => text({}))
  s.registerTool('office_read_document', { description: '문서 읽기', inputSchema: { file_url: z.string() } }, async () => text({}))
  s.registerTool('office_apply_ops', { description: '문서 고치기(파일)', inputSchema: { file_url: z.string() } }, async () => text({}))
  const t = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true })
  res.on('close', () => { t.close(); s.close() })
  await s.connect(t)
  await t.handleRequest(req, res, req.body)
})
const hostSrv = await new Promise((ok) => { const x = host.listen(0, '127.0.0.1', () => ok(x)) })
process.env.PRO_OFFICE_HOST_URL = `http://127.0.0.1:${hostSrv.address().port}`

// (the workroom first, as the server loads them: craftLive.js and mcp/craft.js import each other through it)
await import('../lib/workroom.js')
const O = await import('../lib/officeOpen.js')
const BF = await import('../lib/browserFiles.js')
const { liveHint, openDocOf } = await import('../lib/craftLive.js')
const { documentFrom } = await import('../lib/office.js')
const TP = await import('../lib/turnPlan.js')
const { inputImages, IMAGES_MAX } = await import('../lib/attachments.js')
const { TASK_DESCRIPTION } = await import('../mcp/connectors/browser.js')
const OM = await import('../mcp/office.js')
const AGT = await import('../lib/agentTokens.js')

const me = { id: crypto.randomUUID(), email: 'oap@lite.example' }
const THREAD = crypto.randomUUID()
const card = (name, extra = {}) => { const id = crypto.randomUUID(); return { id: `card:${id}`, name, size: 2048, from: 'chat', src: { card: id, path: '', url: `https://storage.example/storage/v1/object/public/files/pgpt-pro/${me.id}/att/${id}.${name.split('.').pop()}`, key: '', ...extra }, kind: BF.kindOf(name) } }
const PDF = card('공문.pdf')
const DOCX = card('회의록.docx')
const PNG = card('image.png')
// the conversation's files as the real lookup reads them (lib/browserFiles.js namedFiles — by identity only)
const deps = (list, more = {}) => {
  const sent = []
  return {
    sent,
    resolveCaller: async () => ({ threadId: THREAD, turn: null, how: 'turn' }),
    namedFiles: (u, t, names, o) => BF.namedFiles(u, t, names, { ...o, list }),
    openCard: async (u, msgId) => { const c = list.find((x) => x.src.card === msgId); return { name: c.name, url: c.src.url } },
    emit: (userId, type, data) => sent.push({ userId, type, data }),
    presence: () => null,
    waitMs: 300,
    ...more,
  }
}

after(() => { hostSrv.close() })

test('OAP-U-01 PDF: 사람 화면의 편집기에 열고, 고칠 길은 서버(작업실)의 같은 이름 새 판 — 결과는 카드를 따로 만들지 않는다', async () => {
  let looks = 0
  const d = deps([PDF, DOCX, PNG], { presence: () => (++looks >= 2 ? { file: '공문.pdf' } : null), waitMs: 3000 })
  const out = await O.openRoomFile({ user: me, conv: 'conv-1', file: '공문.pdf' }, d)
  // the page that asked opens that card (src/stores/app.js openAsked) — only this person's events
  assert.deepEqual(d.sent, [{ userId: me.id, type: 'office.open', data: { threadId: THREAD, msgId: PDF.src.card, name: '공문.pdf' } }])
  assert.equal(out.opened, true)
  assert.equal(out.editor, 'pdf')
  assert.equal(out.edit, 'new_version')
  assert.equal(out.address, PDF.src.url)
  assert.equal(out.session_id, undefined)
  assert.match(out.next, /사람 화면의 이음오피스 PDF 편집기에 열었어요/)
  assert.match(out.next, /서버\(작업실\)에서 고쳐 같은 이름의 새 판으로 두세요/)
  assert.match(out.next, /office_open 에 '공문\.pdf' 을 주어 읽을 주소\(address\)를 받고/)
  assert.match(out.next, /PyMuPDF/)
  assert.match(out.next, /add_redact_annot 뒤 apply_redactions/)
  assert.match(out.next, /insert_htmlbox 에 <table>/)
  assert.match(out.next, /같은 이름\('공문\.pdf'\)으로 저장하세요/)
  assert.match(out.next, /「이 판으로 바꾸기」/)
  // never 「ask the person to open it」
  assert.doesNotMatch(out.next, /열어 달라고|여시면 됩니다/)
  // (no file_url · file_name: the turn makes no card of this answer — lib/office.js documentFrom)
  assert.equal(documentFrom(JSON.stringify(out)), null)
  // by its card id too ([이 방의 최근 결과물] gives it)
  const byId = await O.openRoomFile({ user: me, conv: 'conv-1', file: PDF.id }, deps([PDF, DOCX]))
  assert.equal(byId.file, '공문.pdf')
})

test('OAP-U-02 워드: 편집기 세션이 뜨면 session_id 로 그 자리에서 — 화면이 이 대화를 보고 있지 않으면 열리지 않았다고 하고 새 판으로', async () => {
  let asks = 0
  const d = deps([PDF, DOCX], { sessions: async () => (++asks >= 3 ? [{ session_id: 'other', file_name: '다른.docx', ready: true }, { session_id: 's-7', file_name: '회의록.docx', ready: true }] : []), waitMs: 5000 })
  const out = await O.openRoomFile({ user: me, conv: 'conv-1', file: '회의록.docx' }, d)
  assert.equal(out.opened, true)
  assert.equal(out.edit, 'live')
  assert.equal(out.session_id, 's-7')
  assert.match(out.next, /office_live_read/)
  assert.match(out.next, /office_live_save 를 부르지 마세요/)
  assert.ok(asks >= 3)
  // nobody's screen on this conversation: nothing shows, no session — said so, and the new version of the same file instead
  const away = await O.openRoomFile({ user: me, conv: 'conv-1', file: '회의록.docx' }, deps([DOCX], { sessions: async () => [] }))
  assert.equal(away.opened, false)
  assert.equal(away.session_id, undefined)
  assert.match(away.next, /사람의 화면이 지금 이 대화를 보고 있지 않아 편집기에 열리지 않았어요/)
  assert.match(away.next, /같은 이름의 새 판으로 고쳐 두세요/)
  // a read-only opening is no session to edit
  const ro = await O.openRoomFile({ user: me, conv: 'conv-1', file: '회의록.docx' }, deps([DOCX], { sessions: async () => [{ session_id: 's-ro', file_name: '회의록.docx', ready: true, read_only: true }] }))
  assert.equal(ro.session_id, undefined)
  // which formats are edited in place: the same as lib/craftLive.js liveEditable (a .txt is not)
  assert.deepEqual(['회의록.docx', '예산.xlsx', '공문.hwpx', '계획.md', 'memo.txt', '공문.pdf', '발표.pptx'].map(O.inPlace), [true, true, true, true, false, false, false])
})

test('OAP-U-03 이 대화의 파일 카드만 — 여럿 · 없음 · 공유 폴더 · 동료 공유 · 이번 턴 파일 · 문서 아닌 형식 · 남의 대화는 까닭과 함께, 화면에는 아무것도', async () => {
  const twin = card('공문.pdf')
  const folder = { id: 'folder:f1:공유/계약서.docx', name: '계약서.docx', size: 1, from: 'folder', src: { slug: 'f1', path: '공유/계약서.docx' }, kind: 'docx' }
  const share = { id: 'share:s1', name: '견적.xlsx', size: 1, from: 'share', src: { share: 's1' }, kind: 'xlsx' }
  const cases = [
    ['', deps([PDF]), /열 파일의 이름\(file\)을 주세요/],
    ['공문.pdf', deps([PDF, twin]), /'공문\.pdf' 파일이 여럿 있어요\(같은 이름의 판\): .*고칠 판의 card id\(card:…\)를 file 로 주어 다시 부르세요/],
    ['없는파일.pdf', deps([PDF]), /'없는파일\.pdf' 파일을 찾지 못했어요/],
    ['계약서.docx', deps([folder]), /공유 폴더의 파일이에요 — folder_open 에 그 폴더와 경로\(공유\/계약서\.docx\)/],
    ['견적.xlsx', deps([share]), /동료가 공유한 파일이라 여기서 열지 못해요/],
    ['image.png', deps([PNG]), /이음오피스로 여는 문서가 아니에요/],
    ['공문.pdf', deps([PDF], { resolveCaller: async () => ({ refused: true }) }), /이 사람의 대화가 아니에요/],
    ['공문.pdf', deps([PDF], { resolveCaller: async () => ({ threadId: null, how: 'classic' }) }), /편집기 패널이 없어요/],
    ['공문.pdf', deps([PDF], { openCard: async () => { throw new Error('이 파일은 받은 지 오래되어 저장소에서 지웠어요.') } }), /'공문\.pdf' 을 열지 못했어요: 이 파일은 받은 지 오래되어/],
  ]
  for (const [file, d, why] of cases) {
    await assert.rejects(O.openRoomFile({ user: me, conv: 'conv-1', file }, d), (e) => e instanceof O.OpenError && why.test(e.message), `${file}: ${why}`)
    assert.deepEqual(d.sent, [], `${file}: nothing goes to the screen`)
  }
  // a file this turn wrote: no card yet — it is in the workroom (lib/browserFiles.js turnFiles)
  const turn = { made: [{ path: '/workspace/.bpmn/r1/수정본.pdf', name: '수정본.pdf' }] }
  const d = deps([PDF], { resolveCaller: async () => ({ threadId: THREAD, turn, how: 'turn' }) })
  await assert.rejects(O.openRoomFile({ user: me, conv: 'conv-1', file: '수정본.pdf' }, d), /이번 턴에 작업실에 쓴 파일이라 아직 카드가 없어요 — 작업실의 그 파일을 고치세요/)
  // a private card (a mail's attachment): its short signed address, as the card opens (lib/fileCards.js) — never one of its own
  const priv = card('첨부.pdf', { url: '', private: 'chat/t/u/a.pdf' })
  const signed = 'https://storage.example/storage/v1/object/sign/private/chat/t/u/a.pdf?token=t'
  const out = await O.openRoomFile({ user: me, conv: 'conv-1', file: '첨부.pdf' }, deps([priv], { openCard: async () => ({ name: '첨부.pdf', url: signed }) }))
  assert.equal(out.address, signed)
})

test('OAP-U-04 도구 설명: 빈 도구는 열어 달라고 하지 않고 office_open 을 · office_open 은 늘 · 브라우저 작업은 대화의 파일을 열지 않는다', () => {
  assert.doesNotMatch(OM.idleTool.description, /열어 달라고 하세요/)
  assert.match(OM.idleTool.description, /사람에게 열어 달라고 하지 마세요 — 이 대화의 문서를 이음오피스로 다뤄야 하면 office_open 으로 직접 여세요/)
  assert.equal(OM.openTool.name, 'office_open')
  assert.deepEqual(OM.openTool.inputSchema.required, ['file'])
  assert.match(OM.openTool.description, /사람에게 열어 달라고 하지 말고 이 도구를 부르세요/)
  assert.match(OM.openTool.description, /PDF · 파워포인트 · HTML · 마인드맵은 address 의 파일을 작업실에서 고쳐 같은 이름의 새 판으로\(서버에서 고쳐요\)/)
  assert.match(OM.openTool.description, /브라우저\(browser_task\)나 공개 주소로 열지 마세요/)
  assert.match(TASK_DESCRIPTION(), /Not for reading or editing this conversation's own files/)
  assert.match(TASK_DESCRIPTION(), /an attached picture comes with the message for you to look at/)
  assert.match(TASK_DESCRIPTION(), /Never open their storage addresses in a browser task; name them in files only to upload them to a site/)
})

test('OAP-U-05 문서가 있는 방: 카드나 이번 첨부에 이음오피스 형식이 있으면 턴 처음부터 도구를 편다', async () => {
  const asked = []
  const q = (rows) => async (sql, args) => { asked.push(args); return rows }
  assert.equal(await O.roomHasOfficeDoc(THREAD, [{ name: '견적.xlsx' }], { q: q([]) }), true)
  assert.equal(asked.length, 0) // (an attachment says it: no query)
  assert.equal(await O.roomHasOfficeDoc(THREAD, [{ name: 'image.png' }], { q: q([{ name: 'image.png' }, { name: '공문.pdf' }]) }), true)
  assert.equal(await O.roomHasOfficeDoc(THREAD, [], { q: q([{ name: 'image.png' }, { name: 'clip.mp4' }]) }), false)
  assert.equal(await O.roomHasOfficeDoc(null, [], { q: q([{ name: '공문.pdf' }]) }), false)
  assert.equal(await O.roomHasOfficeDoc(THREAD, [], { q: async () => { throw new Error('db down') } }), false)
})

test('OAP-U-06 앞단 계획(가짜 모델)은 열린 문서를 받는다 — 그 문서에 대한 일로, 대화의 파일에 브라우저 단계 없이', async () => {
  const open = TP.openOf(openDocOf({ app: 'ieumoffice', file: '공문.pdf', editor: 'pdf' }), false)
  assert.deepEqual(open, { file: '공문.pdf', kind: 'PDF', inPlace: false })
  assert.deepEqual(TP.openOf(openDocOf({ app: 'ieumoffice', file: '회의록.docx', editor: 'docs' }), true), { file: '회의록.docx', kind: 'Word', inPlace: true })
  assert.equal(TP.openOf(null), null)
  let seen = null
  const fake = async ({ messages }) => { seen = messages; return { content: JSON.stringify({ understood: '열린 공문에 첨부한 단가표를 반영하려는 거예요.', steps: ['공문과 단가표 읽기', '공문에 단가표 반영', '새 판으로 저장'], tier: 'standard', certainty: 'sure' }) } }
  const plan = await TP.frontPlan({ text: '여기에 반영해 줘', files: [{ name: 'image.png' }], open, call: fake, front: 'fake-front', fast: '' })
  assert.equal(plan.steps.length, 3)
  const [sys, user] = seen
  assert.match(sys.content, /A document is open in the editor beside the chat: the message is about it unless it names something else/)
  assert.match(sys.content, /keep the changed file as a new version of the same file\) — not a check of what the editor can do, and no browser/)
  assert.match(sys.content, /Files of this chat \(attached to the message, or on its file cards\) are read where they are: never plan a browser or web step just to open or read them \(uploading one to a site the person named is still work on that site\)/)
  assert.match(user.content, /Open in the editor beside the chat: 공문\.pdf \(PDF, changed as a new version\)\n/)
  assert.match(user.content, /\(attached: image\.png\)/)
  // nothing open: no such line (the chat's files rule stays)
  const [sys2, user2] = TP.frontMessages({ text: '안녕', files: [] })
  assert.doesNotMatch(sys2.content, /A document is open/)
  assert.doesNotMatch(user2.content, /Open in the editor/)
  assert.match(sys2.content, /never plan a browser or web step/)
  // an in-place editor: the change in the open editor
  const [sys3] = TP.frontMessages({ text: '표 고쳐', open: { file: '회의록.docx', kind: 'Word', inPlace: true } })
  assert.match(sys3.content, /make the change in the open editor\)/)
})

test('OAP-U-07 열린 PDF 안내: office_open 으로 주소를 받아 작업실에서 고치는 길 · PyMuPDF 방법 · 브라우저 금지', () => {
  const pdf = liveHint(openDocOf({ app: 'ieumoffice', file: '공문.pdf', editor: 'pdf' }))
  assert.match(pdf, /이 형식은 열린 화면을 바로 고치는 도구가 없어요/)
  assert.match(pdf, /작업실에 '공문\.pdf' 이 없으면 office_open 에 '공문\.pdf' 을 주어 읽을 주소\(address\)를 받고, 그 주소에서 작업실로 내려받아/)
  assert.match(pdf, /PDF 는 PyMuPDF/)
  assert.match(pdf, /insert_image/)
  assert.match(pdf, /get_pixmap/)
  assert.match(pdf, /같은 이름\('공문\.pdf'\)으로 저장하세요/)
  assert.match(pdf, /office_read_document — file_url 은 office_open 의 address/)
  assert.match(pdf, /이 문서와 이 대화의 파일 · 첨부는 브라우저\(browser_task\)로 열지 마세요/)
  // a slide deck: the same way to the file, no PDF methods
  const ppt = liveHint(openDocOf({ app: 'ieumoffice', file: '발표.pptx', editor: 'slides' }))
  assert.match(ppt, /office_open 에 '발표\.pptx'/)
  assert.doesNotMatch(ppt, /PyMuPDF/)
  // an editor it edits in place: the browser line too, and no new-version way
  const docx = liveHint(openDocOf({ app: 'ieumoffice', file: '회의록.docx', editor: 'docs' }))
  assert.match(docx, /브라우저\(browser_task\)로 열지 마세요/)
  assert.doesNotMatch(docx, /PyMuPDF|office_open 에/)
})

test('OAP-U-08 첨부 그림은 모델이 보는 그림으로([InputData] images) — 경로가 있는 것 · 모델이 못 읽는 형식은 빼고', () => {
  const url = (n) => `https://storage.example/storage/v1/object/public/files/pgpt-pro/u/att/${n}`
  const block = inputImages([
    { name: 'image.png', type: 'image/png', url: url('a.png') },
    { name: '사진.jpg', type: 'image/jpeg', url: url('b.jpg') },
    { name: '공문.pdf', type: 'application/pdf', url: url('c.pdf') },
    { name: 'fax.tif', type: 'image/tiff', url: url('d.tif') },
    { name: 'local.png', type: 'image/png', url: url('e.png'), path: '/workspace/uploads/u/x/local.png' },
    { name: 'nourl.png', type: 'image/png', url: '' },
  ])
  assert.ok(block.startsWith('\n\n[InputData]\n'))
  // the shape deepagents reads (core/chat/input_images.py: the block runs to the next line that starts with 「[」 or to the end)
  const m = /\[InputData\]\s*\n([\s\S]+?)(?=\n\[|$)/.exec(`요청 글${block}`)
  assert.deepEqual(JSON.parse(m[1]), { images: [url('a.png'), url('b.jpg')] })
  assert.equal(inputImages([]), '')
  assert.equal(inputImages([{ name: '공문.pdf', type: 'application/pdf', url: url('c.pdf') }]), '')
  const many = Array.from({ length: IMAGES_MAX + 3 }, (_, i) => ({ name: `${i}.png`, type: 'image/png', url: url(`${i}.png`) }))
  assert.equal(JSON.parse(/\n(\{.*\})$/.exec(inputImages(many))[1]).images.length, IMAGES_MAX)
})

// ---- 12-08: the same document applied a second time — the person's PDF and the AI's new versions share the name ----
const versionsList = () => {
  const ORIG = { ...card('납품 확인서.pdf'), at: '2026-12-08T03:20:00.000Z' }
  const V1 = { ...card('납품 확인서.pdf'), from: 'artifact', at: '2026-12-08T03:21:30.000Z' }
  const V2 = { ...card('납품 확인서.pdf'), from: 'artifact', at: '2026-12-08T03:24:05.000Z' }
  // (newest first, as lib/browserFiles.js fileCandidates reads the cards)
  return { ORIG, V1, V2, list: [V2, V1, ORIG, DOCX] }
}

test('OAP-U-09 같은 문서에 두 번째 반영: 같은 이름이 여럿이어도 사람이 지금 열어 둔 판을 연다 — 어느 판인지 말하고, 안내도 그 판의 card id 로', async () => {
  const { ORIG, V1, V2, list } = versionsList()
  // the person switched the editor to the first new version (「이 판으로 바꾸기」 — its card is the open document's msgId) and said 「이대로 반영해 줘」
  const turn = { openDoc: { file: '납품 확인서.pdf', msgId: V1.src.card } }
  const d = deps(list, { resolveCaller: async () => ({ threadId: THREAD, turn, how: 'turn' }), presence: () => ({ file: '납품 확인서.pdf' }) })
  const out = await O.openRoomFile({ user: me, conv: 'conv-2', file: '납품 확인서.pdf' }, d)
  assert.equal(out.address, V1.src.url)
  assert.equal(out.card, V1.id)
  assert.equal(out.version, '새 판 1')
  assert.deepEqual(d.sent, [{ userId: me.id, type: 'office.open', data: { threadId: THREAD, msgId: V1.src.card, name: '납품 확인서.pdf' } }])
  assert.match(out.next, new RegExp(`^같은 이름의 판이 3개라 사람이 지금 열어 둔 판\\(새 판 1 · ${V1.id}\\)을 열었어요 — 이 판의 address 로 고치세요\\(작업실의 같은 이름 파일은 이 판이 아닐 수 있어요\\)`))
  assert.match(out.next, /서버\(작업실\)에서 고쳐 같은 이름의 새 판으로 두세요/)
  // the original still open: that one (「이대로」 is about what is on the screen)
  const onOrig = await O.openRoomFile({ user: me, conv: 'conv-2', file: '납품 확인서.pdf' }, deps(list, { resolveCaller: async () => ({ threadId: THREAD, turn: { openDoc: { file: '납품 확인서.pdf', msgId: ORIG.src.card } }, how: 'turn' }) }))
  assert.deepEqual([onOrig.address, onOrig.version], [ORIG.src.url, '원본'])
  // by its card id the version is found directly — no choosing, no version words
  const byCard = await O.openRoomFile({ user: me, conv: 'conv-2', file: V2.id }, deps(list))
  assert.deepEqual([byCard.address, byCard.version, byCard.card], [V2.src.url, undefined, undefined])
  assert.doesNotMatch(byCard.next, /같은 이름의 판이/)
  // the open-PDF hint: the version on the screen by its card id, not the workroom copy of that name
  const hint = liveHint(openDocOf({ app: 'ieumoffice', file: '납품 확인서.pdf', editor: 'pdf', msgId: V1.src.card }))
  assert.match(hint, new RegExp(`사람이 지금 열어 둔 판은 ${V1.id} 예요 — 같은 이름의 판이 여럿일 수 있으니 작업실의 '납품 확인서\\.pdf' 대신 office_open 에 '${V1.id}' 를 주어 그 판의 읽을 주소\\(address\\)를 받고`))
  assert.doesNotMatch(hint, /작업실에 '납품 확인서\.pdf' 이 없으면/)
  assert.match(hint, /PyMuPDF/)
  // 「이대로 반영해 줘」 again and again: seven versions (the lookup lists the newest five) — the open one, older than those five, still found
  // by its card, and its number is that of the whole row
  const many = Array.from({ length: 7 }, (_, i) => ({ ...card('납품 확인서.pdf'), ...(i ? { from: 'artifact' } : {}), at: `2026-12-08T04:0${i}:00.000Z` }))
  const manyList = [...many].reverse()
  const old = await O.openRoomFile({ user: me, conv: 'conv-2', file: '납품 확인서.pdf' },
    deps(manyList, { resolveCaller: async () => ({ threadId: THREAD, turn: { openDoc: { file: '납품 확인서.pdf', msgId: many[1].src.card } }, how: 'turn' }) }))
  assert.deepEqual([old.address, old.card, old.version], [many[1].src.url, many[1].id, undefined])
  assert.match(old.next, new RegExp(`^같은 이름의 판이 7개라 사람이 지금 열어 둔 판\\(${many[1].id}\\)을 열었어요`))
  const newest = await O.openRoomFile({ user: me, conv: 'conv-2', file: '납품 확인서.pdf' },
    deps(manyList, { resolveCaller: async () => ({ threadId: THREAD, turn: { openDoc: { file: '납품 확인서.pdf', msgId: many[6].src.card } }, how: 'turn' }) }))
  assert.deepEqual([newest.address, newest.version], [many[6].src.url, '새 판 6'])
})

test('OAP-U-10 그래도 모호하면 판마다 card id · 원본/새 판 N · 만든 때 · 어디서 — 그 card id 로 다시 부르면 열린다', async () => {
  const { ORIG, V1, V2, list } = versionsList()
  // no open document on the turn (a scheduled run, or the editor closed) — and an open document of another name: neither picks
  for (const turn of [null, { openDoc: { file: '회의록.docx', msgId: DOCX.src.card } }]) {
    const d = deps(list, { resolveCaller: async () => ({ threadId: THREAD, turn, how: 'turn' }) })
    let msg = ''
    await assert.rejects(O.openRoomFile({ user: me, conv: 'conv-2', file: '납품 확인서.pdf' }, d), (e) => { msg = e.message; return e instanceof O.OpenError })
    assert.deepEqual(d.sent, [], 'nothing goes to the screen')
    // oldest first, each with its card id, its version, when it came (Seoul) and where from
    assert.match(msg, /^이 대화에 '납품 확인서\.pdf' 파일이 여럿 있어요\(같은 이름의 판\): /)
    const at = (c) => msg.indexOf(c.id)
    assert.ok(at(ORIG) > 0 && at(ORIG) < at(V1) && at(V1) < at(V2), msg)
    assert.ok(msg.includes(`${ORIG.id} · 원본 · 12-08 12:20 · posted in the chat`), msg)
    assert.ok(msg.includes(`${V1.id} · 새 판 1 · 12-08 12:21 · made by the AI in this room`), msg)
    assert.ok(msg.includes(`${V2.id} · 새 판 2 · 12-08 12:24 · made by the AI in this room`), msg)
    assert.match(msg, /고칠 판의 card id\(card:…\)를 file 로 주어 다시 부르세요 — 사람이 다른 판을 말하지 않았으면 가장 최근 판이에요/)
    // the agent calls again with one of them: it opens
    const again = await O.openRoomFile({ user: me, conv: 'conv-2', file: V2.id }, deps(list, { resolveCaller: async () => ({ threadId: THREAD, turn, how: 'turn' }) }))
    assert.equal(again.address, V2.src.url)
  }
  // the helpers: versions oldest first (no time → last, no version word), Seoul time
  assert.deepEqual(O.versionsOf([{ card: 'b', at: '2026-12-08T03:21:30Z' }, { path: '/workspace/x.pdf' }, { card: 'a', at: '2026-12-08T03:20:00Z' }]).map((o) => [o.card || o.path, o.version]),
    [['a', '원본'], ['b', '새 판 1'], ['/workspace/x.pdf', null]])
  assert.equal(O.whenText('2026-12-07T15:05:00Z'), '12-08 00:05')
  assert.equal(O.whenText('not a time'), '')
  // the browser task's 「several files」 list carries each card's id and time too (lib/browserFiles.js namedFiles)
  const named = await BF.namedFiles(me, THREAD, ['납품 확인서.pdf'], { list })
  assert.deepEqual(named.ambiguous[0].options.map((o) => [o.card, o.at]), [[V2.id, V2.at], [V1.id, V1.at], [ORIG.id, ORIG.at]])
  assert.equal(named.ambiguous[0].cards, 3)
  // past the five listed (the newest), the numbers stay those of the whole row: seven cards → 새 판 2 … 새 판 6, no 원본 among them
  const seven = Array.from({ length: 7 }, (_, i) => ({ ...card('납품 확인서.pdf'), at: `2026-12-08T04:0${i}:00.000Z` })).reverse()
  const many = await BF.namedFiles(me, THREAD, ['납품 확인서.pdf'], { list: seven })
  assert.deepEqual(O.versionsOf(many.ambiguous[0].options, many.ambiguous[0].cards).map((o) => o.version), ['새 판 2', '새 판 3', '새 판 4', '새 판 5', '새 판 6'])
  let msg = ''
  await assert.rejects(O.openRoomFile({ user: me, conv: 'conv-2', file: '납품 확인서.pdf' }, deps(seven)), (e) => { msg = e.message; return true })
  assert.ok(msg.includes(`${seven[4].id} · 새 판 2 · `) && !msg.includes('원본'), msg)
})

// ---- the relay over HTTP, as deepagents calls it (the person's token, the agent's conversation) ----
test('OAP-H-01 /mcp/office: 빈 목록 · office_open(X-Conversation-Id 의 대화, 가짜 office-host 세션) · 그 뒤 목록 · 못 찾음 · 토큰 없음', async () => {
  const calls = []
  const list = [PDF, DOCX]
  const app = express()
  app.use(express.json())
  OM.mountOffice(app, {
    open: (args, relay) => { calls.push({ conv: args.conv, file: args.file, user: args.user.id }); return O.openRoomFile(args, { ...deps(list, { waitMs: 3000 }), sessions: relay.sessions }) },
  })
  const srv = await new Promise((ok) => { const x = app.listen(0, '127.0.0.1', () => ok(x)) })
  try {
    const URL_ = `http://127.0.0.1:${srv.address().port}/mcp/office`
    let id = 0
    const rpc = async (method, params, jwt, conv) => {
      const r = await fetch(URL_, { method: 'POST', headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...(jwt ? { authorization: `Bearer ${jwt}` } : {}), ...(conv ? { 'x-conversation-id': conv } : {}) },
        body: JSON.stringify({ jsonrpc: '2.0', id: ++id, method, params }) })
      const body = await r.text()
      try { return { status: r.status, ...JSON.parse(body) } } catch { return { status: r.status, ...JSON.parse(/^data: (.*)$/m.exec(body)[1]) } }
    }
    const u = { id: crypto.randomUUID(), email: 'oap-h@lite.example' }
    const jwt = `test-run-token-${crypto.randomUUID()}`
    AGT.hand(jwt, { user: u, authUser: u, alive: () => true })
    // nothing open, no turn in a room with a document: the status tool and office_open
    const idle = await rpc('tools/list', {}, jwt)
    assert.deepEqual(idle.result.tools.map((t) => t.name), ['office_live_status', 'office_open'])
    // the agent opens the room's Word file: the session office-host lists for this person
    hostDocs = [{ session_id: 'sess-42', editor: 'docs', file_name: '회의록.docx', file_url: DOCX.src.url, read_only: false, ready: true }]
    const r = await rpc('tools/call', { name: 'office_open', arguments: { file: '회의록.docx' } }, jwt, 'conv-oap-h')
    assert.equal(r.result.isError, undefined, JSON.stringify(r.result))
    const out = JSON.parse(r.result.content[0].text)
    assert.deepEqual([out.opened, out.edit, out.session_id, out.file], [true, 'live', 'sess-42', '회의록.docx'])
    assert.deepEqual(calls, [{ conv: 'conv-oap-h', file: '회의록.docx', user: u.id }])
    assert.equal(hostSeen.at(-1).auth, `Bearer ${jwt}`)
    // from now on the office tools — office-host's editing ones (not office_apply_ops: documents are made elsewhere) and office_open
    const after1 = (await rpc('tools/list', {}, jwt)).result.tools.map((t) => t.name)
    assert.deepEqual(after1.sort(), ['office_guide', 'office_live_documents', 'office_live_read', 'office_open', 'office_read_document'])
    // a name the conversation has no file of: an error with words for the agent
    const miss = await rpc('tools/call', { name: 'office_open', arguments: { file: '없는.pdf' } }, jwt, 'conv-oap-h')
    assert.equal(miss.result.isError, true)
    assert.match(miss.result.content[0].text, /'없는\.pdf' 파일을 찾지 못했어요/)
    // no token: unauthorized, nothing opened
    const none = await rpc('tools/call', { name: 'office_open', arguments: { file: '공문.pdf' } }, null, 'conv-oap-h')
    assert.equal(none.result.isError, true)
    assert.match(none.result.content[0].text, /unauthorized/)
    assert.equal(calls.length, 2)
  } finally { srv.close() }
})
