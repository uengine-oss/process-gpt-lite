// 사람 자신의 Google Drive 에 올리기 · 새 폴더 · 폴더 보기 (2026-11-30 「lite 에서는 회사에서 설정한 공용 계정외에 사용자 자신의 구글 계정 연동된
// 구글 드라이브도 동작해야함」, 스펙 google-connect). Google 은 부르지 않는다 — 이 시험 안에서 띄운 가짜 Drive(127.0.0.1, 빈 포트)를
// config.google.driveUrl · driveUploadUrl 이 가리킨다. DB · 보관함도 쓰지 않는다(연결 · 대화 · 파일은 대역, 토큰은 직접 준다).
// 사람과 주소는 지어낸 것이다.
//   cd server && node --test --test-timeout=120000 test/driveWrite.test.js
import test, { after, beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import http from 'node:http'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { config } from '../config.js'
import * as G from '../lib/google.js'
import * as DW from '../lib/driveWrite.js'
import { consentResult } from '../lib/sheetPanels/gsheet.js'
import { EXTRA_SCOPES, GOOGLE_SCOPES, googleAuthUrl } from '../lib/mail.js'
import { google as connector } from '../mcp/connectors/google.js'

const TOKEN = 'test-access-token'
const ME = { id: '00000000-0000-4000-8000-0000000000d1', email: 'hayun@gana.example' }

// ---------- the fake Drive ----------
const drive = { calls: [], files: [], next: null, sessions: new Map(), sessionAt: null }
const json = (res, status, body, headers = {}) => { res.writeHead(status, { 'Content-Type': 'application/json', ...headers }); res.end(JSON.stringify(body)) }
const refusal = (status, message, reason) => ({ error: { code: status, message, errors: [{ reason }], details: [{ reason }] } })
const server = http.createServer((req, res) => {
  const parts = []
  req.on('data', (c) => parts.push(c))
  req.on('end', () => {
    const body = Buffer.concat(parts)
    const url = new URL(req.url, 'http://x')
    drive.calls.push({ method: req.method, path: url.pathname, query: url.searchParams, auth: req.headers.authorization, type: req.headers['content-type'], headers: req.headers, body })
    if (req.headers.authorization !== `Bearer ${TOKEN}`) return json(res, 401, refusal(401, 'Invalid Credentials', 'authError'))
    if (drive.next) { const n = drive.next; drive.next = null; return json(res, n.status, refusal(n.status, n.message, n.reason)) }
    const made = (meta, size) => {
      const f = { id: `id-${drive.files.length + 1}`, name: meta.name, mimeType: meta.mimeType || 'application/octet-stream', parents: meta.parents || ['root'],
        webViewLink: `https://drive.google.com/file/d/id-${drive.files.length + 1}/view`, ...(size != null ? { size: String(size) } : {}) }
      drive.files.push(f)
      return f
    }
    if (req.method === 'POST' && url.pathname === '/upload/drive/v3/files' && url.searchParams.get('uploadType') === 'multipart') {
      const boundary = /boundary=(.+)$/.exec(req.headers['content-type'] || '')?.[1]
      const [, metaPart, filePart] = body.toString('latin1').split(`--${boundary}`)
      const meta = JSON.parse(Buffer.from(metaPart.split('\r\n\r\n')[1], 'latin1').toString('utf8'))
      const bytes = Buffer.from(filePart.slice(filePart.indexOf('\r\n\r\n') + 4, -2), 'latin1')
      const f = made({ ...meta, mimeType: /Content-Type: (.+)\r\n/.exec(filePart)?.[1] }, bytes.length)
      f.bytes = bytes
      return json(res, 200, f)
    }
    if (req.method === 'POST' && url.pathname === '/upload/drive/v3/files' && url.searchParams.get('uploadType') === 'resumable') {
      const key = `s${drive.sessions.size + 1}`
      drive.sessions.set(key, { meta: JSON.parse(body.toString('utf8')), type: req.headers['x-upload-content-type'] })
      return json(res, 200, {}, { Location: drive.sessionAt || `http://127.0.0.1:${server.address().port}/upload/drive/v3/files?uploadType=resumable&upload_id=${key}` })
    }
    if (req.method === 'PUT' && url.pathname === '/upload/drive/v3/files') {
      const s = drive.sessions.get(url.searchParams.get('upload_id'))
      const f = made({ ...s.meta, mimeType: s.type }, body.length)
      f.bytes = body
      return json(res, 200, f)
    }
    if (req.method === 'POST' && url.pathname === '/drive/v3/files') return json(res, 200, made(JSON.parse(body.toString('utf8'))))
    if (req.method === 'GET' && url.pathname === '/drive/v3/files') {
      const parent = /^'([^']+)' in parents/.exec(url.searchParams.get('q') || '')?.[1]
      return json(res, 200, { files: drive.files.filter((f) => f.parents.includes(parent)).map(({ bytes, ...f }) => f) })
    }
    return json(res, 404, refusal(404, `unexpected ${req.method} ${url.pathname}`, 'notFound'))
  })
})
await new Promise((r) => server.listen(0, '127.0.0.1', r))
const BASE = `http://127.0.0.1:${server.address().port}`
const was = { driveUrl: config.google.driveUrl, driveUploadUrl: config.google.driveUploadUrl }
config.google.driveUrl = `${BASE}/drive/v3`
config.google.driveUploadUrl = `${BASE}/upload/drive/v3`
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pgl-drive-write-'))
after(async () => { Object.assign(config.google, was); fs.rmSync(tmp, { recursive: true, force: true }); await new Promise((r) => server.close(r)) })
beforeEach(() => { drive.calls.length = 0; drive.files.length = 0; drive.next = null; drive.sessions.clear(); drive.sessionAt = null })

