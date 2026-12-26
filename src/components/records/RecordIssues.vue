<script setup>
// 확인할 것: 저절로 정하면 안 되는 것만 모인다. 카드마다 무슨 일이 있었는지 · 두 값 · 무엇을 누르면 어떻게 되는지를 말한다.
import { ref, watch } from 'vue'
import { call, shown, when } from './recordsApi.js'

const props = defineProps({ rec: { type: Object, required: true }, tick: { type: Number, default: 0 } })
const emit = defineEmits(['changed', 'mapping'])
const list = ref(null), err = ref(''), busy = ref(''), note = ref(''), typed = ref({}), other = ref({})
async function load() { try { list.value = await call(`/records/${props.rec.id}/issues`); err.value = '' } catch (e) { err.value = e.message } }
watch(() => props.tick, load, { immediate: true })
async function take(x, body, said) {
  busy.value = x.key; err.value = ''
  try { await call(`/records/${props.rec.id}/issues/resolve`, { method: 'POST', body: { key: x.key, ...body } }); note.value = said; await load(); emit('changed') } catch (e) { err.value = e.message; await load() } finally { busy.value = '' }
}
const TITLE = { conflict: '같은 칸에 두 값이 있어요', bad: '형식이 맞지 않는 값이 들어왔어요', unknown: '연결하지 않은 항목이 들어왔어요', gone: '목록에서 뺀 기록에 새 값이 들어왔어요', remove: '이 기록을 뺄까요?', same: '같은 대상일까요?', file: '지식에 있는 엑셀 파일을 읽지 못했어요' }
const value = (x, v) => shown(x.field, v) || '(비어 있음)'
// where the value that waits came from
const from = (x) => (x.by === 'step' || (x.step && !x.who) ? `「${x.step}」 단계에서 온 값` : x.who ? `${x.who}님이 적은 값` : x.what === 'file' ? '지식의 엑셀 파일에 적은 값' : '새로 들어온 값')
</script>

