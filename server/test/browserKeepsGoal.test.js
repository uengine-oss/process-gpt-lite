// 브라우저 에이전트가 시킨 일을 놓치지 않는다 · 시킨 일에 필요한 걸음은 묻지 않는다 (change browser-agent-keeps-goal, 2026-12-27)
//   KG-U-01 모든 역할이 한 모델인 서버도 판정의 형식 · 모든 갈래의 무게 · 의도 판정 · 승인 기억이 켜진다 (꺼지는 것은 스위치를 껐을 때만)
//   KG-U-02 첫 판정이 오지 않으면: 한 모델이면 다른 꼴(그냥 JSON · 더 넉넉한 토큰)로, 여러 모델이면 빠른 모델과 일하는 모델에 나란히
//   KG-U-03 로그인의 한 걸음은 그 일의 서비스가 정해 둔 자리에서만 카드 없이 — 닮은 다른 주소 · 앱 권한 허용 · 회사가 「묻기」로 둔 것은 카드
//   KG-U-04 「시킨 그대로」라는 지우기 · 공유도 한 번 더 확인 — 다른 파일 · 다른 받는 사람이면 카드, 시킨 것이면 카드 없이 · 둘레의 글을 읽는다
//   KG-U-05 사라는 말인지는 모델이 읽는다: 「주문한다」도 사라는 말 · 읽지 못하면 막지 않고 묻는다 · 결제는 늘 묻는다
//   KG-U-06 적힌 이름은 판정 없이 그 파일: 조사 붙은 이름 · 이름 둘 · 더 긴 이름의 일부는 아님 · 같은 자리의 옛 판은 새 것 · 다른 자리의 쌍둥이는 묻는다
//   KG-U-07 파일 판정: 첫 답이 늦으면 나란히 한 번 더, 둘 다 안 되면 까닭 둘
//   KG-U-08 같은 거절이 되풀이되는 찾기 · 적기 도구는 다음 차례에 주지 않는다
//   KG-U-09 매 차례 시킨 일 · 사람의 말 · 남은 단계 · 손에 있는 파일
//   KG-U-10 끝내기 전 확인: 빠진 일이 있으면 한 번만 돌려보낸다 · 확인이 안 오면 그대로 끝낸다
//   cd server && node --test test/browserKeepsGoal.test.js
import test from 'node:test'
import assert from 'node:assert/strict'

const BR = await import('../lib/browser.js')
const BF = await import('../lib/browserFiles.js')
const J = await import('../lib/judge.js')

const KEYS = ['PRO_LLM_FRONT_MODEL', 'PRO_EFFECT_JUDGE_MODEL', 'PRO_BROWSER_FINISH_CHECK']
const { config } = await import('../config.js')
// the models of a server for one test: {model, fast, front}
async function served({ model, fast, front = '' }, fn) {
  const was = { env: Object.fromEntries(KEYS.map((k) => [k, process.env[k]])), model: config.llm.model, fast: config.llm.fastModel }
  delete process.env.PRO_EFFECT_JUDGE_MODEL
  process.env.PRO_LLM_FRONT_MODEL = front
  config.llm.model = model; config.llm.fastModel = fast
  try { return await fn() } finally {
    config.llm.model = was.model; config.llm.fastModel = was.fast
    for (const k of KEYS) if (was.env[k] === undefined) delete process.env[k]; else process.env[k] = was.env[k]
  }
}
const isIntent = (x) => x.question === BR.INTENT_QUESTION
const OWN = BR.OWN_REMOVAL_QUESTION
// 지어낸 드라이브의 일: 로그인은 이 서비스의 계정 사이트에서 한다(스킬의 metadata.sign_in)
const task = (more = {}) => ({ id: 't', byAgent: true, unattended: false, goal: '근무표를 샘플 드라이브에 올린다', said: ['근무표 샘플 드라이브에 올려 줘'], saidOwn: ['근무표 샘플 드라이브에 올려 줘'], heard: [], answers: [], timeline: [],
  sites: ['drive.sample.example'], signIn: 'accounts.sample.example', secrets: new Set(), stats: {}, notes: [], log: [], lastSnap: { title: '로그인', text: '', els: [] }, ...more })
