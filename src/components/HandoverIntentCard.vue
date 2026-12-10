<script setup>
// 넘겨받은 일의 「이렇게 할까요?」(server lib/handoverIntent.js — change handover-intent-next-steps, spec handover-intent). 일을 넘겨받은 사람에게만
// 보이는 카드 한 장: 준 사람이 바라는 것(알아들은 것)과 이어서 할 단계 — 애매하면 단계 대신 준 사람에게 물어볼 것. 세 곳이 같은 카드를 쓴다:
// 프로젝트 하위 방(components/Message.vue — 방 카드 kind intent), 1:1 대화방의 공유 줄 아래(team/RoomMessage.vue — 팀 어시스트 제안 자리),
// 공유 폴더 변형 화면(folders/VariationView.vue). 「네」 · 「고치기」는 내 계정 · 내 에이전트로 그 자리에서 시작하고, 「아니요」는 카드만 닫는다.
// card: {id, place, from: {name}, understood, steps, ask, mode: steps|ask, state, asked, edited, result?, error?, canStart}
import { computed, ref, onBeforeUnmount } from 'vue'
import { api } from '../api.js'
import { useTeam } from '../stores/team.js'

const props = defineProps({ card: { type: Object, required: true } })
const emit = defineEmits(['update'])
const team = useTeam()
const busy = ref('')
const err = ref('')
const editing = ref(false)
const drafts = ref([])
const MAX_STEPS = 4
const c = computed(() => props.card || {})
const asking = computed(() => c.value.mode === 'ask')
const open = computed(() => c.value.state === 'open' || (c.value.state === 'failed' && c.value.canStart !== false))
// (the time it has been running, for the line while the agent works)
const t0 = Date.now()
const now = ref(Date.now())
const tick = setInterval(() => { now.value = Date.now() }, 1000)
onBeforeUnmount(() => clearInterval(tick))
const elapsed = computed(() => { const s = Math.max(0, Math.round((now.value - t0) / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}` })
const askedAt = computed(() => (c.value.asked?.at ? new Date(c.value.asked.at).toLocaleTimeString('ko-KR', { hour: 'numeric', minute: '2-digit' }) : ''))
// (one text node each — the English screen translates whole lines: src/i18n/ko-en.json)
const fromLine = computed(() => `${c.value.from?.name || ''} 님이 넘긴 일`)
const askedLine = computed(() => (askedAt.value ? `물어봤어요 · ${askedAt.value}` : '물어봤어요'))
const doneText = computed(() => ({ project: '시작했어요 — 이 하위 방에서 이어서 진행돼요', share: '끝났어요 — 결과가 이 대화에 올라왔어요', folder: '끝났어요 — 이 변형에 담았어요' })[c.value.place] || '끝났어요')

async function answer(choice, steps = null) {
  if (busy.value) return
  busy.value = choice; err.value = ''
  try {
    const r = await api(`/handover-intents/${c.value.id}/answer`, { method: 'POST', body: { choice, ...(steps ? { steps } : {}) } })
    // (a 1:1 room's card lives in the team store's list — the same way a team assist card is updated there)
    if (r?.suggestion) team.onEvent({ type: 'team', data: { type: 'assist', threadId: r.suggestion.threadId, suggestion: r.suggestion } })
    if (choice === 'edit') editing.value = false
    emit('update', r)
  } catch (e) { err.value = e.message || '처리하지 못했어요. 잠시 뒤 다시 해 주세요.' } finally { busy.value = '' }
}
function startEdit() {
  drafts.value = (c.value.steps?.length ? c.value.steps : ['']).slice(0, MAX_STEPS)
  editing.value = true; err.value = ''
}
const canGo = computed(() => drafts.value.some((s) => String(s || '').trim()))
</script>

<template>
  <div class="hic glass" :class="[c.state, { asking }]" data-test="handover-intent" :data-place="c.place" :data-state="c.state" :data-mode="c.mode" :data-id="c.id">
    <template v-if="open">
      <div class="hd">
        <span class="q">{{ asking ? '먼저 물어볼까요?' : '이렇게 할까요?' }}</span>
        <small class="from">{{ fromLine }}</small>
      </div>
      <p class="und" data-test="handover-intent-understood" data-no-i18n>{{ c.understood }}</p>

      <!-- 고치기: 단계를 고쳐서 시작 -->
      <div v-if="editing" class="edit" data-test="handover-intent-edit">
        <div v-for="(s, i) in drafts" :key="i" class="erow">
          <span class="n">{{ i + 1 }}</span>
          <input v-model="drafts[i]" class="ein" maxlength="120" :aria-label="`단계 ${i + 1}`" data-test="handover-intent-step-input" data-no-i18n />
          <button class="x press" :disabled="drafts.length < 2" aria-label="이 단계 빼기" @click="drafts.splice(i, 1)">×</button>
        </div>
        <button v-if="drafts.length < MAX_STEPS" class="add press" data-test="handover-intent-add" @click="drafts.push('')">＋ 단계 더하기</button>
        <div class="btns">
          <button class="b main press" :disabled="!!busy || !canGo" data-test="handover-intent-edit-go" @click="answer('edit', drafts)">{{ busy === 'edit' ? '시작하는 중…' : '이대로 시작' }}</button>
          <button class="b ghost press" :disabled="!!busy" data-test="handover-intent-edit-cancel" @click="editing = false">취소</button>
        </div>
      </div>

      <template v-else>
        <ol v-if="!asking && c.steps?.length" class="steps" data-test="handover-intent-steps">
          <li v-for="(s, i) in c.steps" :key="i" data-no-i18n>{{ s }}</li>
        </ol>
        <div v-if="asking" class="askb">
          <small class="lbl">준 사람에게 물어볼 것</small>
          <ul class="asks" data-test="handover-intent-asks">
            <li v-for="(s, i) in c.ask" :key="i" data-no-i18n>{{ s }}</li>
          </ul>
        </div>
        <p v-if="c.asked" class="askd" data-test="handover-intent-asked"><b>{{ askedLine }}</b> <span>답이 오면 고쳐서 시작할 수 있어요</span></p>
        <div v-if="c.state === 'failed'" class="bad" data-test="handover-intent-failed"><b>작업하지 못했어요</b><span v-if="c.error" data-no-i18n>{{ c.error }}</span></div>
        <div class="btns">
          <button v-if="!asking" class="b main press" :disabled="!!busy" data-test="handover-intent-yes" @click="answer('yes')">{{ busy === 'yes' ? '시작하는 중…' : c.state === 'failed' ? '다시 시도' : '네, 시작' }}</button>
          <button v-if="asking && !c.asked" class="b main press" :disabled="!!busy" data-test="handover-intent-ask" @click="answer('ask')">{{ busy === 'ask' ? '보내는 중…' : '물어보기' }}</button>
          <button class="b press" :disabled="!!busy" data-test="handover-intent-edit-open" @click="startEdit">고치기</button>
          <button class="b ghost press" :disabled="!!busy" data-test="handover-intent-no" @click="answer('no')">아니요</button>
        </div>
        <small class="note">{{ asking && !c.asked ? '질문은 내 이름으로 준 사람과의 1:1 대화에 가요' : '내 계정 · 내 에이전트로 해요' }}</small>
      </template>
    </template>

    <p v-else-if="c.state === 'running'" class="run" data-test="handover-intent-running"><span class="shimmer-text">{{ team.assistStatus[c.id] || '에이전트가 작업하는 중' }}</span><small> · {{ elapsed }}</small></p>
    <div v-else-if="c.state === 'started' || c.state === 'done'" class="fin" data-test="handover-intent-done">
      <p>✓ <span>{{ doneText }}</span> <small v-if="c.edited" class="ed">고친 단계로</small></p>
      <ol v-if="c.steps?.length" class="steps small"><li v-for="(s, i) in c.steps" :key="i" data-no-i18n>{{ s }}</li></ol>
      <p v-if="c.result" class="res" data-test="handover-intent-result" data-no-i18n>{{ c.result }}</p>
    </div>
    <p v-if="err" class="err" role="alert">{{ err }}</p>
  </div>
</template>

<style scoped>
.hic { align-self: stretch; max-width: 480px; margin: 4px 0; border-radius: 18px; padding: 13px 15px; color: var(--text-primary); border: 1px solid rgba(122, 90, 245, .35); box-sizing: border-box; min-width: 0; }
.hic.asking { border-color: rgba(226, 169, 59, .5); }
.hd { display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 10px; }
.q { font-size: 15.5px; font-weight: 600; }
.from { font-size: 12.5px; color: var(--text-secondary); }
.und { margin: 7px 0 0; font-size: 14px; line-height: 1.55; word-break: keep-all; overflow-wrap: anywhere; }
.steps { margin: 8px 0 0; padding-left: 22px; font-size: 14px; line-height: 1.6; }
.steps li { overflow-wrap: anywhere; }
.steps.small { font-size: 12.5px; color: var(--text-secondary); margin-top: 4px; }
.askb { margin-top: 8px; }
.lbl { font-size: 12px; color: var(--text-tertiary); }
.asks { margin: 3px 0 0; padding-left: 18px; font-size: 14px; line-height: 1.6; }
.asks li { overflow-wrap: anywhere; }
.askd { margin: 8px 0 0; font-size: 12.5px; color: #0b6f66; }
.btns { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; margin-top: 11px; }
.b { height: 34px; padding: 0 16px; border-radius: 17px; font-size: 14px; background: rgba(127, 127, 127, .14); color: var(--text-primary); }
.b.main { background: #7a5af5; color: #fff; }
.b.ghost { background: transparent; color: var(--text-secondary); }
.b:disabled { opacity: .55; }
.note { display: block; margin-top: 6px; font-size: 11.5px; color: var(--text-tertiary); }
.edit { margin-top: 9px; display: flex; flex-direction: column; gap: 6px; }
.erow { display: flex; align-items: center; gap: 6px; min-width: 0; }
.n { flex: none; width: 18px; text-align: right; font-size: 13px; color: var(--text-tertiary); }
.ein { flex: 1; min-width: 0; height: 34px; padding: 0 10px; border-radius: 10px; border: 1px solid rgba(127, 127, 127, .35); background: var(--regular-solid-bg, rgba(255, 255, 255, .6)); color: var(--text-primary); font-size: 14px; box-sizing: border-box; }
.x { flex: none; width: 30px; height: 30px; border-radius: 15px; background: transparent; color: var(--text-secondary); font-size: 18px; }
.x:disabled { opacity: .3; }
.add { align-self: flex-start; height: 30px; padding: 0 12px; border-radius: 15px; background: transparent; color: #7a5af5; font-size: 13px; }
.run, .fin p { margin: 0; font-size: 13.5px; }
.run small { color: var(--text-tertiary); }
.fin { color: var(--text-secondary); }
.res { margin-top: 6px !important; font-size: 12.5px !important; color: var(--text-secondary); white-space: pre-wrap; overflow-wrap: anywhere; }
.bad { margin: 8px 0 0; font-size: 12.5px; color: #c62828; overflow-wrap: anywhere; display: flex; flex-direction: column; gap: 2px; }
.bad span { color: var(--text-secondary); }
.askd b { font-weight: 600; }
.ed { margin-left: 4px; padding: 1px 7px; border-radius: 8px; background: rgba(122, 90, 245, .14); color: #7a5af5; font-size: 11.5px; }
.err { margin: 6px 0 0; font-size: 12.5px; color: #c62828; }
.started, .done { padding: 9px 14px; border-color: rgba(127, 127, 127, .25); }
@media (max-width: 480px) {
  .hic { max-width: 100%; }
  .b { padding: 0 14px; }
}
</style>
