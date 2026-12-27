// 더 높은 모델로 올리기의 판단들 — 데이터베이스와 모델 없이 (change raise-model-and-learn). 전체 턴은 raise.integration.test.js.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { config } from '../config.js'
config.agentModelSecret = 'x'.repeat(40)
const { modelTicket, secretReady } = await import('../lib/raise/ticket.js')
const { ladderFrom } = await import('../lib/raise/ladder.js')
const { outwardOf, ranEntry, unsettled, mergeOutward, isBrowserWait } = await import('../lib/raise/outward.js')
const { handoverNote } = await import('../lib/raise/handover.js')
const { nextDay, dayOf } = await import('../lib/raise/store.js')
const { checkSettings, policyOf, runSteps, DEFAULTS } = await import('../lib/modelRetry.js')

const steps = (...models) => models.map((m, i) => ({ key: `r${i}`, name: `등급${i + 1}`, model: m, tier: ['fast', 'standard', 'pro'][Math.min(i, 2)], external: true, provider: 'openai', maxCost: 0, on: true }))
const company = (list, raise = { enabled: true }) => checkSettings({ enabled: false, raise, steps: list })
const service = { on: true, current: 'a', allowed: ['a', 'b', 'c'] }

test('등급 표는 에이전트 서비스의 시험과 같은 글자다(process-gpt-deepagents tests/test_model_ticket.py)', () => {
  const t = modelTicket({ model: 'high', user: 'u-1', tenant: 'acme', conv: 'c-1', now: 1800000000_000, secret: 's'.repeat(32) })
  const body = 'eyJ2IjoxLCJtb2RlbCI6ImhpZ2giLCJ1c2VyIjoidS0xIiwidGVuYW50IjoiYWNtZSIsImNvbnYiOiJjLTEiLCJleHAiOjE4MDAwMDAzMDB9'
  assert.equal(t, `${body}.${createHmac('sha256', 's'.repeat(32)).update(body).digest('base64url')}`)
  assert.doesNotMatch(t, /[=+/]/)
  assert.equal(secretReady('짧은 비밀'), false)
  assert.throws(() => modelTicket({ model: 'high', user: 'u', tenant: 't', conv: '', secret: 's'.repeat(32) }))
})
test('RM-06 · 07 · 08 사다리: 시작 등급부터 위로, 없는 모델은 건너뛰고, 옛 서비스면 없다', () => {
  const s = company(steps('a', 'b', 'c'))
  const all = ladderFrom({ settings: s, gateway: new Map([['a', { price: 1 }], ['b', { price: 5 }], ['c', { price: null }]]), service })
  assert.equal(all.on, true)
  assert.deepEqual(all.rungs.map((r) => [r.key, r.cost]), [['r0', 1], ['r1', 5], ['r2', null]])
  const gone = ladderFrom({ settings: s, gateway: new Map([['a', {}], ['c', {}]]), service })
  assert.deepEqual(gone.rungs.map((r) => r.key), ['r0', 'r2'])
  assert.equal(ladderFrom({ settings: s, gateway: new Map([['a', {}]]), service }).on, false)
  // (the gateway's list unread: nothing is taken as missing)
  assert.equal(ladderFrom({ settings: s, gateway: null, service }).rungs.length, 3)
  assert.deepEqual(ladderFrom({ settings: s, gateway: null, service: { on: false, current: null, allowed: [] } }).lacks, ['service'])
  assert.deepEqual(ladderFrom({ settings: s, gateway: null, service: { ...service, current: 'z' } }).lacks, ['start'])
  // (the agent usually runs on the middle one: the rung under it is not one to raise from)
  assert.deepEqual(ladderFrom({ settings: s, gateway: null, service: { ...service, current: 'b' } }).rungs.map((r) => r.key), ['r1', 'r2'])
  assert.deepEqual(ladderFrom({ settings: s, gateway: null, service, seatTiers: ['fast', 'standard'] }).rungs.map((r) => r.locked), [false, false, true])
  const { raise: _r, ...off } = s
  assert.equal(ladderFrom({ settings: { ...off, raise: { enabled: false } }, gateway: null, service }).on, false)
})
test('등급 설정: 2~6개, 이름, 하루 횟수 1~100, 올리기를 켜려면 둘 이상', () => {
  for (const bad of [steps('a'), steps('a', 'b', 'c', 'd', 'e', 'f', 'g'), steps('a', 'a'), steps('a', 'b').map((x) => ({ ...x, name: '' })), steps('a', 'b').map((x) => ({ ...x, key: 'same' }))])
    assert.throws(() => company(bad), (e) => e.status === 400)
  assert.throws(() => company(steps('a', '')), (e) => e.status === 400)
  for (const dayLimit of [0, 101, 1.5]) assert.throws(() => company(steps('a', 'b'), { enabled: true, dayLimit }), (e) => e.status === 400)
  assert.equal(company(steps('a', 'b')).raise.dayLimit, 10)
  assert.equal(DEFAULTS.raise.enabled, false)
  // 예전 네 단계 행
  const old = checkSettings({ enabled: true, steps: [{ key: 'local', model: 'l', maxCost: 0, on: true }, { key: 'mid', model: 'm', maxCost: 5, on: true }] })
  assert.deepEqual(old.steps.map((x) => [x.key, x.external]), [['local', false], ['mid', true], ['haiku', true], ['opus', true]])
  assert.equal(old.raise.enabled, false)
})
test('앞선 판: 첫 등급이 회사 밖이면 동의 없이 첫 호출도 하지 않고, 회사 안 두 번째 등급은 동의를 묻지 않는다', async () => {
  const p = policyOf(checkSettings({ enabled: true, budget: 100, steps: steps('a', 'b').map((x) => ({ ...x, maxCost: 1 })) }))
  assert.equal(p.externalFirst, true)
  let n = 0
  const call = async () => { n++; return { finish: 'stop', content: '{}' } }
  const run = (policy, external) => runSteps({ job: 'key', text: 'abc', external, signal: new AbortController().signal, policy, call })
  assert.match((await run(p, false)).reason, /동의가 필요/)
  assert.equal(n, 0)
  const inside = policyOf(checkSettings({ enabled: true, budget: 100, steps: steps('a', 'b').map((x) => ({ ...x, external: false })) }))
  await run(inside, false)
  assert.equal(n, 2)
})
test('RM-09 · 10 바깥 일: 읽기 전용 표시와 안쪽 도구는 묻지 않고, 나머지는 모델이 읽고, 답이 없으면 바깥 일이다', async () => {
  const ran = [
    { ...ranEntry('calendar_list_events', { read_only: true, input: {} }), done: true },
    { ...ranEntry('write_file', { input: { path: 'a.md' } }), done: true },
    { ...ranEntry('mail-mcp_send_mail_as_me', { input: {} }), done: true },
    { ...ranEntry('calendar_create_event', { connectors: ['calendar'], input: { title: '회의' } }), done: true },
    { ...ranEntry('execute', { input: { command: 'python sum.py' } }), done: true },
    { ...ranEntry('sheet_append', { input: {} }), done: false },
  ]
  assert.deepEqual(unsettled(ran).map((x) => x.tool), ['calendar_create_event', 'execute', 'sheet_append'])
  let seen = ''
  const out = await outwardOf(ran, { ask: async (_s, u) => { seen = u; return { calls: [{ n: 1, outward: true }, { n: 2, outward: false }, { n: 3, outward: true }] } } })
  assert.match(seen, /server: calendar/)
  assert.deepEqual(out, [{ tool: 'calendar_create_event', state: 'done' }, { tool: 'sheet_append', state: 'unknown' }])
  const none = await outwardOf(ran, { ask: async () => { throw new Error('no answer') } })
  assert.deepEqual(none.map((x) => x.tool), ['calendar_create_event', 'execute', 'sheet_append'])
  assert.equal(unsettled([ranEntry('drive_write_file', { connectors: ['drive'] }), ranEntry('write_file', { connectors: ['drive'] })]).length, 2)
  // 이름이 todo · think 로 시작해도 연결의 도구는 판정한다. 에이전트 자신의 할 일 목록과 생각만 뺀다 (RM-34)
  assert.deepEqual(unsettled(['write_todos', 'think', 'todoist_create_task', 'thinkific_publish'].map((x) => ranEntry(x, {}))).map((x) => x.tool), ['todoist_create_task', 'thinkific_publish'])
  assert.equal(unsettled([ranEntry('think', { connectors: ['notes'] })]).length, 1)
  // (a number the model left out is outward)
  assert.equal((await outwardOf(ran, { ask: async () => ({ calls: [] }) })).length, 3)
  assert.deepEqual(await outwardOf([ran[0], ran[1]], { ask: async () => assert.fail('not asked') }), [])
  assert.deepEqual(mergeOutward([{ tool: 'x', state: 'done' }], [{ tool: 'x', state: 'unknown' }]), [{ tool: 'x', state: 'unknown' }])
  assert.equal(isBrowserWait('lite-browser_browser_task_wait'), true)
})
test('이어받기 글: 한 일 · 막은 도구 · 아쉬운 점 · 돌고 있는 브라우저 작업, 확인 못 함은 실패라고 하지 않는다', () => {
  const t = handoverNote({ note: '표가 빠졌어요', out: [{ tool: 'calendar_create_event', state: 'done' }, { tool: 'x', state: 'unknown' }], locked: ['calendar_create_event', 'x'], files: ['보고서.docx'], browser: true })
  for (const w of ['calendar_create_event — 끝났어요', 'x — 불렀지만 결과를 몰라요', '표가 빠졌어요', '보고서.docx', 'browser_task_wait', '다시 하지 말고']) assert.ok(t.includes(w), w)
  assert.match(handoverNote({ finished: true, unchecked: true }), /실패했다는 뜻은 아니에요/)
  assert.doesNotMatch(handoverNote({ up: false }), /더 높은 모델/)
})
test('고급 모델 등급은 관리자가 켜기 전에는 꺼져 있고 부르지 않는다', () => {
  const steps = [{ key: 'a', name: '빠른', model: 'low', tier: 'pro' }, { key: 'b', name: '중간', model: 'mid', tier: 'standard' }, { key: 'c', name: '높은', model: 'high', tier: 'pro' }]
  const read = (over = {}) => checkSettings({ ...DEFAULTS, raise: { enabled: true, dayLimit: 10 }, steps: steps.map((x, i) => (i === 2 ? { ...x, ...over } : x)) }).steps.map((x) => x.on)
  assert.deepEqual(read(), [true, true, false])
  assert.deepEqual(read({ on: true }), [true, true, true])
  assert.deepEqual(read({ on: false }), [true, true, false])
})
test('하루는 설치의 시간대로 바뀐다', () => {
  const at = new Date('2026-12-27T14:30:00Z') // 서울 23:30
  assert.equal(dayOf(at, 'Asia/Seoul'), '2026-12-27')
  assert.equal(nextDay(at, 'Asia/Seoul'), '2026-12-27T15:00:00.000Z')
  assert.equal(nextDay(new Date('2026-12-27T15:00:00Z'), 'Asia/Seoul'), '2026-12-28T15:00:00.000Z')
  assert.equal(nextDay(new Date('2026-03-08T06:00:00Z'), 'America/New_York'), '2026-03-09T04:00:00.000Z')
})
