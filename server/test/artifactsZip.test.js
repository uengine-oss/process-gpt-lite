// 「모두 내려받기」(zip) — lib/artifactsZip.js · lib/fileNames.js zipSegment · lib/fileCards.js cardsFor (change openspec/changes/artifacts-download-all,
// spec chat-artifacts 「산출물을 한꺼번에 zip 하나로 내려받는다」 · 「파일 메뉴와 폴더 메뉴의 「내려받기」」). 사람 · 회사는 지어낸 것이다(윤가람 · 문태오).
//   ADA-U-01 이름 조각: 화면의 내려받기 이름 규칙(src/downloadPlan.js downloadName)과 같은 답 — NFC · 쓸 수 없는 글자 · \p{Cf} · 맨 앞 점 · 240바이트
//   ADA-U-02 경로: 서버의 pathIn 이 화면의 pathIn(src/folderView.js)과 같은 표에서 같은 답 · 폴더 하나(under)만
//   ADA-U-03 zip 목록: 같은 경로 · 대소문자만 다른 경로 · 파일과 폴더가 부딪침 → 「(2)」, 한글 그대로, 먼저 온 것이 이름을 가진다
//   ADA-U-04 zip 만들기: 경로 · 내용 · UTF-8 이름 표시 · 이미 압축된 형식은 STORE · X-Zip 값(수 · 뺀 수 · 크기)
//   ADA-U-05 한도: 파일 하나 · 전체 · id 수(413 too-big) · 읽을 것 없음 404 · 고른 것 없음 400
//   ADA-U-06 차례: 같은 사람 두 번째 409 mine · 서버의 동시 수가 차면 다른 사람 409 busy · 그만두면 자리를 돌려준다 · 보내는 중 실패는 zip 실패
//   ADA-I-01 (로컬 Supabase) 권한: 방 주인 · 프로젝트 참여자는 열고, 남은 못 연다(담지도 세지도 않음) · 남의 비공개 카드는 참여자도 못 연다
//   ADA-I-02 (로컬 Supabase) 실제 저장소 객체와 프로젝트 폴더 아닌 카드로 zip — 저장소에서 사라진 카드는 빼고 센다, 파일 하나(raw)도
//   ADA-I-03 (로컬 Supabase) 열기(openFileCard)와 내려받기(cardSource)는 같은 카드에서 같은 저장소 객체를 가리킨다 — 주소 카드 · 비공개 카드 ·
//            프로젝트 파일(폴더가 없으면 둘 다 못 엶) · 사본이 지워진 카드 · 다른 곳의 주소
// Run: node --test test/artifactsZip.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import { Readable } from 'node:stream'
import JSZip from 'jszip'

process.env.PRO_KEPT_ZIPS_AT_ONCE = '1'
const AZ = await import('../lib/artifactsZip.js')
const FN = await import('../lib/fileNames.js')
const SE = await import('../lib/folders/seats.js')
const { downloadName } = await import('../../src/downloadPlan.js')
const page = await import('../../src/folderView.js')

const readAll = async (s) => { const parts = []; for await (const c of s) parts.push(c); return Buffer.concat(parts) }
// the zip's local headers: name · UTF-8 flag (bit 11) · method (0 STORE, 8 DEFLATE)
function headers(buf) {
  const out = []
  for (let i = 0; i + 30 <= buf.length; i++) {
    if (buf.readUInt32LE(i) !== 0x04034b50) continue
    const n = buf.readUInt16LE(i + 26)
    const raw = buf.subarray(i + 30, i + 30 + n)
    out.push({ name: raw.toString('utf8'), utf8: !!(buf.readUInt16LE(i + 6) & 0x0800), method: buf.readUInt16LE(i + 8), ascii: raw.every((c) => c < 0x80) })
    i += 29 + n
  }
  return out
}
const ME = { id: crypto.randomUUID() }
const OTHER = { id: crypto.randomUUID() }
// entries as sourcesOf gives them, from {path: bytes}; their bytes come from deps.open
const entriesOf = (files) => Object.entries(files).map(([p, data], i) => ({ id: `e${i}`, name: p.split('/').pop(), parts: p.split('/'), size: Buffer.byteLength(data), src: { data: Buffer.from(data) } }))
const fake = (files, skipped = 0) => ({ sources: async () => ({ entries: entriesOf(files), skipped }), open: async (src) => Readable.from([src.data]) })
const IDS = (n) => Array.from({ length: n }, () => crypto.randomUUID())

