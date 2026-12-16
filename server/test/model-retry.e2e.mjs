import test from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { fixture } from './modelRetryFixture.mjs'

test('HTTP • 동일 실행과 승인 경쟁, 거절, 본인만 저장하고 같은 유형에만 재사용', async t => {
  const { app, db, calls, skills } = fixture()
  const server = app.listen(19520, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close(); db.close() })
  const task = { job: 'key', text: 'SYNTHETIC_ONLY', external: true }
  const post = async (id, body = task, user = 'a', tenant = 'one') => {
    const r = await fetch('http://127.0.0.1:19520/api/model-retry/' + id, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-test-user': user, 'x-test-tenant': tenant }, body: JSON.stringify(body) })
    return r.ok ? r.json() : r.status
  }
  const id = crypto.randomUUID()
  const pair = await Promise.all([post(id), post(id)])
  assert.ok(pair.includes(409))
  assert.equal(pair.find(x => x.state).state, 'pending')
  assert.equal(calls.length, 2)
  assert.equal(skills.size, 0)
  const decide = id + '/decision'
  const yes = { decision: 'approve', name: 'SYNTHETIC_ONLY' }
  assert.equal(await post(decide, yes, 'b'), 409)
  assert.equal(await post(decide, yes, 'a', 'two'), 409)
  assert.equal(await post(decide, {}), 400)
  assert.equal(await post(id.toUpperCase()), 409)
  assert.equal(await post(id, task, 'unknown'), 403)
  assert.equal(await post(id, { ...task, job: 'pay' }), 400)
  const answers = await Promise.all([post(decide, yes), post(decide, yes)])
  assert.ok(answers.includes(409))
  assert.equal(skills.size, 1)
  assert.ok(![...skills.values()][0].includes(task.text))
  assert.ok(!JSON.stringify(db.prepare('select * from pro_model_retry').all()).includes(task.text))
  const again = await post(crypto.randomUUID(), { ...task, external: false })
  assert.equal(again.reused, true)
  assert.equal(again.attempts.length, 1)
  assert.equal(again.state, 'done')
  assert.equal((await post(crypto.randomUUID(), { ...task, job: 'action' })).reused, false)
  assert.equal((await post(id, task, 'b')).reused, false)
  assert.equal((await post(decide, { decision: 'reject' }, 'b')).state, 'rejected')
  assert.equal(await post(decide, yes, 'b'), 409)
  assert.equal((await post(id, task, 'a', 'two')).reused, false)
  skills.set([...skills.keys()][0], 'changed')
  assert.equal((await post(crypto.randomUUID())).reused, false)
  const stale = crypto.randomUUID()
  assert.equal((await post(stale)).state, 'pending')
  db.prepare("update pro_model_retry set recipe_hash='previous-version' where run_id=?").run(stale)
  assert.equal(await post(stale + '/decision', yes), 409)
  assert.equal(skills.size, 1)
  skills.clear()
  // Finish the earlier run last. Simulate distinct seconds in SQLite without waiting.
  db.exec("update pro_model_retry set saved_at='1999-01-01' where state='saved'")
  const first = crypto.randomUUID(), second = crypto.randomUUID()
  assert.equal((await post(first)).state, 'pending')
  assert.equal((await post(second)).state, 'pending')
  db.prepare("update pro_model_retry set created_at='2000-01-01' where run_id=?").run(first)
  const earlierSave = await post(second + '/decision', yes)
  assert.equal(earlierSave.state, 'saved')
  db.prepare("update pro_model_retry set saved_at='2001-01-01' where run_id=?").run(second)
  assert.equal((await post(first + '/decision', yes)).state, 'saved')
  skills.delete(earlierSave.name)
  assert.equal((await post(crypto.randomUUID())).reused, true)
  skills.clear()
  assert.equal((await post(crypto.randomUUID())).reused, false)
})

// verify 2026-12-17 08:27 고칠 것 1: a failed skill save must not leave the run in 'saving' (no button could finish it).
test('HTTP • 승인 뒤 스킬 저장이 실패하면 승인 대기로 되돌리고 다시 승인할 수 있다', async t => {
  const { app, db, skills } = fixture()
  const server = app.listen(19524, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => { server.close(); db.close() })
  const post = async (p, body) => {
    const r = await fetch('http://127.0.0.1:19524/api/model-retry/' + p, {
      method: 'POST', headers: { 'content-type': 'application/json', 'x-test-user': 'a', 'x-test-tenant': 'one' }, body: JSON.stringify(body) })
    return { status: r.status, body: await r.json().catch(() => null) }
  }
  const id = crypto.randomUUID()
  assert.equal((await post(id, { job: 'key', text: 'SYNTHETIC_ONLY', external: true })).body.state, 'pending')
  // (the route took the fixture's save when it was made: fail inside it — the private store refuses the write)
  const set = skills.set
  skills.set = () => { throw new Error('disk full') }
  const failed = await post(id + '/decision', { decision: 'approve' })
  assert.equal(failed.status, 500)
  assert.equal(failed.body.state, 'pending')
  assert.equal(db.prepare('select state from pro_model_retry where run_id=?').get(id).state, 'pending')
  assert.equal(skills.size, 0)
  skills.set = set
  const retried = await post(id + '/decision', { decision: 'approve' })
  assert.equal(retried.body.state, 'saved')
  assert.equal(skills.size, 1)
})
