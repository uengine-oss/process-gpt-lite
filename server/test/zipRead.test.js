// ZIP 을 폴더처럼 — 압축 파일의 중앙 디렉터리만 읽어 목록을 만들고, 항목 하나만 푼다 (change openspec/changes/zip-as-folder, lib/zipRead.js).
//   ZIP-U-01 목록: 폴더 구조(하위 폴더 · 빈 폴더) · 크기, 파일의 데이터는 읽지 않는다(중앙 디렉터리만)
//   ZIP-U-02 한글 이름: UTF-8 표시 · 표시 없는 UTF-8(맥) · CP949(옛 윈도) · Info-ZIP 유니코드 경로 필드
//   ZIP-U-03 경로 탈출(../) · 절대 경로(/ · C:) · 제어 문자 · 링크 항목은 파일로 열지 않는다(why)
//   ZIP-U-04 폭탄 한도: 항목 수 · 풀린 합(전체 거절) · 항목 하나 크기 · 압축 비율(그 항목만)
//   ZIP-U-05 암호 걸린 항목(플래그 · AES) · 모르는 압축 방식
//   ZIP-U-06 깨진 ZIP: 끝 레코드 없음 · 디렉터리가 파일 밖 · 디렉터리 서명이 틀림
//   ZIP-U-07 항목 하나 풀기: 저장 · deflate, 그 항목의 바이트만 · CRC 확인, 말한 크기보다 길게 풀리면 멈춤(broken)
//   ZIP-U-08 ZIP64 끝 레코드 · 주석이 붙은 ZIP · 맥이 넣는 __MACOSX · .DS_Store 는 목록에서 뺀다
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import * as Z from '../lib/zipRead.js'
import { makeZip, cp949Bytes } from './fixtures/zipMake.mjs'

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'zipread-'))
test.after(() => fs.rmSync(dir, { recursive: true, force: true }))
let n = 0
const file = (buf) => { const f = path.join(dir, `z${++n}.zip`); fs.writeFileSync(f, buf); return f }
const read = async (s) => { const out = []; for await (const c of s) out.push(c); return Buffer.concat(out) }
const CSV = '이름,회사,연락처\n윤가람,가나정밀,010-0000-0000\n정하윤,가나정밀,010-0000-0001\n'

test('ZIP-U-01 목록: 폴더 구조 · 크기 · 빈 폴더 — 파일 데이터는 읽지 않는다', async () => {
  const f = file(makeZip([
    { name: '가나정밀 리드 목록.csv', data: CSV },
    { name: '견적/견적서.pdf', data: Buffer.from('%PDF-1.4 fake'), method: 0 },
    { name: '견적/도면/', dir: true },
    { name: '빈 폴더/', dir: true },
  ]))
  // the data area is filled with junk after writing: the list still reads (only the end and the directory are read)
  const fd = fs.openSync(f, 'r+'); fs.writeSync(fd, Buffer.alloc(20, 0x41), 0, 20, 40); fs.closeSync(fd)
  const d = await Z.readDirectory(f)
  assert.equal(d.count, 2)
  assert.deepEqual(d.entries.map((e) => [e.path, !!e.dir, e.size]), [
    ['가나정밀 리드 목록.csv', false, Buffer.byteLength(CSV)], ['견적/견적서.pdf', false, 13], ['견적/도면', true, 0], ['빈 폴더', true, 0]])
  assert.equal(d.encrypted, false)
  assert.equal(d.total, Buffer.byteLength(CSV) + 13)
})

