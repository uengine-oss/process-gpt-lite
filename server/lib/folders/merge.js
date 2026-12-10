// 일괄 반영: the chosen variations are merged one after another in an integration checkout that
// starts from main; main moves (fast-forward) only when every one went in. A conflict stops the
// run (policy stop) and waits: choose a side per file, or hand the conflicted files to a resolving
// agent (a deepagents run on a copy of them). People's own edits in main are committed first.
import fs from 'node:fs/promises'
import path from 'node:path'
import crypto from 'node:crypto'
import { q } from '../supa.js'
import * as G from './git.js'
import * as S from './service.js'
import { reindex } from './indexer.js'
import { runAgent, RULES, rules } from './runner.js'
import { L } from '../lang.js'
import { pushRoomDir, pullRoomChanges } from '../roomStore.js'
import { afterMerge } from './skills.js'
// 「고른 파일 반영」 of a skill's candidates (change skill-fork-lifecycle): a candidate partly chosen is merged as a commit of the chosen files
import * as SF from './skillForks.js'
import { assertNoLink } from '../noLinks.js'
import * as SE from './seats.js'

const err = (status, message) => Object.assign(new Error(message), { status })
const intDir = (folder, id) => path.join(S.foldersRoot(), '.integrate', folder.slug, id)

export async function get(folder, id) {
  const [r] = await q('select * from pro_folder_integrations where id=$1 and folder_id=$2', [id, folder.id])
  if (!r) throw err(404, L('반영 기록을 찾지 못했어요.', "I couldn't find that merge."))
  return r
}

// a project's working copy (lib/projectForks.js) goes in only through its project room — a request, the owner's review, its record kept with
// it — never from the folder screen's merge (fork: true is that room's own call)
const FORK_HERE = () => err(409, L('작업본은 프로젝트 방에서 검토하고 병합해요.', "A working copy is reviewed and merged from its project room."))
export async function holdsFork(row) {
  for (const id of row?.variation_ids || []) if ((await S.variationById(id).catch(() => null))?.source?.fork) return true
  return false
}
export async function notFromScreen(row) { if (await holdsFork(row)) throw FORK_HERE() }

// picks: {variationId: [paths]} — a skill folder's candidates, some of their files only (skillForks.js checkPicks: its changed files, at most 200)
export async function start(folder, user, ids, policy = 'stop', { role = null, fork = false, picks = null } = {}) {
  if (folder.kind === 'linked') throw err(400, L('연결형 지식은 아직 이 화면에서 반영하지 않아요.', "Linked knowledge items can't be merged from this screen yet."))
  if (!ids?.length) throw err(400, L('반영할 변형을 골라 주세요.', 'Please choose the variations to merge.'))
  // where each working copy is (folders/seats.js), for all of them before anything changes: someone else's, a computer's or a running
  // agent's is refused — ask for it back; my own server workroom is saved as it is and put away, so what goes in is everything
  // first what each one is, before its seat is looked at or anything is closed: a project's workspace made from a template is not there for
  // anyone but its person (404 — never where its working copy is), and never goes into the folder whole, its person's either (409 —
  // folders/templates.js: 「원본에 반영 요청」 sends its template files)
  const asked = []
  for (const id of ids) {
    const v = await S.variationFor(folder, id, user)
    if (v.source?.template) throw err(409, L('템플릿에서 시작한 프로젝트의 작업 공간은 통째로 반영하지 않아요. 고친 템플릿 파일만 「원본에 반영 요청」으로 보내 주세요.', "A workspace of a project started from a template isn't merged whole. Send only the template files you fixed with “Request a merge into the original”."))
    if (v.source?.fork && !fork) throw FORK_HERE()
    asked.push(v)
  }
  const mine = []
  for (const v of asked) {
    if (user.id && ['open', 'ready', 'conflicted'].includes(v.status) && await SE.checkMove(folder, v, user, { role })) mine.push(v)
  }
  for (const v of mine) await SE.closeMine(folder, v, user)
  const vs = []
  for (const id of ids) {
    const v = await S.variationFor(folder, id, user)
    if (v.source?.template) throw err(409, L('템플릿에서 시작한 프로젝트의 작업 공간은 통째로 반영하지 않아요. 고친 템플릿 파일만 「원본에 반영 요청」으로 보내 주세요.', "A workspace of a project started from a template isn't merged whole. Send only the template files you fixed with “Request a merge into the original”."))
    if (v.status !== 'ready') throw err(409, L(`'${v.title}' 은(는) 아직 반영할 수 없어요 (${S.STATUS[v.status]}).`, `'${v.title}' can't be merged yet (${S.statusText(v.status)}).`))
    vs.push(v)
  }
  const running = await q(`select id from pro_folder_integrations where folder_id=$1 and status in ('running','conflicted','resolving')`, [folder.id])
  if (running.length) throw err(409, L('이 지식에서 다른 반영이 진행 중이에요.', 'Another merge is in progress in this knowledge.'))
  if (picks && folder.kind !== 'skill') throw err(400, L('파일을 골라 반영하는 것은 스킬의 개선 후보에서만 해요.', 'Choosing files to merge is for a skill’s candidates only.'))
  const partial = picks ? await SF.checkPicks(folder, ids, picks) : {}
  await S.commitMain(folder, { name: user.name, email: user.email }, L('반영 전 main 의 편집 저장', 'Save edits on main before merging'))
  const id = crypto.randomUUID()
  // (each partly chosen candidate: a commit of its chosen files on the point it branched off, kept under refs/picks/<this merge>/<variation>)
  for (const [vid, paths] of Object.entries(partial)) await SF.pickCommit(folder, await S.variationById(vid), paths, { mergeId: id, user })
  const dir = intDir(folder, id)
  await fs.mkdir(path.dirname(dir), { recursive: true })
  const base = await G.head(folder.repo_path, folder.default_branch)
  await G.git(folder.repo_path, ['worktree', 'add', '-q', '--detach', dir, base])
  const [row] = await q(`insert into pro_folder_integrations (id, folder_id, variation_ids, policy, status, steps, base_commit, worktree_path, created_by)
                         values ($1,$2,$3,$4,'running','[]',$5,$6,$7) returning *`, [id, folder.id, vs.map((v) => v.id), policy, base, dir, user.id])
  return proceed(folder, row, user)
}

