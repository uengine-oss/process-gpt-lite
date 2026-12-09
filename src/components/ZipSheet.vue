<script setup>
// A ZIP opened as a folder from anywhere the app shows one (app.zipView — a mail's attachment: src/mailAttach.js carryOut; a file card:
// artifacts.js openArtifact; change openspec/changes/zip-as-folder): over the page, the mail sheet and the messenger. A phone: the whole
// screen; a computer: a panel at the right. Its title is the archive's name; ✕, Esc or a press outside closes it — Esc in a file inside goes
// back to the list first. It closes back to where it was opened (the mail sheet under it stays).
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import Icon from './Icon.vue'
import ZipBrowser from './ZipBrowser.vue'
import { useApp } from '../stores/app.js'
import { useSky } from '../stores/sky.js'
import { sizeText } from '../mailAttach.js'

const app = useApp()
const sky = useSky()
const v = computed(() => app.zipView)
const dark = computed(() => !sky.isDay)
const zb = ref(null)
const closeBtn = ref(null)
const opener = typeof document !== 'undefined' ? document.activeElement : null
const close = () => { app.zipView = null }
const onKey = (e) => {
  if (e.key !== 'Escape' || !v.value || app.media) return
  e.stopImmediatePropagation(); e.preventDefault()
  if (zb.value?.opened) zb.value.back()
  else close()
}
onMounted(async () => { window.addEventListener('keydown', onKey, true); await nextTick(); closeBtn.value?.focus({ preventScroll: true }) })
onBeforeUnmount(() => { window.removeEventListener('keydown', onKey, true); if (opener?.isConnected) opener.focus?.({ preventScroll: true }) })
</script>

<template>
  <Teleport to="body">
    <div v-if="v" class="zveil" data-test="zip-sheet" @click.self="close">
      <div class="zsheet" role="dialog" aria-modal="true" :aria-label="v.name || '압축 파일'">
        <header class="zhd">
          <span class="zic">ZIP</span>
          <span class="zttl"><b data-no-i18n data-test="zip-name">{{ v.name || '압축 파일' }}</b><small>압축 파일 · 폴더처럼 보기<template v-if="v.size"> · {{ sizeText(v.size) }}</template></small></span>
          <button ref="closeBtn" type="button" class="zx press" aria-label="닫기" data-test="zip-close" @click="close"><Icon name="close" :size="17" /></button>
        </header>
        <ZipBrowser ref="zb" :from="v.from" :name="v.name" :dark="dark" />
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.zveil { position: fixed; inset: 0; z-index: 250; background: rgba(0, 0, 0, .3); display: flex; justify-content: flex-end; align-items: stretch; padding: 16px; animation: fade-in .2s both; }
.zsheet { width: min(980px, 94vw); min-width: 0; box-sizing: border-box; border-radius: 24px; padding: 16px 18px 18px; display: flex; flex-direction: column; gap: 12px;
  /* (opaque: the mail sheet under it must not show through) */
  background: var(--surface-secondary); color: var(--text-primary); box-shadow: var(--shadow-card); overflow: hidden; }
.zhd { flex: none; display: flex; align-items: center; gap: 10px; min-width: 0; }
.zic { flex: none; width: 38px; height: 38px; border-radius: 11px; display: grid; place-items: center; font-size: 11px; font-weight: 700; background: rgba(120, 120, 120, .22); }
.zttl { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.zttl b { font-size: 16px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.zttl small { font-size: 12.5px; color: var(--text-secondary); }
.zx { flex: none; width: 36px; height: 36px; border-radius: 50%; display: grid; place-items: center; background: var(--field-bg); }
/* a phone: the whole screen, under the status bar */
@media (max-width: 760px) {
  .zveil { padding: 0; }
  .zsheet { width: 100%; border-radius: 0; padding: calc(env(safe-area-inset-top, 0px) + 12px) 12px calc(env(safe-area-inset-bottom, 0px) + 12px); }
}
</style>
