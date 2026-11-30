// 정식 프로세스 화면(지도 · BPMN · 레인 · 체크포인트(완료 기준) · 시뮬레이션 · 채택 — 녹화 rec-1815, 계약 contracts.md)의 순수 도우미.
// 화면 말 · 순서 바꾸기 · 목록 다듬기 · BPMN 요소 ↔ 레인 · 일 · 시뮬레이션 칠하기. Vue 없이 — server/test/ontology-formalview.test.js 가 부른다.

// ---------- 에이전트 ----------
// 계약의 에이전트 이름(agents[] 값) → 화면 이름. 목록 순서 = 우선순위(앞이 먼저)
export const AGENT_KO = {
  'local:claude-code': 'Claude Code', 'local:codex': 'Codex', 'local:openhands': 'OpenHands',
  onto: '업무 에이전트', deepagents: 'deepagents', cliagents: 'Claude Code (서버)',
}
export const LOCAL_AGENTS = ['local:claude-code', 'local:codex', 'local:openhands']
export const SERVER_AGENTS = ['onto', 'deepagents', 'cliagents']
// deepagents · cliagents 는 1순위로 못 둔다(2순위부터 — 서버가 400)
export const NOT_FIRST = new Set(['deepagents', 'cliagents'])
export const isLocal = (a) => String(a || '').startsWith('local:')
export function agentLabel(id, catalog = null) {
  const c = catalog && [...(catalog.local || []), ...(catalog.server || [])].find((x) => x.id === id)
  return c?.label || AGENT_KO[id] || String(id || '').replace(/^local:/, '')
}
// 지금 돌릴 수 있는 컴퓨터 수(로컬 CLI 만 — 서버 에이전트는 null)
export function devicesOf(id, catalog = null) {
  if (!isLocal(id)) return null
  return Number((catalog?.local || []).find((x) => x.id === id)?.devices || 0)
}
// 우선순위 목록의 문제(저장 전에 막는 것): 1순위 deepagents · cliagents, 같은 것 두 번
export function agentProblem(list = []) {
  if (list.length && NOT_FIRST.has(list[0])) return `「${agentLabel(list[0])}」는 1순위로 못 둬요 — 2순위부터 둘 수 있어요.`
  if (new Set(list).size !== list.length) return '같은 에이전트가 두 번 들어 있어요.'
  return ''
}
// 순서 바꾸기(끌어 놓기 · 위아래 단추): from 자리의 것을 to 자리로
export function moveItem(list = [], from, to) {
  const a = [...list]
  if (from < 0 || from >= a.length || to < 0 || to >= a.length || from === to) return a
  const [x] = a.splice(from, 1)
  a.splice(to, 0, x)
  return a
}
// 더할 수 있는 에이전트(목록에 아직 없는 것): 로컬 CLI 먼저, 그다음 서버
export function addableAgents(list = [], catalog = null) {
  const have = new Set(list)
  const local = (catalog?.local?.length ? catalog.local.map((x) => x.id) : LOCAL_AGENTS)
  const server = (catalog?.server?.length ? catalog.server.map((x) => x.id) : SERVER_AGENTS)
  return [...local, ...server].filter((id, i, all) => !have.has(id) && all.indexOf(id) === i)
}
// 고른 에이전트 앞에서 건너뛴 까닭(pickAgent tried[].why)
export const WHY_KO = {
  no_device: '담당자 컴퓨터가 없거나 꺼져 있어요',
  disabled: '그 컴퓨터가 일 받기를 꺼 뒀어요',
  not_installed: '그 컴퓨터에 설치돼 있지 않아요',
  not_runnable: '설치됐지만 돌릴 수 없어요(로그인 필요)',
  not_first: '1순위로는 못 둬요 — 2순위부터',
  unknown: '모르는 에이전트예요',
  offline: '시뮬레이션에서 꺼 둔 컴퓨터예요',
}
export const whyKo = (w) => WHY_KO[w] || String(w || '')

