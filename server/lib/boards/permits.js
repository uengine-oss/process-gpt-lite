// 업무 화면의 행동마다 누가 할 수 있나 — 규칙은 이 표 하나 (change process-board-case-flow, design.md D12). PO 12-26: 「각 버튼 액션에 대한 권한이
// 고려되어 … 로그인된 사람에겐 해당 권한이 있는 버튼만 활성화되어야 하고 누가 이 작업을 할 수 있는지 도움말을 요청하면 설명이 보여야한다」.
//   - 화면(work.js workOf 의 may)과 막기(제출 · 피드백 · 다시 시도 · 다시 진행 · 버림 · 프로젝트의 서버 경로)가 같은 표를 읽는다 — 화면에서 꺼진 단추는
//     손으로 만든 요청으로도 403.
//   - 사람마다 읽을 때 셈한다. 만들어 둔 입력 화면(pro_step_ui)에는 권한을 넣지 않는다: 화면은 건 · 단계에 하나고, 보는 사람은 여럿이며, 담당은 바뀐다.
//   - 모델은 권한을 정하지 않는다.
import { L } from '../lang.js'

// Whose step it is: the ids and addresses the engine wrote on the work item (one, or a comma list), compared whole
export const holdersIn = (userId) => String(userId || '').split(',').map((x) => x.trim()).filter(Boolean)
export function holds(me, todo) {
  const ids = holdersIn(todo?.user_id)
  return !!me && (ids.includes(String(me.id)) || (!!me.email && ids.includes(String(me.email))))
}

// holder — the step's own person · starter — who started the case · admin — the company's administrators · party — a participant of the case or
// the step's person · opener — anyone with a step of the case open now · linked — in the project the case is on · seer — anyone who may see the case
export const RULES = {
  decide: ['holder'], feedback: ['holder'], document: ['holder'],
  ask: ['seer'], notify: ['seer'],
  retry: ['seer'], resend: ['party', 'admin'], // (as before this change — D15)
  release: ['starter', 'admin'],
  discard: ['opener', 'admin'],
  project: ['seer'], unlink: ['linked', 'admin'],
}

// what each is called where it is explained (the help, the conversation's answer)
export const NAMES = {
  decide: () => L('결정해서 내기', 'Decide and hand in'), feedback: () => L('에이전트에게 피드백', 'Feedback to the agent'), document: () => L('문서 고치기 · 초안 다시 쓰기', 'Edit or rewrite the document'),
  ask: () => L('질문하기', 'Ask a question'), notify: () => L('관리자에게 알리기', 'Tell the administrators'), retry: () => L('다시 시도', 'Try again'), resend: () => L('다시 진행', 'Move it on again'),
  release: () => L('기다리는 단계 시작', 'Start the waiting step'), discard: () => L('버리기', 'Discard'), project: () => L('프로젝트에 묶기', 'Put on a project'), unlink: () => L('프로젝트에서 빼기 · 옮기기', 'Take off or move the project'),
}

// is: {holder, starter, admin, party, opener, linked} (seer is a given: the case was read) → may this person?
export const allowed = (action, is = {}) => (RULES[action] || []).some((k) => k === 'seer' || is[k] === true)
export const partyOf = (me, { participants = [], todo = null } = {}) => participants.map(String).includes(String(me?.id)) || holds(me, todo)

const NOT = {
  holder: () => L('이 단계를 맡은 사람만 할 수 있어요.', 'Only the person this step is for can do this.'),
  starter: () => L('이 건을 시작한 사람이나 관리자만 할 수 있어요.', 'Only the person who started this case or an administrator can do this.'),
  party: () => L('이 건에 참여한 사람이나 관리자만 할 수 있어요.', 'Only people in this case or an administrator can do this.'),
  opener: () => L('지금 이 건의 단계를 맡은 사람이나 관리자만 할 수 있어요.', 'Only someone with a step of this case now or an administrator can do this.'),
  linked: () => L('지금 묶인 프로젝트에 들어가 있는 사람만 풀거나 옮길 수 있어요.', 'Only people in the project it is on now can take it off or move it.'),
}
export const whyNot = (action) => NOT[RULES[action]?.[0]]?.() || L('이 일을 할 권한이 없어요.', "You can't do this.")
export function assertMay(action, is) {
  if (!allowed(action, is)) throw Object.assign(new Error(whyNot(action)), { status: 403, code: 'not_allowed' })
}

const AS = {
  holder: () => L('이 단계를 맡은 사람', 'has this step'), starter: () => L('이 건을 시작한 사람', 'started this case'), admin: () => L('관리자', 'administrator'),
  party: () => L('이 건에 참여한 사람', 'in this case'), opener: () => L('지금 단계를 맡은 사람', 'has a step now'), linked: () => L('프로젝트에 있는 사람', 'in the project'),
}

// What the screen says of one action: may this person, why not in a line, and who may now — by name.
// people: {holder: [{id, name}], admin: […], …} — names every teammate sees (the case's own people and the company's administrators) · role: the step's
// role · me → {label, ok, why?, who: [{id, name, as, me?}], none?, next?}
export function explainMay(action, is, { people = {}, role = '', me = null } = {}) {
  const ok = allowed(action, is)
  const kinds = (RULES[action] || []).filter((k) => k !== 'seer')
  const who = [], seen = new Set()
  for (const k of kinds) for (const p of people[k] || []) {
    if (!p?.name || seen.has(p.id || p.name)) continue
    seen.add(p.id || p.name)
    who.push({ id: p.id || null, name: p.name, as: AS[k](), ...(me && p.id && String(p.id) === String(me.id) ? { me: true } : {}) })
  }
  const everyone = (RULES[action] || []).includes('seer')
  // a step nobody holds: said with its role, and who can settle it
  const none = !everyone && !(people[kinds[0]] || []).length && kinds[0] === 'holder'
    ? (role ? L(`「${role}」 역할을 맡은 사람이 아직 없어요.`, `Nobody has the role "${role}" yet.`) : L('이 단계를 맡은 사람이 아직 없어요.', 'Nobody has this step yet.')) : ''
  const others = who.filter((w) => !w.me).map((w) => w.name)
  const admins = (people.admin || []).filter((p) => p?.name && String(p.id) !== String(me?.id))
  let next = ''
  if (!ok) {
    if (none) next = admins.length ? L(`관리자(${admins.map((p) => p.name).join(', ')})에게 맡을 사람을 정해 달라고 하세요.`, `Ask an administrator (${admins.map((p) => p.name).join(', ')}) to choose who does it.`) : L('회사 설정에서 이 역할을 맡을 사람을 정해야 해요.', 'Someone has to be set for this role in the company settings.')
    else if (others.length) next = L(`${others[0]} 님에게 부탁하세요.`, `Ask ${others[0]}.`)
  }
  return { label: NAMES[action]?.() || action, ok, ...(ok ? {} : { why: none || whyNot(action) }), who, ...(everyone ? { everyone: true } : {}), ...(none ? { none, ask: admins.map((p) => ({ id: p.id, name: p.name })) } : {}), ...(next ? { next } : {}) }
}
