<script setup>
// 바뀐 기록: the last changes to the goals and the plan. A saved plan goes back whole, by whoever keeps the plan; the rest by the owner (the server says
// which: revertable). undo: (one of them) → the sheet's.
import { isEnglish as en } from '../../i18n/lang.js'

defineProps({ list: { type: Array, default: () => [] }, busy: Boolean })
const emit = defineEmits(['undo'])
const when = (at) => new Date(at).toLocaleString(en ? 'en-US' : 'ko-KR', { month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit' })
</script>

<template>
  <details v-if="list.length" class="hs" data-test="goals-history"><summary>바뀐 기록</summary>
    <ol><li v-for="h in list" :key="h.id" data-test="goals-history-item" :data-kind="h.kind"><div><span class="hw">{{ h.by === 'assistant' ? 'AI' : '사람' }}</span> <time :datetime="h.at" data-no-i18n>{{ when(h.at) }}</time><p data-no-i18n>{{ h.text }}</p></div>
      <small v-if="h.reverted">되돌렸어요</small><button v-else-if="h.revertable" type="button" class="b press" :disabled="busy" data-test="goals-revert" @click="emit('undo', h)"><span>되돌리기</span><span class="sr" data-no-i18n>{{ h.text }}</span></button></li></ol></details>
</template>

<style scoped>
.hs summary { cursor: pointer; padding: 8px 0; font-size: 13px; color: var(--g-soft); }
ol { list-style: none; margin: 0; padding: 0; }
li { display: flex; align-items: center; gap: 10px; padding: 8px 0; border-top: 1px solid var(--hairline); font-size: 12.5px; color: var(--g-soft); }
li > div { flex: 1; min-width: 0; }
li p { margin: 2px 0 0; font-size: 13.5px; line-height: 1.45; color: var(--text-primary); overflow-wrap: anywhere; }
.hw { font-weight: 600; }
</style>
