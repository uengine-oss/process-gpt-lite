// An in-memory stand-in for the company graph (lib/ontology/store.js) for integration tests that run against the real local Supabase but have
// no Ontological DB (a local dev machine has none — e2e/README). One graph per tenant, as the real store keeps one graph per company:
// cypher(query, params) understands the small set of statements the server's write paths send (CREATE a node · MATCH … SET · MATCH … CREATE a
// relationship · MATCH … RETURN · UNWIND $keys AS k MATCH …) and throws on anything else, so a new statement is noticed; readGraph() answers
// the way the real one shapes its result — and, like the engine (ontological-outside), not in the order the nodes were made: a node a SET
// wrote comes after the others (code must not read the graph's row order as the flow's). Writes are counted per tenant (a read-only route
// must leave the count as it was).
//   const G = await fakeGraph(mock)      — before importing anything that imports lib/ontology/store.js
//   G.seed(tenant, { tasks, processes, next, roles }) · G.graph(tenant) · G.writes(tenant) · G.snapshot(tenant)
// Like the engine, it keeps the valid time (검토 N9): a write's meta.validFrom (else now) is when a node or relationship it made begins and when
// the values a SET replaced end — readGraph({validAt}) answers with the graph as it was then (a case pinned to its start, a past view).
// Nodes · relationships seeded or written by hand into G.graph() have always been there.
// It also takes the statements the map's count writes with (lib/ontology/build.js rebuild — writeState · upsertNodes · upsertEdges · upsertRel ·
// the Meta node): UNWIND $rows AS r with r.x read from each row (in a key, a CREATE's or a SET's values), a path's end without a label, two
// nodes matched side by side to join, WHERE x.p [NOT] IN $list, and MERGE (v:Label {key:…}) SET … — so a test can run a real count on it
// (2026-12-07 change project-process-preview: a project's forks found as a process).
// Needs: node --test --experimental-test-module-mocks
const J = (s, d) => { try { return s ? JSON.parse(s) : d } catch { return d } }
const clone = (x) => JSON.parse(JSON.stringify(x))

// {a:$x, b:'lit', c:0, d:false, e:r.e} → object (params from p, r.e from the row's r — an UNWIND variable)
function props(src, p, row = null) {
  const out = {}
  const body = src.trim().replace(/^\{|\}$/g, '')
  if (!body.trim()) return out
  for (const part of splitTop(body)) {
    const m = /^\s*([A-Za-z_]\w*)\s*:\s*([\s\S]+?)\s*$/.exec(part)
    if (!m) throw new Error(`fake graph: cannot read property ${part}`)
    out[m[1]] = value(m[2], p, row)
  }
  return out
}
function splitTop(s) {
  const out = []
  let depth = 0, q = null, cur = ''
  for (const ch of s) {
    if (q) { cur += ch; if (ch === q) q = null; continue }
    if (ch === "'" || ch === '"') { q = ch; cur += ch; continue }
    if ('[{('.includes(ch)) depth++
    if (']})'.includes(ch)) depth--
    if (ch === ',' && depth === 0) { out.push(cur); cur = ''; continue }
    cur += ch
  }
  if (cur.trim()) out.push(cur)
  return out
}
function value(v, p, row = null) {
  const s = v.trim()
  if (s.startsWith('$')) return clone(p[s.slice(1)] ?? null)
  const ref = /^(\w+)\.(\w+)$/.exec(s)
  if (ref && row && Object.prototype.hasOwnProperty.call(row, ref[1])) return clone(row[ref[1]]?.[ref[2]] ?? null)
  if (/^'.*'$|^".*"$/.test(s)) return s.slice(1, -1)
  if (s === 'true' || s === 'false') return s === 'true'
  if (s === 'null') return null
  if (/^-?\d+(\.\d+)?$/.test(s)) return Number(s)
  throw new Error(`fake graph: cannot read value ${s}`)
}

