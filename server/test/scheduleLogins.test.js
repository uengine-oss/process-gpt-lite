// 예약마다 로그인 동의 — 단위 (lib/scheduleLogins.js · lib/agentBrowser.js · lib/browser.js, spec openspec/specs/scheduled-login-consent).
// 모델 없음: 판정 · 사이트 읽기 · 회사 가드레일 · 브라우저 작업은 시험이 건네는 가짜다. 데이터베이스도 쓰지 않는다(schedule 을 건넨다).
//   SLC-U-01 공개 페이지만 읽는 예약은 묻지 않는다 · SLC-U-02 판정이 오지 않으면 묻지 않는다 · SLC-U-19 설치 설정 off 면 카드 대신 안내 · off 면 쓰지 않음
//   SLC-U-04 만료 · SLC-U-07 할 일이 바뀜 · SLC-U-10 동의 밖 사이트 · SLC-U-20 가드레일 차단 · SLC-U-24 두 사이트 · SLC-U-26 정책 뒤 「묻기」
//   SLC-U-11 동의한 작업은 다른 호스트를 열지 않는다(카드 없음) · SLC-U-14 지우기는 회사가 「허용」이어도 카드, 「차단」이면 안 함 — 말은 판정에 안 감
//   SLC-U-12 서버에서만(where server) · SLC-U-13 에이전트 작업 상한은 거절 · SLC-U-22 · 23 · 28 채팅의 「지금 실행」(by)만 사람이 있는 실행
//   SLC-U-31 기다리는 동안 에이전트가 받는 결과 · 대화(aside)
//   cd server && node --test test/scheduleLogins.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'

const SL = await import('../lib/scheduleLogins.js')
const BR = await import('../lib/browser.js')
const AB = await import('../lib/agentBrowser.js')
const { readSkillDir, bundledDir } = await import('../lib/skillPack.js')

const pack = { ...readSkillDir(bundledDir('schedule-login')), name: 'schedule-login', source: 'bundled' }
const NOTES = { name: 'notes-service', label: '노트 서비스', hosts: ['notes.localhost'], signIn: '' }
const DRIVE = { name: 'drive-stand-in', label: '드라이브', hosts: ['drive.localhost'], signIn: 'id.localhost' }
const sched = (login, more = {}) => ({ id: 's-1', user_id: 'u-1', name: '노트 정리', prompt: '노트 서비스에서 2개월이 넘은 노트를 내려받아 백업한 뒤 지운다', skill: null, params: {}, ...more,
  state: login ? { login } : {} })
const granted = (s, more = {}) => ({ id: 'c-1', status: 'granted', sites: ['notes.localhost'], labels: ['노트 서비스'], signIns: [], fp: SL.fingerprint(s), until: new Date(Date.now() + 86_400_000).toISOString(), ...more })
const auto = { guardOf: async () => 'auto' }

test('스킬 schedule-login: 기준 · 질문 · 보기 두 개, 판정 입력에 사람의 말 · 예약 · 사이트가 붙는다', () => {
  assert.ok(pack.prompts.judge.length > 200)
  assert.ok(pack.prompts.question && pack.prompts['option-account'] && pack.prompts['option-public'])
  const j = SL.judgeInput({ text: '매월 노트 정리해 줘', name: '노트 정리', prompt: '노트를 지운다', sites: ['notes.localhost'], labels: ['노트 서비스'] }, pack)
  assert.deepEqual(j.options.map((o) => o.key), ['account', 'public'])
  assert.match(j.state, /노트 서비스 \(notes\.localhost\)/)
  assert.match(j.state, /사람이 한 말: «매월 노트 정리해 줘»/)
})