test('ADA-U-01 zip 안의 이름 조각은 화면의 내려받기 이름 규칙과 같다', () => {
  const table = ['견적서 초안 (최종).docx', '  가나정밀́ 보고서.pdf', '청구서‮gnp.png', '.숨김.md', 'a:b*c?d"e<f>g|h.txt', '탭\t줄\n바꿈.md',
    '회의록 #3.md', 'éclair.md', `${'가'.repeat(100)}.pdf`, `${'😀👍🏽'.repeat(40)}.png`, 'README.md', '보고서. .md']
  for (const n of table) {
    assert.equal(FN.zipSegment(n), downloadName(n), n)
    assert.ok(FN.byteLen(FN.zipSegment(n)) <= 240)
  }
  assert.equal(FN.zipSegment('..'), '')
  assert.equal(FN.zipSegment('.'), '')
  assert.equal(FN.zipSegment('a/b\\c.md'), 'a_b_c.md')
  // (Hangul composed — a Mac's decomposed 한글 is joined)
  assert.equal(FN.zipSegment('점검표.md'.normalize('NFD')), '점검표.md')
})

test('ADA-U-02 경로는 폴더 보기와 같다(화면의 pathIn 과 같은 표) · 폴더 하나만', () => {
  const cards = [
    { name: '점검표.md', projectFile: { path: '설비점검/라인1/점검표.md' }, path: '/workspace/.bpmn/r1/folders/p/설비점검/라인1/점검표.md' },
    { name: 'README.md', path: '/workspace/.bpmn/room-1/커리큘럼/v2/README.md' },
    { name: 'x.md', path: '/workspace/.bpmn/room-1/folders/edu/교재/x.md' },
    { name: '업로드.pdf', path: '/workspace/uploads/u1/up1/업로드.pdf' },
    { name: '메모.txt', path: '/workspace/메모.txt' },
    { name: '공문.pdf' },
    { name: 'a.md', path: '\\workspace\\.bpmn\\r\\./b//a.md' },
    { name: '사진.png', path: '/workspace/.bpmn/r/사진.png'.normalize('NFD') },
  ]
  for (const c of cards) assert.equal(AZ.pathIn(c), page.pathIn(c), JSON.stringify(c))
  assert.deepEqual(AZ.partsOf(cards[0]), ['설비점검', '라인1', '점검표.md'])
  // one folder: only what is in it, that folder at the top
  assert.deepEqual(AZ.partsOf(cards[0], '설비점검'), ['설비점검', '라인1', '점검표.md'])
  assert.deepEqual(AZ.partsOf(cards[0], '설비점검/라인1'), ['라인1', '점검표.md'])
  assert.equal(AZ.partsOf(cards[0], '납품'), null)
  assert.equal(AZ.partsOf(cards[0], '설비점검/라인1/점검표.md'), null)
  // (the name the page shows — not a storage key's name in the path)
  assert.deepEqual(AZ.partsOf({ name: '가나정밀 납품 공문.pdf', path: '/workspace/.bpmn/r/문서/1896fd42-2365-4a1b-9c3d-1234567890ab.pdf' }), ['문서', '가나정밀 납품 공문.pdf'])
})

