// No database, site or real model. Run the same startTask and pickFile that
// the browser uses, replacing the site, stored cards and judge responses.
import test from 'node:test'
import assert from 'node:assert/strict'
process.env.SERVICE_ROLE_KEY = 'fixture'
process.env.PRO_SUPABASE_URL = 'http://127.0.0.1:1'
process.env.PGPT_ROOT = new URL('./unavailable-host', import.meta.url).pathname
const { pool, admin } = await import('../lib/supa.js')
const BF = await import('../lib/browserFiles.js')
const { startTask } = await import('../lib/agentBrowser.js')
const { localCopy, pickFile, choseLine, uploadAllowed, readLinks } = await import('../lib/browser.js')
const report = { name: '이번 조사.md', path: '/workspace/.bpmn/r1/이번 조사.md', src: 'https://storage.example/signed' }
const old = { id: 'card:1', name: '지난 발표.pdf', from: 'artifact', src: { path: '/workspace/.bpmn/r1/지난 발표.pdf' } }
const site = { driver: { url: () => 'https://notebooklm.google.com/' } }
const makeTask = () => ({ userId: 'u1', threadId: 't1', id: 'task', goal: '방금 만든 보고서', files: [], byAgent: true, uploadOk: new Set(), currentOutputs: BF.currentOutputs({ made: [report] }) })

test('카드 생성 전 실제 startTask → pick_file이 현재 보고서를 보여준다. 다른 파일만 판정된 짧은 목록에도 현재 보고서가 남는다', async t => {
  t.mock.method(pool, 'query', async () => ({ rows: [] }))
  const turn = { fromUser: true, agent: true, said: 'NotebookLM에 방금 만든 보고서를 넣어 줘', made: [report] }
  let task
  const start = () => startTask({ user: { id: 'u1' }, goal: '방금 만든 보고서' }, {
    callerOf: () => ({ threadId: 't1', turn, how: 'turn' }), sitesOf: async () => ['notebooklm.google.com'],
    guardOf: () => 'auto', ruleOf: () => null, waysOf: () => null, planOf: async () => [], skillsOf: () => [],
    run: async args => { task = { ...args, id: 'test', uploadOk: new Set() }; args.onCard('test'); return new Promise(() => {}) },
  })
  await start()
  assert.equal(task.files, undefined)
  assert.equal(task.currentOutputs.length, 1)
  const out = await pickFile(site, task, report.name, {
    candidates: async () => [old],
    read: async (list) => {
      assert.deepEqual(list.map(c => c.name), [report.name, old.name])
      assert.ok(!JSON.stringify(BF.fileOptions(list)).includes('https://'))
      return BF.filePick({ f1: 0.3 }, list)
    },
    wait: async (_s, _task, choice) => {
      const options = choice.message[1].options
      assert.deepEqual(options, [report.name, old.name])
      return choseLine(options[0])
    },
  })
  assert.match(out, /picked/)
  assert.equal(task.files[0].origin, 'agent')
  assert.equal(task.files[0].stream, report.src)
  assert.equal(task.files[0].path, report.path)
  turn.auto = true
  await start()
  assert.equal(task.currentOutputs, undefined)
})

test('자동 판정은 업로드 허가가 아니다. 명시한 파일은 유지한다', async () => {
  const task = makeTask()
  task.files.push({ name: '지정.pdf', cid: 'card:2', origin: 'attached' })
  await pickFile(site, task, report.name, { candidates: async () => [old], read: async list => BF.filePick({ f0: 0.95 }, list) })
  assert.equal(task.files[0].name, '지정.pdf')
  assert.equal(task.files[1].origin, 'agent')
  assert.equal(task.uploadOk.size, 0)
  const result = await uploadAllowed(site, task, task.files[1], null, { ask: async () => null, wait: async () => choseLine('취소') })
  assert.equal(result.yes, false)
  assert.deepEqual(BF.pickCandidates([old], task.currentOutputs, task.files), [old])
})

