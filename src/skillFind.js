// 스킬이 든 폴더 — the page's side (openspec/changes/folder-as-skill): the skills in what is about to go up (a dropped folder's plan, a ZIP
// opened in the page — src/skillZip.js), found the way the server finds them in a folder's main (server lib/folders/skillOffer.js): a file
// named SKILL.md is a skill, the files of its folder are its files, and its front matter's SHAPE says what it is called and whether an agent
// can use it — nothing reads what the text means. Which other skills it calls is the model's reading (server lib/folders/skillDeps.js).
// Plain functions: no page, no request (test/folderSkill.test.js).
import { splitFrontMatter } from './frontMatter.js'

// A skill's size: no limit of its own — one upload's limits (the folder upload rules' headMaxFiles · pushMaxBytes, server lib/folders/
// secrets.js skillLimits — openspec/changes/skill-size-no-limit). They come with the rules (compileRules(...).limits).
const READ_MAX = 64 * 1024

export const isSkillMd = (rel) => String(rel || '').split('/').pop().toLowerCase().replace(/[. ]+$/, '') === 'skill.md'
export const dirOf = (rel) => (String(rel).includes('/') ? String(rel).slice(0, String(rel).lastIndexOf('/')) : '')
const baseOf = (p) => String(p || '').split('/').filter(Boolean).pop() || ''
const clip = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t }
// a skill's name: letters, digits, '-' and '_' (a space becomes '-'), 64 at most
export function skillName(v) {
  const n = String(v ?? '').normalize('NFC').trim().replace(/\s+/g, '-').slice(0, 64)
  return /^[\p{L}\p{N}][\p{L}\p{N}_-]*$/u.test(n) ? n : null
}
// → {name, description, problem: 'no_front' | 'no_description' | 'bad_name' | null} (the server's frontOf) — the front matter read by the
// page's own reader (src/frontMatter.js — the file view's: `---` on the first line, a closing line, top-level keys)
export function frontOf(text, dirName = '') {
  const { meta } = splitFrontMatter(String(text ?? '').replace(/\r\n?/g, '\n'))
  if (!meta) return { name: skillName(dirName) || '', description: '', problem: 'no_front' }
  const get = (k) => String(meta.find(([key]) => key === k)?.[1] ?? '')
  const name = skillName(get('name')) || skillName(dirName) || ''
  const description = clip(get('description'), 300)
  return { name, description, problem: !description ? 'no_description' : !name ? 'bad_name' : null }
}
// keys of a front matter that make the skill run things by itself (hooks, tools approved without asking — server kit-places.json
// frontMatterRuns), as the server's badge reads them
const RUN_KEYS = ['hooks', 'allowed-tools', 'shell', 'mcpServers', 'lspServers', 'permissionMode']
const keyNorm = (k) => String(k).toLowerCase().replace(/[-_]/g, '')
export function frontRuns(text) {
  const m = /^---\n([\s\S]*?)\n---/.exec(String(text ?? '').replace(/^﻿/, '').replace(/\r\n?/g, '\n'))
  if (!m) return []
  const keys = new Set([...m[1].matchAll(/^[ \t-]*["']?([A-Za-z][\w-]*)["']?[ \t]*:/gm)].map((k) => keyNorm(k[1])))
  return RUN_KEYS.filter((k) => keys.has(keyNorm(k)))
}
const RUNS_EXT = new Set(['sh', 'bash', 'zsh', 'fish', 'py', 'rb', 'pl', 'php', 'js', 'mjs', 'cjs', 'ts', 'ps1', 'psm1', 'bat', 'cmd', 'command', 'vbs',
  'applescript', 'scpt', 'exe', 'dll', 'so', 'dylib', 'bin', 'jar', 'msi', 'app', 'apk', 'deb', 'rpm', 'pkg', 'dmg'])
// a script or a program (by its extension — the file's name only)
export const isScript = (rel) => { const b = baseOf(rel).toLowerCase(); const i = b.lastIndexOf('.'); return i > 0 && RUNS_EXT.has(b.slice(i + 1)) }

const textOf = async (file) => { try { return await file.slice(0, READ_MAX).text() } catch { return null } }

// The skills in a plan's files (src/folderDrop.js planOf → up: [{rel, path, size, file}] — `path` is where the file goes in the folder).
// → [{dir, path, name, description, problem, files, bytes, scripts, runs, md}] — dir in the folder's terms (what the server will see);
//   problem also 'too_big' (over one upload's limits — limits: the rules' limits; none given: not looked at)
export async function skillsIn(up, limits = null) {
  const list = (up || []).filter((u) => u?.path)
  const out = []
  for (const u of list.filter((x) => isSkillMd(x.path)).sort((a, b) => a.path.localeCompare(b.path))) {
    const dir = dirOf(u.path)
    const inside = list.filter((x) => (dir ? x.path.startsWith(`${dir}/`) : true))
    const md = await textOf(u.file)
    const front = frontOf(md, dir ? baseOf(dir) : '')
    const bytes = inside.reduce((a, x) => a + (Number(x.size) || 0), 0)
    const rel = (p) => (dir ? p.slice(dir.length + 1) : p)
    const over = !!limits && (inside.length > (Number(limits.headMaxFiles) || Infinity) || bytes > (Number(limits.pushMaxBytes) || Infinity))
    const problem = front.problem || (over ? 'too_big' : null)
    out.push({ dir, path: u.path, ...front, problem, files: inside.length, bytes, scripts: inside.map((x) => rel(x.path)).filter(isScript).slice(0, 20),
      runs: md ? frontRuns(md) : [], md: md || '' })
  }
  return out
}
// one skill's files, their paths inside it (SKILL.md at its top) — what goes to the server's 「스킬로 등록」 (foldersApi skillImport)
export function filesOf(up, dir) {
  return (up || []).filter((u) => (dir ? u.path.startsWith(`${dir}/`) : true)).map((u) => ({ ...u, path: dir ? u.path.slice(dir.length + 1) : u.path }))
}
// what the page says about a skill that cannot be registered as it is
export const PROBLEM = {
  no_front: 'SKILL.md 맨 위에 front matter(--- 로 둘러싼 name · description)가 없어요',
  no_description: 'front matter 에 description 이 없어요 — 에이전트가 언제 쓸지 알 수 없어요',
  bad_name: '스킬 이름으로 쓸 수 없는 이름이에요 — 다른 이름을 적어 주세요',
  too_big: '한 번에 올릴 수 있는 한도를 넘어 스킬로 등록할 수 없어요',
}
// one upload's limits as words — 「파일 20,000개 · 200 MB」 ({files, bytes} from the server's skill view, or the rules' limits)
export const limitWords = (l = {}) => `파일 ${(Number(l.files ?? l.headMaxFiles) || 20000).toLocaleString('en-US')}개 · ${Math.round((Number(l.bytes ?? l.pushMaxBytes) || 200 * 1024 * 1024) / 1048576)} MB`
// what the page says about one skill's problem — 'too_big' with the limits' numbers
export const problemText = (code, limits = null) => (code === 'too_big' ? `한 번에 올릴 수 있는 한도(${limitWords(limits || {})})를 넘어 스킬로 등록할 수 없어요` : PROBLEM[code] || code)
