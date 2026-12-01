// An unexpected error a route answers with 「처리하지 못했어요」 — what a post-mortem needs (2026-12-01: the person's sample case of a 보안사업부
// process could not start on production — 「처리하지 못했어요」 three times with nothing anywhere to tell why; the request was 「시스템 내에도
// 뭔가 로그를 남겨서 포스트모템이 가능하도록 해봐」).
//   · the run journal (lib/runJournal.js, source route): the route, the database's error code and the error's first line, the person's own
//     row — they read it in their journal, a developer reads it from 「기록 복사」
//   · the answer: an administrator of the company also gets that first line (detail) — someone who can act on it sees what failed;
//     anyone else gets the same plain 「처리하지 못했어요」 as before
// Never throws: a failure here leaves the route's own answer as it was.
import * as J from './runJournal.js'

// → {detail} for an administrator, {} for anyone else
export async function unexpected(req, e, { area = '', isAdmin = null } = {}) {
  const line = J.firstLine(e?.message || e, 200)
  const code = e?.code ? String(e.code).slice(0, 12) : ''
  try {
    console.warn(`[${area || 'route'}]`, req?.method, req?.path, code, line)
    if (req?.user?.id) {
      J.note({ userId: req.user.id, source: 'route', kind: 'error', data: { area, method: req.method, path: String(req.path || '').slice(0, 120), ...(code ? { err_code: code } : {}), error: line } })
    }
    const admin = isAdmin && req?.user ? await isAdmin(req.user).catch(() => false) : false
    return admin ? { detail: `${code ? `${code} ` : ''}${line}` } : {}
  } catch { return {} }
}