test('동명 후보는 자동 선택하지 않으며 서로 다른 표시를 사용한다', async () => {
  const task = makeTask()
  const twin = { ...old, name: report.name }
  await pickFile(site, task, report.name, {
    candidates: async () => [twin], read: async list => BF.filePick({ f1: 0.99 }, list),
    wait: async (_s, _task, choice) => {
      const options = choice.message[1].options
      assert.equal(new Set(options).size, 2)
      return choseLine(options[1])
    },
  })
  assert.equal(task.files[0].cid, old.id)
})

test('수집만 한 경로, 업로드, 비공개 인계 자료와 중복을 제외하고 현재 파일을 30개 상한 앞에 둔다', () => {
  const made = [report, { ...report, path: '/workspace/uploads/x' }, { ...report, path: '/workspace/../x' },
    { ...report, path: '/workspace//uploads/x' }, { ...report, path: '/workspace/y', collected: true }, { ...report, path: '/workspace/z' }]
  const live = BF.currentOutputs({ made, handed: { paths: new Set(['/workspace/z']) } })
  assert.equal(live.length, 1)
  assert.deepEqual(BF.currentOutputs({ made, handed: { hashes: new Set(['hash']) } }), [])
  const cards = Array.from({ length: 30 }, (_, i) => ({ ...old, id: 'card:' + i, src: { path: '/workspace/' + i } }))
  const list = BF.pickCandidates([{ ...old, src: { path: report.path } }, ...cards], live)
  assert.equal(list.length, 30)
  assert.equal(list[0].src.path, report.path)
  assert.equal(list.filter(c => c.src.path === report.path).length, 1)
})

test('현재 산출물이 여섯 개보다 많아도 판정 후보를 함께 표시한다', () => {
  const live = BF.currentOutputs({ made: Array.from({ length: 8 }, (_, i) => ({ name: i + '.md', path: '/workspace/' + i + '.md' })) })
  const offer = BF.offerFiles([...live, old], { maybe: [old] })
  assert.equal(offer.length, 6)
  assert.equal(offer[0].name, '7.md')
  assert.ok(offer.some(c => c.id === old.id))
})

test('현재 파일이 아직 보이지 않으면 같은 경로의 과거 저장본을 읽지 않는다', async t => {
  let reads = 0
  t.mock.method(admin.storage, 'from', () => { reads++; throw new Error('unexpected storage read') })
  const file = BF.pickedTaskFile(makeTask().currentOutputs[0])
  await assert.rejects(localCopy({ ...file, stream: undefined }, 'u1'), /cannot be given|no stored copy/)
  assert.equal(reads, 0)
})

// ---- 이어 하기 · 폴더 승인 (2026-12-25 독립 검증 B2-1 · B2-2) ----
const fs = await import('node:fs')
const { keptFiles } = await import('../lib/browser.js')
const Batch = await import('../lib/browserUploadBatch.js')
const folder = 'https://drive.google.com/drive/u/0/folders/abcde0123456789ABCDE'
// a stand-in for the cards query of a resume: only the person's own room, the agent's cards at those paths since the earlier task card
const cardsSince = rows => async (sql, params) => {
  if (!/m\.created_at >= \$3/.test(String(sql))) return { rows: [] }
  const [tid, uid, since, paths] = params
  return { rows: rows.filter(r => r.thread_id === tid && r.user_id === uid && r.role === 'agent' && new Date(r.created_at) >= new Date(since) && paths.includes(r.content.path))
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at)) }
}