test('SLC-U-01 · 02 예약을 만든 뒤: 사이트가 없거나 · 공개 페이지만 읽거나 · 판정이 오지 않으면 묻지 않는다', async () => {
  const added = []
  const add = async (...a) => { added.push(a); return { id: 'm' } }
  const read = async () => ({ sites: ['news.example.com'], labels: ['news.example.com'], skills: [], signIns: [] })
  const s = sched(null)
  let r = await SL.afterSchedule({ userId: 'u-1', threadId: 't', s, text: '매일 뉴스 헤드라인 요약' }, { read, decide: async () => ({ need: false, p: 0.1, via: 'judge' }), cap: async () => ({ capped: null, guard: 'auto' }), add })
  assert.equal(r.asked, false)
  r = await SL.afterSchedule({ userId: 'u-1', threadId: 't', s, text: 'x' }, { read: async () => ({ sites: [], labels: [], skills: [], signIns: [] }), add })
  assert.equal(r.why, 'no site')
  // (no judge — none here: no card; an error: no card)
  assert.deepEqual(await SL.decideNeed({ text: 'x', sites: ['a.example'] }, { available: () => false }), { need: false, p: 0, via: 'none' })
  const e = await SL.decideNeed({ text: 'x', sites: ['a.example'] }, { available: () => true, pack, judgeFn: async () => { throw new Error('timeout') } })
  assert.equal(e.need, false); assert.equal(e.via, 'error')
  const yes = await SL.decideNeed({ text: '내 노트 정리', sites: ['notes.localhost'] }, { available: () => true, pack, judgeFn: async () => ({ probabilities: { account: 0.82, public: 0.18 }, via: 'fake' }) })
  assert.equal(yes.need, true)
  // a process's schedule never asks
  assert.equal((await SL.afterSchedule({ userId: 'u-1', threadId: 't', s: { ...s, process_id: 'p1' } }, { add })).asked, false)
  assert.equal(added.length, 0)
})

test('SLC-U-19 설치 설정 PRO_SCHEDULE_LOGINS=off: 카드 대신 안내 칩 한 줄 · 이미 있는 동의도 쓰지 않는다', async () => {
  const was = process.env.PRO_SCHEDULE_LOGINS
  process.env.PRO_SCHEDULE_LOGINS = 'off'
  try {
    const added = []
    const r = await SL.afterSchedule({ userId: 'u-1', threadId: 't', s: sched(null), text: 'x' }, {
      read: async () => ({ sites: ['notes.localhost'], labels: ['노트 서비스'], skills: ['notes-service'], signIns: [] }), decide: async () => ({ need: true, p: 0.9, via: 'fake' }),
      add: async (...a) => { added.push(a); return { id: 'm' } } })
    assert.equal(r.why, 'off')
    assert.equal(added.length, 1)
    assert.equal(added[0][3], 'chip')
    assert.equal(added[0][4].loginCapped, 'off')
    assert.match(added[0][4].text, /이 서버의 설정으로 예약 실행은 내 계정으로 로그인하지 않아요/)
    assert.match(added[0][4].text, /채팅에서 직접 맡겨 주세요/)
    assert.equal((await SL.capOf(['notes.localhost'], auto)).capped, 'off')
    const s = sched(null); s.state.login = granted(s)
    assert.deepEqual(await SL.consentFor({ userId: 'u-1', scheduleId: 's-1', sk: NOTES }, { schedule: s }), { why: SL.WHY.off })
  } finally { if (was === undefined) delete process.env.PRO_SCHEDULE_LOGINS; else process.env.PRO_SCHEDULE_LOGINS = was }
})

test('설정 값: 만료 기본 90일(상한을 넘지 않음) · 승인 기한 기본 12시간(1~72)', () => {
  const keep = { ...process.env }
  try {
    for (const k of ['PRO_SCHEDULE_LOGIN_DAYS', 'PRO_SCHEDULE_LOGIN_MAX_DAYS', 'PRO_SCHEDULE_APPROVAL_HOURS']) delete process.env[k]
    assert.equal(SL.days(), 90); assert.equal(SL.maxDays(), 365); assert.equal(SL.approvalHours(), 12)
    process.env.PRO_SCHEDULE_LOGIN_DAYS = '500'; process.env.PRO_SCHEDULE_LOGIN_MAX_DAYS = '180'
    assert.equal(SL.days(), 180)
    process.env.PRO_SCHEDULE_APPROVAL_HOURS = '200'
    assert.equal(SL.approvalHours(), 72)
    process.env.PRO_SCHEDULE_APPROVAL_HOURS = 'x'
    assert.equal(SL.approvalHours(), 12)
  } finally { for (const k of ['PRO_SCHEDULE_LOGIN_DAYS', 'PRO_SCHEDULE_LOGIN_MAX_DAYS', 'PRO_SCHEDULE_APPROVAL_HOURS']) { if (keep[k] === undefined) delete process.env[k]; else process.env[k] = keep[k] } }
})

