<script setup>
// The checkpoints of a level: confirmed (who, and where it was said) · found by the AI (its words quoted — the owner's 「확인」 · 「아니에요」) ·
// not yet (the owner's 「직접 체크」). Found in the mail the project started from: its words are the owner's only (the server leaves them out). A confirmed one the owner can take back; one the AI thinks no longer holds asks the same way.
import { ref } from 'vue'
import Icon from '../Icon.vue'
import { useGoals } from './ctx.js'
import { leveledText } from '../../goals.js'

const props = defineProps({ list: { type: Array, required: true }, wire: { type: Object, required: true } })
const { app, id, en, s, canEdit, busy, run, said, canGo, go } = useGoals()
const shown = ref(null)
const kind = (c) => (c.state === 'done' ? (c.reopen ? 'back' : 'done') : c.state === 'proposed' ? 'ai' : 'open')
const evOf = (c) => (c.reopen ? c.reopen.evidence || c.reopen : c.evidence)
const whereOf = (ev) => (ev?.mail ? (en ? 'From the mail' : '받은 메일에서') : ev?.messageId ? (en ? 'From the conversation' : '대화에서') : '')
const me = () => app.me?.user?.id
// (only the owner confirms: with no name from the server, that is who it was)
const byOf = (c) => {
  const mine = !!c.who && c.who === me()
  if (en) return `${c.manual ? 'Checked by hand' : 'Confirmed'} by ${mine ? 'you' : c.whoName || 'the owner'}`
  const who = mine ? '내가' : c.whoName ? `${c.whoName} 님이` : '주인이'
  return `${who} ${c.manual ? '직접 체크했어요' : '확인했어요'}`
}
async function act(c, action) {
  const r = await run(`${c.id}:${action}`, () => app.goalCheck(id, c.id, action), '바꾸지 못했어요')
  if (!r) return
  const l = r.leveled
  if (l) {
    const w = r.wires?.find((x) => x.id === (l.wire?.id || l.wire)) || props.wire
    const name = (n) => (typeof n === 'number' ? w.levels?.[n - 1]?.name || (en ? 'not started' : '첫 단계 전') : n)
    const num = (n) => (typeof n === 'number' ? n : (w.levels || []).findIndex((x) => x.name === n) + 1)
    said.value = leveledText(w.title, name(l.to), num(l.to) > num(l.from), en)
  }
}
</script>

