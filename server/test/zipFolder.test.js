// ZIP 을 폴더처럼 — 원본을 찾고(권한은 원본 그대로) 임시 캐시에 두고, 목록 · 항목 하나 · 서명 주소 · 정리 (change zip-as-folder, lib/zipFolder.js).
// 원본(메일 첨부 · 파일 카드 · 공유 폴더 파일)은 대역 sourceOf 로 준다 — 실제 원본의 권한 확인은 e2e F-ZIP-07(HTTP, 자체 스택)에서 본다.
//   ZIP-U-09 캐시: 압축 파일은 한 번만 가져오고, 항목은 연 그것 하나만 풀어 두며 다시 열면 그 사본을 쓴다
//   ZIP-U-10 한도: 압축 파일 크기(413) · 큰 항목은 디스크에 두지 않고 풀면서 보낸다 · 암호 · 깨진 ZIP 은 까닭과 함께
//   ZIP-U-11 권한: 원본을 볼 수 없는 사람은 다른 사람이 이미 캐시에 둔 것이라도 목록 · 항목 · 편집기 사본을 받지 못한다
//   ZIP-U-12 서명 주소: 그 사람 · 그 원본 · 그 항목 · 기한 — 하나라도 바뀌면 bad, 지나면 expired
//   ZIP-U-13 정리: 오래 안 쓴 캐시 폴더 · 읽는 중인 폴더는 남김 · 한도를 넘으면 오래된 것부터
//   ZIP-U-14 편집기 사본: 문서 형식만, 그 사람의 비공개 키(zip/<회사>/<사람>/…)로 한 번 올리고 서명 주소
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { makeZip } from './fixtures/zipMake.mjs'

process.env.PRO_ZIP_CACHE_SWEEP = '0'
const ZF = await import('../lib/zipFolder.js')
const root = fs.mkdtempSync(path.join(os.tmpdir(), 'zipfolder-'))
test.after(() => fs.rmSync(root, { recursive: true, force: true }))
const MB = 1024 * 1024
const CSV = '이름,회사\n윤가람,가나정밀\n'
const A = { id: '11111111-1111-4111-8111-111111111111' }
const B = { id: '22222222-2222-4222-8222-222222222222' }
const FROM = { kind: 'mail', card: '33333333-3333-4333-8333-333333333333', i: 0 }
let k = 0
// a source only A may read (as the original's check): fetches counted
function fixture(buf, { who = [A.id] } = {}) {
  const s = { fetches: 0, id: `p:test/${++k}` }
  s.sourceOf = async (user) => {
    if (!who.includes(user.id)) throw Object.assign(new Error('첨부를 찾지 못했어요.'), { status: 404 })
    return { id: s.id, name: '가나정밀 자료.zip', fetchTo: async (file, max) => { s.fetches++; if (buf.length > max) throw Object.assign(new Error('big'), { status: 413, code: 'archive_big' }); fs.writeFileSync(file, buf, { flag: 'wx' }) } }
  }
  return s
}
const opts = (s, more = {}) => ({ deps: { sourceOf: s.sourceOf, ...(more.deps || {}) }, cache: { ...ZF.CACHE, dir: path.join(root, 'cache'), ...(more.cache || {}) }, limits: { ...ZF.LIMITS, ...(more.limits || {}) } })
const ZIP = makeZip([{ name: '가나정밀 리드 목록.csv', data: CSV }, { name: '견적/견적서.pdf', data: '%PDF-1.4 x', method: 0 }, { name: '견적/메모.txt', data: '메모' }])

