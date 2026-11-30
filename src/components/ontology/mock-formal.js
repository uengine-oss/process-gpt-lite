// 개발용 가짜 응답(?mock=…): 정식 프로세스 — 레인 · 단계 설정 · BPMN 탭 · 시뮬레이션 · Classic 옮기기 · 새 프로세스의 재료(녹화 rec-1815,
// 계약 scratchpad contracts.md). mock.js 가 부른다(개발 서버에서만 불러오므로 운영 빌드에는 들어가지 않는다). 서버(트랙 A · B)가 합쳐지면
// 이 파일이 흉내 내는 경로는 진짜가 답한다 — 이 파일은 화면을 만들고 찍어 보는 데만 쓴다.
//   GET|PUT /ontology/processes/:proc/lanes · PUT /ontology/tasks/:key/settings · GET /ontology/tasks/:key(일 패널)
//   GET /ontology/processes/:proc/bpmn · POST /ontology/processes/:proc/simulate
//   GET /ontology/classic · POST /ontology/classic/plan · POST /ontology/classic/apply(+ /ontology/jobs/:id)
//   GET /local-agents/catalog · GET /folders(템플릿 폴더) · GET|POST /ontology/documents · GET /mining/suggestions · GET /mail/cards
// 모양은 트랙 A · B 의 최종 계약(사람은 {id, name}, 레인 warn 은 까닭, 시뮬레이션 offline 은 사람 id 목록 또는 true).
// 「설계 제안 · 견적」의 사람: 영업 정하윤, 설계 박서연, 재무 오세린, 대표 문태경, 디자이너는 아무도 없음 — 회사 기본이 「AI 끝까지 · 업무
// 에이전트」라 서버는 경고하지 않지만 넘길 사람이 없다(화면이 「넘길 사람 없음」).
import { END } from './fmt.js'
import { addSaid } from './mock-edit.js'

const clone = (x) => JSON.parse(JSON.stringify(x))
const person = (name) => (name ? { id: name, name, from: 'role' } : null)
const fail = (msg, status = 400) => { throw Object.assign(new Error(msg), { status }) }
const PEOPLE = { 영업: ['정하윤'], 설계: ['박서연'], 재무: ['오세린'], 대표: ['문태경'], 디자이너: [], 구매: ['한지우'], 법무: [], '현장 관리': ['최민수'] }
const CATALOG = {
  local: [{ id: 'local:claude-code', cli: 'claude-code', label: 'Claude Code', devices: 2, people: 2 }, { id: 'local:codex', cli: 'codex', label: 'Codex', devices: 1, people: 1 },
    { id: 'local:openhands', cli: 'openhands', label: 'OpenHands', devices: 0, people: 0 }],
  server: [{ id: 'onto', label: '업무 에이전트' }, { id: 'deepagents', label: 'deepagents' }, { id: 'cliagents', label: 'Claude Code (서버)' }],
}
const FOLDERS = [
  { id: 'f-quote', slug: 'quote-template', name: '견적 템플릿', kind: 'managed', description: '견적서 · 단가표 · 표준 문구', settings: { template: true } },
  { id: 'f-rules', slug: 'company-rules', name: '회사 규정', kind: 'managed', description: '할인 · 결재 · 출장 규정', settings: { template: true } },
  { id: 'f-design', slug: 'design-kit', name: '설계 표준 도면', kind: 'managed', description: '평면도 · 3D 시안 기본 틀', settings: { template: true } },
  { id: 'f-share', slug: 'team-share', name: '영업팀 공유', kind: 'managed', description: '그냥 공유 폴더', settings: {} },
]
const CLASSIC = [
  { id: 'quote_request', name: '견적 요청 처리', steps: 5, linked: false, stale: false },
  { id: 'travel_expense', name: '출장비 정산', steps: 4, linked: false, stale: false },
  { id: 'purchase_request', name: '구매 요청', steps: 6, linked: true, stale: true },
  { id: 'vacation', name: '휴가 신청', steps: 3, linked: true, stale: false },
]
const CLASSIC_OPS = {
  quote_request: { name: '견적 요청 처리', start: '요청 접수', steps: [['요청 접수', '영업'], ['견적서 작성', '영업'], ['재무 검토', '재무'], ['대표 승인', '대표'], ['고객 회신', '영업']],
    ways: [['요청 접수', '견적서 작성'], ['견적서 작성', '재무 검토', '1천만 원 이상'], ['견적서 작성', '고객 회신', '1천만 원 미만'], ['재무 검토', '대표 승인'], ['대표 승인', '고객 회신']],
    lossy: ['양식 칸 배치(견적서 양식의 칸 12개 위치)', '기한: 「대표 승인」 2일', '역할 규칙: 영업 = 요청한 고객의 담당자', '좌표(그림의 위치)'],
    merges: [{ into: '견적서 작성', from: ['견적서 작성하기'] }, { into: '고객 회신', from: ['고객에게 회신'] }] },
  travel_expense: { name: '출장비 정산', start: '정산 요청', steps: [['정산 요청', '직원'], ['영수증 확인', '재무'], ['팀장 승인', '팀장'], ['지급', '재무']],
    ways: [['정산 요청', '영수증 확인'], ['영수증 확인', '팀장 승인'], ['팀장 승인', '지급']], lossy: ['스크립트 작업 1개(지급액 계산)'], merges: [] },
  purchase_request: { name: '구매 요청', start: '구매 요청 접수', steps: [['구매 요청 접수', '구매'], ['견적 비교', '구매'], ['예산 확인', '재무'], ['구매 승인', '대표'], ['발주', '구매'], ['입고 확인', '구매']],
    ways: [['구매 요청 접수', '견적 비교'], ['견적 비교', '예산 확인'], ['예산 확인', '구매 승인'], ['구매 승인', '발주'], ['발주', '입고 확인']],
    lossy: ['서브프로세스 「입고 검수」', '다중 인스턴스: 견적 비교(업체마다)'], merges: [{ into: '예산 확인', from: ['예산 확인 요청'] }] },
  vacation: { name: '휴가 신청', start: '휴가 신청', steps: [['휴가 신청', '직원'], ['팀장 승인', '팀장'], ['인사 기록', '인사']], ways: [['휴가 신청', '팀장 승인'], ['팀장 승인', '인사 기록']], lossy: [], merges: [] },
}
const FORMS = { '견적서 작성': '견적서.xlsx', '제안서 작성': '제안서.pptx', '평면도 작성': '평면도.dwg', '재무 검토': '할인 승인표.xlsx' }
const TYPICAL = { '요청 메일 접수': 20, '요구사항 정리': 60, '현장 실측': 240, '평면도 작성': 480, '3D 시안 작성': 600, '제안서 작성': 300, '견적서 작성': 120, '재무 검토': 90, '대표 승인': 60, '고객 회신': 30, '계약 의사 확인': 30 }

