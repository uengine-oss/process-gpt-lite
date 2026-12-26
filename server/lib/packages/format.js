// 프로세스 패키지의 형식 — 패키지 폴더 하나의 파일을 읽어 확인하고 명세(spec.js)로 바꾼다 (change company-process-examples, design.md D1 · 형식 설명서는
// 패키지 저장소의 FORMAT.md). 아무것도 부르지 않는다: 받은 바이트만 보고, 적힌 것만 받아들인다(모르는 이름의 칸 · 파일이 하나라도 있으면 받지 않는다).
//   manifest.json                    무엇인가 — 이름 · 버전 · 함께 필요한 패키지
//   process/process-definition.json  프로세스 정의 — 엔진이 읽는 모양 그대로 (process-gpt 마켓플레이스 패키지와 같은 자리)
//   forms/<양식 id>.json             단계의 칸 — 화면 코드(HTML)는 받지 않고 서버가 만든다
//   data/tables.json                 회사 자료 — 만들 테이블과 단계의 칸을 잇는 선(계약 I3). SQL 은 받지 않는다
//   skills/<이름>/SKILL.md · 글 파일  단계가 쓰는 스킬 — 글만, 실행 파일은 받지 않는다
//   README.md · LICENSE              사람이 읽는 글(설치에는 쓰지 않는다)
// 정의는 두 번 확인한다: 읽어 낸 명세로 정의 · 양식을 다시 만들어 파일에 적힌 것과 똑같은지 견준다 — 읽지 않고 지나친 것이 하나도 없다는 뜻이다.
import crypto from 'node:crypto'
import { END, definitionOf, formsOf, fieldsOf, formIdOf } from './spec.js'

export const SCHEMA = 1
export const LIMITS = { files: 80, fileBytes: 200 * 1024, bytes: 1024 * 1024, steps: 40, ways: 8, fields: 40, roles: 12, tables: 12, columns: 60, choices: 60, links: 400, queries: 20, skills: 20, requires: 5, depth: 5 }
const TYPES = ['text', 'textarea', 'number', 'date', 'select', 'radio', 'file']
const FORMATS = ['docx', 'pptx', 'mp4', 'xlsx', 'pdf']
const KINDS = ['text', 'longtext', 'email', 'phone', 'number', 'money', 'date', 'datetime', 'choice', 'checkbox', 'file']
const WAYS = ['go', 'back', 'finish', 'reject']
export const RE = { id: /^[a-z][a-z0-9-]{1,48}$/, pid: /^[a-z][a-z0-9_]{2,60}$/, version: /^(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})\.(0|[1-9]\d{0,5})$/, step: /^[a-z][a-z0-9_]{0,40}$/, key: /^[a-z][a-z0-9_]{0,40}$/, value: /^[a-z0-9_]{1,40}$/, table: /^[A-Za-z0-9_:-]{1,64}$/, skill: /^[a-z][a-z0-9-]{1,60}$/ }
const TEXT_FILE = /\.(md|txt|csv|json)$/

export class FormatError extends Error {
  constructor(problems) { super(problems.map((p) => `${p.at}: ${p.ko}`).join('\n')); this.name = 'FormatError'; this.status = 422; this.code = 'format'; this.problems = problems }
}
const sha = (b) => crypto.createHash('sha256').update(b).digest('hex')
const byName = (a, b) => (a < b ? -1 : a > b ? 1 : 0)
export const digestOf = (files) => sha([...files].sort(([a], [b]) => byName(a, b)).map(([p, b]) => `${p}\0${b.length}\0${sha(b)}`).join('\n'))
// 1.10.0 is newer than 1.9.0
export const newer = (a, b) => { const x = String(a).split('.').map(Number), y = String(b).split('.').map(Number); for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]; return false }

// a path in a package: plain names under it, nothing that climbs, hides or differs only by how it is written
export const plainPath = (p) => typeof p === 'string' && p.length <= 200 && p === p.normalize('NFC') && p.split('/').length <= LIMITS.depth && p.split('/').every((x) => /^[A-Za-z0-9_][A-Za-z0-9_.-]*$/.test(x) && !x.endsWith('.'))
const known = (p) => ['manifest.json', 'README.md', 'LICENSE', 'process/process-definition.json', 'data/tables.json'].includes(p) || /^forms\/[a-z0-9_]+\.json$/.test(p) || (/^skills\/[a-z][a-z0-9-]*\/.+/.test(p) && TEXT_FILE.test(p))

