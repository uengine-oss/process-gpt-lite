// 일 정의(design-v0.2 §6): a task's definition is a SKILL.md-shaped document (front matter + body) kept on the task node —
// what the step does, what it hands over (output format and the template it follows) and what it must keep (checkpoints);
// the skills it points to do the "how". `kind: task` tells it apart from an ordinary skill. Its draft comes from the
// template the company's mail shows for that work (an xlsx quote form: its fields become checkpoints).
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { config } from '../../config.js'
import { q } from '../supa.js'
import { chatJson } from '../llm.js'
import { cypher, parseTask } from './store.js'
import { formFields, readFile, formKey } from './mailbody.js'
import { prompt, rules as skillRules } from './discovery.js'
import { formsDirOf } from './history.js'
import { settingsOf as localSettingsOf, agentPatch, withFront } from '../localAgents/agents.js'
import { L } from '../lang.js'
import { LIST_MAX, LIST_CHARS, READ_MAX, listOf, foldedList, foldFront, checkpointsOf } from './checkpoints.js'

const here = path.dirname(fileURLToPath(import.meta.url))
const FIXTURES = path.join(here, '..', '..', 'scripts', 'fixtures')
const T = () => config.tenantId
const err = (status, message) => Object.assign(new Error(message), { status })

// ---------- the front matter (a small YAML subset: scalars, [a, b], "- item" lists, lists of maps) ----------
// (a value wrapped in one pair of quotes loses them; a quote on one end only is the value's own — 「"정확히" 기재」 stays as it is)
const unq = (s) => { const t = String(s).trim(); return t.length >= 2 && (t[0] === '"' || t[0] === "'") && t.at(-1) === t[0] ? t.slice(1, -1) : t }
// a quoted scalar — "…" with JSON's escapes (what toDefinition writes), or '…' ('' is a quote) — and what follows its closing quote
function quoted(s) {
  if (s[0] === '"') {
    for (let i = 1; i < s.length; i++) {
      if (s[i] === '\\') { i++; continue }
      if (s[i] === '"') { try { return { value: JSON.parse(s.slice(0, i + 1)), rest: s.slice(i + 1) } } catch { return null } }
    }
    return null
  }
  if (s[0] === "'") {
    for (let i = 1; i < s.length; i++) {
      if (s[i] !== "'") continue
      if (s[i + 1] === "'") { i++; continue }
      return { value: s.slice(1, i).replace(/''/g, "'"), rest: s.slice(i + 1) }
    }
  }
  return null
}
// A scalar: a quoted one is decoded whole before anything is read as a comment (「"PO #1234 기재"」 is that text, not 「PO」 — review C5);
// a plain one loses a trailing 「 # comment」, then [a, b] is a list, true · false are booleans
const scalar = (v) => {
  const raw = String(v).trim()
  const qd = quoted(raw)
  if (qd && (!qd.rest.trim() || /^\s+#/.test(qd.rest))) return qd.value
  const s = raw.replace(/\s+#.*$/, '').trim()
  if (/^\[.*\]$/.test(s)) return s.slice(1, -1).split(',').map(unq).filter(Boolean)
  if (s === 'true' || s === 'false') return s === 'true'
  return unq(s)
}
// fold (체크포인트 하나, design process-interop §4.1): an old definition's done list is read folded into its checkpoints (checkpoints.js
// foldFront) — every reader sees one list without any migration having run. fold: false — the text as it is written (the fold job looks
// for a done key with it)
export function parseDefinition(md, { fold = true } = {}) {
  const m = String(md || '').match(/^---\n([\s\S]*?)\n---\n?([\s\S]*)$/)
  if (!m) return { front: {}, body: String(md || '') }
  const front = {}
  let key = null, list = null, item = null
  for (const line of m[1].split('\n')) {
    if (!line.trim() || /^\s*#/.test(line)) continue
    const top = line.match(/^([A-Za-z_][\w-]*):\s*(.*)$/)
    if (top) {
      key = top[1]; item = null
      if (top[2].replace(/\s+#.*$/, '').trim()) { front[key] = scalar(top[2]); list = null } else { front[key] = list = [] }
      continue
    }
    const li = line.match(/^\s+-\s+(.*)$/)
    if (li && list) {
      const kv = li[1].match(/^([A-Za-z_][\w-]*):\s*(.*)$/)
      if (kv) { item = { [kv[1]]: scalar(kv[2]) }; list.push(item) } else { item = null; list.push(scalar(li[1])) }
      continue
    }
    const sub = line.match(/^\s+([A-Za-z_][\w-]*):\s*(.*)$/)
    if (sub && item) item[sub[1]] = scalar(sub[2])
  }
  return { front: fold ? foldFront(front) : front, body: m[2] }
}
// a value as the front matter writes it: plain when it reads back as the same text (parseDefinition), else quoted with JSON's escapes —
// a colon, #, brackets, a quote anywhere, a line break, space at an end, a leading dash, or a text that would read as a boolean or as
// nothing. A boolean or a number is written as it is.
const y = (v) => {
  if (typeof v === 'boolean' || typeof v === 'number') return String(v)
  const s = String(v ?? '')
  return /[:#[\]{}"'\u0000-\u001f\u007f]|^\s|\s$|^-|^(true|false)$|^$/.test(s) ? JSON.stringify(s) : s
}
// (체크포인트 하나) only checkpoints are written: a front matter handed in with an old done list is written with it folded (foldFront)
// ({fold: false}: the front matter as it is — sameAsWritten below)
export function toDefinition(front, body = '', { fold = true } = {}) {
  const out = ['---']
  for (const [k, v] of Object.entries((fold ? foldFront(front) : front) || {})) {
    if (Array.isArray(v) && v.every((x) => typeof x !== 'object')) {
      if (k === 'skills') out.push(`${k}: [${v.join(', ')}]`)
      else { out.push(`${k}:`); for (const x of v) out.push(`  - ${y(x)}`) }
    } else if (Array.isArray(v)) {
      out.push(`${k}:`)
      for (const o of v) { const [first, ...rest] = Object.entries(o); out.push(`  - ${first[0]}: ${y(first[1])}`); for (const [a, b] of rest) out.push(`    ${a}: ${y(b)}`) }
    } else out.push(`${k}: ${y(v)}`)
  }
  out.push('---', '', String(body || '').trim(), '')
  return out.join('\n')
}

// Whether a definition's text is what this writer would write of it (its front matter read and written again gives the same text).
// A text written by hand or by a model may hold what the small reader does not keep (a comment, a block text, a nested map): writing it
// again would lose that, so such a text is not rewritten unasked — reads fold its done list anyway (parseDefinition).
export function sameAsWritten(md) {
  const text = String(md || '')
  const { front, body } = parseDefinition(text, { fold: false })
  return toDefinition(front, body, { fold: false }).trim() === text.trim()
}

// a front matter list of short lines (checkpoints): text items, trimmed (checkpoints.js — LIST_MAX of LIST_CHARS each when a person edits it)
export { LIST_MAX, LIST_CHARS, READ_MAX, listOf, foldedList, checkpointsOf }
// The front matter keys the step settings change (PUT /ontology/tasks/:key/settings — the step panel's 체크포인트(완료 기준) · 누가 ·
// 레인/이 일만): only the keys the request names. → the patch for withFront (400 on a bad value)
// 체크포인트 하나(design process-interop §4.1): checkpoints is the one list. An older screen · desktop app still sends done (완료 기준) — it is
// taken a while longer and folded in: checkpoints (or, when the request names none, the definition's own — current) then the done items;
// the patch always drops the done key. Each list sent holds up to LIST_MAX (a folded list may then be longer — PI-06); an empty one removes it.
export function settingsPatch(body = {}, { current = [] } = {}) {
  const patch = {}
  const lists = {}
  for (const k of ['checkpoints', 'done']) {
    if (body[k] === undefined) continue
    if (body[k] !== null && !Array.isArray(body[k])) throw err(400, L(`${k} 는 글 목록이에요.`, `${k} is a list of texts.`))
    const items = [...new Set(listOf(body[k] || []))]
    const what = L('체크포인트', 'The checkpoints')
    if (items.length > LIST_MAX) throw err(400, L(`${what}는 ${LIST_MAX}개까지예요.`, `${what} hold up to ${LIST_MAX} items.`))
    if (items.some((x) => x.length > LIST_CHARS)) throw err(400, L(`${what} 한 줄은 ${LIST_CHARS}자까지예요.`, `A checkpoint is up to ${LIST_CHARS} characters.`))
    lists[k] = items
  }
  if (lists.checkpoints || lists.done) {
    const merged = foldedList(lists.checkpoints ?? current, lists.done ?? [])
    patch.checkpoints = merged.length ? merged : null
    patch.done = null
  }
  if (body.runner !== undefined && body.runner !== null) {
    if (!['person', 'draft', 'agent'].includes(body.runner)) throw err(400, L('runner 는 person · draft · agent 가운데 하나예요.', 'runner is one of person · draft · agent.'))
    patch.runner = body.runner
  }
  if (body.lane !== undefined && body.lane !== null) {
    if (!['own', 'follow'].includes(body.lane)) throw err(400, L("lane 은 'own'(이 일만) · 'follow'(레인을 따름) 가운데 하나예요.", "lane is 'own' (this step only) or 'follow' (as its lane says)."))
    patch.lane = body.lane === 'own' ? 'own' : null
  }
  return patch
}

// what a snapshot needs from a task (defaults when it has no definition yet: a person's step)
export async function taskDefinition(key, task) {
  const { front, body } = parseDefinition(task?.definition_md || '')
  const all = foldedList(front.checkpoints, front.done)
  return {
    // who does it: a process's own say (말로 고치기 set_runner — refine.js puts it on the step), else the definition
    runner: ['agent', 'person', 'draft'].includes(task?.runner) ? task.runner : front.runner === 'agent' ? 'agent' : front.runner === 'draft' ? 'draft' : 'person',
    skills: Array.isArray(front.skills) ? front.skills : [],
    // 체크포인트(완료 기준 — design process-interop §4.1, Classic's checkpoints): what must hold for the step to count as done — an agent's
    // result is judged against each item (run.js finishStep: one unmet, a draft for the lane's person), a person ticks every one to hand in.
    // The old done list is folded in (parseDefinition); up to READ_MAX are read, checkpointsOver says how many there were past that (PI-06)
    checkpoints: all.slice(0, READ_MAX),
    ...(all.length > READ_MAX ? { checkpointsOver: all.length } : {}),
    // lane: own — the step decides who does it itself (「이 일만」), not its lane (lanes.js laneFor)
    lane: front.lane === 'own' ? 'own' : null,
    // (검토 N5) who does it is the step's own explicit choice — the process said it for this step (set_runner, refine.js runnerSaid), or the
    // step decides for itself (lane: own): a 「사람」 of its own then wins over an adopted process's 「AI 초안 먼저」 default (lanes.js stepPlan)
    runnerOwn: !!task?.runnerSaid || front.lane === 'own',
    outputs: Array.isArray(front.outputs) ? front.outputs : [],
    autonomy: front.autonomy || 'draft',
    description: front.description || '',
    instruction: String(body || '').trim().slice(0, 4000),
    // which agent does it (lib/localAgents/agents.js): a CLI on the assignee's own desktop (local: {agent, offline, serverAgent,
    // waitMinutes}), else a server agent named here (agent: deepagents · cliagents), else the business agent
    agent: front.agent ? String(front.agent) : null,
    local: localSettingsOf(front),
  }
}

export async function getTask(key) {
  const [r] = await cypher('MATCH (t:Task {key:$key}) RETURN t', { key })
  if (!r) throw err(404, '일을 찾지 못했어요.')
  const t = parseTask(r.t)
  const raws = await q(`select raw, act, how from pro_onto_labels where tenant_id=$1 and task=$2 and coalesce(act,'') <> 'habit' order by length(raw) desc limit 12`, [T(), key])
  // (a form's mails — who sent which file when — are its owner's: formats.js formsView shows them)
  return { task: t, definition: t.definition_md || '', parsed: await taskDefinition(key, t), labels: raws, templates: (await templatesOf(key)).map(({ sources, ...x }) => x) }
}

// the attachments the company's mail shows for this work (most frequent first) and whether a template file is at hand.
// One form is the attachments that hold the same thing: the same template file, the same name before the customer part
// (「견적서_달빛커피.xlsx」 → 견적서), or — a real mailbox names files by customer first (「바이켐_AI 도입_제안서.docx」) —
// mostly the same labels (rules.forms.sameLabels). A form whose name is not a kind of document is named by the model
// from its file names and labels (the skill's prompts/name-form.md).
// model: true — every such form not named before is named by the model (and the name kept); false — none is (a list: the
// kept name, else the rule's name with unnamed: true — no model call, nothing written); a list of keys — only those forms
// (the one a person picks). Each form carries keys (its groups' file-name keys) so a form listed by the rule's name is found again.
export async function templatesOf(key, { model = true } = {}) {
  const forms = (await skillRules()).forms
  const raws = (await q(`select raw from pro_onto_labels where tenant_id=$1 and task=$2`, [T(), key])).map((r) => r.raw)
  const rows = await q(`select mail_id, owner_id::text as owner_id, occurred_at, artifacts from pro_mail_history where tenant_id=$1 and (activity_label = $2 or activity_label = any($3))`, [T(), key, raws])
  const items = []
  for (const r of rows) for (const f of r.artifacts || []) {
    const kind = String(f.type || '').toLowerCase()
    if (!['xlsx', 'docx', 'hwpx', 'pptx'].includes(kind)) continue
    const file = f.file || templateFile(f.name)
    const stem = String(f.name).split(/[_\s(]/)[0].replace(/\.[a-z0-9]+$/i, '')
    // src: the mail it came in (formats.js — where a form came from, and its other files to read the fixed parts from)
    items.push({ f, kind, file, stem, key: (file && !file.startsWith('forms/') && file) || `${stem}.${kind}`, labels: new Set(f.fields || []),
      src: { mail: r.mail_id, owner: r.owner_id, at: r.occurred_at, name: f.name, file: file || null } })
  }
  // the same form: the same key, or (same kind) most of the labels shared
  const group = items.map((_, i) => i)
  const root = (i) => (group[i] === i ? i : (group[i] = root(group[i])))
  const same = forms.sameLabels ?? 0.5
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) {
    const a = items[i], b = items[j]
    if (a.kind !== b.kind) continue
    const both = [...a.labels].filter((l) => b.labels.has(l)).length
    const jac = a.labels.size && b.labels.size ? both / (a.labels.size + b.labels.size - both) : 0
    if (a.key === b.key || jac >= same) group[root(i)] = root(j)
  }
  const by = new Map()
  for (const [i, it] of items.entries()) { const g = root(i); if (!by.has(g)) by.set(g, []); by.get(g).push(it) }
  const out = []
  for (const its of by.values()) {
    const stems = new Map()
    for (const it of its) stems.set(it.key, (stems.get(it.key) || 0) + 1)
    const top = [...stems].sort((a, b) => b[1] - a[1])[0][0]
    const lead = its.find((it) => it.key === top)
    const fixture = its.find((it) => it.file && !it.file.startsWith('forms/'))
    const kept = its.filter((it) => it.file).at(-1)
    const fields = formFields(its.filter((it) => it.labels.size).map((it) => [...it.labels]), forms)
    const k = namesKey(its)
    const named = fixture || DOC_KIND.test(lead.stem) ? null : await formName(its, fields, { model: model === true || (Array.isArray(model) && model.includes(k)) })
    const name = fixture ? path.basename(fixture.file) : DOC_KIND.test(lead.stem) ? `${lead.stem}.${lead.kind}` : `${named.name}.${lead.kind}`
    // the template file: one of these mails kept it, else the latest file of that form kept from another mail (forms/<key>)
    const kept1 = kept?.file || its.map((it) => `forms/${formKey(it.f.name)}`).find((rel) => fs.existsSync(path.join(formsDirOf(), rel.slice(6)))) || null
    // every kept file of the form (each name's latest file the company sent) and the mails it came in (formats.js)
    const files = [...new Set(its.flatMap((it) => [it.file, fs.existsSync(path.join(formsDirOf(), formKey(it.f.name))) ? `forms/${formKey(it.f.name)}` : null]).filter(Boolean))]
    const sources = its.map((it) => it.src)
    // groups the model named alike (a customer's file without labels beside the company's) are one form
    const same1 = out.find((x) => x.name === name)
    if (same1) { same1.seen += its.length; same1.fileNames += new Set(its.map((it) => it.f.name)).size; same1.file ||= kept1; if (fields.length > same1.fields.length) same1.fields = fields; same1.files = [...new Set([...same1.files, ...files])]; same1.sources.push(...sources); same1.keys.push(k); same1.unnamed ||= !!named?.unnamed; continue }
    out.push({ name, type: lead.kind, seen: its.length, file: kept1, example: lead.f.name, fileNames: new Set(its.map((it) => it.f.name)).size, fields, files, sources, keys: [k], ...(named?.unnamed ? { unnamed: true } : {}) })
  }
  return out.sort((a, b) => b.seen - a.seen)
}
// a file name that already says what kind of document it is (「견적서_…」 · 「과거력조사_…」)
const DOC_KIND = /(서|표|록|안|조사|양식|보고|계획|명세|내역|현황|목록|대장|일지|리포트|report|proposal|quote|invoice|form)$/i
const formNames = new Map()
// a form's group of attachments by its file names (at most 6, sorted) — pro_form_names.names_key
const fileNamesOf = (its) => [...new Set(its.map((it) => it.f.name))].slice(0, 6)
const namesKey = (its) => fileNamesOf(its).slice().sort().join('|')
// the rule's name for a form whose file names do not start with a kind of document (「바이켐_AI 도입_제안서.docx」): the part of its
// file names that says one (제안서 — the most frequent), else the file's first part
export function ruleFormName(names, stem = '') {
  const n = new Map()
  for (const x of names || []) for (const p of new Set(String(x).replace(/\.[a-z0-9]+$/i, '').split(/[_()[\]]+/).map((y) => y.trim()))) if (p.length >= 2 && DOC_KIND.test(p)) n.set(p, (n.get(p) || 0) + 1)
  return [...n].sort((a, b) => b[1] - a[1])[0]?.[0] || stem || String(names?.[0] || '').split(/[_\s(]/)[0].replace(/\.[a-z0-9]+$/i, '')
}
// the name a form goes by without asking the model: the name kept for these files (sql/043 pro_form_names — the same key, or most of
// its files), else the rule's name, unnamed until the model names it
export function formNameChoice({ names = [], known = [], stem = '' } = {}) {
  const k = names.slice().sort().join('|')
  const share = (a) => { const s = new Set(a || []); return names.filter((x) => s.has(x)).length / Math.max(1, Math.min(names.length, s.size)) }
  const had = known.find((r) => r.names_key === k) || known.filter((r) => share(r.names) >= 0.5).sort((a, b) => share(b.names) - share(a.names))[0]
  return had?.name ? { name: had.name, unnamed: false } : { name: ruleFormName(names, stem), unnamed: true }
}
// {name, unnamed} — model: false never asks the model nor writes (a list); true names a form not named before once and keeps it
async function formName(its, fields, { model = true } = {}) {
  const names = fileNamesOf(its)
  const k = namesKey(its)
  const ck = `${T()}\u0000${k}`
  if (formNames.has(ck) && (!model || !formNames.get(ck).unnamed || formNames.get(ck).tried)) return formNames.get(ck)
  // a name once given stays (sql/043 pro_form_names): what a person chose and the form's format rules are kept by it, and every server
  // reads the same name — the model names a form only the first time (or a form none of whose files was named before)
  const known = await q(`select names_key, names, name from pro_form_names where tenant_id=$1`, [T()]).catch(() => [])
  const c = formNameChoice({ names, known, stem: its[0].stem })
  if (!c.unnamed) { formNames.set(ck, c); return c }
  if (!model) return c
  let n = ''
  try {
    const r = await chatJson(await prompt('name-form'), JSON.stringify({ file_names: names, labels: (fields.length ? fields : [...its[0].labels]).slice(0, 24) }), { timeoutMs: 90000, temperature: 0 })
    n = String(r?.name || '').replace(/[\\/:*?"<>|.]/g, ' ').trim().slice(0, 20)
  } catch (e) { console.warn('[ontology] form name', e.message) }
  // (only a name the model gave is kept: a failed call names the form by the rule for now and asks again after a restart)
  if (!n) { const v = { ...c, tried: true }; formNames.set(ck, v); return v }
  formNames.set(ck, { name: n, unnamed: false })
  await q(`insert into pro_form_names (tenant_id, names_key, names, name) values ($1,$2,$3,$4) on conflict (tenant_id, names_key) do nothing`, [T(), k, JSON.stringify(names), n]).catch(() => {})
  return { name: n, unnamed: false }
}

// the template file behind an attachment name: the demo mailbox's archive names it (fixtures/ax-demo-templates);
// a real mailbox would open the example mail's attachment with its owner's token (not done here)
function templateFile(attachmentName) {
  try {
    const a = JSON.parse(fs.readFileSync(path.join(FIXTURES, 'ax-demo-mailbox.json'), 'utf8'))
    for (const m of a.mails) for (const f of m.attachments || []) if (f.name === attachmentName && f.file) {
      const p = path.join(FIXTURES, f.file)
      if (fs.existsSync(p)) return f.file
    }
  } catch {}
  return null
}

// a cell as the text a person sees: rich-text runs joined (LibreOffice saves a mixed-font cell that way), a formula by
// its last result, a date as its day
export function cellText(v) {
  if (v == null) return ''
  if (v instanceof Date) return v.toISOString().slice(0, 10)
  if (typeof v !== 'object') return String(v)
  if (Array.isArray(v.richText)) return v.richText.map((r) => r.text || '').join('')
  if (v.text != null) return cellText(v.text)
  if (v.result != null) return cellText(v.result)
  if (v.formula || v.sharedFormula) return `=${v.formula || v.sharedFormula}`
  return ''
}
// a workbook as lines of cells (a merged range's repeated value once)
export function sheetText(wb) {
  const lines = []
  wb.eachSheet((ws) => ws.eachRow((row) => {
    const cells = []
    row.eachCell((c) => { if (c.isMerged && c.master.address !== c.address) return; const t = cellText(c.value).trim(); if (t) cells.push(t) })
    if (cells.length) lines.push(cells.join(' | '))
  }))
  return lines.join('\n')
}

// a template's text: the demo's fixture files, or the latest file of a form the company sent from a real mailbox (forms/…)
export function templatePath(rel) {
  return String(rel).startsWith('forms/') ? path.join(formsDirOf(), String(rel).slice('forms/'.length)) : path.join(FIXTURES, rel)
}
export async function templateText(rel) {
  const p = templatePath(rel)
  if (!/\.xlsx$/i.test(p)) return (await readFile(path.basename(p), fs.readFileSync(p))).text.slice(0, 4000)
  const ExcelJS = (await import('exceljs')).default
  const wb = new ExcelJS.Workbook()
  await wb.xlsx.readFile(p)
  return sheetText(wb).slice(0, 4000)
}

// prompt: the process-discovery skill's prompts/draft-task-definition.md

export async function draftDefinition(key, { template } = {}) {
  const { task, templates } = await getTask(key)
  const t = template ? templates.find((x) => x.name === template) : templates.find((x) => x.file)
  const text = t?.file ? await templateText(t.file).catch(() => '') : ''
  const [nexts] = [await cypher('MATCH (a:Task {key:$key})-[e:NEXT]->(b:Task) RETURN b.key AS to, e.p AS p', { key })]
  const [prevs] = [await cypher('MATCH (a:Task)-[e:NEXT]->(b:Task {key:$key}) RETURN a.key AS from, e.p AS p', { key })]
  const r = await chatJson(await prompt('draft-task-definition'), JSON.stringify({ task: key, role: task.role, before: prevs.map((x) => x.from), after: nexts.map((x) => x.to), template: t ? { name: t.name, seen_in_mails: t.seen, fields: text || (t.fields || []).join(' | ') } : null }), { temperature: 0, timeoutMs: 60000 })
  const front = {
    name: key, description: String(r.description || ''), kind: 'task', role: task.role || '',
    runner: r.runner === 'agent' ? 'agent' : 'person', skills: (r.skills || []).map(String),
    outputs: (r.outputs || []).map((o) => ({ name: String(o.name || key), format: String(o.format || t?.type || ''), ...(t?.file ? { template: t.name } : {}) })),
    checkpoints: (r.checkpoints || []).map(String).slice(0, 8), autonomy: 'draft',
  }
  return { definition: toDefinition(front, String(r.body || '')), template: t || null, fields: text }
}

export async function saveDefinition(me, key, md) {
  const { front, body } = parseDefinition(md, { fold: false })
  if (front.kind && front.kind !== 'task') throw err(400, '일 정의는 kind: task 여야 해요.')
  // (체크포인트 하나) a definition written with the old done list (by hand, an older screen) is saved with it folded into checkpoints
  // — when the text is one this writer wrote (sameAsWritten); any other text is kept as the person wrote it, and read folded
  if (Object.hasOwn(front, 'done') && sameAsWritten(md)) md = toDefinition(front, body)
  const d = await taskDefinition(key, { definition_md: md })
  const params = { key, md, skills: d.skills, cp: JSON.stringify(d.checkpoints), outs: JSON.stringify(d.outputs), aut: d.autonomy }
  // (the graph's Task.done property — store.js SCHEMA — is left as it is and no longer written: design §4.1)
  await cypher('MATCH (t:Task {key:$key}) SET t.definition_md=$md, t.skills=$skills, t.checkpoints=$cp, t.outputs=$outs, t.autonomy=$aut', params,
    { actor: me.email || String(me.id), reason: '일 정의 저장' })
  return getTask(key)
}

// ---------- 옛 일 정의 합치기(체크포인트 하나 — design process-interop §4.1 「옮기기」) ----------
// Every task definition of the company's graph that still has a done list is written once more with it folded into its checkpoints
// (toDefinition) — only while the definition is still the text read (a person's save in between wins: that save folded it already). Reads
// fold anyway (parseDefinition), so nothing waits for this; it leaves the graph with one list. Idempotent: a second run finds nothing to
// fold. The graph's Task.done property is left as it is (no SQL, no schema change). → {tasks, folded, raced, kept, over: [{task, n}]} (kept: not rewritten — a text this writer did not write; over: folded
// past LIST_MAX — the step panel asks to shorten those)
export async function foldCheckpoints(me = null) {
  const rows = await cypher('MATCH (t:Task) RETURN t.key AS key, t.definition_md AS md')
  let folded = 0, raced = 0, kept = 0
  const over = []
  for (const r of rows) {
    const x = await foldOne(r, me)
    if (!x) continue
    if (x.state === 'kept') { kept++; continue }
    if (x.state === 'folded') folded++
    else raced++
    if (x.n > LIST_MAX) over.push({ task: r.key, n: x.n })
  }
  return { tasks: rows.length, folded, raced, kept, over }
}
// one definition as it was read ({key, md}): written folded only while the graph still holds that text → {state: 'folded' | 'raced' | 'kept', n} | null
// (no done to fold). n: how many checkpoints it has now
export async function foldOne({ key, md }, me = null) {
  const text = typeof md === 'string' ? md : ''
  if (!text) return null
  const { front, body } = parseDefinition(text, { fold: false })
  if (!Object.hasOwn(front, 'done')) return null
  // (a text this writer did not write is left as it is — writing it again could lose what the reader does not keep; it is read folded)
  if (!sameAsWritten(text)) return { state: 'kept', n: foldedList(front.checkpoints, front.done).length }
  const next = toDefinition(front, body)
  const d = await taskDefinition(key, { definition_md: next })
  const wrote = await cypher('MATCH (t:Task {key:$key}) WHERE t.definition_md = $old SET t.definition_md=$md, t.checkpoints=$cp RETURN t.key AS key',
    { key, old: text, md: next, cp: JSON.stringify(d.checkpoints) }, { actor: me?.email || 'pgpt-lite', reason: '체크포인트 하나로 합침(옛 완료 기준)' })
  return { state: wrote.length ? 'folded' : 'raced', n: foldedList(front.checkpoints, front.done).length }
}

// The fold as a job — one pro_onto_jobs row (kind fold_checkpoints) per company: the worker's sweep runs it once for every company it serves
// (run.js sweepCases → foldOnce); a company with a done row is not read again, nor one another server started in the last FOLD_LEASE_MIN
// (a server that died mid-way leaves a running row: after that the next sweep folds what is left). Two servers that start together each fold
// what they find — the conditional write keeps a definition from being written over. force: run again (an admin — POST
// /ontology/checkpoints/fold). A company with no sign of a map in the DB (no map job, no 고친 기록, no label) is not read: its graph would be
// made just to be read (every statement ensures the graph), and a map made from now on is written with checkpoints only.
// → {job, tasks, folded, raced, over} | {skipped: 'done' | 'held' | 'no_map'}
export const FOLD_LEASE_MIN = 10
export async function foldJob({ me = null, force = false } = {}) {
  if (!force) {
    const [had] = await q(`select status from pro_onto_jobs where tenant_id=$1 and kind='fold_checkpoints'
                             and (status='done' or (status='running' and started_at > now() - make_interval(mins => $2))) order by status='done' desc limit 1`, [T(), FOLD_LEASE_MIN])
    if (had) return { skipped: had.status === 'done' ? 'done' : 'held' }
    let map = false
    for (const sql of [`select 1 from pro_onto_jobs where tenant_id=$1 and kind <> 'fold_checkpoints' limit 1`, `select 1 from pro_corrections where tenant_id=$1 limit 1`, `select 1 from pro_onto_labels where tenant_id=$1 limit 1`]) {
      if ((await q(sql, [T()]).catch(() => [])).length) { map = true; break }
    }
    if (!map) return { skipped: 'no_map' }
  }
  const [job] = await q(`insert into pro_onto_jobs (tenant_id, user_id, kind) values ($1,$2,'fold_checkpoints') returning id`, [T(), me?.id || null])
  try {
    const r = await foldCheckpoints(me)
    await q(`update pro_onto_jobs set status='done', finished_at=now(), total=$2, done=$3, found=$4, detail=$5 where id=$1`, [job.id, r.tasks, r.folded, r.over.length, r])
    if (r.folded || r.over.length) console.log(`[ontology] checkpoints folded: ${r.folded} of ${r.tasks} tasks${r.over.length ? ` · ${r.over.length} over ${LIST_MAX}` : ''}`)
    return { job: job.id, ...r }
  } catch (e) {
    await q(`update pro_onto_jobs set status='failed', error=$2, finished_at=now() where id=$1`, [job.id, String(e.message).slice(0, 500)]).catch(() => {})
    throw e
  }
}
// once per company per server (the sweep calls it every few seconds): tried again after a failure or while another server holds it, not
// before FOLD_LEASE_MIN
const folds = new Map() // tenant → when it was tried (0: done)
export async function foldOnce() {
  const t = T(), at = folds.get(t)
  if (at === 0 || (at && Date.now() - at < FOLD_LEASE_MIN * 60_000)) return null
  folds.set(t, Date.now())
  const r = await foldJob().catch((e) => { console.warn('[ontology] fold checkpoints', e.message); return null })
  if (r && r.skipped !== 'held' && r.skipped !== 'no_map') folds.set(t, 0)
  return r
}

// 이 일을 할 에이전트(활동의 에이전트 설정 — lib/localAgents): the definition's front matter keys agent · when_offline · server_agent ·
// wait_minutes, and the runner when the request names one (agent: 끝까지 · draft: 초안만). A task with no definition yet gets one.
// proc (검토 N5): the process the step panel is on — a local CLI chosen there also makes that process's say for the step agree (alignRunner)
export async function setAgent(me, key, body = {}) {
  const t = await getTask(key)
  const { front, body: text } = parseDefinition(t.definition || '')
  // (what the step was before a local agent made it an agent's is put back when the activity goes back — agents.js agentPatch)
  const patch = agentPatch(front, body)
  const base = t.definition ? front : { name: key, kind: 'task', ...(t.task?.role ? { role: t.task.role } : {}) }
  const next = withFront(base, patch)
  const md = toDefinition(next, text || (t.definition ? '' : `## 하는 일\n1. ${key}`))
  const view = await saveDefinition(me, key, md)
  const proc = String(body.proc || '').trim()
  const local = String(next.agent || '').startsWith('local:')
  // (the definition is saved by now: a process that cannot take the row says so in the log, the answer is the definition's)
  const aligned = proc && local ? await alignRunner(me, proc, key, next.runner === 'agent' ? 'agent' : 'draft').catch((e) => { console.warn('[ontology] align runner', proc, key, e.message); return null }) : null
  return aligned ? { ...view, aligned } : view
}

// (검토 N5) A process may say who does one of its steps itself (말로 고치기 set_runner, or the runner its 새 프로세스 row gave the step —
// refine.js): that comes before the definition's runner (taskDefinition). So when a local CLI is chosen for a step in the step panel of a
// process (the definition's runner: 끝까지 agent · 초안만 draft), and that process says another runner for the step, the choice would not
// run there. The process gets the same choice as one row of 「고친 기록」 (set_runner — undone there like any other) — the panel's choice and
// the process's say agree. → {proc, runner, id} | null (nothing to align: the process says nothing of its own, or the same)
export const RUNNER_KO = { person: '사람', draft: 'AI 초안 먼저', agent: 'AI 끝까지' }
export async function alignRunner(me, procKey, key, runner) {
  if (!procKey || !RUNNER_KO[runner]) return null
  const { procGraph } = await import('./run.js')
  const view = await procGraph(procKey).catch((e) => { if (e.status === 404) return null; throw e })
  const task = view?.tasks?.get(key)
  if (!task?.runner || task.runner === runner) return null
  const { applyEdit } = await import('./editmap.js')
  const a = await applyEdit(me, { proc: procKey, words: `단계 패널에서 에이전트를 고르며 「${key}」의 누가를 「${RUNNER_KO[runner]}」로`, ops: [{ op: 'set_runner', args: { task: key, runner } }] })
  return { proc: procKey, runner, was: task.runner, id: a.applied?.[0]?.id || null }
}

// 단계 설정(PUT /ontology/tasks/:key/settings): 체크포인트(완료 기준) · 누가 · 레인을 따르는지 — the definition's front matter only, its body
// kept as it is (a task with no definition yet gets one, as setAgent does). (a bad request is refused before the graph is read)
export async function setSettings(me, key, body = {}) {
  if (!Object.keys(settingsPatch(body)).length) throw err(400, L('바꿀 것(checkpoints · runner · lane)을 하나 이상 보내 주세요.', 'Send at least one thing to change (checkpoints · runner · lane).'))
  const t = await getTask(key)
  const { front, body: text } = parseDefinition(t.definition || '')
  // (an older screen's done without checkpoints goes with the checkpoints the definition has — as written: a definition not folded yet keeps
  // its own checkpoints and the done sent replaces its old done; once folded, the done sent is added)
  const patch = settingsPatch(body, { current: listOf(parseDefinition(t.definition || '', { fold: false }).front.checkpoints) })
  const base = t.definition ? front : { name: key, kind: 'task', ...(t.task?.role ? { role: t.task.role } : {}) }
  const md = toDefinition(withFront(base, patch), text || (t.definition ? '' : `## 하는 일\n1. ${key}`))
  return saveDefinition(me, key, md)
}
