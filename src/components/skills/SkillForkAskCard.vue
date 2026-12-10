<script setup>
// 「'<스킬>' 스킬의 내 fork 에 담을까요?」 — words said in passing about a skill (the model read them so — server lib/skillMention.js): the words
// went on as any other; 「담기」 runs them as a refinement of that skill's fork, 「아니요」 closes the card. Answered once (server routes/folders.js).
import { computed, ref } from 'vue'
import { folders as F } from '../../foldersApi.js'

const props = defineProps({ msg: Object })
const c = computed(() => props.msg.content || {})
const state = ref(c.value.forkAsk?.state || 'pending')
const busy = ref(false)
const err = ref('')
async function answer(a) {
  busy.value = true; err.value = ''
  try { state.value = (await F.forkAsk(props.msg.id, a)).state } catch (e) {
    err.value = e.message
    if (e.code === 'answered') state.value = 'answered'
  } finally { busy.value = false }
}
</script>

<template>
  <div class="sfa" data-test="skill-fork-ask">
    <template v-if="state === 'pending'">
      <b>'{{ c.skill }}' 스킬의 내 fork 에 담을까요?</b>
      <p>방금 말씀하신 스킬 고칠 점을 내 fork 에 담으면, 다음 실행부터 그렇게 고친 판을 써요. 메인은 스킬 주인이 반영할 때까지 그대로예요.</p>
      <div class="btns">
        <button class="dark-btn press" :disabled="busy" data-test="fork-ask-yes" @click="answer('yes')">{{ busy ? '담는 중…' : '담기' }}</button>
        <button class="pill-btn press" :disabled="busy" data-test="fork-ask-no" @click="answer('no')">아니요</button>
      </div>
    </template>
    <small v-else-if="state === 'accepted'" data-test="fork-ask-done">내 fork 에 담는 중이에요 — 끝나면 아래에 알려 드려요</small>
    <small v-else data-test="fork-ask-done">{{ state === 'declined' ? '담지 않았어요' : '이미 답한 카드예요' }}</small>
    <p v-if="err && state === 'pending'" class="err">{{ err }}</p>
  </div>
</template>

<style scoped>
.sfa { display: flex; flex-direction: column; gap: 6px; padding: 14px 16px; border-radius: 18px; background: var(--cell-bg); border: 1px solid rgba(123 92 214 / .4); max-width: 520px; }
b { font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
p, small { margin: 0; font-size: 13.5px; line-height: 1.55; color: var(--text-secondary); }
.btns { display: flex; gap: 8px; margin-top: 4px; }
.btns > * { height: 36px; font-size: 14px; padding: 0 16px; }
.dark-btn { background: var(--ink); color: var(--ink-inverse); }
.err { color: var(--color-error); }
</style>
