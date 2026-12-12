// 할 일이 확인 · 계획에서 멈추지 않고 이어 가기(openspec/changes/carry-on-not-stall) — 단위, 모델 없이(가짜 판정):
//   CO-U-01 승인 카드를 입력창의 말로 답할 수 있는가: 결제가 될 수 있는 것 · 보관함 값 · 파일과 함께한 말은 아님 — 보기는 승인 · 거절 · 지시 · 대신 · 그 밖
//   CO-U-02 입력창의 말이 승인이 되는 기준: 승인 0.85 이상이고 거절보다 높을 때만, 거절도 같은 기준 — 그 밖은 예전 길(지시 · 그 밖)
//   CO-U-03 작업이 여럿일 때도 같은 보기(작업마다 승인 · 거절)와 같은 기준, 줄 선 카드의 첫 단추는 「이 말을 앞 작업의 답으로」
//   CO-U-04 맥락이 정한 고르기: 판정이 한 보기를 기준 이상 · ask 보다 높게 보면 그 보기, 아니면 묻기 — 판정이 늦거나 꺼져 있으면 묻기
//   CO-U-05 판정이 읽는 것: 작업 · 목표 · 사람의 말(오래된 것부터) · 원칙 · 질문 · 보기 — 따옴표 · 줄바꿈은 자료로만
//   CO-U-06 앞단 계획: 사람에게 묻기만 하는 단계(asks)는 계획에 넣지 않는다
//   CO-U-07 답 문구: 승인 · 거절 · 눌러야 하는 카드
//   CO-U-08 (DB) 이어 하기: 그 작업에 간 말(입력창의 답 · 승인 · 지시)은 「그 뒤에 쓴 말」이 아니다 — 다른 말은 그대로 막는다
//   CO-U-09 (DB) 이어 하기: 다른 턴이 돌고 있으면 버리지 않고, 그 턴이 끝난 뒤 한 번 더 본다
//   CO-U-10 사람이 시킨 작업의 승인 카드: 그 사람 자신의 항목 지우기로 읽힐 때만 입력창으로 답할 수 있다(결제 · 해지 · 남의 것 · 판정 없음은
//           누름만) — 입력창 승인은 그 작업 안에서만 덮고, 사람의 승인 기억은 남기지 않는다
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

process.env.SERVICE_ROLE_KEY ||= 'test-service-key'
process.env.ANON_KEY ||= 'test-anon-key'
const BQ = await import('../lib/browserQueue.js')
const CO = await import('../lib/carryOn.js')
const TP = await import('../lib/turnPlan.js')
const { q, pool } = await import('../lib/supa.js')
const turns = await import('../lib/turns.js')
await import('../lib/agent.js')
const AB = await import('../lib/agentBrowser.js')
const BR = await import('../lib/browser.js')
const up = await q('select 1').then(() => true, () => false)
const A = crypto.randomUUID()
const made = []
after(async () => {
  if (up && made.length) await q('delete from pro_threads where id = any($1)', [made])
  await pool.end()
})

const approval = (more = {}) => ({ taskId: 't1', title: '노트북 정리', waiting: true, seq: 3, question: '「제목 없는 노트북」 노트북을 영구적으로 삭제할까요?', options: ['승인', '취소'],
  approval: true, locked: true, typable: true, vault: false, ...more })
const keys = (opts) => opts.map((o) => o.key)

test('CO-U-01 입력창의 말로 답할 수 있는 승인 카드: 보기는 승인 · 거절 · 지시 · 대신 · 그 밖 — 결제가 될 수 있는 것 · 보관함 · 파일과 함께는 아님', () => {
  assert.deepEqual(keys(BQ.waitOptions(approval())), ['approve', 'decline', 'steer', 'replace', 'other'])
  // (a payment's approval, a login, a value of the vault: a press only — as before)
  assert.deepEqual(keys(BQ.waitOptions(approval({ typable: false }))), ['steer', 'replace', 'other'])
  assert.deepEqual(keys(BQ.waitOptions(approval({ vault: true }))), ['steer', 'replace', 'other'])
  assert.deepEqual(keys(BQ.waitOptions(approval(), { files: 1 })), ['steer', 'replace', 'other'])
  // (a pick-one question is as before)
  assert.deepEqual(keys(BQ.waitOptions({ ...approval({ approval: false, locked: false, typable: false }), options: ['가', '나'] })), ['o0', 'o1', 'answer', 'steer', 'replace', 'other'])
  // the judge reads that it is an approval card, with its question
  assert.match(BQ.waitState(approval(), '그래'), /작업이 사람에게 물은 것\(승인 카드\): 「제목 없는 노트북」 노트북을 영구적으로 삭제할까요\?/)
})