// ---------- 흐름 · 그림 ----------
function flowOf(m, key) {
  const F = m.refined?.[key]
  if (F) return { tasks: clone(F.tasks || []), edges: clone(F.edges || []), entries: (F.entries || []).slice() }
  const p = m.processes.find((x) => x.key === key)
  const keys = new Set(p?.tasks || [])
  return {
    tasks: m.tasks.filter((t) => keys.has(t.key)).map((t) => ({ key: t.key, role: t.role || '', runner: t.runner })),
    edges: m.edges.filter((e) => keys.has(e.from) && (e.to === END || keys.has(e.to))).map((e) => ({ ...e })),
    entries: (p?.entries || []).slice(),
  }
}
// what the tab draws: from the start, the ways at least as common as θ (and the ones people decided), without a way back (no cycles);
// a step's column is its longest distance from the start
function dagOf(F, th = 0.3) {
  const keep = F.edges.filter((e) => e.decided || e.added || (e.p || 0) >= th)
    .sort((a, b) => (!!(b.decided || b.added) - !!(a.decided || a.added)) || (b.p || 0) - (a.p || 0))
  const start = F.entries.find((k) => F.tasks.some((t) => t.key === k)) || F.tasks[0]?.key
  const ways = []
  const outOf = (k) => ways.filter((w) => w.from === k && w.to !== END).map((w) => w.to)
  const reaches = (a, b) => { const st = [a], seen = new Set(); while (st.length) { const x = st.pop(); if (x === b) return true; if (seen.has(x)) continue; seen.add(x); st.push(...outOf(x)) } return false }
  const seen = new Set([start])
  for (let changed = true; changed;) {
    changed = false
    for (const e of keep) {
      if (!seen.has(e.from) || ways.some((w) => w.from === e.from && w.to === e.to)) continue
      if (e.to !== END && (e.to === e.from || reaches(e.to, e.from))) continue
      ways.push({ from: e.from, to: e.to, p: e.p, cond: e.cond })
      if (e.to !== END && !seen.has(e.to)) seen.add(e.to)
      changed = true
    }
  }
  const depth = new Map([[start, 0]])
  for (let i = 0; i < seen.size; i++) for (const w of ways) if (w.to !== END && depth.has(w.from)) depth.set(w.to, Math.max(depth.get(w.to) ?? 0, depth.get(w.from) + 1))
  const order = [...seen].sort((a, b) => depth.get(a) - depth.get(b))
  for (const k of order) ways.sort((a, b) => (a.from === k) - (b.from === k)) // (stable — keeps each step's ways most likely first)
  ways.sort((a, b) => (b.p || 0) - (a.p || 0))
  return { start, order, depth, ways, tasks: order.map((k) => F.tasks.find((t) => t.key === k)).filter(Boolean) }
}
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')
// a small BPMN with lanes, start · steps · gateways · end and a plain DI (the view lays it out again)
function bpmnOf(name, roles, D) {
  const id = new Map(D.order.map((k, i) => [k, `Activity_${i + 1}`]))
  const nodes = D.tasks.map((t) => ({ id: id.get(t.key), name: t.key, role: t.role || '', agent: t.runner === 'agent', depth: D.depth.get(t.key) }))
  const flows = []
  const gws = []
  let f = 0
  flows.push({ id: `Flow_${++f}`, from: 'StartEvent_1', to: id.get(D.start) })
  let ends = 0
  for (const k of D.order) {
    const out = D.ways.filter((w) => w.from === k)
    const target = (w) => (w.to === END ? `EndEvent_${(ends += 1)}` : id.get(w.to))
    if (out.length <= 1) { for (const w of out) flows.push({ id: `Flow_${++f}`, from: id.get(k), to: target(w) }); continue }
    const g = { id: `Gateway_${gws.length + 1}`, role: nodes.find((n) => n.id === id.get(k)).role, depth: D.depth.get(k) + 0.5 }
    gws.push(g)
    flows.push({ id: `Flow_${++f}`, from: id.get(k), to: g.id })
    for (const w of out) flows.push({ id: `Flow_${++f}`, from: g.id, to: target(w), name: w.cond || (w.p ? `${Math.round(w.p * 100)}%` : '') })
  }
  const endIds = Array.from({ length: ends }, (_, i) => `EndEvent_${i + 1}`)
  const laneOf = (r) => Math.max(0, roles.indexOf(r))
  const H = 150, X0 = 140, DX = 190
  const pos = new Map()
  pos.set('StartEvent_1', { x: 80, y: laneOf(nodes[0]?.role) * H + 57, w: 36, h: 36 })
  for (const n of nodes) pos.set(n.id, { x: X0 + n.depth * DX, y: laneOf(n.role) * H + 35, w: 120, h: 80 })
  for (const g of gws) pos.set(g.id, { x: X0 + g.depth * DX + 20, y: laneOf(g.role) * H + 50, w: 50, h: 50 })
  const maxX = Math.max(...[...pos.values()].map((p) => p.x)) + 260
  endIds.forEach((e, i) => { const src = flows.find((x) => x.to === e)?.from; const p = pos.get(src) || { x: maxX - 200, y: 40 }; pos.set(e, { x: p.x + 170, y: p.y + 22 + i * 4, w: 36, h: 36 }) })
  const W = Math.max(maxX, ...[...pos.values()].map((p) => p.x + 120))
  const inc = (n) => flows.filter((x) => x.to === n).map((x) => `<bpmn:incoming>${x.id}</bpmn:incoming>`).join('')
  const outg = (n) => flows.filter((x) => x.from === n).map((x) => `<bpmn:outgoing>${x.id}</bpmn:outgoing>`).join('')
  const refs = (r) => [...nodes.filter((n) => n.role === r).map((n) => n.id), ...gws.filter((g) => g.role === r).map((g) => g.id),
    ...(laneOf(nodes[0]?.role) === roles.indexOf(r) ? ['StartEvent_1'] : []), ...endIds.filter((e) => laneOf(nodes.find((n) => n.id === flows.find((x) => x.to === e)?.from)?.role ?? gws.find((g) => g.id === flows.find((x) => x.to === e)?.from)?.role) === roles.indexOf(r))]
  const mid = (p) => ({ x: p.x + p.w / 2, y: p.y + p.h / 2 })
  return `<?xml version="1.0" encoding="UTF-8"?>
<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" id="Definitions_mock" targetNamespace="http://bpmn.io/schema/bpmn">
<bpmn:collaboration id="Collaboration_1"><bpmn:participant id="Participant" name="${esc(name)}" processRef="Process_1" /></bpmn:collaboration>
<bpmn:process id="Process_1" name="${esc(name)}" isExecutable="true">
<bpmn:laneSet id="LaneSet_1">${roles.map((r, i) => `<bpmn:lane id="Lane_${i}" name="${esc(r)}">${refs(r).map((x) => `<bpmn:flowNodeRef>${x}</bpmn:flowNodeRef>`).join('')}</bpmn:lane>`).join('')}</bpmn:laneSet>
<bpmn:startEvent id="StartEvent_1" name="시작">${outg('StartEvent_1')}</bpmn:startEvent>
${nodes.map((n) => `<bpmn:${n.agent ? 'serviceTask' : 'userTask'} id="${n.id}" name="${esc(n.name)}">${inc(n.id)}${outg(n.id)}</bpmn:${n.agent ? 'serviceTask' : 'userTask'}>`).join('\n')}
${gws.map((g) => `<bpmn:exclusiveGateway id="${g.id}">${inc(g.id)}${outg(g.id)}</bpmn:exclusiveGateway>`).join('\n')}
${endIds.map((e) => `<bpmn:endEvent id="${e}" name="끝">${inc(e)}</bpmn:endEvent>`).join('\n')}
${flows.map((x) => `<bpmn:sequenceFlow id="${x.id}" sourceRef="${x.from}" targetRef="${x.to}"${x.name ? ` name="${esc(x.name)}"` : ''} />`).join('\n')}
</bpmn:process>
<bpmndi:BPMNDiagram id="BPMNDiagram_1"><bpmndi:BPMNPlane id="BPMNPlane_1" bpmnElement="Collaboration_1">
<bpmndi:BPMNShape id="Participant_di" bpmnElement="Participant" isHorizontal="true"><dc:Bounds x="0" y="0" width="${W}" height="${roles.length * H}" /></bpmndi:BPMNShape>
${roles.map((r, i) => `<bpmndi:BPMNShape id="Lane_${i}_di" bpmnElement="Lane_${i}" isHorizontal="true"><dc:Bounds x="30" y="${i * H}" width="${W - 30}" height="${H}" /></bpmndi:BPMNShape>`).join('\n')}
${[...pos].map(([k, p]) => `<bpmndi:BPMNShape id="${k}_di" bpmnElement="${k}"><dc:Bounds x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" /></bpmndi:BPMNShape>`).join('\n')}
${flows.map((x) => { const a = mid(pos.get(x.from)), b = mid(pos.get(x.to)); return `<bpmndi:BPMNEdge id="${x.id}_di" bpmnElement="${x.id}"><di:waypoint x="${a.x}" y="${a.y}" /><di:waypoint x="${b.x}" y="${b.y}" /></bpmndi:BPMNEdge>` }).join('\n')}
</bpmndi:BPMNPlane></bpmndi:BPMNDiagram>
</bpmn:definitions>`
}

// ---------- the mock ----------
export function formalMock(m, { admin = true } = {}) {
  const lanes = new Map() // `${proc}\u0000${role}` → {mode, agents, waitMinutes, folders}; proc '*' = 회사 기본, role '*' = 프로세스 전체 폴더
  const settings = new Map() // task → {checkpoints, runner} (체크포인트 하나 — 옛 done 은 checkpoints 에 합친다)
  const pins = new Set(['고객 회신'])
  const jobs = new Map()
  const docs = { documents: [{ key: 'doc:출장비', name: '출장비 정산 규정.pdf', at: '2026-11-20T02:00:00Z' }], procedures: [
    { key: 'proc:출장비 정산', name: '출장비 정산 절차', doc: '출장비 정산 규정.pdf', doc_key: 'doc:출장비', steps: [{ key: 's1', name: '정산 요청', order: 1 }, { key: 's2', name: '영수증 확인', order: 2 }, { key: 's3', name: '지급', order: 3 }], then: [], only_mail: [] },
    { key: 'proc:견적 규정', name: '견적 · 할인 승인 절차', doc: '영업 업무 정의서.docx', doc_key: 'doc:영업', steps: [{ key: 's1', name: '견적서 작성', order: 1 }, { key: 's2', name: '할인 승인', order: 2 }], then: [], only_mail: [] },
  ] }
  // 「설계 제안 · 견적」의 기본 설정(시연 시나리오 3 · 4): 영업은 AI 초안 먼저(Claude Code → Codex → 업무 에이전트) · 견적 템플릿, 재무는 업무 에이전트, 프로세스 폴더 회사 규정
  const DESIGN = 'proc:요청 메일 접수'
  lanes.set(`${DESIGN}\u0000영업`, { mode: 'draft', agents: ['local:claude-code', 'local:codex', 'onto'], waitMinutes: 30, folders: [{ folderId: 'f-quote', label: '견적 템플릿' }] })
  lanes.set(`${DESIGN}\u0000재무`, { mode: 'complete', agents: ['onto'], waitMinutes: null, folders: [] })
  lanes.set(`${DESIGN}\u0000*`, { folders: [{ folderId: 'f-rules', label: '회사 규정' }] })
  lanes.set('*\u0000디자이너', { mode: 'complete', agents: ['onto'], waitMinutes: null, folders: [] })
  lanes.set('*\u0000설계', { mode: 'draft', agents: ['local:codex', 'onto'], waitMinutes: null, folders: [{ folderId: 'f-design', label: '설계 표준 도면' }] })
  // a role this process no longer has on the map (GET lanes: extra)
  lanes.set(`${DESIGN}\u0000견적팀`, { mode: 'complete', agents: ['onto'], waitMinutes: null, folders: [] })
  settings.set('견적서 작성', { checkpoints: ['단가표의 최신 단가로 계산', '할인율 10% 넘으면 재무에 알림', '견적서.xlsx 의 모든 칸이 채워짐', '합계 금액이 요청 범위와 맞음', '고객 이름 · 날짜가 바름'], runner: 'draft' })

  const procOf = (key) => m.processes.find((p) => p.key === key) || fail('그런 프로세스가 없어요.', 404)
  const rolesOf = (key) => {
    const F = flowOf(m, key)
    const out = []
    for (const t of dagOf(F).tasks) if (t.role && !out.includes(t.role)) out.push(t.role)
    for (const t of F.tasks) if (t.role && !out.includes(t.role)) out.push(t.role)
    return out
  }
  function laneOf(proc, role) {
    const own = lanes.get(`${proc}\u0000${role}`)
    if (own) return { role, mode: own.mode || 'person', agents: own.agents || [], waitMinutes: own.waitMinutes ?? null, folders: own.folders || [], from: 'process' }
    const co = lanes.get(`*\u0000${role}`)
    if (co) return { role, mode: co.mode || 'person', agents: co.agents || [], waitMinutes: co.waitMinutes ?? null, folders: co.folders || [], from: 'company' }
    return { role, mode: null, agents: [], waitMinutes: null, folders: [], from: null }
  }
  const lanesView = (proc) => {
    const roles = rolesOf(proc)
    const extra = [...lanes.keys()].filter((k) => k.startsWith(`${proc}\u0000`)).map((k) => k.split('\u0000')[1]).filter((r) => r !== '*' && !roles.includes(r))
    return { lanes: [...roles.map((r) => laneOf(proc, r)), ...extra.map((r) => ({ ...laneOf(proc, r), extra: true }))], processFolders: lanes.get(`${proc}\u0000*`)?.folders || [] }
  }
  // pickAgent: 담당자 컴퓨터가 돌릴 수 있는 첫 로컬 CLI, 없으면 첫 서버 에이전트(deepagents · cliagents 는 1순위로 못 둔다)
  // off: the assignee's desktop is off (simulate offline: true · '*' · that person's id)
  function pick(list, off = false) {
    const tried = []
    for (const [i, a] of list.entries()) {
      if (i === 0 && (a === 'deepagents' || a === 'cliagents')) { tried.push({ agent: a, why: 'not_first' }); continue }
      if (a.startsWith('local:')) {
        const c = CATALOG.local.find((x) => x.id === a)
        if (off) { tried.push({ agent: a, why: 'no_device' }); continue }
        if (!c?.devices) { tried.push({ agent: a, why: c ? 'not_installed' : 'unknown' }); continue }
      }
      return { agent: a, tried }
    }
    return { agent: null, tried }
  }
  const taskView = (key) => {
    const t = m.tasks.find((x) => x.key === key) || { key, name: key, role: '' }
    const s = settings.get(key) || {}
    const runner = s.runner || t.runner || (t.role === '재무' ? 'agent' : 'person')
    const form = FORMS[key]
    return {
      task: { key, name: t.name || key, role: t.role || '', pinned: pins.has(key), n: t.n || 0, status: t.status || 'active' },
      definition: `---\nname: ${key}\nkind: task\nrunner: ${runner}\n${s.lane === 'own' ? 'lane: own\n' : ''}${(s.checkpoints || []).length ? `checkpoints:\n${s.checkpoints.map((c) => `  - ${c}`).join('\n')}\n` : ''}---\n\n## 하는 일\n1. 요청 메일과 첨부를 읽어요.\n2. ${form || '결과물'}을 만들어요.\n`,
      parsed: { runner, description: `「${key}」 — 메일 · 인계에서 찾은 일이에요.`, skills: key === '견적서 작성' ? ['quote-draft'] : [], outputs: form ? [{ name: form.replace(/\.[a-z]+$/, ''), format: form.split('.').pop(), template: form }] : [],
        checkpoints: s.checkpoints || [], ...(s.lane === 'own' ? { lane: 'own' } : {}) },
      labels: [], templates: form ? [{ name: form, file: `templates/${form}`, seen: 12 }] : [],
    }
  }
  function simulate(proc, body = {}) {
    const F = flowOf(m, proc)
    const D = dagOf(F, 0.3)
    const amount = Number(body.amount || 0)
    const offOf = (name) => body.offline === true || body.offline === '*' || (Array.isArray(body.offline) && body.offline.includes(name))
    const steps = []
    const warnings = []
    let at = body.start && D.order.includes(body.start) ? body.start : D.start
    const seen = new Map()
    while (at && at !== END && steps.length < 24) {
      seen.set(at, (seen.get(at) || 0) + 1)
      if (seen.get(at) > 3) break
      const t = F.tasks.find((x) => x.key === at) || { key: at, role: '' }
      const L0 = laneOf(proc, t.role)
      const L = { ...L0, mode: L0.mode || (t.runner === 'agent' ? 'complete' : 'person') }
      const people = PEOPLE[t.role] || []
      const s = settings.get(at) || {}
      const chosen = L.mode === 'person' ? { agent: null, tried: [] } : pick(L.agents, offOf(people[0]))
      const folders = [...(lanes.get(`${proc}\u0000*`)?.folders || []), ...L.folders].map((f) => ({ folderId: f.folderId, label: f.label, readable: true }))
      const kind = L.mode === 'complete' ? 'agent' : L.mode === 'draft' ? 'draft' : 'person'
      const pinned = pins.has(at) || t.key === '대표 승인'
      let stop = false, why = ''
      if (!people.length && L.mode !== 'complete') { stop = true; why = '맡을 사람이 없어 멈춰요' }
      else if (L.mode === 'person') { stop = true; why = `${people[0]}님이 할 때까지 기다려요` }
      else if (L.mode === 'draft') { stop = true; why = chosen.agent ? `초안이 나오면 ${people[0] || '담당자'}님이 확인하고 내요` : '돌릴 에이전트가 없어 사람에게 넘겨요' }
      else if (!chosen.agent) { stop = true; why = '돌릴 에이전트가 없어 사람에게 넘겨요' }
      steps.push({ task: at, lane: t.role || '', kind, ...(people[0] ? { person: person(people[0]) } : {}), agent: chosen.agent, tried: chosen.tried, folders, form: FORMS[at] || null,
        checkpoints: s.checkpoints || [], stop, why, pinned, typicalMin: TYPICAL[at] || 60 })
      // 다음: 갈림 선택 · 금액 규칙 · 가장 흔한 길
      const out = D.ways.filter((w) => w.from === at)
      let next = out[0]?.to
      if (at === '견적서 작성' && out.some((w) => w.to === '재무 검토')) next = amount >= 10_000_000 ? '재무 검토' : (out.find((w) => w.to === '고객 회신')?.to || next)
      if (at === '재무 검토' && amount >= 10_000_000 && out.some((w) => w.to === '대표 승인')) next = '대표 승인'
      if (body.choices?.[at]) next = body.choices[at]
      steps.at(-1).next = { to: !next || next === END ? '끝' : next, how: out.length > 1 ? 'likely' : 'single', why: out.length > 1 ? '지난 건에서 가장 흔한 길이에요' : '이 흐름의 다음 단계예요' }
      at = next
    }
    const lanesUsed = [...new Set(steps.map((s) => s.lane))]
    for (const r of lanesUsed) if (!(PEOPLE[r] || []).length && steps.some((s) => s.lane === r && s.kind !== 'agent')) warnings.push({ kind: 'no_person', at: r, text: `「${r}」${'을'} 맡을 사람이 없어요 — 설정의 팀 · 역할에서 정해 주세요.` })
    for (const s of steps) if (s.kind !== 'person' && !s.agent) warnings.push({ kind: 'no_agent', at: s.task, text: `「${s.task}」 돌릴 에이전트가 없어요 — 레인의 에이전트 순서를 정해 주세요.` })
    for (const s of steps) if (!s.checkpoints.length && !warnings.some((w) => w.kind === 'no_checkpoints' && w.at === s.task)) warnings.push({ kind: 'no_checkpoints', at: s.task, text: `「${s.task}」에 체크포인트(완료 기준)가 없어요.` })
    for (const w of D.ways) if (D.ways.filter((x) => x.from === w.from).length > 1 && !w.cond && !warnings.some((x) => x.kind === 'no_condition' && x.at === w.from)) warnings.push({ kind: 'no_condition', at: w.from, text: `「${w.from}」 뒤 갈림에 조건이 없어요 — 가장 흔한 길로 갔어요` })
    return {
      steps,
      summary: { people: new Set(steps.filter((s) => s.kind !== 'agent' && s.person).map((s) => s.person.id)).size, agents: steps.filter((s) => s.kind !== 'person' && s.agent).length, stops: steps.filter((s) => s.stop).length,
        minutes: steps.reduce((a, s) => a + (s.typicalMin || 0), 0), steps: steps.length, personSteps: steps.filter((s) => s.kind === 'person').length, ended: steps.length >= 24 ? 'cap' : 'end' },
      warnings,
    }
  }

  return function formal(path, method, body = {}) {
    if (path === '/local-agents/catalog') return clone(CATALOG)
    if (path === '/folders' && method === 'GET') return clone(FOLDERS)
    if (path === '/mining/suggestions') return [{ id: 'ms1', name: '샘플 요청 → 발송 → 확인 전화', summary: '메일 14건에서 같은 순서', status: 'open', case_count: 14, steps: ['샘플 요청', '샘플 발송', '확인 전화'], created_at: '2026-11-25T01:00:00Z' },
      { id: 'ms2', name: '하자 접수 → 현장 확인 → 보수', summary: '메일 9건', status: 'open', case_count: 9, steps: ['하자 접수', '현장 확인', '보수'], created_at: '2026-11-22T01:00:00Z' }]
    if (path === '/mail/cards') return [{ id: 'a1', source: { mail_id: 'm1', subject: '[견적 요청] 사무실 인테리어 120평', from: '한빛정밀 구매팀 <buy@hanbit.example>' }, text: '견적 요청 메일', created_at: '2026-11-28T02:00:00Z' },
      { id: 'a2', source: { mail_id: 'm2', subject: 'RE: 출장비 정산 문의', from: '오세린 <seri@uengine.example>' }, text: '출장비 정산', created_at: '2026-11-27T02:00:00Z' }]
    if (path === '/ontology/documents' && method === 'GET') return clone(docs)
    if (path === '/ontology/documents' && method === 'POST') {
      const id = `mock-doc-${Date.now()}`
      const name = String(body.name || '문서.pdf')
      jobs.set(id, { id, kind: 'document', status: 'running', t0: Date.now(), name })
      return { job: id, kind: 'document' }
    }
    let r = /^\/ontology\/jobs\/(mock-(?:doc|classic)-\d+)$/.exec(path)
    if (r) {
      const j = jobs.get(r[1]) || fail('작업이 없어요.', 404)
      if (j.status === 'running' && Date.now() - j.t0 > 1800) {
        j.status = 'done'
        if (j.kind === 'document') docs.procedures.unshift({ key: `proc:${j.name}`, name: j.name.replace(/\.[a-z]+$/i, '') + ' 절차', doc: j.name, doc_key: `doc:${j.name}`, steps: [{ key: 's1', name: '요청', order: 1 }, { key: 's2', name: '확인', order: 2 }, { key: 's3', name: '지급', order: 3 }], then: [], only_mail: [] })
        if (j.kind === 'classic') j.results = []
        if (j.kind === 'classic') for (const id of j.ids) {
          const c = CLASSIC_OPS[id]
          const key = `classic:${c.name}`
          if (!m.processes.some((p) => p.key === key)) {
            addSaid(m, key, c.name, { tasks: c.steps.map(([k, role]) => ({ key: k, role, n: 0, said: true, decided: true, unseen: true })),
              edges: [...c.ways.map(([from, to, cond]) => ({ from, to, n: 0, p: 0, decided: true, unseen: true, ...(cond ? { cond } : {}) })), { from: c.steps.at(-1)[0], to: END, n: 0, p: 0, decided: true }], entries: [c.start] })
            const p = m.processes.find((x) => x.key === key)
            Object.assign(p, { band: 'said', bandName: 'Classic 에서 옮김', status: 'paused' })
          }
          const d = CLASSIC.find((x) => x.id === id)
          j.results.push({ id, name: c.name, state: d?.linked && !d.stale ? 'linked' : d?.linked ? 'reimported' : 'made', proc: key, steps: c.steps.length })
          if (d) Object.assign(d, { linked: true, stale: false })
        }
      }
      return { id: j.id, kind: j.kind, status: j.status, detail: { feed: [{ at: j.t0, text: j.kind === 'classic' ? '정의를 지도로 옮기는 중…' : `「${j.name}」 읽는 중…` }], ...(j.results ? { results: j.results } : {}) }, done: j.status === 'done' ? 1 : 0, total: 1 }
    }
    r = /^\/ontology\/processes\/([^/]+)\/lanes$/.exec(path)
    if (r) {
      const proc = decodeURIComponent(r[1])
      if (proc !== '*') procOf(proc)
      if (method === 'GET') return lanesView(proc)
      if (method === 'PUT') {
        if (!admin) fail('레인 설정은 관리자만 바꿀 수 있어요.', 403)
        const role = String(body.role || '')
        if (!role) fail('role 이 필요해요.')
        if (body.agents?.length && ['deepagents', 'cliagents'].includes(body.agents[0])) fail('deepagents · cliagents 는 1순위로 못 둬요.')
        const k = `${body.scope === 'company' ? '*' : proc}\u0000${role}`
        if (body.clear) lanes.delete(k)
        else if (role === '*') lanes.set(k, { folders: body.folders || [] })
        else lanes.set(k, { mode: body.mode || 'person', agents: body.agents || [], waitMinutes: body.waitMinutes ?? null, folders: body.folders || [] })
        return lanesView(proc)
      }
    }
    r = /^\/ontology\/tasks\/([^/]+)\/settings$/.exec(path)
    if (r && method === 'PUT') {
      if (!admin) fail('단계 설정은 관리자만 바꿀 수 있어요.', 403)
      const key = decodeURIComponent(r[1])
      const cur = settings.get(key) || {}
      // (an older screen's done is folded into checkpoints, as the server does)
      const cps = body.checkpoints || body.done ? [...new Set([...(body.checkpoints || cur.checkpoints || []), ...(body.done || [])])] : null
      settings.set(key, { ...cur, ...(cps ? { checkpoints: cps } : {}), ...(body.runner ? { runner: body.runner } : {}),
        ...(body.lane === 'own' ? { lane: 'own' } : body.lane === 'follow' ? { lane: undefined } : {}) })
      // the same shape as GET /ontology/tasks/:key
      return taskView(key)
    }
    r = /^\/ontology\/tasks\/([^/]+)\/pin$/.exec(path)
    if (r && method === 'POST') { const key = decodeURIComponent(r[1]); if (body.pinned === false) pins.delete(key); else pins.add(key); return { key, pinned: body.pinned !== false } }
    r = /^\/ontology\/tasks\/([^/]+)$/.exec(path)
    if (r && method === 'GET') return taskView(decodeURIComponent(r[1]))
    r = /^\/ontology\/processes\/([^/]+)\/bpmn$/.exec(path)
    if (r && method === 'GET') {
      const proc = decodeURIComponent(r[1])
      const p = procOf(proc)
      const D = dagOf(flowOf(m, proc), 0.3)
      const roles = []
      for (const t of D.tasks) if (!roles.includes(t.role || '')) roles.push(t.role || '')
      const xml = bpmnOf(p.name, roles, D)
      return {
        xml,
        lanes: roles.map((role) => {
          const L = laneOf(proc, role)
          const people = (PEOPLE[role] || []).map(person)
          // (every step of an AI-end-to-end lane is the server agent's: nobody needed to start — no warning from the server there)
          const warn = !people.length && L.mode !== 'complete' ? 'no_person' : people.length > 1 ? 'several' : null
          return { role, label: role, kind: 'person', people, agents: L.mode === 'person' || !L.mode ? [] : L.agents, mode: L.mode || 'person', waitMinutes: L.waitMinutes, from: L.from, folders: L.folders.length, ...(warn ? { warn } : {}) }
        }),
        processFolders: (lanes.get(`${proc}\u0000*`)?.folders || []).length, entry: D.start, entries: (p.entries || []).slice(),
        tasks: D.order.map((k, i) => ({ key: k, elementId: `Activity_${i + 1}`, lane: D.tasks[i]?.role || '' })),
      }
    }
    r = /^\/ontology\/processes\/([^/]+)\/simulate$/.exec(path)
    if (r && method === 'POST') { const proc = decodeURIComponent(r[1]); procOf(proc); return simulate(proc, body) }
    if (/^\/ontology\/classic(\?|$)/.test(path) && method === 'GET') {
      const find = new URLSearchParams(path.split('?')[1] || '').get('q') || ''
      return { defs: clone(CLASSIC).filter((d) => !find || String(d.name || d.id).includes(find) || String(d.id).includes(find)), more: false, next: null }
    }
    if (path === '/ontology/classic/plan' && method === 'POST') {
      const known = new Set(m.tasks.map((t) => t.key))
      return { canApply: admin, plans: (body.ids || []).map((id) => {
        const c = CLASSIC_OPS[id]
        if (!c) return { id, missing: true, ops: [], lossy: [], merges: [], why: '정의를 찾지 못했어요(지웠거나 옮길 수 없는 정의).' }
        const d = CLASSIC.find((x) => x.id === id) || {}
        const after = { tasks: c.steps.map(([key, role]) => ({ key, role, n: 0, said: true, decided: true, diff: 'add', ...(known.has(key) ? { origin: key } : { unseen: true }) })),
          edges: [...c.ways.map(([from, to, cond]) => ({ from, to, n: 0, p: 0, added: true, decided: true, unseen: true, diff: 'add', ...(cond ? { cond } : {}) })), { from: c.steps.at(-1)[0], to: END, n: 0, p: 0, added: true, decided: true, diff: 'add' }],
          entries: [c.start] }
        return { id, name: c.name, key: `classic:${id}`, linked: !!d.linked, stale: !!d.stale, steps: c.steps.length,
          ops: [{ op: 'new_process', args: { name: c.name, start: c.start, steps: c.steps.map(([name, role]) => ({ name, role, runner: 'person' })), ways: c.ways.map(([from, to, when]) => ({ from, to, ...(when ? { when } : {}) })) } }],
          matched: c.steps.filter(([n]) => known.has(n)).map(([n]) => ({ said: n, task: n })), refused: [],
          lossy: c.lossy.map((text) => ({ kind: 'note', at: '', text })),
          merges: [...clone(c.merges).map((x) => ({ kind: 'same_name', name: x.into, text: `「${x.from.join('」 · 「')}」${'이'} 「${x.into}」${'와'} 한 일로 합쳐져요.` })),
            ...c.steps.filter(([n]) => known.has(n)).map(([n]) => ({ kind: 'company', name: n, task: n, text: `회사 지도에 이미 있는 일 「${n}」과 같은 일이 돼요 — 일 정의와 기록을 함께 써요.` }))],
          lanes: id === 'quote_request' ? [{ role: '재무', mode: 'complete', agents: ['onto'] }] : [],
          drafts: c.steps.map(([n]) => ({ task: n, kept: known.has(n) })), after }
      }) }
    }
    if (path === '/ontology/classic/apply' && method === 'POST') {
      if (!admin) fail('옮기기는 관리자만 할 수 있어요.', 403)
      // one job per company: a running one takes these ids into its queue
      const run = [...jobs.values()].find((j) => j.kind === 'classic' && j.status === 'running')
      if (run) { run.ids.push(...(body.ids || []).filter((x) => CLASSIC_OPS[x] && !run.ids.includes(x))); return { job: run.id, queued: true } }
      const id = `mock-classic-${Date.now()}`
      jobs.set(id, { id, kind: 'classic', status: 'running', t0: Date.now(), ids: (body.ids || []).filter((x) => CLASSIC_OPS[x]) })
      return { job: id }
    }
    return undefined
  }
}