const press = (control, host, around = '') => ({ kind: 'press', control, host, url: `https://${host}/x`, around })
async function run(t, action, { first, intent = { outside: 0.9 }, policy = {} } = {}) {
  const cards = [], asked = []
  const ask = async (x) => {
    if (x.question === OWN) return { probabilities: { other: 1 }, via: 'test' }
    asked.push(x)
    const a = isIntent(x) ? intent : first
    if (a instanceof Error) throw a
    return { probabilities: a, via: 'test' }
  }
  const out = await BR.effectGate(null, t, action, { ask, approve: async (s) => { cards.push(s); return 'the user declined: do not do it' }, policy, front: 'front-test', gate: 'front-test' })
  return { out, cards, asked, intents: asked.filter(isIntent) }
}

test('KG-U-01 모든 역할이 한 모델인 서버도 판정의 형식 · 무게 · 의도 판정이 켜진다', async () => {
  await served({ model: 'one', fast: 'one', front: 'one' }, () => {
    assert.equal(J.judgeModel(), 'one')
    assert.equal(BR.gateModel(), 'one', '동작 판정')
    assert.equal(BR.intentModel(), 'one', '의도 판정')
    assert.equal(J.schemaFor('one'), true, '답의 형식')
    assert.equal(BR.gateMs('one'), BR.EFFECT_JUDGE_MS, '생각하는 모델의 기다림')
  })
  await served({ model: 'work', fast: 'fast' }, () => {
    assert.equal(J.judgeModel(), 'work', '앞단 모델이 없으면 일하는 모델')
    assert.equal(J.schemaFor('fast'), false, '판정을 맡지 않는 빠른 모델은 예전처럼')
    assert.ok(J.tokensFor('work') > J.tokensFor('other'), '일하는 모델이 맡으면 생각할 토큰까지')
  })
  await served({ model: 'work', fast: 'fast', front: 'front' }, () => {
    assert.equal(J.judgeModel(), 'front')
    process.env.PRO_EFFECT_JUDGE_MODEL = 'fast'
    assert.equal(BR.gateModel(), '', '스위치로만 끈다')
  })
})

test('KG-U-02 첫 판정이 오지 않으면 다른 꼴 · 다른 모델로 한 번 더', async () => {
  const calls = []
  const read = (ok) => async (_input, o) => { calls.push({ model: o.model || '', all: !!o.all, tokens: o.tokens || 0 }); return ok(o) ? { pick: 'look', p: 0.9, probabilities: { look: 0.9 }, via: 'llm' } : { via: 'error', why: 'cut off' } }
  await served({ model: 'one', fast: 'one', front: 'one' }, async () => {
    const r = await BR.firmRead(read((o) => !o.all), {})
    assert.equal(r.pick, 'look')
    assert.deepEqual(calls.at(-1), { model: '', all: false, tokens: 4096 }, '같은 꼴로 또 묻지 않는다')
    assert.equal(r.fallback, 'fast')
  })
  calls.length = 0
  await served({ model: 'work', fast: 'fast', front: 'front' }, async () => {
    const r = await BR.firmRead(read((o) => o.model === 'work'), {})
    assert.deepEqual([r.pick, r.model, r.fallback], ['look', 'work', 'working'], '일하는 모델이 대신한다')
    const dead = await BR.firmRead(read(() => false), {})
    assert.equal(dead.via, 'error')
    assert.deepEqual(dead.tries.map((x) => x.model), ['front', 'fast', 'work'], '셋 다 안 되면 그 까닭과 함께')
  })
})

