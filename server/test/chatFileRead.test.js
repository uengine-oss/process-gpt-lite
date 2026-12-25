// 2026-12-07 운영 기록(휴대폰): 공문 PDF 와 단가표 그림(image.png)을 올려 단가를 맞춰 달라고 했는데 그 턴은 모델 쪽 오류로 끝났다. 다시 보낸 요청은
// 「↳ 새 주제」로 갔고, 에이전트는 「[이 방의 최근 결과물]」에서 두 카드를 보고도 「지정된 업로드 경로에서 파일 내용이 열리지 않습니다」라고 답했다.
// 원인: 에이전트가 따로 도는 곳(운영)에서는 첨부가 에이전트 작업 공간(/workspace/uploads)에 놓이지 않는데, 파일 위치 규칙은 그곳을 가리켰고,
// 다른 대화로 간 턴에는 그 파일을 읽을 길이 없었다. 모델 · DB 없이 (lib/chatFileRead.js · lib/provenance.js workspaceHint · mcp/folders.js):
//   CR-U-01 재현: 앞 턴의 첨부(그림 · PDF)를 다른 대화(새 주제)로 간 턴이 이름으로 읽는다 — 서버가 보관한 사본을 저장 키로, 주소를 가져오지 않는다
//   CR-U-02 「[이 방의 최근 결과물]」의 card 로도 같은 파일 하나를 읽는다
//   CR-U-03 없는 이름은 found: false(다시 올려 달라고 할 때), 같은 이름이 둘이면 고를 후보
//   CR-U-04 남의 대화는 읽지 않는다 · 루틴처럼 사람이 지켜보지 않는 실행도 자기 방의 파일은 읽는다(읽기만 — 폴더에 넣기는 그대로 거절)
//   CR-U-05 녹음 · 영상은 transcribe_audio 에 줄 값만, 너무 큰 그림은 모델에 보내지 않는다, 사본을 못 읽으면 그렇다고 말한다
//   CR-U-06 다른 방의 작업 폴더 경로는 이 대화의 파일이 아니다
//   CR-U-07 파일 위치 규칙: 첨부가 작업 공간에 놓이지 않는 곳에서는 /workspace/uploads 를 가리키지 않고 chat_file_read 를 말한다(도구가 없으면 말하지 않는다)
//   CR-U-08 도구 서버: chat_file_read 가 pgpt-folders 에 있고, 이름 없이 부르면 잘못 부른 것으로 돌려준다
//   CR-U-09 그림으로 된 PDF(글이 거의 없음)는 쪽을 그림으로 읽어 쪽마다 글로 — pages · why 가 그대로 가고, 글이 있는 PDF 는 그대로 글(2026-12-12 agent-ocr-transcribe)
//   CR-U-10 지식(folder_read)의 그림 PDF: 쪽 글, 없는 쪽은 까닭을 그대로, 못 읽으면(일거리 실패 · 테이블 없음) 글 없음과 view_pages 안내, pages 는 전체 쪽 수
//   cd server && NODE_PATH=<node_modules with word-extractor> node --test test/chatFileRead.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

process.env.PRO_CONTEXT_ROUTER_URL = ''
const CR = await import('../lib/chatFileRead.js')
const CF = await import('../lib/chatFolders.js')
const BF = await import('../lib/browserFiles.js')
const { workspaceHint } = await import('../lib/provenance.js')

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pgpt-chatfile-test-'))
after(() => fs.rmSync(tmp, { recursive: true, force: true }))

const ME = { id: '11111111-1111-4111-8111-111111111111', email: 'reviewer@example.test' }
const THREAD = 'thread-1'
const PUB = 'https://supa.example.test/storage/v1/object/public/files/'
const PNG = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64, 1)])
const PDF = Buffer.from('%PDF-1.7\n공문 본문\n')
const WAV = Buffer.concat([Buffer.from('RIFF'), Buffer.alloc(4), Buffer.from('WAVEfmt '), Buffer.alloc(64)])
const cardOf = (id, name, ext, extra = {}) => ({ id: `card:${id}`, name, size: 0, from: 'chat', kind: ext,
  src: { card: id, path: '', url: `${PUB}pgpt-pro/${ME.id}/att/${id}.${ext}`, key: '' }, ...extra })
