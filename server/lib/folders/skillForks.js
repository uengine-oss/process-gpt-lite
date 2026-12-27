// 스킬의 「내 fork」 (change openspec/changes/skill-fork-lifecycle — spec skill-lifecycle, design.md 결정 1~7).
// A person's fork of a skill is one variation of the skill's folder (kind 'person', source.skill_fork), one per person per skill (a partial unique
// index, sql/080). Refining the skill in chat adds commits to it (folders/work.js), the person's turns follow it until it is merged (lib/agent.js
// delegate: a note per fork, read through the MCP folder_read with line 'my-fork' — mcp/folders.js — wherever the agent runs), and the skill's
// main gathers it as an improvement candidate (its 반영 요청 row — folders/skills.js requestMerge). Main moving is merged into every open fork
// without a working copy (git merge-tree). The outputs of the fork's runs are kept as pointers (pro_skill_fork_runs) and shown to the skill's
// reviewers only while the fork's person allows it — files that sit in a folder only with the reviewer's own access to that folder.
// Off (the old way: a variation per run) where sql/080 is missing or the company keeps its skills in a git provider.
import crypto from 'node:crypto'
import fs from 'node:fs/promises'
import path from 'node:path'
import { config } from '../../config.js'
import { q } from '../supa.js'
import { emit } from '../bus.js'
import { L, langOf } from '../lang.js'
import * as G from './git.js'
import * as S from './service.js'
import { commitEntries, entryOf } from './pickCommit.js'

const T = () => config.tenantId
const err = (status, message, code) => Object.assign(new Error(message), { status, ...(code ? { code } : {}) })
export const LIVE = ['open', 'ready', 'conflicted']
export const isFork = (v) => v?.source?.skill_fork === true
export const LINE = 'my-fork'
export const MAX_PICKS = 200

// ---------- on or off ----------
const readyMemo = new Map() // tenant → {at, ok}
export async function ready() {
  const key = String(T())
  const hit = readyMemo.get(key)
  if (hit && Date.now() - hit.at < 60_000) return hit.ok
  let ok = false
  try {
    const [r] = await q(`select to_regclass('public.pro_skill_fork_runs') is not null as t, to_regclass('public.pro_folder_variations_skill_fork') is not null as i`)
    ok = !!(r?.t && r?.i)
    if (ok) ok = !(await (await import('./skills.js')).providerConfigured())
  } catch { ok = false }
  readyMemo.set(key, { at: Date.now(), ok })
  return ok
}
export const forgetReady = () => readyMemo.clear()

async function rules() {
  const { rulesOf } = await import('../skillMention.js')
  return (await rulesOf()).rules
}

// ---------- the fork ----------
export async function forkOf(folder, userId) {
  if (!folder || !userId) return null
  const [v] = await q(`select * from pro_folder_variations where folder_id=$1 and holder_id=$2 and source->>'skill_fork'='true' and status = any($3)
                       order by created_at desc limit 1`, [folder.id, String(userId), LIVE])
  return v || null
}
// the skills a person has a fork of (lib/skillMention.js offers them first)
export async function forkSkillNames(user) {
  if (!(await ready())) return []
  return (await q(`select distinct f.settings->>'skill_name' as name from pro_folder_variations v join pro_folders f on f.id=v.folder_id
                   where f.tenant_id=$1 and f.kind='skill' and v.holder_id=$2 and v.source->>'skill_fork'='true' and v.status = any($3)`, [T(), String(user.id), LIVE])).map((r) => r.name)
}

// the person's fork of the skill — found, or made from main (two at once: the index lets one in, the other reads it) → {v, created}
export async function forkFor(folder, user) {
  if (folder?.kind !== 'skill') throw err(400, L('스킬이 아니에요.', "That isn't a skill folder."))
  const have = await forkOf(folder, user.id)
  if (have) return { v: have, created: false }
  const branch = `var/u/${String(user.id).replace(/[^A-Za-z0-9]/g, '').slice(0, 8)}/fork-${crypto.randomBytes(3).toString('hex')}`
  const label = L(`${user.name || ''} 님의 내 fork`, `${user.name || ''}'s fork`).trim()
  try {
    const v = await S.createVariation(folder, { title: label, kind: 'person', branch, holder: { type: 'user', id: user.id, name: user.name }, createdBy: user.id,
      source: { skill_fork: true, use: true, label } })
    return { v, created: true }
  } catch (e) {
    if (String(e?.code) !== '23505') throw e
    await G.git(folder.repo_path, ['branch', '-D', branch], { check: false })
    const again = await forkOf(folder, user.id)
    if (!again) throw e
    return { v: again, created: false }
  }
}

// 「메인으로 돌아가기」 · 「내 fork 다시 쓰기」 — the fork's person only (403 for a fork of someone else's — vid; 404 without one)
export async function setUse(folder, user, use, vid = null) {
  const v = vid ? await S.variation(folder, vid).catch(() => null) : await forkOf(folder, user.id)
  if (!v || !isFork(v) || !LIVE.includes(v.status)) throw err(404, L('내 fork 가 없어요.', "You don't have a fork of this skill."))
  if (String(v.holder_id) !== String(user.id)) throw err(403, L('내 fork 를 가진 사람만 바꿀 수 있어요.', 'Only the fork’s person can change this.'), 'fork_not_yours')
  await q(`update pro_folder_variations set source = source || jsonb_build_object('use', $2::boolean), updated_at=now() where id=$1`, [v.id, !!use])
  emit(user.id, 'folders', { slug: folder.slug, variation: v.id })
  return { use: !!use }
}

