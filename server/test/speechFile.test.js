// 채팅 에이전트의 받아쓰기 도구(transcribe_audio — LiteLLM 모델 공통 도구 서버 pgpt-models, mcp/models.js · lib/speechFile.js). 2026-12-03 운영(M-1203-05): 사람이 짧은 통화 녹음을 붙이고
// 받아써 달라고 했는데, 에이전트에게 받아쓰기 도구가 없어 샌드박스에 음성 모델을 내려받다가 프로세스가 죽고 다시 돌기를 20분 — 진행 화면은 1단계
// 「녹음 파일 열기」에 머물고 메모는 영어였다. 이제 서버의 받아쓰기(회의와 같은 설정 · 모델)로 옮긴다. 저장소 · 받아쓰기 서비스는 가짜, DB 없음.
//   TA-U-01 형식은 파일 내용으로: m4a · mp4 · mov · wav · mp3 · ogg · flac · webm · amr · mpeg, 이름만 .m4a 인 글은 아님
//   TA-U-02 읽는 곳: 이 배포 저장소의 그 사람 것만(공개 · 서명 주소, 메일 첨부 사본) — 남의 것 · 다른 호스트 · file: · 다른 경로는 거절, 아무 주소도 부르지 않음
//   TA-U-03 작업 공간 경로: 채팅 첨부 경로 → 그 첨부의 저장소 사본, 이 컴퓨터의 작업 공간은 그 사람의 uploads 안만(링크로 빠져나가지 못함)
//   TA-U-04 나누는 도구가 없을 때: 받는 형식이고 25MB 이하면 그대로 — 파일 이름 speech.m4a · 사람의 주 언어 · 길이(mvhd) · 모델, 언어를 주면 그 언어
//   TA-U-05 나누는 도구가 없을 때: 25MB 넘음 · 받지 않는 형식(AMR)은 까닭과 나누는 법으로 답하고 서비스에 보내지 않음, 글이 아니면 not_audio
//   TA-U-06 ffmpeg 가 있으면: 16kHz 모노 WAV 로 나눠(30초씩) 받아쓰고 [분:초] 로 잇는다 · 길이는 나눈 조각의 합 · 임시 폴더는 지움
//   TA-U-07 설정 없음(읽기 전에) · 두 모델 모두 실패(http-500, 모델을 설치하지 말라는 말) · 한 조각만 실패하면 incomplete · missing
//   TA-U-08 서비스가 답하지 않아도 정해진 시간 안에 까닭과 함께 끝난다(조용히 시간 초과하지 않음)
//   TA-U-09 첨부 안내: 소리 · 영상 첨부(종류로)에만 transcribe_audio 와 그 file 값, 문서 첨부에는 없음
//   TA-U-10 진행 메모의 언어: 주 언어가 한국어면 한국어로 「메모도 답과 같은 언어로」, 일본어면 그 언어 이름으로, 영어 화면은 영어 안내가 이미 맡음
//   TA-U-11 「한 일」: 이 배포 저장소의 주소는 사이트가 아니라 그 첨부의 이름으로, 다른 사이트는 그대로 호스트
//   TA-U-12 단계 이름: transcribe_audio → 「녹음 받아쓰는 중」 · "Transcribing the recording"
//   TA-U-13 녹음 줄의 세 갈래: 이어져 있음(도구와 그 file 값) · 이어져 있지 않음이 확실함(「아직 연결되어 있지 않아요」, 도구 · 주소 없음, 사람에게
//           알리고 입력창의 마이크 · 관리자 안내) · 알 수 없음(도구가 있으면 그 값으로, 없으면 사람에게 알림) — 어느 갈래에도 모델 설치 금지
//   TA-U-14 이어져 있는지(toolState): /api/config 와 같은 판단 — wired · not_wired, 회사 목록을 못 읽음 · 오류 · 시간 안에 답이 없으면 unknown
// 독립 검토(보안, 12-03) 반영:
//   TA-U-15 크기를 먼저: 저장소 메타데이터로 보고 넘으면 내려받지 않는다 — ffmpeg 가 없으면 25MB(나누는 법), 있으면 PRO_TRANSCRIBE_FILE_MAX_MB · 내려받기는
//           남은 시간의 절반에서 끊고(timeout) · 호출 시간은 도구에 들어온 때부터(읽는 시간도 셈) · 작업 공간 파일이 사이에 사라져도 경로 없는 not_found
//   TA-U-16 한 번에 도는 호출: 한 사람 2개 · 서버 전체 PRO_TRANSCRIBE_FILE_AT_ONCE — 넘으면 바로 busy(429), 끝나면 다시 받는다
//   TA-U-17 ffmpeg 는 알아본 형식의 디먹서(-f) · 로컬 파일만(-protocol_whitelist file) · 앞의 PRO_TRANSCRIBE_FILE_MAX_S 초만(-t) — 넘은 녹음은 truncated
//   TA-U-18 ffmpeg 가 있는데 읽지 못한 25MB 초과 파일: 「ffmpeg 가 없다」가 아니라 「변환 도구가 읽지 못했다」
//   TA-U-19 실패의 답: 사람에게 보일 거절은 그 말 그대로, 그 밖(파일 시스템 오류 등)은 경로 · 주소 없는 일반 문장(code server)
//   (TA-U-01 에 HEIC · HEIF · AVIF · CR3 사진 — 소리 · 영상이 아니고, 브라우저가 준 image/* 는 바꾸지 않는다; application/mp4 · ogg 는 「그냥 파일」)
//   TA-U-20 크기를 묻는 저장소가 답하지 않아도 PRO_TRANSCRIBE_SIZE_MS 안에 끝나고(timeout) 자리를 돌려준다
//   TA-U-21 키를 받지 않음(두 모델 모두 401 · 403): 「다시 불러도 같다 · 관리자가 받아쓰기 키를 고쳐야 한다」(code key_refused, retry: false), 하나만 401 이면
//           지금처럼 failed — 2026-12-12 운영: 「잠시 뒤 다시 해 보고」를 보고 에이전트가 두 번 더 불렀다(change agent-ocr-transcribe)
//   (TA-U-14 에 deepagents 공통 목록: 시간 초과 · 오류는 unknown 이고 10초 뒤 다시 읽음, 이름이 없는 목록은 not_wired)
//   cd server && node --test test/speechFile.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

process.env.PRO_TRANSCRIBE_API_KEY = 'test-key-not-real'
process.env.PRO_TRANSCRIBE_MODEL = 'gpt-4o-mini-transcribe'
process.env.PRO_TRANSCRIBE_FALLBACK_MODEL = 'whisper-1'
process.env.PRO_TRANSCRIBE_SELFTEST_MIN = '0'

const here = path.dirname(fileURLToPath(import.meta.url))
const { config } = await import('../config.js')
const SF = await import('../lib/speechFile.js')
const { speechFormat } = await import('../lib/fileSniff.js')
const { speechHint, speechFiles, attachmentType } = await import('../lib/attachments.js')
const { sniffExt } = await import('../lib/fileSniff.js')
const { toolState } = await import('../lib/agentTools.js')
const { publicError } = await import('../mcp/models.js')
const { withLang } = await import('../lib/lang.js')
const TP = await import('../lib/turnPlan.js')
const { createTrail } = await import('../lib/workTrail.js')
const BUCKET = (await import('../lib/privateStore.js')).BUCKET

