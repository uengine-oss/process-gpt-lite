// What the knowledge screens say about an item as a work kit (업무 키트 — openspec/changes/knowledge-types: what was called a 템플릿 is
// called a 업무 키트 wherever people read it; inside, the mark is still settings.template). Two things are read as a kit in Lite
// (openspec/changes/template-folder-mark-missing, 2026-12-05 사용자 「그리고 템플릿폴더 구분은 왜 없어졌느냐?」):
//   · the item's own type — its owner's 「업무 키트로 바꾸기」 (settings.template, server lib/folders/templates.js): 「업무 키트」;
//   · a process lane's 업무 키트 — the items a lane's agents read (server lib/folders/laneUses.js → folder.lanes [{proc, name?, role}]).
// A knowledge lanes read but whose owner never made it a kit shows 「레인 키트」: it is read as a kit, yet no work can start from it.
export const isTemplate = (f) => !!f?.settings?.template && (f?.kind || 'managed') === 'managed'
// (the list's tabs: 「업무 키트」 holds these, 「지식」 the rest — spec knowledge-types 「지식 목록의 탭은…」)
export const isKit = isTemplate

// the lanes as people read them, by process: 「<프로세스> 연구 · 구축 PM」 when the process's name came (the item's screen), else the roles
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

// the list's badge for an item: {kind: 'template' | 'lane', text, title} | null
export function templateBadge(f) {
  const lanes = Array.isArray(f?.lanes) ? f.lanes : []
  if (isTemplate(f)) return { kind: 'template', text: '업무 키트', title: lanes.length ? `업무 키트 · 프로세스 레인도 업무 키트로 읽어요 — ${laneNames(lanes)}` : '업무 키트 · 이 키트로 일을 시작할 수 있어요' }
  if (lanes.length && (f?.kind || 'managed') === 'managed') return { kind: 'lane', text: '레인 키트', title: `프로세스 레인이 업무 키트로 읽어요 — ${laneNames(lanes)} · 아직 업무 키트로 바꾸기 전이에요` }
  return null
}

// ---------- a kit's composition (spec knowledge-types 「업무 키트는 구성을 나눠 보여 주고, 그 키트로 일을 시작한다」) ----------
// The agent assets by where they are (server lib/folders/kit-places.json types): 에이전트 (.claude/agents) · 스킬 (a SKILL.md in the kit) ·
// 지침 (CLAUDE.md · AGENTS.md · commands · rules · prompts); what else is in it is 참고 지식 (its other files).
const GROUP_OF = { agent: 'agents', skill: 'skills', instructions: 'guides', command: 'guides', rules: 'guides', prompt: 'guides' }
export const KIT_GROUPS = [['agents', '에이전트'], ['skills', '스킬'], ['guides', '지침']]
export const kitGroupOf = (type) => GROUP_OF[type] || null
// the list row's line from the kit index's counts by type ({agent: 1, skill: 2, instructions: 1, …}) → ['에이전트 1', '스킬 2', '지침 1'] —
// a group of none left out; [] when it has none (a kit of forms only — the row says 「참고 지식 · 파일 N개」 instead)
export function kitLineParts(counts) {
  const by = { agents: 0, skills: 0, guides: 0 }
  for (const [t, n] of Object.entries(counts || {})) { const g = GROUP_OF[t]; if (g) by[g] += Number(n) || 0 }
  return KIT_GROUPS.filter(([g]) => by[g] > 0).map(([g, w]) => `${w} ${by[g]}`)
}
