// A stack for the Android app's Google sign-in on an emulator (change android-google-login-in-app — AG-E in
// openspec/specs/android-app/e2e/README.md): a fake Google (server/test/fixtures/fake-google.mjs — its consent screen refuses a WebView, as
// Google does) on a fixed port, a Lite BFF of this checkout with Lite's own Google sign-in pointed at it (its own tenant, no model, no
// background work), and the built web in `vite preview` in front (no HMR). The emulator reaches all three through `adb reverse`:
//   node e2e/android/sign-in-stack.mjs            → prints the ports, stays up until Ctrl-C
//   adb reverse tcp:5243 tcp:5243 && adb reverse tcp:8941 tcp:8941   (the app's server: http://localhost:5243)
// Nothing here talks to Google. People who sign in are made in the local database (tenant applogin-e2e) — `--clean` removes them.
import { spawn, execFileSync } from 'node:child_process'
import { createRequire } from 'node:module'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { startFakeGoogle } from '../../server/test/fixtures/fake-google.mjs'

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')
const SERVER = path.join(REPO, 'server')
const PORTS = { google: Number(process.env.AG_GOOGLE_PORT) || 8941, api: Number(process.env.AG_API_PORT) || 8843, web: Number(process.env.AG_WEB_PORT) || 5243 }
const TENANT = process.env.AG_TENANT || 'applogin-e2e'
const CLIENT = { id: 'cid-android-sign-in', secret: 'secret-android-sign-in' }
const WEB = `http://localhost:${PORTS.web}`

if (process.argv.includes('--clean')) {
  const pg = createRequire(path.join(SERVER, 'package.json'))('pg')
  const { config } = await import(path.join(SERVER, 'config.js'))
  const db = new pg.Pool({ ...config.db, max: 1 })
  const r = await db.query("delete from auth.users where email like '%@ganaprecision.example' returning email")
  console.log('removed', r.rows.map((x) => x.email))
  await db.end()
  process.exit(0)
}

const google = await startFakeGoogle({ clients: { [CLIENT.id]: CLIENT.secret }, port: PORTS.google, refuseWebView: true })
const env = { ...process.env, PRO_PORT: String(PORTS.api), PRO_BACKGROUND: '0', PRO_ONTOLOGY_WORKER: '0', PRO_SCENARIOS: 'off', PRO_TENANT_ID: TENANT, PRO_TENANT_HOSTS: '',
  PRO_LLM_BASE_URL: 'http://127.0.0.1:9/v1', PRO_PUBLIC_URL: WEB, GOOGLE_CLIENT_ID: CLIENT.id, GOOGLE_CLIENT_SECRET: CLIENT.secret,
  PRO_GOOGLE_AUTH_URL: `${google.url}/o/oauth2/v2/auth`, PRO_GOOGLE_TOKEN_URL: `${google.url}/token`, PRO_GOOGLE_USERINFO_URL: `${google.url}/userinfo` }
const kids = []
const run = (name, cmd, args, opts) => {
  const p = spawn(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'], ...opts })
  for (const s of [p.stdout, p.stderr]) s.on('data', (d) => process.stdout.write(`[${name}] ${d}`))
  kids.push(p)
  return p
}
const stop = () => { stopping = true; for (const k of kids) { try { k.kill() } catch { /* gone */ } } google.close?.(); process.exit(0) }
process.on('SIGINT', stop); process.on('SIGTERM', stop)

// the BFF again if it stops (a database connection that drops under a busy Docker VM ended it — fixed on its own in another change)
let stopping = false
const bff = () => run('bff', process.execPath, ['index.js'], { cwd: SERVER, env }).on('exit', (code) => {
  if (stopping) return
  console.log(`[bff] exited (${code}) — starting again`)
  setTimeout(bff, 1500)
})
bff()
const out = process.env.AG_WEB_OUT || path.join(os.tmpdir(), 'pgl-android-sign-in-web')
if (!process.argv.includes('--no-build')) {
  execFileSync(process.execPath, [path.join(REPO, 'node_modules/vite/bin/vite.js'), 'build', '--outDir', out, '--emptyOutDir'], { cwd: REPO, stdio: 'inherit', env: { ...process.env, PRO_API_TARGET: `http://127.0.0.1:${PORTS.api}` } })
}
run('web', process.execPath, [path.join(REPO, 'node_modules/vite/bin/vite.js'), 'preview', '--outDir', out, '--port', String(PORTS.web), '--strictPort', '--host', '127.0.0.1'],
  { cwd: REPO, env: { ...process.env, PRO_API_TARGET: `http://127.0.0.1:${PORTS.api}` } })
for (let i = 0; i < 240; i++) {
  const ok = await fetch(`${WEB}/api/config`).then((r) => r.ok).catch(() => false)
  if (ok) break
  await new Promise((r) => setTimeout(r, 500))
}
console.log(`READY web=${WEB} api=http://127.0.0.1:${PORTS.api} google=${google.url} tenant=${TENANT}`)
setInterval(() => { if (google.log.auth.length) console.log('[google] auth asks:', JSON.stringify(google.log.auth.map((a) => ({ webView: !!a.webView, redirect: a.redirect_uri })))) }, 30000).unref()
