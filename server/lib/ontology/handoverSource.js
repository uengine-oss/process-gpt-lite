// 프로젝트의 「폴더 맡기기」 → 프로세스 지도 셈의 원천 하나(2026-12-07 — 「그것도 되게 작업해」: 맡기기 사건을 기존 마이닝이 쓰게. change
// project-folder-view-handover, 설계 design.md 「마이닝 원천」). 맡기기의 사건(pro_project_handover_events, SQL 079)은 프로젝트의 사람만 읽는 기록이다.
// 지도 셈(build.js loadEvents — 서버, 서비스 역할)이 여기서 그 기록을 읽어, 맡기기 하나를 건 하나(`handover:<맡기기 id>`)로, 사건 하나를 일반적인 단계
// 이름 하나로 바꿔 다른 원천(handover_events · 메일)과 함께 센다 — 그래서 맡김 → 받음 → (진행) → 돌려줌 → 반영이 되풀이되면 기존 셈이 그 흐름을
// 「새로 발견」(제안)으로 올린다. 새 화면 · 새 추천 엔진은 없다.
// 회사 누구나 보는 지도에 가는 것은 단계 이름 · 시각 · 한 사람(과 그 사람의 역할)뿐이다. 맡은 폴더의 경로 · 부탁 글 · 바뀐 파일 수 · 프로젝트는 읽지도
// 넣지도 않는다(path · data · thread_id 를 고르지 않는다). 원천 이름은 project_handover — 포크 · 위임 · 병합의 원천(change project-process-preview)과 따로.
import { q } from '../supa.js'
import { config } from '../../config.js'

export const HANDOVER_SOURCE = 'project_handover'
export const caseOfHandover = (id) => `handover:${id}`
// the kinds that are steps of the work, as the map names them (the rest — withdrawn · conflicted · discarded — say nothing of the flow)
export const HANDOVER_TASKS = Object.freeze({
  handed: '폴더 맡기기',
  accepted: '맡은 폴더 받기',
  started: '맡은 폴더 작업',
  requested: '맡은 폴더 돌려주기',
  returned: '맡은 폴더 돌려보내기',
  merged: '맡은 폴더 반영',
  declined: '맡기기 거절',
  cancelled: '맡기기 거두기',
})

// rows → the map's events (pure). rows: [{id, handover_id, kind, actor_id, at, name}] · roles: Map(user id → the company role, Settings ›
// 팀 · 역할). Who did a step is the person (never an agent: a handover is between people); their role is the company's, else their name.
export function handoverMiningEvents(rows = [], roles = new Map()) {
  const out = []
  for (const r of rows) {
    const task = HANDOVER_TASKS[r?.kind]
    if (!task || !r.handover_id || !r.at) continue
    const id = r.actor_id ? String(r.actor_id) : null
    const name = r.name || null
    out.push({ case: caseOfHandover(r.handover_id), task, at: r.at, who: id, role: (id && roles.get(id)) || name || '담당자', source: HANDOVER_SOURCE,
      person: id || '', arts: [], actor: id ? { id, name: name || id, agent: false } : null, ref: null, said: task })
  }
  return out
}

// the company's handover steps (oldest first), up to `until` (ISO) when given. No table yet (before SQL 079): none.
export async function loadHandoverEvents({ until, roles = new Map() } = {}) {
  const rows = await q(`select e.handover_id::text as handover_id, e.kind, e.actor_id::text as actor_id, e.at, coalesce(nullif(p.name,''), u.username, u.email) as name
                          from pro_project_handover_events e
                          left join users u on u.id = e.actor_id
                          left join pro_profile p on p.user_id = e.actor_id
                         where e.tenant_id=$1 and e.kind = any($2) ${until ? 'and e.at <= $3' : ''}
                         order by e.at`, until ? [config.tenantId, Object.keys(HANDOVER_TASKS), until] : [config.tenantId, Object.keys(HANDOVER_TASKS)])
    .catch((e) => { if (e.code === '42P01') return []; throw e })
  return handoverMiningEvents(rows, roles)
}
