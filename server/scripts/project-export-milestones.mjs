// 되돌리기: 지금의 마일스톤을 옛 서버가 읽는 메시지 행 하나로 내보낸다 (change project-goals-alignment, data-model.md 7). 새 서버를 내린 뒤, 옛 서버를
// 올리기 전에 돌린다. 그 프로젝트는 「아직 옮기지 않음」이 되어 알림도 그 행을 읽는다. 새로 생긴 항목은 옛 꼴의 id 를 받고 그 알림도 따라간다.
// 다시 새 서버로 오면 project-move-milestones 를 돌린다. 테이블의 행은 남는다.
//   cd server && node scripts/project-export-milestones.mjs [--dry-run] [--project <id>]
import { runOverProjects, script } from '../lib/projectBackfill.js'
import { exportIds, exportOne } from '../lib/projectMilestoneStore.js'

await script('project-export-milestones', ({ dryRun, only }) => runOverProjects({ list: () => exportIds(only), one: exportOne, dryRun }))
