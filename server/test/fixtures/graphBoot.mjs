// The real BFF (index.js) with the company graph replaced by the in-memory stand-in (fakeGraph.mjs) — for Playwright stacks on a machine
// without Ontological (a local dev machine has none — e2e/README). Everything else is the real server: routes, the local Supabase, jobs.
// The stand-in keeps one graph per company in this process's memory (a test stack only — the product keeps none). A small control door on
// PRO_FAKE_GRAPH_PORT (127.0.0.1 only) lets a test seed it and look at it:
//   POST /seed {tenant, tasks, processes, next, roles}   · GET /snapshot?tenant=   · GET /writes?tenant=   · POST /reset {tenant}
// Statements the stand-in does not know are logged ([fake graph] …) and fail as the real store would on a broken query.
// Run (e2e/lib/localStack.js startStack({ graph: true })): node --experimental-test-module-mocks test/fixtures/graphBoot.mjs (cwd server)
import { mock } from 'node:test'
import http from 'node:http'

const { fakeGraph } = await import('./fakeGraph.mjs')
// PRO_FAKE_GRAPH_VALID_READS=1: reads at a valid time read the graph as it was then (fakeGraph validReads — the map's 「새로 발견」 window)
const G = await fakeGraph(mock, { validReads: process.env.PRO_FAKE_GRAPH_VALID_READS === '1' })

const port = Number(process.env.PRO_FAKE_GRAPH_PORT || 0)
if (port) {
  const body = (req) => new Promise((ok) => { let s = ''; req.on('data', (d) => { s += d }); req.on('end', () => { try { ok(s ? JSON.parse(s) : {}) } catch { ok({}) } }) })
  http.createServer(async (req, res) => {
    const u = new URL(req.url, 'http://x')
    const send = (code, x) => { res.writeHead(code, { 'Content-Type': 'application/json' }); res.end(JSON.stringify(x)) }
    try {
      if (req.method === 'POST' && u.pathname === '/seed') { const b = await body(req); G.seed(b.tenant, b); return send(200, { ok: true }) }
      if (req.method === 'POST' && u.pathname === '/reset') { const b = await body(req); const g = G.graph(b.tenant); g.nodes = {}; g.rels = []; return send(200, { ok: true }) }
      if (u.pathname === '/snapshot') return send(200, JSON.parse(G.snapshot(u.searchParams.get('tenant'))))
      if (u.pathname === '/writes') return send(200, { n: G.writes(u.searchParams.get('tenant')) })
      send(404, { error: 'no such door' })
    } catch (e) { send(500, { error: e.message }) }
  }).listen(port, '127.0.0.1')
}

await import('../../index.js')
