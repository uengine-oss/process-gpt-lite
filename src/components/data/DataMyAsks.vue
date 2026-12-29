<script setup>
// 내가 물은 것: 나만 보고, 다시 묻고, 하나나 모두 지운다(서버가 물은 사람인지 확인한다). 접혀 있고, 펴면 읽는다.
import { ref, nextTick } from 'vue'
import { call, when } from './dataApi.js'
const emit = defineEmits(['ask'])
const open = ref(false), list = ref(null), err = ref(''), sure = ref(false), top = ref(null)
async function load() { if (!open.value) return; try { list.value = (await call('/data/questions')).list; err.value = '' } catch (e) { err.value = e.message } }
function flip() { open.value = !open.value; sure.value = false; load() }
async function drop(x) {
  try { await call(x ? `/data/questions/${x.id}` : '/data/questions', { method: 'DELETE' }); list.value = x ? list.value.filter((y) => y.id !== x.id) : []; sure.value = false; err.value = '' } catch (e) { err.value = e.message }
  nextTick(() => top.value?.focus()) // (the pressed button is gone)
}
defineExpose({ load })
</script>

<template>
  <button ref="top" class="lk mt" :aria-expanded="open" data-testid="data-mine" @click="flip"><span>내가 물은 것</span> <i aria-hidden="true">{{ open ? '▴' : '▾' }}</i></button>
  <div v-if="open" class="card my" data-testid="data-mine-list">
    <p v-if="err" class="bad" role="alert" data-no-i18n>{{ err }}</p>
    <p class="note">나만 볼 수 있고, 90일이 지나면 저절로 지워져요.</p>
    <p v-if="list && !list.length" class="nil" role="status">아직 물은 것이 없어요. 위의 칸에 궁금한 것을 적어 주세요.</p>
    <ul v-if="list?.length"><li v-for="x in list" :key="x.id" data-testid="data-mine-row"><button class="a press" title="다시 물어보기" data-testid="data-mine-again" @click="emit('ask', x.said)"><span data-no-i18n>{{ x.said }}</span><small data-no-i18n>{{ when(x.at) }}</small></button><button class="x press" aria-label="이 물음 지우기" data-testid="data-mine-drop" @click="drop(x)">✕</button></li></ul>
    <div v-if="list?.length" class="al"><button v-if="!sure" class="lk" data-testid="data-mine-all" @click="sure = true">모두 지우기</button><template v-else><span role="alert">물은 말을 모두 지울까요? 지우면 되돌릴 수 없어요. 저장한 통계는 그대로 있어요.</span><button class="b sm bad press" data-testid="data-mine-all-go" @click="drop()">모두 지우기</button><button class="b sm press" @click="sure = false">그대로 두기</button></template></div>
  </div>
</template>

<style scoped>
.mt { margin-left: auto; color: var(--text-secondary) !important; min-height: 34px; white-space: nowrap; text-decoration: none !important; } .mt i { font-style: normal; font-size: 14px; }
.my { flex: 1 0 100%; box-sizing: border-box; min-width: 0; } .my .note { margin: 0 0 6px; } .nil { margin: 6px 0; font-size: 14px; color: var(--text-secondary); } .bad { color: var(--color-error); } p.bad { margin: 0 0 6px; font-size: 13.5px; }
ul { list-style: none; margin: 0; padding: 0; max-height: 320px; overflow-y: auto; } li { display: flex; align-items: center; gap: 8px; border-top: 1px solid var(--hairline); } .a { flex: 1; min-width: 0; min-height: 44px; display: flex; align-items: baseline; gap: 10px; padding: 11px 4px; text-align: left; color: var(--text-primary); font-size: 14.5px; line-height: 1.45; } .a span { flex: 1; min-width: 0; overflow-wrap: anywhere; } .a small { color: var(--text-secondary); font-size: 12.5px; white-space: nowrap; } .a:hover { background: var(--cell-bg); }
.al { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; justify-content: flex-end; border-top: 1px solid var(--hairline); padding-top: 8px; font-size: 13.5px; } .al span { flex: 1 1 220px; }
@media (max-width: 760px) { .mt, .al .lk { min-height: 40px; } .my { order: 2; } .al span { flex-basis: 100%; } }
</style>
