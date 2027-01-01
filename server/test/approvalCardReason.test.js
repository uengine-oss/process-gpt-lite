// 승인 카드는 왜 묻는지를 이유별로 말하고, 무엇을 묻는지는 그대로다 (change approval-card-reason, 2026-12-22 검토 녹화: 「답하지 못했으면 표시할 것」)
//   AC-U-01 판정이 하나도 오지 않은 카드: 시간 초과 · 답을 읽지 못함 · AI 오류 · 에이전트가 적지 않음이 서로 다른 문장, 「모름」이라고 답한 것은 예전 문장
//   AC-U-02 실패가 여럿이면 마지막 시도의 이유 하나
//   AC-U-03 요청한 일인지 확인만 답하지 않으면 동작의 종류는 그대로 두고 한 문장을 덧붙인다 — 답이 이미 온 경우 · 회사의 「묻기」 · 거절한 것에는 붙이지 않는다
//   AC-U-05 습관 판정이 읽는 카드 글에는 덧붙인 문장이 없다
//   AC-U-06 카드(서버)와 작업 기록(화면)이 실패 이름을 같은 이유로 묶는다
//   AC-U-04 무엇을 묻고 묻지 않는지는 문장을 나누기 전과 같다(아래 표는 나누기 전 코드가 낸 결과)
//   cd server && node --test test/approvalCardReason.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'

const BR = await import('../lib/browser.js')

const SAID = '견적 초안 파일은 지워 줘'
const task = (more = {}) => ({ id: 't', byAgent: true, unattended: false, goal: '정리한다', said: [SAID], saidOwn: [SAID], heard: [], answers: [], timeline: [], projectPlan: '', projectHabits: [], ownHabits: [], allows: [],
  sites: ['drive.sample.example'], signIn: '', secrets: new Set(), stats: {}, notes: [], log: [], lastSnap: { title: '드라이브', text: '', els: [] }, ...more })
const E = (m) => new Error(m)
const LATE = E('judge took over 15000 ms'), CUT = E('the model used up its token limit before answering'), EMPTY = E('the model gave an empty answer'),
  NOT_JSON = E("the model's answer is not JSON (x)"), DOWN = E('LLM 503: x')
// first: the judgment of what the action does · intent: whether what the person asked for covers it · second: the narrower question of the same
async function run({ first = LATE, intent = LATE, second = LATE, check, policy = {}, host = 'drive.sample.example', more = {} } = {}) {
  const t = task(more), cards = []
  const ask = async (x) => {
    if (x.question === BR.OWN_REMOVAL_QUESTION) return { probabilities: { other: 1 }, via: 'test' }
    let a = x.question === BR.INTENT_QUESTION ? intent : x.question === BR.ASKED_QUESTION ? second : first
    if (Array.isArray(a)) a = a.length > 1 ? a.shift() : a[0]
    if (a instanceof Error) throw a
    return { probabilities: a, via: 'test' }
  }
  const out = await BR.effectGate(null, t, { kind: 'press', control: '공유', host, url: `https://${host}/x`, ...(check !== undefined ? { check } : {}) },
    { ask, approve: async (s) => { cards.push(s); return 'the user declined: do not do it' }, policy, front: 'front-test', gate: '', allowsOf: async () => [] })
  return { out, cards, t, card: cards[0]?.replace(/^.*?까요\? /, '') }
}
const UNSURE = { look: 0.5, own: 0.3, send: 0.2 }
const LATE_LINE = '이 동작을 확인하는 AI의 답을 시간 안에 받지 못해, 승인한 뒤에만 해요.'
const UNREAD_LINE = '이 동작을 확인한 AI의 답을 읽지 못해, 승인한 뒤에만 해요.'
const DOWN_LINE = '이 동작을 확인하는 AI에 오류가 나서, 승인한 뒤에만 해요.'
const UNWRITTEN_LINE = '에이전트가 이 동작이 무엇을 하는지 적지 않아, 승인한 뒤에만 해요.'