// ---------- a fake OpenAI-style /v1/audio/transcriptions: answer(call) → {status, body} | 'hang' ----------
const seen = []
let answer = () => ({ status: 200, body: { text: '여보세요, 달빛 커피 김하늘입니다.' } })
const fake = http.createServer(async (req, res) => {
  const chunks = []
  for await (const c of req) chunks.push(c)
  const form = await new Request('http://fake' + req.url, { method: 'POST', headers: req.headers, body: Buffer.concat(chunks) }).formData()
  const file = form.get('file')
  const call = { path: req.url, auth: req.headers.authorization, model: form.get('model'), language: form.get('language'), fileName: file?.name, file: file ? Buffer.from(await file.arrayBuffer()) : null }
  seen.push(call)
  const a = answer(call)
  if (a === 'hang') return
  res.writeHead(a.status, { 'Content-Type': 'application/json' })
  res.end(typeof a.body === 'string' ? a.body : JSON.stringify(a.body))
})
await new Promise((ok) => fake.listen(0, '127.0.0.1', ok))
process.env.PRO_TRANSCRIBE_BASE_URL = `http://127.0.0.1:${fake.address().port}/v1`
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'pgpt-speech-test-'))
after(() => { fake.closeAllConnections?.(); fake.close(); fs.rmSync(tmp, { recursive: true, force: true }) })

// ---------- test files (made here: no recording of anyone) ----------
const CALL = fs.readFileSync(path.join(here, '../fixtures/stt/call-ko.m4a')) // macOS say -v Yuna, 9.9 s, a made-up call
const box = (type, body) => { const b = Buffer.alloc(8 + body.length); b.writeUInt32BE(8 + body.length, 0); b.write(type, 4, 'latin1'); body.copy(b, 8); return b }
// an ISO media file with this brand and a movie header of `seconds`
function isoMedia(brand, seconds) {
  const mvhd = Buffer.alloc(100); mvhd.writeUInt32BE(1000, 12); mvhd.writeUInt32BE(Math.round(seconds * 1000), 16)
  return Buffer.concat([box('ftyp', Buffer.concat([Buffer.from(brand.padEnd(4), 'latin1'), Buffer.alloc(4)])), box('moov', box('mvhd', mvhd)), box('mdat', Buffer.alloc(64))])
}
function wav(seconds, rate = 16000) {
  const data = Buffer.alloc(Math.round(seconds * rate) * 2)
  const h = Buffer.alloc(44)
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22)
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(data.length, 40)
  return Buffer.concat([h, data])
}
const mp3 = (n = 2048) => Buffer.concat([Buffer.from('ID3\x04\x00\x00\x00\x00\x00\x00', 'latin1'), Buffer.alloc(n)])
const hasFfmpeg = (() => { try { execFileSync('ffmpeg', ['-version'], { stdio: 'ignore' }); return true } catch { return false } })()

const me = { id: crypto.randomUUID(), email: 'ta-me@lite.example' }
const other = { id: crypto.randomUUID() }
const upload = crypto.randomUUID()
const pub = (key) => `${config.supabaseUrl}/storage/v1/object/public/files/${key}`
// the storage stand-in: what was asked for (sizes from the metadata, then bytes), and the objects it has
function store(objects = {}) {
  const asked = [], sized = []
  const nf = () => Object.assign(new Error('nf'), { code: 'not_found' })
  return { asked, sized,
    size: async (bucket, key) => { sized.push(`${bucket}/${key}`); const b = objects[`${bucket}/${key}`]; if (!b) throw nf(); return b.length },
    download: async (bucket, key) => { asked.push(`${bucket}/${key}`); const b = objects[`${bucket}/${key}`]; if (!b) throw nf(); return b } }
}
const quiet = { mainLang: async () => 'ko', ffmpeg: async () => null }

test('TA-U-01 형식은 파일 내용으로 알아본다 — 이름이 아니라', async () => {
  const cases = [[CALL, 'm4a', 'audio'], [isoMedia('isom', 3), 'mp4', 'video'], [isoMedia('qt', 3), 'mov', 'video'], [wav(0.5), 'wav', 'audio'], [mp3(), 'mp3', 'audio'],
    [Buffer.concat([Buffer.from('OggS'), Buffer.alloc(60)]), 'ogg', 'audio'], [Buffer.concat([Buffer.from('fLaC'), Buffer.alloc(60)]), 'flac', 'audio'],
    [Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(60)]), 'webm', 'video'], [Buffer.concat([Buffer.from('#!AMR\n'), Buffer.alloc(60)]), 'amr', 'audio'],
    [Buffer.concat([Buffer.from([0, 0, 1, 0xba]), Buffer.alloc(60)]), 'mpeg', 'video']]
  for (const [buf, ext, kind] of cases) {
    const f = await speechFormat(buf)
    assert.equal(f?.ext, ext, ext)
    assert.equal(f.kind, kind, ext)
  }
  // a text, a PDF and a picture are not speech, whatever they are called
  for (const b of [Buffer.from('통화 내용을 적은 메모예요'), Buffer.from('%PDF-1.7 ...'), Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0])]) assert.equal(await speechFormat(b), null)
  // an iPhone's HEIC photo, a HEIF one, AVIF, a camera's raw CR3: the MP4 box format, but pictures — never speech, never video/mp4 (review 12-03)
  const ftyp = (major, ...compat) => Buffer.concat([box('ftyp', Buffer.concat([Buffer.from(major, 'latin1'), Buffer.alloc(4), ...compat.map((c) => Buffer.from(c, 'latin1'))])), box('meta', Buffer.alloc(32))])
  const pics = [[ftyp('heic', 'mif1', 'heic'), 'heic'], [ftyp('heix', 'mif1'), 'heic'], [ftyp('hevc', 'msf1'), 'heic'], [ftyp('mif1', 'mif1', 'heic'), 'heic'],
    [ftyp('mif1', 'mif1', 'miaf'), 'heif'], [ftyp('msf1', 'msf1'), 'heif'], [ftyp('avif', 'mif1', 'miaf'), 'avif'], [ftyp('avis', 'msf1'), 'avif'], [ftyp('mif1', 'avif', 'mif1'), 'avif'], [ftyp('crx ', 'isom'), null]]
  for (const [b, ext] of pics) {
    assert.equal(await sniffExt(b), ext, ext)
    assert.equal(await speechFormat(b), null, `${ext} is not speech`)
  }
  assert.equal(await sniffExt(ftyp('isom', 'iso2', 'mp41')), 'mp4')
  // the type an upload keeps: the browser's — unless it said nothing (none · octet-stream) and the bytes are speech
  const m4a = await speechFormat(CALL)
  assert.equal(attachmentType('', m4a), 'audio/mp4')
  assert.equal(attachmentType('application/octet-stream', m4a), 'audio/mp4')
  assert.equal(attachmentType('audio/x-m4a', m4a), 'audio/x-m4a')
  assert.equal(attachmentType('text/plain', m4a), 'text/plain')
  // what some browsers give an .m4a or an .ogg — a container type, no more than "a file": the bytes decide
  assert.equal(attachmentType('application/mp4', m4a), 'audio/mp4')
  assert.equal(attachmentType('application/ogg', await speechFormat(Buffer.concat([Buffer.from('OggS'), Buffer.alloc(60)]))), 'audio/ogg')
  assert.equal(attachmentType('application/ogg', null), 'application/ogg')
  assert.equal(attachmentType('image/heic', await speechFormat(pics[0][0])), 'image/heic')
  assert.equal(attachmentType('image/heic', m4a), 'image/heic', 'an image type the browser gave is never replaced')
  assert.equal(attachmentType('', await speechFormat(pics[0][0])), '')
  assert.equal(SF.secondsOf(CALL, 'm4a').toFixed(1), '9.9')
  assert.equal(SF.secondsOf(wav(2.5), 'wav'), 2.5)
  assert.equal(SF.secondsOf(mp3(), 'mp3'), null)
})

