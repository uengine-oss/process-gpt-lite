// Classic 정의 옮기기(rec-1815 녹화 「클래식에서 라이트로 넘어올 때는 기존의 프로세스들을 마이그레이션 할 수 있는 기능」 · PLAN (c)): Process GPT 의
// 프로세스 정의(proc_def)를 골라 회사 프로세스 지도의 프로세스로 옮긴다 — 지도(온톨로지)가 실행의 기준이므로. 모델을 부르지 않는다.
//   목록   GET /ontology/classic — 회사의 정의(지운 것 · dmn · 스냅샷 onto_… 은 빼고), 옮겼는지(linked) · 옮긴 뒤 정의가 바뀌었는지(stale)
//   미리   POST /ontology/classic/plan — 정의마다 동작(new_process 하나: 말로 고치기와 같은 검사 · 같은 그림), 옮기지 못하는 것(lossy),
//          합쳐지는 일(merges: 정의 안의 같은 이름 · 회사 지도에 이미 있는 일), 레인 초안(에이전트 역할), 일 정의 초안(있는 정의는 덮지 않음)
//   적용   POST /ontology/classic/apply — 관리자. 작업 표(pro_onto_jobs kind classic, /ontology/jobs/:id) 한 행으로 뒤에서 돈다. 회사마다
//          동시에 하나(sql/071 색인 — 돌고 있으면 그 작업의 줄에 더한다), 한 번에 RUN_MAX 개씩 줄에서 꺼낸다. 정의마다 editmap.js applyEdit
//          (source classic) — 키는 회사 · 정의로 정해져(classicKey) 다시 돌려도 프로세스 · 기록이 하나, pro_def_links 가 있으면 건너뛴다
//          (정의가 바뀌었으면 「정의가 바뀜」 표시만 — 지도는 그대로).
// 원래 정의(proc_def · form_def)는 읽기만 한다. 옮긴 프로세스는 제안 단계(채택은 따로).
import crypto from 'node:crypto'
import { config } from '../../config.js'
import { q, pool } from '../supa.js'
import { emit } from '../bus.js'
import { cypher, readGraph } from './store.js'
import { normFix } from './refine.js'
import { opsFromContract, whenOfText, checkOps, previewOf, applyEdit, editRules } from './editmap.js'
import { taskDefinition, toDefinition } from './taskdef.js'

const T = () => config.tenantId
const err = (status, message) => Object.assign(new Error(message), { status })
const sha = (s, n = 12) => crypto.createHash('sha1').update(String(s)).digest('hex').slice(0, n)
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
const uniq = (xs) => [...new Set(xs)]
const fin = (w) => { const c = String(w).trim().slice(-1).charCodeAt(0); return c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : 0 }
const eul = (w) => (fin(w) ? '을' : '를')
const eun = (w) => (fin(w) ? '은' : '는')
const gwa = (w) => (fin(w) ? '과' : '와')
const J = (s) => { if (s && typeof s === 'object') return s; try { return s ? JSON.parse(s) : {} } catch { return {} } }

export const RUN_MAX = 50       // definitions taken from the job's queue at a time (and planned in one request)
export const QUEUE_MAX = 1000   // ids one request may queue
export const STEP_MAX = 200     // a definition's steps (말로 고치기 draws 16 at a time — a definition is moved as it is)
export const STALE_MIN = 15     // a running job that said nothing for this long stopped (its server went away)
// a definition's id as Process GPT keeps it (an English key, a uuid, or a Korean name with spaces) — no control characters
const ID = /^[^\u0000-\u001f\u007f]{1,200}$/u

// the map process a definition becomes: fixed by the company and the definition (doing it again is the same process)
export const classicKey = (tenant, defId) => `said:${sha(`${tenant}|classic|${defId}`)}`
export const idsOf = (ids) => uniq((Array.isArray(ids) ? ids : []).map((x) => String(x ?? '').trim()).filter((x) => ID.test(x)))

