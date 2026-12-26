// 프로젝트 저장의 규칙(lib/projectStore.js · lib/projectBackfill.js) — DB 없이. change project-goals-alignment.
//   PST-U-01 프로젝트 방을 만드는 곳은 createProject 하나뿐이다(server 의 코드 전체)
//   PST-U-02 만드는 자리 다섯이 모두 createProject 를 부른다
//   PST-U-03 회사는 확실할 때만 정한다
//   PST-U-04 고칠 수 없는 까닭의 말과 코드
//   PST-U-05 SQL 096: 만드는 테이블마다 RLS · 권한 목록에 있고 tenant_id 가 있다(없는 것은 까닭이 있는 하나뿐)
// Run: cd server && node --test test/projectStore.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const server = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const PS = await import('../lib/projectStore.js')
const PB = await import('../lib/projectBackfill.js')
const { pool } = await import('../lib/supa.js')
after(() => pool.end())
const read = (p) => fs.readFileSync(path.join(server, p), 'utf8')
const files = (dir) => fs.readdirSync(path.join(server, dir), { withFileTypes: true }).flatMap((e) => {
  const p = path.join(dir, e.name)
  if (e.isDirectory()) return ['node_modules', 'test'].includes(e.name) || e.name.startsWith('.') ? [] : files(p)
  return /\.(m?js)$/.test(e.name) ? [p] : []
})
// the statement an `insert into pro_threads` belongs to: to the end of its template string
const inserts = (src) => [...src.matchAll(/insert\s+into\s+(?:public\.)?pro_threads\b[^`]*/gi)].map((m) => m[0])

test("PST-U-01 createProject 밖에서 'project' 방을 바로 넣는 코드가 없다", () => {
  const all = [...['lib', 'routes', 'mcp', 'workers', 'scripts', 'sql'].flatMap(files), 'index.js']
  assert.ok(all.length > 200)
  const found = all.flatMap((f) => inserts(read(f)).filter((s) => /'project'/.test(s)).map(() => f))
  assert.deepEqual(found, ['lib/projectStore.js'])
  // (nor its other half: a pro_projects row is made there and by the backfill only)
  assert.deepEqual(all.filter((f) => /insert\s+into\s+(?:public\.)?pro_projects\b/i.test(read(f))).sort(), ['lib/projectBackfill.js', 'lib/projectStore.js'])
})

test('PST-U-02 만드는 자리 다섯이 createProject 를 부른다', () => {
  for (const f of ['index.js', 'lib/chatProject.js', 'lib/team/shares.js', 'lib/folders/templates.js', 'routes/team.js']) assert.match(read(f), /await createProject\(\{ userId: /, f)
})

test('PST-U-03 회사는 확실할 때만: 하나뿐인 회사 · 한곳을 가리키는 흔적, 그 밖은 까닭과 후보', () => {
  const d = PB.decideCompany
  assert.deepEqual(d({ owner: ['a'] }), { tenant: 'a' })
  assert.deepEqual(d({ owner: ['a', 'b'], traces: ['b', 'b'] }), { tenant: 'b' })
  assert.deepEqual(d({ owner: [], traces: ['b'] }), { tenant: 'b' })
  assert.deepEqual(d({ owner: ['b', 'a'] }), { reason: 'owner_many_no_trace', candidates: ['a', 'b'] })
  assert.deepEqual(d({ owner: ['a', 'b'], traces: ['a', 'b'] }), { reason: 'traces_differ', candidates: ['a', 'b'] })
  assert.deepEqual(d({}), { reason: 'owner_none_no_trace', candidates: [] })
  // 주인은 a 에만 있는데 흔적은 c 를 가리킨다: 어긋나면 확실하지 않다
  assert.deepEqual(d({ owner: ['a'], traces: ['c'] }), { reason: 'traces_elsewhere', candidates: ['a', 'c'] })
})

test('PST-U-04 고칠 수 없는 까닭', () => {
  assert.equal(PS.refusal({ project: {} }), null)
  assert.deepEqual([PS.refusal({ undecided: true }), PS.refusal({ elsewhere: true }), PS.refusal({})].map((e) => [e.status, e.code]), [[409, 'company_undecided'], [404, undefined], [404, undefined]])
  assert.deepEqual([PS.movedChange().status, PS.movedChange().code], [409, 'moved_change'])
  assert.match(PS.refusal({ undecided: true }).message, /회사를 정해야 고칠 수 있어요/)
})

test('PST-U-05 SQL 096 의 테이블은 모두 잠그는 목록에 있고 회사가 있다', () => {
  const sql = read('sql/096_project_goals.sql')
  const made = [...sql.matchAll(/create table if not exists (\w+) \(([\s\S]*?)\n\);/g)]
  const locked = [...sql.slice(sql.lastIndexOf('foreach t in array')).matchAll(/'(pro_\w+)'/g)].map((m) => m[1])
  assert.equal(made.length, 22)
  assert.deepEqual(made.map((m) => m[1]).sort(), locked.sort())
  assert.deepEqual(made.filter((m) => !/^\s+tenant_id\s+text\s+not null/m.test(m[2])).map((m) => m[1]), ['pro_project_backfill_issues'])
})
