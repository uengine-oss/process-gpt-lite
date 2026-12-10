<script setup>
// The Home card 「자리 비운 동안 대신 답한 것 N건 · 넘긴 것 M건」 (server lib/awayReply — one per away session, when it ends): each one the agent
// answered or handed back — who asked, what, what it said — 「열기」 opens that 1:1 room at it, 「정정 보내기」 sends my own correction there (once).
import { computed, onMounted, ref } from 'vue'
import { api } from '../../api.js'
import { useTeam } from '../../stores/team.js'

const props = defineProps({ n: { type: Object, required: true } })
const team = useTeam()
const session = computed(() => /^\/pro\/away\/([0-9a-f-]{36})$/i.exec(String(props.n.url || ''))?.[1] || null)
const list = ref(null)
const err = ref('')
const writing = ref('')
const text = ref('')
const busy = ref('')
const more = ref(false)
const SHOW = 4
const STATE = { answered: '대신 답함', partial: '일부 대신 답함', handoff: '넘김', failed: '처리하지 못함' }
const shown = computed(() => (list.value?.items || []).filter((x) => STATE[x.state]))
const when = (d) => new Date(d).toLocaleString('ko-KR', { month: 'numeric', day: 'numeric', hour: 'numeric', minute: '2-digit' })

onMounted(async () => {
  if (!session.value) return
  try { list.value = await api(`/away/replies?session=${session.value}`) } catch (e) { err.value = e.message || '불러오지 못했어요.' }
})
function openAt(it) { team.openMessenger(it.roomId, it.replyId || it.messageId) }
async function send(it) {
  if (!text.value.trim()) return
  busy.value = it.id
  err.value = ''
  try {
    const r = await api(`/away/replies/${it.id}/correct`, { method: 'POST', body: { text: text.value } })
    it.correctedAt = r.correctedAt || new Date().toISOString()
    it.correctable = false
    writing.value = ''; text.value = ''
  } catch (e) { err.value = e.message || '보내지 못했어요.' } finally { busy.value = '' }
}
</script>

<template>
  <div class="awb" data-test="away-back">
    <p v-if="!list && !err" class="dim">불러오는 중…</p>
    <ul v-if="list" class="items">
      <li v-for="it in (more ? shown : shown.slice(0, SHOW))" :key="it.id" class="it" data-test="away-back-item" :data-state="it.state">
        <p class="hd"><b data-no-i18n>{{ it.asker.name }}</b><span class="st" :class="it.state">{{ STATE[it.state] }}</span><small>{{ when(it.at) }}</small></p>
        <p class="q" data-no-i18n>{{ it.question }}</p>
        <p v-if="it.reply && it.state !== 'handoff'" class="a" data-test="away-back-reply">{{ it.reply }}</p>
        <p v-else-if="it.state === 'handoff' && !it.posted" class="dim">같은 분께 넘김 문구를 이미 보내서 이번에는 보내지 않았어요</p>
        <div class="acts">
          <button class="b press" data-test="away-back-open" @click="openAt(it)">열기</button>
          <button v-if="it.correctable && writing !== it.id" class="b press" data-test="away-back-correct" @click="writing = it.id; text = ''">정정 보내기</button>
          <span v-if="it.correctedAt" class="done" data-test="away-back-corrected">정정함</span>
        </div>
        <div v-if="writing === it.id" class="fix">
          <textarea v-model="text" rows="2" maxlength="1000" placeholder="바로잡을 말 — 그 1:1 대화에 내 메시지로 보내요" data-test="away-back-text" />
          <div class="acts">
            <button class="b main press" :disabled="busy === it.id || !text.trim()" data-test="away-back-send" @click="send(it)">{{ busy === it.id ? '보내는 중…' : '보내기' }}</button>
            <button class="b press" @click="writing = ''">취소</button>
          </div>
        </div>
      </li>
    </ul>
    <button v-if="shown.length > SHOW && !more" class="b press" @click="more = true">{{ shown.length - SHOW }}건 더 보기</button>
    <p v-if="err" class="err" role="status">{{ err }}</p>
  </div>
</template>

<style scoped>
.awb { display: flex; flex-direction: column; gap: 8px; margin-top: 8px; min-width: 0; }
.items { margin: 0; padding: 0; list-style: none; display: flex; flex-direction: column; gap: 8px; }
.it { display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border-radius: 14px; background: rgba(127, 127, 127, .08); min-width: 0; }
.hd { margin: 0; display: flex; align-items: center; gap: 6px; font-size: 13.5px; flex-wrap: wrap; }
.hd small { color: var(--text-secondary); font-size: 12px; margin-left: auto; }
.st { padding: 1px 7px; border-radius: 8px; font-size: 12px; background: rgba(122, 90, 245, .14); color: #6b4fe0; }
.st.handoff, .st.failed { background: rgba(127, 127, 127, .16); color: var(--text-secondary); }
:root[data-theme="dark"] .st { color: #b6a6ff; }
.q { margin: 0; font-size: 14px; line-height: 1.45; overflow-wrap: anywhere; }
.a { margin: 0; font-size: 13.5px; line-height: 1.5; color: var(--text-secondary); border-left: 2px dashed rgba(122, 90, 245, .6); padding-left: 8px; white-space: pre-wrap; overflow-wrap: anywhere; }
.dim { margin: 0; font-size: 12.5px; color: var(--text-secondary); }
.acts { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.b { height: 30px; padding: 0 12px; border-radius: 9999px; font-size: 13px; background: rgba(127, 127, 127, .14); color: var(--text-primary); }
.b.main { background: var(--ink, #1d1d1f); color: #fff; }
:root[data-theme="dark"] .b.main { background: #f5f5f7; color: #1d1d1f; }
.b:disabled { opacity: .5; }
.done { font-size: 12.5px; color: #0f8a5f; }
:root[data-theme="dark"] .done { color: #6ee7b7; }
.fix { display: flex; flex-direction: column; gap: 6px; }
.fix textarea { width: 100%; box-sizing: border-box; border: 1px solid var(--hairline); border-radius: 10px; background: var(--cell-bg, transparent); color: var(--text-primary); font: inherit; font-size: 14px; padding: 7px 10px; resize: vertical; }
.err { margin: 0; color: var(--color-error); font-size: 13px; }
</style>
