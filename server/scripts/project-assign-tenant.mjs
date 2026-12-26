// 회사를 정하지 못한 프로젝트의 회사를 사람이 정한다 (change project-goals-alignment, data-model.md 3.0). 이미 정해진 회사는 바꾸지 않는다.
// 정한 뒤 원칙 · 마일스톤을 옮기는 스크립트를 --project <id> 로 돌린다.
//   cd server && node scripts/project-assign-tenant.mjs <project> <tenant> [--dry-run]
import { assignOne, overProject, script } from '../lib/projectBackfill.js'

const [id, tenant] = process.argv.slice(2).filter((x) => !x.startsWith('--'))
await script('project-assign-tenant', async ({ dryRun }) => {
  if (!/^[0-9a-f-]{36}$/i.test(id || '') || !tenant) throw new Error('usage: project-assign-tenant.mjs <project> <tenant> [--dry-run]')
  const did = await overProject(id, (tx) => assignOne(tx, tenant), { dryRun })
  if (did === 'gone') throw new Error('no such project')
  return { counts: { [did]: 1 } }
})