test('TA-U-02 이 배포 저장소의 그 사람 파일만 읽고, 다른 주소는 부르지 않는다', async () => {
  const mine = `pgpt-pro/${me.id}/att/${upload}.m4a`
  const mail = `mail/${(await import('../lib/privateStore.js')).seg(config.tenantId)}/${me.id}/${crypto.randomUUID()}/0-0123456789abcdef/attachment.m4a`
  const st = store({ [`files/${mine}`]: CALL, [`${BUCKET}/${mail}`]: CALL })
  const calls = []
  const realFetch = globalThis.fetch
  globalThis.fetch = async (u, o) => { calls.push(String(u)); return realFetch(u, o) }
  try {
    // the address the message showed (public), its signed form, and a copy of one of their mails' attachments
    assert.equal((await SF.readSource(me, pub(mine), st)).buf, CALL)
    assert.equal((await SF.readSource(me, `${config.supabaseUrl}/storage/v1/object/sign/files/${mine}?token=abc`, st)).buf, CALL)
    assert.equal((await SF.readSource(me, `${config.supabaseUrl}/storage/v1/object/sign/${BUCKET}/${mail}?token=abc`, st)).buf, CALL)
    assert.deepEqual(st.asked, [`files/${mine}`, `files/${mine}`, `${BUCKET}/${mail}`])
    assert.deepEqual(st.sized, st.asked, 'the size is looked at before the bytes')
    // refused, nothing read: someone else's upload, another host with the same path, file:, a plain path, a path outside the uploads
    const refused = [pub(`pgpt-pro/${other.id}/att/${upload}.m4a`), `https://evil.example/storage/v1/object/public/files/${mine}`, `http://169.254.169.254/latest/meta-data/`,
      `file:///etc/passwd`, '/etc/passwd', `/workspace/uploads/${other.id}/${upload}/통화.m4a`, `/workspace/uploads/${me.id}/../${other.id}/${upload}/a.m4a`, `/workspace/.bpmn/room/통화.m4a`,
      `${config.supabaseUrl}/storage/v1/object/public/other-bucket/pgpt-pro/${me.id}/x.m4a`, `${config.supabaseUrl}/storage/v1/object/sign/${BUCKET}/mail/x/${other.id}/a/0-0123456789abcdef/attachment.m4a?token=a`]
    for (const f of refused) await assert.rejects(SF.readSource(me, f, st), (e) => e.code === 'not_allowed' && e.status === 403, f)
    assert.equal(st.asked.length, 3, 'nothing more was read')
    assert.deepEqual(calls, [], 'no address was fetched')
    // no file at all; their own address that is not there
    await assert.rejects(SF.readSource(me, '', st), (e) => e.code === 'no_file')
    await assert.rejects(SF.readSource(me, pub(`pgpt-pro/${me.id}/att/${crypto.randomUUID()}.m4a`), st), (e) => e.code === 'not_found')
  } finally { globalThis.fetch = realFetch }
})

test('TA-U-03 작업 공간 경로: 채팅 첨부는 그 저장소 사본, 이 컴퓨터의 작업 공간은 그 사람의 uploads 안만', async () => {
  const st = store({ [`files/pgpt-pro/${me.id}/att/${upload}.m4a`]: CALL })
  const got = await SF.readSource(me, `/workspace/uploads/${me.id}/${upload}/통화 녹음.m4a`, { ...st, hostPath: async () => null })
  assert.equal(got.buf, CALL)
  assert.equal(got.name, '통화 녹음.m4a')
  assert.equal(SF.uploadKey(me, `/workspace/uploads/${me.id}/${upload}/이름 없음`), `pgpt-pro/${me.id}/att/${upload}.bin`)
  // the workspace on this machine (a mail attachment put there): inside the person's uploads only, links followed first
  const ws = path.join(tmp, 'ws'), mineDir = path.join(ws, 'uploads', me.id), outside = path.join(tmp, 'secret.wav')
  fs.mkdirSync(path.join(mineDir, 'mail-1'), { recursive: true })
  fs.writeFileSync(path.join(mineDir, 'mail-1', '음성 메일.wav'), wav(1))
  fs.writeFileSync(outside, wav(1))
  fs.symlinkSync(outside, path.join(mineDir, 'mail-1', '링크.wav'))
  const hostPath = async (p) => path.join(ws, p.slice('/workspace/'.length))
  const local = await SF.readSource(me, `/workspace/uploads/${me.id}/mail-1/음성 메일.wav`, { ...store(), hostPath })
  assert.equal(local.buf.length, wav(1).length)
  await assert.rejects(SF.readSource(me, `/workspace/uploads/${me.id}/mail-1/링크.wav`, { ...store(), hostPath }), (e) => e.code === 'not_found')
  await assert.rejects(SF.readSource(me, `/workspace/uploads/${me.id}/mail-1/없는.wav`, { ...store(), hostPath }), (e) => e.code === 'not_found')
})

test('TA-U-04 나누는 도구가 없으면 받는 형식 · 25MB 이하는 그대로 — 사람의 주 언어로, 길이 · 모델과 함께', async () => {
  seen.length = 0
  answer = () => ({ status: 200, body: { text: '여보세요, 달빛 커피 김하늘입니다. 내일 오전 열 시에 원두 스무 봉 배송 부탁드립니다.' } })
  const r = await SF.transcribeFile(me, { buf: CALL, name: '통화.m4a' }, { deps: quiet })
  assert.equal(r.text, '여보세요, 달빛 커피 김하늘입니다. 내일 오전 열 시에 원두 스무 봉 배송 부탁드립니다.')
  assert.equal(r.duration_s, 9.9)
  assert.equal(r.model, 'gpt-4o-mini-transcribe')
  assert.deepEqual([r.language, r.language_name, r.parts, r.file], ['ko', 'Korean', 1, '통화.m4a'])
  assert.equal(r.incomplete, undefined)
  assert.equal(seen.length, 1)
  assert.deepEqual([seen[0].path, seen[0].auth, seen[0].model, seen[0].language, seen[0].fileName], ['/v1/audio/transcriptions', 'Bearer test-key-not-real', 'gpt-4o-mini-transcribe', 'ko', 'speech.m4a'])
  assert.deepEqual(seen[0].file, CALL)
  // the person's main language decides; a language the agent names (the call was in English) wins
  seen.length = 0
  await SF.transcribeFile(me, { buf: CALL }, { deps: { ...quiet, mainLang: async () => 'ja' } })
  await SF.transcribeFile(me, { buf: CALL }, { language: 'en-US', deps: quiet })
  assert.deepEqual(seen.map((c) => c.language), ['ja', 'en'])
  // the format by its bytes: an mp3 named .m4a goes as mp3
  seen.length = 0
  await SF.transcribeFile(me, { buf: mp3(), name: '녹음.m4a' }, { deps: quiet })
  assert.equal(seen[0].fileName, 'speech.mp3')
})

