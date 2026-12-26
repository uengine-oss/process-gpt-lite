<script setup>
// 말로 하기: 「고객에 등급을 더해 줘」 → 바뀔 모습을 그림에 겹쳐 보이고 누르면 바뀐다. 「고객별 인시던트 수」 → 바로 세어 보인다. 저장하면 통계에 남는다.
// 대화는 이 화면에 있는 동안만 이어진다. 모델은 계획만 내고, 바꾸는 것은 늘 사람이 단추로 한다.
import { ref, nextTick, watch } from 'vue'
import DataPlan from './DataPlan.vue'
import DataStat from './DataStat.vue'
import { call } from './dataApi.js'
const props = defineProps({ focus: { type: Object, default: null }, connection: { type: String, default: null }, hints: { type: Array, default: () => [] } })
const emit = defineEmits(['preview', 'changed', 'saved'])
const list = ref([]), text = ref(''), busy = ref(false), end = ref(null)
const down = () => nextTick(() => end.value?.scrollIntoView({ block: 'nearest' }))
let plan = null
async function send(t = text.value) {
  const s = String(t).trim()
  if (!s || busy.value) return
  const history = list.value.map((m) => ({ who: m.who, text: m.text || m.r?.explain || '' }))
  for (const m of list.value) if (m.kind === 'change' && !m.over) m.over = 'left'
  emit('preview', null)
  list.value.push({ who: 'me', text: s }); text.value = ''; busy.value = true; down()
  try {
    const r = await call('/data/talk', { method: 'POST', body: { text: s, history, connection: props.connection, focus: props.focus?.id || null, about: plan } })
    if (r.kind === 'query') { plan = r.result.plan; list.value.push({ who: 'it', kind: 'query', text: r.say, r: r.result, name: r.result.title }) } else if (r.kind === 'change') { list.value.push({ who: 'it', kind: 'change', text: r.say, plan: r, said: s, over: null }); emit('preview', r.after) } else list.value.push({ who: 'it', text: r.say })
  } catch (e) { list.value.push({ who: 'it', text: e.message, bad: true }) } finally { busy.value = false; down() }
}
function finished(m, r) { m.over = r.suggested ? 'asked' : 'done'; m.id = r.id; emit('preview', null); emit('changed') }
async function keep(m) { try { await call('/data/stats', { method: 'POST', body: { name: m.name, plan: m.r.plan, connection: m.r.connection } }); m.kept = true; emit('saved') } catch (e) { m.err = e.message } }
watch(() => props.focus?.id, () => down())
defineExpose({ send })
</script>

<template>
  <section class="tk" data-testid="data-talk">
    <div class="ls" aria-live="polite">
      <div v-if="!list.length" class="hello"><b>무엇이든 말로 해 보세요</b><p>테이블을 바꾸는 것도, 숫자를 묻는 것도 돼요. 바꾸기 전에는 늘 먼저 보여 드려요.</p>
        <div class="hs"><button v-for="h in hints" :key="h" class="h press" data-no-i18n @click="send(h)">{{ h }}</button></div></div>
      <div v-for="(m, i) in list" :key="i" class="m" :class="m.who">
        <p v-if="m.text" class="tx" :class="{ bad: m.bad }" data-no-i18n>{{ m.text }}</p>
        <div v-if="m.kind === 'query'" class="card"><DataStat :r="m.r" />
          <div class="row"><template v-if="!m.kept"><input v-model="m.name" aria-label="통계의 이름" /><button class="b sm press" data-testid="data-stat-keep" @click="keep(m)">통계에 저장</button></template><span v-else class="tag">통계에 저장했어요</span><span v-if="m.err" class="bad">{{ m.err }}</span></div></div>
        <div v-if="m.kind === 'change'" class="card">
          <DataPlan v-if="!m.over" :plan="m.plan" :said="m.said" @done="finished(m, $event)" @cancel="m.over = 'left'; emit('preview', null)" />
          <p v-else class="tag2">{{ m.over === 'done' ? '바꿨어요. 「바뀐 기록」에서 되돌릴 수 있어요.' : m.over === 'asked' ? '제안을 보냈어요. 관리하는 사람이 정하면 바뀌어요.' : '바꾸지 않았어요.' }}</p></div>
      </div>
      <p v-if="busy" class="wait">읽는 중…</p><span ref="end" />
    </div>
    <form @submit.prevent="send()"><textarea v-model="text" rows="1" :placeholder="focus ? `「${focus.label}」에 대해 말하기` : '예: 고객별 인시던트 수'" aria-label="회사 자료에 대해 말하기" data-testid="data-talk-input" @keydown.enter.exact="!$event.isComposing && ($event.preventDefault(), send())" /><button class="b main press" :disabled="busy || !text.trim()" data-testid="data-talk-send">보내기</button></form>
  </section>
</template>

<style scoped>
.tk { display: flex; flex-direction: column; min-height: 0; height: 100%; }
.ls { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 2px; display: flex; flex-direction: column; gap: 10px; }
.hello { padding: 10px 4px; color: var(--text-secondary); font-size: 13.5px; line-height: 1.55; } .hello b { color: var(--text-primary); font-size: 15.5px; font-weight: 600; } .hello p { margin: 4px 0 10px; }
.hs { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; } .h { text-align: left; font-size: 13.5px; padding: 8px 13px; border-radius: 15px; background: var(--button-bg); color: var(--text-primary); line-height: 1.4; }
.m { display: flex; flex-direction: column; gap: 6px; min-width: 0; } .m.me { align-items: flex-end; }
.tx { margin: 0; font-size: 14.5px; line-height: 1.55; overflow-wrap: anywhere; white-space: pre-wrap; } .me .tx { background: var(--ink); color: var(--ink-inverse); padding: 8px 14px; border-radius: 18px; max-width: 88%; }
.bad { color: var(--color-error); } .tag2 { margin: 0; font-size: 13.5px; color: var(--text-secondary); } .wait { color: var(--text-secondary); font-size: 13.5px; margin: 0; }
.row input { flex: 1; width: auto !important; min-width: 120px; min-height: 34px !important; }
form { display: flex; gap: 8px; align-items: flex-end; padding-top: 10px; } form textarea { min-height: 42px !important; max-height: 140px; border-radius: 21px !important; padding: 10px 16px !important; resize: none; field-sizing: content; }
</style>
