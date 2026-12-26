// 갈림길의 결정 — 정의에서 길이 둘 이상 나가는 단계는 사람이 그 길을 고른다 (change process-board-case-flow, design.md D3). PO 12-25 녹화: 결정하는
// 단계인데 승인 하나뿐이고, 어디로 갈지는 엔진이 짐작했다. 여기는 셈만 한다(부르는 것 없음 — mapengine.js 가 길과 조건을 읽어 준다):
//   - 결정하는 단계인지는 그 단계에서 나가는 길의 수로만 안다. 단계 이름이나 글의 뜻은 보지 않는다. 나란히 하는 두 일(AND)은 고르는 것이 아니다.
//   - 길마다 단추 하나: 다음 단계로 가는 길 「진행」(둘 이상이면 「진행 · <단계>」), 이 건이 이미 한 단계로 가는 길 「돌려보내기 · <단계>」, 끝으로
//     가는 길 「거부」 — 지난 건이 가장 많이 간 길이 끝이면 거부가 아니라 「마치기」. 정의에 쓰인 조건 글이 그 아래에 보인다.
//   - 이 길로 오면 꼭 하는 단계가 있으면 그 단계를 돌아가는 「진행」 · 「마치기」는 두지 않는다(정의의 간선 조건).
//   - 끝으로도 앞 단계로도 가는 길이 없으면 「거부」를 더한다: 까닭을 적어야 하고 건이 끝난다(PO 결정 거리 — design.md).
import { L, withLang } from '../lang.js'
import { END } from './stats.js'

const KINDS = ['go', 'back', 'finish', 'reject']
const labelOf = (kind, to, many) => (kind === 'go' ? (many ? L(`진행 · ${to}`, `Go on · ${to}`) : L('진행', 'Go on'))
  : kind === 'back' ? L(`돌려보내기 · ${to}`, `Send back · ${to}`) : kind === 'finish' ? L('마치기', 'Finish') : L('거부', 'Reject'))
// the label as a form's option keeps it (run.js contractOf) · and back: an option a snapshot wrote by this rule, in either language, named for whoever
// looks at it — any other option keeps its own words (stepUi/ways.js)
export const valueOf = (label) => label.replace(/['"<>\\]/g, ' ').replace(/\s+/g, ' ').trim()
export function labelFor(written, kind, to) {
  for (const many of [true, false]) if (['ko', 'en'].some((l) => valueOf(withLang(l, () => labelOf(kind, to, many))) === written)) return labelOf(kind, to, many)
  return null
}

// outs: mapengine.js waysOut's [{to, p, cond, around?}] · par: its parallel pair · texts: to → the way's condition text · done: Set of the steps this
// case already did → [{to, kind, label, cond, needsReason, added?}] | null (nothing to choose)
export function optionsOf(outs = [], { par = null, texts = new Map(), done = new Set() } = {}) {
  if (par || outs.length < 2) return null
  // (「마치기」 only where past cases went to the end more than any other way: a tie, or no past case, says nothing — 「거부」, which asks why)
  const top = Math.max(0, ...outs.filter((o) => o.to !== END).map((o) => o.p || 0))
  const kindOf = (o) => (o.to === END ? ((o.p || 0) > top ? 'finish' : 'reject') : done.has(o.to) ? 'back' : 'go')
  // a way around a step this case must pass (spec edge-condition-run 「다음 단계를 고를 때 꼭 하는 간선을 지난다」) is not offered — sending the
  // case back and rejecting it still are
  const rows = outs.map((o) => ({ o, kind: kindOf(o) })).filter((r) => !r.o.around || r.kind === 'back' || r.kind === 'reject')
  const many = rows.filter((r) => r.kind === 'go').length > 1
  const list = rows.sort((a, b) => KINDS.indexOf(a.kind) - KINDS.indexOf(b.kind) || (b.o.p || 0) - (a.o.p || 0))
    .map(({ o, kind }) => ({ to: o.to, kind, label: labelOf(kind, o.to, many), cond: o.cond || texts.get(o.to) || '', needsReason: kind === 'reject', ...(o.roles?.length ? { roles: o.roles } : {}) }))
  if (list.every((x) => x.kind === 'go')) list.push({ to: END, kind: 'reject', label: labelOf('reject'), cond: '', needsReason: true, added: true })
  return list
}

// what a person chose, checked against the step's ways as they are now → {to, kind, label, cond, reason} | throws {status, code}
const refuse = (status, message, code) => Object.assign(new Error(message), { status, code })
export function checkDecision(options, { to = '', reason = '' } = {}) {
  const o = (options || []).find((x) => x.to === String(to))
  if (!o) throw refuse(409, L('그 길은 이 단계에서 더 고를 수 없어요 — 화면을 다시 읽어 주세요.', "That way can't be taken from this step any more — read the screen again."), 'no_way')
  const why = String(reason || '').trim().slice(0, 1000)
  if (o.needsReason && !why) throw refuse(400, L('거부하는 까닭을 적어 주세요.', 'Say why you reject it.'), 'reason')
  return { to: o.to, kind: o.kind, label: o.label, cond: o.cond, reason: why }
}

// the decision as the step's own values: what the next steps and the step's tab read (the engine reads it from the step record — `decided`)
export const decisionValues = (d) => ({ decision: d.label, ...(d.reason ? { decision_reason: d.reason } : {}) })