// ---------- a definition (pure) ----------
const activitiesOf = (def) => (Array.isArray(def?.activities) ? def.activities : []).filter((a) => a && typeof a === 'object')
const nameOf = (a) => clean(a?.name).slice(0, 60)
const modeOf = (a) => String(a?.agentMode || '').toLowerCase()
export const isAgentAct = (a) => (modeOf(a) && modeOf(a) !== 'none') || !!a?.orchestration
// a Classic agent's kind → the agents of a lane (deepagents · cliagents are never first — contracts.md)
export const agentsOfOrch = (orch) => (/deep/i.test(orch || '') ? ['onto', 'deepagents'] : /cli|claude/i.test(orch || '') ? ['onto', 'cliagents'] : ['onto'])
// the definitions a company can move: not deleted, not a decision table, not a snapshot the map made (run.js contractOf: onto_…), with steps
export const isClassic = (row) => !!row && !row.isdeleted && String(row.type || '') !== 'dmn' && !String(row.id).startsWith('onto_') && activitiesOf(row.definition).length > 0

// what a definition says (steps · ways · gateways · events · roles), for 「옮긴 뒤 정의가 바뀜」 — not its layout or its saved time
export function defHash(def = {}) {
  const at = (xs, f) => (Array.isArray(xs) ? xs : []).filter((x) => x && typeof x === 'object').map(f)
  const cond = (c) => clean(typeof c === 'string' ? c : c ? JSON.stringify(c) : '')
  return sha(JSON.stringify({
    a: at(def.activities, (a) => [String(a.id ?? ''), nameOf(a), clean(a.role), String(a.type || ''), modeOf(a), String(a.orchestration || ''), clean(a.description), clean(a.instruction),
      (Array.isArray(a.checkpoints) ? a.checkpoints : []).map((c) => clean(typeof c === 'string' ? c : c?.name || c?.text)), String(a.tool || '')]),
    s: at(def.sequences, (s) => [String(s.source || s.sourceRef || ''), String(s.target || s.targetRef || ''), cond(s.condition)]),
    g: at(def.gateways, (g) => [String(g.id ?? ''), String(g.type || '')]),
    e: at(def.events, (e) => [String(e.id ?? ''), String(e.type || '')]),
    r: at(def.roles, (r) => clean(r.name)),
  }), 16)
}

