import test from 'node:test'
import assert from 'node:assert/strict'
import { artifactItems } from '../../src/artifactScope.js'
import { removalKey, removedIds, setRemoved, visibleArtifacts } from '../../src/artifactRemoval.js'

const key = removalKey('me', 'p1')
const file = (n, path = '/folder/note.md') => ({
  id: '00000000-0000-4000-8000-' + String(n).padStart(12, '0'),
  kind: 'file', thread_id: 'p1', content: { name: path.split('/').pop(), path },
})
const storage = () => {
  const data = new Map()
  return { getItem: k => data.get(k), setItem: (k,v) => data.set(k,v), removeItem: k => data.delete(k) }
}

test('local removal persists only card IDs, isolates user and room, restores from the original message', () => {
  const s = storage()
  const m = file(1)
  assert.equal(setRemoved(key, m, true, s), true)
  assert.equal(setRemoved(key, m, true, s), true)
  assert.deepEqual(JSON.parse(s.getItem(key)), [m.id])
  assert.ok(removedIds(key, s).has(m.id))
  assert.equal(removedIds(removalKey('other', 'p1'), s).size, 0)
  assert.equal(removedIds(removalKey('me', 'p2'), s).size, 0)
  assert.equal(setRemoved(key, m, false, s), true)
  assert.equal(removedIds(key, s).size, 0)
  assert.equal(s.getItem(key), undefined)
})

test('remove after deduplication without reviving an older card, mutating chat, or hiding a new revision', () => {
  const messages = [file(1), file(2), file(3, '/other/note.md'), file(4, '/a.pdf')]
  const original = JSON.stringify(messages)
  const view = () => ({ scope: 'project', fork: true, items: artifactItems({ scope: 'project', messages }) })
  const s = storage()
  setRemoved(key, messages[1], true, s)
  const result = visibleArtifacts(view(), removedIds(key, s))
  assert.deepEqual(result.items.map(x => x.msg), [messages[3], messages[2]])
  assert.equal(result.fork, true)
  assert.equal(JSON.stringify(messages), original)
  messages.push(file(5))
  assert.equal(visibleArtifacts(view(), removedIds(key, s)).items[0].msg.id, file(5).id)
})

test('non-cards, absent scope, blocked storage and invalid data never cause a false success', () => {
  const s = storage()
  for (const k of [removalKey('', 'p1'), removalKey('me', '')]) assert.equal(setRemoved(k, file(1), true, s), false)
  for (const m of [{ ...file(1), kind: 'text' }, { ...file(1), id: 'synthetic' }]) assert.equal(setRemoved(key, m, true, s), false)
  s.setItem(key, 'invalid json')
  assert.equal(removedIds(key, s).size, 0)
  assert.equal(setRemoved(key, file(1), true, s), false)
  assert.equal(s.getItem(key), 'invalid json')
  const full = { ...storage(), setItem() { throw new Error('quota') } }
  assert.equal(setRemoved(key, file(1), true, full), false)
  assert.equal(removedIds(key, full).size, 0)
})