// ---------- the stand-ins for the vault, the chat and the conversation's files ----------
const FULL = { connected: true, email: ME.email, upload: true }
function world({ grant = FULL, threadId = 't-1', turn = { conv: 'conv-1' }, files = {}, kind = 'chat' } = {}) {
  const w = { chips: [], copied: [], grantAsked: 0 }
  w.deps = {
    token: TOKEN,
    grant: async () => { w.grantAsked++; return grant },
    who: async () => (threadId ? { threadId, turn, how: 'turn' } : { threadId: null, turn: null, how: 'classic' }),
    thread: async () => ({ id: threadId, kind }),
    offered: async (tid, scopes) => w.chips.some((c) => c.threadId === tid && JSON.stringify(c.content.scopes || []) === JSON.stringify(scopes)),
    post: async (userId, tid, content) => { w.chips.push({ userId, threadId: tid, content }) },
    files: async (user, tid, names) => {
      const hits = Object.entries(files).filter(([n]) => n === names[0] || n.split('/').pop() === names[0])
      if (hits.length > 1) return { found: [], missing: [], ambiguous: [{ name: names[0], options: hits.map(([n]) => ({ name: n.split('/').pop(), path: n })) }], dropped: [] }
      return hits.length ? { found: [{ id: `card:${hits[0][0]}`, name: hits[0][0].split('/').pop(), size: hits[0][1].size ?? hits[0][1].bytes?.length ?? 0, from: 'artifact', src: { path: `/workspace/${hits[0][0]}` } }], missing: [], ambiguous: [], dropped: [] }
        : { found: [], missing: names, ambiguous: [], dropped: [] }
    },
    copy: async (f) => {
      const entry = Object.entries(files).find(([n]) => `/workspace/${n}` === f.path)[1]
      if (entry.unreadable) throw new Error('the file is still only in the agent\'s workspace on another machine')
      const file = path.join(tmp, `${w.copied.length}-${f.name}`)
      fs.writeFileSync(file, entry.bytes)
      w.copied.push(file)
      return { file, done: async () => fs.rmSync(file, { force: true }) }
    },
    mime: async (name) => ({ pdf: 'application/pdf', md: 'text/markdown; charset=utf-8' })[name.split('.').pop()] || 'application/octet-stream',
  }
  return w
}
const thrown = async (p) => { try { await p } catch (e) { return e } assert.fail('거절되어야 한다') }
const uploads = () => drive.calls.filter((c) => c.path.startsWith('/upload/'))