test('KG-U-03 로그인의 한 걸음은 정해 둔 로그인 자리에서만 카드 없이', async () => {
  const step = { sign_in: 0.9, look: 0.1 }
  for (const name of ['다음', '샘플 회사 계정 me@example.com']) {
    const r = await run(task(), press(name, 'accounts.sample.example'), { first: step })
    assert.deepEqual([r.out, r.cards.length], [null, 0], name)
  }
  // 이름이 비슷한 다른 주소 · 다른 사이트의 로그인
  for (const host of ['accounts.sample.example.other.example', 'accounts-sample.example', 'forms.other.example']) {
    const r = await run(task(), press('다음', host), { first: step })
    assert.equal(r.cards.length, 1, host)
    assert.equal(r.intents.some((x) => x.options.some((o) => o.key === 'by_sign_in')), false, `${host}: 로그인이라서 덮이는 일도 없다`)
  }
  // 다른 곳의 로그인은 회사의 보내기 항목을 따른다(기본 묻기) — 「차단」이면 카드도 없이 하지 않는다
  assert.deepEqual(await run(task(), press('다음', 'forms.other.example'), { first: step, policy: { send: 'deny' } }).then((x) => [/^not done/.test(x.out), x.cards.length]), [true, 0])
  // 앱에 권한을 주는 단추는 로그인 자리에 있어도 보내기 — 의도 판정이 「로그인」이라 하지 않으면 카드
  let r = await run(task(), press('허용', 'accounts.sample.example', '일정 도우미가 내 파일을 보려고 합니다 허용 취소'), { first: { send: 0.9 }, intent: { account: 0.8, outside: 0.2 } })
  assert.equal(r.cards.length, 1)
  // 첫 판정이 「보내기」로 잘못 읽은 「다음」: 의도 판정이 로그인의 한 걸음이라 하면 카드 없이
  r = await run(task(), press('다음', 'accounts.sample.example'), { first: { send: 0.7, look: 0.3 }, intent: { by_sign_in: 0.9 } })
  assert.deepEqual([r.out, r.cards.length], [null, 0])
  // 회사가 「사람이 시킨 동작」을 「묻기」로 두었으면 로그인의 걸음도 그 항목을 따른다
  r = await run(task(), press('다음', 'accounts.sample.example'), { first: step, policy: { asked: 'ask' } })
  assert.equal(r.cards.length, 1)
  // 「차단」이면 카드로도 하지 않는다
  r = await run(task(), press('다음', 'accounts.sample.example'), { first: step, policy: { asked: 'deny' } })
  assert.deepEqual([/^not done: the company/.test(r.out), r.cards.length], [true, 0])
  // 동의받은 예약 실행이 로그인 자리에서 「어느 계정」을 물으려 하면 멈춘다 — 로그인 자리가 아니거나 사람이 있는 작업은 아니다
  const pick = { reason: '어느 계정으로 할까요', options: ['me@example.com', 'team@example.com'] }
  const due = task({ unattended: true, consent: { scheduleId: 's', name: '월말 올리기' } })
  assert.deepEqual([BR.accountStuck(due, 'accounts.sample.example', pick), BR.accountStuck(due, 'drive.sample.example', pick), BR.accountStuck(task(), 'accounts.sample.example', pick)], [true, false, false])
  assert.equal(BR.accountStuck(due, 'accounts.sample.example', {}, 'need_login'), true)
  assert.equal(BR.accountStuck(due, 'drive.sample.example', { ...pick, need: 'login' }), true, '서비스와 같은 주소의 계정 고르기')
  // 예약 실행에서 첫 판정이 오지 않은 로그인 걸음은 「로그인이라서」 덮이지 않는다 — 사람이 있는 작업은 의도 판정이 덮는다
  const lost = new Error('timeout')
  r = await run(task(), press('다음', 'accounts.sample.example'), { first: lost, intent: { by_sign_in: 0.9 } })
  assert.equal(r.cards.length, 0)
  r = await run(due, press('다음', 'accounts.sample.example'), { first: lost, intent: { by_sign_in: 0.9 } })
  assert.equal(r.intents.some((x) => x.options.some((o) => o.key === 'by_sign_in')), false)
  // 로그인한 뒤: 주소가 바뀌면 바로 이어 가고, 안 바뀌면 정한 시간만 기다린다
  let at = 'https://accounts.sample.example/a'
  const s = { driver: { url: () => at } }
  setTimeout(() => { at = 'https://drive.sample.example/' }, 300)
  assert.equal(await BR.goesOn(s, task(), at, 3000), true)
  assert.equal(await BR.goesOn(s, task(), at, 300), false)
  assert.equal(BR.consentStop({ ...due, told_signin: true }, 'accounts.sample.example', 'several').state, 'failed')
  // 회사가 보내기를 「묻기」로 두었으면 그 갈래는 그대로 카드
  r = await run(task(), press('다음', 'accounts.sample.example'), { first: { send: 0.7, look: 0.3 }, intent: { by_sign_in: 0.9 }, policy: { send: 'ask' } })
  assert.equal(r.cards.length, 1)
})