test('ADA-U-03 zip 목록: 겹치는 이름은 「(2)」, 대소문자 · 파일과 폴더 충돌도, 한글 그대로', () => {
  const plan = AZ.zipPlan([
    { parts: ['README.md'] },
    { parts: ['readme.md'] },
    { parts: ['설비점검', '라인1', '점검표.md'] },
    { parts: ['설비점검', '라인2', '점검표.md'] },
    { parts: ['설비점검', '라인1', '점검표.md'] },
    { parts: ['설비점검'] },
    { parts: ['보고서'] },
    { parts: ['보고서', 'v1.md'] },
    { parts: ['Docs', 'a.md'] },
    { parts: ['docs', 'b.md'] },
    { parts: ['청구서‮gnp.png'] },
    { parts: ['..', 'x.md'] },
    { parts: [] },
  ]).map((e) => e.rel)
  assert.deepEqual(plan, [
    'README.md', 'readme (2).md',
    '설비점검/라인1/점검표.md', '설비점검/라인2/점검표.md', '설비점검/라인1/점검표 (2).md',
    '설비점검 (2)',
    '보고서', '보고서 (2)/v1.md',
    'Docs/a.md', 'Docs/b.md',
    '청구서gnp.png', 'x.md', 'file',
  ])
  assert.equal(new Set(plan.map((p) => p.toLowerCase())).size, plan.length)
  assert.equal(AZ.zipName('가나정밀 설비 점검 산출물'), '가나정밀 설비 점검 산출물.zip')
  assert.equal(AZ.zipName('설비점검.zip'), '설비점검.zip')
  assert.equal(AZ.zipName('a/b'), 'a_b.zip')
  assert.ok(AZ.stored('현장/사진.PNG') && AZ.stored('a.docx') && !AZ.stored('a.md') && !AZ.stored('README'))
})

test('ADA-U-04 zip: 경로 · 내용 · 한글 이름(UTF-8 표시) · 압축된 형식은 STORE · 수 · 뺀 수 · 크기', async () => {
  const files = { '설비점검/라인1/점검표.md': '# 라인1 점검표\n', '설비점검/라인2/점검표.md': '# 라인2\n', 'README.md': '# 가나정밀\n', '현장 사진.png': 'PNGDATA' }
  const z = await AZ.artifactsZip(ME, { ids: IDS(4), name: '가나정밀 설비 점검 산출물' }, { deps: fake(files, 1) })
  assert.equal(z.name, '가나정밀 설비 점검 산출물.zip')
  assert.equal(z.count, 4)
  assert.equal(z.skipped, 1)
  assert.equal(z.bytes, Object.values(files).reduce((n, d) => n + Buffer.byteLength(d), 0))
  const buf = await readAll(z.stream)
  const zip = await JSZip.loadAsync(buf)
  const got = {}
  for (const f of Object.values(zip.files).filter((f) => !f.dir)) got[f.name] = await f.async('string')
  assert.deepEqual(got, files)
  const hs = headers(buf).filter((h) => !h.name.endsWith('/'))
  for (const h of hs) if (!h.ascii) assert.ok(h.utf8, `UTF-8 이름 표시 · ${h.name}`)
  assert.equal(hs.find((h) => h.name === '현장 사진.png').method, 0)
  assert.equal(hs.find((h) => h.name === 'README.md').method, 8)
  assert.equal(SE.zipsGoing(), 0)
  assert.equal(AZ.goingFor(ME), false)
  // check: only whether it may
  assert.deepEqual(await AZ.artifactsZip(ME, { ids: IDS(4) }, { check: true, deps: fake(files) }), { ok: true, count: 4, skipped: 0, bytes: z.bytes })
})

test('ADA-U-05 한도: 파일 하나 · 전체 · id 수는 413 too-big, 읽을 것 없음 404, 고른 것 없음 400', async () => {
  const keep = { ...process.env }
  try {
    process.env.PRO_KEPT_FILE_MAX_MB = '1'
    await assert.rejects(AZ.artifactsZip(ME, { ids: IDS(2) }, { deps: fake({ 'a.md': 'x', '현장 영상.mp4': Buffer.alloc(2 * 1024 * 1024) }) }),
      (e) => e.status === 413 && e.why === 'too-big' && e.message.includes('현장 영상.mp4') && e.message.includes('2.0 MB') && e.message.includes('1 MB'))
    process.env.PRO_KEPT_FILE_MAX_MB = '100'
    process.env.PRO_KEPT_ZIP_MAX_MB = '1'
    await assert.rejects(AZ.artifactsZip(ME, { ids: IDS(2) }, { deps: fake({ 'a.bin': Buffer.alloc(700 * 1024), 'b.bin': Buffer.alloc(700 * 1024) }) }),
      (e) => e.status === 413 && e.why === 'too-big' && e.message.includes('1.4 MB'))
    process.env.PRO_KEPT_ZIP_MAX_FILES = '3'
    await assert.rejects(AZ.artifactsZip(ME, { ids: IDS(4) }, { deps: fake({}) }), (e) => e.status === 413 && e.why === 'too-big')
  } finally { for (const k of ['PRO_KEPT_FILE_MAX_MB', 'PRO_KEPT_ZIP_MAX_MB', 'PRO_KEPT_ZIP_MAX_FILES']) if (keep[k] === undefined) delete process.env[k]; else process.env[k] = keep[k] }
  await assert.rejects(AZ.artifactsZip(ME, { ids: IDS(2) }, { deps: fake({}, 2) }), (e) => e.status === 404 && e.why === 'none')
  await assert.rejects(AZ.artifactsZip(ME, { ids: ['../x', 3] }, { deps: fake({ 'a.md': 'x' }) }), (e) => e.status === 400)
  assert.equal(AZ.goingFor(ME), false)
  assert.equal(SE.zipsGoing(), 0)
})

