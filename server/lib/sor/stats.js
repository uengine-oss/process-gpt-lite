// 회사 자료 — 통계 돌리기(change data-grows-from-questions, design D1 · D14). 물음(ask.js) · 말로 하기(talk.js) · 저장한 통계(saved.js)가 모두 run() 하나를 지난다:
//   계획을 검사하고(query.js) → 다 찼는지 견주고(coverage.js) → 읽기 전용 · 시간과 행 수의 상한 안에서 세고 → 사람이 읽을 이름과 말을 붙인다.
// 숫자와 그 말(몇 건으로 셌나 · 어디서 찾았나 · 어떻게 계산했나)은 모두 여기서 만든다. 모델은 계획만 낸다.
import { config } from '../../config.js'
import { q } from '../supa.js'
import { namesOf } from '../people.js'
import { L } from './say.js'
import * as DB from './db.js'
import * as AC from './access.js'
import * as Q from './query.js'
import * as O from './origin.js'
import * as C from './coverage.js'
import * as TURNS from './turns.js'
import * as OR from './originals.js'
import { read, tableOf, at as tableAt } from './catalog.js'
import { err, isNumeric, quoted } from './types.js'
import { pick } from './rows.js'
import { nudge } from './outbox.js'

const T = () => config.tenantId
export const SOON = { ms: 5000, each: 500 }
const plainOf = (s) => (s.includes('.') ? s.replace(/\.?0+$/, '') : s)
// exact: the database's own decimals, as whole numbers of the smallest place
const whole = (x, places) => { const [i, d = ''] = String(x).replace('-', '').split('.'), v = BigInt(i + d.padEnd(places, '0')); return String(x).startsWith('-') ? -v : v }
const text = (n, places) => { const s = String(n < 0n ? -n : n).padStart(places + 1, '0'); return `${n < 0n ? '-' : ''}${places ? `${s.slice(0, -places)}.${s.slice(-places)}` : s}` }
const placesOf = (list) => Math.max(0, ...list.map((x) => (String(x).split('.')[1] || '').length))
const addUp = (list) => { const p = placesOf(list); return plainOf(text(list.reduce((a, x) => a + whole(x, p), 0n), p)) }
// a sum over how many → rounded away from zero at the half, as the database does it
export function divide(sum, n, places) {
  const p = Math.max(placesOf([sum]), places), by = BigInt(n) * 10n ** BigInt(p - places), v = whole(sum, p), a = v < 0n ? -v : v, r = (a * 2n + by) / (by * 2n)
  return text(v < 0n ? -r : r, places)
}

// the step a value is written in, to be said beside it
const stepAt = (cat, x) => { const f = x.column?.field, s = f && cat.procs?.find((p) => p.id === f.proc)?.steps.find((y) => y.id === f.step); return s ? { step: s.name } : {} }
const away = (e) => e.code === '57014' || (!e.status && (/^(ECONN|ENOTFOUND|EHOST|ENET|ETIMEDOUT|EAI_|EPIPE|08|28|53|57P|3D)/.test(String(e.code)) || !e.code))
const slow = () => err(422, L('자료가 많아서 5초 안에 다 세지 못했어요. 기간이나 조건을 좁혀 주세요.', 'There is too much to count in five seconds. Narrow the period or the filters.'), 'slow')
export const unreached = (conn) => err(503, conn?.kind === 'outside' ? L(`지금은 「${conn.name}」에 연결되지 않아 답하지 못해요. 잠시 뒤에 다시 물어봐 주세요.`, `"${conn.name}" can't be reached right now, so this can't be answered. Try again shortly.`) : L('지금은 회사 자료에 연결되지 않아 답하지 못해요. 잠시 뒤에 다시 물어봐 주세요.', "The company's data can't be reached right now, so this can't be answered. Try again shortly."), 'unreached')
const reaching = (conn, p) => p.catch((e) => { if (e.code === '57014') throw slow(); if (away(e)) { console.warn('[company data] not reached', conn?.id, e.code || e.message); throw unreached(conn) } throw e })

