// 브라우저 작업이 이 대화의 파일을 쓴다(2026-11-25 운영: 「AI 로 만든 문서나 대화창에 올려진 파일 내용을 브라우저 쪽으로 업로드를 못시키네」).
// lib/browserFiles.js — 후보 모으기와 권한(실제 DB), 고르기는 가짜 판정 서버(PRO_JUDGE_URL)로. 브라우저 · 모델 없이.
//   BQ-F-01 후보: 이 방의 파일 카드(AI 가 만든 것 · 채팅에 올린 것), 연결된 폴더(구성원일 때만), 받은 공유 — 남의 방 카드는 없다
//   BQ-F-02 판정: 하나가 확실하면 그것, 여럿이 그럴듯하면 카드에 올릴 것들, 맞는 것이 없으면 없음 — 판정이 읽는 것
//   BQ-F-03 폴더 파일 · 공유는 그 사람으로 읽고(접근이 없으면 읽지 않음), 방의 카드는 여기서 읽지 않는다(작업 공간 · 비공개 저장소 경로)
//   BQ-F-04 에이전트가 이름으로 준 파일(browser_task files — 2026-11-29 운영): 정확한 이름 · 작업 공간 경로 · 그 경로의 끝 이름으로만 찾는다
//           (뜻으로 고르지 않음), 못 찾은 이름은 그대로 돌려주고, 방이 없으면 아무것도 찾지 않는다
//   BQ-F-05 다른 사람의 방에 있는 파일은 이름 · 경로를 알아도 찾지 못한다
//   BQ-F-06 한 이름이 여러 파일에 맞으면 어느 것도 주지 않고 「여럿」으로(어디서 온 것 · 크기 · 경로) — 경로로는 가려진다, 열 개가 넘는 이름은
//           「넘침」으로
//   BQ-F-07 같은 턴에 에이전트가 쓴 파일(카드는 답 뒤에 선다 — turn.made): 쓴 파일만(답이 이름만 댄 경로 · 사람의 업로드 · 「..」 아님),
//           같은 경로의 카드와는 한 파일
//   BQ-F-08 이름으로 찾기에는 후보 30개 한도가 없다(오래된 카드 · 폴더의 61번째 파일도) — pick_file 의 후보는 그대로 30개,
//           고친 메일 첨부 사본의 카드는 「메일 첨부 파일」
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import http from 'node:http'

const asked = []
const answers = []
const judgeServer = await new Promise((r) => {
  const s = http.createServer((req, res) => {
    let raw = ''
    req.on('data', (c) => { raw += c })
    req.on('end', () => {
      const b = JSON.parse(raw)
      asked.push(b)
      res.writeHead(200, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify({ probabilities: answers.shift() || { none: 1 }, model: 'scripted' }))
    })
  })
  s.listen(0, '127.0.0.1', () => r(s))
})
process.env.PRO_JUDGE_URL = `http://127.0.0.1:${judgeServer.address().port}/judge`
process.env.PRO_JUDGE_LLM = '0'
const BF = await import('../lib/browserFiles.js')
const { q, pool } = await import('../lib/supa.js')
const up = await q('select 1').then(() => true, () => false)