test('ADA-U-06 차례: 같은 사람 409 mine · 동시 수가 차면 409 busy · 그만두면 자리를 돌려준다 · 보내는 중 실패는 zip 실패', async () => {
  // (this file runs with PRO_KEPT_ZIPS_AT_ONCE=1): a zip made and not read holds the one place
  const z = await AZ.artifactsZip(ME, { ids: IDS(1) }, { deps: fake({ 'a.md': 'x' }) })
  assert.equal(SE.zipsGoing(), 1)
  await assert.rejects(AZ.artifactsZip(ME, { ids: IDS(1) }, { deps: fake({ 'a.md': 'x' }) }), (e) => e.status === 409 && e.why === 'mine')
  await assert.rejects(AZ.artifactsZip(OTHER, { ids: IDS(1) }, { deps: fake({ 'a.md': 'x' }) }), (e) => e.status === 409 && e.why === 'busy')
  // given up (the one downloading went away): the place and the person are free again
  z.stream.destroy()
  for (let i = 0; i < 50 && SE.zipsGoing(); i++) await new Promise((r) => setTimeout(r, 10))
  assert.equal(SE.zipsGoing(), 0)
  assert.equal(AZ.goingFor(ME), false)
  // a file that cannot be read once the zip is going fails the zip — never an empty one in its place
  const bad = { sources: async () => ({ entries: entriesOf({ 'a.md': 'aaaa', 'b.md': 'bbbb' }), skipped: 0 }),
    open: async (src) => (src.data.toString() === 'bbbb' ? Readable.from((async function* () { yield Buffer.from('bb'); throw Object.assign(new Error('changed'), { code: 'ZIP_SOURCE_CHANGED' }) })()) : Readable.from([src.data])) }
  const z2 = await AZ.artifactsZip(OTHER, { ids: IDS(2) }, { deps: bad })
  await assert.rejects(readAll(z2.stream))
  for (let i = 0; i < 50 && SE.zipsGoing(); i++) await new Promise((r) => setTimeout(r, 10))
  assert.equal(SE.zipsGoing(), 0)
  assert.equal(AZ.goingFor(OTHER), false)
})

// ---------- with the local Supabase: the access rule and real storage objects ----------
const { q, pool } = await import('../lib/supa.js')
const { config } = await import('../config.js')
const db = await q('select 1 from pro_project_members limit 1').then(() => true).catch(() => false)
const T = config.tenantId
const stamp = crypto.randomBytes(3).toString('hex')
const made = { users: [], threads: [], keys: [], privateKeys: [] }
async function person(name, role) {
  const id = crypto.randomUUID()
  const email = `pro-ada-${role}-${stamp}@uengine.org`
  await q('insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,false)', [id, email, `ada-${role}-${stamp}`, T])
  await q('insert into pro_profile (user_id, name, email) values ($1,$2,$3)', [id, name, email])
  await q('insert into pro_team_members (tenant_id, user_id, added_by) values ($1,$2,$2) on conflict do nothing', [T, id])
  made.users.push(id)
  return { id, email, name }
}
async function thread(owner, kind, title) {
  const [t] = await q('insert into pro_threads(user_id,kind,title) values ($1,$2,$3) returning *', [owner.id, kind, title])
  made.threads.push(t.id)
  return t
}
const card = async (t, content) => (await q(`insert into pro_messages (thread_id, role, kind, content) values ($1,'agent','file',$2) returning id`, [t.id, content]))[0].id
after(async () => {
  if (!db) return pool.end().catch(() => {})
  const { admin } = await import('../lib/supa.js')
  if (made.keys.length) await admin.storage.from('files').remove(made.keys).catch(() => {})
  if (made.privateKeys.length) await admin.storage.from((await import('../lib/privateStore.js')).BUCKET).remove(made.privateKeys).catch(() => {})
  for (const id of made.threads) await q('delete from pro_threads where id=$1', [id]).catch(() => {})
  for (const id of made.users) {
    await q('delete from pro_project_members where user_id=$1', [id]).catch(() => {})
    await q('delete from pro_team_members where user_id=$1', [id]).catch(() => {})
    await q('delete from pro_profile where user_id=$1', [id]).catch(() => {})
    await q('delete from users where id=$1', [id]).catch(() => {})
  }
  await pool.end().catch(() => {})
})