// a fork is the person's own: discarding it is theirs only (other people — a colleague with the run role, a reviewer — 403); a fork is never
// handed over (409) — folders/handover.js · routes/folders.js call these where the project's working copies are refused
export function discardRule(v, user) {
  if (isFork(v) && String(v.holder_id) !== String(user?.id || '')) throw err(403, L('내 fork 는 그 주인만 버릴 수 있어요.', 'Only its person can discard a fork.'), 'fork_not_yours')
}
export function handoverRule(v) {
  if (isFork(v)) throw err(409, L('내 fork 는 넘기지 않아요. 받는 사람은 다듬으면 자기 fork 를 받아요.', "A fork isn't handed over. Others get a fork of their own when they refine the skill."), 'fork_no_handover')
}

// a fork closed (all merged, or discarded by its person): its 반영 요청 closes, its runs go
export async function closed(folder, v, { merged = false } = {}) {
  if (!isFork(v)) return
  if (v.source?.pr_id) await q(`update resource_pull_requests set status=$2, updated_at=now()${merged ? ', merged_at=now()' : ''} where id=$1 and status in ('OPEN','CHANGES_REQUESTED','APPROVED')`, [v.source.pr_id, merged ? 'MERGED' : 'CLOSED']).catch((e) => console.warn('[skill-forks] close request', e.message))
  if (await ready()) await q('delete from pro_skill_fork_runs where variation_id=$1', [v.id]).catch((e) => console.warn('[skill-forks] runs', e.message))
}

// ---------- the person's turns ----------
// which turns follow the person's forks (design 결정 2): a turn of the person's own words (its message is the turn's), or a prompt schedule's
// turn — never a run the server starts quietly (silent: a process step's agent run, the mining worker), a narrowed job, or a shared folder's
// run room (folderTurn works on the fork itself). A schedule that names a skill never reaches delegate (lib/missions.js runs the skill itself:
// main — the delegated judgment of 4차 검증 B4-1)
export const noteApplies = ({ silent = false, narrow = false, folderPin = false, personTurn = false, scheduleId = null } = {}) =>
  !silent && !narrow && !folderPin && (!!personTurn || !!scheduleId)
