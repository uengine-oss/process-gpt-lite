// 저장소의 파일 카드 사본 정리 (2026-11-30 사용자: 「저장소에 올라간 다운로드 사본 폴더에 넣은 사본 … 얘도 30일 기준으로 해서 다른 애들과 같이
// 해주고 … 시스템 환경 변수에서 다 설정도 할 수 있게」). A file card in the chat (a file the person posted, one a browser task downloaded) keeps
// its bytes in storage (lib/attachments.js saveAttachment: pgpt-pro/<person>/att/…). Once the card is put into a shared folder
// (folders/filing.js — the person's 「폴더에 정리」 or the agent's folder_put) the folder holds the same content, and FILED_COPY_DAYS after
// that the card's own copy goes; the card then opens that content from the folder, read only (lib/fileCards.js). Only when all of these hold —
// else the copy stays, and is looked at again next time:
//   · the filing says which folder and which content (folderId · blob — filings from before this have neither: never), and when (filed.at)
//   · the card still has the address it had when filed (an edit since — IeumOffice's edited copy, an app's save — moved it: never)
//   · that folder still holds that content in main, the card's owner can still open the folder, and the stored copy is that size
//   · the copy is the owner's own attachment (pgpt-pro/<owner>/att/…) and nothing else names it: no other message (any kind, also a text
//     message's files), no share (pro_shares.object_key), and none of the places the copies cleanup reads (cardCopies.js SCANS)
// A download nobody put into a folder is the only copy: it goes after DOWNLOAD_COPY_DAYS only when that is set (0 — the default — keeps it),
// with the same "nothing else names it" check; its card then says it was removed.
// One server at a time (an advisory lock, as cardCopies.js), at most MAX_PER_RUN copies a run, paged by (age, id) so copies that stay never
// hold the rest back. The card is changed first, only while it still has that address; then the copy is removed.
import { config } from '../config.js'
import { q, admin, pool } from './supa.js'
import { objectOfUrl } from './privateStore.js'

const num = (name, d) => { const v = Number(process.env[name]); return process.env[name] !== undefined && process.env[name] !== '' && Number.isFinite(v) && v >= 0 ? v : d }
export const COPY_LIMITS = () => ({
  filedDays: Math.floor(num('PRO_FILED_COPY_DAYS', 30)),
  downloadDays: Math.floor(num('PRO_DOWNLOAD_COPY_DAYS', 0)),
  everyMs: num('PRO_STORAGE_SWEEP_HOURS', 24) * 3600_000,
})
export const MAX_PER_RUN = 1000
const PAGE = 200
const LOCK = 'pgpt-lite/storage-copies'
const BUCKET = 'files'
// the places, besides messages and shares, that may hold a stored address (cardCopies.js SCANS — the same list)
export const SCANS = [
  ['pro_refers', 'message'], ['pro_refers', 'used'], ['pro_refers', 'requestable'],
  ['pro_schedules', 'prompt'], ['pro_schedules', 'params'], ['pro_schedules', 'state'],
  ['pro_local_jobs', null],
  ['pro_followups', 'files'],
  ['pro_dm_messages', 'body'], ['pro_dm_messages', 'artifacts'],
  ['pro_draft_jobs', 'args'],
  ['todolist', 'output'], ['todolist', 'output_url'], ['todolist', 'draft'],
]

// the storage key of a card's own copy (the card owner's att/ prefix of the files bucket, on this server's or the office host's storage
// address), or null
export function ownKey(url, userId) {
  if (!userId) return null
  let o = null
  try { o = objectOfUrl(url) || (config.supabasePublicUrl ? objectOfUrl(url, config.supabasePublicUrl) : null) } catch { return null }
  if (!o || o.bucket !== BUCKET) return null
  return o.key.startsWith(`pgpt-pro/${userId}/att/`) && !o.key.split('/').includes('..') ? o.key : null
}
const fileOf = (key) => String(key).split('/').pop()

