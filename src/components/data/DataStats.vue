<script setup>
// 저장한 통계: 볼 때마다 지금 자료로 다시 센다. 카드마다 따로 기다리고 다시 센다. 치운 것은 30일 동안 되살릴 수 있다.
// process: 그 프로세스의 테이블이나 건을 쓰는 통계만(보드의 「회사 자료 · 통계」, DG-01)
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import DataAnswer from './DataAnswer.vue'
import { call, counting } from './dataApi.js'
const props = defineProps({ process: { type: String, default: null }, title: { type: String, default: '' } })
const emit = defineEmits(['ask', 'all'])
const list = ref(null), away = ref([]), runs = ref({}), err = ref(''), more = ref(false)
const shown = computed(() => (list.value || []).filter((s) => !props.process || s.processes?.includes(props.process)))
let off = false
async function load() {
  try { const r = await call('/data/stats'); if (off) return; list.value = r.list; away.value = r.away; err.value = '' } catch (e) { err.value = e.message; return }
  fill()
}
// three at a time: a browser holds few connections to one server, and the rest of the screen needs some. The others say they are waiting
const queue = []
let going = 0
function fill() {
  for (const s of shown.value) if (s.plan && !runs.value[s.id]) { const c = counting(); c.hold({ plan: s.plan, connection: s.connection ?? null, saved: s.id }); runs.value = { ...runs.value, [s.id]: c }; queue.push(c) }
  next()
}
function next() {
  while (!off && going < 3 && queue.length) { const c = queue.shift(); if (!c.held) continue; going++; c.again().finally(() => { going--; next() }) }
}
const quit = (id) => { runs.value[id]?.stop(); const { [id]: _, ...rest } = runs.value; runs.value = rest }
onMounted(load)
watch(() => props.process, fill)
onBeforeUnmount(() => { off = true; for (const c of Object.values(runs.value)) c.stop() })
async function put(s) { s.err = ''; try { await call(`/data/stats/${s.id}`, { method: 'DELETE' }); quit(s.id); s.gone = true; away.value = [{ ...s, put_away_at: new Date().toISOString() }, ...away.value] } catch (e) { s.err = e.message } }
async function back(s) { s.err = ''; try { await call(`/data/stats/${s.id}/back`, { method: 'POST' }); await load() } catch (e) { s.err = e.message } }
const left = (s) => Math.max(1, 30 - Math.floor((Date.now() - new Date(s.put_away_at)) / 86400000))
defineExpose({ load })
</script>

<template>
  <div data-testid="data-stats"><p v-if="err" class="say bad" role="alert" data-no-i18n>{{ err }}</p>
    <p v-if="process" class="say fl" data-testid="data-stats-only"><span v-if="title">「<span data-no-i18n>{{ title }}</span>」의 통계만 보여요.</span><span v-else>이 프로세스의 통계만 보여요.</span> <button class="lk" data-testid="data-stats-all" @click="emit('all')">모두 보기</button></p>
    <div v-if="list && !shown.length" class="empty"><b>{{ process ? '이 프로세스에 관해 저장한 통계가 없어요' : '저장한 통계가 없어요' }}</b>「고객별 인시던트 수」처럼 말로 물어보고 저장하면 여기에 모여요.<br /><button class="b press" style="margin-top:12px" @click="emit('ask')">물어보기</button></div>
    <div class="g"><article v-for="s in shown" :key="s.id" class="card" :data-testid="s.gone ? 'data-saved-gone' : 'data-saved'" :data-name="s.name">
      <div v-if="s.gone" class="gn" role="status"><b data-no-i18n>{{ s.name }}</b><span>회사 사람 모두의 목록에서 치웠어요. 30일 뒤에 완전히 지워져요.</span><button class="b sm press" data-testid="data-saved-back" @click="back(s)">되살리기</button></div>
      <template v-else><DataAnswer v-if="runs[s.id]" :s="runs[s.id]" :name="s.name" /><template v-else><b data-no-i18n>{{ s.name }}</b><p class="note" data-no-i18n>{{ s.problem || '…' }}</p></template><button v-if="s.mine" class="lk pt" :aria-label="`「${s.name}」 치우기`" data-testid="data-saved-put" @click="put(s)">치우기</button></template>
      <p v-if="s.err" class="note bad" role="alert" data-no-i18n>{{ s.err }}</p></article></div>
    <section v-if="away.length" class="aw"><button class="lk" :aria-expanded="more" data-testid="data-away" @click="more = !more">{{ `치운 통계 (${away.length})` }}</button>
      <div v-if="more" class="card"><p class="note">치운 통계는 30일 동안 되살릴 수 있어요. 그 뒤에는 완전히 지워져 되살릴 수 없어요.</p>
        <ul><li v-for="s in away" :key="s.id" data-testid="data-away-row"><span class="n" data-no-i18n>{{ s.name }}</span><small>{{ `${left(s)}일 뒤 완전히 삭제` }}</small><button v-if="s.mine !== false" class="b sm press" :aria-label="`「${s.name}」 되살리기`" data-testid="data-away-back" @click="back(s)">되살리기</button><p v-if="s.err" class="note bad" role="alert" data-no-i18n>{{ s.err }}</p></li></ul></div></section></div>
</template>

<style scoped>
.g { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 360px), 1fr)); gap: 12px; align-items: start; } .g .card { min-width: 0; } .g b { overflow-wrap: anywhere; } .pt { color: var(--text-secondary); font-size: 12.5px; margin-top: 6px; }
.fl { display: flex; flex-wrap: wrap; gap: 4px 12px; align-items: center; } .fl > span { flex: 0 1 auto; } .gn { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 10px; font-size: 14px; } .gn b { flex: 1 0 100%; font-weight: 600; } .gn > span { flex: 1; min-width: 140px; color: var(--text-secondary); }
.aw { margin-top: 18px; } .aw > .lk { color: var(--text-secondary); } .aw .card { margin-top: 6px; } .aw .note { margin: 0 0 4px; } ul { list-style: none; margin: 0; padding: 0; } li { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; padding: 8px 0; border-top: 1px solid var(--hairline); font-size: 14.5px; } .n { flex: 1 1 110px; min-width: 0; overflow-wrap: anywhere; } small { color: var(--text-secondary); font-size: 12.5px; } .bad { color: var(--color-error); }
@media (max-width: 760px) { .pt, .fl .lk, .aw > .lk { min-height: 40px; min-width: 44px; text-align: left; } }
</style>