<template>
  <ul class="cks">
    <li v-for="c in list" :key="c.id" :class="`c-${kind(c)}`" data-test="goal-check" :data-id="c.id" :data-state="c.state">
      <span class="ci" aria-hidden="true"><Icon v-if="c.state === 'done'" name="check" :size="12" /><template v-else-if="c.state === 'proposed'">✦</template></span>
      <div class="cb">
        <p class="ct"><span data-no-i18n data-test="goal-check-text">{{ c.text }}</span><span class="sr">{{ c.state === 'done' ? '확인됨' : c.state === 'proposed' ? 'AI가 찾은 것, 확인 전' : '아직' }}</span></p>
        <template v-if="kind(c) === 'ai' || kind(c) === 'back'">
          <p v-if="kind(c) === 'back'" class="note warn"><Icon name="alert" :size="13" />이제는 아닐 수도 있어요</p>
          <blockquote v-if="evOf(c)?.text" class="quote"><span data-no-i18n data-test="goal-check-quote">“{{ evOf(c).text }}”</span>
            <button v-if="canGo(evOf(c))" class="ln src" data-test="goal-check-where" @click="go(evOf(c))"><Icon :name="evOf(c).mail ? 'mail' : 'chat'" :size="12" />{{ whereOf(evOf(c)) }}</button><small v-else class="src" data-no-i18n>{{ whereOf(evOf(c)) }}</small></blockquote>
          <p v-else-if="evOf(c)?.ownerOnly" class="quote own" data-test="goal-check-owner-mail"><Icon name="mail" :size="13" /><span>메일에서 찾은 근거 — 주인만 열 수 있어요</span></p>
          <div class="acts">
            <small class="q">{{ !canEdit ? 'AI가 찾은 근거예요. 주인이 확인해요' : kind(c) === 'back' ? 'AI가 찾은 근거예요. 체크를 풀까요?' : 'AI가 찾은 근거예요. 맞나요?' }}</small>
            <!-- (one that may hold no more: the server's confirm takes the check off, its reject keeps it) -->
            <template v-if="canEdit && kind(c) === 'back'">
              <button class="b press" :disabled="!!busy" data-test="goal-check-keep" @click="act(c, 'reject')">그대로 두기</button>
              <button class="b go press" :disabled="!!busy" data-test="goal-check-reopen" @click="act(c, 'confirm')">체크 풀기</button>
            </template>
            <template v-else-if="canEdit">
              <button class="b press" :disabled="!!busy" data-test="goal-check-reject" @click="act(c, 'reject')">아니에요</button>
              <button class="b go press" :disabled="!!busy" data-test="goal-check-confirm" @click="act(c, 'confirm')">확인</button>
            </template>
          </div>
        </template>
        <template v-else-if="c.state === 'done'">
          <small class="by"><span data-no-i18n data-test="goal-check-by">{{ byOf(c) }}</span>
            <button v-if="c.evidence?.text || c.evidence?.ownerOnly" class="ln" :aria-expanded="shown === c.id" data-test="goal-check-evidence" @click="shown = shown === c.id ? null : c.id">근거</button><span v-else-if="c.gone" data-test="goal-check-gone">근거가 지워졌어요</span>
            <button v-if="canEdit" class="ln" :disabled="!!busy" data-test="goal-check-uncheck" @click="act(c, 'uncheck')">체크 풀기</button></small>
          <p v-if="shown === c.id && c.evidence.ownerOnly" class="quote own" data-test="goal-check-owner-mail"><Icon name="mail" :size="13" /><span>메일에서 찾은 근거 — 주인만 열 수 있어요</span></p>
          <blockquote v-else-if="shown === c.id" class="quote"><span data-no-i18n data-test="goal-check-quote">“{{ c.evidence.text }}”</span>
            <button v-if="canGo(c.evidence)" class="ln src" data-test="goal-check-where" @click="go(c.evidence)"><Icon :name="c.evidence.mail ? 'mail' : 'chat'" :size="12" />{{ whereOf(c.evidence) }}</button></blockquote>
        </template>
        <small v-else class="by"><span>아직 근거가 없어요</span><button v-if="canEdit" class="ln" :disabled="!!busy" data-test="goal-check-check" @click="act(c, 'check')">직접 체크</button></small>
      </div>
    </li>
  </ul>
</template>

<style scoped>
.cks { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
.cks li { display: flex; gap: 10px; padding: 8px 0; }
.ci { flex: none; width: 21px; height: 21px; box-sizing: border-box; border-radius: 50%; display: grid; place-items: center; font-size: 10px; border: 1.5px solid var(--g-rim); }
.c-done .ci, .c-back .ci { background: #0b7a43; border-color: #0b7a43; color: #fff; }
.c-ai .ci { border: 0; color: #fff; background: linear-gradient(135deg, #7a5af5, #2a78d6); }
.cb { flex: 1; min-width: 0; }
.ct { margin: 0; font-size: 14px; line-height: 1.5; overflow-wrap: anywhere; }
.by { display: flex; align-items: center; flex-wrap: wrap; gap: 0 10px; margin-top: 1px; font-size: 12.5px; color: var(--g-soft); }
.q { flex: 1 1 150px; font-size: 12.5px; color: var(--g-soft); }
.own { display: flex; align-items: center; gap: 6px; }
.own svg { flex: none; }
.src { display: flex; width: fit-content; margin-top: 2px; font-size: 12.5px; }
</style>
