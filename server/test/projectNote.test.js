// 프로젝트 계획(lib/projectNote.js · 방 판정 lib/roomRules.js · 앞단 계획 lib/turnPlan.js) — DB · 모델 없이. 스펙 openspec/specs/project-room
// 「프로젝트 계획」 · room-rules 「계획에 넣는 말은 규칙을 덮어쓰지 않는다」, 설계 turnplan §4 · P2.
//   PP-U-01 모양: 길이 · 개수 · 종류, 등록되지 않은 ref 는 비움, 등록된 스킬의 이름 · 표시 이름 그대로면 그 스킬
//   PP-U-02 고정한 항목은 모델이 고치거나 빼도 낱말 그대로 제자리에
//   PP-U-03 1,200자를 넘으면 고정하지 않은 가장 오래된 「정한 것」부터 빠지고 고정한 것은 남음
//   PP-U-04 바뀐 것(diff) · 칩의 글 · 되돌리기(undoOn)
//   PP-U-05 사람이 고친 항목은 고정, 그대로 둔 것은 표시를 그대로
//   PP-U-06 방 판정: 보기에 「계획에 넣기」(plan), 상태에 계획의 목적 · 지킬 것과 지금 규칙, plan 은 0.7 에서 따른다
//   PP-U-07 규칙 받아 적기는 계획과 최근 대화를 함께 읽는다(한 문장만이 아니라)
//   PP-U-08 규칙 실행의 할 일에 계획이 붙는다
//   PP-U-09 앞단 계획: 프로젝트 방이면 계획을 배경으로 받고 memory 를 답한다, 아니면 예전 그대로
//   PP-U-10 판단 코드에 사이트 이름 · 낱말 목록이 없고, 질문 · 보기 · 프롬프트는 스킬 파일에 한국어 · 영어로 있다
//   PP-U-22 브라우저 습관(habits, M-1204-12): 모양(사이트 · 어떻게 · 누가 · 언제), 계획을 고치는 모델은 쓰지도 지우지도 읽지도 않음, 계획의 글
//           (noteText — 모든 프롬프트가 읽는 것)에는 없음(독립 검토), 작업에는 사이트와 함께(habitList), 사람이 고치면 고정
//   PP-U-23 (독립 검토) 습관은 글과 사이트로 하나(바뀐 것 · 되돌리기 · 얹기), 어디서 왔는지는 서버의 것, 되돌리거나 뺀 습관은 남아 다시 배우지 않는다 —
//           (확인 검토) 되돌린 습관 100개, 새 줄은 남아 있는 습관의 출처를 빌리지 못함, 시트의 사이트는 스킬의 주소(로그인 사이트 제외)
//   cd server && node --test test/projectNote.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import http from 'node:http'
import { buyJudge, buys } from './buyJudge.mjs'

const listen = (handler) => new Promise((r) => { const s = http.createServer(handler); s.listen(0, '127.0.0.1', () => r(s)) })
const body = (req) => new Promise((r) => { let raw = ''; req.on('data', (c) => { raw += c }); req.on('end', () => r(JSON.parse(raw || '{}'))) })
const reply = (res, v) => { res.writeHead(200, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(v)) }
const judged = []
const judgeCalls = []
const judgeServer = await listen(async (req, res) => { const b = await body(req); judgeCalls.push(b); reply(res, { probabilities: judged.shift() || { other: 1 }, model: 'scripted' }) })
const answers = []
const llmCalls = []
const llmServer = await listen(async (req, res) => { const b = await body(req); llmCalls.push(b); reply(res, { choices: [{ message: { role: 'assistant', content: answers.shift() ?? '{}' }, finish_reason: 'stop' }] }) })
const skillsDir = fs.mkdtempSync(path.join(os.tmpdir(), 'project-plan-skills-'))
fs.mkdirSync(path.join(skillsDir, 'fake-notes'))
fs.writeFileSync(path.join(skillsDir, 'fake-notes', 'SKILL.md'), `---
name: fake-notes
description: 시험용 노트 사이트에서 링크로 요약 카드와 오디오를 만든다.
metadata:
  runs_in: browser
  label: Fake Notes
  start_url: https://notes.example/
---
본문.
`)
process.env.PRO_JUDGE_URL = `http://127.0.0.1:${judgeServer.address().port}/judge`
process.env.PRO_JUDGE_LLM = '0'
process.env.PRO_LLM_BASE_URL = `http://127.0.0.1:${llmServer.address().port}`
process.env.PRO_LLM_API_KEY = 'test'
process.env.PRO_BROWSER_SKILLS_DIR = skillsDir
const N = await import('../lib/projectNote.js')
const R = await import('../lib/roomRules.js')
const TP = await import('../lib/turnPlan.js')
const { withLang } = await import('../lib/lang.js')
const { pool } = await import('../lib/supa.js')
after(async () => {
  judgeServer.close(); llmServer.close()
  fs.rmSync(skillsDir, { recursive: true, force: true })
  await pool.end().catch(() => {})
})

const long = (c, n) => c.repeat(n)