test('CO-U-02 승인은 0.85 이상이고 거절보다 높을 때만 — 거절도 같은 기준, 그 밖은 예전 길', () => {
  const w = approval()
  assert.equal(BQ.waitPick({ approve: 0.9, decline: 0.02, steer: 0.04, other: 0.04 }, w).pick, 'approve')
  assert.equal(BQ.waitPick({ approve: 0.02, decline: 0.9, steer: 0.04, other: 0.04 }, w).pick, 'decline')
  // under the bar: not an approval — steering words when those are at their bar, else something else
  assert.equal(BQ.waitPick({ approve: 0.8, decline: 0.05, steer: 0.1, other: 0.05 }, w).pick, 'other')
  assert.equal(BQ.waitPick({ approve: 0.2, decline: 0.0, steer: 0.75, other: 0.05 }, w).pick, 'steer')
  // never for a card that takes a press only
  for (const more of [{ typable: false }, { vault: true }]) assert.equal(BQ.waitPick({ approve: 0.99 }, approval(more)).pick, 'other', JSON.stringify(more))
  // an approval card is never answered as a pick-one question
  assert.equal(BQ.waitPick({ o0: 0.95 }, w).pick, 'other')
  assert.equal(BQ.APPROVE_BAR, 0.85)
})

test('CO-U-03 작업이 여럿일 때: 작업마다 승인 · 거절, 같은 기준 — 줄 선 카드의 첫 단추는 앞 작업의 답', () => {
  const list = [approval({ taskId: 'a', title: '노트북 정리' }), { taskId: 'b', title: '슬라이드 받기', waiting: false, locked: false }]
  assert.deepEqual(keys(BQ.tasksOptions(list)), ['t1approve', 't1decline', 't1steer', 't2steer', 'replace', 'other'])
  const r = BQ.tasksPick({ t1approve: 0.9, t1decline: 0.02, t2steer: 0.04, other: 0.04 }, list)
  assert.deepEqual([r.pick, r.task?.taskId], ['approve', 'a'])
  assert.equal(BQ.tasksPick({ t1approve: 0.7, t2steer: 0.1, other: 0.2 }, list).pick, 'other')
  assert.equal(BQ.queueDefault(BQ.waitPick({ approve: 0.6, other: 0.4 }, approval()).p), 'answer')
})

