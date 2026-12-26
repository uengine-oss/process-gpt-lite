// 패키지를 받아 오는 곳 — 서버 설정에 적힌 GitHub 저장소 하나 (change company-process-examples, design.md D3). 화면에서 주소를 적을 수 없다.
//   PRO_PACKAGES_REPO  소유자/저장소 (비우면 process-gpt 공개 저장소, 0 이면 끔) · PRO_PACKAGES_REF  가지 이름이나 커밋 (main)
// 「지식을 GitHub 에서 가져오기」의 받기를 그대로 쓴다(folders/gitImport.js): https 만 · 서버의 git 설정과 비밀값을 쓰지 않음 · 옮겨진 주소를 따라가지 않음 ·
// 객체를 받을 때 확인 · 크기와 시간의 한도. 커밋 하나를 임시 저장소에 받아 객체로만 읽는다 — 파일로 풀지 않고, 받은 것을 실행하지 않는다.
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { L } from '../lang.js'
import * as G from '../folders/git.js'
import * as GI from '../folders/gitImport.js'
import { readPackage, LIMITS, FormatError } from './format.js'

export const DEFAULT_REPO = 'uengine-oss/process-gpt-packages'
export const LIMIT = { packages: 100, entries: 5000, bytes: 40 * 1024 * 1024, probeMs: 20_000, fetchMs: 60_000, freshMs: 60_000 }
const err = (status, message, code) => Object.assign(new Error(message), { status, code })
const SHA = /^[0-9a-f]{40}$/
export function place() {
  const repo = (process.env.PRO_PACKAGES_REPO ?? '').trim() || DEFAULT_REPO, ref = (process.env.PRO_PACKAGES_REF ?? '').trim() || 'main'
  if (repo === '0') return null
  const spec = GI.parseRepoUrl(repo)
  return { spec: { ...spec, ref: null }, ref, full: spec.full, web: `https://${spec.host}/${spec.full}` }
}
const off = () => err(503, L('이 서버에서는 패키지를 가져오지 않아요.', 'Packages are not taken on this server.'), 'pkg_off')
// what a failed talk with GitHub means here: the person can't change the address, so it is said for the one who runs the server
function unreachable(e) {
  const x = e.stopped || !e.code || typeof e.code === 'number' ? GI.remoteFailure(e, null, 'packages') : e
  return x.code === 'gh_no_access' || x.code === 'gh_moved'
    ? err(503, L('패키지 저장소를 찾지 못했어요. 아직 공개되지 않았거나 서버 설정의 주소가 달라요. 관리하는 사람에게 알려 주세요.', "The package repository was not found. It isn't public yet, or the server's setting is wrong. Tell whoever runs this server."), 'pkg_no_repo')
    : err(503, L('패키지 저장소에 닿지 못했어요. 잠시 뒤 다시 해 주세요.', "The package repository couldn't be reached. Try again in a moment."), 'pkg_network')
}
async function headOf(at) {
  if (SHA.test(at.ref)) return at.ref
  const { branches } = await GI.lsRemote(GI.transport(at.spec), null).catch((e) => { throw unreachable(e) })
  const sha = branches.get(at.ref)
  if (!sha) throw err(503, L(`패키지 저장소에 「${at.ref}」 가지가 없어요. 관리하는 사람에게 알려 주세요.`, `The package repository has no branch "${at.ref}". Tell whoever runs this server.`), 'pkg_no_repo')
  return sha
}
async function sizeOf(dir) { let n = 0; for (const e of await fs.readdir(dir, { withFileTypes: true }).catch(() => [])) n += e.isDirectory() ? await sizeOf(path.join(dir, e.name)) : (await fs.stat(path.join(dir, e.name)).catch(() => ({ size: 0 }))).size; return n }

