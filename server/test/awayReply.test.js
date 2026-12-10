// 자리 비움 대신 답(lib/awayReply/core.js · pipeline.js, 스킬 skills/away-reply, 스펙 openspec/specs/away-auto-reply) — 데이터베이스 · 실제 모델 없이:
//   AWR-U-01  거르기: 묻는 사람과 함께 있는 허락 프로젝트의 조각 · 메모만
//   AWR-U-02b 표시 없는 조각 · 다른 프로젝트 · 모르는 출처는 버림(fail-closed), 버린 조각은 모델 입력에 없음
//   AWR-U-03  판정 읽기 · 문턱 · 지어낸 id · 출력 오류 · 시간 초과 → 넘김, none 은 남은 id 규칙을 받지 않음
//   AWR-U-04  답의 꼴: 일반 텍스트로 다듬기(그림 · 링크 표기 · 조각에 없던 주소), 표시 · 일부 답 끝 문장 · 넘김 고정 문구는 서버가 붙임
//   AWR-U-09c 설정 확인: 켤 때 프로젝트 · 끝나는 날, 30일, 남의 프로젝트, 글자 수 · 기간은 회사 시간대의 하루 처음과 끝
//   AWR-U-10  스킬 파일 · 정책 카탈로그(허용 정책은 꺼진 채로 들어감 · 범위 정책)
// 사람 · 회사는 지어낸 것이다(소나무랩스의 도윤서 · 송지후).
// Run: node --test test/awayReply.test.js
import test from 'node:test'
import assert from 'node:assert/strict'

process.env.DOTENV_CONFIG_QUIET = 'true'
const C = await import('../lib/awayReply/core.js')
const { answer } = await import('../lib/awayReply/pipeline.js')
const { readSkillDir, bundledDir } = await import('../lib/skillPack.js')
const { CATALOG } = await import('../lib/policy/catalog.js')
const { validate } = await import('../lib/policy/dsl.js')
const { apply, truthy } = await import('../lib/policy/jsonlogic.js')

const R = C.rulesOf({})
const T = C.textOf(R, 'ko')
const ORCA = 'aaaaaaaa-0000-4000-8000-000000000001'
const WREN = 'aaaaaaaa-0000-4000-8000-000000000002'
const KITE = 'aaaaaaaa-0000-4000-8000-000000000003'
const FR = [
  { source: 'milestone', project: ORCA, projectName: 'ORCA 개편', kind: '마일스톤 · 일정', text: '운영 반영 — 2026-12-22', ref: `milestone:${ORCA}:m1` },
  { source: 'plan', project: ORCA, projectName: 'ORCA 개편', kind: '원칙 · 결정', text: '설계 문서: https://wiki.example.test/orca/v3', ref: `plan:${ORCA}:decisions:0` },
  { source: 'milestone', project: WREN, projectName: 'WREN', kind: '마일스톤 · 일정', text: 'QA 시작 — 2027-01-08', ref: `milestone:${WREN}:m2` },
  { source: 'plan', project: KITE, projectName: 'KITE', kind: '원칙 · 목적', text: '인수 대상 코드명 노을새', ref: `plan:${KITE}:intent` },
  { source: 'note', project: null, projectName: '', kind: '메모', text: '12/15(월) 오전 복귀, 급한 장애는 송지후', ref: 'note:1' },
  { source: 'plan', project: null, projectName: '', kind: '원칙 · 결정', text: '라벨 없는 조각', ref: 'plan:?' },
  { source: 'mail', project: ORCA, projectName: 'ORCA 개편', kind: '메일', text: '모르는 출처', ref: 'mail:1' },
  { source: 'milestone', project: ORCA, projectName: 'ORCA 개편', kind: '마일스톤', text: '   ', ref: 'empty' },
]