// the forks a person's turn follows: in use, the latest changed first, at most maxForksInTurn
export async function inUse(user, { max = 10 } = {}) {
  if (!user?.id || !(await ready())) return []
  return q(`select v.id, v.branch, v.updated_at, f.id as folder_id, f.slug, f.name, f.settings->>'skill_name' as skill
            from pro_folder_variations v join pro_folders f on f.id=v.folder_id
            where f.tenant_id=$1 and f.kind='skill' and v.holder_id=$2 and v.source->>'skill_fork'='true' and coalesce(v.source->>'use','true') <> 'false'
              and v.status = any($3) and ${S.notTrashed('f')}
            order by v.updated_at desc limit $4`, [T(), String(user.id), LIVE, Math.max(0, Number(max) || 0)])
}
// what the turn is told: per fork, follow it instead of the installed skill, and how to read it → {text, forks: [{id, slug, skill}]}
// (only the forks of skills the person may still run — a 「구성원」 skill's member who left it, or went down to viewer, or whose skill went
// back to 「비공개」, is not told to follow their fork: openspec/changes/knowledge-types 결정 14)
export async function turnNote(user) {
  const SK = await import('./skills.js')
  const forks = []
  // (nor the fork of a learned way: the note of the learned ways names it, or leaves it out — lib/learned/ways.js turnNote)
  const ways = await SK.learnedOf(user?.id)
  for (const f of await inUse(user, { max: (await rules()).maxForksInTurn })) {
    if (ways.all.has(f.skill)) continue
    const folder = await S.folderById(f.folder_id).catch(() => null)
    if (folder && await SK.runAccess(folder, user).catch(() => null)) forks.push(f)
  }
  if (!forks.length) return { text: '', forks: [] }
  const lines = forks.map((f) => L(
    `- 스킬 '${f.skill}': 설치된 판 대신 이 사람의 내 fork 를 따르세요. folder_read 도구로 읽으세요 — folder "${f.slug}", line "${LINE}", path "SKILL.md"(같은 fork 의 다른 파일도 같은 방법으로).`,
    `- Skill '${f.skill}': follow this person's fork instead of the installed one. Read it with the folder_read tool — folder "${f.slug}", line "${LINE}", path "SKILL.md" (other files of the fork the same way).`))
  return { forks: forks.map((f) => ({ id: f.id, slug: f.slug, skill: f.skill })),
    text: `\n\n${L('[내 fork] 이 사람은 아래 스킬의 고친 판(내 fork)을 쓰는 중이에요. 그 스킬을 쓸 때만 따르세요:', "[My fork] This person uses an edited version (their fork) of the skills below. Follow it only when you use that skill:")}\n${lines.join('\n')}` }
}
// folder_read({folder, path, line: 'my-fork'}) — the skill folder by its slug (not the member list: a shared skill is run by everyone in the
// company with the run role, not its members), whether the caller may run the skill now (skills.js runAccess — its author, the company when
// shared, a 「구성원」 skill's members with the run role), the caller's own fork, its branch → {folder, v, p, buf} | {error}
export async function readForkFile(user, key, rel) {
  const none = { error: L(`'${key}' 스킬을 찾지 못했어요.`, `I couldn't find the skill folder '${key}'.`) }
  const folder = await S.folderBySlug(String(key || '').trim()).catch(() => null)
  if (!folder || folder.kind !== 'skill') return none
  const may = await (await import('./skills.js')).runAccess(folder, user).catch(() => null)
  if (!may) {
    // (a fork of one who may not run the skill any more — left its item, down to viewer, its audience back to 「비공개」: said so, never read)
    return (await forkOf(folder, user.id)) ? { error: L('이 스킬은 지금 쓸 수 없어요.', "This skill can't be used right now."), unusable: true } : none
  }
  const v = await forkOf(folder, user.id)
  if (!v) return { error: L('이 스킬에 내 fork 가 없어요 — 메인(설치된 판)을 쓰세요.', 'There is no fork of this skill — use the main (installed) one.'), noFork: true }
  const p = S.safeRel(rel)
  const buf = await S.readBlob(folder, v.id, p)
  return { folder, v, p, buf }
}
// a turn that read its forks' files (folder_read with line 'my-fork' — the stream's tool calls): one run each, with the answer and the
// turn's file cards as pointers
export async function recordRun({ forkIds = [], user, threadId = null, conv = null, msgId = null, fileIds = [], status = 'done' }) {
  if (!forkIds.length || !(await ready())) return 0
  let n = 0
  for (const id of new Set(forkIds)) {
    const v = await S.variationById(id).catch(() => null)
    if (!v || !isFork(v) || String(v.holder_id) !== String(user.id) || !LIVE.includes(v.status)) continue
    await q(`insert into pro_skill_fork_runs (tenant_id, folder_id, variation_id, user_id, thread_id, conversation_id, message_id, file_ids, status)
             values ($1,$2,$3,$4,$5,$6,$7,$8,$9)`, [T(), v.folder_id, v.id, String(user.id), threadId, conv ? String(conv) : null, msgId, JSON.stringify(fileIds.filter(Boolean).map(String)),
      ['done', 'failed', 'stopped'].includes(status) ? status : 'done'])
    n++
  }
  return n
}

