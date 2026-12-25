// 대화에서 「이거 누가 할 수 있어?」 — 화면의 도움말과 같은 표로 답한다 (change process-board-case-flow, design.md D12). 건의 대화에서만 쓰는 도구 who_can:
// 낱말로 질문을 알아보지 않는다 — 어떤 말이 이 질문인지는 대화의 모델이 도구를 골라 정하고, 답은 permits.js explainMay 가 볼 때 셈한 그대로 쓴다.
import { L } from '../lang.js'
import { NAMES, RULES } from './permits.js'

export const WHO_CAN = {
  type: 'function',
  function: {
    name: 'who_can',
    description: '이 건의 지금 단계에서 어떤 일을 누가 할 수 있는지, 나는 왜 못 하는지, 누구에게 부탁하면 되는지 답한다. 예: 「이거 누가 승인할 수 있어?」, 「왜 버튼이 안 눌려?」, 「누가 다시 돌릴 수 있어?」. 권한을 바꾸거나 단계를 내지는 않는다.',
    parameters: { type: 'object', properties: {
      action: { type: 'string', enum: [...Object.keys(RULES), 'all'], description: '무엇을 묻나: decide 결정 · 승인해서 내기, feedback 에이전트에게 피드백, document 문서 고치기, ask 질문, notify 관리자에게 알리기, retry 에이전트 다시 시도, resend 다시 진행, release 기다리는 단계 시작, discard 버리기, project 프로젝트에 묶기, unlink 프로젝트에서 빼기. 하나로 정해지지 않으면 all' },
    }, required: ['action'] },
  },
}

// one action in words: who (by name and why them), and — when this person can't — why and what to do
function lineOf(name, m) {
  const who = m.everyone ? L('이 건을 볼 수 있는 사람 누구나', 'anyone who can see this case') : m.who.length ? m.who.map((w) => `${w.name}${w.me ? L(' (나)', ' (you)') : ''} — ${w.as}`).join(', ') : m.none || L('지금은 없어요', 'nobody now')
  return `- **${name}**: ${who}${m.ok ? '' : `\n  ${[m.why === m.none ? '' : m.why, m.next].filter(Boolean).join(' ')}`}`
}
// (pure) work: work.js workOf's → the answer
export function whoText(work, action = 'all') {
  const may = work?.may || {}
  const step = work?.step?.name || ''
  if (!Object.keys(may).length) return L('이 건은 지금 할 일이 남아 있지 않아요.', 'Nothing is left to do on this case now.')
  const keys = Object.keys(may).filter((k) => action === 'all' || k === action || (action === 'decide' && k.startsWith('way:')))
  // (an action that does not stand at this step now: said, with what does)
  const shown = keys.length ? keys : Object.keys(may)
  const head = keys.length ? L(`지금 단계 「${step}」에서 할 수 있는 사람이에요.`, `At the step now, "${step}":`) : L(`「${NAMES[action]?.() || action}」은(는) 지금 단계 「${step}」에 없는 일이에요. 지금 있는 일은 이래요.`, `"${NAMES[action]?.() || action}" is not something this step, "${step}", has now. What it has:`)
  return [head, '', ...shown.map((k) => lineOf(k.startsWith('way:') ? may[k].label : NAMES[k]?.() || k, may[k]))].join('\n')
}
export async function whoCanTurn(user, instId, action) {
  const { workOf } = await import('./work.js')
  const { work } = await workOf(user, instId)
  return whoText(work, String(action || 'all'))
}
