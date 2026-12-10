// 스킬 등록에 스킬만의 크기 한도를 두지 않는다 — the pure parts (openspec/changes/skill-size-no-limit, the user 2026-12-10: 「스킬등록 사이즈
// 한도가 있나? 없어야 할거 같은데...」): what one skill may carry is one upload's limits (server lib/folders/secrets.js skillLimits — the page
// reads the same through the upload rules), the server's check of a skill's files (localAgents/pcTools.js checkSkillFiles — every path
// uses it), the page's finding (src/skillFind.js) and its ZIP (src/skillZip.js), and the one batch form three writers make.
//   SSN-U-01 스킬만의 한도 없음: 15 MB · 500개는 통과, 한 번 올리기 한도(시험에서는 작게)를 넘으면 413 too_big · too_many — 안전 검사(비밀 이름 ·
//            열쇠 모양 · git 제어 파일 · 큰 파일)는 크기와 상관없이 그대로 / 화면의 찾기 · 문구도 같은 한도
//   SSN-U-02 ZIP 을 열지 못하면(기기가 파일을 읽지 못함) 「ZIP 을 열지 못했어요 …」 — 큰 ZIP 은 올리기 한도까지 연다
//   SSN-U-03 묶음 형식은 하나: 화면(src/folderDrop.js batchBody)과 데스크톱(desktop runner/tools.js batchOf)이 쓴 것을 서버(batchBody.js
//            readBatch)가 같게 읽는다 (design 결정 3 — 검증 B1-4)
//   node --test test/skillSize.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import { Readable } from 'node:stream'
import { createRequire } from 'node:module'
import { withLang } from '../lib/lang.js'
import * as SEC from '../lib/folders/secrets.js'
import { readBatch } from '../lib/folders/batchBody.js'
import { bigSkill, treeBytes, SKILL_NAME } from './fixtures/bigSkill.mjs'
import { makeZip } from './fixtures/zipMake.mjs'

const P = await import('../lib/localAgents/pcTools.js')
const C = await import('../../src/skillFind.js')
const Z = await import('../../src/skillZip.js')
const { batchBody } = await import('../../src/folderDrop.js')
const desktopTools = createRequire(import.meta.url)('../../desktop/src/runner/tools.js')

const MB = 1024 * 1024
const items = (tree) => Object.entries(tree).map(([path, buf]) => ({ path, buf }))
const code = async (p) => { try { await p; return 200 } catch (e) { return `${e.status}${e.code ? ` ${e.code}` : ''}` } }
// the page's plan items: {rel, path, size, file}
const upOf = (tree) => Object.entries(tree).map(([p, b]) => ({ rel: p, path: p, size: b.length, file: new File([b], p.split('/').pop()) }))
async function smaller(change, fn) {
  const was = { ...SEC.BATCH }
  Object.assign(SEC.BATCH, change)
  try { return await fn() } finally { Object.assign(SEC.BATCH, was) }
}

test('SSN-U-01 스킬만의 한도는 없고 폴더 올리기 한도만 — 15 MB · 500개 통과, 넘으면 413 · 안전 검사는 그대로', async () => {
  // the limits are one upload's (secret-shapes.json): 20,000 files · 200 MB · a file 50 MB
  assert.deepEqual(SEC.skillLimits(), { files: 20000, bytes: 200 * MB, fileBytes: 50 * MB })
  assert.equal(SEC.limitWords(), '파일 20,000개 · 200 MB')
  const deck = bigSkill({ bytes: 15 * MB })
  const a = await withLang('ko', () => P.checkSkillFiles(items(deck)))
  assert.equal(a.files.length, 25)
  assert.equal(a.bytes, treeBytes(deck))
  const many = bigSkill({ name: '오백', files: 500, bytes: 15 * MB })
  assert.equal((await withLang('ko', () => P.checkSkillFiles(items(many)))).files.length, 500)
  // over one upload's limits (made small here): what one upload carries is said
  await smaller({ uploadBytes: 10 * MB }, async () => {
    assert.equal(await code(withLang('ko', () => P.checkSkillFiles(items(deck)))), '413 too_big')
    await assert.rejects(withLang('ko', () => P.checkSkillFiles(items(deck))), (e) => e.message === '한 번에 올릴 수 있는 한도(파일 20,000개 · 10 MB)를 넘어 스킬로 등록할 수 없어요.')
  })
  await smaller({ uploadFiles: 100 }, async () => assert.equal(await code(withLang('ko', () => P.checkSkillFiles(items(many)))), '413 too_many'))
  // the safety checks, whatever the size
  const withSecret = { ...deck, '.env': Buffer.from('API_KEY=1\n') }
  assert.equal(await code(withLang('ko', () => P.checkSkillFiles(items(withSecret)))), '422 refused')
  const withKey = { ...deck, 'notes.md': Buffer.from(`token: ghp_${'a1B2'.repeat(9)}\n`) }
  assert.equal(await code(withLang('ko', () => P.checkSkillFiles(items(withKey)))), '422 refused')
  const withHuge = { ...deck, 'assets/huge.bin': Buffer.alloc(50 * MB + 1, 1) }
  assert.equal(await code(withLang('ko', () => P.checkSkillFiles(items(withHuge)))), '422 refused', 'a file over 50 MB — as a folder upload leaves it')
  const withControl = await withLang('ko', () => P.checkSkillFiles(items({ ...deck, '.gitignore': Buffer.from('x\n') })))
  assert.deepEqual(withControl.dropped, ['.gitignore'], 'git\'s control files only left out')
  assert.equal(await code(withLang('ko', () => P.checkSkillFiles([{ path: '../밖.md', buf: Buffer.from('x') }]))), '400 bad_path')
  // the page: the same finding, the same limits (none of its own)
  const rules = { headMaxFiles: 20000, pushMaxBytes: 200 * MB }
  const [found] = await C.skillsIn(upOf(deck), rules)
  assert.equal(found.name, SKILL_NAME)
  assert.equal(found.problem, null)
  assert.equal(found.files, 25)
  assert.equal((await C.skillsIn(upOf(many), rules))[0].problem, null)
  assert.equal((await C.skillsIn(upOf(deck), { headMaxFiles: 20000, pushMaxBytes: 10 * MB }))[0].problem, 'too_big')
  assert.equal(C.problemText('too_big', { files: 20000, bytes: 200 * MB }), '한 번에 올릴 수 있는 한도(파일 20,000개 · 200 MB)를 넘어 스킬로 등록할 수 없어요')
  assert.equal(C.problemText('too_big', rules), '한 번에 올릴 수 있는 한도(파일 20,000개 · 200 MB)를 넘어 스킬로 등록할 수 없어요', 'the rules\' own names')
  assert.ok(!('SKILL_MAX_FILES' in C) && !('SKILL_MAX_BYTES' in P), 'no limit of a skill\'s own left')
})