// ---------- main into the forks ----------
// One fork takes main (no working copy: git merge-tree). A run holding its working copy: later (its end tries again). Main and the fork changed
// the same lines: the fork stays, marked (source.behind), and its person hears it once per main commit (the conditional update says who).
export async function syncMain(folder, v) {
  if (!isFork(v) || !LIVE.includes(v.status)) return { skipped: 'closed' }
  if (v.worktree_path) return { skipped: 'busy' }
  const repo = folder.repo_path
  const main = await G.head(repo, folder.default_branch)
  const head = await G.head(repo, `refs/heads/${v.branch}`)
  if (!main || !head) return { skipped: 'no-ref' }
  if ((await G.mergeBase(repo, main, head)) === main) {
    if (v.source?.behind) await q(`update pro_folder_variations set source = source - 'behind' where id=$1`, [v.id])
    return { merged: false, upToDate: true }
  }
  // (under the variation's disk lease — folders/seats.js onDisk: the same lease a run takes to check its working copy out, held in the
  // database across servers — and only while no place holds its working copy. It waits a moment behind other work on the variation (a run
  // ending right now); still held: later — a run's end tries again)
  const SE = await import('./seats.js')
  return SE.onDisk(String(v.id), async () => {
    const seat = await SE.seatOf(v.id).catch(() => null)
    const now = await S.variationById(v.id)
    if (seat || now?.worktree_path || !LIVE.includes(now?.status)) return { skipped: 'busy' }
    return mergeMainIn(folder, now, main)
  }, { wait: SYNC_WAIT_MS }).catch((e) => { if (e?.why === 'busy') return { skipped: 'busy' }; throw e })
}
const SYNC_WAIT_MS = 5000
// (syncMain's work, under the variation's lease)
async function mergeMainIn(folder, v, main) {
  const repo = folder.repo_path
  const head = await G.head(repo, `refs/heads/${v.branch}`)
  if (!head) return { skipped: 'no-ref' }
  return S.serial(folder.id, async () => {
    let out = '', conflicted = false
    try { out = await G.git(repo, ['merge-tree', '--write-tree', '--name-only', '--no-messages', head, main]) } catch (e) {
      if (e.code !== 1) throw e
      conflicted = true; out = e.stdout
    }
    const lines = out.split('\n').map((x) => x.trim()).filter(Boolean)
    if (conflicted) {
      const files = [...new Set(lines.slice(1))].slice(0, 20)
      const [marked] = await q(`update pro_folder_variations set source = source || jsonb_build_object('behind', $2::jsonb)
                                where id=$1 and coalesce(source->'behind'->>'main','') <> $3 returning id`, [v.id, JSON.stringify({ main, files, at: new Date().toISOString() }), main])
      if (marked) {
        const name = folder.settings?.skill_name || folder.name
        await notice(v.holder_id, null, {
          ko: [`[스킬] '${name}' 메인과 내 fork 가 겹치는 곳이 있어요`, `메인과 내 fork 가 같은 곳을 바꿨어요: ${files.join(', ')} — 반영할 때 어느 쪽을 쓸지 고르게 돼요.`],
          en: [`[Skill] '${name}': main and your fork overlap`, `Main and your fork changed the same place: ${files.join(', ')} — whoever merges it will choose a side.`] }, `/folders/${folder.slug}?tab=candidates`)
      }
      return { merged: false, conflict: files }
    }
    const tree = lines[0]
    const msg = L('메인을 내 fork 에 합침', 'Merge main into the fork')
    const commit = (await G.git(repo, ['commit-tree', tree, '-p', head, '-p', main, '-m', msg],
      { env: { GIT_AUTHOR_NAME: 'pgpt-pro', GIT_AUTHOR_EMAIL: 'folders@pgpt-pro.local', GIT_COMMITTER_NAME: 'pgpt-pro', GIT_COMMITTER_EMAIL: 'folders@pgpt-pro.local' } })).trim()
    // (only when the fork is still where it was: a run or another server that moved it meanwhile is not overwritten — this one stops)
    const moved = await G.git(repo, ['update-ref', `refs/heads/${v.branch}`, commit, head], { check: false }).then(() => false, () => true)
    if (moved || (await G.head(repo, `refs/heads/${v.branch}`)) !== commit) return { merged: false, skipped: 'moved' }
    await q(`update pro_folder_variations set head_commit=$2, source = source - 'behind', updated_at=now() where id=$1`, [v.id, commit])
    return { merged: true, commit }
  })
}
// A section put at the end of the person's fork's SKILL.md (what raising taught about a company skill — lib/learned/ways.js), without a working
// copy: under the variation's disk lease as syncMain, never while a run holds the fork's files. → the fork; 409 while it is busy
// expect: the fork's text this section was tested with — another by now, and nothing is added
export async function addSection(folder, user, text, { expect = null } = {}) {
  const { v } = await forkFor(folder, user)
  const busy = () => err(409, L('지금 이 스킬의 내 fork 를 고치는 중이에요. 잠시 뒤에 다시 저장해 주세요.', 'Your fork of this skill is being edited. Save again in a moment.'), 'busy')
  const SE = await import('./seats.js')
  return SE.onDisk(String(v.id), async () => {
    const now = await S.variationById(v.id), repo = folder.repo_path
    if (await SE.seatOf(v.id).catch(() => null) || now?.worktree_path || !LIVE.includes(now?.status)) throw busy()
    const head = await G.head(repo, `refs/heads/${v.branch}`)
    const at = (await G.lsTree(repo, head)).map((x) => x.path).find((p) => p.toLowerCase() === 'skill.md')
    if (!at) throw err(404, L('스킬의 SKILL.md 를 찾지 못했어요.', "Couldn't find the skill's SKILL.md."))
    const was = (await G.show(repo, head, at)).toString('utf8')
    if (was.includes(text)) return now
    if (expect !== null && was !== expect) throw err(409, L('그사이 이 스킬의 내 fork가 바뀌었어요. 다시 저장하면 바뀐 글로 한 번 더 확인해요.', 'Your fork of this skill changed meanwhile. Save again to test it with the changed text.'), 'changed')
    const blob = (await G.git(repo, ['hash-object', '-w', '--stdin'], { input: `${was.trimEnd()}\n\n${text.trim()}\n` })).trim()
    const commit = await commitEntries(repo, { parent: head, entries: [{ path: at, blob, mode: (await entryOf(repo, head, at))?.mode || '100644' }],
      message: L('높은 모델이 해낸 방식을 더함', 'Add how a higher model did it'), who: { name: user.name, email: user.email } })
    const moved = await G.git(repo, ['update-ref', `refs/heads/${v.branch}`, commit, head], { check: false }).then(() => false, () => true)
    if (moved || (await G.head(repo, `refs/heads/${v.branch}`)) !== commit) throw busy()
    await q('update pro_folder_variations set head_commit=$2, updated_at=now() where id=$1', [v.id, commit])
    return now
  }, { wait: SYNC_WAIT_MS }).catch((e) => { if (e?.why === 'busy') throw busy(); throw e })
}
export async function syncAll(folder) {
  if (folder?.kind !== 'skill' || !(await ready())) return []
  const forks = await q(`select * from pro_folder_variations where folder_id=$1 and source->>'skill_fork'='true' and status = any($2)`, [folder.id, LIVE])
  const out = []
  for (const v of forks) out.push({ id: v.id, ...(await syncMain(folder, v).catch((e) => ({ error: e.message }))) })
  return out
}

