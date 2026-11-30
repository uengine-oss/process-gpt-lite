// The composer's agent choice in the page (src/chatAgent.js — spec openspec/specs/local-agents 「채팅에서 고르는 에이전트」): a look at the
// picker (GET /local-agents/chat) that is answered while the person's pick is still being saved does not put the old choice back.
// The 2026-12-01 run of F-CA-06: 「Claude Code · 내 PC」 picked, the PC went off at once, the look that followed came back before the
// save with 「기본」 — the chip went back to 기본 and the next message would have gone to the server agent.
//   cd server && node --test --experimental-test-module-mocks test/chatAgentPick.test.js
import test, { mock } from 'node:test'
import assert from 'node:assert/strict'

// the server, by hand: each request waits until the test lets it answer
const pending = []
let saved = 'default'
const answer = (req) => (req.method === 'PUT' ? (saved = req.body.agent, {}) : { agents: [{ id: 'default', available: true }, { id: 'claude-code', available: false }], desktop: { online: 0 }, choice: req.seenChoice })
mock.module('../../src/api.js', {
  namedExports: {
    api: (url, opts = {}) => new Promise((resolve) => {
      // (a look reads the saved choice when it reaches the server — here, the moment it is sent)
      const req = { url, method: opts.method || 'GET', body: opts.body, seenChoice: saved }
      pending.push({ req, go: () => resolve(answer(req)) })
    }),
  },
})
const CA = await import('../../src/chatAgent.js')
const take = (method) => { const i = pending.findIndex((p) => p.req.method === method); return pending.splice(i, 1)[0] }
const tick = () => new Promise((r) => setTimeout(r, 0))

test('저장 중인 고르기는 그사이 돌아온 옛 선택(「기본」)에 덮이지 않는다', { timeout: 5000 }, async () => {
  const key = 'thread-1'
  const chose = CA.choose(key, 'claude-code')
  assert.equal(CA.choiceOf(key), 'claude-code')
  // the PC goes off: the page looks again before the save is in — the server still has 기본
  const look = CA.refreshAgents(key)
  take('GET').go(); await look
  assert.equal(CA.choiceOf(key), 'claude-code', 'the look came back with 기본 while the pick was being saved')
  assert.equal(CA.agentFor(key), 'claude-code')
  take('PUT').go(); await chose
  // after the save: a look brings back what the server has (the same)
  const again = CA.refreshAgents(key)
  take('GET').go(); await again
  assert.equal(CA.choiceOf(key), 'claude-code')
})

test('저장이 끝난 뒤의 보기는 서버의 선택을 따른다(다른 기기에서 바꾼 것)', { timeout: 5000 }, async () => {
  const key = 'thread-2'
  const chose = CA.choose(key, 'claude-code')
  take('PUT').go(); await chose
  // another device picked 기본 for this chat meanwhile
  saved = 'default'
  const look = CA.refreshAgents(key)
  await tick()
  take('GET').go(); await look
  assert.equal(CA.choiceOf(key), 'default')
})