test('TA-U-05 나누는 도구가 없을 때: 25MB 넘음 · 받지 않는 형식은 까닭과 할 일로 답하고 보내지 않는다', async () => {
  seen.length = 0
  const big = mp3(26 * 1024 * 1024)
  await withLang('ko', () => assert.rejects(SF.transcribeFile(me, { buf: big }, { deps: quiet }), (e) => e.code === 'too_large' && /25MB/.test(e.message) && /ffmpeg/.test(e.message) && /나눠/.test(e.message) && e.size_mb === 26))
  await withLang('en', () => assert.rejects(SF.transcribeFile(me, { buf: big }, { deps: quiet }), (e) => e.code === 'too_large' && /25 MB/.test(e.message) && /Split the recording/.test(e.message)))
  await assert.rejects(SF.transcribeFile(me, { buf: Buffer.concat([Buffer.from('#!AMR\n'), Buffer.alloc(600)]) }, { deps: quiet }), (e) => e.code === 'format' && /AMR/.test(e.message) && /m4a/.test(e.message))
  await assert.rejects(SF.transcribeFile(me, { buf: Buffer.from('회의록 초안'), name: '회의.m4a' }, { deps: quiet }), (e) => e.code === 'not_audio' && e.status === 415)
  assert.equal(seen.length, 0, 'nothing went to the service')
  // more than the server reads at all (a folder's large video)
  process.env.PRO_TRANSCRIBE_FILE_MAX_MB = '1'
  try { await assert.rejects(SF.transcribeFile(me, { buf: mp3(2 * 1024 * 1024) }, { deps: quiet }), (e) => e.code === 'too_large') } finally { delete process.env.PRO_TRANSCRIBE_FILE_MAX_MB }
})

test('TA-U-06 ffmpeg 가 있으면 16kHz 모노 WAV 로 나눠 받아쓰고 [분:초] 로 잇는다', { skip: !hasFfmpeg && 'no ffmpeg on this machine' }, async () => {
  const src = path.join(tmp, 'long.m4a')
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=70', '-ac', '2', '-ar', '44100', '-c:a', 'aac', '-b:a', '64k', src])
  const buf = fs.readFileSync(src)
  seen.length = 0
  let n = 0
  answer = () => ({ status: 200, body: { text: `조각 ${++n}의 말이에요.` } })
  process.env.PRO_TRANSCRIBE_CHUNK_S = '30'
  const before = fs.readdirSync(os.tmpdir()).filter((x) => x.startsWith('pro-speech-')).length
  try {
    const r = await SF.transcribeFile(me, { buf, name: '긴 통화.m4a' }, { deps: { mainLang: async () => 'ko' } })
    assert.equal(r.parts, 3)
    assert.ok(Math.abs(r.duration_s - 70) < 0.5, `${r.duration_s}`)
    assert.equal(seen.length, 3)
    for (const c of seen) {
      assert.equal(c.fileName, 'speech.wav')
      assert.equal(c.file.toString('ascii', 0, 4), 'RIFF')
      assert.deepEqual([c.file.readUInt16LE(22), c.file.readUInt32LE(24), c.file.readUInt16LE(34)], [1, 16000, 16], 'mono 16 kHz 16-bit')
      assert.ok(c.file.length < 25 * 1024 * 1024)
      assert.equal(c.language, 'ko')
    }
    // in order, each with where it starts (the parts went two at a time, so the words are matched to their part by order of start)
    const lines = r.text.split('\n\n')
    assert.deepEqual(lines.map((l) => l.slice(0, 8)), ['[00:00] ', '[00:30] ', '[01:00] '])
    assert.equal(new Set(lines.map((l) => l.slice(8))).size, 3)
    assert.equal(fs.readdirSync(os.tmpdir()).filter((x) => x.startsWith('pro-speech-')).length, before, 'the parts are gone')
    // a video's sound track: the same way (sound only goes to the service)
    seen.length = 0
    const vid = path.join(tmp, 'clip.mp4')
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=10:duration=3', '-f', 'lavfi', '-i', 'sine=frequency=500:duration=3', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-shortest', vid])
    const v = await SF.transcribeFile(me, { buf: fs.readFileSync(vid) }, { deps: { mainLang: async () => 'ko' } })
    assert.equal(v.parts, 1)
    assert.equal(seen[0].fileName, 'speech.wav')
    // a video with no sound: said so, nothing sent
    seen.length = 0
    const mute = path.join(tmp, 'mute.mp4')
    execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'testsrc=size=160x120:rate=10:duration=2', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', mute])
    await assert.rejects(SF.transcribeFile(me, { buf: fs.readFileSync(mute) }, { deps: { mainLang: async () => 'ko' } }), (e) => e.code === 'no_sound')
    assert.equal(seen.length, 0)
  } finally { delete process.env.PRO_TRANSCRIBE_CHUNK_S }
})

test('TA-U-07 설정 없음은 읽기 전에, 실패는 까닭(코드)과 함께, 한 조각만 실패하면 incomplete · missing', async () => {
  // not set up: refused before anything is read
  const st = store({ [`files/pgpt-pro/${me.id}/att/${upload}.m4a`]: CALL })
  await withLang('ko', () => assert.rejects(SF.transcribeAudio(me, { file: pub(`pgpt-pro/${me.id}/att/${upload}.m4a`) }, { deps: { ...st, ...quiet, configured: () => false } }),
    (e) => e.code === 'not_configured' && e.status === 503 && /설정되어 있지 않아요/.test(e.message) && /음성 인식 모델/.test(e.message)))
  assert.equal(st.asked.length, 0)
  // both models refuse (500): the code, and the agent is told not to install a model instead — the address of the service is not in it
  seen.length = 0
  answer = () => ({ status: 500, body: { error: 'upstream at http://litellm.internal:4000 failed' } })
  const err = await SF.transcribeAudio(me, { file: pub(`pgpt-pro/${me.id}/att/${upload}.m4a`) }, { deps: { ...st, ...quiet } }).catch((e) => e)
  assert.equal(err.code, 'failed')
  assert.equal(err.reason, 'http-500')
  assert.equal(err.first, 'http-500')
  assert.match(err.message, /http-500/)
  assert.match(err.message, /음성 인식 모델/)
  assert.doesNotMatch(err.message, /litellm|127\.0\.0\.1|test-key/)
  assert.deepEqual(seen.map((c) => c.model), ['gpt-4o-mini-transcribe', 'whisper-1'])
  // the first model fails, the second answers: its words, and the model that gave them
  seen.length = 0
  answer = (c) => (c.model === 'whisper-1' ? { status: 200, body: { text: '두 번째 모델의 말', usage: { type: 'duration', seconds: 9.9 } } } : { status: 401, body: 'key not allowed to access model' })
  const r2 = await SF.transcribeFile(me, { buf: mp3() }, { deps: quiet })
  assert.deepEqual([r2.text, r2.model, r2.duration_s], ['두 번째 모델의 말', 'whisper-1', 9.9])
  // one part of three fails (ffmpeg stand-in: three WAV parts): the others, and which minutes are missing
  if (hasFfmpeg) {
    process.env.PRO_TRANSCRIBE_CHUNK_S = '30'
    try {
      const src = path.join(tmp, 'three.wav')
      fs.writeFileSync(src, wav(65))
      // (the last part — five seconds, the shortest — is the one the service turns away, with both models)
      answer = (c) => (c.file.length < 20 * 32000 ? { status: 503, body: 'busy' } : { status: 200, body: { text: '들린 말이에요' } })
      const r3 = await withLang('ko', () => SF.transcribeFile(me, { buf: fs.readFileSync(src) }, { deps: { mainLang: async () => 'ko' } }))
      assert.equal(r3.parts, 3)
      assert.equal(r3.incomplete, true)
      assert.deepEqual(r3.missing, [{ from: '01:00', to: '01:05', reason: 'http-503' }])
      assert.equal(r3.text, '[00:00] 들린 말이에요\n\n[00:30] 들린 말이에요')
      assert.match(r3.note, /일부만 받아썼어요 — 01:00~01:05/)
    } finally { delete process.env.PRO_TRANSCRIBE_CHUNK_S }
  }
})

