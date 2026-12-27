<script setup>
// 묻는 곳(change data-grows-from-questions, DG-03): 어느 탭에서나 맨 위에 있다. 물어볼 만한 것과 내가 물은 것에서 골라도 같은 길로 묻는다.
// 답이 오기 전에 다시 묻거나 화면을 떠나면 앞의 것을 그만둔다.
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import DataAnswer from './DataAnswer.vue'
import DataMyAsks from './DataMyAsks.vue'
import { call, counting } from './dataApi.js'
const props = defineProps({ process: { type: String, default: null } })
const emit = defineEmits(['saved'])
const text = ref(''), said = ref(''), hints = ref([]), box = ref(null), mine = ref(null), s = counting()
let talked = [], about = null
watch(() => props.process, async (p) => { try { hints.value = (await call(`/data/hints${p ? `?process=${encodeURIComponent(p)}` : ''}`)).asks.slice(0, 4) } catch { hints.value = [] } }, { immediate: true })
onBeforeUnmount(() => s.stop())
// (a typed sentence may lean on the one before it — 「그럼 지난달은?」; one picked from a list stands by itself)
async function ask(t, alone = true) {
  const say = String(t).trim(); if (!say) return
  if (alone) { talked = []; about = null }
  said.value = say; text.value = ''
  const a = await s.ask({ text: say, history: talked, about })
  if (!a) return
  about = a.result?.plan || a.plan || about
  talked = [...talked, { who: 'me', text: say }, { who: 'it', text: a.say || a.result?.explain || '' }].slice(-6)
  mine.value?.load()
}
function shut() { s.stop(); said.value = ''; talked = []; about = null; box.value?.focus() }
// what is told to someone who listens to the screen: the wait, then how the answer begins
const told = computed(() => { const a = s.answer, r = a?.result; return s.phase || s.err || !a ? '' : a.kind === 'say' ? a.say : r ? [r.first, r.title, r.measures?.length === 1 && r.rows?.length === 1 && r.rows[0].values[0]].filter(Boolean).join(' · ') : '' })
defineExpose({ focus: () => box.value?.focus() })
</script>

<template>
  <section class="qa" aria-label="회사 일과 자료에 대해 물어보기" data-testid="data-questions">
    <form class="q" @submit.prevent="ask(text, false)"><input ref="box" v-model="text" maxlength="500" enterkeyhint="send" autocomplete="off" placeholder="회사 일과 자료에 대해 물어보세요" aria-label="회사 일과 자료에 대해 물어보세요" data-testid="data-question" /><button class="b main press" :disabled="!text.trim()" data-testid="data-question-go">물어보기</button></form>
    <div class="un"><template v-if="hints.length"><span class="note">이런 것을 물어보세요</span><div class="hs"><button v-for="h in hints" :key="h.text" class="b sm press" data-testid="data-hint" data-no-i18n @click="ask(h.text)">{{ h.text }}</button></div></template><DataMyAsks ref="mine" @ask="ask" /></div>
    <p class="sr" role="status"><span>{{ s.phase === 'wait' ? '차례를 기다리고 있어요' : s.phase ? '찾는 중…' : s.err }}</span><span data-no-i18n>{{ told }}</span></p>
    <div v-if="said" class="card an" :aria-busy="!!s.phase"><div class="sd"><h2 data-testid="data-said" data-no-i18n>{{ said }}</h2><button class="x press" aria-label="답 닫기" data-testid="data-answer-shut" @click="shut">✕</button></div><DataAnswer :s="s" keep @saved="emit('saved')" /></div>
  </section>
</template>

<style scoped>
.qa { margin: 0 0 14px; } .q { display: flex; gap: 8px; } .dataview .q input { flex: 1; width: auto; min-width: 0; min-height: 46px !important; border-radius: 23px !important; padding: 10px 18px !important; font-size: 16px !important; background: var(--solid) !important; } .q input::placeholder { color: var(--text-secondary); opacity: 1; } .q .b { min-height: 46px !important; border-radius: 23px !important; padding: 0 20px !important; }
.un { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-top: 8px; } .un .note { margin: 0; } .hs { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; } .hs .b { max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.an { margin-top: 10px; } .sd { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 8px; } .dataview .sd h2 { flex: 1; min-width: 0; margin: 6px 0 0; font-size: 15px; font-weight: 500; line-height: 1.45; color: var(--text-secondary); overflow-wrap: anywhere; }
@media (max-width: 760px) { .un .note { flex: 1; } .hs { order: 1; flex: 1 0 100%; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin: 0 -16px; padding: 2px 16px; } .hs .b { flex: none; max-width: 86%; } }
</style>
