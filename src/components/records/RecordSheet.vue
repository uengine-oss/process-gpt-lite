<script setup>
// 엑셀로 열기: 지금 기록으로 만든 시트를 이음오피스 편집기로 연다. 저장하면 칸마다 지금 기록과 맞추고, 결과(「N칸 반영 · M칸 확인 필요」)를 말한 뒤
// 새로 만든 시트로 이어서 연다 — 다음 저장은 그 시트가 바탕이다.
import { ref, onMounted } from 'vue'
import OfficeEditorFrame from '../OfficeEditorFrame.vue'
import { call } from './recordsApi.js'

const props = defineProps({ rec: { type: Object, required: true }, object: { type: Object, required: true } })
const emit = defineEmits(['close', 'changed', 'issues'])
const doc = ref(null), err = ref(''), said = ref(null), busy = ref(false), n = ref(0), frame = ref(null), asking = ref(false)
async function open() {
  err.value = ''
  try { doc.value = await call(`/records/${props.rec.id}/sheet`, { method: 'POST', body: { type: props.object.type } }); n.value++ } catch (e) { err.value = e.message }
}
onMounted(open)
// the frame says 「저장했어요」 only after this landed (save-check); 「다시 시도」 there sends the same save again
let last = '', landing = null, answered = true
async function land() {
  busy.value = true; err.value = ''; answered = false
  try {
    const r = await call(`/records/${props.rec.id}/sheet-saved`, { method: 'POST', body: { type: props.object.type, url: last, seq: doc.value.seq } })
    said.value = r
    emit('changed')
    // (the next save starts from what the records are now)
    doc.value = r.sheet; n.value++
    return { ok: true }
  } catch (e) { err.value = e.message; said.value = null; return { ok: false, why: e.message } } finally { busy.value = false }
}
function saved({ url }) { if (!url) return; last = url; landing = land() }
async function landed() {
  if (answered && last) landing = land()
  const r = landing ? await landing : { ok: true }
  answered = true
  return r
}
const save = () => frame.value?.saveNow?.(undefined, { any: true, force: true })
async function close(force = false) {
  if (!force && frame.value?.dirty?.()) { asking.value = true; return }
  emit('close')
}
</script>

<template>
  <div class="sh" role="dialog" aria-label="엑셀로 연 업무 기록" data-testid="record-sheet-view">
    <header>
      <button class="x press" aria-label="업무 기록으로 돌아가기" data-testid="record-sheet-close" @click="close()">‹</button>
      <div class="tt"><b data-no-i18n>{{ `${rec.title} · ${object.label}` }}</b>
        <span v-if="doc">{{ rec.store === 'sheet' ? '엑셀에 두는 기록이에요. 저장하면 업무 기록에 맞춰 넣어요.' : '지금 기록으로 만든 시트예요. 저장하면 업무 기록에 맞춰 넣어요.' }}<template v-if="doc.hidden.length"> {{ `민감한 항목(${doc.hidden.join(', ')})은 엑셀에 넣지 않아요.` }}</template></span></div>
      <button class="b press" :disabled="busy || !doc" data-testid="record-sheet-save" @click="save()">저장</button>
    </header>
    <p v-if="busy" class="say">지금 기록과 맞추는 중…</p>
    <p v-else-if="said" class="say" :class="{ warn: said.waiting || said.refused.length || said.problems.length }" role="status" data-testid="record-sheet-said">
      <b>{{ said.repeat ? '이미 반영한 저장이에요.' : `${said.applied}칸 반영 · ${said.waiting}칸 확인 필요` }}</b>
      <template v-if="said.waiting"><span>{{ ' ' }}같은 칸에 그사이 다른 값이 들어와 두 값을 모두 남겼어요.</span> <button class="lk" @click="emit('issues')">확인할 것 보기</button></template>
      <span v-if="said.refused.length">{{ ` 고칠 권한이 없는 줄 ${said.refused.length}개는 그대로 두었어요.` }}</span>
      <span v-for="(p, i) in said.problems.slice(0, 3)" :key="i">{{ ` ${p.row}번째 줄 「${p.field}」의 「${p.value}」은(는) 형식이 맞지 않아 넣지 않았어요.` }}</span>
    </p>
    <p v-if="err" class="say warn" role="alert" data-testid="record-sheet-error">{{ err }} <button class="lk" @click="open">시트 다시 열기</button></p>
    <div v-if="asking" class="say warn"><span>저장하지 않은 내용이 있어요.</span> <button class="lk" @click="asking = false; save()">저장하기</button> <button class="lk" @click="close(true)">저장하지 않고 닫기</button></div>
    <div class="fr"><OfficeEditorFrame v-if="doc" ref="frame" :key="n" :file-url="doc.url" :name="doc.name" quiet-save :save-check="landed" @saved="saved" @close="close()" /><p v-else-if="!err" class="wait">시트를 만드는 중…</p></div>
  </div>
</template>

<style scoped>
.sh { position: fixed; inset: 0; z-index: 70; background: #fff; --text-secondary: color-mix(in srgb, var(--text-primary) 70%, transparent); display: flex; flex-direction: column; }
[data-theme="dark"] .sh { background: #1d1d1f; }
header { display: flex; gap: 10px; align-items: center; padding: calc(10px + env(safe-area-inset-top)) 14px 10px; border-bottom: 1px solid var(--hairline); }
.x { width: 36px; height: 36px; border-radius: 18px; background: var(--button-bg); flex: none; }
.tt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; font-size: 12.5px; color: var(--text-secondary); line-height: 1.4; }
.tt b { font-size: 15px; color: var(--text-primary); font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.b { height: 38px; padding: 0 18px; border-radius: 19px; background: var(--ink); color: var(--ink-inverse); font-size: 14px; flex: none; }
.b:disabled { opacity: .5; }
.say { margin: 0; padding: 9px 16px; font-size: 13.5px; line-height: 1.5; background: color-mix(in srgb, #0F9D58 14%, transparent); }
.say.warn { background: color-mix(in srgb, #e0a030 22%, transparent); }
.lk { text-decoration: underline; color: var(--text-primary); font-size: 13.5px; margin-left: 6px; padding: 4px 0; }
.fr { flex: 1; min-height: 0; position: relative; }
.fr > :deep(*) { height: 100%; }
.wait { padding: 40px; text-align: center; color: var(--text-secondary); }
</style>