// What does not come over (shown before 적용): the form's layout, conditions in words or expressions, sub-processes, events between, scripts,
// loops, data mappings, due times, who-holds-a-role rules, the drawing's coordinates, gateways inside gateways and kinds of them the map
// has no word for. [{kind, at, text}]
export function lossyOf(def = {}) {
  const out = []
  const add = (kind, at, text) => { if (!out.some((x) => x.kind === kind && x.at === at)) out.push({ kind, at, text }) }
  const acts = activitiesOf(def)
  const seqs = Array.isArray(def.sequences) ? def.sequences : []
  const gws = (Array.isArray(def.gateways) ? def.gateways : []).filter((g) => g && /gateway/i.test(String(g.type || '')))
  const gwIds = new Set(gws.map((g) => String(g.id)))
  // a node by the name a person reads (an activity's, a gateway's, an event's), else its id
  const actName = new Map([...(Array.isArray(def.events) ? def.events : []), ...gws, ...acts].filter((x) => x && typeof x === 'object').map((x) => [String(x.id), clean(x.name).slice(0, 60) || String(x.id)]))
  for (const a of acts) {
    const n = nameOf(a) || String(a.id)
    const type = String(a.type || '')
    if (!nameOf(a)) add('unnamed', String(a.id), `이름 없는 활동 「${a.id}」${eun(String(a.id))} 옮기지 않아요.`)
    if (/^formHandler:/.test(String(a.tool || ''))) add('form', n, `「${n}」의 양식 칸 배치는 옮기지 않아요 — 양식은 일 정의에서 다시 골라요.`)
    if (/script/i.test(type)) add('script', n, `「${n}」${eun(n)} 스크립트 활동이에요 — 지도에서는 사람 단계로 옮겨요.`)
    if (/call|subprocess/i.test(type)) add('subprocess', n, `「${n}」${eun(n)} 다른 프로세스를 부르는 활동이에요 — 그 프로세스는 따로 옮겨요.`)
    const props = J(a.properties)
    if (props.loopCharacteristics || props.multiInstance || a.loopCharacteristics || a.multiInstance || /loop|multi/i.test(type)) add('loop', n, `「${n}」의 반복 · 다중 인스턴스는 옮기지 않아요.`)
    if ((Array.isArray(a.inputData) && a.inputData.length) || (Array.isArray(a.inputMapping) && a.inputMapping.length)) add('data', n, `「${n}」${fin(n) ? '이' : '가'} 받는 데이터 연결은 옮기지 않아요.`)
    if ((Number(a.duration) > 1) || a.dueDate || a.dueTime) add('due', n, `「${n}」의 기한(${a.dueDate || a.dueTime || `${a.duration}일`})은 옮기지 않아요.`)
    if (Array.isArray(a.attachedEvents) && a.attachedEvents.length) add('event', n, `「${n}」에 붙은 이벤트(타이머 · 메시지)는 옮기지 않아요.`)
    if (isAgentAct(a) && a.orchestration && !/deep|cli|claude|pgpt-pro/i.test(String(a.orchestration))) add('agent_kind', n, `「${n}」의 에이전트(${a.orchestration})는 업무 에이전트가 맡아요.`)
  }
  if (Array.isArray(def.data) && def.data.length) add('data', '*', `프로세스 변수 ${def.data.length}개는 옮기지 않아요 — 금액 갈림은 건의 금액으로 읽어요.`)
  for (const s of seqs) {
    const c = typeof s?.condition === 'string' ? clean(s.condition) : ''
    const from = String(s?.source || s?.sourceRef || ''), to = String(s?.target || s?.targetRef || '')
    const at = `${actName.get(from) || from} → ${actName.get(to) || to}`
    if (c && whenOfText(c).text) add('text_cond', at, `갈림 조건 「${c}」${eun(c)} 글로 남아요 — 건마다 그 글을 읽어 길을 골라요.`)
    const fn = J(s?.properties).conditionFunction
    if (fn) add('expression', at, `조건식 「${clean(fn).slice(0, 80)}」${eun(clean(fn).slice(0, 80))} 옮기지 않아요.`)
    if (gwIds.has(from) && gwIds.has(to)) add('deep_gateway', at, '갈림 안의 갈림은 한 번의 갈림으로 펴서 옮겨요.')
  }
  for (const g of gws) {
    const kind = String(g.type || '')
    const n = clean(g.name) || String(g.id)
    if (!/exclusive|parallel/i.test(kind)) add('gateway_kind', n, `「${n}」(${kind})${eun(kind)} 하나만 고르는 갈림으로 옮겨요.`)
    if (/parallel/i.test(kind) && seqs.filter((s) => String(s?.source || s?.sourceRef) === String(g.id)).length > 2) add('parallel_many', n, `「${n}」의 셋 이상 나란히 가는 길은 두 개만 나란히 옮겨요.`)
  }
  const events = (Array.isArray(def.events) ? def.events : []).filter((e) => e && typeof e === 'object')
  for (const e of events) if (!/^(start|end)/i.test(String(e.type || '')) || e.eventType) add('event', clean(e.name) || String(e.id), `이벤트 「${clean(e.name) || e.id}」(${e.type || e.eventType})${eun(String(e.type || e.eventType || ''))} 옮기지 않아요.`)
  if (events.filter((e) => /^start/i.test(String(e.type || ''))).length > 1) add('event', '*', '시작 이벤트가 여럿이에요 — 첫 시작에서만 시작해요.')
  if (Array.isArray(def.subProcesses) && def.subProcesses.length) add('subprocess', '*', `서브프로세스 ${def.subProcesses.length}개는 옮기지 않아요.`)
  for (const r of Array.isArray(def.roles) ? def.roles : []) {
    const n = clean(r?.name)
    const ep = [].concat(r?.endpoint || []).filter(Boolean)
    if (n && (clean(r.resolutionRule) || ep.length)) add('role_rule', n, `「${n}」${eul(n)} 누가 맡는지(${clean(r.resolutionRule) || '정의에 적은 사람'})는 옮기지 않아요 — 설정의 팀 · 역할 담당자가 맡아요.`)
  }
  add('layout', '*', '그림의 자리(좌표)는 옮기지 않아요 — 지도가 다시 그려요.')
  return out
}

