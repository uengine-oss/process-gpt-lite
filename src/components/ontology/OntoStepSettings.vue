<script setup>
// 단계의 체크포인트(완료 기준) — 목록 하나(docs/process-interop/design.md §4.1, 사용자 2026-11-30 「그냥 하나로 가도 될 것 같은데」 · 녹화
// rec-1815 「완료 기준이 있어야 하지, Definition of done」 — 계약 「단계 설정」): 일 정의 머리말의 checkpoints(Classic 과 같은 이름)를 목록으로
// 고친다. 옛 정의의 done(완료 기준)은 서버가 읽을 때 이미 합쳐 준다. 저장은 관리자(PUT /ontology/tasks/:key/settings, 머리말만 바뀌고 본문은
// 그대로). 체크포인트가 없으면 채택 전 점검이 알려 준다. 합치며 20개를 넘은 목록은 자르지 않고 보이며(40개까지), 줄이기 전에는 저장하지 않는다(PI-06).
// emits saved(view) — PUT 이 돌려준 일 보기(GET /ontology/tasks/:key 와 같은 꼴)
import { ref, computed, watch, nextTick } from 'vue'
import { api } from '../../api.js'
import Icon from '../Icon.vue'
import { cleanList, sameList, overText, LIST_MAX, READ_MAX } from './formal.js'

const props = defineProps({
  taskKey: { type: String, required: true },
  checkpoints: { type: Array, default: () => [] },
  // (PI-06) how many the definition had past READ_MAX (taskDefinition checkpointsOver)
  over: { type: Number, default: 0 },
  admin: Boolean,
  call: { type: Function, default: null },
})
const emit = defineEmits(['saved'])
const call = (...a) => (props.call || api)(...a)

const list = ref([])
const draft = ref('')
const busy = ref(false)
const err = ref('')
const note = ref('')
const saved = ref([])
function reset() {
  saved.value = cleanList(props.checkpoints, READ_MAX)
  list.value = [...saved.value]
  draft.value = ''
}
// (the panel hands back what was just saved — the 「저장했어요」 line stays; another step, or a list changed elsewhere, clears it)
watch(() => [props.taskKey, props.checkpoints], ([k], was) => {
  const same = !!was && k === was[0] && sameList(props.checkpoints, saved.value)
  reset()
  if (!same) { note.value = ''; err.value = '' }
}, { immediate: true, deep: true })

const dirty = computed(() => !sameList(list.value, saved.value) || !!draft.value.trim())
// 20개를 넘으면(옛 완료 기준을 합치며) 줄이라고 알리고, 줄이기 전에는 저장하지 않는다
const over = computed(() => overText(cleanList(list.value, READ_MAX)) || (props.over > READ_MAX ? `체크포인트가 ${props.over}개라 ${READ_MAX}개까지만 읽어요 — ${LIST_MAX}개까지로 줄여 주세요.` : ''))
const tooMany = computed(() => cleanList(list.value, READ_MAX).length > LIST_MAX)
const input = ref(null)
function add() {
  const s = draft.value.trim()
  if (!s) return
  list.value = cleanList([...list.value, s], READ_MAX)
  draft.value = ''
  nextTick(() => input.value?.focus())
}
function onKey(e) {
  if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return
  e.preventDefault()
  add()
}
const remove = (i) => { list.value = list.value.filter((_, j) => j !== i) }
const edit = (i, v) => { const a = [...list.value]; a[i] = v; list.value = a }

async function save() {
  if (draft.value.trim()) add()
  if (tooMany.value) return
  busy.value = true; err.value = ''; note.value = ''
  try {
    const body = { checkpoints: cleanList(list.value) }
    const r = await call(`/ontology/tasks/${encodeURIComponent(props.taskKey)}/settings`, { method: 'PUT', body })
    const got = r?.parsed || r?.task || {}
    saved.value = cleanList(got.checkpoints ?? body.checkpoints, READ_MAX)
    list.value = [...saved.value]
    note.value = '저장했어요. 다음에 열리는 단계부터 이 체크포인트로 확인해요.'
    emit('saved', r || null)
  } catch (e) { err.value = e.message } finally { busy.value = false }
}
const T = { title: '체크포인트(완료 기준)', sub: '이것이 다 채워져야 끝 — 에이전트의 결과는 항목마다 확인해 못 채우면 담당자에게 초안으로 넘기고, 사람은 모두 체크해야 내요', ph: '예: 견적서.xlsx 의 모든 칸이 채워짐', empty: '체크포인트가 없어요 — 채택 전 점검에서 알려 드려요.' }
</script>