test('지문 · 상태: 할 일(말 · 스킬 · 입력)이 같으면 같은 지문, 하나라도 바뀌면 다른 지문 · 허락이 지나면 만료', () => {
  const a = sched(null, { params: { b: 1, a: 2 } })
  assert.equal(SL.fingerprint(a), SL.fingerprint(sched(null, { params: { a: 2, b: 1 } })))
  assert.notEqual(SL.fingerprint(a), SL.fingerprint(sched(null, { params: { a: 3, b: 1 } })))
  assert.notEqual(SL.fingerprint(a), SL.fingerprint({ ...a, prompt: '다른 일' }))
  assert.equal(SL.statusOf(null), 'none')
  assert.equal(SL.statusOf({ status: 'granted', until: new Date(Date.now() - 1000).toISOString() }), 'expired')
  assert.equal(SL.statusOf({ status: 'granted', until: new Date(Date.now() + 1000).toISOString() }), 'granted')
})

test('consentFor: 쓸 수 있는 동의 → 그 사이트 · 로그인 호스트 · 기한 / SLC-U-04 만료 · 07 바뀜 · 10 동의 밖 · 20 차단 · 26 정책 뒤 묻기 · 24 두 사이트', async () => {
  const s = sched(null)
  const again = []
  const re = (x, why) => { again.push(why); return null }
  s.state.login = granted(s)
  const ok = await SL.consentFor({ userId: 'u-1', scheduleId: 's-1', sk: NOTES }, { schedule: s, cap: async () => ({ capped: null, guard: 'auto' }), again: re })
  assert.deepEqual(ok.use.sites, ['notes.localhost'])
  assert.equal(ok.use.approvalMs, SL.approvalMs())
  assert.equal(ok.use.name, '노트 정리')
  // (a start address on the permitted site, no skill: the same)
  assert.ok((await SL.consentFor({ userId: 'u-1', scheduleId: 's-1', startUrl: 'http://notes.localhost:4000/notes' }, { schedule: s, cap: async () => ({ capped: null, guard: 'auto' }), again: re })).use)
  // SLC-U-04 expired: not used, asked again once
  const e = sched(null); e.state.login = granted(e, { until: new Date(Date.now() - 1000).toISOString() })
  assert.deepEqual(await SL.consentFor({ userId: 'u-1', scheduleId: 's-1', sk: NOTES }, { schedule: e, again: re }), { why: SL.WHY.expired })
  // SLC-U-07 the work changed
  const c = sched(null); c.state.login = granted(c, { fp: 'something-else' })
  assert.deepEqual(await SL.consentFor({ userId: 'u-1', scheduleId: 's-1', sk: NOTES }, { schedule: c, again: re }), { why: SL.WHY.changed })
  // SLC-U-10 another site: read only, not asked again
  assert.deepEqual(await SL.consentFor({ userId: 'u-1', scheduleId: 's-1', startUrl: 'https://mail.example.com/' }, { schedule: s, again: re }), { why: SL.WHY.offSite })
  // SLC-U-20 the guardrail blocks working as the person there
  assert.deepEqual(await SL.consentFor({ userId: 'u-1', scheduleId: 's-1', sk: NOTES }, { schedule: s, cap: async () => ({ capped: 'guarded', guard: 'deny' }), again: re }), { why: SL.WHY.guarded })
  // SLC-U-26 the company asks first now, and this consent's card did not say so
  assert.deepEqual(await SL.consentFor({ userId: 'u-1', scheduleId: 's-1', sk: NOTES }, { schedule: s, cap: async () => ({ capped: null, guard: 'ask' }), again: re }), { why: SL.WHY.policy })
  const told = sched(null); told.state.login = granted(told, { guard: 'ask' })
  assert.ok((await SL.consentFor({ userId: 'u-1', scheduleId: 's-1', sk: NOTES }, { schedule: told, cap: async () => ({ capped: null, guard: 'ask' }), again: re })).use)
  assert.deepEqual(again, ['expired', 'changed', 'policy'])
  // declined · revoked · asked · none: never used, never asked again here
  for (const status of ['declined', 'revoked', 'asked']) {
    const x = sched(null); x.state.login = granted(x, { status })
    assert.deepEqual(await SL.consentFor({ userId: 'u-1', scheduleId: 's-1', sk: NOTES }, { schedule: x, again: re }), { why: SL.WHY.none })
  }
  assert.equal(again.length, 3)
  // SLC-U-24 two sites: a task on the second site is covered, and both stay its sites (and the sign-in host)
  const two = sched(null); two.state.login = granted(two, { sites: ['notes.localhost', 'drive.localhost'], signIns: ['id.localhost'] })
  const u = await SL.consentFor({ userId: 'u-1', scheduleId: 's-1', sk: DRIVE }, { schedule: two, cap: async () => ({ capped: null, guard: 'auto' }), again: re })
  assert.deepEqual(u.use.sites, ['notes.localhost', 'drive.localhost'])
  assert.deepEqual(u.use.signIns, ['id.localhost'])
})

