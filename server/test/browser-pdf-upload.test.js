// PDF 로 저장하고 다른 사이트에 올리기(2026-11-25 녹화: Medium 글이 NotebookLM 의 웹사이트 소스로 들어가지 않고 「소스 0개」에서 2분을
// 기다렸다 — 사용자 「내 계정으로 접근해서 인쇄시킨 후, pdf 등으로 만든후에 노트북엘엠에 넣어야 해」). 브라우저 · DB · 모델 없이, 가짜 페이지와
// 가짜 파일 선택 창으로:
//   BQ-T-01 save_pdf(lib/browser.js pagePdf): 페이지를 인쇄한 PDF 가 파일 카드가 되고 이 작업의 파일이 된다(attach_file 이 쓰는 이름)
//   BQ-T-02 인쇄하지 못하는 브라우저(사람 PC 의 브라우저) · 시간 안에 못 찍은 페이지 → 그렇다고 돌려준다
//   BQ-T-03 업로드(ServerDriver.attach): 파일 칸이면 그 칸에, 아니면 그 단추가 여는 파일 선택 창에
//   BQ-T-04 NotebookLM 스킬이 웹사이트 소스가 안 들어갈 때의 길 — 작업이 받은 파일 → pick_file 「그 글의 PDF」 → 열기 · PDF 저장 → 파일 업로드
//           차례로(2026-11-29: 에이전트가 만든 PDF 가 방에 있는데 올리지 못했다), 「소스 N개」가 N+1 이 되지 않으면, 올리기를 취소하면 멈춘다,
//           Medium 은 바로 PDF 를 말한다
//   BQ-T-05 save_pdf 는 작업이 인쇄하지 않은 같은 이름의 파일(사람 · 에이전트 · pick_file 의 것)을 바꾸지 않고 새 이름을 쓴다 — 자기가
//           인쇄한 같은 이름은 바꾸고, 그 파일에 받은 올리기 허락은 새 파일로 넘어가지 않는다
//   BQ-T-06 올리기 허락은 파일 그 자체(어디에 있는 바이트인가)에 — 같은 이름의 다른 파일은 다시 묻는다
//   BQ-T-07 작업 공간이 이 서버에 없는 파일: 에이전트가 이 턴에 준 파일은 에이전트 스트림이 알려 준 사본으로 — 다른 파일은 그 주소를 쓰지 않는다
//   BQ-T-08 카드 없이 올리는 작업의 파일은 사람이 채팅에서 시킨 작업(own)의 것뿐 — 사람의 것이 아닌 실행(회사 루틴: own 아님 · 읽기 전용도 아님)이
//           만든 파일은 판정 · 카드를 거친다(카드에서 「취소」면 올리지 않음)
//   BQ-T-09 에이전트가 시작한 작업: 사람이 말한 사이트에는 카드 없이, 다른 사이트에는 판정 · 카드를 거친다
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
// (this test's made-up sites run on this machine: the server's browser may open them — lib/privateNet.js)
process.env.PRO_BROWSER_PRIVATE_ALLOW ??= '127.0.0.1,localhost'

const { pagePdf, uploadAllowed, uploadKey, fileId, localCopy, storageAddress } = await import('../lib/browser.js')
const { ServerDriver } = await import('../lib/browserServer.js')
const PDF = Buffer.from('%PDF-1.7\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n')

