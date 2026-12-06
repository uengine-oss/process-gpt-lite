<script setup>
// The questions asked before a mail reply is drafted (server lib/mailReplyAsk.js — 2026-12-04 휴대폰 녹화 「답장 초안이 … 바로 그냥 밑에 이렇게
// 만들어져 버렸는데 나보고 채우라고 … 이건 의미가 없고 … A2 UI … 이걸로 내가 답해야 될 것들을 UI를 만들어서 답을 하거나 그냥 음성으로 어떻게
// 어떻게 하라고 내가 하면 그걸 받아줘 가지고 A2 UI의 세팅이 되고 그런 다음에 이 답장이 만들어져야」), inside the mail sheet's 답장 part:
//   - the small screen the server built from the model's questions (A2UI v1.0, the Lite step catalog — A2uiSurface.vue): pick, tick, write;
//     「답장 쓰기」 sends it (the draft is written on the answers), 「묻지 말고 쓰기」 drafts with what is there
//   - 「말로 답하기」: the person says (the mic — the browser's speech recognition, else the server's — src/dictationRecognition.js) or types
//     their answer in one go; when the mic is turned off, or 「칸에 채우기」 is pressed, the server's model puts the words into the fields
//     (POST /reply-ask/speech — read again against the screen). The fields show them; nothing is drafted before the person sends the screen,
//     so a misheard word never goes into the draft unseen.
import { computed, onBeforeUnmount, reactive, ref, shallowRef, watch } from 'vue'
import Icon from './Icon.vue'
import A2uiSurface from './a2ui/A2uiSurface.vue'
import { useApp } from '../stores/app.js'
import { createDictation, MESSAGES } from '../useDictation.js'
import { dictationRecognition } from '../dictationRecognition.js'

const props = defineProps({
  actionId: { type: String, required: true },
  ask: { type: Object, required: true },     // {intro, questions, surface, answered?}
  busy: Boolean,                             // the draft is being written
  editing: Boolean,                          // answered before: the screen again with those answers (「답 고치기」)
})
const emit = defineEmits(['answer', 'cancel'])
const app = useApp()
const surf = ref(null)
const failed = ref(false)

// the screen's data model: the stored answers when they are being changed, then what the person's words put in
const filled = ref({})
const base = computed(() => (props.editing && props.ask.answered?.values ? props.ask.answered.values : {}))
const message = shallowRef(null)
function build(extra = {}) {
  const cs = props.ask.surface?.createSurface
  if (!cs) { message.value = null; return }
  message.value = { ...props.ask.surface, createSurface: { ...cs, dataModel: { form: { ...(cs.dataModel?.form || {}), ...base.value, ...extra } } } }
}
watch(() => [props.ask.surface, props.editing], () => { filled.value = {}; build() }, { immediate: true })

function submit(e) { emit('answer', e) }

// ---------- 말로 답하기 ----------
const said = ref('')
const filling = ref(false)
const fillErr = ref('')
const fillNote = ref('')
const lastFilled = ref('')   // the words last put into the fields (the same words are not sent twice)
const labelOf = (k) => props.ask.questions?.find((q) => q.key === k)?.label || k
async function fill() {
  const text = said.value.trim()
  if (!text || filling.value) return
  dictation?.cancel()
  filling.value = true; fillErr.value = ''; fillNote.value = ''
  try {
    const r = await app.replyAskSpeech(props.actionId, text)
    lastFilled.value = said.value
    // what the person picked by hand stays; the words' values go over the same fields; a note is added to the one there
    const now = surf.value?.current?.() || {}
    const note = [String(now.note || '').trim(), String(r.note || '').trim()].filter(Boolean).join('\n')
    const next = { ...now, ...r.values, ...(note ? { note } : {}) }
    filled.value = r.values || {}
    build(next)
    const names = (r.filled || []).map(labelOf)
    fillNote.value = names.length
      ? `말한 내용으로 ${names.map((n) => `「${n}」`).join(' · ')} 칸을 채웠어요. 확인하고 「답장 쓰기」를 눌러 주세요.`
      : r.note ? '질문에 맞는 답은 찾지 못해 「더 적을 말」에 넣었어요.' : '말한 내용에서 질문의 답을 찾지 못했어요. 칸에서 직접 골라 주세요.'
  } catch (e) { fillErr.value = e.message }
  filling.value = false
}

const dict = reactive({ on: false, phase: 'off', error: '' })
const { Recognition, desktop } = dictationRecognition()
let listened = false
const dictation = Recognition && createDictation({
  Recognition, read: () => said.value, write: (v) => { said.value = v }, desktop,
  onChange: (s) => {
    Object.assign(dict, s)
    if (s.on) listened = true
    // the person turned the mic off: what they said goes into the fields at once
    else if (listened && s.phase === 'off') { listened = false; if (said.value.trim() && said.value !== lastFilled.value && !s.error) fill() }
  },
})
function mic() {
  if (!dictation) { fillErr.value = MESSAGES.unsupported; return }
  dictation.toggle()
}
onBeforeUnmount(() => dictation?.cancel())
const canFill = computed(() => !!said.value.trim() && !filling.value && !props.busy)
</script>

