<script setup>
// 엑셀로 열어 고치기: 지금 자료로 만든 시트를 이음오피스 편집기로 연다. 저장하면 연 때의 값과 견주어 고친 칸만 테이블에 넣고, 무엇이 안 들어갔는지 칸 이름으로 말한다.
import { ref, onMounted } from 'vue'
import OfficeEditorFrame from '../OfficeEditorFrame.vue'
import { call } from './dataApi.js'
const props = defineProps({ table: { type: Object, required: true } })
const emit = defineEmits(['close'])
const path = `/data/tables/${encodeURIComponent(props.table.id)}`, doc = ref(null), err = ref(''), said = ref(null), busy = ref(false), n = ref(0), frame = ref(null), asking = ref(false), pick = ref({})
async function open() { err.value = ''; try { doc.value = await call(`${path}/sheet`, { method: 'POST' }); n.value++ } catch (e) { err.value = e.message } }
onMounted(open)
// the frame says 「저장했어요」 only after this landed; its 「다시 시도」 sends the same save again
let last = '', landing = null, answered = true, from = ''
async function land(removes = false) {
  busy.value = true; err.value = ''; answered = false
  try { from ||= doc.value.url; const r = await call(`${path}/sheet-saved`, { method: 'POST', body: { url: last, from, removes } }); said.value = r; pick.value = {}; from = ''; doc.value = r.sheet; n.value++; return { ok: true } } catch (e) { err.value = e.message; said.value = null; return { ok: false, why: e.message } } finally { busy.value = false }
}
function saved({ url }) { if (!url) return; last = url; from = doc.value.url; landing = land() }
async function landed() { if (answered && last) landing = land(); const r = landing ? await landing : { ok: true }; answered = true; return r }
const save = () => frame.value?.saveNow?.(undefined, { any: true, force: true })
const close = (force = false) => { if (!force && frame.value?.dirty?.()) { asking.value = true; return } emit('close') }
async function settle() { try { await call(`${path}/sheet-settle`, { method: 'POST', body: { cells: said.value.clashes.filter((x) => pick.value[`${x.id} ${x.column.id}`] === 'sheet').map((x) => ({ id: x.id, column: x.column.id, value: x.sheet, now: x.now })) } }); said.value = { ...said.value, clashes: [] }; await open() } catch (e) { err.value = e.message } }
async function drop() { try { for (const g of said.value.gone) await call(`${path}/rows/${g.id}`, { method: 'DELETE' }) } catch (e) { err.value = e.message } said.value = { ...said.value, gone: [] }; await open() }
</script>
<template>
  <div class="sh" role="dialog" aria-label="엑셀로 연 자료" data-testid="data-sheet-view">
    <header><button class="x press" aria-label="자료로 돌아가기" data-testid="data-sheet-close" @click="close()">‹</button><div class="tt"><b data-no-i18n>{{ table.label }}</b><span v-if="doc">저장하면 고친 값만 테이블에 들어가요. 엑셀 안에서는 잘못된 값도 적을 수 있지만, 맞지 않는 값은 들어가지 않고 알려 드려요.<template v-if="doc.hidden.length"> {{ `민감한 열(${doc.hidden.join(', ')})은 넣지 않았어요.` }}</template></span></div><button class="b main press" :disabled="busy || !doc" data-testid="data-sheet-save" @click="save()">저장</button></header>
    <p v-if="busy" class="say">지금 자료와 맞추는 중…</p>
    <div v-else-if="said" class="say" :class="{ warn: said.clashes.length || said.problems.length || said.gone.length || said.refused }" role="status" data-testid="data-sheet-said">
      <b>{{ said.repeat ? '이미 넣은 저장이에요.' : `값 ${said.applied}개를 넣었어요.` }}</b>
      <span v-if="said.refused">{{ ` 고칠 수 없는 행 ${said.refused}개는 그대로 두었어요.` }}</span>
      <ul v-if="said.problems.length"><li v-for="(p, i) in said.problems.slice(0, 6)" :key="i"><b data-no-i18n>{{ p.cell }}</b> <span data-no-i18n>{{ [p.column, p.value && `「${p.value}」`, p.why].filter(Boolean).join(' — ') }}</span></li><li v-if="said.problems.length > 6">{{ `외 ${said.problems.length - 6}개` }}</li></ul>
      <div v-if="said.clashes.length" class="cl"><p>엑셀로 열어 둔 사이에 다른 사람이 바꾼 값이에요. 어느 값을 남길까요?</p><div v-for="x in said.clashes.slice(0, 20)" :key="x.id + x.column.id" class="ck2"><span data-no-i18n>{{ x.row }} · {{ x.column.label }}</span><label><input v-model="pick[`${x.id} ${x.column.id}`]" type="radio" :name="x.id + x.column.id" value="sheet" /><span data-no-i18n>{{ x.sheet || '—' }}</span> (엑셀)</label><label><input v-model="pick[`${x.id} ${x.column.id}`]" type="radio" :name="x.id + x.column.id" value="now" /><span data-no-i18n>{{ x.now || '—' }}</span> (지금)</label></div><button class="b sm press" :disabled="said.clashes.slice(0, 20).some((x) => !pick[`${x.id} ${x.column.id}`])" data-testid="data-sheet-settle" @click="settle">이대로 정하기</button></div>
      <p v-if="said.gone.length" class="cl"><span>{{ `엑셀에서 없어진 행이 ${said.gone.length}개 있어요. 테이블에서도 지울까요?` }}</span> <button class="lk" data-testid="data-sheet-drop" @click="drop">지우기</button> <button class="lk" @click="said.gone = []">그대로 두기</button></p>
    </div>
    <p v-if="err" class="say bad" role="alert" data-testid="data-sheet-error"><span data-no-i18n>{{ err }}</span> <button class="lk" @click="open">시트 다시 열기</button></p>
    <div v-if="asking" class="say warn"><span>저장하지 않은 내용이 있어요.</span> <button class="lk" @click="asking = false; save()">저장하기</button> <button class="lk" @click="close(true)">저장하지 않고 닫기</button></div>
    <div class="fr"><OfficeEditorFrame v-if="doc" ref="frame" :key="n" :file-url="doc.url" :name="doc.name" quiet-save :save-check="landed" @saved="saved" @close="close()" /><p v-else-if="!err" class="empty">시트를 만드는 중…</p></div>
  </div>
</template>
<style scoped>
.sh { position: fixed; inset: 0; z-index: 70; background: var(--solid, var(--regular-solid-bg)); display: flex; flex-direction: column; } header { display: flex; gap: 10px; align-items: center; padding: calc(10px + env(safe-area-inset-top)) 14px 10px; border-bottom: 1px solid var(--hairline); } .tt b { display: block; font-size: 15px; font-weight: 600; } .tt span { font-size: 12.5px; color: var(--text-secondary); line-height: 1.4; }
.say { margin: 0 !important; border-radius: 0 !important; max-height: 40vh; overflow-y: auto; flex: none; } .fr { flex: 1; min-height: 0; position: relative; } .fr > :deep(*) { height: 100%; } .cl { margin: 8px 0 0; } .cl p { margin: 0 0 4px; } .ck2 { display: flex; gap: 14px; flex-wrap: wrap; padding: 4px 0; } .ck2 label { display: inline-flex; gap: 5px; align-items: center; } .lk { margin-left: 6px; }
@media (max-width: 760px) { .tt span { display: none; } }
</style>