// one read of the originals in its turn, for the ones beside this file
export const turn = async (user, w, fn, on = {}) => (await TURNS.count({ tenant: T(), user: w.id, signal: on.signal, onWait: () => on.live?.('wait') }, fn)).out
// given.scope (scope.js): {procs: the processes it is about, cases: the cases it is about, room: the cases everybody in the room may see, gone} — null: everything this person may see
// given: fresh — a model has just written the plan · live(phase) — 'wait' · 'count' as they come · signal: the screen is gone · w, cat: read already
export async function run(user, connId, plan, given = {}) {
  const began = Date.now(), w = given.w || await AC.who(user)
  if (!w.member) throw AC.denied()
  let waited = 0, stood = 0 // (stood: in line for a turn. One question waits so long in all, however many times it reads)
  const scope = given.scope || null, x = { user, w, only: scope?.cases ? new Set(scope.cases) : null, room: scope?.room ? new Set(scope.room) : null, gone: !!scope?.gone, procIds: scope?.procs || null, turn: async (fn) => { const r = await TURNS.count({ tenant: T(), user: w.id, signal: given.signal, onWait: () => given.live?.('wait') }, (c) => { given.live?.('count'); return fn(c) }, { maxMs: Math.max(0, TURNS.WAIT.maxMs - stood) }).catch((e) => { throw e.code === '57014' ? slow() : e }); waited += r.waited; stood += r.waited; return r.out } }
  const conn = connId ? await DB.connection(connId) : O.isVirtual(plan?.table) ? null : await DB.home()
  let at = O.isVirtual(plan?.table) && conn?.kind !== 'outside' ? await ofCases(x, plan, given) : await ofTables(x, conn, plan, given)
  // what a step said a moment ago and can't be read from the step itself (somebody else's case): its turn is brought forward, and waited for (design D2)
  if (at.told.late) {
    const from = Date.now()
    await nudge(at.told.late)
    while (at.told.late && Date.now() - from < SOON.ms && !given.signal?.aborted) { await new Promise((done) => setTimeout(done, SOON.each)); x.opened = null; at = await ofTables(x, conn, plan, given) }
    waited += Date.now() - from
  }
  const { cat, p, sees, src, told, source, from } = at
  if (source === 'table' || source === 'outside') given.live?.('count')
  const s = Q.compile(at.conn, cat, p, w, sees, src)
  const [got] = ['state', 'step', 'read'].includes(source) ? await x.turn(async (c) => (await c.query(s.sql, s.params)).rows) : await reaching(at.conn, DB.tx(at.conn, { readOnly: true }, async (c) => (await c.query(s.sql, s.params)).rows))
  if (given.signal?.aborted) throw err(499, L('그만뒀어요.', 'Stopped.'), 'gone')
  const rows = got.rows, sum = got.total, narrowed = [...s.sees.values()].some((m) => m.narrowed)
  if (x.room && narrowed) throw notHere()
  if (given.page) return { at, rows, total: sum.page, x }
  if (!p.list && rows.length > Q.LIMITS.rows) throw err(422, L('나눠 센 결과가 너무 많아 모두 보여 드릴 수 없어요. 다른 기준으로 나누거나 조건을 좁혀 주세요.', 'There are too many results to show them all. Split by something else or narrow the conditions.'), 'many')
  for (const r of rows) p.measures.forEach((m, i) => { if (['avg', 'duration'].includes(m.op)) r[`v${i}`] = r[`n${i}`] ? divide(r[`v${i}`], r[`n${i}`], m.unit === 'hour' ? 1 : 2) : null })
  const groups = [...p.group, ...(p.currency ? [p.currency] : [])]
  const timing = () => ({ waited_ms: waited, store_ms: Math.max(0, Date.now() - began - waited) })
  const base = { title: plan.name || Q.titleFor(cat, p), explain: Q.explain(cat, p), plan: Q.keep(p), connection: at.conn?.id || null, table: { id: p.table.id, label: p.table.label }, chart: p.list ? 'table' : p.chart || (!p.group.length ? 'number' : p.group[0].by ? 'line' : 'bar'), limited: s.sees.get(p.table.id).sees === 'case',
    source, from, how: Q.howOf(cat, p), first: null, whole: true, cases: src?.cases ? sum.cases : null, out: null }
  // a number over a sensitive column, for someone who may not see all of it: every group needs several rows that are not theirs alone; one small
  // group hides them all (what is missing would come out by subtraction)
  if (s.secret.some((i) => rows.some((r) => r[`n${i}`] > 0 && (r[`n${i}`] < Q.K || (r[`o${i}`] > 0 && r[`o${i}`] < Q.K))))) { if (x.room) throw notHere(); return { ...base, whole: null, hidden: true, measures: [], groups: [], rows: [], notes: [L(`민감한 숫자는 한 묶음이 ${Q.K}건보다 적으면 누구의 값인지 드러날 수 있어 답 전체를 보여 드리지 않아요.`, `These are sensitive numbers. When a group has fewer than ${Q.K}, it could show whose value it is, so none of the answer is shown.`)], ...timing() } }

  // how much of it was counted: said before the number (design D2)
  const n = p.list ? sum.n : rows.reduce((a, r) => a + r.n, 0), short = (sum.bad || 0) + (told.short || 0), notes = []
  if (short) { const all = (src?.cases ? sum.cases : sum.n) + short; Object.assign(base, { whole: false, first: L(`${all}건 가운데 ${all - short}건만으로 셌어요.`, `Counted from only ${all - short} of ${all}.`) }) }
  if (told.all) { const { of } = told.all, m = Math.max(0, told.all.n - short); Object.assign(base, { whole: false, first: L(`${of}건 가운데 최근 ${m}건만으로 셌어요.`, `Counted from only the latest ${m} of ${of}.`) }) }
  if (told.unsure && base.whole) Object.assign(base, { whole: null, first: L('끝난 일의 값이 아직 자료에 들어오지 않았을 수 있어요.', 'Values of finished work may not be in the data yet.') })
  if (given.read) {
    const r = given.read, all = Math.max(r.total, r.ids.length), m = r.ids.length - r.lacks.length
    Object.assign(base, { whole: m === all, first: m === all ? null : L(`${all}건 가운데 ${m}건 읽었어요.`, `Read ${m} of ${all}.`), read: { name: r.name, rule: r.rule, n: m, total: all, lacks: r.lacks.length, lack: r.lacks.slice(0, 50) } })
    if (all > r.ids.length) notes.push(L(`한 번에 가장 최근 ${OR.LIMITS.cases}건까지 읽어요. 기간이나 조건을 좁히면 나머지도 읽을 수 있어요.`, `The latest ${OR.LIMITS.cases} are read at a time. Narrow the period or conditions to read the rest.`))
  }
  if (sum.out) base.out = { n: sum.out, cases: got.outs.map((c) => ({ id: c.id || c.inst, name: c.name || L('(이름 없음)', '(no name)'), url: O.caseUrl(c.inst) })) }
  if (sum.bad && !given.read) notes.push(L(`계산에 쓸 수 없는 값이 적힌 ${sum.bad}건은 빼고 셌어요.`, `${sum.bad} with a value that can't be used are left out.`))
  if (sum.before) notes.push(L(`${sum.before}건은 아직 값을 적는 단계에 이르지 않아 값이 없어요.`, `${sum.before} have no value: they have not reached the step where it is written.`))
  if (sum.nocalc) notes.push(L(`계산에 필요한 값이 비어 있는 ${sum.nocalc}건은 빼고 셌어요.`, `${sum.nocalc} missing a value the calculation needs are left out.`))
  if (told.two && source !== 'table') notes.push(L(`사람이 고친 값과 단계에서 적은 값이 다른 건이 ${told.two}건 있어요. 고친 값으로 셌어요.`, `In ${told.two}, the corrected value and the step's differ. The corrected value is used.`))
  else if (told.two) notes.push(L(`사람이 고친 값과 단계에서 적은 값이 다른 건이 ${told.two}건 있어요. 테이블의 지금 값으로 셌어요.`, `In ${told.two}, the corrected value and the step's differ. The table's value is used.`))
  if (sum.old) notes.push(L(`프로세스 보드에 보이지 않는 오래된 ${sum.old}건도 셌어요.`, `This includes ${sum.old} old cases the process board no longer shows.`))
  if (sum.hand) notes.push(L(`이 가운데 ${sum.hand}행은 건 없이 사람이 직접 넣은 자료예요.`, `${sum.hand} of these rows were added by hand, not by a case.`))
  if (x.room) notes.push(L('이 방의 모두가 볼 수 있는 것만 셌어요.', 'Only what everybody in this room can see is counted.'))
  else if (base.limited || narrowed) notes.push(L('내가 함께한 건만 셌어요. 다른 사람이 물으면 숫자가 다를 수 있어요.', 'Only cases you are part of are counted. Others may get a different number.'))
  else if (src?.virtual && !w.admin && !x.only) notes.push(L('내가 볼 수 있는 건만 셌어요.', 'Only cases you can see are counted.'))

  const nameAll = (parts, valuesOf) => Promise.all(parts.map((g, i) => namesFor(user, g, [...new Set(valuesOf(i).filter((v) => v !== null && v !== undefined))], { w, at })))
  if (p.list) {
    const cells = (r, i) => { const v = r[`c${i}`] ?? null; return p.list[i].column.many && v !== null ? JSON.parse(v) : v }
    const names = await nameAll(p.list, (i) => rows.flatMap((r) => cells(r, i)))
    const cellOf = (r, i) => { const v = cells(r, i), k = p.list[i].column.kind; if (v === null) return null; if (Array.isArray(v)) return v.map((y) => names[i].get(y) ?? y).join(', '); if (k === 'datetime') return new Date(new Date(v).getTime() + 9 * 3600_000).toISOString().slice(0, 16).replace('T', ' '); if (k === 'file') { try { const f = JSON.parse(v); return f?.name || f?.url || String(f) } catch { return v } } return names[i].get(v) ?? v }
    const inCur = (r) => p.list.map((x, i) => { const v = x.cur ? r[`u${i}`] : null; return v === null || v === undefined ? null : x.cur.column.choices?.find((y) => y.value === v)?.label || v })
    const url = (r) => (r.inst ? O.caseUrl(r.inst) : r.id && at.conn && at.conn.kind !== 'outside' ? `/data/${encodeURIComponent(p.table.id)}/${r.id}` : null)
    return { ...base, measures: [], groups: [], rows: [], list: { columns: p.list.map((c) => ({ label: c.column.label, kind: c.column.kind, ...(c.column.unit || c.in ? { unit: c.column.unit || c.in } : {}), ...stepAt(cat, c) })), rows: rows.map((r) => ({ url: url(r), cells: p.list.map((_, i) => cellOf(r, i)), ...(given.read?.over.at.get(r.id) ? { at: given.read.over.at.get(r.id) } : {}), ...(p.list.some((x) => x.cur) ? { units: inCur(r) } : {}) })), total: sum.n }, n: sum.n, notes, ...timing() }
  }
  // ids → names a person reads
  const names = await nameAll(groups, (i) => rows.map((r) => r[`k${i}`])), blank = L('(비어 있음)', '(blank)')
  let out = rows.map((r) => ({ keys: groups.map((g, i) => r[`k${i}`]), labels: groups.map((g, i) => (r[`k${i}`] === null ? blank : names[i].get(r[`k${i}`]) ?? r[`k${i}`])), values: p.measures.map((m, i) => r[`v${i}`]), counted: p.measures.map((m, i) => r[`n${i}`]), n: r.n }))
  // (cases with neither an amount nor a currency are no currency of their own: they are among those said to have no amount)
  if (p.currency) out = out.filter((r) => r.keys.at(-1) !== null || r.values.some((v) => v !== null))
  const num = (v) => (v === null ? null : isNaN(v) ? Date.parse(v) : Number(v)), dir = p.order.dir === 'asc' ? 1 : -1
  out.sort((a, b) => {
    if (p.order.by === 'group') { const y = a.keys[0], z = b.keys[0]; if (y === null || z === null) return (y === null) - (z === null); const l = p.group[0].by || p.group[0].calc ? (y < z ? -1 : y > z ? 1 : 0) : a.labels[0].localeCompare(b.labels[0], 'ko'); if (l) return l * dir } else {
      const y = num(a.values[p.order.by]), z = num(b.values[p.order.by])
      if (y === null || z === null) { if ((y === null) !== (z === null)) return (y === null) - (z === null) } else if (y !== z) return (y - z) * dir
    }
    return a.labels.join(' ').localeCompare(b.labels.join(' '), 'ko')
  })
  const measures = p.measures.map((m, i) => {
    const counted = m.op === 'count' ? n : rows.reduce((a, r) => a + r[`n${i}`], 0)
    const unit = m.op === 'count' ? L('건', '') : m.op === 'duration' ? (m.unit === 'day' ? L('일', 'days') : L('시간', 'h')) : m.column.unit || (m.column.kind === 'money' && m.column.currency_by && p.in) || ''
    return { op: m.op, label: m.label || Q.titleFor(cat, { ...p, measures: [m], group: [] }), unit, kind: m.op === 'count' ? 'number' : m.op === 'duration' ? 'duration' : m.column.kind, counted, of: n, ...stepAt(cat, m),
      total: ['count', 'sum'].includes(m.op) && !p.currency ? addUp(rows.map((r) => r[`v${i}`]).filter((y) => y !== null)) : null }
  })
  const missing = []
  for (const [i, m] of p.measures.entries()) if (m.op !== 'count' && !m.calc && measures[i].counted < n) missing.push(m.op === 'duration' ? L(`${n}건 가운데 시작 날짜와 끝 날짜가 모두 있는 ${measures[i].counted}건만으로 셌어요.`, `Counted from only the ${measures[i].counted} of ${n} rows that have both a start and an end date.`) : L(`${n}건 가운데 「${m.column.label}」이(가) 적힌 ${measures[i].counted}건만으로 셌어요.`, `Counted from only the ${measures[i].counted} of ${n} rows that have "${m.column.label}".`))
  if (p.currency) {
    const by = new Map(); for (const r of out) by.set(r.labels.at(-1), (by.get(r.labels.at(-1)) || 0) + Math.max(0, ...r.counted.filter((_, i) => p.measures[i].op !== 'count')))
    if (by.size > 1) missing.push(L(`통화가 달라 모두 더하지 않고 통화마다 따로 셌어요. ${[...by].map(([k, y]) => `${k} ${y}건`).join(' · ')}.`, `Currencies differ, so each is counted on its own. ${[...by].map(([k, y]) => `${k} ${y}`).join(', ')}.`))
  }
  notes.unshift(...missing)
  if (out.length > p.limit) notes.push(L(`${out.length}개 가운데 ${p.limit}개만 보여요.`, `Showing ${p.limit} of ${out.length}.`))
  return { ...base, measures, groups: groups.map((g) => ({ label: g.column.short || g.column.label, table: g.table.label, column: g.column.id, ref: g.column.ref?.table || null, by: g.by || null, currency: g === p.currency })), rows: out.slice(0, p.limit), n, notes, ...timing() }
}
// a plan kept (a saved statistic, a question of mine) counted once more, without the model. question · saved: which one it is
export async function again(user, { plan, connection = null, question = null, saved = null }, on = {}) {
  try {
    const result = await run(user, connection, plan, on)
    if (question) await (await import('./questions.js')).again(user, question, result)
    if (saved && result.store_ms) await (await import('./saved.js')).slowOnce(saved, plan, result.store_ms)
    return { kind: 'answer', result, plan: result.plan, connection: result.connection, ...(question ? { id: question } : {}) }
  } catch (e) {
    // (what doesn't fit in a plan is written for the model: a person reads that what it counts with has changed)
    if (e.code === 'query') throw err(e.status, (await import('./saved.js')).broken(), 'query')
    if (e.code !== 'busy') throw e
    return { kind: 'busy', plan, connection, ...(question ? { id: question } : {}), message: e.message }
  }
}
export async function namesFor(user, g, keys, { w, at }) {
  const c = g.column
  if (c.kind === 'choice') return new Map((c.choices || []).map((y) => [y.value, y.label]))
  if (c.kind === 'checkbox') return new Map([['true', L('예', 'Yes')], ['false', L('아니오', 'No')]])
  if (c.kind === 'person') { const n = await namesOf(keys); return new Map(keys.map((k) => [k, n[k] || L('(이름 확인 안 됨)', '(name not found)')])) }
  if (c.ref) {
    const got = new Map(), conn = at.conn || at.home?.conn
    if (conn && c.ref.table) for (let i = 0; i < keys.length; i += 200) for (const r of (await pick(user, conn.id, c.ref.table, { ids: keys.slice(i, i + 200), limit: 200 }, { w, cat: at.cat.virtual ? { ...at.home.cat, tables: at.cat.tables.filter((t) => !t.virtual) } : at.cat }).catch((e) => { if (e.status === 404) return { rows: [] }; throw e })).rows) got.set(r.id, r.name)
    return new Map(keys.map((k) => [k, got.get(k) || L('(볼 수 없는 자료)', "(can't be seen)")]))
  }
  if (c.far) return (await import('./outside.js')).farNames(user, c.far, keys, { w })
  return new Map()
}

