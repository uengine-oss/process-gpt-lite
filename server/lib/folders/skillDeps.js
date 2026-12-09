// 다른 스킬을 부르는 스킬 (openspec/changes/folder-as-skill — the user, 2026-12-09: 「스킬내에 다른 스킬을 언급한 스킬인 경우 해당 스킬을
// 가져오도록 유도해야 하지 않을까?」). Whether a SKILL.md hands work to other skills is the MODEL's reading of it — no word list, no pattern
// over what a person wrote. It is given the SKILL.md and the names it might mean (the skills found beside it, the company's, the person's
// own — each with its description) and answers {calls: [{name, why}]}. What is plain structure is read as structure: a relative link to a
// sibling skill's SKILL.md (../x/SKILL.md). Each name is then looked up — beside it (registered together: checked at first), already there
// (company · mine: 「이미 있음」), or nowhere (「○○ 스킬이 필요해요」 — and the ways to bring it). A reading that fails never stops the
// registration: it says 「확인 못 함」 (state 'unknown').
import { config } from '../../config.js'
import { chatJson } from '../llm.js'
import { tokensFor } from '../judge.js'
import { nameKey as norm } from './skills.js'

const WAIT_MS = () => Number(process.env.PRO_SKILL_DEPS_TIMEOUT_MS || 20000)
// How often one person · one company may have it read (calls of the model a minute, on this app server): over it, 「확인 못 함」 and no call —
// registering never waits for it. (A person reads one skill at a time; a bundle of skills is a few calls.)
export const PER_PERSON = 20
export const PER_COMPANY = 200
const windows = new Map() // key → [call times in the last minute]
export function allow(keys, now = Date.now(), limits = [PER_PERSON, PER_COMPANY]) {
  const lists = keys.map((k) => (windows.get(k) || []).filter((t) => now - t < 60_000))
  if (lists.some((l, i) => l.length >= limits[i])) { keys.forEach((k, i) => windows.set(k, lists[i])); return false }
  keys.forEach((k, i) => windows.set(k, [...lists[i], now]))
  return true
}
const MD_MAX = 12000
const clip = (s, n) => { const t = String(s ?? '').replace(/\s+/g, ' ').trim(); return t.length > n ? `${t.slice(0, n - 1)}…` : t }

// a link to a sibling skill's SKILL.md (../<name>/SKILL.md — a path, structure) → its folder's names
export function linkedSkills(md) {
  const out = new Set()
  for (const m of String(md || '').matchAll(/\.\.\/([^/\s)\]"'`<>]+)\/skill\.md/gi)) out.add(decodeURIComponentSafe(m[1]))
  return [...out]
}
const decodeURIComponentSafe = (s) => { try { return decodeURIComponent(s) } catch { return s } }

export const SYSTEM = [
  'You read one agent skill (its SKILL.md) and decide which OTHER skills it calls on — where its procedure tells the agent to use, run, invoke or hand a step to another skill (by its name, as /name, or by a link to that skill).',
  'Not a call: the skill itself; a skill only compared to or mentioned as similar or as an alternative; a tool, connector, MCP server, program, script, file or website; a word that merely looks like a skill name.',
  'Skill names may be English or Korean, with - or _ or spaces. When the called skill is in the list, give its name exactly as listed; when it is not in the list, give the name as the SKILL.md writes it.',
  'Answer JSON only: {"calls":[{"name":"<skill name>","why":"<the short phrase of the SKILL.md that calls it, as written>"}]} — {"calls":[]} when it calls none.',
].join('\n')

// the model's reading → {calls: [{name, why}], model, ms}. ask: the model call (tests and the evaluation give their own)
export async function askModel({ md, self, candidates = [] }, { ask = null, model = '' } = {}) {
  const m = model || config.llm.fastModel
  const list = candidates.filter((c) => c?.name && norm(c.name) !== norm(self)).slice(0, 200)
    .map((c) => `- ${c.name}${c.description ? ` — ${clip(c.description, 140)}` : ''}`).join('\n') || '(none)'
  const user = `This skill: ${self || '(unnamed)'}\n\nSkills that exist (name — description):\n${list}\n\nSKILL.md:\n${String(md || '').slice(0, MD_MAX)}`
  const t = Date.now()
  const j = ask ? await ask(SYSTEM, user, m)
    : await chatJson(SYSTEM, user, { model: m, temperature: 0, timeoutMs: WAIT_MS(), maxTokens: tokensFor(model), effort: 'low' })
  if (!j || typeof j !== 'object' || !Array.isArray(j.calls)) throw new Error('the model did not answer with calls')
  const calls = j.calls.filter((c) => c && typeof c.name === 'string' && c.name.trim()).slice(0, 20).map((c) => ({ name: clip(c.name, 64), why: clip(c.why, 200) }))
  return { calls, model: m, ms: Date.now() - t }
}

// each called name, where it is: 'here' (beside it — in the same folder · the same upload), 'have' (the company's or the person's own —
// where: 'company' | 'mine'), or 'missing'. Names are matched as a skill's folder names are (case, '-' '_' and spaces aside).
export function classify(calls, { self = '', here = [], have = [] } = {}) {
  const hereSet = new Map(here.filter(Boolean).map((n) => [norm(n), n]))
  const haveMap = new Map(have.filter((h) => h?.name).map((h) => [norm(h.name), h]))
  const seen = new Set([norm(self)])
  const out = []
  for (const c of calls) {
    const k = norm(c.name)
    if (!k || seen.has(k)) continue
    seen.add(k)
    if (hereSet.has(k)) out.push({ name: hereSet.get(k), why: c.why || '', state: 'here' })
    else if (haveMap.has(k)) out.push({ name: haveMap.get(k).name, why: c.why || '', state: 'have', where: haveMap.get(k).visibility === 'private' ? 'mine' : 'company' })
    else out.push({ name: c.name, why: c.why || '', state: 'missing' })
  }
  return out
}

// The calls of one SKILL.md, looked up: {state: 'ok' | 'unknown', calls: [{name, why, state, where?}], ms, model, error?}
// here: the names beside it · have: the skills this person can use ([{name, visibility, folder:{description}}] — skills.js listSkills)
// who: {user, tenant} — the call counts against their limits (allow); none (tests, the evaluation) — no limit
export async function depsOf({ md, self, here = [], have = [] }, { ask = null, who = null } = {}) {
  const candidates = [...here.map((n) => ({ name: n })), ...have.map((h) => ({ name: h.name, description: h.folder?.description || h.description || '' }))]
  const linked = linkedSkills(md).map((name) => ({ name, why: `../${name}/SKILL.md` }))
  if (who && !allow([`u:${who.tenant}:${who.user}`, `t:${who.tenant}`])) return { state: 'unknown', calls: classify(linked, { self, here, have }), error: 'limit' }
  try {
    const r = await askModel({ md, self, candidates }, { ask })
    return { state: 'ok', calls: classify([...linked, ...r.calls], { self, here, have }), ms: r.ms, model: r.model }
  } catch (e) {
    console.warn('[skill-deps]', e.message)
    // (what the structure says is still said)
    return { state: 'unknown', calls: classify(linked, { self, here, have }), error: clip(e.message, 160) }
  }
}
