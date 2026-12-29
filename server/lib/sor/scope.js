// 회사 자료 — 묻는 범위(change data-ask-anywhere, design D1). 범위와 사람은 서버가 정한다. 모델이 낸 값으로 정하지 않는다.
//   모두 · 프로세스(프로젝트로 거른 보드면 그 프로젝트의 건) · 프로젝트(그 방의 사람인지 확인한다) · 건(버린 건도 그 건의 화면에서는 된다)
//   여럿이 보는 방: 방의 모두가 볼 수 있는 건 · 테이블 · 민감한 열만 쓴다. 물은 사람이 관리자여도 같다
import { config } from '../../config.js'
import { pool, q } from '../supa.js'
import { L } from './say.js'
import * as AC from './access.js'
import * as O from './origin.js'
import { err } from './types.js'

const T = () => config.tenantId
export const KINDS = ['all', 'process', 'project', 'case']
const none = () => err(404, L('묻는 곳을 찾지 못했어요. 볼 수 없거나 없는 곳이에요.', "The place asked about can't be found, or you can't see it."), 'not_found')

// what a screen may send → {kind, id?, project?}
export function clean(x) {
  if (!x || typeof x !== 'object' || x.kind === undefined || x.kind === 'all') return { kind: 'all' }
  if (!KINDS.includes(x.kind) || typeof x.id !== 'string' || !x.id || x.id.length > 300) throw none()
  return { kind: x.kind, id: x.id, ...(x.kind === 'process' && typeof x.project === 'string' && x.project ? { project: x.project } : {}) }
}

// what is common to several people, as one person who may see only that (their own rows by hand are nobody else's)
export const common = (me, list) => {
  const all = (f) => list.reduce((a, w) => (a === null ? new Set(f(w)) : new Set([...a].filter((x) => new Set(f(w)).has(x)))), null) || new Set()
  return { id: me.id, name: me.name, admin: list.every((w) => w.admin), member: list.every((w) => w.member), roles: all((w) => w.roles), cases: [...all((w) => w.cases)].filter((x) => !String(x).startsWith('hand:')), defs: all((w) => w.defs) }
}

// room: the people who will see the answer (their ids), when it is said where others read it
//   → {kind, id, name, said: what is kept of it, procs: null | [process ids], cases: null | [ids], gone, w: the asker, rw: what the room may see (or the asker), room: null | [ids], more: the asker may see more than the room}
export async function resolve(user, given, { room = null, w = null } = {}) {
  const at = clean(given), me = w || await AC.who(user), out = { kind: at.kind, id: at.id || null, name: '', said: at, procs: null, cases: null, gone: false, w: me, rw: me, room: null, more: false }
  if (!me.member) throw AC.denied()
  const cat = await O.catalog(user, { w: me, need: '@map/ @def/' }), low = (x) => String(x).toLowerCase()
  if (at.kind === 'process') {
    const p = cat.procs.find((x) => low(x.id) === low(at.id) || low(x.key) === low(at.id))
    if (!p) throw none()
    Object.assign(out, { id: p.id, name: p.name, procs: [p.id], said: { ...at, id: p.id } })
  }
  if (at.kind === 'project' || at.project) {
    const P = await import('../boards/projects.js'), t = await P.projectOf(user, at.project || at.id).catch((e) => { throw e.status === 404 ? none() : e })
    const insts = await P.instancesOf(t.id), maps = insts.length ? await q('select id::text as id from pro_po_cases where tenant_id=$1 and instances && $2::text[]', [T(), insts]) : []
    out.cases = [...insts, ...maps.map((r) => r.id)]
    out.name = out.name ? `${out.name} · ${t.title}` : t.title
  }
  const c = await pool.connect()
  try {
    if (at.kind === 'case') {
      const [m] = (await c.query('select id::text as id, bundle from pro_po_cases where tenant_id=$1 and (id::text=$2 or $2 = any(instances)) limit 1', [T(), at.id])).rows
      const [r] = await O.casesOf(c, user, cat.procs, { gone: true, only: [m?.id || at.id], limit: 1 })
      if (!r) throw none()
      Object.assign(out, { id: r.id, name: r.name || L('(이름 없음)', '(no name)'), inst: r.inst, procs: [r.process], cases: [r.id], gone: true, said: { kind: 'case', id: r.id } })
    }
    const others = [...new Set((room || []).map(String))].filter((x) => low(x) !== low(user.id))
    if (others.length) {
      const rows = (await c.query('select id::text as id, max(email) as email from users where id::text = any($1) group by id', [others])).rows, by = new Map(rows.map((r) => [low(r.id), r]))
      const procs = out.procs ? cat.procs.filter((p) => out.procs.includes(p.id)) : cat.procs, mine = (await O.casesOf(c, user, procs, { gone: out.gone, only: out.cases })).map((r) => r.id)
      let left = mine
      const ws = [me]
      // (somebody who is not of the company sees nothing of it: then neither does the room)
      for (const id of others) {
        const u = { id, email: by.get(low(id))?.email || null, name: '' }
        ws.push(await AC.who(u))
        if (left.length) left = (await O.casesOf(c, u, procs, { gone: out.gone, only: left })).map((r) => r.id)
      }
      Object.assign(out, { room: left, rw: common(me, ws), more: left.length < mine.length, people: others.length + 1 })
    }
  } finally { c.release() }
  return out
}
// as a count is told it (stats.js run)
export const forRun = (s) => (s.kind === 'all' && !s.room ? null : { procs: s.procs, cases: s.cases, room: s.room, gone: s.gone })
// what stands beside an answer
export const words = (s) => (s.kind === 'process' ? L(`「${s.name}」의 건에서 찾았어요.`, `Looked in the cases of "${s.name}".`) : s.kind === 'project' ? L(`프로젝트 「${s.name}」의 건에서 찾았어요.`, `Looked in the cases of the project "${s.name}".`) : s.kind === 'case' ? L(`「${s.name}」 건에서 찾았어요.`, `Looked in the case "${s.name}".`) : null)
