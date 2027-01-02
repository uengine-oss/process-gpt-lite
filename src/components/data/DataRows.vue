<script setup>
// 테이블 하나의 행: 찾기 · 차례 · 더하기 · 엑셀. 누르면 그 행의 화면으로 간다. 휴대폰은 카드
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { api } from '../../api.js'
import DataForm from './DataForm.vue'
import DataSheet from './DataSheet.vue'
import DataImport from './DataImport.vue'
import DataIssues from './DataIssues.vue'
import DataTaken from './DataTaken.vue'
import { call, q, shown, ours, linkTo, needFolk } from './dataApi.js'
const props = defineProps({ id: { type: String, required: true }, small: { type: Boolean, default: false }, info: { type: Object, default: null }, from: { type: Object, default: null } })
const emit = defineEmits(['edit', 'changed', 'gone', 'source'])
const route = useRoute(), router = useRouter(), d = ref(null), err = ref(''), search = ref(''), page = ref(0), sort = ref({ by: null, dir: 'asc' }), add = ref(false), sheet = ref(false), bring = ref(false), more = ref(false), busy = ref(false), n = ref(0), open = ref(false), out = ref(null)
// cases that wait for a column to be filled: how many and for what (server model() — waits), opened right here
const waits = computed(() => props.info?.waits || null), names = (a) => a.map((x) => `「${x}」`).join(' ')
const c = computed(() => (typeof route.query.c === 'string' ? route.query.c : null))
async function load() {
  const k = ++n.value; busy.value = true
  try { const r = await call(`/data/tables/${encodeURIComponent(props.id)}/rows${q({ c: c.value, search: search.value.trim(), page: page.value, sort: sort.value.by, dir: sort.value.by ? sort.value.dir : null, by: route.query.by, row: route.query.of })}`); if (k !== n.value) return; d.value = r; err.value = ''; out.value?.load(); if (r.columns.some((x) => x.kind === 'person')) needFolk() } catch (e) { if (k === n.value) { err.value = e.message; if (e.status === 404) d.value = null } } finally { if (k === n.value) busy.value = false }
}
onMounted(load)
// an empty table a process fills: looked at again every few seconds, so the first row shows by itself (a step just handed in takes a moment to
// come in); and whenever the person comes back to this window. Not while they are adding, searching or in the sheet
const quiet = () => !document.hidden && !busy.value && !add.value && !sheet.value && !bring.value && !search.value.trim()
const seen = () => { if (quiet()) load() }, tick = setInterval(() => { if (props.from && d.value && !d.value.rows.length && quiet()) load().then(() => { if (d.value?.rows.length) emit('changed') }) }, 4000)
document.addEventListener('visibilitychange', seen)
onBeforeUnmount(() => { clearInterval(tick); document.removeEventListener('visibilitychange', seen) })
let t = null
watch(() => waits.value?.n, () => { if (d.value && quiet()) load() }) // the band and the rows change together
watch(search, () => { clearTimeout(t); t = setTimeout(() => { page.value = 0; load() }, 220) })
watch(() => [props.id, route.query.c, route.query.by, route.query.of], () => { d.value = null; open.value = false; page.value = 0; sort.value = { by: null, dir: 'asc' }; load() })
const by = (x) => { sort.value = sort.value.by === x.id ? { by: x.id, dir: sort.value.dir === 'asc' ? 'desc' : 'asc' } : { by: x.id, dir: 'asc' }; page.value = 0; load() }
const go = (r) => r.id && router.push({ path: `/data/${encodeURIComponent(props.id)}/${encodeURIComponent(r.id)}`, query: c.value ? { c: c.value } : {} })
const title = (r) => { const x = d.value.columns.find((y) => y.id === d.value.table.title); return x ? shown(x, r.vals[x.id], d.value.refs) : '' }
const few = computed(() => (d.value?.columns || []).filter((x) => x.id !== d.value.table.title && x.kind !== 'longtext').slice(0, 5))
const pages = computed(() => Math.ceil((d.value?.total || 0) / (d.value?.size || 50)))
const num = (x) => ['number', 'money'].includes(x.kind)
async function save() { try { const r = await api(`/data/tables/${encodeURIComponent(props.id)}/sheet.xlsx${q({ c: c.value })}`, { raw: true }); if (!r.ok) throw new Error((await r.json()).error); const u = URL.createObjectURL(await r.blob()), a = document.createElement('a'); a.href = u; a.download = `${d.value.table.label}.xlsx`; a.click(); setTimeout(() => URL.revokeObjectURL(u), 5000) } catch (e) { err.value = e.message } more.value = false }
const done = () => { add.value = false; sheet.value = false; bring.value = false; load(); emit('changed') }
defineExpose({ load })
</script>
<template>
  <div v-if="d" data-testid="data-rows">
    <div class="head"><router-link class="back" to="/data" aria-label="회사 자료로">‹</router-link>
      <div class="tt"><h1 data-no-i18n>{{ d.table.label }}</h1><p class="sub"><span v-if="d.table.desc" data-no-i18n>{{ d.table.desc }} · </span><span>{{ `${d.total.toLocaleString('ko-KR')}건` }}</span><template v-if="d.table.outside"> · <span>바깥 자료 · 읽기만</span></template><template v-if="info?.main"> · <span>관리: </span><span data-no-i18n>{{ info.main.name }}</span></template></p></div>
      <button v-if="d.table.add" class="b main press" data-testid="data-row-add" @click="add = true">＋ 더하기</button>
      <button v-if="info?.main" class="b press" data-testid="data-rows-source" @click="emit('source', id)">자료가 온 곳</button>
      <div class="mm"><button class="b press" aria-haspopup="menu" :aria-expanded="more" data-testid="data-rows-more" @click="more = !more">엑셀 · 구조 ▾</button>
        <div v-if="more" class="mn" role="menu"><button v-if="!d.table.outside" role="menuitem" data-testid="data-sheet-open" @click="sheet = true; more = false">엑셀로 열어 고치기</button><button role="menuitem" data-testid="data-sheet-down" @click="save">엑셀로 내려받기</button><button v-if="d.table.manage" role="menuitem" data-testid="data-import" @click="bring = true; more = false">엑셀에서 가져오기</button><button v-if="d.table.manage" role="menuitem" data-testid="data-edit-table" @click="emit('edit'); more = false">테이블 고치기</button></div></div></div>
    <p v-if="err" class="say bad" role="alert" data-no-i18n>{{ err }}</p>
    <p v-if="d.table.logged === false" class="say warn">이 테이블은 누가 무엇을 바꿨는지 남기는 장치가 꺼져 있어요. 데이터베이스에서 직접 만들었거나 관리자가 끈 테이블이에요.</p>
    <div v-if="waits" class="say warn wt" data-testid="data-rows-waits"><span><b>{{ `${waits.n}건이 아직 들어오지 못했어요.` }}</b> <template v-if="waits.for.length"><span>기다리는 값:</span> <span data-no-i18n>{{ names(waits.for) }}</span></template></span><button class="b sm press" :aria-expanded="open" data-testid="data-rows-waits-open" @click="open = !open">{{ open ? '접기' : '열어서 채우기' }}</button></div>
    <DataIssues v-if="waits && open" :table="id" @changed="load(); emit('changed')" />
    <DataTaken v-if="d.table.manage && info?.main && !d.table.outside" ref="out" :at="`/data/tables/${encodeURIComponent(id)}`" id="row" @back="load(); emit('changed')" />
    <p v-if="route.query.of" class="say"><span data-no-i18n>{{ route.query.name }}</span><span>에 이어진 것만 보고 있어요.</span> <router-link class="lk" :to="linkTo({ id })">모두 보기</router-link></p>
    <input v-if="d.total > 6 || search" v-model="search" class="q" type="search" placeholder="찾기" aria-label="찾기" data-testid="data-search" />
    <div v-if="!d.rows.length" class="empty"><template v-if="search">찾는 것이 없어요.</template><template v-else><b>{{ waits ? '아직 들어온 행이 없어요' : '아직 아무것도 없어요' }}</b><span v-if="waits">위에서 비어 있는 값을 채우면 행이 바로 들어와요. 뒤의 단계가 채워도 저절로 들어와요.</span><span v-else-if="from?.idle" data-testid="data-rows-idle">{{ `끝난 단계가 ${from.done}개 있지만, 이 테이블에 들어온 값이 없어요.` }} <button class="lk" @click="emit('source', id)">자료가 온 곳 보기</button></span><span v-else-if="info?.main">「<span data-no-i18n>{{ info.main.name }}</span>」의 단계가 끝나면 저절로 쌓여요.</span><span v-else-if="d.table.add">더하거나 엑셀에서 가져와 주세요.</span></template></div>
    <div v-else-if="small" class="cards"><button v-for="r in d.rows" :key="r.id" class="card rc press" data-testid="data-row" @click="go(r)"><b data-no-i18n>{{ title(r) || '—' }}</b><span v-for="x in few" v-show="r.vals[x.id] !== null || r.hidden.includes(x.id)" :key="x.id"><i data-no-i18n>{{ x.label }}</i> <em v-if="r.hidden.includes(x.id)">가려짐</em><template v-else><span :data-no-i18n="ours(x, r.vals[x.id], d.refs) || null">{{ shown(x, r.vals[x.id], d.refs) }}</span></template></span></button></div>
    <div v-else class="scr card"><table><thead><tr><th v-for="x in d.columns" :key="x.id" :class="{ n: num(x) }" :aria-sort="sort.by === x.id ? (sort.dir === 'asc' ? 'ascending' : 'descending') : 'none'"><button @click="by(x)"><span data-no-i18n>{{ x.label }}</span>{{ sort.by === x.id ? (sort.dir === 'asc' ? ' ↑' : ' ↓') : '' }}</button></th></tr></thead>
      <tbody><tr v-for="r in d.rows" :key="r.id" data-testid="data-row" tabindex="0" @click="go(r)" @keydown.enter="go(r)"><td v-for="x in d.columns" :key="x.id" :class="{ n: num(x), t: x.id === d.table.title }"><em v-if="r.hidden.includes(x.id)">가려짐</em><span v-else :data-no-i18n="ours(x, r.vals[x.id], d.refs) || null">{{ shown(x, r.vals[x.id], d.refs) }}</span></td></tr></tbody></table></div>
    <div v-if="pages > 1" class="row pg"><button class="b sm press" :disabled="!page || busy" @click="page--; load()">이전</button><span data-no-i18n>{{ page + 1 }} / {{ pages }}</span><button class="b sm press" :disabled="page + 1 >= pages || busy" @click="page++; load()">다음</button></div>
    <DataForm v-if="add" :table="d.table" :columns="d.columns" @close="add = false" @done="done" />
    <DataSheet v-if="sheet" :table="d.table" @close="done" />
    <DataImport v-if="bring" :table="d.table" @close="bring = false" @done="done" />
  </div>
  <div v-else-if="err" class="empty"><b data-no-i18n>{{ err }}</b><router-link class="lk" to="/data">회사 자료로</router-link></div>
