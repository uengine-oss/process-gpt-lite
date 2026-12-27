// 채팅 첨부를 나누어 올리기(lib/bigUpload.js · routes/attachParts.js)와 첨부 영상 읽기(lib/videoRead.js) — change video-attachment-upload.
// 영상은 ffmpeg 로 만든 합성 화면(글자 없는 색 판과 도형), 말소리는 fixtures/stt/call-ko.m4a(지어낸 통화). 받아쓰기 · 모델은 가짜, 저장소는 로컬 Supabase.
//   VA-S-01 한도 · 조각 크기는 화면(src/attachUpload.js)과 같다
//   VA-S-02 50MB 넘는 본문은 읽기 전에 거절한다(다 받은 뒤에 거절하던 결함)
//   VA-S-03 조각으로 올리고 끊긴 데서 잇는다 · 끝내기를 두 번 해도 파일은 하나 · 작은 파일은 늘 있던 첨부가 된다
//   VA-S-04 50MB 넘는 영상은 비공개로 남는다: 서명 주소로만 · 구간(Range) · 남의 것 · 바뀐 서명 · 지난 주소는 거절
//   VA-S-05 영상 · 녹음이 아닌 큰 파일, 300MB 넘는 파일, 빈 파일은 까닭과 함께 거절한다 · 빼면 조각이 지워진다
//   VA-S-06 말의 쉼으로 자른 구간과 볼 장면 고르기: 같은 화면은 한 번 · 말한 때가 먼저 · 한도를 넘지 않는다
//   VA-S-07 영상 읽기: 말과 화면이 시각 순서로 한 번에 모델에게 간다 · 같은 영상은 한 번만 읽는다
//   VA-S-08 소리 없음 · 받아쓰기 연결 안 됨 · 일부 실패 · ffmpeg 없음을 그대로 알린다
//   VA-S-09 글 없는 메시지: 시킨 일이 없으면 묻는다 · 읽지 못하면 까닭을 말한다
//   VA-S-10 일거리(lib/videoReadJobs.js · sql/099): 같은 영상은 하나 · 한 사람의 영상은 차례로 · 줄이 넘치면 바로 알림 · 멈춘 작업자의 일은 다시 집힌다
//   VA-S-11 프로젝트 방의 구성원은 긴 영상 카드를 열고, 구성원이 아니면 열지 못한다
//   VA-S-12 긴 영상의 받아쓰기(transcribe_audio)는 소리만 꺼내어 한다
//   cd server && node --test test/videoAttachment.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import net from 'node:net'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'
import express from 'express'

process.env.PRO_BACKGROUND = '0'
const here = path.dirname(fileURLToPath(import.meta.url))
const { config } = await import('../config.js')
const B = await import('../lib/bigUpload.js')
const V = await import('../lib/videoRead.js')
const A = await import('../lib/attachments.js')
const P = await import('../lib/privateStore.js')
const { attachPartRoutes } = await import('../routes/attachParts.js')
const { pool, admin, q } = await import('../lib/supa.js')
const { ffmpegBin } = await import('../lib/speechFile.js')
const FF = await ffmpegBin()
const up = await admin.storage.from('files').list('pgpt-pro', { limit: 1 }).then((r) => !r.error, () => false)
const skip = !up && 'no local storage'
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'vau-'))
const me = { id: crypto.randomUUID(), email: 'pro-rt-vau@lite.example', name: '윤가람' }
const other = { id: crypto.randomUUID(), email: 'pro-rt-vau-b@lite.example', name: '정하윤' }

