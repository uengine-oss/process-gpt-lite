// The work item's agent_config column (sql/074 — 2026-12-01 production: every case started on the process map failed with 「처리하지 못했어요」,
// 42703 column "agent_config" of relation "todolist" does not exist — a ProcessGPT migration that database never ran).
// Run: node --test --test-concurrency=1 test/sqlTodolistColumns.test.js  (the local database)
import test, { after } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const root = path.resolve(here, '../..')
const { q, pool } = await import('../lib/supa.js')
after(() => pool.end())

test('SQL-U-01 074 는 할 일 테이블에 agent_config(jsonb)를 두고, 여러 번 돌려도 되며, 운영에 넘기는 증분 SQL 에 들어간다', async () => {
  const sql = fs.readFileSync(path.join(root, 'server/sql/074_todolist_agent_config.sql'), 'utf8')
  await q(sql); await q(sql)
  const [col] = await q(`select data_type from information_schema.columns where table_schema='public' and table_name='todolist' and column_name='agent_config'`)
  assert.equal(col?.data_type, 'jsonb')
  // (the production file is made from the files after the last one applied there: 074 must be among them, after 072 · 073)
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'prodsql-'))
  try {
    execFileSync('bash', [path.join(root, 'install/db/prod-sql.sh'), out, '072_run_journal.sql'], { stdio: ['ignore', 'ignore', 'inherit'] })
    const prod = fs.readFileSync(path.join(out, 'lite-prod-core.sql'), 'utf8')
    const order = ['072_run_journal.sql', '073_run_journal_route.sql', '074_todolist_agent_config.sql'].map((n) => prod.indexOf(`-- ==== server/sql/${n}`))
    assert.ok(order.every((i) => i >= 0) && order[0] < order[1] && order[1] < order[2], JSON.stringify(order))
    assert.match(prod, /add column if not exists agent_config jsonb/)
    assert.match(prod, /set local lock_timeout = '5s';\s+alter table if exists public\.todolist/, '잠금을 끝없이 기다리지 않는다')
  } finally { fs.rmSync(out, { recursive: true, force: true }) }
})
