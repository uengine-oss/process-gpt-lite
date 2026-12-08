// 메인 채팅의 턴은 대화 맥락 라우터를 거친다. 라우터가 없거나(연결 거절) 답을 시작하기 전에 실패하면(5xx)
// 그 턴은 에이전트로 바로 간다 — 라우터 때문에 채팅이 멈추지 않는다. 에이전트가 거절한 것(4xx)은 다시 보내지 않는다.
// (lib/agent.js openTurn; 모델 · DB 없이)
// 2026-12-07: 그렇게 바로 간 턴의 대화는 라우터의 후보 목록(context_threads)에 남지 않아, 같은 요청을 다시 보내자 「↳ 새 주제」로 갈라졌다 —
// 바로 간 턴의 대화도 라우터가 하듯 남긴다(제목은 그대로, 최근 요청 · 답만) (straightConv · contextUpsert)
import test from 'node:test'
import assert from 'node:assert/strict'

process.env.PRO_CONTEXT_ROUTER_URL = 'http://router.test'
const { openTurn, straightConv, contextUpsert } = await import('../lib/agent.js')

const ok = (body = 'data: {}\n\n') => new Response(body, { headers: { 'Content-Type': 'text/event-stream' } })
const status = (n, body = '') => new Response(body, { status: n })
const refused = () => Object.assign(new TypeError('fetch failed'), { cause: { code: 'ECONNREFUSED' } })

// request(viaRouter) as streamTurn builds it: each attempt is recorded with where it went
function agents({ router, direct = () => ok('direct') }) {
  const calls = []
  const request = async (viaRouter) => () => { calls.push(viaRouter ? 'router' : 'direct'); return (viaRouter ? router : direct)() }
  return { calls, request }
}

test('라우터가 답하면 그 스트림을 쓰고, 에이전트를 따로 부르지 않는다', async () => {
  const a = agents({ router: async () => ok('routed') })
  const { res, routed } = await openTurn({ routed: true, request: a.request })
  assert.equal(routed, true)
  assert.equal(await res.text(), 'routed')
  assert.deepEqual(a.calls, ['router'])
})

test('라우터에 연결하지 못하면 에이전트로 바로 간다(라우팅 없이)', async () => {
  const a = agents({ router: async () => { throw refused() } })
  const { res, routed } = await openTurn({ routed: true, request: a.request })
  assert.equal(routed, false)
  assert.equal(await res.text(), 'direct')
  assert.deepEqual(a.calls, ['router', 'direct'])
})

test('라우터가 답을 시작하기 전에 5xx 면 에이전트로 바로 간다', async () => {
  for (const n of [500, 502, 503]) {
    const a = agents({ router: async () => status(n, JSON.stringify({ error: 'no decision strategy could answer' })) })
    const { res, routed } = await openTurn({ routed: true, request: a.request })
    assert.equal(routed, false, `${n}`)
    assert.equal(await res.text(), 'direct')
    assert.deepEqual(a.calls, ['router', 'direct'])
  }
})

test('에이전트가 거절한 것(4xx)은 라우터가 넘긴 그대로 돌려주고, 다시 보내지 않는다', async () => {
  const a = agents({ router: async () => status(401, JSON.stringify({ detail: 'invalid token' })) })
  const { res, routed } = await openTurn({ routed: true, request: a.request })
  assert.equal(res.status, 401)
  assert.equal(routed, true)
  assert.deepEqual(a.calls, ['router'])
})

test('멈춘 턴(사용자 멈추기 · 응답 없음)은 에이전트로 다시 보내지 않는다', async () => {
  const a = agents({ router: async () => { throw Object.assign(new Error('aborted'), { name: 'AbortError' }) } })
  await assert.rejects(openTurn({ routed: true, request: a.request, stopped: () => true }), /aborted/)
  assert.deepEqual(a.calls, ['router'])
})

test('라우팅하지 않는 턴은 처음부터 에이전트로, 잠깐 안 되면 다시 시도한다', async () => {
  let n = 0
  const a = agents({ router: async () => ok('routed'), direct: async () => (++n === 1 ? status(503) : ok('direct')) })
  const { res, routed } = await openTurn({ routed: false, request: a.request, waits: [0] })
  assert.equal(routed, false)
  assert.equal(await res.text(), 'direct')
  assert.deepEqual(a.calls, ['direct', 'direct'])
})

test('라우터도 에이전트도 연결되지 않으면 에이전트의 연결 오류로 끝난다', async () => {
  const a = agents({ router: async () => { throw refused() }, direct: async () => { throw refused() } })
  await assert.rejects(openTurn({ routed: true, request: a.request, waits: [0] }), /fetch failed/)
  assert.deepEqual(a.calls, ['router', 'direct', 'direct'])
})

test('RF-U-08 라우터가 답하지 못해 바로 간 턴의 대화는 라우터가 하듯 남긴다 — 라우터가 받은 턴 · 후속 대화 · 백그라운드는 아니다', () => {
  const base = { askedRouter: true, routedNow: false, conv: null, sentConv: 'conv-main', kind: 'chat' }
  assert.equal(straightConv(base), 'conv-main', '에이전트로 보낸 대화')
  assert.equal(straightConv({ ...base, conv: 'conv-from-agent' }), 'conv-from-agent', '에이전트가 알려 준 대화가 먼저')
  assert.equal(straightConv({ ...base, routedNow: true }), null, '라우터가 받은 턴은 라우터가 남긴다')
  assert.equal(straightConv({ ...base, askedRouter: false }), null, '처음부터 라우팅하지 않는 턴(고정 · 프로젝트)')
  assert.equal(straightConv({ ...base, background: true }), null)
  assert.equal(straightConv({ ...base, kind: 'project' }), null)
  assert.equal(straightConv({ ...base, sentConv: null }), null)
  assert.equal(straightConv({ ...base, conv: 'none:turn-1' }), null)
  assert.equal(straightConv({ ...base, follow: (c) => c === 'conv-main' }), null, '메일 후속 대화는 그쪽이 남긴다')
})

test('RF-U-09 바로 간 턴의 줄은 제목을 덮지 않는다 — 라우터가 받은 턴은 예전 그대로', () => {
  assert.match(contextUpsert(), /do update set title=excluded\.title, summary=excluded\.summary/)
  const keep = contextUpsert({ keepTitle: true })
  assert.doesNotMatch(keep, /title=excluded/)
  assert.match(keep, /do update set summary=excluded\.summary, updated_at=now\(\)/)
})