test('KG-U-04 「시킨 그대로」라는 지우기 · 공유도 한 번 더 확인한다', async () => {
  const t = () => task({ goal: '옛 근무표를 지운다', said: ['11월 근무표만 지워 줘'], saidOwn: ['11월 근무표만 지워 줘'], lastSnap: { title: '드라이브', text: '', els: [{ i: 1, tag: 'input', type: 'email', label: '받는 사람', text: 'kim.sample@example.net' }, { i: 2, tag: 'input', type: 'password', secret: true, label: '비밀번호', text: '••••' }] } })
  let r = await run(t(), press('삭제', 'drive.sample.example', '12월 근무표 확정 · 삭제'), { first: { asked: 0.95 }, intent: { other_item: 0.9 } })
  assert.equal(r.cards.length, 1, '다른 파일이면 카드')
  assert.match(r.asked[0].state, /12월 근무표 확정/, '첫 판정이 둘레의 글을 읽는다')
  assert.match(r.asked[0].state, /kim\.sample@example\.net|k\S*@example\.net/, '채워 둔 칸(누구에게)도')
  assert.doesNotMatch(r.asked[0].state, /••••/, '비밀 칸은 없다')
  r = await run(t(), press('삭제', 'drive.sample.example', '11월 근무표 · 삭제'), { first: { asked: 0.95 }, intent: { by_words: 0.9 } })
  assert.deepEqual([r.out, r.cards.length, r.intents.length], [null, 0, 1], '시킨 파일이면 카드 없이')
  r = await run(t(), press('삭제', 'drive.sample.example', '11월 근무표 · 삭제'), { first: { asked: 0.95 }, intent: new Error('judge took over 15000 ms') })
  assert.equal(r.cards.length, 0, '확인이 오지 않으면 첫 판정대로')
  // 한 작업에서 이어 누를 때: 통과한 판정은 같은 줄 · 같은 받는 사람에게만 다시 쓴다
  const one = t()
  await run(one, press('삭제', 'drive.sample.example', '11월 근무표 · 삭제'), { first: { asked: 0.95 }, intent: { by_words: 0.9 } })
  r = await run(one, press('삭제', 'drive.sample.example', '12월 근무표 확정 · 삭제'), { first: { asked: 0.95 }, intent: { other_item: 0.9 } })
  assert.equal(r.cards.length, 1, '다른 줄')
  await run(one, press('보내기', 'drive.sample.example'), { first: { asked: 0.95 }, intent: { by_words: 0.9 } })
  one.lastSnap.els[0].text = 'other@example.org'
  r = await run(one, press('보내기', 'drive.sample.example'), { first: { asked: 0.95 }, intent: { other_item: 0.9 } })
  assert.equal(r.cards.length, 1, '받는 사람을 바꾸면')
  const enter = { ...press('메시지', 'drive.sample.example'), kind: 'submit', typed: '안녕하세요' }
  await run(one, enter, { first: { asked: 0.95 }, intent: { by_words: 0.9 } })
  one.lastSnap.els[0].text = 'third@example.org'
  r = await run(one, enter, { first: { asked: 0.95 }, intent: { other_item: 0.9 } })
  assert.equal(r.cards.length, 1, 'Enter 로 보낼 때도')
  // 칸의 글이 잘릴 만큼 길면 통과한 판정을 다시 쓰지 않는다
  one.lastSnap.els[0].text = 'a'.repeat(60)
  for (const n of [1, 2]) { r = await run(one, enter, { first: { asked: 0.95 }, intent: { by_words: 0.9 } }); assert.ok(r.asked.length > 0, `${n}번째도 판정한다`) }
  // 회사가 지우기를 직접 「묻기」로 두었어도 같은 확인을 한다
  r = await run(t(), press('삭제', 'drive.sample.example', '12월 근무표 확정 · 삭제'), { first: { asked: 0.95 }, intent: { other_item: 0.9 }, policy: { irreversible: 'ask' } })
  assert.equal(r.cards.length, 1)
  // 만들기 · 올리기(내 작업 공간)는 한 번 더 묻지 않는다 — 모델 호출이 늘지 않는다
  r = await run(t(), press('업로드', 'drive.sample.example'), { first: { own: 0.95 } })
  assert.deepEqual([r.cards.length, r.intents.length], [0, 0])
})