// A definition → {ops: [new_process], merges, lanes, drafts, activityMap, lossy}. The steps and ways as a chat draft's contract reads them
// (editmap.js opsFromContract: through gateways, an amount when a condition reads as one, side by side for a parallel gateway); what
// Classic says of who does a step is kept — an agent's step keeps its role (its lane), a draft mode is AI 초안 먼저.
export function classicOps(row) {
  const def = row?.definition || {}
  const acts = activitiesOf(def)
  const name = clean(row?.name || def.processDefinitionName || row?.id).slice(0, 40)
  const [np] = opsFromContract({ processDefinition: { ...def, elements: undefined, processDefinitionName: name, description: clean(row?.description || def.description) } })
  const byName = new Map()
  for (const a of acts) { const n = nameOf(a); if (n) { if (!byName.has(n)) byName.set(n, []); byName.get(n).push(a) } }
  np.args.steps = np.args.steps.map((s) => {
    const a = byName.get(s.name)?.[0]
    if (!a) return s
    const role = clean(a.role).slice(0, 40)
    return { ...s, role: role || s.role, runner: modeOf(a) === 'draft' ? 'draft' : s.runner }
  })
  const fix = normFix(np)
  const ops = fix ? [fix] : []
  const steps = fix?.args.steps || []
  // the same name twice in one definition: one step on the map (its ways together)
  const merges = [...byName].filter(([, list]) => list.length > 1).map(([n, list]) => ({ kind: 'same_name', name: n, from: list.map((a) => String(a.id)),
    text: `같은 이름의 활동 ${list.length}개(「${n}」)가 한 일로 합쳐져요.` }))
  // a role whose every activity is an agent's: its lane's draft (사람 / AI 초안 먼저 / AI 끝까지 — lanes.js)
  const byRole = new Map()
  for (const a of acts) { const r = clean(a.role).slice(0, 40); if (r) { if (!byRole.has(r)) byRole.set(r, []); byRole.get(r).push(a) } }
  const lanes = []
  for (const [role, list] of byRole) {
    if (!list.every(isAgentAct)) continue
    lanes.push({ role, mode: list.every((a) => modeOf(a) === 'draft') ? 'draft' : 'complete', agents: agentsOfOrch(list.find((a) => a.orchestration)?.orchestration) })
  }
  // the task definitions' drafts: what Classic wrote of the work (description · instruction · checkpoints · skills · who does it)
  const drafts = []
  for (const s of steps) {
    const list = byName.get(s.name) || []
    const a = list[0]
    if (!a) continue
    const description = clean(a.description).slice(0, 300)
    const instruction = String(a.instruction || '').trim().slice(0, 4000)
    const checkpoints = uniq(list.flatMap((x) => (Array.isArray(x.checkpoints) ? x.checkpoints : []).map((c) => clean(typeof c === 'string' ? c : c?.name || c?.text)).filter(Boolean))).slice(0, 20)
    const skills = uniq(list.flatMap((x) => (Array.isArray(x.skills) ? x.skills : []).map((k) => clean(typeof k === 'string' ? k : k?.name)).filter(Boolean))).slice(0, 12)
    if (!description && !instruction && !checkpoints.length && !skills.length && (s.runner || 'person') === 'person') continue
    const front = { name: s.name, kind: 'task', ...(s.role ? { role: s.role } : {}), ...(description ? { description } : {}), ...(s.runner && s.runner !== 'person' ? { runner: s.runner } : {}),
      ...(skills.length ? { skills } : {}), ...(checkpoints.length ? { checkpoints } : {}), classic: String(row?.id ?? ''), classic_activity: String(a.id ?? '') }
    drafts.push({ task: s.name, md: toDefinition(front, instruction || `## 하는 일\n1. ${s.name}${description ? ` — ${description}` : ''}`) })
  }
  const activityMap = Object.fromEntries(acts.filter((a) => nameOf(a) && steps.some((s) => s.name === nameOf(a))).map((a) => [String(a.id), nameOf(a)]))
  return { ops, merges, lanes, drafts, activityMap, lossy: lossyOf(def) }
}

// the company's own steps a moved step becomes (the same name on the map — its definition and records are shared)
export function companyMerges(steps = [], matched = [], company = new Set()) {
  const said = new Map(matched.map((m) => [m.task, m.said]))
  return steps.filter((s) => company.has(s.name)).map((s) => ({ kind: 'company', name: said.get(s.name) || s.name, task: s.name,
    text: `회사 지도에 이미 있는 일 「${s.name}」${gwa(s.name)} 같은 일이 돼요 — 일 정의와 기록을 함께 써요.` }))
}

