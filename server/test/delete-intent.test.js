// 지우기는 처음 한 번만 묻는다 — 의도가 분명하거나 같은 범위를 한 번 승인했으면 가드레일이 막지 않는다(예약 실행 포함)
// (change delete-intent-approve-once, 2026-12-10 D-1210-01; spec agent-browser 「되돌릴 수 없는 일은 처음 한 번만 묻는다」 · scheduled-login-consent).
// 대역: 판정(첫 판정 · 의도 판정)은 이 파일의 가짜 앞단 모델이, 승인 카드는 가짜 카드가 한다. 사이트 · 사람은 지어낸 것(노트 서비스 · 윤가람).
//   DIA-U-01 처음 · 02 의도 분명 · 03 범주 · 04 같은 작업의 다음 항목 · 05 범위 · 06 거둔 뒤 · 지문 바뀐 뒤 · 07 확인 창 이중 카드 · 08 결제 · 계정 · 남의 것
//   09 차단 · 10 모델 approve · 11 예약의 할 일 · 12 동의 실행의 보내기 · 결제 · 14 · 15 예전 예약 · 16 회사가 직접 정한 「묻기」 · 17 사람 기억 목록
//   18 앞단 모델 없음 · 19 다른 갈래 차단 · DIA-I-01 예약 실행 → 첫 카드 승인 → 같은 실행 · 다음 달 실행은 묻지 않음
import test from 'node:test'
import assert from 'node:assert/strict'
import * as BR from '../lib/browser.js'
import * as SL from '../lib/scheduleLogins.js'
import * as BA from '../lib/browserAllows.js'
import { config } from '../config.js'

const HOST = 'notes.localhost'
const OLD = '견적 비교(8월) 2026-08-20 오래된 노트'
const NEW = '주간 회의 메모 2026-12-07'
const DIALOG = '「견적 비교(8월)」 노트를 영구적으로 삭제할까요? 취소 삭제'
const page = { title: '노트 서비스 · 내 노트', text: '내 노트 노트 3개 주간 회의 메모 설비 점검 정리(9월) 오래된 노트 견적 비교(8월) 오래된 노트' }
const press = (control, around) => ({ kind: 'press', control, host: HOST, url: `http://${HOST}/notes`, around })
let n = 0
const chat = (more = {}) => ({ id: `t-${++n}`, byAgent: true, unattended: false, sites: [HOST], said: ['노트 서비스 내 노트 목록 정리해 줘'], saidOwn: ['노트 서비스 내 노트 목록 정리해 줘'],
  heard: [], answers: [], timeline: [], stats: {}, notes: [], lastSnap: page, ...more })
const consented = (more = {}) => chat({ unattended: true, said: [], saidOwn: [], consent: { consentId: 'c-1', scheduleId: 's-1', name: '노트 정리', sites: [HOST], signIns: [], approvalMs: 60_000 }, ...more })
// the fake front model: the first judgment by the control's name; the intent question by the test's own rule (weights on the offered keys only)
function judge(intent = () => ({ outside: 0.9 })) {
  const calls = []
  const ask = async (x) => {
    const keys = x.options.map((o) => o.key)
    calls.push({ question: x.question, keys, state: x.state })
    if (x.question.startsWith('Is this action within')) { const w = intent(keys, x.state); return { probabilities: Object.fromEntries(keys.map((k) => [k, w[k] || 0])), via: 'test' } }
    const c = /Control: "([^"]*)"/.exec(x.state)?.[1] || ''
    // (「다음부터 묻지 않기」: does it delete one of the person's own items? — the account's and other people's are not)
    if (x.question.startsWith('Does this action delete')) return { probabilities: /비밀번호|해지/.test(c) ? { account: 0.9, other: 0.1 } : /팀 노트/.test(c) ? { others: 0.9, other: 0.1 } : { own_item: 0.92, other: 0.08 }, via: 'test' }
    return { probabilities: /결제/.test(c) ? { payment: 0.9, look: 0.1 } : /공유/.test(c) ? { send: 0.9, look: 0.1 } : /삭제|비밀번호|해지/.test(c) ? { irreversible: 0.92, look: 0.08 } : { look: 0.92, own: 0.08 }, via: 'test' }
  }
  return { calls, ask, intents: () => calls.filter((c) => c.question.startsWith('Is this action within')) }
}
// the fake card: approves (or declines), and keeps 「다음부터 묻지 않기」 on (or turns it off) when the card offered it
function cardsFor(task, { answer = 'yes', remember = true } = {}) {
  const list = []
  return { list, approve: async (summary, o) => { list.push({ summary, remember: o?.remember || '' }); if (o?.remember && remember) task.rememberNow = true; return answer === 'yes' ? 'the user approved: do it now' : 'the user declined: do not do it; finish and say it was not done' } }
}
const gate = (task, act, { j, c, policy = {}, front = 'front-test', allows = [], kept = [] }) => BR.effectGate(null, task, act, { ask: j.ask, approve: c.approve, policy, front, gate: '',
  allowsOf: async () => allows, keepAllow: async (t, e) => { kept.push({ scope: t.consent ? 'schedule' : 'person', ...e }); return true } })
