// The worker lib/legacyOffice.js extractLegacy runs a file's parsing in (a time and memory limit around it): the file's bytes in, its text out.
import { parentPort, workerData } from 'node:worker_threads'
import { readLegacy } from './legacyOffice.js'

readLegacy(Buffer.from(workerData.buf)).then(
  (r) => parentPort.postMessage({ ok: true, ...r }),
  (e) => parentPort.postMessage({ ok: false, error: String(e?.code || e?.name || 'error') }),
)
