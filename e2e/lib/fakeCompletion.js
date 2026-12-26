// A stand-in for Process GPT's engine (completion POST /complete) for the process board's tests and demo — a development machine has no
// engine for a test company. It does what the engine does with the rows a board reads, for definitions of plain user tasks, parallel and
// exclusive gateways: starting an instance (the first step's work item handed in with the start form) and handing in a work item, then
// the next steps — current_activity_ids (several in a parallel part; a join waits for all its branches), a work item for each next step
// for its role's person (the instance's role_bindings), COMPLETED at the end. An exclusive gateway takes the way whose condition
// 「<field> == '<value>'」 the handed-in values meet, else the way without a condition. A way with an expression (sequence properties
// conditionFunction, 「<form id>: <expression>」 or the expression alone) is taken by computing it over what the forms were handed in with — the
// scoped form's fields only, else every form's — as the engine's polling does; the lowest priority wins, and none met: the default way (the engine asks its model first there). The
// little reader below is written apart from the product's own (server/lib/stepUi/cond.js) on purpose: a test compares the two.
// This is the test's stand-in, not the product.
// The instance's name, as the engine does it (change instance-name-ai · completion instance-semantic-naming): made with the definition's
// name as a placeholder, the start's name_language kept with it (variables_data __name_language), then named by the naming step from the
// first hand-in — POST <naming>/generate-name of a real completion when `naming` is given (its real naming code and whatever model it has),
// else this stand-in's own answer 「<process> · <the first values>」. `nameDelayMs` holds the naming back (a screen shows the placeholder
// first, as with the engine's polling). POST /generate-name (Lite's map engine calls it) is answered the same way.
//   const fc = await startFakeCompletion({ q, naming, nameDelayMs })   → { port, url, calls, names, close() } — PRO_COMPLETION_URL: fc.url
import http from 'node:http'
import crypto from 'node:crypto'

export async function startFakeCompletion({ q, port = 0, naming = null, nameDelayMs = 0 }) {
  const calls = []
  const names = [] // every naming request: {kind, source, process_name, language} and what it answered
  const body = (req) => new Promise((ok) => { let s = ''; req.on('data', (d) => { s += d }); req.on('end', () => { try { ok(JSON.parse(s || '{}')) } catch { ok({}) } }) })
  const nameStep = async (ask) => {
    let out
    if (naming) {
      const r = await fetch(`${naming}/generate-name`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(ask) }).catch(() => null)
      out = r?.ok ? await r.json().catch(() => null) : null
      out = out || { name: '', generated: false }
    } else {
      const vals = Object.values(ask.source || {}).map((v) => String((v && typeof v === 'object' ? v.name : v) ?? '').trim()).filter(Boolean).slice(0, 2)
      out = vals.length ? { name: `${ask.process_name} · ${vals.join(' ')}`, generated: true } : { name: '', generated: false }
    }
    names.push({ ...ask, answer: out })
    return out
  }
  const srv = http.createServer(async (req, res) => {
    const send = (code, o) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)) }
    if (req.method === 'POST' && req.url.startsWith('/generate-name')) return send(200, await nameStep(await body(req)))
    if (req.method !== 'POST' || !req.url.startsWith('/complete')) return send(404, { error: 'no' })
    const tenant = String(req.headers['x-forwarded-host'] || '').split('.')[0]
    const { input = {} } = await body(req)
    calls.push(input)
    try { send(200, await complete(q, tenant, input, { nameStep, nameDelayMs })) } catch (e) { send(500, { error: e.message }) }
  })
  await new Promise((ok) => srv.listen(port, '127.0.0.1', ok))
  const p = srv.address().port
  return { port: p, url: `http://127.0.0.1:${p}`, calls, names, close: () => new Promise((ok) => srv.close(ok)) }
}