// ---------- candidates ----------
// what a candidate still changes: files it changed since it branched off (three-dot) whose content differs from main now — a file already in
// main drops out at once, before main is merged into the fork
export async function candidateFiles(folder, v) {
  const repo = folder.repo_path
  const changed = await G.changes(repo, folder.default_branch, v.branch).catch(() => [])
  if (!changed.length) return []
  const now = await G.git(repo, ['diff', '--name-only', '-z', '--no-renames', folder.default_branch, v.branch], { check: false })
  const differs = new Set(now.split('\0').filter(Boolean))
  return changed.filter((c) => differs.has(c.path))
}
// (a change asked of the skill in a project's room — openspec/changes/project-start-pick-types: the project reads the skill, and only a request to
// change it makes a variation of it (folders/work.js from_project) — or a project that worked in the skill itself before: 「프로젝트에서」)
export const kindOf = (v) => (isFork(v) ? 'fork' : v.source?.local_job ? 'pc' : (v.source?.candidate === 'source' || v.source?.from?.slug) ? 'folder'
  : (v.source?.project || v.source?.from_project) ? 'project' : 'old')

async function runCounts(ids) {
  if (!ids.length || !(await ready())) return new Map()
  const rows = await q(`select variation_id, count(*)::int as n, count(*) filter (where status='done')::int as done, count(*) filter (where status='failed')::int as failed
                        from pro_skill_fork_runs where variation_id = any($1) group by variation_id`, [ids])
  return new Map(rows.map((r) => [String(r.variation_id), { n: r.n, done: r.done, failed: r.failed }]))
}
const outputsOf = (v) => v.source?.outputs || {}

// the skill's improvement candidates, as one viewer sees them (who may see the folder — routes check that): forks and variations with a
// 반영 요청, any way they came; what each still changes, its runs, overlap with main, whether its outputs are shared and asked for
export async function candidates(folder, viewer, { canMerge = false } = {}) {
  const rows = await q(`select * from pro_folder_variations where folder_id=$1 and status = any($2) and (source->>'skill_fork'='true' or source ? 'pr_id')
                        order by updated_at desc limit 100`, [folder.id, LIVE])
  const counts = await runCounts(rows.map((v) => v.id))
  const out = []
  for (const v of rows) {
    if (!S.visibleTo(v, viewer)) continue
    const files = await candidateFiles(folder, v)
    // (a fork with nothing left to bring: not a candidate — it is closed when a merge empties it)
    if (!files.length && isFork(v)) continue
    const o = outputsOf(v)
    const mine = String(v.holder_id) === String(viewer.id)
    const asks = (o.asks || []).filter((a) => a.state === 'open')
    const myAsk = (o.asks || []).filter((a) => String(a.by) === String(viewer.id)).at(-1) || null
    out.push({
      id: v.id, kind: kindOf(v), title: v.title, branch: v.branch, status: v.status, mine,
      by: { id: v.holder_id, name: v.holder_name || '' }, at: v.updated_at, summary: v.change_card?.summary || v.source?.label || '',
      files: files.map((f) => ({ path: f.path, change: f.change, add: f.add, del: f.del, binary: !!f.binary })),
      runs: counts.get(String(v.id)) || { n: 0, done: 0, failed: 0 },
      behind: v.source?.behind ? { files: v.source.behind.files || [], at: v.source.behind.at } : null,
      use: isFork(v) ? v.source?.use !== false : null,
      pr: v.source?.pr_id || null,
      outputs: { shared: !!o.shared, asks: mine ? asks.map((a) => ({ name: a.name, at: a.at })) : [], asked: myAsk ? { state: myAsk.state, at: myAsk.at } : null,
        canSee: mine || (canMerge && !!o.shared) },
    })
  }
  return out
}
// the viewer's own fork of the skill, for the band on the skill's screen → {id, use, files, behind} | null
export async function myFork(folder, user) {
  if (!(await ready())) return null
  const v = await forkOf(folder, user.id)
  if (!v) return null
  return { id: v.id, use: v.source?.use !== false, files: (await candidateFiles(folder, v)).length, behind: !!v.source?.behind, status: v.status }
}

// ---------- outputs, only when its person allows it ----------
async function candidateOf(folder, vid) {
  const v = await S.variation(folder, vid)
  if (!LIVE.includes(v.status) || !(isFork(v) || v.source?.pr_id)) throw err(404, L('개선 후보를 찾지 못했어요.', "I couldn't find that candidate."))
  return v
}
const isHolder = (v, user) => v.holder_type === 'user' && String(v.holder_id) === String(user.id)
async function mayReview(folder, user) { return (await import('./skills.js')).canMerge(folder, user) }