test('TA-U-08 서비스가 답하지 않아도 정해진 시간 안에 까닭과 함께 끝난다', async () => {
  process.env.PRO_TRANSCRIBE_FILE_MS = '6000'
  process.env.PRO_TRANSCRIBE_FILE_TRY_MS = '1500'
  seen.length = 0
  answer = () => 'hang'
  const t0 = Date.now()
  try {
    const e = await SF.transcribeFile(me, { buf: CALL }, { deps: quiet }).catch((x) => x)
    const took = Date.now() - t0
    assert.ok(took < 6000, `${took} ms`)
    assert.equal(e.code, 'failed')
    assert.equal(e.reason, 'timeout')
    assert.equal(seen.length, 2, 'both models were tried, each within its limit')
  } finally { delete process.env.PRO_TRANSCRIBE_FILE_MS; delete process.env.PRO_TRANSCRIBE_FILE_TRY_MS; fake.closeAllConnections?.() }
  assert.ok(SF.limits().callMs <= 270_000, 'inside the agent MCP read timeout (300 s)')
})

test('TA-U-09 첨부 안내: 소리 · 영상 첨부(종류로)에만 transcribe_audio 와 그 file 값', async () => {
  const audio = { name: '통화.m4a', type: 'audio/mp4', url: pub(`pgpt-pro/${me.id}/att/${upload}.m4a`) }
  const video = { name: '현장.mp4', type: 'video/mp4', url: pub(`pgpt-pro/${me.id}/att/${crypto.randomUUID()}.mp4`), path: `/workspace/uploads/${me.id}/x/현장.mp4` }
  const pdf = { name: '계약서.pdf', type: 'application/pdf', url: pub(`pgpt-pro/${me.id}/att/${crypto.randomUUID()}.pdf`) }
  // the type decides, not the name (an upload's type is the one its bytes showed — saveAttachment)
  const named = { name: '녹음.m4a', type: 'application/octet-stream', url: pub('x') }
  assert.deepEqual(speechFiles([audio, pdf, video, named]).map((f) => f.name), ['통화.m4a', '현장.mp4'])
  const ko = withLang('ko', () => speechHint([pdf, audio, video]))
  assert.match(ko, /transcribe_audio/)
  assert.ok(ko.includes(`「통화.m4a」 file: "${audio.url}"`))
  assert.ok(ko.includes(`「현장.mp4」 file: "${video.url}"`))
  assert.match(ko, /설치하거나 내려받지 마세요/)
  assert.doesNotMatch(ko, /계약서/)
  assert.match(withLang('en', () => speechHint([audio])), /transcribe_audio tool.*Do not install or download a speech model/s)
  assert.equal(speechHint([pdf, named]), '')
  assert.equal(speechHint([]), '')
})

test('TA-U-10 진행 메모의 언어: 사람의 주 언어로 쓰라는 말을 그 언어로', () => {
  const ko = withLang('ko', () => TP.notesInstruction('ko'))
  assert.match(ko, /\[진행 메모\]/)
  assert.match(ko, /메모도 답과 같은 언어로/)
  assert.match(ko, /한국어/)
  assert.doesNotMatch(ko, /[A-Za-z]{4,}/, 'said in Korean')
  // unset: Korean (the main language falls back to the screen's, then ko)
  assert.equal(withLang('ko', () => TP.notesInstruction(null)), ko)
  const ja = withLang('ko', () => TP.notesInstruction('ja'))
  assert.match(ja, /Japanese \(日本語\)/)
  assert.match(ja, /between tool calls/)
  // English screens: the English note (lib/lang.js) already names progress notes
  assert.equal(withLang('en', () => TP.notesInstruction('en')), '')
})

test('TA-U-11 「한 일」: 이 배포 저장소의 주소는 그 첨부의 이름으로, 다른 사이트는 호스트로', async () => {
  const { storageNamer } = await import('../lib/agent.js')
  const att = { name: '통화 녹음.m4a', url: `https://abcd1234.supabase.co/storage/v1/object/public/files/pgpt-pro/${me.id}/att/${upload}.m4a` }
  const savedUrl = config.supabaseUrl
  config.supabaseUrl = 'https://abcd1234.supabase.co'
  try {
    const trail = createTrail(10, { storage: storageNamer([att]) })
    const e = trail.add('execute', { command: `curl -sL "${att.url}" -o /tmp/call.m4a && python3 -c "import whisper"` }, '실행하는 중')
    assert.equal(e.file, '통화 녹음.m4a')
    assert.equal(e.hosts, undefined)
    assert.doesNotMatch(JSON.stringify(trail.list()), /supabase\.co/)
    // another of this storage's objects: what its address shows (a made-up storage name reads as a private address)
    const other = trail.add('execute', { command: `curl https://abcd1234.supabase.co/storage/v1/object/public/files/pgpt-pro/${me.id}/copies/voicemail.wav` }, '실행하는 중')
    assert.equal(other.file, 'voicemail.wav')
    const uuid = trail.add('read', { url: `https://abcd1234.supabase.co/storage/v1/object/public/files/pgpt-pro/${me.id}/att/${crypto.randomUUID()}.wav` }, '찾아보는 중')
    assert.match(uuid.file, /비공개 주소|a private address/)
    // a site is still a site
    const site = trail.add('fetch', { url: 'https://news.example.com/a' }, '찾아보는 중')
    assert.deepEqual(site.hosts, ['news.example.com'])
    assert.deepEqual(trail.hosts(), ['news.example.com'])
  } finally { config.supabaseUrl = savedUrl }
})

test('TA-U-12 단계 이름: transcribe_audio', async () => {
  const { toolPhase } = await import('../lib/agent.js')
  assert.equal(withLang('ko', () => toolPhase('transcribe_audio')), '녹음 받아쓰는 중')
  assert.equal(withLang('en', () => toolPhase('transcribe_audio')), 'Transcribing the recording')
  assert.equal(withLang('ko', () => toolPhase('folder_read')), '지식 살펴보는 중')
  // (the room's file reader — retry-keeps-attachments: it showed 「작업하는 중」)
  assert.equal(withLang('ko', () => toolPhase('chat_file_read')), '파일 살펴보는 중')
  assert.equal(withLang('en', () => toolPhase('chat_file_read')), 'Looking through files')
})

