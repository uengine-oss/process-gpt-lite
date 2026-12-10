// 고친 파일 · 새 판은 원래 파일 이름으로 (2026-12-08 운영 휴대폰: 올린 공문 PDF 를 고친 결과 카드가 「1896fd42-2365-4… 눌러서 바로 편집」, 내려받은
// 파일도 1896fd42-….pdf). 변경 openspec/changes/keep-file-name-on-edit — 모델 · DB · Storage 없이:
//   KN-U-01 저장소 키 · 주소의 꼴: 어느 업로드인지(pgpt-pro/<사람>/att/<업로드>.<확장자>), 키의 uuid, 작업 공간에서 받을 자리(원래 이름)
//   KN-U-02 첨부를 주소로 건넬 때: 이름 · 주소 · 받을 자리를 짝으로, 고친 결과 · 새 판도 원래 이름이라는 규칙 — 영어도. 주소 끝이 이름과 같은
//           주소 · 작업 공간 경로로 건네는 첨부는 예전 그대로. 지식 문서(memento)는 그 사람의 주소와 받을 자리를 덧붙임
//   KN-U-03 ArtCraft 도구가 저장소 주소를 받으면: 카드 이름으로 /workspace/uploads/<사람>/<id>/<이름> — 같은 이름 둘은 id 폴더로 갈림,
//           한글 · 띄어쓰기 · 괄호 그대로. 카드가 없는 주소 · 이름을 못 읽은 때는 예전 자리(files/<키 이름>)
//   KN-U-04 마지막 그물: 결과 이름이 이 대화 파일의 저장소 키(uuid)이면 그 파일의 이름 — 통째로 · 일부로 · 확장자가 바뀐 판 · 예전 카드를 거쳐서.
//           대화에 없는 uuid · 다른 이름은 그대로(뜻은 읽지 않는다)
//   KN-U-05 Content-Disposition: 한글 · 띄어쓰기 · 괄호 · 작은따옴표 · 별표가 깨지지 않게(RFC 5987 filename*) + ASCII filename(앞)
//   KN-U-06 대화의 파일 이름 모으기(roomFileNames): 그 방의 파일 카드 · 이번 턴의 첨부, 오래된 것 먼저
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'

const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'keepname-test-'))
// no deepagents workspace on this machine (the agent's own pods, as in production), the stand-in in a folder of this test
process.env.PGPT_ROOT = path.join(tmp, 'no-process-gpt')
process.env.PRO_CRAFT_WORK_ROOT = path.join(tmp, 'work')
process.env.PRO_SUPABASE_URL = 'https://supa.example.test'
process.env.SERVICE_ROLE_KEY ||= 'test-service-key'
process.env.ANON_KEY ||= 'test-anon-key'
const { config } = await import('../config.js')
const F = await import('../lib/fileNames.js')
const A = await import('../lib/attachments.js')
const W = await import('../lib/craftWork.js')
const { withLang } = await import('../lib/lang.js')
after(() => fs.rm(tmp, { recursive: true, force: true }))

const ME = '3d93a6b6-4b4b-4d78-a8f5-18717c529d15'
const ID = '1896fd42-2365-493d-8449-13a4b53fa432'
const ID2 = '77a1c0de-0000-4000-8000-00000000beef'
const NAME = '가나정밀 납품 공문.pdf'
const pub = (key) => `${config.supabaseUrl}/storage/v1/object/public/files/${key}`
const attKey = (id, ext = 'pdf', who = ME) => `pgpt-pro/${who}/att/${id}.${ext}`

test('KN-U-01 저장소 키 · 주소의 꼴: 어느 업로드인지, 키의 uuid, 받을 자리는 원래 이름', () => {
  assert.deepEqual(F.uploadOf(attKey(ID)), { person: ME, upload: ID })
  assert.deepEqual(F.uploadOf(pub(attKey(ID))), { person: ME, upload: ID })
  assert.deepEqual(F.uploadOf(`${pub(attKey(ID.toUpperCase()))}?download=x`), { person: ME, upload: ID }, '대문자 · 물음표 뒤는 상관없음')
  assert.equal(F.uploadOf(pub(`pgpt-pro/${ME}/${ID}.pdf`)), null, 'AI 가 만든 카드의 키는 첨부가 아님')
  assert.equal(F.uploadOf('https://s/a.pdf'), null)
  assert.equal(F.storageIdOf(pub(attKey(ID))), ID)
  assert.equal(F.storageIdOf(pub(`pgpt-pro/${ME}/${ID.toUpperCase()}.docx`)), ID)
  assert.equal(F.storageIdOf(`files/${ID2}.pdf`), ID2, 'memento 의 사본 키')
  assert.equal(F.storageIdOf('https://s/견적서.pdf'), null)
  assert.equal(F.storageIdOf(`https://s/${ID}_반영.pdf`), null, '키는 이름 전체가 uuid 일 때만')
  assert.equal(F.uploadPath(ME, ID, NAME), `/workspace/uploads/${ME}/${ID}/${NAME}`)
  assert.equal(F.uploadPath(ME, ID, '../../etc/견적서 (최종).xlsx'), `/workspace/uploads/${ME}/${ID}/견적서 (최종).xlsx`, '폴더 조각은 버림 · 괄호 · 띄어쓰기 그대로')
  assert.equal(F.uploadPath(ME, ID, '공문ᄋ.pdf'.normalize('NFD')), `/workspace/uploads/${ME}/${ID}/${'공문ᄋ.pdf'.normalize('NFC')}`, '한글은 조합형(NFC)')
  assert.equal(F.uploadPath(ME, ID, '..'), `/workspace/uploads/${ME}/${ID}/file`)
  const long = `${'가'.repeat(200)}.pdf`
  assert.ok(F.plainName(long).endsWith('.pdf') && F.plainName(long).length === 160, '긴 이름은 줄여도 확장자는 남음')
})