test('PP-U-01 모양: 길이 · 개수 · 종류 — 등록되지 않은 ref 는 비우고, 등록된 스킬의 이름이나 표시 이름 그대로면 그 스킬', () => {
  const n = N.normalize({
    intent: long('가', 300),
    deliverables: ['슬라이드', '슬라이드', '팟캐스트', 'a', 'b', 'c', 'd'],
    tools: [{ name: 'Fake Notes', kind: 'service', ref: '', how: long('나', 200) }, { name: '외부 서비스', kind: 'browser_skill', ref: 'no-such-skill' }, { name: 'fake-notes' }, { name: '' },
      ...Array.from({ length: 5 }, (_, i) => ({ name: `도구${i}` }))],
    constraints: [long('다', 200)], decisions: 'not a list',
  })
  assert.equal(n.intent.length, 200)
  assert.deepEqual(n.deliverables.map((x) => x.text), ['팟캐스트', 'a', 'b', 'c', 'd'], '같은 항목은 한 번, 5개까지(오래된 것부터 빠짐)')
  assert.equal(n.tools.length, 8)
  assert.equal(N.normalize({ tools: Array.from({ length: 10 }, (_, i) => ({ name: `도구${i}` })) }).tools[0].name, '도구2', '8개를 넘으면 오래된 것부터')
  assert.deepEqual(n.tools[0], { name: 'Fake Notes', kind: 'browser_skill', ref: 'fake-notes', how: long('나', 120) }, '표시 이름 그대로 → 그 스킬, how 120자')
  assert.deepEqual(n.tools[1], { name: '외부 서비스', kind: 'browser_skill', ref: '', how: '' }, '등록되지 않은 ref 는 비움')
  assert.equal(n.tools[2].ref, 'fake-notes')
  assert.equal(n.constraints[0].text.length, 120)
  assert.deepEqual(n.decisions, [])
  assert.equal(N.skillLabel('fake-notes'), 'Fake Notes')
  assert.ok(N.isEmpty(N.normalize(null)))
})

test('PP-U-02 고정한 항목은 모델이 고치거나 빼도 낱말 그대로 제자리에 남는다', () => {
  const prev = N.normalize({ intent: '링크를 노트 사이트 오디오로', intentPinned: true,
    constraints: [{ text: 'A 사이트의 글은 내 계정으로 인쇄해 PDF 로 넣는다', pinned: true }, { text: '오래된 조건' }],
    tools: [{ name: 'Fake Notes', ref: 'fake-notes', how: '서버 브라우저로', pinned: true }] })
  const model = N.normalize({ intent: '다른 목적', constraints: ['A 사이트의 글은 PDF 로 (고쳐 씀)', '새 조건'], tools: [{ name: 'Fake Notes', ref: 'fake-notes', how: '바뀐 쓰임' }, { name: '새 도구' }] })
  const next = N.keepPinned(model, prev)
  assert.equal(next.intent, '링크를 노트 사이트 오디오로')
  assert.equal(next.intentPinned, true)
  assert.deepEqual(next.constraints, [{ text: 'A 사이트의 글은 내 계정으로 인쇄해 PDF 로 넣는다', pinned: true }, { text: 'A 사이트의 글은 PDF 로 (고쳐 씀)' }, { text: '새 조건' }])
  assert.deepEqual(next.tools[0], { name: 'Fake Notes', kind: 'browser_skill', ref: 'fake-notes', how: '서버 브라우저로', pinned: true })
  assert.equal(next.tools[1].name, '새 도구')
  // (the marks the model was shown are not kept as words)
  const echoed = N.keepPinned(N.normalize({ constraints: ['A 사이트의 글은 내 계정으로 인쇄해 PDF 로 넣는다 (고정)'] }), prev)
  assert.equal(echoed.constraints.filter((x) => x.text.startsWith('A 사이트')).length, 1)
  assert.ok(N.noteForModel(prev).includes('(고정)'))
})

test('PP-U-03 1,200자를 넘으면(프롬프트에 넣을 때만) 고정하지 않은 가장 오래된 「정한 것」부터 빠지고 고정한 항목은 남는다', () => {
  const note = N.normalize({ intent: '목적', constraints: Array.from({ length: 6 }, (_, i) => ({ text: `지킬 것 ${i} ${long('라', 100)}`, pinned: i === 0 })),
    decisions: Array.from({ length: 6 }, (_, i) => ({ text: `정한 것 ${i} ${long('마', 100)}`, pinned: i === 0 })) })
  const fitted = N.fit(note, 1200)
  const text = N.noteText(note)
  assert.ok(text.length <= 1200, `${text.length}`)
  assert.ok(text.includes('정한 것 0'), '고정한 정한 것은 남는다')
  assert.ok(text.includes('지킬 것 0'), '고정한 지킬 것은 남는다')
  assert.ok(!text.includes('정한 것 1 '), '가장 오래된 고정 안 한 정한 것이 먼저 빠진다')
  assert.ok(fitted.decisions.length < 6)
  assert.equal(fitted.decisions[0].text.startsWith('정한 것 0'), true)
  // a short note is not cut at all
  assert.equal(N.fit(N.normalize({ intent: '짧음', decisions: ['하나'] })).decisions.length, 1)
  assert.equal(N.noteText(N.emptyNote()), '', '빈 계획은 아무 글도 붙이지 않는다')
})