const me = { id: crypto.randomUUID() }, other = { id: crypto.randomUUID() }
const threads = []
async function room(user) {
  const [t] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'project','파일 방') returning id`, [user.id])
  threads.push(t.id)
  return t.id
}
const card = (tid, role, content) => q(`insert into pro_messages(thread_id,role,kind,content) values ($1,$2,'file',$3)`, [tid, role, content])
const noFolder = { link: null, shares: [] }
after(async () => {
  judgeServer.close()
  if (up && threads.length) await q('delete from pro_threads where id = any($1)', [threads])
  await pool.end()
})

test('BQ-F-01 후보: 이 방의 파일 카드(AI 가 만든 것 · 채팅에 올린 것) · 연결된 폴더(구성원만) · 받은 공유, 남의 방은 없다', { skip: !up }, async () => {
  const tid = await room(me)
  await card(tid, 'user', { name: '메모.docx', url: 'https://storage.example/public/files/k1', size: 2048, attached: true })
  await card(tid, 'agent', { name: '통신망 장애 온톨로지 보고서.pdf', path: '/workspace/.bpmn/c1/report.pdf', size: 820000 })
  await card(tid, 'agent', { name: '통신망 장애 온톨로지 보고서.pdf', path: '/workspace/.bpmn/c1/report.pdf', size: 820000 }) // the same file shown twice: once
  const folders = {
    access: async (slug, user) => { if (user.id !== me.id) throw Object.assign(new Error('no'), { status: 403 }); return { folder: { slug } } },
    tree: async () => [{ path: 'docs/표준 조사.pdf', kind: 'blob', size: 3000 }, { path: 'docs', kind: 'tree' }],
  }
  const list = await BF.fileCandidates(me, tid, { deps: { folders, link: { slug: 'team-docs' }, shares: [{ id: 's1', name: '동료가 준 표.xlsx' }] } })
  assert.deepEqual(list.map((c) => [c.name, c.kind, c.from]), [
    ['통신망 장애 온톨로지 보고서.pdf', 'pdf', 'artifact'], ['메모.docx', 'docx', 'chat'], ['표준 조사.pdf', 'pdf', 'folder'], ['동료가 준 표.xlsx', 'xlsx', 'share']])
  assert.deepEqual(list[0].src, { card: list[0].src.card, path: '/workspace/.bpmn/c1/report.pdf', url: '', key: '' })
  // someone else asking about this room gets none of its cards, and no folder they are not a member of
  assert.deepEqual((await BF.fileCandidates(other, tid, { deps: { folders, link: { slug: 'team-docs' }, shares: [] } })).map((c) => c.name), [])
  // as a task's file: where its bytes are, never a page's address for a folder file or a share
  assert.deepEqual(BF.asTaskFile(list[2]), { name: '표준 조사.pdf', cid: 'folder:team-docs:docs/표준 조사.pdf', size: 3000, from: 'folder', path: 'docs/표준 조사.pdf', folder: { slug: 'team-docs', path: 'docs/표준 조사.pdf' } })
  assert.deepEqual(BF.asTaskFile(list[3]), { name: '동료가 준 표.xlsx', cid: 'share:s1', from: 'share', share: 's1' })
})

test('BQ-F-02 고르기: 확실한 하나(0.6)는 그대로, 여럿이 그럴듯하면 카드에 올릴 것들, 없으면 없음 — 판정은 이름 · 형식 · 크기 · 어디서 온 것과 할 일을 읽는다', { skip: !up }, async () => {
  const tid = await room(me)
  await card(tid, 'agent', { name: '통신망 장애 온톨로지 보고서.pdf', path: '/workspace/.bpmn/c2/a.pdf', size: 820000 })
  await card(tid, 'agent', { name: '광선로 단선 진단 해외 사례.pdf', path: '/workspace/.bpmn/c2/b.pdf', size: 410000 })
  await card(tid, 'user', { name: '회의 메모.txt', url: 'u', size: 900 })
  const list = await BF.fileCandidates(me, tid, { deps: noFolder })
  assert.deepEqual(list.map((c) => c.name), ['회의 메모.txt', '광선로 단선 진단 해외 사례.pdf', '통신망 장애 온톨로지 보고서.pdf'], '새것부터')
  answers.push({ f0: 0.02, f1: 0.88, f2: 0.05, none: 0.05 })
  const sure = await BF.readFile(list, '이 PDF 로 NotebookLM 에서 팟캐스트를 만든다 — 광선로 단선 진단 사례')
  assert.equal(sure.pick.name, '광선로 단선 진단 해외 사례.pdf')
  const a = asked.at(-1)
  assert.match(a.state, /작업: 이 PDF 로 NotebookLM 에서 팟캐스트를 만든다/)
  assert.deepEqual(a.options.map((o) => o.key), ['f0', 'f1', 'f2', 'none'])
  assert.equal(a.options[1].label, '광선로 단선 진단 해외 사례.pdf · pdf · 400 KB · 이 방에서 AI 가 만든 파일')
  assert.equal(a.options[0].label, '회의 메모.txt · txt · 1 KB · 채팅에 올린 파일')
  answers.push({ f0: 0.03, f1: 0.45, f2: 0.42, none: 0.1 })
  const two = await BF.readFile(list, '그 PDF 로 팟캐스트', { want: 'PDF 보고서' })
  assert.equal(two.pick, null)
  assert.deepEqual(two.maybe.map((c) => c.kind), ['pdf', 'pdf'])
  assert.match(asked.at(-1).state, /찾는 파일: PDF 보고서/)
  answers.push({ f0: 0.05, f1: 0.05, f2: 0.05, none: 0.85 })
  const none = await BF.readFile(list, '유튜브 링크로 노트북 만들기')
  assert.equal(none.pick, null)
  assert.deepEqual(none.maybe, [])
  assert.deepEqual(await BF.readFile([], 'x'), { pick: null, maybe: [], probabilities: {}, ms: 0 }, '후보가 없으면 묻지 않는다')
  // a sure one with a close second is not sure
  assert.equal(BF.filePick({ f1: 0.62, f2: 0.3 }, list).pick, null)
  assert.equal(BF.filePick({ f1: 0.7, f2: 0.1 }, list).pick.name, list[1].name)
})

test('BQ-F-03 폴더 파일 · 공유는 그 사람으로 읽고, 방의 카드는 여기서 읽지 않는다', async () => {
  const folders = { access: async (slug, user) => { if (user.id !== me.id) throw Object.assign(new Error('not a member'), { status: 403 }); return { folder: { slug } } }, readBlob: async (folder, ref, p) => Buffer.from(`${folder.slug}:${ref}:${p}`) }
  const shares = { bytes: async (user, id) => { if (user.id !== me.id) throw new Error('404'); return { buf: Buffer.from(`share:${id}`) } } }
  assert.equal(String(await BF.bytesOf(me, { folder: { slug: 'team-docs', path: 'docs/a.pdf' } }, { deps: { folders } })), 'team-docs:main:docs/a.pdf')
  await assert.rejects(BF.bytesOf(other, { folder: { slug: 'team-docs', path: 'docs/a.pdf' } }, { deps: { folders } }), /not a member/)
  assert.equal(String(await BF.bytesOf(me, { share: 's1' }, { deps: { shares } })), 'share:s1')
  await assert.rejects(BF.bytesOf(other, { share: 's1' }, { deps: { shares } }))
  assert.equal(await BF.bytesOf(me, { name: 'a.pdf', path: '/workspace/.bpmn/c/a.pdf' }), null)
})

test('BQ-F-04 이름으로 찾기: 정확한 이름 · 작업 공간 경로 · 그 경로의 끝 이름 — 비슷한 이름은 아니고, 못 찾은 이름은 그대로, 방이 없으면 아무것도', async () => {
  const list = [
    { id: 'card:1', name: 'Neo4j가 10주 만에 구현한 임베디드 그래프.pdf', kind: 'pdf', from: 'artifact', src: { card: 1, path: '/workspace/.bpmn/r1/neo4j-embedded.pdf' } },
    { id: 'card:2', name: '회의 메모.txt', kind: 'txt', from: 'chat', src: { card: 2, url: 'https://storage.example/m' } },
    { id: 'folder:d:docs/표.xlsx', name: '표.xlsx', kind: 'xlsx', from: 'folder', src: { slug: 'd', path: 'docs/표.xlsx' } },
  ]
  const ids = (r) => r.found.map((c) => c.id)
  // the exact name; the file's own workspace path; the last part of a path the agent gives (its copy, elsewhere in its workspace)
  assert.deepEqual(ids(await BF.namedFiles(me, 't1', ['Neo4j가 10주 만에 구현한 임베디드 그래프.pdf'], { list })), ['card:1'])
  assert.deepEqual(ids(await BF.namedFiles(me, 't1', ['/workspace/.bpmn/r1/neo4j-embedded.pdf'], { list })), ['card:1'])
  assert.deepEqual(ids(await BF.namedFiles(me, 't1', ['/workspace/outputs/회의 메모.txt'], { list })), ['card:2'])
  assert.deepEqual(ids(await BF.namedFiles(me, 't1', ['/workspace/tmp/neo4j-embedded.pdf'], { list })), ['card:1'])
  // (a name written in decomposed Hangul is the same name)
  assert.deepEqual(ids(await BF.namedFiles(me, 't1', ['회의 메모.txt'.normalize('NFD')], { list })), ['card:2'])
  // the same file named twice is given once; names not there come back as they were — a name that only looks alike is not the file
  const r = await BF.namedFiles(me, 't1', ['표.xlsx', 'docs/표.xlsx', '  표.xlsx ', '없는 파일.pdf', 'Neo4j 임베디드 그래프.pdf', 'NEO4J-EMBEDDED.PDF', '', null], { list })
  assert.deepEqual(ids(r), ['folder:d:docs/표.xlsx'])
  assert.deepEqual(r.missing, ['없는 파일.pdf', 'Neo4j 임베디드 그래프.pdf', 'NEO4J-EMBEDDED.PDF'])
  // no room (a run nobody watches, no chat): nothing is looked up, every name comes back
  let looked = 0
  assert.deepEqual(await BF.namedFiles(me, null, ['표.xlsx'], { list: new Proxy(list, { get: (t, k) => { looked++; return t[k] } }) }), { found: [], missing: ['표.xlsx'], ambiguous: [], dropped: [] })
  assert.equal(looked, 0)
  assert.deepEqual(await BF.namedFiles(me, 't1', [], { list }), { found: [], missing: [], ambiguous: [], dropped: [] })
  assert.deepEqual(await BF.namedFiles(me, 't1', undefined, { list }), { found: [], missing: [], ambiguous: [], dropped: [] })
  // as a task's file, it keeps where its bytes are and where it came from (the agent's origin is set by lib/agentBrowser.js)
  assert.deepEqual(BF.asTaskFile(list[0]), { name: 'Neo4j가 10주 만에 구현한 임베디드 그래프.pdf', cid: 'card:1', from: 'artifact', path: '/workspace/.bpmn/r1/neo4j-embedded.pdf' })
})

test('BQ-F-05 다른 사람의 방에 있는 파일은 이름 · 경로를 알아도 찾지 못한다', { skip: !up }, async () => {
  const tid = await room(me)
  await card(tid, 'agent', { name: '내 보고서.pdf', path: '/workspace/.bpmn/f5/mine.pdf', size: 100 })
  const theirs = await room(other)
  await card(theirs, 'agent', { name: '남의 보고서.pdf', path: '/workspace/.bpmn/f5/theirs.pdf', size: 100 })
  const r = await BF.namedFiles(me, tid, ['내 보고서.pdf', '남의 보고서.pdf', '/workspace/.bpmn/f5/theirs.pdf'], { deps: noFolder })
  assert.deepEqual(r.found.map((c) => c.name), ['내 보고서.pdf'])
  assert.deepEqual(r.missing, ['남의 보고서.pdf', '/workspace/.bpmn/f5/theirs.pdf'])
  // asking about their room by its id gives nothing either
  assert.deepEqual((await BF.namedFiles(me, theirs, ['남의 보고서.pdf'], { deps: noFolder })).found, [])
})

test('BQ-F-06 한 이름이 여러 파일에 맞으면 어느 것도 주지 않는다 — 어디서 온 것 · 크기 · 경로와 함께 「여럿」, 경로로는 가려진다 · 열 개가 넘는 이름은 넘침', async () => {
  const list = [
    { id: 'card:1', name: '보고서.pdf', kind: 'pdf', size: 2048, from: 'artifact', src: { card: 1, path: '/workspace/.bpmn/r1/a/보고서.pdf' } },
    { id: 'card:2', name: '보고서.pdf', kind: 'pdf', size: 900, from: 'chat', src: { card: 2, path: '/workspace/uploads/보고서.pdf' } },
    { id: 'folder:d:docs/보고서.pdf', name: '보고서.pdf', kind: 'pdf', from: 'folder', src: { slug: 'd', path: 'docs/보고서.pdf' } },
    { id: 'card:3', name: '표.xlsx', kind: 'xlsx', from: 'artifact', src: { card: 3, path: '/workspace/.bpmn/r1/표.xlsx' } },
  ]
  const r = await BF.namedFiles(me, 't1', ['보고서.pdf', '/workspace/.bpmn/r1/a/보고서.pdf', '표.xlsx'], { list })
  assert.deepEqual(r.found.map((c) => c.id), ['card:1', 'card:3'], '경로로 준 것은 그 파일 하나')
  assert.deepEqual(r.ambiguous, [{ name: '보고서.pdf', options: [
    // (a card's id too — 12-08, change open-doc-apply-in-office: what the agent gives to pick one of them again)
    { name: '보고서.pdf', from: 'made by the AI in this room', card: 'card:1', size: 2048, path: '/workspace/.bpmn/r1/a/보고서.pdf' },
    { name: '보고서.pdf', from: 'posted in the chat', card: 'card:2', size: 900, path: '/workspace/uploads/보고서.pdf' },
    { name: '보고서.pdf', from: "in the room's linked knowledge", path: 'docs/보고서.pdf' }], cards: 2 }])
  assert.deepEqual(r.missing, [])
  // (a basename that fits two files is just as unsure)
  assert.equal((await BF.namedFiles(me, 't1', ['/tmp/보고서.pdf'], { list })).ambiguous.length, 1)
  // a task takes ten: the rest come back as left out
  const many = Array.from({ length: 12 }, (_, i) => `f${i}.pdf`)
  const m = await BF.namedFiles(me, 't1', many, { list })
  assert.deepEqual(m.missing, many.slice(0, 10))
  assert.deepEqual(m.dropped, ['f10.pdf', 'f11.pdf'])
})

test('BQ-F-07 같은 턴에 에이전트가 쓴 파일(카드는 답 뒤에): 쓴 파일만 — 답이 이름만 댄 경로 · 사람의 업로드 · 「..」 은 아니고, 같은 경로의 카드와는 한 파일', async () => {
  const turn = { made: [
    { name: 'Neo4j 임베디드 그래프.pdf', path: '/workspace/.bpmn/r7/neo4j.pdf', ext: 'pdf' },
    { name: '답이 이름만 댄 것.pdf', path: '/workspace/.bpmn/r7/named.pdf', src: 'https://storage.example/signed/named.pdf', collected: true },
    { name: '업로드.pdf', path: '/workspace/uploads/업로드.pdf' },
    { name: '밖.pdf', path: '/workspace/.bpmn/r7/../../etc/밖.pdf' },
    { name: '스트림 사본.pdf', path: '/workspace/.bpmn/r7/copy.pdf', src: 'https://storage.example/signed/copy.pdf' },
  ] }
  assert.deepEqual(BF.turnFiles(turn).map((c) => [c.id, c.name, c.from, c.src.stream || '']), [
    ['turn:/workspace/.bpmn/r7/neo4j.pdf', 'Neo4j 임베디드 그래프.pdf', 'artifact', ''],
    ['turn:/workspace/.bpmn/r7/copy.pdf', '스트림 사본.pdf', 'artifact', 'https://storage.example/signed/copy.pdf']])
  assert.deepEqual(BF.turnFiles(null), [])
  // found by name or path with no card yet; as a task's file it keeps its workspace path (and the stream's copy, where it has one)
  const r = await BF.namedFiles(me, 't1', ['Neo4j 임베디드 그래프.pdf', '/workspace/.bpmn/r7/copy.pdf', '답이 이름만 댄 것.pdf', '업로드.pdf'], { list: [], turn })
  assert.deepEqual(r.found.map((c) => c.id), ['turn:/workspace/.bpmn/r7/neo4j.pdf', 'turn:/workspace/.bpmn/r7/copy.pdf'])
  assert.deepEqual(r.missing, ['답이 이름만 댄 것.pdf', '업로드.pdf'])
  assert.deepEqual(BF.asTaskFile(r.found[1]), { name: '스트림 사본.pdf', cid: 'turn:/workspace/.bpmn/r7/copy.pdf', from: 'artifact', path: '/workspace/.bpmn/r7/copy.pdf', stream: 'https://storage.example/signed/copy.pdf' })
  // the same path already on a card (an earlier turn's): one file, not two — the card's
  const card = { id: 'card:7', name: 'Neo4j 임베디드 그래프.pdf', kind: 'pdf', size: 3000, from: 'artifact', src: { card: 7, path: '/workspace/.bpmn/r7/neo4j.pdf' } }
  const both = await BF.namedFiles(me, 't1', ['Neo4j 임베디드 그래프.pdf'], { list: [card], turn })
  assert.deepEqual([both.found.map((c) => c.id), both.ambiguous], [['card:7'], []])
})

test('BQ-F-08 이름으로 찾기에는 30개 한도가 없다 — 오래된 카드 · 폴더의 61번째 파일도, pick_file 의 후보는 그대로 30개 · 고친 메일 첨부 사본은 「메일 첨부 파일」', { skip: !up }, async () => {
  const tid = await room(me)
  // the oldest first: 35 cards, the first one the oldest
  for (let i = 0; i < 35; i++) await q(`insert into pro_messages(thread_id,role,kind,content,created_at) values ($1,'agent','file',$2, now() - ($3 || ' minutes')::interval)`, [tid, { name: `문서 ${i}.pdf`, path: `/workspace/.bpmn/f8/${i}.pdf`, size: 100 }, String(100 - i)])
  await card(tid, 'agent', { name: '고친 첨부.docx', private: { key: 'mail/t/u/x/edited.docx' }, edited: true, mailAtt: { actionId: 'a1', i: 0, name: '고친 첨부.docx' } })
  const tree = Array.from({ length: 70 }, (_, i) => ({ path: `docs/폴더 문서 ${i}.pdf`, kind: 'blob', size: 10 }))
  const folders = { access: async () => ({ folder: { slug: 'f8' } }), tree: async () => tree }
  const deps = { folders, link: { slug: 'f8' }, shares: [] }
  const capped = await BF.fileCandidates(me, tid, { deps })
  assert.equal(capped.length, BF.MAX_CANDIDATES, 'pick_file 의 후보는 30개')
  assert.ok(!capped.some((c) => c.name === '문서 0.pdf'))
  const r = await BF.namedFiles(me, tid, ['문서 0.pdf', '폴더 문서 69.pdf', '고친 첨부.docx'], { deps })
  assert.deepEqual(r.found.map((c) => [c.name, c.from]), [['문서 0.pdf', 'artifact'], ['폴더 문서 69.pdf', 'folder'], ['고친 첨부.docx', 'mail']])
  assert.deepEqual(r.missing, [])
  assert.equal(capped.find((c) => c.name === '고친 첨부.docx')?.from, 'mail', '「이 방에서 AI 가 만든 파일」이 아니다')
  assert.equal(BF.fromText('mail'), '메일 첨부 파일')
})

test('BQ-F-09 브라우저에서 받은 ZIP은 같은 방의 소유자에게만 다운로드로 표시한다', { skip: !up }, async () => {
  const tid = await room(me)
  await card(tid, 'agent', { name: '모의.zip', key: 'demo/key', taskId: 'demo', fromTask: { by: 'agent' } })
  for (let i = 0; i < 6; i++) await card(tid, 'user', { name: i + '.pdf' })
  const { candidates } = await import('../lib/browserFilePicker.js')
  const read = (user, id) => BF.fileCandidates(user, id, { deps: noFolder })
  const list = await candidates({ userId: me.id, threadId: tid }, read)
  assert.equal(list.length, 7)
  assert.equal(list[0].name, '모의.zip')
  assert.equal(list[0].download, true)
  assert.deepEqual(await candidates({ userId: other.id, threadId: tid }, read), [])
})