// ---------- 레인 ----------
// 누가(레인 mode): 사람 / AI 초안 먼저 / AI 끝까지
export const MODES = [
  { key: 'person', ko: '사람', tip: '이 레인의 일은 사람이 해요. 에이전트는 부르지 않아요.' },
  { key: 'draft', ko: 'AI 초안 먼저', tip: '에이전트가 초안을 먼저 만들고, 사람이 확인하고 내요.' },
  { key: 'complete', ko: 'AI 끝까지', tip: '에이전트가 끝까지 하고 결과로 단계를 끝내요. 체크포인트를 못 채우면 사람에게 넘겨요.' },
]
// (null = 레인에 정하지 않음 — 단계마다 일 정의대로)
export const modeKo = (m) => MODES.find((x) => x.key === m)?.ko || (m == null ? '일 정의대로' : '사람')
export const MODE_NONE_TIP = '레인에 정하지 않았어요 — 단계마다 일 정의대로 해요(정의가 없으면 사람).'
// 어디서 온 설정인가(laneOf from)
export const FROM_KO = { task: '이 일에 직접 정함', process: '이 프로세스에서 정함', company: '회사 기본을 따름' }
export const fromKo = (f) => FROM_KO[f] || '아직 정하지 않았어요 — 사람이 해요'
export const nameOf = (p) => (typeof p === 'string' ? p : p?.name || p?.email || '')
// 레인 머리 배지(BPMN 레인 · 레인 목록): 사람 / 에이전트 순서 · 폴더 n. 경고(warn 은 그 까닭):
//   서버가 준 것(no_person 맡을 사람 없음 · several 건마다 골라야 함 · no_agent 돌릴 에이전트 없음), 그리고 서버가 경고하지 않는 것 —
//   모든 단계를 서버 에이전트가 끝까지 하는 레인(AI 끝까지)에 사람이 없으면 체크포인트를 못 채웠을 때 넘길 사람이 없다(no_handoff).
//   업무 에이전트 레인(kind agent) · 요청 접수 레인(kind starter)은 사람이 없어도 된다.
const WHO_WARN = { no_person: '맡을 사람 없음', no_handoff: '넘길 사람 없음' }
export function laneBadge(lane = {}, catalog = null) {
  const people = (lane.people || []).map(nameOf).filter(Boolean)
  // (a lane people do: its agent list is not used — not shown, even when an older setting kept one)
  const agents = lane.mode === 'person' ? [] : laneAgents(lane).map((a) => agentLabel(a, catalog))
  const folders = Array.isArray(lane.folders) ? lane.folders.length : Number(lane.folders || 0)
  const kind = lane.kind || 'person'
  let warn = typeof lane.warn === 'string' ? lane.warn : lane.warn ? 'no_person' : ''
  if (!warn && kind === 'person' && !people.length) warn = lane.mode === 'complete' && (lane.agents || []).length && (lane.agents || []).every((a) => !isLocal(a)) ? 'no_handoff' : 'no_person'
  const who = kind === 'starter' ? '건을 시작한 사람' : kind === 'agent' && !people.length ? 'AI 가 해요'
    : people.length ? (people.length > 2 ? `${people.slice(0, 2).join(' · ')} +${people.length - 2}` : people.join(' · ')) : WHO_WARN[warn] || '맡을 사람 없음'
  return {
    who, agents: agents.join(' → '), folders,
    mode: lane.mode && lane.mode !== 'person' && kind !== 'agent' ? modeKo(lane.mode) : '',
    warn: !!warn, why: warn, note: warn === 'several' ? '건마다 골라요' : warn === 'no_agent' ? '돌릴 에이전트 없음' : '',
  }
}
// 레인의 에이전트 순서 — 「사람」 레인은 에이전트를 부르지 않는다(예전 설정에 목록이 남아 있어도 보이지 않는다)
export const laneAgents = (lane = {}) => (lane?.mode === 'person' ? [] : lane?.agents || [])

