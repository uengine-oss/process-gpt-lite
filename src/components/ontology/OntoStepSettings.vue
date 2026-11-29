<script setup>
// 단계의 체크리스트와 완료 기준(녹화 rec-1815 「체크리스트가 없네 · 완료 기준이 있어야 하지, Definition of done」 — 계약 「단계 설정」):
// 일 정의 머리말의 checkpoints(화면 이름 「체크리스트」)와 done(완료 기준)을 목록으로 고친다. 저장은 관리자(PUT /ontology/tasks/:key/settings,
// 머리말만 바뀌고 본문은 그대로). 완료 기준이 없으면 채택 전 점검이 알려 준다.
// emits saved(view) — PUT 이 돌려준 일 보기(GET /ontology/tasks/:key 와 같은 꼴)
import { ref, computed, watch, nextTick } from 'vue'
import { api } from '../../api.js'
import Icon from '../Icon.vue'
import { cleanList, sameList } from './formal.js'

const props = defineProps({
  taskKey: { type: String, required: true },
  checkpoints: { type: Array, default: () => [] },
  done: { type: Array, default: () => [] },
  admin: Boolean,
  call: { type: Function, default: null },
})
const emit = defineEmits(['saved'])
const call = (...a) => (props.call || api)(...a)

const lists = ref({ checkpoints: [], done: [] })
const drafts = ref({ checkpoints: '', done: '' })
const busy = ref(false)
const err = ref('')
const note = ref('')
const saved = ref({ checkpoints: [], done: [] })
function reset() {
  saved.value = { checkpoints: cleanList(props.checkpoints), done: cleanList(props.done) }
  lists.value = { checkpoints: [...saved.value.checkpoints], done: [...saved.value.done] }
  drafts.value = { checkpoints: '', done: '' }
}
// (the panel hands back what was just saved — the 「저장했어요」 line stays; another step, or lists changed elsewhere, clears it)
watch(() => [props.taskKey, props.checkpoints, props.done], ([k], was) => {
  const same = !!was && k === was[0] && sameList(props.checkpoints, saved.value.checkpoints) && sameList(props.done, saved.value.done)
  reset()
  if (!same) { note.value = ''; err.value = '' }
}, { immediate: true, deep: true })

const dirty = computed(() => !sameList(lists.value.checkpoints, saved.value.checkpoints) || !sameList(lists.value.done, saved.value.done)
  || !!drafts.value.checkpoints.trim() || !!drafts.value.done.trim())
const inputs = ref({})
function add(kind) {
  const s = drafts.value[kind].trim()
  if (!s) return
  lists.value[kind] = cleanList([...lists.value[kind], s])
  drafts.value[kind] = ''
  nextTick(() => inputs.value[kind]?.focus())
}
function onKey(kind, e) {
  if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return
  e.preventDefault()
  add(kind)
}
const remove = (kind, i) => { lists.value[kind] = lists.value[kind].filter((_, j) => j !== i) }
const edit = (kind, i, v) => { const a = [...lists.value[kind]]; a[i] = v; lists.value[kind] = a }

async function save() {
  for (const k of ['checkpoints', 'done']) if (drafts.value[k].trim()) add(k)
  busy.value = true; err.value = ''; note.value = ''
  try {
    const body = { checkpoints: cleanList(lists.value.checkpoints), done: cleanList(lists.value.done) }
    const r = await call(`/ontology/tasks/${encodeURIComponent(props.taskKey)}/settings`, { method: 'PUT', body })
    const got = r?.parsed || r?.task || {}
    saved.value = { checkpoints: cleanList(got.checkpoints ?? body.checkpoints), done: cleanList(got.done ?? body.done) }
    lists.value = { checkpoints: [...saved.value.checkpoints], done: [...saved.value.done] }
    note.value = '저장했어요. 다음에 열리는 단계부터 이 체크리스트와 완료 기준으로 확인해요.'
    emit('saved', r || null)
  } catch (e) { err.value = e.message } finally { busy.value = false }
}
const SECS = [
  { kind: 'checkpoints', title: '체크리스트', sub: '하는 동안 지킬 것 — 에이전트도 단계마다 확인해요', ph: '예: 단가표의 최신 단가로 계산', empty: '아직 체크리스트가 없어요.' },
  { kind: 'done', title: '완료 기준', sub: '이것이 다 되면 끝 — 못 채우면 에이전트는 초안으로 사람에게 넘기고, 사람은 제출 전에 한 번 확인해요', ph: '예: 견적서의 모든 칸이 채워짐', empty: '완료 기준이 없어요 — 채택 전 점검에서 알려 드려요.' },
]
</script>

<template>
  <div class="ss" data-testid="onto-step-settings">
    <div v-for="s in SECS" :key="s.kind" class="sec" :class="s.kind" :data-testid="`onto-step-${s.kind}`">
      <h4>{{ s.title }} <small>{{ s.sub }}</small></h4>
      <ol v-if="lists[s.kind].length" class="items">
        <li v-for="(x, i) in lists[s.kind]" :key="`${s.kind}-${i}`" class="it">
          <span class="mk" :class="s.kind" aria-hidden="true" />
          <input v-if="admin" class="tx" :value="x" maxlength="200" :aria-label="`${s.title} ${i + 1}`" :data-testid="`onto-step-${s.kind}-item`" @input="edit(s.kind, i, $event.target.value)" />
          <span v-else class="tx ro">{{ x }}</span>
          <button v-if="admin" class="x press" :aria-label="`${s.title} 항목 빼기`" @click="remove(s.kind, i)"><Icon name="close" :size="11" /></button>
        </li>
      </ol>
      <p v-else class="empty" :class="{ warn: s.kind === 'done' }">{{ s.empty }}</p>
      <div v-if="admin && lists[s.kind].length < 20" class="addrow">
        <input :ref="(el) => (inputs[s.kind] = el)" v-model="drafts[s.kind]" class="tx new" maxlength="200" :placeholder="s.ph" enterkeyhint="done" :data-testid="`onto-step-${s.kind}-input`" @keydown="onKey(s.kind, $event)" />
        <button class="add press" :disabled="!drafts[s.kind].trim()" :aria-label="`${s.title} 더하기`" :data-testid="`onto-step-${s.kind}-add`" @click="add(s.kind)"><Icon name="plus" :size="14" /></button>
      </div>
    </div>
    <div v-if="admin && dirty" class="btns">
      <button class="ghost press" :disabled="busy" @click="reset">되돌리기</button>
      <button class="go press" :disabled="busy" data-testid="onto-step-settings-save" @click="save">{{ busy ? '저장하는 중…' : '체크리스트 · 완료 기준 저장' }}</button>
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
.mk { flex: none; width: 14px; height: 14px; border-radius: 4px; box-shadow: inset 0 0 0 1.5px var(--text-tertiary); }
.mk.done { border-radius: 7px; box-shadow: none; background: color-mix(in srgb, var(--color-success) 30%, transparent); position: relative; }
.mk.done::after { content: ''; position: absolute; left: 4px; top: 3px; width: 6px; height: 3.5px; border-left: 1.8px solid var(--color-success); border-bottom: 1.8px solid var(--color-success); rotate: -45deg; }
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