test('CO-U-04 맥락이 정한 고르기: 한 보기가 기준 이상이고 ask 보다 높으면 그 보기 — 아니면 · 늦으면 · 꺼져 있으면 묻는다', async () => {
  const opts = ['제목 없는 노트북 · 소스 0개', 'AX 컨설팅 해설 1 · 소스 3개']
  const base = { title: '노트북 정리', goal: '노트북을 하나 지워 자리를 만들고 새 노트북으로 슬라이드를 만든다', words: ['삭제할 노트북 선택하자'], question: '어느 노트북을 지울까요?', options: opts }
  const rules = { enabled: true, minPick: 0.7, timeoutMs: 100 }
  const asked = []
  const ask = (p) => async (x) => { asked.push(x); return { probabilities: p, via: 'scripted' } }
  let r = await CO.chooseByContext(base, { ask: ask({ o0: 0.84, o1: 0.06, ask: 0.1 }), rules })
  assert.deepEqual([r.index, r.label, r.p], [0, opts[0], 0.84])
  assert.deepEqual(keys(asked[0].options), ['o0', 'o1', 'ask'])
  assert.equal(asked[0].timeoutMs, 100)
  r = await CO.chooseByContext(base, { ask: ask({ o0: 0.6, o1: 0.1, ask: 0.3 }), rules })
  assert.equal(r.index, null)
  r = await CO.chooseByContext(base, { ask: ask({ o0: 0.45, o1: 0.05, ask: 0.5 }), rules })
  assert.equal(r.index, null)
  // a judgment that does not come: ask, as before
  r = await CO.chooseByContext(base, { ask: async () => { throw new Error('timeout') }, rules })
  assert.deepEqual([r.index, r.error], [null, 'timeout'])
  // off, one option, no question: not read
  const n = asked.length
  assert.equal((await CO.chooseByContext(base, { ask: ask({ o0: 1 }), rules: { ...rules, enabled: false } })).by, 'off')
  assert.equal((await CO.chooseByContext({ ...base, options: [opts[0]] }, { ask: ask({ o0: 1 }), rules })).index, null)
  assert.equal((await CO.chooseByContext({ ...base, question: '' }, { ask: ask({ o0: 1 }), rules })).index, null)
  assert.equal(asked.length, n)
  // the bundled skill pack is the default: its question and bar
  const pack = await CO.rulesOf()
  assert.equal(pack.rules.minPick, 0.7)
  assert.match(pack.prompts.choose, /사람이 이미 한 말 · 일의 목표 · 프로젝트 원칙이 그 답을 정했습니까/)
  assert.match(pack.prompts['choose-en'], /Did what the person already said/)
  assert.equal(CO.choseTold('가'), 'No card was shown: what the person said and the work already decide this question — "가". Go on with it, and say in your summary that you chose "가".')
})

test('CO-U-05 판정이 읽는 것: 작업 · 목표 · 사람의 말(오래된 것부터, 최근 몇 개) · 원칙 · 질문 · 보기 — 따옴표와 줄바꿈은 자료로만', () => {
  const st = CO.chooseState({ title: '노트북 정리', goal: '목표\n둘째 줄', words: ['처음 시킨 말', '「따옴표」 "안의" 말', '삭제할 노트북 선택하자'], plan: '오래된 노트북부터 정리한다', question: '어느 노트북을 지울까요?', options: ['가', '나'] })
  for (const s of ['작업: 노트북 정리', '작업의 목표(자료): 목표 둘째 줄', '1. 처음 시킨 말', '2. 따옴표 안의 말', '3. 삭제할 노트북 선택하자', '프로젝트 원칙(자료): 오래된 노트북부터 정리한다', '작업이 물으려는 질문: 어느 노트북을 지울까요?', '1) 가', '2) 나']) assert.ok(st.includes(s), s)
  const many = CO.chooseState({ words: Array.from({ length: 12 }, (_, i) => `말 ${i}`), question: 'q', options: ['a', 'b'] }, { maxWords: 3, textChars: 100, planChars: 100 })
  assert.ok(many.includes('1. 말 9') && many.includes('3. 말 11') && !many.includes('말 8'))
})