test('ZIP-U-09 캐시: 압축 파일은 한 번, 항목은 연 것 하나만 풀어 두고 다시 쓴다', async () => {
  const s = fixture(ZIP)
  const o = opts(s)
  const l = await ZF.list(A, FROM, o)
  assert.equal(l.name, '가나정밀 자료.zip')
  assert.deepEqual(l.entries.map((e) => e.path), ['가나정밀 리드 목록.csv', '견적/견적서.pdf', '견적/메모.txt'])
  assert.equal(l.count, 3)
  await ZF.list(A, FROM, o)
  assert.equal(s.fetches, 1)
  const ln = await ZF.link(A, FROM, '가나정밀 리드 목록.csv', o)
  assert.match(ln.url, /^\/zip\/raw\?f=[\w-]+&e=[\w-]+&u=11111111-1111-4111-8111-111111111111&exp=\d+&sig=[\w-]{43}$/)
  assert.match(ln.download, /&d=1&sig=/)
  const dir = ZF.dirFor(s.id, { dir: o.cache.dir })
  assert.equal(fs.readdirSync(path.join(dir, 'e')).length, 1, '연 항목 하나만 풀려 있다')
  const r1 = await ZF.rawOf(A, FROM, '가나정밀 리드 목록.csv', o)
  r1.release()
  assert.equal(fs.readFileSync(r1.file, 'utf8'), CSV)
  const before = fs.statSync(r1.file).mtimeMs
  const r2 = await ZF.rawOf(A, FROM, '가나정밀 리드 목록.csv', o)
  r2.release()
  assert.equal(r2.file, r1.file)
  assert.equal(fs.statSync(r2.file).mtimeMs, before, '다시 열면 풀어 둔 사본을 쓴다')
  assert.equal(s.fetches, 1)
  await assert.rejects(ZF.link(A, FROM, '없는 파일.txt', o), { status: 404, code: 'no_entry' })
  await assert.rejects(ZF.link(A, FROM, '견적', o), { status: 404 })
})

test('ZIP-U-10 한도: 압축 파일 크기 · 큰 항목은 흘려보냄 · 암호 · 깨진 ZIP', async () => {
  const s = fixture(ZIP)
  await assert.rejects(ZF.list(A, FROM, opts(s, { limits: { maxArchive: 100 } })), { status: 413 })
  // (rows that do not pack too well: a real list, not a bomb)
  const rows = Array.from({ length: 120000 }, (_, i) => `${i},${(i * 7919) % 100003}\n`).join('')
  const big = fixture(makeZip([{ name: 'big.csv', data: rows }]))
  const o = opts(big, { cache: { keepEntry: 1 * MB } })
  const r = await ZF.rawOf(A, FROM, 'big.csv', o)
  assert.equal(r.file, undefined)
  const out = []
  for await (const c of await r.stream()) out.push(c)
  r.release()
  assert.equal(Buffer.concat(out).toString('utf8'), rows)
  assert.equal(fs.existsSync(path.join(ZF.dirFor(big.id, { dir: o.cache.dir }), 'e')), false, '디스크에 두지 않았다')
  const enc = fixture(makeZip([{ name: '계약서.pdf', data: 'x', encrypted: true }, { name: '목록.txt', data: 'y' }]))
  const l = await ZF.list(A, FROM, opts(enc))
  assert.equal(l.encrypted, true)
  assert.equal(l.entries[0].why, 'encrypted')
  await assert.rejects(ZF.link(A, FROM, '계약서.pdf', opts(enc)), (e) => e.status === 422 && e.code === 'encrypted' && /암호/.test(e.message))
  const broken = fixture(Buffer.from('not a zip at all'))
  await assert.rejects(ZF.list(A, FROM, opts(broken)), (e) => e.status === 422 && e.code === 'broken' && /깨져/.test(e.message))
  const bomb = fixture(makeZip([{ name: 'a.bin', data: 'x', size: 600 * MB }]))
  await assert.rejects(ZF.list(A, FROM, opts(bomb)), (e) => e.status === 413 && e.code === 'too_big')
  const lying = fixture(makeZip([{ name: 'liar.txt', data: Buffer.alloc(50000, 0x61), size: 10 }]))
  await assert.rejects(ZF.link(A, FROM, 'liar.txt', opts(lying)), (e) => e.status === 422 && e.code === 'broken')
})

test('ZIP-U-11 권한: 원본을 볼 수 없는 사람은 캐시에 있어도 받지 못한다', async () => {
  const s = fixture(ZIP)
  const o = opts(s)
  await ZF.list(A, FROM, o)
  await ZF.link(A, FROM, '견적/메모.txt', o)
  await assert.rejects(ZF.list(B, FROM, o), { status: 404 })
  await assert.rejects(ZF.link(B, FROM, '견적/메모.txt', o), { status: 404 })
  await assert.rejects(ZF.rawOf(B, FROM, '견적/메모.txt', o), { status: 404 })
  await assert.rejects(ZF.editor(B, FROM, '견적/견적서.pdf', o), { status: 404 })
})