const IMG_CARD = cardOf('aaaaaaaa-0000-4000-8000-000000000001', 'image.png', 'png')
const PDF_CARD = cardOf('aaaaaaaa-0000-4000-8000-000000000002', '공문(수신처 가림).pdf', 'pdf')

// the room's lookups as a test gives them: the person's thread for the conversation the call names, the real lookup by name over these
// cards, and a store that hands back the bytes kept for each card's storage key (never an address fetched)
function deps({ cards = [IMG_CARD, PDF_CARD], bytes = {}, who, look, copyFails = false } = {}) {
  const seen = { copies: [], looks: [], attended: 0 }
  const d = {
    who: async (userId, conv) => (who ? who(userId, conv) : { threadId: THREAD, turn: { agent: true, threadId: THREAD, conv }, how: 'turn' }),
    live: async () => null,
    attended: async () => { seen.attended++; return false },
    thread: async () => ({ conversation_id: 'conv-first' }),
    list: async () => cards,
    copy: async (f) => {
      seen.copies.push(f)
      if (copyFails) throw new Error('the attached file has no stored copy to give the page')
      const key = decodeURIComponent(String(f.url).slice(PUB.length))
      const file = path.join(tmp, `${seen.copies.length}-${path.basename(f.name)}`)
      fs.writeFileSync(file, bytes[key] ?? Buffer.alloc(0))
      return { file, done: async () => { fs.rmSync(file, { force: true }) } }
    },
    extract: async (name, buf) => ({ text: buf.toString('utf8').replace(/^%PDF-1\.7\n/, '') }),
    look: async (buf, type, why) => { seen.looks.push({ type, why, n: buf.length }); return look ? look(buf) : '| 등급 | 일 단가 |\n|---|---|\n| 특급 | 000,000 |\n단가표 그림' },
    // (a picture PDF's pages are a work pod's job — lib/pdfPageJobs.js; not in these unit tests: the old answer, CR-U-09 gives its own)
    pdfPages: async () => { throw new Error('no page reader here') },
  }
  return { d, seen }
}
const keyOf = (c) => decodeURIComponent(c.src.url.slice(PUB.length))
const BYTES = { [keyOf(IMG_CARD)]: PNG, [keyOf(PDF_CARD)]: PDF }

test('CR-U-01 재현: 앞 턴의 첨부를 다른 대화(새 주제)로 간 턴이 이름으로 읽는다 — 보관한 사본을 저장 키로', async () => {
  const { d, seen } = deps({ bytes: BYTES })
  // (the retried request went to a new topic's conversation: the call names that one, the files are cards of the same room)
  const img = await CR.readChatFile(ME, { name: 'image.png', why: '단가표의 IT 컨설턴트 단가' }, { conv: 'conv-new-topic' }, d)
  assert.equal(img.kind, 'image')
  assert.equal(img.name, 'image.png')
  assert.equal(img.card, IMG_CARD.src.card)
  assert.match(img.text, /\| 특급 \| 000,000 \|/, '그림에 보이는 표가 글로')
  assert.equal(img.read_by, 'model')
  assert.deepEqual(seen.looks.map((x) => x.type), ['image/png'], '그림은 그 바이트로 모델에')
  assert.match(seen.looks[0].why, /IT 컨설턴트/)
  const pdf = await CR.readChatFile(ME, { name: '공문(수신처 가림).pdf' }, { conv: 'conv-new-topic' }, d)
  assert.equal(pdf.kind, 'document')
  assert.match(pdf.text, /공문 본문/)
  // (both read by what the store keeps for the card — the copy is given the card's own place, the same as attach_file's)
  assert.equal(seen.copies.length, 2)
  assert.deepEqual(seen.copies.map((f) => f.cid), [`card:${IMG_CARD.src.card}`, `card:${PDF_CARD.src.card}`])
  assert.equal(seen.attended, 0, '읽기는 사람이 지금 지켜보는 답인지 묻지 않는다')
})