test('BQ-T-01 save_pdf: 지금 화면을 인쇄한 PDF 가 비공개 저장소(주소 없음)의 파일 카드가 되고, 「만든 파일」로 이 작업의 파일이 된다', async () => {
  const kept = [], posted = []
  const d = { pdf: async () => PDF, title: async () => 'Agentic AI in practice | Medium' }
  const task = { userId: 'u1', threadId: 't1', id: 'task1', files: [{ name: '메모.pdf', url: 'https://files.example/m.pdf', origin: 'attached' }] }
  const out = await pagePdf(d, task, '', { keep: async (key, buf) => { kept.push({ key, buf }) }, post: async (...a) => { posted.push(a) } })
  assert.equal(kept.length, 1)
  // private: the person's own key in the private bucket's browser/ folder, never the public 'files' bucket (2026-11-25 review)
  assert.match(kept[0].key, /^browser\/[A-Za-z0-9._-]+\/u1\/[0-9a-f-]{36}\/page\.pdf$/)
  assert.ok(kept[0].buf.subarray(0, 5).equals(Buffer.from('%PDF-')))
  const card = posted[0][4]
  assert.deepEqual(posted[0].slice(0, 4), ['u1', 't1', 'agent', 'file'])
  assert.equal(card.name, 'Agentic AI in practice Medium.pdf', '이름은 페이지 제목에서(파일 이름에 못 쓰는 글자는 뺀다)')
  assert.deepEqual(card.private, { key: kept[0].key })
  assert.equal(card.url, undefined, '카드에 주소가 없다(열 때마다 잠깐 서명한 주소)')
  assert.equal(card.taskId, 'task1')
  const made = task.files.at(-1)
  assert.deepEqual(task.files.map((f) => f.name), ['메모.pdf', 'Agentic AI in practice Medium.pdf'], '이 작업의 파일 — attach_file 이 이 이름으로 쓴다')
  assert.equal(made.origin, 'made', '사람이 붙인 파일이 아니다: 에이전트의 작업이 사람이 말하지 않은 사이트에 올리기 전에는 묻는다')
  assert.deepEqual(made.private, { key: kept[0].key })
  assert.equal(made.url, undefined)
  assert.match(out, /^saved Agentic AI in practice Medium\.pdf \(1 KB\) — one of this task's files now: give it to a site with attach_file name "Agentic AI in practice Medium\.pdf"$/)
  // a name given by the agent wins; the same name again replaces, not doubles
  await pagePdf(d, task, 'medium-article.pdf', { keep: async () => {}, post: async () => {} })
  await pagePdf(d, task, 'medium-article', { keep: async () => {}, post: async () => {} })
  assert.deepEqual(task.files.map((f) => f.name), ['메모.pdf', 'Agentic AI in practice Medium.pdf', 'medium-article.pdf'])
})

test('BQ-T-02 인쇄하지 못하는 브라우저 · 시간 안에 못 찍은 페이지는 그렇다고 돌려주고, 아무것도 남기지 않는다', async () => {
  const none = async () => { throw new Error('should not keep') }
  assert.match(await pagePdf({ title: async () => '' }, { files: [] }, 'x', { keep: none, post: none }), /^error: this browser \(the one on the person's PC\) cannot save a page as PDF/)
  assert.match(await pagePdf({ pdf: async () => null }, { files: [] }, 'x', { keep: none, post: none }), /^error: the page could not be printed as PDF within the time/)
})

// ---- the upload: a fake Playwright page (its element by number, its file chooser) under the server's driver ----
function fakePage({ input }) {
  const calls = []
  const el = {
    evaluate: async (fn) => fn({ tagName: input ? 'INPUT' : 'BUTTON', type: input ? 'file' : 'button' }),
    setInputFiles: async (f) => { calls.push(['setInputFiles', f]) },
    click: async () => { calls.push(['click']); setTimeout(() => chooser.resolve?.(), 5) },
    first() { return this },
  }
  const chooser = {}
  const page = {
    locator: (sel) => { calls.push(['locator', sel]); return el },
    waitForEvent: (name) => { calls.push(['waitForEvent', name]); return new Promise((r) => { chooser.resolve = () => r({ setFiles: async (f) => { calls.push(['chooser.setFiles', f]) } }) }) },
    pdf: async (opts) => { calls.push(['pdf', opts]); return PDF },
  }
  return { page, calls }
}
const driverOn = (page) => { const d = new ServerDriver('u-fake'); d.page = page; d.frameOf = new Map(); return d }

test('BQ-T-03 업로드: 파일 칸이면 그 칸에 바로, 아니면 그 단추를 눌러 열린 파일 선택 창에 — 인쇄는 A4 · 배경 포함', async () => {
  const a = fakePage({ input: true })
  await driverOn(a.page).attach(7, '/tmp/medium-article.pdf')
  assert.deepEqual(a.calls, [['locator', '[data-pro-idx="7"]'], ['locator', '[data-pro-idx="7"]'], ['setInputFiles', '/tmp/medium-article.pdf']])
  const b = fakePage({ input: false })
  await driverOn(b.page).attach(3, '/tmp/medium-article.pdf')
  assert.deepEqual(b.calls.filter((c) => c[0] !== 'locator'), [['waitForEvent', 'filechooser'], ['click'], ['chooser.setFiles', '/tmp/medium-article.pdf']])
  const c = fakePage({ input: true })
  const buf = await driverOn(c.page).pdf()
  assert.ok(buf.equals(PDF))
  assert.deepEqual(c.calls, [['pdf', { format: 'A4', printBackground: true }]])
})

test('BQ-T-04 NotebookLM 스킬: 웹사이트 소스에 오류 표시 · 「소스 0개」 그대로면 기다리지 않고 — 받은 파일 → pick_file → 글 열기 · save_pdf 차례로 「파일 업로드」 attach_file, Medium 은 바로 PDF', () => {
  const md = fs.readFileSync(path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'skills', 'notebooklm', 'SKILL.md'), 'utf8')
  const part = md.split('## 웹사이트 소스가 들어가지 않을 때')[1]?.split('\n## ')[0] || ''
  assert.ok(part, '스킬에 그 절이 있다')
  for (const w of ['소스 N개', '소스 N+1개', '오류 표시', '이 작업의 파일', 'pick_file', '그 글의 PDF', 'save_pdf', '파일 업로드', 'attach_file', 'Medium']) assert.ok(part.includes(w), w)
  // (the person cancels the upload on the card: it stops there — not the print route instead)
  const cancel = part.split('\n').find((l) => l.includes('취소') && l.includes('not uploaded')) || ''
  assert.match(cancel, /멈춘다/)
  assert.match(cancel, /3 처럼 다른 길로 넣으려 하지 말고/)
  // (a) the file the task was given → (b) pick_file → (c) print it: in that order, and what save_pdf made is uploaded after it
  assert.ok(part.indexOf('이 작업의 파일') < part.indexOf('pick_file') && part.indexOf('pick_file') < part.indexOf('save_pdf'), '받은 파일 → pick_file → save_pdf')
  assert.ok(part.indexOf('save_pdf') < part.lastIndexOf('attach_file'), '저장한 다음 올린다')
})

test('BQ-T-05 save_pdf: 작업이 인쇄하지 않은 같은 이름의 파일은 그대로 두고 새 이름으로, 자기가 인쇄한 같은 이름은 바꾸되 그 파일의 올리기 허락은 넘어가지 않는다', async () => {
  const d = { pdf: async () => PDF, title: async () => '그 글' }
  const none = { keep: async () => {}, post: async () => {} }
  const agentFile = { name: '그 글.pdf', cid: 'card:9', path: '/workspace/.bpmn/r/그 글.pdf', from: 'artifact', origin: 'agent' }
  const task = { userId: 'u1', threadId: 't1', id: 'task5', files: [agentFile], uploadOk: new Set([uploadKey('card:9', 'notebooklm.google.com')]) }
  const out = await pagePdf(d, task, '', none)
  assert.match(out, /^saved 그 글 \(2\)\.pdf /, out)
  assert.deepEqual(task.files.map((f) => [f.name, f.origin]), [['그 글.pdf', 'agent'], ['그 글 (2).pdf', 'made']], '에이전트가 준 파일은 그대로')
  assert.ok(task.uploadOk.has(uploadKey('card:9', 'notebooklm.google.com')), '그 파일의 허락도 그대로')
  // (decomposed Hangul is the same name: still not the agent's file, and its own print of that name is replaced — names kept composed)
  await pagePdf(d, task, '그 글'.normalize('NFD'), none)
  assert.deepEqual(task.files.map((f) => [f.name, f.origin]), [['그 글.pdf', 'agent'], ['그 글 (2).pdf', 'made']])
  // its own print again under the same name: replaced, and what was allowed for the old one is not allowed for the new one
  const old = task.files.find((f) => f.name === '그 글 (2).pdf')
  task.uploadOk.add(uploadKey(fileId(old), 'notebooklm.google.com'))
  await pagePdf(d, task, '그 글 (2)', none)
  const now = task.files.filter((f) => f.name === '그 글 (2).pdf')
  assert.equal(now.length, 1)
  assert.notEqual(fileId(now[0]), fileId(old))
  assert.ok(!task.uploadOk.has(uploadKey(fileId(old), 'notebooklm.google.com')), '바뀐 파일의 허락은 지운다')
  assert.ok(!task.uploadOk.has(uploadKey(fileId(now[0]), 'notebooklm.google.com')), '새 파일은 다시 묻는다')
})

test('BQ-T-06 올리기 허락은 파일 그 자체에: 허락받은 파일은 그대로 올라가고, 이름이 같은 다른 파일은 허락받지 않은 것이다', async () => {
  const s = { driver: { url: () => 'https://notebooklm.google.com/notebook/1' } }
  const a = { name: '보고서.pdf', cid: 'card:1', from: 'artifact', origin: 'agent' }
  const b = { name: '보고서.pdf', cid: 'folder:docs:보고서.pdf', from: 'folder', origin: 'picked' }
  // (nobody to ask in this check: a file not allowed yet is refused rather than asked about)
  const task = { id: 't6', unattended: true, uploadOk: new Set([uploadKey(fileId(a), 'notebooklm.google.com')]) }
  assert.deepEqual(await uploadAllowed(s, task, a), { yes: true })
  assert.equal((await uploadAllowed(s, task, b)).yes, false, '같은 이름 · 다른 파일')
  assert.equal((await uploadAllowed({ driver: { url: () => 'https://elsewhere.example/' } }, task, a)).yes, false, '다른 사이트')
  // the file is who it is by where its bytes are
  assert.equal(fileId({ name: 'x.pdf', private: { key: 'browser/t/u/1/page.pdf' } }), 'browser/t/u/1/page.pdf')
  assert.equal(fileId({ name: 'x.pdf', folder: { slug: 'd', path: 'a/x.pdf' } }), 'folder:d:a/x.pdf')
  assert.equal(fileId({ name: 'x.pdf', path: '/workspace/.bpmn/r/x.pdf' }), '/workspace/.bpmn/r/x.pdf')
  // the person's own attachment needs no allowing
  assert.deepEqual(await uploadAllowed(s, { ...task, uploadOk: new Set() }, { name: '보고서.pdf', url: 'u', origin: 'attached' }), { yes: true })
})

test('BQ-T-07 작업 공간에서 찾을 수 없는 파일: 에이전트가 이 턴에 준 파일은 에이전트 스트림이 알려 준 사본으로 받고, 다른 출처의 파일은 그 주소를 쓰지 않는다', async () => {
  const http = await import('node:http')
  const srv = await new Promise((r) => { const x = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'application/pdf' }); res.end(PDF) }); x.listen(0, '127.0.0.1', () => r(x)) })
  try {
    // (the stream's address is read only from this company's storage: the test server stands in for it)
    const { config } = await import('../config.js')
    const keepBase = config.supabaseUrl
    config.supabaseUrl = `http://127.0.0.1:${srv.address().port}`
    const stream = `http://127.0.0.1:${srv.address().port}/storage/v1/object/sign/files/x.pdf?token=t`
    const f = { name: '같은 턴의 글.pdf', path: `/workspace/.bpmn/bq-t07-${process.pid}/x.pdf`, from: 'artifact', cid: 'turn:x', origin: 'agent', stream }
    // any other host — even this machine on another port — is never read
    await assert.rejects(localCopy({ ...f, stream: `http://127.0.0.1:1/storage/v1/object/sign/files/x.pdf` }, 'u1'), /cannot be given|no stored copy/)
    assert.equal(storageAddress('http://10.0.0.5/storage/v1/object/sign/a', 'https://db.example.com'), false)
    assert.equal(storageAddress('https://db.example.com/storage/v1/object/sign/files/a?token=1', 'https://db.example.com'), true)
    assert.equal(storageAddress('https://db.example.com/rest/v1/users', 'https://db.example.com'), false)
    assert.equal(storageAddress('https://u:p@db.example.com/storage/v1/object/sign/a', 'https://db.example.com'), false)
    let file, done
    try { ({ file, done } = await localCopy(f, 'u1')) } finally { config.supabaseUrl = keepBase }
    try {
      assert.equal(path.basename(file), '같은 턴의 글.pdf')
      assert.ok(fs.readFileSync(file).equals(PDF))
    } finally { await done() }
    assert.equal(fs.existsSync(file), false, '임시 사본은 지운다')
    // (only a file the agent was given this turn reads that address: a picked one with the same field does not)
    await assert.rejects(localCopy({ ...f, origin: 'picked' }, 'u1'), /no stored copy/)
  } finally { srv.close() }
})