<template>
  <div class="ss" data-testid="onto-step-settings">
    <div class="sec" data-testid="onto-step-checkpoints">
      <h4>{{ T.title }} <small>{{ T.sub }}</small></h4>
      <ol v-if="list.length" class="items">
        <li v-for="(x, i) in list" :key="`cp-${i}`" class="it">
          <span class="mk" aria-hidden="true" />
          <input v-if="admin" class="tx" :value="x" maxlength="200" :aria-label="`${T.title} ${i + 1}`" data-testid="onto-step-checkpoints-item" @input="edit(i, $event.target.value)" />
          <span v-else class="tx ro" data-testid="onto-step-checkpoints-item">{{ x }}</span>
          <button v-if="admin" class="x press" :aria-label="`${T.title} 항목 빼기`" @click="remove(i)"><Icon name="close" :size="11" /></button>
        </li>
      </ol>
      <p v-else class="empty warn">{{ T.empty }}</p>
      <p v-if="admin && over" class="empty warn" data-testid="onto-step-checkpoints-over">{{ over }}</p>
      <div v-if="admin && list.length < LIST_MAX" class="addrow">
        <input ref="input" v-model="draft" class="tx new" maxlength="200" :placeholder="T.ph" enterkeyhint="done" data-testid="onto-step-checkpoints-input" @keydown="onKey" />
        <button class="add press" :disabled="!draft.trim()" :aria-label="`${T.title} 더하기`" data-testid="onto-step-checkpoints-add" @click="add"><Icon name="plus" :size="14" /></button>
      </div>
    </div>
    <div v-if="admin && dirty" class="btns">
      <button class="ghost press" :disabled="busy" @click="reset">되돌리기</button>
      <button class="go press" :disabled="busy || tooMany" data-testid="onto-step-settings-save" @click="save">{{ busy ? '저장하는 중…' : '체크포인트 저장' }}</button>
    </div>
    <p v-if="note" class="ok" data-testid="onto-step-settings-note">{{ note }}</p>
    <p v-if="err" class="err">{{ err }}</p>
  </div>
</template>

<style scoped>
.ss { display: flex; flex-direction: column; gap: 10px; min-width: 0; }
.sec { padding: 12px; border-radius: 16px; background: var(--cell-bg); display: flex; flex-direction: column; gap: 8px; min-width: 0; }
h4 { margin: 0; font-size: 13px; font-weight: 600; color: var(--text-secondary); }
h4 small { display: block; margin-top: 2px; font-weight: 400; font-size: 12px; line-height: 1.45; color: var(--text-tertiary); }
.items { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.it { display: flex; align-items: center; gap: 8px; min-width: 0; }
.mk { flex: none; width: 14px; height: 14px; border-radius: 7px; background: color-mix(in srgb, var(--color-success) 30%, transparent); position: relative; }
.mk::after { content: ''; position: absolute; left: 4px; top: 3px; width: 6px; height: 3.5px; border-left: 1.8px solid var(--color-success); border-bottom: 1.8px solid var(--color-success); rotate: -45deg; }
.tx { flex: 1; min-width: 0; height: 30px; padding: 0 9px; border: 0; border-radius: 9px; background: transparent; color: var(--text-primary); font: inherit; font-size: 13.5px; }
.tx:not(.ro):hover, .tx:focus { background: var(--field-bg); outline: 0; }
.tx.ro { height: auto; padding: 3px 0; line-height: 1.45; }
.tx.new { background: var(--field-bg); }
.x { flex: none; width: 22px; height: 22px; border-radius: 11px; display: grid; place-items: center; color: var(--text-tertiary); }
.x:hover { color: var(--text-primary); background: var(--button-bg); }
.empty { margin: 0; font-size: 12.5px; color: var(--text-secondary); line-height: 1.45; }
.empty.warn { color: var(--text-primary); padding: 7px 10px; border-radius: 10px; background: color-mix(in srgb, #e8590c 12%, transparent); }
.addrow { display: flex; align-items: center; gap: 6px; }
.add { flex: none; width: 30px; height: 30px; border-radius: 15px; display: grid; place-items: center; background: var(--ink); color: var(--ink-inverse); }
.add:disabled { opacity: .3; cursor: default; }
.btns { display: flex; justify-content: flex-end; gap: 6px; flex-wrap: wrap; }
.ghost { height: 34px; padding: 0 14px; border-radius: 9999px; font-size: 13.5px; color: var(--text-secondary); }
.go { height: 34px; padding: 0 16px; border-radius: 9999px; font-size: 13.5px; font-weight: 600; background: var(--ink); color: var(--ink-inverse); }
.go:disabled, .ghost:disabled { opacity: .45; cursor: default; }
.ok { margin: 0; font-size: 12.5px; color: var(--color-success); }
.err { margin: 0; font-size: 13px; color: var(--color-error); }
</style>
