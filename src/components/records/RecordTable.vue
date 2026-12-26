<script setup>
// 기록: 업무 대상 한 종류의 표. PC 는 표, 휴대폰은 카드. 누르면 한 줄을 펼쳐 고치고(그 건의 사람만), 어디서 온 값인지 이력을 본다.
// 고침은 서버가 이벤트로 받는다: 내가 본 뒤 바뀐 칸은 덮지 않고 「확인할 것」으로 간다.
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { narrow } from '../../viewport.js'
import { call, shown, when, fileUrl } from './recordsApi.js'

const props = defineProps({ rec: { type: Object, required: true }, tick: { type: Number, default: 0 } })
const emit = defineEmits(['changed', 'sheet'])
const type = ref(props.rec.objects[0]?.type)
const object = computed(() => props.rec.objects.find((o) => o.type === type.value) || props.rec.objects[0])
const data = ref(null), err = ref(''), note = ref('')
const search = ref(''), page = ref(0)
let asked = 0
async function load() {
  const n = ++asked
  try {
    const p = new URLSearchParams({ type: object.value.type, page: String(page.value), ...(search.value.trim() ? { search: search.value.trim() } : {}) })
    const r = await call(`/records/${props.rec.id}/rows?${p}`)
    if (n === asked) { data.value = r; err.value = '' }
  } catch (e) { if (n === asked) err.value = e.message }
}
watch(type, () => { page.value = 0; search.value = ''; data.value = null; load() }, { immediate: true })
watch(() => [props.tick, page.value], () => load())
let typing = null
watch(search, () => { clearTimeout(typing); typing = setTimeout(() => { page.value = 0; load() }, 300) })
onBeforeUnmount(() => clearTimeout(typing))
const titleOf = (r) => shown(object.value.fields.find((f) => f.key === object.value.title), r.vals[object.value.title]) || '(이름 없음)'
const hidden = (r, f) => f.sensitive && !(f.key in r.vals)
// the title first, then the short fields: a table with every long text in it is read by nobody
const columns = computed(() => { const o = object.value; const t = o.fields.find((f) => f.key === o.title); return [t, ...o.fields.filter((f) => f !== t && f.type !== 'longtext')].filter(Boolean).slice(0, 7) })
const pages = computed(() => Math.ceil((data.value?.found || 0) / (data.value?.size || 100)))

// ---------- one row ----------
const open = ref(null), draft = ref({}), past = ref(null), busy = ref(false), adding = ref(false), erasing = ref(false), eraseAll = ref(true), pick = ref([])
async function show(r) {
  open.value = r; adding.value = false; erasing.value = false; note.value = ''; past.value = null; err.value = ''
  draft.value = Object.fromEntries(object.value.fields.filter((f) => f.type !== 'file').map((f) => [f.key, r.vals[f.key] ?? '']))
  past.value = await call(`/records/${props.rec.id}/rows/${r._id}/history`).catch(() => [])
}
function add() { open.value = { _id: null, _edit: true, vals: {}, cases: [] }; adding.value = true; erasing.value = false; past.value = []; note.value = ''; err.value = ''; draft.value = Object.fromEntries(object.value.fields.filter((f) => f.type !== 'file').map((f) => [f.key, f.type === 'checkbox' ? false : ''])) }
const close = () => { open.value = null; adding.value = false }
const sent = (f, v) => (f.type === 'number' ? (v === '' ? '' : Number(String(v).replace(/,/g, '')) || v) : v)
async function save() {
  busy.value = true; err.value = ''
  try {
    const f = object.value.fields.filter((x) => x.type !== 'file' && !hidden(open.value, x) || adding.value && x.type !== 'file')
    const vals = Object.fromEntries(f.filter((x) => adding.value || String(draft.value[x.key] ?? '') !== String(open.value.vals[x.key] ?? '')).map((x) => [x.key, sent(x, draft.value[x.key])]))
    if (adding.value) await call(`/records/${props.rec.id}/rows`, { method: 'POST', body: { type: object.value.type, vals } })
    else if (Object.keys(vals).length) {
      const r = await call(`/records/${props.rec.id}/rows/${open.value._id}`, { method: 'PUT', body: { vals, seq: open.value._seq } })
      note.value = r.waiting ? `${r.applied}칸을 고쳤어요. ${r.waiting}칸은 그사이 다른 값이 들어와 「확인할 것」에 두었어요.` : '고쳤어요.'
    }
    close(); await load(); emit('changed')
  } catch (e) { err.value = e.message } finally { busy.value = false }
}
async function remove() {
  busy.value = true; err.value = ''
  try { await call(`/records/${props.rec.id}/rows/${open.value._id}`, { method: 'DELETE' }); note.value = '기록에서 뺐어요. 이력은 남아 있어요.'; close(); await load(); emit('changed') } catch (e) { err.value = e.message } finally { busy.value = false }
}
async function erase() {
  busy.value = true; err.value = ''
  try {
    const r = await call(`/records/${props.rec.id}/rows/${open.value._id}/erase`, { method: 'POST', body: eraseAll.value ? {} : { fields: pick.value } })
    note.value = r.copies ? '값을 지웠어요. 언제 무엇을 지웠는지만 남아요.' : '값을 지웠지만, 예전에 엑셀로 연 사본을 다 지우지 못했어요. 잠시 뒤 한 번 더 지워 주세요.'; close(); await load(); emit('changed')
  } catch (e) { err.value = e.message } finally { busy.value = false }
}
const KIND = { step: '단계가 끝남', edit: '고침', add: '새로 적음', remove: '뺌', conflict: '확인할 것으로 감', resolve: '고른 값', merge: '합침', differ: '다른 대상이라고 함', erase: '값을 지움', restore: '되살림', dismiss: '지금 값을 그대로 둠' }
const lineOf = (e) => (e.kind === 'step' ? `「${e.step || ''}」 단계` : KIND[e.kind] || e.kind)
</script>