// what a reasonable model answers: the confirm of what was just approved; a remembered approval; the schedule's work or the person's words that
// name old notes — an old note is covered, a recent one is another item; else none of theirs
const sensible = (keys, state) => {
  const target = /^Target — [^:]*: "([^"]*)"/m.exec(state)?.[1] || ''
  const old = /오래된 노트|견적 비교/.test(target)
  if (keys.includes('confirm') && /영구적으로 삭제할까요/.test(target)) return { confirm: 0.93, outside: 0.02 }
  if (keys.includes('by_approval')) return { by_approval: 0.9, outside: 0.03 }
  if (keys.includes('by_schedule') && /지운다/.test(state)) return old ? { by_schedule: 0.9, outside: 0.03 } : { other_item: 0.85, outside: 0.05 }
  if (keys.includes('by_words') && /지워/.test(state)) return old ? { by_words: 0.9, outside: 0.03 } : { other_item: 0.85, outside: 0.05 }
  return { outside: 0.9 }
}

test('DIA-U-01 처음 하는 지우기는 묻는다 — 카드에 「<사이트>의 내 항목 지우기는 다음부터 묻지 않기」', async () => {
  const task = chat(); const j = judge(sensible); const c = cardsFor(task, { remember: false })
  assert.equal(await gate(task, press('삭제 · 견적 비교(8월)', OLD), { j, c }), null)
  assert.equal(c.list.length, 1)
  assert.match(c.list[0].summary, /notes\.localhost에서 「삭제 · 견적 비교\(8월\)」을\(를\) 누를까요\?/)
  assert.equal(c.list[0].remember, 'notes.localhost의 내 항목 지우기는 다음부터 묻지 않기')
  assert.ok(j.intents()[0].keys.includes('by_words'), '사람의 말은 근거로 제시된다(지우기를 말하지 않았을 뿐)')
})

test('DIA-U-02 의도가 분명하면 묻지 않는다 — 「…지워 줘」', async () => {
  const task = chat({ said: ['노트 서비스에서 견적 비교(8월) 노트 지워 줘'], saidOwn: ['노트 서비스에서 견적 비교(8월) 노트 지워 줘'] })
  const j = judge(sensible); const c = cardsFor(task)
  assert.equal(await gate(task, press('삭제 · 견적 비교(8월)', OLD), { j, c }), null)
  assert.equal(c.list.length, 0)
  assert.equal(task.stats.effects.at(-1).by, 'words')
})

test('DIA-U-03 범주로 말한 지우기: 오래된 노트는 덮고, 3일 된 노트는 다른 항목이라 카드 — 판단은 모델', async () => {
  const words = ['노트 서비스에서 2개월 넘은 노트 지워 줘']
  const task = chat({ said: words, saidOwn: words }); const j = judge(sensible); const c = cardsFor(task, { answer: 'no' })
  assert.equal(await gate(task, press('삭제 · 견적 비교(8월)', OLD), { j, c }), null)
  assert.match(await gate(task, press('삭제 · 주간 회의 메모', NEW), { j, c }), /^not done: the user declined/)
  assert.equal(c.list.length, 1)
  assert.match(c.list[0].summary, /다른 항목을 대상으로 하는 동작이라/)
  const lbl = BR.INTENT_OPTIONS.find((o) => o.key === 'by_words').label
  assert.match(lbl, /the kind of thing it is/)
  assert.match(BR.INTENT_OPTIONS.find((o) => o.key === 'other_item').label, /not of the kind they name/)
})

