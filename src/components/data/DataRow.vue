<script setup>
// 행 하나: 값 · 이 행을 가리키는 자료(고객 하나에 인시던트 · 영업 리드가 함께) · 지나온 일. 고치기 · 지우기 · 값 지우기
import { ref, watch, computed, onMounted } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import DataForm from './DataForm.vue'
import { call, q, shown, ours, when, fileUrl, needFolk } from './dataApi.js'
const props = defineProps({ id: { type: String, required: true }, row: { type: String, required: true } })
const emit = defineEmits(['changed'])
const route = useRoute(), router = useRouter(), d = ref(null), kids = ref({}), hist = ref(null), err = ref(''), edit = ref(false), ask = ref(null), said = ref(null)
const c = computed(() => (typeof route.query.c === 'string' ? route.query.c : null)), base = computed(() => `/data/tables/${encodeURIComponent(props.id)}/rows/${encodeURIComponent(props.row)}`)
const title = computed(() => { const x = d.value?.columns.find((y) => y.id === d.value.table.title); return x ? shown(x, d.value.row.vals[x.id], d.value.refs) : '' })
async function load() {
  err.value = ''; hist.value = null
  try { d.value = await call(base.value + q({ c: c.value })); needFolk(); kids.value = {}
    for (const k of d.value.children.filter((x) => x.n)) call(`/data/tables/${encodeURIComponent(k.table)}/rows${q({ by: k.column, row: props.row })}`).then((r) => { kids.value = { ...kids.value, [`${k.table} ${k.column}`]: r } }).catch(() => {}) } catch (e) { d.value = null; err.value = e.message }
}
onMounted(load); watch(() => [props.id, props.row], load)
async function past() { if (hist.value) { hist.value = null; return } try { hist.value = (await call(`${base.value}/history`)).list } catch (e) { err.value = e.message } }
const VIA = { hand: '직접 고침', step: '단계가 적음', sheet: '엑셀에서 고침', import: '엑셀에서 가져옴', change: '테이블을 바꾸며', restore: '되돌리며', merge: '하나로 합치며', erase: '값을 지움', direct: '데이터베이스에서 직접' }, OP = { I: '처음 생김', U: '바뀜', D: '지워짐', T: '모두 비워짐' }
const cell = (x, v) => (v === null || v === undefined || v === '' ? '—' : ['ref', 'person'].includes(x.kind) ? shown({ ...x, id: x.column }, v, d.value.refs) : typeof v === 'object' ? v.name || '' : shown(d.value.columns.find((y) => y.id === x.column) || x, v))
async function go() {
  try {
    if (ask.value === 'del') { await call(base.value, { method: 'DELETE' }); emit('changed'); router.replace(`/data/${encodeURIComponent(props.id)}`) } else { said.value = await call(`${base.value}/erase`, { method: 'POST', body: {} }); await load() }
  } catch (e) { err.value = e.message } finally { ask.value = null }
}
const kidTitle = (r, x) => { const y = r.columns.find((z) => z.id === r.table.title); return y ? shown(y, x.vals[y.id], r.refs) : '' }
// (an amount says its currency beside it, not as a thing of its own)
const kidMore = (r, k, x) => { const cur = new Set(r.columns.map((y) => y.currency_by).filter(Boolean)), has = (y) => x.vals[y.id] !== null && x.vals[y.id] !== undefined
  return r.columns.filter((y) => y.id !== r.table.title && y.id !== k.column && !cur.has(y.id) && !cur.has(y.name) && !['longtext', 'other', 'file'].includes(y.kind) && has(y)).slice(0, 4).map((y) => { const c = y.currency_by && r.columns.find((z) => z.id === y.currency_by || z.name === y.currency_by); return shown(y, x.vals[y.id], r.refs) + (c && has(c) ? ` ${shown(c, x.vals[c.id], r.refs)}` : '') }).join(' · ') }