const app = express()
const who = (req, res, next) => { const u = [me, other].find((x) => x.id === req.headers['x-test-user']); if (!u) return res.status(401).end(); req.user = u; next() }
app.use(express.json())
app.use('/api', attachPartRoutes(who))
const srv = await new Promise((ok) => { const s = app.listen(0, '127.0.0.1', () => ok(s)) })
const BASE = `http://127.0.0.1:${srv.address().port}/api`
const call = async (method, p, { user = me, body, json } = {}) => {
  const r = await fetch(BASE + p, { method, headers: { 'x-test-user': user.id, ...(json ? { 'content-type': 'application/json' } : {}) }, body: json ? JSON.stringify(json) : body })
  return { status: r.status, body: await r.json().catch(() => ({})) }
}
after(async () => {
  await q('delete from pro_video_read_jobs where user_id = any($1::uuid[])', [[me.id, other.id]]).catch(() => {})
  srv.closeAllConnections(); srv.close()
  for (const u of [me, other]) {
    const priv = await q('select name from storage.objects where bucket_id=$1 and name like $2', [P.BUCKET, `chat/%/${u.id}/%`]).catch(() => [])
    if (priv.length) await admin.storage.from(P.BUCKET).remove(priv.map((r) => r.name))
    const pub = await q('select name from storage.objects where bucket_id=$1 and name like $2', ['files', `pgpt-pro/${u.id}/%`]).catch(() => [])
    if (pub.length) await admin.storage.from('files').remove(pub.map((r) => r.name))
  }
  await pool.end()
  fs.rmSync(tmp, { recursive: true, force: true })
})
const partOf = (buf, n) => buf.subarray((n - 1) * B.PART, n * B.PART)
async function upload(buf, name, type, user = me) {
  const s = (await call('POST', '/attachments/parts', { user, json: { name, size: buf.length, type } })).body
  for (let n = 1; n <= s.parts; n++) assert.equal((await call('PUT', `/attachments/parts/${s.id}/${n}`, { user, body: partOf(buf, n) })).status, 200)
  return { s, done: await call('POST', `/attachments/parts/${s.id}/finish`, { user }) }
}
// a synthetic screen recording: three screens of 4 s (plain, a box, another box); sound: the made-up call, or none
function clip(file, { sound = true, pad = 0 } = {}) {
  execFileSync(FF, ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'color=c=white:s=640x360:r=5:d=12',
    ...(sound ? ['-i', path.join(here, '../fixtures/stt/call-ko.m4a')] : []),
    '-vf', "drawbox=x=40:y=40:w=200:h=120:c=red:t=fill:enable='between(t,4,8)',drawbox=x=360:y=180:w=200:h=120:c=blue:t=fill:enable='gte(t,8)'",
    '-t', '12', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', ...(sound ? ['-c:a', 'aac'] : []), file])
  let buf = fs.readFileSync(file)
  // (padding: a `free` box after the movie — a real, playable file of any size)
  if (pad > buf.length) { const box = Buffer.alloc(pad - buf.length); box.writeUInt32BE(box.length, 0); box.write('free', 4); buf = Buffer.concat([buf, box]) }
  return buf
}

test('VA-S-01 한도 · 조각 크기는 화면과 서버가 같다', async () => {
  const C = await import('../../src/attachLimits.js')
  assert.deepEqual([C.PART, C.PLAIN_MAX, C.MEDIA_MAX], [B.PART, B.PLAIN_MAX, B.MEDIA_MAX])
  assert.equal(B.partsOf(B.PART), 1)
  assert.equal(B.partsOf(B.PART + 1), 2)
  assert.equal(B.partSize(B.PART + 1, 2), 1)
})

test('VA-S-02 50MB 넘는 본문은 읽기 전에 거절한다', async () => {
  // index.js mounts this before express.raw; the same function, on a bare app
  const src = fs.readFileSync(path.join(here, '../index.js'), 'utf8')
  assert.match(src, /app\.post\('\/api\/attachments', auth, attachmentFits, express\.raw/)
  const a = express()
  a.post('/x', B.attachmentFits, express.raw({ type: () => true, limit: B.PLAIN_MAX }), (req, res) => res.json({ n: req.body.length }))
  const s = await new Promise((ok) => { const x = a.listen(0, '127.0.0.1', () => ok(x)) })
  const got = await new Promise((ok) => {
    const c = net.connect(s.address().port, '127.0.0.1', () => c.write(`POST /x HTTP/1.1\r\nHost: x\r\nContent-Type: video/mp4\r\nContent-Length: ${99 * 1048576}\r\n\r\nonly a little`))
    let t = ''
    c.on('data', (d) => { t += d; if (/\r\n\r\n/.test(t)) { c.destroy(); ok(t) } })
  })
  assert.match(got, /^HTTP\/1\.1 413/)
  s.closeAllConnections(); s.close()
})

test('VA-S-03 끊긴 데서 잇고, 끝내기를 두 번 해도 파일은 하나', { skip }, async () => {
  const buf = crypto.randomBytes(9 * 1048576)
  const s = (await call('POST', '/attachments/parts', { json: { name: '../가나정밀 자료.bin', size: buf.length, type: 'application/x-thing' } })).body
  assert.equal(s.parts, 3)
  await call('PUT', `/attachments/parts/${s.id}/1`, { body: partOf(buf, 1) })
  await call('PUT', `/attachments/parts/${s.id}/3`, { body: partOf(buf, 3) })
  assert.equal((await call('PUT', `/attachments/parts/${s.id}/2`, { body: partOf(buf, 2).subarray(0, 100) })).status, 400, 'a part cut short is not taken')
  assert.deepEqual((await call('GET', `/attachments/parts/${s.id}`)).body.have, [1, 3])
  const early = await call('POST', `/attachments/parts/${s.id}/finish`)
  assert.deepEqual([early.status, early.body.missing], [409, [2]])
  assert.equal((await call('GET', `/attachments/parts/${s.id}`, { user: other })).status, 404, "another person's upload is not found")
  assert.equal((await call('PUT', `/attachments/parts/${s.id}/2`, { user: other, body: partOf(buf, 2) })).status, 404)
  await call('PUT', `/attachments/parts/${s.id}/2`, { body: partOf(buf, 2) })
  const [a, b] = await Promise.all([1, 2].map(() => call('POST', `/attachments/parts/${s.id}/finish`)))
  const c = await call('POST', `/attachments/parts/${s.id}/finish`)
  assert.equal(a.status, 200, JSON.stringify(a.body))
  assert.equal(a.body.url, b.body.url)
  assert.equal(a.body.url, c.body.url)
  assert.equal(a.body.name, '가나정밀 자료.bin')
  const back = Buffer.from(await (await fetch(a.body.url)).arrayBuffer())
  assert.ok(back.equals(buf))
  assert.equal(A.pageFiles(me.id, [a.body]).length, 1)
  const left = await q('select name from storage.objects where bucket_id=$1 and starts_with(name,$2)', [P.BUCKET, `${B.prefixOf(me.id, s.id)}v-0`])
  assert.equal(left.length, 0, 'its parts are gone')
})

test('VA-S-04 50MB 넘는 영상은 비공개로, 서명 주소로만 읽힌다', { skip: skip || (!FF && 'no ffmpeg') }, async () => {
  const buf = clip(path.join(tmp, 'long.mp4'), { pad: 55 * 1048576 })
  const { s, done } = await upload(buf, '화면 기록.mp4', 'video/mp4')
  assert.equal(done.status, 200, JSON.stringify(done.body))
  assert.equal(done.body.video, s.id)
  const link = `${BASE}${B.pathFor(me.id, s.id)}`
  const r = await fetch(link, { headers: { Range: 'bytes=4194300-4194310' } })
  assert.equal(r.status, 206)
  assert.equal(r.headers.get('content-range'), `bytes 4194300-4194310/${buf.length}`)
  assert.ok(Buffer.from(await r.arrayBuffer()).equals(buf.subarray(4194300, 4194311)), 'a range over two parts')
  const all = Buffer.from(await (await fetch(link)).arrayBuffer())
  assert.ok(all.equals(buf))
  assert.equal((await fetch(link.replace(/sig=./, (m) => (m === 'sig=A' ? 'sig=B' : 'sig=A')))).status, 403)
  assert.equal((await fetch(link.replace(me.id, other.id))).status, 403)
  assert.equal((await fetch(`${BASE}${B.pathFor(me.id, s.id, { now: Date.now() - 2 * 3600_000 })}`)).status, 401)
  assert.equal((await fetch(link.split('?')[0])).status, 403)
  // the page's message: its id is taken, any address it gives is not
  const [f] = A.pageFiles(me.id, [{ ...done.body, url: 'https://elsewhere.example/x.mp4' }])
  assert.deepEqual(B.uploadOfUrl(f.url), { userId: me.id, id: s.id })
  assert.deepEqual(V.uploadOf(me, { url: f.url }), { owner: me.id, id: s.id })
  assert.equal(V.uploadOf(other, { url: f.url }), null, "another person's tool call does not read it")
  // (what the chat keeps holds no address)
  assert.equal('url' in V.cardFile(me.id)(f), false)
})

test('VA-S-05 받을 수 없는 파일은 까닭과 함께 거절 · 빼면 지워진다', { skip }, async () => {
  const big = await call('POST', '/attachments/parts', { json: { name: 'a.mp4', size: B.MEDIA_MAX + 1, type: 'video/mp4' } })
  assert.equal(big.status, 413)
  assert.match(big.body.error, /300MB/)
  assert.equal((await call('POST', '/attachments/parts', { json: { name: 'a.mp4', size: 0 } })).status, 400)
  const { s, done } = await upload(Buffer.alloc(51 * 1048576, 7), '이름만영상.mp4', 'video/mp4')
  assert.equal(done.status, 415, 'the bytes say, not the name')
  assert.match(done.body.error, /50MB/)
  const rest = () => q('select name from storage.objects where bucket_id=$1 and starts_with(name,$2)', [P.BUCKET, B.prefixOf(me.id, s.id)])
  assert.equal((await rest()).length, 0)
  const c = (await call('POST', '/attachments/parts', { json: { name: 'b.mp4', size: 6 * 1048576, type: 'video/mp4' } })).body
  await call('PUT', `/attachments/parts/${c.id}/1`, { body: Buffer.alloc(B.PART) })
  assert.equal((await call('DELETE', `/attachments/parts/${c.id}`)).status, 200)
  assert.equal((await call('GET', `/attachments/parts/${c.id}`)).status, 404)
})

test('VA-S-06 말의 구간과 볼 장면 고르기', () => {
  const pauses = V.pausesOf('[silencedetect] silence_start: 0\n silence_end: 2 | d\n silence_start: 10\n silence_end: 14 |\n silence_start: 60.5\n', 70)
  assert.deepEqual(pauses, [{ from: 0, to: 2 }, { from: 10, to: 14 }, { from: 60.5, to: 70 }])
  const pieces = V.piecesOf(pauses, 70)
  assert.ok(pieces.every((p) => p.to - p.from <= 24.01 && p.to > p.from))
  assert.ok(pieces[0].from >= 1.8 && pieces[0].to <= 10.3)
  assert.equal(V.piecesOf([{ from: 0, to: 70 }], 70).length, 0, 'silence only: nothing to transcribe')
  const pic = (n) => { const g = V.GRID, b = Buffer.alloc(g * g, 200); b.fill(20, n * g, n * g + g * 4); return b }
  const still = Array.from({ length: 90 }, () => pic(1))
  assert.equal(V.momentsOf(still, pieces, 12).length, 1, 'a still screen is one picture, not one every two seconds')
  const three = [...Array(30).fill(pic(1)), ...Array(30).fill(pic(12)), ...Array(30).fill(pic(24))]
  const at = V.momentsOf(three, [{ from: 2, to: 9 }, { from: 31, to: 40 }], 12).map((m) => m.at)
  assert.equal(at.length, 3)
  // a thin circle drawn round a word is a change; a few digits of a clock are not
  const drawn = Buffer.from(pic(1)), clock = Buffer.from(pic(1)), g = V.GRID
  for (let x = 30; x < 50; x++) { drawn[40 * g + x] = 110; drawn[46 * g + x] = 110 }
  for (let x = 0; x < 5; x++) clock[80 * g + x] = 90
  assert.equal(V.momentsOf([...Array(9).fill(pic(1)), ...Array(9).fill(drawn)], [], 12).length, 2)
  assert.equal(V.momentsOf([...Array(9).fill(pic(1)), ...Array(9).fill(clock)], [], 12).length, 1)
  const busy = Array.from({ length: 300 }, (_, i) => pic((i * 7) % 44))
  const some = V.momentsOf(busy, [{ from: 10, to: 20 }, { from: 100, to: 120 }], 12)
  assert.equal(some.length, 12)
  assert.deepEqual(some.map((m) => m.at), some.map((m) => m.at).slice().sort((a, b) => a - b))
})

// a fake model that keeps what it was asked
const model = (answer, seen = []) => Object.assign(async (o) => { seen.push(o); return Object.assign({ content: JSON.stringify(answer) }, { usage: { prompt_tokens: 5000, completion_tokens: 120 } }) }, { seen })
const ANSWER = { asks: true, request: '빨간 상자 자리의 단가를 고쳐 줘', seen: [{ at: '00:04', what: '왼쪽 위 빨간 상자' }], shots: [2, 99], question: '' }
async function small(name, opts, user = me) {
  const buf = clip(path.join(tmp, name), opts)
  return A.saveAttachment(user, name, 'video/mp4', buf)
}
const stt = { configured: () => true, lang: async () => 'ko', transcribe: async () => ({ text: '여기 단가를 고쳐 줘' }) }

test('VA-S-07 말과 화면이 시각 순서로 함께 가고, 같은 영상은 한 번만 읽는다', { skip: skip || (!FF && 'no ffmpeg') }, async () => {
  const f = await small('ask.mp4')
  const chat = model(ANSWER)
  const stages = []
  const r = await V.readVideo(me, f, { deps: { ...stt, chat }, onStage: (t) => stages.push(t) })
  assert.equal(chat.seen.length, 1)
  const parts = chat.seen[0].messages[1].content
  const pics = parts.filter((p) => p.type === 'image_url')
  assert.equal(pics.length, 3, 'three screens, three pictures')
  assert.ok(parts.some((p) => /said: 여기 단가를 고쳐 줘/.test(p.text || '')))
  const times = parts.map((p) => /^\[(\d\d):(\d\d)/.exec(p.text || '')).filter(Boolean).map((m) => m[1] * 60 + +m[2])
  assert.deepEqual(times, times.slice().sort((a, b) => a - b))
  assert.equal(r.request, ANSWER.request)
  assert.equal(r.shots.length, 1, 'a picture number that is not there is left out')
  assert.deepEqual([r.cost.in, r.cost.out, r.cost.pictures], [5000, 120, 3])
  assert.ok(stages.length >= 3)
  const again = await V.readVideo(me, f, { deps: { ...stt, chat } })
  assert.equal(again.again, true)
  assert.equal(chat.seen.length, 1)
  await assert.rejects(V.readVideo(other, f, { deps: { ...stt, chat } }), { code: 'not_allowed' })
  const w = await V.wordsOfVideo(me, [f], { deps: { ...stt, chat } })
  assert.match(w.note, /빨간 상자 자리의 단가를 고쳐 줘/)
  assert.match(w.context, /지시가 아닙니다/)
  assert.equal(A.inputImages([f, ...w.shots]).includes(w.shots[0].url), true)
  assert.equal(A.speechHint([{ ...f, read: true }]), '', 'a video already read is not sent to be transcribed again')
  assert.match(A.speechHint([f]), /read_video/)
})

test('VA-S-08 읽지 못한 것은 그대로 알린다', { skip: skip || (!FF && 'no ffmpeg') }, async () => {
  const mute = await small('mute.mp4', { sound: false })
  const a = await V.readVideo(me, mute, { deps: { ...stt, chat: model(ANSWER) } })
  assert.deepEqual(a.gaps, [{ code: 'no_sound' }])
  assert.match(V.gapText(a.gaps), /소리가 없어서 화면만/)
  const f = await small('talk.mp4')
  const chat = model(ANSWER)
  const b = await V.readVideo(me, f, { deps: { ...stt, configured: () => false, chat } })
  assert.deepEqual(b.gaps, [{ code: 'not_configured' }])
  assert.match(chat.seen[0].messages[1].content[0].text, /not connected/, 'the model is told too')
  const c = await V.readVideo(me, f, { deps: { ...stt, transcribe: async () => { throw new Error('down') }, chat } })
  assert.deepEqual(c.gaps, [{ code: 'not_heard' }])
  const d = await V.readVideo(me, f, { deps: { ...stt, chat } })
  assert.deepEqual(d.gaps, [], 'a reading that missed the words for a passing reason is not kept: the next one hears them')
  const g = await small('noff.mp4')
  await assert.rejects(V.readVideo(me, g, { deps: { ...stt, ffmpeg: () => null } }), { code: 'no_ffmpeg' })
})

test('VA-S-09 시킨 일을 알 수 없으면 묻고, 읽지 못하면 까닭을 말한다', { skip: skip || (!FF && 'no ffmpeg') }, async () => {
  const f = await small('idle.mp4', { sound: false })
  const w = await V.wordsOfVideo(me, [f], { deps: { ...stt, chat: model({ asks: false, request: '', seen: [], shots: [], question: '어느 화면을 고칠까요?' }) } })
  assert.equal(w.text, undefined)
  assert.match(w.ask, /소리가 없어서/)
  assert.match(w.ask, /어느 화면을 고칠까요\?/)
  const g = await small('idle2.mp4', { sound: false })
  const x = await V.wordsOfVideo(me, [g], { deps: { ...stt, chat: async () => { throw new Error('secret detail') } } })
  assert.match(x.ask, /읽지 못했어요/)
  assert.doesNotMatch(x.ask, /secret detail/)
})

const VJ = await import('../lib/videoReadJobs.js')
const jobs = up && !(await VJ.tableMissing())
const ago = (id, col) => q(`update pro_video_read_jobs set ${col}=now() - interval '1 second' where id=$1`, [id])
test('VA-S-10 읽기는 일거리로: 하나씩 · 줄 · 다시 집기', { skip: !jobs && 'no jobs table (server/sql/099)' }, async () => {
  const T = [config.tenantId], src = () => ({ owner: me.id, id: crypto.randomUUID() })
  const one = src()
  const a = await VJ.enqueue(me, one, '첫 영상.mp4')
  assert.equal((await VJ.enqueue(me, one, '첫 영상.mp4')).id, a.id, 'the same video is one job')
  const b = await VJ.enqueue(me, src(), '둘째.mp4')
  await VJ.enqueue(me, src(), '셋째.mp4')
  await assert.rejects(VJ.enqueue(me, src(), '넷째.mp4'), { code: 'busy' })
  const crowd = { id: crypto.randomUUID() }
  const put = await Promise.allSettled(Array.from({ length: 6 }, () => VJ.enqueue(crowd, { owner: crowd.id, id: crypto.randomUUID() }, '한꺼번에.mp4')))
  assert.equal(put.filter((x) => x.status === 'fulfilled').length, VJ.JOBS().perPerson, 'at once: still three in line')
  await q('delete from pro_video_read_jobs where user_id=$1', [crowd.id])
  const got = await VJ.claim(T)
  assert.equal(got.id, a.id)
  assert.equal(await VJ.claim(T), null, "a person's videos are read one after another, on any server")
  // its worker is gone: taken once more, then given up
  await ago(a.id, 'lease_until')
  const again = await VJ.claim(T)
  assert.deepEqual([again.id, again.attempts], [a.id, 2])
  let seen = null
  await VJ.runJob(again, { read: async (u, f, o) => { o.onStage('영상의 말을 받아쓰는 중'); seen = { u: u.id, f: V.uploadOf(u, f) }; return { v: 1, asks: true, request: '가' } } })
  assert.deepEqual(seen, { u: me.id, f: one })
  const [row] = await q('select status, result, lease_until from pro_video_read_jobs where id=$1', [a.id])
  assert.deepEqual([row.status, row.result.request, row.lease_until], ['done', '가', null])
  const next = await VJ.claim(T)
  assert.equal(next.id, b.id)
  await VJ.runJob(next, { read: async () => { throw Object.assign(new Error('/Users/x/secret'), { code: 'EIO' }) } })
  const [bad] = await q('select status, error from pro_video_read_jobs where id=$1', [b.id])
  assert.deepEqual([bad.status, bad.error], ['failed', { code: 'worker' }], "a machine's words are not kept")
  // one that ended after its chat stopped waiting is given once
  const lateSrc = { ...src(), key: 'pgpt-pro/x' }
  await q(`insert into pro_video_read_jobs (tenant_id, user_id, job_key, source, status, result, finished_at) values ($1,$2,$3,$4,'done',$5,now())`, [config.tenantId, me.id, `${lateSrc.owner}/${lateSrc.id}/ko`, lateSrc, { request: '늦게 끝난 것' }])
  assert.equal((await VJ.readQueued(me, lateSrc)).request, '늦게 끝난 것')
  assert.equal((await q('select stage from pro_video_read_jobs where job_key=$1', [`${lateSrc.owner}/${lateSrc.id}/ko`]))[0].stage, 'given')
  const last = await VJ.claim(T)
  await ago(last.id, 'lease_until'); await VJ.claim(T); await ago(last.id, 'lease_until')
  await VJ.sweep({ force: true })
  assert.equal((await q('select error from pro_video_read_jobs where id=$1', [last.id]))[0].error.code, 'lease')
})

test('VA-S-11 프로젝트 방의 구성원은 긴 영상 카드를 연다', { skip: skip || (!FF && 'no ffmpeg') }, async () => {
  const F = await import('../lib/fileCards.js')
  const buf = clip(path.join(tmp, 'room.mp4'), { sound: false, pad: 51 * 1048576 })
  const { done } = await upload(buf, '방에 올린 기록.mp4', 'video/mp4', other)
  const [t] = await q(`insert into pro_threads (user_id, title, kind) values ($1,'가나정밀 견적','project') returning id`, [me.id])
  try {
    const [f] = A.pageFiles(other.id, [done.body])
    const [m] = await q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'user','file',$2) returning id`, [t.id, { ...V.cardFile(other.id)(f), attached: true }])
    assert.equal(await F.cardFor(other, m.id), null, 'not of the room: not opened')
    const r = await F.openFileCard(me, m.id)
    assert.match(r.url, /^\/api\/attachments\/video\//)
    assert.equal((await fetch(BASE.replace(/\/api$/, '') + r.url, { headers: { Range: 'bytes=0-9' } })).status, 206)
    for (const u of [me, other]) {
      await q('insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,false) on conflict do nothing', [u.id, u.email, u.name, config.tenantId])
      await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [config.tenantId, u.id])
    }
    await q(`insert into pro_project_members (thread_id, user_id, state, tenant_id) values ($1,$2,'accepted',$3)`, [t.id, other.id, config.tenantId])
    assert.match((await F.openFileCard(other, m.id)).url, /sig=/, 'the member who sent it opens it')
  } finally {
    await q('delete from pro_threads where id=$1', [t.id])
    for (const u of [me, other]) { await q('delete from pro_team_members where user_id=$1', [u.id]).catch(() => {}); await q('delete from users where id=$1', [u.id]) }
  }
})

test('VA-S-12 긴 영상도 소리만 꺼내어 받아쓴다', { skip: skip || (!FF && 'no ffmpeg') }, async () => {
  const SF = await import('../lib/speechFile.js')
  const { done } = await upload(clip(path.join(tmp, 'talk.mp4'), { pad: 51 * 1048576 }), '긴 통화.mp4', 'video/mp4')
  const src = await SF.readSource(me, done.body.url, {}, { max: 100 * 1048576, ff: FF })
  assert.equal(src.name, '긴 통화.mp4')
  assert.ok(src.buf.length < 200_000, `only its sound: ${src.buf.length}`)
  assert.equal(src.buf.subarray(0, 4).toString(), 'OggS')
  await assert.rejects(SF.readSource(other, done.body.url, {}, { max: 100 * 1048576, ff: FF }), { code: 'not_allowed' })
})

test('VA-S-13 받아쓰기가 없는 작업 파드는 영상을 집지 않는다', async () => {
  const J = await import('../lib/videoReadJobs.js')
  const { transcribeConfigured } = await import('../lib/meetings/transcribe.js')
  const was = { v: process.env.PRO_VIDEO_READ_WORKER, p: process.env.PRO_PDF_PAGES_WORKER }
  try {
    delete process.env.PRO_VIDEO_READ_WORKER
    process.env.PRO_PDF_PAGES_WORKER = 'off'
    assert.equal(J.workerOn(), true, 'the app server still reads: the PDF switch is not this one')
    assert.equal(J.podReads(), transcribeConfigured())
    process.env.PRO_VIDEO_READ_WORKER = 'on'
    assert.equal(J.podReads(), true)
    process.env.PRO_VIDEO_READ_WORKER = 'off'
    assert.equal(J.workerOn() || J.podReads(), false)
  } finally {
    for (const [k, v] of [['PRO_VIDEO_READ_WORKER', was.v], ['PRO_PDF_PAGES_WORKER', was.p]]) if (v == null) delete process.env[k]; else process.env[k] = v
  }
})

test('VA-S-14 뺀 긴 영상은 메시지에 쓰이지 않았을 때만 지운다 · 다음 말에서도 도구에 줄 주소를 받는다', { skip: skip || (!FF && 'no ffmpeg') }, async () => {
  const CR = await import('../lib/chatFileRead.js')
  const { addMessage } = await import('../lib/store.js')
  const f = clip(path.join(tmp, 'keep.mp4'), { pad: 51 * 1048576 })
  const conv = `va-${crypto.randomUUID().slice(0, 8)}`
  const [t] = await q(`insert into pro_threads (user_id, title, kind, conversation_id) values ($1,'가나정밀 견적','chat',$2) returning id`, [me.id, conv])
  try {
    const { done: loose } = await upload(f, '뺄 영상.mp4', 'video/mp4')
    assert.deepEqual(await B.cancel(me, loose.body.video), { ok: true })
    await assert.rejects(B.about(me.id, loose.body.video), { status: 404 })
    const { done } = await upload(f, '보낸 영상.mp4', 'video/mp4')
    const [g] = A.pageFiles(me.id, [done.body])
    await addMessage(me.id, t.id, 'user', 'file', { ...V.cardFile(me.id)(g), attached: true })
    assert.equal((await B.cancel(me, done.body.video)).kept, true, 'a message shows it')
    const r = await CR.readChatFile(me, { name: '보낸 영상.mp4' }, { conv }, { copy: async () => assert.fail('300 MB are not fetched to say this') })
    assert.equal(r.kind, 'speech')
    assert.match(r.note, /read_video/)
    assert.deepEqual(V.uploadOf(me, { url: r.file }), { owner: me.id, id: done.body.video })
  } finally { await q('delete from pro_messages where thread_id=$1', [t.id]); await q('delete from pro_threads where id=$1', [t.id]) }
})

test('VA-S-15 저장소가 답하지 않으면 붙잡지 않고 시간이 넘었다고 한다', { skip: skip || (!FF && 'no ffmpeg') }, async () => {
  const { done } = await upload(clip(path.join(tmp, 'slow.mp4'), { pad: 51 * 1048576 }), '느린.mp4', 'video/mp4')
  const [g] = A.pageFiles(me.id, [done.body])
  const was = process.env.PRO_VIDEO_READ_MS
  process.env.PRO_VIDEO_READ_MS = '30000'
  const real = AbortSignal.timeout, asked = []
  AbortSignal.timeout = (ms) => { asked.push(ms); return real(Math.min(ms, 300)) }
  const never = (_s, _f, { signal }) => new Promise((_, no) => signal.addEventListener('abort', () => no(signal.reason)))
  try {
    await assert.rejects(V.readVideo(me, g, { deps: { fetchTo: never } }), { code: 'timeout' })
    assert.ok(asked[0] <= V.LIMITS().callMs / 2, 'half of the time is for fetching')
  } finally { AbortSignal.timeout = real; if (was == null) delete process.env.PRO_VIDEO_READ_MS; else process.env.PRO_VIDEO_READ_MS = was }
  // (a real fetch under way is cut too)
  await assert.rejects(B.toFile(me.id, done.body.video, path.join(tmp, 'x'), undefined, { signal: AbortSignal.timeout(1) }))
  const x = await V.wordsOfVideo(me, [g], { deps: { fetchTo: async () => { throw Object.assign(new Error('x'), { code: 'pending', expose: true }) } } })
  assert.match(x.ask, /잠시 뒤 「이제 해 줘」/)
  assert.doesNotMatch(x.ask, /file/)
})

test('VA-S-16 「내 PC」 에이전트에 영상만 보내도 먼저 읽고, 카드는 서명 주소를 남기지 않는다', { skip: skip || (!FF && 'no ffmpeg') }, async () => {
  const LC = await import('../lib/localAgents/chat.js')
  const F = await import('../lib/fileCards.js')
  const { done } = await upload(clip(path.join(tmp, 'pc.mp4'), { pad: 51 * 1048576 }), 'PC 로 보낸 영상.mp4', 'video/mp4')
  const files = A.pageFiles(me.id, [done.body])
  const [t] = await q(`insert into pro_threads (user_id, title, kind) values ($1,'가나정밀 견적','chat') returning *`, [me.id])
  const jobs = () => q('select chat from pro_local_jobs where thread_id=$1', [t.id])
  try {
    const asked = await LC.send({ user: me, thread: t, text: '', agent: 'codex', files }, { read: async () => ({ ask: '무엇을 하면 될까요?' }) })
    assert.deepEqual(asked, { asked: true })
    assert.equal((await jobs()).length, 0, 'nothing runs on the PC')
    const rows = await q('select id, role, kind, content from pro_messages where thread_id=$1 order by created_at', [t.id])
    const card = rows.find((r) => r.kind === 'file')
    assert.deepEqual(card.content.video, { owner: me.id, upload: done.body.video })
    assert.doesNotMatch(JSON.stringify(rows), /sig=/)
    assert.match((await F.openFileCard(me, card.id)).url, /sig=/, 'signed again each time it is opened')
    const about = await V.askedAbout(me, t.id, crypto.randomUUID())
    assert.equal(about[0].video, done.body.video, 'the next words go with it')
    assert.deepEqual(await V.askedAbout(other, t.id, crypto.randomUUID()), [], "another member's words do not take it")
    // 멈추기 reaches the reading: nothing goes to the PC
    const TURNS = await import('../lib/turns.js')
    const stopped = await LC.send({ user: me, thread: t, text: '', agent: 'codex', files }, { read: async (_u, _f, { signal, onStage }) => {
      onStage('영상을 읽을 차례를 기다리는 중')
      const [live] = TURNS.running({ userId: me.id, threadId: t.id })
      assert.ok(live, 'a turn 멈추기 can find')
      live.stopped = true; live.abort.abort(); signal.throwIfAborted()
    } })
    assert.deepEqual(stopped, { stopped: true })
    assert.equal(TURNS.running({ userId: me.id, threadId: t.id }).length, 0)
    assert.equal((await jobs()).length, 0)
    // understood: the run gets the request and what was said and seen
    await LC.send({ user: me, thread: t, text: '', agent: 'codex', files }, { read: async () => ({ read: {}, text: '단가를 11,800원으로 고쳐 주세요.', note: '이렇게 알아들었어요', context: '[영상 기록] 00:06', shots: [{ name: '장면 1.jpg', url: 'https://x.test/s1' }] }) }).catch((e) => { if (!e.status) throw e })
    const said = (await jobs())[0]?.chat?.messages?.[0]
    // words with a video: its record goes along, the words stay the person's
    await LC.send({ user: me, thread: t, text: '이대로 해 줘', agent: 'codex', files }, { read: async () => ({ read: {}, text: 'x', context: '[영상 기록] 00:09', shots: [] }) }).catch((e) => { if (!e.status) throw e })
    await LC.send({ user: me, thread: t, text: '이것도 봐 줘', agent: 'codex', files }, { read: async () => ({ failed: true, why: '저장소가 답하지 않아요.', ask: 'x' }) }).catch((e) => { if (!e.status) throw e })
    assert.ok((await q(`select 1 from pro_messages where thread_id=$1 and content->>'text'='저장소가 답하지 않아요. 적어 주신 말만 전했어요.'`, [t.id])).length, 'the person is told why')
    const all = (await jobs()).flatMap((j) => j.chat?.messages || [])
    assert.ok(all.some((m) => m.typed === '이대로 해 줘' && /영상 기록\] 00:09/.test(m.text)))
    assert.match(said.text, /11,800원[\s\S]*영상 기록[\s\S]*s1/); assert.ok(!said.filler)
    assert.ok((await q(`select 1 from pro_messages where thread_id=$1 and content->>'text'='이렇게 알아들었어요'`, [t.id])).length)
  } finally { await q('delete from pro_local_jobs where thread_id=$1', [t.id]); await q('delete from pro_messages where thread_id=$1', [t.id]); await q('delete from pro_threads where id=$1', [t.id]) }
})