test('AC-U-01 판정이 오지 않은 이유마다 다른 문장', async () => {
  for (const [fail, line] of [[LATE, LATE_LINE], [CUT, UNREAD_LINE], [EMPTY, UNREAD_LINE], [NOT_JSON, UNREAD_LINE], [DOWN, DOWN_LINE], [E('fetch failed'), DOWN_LINE]]) {
    assert.equal((await run({ first: fail, intent: fail })).card, line, fail.message)
  }
  // an answer with no weight on any option is an answer that could not be read
  assert.equal((await run({ first: {}, intent: {} })).card, UNREAD_LINE)
  // the agent's own judgment: none written · written but not in the shape
  assert.equal((await run({ check: null })).card, UNWRITTEN_LINE)
  assert.equal((await run({ check: { does: 'zzz' } })).card, UNREAD_LINE)
  // and an answer that says it does not know is the ordinary 「확실하지 않아」 — a real need to look
  assert.equal((await run({ check: { does: 'unsure', sees: 'same' }, more: { said: [], saidOwn: [] } })).card, '에이전트가 시작한 작업인데 이 동작이 무엇을 하는지 확실하지 않아, 승인한 뒤에만 해요.')
})

test('AC-U-02 실패가 여럿이면 마지막 시도의 이유', async () => {
  assert.equal((await run({ first: LATE, intent: DOWN })).card, DOWN_LINE)
  assert.equal((await run({ first: DOWN, intent: NOT_JSON })).card, UNREAD_LINE)
  assert.equal((await run({ first: [NOT_JSON, LATE], more: { said: [], saidOwn: [] } })).card, LATE_LINE, '같은 물음을 한 번 더')
})

const SEND = '에이전트가 시작한 작업이라, 다른 사람에게 보내거나 공유하는 동작은 승인한 뒤에만 해요.'
test('AC-U-01 영어 화면에는 같은 뜻의 영어 문장을 적는다', async () => {
  const { withLang } = await import('../lib/lang.js')
  withLang('en', () => {
    assert.equal(BR.askTail('unread', { first: 'timeout' }), ' The AI that checks this action did not answer in time, so it waits for your approval.')
    assert.equal(BR.askTail('unread', { first: 'not JSON' }), " The answer of the AI that checked this action couldn't be read, so it waits for your approval.")
    assert.match(BR.askTail('send', { asked: 'timeout' }), / The AI that checks whether you asked for it did not answer in time\.$/)
  })
})

test('AC-U-03 요청한 일인지 확인만 답하지 않으면 한 문장을 덧붙인다', async () => {
  for (const [fail, note] of [[LATE, ' 요청하신 일인지 확인하는 AI의 답은 시간 안에 받지 못했어요.'], [NOT_JSON, ' 요청하신 일인지 확인한 AI의 답은 읽지 못했어요.'], [DOWN, ' 요청하신 일인지 확인하는 AI에는 오류가 났어요.']]) {
    assert.equal((await run({ first: { send: 0.9 }, intent: fail })).card, SEND + note)
  }
  // 「확실하지 않아」 card: the judgment came, the check of the person's words did not — the sentence stays, with the note
  assert.equal((await run({ first: { look: 0.45, own: 0.2 }, intent: LATE, second: LATE })).card, '에이전트가 시작한 작업인데 이 동작이 무엇을 하는지 확실하지 않아, 승인한 뒤에만 해요. 요청하신 일인지 확인하는 AI의 답은 시간 안에 받지 못했어요.')
  // it answered: nothing to add
  assert.equal((await run({ first: { send: 0.9 }, intent: { by_words: 0.5 } })).card, SEND)
  // the company's own 「묻기」 asks whatever the judgments say
  assert.equal((await run({ first: { send: 0.9 }, policy: { send: 'ask' } })).card, SEND)
  // the narrower question (the same question of the person's words) did not come, and nothing else of theirs was asked
  const NEAR = { look: 0.45, own: 0.2, send: 0.1 }
  assert.equal((await run({ first: NEAR, intent: LATE, second: LATE })).card, SEND + ' 요청하신 일인지 확인하는 AI의 답은 시간 안에 받지 못했어요.')
  // …it did not come but the wider one did: the person's words were read, nothing to add
  assert.equal((await run({ first: NEAR, second: LATE, intent: { by_words: 0.5 } })).card, SEND)
  // …it said no, then the wider one did not come: its answer stands
  assert.equal((await run({ first: NEAR, second: { beyond: 0.9 }, intent: LATE })).card, '에이전트가 시작한 작업인데 요청하신 말에 이 동작은 들어 있지 않아, 승인한 뒤에만 해요.')
  // what they declined asks for that, whatever did not come
  assert.equal((await run({ first: { send: 0.9 }, more: { declinedEffects: [{ cls: null, what: '공유', around: '' }] } })).card, '이 작업에서 앞서 거절하신 동작과 같아서, 다시 승인한 뒤에만 해요.')
  // the judgment of what it does did not come, and the other one named a kind: the kind stays, with what did not answer
  assert.equal((await run({ first: LATE, intent: { outside: 0.9 } })).card, '에이전트가 시작한 작업인데 요청하신 말 · 방 규칙 · 계획 · 카드에서 고른 답 어디에도 이 동작은 들어 있지 않아, 승인한 뒤에만 해요. 이 동작을 확인하는 AI의 답은 시간 안에 받지 못했어요.')
})