// one commit, read as objects → { packages: Map(id → package), broken: [{id, problems}] }
async function take(at, sha) {
  const dir = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-packages-'))
  try {
    await G.git(dir, ['init', '-q', '--bare', '.'])
    const cfg = path.join(dir, 'config'), own = await fs.readFile(cfg), t = GI.transport(at.spec), ctl = {}
    const watch = setInterval(async () => { if (await sizeOf(path.join(dir, 'objects')) > LIMIT.bytes) ctl.stop?.('size') }, 500)
    try {
      await GI.runGit(dir, [...GI.remoteArgs(t), 'fetch', '-q', '--no-tags', '--depth=1', `--filter=blob:limit=${LIMITS.fileBytes + 1}`, t.git, `+${sha}:refs/heads/src`], { env: GI.remoteEnv(null), timeoutMs: LIMIT.fetchMs, ctl })
    } catch (e) { throw unreachable(e) } finally { clearInterval(watch); await fs.writeFile(cfg, own) } // (what was left out is never fetched later — gitImport.js fetchSnapshot)
    const got = (await G.git(dir, ['rev-parse', '--verify', 'refs/heads/src^{commit}'])).trim()
    if (got !== sha) throw err(502, L('받은 커밋이 물어본 것과 달라 그만뒀어요.', 'What came is not the commit that was asked for.'), 'pkg_commit')
    const lines = (await G.git(dir, ['ls-tree', '-r', '-z', '--full-tree', sha, '--', 'packages/'])).split('\0').filter(Boolean)
    if (lines.length > LIMIT.entries) throw err(502, L('패키지 저장소에 파일이 너무 많아요.', 'The package repository has too many files.'), 'pkg_size')
    const found = new Map()
    for (const line of lines) {
      const i = line.indexOf('\t'), [mode, type, blob] = line.slice(0, i).split(' '), [, id, ...rest] = line.slice(i + 1).split('/')
      if (!rest.length) continue // (a file beside the packages: README and the like)
      if (!found.has(id)) found.set(id, [])
      found.get(id).push({ rel: rest.join('/'), blob, plain: type === 'blob' && (mode === '100644' || mode === '100755') })
    }
    const packages = new Map(), broken = []
    for (const [id, list] of [...found].slice(0, LIMIT.packages)) {
      try {
        const odd = list.filter((f) => !f.plain)
        if (odd.length) throw new FormatError(odd.map((f) => ({ at: f.rel, ko: '링크나 하위 저장소는 받지 않아요', en: 'Links and submodules are not taken' })))
        if (list.length > LIMITS.files) throw new FormatError([{ at: '/', ko: `파일은 ${LIMITS.files}개까지예요`, en: `Up to ${LIMITS.files} files` }])
        const body = new Map(), sizes = (await G.git(dir, ['cat-file', '--batch-check=%(objectname) %(objecttype) %(objectsize)'], { input: list.map((f) => f.blob).join('\n') + '\n' })).trim().split('\n').map((l) => l.split(' '))
        const big = list.filter((f, k) => sizes[k][1] !== 'blob' || Number(sizes[k][2]) > LIMITS.fileBytes)
        if (big.length) throw new FormatError(big.map((f) => ({ at: f.rel, ko: `파일 하나는 ${LIMITS.fileBytes / 1024}KB 까지예요`, en: `A file is ${LIMITS.fileBytes / 1024}KB at most` })))
        if (sizes.reduce((n, s) => n + Number(s[2]), 0) > LIMITS.bytes) throw new FormatError([{ at: '/', ko: `패키지 하나는 ${LIMITS.bytes / 1024}KB 까지예요`, en: `A package is ${LIMITS.bytes / 1024}KB at most` }])
        await G.catBatch(dir, [...new Set(list.map((f) => f.blob))], (s, b) => { body.set(s, Buffer.from(b)) })
        packages.set(id, readPackage(new Map(list.map((f) => [f.rel, body.get(f.blob)])), { dir: id }))
      } catch (e) {
        if (!(e instanceof FormatError)) throw e
        console.warn('[packages]', id, e.message.slice(0, 400)); broken.push({ id: id.slice(0, 60), problems: e.problems.slice(0, 5) })
      }
    }
    return { packages, broken }
  } finally { fs.rm(dir, { recursive: true, force: true }).catch(() => {}) }
}

// what the repository holds now. Kept for a minute on this server; a commit already read is not fetched again (the same commit holds the same bytes)
let kept = null, going = null
export const forget = () => { kept = null; going = null }
export async function catalog({ fresh = false } = {}) {
  const at = place()
  if (!at) throw off()
  const key = `${at.full}#${at.ref}#${GI.transport(at.spec).git}`
  if (!fresh && kept?.key === key && Date.now() - kept.at < LIMIT.freshMs) return kept
  if (going?.key === key) return going.p
  const p = (async () => {
    const sha = await headOf(at)
    if (kept?.key === key && kept.commit === sha) kept = { ...kept, at: Date.now() }
    else kept = { key, repo: at.full, web: at.web, ref: at.ref, commit: sha, at: Date.now(), ...await take(at, sha) }
    return kept
  })()
  going = { key, p }
  try { return await p } finally { if (going?.p === p) going = null }
}
