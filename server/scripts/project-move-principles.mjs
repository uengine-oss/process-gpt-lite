// 프로젝트 원칙을 옛 note 행에서 테이블로 (change project-goals-alignment, data-model.md 7). 프로젝트마다 한 트랜잭션, 여러 번 돌려도 같다. 옛 행은 지우지 않고,
// 찍는 것은 수뿐이다. 회사를 정하지 못한 프로젝트(pro_projects 행이 없음)는 건너뛴다 — project-backfill.mjs 를 먼저 돌린다.
//   cd server && node scripts/project-move-principles.mjs [--dry-run] [--project <id>]
// moved: 옮김 · nothing: 옛 행이 없음(다음 대화가 처음 채운다)
import { projectIds, runOverProjects, script } from '../lib/projectBackfill.js'
import { movePrinciples } from '../lib/projectNoteStore.js'

await script('project-move-principles', async ({ dryRun, only }) => runOverProjects({ list: () => projectIds({ readyColumn: 'principles_ready_at', only }), one: movePrinciples, dryRun }))