// a sensitive column in a room where not everybody may see it
export const notHere = () => err(403, L('이 방에서 알려 줄 수 없는 열이 들어 있어요.', "It includes a column that can't be told in this room."), 'room')
// does a plan with something read in it fit, before anything is read
export async function fits(user, w, plan, how, scope = null) {
  const cat = await O.catalog(user, { w, need: JSON.stringify([plan, how]) })
  if (cat.home.down) throw unreached(cat.home.conn)
  cat.tables[0].columns.push(OR.columnOf(how))
  Q.check(cat, plan, { fresh: true })
  if (!OR.usesRead(plan)) throw err(422, L('읽어서 정한 값("read")을 plan 에서 쓰지 않았어요. 그 값으로 거르거나 묶거나 list 에 넣어 주세요.', 'The plan does not use what is read ("read").'), 'query')
  if (scope?.procs && !scope.procs.includes(how.proc)) throw outOf()
}
const outOf = () => err(422, L('물어본 프로세스에 없는 입력란이에요.', 'That field is not of the process asked about here.'), 'query')
// ---------- the cases and steps ----------
async function ofCases(x, plan, given) {
  const rd = given.read || null, cat = await O.catalog(x.user, { w: x.w, need: JSON.stringify(plan) + (rd?.proc || '') }), home = cat.home
  if (rd) cat.tables[0].columns.push(rd.column)
  let p
  try { p = Q.check(cat, plan, given) } catch (e) { throw home.down ? unreached(home.conn) : e }
  const leaves = Q.leavesOf(p), fields = leaves.filter((l) => l.column.field), far = leaves.filter((l) => l.path.length)
  // (what a person corrected or took out can't be known: what the steps say is not told in its place)
  if (home.down && (fields.length || far.length)) throw unreached(home.conn)
  const inScope = x.procIds && new Set(x.procIds)
  if (inScope && [...fields.map((f) => f.column.field.proc)].some((id) => !inScope.has(id))) throw outOf()
  Object.assign(x, { home, procs: cat.procs, fields: cat.fields })
  // which processes: the ones whose fields are asked, or the ones it is narrowed to
  const named = p.where.filter((f) => f.op === 'is' && f.column.virtual && !f.path.length && ['process', 'step'].includes(f.column.id)).map((f) => new Set(f.value.map((v) => v.split('/').slice(0, 2).join('/'))))
  const filling = (tid) => home.procs.filter((b) => b.links.some((l) => l.table === tid)).map((b) => O.procId(b.proc_kind, b.proc_key).toLowerCase())
  let procs = fields.length || far.length ? cat.procs.filter((y) => fields.some((f) => f.column.field.proc === y.id) || far.some((f) => filling(f.path[0]).includes(y.id.toLowerCase()))) : cat.procs
  if (rd) procs = cat.procs.filter((y) => y.id === rd.proc)
  if (inScope) procs = procs.filter((y) => inScope.has(y.id))
  for (const set of named) procs = procs.filter((y) => set.has(y.id))
  const uses = [], keyOf = (l) => `${l.path.join(' ')} ${l.column.id} ${l.currency || ''}`, byKey = new Map()
  for (const l of leaves) if (!byKey.has(keyOf(l))) { const u = { key: `f${uses.length}`, column: l.column, ...(l.path.length ? { far: true, path: l.path } : {}), ...(l.column.derived ? { far: true, derived: true, over: rd.over } : {}) }; byKey.set(keyOf(l), u); uses.push(u) }
  const told = home.conn && !home.down && (fields.length || far.length) ? await reaching(home.conn, C.ofCases(x, uses.filter((u) => !u.derived), procs)) : {}
  // (in a room: a value whose column is sensitive is told only when everybody there was in those cases, or manages the table)
  if (x.room) { const own = new Set(x.w.cases); for (const f of fields) { const l = f.column.link; if (l?.c?.sensitive && !AC.over(x.w, l.t, home.owns.get(l.t.id)).open && [...x.room].some((id) => !own.has(id))) throw notHere() } }
  const lists = [x.only, x.room, rd && new Set(rd.ids)].filter(Boolean), narrow = lists.length ? [...lists[0]].filter((id) => lists.every((l) => l.has(id))) : null
  const st = p.table.id === O.STEPS ? p.where.find((f) => f.column.id === 'state' && f.op === 'is' && f.value.length === 1)?.value[0] || 'both' : null
  const src = { virtual: true, page: given.page || null, cases: !!st, rel: (t, alias, { params }) => { const s = O.start(x.user); params.push(...s.params); return O.relation({ params, add: (v) => { params.push(v); return `$${params.length}` } }, { procs, uses, rows: st, cuts: told.cuts || [], only: narrow, gone: x.gone }) },
    col: (l) => `s.${byKey.get(keyOf(l)).key}`, st: (l) => { const u = byKey.get(keyOf(l)); return u.far || u.column.field ? `s.${u.key}_st` : null } }
  const sees = new Map(cat.tables.map((t) => [t.id, t.virtual ? { sees: 'all', open: true } : AC.over(x.w, t, home.owns.get(t.id))]))
  const step = fields.length > 0 || far.length > 0
  return { conn: null, home, cat, p, sees, src, told, source: rd ? 'read' : step ? 'step' : 'state', from: rd ? L('건마다 적힌 글을 AI가 읽고 정한 값으로 셌어요. 틀릴 수 있으니 아래 목록에서 확인해 주세요.', 'Counted from what AI judged by reading each case. It can be wrong: check the list below.') : !step ? L('지금 확인한 건의 정보로 셌어요.', 'Counted from what the cases say now.') : told.fixed && !told.table ? L('단계에 적힌 값으로 셌어요. 사람이 고친 값이 있으면 고친 값으로 셌어요.', 'Counted from what the steps say. Where someone corrected a value, that value is used.') : told.table ? L('단계에 적힌 값으로 셌어요. 테이블에서 사람이 고친 값은 그 값으로 셌어요.', 'Counted from what the steps say. Where someone corrected a value in a table, that value is used.') : L('단계에 적힌 값으로 셌어요.', 'Counted from what the steps say.') }
}