test('ADA-I-01 권한: 방 주인 · 프로젝트 참여자는 열고, 남은 못 연다 · 남의 비공개 카드는 참여자도 못 연다', { skip: !db && 'no local database' }, async () => {
  const FC = await import('../lib/fileCards.js')
  const GARAM = await person('윤가람', 'owner')
  const TAEO = await person('문태오', 'member')
  const NAM = await person('남궁별', 'stranger')
  const chat = await thread(GARAM, 'chat', '채팅')
  const prj = await thread(GARAM, 'project', '가나정밀 설비 점검')
  await q(`insert into pro_project_members (thread_id, user_id, state, invited_by, tenant_id) values ($1,$2,'accepted',$3,$4)`, [prj.id, TAEO.id, GARAM.id, T])
  const a = await card(chat, { name: '메모.md', url: `${config.supabaseUrl}/storage/v1/object/public/files/x/a.md` })
  const b = await card(prj, { name: '점검표.md', projectFile: { slug: 'none', folder: crypto.randomUUID(), path: '설비점검/점검표.md' } })
  const c = await card(prj, { name: '첨부.pdf', private: { key: `mail/${T}/${GARAM.id}/a/0/x/attachment.pdf`, owner: GARAM.id } })
  const ids = [a, b, c]
  assert.deepEqual([...(await FC.cardsFor(GARAM, ids)).keys()].sort(), [...ids].sort())
  // the project's member: its folder's file, not the chat's card nor the owner's private one
  assert.deepEqual([...(await FC.cardsFor(TAEO, ids)).keys()], [b])
  assert.equal((await FC.cardsFor(NAM, ids)).size, 0)
  // one rule: cardFor is cardsFor of one
  for (const id of ids) for (const who of [GARAM, TAEO, NAM]) assert.equal(!!(await FC.cardFor(who, id)), (await FC.cardsFor(who, [id])).has(id))
  // (a stranger's zip: nothing of it is theirs — 404, and nothing counted)
  await assert.rejects(AZ.artifactsZip(NAM, { ids }), (e) => e.status === 404 && e.why === 'none')
})

