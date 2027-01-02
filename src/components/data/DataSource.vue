<script setup>
// 「자료가 온 곳」(change data-ask-anywhere, design D7): 테이블의 열마다 어느 단계의 무엇에서 왔는지 읽기로 보인다. 틀린 것은 아래에 말로 적는다. 짝지어 고르는 화면은 없다.
// 정의가 바뀌어 옮겨 간 칸은 한 번 누르면 이어진다(미리 보기를 함께 보인다). 쌓기를 멈추고 다시 시작하는 것도 여기서 한다
import { ref, computed, onMounted } from 'vue'
import DataTalk from './DataTalk.vue'
import DataSourcePlan from './DataSourcePlan.vue'
import { call } from './dataApi.js'
const props = defineProps({ table: { type: String, required: true } })
const emit = defineEmits(['close', 'changed'])
const d = ref(null), moved = ref([]), err = ref(''), said = ref(''), busy = ref(false), talk = ref(null)
const at = `/data/tables/${encodeURIComponent(props.table)}`, day = (t) => (t && t !== true ? new Date(t).toLocaleDateString('ko-KR', { month: 'long', day: 'numeric' }) : '')
async function load() { try { d.value = await call(`${at}/source`); err.value = '' } catch (e) { err.value = e.message } }
// (what went elsewhere is looked for by a model the first time: the screen does not wait for it)
const look = () => call(`${at}/moved`).then((r) => { moved.value = r.list }).catch(() => {})
onMounted(async () => { await load(); if (d.value?.process?.keeps) look() })
const lost = computed(() => (d.value?.columns || []).filter((c) => c.stopped)), p = computed(() => d.value?.process || null)
const from = (f) => (f.case || !f.step ? null : f)
async function changed(text) { said.value = text; emit('changed'); await load(); look() }
async function state(s) { busy.value = true; err.value = ''; try { await call(`/data/processes/${p.value.id}/state`, { method: 'PUT', body: { state: s } }); await changed(s === 'on' ? '다시 쌓기 시작했어요. 멈춘 동안 끝난 단계의 값도 들어와요.' : '쌓기를 멈췄어요. 이미 쌓인 자료는 그대로 있어요.') } catch (e) { err.value = e.message } finally { busy.value = false } }
</script>
<template>
  <div class="sheet" @click.self="emit('close')"><div class="box" role="dialog" aria-label="자료가 온 곳" data-testid="data-source"><header><b><span>자료가 온 곳</span><template v-if="d"> · <span data-no-i18n>{{ d.table.label }}</span></template></b><button class="x press" aria-label="닫기" data-testid="data-source-close" @click="emit('close')">✕</button></header>
    <p v-if="err" class="say bad" role="alert" data-no-i18n>{{ err }}</p><p v-if="said" class="say" role="status">{{ said }}</p>
    <template v-if="d">
      <p v-if="p" class="note"><template v-if="p.missing">「<span data-no-i18n>{{ p.name }}</span>」 프로세스를 찾을 수 없어 값이 들어오지 않아요. <span v-if="p.since">{{ `${day(p.since)}에 멈췄어요.` }}</span></template><template v-else-if="p.state === 'off'">「<span data-no-i18n>{{ p.name }}</span>」 프로세스의 값을 쌓지 않고 멈춰 두었어요.</template><template v-else>「<span data-no-i18n>{{ p.name }}</span>」 프로세스의 단계가 끝날 때마다 값이 들어와요.</template></p>
      <p v-else class="note">사람이 직접 적는 테이블이에요. 단계에서 들어오는 값은 없어요.</p>
      <div v-for="m in moved" :key="`${m.column} ${m.step} ${m.source}`" class="card mv" data-testid="data-source-moved"><DataSourcePlan :plan="m" :ask="m.ask" @done="changed($event.suggested ? '제안을 보냈어요. 관리하는 사람이 정하면 바뀌어요.' : '바꿨어요. 「바뀐 기록」에서 되돌릴 수 있어요.')" @cancel="moved = moved.filter((x) => x !== m)" /></div>
      <ul class="cs"><li v-for="c in d.columns" :key="c.id" :class="{ off: c.stopped }" data-testid="data-source-column" :data-name="c.label"><b data-no-i18n>{{ c.label }}</b>
        <span class="fr"><template v-if="!c.from.length">사람이 적어요</template><template v-for="(f, i) in c.from" :key="i"><template v-if="i"> · </template><template v-if="from(f)">「<span data-no-i18n>{{ f.step }}</span>」 단계의 「<span data-no-i18n>{{ f.name }}</span>」</template><span v-else data-no-i18n>{{ f.name }}</span></template></span>
        <span v-if="c.stopped" class="st"><span>{{ day(c.stopped) ? `이 입력란이 없어져 ${day(c.stopped)}부터 값이 들어오지 않아요.` : '이 입력란이 없어져 값이 들어오지 않아요.' }}</span> <button v-if="p?.keeps" class="lk" data-testid="data-source-say" @click="talk?.write(`「${c.label}」은 `)">가져올 곳 말하기</button></span></li></ul>
      <template v-if="p && !p.missing"><h2>잘못된 것이 있으면 말해 주세요</h2><p class="note">{{ lost.length ? '값이 들어오지 않는 열은 어느 단계에서 값을 가져올지 적어 주세요.' : p.keeps ? '바꾸기 전에 몇 건이 달라지는지 먼저 보여 드려요.' : '적은 말은 관리하는 사람에게 제안으로 가요.' }}</p>
        <DataTalk ref="talk" plain :focus="{ id: d.table.id, label: d.table.label }" @changed="changed('')" /></template>
      <div v-if="p?.keeps && !p.missing" class="row"><button class="b press" :disabled="busy" data-testid="data-source-state" @click="state(p.state === 'on' ? 'off' : 'on')">{{ p.state === 'on' ? '쌓기 멈추기' : '다시 쌓기' }}</button><span class="note" style="margin:0">{{ p.state === 'on' ? '멈춰도 이미 쌓인 자료는 그대로 있어요.' : '멈춘 동안 끝난 단계의 값도 함께 들어와요.' }}</span></div>
    </template></div></div>
</template>
<style scoped>.cs { list-style: none; margin: 0; padding: 0; } li { display: grid; grid-template-columns: minmax(90px, 32%) 1fr; gap: 2px 12px; padding: 9px 0; border-top: 1px solid var(--hairline); font-size: 14.5px; line-height: 1.5; } li b { font-weight: 600; overflow-wrap: anywhere; } .fr { min-width: 0; overflow-wrap: anywhere; color: var(--text-secondary); } .off .fr { text-decoration: line-through; } .st { grid-column: 2; font-size: 13.5px; } .mv { margin-bottom: 12px; }</style>
