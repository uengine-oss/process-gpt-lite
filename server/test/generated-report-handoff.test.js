import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { openPlan } from '../../src/openPlan.js'

const card = { name: '조사.md', path: '/workspace/.bpmn/room-1/조사.md' }
test('보고서의 첫 요청과 서버 답을 분리하고 기존 작업실과 프로젝트 카드 경로를 보존한다', () => {
  assert.deepEqual(openPlan(card, { generatedCard: true }), { how: 'fetch', preferRoom: true })
  assert.equal(openPlan(card).how, 'workroom')
  assert.equal(openPlan({ ...card, url: 'https://storage.example/a.md' }).how, 'office')
  assert.deepEqual(openPlan({ ...card, projectFile: { slug: 'demo' } }, { generatedCard: true }), { how: 'fetch' })
  assert.equal(openPlan({ path: card.path + '.js' }, { generatedCard: true }).how, 'workroom')
})

test('다른 서버가 보관한 보고서만 열고 전달한다. 권한 오류, 누락, 다른 파일로 대체하지 않는다', async t => {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'report-test-'))
  t.after(() => fs.rm(tmp, { recursive: true, force: true }))
  process.env.PGPT_ROOT = tmp
  process.env.SERVICE_ROLE_KEY = 'fixture'
  process.env.PRO_SUPABASE_URL = 'http://127.0.0.1:1'
  const { pool, admin } = await import('../lib/supa.js')
  const { openFileCard } = await import('../lib/fileCards.js')
  const { roomPrefix } = await import('../lib/roomStore.js')
  const { localCopy } = await import('../lib/browser.js')
  const dir = path.join(tmp, 'services/deepagents/workspace/.bpmn/room-1')
  await fs.mkdir(dir, { recursive: true })
  await fs.writeFile(path.join(dir, '이전.md'), 'wrong')
  const user = { id: 'owner' }, id = '00000000-0000-4000-8000-000000000011'
  const data = Buffer.from('정확한 보고서')
  let reads = 0, signed = 0, missing = 0
  t.mock.method(pool, 'query', async sql => {
    assert.match(sql, /select m\.\*, t\.user_id/)
    return { rows: [{ id, role: 'agent', room_owner: user.id, content: card }] }
  })
  t.mock.method(admin.storage, 'from', bucket => {
    assert.equal(bucket, 'files')
    return {
      download: async key => {
        reads++
        assert.equal(key, roomPrefix(card.path))
        return missing ? { error: { statusCode: missing } } : { data: new Blob([data]) }
      },
      createSignedUrl: async (key, seconds) => {
        signed++
        assert.equal(key, roomPrefix(card.path))
        assert.equal(seconds, 300)
        return { data: { signedUrl: 'https://storage.example/signed' } }
      },
    }
  })
  const open = () => openFileCard(user, id, { preferRoom: true })
  await assert.rejects(openFileCard({ id: 'other' }, id), { status: 404 })
  assert.equal(reads, 0)
  assert.deepEqual(await open(), { ...card, url: 'https://storage.example/signed', roomPreview: true })
  assert.equal(reads, 1)
  const f = { ...card, from: 'artifact', cid: 'card:' + id }
  const copy = await localCopy(f, user.id)
  try { assert.deepEqual(await fs.readFile(copy.file), data) } finally { await copy.done() }
  assert.equal(reads, 2)
  await assert.rejects(localCopy({ ...f, cid: 'turn:x' }, user.id), /no stored copy/)
  assert.equal(reads, 2)
  missing = 404
  await assert.rejects(open(), { status: 404 })
  await assert.rejects(localCopy(f, user.id), /no stored copy/)
  missing = 503
  await assert.rejects(open(), { status: 503 })
  const unsafe = { ...f, path: '/workspace/.bpmn/room-1/../room-2/조사.md' }
  const before = reads
  await assert.rejects(localCopy(unsafe, user.id), /no stored copy/)
  assert.equal(reads, before)
  await fs.writeFile(path.join(dir, card.name), data)
  assert.deepEqual(await open(), card)
  assert.equal(signed, 1)
})