// ---------- 단계 패널의 「누가」 ----------
// 레인 mode ↔ 일 정의 runner
export const RUNNER_OF_MODE = { person: 'person', draft: 'draft', complete: 'agent' }
const RUNNERS = ['person', 'draft', 'agent']
const asRunner = (m) => (RUNNERS.includes(m) ? m : RUNNER_OF_MODE[m] || null)
// 실제로 돌 「누가」(server lanes.js laneFor → stepPlan): 서버가 effectiveMode 를 주면 그것. 아니면 — 이 일이 스스로 정한 일(lane: own · 제
// 로컬 CLI)이거나 레인에 정한 mode 가 없으면 일 정의의 runner, 프로세스 · 회사 레인에 mode 가 있으면 그 레인의 mode(이 일의 runner 는 쓰이지
// 않는다). → {mode: 'person'|'draft'|'agent', fromLane}  fromLane: 레인이 정한다 — 「누가」를 이 일에서 바꿔도 소용없다
export function stepRunner({ runner = 'person', own = false, lane = null, effective = null } = {}) {
  const fromLane = !own && !!lane?.mode && (lane.from === 'process' || lane.from === 'company')
  const mode = asRunner(effective) || (fromLane ? asRunner(lane.mode) : asRunner(runner)) || 'person'
  return { mode, fromLane }
}

// 단계 패널의 레인(검토 N6): 이 일이 실제로 도는 레인 — 레인마다의 steps[](GET …/lanes: 서버가 그 프로세스의 흐름으로 센 일, 「역할 바꾸기」로
// 고친 역할 · 역할 없는 일의 「담당자」 레인까지)에서 일 키로 찾고, 없으면(steps 를 주지 않는 예전 응답) 그 일의 역할 이름(비면 「담당자」)으로
export function laneOfTask(lanes = [], key = '', role = '') {
  const list = Array.isArray(lanes) ? lanes : []
  const name = String(role || '').trim() || '담당자'
  return list.find((l) => (l?.steps || []).some((s) => s?.task === key)) || list.find((l) => l?.role === name) || null
}

// BPMN 의 레인 요소 → 레인: 이름(label · role)이 맞는 것, 없으면 Lane_i 의 i 번째(createBpmnXml 은 역할 순서대로 Lane_0, Lane_1 …)
export function laneForElement(lanes = [], el = {}) {
  const name = String(el.name || '').trim()
  if (name) {
    const hit = lanes.find((l) => String(l.label || '').trim() === name) || lanes.find((l) => String(l.role || '').trim() === name)
      || lanes.find((l) => l.role && name.startsWith(`${l.role} `))
    if (hit) return hit
  }
  const m = /^Lane_(\d+)$/.exec(String(el.id || ''))
  return m ? lanes[Number(m[1])] || null : null
}
// 레인 → 그 레인의 BPMN 요소 id(배지 · 경고색을 붙일 곳): 이름으로 찾은 요소, 없으면 Lane_i
export function laneElementIds(lanes = [], elements = []) {
  const out = new Map()
  const laneEls = elements.filter((e) => /lane/i.test(e.type || '') || /^Lane_/.test(e.id || ''))
  lanes.forEach((l, i) => {
    const byName = laneEls.find((e) => laneForElement([l], { name: e.name }) === l)
    const id = byName?.id || laneEls.find((e) => e.id === `Lane_${i}`)?.id
    if (id) out.set(l.role, id)
  })
  return out
}
// 일 ↔ BPMN 요소(bpmn 응답 tasks[{key, elementId}])
export const taskForElement = (tasks = [], id) => tasks.find((t) => t.elementId === id)?.key || null
export const elementForTask = (tasks = [], key) => tasks.find((t) => t.key === key)?.elementId || null

