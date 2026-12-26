// 회사 자료 — 이력에 적힌 열이 어느 열인가. 이력(log)은 그때의 DB 이름으로 남고, 열은 그 뒤에 이름이 바뀌거나 없어지거나 같은 이름으로 새로 생길 수 있다.
// 따로 맞춰 두는 표는 없다: 구조를 바꾼 기록(structure 의 전 · 후)과 지금의 구조로 그때그때 읽는다.
import { quoted } from './types.js'
import * as DB from './db.js'

const plain = (id) => String(id).startsWith('name:') // (a column nobody had described yet goes by its name)
// (pure) list: [{seq, was: [column], now: [column]}] in the order they were made · t: the table as it is now
//   column(name, seq) → the column that name was then, under the id it goes by today, or null when no record tells
//   here(id)          → that column as it is now, or null when it is gone
export function reader(list, t) {
  const now = t.columns.filter((c) => !c.system), by = (cols, name) => (cols || []).find((c) => c.name === name && !c.system)
  const here = (id) => now.find((c) => c.id === id) || null
  // described since: the same name in the nearest later record tells the id it was given
  const known = (c, from) => {
    if (!c || !plain(c.id)) return c
    for (const x of [...list.slice(from), { now }]) { const y = by(x.now, c.name); if (y && !plain(y.id)) return { ...c, id: y.id }; if (!y) return c }
    return c
  }
  return {
    here,
    column(name, seq) {
      let i = -1
      list.forEach((x, k) => { if (Number(x.seq) < Number(seq)) i = k })
      for (const [cols, from] of [[list[i]?.now, i + 1], [list[i]?.was, i], [list[i + 1]?.was, i + 1], [now, list.length], ...list.map((x, k) => [x.now, k + 1]).reverse(), ...list.map((x, k) => [x.was, k]).reverse()]) { const c = by(cols, name); if (c) return known(c, Math.max(0, from)) }
      return null
    },
    known: (c, seq) => known(c, list.filter((x) => Number(x.seq) <= Number(seq)).length),
  }
}
export async function names(c, conn, t) {
  const { rows } = await c.query(`select seq::text as seq, was, now from ${quoted(DB.sysOf(conn))}.shapes($1)`, [t.id])
  return reader(rows, t)
}