test('TA-U-13 녹음 줄의 세 갈래 — 이어져 있음 · 이어져 있지 않음이 확실함 · 알 수 없음', () => {
  const audio = { name: '통화.m4a', type: 'audio/mp4', url: pub(`pgpt-pro/${me.id}/att/${upload}.m4a`) }
  // known not wired: says so, names no tool and no address, what the person can do
  const ko = withLang('ko', () => speechHint([audio], { state: 'not_wired' }))
  assert.match(ko, /「통화\.m4a」/)
  assert.match(ko, /아직 받아쓰기\(음성 → 글\) 도구가 연결되어 있지 않아요/)
  assert.match(ko, /설치하거나 내려받지 마세요/)
  assert.match(ko, /사람에게 바로 알리고/)
  assert.match(ko, /입력창의 마이크/)
  assert.match(ko, /관리자에게/)
  assert.doesNotMatch(ko, /transcribe_audio 도구에/)
  assert.ok(!ko.includes(audio.url), 'no address to hand a tool it does not have')
  assert.match(withLang('en', () => speechHint([audio], { state: 'not_wired' })), /not connected for this workspace yet.*Do not install or download a speech model.*composer's microphone.*administrator/s)
  // not known (the check did not answer): the tool's value if the agent has it, else tell the person — never refuse a tool it has
  const unk = withLang('ko', () => speechHint([audio], { state: 'unknown' }))
  assert.ok(unk.includes(`file: "${audio.url}"`))
  assert.match(unk, /transcribe_audio 도구가 있을 때 이 file 값을 그대로/)
  assert.match(unk, /그 도구가 없으면 지금은 받아쓸 수 없다고 사람에게 바로 알리고/)
  assert.match(unk, /설치하거나 내려받지 마세요/)
  assert.doesNotMatch(unk, /연결되어 있지 않아요/)
  assert.match(withLang('en', () => speechHint([audio], { state: 'unknown' })), /if you have it\. If you do not, tell the person right away/)
  // wired (the default): the tool and its file value, as before
  for (const h of [speechHint([audio]), withLang('ko', () => speechHint([audio], { state: 'wired' }))]) assert.match(h, /transcribe_audio 도구에 이 file 값을 그대로/)
  for (const state of ['wired', 'not_wired', 'unknown']) assert.equal(speechHint([{ name: 'a.pdf', type: 'application/pdf', url: 'x' }], { state }), '')
})

test('TA-U-14 이어져 있는지는 /api/config 와 같은 판단 — 회사 목록을 못 읽음 · 오류 · 시간 초과는 「알 수 없음」', async () => {
  const asked = []
  const checker = (tools, failed = false) => ({ forTenant: async (t) => { asked.push(t); return { tools, failed } } })
  assert.equal(await toolState('models', 'acme', { checker: checker({ models: true, folders: true, craft: {} }) }), 'wired')
  assert.equal(await toolState('models', 'acme', { checker: checker({ models: false, folders: true, craft: {} }) }), 'not_wired')
  assert.equal(await toolState('models', 'acme', { checker: checker({ folders: true, craft: {} }) }), 'not_wired', 'a server that does not know the key')
  assert.equal(await toolState('craft.photocraft', 'acme', { checker: checker({ craft: { photocraft: true } }) }), 'wired')
  assert.deepEqual(asked, ['acme', 'acme', 'acme', 'acme'], 'the turn\'s company')
  // the company's list unreadable (every tool false because nothing is known), an error, no answer in time: unknown
  assert.equal(await toolState('models', 'acme', { checker: checker({ models: false, craft: {} }, true) }), 'unknown')
  assert.equal(await toolState('models', 'acme', { checker: { forTenant: async () => { throw new Error('db down') } } }), 'unknown')
  assert.equal(await toolState('models', 'acme', { checker: { forTenant: () => { throw new Error('sync') } } }), 'unknown')
  const t0 = Date.now()
  assert.equal(await toolState('models', 'acme', { checker: { forTenant: () => new Promise(() => {}) }, ms: 80 }), 'unknown')
  assert.ok(Date.now() - t0 < 1000, 'the turn is not held')
  // the real checker says whether its answer was read (a list it could not read is failed, not "nothing reaches")
  const { agentToolsChecker } = await import('../lib/agentTools.js')
  const bad = agentToolsChecker({ readTenant: async () => { throw new Error('db down') }, hubServers: async () => null, commonServers: async () => new Set(['pgpt-models']), elsewhere: true, log: () => {} })
  assert.equal(await toolState('models', 'acme', { checker: bad }), 'unknown')
  const good = agentToolsChecker({ readTenant: async () => ({}), hubServers: async () => null, commonServers: async () => new Set(['pgpt-models']), elsewhere: true, log: () => {} })
  assert.equal(await toolState('models', 'acme', { checker: good }), 'wired')
  const none = agentToolsChecker({ readTenant: async () => ({}), hubServers: async () => null, commonServers: async () => new Set(['pgpt-folders']), elsewhere: true, log: () => {} })
  assert.equal(await toolState('models', 'acme', { checker: none }), 'not_wired')
  // deepagents' common list: listed without pgpt-models → not wired (known); no answer in time · an error → unknown, read again after 10 s
  const http2 = (await import('node:http')).default
  let mode = 'hang'
  const da = http2.createServer((req, res) => {
    if (mode === 'hang') return
    if (mode === 'error') return res.writeHead(502).end('bad gateway')
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ servers: mode === 'listed' ? ['pgpt-models'] : ['pgpt-folders'] }))
  })
  await new Promise((r) => da.listen(0, '127.0.0.1', r))
  let clock = 1_000_000
  try {
    const live = agentToolsChecker({ deepagentsUrl: `http://127.0.0.1:${da.address().port}`, readTenant: async () => ({}), hubServers: async () => null, elsewhere: true, log: () => {}, now: () => clock })
    assert.equal(await toolState('models', 'acme', { checker: live, ms: 5000 }), 'unknown', 'the list timed out')
    assert.equal((await live.forTenant('acme')).commonFailed, true)
    mode = 'error'
    clock += 10_001
    assert.equal(await toolState('models', 'acme', { checker: live, ms: 5000 }), 'unknown', 'the list failed')
    mode = 'listed'
    clock += 10_001
    assert.equal(await toolState('models', 'acme', { checker: live, ms: 5000 }), 'wired', 'read again 10 s later, not a minute')
    mode = 'without'
    clock += 60_001
    assert.equal(await toolState('models', 'acme', { checker: live, ms: 5000 }), 'not_wired', 'a list without the name is known')
    assert.equal((await live.forTenant('acme')).commonFailed, undefined)
  } finally { da.closeAllConnections?.(); da.close() }
})

