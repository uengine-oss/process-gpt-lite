// 채팅과 에이전트가 회사 자료를 묻는 곳(change data-ask-anywhere, design D1 · 「채팅과 에이전트」). 묻는 길은 하나다: lib/sor/ask.js. 여기서는 어디서 묻는지와 누가 읽는지를 정한다.
//   TOOL      처리 방법 판단의 도구(company_data). 어떤 말이 이 물음인지는 그 모델이 고른다. 낱말로 알아보지 않는다
//   chatTurn  채팅의 한 턴: 계획 카드를 붙들어 두고 묻는다 → {done, msg} 또는 {why}: 회사 자료로는 답할 수 없으니 본래 차례가 맡는다
//   alone     「내가 볼 수 있는 것까지 보기」: 방이 아니라 그 사람의 채팅에 답한다 · redo 「다시 찾기」
//   AGENT     에이전트의 도구(pgpt-team). 사람은 신원으로, 방은 지금 도는 턴으로 안다. 방을 모르면 답하지 않는다
import { q } from './supa.js'
import { L } from './lang.js'
import * as TP from './turnPlan.js'
import { addMessage, updateMessage, mainThread, history } from './store.js'

const sor = () => import('./sor/index.js')
export const TOOL = {
  type: 'function',
  function: {
    name: 'company_data',
    description: "A question that is answered by counting, finding or comparing the company's own process cases or company data: how many, which ones, how much in total or on average, how long, who holds them, what is written in a step of a case (「진행 중인 견적 건은 몇 건이야?」, 「열흘 넘게 멈춘 건은?」, 「이번 달 계약 금액 합계」, 「고객이 가격이 비싸다고 한 건은?」, in a case's conversation 「요청한 금액이 얼마야?」). NOT for: opening my to-dos or the list of running cases (process), starting or changing a case (process), why something happened or what to do about it, making a report, a document or a file out of it, changing the data, general knowledge, or facts outside the company — for those do not use this tool.",
    parameters: { type: 'object', properties: {} },
  },
}
// is it there for this person: their own typed words, with nothing attached, in a company that has it ready
export const offered = async (user) => { try { return await (await sor()).canOpen(user) } catch { return false } }

const FLOW = () => ({ kind: 'data', label: L('회사 자료', 'Company data') })
export const lineText = (x) => (x.phase === 'line' ? L(`앞의 물음을 읽고 있어요 · 앞에 ${x.ahead}개`, `Reading other questions first · ${x.ahead} ahead`) : x.total ? L(`원본을 읽고 있어요 · ${x.total}건 가운데 ${x.done}건 읽었어요`, `Reading the originals · ${x.done} of ${x.total} read`) : L('원본을 읽고 있어요', 'Reading the originals'))
// who reads what is said in a room → [ids of the others] · null: not a room this person's question can be told in
export async function readersOf(user, thread) {
  if (!thread) return null
  const mine = String(thread.user_id) === String(user.id)
  if (thread.kind !== 'project') return mine ? [] : null
  const m = await (await import('./projectMembers.js')).membersOf(thread)
  const all = [m.owner, ...m.members].map((p) => String(p.id))
  return mine || all.includes(String(user.id)) ? all.filter((id) => id !== String(user.id)) : null
}
const scopeOf = (thread) => (thread?.kind === 'process' && thread.ref ? { kind: 'case', id: String(thread.ref) } : thread?.kind === 'project' ? { kind: 'project', id: String(thread.id) } : { kind: 'all' })
// what a message keeps of an answer: the screen draws it (src/components/data/DataChatAnswer.vue), and the next question goes on from it
const keep = (user, a) => ({ kind: a.kind, id: a.id || null, said: a.said, scope: a.scope, asker: String(user.id), ...(a.name ? { name: a.name } : {}), ...(a.where ? { where: a.where } : {}), ...(a.more ? { more: true } : {}), ...(a.why ? { why: a.why } : {}), ...(a.result ? { result: a.result, plan: a.plan, connection: a.connection || null } : {}), ...(a.kind === 'busy' ? { plan: a.plan, connection: a.connection || null } : {}) })
const said = async (a, o) => (await import('./sor/tell.js')).tell(a, o)

