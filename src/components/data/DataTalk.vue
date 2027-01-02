<script setup>
// 말로 하기: 「고객에 등급을 더해 줘」 → 바뀔 모습을 그림에 겹쳐 보이고 누르면 바뀐다. 「고객별 인시던트 수」 → 바로 세어 보인다. 저장하면 통계에 남는다.
// 「요청 내용은 분석 단계에서 가져와」 · 「요청과 금액을 표로 보여 줘」 · 「고객을 표로 관리해 줘」 · 「쌓기를 멈춰 줘」도 같은 자리에서 한다(change data-ask-anywhere).
// 대화는 이 화면에 있는 동안만 이어진다. 모델은 계획만 내고, 바꾸는 것은 늘 사람이 단추로 한다. 기다리는 동안 지난 시간이 보이고 그만둘 수 있다.
import { ref, nextTick, watch, onBeforeUnmount } from 'vue'
import DataPlan from './DataPlan.vue'
import DataAnswer from './DataAnswer.vue'
import DataSourcePlan from './DataSourcePlan.vue'
import DataGather from './DataGather.vue'
import DataBind from './DataBind.vue'
import { call, counting } from './dataApi.js'
// plain: only the box and what comes of it, on a sheet that says already what it is for (DataSource). where: a table's 「자료가 온 곳」 is to be opened
const props = defineProps({ focus: { type: Object, default: null }, connection: { type: String, default: null }, hints: { type: Array, default: () => [] }, plain: { type: Boolean, default: false } })
const emit = defineEmits(['preview', 'changed', 'saved', 'where'])
const list = ref([]), text = ref(''), busy = ref(false), took = ref(0), end = ref(null), box = ref(null)
const down = () => nextTick(() => end.value?.scrollIntoView({ block: 'nearest' }))
let plan = null, ctl = null, clock = null
const ASKS = ['change', 'source', 'gather', 'table', 'state']
function rest() { clearInterval(clock); clock = null; ctl = null; busy.value = false }
function stop() { const c = ctl; if (!c) return; rest(); c.abort(); list.value.push({ who: 'it', text: '그만뒀어요. 아무것도 바꾸지 않았어요.', own: true }); down() }
async function send(t = text.value) {
  const s = String(t).trim()
  if (!s || busy.value) return
  const history = list.value.map((m) => ({ who: m.who, text: m.text || m.r?.explain || '' })), mine = ctl = new AbortController(), t0 = Date.now()
  for (const m of list.value) if (ASKS.includes(m.kind) && !m.over) m.over = 'left'
  emit('preview', null)
  list.value.push({ who: 'me', text: s }); text.value = ''; busy.value = true; took.value = 0; clock = setInterval(() => { took.value = Math.floor((Date.now() - t0) / 1000) }, 1000); down()
  try {
    const r = await call('/data/talk', { method: 'POST', signal: mine.signal, body: { text: s, history, connection: props.connection, focus: props.focus?.id || null, about: plan } })
    if (ctl !== mine) return
    if (['query', 'busy', 'reading', 'stopped', 'failed'].includes(r.kind)) { plan = r.result?.plan || r.plan || plan; list.value.push({ who: 'it', kind: 'query', text: r.say, r: r.result, s: counting(r.result ? { ...r, kind: 'answer' } : r) }) }
    else if (r.kind === 'change') { list.value.push({ who: 'it', kind: 'change', text: r.say, plan: r, said: s, over: null }); emit('preview', r.after) }
    else if (r.kind === 'where') { list.value.push({ who: 'it', kind: 'where', text: r.say, r, over: null }); if (!props.plain) emit('where', r.table) }
    else if (ASKS.includes(r.kind)) list.value.push({ who: 'it', kind: r.kind, text: r.say, plan: r, said: s, over: null })
    else list.value.push({ who: 'it', text: r.say, retry: r.retry || null })
  } catch (e) { if (ctl === mine) list.value.push({ who: 'it', text: e.message, bad: true, retry: s }) } finally { if (ctl === mine) { rest(); down() } }
}
const DONE = { change: '바꿨어요. 「바뀐 기록」에서 되돌릴 수 있어요.', source: '바꿨어요. 「바뀐 기록」에서 되돌릴 수 있어요.', gather: '만들었어요. 「테이블」 탭에서 다시 열 수 있어요.', table: '만들었어요. 끝난 단계의 값이 들어오고 있어요.' }
function finished(m, r) { m.over = r.suggested ? 'asked' : 'done'; m.id = r.id; emit('preview', null); emit('changed') }
async function state(m) {
  m.busy = true; m.err = ''
  try { await call(`/data/processes/${m.plan.process.id}/state`, { method: 'PUT', body: { state: m.plan.on ? 'on' : 'off' } }); m.over = 'done'; emit('changed') } catch (e) { m.err = e.message } finally { m.busy = false }
}
const over = (m) => (m.over === 'done' ? (m.kind === 'state' ? (m.plan.on ? '다시 쌓기 시작했어요. 멈춘 동안 끝난 단계의 값도 들어와요.' : '쌓기를 멈췄어요. 이미 쌓인 자료는 그대로 있어요.') : DONE[m.kind]) : m.over === 'asked' ? '제안을 보냈어요. 관리하는 사람이 정하면 바뀌어요.' : m.kind === 'gather' || m.kind === 'table' ? '만들지 않았어요.' : '바꾸지 않았어요.')
onBeforeUnmount(() => { ctl?.abort(); rest(); for (const m of list.value) m.s?.stop() })
watch(() => props.focus?.id, () => down())
defineExpose({ send, write: (t) => { text.value = t; nextTick(() => box.value?.focus()) } })
</script>