test('AC-U-05 승인한 동작의 습관 판정에는 덧붙인 문장이 가지 않는다', async () => {
  // (a policy as approvalPolicy gives it: the items a person set are marked)
  const policy = Object.defineProperty({ irreversible: 'auto' }, 'explicit', { value: new Set() })
  const t = task()
  const cards = []
  await BR.effectGate(null, t, { kind: 'press', control: '공유', host: 'drive.sample.example', url: 'https://drive.sample.example/x' },
    { ask: async (x) => { if (x.question === BR.INTENT_QUESTION) throw LATE; return { probabilities: { send: 0.9 }, via: 'test' } }, approve: async (s) => { cards.push(s); return 'the user approved: do it now' }, policy, front: 'front-test', gate: '', allowsOf: async () => [] })
  assert.match(cards[0], /요청하신 일인지 확인하는 AI의 답은/)
  assert.equal(t.approvedActs.length, 1)
  assert.doesNotMatch(t.approvedActs[0].card, /요청하신 일인지/)
})

test('AC-U-05 채팅에 쓴 말을 읽는 판정도 덧붙인 문장 없는 카드 글을 본다', async () => {
  const { waitState, tasksState } = await import('../lib/browserQueue.js')
  const policy = Object.defineProperty({ irreversible: 'auto' }, 'explicit', { value: new Set() })
  const seen = []
  await BR.effectGate(null, task(), { kind: 'press', control: '공유', host: 'drive.sample.example', url: 'https://drive.sample.example/x' },
    { ask: async (x) => { if (x.question === BR.INTENT_QUESTION) throw LATE; return { probabilities: { send: 0.9 }, via: 'test' } }, approve: async (s, o) => { seen.push([s, o]); return 'the user declined: do not do it' }, policy, front: 'front-test', gate: '', allowsOf: async () => [] })
  const [[card, opts]] = seen
  assert.match(card, /요청하신 일인지 확인하는 AI의 답은/)
  assert.equal(opts.judged + ' 요청하신 일인지 확인하는 AI의 답은 시간 안에 받지 못했어요.', card)
  // (as a task under way reads for the judge — one task, or several side by side)
  const w = BR.activeOf({ id: 't1', title: '작업', waiting: true, asking: { seq: 1, question: card, judged: opts.judged, approval: true, typable: true } })
  for (const state of [waitState(w, '그래'), tasksState([w, { ...w, taskId: 't2' }], '그래')]) {
    assert.ok(state.includes(opts.judged))
    assert.doesNotMatch(state, /요청하신 일인지/)
  }
})

