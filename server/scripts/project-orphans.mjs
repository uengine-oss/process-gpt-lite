// 점검(읽기만): pro_projects 행이 없는 프로젝트 방과, 회사가 부모와 다른 행 — 뒤의 것은 server/sql/verify/096_project_goals.sql 을 그대로 돌린다(어긋나면 실패).
//   cd server && node scripts/project-orphans.mjs     빠진 행이 목록(pro_project_backfill_issues)에도 없거나 회사가 어긋나면 끝값 1
import fs from 'node:fs'
import { script } from '../lib/projectBackfill.js'
import { pool } from '../lib/supa.js'

await script('project-orphans', async () => {
  await pool.query(fs.readFileSync(new URL('../sql/verify/096_project_goals.sql', import.meta.url), 'utf8'))
  const [counts] = (await pool.query(`select count(*)::int as project_rooms, count(*) filter (where p.id is null)::int as without_row,
  count(*) filter (where p.id is null and i.project_id is null)::int as unlisted, count(*) filter (where p.id is null and i.project_id is not null)::int as undecided
from pro_threads t left join pro_projects p on p.id = t.id left join pro_project_backfill_issues i on i.project_id = t.id
where t.kind in ('project', 'project_trash')`)).rows
  if (counts.unlisted) process.exitCode = 1
  return { counts }
})
