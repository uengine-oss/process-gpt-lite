<script setup>
// 다른 데이터베이스 연결하기(관리자). 이미 쓰는 시스템의 자료는 읽기만 한다. 접속 주소는 보낸 뒤 다시 보이지 않는다.
import { ref, computed } from 'vue'
import { call } from './dataApi.js'
const props = defineProps({ place: { type: Object, default: null }, empty: { type: Boolean, default: false } })
const emit = defineEmits(['close', 'done'])
const address = ref(''), name = ref(''), schema = ref('public'), kind = ref('outside'), seen = ref(null), err = ref(''), busy = ref(false), ask = ref(false)
const set = ref(Object.fromEntries((props.place?.tables || []).map((t) => [t.name, { label: t.label, see: t.see, columns: Object.fromEntries(t.columns.map((c) => [c.name, { label: c.label, sensitive: c.sensitive }])) }]))), open = ref(null)
const writes = computed(() => seen.value?.schemas.find((s) => s.name === schema.value)?.writes)
async function run(fn) { busy.value = true; err.value = ''; try { return await fn() } catch (e) { err.value = e.message } finally { busy.value = false } }
const look = () => run(async () => { seen.value = await call('/data/connections/look', { method: 'POST', body: { address: address.value } }); schema.value = seen.value.schemas[0]?.name || 'public' })
const connect = () => run(async () => { await call('/data/connections', { method: 'POST', body: { address: address.value, name: name.value, schema: schema.value, kind: kind.value } }); address.value = ''; emit('done') })
const save = () => run(async () => { await call(`/data/connections/${props.place.connection}`, { method: 'PUT', body: { tables: set.value } }); emit('done') })
const off = () => run(async () => { await call(`/data/connections/${props.place.connection}`, { method: 'DELETE' }); emit('done') })
</script>
<template>
  <div class="sheet" @click.self="emit('close')"><div class="box" :class="{ big: place }" role="dialog" aria-label="데이터베이스 연결" data-testid="data-connect"><header><b><span v-if="place" data-no-i18n>{{ place.name }}</span><template v-else>다른 데이터베이스 연결하기</template></b><button class="x press" aria-label="닫기" @click="emit('close')">✕</button></header>
    <p v-if="err" class="say bad" role="alert" data-no-i18n>{{ err }}</p>
    <template v-if="!place"><p class="note">이미 쓰는 시스템(ERP 등)의 자료를 그림에서 함께 보고, 가리키고, 셀 수 있어요. 그 시스템의 자료는 읽기만 하고 바꾸지 않아요. 읽기만 되는 계정을 만들어 연결하는 것이 좋아요.</p>
      <form @submit.prevent="seen ? connect() : look()"><label class="fld"><b>접속 주소</b><input v-model="address" type="password" autocomplete="off" placeholder="postgresql://…" data-testid="data-connect-address" @input="seen = null" /><small>암호화해서 두고 다시 보여 주지 않아요.</small></label>
        <template v-if="seen"><label class="fld"><b>이름</b><input v-model="name" placeholder="예: 생산 시스템" data-testid="data-connect-name" /></label>
          <label v-if="kind === 'outside'" class="fld"><b>어느 묶음</b><select v-model="schema"><option v-for="s in seen.schemas" :key="s.name" :value="s.name">{{ `${s.name} (테이블 ${s.tables}개)` }}</option></select></label>
          <p v-if="kind === 'outside' && writes" class="say warn">이 계정은 자료를 고칠 수도 있는 계정이에요. 여기서는 읽기만 하지만, 읽기만 되는 계정으로 바꾸는 것이 더 안전해요.</p>
          <label v-if="seen.home && empty" class="ck"><input v-model="kind" type="checkbox" true-value="own" false-value="outside" /><span>이 데이터베이스를 우리 회사 자료를 쌓는 곳으로 쓰기 (회사가 가진 Supabase 등)</span></label></template>
        <div class="row"><button class="b main press" :disabled="busy || !address || (seen && !name.trim())" data-testid="data-connect-go">{{ busy ? '연결해 보는 중…' : seen ? '연결하기' : '연결 확인' }}</button></div></form></template>
    <template v-else><p class="note">팀에 보일 테이블을 고르고, 민감하지 않은 칸을 정해 주세요. 정하기 전에는 관리자만 봐요.</p>
      <div v-for="t in place.tables" :key="t.name" class="t" data-testid="data-outside-table"><div class="l"><input v-model="set[t.name].label" :aria-label="t.name" /><select v-model="set[t.name].see" aria-label="누가 보나"><option value="managers">관리자만</option><option value="team">팀 전체</option></select><button class="lk" @click="open = open === t.name ? null : t.name">{{ `칸 ${t.columns.length}개` }}</button></div>
        <div v-if="open === t.name" class="cc"><div v-for="c in t.columns" :key="c.name"><input v-model="set[t.name].columns[c.name].label" :aria-label="c.name" /><label class="ck"><input v-model="set[t.name].columns[c.name].sensitive" type="checkbox" />민감</label></div></div></div>
      <div class="row"><button class="b main press" :disabled="busy" data-testid="data-outside-save" @click="save">저장</button><span style="flex:1" /><button v-if="!ask" class="b bad press" @click="ask = true">연결 끊기</button><template v-else><span class="note">정말 끊을까요? 그 시스템의 자료는 그대로 있어요.</span><button class="b bad press" @click="off">끊기</button></template></div></template>
  </div></div>
</template>
<style scoped>form { display: grid; gap: 12px; } .t { border-top: 1px solid var(--hairline); padding: 8px 0; } .l { display: grid; grid-template-columns: 1fr 130px 80px; gap: 8px; align-items: center; } .cc { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 230px), 1fr)); gap: 8px; padding: 10px 0 4px 14px; } .cc > div { display: flex; gap: 8px; align-items: center; } .cc .ck { white-space: nowrap; font-size: 13px; }</style>