// merge the variations not merged yet; stop at the first conflict
async function proceed(folder, row, user) {
  const steps = row.steps || []
  for (const vid of row.variation_ids) {
    if (steps.some((s) => s.variation_id === vid)) continue
    const v = await S.variationById(vid)
    // (the commit merged is the branch's head now, kept with the step: a variation that moves past it is not called merged at the end)
    // (a candidate partly chosen — 「고른 파일 반영」: the commit of its chosen files instead of its branch)
    const pick = await G.head(folder.repo_path, SF.pickRef(row.id, vid))
    const at = pick || await G.head(folder.repo_path, `refs/heads/${v.branch}`)
    const out = await G.git(row.worktree_path, [...G.who(user.name, user.email), 'merge', '--no-ff', '--no-edit', '-m', pick ? L(`반영(고른 파일): ${v.title} (${v.branch})`, `Merge (chosen files): ${v.title} (${v.branch})`) : L(`반영: ${v.title} (${v.branch})`, `Merge: ${v.title} (${v.branch})`), at || v.branch], { check: false })
    const unmerged = (await G.git(row.worktree_path, ['diff', '--name-only', '--diff-filter=U'])).split('\n').filter(Boolean)
    if (unmerged.length) {
      const conflicts = []
      for (const p of unmerged) conflicts.push({ path: p, variation_id: vid, binary: await isBinaryConflict(row.worktree_path, p) })
      steps.push({ variation_id: vid, ok: false, title: v.title, head: at })
      await q(`update pro_folder_integrations set steps=$2, conflicts=$3, status='conflicted', updated_at=now() where id=$1`, [row.id, JSON.stringify(steps), JSON.stringify(conflicts)])
      await S.setStatus(v, 'conflicted')
      const r = await get(folder, row.id)
      if (row.policy === 'agent' && conflicts.every((c) => !c.binary)) return resolveWithAgent(folder, r, user)
      return r
    }
    if (/fatal|error/i.test(out) && !(await G.head(row.worktree_path))) throw err(500, out.slice(0, 300))
    steps.push({ variation_id: vid, ok: true, title: v.title, head: at })
    await q('update pro_folder_integrations set steps=$2, updated_at=now() where id=$1', [row.id, JSON.stringify(steps)])
  }
  return finish(folder, await get(folder, row.id), user)
}

async function isBinaryConflict(dir, p) {
  if (/\.(docx|xlsx|pptx|hwpx?|pdf|png|jpe?g|psd|mp4|wav|mp3)$/i.test(p)) return true
  const attr = await G.git(dir, ['check-attr', 'binary', '--', p], { check: false })
  return /binary: set/.test(attr)
}