test('SSN-U-02 ZIP — 올리기 한도까지 열고, 기기가 읽지 못하면 「ZIP 을 열지 못했어요」', async () => {
  const deck = bigSkill({ bytes: 15 * MB })
  const zip = makeZip(Object.entries(deck).map(([p, b]) => ({ name: `${SKILL_NAME}/${p}`, data: b, method: 0 })))
  const limits = Z.zipLimits({ headMaxFiles: 20000, pushMaxBytes: 200 * MB, largeFileBytes: 50 * MB })
  assert.deepEqual(limits, { files: 20000, bytes: 200 * MB, entryBytes: 50 * MB, ratio: 200 })
  assert.deepEqual(Z.ZIP_LIMITS, limits, 'the defaults are one upload\'s')
  const out = await Z.readZip(new File([zip], `${SKILL_NAME}.zip`), limits)
  assert.equal(out.files.length, 25)
  assert.equal(out.roots[0].name, SKILL_NAME)
  // made small: over the whole size it is not opened
  await assert.rejects(Z.readZip(new File([zip], 'x.zip'), { ...limits, bytes: 10 * MB }), (e) => e.code === 'too_big')
  // a device that cannot read it (a phone short of memory): said, nothing else happens
  const broken = { name: 'x.zip', size: 1000, arrayBuffer: () => Promise.reject(new DOMException('could not be read', 'NotReadableError')) }
  await assert.rejects(Z.readZip(broken, limits), (e) => e.code === 'unreadable' && e.message === 'ZIP 을 열지 못했어요 — 이 기기에서 열기에는 너무 클 수 있어요. 컴퓨터에서 열거나 폴더로 올려 주세요.')
})

test('SSN-U-03 묶음 형식은 하나 — 화면 · 데스크톱이 쓴 것을 서버가 같게 읽는다', async () => {
  const tree = { 'SKILL.md': Buffer.from('---\nname: 견적\ndescription: d\n---\n'), '양식/표지 1.md': Buffer.from('# 표지\n'), 'fonts/a.ttf': Buffer.from([0, 1, 0, 0, 9, 8, 7]) }
  const meta = { name: '견적', scope: 'mine', source: { where: 'claude', label: '견적' }, summary: { files: 3 } }
  const page = Buffer.from(await batchBody(Object.entries(tree).map(([p, b]) => ({ path: p, size: b.length, file: new Blob([b]) })), meta).arrayBuffer())
  const desk = desktopTools.batchOf(Object.entries(tree).map(([p, b]) => ({ path: p, size: b.length, buf: b })), meta)
  assert.ok(page.equals(desk), 'the same bytes')
  const limits = { ...SEC.BATCH, files: 10, bytes: MB, largeFileBytes: MB }
  for (const b of [page, desk]) {
    const got = await readBatch(Readable.from([b.subarray(0, 7), b.subarray(7)]), limits)
    assert.deepEqual(got.meta, { ...meta, count: 3 })
    assert.deepEqual(got.items.map((x) => [x.path, x.buf.toString('hex')]), Object.entries(tree).map(([p, b2]) => [p, b2.toString('hex')]))
  }
})
