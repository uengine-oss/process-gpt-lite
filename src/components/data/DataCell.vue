<script setup>
// 모아 보는 테이블의 값 하나: 고치기 · 단계가 다시 낸 값과 견주기 · 지나온 일과 되돌리기 · 값 지우기. 단계의 산출물은 바뀌지 않는다
import { ref, computed, onMounted } from 'vue'
import DataField from './DataField.vue'
import { call, q, when } from './dataApi.js'
const props = defineProps({ view: { type: Object, required: true }, row: { type: Object, required: true }, column: { type: Object, required: true } })
const emit = defineEmits(['close', 'done'])
const i = Number(props.column.id), cell = computed(() => props.row.cells[i]), base = `/data/gathered/${props.view.id}`, at = { case: props.row.case, column: props.column.id }
const norm = (v) => (props.column.kind === 'checkbox' && typeof v === 'string' ? v === 'true' : v ?? null)
const v = ref(norm(cell.value.v)), name = ref(cell.value.text || ''), was = ref(cell.value.v ?? null), hist = ref(null), err = ref(''), now = ref(null), busy = ref(''), sure = ref(false), erased = ref(null)
const past = () => call(`${base}/history${q(at)}`).then((r) => { hist.value = r }).catch(() => {})
onMounted(past)
async function run(what, fn) { busy.value = what; err.value = ''; try { await fn(); return true } catch (e) { err.value = e.message; if (e.code === 'changed' && e.clash) { now.value = e.clash[0].now ?? null; was.value = now.value } return false } finally { busy.value = '' } }
const save = async () => { if (await run('save', () => call(`${base}/value`, { method: 'PUT', body: { ...at, value: v.value, was: was.value } }))) emit('done') }
const settle = async (take) => { if (await run(take, () => call(`${base}/settle`, { method: 'POST', body: { ...at, take } }))) emit('done') }
const undo = async () => { if (await run('undo', () => call(`${base}/undo`, { method: 'POST', body: { ...at, seq: hist.value.undo } }))) emit('done') }
const erase = async () => { if (await run('erase', async () => { erased.value = await call(`${base}/erase`, { method: 'POST', body: at }) })) emit('done', { stay: true }) }
const WHAT = { fixed: '사람이 고침', step: '단계가 적은 값으로 되돌림', back: '다시 넣음', erased: '값을 지움', out: '행을 뺌' }
</script>
<template>
  <div class="sheet" @click.self="emit('close')"><div class="box" role="dialog" aria-label="값 고치기" data-testid="data-cell"><header><b data-no-i18n>{{ column.label }}</b><button class="x press" aria-label="닫기" data-testid="data-cell-close" @click="emit('close')">✕</button></header>
    <p class="note"><router-link :to="row.url" data-no-i18n>{{ row.name }}</router-link><template v-if="column.from?.step"> · 「<span data-no-i18n>{{ column.from.step }}</span>」 단계의 값</template></p>
    <p v-if="err" class="say bad" role="alert" data-no-i18n data-testid="data-cell-error">{{ err }}</p>
    <div v-if="erased" class="say" role="status"><b>값을 지웠어요.</b> <span>다음 위치에 있는 값은 따로 지워야 해요.</span><ul><li v-for="x in erased.left" :key="x" data-no-i18n>{{ x }}</li></ul></div>
    <template v-else>
      <div v-if="cell.step" class="vs" data-testid="data-cell-two"><div class="o"><small>사람이 고친 지금 값</small><b data-no-i18n>{{ cell.text ?? '—' }}</b><button v-if="row.can" class="b sm press" :disabled="!!busy" data-testid="data-cell-mine" @click="settle('mine')">그대로 두기</button></div><div class="o"><small>그 뒤에 단계가 적은 값</small><b data-no-i18n>{{ cell.step.text ?? '—' }}</b><button v-if="row.can" class="b sm press" :disabled="!!busy" data-testid="data-cell-step" @click="settle('step')">이 값으로 바꾸기</button></div></div>
      <template v-if="column.edit && row.can && !cell.before"><label class="fld"><b>값</b><DataField :c="{ ...column, required: false }" :model-value="v" :name="name" @update:model-value="v = $event" @name="name = $event" /></label>
        <p v-if="now !== null" class="note">지금 값은 「<span data-no-i18n>{{ now }}</span>」이에요. 그래도 바꾸려면 다시 저장해 주세요.</p><p class="note">단계에서 나온 결과는 그대로 두고, 어디서든 이 값을 먼저 써요.</p>
        <div class="row"><button class="b main press" :disabled="!!busy" data-testid="data-cell-save" @click="save">{{ busy === 'save' ? '저장하는 중…' : '저장' }}</button><button v-if="hist?.undo" class="b press" :disabled="!!busy" data-testid="data-cell-undo" @click="undo">마지막에 고친 것 되돌리기</button><button v-if="view.manage && !cell.erased" class="b bad press" data-testid="data-cell-erase" @click="sure = true">값 지우기</button></div></template>
      <p v-else class="note">{{ column.calc ? '계산으로 채워지는 열이라 고칠 수 없어요. 계산에 쓰인 값을 고치면 함께 바뀌어요.' : cell.before ? '아직 이 값을 적는 단계가 끝나지 않았어요.' : row.can ? '이 열은 여기서 고칠 수 없어요. 해당 단계에서 다시 제출해 주세요.' : '이 건에 함께한 사람과 관리하는 사람만 고칠 수 있어요.' }}</p>
      <div v-if="sure" class="say warn" role="alertdialog" aria-label="값 지우기"><b>이 값을 지울까요?</b> <span>고친 값과 기록, 남겨 둔 사본에서도 지워요. 되돌릴 수 없어요. 단계에서 나온 결과에는 남아 있어요.</span><div class="row" style="margin-bottom:0"><button class="b sm press bad" :disabled="!!busy" data-testid="data-cell-erase-go" @click="erase">지우기</button><button class="b sm press" @click="sure = false">그만두기</button></div></div>
      <template v-if="hist?.list.length"><h2>바뀐 기록</h2><p v-if="hist.table" class="note">「<span data-no-i18n>{{ hist.table }}</span>」 테이블에 들어 있는 값이에요. 고치면 그 테이블의 값이 바뀌어요.</p><ol data-testid="data-cell-history"><li v-for="h in hist.list" :key="h.seq"><span v-if="h.what">{{ WHAT[h.what] }}</span><span v-else-if="h.step" data-no-i18n>{{ h.step }}</span><template v-if="h.who"> · <span data-no-i18n>{{ h.who }}</span></template> · <time data-no-i18n>{{ when(h.at) }}</time><small v-if="h.blank || h.what === 'erased'">값은 지워졌고 있었다는 사실만 남아 있어요.</small><small v-else-if="h.what !== 'out' && h.what !== 'back'" data-no-i18n>{{ h.from ?? '—' }} → {{ h.to ?? '—' }}</small></li></ol></template>
    </template></div></div>
</template>
<style scoped>.vs { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin: 4px 0 14px; } .o { border: 1px solid var(--hairline); border-radius: 14px; padding: 10px 12px; display: flex; flex-direction: column; gap: 4px; align-items: flex-start; min-width: 0; } .o b { font-size: 15.5px; font-weight: 600; overflow-wrap: anywhere; } .o small { color: var(--text-secondary); font-size: 13px; } .o .b { margin-top: 6px; } ol { list-style: none; margin: 0; padding: 0; font-size: 13.5px; } li { padding: 8px 0; border-top: 1px solid var(--hairline); } small { display: block; color: var(--text-secondary); overflow-wrap: anywhere; font-size: 13px; } .say li { padding: 0; border: 0; } @media (max-width: 760px) { .vs { grid-template-columns: 1fr; } } @media (max-width: 760px) { .note a { display: inline-flex; align-items: center; min-height: 40px; } }
</style>
