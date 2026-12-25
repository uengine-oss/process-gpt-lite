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
  // reads: downloads (only the browser handoff needs the bytes) · looks: the table lookups that open a stored report (key and size only)
  let reads = 0, looks = 0, signed = 0, uploads = 0, missing = 0, size = data.length, signFails = 0
  t.mock.method(pool, 'query', async (sql, params) => {
    if (/from storage\.objects/.test(sql)) {
      looks++
      assert.deepEqual(params, [roomPrefix(card.path)])
      if (missing === 503) throw new Error('connection refused')
      return { rows: missing ? [] : [{ size }] }
    }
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
        return signFails ? { error: { statusCode: signFails } } : { data: { signedUrl: 'https://storage.example/signed' } }
      },
      upload: async () => { uploads++; return { error: null } },
    }
  })
  const open = () => openFileCard(user, id, { preferRoom: true })
  // GRH-03a: not this person's card — 404 before any storage read
  await assert.rejects(openFileCard({ id: 'other' }, id), { status: 404 })
  assert.deepEqual([reads, looks], [0, 0])
  // GRH-02: only in the room's storage — a 5-minute signed address of that exact object, nothing downloaded to open it
  assert.deepEqual(await open(), { ...card, url: 'https://storage.example/signed', roomPreview: true })
  assert.deepEqual([reads, looks, signed], [0, 1, 1])
  // GRH-04: the finished card's stored copy goes to the page; a live turn's file of the same path does not
  const f = { ...card, from: 'artifact', cid: 'card:' + id }
  const copy = await localCopy(f, user.id)
  try { assert.deepEqual(await fs.readFile(copy.file), data) } finally { await copy.done() }
  assert.equal(reads, 1)
  await assert.rejects(localCopy({ ...f, cid: 'turn:x' }, user.id), /no stored copy/)
  assert.equal(reads, 1)
  // …and on a server with no workspace at all (the production Lite pod): the finished card still gets the stored copy, a live turn's file of
  // the same path never does (a previous turn may have stored other bytes there) — it waits for the turn's end
  const ws = path.join(tmp, 'services'), off = path.join(tmp, 'services-off')
  await fs.rename(ws, off)
  try {
    const bare = await localCopy(f, user.id)
    try { assert.deepEqual(await fs.readFile(bare.file), data) } finally { await bare.done() }
    assert.equal(reads, 2)
    await assert.rejects(localCopy({ ...f, cid: 'turn:x' }, user.id), /still only in the agent's workspace on another machine/)
    assert.equal(reads, 2)
  } finally { await fs.rename(off, ws) }
  // GRH-02b: the agent's office_open (no preferRoom) keeps the editor's published copy it edits live (spec office-live-edit) — never the
  // read-only signed opening
  const [l1, s1, u1] = [looks, signed, uploads]
  const viaAgent = await openFileCard(user, id).catch((e) => e)
  assert.deepEqual([looks, signed], [l1, s1])
  assert.ok(uploads > u1, 'a copy is published for the editor')
  assert.notEqual(viaAgent?.roomPreview, true)
  // GRH-03d: over 50 MB — 413, not signed
  size = 50 * 1024 * 1024 + 1
  await assert.rejects(open(), { status: 413 })
  assert.equal(signed, 1)
  size = data.length
  // GRH-03b: gone from storage — 404 (the table has no row, or the store says not found when signing)
  missing = 404
  await assert.rejects(open(), { status: 404 })
  await assert.rejects(localCopy(f, user.id), /no stored copy/)
  // (a missing object may also answer 400 — as lib/speechFile.js reads the same storage): gone, not a passing fault
  missing = '400'
  await assert.rejects(localCopy(f, user.id), /no stored copy/)
  missing = 0
  signFails = 404
  await assert.rejects(open(), { status: 404 })
  // (the same 「not there」 rule as the handoff's download: a 400 is gone too, not a passing fault)
  signFails = '400'
  await assert.rejects(open(), { status: 404 })
  // GRH-03c: the store does not answer — 503 (try again), never 「gone」; the handoff says the same to the agent
  signFails = 500
  await assert.rejects(open(), { status: 503 })
  signFails = 0
  missing = 503
  await assert.rejects(open(), { status: 503 })
  await assert.rejects(localCopy(f, user.id), (e) => e.status === 503 && /did not answer/.test(e.message) && /same file again/.test(e.message) && /never upload or use another file/.test(e.message) && !/attach_file/.test(e.message))
  missing = 0
  const unsafe = { ...f, path: '/workspace/.bpmn/room-1/../room-2/조사.md' }
  const before = reads
  await assert.rejects(localCopy(unsafe, user.id), /no stored copy/)
  assert.equal(reads, before)
  // GRH-01: on this server's workspace — the card as it is (the workroom), nothing looked up or signed
  const [l0, s0] = [looks, signed]
  await fs.writeFile(path.join(dir, card.name), data)
  assert.deepEqual(await open(), card)
  assert.deepEqual([looks, signed], [l0, s0])
})