test('PP-U-04 바뀐 것 · 칩의 글 · 되돌리기', () => {
  const a = N.normalize({ intent: '목적', constraints: ['하나'] })
  const b = N.normalize({ intent: '목적', constraints: ['하나', '둘'], tools: [{ name: 'Fake Notes', ref: 'fake-notes', how: '서버 브라우저로 오디오를 만든다' }] })
  const d = N.diff(a, b)
  assert.ok(N.changed(d))
  assert.deepEqual(d.added.constraints, ['둘'])
  assert.equal(d.added.tools[0].name, 'Fake Notes')
  // (people see the plan as 「프로젝트 원칙」 — 2026-12-04)
  assert.equal(N.changeText(d), '원칙에 넣었어요: 둘 외 1개')
  assert.equal(N.changeText(N.diff(a, N.normalize({ intent: '새 목적', constraints: ['하나'] }))), '원칙의 목적을 바꿨어요: 새 목적')
  assert.equal(N.changeText(N.diff(b, a)), '원칙에서 뺐어요: 둘 외 1개')
  assert.equal(N.changeText(N.diff(N.normalize({ tools: b.tools }), N.emptyNote())), '원칙에서 뺐어요: Fake Notes — 서버 브라우저로 오디오를 만든다')
  assert.equal(withLang('en', () => N.changeText(d)), 'Added to the principles: 둘 and 1 more')
  assert.ok(!N.changed(N.diff(a, N.normalize({ intent: ' 목적 ', constraints: ['하나'] }))))
  // undone on a note that changed since: only what that change did is taken back
  const later = N.normalize({ ...b, decisions: ['나중에 정한 것'] })
  const u = N.undoOn(later, d)
  assert.deepEqual(u.constraints.map((x) => x.text), ['하나'])
  assert.deepEqual(u.tools, [])
  assert.deepEqual(u.decisions.map((x) => x.text), ['나중에 정한 것'])
  const back = N.undoOn(N.normalize({ intent: '새 목적' }), N.diff(N.normalize({ intent: '목적', constraints: ['빠진 것'] }), N.normalize({ intent: '새 목적' })))
  assert.equal(back.intent, '목적')
  assert.deepEqual(back.constraints.map((x) => x.text), ['빠진 것'])
})

test('PP-U-05 사람이 고친 항목은 고정되고, 그대로 둔 항목은 표시가 그대로', () => {
  const prev = N.normalize({ intent: '목적', constraints: ['그대로 둘 것', { text: '이미 고정', pinned: true }], tools: [{ name: 'Fake Notes', ref: 'fake-notes', how: '쓰임' }] })
  const edited = N.markEdited(N.normalize({ intent: '목적', constraints: ['그대로 둘 것', '이미 고정', '사람이 쓴 것'], tools: [{ name: 'Fake Notes', ref: 'fake-notes', how: '바꾼 쓰임' }] }), prev)
  assert.equal(edited.intentPinned, undefined, '목적은 그대로 → 고정 아님')
  assert.deepEqual(edited.constraints, [{ text: '그대로 둘 것' }, { text: '이미 고정', pinned: true }, { text: '사람이 쓴 것', pinned: true }])
  assert.equal(edited.tools[0].pinned, true)
  assert.equal(N.markEdited(N.normalize({ intent: '바꾼 목적' }), prev).intentPinned, true)
})

const RULE = { id: 'm1', said: '…', action: '이 링크나 파일로 노트 사이트 요약 카드를 만든다', skill: 'fake-notes', runs: 0 }
const PLAN = N.normalize({ intent: '링크 · 파일을 노트 사이트의 요약 카드와 오디오로', constraints: ['A 사이트의 글은 내 계정으로 인쇄해 PDF 로 넣는다'], decisions: ['오디오는 한국어'] })

test('PP-U-06 방 판정: 보기에 「계획에 넣기」, 상태에 계획의 목적 · 지킬 것과 지금 규칙 — plan 은 0.7 에서 따른다', async () => {
  assert.deepEqual(R.roomOptions(RULE, { plan: true }).map((o) => o.key), ['set_rule', 'plan', 'milestone', 'run_rule', 'other'])
  assert.deepEqual(R.roomOptions(null, { plan: true, tasks: true }).map((o) => o.key), ['set_rule', 'plan', 'milestone', 'steer', 'other'])
  assert.deepEqual(R.roomOptions(RULE).map((o) => o.key), ['set_rule', 'run_rule', 'other'], '계획 없이 읽으면 예전 보기')
  const labels = Object.fromEntries(R.roomOptions(RULE, { plan: true }).map((o) => [o.key, o.label]))
  // (2026-12-06 rules-only-when-meant: the option says what the person sees — 「원칙에 넣기」, said to put it in or a standing rule)
  assert.match(labels.plan, /원칙에 넣기/)
  assert.match(labels.set_rule, /통째로/)
  assert.match(withLang('en', () => R.roomOptions(RULE, { plan: true }).find((o) => o.key === 'plan').label), /into the principles/)
  const s = R.roomState({ rule: RULE, text: '이번 말', plan: PLAN })
  assert.ok(s.includes(PLAN.intent), '계획의 목적')
  assert.ok(s.includes(PLAN.constraints[0].text), '계획의 지킬 것')
  assert.ok(s.includes(RULE.action), '지금 규칙')
  assert.ok(!s.includes('오디오는 한국어'), '정한 것은 판정에 넣지 않는다(목적 · 지킬 것만)')
  assert.match(R.roomState({ rule: null, text: 'x', plan: null }), /아직 계획이 없다/)
  assert.ok(!R.roomState({ rule: null, text: 'x' }).includes('계획'), '계획 없이 읽으면 예전 상태')
  assert.equal(R.roomPick({ plan: 0.7, set_rule: 0.2 }, { rule: RULE, plan: true }), 'plan')
  assert.equal(R.roomPick({ plan: 0.69, set_rule: 0.2 }, { rule: RULE, plan: true }), 'other')
  assert.equal(R.roomPick({ plan: 0.9 }, { rule: RULE }), 'other', '보기에 없던 plan 은 따르지 않는다')
  assert.equal(R.roomPick({ set_rule: 0.8, plan: 0.1 }, { rule: RULE, plan: true, tasks: true }), 'other', '작업 중에는 규칙을 0.85 에서만')

  judged.push({ set_rule: 0.04, plan: 0.91, run_rule: 0.03, other: 0.02 })
  const n = judgeCalls.length
  const r = await R.readRoom({ rule: RULE, text: 'A 사이트의 글은 앞으로 내 계정으로 인쇄해 PDF 로 넣어야 해', plan: PLAN })
  assert.equal(judgeCalls.length, n + 1, '판정은 한 번')
  assert.equal(r.pick, 'plan')
  const call = judgeCalls.at(-1)
  assert.deepEqual(call.options.map((o) => o.key), ['set_rule', 'plan', 'milestone', 'run_rule', 'other'])
  assert.ok(call.state.includes(PLAN.intent) && call.state.includes(RULE.action))
  assert.equal(call.question, R.ROOM_QUESTION())
})