// ---------- 목록(체크포인트 — 완료 기준, 목록 하나: 서버 lib/ontology/checkpoints.js) ----------
// 서버와 같은 다듬기: 앞뒤 공백 없애고, 빈 것 · 같은 것 빼고, 최대 max 개(고칠 때 LIST_MAX 20) · 200자
export const LIST_MAX = 20
// (PI-06) 옛 완료 기준을 합친 목록은 20개를 넘을 수 있다 — 읽을 때는 READ_MAX 까지 자르지 않고 보이고, 「줄여 주세요」로 알린다
export const READ_MAX = 40
export function cleanList(list = [], max = LIST_MAX) {
  const out = []
  for (const x of list || []) {
    const s = String(x ?? '').replace(/\s+/g, ' ').trim().slice(0, 200)
    if (s && !out.includes(s)) out.push(s)
    if (out.length >= max) break
  }
  return out
}
export const sameList = (a = [], b = [], max = READ_MAX) => JSON.stringify(cleanList(a, max)) === JSON.stringify(cleanList(b, max))
// 단계 패널: 20개를 넘는 목록(옛 완료 기준을 합치며 늘어난 것)은 줄이기 전에는 저장하지 않는다 → 알림 글 | ''
export const overText = (list = []) => (list.length > LIST_MAX ? `체크포인트가 ${list.length}개예요 — 옛 완료 기준을 합치며 늘었어요. ${LIST_MAX}개까지로 줄여 주세요(줄이기 전에는 저장하지 않아요).` : '')

