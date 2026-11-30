// 저장소의 파일 카드 사본 정리 (2026-11-30 사용자: 「저장소에 올라간 다운로드 사본 폴더에 넣은 사본 … 얘도 30일 기준으로 해서 다른 애들과 같이
// 해주고 … 시스템 환경 변수에서 다 설정도 할 수 있게」). A file card in the chat (a file the person posted, one a browser task downloaded) keeps
// its bytes in storage (lib/attachments.js saveAttachment: pgpt-pro/<person>/att/…). Put into a shared folder (folders/filing.js — the
// person's 「폴더에 정리」 or the agent's folder_put), the folder holds the same file: after FILED_COPY_DAYS the card's own copy goes, and the
// card opens the folder's file instead (lib/fileCards.js openFileCard). A card that is the only copy of its file (downloaded, never put into
// a folder) goes only after DOWNLOAD_COPY_DAYS — 0 (the default) keeps it: then the card can no longer be opened.
// Only a copy under the card owner's own att/ prefix, only when no other card points at the same copy, and the card is changed first (only
// while it still points there) — run by every server, once a day, it does each copy once.
import { config } from '../config.js'
import { q, admin } from './supa.js'

const num = (name, d) => { const v = Number(process.env[name]); return process.env[name] !== undefined && process.env[name] !== '' && Number.isFinite(v) && v >= 0 ? v : d }
export const COPY_LIMITS = () => ({
  filedDays: num('PRO_FILED_COPY_DAYS', 30),
  downloadDays: num('PRO_DOWNLOAD_COPY_DAYS', 0),
  everyMs: num('PRO_STORAGE_SWEEP_HOURS', 24) * 3600_000,
  batch: 500,
})
// the storage key of a card's own copy (the card owner's att/ prefix of the public files bucket), or null
export function ownKey(url, userId, base = config.supabaseUrl) {
  const pre = `${String(base).replace(/\/$/, '')}/storage/v1/object/public/files/`
  const u = String(url || '')
  if (!u.startsWith(pre) || !userId) return null
  const key = decodeURIComponent(u.slice(pre.length))
  return key.startsWith(`pgpt-pro/${userId}/att/`) && !key.split('/').includes('..') ? key : null
}

// → [{id, why: 'filed' | 'old', key}]
// users: only these people's cards (tests — a shared development database)
export async function sweepCopies({ limits = COPY_LIMITS(), remove = (keys) => admin.storage.from('files').remove(keys), users = null } = {}) {
  const out = []
  const kinds = [
    limits.filedDays > 0 ? { why: 'filed', days: limits.filedDays, where: `m.content->'filing'->'filed'->>'slug' is not null` } : null,
    limits.downloadDays > 0 ? { why: 'old', days: limits.downloadDays, where: `m.content ? 'taskId' and m.content->'filing'->'filed' is null` } : null,
  ].filter(Boolean)
  for (const k of kinds) {
    const rows = await q(`select m.id, m.content->>'url' as url, t.user_id from pro_messages m join pro_threads t on t.id=m.thread_id
                          where m.kind='file' and m.content->>'url' is not null and m.created_at < now() - make_interval(days => $1) and ${k.where}
                            and ($3::text[] is null or t.user_id::text = any($3))
                          order by m.created_at limit $2`, [k.days, limits.batch, users])
    for (const r of rows) {
      const key = ownKey(r.url, r.user_id)
      if (!key) continue
      const [other] = await q(`select 1 from pro_messages where kind='file' and content->>'url'=$1 and id<>$2 limit 1`, [r.url, r.id])
      if (other) continue
      const [done] = await q(`update pro_messages set content = (content - 'url') || jsonb_build_object('copyGone', jsonb_build_object('at', now(), 'why', $3::text))
                              where id=$1 and content->>'url'=$2 returning id`, [r.id, r.url, k.why])
      if (!done) continue
      const { error } = await remove([key]) || {}
      if (error) console.warn('[storage] copy remove', String(error.message || error).slice(0, 80))
      out.push({ id: r.id, why: k.why, key })
    }
  }
  if (out.length) console.log(`[storage] removed ${out.length} file card cop${out.length === 1 ? 'y' : 'ies'} (${out.filter((x) => x.why === 'filed').length} kept in a folder)`)
  return out
}