// 「결과물 함께 보이기」 on or off — the candidate's person only
export async function shareOutputs(folder, vid, user, shared) {
  const v = await candidateOf(folder, vid)
  if (!isHolder(v, user)) throw err(403, L('결과물은 그 후보를 만든 사람만 함께 보이게 할 수 있어요.', 'Only the candidate’s person can share its outputs.'))
  // (allowing it answers every open request)
  await q(`update pro_folder_variations set source = jsonb_set(source, '{outputs}', coalesce(source->'outputs','{}'::jsonb) || jsonb_build_object('shared', $2::boolean, 'at', now(), 'by', $3::text)
             || case when $2::boolean then jsonb_build_object('asks', coalesce((select jsonb_agg(case when a->>'state'='open' then a || '{"state":"granted"}'::jsonb else a end)
                  from jsonb_array_elements(coalesce(source->'outputs'->'asks','[]'::jsonb)) a), '[]'::jsonb)) else '{}'::jsonb end) where id=$1`, [v.id, !!shared, String(user.id)])
  emit(user.id, 'folders', { slug: folder.slug, variation: v.id })
  return { shared: !!shared }
}
// 「결과물 보기 요청」 — a reviewer; an open request of theirs stays as it is; the candidate's person hears it at most once a day per reviewer
export async function askOutputs(folder, vid, user) {
  const v = await candidateOf(folder, vid)
  if (!(await mayReview(folder, user))) throw err(403, L('결과물 보기는 이 스킬을 반영하는 사람(작성자 · 에이전트 담당자)만 요청해요.', "Only the skill's reviewers (its author and agent owners) ask to see outputs."))
  if (isHolder(v, user)) return { state: 'mine' }
  const asks = outputsOf(v).asks || []
  const open = asks.find((a) => String(a.by) === String(user.id) && a.state === 'open')
  if (open || outputsOf(v).shared) return { state: outputsOf(v).shared ? 'shared' : 'open' }
  const last = asks.filter((a) => String(a.by) === String(user.id) && a.notified_at).map((a) => Date.parse(a.notified_at)).sort().at(-1) || 0
  const notify = Date.now() - last > 24 * 3600_000
  const ask = { by: String(user.id), name: user.name || '', at: new Date().toISOString(), state: 'open', ...(notify ? { notified_at: new Date().toISOString() } : {}) }
  await q(`update pro_folder_variations set source = jsonb_set(source, '{outputs}', coalesce(source->'outputs','{}'::jsonb)
             || jsonb_build_object('asks', coalesce(source->'outputs'->'asks','[]'::jsonb) || $2::jsonb)) where id=$1`, [v.id, JSON.stringify([ask])])
  if (notify && v.holder_type === 'user') {
    const name = folder.settings?.skill_name || folder.name
    await notice(v.holder_id, user, {
      ko: [`[스킬] ${user.name} 님이 결과물을 보고 싶어 해요 — ${name}`, `'${name}' 스킬 개선 후보로 돈 실행의 결과물을 보고 싶어 해요. 개선 후보에서 「함께 보이기」를 누르면 보여요.`],
      en: [`[Skill] ${user.name} wants to see the outputs — ${name}`, `${user.name} wants to see the outputs of the runs on your candidate for the '${name}' skill. Press “Share outputs” on the candidate to let them.`] },
      `/folders/${folder.slug}?tab=candidates&c=${v.id}`)
  }
  emit(user.id, 'folders', { slug: folder.slug, variation: v.id })
  return { state: 'open', notified: notify }
}
// 「지금은 안 함」 — the candidate's person: the open requests close (asking again is allowed)
export async function declineOutputs(folder, vid, user) {
  const v = await candidateOf(folder, vid)
  if (!isHolder(v, user)) throw err(403, L('그 후보를 만든 사람만 답해요.', 'Only the candidate’s person answers.'))
  await q(`update pro_folder_variations set source = jsonb_set(source, '{outputs,asks}', coalesce((select jsonb_agg(case when a->>'state'='open' then a || '{"state":"declined"}'::jsonb else a end)
             from jsonb_array_elements(coalesce(source->'outputs'->'asks','[]'::jsonb)) a), '[]'::jsonb), true) where id=$1 and source ? 'outputs'`, [v.id])
  emit(user.id, 'folders', { slug: folder.slug, variation: v.id })
  return { ok: true }
}

// who may see a candidate's outputs: its person, or a reviewer while it is shared (403 otherwise — checked on every read)
async function seeOutputs(folder, v, user) {
  if (isHolder(v, user)) return 'holder'
  if (!outputsOf(v).shared || !(await mayReview(folder, user))) throw err(403, L('이 후보의 결과물은 작업자가 함께 보이게 했을 때 검토자만 볼 수 있어요.', "This candidate's outputs are shown to its reviewers only while its person shares them."), 'outputs_hidden')
  return 'reviewer'
}
// where a file card's file sits: a folder (a project's folder file, a card filed into a shared folder) → {slug} | null (the room's own card)
const folderOfCard = (c) => (c?.projectFile?.slug ? { slug: c.projectFile.slug } : c?.copyGone?.why === 'filed' && c.filing?.filed?.slug ? { slug: c.filing.filed.slug } : null)
async function folderReadable(slug, user) { try { await S.access(slug, user, 'viewer'); return true } catch { return false } }

