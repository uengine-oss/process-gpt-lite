// One file of a shared folder as a reader may read it now — the check GET /folders/:slug/raw makes (routes/folders.js), kept in one place so
// whatever else reads a folder's file (a ZIP opened as a folder — lib/zipFolder.js) goes through the same: the person's role in the folder
// (S.access), a version they may see (S.assertRefVisible), and a file under a reference slot read from its source for a reader of the
// source only (REFS.resolve — a locked or dangling slot gives nothing of it).
import * as S from './service.js'
import * as REFS from './refs.js'
import * as TPL from './templates.js'
import * as G from './git.js'
import { L } from '../lang.js'

// a file read through a slot answers from its source, for a reader of the source only; locked · dangling: nothing of it — null when the
// path is no slot's (the folder's own file); throws REFS.refusal's error (code ref_…) for a slot this person may not read
export async function through(folder, rel, ref, user) {
  // (a workspace of a project started from a template is refused to anyone but its person; its slots are the template's)
  const v = await S.assertRefVisible(folder, ref, user)
  if (ref && ref !== 'main' && !TPL.isWorkspace(v)) return null
  const res = await REFS.resolve(folder, rel, user)
  const no = REFS.refusal(res)
  if (no) throw no
  return res?.state === 'ok' ? res : null
}

const gone = () => Object.assign(new Error(L('파일이 없어요.', "That file isn't there.")), { status: 404 })
// The blob of one file at a version, for this person (the raw route's lookup): {src (the folder it is read from), rel, commit, blob} — 404 when
// the file is not there; the access and slot refusals as they come
export async function blobFor(user, slug, rel0, ref) {
  const { folder } = await S.access(slug, user)
  const rel = S.safeRel(rel0)
  const via = await through(folder, rel, ref, user)
  if (via && !via.path) throw gone()
  const src = via ? via.source : folder
  const p = via ? via.path : rel
  const rev = await S.revOf(src, via ? via.rev : ref)
  const commit = S.COMMIT.test(rev) ? rev : (await G.git(src.repo_path, ['rev-parse', '--verify', '-q', `${rev}^{commit}`], { check: false })).trim()
  const blob = commit ? await S.blobAt(src, commit, p) : ''
  if (!blob) throw gone()
  return { folder, src, rel, path: p, commit, blob }
}