<template>
  <div class="ri" data-testid="record-issues">
    <p v-if="note" class="ok" role="status">{{ note }}</p>
    <p v-if="err" class="bad" role="alert">{{ err }}</p>
    <template v-if="list">
      <div v-if="!list.length" class="empty"><b>확인할 것이 없어요</b><p>같은 칸을 두 곳에서 다르게 고치거나, 비슷한 대상이 둘 생기거나, 모르는 항목이 들어오면 여기에 모여요. 그 밖의 값은 저절로 쌓여요.</p></div>
      <p v-else class="why">저절로 정하면 안 되는 것만 모았어요. 고르기 전까지 기록에는 지금 값이 그대로 있어요.</p>
      <article v-for="x in list" :key="x.key" class="card" data-testid="record-issue" :data-kind="x.kind">
        <header><h3>{{ TITLE[x.kind] }}</h3><span v-if="x.at">{{ when(x.at) }}</span></header>
        <p v-if="x.about && x.kind !== 'same'" class="ab"><span data-no-i18n>{{ x.about.object }}</span> · <b data-no-i18n>{{ x.about.title }}</b><template v-if="x.field"> · <span data-no-i18n>{{ x.field.label }}</span></template></p>

        <template v-if="x.kind === 'conflict'">
          <p class="why">{{ x.base !== undefined && x.base !== '' ? `「${value(x, x.base)}」을(를) 두 곳에서 다르게 고쳤어요. 맞는 값을 골라 주세요.` : '두 곳에서 다른 값을 적었어요. 맞는 값을 골라 주세요.' }}</p>
          <div class="two">
            <div class="v"><small>지금 기록에 있는 값</small><b data-no-i18n>{{ value(x, x.now) }}</b><button class="b press" :disabled="!!busy" data-testid="issue-keep" @click="take(x, { take: 'keep' }, '지금 값을 그대로 두었어요.')">이 값으로 두기</button></div>
            <div class="v"><small>{{ from(x) }}</small><b data-no-i18n>{{ value(x, x.sent) }}</b><button class="b press" :disabled="!!busy" data-testid="issue-sent" @click="take(x, { take: 'sent' }, '고른 값으로 바꿨어요.')">이 값으로 바꾸기</button></div>
          </div>
        </template>
        <template v-else-if="x.kind === 'bad'">
          <p class="why">{{ `${from(x)} 「${typeof x.sent === 'object' ? JSON.stringify(x.sent) : x.sent}」은(는) 이 항목에 넣을 수 없는 모양이라 넣지 않았어요. 올바른 값을 적거나 지금 값(${value(x, x.now)})을 그대로 두세요.` }}</p>
        </template>
        <template v-else-if="x.kind === 'unknown'">
          <p class="why">{{ `「${x.step}」 단계에서 「${x.source}」 항목이 들어왔는데 어디에 쌓을지 정하지 않았어요. 연결을 고치면 이미 들어온 값까지 다시 읽어 와요.` }}</p>
          <div class="row"><button v-if="rec.can.setUp" class="b main press" @click="emit('mapping')">연결 고치기</button><button class="b press" :disabled="!!busy" @click="take(x, { take: 'keep' }, '이번 것은 그대로 두었어요.')">그대로 두기</button></div>
        </template>
        <template v-else-if="x.kind === 'gone'">
          <p class="why">{{ `목록에서 뺀 기록인데 「${x.step}」 단계가 끝나 값이 다시 들어왔어요. 되살리면 목록에 다시 나와요.` }}</p>
          <div class="row"><button class="b main press" :disabled="!!busy" @click="take(x, { take: 'restore' }, '기록을 되살렸어요.')">되살리기</button><button class="b press" :disabled="!!busy" @click="take(x, { take: 'keep' }, '뺀 채로 두었어요.')">뺀 채로 두기</button></div>
        </template>
        <template v-else-if="x.kind === 'remove'">
          <p class="why">{{ x.who ? `${x.who}님이 엑셀에서 이 줄을 지웠어요. 줄이 사라진 것만으로는 빼지 않아요.` : '엑셀에서 이 줄이 사라졌어요. 줄이 사라진 것만으로는 빼지 않아요.' }}</p>
          <p v-if="x.about" class="kv"><span v-for="v in x.about.vals" :key="v.label"><small data-no-i18n>{{ v.label }}</small> <span data-no-i18n>{{ shown({ type: typeof v.value }, v.value) }}</span></span></p>
          <div class="row"><button class="b press" :disabled="!!busy" @click="take(x, { take: 'keep' }, '기록을 그대로 두었어요.')">그대로 두기</button><button class="b press" :disabled="!!busy" @click="take(x, { take: 'remove' }, '기록에서 뺐어요. 이력은 남아 있어요.')">기록에서 빼기</button></div>
        </template>
        <template v-else-if="x.kind === 'same' && x.about && x.other">
          <p class="why">이름은 비슷하지만 똑같지는 않아서 합치지 않았어요. 같은 대상이면 남길 쪽을 골라 주세요. 합치면 두 기록에 이어진 건이 하나로 모여요.</p>
          <div class="two">
            <div v-for="o in [x.about, x.other]" :key="o.id" class="v"><b data-no-i18n>{{ o.title }}</b><small>{{ `이어진 건 ${o.cases}건` }}</small>
              <p class="kv"><span v-for="v in o.vals" :key="v.label"><small data-no-i18n>{{ v.label }}</small> <span data-no-i18n>{{ shown({ type: typeof v.value }, v.value) }}</span></span></p>
              <button class="b press" :disabled="!!busy" data-testid="issue-merge" @click="take(x, { take: 'merge', into: o.id }, '하나로 합쳤어요.')">같은 대상 · 이쪽으로 합치기</button></div>
          </div>
          <div class="row"><button class="b press" :disabled="!!busy" data-testid="issue-differ" @click="take(x, { take: 'differ' }, '다른 대상으로 두었어요. 다시 묻지 않아요.')">다른 대상이에요</button></div>
        </template>
        <template v-else-if="x.kind === 'file'">
          <p class="why">{{ `${x.problem} 기록은 그대로 있고, 파일은 지금 기록으로 다시 만들었어요. 파일에 적은 내용이 필요하면 지식의 파일 이력에서 꺼내 「엑셀로 열기」에서 다시 적어 주세요.` }}</p>
          <div class="row"><button class="b press" :disabled="!!busy" @click="take(x, { take: 'keep' }, '확인했어요.')">확인했어요</button></div>
        </template>

        <div v-if="['conflict', 'bad'].includes(x.kind)" class="row own">
          <template v-if="x.kind === 'bad' || other[x.key]">
            <select v-if="x.field.type === 'choice' && x.field.choices" v-model="typed[x.key]" :aria-label="x.field.label"><option v-for="c in x.field.choices" :key="c" :value="c" data-no-i18n>{{ c }}</option></select>
            <select v-else-if="x.field.type === 'checkbox'" v-model="typed[x.key]" :aria-label="x.field.label"><option :value="true">예</option><option :value="false">아니오</option></select>
            <input v-else v-model="typed[x.key]" :type="x.field.type === 'date' ? 'date' : 'text'" :aria-label="x.field.label" placeholder="맞는 값" />
            <button class="b main press" :disabled="!!busy || typed[x.key] === undefined || typed[x.key] === ''" @click="take(x, { take: 'value', value: typed[x.key] }, '적은 값으로 바꿨어요.')">이 값 쓰기</button>
          </template>
          <button v-else class="lk" @click="other[x.key] = true">둘 다 아니에요 · 직접 적기</button>
          <button v-if="x.kind === 'bad'" class="b press" :disabled="!!busy" @click="take(x, { take: 'keep' }, '지금 값을 그대로 두었어요.')">지금 값 두기</button>
        </div>
      </article>
    </template>
  </div>
