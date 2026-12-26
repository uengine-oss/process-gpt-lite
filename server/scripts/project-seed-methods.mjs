// 줄(알파)과 단계의 정의를 스킬 project-goals 의 표에서 테이블에 심는다 (change project-goals-alignment, data-model.md 3.1 — lib/projectMethods.js).
// 기본판은 tenant_id '*'. --tenant 를 주면 그 회사가 고친 스킬의 표까지 심는다(고치지 않았으면 심을 것이 없다). 여러 번 돌려도 같고, 있던 판은
// 바꾸지 않는다. 돌리지 않아도 처음 쓸 때 서버가 스스로 심는다.
//   cd server && node scripts/project-seed-methods.mjs [--dry-run] [--tenant <id>]
import { script } from '../lib/projectBackfill.js'
import { transaction } from '../lib/projectStore.js'
import { seedMethod, tableOf, seedOf } from '../lib/projectMethods.js'
import { readSkillDir, bundledDir, skillPack } from '../lib/skillPack.js'
import { tenantStore } from '../lib/tenantStore.js'

const SKILL = 'project-goals'
await script('project-seed-methods', async ({ dryRun }) => {
  const i = process.argv.indexOf('--tenant'), tenant = i >= 0 ? process.argv[i + 1] : null
  if (i >= 0 && (!tenant || tenant.startsWith('--') || tenant === '*')) throw new Error('--tenant <id>')
  const base = tableOf(readSkillDir(bundledDir(SKILL))?.rules?.wires)
  if (!base) throw new Error('the bundled skill has no table of levels')
  const jobs = [{ tenant: '*', table: base }]
  if (tenant) {
    const s = await tenantStore.run({ tenant }, () => skillPack(SKILL))
    const own = s.source === 'bundled' ? null : tableOf(s.rules?.wires)
    if (own && seedOf(own) !== seedOf(base)) jobs.push({ tenant, table: own })
  }
  const counts = {}
  for (const job of jobs) { const done = await transaction((run) => seedMethod(run, job), { rollback: dryRun }); counts[done] = (counts[done] || 0) + 1 }
  return { counts }
})
