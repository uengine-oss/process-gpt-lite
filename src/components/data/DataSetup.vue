<script setup>
// 프로세스의 자료를 쌓기 시작하기 · 이음 고치기: 고르기 → 제안된 테이블과 이음을 확인 → 켜기. 확인하기 전에는 아무것도 만들지 않는다.
// 이미 쌓는 프로세스는 다시 제안받지 않고 그 이음을 연다: 칸을 다른 열로 옮기거나, 있는 테이블에 새 열을 더한다(change start-fills-first-step).
import { ref, computed, onMounted, onBeforeUnmount } from 'vue'
import { call, KIND } from './dataApi.js'
const props = defineProps({ process: { type: String, default: null } })
const emit = defineEmits(['close', 'done'])
const cands = ref(null), find = ref(''), p = ref(null), err = ref(''), busy = ref(''), back = ref(true), more = ref(false)
async function openKept(id) { const b = await call(`/data/processes/${id}`); p.value = { ...b, ops: [], owns: b.owns, asks: [], queries: [], was: true } }
const first = async () => { err.value = ''; again.value = null; try { if (props.process) await openKept(props.process); else cands.value = await call('/data/processes/candidates') } catch (e) { err.value = e.message; again.value = first } }
onMounted(first)
// what is being waited for, and for how long: a proposal asks a model and may take most of a minute
const again = ref(null), took = ref(0)
let clock = null, turn = 0
const stop = () => { clearInterval(clock); turn++; busy.value = '' }
onBeforeUnmount(stop)
const found = computed(() => (cands.value || []).filter((c) => !find.value.trim() || c.name.toLowerCase().includes(find.value.trim().toLowerCase())))
const fresh = computed(() => found.value.filter((c) => !c.on)), kept = computed(() => found.value.filter((c) => c.on))
async function pick(c) {
  const mine = ++turn, t0 = Date.now()
  busy.value = c.on ? 'open' : 'ask'; err.value = ''; again.value = null; took.value = 0; clearInterval(clock); clock = setInterval(() => { took.value = Math.floor((Date.now() - t0) / 1000) }, 1000)
  try {
    if (c.on) await openKept(c.on)
    else { const r = await call('/data/processes/propose', { method: 'POST', body: { kind: c.kind, key: c.key } }), m = await call('/data').catch(() => null); if (mine === turn) p.value = { ...r, from: c, all: (m?.places || []).filter((x) => x.kind !== 'outside').flatMap((x) => x.tables) } }
  } catch (e) { if (mine === turn) { err.value = e.message; again.value = () => pick(c) } } finally { if (mine === turn) { clearInterval(clock); busy.value = '' } }
}
const made = computed(() => (p.value?.ops || []).filter((o) => o.op === 'add_table'))
// every table a field can go into: the new ones, and the ones this process keeps already
const added = computed(() => (p.value?.ops || []).filter((o) => o.op === 'add_column'))
const tables = computed(() => [...made.value.map((o) => ({ id: o.id, label: o.label, columns: o.columns, fresh: true })), ...(p.value?.all || []).filter((t) => (p.value.owns || []).includes(t.id) && !made.value.some((o) => o.id === t.id)).map((t) => ({ ...t, there: true, columns: [...t.columns, ...added.value.filter((o) => o.table === t.id).map((o) => o.column)] }))])
const name = (id) => made.value.find((o) => o.id === id)?.label || (p.value?.all || []).find((t) => t.id === id)?.label || ''
const refOf = (c) => (typeof c.ref === 'object' ? c.ref?.table : c.ref)
const at = (s, f) => p.value.links.filter((l) => l.step === s.id && l.source === f.key)
const val = (s, f) => { const l = at(s, f)[0]; return l ? `${l.table} ${l.column}` : f.optional || p.value.ignored.some((x) => x.step === s.id && x.source === f.key) ? '-' : '' }
function put(s, f, v) {
  p.value.links = p.value.links.filter((l) => !(l.step === s.id && l.source === f.key)); p.value.ignored = p.value.ignored.filter((x) => !(x.step === s.id && x.source === f.key))
  if (p.value.was) { const on = new Set(p.value.links.map((l) => l.column)); p.value.ops = p.value.ops.filter((o) => o.op !== 'add_column' || on.has(o.column.id)) } // (a new column no field goes into is not made)
  if (v.startsWith('+ ')) { // a column of its own in a table that is there already
    const t = v.slice(2), all = tables.value.find((x) => x.id === t)?.columns.map((c) => c.label) || [], kind = f.type === 'multi' ? 'text' : f.type === 'ref' ? 'text' : f.type
    let label = f.name; for (let i = 2; all.includes(label); i++) label = `${f.name} ${i}`
    const column = { id: `c-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`, label, kind, ...(kind === 'choice' ? { choices: f.options } : {}), sensitive: ['text', 'longtext', 'email', 'phone', 'person', 'file'].includes(kind) }
    p.value.ops.push({ op: 'add_column', table: t, column }); p.value.links.push({ step: s.id, source: f.key, table: t, column: column.id })
  } else if (v === '-') p.value.ignored.push({ step: s.id, source: f.key }); else if (v) { const i = v.indexOf(' '); p.value.links.push({ step: s.id, source: f.key, table: v.slice(0, i), column: v.slice(i + 1) }) }
}
// 「고객」이라고 글로 적던 칸을 있는 고객 테이블에서 고르게 할까요?
function answer(a, yes) { const c = made.value.find((o) => o.id === a.table)?.columns.find((x) => x.id === a.column); if (c && yes) { c._was = c.kind; delete c.kind; delete c.choices; c.ref = a.to; c.sensitive = false } else if (c) { delete c.ref; c.kind = c._was || 'text' } a.said = yes ? 'yes' : 'no' }
const open = computed(() => (p.value?.asks || []).filter((a) => !a.said && !a.sure))
const loose = computed(() => (p.value?.steps || []).flatMap((s) => s.fields.filter((f) => !val(s, f)).map((f) => ({ s, f }))))
async function go() {
  busy.value = 'go'; err.value = ''
  const ops = JSON.parse(JSON.stringify(p.value.ops)); for (const o of ops) for (const c of o.columns || []) delete c._was
  try { const r = await call('/data/processes', { method: 'POST', body: { kind: p.value.kind, key: p.value.key, ops, links: p.value.links, tables: p.value.tables, owns: p.value.owns, ignored: p.value.ignored, queries: p.value.queries, backfill: back.value, version: p.value.version ?? null } }); emit('done', r) } catch (e) { err.value = e.message } finally { busy.value = '' }
}
async function state(s) { try { await call(`/data/processes/${p.value.id}/state`, { method: 'PUT', body: { state: s } }); p.value.state = s; emit('done', { id: p.value.id, stay: true }) } catch (e) { err.value = e.message } }
const HOW = { pack: '이 프로세스와 함께 온 설계예요.', model: '단계에서 적는 칸을 보고 제안한 설계예요.', plain: '단계의 칸을 그대로 옮긴 기본 설계예요. 필요하면 나중에 말로 고칠 수 있어요.' }
const list = (a) => (a || []).map((x) => `「${x}」`).join(' ')
</script>
<template>
  <div class="sheet" @click.self="emit('close')"><div class="box big" role="dialog" aria-label="프로세스의 자료 쌓기" data-testid="data-setup"><header><b><template v-if="p"><span data-no-i18n>{{ p.name }}</span></template><template v-else>어느 프로세스의 자료를 쌓을까요?</template></b><button class="x press" aria-label="닫기" @click="emit('close')">✕</button></header>
    <div v-if="err" class="say bad" role="alert"><span data-no-i18n>{{ err }}</span> <button v-if="again" class="lk" data-testid="data-setup-again" @click="again()">다시 하기</button></div>
    <div v-if="busy === 'ask'" class="empty" role="status" data-testid="data-setup-wait"><b>단계에서 적는 칸을 읽고 테이블을 제안하는 중…</b><span>{{ `${took}초 지났어요.` }}</span> <span>{{ took < 20 ? '보통 10~30초쯤 걸려요.' : '조금 오래 걸리고 있어요. 45초가 지나면 기본 설계를 보여 드려요.' }}</span><br /><button class="b press" style="margin-top:12px" @click="stop">그만두기</button></div>
    <template v-else-if="!p"><p class="note">단계가 끝날 때마다 적은 값이 회사 테이블에 저절로 쌓여요.</p><input v-if="(cands || []).length > 8" v-model="find" type="search" placeholder="프로세스 찾기" aria-label="프로세스 찾기" />
      <p v-if="cands && !cands.length" class="empty">켤 수 있는 프로세스가 없어요. 이미 모두 켰거나, 관리자 · 프로세스 담당자가 아니에요.</p><div class="cs"><button v-for="c in fresh" :key="c.kind + c.key" class="card press" data-testid="data-candidate" @click="pick(c)"><b data-no-i18n>{{ c.name }}</b></button></div>
      <template v-if="kept.length"><h2>이미 쌓는 중</h2><p class="note">고르면 어느 칸이 어디로 가는지 보고, 테이블에 새 열을 더할 수 있어요.</p><div class="cs"><button v-for="c in kept" :key="c.kind + c.key" class="card press" data-testid="data-candidate-on" @click="pick(c)"><b data-no-i18n>{{ c.name }}</b><small>이미 쌓는 중</small></button></div></template></template>
    <template v-else>
      <p v-if="p.short" class="say warn" data-testid="data-setup-short"><span>{{ p.short === 'late' ? 'AI 의 답을 받지 못해 기본 설계를 보여 드려요.' : 'AI 의 답을 쓸 수 없어 기본 설계를 보여 드려요.' }}</span> <button class="lk" data-testid="data-setup-again" @click="pick(p.from)">다시 제안받기</button></p>
      <p v-if="!p.was" class="note"><span>{{ HOW[p.source] }}</span> <span>아래에서 「이대로 쌓기」를 누르기 전에는 테이블을 만들지 않아요.</span></p>
      <div v-else><p v-if="p.change" class="say warn">프로세스의 단계나 칸이 바뀌었어요. 이음을 확인하고 저장해 주세요. 그때까지는 전에 확인한 대로 쌓여요.</p><p v-if="p.error" class="say warn" data-no-i18n>{{ p.error }}</p><p class="note">{{ `지금까지 단계 ${p.counts.sent}개의 값이 들어갔어요.` }}<template v-if="p.counts.held"> {{ `끝난 단계 ${p.counts.held}개는 꼭 채워야 하는 값이 없어 아직 행을 만들지 못했어요.` }}</template></p>
        <div v-if="p.use?.idle" class="say warn" data-testid="data-setup-idle"><b>이은 단계에서 들어온 값이 없어요.</b> <span v-if="p.use.passed.length">건이 지나간 단계 <span data-no-i18n>{{ list(p.use.passed) }}</span> — 아래에서 이 단계의 값이 갈 곳을 정해 주세요.</span><span v-if="p.use.never.length"> 이은 단계 <span data-no-i18n>{{ list(p.use.never) }}</span> — 아직 어느 건도 지나지 않았어요.</span><span v-if="p.use.empty.length"> <span data-no-i18n>{{ list(p.use.empty) }}</span> — 끝났지만 이은 칸이 비어 있었어요.</span></div></div>
      <div v-for="a in (p.asks || []).filter((x) => !x.sure)" :key="a.table + a.column" class="say warn" data-testid="data-ask"><b>「<span data-no-i18n>{{ made.find((o) => o.id === a.table)?.columns.find((c) => c.id === a.column)?.label }}</span>」은 이미 있는 「<span data-no-i18n>{{ name(a.to) }}</span>」에서 고르는 것인가요?</b><p class="note" data-no-i18n>{{ a.why }}</p><label class="ck"><input type="radio" :name="a.column" :checked="a.said === 'yes'" @change="answer(a, true)" />네, 골라 넣어요</label> <label class="ck"><input type="radio" :name="a.column" :checked="a.said === 'no'" @change="answer(a, false)" />아니요, 글로 적어요</label></div>
      <template v-if="made.length"><h2>새로 만들 테이블</h2><div class="ts"><div v-for="o in made" :key="o.id" class="card" data-testid="data-new-table"><label class="fld"><b>이름</b><input v-model="o.label" /></label><ul><li v-for="c in o.columns" :key="c.id"><span data-no-i18n>{{ c.label }}</span><em v-if="refOf(c)">→ <span data-no-i18n>{{ name(refOf(c)) }}</span></em><em v-else>{{ KIND[c.kind] }}</em><label v-if="!refOf(c)" class="ck"><input v-model="c.sensitive" type="checkbox" />민감</label></li></ul>
        <label class="fld"><b>누가 보나</b><select v-model="o.see"><option value="team">팀 전체</option><option value="case">그 건에 함께한 사람</option><option value="managers">관리하는 사람만</option></select></label></div></div></template>
      <h2>단계에서 적은 값이 들어갈 곳</h2><p v-if="loose.length" class="say warn">{{ `갈 곳을 정하지 않은 칸이 ${loose.length}개 있어요. 「쌓지 않음」이라고 정해도 돼요.` }} <button class="lk" data-testid="data-setup-rest" @click="loose.slice().forEach((x) => put(x.s, x.f, '-'))">모두 쌓지 않음으로</button></p>
      <div v-for="s in p.steps.filter((x) => x.fields.length)" :key="s.id" class="sp"><b data-no-i18n>{{ s.name }}</b><label v-for="f in s.fields" :key="f.key" class="ln"><span data-no-i18n>{{ f.name }}</span><select :value="val(s, f)" :aria-label="f.name" @change="put(s, f, $event.target.value)"><option value="" disabled>정해 주세요</option><optgroup v-for="t in tables" :key="t.id" :label="t.label"><option v-for="c in t.columns" :key="c.id" :value="`${t.id} ${c.id}`" data-no-i18n>{{ t.label }} · {{ c.label }}</option><option :value="`${t.id} $row`">{{ `이 건이 다루는 ${t.label}을(를) 고른 칸` }}</option><option v-if="t.there" :value="`+ ${t.id}`">{{ `＋ ${t.label}에 새 열 만들기` }}</option></optgroup><option value="-">쌓지 않음</option></select></label></div>
      <label v-if="!p.was" class="ck" style="margin-top:12px"><input v-model="back" type="checkbox" /><span>이미 끝난 단계의 값도 가져오기</span></label>
      <div class="row"><button class="b main press" :disabled="!!busy || open.length > 0 || loose.length > 0" data-testid="data-setup-go" @click="go">{{ busy === 'go' ? '만드는 중…' : p.was ? '이음 저장' : '이대로 쌓기' }}</button><button v-if="p.was" class="b press" @click="state(p.state === 'on' ? 'off' : 'on')">{{ p.state === 'on' ? '쌓기 멈추기' : '다시 쌓기' }}</button><button v-else class="b press" @click="p = null; more = false">다른 프로세스</button></div>
    </template></div></div>
</template>
<style scoped>.cs, .ts { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 260px), 1fr)); gap: 10px; margin-top: 10px; } .cs .card { text-align: left; } .cs b { font-weight: 500; } .cs small { display: block; margin-top: 2px; font-size: 12.5px; color: var(--text-secondary); } ul { list-style: none; margin: 8px 0; padding: 0; font-size: 14px; } li { display: flex; align-items: center; gap: 8px; padding: 5px 0; border-top: 1px solid var(--hairline); } li em { font-style: normal; color: var(--text-secondary); font-size: 12.5px; flex: 1; } li .ck { font-size: 12.5px; } .sp { margin-bottom: 12px; } .sp > b { font-size: 14.5px; font-weight: 600; } .ln { display: grid; grid-template-columns: minmax(90px, 34%) 1fr; gap: 10px; align-items: center; padding: 5px 0; font-size: 14px; } .say .ck { margin-right: 14px; }</style>
