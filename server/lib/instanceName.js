// 건(인스턴스) 이름 — Lite 는 이름을 짓지 않는다 (change instance-name-ai · completion instance-semantic-naming).
// 이름 짓기는 process-gpt completion 의 한 단계(polling_service/semantic_naming.py)가 맡는다:
//   - BPM 건: 시작 때 이름 언어만 넘긴다(lib/engine.js startProcess → /complete 의 name_language) — completion 의 polling 이 첫 제출값으로
//     「<프로세스> · <입력 요약>」을 짓는다. 영문판은 'en' 이라 영어 이름.
//   - 회사 지도에서 바로 도는 건(lib/ontology/mapengine.js startMapCase): 같은 단계를 POST /generate-name(kind instance · language)으로
//     부르고, AI 가 지은 이름(generated)일 때만 자리 표시 이름 대신 넣는다.
//   - 화면: 이름이 아직 기계적인 값이면 id 대신 「<프로세스> · <시작 시각>」을 보인다(instanceLabel). 기계적인지는 이름의 뜻을 규칙 ·
//     정규식으로 따지지 않고, 이 건에 대해 아는 값(비었음 · 정의 이름 · 정의 id · 인스턴스 id · 그 uuid 를 품은 옛 「<정의>_<uuid>」)과
//     같은지로만 본다 — completion 의 needs_instance_name 과 같은 비교.
import { config } from '../config.js'
import { q, ENGINE_TZ } from './supa.js'
import { L, lang, locale, withLang } from './lang.js'

// the uuid part of an instance id the engine made (<definition id>.<uuid>, onto-map.<uuid>)
export function idSuffix(instId) {
  const s = String(instId ?? '').trim()
  const i = s.lastIndexOf('.')
  return i >= 0 ? s.slice(i + 1) : ''
}

// a name the engine (or old engine code) put in mechanically — not a name to show
//   pattern: the definition's instanceNamePattern — a pattern that puts the id in the name is its author's choice
export function isMechanicalName(name, { instId = '', defId = '', procName = '', pattern = '' } = {}) {
  const n = String(name ?? '').trim()
  if (!n) return true
  const suffix = idSuffix(instId)
  const proc = String(procName ?? '').trim()
  const known = [proc, defId, instId, suffix, proc && suffix ? `${proc}_${suffix}` : ''].map((v) => String(v ?? '').trim()).filter(Boolean)
  if (known.includes(n)) return true
  return !!suffix && n.includes(suffix) && !String(pattern ?? '').trim()
}