test('CR-U-02 「[이 방의 최근 결과물]」의 card 로도 같은 파일 하나를 읽는다', async () => {
  const { d } = deps({ bytes: BYTES })
  for (const name of [IMG_CARD.src.card, `card:${IMG_CARD.src.card}`]) {
    const r = await CR.readChatFile(ME, { name }, { conv: 'conv-x' }, d)
    assert.equal(r.name, 'image.png', name)
    assert.equal(r.kind, 'image')
  }
})

test('CR-U-03 없는 이름은 found: false, 같은 이름이 둘이면 고를 후보', async () => {
  const { d, seen } = deps({ bytes: BYTES })
  const none = await CR.readChatFile(ME, { name: '견적서.xlsx' }, { conv: 'c' }, d)
  assert.equal(none.found, false)
  assert.match(none.note, /다시 올려/)
  assert.equal(seen.copies.length, 0)
  const other = cardOf('aaaaaaaa-0000-4000-8000-000000000003', 'image.png', 'png')
  const two = deps({ cards: [IMG_CARD, other], bytes: { ...BYTES, [keyOf(other)]: PNG } })
  const amb = await CR.readChatFile(ME, { name: 'image.png' }, { conv: 'c' }, two.d)
  assert.equal(amb.found, false)
  assert.equal(amb.ambiguous, true)
  assert.equal(amb.options.length, 2)
  assert.deepEqual(amb.options.map((o) => o.card), [IMG_CARD.src.card, other.src.card], '다시 부를 card 가 후보마다')
  assert.equal(two.seen.copies.length, 0, '여럿이면 아무것도 읽지 않는다')
  const pick = await CR.readChatFile(ME, { name: amb.options[1].card }, { conv: 'c' }, two.d)
  assert.equal(pick.kind, 'image', 'card 로 하나를 골라 읽는다')
  assert.equal(pick.card, other.src.card)
  await assert.rejects(CR.readChatFile(ME, { name: '  ' }, { conv: 'c' }, d), (e) => e.code === 'chat_file_bad_call')
})

test('CR-U-04 남의 대화는 읽지 않는다 · 루틴의 실행도 자기 방의 파일은 읽는다(폴더에 넣기는 그대로 거절)', async () => {
  const other = deps({ bytes: BYTES, who: () => ({ refused: true }) })
  await assert.rejects(CR.readChatFile(ME, { name: 'image.png' }, { conv: 'someone-elses' }, other.d), (e) => e.code === 'folder_no_chat')
  assert.equal(other.seen.copies.length, 0)
  // a routine's run on the person's thread: nobody's own words being answered
  const run = deps({ bytes: BYTES, who: () => ({ threadId: THREAD, turn: null, how: 'run', why: 'a scheduled run' }) })
  const r = await CR.readChatFile(ME, { name: '공문(수신처 가림).pdf' }, { conv: 'conv-run' }, run.d)
  assert.equal(r.kind, 'document')
  await assert.rejects(CF.putFiles(ME, { files: ['공문(수신처 가림).pdf'], new_folder: '자료' }, { conv: 'conv-run' }, run.d), (e) => e.code === 'folder_not_asked')
})