// ---------- 시뮬레이션 ----------
// 한 걸음씩: 지나온 단계 done, 지금 단계 running(멈추는 곳이면 waiting), 남은 길 next — 같은 단계가 되풀이되면 지금 것이 이긴다
export function simMarkers(steps = [], tasks = [], cursor = -1) {
  const out = {}
  const rank = { running: 3, waiting: 3, done: 2, next: 1 }
  steps.forEach((s, i) => {
    const id = elementForTask(tasks, s.task) || s.elementId
    if (!id) return
    const st = i < cursor ? 'done' : i === cursor ? (s.stop ? 'waiting' : 'running') : 'next'
    if (!out[id] || rank[st] > rank[out[id]]) out[id] = st
  })
  return out
}
// 지도 쪽 칠(시뮬레이션은 지도 탭에서도 걷는다): 일 key → simdone · simrun · simwait · simnext (MapGraph mk-*). BPMN 의 관문 · 사건처럼
// 지도에 없는 걸음은 건너뛴다
const SIM_MK = { done: 'simdone', running: 'simrun', waiting: 'simwait', next: 'simnext' }
export function simTaskMarks(steps = [], cursor = -1) {
  const st = {}
  const rank = { running: 3, waiting: 3, done: 2, next: 1 }
  steps.forEach((s, i) => {
    if (!s.task) return
    const x = i < cursor ? 'done' : i === cursor ? (s.stop ? 'waiting' : 'running') : 'next'
    if (!st[s.task] || rank[x] > rank[st[s.task]]) st[s.task] = x
  })
  return new Map(Object.entries(st).map(([k, x]) => [k, SIM_MK[x]]))
}
// 걸리는 시간(분) → 「45분」 · 「약 3시간 20분」 · 「약 2일」
export function minutesKo(min) {
  const m = Math.round(Number(min) || 0)
  if (m <= 0) return ''
  if (m < 60) return `${m}분`
  if (m < 60 * 24) { const h = Math.floor(m / 60), r = m % 60; return r ? `약 ${h}시간 ${r}분` : `약 ${h}시간` }
  const d = Math.round((m / (60 * 24)) * 2) / 2
  return `약 ${d}일`
}
// 요약 한 줄의 조각(영어 모드 사전이 조각 단위로 옮긴다)
export const ENDED_KO = { end: '끝까지 감', cap: '단계가 너무 많아 멈춤', loop: '되풀이 상한에서 멈춤' }
export function simSummary(s = {}) {
  const parts = [...(s.steps ? [`단계 ${s.steps}개`] : []), `사람 ${s.people || 0}명`, `에이전트 ${s.agents || 0}번`, `멈춤 ${s.stops || 0}곳`]
  const t = minutesKo(s.minutes)
  if (t) parts.push(`예상 ${t}`)
  if (s.ended && ENDED_KO[s.ended]) parts.push(ENDED_KO[s.ended])
  return parts
}
// 경고 종류(B 가 정하는 kind) → 짧은 이름. 모르는 종류는 서버 글(text)만
export const WARN_KO = {
  no_person: '맡을 사람 없는 레인', several: '맡을 사람을 건마다 골라야 하는 레인', no_agent: '돌릴 에이전트 없는 단계', no_checkpoints: '체크포인트(완료 기준) 없는 단계',
  folder_unreadable: '읽을 수 없는 템플릿 폴더', no_condition: '조건 없는 갈림', loop: '되풀이 상한', no_handoff: '넘길 사람 없는 AI 레인',
}
// 서버가 경고하지 않는 것: 레인의 모든 단계를 서버 에이전트가 끝까지 하고(kind agent) 그 레인에 사람이 없으면, 체크포인트를 못 채운
// 초안을 넘길 사람이 없다
export function noHandoff(steps = []) {
  const lanes = new Map()
  for (const s of steps || []) {
    if (!s?.lane) continue
    const x = lanes.get(s.lane) || { all: true, person: false }
    const agentDone = s.kind ? s.kind === 'agent' : !!s.agent && !s.stop
    x.all &&= agentDone && !!s.agent && !isLocal(s.agent)
    x.person ||= !!s.person
    lanes.set(s.lane, x)
  }
  return [...lanes].filter(([, x]) => x.all && !x.person)
    .map(([lane]) => ({ kind: 'no_handoff', at: lane, text: `「${lane}」 레인은 AI 가 끝까지 하는데, 체크포인트를 못 채우면 넘길 사람이 없어요 — 설정의 팀 · 역할에서 사람을 정해 두세요.` }))
}
// 서버 경고 + 화면이 더하는 경고(같은 종류 · 같은 곳은 한 번)
export function allWarnings(sim) {
  const out = [...(sim?.warnings || [])]
  for (const w of noHandoff(sim?.steps || [])) if (!out.some((x) => x.kind === w.kind && x.at === w.at)) out.push(w)
  return out
}
export const warnKo = (k) => WARN_KO[k] || ''
// 같은 종류의 경고는 한 묶음으로(체크포인트 없는 단계 6개처럼) — 서버가 준 순서대로
export function groupWarnings(list = []) {
  const out = []
  for (const w of list || []) {
    const k = w?.kind || 'other'
    let g = out.find((x) => x.kind === k)
    if (!g) out.push(g = { kind: k, title: warnKo(k), items: [] })
    g.items.push({ at: w.at || '', text: w.text || warnKo(k) })
  }
  return out
}