// (the upload gate's judge and card, faked: what the person's words say, what they pressed)
const uploadDeps = (named, choice = '취소') => {
  const seen = { judged: [], cards: [] }
  return { seen, deps: { ask: async (x) => { seen.judged.push(x); return { probabilities: named ? { named: 0.9, not: 0.1 } : { named: 0.05, not: 0.95 }, via: 'test' } },
    wait: async (s, task, x) => { seen.cards.push(x); return `chose: ${choice}.` } } }
}
const madeFile = { name: '보고서.pdf', private: { key: 'browser/t/u/9/page.pdf' }, origin: 'made' }
const onSite = (host) => ({ driver: { url: () => `https://${host}/x` } })
const taskOf = (more) => ({ id: 'tu', uploadOk: new Set(), asked: '보고서 정리해 줘', heard: [], unattended: false, ...more })

test('BQ-T-08 카드 없이 올리는 것은 사람이 채팅에서 시킨 작업뿐: 회사 루틴처럼 사람의 것이 아닌 실행이 만든 파일은 판정 · 카드를 거친다', async () => {
  // the person's own chat task: no judge, no card
  const own = uploadDeps(false)
  assert.deepEqual(await uploadAllowed(onSite('notes.example'), taskOf({ own: true }), madeFile, undefined, own.deps), { yes: true })
  assert.deepEqual([own.seen.judged.length, own.seen.cards.length], [0, 0])
  // a routine's run (own false, not marked unattended): its words are judged, then the card — 「취소」 leaves the file where it is
  const routine = uploadDeps(false)
  const r = await uploadAllowed(onSite('notes.example'), taskOf({ own: false }), madeFile, undefined, routine.deps)
  assert.equal(r.yes, false)
  assert.match(r.why, /did not allow uploading "보고서\.pdf" to notes\.example/)
  assert.equal(routine.seen.judged.length, 1)
  assert.equal(routine.seen.cards.length, 1)
  assert.match(routine.seen.cards[0].message[1].question, /「보고서\.pdf」을\(를\) notes\.example\(notes\.example\)에 올릴까요\?/)
  // approved on the card: it goes, and is not asked about again on that site
  const ok = uploadDeps(false, '승인')
  const t = taskOf({ own: false })
  assert.deepEqual(await uploadAllowed(onSite('notes.example'), t, madeFile, undefined, ok.deps), { yes: true })
  assert.deepEqual(await uploadAllowed(onSite('notes.example'), t, madeFile, undefined, ok.deps), { yes: true })
  assert.equal(ok.seen.cards.length, 1)
  // nobody watching at all: not uploaded, nobody asked
  const none = uploadDeps(true, '승인')
  assert.equal((await uploadAllowed(onSite('notes.example'), taskOf({ own: false, unattended: true }), madeFile, undefined, none.deps)).yes, false)
  assert.deepEqual([none.seen.judged.length, none.seen.cards.length], [0, 0])
})