<template>
  <div class="rt" data-testid="record-table">
    <div class="bar">
      <div v-if="rec.objects.length > 1" class="seg" role="tablist" aria-label="업무 대상">
        <button v-for="o in rec.objects" :key="o.type" role="tab" class="press" :class="{ on: o.type === object.type }" :aria-selected="o.type === object.type" data-testid="record-object" @click="type = o.type"><span data-no-i18n>{{ `${o.icon} ${o.label}` }}</span></button>
      </div>
      <input v-model="search" class="q" type="search" placeholder="찾기" aria-label="기록 찾기" data-testid="record-search" />
      <span class="sp" />
      <button class="b sm press" data-testid="record-add" @click="add">＋ 적기</button>
      <button v-if="object.sheet" class="b sm press" data-testid="record-sheet" @click="emit('sheet', object)">엑셀로 열기</button>
    </div>
    <p v-if="note" class="ok" role="status" data-testid="record-note">{{ note }}</p>
    <p v-if="err && !open" class="bad">{{ err }}</p>
    <template v-if="data">
      <p class="sum">{{ search.trim() ? `${data.found}개를 찾았어요 (모두 ${data.total}개)` : `모두 ${data.total}개` }}<template v-if="!rec.can.all"> · <span>내가 함께한 건의 기록만 보여요</span></template></p>
      <div v-if="!data.rows.length" class="empty glass">
        <template v-if="data.total">찾는 말에 맞는 기록이 없어요.</template>
        <template v-else>아직 쌓인 기록이 없어요. 이 프로세스의 단계가 끝나면 적은 값이 여기에 저절로 쌓여요.</template>
      </div>
      <!-- PC: a table -->
      <div v-else-if="!narrow" class="tw">
        <table>
          <thead><tr><th v-for="f in columns" :key="f.key" :class="{ n: f.type === 'number' }"><span data-no-i18n>{{ f.label }}</span><span v-if="f.sensitive" class="lock" title="민감한 항목">🔒</span></th><th>어느 건</th></tr></thead>
          <tbody>
            <tr v-for="r in data.rows" :key="r._id" tabindex="0" data-testid="record-row" @click="show(r)" @keydown.enter="show(r)">
              <td v-for="(f, i) in columns" :key="f.key" :class="{ n: f.type === 'number', t: i === 0 }"><span v-if="hidden(r, f)" class="hid">비공개</span><span v-else data-no-i18n>{{ i === 0 ? titleOf(r) : shown(f, r.vals[f.key]) }}</span></td>
              <td class="cs"><span v-if="r.cases.length" data-no-i18n>{{ r.cases.at(-1).name }}</span><span v-if="r.caseCount > 1" class="more">{{ `${r.caseCount}건` }}</span><span v-if="!r.caseCount" class="more">직접 적음</span><span v-else-if="!r.cases.length">다른 사람의 건</span></td>
            </tr>
          </tbody>
        </table>
      </div>
      <!-- a phone: a card each -->
      <div v-else class="cards">
        <button v-for="r in data.rows" :key="r._id" class="card press" data-testid="record-row" @click="show(r)">
          <b data-no-i18n>{{ titleOf(r) }}</b>
          <span v-for="f in columns.slice(1).filter((x) => hidden(r, x) || shown(x, r.vals[x.key]))" :key="f.key" class="kv"><span class="k" data-no-i18n>{{ f.label }}</span><span v-if="hidden(r, f)" class="hid">비공개</span><span v-else class="v" data-no-i18n>{{ shown(f, r.vals[f.key]) }}</span></span>
          <span v-if="r.cases.length" class="kv"><span class="k">어느 건</span><span class="v" data-no-i18n>{{ r.cases.at(-1).name }}</span></span>
        </button>
      </div>
      <div v-if="pages > 1" class="pg"><button class="b sm press" :disabled="!page" @click="page--">이전</button><span>{{ `${page + 1} / ${pages}` }}</span><button class="b sm press" :disabled="page + 1 >= pages" @click="page++">다음</button></div>
    </template>

    <!-- one record -->
    <div v-if="open" class="veil" @click.self="close">
      <aside class="side" role="dialog" aria-label="기록 하나" data-testid="record-one">
        <header><h2 data-no-i18n>{{ adding ? `${object.icon} ${object.label}` : titleOf(open) }}</h2><button class="x press" aria-label="닫기" @click="close">✕</button></header>
        <p v-if="!open._edit" class="why">이 기록은 그 건에 함께한 사람과 기록 관리자만 고칠 수 있어요.</p>
        <label v-for="f in object.fields" :key="f.key" class="f" :data-field="f.key">
          <span class="k"><span data-no-i18n>{{ f.label }}</span><span v-if="f.sensitive" class="lock">🔒 민감</span></span>
          <span v-if="!adding && hidden(open, f)" class="hid">비공개</span>
          <template v-else-if="f.type === 'file'"><a v-if="fileUrl(open.vals[f.key])" :href="fileUrl(open.vals[f.key])" target="_blank" rel="noopener" data-no-i18n>{{ open.vals[f.key].name }}</a><span v-else-if="open.vals[f.key]?.name" data-no-i18n>{{ open.vals[f.key].name }}</span><span v-else class="none">단계에서 올린 파일이 여기에 보여요</span></template>
          <textarea v-else-if="f.type === 'longtext'" v-model="draft[f.key]" rows="3" :disabled="!open._edit" />
          <select v-else-if="f.type === 'choice' && (!draft[f.key] || f.choices.includes(draft[f.key]))" v-model="draft[f.key]" :disabled="!open._edit"><option value="">(비어 있음)</option><option v-for="c in f.choices" :key="c" :value="c" data-no-i18n>{{ c }}</option></select>
          <input v-else-if="f.type === 'checkbox'" v-model="draft[f.key]" type="checkbox" :disabled="!open._edit" />
          <input v-else v-model="draft[f.key]" :type="f.type === 'date' ? 'date' : 'text'" :inputmode="f.type === 'number' ? 'decimal' : undefined" :disabled="!open._edit" />
        </label>
        <p v-if="err" class="bad" role="alert">{{ err }}</p>
        <div v-if="open._edit" class="row">
          <button class="b main press" :disabled="busy" data-testid="record-save" @click="save">저장</button>
          <button v-if="!adding" class="b press" :disabled="busy" @click="remove">목록에서 빼기</button>
          <button v-if="!adding && rec.can.manage" class="b press" @click="erasing = !erasing; pick = []">값 지우기…</button>
        </div>
        <section v-if="erasing" class="er" data-testid="record-erase">
          <b>값을 완전히 지울까요?</b>
          <p>이 화면의 기록 · 표 · 엑셀과 쌓아 둔 이벤트에서 값을 지워요. 되돌릴 수 없어요. 언제 누가 지웠는지는 남아요.</p>
          <p><b>지워지지 않는 곳:</b> 그 단계의 업무 화면에 남은 원래 제출 내용, 지식에 있는 엑셀 파일의 예전 판, 이미 내려받은 파일. 필요하면 그곳에서 따로 지워 주세요.</p>
          <label class="ck"><input v-model="eraseAll" type="radio" :value="true" /><span>이 기록의 값 모두</span></label>
          <label class="ck"><input v-model="eraseAll" type="radio" :value="false" /><span>고른 항목만</span></label>
          <div v-if="!eraseAll" class="pk"><label v-for="f in object.fields" :key="f.key" class="ck"><input v-model="pick" type="checkbox" :value="f.key" /><span data-no-i18n>{{ f.label }}</span></label></div>
          <button class="b danger press" :disabled="busy || (!eraseAll && !pick.length)" data-testid="record-erase-go" @click="erase">지우기</button>
        </section>
        <section v-if="open.cases.length" class="ps"><h3>이어진 건</h3>
          <p v-for="c in open.cases" :key="c.id"><router-link v-if="c.inst" :to="`/routines/${encodeURIComponent(c.inst)}`" data-no-i18n>{{ c.name }}</router-link></p></section>
        <section v-if="past?.length" class="ps" data-testid="record-history"><h3>어떻게 이 값이 됐나</h3>
          <ol><li v-for="e in [...past].reverse()" :key="e.seq"><p class="h"><b>{{ lineOf(e) }}</b><small v-if="e.again">다시 읽음</small><span>{{ when(e.at) }}<template v-if="e.actor"> · <span data-no-i18n>{{ e.actor }}</span></template><template v-if="e.agent"> · <span>에이전트</span></template></span></p>
            <p v-for="(c, i) in e.changes" :key="i" class="c"><span data-no-i18n>{{ c.label }}</span> → <span data-no-i18n>{{ shown({ type: typeof c.value }, c.value) || '(비움)' }}</span></p>
            <p v-if="e.erased?.length" class="c">{{ `지운 항목: ${e.erased.join(', ')}` }}</p></li></ol></section>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.bar { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; margin-bottom: 8px; }