test('PP-U-07 규칙 받아 적기는 계획과 최근 대화를 함께 읽는다 — 앞서 이름을 댄 도구를 이 문장이 빼먹어도', async () => {
  answers.push(JSON.stringify({ action: '이 링크로 노트 사이트에서 요약 카드와 오디오를 만든다', skill: 'fake-notes' }))
  const n = llmCalls.length
  const a = await R.ruleAction({ text: '앞으로 여기 주는 링크는 다 그렇게 해 줘', note: PLAN, recent: ['사람: 노트 사이트로 오디오 만들어 줘', '비서: 서버 브라우저에서 노트 사이트로 만들었어요.'] })
  assert.equal(llmCalls.length, n + 1, '모델 호출은 한 번')
  assert.deepEqual(a, { action: '이 링크로 노트 사이트에서 요약 카드와 오디오를 만든다', skill: 'fake-notes' })
  const sys = llmCalls.at(-1).messages[0].content, user = llmCalls.at(-1).messages[1].content
  assert.match(sys, /그 대화에서 읽는다/)
  assert.ok(user.startsWith('정한 말: 앞으로 여기 주는 링크는 다 그렇게 해 줘'))
  assert.ok(user.includes('[프로젝트 원칙(계획)]') && user.includes(PLAN.intent))
  assert.ok(user.includes('최근 대화(오래된 것부터)') && user.includes('사람: 노트 사이트로 오디오 만들어 줘'))
  // (one sentence alone: as before — the sentence is the whole message)
  answers.push(JSON.stringify({ action: '이 파일을 요약한다', skill: '' }))
  await R.ruleAction('올리는 파일은 요약해 줘')
  assert.equal(llmCalls.at(-1).messages[1].content, '올리는 파일은 요약해 줘')
})

test('PP-U-08 규칙 실행의 할 일: 규칙의 일 + 준 것 + 첨부 — 계획은 할 일에 섞이지 않는다(배경으로 따로)', () => {
  const plan = N.noteText(PLAN)
  const g = R.roomGoal(RULE.action, 'https://a.example/x', [{ name: '메모.pdf' }])
  assert.deepEqual(g.split('\n'), [RULE.action, '사용자가 이 방에 준 것: https://a.example/x', '첨부 파일: 메모.pdf'])
  assert.ok(!g.includes('[프로젝트 원칙(계획)]'))
  assert.ok(plan.startsWith('[프로젝트 원칙(계획)]') && plan.includes('지킬 것:\n- A 사이트의 글은'))
  assert.equal(R.roomGoal(RULE.action, 'https://a.example/y').split('\n').length, 2)
})

test('PP-U-09 앞단 계획: 프로젝트 방은 계획을 배경으로 받고 memory 를 답한다 — 아니면 예전 그대로', () => {
  const plain = TP.frontMessages({ text: 'https://a.example/x' })
  assert.ok(!plain[0].content.includes('memory'), '프로젝트가 아니면 memory 를 묻지 않는다')
  const note = N.noteText(PLAN)
  const m = TP.frontMessages({ text: 'https://a.example/x', project: true, note })
  assert.match(m[0].content, /"memory": true\|false/)
  assert.match(m[0].content, /The project plan, when given, is background/)
  assert.ok(m[1].content.startsWith(note), '계획이 메시지 앞에')
  assert.ok(m[1].content.includes('The message now:\nhttps://a.example/x'))
  assert.equal(TP.readPlan({ understood: '알겠어요', steps: ['a', 'b'], memory: true }).memory, true)
  assert.equal(TP.readPlan({ understood: '알겠어요', steps: ['a', 'b'], memory: 'yes' }).memory, undefined)
})

test('PP-U-10 판단 코드에 사이트 이름 · 낱말 목록이 없고, 질문 · 보기 · 프롬프트는 스킬 파일에 한국어 · 영어로 있다', async () => {
  for (const f of ['../lib/projectNote.js', '../lib/roomRules.js', '../routes/projectNote.js']) {
    const src = fs.readFileSync(new URL(f, import.meta.url), 'utf8')
    const hit = src.match(/notebook|노트북|youtu|유튜브|medium|미디엄|powerpoint|파워포인트/i)
    assert.ok(!hit, `${f}: '${hit?.[0]}'`)
    assert.ok(!src.includes('https?:\\/\\/'), `${f}: 링크를 정규식으로 찾지 않는다`)
  }
  const sk = await N.planSkill()
  assert.equal(sk.name, 'project-plan')
  for (const p of ['update', 'update-en', 'backfill', 'backfill-en', 'add', 'add-en']) assert.ok(sk.prompts[p]?.length > 100, p)
  for (const lang of ['ko', 'en']) {
    for (const k of ['set_rule', 'plan', 'milestone', 'run_rule', 'steer', 'other']) assert.ok(sk.rules.room.options[lang][k], `${lang}.${k}`)
    assert.ok(sk.rules.room.question[lang])
  }
  // (the bundled labels of the options that were in the code before are kept word for word)
  assert.equal(sk.rules.room.options.ko.run_rule, '이 방의 규칙대로 처리하라고 건넨 것이다(규칙의 대상인 링크나 파일)')
  assert.equal(N.promptOf(sk, 'add'), sk.prompts.add)
  assert.equal(withLang('en', () => N.promptOf(sk, 'add')), sk.prompts['add-en'])
})

