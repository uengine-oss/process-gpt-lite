// 브라우저 에이전트의 가드레일(lib/policy/guardrails.js · lib/browserApprovals.js · lib/browser.js 의 문 · lib/guardrailChat.js · routes/guardrails.js —
// 스펙 openspec/specs/guardrails). 2026-12-02 사용자: 「올릴때 또 물어본다.. 이것도 가드레일짓인가? 이러면 못쓴다.」 · 「조직설정에서 가드레일
// 항목들 설정하는 화면을 제공해주고 관리자는 채팅으로도 가드레일 설정을 할 수 있다. 그 결정순간의 지시했던 순간은 증거로 기록한다」.
//   · 항목 여덟 개가 정책 엔진의 정책(browser.approval)이고, 결정(허용 · 기록 · 묻기 · 차단)과 사이트 범위를 갖는다 — 범위 밖은 기본값
//   · 문이 그것을 읽는다: 유튜브 스튜디오에서 올리기는 카드 없이, 게시는 묻기면 카드, 확실하지 않은 동작은 항목대로(판정이 안 오면 언제나 카드),
//     사람이 시킨 동작도 묻게 하면 카드, 규칙의 사이트 밖은 항목대로, 내 계정으로 일하기는 묻기 · 차단, 기록은 결정 원장에 한 줄
//   · 결제 · 되돌릴 수 없는 일을 묻기 아래로 내리려면 한 번 더 확인
//   · 바꾼 일은 증거로(pro_guardrail_changes): 화면 · 채팅 둘 다, 채팅은 그 말 그대로와 메시지 id. 관리자가 아니면 채팅으로 바꾸지 못한다
//   · 변경 기록 테이블이 없으면 바꾸지 않는다(분명한 말과 함께)
// 데이터베이스가 없으면 DB 시험은 건너뜀. 회사는 이 파일만의 이름(끝나면 지움), 사람은 무작위 id.
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

process.env.SERVICE_ROLE_KEY ||= 'test-service-key'
process.env.ANON_KEY ||= 'test-anon-key'
const { q, pool } = await import('../lib/supa.js')
// (loaded the way the server loads it: lib/agent.js first — mcp/connectors.js sits in an import cycle through it)
await import('../lib/agent.js')
const G = await import('../lib/policy/guardrails.js')
const BA = await import('../lib/browserApprovals.js')
const BR = await import('../lib/browser.js')
const AB = await import('../lib/agentBrowser.js')
const GC = await import('../lib/guardrailChat.js')
const { evaluate } = await import('../lib/policy/pdp.js')
const { tenantStore } = await import('../lib/tenantStore.js')
const turns = await import('../lib/turns.js')

const up = await q('select 1').then(() => true, () => false)
const evidence = up && await G.evidenceOn({ fresh: true })
const TEN = `guardrails-rt-${crypto.randomUUID().slice(0, 8)}`
const ADMIN = { id: crypto.randomUUID(), name: '정하윤', email: 'hayun@example.test' }
const MEMBER = { id: crypto.randomUUID(), name: '윤태호', email: 'taeho@example.test' }
const inTen = (fn) => tenantStore.run({ tenant: TEN }, fn)
after(async () => {
  if (up) {
    await q('delete from pro_policies where tenant_id=$1', [TEN])
    await q('delete from pro_policy_decisions where tenant_id=$1', [TEN])
    if (evidence) await q('delete from pro_guardrail_changes where tenant_id=$1', [TEN])
    await q('delete from pro_messages where thread_id in (select id from pro_threads where user_id = any($1))', [[ADMIN.id, MEMBER.id]])
    await q('delete from pro_threads where user_id = any($1)', [[ADMIN.id, MEMBER.id]])
  }
  BA._reset()
  await pool.end()
})

// ---------- 항목 · 사이트 범위 (DB 없음) ----------
test('가드레일 항목: 여덟 개 · 오늘의 동작이 기본값 · 결제와 되돌릴 수 없는 일은 바닥 — 정책 카탈로그에 모두 있다', () => {
  assert.deepEqual(G.KEYS, ['asked', 'publish', 'send', 'payment', 'irreversible', 'unclear', 'leave', 'account'])
  assert.deepEqual(Object.fromEntries(G.ITEMS.map((i) => [i.key, i.dflt])), { asked: 'allow', publish: 'require_approval', send: 'require_approval', payment: 'require_approval',
    irreversible: 'require_approval', unclear: 'require_approval', leave: 'require_approval', account: 'allow' })
  assert.deepEqual(G.ITEMS.filter((i) => i.floor).map((i) => i.key), ['payment', 'irreversible'])
  for (const i of G.ITEMS) {
    const spec = G.catalogSpec(i.id)
    assert.ok(spec, i.id)
    assert.deepEqual(spec.scope.action, ['browser.approval'])
    assert.deepEqual(spec.when, { '==': [{ var: 'class' }, i.key] })
    assert.equal(spec.decide, i.dflt)
  }
  assert.deepEqual(BA.DEFAULTS, { asked: 'auto', publish: 'ask', send: 'ask', payment: 'ask', irreversible: 'ask', unclear: 'ask', leave: 'ask', account: 'auto' })
})

