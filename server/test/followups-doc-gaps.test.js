// 후행 습관 · 원칙 — 문서와 코드가 다르던 곳(change followups-doc-code-gaps): 데이터베이스 · 모델 없이 규칙만.
//   · 원칙 행: 지금 것 + 이력 20개(rowsKept)
//   · 개인 습관을 지도에 쓰지 않음(habit_publish off): 그래프에서 물러날 길 · 일 · 프로세스 가려내기
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { rowsKept } from '../lib/projectNote.js'
import { staleRoutineTriggers, keptAfterBuild } from '../lib/ontology/build.js'
import { shownRoutine } from '../lib/ontology/structure.js'

test('프로젝트 원칙은 지금 것 + 이력 20개 = 21행을 남긴다', () => {
  assert.equal(rowsKept(), 21)
  assert.equal(rowsKept(20), 21)
  assert.equal(rowsKept(0), 1)
})
test('원칙의 이력 목록은 정한 수까지, 저장은 바뀐 기록을 지우지 않는다(소스 확인)', () => {
  const src = fs.readFileSync(new URL('../lib/projectNote.js', import.meta.url), 'utf8')
  assert.doesNotMatch(src + fs.readFileSync(new URL('../lib/projectNoteStore.js', import.meta.url), 'utf8'), /delete from pro_project_changes/)
  assert.match(src, /historyOf\(threadId, limit = rowsKept\(\)\)/)
})

const trig = (from, to, scope = 'role:영업', status = 'active') => ({ from, to, scope, status })
test('습관을 지도에 쓰지 않을 때: 역할 루틴 길은 모두 물러난다(회사 타이머 · 이미 물러난 것은 그대로)', () => {
  const before = [trig('artifact:@영업:slides', '로고 바꾸기'), trig('artifact:@영업:doc', 'PDF 변환'), trig('timer:proc:abc', '월간 마감', 'company'), trig('artifact:@영업:pdf', '옛 일', 'role:영업', 'gone')]
  assert.deepEqual(staleRoutineTriggers(before).map((x) => x.to), ['로고 바꾸기', 'PDF 변환'])
})
test('습관을 셀 때: 지금도 세는 길은 남고 사라진 길만 물러난다', () => {
  const before = [trig('a', 'x'), trig('b', 'y')]
  assert.deepEqual(staleRoutineTriggers(before, new Set(['a>x'])).map((x) => x.to), ['y'])
})
test('습관을 쓰지 않으면: 습관 일 · 루틴 프로세스는 지도에서 빠지고, 흐름의 일 · 말로 만든 프로세스는 남는다', () => {
  const processes = [{ key: 'routine:abc', status: 'suggested', tasks: ['로고 바꾸기'] }, { key: 'said:1', status: 'suggested', tasks: ['고객 응대'] }]
  const tasks = [{ key: '로고 바꾸기', kind: 'habit', status: 'active', pinned: false }, { key: '견적', kind: 'flow', status: 'active', pinned: false }, { key: '고객 응대', kind: 'flow', status: 'active', pinned: false }]
  const r = keptAfterBuild({ processes, tasks, mined: [], habitKeys: [], flowLive: new Set(['견적']), habitLive: new Set() })
  assert.deepEqual(r.live, ['said:1'])
  assert.deepEqual(r.goneTasks, ['로고 바꾸기'])
})
test('읽을 때의 설정은 그대로: off 는 아무것도 보이지 않는다', () => {
  assert.equal(shownRoutine({ people: 9, shared: 2 }, { mode: 'off' }), false)
})
test('습관을 쓰지 않는 설정은 셈의 맨 앞에서 읽고, 예약도 쓰지 않는다(소스 확인)', () => {
  const b = fs.readFileSync(new URL('../lib/ontology/build.js', import.meta.url), 'utf8')
  assert.ok(b.indexOf('if (await habitPublishOff())') > b.indexOf('async function habitRoutines'))
  assert.ok(b.indexOf('if (await habitPublishOff())') < b.indexOf("from pro_followups"))
  const t = fs.readFileSync(new URL('../lib/ontology/timers.js', import.meta.url), 'utf8')
  assert.match(t, /habitPublishOff/)
})

test('평가 사례(eval/followupsClass): 개발 · 확인 나뉨, 규칙 · 종류 모두, 번호 중복 없음, 종류는 실제 종류', () => {
  const cases = JSON.parse(fs.readFileSync(new URL('../eval/followupsClass/cases.json', import.meta.url)))
  assert.equal(new Set(cases.map((c) => c.id)).size, cases.length)
  for (const split of ['dev', 'held']) for (const kind of ['rule', 'class']) assert.ok(cases.filter((c) => c.split === split && c.kind === kind).length >= 8, `${split}/${kind}`)
  for (const c of cases.filter((x) => x.kind === 'rule')) { assert.equal(typeof c.want, 'boolean'); assert.ok(c.text) }
  const kinds = ['slides', 'doc', 'sheet', 'pdf', 'audio', 'image', 'video']
  for (const c of cases.filter((x) => x.kind === 'class')) { assert.ok(c.classes.length >= 2 && c.classes.includes(c.want)); for (const k of c.classes) assert.ok(kinds.includes(k)) }
  for (const k of ['rule', 'class']) for (const w of k === 'rule' ? [true, false] : [null]) {
    const of = (s) => cases.filter((c) => c.kind === k && c.split === s && (w === null || c.want === w)).length
    assert.ok(of('dev') >= 4 && of('held') >= 4, `${k} ${w}`)
  }
})