</template>
<style scoped>
.wt { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; } .wt > span { flex: 1 1 240px; min-width: 0; } .wt b { font-weight: 600; }
.q { max-width: 320px; margin-bottom: 12px; border-radius: 20px !important; }
.scr { padding: 4px 0 !important; overflow-x: auto; } table { border-collapse: collapse; width: 100%; font-size: 14px; } th { text-align: left; font-weight: 400; padding: 0; } th button { padding: 9px 14px; color: var(--text-secondary); font-size: 12.5px; white-space: nowrap; width: 100%; text-align: inherit; } td { padding: 10px 14px; border-top: 1px solid var(--hairline); max-width: 320px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; } .n { text-align: right; font-variant-numeric: tabular-nums; } .t { font-weight: 600; } tbody tr { cursor: pointer; } tbody tr:hover { background: var(--cell-bg); }
em { font-style: normal; color: var(--text-secondary); font-size: 12.5px; } .cards { display: grid; gap: 9px; } .rc { text-align: left; display: flex; flex-direction: column; gap: 3px; font-size: 13.5px; } .rc b { font-size: 15.5px; font-weight: 600; margin-bottom: 2px; } .rc i { font-style: normal; color: var(--text-secondary); margin-right: 5px; }
.pg { justify-content: center; font-size: 13.5px; } .mm { position: relative; } .mn { position: absolute; right: 0; top: 44px; z-index: 20; min-width: 200px; border: 1px solid var(--hairline); border-radius: 17px; background: var(--regular-solid-bg); padding: 6px; box-shadow: 0 8px 28px rgba(0,0,0,.16); } .mn button { display: block; width: 100%; text-align: left; padding: 10px 13px; border-radius: 12px; font-size: 14.5px; color: var(--text-primary); } .mn button:hover { background: var(--cell-bg); }
@media (max-width: 760px) { .mn { right: auto; left: 0; } }
</style>