<template>
  <section class="tk" :class="{ plain }" data-testid="data-talk">
    <div v-if="!plain || list.length || busy" class="ls" aria-live="polite">
      <div v-if="!list.length && !plain" class="hello"><b>무엇이든 말로 해 보세요</b><p>테이블을 바꾸는 것도, 숫자를 묻는 것도 돼요. 바꾸기 전에는 늘 먼저 보여 드려요.</p>
        <div class="hs"><button v-for="h in hints" :key="h" class="h press" data-no-i18n @click="send(h)">{{ h }}</button></div></div>
      <div v-for="(m, i) in list" :key="i" class="m" :class="m.who">
        <p v-if="m.text" class="tx" :class="{ bad: m.bad }" :data-no-i18n="m.own ? null : true">{{ m.text }}</p>
        <button v-if="m.retry && i === list.length - 1 && !busy" class="b sm press rt" data-testid="data-talk-retry" @click="send(m.retry)">다시 하기</button>
        <div v-if="m.kind === 'query'" class="card"><DataAnswer :s="m.s" keep @saved="emit('saved')" /></div>
        <div v-else-if="m.kind === 'where'" class="card"><p class="tag2">{{ m.r.there ? '이미 회사 테이블에 값을 넣고 있어요. 각 열의 값이 어디서 오는지 보여 드려요.' : '각 열의 값이 어디서 오는지 보여 드려요.' }}</p><button v-if="!plain" class="b sm press" style="margin-top:8px" data-testid="data-talk-where" @click="emit('where', m.r.table)">자료가 온 곳 보기</button></div>
        <div v-else-if="ASKS.includes(m.kind)" class="card"><p v-if="m.over" class="tag2" data-testid="data-talk-over">{{ over(m) }}</p>
          <DataPlan v-else-if="m.kind === 'change'" :plan="m.plan" :said="m.said" @done="finished(m, $event)" @cancel="m.over = 'left'; emit('preview', null)" />
          <DataSourcePlan v-else-if="m.kind === 'source'" :plan="m.plan" :said="m.said" @done="finished(m, $event)" @cancel="m.over = 'left'" />
          <DataGather v-else-if="m.kind === 'gather'" :plan="m.plan" @done="finished(m, $event)" @cancel="m.over = 'left'" />
          <DataBind v-else-if="m.kind === 'table'" :plan="m.plan" @done="finished(m, $event)" @cancel="m.over = 'left'" />
          <div v-else data-testid="data-talk-state"><p class="tx"><template v-if="m.plan.on">「<span data-no-i18n>{{ m.plan.process.name }}</span>」 프로세스의 값을 다시 쌓을까요?</template><template v-else>「<span data-no-i18n>{{ m.plan.process.name }}</span>」 프로세스의 값을 그만 쌓을까요? 이미 쌓인 자료는 그대로 있어요.</template></p><p v-if="m.err" class="tx bad" data-no-i18n>{{ m.err }}</p><div class="row" style="margin-bottom:0"><button class="b sm main press" :disabled="m.busy" data-testid="data-talk-state-go" @click="state(m)">{{ m.plan.on ? '다시 쌓기' : '쌓기 멈추기' }}</button><button class="b sm press" @click="m.over = 'left'">그만두기</button></div></div></div>
      </div>
      <p v-if="busy" class="wait" role="status" data-testid="data-talk-wait"><span>{{ took < 3 ? '읽는 중…' : `읽는 중 · ${took}초` }}</span><button class="b sm press" data-testid="data-talk-stop" @click="stop">그만두기</button></p><span ref="end" />
    </div>
    <form @submit.prevent="send()"><textarea ref="box" v-model="text" rows="1" :placeholder="plain ? '예: 「요청 내용」은 분석 단계에서 가져와' : focus ? `「${focus.label}」에 대해 말하기` : '예: 고객별 인시던트 수'" aria-label="회사 자료에 대해 말하기" data-testid="data-talk-input" @keydown.enter.exact="!$event.isComposing && ($event.preventDefault(), send())" /><button class="b main press" :disabled="busy || !text.trim()" data-testid="data-talk-send">보내기</button></form>
  </section>
