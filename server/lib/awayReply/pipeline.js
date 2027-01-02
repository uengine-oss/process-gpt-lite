// 자리 비움 대신 답의 모델 부분 — 걸러진 조각(core.keepMaterial 을 거친 것)과 질문만 받아 판정 → (답함 · 일부만이면) 답 쓰기 → 글.
// 데이터베이스를 읽지 않는다: 서비스(lib/awayReply/service.js) · 설정 미리 보기 · 실제 모델 평가(server/eval/awayReply)가 같은 함수를 쓴다.
// 모델은 chat(lib/llm.js chat 꼴)으로 받는다. 시간 한도(deadline)를 판정과 답 쓰기가 나눠 쓰고, 넘으면 넘김이다.
// 넘김 글은 모델 · 자료 없이 고정 문구다. 답 글의 표시와 일부 답의 끝 문장은 여기서 붙인다(core.replyText).
import * as C from './core.js'
import { named } from '../modelTrace.js'

// a call that ran out of time: by the error's kind (AbortSignal.timeout's TimeoutError, an abort) or by the clock — never by reading its words
const timedOut = (e, left) => e?.name === 'TimeoutError' || e?.name === 'AbortError' || left() <= 0

// → { final: answer|partial|handoff|none, why, judge, used: [ref], body, reply, judgeMs, composeMs, inputs: [the text each model was given] }
// calendar: the server's calendar block (lib/dayCalendar.js — change weekday-from-date): the composer writes a date's weekday from it, never a
// wrong one copied from the material
export async function answer({ owner, allowTopics = '', neverTopics = '', relation = '', today = '', question, kept = [], rules = C.DEFAULT_RULES, text = C.DEFAULT_RULES.text.ko,
  prompts, chat, model, deadline = Date.now() + rules.timeoutMs, noteLabel, calendar = '', source = 'bundled' } = {}) {
  const out = { final: 'handoff', why: null, judge: null, used: [], body: null, reply: null, judgeMs: 0, composeMs: 0, inputs: [] }
  const handoff = (why) => { out.final = 'handoff'; out.why = why; out.used = []; out.body = null; out.reply = C.handoffText(text, owner); return out }
  // nothing to answer from: no model at all
  if (!kept.length) return handoff('no_material')
  const { view, byId } = C.modelView(kept, noteLabel ? { noteLabel } : {})
  const left = () => deadline - Date.now()
  const user = C.judgeInput({ owner, allowTopics, neverTopics, relation, today, question, view })
  out.inputs.push(`${prompts.judge}\n${user}`)
  let raw = null, err = null
  const t1 = Date.now()
  try {
    if (left() < 300) throw Object.assign(new Error('timed out'), { name: 'TimeoutError' })
    const msg = await chat({ model, messages: [{ role: 'system', content: prompts.judge }, { role: 'user', content: user }], schema: { name: 'away_judge', schema: C.JUDGE_SCHEMA },
      temperature: 0, timeoutMs: Math.max(300, left()), maxTokens: rules.judgeMaxTokens, think: false, prompt: named('away-reply/judge', prompts.judge, { source }) })
    raw = msg?.content ?? null
  } catch (e) { err = timedOut(e, left) ? 'timeout' : 'judge_error' }
  out.judgeMs = Date.now() - t1
  const j = raw != null ? C.parseJudge(raw, new Set(byId.keys())) : null
  out.judge = j ? { decision: j.decision, confidence: j.confidence, usable: j.usable, invented: j.invented, grounded: j.grounded, reason: j.reason } : { error: err || 'parse' }
  const s = C.settle(j, rules.threshold)
  if (!j) return handoff(err || 'judge_error')
  if (s.final === 'none') { out.final = 'none'; out.why = null; return out }
  if (s.final === 'handoff') return handoff(s.why)
  // the answer: only the fragments the judge chose go to the composer
  const usable = j.usable.map((id) => byId.get(id))
  const cuser = JSON.stringify({ owner, relation, decision: s.final, question, material: view.filter((v) => j.usable.includes(v.id)), ...(calendar ? { calendar } : {}) })
  out.inputs.push(`${prompts.compose}\n${cuser}`)
  const t2 = Date.now()
  let body = '', cerr = null
  try {
    if (left() < 300) throw Object.assign(new Error('timed out'), { name: 'TimeoutError' })
    const msg = await chat({ model, messages: [{ role: 'system', content: prompts.compose }, { role: 'user', content: cuser }], temperature: 0.2,
      timeoutMs: Math.max(300, left()), maxTokens: rules.composeMaxTokens, think: false, prompt: named('away-reply/compose', prompts.compose, { source }) })
    body = C.cleanReply(msg?.content, usable.map((f) => f.text), { replyChars: rules.replyChars, marks: [text.mark] })
  } catch (e) { cerr = timedOut(e, left) ? 'timeout' : 'compose_error' }
  out.composeMs = Date.now() - t2
  if (!body) return handoff(cerr || 'compose_error')
  out.final = s.final
  out.used = usable.map((f) => f.ref)
  out.body = body
  out.reply = C.replyText(text, owner, body, s.final === 'partial')
  return out
}