test('ZIP-U-12 서명 주소 — 사람 · 원본 · 항목 · 기한', () => {
  const key = ZF.linkKeyOf('secret')
  const now = Date.UTC(2026, 11, 9, 6, 0, 0)
  const folder = { kind: 'folder', slug: 'ganajm-sales', path: '자료/리드 묶음.zip', ref: 'main' }
  const u = ZF.signEntry({ key, tenant: 't1', from: folder, path: '하위/리드.csv', userId: A.id, now })
  const qs = Object.fromEntries(new URL(`http://x${u}`).searchParams)
  assert.deepEqual(ZF.verifyEntry({ key, tenant: 't1', ...qs, now }), { v: 'ok', from: folder, path: '하위/리드.csv', download: false })
  assert.equal(ZF.verifyEntry({ key, tenant: 't2', ...qs, now }).v, 'bad', '다른 회사')
  assert.equal(ZF.verifyEntry({ key, tenant: 't1', ...qs, u: B.id, now }).v, 'bad', '다른 사람')
  assert.equal(ZF.verifyEntry({ key, tenant: 't1', ...qs, e: Buffer.from('하위/다른.csv').toString('base64url'), now }).v, 'bad', '다른 항목')
  assert.equal(ZF.verifyEntry({ key, tenant: 't1', ...qs, f: ZF.fromToken({ ...folder, path: '자료/다른.zip' }), now }).v, 'bad', '다른 원본')
  assert.equal(ZF.verifyEntry({ key, tenant: 't1', ...qs, d: '1', now }).v, 'bad', '보기 주소를 내려받기로')
  assert.equal(ZF.verifyEntry({ key, tenant: 't1', ...qs, now: now + 60 * 60_000 }).v, 'expired')
  assert.deepEqual(ZF.fromOfToken(ZF.fromToken({ kind: 'mail', card: FROM.card, i: 2, room: 'room-1' })), { kind: 'mail', card: FROM.card, i: 2, room: 'room-1' })
  assert.throws(() => ZF.fromOf({ kind: 'mail', card: 'x', i: 0 }), { status: 400 })
  assert.throws(() => ZF.fromOf({ kind: 'folder', slug: '../etc', path: 'a.zip' }), { status: 400 })
})

test('ZIP-U-13 정리: 오래 안 쓴 것 · 읽는 중인 것은 남김 · 한도를 넘으면 오래된 것부터', async () => {
  const dir = path.join(root, 'sweep')
  const mk = (name, ageMin, bytes) => {
    const d = path.join(dir, 't', name)
    fs.mkdirSync(d, { recursive: true })
    fs.writeFileSync(path.join(d, 'archive.zip'), Buffer.alloc(bytes))
    const t = new Date(Date.now() - ageMin * 60_000)
    fs.utimesSync(d, t, t)
    return d
  }
  const old = mk('old', 120, 10)
  const a = mk('a', 30, 3 * MB)
  const b = mk('b', 20, 3 * MB)
  const c = mk('c', 1, 3 * MB)
  const r = await ZF.sweep({ dir, keepMs: 60 * 60_000, maxBytes: 7 * MB, removeCopies: async () => 0 })
  assert.equal(fs.existsSync(old), false, '한 시간 넘게 안 쓴 것')
  assert.equal(fs.existsSync(a), false, '한도를 넘어 가장 오래된 것')
  assert.equal(fs.existsSync(b) && fs.existsSync(c), true)
  assert.equal(r.removed, 2)
})

test('ZIP-U-14 편집기 사본: 문서 형식만, 그 사람의 비공개 키로 한 번', async () => {
  const s = fixture(ZIP)
  const put = []
  const store = new Set()
  const o = opts(s, { deps: { exists: async (key) => store.has(key), put: async (key, buf, type) => { store.add(key); put.push({ key, size: buf.length, type }) }, signedUrl: async (key, ttl) => `http://storage.test/sign/${key}?ttl=${ttl}` } })
  const r = await ZF.editor(A, FROM, '견적/견적서.pdf', o)
  assert.match(r.url, /^http:\/\/storage\.test\/sign\/zip\/[\w.-]+\/11111111-1111-4111-8111-111111111111\/[0-9a-f]{24}\/[0-9a-f]{24}\.pdf\?ttl=600$/)
  await ZF.editor(A, FROM, '견적/견적서.pdf', o)
  assert.equal(put.length, 1)
  assert.deepEqual([put[0].size, put[0].type], [10, 'application/pdf'])
  await assert.rejects(ZF.editor(A, FROM, '견적/메모.txt', o), { status: 400, code: 'not_editor' })
})