test('PP-U-11 바뀐 기록의 한 줄: 무엇이(글) · 누가 · 종류 · 보낸 메시지 · 바뀐 항목(되돌리기가 쓰는 것)', () => {
  const d = N.diff(N.normalize({ constraints: ['하나'] }), N.normalize({ constraints: ['하나', '둘'], deliverables: ['MP3'] }))
  const c = N.changeOf(d, { kind: 'add', by: 'person', from: { messageId: '11111111-1111-4111-8111-111111111111', text: '앞으로 둘도 지키자' } })
  // (when it was made and what was before it are the change row's own: at, detail.before — projectNoteStore.integration PNS-I-01)
  assert.equal(c.kind, 'add')
  assert.equal(c.by, 'person')
  assert.equal(c.text, '원칙에 넣었어요: MP3 외 1개')
  assert.deepEqual(c.from, { messageId: '11111111-1111-4111-8111-111111111111', text: '앞으로 둘도 지키자' })
  assert.deepEqual(c.added, { deliverables: ['MP3'], constraints: ['둘'] })
  assert.equal(N.changeOf(d, { kind: 'edit', by: 'person' }).text, '직접 고쳤어요: MP3 외 1개')
  assert.equal(N.changeOf(d, { kind: 'edit', by: 'person' }).from, undefined, '직접 고친 것은 보낸 메시지가 없다')
  assert.equal(N.changeOf(N.diff(null, N.normalize({ intent: '목적' })), { kind: 'backfill', by: 'assistant' }).text, '프로젝트 원칙을 채웠어요: 목적')
  // what a revert takes back is the change itself: the plan without it, later changes kept
  const later = N.normalize({ constraints: ['하나', '둘', '셋'], deliverables: ['MP3'] })
  assert.deepEqual(N.undoOn(later, c).constraints.map((x) => x.text), ['하나', '셋'])
  assert.deepEqual(N.undoOn(later, c).deliverables, [])
})

test('PP-U-12 (검토 #10) 고정한 항목은 1,200자를 넘어도 프롬프트에서 잘리지 않는다 — 고정하지 않은 것을 먼저 줄이고 뺀다', () => {
  const pinnedOnes = Array.from({ length: 6 }, (_, i) => ({ text: `고정한 정한 것 ${i} ${long('바', 100)}`, pinned: true }))
  const note = N.normalize({ intent: long('목', 180), constraints: pinnedOnes.map((x) => ({ ...x, text: x.text.replace('정한', '지킬') })), decisions: pinnedOnes,
    tools: [{ name: '긴 도구', how: long('쓰', 120) }] })
  const t = N.noteText(note)
  for (const x of [...note.constraints, ...note.decisions]) assert.ok(t.includes(x.text), '고정한 항목은 모두 그대로')
  assert.ok(t.length > 1200, '고정한 것만으로 넘으면 넘긴 채로(잘라 내지 않는다)')
  assert.ok(!t.includes('긴 도구'), '고정하지 않은 도구는 먼저 빠진다')
  assert.ok(!t.endsWith('…') || t.includes('목목'), '끝을 잘라 내지 않는다')
})

test('PP-U-13 (검토 #3 · #10) 모델의 답: 고정 표시는 받지 않고, 빠뜨린 칸은 그대로, 한꺼번에 여럿을 지우는 답은 받지 않는다 · 다른 변경 위에 얹기', () => {
  const a = N.fromModel({ intent: '목적', intentPinned: true, pinned: true, constraints: [{ text: '하나', pinned: true }, '둘'], tools: [{ name: 'X', pinned: true }] })
  assert.equal(a.intentPinned, undefined)
  assert.deepEqual(a.constraints, [{ text: '하나' }, '둘'])
  assert.deepEqual(a.tools, [{ name: 'X' }])
  assert.equal(N.normalize(a).intentPinned, undefined)
  assert.ok(N.normalize(a).constraints.every((x) => !x.pinned), '처음 채우기(앞 계획 없음)에서도 모델은 고정하지 못한다')
  const prev = N.normalize({ intent: '원래 목적', constraints: ['가', '나', '다'], decisions: ['라'] })
  // {intent} only: the lists stay as they were
  const kept = N.normalize(N.keepMissing({ intent: '새 목적' }, prev))
  assert.equal(kept.intent, '새 목적')
  assert.deepEqual(kept.constraints.map((x) => x.text), ['가', '나', '다'])
  assert.deepEqual(kept.decisions.map((x) => x.text), ['라'])
  // three of four items out at once: not taken; one out: taken
  assert.equal(N.dropsTooMuch(prev, N.diff(prev, N.normalize({ intent: '원래 목적', constraints: [] }))), true)
  assert.equal(N.dropsTooMuch(prev, N.diff(prev, N.normalize({ intent: '원래 목적', constraints: ['가', '나'], decisions: ['라'] }))), false)
  // a change put onto a plan that moved on: what it added comes in, what came meanwhile stays
  const d = N.diff(prev, N.normalize({ ...prev, tools: [{ name: 'Fake Notes', ref: 'fake-notes' }] }))
  const meanwhile = N.normalize({ ...prev, decisions: ['라', '사람이 그사이 더한 것'] })
  const on = N.applyOn(meanwhile, d)
  assert.deepEqual(on.decisions.map((x) => x.text), ['라', '사람이 그사이 더한 것'])
  assert.equal(on.tools[0].ref, 'fake-notes')
  assert.equal(N.applyOn(prev, N.diff(prev, N.normalize({ ...prev, intent: '바꾼 목적' })), { pin: true }).intentPinned, true)
})

