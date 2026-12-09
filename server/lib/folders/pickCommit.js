// A commit of chosen files, built without a work tree: a temporary index starts from one commit's tree, the chosen files are put in (or taken
// out) and the tree becomes a commit on that parent. Two callers: a template's 「원본에 반영 요청」 (folders/templates.js propose — main with the
// template files as decided) and a skill's 「고른 파일 반영」 (folders/skillForks.js pickCommit — the candidate's branch point with the chosen
// files as the candidate has them).
import fs from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import * as G from './git.js'
import { L } from '../lang.js'

const err = (status, message, code) => Object.assign(new Error(message), { status, ...(code ? { code } : {}) })
// only plain files travel: no link (120000), no submodule (160000), no folder
export const PLAIN = new Set(['100644', '100755'])

// the path's mode, type and object at a rev (ls-tree -z: a name with a line break stays one entry) → {mode, type, sha} | null
export async function entryOf(repo, rev, rel) {
  // (--literal-pathspecs: the name as it is — `:(…)` or `*` in it are not pathspec magic)
  const out = (await G.git(repo, ['--literal-pathspecs', 'ls-tree', '-z', rev, '--', rel], { check: false })).split('\0').find((e) => e && e.slice(e.indexOf('\t') + 1) === rel)
  if (!out) return null
  const [mode, type, sha] = out.slice(0, out.indexOf('\t')).split(' ')
  return { mode, type, sha }
}

// entries: [{path, blob, mode}] put in, [{path, blob: null}] taken out; who: {name, email} → the new commit's sha
export async function commitEntries(repo, { parent, entries, message, who = {} }) {
  const tmp = await fs.mkdtemp(path.join(os.tmpdir(), 'pgl-pick-'))
  await fs.chmod(tmp, 0o700)
  try {
    const env = { GIT_INDEX_FILE: path.join(tmp, 'index') }
    await G.git(repo, ['read-tree', parent], { env })
    // (-z: one NUL after each entry — a path may hold a line break)
    const add = entries.filter((x) => x.blob).map((x) => `${x.mode} ${x.blob}\t${x.path}\0`)
    if (add.length) await G.git(repo, ['update-index', '-z', '--index-info'], { env, input: add.join('') })
    const gone = entries.filter((x) => !x.blob).map((x) => x.path)
    if (gone.length) await G.git(repo, ['update-index', '--force-remove', '-z', '--stdin'], { env, input: `${gone.join('\0')}\0` })
    const tree = (await G.git(repo, ['write-tree'], { env })).trim()
    const name = who.name || 'pgpt-pro', email = who.email || 'folders@pgpt-pro.local'
    const by = { GIT_AUTHOR_NAME: name, GIT_AUTHOR_EMAIL: email, GIT_COMMITTER_NAME: name, GIT_COMMITTER_EMAIL: email }
    return (await G.git(repo, ['commit-tree', tree, '-p', parent, '-m', message], { env: by })).trim()
  } finally { await fs.rm(tmp, { recursive: true, force: true }).catch(() => {}) }
}

// the chosen paths as `from` has them (a path not there any more is taken out) on top of `parent`
export async function commitWithFiles(repo, { parent, from, paths, message, who }) {
  const entries = []
  for (const p of paths) {
    const e = await entryOf(repo, from, p)
    if (e && (!PLAIN.has(e.mode) || e.type !== 'blob')) throw err(400, L(`보통 파일만 고를 수 있어요(링크 · 하위 저장소는 안 돼요): ${p}`, `Only plain files can be chosen (no link, no sub-repository): ${p}`), 'pick_not_plain')
    entries.push(e ? { path: p, blob: e.sha, mode: e.mode } : { path: p, blob: null })
  }
  return commitEntries(repo, { parent, entries, message, who })
}