// both sides of a conflicted file, for the screen: what main (plus what was merged before) has,
// and what the variation has
export async function sides(folder, row, rel) {
  const c = (row.conflicts || []).find((x) => x.path === rel)
  if (!c) throw err(404, L('충돌 파일이 아니에요.', "That file isn't in conflict."))
  const v = await S.variationById(c.variation_id)
  const ours = await G.git(row.worktree_path, ['show', `:2:${rel}`], { buffer: true, check: false })
  const theirs = await G.git(row.worktree_path, ['show', `:3:${rel}`], { buffer: true, check: false })
  const base = await G.git(row.worktree_path, ['show', `:1:${rel}`], { buffer: true, check: false })
  const txt = (b) => (c.binary || !b?.length ? null : b.toString('utf8'))
  return { path: rel, binary: c.binary, variation: { id: v.id, title: v.title, holder_name: v.holder_name }, base: txt(base), ours: txt(ours), theirs: txt(theirs) }
}

// choices: {path: 'ours'|'theirs'} — ours = main with the variations merged before this one
export async function choose(folder, row, user, choices = {}) {
  if (row.status !== 'conflicted') throw err(409, L('지금은 충돌을 풀 단계가 아니에요.', 'There is no conflict to resolve right now.'))
  for (const c of row.conflicts) {
    const side = choices[c.path]
    if (!['ours', 'theirs'].includes(side)) throw err(400, L(`'${c.path}' 의 쪽을 골라 주세요.`, `Please choose a side for '${c.path}'.`))
    await G.git(row.worktree_path, ['checkout', `--${side}`, '--', c.path])
    await G.git(row.worktree_path, ['add', '--', c.path])
  }
  return concludeConflict(folder, row, user, Object.fromEntries(row.conflicts.map((c) => [c.path, choices[c.path]])))
}

async function concludeConflict(folder, row, user, resolution) {
  await G.git(row.worktree_path, [...G.who(user.name, user.email), 'commit', '--no-edit', '-q'])
  const steps = row.steps.map((s) => (s.ok ? s : { ...s, ok: true, resolved: resolution }))
  for (const c of row.conflicts) await S.setStatus({ id: c.variation_id }, 'ready')
  await q(`update pro_folder_integrations set steps=$2, conflicts='[]', status='running', updated_at=now() where id=$1`, [row.id, JSON.stringify(steps)])
  return proceed(folder, await get(folder, row.id), user)
}

