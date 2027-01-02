// 작업 파드는 일거리의 회사에서 읽는다(lib/pdfPageJobs.js runJob — change agent-ocr-transcribe). 운영의 작업 파드는 게이트웨이 모드
// (PRO_TENANT_FROM_HEADER=1)로 모든 회사의 일거리를 집는다. 회사 둘에 속한 사람은 「그 사람의 회사」가 하나로 정해지지 않으므로(lib/tenant.js
// soleTenantOf → null) 일거리 행의 회사(tenant_id)로 회사 문맥을 세워야 회사의 모델 · 키 · 사용량이 맞는다. 개발 DB(sql/086)와 로컬 저장소.
//   PJ-G-01 회사 둘(aot-co-a · aot-co-b)에 속한 사람이 aot-co-b 에서 넣은 읽기 → 작업자가 집어 돌릴 때 회사 문맥이 aot-co-b, 결과는 done · 모델 호출은 넣은 쪽의 실행으로 이어진다
//   cd server && node --test test/pdfPageJobs.gateway.test.js
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import crypto from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

process.env.PRO_TENANT_FROM_HEADER = '1'
process.env.PRO_BACKGROUND = '0'
process.env.PRO_CONTEXT_ROUTER_URL = ''
const here = path.dirname(fileURLToPath(import.meta.url))
const SLIDES = fs.readFileSync(path.join(here, '../fixtures/pages/slides-ko.pdf'))
const PJ = await import('../lib/pdfPageJobs.js')
const { withTenant, currentTenant } = await import('../lib/tenant.js')
const { currentRun, newRun, withRun } = await import('../lib/usage.js')
const { q, pool, admin } = await import('../lib/supa.js')
const up = !(await PJ.tableMissing())

const ME = crypto.randomUUID()
const A = `aot-co-a-${crypto.randomBytes(2).toString('hex')}`, B = `aot-co-b-${crypto.randomBytes(2).toString('hex')}`
after(async () => {
  const left = await q(`delete from pro_pdf_page_jobs where user_id=$1 returning object_key`, [ME]).catch(() => [])
  const objs = left.map((r) => r.object_key).filter(Boolean)
  if (objs.length) await admin.storage.from('lite-private').remove(objs).catch(() => {})
  await q('delete from users where id=$1', [ME]).catch(() => {})
  await q('delete from tenants where id = any($1::text[])', [[A, B]]).catch(() => {})
  await pool.end().catch(() => {})
})

test('PJ-G-01 회사 둘에 속한 사람의 읽기는 일거리의 회사(B)에서 돈다', { skip: !up && 'no jobs table (server/sql/086)' }, async () => {
  for (const t of [A, B]) await q('insert into tenants (id) values ($1) on conflict do nothing', [t])
  for (const t of [A, B]) await q('insert into users (id, email, username, tenant_id, is_agent) values ($1,$2,$3,$4,false)', [ME, `pjg-${ME.slice(0, 6)}@example.test`, `pjg-${ME.slice(0, 6)}-${t.slice(-4)}`, t])
  const run = newRun()
  const job = await withTenant(B, () => withRun(() => PJ.enqueue(ME, SLIDES, { total: 3, pages: '1', why: '회사 문맥' }), run))
  assert.equal(job.tenant_id, B)
  const got = await PJ.claim(null)
  assert.equal(got?.id, job.id)
  let seen = 'none', of = null
  const r = await PJ.runJob(got, { read: async (_buf, o) => { seen = currentTenant(); of = currentRun(); return { text: '[1쪽]\n가', pages_total: o.total, read_pages: [1], read_by: 'model', note: '' } } })
  assert.deepEqual(r, { done: true })
  assert.equal(seen, B, '작업자가 돌릴 때 회사 문맥은 일거리의 회사')
  // (the read's model calls are of the run that asked for it — change model-call-trace)
  assert.equal(of?.id, run.id)
  const [row] = await q('select status, result from pro_pdf_page_jobs where id=$1', [job.id])
  assert.equal(row.status, 'done')
})
