// 옮긴 지 30일이 넘은 프로젝트의 옛 원칙 행(pro_messages kind note, content.projectNote)을 지운다 (change project-goals-alignment, data-model.md 7).
// 사람이 승인해 직접 돌린다 — 저절로 도는 곳은 없다. 지운 뒤에는 옛 서버로 돌아갈 때 project-export-principles.mjs 에만 기댄다.
//   cd server && node scripts/project-purge-principles.mjs --dry-run     먼저: 지울 프로젝트의 수(purged)
//   cd server && node scripts/project-purge-principles.mjs [--project <id>]
// recent: 30일이 안 됨 · unmoved_rows: 바뀐 기록에 없는 옛 행이 있음(옮긴 뒤 옛 서버가 썼다 — 지우지 않는다) · nothing: 지울 것이 없음
// 지워도 되는지 보는 질의(0 이어야 한다 — 옮겼다고 적혔는데 바뀐 기록에 없는 옛 행):
//   select count(*) from pro_messages m join pro_projects p on p.id = m.thread_id and p.principles_ready_at is not null
//     left join pro_project_changes c on c.project_id = m.thread_id and c.subject = 'principles' and c.legacy_row_id = m.id
//    where m.kind = 'note' and jsonb_typeof(m.content->'projectNote') = 'object' and c.id is null;
import { projectIds, runOverProjects, script } from '../lib/projectBackfill.js'
import { purgeOld } from '../lib/projectNoteStore.js'

await script('project-purge-principles', async ({ dryRun, only }) => runOverProjects({ list: () => projectIds({ only }), one: purgeOld, dryRun }))