test('TA-U-15 크기를 먼저 보고, 넘으면 내려받지 않는다 · 내려받기는 남은 시간 안에서 끊긴다 · 호출 시간은 도구에 들어온 때부터', async () => {
  const key = `pgpt-pro/${me.id}/att/${upload}.m4a`
  const BIG = 30 * 1024 * 1024
  const sized = []
  const meta = (n, download) => ({ size: async (b, k) => { sized.push(k); return n }, download })
  let downloaded = 0
  const never = async () => { downloaded++; throw new Error('must not be read') }
  // no ffmpeg: 25 MB — the size alone refuses it, with how to split it
  await withLang('ko', () => assert.rejects(SF.transcribeAudio(me, { file: pub(key) }, { deps: { ...quiet, ...meta(BIG, never) } }),
    (e) => e.code === 'too_large' && /25MB/.test(e.message) && /ffmpeg/.test(e.message) && e.limit_mb === 25))
  // ffmpeg here: up to PRO_TRANSCRIBE_FILE_MAX_MB (30 MB is read), more is refused unread
  process.env.PRO_TRANSCRIBE_FILE_MAX_MB = '20'
  try {
    await assert.rejects(SF.transcribeAudio(me, { file: pub(key) }, { deps: { ...quiet, ffmpeg: async () => 'ffmpeg', ...meta(BIG, never) } }), (e) => e.code === 'too_large' && !/ffmpeg\)가 없어요/.test(e.message))
  } finally { delete process.env.PRO_TRANSCRIBE_FILE_MAX_MB }
  assert.equal(downloaded, 0, 'nothing was downloaded')
  // a storage whose metadata says less than it sends: the bytes are checked too
  await assert.rejects(SF.readSource(me, pub(key), meta(10, async () => Buffer.alloc(26 * 1024 * 1024)), { max: 25 * 1024 * 1024 }), (e) => e.code === 'too_large')
  // a download that does not end: aborted at half of the time left, answered as a timeout (the signal is the download's)
  let signal = null
  const t0 = Date.now()
  const hang = meta(CALL.length, (b, k, o) => { signal = o.signal; return new Promise((ok, no) => o.signal.addEventListener('abort', () => no(Object.assign(new Error('This operation was aborted'), { code: 'timeout' })))) })
  await assert.rejects(SF.readSource(me, pub(key), hang, { deadline: Date.now() + 3000 }), (e) => e.code === 'timeout' && e.status === 504)
  assert.ok(signal?.aborted)
  assert.ok(Date.now() - t0 < 2500, `${Date.now() - t0} ms`)
  // the call's end is set when the tool is called: reading time counts against the same 240 s
  process.env.PRO_TRANSCRIBE_FILE_MS = '5000'
  try {
    let seen0 = null
    const entry = Date.now()
    await SF.transcribeAudio(me, { file: pub(key) }, { deps: { ...quiet, ...meta(CALL.length, async () => { await new Promise((r) => setTimeout(r, 400)); return CALL }),
      transcribe: async (b, o) => { seen0 = o.deadline; return { text: '말', model: 'm', language: 'ko' } } } })
    assert.ok(seen0 >= entry + 5000 && seen0 < entry + 5000 + 300, `${seen0 - entry}`)
  } finally { delete process.env.PRO_TRANSCRIBE_FILE_MS }
  // a workspace file that is gone by the time it is read (here: the file system's own error on reading): not found, never the machine's path
  const ws = path.join(tmp, 'ws2'), dir = path.join(ws, 'uploads', me.id, 'm')
  fs.mkdirSync(dir, { recursive: true })
  fs.mkdirSync(path.join(dir, 'a.wav'))
  fs.chmodSync(path.join(dir, 'a.wav'), 0)
  const hostPath = async (p) => path.join(ws, p.slice('/workspace/'.length))
  for (const name of ['a.wav', 'gone.wav']) {
    const gone = await SF.readSource(me, `/workspace/uploads/${me.id}/m/${name}`, { ...store(), hostPath }).then(() => null, (x) => x)
    assert.equal(gone?.code, 'not_found', name)
    assert.ok(!String(gone?.message).includes(tmp), 'no path of this machine')
  }
  fs.chmodSync(path.join(dir, 'a.wav'), 0o700)
  assert.ok(sized.length >= 3)
})

test('TA-U-20 크기를 묻는 저장소가 답하지 않아도 정해진 시간 안에 끝나고 자리를 돌려준다', async () => {
  const key = `pgpt-pro/${me.id}/att/${upload}.m4a`
  process.env.PRO_TRANSCRIBE_SIZE_MS = '300'
  const t0 = Date.now()
  let signal = null
  try {
    const hung = { ...quiet, size: (b, k, o) => { signal = o?.signal; return new Promise((ok, no) => o?.signal?.addEventListener('abort', () => no(Object.assign(new Error('aborted'), { code: 'timeout' })))) }, download: async () => CALL }
    const e = await SF.transcribeAudio(me, { file: pub(key) }, { deps: hung }).catch((x) => x)
    assert.equal(e.code, 'timeout')
    assert.ok(signal, 'the lookup was given a signal')
    assert.ok(Date.now() - t0 < 2000, `${Date.now() - t0} ms`)
    assert.deepEqual(SF.inFlight(), { all: 0, people: 0 }, 'the slot is back')
  } finally { delete process.env.PRO_TRANSCRIBE_SIZE_MS }
})

test('TA-U-16 한 번에 도는 호출: 한 사람 2개 · 서버 전체 상한 — 넘으면 바로 busy, 끝나면 다시', async () => {
  const key = `pgpt-pro/${me.id}/att/${upload}.m4a`
  const st = store({ [`files/${key}`]: CALL })
  const gates = []
  const held = { ...quiet, ...st, transcribe: () => new Promise((ok) => gates.push(() => ok({ text: '말', model: 'm', language: 'ko' }))) }
  const a = SF.transcribeAudio(me, { file: pub(key) }, { deps: held })
  const b = SF.transcribeAudio(me, { file: pub(key) }, { deps: held })
  await new Promise((r) => setTimeout(r, 50))
  assert.deepEqual(SF.inFlight(), { all: 2, people: 1 })
  await withLang('ko', () => assert.rejects(SF.transcribeAudio(me, { file: pub(key) }, { deps: held }), (e) => e.code === 'busy' && e.status === 429 && /이미 2개 진행 중/.test(e.message)))
  // the server's limit: another person past it is turned away too
  process.env.PRO_TRANSCRIBE_FILE_AT_ONCE = '3'
  const o1 = { id: crypto.randomUUID() }, o2 = { id: crypto.randomUUID() }
  const otherKey = (u) => `pgpt-pro/${u.id}/att/${upload}.m4a`
  const st2 = store({ [`files/${otherKey(o1)}`]: CALL, [`files/${otherKey(o2)}`]: CALL })
  try {
    const c = SF.transcribeAudio(o1, { file: pub(otherKey(o1)) }, { deps: { ...held, ...st2 } })
    await new Promise((r) => setTimeout(r, 50))
    await assert.rejects(SF.transcribeAudio(o2, { file: pub(otherKey(o2)) }, { deps: { ...held, ...st2 } }), (e) => e.code === 'busy' && e.retry_after_s === 30)
    for (const g of gates.splice(0)) g()
    await Promise.all([a, b, c])
  } finally { delete process.env.PRO_TRANSCRIBE_FILE_AT_ONCE }
  assert.deepEqual(SF.inFlight(), { all: 0, people: 0 })
  // the slot is given back on a failure too
  await assert.rejects(SF.transcribeAudio(me, { file: pub(`pgpt-pro/${me.id}/att/${crypto.randomUUID()}.m4a`) }, { deps: { ...quiet, ...st } }), (e) => e.code === 'not_found')
  assert.deepEqual(SF.inFlight(), { all: 0, people: 0 })
})

