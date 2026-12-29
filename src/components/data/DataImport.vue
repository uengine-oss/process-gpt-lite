<script setup>
// 엑셀에서 가져오기: 파일을 고르면 어느 열이 어디로 갈지 이름이 같은 것부터 이어 두고, 몇 줄이 들어가고 무엇이 안 들어가는지 본 뒤에 넣는다
import { ref } from 'vue'
import { sendFile } from '../../api.js'
import { q } from './dataApi.js'
const props = defineProps({ table: { type: Object, required: true } })
const emit = defineEmits(['close', 'done'])
const file = ref(null), look = ref(null), map = ref({}), plan = ref(null), twice = ref('skip'), err = ref(''), busy = ref(false)
async function send(what, query = {}) {
  busy.value = true; err.value = ''
  try { return await sendFile(`/data/tables/${encodeURIComponent(props.table.id)}/${what}${q(query)}`, file.value) } catch (e) { err.value = e.message; return null } finally { busy.value = false }
}
async function pick(e) { file.value = e.target.files[0]; plan.value = null; look.value = null; if (!file.value) return; const r = await send('import-look'); if (!r) return; look.value = r; map.value = Object.fromEntries(r.into.map((c) => [c.id, r.columns.find((x) => x.to === c.id)?.at || ''])) }
const body = () => ({ map: JSON.stringify(Object.fromEntries(Object.entries(map.value).filter(([, v]) => v))), twice: twice.value })
const see = async () => { plan.value = await send('import', body()) }
const go = async () => { const r = await send('import', { ...body(), go: 1 }); if (r) emit('done') }
</script>
<template>
  <div class="sheet" @click.self="emit('close')"><div class="box" role="dialog" aria-label="엑셀에서 가져오기" data-testid="data-import-view"><header><b><span data-no-i18n>{{ table.label }}</span> · 엑셀에서 가져오기</b><button class="x press" aria-label="닫기" @click="emit('close')">✕</button></header>
    <p class="note">첫 행에 열 이름, 그 아래에 자료가 있는 엑셀(.xlsx)을 골라 주세요.</p><input type="file" accept=".xlsx" aria-label="엑셀 파일" data-testid="data-import-file" @change="pick" />
    <p v-if="err" class="say bad" role="alert" data-no-i18n>{{ err }}</p>
    <template v-if="look"><h2>{{ `행이 ${look.rows}개 있어요. 어디에 넣을까요?` }}</h2>
      <div class="mp"><label v-for="c in look.into" :key="c.id" class="fld"><b><span data-no-i18n>{{ c.label }}</span><template v-if="c.required"> · 꼭 채움</template></b><select v-model="map[c.id]" :aria-label="c.label" @change="plan = null"><option value="">넣지 않음</option><option v-for="x in look.columns" :key="x.at" :value="x.at" data-no-i18n>{{ x.name }}{{ x.eg.length ? ` (${x.eg.join(', ')})` : '' }}</option></select></label></div>
      <label class="ck"><input v-model="twice" type="checkbox" true-value="add" false-value="skip" @change="plan = null" /><span>이름이 같은 것이 이미 있어도 새로 넣기</span></label>
      <div v-if="plan" class="say" :class="{ warn: plan.problems.length }" data-testid="data-import-plan"><b>{{ `행 ${plan.ready}개를 넣을 수 있어요.` }}</b><span v-if="plan.same">{{ ` 가져올 행 중 ${plan.same}개는 이름이 같은 행이 이미 있어요.` }}</span><ul v-if="plan.problems.length"><li v-for="(p, i) in plan.problems.slice(0, 8)" :key="i"><b data-no-i18n>{{ p.cell }}</b> <span data-no-i18n>{{ [p.column, p.value && `「${p.value}」`, p.why].filter(Boolean).join(' — ') }}</span></li></ul></div>
      <div class="row"><button v-if="!plan" class="b main press" :disabled="busy || !Object.values(map).some(Boolean)" data-testid="data-import-see" @click="see">먼저 확인하기</button><button v-else class="b main press" :disabled="busy || !plan.ready" data-testid="data-import-go" @click="go">{{ `행 ${plan.ready}개 가져오기` }}</button></div></template>
  </div></div>
</template>
<style scoped>.mp { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 250px), 1fr)); gap: 10px; margin-bottom: 12px; }</style>
