// 파일 하나를 보는 바깥 링크 — 데이터베이스 없이 보는 규칙(change openspec/changes/file-share-external-link, 스펙 file-share-link).
//   FSL-U-01 링크 값: id 와 서명(192비트), 54자 — 같은 회사 · 같은 id 는 같은 값, 바꾼 글자 · 다른 회사 · 다른 키 · 다른 철자는 null
//   FSL-U-02 무엇으로 보이나: 그림 · 소리 · 영상 · PDF · 글 · 그 밖(SVG 는 내려받기만) — 보낼 때의 종류
//   FSL-U-03 화면의 규칙(src/shareLink.js): 링크 값을 이 창에 30분 · 한 번만 꺼냄 · 공유 창에 넘길 것 · 복사할 글 · 짧은 주소 · 열어 본 사람 한 줄
//   FSL-U-04 이어 받기: 카드의 출처(작업 공간 파일 · git)에서 구간만 읽는다(lib/artifactsZip.js openOf) — 저장소는 통합 시험 FSL-I-04
//   FSL-U-05 나이 규칙 하나: 화면(src/ageRule.js — 처음 안내와 링크 화면)과 서버의 「만 14세 이상」이 같은 답, 처음 안내가 고르게 하는 해는 모두 통과
// Run: node --test test/shareLinks.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'

process.env.PRO_BACKGROUND = '0'
const SL = await import('../lib/shareLinks.js')
const { linkKey } = await import('../lib/team/mediaLink.js')
const page = await import('../../src/shareLink.js')

test('FSL-U-01 링크 값은 서명한 값 — 바꾸면 · 다른 회사면 · 다른 키면 아니다', () => {
  const key = linkKey('secret-a', 'pgpt-lite/share-link/v1')
  const id = crypto.randomUUID()
  const t = SL.tokenFor(key, 'acme', id)
  assert.match(t, /^[A-Za-z0-9_-]{54}$/)
  assert.equal(SL.tokenFor(key, 'acme', id), t, '같은 링크는 같은 값(메뉴를 다시 열어도 같은 주소)')
  assert.equal(SL.idFromToken(key, 'acme', t), id)
  // one character changed anywhere: not ours
  for (const i of [0, 10, 21, 22, 40, 53]) {
    const c = t[i] === 'A' ? 'B' : 'A'
    assert.equal(SL.idFromToken(key, 'acme', t.slice(0, i) + c + t.slice(i + 1)), null, `글자 ${i}`)
  }
  assert.equal(SL.idFromToken(key, 'other-co', t), null, '다른 회사')
  assert.equal(SL.idFromToken(linkKey('secret-b', 'pgpt-lite/share-link/v1'), 'acme', t), null, '다른 키')
  assert.equal(SL.idFromToken(linkKey('secret-a', 'pgpt-lite/team-share-media-link/v1'), 'acme', t), null, '다른 용도의 키')
  for (const bad of ['', 'x', t + 'A', t.slice(1), `${t.slice(0, 53)}=`, null, undefined, '../../etc/passwd']) assert.equal(SL.idFromToken(key, 'acme', bad), null, String(bad))
  // the id part written another way that decodes to the same bytes (base64url's spare bits): one spelling only
  const last = t[21]
  const alt = '0123456789'.includes(last) ? null : String.fromCharCode(last.charCodeAt(0) + 1)
  if (alt) assert.equal(SL.idFromToken(key, 'acme', t.slice(0, 21) + alt + t.slice(22)), null)
  assert.throws(() => SL.tokenFor(key, 'acme', 'not-a-uuid'))
})

test('FSL-U-02 무엇으로 보이나 · 무엇으로 보내나', () => {
  const cases = {
    '견적서.PDF': ['pdf', 'application/pdf'], '사진.jpg': ['image', 'image/jpeg'], 'a.png': ['image', 'image/png'], '녹음.m4a': ['audio', 'audio/mp4'],
    '시연.mp4': ['video', 'video/mp4'], '회의록.md': ['text', 'text/plain; charset=utf-8'], 'page.html': ['text', 'text/plain; charset=utf-8'],
    'icon.svg': ['file', 'application/octet-stream'], '표.xlsx': ['file', 'application/octet-stream'], '이름없음': ['file', 'application/octet-stream'],
    'x.tiff': ['file', 'application/octet-stream'],
  }
  for (const [n, [mode, type]] of Object.entries(cases)) assert.deepEqual(SL.viewOf(n), { mode, type }, n)
  assert.equal(SL.shareText('정하윤', '가나정밀 견적서.pdf'), '정하윤님이 「가나정밀 견적서.pdf」을 보냈어요. 로그인하면 볼 수 있어요.')
})

