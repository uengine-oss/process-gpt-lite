import test from 'node:test'
import assert from 'node:assert/strict'
import { candidates, liveFiles, selectFile, currentOutput, currentCard, optionsFor } from '../lib/browserFilePicker.js'
import { asTaskFile } from '../lib/browserFiles.js'

const docs = Array.from({ length: 6 }, (_, i) => ({ name: '자료' + i + '.pdf', from: 'chat', id: 'card:' + i, src: { key: String(i) } }))
const zip = { name: 'Windows.zip', path: '/workspace/room/Windows.zip' }
const task = () => ({ userId: 'u', threadId: 'r', sourceTurnId: 't', heard: [], goal: '강의자료' })
const turn = { id: 't', threadId: 'r', userId: 'u', made: [zip] }
const load = () => candidates(task(), async () => docs, () => [turn])
const judge = async () => ({ pick: null, maybe: docs })

test('화면에 여섯 문서가 있더라도 실행 중 ZIP을 경로 없이 제시하고 같은 카드와 합친다', async () => {
  const list = await candidates(task(), async () => [...docs, { ...docs[0], src: { path: zip.path } }], () => [turn])
  assert.equal(list.length, 7)
  const result = await selectFile(task(), '', { load, judge, ask: async options => {
    assert.equal(options.length, 6)
    assert(!options.join().includes('/workspace'))
    return options.find(x => x.includes(zip.name))
  } })
  assert.equal(result.chosen.src.path, zip.path)
  assert(result.confirmed)
})

test('다른 사용자·방·실행, 중지와 만료, 수집된 경로·첨부·상위 경로는 제외한다', () => {
  for (const change of [{ userId: 'other' }, { threadId: 'other' }, { id: 'other' }, { stopped: true }, { finished: true },
    { made: [{ ...zip, collected: true }, { path: '/workspace/uploads/x' }, { path: '/workspace/../x' }, { path: '/tmp/no' }] }]) {
    assert.deepEqual(liveFiles(task(), () => [{ ...turn, ...change }]), [])
  }
})

test('지시 정정 시 이전 카드 응답과 추천을 거부하고 새 후보에서만 선택한다', async () => {
  const t = task()
  const seen = []
  t.asking = { files: true, card: 'c', fileRevision: 0 }
  assert(currentCard(t, 'c'))
  const got = await selectFile(t, '강의자료', {
    load: () => t.heard.length ? load() : docs,
    judge: async (_, goal) => { seen.push(goal); return t.heard.length ? { pick: docs[0], maybe: [] } : judge() },
    ask: async options => {
      if (!t.heard.length) { t.heard.push('받은 ZIP'); return options[0] }
      assert(!currentCard(t, 'c'))
      t.asking = { files: true, card: 'new', fileRevision: 1 }
      assert(!currentCard(t, 'c'))
      assert(currentCard(t, 'new'))
      return options.find(x => x.includes(zip.name))
    },
  })
  assert.deepEqual(seen, ['강의자료', '받은 ZIP'])
  assert.equal(got.chosen.name, zip.name)
})

test('늦은 판정이 도착해도 자동 선택하지 않는다. 선택 후 만료되면 중단한다', async () => {
  const t = task()
  let n = 0
  const got = await selectFile(t, '', { load: () => ++n === 3 ? docs : load(),
    judge: async () => { if (!t.heard.length) t.heard.push('다시'); return { pick: docs[0], maybe: [] } },
    ask: async options => options.find(x => x.includes(zip.name)) })
  assert.match(got.error, /expired/)
  const file = asTaskFile((await load())[0])
  assert(currentOutput(t, file, () => [turn]))
  assert(!currentOutput(t, file, () => []))
})

test('취소 및 위조된 이름은 거부하고 동명 파일을 구별한다', async () => {
  const t = task()
  const options = optionsFor([docs[0], { ...docs[0], id: 'card:other' }], { maybe: [] })
  assert.notEqual(options[0].label, options[1].label)
  assert(!(await selectFile(t, '', { load, judge, ask: async () => 'arbitrary.zip' })).chosen)
  assert(!(await selectFile(t, '', { load, judge, ask: async options => { t.cancelled = true; return options[0] } })).chosen)
})

test('다른 문서보다 먼저 브라우저가 받은 카드도 제시한다', async () => {
  const card = { ...docs[0], id: 'card:zip', name: zip.name, download: true }
  const list = await candidates(task(), async () => [...docs, card], () => [])
  assert.equal(list[0], card)
  assert.equal(optionsFor(list, await judge())[0].candidate, card)
})

test('실행 레지스트리에서 해당 턴의 산출물만 읽고 종료와 동시에 제외한다', async () => {
  const { enqueue } = await import('../lib/turns.js')
  const t = enqueue({ userId: 'u', threadId: 'r' })
  try {
    t.agent = t.started = true
    t.made = [zip]
    const owner = { ...task(), sourceTurnId: t.id }
    assert.equal(liveFiles(owner)[0].name, zip.name)
    assert.deepEqual(liveFiles({ ...owner, threadId: 'other' }), [])
    t.finish()
    assert.deepEqual(liveFiles(owner), [])
  } finally { t.finish() }
})