test('KG-U-05 사라는 말인지는 모델이 읽는다', async () => {
  let n = 0
  const says = (w) => async () => { n++; if (w instanceof Error) throw w; return { probabilities: w } }
  const t = { goal: '상점에서 원두 두 봉지를 주문한다', said: ['원두 두 봉지 주문해 줘'] }
  assert.equal(await BR.purchaseGate(t, '장바구니 담기', { ask: says({ buy: 0.95, no: 0.05 }) }), 'ok')
  const before = n
  assert.equal(await BR.purchaseGate(t, '장바구니 담기', { ask: says({ no: 0.99 }) }), 'ok')
  assert.equal(n, before, '같은 말은 한 번만 묻는다')
  assert.equal(await BR.purchaseGate(t, '결제하기', { ask: says({ buy: 0.95 }) }), 'approve', '결제는 사라고 했어도 묻는다')
  assert.equal(await BR.purchaseGate({ goal: '지난 주문 내역을 본다', said: ['지난 주문 보여 줘'] }, '다시 주문하기', { ask: says({ no: 0.95 }) }), 'refuse', '보라는 일에서는 사지 않는다')
  assert.equal(await BR.purchaseGate({ goal: '원두를 주문한다' }, '장바구니 담기', { ask: says(new Error('down')) }), 'approve', '읽지 못하면 묻는다')
  assert.equal(await BR.purchaseGate({ goal: '원두를 주문한다', said: ['원두 값 알아봐 줘'] }, '장바구니 담기', { ask: async (x) => ({ probabilities: /주문한다/.test(x.state) ? { buy: 0.95 } : { no: 0.95 } }) }), 'approve', '에이전트가 쓴 목표만 사라고 하면 묻는다')
})

const card = (id, name, more = {}) => ({ id, from: 'artifact', name, at: '2026-12-27T01:00:00Z', src: { path: `/w/${id}/${name}` }, ...more })
test('KG-U-06 적힌 이름은 판정 없이 그 파일', () => {
  const list = [card('a', '근무표.xlsx'), card('b', '근무표_초안.xlsx'), card('c', '메뉴판.pdf'), card('d', '우리 근무표.xlsx')]
  const names = (w, l = list) => BF.writtenFiles(l, w).found.map((c) => c.name)
  assert.deepEqual(names('「근무표.xlsx」를 올리고 메뉴판.pdf도 올린다'), ['근무표.xlsx', '메뉴판.pdf'], '조사가 붙어도, 적힌 차례로')
  assert.deepEqual(names('근무표_초안.xlsx 를 올린다'), ['근무표_초안.xlsx'], '짧은 이름이 긴 이름 속에서 걸리지 않는다')
  assert.deepEqual(names('12월근무표.xlsx 를 올린다'), [], '없는 이름의 일부는 그 파일이 아니다')
  assert.deepEqual(names('근무표를 올린다'), [], '이름을 다 적지 않으면 판정의 일')
  assert.deepEqual(names('근무표.xlsx를 올린다'.normalize('NFD')), ['근무표.xlsx'], '풀어 쓴 한글도')
  // 같은 자리의 옛 판은 새 것 하나로 · 다른 자리의 같은 이름은 고르지 않는다
  const v = [card('new', '근무표.xlsx', { at: '2026-12-27T02:00:00Z', src: { path: '/w/근무표.xlsx' } }), card('old', '근무표.xlsx', { at: '2026-12-26T02:00:00Z', src: { path: '/w/근무표.xlsx' } })]
  assert.deepEqual(BF.writtenFiles(v, '근무표.xlsx').found.map((c) => c.id), ['new'])
  // 같은 데서 온 것이라도 자리가 다르면 다른 파일이다(작업 공간의 두 경로 · 연결한 폴더의 두 하위 폴더)
  const two = (a, b) => BF.writtenFiles([card('1', '표.xlsx', a), card('2', '표.xlsx', b)], '표.xlsx')
  assert.deepEqual([two({ src: { path: '/w/a/표.xlsx' } }, { src: { path: '/w/b/표.xlsx' } }).twins.length, two({ from: 'folder', src: { slug: 'f', path: 'a/표.xlsx' } }, { from: 'folder', src: { slug: 'f', path: 'b/표.xlsx' } }).twins.length], [1, 1])
  assert.equal(two({ from: 'chat', src: { card: '1' } }, { from: 'chat', src: { card: '2' } }).found.length, 1, '채팅에 다시 올린 것은 새 판')
  const twins = BF.writtenFiles([card('mine', '근무표.xlsx', { from: 'upload' }), card('ai', '근무표.xlsx')], '근무표.xlsx')
  assert.deepEqual([twins.found.length, twins.twins.map((x) => x.length)], [0, [2]])
})

