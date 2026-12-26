// HTTP routes for shared folders (공유 폴더). Every route checks the caller's role in the folder.
import express from 'express'
import { L } from '../lib/lang.js'
import path from 'node:path'
import { pipeline } from 'node:stream'
import os from 'node:os'
import { realpathSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { PGPT_ROOT } from '../lib/paths.js'
import { config } from '../config.js'
import { q, admin } from '../lib/supa.js'
import * as G from '../lib/folders/git.js'
import * as S from '../lib/folders/service.js'
import * as M from '../lib/folders/merge.js'
// reference slots (참조 자리): every read under one goes through REFS.resolve — the reader's role in the source, now
import * as REFS from '../lib/folders/refs.js'
import * as RT from '../lib/folders/readThrough.js'
import { reindex, reindexSoon, search, changeCard, cardsSoon } from '../lib/folders/indexer.js'
import { handover } from '../lib/folders/handover.js'
import * as HI from '../lib/handoverIntent.js'
import { listTeam } from '../lib/team.js'
import * as SK from '../lib/folders/skills.js'
// 스킬의 「내 fork」 · 개선 후보 · 결과물 (change skill-fork-lifecycle)
import * as SF from '../lib/folders/skillForks.js'
// 스킬이 든 폴더 — 알아차리고 묻기 · 「스킬로 등록」 · 다른 스킬을 부르는지(lib/folders/skillOffer.js · skillDeps.js)
import * as OFFER from '../lib/folders/skillOffer.js'
import * as DEPS from '../lib/folders/skillDeps.js'
import { named } from '../lib/people.js'
import * as KIT from '../lib/folders/kit.js'
import * as SRC from '../lib/folders/sources.js'
// template folders (lib/folders/templates.js): a project's own workspace from a template, and 「원본에 반영 요청」
import * as TPL from '../lib/folders/templates.js'
// which process lanes read the folder as their 템플릿 폴더 (shown beside its own 「템플릿」 mark — openspec/changes/template-folder-mark-missing)
import * as LU from '../lib/folders/laneUses.js'
import * as SECRETS from '../lib/folders/secrets.js'
import { readBatch } from '../lib/folders/batchBody.js'
import { contentDisposition } from '../lib/fileNames.js'
import * as SE from '../lib/folders/seats.js'
import * as SL from '../lib/folders/seatLink.js'
// 휴지통 (lib/folders/trash.js): a whole folder (its owner), a file or a sub-folder inside one (its editors)
import * as TR from '../lib/folders/trash.js'
// 「GitHub 주소로 폴더 만들기」 (lib/folders/gitImport.js): a folder from a repository's branch, and 「GitHub 에서 다시 받기」
import * as IMP from '../lib/folders/gitImport.js'
// 「GitHub 와 동기화」 (lib/folders/gitSync.js): a folder whose source is a GitHub branch — 받기 · 올리기 with its registrant's connection
import * as SYNC from '../lib/folders/gitSync.js'
import { iga } from '../lib/josa.js'
import { emit } from '../lib/bus.js'
// 「올리는 중」 자리 (lib/folders/sending.js) · 지식 · 스킬 · 업무 키트의 유형 (lib/folders/knowledgeType.js — openspec/changes/knowledge-types)
import * as SENDING from '../lib/folders/sending.js'
import * as KT from '../lib/folders/knowledgeType.js'

const MIME = S.MIME

// a message with every absolute path in it cut to its last part (「…/<name>」) — what a server failure may say to the page
// (first the server's own places — the folders, the agents' workspace, its home, the code — as 「…」, then any other absolute path; a path
// may hold spaces — Application Support — or follow a colon: at:/srv/…)
const APP_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..')
const rootsMemo = new Map()
const knownRoots = () => {
  const bases = [path.dirname(S.foldersRoot()), path.dirname(S.workspaceDir()), PGPT_ROOT, APP_DIR, os.homedir()].filter((b) => b && b.split(/[\\/]/).filter(Boolean).length >= 2)
  const all = new Set()
  for (const b of bases) {
    all.add(b)
    if (!rootsMemo.has(b)) { try { rootsMemo.set(b, realpathSync(b)) } catch { rootsMemo.set(b, null) } }
    if (rootsMemo.get(b)) all.add(rootsMemo.get(b))
  }
  return [...all].sort((a, b) => b.length - a.length)
}
const escapeRe = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// A server failure's message (git's own words) as the page may see it: this server's known places (even with spaces) as 「…」, any other
// absolute path of two parts or more as 「…/<name>」. Not lib/hidePaths.js hidePaths — that one reads an AI answer's words (only the places
// agents' files live — the sandbox, the host's home and temporary folders — as a file name or 「산출물 폴더」, the same as the page).
export const hidePaths = (m) => {
  let out = String(m || '')
  for (const root of knownRoots()) out = out.replace(new RegExp(`${escapeRe(root)}(?=[\\\\/\\s'"\`)]|$)`, 'g'), '…')
  return out.replace(/(^|[\s'"`(=:])((?:[A-Za-z]:)?(?:[\\/][^\s'"`\\/]+){2,}[\\/]?)/g,
    (_, pre, p) => `${pre}…/${path.basename(p.replace(/[\\/]+$/, '').replace(/\\/g, '/'))}`)
}
export function folderRoutes(auth) {
  const r = express.Router()
  const h = (fn) => async (req, res) => {
    try { const out = await fn(req, res); if (out !== undefined && !res.headersSent) res.json(out) } catch (e) {
      const status = e.status || 500
      // (a server failure — git's own words, often — says what failed, never where on the server: the whole message goes to the log only)
      if (status >= 500) console.warn('[folders]', req.method, req.path, e.message)
      // (a seat that refused says where the working copy is — the page offers 「돌려 달라고 하기」 from it)
      if (!res.headersSent) res.status(status).json({ error: status >= 500 ? hidePaths(e.message) : e.message, ...(e.seat !== undefined ? { seat: e.seat } : {}), ...(e.why ? { why: e.why } : {}), ...(e.needsToken ? { needsToken: true } : {}),
        // (GitHub's side — lib/folders/gitSync.js: why, what GitHub said, the files that may not go, and whether another owner's connection could take over)
        ...(/^gh_/.test(String(e.code || '')) ? { code: e.code } : {}),
        // (a skill's fork · candidates · outputs — lib/folders/skillForks.js: what the screen answers by)
        ...(/^(fork_|skill_|pick_|outputs_)|^(answered|folder_locked)$/.test(String(e.code || '')) ? { code: e.code } : {}), ...(e.relink ? { relink: true } : {}), ...(Array.isArray(e.paths) ? { paths: e.paths } : {}), ...(e.github ? { github: e.github } : {}) })
    }
  }
  const user = (req) => ({ name: req.user.name, email: req.user.email, id: req.user.id })
  // raw files are loaded by <img>/<video>/editors: the token may come in the query
  const tokenAuth = (req, res, next) => { if (!req.headers.authorization && req.query.token) req.headers.authorization = `Bearer ${req.query.token}`; next() }

  r.get('/folders', auth, h(async (req) => (await S.listFolders(req.user)).map((f) => (f.settings?.origin ? { ...f, origin: IMP.originView(f.settings.origin) } : f))))
  // (a type refusal says why and where — lib/folders/knowledgeType.js: its code, the places that stand in the way, the name it tried)
  const ht = (fn) => async (req, res) => {
    try { const out = await fn(req, res); if (out !== undefined && !res.headersSent) res.json(out) } catch (e) {
      const status = e.status || 500
      if (status >= 500) console.warn('[knowledge-types]', req.method, req.path, e.message)
      if (!res.headersSent) res.status(status).json({ error: status >= 500 ? hidePaths(e.message) : e.message, ...(e.code && status < 500 ? { code: e.code } : {}),
        ...(Array.isArray(e.places) ? { places: e.places } : {}), ...(e.skillName ? { name: e.skillName } : {}) })
    }
  }
  r.post('/folders', auth, ht(async (req) => {
    const b = req.body || {}
    // champion: a folder this person's computer is about to upload (the desktop app's 「내 PC 폴더 올리기」 — lib/folders/sources.js)
    // type (openspec/changes/knowledge-types): knowledge (the default) · kit (a work kit from the start) · auto · skill (decided when the first
    // content comes — a computer's folder: its preview chose it)
    const type = b.type == null ? null : String(b.type)
    const f = await S.createFolder(user(req), { name: b.name, description: b.description, slug: b.slug, champion: b.champion === true, type, typeVia: b.champion === true ? 'pc' : 'page' })
    await reindex(f)
    return S.publicFolder(f)
  }))
  r.post('/folders/link', auth, h(async (req) => {
    const f = await S.linkRepo(user(req), { repoPath: req.body.path, name: req.body.name, description: req.body.description })
    reindex(f).catch((e) => console.warn('[folders] link index', e.message))
    return S.publicFolder(f)
  }))
  // 「GitHub 주소로 폴더 만들기」 — before /folders/:slug (「github」 is never a folder's slug): what a pasted address is (nothing made),
  // then the folder made at once and the fetch behind it (202 — its state in origin)
  r.get('/folders/github/peek', auth, h((req) => IMP.peek(String(req.query.url || '').slice(0, 600), user(req))))
  r.post('/folders/github', auth, h(async (req, res) => {
    // mode: 'sync' — 「GitHub 와 동기화」 (lib/folders/gitSync.js) · otherwise 「한 번 가져오기」
    // type: 'auto' — 「내용을 보고 정하기」 (the default) · 'knowledge' — 「지식으로 두기」 (openspec/changes/knowledge-types)
    const f = await IMP.startImport(user(req), { url: req.body?.url, name: req.body?.name, description: req.body?.description, mode: req.body?.mode === 'sync' ? 'sync' : 'snapshot',
      type: req.body?.type === 'knowledge' ? 'knowledge' : 'auto', subfolder: req.body?.subfolder === true })
    res.status(202)
    return { ...S.publicFolder(f), origin: IMP.originView(f.settings?.origin) }
  }))
  // whether 「저장소 연결」 is offered to this person here (S.mayLink), and whether a folder may come from a GitHub address
  r.get('/folders/caps', auth, h(async (req) => ({ link: await S.mayLink(req.user), github: IMP.importOn(), githubSync: SYNC.syncOn() })))
  // what the page leaves out before a folder goes up (the champion folders' rules — secrets.js pageRules)
  // (types: what makes a dropped folder a work kit, a skill or knowledge — the page judges with the same data: lib/folders/knowledgeType.js)
  r.get('/folders/upload-rules', auth, h(() => ({ ...SECRETS.pageRules(), types: KT.RULES })))
  r.get('/folders/search', auth, h((req) => search(req.user.id, req.query.q)))
  // people and agents a folder can be shared with / a variation handed to
  r.get('/folders/people', auth, h(async () => {
    const team = await listTeam()
    const agents = await q(`select id, username as name, description, agent_type from users where tenant_id=$1 and is_agent and coalesce(is_draft,false)=false
                            and coalesce(agent_type,'agent') in ('agent','deepagents') order by username limit 40`, [config.tenantId])
    return [...team.map((m) => ({ ...m, isAgent: false })), ...agents.map((a) => ({ ...a, isAgent: true }))]
  }))

  // One person's heavy requests on this app server — a folder's files going up (…/files/batch) and a skill's files (its registration from
  // the page or from a folder): SENDING_PER_PERSON at once in all, one at a time per folder → release() | null (taken: 429 busy — the page
  // waits its turn and sends it again). The same slots a new item's type uses when its first content comes (lib/folders/sending.js)
  const { takeSlot, busyText } = SENDING

  // ---------- skills as folders ----------
  r.get('/folders/skills', auth, h((req) => SK.listSkills(req.user)))
  // 「'<스킬>' 스킬의 내 fork 에 담을까요?」 (lib/agent.js — words said in passing about a skill): 「담기」 runs those words as that skill's fork
  // refinement, 「아니요」 closes the card. Its person only (404 for anyone else), once (409), and only while the skill is still theirs to run (409)
  r.post('/folders/skills/fork-ask/:mid', auth, h(async (req) => {
    const answer = req.body?.answer === 'yes' ? 'yes' : req.body?.answer === 'no' ? 'no' : null
    if (!answer) throw Object.assign(new Error(L('「담기」 또는 「아니요」로 답해 주세요.', 'Answer with “Add” or “No”.')), { status: 400 })
    const mid = String(req.params.mid || '')
    if (!/^[0-9a-f-]{36}$/i.test(mid)) throw Object.assign(new Error(L('카드를 찾지 못했어요.', "I couldn't find that card.")), { status: 404 })
    const [m] = await q(`select m.* from pro_messages m join pro_threads t on t.id=m.thread_id where m.id=$1 and m.kind='skill_fork_ask'`, [mid])
    if (!m || String(m.content?.by || '') !== String(req.user.id)) throw Object.assign(new Error(L('카드를 찾지 못했어요.', "I couldn't find that card.")), { status: 404 })
    const skill = String(m.content?.skill || '')
    if (answer === 'yes') {
      const sf = await SK.skillFolder(skill).catch(() => null)
      // (whoever may run it: its author, the company when shared, a 「구성원」 skill's members with the run role — lib/folders/skills.js runAccess)
      const may = sf ? await SK.runAccess(sf, req.user).catch(() => null) : null
      if (!sf || !may || !(await SF.ready())) throw Object.assign(new Error(L('이 스킬은 지금 쓸 수 없어요.', "This skill can't be used right now.")), { status: 409, code: 'skill_gone' })
    }
    const [done] = await q(`update pro_messages set content = jsonb_set(content, '{forkAsk,state}', to_jsonb($2::text)) where id=$1 and content->'forkAsk'->>'state' = 'pending' returning *`,
      [mid, answer === 'yes' ? 'accepted' : 'declined'])
    if (!done) throw Object.assign(new Error(L('이미 답한 카드예요.', 'This card was already answered.')), { status: 409, code: 'answered' })
    emit(req.user.id, 'message', done)
    if (answer === 'yes') {
      const [said] = m.content?.said ? await q(`select content->>'text' as text from pro_messages where id=$1 and thread_id=$2`, [m.content.said, m.thread_id]) : []
      if (said?.text) {
        const { runTurn } = await import('../lib/agent.js')
        runTurn({ user: req.user, session: req.session, threadId: m.thread_id, text: said.text, again: true, fresh: true, skillFork: { skill } })
          .catch((e) => console.warn('[skill-refine] fork-ask turn', e.message))
      }
    }
    return { state: answer === 'yes' ? 'accepted' : 'declined' }
  }))
  r.post('/folders/skills/:name/open', auth, h(async (req) => {
    const name = req.params.name
    const vis = await SK.visibility(name)
    // (a private skill: its author, and the members of its item — a knowledge changed into a skill keeps its members)
    const member = vis?.visibility === 'private' && String(vis.author_id) !== String(req.user.id) ? await SK.skillFolder(name).then((f) => (f ? S.roleOf(f, req.user) : null)).catch(() => null) : null
    if (!vis || (vis.visibility === 'private' && String(vis.author_id) !== String(req.user.id) && !member)) throw Object.assign(new Error(L('이 스킬을 볼 수 없어요.', "You can't see this skill.")), { status: 404 })
    return { slug: (await SK.ensureSkillFolder(name)).slug }
  }))
  // ---------- 스킬로 등록 (lib/folders/skillOffer.js · skillDeps.js — openspec/changes/folder-as-skill) ----------
  // (what a refusal carries for the page: its code, whether the name's skill may get the new content instead, the files refused)
  const hs = (fn) => async (req, res) => {
    try { const out = await fn(req, res); if (out !== undefined && !res.headersSent) res.json(out) } catch (e) {
      const status = e.status || 500
      if (status >= 500) console.warn('[skill-offer]', req.method, req.path, e.message)
      // (a refusal before the whole body came — over a limit: the rest is not read, the connection ends)
      if (!res.headersSent && !req.complete) { res.set('Connection', 'close'); res.on('finish', () => req.destroy()) }
      if (!res.headersSent) res.status(status).json({ error: status >= 500 ? hidePaths(e.message) : e.message, ...(e.code && status < 500 ? { code: e.code } : {}),
        ...(typeof e.canReplace === 'boolean' ? { canReplace: e.canReplace } : {}), ...(Array.isArray(e.paths) ? { paths: e.paths } : {}), ...(Array.isArray(e.runs) ? { runs: e.runs } : {}) })
    }
  }
  // (a skill's files held in this request — its registration from the page or from a folder: one of the person's heavy requests, takeSlot;
  // none free → 429 busy before the body is read)
  const slotted = (fn) => (req, res) => {
    const free = takeSlot(`${config.tenantId}:${req.user.id}`)
    if (!free) {
      if (!req.complete) { res.set('Connection', 'close'); res.on('finish', () => req.destroy()) }
      return res.status(429).json({ error: busyText(), code: 'busy' })
    }
    res.on('close', free)
    return fn(req, res)
  }
  // a skill's files from the page (설정 › 스킬 · 폴더 탭 › ＋ 스킬 추가 — a folder or a ZIP of this computer; the preview of a dropped
  // folder): one request in the folder upload's own form (src/folderDrop.js batchBody — meta {name, share, replace, needs}), within one
  // upload's limits (no limit of a skill's own — secrets.js skillLimits); read as it comes, nothing over the limits is held
  r.post('/folders/skills/import', auth, slotted(hs(async (req) => {
    const max = SECRETS.skillLimits()
    let got
    try {
      got = await readBatch(req, { ...SECRETS.BATCH, files: max.files, bytes: max.bytes, largeFileBytes: max.fileBytes })
    } catch (e) {
      // (over what one upload carries: said as such)
      if (e.status === 413 && ['too_big', 'too_many'].includes(e.code)) throw Object.assign(e, { message: SECRETS.overText(max) })
      throw e
    }
    const { meta, items } = got
    return OFFER.importSkill(user(req), { files: items, name: typeof meta.name === 'string' ? meta.name : null, share: meta.share === true, companyOk: meta.companyOk === true, replace: meta.replace === true,
      needs: Array.isArray(meta.needs) ? meta.needs : null, jwt: req.session?.access_token || null })
  })))
  // which other skills a SKILL.md calls (the model's reading) and where each one is — before 「등록」 ({md, name, here: the names beside it})
  r.post('/folders/skills/deps', auth, hs(async (req) => {
    const b = req.body || {}
    const here = (Array.isArray(b.here) ? b.here : []).map((x) => String(x || '').slice(0, 64)).filter(Boolean).slice(0, 100)
    return DEPS.depsOf({ md: String(b.md || '').slice(0, 64 * 1024), self: String(b.name || '').slice(0, 64), here, have: await SK.listSkills(req.user) }, { who: { user: req.user.id, tenant: config.tenantId } })
  }))
  // a plain folder's skills: the ones being asked about (all=1: every SKILL.md in main — the folder menu's 「스킬로 등록」)
  r.get('/folders/:slug/skill-offer', auth, hs(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user)
    return OFFER.offerView(folder, req.user, role, { all: req.query.all === '1' })
  }))
  r.post('/folders/:slug/skill-offer/deps', auth, hs(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user, 'editor')
    const view = await OFFER.offerView(folder, req.user, role, { all: true })
    const s = view.skills.find((x) => x.dir === String(req.body?.dir ?? ''))
    if (!s) throw Object.assign(new Error(L('그 자리에서 SKILL.md 를 찾지 못했어요.', "I couldn't find a SKILL.md there.")), { status: 404, code: 'no_skill' })
    return { dir: s.dir, ...(await DEPS.depsOf({ md: await OFFER.mdAt(folder, s.path), self: s.name, here: view.here, have: await SK.listSkills(req.user) }, { who: { user: req.user.id, tenant: config.tenantId } })) }
  }))
  r.post('/folders/:slug/skill-offer/register', auth, slotted(hs(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'editor')
    const b = req.body || {}
    return OFFER.registerFrom(folder, user(req), { dir: String(b.dir ?? ''), name: typeof b.name === 'string' ? b.name : null, share: b.share === true, companyOk: b.companyOk === true, replace: b.replace === true,
      needs: Array.isArray(b.needs) ? b.needs : null, jwt: req.session?.access_token || null })
  })))
  // 「나중에」 · 「이 폴더는 묻지 않기」(never)
  r.post('/folders/:slug/skill-offer/dismiss', auth, hs(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'editor')
    return OFFER.dismiss(folder, req.user, { never: req.body?.never === true })
  }))
  // the preview's own 「스킬로 등록」: these sub-folders are registered right after they go up — not asked about
  r.post('/folders/:slug/skill-offer/expect', auth, hs(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'editor')
    return OFFER.expect(folder, req.body?.dirs)
  }))
  r.post('/folders/agents/:agentId/boss', auth, h(async (req) => {
    await SK.setBoss(req.user, req.params.agentId, req.body.owner || req.user.id)
    return { ok: true }
  }))

  // ---------- 휴지통 (lib/folders/trash.js) — before /folders/:slug: 「_trash」 is never a folder's slug (a-z, 0-9 and - only) ----------
  // 「휴지통 뒤지기」: my trashed folders and the trash of the folders I edit (folder: that folder's only), by name (q)
  r.get('/folders/_trash', auth, h((req) => TR.browse(req.user, { query: String(req.query.q || '').slice(0, 200), slug: String(req.query.folder || '') })))
  r.post('/folders/_trash/folders/:id/restore', auth, h(async (req) => {
    const out = await TR.restoreFolder(req.params.id, user(req))
    for (const uid of out.members) emit(uid, 'folders', { slug: out.folder.slug })
    return { folder: out.folder, renamed: out.renamed }
  }))
  // 「지금 영구 삭제」 (confirm: the folder's id again — the page asks first)
  r.delete('/folders/_trash/folders/:id', auth, h(async (req) => ({ ok: true, removed: await TR.purgeNow(req.params.id, user(req), req.query.confirm) })))
  // a trashed folder's files, read only, for its owners
  r.get('/folders/_trash/folders/:id/tree', auth, h((req) => TR.trashedTree(req.params.id, user(req))))
  r.get('/folders/_trash/folders/:id/raw', tokenAuth, auth, h(async (req, res) => {
    const { folder, path: p, sha } = await TR.trashedBlob(req.params.id, user(req), req.query.path)
    const ext = path.extname(p).slice(1).toLowerCase()
    res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    if (/^(html?|svg|xml)$/.test(ext)) res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'")
    if (req.query.download) res.setHeader('Content-Disposition', contentDisposition(path.basename(p)))
    res.setHeader('Cache-Control', 'private, no-store')
    res.end(await G.git(folder.repo_path, ['cat-file', 'blob', sha], { buffer: true }))
  }))
  r.post('/folders/_trash/folders/:id/publish', auth, h((req) => TR.trashedPublish(req.params.id, user(req), req.body?.path)))

  r.get('/folders/:slug', auth, h(async (req) => {
    let { folder, role } = await S.access(req.params.slug, req.user)
    // (a new item's type still to be decided from its first content — no turn was free, or the server that took it stopped: decided now, when a
    // turn is free; never from the list — lib/folders/knowledgeType.js applyFirst)
    const ta0 = folder.settings?.type_auto
    if (ta0 && ta0.state !== 'done') {
      const done = await KT.applyFirst(folder).catch((e) => { console.warn('[knowledge-types] open', e.message); return null })
      if (done?.state === 'done') ({ folder, role } = await S.access(req.params.slug, req.user))
    }
    const [members, variations, history] = await Promise.all([S.members(folder.id), S.variations(folder), S.history(folder, 30)])
    const [integration] = await q(`select * from pro_folder_integrations where folder_id=$1 and status in ('running','conflicted','resolving') order by created_at desc limit 1`, [folder.id])
    // where each variation's working copy is (its seat — lib/folders/seats.js): every member sees it, no path, no device id (a project's
    // workspace from a template is in no list — S.variations)
    const seats = await SE.viewsOf(folder, variations, { me: req.user, role }).catch((e) => { console.warn('[seats] list', e.message); return new Map() })
    // (an owner: whether 「폴더 지우기」 may go now, and why not — lib/folders/trash.js; the days the trash keeps things)
    // (what goes with it — other people's variations, chat file cards filed into it — is asked when the delete sheet opens: …/trash/check)
    const trash = { days: TR.TRASH().days, ...(role === 'owner' ? { why: await TR.whyNotTrash(folder, role).catch(() => null) } : {}) }
    // (a folder synced with GitHub: the counts — 올릴 것 · 받을 것 — and what this person may press)
    const origin = folder.settings?.origin ? await SYNC.statusOf(folder, IMP.originView(folder.settings.origin), { user: req.user, role }).catch((e) => { console.warn('[folders/github] status', e.message); return IMP.originView(folder.settings.origin) }) : null
    // (the lanes that read it as their 템플릿 폴더, with the processes' names when the map answers quickly — [{proc, name, role}])
    const lanes = await LU.laneUses([folder.id]).then((m) => LU.withProcessNames(m.get(String(folder.id)) || [])).catch(() => [])
    // (its type — openspec/changes/knowledge-types: how its first content was judged, whether its owner kept it a knowledge, what it is by its
    // structure (the owner only), a skill's name · audience · author · whether this person may merge it, the top SKILL.md's offer)
    const skill = folder.kind === 'skill' ? await skillView(folder, req.user).catch(() => null) : null
    const typeOffer = folder.kind === 'managed' ? await KT.typeOfferFor(folder, req.user, role).catch(() => null) : null
    const suggest = role === 'owner' && folder.kind === 'managed' ? await KT.suggestFor(folder, role).catch(() => null) : null
    return { ...S.publicFolder(folder), origin, role, members, variations: variations.map(({ worktree_path, ...v }) => ({ ...v, worktree_path: worktree_path ? true : null, seat: seats.get(String(v.id)) || null })), history, integration: integration || null,
      template: await TPL.infoOf(folder).catch(() => null), trash, lanes,
      type_auto: KT.autoView(folder.settings?.type_auto), type_kept: !!folder.settings?.type_kept, suggest, ...(skill ? { skill } : {}), typeOffer }
  }))
  async function skillView(folder, me) {
    const name = folder.settings?.skill_name
    const v = await SK.visibility(name)
    const [author] = v?.author_id ? await named(await q('select id::text, username as name from users where id=$1 and tenant_id=$2', [v.author_id, config.tenantId])) : []
    return { name, visibility: SK.audienceOf(folder, v), author: author ? { id: String(author.id), name: author.name } : null, canMerge: await SK.canMerge(folder, me).catch(() => false),
      run: await SK.runAccess(folder, me).catch(() => null) }
  }
  // 유형 바꾸기 (openspec/changes/knowledge-types 결정 4 · 5): 지식 → 스킬 · 업무 키트 (owner), 스킬 → 지식 (its author), 업무 키트 → 지식 (owner).
  // The same item changes in place; what stands in the way is said with its code and places (lib/folders/knowledgeType.js)
  r.post('/folders/:slug/type', auth, ht(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user)
    const to = String(req.body?.to || '')
    const row = await KT.setType(folder, user(req), { to, name: typeof req.body?.name === 'string' ? req.body.name : null })
    return { folder: S.publicFolder(row) }
  }))
  // 「GitHub 에서 다시 받기」 · 「다시 시도」 (editors and up): the branch's newest, only while the folder holds what the last import left
  r.post('/folders/:slug/github/pull', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'editor')
    return IMP.pull(folder, user(req))
  }))
  // 「GitHub 와 동기화」 (lib/folders/gitSync.js) — the band on opening: GitHub's tip looked at (at most every 5 minutes), the counts
  r.get('/folders/:slug/github/status', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user)
    if (folder.settings?.origin?.mode === 'sync') await SYNC.check(folder).catch((e) => console.warn('[folders/github] check', e.message))
    const fresh = await S.folderById(folder.id)
    return fresh?.settings?.origin ? SYNC.statusOf(fresh, IMP.originView(fresh.settings.origin), { user: req.user, role }) : null
  }))
  // 「GitHub 로 올리기」 (the owner who registered it): what would go, for the confirm sheet — then the push of exactly that head
  r.post('/folders/:slug/github/push/preview', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user, 'owner')
    return SYNC.preview(folder, user(req), role)
  }))
  r.post('/folders/:slug/github/push', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user, 'owner')
    return SYNC.push(folder, user(req), role, { head: String(req.body?.head || '') })
  }))
  // a registration that found what a snapshot would leave out: 「그래도 동기화」 · 「한 번 가져오기로 바꾸기」 (owners)
  r.post('/folders/:slug/github/consent', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user, 'owner')
    return SYNC.consent(folder, user(req), role, { sha: String(req.body?.sha || '') })
  }))
  r.post('/folders/:slug/github/snapshot', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user, 'owner')
    return SYNC.toSnapshot(folder, user(req), role)
  }))
  // 「내 GitHub 연결로 바꾸기」: an owner takes the folder's GitHub side over with their own connection
  r.post('/folders/:slug/github/relink', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user, 'owner')
    return SYNC.relink(folder, user(req), role)
  }))
  // 「템플릿으로 시작」: a project whose own workspace is a variation of this template (runner and up — the same right a project's folder needs)
  r.post('/folders/:slug/start-project', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'runner')
    const thread = await TPL.startProject(user(req), folder, { title: req.body?.title })
    return { id: thread.id, title: thread.title, kind: thread.kind }
  }))
  // what the 「작업실」 sheet needs at once (my variations and their seats, my computers — on or off, whether they keep working copies)
  r.get('/folders/:slug/workroom', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user)
    return SE.workroomChoices(folder, req.user, role)
  }))
  r.get('/folders/:slug/skill', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user)
    if (folder.kind !== 'skill') return null
    const name = folder.settings.skill_name
    const [vis, agents, contribs, merge, provider] = await Promise.all([SK.visibility(name), SK.agentsUsing(name), SK.contributions(name), SK.canMerge(folder, req.user), SK.providerConfigured()])
    const [author] = vis?.author_id ? await named(await q('select id::text, username as name from users where id=$1 and tenant_id=$2', [vis.author_id, config.tenantId])) : []
    // (the viewer's own fork of it — the band 「내 fork 사용 중」 — and whether forks are on here: skillForks.js)
    const [fork, forks] = await Promise.all([SF.myFork(folder, req.user).catch(() => null), SF.ready()])
    // (audience: 'private' · 'members' · 'tenant' — a knowledge changed into a skill is run by its members too; run: what this person may —
    // lib/folders/skills.js runAccess, null: their runs and fork do not use it — openspec/changes/knowledge-types 결정 14)
    const [audience, run] = [SK.audienceOf(folder, vis), await SK.runAccess(folder, req.user).catch(() => null)]
    return { name, visibility: vis?.visibility || 'tenant', audience, run, author: author || null, mine: String(vis?.author_id) === String(req.user.id), askShare: vis?.visibility === 'private' && !vis.asked_at, agents, contributions: contribs, canMerge: merge, mode: provider ? 'provider' : 'local', fork, forks }
  }))
  // ---------- a skill's improvement candidates (skillForks.js) — whoever may see the folder sees the list; its outputs only as allowed ----------
  const skillOf = async (req, need = 'viewer') => {
    const { folder } = await S.access(req.params.slug, req.user, need)
    if (folder.kind !== 'skill') throw Object.assign(new Error(L('스킬이 아니에요.', "That isn't a skill folder.")), { status: 400 })
    return folder
  }
  r.get('/folders/:slug/skill/candidates', auth, h(async (req) => {
    const folder = await skillOf(req)
    const canMerge = await SK.canMerge(folder, req.user)
    return { candidates: await SF.candidates(folder, req.user, { canMerge }), canMerge, forks: await SF.ready() }
  }))
  // 「메인으로 돌아가기」 · 「내 fork 다시 쓰기」 — the fork's person (skillForks.js setUse: 404 without a fork)
  r.post('/folders/:slug/skill/fork/use', auth, h(async (req) => SF.setUse(await skillOf(req, 'runner'), req.user, req.body?.use !== false, req.body?.variation || null)))
  r.get('/folders/:slug/skill/candidates/:vid/outputs', auth, h(async (req) => SF.outputs(await skillOf(req), req.params.vid, req.user)))
  r.get('/folders/:slug/skill/candidates/:vid/outputs/files/:mid', auth, h(async (req) => SF.openOutput(await skillOf(req), req.params.vid, req.user, String(req.params.mid))))
  r.post('/folders/:slug/skill/candidates/:vid/outputs/share', auth, h(async (req) => SF.shareOutputs(await skillOf(req), req.params.vid, req.user, req.body?.shared !== false)))
  r.post('/folders/:slug/skill/candidates/:vid/outputs/ask', auth, h(async (req) => SF.askOutputs(await skillOf(req), req.params.vid, { ...req.user })))
  r.post('/folders/:slug/skill/candidates/:vid/outputs/decline', auth, h(async (req) => SF.declineOutputs(await skillOf(req), req.params.vid, req.user)))
  r.post('/folders/:slug/share', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user)
    return SK.share(folder, user(req), req.session.access_token)
  }))
  r.post('/folders/:slug/keep-private', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user)
    await SK.keepPrivate(folder, req.user)
    return { ok: true }
  }))
  // a folder made for an upload from a computer that did not happen (cancelled there, or failed): removed again while it is empty
  r.delete('/folders/:slug', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user)
    return S.discardEmptyChampion(folder, role)
  }))
  // 「폴더 지우기」 sheet: whether it may go now (why not) and what goes with it (warn) — read only when the sheet opens
  r.get('/folders/:slug/trash/check', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user)
    const why = await TR.whyNotTrash(folder, role)
    return { days: TR.TRASH().days, why, warn: why ? [] : await TR.trashWarnings(folder, req.user).catch(() => []) }
  }))
  // 「폴더 지우기」: the whole folder to the trash — its owner only; gone for everyone else at once (lib/folders/trash.js)
  r.post('/folders/:slug/trash', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user)
    const { members, ...out } = await TR.trashFolder(folder, user(req), role)
    for (const uid of members) emit(uid, 'folders', { slug: folder.slug, trashed: true })
    return out
  }))
  // this folder's own trash (editors and up): the files and sub-folders deleted within the days, by name (q)
  r.get('/folders/:slug/trash/items', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'editor')
    return TR.folderTrash(folder, { query: String(req.query.q || '').slice(0, 200) })
  }))
  // what a trashed sub-folder held (each opens with ?ref=<rev> — the version before it went)
  r.get('/folders/:slug/trash/items/:sha/files', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'editor')
    return TR.itemFiles(folder, req.params.sha)
  }))
  // 「되살리기」: back as a new commit — at its place, or beside it when that is taken
  r.post('/folders/:slug/trash/items/:sha/restore', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'editor')
    const out = await TR.restoreItem(folder, user(req), req.params.sha)
    await reindex(folder)
    return out
  }))
  // the agent assets in main (skills · commands · instructions · rules · specs — lib/folders/kit.js)
  r.get('/folders/:slug/kit', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user)
    return KIT.kitOf(folder)
  }))
  // the computers that upload this folder (champion folders — lib/folders/sources.js): no path, only each computer's name for it
  r.get('/folders/:slug/sources', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user)
    return SRC.list(folder, req.user)
  }))
  r.patch('/folders/:slug/sources/:id', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user)
    return SRC.setState(folder, req.user, role, req.params.id, req.body?.state)
  }))
  r.delete('/folders/:slug/sources/:id', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user)
    return SRC.remove(folder, req.user, role, req.params.id)
  }))
  r.post('/folders/:slug/reindex', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'editor')
    return { files: await reindex(folder) }
  }))
  r.patch('/folders/:slug', auth, ht(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'owner')
    // only what was asked changes, merged into the row as it is now (S.patchFolder — never the settings as read here, never a folder that
    // went to the trash meanwhile)
    const set = {}, drop = []
    if (typeof req.body.fulltext === 'boolean') set.fulltext = req.body.fulltext
    // 업무 키트로 바꾸기 · 지식으로 바꾸기 — the same rule as TPL.setTemplate (lib/folders/templates.js); projects already started keep their workspace
    if (typeof req.body.template === 'boolean') {
      const t = TPL.templateSettings(folder, req.user, req.body.template)
      if (req.body.template) set.template = t.template
      else drop.push('template')
    }
    // 「지식으로 두기」 (openspec/changes/knowledge-types 결정 12): its owner keeps it a knowledge — never suggested again, on any server
    if (req.body.typeKept === true) {
      if (!(await KT.ownerOf(folder, req.user))) throw Object.assign(new Error(L('유형은 소유자가 바꿔요.', 'The owner changes the type.')), { status: 403, code: 'owner_only' })
      set.type_kept = { by: String(req.user.id), at: new Date().toISOString() }
    }
    // a skill's audience (결정 14): its author only — 「비공개」 (the author's runs) ↔ 「구성원」 (and its members'); never after it was shared
    if (req.body.skillAudience !== undefined) {
      const want = req.body.skillAudience
      if (!['members', 'private'].includes(want)) throw Object.assign(new Error(L('공개 범위는 「구성원」이나 「비공개」예요.', 'The audience is “Members” or “Private”.')), { status: 400, code: 'bad_audience' })
      if (folder.kind !== 'skill') throw Object.assign(new Error(L('스킬이 아니에요.', 'It is not a skill.')), { status: 400, code: 'not_skill' })
      const v = await SK.visibility(folder.settings?.skill_name)
      if (!v?.author_id || String(v.author_id) !== String(req.user.id)) throw Object.assign(new Error(L('공개 범위는 스킬 작성자가 바꿔요.', "The skill's author changes its audience.")), { status: 403, code: 'author_only' })
      if (v.visibility === 'tenant') throw Object.assign(new Error(L('회사에 공유한 스킬은 공개 범위를 되돌리지 않아요.', 'A skill shared with the company keeps that audience.')), { status: 409, code: 'shared' })
      if (want === 'members') set.skill_audience = 'members'
      else drop.push('skill_audience')
    }
    const row = await S.patchFolder(folder, { name: req.body.name || null, description: req.body.description ?? null, set, drop })
    // (a 「비공개」 skill's members do not run it any more: their copies go at once)
    if (req.body.skillAudience === 'private') await SK.dropMemberCopies(row).catch((e) => console.warn('[skills] member copies', e.message))
    // (a kit mark set here closes what was asked about its sub-folders, as 「업무 키트로 바꾸기」 does — lib/folders/knowledgeType.js)
    if (req.body.template === true && !folder.settings?.template) await KT.closeOffers(row, 'kit').catch(() => {})
    if (row.settings?.fulltext !== folder.settings?.fulltext) { await q('update pro_folder_files set card_sha=null where folder_id=$1', [folder.id]); reindex(await S.folderById(folder.id)).catch(() => {}) }
    return { ok: true }
  }))

  // ---------- members ----------
  r.post('/folders/:slug/members', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'owner')
    await S.setMember(folder, req.user, req.body)
    return S.members(folder.id)
  }))
  r.delete('/folders/:slug/members/:type/:id', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'owner')
    await S.removeMember(folder, { type: req.params.type, id: req.params.id })
    return S.members(folder.id)
  }))

  // ---------- files ----------
  r.get('/folders/:slug/tree', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user)
    const v = await S.assertRefVisible(folder, req.query.ref, req.user)
    const own = await S.tree(folder, req.query.ref)
    // (main: the files of the slots this person may read, at the slots' paths — each with `ref`; the slot wins over a file of this folder
    // a commit from elsewhere put under it. A project's workspace from a template reads the template's slots too.)
    return !req.query.ref || req.query.ref === 'main' || TPL.isWorkspace(v) ? [...(await REFS.ownRows(folder, own)), ...(await REFS.treeRows(folder, req.user))] : own
  }))
  // a file read through a slot answers from its source, for a reader of the source only; locked · dangling: nothing of it
  // (lib/folders/readThrough.js — a ZIP opened as a folder reads its folder file through the same)
  const through = RT.through
  const refused = (res, e) => res.status(e.status).json({ error: e.message, code: e.code })
  r.get('/folders/:slug/file', auth, h(async (req, res) => {
    const { folder } = await S.access(req.params.slug, req.user)
    const p = S.safeRel(req.query.path)
    const via = await through(folder, p, req.query.ref, req.user).catch((e) => { if (!String(e.code || '').startsWith('ref_')) throw e; refused(res, e); return false })
    if (via === false) return
    if (via) return via.path ? REFS.fileRow(via) : { path: p }
    const [row] = !req.query.ref || req.query.ref === 'main' ? await q('select path, kind, size, sha, mtime, author, card, card_error from pro_folder_files where folder_id=$1 and path=$2', [folder.id, p]) : []
    return row || { path: p }
  }))
  r.get('/folders/:slug/raw', tokenAuth, auth, h(async (req, res) => {
    const { folder } = await S.access(req.params.slug, req.user)
    const via = await through(folder, req.query.path, req.query.ref, req.user).catch((e) => { if (!String(e.code || '').startsWith('ref_')) throw e; refused(res, e); return false })
    if (via === false) return
    const gone = () => Object.assign(new Error(L('파일이 없어요.', "That file isn't there.")), { status: 404 })
    if (via && !via.path) throw gone()
    // the file at one commit: its git blob id is the ETag (a cheap lookup — a 304 never reads the file), and the body comes from
    // that same commit
    const src = via ? via.source : folder
    const rel = via ? via.path : req.query.path
    const rev = await S.revOf(src, via ? via.rev : req.query.ref)
    const commit = S.COMMIT.test(rev) ? rev : (await G.git(src.repo_path, ['rev-parse', '--verify', '-q', `${rev}^{commit}`], { check: false })).trim()
    const blob = commit ? await S.blobAt(src, commit, rel) : ''
    if (!blob) throw gone()
    // (a slot's file is of its original's kind — the slot's name need not carry the extension)
    const ext = path.extname(via ? via.path : String(req.query.path)).slice(1).toLowerCase()
    const named = path.basename(String(req.query.path))
    const saveAs = via && ext && !path.extname(named) ? `${named}.${ext}` : named
    res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream')
    res.setHeader('X-Content-Type-Options', 'nosniff')
    // a file an agent wrote must not run script on this origin
    if (/^(html?|svg|xml)$/.test(ext)) res.setHeader('Content-Security-Policy', "sandbox; default-src 'none'; img-src data:; style-src 'unsafe-inline'")
    if (req.query.download) res.setHeader('Content-Disposition', contentDisposition(saveAs))
    // a commit's file never changes: kept a minute. A branch (main, a variation) or a slot (it follows its original's main) moves: the
    // browser asks again each time and gets 304 while the file is the same — a file changed a moment ago is never shown stale
    // (11-27: a slot's file reopened within a minute of its original changing showed the old text)
    if (!via && S.COMMIT.test(String(req.query.ref || ''))) res.setHeader('Cache-Control', 'private, max-age=60')
    else {
      const etag = `"${blob}"`
      res.setHeader('Cache-Control', 'private, no-cache')
      res.setHeader('ETag', etag)
      // (If-None-Match compares weakly: W/"…" is the same tag — a proxy may weaken it; * is any)
      const asked = String(req.headers['if-none-match'] || '').split(',').map((t) => t.trim().replace(/^W\//, ''))
      if (asked.includes(etag) || asked.includes('*')) { res.statusCode = 304; return res.end() }
    }
    res.end(await S.readBlob(src, commit, rel))
  }))
  // IeumOffice and the ArtCraft apps load documents only from storage: publish a copy of this
  // version (content-addressed, so the same blob is uploaded once) and hand back its URL
  // editable: main's IeumOffice document, for an editor of the folder — the editor saves into the folder
  r.post('/folders/:slug/publish', auth, h(async (req, res) => {
    const { folder, role } = await S.access(req.params.slug, req.user)
    // (a slot's file: its source's copy, never edited from here — 「원본 열기」 goes to the original)
    const via = await through(folder, req.body.path, req.body.ref, req.user).catch((e) => { if (!String(e.code || '').startsWith('ref_')) throw e; refused(res, e); return false })
    if (via === false) return
    if (via && !via.path) throw Object.assign(new Error(L('파일이 없어요.', "That file isn't there.")), { status: 404 })
    if (via) return { ...(await S.publishFile(via.source, via.path, via.rev)), editable: false, origin: { slug: via.source.slug, name: via.source.name, path: via.path } }
    const out = await S.publishFile(folder, req.body.path, req.body.ref)
    const ext = path.extname(String(req.body.path || '')).slice(1).toLowerCase()
    // (a skill's main: editable only for those who may merge it — the others read it, and send their change as a variation)
    const editable = (!req.body.ref || req.body.ref === 'main') && folder.kind !== 'linked' && S.RANK[role] >= S.RANK.editor && S.OFFICE_EDIT.has(ext)
      && (folder.kind !== 'skill' || await SK.canMerge(folder, req.user).catch(() => false))
    return { ...out, editable, ...(folder.kind === 'skill' && !editable && S.OFFICE_EDIT.has(ext) ? { readOnlyWhy: SK.SKILL_MAIN_TEXT() } : {}) }
  }))
  // an IeumOffice save of main's file (body: path, base = the version opened, url = the editor's copy,
  // session); final: the editor closed — the card is made now (meanwhile saves only refresh the list)
  r.post('/folders/:slug/office-save', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'editor')
    const out = req.body?.url ? await S.saveOfficeEdit(folder, user(req), req.body) : { path: S.safeRel(req.body?.path), commit: null }
    if (out.commit) await reindex(folder, { cards: false })
    if (out.commit || req.body?.final) cardsSoon(folder, req.body?.final ? 0 : 60_000)
    return out
  }))
  r.post('/folders/:slug/files', auth, express.raw({ type: () => true, limit: '200mb' }), h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'editor')
    const sha = await S.upload(folder, user(req), decodeURIComponent(String(req.query.path || req.headers['x-file-name'] || '')), req.body)
    await reindex(folder, { by: req.user.id })
    return { ok: true, commit: sha }
  }))
  // a folder from the person's computer (dropped on the page, or 「폴더 올리기」 — src/folderDrop.js): its files a request at a time, each one
  // commit (S.uploadMany). The person and their right in the folder are known before the body is read; the body is read as it comes,
  // within the limits (lib/folders/batchBody.js); one request at a time per person and folder, and at most SENDING_PER_PERSON for a person
  // in all — a skill's files counted with them (takeSlot, above). The index follows a moment later. (any refusal ends the connection: the
  // rest of a body is not read)
  r.post('/folders/:slug/files/batch', auth, async (req, res) => {
    const end = (status, body) => { if (res.headersSent || res.destroyed) return; res.status(status).set('Connection', 'close').json(body); res.on('finish', () => req.destroy()) }
    let free = null
    try {
      const { folder } = await S.access(req.params.slug, req.user, 'editor')
      // (a skill that was a knowledge item takes a folder as before — S.writesAsKnowledge)
      if (!S.writesAsKnowledge(folder)) return end(400, { error: L('이 지식에는 폴더째 올릴 수 없어요.', "A folder can't be uploaded into this knowledge.") })
      const person = `${config.tenantId}:${req.user.id}`
      free = takeSlot(person, `${person}:${folder.id}`)
      if (!free) return end(429, { error: busyText(), code: 'busy' })
      const { meta, items } = await readBatch(req, SECRETS.BATCH)
      const out = await S.uploadMany(folder, user(req), items, { label: meta.label, part: meta.part, parts: meta.parts, session: meta.session })
      // (by: the person uploading — a SKILL.md in it is asked about to them first: lib/folders/skillOffer.js)
      if (out.commit) reindexSoon(folder, undefined, req.user.id)
      res.json({ ok: true, ...out })
    } catch (e) {
      const status = e.status || 500
      // (the page went away mid-way — a stopped upload, a closed tab: nothing to say, nobody to say it to)
      const gone = req.destroyed || res.destroyed || ['ERR_STREAM_PREMATURE_CLOSE', 'ECONNRESET', 'ECONNABORTED'].includes(e.code)
      if (status >= 500 && !gone) console.warn('[folders]', req.method, req.path, e.message)
      end(status, { error: status >= 500 ? hidePaths(e.message) : e.message, ...(e.code && status < 500 ? { code: e.code } : {}), ...(e.limit ? { limit: e.limit } : {}) })
    } finally { free?.() }
  })
  // a file or a sub-folder to the folder's trash (one commit; 「되살리기」 brings it back — lib/folders/trash.js)
  r.delete('/folders/:slug/files', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'editor')
    const out = await TR.trashPath(folder, user(req), req.query.path)
    await reindex(folder)
    return { ok: true, trash: { id: out.commit, path: out.path, kind: out.kind, files: out.files, days: TR.TRASH().days } }
  }))

  // ---------- reference slots (lib/folders/refs.js) ----------
  // (a refusal of a slot carries its code: ref_locked · ref_readonly · ref_taken …)
  // (a server error is said without its internal words — REFS.answerOf)
  const hr = (fn) => async (req, res) => {
    try { res.json(await fn(req)) } catch (e) {
      if (!e.status) console.warn('[folders] refs', req.method, req.path, e.message)
      const a = REFS.answerOf(e)
      res.status(a.status).json(a.body)
    }
  }
  r.get('/folders/:slug/refs', auth, hr(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user)
    return REFS.list(folder, req.user)
  }))
  r.post('/folders/:slug/refs', auth, hr(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user)
    const b = req.body || {}
    return REFS.add(folder, role, user(req), { source: b.source, path: b.path, slot: b.slot, label: b.label, keepExt: b.keepExt === true })
  }))
  r.patch('/folders/:slug/refs/:id', auth, hr(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user)
    return REFS.rename(folder, role, user(req), req.params.id, { slot: req.body?.slot, label: req.body?.label })
  }))
  r.delete('/folders/:slug/refs/:id', auth, hr(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user)
    return REFS.remove(folder, role, user(req), req.params.id)
  }))
  r.post('/folders/:slug/refs/:id/request-access', auth, hr(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user)
    return REFS.requestAccess(folder, user(req), req.params.id)
  }))

  // ---------- linked repository ----------
  r.get('/folders/:slug/candidates', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user)
    if (folder.kind !== 'linked') return { branches: [], worktrees: 0, staleWorktrees: 0 }
    return S.linkedCandidates(folder)
  }))
  r.post('/folders/:slug/import', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'editor')
    return S.importBranches(folder, req.user, req.body.branches)
  }))

  // ---------- variations ----------
  r.post('/folders/:slug/variations', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user, 'runner')
    // (a project's own folder: its variations are its room's line and its forks — service.js projectVariationRule)
    S.projectVariationRule(folder, null, req.user, role, 'create')
    // (the base as given is never handed to git: main, a variation this person may see, or a commit they may read — service.js baseFor)
    const base = await S.baseFor(folder, req.body?.base, req.user)
    return S.createVariation(folder, { title: req.body.title, kind: 'person', base, holder: { type: 'user', id: req.user.id, name: req.user.name }, source: { label: L(`${req.user.name} 님이 직접 만든 변형`, `Variation made by ${req.user.name}`) }, createdBy: req.user.id })
  }))
  r.get('/folders/:slug/variations/:vid', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user)
    const v = await S.variationFor(folder, req.params.vid, req.user)
    const row = await SE.seatOf(v.id, { v }).catch(() => null)
    const seat = SE.seatsOn() ? await SE.viewOf(row, v, { me: req.user, role }).catch(() => null) : null
    // (what the computer holding it said back to 「여기로 가져오기」 — a terminal open in its working copy: seatLink.js pcSays)
    const says = seat && row && row.place === 'device' && String(row.user_id) === String(req.user.id) ? SL.pcSays(v.id, row) : null
    if (says) seat.pcSays = says
    const { worktree_path, ...d } = await S.variationDetail(folder, v)
    // (kept: what git does not carry, kept when a place left the disk — listed with a download until it is removed)
    const kept = SE.seatsOn() ? await SE.keptOf(folder, v, { me: req.user, role }).catch(() => []) : []
    // (a project's workspace: what a computer left of it after its working copy moved — its person's, in no list but here)
    const leftovers = v.source?.template ? await TPL.leftoversOf(folder, v, req.user).catch(() => []) : []
    // (handed to me with a line of what to do next: the handed-over work's 「이렇게 할까요?」 — lib/handoverIntent.js)
    const handoverIntent = await HI.forVariation(req.user, v.id).catch(() => null)
    return { ...d, worktree_path: worktree_path ? true : null, seat, kept, leftovers, role, folder: S.publicFolder(folder), ...(handoverIntent ? { handoverIntent } : {}) }
  }))
  r.get('/folders/:slug/variations/:vid/diff', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user)
    return S.fileDiff(folder, await S.variationFor(folder, req.params.vid, req.user), req.query.path)
  }))
  // ---------- the seat: where the variation's working copy is (lib/folders/seats.js, spec variation-seats) ----------
  // Open it in my server workroom (its seat comes here): only the variation's own person (an agent's variation: anyone who may run in the
  // folder), and only while no one else, no computer and no running agent has it — then 409 with where it is
  const openHere = async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user, 'runner')
    const v = await S.variationFor(folder, req.params.vid, req.user)
    S.projectVariationRule(folder, v, req.user, role, 'open')
    if (['merged', 'discarded'].includes(v.status)) throw Object.assign(new Error(L('반영했거나 버린 변형은 열 수 없어요.', "A merged or discarded variation can't be opened.")), { status: 409 })
    if (!S.writesAsKnowledge(folder)) throw Object.assign(new Error(L('이 지식의 변형은 작업실에서 열 수 없어요.', "This knowledge's variations can't be opened in the workroom.")), { status: 400 })
    const out = await SE.openServer(folder, v, { user: { ...user(req), id: req.user.id }, run: 'workroom', dir: S.personCheckoutDir(req.user, v) })
    await q(`update pro_folder_variations set status='open' where id=$1 and status='ready'`, [v.id])
    emit(req.user.id, 'folders', { slug: folder.slug, variation: v.id })
    const now = await S.variationById(v.id)
    return { ok: true, workroom: `/workroom/variation/${v.id}`, seat: await SE.viewOf(await SE.seatOf(v.id, { v: now }), now, { me: req.user, role }), moved: out.action === 'move' }
  }
  // (the screens before seats call this: the same as POST …/seat {to: 'server'})
  r.post('/folders/:slug/variations/:vid/checkout', auth, h(openHere))
  r.get('/folders/:slug/variations/:vid/seat', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user)
    const v = await S.variationFor(folder, req.params.vid, req.user)
    return SE.viewOf(await SE.seatOf(v.id, { v }), v, { me: req.user, role })
  }))
  r.post('/folders/:slug/variations/:vid/seat', auth, h(async (req) => {
    if ((req.body?.to || 'server') === 'server') return openHere(req)
    return openOnDevice(req)
  }))
  // 「이 PC 에서 작업」 (desktop 0.2.7 — lib/folders/seatLink.js): the seat moves to one of my linked computers (my server workroom is
  // committed as it is and closed first) and that computer is told to make the working copy; it is held there once the computer says
  // ready (seat:ready — the page watches the seat). Only the variation's own person, only a computer of theirs that is on and new enough.
  const seatErr = (status, message, why) => Object.assign(new Error(message), { status, why, seat: null })
  async function openOnDevice(req) {
    const { folder, role } = await S.access(req.params.slug, req.user, 'runner')
    const v = await S.variationFor(folder, req.params.vid, req.user)
    S.projectVariationRule(folder, v, req.user, role, 'open')
    if (['merged', 'discarded'].includes(v.status)) throw Object.assign(new Error(L('반영했거나 버린 변형은 열 수 없어요.', "A merged or discarded variation can't be opened.")), { status: 409 })
    if (!S.writesAsKnowledge(folder)) throw Object.assign(new Error(L('이 지식의 변형은 PC 에서 열 수 없어요.', "This knowledge's variations can't be opened on a PC.")), { status: 400 })
    if (!SE.mayHold(v, req.user.id)) throw await SE.refusal({ ok: false, why: 'not-yours', v, seat: await SE.seatOf(v.id) }, folder, { me: req.user, role })
    const deviceId = String(req.body?.deviceId || '')
    const [d] = /^[0-9a-f-]{36}$/i.test(deviceId) ? await q('select * from pro_local_devices where id=$1 and tenant_id=$2 and user_id=$3 and revoked_at is null', [deviceId, config.tenantId, String(req.user.id)]) : []
    if (!d) throw seatErr(404, L('이 PC 가 내 계정에 연결돼 있지 않아요 — 설정에서 다시 연결해 주세요.', "This PC isn't linked to your account — link it again in the settings."), 'no_device')
    const H = await import('../lib/localAgents/hub.js')
    const link = H.linkOf(config.tenantId, String(d.id))
    if (!link) throw seatErr(409, L(`${iga(d.name)} 꺼져 있거나 서버에 이어져 있지 않아요.`, `${d.name} is off or not connected to the server.`), 'offline')
    if (!link.caps?.seats) throw seatErr(409, L('데스크톱 앱을 새 판(0.2.7)으로 바꿔 주세요 — 이 PC 에서 작업본을 열 수 있어요.', 'Update the desktop app (0.2.7) to open working copies on this PC.'), 'old_app')
    // (head: the commit the sheet showed the run-by-itself files of — …/trust: the variation moved since, so the sheet looks again first)
    const asked = /^[0-9a-f]{40}$/.test(String(req.body?.head || '')) ? String(req.body.head) : null
    if (asked && asked !== await G.head(folder.repo_path, `refs/heads/${v.branch}`)) {
      throw seatErr(409, L('그사이 이 변형이 바뀌었어요 — 받기 전에 다시 확인할게요.', 'The variation changed meanwhile — it is checked again before it comes here.'), 'moved')
    }
    const cur = await SE.seatOf(v.id, { v })
    const me = { ...user(req), id: req.user.id }
    let epoch
    if (cur && cur.place === 'device' && String(cur.device_id) === String(d.id) && String(cur.user_id) === String(req.user.id) && !cur.job_id) {
      // (already this computer's: held — nothing to do; still moving — said again, the computer takes the same epoch once)
      if (cur.state === 'held') return { ok: true, already: true, seat: await SE.viewOf(cur, v, { me: req.user, role }) }
      epoch = cur.epoch
    } else {
      const out = await SE.claimDevice(folder, v, { user: me, device: String(d.id), ready: false })
      if (out.legacy) throw seatErr(409, L('이 서버에는 아직 작업본 자리가 없어요(sql/063).', 'This server has no working-copy seats yet (sql/063).'), 'legacy')
      epoch = out.epoch
    }
    const opened = (await q(`update pro_folder_variations set status='open' where id=$1 and status='ready' returning id`, [v.id])).length > 0
    // (the seat goes back to none — 보관 중 — when this computer is not told after all; a variation that was ready to review is again)
    const undo = async (note) => {
      await SE.transition(v.id, (vv, s) => (s && s.place === 'device' && Number(s.epoch) === Number(epoch) ? { ok: true, next: null, bump: true, action: 'fail' } : { ok: false, why: 'none' }), { by: req.user.id, note })
      if (opened) await q(`update pro_folder_variations set status='ready', updated_at=now() where id=$1 and status='open'`, [v.id])
    }
    // (my server workroom was committed as it was on the way here: what of it runs by itself and was not shown at the checked head — the
    // sheet looks again first; one that cannot be checked is not sent either)
    const head = await G.head(folder.repo_path, `refs/heads/${v.branch}`)
    if (asked && head !== asked) {
      const { trustAdded } = await import('../lib/folders/seatTrust.js')
      const added = await trustAdded(folder, asked, head).catch(async (e) => { await undo('could not check what came with the server workroom'); throw e })
      if (added.length) {
        await undo('more that runs by itself came with the server workroom')
        throw seatErr(409, L('그사이 이 변형이 바뀌었어요 — 받기 전에 다시 확인할게요.', 'The variation changed meanwhile — it is checked again before it comes here.'), 'moved')
      }
    }
    const now = await S.variationById(v.id)
    const seat = await SE.seatOf(v.id, { v: now })
    if (!(await SL.prepare(link, folder, now, { epoch, autoSave: seat?.auto_save !== false }))) {
      await undo('the PC did not take it')
      throw seatErr(409, L(`${d.name}에 보내지 못했어요 — 잠시 뒤에 다시 해 주세요.`, `Couldn't reach ${d.name} — try again in a moment.`), 'offline')
    }
    emit(req.user.id, 'folders', { slug: folder.slug, variation: v.id })
    return { ok: true, seat: await SE.viewOf(seat, now, { me: req.user, role }) }
  }
  // before 「이 PC 에서 작업」: what of the variation would run things on a computer by itself (hooks · MCP · .envrc · VS Code tasks · Windows
  // shell files) and who changed each last — the sheet warns and the person goes on with 「그래도 열기」 (lib/folders/seatTrust.js)
  r.get('/folders/:slug/variations/:vid/trust', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'runner')
    const v = await S.variationFor(folder, req.params.vid, req.user)
    const { trustOf } = await import('../lib/folders/seatTrust.js')
    return trustOf(folder, v, req.user)
  }))
  // 「돌려놓기」: my server workroom's working copy is saved as it is and put away (보관 중); the variation is ready to review
  r.post('/folders/:slug/variations/:vid/seat/release', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user, 'runner')
    const v = await S.variationFor(folder, req.params.vid, req.user)
    S.projectVariationRule(folder, v, req.user, role, 'free')
    const out = await SE.closeServer(folder, v, { by: req.user.id, me: req.user, epoch: req.body?.epoch ?? null })
    const now = await S.variationById(v.id)
    changeCard(folder, now).catch(() => {})
    // (kept: things git does not carry — ignored files, a repository inside — moved aside on the server rather than deleted)
    return { ok: true, kept: out?.kept || 0, seat: await SE.viewOf(null, now, { me: req.user, role }) }
  }))
  // a save point: what my server workroom holds is committed on the variation, the working copy stays where it is
  r.post('/folders/:slug/variations/:vid/seat/save', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user, 'runner')
    const v = await S.variationFor(folder, req.params.vid, req.user)
    S.projectVariationRule(folder, v, req.user, role, 'seat')
    const seat = await SE.seatOf(v.id, { v })
    // a computer's working copy is saved on that computer: it is asked to make a save point now (seatLink.js seat:save)
    if (seat && seat.place === 'device') {
      if (String(seat.user_id) !== String(req.user.id)) throw await SE.refusal({ ok: false, why: 'not-holder', v, seat }, folder, { me: req.user })
      if (seat.job_id) throw Object.assign(new Error(L('PC 에서 도는 실행이 이 변형을 고치는 중이에요 — 끝나면 저절로 올라와요.', 'A run on the PC is changing this variation — it comes up by itself when done.')), { status: 409 })
      if (!(await SL.tell(seat.device_id, { type: 'seat:save', variation: v.id }))) throw seatErr(409, L('그 PC 가 꺼져 있어요 — 켜지면 저절로 올라와요.', 'That PC is off — it saves by itself when it is on.'), 'offline')
      return { ok: true, asked: true }
    }
    if (seat !== undefined && !(seat && seat.place === 'server' && seat.run === 'workroom' && String(seat.user_id) === String(req.user.id))) throw await SE.refusal({ ok: false, why: seat ? (seat.run === 'agent' ? 'agent' : 'held') : 'none', v, seat }, folder, { me: req.user })
    return { commit: await SE.commitAsIs(folder, v, { author: user(req), message: req.body?.message || L(`${req.user.name}: 저장 지점`, `${req.user.name}: save point`) }) }
  }))
  // 「여기로 가져오기」 (the seat's own person, from elsewhere) · the folder owner's take (after 「돌려 달라」 and a day without an answer)
  r.post('/folders/:slug/variations/:vid/seat/take', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user, 'runner')
    const v = await S.variationFor(folder, req.params.vid, req.user)
    S.projectVariationRule(folder, v, req.user, role, 'free')
    // my own computer's working copy while that computer is on: it gives the seat back itself — what is there is committed as it is and
    // pushed first (seat:recall auto → its 「돌려놓기」); the page sees the seat become 보관 중
    const cur = await SE.seatOf(v.id, { v })
    if (cur?.place === 'device' && !cur.job_id && cur.state === 'held' && String(cur.user_id) === String(req.user.id)) {
      const H = await import('../lib/localAgents/hub.js')
      const link = H.linkOf(config.tenantId, String(cur.device_id))
      SL.pcSaysClear(v.id)
      if (link?.caps?.seats && link.send({ type: 'seat:recall', variation: v.id, epoch: Number(cur.epoch), auto: true })) {
        return { ok: true, waiting: true, seat: await SE.viewOf(cur, v, { me: req.user, role }) }
      }
    }
    await SE.take(folder, v, { ...user(req), id: req.user.id }, { role, epoch: req.body?.epoch ?? null })
    // (a computer's working copy taken while it is off: when it comes back its list says so — and if it is on after all, now)
    if (cur?.place === 'device' && !cur.job_id) await SL.refreshList(cur.device_id)
    const now = await S.variationById(v.id)
    return { ok: true, seat: await SE.viewOf(null, now, { me: req.user, role }) }
  }))
  // 「돌려 달라고 하기」: an editor of the folder asks whoever has the working copy for it (a Home card for them)
  r.post('/folders/:slug/variations/:vid/seat/recall', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user, 'editor')
    const v = await S.variationFor(folder, req.params.vid, req.user)
    const out = await SE.recall(folder, v, { ...user(req), id: req.user.id }, { why: String(req.body?.why || '').slice(0, 300), role })
    // (a computer's working copy: that computer says so too — a notification there; it gives the seat back only when its person does)
    if (out.seat?.place === 'device' && !out.seat.job_id) await SL.tell(out.seat.device_id, { type: 'seat:recall', variation: v.id, epoch: Number(out.seat.epoch), auto: false, by: req.user.name || '', why: String(req.body?.why || '').slice(0, 300) })
    return { ok: true, seat: await SE.viewOf(out.seat || null, out.v || v, { me: req.user, role }) }
  }))
  // one kept folder as a zip — whoever had that working copy, the variation's own person, or the folder owner; within the download limits
  // (413 'too-big' past them). ?check=1: only whether it may ({ok, bytes, count}) — the page asks first, so a refusal is said on the page
  r.get('/folders/:slug/variations/:vid/kept/:id', tokenAuth, auth, h(async (req, res) => {
    const { folder, role } = await S.access(req.params.slug, req.user)
    const v = await S.variationFor(folder, req.params.vid, req.user)
    if (req.query.check) return SE.keptZip(folder, v, req.params.id, { me: req.user, role, check: true })
    const z = await SE.keptZip(folder, v, req.params.id, { me: req.user, role })
    res.setHeader('Content-Type', 'application/zip')
    res.setHeader('Content-Disposition', contentDisposition(z.name))
    res.setHeader('Cache-Control', 'private, no-store')
    // (one who stops reading for two minutes gives the zip up; a zip that fails — a file changed — or is given up closes its files)
    res.setTimeout(120_000, () => res.destroy())
    pipeline(z.stream, res, (e) => { if (e && e.code !== 'ERR_STREAM_PREMATURE_CLOSE') console.warn('[folders] kept zip', e.message) })
  }))
  r.patch('/folders/:slug/variations/:vid/seat', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user, 'runner')
    const v = await S.variationFor(folder, req.params.vid, req.user)
    S.projectVariationRule(folder, v, req.user, role, 'seat')
    const row = await SE.setPrefs(folder, v, req.user, { autoSave: req.body?.autoSave, watch: req.body?.watch })
    // (a computer's working copy follows the switch at once — its next save point is or is not made by itself)
    if (row?.place === 'device' && !row.job_id) await SL.tell(row.device_id, { type: 'seat:prefs', variation: v.id, autoSave: row.auto_save !== false })
    return { ok: true, autoSave: row.auto_save, watch: row.watch }
  }))
  // 「변경 저장」 (a commit of my server workroom; release: also put it away). Only from the place that has the working copy.
  r.post('/folders/:slug/variations/:vid/commit', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user, 'runner')
    const v = await S.variationFor(folder, req.params.vid, req.user)
    S.projectVariationRule(folder, v, req.user, role, 'commit')
    const seat = await SE.seatOf(v.id, { v })
    if (seat && !(seat.place === 'server' && seat.run === 'workroom' && String(seat.user_id) === String(req.user.id))) throw await SE.refusal({ ok: false, why: seat.place === 'device' ? 'device' : seat.run === 'agent' ? 'agent' : 'held', v, seat }, folder, { me: req.user })
    const sha = await S.commitVariation(folder, v, user(req), req.body.message || `${req.user.name}: ${v.title}`)
    if (req.body.release) await SE.closeServer(folder, await S.variationById(v.id), { by: req.user.id, me: req.user })
    const cur = await S.variationById(v.id)
    if (sha) changeCard(folder, cur).catch(() => {})
    return { commit: sha }
  }))
  r.post('/folders/:slug/variations/:vid/discard', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user, 'runner')
    const v = await S.variationFor(folder, req.params.vid, req.user)
    S.projectVariationRule(folder, v, req.user, role, 'discard')
    // (a skill's fork is its person's to discard only — skillForks.js; 403 for anyone else)
    SF.discardRule(v, req.user)
    // my own server workroom is put away first (saved as it is); someone else's, a computer's or a running agent's: ask for it back
    await SE.forMove(folder, v, { ...user(req), id: req.user.id }, { role })
    await S.discard(folder, await S.variationById(v.id))
    // (its 반영 요청 closes and its runs go)
    if (SF.isFork(v)) await SF.closed(folder, v).catch((e) => console.warn('[skill-forks] discard', e.message))
    return { ok: true }
  }))
  r.post('/folders/:slug/variations/:vid/card', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user)
    return changeCard(folder, await S.variationFor(folder, req.params.vid, req.user))
  }))
  // 원본에 반영 요청 (lib/folders/templates.js): the files a project's workspace may send to its template, and the sending
  r.get('/folders/:slug/variations/:vid/proposal', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user)
    return TPL.candidates(folder, await S.variationFor(folder, req.params.vid, req.user))
  }))
  r.post('/folders/:slug/variations/:vid/propose', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'runner')
    const v = await S.variationFor(folder, req.params.vid, req.user)
    return TPL.propose(folder, v, user(req), { paths: req.body?.paths, title: req.body?.title, note: req.body?.note })
  }))
  // 반영 요청 (a skill change: resource_pull_requests row; the author and bosses are notified)
  r.post('/folders/:slug/variations/:vid/request', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'runner')
    if (folder.kind !== 'skill') throw Object.assign(new Error(L('반영 요청은 스킬에서만 써요.', 'Merge requests are for skill folders only.')), { status: 400 })
    const v = await S.variationFor(folder, req.params.vid, req.user)
    if (v.status !== 'ready') throw Object.assign(new Error(L('실행이 끝난 변형만 반영을 요청할 수 있어요.', 'Only a variation whose run has finished can be put up for merge.')), { status: 409 })
    return SK.requestMerge(folder, v, user(req), req.body || {})
  }))
  r.get('/folders/:slug/variations/:vid/review', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user)
    const v = await S.variationFor(folder, req.params.vid, req.user)
    if (folder.kind !== 'skill') return null
    return { pr: await SK.prOf(v), verification: await SK.latestVerification(v), canMerge: await SK.canMerge(folder, req.user) }
  }))
  r.post('/folders/:slug/variations/:vid/verify', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'runner')
    if (folder.kind !== 'skill') throw Object.assign(new Error(L('검증은 스킬에서만 써요.', 'Verification is for skill folders only.')), { status: 400 })
    return SK.verify(folder, await S.variationFor(folder, req.params.vid, req.user), user(req), req.session.access_token)
  }))
  r.post('/folders/:slug/variations/:vid/handover', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user, 'runner')
    const v = await S.variationFor(folder, req.params.vid, req.user)
    S.projectVariationRule(folder, v, req.user, role, 'handover')
    if (TPL.isWorkspace(v)) throw Object.assign(new Error(L('프로젝트의 작업 공간은 넘기지 않아요. 업무 키트를 고칠 것은 「원본에 반영 요청」으로 보내 주세요.', "A project's workspace isn't handed over. Send what the work kit needs with “Request a merge into the original”.")), { status: 409 })
    return handover(folder, v, user(req), { ...req.body, jwt: req.session.access_token, role })
  }))

  // ---------- 일괄 반영 ----------
  r.post('/folders/:slug/merge', auth, h(async (req) => {
    const { folder, role } = await S.access(req.params.slug, req.user, 'runner')
    if (folder.kind !== 'skill' && S.RANK[role] < S.RANK.editor) throw Object.assign(new Error(L("이 작업에는 'editor' 권한이 필요해요.", "This needs the 'editor' role.")), { status: 403 })
    // a skill is merged only by its author or the boss of an agent that uses it — checked here,
    // not trusted to the screen
    if (folder.kind === 'skill' && !(await SK.canMerge(folder, req.user))) throw Object.assign(new Error(L('이 스킬을 반영할 수 있는 사람은 작성자와 이 스킬을 쓰는 에이전트의 담당자예요.', 'This skill can be merged by its author and by the owners of the agents that use it.')), { status: 403 })
    M.pendingJwt.set(req.user.id, req.session.access_token)
    // (picks: a skill's candidates, some of their files only — 「고른 파일 반영」, checked there)
    return M.start(folder, user(req), req.body.ids, req.body.policy || 'stop', { role, picks: req.body.picks && typeof req.body.picks === 'object' ? req.body.picks : null })
  }))
  r.get('/folders/:slug/merge/:iid', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user)
    return M.get(folder, req.params.iid)
  }))
  r.get('/folders/:slug/merge/:iid/sides', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user)
    return M.sides(folder, await M.get(folder, req.params.iid), S.safeRel(req.query.path))
  }))
  r.post('/folders/:slug/merge/:iid/choose', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'editor')
    if (folder.kind === 'skill' && !(await SK.canMerge(folder, req.user))) throw Object.assign(new Error(L('이 스킬을 반영할 권한이 없어요.', 'You may not merge this skill.')), { status: 403 })
    const row = await M.get(folder, req.params.iid)
    await M.notFromScreen(row)
    return M.choose(folder, row, user(req), req.body.choices)
  }))
  r.post('/folders/:slug/merge/:iid/agent', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'editor')
    if (folder.kind === 'skill' && !(await SK.canMerge(folder, req.user))) throw Object.assign(new Error(L('이 스킬을 반영할 권한이 없어요.', 'You may not merge this skill.')), { status: 403 })
    const row = await M.get(folder, req.params.iid)
    await M.notFromScreen(row)
    return M.resolveWithAgent(folder, row, user(req), req.session.access_token)
  }))
  r.post('/folders/:slug/merge/:iid/abort', auth, h(async (req) => {
    const { folder } = await S.access(req.params.slug, req.user, 'editor')
    // (a working copy's merge is stopped from its project room — 「그만두기」 there puts its record back too: lib/projectForks.js)
    const row = await M.get(folder, req.params.iid)
    await M.notFromScreen(row)
    return M.abort(folder, row)
  }))
  return r
}
