// 새 프로젝트의 「작업할 지식」 — 지식 · 스킬 · 업무 키트를 한 목록에서 고른다 (openspec/changes/project-start-pick-types, 스펙 knowledge-types
// 「새 프로젝트의 「작업할 지식」에서 지식 · 스킬 · 업무 키트를 고른다」). The three types are one item each (openspec/changes/knowledge-types):
// the knowledge list (GET /folders — knowledge and work kits) and the skills list (GET /folders/skills — what the 「스킬」 tab shows) become
// one list of rows, each with its type, and the type pick 「전체 · 지식 · 스킬 · 업무 키트」 narrows it. Who sees a row is who may start a
// project in it now (the server's TF.projectFolder: a role that may make a variation — and for a skill, one who may use it: SK.runAccess).
// Plain functions, nothing of the page: the server's tests import this file.
import { isKit } from './components/folders/templateMark.js'
import { TYPE_ICON } from './knowledgeType.js'

// a project works on its own variation of the item: a role that may make one (a viewer only reads)
export const CAN_VARY = ['owner', 'editor', 'runner']
// the type pick, in the list's tab order (지식 · 스킬 · 업무 키트 — the most general first)
export const PICK_TYPES = [{ v: 'all', label: '전체' }, { v: 'knowledge', label: '지식' }, { v: 'skill', label: '스킬' }, { v: 'kit', label: '업무 키트' }]
const ORDER = { knowledge: 0, skill: 1, kit: 2 }

// a skill of the skills list this person may start a project in: their own, one shared with the company, or one whose item they are a member
// of with the run role or more — a 「구성원 공개」 skill, or one that was a knowledge item (it is attached as before: S.fromKnowledge)
export function skillMayWork(k) {
  if (!k?.name) return false
  if (k.mine || k.visibility === 'tenant') return true
  return !!k.member && CAN_VARY.includes(k.role) && (k.audience === 'members' || !!k.fromKnowledge)
}

// folders: GET /folders · skills: GET /folders/skills (null: not asked — a chat's 「지식 붙이기」) · roles: who sees a knowledge row (null: anyone
// who has it in the list) → [{key, type: 'knowledge'|'skill'|'kit', icon, name, id, slug, role, linked, skillName, audience, mine, folder}]
export function pickRows(folders, skills, { roles = CAN_VARY } = {}) {
  const out = []
  for (const f of folders || []) {
    if (!f?.id || (roles && !roles.includes(f.role))) continue
    const type = isKit(f) ? 'kit' : 'knowledge'
    const linked = f.kind === 'linked'
    out.push({ key: `f:${f.id}`, type, icon: linked ? 'link' : TYPE_ICON[type], name: f.name, id: f.id, slug: f.slug, role: f.role, linked, folder: f })
  }
  for (const k of skills || []) {
    if (!skillMayWork(k)) continue
    // (an installed skill no one opened yet has no item: it is made when it is picked — POST /folders/skills/:name/open)
    out.push({ key: `s:${k.name}`, type: 'skill', icon: TYPE_ICON.skill, name: k.name, id: null, slug: k.folder?.slug || null, skillName: k.name,
      audience: k.audience || (k.visibility === 'tenant' ? 'tenant' : 'private'), mine: !!k.mine })
  }
  // (stable: within a type, each list's own order — the knowledge list's latest first, the skills list's mine first)
  return out.map((r, i) => [r, i]).sort((a, b) => (ORDER[a[0].type] - ORDER[b[0].type]) || (a[1] - b[1])).map(([r]) => r)
}

// the rows of one type ('all' — every row)
export const rowsOfType = (rows, type) => (type && type !== 'all' ? (rows || []).filter((r) => r.type === type) : rows || [])

// how many rows of each type — the pick says which ones have none
export function typeCounts(rows) {
  const n = { all: 0, knowledge: 0, skill: 0, kit: 0 }
  for (const r of rows || []) { n.all++; n[r.type] = (n[r.type] || 0) + 1 }
  return n
}

// what the chip says after the item: a new knowledge · a kit's own workspace · a skill · a knowledge
export function chipWord(chosen) {
  if (!chosen) return ''
  if (chosen.newName) return '· 새 지식'
  if (chosen.type === 'kit' || chosen.template) return '· 업무 키트로 시작'
  if (chosen.type === 'skill') return '· 이 스킬로 작업'
  return '· 이 지식에서 작업'
}

// a skill row's audience as the 「스킬」 tab says it (FolderList audienceWord)
export const audienceWord = (r) => ({ tenant: '전사 공유', members: '구성원 공개' })[r?.audience] || (r?.mine ? '내 스킬' : '비공개')