// when the case started, as people read it (the engine's Seoul wall-clock time): 「12월 25일 14:05」 · 「Dec 25, 14:05」
export function startLabel(at) {
  const d = at instanceof Date ? at : at ? new Date(at) : null
  if (!d || Number.isNaN(d.getTime())) return ''
  const en = locale() === 'en-US'
  return new Intl.DateTimeFormat(locale(), { timeZone: ENGINE_TZ, month: en ? 'short' : 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(d)
}

// The name a screen shows for a case: its own name once it has a meaningful one; until then 「<process> · <start time>」 — never a raw id
export function instanceLabel({ name, instId = '', defId = '', procName = '', startedAt = null, pattern = '' } = {}) {
  if (!isMechanicalName(name, { instId, defId, procName, pattern })) return String(name).trim()
  const proc = String(procName ?? '').trim() || L('건', 'Case')
  const when = startLabel(startedAt)
  return when ? `${proc} · ${when}` : proc
}

// an instance row (bpm_proc_inst: proc_inst_name · proc_inst_id · proc_def_id · start_date) with its definition's name and name pattern
// (from def, or joined onto the row as def_name · name_pattern)
const knownOf = (inst, def = null) => ({
  instId: inst?.proc_inst_id || '', defId: inst?.proc_def_id || def?.id || '',
  procName: def?.name || inst?.def_name || '', pattern: def?.namePattern || inst?.name_pattern || '',
})
export const labelOf = (inst, def = null) => instanceLabel({ name: inst?.proc_inst_name, ...knownOf(inst, def), startedAt: inst?.start_date || null })

// The instance's conversation rooms (pro_threads kind 'process', one per person) are titled when they are made — often before the engine
// has named the case. Once the case has a meaningful name, a room whose title is still a stand-in takes it: a mechanical name, the
// 「<process> · <start time>」 label (in either language), or a title the caller knows it put there (stale — the map's provisional name,
// the request's subject). A title a person or a mail gave the room otherwise stays. Returns how many rooms were retitled.
export async function retitleThreads(inst, def = null, { stale = [] } = {}, deps = {}) {
  const name = String(inst?.proc_inst_name ?? '').trim()
  const known = knownOf(inst, def)
  if (!inst?.proc_inst_id || isMechanicalName(name, known)) return 0
  const qq = deps.q || q
  const rooms = await qq(`select id::text as id, title from pro_threads where kind='process' and ref=$1`, [inst.proc_inst_id]).catch(() => [])
  const placeholders = new Set([...stale.map((v) => String(v ?? '').trim()).filter(Boolean),
    ...['ko', 'en'].map((l) => withLang(l, () => instanceLabel({ name: '', ...known, startedAt: inst.start_date || null })))])
  const pick = rooms.filter((r) => { const t = String(r.title ?? '').trim(); return t !== name && (placeholders.has(t) || isMechanicalName(t, known)) })
  if (!pick.length) return 0
  // one update with its condition: a room whose title is still the one read — a title given meanwhile (a person, another server) stays
  const done = await qq(`update pro_threads t set title=$3 from unnest($1::uuid[], $2::text[]) as w(id, old)
                         where t.id = w.id and t.title is not distinct from w.old returning t.id::text as id`,
  [pick.map((r) => r.id), pick.map((r) => r.title ?? null), name.slice(0, 200)]).catch(() => [])
  return done.length
}

// ---------- the engine's naming step, for a case the map runs (no definition, no polling) ----------
// POST <completion>/generate-name {kind:'instance', source, process_name, language} → {name, generated}. Only a name the model made counts
// (generated: true) — an older completion without the flag, a model it cannot reach, or no completion at all leave the provisional name.
export async function nameByEngine({ procName = '', source = {}, language = lang(), pattern = '' } = {}, deps = {}) {
  const f = deps.fetch || globalThis.fetch
  const body = { kind: 'instance', source, process_name: String(procName || ''), language: language === 'en' ? 'en' : 'ko', ...(pattern ? { pattern } : {}) }
  try {
    const r = await f(`${config.completionUrl}/generate-name`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Forwarded-Host': `${config.tenantId}.process-gpt.local` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(deps.timeoutMs || 30_000),
    })
    if (!r.ok) return null
    const j = await r.json().catch(() => null)
    const name = String(j?.name ?? '').trim()
    return j?.generated === true && name ? name.slice(0, 120) : null
  } catch { return null }
}

// Name a case now: the engine's name goes in only while the case still has the provisional one it was made with (a name set meanwhile —
// by a person or another naming — stays); its rooms titled with a stand-in (staleTitles: what the caller put there) take it too.
// The new name, or null. At most NAMING_AT_ONCE namings run at once on this server — past that (a burst of mails starting cases) the
// provisional name stays: it already tells the cases apart.
const NAMING_AT_ONCE = 4
let naming = 0
export async function nameInstance({ instId, provisional, procName, source, language = lang(), pattern = '', staleTitles = [], keep = null }, deps = {}) {
  const src = Object.fromEntries(Object.entries(source || {}).filter(([, v]) => v != null && String(v).trim() !== ''))
  if (!instId || !Object.keys(src).length) return null
  if (naming >= (deps.atOnce ?? NAMING_AT_ONCE)) return null
  naming++
  try {
    const name = await nameByEngine({ procName, source: src, language, pattern }, deps)
    if (!name || name === provisional) return null
    // (kept as this server's before it is written: whoever reads the name in between knows it for one no person typed — mapengine.js nameFromIntake)
    if (keep) await keep(name)
    const qq = deps.q || q
    const [r] = await qq(`update bpm_proc_inst set proc_inst_name=$2, updated_at=now() where proc_inst_id=$1 and proc_inst_name is not distinct from $3
                          returning proc_inst_id, proc_inst_name, proc_def_id, start_date`, [instId, name, provisional ?? null]).catch(() => [])
    if (!r?.proc_inst_name) return null
    await retitleThreads(r, { name: procName }, { stale: [provisional, ...staleTitles] }, deps)
    return r.proc_inst_name
  } finally { naming-- }
}