// validReads (opt-in — the stacks and tests written before it read statements at the graph's now): MATCH … RETURN with meta.validAt reads the
// graph as it was then, as readGraph({validAt}) does
export async function fakeGraph(mock, { validReads = false } = {}) {
  const storeUrl = new URL('../../lib/ontology/store.js', import.meta.url).href
  const real = await import(storeUrl)
  const { config } = await import('../../config.js')
  const graphs = new Map()
  const writes = new Map()
  // valid time: per tenant, 'Label\u0000key' → when the node began · [{until, props}] the values it had before each SET; a relationship → when
  // it began (relationships made by a write only)
  const born = new Map(), hist = new Map(), relBorn = new WeakMap()
  const per = (m, t) => { if (!m.has(t)) m.set(t, new Map()); return m.get(t) }
  const clock = () => performance.timeOrigin + performance.now() // (not Date: a test may move this server's clock — CI-10)
  const whenOf = (meta) => { const v = Date.parse(meta?.validFrom || ''); return Number.isFinite(v) ? v : clock() }
  const G = (t = config.tenantId) => {
    if (!graphs.has(t)) graphs.set(t, { nodes: {}, rels: [] })
    return graphs.get(t)
  }
  const nodes = (g, label) => (g.nodes[label] ||= new Map())
  const bump = (t) => writes.set(t, (writes.get(t) || 0) + 1)
  // MATCH patterns: (v:Label) or (v:Label {key:$x}) or (v:Label {key:k}) with k an UNWIND variable, or {key:r.key} — a property of one
  const PAT = /\((\w+):(\w+)(?:\s*\{\s*key\s*:\s*(\$?\w+(?:\.\w+)?|'[^']*')\s*\})?\)/g
  const keyIn = (k, p, scope) => (k === undefined ? undefined : k.startsWith('$') ? p[k.slice(1)] : /^'/.test(k) ? k.slice(1, -1)
    : k.includes('.') ? scope[k.split('.')[0]]?.[k.split('.')[1]] : scope[k])
  const bindings = (g, patternSrc, p, scope = {}) => {
    const pats = [...patternSrc.matchAll(PAT)].map((m) => ({ v: m[1], label: m[2], key: m[3] }))
    // (the UNWIND variable stays on each row: r.x in a SET's or a CREATE's values)
    let rows = [{ ...scope }]
    for (const x of pats) {
      const all = [...nodes(g, x.label).values()]
      const keyOf = keyIn(x.key, p, scope)
      const pick = keyOf === undefined ? all : all.filter((n) => n.key === keyOf)
      rows = rows.flatMap((r) => pick.map((n) => ({ ...r, [x.v]: n, [`${x.v}:label`]: x.label })))
    }
    return rows
  }
  const project = (row, ret) => Object.fromEntries(splitTop(ret).map((part) => {
    const m = /^\s*(\w+)(?:\.(\w+))?(?:\s+AS\s+(\w+))?\s*$/i.exec(part)
    if (!m) throw new Error(`fake graph: cannot return ${part}`)
    const n = row[m[1]]
    return [m[3] || (m[2] ? `${m[1]}.${m[2]}` : m[1]), m[2] ? clone(n?.[m[2]] ?? null) : clone(n ?? null)]
  }))
  const assign = (row, set, p) => {
    for (const part of splitTop(set)) {
      const m = /^\s*(\w+)\.(\w+)\s*=\s*([\s\S]+?)\s*$/.exec(part)
      if (!m) throw new Error(`fake graph: cannot set ${part}`)
      row[m[1]][m[2]] = value(m[3], p, row)
    }
  }
  // WHERE v.p = $x | v.p <> 'lit' | [NOT] v.p IN $list [AND …] (the simple filters the server's statements use)
  const whereOk = (row, where, p) => !where || where.split(/ AND /i).every((c) => {
    const inList = /^\s*(NOT\s+)?(\w+)\.(\w+)\s+IN\s+(.+?)\s*$/i.exec(c)
    if (inList) { const has = (value(inList[4], p) || []).includes(row[inList[2]]?.[inList[3]]); return inList[1] ? !has : has }
    const w = /^\s*(\w+)\.(\w+)\s*(=|<>)\s*(.+?)\s*$/.exec(c)
    if (!w) throw new Error(`fake graph: cannot read where ${c}`)
    const v = row[w[1]]?.[w[2]], x = value(w[4], p)
    return w[3] === '=' ? v === x : v !== x
  })
  function run(query, p = {}, tenant, meta = {}) {
    // validReads: a read at a valid time (meta.validAt — the 「새로 발견」 window, lib/ontology/fresh.js) reads the graph as it was then
    const g = validReads && meta?.validAt && !/\b(CREATE|SET)\b/.test(query) ? asOf(tenant, meta.validAt) : G(tenant)
    const at = whenOf(meta)
    const qy = query.replace(/\s+/g, ' ').trim()
    let m
    // CREATE (v:Label {…}) [RETURN …]
    if ((m = /^CREATE \((\w+):(\w+) (\{.*\})\)(?: RETURN (.*))?$/.exec(qy))) {
      const n = props(m[3], p)
      if (nodes(g, m[2]).has(n.key)) throw new Error(`fake graph: ${m[2]} ${n.key} exists`)
      nodes(g, m[2]).set(n.key, n)
      per(born, tenant).set(`${m[2]}\u0000${n.key}`, at)
      bump(tenant)
      return m[4] ? [project({ [m[1]]: n }, m[4])] : []
    }
    // MERGE (v:Label {key:…}) SET … — the node made when it is not there
    // (ON CREATE SET … ON MATCH SET … with the same values is the same — run.js snapshot)
    if ((m = /^MERGE \((\w+):(\w+) (\{.*?\})\) (?:ON CREATE SET .* ON MATCH )?SET (.*)$/.exec(qy))) {
      const want = props(m[3], p)
      let n = nodes(g, m[2]).get(want.key)
      if (!n) { n = want; nodes(g, m[2]).set(n.key, n); per(born, tenant).set(`${m[2]}\u0000${n.key}`, at) }
      else { const k = `${m[2]}\u0000${n.key}`, list = per(hist, tenant).get(k) || []; list.push({ until: at, props: clone(n) }); per(hist, tenant).set(k, list) }
      assign({ [m[1]]: n }, m[4], p)
      bump(tenant)
      return []
    }
    let scope = [{}]
    let rest = qy
    if ((m = /^UNWIND \$(\w+) AS (\w+) (.*)$/.exec(rest))) { scope = (p[m[1]] || []).map((k) => ({ [m[2]]: k })); rest = m[3] }
    // UNWIND … CREATE (v:Label {key:r.key, …}) — a node for each row
    if (rest !== qy && (m = /^CREATE \((\w+):(\w+) (\{.*\})\)$/.exec(rest))) {
      for (const s of scope) {
        const n = props(m[3], p, s)
        if (nodes(g, m[2]).has(n.key)) throw new Error(`fake graph: ${m[2]} ${n.key} exists`)
        nodes(g, m[2]).set(n.key, n)
        per(born, tenant).set(`${m[2]}\u0000${n.key}`, at)
      }
      if (scope.length) bump(tenant)
      return []
    }
    // MATCH <pattern> [WHERE …] [SET … [RETURN …] | CREATE (a)-[r:TYPE {…}]->(b) [RETURN …] | RETURN …]
    if ((m = /^MATCH (.+?) (SET|CREATE|RETURN) (.*)$/.exec(rest))) {
      let [, pattern, verb, tail] = m
      let where = ''
      const wm = /^(.*?) WHERE (.*)$/.exec(pattern)
      if (wm) { pattern = wm[1]; where = wm[2] }
      // (an end may have no label — any node; its key a parameter, a literal or the UNWIND row's)
      const END = `\\((\\w+)(?::(\\w+))?(?:\\s*\\{\\s*key\\s*:\\s*(\\$\\w+|\\w+\\.\\w+|'[^']*')\\s*\\})?\\)`
      const rel = new RegExp(`^${END}-\\[(\\w+)?:(\\w+)\\]->${END}$`).exec(pattern)
      let rows
      if (rel) {
        const [, a, la, ka, rv, type, b, lb, kb] = rel
        rows = scope.flatMap((s) => g.rels.filter((r) => r.type === type && (!la || r.fromLabel === la) && (!lb || r.toLabel === lb) && (!ka || r.from === keyIn(ka, p, s)) && (!kb || r.to === keyIn(kb, p, s)))
          .map((r) => ({ ...s, [a]: nodes(g, r.fromLabel).get(r.from), [b]: nodes(g, r.toLabel).get(r.to), ...(rv ? { [rv]: (r.props ||= {}) } : {}) })).filter((r) => r[a] && r[b]))
      } else if (/-\[/.test(pattern)) throw new Error(`fake graph: cannot follow the path ${pattern}`) // (a longer path — not read as nodes side by side)
      else rows = scope.flatMap((s) => bindings(g, pattern, p, s))
      rows = rows.filter((r) => whereOk(r, where, p))
      if (verb === 'RETURN') return rows.map((r) => project(r, tail))
      if (verb === 'SET') {
        const [set, ret] = tail.split(/ RETURN /)
        // (what each node was until now: kept for a read of an earlier time)
        const setVars = [...new Set(splitTop(set).map((part) => /^\s*(\w+)\./.exec(part)?.[1]).filter(Boolean))]
        for (const r of rows) for (const v of setVars) {
          const label = r[`${v}:label`], n = r[v]
          if (label && n?.key !== undefined && nodes(g, label).get(n.key) === n) {
            const k = `${label}\u0000${n.key}`, list = per(hist, tenant).get(k) || []
            list.push({ until: at, props: clone(n) })
            per(hist, tenant).set(k, list)
          }
        }
        for (const r of rows) assign(r, set, p)
        // the engine writes a node's new version as a new row: an unordered MATCH (readGraph has no ORDER BY) then gives it after the
        // nodes not written since — the order of a label's nodes is not the order they were made in (checked on ontological-outside)
        const vars = [...new Set(splitTop(set).map((part) => /^\s*(\w+)\./.exec(part)?.[1]).filter(Boolean))]
        for (const r of rows) for (const v of vars) { const label = r[`${v}:label`]; const n = r[v]; if (label && n?.key !== undefined && nodes(g, label).get(n.key) === n) { nodes(g, label).delete(n.key); nodes(g, label).set(n.key, n) } }
        if (rows.length) bump(tenant)
        return ret ? rows.map((r) => project(r, ret)) : []
      }
      const c = /^\((\w+)\)-\[(\w+)?:(\w+)(?: (\{.*\}))?\]->\((\w+)\)(?: RETURN (.*))?$/.exec(tail)
      if (!c) throw new Error(`fake graph: cannot create ${tail}`)
      const [, from, , type, pr, to, ret] = c
      for (const r of rows) { const rel = { type, fromLabel: r[`${from}:label`], from: r[from].key, toLabel: r[`${to}:label`], to: r[to].key, props: pr ? props(pr, p, r) : {} }; g.rels.push(rel); relBorn.set(rel, at) }
      if (rows.length) bump(tenant)
      return ret ? rows.map((r) => project(r, ret)) : []
    }
    throw new Error(`fake graph: unknown statement ${qy.slice(0, 120)}`)
  }
  async function cypher(query, params = {}, meta = {}, tenant = config.tenantId) {
    try { return run(query, params, tenant, meta || {}) } catch (e) { if (/^fake graph/.test(e.message)) console.warn('[fake graph]', e.message); throw e }
  }
  // the graph as of validAt (none: now) — the nodes that had begun by then with the values they had then, the relationships made by then
  function asOf(t, validAt) {
    const g = G(t)
    const when = Date.parse(validAt || '')
    if (!Number.isFinite(when)) return g
    const b = per(born, t), h = per(hist, t)
    const out = { nodes: {}, rels: g.rels.filter((r) => !(relBorn.get(r) > when)) }
    for (const [label, m] of Object.entries(g.nodes)) {
      const keep = new Map()
      for (const [key, n] of m) {
        const k = `${label}\u0000${key}`
        if (b.get(k) > when) continue
        keep.set(key, (h.get(k) || []).find((x) => x.until > when)?.props || n)
      }
      out.nodes[label] = keep
    }
    return out
  }
  async function readGraph(at = {}) {
    const g = asOf(config.tenantId, at?.validAt)
    const all = [...nodes(g, 'Task').values()].map((t) => ({ ...real.parseTask(clone(t)), kind: t.kind || 'flow' }))
    const tasks = all.filter((t) => t.status !== 'gone')
    const gone = new Set(all.filter((t) => t.status === 'gone').map((t) => t.key))
    const rel = (type) => g.rels.filter((r) => r.type === type).map((r) => ({ from: r.from, to: r.to, ...clone(r.props || {}) }))
    const edges = [...rel('NEXT').filter((e) => !gone.has(e.from) && !gone.has(e.to)).map((e) => real.parseEdge(e))]
    const processes = [...nodes(g, 'Process').values()].map((b) => real.parseProcess(clone(b))).filter((b) => b.status !== 'gone').map((p) => ({ ...p, kind: p.kind || 'flow' }))
    const live = new Set(processes.map((p) => p.key))
    for (const t of tasks) {
      const mine = processes.filter((p) => p.tasks.includes(t.key)).sort((a, b) => (b.cases || 0) - (a.cases || 0))
      t.procs = mine.map((p) => p.key)
      t.proc = mine[0]?.key || ''
    }
    // (what a count wrote — lib/ontology/build.js writeStructure · the Meta node — read as the real one reads it; a seeded graph has none)
    const meta = nodes(g, 'Meta').get('meta')
    return { tasks, edges, processes, events: [...nodes(g, 'Event').values()].map(clone).filter((e) => e.status !== 'gone'),
      triggers: rel('TRIGGERS').filter((x) => x.status !== 'gone' && !gone.has(x.to)), raises: rel('RAISES').filter((x) => !gone.has(x.from)),
      startsOn: rel('STARTS_ON').filter((x) => live.has(x.from)), hasTask: rel('HAS_TASK').filter((x) => live.has(x.from) && !gone.has(x.to)),
      roles: [...nodes(g, 'Role').values()].map((r) => ({ ...clone(r), competencies: J(r.competencies, []), tasks: r.tasks || [], artifacts: r.artifacts || [], single_tasks: r.single_tasks || [] })),
      performedBy: rel('PERFORMED_BY').filter((x) => !gone.has(x.from)), performers: [...nodes(g, 'Performer').values()].map(clone), plays: rel('PLAYS'),
      ofRole: rel('OF_ROLE').filter((x) => live.has(x.from)), ways: [], meta: meta ? { ...clone(meta), values: J(meta.values, {}), sources: J(meta.sources, {}) } : null }
  }
  mock.module(storeUrl, { namedExports: { ...real, cypher, readGraph, ensureGraph: async (t = config.tenantId) => real.graphName(t), ontologyEnabled: () => true,
    closeOntology: async () => {}, dropGraph: async (t = config.tenantId) => graphs.delete(t) } })
  return {
    graph: G,
    writes: (t) => writes.get(t) || 0,
    snapshot: (t) => JSON.stringify({ nodes: Object.fromEntries(Object.entries(G(t).nodes).map(([l, m]) => [l, [...m.values()]])), rels: G(t).rels }),
    // tasks: [{key, role, n, …}] · processes: [{key, name, tasks, entries, …}] · next: [{from, to, n, p, …}] (to '__end__' for the end)
    seed(t, { tasks = [], processes = [], next = [], roles = [] } = {}) {
      const g = G(t)
      for (const x of tasks) nodes(g, 'Task').set(x.key, { name: x.key, kind: 'flow', status: 'active', n: 0, pinned: false, ...x })
      for (const x of processes) nodes(g, 'Process').set(x.key, { kind: 'flow', status: 'suggested', theta: 0.05, cases: 0, band: 'said', entries: [x.tasks?.[0]].filter(Boolean), ...x })
      for (const x of roles) nodes(g, 'Role').set(x.key, { name: x.key, ...x })
      for (const e of next) g.rels.push({ type: 'NEXT', fromLabel: 'Task', from: e.from, toLabel: e.to === '__end__' ? 'End' : 'Task', to: e.to, props: { status: 'active', n: 0, p: 1, ...e, from: undefined, to: undefined } })
    },
  }
}