test('CR-U-05 녹음은 transcribe_audio 에 줄 값만 · 큰 그림은 모델에 보내지 않음 · 사본을 못 읽으면 그렇다고', async () => {
  const REC = cardOf('aaaaaaaa-0000-4000-8000-000000000004', '통화.wav', 'wav')
  const big = cardOf('aaaaaaaa-0000-4000-8000-000000000005', 'scan.png', 'png')
  const { d, seen } = deps({ cards: [REC, big], bytes: { [keyOf(REC)]: WAV, [keyOf(big)]: Buffer.concat([PNG, Buffer.alloc(CR.READ_LIMITS.imageBytes)]) } })
  const rec = await CR.readChatFile(ME, { name: '통화.wav' }, { conv: 'c' }, d)
  assert.equal(rec.kind, 'speech')
  assert.equal(rec.file, REC.src.url, 'transcribe_audio 는 이 저장소 주소를 서버에서 키로 읽는다')
  assert.match(rec.note, /transcribe_audio/)
  const pic = await CR.readChatFile(ME, { name: 'scan.png' }, { conv: 'c' }, d)
  assert.equal(pic.too_big, true)
  assert.equal(seen.looks.length, 0, '모델에 보내지 않았다')
  const gone = deps({ bytes: BYTES, copyFails: true })
  const r = await CR.readChatFile(ME, { name: 'image.png' }, { conv: 'c' }, gone.d)
  assert.equal(r.unreadable, true)
  assert.match(r.note, /다시 올려/)
  // (the room's storage did not answer — change generated-report-handoff GRH-04b: read again in a moment, never 「attach it again」)
  const down = deps({ bytes: BYTES })
  down.d.copy = async () => { throw Object.assign(new Error('storage did not answer'), { status: 503 }) }
  const busy = await CR.readChatFile(ME, { name: 'image.png' }, { conv: 'c' }, down.d)
  assert.deepEqual([busy.unreadable, busy.retry], [true, true])
  assert.match(busy.note, /잠시 뒤 같은 파일을 다시 읽으세요/)
  assert.doesNotMatch(busy.note.replace('다시 올려 달라고 하지 마세요', ''), /다시 올려/)
  // (a model that does not answer: said so, nothing made up)
  const mute = deps({ bytes: BYTES, look: () => { throw new Error('502') } })
  const m = await CR.readChatFile(ME, { name: 'image.png' }, { conv: 'c' }, mute.d)
  assert.equal(m.unreadable, true)
  assert.equal(m.text, '')
})

test('CR-U-06 다른 방의 작업 폴더 경로는 이 대화의 파일이 아니다', async () => {
  const theirs = { id: 'turn:/workspace/.bpmn/other-room/x.md', name: 'x.md', from: 'artifact', kind: 'md', size: 0, src: { path: '/workspace/.bpmn/other-room/x.md' } }
  const { d, seen } = deps({ cards: [theirs], bytes: {} })
  const r = await CR.readChatFile(ME, { name: 'x.md' }, { conv: 'conv-mine' }, d)
  assert.equal(r.found, false)
  assert.equal(seen.copies.length, 0)
})

