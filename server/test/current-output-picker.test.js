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
const { localCopy, pickFile, choseLine, uploadAllowed } = await import('../lib/browser.js')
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
