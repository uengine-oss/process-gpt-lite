// An answer that comes as it is made: one JSON a line ({phase} … {answer} | {error, code}). It stops when the screen goes away.
// (routes/sor.js, and a case's screen in routes/boards.js — the page's reader is src/components/data/dataApi.js lines)
import { L } from './lang.js'
// ready(req): what has to hold first · fail(req, res, e): the refusal before the first line, as the rest of that router says it
export const linesOf = ({ ready, fail, name = 'lines' }) => (fn) => async (req, res) => {
  const gone = new AbortController(), line = (x) => { if (!res.writableEnded && !gone.signal.aborted) res.write(`${JSON.stringify(x)}\n`) }
  res.on('close', () => { if (!res.writableEnded) gone.abort() })
  try {
    await ready(req)
    res.set({ 'Content-Type': 'application/x-ndjson; charset=utf-8', 'Cache-Control': 'no-cache, no-transform', 'X-Accel-Buffering': 'no' }); res.flushHeaders()
    let last = ''
    line({ answer: await fn(req, { signal: gone.signal, live: (now) => { const x = typeof now === 'string' ? { phase: now } : now, s = JSON.stringify(x); if (s !== last) { last = s; line(x) } } }) })
  } catch (e) {
    if (gone.signal.aborted) return
    if (!res.headersSent) return fail(req, res, e)
    if (!e.status) console.warn(`[${name}]`, req.method, req.path, e.code || '', e.message)
    line({ error: e.status ? e.message : L('지금은 답을 만들지 못했어요. 잠시 뒤에 다시 해 주세요.', "The answer couldn't be made now. Try again shortly."), ...(e.code && e.status ? { code: e.code } : {}) })
  } finally { if (res.headersSent && !res.writableEnded) res.end() }
}
