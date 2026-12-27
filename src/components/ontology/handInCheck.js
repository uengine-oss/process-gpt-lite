// 완료 기준 확인 — 내기 전에 AI 가 내용을 완료 기준과 견준다 (change start-fills-first-step, design.md D4). 업무 화면 · 채팅의 할 일 카드 · 새 건이 같이 쓴다.
//   · 사람이 모두 체크했으면 그대로 낸다. 남은 것이 있으면 서버에 묻는다(ask): 채운 것은 체크되고, 모자란 것은 까닭과 함께 보인다.
//   · 모자라면 고치고 다시 누르거나 「그대로 …」를 누른다. 글을 고치면 AI 가 체크한 것은 다시 본다(사람이 체크한 것은 둔다).
//   · AI 가 답하지 못하면 전처럼 사람이 모두 체크해야 낸다(blocked).
// ask(body) → {met, unmet, notes, seal} | {failed} | null(기준 없음). seal 은 서버의 도장 — 낼 때 함께 보내야 확인한 것이 결과에 남는다.
import { ref, computed } from 'vue'
import { uncheckedOf } from './formal.js'

// draft() → the agent's draft the first ticks came with ({} — none): ticks the agent made are the AI's too, looked at again once its words are changed
const BESIDE = new Set(['a2ui', 'checkpointsChecked', 'checkpointCheck', 'doneCheck', 'checkpoints', 'documentVersions'])
const flat = (v) => (v == null ? '' : Array.isArray(v) ? v.map(flat).join('|') : typeof v === 'object' ? String(v.url ?? v.id ?? v.value ?? v.name ?? JSON.stringify(v)) : String(v).trim())
// (a draft whose document was put in place of another since — documentVersions — is not the one the agent looked at)
export const edited = (values, draft) => !!draft?.documentVersions?.length || Object.keys(draft || {}).some((k) => !BESIDE.has(k) && k in (values || {}) && flat(values[k]) !== flat(draft[k]))
// what the screen holds against what it was filled with, each field of it: a screen made for the step has fields of its own, none of the draft's
const said = (v) => (v === false ? '' : flat(v))
export const touchedOf = (now = {}, filled = {}) => Object.keys(now).some((k) => !BESIDE.has(k) && said(now[k]) !== said(filled[k]))
export function useHandInCheck(items, ask, draft = () => ({})) {
  const checked = ref([]), verdict = ref(null), checking = ref(false), blocked = ref(false)
  const left = computed(() => uncheckedOf(items.value, checked.value))
  let byAi = new Set(), sig = null, run = 0, base = null // sig: what was looked at last — null: the draft, or what the conversation wrote (base)
  const clear = () => { run++; verdict.value = null; checking.value = false; blocked.value = false }
  function reset(first = []) { clear(); checked.value = [...first]; byAi = new Set(first); sig = null; base = null }
  // ticks an agent's draft brings later · what was shown is put away (the words changed): what the AI ticked stays the AI's
  const add = (first = []) => { for (const c of first) if (!checked.value.includes(c)) byAi.add(c); checked.value = [...new Set([...checked.value, ...first])] }
  const stale = clear
  const ticksOf = (met) => { const own = checked.value.filter((c) => !byAi.has(c)); byAi = new Set(met.filter((c) => !own.includes(c))); checked.value = [...own, ...byAi] }
  // the conversation wrote the values again: what its model says they meet takes the place of the AI's ticks before
  function rewritten(met = [], values = {}) { clear(); ticksOf(met); sig = null; base = values }
  // file: {<the document's field>: {url}} — the step's document as it is now (StepDocument.vue file()): the values do not carry it
  const seen = (body, file) => ({ ...(body?.values || {}), ...(file || {}) })
  // touched: the person changed the screen since it was filled (StepScreen.vue touched())
  // → {check} it may go in now (check: the server's seal, or null) · null: the person looks first
  async function pass(body, { asIs = false, file = null, touched = false } = {}) {
    const all = seen(body, file), now = JSON.stringify(all)
    if (asIs && verdict.value && !verdict.value.failed && now === sig) return { check: verdict.value.seal || null }
    if (sig === null ? touched || edited(all, base ? { ...draft(), ...base } : draft()) : now !== sig) { checked.value = checked.value.filter((c) => !byAi.has(c)); byAi = new Set() }
    if (!left.value.length) { blocked.value = false; return { check: now === sig ? verdict.value?.seal || null : null } }
    const mine = ++run
    checking.value = true
    verdict.value = null
    let r
    try { r = await ask(body) } catch (e) { if (e.status && e.status < 500) throw e; r = { failed: true } } finally { if (mine === run) checking.value = false }
    if (mine !== run) return null
    if (!r) return { check: null }
    sig = now
    verdict.value = r
    blocked.value = !!r.failed
    if (r.failed) return null
    // (it looked at every criterion: its word now takes the place of every tick the AI made before — only the person's stay)
    ticksOf(r.met || [])
    return left.value.length ? null : { check: r.seal || null }
  }
  // what the person ticks is theirs
  const tick = (list) => { for (const c of [...byAi]) if (!list.includes(c)) byAi.delete(c); checked.value = list }
  return { checked, verdict, checking, blocked, left, reset, add, stale, rewritten, pass, tick }
}