test('ZIP-U-02 한글 이름: UTF-8 표시 · 표시 없는 UTF-8(맥) · CP949 · 유니코드 경로 필드', async () => {
  const mac = Buffer.from('가나정밀/견적서.pdf'.normalize('NFD'), 'utf8')
  const f = file(makeZip([
    { name: '가나정밀 리드 목록.csv', data: 'a' },
    { name: 'x', nameBytes: mac, utf8: false, data: 'b' },
    { name: 'x', nameBytes: cp949Bytes('도면/가나정밀 견적서.txt'), utf8: false, data: 'c' },
    { name: 'x', nameBytes: Buffer.from('old-name.txt'), unicodePath: '리드 목록.txt', data: 'd' },
  ]))
  const d = await Z.readDirectory(f)
  assert.deepEqual(d.entries.map((e) => e.path), ['가나정밀 리드 목록.csv', '가나정밀/견적서.pdf', '도면/가나정밀 견적서.txt', '리드 목록.txt'])
  // (NFC: a Mac's decomposed Hangul is one name with the same name typed elsewhere)
  assert.equal(d.entries[1].path, '가나정밀/견적서.pdf'.normalize('NFC'))
  assert.equal(Z.decodeName(cp949Bytes('가나정밀')).how, 'cp949')
  assert.equal(Z.decodeName(Buffer.from([0xff, 0xfe, 0x41])).how, 'latin1')
})

test('ZIP-U-03 경로 탈출 · 절대 경로 · 제어 문자 · 링크는 열지 않는다', async () => {
  assert.deepEqual(Z.safePath('a/../../etc/passwd'), { why: 'escape' })
  assert.deepEqual(Z.safePath('..\\..\\win.ini'), { why: 'escape' })
  assert.deepEqual(Z.safePath('/etc/passwd'), { why: 'absolute' })
  assert.deepEqual(Z.safePath('C:\\Windows\\a.txt'), { why: 'absolute' })
  assert.deepEqual(Z.safePath('a\u0000b.txt'), { why: 'name' })
  assert.deepEqual(Z.safePath('./a//b/./c.txt'), { path: 'a/b/c.txt' })
  const f = file(makeZip([
    { name: 'ok.txt', data: 'ok' },
    { name: '../../evil.sh', data: 'rm -rf' },
    { name: '/abs.txt', data: 'x' },
    { name: 'link-to-passwd', data: '/etc/passwd', link: true, method: 0 },
  ]))
  const d = await Z.readDirectory(f)
  assert.deepEqual(d.entries.map((e) => [e.path, e.why || null]), [['ok.txt', null], ['../../evil.sh', 'escape'], ['/abs.txt', 'absolute'], ['link-to-passwd', 'link']])
  await assert.rejects(Z.entryStream(f, d.entries[1]), { code: 'escape' })
  await assert.rejects(Z.entryStream(f, d.entries[3]), { code: 'link' })
})

test('ZIP-U-04 폭탄 한도: 항목 수 · 풀린 합은 전체 거절, 항목 크기 · 비율은 그 항목만', async () => {
  const many = file(makeZip(Array.from({ length: 12 }, (_, i) => ({ name: `f${i}.txt`, data: 'x' }))))
  await assert.rejects(Z.readDirectory(many, { maxEntries: 10 }), { code: 'too_many' })
  // (the sizes the directory says — a bomb's: nothing is unpacked to know it)
  const bomb = file(makeZip([{ name: 'a.bin', data: 'x', size: 400 * 1024 * 1024 }, { name: 'b.bin', data: 'x', size: 400 * 1024 * 1024 }]))
  await assert.rejects(Z.readDirectory(bomb, { maxTotal: 500 * 1024 * 1024 }), { code: 'too_big' })
  const zeros = Buffer.alloc(3 * 1024 * 1024)
  const f = file(makeZip([{ name: 'zeros.bin', data: zeros }, { name: 'big.txt', data: 'x', size: 150 * 1024 * 1024 }, { name: 'small.txt', data: 'hello' }]))
  const d = await Z.readDirectory(f, { maxEntry: 100 * 1024 * 1024, maxRatio: 100 })
  assert.deepEqual(d.entries.map((e) => [e.path, e.why || null]), [['zeros.bin', 'ratio'], ['big.txt', 'big'], ['small.txt', null]])
  // (a small file that packs well is no bomb: under 1MB unpacked the ratio is not asked)
  const g = file(makeZip([{ name: 'rows.csv', data: 'a,b,c\n'.repeat(100000).slice(0, 900 * 1024) }]))
  assert.equal((await Z.readDirectory(g, { maxRatio: 100 })).entries[0].why, undefined)
})