test('BQ-T-09 에이전트가 시작한 작업의 파일: 사람이 말한 사이트에는 카드 없이, 다른 사이트에는 판정 · 카드를 거친다', async () => {
  const agent = (more) => taskOf({ own: true, byAgent: true, sites: ['notebooklm.google.com'], ...more })
  const named = uploadDeps(false)
  assert.deepEqual(await uploadAllowed(onSite('notebooklm.google.com'), agent(), { ...madeFile, origin: 'agent' }, undefined, named.deps), { yes: true })
  assert.deepEqual([named.seen.judged.length, named.seen.cards.length], [0, 0])
  // another site: the person's words do not name it → the card, and 「취소」 keeps it off
  const off = uploadDeps(false)
  const r = await uploadAllowed(onSite('other.example'), agent(), { ...madeFile, origin: 'agent' }, undefined, off.deps)
  assert.equal(r.yes, false)
  assert.deepEqual([off.seen.judged.length, off.seen.cards.length], [1, 1])
  // their own words named that file and that site: it goes without the card
  const said = uploadDeps(true)
  assert.deepEqual(await uploadAllowed(onSite('other.example'), agent({ asked: '보고서.pdf 를 other.example 에 올려 줘' }), { ...madeFile, origin: 'agent' }, undefined, said.deps), { yes: true })
  assert.deepEqual([said.seen.judged.length, said.seen.cards.length], [1, 0])
})