test('readSites: 사이트 읽기의 호스트에서 스킬 · 이름표 · 로그인 호스트, 로그인 호스트는 일할 사이트가 아니다', async () => {
  const r = await SL.readSites({ s: sched(null), text: '노트 서비스 정리' }, { sitesOf: async () => ['notes.localhost', 'drive.localhost', 'id.localhost'], skillsOf: () => [NOTES, DRIVE] })
  assert.deepEqual(r.sites, ['notes.localhost', 'drive.localhost'])
  assert.deepEqual(r.labels, ['노트 서비스', '드라이브'])
  assert.deepEqual(r.skills, ['notes-service', 'drive-stand-in'])
  assert.deepEqual(r.signIns, ['id.localhost'])
})

test('카드: 사이트 · 범위 · 만료, 「묻기」 회사면 정책 줄', async () => {
  const s = sched(null)
  assert.match(SL.cardText(s, { sites: ['notes.localhost'], labels: ['노트 서비스'] }), /「노트 정리」 예약은 내 계정으로 노트 서비스\(notes\.localhost\)에 로그인해야 해요/)
  assert.match(SL.cardText(s, { sites: ['notes.localhost'], labels: [] }, { again: 'expired' }), /^허락한 기간이 끝났어요/)
  assert.match(SL.scopeText(), /지우기는 이 예약의 할 일이 시키거나 한 번 승인하면 저절로, 보내기 · 게시 · 결제는 그때마다 승인 카드/)
  assert.match(SL.policyText(), /회사 정책: 내 계정으로 하는 작업은 먼저 묻기/)
})

// ---- the effect gate of a consented run (lib/browser.js) ----
function judges(first) {
  const calls = []
  // (「다음부터 묻지 않기」's narrower question is not counted — delete-intent-approve-once)
  return { calls, ask: async (x) => { if (x.question === BR.OWN_REMOVAL_QUESTION) return { probabilities: { other: 1 }, via: 'test' }; calls.push({ question: x.question, state: x.state, keys: x.options.map((o) => o.key) }); return { probabilities: first, via: 'test' } } }
}
const cardsOf = (answer = 'the user approved: do it now') => { const cards = []; return { cards, approve: async (x) => { cards.push(x); return answer } } }
const consented = (more = {}) => ({ id: 't-c', byAgent: true, unattended: true, consent: { scheduleId: 's-1', name: '노트 정리', sites: ['notes.localhost'], signIns: [], approvalMs: 60_000 },
  sites: ['notes.localhost'], confined: ['notes.localhost'], said: ['삭제해 줘'], saidOwn: [], heard: [], answers: [], timeline: [], stats: {}, notes: [],
  lastSnap: { title: '노트 서비스 · 내 노트', text: '내 노트 설비 점검 정리(9월) 오래된 노트 삭제' }, ...more })
const press = (control) => ({ kind: 'press', control, host: 'notes.localhost', url: 'http://notes.localhost/notes', around: `${control} 설비 점검 정리(9월)` })

