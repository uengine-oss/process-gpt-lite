// 프로세스 보드 — the screens' calls (server routes/boards.js) and the small things every board screen shares.
// A refusal keeps everything the server said (code · fields · role · missing · errors): the screen acts on it — a stage that needs a
// field asks for it in place, one that needs an approval offers the request (src/views/BoardView.vue · CardDrawer.vue).
import { api } from '../../api.js'

export async function call(path, { method = 'GET', body } = {}) {
  const r = await api(path, { method, body, raw: true })
  const t = await r.text()
  let j = null
  try { j = t ? JSON.parse(t) : null } catch { j = null }
  if (!r.ok) throw Object.assign(new Error(j?.error || `${r.status}`), { status: r.status, ...(j || {}) })
  return j
}

// a stage's colour: by its place among the open stages; finished green, stopped grey
const OPEN = ['#4c8df6', '#7a5af5', '#14a3a3', '#e0a030', '#e0613f', '#c2410c', '#2a78d6', '#9b59b6', '#16a085', '#d35400']
export function stageColor(board, key) {
  const s = (board?.stages || []).find((x) => x.key === key)
  if (!s) return 'var(--text-tertiary)'
  if (s.kind === 'won') return 'var(--color-success, #3bb98a)'
  if (s.kind === 'lost') return 'var(--text-tertiary)'
  const i = board.stages.filter((x) => x.kind === 'open').indexOf(s)
  return OPEN[i % OPEN.length]
}

// 「방금」 · 「5분 전」 · 「3시간 전」 · 「2일 전」 · a date — Korean, the English mode's translator turns them
export function ago(ts) {
  const d = new Date(ts)
  const m = Math.round((Date.now() - d) / 60000)
  if (m < 1) return '방금'
  if (m < 60) return `${m}분 전`
  if (m < 60 * 24) return `${Math.round(m / 60)}시간 전`
  if (m < 60 * 24 * 14) return `${Math.round(m / 1440)}일 전`
  return d.toLocaleDateString('ko-KR', { month: 'numeric', day: 'numeric' })
}

// a field's value as shown: a number with its unit, the rest as typed
export function shown(f, v) {
  if (v == null || v === '') return ''
  if (f?.type === 'number') return `${Number(v).toLocaleString('ko-KR')}${f.unit ? ` ${f.unit}` : ''}`
  return String(v)
}

export const nameOf = (people, id) => (id && people?.[id]?.name) || ''