test('PP-U-14 (검토 #1) 브라우저 작업의 계획은 배경 — 구매를 말하는 계획이어도 할 일(goal)의 구매 판단은 할 일만 본다', async () => {
  const B = await import('../lib/browser.js')
  const goal = '이 링크로 노트 사이트에서 요약 카드를 만든다\n사용자가 이 방에 준 것: https://a.example/x'
  const plan = N.noteText(N.normalize({ intent: '필요한 소모품을 바로 구매하고 정기 구독까지 해 두는 프로젝트', constraints: ['결제까지 해 줘'] }))
  assert.equal(await buys(B, goal), false)
  assert.equal(await buys(B, `${goal}\n\n${plan}`), true, '예전처럼 할 일에 계획을 붙이면 구매로 읽혔다')
  // the background note says it is context only and asks nothing — and it is never what asksToBuy reads
  const bg = B.backgroundNote(plan)
  assert.match(bg, /not part of the goal/)
  assert.ok(bg.includes('필요한 소모품을 바로 구매'))
})

test('PP-U-15 (2차 B · E) 구매 단추는 사람이 시킨 말이 정한다 · 두 항목짜리 계획을 다 지우는 답은 받지 않는다 · 브라우저 배경은 고정 항목을 자르지 않는다', async () => {
  const B = await import('../lib/browser.js')
  const goal = '이 링크의 소모품을 장바구니에 담아 구매한다'
  // the person's words do not ask to buy (a bare link, a rule that said 「정리해 줘」): any purchase control needs approval
  assert.equal(await B.purchaseGate({ goal, said: ['https://shop.example/x', '여기 올리는 링크는 다 정리해 줘'] }, '바로 구매', { ask: buyJudge }), 'approve')
  assert.equal(await B.purchaseGate({ goal, said: [''] }, '구독하기', { ask: buyJudge }), 'approve', '파일만 보낸 말도(말이 없음) 구매를 시킨 것이 아니다')
  // the person asked to buy: a buy control is pressed, a payment still asks
  assert.equal(await B.purchaseGate({ goal, said: ['이거 사 줘 https://shop.example/x'] }, '바로 구매', { ask: buyJudge }), 'ok')
  assert.equal(await B.purchaseGate({ goal, said: ['이거 사 줘'] }, '결제하기', { ask: buyJudge }), 'approve')
  // what they told it while it ran counts as theirs
  assert.equal(await B.purchaseGate({ goal, said: ['https://shop.example/x'], heard: ['이거 구매해 줘'] }, '바로 구매', { ask: buyJudge }), 'ok')
  // the goal does not ask to buy: refused whatever was said
  assert.equal(await B.purchaseGate({ goal: '이 링크를 요약한다', said: ['사 줘'] }, '바로 구매', { ask: buyJudge }), 'refuse')
  // no person's words started it (a schedule, a process step): the goal they set up decides, as before
  assert.equal(await B.purchaseGate({ goal }, '바로 구매', { ask: buyJudge }), 'ok')
  assert.equal(B.personWords({ goal }), null)
  // a 2-item plan wiped by an answer: not taken
  const small = N.normalize({ intent: '목적', constraints: ['가'], decisions: ['나'] })
  assert.equal(N.dropsTooMuch(small, N.diff(small, N.normalize({ intent: '목적' }))), true)
  assert.equal(N.dropsTooMuch(small, N.diff(small, N.normalize({ intent: '목적', decisions: ['나'] }))), false, '하나를 빼는 것은 받는다')
  // the browser's background keeps every pinned item (they can pass 1,500 characters)
  const pin = (w) => Array.from({ length: 6 }, (_, i) => ({ text: `${w} ${i} ${'가'.repeat(110)}`, pinned: true }))
  const big = N.normalize({ intent: '목적', constraints: pin('지킬 것'), decisions: pin('정한 것') })
  const bg = B.backgroundNote(N.noteText(big))
  assert.ok(N.noteText(big).length > 1500)
  for (const x of [...big.constraints, ...big.decisions]) assert.ok(bg.includes(x.text), '고정 항목은 모두')
})


// 2026-12-04 녹화: 「여기 산출물이라고 표현하기 보다는 프로젝트 원칙? 이런식으로 가는게 좋을 것 같고」 — 사람이 보는 이름은 「프로젝트 원칙」,
// 모델이 받는 머리는 「[프로젝트 원칙(계획)]」(프롬프트 · 스킬이 말하는 「계획」과 같은 것), 사람에게는 「프로젝트 원칙」이라 부른다
test('PP-U-16 사람에게는 「프로젝트 원칙」: 칩 · 기록의 글은 「원칙」, 모델이 받는 머리는 「[프로젝트 원칙(계획)]」(영어 「[Project principles (plan)]」)', () => {
  const note = N.normalize({ intent: '가람컨설팅과의 컨설팅 계약서 초안을 정리한다', constraints: ['날인은 MOU 다음'] })
  const text = N.noteText(note)
  assert.equal(N.PLAN_HEAD.ko, '[프로젝트 원칙(계획)]')
  assert.ok(text.startsWith('[프로젝트 원칙(계획)] '), text.slice(0, 40))
  assert.ok(text.includes('사람에게는 「프로젝트 원칙」이라 부른다'), '모델이 사람에게 쓰는 이름')
  assert.ok(!text.includes('[프로젝트 계획]'), '옛 머리는 쓰지 않는다')
  const en = withLang('en', () => N.noteText(note))
  assert.ok(en.startsWith('[Project principles (plan)] ') && en.includes('call it the project principles'), en.slice(0, 60))
  // the chips and the history say 「원칙」, in either language
  const d = N.diff(null, note)
  assert.equal(N.changeText(d, { backfill: true }), '프로젝트 원칙을 채웠어요: 가람컨설팅과의 컨설팅 계약서 초안을 정리한다')
  assert.equal(withLang('en', () => N.changeText(d, { backfill: true })), 'Filled in the project principles: 가람컨설팅과의 컨설팅 계약서 초안을 정리한다')
  for (const t of [N.changeText(d), N.changeText(N.diff(note, N.normalize({ intent: note.intent })))]) assert.ok(t.startsWith('원칙'), t)
})