test('TA-U-17 ffmpeg: 알아본 형식의 디먹서 · 로컬 파일만 · 앞의 PRO_TRANSCRIBE_FILE_MAX_S 초만', async () => {
  const a = SF.splitArgs('/tmp/x/in.m4a', { ext: 'm4a' }, { chunkS: 600, maxS: 7200 }, '/tmp/x/part-%03d.wav')
  const i = a.indexOf('-i')
  assert.deepEqual(a.slice(a.indexOf('-protocol_whitelist'), a.indexOf('-protocol_whitelist') + 2), ['-protocol_whitelist', 'file'])
  assert.ok(a.indexOf('-protocol_whitelist') < i && a.indexOf('-f') < i, 'before the input')
  assert.equal(a[a.indexOf('-f') + 1], 'mov')
  assert.deepEqual(a.slice(i, i + 4), ['-i', '/tmp/x/in.m4a', '-t', '7200'])
  for (const [ext, dm] of [['mp4', 'mov'], ['mov', 'mov'], ['wav', 'wav'], ['ogg', 'ogg'], ['flac', 'flac'], ['webm', 'matroska'], ['mp3', 'mp3'], ['aac', 'aac'], ['amr', 'amr'], ['mpeg', 'mpeg']]) assert.equal(SF.DEMUXER[ext], dm, ext)
  if (!hasFfmpeg) return
  // a 70-second recording with a 40-second limit: 40 seconds of parts, and the rest said
  const src = path.join(tmp, 'long2.m4a')
  execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'lavfi', '-i', 'sine=frequency=330:duration=70', '-c:a', 'aac', src])
  process.env.PRO_TRANSCRIBE_FILE_MAX_S = '40'
  process.env.PRO_TRANSCRIBE_CHUNK_S = '30'
  seen.length = 0
  answer = () => ({ status: 200, body: { text: '들린 말' } })
  try {
    const r = await withLang('ko', () => SF.transcribeFile(me, { buf: fs.readFileSync(src) }, { deps: { mainLang: async () => 'ko' } }))
    assert.equal(r.parts, 2)
    assert.ok(Math.abs(r.duration_s - 40) < 0.5, `${r.duration_s}`)
    assert.equal(r.truncated, true)
    assert.match(r.note_limit, /앞의 00:40까지만/)
    assert.equal(seen.length, 2)
  } finally { delete process.env.PRO_TRANSCRIBE_FILE_MAX_S; delete process.env.PRO_TRANSCRIBE_CHUNK_S }
})

test('TA-U-18 ffmpeg 가 있는데 읽지 못한 25MB 넘는 파일: 「ffmpeg 가 없다」가 아니라 「읽지 못했다」', async () => {
  seen.length = 0
  const e = await withLang('ko', () => SF.transcribeFile(me, { buf: mp3(26 * 1024 * 1024) }, { deps: { mainLang: async () => 'ko', ffmpeg: async () => '/usr/bin/false' } })).catch((x) => x)
  assert.equal(e.code, 'unreadable')
  assert.match(e.message, /변환 도구가 이 파일\(MP3, 26MB\)을 읽지 못했고/)
  assert.doesNotMatch(e.message, /ffmpeg\)가 없어요/)
  assert.equal(seen.length, 0)
})

test('TA-U-19 실패의 답: 사람에게 보일 거절은 그대로, 그 밖은 경로 · 주소 없는 일반 문장', () => {
  const fsErr = Object.assign(new Error("ENOENT: no such file or directory, stat '/data/workspace/uploads/x/통화.m4a'"), { code: 'ENOENT', errno: -2, syscall: 'stat', path: '/data/workspace/uploads/x/통화.m4a' })
  const warn = console.warn
  const logged = []
  console.warn = (m) => logged.push(String(m))
  try {
    const g = withLang('ko', () => publicError(fsErr, 'transcribe_audio'))
    assert.deepEqual(Object.keys(g).sort(), ['code', 'error'])
    assert.equal(g.code, 'server')
    assert.doesNotMatch(JSON.stringify(g), /\/data|ENOENT|통화/)
    assert.match(logged.join('\n'), /ENOENT/, 'the details stay in the server log')
    const lib = withLang('en', () => publicError(new TypeError('fetch failed: connect ECONNREFUSED 10.0.0.5:4000')))
    assert.doesNotMatch(JSON.stringify(lib), /10\.0\.0\.5|ECONNREFUSED/)
  } finally { console.warn = warn }
  // our own refusals, in their words with their code; a folder's rule (an HTTP status below 500) in its words
  const own = Object.assign(new Error('이 사람의 파일만 받아쓸 수 있어요.'), { code: 'not_allowed', status: 403, expose: true })
  assert.deepEqual(publicError(own), { error: '이 사람의 파일만 받아쓸 수 있어요.', code: 'not_allowed' })
  assert.deepEqual(publicError(Object.assign(new Error('이 폴더를 볼 권한이 없어요.'), { status: 403 })), { error: '이 폴더를 볼 권한이 없어요.' })
})

test('TA-U-21 키를 받지 않음: 두 모델 모두 401 이면 key_refused · retry false — 하나만이면 failed 그대로', async () => {
  seen.length = 0
  answer = () => ({ status: 401, body: { error: { message: 'Authentication Error, key not allowed', type: 'auth_error' } } })
  const err = await withLang('ko', () => SF.transcribeFile(me, { buf: mp3() }, { deps: quiet }).catch((e) => e))
  assert.equal(err.code, 'key_refused')
  assert.equal(err.retry, false)
  assert.deepEqual([err.reason, err.first], ['http-401', 'http-401'])
  assert.match(err.message, /키를 받지 않았어요/)
  assert.match(err.message, /다시 불러도 같아요/)
  assert.match(err.message, /관리자/)
  assert.match(err.message, /음성 인식 모델/)
  assert.doesNotMatch(err.message, /잠시 뒤 다시/)
  assert.deepEqual(seen.map((c) => c.model), ['gpt-4o-mini-transcribe', 'whisper-1'], '두 모델을 한 번씩만')
  // what the agent reads (mcp/models.js publicError): the code, the reason and retry: false — no address, no key
  const shown = publicError(err, 'transcribe_audio')
  assert.deepEqual([shown.code, shown.reason, shown.retry], ['key_refused', 'http-401', false])
  assert.doesNotMatch(JSON.stringify(shown), /test-key|127\.0\.0\.1/)
  const en = await withLang('en', () => SF.transcribeFile(me, { buf: mp3() }, { deps: quiet }).catch((e) => e))
  assert.match(en.message, /refused this server's key/)
  // 403 too
  answer = () => ({ status: 403, body: 'forbidden' })
  assert.equal((await SF.transcribeFile(me, { buf: mp3() }, { deps: quiet }).catch((e) => e)).code, 'key_refused')
  // the first one timed out (or 5xx), only the second refused: not the key — failed, as before (no retry: false)
  answer = (c) => (c.model === 'whisper-1' ? { status: 401, body: 'key not allowed to access model' } : { status: 503, body: 'busy' })
  const mixed = await SF.transcribeFile(me, { buf: mp3() }, { deps: quiet }).catch((e) => e)
  assert.equal(mixed.code, 'failed')
  assert.equal(mixed.retry, undefined)
  assert.equal(SF.keyRefused('http-401'), true)
  assert.equal(SF.keyRefused('http-401', 'timeout'), false)
  assert.equal(SF.keyRefused('http-500', 'http-401'), false)
  answer = () => ({ status: 200, body: { text: '여보세요, 달빛 커피 김하늘입니다.' } })
})