test('이어 한 작업도 이번 산출물을 받는다: 카드에 남은 이번 파일은 그 턴이 게시한 카드로 이어지고 그 사본을 읽는다(지난 카드 · 나중 턴의 카드는 쓰지 않음)', async t => {
  // 1) 카드가 생기기 전: 실제 startTask → pick_file 이 이번 보고서를 작업의 파일로
  t.mock.method(pool, 'query', async () => ({ rows: [] }))
  const turn = { fromUser: true, agent: true, said: 'NotebookLM에 방금 만든 보고서를 넣어 줘', made: [report] }
  let task
  await startTask({ user: { id: 'u1' }, goal: '방금 만든 보고서' }, {
    callerOf: () => ({ threadId: 't1', turn, how: 'turn' }), sitesOf: async () => ['notebooklm.google.com'],
    guardOf: () => 'auto', ruleOf: () => null, waysOf: () => null, planOf: async () => [], skillsOf: () => [],
    run: async args => { task = { ...args, id: 'test', uploadOk: new Set() }; args.onCard('test'); return new Promise(() => {}) },
  })
  await pickFile(site, task, report.name, { candidates: async () => [old], read: async list => BF.filePick({ f0: 0.95 }, list) })
  assert.equal(task.files[0].cid, 'turn:' + report.path)
  // 2) 작업 카드에 남는 것: 자리만, 에이전트 스트림 사본 주소는 없다
  const kept = keptFiles(task.files)
  assert.equal(kept[0].stream, undefined)
  assert.equal(kept[0].cid, 'turn:' + report.path)
  // 3) 턴이 끝나 카드가 게시된 뒤 이어 하기
  const taskAt = new Date('2026-12-25T01:00:00Z')
  const card = (id, at) => ({ id, thread_id: 't1', user_id: 'u1', role: 'agent', kind: 'file', created_at: new Date(at), content: { name: report.name, path: report.path } })
  const rows = [card('c-old', '2026-12-24T09:00:00Z'), card('c-this', '2026-12-25T01:05:00Z')]
  t.mock.method(pool, 'query', cardsSince(rows))
  const [resumed] = await BF.settledOutputs({ id: 'u1' }, 't1', kept, taskAt)
  assert.equal(resumed.cid, 'card:c-this')
  assert.equal(resumed.origin, 'agent')
  assert.equal(resumed.path, report.path)
  assert.equal(resumed.stream, undefined)
  // 다른 사람 · 다른 방에서는 그 카드를 찾지 않는다
  assert.equal((await BF.settledOutputs({ id: 'u2' }, 't1', kept, taskAt))[0].cid, kept[0].cid)
  assert.equal((await BF.settledOutputs({ id: 'u1' }, 't2', kept, taskAt))[0].cid, kept[0].cid)
  // 4) 작업 공간이 다른 기계에 있어도 그 방의 저장본을 읽어 페이지에 줄 수 있다
  const reads = []
  t.mock.method(admin.storage, 'from', () => ({ download: async key => { reads.push(key); return { data: new Blob(['12월판 보고서']), error: null } } }))
  const { file, done } = await localCopy(resumed, 'u1')
  assert.equal(fs.readFileSync(file, 'utf8'), '12월판 보고서')
  await done()
  assert.equal(reads.length, 1)
  // 5) 이어 받은 파일은 이미 작업의 파일이라 다시 고를 필요가 없고, 같은 자리의 지난 카드가 후보로 다시 끼지 않는다
  const oldAtPath = { id: 'card:c-old', name: report.name, from: 'artifact', src: { path: report.path } }
  assert.deepEqual(BF.pickCandidates([oldAtPath, old], [], [resumed]), [old])
  // 6) 나중 턴이 같은 자리에 다시 게시했으면(어느 바이트인지 모름) 잇지 않고 그대로 둔다 — 다른 파일로 바꾸지 않는다
  t.mock.method(pool, 'query', cardsSince([...rows, card('c-later', '2026-12-25T03:00:00Z')]))
  assert.equal((await BF.settledOutputs({ id: 'u1' }, 't1', kept, taskAt))[0].cid, kept[0].cid)
  // 7) 그 턴의 카드가 아직 없으면 지난 카드로 잇지 않고, 저장본도 읽지 않는다
  t.mock.method(pool, 'query', cardsSince([rows[0]]))
  const still = (await BF.settledOutputs({ id: 'u1' }, 't1', kept, taskAt))[0]
  assert.equal(still.cid, kept[0].cid)
  await assert.rejects(localCopy(still, 'u1'), /cannot be given|no stored copy/)
  assert.equal(reads.length, 1)
  // 8) 그렇게 남은 이번 파일은 이어 간 작업(그 턴에서 받지 않은 실행)에서는 어느 사이트에도 올리지 않는다 — 작업 공간이 보이는 서버에서도
  const resumedTask = { ...task, files: [still], liveFiles: new Set(), uploadOk: new Set() }
  const refused = await uploadAllowed(site, resumedTask, still, null, { ask: async () => assert.fail('judged'), wait: async () => assert.fail('asked') })
  assert.equal(refused.yes, false)
  assert.match(refused.why, /earlier turn of the agent and has no file card/)
  assert.equal((await uploadAllowed(site, { ...resumedTask, liveFiles: new Set([still.cid]) }, still, null, { ask: async () => null, wait: async () => choseLine('취소') })).why === refused.why, false)
})

