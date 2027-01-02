<script setup>
// 회사 테이블을 만들기 전에 보는 것(change data-ask-anywhere): 왜 회사 테이블인지, 만들 테이블과 열, 각각이 온 단계, 함께 넣을 지난 건의 수, 누가 보는지.
// 단계의 칸과 열을 사람이 짝짓지 않는다. 틀린 것은 말로 고친다. 누르기 전에는 아무것도 만들지 않는다
import { ref, computed } from 'vue'
import { call, KIND } from './dataApi.js'
const props = defineProps({ plan: { type: Object, required: true } })
const emit = defineEmits(['done', 'cancel'])
const p = ref(JSON.parse(JSON.stringify(props.plan.proposal))), busy = ref(false), err = ref('')
const made = computed(() => p.value.ops.filter((o) => o.op === 'add_table')), more = computed(() => p.value.ops.filter((o) => o.op === 'add_column'))
const label = (id) => made.value.find((o) => o.id === id)?.label || p.value.after?.tables.find((t) => t.id === id)?.label || '', refOf = (c) => (typeof c.ref === 'object' ? c.ref?.table : c.ref)
const fieldOf = (l) => { const s = p.value.steps.find((x) => x.id === l.step); return { step: s?.name || '', f: s?.fields.find((y) => y.key === l.source) || null } }
const from = (table, column) => p.value.links.filter((l) => l.table === table && l.column === column).map((l) => { const { step, f } = fieldOf(l); return f ? `「${step}」 단계의 「${f.name}」` : l.source.startsWith('$row:') ? `「${step}」 단계에서 만든 행` : '건 이름' }).join(' · ')
// tables there already that values go into, and which of their columns
const there = computed(() => { const m = new Map(); for (const l of p.value.links) { if (made.value.some((o) => o.id === l.table) || l.column === '$row') continue; const t = p.value.after?.tables.find((x) => x.id === l.table), c = t?.columns.find((x) => x.id === l.column); if (!c) continue; const at = m.get(l.table) || m.set(l.table, { id: l.table, label: t.label, columns: new Map() }).get(l.table); at.columns.set(c.id, { ...c, fresh: more.value.some((o) => o.column.id === c.id) }) } return [...m.values()].map((t) => ({ ...t, columns: [...t.columns.values()] })) })
// 「고객」이라고 글로 적던 칸을 있는 고객 테이블에서 고르게 할까요?
function answer(a, yes) { const c = made.value.find((o) => o.id === a.table)?.columns.find((x) => x.id === a.column); if (c && yes) { c._was = c.kind; delete c.kind; delete c.choices; c.ref = a.to; c.sensitive = false } else if (c) { delete c.ref; c.kind = c._was || 'text' } a.said = yes ? 'yes' : 'no' }
const asks = computed(() => (p.value.asks || []).filter((x) => !x.sure)), open = computed(() => asks.value.filter((a) => !a.said))
const columnOf = (l) => made.value.find((o) => o.id === l.table)?.columns.find((c) => c.id === l.column) || p.value.after?.tables.find((t) => t.id === l.table)?.columns.find((c) => c.id === l.column)
// a field written as text until now, that will be picked from a table
const picks = computed(() => p.value.links.flatMap((l) => { const c = l.column !== '$row' && columnOf(l), { step, f } = fieldOf(l); return c && refOf(c) && f && f.type !== 'ref' ? [{ key: `${l.step} ${l.source}`, text: `「${step}」 단계의 「${f.name}」은(는) 앞으로 「${label(refOf(c))}」 테이블에서 골라 넣어요.` }] : [] }))
async function go() {
  busy.value = true; err.value = ''
  const x = p.value, ops = JSON.parse(JSON.stringify(x.ops)); for (const o of ops) for (const c of o.columns || []) delete c._was
  try { emit('done', await call('/data/processes', { method: 'POST', body: { kind: x.kind, key: x.key, ops, links: x.links, tables: x.tables, owns: x.owns, ignored: x.ignored, queries: x.queries, backfill: true, version: x.version ?? null } })) } catch (e) { err.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <div class="bi" data-testid="data-bind"><p class="dn"><b data-no-i18n>{{ p.name }}</b> <span>프로세스의 단계가 끝날 때마다 값이 들어가는 회사 테이블을 만들어요.</span></p>
    <p v-if="plan.why" class="say" data-testid="data-bind-why" data-no-i18n>{{ plan.why }}</p>
    <div v-for="o in made" :key="o.id" class="t" data-testid="data-new-table"><label class="fld"><b>새 테이블 이름</b><input v-model="o.label" maxlength="60" /></label>
      <ul><li v-for="c in o.columns" :key="c.id"><b data-no-i18n>{{ c.label }}</b><em v-if="refOf(c)">「<span data-no-i18n>{{ label(refOf(c)) }}</span>」에서 고르기</em><em v-else>{{ KIND[c.kind] }}</em><small>{{ from(o.id, c.id) || '사람이 적어요' }}</small></li></ul>
      <label class="fld"><b>누가 보나</b><select v-model="o.see" data-testid="data-bind-see"><option value="team">팀 전체</option><option value="case">그 건에 함께한 사람</option><option value="managers">관리하는 사람만</option></select></label></div>
    <div v-for="t in there" :key="t.id" class="t" data-testid="data-kept-table"><p class="fld"><b><span>이미 있는 테이블</span> 「<span data-no-i18n>{{ t.label }}</span>」</b></p><ul><li v-for="c in t.columns" :key="c.id"><b data-no-i18n>{{ c.label }}</b><em v-if="c.fresh">새 열</em><small>{{ from(t.id, c.id) }}</small></li></ul></div>
    <div v-for="a in asks" :key="a.table + a.column" class="say warn" data-testid="data-ask"><b>「<span data-no-i18n>{{ made.find((o) => o.id === a.table)?.columns.find((c) => c.id === a.column)?.label }}</span>」은 이미 있는 「<span data-no-i18n>{{ label(a.to) }}</span>」에서 고르는 것인가요?</b><p class="note" data-no-i18n>{{ a.why }}</p><label class="ck"><input type="radio" :name="a.column" :checked="a.said === 'yes'" @change="answer(a, true)" />네, 골라 넣어요</label> <label class="ck"><input type="radio" :name="a.column" :checked="a.said === 'no'" @change="answer(a, false)" />아니요, 글로 적어요</label></div>
    <p v-for="x in picks" :key="x.key" class="note">{{ x.text }}</p>
    <p class="note" data-testid="data-bind-cases">{{ plan.cases ? `이미 끝난 단계의 값도 넣어요. 지금 볼 수 있는 건은 ${plan.cases}건이에요.` : '아직 건이 없어요. 앞으로 단계가 끝나면 값이 들어가요.' }}</p>
    <p v-if="err" class="say bad" role="alert" data-no-i18n>{{ err }}</p>
    <div class="row"><button class="b main press" :disabled="busy || open.length > 0" data-testid="data-bind-go" @click="go">{{ busy ? '만드는 중…' : '만들기' }}</button><button class="b press" :disabled="busy" @click="emit('cancel')">그만두기</button></div></div>
</template>
<style scoped>.dn { margin: 0 0 10px; font-size: 14.5px; line-height: 1.55; } .t { border-top: 1px solid var(--hairline); padding: 10px 0; } ul { list-style: none; margin: 8px 0; padding: 0; font-size: 14px; } li { display: grid; grid-template-columns: 1fr auto; gap: 0 8px; padding: 6px 0; border-top: 1px solid var(--hairline); } li b { font-weight: 500; overflow-wrap: anywhere; } li em { font-style: normal; color: var(--text-secondary); font-size: 12.5px; } li small { grid-column: 1 / -1; color: var(--text-secondary); font-size: 12.5px; overflow-wrap: anywhere; } .say .ck { margin-right: 14px; } .row { margin-bottom: 0 !important; } p.fld { margin: 0; }</style>