// ---------- reading ----------
export async function defRow(id) {
  if (!ID.test(String(id || ''))) return null
  const [r] = await q(`select id, name, description, type, definition, isdeleted, saved_at from proc_def where tenant_id=$1 and id=$2 and not coalesce(isdeleted,false)`, [T(), String(id)])
  return isClassic(r) ? r : null
}
async function linksOf(ids = null) {
  const rows = await q(`select proc_def_id, proc_key, def_hash, state, at from pro_def_links where tenant_id=$1 and ($2::text[] is null or proc_def_id = any($2))`, [T(), ids]).catch(() => [])
  return new Map(rows.map((r) => [r.proc_def_id, r]))
}
const linkView = (link, hash) => (link && link.state !== 'removed'
  ? { linked: true, stale: link.state === 'stale' || link.def_hash !== hash, proc: link.proc_key, linkedAt: link.at }
  : { linked: false, stale: false, proc: null })

// GET /ontology/classic
export async function listClassic() {
  const rows = await q(`select id, name, description, type, definition, saved_at from proc_def
                        where tenant_id=$1 and not coalesce(isdeleted,false) and coalesce(type,'') <> 'dmn' and id not like 'onto\\_%'
                          and (case when jsonb_typeof(definition->'activities') = 'array' then jsonb_array_length(definition->'activities') else 0 end) > 0
                        order by saved_at desc nulls last limit 300`, [T()])
  const links = await linksOf()
  return {
    defs: rows.filter(isClassic).map((r) => ({ id: r.id, name: r.name || r.id, description: clean(r.description || r.definition?.description).slice(0, 200), steps: activitiesOf(r.definition).length,
      savedAt: r.saved_at || null, ...linkView(links.get(r.id), defHash(r.definition)) })),
    max: RUN_MAX,
  }
}

// POST /ontology/classic/plan {ids} — nothing is written
export async function planClassic(me, { ids = [] } = {}) {
  const list = idsOf(ids)
  if (!list.length) throw err(400, '옮길 정의를 골라 주세요.')
  if (list.length > RUN_MAX) throw err(400, `미리 보기는 한 번에 ${RUN_MAX}개까지예요.`)
  const g = await readGraph({})
  const company = new Set(g.tasks.filter((t) => t.kind !== 'habit').map((t) => t.key))
  const withDef = new Set(g.tasks.filter((t) => t.definition_md).map((t) => t.key))
  const R = { ...(await editRules()), maxSteps: STEP_MAX }
  const links = await linksOf(list)
  const plans = []
  for (const id of list) {
    const row = await defRow(id)
    if (!row) { plans.push({ id, missing: true, ops: [], lossy: [], merges: [], why: '정의를 찾지 못했어요(지웠거나 옮길 수 없는 정의).' }); continue }
    const c = classicOps(row)
    const checked = await checkOps({ kind: 'new', raw: c.ops, company, R })
    const np = checked.ok.find((x) => x.op === 'new_process')
    const steps = np?.args.steps || []
    const final = new Map((checked.matched || []).map((m) => [m.said, m.task]))
    plans.push({
      id, name: row.name || id, key: classicKey(T(), id), ...linkView(links.get(id), defHash(row.definition)),
      ops: checked.ok.map(({ op, args, label }) => ({ op, args, label })), refused: checked.refused, matched: checked.matched,
      lossy: c.lossy, merges: [...c.merges, ...companyMerges(steps, checked.matched, company)], lanes: c.lanes,
      drafts: c.drafts.map((d) => ({ task: final.get(d.task) || d.task, kept: withDef.has(final.get(d.task) || d.task) })),
      steps: steps.length, after: previewOf({ kind: 'new', ok: checked.ok, g }).after,
    })
  }
  const { isAdmin } = await import('./service.js')
  return { plans, canApply: await isAdmin(me).catch(() => false) }
}