// the outputs: the latest runs (maxRuns) → [{id, at, status, text, files: [{id, name, locked}]}]
export async function outputs(folder, vid, user) {
  const v = await candidateOf(folder, vid)
  const as = await seeOutputs(folder, v, user)
  if (!(await ready())) return { runs: [], as }
  const max = (await rules()).maxRuns
  const runs = await q(`select * from pro_skill_fork_runs where variation_id=$1 order by created_at desc limit $2`, [v.id, max])
  const out = []
  for (const r of runs) {
    const [m] = r.message_id ? await q(`select content from pro_messages where id=$1`, [r.message_id]) : []
    const ids = Array.isArray(r.file_ids) ? r.file_ids : []
    const cards = ids.length ? await q(`select id, content from pro_messages where id = any($1::uuid[]) and kind='file'`, [ids]) : []
    const files = []
    for (const c of cards) {
      // (a private card — a mail's attachment — never shows here)
      if (c.content?.private) continue
      const where = folderOfCard(c.content)
      files.push({ id: c.id, name: String(c.content?.name || '').slice(0, 200), locked: as === 'reviewer' && !!where && !(await folderReadable(where.slug, user)) })
    }
    if (!m && !files.length) continue
    out.push({ id: r.id, at: r.created_at, status: r.status, text: String(m?.content?.text || '').slice(0, 1500), files })
  }
  return { runs: out, as }
}
// one output file: a card of this candidate's runs only; a card in a folder only with the reader's own access to that folder (the person's
// allowing it never widens a folder's members — user decision 12-09 (b)); the room's own card opened as its person's
export async function openOutput(folder, vid, user, msgId) {
  const v = await candidateOf(folder, vid)
  const as = await seeOutputs(folder, v, user)
  const [hit] = await q(`select 1 from pro_skill_fork_runs where variation_id=$1 and file_ids ? $2 limit 1`, [v.id, String(msgId)])
  if (!hit) throw err(403, L('이 후보의 실행에서 나온 파일이 아니에요.', "That file didn't come from this candidate's runs."))
  const [c] = await q(`select id, content from pro_messages where id=$1 and kind='file'`, [msgId])
  if (!c || c.content?.private) throw err(403, L('이 파일은 볼 수 없어요.', "You can't see that file."))
  const { openFileCard } = await import('../fileCards.js')
  const where = folderOfCard(c.content)
  if (where && as === 'reviewer') {
    if (!(await folderReadable(where.slug, user))) throw err(403, L('이 파일은 지식에 있어요. 그 지식을 볼 수 있는 사람만 열어요.', 'This file is in a knowledge item. Only people who can see that knowledge open it.'), 'folder_locked')
    return readFolderCard(user, c.content, where.slug)
  }
  return openFileCard({ id: String(v.holder_id) }, c.id)
}
// a folder's file as the reader sees it now (their own access): main of that folder, the path the card names
async function readFolderCard(user, content, slug) {
  const { folder } = await S.access(slug, user, 'viewer')
  const rel = content.projectFile?.path || content.filing?.filed?.path
  const blob = content.filing?.filed?.blob
  const at = (await G.lsTree(folder.repo_path, folder.default_branch)).find((x) => (rel ? x.path === rel : x.sha === blob))
  if (!at) throw err(410, L('이 파일은 지식에 더 이상 없어요.', 'This file is no longer in the knowledge.'))
  const pub = await S.publishBlob(folder, at.path, at.sha, { private: await S.privateRef(folder, folder.default_branch).catch(() => false) })
  return { name: content.name, url: pub.url, fromFolder: { slug: folder.slug, name: folder.name, path: at.path } }
}

// ---------- after a merge (folders/merge.js finish → skills.js afterMerge) ----------
// every open fork takes main; a fork whose files are all in main closes (반영됨) and its person's turns use main again; each merged
// candidate's person hears what went in (all of it, or N files with M left)
export async function afterMerge(folder, row, user) {
  if (folder?.kind !== 'skill') return
  const name = folder.settings?.skill_name || folder.name
  const picked = row?.picks || {}
  for (const vid of row?.variation_ids || []) {
    const v = await S.variationById(vid).catch(() => null)
    if (!v) continue
    if (isFork(v) && v.status !== 'merged') await syncMain(folder, v).catch((e) => console.warn('[skill-forks] sync', e.message))
    const now = await S.variationById(vid)
    const left = LIVE.includes(now.status) ? await candidateFiles(folder, now) : []
    const went = picked[vid]?.length || null
    if (isFork(now) && LIVE.includes(now.status) && !left.length) {
      await q(`update pro_folder_variations set status='merged', updated_at=now() where id=$1`, [now.id])
      now.status = 'merged'
    }
    if (isFork(now) && now.status === 'merged') await closed(folder, now, { merged: true })
    if (now.holder_type === 'user' && String(now.holder_id) !== String(user.id)) {
      const all = !left.length
      const what = isFork(now) ? ['내 fork 가', 'Your fork was', 'your fork was'] : ['내 변경이', 'Your change was', 'your change was']
      await notice(now.holder_id, user, all
        ? { ko: [`[스킬] '${name}' 스킬에 ${what[0]} 반영됐어요`, `${user.name} 님이 반영했어요. ${isFork(now) ? '다음 실행부터는 메인을 써요.' : ''}`.trim()],
          en: [`[Skill] ${what[1]} merged into '${name}'`, `${user.name} merged it.${isFork(now) ? ' Your next runs use main again.' : ''}`] }
        : { ko: [`[스킬] '${name}' 스킬에 ${what[0]} 반영됐어요(파일 ${went || '일부'}개)`, `${user.name} 님이 반영했어요 · 나머지 ${left.length}개는 후보로 남아요.`],
          en: [`[Skill] Part of ${what[2]} merged into '${name}' (${went || 'some'} file${went === 1 ? '' : 's'})`, `${user.name} merged it · ${left.length} more stay as a candidate.`] },
        `/folders/${folder.slug}?tab=candidates`)
    }
  }
  // the other open forks follow main too
  await syncAll(folder).catch((e) => console.warn('[skill-forks] sync all', e.message))
}

