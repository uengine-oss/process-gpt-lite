// 검색(GET /api/search): the person's messages whose words hold what was typed, newest first — with the room each is in (the chat, or a
// project and the sub-topic it is filed under: a conversation moved into a project is found there, never in the chat — spec thread-to-project)
// (what is in the trash is not found — a trashed project, a trashed conversation's messages in the trash room: spec project-thread-delete)
// Only what a screen shows (spec chat-search 「검색 결과는 열어 볼 수 있는 곳의 메시지만」 — 2026-12-10: a messenger helper's work room and
// a project's plan row came up as 「채팅」 and led nowhere): the chat, the person's projects and their process cases' conversations (a case's
// room carries the case — inst, its page /routines/<inst>), never a row the room's conversation does not show (kind note — lib/store.js
// roomRows — the same condition as the room's conversation). The words are found as typed: % and _ are letters, not wildcards (the escape as
// lib/folders/refs.js · lib/ontology/classic.js do for theirs).
import { q } from './supa.js'

const ROOMS = ['chat', 'project', 'process']
const literal = (s) => String(s).replace(/[\\%_]/g, (c) => `\\${c}`)

export async function searchMessages(userId, text, { limit = 30 } = {}) {
  // (at most 200 characters are looked for — a search box's words, not a document)
  const words = String(text || '').trim().slice(0, 200)
  if (!words) return []
  return q(`select m.id, m.thread_id, t.kind, t.title, m.content->>'text' as text, m.created_at,
      case when t.kind = 'project' then (case jsonb_typeof(m.content->'conv') when 'object' then m.content->'conv'->>'id' when 'string' then m.content->>'conv' end) end as conv,
      case when t.kind = 'process' then t.ref end as inst
    from pro_messages m join pro_threads t on t.id=m.thread_id
    where t.user_id=$1 and t.kind = any($4::text[]) and m.kind <> 'note' and m.content->>'text' ilike $2 escape '\\'
    order by m.created_at desc limit $3`, [userId, `%${literal(words)}%`, limit, ROOMS])
}
