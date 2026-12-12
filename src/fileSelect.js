// 파일 여러 개 고르기 — the page's one selection (2026-12-11 휴대폰 녹화: 「이 몇 개를 내가 선택해가지고 … 여러 개를 선택한 다음에 이걸 길게 다시
// 눌러가지고 프로젝트로 전송한다든지 새 프로젝트로 하기, 팀원에게 보내는다든지」 — change openspec/changes/file-multi-select, spec file-multi-select).
// Started from a file's menu 「여러 개 고르기」 (FileCardMenu.vue) or, with a mouse, the round mark a file shows under the pointer
// (PickMark.vue). While it lasts, every file the page shows (a chat card, a grouped card's row, the pile's tiles, the list's rows, the folder
// view's files) presses to pick or unpick, Shift and press picks a range (the view's outputs order), and a hold · right-click · ⋯ opens the
// picked files' menu (FileSelectBar.vue — the bar in the composer's place). It ends with ×, Esc, the browser's back, another view, nothing
// picked, or an action done. The rules are src/fileSelectRules.js.
import { reactive, markRaw } from 'vue'
import { useApp } from './stores/app.js'
import { isCard, rangeIds, afterPress, viewKey } from './fileSelectRules.js'

// on · view (the view's key when it started) · ids (picked, in the order picked) · msgs (id → card) · anchor (the last pressed — Shift's start)
// menu: the picked files' menu open ({from} — where the focus goes back) · hosts: chat columns on the page (where the bar can be)
// left: counted up when an action is done (the files' box puts itself away — ArtifactStack.vue)
export const pick = reactive({ on: false, view: '', ids: [], msgs: {}, anchor: null, menu: null, hosts: 0, left: 0 })
export const viewKeyOf = (app) => viewKey({ mode: app.mode, activeId: app.activeId, convFilter: app.convFilter, topicFilter: app.topicFilter, fork: app.forkNow?.id || '' })
export const isPicked = (id) => pick.on && pick.ids.includes(String(id))
export const pickedMsgs = () => pick.ids.map((id) => pick.msgs[id]).filter(Boolean)
const idOf = (m) => String(m?.id || '')

// The browser's back ends it (an Android back gesture): one entry of the same address is put on when it starts — its back comes as a
// popstate on the entry before it, and only ends the selection. Ended another way, that entry is taken off again (the next back goes back).
let pushed = false
function pushBack() {
  if (typeof history === 'undefined' || pushed) return
  try { history.pushState({ ...(history.state || {}), filePick: true }, ''); pushed = true } catch { /* no history here */ }
}
if (typeof window !== 'undefined') {
  window.addEventListener('popstate', () => {
    if (!pushed || history.state?.filePick) return
    pushed = false
    if (pick.on) endPick('back')
  })
}

export function startPick(msg) {
  if (!isCard(msg)) return false
  const id = idOf(msg)
  if (pick.on) { if (!pick.ids.includes(id)) togglePick(msg); return true }
  Object.assign(pick, { on: true, view: viewKeyOf(useApp()), ids: [id], msgs: { [id]: markRaw(msg) }, anchor: id, menu: null })
  pushBack()
  return true
}
// a press while picking: toggled; with Shift (range), the files between the last pressed and this one — the view's outputs order
export function togglePick(msg, { shift = false } = {}) {
  if (!pick.on || !isCard(msg)) return
  const id = idOf(msg)
  let range = null
  if (shift && pick.anchor) {
    const app = useApp()
    const order = (app.artifacts?.items || []).map((x) => idOf(x.msg))
    range = rangeIds(order, pick.anchor, id)
    if (range) for (const x of app.artifacts.items) if (range.includes(idOf(x.msg)) && !pick.msgs[idOf(x.msg)]) pick.msgs[idOf(x.msg)] = markRaw(x.msg)
  }
  pick.msgs[id] ||= markRaw(msg)
  pick.ids = afterPress(pick.ids, id, { range })
  pick.anchor = id
  if (!pick.ids.length) endPick('empty')
}
// why: close · esc · back · view · empty · done
export function endPick(why = 'close') {
  if (!pick.on) return
  Object.assign(pick, { on: false, view: '', ids: [], msgs: {}, anchor: null, menu: null })
  if (why === 'done') pick.left++
  if (why !== 'back' && pushed && typeof history !== 'undefined' && history.state?.filePick) { pushed = false; history.back() }
}
// cards gone from the page while picked (deleted on another screen): out of the selection
export function keepOnly(present) {
  if (!pick.on) return
  const ids = pick.ids.filter((id) => present.has(id))
  if (ids.length === pick.ids.length) return
  pick.ids = ids
  if (!ids.length) endPick('empty')
}

// ---- what the files the page shows do with it ----
const focusBack = () => { const a = typeof document !== 'undefined' ? document.activeElement : null; return a && a !== document.body ? markRaw(a) : null }
// pressed: picks while picking (never opens the file), else what pressing it did
export function pressFile(msg, e, open) {
  if (!pick.on || !isCard(msg)) return open?.()
  e?.preventDefault?.()
  togglePick(msg, { shift: !!e?.shiftKey })
}
// held · right-clicked · Shift+F10 (components/holdMenu.js v-hold): while picking, the picked files' menu (this one picked first), else its own
export const holdFile = (msg, own) => (el, at) => {
  if (!pick.on || !isCard(msg)) return own?.(el, at)
  if (!pick.ids.includes(idOf(msg))) togglePick(msg)
  pick.menu = { from: at?.touch ? null : focusBack() }
}
// its ⋯: the same
export function moreFile(msg, e, own) {
  if (!pick.on || !isCard(msg)) return own?.(msg, e)
  if (!pick.ids.includes(idOf(msg))) togglePick(msg)
  pick.menu = { from: e?.currentTarget ? markRaw(e.currentTarget) : null }
}
// the attributes a file's button carries while picking (aria-pressed — a screen reader says whether it is picked)
export const pressedAttr = (msg) => (pick.on && isCard(msg) ? (isPicked(msg.id) ? 'true' : 'false') : null)
