// 채팅 「그래」로 한 지우기 승인도 기억 — 작업 카드에 한 줄 · 거두기(openspec/changes/chat-approval-memory) — 단위, 모델 없이(가짜 앞단 모델 · 가짜 카드):
//   CAM-U-01 관문: 입력창으로 승인한 카드(「다음부터 묻지 않기」가 보인 내 항목 지우기)는 카드 누름처럼 그 사람의 기억을 남기고(via chat), 작업의
//            줄에 「채팅 「그래」로 승인」 — 기억을 남기지 못하면(열 없음) 「이 작업 안에서만」
//   CAM-U-02 보내기 · 계정 · 남의 것 · 결제: 「다음부터 묻지 않기」가 없어(입력창으로 답할 수 없는 카드) 기억도 줄도 없다
//   CAM-U-03 (DB) 기억 하나에 id · via, 거두기는 그 id 하나만(같은 사이트의 다른 줄은 남음 — 남은 줄 수 left) — 다른 사람의 id · 잘못된 id 는 0
//   CAM-U-04 앞단 계획: 묻기만 하는 단계라도 사람의 말이 그 단계를 시켰으면(asked_for) 남긴다 — #282 실제 모델 평가 PL-03
//   CAM-U-05 맥락 고르기 스킬의 질문: 누가 고를지 말하지 않고 「골라서 진행하자」는 말은 작업에 맡긴 것, 잃는 것이 가장 적은 보기 — #282 평가 CH-01
//   CAM-U-06 「지금 실행」에서 입력창으로 한 승인은 그 사람의 것만 — 예약의 동의(사람 없이 도는 실행)는 넓히지 않는다(allowScopes)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

process.env.SERVICE_ROLE_KEY ||= 'test-service-key'
process.env.ANON_KEY ||= 'test-anon-key'
const BR = await import('../lib/browser.js')
const BA = await import('../lib/browserAllows.js')
const TP = await import('../lib/turnPlan.js')
const CO = await import('../lib/carryOn.js')
const { config } = await import('../config.js')
const { q, pool } = await import('../lib/supa.js')
const up = await q('select 1').then(() => true, () => false)
const users = []
after(async () => {
  if (up && users.length) await q('delete from pro_profile where user_id = any($1)', [users])
  await pool.end()
})

const HOST = 'notes.localhost'
const page = { title: '노트 서비스 · 내 노트', text: '내 노트 노트 3개 주간 회의 메모 견적 비교(8월)' }
let n = 0
const task = () => ({ id: `t-${++n}`, byAgent: true, unattended: false, noChat: true, sites: [HOST], said: ['노트 서비스 노트 정리해 줘'], saidOwn: ['노트 서비스 노트 정리해 줘'],
  heard: [], answers: [], timeline: [], stats: {}, notes: [], lastSnap: page })
const press = (control) => ({ kind: 'press', control, host: HOST, url: `http://${HOST}/notes`, around: `${control} 견적 비교(8월)` })
// the fake front model: the action's class by its control; the intent question — none of theirs; 「다음부터 묻지 않기」 — own items unless sent,
// the account's or another's
const ask = async (x) => {
  const keys = x.options.map((o) => o.key)
  const c = /Control: "([^"]*)"/.exec(x.state)?.[1] || ''
  if (x.question.startsWith('Is this action within')) return { probabilities: Object.fromEntries(keys.map((k) => [k, k === 'outside' ? 0.9 : 0.1 / (keys.length - 1)])), via: 'test' }
  if (x.question.startsWith('Does this action delete')) return { probabilities: /비밀번호/.test(c) ? { account: 0.9, other: 0.1 } : /팀 노트/.test(c) ? { others: 0.9, other: 0.1 } : /공유|결제/.test(c) ? { other: 0.9, own_item: 0.1 } : { own_item: 0.92, other: 0.08 }, via: 'test' }
  return { probabilities: /결제/.test(c) ? { payment: 0.9, look: 0.1 } : /공유/.test(c) ? { send: 0.9, look: 0.1 } : { irreversible: 0.92, look: 0.08 }, via: 'test' }
}
// the fake card answered in words in the chat (lib/browser.js answerWaiting → the approve case): 「다음부터 묻지 않기」 kept as the card showed it
function chatCard(t, said = '그래') {
  const list = []
  return { list, approve: async (summary, o) => { list.push({ summary, remember: o?.remember || '' }); if (o?.remember) { t.rememberNow = true; t.rememberVia = { via: 'chat', said } } return 'the user approved: do it now' } }
}
const gate = (t, act, c, kept, keep = async (tk, e) => { kept.push(e); return { stored: true, id: 'mem-1' } }) => BR.effectGate(null, t, act, { ask, approve: c.approve, policy: {}, front: 'front-test', gate: '', allowsOf: async () => [], keepAllow: keep })

