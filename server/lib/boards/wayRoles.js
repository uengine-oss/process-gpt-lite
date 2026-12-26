// 갈래마다 좁힌 역할 — 이 단계를 맡은 사람 가운데 누가 이 길을 고를 수 있나 (change process-board-case-flow, design.md D12). 정의가 갈래에 역할을 적으면
// (연결선의 속성 · 지도 길의 속성 roles: ['영업 팀장']) 맡은 사람 가운데 그 역할을 가진 사람만 그 길을 고른다. 적지 않으면 맡은 사람 모두다. 맡지 않은
// 사람에게 넓히지 않는다. 볼 때와 낼 때 같은 셈을 하고(engine.js submitTodo — 403), 만들어 둔 화면(pro_step_ui)에는 넣지 않는다: 담당과 역할은 바뀐다.
import { config } from '../../config.js'
import { q } from '../supa.js'
import { L } from '../lang.js'
import { roleKey, roleMap } from '../team.js'
import { people } from '../people.js'
import { explainMay, holds, holdersIn } from './permits.js'

const T = () => config.tenantId
const UUID = /^[0-9a-f-]{36}$/i

// who holds each role in this case: whoever the case chose for it at its start (bpm_proc_inst.role_bindings), else the company's assignment
// → Map roleKey(role) → [user id | address]
export async function roleHolders(todo, roles) {
  const want = [...new Set(roles.map(roleKey))]
  if (!want.length) return new Map()
  const [i] = await q('select role_bindings, proc_def_id from bpm_proc_inst where proc_inst_id=$1 and tenant_id=$2', [todo.proc_inst_id, T()])
  const given = typeof i?.role_bindings === 'string' ? JSON.parse(i.role_bindings || '[]') : i?.role_bindings
  const chosen = new Map((Array.isArray(given) ? given : []).map((b) => [roleKey(b?.name), [].concat(b?.endpoint || []).map(String).filter(Boolean)]))
  const company = want.some((r) => !chosen.get(r)?.length) ? await roleMap(todo.proc_def_id || i?.proc_def_id || '*') : {}
  return new Map(want.map((r) => [r, chosen.get(r)?.length ? chosen.get(r) : company[r] ? [String(company[r])] : []]))
}
const isOne = (me, ids) => ids.some((x) => x === String(me?.id) || (!!me?.email && x === String(me.email)))
const idsOf = (way, held) => [...new Set((way.roles || []).flatMap((r) => held.get(roleKey(r)) || []))]
const needs = (way) => L(`이 단계를 맡은 사람 가운데 「${way.roles.join('」 · 「')}」만 고를 수 있어요.`, `Among the people of this step, only ${way.roles.join(' · ')} can choose this.`)

// the ways this person may not take (roles only — whose step it is, is another question: permits.js decide) → Set of events
export async function closedWays(me, todo, ways = []) {
  const named = ways.filter((w) => w.roles?.length)
  if (!named.length) return new Set()
  const held = await roleHolders(todo, named.flatMap((w) => w.roles))
  return new Set(named.filter((w) => !isOne(me, idsOf(w, held))).map((w) => w.event))
}
// a hand-in: the way taken (null: none was named) must be one this person may take
export async function assertWay(me, todo, ways, way) {
  const closed = await closedWays(me, todo, ways)
  if (!closed.size) return
  if (way ? closed.has(way.event) : true) throw Object.assign(new Error(way ? needs(way) : L('어느 길로 갈지 골라 주세요.', 'Choose which way to go.')), way ? { status: 403, code: 'not_allowed' } : { status: 400, code: 'decision' })
}

// the user ids of a work item's holder keys (ids, and older rows' e-mail addresses)
export async function personIds(keys) {
  const mail = keys.filter((x) => x.includes('@'))
  return [...new Set([...keys.filter((x) => UUID.test(x)), ...(mail.length ? (await q('select id::text as id from users where tenant_id=$1 and email = any($2) and not coalesce(is_agent,false)', [T(), mail]).catch(() => [])).map((u) => u.id) : [])])]
}
const named = async (keys) => {
  const ids = await personIds(keys)
  const m = await people(ids).catch(() => new Map())
  return ids.map((id) => ({ id, name: m.get(id)?.name || '' })).filter((x) => x.name)
}
// the people a work item is with (its agents left out)
export async function holdersOf(todo) {
  const keys = holdersIn(todo?.user_id)
  const agents = new Set((keys.length ? await q('select id::text as id from users where tenant_id=$1 and is_agent and id::text = any($2)', [T(), keys]) : []).map((u) => u.id))
  return named(keys.filter((x) => !agents.has(x)))
}
// the company's administrators (people, in the team)
export const adminsOf = async () => named((await q(`select u.id::text as id from users u join pro_team_members m on m.user_id=u.id and m.tenant_id=u.tenant_id
                          where u.tenant_id=$1 and u.is_admin and not coalesce(u.is_agent,false) order by u.username`, [T()]).catch(() => [])).map((u) => u.id))

// What a screen says of the decision and of each way narrowed to a role, for this person → {may: {decide, 'way:<event>': …}, closed: Map event → why}
// holder: this person has the step and it is their turn
export async function mayDecide(me, todo, { ways = [], role = '', holder = holds(me, todo), holders = null, admins = null } = {}) {
  const who = holders || await holdersOf(todo), admin = admins || await adminsOf()
  const decide = explainMay('decide', { holder }, { people: { holder: who, admin }, role, me })
  const may = { decide }, closed = new Map()
  const some = ways.filter((w) => w.roles?.length)
  const held = some.length ? await roleHolders(todo, some.flatMap((w) => w.roles)) : new Map()
  for (const w of some) {
    const ids = new Set((await named(idsOf(w, held))).map((p) => p.id))
    const able = who.filter((p) => ids.has(p.id))
    const ok = holder && isOne(me, idsOf(w, held))
    may[`way:${w.event}`] = { ...explainMay('decide', { holder: ok }, { people: { holder: able, admin }, role: w.roles.join(' · '), me }), label: w.label, roles: w.roles, ...(ok ? {} : { why: able.length ? needs(w) : L(`이 단계를 맡은 사람 가운데 「${w.roles.join('」 · 「')}」 역할이 있는 사람이 아직 없어요.`, `Nobody who has this step holds the role ${w.roles.join(' · ')} yet.`) }) }
  }
  for (const w of ways) { const m = may[`way:${w.event}`] || decide; if (!m.ok) closed.set(w.event, m.why) }
  return { may, closed }
}
// the same as the buttons of a screen: [{surfaceId, componentId, action, why}] — action: the row of `may` it is about
export function lockedOf(surfaces, { may, closed }) {
  return surfaces.filter(Boolean).flatMap(({ createSurface: s }) => s.components.filter((c) => c.component === 'Button' && closed.has(c.action?.event?.name))
    .map((c) => { const e = c.action.event.name; return { surfaceId: s.surfaceId, componentId: c.id, action: may[`way:${e}`] ? `way:${e}` : 'decide', why: closed.get(e) } }))
}
