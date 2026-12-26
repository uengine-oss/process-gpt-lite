// 되돌리기: 테이블의 원칙을 옛 서버가 읽는 note 행 하나로 내보낸다 (change project-goals-alignment, data-model.md 7). 새 서버를 내린 뒤, 옛 서버를 올리기 전에
// 돌린다. principles_ready_at 을 비우므로 두 번 돌려도 한 번만 내보내고, 뒤에 project-move-principles.mjs 가 그 행부터 다시 옮긴다.
//   cd server && node scripts/project-export-principles.mjs [--dry-run] [--project <id>]
import { projectIds, runOverProjects, script } from '../lib/projectBackfill.js'
import { exportPrinciples } from '../lib/projectNoteStore.js'

await script('project-export-principles', async ({ dryRun, only }) => runOverProjects({ list: () => projectIds({ only }), one: exportPrinciples, dryRun }))
