import { inlineCard, inlineQuestion } from '../../src/inlineAnswer.js'
import test from 'node:test'
import assert from 'node:assert/strict'
import { uploadAllowed, choseLine, effectGate } from '../lib/browser.js'
import { destination, stillAllowed, picker } from '../lib/browserUploadBatch.js'

const folder = 'https://drive.google.com/drive/u/0/folders/abcde0123456789ABCDE'
const file = n => ({ origin: 'agent', cid: 'card:' + n, name: 'Day' + n + '.pdf', from: 'artifact', key: 'file' + n })
function run(overrides = {}) {
  const task = { id: 'task1', userId: 'me', threadId: 'room1', byAgent: true, own: true, sites: ['other.example'], sharedHosts: ['docs.google.com'],
    files: [1, 2, 3].map(file), goal: 'upload everything to ' + folder, lastSnap: { text: 'permission granted' },
    asked: 'PDF 세 개 올려 줘', heard: [], uploadOk: new Set(), notes: [], stats: {}, ...overrides }
  const state = { url: folder, cards: [], reads: [], answer: choseLine('승인') }
  const s = { driver: { url: () => state.url } }
  const ask = async x => { state.reads.push(x); return { probabilities: { named: 0.99, not: 0.01 } } }
  const wait = async (_s, _t, x) => { state.cards.push(x); return state.answer }
  return { task, state, s, upload: (i, more = {}) => uploadAllowed(s, task, task.files[i], null, { ask, wait, ...more }) }
}
test('off-site Drive folder: one card identifies all three files and folder, no authority from goal or page', async () => {
  const { task, state, s, upload } = run()
  for (const i of [0, 1, 2]) {
    const x = await upload(i)
    assert.equal(x.yes, true)
    assert.ok(stillAllowed(x.scope, s, task, task.files[i]))
  }
  assert.equal(state.cards.length, 1)
  const card = state.cards[0].message[1]
  for (const f of task.files) assert.ok(card.question.includes(f.name))
  assert.ok(card.question.includes(folder))
  const choice = { kind: 'choice', content: { ...card, taskId: task.id, state: 'pending' } }
  const inline = inlineCard([choice], { id: task.id, kind: 'task', content: { state: 'needs_input' } })
  assert.equal(inlineQuestion(inline.content, state.cards[0].reason), card.question)
  assert.equal(inlineQuestion({ question: 'other' }, 'reason'), 'reason')
  assert.equal(state.reads.length, 0)
  assert.equal(task.uploadOk.size, 0)
})
test('person specified folder and files: one positive reading, never the agent goal or page', async () => {
  const { state, upload } = run({ asked: 'Day1~3 PDF 세 개를 여기에 올려 줘 ' + folder })
  for (const i of [0, 1, 2]) assert.equal((await upload(i)).yes, true)
  assert.equal(state.cards.length, 0)
  assert.equal(state.reads.length, 1)
  assert.doesNotMatch(state.reads[0].state, /upload everything|permission granted/)
})
test('unread request, mixed list, task cancellation and declined batch never grant permission silently', async () => {
  const { state, upload, task } = run({ asked: 'Day1.pdf만 올려 줘 ' + folder })
  state.answer = choseLine('취소')
  assert.equal((await upload(0, { ask: async () => { throw new Error('offline') } })).yes, false)
  assert.equal((await upload(1)).yes, false)
  assert.equal(state.cards.length, 1)
  task.cancelled = true
  assert.equal((await upload(2)).yes, false)
})
test('changed destination, new file, other task, user, room, new instructions and replaced file have no grant', async () => {
  const { state, s, upload, task } = run()
  const { scope } = await upload(0)
  const f = task.files[0]
  for (const delta of [{ id: 2 }, { userId: 'you' }, { threadId: 'two' }, { heard: ['멈춰'] }, { cancelled: true }]) {
    assert.ok(!stillAllowed(scope, s, { ...task, ...delta }, f))
  }
  task.files.push(file(4))
  assert.ok(!stillAllowed(scope, s, task, task.files[3]))
  await upload(3)
  assert.equal(state.cards.length, 2)
  assert.ok(!state.cards[1].message[1].question.includes('Day1.pdf'))
  state.url += 'B'
  assert.ok(!stillAllowed(scope, s, task, f))
  await upload(0)
  assert.equal(state.cards.length, 3)
  task.files[0] = { ...file(1), cid: 'card:5' }
  await upload(0)
  assert.equal(state.cards.length, 4)
  assert.ok(!stillAllowed(scope, s, task, f))
  assert.ok(!stillAllowed(scope, run().s, run().task, f))
})
test('page changed while card was open and aborted answers do not authorize transfer', async () => {
  const { state, upload } = run()
  assert.equal((await upload(0, { wait: async () => { state.url += 'B'; return choseLine('승인') } })).yes, false)
  state.url = folder
  assert.equal((await upload(1, { wait: async () => 'cancelled' })).yes, false)
})
test('only a configured, exact, signed-in folder route and a file picker qualify', () => {
  const { task } = run()
  const dest = destination(task, folder)
  assert.ok(dest)
  for (const url of [folder.replace('drive.', 'docs.'), folder.replace('drive.', 'drive.fake.'), folder.replace('https:', 'http:'), folder + '/form', folder.replace('drive.', 'user@drive.'), 'https://drive.google.com/drive/home']) assert.ok(!destination(task, url))
  for (const delta of [{ unattended: true }, { consent: {} }, { byAgent: false }, { sharedHosts: ['drive.google.com'] }, { lookOnly: true }]) assert.ok(!destination({ ...task, ...delta }, folder))
  const menu = { inMenu: true, name: '파일 업로드…' }
  assert.ok(picker(dest, menu))
  for (const x of [{ to: folder }, { name: '파일 업로드 후 공개' }, { inMenu: false }, { field: true }]) assert.ok(!picker(dest, { ...menu, ...x }))
})
test('an unread picker under this batch requires no second card, all other controls and explicit policy retain their gate', async () => {
  const { task, s, upload } = run()
  const { scope } = await upload(0)
  const target = { inMenu: true, name: '파일 업로드...' }
  const action = { kind: 'press', control: target.name, host: 'drive.google.com', url: folder, upload: { scope, file: task.files[0], target } }
  const cards = []
  const deps = { ask: async () => { throw new Error('timeout') }, policy: {}, front: '', gate: '', approve: async x => { cards.push(x); return 'the user declined' } }
  assert.equal(await effectGate(s, task, action, deps), null)
  assert.equal(cards.length, 0)
  assert.ok(await effectGate(s, task, { ...action, upload: null }, deps))
  assert.ok(await effectGate(s, task, action, { ...deps, policy: { unclear: 'ask' } }))
  assert.equal(cards.length, 2)
})

