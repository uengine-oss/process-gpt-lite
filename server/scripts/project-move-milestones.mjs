// 프로젝트 마일스톤을 옛 메시지 행(content.projectMilestones)에서 pro_project_milestones 로 옮긴다 (change project-goals-alignment, data-model.md 7).
// 프로젝트마다 한 트랜잭션, 여러 번 돌려도 같다. 회사를 정하지 못한 프로젝트(pro_projects 행이 없음)는 대상이 아니다. 옛 행은 지우지 않는다. 찍는 것은 수뿐이다.
// project-backfill 다음에 돌린다. 돌리지 않아도 그 프로젝트를 처음 고칠 때 같은 일이 된다.
//   cd server && node scripts/project-move-milestones.mjs [--dry-run] [--project <id>]
// moved: 옮김 · nothing: 목록이 없던 프로젝트(그대로 둔다 — 주인의 다음 턴 뒤에 채운다)
import { projectIds, runOverProjects, script } from '../lib/projectBackfill.js'
import { moveOne } from '../lib/projectMilestoneStore.js'

await script('project-move-milestones', ({ dryRun, only }) => runOverProjects({ list: () => projectIds({ readyColumn: 'milestones_ready_at', only }), one: moveOne, dryRun }))