test('드라이브 폴더 화면에서 고른 이번 산출물은 사이트 전체 허가가 아니라 폴더 승인을 거친다', async () => {
  const s = { driver: { url: () => folder } }
  const mk = () => ({ ...makeTask(), own: true, sites: ['notebooklm.google.com'], asked: 'NotebookLM에 방금 만든 보고서를 넣어 줘', heard: [], notes: [], stats: {} })
  const task = mk()
  task.liveFiles = new Set(task.currentOutputs.map(c => c.id))
  await pickFile(s, task, report.name, {
    candidates: async () => [old], read: async list => BF.filePick({ f1: 0.3 }, list),
    wait: async (_s, _task, choice) => choseLine(choice.message[1].options[0]),
  })
  assert.equal(task.files[0].cid, 'turn:' + report.path)
  assert.ok(Batch.eligible(task.files[0]))
  assert.equal(task.uploadOk.size, 0)
  // 올리기 전에 폴더 승인 카드 — 폴더 주소와 파일 이름을 함께
  const cards = []
  const ask = async () => ({ probabilities: { named: 0.99, not: 0.01 } })
  const declined = await uploadAllowed(s, task, task.files[0], null, { ask, wait: async (_s, _t, x) => { cards.push(x); return choseLine('취소') } })
  assert.equal(declined.yes, false)
  assert.equal(cards.length, 1)
  assert.ok(cards[0].message[1].approval && cards[0].message[1].upload)
  assert.ok(cards[0].message[1].question.includes(folder) && cards[0].message[1].question.includes(report.name))
  assert.equal(task.uploadOk.size, 0)
  // 승인하면 그 폴더 · 그 파일에만: 같은 사이트의 다른 화면에는 기존 허가로 올리지 않는다
  const again = mk()
  again.liveFiles = new Set(again.currentOutputs.map(c => c.id))
  await pickFile(s, again, report.name, { candidates: async () => [old], read: async list => BF.filePick({ f1: 0.3 }, list), wait: async (_s, _task, choice) => choseLine(choice.message[1].options[0]) })
  const ok = await uploadAllowed(s, again, again.files[0], null, { ask, wait: async () => choseLine('승인') })
  assert.ok(ok.yes && ok.scope)
  assert.equal(await Batch.accessible(again, again.files[0], async () => assert.fail('a live file is not looked up among the cards')), true)
  assert.equal(again.uploadOk.size, 0)
  const home = { driver: { url: () => 'https://drive.google.com/drive/home' } }
  assert.equal((await uploadAllowed(home, again, again.files[0], null, { ask, wait: async () => assert.fail('asked') })).yes, false)
  assert.equal(again.uploadOk.size, 0)
  // 이번 실행이 그 턴에서 받지 않은 이번 파일(이어 한 작업에 남은 것)은 폴더에 올릴 수 없다
  assert.equal(await Batch.accessible({ ...again, liveFiles: new Set() }, again.files[0]), false)
})