test('CR-U-07 파일 위치 규칙: 첨부가 작업 공간에 없는 곳에서는 /workspace/uploads 를 가리키지 않는다', () => {
  const pods = workspaceHint({ id: 'u-1' }, '12593ce0fd6d474482650bc294f7a3eb', { uploadsHere: false })
  assert.doesNotMatch(pods, /\/workspace\/uploads\/u-1\//, '운영: 없는 곳을 가리키지 않는다')
  assert.match(pods, /chat_file_read/)
  assert.match(pods, /\/workspace\/\.bpmn\/12593ce0fd6d474482650bc294f7a3eb\//)
  assert.match(pods, /다른 사람/)
  const local = workspaceHint({ id: 'u-1' }, '12593ce0fd6d474482650bc294f7a3eb', { uploadsHere: true })
  assert.match(local, /\/workspace\/uploads\/u-1\//, '로컬 · Docker: 첨부가 거기 있다')
  assert.match(local, /chat_file_read/)
  const noTool = workspaceHint({ id: 'u-1' }, 'c1', { uploadsHere: false, readTool: false })
  assert.doesNotMatch(noTool, /chat_file_read/, '도구가 닿지 않으면 그 이름을 말하지 않는다')
  assert.doesNotMatch(noTool, /\/workspace\/uploads\/u-1\//)
})

test('CR-U-08 도구 서버: chat_file_read 가 pgpt-folders 에 있고, 이름 없이 부르면 잘못 부른 것', async () => {
  const MCP = await import('../mcp/folders.js')
  await assert.rejects(MCP.callTool(ME, 'chat_file_read', {}, { conv: 'c' }), (e) => e.code === 'chat_file_bad_call')
})

test('CR-U-09 그림으로 된 PDF 는 쪽을 그림으로 읽어 쪽마다 글로 — 글이 있는 PDF 는 그대로 글', async () => {
  const SLIDES = cardOf('aaaaaaaa-0000-4000-8000-000000000009', '온라인 현금 자판기 슬라이드.pdf', 'pdf')
  const bytes = { ...BYTES, [keyOf(PDF_CARD)]: Buffer.from('%PDF-1.7\n공문 본문 — 자판기 설치 장소는 지하철 역사 매장 세 곳입니다.\n'), [keyOf(SLIDES)]: Buffer.from('%PDF-1.7\n') }
  const { d } = deps({ cards: [IMG_CARD, PDF_CARD, SLIDES], bytes })
  const asked = []
  d.kind = async (name) => (String(name).endsWith('.pdf') ? 'pdf' : '')
  // (pdftotext finds nothing on the slides — 13 pages of pictures; the notice has its text)
  d.extract = async (_name, buf) => (buf.length > 10 ? { text: buf.toString('utf8').replace(/^%PDF-1\.7\n/, ''), pages: 1 } : { text: '\f\f', pages: 13 })
  d.pdfPages = async (_buf, o) => { asked.push(o); return { text: '[1쪽]\nAI 광고 자판기 시스템\n\n[2쪽]\n한 대 월 광고비 14,000원', pages_total: 13, read_pages: [1, 2], read_by: 'model', more: '3-13', note: '그림으로 된 PDF 라 2쪽을 …' } }
  const r = await CR.readChatFile(ME, { name: '온라인 현금 자판기 슬라이드.pdf', why: 'AI 광고 자판기 설계', pages: '1-2' }, { conv: 'c' }, d)
  assert.equal(r.kind, 'document')
  assert.equal(r.read_by, 'model')
  assert.match(r.text, /14,000원/)
  assert.deepEqual([r.pages, r.read_pages, r.more], [13, [1, 2], '3-13'])
  assert.deepEqual(asked, [{ total: 13, pages: '1-2', why: 'AI 광고 자판기 설계', who: ME.id }], '그 사람의 자리로(한 사람 2개)')
  assert.equal(r.no_text, undefined)
  const text = await CR.readChatFile(ME, { name: '공문(수신처 가림).pdf' }, { conv: 'c' }, d)
  assert.match(text.text, /공문 본문/)
  assert.equal(asked.length, 1, '글이 있는 PDF 는 모델에 보내지 않는다')
  // no jobs table yet (or no page reader): the old answer — no text — and where the agent can look itself
  d.pdfPages = async () => { throw new Error('pdf page jobs: table missing (server/sql/086)') }
  const old = await CR.readChatFile(ME, { name: '온라인 현금 자판기 슬라이드.pdf' }, { conv: 'c' }, d)
  assert.equal(old.no_text, true)
  assert.match(old.note, /view_pages/)
  // the model answered no group (the real reader — pages drawn, every ask fails): no text, never an empty 「read」, and view_pages named
  const PP = await import('../lib/pdfPages.js')
  d.pdfPages = (buf, o) => PP.readPdfPages(buf, { ...o, deps: { draw: async (_b, ps) => ps.map((n) => ({ n, jpg: Buffer.from([0xff, 0xd8, 0xff]) })), ask: async () => { throw new Error('model 503') } } })
  const none = await CR.readChatFile(ME, { name: '온라인 현금 자판기 슬라이드.pdf' }, { conv: 'c' }, d)
  assert.equal(none.no_text, true)
  assert.equal(none.read_pages, undefined)
  assert.equal(none.text, '')
  assert.match(none.note, /view_pages/)
  // still in line or under way on a work pod: said so, with the job — not 「no text」
  d.pdfPages = async () => ({ pending: true, job: 'job-1', pages_total: 13, read_pages: [], note: '쪽을 읽는 일이 아직 줄에 있거나 진행 중이에요(작업 파드). 1분쯤 뒤 …' })
  const later = await CR.readChatFile(ME, { name: '온라인 현금 자판기 슬라이드.pdf' }, { conv: 'c' }, d)
  assert.deepEqual([later.pending, later.job, later.text, later.no_text], [true, 'job-1', '', undefined])
  assert.match(later.note, /다시 부르면|1분쯤 뒤/)
  // a page range that is not there goes back to the agent as it is
  d.pdfPages = async () => { throw Object.assign(new Error('그런 쪽이 없어요: 40 (전체 13쪽)'), { code: 'bad_pages', expose: true }) }
  await assert.rejects(CR.readChatFile(ME, { name: '온라인 현금 자판기 슬라이드.pdf', pages: '40' }, { conv: 'c' }, d), (e) => e.code === 'bad_pages')
})

test('CR-U-10 지식(folder_read)의 그림 PDF: 쪽 글 · 없는 쪽은 까닭 · 못 읽으면 글 없음과 view_pages 안내', async () => {
  const MCP = await import('../mcp/folders.js')
  const r = await MCP.pdfPagesOf(Buffer.from('%PDF'), { total: 13 }, async (_b, o) => ({ text: '[1쪽]\n가', pages_total: o.total, read_pages: [1], read_by: 'model' }))
  assert.deepEqual([r.text, r.pages_total, r.read_pages], ['[1쪽]\n가', 13, [1]])
  const bad = await MCP.pdfPagesOf(Buffer.from('%PDF'), { total: 13, pages: '40' }, async () => { throw Object.assign(new Error('그런 쪽이 없어요'), { code: 'bad_pages', expose: true }) })
  assert.deepEqual(bad, { error: '그런 쪽이 없어요', code: 'bad_pages' })
  // no page read · the job failed (no work pod · lease · unread) · no jobs table: no text, the whole page count, and where to look itself
  const unread = await MCP.pdfPagesOf(Buffer.from('%PDF'), { total: 2 }, async () => ({ text: '', read_pages: [], missing_pages: [1, 2], incomplete: true }))
  assert.deepEqual([unread.no_text, unread.text, unread.pages], [true, '', 2], '한 쪽도 못 읽으면 글 없음')
  assert.match(unread.note, /view_pages/)
  const failed = await MCP.pdfPagesOf(Buffer.from('%PDF'), { total: 2 }, async () => ({ failed: 'no-worker', read_pages: [], note: '그림으로 된 PDF 의 쪽을 읽지 못했어요(no-worker). 작업 공간에 받아 view_pages 로 쪽을 직접 보세요.' }))
  assert.deepEqual([failed.no_text, failed.pages, failed.unreadable], [true, 2, 'no-worker'])
  assert.match(failed.note, /view_pages/)
  const none = await MCP.pdfPagesOf(Buffer.from('%PDF'), { total: 2 }, async () => { throw new Error('pdf page jobs: table missing') })
  assert.deepEqual([none.no_text, none.pages], [true, 2])
  assert.match(none.note, /view_pages/)
  const pend = await MCP.pdfPagesOf(Buffer.from('%PDF'), { total: 2 }, async () => ({ pending: true, job: 'j', read_pages: [], note: '아직' }))
  assert.deepEqual([pend.pending, pend.job, pend.pages], [true, 'j', 2], '작업 파드에서 아직 — 그대로 알림')
  assert.equal((await MCP.pdfPagesOf(Buffer.from('%PDF'), { total: 13 }, async (_b, o) => ({ text: '[1쪽]', pages_total: o.total, read_pages: [1] }))).pages, 13, 'pages 는 전체 쪽 수')
})