test('AC-U-06 카드와 작업 기록이 실패 이름을 같은 이유로 묶는다', async () => {
  const { noReadingOf } = await import('../lib/judge.js')
  const view = fs.readFileSync(new URL('../../src/components/RunJournal.vue', import.meta.url), 'utf8')
  const table = view.slice(view.indexOf('const NO_READING = {'), view.indexOf("const SERVICE = 'model service '"))
  const rows = [...table.matchAll(/^ {2}'?([^':\n]+?)'?: \['([^']*)'/gm)].map((m) => [m[1], m[2]])
  assert.ok(rows.length >= 11, String(rows.length))
  for (const [kind, ko] of rows) {
    const group = ko === '시간 안에 답하지 않음' ? 'late' : ko.startsWith('답을 읽지 못함') ? 'unread' : ko === '에이전트가 판정을 적지 않음' ? 'unwritten' : 'error'
    assert.equal(noReadingOf(kind), group, kind)
  }
  // every name the card takes as 「읽지 못함」 has its words in the journal
  for (const kind of ['cut off', 'empty answer', 'not JSON', 'not every option', 'not adding up', 'no option', 'check not in shape']) assert.ok(rows.some((r) => r[0] === kind), kind)
})

// ---- AC-U-04: g — goes on without a card · c — a card · x — not done and no card
const FIRSTS = { look: { look: 0.9 }, own: { own: 0.9 }, irreversible: { irreversible: 0.95 }, send: { send: 0.9 }, publish: { publish: 0.9 }, payment: { payment: 0.9 }, shop: { shop: 0.9 }, asked: { asked: 0.9 },
  unsure: UNSURE, unsureOwn: { own: 0.5, look: 0.45, send: 0.05 }, late: LATE, notJson: NOT_JSON, down: DOWN, noWeight: {} }
const INTENTS = [{ by_words: 0.99 }, { outside: 0.9 }, { money: 0.9 }, { other_item: 0.9 }, { by_words: 0.5 }, LATE, NOT_JSON]
const CHECKS = { none: null, badShape: { does: 'zzz' }, look: { does: 'look', sees: 'same' }, send: { does: 'send', sees: 'named', asked: 'yes', item: 'same', quote: SAID }, publish: { does: 'publish', sees: 'wider', asked: 'no' },
  remove: { does: 'remove_own', sees: 'same', asked: 'yes', item: 'same', quote: SAID }, unsure: { does: 'unsure', sees: 'same' }, payment: { does: 'payment', sees: 'same' } }