test('GD-01 이 대화의 파일을 사람 자신의 Drive 에 올린다 — 그 사람의 토큰으로, 이름 · 폴더 · 형식과 함께, 링크를 돌려준다', async () => {
  const bytes = Buffer.from('%PDF-1.7 견적서 본문 \u0000ÿ 끝')
  const w = world({ files: { '산출물/가나정밀 견적서.pdf': { bytes } } })
  const out = await DW.upload(ME, { file: '가나정밀 견적서.pdf', folderId: 'folder-AbC_123' }, { conv: 'conv-1' }, w.deps)
  assert.equal(out.name, '가나정밀 견적서.pdf')
  assert.equal(out.id, 'id-1')
  assert.match(out.webViewLink, /^https:\/\/drive\.google\.com\/file\/d\/id-1\//)
  assert.equal(out.size, bytes.length)
  assert.equal(out.account, ME.email, '어느 계정의 Drive 인지')
  const [call] = uploads()
  assert.equal(uploads().length, 1)
  assert.equal(call.query.get('uploadType'), 'multipart')
  assert.equal(call.query.get('supportsAllDrives'), 'true')
  assert.equal(call.auth, `Bearer ${TOKEN}`)
  assert.deepEqual(drive.files[0].parents, ['folder-AbC_123'])
  assert.equal(drive.files[0].mimeType, 'application/pdf')
  assert.ok(drive.files[0].bytes.equals(bytes), '바이트 그대로')
  assert.ok(!fs.existsSync(w.copied[0]), '임시 사본은 지운다')
  assert.equal(w.chips.length, 0)
})

test('GD-02 글을 바로 올린다(content + name) · 이름을 바꿔 올린다 · file 과 content 는 하나만', async () => {
  const w = world({ files: { '회의록.md': { bytes: Buffer.from('# 회의록') } } })
  const a = await DW.upload(ME, { content: '오늘 회의 요약\n- 납기 12월 5일', name: '회의 요약.txt' }, {}, w.deps)
  assert.equal(a.name, '회의 요약.txt')
  assert.equal(drive.files[0].bytes.toString('utf8'), '오늘 회의 요약\n- 납기 12월 5일')
  assert.deepEqual(drive.files[0].parents, ['root'], '폴더를 주지 않으면 내 드라이브 맨 위')
  const b = await DW.upload(ME, { file: '회의록.md', name: '11월 회의록.md' }, {}, w.deps)
  assert.equal(b.name, '11월 회의록.md')
  assert.equal(drive.files[1].mimeType, 'text/markdown; charset=utf-8')
  for (const bad of [{}, { file: '회의록.md', content: 'x', name: 'y.txt' }, { content: '이름 없음' }]) {
    assert.equal((await thrown(DW.upload(ME, bad, {}, w.deps))).code, 'drive_bad_call')
  }
  assert.equal(uploads().length, 2)
})

test('GD-03 5MB 를 넘는 파일은 올리기 세션으로 · 50MB 를 넘으면 받지도 올리지도 않는다 · 세션 주소가 Drive 가 아니면 토큰을 보내지 않는다', async () => {
  const big = Buffer.alloc(G.DRIVE_UPLOAD.multipartBytes + 1024, 7)
  const w = world({ files: { '교육 영상.mp4': { bytes: big }, '너무 큰 자료.zip': { bytes: Buffer.from('x'), size: G.DRIVE_UPLOAD.maxBytes + 1 } } })
  const out = await DW.upload(ME, { file: '교육 영상.mp4' }, {}, w.deps)
  assert.equal(out.size, big.length)
  assert.deepEqual(uploads().map((c) => c.method), ['POST', 'PUT'])
  assert.equal(uploads()[0].query.get('uploadType'), 'resumable')
  assert.equal(uploads()[0].headers['x-upload-content-length'], String(big.length))
  assert.ok(drive.files[0].bytes.equals(big))
  drive.calls.length = 0
  const e = await thrown(DW.upload(ME, { file: '너무 큰 자료.zip' }, {}, w.deps))
  assert.equal(e.code, 'drive_too_big')
  assert.equal(drive.calls.length, 0, 'Google 에 아무것도 보내지 않는다')
  assert.equal(w.copied.length, 1, '내용도 가져오지 않는다')
  assert.equal((await thrown(G.driveUpload(ME.id, { name: 'a.bin', bytes: Buffer.alloc(G.DRIVE_UPLOAD.maxBytes + 1) }, { token: TOKEN }))).code, 'drive_too_big')
  // the session's address is checked before the bytes (and the token) go to it
  drive.sessionAt = 'http://127.0.0.1:9/elsewhere'
  const s = await thrown(DW.upload(ME, { file: '교육 영상.mp4' }, {}, w.deps))
  assert.equal(s.code, 'drive_no_session')
  assert.deepEqual(drive.calls.map((c) => c.method), ['POST'], '바이트는 보내지 않았다')
  assert.equal(G.sameUploadPlace(`${BASE}/upload/drive/v3/files?upload_id=1`), true)
  assert.equal(G.sameUploadPlace(`${BASE}/other`), false)
  assert.equal(G.sameUploadPlace('https://user:pw@evil.example/upload/drive/v3/files'), false)
})

test('GD-04 새 폴더를 만들고, 그 안에 올리고, 폴더 안을 본다(폴더 먼저) · 이름 없는 폴더와 이상한 id 는 받지 않는다', async () => {
  const w = world()
  const folder = await DW.createFolder(ME, { name: '  2026 견적\n자료 ' }, {}, w.deps)
  assert.equal(folder.name, '2026 견적 자료')
  assert.equal(folder.mimeType, 'application/vnd.google-apps.folder')
  assert.ok(folder.webViewLink)
  const sub = await DW.createFolder(ME, { name: '가나정밀', folderId: folder.id }, {}, w.deps)
  assert.deepEqual(drive.files[1].parents, [folder.id])
  await DW.upload(ME, { content: '메모', name: '메모.txt', folderId: folder.id }, {}, w.deps)
  const list = await G.driveList(ME.id, { folderId: folder.id }, { token: TOKEN })
  assert.deepEqual(list.files.map((f) => [f.name, !!f.folder]), [['가나정밀', true], ['메모.txt', false]])
  const listCall = drive.calls.filter((c) => c.method === 'GET').at(-1)
  assert.equal(listCall.query.get('q'), `'${folder.id}' in parents and trashed = false`)
  assert.equal(listCall.query.get('orderBy'), 'folder,name')
  assert.equal(listCall.query.get('includeItemsFromAllDrives'), 'true')
  const top = await G.driveList(ME.id, {}, { token: TOKEN })
  assert.equal(drive.calls.at(-1).query.get('q'), "'root' in parents and trashed = false")
  assert.deepEqual(top.files.map((f) => f.id), [folder.id])
  assert.ok(sub.id)
  assert.equal((await thrown(DW.createFolder(ME, { name: ' \n ' }, {}, w.deps))).code, 'drive_no_name')
  for (const id of ["x' or '1'='1", 'a b', '../x']) {
    assert.equal((await thrown(DW.createFolder(ME, { name: '폴더', folderId: id }, {}, w.deps))).code, 'drive_bad_id')
    assert.equal((await thrown(G.driveList(ME.id, { folderId: id }, { token: TOKEN }))).code, 'drive_bad_id')
  }
})

test('GD-05 올리기 범위가 없는 연결: Google 을 부르지 않고, 채팅에 「Drive 에 올리기 허용」 단추를 한 번만 올리고, 관리자가 아니라 본인이 허용한다고 답한다', async () => {
  const w = world({ grant: { connected: true, email: ME.email, upload: false }, files: { '보고서.pdf': { bytes: Buffer.from('pdf') } } })
  const e = await thrown(DW.upload(ME, { file: '보고서.pdf' }, { conv: 'conv-1' }, w.deps))
  assert.equal(e.code, 'drive_upload_not_allowed')
  assert.equal(e.detail.error, 'drive_upload_not_allowed')
  assert.equal(e.detail.missing, 'drive_upload')
  assert.equal(e.detail.button_in_chat, true)
  assert.match(e.detail.message, /「Drive 에 올리기 허용」/)
  assert.match(e.detail.message, /회사 관리자에게 요청할 일이 아니에요/)
  assert.equal(drive.calls.length, 0)
  assert.equal(w.copied.length, 0, '파일 내용도 가져오지 않는다')
  assert.equal(w.chips.length, 1)
  assert.deepEqual(w.chips[0].content.scopes, ['drive_upload'])
  assert.equal(w.chips[0].content.go, 'google-connect')
  assert.equal(w.chips[0].content.text, 'Drive 에 올리기 허용')
  assert.equal(w.chips[0].threadId, 't-1')
  assert.deepEqual(w.chips[0].content.context, { conversationId: 'conv-1', action: 'aside' }, '그 턴의 대화에 붙는다')
  // 다시 불러도(새 폴더여도) 단추는 하나
  const again = await thrown(DW.createFolder(ME, { name: '자료' }, { conv: 'conv-1' }, w.deps))
  assert.equal(again.code, 'drive_upload_not_allowed')
  assert.equal(w.chips.length, 1)
  assert.equal(drive.calls.length, 0)
  // the names the button's consent goes by (lib/mail.js): drive.file only — never the whole Drive
  assert.equal(EXTRA_SCOPES.drive_upload, 'https://www.googleapis.com/auth/drive.file')
  // (not among the main connection's: Google refuses drive.file with its youtube.readonly in one consent — 「Drive 에 올리기 허용」 asks it alone)
  assert.ok(!GOOGLE_SCOPES.includes('https://www.googleapis.com/auth/drive.file'))
  assert.ok(!GOOGLE_SCOPES.includes('https://www.googleapis.com/auth/drive'))
  const asked = new URL(googleAuthUrl('s', { client: { clientId: 'c', clientSecret: 's' }, redirectUri: 'http://localhost/cb', connectMail: true, extra: ['drive_upload'], hint: ME.email })).searchParams
  assert.deepEqual(asked.get('scope').split(' '), ['openid', 'email', 'https://www.googleapis.com/auth/drive.file'])
  assert.equal(asked.get('include_granted_scopes'), null)
  assert.equal(asked.get('login_hint'), ME.email)
  const set = (...s) => new Set(s.map((x) => `https://www.googleapis.com/auth/${x}`))
  assert.deepEqual(consentResult(set('drive.file'), ['drive_upload']), { ok: true, missing: null, mail: false })
  assert.deepEqual(consentResult(set('drive.readonly', 'gmail.readonly'), ['drive_upload']), { ok: false, missing: 'drive_upload', mail: false })
})

test('GD-06 Google 이 연결되지 않았으면 「Google 연결(로그인한 계정으로)」 단추 · Lite 채팅이 아닌 대화에서는 단추 없이 설정 › 계정을 알린다', async () => {
  const w = world({ grant: { connected: false, upload: false }, kind: 'project' })
  const e = await thrown(DW.createFolder(ME, { name: '자료' }, { conv: 'conv-1' }, w.deps))
  assert.equal(e.code, 'google_not_connected')
  assert.equal(e.detail.button_in_chat, true)
  assert.equal(w.chips[0].content.text, 'Google 연결(로그인한 계정으로)')
  assert.equal(w.chips[0].content.scopes, undefined)
  assert.deepEqual(w.chips[0].content.conv, 'conv-1')
  assert.equal(w.chips[0].content.context, undefined)
  const viaTool = await DW.refuse(ME, { conv: 'conv-1' }, 'not_connected', w.deps)
  assert.equal(viaTool.detail.error, 'google_not_connected')
  assert.equal(w.chips.length, 1)
  const classic = world({ grant: { connected: true, email: ME.email, upload: false }, threadId: null })
  const c = await thrown(DW.upload(ME, { content: 'x', name: 'x.txt' }, { conv: 'room-9' }, classic.deps))
  assert.equal(c.detail.button_in_chat, false)
  assert.match(c.detail.message, /설정 › 계정/)
  assert.equal(classic.chips.length, 0)
  assert.equal(drive.calls.length, 0)
  // (a file by name needs a Lite chat to look in)
  const noChat = world({ threadId: null })
  assert.equal((await thrown(DW.upload(ME, { file: '보고서.pdf' }, {}, noChat.deps))).code, 'drive_no_chat')
})

test('GD-07 파일을 못 찾거나 · 같은 이름이 여럿이거나 · 아직 가져올 수 없으면 올리지 않고 까닭을 말한다', async () => {
  const w = world({ files: { 'a/계획.docx': { bytes: Buffer.from('1') }, 'b/계획.docx': { bytes: Buffer.from('2') }, '방금 만든.pdf': { unreadable: true } } })
  assert.equal((await thrown(DW.upload(ME, { file: '없는 파일.pdf' }, {}, w.deps))).code, 'drive_file_not_found')
  const two = await thrown(DW.upload(ME, { file: '계획.docx' }, {}, w.deps))
  assert.equal(two.code, 'drive_file_ambiguous')
  assert.equal(two.detail.options.length, 2)
  const early = await thrown(DW.upload(ME, { file: '방금 만든.pdf' }, {}, w.deps))
  assert.equal(early.code, 'drive_file_unreadable')
  assert.match(early.message, /답을 마친 뒤/)
  assert.equal(drive.calls.length, 0)
})

test('GD-08 Google 의 거절을 그대로 풀어 말한다: 저장 공간 가득 · 쓸 수 없는 폴더 · 다른 계정 · 토큰의 범위 부족은 허용 단추로', async () => {
  const w = world({ grant: { connected: true, email: 'hayun.personal@mail.example', upload: true } })
  const up = (extra = {}) => thrown(DW.upload(ME, { content: 'x', name: 'x.txt', ...extra }, { conv: 'conv-1' }, w.deps))
  drive.next = { status: 403, message: 'The user\'s Drive storage quota has been exceeded.', reason: 'storageQuotaExceeded' }
  const full = await up()
  assert.equal(full.code, 'drive_full')
  assert.match(full.message, /저장 공간이 가득/)
  // 다른 계정: 연결된 계정과 로그인 계정, 두 주소
  drive.next = { status: 404, message: 'File not found: folder-Other_1.', reason: 'notFound' }
  const other = await up({ folderId: 'folder-Other_1' })
  assert.equal(other.code, 'drive_other_account')
  assert.ok(other.message.includes('hayun.personal@mail.example') && other.message.includes(ME.email))
  // 같은 계정: 그 폴더에는 넣을 수 없다 — 어디에 올릴 수 있는지
  const same = world()
  drive.next = { status: 404, message: 'File not found: folder-Mine_1.', reason: 'notFound' }
  const folder = await thrown(DW.upload(ME, { content: 'x', name: 'x.txt', folderId: 'folder-Mine_1' }, {}, same.deps))
  assert.equal(folder.code, 'drive_folder_unusable')
  assert.match(folder.message, /drive_create_folder/)
  // 보관함에는 범위가 있다고 적혀 있어도 Google 이 토큰의 범위가 모자란다고 하면: 같은 단추
  drive.next = { status: 403, message: 'Request had insufficient authentication scopes.', reason: 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' }
  const scope = await thrown(DW.createFolder(ME, { name: '자료' }, { conv: 'conv-1' }, same.deps))
  assert.equal(scope.code, 'drive_upload_not_allowed')
  assert.deepEqual(same.chips.map((c) => c.content.scopes), [['drive_upload']])
  // 그 밖의 거절은 Google 의 말 그대로
  drive.next = { status: 500, message: 'Internal Error', reason: 'internalError' }
  const plain = await thrown(DW.upload(ME, { content: 'x', name: 'x.txt' }, {}, same.deps))
  assert.match(plain.message, /Drive 500: Internal Error/)
  assert.equal(plain.googleStatus, 500)
})

test('GD-09 도구: 올리기 · 새 폴더 · 폴더 보기가 목록에 있고, 사람 자신의 Drive 라고 말한다 · 올리기 범위만 있는 연결은 읽기 도구를 얻지 않는다', () => {
  const names = connector.tools.map((t) => t.name)
  for (const n of ['drive_search', 'drive_read', 'drive_list', 'drive_upload', 'drive_create_folder']) assert.ok(names.includes(n), n)
  const up = connector.tools.find((t) => t.name === 'drive_upload')
  assert.match(up.description, /OWN Google Drive/)
  assert.match(up.description, /asks for their own Drive/)
  assert.match(up.description, /never to put a file meant for a company or shared Drive into the person's own one/)
  assert.deepEqual(Object.keys(up.input).sort(), ['content', 'file', 'folderId', 'mimeType', 'name'])
  // 쓰는 도구는 범위가 없어도 보인다(불렸을 때 허용 단추를 낸다) · 읽는 도구는 읽기 범위가 있어야 보인다
  assert.equal(connector.scopes.drive_upload, undefined)
  assert.equal(connector.scopes.drive_create_folder, undefined)
  assert.deepEqual(connector.scopes.drive_list, ['drive', 'drive.readonly'])
  assert.deepEqual(connector.scopes.drive_search, ['drive', 'drive.readonly'])
  // 그 밖의 도구가 연결 없이 불리면 지금처럼 한 문장
  assert.match(connector.notConnected(), /「Google 연결\(로그인한 계정으로\)」/)
  assert.match(connector.notConnected('drive_search', { user: ME }), /「Google 연결\(로그인한 계정으로\)」/)
})

test('GD-10 이번 답이 쓴 파일은 이 대화의 방 폴더 것만 — 다른 방의 경로는 이 대화의 파일이 아니다', async () => {
  const { inOwnRoom } = await import('../lib/driveWrite.js')
  const turn = { conv: 'room-a' }
  assert.equal(inOwnRoom({ from: 'artifact', src: { path: '/workspace/.bpmn/room-a/보고서.pdf' } }, turn), true)
  assert.equal(inOwnRoom({ from: 'artifact', src: { path: '/workspace/.bpmn/room-b/보고서.pdf' } }, turn), false)
  assert.equal(inOwnRoom({ from: 'artifact', src: { path: '/workspace/.bpmn/room-b/보고서.pdf' } }, null), false)
  assert.equal(inOwnRoom({ from: 'chat', src: { path: '/workspace/.bpmn/room-b/보고서.pdf' } }, turn), true, '이 대화의 파일 카드는 대화의 주인을 이미 확인했다')
})

test('GD-11 이름 있는 대화가 이 사람의 Lite 채팅으로 확인되지 않으면(추측 — 일하는 중인 채팅 · 기본 채팅) 단추를 올리지 않고 파일도 찾지 않는다 · 대화 이름이 없는 호출은 지금처럼', async () => {
  for (const how of ['working', 'main']) {
    const w = world({ grant: { connected: true, email: ME.email, upload: false }, files: { '회의록.md': { bytes: Buffer.from('x') } } })
    w.deps.who = async () => ({ threadId: 't-guess', turn: null, how })
    // 올리기 허용이 없다: 추측한 채팅에는 단추가 가지 않고, 거절은 설정 › 계정을 가리킨다
    const e = await thrown(DW.upload(ME, { file: '회의록.md' }, { conv: 'conv-elsewhere' }, w.deps))
    assert.equal(e.code, 'drive_upload_not_allowed', how)
    assert.equal(w.chips.length, 0, `${how}: 추측한 채팅에 단추를 올리지 않는다`)
    assert.notEqual(e.detail.button_in_chat, true, how)
    // 올리기가 허용된 연결이어도 추측한 채팅의 파일은 찾지 않는다(같은 이름의 다른 대화 파일)
    const ok = world({ files: { '회의록.md': { bytes: Buffer.from('x') } } })
    ok.deps.who = async () => ({ threadId: 't-guess', turn: null, how })
    const f = await thrown(DW.upload(ME, { file: '회의록.md' }, { conv: 'conv-elsewhere' }, ok.deps))
    assert.equal(ok.copied.length, 0, `${how}: 파일 내용을 가져오지 않는다`)
    assert.equal(uploads().length, 0, how)
    assert.ok(f.code, how)
  }
  // 대화 이름이 없는 호출(X-Conversation-Id 없는 회사 줄): 지금처럼 그 사람의 채팅을 쓴다
  const w = world({ grant: { connected: true, email: ME.email, upload: false } })
  w.deps.who = async () => ({ threadId: 't-main', turn: null, how: 'main' })
  await thrown(DW.upload(ME, { content: '메모', name: '메모.txt' }, {}, w.deps))
  assert.equal(w.chips.length, 1)
  assert.equal(w.chips[0].threadId, 't-main')
})