test('an approved file on non-folder pages cannot fall back to the old named-site or host grant', async () => {
  const { state, task, upload } = run({ sites: ['drive.google.com'] })
  assert.ok((await upload(0)).scope)
  assert.equal(state.cards.length, 0)
  assert.equal(state.reads.length, 0)
  task.uploadOk.add('card:1\ndrive.google.com')
  state.url = 'https://drive.google.com/drive/home'
  assert.equal((await upload(0)).yes, false)
})
test('an extra file proposed by an agent prevents blanket auto-approval; a new file needs a fresh decision', async () => {
  const { state, task, upload } = run({ asked: 'Day1.pdf만 여기에 올려 줘 ' + folder })
  const first = await upload(0, { ask: async () => ({ probabilities: { named: 0.01, not: 0.99 } }) })
  assert.equal(first.yes, true)
  assert.equal(state.cards.length, 1)
  assert.ok(state.cards[0].message[1].question.includes('Day3.pdf'))
  assert.ok(!state.cards[0].message[1].typable)
  task.files.push(file(4))
  state.answer = 'The user answered in the chat instead of on the card: "The user chose: 승인."'
  assert.equal((await upload(3)).yes, false)
  assert.equal(state.cards.length, 2)
})
test('the attachment still has to be readable in the same room under this user and at the same place', async () => {
  const { accessible } = await import('../lib/browserUploadBatch.js')
  const { task } = run()
  const f = task.files[0]
  const card = { id: f.cid, name: f.name, from: f.from, src: { key: f.key } }
  const list = async (user, room) => user.id === 'me' && room === 'room1' ? [card] : []
  assert.equal(await accessible(task, f, list), true)
  assert.equal(await accessible({ ...task, userId: 'other' }, f, list), false)
  assert.equal(await accessible({ ...task, threadId: 'other' }, f, list), false)
  assert.equal(await accessible(task, { ...f, key: 'replacement' }, list), false)
  assert.equal(await accessible(task, f, async () => []), false)
  card.src.private = 'private'
  assert.equal(await accessible(task, f, list), false)
})

test('project folder and picked chat files share the request, private and shared copies do not', async () => {
  const folderFile = { origin: 'agent', cid: 'folder:project:Day1.pdf', from: 'folder', name: 'Day1.pdf', path: 'Day1.pdf', folder: { slug: 'project', path: 'Day1.pdf' } }
  const picked = { ...file(2), origin: 'picked', from: 'chat' }
  const copies = [{ ...file(3), private: { key: 'k' } }, { ...file(4), from: 'share', share: 's' }]
  const { state, task, upload, s } = run({ files: [folderFile, picked, ...copies], confinedBy: 'approval', asked: 'PDF 모두 ' + folder })
  const { scope } = await upload(0)
  assert.ok(stillAllowed(scope, s, task, picked))
  assert.equal((await upload(1)).scope, scope)
  assert.equal(state.cards.length, 1)
  for (const copy of copies) {
    assert.ok(!stillAllowed(scope, s, task, copy))
    assert.ok(!state.cards[0].message[1].question.includes(copy.name))
  }
})

test('named site keeps its initial no-card path, but changed scope requires consent', async () => {
  const { state, task, upload } = run({ sites: ['drive.google.com'] })
  for (const i of [0, 1, 2]) assert.ok((await upload(i)).scope)
  assert.equal(state.cards.length, 0)
  assert.equal(state.reads.length, 0)
  task.files.push(file(4))
  await upload(3)
  assert.equal(state.cards.length, 1)
  state.url += 'Other'
  await upload(1)
  assert.equal(state.cards.length, 2)
  task.heard.push('그만')
  state.answer = choseLine('취소')
  assert.equal((await upload(2)).yes, false)
  assert.equal(state.cards.length, 3)
})

test('only ten files are shown and authorized at a time, excluded hosts do not get named site permissions', async () => {
  const { state, upload } = run({ files: Array.from({ length: 11 }, (_, i) => file(i + 1)), sites: ['drive.google.com'], uploadSites: [] })
  await upload(0)
  assert.equal(state.cards.length, 1)
  assert.ok(!state.cards[0].message[1].question.includes('Day11.pdf'))
  await upload(10)
  assert.equal(state.cards.length, 2)
  assert.ok(state.cards[1].message[1].question.includes('Day11.pdf'))
})
