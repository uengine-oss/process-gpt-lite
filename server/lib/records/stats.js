// 업무 원장 — 통계(design.md R8). 볼 때 셈한다: 값을 따로 쌓지 않는다. DB 를 모르는 계산만 있다.
//   모든 프로세스에 같은 것   건 수 · 끝나기까지 걸린 시간 · 단계마다 걸린 시간 · 단계에 닿은 건 · 고른 갈래(전환) · 지금 단계
//   이 프로세스의 것          연결과 함께 사람이 확인한 통계(항목의 종류로 제안된 것)
// 민감한 항목의 숫자는 건이 K 개 이상일 때만 나온다. 이름의 뜻으로 고르는 것은 없다.
import { L } from '../lang.js'
import { isSensitive, flat, splitChoices } from './mapping.js'

export const K = 3
const ms = (t) => (t ? new Date(t).getTime() : NaN)
const round = (n, d = 1) => Math.round(n * 10 ** d) / 10 ** d
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null)
export const median = (a) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2 }
const hours = (a, b) => { const h = (ms(b) - ms(a)) / 3600e3; return Number.isFinite(h) && h >= 0 ? h : null }
const month = (t) => { const d = new Date(new Date(t).getTime() + 9 * 3600e3); return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 7) }

// the last hand-in of each piece of work (one sent again replaces the one before it)
export const latest = (events) => { const m = new Map(); for (const e of events) if (e.kind === 'step' && !e.body?.reread) { const h = m.get(e.todo_id); if (!h || h.rev < e.rev) m.set(e.todo_id, e) } return [...m.values()].sort((a, b) => a.seq - b.seq) }

// {cases: [{case_id, state, started_at, ended_at}], events: step events, steps: the definition's [{id, name}], now: [{case_id, step_id, step_name}]}
export function common({ cases, events, steps, now }) {
  const live = cases.filter((c) => c.state !== 'cancelled')
  const ids = new Set(live.map((c) => c.case_id))
  const ev = latest(events).filter((e) => ids.has(e.case_id))
  const done = live.filter((c) => c.state === 'done')
  const took = done.map((c) => hours(c.started_at, c.ended_at)).filter((x) => x !== null)
  const order = new Map(steps.map((s, i) => [s.id, i]))
  const names = new Map([...ev.map((e) => [e.step_id, e.step_name || e.step_id]), ...steps.map((s) => [s.id, s.name])])
  const at = [...new Set([...steps.map((s) => s.id), ...ev.map((e) => e.step_id)])].sort((a, b) => (order.get(a) ?? 999) - (order.get(b) ?? 999))
  const nowBy = new Map()
  for (const n of now.filter((x) => ids.has(x.case_id))) nowBy.set(n.step_id, (nowBy.get(n.step_id) || new Set()).add(n.case_id))
  for (const [k, n] of now.map((x) => [x.step_id, x.step_name])) if (!names.has(k)) { names.set(k, n || k); at.push(k) }
  const byStep = at.map((id) => {
    const mine = ev.filter((e) => e.step_id === id)
    const h = mine.map((e) => hours(e.started_at, e.at)).filter((x) => x !== null)
    const perCase = new Map(); for (const e of mine) perCase.set(e.case_id, (perCase.get(e.case_id) || 0) + 1)
    return { id, name: names.get(id), done: mine.length, cases: perCase.size, again: [...perCase.values()].filter((n) => n > 1).length, median: h.length ? round(median(h), 2) : null, avg: h.length ? round(mean(h), 2) : null, now: nowBy.get(id)?.size || 0 }
  })
  // the way a person chose at a step: how often each was taken
  const ways = []
  for (const s of byStep) {
    const mine = ev.filter((e) => e.step_id === s.id)
    const by = new Map()
    let none = 0
    for (const e of mine) {
      const w = e.body?.way
      const label = w ? w.toName || w.button : ''
      if (!label) { none++; continue }
      const k = w.toId || label
      const x = by.get(k) || { key: k, label, kind: w.kind || '', n: 0 }
      x.n++; by.set(k, x)
    }
    const total = mine.length - none
    if (by.size) ways.push({ step: s.id, name: s.name, total, none, options: [...by.values()].sort((a, b) => b.n - a.n).map((x) => ({ ...x, share: round((x.n / total) * 100) })) })
  }
  const months = new Map()
  const bump = (t, k) => { const m = t && month(t); if (!m) return; const x = months.get(m) || { month: m, started: 0, ended: 0 }; x[k]++; months.set(m, x) }
  for (const c of live) { bump(c.started_at, 'started'); if (c.state === 'done') bump(c.ended_at, 'ended') }
  return {
    cases: { total: live.length, running: live.filter((c) => c.state === 'running').length, done: done.length, early: live.filter((c) => c.state === 'ended_early').length, cancelled: cases.length - live.length },
    finish: { n: took.length, median: took.length ? round(median(took), 2) : null, avg: took.length ? round(mean(took), 2) : null },
    steps: byStep, ways, months: fillMonths([...months.values()].sort((a, b) => (a.month < b.month ? -1 : 1))),
  }
}
// a month with nothing in it is a zero, not a gap (24 at most)
export function fillMonths(list, blank = (month) => ({ month, started: 0, ended: 0 })) {
  if (list.length < 2) return list
  const out = [], by = new Map(list.map((x) => [x.month, x]))
  let [y, m] = list[0].month.split('-').map(Number)
  for (let i = 0; i < 240; i++) { const k = `${y}-${String(m).padStart(2, '0')}`; out.push(by.get(k) || blank(k)); if (k === list.at(-1).month) break; if (++m > 12) { m = 1; y++ } }
  return out.slice(-24)
}