test('이어 한 작업에 카드 없이 남은 이번 파일은 폴더 묶음 · 문서 읽기에 끼지 않는다', async () => {
  const s = { driver: { url: () => folder } }
  const task = { ...makeTask(), own: true, sites: ['notebooklm.google.com'], asked: 'NotebookLM에 방금 만든 보고서를 넣어 줘', heard: [], notes: [], stats: {} }
  task.liveFiles = new Set(task.currentOutputs.map(c => c.id))
  await pickFile(s, task, report.name, { candidates: async () => [old], read: async list => BF.filePick({ f1: 0.3 }, list), wait: async (_s, _t, choice) => choseLine(choice.message[1].options[0]) })
  const leftover = { name: '지난 턴 메모.md', cid: 'turn:/workspace/.bpmn/r1/memo.md', from: 'artifact', path: '/workspace/.bpmn/r1/memo.md', origin: 'agent' }
  const card = { name: '지난 발표.pdf', cid: 'card:1', from: 'artifact', path: old.src.path, origin: 'picked' }
  task.files.push(leftover, card)
  assert.ok(Batch.eligible(leftover))
  const cards = []
  const ask = async x => { cards.push({ judged: x }); return { probabilities: { named: 0.01, not: 0.99 } } }
  const r = await uploadAllowed(s, task, card, null, { ask, wait: async (_s, _t, x) => { cards.push(x); return choseLine('승인') } })
  assert.ok(r.yes && r.scope)
  const q = cards.at(-1).message[1].question
  assert.ok(q.includes(card.name) && q.includes(report.name), q)
  assert.ok(!q.includes(leftover.name), '남은 파일은 묶음의 승인 카드에 없다')
  assert.ok(!Batch.stillAllowed(r.scope, s, task, leftover))
  assert.equal((await uploadAllowed(s, task, leftover, null, { ask, wait: async () => assert.fail('asked') })).yes, false)
  // read_links: 작업의 파일 가운데 남은 이번 파일은 읽을 문서 후보로 가지 않는다(이번 실행이 받은 것은 간다)
  let given = null
  await readLinks(s, task, { want: '링크' }, { read: async args => { given = args; return { none: 'x' } } })
  assert.deepEqual(given.taskFiles.map(f => f.cid), [task.files[0].cid, card.cid])
  assert.deepEqual(given.withheld, [{ name: leftover.name, path: leftover.path }])
  // 같은 자리의 예전 카드도 이름 찾기 · 판정 후보에서 빠진다 — 예전 카드뿐이면 읽지 않고 사유를 준다
  const FL = await import('../lib/fileLinks.js')
  const oldMemo = { id: 'card:9', name: leftover.name, kind: 'md', from: 'artifact', src: { card: '9', path: leftover.path } }
  const other = { id: 'card:8', name: '다른 메모.md', kind: 'md', from: 'artifact', src: { card: '8', path: '/workspace/.bpmn/r1/other.md' } }
  const base = { user: { id: 'u1' }, threadId: 't1', withheld: [{ name: leftover.name, path: leftover.path }] }
  const byName = await FL.whichDocument({ ...base, document: leftover.name }, { namedOf: async () => ({ found: [oldMemo] }), candidatesOf: async () => assert.fail('looked further') })
  assert.match(byName.none, /written by an earlier turn of the agent .* not read/)
  // 그 자리에 카드가 없어도 이름이나 경로로 지정하면 다른 문서로 넘어가지 않고 사유를 준다
  for (const document of [leftover.name, leftover.path]) {
    const r = await FL.whichDocument({ ...base, document }, { namedOf: async () => assert.fail('looked up by name'), candidatesOf: async () => assert.fail('judged others'), judgeOf: async () => assert.fail('judged') })
    assert.match(r.none, /written by an earlier turn of the agent/)
  }
  let options = null
  const judged = await FL.whichDocument({ ...base }, { candidatesOf: async () => [oldMemo, other], judgeOf: async x => { options = x.options; return { probabilities: { f0: 0.9, none: 0.05 } } } })
  assert.ok(!options.some(o => o.label.startsWith(leftover.name)), JSON.stringify(options))
  assert.equal(judged.doc.id, other.id)
  // (남은 파일이 없으면 예전 카드도 그대로 후보 — 다른 작업은 바뀌지 않는다)
  const free = await FL.whichDocument({ ...base, withheld: [], document: leftover.name }, { namedOf: async () => ({ found: [oldMemo] }) })
  assert.equal(free.doc.id, oldMemo.id)
})