function memStore() {
  const m = new Map()
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), m }
}
test('FSL-U-03 화면의 규칙 — 로그인하는 동안 이 창에 30분, 한 번만', () => {
  const tok = 'A'.repeat(54)
  const store = memStore()
  assert.equal(page.stashLink('짧은값', { store }), false)
  assert.equal(page.stashLink(tok, { from: '정하윤', store, now: 1000 }), true)
  assert.deepEqual(page.pendingLink({ store, now: 2000 }), { token: tok, from: '정하윤' })
  assert.equal(page.pendingLink({ store, now: 1000 + page.LINK_KEEP_MS + 1 }), null, '30분이 지나면 없다')
  assert.equal(page.takeLink({ store, now: 3000 }), `/s/${tok}`)
  assert.equal(page.takeLink({ store, now: 3000 }), '', '한 번만')
  assert.equal(store.m.size, 0)
  page.stashLink(tok, { store, now: 1000 })
  assert.equal(page.takeLink({ store, now: 1000 + page.LINK_KEEP_MS + 5 }), '', '늦으면 꺼내지 않고 지운다')
  assert.equal(store.m.size, 0)

  const link = { name: '견적서.pdf', text: '정하윤님이 「견적서.pdf」을 보냈어요. 로그인하면 볼 수 있어요.', url: 'https://acme.example.test/lite/s/' + tok, path: `/s/${tok}` }
  assert.deepEqual(page.sharePayload(link), { title: '견적서.pdf', text: link.text, url: link.url })
  assert.equal(page.copyText(link), `${link.text}\n${link.url}`)
  const short = page.shortUrl(link.url)
  assert.ok(short.length <= 44 && short.includes('…') && short.startsWith('acme.example.test/lite/s/'), short)
  assert.equal(page.absoluteUrl(link, 'http://x'), link.url)
  assert.equal(page.absoluteUrl({ url: `/s/${tok}`, path: `/s/${tok}` }, 'https://acme.example.test', '/lite'), `https://acme.example.test/lite/s/${tok}`)
  const now = Date.parse('2026-12-11T10:00:00Z')
  assert.equal(page.agoText('2026-12-11T09:59:30Z', now), '방금')
  assert.equal(page.agoText('2026-12-11T09:57:00Z', now), '3분 전')
  assert.equal(page.viewerLine({ firstOpenedAt: '2026-12-11T09:59:59Z', opens: 2 }, now), '열어 봄 · 방금 · 2번')
  assert.match(page.untilText('2027-01-10T10:00:00Z'), /^1월 10일까지 열려요$/)
})

test('FSL-U-04 이어 받기 — 작업 공간 파일과 git 에서 구간만', async () => {
  const AZ = await import('../lib/artifactsZip.js')
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fsl-u-'))
  const buf = crypto.randomBytes(300 * 1024 + 17)
  const read = async (s) => { const out = []; for await (const c of s) out.push(c); return Buffer.concat(out) }
  try {
    const file = path.join(dir, '시연.mp4')
    fs.writeFileSync(file, buf)
    const src = { kind: 'file', path: file }
    assert.ok((await read(await AZ.openOf(src, buf.length))).equals(buf), '전체')
    for (const [a, b] of [[0, 0], [1, 9], [65530, 65545], [buf.length - 10, buf.length - 1], [100000, 250000]]) {
      assert.ok((await read(await AZ.openOf(src, buf.length, { start: a, end: b }))).equals(buf.subarray(a, b + 1)), `file ${a}-${b}`)
    }
    const repo = path.join(dir, 'repo')
    fs.mkdirSync(repo)
    execFileSync('git', ['init', '-q'], { cwd: repo })
    fs.writeFileSync(path.join(repo, 'a.bin'), buf)
    const sha = execFileSync('git', ['hash-object', '-w', 'a.bin'], { cwd: repo }).toString().trim()
    const g = { kind: 'git', repo, sha }
    assert.equal(await AZ.sizeOf(g), buf.length)
    for (const [a, b] of [[0, 3], [70000, 70001], [buf.length - 1, buf.length - 1], [5, 200000]]) {
      assert.ok((await read(await AZ.openOf(g, buf.length, { start: a, end: b }))).equals(buf.subarray(a, b + 1)), `git ${a}-${b}`)
    }
  } finally { fs.rmSync(dir, { recursive: true, force: true }) }
})

test('FSL-U-05 나이 규칙 — 화면과 서버가 같은 답, 처음 안내의 해는 모두 통과', async () => {
  const rule = await import('../../src/ageRule.js')
  assert.equal(rule.MIN_AGE, SL.MIN_AGE)
  const now = new Date('2026-12-12T10:00:00+09:00')
  for (let y = 1880; y <= 2026; y++) assert.equal(rule.oldEnough(y, now), SL.oldEnough(y, now), String(y))
  const years = rule.birthYears(now)
  assert.equal(years[0], 2012)
  assert.equal(years.length, 90)
  assert.ok(years.every((y) => SL.oldEnough(y, now)))
  assert.equal(SL.oldEnough(2013, now), false)
})
