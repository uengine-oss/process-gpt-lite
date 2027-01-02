<script setup>
// 회사 자료의 답이 든 말풍선 아래(change data-ask-anywhere, server lib/companyData.js keep): 답의 건으로 가는 길과, 그 답에서 이어 할 것.
//   방에서 물은 답에 물은 사람만 볼 수 있는 것이 더 있으면 「내가 볼 수 있는 것까지 보기」(물은 사람에게만 보이고, 답은 그 사람의 대화로 간다)
//   읽다 멈추거나 끝까지 읽지 못했으면 「다시 찾기」, 자리가 없어 세지 못했으면 「다시 세기」, 자료에 닿지 못했으면 「다시 묻기」
import { ref, computed, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import DataAnswer from './DataAnswer.vue'
import DataList from './DataList.vue'
import { counting, lines, stopReading, waitText } from './dataApi.js'
import './data.css'
// message: 대화에 남은 말풍선의 id(다시 찾은 답이 그 자리에 들어간다) · again: 같은 말을 다시 물을 수 있는 자리인가
const props = defineProps({ data: { type: Object, required: true }, me: { type: String, default: '' }, message: { type: String, default: null }, askable: { type: Boolean, default: false } })
const emit = defineEmits(['again'])
const router = useRouter(), open = ref(false), wait = ref(null), err = ref(''), sent = ref(''), widened = ref(false), s = counting()
let ctl = null
const mine = computed(() => !!props.me && String(props.data.asker) === String(props.me)), r = computed(() => props.data.result || null)
// (a list already told in full in the bubble is not shown twice: only the way to its cases)
const list = computed(() => { const l = r.value?.list || r.value?.matches; return l?.rows.some((x) => x.url) ? l : null })
const unread = computed(() => ['stopped', 'failed', 'reading'].includes(props.data.kind))
async function go(path, body, after) {
  const now = ctl = new AbortController(); wait.value = { phase: 'plan' }; err.value = ''
  try { const a = await lines(path, body, { signal: now.signal, onPhase: (p) => { if (ctl === now) wait.value = p } }); if (ctl === now) after(a) } catch (e) { if (ctl === now) err.value = e.message } finally { if (ctl === now) { ctl = null; wait.value = null } }
}
const read = () => go(`/data/questions/${encodeURIComponent(props.data.id)}/read`, { message: props.message }, (a) => { if (!props.message && a.kind !== 'stopped') s.answer = a })
// (in a chat the wider answer comes as a message of its own; beside a case it opens here)
const widen = () => go(`/data/questions/${encodeURIComponent(props.data.id)}/wide`, { message: props.message }, (a) => { widened.value = true; if (!props.message) s.answer = a })
const alone = () => go(`/data/questions/${encodeURIComponent(props.data.id)}/alone`, {}, (a) => { sent.value = a.thread || 'main' })
async function halt() { if (wait.value?.id) await stopReading(wait.value.id).catch(() => {}); else { ctl?.abort(); ctl = null; wait.value = null } }
onBeforeUnmount(() => { ctl?.abort(); s.stop() })
</script>

<template>
  <div class="dataview inl ca" data-testid="data-chat-answer" :data-kind="data.kind">
    <button v-if="list" class="lk" :aria-expanded="open" data-testid="data-chat-list" @click="open = !open">{{ open ? '목록 접기' : `${list.rows.length}건 열어 보기` }}</button>
    <div v-if="open && list" class="card"><DataList :list="list" /></div>
    <template v-if="mine">
      <div v-if="wait" class="ln" role="status"><span data-testid="data-chat-wait">{{ waitText(wait.phase, wait) }}</span><button v-if="wait.id || !message" class="b sm press" data-testid="data-chat-stop" @click="halt">멈추기</button></div>
      <template v-else>
        <button v-if="data.more && !sent" class="b sm press" data-testid="data-chat-alone" @click="alone">내가 볼 수 있는 것까지 보기</button>
        <button v-if="unread && data.id" class="b sm press" data-testid="data-chat-read" @click="read">다시 찾기</button>
        <button v-else-if="data.kind === 'busy' && !s.answer && !s.phase" class="b sm press" data-testid="data-chat-count" @click="s.run({ plan: data.plan, connection: data.connection || null, question: data.id })">다시 세기</button>
        <button v-else-if="askable && ((unread && !data.id) || data.why === 'unreached')" class="b sm press" data-testid="data-chat-again" @click="emit('again', data.said)">다시 묻기</button>
        <button v-if="data.id && data.scope?.kind && data.scope.kind !== 'all' && !widened" class="b sm press" data-testid="data-chat-wide" @click="widen">모든 프로세스에서 찾기</button></template>
      <p v-if="sent" class="ln" role="status" data-testid="data-chat-sent"><span>내 대화에 답이 있어요. 나만 볼 수 있어요.</span><button class="lk" @click="router.push('/chat')">내 대화 열기</button></p>
      <p v-if="err" class="bad" role="alert" data-no-i18n>{{ err }}</p>
      <div v-if="s.phase || s.answer || s.err" class="card"><DataAnswer :s="s" /></div>
    </template>
  </div>
</template>

<style scoped>
.ca { align-self: flex-start; max-width: min(640px, 100%); display: flex; flex-wrap: wrap; gap: 6px 10px; align-items: center; margin-top: 4px; } .ca:not(:has(*)) { display: none; } .ca .card { flex: 1 0 100%; box-sizing: border-box; min-width: 0; } .ln { flex: 1 0 100%; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; margin: 0; font-size: 13.5px; color: var(--text-secondary); font-variant-numeric: tabular-nums; } .bad { flex: 1 0 100%; margin: 0; color: var(--color-error); font-size: 13.5px; } @media (max-width: 760px) { .lk { min-height: 40px; } }
</style>