// a resolving agent gets copies of the conflicted text files (with the conflict markers) in its
// own run folder, edits them, and the result goes back into the integration checkout
// conclude: how the concluding step runs (a project's fork: under the project's lock, with what follows it — lib/projectForks.js resolve). The
// agent itself runs outside it; what it made goes in only while the record is still being resolved (「그만두기」 meanwhile → 409, nothing in)
export async function resolveWithAgent(folder, row, user, jwt, { conclude = (fn) => fn() } = {}) {
  if (row.conflicts.some((c) => c.binary)) throw err(400, L('문서·미디어 파일 충돌은 한쪽을 골라 주세요.', 'For a document or media file conflict, please choose one side.'))
  jwt = jwt || pendingJwt.get(user.id)
  if (!jwt) throw err(400, L('해결 에이전트를 부를 수 없어요(로그인 정보 없음).', "I can't call the resolving agent (no sign-in)."))
  // (only a record still open — waiting on its choice, or a resolution that never ended; one put away meanwhile (「그만두기」) is not brought back)
  const [on] = await q(`update pro_folder_integrations set status='resolving', updated_at=now() where id=$1 and status in ('conflicted','resolving') returning id`, [row.id])
  if (!on) throw err(409, L('그 사이에 병합을 그만두었어요.', 'The merge was stopped meanwhile.'))
  const room = `fold-merge-${row.id}`
  const dir = S.runCheckoutDir(room, folder)
  const container = S.runCheckoutContainer(room, folder)
  await fs.rm(dir, { recursive: true, force: true })
  for (const c of row.conflicts) {
    await fs.mkdir(path.dirname(path.join(dir, c.path)), { recursive: true })
    await fs.copyFile(path.join(row.worktree_path, c.path), path.join(dir, c.path))
  }
  const titles = row.steps.filter((s) => !s.ok).map((s) => s.title).join(', ')
  const msg = L(`지식 '${folder.name}' 에 변형(${titles})을 합치다가 충돌이 났어요. 작업 폴더: ${container}
충돌 파일: ${row.conflicts.map((c) => c.path).join(', ')}
각 파일의 <<<<<<< / ======= / >>>>>>> 표시 사이에 양쪽 변경이 있어요. 두 쪽의 의도를 모두 살려 하나로 합치고, 충돌 표시는 모두 지워서 파일을 저장하세요. ${RULES}
끝나면 무엇을 어떻게 합쳤는지 한두 문장으로 알려 주세요.`, `Merging the variations (${titles}) into the knowledge '${folder.name}' ran into conflicts. Working folder: ${container}
Conflicting files: ${row.conflicts.map((c) => c.path).join(', ')}
In each file both changes sit between the <<<<<<< / ======= / >>>>>>> markers. Combine them into one that keeps the intent of both, remove every conflict marker and save the file. ${rules()}
When you are done, say in one or two sentences what you combined and how.`)
  // the agent may run on another pod, with no disk in common: the files go to storage and come back from it (the chat's way)
  const seeded = await pushRoomDir(dir, container).catch((e) => { console.warn('[folders] resolve seed', e.message); return null })
  let note = ''
  try {
    note = await runAgent({ jwt, user, conversationId: room, message: msg })
  } catch (e) {
    // (back to choosing — not a record put away meanwhile: 「그만두기」 ended it)
    await q(`update pro_folder_integrations set status='conflicted', updated_at=now() where id=$1 and status='resolving'`, [row.id])
    throw e
  }
  if (seeded) await pullRoomChanges(container, seeded, dir).catch((e) => console.warn('[folders] resolve pull', e.message))
  const texts = []
  for (const c of row.conflicts) {
    const text = await fs.readFile(path.join(dir, c.path), 'utf8')
    if (/^(<<<<<<<|>>>>>>>)/m.test(text)) {
      await q(`update pro_folder_integrations set status='conflicted', updated_at=now() where id=$1 and status='resolving'`, [row.id])
      throw err(422, L(`해결 에이전트가 '${c.path}' 의 충돌을 다 풀지 못했어요. 직접 골라 주세요.`, `The resolving agent couldn't resolve every conflict in '${c.path}'. Please choose yourself.`))
    }
    texts.push([c.path, text])
  }
  await fs.rm(dir, { recursive: true, force: true }).catch(() => {})
  return conclude(async () => {
    const cur = await get(folder, row.id)
    if (cur?.status !== 'resolving') throw err(409, L('그 사이에 병합을 그만두었어요.', 'The merge was stopped meanwhile.'))
    for (const [rel, text] of texts) {
      await assertNoLink(row.worktree_path, rel)
      await fs.writeFile(path.join(row.worktree_path, rel), text)
      await G.git(row.worktree_path, ['add', '--', rel])
    }
    return concludeConflict(folder, cur, user, { agent: note.slice(0, 600) })
  })
}
// the merge screen calls start() with the user's token; an agent-policy merge needs it later
export const pendingJwt = new Map()

