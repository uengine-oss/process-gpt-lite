// 시험이 쓰는 패키지 — 패키지 저장소(process-gpt-packages)의 packages/ 를 옮겨 둔 것(fixtures/process-packages, 시험 PKG-U-09 가 같은지 본다), 그것을 담은
// GitHub 대역(fakeGithub.mjs — 진짜 git 프로토콜로 답하지만 GitHub 은 아니다)과 스킬을 받는 에이전트 서버의 대역.
import fs from 'node:fs'
import http from 'node:http'
import os from 'node:os'
import path from 'node:path'
import { startFakeGithub } from './fakeGithub.mjs'
import * as F from '../../lib/packages/format.js'
import * as X from '../../lib/packages/spec.js'

export * from '../../lib/packages/spec.js'
export const ROOT = path.join(import.meta.dirname, 'process-packages'), REPO = 'uengine-oss/process-gpt-packages'
export function filesIn(dir, base = dir, out = new Map()) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) { const p = path.join(dir, e.name); if (e.isDirectory()) filesIn(p, base, out); else out.set(path.relative(base, p), fs.readFileSync(p)) }
  return out
}
export const packageOf = (id) => F.readPackage(filesIn(path.join(ROOT, id)), { dir: id })
export const PACKAGES = ['software-factory', 'sales-pipeline', 'customer-support', 'customer-register'].map(packageOf)
export const EXAMPLES = PACKAGES.map((p) => ({ ...p.spec, needs: p.manifest.dependencies.packages }))
export const exampleOf = (id) => EXAMPLES.find((x) => x.id === id) || null
export const packOf = (spec, kind) => X.packFor(spec, kind)
export const tableIds = (spec) => spec.pack.owns

// the package repository as a stand-in for GitHub holds it → {gh, url, put(change), close}; change(files: {<path>: string | null})
export async function startPackageRepo({ repo = REPO } = {}) {
  const gh = await startFakeGithub(), files = Object.fromEntries([...filesIn(ROOT)].map(([p, b]) => [`packages/${p}`, b]))
  const first = gh.repo(repo, { files: { 'README.md': '# 패키지\n', LICENSE: 'license\n', ...files } })
  return { gh, url: gh.url, first, put: (f, msg = 'change') => gh.commit(repo, 'main', f, msg), read: (p) => JSON.parse(files[`packages/${p}`].toString()), close: () => gh.close() }
}
// the agent server that registers a skill for the company: POST /skills/upload · DELETE /skills/:name. down: it takes nothing
export async function startSkillServer({ q, tenant }) {
  const S = { down: false, got: [], gone: [] }
  const server = http.createServer(async (req, res) => {
    const say = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)) }
    const parts = []; for await (const c of req) parts.push(c)
    const body = Buffer.concat(parts)
    if (S.down) return say(503, { error: 'down' })
    if (req.method === 'POST' && req.url.startsWith('/skills/upload')) {
      const form = await new Response(body, { headers: { 'content-type': req.headers['content-type'] } }).formData(), name = form.get('skill_name')
      S.got.push(name)
      await q('insert into tenant_skills (tenant_id, skill_name, owner_id) values ($1,$2,$3) on conflict do nothing', [tenant(), name, form.get('owner_id')])
      return say(200, { ok: true })
    }
    if (req.method === 'DELETE') { const name = decodeURIComponent(new URL(req.url, 'http://x').pathname.split('/')[2]); S.gone.push(name); await q('delete from tenant_skills where tenant_id=$1 and skill_name=$2', [tenant(), name]); return say(200, { ok: true }) }
    say(404, { error: 'no' })
  })
  await new Promise((ok) => server.listen(0, '127.0.0.1', ok))
  return Object.assign(S, { url: `http://127.0.0.1:${server.address().port}`, close: () => new Promise((ok) => server.close(ok)) })
}
// a process-gpt folder of the test's own (skills are written under it — never into the checkout's), with the code that stores a snapshot definition linked in from the
// checkout: PGPT_ROOT, else where server/lib/paths.js looks. Dot files (.env) are not linked, the Python environment is.
export function enginesHome(dir) {
  const from = [process.env.PGPT_ROOT, path.join(import.meta.dirname, '../../../backends/process-gpt'), path.join(os.homedir(), 'process-gpt')].find((p) => p && fs.existsSync(path.join(p, 'services/deepagents/.venv')))
  for (const d of ['skills', 'services/deepagents/skills', 'services/bpmn-extractor']) fs.mkdirSync(path.join(dir, d), { recursive: true })
  if (from) for (const p of ['skills/bpmn-process-generation-skill', 'services/bpmn-extractor/src', 'services/deepagents/.venv', 'services/deepagents/core']) if (fs.existsSync(path.join(from, p))) fs.symlinkSync(path.join(from, p), path.join(dir, p))
  return dir
}
