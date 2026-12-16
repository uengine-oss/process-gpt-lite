import test from 'node:test'
import assert from 'node:assert/strict'
import { localTermGrant } from '../routes/localAgents.js'

test('LAV-AUTH-3: grant only the active worker on the assigned device and current PTY', () => {
  const worker = { id: 'u' }
  const job = { id: 'a', state: 'running', device_id: 'pc', user_id: 'u' }
  const session = { sid: 's', ref: 'a', deviceId: 'pc', userId: 'u' }
  const body = { sid: 's', deviceId: 'pc' }
  const grant = localTermGrant(worker, job, session, body)
  assert.ok(grant.token)
  assert.notEqual(localTermGrant(worker, job, session, body).token, grant.token)
  assert.equal(localTermGrant({ id: 'viewer' }, job, session, body), null)
  for (const wrong of [{ exited: true }, { detached: true }, { ref: 'b' }, { deviceId: 'other' }, { userId: 'other' }, { sid: 'old' }]) {
    assert.equal(localTermGrant(worker, job, { ...session, ...wrong }, body), null)
  }
  assert.equal(localTermGrant(worker, { ...job, state: 'done' }, session, body), null)
  assert.equal(localTermGrant(worker, { ...job, device_id: 'other' }, session, body), null)
  assert.equal(localTermGrant(worker, job, null, body), null)
  assert.equal(localTermGrant(worker, job, session, {}), null)
})
