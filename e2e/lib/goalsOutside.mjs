// Loaded into a test's own BFF before it starts (NODE_OPTIONS=--import=<this file>): the outside skill directories of 「프로젝트 목표」
// (server lib/skillFinder.js) answered from a file instead of the internet. Every request that would have left is written down
// (GOALS_OUTSIDE_LOG, one JSON a line: url, header names) — the test reads what really went out.
//   GOALS_OUTSIDE_FILE: {skills: [skillsmp.com's own shape], raw: {<raw.githubusercontent.com path>: text}, status?}
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

// (this process only — not the ones it starts)
delete process.env.NODE_OPTIONS
const { GOALS_OUTSIDE_FILE: file, GOALS_OUTSIDE_LOG: log } = process.env
if (file) {
  const server = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../server')
  const SF = await import(pathToFileURL(path.join(server, 'lib/skillFinder.js')).href)
  SF.TEST.lookup = async () => [{ address: '93.184.216.34', family: 4 }]
  SF.TEST.fetch = async (url, init = {}) => {
    const u = new URL(url)
    fs.appendFileSync(log, `${JSON.stringify({ url: u.href, method: init.method || 'GET', headers: Object.keys(init.headers || {}), body: init.body ?? null })}\n`)
    const x = JSON.parse(fs.readFileSync(file, 'utf8'))
    if (u.hostname === SF.HOSTS.skillsmp) return new Response(JSON.stringify({ success: true, data: { skills: x.skills } }), { status: x.status || 200 })
    if (u.hostname === SF.HOSTS.raw) { const t = x.raw[decodeURIComponent(u.pathname)]; return new Response(t ?? 'not found', { status: t === undefined ? 404 : 200 }) }
    return new Response(JSON.stringify({ items: [] }), { status: 200 })
  }
}
