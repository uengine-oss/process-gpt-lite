import test from 'node:test'
import assert from 'node:assert/strict'
import { fileReply, fileWait, FILE_CANCELLED } from '../lib/fileChoice.js'
process.env.SERVICE_ROLE_KEY = 'fixture'
process.env.PRO_SUPABASE_URL = 'http://127.0.0.1:1'
const B = await import('../lib/browser.js')
const card = { files: true, taskId: 't', options: ['취소', '보고서', '보고서.pdf'] }

test('cancel is distinct from choosing a file named 취소, never an approval or an arbitrary value', () => {
  assert.deepEqual(fileReply(card, { cancel: true }), { state: 'dismissed', cancelled: true })
  assert.deepEqual(fileReply(card, { value: '취소' }), { state: 'answered', value: '취소' })
  for (const body of [{ cancel: true, value: '취소' }, { value: 'other' }, {}]) assert.equal(fileReply(card, body), null)
  for (const flags of [{ files: false }, { approval: true }, { vault: true }, { taskId: null }])
    assert.equal(fileReply({ ...card, ...flags }, { cancel: true }), null)
})

test('late cancellation cannot resume the next question', () => {
  const replies = []
  const task = { asking: { card: 'a', files: true, kind: 'choice' }, waiting: x => replies.push(x) }
  const first = fileWait(task, 'a')
  task.asking.card = 'b'
  task.waiting = () => assert.fail('wrong question')
  assert.equal(fileWait(task, 'a'), null)
  first(FILE_CANCELLED)
  assert.deepEqual(replies, [FILE_CANCELLED])
  assert.equal(fileWait({ ...task, cancelled: true }, 'b'), null)
})

test('match the full offered filename, not a prefix or ambiguous duplicate', () => {
  const list = card.options.map(name => ({ name }))
  assert.equal(B.selectedFile(list, B.choseLine('보고서.pdf')), list[2])
  assert.equal(B.selectedFile([...list, list[1]], B.choseLine('보고서')), null)
})

test('cancelling either picker adds no attachment or grant', async () => {
  const s = { driver: { url: () => 'https://example.org/' } }
  const task = { id: 't', userId: 'u', threadId: 'r', files: [], goal: '보고서', uploadOk: new Set(), signal: new AbortController().signal, notes: [] }
  const list = [{ name: '취소', id: 'card:a', from: 'artifact', src: { path: '/workspace/a' } }]
  const wait = async () => FILE_CANCELLED
  assert.equal(await B.pickFile(s, task, '', { candidates: async () => list, read: async () => ({ pick: null, maybe: [] }), wait }), FILE_CANCELLED)
  assert.equal(await B.readLinks(s, task, {}, { read: async (_, deps) => ({ stopped: await deps.ask(list) === 'stopped' }), wait }), FILE_CANCELLED)
  assert.deepEqual(task.files, [])
  assert.equal(task.uploadOk.size, 0)
})

// 2026-12-23 (real chat): a waiting task's file question is answered on the task card (src/inlineAnswer.js inlineCard), which sent { value }
// alone and had no 취소. Both cards now build the answer with the same choiceBody, and the server reads it as the chat's card's.
const { choiceBody, inlineCard } = await import('../../src/inlineAnswer.js')
test('the task card that answers a file question in place sends the same cancel as the chat card', () => {
  const content = { ...card, state: 'pending' }
  assert.deepEqual(choiceBody(content, { cancel: true }), { cancel: true })
  assert.deepEqual(fileReply(content, choiceBody(content, { cancel: true })), { state: 'dismissed', cancelled: true })
  assert.deepEqual(fileReply(content, choiceBody(content, { value: '취소' })), { state: 'answered', value: '취소' })
  // (no 취소 on a question that is not a file question; an approval's 취소 stays its value; 「다음부터 묻지 않기」 only where offered)
  assert.equal(choiceBody({ options: ['A', 'B'] }, { cancel: true }), null)
  assert.equal(choiceBody({ approval: true, options: ['승인', '취소'] }, { cancel: true }), null)
  assert.deepEqual(choiceBody({ approval: true }, { value: '취소', remember: true }), { value: '취소' })
  assert.deepEqual(choiceBody({ approval: true, remember: { label: '다음부터 묻지 않기' } }, { value: '승인', remember: true }), { value: '승인', remember: true })
  assert.deepEqual(choiceBody({ approval: true, remember: { label: '다음부터 묻지 않기' } }, { value: '승인' }), { value: '승인', remember: false })
  // the file question is the one the task card answers in place (so the chat leaves it out)
  const task = { id: 't', kind: 'task', content: { state: 'needs_input' } }
  const pick = { id: 'c', kind: 'choice', content }
  assert.equal(inlineCard([task, pick], task), pick)
})