.seg { display: inline-flex; padding: 3px; border-radius: 19px; background: var(--field-bg); gap: 2px; max-width: 100%; overflow-x: auto; }
.seg button { height: 32px; padding: 0 14px; border-radius: 16px; font-size: 13.5px; color: var(--text-secondary); white-space: nowrap; flex: none; }
.seg button.on { background: var(--regular-solid-bg); color: var(--text-primary); }
.q { height: 36px; flex: 0 1 240px; min-width: 120px; border: 1px solid var(--hairline); border-radius: 18px; background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 13.5px; padding: 0 14px; }
.sp { flex: 1; }
.b { height: 38px; padding: 0 16px; border-radius: 19px; font-size: 14px; background: var(--button-bg); color: var(--text-primary); white-space: nowrap; }
.b.sm { height: 36px; padding: 0 14px; font-size: 13.5px; border-radius: 18px; }
.b.main { background: var(--ink); color: var(--ink-inverse); }
.b.danger { background: #c23030; color: #fff; }
.b:disabled { opacity: .5; }
.sum { margin: 0 2px 8px; font-size: 13px; color: var(--text-secondary); }
.empty { padding: 28px 20px; border-radius: 18px; font-size: 14.5px; line-height: 1.6; color: var(--text-secondary); text-align: center; }
.tw { overflow-x: auto; border: 1px solid var(--hairline); border-radius: 16px; background: var(--regular-solid-bg); }
table { width: 100%; border-collapse: collapse; font-size: 14px; }
th { text-align: left; font-weight: 500; font-size: 12.5px; color: var(--text-secondary); padding: 11px 14px; border-bottom: 1px solid var(--hairline); white-space: nowrap; }
td { padding: 11px 14px; border-bottom: 1px solid var(--hairline); max-width: 260px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
tbody tr { cursor: pointer; }
tbody tr:hover, tbody tr:focus-visible { background: var(--cell-bg); }
tbody tr:last-child td { border-bottom: 0; }
.n { text-align: right; font-variant-numeric: tabular-nums; }
.t { font-weight: 500; }
.cs { color: var(--text-secondary); font-size: 13px; }
.more { margin-left: 6px; font-size: 12px; padding: 1px 7px; border-radius: 8px; background: var(--field-bg); }
.lock { margin-left: 5px; font-size: 11px; color: var(--text-secondary); }
.hid { color: var(--text-secondary); font-size: 12.5px; font-style: italic; }
.cards { display: flex; flex-direction: column; gap: 8px; }
.card { text-align: left; border: 1px solid var(--hairline); border-radius: 16px; background: var(--regular-solid-bg); padding: 13px 14px; display: flex; flex-direction: column; gap: 5px; color: var(--text-primary); }
.card b { font-size: 15.5px; font-weight: 600; }
.kv { display: flex; gap: 10px; font-size: 13.5px; }
.kv .k { flex: 0 0 84px; color: var(--text-secondary); }
.kv .v { min-width: 0; overflow-wrap: anywhere; }
.pg { display: flex; gap: 12px; justify-content: center; align-items: center; margin-top: 12px; font-size: 13px; color: var(--text-secondary); }
.ok { margin: 0 0 8px; padding: 9px 14px; border-radius: 12px; font-size: 13.5px; background: color-mix(in srgb, #0F9D58 16%, var(--regular-solid-bg)); }
.bad { color: var(--color-error); font-size: 13.5px; }
.veil { position: fixed; inset: 0; z-index: 60; background: rgba(0 0 0 / .35); display: flex; justify-content: flex-end; }
.side { width: min(460px, 100%); height: 100%; overflow-y: auto; background: #fff; padding: 18px 20px calc(30px + env(safe-area-inset-bottom)); display: flex; flex-direction: column; gap: 12px; }
[data-theme="dark"] .side { background: #1d1d1f; color-scheme: dark; }
.side header { display: flex; align-items: center; gap: 8px; padding-top: env(safe-area-inset-top); }
h2 { margin: 0; flex: 1; font-size: 20px; font-weight: 600; overflow-wrap: anywhere; }
.x { width: 36px; height: 36px; border-radius: 18px; background: var(--button-bg); }
.f { display: flex; flex-direction: column; gap: 4px; font-size: 14px; }
.f .k { font-size: 12.5px; color: var(--text-secondary); }
.f input:not([type=checkbox]), .f select, .f textarea { border: 1px solid var(--hairline); border-radius: 12px; background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 15px; padding: 9px 12px; width: 100%; box-sizing: border-box; }
.f input[type=checkbox] { width: 20px; height: 20px; }
.f a, .ps a { color: var(--color-info); overflow-wrap: anywhere; }
.none, .why { margin: 0; font-size: 13px; color: var(--text-secondary); line-height: 1.5; }
.row { display: flex; gap: 8px; flex-wrap: wrap; }
.er { border: 1px solid #c23030; border-radius: 14px; padding: 12px 14px; font-size: 13.5px; line-height: 1.55; display: flex; flex-direction: column; gap: 8px; align-items: flex-start; }
.er p { margin: 0; }
.ck { display: inline-flex; gap: 7px; align-items: center; }
.pk { display: flex; gap: 6px 14px; flex-wrap: wrap; }
.ps { border-top: 1px solid var(--hairline); padding-top: 10px; }
h3 { margin: 0 0 6px; font-size: 13.5px; font-weight: 600; }
.ps p { margin: 0 0 4px; font-size: 13.5px; }
ol { list-style: none; margin: 0; padding: 0; }
li { padding: 8px 0; border-top: 1px solid var(--hairline); }
li:first-child { border-top: 0; }
.ps .h { display: flex; justify-content: space-between; gap: 10px; font-size: 13px; }
.ps .h b { font-weight: 500; }
.ps .h > span { color: var(--text-secondary); font-size: 12px; text-align: right; }
.ps .c { font-size: 12.5px; color: var(--text-secondary); margin: 2px 0 0; overflow-wrap: anywhere; }
@media (max-width: 640px) { .q { flex: 1 1 100%; } .bar .sp { display: none; } .bar .b { flex: 1; } }
</style>
