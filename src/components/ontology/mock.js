// 개발용 가짜 응답(?mock=…) — 실제 데이터가 쌓이기 전에 화면을 만들고 찍어 보려고. 개발 서버에서만 불러온다
// (ProcessMapView 가 import.meta.env.DEV 일 때만 동적으로 import 하므로 운영 빌드에는 들어가지 않는다).
//   ?mock=1         지도
//   ?mock=empty     처음 화면 → 「지난 메일 읽기」를 누르면 빠르게 읽고 그린 뒤 지도
//   ?mock=progress  메일 읽는 중(412통 중 280통부터)
//   ?mock=build     지도 그리는 중
// mock-map.json 은 서버 stats.js 로 만든 숫자다(가상의 인테리어 설계 회사, 90일).
// 프로세스 다듬기(/ontology/refine/…)는 mock-refine.js — 「계약 · 시공 준비」를 고르고 「다듬기」를 누르면 손으로 만든 예가 보인다.
// 말로 고치기 · 더하기 · 의견(/ontology/edit/… · /ontology/opinions …)은 mock-edit.js — 지금 지도에 다듬은 흐름 · 말로 만든 프로세스 ·
// 의견을 더한다(적용하면 그 자리에서 바뀐다).
//   ?mock=member    지도(관리자가 아님: 적용 · 의견 해소 · 지우기가 막힌다)
//   ?mock=fresh     지도 + 「새로 발견」: 프로젝트에서 보낸 「계약 처리」(띠 「프로젝트에서」)와 최근 제안이 된 「세금계산서 · 정산」,
//                   출처 한 줄의 「프로젝트 N건」(2026-12-04 — 서버 lib/ontology/fresh.js · lib/projectMining.js)
// 정식 프로세스(레인 · 단계 설정 · BPMN 탭 · 시뮬레이션 · Classic 옮기기 · 새 프로세스의 재료)는 mock-formal.js — 서버 트랙이 합쳐지기 전에
// 화면을 만들고 찍어 보려고(합친 뒤에는 진짜 경로가 답한다).
import data from './mock-map.json'
import { refineMock } from './mock-refine.js'
import { liveMap, editMock, addSaid } from './mock-edit.js'
import { END } from './fmt.js'
import { formalMock } from './mock-formal.js'

