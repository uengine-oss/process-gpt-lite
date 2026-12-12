// 지식 · 스킬 · 업무 키트 — 파일 구조로 유형을 정한다 (openspec/changes/knowledge-types — 스펙 knowledge-types 「새 지식을 등록하면 파일 구조로
// 유형을 정한다」, design 결정 2 · 3). The page judges what it previews itself — a folder dropped on the list or on 「새 지식」, a computer's
// folder the desktop app looked at (「내 PC 폴더 올리기」 · the chat's 「폴더를 올릴까요?」) — with the same data as the server (server/lib/
// folders/knowledge-types.json, sent as GET /api/folders/upload-rules → types) and the same answer as the server's typeOf (server/lib/folders/
// knowledgeType.js — server/test/knowledgeTypeSame.test.js, KT-U-02). Only the files' names and places are read, never what a file says.
// Plain functions, nothing of the page: the server's test imports this file.

// ---------- a path against a glob (server lib/folders/kit.js matchGlob, the same reading) ----------
// '/'-separated; '**' = zero or more whole folders; in any other part '*' = any run of characters but '/'; a glob starts at the top. A
// path's names are read in any case and without the dots and spaces Windows drops from a name's end — `.Claude/Skills/x/skill.md` is
// .claude/skills/x/SKILL.md on a Mac and on Windows, as the CLIs find it.
const segRe = new Map()
function segment(pat, s) {
  if (!pat.includes('*')) return pat === s
  let re = segRe.get(pat)
  if (!re) {
    re = new RegExp(`^${pat.split('*').map((x) => x.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('[^/]*')}$`)
    segRe.set(pat, re)
  }
  return re.test(s)
}
export function matchGlob(pattern, rel) {
  const p = String(pattern).toLowerCase().split('/').filter(Boolean)
  const s = String(rel).split('/').filter(Boolean).map((n) => n.toLowerCase().replace(/[. ]+$/, ''))
  const go = (i, j) => {
    if (i === p.length) return j === s.length
    if (p[i] === '**') {
      for (let k = j; k <= s.length; k++) if (go(i + 1, k)) return true
      return false
    }
    return j < s.length && segment(p[i], s[j]) && go(i + 1, j + 1)
  }
  return go(0, 0)
}
// a skill's own file, wherever it is: SKILL.md in any case, without the dots and spaces at its name's end
// (a SKILL.md's name in any case, without the dots and spaces Windows drops — the one reading, src/skillFind.js)
import { isSkillMd } from './skillFind.js'
export { isSkillMd }

// ---------- the judgment ----------
// A kit signal's group: a SKILL.md → 'skills'; otherwise the second name of the glob it matched ('.claude/agents/*.md' → 'agents',
// '.claude/commands/**/*.md' → 'commands'). Each path counts once (the first glob it matches).
const groupOf = (glob, rel) => (isSkillMd(rel) ? 'skills' : String(glob).split('/')[1]?.toLowerCase() || 'other')

// paths: ['a/b.md', …] or [{path} | {rel}, …] — the item's top is ''. types: the rules ({order, kit, skill} — upload-rules' types); without
// them nothing is judged (a knowledge). → {type: 'kit'|'skill'|'knowledge', signals: {agents, skills, commands}, skillMd: the top SKILL.md's
// path as it is spelt (the first by name when there are two spellings) | null}
export function typeOf(paths, types) {
  const rules = types && typeof types === 'object' ? types : {}
  const signals = { agents: 0, skills: 0, commands: 0 }
  const tops = []
  for (const x of paths || []) {
    const rel = typeof x === 'string' ? x : x?.path ?? x?.rel
    if (!rel) continue
    const glob = (rules.kit || []).find((g) => matchGlob(g, rel))
    if (glob) { const g = groupOf(glob, rel); signals[g] = (signals[g] || 0) + 1 }
    if ((rules.skill || []).some((g) => matchGlob(g, rel))) tops.push(rel)
  }
  const skillMd = tops.sort()[0] || null
  const kit = Object.values(signals).some((n) => n > 0)
  const type = (rules.order || ['kit', 'skill', 'knowledge']).find((t) => (t === 'kit' ? kit : t === 'skill' ? !!skillMd : true)) || 'knowledge'
  return { type, signals, skillMd }
}

// a judgment's kit signals as they are said — 「에이전트 N · 스킬 N · 명령 N」, a group of none left out → ['에이전트 1', '스킬 2']
const SIGNAL_WORD = [['agents', '에이전트'], ['skills', '스킬'], ['commands', '명령']]
export const signalParts = (signals) => SIGNAL_WORD.filter(([k]) => Number(signals?.[k]) > 0).map(([k, w]) => `${w} ${Number(signals[k])}`)

// ---------- a type as the screens show it ----------
// one icon per type, the same on every screen that tells the types apart — 유형 고르기 (TypePick), 새 프로젝트의 「작업할 지식」
// (FolderAttach — openspec/changes/project-start-pick-types). Its colour is the screen's (.kt-<type>).
export const TYPE_ICON = { knowledge: 'folder', skill: 'agent', kit: 'branch' }

// a skill's audience as the lists say it (openspec/changes/knowledge-types 결정 14): 전사 공유 · 「구성원 공개」 (a knowledge whose type became a
// skill — its members' runs use it) · 내 스킬 (mine, private) · 「비공개 — 작성자만 실행」 (an item I am a member of, kept private). One table for
// the 「스킬」 tab (FolderList) and 새 프로젝트's 「작업할 지식」 (src/projectPick.js). k: a row of GET /folders/skills ({audience, visibility, mine}).
export const audienceOf = (k) => k?.audience || (k?.visibility === 'tenant' ? 'tenant' : 'private')
export const audienceWord = (k) => ({ tenant: '전사 공유', members: '구성원 공개' })[audienceOf(k)] || (k?.mine ? '내 스킬' : '비공개 — 작성자만 실행')