test('DIA-U-04 한 번 승인(「다음부터 묻지 않기」 켬) 뒤 같은 작업의 다음 노트는 묻지 않는다 — 끄면 다시 묻는다', async () => {
  const task = chat(); const j = judge(sensible); const c = cardsFor(task); const kept = []
  assert.equal(await gate(task, press('삭제 · 견적 비교(8월)', OLD), { j, c, kept }), null)
  assert.equal(kept.length, 1); assert.equal(kept[0].scope, 'person'); assert.equal(kept[0].site, HOST)
  assert.equal(await gate(task, press('삭제 · 설비 점검 정리(9월)', '설비 점검 정리(9월) 오래된 노트'), { j, c, kept }), null)
  assert.equal(c.list.length, 1, '두 번째 노트는 카드 없이')
  assert.equal(task.stats.effects.at(-1).by, 'approval')
  const k = j.intents().at(-1).keys
  assert.ok(k.includes('by_approval') && k.includes('others') && !k.includes('other_item'), `승인 기억 · 남의 것 보기, 다른 항목은 없다: ${k}`)
  assert.match(j.intents().at(-1).state, /Removals they approved on a card for this site[^\n]*notes\.localhost — notes\.localhost에서 「삭제 · 견적 비교\(8월\)」/)
  // off
  const t2 = chat(); const c2 = cardsFor(t2, { remember: false }); const kept2 = []
  await gate(t2, press('삭제 · 견적 비교(8월)', OLD), { j, c: c2, kept: kept2 })
  await gate(t2, press('삭제 · 설비 점검 정리(9월)', '설비 점검 정리(9월) 오래된 노트'), { j, c: c2, kept: kept2 })
  assert.equal(c2.list.length, 2); assert.equal(kept2.length, 0)
})

test('DIA-U-05 범위: 저장된 기억은 그 호스트만 — 채팅 작업은 사람, 동의 실행은 예약에 남긴다', async () => {
  const lines = [{ site: HOST, line: 'notes.localhost에서 「삭제 · 견적 비교(8월)」을(를) 누를까요?', at: '2026-12-10T00:00:00Z' }, { site: 'drive.example', line: '다른 사이트', at: '2026-12-10T00:00:00Z' }]
  assert.deepEqual(BR.allowsHere({}, HOST, lines), ['notes.localhost — notes.localhost에서 「삭제 · 견적 비교(8월)」을(를) 누를까요?'])
  assert.deepEqual(BR.allowsHere({}, 'drive.example', lines.slice(0, 1)), [])
  // a stored line covers the next day's task of the same person on the same host
  const task = chat(); const j = judge(sensible); const c = cardsFor(task)
  assert.equal(await gate(task, press('삭제 · 견적 비교(8월)', OLD), { j, c, allows: lines.slice(0, 1) }), null)
  assert.equal(c.list.length, 0)
  // a consented run's approval is kept for its schedule
  const ct = consented(); const kept = []
  await gate(ct, press('삭제 · 견적 비교(8월)', OLD), { j, c: cardsFor(ct), kept })
  assert.equal(kept[0].scope, 'schedule')
})

test('DIA-U-06 거둔 뒤 · 지문이 바뀐 뒤 · 만료: 예약 기억은 쓰지 않는다(그 동의일 때만)', async () => {
  const s = { id: 's-1', user_id: 'u-1', name: '노트 정리', prompt: '노트 서비스에서 2개월이 넘은 노트를 정리한다', params: {}, state: {} }
  const login = { id: 'c-1', status: 'granted', until: '2099-01-01T00:00:00Z', fp: SL.fingerprint(s), allow: [{ site: HOST, line: '삭제', at: '2026-12-10T00:00:00Z' }] }
  const at = (l, extra = {}) => SL.allowLines('u-1', { scheduleId: 's-1', consentId: 'c-1', ...extra }, HOST, { schedule: { ...s, state: { login: l } } })
  assert.equal((await at(login)).length, 1)
  assert.deepEqual(await at({ ...login, status: 'revoked' }), [])
  assert.deepEqual(await at({ ...login, until: '2020-01-01T00:00:00Z' }), [])
  assert.deepEqual(await at({ ...login, fp: 'other' }), [])
  assert.deepEqual(await at(login, { consentId: 'c-2' }), [], '새 동의(다른 id)에는 기억이 없다')
  assert.deepEqual(await at({ ...login, allow: undefined }), [])
})