// objects: the live ones this person may see. A number over a sensitive item is given to everyone alike, and only over K records of K cases or more.
// Groups are named by the values themselves: groups of a sensitive item go only to who may see it on every one of them (open: those ids).
// What is hidden must not come out by subtraction either: to the others one small group hides them all, and there is no number for a chosen period
// the day, or the Monday of the week, in Korean time
const dayOf = (t) => { const d = new Date(new Date(t).getTime() + 9 * 3600e3); return Number.isNaN(d.getTime()) ? null : d.toISOString().slice(0, 10) }
const plusDays = (day, n) => { const d = new Date(`${day}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10) }
export const periodOf = (t, by) => { const d = dayOf(t); return d && by === 'week' ? plusDays(d, -((new Date(`${d}T00:00:00Z`).getUTCDay() + 6) % 7)) : d }
// how often each way was chosen at a step, per day or week: {periods: [{at, <way key>: n}], series: [{key, label, n}]} — a period with nothing is
// a zero (the last 14 days · 12 weeks)
function waysBy(events, stateOf, s) {
  const by = new Map(), series = new Map()
  for (const e of latest(events)) {
    if (e.step_id !== s.step || stateOf.get(e.case_id) === 'cancelled') continue
    const w = e.body?.way, label = w ? w.button || w.toName : ''
    const at = label && periodOf(e.at, s.by)
    if (!at) continue
    const x = series.get(label) || { key: `w${series.size}`, label, n: 0 }
    x.n++; series.set(label, x)
    const p = by.get(at) || { at }
    p[x.key] = (p[x.key] || 0) + 1; by.set(at, p)
  }
  const ats = [...by.keys()].sort(), step = s.by === 'week' ? 7 : 1, max = s.by === 'week' ? 12 : 14
  const periods = []
  if (ats.length) for (let at = ats.at(-1), i = 0; i < max && at >= ats[0]; i++, at = plusDays(at, -step)) periods.unshift(by.get(at) || { at })
  const list = [...series.values()].map((x) => ({ ...x, n: periods.reduce((a, p) => a + (p[x.key] || 0), 0) })).filter((x) => x.n).sort((a, b) => a.label.localeCompare(b.label, 'ko')) // (a fixed order: a way keeps its colour whatever its count)
  return { periods, series: list, of: list.reduce((a, x) => a + x.n, 0) }
}
export function own({ stats, mapping, objects, events, cases, now, names = {}, open = new Set(), ranged = false }) {
  const out = []
  const nowOf = new Map(now.map((x) => [x.case_id, x.step_name || x.step_id]))
  const stateOf = new Map(cases.map((c) => [c.case_id, c.state]))
  // (a weight is a per cent: 확률 30 → 30%)
  // which steps a case came to (one waiting there, or one done there), the step it is at now, and how its last step ended
  const reached = new Map(), nowStep = new Map(now.map((x) => [x.case_id, x.step_id])), last = new Map()
  const come = (c, id) => reached.set(c, (reached.get(c) || new Set()).add(id))
  for (const x of now) come(x.case_id, x.step_id)
  for (const e of latest(events)) { come(e.case_id, e.step_id); last.set(e.case_id, e) }
  // a weight by the step a case is at: a finished one keeps its last step's, one ended with a reason counts nothing
  const chanceOf = (x, w) => { const c = x.cases.filter((id) => stateOf.get(id) !== 'cancelled').at(-1); const e = last.get(c), at = nowStep.get(c); return at ? w[at] || 0 : e && e.body?.way?.kind !== 'reject' ? w[e.step_id] || 0 : 0 }
  const doerOf = (step) => { const m = new Map(); for (const e of latest(events)) if (e.actor && (!step || e.step_id === step)) m.set(e.case_id, e.actor); return m }
  const doer = doerOf()
  for (const s of stats || []) {
    if (s.kind === 'repeat') {
      const per = new Map(); for (const e of latest(events)) if (e.step_id === s.step && stateOf.get(e.case_id) !== 'cancelled') per.set(e.case_id, (per.get(e.case_id) || 0) + 1)
      const again = [...per.values()].filter((n) => n > 1).length
      out.push({ id: s.id, label: s.label, kind: 'repeat', of: per.size, n: again, value: per.size ? round((again / per.size) * 100) : null, unit: '%' })
      continue
    }
    if (s.kind === 'ways') { out.push({ id: s.id, label: s.label, kind: 'ways', by: s.by, ...waysBy(events, stateOf, s) }); continue }
    const o = mapping.objects.find((x) => x.type === s.object)
    if (!o) continue
    const f = (k) => o.fields.find((x) => x.key === k)
    const all = objects.filter((x) => x.type === s.object && (!s.reached || x.cases.some((c) => stateOf.get(c) !== 'cancelled' && reached.get(c)?.has(s.reached))) && (!s.only || !['', undefined, null].includes(x.vals[s.only])))
    const used = [s.field, s.weight, s.by].filter((k) => k && !k.startsWith('$')).map(f).filter(Boolean)
    const guarded = used.some(isSensitive)
    // a customer three cases share is one value: both the records and the cases are counted. Of a mix, the ones this person can't see are
    // counted alone too: their own, taken off the total, must not leave one of somebody else's
    const many = (list) => list.length >= K && new Set(list.flatMap((x) => (x.cases.length ? x.cases : [x.id]))).size >= K
    const enough = (list) => { if (!guarded) return true; const others = list.filter((x) => !open.has(x.id)); return many(list) && (!others.length || many(others)) }
    const num = (x) => { let v = x.vals[s.field]; if (typeof v !== 'number') return null; if (s.step_weights) v = (v * chanceOf(x, s.step_weights)) / 100; if (!s.weight) return v; const w = x.vals[s.weight]; if (typeof w !== 'number') return null; return (v * w) / 100 }
    const agg = (list) => { const n = list.map(num).filter((v) => v !== null); return { n: n.length, value: s.kind === 'count' ? list.length : !n.length ? null : round(s.kind === 'sum' ? n.reduce((a, b) => a + b, 0) : mean(n), 2) } }
    const base = { id: s.id, label: s.label, kind: s.kind, object: o.label, guarded }
    const partly = guarded && all.some((x) => !open.has(x.id))
    if (partly && ranged) { out.push({ ...base, whole: true }); continue }
    if (s.kind === 'by_period') {
      if (partly) { out.push({ ...base, sealed: true }); continue } // the months are the values themselves
      const m = new Map()
      for (const x of all) { const d = x.vals[s.field]; if (!/^\d{4}-\d{2}-\d{2}$/.test(d || '')) continue; const k = d.slice(0, 7); m.set(k, [...(m.get(k) || []), x]) }
      if (guarded && [...m.values()].some((l) => !enough(l))) { out.push({ ...base, few: true }); continue }
      out.push({ ...base, months: fillMonths([...m].map(([month, l]) => ({ month, n: l.length })).sort((a, b) => (a.month < b.month ? -1 : 1)), (month) => ({ month, n: 0 })) })
      continue
    }
    if (!s.by) {
      const list = s.kind === 'count' ? all : all.filter((x) => num(x) !== null)
      out.push(enough(list) ? { ...base, ...agg(all), of: all.length } : { ...base, few: true })
      continue
    }
    const byField = f(s.by)
    if (byField && isSensitive(byField) && all.some((x) => !open.has(x.id))) { out.push({ ...base, sealed: true }); continue }
    const whose = s.owner_step ? doerOf(s.owner_step) : doer
    const groups = new Map()
    const add = (k, label, x) => { const g = groups.get(k) || { key: k, label, list: [] }; g.list.push(x); groups.set(k, g) }
    for (const x of all) {
      if (s.by === '$step') {
        const c = x.cases.filter((id) => stateOf.get(id) !== 'cancelled').at(-1)
        const st = nowOf.get(c), label = st || (stateOf.get(c) === 'done' || stateOf.get(c) === 'ended_early' ? L('끝남', 'Finished') : L('(기다리는 단계 없음)', '(no step waiting)'))
        add(label, label, x)
      } else if (s.by === '$owner') { const who = [...x.cases].reverse().map((id) => whose.get(id)).find(Boolean) || ''; add(who, names[who] || L('(맡은 사람 없음)', '(nobody)'), x) }
      else {
        const v = flat(x.vals[s.by])
        const parts = byField.type === 'choice' ? splitChoices(byField, v) || [v] : v === '' ? [] : [v]
        for (const p of parts.length ? parts : ['']) { const label = p === '' ? L('(비어 있음)', '(blank)') : p === true ? L('예', 'Yes') : p === false ? L('아니오', 'No') : String(p); add(label, label, x) }
      }
    }
    const having = (g) => (s.kind === 'count' ? g.list : g.list.filter((x) => num(x) !== null))
    if (partly && [...groups.values()].some((g) => having(g).length && !enough(having(g)))) { out.push({ ...base, few: true }); continue }
    const list = [...groups.values()].map((g) => (!having(g).length || enough(having(g)) ? { label: g.label, ...agg(g.list) } : { label: guarded && byField && isSensitive(byField) ? null : g.label, few: true }))
    const shown = list.filter((g) => !(g.few && g.label === null)), hidden = list.length - shown.length
    out.push({ ...base, groups: shown.sort((a, b) => (b.value ?? -1) - (a.value ?? -1)).slice(0, 12), more: Math.max(0, shown.length - 12), hidden, of: all.length })
  }
  return out
}