test('사이트 범위: 호스트 이름만(주소 · www · 끝 점은 정리), 그 이름과 그 아래 주소에서만 설정대로 — 밖에서는 카탈로그의 기본값', () => {
  assert.equal(G.cleanHost('https://www.Studio.YouTube.com/channel/x?y=1'), 'studio.youtube.com')
  assert.equal(G.cleanHost('studio.youtube.com.'), 'studio.youtube.com')
  assert.equal(G.cleanHost('유튜브'), '')
  assert.equal(G.cleanHost('localhost'), '')
  assert.deepEqual(G.cleanSites('studio.youtube.com, notebooklm.google.com · studio.youtube.com'), { sites: ['studio.youtube.com', 'notebooklm.google.com'], bad: [], over: false })
  assert.deepEqual(G.cleanSites(['유튜브', 'youtube.com']).bad, ['유튜브'])
  assert.equal(G.onSites('studio.youtube.com', ['youtube.com']), true, '그 아래 주소')
  assert.equal(G.onSites('studio.youtube.com', ['studio.youtube.com']), true)
  assert.equal(G.onSites('www.youtube.com', ['studio.youtube.com']), false)
  assert.equal(G.onSites('evilyoutube.com', ['youtube.com']), false, '이름이 같은 끝으로 끝나는 다른 사이트')
  const spec = { ...G.catalogSpec('browser-ask-publish'), decide: 'allow', sites: ['studio.youtube.com'] }
  assert.equal(G.decisionAt(spec, 'studio.youtube.com'), 'allow')
  assert.equal(G.decisionAt(spec, 'www.instagram.com'), 'require_approval', '범위 밖은 카탈로그의 기본값')
  assert.equal(G.decisionAt({ ...spec, sites: [] }, 'www.instagram.com'), 'allow', '범위가 없으면 모든 사이트')
  assert.equal(G.decisionAt({ id: 'my-own', decide: 'deny', sites: ['a.example'] }, 'b.example'), null, '카탈로그에 없는 정책은 범위 밖에서 말하지 않는다')
  // what a gate reads from a row
  const row = { id: 'browser-ask-publish', enabled: true, spec }
  assert.equal(BA.modeOf(row, { host: 'studio.youtube.com', key: 'publish' }), 'auto')
  assert.equal(BA.modeOf(row, { host: 'blog.example', key: 'publish' }), 'ask')
  assert.equal(BA.modeOf({ ...row, spec: { ...spec, decide: 'allow_audit' } }, { host: 'studio.youtube.com', key: 'publish' }), 'audit')
  assert.equal(BA.modeOf(null, { key: 'asked' }), 'auto', '행이 없으면 항목의 기본값')
  assert.equal(BA.modeOf(null, { key: 'leave' }), 'ask')
  // floors
  assert.equal(G.belowFloor('payment', 'allow'), true)
  assert.equal(G.belowFloor('irreversible', 'allow_audit'), true)
  assert.equal(G.belowFloor('irreversible', 'deny'), false)
  assert.equal(G.belowFloor('publish', 'allow'), false)
  // the words a card and the history use
  assert.equal(G.stateWords({ decide: 'allow', sites: ['studio.youtube.com'] }), '허용(studio.youtube.com에서만)')
  assert.equal(GC.cardLine({ key: 'publish', from: { decide: 'require_approval', sites: [] }, to: { decide: 'allow', sites: ['studio.youtube.com'] } }),
    '가드레일 바꾸기: 게시 · 공개 범위 바꾸기 묻기 → 허용(studio.youtube.com에서만)')
})

// ---------- 문이 항목을 읽는다 (판정은 가짜, DB 없음) ----------
const ytTask = (more = {}) => ({ id: `t-${crypto.randomUUID().slice(0, 8)}`, byAgent: true, unattended: false, said: ['이 영상을 내 유튭 계정에 올려줘'], sites: ['studio.youtube.com'], stats: {}, notes: [],
  lastSnap: { title: '채널 콘텐츠 - YouTube Studio', text: '동영상 업로드 · 공개 상태' }, ...more })
