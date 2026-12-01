// An unexpected error a route answers with 「처리하지 못했어요」 — what a post-mortem needs (2026-12-01: the person's sample case of a 보안사업부
// process could not start on production — 「처리하지 못했어요」 three times with nothing anywhere to tell why; the request was 「시스템 내에도
// 뭔가 로그를 남겨서 포스트모템이 가능하도록 해봐」).
//   · the run journal (lib/runJournal.js, source route): the route, the database's error code and the error's first line (addresses cut to
//     their site), under the requester — read by a company administrator (GET /api/journal?source=route: their own rows)
//   · the answer: an administrator of the company also gets that first line (admin_detail) — someone who can act on it sees what failed;
//     anyone else gets the same plain 「처리하지 못했어요」 as before
// Never throws, and never holds the answer long: the admin check gives up after ADMIN_MS (a database that hangs is no admin).
import * as J from './runJournal.js'

export const ADMIN_MS = 2000

// → {admin_detail} for an administrator, {} for anyone else
export async function unexpected(req, e, { area = '', isAdmin = null } = {}) {
  try {
    const line = J.firstLine(e?.message || e, 200)
    const code = e?.code ? String(e.code).slice(0, 12) : ''
    // (the operator's log keeps more than the answer: the database's own detail and constraint, never sent to anyone)
    console.warn(`[${area || 'route'}]`, req?.method, req?.path, code, line, e?.constraint ? `constraint=${e.constraint}` : '', e?.detail ? `detail=${J.firstLine(e.detail, 200)}` : '')
    if (req?.user?.id) {
      J.note({ userId: req.user.id, source: 'route', kind: 'error', data: { area, method: req.method, path: String(req.path || '').slice(0, 120), ...(code ? { err_code: code } : {}), error: line } })
    }
    if (!isAdmin || !req?.user) return {}
    let timer
    const late = new Promise((r) => { timer = setTimeout(() => r(false), ADMIN_MS); timer.unref?.() })
    const admin = await Promise.race([Promise.resolve().then(() => isAdmin(req.user)).catch(() => false), late])
    clearTimeout(timer)
    return admin === true ? { admin_detail: `${code ? `${code} ` : ''}${line}` } : {}
  } catch { return {} }
}