// ---------- 사람 단계의 체크포인트(제출 화면 — Classic 처럼 모두 체크해야 낸다, PI-05) ----------
// 에이전트가 판단한 것 하나의 꼴 {met, unmet, notes}: checkpointCheck, 옛 결과면 doneCheck · checkpoints [{checkpoint, ok, note}] (서버
// checkpoints.js checkResultOf 와 같다)
export function checkResultOf(values) {
  const v = values && typeof values === 'object' ? values : {}
  const one = (x) => (x && typeof x === 'object' && (Array.isArray(x.met) || Array.isArray(x.unmet)) ? x : null)
  const a = one(v.checkpointCheck), b = one(v.doneCheck)
  const rows = Array.isArray(v.checkpoints) ? v.checkpoints.filter((x) => x && typeof x === 'object' && 'checkpoint' in x) : []
  if (!a && !b && !rows.length) return null
  const met = [], unmet = [], notes = {}
  const put = (item, ok, note) => {
    const c = String(item ?? '').replace(/\s+/g, ' ').trim()
    if (!c || met.includes(c) || unmet.includes(c)) return
    ;(ok ? met : unmet).push(c)
    if (note) notes[c] = String(note)
  }
  for (const x of [a, b].filter(Boolean)) {
    for (const c of x.met || []) put(c, true, x.notes?.[c])
    for (const c of x.unmet || []) put(c, false, x.notes?.[c])
  }
  for (const r of rows) put(r.checkpoint, r.ok === true, r.note)
  return { met, unmet, notes }
}
// 처음 체크: 에이전트 초안이 채웠다고 본 것(checkpointCheck.met)
export const checkInitial = (items = [], check = null) => (items || []).filter((d) => (check?.met || []).includes(d))
// 아직 체크하지 않은 체크포인트 — 하나라도 있으면 화면이 제출을 막는다(서버는 막지 않는다, Classic 과 같다)
export const uncheckedOf = (items = [], checked = []) => (items || []).filter((d) => !(checked || []).includes(d))
// 제출 values 에 싣기(체크포인트가 있을 때만 checkpointsChecked — 서버는 결과와 함께 남기기만 한다)
export function withChecked(values = {}, items = [], checked = []) {
  if (!(items || []).length) return values
  return { ...values, checkpointsChecked: (items || []).filter((d) => (checked || []).includes(d)) }
}

// ---------- 채택 ----------
// 채택 전 점검: 경고 수와, 관리자가 그래도 채택할 때 결정 기록에 남길 까닭
// 시뮬레이션 요청의 몸(검토 N8). 채택 전 점검(mode 'adopt')은 한 걸음씩 보기의 입력(시작 일 · 금액 · 꺼 둔 컴퓨터 · 단계)을 쓰지 않는다 — 서버가
// 자동으로 올릴 때 다시 거는 점검(routes/ontology.js adoptWarnings: simulateProcess {mode:'adopted', typical:false})과 같은 것만 보내야 화면과
// 서버의 경고 수가 같다(다르면 「점검한 뒤 경고가 늘었어요」 409 가 풀리지 않았다)
export const ADOPT_SIM = Object.freeze({ mode: 'adopted', typical: false })
export function simBody(mode, { start = '', amountMan = '', offline = [], allOff = false, stage = 'suggested' } = {}) {
  if (mode === 'adopt') return { ...ADOPT_SIM }
  const body = { start: start || undefined, offline: allOff ? true : offline?.length ? [...offline] : undefined, mode: stage }
  const n = Number(String(amountMan ?? '').replace(/,/g, ''))
  if (n > 0) body.amount = Math.round(n * 10000)
  return body
}
export function adoptCheck(sim) {
  const warnings = allWarnings(sim)
  return { ok: !warnings.length, n: warnings.length, reason: warnings.length ? `경고 ${warnings.length}개를 보고 채택: ${warnings.map((w) => w.text || warnKo(w.kind)).filter(Boolean).slice(0, 5).join(' / ')}` : '' }
}

