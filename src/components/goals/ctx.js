// What the parts of the goals' sheet share (ProjectGoalsSheet.vue provides it): the state on screen, whether this person may change it, one
// change at a time with its failure said in words, the way to a piece of evidence, and a word for the screen reader.
import { inject, provide, ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import { useApp } from '../../stores/app.js'
import { isEnglish as en } from '../../i18n/lang.js'
import { rowsOf, folderFile } from '../../goals.js'

const KEY = Symbol('project-goals')
export const useGoals = () => inject(KEY)
// leave: what takes the person away from the sheet goes through it (it may ask first — changes not saved yet)
export function provideGoals(id, { close, leave = (fn) => fn() }) {
  const app = useApp()
  const router = useRouter()
  const s = computed(() => app.goals[id] || null)
  const busy = ref('')
  const err = ref('')
  const said = ref('')
  // one change (key: what was pressed — its button waits); → the answer, or null when it failed (err says why)
  async function run(key, fn, words) {
    if (busy.value) return null
    busy.value = key
    err.value = ''
    said.value = ''
    try { return await fn() } catch (e) {
      // (409: someone changed the goals meanwhile, on another screen or the AI after a turn — as they are now, and the person looks again)
      if (e.status === 409) { await app.loadGoals(id); err.value = '그사이 목표가 바뀌어서 새로 불러왔어요. 확인하고 다시 눌러 주세요.' } else err.value = e.message || words
      return null
    } finally { busy.value = '' }
  }
  // where it was said: the message in the room (?m= — brought to the middle and lit, ChatColumn.vue), the document in its folder, or the mail's sheet (its owner's)
  const canGo = (ev) => !ev?.ownerOnly && !!(ev?.messageId || folderFile(ev?.file) || (ev?.mail && s.value?.canEdit))
  const go = (ev) => leave(() => goNow(ev))
  async function goNow(ev) {
    if (ev?.messageId) {
      close()
      const to = `/projects/${id}`
      const now = router.currentRoute.value
      if (now.path === to && now.query.m === ev.messageId) await router.replace({ path: to, query: {} })
      await router.push({ path: to, query: { m: ev.messageId } })
    } else if (folderFile(ev?.file)) {
      const f = folderFile(ev.file)
      close()
      await router.push({ path: `/folders/${encodeURIComponent(f.slug)}`, query: { file: f.path } })
    } else if (ev?.mail) {
      try { await app.openMailCard({ actionId: ev.mail }, 'chat'); close() } catch (e) { err.value = e.message || '메일을 열지 못했어요' }
    }
  }
  const ctx = { id, en, app, router, close, leave, s, rows: computed(() => rowsOf(s.value)), canEdit: computed(() => !!s.value?.canEdit), busy, err, said, run, canGo, go }
  provide(KEY, ctx)
  return ctx
}