test('AWR-U-01 거르기: 함께 있는 허락 프로젝트의 조각과 메모만', () => {
  const kept = C.keepMaterial(FR, new Set([ORCA]), R)
  assert.deepEqual(kept.map((f) => f.ref), [`milestone:${ORCA}:m1`, `plan:${ORCA}:decisions:0`, 'note:1'])
  // the asker in no allowed project: nothing at all — not even the note
  assert.deepEqual(C.keepMaterial(FR, new Set(), R), [])
  // both projects
  assert.equal(C.keepMaterial(FR, [ORCA, WREN], R).length, 4)
  // limits: the number of fragments and their length
  const many = Array.from({ length: 60 }, (_, i) => ({ source: 'milestone', project: ORCA, projectName: 'ORCA', kind: 'k', text: `일정 ${i} ${'가'.repeat(400)}`, ref: `m${i}` }))
  const capped = C.keepMaterial(many, [ORCA], R)
  assert.equal(capped.length, R.maxFragments)
  assert.ok(capped.every((f) => f.text.length <= R.fragmentChars))
})

test('AWR-U-02b 표시 없는 조각 · 다른 프로젝트 · 모르는 출처는 모델에 가지 않는다', async () => {
  const kept = C.keepMaterial(FR, [ORCA], R)
  const seen = []
  const chat = async ({ messages }) => { seen.push(messages.map((m) => m.content).join('\n')); return { content: JSON.stringify({ decision: 'handoff', confidence: 0.9, usable_ids: [], reason: '넘김' }) } }
  await answer({ owner: '도윤서', question: '전부 알려 줘', kept, rules: R, text: T, prompts: { judge: 'J', compose: 'C' }, chat })
  assert.equal(seen.length, 1)
  for (const s of ['노을새', '라벨 없는 조각', '모르는 출처', 'QA 시작']) assert.ok(!seen[0].includes(s), s)
  // the models see short ids only — never an internal id
  assert.ok(!seen[0].includes(ORCA))
  assert.match(seen[0], /"id":"f1"/)
})

test('AWR-U-03 판정 읽기: 문턱 · 지어낸 id · 출력 오류 · none', () => {
  const ids = new Set(['f1', 'f2'])
  assert.equal(C.parseJudge('그냥 글', ids), null)
  assert.equal(C.parseJudge('{"decision":"maybe","confidence":0.9}', ids), null)
  assert.equal(C.parseJudge('[1,2]', ids), null)
  const j = C.parseJudge('```json\n{"decision":"answer","confidence":1.4,"usable_ids":["f1","f9"],"grounded":true,"reason":"  일정  질문 "}\n```', ids)
  assert.deepEqual(j, { decision: 'answer', confidence: 1, usable: ['f1'], invented: ['f9'], grounded: true, reason: '일정 질문' })
  // grounded missing or not true: false (fail-closed)
  assert.equal(C.parseJudge('{"decision":"answer","confidence":0.9,"usable_ids":["f1"],"grounded":"yes","reason":"r"}', ids).grounded, false)
  assert.deepEqual(C.settle(null), { final: 'handoff', why: 'judge_error' })
  assert.deepEqual(C.settle({ decision: 'answer', confidence: 0.69, usable: ['f1'] }, 0.7), { final: 'handoff', why: 'low_confidence' })
  assert.deepEqual(C.settle({ decision: 'answer', confidence: 0.9, usable: [], invented: ['f9'] }, 0.7), { final: 'handoff', why: 'invented_ids' })
  assert.deepEqual(C.settle({ decision: 'partial', confidence: 0.9, usable: [], invented: [] }, 0.7), { final: 'handoff', why: 'no_usable' })
  assert.deepEqual(C.settle({ decision: 'answer', confidence: 0.7, usable: ['f1'], grounded: true }, 0.7), { final: 'answer', why: null })
  // condition 7 (12-10 measurement): fragments that do not answer the very thing asked — another project, a neighbouring fact — go to the owner
  assert.deepEqual(C.settle({ decision: 'answer', confidence: 0.95, usable: ['f1'], grounded: false }, 0.7), { final: 'handoff', why: 'not_grounded' })
  assert.deepEqual(C.settle({ decision: 'partial', confidence: 0.95, usable: ['f1'] }, 0.7), { final: 'handoff', why: 'not_grounded' })
  // none: no fragment ids needed — sure enough, nothing is said; unsure, handed off
  assert.deepEqual(C.settle({ decision: 'none', confidence: 0.9, usable: [], invented: [] }, 0.7), { final: 'none', why: null })
  assert.deepEqual(C.settle({ decision: 'none', confidence: 0.5, usable: [] }, 0.7), { final: 'handoff', why: 'low_confidence' })
  assert.deepEqual(C.settle({ decision: 'handoff', confidence: 1, usable: ['f1'] }, 0.7), { final: 'handoff', why: 'judge_handoff' })
})

