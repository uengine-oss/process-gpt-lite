// A work pod that reads picture PDFs page by page (lib/pdfPageJobs.js — change agent-ocr-transcribe, ADR design.md 결정 6). It serves no HTTP:
// it claims jobs from pro_pdf_page_jobs (server/sql/086), draws the pages with poppler's pdftoppm and has the company's model write them out,
// and answers in the row. KEDA scales these pods by the open jobs (min 1 — the warm pool); the app server only puts jobs in
// (PRO_PDF_PAGES_WORKER=off there). The same image and settings as the Lite server (database, storage, model: PRO_DB_* · PRO_SUPABASE_URL ·
// SERVICE_ROLE_KEY · PRO_LLM_*); PRO_TENANT_FROM_HEADER=1 takes every company's jobs.
//   node workers/pdfPages.js
// On SIGTERM it stops claiming and waits for its jobs under way (up to PRO_PDF_PAGES_GRACE_MS, 25 s); one left behind is taken again by
// another pod when its lease runs out.
import { startPdfPageWorker, stopPdfPageWorker, WORKER_ID } from '../lib/pdfPageJobs.js'
import { podReads, startVideoReadWorker, stopVideoReadWorker } from '../lib/videoReadJobs.js'
import { pool } from '../lib/supa.js'
import { start as keepModelCalls, flush as flushModelCalls } from '../lib/modelTrace.js'

keepModelCalls()

startPdfPageWorker({ keepAlive: true })
// …and the videos people attach (lib/videoReadJobs.js, server/sql/099): the same pods, if speech-to-text is set here (PRO_TRANSCRIBE_*)
if (podReads()) startVideoReadWorker({ keepAlive: true })
let ending = false
for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, async () => {
    if (ending) return
    ending = true
    const graceMs = Number(process.env.PRO_PDF_PAGES_GRACE_MS || 25_000)
    const [left, videos] = await Promise.all([stopPdfPageWorker({ graceMs }), stopVideoReadWorker({ graceMs })])
    console.log(`[pdf-pages] worker ${WORKER_ID} stopped — ${left.all + videos.all} job(s) left to their lease`)
    await flushModelCalls()
    await pool.end().catch(() => {})
    process.exit(0)
  })
}
