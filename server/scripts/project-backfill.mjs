// 기존 프로젝트 방에 pro_projects 행을 만든다 (change project-goals-alignment, data-model.md 3.0). 회사는 확실할 때만 정하고, 아니면 행 없이
// pro_project_backfill_issues 에 적는다. 여러 번 돌려도 같다. 프로젝트마다 한 트랜잭션, 찍는 것은 수뿐이다.
//   cd server && node scripts/project-backfill.mjs [--dry-run] [--project <id>]
import { backfillOne, projectIds, runOverProjects, script } from '../lib/projectBackfill.js'

await script('project-backfill', async ({ dryRun, only }) => runOverProjects({ list: () => projectIds({ only }), one: backfillOne, dryRun }))