// ---------- the company's tables, or another system's ----------
async function ofTables(x, conn, plan, given) {
  if (!conn) throw AC.denied()
  const owns = await AC.owners(conn), full = given.full || (given.cat ? null : await reaching(conn, read(conn)))
  // (a table this person can't see is told as one that isn't there: neither its label nor its columns are in what is said)
  const cat = AC.visible(x.w, given.cat || full, owns), p = Q.check(cat, plan, given), sees = new Map(cat.tables.map((t) => [t.id, AC.over(x.w, t, owns.get(t.id))]))
  if (conn.kind === 'outside') return { conn, cat, p, sees, src: null, told: {}, source: 'outside', from: L(`「${conn.name}」에 지금 있는 행으로 셌어요.`, `Counted from the rows in "${conn.name}" now.`) }
  // which columns of which table: the one counted first, then the ones its rows point to
  const need = new Map([[p.table.id, new Map()]]), put = (t, c) => { if (!need.has(t)) need.set(t, new Map()); if (c && !c.system) need.get(t).set(c.id, c) }
  for (const l of Q.leavesOf(p)) { l.steps.forEach((c, i) => put(i ? l.steps[i - 1].ref.table : p.table.id, c)); put(l.table.id, l.column) }
  const from = L(`「${p.table.label}」 테이블의 행으로 셌어요.`, `Counted from the rows of the "${p.table.label}" table.`), ids = [...need.keys()].map((t) => owns.get(t)).filter(Boolean).map((o) => O.procId(o.kind, o.key))
  // (asked about a project's or one case's: only the rows those cases made, and the ones they point to)
  const within = x.only && ((alias, add) => {
    const sys = quoted(DB.sysOf(conn)), all = (full || given.cat), k = `k.case_id = any(${add([...x.only])}::text[])`
    const by = all.tables.flatMap((t) => t.columns.filter((c) => c.ref?.table === p.table.id).map((c) => `exists (select 1 from ${tableAt(all, t)} r join ${sys}.cases k on k.table_id = ${add(t.id)} and k.row_id = r.id where r.${quoted(c.name)} = ${alias}.id and ${k})`))
    return `(${alias}.id is null or ${[`exists (select 1 from ${sys}.cases k where k.table_id = ${add(p.table.id)} and k.row_id = ${alias}.id and ${k})`, ...by].join(' or ')})`
  })
  // (tables no process fills: their rows are all there is)
  if (!ids.length) return { conn, cat, p, sees, src: within ? { within } : null, told: {}, source: 'table', from }
  const m = await O.catalog(x.user, { w: x.w, need: ids, home: { conn, cat: full || await reaching(conn, read(conn)) } })
  Object.assign(x, { home: m.home, procs: m.procs, fields: m.fields })
  const whole = (t) => tableOf(m.home.cat, t), told = await reaching(conn, C.ofTable(x, whole(p.table.id), new Map([...need].map(([t, c]) => [t, [...c.values()].map((y) => whole(t).columns.find((z) => z.id === y.id))]))))
  return { conn, cat, p, sees, src: within ? { ...told.src, within } : told.src, told, source: 'table', from }
}
