<script setup>
// A candidate's outputs (server lib/folders/skillForks.js outputs — shown to the skill's reviewers only while its person shares them): the
// fork's runs, newest first — when, how it ended, the start of the answer, the turn's file cards. A file in a folder opens only with the
// reader's own access to that folder; without it, its name only.
import { onMounted, ref } from 'vue'
import Icon from '../Icon.vue'
import { folders as F, ago } from '../../foldersApi.js'

const props = defineProps({ slug: String, candidate: Object })
defineEmits(['close'])
const runs = ref(null)
const err = ref('')
const statusText = { done: '끝남', failed: '실패', stopped: '멈춤' }
onMounted(async () => {
  try { runs.value = (await F.outputs(props.slug, props.candidate.id)).runs } catch (e) { err.value = e.message; runs.value = [] }
})
async function open(f) {
  err.value = ''
  try { const r = await F.outputFile(props.slug, props.candidate.id, f.id); if (r?.url) window.open(r.url, '_blank', 'noopener') } catch (e) { err.value = e.message }
}
</script>

<template>
  <Teleport to="body">
    <div class="veil" @click.self="$emit('close')">
      <div class="sheet glass blur-in" role="dialog" aria-label="결과물" data-test="outputs-sheet">
        <header>
          <div><span class="badge">결과물</span><h2 class="serif">{{ candidate.by.name }} 님의 후보</h2></div>
          <button class="x press" aria-label="닫기" @click="$emit('close')"><Icon name="close" :size="18" /></button>
        </header>
        <p class="fine">이 후보로 돈 실행만 보여요. 작업자의 다른 대화는 보이지 않아요.</p>
        <div class="list scroll">
          <p v-if="runs && !runs.length && !err" class="none">아직 보일 결과물이 없어요.</p>
          <div v-for="r in runs || []" :key="r.id" class="run" data-test="output-run">
            <div class="rh"><span class="st" :class="r.status">{{ statusText[r.status] || r.status }}</span><span class="when">{{ ago(r.at) }}</span></div>
            <p v-if="r.text" class="txt">{{ r.text }}</p>
            <div v-for="f in r.files" :key="f.id" class="file">
              <span class="nm">{{ f.name }}</span>
              <small v-if="f.locked" class="lock" data-test="output-locked">폴더 권한이 없어 열 수 없어요</small>
              <button v-else class="link press" data-test="output-file-open" @click="open(f)">열기</button>
            </div>
          </div>
        </div>
        <p v-if="err" class="err">{{ err }}</p>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.veil { position: fixed; inset: 0; z-index: 200; background: rgba(0, 0, 0, .28); display: grid; place-items: center; padding: 16px; }
.sheet { width: min(640px, 100%); max-height: min(86vh, 860px); box-sizing: border-box; border-radius: 28px; padding: 20px 22px; display: flex; flex-direction: column; gap: 10px; background: var(--bubble-agent-bg); box-shadow: var(--shadow-card); }
header { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; }
.badge { font-size: 12px; color: var(--text-secondary); }
h2 { margin: 2px 0 0; font-size: 22px; font-weight: 400; overflow-wrap: anywhere; }
.x { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--field-bg); flex: none; }
.fine, .none { margin: 0; font-size: 13px; color: var(--text-secondary); }
.list { overflow: auto; display: flex; flex-direction: column; gap: 10px; min-height: 0; }
.run { border: 1px solid var(--hairline); border-radius: 16px; padding: 10px 12px; display: flex; flex-direction: column; gap: 6px; }
.rh { display: flex; gap: 8px; align-items: center; font-size: 12.5px; }
.st { padding: 2px 8px; border-radius: 9999px; background: var(--field-bg); }
.st.done { color: #1a7f37; }
.st.failed { color: var(--color-error); }
.when { color: var(--text-secondary); }
.txt { margin: 0; white-space: pre-wrap; font-size: 13.5px; line-height: 1.55; overflow-wrap: anywhere; }
.file { display: flex; gap: 8px; align-items: center; font-size: 13px; flex-wrap: wrap; }
.nm { font-family: ui-monospace, Menlo, monospace; font-size: 12.5px; overflow-wrap: anywhere; }
.lock { color: var(--text-secondary); }
.link { color: var(--color-info); font-size: 13px; }
.err { margin: 0; color: var(--color-error); font-size: 13px; }
@media (max-width: 760px) {
  .veil { place-items: end stretch; padding: 0; }
  .sheet { width: 100%; max-height: 88vh; border-radius: 28px 28px 0 0; padding: 18px 16px 26px; }
}
</style>
