// May this person raise this work now, and to which rung (change raise-model-and-learn, spec 「올릴 수 있는 사람과 횟수와 비용을 지킨다」 ·
// 「회사 밖 모델로 처음 나갈 때는 …」)? Asked when the button is pressed and once more right before the higher model is called.
import { config } from '../../config.js'
import { L } from '../lang.js'
import * as llmKeys from '../llmKeys.js'
import { ladderFor } from './ladder.js'
import * as S from './store.js'

export class RaiseError extends Error {
  constructor(status, code, message, data = {}) { super(message); this.status = status; this.code = code; this.data = data }
}
const no = (...a) => { throw new RaiseError(...a) }
export const overText = () => L('오늘 올릴 수 있는 횟수를 다 썼어요.', "You've used up today's raises.")

// from · to: rung keys (to: the next one when not given). again: the highest rung once more, because the person said what was missing — never by itself. ask: say what leaves the company before it does (409 external)
export async function check({ user, threadId, from = null, to = null, external = false, again = false, tenant = config.tenantId, ladder: ladderOf = ladderFor, admit = llmKeys.admit }) {
  const ladder = await ladderOf(tenant, user.id).catch(() => no(503, 'unread', L('요금제나 모델 목록을 읽지 못해 올리지 않았어요. 잠시 뒤에 다시 눌러 주세요.', "Couldn't read your plan or the model list, so nothing was raised. Please try again in a moment.")))
  if (!ladder.on) no(409, 'off', L('지금은 더 높은 모델로 올릴 수 없어요.', 'Raising to a higher model is not available now.'))
  const at = Math.max(0, ladder.rungs.findIndex((r) => r.key === from))
  const same = again && at === ladder.rungs.length - 1 && (!to || to === ladder.rungs[at].key)
  const i = same ? at : to ? ladder.rungs.findIndex((r) => r.key === to) : at + 1
  const rung = ladder.rungs[i]
  if (!rung && !to) no(409, 'top', L('가장 높은 모델이 이미 하고 있어요.', 'The highest model is already on it.'))
  if (!rung || (i <= at && !same)) no(409, 'rung', L('그 등급으로는 올릴 수 없어요.', "Can't raise to that level."))
  if (rung.locked) no(403, 'seat', L('지금 요금제에 없는 등급이에요.', 'This level is not in your current plan.'))
  await admit().catch((e) => no(e.code === 'quota_exceeded' || e.code === 'rate_limited' ? 429 : 503, e.code || 'unread', e.code ? e.message : L('남은 사용량을 읽지 못해 올리지 않았어요.', "Couldn't read your remaining usage, so nothing was raised.")))
  const start = ladder.rungs[0]
  if (rung.external && rung.provider !== start.provider && !(await S.consented(tenant, user.id, threadId, rung.provider))) {
    if (!external) no(409, 'external', L(`이 대화와 붙인 자료가 회사 밖 ${rung.provider}에 전달돼요. 이 방에서 처음이라 한 번 확인해요.`, `This conversation and its attachments will go to ${rung.provider}, outside the company. Asked once for this room.`), { provider: rung.provider, rung: rung.key })
    await S.consent(tenant, user.id, threadId, rung.provider)
  }
  return { ladder, rung, from: ladder.rungs[at] }
}