test('ZIP-U-05 암호 걸린 항목 · 모르는 압축 방식', async () => {
  const f = file(makeZip([{ name: '계약서.pdf', data: 'secret', encrypted: true }, { name: 'note.txt', data: 'x', method: 14 }, { name: 'aes.txt', data: 'y', method: 99 }]))
  const d = await Z.readDirectory(f)
  assert.equal(d.encrypted, true)
  assert.deepEqual(d.entries.map((e) => e.why), ['encrypted', 'method', 'encrypted'])
  await assert.rejects(Z.entryStream(f, d.entries[0]), { code: 'encrypted' })
})

test('ZIP-U-06 깨진 ZIP 은 broken', async () => {
  await assert.rejects(Z.readDirectory(file(Buffer.from('PK\u0003\u0004 not really a zip at all, no end record here'))), { code: 'broken' })
  const ok = makeZip([{ name: 'a.txt', data: 'a' }])
  // the end record says the directory starts past the file's end
  const far = Buffer.from(ok); far.writeUInt32LE(0x7fffffff, far.length - 6)
  await assert.rejects(Z.readDirectory(file(far)), { code: 'broken' })
  // the directory's first signature altered
  const cdAt = ok.readUInt32LE(ok.length - 6)
  const bad = Buffer.from(ok); bad.writeUInt32LE(0x12345678, cdAt)
  await assert.rejects(Z.readDirectory(file(bad)), { code: 'broken' })
  // a file that ends in the middle of its data: the entry is read as broken
  const cut = makeZip([{ name: 'a.txt', data: 'hello world', method: 0 }])
  const d = await Z.readDirectory(file(cut))
  const shortFile = file(Buffer.concat([cut.subarray(0, 35), Buffer.alloc(cut.length - 35)]))
  await assert.rejects(read(await Z.entryStream(shortFile, d.entries[0])), { code: 'broken' })
})

test('ZIP-U-07 항목 하나 풀기 — 그 항목의 바이트만, CRC 확인, 더 길게 풀리면 멈춤', async () => {
  const pdf = Buffer.concat([Buffer.from('%PDF-1.4\n'), Buffer.alloc(5000, 0x20)])
  const f = file(makeZip([{ name: '리드 목록.csv', data: CSV }, { name: '견적서.pdf', data: pdf, method: 0 }, { name: '빈.txt', data: '' }]))
  const d = await Z.readDirectory(f)
  assert.equal((await read(await Z.entryStream(f, d.entries[0]))).toString('utf8'), CSV)
  assert.deepEqual(await read(await Z.entryStream(f, d.entries[1])), pdf)
  assert.equal((await read(await Z.entryStream(f, d.entries[2]))).length, 0)
  // a CRC that does not match: broken
  const g = file(makeZip([{ name: 'a.txt', data: 'hello', crc: 1234 }]))
  const dg = await Z.readDirectory(g)
  await assert.rejects(read(await Z.entryStream(g, dg.entries[0])), { code: 'broken' })
  // an entry that says 10 bytes and unpacks to 50 000: stopped (a header that lies)
  const h = file(makeZip([{ name: 'liar.txt', data: Buffer.alloc(50000, 0x61), size: 10 }]))
  const dh = await Z.readDirectory(h)
  await assert.rejects(read(await Z.entryStream(h, dh.entries[0])), { code: 'broken' })
})

test('ZIP-U-08 ZIP64 끝 레코드 · 주석 · 맥의 __MACOSX 는 목록에서 뺀다', async () => {
  const d64 = await Z.readDirectory(file(makeZip([{ name: 'a.txt', data: 'a' }, { name: 'b/c.txt', data: 'c' }], { zip64: true })))
  assert.deepEqual(d64.entries.map((e) => e.path), ['a.txt', 'b/c.txt'])
  const dc = await Z.readDirectory(file(makeZip([{ name: 'a.txt', data: 'a' }], { comment: 'PK\u0005\u0006 inside a comment' })))
  assert.deepEqual(dc.entries.map((e) => e.path), ['a.txt'])
  const dm = await Z.readDirectory(file(makeZip([{ name: '리드.csv', data: 'a' }, { name: '__MACOSX/._리드.csv', data: 'x' }, { name: '폴더/.DS_Store', data: 'x' }])))
  assert.deepEqual(dm.entries.map((e) => e.path), ['리드.csv'])
  assert.equal(dm.skipped, 2)
})