// ---------- 적용 (a job) ----------
// POST /ontology/classic/apply {ids} → {job}: a running job of the company takes these ids into its queue (one job per company at a time)
export async function startClassic(me, { ids = [] } = {}) {
  const { isAdmin } = await import('./service.js')
  if (!(await isAdmin(me))) throw err(403, '옮기기는 관리자만 할 수 있어요.')
  const list = idsOf(ids).slice(0, QUEUE_MAX)
  if (!list.length) throw err(400, '옮길 정의를 골라 주세요.')
  const tenant = T()
  await q(`update pro_onto_jobs set status='failed', error='멈춘 작업이에요 — 다시 옮겨 주세요.', finished_at=now()
           where tenant_id=$1 and kind='classic' and status='running' and coalesce((detail->>'beat')::timestamptz, started_at) < now() - make_interval(mins => $2)`, [tenant, STALE_MIN])
  for (let i = 0; i < 3; i++) {
    const [run] = await q(`update pro_onto_jobs set detail = jsonb_set(detail, '{queue}', coalesce(detail->'queue', '[]'::jsonb) || $2::jsonb), total = total + $3
                           where tenant_id=$1 and kind='classic' and status='running' returning id`, [tenant, JSON.stringify(list), list.length])
    if (run) return { job: run.id, queued: true }
    const [job] = await q(`insert into pro_onto_jobs (tenant_id, user_id, kind, total, detail) values ($1, $2, 'classic', $3, $4)
                           on conflict (tenant_id) where kind = 'classic' and status = 'running' do nothing returning id`,
    [tenant, /^[0-9a-f-]{36}$/i.test(String(me.id)) ? me.id : null, list.length, { queue: list, results: [], beat: new Date().toISOString(), by: me.email || String(me.id) }])
    if (job) {
      const { withTenant } = await import('../tenant.js')
      withTenant(tenant, () => runClassic(me, job.id))
        .catch(async (e) => {
          console.warn('[ontology] classic', e.message)
          await q(`update pro_onto_jobs set status='failed', error=$2, finished_at=now() where id=$1 and status='running'`, [job.id, String(e.message).slice(0, 500)]).catch(() => {})
        })
        .finally(() => { if (me?.id) emit(me.id, 'ontology', { job: job.id, kind: 'classic', tenant }) })
      return { job: job.id }
    }
  }
  throw err(409, '옮기는 작업을 시작하지 못했어요 — 잠시 뒤 다시 해 주세요.')
}

// the next ids out of the job's queue (the row locked, so an id added meanwhile is in this queue or the next); an empty queue ends the job
async function takeBatch(jobId) {
  const c = await pool.connect()
  try {
    await c.query('begin')
    const { rows: [j] } = await c.query(`select detail from pro_onto_jobs where id=$1 and status='running' for update`, [jobId])
    if (!j) { await c.query('rollback'); return null }
    const queue = Array.isArray(j.detail?.queue) ? j.detail.queue : []
    if (!queue.length) {
      await c.query(`update pro_onto_jobs set status='done', finished_at=now() where id=$1`, [jobId])
      await c.query('commit')
      return null
    }
    await c.query(`update pro_onto_jobs set detail = jsonb_set(detail, '{queue}', $2::jsonb) where id=$1`, [jobId, JSON.stringify(queue.slice(RUN_MAX))])
    await c.query('commit')
    return uniq(queue.slice(0, RUN_MAX))
  } catch (e) {
    await c.query('rollback').catch(() => {})
    throw e
  } finally { c.release() }
}

const LINE = {
  made: (r) => `「${r.name}」${eul(r.name)} 지도로 옮겼어요(일 ${r.steps}개).`, linked: (r) => `「${r.name}」${eul(r.name)} 이미 옮겼어요.`,
  stale: (r) => `「${r.name}」${eun(r.name)} 옮긴 뒤 정의가 바뀌었어요 — 지도는 그대로예요.`, missing: (r) => `「${r.id}」 정의를 찾지 못했어요.`, failed: (r) => `「${r.name || r.id}」${eul(r.name || r.id)} 옮기지 못했어요 — ${r.why}`,
}
export async function runClassic(me, jobId) {
  const { sayer } = await import('./feed.js')
  const say = sayer(jobId, 120)
  for (;;) {
    const batch = await takeBatch(jobId)
    if (!batch) return
    for (const id of batch) {
      let r
      try { r = await moveOne(me, id) } catch (e) {
        if (!e.status) console.warn('[ontology] classic', id, e.message)
        r = { id, state: 'failed', why: e.status ? e.message : '처리하지 못했어요.' }
      }
      await q(`update pro_onto_jobs set done = done + 1, found = found + $2,
                 detail = jsonb_set(jsonb_set(detail, '{results}', coalesce(detail->'results', '[]'::jsonb) || $3::jsonb), '{beat}', to_jsonb(now()))
               where id=$1`, [jobId, r.state === 'made' ? 1 : 0, JSON.stringify([r])])
      await say(LINE[r.state](r), r.state)
    }
  }
}