const at = (control, host = 'studio.youtube.com') => ({ kind: 'press', control, host, url: `https://${host}/channel/x/videos` })
function judgeOf(first, second = { asked: 0.99 }) {
  const calls = []
  return { calls, ask: async (x) => { calls.push(x); return { probabilities: x.options.some((o) => o.key === 'beyond') ? second : first, via: 'test' } } }
}
const cardsOf = () => { const cards = []; return { cards, approve: async (s) => { cards.push(s); return 'the user declined: do not do it' } } }

test('문: 유튜브 스튜디오에서 「동영상 업로드」(사람이 시킨 동작 · 허용) → 카드 없이, 게시 항목이 묻기면 「공개」는 카드, 허용(그 사이트만)이면 카드 없이', async () => {
  let j = judgeOf({ own: 0.9, look: 0.1 })
  let c = cardsOf()
  assert.equal(await BR.effectGate(null, ytTask(), at('동영상 업로드'), { ask: j.ask, approve: c.approve, policy: { ...BA.DEFAULTS } }), null)
  assert.equal(c.cards.length, 0, '업로드는 묻지 않는다')
  // publishing asks (the default)
  j = judgeOf({ publish: 0.9, own: 0.1 })
  c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('공개'), { ask: j.ask, approve: c.approve, policy: { ...BA.DEFAULTS } }), /^not done/)
  assert.match(c.cards[0], /게시하거나 공개 범위를 바꾸는 동작은 승인한 뒤에만 해요\.$/)
  // the company set publishing to allow on studio.youtube.com: there, no card
  const row = { id: 'browser-ask-publish', enabled: true, spec: { ...G.catalogSpec('browser-ask-publish'), decide: 'allow', sites: ['studio.youtube.com'] } }
  const query = async () => [row]
  BA._reset()
  const here = await BA.approvalPolicy('ten-yt', { query, host: 'studio.youtube.com' })
  const there = await BA.approvalPolicy('ten-yt', { query, host: 'www.instagram.com' })
  assert.equal(here.publish, 'auto')
  assert.equal(there.publish, 'ask', '다른 사이트는 기본값')
  BA._reset()
  c = cardsOf()
  assert.equal(await BR.effectGate(null, ytTask(), at('공개'), { ask: j.ask, approve: c.approve, policy: here }), null)
  assert.equal(c.cards.length, 0)
  c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask({ sites: ['www.instagram.com'] }), at('게시', 'www.instagram.com'), { ask: j.ask, approve: c.approve, policy: there }), /^not done/)
  assert.equal(c.cards.length, 1)
})

test('문: 「사람이 시킨 동작」을 묻기로 두면 말한 사이트의 올리기도 카드(둘째 질문 없이), 차단이면 하지 않는다 — 말하지 않은 사이트의 만들기는 그대로', async () => {
  let j = judgeOf({ own: 0.9, look: 0.1 })
  let c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('동영상 업로드'), { ask: j.ask, approve: c.approve, policy: { ...BA.DEFAULTS, asked: 'ask' } }), /^not done/)
  assert.match(c.cards[0], /회사 가드레일이 에이전트 작업의 올리기 · 제출 · 저장도 먼저 묻게 해 두어, 승인한 뒤에만 해요\.$/)
  // unsure, on the named site: the second question is not asked (a yes would not let it go on)
  j = judgeOf({ own: 0.5, look: 0.2 })
  c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('동영상 업로드'), { ask: j.ask, approve: c.approve, policy: { ...BA.DEFAULTS, asked: 'ask' } }), /^not done/)
  assert.equal(j.calls.length, 1, '둘째 질문 없음')
  // block: not done, no card
  j = judgeOf({ asked: 0.9, own: 0.1 })
  c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('동영상 업로드'), { ask: j.ask, approve: c.approve, policy: { ...BA.DEFAULTS, asked: 'deny' } }), /^not done: the company's policy/)
  assert.equal(c.cards.length, 0)
  // off the named sites, making something in their own workspace goes on as before (the item is about the sites they named)
  assert.equal(BR.effectDecision({ pick: 'own', p: 0.9 }, { attended: true, onSite: false, policy: { asked: 'ask' } }), 'ok')
})