test('CO-U-06 앞단 계획: 사람에게 묻기만 하는 단계(asks)는 계획에 넣지 않는다 — 계획의 모양은 그대로', () => {
  const p = TP.readPlan({ understood: '한도로 멈춘 NotebookLM 작업을 이어서 지울 노트북을 정리하고 새 노트북으로 만들길 원하세요.', steps: [
    { text: '지울 노트북 선택 확인', asks: true }, { text: '노트북 삭제하고 새 노트북 만들기', asks: false }, { text: '소스 넣고 슬라이드 · 팟캐스트 만들기' }], tier: 'standard', certainty: 'sure' })
  assert.deepEqual(p.steps, [{ id: 'p1', text: '노트북 삭제하고 새 노트북 만들기' }, { id: 'p2', text: '소스 넣고 슬라이드 · 팟캐스트 만들기' }])
  // (steps as plain words, as before)
  assert.deepEqual(TP.readPlan({ understood: 'x', steps: ['가', '나'] }).steps.map((s) => s.text), ['가', '나'])
  // (every step only asks: no steps — the card shows what was understood)
  assert.deepEqual(TP.readPlan({ understood: 'x', steps: [{ text: '확인', asks: true }] }).steps, [])
  const sys = TP.frontMessages({ text: '그래' })[0].content
  assert.match(sys, /"steps": \[\{"text": "<step>", "asks": true\|false\}/)
  assert.match(sys, /- asks: true for a step that only asks the person something or waits for them to confirm or choose, when their message did not ask to be asked/)
})

test('CO-U-07 답 문구: 승인 · 거절 · 눌러야 하는 카드', () => {
  assert.equal(BQ.approvedText('노트북 정리'), "'노트북 정리' 작업의 승인 카드에 「승인」으로 답했어요. 이어서 해요.")
  assert.equal(BQ.declinedText('노트북 정리'), "'노트북 정리' 작업의 승인 카드에 「취소」로 답했어요. 하지 않아요.")
  assert.equal(BQ.heldText('플러스 구독'), "'플러스 구독' 작업에 전했어요. 이 작업은 카드에서 누르는 답을 기다리고 있어요 — 작업 카드에서 눌러 주세요.")
})

// ---------- 이어 하기(에이전트가 시작한 작업이 끝난 뒤) ----------
async function room() {
  const [t] = await q(`insert into pro_threads(user_id, kind, title) values ($1,'project','노트북 정리') returning id`, [A])
  made.push(t.id)
  return t.id
}
const userMsg = async (tid, content) => (await q(`insert into pro_messages(thread_id, role, kind, content) values ($1,'user','text',$2) returning id`, [tid, JSON.stringify(content)]))[0].id
const deps = (ran) => ({ runTurn: (a) => { ran.push(a); return Promise.resolve(null) }, sessionOf: async (id) => ({ user: { id }, session: { access_token: 'fresh' } }), asUser: (id, fn) => fn() })
const rec = (tid, msgId, more = {}) => ({ id: crypto.randomUUID(), userId: A, user: { id: A, email: 'a@example.test', name: '시험' }, threadId: tid, conv: `conv-co-${A}`, attended: true,
  turn: { finished: true, stopped: false }, msgId, delivered: false, goal: '노트북 정리', steps: ['노트북 지우기', '새 노트북 만들기'], result: { state: 'done', summary: '', notes: [] }, ...more })

test('CO-U-08 이어 하기: 그 작업에 간 말(입력창의 답 · 승인 · 지시)은 「그 뒤에 쓴 말」이 아니다 — 다른 말은 그대로 막는다', { skip: !up }, async () => {
  const tid = await room()
  const ran = []
  const r1 = rec(tid, await userMsg(tid, { text: '노트북엘엠에서 슬라이드 만들어 줘' }))
  await userMsg(tid, { text: '그래', toTask: r1.id })
  assert.equal((await AB.handback(r1, deps(ran))).started, true)
  assert.equal(ran.length, 1)
  // words for another task, or words of their own: still 「wrote since」
  const r2 = rec(tid, await userMsg(tid, { text: '노트북엘엠에서 오디오도 만들어 줘' }))
  await userMsg(tid, { text: '그래', toTask: crypto.randomUUID() })
  assert.deepEqual(await AB.handback(r2, deps(ran)), { started: false, why: 'wrote' })
  const r3 = rec(tid, await userMsg(tid, { text: '노트북엘엠에서 퀴즈도 만들어 줘' }))
  await userMsg(tid, { text: '오늘 회의 몇 시지?' })
  assert.deepEqual(await AB.handback(r3, deps(ran)), { started: false, why: 'wrote' })
  assert.equal(ran.length, 1)
})

test('CO-U-09 이어 하기: 다른 턴이 돌고 있으면 버리지 않고, 그 턴이 끝난 뒤 한 번 더 본다 — 그 사이 사람이 쓴 말이 있으면 하지 않는다', { skip: !up }, async () => {
  const tid = await room()
  const ran = []
  const r1 = rec(tid, await userMsg(tid, { text: '노트북엘엠에서 슬라이드 만들어 줘' }))
  const t = turns.enqueue({ userId: A, threadId: tid, conv: 'conv-busy' })
  Object.assign(t, { started: true })
  const out = await AB.handback(r1, deps(ran))
  assert.deepEqual([out.started, out.why, !!out.later], [false, 'busy', true])
  assert.equal(ran.length, 0)
  t.finish()
  assert.equal((await out.later).started, true)
  assert.equal(ran.length, 1)
  // a turn of the person's own words meanwhile: not handed back after it
  const r2 = rec(tid, await userMsg(tid, { text: '노트북엘엠에서 오디오도 만들어 줘' }))
  const t2 = turns.enqueue({ userId: A, threadId: tid, conv: 'conv-busy-2' })
  Object.assign(t2, { started: true })
  const out2 = await AB.handback(r2, deps(ran))
  await userMsg(tid, { text: '잠깐, 오디오는 영어로' })
  t2.finish()
  assert.deepEqual(await out2.later, { started: false, why: 'wrote' })
  // the most it waits: busyMs, then the same checks once more (a turn still under way: not handed back)
  const r3 = rec(tid, await userMsg(tid, { text: '노트북엘엠에서 퀴즈도 만들어 줘' }))
  const t3 = turns.enqueue({ userId: A, threadId: tid, conv: 'conv-busy-3' })
  Object.assign(t3, { started: true })
  const out3 = await AB.handback(r3, { ...deps(ran), busyMs: 200 })
  assert.deepEqual(await out3.later, { started: false, why: 'busy' })
  t3.finish()
  assert.equal(ran.length, 1)
})

test('CO-U-10 사람이 시킨 작업의 승인 카드: 그 사람 자신의 항목 지우기로 읽힐 때만 입력창으로 답할 수 있다 — 결제 · 해지 · 남의 것 · 판정 없음 · 앞단 모델 없음은 누름만', async () => {
  const task = { id: 't', stats: {}, notes: [], lastSnap: { title: '노트북', text: '노트북 목록' }, trail: [] }
  const asked = []
  const ask = (p) => async (x) => { asked.push(x); return { probabilities: p, via: 'scripted', pick: Object.entries(p).sort((a, b) => b[1] - a[1])[0][0] } }
  assert.equal(await BR.approvalTypable(task, '「제목 없는 노트북」 노트북을 영구적으로 삭제할까요?', 'notes.example', { ask: ask({ own_item: 0.92, account: 0.02, others: 0.02, other: 0.04 }), front: 'front-model' }), true)
  assert.equal(asked[0].question, BR.OWN_REMOVAL_QUESTION)
  assert.match(asked[0].state, /「제목 없는 노트북」 노트북을 영구적으로 삭제할까요\?/)
  for (const [what, p] of [['노트북 플러스(월 9,900원)를 결제할까요?', { other: 0.9, account: 0.05, others: 0.02, own_item: 0.03 }], ['플러스 구독을 해지할까요?', { account: 0.9, other: 0.05, others: 0.02, own_item: 0.03 }],
    ['공유 노트북 「팀 회의」를 삭제할까요?', { others: 0.85, own_item: 0.1, account: 0.02, other: 0.03 }]]) {
    assert.equal(await BR.approvalTypable(task, what, 'notes.example', { ask: ask(p), front: 'front-model' }), false, what)
  }
  assert.equal(await BR.approvalTypable(task, '삭제할까요?', 'notes.example', { ask: async () => { throw new Error('timeout') }, front: 'front-model' }), false, '판정이 없으면 닫힌 쪽')
  assert.equal(await BR.approvalTypable(task, '삭제할까요?', 'notes.example', { front: '' }), false, '앞단 모델이 없으면 묻지 않고 닫힌 쪽')
  assert.equal(await BR.approvalTypable(task, '', 'notes.example', { ask: ask({ own_item: 1 }), front: 'front-model' }), false)
  assert.equal(task.judging, 0)
  // an approval answered in words: the task's own line only (no remembered approval of the person's)
  BR.rememberInTask(task, { host: 'notes.example', line: 'notes.example에서 「삭제」을(를) 누를까요?' })
  assert.deepEqual(task.allows.map((x) => [x.site, x.line]), [['notes.example', 'notes.example에서 「삭제」을(를) 누를까요?']])
})