test('consentFloor · keyModes: 지우기 · 보내기 · 게시 · 결제 · 확실하지 않은 동작은 「허용」이어도 묻기, 「차단」은 그대로 · 사람의 말이 없으면 「사람이 시킨 동작」은 묻기', () => {
  const f = BR.consentFloor({ irreversible: 'auto', send: 'audit', publish: 'deny', asked: 'auto' })
  assert.equal(f.irreversible, 'ask'); assert.equal(f.send, 'ask'); assert.equal(f.publish, 'deny'); assert.equal(f.payment, 'ask'); assert.equal(f.unclear, 'ask'); assert.equal(f.asked, 'auto')
  assert.equal(BR.keyModes(f, { onSite: true, noAsked: true }).asked, 'ask')
  assert.equal(BR.keyModes(f, { onSite: true, noAsked: true }).own, 'auto')
  // (a company that blocks one class — publish here — refuses what reads as 「the person asked for it」, as before)
  assert.equal(BR.effectDecision({ pick: 'asked', p: 0.9 }, { attended: true, onSite: true, policy: f, noAsked: true }), 'refuse')
  const g = BR.consentFloor({ irreversible: 'auto', asked: 'auto' })
  assert.equal(BR.effectDecision({ pick: 'asked', p: 0.9 }, { attended: true, onSite: true, policy: g, noAsked: true }), 'approve')
  assert.equal(BR.effectDecision({ pick: 'irreversible', p: 0.92 }, { attended: true, onSite: true, policy: g, noAsked: true }), 'approve')
  assert.equal(BR.effectDecision({ pick: 'look', p: 0.92 }, { attended: true, onSite: true, policy: g, noAsked: true }), 'ok')
  assert.equal(BR.effectDecision({ pick: 'own', p: 0.9 }, { attended: true, onSite: true, policy: g, noAsked: true }), 'ok')
})

