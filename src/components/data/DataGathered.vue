<script setup>
// 모아 보는 테이블 하나(change data-ask-anywhere, design D12): 건마다 한 행, 볼 때마다 원본에서. 값을 누르면 고치고, 건 이름을 누르면 그 건으로 간다. 휴대폰은 카드
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import DataCell from './DataCell.vue'
import DataTaken from './DataTaken.vue'
import { call, q, SEE, KIND, needFolk } from './dataApi.js'
const props = defineProps({ id: { type: String, required: true }, small: { type: Boolean, default: false } })
const emit = defineEmits(['changed'])
const router = useRouter(), d = ref(null), err = ref(''), gone = ref(false), search = ref(''), page = ref(0), busy = ref(false), cell = ref(null), menu = ref(false), box = ref(null), name = ref(''), see = ref('case'), look = ref(null), bad = ref('')
let n = 0, t = null
async function load() {
  const k = ++n; busy.value = true
  try { const r = await call(`/data/gathered/${encodeURIComponent(props.id)}${q({ page: page.value || null, search: search.value.trim() })}`); if (k !== n) return; d.value = r; err.value = ''; if (r.columns.some((c) => c.kind === 'person')) needFolk() } catch (e) {
    if (k !== n) return
    if (e.code === 'raised' && e.table) return router.replace(`/data/${encodeURIComponent(e.table)}`)
    err.value = e.message; if (e.status === 404 || e.status === 503) d.value = null
  } finally { if (k === n) busy.value = false }
}
onMounted(load)
watch(() => props.id, () => { d.value = null; page.value = 0; search.value = ''; load() })
watch(search, () => { clearTimeout(t); t = setTimeout(() => { page.value = 0; load() }, 220) })
// (what a step handed in meanwhile shows by itself when the person comes back to the window)
const seen = () => { if (!document.hidden && !cell.value && !box.value) load() }
document.addEventListener('visibilitychange', seen); onBeforeUnmount(() => { clearTimeout(t); document.removeEventListener('visibilitychange', seen) })
const pages = computed(() => Math.ceil((d.value?.total || 0) / (d.value?.size || 50))), num = (c) => ['number', 'money'].includes(c.kind)
const titled = computed(() => d.value?.columns.findIndex((c) => !c.from && !c.calc && c.kind === 'text') ?? -1)
const text = (c, x) => (x.text === null || x.text === undefined ? '' : c.kind === 'checkbox' ? (String(x.v) === 'true' ? '예' : '아니오') : num(c) ? `${String(x.text).replace(/\B(?=(\d{3})+(?!\d))(?<!\.\d*)/g, ',')}${c.unit ? ` ${c.unit}` : ''}` : String(x.text))
const press = (r, c) => (c.from || c.calc ? (cell.value = { row: r, column: c }) : router.push(r.url))
const done = async (r) => { if (!r?.stay) cell.value = null; await load(); emit('changed') }
function open(what) { menu.value = false; bad.value = ''; box.value = what; name.value = d.value.view.name; if (what === 'raise') { look.value = null; peek() } }
async function peek() { try { look.value = await call(`/data/gathered/${props.id}/raise-preview`, { method: 'POST', body: { see: see.value, name: name.value } }) } catch (e) { bad.value = e.message } }
async function act(fn) { busy.value = true; bad.value = ''; try { await fn() } catch (e) { bad.value = e.message } finally { busy.value = false } }
const rename = () => act(async () => { await call(`/data/gathered/${props.id}`, { method: 'PUT', body: { name: name.value } }); box.value = null; await load(); emit('changed') })
const away = () => act(async () => { await call(`/data/gathered/${props.id}`, { method: 'DELETE' }); box.value = null; gone.value = true; emit('changed') })
const bring = () => act(async () => { await call(`/data/gathered/${props.id}/restore`, { method: 'POST' }); gone.value = false; await load(); emit('changed') })
const raise = () => act(async () => { const r = await call(`/data/gathered/${props.id}/raise`, { method: 'POST', body: { see: see.value, name: name.value } }); emit('changed'); router.replace(`/data/${encodeURIComponent(r.table)}`) })
const names = (a) => a.map((x) => `「${x}」`).join(' ')
</script>
<template>
  <div v-if="gone" class="empty" role="status" data-testid="data-gathered-gone"><b>테이블을 치웠어요</b>30일 안에는 되살릴 수 있어요. 고친 값은 그대로 있어요.<br /><button class="b press" style="margin-top:12px" :disabled="busy" data-testid="data-gathered-bring" @click="bring">되살리기</button> <router-link class="b press" to="/data">회사 자료로</router-link><p v-if="bad" class="say bad" data-no-i18n>{{ bad }}</p></div>
  <div v-else-if="d" data-testid="data-gathered">
    <div class="head"><router-link class="back" to="/data" aria-label="회사 자료로">‹</router-link>
      <div class="tt"><h1 data-no-i18n>{{ d.view.name }}</h1><p class="sub"><span class="tag" data-testid="data-gathered-badge" data-no-i18n>{{ d.view.badge }}</span> <span>{{ `${d.total.toLocaleString('ko-KR')}건` }}</span><template v-if="d.view.process"> · <span data-no-i18n>{{ d.view.process }}</span></template></p></div>
      <div v-if="d.view.mine || d.view.manage" class="mm"><button class="b press" aria-haspopup="menu" :aria-expanded="menu" data-testid="data-gathered-more" @click="menu = !menu">테이블 메뉴 ▾</button>
        <div v-if="menu" class="mn" role="menu"><button v-if="d.view.manage" role="menuitem" data-testid="data-gathered-raise" @click="open('raise')">회사 테이블로 만들기</button><button v-if="d.view.mine" role="menuitem" data-testid="data-gathered-rename" @click="open('name')">이름 바꾸기</button><button v-if="d.view.mine" role="menuitem" data-testid="data-gathered-away" @click="open('away')">치우기</button></div></div></div>
    <p v-if="err" class="say bad" role="alert" data-no-i18n>{{ err }}</p>
    <DataTaken v-if="d.view.manage && d.taken" :key="`${id} ${d.taken}`" :at="`/data/gathered/${id}`" id="case" @back="done()" />
    <input v-if="d.total > 6 || search" v-model="search" class="q" type="search" placeholder="찾기" aria-label="찾기" data-testid="data-gathered-search" />
    <div v-if="!d.rows.length" class="empty"><template v-if="search">찾는 것이 없어요.</template><template v-else><b>볼 수 있는 건이 없어요</b>프로세스에 건이 생기면 바로 보여요.</template></div>
    <div v-else-if="small" class="cards"><section v-for="r in d.rows" :key="r.case" class="card rc" data-testid="data-gathered-row"><router-link :to="r.url" data-no-i18n>{{ r.name }}</router-link>
      <template v-for="(c, i) in d.columns" :key="c.id"><button v-if="i !== titled" class="cl press" :data-column="c.label" data-testid="data-gathered-cell" @click="press(r, c)"><i data-no-i18n>{{ c.label }}</i><span class="vl"><em v-if="r.cells[i].erased">지워진 값</em><em v-else-if="r.cells[i].bad">읽을 수 없는 값</em><span v-else data-no-i18n>{{ text(c, r.cells[i]) || '—' }}</span><small v-if="r.cells[i].step" class="two">단계가 적은 값과 달라요</small><small v-else-if="r.cells[i].fixed">고친 값</small></span></button></template></section></div>
    <div v-else class="scr card"><table><thead><tr><th v-for="c in d.columns" :key="c.id" :class="{ n: num(c) }"><span data-no-i18n>{{ c.label }}</span><small v-if="c.from?.step" data-no-i18n>{{ c.from.step }}</small></th></tr></thead>
      <tbody><tr v-for="r in d.rows" :key="r.case" data-testid="data-gathered-row"><td v-for="(c, i) in d.columns" :key="c.id" :class="{ n: num(c) }"><router-link v-if="i === titled" :to="r.url" class="t" data-no-i18n>{{ text(c, r.cells[i]) || r.name }}</router-link>
        <button v-else class="ce" :data-column="c.label" data-testid="data-gathered-cell" :aria-label="`${c.label} ${text(c, r.cells[i]) || '비어 있음'}`" @click="press(r, c)"><em v-if="r.cells[i].erased">지워진 값</em><em v-else-if="r.cells[i].bad">읽을 수 없는 값</em><span v-else data-no-i18n>{{ text(c, r.cells[i]) || '—' }}</span><small v-if="r.cells[i].step" class="two">단계가 적은 값: <span data-no-i18n>{{ r.cells[i].step.text ?? '—' }}</span></small><small v-else-if="r.cells[i].fixed">고친 값</small></button></td></tr></tbody></table></div>
    <div v-if="pages > 1" class="row pg"><button class="b sm press" :disabled="!page || busy" @click="page--; load()">이전</button><span data-no-i18n>{{ page + 1 }} / {{ pages }}</span><button class="b sm press" :disabled="page + 1 >= pages || busy" data-testid="data-gathered-next" @click="page++; load()">다음</button></div>
    <p class="note ex"><span data-no-i18n>{{ d.view.explain }}</span> 내가 볼 수 있는 건만 보여요.</p>
    <DataCell v-if="cell" :key="`${cell.row.case} ${cell.column.id}`" :view="d.view" :row="cell.row" :column="cell.column" @close="cell = null" @done="done" />
    <div v-if="box" class="sheet" @click.self="box = null"><div class="box" role="dialog" :aria-label="box === 'raise' ? '회사 테이블로 만들기' : box === 'name' ? '이름 바꾸기' : '치우기'"><header><b>{{ box === 'raise' ? '회사 테이블로 만들기' : box === 'name' ? '이름 바꾸기' : '이 테이블을 치울까요?' }}</b><button class="x press" aria-label="닫기" @click="box = null">✕</button></header>
      <template v-if="box === 'raise'"><p class="note">값을 회사 테이블에 넣어 두고, 단계가 끝날 때마다 행을 채워요. 고친 값과 지운 값도 그대로 옮겨요. 「바뀐 기록」에서 되돌릴 수 있어요.</p>
        <label class="fld"><b>테이블 이름</b><input v-model="name" maxlength="60" @change="peek" /></label><label class="fld" style="margin-top:8px"><b>누가 보나</b><select v-model="see" data-testid="data-raise-see" @change="peek"><option v-for="k in ['team', 'case', 'managers']" :key="k" :value="k">{{ SEE[k] }}</option></select></label>
        <template v-if="look"><p class="note" style="margin-top:12px" data-testid="data-raise-rows">{{ `지금 있는 ${look.rows}건으로 행을 만들어요.` }}<template v-if="look.taken"> {{ `사람이 뺀 ${look.taken}건은 넣지 않아요.` }}</template></p><ul class="rs"><li v-for="c in look.columns" :key="c.label"><b data-no-i18n>{{ c.label }}</b><span>{{ KIND[c.kind] }}</span><small v-if="c.from" data-no-i18n>{{ c.from }}</small></li></ul><p v-if="look.left.length" class="say warn" data-testid="data-raise-left">계산으로 채워지는 열은 옮겨지지 않아요: <span data-no-i18n>{{ names(look.left) }}</span></p></template><p v-else-if="!bad" class="note">살펴보는 중…</p></template>
      <label v-else-if="box === 'name'" class="fld"><b>테이블 이름</b><input v-model="name" maxlength="60" data-testid="data-gathered-name" /></label>
      <p v-else class="note">다른 사람의 목록에서도 빠져요. 30일 안에는 되살릴 수 있고, 고친 값은 건에 그대로 남아요.</p>
      <p v-if="bad" class="say bad" role="alert" data-no-i18n>{{ bad }}</p>
      <div class="row"><button v-if="box === 'raise'" class="b main press" :disabled="busy || !look || !name.trim()" data-testid="data-raise-go" @click="raise">{{ busy ? '만드는 중…' : '만들기' }}</button><button v-else-if="box === 'name'" class="b main press" :disabled="busy || !name.trim()" data-testid="data-gathered-name-go" @click="rename">저장</button><button v-else class="b main press" :disabled="busy" data-testid="data-gathered-away-go" @click="away">치우기</button><button class="b press" @click="box = null">그만두기</button></div></div></div>
  </div>
  <div v-else-if="err" class="empty" data-testid="data-gathered-error"><b data-no-i18n>{{ err }}</b><button class="b press" @click="load">다시 열기</button> <router-link class="lk" to="/data">회사 자료로</router-link></div>