test('DIA-U-07 동의받은 실행에서 승인한 「삭제」의 확인 창은 카드를 다시 띄우지 않는다(고치기 전: 둘째 카드)', async () => {
  const task = consented(); const j = judge(sensible); const c = cardsFor(task, { remember: false })
  assert.equal(await gate(task, press('삭제 · 견적 비교(8월)', OLD), { j, c }), null)
  assert.equal(await gate(task, press('삭제', DIALOG), { j, c }), null)
  assert.equal(c.list.length, 1, '노트 하나에 카드 하나')
  assert.equal(task.stats.effects.at(-1).by, 'confirm')
  // the floor marks no class as the company's own 「묻기」
  const f = BR.consentFloor({ irreversible: 'auto' })
  assert.equal(f.irreversible, 'ask'); assert.equal(f.explicit.size, 0)
  assert.deepEqual([...BR.consentFloor({ irreversible: 'ask' }).explicit], ['irreversible'], '회사가 직접 정한 「묻기」는 남는다')
})

test('DIA-U-08 결제 · 계정 · 남의 것은 기억으로 덮지 않고, 그 카드에는 「다음부터 묻지 않기」가 없다', async () => {
  const lines = [{ site: HOST, line: 'notes.localhost에서 「삭제」을(를) 누를까요?' }]
  const j = judge((keys, state) => (/비밀번호/.test(state) ? { account: 0.9, outside: 0.05 } : /함께 쓰는/.test(state) ? { others: 0.8, by_approval: 0.15 } : sensible(keys, state)))
  for (const [ctl, around] of [['결제', '요금제 결제'], ['비밀번호 변경 삭제', '계정 설정'], ['삭제 · 팀 노트', '팀 노트 함께 쓰는 노트']]) {
    const task = chat(); const c = cardsFor(task)
    await gate(task, press(ctl, around), { j, c, allows: lines })
    assert.equal(c.list.length, 1, ctl)
    assert.equal(c.list[0].remember, '', `${ctl}: 「다음부터 묻지 않기」 없음`)
  }
  assert.ok(!j.calls.some((x) => /결제/.test(x.state) && x.question.startsWith('Is this action within')), '결제는 의도 판정 없이')
})