// ---------- 새 프로세스의 재료 ----------
export const MATERIAL_KO = { document: '문서', procedure: '문서 절차', suggestion: '마이닝 추천', mail: '메일 스레드', classic: 'Classic 정의' }
// 서버가 재료로 다시 읽는 것(POST /ontology/edit/material {materials: [{kind, id}]}) — 문서 절차 · 문서 · 마이닝 추천 · 메일 스레드. 재료가
// 하나이고 말이 없으면 모델 없이 그 흐름을, 말이 있거나 재료가 여럿이면 모델이 모두 함께 읽는다. Classic 정의는 재료가 아니다(「Classic 정의」
// 가져오기 — 정의와 지도가 이어진다)
export const MATERIAL_KINDS = ['procedure', 'document', 'suggestion', 'mail']
export const MATERIALS_MAX = 5
// 새 프로세스 패널의 보내기 → {path, body}: 재료가 있으면 모두 참조로 재료 경로에, 없으면 말로 고치기(POST /ontology/edit/plan)
export function materialRequest(words = '', materials = []) {
  const said = String(words || '').trim()
  const refs = materialRefs((materials || []).filter((m) => MATERIAL_KINDS.includes(m?.kind))).slice(0, MATERIALS_MAX)
  if (refs.length) return { path: '/ontology/edit/material', body: { materials: refs, words: said } }
  return { path: '/ontology/edit/plan', body: { words: said || '새 프로세스를 그려 줘' } }
}
export const materialKey = (m) => `${m.kind}:${m.id}`
// 같은 것을 다시 누르면 빠지고, MATERIALS_MAX 개가 차면 더 넣지 않는다(넣지 못한 까닭은 화면이 말한다)
export function toggleMaterial(list = [], m) {
  const k = materialKey(m)
  if (list.some((x) => materialKey(x) === k)) return list.filter((x) => materialKey(x) !== k)
  return list.length >= MATERIALS_MAX ? list : [...list, m]
}
// 서버에는 참조만({kind, id}) — 이름 · 글은 서버가 다시 읽는다
export const materialRefs = (list = []) => list.map(({ kind, id }) => ({ kind, id }))

// ---------- Classic 옮기기 결과(작업의 detail.results) ----------
// 정의마다의 끝: 옮김(made) · 다시 옮김(reimported — 정의가 바뀐 뒤 다시 고른 것) · 이미 옮김(linked) · 정의가 바뀜(stale — 다시 고르지 않아
// 그대로) · 옮기지 못함(failed, 까닭) · 찾지 못함(missing). 이 요청의 정의마다 마지막 결과(같은 정의가 줄에 두 번 서면 나중 것).
// opts.req(검토 N4): 적용이 돌려준 이 요청의 id — 결과 · 줄의 항목 가운데 이 요청의 것만 본다(같은 정의를 앞서 다른 요청이 옮긴 결과 ·
// 실패는 이 요청의 것이 아니다). opts.queue · opts.batch(작업 행의 detail.queue · batch)를 주면, 이 요청의 정의가 줄에도 손에 든 것에도
// 결과에도 없을 때 그 결과는 밀려난 것(작업은 최근 결과 500개만 남긴다) — 기다리지 않고 gone(「결과가 너무 많아 일부만 남았어요」)
export const CLASSIC_STATE_KO = { made: '옮겼어요', reimported: '지금 정의대로 다시 옮겼어요', linked: '이미 옮겨져 있어요', stale: '정의가 바뀌었지만 그대로 뒀어요', failed: '옮기지 못했어요', missing: '정의를 찾지 못했어요', gone: '결과가 남지 않았어요' }
export const CLASSIC_TRIMMED_KO = '결과가 너무 많아 일부만 남았어요'
export function classicOutcome(results = [], ids = [], names = {}, { req = null, queue = null, batch = null } = {}) {
  const mine = (x) => !req || (x && typeof x === 'object' && x.req === req)
  const last = new Map()
  for (const r of Array.isArray(results) ? results : []) if (r && ids.includes(r.id) && mine(r)) last.set(r.id, r)
  const known = Array.isArray(queue) || Array.isArray(batch)
  const waiting = new Set([...(queue || []), ...(batch || [])].filter((x) => (typeof x === 'string' ? !req : mine(x))).map((x) => (typeof x === 'string' ? x : x?.id)))
  const rows = ids.map((id) => {
    const r = last.get(id) || { id, state: known && !waiting.has(id) ? 'gone' : 'pending' }
    return { id, name: r.name || names[id] || id, state: r.state, why: r.why || '', proc: r.proc || '', steps: r.steps || 0, text: CLASSIC_STATE_KO[r.state] || '기다리는 중' }
  })
  const n = (st) => rows.filter((r) => st.includes(r.state)).length
  return { rows, moved: n(['made', 'reimported']), reimported: n(['reimported']), linked: n(['linked']), stale: n(['stale']), failed: n(['failed', 'missing']), gone: n(['gone']),
    done: rows.every((r) => r.state !== 'pending'), all: rows.length > 0 && rows.every((r) => r.state === 'made' || r.state === 'reimported') }
}
// 지도 위 한 줄: 실제로 옮긴 것만 「옮겼어요」로 센다
export function classicNote(o) {
  const parts = []
  if (o.moved) parts.push(`Classic 정의 ${o.moved}개를 지도로 옮겼어요${o.reimported ? `(다시 옮김 ${o.reimported}개)` : ''} — 「제안」 단계예요. BPMN 으로 보고 레인을 정한 뒤 채택하세요.`)
  if (o.linked) parts.push(`${o.linked}개는 이미 옮겨져 있어요.`)
  if (o.stale) parts.push(`${o.stale}개는 정의가 바뀌었지만 그대로 뒀어요.`)
  if (o.failed) parts.push(`${o.failed}개는 옮기지 못했어요.`)
  if (o.gone) parts.push(`${CLASSIC_TRIMMED_KO} — ${o.gone}개는 결과를 볼 수 없어요.`)
  // (parts joined by 「 · 」: the English mode translates each part on its own — src/i18n/translate.js)
  return parts.join(' · ') || '옮긴 정의가 없어요.'
}