export async function chatTurn({ user, threadId, thread, text, hist = [], turn = null, tag = {}, deps = {} }) {
  const S = await sor(), signal = turn?.abort?.signal || null, room = await readersOf(user, thread)
  if (room === null) return { why: '' }
  TP.withhold(turn, FLOW())
  TP.stage(turn, 'data', { text: L('회사 자료에서 찾는 중', 'Looking in the company data') })
  const past = hist.slice(0, -1).filter((m) => typeof m.content === 'string').slice(-6).map((m) => ({ who: m.role === 'user' ? 'me' : 'you', text: m.content }))
  // (「그 가운데」: the plan of the last answer here, when nothing else was said since)
  const last = (await history(threadId, 4).catch(() => [])).filter((m) => m.role === 'agent').at(-1)?.content?.data
  let id = null
  const post = async (a) => { TP.answeredHere(turn, FLOW()); return { done: true, msg: await addMessage(user.id, threadId, 'agent', 'text', { text: await said(a), data: keep(user, a), ...tag }) } }
  try {
    const a = await S.ask(user, { text, scope: scopeOf(thread), room: room.length ? room : null, history: past, about: last?.asker === String(user.id) ? last.plan : null },
      { ...deps, signal, live: (x) => { if (typeof x !== 'object') return; id = x.id; TP.stage(turn, 'data', { text: lineText(x), detail: x.phase === 'read' ? 'read' : 'line' }) } })
    // (not of the company's cases, no such calculation, not understood: whoever would have had it does, and is told why)
    if (a.kind === 'say' && ['none', 'missing', 'unclear'].includes(a.why)) { TP.release(turn); return { why: L(`(회사 자료에서 먼저 찾아 보았지만 셀 수 없었습니다: ${a.say} 건 수나 금액을 직접 적게 되면 회사 자료에서 센 것이 아니라고 함께 말하세요.)`, `(The company data was looked in first but could not answer: ${a.say} If you state counts or amounts yourself, say they were not counted from the company data.)`) } }
    return await post(a)
  } catch (e) {
    if (signal?.aborted) { if (id) { await post({ kind: 'stopped', id, said: text, scope: scopeOf(thread), message: L('멈췄어요.', 'Stopped.') }).catch(() => {}); if (turn) turn.told = true } throw turn ? Object.assign(new Error('stopped while the company data was looked in'), { turnStopped: true }) : e }
    if (!e.status) console.warn('[company data] chat', e.message)
    return post({ kind: 'failed', id: null, said: text, scope: scopeOf(thread), message: e.status ? e.message : L('지금은 답하지 못해요. 잠시 뒤에 다시 물어봐 주세요.', "This can't be answered right now. Try again shortly.") })
  }
}
// 건의 화면의 「질문하기」와 대화창의 물음: 그 건에 적힌 값이나 셈이면 그 답의 말풍선을, 까닭을 묻는 말이면 null 을 준다(boards/work.js 가 지금 길로 답한다)
export async function caseTurn({ user, instId, text, deps = {} }) {
  if (!await offered(user)) return null
  const S = await sor(), scope = { kind: 'case', id: String(instId) }
  let id = null, a
  try { a = await S.ask(user, { text, scope }, { ...deps, live: (x) => { if (x?.id) id = x.id; deps.live?.(x) } }) } catch (e) {
    // (the page was left while it read: its place keeps the way back to it. Anything else that fails goes on as a question about the case: boards/work.js answers from its text)
    if (deps.signal?.aborted && id) a = { kind: 'stopped', id, said: text, scope, message: L('멈췄어요.', 'Stopped.') }
    else throw e
  }
  if (a.kind === 'say' && ['none', 'missing', 'unclear', 'ask'].includes(a.why)) return null
  return { text: await said(a), data: keep(user, a) }
}
// (an answer that goes into a conversation is waited for here: leaving the screen doesn't stop it, only 「멈추기」 does)
const stays = ({ signal, ...on }) => on
// what this person may see beyond the room: the same question by their own right, into their own chat
export async function alone(user, id, on = {}) {
  const S = await sor(), had = await S.questions.one(user, id), a = await S.ask(user, { text: had.said, scope: had.scope }, stays(on)), t = await mainThread(user.id)
  await addMessage(user.id, t.id, 'agent', 'text', { text: `${L(`방에서 물은 것: ${had.said}`, `Asked in a room: ${had.said}`)}\n\n${await said(a)}`, data: keep(user, a), private: { owner: String(user.id) } })
  return { ok: true, thread: String(t.id) }
}
// the message of mine an answer stands in, and who reads it there now → {m, room: null | [ids]} · not in that room any more: refused
async function placeOf(user, id, message) {
  if (!message) return { m: null }
  const [m] = await q(`select m.id, m.thread_id, m.content from pro_messages m where m.id::text = $1 and m.content->'data'->>'id' = $2 and m.content->'data'->>'asker' = $3`, [String(message), String(id), String(user.id)])
  if (!m) return { m: null }
  const [t] = await q('select id, user_id, kind, ref from pro_threads where id = $1', [m.thread_id]), room = await readersOf(user, t)
  if (room === null) throw (await import('./sor/access.js')).denied()
  return { m, room: room.length ? room : null }
}
// 「모든 프로세스에서 찾기」 under it: the same question over everything, still only what everyone in that room may see, as a new answer there
export async function wide(user, id, on = {}) {
  const S = await sor(), had = await S.questions.one(user, id), at = await placeOf(user, id, on.message), a = await S.ask(user, { text: had.said, scope: { kind: 'all' }, room: at.room || null }, at.m ? stays(on) : on)
  if (at.m) { const { conv, context, private: own } = at.m.content; await addMessage(user.id, at.m.thread_id, 'agent', 'text', { text: await said(a), data: keep(user, a), ...(conv ? { conv } : {}), ...(context ? { context } : {}), ...(own ? { private: own } : {}) }) }
  return a
}
// 「다시 찾기」 under a message of mine: what it says is replaced. In a room it is read for the people who are in it now
export async function redo(user, id, on = {}) {
  const S = await sor(), at = await placeOf(user, id, on.message), a = await S.reading.redo(user, id, at.m ? { ...stays(on), room: at.room } : on)
  if (at.m) await updateMessage(user.id, at.m.id, { text: await said(a), data: { ...at.m.content.data, ...(a.more === false ? { more: false } : {}), ...keep(user, { ...a, scope: at.m.content.data.scope }) } })
  return a
}

