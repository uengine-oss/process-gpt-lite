// Which process lanes read a folder as their 템플릿 폴더 (2026-12-05 사용자 「그리고 템플릿폴더 구분은 왜 없어졌느냐?」 —
// openspec/changes/template-folder-mark-missing).
//
// Lite has two things it calls a 템플릿 폴더:
//   · the folder's own mark (settings.template, lib/folders/templates.js) — its owner's 「템플릿으로 지정」: the 「템플릿」 badge, 「템플릿으로
//     시작」, the projects' own workspaces;
//   · a process lane's 템플릿 폴더 (lib/ontology/lanes.js, table sql/069 pro_lane_agents · folders) — the folders a lane's agents read beside
//     each case's work folder. The lane sheet offers only marked folders, but the lane API takes any managed folder the administrator reads.
// The five folders made for three processes on 12-01 were wired to lanes by a script and never marked, so the 「폴더」 list showed nothing of
// them. This module tells the folder screens which lanes read a folder (the latest setting of each lane, not its history), so the list can
// show it and the owner can mark it; it never marks anything itself.
import { config } from '../../config.js'
import { q } from '../supa.js'

const T = () => config.tenantId
export const ALL = '*'
export const MAX_SHOWN = 12

// pure: the latest lane rows (one per proc_key · role, newest first — SELECT DISTINCT ON) → Map(folderId → [{proc, role}]) for the folders
// asked. A cleared row is no setting; role '*' is the process as a whole (「프로세스 전체」), proc '*' the company's default for that role.
export function laneUsesOf(rows = [], folderIds = []) {
  const want = new Set((folderIds || []).map(String))
  const out = new Map([...want].map((id) => [id, []]))
  for (const r of rows || []) {
    if (!r || r.cleared) continue
    for (const f of Array.isArray(r.folders) ? r.folders : []) {
      const id = String(f?.folderId || '')
      if (!want.has(id)) continue
      const list = out.get(id)
      if (!list.some((x) => x.proc === r.proc_key && x.role === r.role) && list.length < MAX_SHOWN) list.push({ proc: String(r.proc_key), role: String(r.role) })
    }
  }
  // (one order whatever the database's collation: by process, the process as a whole first, then the roles)
  for (const list of out.values()) list.sort((a, b) => a.proc.localeCompare(b.proc) || (a.role === ALL ? -1 : b.role === ALL ? 1 : a.role.localeCompare(b.role, 'ko')))
  return out
}

// the lanes that read each of these folders now → Map(folderId → [{proc, role}]) (no table yet — sql/069 not applied: no lanes)
export async function laneUses(folderIds = []) {
  const ids = [...new Set((folderIds || []).map(String))]
  if (!ids.length) return new Map()
  const rows = await q(`select distinct on (proc_key, role) proc_key, role, cleared, folders from pro_lane_agents
                        where tenant_id=$1 order by proc_key, role, at desc, id desc`, [T()])
    .catch((e) => { if (e.code === '42P01') return []; throw e })
  return laneUsesOf(rows, ids)
}

// the processes' names for one folder's screen (the map's graph): best effort and quick — without them the screen shows the roles only
export async function withProcessNames(uses = [], { wait = 1500 } = {}) {
  const keys = [...new Set(uses.map((u) => u.proc).filter((k) => k && k !== ALL))]
  if (!keys.length) return uses
  const names = await Promise.race([
    (async () => {
      const store = await import('../ontology/store.js')
      if (!store.ontologyEnabled()) return new Map()
      const rows = await store.cypher('MATCH (b:Process) RETURN b.key AS key, b.name AS name')
      return new Map(rows.filter((r) => keys.includes(r.key)).map((r) => [r.key, String(r.name || '')]))
    })().catch(() => new Map()),
    new Promise((ok) => setTimeout(() => ok(new Map()), wait).unref?.()),
  ])
  return uses.map((u) => ({ ...u, name: u.proc === ALL ? '' : names.get(u.proc) || '' }))
}