// (change generated-report-handoff GRH-05 · GRH-05b · GRH-05c — the file goes up only when the existing order chose the file; links stay links)
test('NotebookLM report handoff distinguishes the Drive picker from the local upload control', () => {
  const md = fs.readFileSync(new URL('../../skills/notebooklm/SKILL.md', import.meta.url), 'utf8')
  const head = '### 문서 자체를 올리기로 했을 때 — 그 파일을 정확히 넣기'
  const report = md.split(head)[1]?.split('\n## ')[0] || ''
  assert.ok(report, '스킬에 그 절이 있다')
  // it comes after the order that decides file or links (「언제 아닌가」), inside the links section — never before it
  assert.ok(md.indexOf('### 언제 아닌가 — 문서 자체를 올릴 때') < md.indexOf(head) && md.indexOf('## 링크를 모아 둔 문서로 노트북을 만들 때') < md.indexOf(head))
  assert.match(report.split('\n').find((l) => l.startsWith('- ')) || '', /위의 순서로 문서 파일 자체를 올리기로 정했을 때만.*링크를 말하지 않았어도.*보고서 파일은 올리지 않는다/)
  assert.match(report, /이 작업의 파일.*없을 때만 pick_file/)
  assert.match(report, /「파일 고르기」 카드.*사람이 고른 파일만.*고르지 않고 닫거나.*다른 파일로 올리지 않고 멈추/)
  assert.match(report, /Drive 최근 파일.*창만 닫는다.*현재 번호.*attach_file/)
  assert.match(report, /잠시 답하지 않았다.*같은 파일로 한 번 더/)
  assert.match(report, /취소하면 다른 경로로 다시 올리지 않는다/)
  assert.match(report, /소스 목록.*가져오기가 끝나야/)
})
