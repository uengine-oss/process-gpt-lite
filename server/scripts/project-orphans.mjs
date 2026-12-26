// 점검(읽기만): pro_projects 행이 없는 프로젝트 방과, 회사가 부모와 다른 행 — server/sql/verify/096_project_goals.sql 을 그대로 돌린다.
//   cd server && node scripts/project-orphans.mjs     빠진 행이 목록(pro_project_backfill_issues)에도 없거나 회사가 어긋나면 끝값 1
import fs from 'node:fs'
import { script } from '../lib/projectBackfill.js'
import { pool } from '../lib/supa.js'

await script('project-orphans', async () => {
  const out = await pool.query(fs.readFileSync(new URL('../sql/verify/096_project_goals.sql', import.meta.url), 'utf8'))
  const counts = [].concat(out).at(-1).rows[0]
  if (counts.unlisted) process.exitCode = 1
  return { counts }
})
