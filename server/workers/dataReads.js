// A work pod that reads the originals for questions about the company's data (lib/sor/reading.js — change data-ask-anywhere, design D4). It serves no
// HTTP: it claims rows of pro_sor_questions that wait to be read, has the company's model judge each case, and answers in the row. The app server only
// puts them in line (PRO_SOR_READ_WORKER=off there). The same image and settings as the Lite server; PRO_TENANT_FROM_HEADER=1 takes every company's.
//   node workers/dataReads.js
// On SIGTERM it stops claiming and waits for what is under way (up to PRO_SOR_READ_GRACE_MS, 100 s: one reading takes 90 s at most).
import { startReadWorker, stopReadWorker, WORKER_ID } from '../lib/sor/reading.js'
import { pool } from '../lib/supa.js'

startReadWorker({ keepAlive: true })
let ending = false
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, async () => {
    if (ending) return
    ending = true
    const left = await stopReadWorker({ graceMs: Number(process.env.PRO_SOR_READ_GRACE_MS || 100_000) })
    console.log(`[company data] read worker ${WORKER_ID} stopped — ${left.all} left to their lease`)
    await pool.end().catch(() => {})
    process.exit(0)
  })
}
