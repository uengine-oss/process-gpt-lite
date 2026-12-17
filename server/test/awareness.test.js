// 상시 상황인식 (lib/awareness.js): the clues the phone judged become Home cards — once each, capped per request and per hour; only the
// clue's own fields are kept; the phone gets the company's criteria. A fake query stands in for the database (AW-U).
//   cd server && node --test test/awareness.test.js
import test from 'node:test'
import assert from 'node:assert/strict'
import * as AW from '../lib/awareness.js'
import { skillPack } from '../lib/skillPack.js'

const now = new Date('2026-12-16T05:00:00Z')
const clue = (id, extra = {}) => ({
  id, at: '2026-12-16T14:05:00+09:00', situation: '거래처와 계약 조건 협의', summary: '내일 오후 세 시 계약서 검토 회의를 정했다.', urgency: 'normal',
  confidence: 0.86, items: [{ kind: 'appointment', text: '김 과장과 계약서 검토 회의', when: '내일 오후 세 시' }, { kind: 'todo', text: '견적서 수정해 보내기', when: '오늘 저녁 여섯 시' }],
  keywords: ['계약서'], models: { stt: 'whisper-small-q5_1', llm: 'qwen2.5-1.5b-instruct-q4_k_m', skill: 'abc' }, ...extra,
})
const me = { id: '11111111-1111-1111-1111-111111111111', email: 'me@acme.example' }
const pack = { rules: { server: { maxPerRequest: 3, maxPerHour: 4 } } }

// a notifications table of one person
function fakeDb({ hourCount = 0 } = {}) {
  const rows = []
  const query = async (sql, p) => {
    if (sql.includes('url = any($3)')) return rows.filter((r) => p[2].includes(r.url)).map((r) => ({ url: r.url }))
    if (sql.includes('count(*)')) return [{ n: hourCount + rows.length }]
    if (sql.startsWith('insert into notifications')) {
      if (rows.some((r) => r.url === p[4])) return []
      rows.push({ user_id: p[0], title: p[1], type: p[2], description: p[3], url: p[4], tenant_id: p[5] })
      return [{ id: `n${rows.length}` }]
    }
    throw new Error('unexpected sql ' + sql)
  }
  return { rows, query }
}

test('checkClue: 단서의 칸만, 잘라서, 닫힌 집합으로', () => {
  const c = AW.checkClue(clue('c-0001', { items: [{ kind: 'party', text: '  여러   칸  ', when: '' }, { kind: 'todo', text: '' }], urgency: 'panic', confidence: 7, transcript: '들은 말 전체' }), now)
  assert.deepEqual(c.items, [{ kind: 'other', text: '여러 칸', when: '' }])
  assert.equal(c.urgency, 'normal')
  assert.equal(c.confidence, 1)
  assert.equal('transcript' in c, false) // whatever else a phone sends is not kept
  assert.equal(AW.checkClue({ id: 'bad id!', summary: 'x' }, now), null)
  assert.equal(AW.checkClue({ id: 'c-0002', summary: '', items: [] }, now), null)
  assert.equal(AW.checkClue(null, now), null)
  // a time far off is not believed
  assert.equal(AW.checkClue(clue('c-0003', { at: '2020-01-01T00:00:00Z' }), now).at, null)
  assert.equal(AW.checkClue(clue('c-0004', { at: 'yesterday' }), now).at, null)
})

test('noticeOf: 상황이 제목, 요약 · 항목 · 들은 때가 본문', () => {
  const n = AW.noticeOf(AW.checkClue(clue('c-0005'), now))
  assert.equal(n.title, '거래처와 계약 조건 협의')
  assert.equal(n.text, '내일 오후 세 시 계약서 검토 회의를 정했다.\n· 약속 — 김 과장과 계약서 검토 회의 (내일 오후 세 시)\n· 할 일 — 견적서 수정해 보내기 (오늘 저녁 여섯 시)\n12/16 14:05에 들은 대화 · 휴대폰 상황인식')
  // no situation: the first item is the title
  assert.equal(AW.noticeOf(AW.checkClue(clue('c-0006', { situation: '' }), now)).title, '김 과장과 계약서 검토 회의')
})

test('addClues: 단서마다 Home 카드 하나, 다시 보내도 하나', async () => {
  const db = fakeDb()
  const r = await AW.addClues(me, [clue('c-1001'), clue('c-1002')], { query: db.query, pack, now })
  assert.deepEqual(r, { done: ['c-1001', 'c-1002'], stored: ['c-1001', 'c-1002'], later: [], skipped: [] })
  assert.equal(db.rows.length, 2)
  assert.deepEqual([db.rows[0].type, db.rows[0].url, db.rows[0].user_id], ['awareness', '/pro/awareness/c-1001', me.id])
  // the page sent them again (its answer was lost): done, no second card
  const again = await AW.addClues(me, [clue('c-1001')], { query: db.query, pack, now })
  assert.deepEqual(again, { done: ['c-1001'], stored: [], later: [], skipped: [] })
  assert.equal(db.rows.length, 2)
})

test('addClues: 한 번에 maxPerRequest, 한 시간에 maxPerHour — 나머지는 휴대폰에 남아 다음에', async () => {
  const db = fakeDb({ hourCount: 2 })
  const r = await AW.addClues(me, [clue('c-2001'), clue('c-2002'), clue('c-2003'), clue('c-2004')], { query: db.query, pack, now })
  // three looked at (maxPerRequest 3), the fourth next time; two had already come this hour (maxPerHour 4) → two made
  assert.deepEqual(r.stored, ['c-2001', 'c-2002'])
  assert.deepEqual(r.later.sort(), ['c-2003', 'c-2004'])
  assert.deepEqual(r.done, ['c-2001', 'c-2002'])
})

test('addClues: 단서가 아닌 것은 버려도 된다고(done) 답한다, 목록이 아니면 400', async () => {
  const db = fakeDb()
  const r = await AW.addClues(me, [{ id: 'c-3001', summary: '' }, clue('c-3002')], { query: db.query, pack, now })
  assert.deepEqual(r.skipped, ['c-3001'])
  assert.deepEqual(r.done.sort(), ['c-3001', 'c-3002'])
  await assert.rejects(AW.addClues(me, 'x', { query: db.query, pack, now }), (e) => e.status === 400)
  await assert.rejects(AW.addClues(null, [], { query: db.query, pack, now }), (e) => e.status === 401)
})

test('skillForApp: 앱에 주는 스킬 — 기준 프롬프트 · 규칙 · 모델 목록 (기본 판)', async () => {
  const s = await AW.skillForApp({ pack: await skillPack(AW.SKILL, {}).catch(() => null) || undefined })
  assert.ok(s.version)
  assert.ok(s.prompts.judge.includes('단서'))
  assert.ok(s.prompts.items.includes('kind'))
  assert.equal(s.rules.minConfidence, 0.7)
  assert.equal(s.rules.models.stt.length, 3)
  for (const m of [...s.rules.models.stt, ...s.rules.models.llm]) {
    assert.match(m.url, /^https:\/\//)
    assert.match(m.sha256, /^[0-9a-f]{64}$/)
  }
  assert.deepEqual(AW.capsOf(s.rules), { maxPerRequest: 20, maxPerHour: 30 })
})