const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v)
// the first place two values differ (null: the same)
export function differs(a, b, at = '') {
  if (Array.isArray(a) && Array.isArray(b)) { if (a.length !== b.length) return at || '/'; for (let i = 0; i < a.length; i++) { const d = differs(a[i], b[i], `${at}[${i}]`); if (d) return d } return null }
  if (isObj(a) && isObj(b)) { for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) { if (!Object.hasOwn(a, k) || !Object.hasOwn(b, k)) return `${at}.${k}`; const d = differs(a[k], b[k], `${at}.${k}`); if (d) return d } return null }
  return Object.is(a, b) ? null : at || '/'
}

// files: Map(path in the package → Buffer) → { manifest, spec, def, forms, pack, skills: [{name, description, files: Map}], digest }; dir: the folder's name
export function readPackage(files, { dir = null } = {}) {
  const bad = [], say = (at, ko, en) => { if (bad.length < 40) bad.push({ at, ko, en }) }, stop = () => { if (bad.length) throw new FormatError(bad) }
  let total = 0
  if (files.size > LIMITS.files) say('/', `파일은 ${LIMITS.files}개까지예요 (${files.size}개)`, `Up to ${LIMITS.files} files (${files.size})`)
  const lower = new Set(), text = new Map()
  for (const [p, b] of files) {
    total += b.length
    if (!plainPath(p) || lower.has(p.toLowerCase())) { say(String(p).slice(0, 120), '쓸 수 없는 파일 이름이에요', 'This file name can\'t be used'); continue }
    lower.add(p.toLowerCase())
    if (!known(p)) { say(p, '패키지에 넣을 수 없는 파일이에요(글 · 정의 파일만)', 'This file has no place in a package (definitions and text only)'); continue }
    if (b.length > LIMITS.fileBytes) { say(p, `파일 하나는 ${LIMITS.fileBytes / 1024}KB 까지예요`, `A file is ${LIMITS.fileBytes / 1024}KB at most`); continue }
    try { const s = new TextDecoder('utf-8', { fatal: true }).decode(b); if (s.includes('\0')) throw new Error('nul'); text.set(p, s) } catch { say(p, '글 파일(UTF-8)이 아니에요', 'Not a UTF-8 text file') }
  }
  if (total > LIMITS.bytes) say('/', `패키지 하나는 ${LIMITS.bytes / 1024}KB 까지예요`, `A package is ${LIMITS.bytes / 1024}KB at most`)
  stop()
  const json = (p) => { if (!text.has(p)) { say(p, '파일이 없어요', 'The file is missing'); return null } try { return JSON.parse(text.get(p)) } catch (e) { say(p, `JSON 을 읽을 수 없어요 (${e.message})`, `Not valid JSON (${e.message})`); return null } }
  // ---------- small checks: each says where, and gives back whether it holds ----------
  const obj = (v, at, must, may = []) => {
    if (!isObj(v)) { say(at, '{ } 모양이어야 해요', 'Must be an object'); return false }
    let ok = true
    for (const k of must) if (!Object.hasOwn(v, k)) { say(`${at}.${k}`, '빠졌어요', 'Missing'); ok = false }
    for (const k of Object.keys(v)) if (!must.includes(k) && !may.includes(k)) { say(`${at}.${k}`.slice(0, 160), '모르는 칸이에요', 'Unknown field'); ok = false }
    return ok
  }
  const list = (v, at, max, min = 0) => { if (!Array.isArray(v) || v.length > max || v.length < min) { say(at, `${min ? `${min}개에서 ` : ''}${max}개까지의 목록이어야 해요`, `Must be a list of ${min} to ${max}`); return [] } return v }
  const words = (v, at, max, { empty = false } = {}) => { const ok = typeof v === 'string' && v.length <= max && (empty || v.trim() !== '') && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(v); if (!ok) say(at, `${max}자까지의 글이어야 해요`, `Must be text of up to ${max} characters`); return ok }
  const like = (v, re, at) => { const ok = typeof v === 'string' && re.test(v); if (!ok) say(at, `쓸 수 없는 값이에요: ${String(v).slice(0, 60)}`, `This value can't be used: ${String(v).slice(0, 60)}`); return ok }
  const one = (v, of, at) => { const ok = of.includes(v); if (!ok) say(at, `${of.join(' · ')} 가운데 하나여야 해요`, `Must be one of ${of.join(', ')}`); return ok }
  const once = (seen, v, at) => { if (seen.has(v)) { say(at, `두 번 적혔어요: ${String(v).slice(0, 60)}`, `Written twice: ${String(v).slice(0, 60)}`); return false } seen.add(v); return true }

  // ---------- manifest.json ----------
  const m = json('manifest.json'), def = json('process/process-definition.json'), pack = json('data/tables.json')
  stop()
  if (isObj(m) && m.schemaVersion !== SCHEMA) { say('manifest.json.schemaVersion', `이 서버가 읽는 형식은 ${SCHEMA} 이에요`, `The format read here is ${SCHEMA}`); stop() }
  if (obj(m, 'manifest.json', ['schemaVersion', 'componentId', 'name', 'version', 'description', 'author', 'dependencies'], ['icon', 'category', 'tags', 'agentRoles'])) {
    like(m.componentId, RE.id, 'manifest.json.componentId'); like(m.version, RE.version, 'manifest.json.version')
    if (dir !== null && m.componentId !== dir) say('manifest.json.componentId', `폴더 이름(${dir})과 같아야 해요`, `Must be the folder's name (${dir})`)
    words(m.name, 'manifest.json.name', 60); words(m.description, 'manifest.json.description', 300); words(m.author, 'manifest.json.author', 80)
    if (m.icon !== undefined) words(m.icon, 'manifest.json.icon', 8)
    if (m.category !== undefined) words(m.category, 'manifest.json.category', 40)
    list(m.tags ?? [], 'manifest.json.tags', 10).forEach((t, i) => words(t, `manifest.json.tags[${i}]`, 30))
    list(m.agentRoles ?? [], 'manifest.json.agentRoles', LIMITS.roles).forEach((t, i) => words(t, `manifest.json.agentRoles[${i}]`, 40))
    if (obj(m.dependencies, 'manifest.json.dependencies', ['packages'])) {
      const seen = new Set([m.componentId])
      list(m.dependencies.packages, 'manifest.json.dependencies.packages', LIMITS.requires).forEach((t, i) => { if (like(t, RE.id, `manifest.json.dependencies.packages[${i}]`)) once(seen, t, `manifest.json.dependencies.packages[${i}]`) })
    }
  }
  stop()

  // ---------- skills ----------
  const skills = new Map()
  for (const p of text.keys()) if (p.startsWith('skills/')) { const [, n, ...rest] = p.split('/'); if (!skills.has(n)) skills.set(n, { name: n, description: '', files: new Map() }); skills.get(n).files.set(rest.join('/'), files.get(p)) }
  if (skills.size > LIMITS.skills) say('skills', `스킬은 ${LIMITS.skills}개까지예요`, `Up to ${LIMITS.skills} skills`)
  for (const s of skills.values()) {
    const at = `skills/${s.name}/SKILL.md`, md = text.get(at)
    like(s.name, RE.skill, `skills/${s.name}`)
    const head = md === undefined ? null : /^---\n([\s\S]*?)\n---\n/.exec(md)?.[1]
    if (head === null || head === undefined) { say(at, md === undefined ? '파일이 없어요' : '맨 위에 --- 로 묶은 name · description 이 있어야 해요', md === undefined ? 'The file is missing' : 'Must start with name and description between --- lines'); continue }
    const front = new Map(head.split('\n').map((l) => { const i = l.indexOf(':'); return [l.slice(0, i).trim(), l.slice(i + 1).trim()] }))
    if (front.size !== 2 || front.get('name') !== s.name || !front.get('description')) say(at, `머리말에는 name(폴더 이름과 같게)과 description 두 줄만 적어요`, "The front matter holds two lines only: name (the folder's) and description")
    s.description = (front.get('description') || '').slice(0, 300)
  }

  // ---------- the definition → the spec ----------
  const D = 'process-definition.json'
  if (!obj(def, D, ['processDefinitionId', 'processDefinitionName', 'description', 'data', 'skills', 'roles', 'events', 'gateways', 'activities', 'sequences'])) stop()
  like(def.processDefinitionId, RE.pid, `${D}.processDefinitionId`)
  if (def.processDefinitionName !== m.name) say(`${D}.processDefinitionName`, 'manifest.json 의 name 과 같아야 해요', 'Must be the name in manifest.json')
  if (def.description !== m.description) say(`${D}.description`, 'manifest.json 의 description 과 같아야 해요', 'Must be the description in manifest.json')
  const spec = { id: m.componentId, version: m.version, pid: def.processDefinitionId, mapKey: `p:${String(def.processDefinitionId).replace(/_/g, '-')}`, name: m.name, icon: m.icon || '📦', description: m.description, roles: [], steps: [], pack }
  const roles = new Set(), ids = new Set([END, 'start']), names = new Set(), usedSkills = new Set()
  list(def.roles, `${D}.roles`, LIMITS.roles, 1).forEach((r, i) => { const at = `${D}.roles[${i}]`; if (!isObj(r)) return say(at, '{ } 모양이어야 해요', 'Must be an object'); if (words(r.name, `${at}.name`, 40)) once(roles, r.name, `${at}.name`); words(r.resolutionRule, `${at}.resolutionRule`, 200, { empty: true }); spec.roles.push({ name: r.name, hint: r.resolutionRule, ...(m.agentRoles?.includes(r.name) ? { agent: true } : {}) }) })
  for (const r of m.agentRoles || []) if (!roles.has(r)) say('manifest.json.agentRoles', `정의에 없는 역할이에요: ${r}`, `The definition has no such role: ${r}`)
  const forms = new Map(); for (const p of text.keys()) if (p.startsWith('forms/')) forms.set(p.slice(6, -5), json(p))
  const acts = list(def.activities, `${D}.activities`, LIMITS.steps, 1), seqs = list(def.sequences, `${D}.sequences`, LIMITS.steps * (LIMITS.ways + 1), 2), gates = list(def.gateways, `${D}.gateways`, LIMITS.steps)
  if (![...acts, ...seqs, ...gates].every(isObj)) { say(D, '단계 · 갈림길 · 선은 모두 { } 모양이어야 해요', 'Steps, gateways and lines must be objects'); stop() }
  acts.forEach((a, i) => { const at = `${D}.activities[${i}]`; if (like(a.id, RE.step, `${at}.id`)) once(ids, a.id, `${at}.id`); if (words(a.name, `${at}.name`, 60)) once(names, a.name, `${at}.name`) })
  stop()
  for (const [i, a] of acts.entries()) {
    const at = `${D}.activities[${i}]`, s = { id: a.id, name: a.name, role: a.role, text: a.description }
    if (!roles.has(a.role)) say(`${at}.role`, '정의에 없는 역할이에요', 'The definition has no such role')
    words(a.description, `${at}.description`, 500, { empty: true }); words(a.instruction, `${at}.instruction`, 4000, { empty: true })
    if (a.instruction) s.instruction = a.instruction
    const cps = list(a.checkpoints, `${at}.checkpoints`, 20); cps.forEach((c, k) => words(c, `${at}.checkpoints[${k}]`, 300)); if (cps.length) s.checkpoints = cps
    const sk = list(a.skills, `${at}.skills`, 5); sk.forEach((n, k) => { if (!skills.has(n)) say(`${at}.skills[${k}]`, `패키지에 없는 스킬이에요: ${String(n).slice(0, 60)}`, `The package has no such skill: ${String(n).slice(0, 60)}`); usedSkills.add(n) }); if (sk.length) s.skills = sk
    if (a.outputs !== undefined) {
      const [o] = list(a.outputs, `${at}.outputs`, 1, 1)
      if (o && obj(o, `${at}.outputs[0]`, ['name', 'format', 'key'], ['auto'])) { words(o.name, `${at}.outputs[0].name`, 60); one(o.format, FORMATS, `${at}.outputs[0].format`); like(o.key, RE.key, `${at}.outputs[0].key`); s.doc = { key: o.key, name: o.name, format: o.format, ...(o.auto ? { auto: true } : {}) } }
    }
    const fid = formIdOf(spec, s), form = forms.get(fid), f_ = `forms/${fid}.json`
    if (!form) { say(f_, '단계의 양식이 없어요', "The step's form is missing"); continue }
    if (!obj(form, f_, ['id', 'step', 'fields'])) continue
    const keys = new Set(); let decision = null
    s.fields = []
    list(form.fields, `${f_}.fields`, LIMITS.fields).forEach((f, k) => {
      const w = `${f_}.fields[${k}]`
      if (!obj(f, w, ['key', 'text', 'type'], ['items', 'format'])) return
      if (like(f.key, RE.key, `${w}.key`)) once(keys, f.key, `${w}.key`)
      words(f.text, `${w}.text`, 80); one(f.type, TYPES, `${w}.type`)
      const items = f.items === undefined ? null : list(f.items, `${w}.items`, LIMITS.choices, 1).map((x, n) => { const e = isObj(x) ? Object.entries(x) : []; if (e.length !== 1 || !words(e[0][0], `${w}.items[${n}]`, 60) || !words(e[0][1], `${w}.items[${n}]`, 60)) { say(`${w}.items[${n}]`, '{ "값": "이름" } 하나여야 해요', 'Must be one { "value": "label" }'); return ['', ''] } return e[0] })
      if (['select', 'radio'].includes(f.type) !== !!items) say(`${w}.items`, '고르는 칸에만, 고르는 칸이면 꼭 적어요', 'Choices are for a choosing field, and it must have them')
      if (f.key === 'decision') { decision = items || []; return }
      if (f.key === 'decision_reason' || (s.doc && f.key === s.doc.key)) return
      s.fields.push({ key: f.key, text: f.text, type: f.type, ...(items ? { options: items.map(([v, l]) => (v === l ? v : [v, l])) } : {}) })
    })
    if (!s.fields.length) delete s.fields
    // ---------- where it goes ----------
    const out = seqs.filter((x) => x.source === a.id)
    if (out.length !== 1) { say(at, '단계에서 나가는 선은 하나여야 해요(여러 갈래는 갈림길로)', 'One line leaves a step (several ways go through a gateway)'); continue }
    const g = gates.find((x) => x.id === out[0].target)
    if (!g) { s.next = out[0].target; if (decision) say(f_, '갈림길이 없는 단계에 「decision」 칸이 있어요', 'A step without a gateway has a "decision" field') } else {
      if (!decision) { say(f_, '갈림길로 가는 단계에는 「decision」 칸이 있어야 해요', 'A step that leads to a gateway needs a "decision" field'); continue }
      if (g.name) { words(g.name, `${D}.gateways.${g.id}`, 60); s.ask = g.name }
      const ways = seqs.filter((x) => x.source === g.id), found = new Map()
      if (ways.length < 2 || ways.length > LIMITS.ways || ways.length !== decision.length) { say(`${D}.gateways.${String(g.id).slice(0, 50)}`, '갈래의 수가 「decision」 칸에서 고르는 수와 같아야 해요', 'There must be as many ways as choices of "decision"'); continue }
      for (const w of ways) {
        const wat = `${D}.sequences.${String(w.id).slice(0, 80)}`
        let p; try { p = JSON.parse(w.properties) } catch { p = null }
        if (!obj(p, `${wat}.properties`, ['conditionFunction', 'way', 'share', 'priority'], ['isDefault', 'roles'])) continue
        one(p.way, WAYS, `${wat}.way`); if (typeof p.share !== 'number' || !(p.share >= 0 && p.share <= 1)) say(`${wat}.share`, '0 에서 1 사이의 수여야 해요', 'Must be between 0 and 1')
        words(w.condition, `${wat}.condition`, 120)
        const rs = p.roles === undefined ? [] : list(p.roles, `${wat}.roles`, LIMITS.roles, 1); for (const r of rs) if (!roles.has(r)) say(`${wat}.roles`, '정의에 없는 역할이에요', 'The definition has no such role')
        const fn = String(p.conditionFunction), eq = fn.startsWith(`${fid}: `) ? /^decision == '([a-z0-9_]{1,40})'$/.exec(fn.slice(fid.length + 2))?.[1] : undefined, other = fn === `${fid}: True`
        if (!eq && !other) { say(`${wat}.conditionFunction`, `「${fid}: decision == '값'」이나 「${fid}: True」만 쓸 수 있어요`, `Only "${fid}: decision == 'value'" or "${fid}: True" can be used`); continue }
        const v = other ? null : eq
        if (found.has(v)) { say(`${wat}.conditionFunction`, '같은 갈래가 둘이에요', 'Two ways are the same'); continue }
        found.set(v, { to: w.target, kind: p.way, p: p.share, when: w.condition, ...(rs.length ? { roles: rs } : {}), ...(other ? { other: true } : {}) })
      }
      if (found.size !== ways.length) continue
      const last = decision.filter(([v]) => !found.has(v))
      if (!found.has(null) || last.length !== 1) { say(`${D}.gateways.${g.id}`, '「True」인 갈래(그 밖의 경우)가 하나, 나머지는 「decision」의 값마다 하나여야 해요', 'One way is "True" (otherwise), and each other choice of "decision" has its own'); continue }
      s.ways = decision.map(([v, label]) => { const { to, ...w } = found.get(found.has(v) ? v : null); like(v, RE.value, `${f_}.decision`); return { value: v, label, to, ...w } })
    }
    spec.steps.push(s)
  }
  stop()
  for (const s of spec.steps) for (const to of s.ways ? s.ways.map((w) => w.to) : [s.next]) if (to !== END && !spec.steps.some((x) => x.id === to)) say(`${D}.sequences`, `가는 곳이 없어요: ${String(to).slice(0, 50)}`, `Leads nowhere: ${String(to).slice(0, 50)}`)
  for (const n of skills.keys()) if (!usedSkills.has(n)) say(`skills/${n}`, '이 스킬을 쓰는 단계가 없어요', 'No step uses this skill')
  stop()
  // every step can be come to, and the end can be come to
  const seen = new Set(), go = [spec.steps[0].id]
  while (go.length) { const id = go.pop(); if (seen.has(id)) continue; seen.add(id); const s = spec.steps.find((x) => x.id === id); if (s) go.push(...(s.ways ? s.ways.map((w) => w.to) : [s.next])) }
  for (const s of spec.steps) if (!seen.has(s.id)) say(D, `시작에서 갈 수 없는 단계예요: ${s.name}`, `This step can't be come to: ${s.name}`)
  if (!seen.has(END)) say(D, '끝나는 길이 없어요', 'No way leads to the end')
  // ---------- nothing was passed over: made again from the spec, it is what the file says ----------
  const d1 = differs(def, definitionOf(spec), D)
  if (d1) say(d1, '형식과 달라요 — 서버가 만드는 정의와 여기에서 달라져요(FORMAT.md)', 'Not in the format — this is where it differs from the definition made from it (FORMAT.md)')
  for (const f of formsOf(spec)) { const x = differs(forms.get(f.id), f, `forms/${f.id}.json`); if (x) say(x, '형식과 달라요(FORMAT.md)', 'Not in the format (FORMAT.md)'); forms.delete(f.id) }
  for (const id of forms.keys()) say(`forms/${id}.json`, '이 양식을 쓰는 단계가 없어요', 'No step uses this form')
  stop()

  // ---------- data/tables.json ----------
  const P = 'tables.json', tables = new Map(), cols = new Map(), labels = new Set(), dbNames = new Set()
  if (!obj(pack, P, ['ops', 'links', 'tables', 'owns', 'ignored', 'queries'])) stop()
  list(pack.ops, `${P}.ops`, LIMITS.tables, 1).forEach((o, i) => {
    const at = `${P}.ops[${i}]`
    if (!obj(o, at, ['op', 'id', 'name', 'label', 'see', 'title', 'columns'], ['desc'])) return
    if (o.op !== 'add_table') say(`${at}.op`, '패키지는 테이블을 만들기만 해요(add_table)', 'A package only makes tables (add_table)')
    if (!like(o.id, RE.table, `${at}.id`) || !once(new Set(tables.keys()), o.id, `${at}.id`)) return
    if (like(o.name, RE.key, `${at}.name`)) once(dbNames, o.name, `${at}.name`)
    if (words(o.label, `${at}.label`, 60)) once(labels, o.label, `${at}.label`)
    if (o.desc !== undefined) words(o.desc, `${at}.desc`, 300)
    one(o.see, ['team', 'case'], `${at}.see`)
    const mine = new Map(), cn = new Set(), cl = new Set()
    list(o.columns, `${at}.columns`, LIMITS.columns, 1).forEach((c, k) => {
      const w = `${at}.columns[${k}]`
      if (!obj(c, w, ['id', 'name', 'label', 'sensitive'], ['desc', 'kind', 'ref', 'choices', 'unit', 'required'])) return
      if (!like(c.id, RE.table, `${w}.id`) || !once(new Set(cols.keys()), c.id, `${w}.id`)) return
      if (like(c.name, RE.key, `${w}.name`)) { once(cn, c.name, `${w}.name`); if (['id', 'created_at', 'updated_at'].includes(c.name)) say(`${w}.name`, '테이블에 늘 있는 칸의 이름이에요', 'Every table already has this column') }
      if (words(c.label, `${w}.label`, 60)) once(cl, c.label, `${w}.label`)
      if (c.desc !== undefined) words(c.desc, `${w}.desc`, 300)
      if (c.unit !== undefined) words(c.unit, `${w}.unit`, 20)
      for (const b of ['sensitive', 'required']) if (c[b] !== undefined && typeof c[b] !== 'boolean') say(`${w}.${b}`, 'true 나 false 여야 해요', 'Must be true or false')
      if ((c.ref === undefined) === (c.kind === undefined)) say(w, 'kind 나 ref 가운데 하나만 적어요', 'Write either kind or ref')
      else if (c.ref !== undefined) { if (!tables.has(c.ref) && c.ref !== o.id) say(`${w}.ref`, '이 테이블보다 앞에 적은 테이블만 가리킬 수 있어요', 'Only a table written before this one can be pointed to') } else one(c.kind, KINDS, `${w}.kind`)
      if ((c.kind === 'choice') !== (c.choices !== undefined)) say(`${w}.choices`, '고르는 칸에만, 고르는 칸이면 꼭 적어요', 'Choices are for a choosing column, and it must have them')
      else if (c.choices !== undefined) { const vs = new Set(); list(c.choices, `${w}.choices`, LIMITS.choices, 1).forEach((x, n) => { if (obj(x, `${w}.choices[${n}]`, ['value', 'label'], ['ended']) && words(x.value, `${w}.choices[${n}].value`, 60) && words(x.label, `${w}.choices[${n}].label`, 60)) { once(vs, x.value, `${w}.choices[${n}]`); if (x.ended !== undefined && x.ended !== true) say(`${w}.choices[${n}].ended`, 'true 일 때만 적어요', 'Written only when true') } }) }
      mine.set(c.id, c); cols.set(c.id, o.id)
    })
    if (!mine.has(o.title)) say(`${at}.title`, '이 테이블의 칸이어야 해요', "Must be one of the table's columns")
    tables.set(o.id, { ...o, cols: mine })
  })
  stop()
  const owns = list(pack.owns, `${P}.owns`, LIMITS.tables, 1)
  for (const t of owns) if (!tables.has(t)) say(`${P}.owns`, `적지 않은 테이블이에요: ${String(t).slice(0, 60)}`, `No such table here: ${String(t).slice(0, 60)}`)
  if (isObj(pack.tables)) { for (const [t, x] of Object.entries(pack.tables)) if (!owns.includes(t)) say(`${P}.tables.${t}`.slice(0, 120), 'owns 에 적은 테이블만 적어요', 'Only tables written in owns'); else if (obj(x, `${P}.tables.${t}`, ['rows'])) one(x.rows, ['case', 'step'], `${P}.tables.${t}.rows`); for (const t of owns) if (!Object.hasOwn(pack.tables, t)) say(`${P}.tables.${t}`, '빠졌어요', 'Missing') } else say(`${P}.tables`, '{ } 모양이어야 해요', 'Must be an object')
  const field = new Set(spec.steps.flatMap((s) => fieldsOf(s).map((f) => `${s.id} ${f.key}`))), on = new Set(), kept = new Set()
  list(pack.links, `${P}.links`, LIMITS.links, 1).forEach((l, i) => {
    const at = `${P}.links[${i}]`
    if (!obj(l, at, ['step', 'source', 'table', 'column'])) return
    const row = /^\$row:(.+)$/.exec(String(l.source))?.[1]
    if (row !== undefined ? !tables.has(row) || !spec.steps.some((s) => s.id === l.step) : !field.has(`${l.step} ${l.source}`)) say(at, `단계에 없는 칸이에요: ${String(l.step).slice(0, 40)} · ${String(l.source).slice(0, 40)}`, `The step has no such field: ${String(l.step).slice(0, 40)} · ${String(l.source).slice(0, 40)}`)
    if (!owns.includes(l.table) || !tables.get(l.table)?.cols.has(l.column)) say(at, '이 패키지의 테이블에 없는 칸으로 이어요', "Goes to a column this package's tables do not have")
    else if (row !== undefined && tables.get(l.table).cols.get(l.column).ref !== row) say(at, '그 테이블을 가리키는 칸이 아니에요', 'The column does not point to that table')
    once(kept, `${l.step} ${l.source} ${l.table} ${l.column}`, at); on.add(`${l.step} ${l.source}`)
  })
  // no field of a step is dropped without saying so
  const put = new Set(list(pack.ignored, `${P}.ignored`, LIMITS.links).map((x, i) => (obj(x, `${P}.ignored[${i}]`, ['step', 'source']) ? `${x.step} ${x.source}` : '')))
  for (const f of field) if (on.has(f) === put.has(f)) say(`${P}.links`, `단계의 칸은 links 나 ignored 가운데 한 곳에 있어야 해요: ${f.replace(' ', ' · ')}`, `Each field is in links or in ignored, one of the two: ${f.replace(' ', ' · ')}`)
  for (const f of put) if (f && !field.has(f)) say(`${P}.ignored`, `단계에 없는 칸이에요: ${f.replace(' ', ' · ').slice(0, 90)}`, `The step has no such field: ${f.replace(' ', ' · ').slice(0, 90)}`)
  const titles = new Set()
  list(pack.queries, `${P}.queries`, LIMITS.queries).forEach((x, i) => {
    const at = `${P}.queries[${i}]`
    if (!obj(x, at, ['name', 'plan'])) return
    if (words(x.name, `${at}.name`, 60)) once(titles, x.name, `${at}.name`)
    if (!obj(x.plan, `${at}.plan`, ['table', 'measures'], ['group', 'where'])) return
    if (!tables.has(x.plan.table)) say(`${at}.plan.table`, '여기 적지 않은 테이블이에요', 'No such table here')
    for (const [k, may] of [['measures', ['op', 'column', 'path']], ['group', ['column', 'path', 'by']], ['where', ['column', 'path', 'op', 'value']]]) list(x.plan[k] ?? [], `${at}.plan.${k}`, 6).forEach((c, n) => {
      if (!obj(c, `${at}.plan.${k}[${n}]`, [], may)) return
      for (const id of [c.column, ...(Array.isArray(c.path) ? c.path : [])]) if (id !== undefined && !cols.has(id)) say(`${at}.plan.${k}[${n}]`, `여기 적지 않은 칸이에요: ${String(id).slice(0, 60)}`, `No such column here: ${String(id).slice(0, 60)}`)
    })
  })
  stop()
  return { manifest: m, spec, def, forms: formsOf(spec), pack, skills: [...skills.values()].sort((a, b) => byName(a.name, b.name)), digest: digestOf(files) }
}
