// 옮긴 지 30일이 지난 프로젝트의 옛 마일스톤 행을 지운다 (change project-goals-alignment, data-model.md 7). 저절로 돌지 않는다 — 사람이 승인하고 돌린다.
// 옛 행의 항목과 바뀐 기록이 모두 테이블에 있을 때만 지운다. 지운 뒤에는 project-export-milestones 만이 옛 서버로 돌아가는 길이다.
//   cd server && node scripts/project-purge-milestone-notes.mjs [--dry-run] [--project <id>]
// purged: 지움 · too_soon: 30일이 안 됨 · not_moved: 아직 옮기지 않음 · not_covered: 테이블에 없는 것이 있어 남김(살펴볼 것)
// 앞뒤로 지워도 되는지 묻는 질의(PURGE_CHECK)의 답을 함께 찍는다: 옛 행이 남은 프로젝트 수(state 별)
import { q } from '../lib/supa.js'
import { runOverProjects, script } from '../lib/projectBackfill.js'
import { noteIds, purgeOne, PURGE_CHECK } from '../lib/projectMilestoneStore.js'

const check = async (when) => console.log(JSON.stringify({ check: when, left: await q(PURGE_CHECK) }))
await script('project-purge-milestone-notes', async ({ dryRun, only }) => {
  await check('before')
  const out = await runOverProjects({ list: () => noteIds(only), one: purgeOne, dryRun })
  await check('after')
  return out
})