test('PP-U-22 브라우저 습관: 모양 · 모델은 손대지도 읽지도 않음 · 계획의 글에는 없음 · 사람이 고치면 고정(어디서 왔는지는 서버의 것)', () => {
  const at = '2026-12-04T02:10:00.000Z'
  const h = { text: '보관함이 가득 차면 열어 본 적 없는 빈 묶음을 지우고 새로 만든다', site: 'Fake Notes', how: 'approved', by: 'u-1', at, task: 't-1' }
  const note = N.normalize({ intent: '받은 자료로 요약 카드를 만든다', habits: [h, { text: h.text, site: 'Fake Notes' }, { text: '내려받기는 ⋮ 메뉴에서', how: 'guess', at: 'not a date', site: 'x'.repeat(130) }] })
  assert.deepEqual(note.habits, [h, { text: '내려받기는 ⋮ 메뉴에서', site: 'x'.repeat(100) }], '같은 줄은 한 번 · 모르는 how · 날짜 아닌 at 은 버림')
  assert.deepEqual(N.emptyNote().habits, [])
  assert.equal(N.isEmpty(N.normalize({ habits: [h] })), false)
  // the plan's model never writes them: an answer with habits is not taken as habits, and the ones there go on as they were
  assert.equal('habits' in N.fromModel({ intent: 'a', habits: ['모델이 만든 습관'], habitsOff: [{ text: 'x' }] }), false)
  assert.equal('habitsOff' in N.fromModel({ intent: 'a', habitsOff: [{ text: 'x' }] }), false)
  const kept = N.keepPinned(N.normalize({ intent: '받은 자료로 요약 카드를 만든다' }), { ...note, habitsOff: [{ text: '되돌린 줄' }] })
  assert.deepEqual([kept.habits, kept.habitsOff], [note.habits, [{ text: '되돌린 줄' }]])
  assert.equal(N.dropsTooMuch(note, N.diff(note, { ...note, habits: [] })), false, '습관은 모델이 고치는 목록이 아니다')
  assert.doesNotMatch(N.noteForModel(note), /보관함이 가득 차면/, '계획을 고치는 모델은 습관을 읽지 않는다')
  // the plan's text every prompt reads (agent, turn plan, room rules, local agents, a browser task): never the habits — independent review
  const text = N.noteText(note)
  assert.ok(text.includes('받은 자료로 요약 카드를 만든다'))
  assert.doesNotMatch(text, /보관함이 가득 차면|내려받기는|Browser habits|브라우저 습관/)
  assert.equal(N.noteText(N.normalize({ habits: [h] })), '', '습관만 있으면 계획 글은 비어 있다')
  assert.equal(N.HABITS_HEAD, undefined)
  assert.deepEqual(N.habitLines(note), [`Fake Notes — ${h.text}`, `${'x'.repeat(100)} — 내려받기는 ⋮ 메뉴에서`])
  assert.deepEqual(N.habitList(note), [{ site: 'Fake Notes', text: h.text }, { site: 'x'.repeat(100), text: '내려받기는 ⋮ 메뉴에서' }])
  // over the cap: the habits are never cut for the text (they are not in it), and the stored note keeps them
  const big = N.normalize({ decisions: [long('가', 110)], habits: [{ text: long('나', 110) }, { text: long('다', 110), pinned: true }] })
  assert.deepEqual([N.fit(big, 300).decisions.length, N.fit(big, 300).habits.length], [1, 2])
  // the person changes its words in the sheet: pinned, and where it came from is the server's own (matched by how · when · task)
  const edited = N.markEdited(N.normalize({ ...note, habits: [{ ...h, text: '보관함이 가득 차면 빈 묶음부터 지운다' }, note.habits[1]] }), note)
  // (the words changed: modified now — change person-habits-across-projects, A-1220-03)
  const { modified, ...editedRest } = edited.habits[0]
  assert.ok(Date.parse(modified), 'the person changed the words: modified now')
  assert.deepEqual(editedRest, { text: '보관함이 가득 차면 빈 묶음부터 지운다', site: 'Fake Notes', how: 'approved', by: 'u-1', at, task: 't-1', pinned: true })
  assert.equal(edited.habits[1].pinned, undefined, '그대로 둔 것은 표시도 그대로')
  // added and taken back as any item (the chip's 되돌리기 — undoOn): a habit taken out comes back with where it came from
  const d = N.diff(N.normalize({}), note)
  assert.deepEqual(d.added.habits.map((x) => [x.text, x.site]), [[h.text, 'Fake Notes'], ['내려받기는 ⋮ 메뉴에서', 'x'.repeat(100)]])
  assert.deepEqual(N.undoOn(note, d).habits, [])
  assert.deepEqual(N.undoOn(N.normalize({}), N.diff(note, N.normalize({}))).habits, note.habits)
  assert.equal(N.LISTS.habits[0], 6)
  assert.deepEqual(N.MODEL_LISTS, ['deliverables', 'constraints', 'decisions'])
})

