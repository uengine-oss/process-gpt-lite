// Candidates for a judgment that picks a knowledge (shared folder) the words name — change folders-to-knowledge (the user's pick 2026-12-10:
// 「판단을 바로 내리는 2곳은 모델 판정으로」). This only narrows the list the model reads by the person's own names; it does not read what
// the words mean (the judge does — lib/folders/work.js namedFolder, lib/panelApps/service.js pickFolder): a knowledge whose whole name or
// slug is in the words, or whose name shares a word with them (one starting with the other — 「자료를」 shares 「자료」), most shared first.
export const words = (s) => String(s || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').split(' ').filter((w) => w.length >= 2)
export function nameOverlap(text, folders, max = 12) {
  const said = words(text)
  const raw = String(text || '')
  const low = raw.toLowerCase()
  const scored = []
  for (const f of folders || []) {
    const full = (!!f.name && low.includes(String(f.name).toLowerCase())) || (!!f.slug && raw.includes(f.slug))
    const hit = words(f.name).filter((w) => said.some((s) => s === w || s.startsWith(w) || w.startsWith(s))).length
    if (full || hit) scored.push({ f, n: full ? 1000 + hit : hit })
  }
  return scored.sort((x, y) => y.n - x.n).slice(0, Math.max(1, Number(max) || 12)).map((x) => x.f)
}
const cap = (t, n) => String(t ?? '').replace(/\s+/g, ' ').trim().slice(0, n)
// a name or description in an option: the person's data — one line, no quotes that could close the option
export const fact = (t, n) => cap(String(t ?? '').replace(/[\u0000-\u001f「」"]/g, ' '), n)
export const optionOf = (f, i) => ({ key: `k${i + 1}`, label: `「${fact(f.name, 80)}」${f.description ? ` — ${fact(f.description, 120)}` : ''}` })
// the judge's answer → the picked candidate at `min` or above, or null (with what was picked, for the log)
export function pickOf(d, cands, min) {
  const [key, p] = Object.entries(d?.probabilities || {}).sort((x, y) => y[1] - x[1])[0] || ['none', 0]
  const i = /^k(\d+)$/.exec(key)?.[1]
  return { f: i && Number(p) >= min ? cands[Number(i) - 1] || null : null, key, p: Number(p) || 0 }
}