</script>
<template>
  <div v-if="d" data-testid="data-one">
    <div class="head"><router-link class="back" :to="{ path: `/data/${encodeURIComponent(id)}`, query: c ? { c } : {} }" aria-label="목록으로">‹</router-link><div class="tt"><p class="sub"><router-link :to="{ path: `/data/${encodeURIComponent(id)}`, query: c ? { c } : {} }" data-no-i18n>{{ d.table.label }}</router-link></p><h1 data-no-i18n>{{ title || '—' }}</h1></div><button v-if="d.edit" class="b main press" data-testid="data-row-edit" @click="edit = true">고치기</button></div>
    <p v-if="err" class="say bad" role="alert" data-no-i18n>{{ err }}</p>
    <div v-if="said" class="say" role="status"><b>{{ `${said.erased.join(' · ')}의 값을 지웠어요.` }}</b> <span>이력과 남겨 둔 예전 모습에서도 지웠어요. 다음 위치에 있는 값은 따로 지워야 해요.</span><ul><li v-for="x in said.left" :key="x" data-no-i18n>{{ x }}</li></ul></div>
    <div class="two"><section class="card"><dl><template v-for="x in d.columns" :key="x.id"><dt data-no-i18n>{{ x.label }}</dt><dd><em v-if="d.row.hidden.includes(x.id)">가려짐 — 그 건에 함께한 사람과 관리하는 사람만 봐요</em><router-link v-else-if="x.kind === 'ref' && d.row.vals[x.id] && d.refs[x.id]?.names[d.row.vals[x.id]]" class="lk" :to="`/data/${encodeURIComponent(x.ref)}/${d.row.vals[x.id]}`" data-no-i18n>{{ shown(x, d.row.vals[x.id], d.refs) }}</router-link><a v-else-if="x.kind === 'file' && fileUrl(d.row.vals[x.id])" class="lk" :href="fileUrl(d.row.vals[x.id])" target="_blank" rel="noopener" data-no-i18n>{{ d.row.vals[x.id].name }}</a><span v-else :data-no-i18n="ours(x, d.row.vals[x.id], d.refs) || null">{{ shown(x, d.row.vals[x.id], d.refs) || '—' }}</span></dd></template></dl></section>
      <div class="kids"><section v-for="k in d.children" :key="k.table + k.column" class="card" data-testid="data-child"><h3><span data-no-i18n>{{ k.label }}</span> <small>{{ `${k.n}건` }}</small></h3>
        <p v-if="!k.n" class="note">아직 이어진 것이 없어요.</p>
        <template v-if="kids[`${k.table} ${k.column}`]"><router-link v-for="x in kids[`${k.table} ${k.column}`].rows.slice(0, 5)" :key="x.id" class="k" :to="`/data/${encodeURIComponent(k.table)}/${x.id}`"><b data-no-i18n>{{ kidTitle(kids[`${k.table} ${k.column}`], x) || '—' }}</b><small data-no-i18n>{{ kidMore(kids[`${k.table} ${k.column}`], k, x) }}</small></router-link></template>
        <router-link v-if="k.n > 5" class="lk" :to="{ path: `/data/${encodeURIComponent(k.table)}`, query: { by: k.column, of: row, name: title } }">{{ `${k.n}건 모두 보기` }}</router-link></section></div></div>
    <div class="row"><button v-if="!d.table.outside" class="b press" data-testid="data-history" @click="past">{{ hist ? '지나온 일 닫기' : '지나온 일' }}</button><template v-if="d.table.manage"><button v-if="d.columns.some((x) => x.sensitive)" class="b press" data-testid="data-erase" @click="ask = 'erase'">민감한 값 지우기</button><button class="b bad press" data-testid="data-delete" @click="ask = 'del'">이 행 지우기</button></template></div>
    <ol v-if="hist" class="hs card" data-testid="data-history-list"><li v-for="h in hist" :key="h.seq"><p><b>{{ OP[h.op] }}</b> <span>{{ VIA[h.via] }}</span><template v-if="h.step"> · <span data-no-i18n>{{ h.step }}</span></template><template v-if="h.who"> · <span data-no-i18n>{{ h.who }}</span></template><template v-if="h.login"> · <span data-no-i18n>{{ h.login }}</span></template> <time data-no-i18n>{{ when(h.at) }}</time></p>
      <p v-if="h.erased" class="note">값은 지워졌고 있었다는 사실만 남아 있어요.</p><ul v-else><li v-for="(x, i) in h.cells" :key="i"><span data-no-i18n>{{ x.label }}</span>: <em v-if="x.hidden">가려짐</em><span v-else data-no-i18n><template v-if="h.op === 'U'">{{ cell(x, x.from) }} → </template>{{ cell(x, h.op === 'D' ? x.from : x.to) }}</span></li></ul></li></ol>
    <DataForm v-if="edit" :table="d.table" :columns="d.columns" :row="d.row" :refs="d.refs" @close="edit = false" @done="edit = false; load(); emit('changed')" />
    <div v-if="ask" class="sheet" @click.self="ask = null"><div class="box" role="alertdialog"><header><b>{{ ask === 'del' ? '이 행을 지울까요?' : '민감한 값을 지울까요?' }}</b></header><p class="note">{{ ask === 'del' ? '지웠다는 사실과 지우기 전 값은 이력에 남아요. 이 행을 가리키는 자료가 있으면 지워지지 않아요.' : '연락처처럼 민감한 열의 값을 이 행 · 이력 · 남겨 둔 예전 모습에서 모두 지워요. 되돌릴 수 없어요.' }}</p><div class="row"><button class="b main press" data-testid="data-ask-yes" @click="go">지우기</button><button class="b press" @click="ask = null">그만두기</button></div></div></div>
  </div>
  <div v-else-if="err" class="empty"><b data-no-i18n>{{ err }}</b><router-link class="lk" to="/data">회사 자료로</router-link></div>
</template>
<style scoped>
.two { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 14px; align-items: start; } .kids { display: grid; gap: 12px; } @media (max-width: 860px) { .two { grid-template-columns: minmax(0, 1fr); } }
dl { display: grid; grid-template-columns: minmax(80px, 30%) 1fr; margin: 0; font-size: 14.5px; } dt, dd { padding: 9px 0; margin: 0; border-top: 1px solid var(--hairline); overflow-wrap: anywhere; line-height: 1.5; white-space: pre-wrap; } dt { color: var(--text-secondary); font-size: 13.5px; padding-right: 10px; } dt:first-of-type, dt:first-of-type + dd { border-top: 0; } em { font-style: normal; color: var(--text-secondary); font-size: 13px; }
h3 { margin: 0 0 4px; font-size: 15.5px; font-weight: 600; } h3 small { font-weight: 400; color: var(--text-secondary); } .k { display: block; padding: 8px 0; border-top: 1px solid var(--hairline); color: var(--text-primary); text-decoration: none; } .k b { display: block; font-weight: 500; font-size: 14.5px; } .k small { color: var(--text-secondary); font-size: 13px; } .sub a { color: inherit; }
.hs { list-style: none; margin: 0; font-size: 13.5px; } .hs > li { padding: 9px 0; border-top: 1px solid var(--hairline); } .hs > li:first-child { border-top: 0; } .hs p { margin: 0; } .hs b { font-weight: 600; } time { color: var(--text-secondary); margin-left: 6px; } .hs ul { margin: 3px 0 0; padding-left: 16px; color: var(--text-secondary); line-height: 1.55; overflow-wrap: anywhere; }
</style>