// one definition onto the map (or nothing, when it is there already)
export async function moveOne(me, id) {
  const row = await defRow(id)
  if (!row) return { id, state: 'missing' }
  const name = clean(row.name) || id
  const hash = defHash(row.definition)
  const [link] = await q(`select proc_key, def_hash, state from pro_def_links where tenant_id=$1 and proc_def_id=$2`, [T(), id])
  if (link && link.state !== 'removed') {
    const changed = link.def_hash !== hash
    const state = changed ? 'stale' : 'linked'
    if (state !== link.state) await q(`update pro_def_links set state=$3 where tenant_id=$1 and proc_def_id=$2`, [T(), id, state])
    return { id, name, state, proc: link.proc_key }
  }
  const c = classicOps(row)
  if (!c.ops.length) return { id, name, state: 'failed', why: '옮길 단계가 없어요.' }
  const key = classicKey(T(), id)
  const a = await applyEdit(me, { words: `Classic 정의 「${name}」에서 옮김`, ops: c.ops, source: 'classic', key, maxSteps: STEP_MAX, reason: `Classic 정의에서 옮김 — ${name}` })
  const renamed = new Map((a.matched || []).map((m) => [m.said, m.task]))
  const final = (n) => renamed.get(n) || n
  const drafts = await writeDrafts(me, c.drafts.map((d) => ({ ...d, task: final(d.task) })))
  const lanes = await writeLanes(me, a.proc.key, c.lanes)
  const activityMap = Object.fromEntries(Object.entries(c.activityMap).map(([k, v]) => [k, final(v)]))
  await q(`insert into pro_def_links (tenant_id, proc_def_id, proc_key, def_hash, activity_map, lossy, state, by_user) values ($1,$2,$3,$4,$5,$6,'linked',$7)
           on conflict (tenant_id, proc_def_id) do update set proc_key=excluded.proc_key, def_hash=excluded.def_hash, activity_map=excluded.activity_map, lossy=excluded.lossy,
             state='linked', by_user=excluded.by_user, at=now()`,
  [T(), id, a.proc.key, hash, JSON.stringify(activityMap), JSON.stringify(c.lossy), me.email || String(me.id)])
  return { id, name, state: 'made', proc: a.proc.key, steps: (a.steps || []).length, drafts, lanes, lossy: c.lossy.length }
}

// the task definitions' drafts, only where a step has none yet (a company step with its own definition keeps it)
async function writeDrafts(me, drafts) {
  if (!drafts.length) return 0
  const keys = uniq(drafts.map((d) => d.task))
  const has = new Map((await cypher('UNWIND $keys AS k MATCH (t:Task {key:k}) RETURN t.key AS key, t.definition_md AS md', { keys })).map((r) => [r.key, !!r.md]))
  let n = 0
  for (const d of drafts) {
    if (!has.has(d.task) || has.get(d.task)) continue
    const p = await taskDefinition(d.task, { definition_md: d.md })
    await cypher(`MATCH (t:Task {key:$key}) SET t.definition_md=$md, t.skills=$skills, t.checkpoints=$cp, t.outputs=$outs, t.autonomy=$aut`,
      { key: d.task, md: d.md, skills: p.skills, cp: JSON.stringify(p.checkpoints), outs: JSON.stringify(p.outputs), aut: p.autonomy },
      { actor: me.email || String(me.id), reason: 'Classic 정의에서 옮긴 일 정의 초안' })
    has.set(d.task, true)
    n++
  }
  return n
}

// the agent roles' lane drafts through track A's lanes.js (setLane — the same as PUT /ontology/processes/:proc/lanes); a server without it
// keeps them in the preview only
async function writeLanes(me, procKey, lanes) {
  if (!lanes.length) return { set: 0 }
  const L = await import('./lanes.js').catch(() => null)
  if (typeof L?.setLane !== 'function') return { set: 0, pending: lanes.length }
  let set = 0
  for (const l of lanes) {
    try { await L.setLane(me, procKey, { role: l.role, scope: 'process', mode: l.mode, agents: l.agents, reason: 'Classic 정의에서 옮긴 레인 초안' }); set++ } catch (e) { console.warn('[ontology] classic lane', l.role, e.message) }
  }
  return { set }
}

