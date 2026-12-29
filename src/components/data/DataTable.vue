<script setup>
// 손으로 테이블 만들기 · 고치기. 고치기 전에 바뀔 모습과 사라질 것을 보인다(DataPlan). 영문 이름 · 타입은 서버가 정한다 — 여기서는 사람 말의 이름과 종류만
import { ref, computed } from 'vue'
import DataPlan from './DataPlan.vue'
import { call, KIND, SEE } from './dataApi.js'
const props = defineProps({ table: { type: Object, default: null }, tables: { type: Array, required: true }, places: { type: Array, default: () => [] }, connection: { type: String, default: null }, admin: { type: Boolean, default: false } })
const emit = defineEmits(['close', 'done'])
const copy = (x) => JSON.parse(JSON.stringify(x)), words = (c) => (c.choices || []).map((x) => x.label).join(', ')
const link = (c) => (c.ref ? `t ${c.ref.table}` : c.far ? `o ${c.far.connection} ${c.far.table}` : '')
const t = ref(props.table ? { label: props.table.label, desc: props.table.desc, see: props.table.see, roles: props.table.roles.join(', '), title: props.table.title } : { label: '', desc: '', see: 'team', roles: '', title: null })
const cols = ref(props.table ? copy(props.table.columns).map((c) => ({ ...c, words: words(c), to: link(c) })) : [{ label: '이름', kind: 'text', required: true, words: '', to: '', sensitive: false }])
const plan = ref(null), err = ref(''), busy = ref(false), KINDS = Object.entries(KIND).filter(([k]) => k !== 'other')
const outs = computed(() => props.places.filter((p) => p.kind === 'outside').flatMap((p) => p.tables.map((x) => ({ v: `o ${p.connection} ${x.name}`, label: `${x.label} (${p.name})` }))))
const choices = (c) => c.words.split(',').map((s) => s.trim()).filter(Boolean).map((label) => c.choices?.find((x) => x.label === label) || { value: label, label })
const column = (c) => ({ label: c.label.trim(), ...(c.kind === 'ref' ? (c.to.startsWith('o ') ? { kind: 'text', far: { connection: c.to.split(' ')[1], table: c.to.split(' ').slice(2).join(' ') } } : { ref: c.to.slice(2) }) : { kind: c.kind }), ...(c.desc ? { desc: c.desc } : {}), ...(c.unit ? { unit: c.unit } : {}), ...(c.kind === 'choice' ? { choices: choices(c) } : {}), sensitive: !!c.sensitive, required: !!c.required })
const roles = () => t.value.roles.split(',').map((s) => s.trim()).filter(Boolean)
// only what was changed goes into the plan
const ops = computed(() => {
  if (!props.table) return [{ op: 'add_table', label: t.value.label.trim(), desc: t.value.desc || '', see: t.value.see, ...(t.value.see === 'roles' ? { roles: roles() } : {}), title: cols.value.find((c) => ['text'].includes(c.kind))?.label, columns: cols.value.map(column) }]
  const w = props.table, id = w.id, out = [], set = {}
  for (const k of ['label', 'desc', 'see', 'title']) if ((t.value[k] || '') !== (w[k] || '')) set[k] = t.value[k]
  if (t.value.see === 'roles' && roles().join() !== w.roles.join()) set.roles = roles()
  if (Object.keys(set).length) out.push({ op: 'set_table', table: id, ...set })
  for (const c of cols.value) {
    const o = w.columns.find((x) => x.id === c.id)
    if (!o) { if (!c.gone) out.push({ op: 'add_column', table: id, column: column(c) }); continue }
    if (c.gone) { out.push({ op: 'drop_column', table: id, column: c.id }); continue }
    if (c.kind !== o.kind) out.push({ op: 'change_type', table: id, column: c.id, kind: c.kind, ...(c.kind === 'choice' ? { choices: choices(c) } : {}), ...(c.unit ? { unit: c.unit } : {}) })
    const s = {}
    if (c.label.trim() !== o.label) s.label = c.label.trim()
    if ((c.unit || '') !== (o.unit || '') && c.kind === o.kind) s.unit = c.unit
    if (!!c.sensitive !== !!o.sensitive) s.sensitive = !!c.sensitive
    if (c.kind === 'choice' && o.kind === 'choice' && c.words !== words(o)) s.choices = choices(c)
    if (Object.keys(s).length) out.push({ op: 'set_column', table: id, column: c.id, ...s })
    if (!!c.required !== !!o.required) out.push({ op: 'set_required', table: id, column: c.id, required: !!c.required })
  }
  return out
})
async function see(list = ops.value) { busy.value = true; err.value = ''; try { plan.value = { ...await call('/data/preview', { method: 'POST', body: { connection: props.connection, ops: list } }), ops: list } } catch (e) { err.value = e.message } finally { busy.value = false } }
const more = () => cols.value.push({ label: '', kind: 'text', words: '', to: '', sensitive: false, required: false })
</script>
<template>
  <div class="sheet" @click.self="emit('close')"><div class="box big" role="dialog" aria-label="테이블 만들기" data-testid="data-table-edit">
    <header><b><template v-if="table"><span data-no-i18n>{{ table.label }}</span> 고치기</template><template v-else>테이블 만들기</template></b><button class="x press" aria-label="닫기" @click="emit('close')">✕</button></header>
    <template v-if="plan"><DataPlan :plan="plan" @done="emit('done', $event)" @cancel="plan = null" /></template>
    <template v-else>
      <div class="g"><label class="fld"><b>테이블 이름</b><input v-model="t.label" placeholder="예: 고객" data-testid="data-table-label" /></label><label class="fld"><b>무엇을 담나</b><input v-model="t.desc" placeholder="예: 거래하는 회사" /></label>
        <label class="fld"><b>누가 보나</b><select v-model="t.see" data-testid="data-table-see"><option v-for="(l, k) in SEE" :key="k" :value="k">{{ l }}</option></select></label><label v-if="t.see === 'roles'" class="fld"><b>역할</b><input v-model="t.roles" placeholder="쉼표로 나눠 적기" /></label>
        <label v-if="table" class="fld"><b>이름으로 보일 열</b><select v-model="t.title"><option v-for="c in cols.filter((x) => x.id && !x.gone)" :key="c.id" :value="c.id" data-no-i18n>{{ c.label }}</option></select></label></div>
      <h2>열</h2>
      <div v-for="(c, i) in cols" :key="c.id || i" class="cl" :class="{ gone: c.gone }" data-testid="data-col">
        <input v-model="c.label" :disabled="c.gone" placeholder="열 이름" aria-label="열 이름" data-testid="data-col-label" />
        <select v-model="c.kind" :disabled="c.gone || (!!c.id && c.kind === 'ref')" aria-label="종류" data-testid="data-col-kind"><option v-for="[k, l] in KINDS" :key="k" :value="k" :disabled="!!c.id && k === 'ref'">{{ l }}</option></select>
        <select v-if="c.kind === 'ref' && !c.id" v-model="c.to" aria-label="어느 테이블" data-testid="data-col-ref"><option value="" disabled>어느 테이블의 행인가</option><option v-for="x in tables" :key="x.id" :value="`t ${x.id}`" data-no-i18n>{{ x.label }}</option><option v-for="x in outs" :key="x.v" :value="x.v" data-no-i18n>{{ x.label }}</option></select>
        <input v-else-if="c.kind === 'choice'" v-model="c.words" :disabled="c.gone" placeholder="고를 것(쉼표로 나눔)" aria-label="고를 것" data-testid="data-col-choices" />
        <input v-else-if="['number', 'money'].includes(c.kind)" v-model="c.unit" :disabled="c.gone" placeholder="단위(원 · 개)" aria-label="단위" /><span v-else />
        <span class="ks"><label class="ck"><input v-model="c.required" type="checkbox" :disabled="c.gone" />꼭 채움</label><label class="ck"><input v-model="c.sensitive" type="checkbox" :disabled="c.gone" />민감</label>
          <button class="lk" :aria-label="c.gone ? '지우지 않기' : '열 지우기'" @click="c.id ? (c.gone = !c.gone) : cols.splice(i, 1)">{{ c.gone ? '되살리기' : '지우기' }}</button></span></div>
      <button class="b sm press" data-testid="data-col-add" @click="more">＋ 열 더하기</button>
      <p class="note">「민감」으로 표시한 열은 그 건에 함께한 사람과 관리하는 사람만 봐요. 다른 테이블의 행을 고르는 열은 「다른 테이블의 행」으로 만들어요.</p>
      <p v-if="err" class="say bad" role="alert" data-no-i18n>{{ err }}</p>
      <div class="row"><button class="b main press" :disabled="busy || !ops.length || !t.label.trim()" data-testid="data-table-see-plan" @click="see()">{{ busy ? '살펴보는 중…' : '바뀔 모습 보기' }}</button><button class="b press" @click="emit('close')">취소</button><span style="flex:1" /><button v-if="table" class="b bad press" data-testid="data-table-drop" @click="see([{ op: 'drop_table', table: table.id }])">테이블 지우기</button></div>
    </template>
  </div></div>
</template>
<style scoped>.g { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 220px), 1fr)); gap: 10px; } .cl { display: grid; grid-template-columns: 1.2fr 1fr 1.2fr auto; gap: 8px; align-items: center; padding: 6px 0; } .cl.gone { opacity: .55; text-decoration: line-through; } .ks { display: flex; gap: 12px; align-items: center; } .ks .ck { font-size: 13px; gap: 5px; white-space: nowrap; } @media (max-width: 760px) { .cl { grid-template-columns: 1fr 1fr; border-top: 1px solid var(--hairline); padding: 10px 0; } .ks { grid-column: 1 / -1; } }</style>