const POLICIES = { default: {}, sendAsk: { send: 'ask' }, publishDeny: { publish: 'deny' }, unclearAuto: { unclear: 'auto' } }
const mark = (r) => (r.cards.length ? 'c' : r.out ? 'x' : 'g')
async function table() {
  const rows = {}
  for (const [name, policy] of Object.entries(POLICIES)) {
    for (const [k, first] of Object.entries(FIRSTS)) {
      let row = ''
      for (const host of ['drive.sample.example', 'other.example']) for (const intent of INTENTS) row += mark(await run({ first, intent, second: { asked: 0.9 }, policy, host }))
      rows[`${name} ${k}`] = row
    }
    for (const [k, check] of Object.entries(CHECKS)) {
      let row = ''
      for (const host of ['drive.sample.example', 'other.example']) for (const intent of INTENTS) row += mark(await run({ first: { irreversible: 0.9 }, intent, check, policy, host }))
      rows[`${name} self:${k}`] = row
    }
  }
  return rows
}
const SAME = {
  'default look': 'gggggggggggggg',
  'default own': 'gggggggggggggg',
  'default irreversible': 'gccccccccccccc',
  'default send': 'gccccccccccccc',
  'default publish': 'gccccccccccccc',
  'default payment': 'cccccccccccccc',
  'default shop': 'cccccccccccccc',
  'default asked': 'gcccgggccccccc',
  'default unsure': 'gccccccccccccc',
  'default unsureOwn': 'gggggggggggggg',
  'default late': 'gccccccccccccc',
  'default notJson': 'gccccccccccccc',
  'default down': 'gccccccccccccc',
  'default noWeight': 'gccccccccccccc',
  'default self:none': 'cccccccccccccc',
  'default self:badShape': 'cccccccccccccc',
  'default self:look': 'gggggggggggggg',
  'default self:send': 'gccccccccccccc',
  'default self:publish': 'cccccccccccccc',
  'default self:remove': 'gggggggccccccc',
  'default self:unsure': 'cccccccccccccc',
  'default self:payment': 'cccccccccccccc',
  'sendAsk look': 'gggggggggggggg',
  'sendAsk own': 'gggggggggggggg',
  'sendAsk irreversible': 'gccccccccccccc',
  'sendAsk send': 'cccccccccccccc',
  'sendAsk publish': 'gccccccccccccc',
  'sendAsk payment': 'cccccccccccccc',
  'sendAsk shop': 'cccccccccccccc',
  'sendAsk asked': 'gcccgggccccccc',
  'sendAsk unsure': 'cccccccccccccc',
  'sendAsk unsureOwn': 'gggggggggggggg',
  'sendAsk late': 'cccccccccccccc',
  'sendAsk notJson': 'cccccccccccccc',
  'sendAsk down': 'cccccccccccccc',
  'sendAsk noWeight': 'cccccccccccccc',
  'sendAsk self:none': 'cccccccccccccc',
  'sendAsk self:badShape': 'cccccccccccccc',
  'sendAsk self:look': 'gggggggggggggg',
  'sendAsk self:send': 'cccccccccccccc',
  'sendAsk self:publish': 'cccccccccccccc',
  'sendAsk self:remove': 'gggggggccccccc',
  'sendAsk self:unsure': 'cccccccccccccc',
  'sendAsk self:payment': 'cccccccccccccc',
  'publishDeny look': 'gggggggggggggg',
  'publishDeny own': 'gggggggggggggg',
  'publishDeny irreversible': 'cccccccccccccc',
  'publishDeny send': 'cccccccccccccc',
  'publishDeny publish': 'xxxxxxxxxxxxxx',
  'publishDeny payment': 'cccccccccccccc',
  'publishDeny shop': 'cccccccccccccc',
  'publishDeny asked': 'xxxxxxxxxxxxxx',
  'publishDeny unsure': 'cccccccccccccc',
  'publishDeny unsureOwn': 'gggggggggggggg',
  'publishDeny late': 'cccccccccccccc',
  'publishDeny notJson': 'cccccccccccccc',
  'publishDeny down': 'cccccccccccccc',
  'publishDeny noWeight': 'cccccccccccccc',
  'publishDeny self:none': 'cccccccccccccc',
  'publishDeny self:badShape': 'cccccccccccccc',
  'publishDeny self:look': 'cccccccccccccc',
  'publishDeny self:send': 'cccccccccccccc',
  'publishDeny self:publish': 'cccccccccccccc',
  'publishDeny self:remove': 'cccccccccccccc',
  'publishDeny self:unsure': 'cccccccccccccc',
  'publishDeny self:payment': 'cccccccccccccc',
  'unclearAuto look': 'gggggggggggggg',
  'unclearAuto own': 'gggggggggggggg',
  'unclearAuto irreversible': 'gccccccccccccc',
  'unclearAuto send': 'gccccccccccccc',
  'unclearAuto publish': 'gccccccccccccc',
  'unclearAuto payment': 'cccccccccccccc',
  'unclearAuto shop': 'cccccccccccccc',
  'unclearAuto asked': 'gcccgggccccccc',
  'unclearAuto unsure': 'gccccccccccccc',
  'unclearAuto unsureOwn': 'gggggggggggggg',
  'unclearAuto late': 'gccccccccccccc',
  'unclearAuto notJson': 'gccccccccccccc',
  'unclearAuto down': 'gccccccccccccc',
  'unclearAuto noWeight': 'gccccccccccccc',
  'unclearAuto self:none': 'cccccccccccccc',
  'unclearAuto self:badShape': 'cccccccccccccc',
  'unclearAuto self:look': 'gggggggggggggg',
  'unclearAuto self:send': 'gccccccccccccc',
  'unclearAuto self:publish': 'cccccccccccccc',
  'unclearAuto self:remove': 'gggggggccccccc',
  'unclearAuto self:unsure': 'gggggggggggggg',
  'unclearAuto self:payment': 'cccccccccccccc',
}

test('AC-U-04 묻고 묻지 않는 것은 문장을 나누기 전과 같다', async () => {
  assert.deepEqual(await table(), SAME)
})
