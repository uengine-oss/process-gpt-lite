// 업무 원장 — 저장한 시트를 지금 기록과 맞추기(design.md R4 · R5). DB 를 모른다.
//   base  연 때의 값(이벤트를 baseSeq 까지 접은 것)   sent  저장한 시트의 값   now  지금 값
//   시트에서 고친 칸 = sent 가 base 와 다른 칸. 그 뒤 기록에서도 바뀌었으면(now ≠ base 이고 now ≠ sent) 겹침 — 어느 쪽도 버리지 않는다.
import { same } from './fold.js'

// rows: [{id: string|null, vals}] · given: the ids the file was made with · editable(id) → may this person change it?
// → {edits: [{id, vals}], conflicts: [{id, vals, base}], adds: [{vals}], removes: [id], removeConflicts: [id], refused: [{id, why}], cells}
export function threeWay({ fields, rows, given, base, now, baseSeq, editable = () => true }) {
  const out = { edits: [], conflicts: [], adds: [], removes: [], removeConflicts: [], refused: [] }
  const seen = new Set()
  // a copied row carries the id of the one it was copied from: the one nearest to what was there is the row, the others are new
  const byId = new Map()
  for (const r of rows) if (r.id) byId.set(r.id, [...(byId.get(r.id) || []), r])
  const copies = new Set()
  for (const [id, list] of byId) {
    if (list.length < 2) continue
    const b = base.get(id)?.vals || {}
    const far = (r) => fields.filter((f) => !same(r.vals[f] ?? '', b[f] ?? '')).length
    const keep = [...list].sort((x, y) => far(x) - far(y))[0]
    for (const r of list) if (r !== keep) copies.add(r)
  }
  const blank = (v) => v === '' || v === undefined || v === null || v === false
  for (const r of rows) {
    if (!r.id || copies.has(r)) { if (fields.some((f) => !blank(r.vals[f]))) out.adds.push({ vals: Object.fromEntries(fields.filter((f) => !blank(r.vals[f])).map((f) => [f, r.vals[f]])) }); continue }
    const n = now.get(r.id)
    if (!n) { out.refused.push({ id: r.id, why: 'unknown' }); seen.add(r.id); continue }
    seen.add(r.id)
    const b = base.get(r.id)?.vals || {}
    const edit = {}, clash = {}, clashBase = {}
    for (const f of fields) {
      if (!(f in r.vals)) continue
      const s = r.vals[f] ?? '', was = b[f] ?? '', is = n.vals[f] ?? '', m = n.meta?.[f]
      if (same(s, was) || same(s, is)) continue
      if (blank(s) && blank(was)) continue
      if (m?.erased && m.seq > baseSeq) continue // erased since: the old value in the file does not bring it back
      if (same(is, was)) edit[f] = s
      else { clash[f] = s; clashBase[f] = was }
    }
    if (!Object.keys(edit).length && !Object.keys(clash).length) continue
    if (!editable(r.id)) { out.refused.push({ id: r.id, why: 'permission' }); continue }
    if (!n.active) { out.conflicts.push({ id: r.id, vals: { ...edit, ...clash }, base: Object.fromEntries(Object.keys({ ...edit, ...clash }).map((f) => [f, b[f] ?? ''])) }); continue }
    if (Object.keys(edit).length) out.edits.push({ id: r.id, vals: edit })
    if (Object.keys(clash).length) out.conflicts.push({ id: r.id, vals: clash, base: clashBase })
  }
  for (const id of given || []) {
    if (seen.has(id)) continue
    const n = now.get(id)
    if (!n?.active) continue
    if (!editable(id)) { out.refused.push({ id, why: 'permission' }); continue }
    // taken out of the sheet while the record went on with it: a person looks first
    const moved = Object.entries(n.meta || {}).some(([f, m]) => fields.includes(f) && m.seq > baseSeq && !same(n.vals[f] ?? '', base.get(id)?.vals?.[f] ?? ''))
    ;(moved ? out.removeConflicts : out.removes).push(id)
  }
  const cells = (list) => list.reduce((a, x) => a + Object.keys(x.vals).length, 0)
  out.applied = cells(out.edits) + cells(out.adds) + out.removes.length
  out.waiting = cells(out.conflicts) + out.removeConflicts.length
  return out
}

// ---------- look-alikes ----------
// Two names spelled nearly the same are shown to a person as candidates — never joined by code. Letters in pairs, nothing about meaning.
const letters = (s) => String(s ?? '').normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu, '')
const pairs = (s) => { const t = letters(s); if (t.length < 2) return t ? [t] : []; return Array.from({ length: t.length - 1 }, (_, i) => t.slice(i, i + 2)) }
export function likeness(a, b) {
  const x = letters(a), y = letters(b)
  if (!x || !y) return 0
  if (x === y) return 1
  const A = pairs(a), B = [...pairs(b)]
  let hit = 0
  for (const p of A) { const i = B.indexOf(p); if (i >= 0) { hit++; B.splice(i, 1) } }
  const dice = (2 * hit) / (A.length + pairs(b).length)
  return x.length >= 3 && y.length >= 3 && (x.includes(y) || y.includes(x)) ? Math.max(dice, 0.7) : dice
}
export const LIKE = 0.6
export function lookAlikes(name, others, { min = LIKE, max = 3 } = {}) {
  return others.map((o) => ({ id: o.id, p: likeness(name, o.name) })).filter((x) => x.p >= min).sort((a, b) => b.p - a.p || (a.id < b.id ? -1 : 1)).slice(0, max).map((x) => x.id)
}