test('ADA-I-02 실제 저장소 객체로 zip · 사라진 객체는 빼고 센다 · 파일 하나(raw)', { skip: !db && 'no local database' }, async () => {
  const { admin } = await import('../lib/supa.js')
  const GARAM = await person('윤가람', 'zip')
  const chat = await thread(GARAM, 'chat', '채팅')
  const put = async (key, data) => { const { error } = await admin.storage.from('files').upload(key, Buffer.from(data), { upsert: true, contentType: 'application/octet-stream' }); assert.equal(error, null); made.keys.push(key); return `${config.supabaseUrl}/storage/v1/object/public/files/${key}` }
  const base = `e2e-ada-${stamp}`
  const one = await card(chat, { name: '견적서.md', url: await put(`${base}/q.md`, '# 견적서\n| 점검 | 120만 원 |\n'), path: '/workspace/.bpmn/r1/납품/견적서.md' })
  const two = await card(chat, { name: '현장 사진.png', url: await put(`${base}/p.png`, 'PNGDATA') })
  const gone = await card(chat, { name: '지난주 메모.md', url: `${config.supabaseUrl}/storage/v1/object/public/files/${base}/none.md` })
  const away = await card(chat, { name: '다른 곳.pdf', url: 'https://example.invalid/a.pdf' })
  const z = await AZ.artifactsZip(GARAM, { ids: [one, two, gone, away], name: '채팅 산출물' })
  assert.equal(z.count, 2)
  assert.equal(z.skipped, 2)
  const zip = await JSZip.loadAsync(await readAll(z.stream))
  assert.deepEqual(Object.keys(zip.files).filter((n) => !zip.files[n].dir).sort(), ['납품/견적서.md', '현장 사진.png'])
  assert.equal(await zip.files['납품/견적서.md'].async('string'), '# 견적서\n| 점검 | 120만 원 |\n')
  // one file (the file menu's 내려받기): read where it is, under its own name
  const f = await AZ.artifactFile(GARAM, two)
  assert.equal(f.name, '현장 사진.png')
  assert.equal((await readAll(await f.open())).toString(), 'PNGDATA')
  await assert.rejects(AZ.artifactFile(GARAM, gone), (e) => e.status === 410)
  const other = await person('문태오', 'zip2')
  await assert.rejects(AZ.artifactFile(other, two), (e) => e.status === 404)
  // (nothing published for the download: no new object under the person's ws/ folder)
  const { data } = await admin.storage.from('files').list(`pgpt-pro/${GARAM.id}/ws`)
  assert.equal((data || []).length, 0)
})

test('ADA-I-03 열기와 내려받기는 같은 카드에서 같은 곳을 가리킨다(갈래 순서 대조)', { skip: !db && 'no local database' }, async () => {
  const FC = await import('../lib/fileCards.js')
  const P = await import('../lib/privateStore.js')
  const GARAM = await person('윤가람', 'same')
  const chat = await thread(GARAM, 'chat', '채팅')
  const pub = `${config.supabaseUrl}/storage/v1/object/public/files/e2e-ada-${stamp}/same/quote.md`
  const priv = `mail/${T}/${GARAM.id}/a/0/x/attachment.pdf`
  // (the private copy is there: a signed address is only made for an object that is)
  await P.put(priv, Buffer.from('%PDF-1.4 ada'), 'application/pdf')
  made.privateKeys.push(priv)
  const cards = {
    url: await card(chat, { name: '견적서.md', url: pub }),
    private: await card(chat, { name: '첨부.pdf', private: { key: priv, owner: GARAM.id } }),
    // (a project's file whose folder is not there: opening throws, the download has nothing — neither falls back to another place)
    project: await card(chat, { name: '점검표.md', projectFile: { slug: `none-${stamp}`, folder: crypto.randomUUID(), path: 'a/점검표.md' } }),
    gone: await card(chat, { name: '지난 메모.md', copyGone: { why: 'aged' } }),
    away: await card(chat, { name: '다른 곳.pdf', url: 'https://example.invalid/a.pdf' }),
  }
  const rows = await FC.cardsFor(GARAM, Object.values(cards))
  const where = async (id) => FC.cardSource(GARAM, rows.get(id)).catch(() => null)
  const opened = async (id) => FC.openFileCard(GARAM, id).then((c) => c, (e) => ({ failed: e.status || 500 }))
  // a card's address: the same storage object
  assert.deepEqual(await where(cards.url), { kind: 'storage', ...P.objectOfUrl((await opened(cards.url)).url) })
  // a private card: opening signs an address for that object; the download reads the object itself
  const o = await opened(cards.private)
  assert.ok(P.isSignedUrl(o.url))
  assert.deepEqual(await where(cards.private), { kind: 'storage', ...P.objectOfUrl(o.url) })
  // what opening cannot open, the download has no place for
  for (const k of ['project', 'gone']) {
    assert.ok((await opened(cards[k])).failed >= 400, k)
    assert.equal(await where(cards[k]), null, k)
  }
  // another site's address: opening hands it on as it is, the download does not fetch it (not this app's storage)
  assert.equal((await opened(cards.away)).url, 'https://example.invalid/a.pdf')
  assert.equal(await where(cards.away), null)
})