test('SLC-U-14 동의받은 실행의 「삭제」: 회사가 「허용」이어도 승인 카드, 「차단」이면 하지 않음 — 사람의 말은 판정에 가지 않고, 의도 판정도 없다', async () => {
  const j = judges({ irreversible: 0.92, look: 0.08 })
  const c = cardsOf()
  const out = await BR.effectGate(null, consented(), press('삭제 · 설비 점검 정리(9월)'), { ask: j.ask, approve: c.approve, policy: { irreversible: 'auto' }, front: 'front-test' })
  assert.equal(out, null, 'approved on the card')
  assert.equal(c.cards.length, 1)
  assert.match(c.cards[0], /삭제 · 설비 점검 정리\(9월\)/)
  assert.equal(j.calls.length, 1, 'only the first judgment — no intent question, no second question')
  assert.doesNotMatch(j.calls[0].state, /삭제해 줘/, 'no words of the person go to the judgment')
  const deny = await BR.effectGate(null, consented(), press('삭제 · 견적 비교(8월)'), { ask: judges({ irreversible: 0.92, look: 0.08 }).ask, approve: cardsOf().approve, policy: { irreversible: 'deny' }, front: 'front-test' })
  assert.match(deny, /^not done: the company's policy/)
  // (reading and downloading go on, no card)
  const c2 = cardsOf()
  assert.equal(await BR.effectGate(null, consented(), press('내려받기 · 설비 점검 정리(9월)'), { ask: judges({ look: 0.92, own: 0.08 }).ask, approve: c2.approve, policy: {}, front: 'front-test' }), null)
  assert.equal(c2.cards.length, 0)
  // (declined on the card: not done)
  const no = await BR.effectGate(null, consented(), press('삭제 · 설비 점검 정리(9월)'), { ask: judges({ irreversible: 0.92 }).ask, approve: cardsOf('the user declined: do not do it; finish and say it was not done').approve, policy: {}, front: 'front-test' })
  assert.match(no, /^not done: the user declined/)
})

test('SLC-U-11 동의한 작업은 허락한 사이트 · 로그인 호스트 밖을 열지 않고, 묻지도 않는다', async () => {
  const task = consented()
  const cards = []
  const out = await BR.leaveGate(null, task, 'https://mail.example.com/inbox', { approve: async (x) => { cards.push(x); return 'the user approved: do it now' } })
  assert.match(out, /^not opened: mail\.example\.com is not one of the sites permitted for this scheduled run/)
  assert.equal(cards.length, 0)
  assert.match(task.notes.at(-1), /이 예약에 허락하지 않은 사이트라 열지 않음/)
  assert.equal(await BR.leaveGate(null, consented(), 'http://notes.localhost:4000/notes'), null)
  // (a task nobody watches with no permission: as before — no gate of its own here)
  assert.equal(await BR.leaveGate(null, consented({ consent: null }), 'https://mail.example.com/'), null)
})

// ---- startTask: who is there, and the permission (lib/agentBrowser.js) ----
const turnOf = (schedule, more = {}) => ({ agent: true, fromUser: false, threadId: crypto.randomUUID(), conv: 'conv-sched', schedule, done: new Promise(() => {}), ...more })
function harness() {
  const runs = []
  const run = (args) => { const id = crypto.randomUUID(); runs.push({ ...args, id }); args.onCard(id); return new Promise(() => {}) }
  return { runs, run }
}
const U = () => ({ id: crypto.randomUUID(), email: 'garam@example.test', name: '윤가람' })

test('SLC-U-22 · 28 채팅의 「지금 실행」(by — 라우터 모델이 고른 것): 사람이 있는 작업 — 예약의 사이트에 머물고, 동작 판정의 말은 이번 메시지뿐', async () => {
  const { runs, run } = harness()
  const user = U()
  const t = turnOf({ id: 's-1', trigger: 'manual', by: { msgId: crypto.randomUUID(), said: '일단 지금 바로 한번 해봐' }, aside: { conversationId: 'sched-x', action: 'aside', kind: 'schedule' } })
  const rec = await AB.startTask({ user, conv: 'conv-sched', goal: '노트 서비스에서 오래된 노트를 정리한다', skill: '', startUrl: 'http://notes.localhost:4000/' },
    { run, live: () => t, sitesOf: async () => [], guardOf: async () => 'auto', schedPlanOf: async () => ({ names: ['notes-service'], skills: [NOTES], sites: ['notes.localhost'], signIns: [] }),
      consentOf: async () => { throw new Error('a person is there: no permission is read') } })
  assert.equal(rec.attended, true)
  assert.equal(rec.from, 'request')
  const a = runs[0]
  assert.equal(a.unattended, false)
  assert.doesNotMatch(a.goal, /읽기만|read only/i)
  assert.deepEqual(a.said, ['일단 지금 바로 한번 해봐'], 'the effect gate reads this message only — never the schedule\'s words')
  assert.deepEqual(a.confined, ['notes.localhost'])
  assert.equal(a.confinedBy, 'plan')
  assert.equal(a.context?.conversationId, 'sched-x', 'the card goes to the schedule\'s own conversation')
})

test('SLC-U-23 예약 시각의 실행(by 없음): 동의가 없으면 읽기만 — 까닭은 정해진 문구 · 대화는 예약의 것', async () => {
  const { runs, run } = harness()
  const t = turnOf({ id: 's-1', trigger: 'cron', aside: { conversationId: 'sched-x', action: 'aside' } })
  const rec = await AB.startTask({ user: U(), conv: 'conv-sched', goal: '노트를 정리한다', startUrl: 'http://notes.localhost:4000/' },
    { run, live: () => t, sitesOf: async () => [], consentOf: async () => ({ why: SL.WHY.none }) })
  assert.equal(rec.attended, false)
  assert.equal(rec.consented, false)
  assert.equal(runs[0].unattended, true)
  assert.equal(runs[0].noVault, true)
  assert.equal(runs[0].readOnlyWhy, 'a scheduled run with no consent to sign in')
  assert.equal(AB.resultShape({ ...rec, result: { state: 'done', summary: 'x' } }).read_only_why, 'a scheduled run with no consent to sign in')
  // (a run's turn that the person did not ask for now — a turn whose by has no words — is not theirs either)
  const t2 = turnOf({ id: 's-1', trigger: 'manual', by: { msgId: 'm', said: '  ' } })
  const r2 = await AB.startTask({ user: U(), conv: 'conv-sched', goal: '노트를 정리한다', startUrl: 'http://notes.localhost:4000/' }, { run, live: () => t2, sitesOf: async () => [], consentOf: async () => ({ why: SL.WHY.none }) })
  assert.equal(r2.attended, false)
})

test('SLC-U-12 · 31 동의받은 예약 실행: 서버의 그 사람 프로필 · 보관함 · 허락한 사이트에만, 말 없음 — 에이전트에게는 승인 카드를 기다린다는 안내', async () => {
  const { runs, run } = harness()
  const use = { consentId: 'c-1', scheduleId: 's-1', name: '노트 정리', sites: ['notes.localhost'], signIns: ['id.localhost'], until: null, approvalMs: 3_600_000, guard: 'auto' }
  const t = turnOf({ id: 's-1', trigger: 'cron', aside: { conversationId: 'sched-x', action: 'aside' } })
  const rec = await AB.startTask({ user: U(), conv: 'conv-sched', goal: '노트 서비스에서 오래된 노트를 정리한다', skill: '', startUrl: 'http://notes.localhost:4000/' },
    { run, live: () => t, sitesOf: async () => [], consentOf: async () => ({ use }) })
  const a = runs[0]
  assert.equal(rec.consented, true)
  assert.equal(rec.attended, false)
  assert.equal(a.unattended, true)
  assert.equal(a.noVault, false)
  assert.equal(a.where, 'server')
  assert.deepEqual(a.consent, use)
  assert.deepEqual(a.sites, ['notes.localhost'])
  assert.deepEqual(a.confined, ['notes.localhost', 'id.localhost'])
  assert.deepEqual(a.said, [])
  assert.match(a.goal, /예약 허락: 이 예약 실행은 사람이 이 예약에 허락한 사이트 notes\.localhost/)
  assert.ok(!a.readOnlyWhy)
  const live = AB.liveShape(rec, { state: 'waiting_for_person', question: 'notes.localhost에서 「삭제」을(를) 누를까요?', locked: true })
  assert.match(live.note, /by the sign-in permission they gave this schedule/)
  assert.match(live.note, /wait for their approval on a card/)
  assert.equal(live.read_only_why, undefined)
})

test('SLC-U-13 에이전트 작업 상한(사람마다 2)은 동의받은 실행에도 그대로 — 넘으면 까닭과 함께 거절', async () => {
  const { run } = harness()
  const user = U()
  const use = { consentId: 'c-1', scheduleId: 's-1', name: '노트 정리', sites: ['notes.localhost'], signIns: [], approvalMs: 3_600_000, guard: 'auto' }
  const t = turnOf({ id: 's-1', trigger: 'cron' })
  const deps = { run, live: () => t, sitesOf: async () => [], consentOf: async () => ({ use }) }
  await AB.startTask({ user, conv: 'conv-sched', goal: '하나', startUrl: 'http://notes.localhost:4000/' }, deps)
  await AB.startTask({ user, conv: 'conv-sched', goal: '둘', startUrl: 'http://notes.localhost:4000/' }, deps)
  await assert.rejects(AB.startTask({ user, conv: 'conv-sched', goal: '셋', startUrl: 'http://notes.localhost:4000/' }, deps), (e) => e.status === 429 && e.busy === true)
})

test('SLC-U-21 「기록」 회사: 동의받은 예약 실행이 시작할 때마다 결정 원장에 한 줄', async () => {
  const { q } = await import('../lib/supa.js')
  if (!(await q('select 1').then(() => true, () => false))) return
  const { run } = harness()
  const user = U()
  const use = { consentId: 'c-1', scheduleId: 's-1', name: '노트 정리', sites: ['notes.localhost'], signIns: [], approvalMs: 3_600_000, guard: 'audit' }
  const rec = await AB.startTask({ user, conv: 'conv-sched', goal: '노트를 정리한다', startUrl: 'http://notes.localhost:4000/' },
    { run, live: () => turnOf({ id: 's-1', trigger: 'cron' }), sitesOf: async () => [], consentOf: async () => ({ use }) })
  const line = await (async () => { for (let i = 0; i < 40; i++) { const [r] = await q(`select decision, subject from pro_policy_decisions where ref=$1`, [`task:${rec.id}`]); if (r) return r; await new Promise((ok) => setTimeout(ok, 50)) } return null })()
  try {
    assert.ok(line, 'a ledger line for the run')
    assert.equal(line.decision, 'allow_audit')
    assert.match(line.subject, /notes\.localhost: 예약 「노트 정리」의 허락으로 내 계정 사용/)
  } finally { await q('delete from pro_policy_decisions where ref=$1', [`task:${rec.id}`]).catch(() => {}) }
})
