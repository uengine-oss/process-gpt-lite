// 프로세스 보드 — the screens' calls (server routes/boards.js) and the small things the board screens share.
// A refusal keeps what the server said (code): the screen shows its words.
import { api } from '../../api.js'

export async function call(path, { method = 'GET', body, signal } = {}) {
  const r = await api(path, { method, body, raw: true, signal })
  const t = await r.text()
  let j = null
  try { j = t ? JSON.parse(t) : null } catch { j = null }
  if (!r.ok) throw Object.assign(new Error(j?.error || `${r.status}`), { status: r.status, ...(j || {}) })
  return j
}

// a column's colour by its place; 「완료」 green
const PAL = ['#4c8df6', '#7a5af5', '#14a3a3', '#e0a030', '#e0613f', '#c2410c', '#2a78d6', '#9b59b6', '#16a085', '#d35400']
export function columnColor(columns, key) {
  const c = (columns || []).find((x) => x.key === key)
  if (!c) return 'var(--text-tertiary)'
  if (c.kind === 'done') return 'var(--color-success, #3bb98a)'
  return PAL[columns.filter((x) => x.kind !== 'done').indexOf(c) % PAL.length]
}

// how long: 「12분」 · 「5시간」 · 「3일 2시간」 — Korean, the English mode's dictionary turns them
export function span(ms) {
  if (ms == null) return ''
  const m = Math.max(0, Math.round(ms / 60000))
  if (m < 60) return `${m}분`
  const h = Math.floor(m / 60)
  if (h < 24) return `${h}시간`
  const d = Math.floor(h / 24), r = h % 24
  return r ? `${d}일 ${r}시간` : `${d}일`
}

export const nameOf = (people, id) => (id && people?.[id]?.name) || ''