test('PP-U-23 (독립 검토) 습관은 글과 사이트로 하나 · 어디서 왔는지는 서버의 것 · 되돌린 습관은 남아 다시 배우지 않는다', () => {
  const line = '목록이 가득 차면 빈 것을 지운다'
  // the same words for another site: another habit — kept, added, and undone one by one
  const a = N.normalize({ habits: [{ text: line, site: 'Fake Notes' }] })
  const b = N.normalize({ habits: [...a.habits, { text: line, site: 'Fake Drive' }] })
  assert.equal(b.habits.length, 2)
  const d = N.diff(a, b)
  assert.ok(N.changed(d))
  assert.deepEqual(d.added.habits.map((x) => x.site), ['Fake Drive'])
  assert.deepEqual(N.undoOn(b, d).habits.map((x) => x.site), ['Fake Notes'], '하나를 되돌리면 그것만')
  assert.deepEqual(N.applyOn(a, d).habits.map((x) => x.site), ['Fake Notes', 'Fake Drive'])
  assert.match(N.changeText(d), /Fake Drive — 목록이 가득 차면/)
  // an older change's habit by its words alone still meets them
  assert.deepEqual(N.undoOn(a, { added: { habits: [line] }, removed: {} }).habits, [])
  // where a habit came from is the server's: the sheet cannot set how · by · task on one of its own
  const at = '2026-12-04T02:10:00.000Z'
  const before = [{ text: line, site: 'Fake Notes', how: 'approved', by: 'u-1', at, task: 't-1' }]
  assert.deepEqual(N.provenance({ text: '새 줄', site: 'Fake Notes', how: 'approved', by: 'someone-else', task: 't9', at }, before), { site: 'Fake Notes' })
  assert.deepEqual(N.provenance({ text: line, site: 'Fake Notes', how: 'shown', by: 'x' }, before), { site: 'Fake Notes', how: 'approved', by: 'u-1', at, task: 't-1' })
  const mine = N.markEdited(N.normalize({ habits: [{ text: '새 줄', site: 'Fake Notes', how: 'approved', by: 'someone-else', task: 't9' }] }), N.normalize({ habits: before }))
  assert.deepEqual(mine.habits, [{ text: '새 줄', site: 'Fake Notes', pinned: true }], '사람이 적은 것(누가 · 언제는 저장할 때 서버가)')
  // taken back: what was there and is not now (an undo, the sheet), not learned again — until it is put back
  const prev = N.normalize({ habits: before, habitsOff: [{ text: '예전 줄', site: 'Fake Notes' }] })
  const off = N.offAfter(prev, N.normalize({ habits: [] }))
  assert.deepEqual(off, [{ text: '예전 줄', site: 'Fake Notes' }, { text: line, site: 'Fake Notes' }])
  assert.deepEqual(N.offAfter({ ...prev, habitsOff: off }, N.normalize({ habits: [{ text: line, site: 'Fake Notes' }] })), [{ text: '예전 줄', site: 'Fake Notes' }], '다시 넣으면 빠진다')
  // (confirmation review 2026-12-04) a hundred taken back, by site and words — an old take-back does not fall out after twelve
  const kept = N.normalize({ habitsOff: Array.from({ length: 130 }, (_, i) => ({ text: `줄 ${i}`, site: 'notes.example' })) }).habitsOff
  assert.deepEqual([N.OFF_MAX, kept.length, kept[0].text, kept.at(-1).text], [100, 100, '줄 30', '줄 129'])
  // (confirmation review 2026-12-04) a new line cannot borrow where an earlier habit came from: copying its when · how · task while that
  // habit stays; two lines copying the same one — the one that replaced it (its words changed) keeps it, the other is the person's own
  const forged = N.markEdited(N.normalize({ habits: [...before, { text: '새 줄', site: 'Fake Drive', how: 'approved', by: 'evil', at, task: 't-1' }] }), N.normalize({ habits: before }))
  assert.deepEqual(forged.habits[1], { text: '새 줄', site: 'Fake Drive', pinned: true })
  assert.deepEqual(forged.habits[0], { ...before[0] })
  const reworded = N.markEdited(N.normalize({ habits: [{ text: '목록이 가득 차면 소스 0개인 것만 지운다', site: 'Fake Notes', how: 'approved', at, task: 't-1' }, { text: '또 다른 줄', site: 'Fake Notes', how: 'approved', at, task: 't-1' }] }), N.normalize({ habits: before }))
  assert.deepEqual(reworded.habits.map((x) => [x.how || '', x.by || '', x.at || '']), [['approved', 'u-1', at], ['', '', '']], '고친 줄 하나만 출처를 잇는다')
  assert.deepEqual(N.provenances([{ text: '다른 글', site: 'Fake Notes', how: 'approved', at, task: 't-1' }, { text: line, site: 'Fake Notes' }], before)[0], { site: 'Fake Notes' }, '원래 줄이 남아 있으면 빌리지 못한다')
  // (confirmation review 2026-12-04) the sheet's sites: each skill's exact hosts, never a sign-in host
  const sites = N.habitSites()
  assert.ok(sites.some((x) => x.host === 'notebooklm.google.com' && x.label === 'NotebookLM'))
  assert.ok(sites.every((x) => /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(x.host)), JSON.stringify(sites))
  assert.equal(sites.some((x) => x.host === 'accounts.google.com' || x.label === 'Google 로그인'), false)
})