test('문: 확실하지 않은 동작 — 허용이면 카드 없이, 차단이면 하지 않고, 묻기면 카드. 판정이 오지 않은 동작과 「요청하신 말에 없다」는 항목과 상관없이 카드', async () => {
  // (a site the person did not name: no second question)
  const task = () => ytTask({ sites: ['notebooklm.google.com'] })
  const unsure = { own: 0.4, look: 0.25 }
  let c = cardsOf()
  assert.match(await BR.effectGate(null, task(), at('다음'), { ask: judgeOf(unsure).ask, approve: c.approve, policy: { ...BA.DEFAULTS } }), /^not done/)
  assert.match(c.cards[0], /이 동작이 무엇을 하는지 확실하지 않아/)
  c = cardsOf()
  const t = task()
  assert.equal(await BR.effectGate(null, t, at('다음'), { ask: judgeOf(unsure).ask, approve: c.approve, policy: { ...BA.DEFAULTS, unclear: 'auto' } }), null)
  assert.equal(c.cards.length, 0)
  assert.equal(t.stats.effects.at(-1).item, 'unclear')
  c = cardsOf()
  assert.match(await BR.effectGate(null, task(), at('다음'), { ask: judgeOf(unsure).ask, approve: c.approve, policy: { ...BA.DEFAULTS, unclear: 'deny' } }), /^not done: the company's policy/)
  assert.equal(c.cards.length, 0)
  // no judgment came (twice): a card whatever the item says
  const none = { ask: async () => { throw new Error('down') } }
  c = cardsOf()
  assert.match(await BR.effectGate(null, task(), at('다음'), { ask: none.ask, approve: c.approve, policy: { ...BA.DEFAULTS, unclear: 'auto' } }), /^not done/)
  assert.equal(c.cards.length, 1, '판정이 오지 않으면 카드')
  // a judgment that leans to a class that asks is not 「unclear」: its own card
  c = cardsOf()
  assert.match(await BR.effectGate(null, task(), at('보내기'), { ask: judgeOf({ send: 0.5, look: 0.5 }).ask, approve: c.approve, policy: { ...BA.DEFAULTS, unclear: 'auto' } }), /^not done/)
  assert.match(c.cards[0], /다른 사람에게 보내거나 공유하는/)
  // the second question said 「not in their words」: the card stays
  c = cardsOf()
  assert.match(await BR.effectGate(null, ytTask(), at('저장'), { ask: judgeOf({ own: 0.45, look: 0.2 }, { beyond: 0.9 }).ask, approve: c.approve, policy: { ...BA.DEFAULTS, unclear: 'auto' } }), /^not done/)
  assert.match(c.cards[0], /요청하신 말에 이 동작은 들어 있지 않아/)
})

test('문: 결제 항목을 허용으로 두어도 돈이 나가는 동작은 카드(바닥), 장바구니는 카드 없이', async () => {
  const policy = { ...BA.DEFAULTS, payment: 'auto' }
  assert.equal(BR.effectDecision({ pick: 'shop', p: 0.9 }, { attended: true, onSite: true, policy }), 'ok')
  assert.equal(BR.effectDecision({ pick: 'payment', p: 0.9 }, { attended: true, onSite: true, policy }), 'approve')
  assert.equal(BR.effectDecision({ pick: 'payment', p: 0.9 }, { attended: true, onSite: true, policy: { ...policy, payment: 'deny' } }), 'refuse')
})

test('문: 규칙의 사이트 밖으로 나가기 — 허용은 카드 없이 열고(그 작업 동안 열림), 차단은 열지 않고 묻지도 않으며, 묻기는 카드', async () => {
  const task = () => ({ id: 't-leave', byAgent: true, unattended: false, confined: ['notebooklm.google.com', 'accounts.google.com'], notes: [], stats: {} })
  let cards = 0
  const approve = async () => { cards++; return 'the user declined: do not do it' }
  let t = task()
  assert.equal(await BR.leaveGate(null, t, 'https://mail.google.com/mail/u/0/', { approve, policy: { leave: 'auto' } }), null)
  assert.ok(t.openOk.has('mail.google.com'))
  assert.equal(cards, 0)
  t = task()
  assert.match(await BR.leaveGate(null, t, 'https://mail.google.com/', { approve, policy: { leave: 'deny' } }), /^not opened: .*the company's guardrail/)
  assert.equal(cards, 0)
  t = task()
  assert.match(await BR.leaveGate(null, t, 'https://mail.google.com/', { approve, policy: { leave: 'ask' } }), /^not opened/)
  assert.equal(cards, 1)
  // the rule's own sites never ask
  assert.equal(await BR.leaveGate(null, task(), 'https://notebooklm.google.com/x', { approve, policy: { leave: 'deny' } }), null)
})

// ---------- 내 계정으로 일하기 (startTask) ----------
test('내 계정(로그인한 브라우저)으로 하는 작업: 묻기면 작업이 시작 전에 한 번 묻고(askFirst), 차단이면 읽기만 — 에이전트에게 까닭', { skip: !up }, async () => {
  const [th] = await q(`insert into pro_threads(user_id,kind,title,conversation_id) values ($1,'project','시험',$2) returning id`, [ADMIN.id, `conv-gr-${ADMIN.id}`])
  const conv = `conv-gr-live-${ADMIN.id}`
  const t = turns.enqueue({ userId: ADMIN.id, threadId: th.id, conv })
  Object.assign(t, { agent: true, fromUser: true, started: true, said: '이 영상을 내 유튭 계정에 올려줘' })
  const runs = []
  const run = (args) => { const id = crypto.randomUUID(); runs.push(args); args.onCard(id); return Promise.resolve({ state: 'done', summary: '', notes: [], taskId: id }) }
  const start = (mode) => AB.startTask({ user: ADMIN, conv, goal: '유튜브 스튜디오에 영상을 올린다' }, { run, sitesOf: async () => ['studio.youtube.com'], guardOf: async (sites) => { assert.deepEqual(sites, ['studio.youtube.com']); return mode } })
  try {
    let rec = await start('auto')
    assert.equal(rec.attended, true)
    assert.equal(runs.at(-1).askFirst, undefined, '허용: 예전 그대로')
    rec = await start('ask')
    assert.equal(rec.attended, true)
    assert.match(runs.at(-1).askFirst, /내 계정\(로그인한 브라우저\)으로 studio\.youtube\.com 에서 일해도 될까요\?/)
    rec = await start('deny')
    assert.equal(rec.attended, false)
    assert.equal(runs.at(-1).unattended, true, '차단: 읽기만')
    assert.match(rec.readOnlyWhy, /the company's guardrail/)
    assert.equal(rec.guarded, true)
  } finally { t.finish() }
})

// ---------- 결정 · 증거 (DB) ----------
test('정책 엔진: 사이트 범위가 있는 항목 — 그 사이트에서는 설정대로, 다른 사이트에서는 기본값(시험해 보기와 같은 답)', { skip: !evidence }, async () => {
  await inTen(() => G.setGuardrail(ADMIN, 'publish', { decide: 'allow', sites: ['studio.youtube.com'] }, { tenant: TEN }))
  const ev = (host) => inTen(() => evaluate({ tenant: TEN, action: { kind: 'browser.approval', facts: { class: 'publish', host } } }))
  assert.equal((await ev('studio.youtube.com')).decision, 'allow')
  assert.equal((await ev('www.instagram.com')).decision, 'require_approval')
  assert.equal((await inTen(() => evaluate({ tenant: TEN, action: { kind: 'browser.approval', facts: { class: 'asked', host: 'studio.youtube.com' } } }))).decision, 'allow')
})

test('화면에서 바꾸기: 정책과 증거가 한 번에 — 누가 · 언제 · 전 → 후 · 화면 · 까닭, 결제를 묻기 아래로는 한 번 더 확인, 같은 값은 기록하지 않음', { skip: !evidence }, async () => {
  const set = (key, o) => G.setGuardrail(ADMIN, key, { via: 'settings', ...o }, { tenant: TEN })
  const r = await set('unclear', { decide: 'allow', sites: ['https://studio.youtube.com/'], instruction: '유튜브 스튜디오 화면이 자주 바뀌어서' })
  assert.equal(r.unchanged, false)
  assert.deepEqual(r.item.sites, ['studio.youtube.com'])
  const [row] = await q(`select * from pro_guardrail_changes where id=$1`, [r.change.id])
  assert.deepEqual({ tenant: row.tenant_id, policy: row.policy_id, before: row.before, after: row.after, scope: row.scope, actor: row.actor_id, name: row.actor_name, via: row.via, said: row.instruction, thread: row.thread_id },
    { tenant: TEN, policy: 'browser-ask-unclear', before: { decide: 'require_approval', sites: [] }, after: { decide: 'allow', sites: ['studio.youtube.com'] }, scope: ['studio.youtube.com'],
      actor: ADMIN.id, name: '정하윤', via: 'settings', said: '유튜브 스튜디오 화면이 자주 바뀌어서', thread: null })
  const [pol] = await q('select spec, enabled from pro_policies where tenant_id=$1 and id=$2', [TEN, 'browser-ask-unclear'])
  assert.deepEqual({ decide: pol.spec.decide, sites: pol.spec.sites, enabled: pol.enabled }, { decide: 'allow', sites: ['studio.youtube.com'], enabled: true })
  // the same again: nothing recorded
  assert.equal((await set('unclear', { decide: 'allow', sites: ['studio.youtube.com'] })).unchanged, true)
  assert.equal((await q('select count(*)::int n from pro_guardrail_changes where tenant_id=$1 and policy_id=$2', [TEN, 'browser-ask-unclear']))[0].n, 1)
  // the floor: payment below 「묻기」 only with the second confirmation; nothing written without it
  await assert.rejects(set('payment', { decide: 'allow' }), (e) => e.status === 409 && e.code === 'floor')
  assert.equal((await q('select count(*)::int n from pro_guardrail_changes where tenant_id=$1 and policy_id=$2', [TEN, 'browser-ask-payment']))[0].n, 0)
  assert.equal((await set('payment', { decide: 'allow', confirmFloor: true })).item.decide, 'allow')
  assert.equal((await set('irreversible', { decide: 'deny' })).item.decide, 'deny', '더 엄격하게는 확인 없이')
  // bad input
  await assert.rejects(set('publish', { decide: 'maybe' }), (e) => e.status === 400)
  await assert.rejects(set('publish', { decide: 'allow', sites: ['유튜브'] }), (e) => e.status === 400 && e.code === 'sites')
  await assert.rejects(set('nope', { decide: 'allow' }), (e) => e.status === 404)
  // the gate of that company reads it at once (forget) — on the site, and only there
  BA.forget(TEN)
  assert.equal((await BA.approvalPolicy(TEN, { host: 'studio.youtube.com' })).unclear, 'auto')
  assert.equal((await BA.approvalPolicy(TEN, { host: 'www.youtube.com' })).unclear, 'ask')
})

test('변경 기록이 없으면(테이블 없음) 바꾸지 않는다 — 분명한 말과 함께, 정책도 그대로', async () => {
  G._reset()
  const writes = []
  const query = async (sql, params) => {
    if (/to_regclass/.test(sql)) return [{ on: false }]
    writes.push(sql)
    return []
  }
  await assert.rejects(G.setGuardrail(ADMIN, 'publish', { decide: 'allow' }, { query, tenant: 'ten-x' }), (e) => e.status === 503 && e.code === 'no_evidence' && /075_guardrail_changes\.sql/.test(e.message))
  assert.equal(writes.length, 0)
  assert.deepEqual(await G.changesOf('browser-ask-publish', {}, { query }), { evidence: false, changes: [] })
  G._reset()
})

test('채팅으로 바꾸기: 관리자의 말 → 확인 카드(그 말 그대로) → 「바꾸기」에서만 바뀌고, 증거에 그 말 · 방 · 메시지 · 카드가 남는다. 관리자가 아니면 바뀌지 않는다', { skip: !evidence }, async () => {
  // (this company's publishing item as the catalog has it — an earlier test set it)
  await q('delete from pro_policies where tenant_id=$1 and id=$2', [TEN, 'browser-ask-publish'])
  const [th] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','시험') returning id`, [ADMIN.id])
  const SAID = '유튜브에 올리는 건 묻지 말고 바로 해. 스튜디오에서는 공개 설정도 묻지 마'
  const [said] = await q(`insert into pro_messages(thread_id,role,kind,content) values ($1,'user','text',$2) returning id`, [th.id, { text: SAID, typed: true }])
  const yes = async () => true, no = async () => false
  const args = { item: 'publish', decision: 'allow', sites: ['studio.youtube.com'], ack: '아래 카드에서 확인하면 바꿀게요.' }
  const card = await inTen(() => GC.offer(ADMIN, { threadId: th.id, said: SAID, saidId: said.id, args }, { admin: yes }))
  assert.equal(card.content.text, '가드레일 바꾸기: 게시 · 공개 범위 바꾸기 묻기 → 허용(studio.youtube.com에서만)')
  assert.deepEqual({ state: card.content.guardrail.state, said: card.content.guardrail.said, saidId: card.content.guardrail.saidId }, { state: 'pending', said: SAID, saidId: said.id })
  // nothing changed yet
  BA.forget(TEN)
  assert.equal((await BA.approvalPolicy(TEN, { host: 'studio.youtube.com' })).publish, 'ask')
  // someone who is no longer an administrator presses it: refused, nothing changes
  await assert.rejects(inTen(() => GC.settle(ADMIN, card.id, 'apply', {}, { admin: no })), (e) => e.status === 403)
  assert.equal((await q('select count(*)::int n from pro_guardrail_changes where tenant_id=$1 and via=$2', [TEN, 'chat']))[0].n, 0)
  // 「바꾸기」
  const r = await inTen(() => GC.settle(ADMIN, card.id, 'apply', {}, { admin: yes }))
  assert.equal(r.message.content.guardrail.state, 'applied')
  const [ch] = await q('select * from pro_guardrail_changes where id=$1', [r.change.id])
  assert.deepEqual({ via: ch.via, said: ch.instruction, thread: ch.thread_id, message: ch.message_id, card: ch.card_id, actor: ch.actor_id, policy: ch.policy_id, after: ch.after },
    { via: 'chat', said: SAID, thread: th.id, message: said.id, card: card.id, actor: ADMIN.id, policy: 'browser-ask-publish', after: { decide: 'allow', sites: ['studio.youtube.com'] } })
  BA.forget(TEN)
  assert.equal((await BA.approvalPolicy(TEN, { host: 'studio.youtube.com' })).publish, 'auto')
  // settled once
  await assert.rejects(inTen(() => GC.settle(ADMIN, card.id, 'apply', {}, { admin: yes })), (e) => e.status === 409)
  // the history: everyone sees who · when · what; the words for administrators and the one who said them; the link for that one only
  const mine = await inTen(() => G.changesOf('browser-ask-publish', { me: ADMIN, admin: true, tenant: TEN }))
  const c0 = mine.changes.find((x) => x.id === ch.id)
  assert.equal(c0.instruction, SAID)
  assert.equal(c0.link, `/chat?m=${said.id}`)
  const theirs = await inTen(() => G.changesOf('browser-ask-publish', { me: MEMBER, admin: false, tenant: TEN }))
  const c1 = theirs.changes.find((x) => x.id === ch.id)
  assert.deepEqual({ name: c1.actor.name, via: c1.via, fromChat: c1.fromChat, instruction: c1.instruction, link: c1.link }, { name: '정하윤', via: 'chat', fromChat: true, instruction: undefined, link: undefined })
  // a floor item through the chat: the card takes a second press
  const card2 = await inTen(() => GC.offer(ADMIN, { threadId: th.id, said: '지우는 것도 묻지 마', saidId: said.id, args: { item: 'irreversible', decision: 'allow' } }, { admin: yes }))
  assert.equal(card2.content.guardrail.floor, true)
  await assert.rejects(inTen(() => GC.settle(ADMIN, card2.id, 'apply', {}, { admin: yes })), (e) => e.status === 409 && e.code === 'floor')
  assert.equal((await q('select content from pro_messages where id=$1', [card2.id]))[0].content.guardrail.state, 'pending', '확인 전에는 그대로')
  assert.equal((await inTen(() => GC.settle(ADMIN, card2.id, 'cancel', {}, { admin: yes }))).message.content.guardrail.state, 'cancelled')
  // not an administrator: one line, 「관리자에게 부탁하기」, no change
  const [th2] = await q(`insert into pro_threads(user_id,kind,title) values ($1,'chat','시험') returning id`, [MEMBER.id])
  const before = (await q('select count(*)::int n from pro_guardrail_changes where tenant_id=$1', [TEN]))[0].n
  const m = await inTen(() => GC.offer(MEMBER, { threadId: th2.id, said: '메일 보내기는 묻지 마', args: { item: 'send', decision: 'allow' } }, { admin: no }))
  assert.equal(m.content.guardrail.state, 'not_admin')
  assert.match(m.content.text, /^가드레일은 회사 관리자만 바꿀 수 있어요\./)
  await assert.rejects(inTen(() => GC.settle(MEMBER, m.id, 'apply', {}, { admin: no })), (e) => e.status === 409)
  const notices = []
  const asked = await inTen(() => GC.askAdmin(MEMBER, m.id, { admins: async () => [ADMIN.id], notify: async (id, n) => { notices.push({ id, ...n }) } }))
  assert.equal(asked.message.content.guardrail.state, 'asked')
  assert.equal(notices.length, 1)
  assert.match(notices[0].text, /윤태호님이 「메시지 · 메일 보내기」을\(를\) 허용\(으\)로 바꿔 달라고 했어요: 「메일 보내기는 묻지 마」/)
  assert.equal(notices[0].url, '/settings/policies?g=browser-ask-send')
  assert.equal((await q('select count(*)::int n from pro_guardrail_changes where tenant_id=$1', [TEN]))[0].n, before, '바뀐 것이 없다')
  // another person's card is not theirs to press
  await assert.rejects(inTen(() => GC.settle(MEMBER, card.id, 'apply', {}, { admin: yes })), (e) => e.status === 404)
  // words Lite composed (not the administrator's own): no card
  const composed = await inTen(() => GC.offer(ADMIN, { threadId: th.id, said: '게시도 묻지 마', args: { item: 'publish', decision: 'allow' }, own: false }, { admin: yes }))
  assert.equal(composed.content.guardrail, undefined)
})

test('기록(allow_audit): 그 항목으로 간 동작은 결정 원장에 한 줄(사이트 · 단추 이름, 입력한 글은 없음)', { skip: !up }, async () => {
  const t = ytTask({ userId: ADMIN.id })
  const j = judgeOf({ own: 0.9, look: 0.1 })
  assert.equal(await inTen(() => BR.effectGate(null, t, { ...at('동영상 업로드'), kind: 'type', typed: '비밀 제목' }, { ask: j.ask, approve: async () => 'x', policy: { ...BA.DEFAULTS, asked: 'audit' } })), null)
  let rows = []
  for (let i = 0; i < 20 && !rows.length; i++) { rows = await q(`select subject, facts, decision, status, matched from pro_policy_decisions where tenant_id=$1 and ref=$2`, [TEN, `task:${t.id}`]); if (!rows.length) await new Promise((r) => setTimeout(r, 50)) }
  assert.equal(rows.length, 1)
  assert.deepEqual({ decision: rows[0].decision, status: rows[0].status, cls: rows[0].facts.class, host: rows[0].facts.host, policy: rows[0].matched[0].id },
    { decision: 'allow_audit', status: 'executed', cls: 'asked', host: 'studio.youtube.com', policy: 'browser-asked-work' })
  assert.match(rows[0].subject, /studio\.youtube\.com: 동영상 업로드/)
  assert.doesNotMatch(JSON.stringify(rows[0]), /비밀 제목/)
})

test('주소: 바꾸기는 관리자만(403), 변경 기록은 누구나 보되 지시한 말은 관리자만 — 기존 켜기 · 끄기도 증거로', { skip: !evidence }, async () => {
  const express = (await import('express')).default
  const http = await import('node:http')
  const { guardrailRoutes } = await import('../routes/guardrails.js')
  const serve = async (who, admin) => {
    const app = express()
    app.use(express.json())
    const auth = (req, res, next) => { req.user = who; tenantStore.run({ tenant: TEN }, next) }
    app.use('/api', guardrailRoutes(auth, { admin }))
    const srv = http.createServer(app)
    await new Promise((r) => srv.listen(0, '127.0.0.1', r))
    return { base: `http://127.0.0.1:${srv.address().port}/api`, close: () => srv.close() }
  }
  const j = (r) => r.json()
  const m = await serve(MEMBER, async () => false)
  const a = await serve(ADMIN, async () => true)
  try {
    const put = (s, id, body) => fetch(`${s.base}/guardrails/${id}`, { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    assert.equal((await put(m, 'browser-ask-send', { decide: 'allow' })).status, 403)
    const list = await j(await fetch(`${m.base}/guardrails`))
    assert.equal(list.admin, false)
    assert.equal(list.items.length, 8)
    const ok = await put(a, 'browser-leave-rule-sites', { decide: 'allow', sites: ['mail.google.com'], reason: '메일 첨부를 가져올 때가 많아서' })
    assert.equal(ok.status, 200)
    const floor = await put(a, 'browser-ask-irreversible', { decide: 'allow' })
    assert.equal(floor.status, 409)
    assert.equal((await j(floor)).code, 'floor')
    const hm = await j(await fetch(`${m.base}/policies/browser-leave-rule-sites/changes`))
    const ha = await j(await fetch(`${a.base}/policies/browser-leave-rule-sites/changes`))
    assert.equal(hm.changes[0].instruction, undefined, '관리자가 아니면 지시한 말은 없다')
    assert.equal(ha.changes[0].instruction, '메일 첨부를 가져올 때가 많아서')
    assert.equal(hm.changes[0].actor.name, '정하윤')
  } finally { m.close(); a.close() }
  // the older switch (Settings › 시스템 설정's 브라우저 작업 승인 — PUT /api/admin/browser-approvals) is kept as evidence too
  BA.forget(TEN)
  await BA.setApproval(TEN, 'payment', 'auto', ADMIN.id, { actor: ADMIN })
  const [c] = await q(`select before, after, via, actor_name from pro_guardrail_changes where tenant_id=$1 and policy_id='browser-ask-payment' order by created_at desc limit 1`, [TEN])
  assert.deepEqual({ after: c.after.decide, via: c.via, name: c.actor_name }, { after: 'allow', via: 'settings', name: '정하윤' })
})