// ---------- the agent's tool ----------
export const AGENT = 'company_data_ask'
export const agentTool = (lang = 'ko') => ({
  name: AGENT,
  description: lang === 'en'
    ? "Ask the company's own data in one plain sentence: how many process cases, which ones, totals, averages, how long, what is written in them. Use it for every number about the company's cases or data that goes into your answer or a report — never count or guess them yourself. The answer says what was counted and how many were missing: pass that on. If it says it can't answer, and you still state a number, say it wasn't counted from the company data. If it says it is still reading, ask the same question again in a minute."
    : '회사의 프로세스 건과 회사 자료를 한 문장으로 묻는다: 몇 건인지, 어느 건인지, 합계 · 평균, 걸린 시간, 건에 적힌 내용. 답이나 보고서에 넣을 회사의 건 수와 금액은 모두 이 도구로 센다. 직접 세거나 짐작하지 않는다. 답에는 무엇으로 셌고 몇 건이 모자라는지가 들어 있으니 그대로 전한다. 답할 수 없다고 했는데도 숫자를 적으면 회사 자료에서 센 것이 아니라고 함께 말한다. 아직 읽는 중이라고 하면 1분쯤 뒤에 같은 물음을 다시 한다.',
  inputSchema: { type: 'object', properties: { question: { type: 'string', description: lang === 'en' ? "One question, in the person's own words where possible" : '물을 것 한 문장(사람이 쓴 말을 되도록 그대로)' } }, required: ['question'] },
})
export const AGENT_WAIT_MS = 240_000
const nowhere = () => L('어느 대화에서 묻는지 알 수 없어 숫자를 드리지 않아요. 사람에게 데이터 화면에서 물어보라고 안내해 주세요.', "It can't be told which conversation this is for, so no number is given. Ask the person to use the data screen.")
export async function agentAsk(user, { question } = {}, { conv = null, deps = {} } = {}) {
  let thread = null
  try {
    const t = (await import('./mailOut.js')).callingTurn(String(user.id), conv), rows = t ? await q('select id, user_id, kind, ref from pro_threads where id = $1', [t.threadId]) : conv ? await q('select id, user_id, kind, ref from pro_threads where conversation_id = $1 limit 2', [conv]) : []
    thread = rows.length === 1 ? rows[0] : null
  } catch { /* two runs that can't be told apart */ }
  const room = await readersOf(user, thread)
  if (room === null) return { ok: false, cannot: nowhere() }
  const a = await (await sor()).ask({ id: user.id, email: user.email, name: user.name, jwt: user.jwt }, { text: question, scope: scopeOf(thread), room: room.length ? room : null }, { ...deps, keep: true, maxMs: deps.maxMs ?? AGENT_WAIT_MS })
  if (a.kind === 'answer') return { ok: true, answer: await said(a, { max: 50 }), ...(a.result.whole === false ? { incomplete: a.result.first } : {}) }
  if (a.kind === 'reading') return { ok: false, still_reading: lineText(a), next: L('1분쯤 뒤 같은 물음을 다시 하면 읽던 것을 이어 받아요.', 'Ask the same question again in about a minute to get its answer.') }
  if (a.kind === 'busy') return { ok: false, cannot: a.message, next: L('조금 뒤에 다시 물어보세요.', 'Ask again a little later.') }
  return { ok: false, cannot: a.say || a.message, note: L('숫자를 짐작하지 마세요. 그래도 숫자를 적으면 회사 자료에서 센 것이 아니라고 말하세요.', "Don't guess the number. If you still state one, say it was not counted from the company data.") }
}