</template>

<style scoped>
.tk { display: flex; flex-direction: column; min-height: 0; height: 100%; }
.ls { flex: 1; min-height: 0; overflow-y: auto; padding: 4px 2px; display: flex; flex-direction: column; gap: 10px; }
.hello { padding: 10px 4px; color: var(--text-secondary); font-size: 13.5px; line-height: 1.55; } .hello b { color: var(--text-primary); font-size: 15.5px; font-weight: 600; } .hello p { margin: 4px 0 10px; }
.hs { display: flex; flex-direction: column; gap: 6px; align-items: flex-start; } .h { text-align: left; font-size: 13.5px; padding: 8px 13px; border-radius: 15px; background: var(--button-bg); color: var(--text-primary); line-height: 1.4; }
.m { display: flex; flex-direction: column; gap: 6px; min-width: 0; } .m.me { align-items: flex-end; }
.tx { margin: 0; font-size: 14.5px; line-height: 1.55; overflow-wrap: anywhere; white-space: pre-wrap; } .me .tx { background: var(--ink); color: var(--ink-inverse); padding: 8px 14px; border-radius: 18px; max-width: 88%; }
.bad { color: var(--color-error); } .tag2 { margin: 0; font-size: 13.5px; color: var(--text-secondary); } .wait { display: flex; align-items: center; gap: 10px; color: var(--text-secondary); font-size: 13.5px; margin: 0; font-variant-numeric: tabular-nums; } .rt { align-self: flex-start; } .plain { height: auto; } .plain .ls { overflow: visible; }
/* only its own form: a card inside this one (모아 보는 테이블) is a form too */
.tk > form { display: flex; gap: 8px; align-items: flex-end; padding-top: 10px; } .tk > form textarea { min-height: 42px !important; max-height: 140px; border-radius: 21px !important; padding: 10px 16px !important; resize: none; field-sizing: content; }
</style>
