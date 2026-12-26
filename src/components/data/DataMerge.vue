<script setup>
// 글로 적은 이름을 다른 테이블의 행으로: 「가나정밀」 「(주)가나정밀」이 어느 고객인지 사람이 짝지은 뒤 하나의 변경으로 바꾼다(되돌릴 수 있다)
import { ref, computed } from 'vue'
import DataPlan from './DataPlan.vue'
import RefPick from './RefPick.vue'
import { call } from './dataApi.js'
const props = defineProps({ tables: { type: Array, required: true }, connection: { type: String, default: null } })
const emit = defineEmits(['close', 'done'])
const texts = (t) => t.columns.filter((c) => c.kind === 'text'), able = computed(() => props.tables.filter((t) => t.manage && texts(t).length))
const from = ref(''), into = ref(''), got = ref(null), to = ref([]), plan = ref(null), err = ref(''), busy = ref(false)
const a = computed(() => { const i = from.value.indexOf(' '); return { t: from.value.slice(0, i), c: from.value.slice(i + 1) } })
async function look() { busy.value = true; err.value = ''; try { got.value = await call(`/data/tables/${encodeURIComponent(a.value.t)}/names`, { method: 'POST', body: { column: a.value.c, into: into.value } }); to.value = got.value.names.map((n) => (n.exact ? { how: 'row', row: { id: n.exact, name: n.text } } : { how: n.like.length ? 'ask' : 'new', row: null })) } catch (e) { err.value = e.message } finally { busy.value = false } }
const left = computed(() => to.value.filter((x) => x.how === 'ask' || (x.how === 'row' && !x.row)).length)
async function see() {
  busy.value = true; err.value = ''
  const ops = [{ op: 'merge_text', table: a.value.t, column: a.value.c, into: into.value, matches: got.value.names.map((n, i) => ({ text: n.text, row: to.value[i].how === 'row' ? to.value[i].row.id : null, skip: to.value[i].how === 'skip' })).filter((m) => !m.skip).map(({ text, row }) => ({ text, row })) }]
  try { plan.value = { ...await call('/data/preview', { method: 'POST', body: { connection: props.connection, ops } }), ops } } catch (e) { err.value = e.message } finally { busy.value = false }
}
</script>
<template>
  <div class="sheet" @click.self="emit('close')"><div class="box big" role="dialog" aria-label="겹친 자료 합치기" data-testid="data-merge"><header><b>글로 적은 이름을 하나의 테이블로 잇기</b><button class="x press" aria-label="닫기" @click="emit('close')">✕</button></header>
    <DataPlan v-if="plan" :plan="plan" @done="emit('done', $event)" @cancel="plan = null" />
    <template v-else><p class="note">같은 고객을 프로세스마다 글로 적어 두었다면, 그 이름이 어느 행인지 정해서 하나로 이어요. 비슷해 보여도 저절로 합치지 않아요.</p>
      <div class="g"><label class="fld"><b>이름을 글로 적은 칸</b><select v-model="from" data-testid="data-merge-from" @change="got = null"><option value="" disabled>고르기</option><optgroup v-for="t in able" :key="t.id" :label="t.label"><option v-for="c in texts(t)" :key="c.id" :value="`${t.id} ${c.id}`" data-no-i18n>{{ `${t.label} · ${c.label}` }}</option></optgroup></select></label>
        <label class="fld"><b>이을 테이블</b><select v-model="into" data-testid="data-merge-into" @change="got = null"><option value="" disabled>고르기</option><option v-for="t in tables.filter((x) => x.manage && x.id !== a.t)" :key="t.id" :value="t.id" data-no-i18n>{{ t.label }}</option></select></label></div>
      <p v-if="err" class="say bad" role="alert" data-no-i18n>{{ err }}</p>
      <div v-if="!got" class="row"><button class="b main press" :disabled="!from || !into || busy" data-testid="data-merge-look" @click="look">이름 보기</button></div>
      <template v-else><div v-for="(n, i) in got.names" :key="n.text" class="nm" :data-name="n.text"><span><b data-no-i18n>{{ n.text }}</b> <small>{{ `${n.n}건` }}</small></span>
          <select v-model="to[i].how" aria-label="누구인가"><option value="ask" disabled>정해 주세요</option><option value="row">있는 행이에요</option><option value="new">새로 만들기</option><option value="skip">비워 두기</option></select>
          <div v-if="to[i].how !== 'new' && to[i].how !== 'skip'"><button v-for="l in to[i].how === 'ask' ? n.like : []" :key="l.id" class="b sm press" @click="to[i] = { how: 'row', row: l }">「<span data-no-i18n>{{ l.name }}</span>」인가요?</button><RefPick v-if="to[i].how === 'row'" v-model="to[i].row" :table="into" :label="n.text" required /></div></div>
        <p v-if="got.more" class="say warn">이름이 1,000가지가 넘어서 많이 쓰인 것부터 보여요. 나머지는 비워져요.</p>
        <div class="row"><button class="b main press" :disabled="left > 0 || busy" data-testid="data-merge-see" @click="see">바뀔 모습 보기</button><span v-if="left" class="note">{{ `아직 정하지 않은 이름 ${left}개` }}</span></div></template></template>
  </div></div>
</template>
<style scoped>.g { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 240px), 1fr)); gap: 10px; } .nm { display: grid; grid-template-columns: 1.2fr 150px 1.4fr; gap: 10px; align-items: center; padding: 8px 0; border-top: 1px solid var(--hairline); font-size: 14.5px; } small { color: var(--text-secondary); } @media (max-width: 760px) { .nm { grid-template-columns: 1fr; } }</style>