async function finish(folder, row, user) {
  const result = await G.head(row.worktree_path)
  // (a commit in what comes in that says this server's folder trash made it — only the trash itself, on main, makes those: folders/trash.js
  // reads its marks from them — is never merged: a workroom's own git, or anything else that set that name, would forge one)
  const { TRASH_COMMITTER_EMAIL } = await import('./pushCheck.js')
  const forged = (await G.git(folder.repo_path, ['log', '--format=%ce', `${folder.default_branch}..${result}`], { check: false })).split('\n').map((x) => x.trim().toLowerCase())
  if (forged.includes(TRASH_COMMITTER_EMAIL)) {
    // (put away as 「그만두기」 does: the integration's worktree goes, its variations stay as they were)
    await abort(folder, row)
    throw err(409, L('반영할 변형에 서버의 휴지통 이름으로 만든 커밋이 있어 반영하지 않았어요.', "A variation to merge holds a commit made in the name of this server's folder trash, so nothing was merged."), 'trash_forged')
  }
  // people may have edited main meanwhile: keep their edit, then try to move main forward
  // (one writer in main: an IeumOffice save does not land between the save and the fast-forward)
  const ff = await S.serial(folder.id, async () => {
    await S.commitMainNow(folder, { name: user.name, email: user.email }, L('반영 전 main 의 편집 저장', 'Save edits on main before merging'))
    return G.git(folder.repo_path, ['merge', '--ff-only', '-q', result], { check: false })
  })
  const now = await G.head(folder.repo_path, folder.default_branch)
  if (now !== result) {
    // main moved: merge the integration result into it (a plain merge; conflicts here go back to the screen)
    const out = await G.git(folder.repo_path, [...G.who(user.name, user.email), 'merge', '--no-edit', '-m', L('일괄 반영', 'Merge all'), result], { check: false })
    const unmerged = (await G.git(folder.repo_path, ['diff', '--name-only', '--diff-filter=U'])).trim()
    if (unmerged) {
      await G.git(folder.repo_path, ['merge', '--abort'], { check: false })
      await q(`update pro_folder_integrations set status='aborted', updated_at=now() where id=$1`, [row.id])
      throw err(409, L(`반영하는 사이 main 이 바뀌어 충돌이 났어요. 다시 반영해 주세요. (${ff || out})`, `main changed during the merge and now conflicts. Please merge again. (${ff || out})`).slice(0, 300))
    }
  }
  const head = await G.head(folder.repo_path, folder.default_branch)
  for (const vid of row.variation_ids) {
    const v = await S.variationById(vid)
    // (a checkout that is still there — opened before seats, or by a path that did not ask — is saved on its branch, not thrown away; one
    // that could not be saved stays where it is)
    let closed = true
    if (v.worktree_path) await SE.closeServer(folder, v, { system: true, status: null, reason: L('이 변형을 반영해서 작업실을 닫았어요.', 'This variation was merged, so the workroom was closed.') })
      .catch((e) => { closed = false; console.warn('[folders] merge close', e.message) })
    // merged only when what was merged is all it has: a branch that moved past the merged commit (or a checkout that could not be saved)
    // keeps its new work as a variation to review again
    const merged = (row.steps || []).find((x) => x.variation_id === vid)?.head
    const now = await G.head(folder.repo_path, `refs/heads/${v.branch}`)
    const whole = closed && (!merged || !now || now === merged)
    await q(`update pro_folder_variations set status=$2, updated_at=now() where id=$1`, [vid, whole ? 'merged' : 'ready'])
    if (!whole) console.warn(`[folders] ${v.branch} moved past what was merged (${String(merged).slice(0, 8)} → ${String(now).slice(0, 8)}): left ready`)
  }
  await G.git(folder.repo_path, ['worktree', 'remove', '--force', row.worktree_path], { check: false })
  await G.git(folder.repo_path, ['worktree', 'prune'], { check: false })
  await q(`update pro_folder_integrations set status='done', result_commit=$2, worktree_path=null, updated_at=now() where id=$1`, [row.id, head])
  await S.touch(folder)
  // (the chosen files of each partly chosen candidate, read back from its pick commit — then the pick refs go)
  const picks = await picksOf(folder, row)
  await dropPicks(folder, row)
  if (folder.kind === 'skill') await afterMerge(folder, row.variation_ids, user, { picks }).catch((e) => console.warn('[skills] after merge', e.message))
  reindex(folder).catch((e) => console.warn('[folders] reindex', e.message))
  return get(folder, row.id)
}

// the pick commits of a merge (refs/picks/<merge>/<variation> — 「고른 파일 반영」): what each chose → {variationId: [paths]}
async function picksOf(folder, row) {
  const out = {}
  for (const vid of row.variation_ids || []) {
    const ref = SF.pickRef(row.id, vid)
    if (!(await G.head(folder.repo_path, ref))) continue
    out[vid] = (await G.git(folder.repo_path, ['diff-tree', '--no-commit-id', '--name-only', '-r', '-z', '--no-renames', `${ref}^`, ref], { check: false })).split('\0').filter(Boolean)
  }
  return out
}
async function dropPicks(folder, row) {
  const refs = (await G.git(folder.repo_path, ['for-each-ref', '--format=%(refname)', `refs/picks/${row.id}/`], { check: false })).split('\n').filter(Boolean)
  for (const r of refs) await G.git(folder.repo_path, ['update-ref', '-d', r], { check: false })
}

export async function abort(folder, row) {
  await dropPicks(folder, row).catch(() => {})
  if (row.worktree_path) {
    await G.git(row.worktree_path, ['merge', '--abort'], { check: false })
    await G.git(folder.repo_path, ['worktree', 'remove', '--force', row.worktree_path], { check: false })
    await G.git(folder.repo_path, ['worktree', 'prune'], { check: false })
  }
  for (const c of row.conflicts || []) await S.setStatus({ id: c.variation_id }, 'ready')
  await q(`update pro_folder_integrations set status='aborted', worktree_path=null, updated_at=now() where id=$1`, [row.id])
  return get(folder, row.id)
}
