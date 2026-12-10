// What the folder screens say about a folder as a template (openspec/changes/template-folder-mark-missing, 2026-12-05 사용자 「그리고
// 템플릿폴더 구분은 왜 없어졌느냐?」). Two things are called a 템플릿 폴더 in Lite:
//   · the folder's own mark — its owner's 「템플릿으로 지정」 (settings.template, server lib/folders/templates.js): 「템플릿」;
//   · a process lane's 템플릿 폴더 — the folders a lane's agents read (server lib/folders/laneUses.js → folder.lanes [{proc, name?, role}]).
// A folder lanes read but its owner never marked shows 「레인 템플릿」: it is read as a template, yet no project can start from it.
export const isTemplate = (f) => !!f?.settings?.template && (f?.kind || 'managed') === 'managed'

// the lanes as people read them, by process: 「<프로세스> 연구 · 구축 PM」 when the process's name came (the folder's screen), else the roles
// alone (the list); the process as a whole is 「프로세스 전체」; processes apart with 「 / 」; at most `max` roles, then 「외 N」
export function laneNames(lanes = [], { max = 4 } = {}) {
  const groups = new Map()
  let n = 0
  for (const l of lanes || []) {
    const role = l?.role === '*' ? '프로세스 전체' : String(l?.role || '')
    if (!role) continue
    const key = l?.name ? `「${l.name}」` : ''
    const g = groups.get(key) || []
    if (g.includes(role)) continue
    if (!groups.has(key)) groups.set(key, g)
    if (n++ < max) g.push(role)
  }
  const shown = [...groups].filter(([, g]) => g.length).map(([k, g]) => (k ? `${k} ${g.join(' · ')}` : g.join(' · '))).join(' / ')
  return n > max ? `${shown} 외 ${n - max}` : shown
}

// the folder list's badge for a folder: {kind: 'template' | 'lane', text, title} | null
export function templateBadge(f) {
  const lanes = Array.isArray(f?.lanes) ? f.lanes : []
  if (isTemplate(f)) return { kind: 'template', text: '템플릿', title: lanes.length ? `템플릿 · 프로세스 레인도 템플릿 폴더로 읽어요 — ${laneNames(lanes)}` : '템플릿 · 이 지식에서 프로젝트를 시작할 수 있어요' }
  if (lanes.length && (f?.kind || 'managed') === 'managed') return { kind: 'lane', text: '레인 템플릿', title: `프로세스 레인이 템플릿 폴더로 읽어요 — ${laneNames(lanes)} · 아직 「템플릿으로 지정」 전이에요` }
  return null
}