// a Python expression of names, texts, numbers, True/False/None, comparisons, in, and/or/not, brackets → its value; what it can't read throws
export function pyEval(src, env) {
  const ts = [...String(src).matchAll(/\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*"|[<>=!]=|[<>()[\],]|\d+(?:\.\d+)?|[\p{L}_][\p{L}\p{N}_]*|\S)/gu)].map((m) => m[1])
  let i = 0
  const next = (x) => (ts[i] === x ? (i++, true) : false)
  const need = (x) => { if (!next(x)) throw new Error(`expected ${x} at ${ts[i]}`) }
  const or = () => { let v = and(); while (next('or')) { const r = and(); v = v || r } return v }
  const and = () => { let v = not(); while (next('and')) { const r = not(); v = v && r } return v }
  const not = () => (next('not') ? !not() : compare())
  const compare = () => {
    const a = atom(), op = ts[i]
    if (op === 'not' && ts[i + 1] === 'in') { i += 2; return !atom().includes(a) }
    if (!['==', '!=', '<', '>', '<=', '>=', 'in'].includes(op)) return a
    i++
    const b = atom()
    if (op === '==') return a === b
    if (op === '!=') return a !== b
    if (op === 'in') return b.includes(a)
    if (typeof a !== typeof b) throw new Error('TypeError')
    return { '<': a < b, '>': a > b, '<=': a <= b, '>=': a >= b }[op]
  }
  const atom = () => {
    const x = ts[i++]
    if (x === undefined) throw new Error('unexpected end')
    if (x === '(') { const v = or(); need(')'); return v }
    if (x === '[') { const l = []; while (!next(']')) { l.push(atom()); next(',') } return l }
    if (/^'/.test(x)) return x.slice(1, -1).replace(/\\(.)/g, '$1')
    if (/^"/.test(x)) return JSON.parse(x)
    if (/^\d/.test(x)) return Number(x)
    const word = { True: true, False: false, None: null }
    if (x in word) return word[x]
    if (/^[\p{L}_]/u.test(x) && Object.hasOwn(env, x)) return env[x]
    throw new Error(`NameError ${x}`)
  }
  const v = or()
  if (i < ts.length) throw new Error(`left over ${ts[i]}`)
  return v
}
const props = (x) => { const p = x?.properties; if (p && typeof p === 'object') return p; try { return JSON.parse(p || '{}') || {} } catch { return {} } }

const SEOUL = "(now() at time zone 'Asia/Seoul')"
async function complete(q, tenant, input, { nameStep, nameDelayMs }) {
  const defId = String(input.process_definition_id || '')
  const [row] = await q(`select id, name, definition from proc_def where lower(id)=lower($1) and tenant_id=$2`, [defId, tenant])
  if (!row) throw new Error(`no definition ${defId}`)
  const def = row.definition
  const instId = String(input.process_instance_id)
  const values = Object.values(input.form_values || {})[0] || {}
  const [u] = input.email ? await q(`select id::text as id from users where email=$1 and tenant_id=$2 limit 1`, [input.email, tenant]) : []
  let inst
  if (!input.task_id) {
    // start: the instance, its first step handed in by the one who started it
    const bindings = (input.role_mappings || []).map((r) => ({ name: r.name, endpoint: [].concat(r.endpoint || []), default: [].concat(r.endpoint || []) }))
    // the engine's placeholder name (completion create_process_instance: the definition's name) and the language to name it in
    const placeholder = row.name || defId
    const language = input.name_language === 'en' ? 'en' : input.name_language ? 'ko' : null
    const vars = language ? [{ key: '__name_language', name: '이름 언어', value: language }] : []
    const parts = [...new Set([u?.id, ...bindings.flatMap((b) => b.endpoint)].filter(Boolean))]
    await q(`insert into bpm_proc_inst (proc_inst_id, proc_inst_name, proc_def_id, status, tenant_id, participants, current_activity_ids, role_bindings, variables_data, start_date, updated_at)
             values ($1,$2,$3,'RUNNING',$4,$5,$6,$7,$8, ${SEOUL}, now())`, [instId, placeholder, row.id, tenant, parts, [input.activity_id], JSON.stringify(bindings), JSON.stringify(vars)])
    // the polling's naming step at the first hand-in: only a name the step made replaces the placeholder (none without a model)
    const name = async () => {
      const got = await nameStep({ kind: 'instance', source: values, process_name: placeholder, language: language || 'ko' })
      if (got?.generated && got.name) await q(`update bpm_proc_inst set proc_inst_name=$2 where proc_inst_id=$1 and proc_inst_name=$3`, [instId, got.name, placeholder])
    }
    if (nameDelayMs > 0) setTimeout(() => name().catch(() => {}), nameDelayMs)
    else await name()
    const act = def.activities.find((a) => a.id === input.activity_id)
    await q(`insert into todolist (id, tenant_id, user_id, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, output, start_date, end_date)
             values (gen_random_uuid(), $1, $2, $3, $3, $4, $5, $6, 'DONE', $7, ${SEOUL}, ${SEOUL})`, [tenant, u?.id || '', instId, row.id, act.id, act.name, input.form_values || {}])
  } else {
    await q(`update todolist set status='DONE', output=$2, end_date=${SEOUL}, updated_at=now() where id=$1`, [input.task_id, input.form_values || {}])
  }
  ;[inst] = await q(`select * from bpm_proc_inst where proc_inst_id=$1`, [instId])
  const done = new Set((await q(`select activity_id from todolist where proc_inst_id=$1 and status='DONE'`, [instId])).map((r) => r.activity_id))
  const next = new Set()
  let end = false
  // what the case's forms hold: {form id: values}
  const forms = {}
  for (const r of await q(`select output from todolist where proc_inst_id=$1 and status='DONE' order by end_date, updated_at`, [instId])) Object.assign(forms, r.output || {})
  const cond = (x) => {
    const fn = String(props(x).conditionFunction || '').trim()
    if (fn) {
      const at = fn.indexOf(':'), id = at > 0 ? fn.slice(0, at).trim() : ''
      const scoped = Object.hasOwn(forms, id)
      // (no form named: tried against every form's values, and what is inside them — true if any makes it true, as the engine does)
      const contexts = [], collect = (v) => { if (Array.isArray(v)) v.forEach(collect); else if (v && typeof v === 'object') { contexts.push(v); Object.values(v).forEach(collect) } }
      if (scoped) contexts.push(forms[id]); else collect(forms)
      return contexts.some((c) => { try { return !!pyEval(scoped ? fn.slice(at + 1) : fn, c) } catch { return false } })
    }
    const m = /^\s*(\w+)\s*==\s*'([^']*)'\s*$/.exec(x.condition || ''); return m && String(values[m[1]] ?? '') === m[2]
  }
  const isDefault = (x) => ['default', 'isDefault', 'defaultFlow', 'default_flow'].some((k) => props(x)[k] === true)
  const rank = (x) => (/^[+-]?\d+$/.test(String(props(x).priority ?? '').trim()) ? Number(props(x).priority) : 0)
  const outs = (id) => def.sequences.filter((x) => x.source === id)
  const visit = (t, seen = new Set()) => {
    if (seen.has(t)) return
    seen.add(t)
    const gw = (def.gateways || []).find((g) => g.id === t)
    if (gw) {
      const into = def.sequences.filter((x) => x.target === t)
      // a join: on only when every branch into it is done
      if (/parallel/i.test(gw.type) && into.length > 1 && !into.every((x) => done.has(x.source))) return
      if (/exclusive|^xor(gateway)?$/i.test(gw.type)) { const way = outs(t).filter(cond).sort((a, b) => rank(a) - rank(b))[0] || outs(t).find(isDefault) || outs(t).find((x) => !x.condition && !props(x).conditionFunction); if (way) visit(way.target, seen); return }
      for (const x of outs(t)) visit(x.target, seen)
      return
    }
    if ((def.events || []).some((e) => e.id === t && e.type === 'endEvent')) { end = true; return }
    if (def.activities.some((a) => a.id === t)) next.add(t)
  }
  const walkFrom = (from) => { for (const x of outs(from)) visit(x.target) }
  const from = input.task_id ? (await q(`select activity_id from todolist where id=$1`, [input.task_id]))[0]?.activity_id : input.activity_id
  walkFrom(from)
  const current = new Set((inst.current_activity_ids || []).filter((a) => a !== from))
  for (const a of next) current.add(a)
  if (end && !current.size) {
    await q(`update bpm_proc_inst set status='COMPLETED', current_activity_ids='{}', end_date=${SEOUL}, updated_at=now() where proc_inst_id=$1`, [instId])
    return { ok: true, proc_inst_id: instId }
  }
  await q(`update bpm_proc_inst set current_activity_ids=$2, updated_at=now() where proc_inst_id=$1`, [instId, [...current]])
  const bindings = typeof inst.role_bindings === 'string' ? JSON.parse(inst.role_bindings) : inst.role_bindings || []
  for (const a of next) {
    const act = def.activities.find((x) => x.id === a)
    const holder = bindings.find((b) => b.name === act.role)?.endpoint?.[0] || u?.id || ''
    await q(`insert into todolist (id, tenant_id, user_id, proc_inst_id, root_proc_inst_id, proc_def_id, activity_id, activity_name, status, start_date)
             values ($1, $2, $3, $4, $4, $5, $6, $7, 'IN_PROGRESS', ${SEOUL})`, [crypto.randomUUID(), tenant, holder, instId, row.id, a, act.name])
  }
  return { ok: true, proc_inst_id: instId }
}
