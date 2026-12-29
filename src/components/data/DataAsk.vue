<script setup>
// 묻는 곳(change data-grows-from-questions, DG-03): 데이터 화면에서는 어느 탭에서나 맨 위에 있고, 프로세스 보드에서는 「묻기」를 누르면 열 위에 열린다(scope, change
// data-ask-anywhere). 물어볼 만한 것과 내가 물은 것에서 골라도 같은 길로 묻는다. 답이 오기 전에 다시 묻거나 화면을 떠나면 앞의 것을 그만둔다.
// scope: {kind: process|project|case, id, project} — 어디까지 보는지는 서버가 정한다. name: 그 범위의 이름
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import DataAnswer from './DataAnswer.vue'
import DataMyAsks from './DataMyAsks.vue'
import { call, counting, waitText } from './dataApi.js'
import './data.css'
const props = defineProps({ process: { type: String, default: null }, scope: { type: Object, default: null }, name: { type: String, default: '' }, small: { type: Boolean, default: false } })
const emit = defineEmits(['saved'])
const text = ref(''), said = ref(''), hints = ref([]), box = ref(null), mine = ref(null), s = counting()
let talked = [], about = null
if (!props.small) watch(() => props.process, async (p) => { try { hints.value = (await call(`/data/hints${p ? `?process=${encodeURIComponent(p)}` : ''}`)).asks.slice(0, 4) } catch { hints.value = [] } }, { immediate: true })
onBeforeUnmount(() => s.stop())
// (a typed sentence may lean on the one before it — 「그럼 지난달은?」; one picked from a list stands by itself)
async function ask(t, alone = true, wide = false) {
  const say = String(t).trim(); if (!say) return
  if (alone) { talked = []; about = null }
  said.value = say; text.value = ''
  const a = await s.ask({ text: say, history: talked, about, scope: wide ? null : props.scope })
  if (!a) return
  about = a.result?.plan || a.plan || about
  talked = [...talked, { who: 'me', text: say }, { who: 'it', text: a.say || a.result?.explain || '' }].slice(-6)
  mine.value?.load()
}
function shut() { s.stop(); said.value = ''; talked = []; about = null; box.value?.focus() }
// (another board: what was asked on the one before is not of this one)
watch(() => JSON.stringify(props.scope), (now, was) => { if (now !== was) { s.stop(); said.value = ''; talked = []; about = null } })
// what is told to someone who listens to the screen: the wait, then how the answer begins
const told = computed(() => { const a = s.answer, r = a?.result; return s.phase || s.err || !a ? '' : a.kind === 'say' ? a.say : r ? [a.where, r.first, r.title, r.measures?.length === 1 && r.rows?.length === 1 && r.rows[0].values[0]].filter(Boolean).join(' · ') : a.message || '' })
// (how many were read is not told aloud each time: only that it is being read)
const waiting = computed(() => (s.phase === 'read' ? '원본을 읽고 있어요' : s.phase ? waitText(s.phase, s.at) : s.err))
defineExpose({ focus: () => box.value?.focus() })
</script>

<template>
  <section class="qa" :class="{ small }" aria-label="회사 일과 자료에 대해 물어보기" data-testid="data-questions">
    <p v-if="scope && name" class="note in" data-testid="data-ask-scope"><span>{{ scope.project ? '이 프로젝트의 건에서 찾아요:' : '이 프로세스의 건에서 찾아요:' }}</span> <b data-no-i18n>{{ name }}</b></p>
    <form class="q" @submit.prevent="ask(text, false)"><input ref="box" v-model="text" maxlength="500" enterkeyhint="send" autocomplete="off" :placeholder="scope ? '이 건들에 대해 물어보세요' : '회사 일과 자료에 대해 물어보세요'" :aria-label="scope ? '이 건들에 대해 물어보세요' : '회사 일과 자료에 대해 물어보세요'" data-testid="data-question" /><button class="b main press" :disabled="!text.trim()" data-testid="data-question-go">물어보기</button></form>
    <div v-if="!small" class="un"><template v-if="hints.length"><span class="note">이런 것을 물어보세요</span><div class="hs"><button v-for="h in hints" :key="h.text" class="b sm press" data-testid="data-hint" data-no-i18n @click="ask(h.text)">{{ h.text }}</button></div></template><DataMyAsks ref="mine" @ask="ask" /></div>
    <p class="sr" role="status"><span>{{ waiting }}</span><span data-no-i18n>{{ told }}</span></p>
    <div v-if="said" class="card an" :aria-busy="!!s.phase"><div class="sd"><h2 data-testid="data-said" data-no-i18n>{{ said }}</h2><button class="x press" aria-label="답 닫기" data-testid="data-answer-shut" @click="shut">✕</button></div><DataAnswer :s="s" keep :widen="!!scope" @saved="emit('saved')" @wide="ask(said, true, true)" /></div>
  </section>
</template>

<style scoped>
.qa { margin: 0 0 14px; } .qa.small { margin: 0; } .in { margin: 0 0 8px !important; } .in b { font-weight: 600; color: var(--text-primary); } .q { display: flex; gap: 8px; } .dataview .q input { flex: 1; width: auto; min-width: 0; min-height: 46px !important; border-radius: 23px !important; padding: 10px 18px !important; font-size: 16px !important; background: var(--solid) !important; } .q input::placeholder { color: var(--text-secondary); opacity: 1; } .q .b { min-height: 46px !important; border-radius: 23px !important; padding: 0 20px !important; }
.un { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; margin-top: 8px; } .un .note { margin: 0; } .hs { display: flex; flex-wrap: wrap; gap: 6px; min-width: 0; } .hs .b { max-width: 100%; overflow: hidden; text-overflow: ellipsis; }
.an { margin-top: 10px; } .sd { display: flex; align-items: flex-start; gap: 10px; margin-bottom: 8px; } .dataview .sd h2 { flex: 1; min-width: 0; margin: 6px 0 0; font-size: 15px; font-weight: 500; line-height: 1.45; color: var(--text-secondary); overflow-wrap: anywhere; }
@media (max-width: 760px) { .un .note { flex: 1; } .hs { order: 1; flex: 1 0 100%; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin: 0 -16px; padding: 2px 16px; } .hs .b { flex: none; max-width: 86%; } }
</style>
