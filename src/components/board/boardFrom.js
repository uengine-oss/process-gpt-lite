// 프로세스 보드 — a card opened from its board (change process-board-map-bpmn, design.md D7 — PO 12-25 recording: 「보드 부분은 여기 왼쪽에 남고 여기 해당 스테이터스
// 보드 남고 우측에 여기 보이는게 어떨까」 · 「보드 쪽에서도 되돌아가기가 있어서 전체 칸반이 보여지고」). Pure: no calls (the screens and the tests read it).
// The board's own address rides on the card's page (?from=<the board's path and query> — its process, its filters, 칸반 or BPMN, the step
// picked; ?step / ?col = the column the card was opened from): the page's left is that column (components/board/BoardColumnList.vue) and
// its way back is that address. Only a board's address of this app is taken (nothing else goes into a link).
const FILTERS = ['stage', 'status', 'owner', 'q', 'project']
export function boardFromOf(query = {}) {
  const raw = String(query.from || '')
  // (the path only — a search word may hold any character): no other site (//… · \…), and after the dots are resolved still one board —
  // a definition's (/boards/<id>) or a map process's (/boards/map/<key>), not /boards/../<another screen>
  const path = raw.split(/[?#]/)[0]
  if (!path.startsWith('/boards/') || path.includes('//') || path.includes('\\')) return null
  let u
  try { u = new URL(raw, 'http://board.local') } catch { return null }
  if (u.origin !== 'http://board.local' || !/^\/boards\/(?:map\/)?[^/]+$/.test(u.pathname) || u.pathname === '/boards/map') return null
  const filters = Object.fromEntries(FILTERS.map((k) => [k, u.searchParams.get(k) || '']).filter(([, v]) => v))
  const api = `${u.pathname}${Object.keys(filters).length ? `?${new URLSearchParams(filters)}` : ''}`
  return { to: `${u.pathname}${u.search}`, api, filters, view: u.searchParams.get('view') === 'bpmn' ? 'bpmn' : 'kanban', task: u.searchParams.get('task') || '' }
}
// a card's page with its board along: an open case at the step of the column it was in (the work screen), a finished one its whole page
export function cardPage(card, colKey, from) {
  const id = encodeURIComponent(card.id)
  const q = new URLSearchParams({ ...(card.closed ? { col: colKey } : { step: colKey }), ...(from ? { from } : {}) })
  return `/routines/${id}${card.closed ? '' : '/work'}?${q}`
}
