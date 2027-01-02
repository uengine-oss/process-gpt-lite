// 모델 호출 기록 화면의 셈 (src/modelTrace.js, change model-call-trace)
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { compareRuns, limitUse, treeRows } from '../../src/modelTrace.js'

const doc = JSON.parse(fs.readFileSync(new URL('../../docs/model-call-trace/example.json', import.meta.url), 'utf8'))

test('MT-V-01 나무: 부모 바로 아래에 자식이 시작한 차례로, 막대는 실행 시간 안에', () => {
  const rows = treeRows(doc)
  assert.equal(rows.length, doc.spans.length)
  for (const [i, r] of rows.entries()) {
    if (r.span.parent_span_id) { const p = rows.findIndex((x) => x.span.span_id === r.span.parent_span_id); assert.ok(p >= 0 && p < i); assert.equal(r.depth, rows[p].depth + 1) } else assert.equal(r.depth, 0)
    assert.ok(r.left >= 0 && r.left + r.width <= 101)
  }
  const cut = doc.spans.find((s) => s.status === 'cut')
  assert.equal(limitUse(cut).share, 1)
  const circle = { spans: [{ span_id: 'a', parent_span_id: 'b', start_time: '2026-12-28T00:00:00Z', duration_ms: 1 }, { span_id: 'b', parent_span_id: 'a', start_time: '2026-12-28T00:00:00Z', duration_ms: 1 }] }
  assert.equal(treeRows(circle).length, 2)
  assert.deepEqual(treeRows({ spans: [] }), [])
})

test('MT-V-02 견주기: 같은 이름의 n번째끼리, 다른 것만 짚는다', () => {
  const other = structuredClone(doc), first = other.spans.find((s) => s.kind === 'call')
  first.attributes['gen_ai.request.max_tokens'] = 9999
  const extra = { ...structuredClone(first), span_id: 'f'.repeat(16), name: 'extra/one' }
  other.spans.push(extra)
  const rows = compareRuns(doc, other)
  assert.deepEqual(rows.filter((r) => r.diff.length).map((r) => [r.a.span_id, r.diff]), [[first.span_id, ['limit']]])
  assert.deepEqual(rows.filter((r) => !r.a).map((r) => r.name), ['extra/one'])
})