</template>
<style scoped>
.q { max-width: 320px; margin-bottom: 12px; border-radius: 20px !important; } .scr { padding: 4px 0 !important; overflow-x: auto; } table { border-collapse: collapse; width: 100%; font-size: 14px; } th { text-align: left; font-weight: 400; padding: 9px 14px; color: var(--text-secondary); font-size: 12.5px; white-space: nowrap; vertical-align: top; } th small { display: block; font-size: 11.5px; } td { padding: 0; border-top: 1px solid var(--hairline); max-width: 320px; vertical-align: top; } .n { text-align: right; font-variant-numeric: tabular-nums; }
.ce { display: block; width: 100%; min-height: 40px; padding: 9px 14px; text-align: inherit; color: inherit; font-size: 14px; } .ce > span, .t { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; display: block; } .ce:hover { background: var(--cell-bg); } .t { padding: 10px 14px; font-weight: 600; color: var(--text-primary); } td small, .vl small { display: block; font-size: 12px; color: var(--text-secondary); } td .two, .vl .two { color: var(--text-primary); background: var(--warn); border-radius: 6px; padding: 1px 6px; display: inline-block; } em { font-style: normal; color: var(--text-secondary); font-size: 12.5px; }
.cards { display: grid; gap: 9px; } .rc { display: flex; flex-direction: column; } .rc > a { font-size: 15.5px; font-weight: 600; color: var(--text-primary); padding: 4px 0 8px; overflow-wrap: anywhere; } .cl { display: grid; grid-template-columns: 34% 1fr; gap: 8px; min-height: 40px; align-items: center; text-align: left; font-size: 14px; border-top: 1px solid var(--hairline); color: var(--text-primary); } .cl i { font-style: normal; color: var(--text-secondary); font-size: 13px; } .vl { min-width: 0; overflow-wrap: anywhere; padding: 6px 0; }
.pg { justify-content: center; font-size: 13.5px; } .ex { margin-top: 12px; } .mm { position: relative; } .mn { position: absolute; right: 0; top: 44px; z-index: 20; min-width: 200px; border: 1px solid var(--hairline); border-radius: 17px; background: var(--solid); padding: 6px; box-shadow: 0 8px 28px rgba(0,0,0,.16); } .mn button { display: block; width: 100%; text-align: left; padding: 10px 13px; border-radius: 12px; font-size: 14.5px; color: var(--text-primary); } .mn button:hover { background: var(--cell-bg); }
.rs { list-style: none; margin: 0 0 10px; padding: 0; font-size: 14px; } .rs li { display: flex; gap: 10px; padding: 6px 0; border-top: 1px solid var(--hairline); } .rs b { flex: 1; font-weight: 500; overflow-wrap: anywhere; } .rs span, .rs small { color: var(--text-secondary); font-size: 12.5px; }
@media (max-width: 760px) { .mn { right: auto; left: 0; } .rc > a { display: flex; align-items: center; min-height: 40px; } }
</style>
