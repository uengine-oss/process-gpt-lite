// 완료 기준 확인 — 내기 전에 AI 가 내용을 완료 기준과 견준다 (change start-fills-first-step, design.md D4). 업무 화면 · 채팅의 할 일 카드 · 새 건이 같이 쓴다.
//   · 사람이 모두 체크했으면 그대로 낸다. 남은 것이 있으면 서버에 묻는다(ask): 채운 것은 체크되고, 모자란 것은 까닭과 함께 보인다.
//   · 모자라면 고치고 다시 누르거나 「그대로 …」를 누른다. 글을 고치면 AI 가 체크한 것은 다시 본다(사람이 체크한 것은 둔다).
//   · AI 가 답하지 못하면 전처럼 사람이 모두 체크해야 낸다(blocked).
// ask(body) → {met, unmet, notes, seal} | {failed} | null(기준 없음). seal 은 서버의 도장 — 낼 때 함께 보내야 확인한 것이 결과에 남는다.
import { ref, computed } from 'vue'
import { uncheckedOf } from './formal.js'

export function useHandInCheck(items, ask) {
  const checked = ref([]), verdict = ref(null), checking = ref(false), blocked = ref(false)
  const left = computed(() => uncheckedOf(items.value, checked.value))
  let byAi = new Set(), sig = '', run = 0
  function reset(first = []) { run++; checked.value = [...first]; verdict.value = null; checking.value = false; blocked.value = false; byAi = new Set(); sig = '' }
  const of = (body) => JSON.stringify(body?.values || {})
  // → {check} it may go in now (check: the server's seal, or null) · null: the person looks first
  async function pass(body, { asIs = false } = {}) {
    const now = of(body)
    if (asIs && verdict.value && !verdict.value.failed && now === sig) return { check: verdict.value.seal || null }
    if (now !== sig) { checked.value = checked.value.filter((c) => !byAi.has(c)); byAi = new Set() }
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
    byAi = new Set((r.met || []).filter((c) => !checked.value.includes(c)))
    checked.value = [...checked.value, ...byAi]
    return left.value.length ? null : { check: r.seal || null }
  }
  // what the person ticks is theirs
  const tick = (list) => { for (const c of [...byAi]) if (!list.includes(c)) byAi.delete(c); checked.value = list }
  return { checked, verdict, checking, blocked, left, reset, pass, tick }
}