</template>

<style scoped>
.ri { display: flex; flex-direction: column; gap: 12px; max-width: 760px; }
.card { border: 1px solid var(--hairline); border-radius: 18px; background: var(--regular-solid-bg); padding: 15px 17px; }
header { display: flex; justify-content: space-between; gap: 10px; align-items: baseline; }
h3 { margin: 0; font-size: 15.5px; font-weight: 600; }
header span { font-size: 12.5px; color: var(--text-secondary); white-space: nowrap; }
.ab { margin: 5px 0 0; font-size: 14px; }
.ab b { font-weight: 600; }
.why { margin: 5px 0 0; font-size: 13.5px; line-height: 1.55; color: var(--text-secondary); overflow-wrap: anywhere; }
.two { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; margin-top: 11px; }
.v { border: 1px solid var(--hairline); border-radius: 14px; padding: 12px; display: flex; flex-direction: column; gap: 6px; align-items: flex-start; min-width: 0; }
.v small, .kv small { font-size: 12.5px; color: var(--text-secondary); }
.v > b { font-size: 17px; font-weight: 600; overflow-wrap: anywhere; }
.v .b { margin-top: auto; }
.kv { margin: 6px 0 0; display: flex; flex-wrap: wrap; gap: 4px 14px; font-size: 13.5px; }
.row { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; margin-top: 11px; }
.b { min-height: 38px; padding: 6px 16px; border-radius: 19px; font-size: 13.5px; background: var(--button-bg); color: var(--text-primary); }
.b.main { background: var(--ink); color: var(--ink-inverse); }
.b:disabled { opacity: .5; }
.lk { font-size: 13px; color: var(--text-secondary); text-decoration: underline; min-height: 32px; }
input, select { height: 38px; border: 1px solid var(--hairline); border-radius: 12px; background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 14px; padding: 0 12px; min-width: 0; }
.ok { margin: 0; padding: 9px 14px; border-radius: 12px; font-size: 13.5px; background: color-mix(in srgb, #0F9D58 16%, var(--regular-solid-bg)); }
.bad { margin: 0; color: var(--color-error); font-size: 13.5px; }
.empty { padding: 28px 20px; text-align: center; border: 1px solid var(--hairline); border-radius: 18px; background: var(--regular-solid-bg); }
.empty b { font-size: 16px; font-weight: 600; }
.empty p { margin: 6px auto 0; max-width: 460px; font-size: 14px; line-height: 1.6; color: var(--text-secondary); }
@media (max-width: 640px) { .two { grid-template-columns: 1fr; } }
</style>