test('CAM-U-01 입력창으로 승인한 내 항목 지우기: 카드 누름처럼 기억(via chat) · 작업 카드의 줄 — 기억을 남기지 못하면 「이 작업 안에서만」', async () => {
  const t = task(); const c = chatCard(t); const kept = []
  assert.equal(await gate(t, press('삭제'), c, kept), null)
  assert.equal(c.list.length, 1)
  assert.equal(c.list[0].remember, `${HOST}의 내 항목 지우기는 다음부터 묻지 않기`)
  assert.equal(kept.length, 1)
  assert.equal(kept[0].via, 'chat')
  assert.match(kept[0].line, /notes\.localhost에서 「삭제」을\(를\) 누를까요\?/)
  assert.deepEqual(t.allowNotes.map((x) => ({ site: x.site, said: x.said, id: x.id })), [{ site: HOST, said: '그래', id: 'mem-1' }])
  assert.equal(t.rememberVia, null)
  // a press on the card (no chat): the memory as before — via card, no line
  const t2 = task(); const kept2 = []
  await gate(t2, press('삭제'), { approve: async (s, o) => { if (o?.remember) t2.rememberNow = true; return 'the user approved: do it now' } }, kept2)
  assert.equal(kept2[0].via, undefined)
  assert.equal(t2.allowNotes, undefined)
  // the memory could not be kept (no column, no profile): the line says this task only — nothing to take back
  const t3 = task(); const c3 = chatCard(t3, '응 지워')
  await gate(t3, press('삭제'), c3, [], async () => ({ stored: false, why: 'no_column' }))
  assert.deepEqual(t3.allowNotes.map((x) => ({ said: x.said, thisTask: x.thisTask, id: x.id })), [{ said: '응 지워', thisTask: true, id: undefined }])
})

test('CAM-U-02 보내기 · 계정 · 남의 것 · 결제: 「다음부터 묻지 않기」가 없어 기억도 줄도 없다(그 카드는 입력창으로 답할 수 없다)', async () => {
  for (const control of ['공유', '비밀번호 바꾸기 삭제', '팀 노트 삭제', '결제']) {
    const t = task(); const c = chatCard(t); const kept = []
    await gate(t, press(control), c, kept)
    assert.equal(c.list.length, 1, control)
    assert.equal(c.list[0].remember, '', control)
    assert.equal(kept.length, 0, control)
    assert.equal(t.allowNotes, undefined, control)
  }
})

test('CAM-U-03 기억 하나에 id · via — 거두기는 그 id 하나만(같은 사이트의 다른 줄은 남음), 다른 사람의 id · 잘못된 id 는 0', { skip: !up }, async () => {
  const a = crypto.randomUUID(), b = crypto.randomUUID()
  users.push(a, b)
  await q('insert into pro_profile(user_id) values ($1), ($2) on conflict do nothing', [a, b])
  const chat = await BA.remember(a, { host: `www.${HOST}`, line: '「삭제」을(를) 누를까요?', task: 'task-1', via: 'chat' })
  const card = await BA.remember(a, { host: HOST, line: '「delete 삭제」을(를) 누를까요?', task: 'task-2' })
  assert.equal(chat.stored, true); assert.match(chat.id, /^[0-9a-f-]{36}$/); assert.notEqual(chat.id, card.id)
  const l = await BA.list(a)
  assert.deepEqual(l.hosts[0].lines.map((x) => x.via || 'card').sort(), ['card', 'chat'])
  assert.deepEqual(await BA.revokeOne(b, chat.id), { removed: 0 }, '다른 사람의 id')
  assert.deepEqual(await BR.revokeAllowById(b, card.id), { removed: 0, notYours: true }, '다른 사람의 기억 — 거두지도, 「이미 거둬졌어요」로 표시하지도 않음')
  assert.deepEqual(await BA.revokeOne(a, 'not-an-id'), { removed: 0 })
  // (left: the card's line of the same host is still remembered — the task card says so, not 「다시 물어요」)
  assert.deepEqual(await BR.revokeAllowById(a, chat.id), { removed: 1, host: HOST, left: 1 })
  assert.deepEqual((await BA.linesFor(a, HOST)).map((x) => x.line), ['「delete 삭제」을(를) 누를까요?'], '다른 줄은 남는다')
  assert.deepEqual(await BA.revokeOne(a, chat.id), { removed: 0 }, '두 번은 없음')
  assert.deepEqual(await BA.revokeOne(a, card.id), { removed: 1, host: HOST, line: '「delete 삭제」을(를) 누를까요?', task: 'task-2', left: 0 })
  assert.deepEqual(await BR.revokeAllowById(a, card.id), { removed: 0 }, '이미 사라진 기억')
  // a memory under way in a task of this server: that line only is forgotten
  assert.equal(BR.forgetAllowLine(a, HOST, '없는 줄'), 0)
  assert.equal(config.tenantId.length > 0, true)
})

