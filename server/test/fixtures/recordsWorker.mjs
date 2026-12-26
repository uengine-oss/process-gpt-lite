// 업무 원장 시험의 「다른 서버」: 같은 DB 를 보는 따로 뜬 프로세스. node recordsWorker.mjs <무엇> <원장 id> [몇 번]
import { env } from './records.mjs'
await env()
const CU = await import('../../lib/records/catchup.js')
const { pool } = await import('../../lib/supa.js')
const [what, id, times = '1'] = process.argv.slice(2)
if (what === 'die') {
  // the server dies after the events were written and before anything was committed
  await CU.work(id, { hooks: { beforeCommit: () => process.exit(9) } })
} else if (what === 'tick') {
  const { q } = await import('../../lib/supa.js')
  let n = 0
  for (let i = 0; i < Number(times); i++) { await CU.nudge(id); n += await CU.tick({ max: 1, only: id }); await new Promise((r) => setTimeout(r, 5)) }
  console.log(JSON.stringify({ read: n }))
} else if (what === 'work') { console.log(JSON.stringify({ read: await CU.drain(id, { limit: 7 }) })) } else if (what === 'sheet') {
  const { refresh } = await import('../../lib/records/sheet.js')
  console.log(JSON.stringify(await refresh(id)))
}
await pool.end()
process.exit(0)
