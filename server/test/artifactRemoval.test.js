import test from 'node:test'
import assert from 'node:assert/strict'
import { artifactItems, artifactLayout } from '../../src/artifactScope.js'
import { removalKey, removedIds, restoreIds, setRemoved, visibleArtifacts } from '../../src/artifactRemoval.js'
import { fileFolder, filesUnder, folderSend, folderTree, folderAt } from '../../src/folderView.js'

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

test('a project: a card from before its folder and the folder card of the same file are one tile — removing the newest does not bring back the older', () => {
  const at = (n) => new Date(Date.UTC(2026, 11, 25, 0, n)).toISOString()
  // 요구사항.md: a card from before the project folder (its sandbox path only), then the folder's own card of it (projectFile) — the list
  // keeps both rows (different files to it), the folder view one tile
  const old = { id: file(1).id, kind: 'file', thread_id: 'p1', created_at: at(1), content: { name: '요구사항.md', path: '/workspace/제안서/요구사항.md' } }
  const now = { id: file(2).id, kind: 'file', thread_id: 'p1', created_at: at(2), content: { name: '요구사항.md', path: '/workspace/.bpmn/p1/folders/f1/제안서/요구사항.md', projectFile: { folder: 'f1', path: '제안서/요구사항.md' } } }
  const other = { id: file(3).id, kind: 'file', thread_id: 'p1', created_at: at(3), content: { name: '견적.csv', path: '/workspace/.bpmn/p1/folders/f1/견적.csv', projectFile: { folder: 'f1', path: '견적.csv' } } }
  const messages = [old, now, other]
  const view = { scope: 'project', items: artifactItems({ scope: 'project', messages }) }
  assert.equal(view.items.length, 3)
  const tile = (v) => folderAt(folderTree(v.items), '제안서').files.map((x) => x.msg.id)
  assert.deepEqual(tile(view), [now.id])
  const s = storage()
  setRemoved(key, now, true, s)
  const shown = visibleArtifacts(view, removedIds(key, s))
  // neither edition comes back — in the folder view nor in the list; the other file stays
  assert.deepEqual(shown.items.map((x) => x.msg.id), [other.id])
  assert.equal(folderTree(shown.items).folders.has('제안서'), false)
  // the older card is hidden with it: 「복원」 on it (restoreIds) takes back the newest too — the file comes back whole
  assert.deepEqual(restoreIds(old, removedIds(key, s), 'project', messages), [old.id, now.id])
  setRemoved(key, old, false, s, restoreIds(old, removedIds(key, s), 'project', messages))
  assert.equal(removedIds(key, s).size, 0)
  // taking out only the older row leaves the file (its newest card) where it was
  setRemoved(key, old, true, s)
  assert.deepEqual(tile(visibleArtifacts(view, removedIds(key, s))), [now.id])
  // restored: as before
  setRemoved(key, old, false, s)
  assert.equal(visibleArtifacts(view, removedIds(key, s)), view)
  // a chat has no folder view: only the card taken out goes
  const chat = { scope: 'chat', items: artifactItems({ scope: 'chat', messages }) }
  setRemoved(key, now, true, s)
  assert.deepEqual(visibleArtifacts(chat, removedIds(key, s)).items.map((x) => x.msg.id).sort(), [old.id, other.id].sort())
})

test('a project is one room: a file taken out of the whole project is out of every sub-topic too — a card made after it shows', () => {
  const at = (n) => new Date(Date.UTC(2026, 11, 25, 1, n)).toISOString()
  // 일정표.md made in sub-topic A, changed in sub-topic B (the project's folder file — one row of the whole project); 메모.md only in A
  const pf = (n, conv, p) => ({ id: file(n).id, kind: 'file', thread_id: 'p1', created_at: at(n), content: { name: p.split('/').pop(), path: '/workspace/.bpmn/p1/folders/f1/' + p, projectFile: { folder: 'f1', path: p } }, conv })
  const a1 = pf(1, 'A', '일정/일정표.md'), memo = pf(2, 'A', '메모.md'), b2 = pf(3, 'B', '일정/일정표.md')
  const messages = [a1, memo, b2]
  const topicOf = Object.fromEntries(messages.map((m) => [m.id, m.conv]))
  const project = { scope: 'project', items: artifactItems({ scope: 'project', messages }) }
  const topic = (t) => ({ scope: 'topic', items: artifactItems({ scope: 'topic', messages, convOf: topicOf, convFilter: t }) })
  const ids = (v) => v.items.map((x) => x.msg.id)
  assert.deepEqual(ids(project), [b2.id, memo.id])
  assert.deepEqual(ids(topic('A')), [memo.id, a1.id])
  const s = storage()
  setRemoved(key, b2, true, s)
  const removed = () => removedIds(key, s)
  // the whole project's newest card of it taken out: not in the project's list, not in B's — and A's older card does not show either
  assert.deepEqual(ids(visibleArtifacts(project, removed(), messages)), [memo.id])
  assert.deepEqual(ids(visibleArtifacts(topic('B'), removed(), messages)), [])
  assert.deepEqual(ids(visibleArtifacts(topic('A'), removed(), messages)), [memo.id])
  // (without the room's messages a sub-topic's view cannot know: the card taken out is not in it)
  assert.deepEqual(ids(visibleArtifacts(topic('A'), removed())), [memo.id, a1.id])
  // 「복원」 from A's card (the menu shows it: a file of A's list the list does not show) brings it back everywhere
  setRemoved(key, a1, false, s, restoreIds(a1, removed(), 'topic', messages))
  assert.equal(removed().size, 0)
  // taken out again, then A changes it once more (a new card, after the one taken out): that edition shows, in A and in the project
  setRemoved(key, b2, true, s)
  const a4 = pf(4, 'A', '일정/일정표.md')
  messages.push(a4)
  topicOf[a4.id] = 'A'
  const project2 = { scope: 'project', items: artifactItems({ scope: 'project', messages }) }
  assert.deepEqual(ids(visibleArtifacts(project2, removed(), messages)), [a4.id, memo.id])
  assert.deepEqual(ids(visibleArtifacts(topic('A'), removed(), messages)), [a4.id, memo.id])
  // a chat is not this: the same path in two conversations is two files there (artifactScope.js fileKey), each taken out alone
  const chat = { scope: 'chat', items: artifactItems({ scope: 'chat', messages: [file(5, '/a/x.md'), file(6, '/a/x.md')], convOf: { [file(5).id]: 'c1', [file(6).id]: 'c2' } }) }
  setRemoved(key, file(6), true, s)
  assert.deepEqual(ids(visibleArtifacts(chat, removed(), [file(5), file(6)])), [file(5).id])
})

