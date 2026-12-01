// A process started from a chat or a project starts from the company process map, not from a Classic definition (lib/agent.js
// mapProcessTurn — 2026-12-01 사용자 「… 지금 우리가 프로세스 지도가 프로세스를 실행한 원천이기 때문에 이 부분이 어떻게 바뀌어야 될 것 같아.
// 클래식 프로세스 정의를 시작하는 기능은 Lite에서는 의미가 없어...」). No model, no database: the picker, the start step and the chat's
// messages are the test's own.
//   node --test test/chatProcessMap.test.js
import test from 'node:test'
import assert from 'node:assert/strict'

const A = await import('../lib/agent.js')
const PROCS = [
  { key: 'said:a7a5c4304f', name: '보안패치 대응', status: 'suggested', tasks: ['패치 공지 확인', '고객 공지', '적용'], entries: ['패치 공지 확인'], summary: '' },
  { key: 'said:3125e8b69c', name: '문서중앙화 신규 요구 반영', status: 'suggested', tasks: ['요구 접수', '반영 여부 결정', '표준화 방향 합의'], entries: ['요구 접수'], summary: '고객사 신규 요구를 제품에 반영할지 정한다' },
  { key: 'map:quote', name: '견적 요청 처리', status: 'adopted', tasks: ['견적서 작성', '고객 회신'], entries: ['견적서 작성'], summary: '' },
]
const run = async (args, said, { procs = PROCS, pick = async () => null, entry = async () => null } = {}) => {
  const out = []
  await A._test.mapProcessTurn('u-cpm', 't-cpm', args, said, procs, { pick, entry, add: async (u, t, role, kind, content) => { out.push({ kind, content }); return { id: `m${out.length}` } } })
  return out
}

test('CPM-U-01 「시작」: 지도의 그 프로세스를 고르고, 시작할 일과 함께 채팅 요청 카드(onto-entry)로 묻는다 — 저절로 시작하지 않는다', async () => {
  const said = '문서중앙화 신규요건 정의 프로세스 한건 시작하자'
  const out = await run({ intent: 'start', query: '문서중앙화 신규요건 정의' }, said, {
    pick: async (q, procs) => procs.find((p) => p.name.startsWith('문서중앙화')),
    entry: async ({ procKey, text }) => { assert.equal(text, said); return { proc: procKey, task: '요구 접수', p: 0.8, measured: true, options: [] } },
  })
  assert.equal(out.length, 1)
  assert.equal(out[0].kind, 'onto-entry')
  const c = out[0].content
  assert.equal(c.state, 'ask', '사람이 진행을 누른다')
  assert.equal(c.source, 'chat')
  assert.deepEqual({ proc: c.choice.proc, procName: c.choice.procName, task: c.choice.task, suggest: c.choice.suggest }, { proc: 'said:3125e8b69c', procName: '문서중앙화 신규 요구 반영', task: '요구 접수', suggest: true })
  assert.equal(c.mail.text, said, '그 사람의 말이 건의 요청')
})

test('CPM-U-02 시작할 일을 읽지 못하면 그 프로세스의 첫 일로 · 자동(adopted) 프로세스는 「제안」 표시 없이', async () => {
  const out = await run({ intent: 'start', query: '견적' }, '견적 요청 처리 하나 시작해 줘', { pick: async (q, procs) => procs[2] })
  assert.equal(out[0].kind, 'onto-entry')
  assert.equal(out[0].content.choice.task, '견적서 작성')
  assert.equal(out[0].content.choice.suggest, undefined)
  // (its first step is also the card's one option: 「진행」 · 맡는 사람 · 「아니요」 show — review #182)
  assert.deepEqual(out[0].content.choice.options, [{ task: '견적서 작성', p: null }])
  assert.equal(out[0].content.mail.subject, '견적 요청 처리 하나 시작해 줘', '건 제목은 요청의 첫 줄')
})

test('CPM-U-03 「목록」 · 무엇을 시작할지 말하지 않음: 지도의 프로세스 목록(Classic 정의가 아니다) — 고르지 못하면 말하고 목록', async () => {
  let out = await run({ intent: 'catalog' }, '어떤 프로세스가 있어?')
  assert.deepEqual(out.map((m) => m.kind), ['catalog'])
  assert.equal(out[0].content.map, true)
  assert.equal(out[0].content.total, 3)
  assert.deepEqual(out[0].content.items.map((i) => i.key), PROCS.map((p) => p.key))
  assert.deepEqual(out[0].content.items[1], { key: 'said:3125e8b69c', name: '문서중앙화 신규 요구 반영', description: '고객사 신규 요구를 제품에 반영할지 정한다', status: 'suggested', steps: 3 })
  out = await run({ intent: 'start', query: '' }, '프로세스 하나 시작하자')
  assert.deepEqual(out.map((m) => m.kind), ['catalog'])
  out = await run({ intent: 'start', query: '휴가 신청' }, '휴가 신청 프로세스 시작해 줘')
  assert.deepEqual(out.map((m) => m.kind), ['text', 'catalog'], '지도에서 못 찾으면 그렇게 말하고 목록')
})

test('CPM-U-04 「보기」: 지도에서 그 프로세스를 여는 칩 · 지도가 비었으면 그렇게 말하고 지도 열기 칩', async () => {
  let out = await run({ intent: 'view', query: '보안패치' }, '보안패치 대응 프로세스 보여줘', { pick: async (q, procs) => procs[0] })
  assert.deepEqual(out.map((m) => [m.kind, m.content.procMap]), [['chip', 'said:a7a5c4304f']])
  out = await run({ intent: 'start', query: '아무거나' }, '프로세스 시작해 줘', { procs: [] })
  assert.deepEqual(out.map((m) => m.kind), ['text', 'chip'])
  assert.equal(out[1].content.procMap, '-')
  // the map is on but could not be read: said so — never the Classic list
  out = await run({ intent: 'start', query: '보안패치' }, '보안패치 대응 시작', { procs: { unread: true } })
  assert.deepEqual(out.map((m) => m.kind), ['text'])
  assert.match(out[0].content.text, /지도를 읽지 못했어요/)
})