// which of these copies anything other than its own card names → Set of keys. One look at each place for the whole page: a text naming a
// copy's file name (its uuid — as it is or percent-encoded, a key or an address)
async function namedElsewhere(cands) {
  const names = [...new Set(cands.map((c) => fileOf(c.key)))]
  if (!names.length) return new Set()
  const re = names.map((n) => n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')
  const hit = new Set()
  const note = (text, except = null) => { for (const c of cands) if (c.id !== except && String(text).includes(fileOf(c.key))) hit.add(c.key) }
  for (const r of await q(`select id, content::text as t from pro_messages where content::text ~ $1`, [re])) note(r.t, r.id)
  for (const r of await q(`select object_key as t from pro_shares where object_key ~ $1`, [re])) note(r.t)
  const tables = new Set((await q(`select table_name as t from information_schema.tables where table_schema='public'`)).map((r) => r.t))
  const columns = new Set((await q(`select table_name || '.' || column_name as c from information_schema.columns where table_schema='public'`)).map((r) => r.c))
  for (const [table, column] of SCANS) {
    if (!tables.has(table) || (column && !columns.has(`${table}.${column}`))) continue
    const what = column ? `"${column}"::text` : 'x::text'
    for (const r of await q(`select ${what} as t from "${table}" x where ${what} ~ $1`, [re])) note(r.t)
  }
  // (its own card names it in its address and in its filing; anywhere else in the card — a version, a file list — is another use)
  for (const c of cands) {
    const [r] = await q(`select content from pro_messages where id=$1`, [c.id])
    const rest = { ...(r?.content || {}) }
    delete rest.url; delete rest.filing
    if (!r || JSON.stringify(rest).includes(fileOf(c.key))) hit.add(c.key)
  }
  return hit
}

// the folder still holds this content in main, and the owner may open it → true
// (trees: a run's cache of each folder's main — Map folderId → Set of blobs; none when checked again just before removing)
async function folderHolds(filed, ownerId, deps, trees = null) {
  const S = deps.S || await import('./folders/service.js')
  const G = deps.G || await import('./folders/git.js')
  const [f] = await q('select * from pro_folders where id=$1', [filed.folderId])
  // (a folder in the trash holds nothing for this: its card keeps its own copy — lib/folders/trash.js gives one back to those that lost it)
  // (a knowledge item, or one whose type became a skill — folders/service.js writesAsKnowledge, written out here: deps.S may be a test's stand-in)
  if (!f || !(f.kind === 'managed' || (f.kind === 'skill' && f.settings?.from_knowledge)) || f.settings?.trash) return false
  if (!(await S.roleOf(f, { id: ownerId }))) return false
  let blobs = trees?.get(f.id)
  if (!blobs) {
    blobs = new Set((await G.lsTree(f.repo_path, f.default_branch)).map((x) => x.sha))
    trees?.set(f.id, blobs)
  }
  return blobs.has(filed.blob)
}
async function blobSize(filed) {
  const G = await import('./folders/git.js')
  const [f] = await q('select repo_path from pro_folders where id=$1', [filed.folderId])
  if (!f) return -1
  return Number((await G.git(f.repo_path, ['cat-file', '-s', filed.blob], { check: false })).trim()) || -1
}

// the folder still holds the filed content, its owner may still open it, and the stored copy is that size
async function stillFiled(c, deps = {}, trees = null) {
  if (!await folderHolds(c.filed, c.owner, deps, trees)) return false
  const [o] = await q(`select coalesce((metadata->>'size')::bigint, -1) as size from storage.objects where bucket_id=$1 and name=$2`, [BUCKET, c.key])
  return !!o && Number(o.size) === await blobSize(c.filed)
}

// → the copies that may go: [{id, key, why, owner}] (at most max). users: only these people's cards (tests — a shared development database)
export async function removableCopies({ limits = COPY_LIMITS(), max = MAX_PER_RUN, users = null, deps = {} } = {}) {
  const out = []
  const kinds = [
    limits.filedDays > 0 ? { why: 'filed', days: limits.filedDays, age: `(m.content->'filing'->'filed'->>'at')::timestamptz`,
      where: `m.content->'filing'->'filed'->>'folderId' is not null and m.content->'filing'->'filed'->>'blob' is not null and m.content->'filing'->'filed'->>'url' = m.content->>'url'` } : null,
    limits.downloadDays > 0 ? { why: 'old', days: limits.downloadDays, age: 'm.created_at', where: `m.content ? 'taskId' and m.content->'filing'->'filed' is null` } : null,
  ].filter(Boolean)
  const trees = new Map()
  for (const k of kinds) {
    let after = null
    for (;;) {
      const rows = await q(`select m.id, m.content, t.user_id, ${k.age}::text as age from pro_messages m join pro_threads t on t.id=m.thread_id
                            where m.kind='file' and m.content->>'url' is not null and not (m.content ? 'versions') and ${k.where}
                              and ${k.age} < now() - make_interval(days => $1::int)
                              and ($2::text[] is null or t.user_id::text = any($2))
                              and ($3::timestamptz is null or (${k.age}, m.id::text) > ($3::timestamptz, $4::text))
                            order by ${k.age}, m.id::text limit $5`, [k.days, users, after?.age ?? null, after?.id ?? '', PAGE])
      // (what anything else names stays — a file the person posted is named by their own message, so it always does: checked first, in one
      // look a page, before the folder is read)
      const page = rows.map((r) => ({ id: r.id, key: ownKey(r.content.url, r.user_id), why: k.why, owner: r.user_id, url: r.content.url, filed: r.content.filing?.filed }))
        .filter((c) => c.key)
      const named = await namedElsewhere(page)
      for (const c of page) {
        if (named.has(c.key)) continue
        try {
          if (k.why === 'filed' && !await stillFiled(c, deps, trees)) continue
        } catch (e) { console.warn('[storage] copy check', String(e.message).slice(0, 80)); continue }
        out.push(c)
        if (out.length >= max) return out
      }
      if (rows.length < PAGE) break
      after = { age: rows[rows.length - 1].age, id: String(rows[rows.length - 1].id) }
    }
  }
  return out
}

// one run → {count, removed: [{id, why}]} — busy when another server runs it
export async function sweepCopies({ remove = (keys) => admin.storage.from(BUCKET).remove(keys), ...opts } = {}) {
  const client = await pool.connect()
  try {
    const got = (await client.query('select pg_try_advisory_lock(hashtext($1)) as ok', [LOCK])).rows[0]?.ok
    if (!got) return { busy: true, count: 0, removed: [] }
    try {
      const removed = []
      for (const c of await removableCopies(opts)) {
        try {
          // (looked at again just before: the run may have taken a while — a file taken out of the folder, a membership ended or a new
          // reference meanwhile keeps the copy)
          if (c.why === 'filed' && !await stillFiled(c, opts.deps || {})) continue
          if ((await namedElsewhere([c])).size) continue
          const [done] = await q(`update pro_messages set content = (content - 'url') || jsonb_build_object('copyGone', jsonb_build_object('at', now(), 'why', $3::text))
                                  where id=$1 and content->>'url'=$2 returning id`, [c.id, c.url, c.why])
          if (!done) continue
          const { error } = (await remove([c.key])) || {}
          if (error) console.warn('[storage] copy remove', c.key, String(error.message || error).slice(0, 80))
          else console.log(`[storage] removed ${c.key} (${c.why === 'filed' ? 'a shared folder holds it' : 'old download'})`)
          removed.push({ id: c.id, why: c.why })
        } catch (e) { console.warn('[storage] copy', String(e.message).slice(0, 80)) }
      }
      return { count: removed.length, removed }
    } finally { await client.query('select pg_advisory_unlock(hashtext($1))', [LOCK]).catch(() => {}) }
  } finally { client.release() }
}