test('DIA-U-09 회사가 지우기를 「차단」했으면 기억 · 말이 있어도 하지 않는다', async () => {
  const words = ['노트 서비스에서 견적 비교(8월) 노트 지워 줘']
  const task = chat({ said: words, saidOwn: words }); const c = cardsFor(task)
  const out = await gate(task, press('삭제 · 견적 비교(8월)', OLD), { j: judge(sensible), c, policy: { irreversible: 'deny' }, allows: [{ site: HOST, line: '삭제' }] })
  assert.match(out, /^not done: the company's policy/)
  assert.equal(c.list.length, 0)
})

test('DIA-U-10 에이전트가 시작한 작업에서 모델이 부른 approve 는 카드를 띄우지 않는다 — 사람이 시작한 작업은 그대로', () => {
  assert.equal(BR.ownApprove({ byAgent: true }, 'approve'), BR.BY_GATE)
  assert.match(BR.BY_GATE, /^no card: in this task the server itself checks every action/)
  assert.equal(BR.ownApprove({ byAgent: false }, 'approve'), null)
  assert.equal(BR.ownApprove({ byAgent: true }, 'click'), null)
})

test('DIA-U-11 동의받은 실행: 예약의 할 일이 시키는 오래된 노트 지우기는 카드 없이, 3일 된 노트는 카드', async () => {
  const task = consented({ scheduleWork: '노트 서비스에서 2개월이 넘은 노트를 찾아 내려받아 백업한 뒤 지운다' }); const j = judge(sensible); const c = cardsFor(task, { answer: 'no' })
  assert.equal(await gate(task, press('삭제 · 견적 비교(8월)', OLD), { j, c }), null)
  assert.equal(task.stats.effects.at(-1).by, 'schedule')
  const k = j.intents()[0].keys
  assert.ok(k.includes('by_schedule') && !k.includes('by_words') && !k.includes('by_rule'), `동의 실행의 근거는 할 일 · 기억 · 확인뿐: ${k}`)
  assert.match(j.intents()[0].state, /The work of their schedule, as shown to them when they let it run[^\n]*지운다/)
  assert.match(await gate(task, press('삭제 · 주간 회의 메모', NEW), { j, c }), /^not done/)
  assert.equal(c.list.length, 1)
})

test('DIA-U-12 동의받은 실행의 보내기 · 결제는 의도 판정 없이 카드, 「다음부터 묻지 않기」 없음', async () => {
  for (const ctl of ['공유', '결제']) {
    const task = consented({ scheduleWork: '노트를 팀에 공유하고 결제한다' }); const j = judge(sensible); const c = cardsFor(task)
    await gate(task, press(ctl, ctl), { j, c, allows: [{ site: HOST, line: 'x' }] })
    assert.equal(c.list.length, 1, ctl); assert.equal(c.list[0].remember, ''); assert.equal(j.intents().length, 0, ctl)
  }
  assert.equal(BR.consentCovers({ pick: 'irreversible', p: 0.9, probabilities: { irreversible: 0.9, send: 0.1 } }), true)
  assert.equal(BR.consentCovers({ pick: 'irreversible', p: 0.8, probabilities: { irreversible: 0.8, send: 0.2 } }), false)
})

test('DIA-U-14 · 15 동의 없는 예전 예약: 같은 할 일에 한 번만 묻고, 판정이 오지 않으면 표시를 되돌려 다음 실행에 다시', async () => {
  const s = { id: 's-old', user_id: 'u-1', name: '노트 백업 정리', prompt: '노트 서비스에서 2개월이 넘은 노트를 백업한 뒤 지운다', params: {}, state: {} }
  const sql = []
  const query = async (text, args) => { sql.push(text.trim().split(/\s+/).slice(0, 2).join(' ')); return text.includes('loginChecked') && text.startsWith('update') && !text.includes("state - 'loginChecked'") ? [{ id: s.id }] : [] }
  const asked = []
  const r = await SL.askLater(s, { query, at: { threadId: 'th-1', own: null }, after: async (x) => { asked.push(x); return { asked: true } } })
  assert.equal(r.asked, true); assert.equal(asked.length, 1); assert.equal(asked[0].threadId, 'th-1')
  // the same work again: no second card (the mark holds the work's fingerprint)
  assert.equal((await SL.askLater({ ...s, state: { loginChecked: SL.fingerprint(s) } }, { query, after: async () => { throw new Error('asked twice') } })).asked, false)
  // a consent there already: never
  assert.equal((await SL.askLater({ ...s, state: { login: { id: 'c', status: 'declined' } } }, { query })).asked, false)
  // the judgment did not come: the mark is taken back
  sql.length = 0
  await SL.askLater(s, { query, at: { threadId: 'th-1', own: null }, after: async () => ({ asked: false, why: 'not needed', via: 'error' }) })
  assert.ok(sql.some((x) => x === 'update pro_schedules') && sql.length === 2, `mark, then taken back: ${sql}`)
  // the card of the reason it only read: the way to allow it (ko/en)
  const AB = await import('../lib/agentBrowser.js')
  assert.match(AB.readOnlyHowOf(SL.WHY.none), /설정 › 예약된 작업 › 이 예약 › 「내 계정 로그인 허락하기」/)
  assert.equal(AB.readOnlyHowOf(SL.WHY.offSite), '')
})

test('DIA-U-16 회사가 지우기를 직접 「묻기」로 정했으면: 말로는 덮지 않고(처음 한 번 묻기), 승인 기억은 덮는다 — 사용자가 고른 안 A', async () => {
  const words = ['노트 서비스에서 2개월 넘은 노트 지워 줘']
  const policy = { irreversible: 'ask' }
  const read = { pick: 'irreversible', p: 0.92, probabilities: { irreversible: 0.92, look: 0.08 } }
  const it = BR.intentOf(chat({ said: words, saidOwn: words }), { host: HOST })
  assert.equal(BR.intentLevel(read, { attended: true, onSite: true, intent: it, policy, front: 'f' }), 'approved')
  const task = chat({ said: words, saidOwn: words }); const j = judge(sensible); const c = cardsFor(task)
  await gate(task, press('삭제 · 견적 비교(8월)', OLD), { j, c, policy })
  assert.equal(c.list.length, 1, '처음 한 번은 묻는다')
  assert.equal(c.list[0].remember, 'notes.localhost의 내 항목 지우기는 다음부터 묻지 않기')
  assert.equal(await gate(task, press('삭제 · 설비 점검 정리(9월)', '설비 점검 정리(9월) 오래된 노트'), { j, c, policy }), null)
  assert.equal(c.list.length, 1, '그 뒤 같은 범위는 기억으로')
  const k = j.intents().at(-1).keys
  assert.ok(k.includes('by_approval') && !k.includes('by_words'), `승인에서 온 보기만: ${k}`)
})

test('DIA-U-17 사람 기억(pro_profile.browser_allows): 이 회사 · 이 호스트만, 거두기, 열이 없으면 저장하지 않음', async () => {
  const T = config.tenantId
  const rows = [{ tenant: T, host: HOST, cls: 'irreversible', line: 'a', at: '2026-12-10T01:00:00Z' }, { tenant: T, host: HOST, cls: 'irreversible', line: 'b', at: '2026-12-10T02:00:00Z' },
    { tenant: 'other-co', host: HOST, cls: 'irreversible', line: 'c', at: '2026-12-10T03:00:00Z' }, { tenant: T, host: 'drive.example', cls: 'irreversible', line: 'd', at: '2026-12-10T00:00:00Z' }]
  const query = async (text) => (text.startsWith('select') ? [{ browser_allows: rows }] : [{ user_id: 'u' }])
  assert.deepEqual((await BA.linesFor('u', HOST, { query })).map((x) => x.line), ['b', 'a'])
  const l = await BA.list('u', { query })
  assert.equal(l.kept, true); assert.deepEqual(l.hosts.map((h) => h.host), [HOST, 'drive.example'])
  const none = async () => { throw Object.assign(new Error('column "browser_allows" does not exist'), { code: '42703' }) }
  assert.deepEqual(await BA.list('u', { query: none }), { kept: false, hosts: [] })
  assert.deepEqual(await BA.remember('u', { host: HOST, line: 'x' }, { query: none }), { stored: false, why: 'no_column' })
  let sql = ''
  await BA.revoke('u', 'www.notes.localhost', { query: async (t, a) => { sql = `${t} ${JSON.stringify(a)}`; return [{ user_id: 'u' }] } })
  assert.match(sql, /"notes\.localhost"/); assert.match(sql, new RegExp(`"${T}"`))
})

test('DIA-U-18 앞단 모델이 따로 없으면 「다음부터 묻지 않기」는 없다', async () => {
  const task = chat(); const c = cardsFor(task)
  await BR.effectGate(null, task, press('삭제 · 견적 비교(8월)', OLD), { ask: judge(sensible).ask, approve: c.approve, policy: {}, front: '', gate: '' })
  assert.equal(c.list.length, 1); assert.equal(c.list[0].remember, '')
})

test('DIA-U-19 다른 갈래(결제)를 「차단」한 회사: 승인 기억 · 확인 보기로만 묻고, 기억이면 카드 없이', async () => {
  const task = chat(); const j = judge(sensible); const c = cardsFor(task)
  assert.equal(await gate(task, press('삭제 · 견적 비교(8월)', OLD), { j, c, policy: { payment: 'deny' }, allows: [{ site: HOST, line: '삭제' }] }), null)
  assert.equal(c.list.length, 0)
  const k = j.intents()[0].keys
  assert.ok(k.includes('by_approval') && !k.includes('by_words'), `${k}`)
})

test('DIA-I-01 예약 실행(확인 창 있는 노트 서비스): 첫 지우기만 카드 → 같은 실행의 확인 창 · 다음 노트 · 그 확인은 묻지 않음 → 다음 달 실행도 묻지 않음', async () => {
  const store = [] // the schedule's consent's remembered approvals (lib/scheduleLogins.js state.login.allow)
  const run = async () => {
    const task = consented({ scheduleWork: '노트 서비스에서 2개월이 넘은 노트를 찾아 내려받아 백업한 뒤 정리한다' })
    const j = judge(sensible); const c = cardsFor(task)
    const g = (ctl, around) => BR.effectGate(null, task, press(ctl, around), { ask: j.ask, approve: c.approve, policy: {}, front: 'front-test', gate: '', allowsOf: async () => store, keepAllow: async (t, e) => { store.push(e); return true } })
    assert.equal(await g('내려받기 · 견적 비교(8월)', OLD), null)
    assert.equal(await g('삭제 · 견적 비교(8월)', OLD), null)
    assert.equal(await g('삭제', DIALOG), null)
    assert.equal(await g('삭제 · 설비 점검 정리(9월)', '설비 점검 정리(9월) 오래된 노트'), null)
    assert.equal(await g('삭제', '「설비 점검 정리(9월)」 노트를 영구적으로 삭제할까요? 취소 삭제'), null)
    return c.list
  }
  const first = await run()
  assert.equal(first.length, 1, '첫 실행: 카드 하나(첫 지우기)')
  assert.equal(first[0].remember, '이 예약에서는 지우기를 다음부터 묻지 않기')
  assert.equal(store.length, 1)
  assert.equal((await run()).length, 0, '다음 달 실행: 카드 없음')
})

test('DIA-U-20 「다음부터 묻지 않기」는 내 항목 지우기에만 — 구독 해지 · 계정은 체크 없음(앞단 모델이 판정), 판정이 오지 않으면 체크 없음', async () => {
  for (const [ctl, want] of [['삭제 · 견적 비교(8월)', 'notes.localhost의 내 항목 지우기는 다음부터 묻지 않기'], ['구독 해지', ''], ['삭제 · 팀 노트', '']]) {
    const task = chat(); const c = cardsFor(task)
    await gate(task, press(ctl, ctl), { j: judge(), c, policy: { irreversible: 'ask' } })
    assert.equal(c.list[0]?.remember, want, ctl)
  }
  // no judgment of the narrower question: no checkbox
  const task = chat(); const c = cardsFor(task)
  const j = judge()
  const ask = async (x) => (x.question.startsWith('Does this action delete') ? { probabilities: {}, via: 'test' } : j.ask(x))
  await BR.effectGate(null, task, press('삭제 · 견적 비교(8월)', OLD), { ask, approve: c.approve, policy: {}, front: 'front-test', gate: '', allowsOf: async () => [] })
  assert.equal(c.list[0].remember, '')
  assert.match(BR.INTENT_OPTIONS.find((o) => o.key === 'by_approval').label, /never covers cancelling/)
})

test('DIA-U-21 기억 · 말로 카드 없이 지운 노트의 바로 다음 확인 창에는 「확인」 보기 — 그 사이에 다른 누름이 끼면 없다 · 의도 판정의 토큰 한도와 기다림은 따로', async () => {
  const lines = [{ site: HOST, line: 'notes.localhost에서 「삭제 · 견적 비교(8월)」을(를) 누를까요?' }]
  const task = chat(); const j = judge((keys) => (keys.includes('confirm') ? { confirm: 0.92, outside: 0.03 } : { by_approval: 0.9, outside: 0.03 })); const c = cardsFor(task)
  assert.equal(await gate(task, press('삭제 · 설비 점검 정리(9월)', '설비 점검 정리(9월) 오래된 노트'), { j, c, allows: lines }), null)
  assert.equal(await gate(task, press('삭제', '「설비 점검 정리(9월)」 노트를 영구적으로 삭제할까요? 취소 삭제'), { j, c, allows: lines }), null)
  const last = j.intents().at(-1)
  assert.ok(last.keys.includes('confirm'), `${last.keys}`)
  assert.match(last.state, /The action just done under a pick \(it went on as within what they asked for or approved before\)/)
  assert.equal(task.stats.effects.at(-1).by, 'confirm')
  assert.equal(c.list.length, 0)
  // another press between: no confirm offered
  const t2 = chat(); const j2 = judge((keys) => ({ by_approval: 0.9, outside: 0.03 }))
  await gate(t2, press('삭제 · 설비 점검 정리(9월)', '설비 점검 정리(9월) 오래된 노트'), { j: j2, c: cardsFor(t2), allows: lines })
  await gate(t2, press('내려받기 · 견적 비교(8월)', OLD), { j: j2, c: cardsFor(t2), allows: lines })
  await gate(t2, press('삭제', '「설비 점검 정리(9월)」 노트를 영구적으로 삭제할까요? 취소 삭제'), { j: j2, c: cardsFor(t2), allows: lines })
  assert.equal(j2.intents().at(-1).keys.includes('confirm'), false)
  // the intent question's own budget (under 2,048) and wait
  assert.ok(BR.INTENT_TOKENS > 1000 && BR.INTENT_TOKENS < 2048)
  const seen = []
  await BR.readIntent(press('삭제', 'x'), BR.intentOf(chat(), { host: HOST }), { ask: async (x) => { seen.push(x); return { probabilities: { outside: 1 }, via: 'test' } }, keys: ['outside'] })
  assert.equal(seen[0].tokens, BR.INTENT_TOKENS)
})