const wait = (ms) => new Promise((ok) => setTimeout(ok, ms))
export function mockApi(kind) {
  const t0 = Date.now()
  let built = kind === '1' || kind === 'map' || kind === 'member' || kind === 'fresh'
  const admin = kind !== 'member'
  let mail = kind === 'progress' ? { id: 'mock-mail', kind: 'mail_history', status: 'running', total: 412, done: 280, kept: 96, found: 12, t0, rate: 3, from: 280 } : null
  let build = kind === 'build' ? { id: 'mock-build', kind: 'build', status: 'running', detail: { weeks: 6 }, t0, hold: true } : null
  const tickMail = () => {
    if (!mail || mail.status !== 'running') return mail
    const s = Math.floor((Date.now() - mail.t0) / 1000)
    mail.done = Math.min(mail.total, mail.from + s * mail.rate)
    mail.found = mail.from ? Math.min(14, 12 + Math.floor(s / 4)) : Math.min(14, Math.round((mail.done / mail.total) * 14))
    if (mail.done >= mail.total) {
      mail.status = 'done'
      build = { id: `mock-build-${Date.now()}`, kind: 'build', status: 'running', detail: { weeks: 0 }, t0: Date.now() }
    }
    return mail
  }
  const tickBuild = () => {
    if (!build || build.status !== 'running' || build.hold) return build
    const s = (Date.now() - build.t0) / 1000
    build.detail = { weeks: Math.min(10, Math.floor(s * 4)) }
    if (s > 2.5) { build.status = 'done'; built = true }
    return build
  }
  const empty = { at: null, tasks: [], edges: [], processes: [], meta: null }
  const live = liveMap(data.now)
  if (kind === 'fresh') freshen(live)
  const refine = refineMock(live)
  // what 적용 changed shows in 「고친 기록」 too (the ops the refine mock knows)
  const KNOWN = new Set(['reverse_edge', 'remove_edge', 'add_edge', 'rename_task', 'merge_task', 'add_task', 'remove_task'])
  const record = (key, ops) => {
    for (const o of ops) if (KNOWN.has(o.op)) { try { refine(`/ontology/refine/${encodeURIComponent(key)}/corrections`, 'POST', { op: o.op, args: o.args, why: '말로 고침' }) } catch { /* not the refine mock's */ } }
  }
  const edit = editMock(live, { admin, record })
  const formal = formalMock(live, { admin })
  return async function call(path, { method = 'GET', body } = {}) {
    await wait(120)
    const [p, qs] = path.split('?')
    const q = new URLSearchParams(qs || '')
    if (p === '/ontology/status') { tickMail(); tickBuild(); return { enabled: true, admin, mail, build, meta: built ? data.now.meta : null } }
    const f = formal(p, method, body)
    if (f !== undefined) return f
    // 재료로 새 프로세스(POST /ontology/edit/material): 말로 고치기와 같은 미리 보기
    if (p === '/ontology/edit/material' && method === 'POST') return edit('/ontology/edit/plan', 'POST', { words: body?.words || `재료 「${body?.id}」에서 만듦` })
    if (p.startsWith('/ontology/jobs/')) { const id = p.split('/').pop(); return id === mail?.id ? tickMail() : tickBuild() }
    if (p === '/ontology/mail-history' && method === 'POST') {
      mail = { id: 'mock-mail', kind: 'mail_history', status: 'running', total: 412, done: 0, kept: 0, found: 0, t0: Date.now(), rate: 70, from: 0 }
      return { job: mail.id }
    }
    if (p === '/ontology/build' && method === 'POST') { build = { id: `mock-build-${Date.now()}`, kind: 'build', status: 'running', detail: {}, t0: Date.now() }; return { job: build.id } }
    if (p === '/ontology/labels') return data.labels
    if (p === '/ontology/map') {
      if (!built) return empty
      const at = q.get('at')
      if (!at) return JSON.parse(JSON.stringify(live))
      const keys = Object.keys(data.past).sort()
      return { ...data.past[keys.filter((d) => d <= at).pop() || keys[0]], at }
    }
    const e = edit(p, method, body)
    if (e !== undefined) return e
    const r = refine(p, method, body)
    if (r !== undefined) return r
    throw Object.assign(new Error(`mock: ${method} ${path}`), { status: 404 })
  }
}

// 「새로 발견」: 프로젝트 하나에서 보낸 제안(말로 만든 프로세스와 같은 길 — 키 said:project-…, 띠 project) 하나와, 최근 2주 안에 제안이 된
// 찾은 프로세스 하나에 fresh. 프로젝트에서 온 사건 수는 출처 한 줄에.
function freshen(m) {
  const step = (k, role) => ({ key: k, role, n: 0, origin: null, said: true, decided: true, unseen: true })
  const way = (f, t) => ({ from: f, to: t, n: 0, p: 0, decided: true, unseen: true })
  const key = 'said:project-mock0001'
  addSaid(m, key, '계약 처리', {
    tasks: [step('계약 요청 확인', '영업'), step('계약서 초안 작성', '에이전트'), step('계약 조건 검토', '법무'), step('계약서 발송', '영업')],
    edges: [way('계약 요청 확인', '계약서 초안 작성'), way('계약서 초안 작성', '계약 조건 검토'), way('계약 조건 검토', '계약서 발송'), way('계약서 발송', END)],
    entries: ['계약 요청 확인'],
  })
  const p = m.processes.find((x) => x.key === key)
  Object.assign(p, { band: 'project', bandName: '프로젝트에서', fresh: true, summary: '프로젝트 「가람컨설팅 계약」에서 보낸 프로세스예요. 아직 지나간 건이 없어요.' })
  const tax = m.processes.find((x) => x.name === '세금계산서 · 정산')
  if (tax) tax.fresh = true
  // (프로젝트 N건: the projects whose work is recorded — one case each, server lib/ontology/build.js sourceCounts)
  m.meta = { ...m.meta, sources: { ...m.meta.sources, project: 3 } }
}