test('CAM-U-04 앞단 계획: 묻기만 하는 단계라도 사람의 말이 시킨 단계(asked_for)는 남긴다 — 시키지 않은 확인만 뺀다', () => {
  const p = TP.readPlan({ understood: '견적서 초안을 쓰고 확인받은 뒤 정하윤 님께 메일로 보내길 원하세요.', steps: [
    { text: '견적서 초안 작성', asks: false }, { text: '초안 확인 요청', asks: true, asked_for: true }, { text: '정하윤 님께 메일 발송', asks: false }] })
  assert.deepEqual(p.steps.map((s) => s.text), ['견적서 초안 작성', '초안 확인 요청', '정하윤 님께 메일 발송'])
  const q2 = TP.readPlan({ understood: 'x', steps: [{ text: '지울 노트북 선택 확인', asks: true, asked_for: false }, { text: '노트북 지우기', asks: false }] })
  assert.deepEqual(q2.steps.map((s) => s.text), ['노트북 지우기'])
  const sys = TP.frontMessages({ text: '그래' })[0].content
  assert.match(sys, /"asks": true\|false, "asked_for": true\|false/)
  assert.match(sys, /- asked_for: true when the person's message itself asks for this step/)
  assert.match(sys, /- asks: true for a step that only asks the person something or waits for them to confirm or choose; false for a step that does the work\./)
})

test('CAM-U-05 맥락 고르기 스킬: 누가 고를지 말하지 않은 「골라서 진행하자」는 작업에 맡긴 것 · 잃는 것이 가장 적은 보기 — 한영 같은 뜻', async () => {
  const pack = await CO.rulesOf()
  assert.match(pack.prompts.choose, /누가 고를지 말하지 않고 일을 이어 가라고 한 말/)
  assert.match(pack.prompts.choose, /잃는 것이 가장 적은 보기\(비어 있거나 쓰이지 않은 것, 내용이 없는 것\)/)
  assert.match(pack.prompts.choose, /사람이 직접 고르겠다고 분명히 했거나/)
  assert.match(pack.prompts['choose-en'], /without saying who picks/)
  assert.match(pack.prompts['choose-en'], /at the least loss/)
})

test('CAM-U-06 「지금 실행」(예약이 있는 작업)에서 채팅으로 한 승인은 그 사람의 것만 — 예약의 동의(사람 없이 도는 실행)는 넓히지 않는다, 카드 누름은 전처럼 둘 다', () => {
  const now = { scheduleRef: { scheduleId: 's-1', consentId: 'c-1' } }
  assert.deepEqual(BR.allowScopes(now, 'chat'), ['person'])
  assert.deepEqual(BR.allowScopes(now, 'card'), ['person', 'schedule'])
  assert.deepEqual(BR.allowScopes({}, 'chat'), ['person'])
  assert.deepEqual(BR.allowScopes({ consent: { scheduleId: 's-1' } }, 'card'), ['schedule'])
  assert.deepEqual(BR.allowScopes({ consent: { scheduleId: 's-1' } }, 'chat'), [], '동의받은 예약 실행의 카드는 입력창으로 답하지 않는다 — 와도 남기지 않음')
})