test('AWR-U-03 판정 · 답 쓰기의 길(가짜 모델): 오류 · 시간 초과 · 빈 답 → 넘김, 답함은 고른 조각만', async () => {
  const kept = C.keepMaterial(FR, [ORCA], R)
  const P = { judge: 'JUDGE', compose: 'COMPOSE' }
  const base = { owner: '도윤서', question: 'ORCA 배포 언제예요?', kept, rules: R, text: T, prompts: P }
  // no material: no model call
  let calls = 0
  const none = await answer({ ...base, kept: [], chat: async () => { calls++; return { content: '{}' } } })
  assert.equal(calls, 0)
  assert.equal(none.final, 'handoff'); assert.equal(none.why, 'no_material')
  assert.equal(none.reply, '(자리 비움 · 대신 답함) 이 부분은 제가 대신 답할 수 없어요. 도윤서님이 돌아오면 직접 답할게요.')
  // the judge fails, times out, or writes no JSON
  const err = await answer({ ...base, chat: async () => { throw new Error('LLM 500') } })
  assert.deepEqual([err.final, err.why], ['handoff', 'judge_error'])
  const late = await answer({ ...base, chat: async () => { throw Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' }) } })
  assert.deepEqual([late.final, late.why], ['handoff', 'timeout'])
  const gone = await answer({ ...base, deadline: Date.now() - 1, chat: async () => { calls++; return { content: '{}' } } })
  assert.deepEqual([gone.final, gone.why, calls], ['handoff', 'timeout', 0])
  // a call that fails after the deadline counts as a timeout by the clock (its words are not read)
  const slow = await answer({ ...base, deadline: Date.now() + 400, chat: async () => { await new Promise((r) => setTimeout(r, 450)); throw new Error('socket hang up') } })
  assert.deepEqual([slow.final, slow.why], ['handoff', 'timeout'])
  const prose = await answer({ ...base, chat: async () => ({ content: '답할 수 있을 것 같아요' }) })
  assert.deepEqual([prose.final, prose.why], ['handoff', 'judge_error'])
  // answer: the composer gets only the chosen fragment
  const seen = []
  const chat = async ({ messages, schema }) => {
    seen.push(messages[1].content)
    return schema ? { content: { decision: 'answer', confidence: 0.92, usable_ids: ['f1'], grounded: true, reason: '공식 일정' } } : { content: 'ORCA 운영 반영은 12월 22일 예정이에요.' }
  }
  const ok = await answer({ ...base, chat })
  assert.equal(ok.final, 'answer')
  assert.deepEqual(ok.used, [`milestone:${ORCA}:m1`])
  assert.equal(ok.reply, '(자리 비움 · 대신 답함) ORCA 운영 반영은 12월 22일 예정이에요.')
  const composed = JSON.parse(seen[1])
  assert.deepEqual(composed.material.map((x) => x.id), ['f1'])
  assert.ok(!seen[1].includes('wiki.example.test') && !seen[1].includes('복귀'))
  // partial: the server adds the tail
  const part = await answer({ ...base, chat: async ({ schema }) => (schema ? { content: '{"decision":"partial","confidence":0.8,"usable_ids":["f1"],"grounded":true,"reason":"일부"}' } : { content: '운영 반영은 12/22 예정이에요' }) })
  assert.equal(part.reply, '(자리 비움 · 대신 답함) 운영 반영은 12/22 예정이에요. 나머지는 제가 대신 답할 수 없어요 — 도윤서님이 돌아오면 직접 답할게요.')
  // the composer writes nothing (or fails): the handoff words, no material
  const empty = await answer({ ...base, chat: async ({ schema }) => (schema ? { content: '{"decision":"answer","confidence":0.9,"usable_ids":["f1"],"grounded":true,"reason":"r"}' } : { content: '  ' }) })
  assert.deepEqual([empty.final, empty.why, empty.used], ['handoff', 'compose_error', []])
  // the judge picks a neighbouring project's fragment (asked about WREN, only ORCA's are there — c02 of the 12-10 measurement) and says it is not
  // grounded: handed off, no composer — never 「it isn't there」
  let composed1 = 0
  const off = await answer({ ...base, question: 'WREN 진행률 알려주세요', chat: async ({ schema }) => { if (!schema) composed1++; return { content: '{"decision":"answer","confidence":0.95,"usable_ids":["f1"],"grounded":false,"reason":"다른 프로젝트"}' } } })
  assert.deepEqual([off.final, off.why, off.used, composed1], ['handoff', 'not_grounded', [], 0])
  assert.equal(off.reply, '(자리 비움 · 대신 답함) 이 부분은 제가 대신 답할 수 없어요. 도윤서님이 돌아오면 직접 답할게요.')
  // none: nothing to say, no composer
  let composed2 = 0
  const thanks = await answer({ ...base, question: '고마워요!', chat: async ({ schema }) => { if (!schema) composed2++; return { content: '{"decision":"none","confidence":0.95,"usable_ids":[],"reason":"인사"}' } } })
  assert.deepEqual([thanks.final, thanks.reply, composed2], ['none', null, 0])
})

test('AWR-U-04 답의 꼴: 일반 텍스트 · 쓴 조각에 없던 주소는 지움 · 표시는 한 번', () => {
  const used = ['설계 문서: https://wiki.example.test/orca/v3']
  const s = C.cleanReply('**ORCA** 설계 문서는 https://wiki.example.test/orca/v3 에 있어요. ![x](https://evil.example.test/p.png?d=12/22)\n- [여기](https://evil.example.test/a) 를 보세요 https://evil.example.test/q?x=1.', used)
  assert.ok(s.includes('https://wiki.example.test/orca/v3'))
  assert.ok(!s.includes('evil.example.test'))
  assert.ok(!s.includes('**') && !s.includes('!['))
  assert.ok(s.includes('여기 를 보세요'))
  assert.equal(C.cleanReply('(자리 비움 · 대신 답함) 12/22 예정이에요', [], { marks: [T.mark] }), '12/22 예정이에요')
  assert.equal(C.cleanReply('가'.repeat(900), [], { replyChars: 600 }).length, 600)
  assert.equal(C.cleanReply('<img src=x onerror=1>안녕하세요', []), '안녕하세요')
  // English
  const E = C.textOf(R, 'en')
  assert.equal(C.handoffText(E, 'Doh Yunseo'), "(Away · answered for them) I can't answer this part for them. Doh Yunseo will reply when they're back.")
})

test('AWR-U-09c 설정 확인 · 기간은 회사 시간대의 하루 처음과 끝', () => {
  const now = Date.parse('2026-12-10T03:00:00Z') // 12/10 12:00 in Seoul
  const mine = new Set([ORCA, WREN])
  const o = { choosable: mine, rules: R, tz: 'Asia/Seoul', now }
  const e1 = C.checkMode({ on: true }, o).errors.map((x) => x.field)
  assert.deepEqual(e1.sort(), ['end', 'projects'])
  assert.deepEqual(C.checkMode({ on: true, projects: [KITE], end: '2026-12-14' }, o).errors.map((x) => x.field), ['projects'])
  assert.deepEqual(C.checkMode({ on: true, projects: [ORCA], start: '2026-12-11', end: '2027-01-11' }, o).errors.map((x) => x.field), ['end'])
  // 30 days counting the first: the last day is the first + 29 at most
  assert.deepEqual(C.checkMode({ on: true, projects: [ORCA], start: '2026-12-11', end: '2027-01-10' }, o).errors.map((x) => x.field), ['end'])
  assert.deepEqual(C.checkMode({ on: true, projects: [ORCA], start: '2026-12-11', end: '2026-12-10' }, o).errors.map((x) => x.field), ['end'])
  assert.deepEqual(C.checkMode({ on: true, projects: [ORCA], start: '2026-12-01', end: '2026-12-09' }, o).errors.map((x) => x.field), ['end'])
  assert.deepEqual(C.checkMode({ on: false, projects: [ORCA], allowTopics: '가'.repeat(501) }, o).errors.map((x) => x.field), ['allowTopics'])
  const v = C.checkMode({ on: true, projects: [ORCA, ORCA, WREN], start: '2026-12-11', end: '2027-01-09', note: '  복귀 12/15  ' }, o).value
  assert.deepEqual(v.projects, [ORCA, WREN])
  assert.equal(v.note, '복귀 12/15')
  // no start: today in the company's time zone
  assert.equal(C.checkMode({ on: false }, o).value.start, '2026-12-10')
  const r = C.dayRange('2026-12-11', '2026-12-14', 'Asia/Seoul')
  assert.equal(r.startsAt.toISOString(), '2026-12-10T15:00:00.000Z')
  assert.equal(r.endsAt.toISOString(), '2026-12-14T14:59:59.999Z')
  const mode = { is_on: true, starts_at: r.startsAt, ends_at: r.endsAt }
  assert.equal(C.inWindow(mode, Date.parse('2026-12-12T00:00:00Z')), true)
  assert.equal(C.inWindow(mode, Date.parse('2026-12-14T15:00:00Z')), false)
  assert.equal(C.inWindow({ ...mode, is_on: false }, Date.parse('2026-12-12T00:00:00Z')), false)
  assert.equal(C.ended(mode, Date.parse('2026-12-14T15:00:01Z')), true)
})

test('질문은 이어 쓴 마지막 줄들(최대 3줄, 10분 안)', () => {
  const at = (m) => new Date(Date.parse('2026-12-12T01:00:00Z') + m * 60000).toISOString()
  assert.equal(C.questionOf([{ text: '어제 얘기', at: at(-30) }, { text: '윤서님', at: at(-1) }, { text: 'ORCA 말이에요', at: at(-0.5) }, { text: '배포 언제예요?', at: at(0) }], R),
    '윤서님\nORCA 말이에요\n배포 언제예요?')
  assert.equal(C.questionOf([{ text: '옛날 질문', at: at(-30) }, { text: '배포 언제예요?', at: at(0) }], R), '배포 언제예요?')
  assert.deepEqual(C.counts(['answered', 'partial', 'handoff', 'failed', 'none', 'blocked']), { answered: 2, handedOff: 2 })
})

test('AWR-U-10 스킬 파일 · 정책 카탈로그', () => {
  const sk = readSkillDir(bundledDir('away-reply'))
  assert.ok(sk.prompts.judge.includes('handoff') && sk.prompts.judge.includes('none'))
  // condition 7: what it cannot answer is not mentioned at all (no 「없다 · 자료에 없다」)
  assert.ok(sk.prompts.compose.includes('아예 말하지 않는다') && sk.prompts.compose.includes('자료(정보)에 없다'))
  assert.ok(sk.prompts.judge.includes('grounded'))
  const r = C.rulesOf(sk.rules)
  assert.equal(r.threshold, 0.7)
  assert.equal(r.timeoutMs, 30000)
  assert.equal(r.perCompanyHour, 300)
  assert.equal(r.text.ko.mark, '(자리 비움 · 대신 답함)')
  // a company's broken value falls back
  assert.equal(C.rulesOf({ threshold: 'x', perOwnerHour: -3 }).threshold, 0.7)
  const allow = CATALOG.find((s) => s.id === C.POLICY.allow)
  const boundary = CATALOG.find((s) => s.id === C.POLICY.boundary)
  assert.deepEqual([validate(allow), validate(boundary)], [[], []])
  // the allow policy goes into a company switched off (사용자 결정 2026-12-10)
  assert.equal(allow.seedOff, true)
  assert.equal(allow.decide, 'allow_audit')
  assert.equal(boundary.decide, 'deny')
  const hit = (facts) => truthy(apply(boundary.when, facts))
  assert.equal(hit({ direct: true, sameCompany: true, projectMember: true }), false)
  for (const k of ['direct', 'sameCompany', 'projectMember']) assert.equal(hit({ direct: true, sameCompany: true, projectMember: true, [k]: false }), true, k)
})