<template>
  <div class="mra" data-test="mail-ask" :data-state="busy ? 'drafting' : filling ? 'filling' : 'ready'">
    <p class="lead" data-test="mail-ask-lead">
      <Icon name="hand" :size="15" />
      <span>{{ editing ? '답을 고치면 그 답으로 초안을 다시 써요' : '답장 전에 정해 주세요 — 고르거나 말하면, 그대로 초안을 써요' }}</span>
    </p>
    <!-- 말로 답하기 (first, so a phone sees it without scrolling): say it — or type it — in one go; the words go into the fields below -->
    <div class="say" data-test="mail-ask-say">
      <div class="sayrow">
        <textarea v-model="said" rows="1" class="said" placeholder="말로 한 번에 답해도 돼요 — 예: 참석해요. 두 명이고 화요일 오후가 좋아요." data-test="mail-ask-said" :disabled="busy" />
        <button class="ic mic press" :class="{ rec: dict.on }" :aria-pressed="String(dict.on)" :aria-label="dict.on ? '받아쓰기 멈추고 칸에 채우기' : '말로 답하기 — 누르면 듣고, 다시 누르면 칸에 채워요'"
          :title="dict.on ? '다시 누르면 멈추고 칸에 채워요' : '누르면 듣기 시작해요'" data-test="mail-ask-mic" :disabled="busy" @click="mic">
          <Icon name="mic" :size="19" />
        </button>
      </div>
      <p v-if="dict.on || dict.error" class="dictline" role="status" aria-live="polite" data-test="mail-ask-dictation">
        <span v-if="dict.on"><i class="dot" />{{ dict.phase === 'starting' ? '마이크 켜는 중…' : '듣는 중… 다 말하면 마이크를 다시 눌러 주세요' }}</span>
        <span v-else class="err">{{ dict.error }}</span>
      </p>
      <div v-if="said.trim() && !dict.on && said !== lastFilled" class="sayacts">
        <button class="pill-btn sm fill" :disabled="!canFill" data-test="mail-ask-fill" @click="fill">{{ filling ? '칸에 채우는 중…' : '칸에 채우기' }}</button>
      </div>
      <p v-if="fillNote" class="note" data-test="mail-ask-filled">{{ fillNote }}</p>
      <p v-if="fillErr" class="err" data-test="mail-ask-error">{{ fillErr }}</p>
    </div>
    <A2uiSurface v-if="message && !failed" ref="surf" :message="message" :busy="busy || filling" @submit="submit" @failed="failed = true" />
    <p v-else-if="failed" class="err" data-test="mail-ask-failed">화면을 그리지 못했어요. 시트를 닫았다가 다시 열어 주세요.</p>
    <button v-if="editing" class="back press" data-test="mail-ask-cancel" :disabled="busy" @click="emit('cancel')">고치지 않고 초안으로 돌아가기</button>
  </div>
</template>

<style scoped>
.mra { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.lead { margin: 0; display: flex; align-items: flex-start; gap: 6px; font-size: 14px; font-weight: 600; line-height: 1.5; overflow-wrap: anywhere; word-break: keep-all; }
.lead > :deep(svg) { flex: none; margin-top: 3px; color: var(--text-secondary); }
/* the screen takes the sheet's width (A2uiSurface's own card is narrower, for a chat bubble) */
.mra :deep(.a2) { max-width: none; background: var(--chip-bg); box-shadow: none; padding: 14px; border-radius: 18px; }
.say { display: flex; flex-direction: column; gap: 6px; }
.sayrow { display: flex; align-items: flex-end; gap: 8px; }
.said { flex: 1; min-width: 0; box-sizing: border-box; border: 1px solid var(--hairline); border-radius: 14px; padding: 9px 12px; font: inherit; font-size: 14.5px; line-height: 1.5;
  background: var(--field-bg); color: var(--text-primary); resize: vertical; min-height: 44px; max-height: 160px; field-sizing: content; }
.mic { flex: none; width: 44px; height: 44px; border-radius: 50%; display: grid; place-items: center; background: var(--field-bg); color: var(--text-primary); }
.mic.rec { background: #d93025; color: #fff; }
.mic:disabled { opacity: .5; }
.dictline { margin: 0; font-size: 12.5px; color: var(--text-secondary); }
.dictline .dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: #d93025; margin-right: 6px; animation: blink 1.2s ease-in-out infinite; }
@keyframes blink { 50% { opacity: .3; } }
.sayacts { display: flex; justify-content: flex-end; }
.fill { height: 38px; color: var(--text-primary); }
.fill:disabled { opacity: .5; }
.note { margin: 0; font-size: 13px; color: var(--text-secondary); line-height: 1.5; overflow-wrap: anywhere; }
.err { margin: 0; font-size: 13.5px; color: #c2410c; overflow-wrap: anywhere; }
.back { align-self: flex-start; font-size: 13px; color: var(--text-secondary); padding: 2px 0; text-decoration: underline; text-underline-offset: 3px; }
</style>