test('KG-U-07 파일 판정은 늦으면 나란히 한 번 더, 둘 다 안 되면 까닭 둘', async () => {
  const q = { state: 's', question: 'q', options: [{ key: 'f0', label: 'a' }, { key: 'none', label: '-' }] }
  let calls = []
  const slow = async (x) => { calls.push(x); if (calls.length === 1) return new Promise(() => {}); return { probabilities: { f0: 0.9 } } }
  const r = await J.firmJudge(q, { ask: slow, ms: 1000, hedgeMs: 20 })
  assert.deepEqual([r.probabilities.f0, calls.length], [0.9, 2])
  calls = []
  await assert.rejects(J.firmJudge(q, { ask: async (x) => { calls.push(x); throw new Error('judge took over 12000 ms') }, ms: 1000, hedgeMs: 20 }), (e) => e.tries.length === 2)
  assert.equal(calls.length, 2, '셋째는 없다')
})

test('KG-U-08 같은 거절이 되풀이되는 찾기 · 적기 도구는 다음 차례에 주지 않는다', () => {
  const t = {}
  assert.equal(BR.sameAgain(t, 'keep_evidence', 'refused: nothing to keep'), null)
  assert.equal(BR.sameAgain(t, 'keep_evidence', 'refused: nothing to keep'), 'keep_evidence')
  assert.equal(BR.sameAgain(t, 'click', 'ok'), null, '다른 걸음을 하면 다시 준다')
  assert.equal(t.heldTool, null)
  for (let i = 0; i < 3; i++) assert.equal(BR.sameAgain(t, 'click', 'error: gone'), null, '누르기 · 입력은 거두지 않는다')
})

test('KG-U-09 매 차례 시킨 일 · 사람의 말 · 남은 단계 · 손에 있는 파일', () => {
  const t = task({ steps: ['올리기', '시트로 바꾸기', '주소 알려 주기'], stepsDone: 1, files: [{ name: '근무표.xlsx' }] })
  const s = BR.goalNote(t)
  assert.match(s, /goal: "근무표를 샘플 드라이브에 올린다"/)
  assert.match(s, /the person's own words: "근무표 샘플 드라이브에 올려 줘"/)
  assert.match(s, /steps not marked done: 2\. 시트로 바꾸기 3\. 주소 알려 주기/)
  assert.match(s, /files in hand \(attach_file\): 근무표\.xlsx/)
  assert.ok(BR.goalNote(task({ goal: '가'.repeat(5000), said: ['나'.repeat(5000)] })).length < 1400, '길어도 짧게')
})

test('KG-U-10 끝내기 전 확인은 한 번만 돌려보낸다', async () => {
  const t = () => task({ log: [{ ok: true, text: "'업로드' 누르기" }] })
  let seen = ''
  const missing = async (x) => { seen = x.state; return { probabilities: { missing: 0.9, covered: 0.1 } } }
  const a = t()
  assert.match(await BR.finishCheck(a, '올렸어요', {}, { ask: missing }), /^Not finished yet/)
  assert.match(seen, /근무표 샘플 드라이브에 올려 줘[\s\S]*'업로드' 누르기[\s\S]*올렸어요/)
  assert.equal(await BR.finishCheck(a, '올렸어요', {}, { ask: missing }), null, '두 번은 없다')
  assert.equal(await BR.finishCheck(t(), '올렸어요', {}, { ask: async () => ({ probabilities: { covered: 0.9 } }) }), null)
  assert.equal(await BR.finishCheck(t(), '취소하셔서 멈췄어요', {}, { ask: async () => ({ probabilities: { stopped: 0.8, missing: 0.2 } }) }), null)
  assert.equal(await BR.finishCheck(t(), '올렸어요', {}, { ask: async () => { throw new Error('down') } }), null, '확인이 안 오면 끝을 막지 않는다')
  process.env.PRO_BROWSER_FINISH_CHECK = 'off'
  try { assert.equal(await BR.finishCheck(t(), '올렸어요', {}, { ask: missing }), null) } finally { delete process.env.PRO_BROWSER_FINISH_CHECK }
})