// ---------- 고른 파일 반영 (folders/merge.js start) ----------
// For a candidate with only some of its files chosen: a commit on the point it branched off (merge-base of main and it) with the chosen files as
// the candidate has them (a deleted one deleted) — merged like the variation itself, so git's three-way merge keeps main's own changes and a
// conflict stops as any other (folders/merge.js). The commit is kept under refs/picks/<merge id>/<variation id> until the merge ends.
export async function pickCommit(folder, v, paths, { mergeId, user }) {
  const repo = folder.repo_path
  const base = await G.mergeBase(repo, folder.default_branch, v.branch)
  const head = await G.head(repo, `refs/heads/${v.branch}`)
  if (!base || !head) throw err(409, L('후보의 가지를 찾지 못했어요.', "I couldn't find the candidate's branch."))
  const { commitWithFiles } = await import('./pickCommit.js')
  const name = L(`고른 파일: ${v.title}`, `Chosen files: ${v.title}`)
  const commit = await commitWithFiles(repo, { parent: base, from: head, paths, message: `${name}\n\n${paths.join('\n')}`, who: user })
  await G.git(repo, ['update-ref', pickRef(mergeId, v.id), commit])
  return commit
}
export const pickRef = (mergeId, vid) => `refs/picks/${mergeId}/${vid}`
// what the chooser may pick of each candidate (its files still changed — candidateFiles), at most MAX_PICKS paths in all → {vid: [paths]} of the
// partial ones only (a candidate with every file chosen merges whole)
export async function checkPicks(folder, ids, picks) {
  if (!picks || typeof picks !== 'object') return {}
  const out = {}
  let total = 0
  for (const [vid, raw] of Object.entries(picks)) {
    if (!ids.includes(vid)) throw err(400, L('고른 파일이 반영할 후보에 없어요.', 'The chosen files are not of a candidate being merged.'))
    const want = [...new Set((Array.isArray(raw) ? raw : []).map((p) => S.safeRel(p)))]
    total += want.length
    if (total > MAX_PICKS) throw err(400, L(`한 번에 ${MAX_PICKS}개 파일까지 고를 수 있어요.`, `Up to ${MAX_PICKS} files can be chosen at once.`))
    if (!want.length) throw err(400, L('후보마다 반영할 파일을 하나 이상 골라 주세요.', 'Choose at least one file of each candidate.'))
    const v = await S.variation(folder, vid)
    const files = (await candidateFiles(folder, v)).map((f) => f.path)
    const odd = want.filter((p) => !files.includes(p))
    if (odd.length) throw err(400, L(`후보의 바뀐 파일이 아니에요: ${odd.slice(0, 3).join(', ')}`, `Not a changed file of the candidate: ${odd.slice(0, 3).join(', ')}`), 'pick_not_changed')
    if (want.length < files.length) out[vid] = want
  }
  return out
}

// ---------- notices ----------
export async function notice(to, from, { ko, en }, url, type = 'skill_fork') {
  if (!to) return
  const [title, text] = (await langOf(String(to)).catch(() => 'ko')) === 'en' ? en : ko
  await q(`insert into notifications (id, user_id, type, title, description, url, is_checked, time_stamp, from_user_id, tenant_id)
           values (gen_random_uuid(),$1,$2,$3,$4,$5,false,now(),$6,$7)`, [String(to), type, String(title).slice(0, 200), String(text).slice(0, 600), url, from ? (from.email || String(from.id)) : null, T()])
    .catch((e) => console.warn('[skill-forks] notice', e.message))
  emit(String(to), 'notifications', {})
}

// a skill's description for the judgment (its folder's, else the installed SKILL.md's front matter — a format read, not words)
const described = new Map()
export async function describe(name, folderDescription = '') {
  if (folderDescription) return folderDescription
  const hit = described.get(`${T()}:${name}`)
  if (hit && Date.now() - hit.at < 60_000) return hit.text
  const { installedDir } = await import('./skills.js')
  const md = await fs.readFile(path.join(installedDir(name), 'SKILL.md'), 'utf8').catch(() => '')
  const m = /^---\n([\s\S]*?)\n---/.exec(md)
  const text = (m ? (/^description:\s*(.+)$/m.exec(m[1])?.[1] || '') : '').replace(/^["']|["']$/g, '').slice(0, 200)
  described.set(`${T()}:${name}`, { at: Date.now(), text })
  return text
}