test('the last file taken out: the view has no files, so a chat shows no list and no pile (as with none) — a project room keeps its place', () => {
  const messages = [file(1, '/a.md'), file(2, '/b.md')]
  const view = { scope: 'chat', items: artifactItems({ scope: 'chat', messages }) }
  const s = storage()
  for (const m of messages) setRemoved(key, m, true, s)
  const shown = visibleArtifacts(view, removedIds(key, s))
  assert.equal(shown.items.length, 0)
  assert.equal(artifactLayout({ pageW: 1440, count: shown.items.length }), 'none')
  assert.notEqual(artifactLayout({ pageW: 1440, count: shown.items.length, room: true }), 'none')
  // the cards are still in the chat: one restored, it is back
  setRemoved(key, messages[0], false, s)
  assert.deepEqual(visibleArtifacts(view, removedIds(key, s)).items.map((x) => x.msg.id), [messages[0].id])
})

test('non-cards, absent scope and blocked storage never cause a false success; a damaged value starts over', () => {
  const s = storage()
  for (const k of [removalKey('', 'p1'), removalKey('me', '')]) assert.equal(setRemoved(k, file(1), true, s), false)
  for (const m of [{ ...file(1), kind: 'text' }, { ...file(1), id: 'synthetic' }]) assert.equal(setRemoved(key, m, true, s), false)
  // a damaged value hides nothing, and the next change writes a good list over it (it does not refuse every change from then on)
  for (const bad of ['invalid json', '{"a":1}', '42']) {
    s.setItem(key, bad)
    assert.equal(removedIds(key, s).size, 0)
    assert.equal(setRemoved(key, file(1), true, s), true)
    assert.deepEqual(JSON.parse(s.getItem(key)), [file(1).id])
  }
  s.setItem(key, 'invalid json')
  assert.equal(setRemoved(key, file(1), false, s), true)
  assert.equal(s.getItem(key), undefined)
  // a storage that refuses to keep it, or to be read at all: nothing changes, and it says so
  const full = { ...storage(), setItem() { throw new Error('quota') } }
  assert.equal(setRemoved(key, file(1), true, full), false)
  assert.equal(removedIds(key, full).size, 0)
  const locked = { getItem() { throw new Error('denied') }, setItem() {}, removeItem() {} }
  assert.equal(setRemoved(key, file(1), true, locked), false)
  assert.equal(removedIds(key, locked).size, 0)
})

test('the folder of a file kept out of the list is still found, and still holds that file (folder handover · asking with a folder) — the folder zip of my list leaves it out', () => {
  // a project room: two files in one folder, one at the top
  const card = (n, p) => ({ ...file(n, p), content: { name: p.split('/').pop(), path: '/workspace/' + p, projectFile: { folder: 'f1', path: p } }, created_at: new Date(Date.UTC(2026, 11, 25, 0, n)).toISOString() })
  const messages = [card(1, '설비점검/라인1/점검표.md'), card(2, '설비점검/라인1/사진목록.md'), card(3, 'README.md')]
  const candidates = { scope: 'project', items: artifactItems({ scope: 'project', messages }) }
  const s = storage()
  setRemoved(key, messages[0], true, s)
  const shown = visibleArtifacts(candidates, removedIds(key, s))
  // the list no longer shows it …
  assert.deepEqual(shown.items.map((x) => x.msg.id), [messages[2].id, messages[1].id])
  assert.equal(fileFolder(shown.items, [messages[0].id]), null)
  // the folder menu's 「내려받기」 (FolderView: the zip of the folder as my list shows it) leaves it out, like 「모두 내려받기」
  assert.deepEqual(filesUnder(shown.items, '설비점검/라인1', Infinity).map((m) => m.id), [messages[1].id])
  // … but what the composer hands and asks about reads the room's files before that: the folder is found and holds both files
  assert.deepEqual(fileFolder(candidates.items, [messages[0].id]), { path: '설비점검/라인1', file: '점검표.md' })
  assert.deepEqual(folderSend({ folder: { thread: 'p1', path: '설비점검/라인1' }, items: candidates.items }).ask.map((m) => m.id), [messages[1].id, messages[0].id])
})