// ---------- Classic 옮기기 미리 보기 ----------
// opsFromContract 의 new_process 한 개 → 이름 · 단계 · 역할 · 길
export function classicPlanSummary(plan = {}) {
  const np = (plan.ops || []).find((o) => o.op === 'new_process')?.args || {}
  const steps = np.steps || []
  const roles = [...new Set(steps.map((s) => s.role).filter(Boolean))]
  return { name: np.name || plan.name || '', steps: steps.length, agents: steps.filter((s) => s.runner === 'agent').length, roles, ways: (np.ways || []).length, start: np.start || '', stepNames: steps.map((s) => s.name) }
}
// 잃는 것 · 같은 일로 봄: 글이면 그대로, 꼴이 있으면 읽을 수 있게
export const LOSSY_KO = {
  form_layout: '양식 칸 배치', text_condition: '글로 쓴 조건', subprocess: '서브프로세스', event: '이벤트', script: '스크립트', loop: '반복',
  multi_instance: '다중 인스턴스', data_mapping: '데이터 매핑', due: '기한', role_rule: '역할 규칙', layout: '좌표', deep_gateway: '깊은 게이트웨이',
}
export function lossyText(x) {
  if (typeof x === 'string') return x
  const what = LOSSY_KO[x?.kind] || x?.kind || ''
  const where = x?.at || x?.element || x?.name || ''
  return x?.text || [what, where && `「${where}」`].filter(Boolean).join(' ')
}
export function mergeText(x) {
  if (typeof x === 'string') return x
  if (x?.text) return x.text
  const into = x?.into || x?.task || x?.name || ''
  const from = (x?.from || x?.names || []).filter((n) => n && n !== into)
  return from.length ? `「${from.join('」 · 「')}」 → 「${into}」` : `「${into}」`
}

// ---------- 접어 둔 칸의 상태 기억(이 기기) ----------
export function readOpen(key, dflt = false, store = globalThis.localStorage) {
  try { const v = store?.getItem(key); return v == null ? dflt : v === '1' } catch { return dflt }
}
export function writeOpen(key, open, store = globalThis.localStorage) {
  try { store?.setItem(key, open ? '1' : '0') } catch { /* private window */ }
}