test('KN-U-02 첨부를 주소로 건넬 때: 이름 · 주소 · 받을 자리 짝, 고친 결과도 원래 이름 — 다른 첨부는 그대로', () => {
  const pdf = { name: NAME, url: pub(attKey(ID)), key: attKey(ID), type: 'application/pdf' }
  const png = { name: '단가표 (12월).png', url: pub(attKey(ID2, 'png')), key: attKey(ID2, 'png'), type: 'image/png' }
  const h = A.attachmentHint([pdf, png])
  assert.ok(h.startsWith('\n\n(첨부 파일: '), h)
  assert.ok(h.includes(`${NAME} — 주소 ${pub(attKey(ID))} → 받을 자리 "/workspace/uploads/${ME}/${ID}/${NAME}"`), h)
  assert.ok(h.includes(`단가표 (12월).png — 주소 ${pub(attKey(ID2, 'png'))} → 받을 자리 "/workspace/uploads/${ME}/${ID2}/단가표 (12월).png"`), h)
  assert.match(h, /주소 끝의 이름\(<uuid>\.<확장자>\)은 저장소 키라서 파일 이름이 아니에요/)
  assert.match(h, /첨부를 고치거나 그 파일로 새 판을 만들면 결과 파일도 원래 이름 그대로/)
  assert.equal(h.match(/첨부 파일 이름:/g).length, 1, '규칙은 한 번')
  assert.ok(h.endsWith('저장하세요.)'), '괄호 안에서 끝남')
  // English mode: the same pairing and rule in English
  const en = withLang('en', () => A.attachmentHint([pdf]))
  assert.ok(en.includes(`${NAME} — address ${pub(attKey(ID))} → save it as "/workspace/uploads/${ME}/${ID}/${NAME}"`), en)
  assert.match(en, /is a storage key, not the file's name/)
  assert.match(en, /save the result under the same original name too/)
  // an address that already ends with the name, and a file in the shared workspace: as before (no rule)
  assert.equal(A.attachmentHint([{ name: 'a.pdf', url: 'https://s/a.pdf' }]), '\n\n(첨부 파일: a.pdf — https://s/a.pdf)')
  assert.equal(A.attachmentHint([{ name: NAME, path: `/workspace/uploads/${ME}/${ID}/${NAME}`, url: pub(attKey(ID)) }]), `\n\n(첨부 파일: /workspace/uploads/${ME}/${ID}/${NAME} (${NAME}))`)
  // an address of another shape (a teammate's share): its name to save it under
  const other = A.attachmentHint([{ name: '회의록.docx', url: 'https://s/share/abc123.docx' }])
  assert.ok(other.includes('회의록.docx — 주소 https://s/share/abc123.docx → 받을 때 이름 "회의록.docx"'), other)
  // a knowledge document memento indexed: as before, and the person's own address with where to save it
  const kd = A.attachmentHint([{ name: NAME, fileId: `files/${ID2}.pdf`, url: `https://m/files/files/${ID2}.pdf`, keyUrl: pub(attKey(ID)) }])
  assert.ok(kd.includes(`${NAME} — 이 대화의 색인된 문서(문서 검색·읽기 도구) · 주소 ${pub(attKey(ID))} → 받을 자리 "/workspace/uploads/${ME}/${ID}/${NAME}"`), kd)
  assert.equal(A.attachmentHint([{ name: NAME, fileId: `files/${ID2}.pdf`, url: `https://m/files/files/${ID2}.pdf` }]), `\n\n(첨부 파일: ${NAME} — 이 대화의 색인된 문서(문서 검색·읽기 도구))`)
  assert.equal(A.attachmentHint([]), '')
})

test('KN-U-03 ArtCraft 도구가 내 저장소 주소를 받으면 카드 이름으로 받을 자리에 — 같은 이름 둘은 id 폴더로, 카드가 없으면 예전 자리', async () => {
  const { root, standIn } = await W.craftRoot({ userId: ME })
  assert.equal(standIn, true)
  const got = []
  const cards = { [attKey(ID, 'png')]: '현장 사진 (1).png', [attKey(ID2, 'png')]: '현장 사진 (1).png' }
  const io = { download: async (key) => { got.push(key); return Buffer.from(`PNG:${key}`) }, fetchRoomFile: async () => null, nameOf: async (key) => cards[key] || '' }
  const a = pub(attKey(ID, 'png')), b = pub(attKey(ID2, 'png'))
  const out = await W.prepareArgs({ path: a, other: b, again: [a] }, { root, standIn, userId: ME, io })
  assert.equal(out.path, `/workspace/uploads/${ME}/${ID}/현장 사진 (1).png`)
  assert.equal(out.other, `/workspace/uploads/${ME}/${ID2}/현장 사진 (1).png`, '같은 이름은 업로드 id 폴더로 갈림')
  assert.equal(out.again[0], out.path)
  assert.deepEqual(got, [attKey(ID, 'png'), attKey(ID2, 'png')], '한 번씩만 받음')
  assert.equal(await fs.readFile(path.join(root, 'uploads', ME, ID, '현장 사진 (1).png'), 'utf8'), `PNG:${attKey(ID, 'png')}`)
  assert.equal(await fs.readFile(path.join(root, 'uploads', ME, ID2, '현장 사진 (1).png'), 'utf8'), `PNG:${attKey(ID2, 'png')}`)
  // a card the agent made (pgpt-pro/<me>/<uuid>.<ext>) by its address: the same, under its card's name
  const made = `pgpt-pro/${ME}/${ID}.psd`
  const o2 = await W.prepareArgs({ path: pub(made) }, { root, standIn, userId: ME, io: { ...io, nameOf: async () => '썸네일 시안.psd' } })
  assert.equal(o2.path, `/workspace/uploads/${ME}/${ID}/썸네일 시안.psd`)
  // no card has it, or its name could not be read: where it went before (the key's name)
  const o3 = await W.prepareArgs({ path: pub(`pgpt-pro/${ME}/att/${ID2}.dxf`) }, { root, standIn, userId: ME, io: { ...io, nameOf: async () => '' } })
  assert.equal(o3.path, `/workspace/uploads/${ME}/files/${ID2}.dxf`)
  const o4 = await W.prepareArgs({ path: pub(`pgpt-pro/${ME}/att/${ID}.dwg`) }, { root, standIn, userId: ME, io: { ...io, nameOf: async () => { throw new Error('db down') } } })
  assert.equal(o4.path, `/workspace/uploads/${ME}/files/${ID}.dwg`)
  // a name that tries to leave the folder stays inside it
  const o5 = await W.prepareArgs({ path: pub(`pgpt-pro/${ME}/att/${ID}.svg`) }, { root, standIn, userId: ME, io: { ...io, nameOf: async () => '../../../x.svg' } })
  assert.equal(o5.path, `/workspace/uploads/${ME}/${ID}/x.svg`)
  // someone else's address is left as it is (not fetched)
  const theirs = pub(attKey(ID, 'png', '99999999-2222-3333-4444-555555555555'))
  assert.equal((await W.prepareArgs({ p: theirs }, { root, standIn, userId: ME, io })).p, theirs)
})

test('KN-U-04 마지막 그물: 결과 이름이 이 대화 파일의 저장소 키이면 그 파일의 이름 — 뜻은 읽지 않는다', () => {
  const OLD = 'aaaaaaaa-2365-493d-8449-13a4b53fa432' // a card made before this change, named after the attachment's key
  const names = F.storageNames([
    { name: NAME, url: pub(attKey(ID)) },
    { name: `${ID}.pdf`, url: pub(`pgpt-pro/${ME}/${OLD}.pdf`) },
    { name: '단가표.png', url: pub(attKey(ID2, 'png')) },
    // a later card of the same key does not rename it (the attachment is first)
    { name: '다른 이름.pdf', url: pub(attKey(ID)) },
    { name: '', url: pub(`pgpt-pro/${ME}/bbbbbbbb-2365-493d-8449-13a4b53fa432.pdf`) },
  ])
  assert.equal(names.get(ID), NAME)
  assert.equal(names.size, 3)
  assert.equal(F.keepName(`${ID}.pdf`, names), NAME, '통째로')
  assert.equal(F.keepName(`${ID.toUpperCase()}.pdf`, names), NAME, '대문자 키')
  assert.equal(F.keepName(`${ID}_반영.pdf`, names), '가나정밀 납품 공문_반영.pdf', '키 부분만')
  assert.equal(F.keepName(`edited-${ID}.docx`, names), 'edited-가나정밀 납품 공문.docx', '형식을 바꾼 판은 그 확장자')
  assert.equal(F.keepName(`${ID}.docx`, names), '가나정밀 납품 공문.docx')
  assert.equal(F.keepName(`${OLD}.pdf`, names), NAME, '예전 카드를 거쳐 원래 이름')
  assert.equal(F.keepName(`${ID2}.png`, names), '단가표.png')
  assert.equal(F.keepName('cccccccc-2365-493d-8449-13a4b53fa432.pdf', names), 'cccccccc-2365-493d-8449-13a4b53fa432.pdf', '이 대화에 없는 키는 그대로')
  assert.equal(F.keepName('납품 공문 반영본.pdf', names), '납품 공문 반영본.pdf', '다른 이름은 그대로')
  assert.equal(F.keepName(`${ID}.pdf`, new Map()), `${ID}.pdf`)
  assert.equal(F.keepName(`${ID}.pdf`, null), `${ID}.pdf`)
  // a name that is its own key's name is never a name for that key; nothing loops
  const loop = F.storageNames([{ name: `${OLD}.pdf`, url: pub(`pgpt-pro/${ME}/${ID}.pdf`) }, { name: `${ID}.pdf`, url: pub(`pgpt-pro/${ME}/${OLD}.pdf`) }])
  assert.ok([`${ID}.pdf`, `${OLD}.pdf`].includes(F.keepName(`${ID}.pdf`, loop)))
})

test('KN-U-05 Content-Disposition: 한글 · 띄어쓰기 · 괄호 · 따옴표가 깨지지 않게(RFC 5987) + ASCII 이름', () => {
  const cd = F.contentDisposition('가나정밀 납품 공문 (수정).pdf')
  assert.equal(cd, `attachment; filename="download.pdf"; filename*=UTF-8''${encodeURIComponent('가나정밀 납품 공문 ').replace(/'/g, '%27')}%28${encodeURIComponent('수정')}%29.pdf`)
  // what a browser reads back from filename*: the name exactly
  const ext = /filename\*=UTF-8''([^;]+)$/.exec(cd)[1]
  assert.equal(decodeURIComponent(ext), '가나정밀 납품 공문 (수정).pdf')
  assert.match(ext, /^[A-Za-z0-9%!#$&+\-.^_`|~]+$/, 'attr-char 와 %-이스케이프만')
  const q = F.contentDisposition("Q3 report's (final)*.xlsx", { inline: true })
  assert.ok(q.startsWith('inline; filename="Q3 report\'s (final)_.xlsx"; filename*=UTF-8\'\''), q)
  assert.equal(decodeURIComponent(/filename\*=UTF-8''(.+)$/.exec(q)[1]), "Q3 report's (final)_.xlsx")
  assert.equal(F.contentDisposition('견적서 v2.xlsx'), `attachment; filename="v2.xlsx"; filename*=UTF-8''${encodeURIComponent('견적서 v2.xlsx')}`)
  assert.equal(F.contentDisposition(''), `attachment; filename="download"; filename*=UTF-8''download`)
  assert.ok(!/[\r\n]/.test(F.contentDisposition('a\r\nSet-Cookie: x=1.pdf')), '줄바꿈은 들어가지 않음')
  const long = F.contentDisposition(`${'가'.repeat(300)}.pdf`)
  assert.ok(decodeURIComponent(/filename\*=UTF-8''(.+)$/.exec(long)[1]).endsWith('.pdf'), '긴 이름도 확장자는 남음')
})

test('KN-U-06 대화의 파일 이름: 그 방의 파일 카드(오래된 것 먼저) · 이번 턴의 첨부', async () => {
  const asked = []
  const query = async (sql, params) => { asked.push({ sql, params }); return [{ name: NAME, url: pub(attKey(ID)), key: null }, { name: `${ID}.pdf`, url: pub(`pgpt-pro/${ME}/${ID2}.pdf`), key: null }] }
  const names = await F.roomFileNames('thread-1', [{ name: '단가표.png', url: pub(attKey('cccccccc-2365-493d-8449-13a4b53fa432', 'png')), key: attKey('cccccccc-2365-493d-8449-13a4b53fa432', 'png') }], { query })
  assert.match(asked[0].sql, /thread_id=\$1 and kind='file' order by created_at limit/)
  assert.deepEqual(asked[0].params, ['thread-1'])
  assert.equal(names.get(ID), NAME)
  assert.equal(F.keepName(`${ID2}.pdf`, names), NAME)
  assert.equal(names.get('cccccccc-2365-493d-8449-13a4b53fa432'), '단가표.png')
  assert.equal((await F.roomFileNames(null, [], { query: async () => { throw new Error('not asked') } })).size, 0)
})
