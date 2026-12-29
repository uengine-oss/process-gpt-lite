<script setup>
// 다시 읽기 (its owner's, once the goals are set): the talk and the documents read again at the server (lib/projectGoalJobs.js kind reread) — it may take
// minutes. Closing the sheet stops nothing, and opened again it goes on from where it is; what is being read is said. What it found is not on the board yet:
// 「보드에서 미리 보기」 lays it there (lay: the sheet's, onto ProjectBoard), each can be left out here, and only what is left is saved with the board's own 「저장」.
// held: which of them are on the board now (foundKey). saved(): the sheet, after such a save
import { computed, onBeforeUnmount, ref } from 'vue'
import Icon from '../Icon.vue'
import ReadNotes from './ReadNotes.vue'
import { useGoals } from './ctx.js'
import { readingSteps, aboutText, sinceText, foundOf, stillNew, chosenOf, foundKey, rereadSeen, setRereadSeen, placeText } from '../../goals.js'
import { layOps } from '../../goalsBoard.js'

const props = defineProps({ board: { type: Object, required: true }, held: { type: Array, default: () => [] }, busy: Boolean, lay: { type: Function, required: true } })
const emit = defineEmits(['ops', 'milestone'])
const { app, id, en, canGo, go } = useGoals()
const job = ref(null)
const err = ref('')
const asking = ref(false)
const looking = ref(false)       // what was found is on the board to choose from
const seen = ref(rereadSeen(id))
function putAway() { seen.value = job.value?.id || ''; looking.value = false; setRereadSeen(id, seen.value); app.loadGoals(id) }

const live = computed(() => ['queued', 'running'].includes(job.value?.status))
const steps = computed(() => readingSteps(job.value, en))
const waited = computed(() => [aboutText(job.value, en), sinceText(job.value, en)].filter(Boolean).join(' · '))
const ready = computed(() => job.value?.status === 'done' && job.value.id !== seen.value)
const found = computed(() => foundOf(job.value?.result))
// (once on the board they are held against the board they were laid on: what is saved of them is no reason to say the rest are new)
const ops = computed(() => (ready.value ? stillNew(props.board, job.value.result?.ops) : []))
const rows = computed(() => { const r = layOps(props.board, ops.value, { owner: true }), text = new Map(r.changes.map((c) => [r.ops[c.i], en ? c.en : c.ko])); return ops.value.map((op) => ({ key: foundKey(op), text: text.get(op), from: op.found || op.from || null })).filter((x) => x.text) })
const nothing = computed(() => !rows.value.length && !found.value.conflicts.length && !found.value.unplaced.length)

let timer = null, gone = false, misses = 0
function show(j) {
  if (gone) return
  job.value = j?.kind === 'reread' ? j : null
  clearTimeout(timer)
  if (live.value) timer = setTimeout(look, (j.seconds || 0) > 60 ? 4000 : 1500)
}
async function look() {
  try { const j = await app.goalsJob(id); misses = 0; show(j) } catch (e) { if (gone) return; if (++misses > 8) err.value = e.message || '어디까지 읽었는지 확인하지 못했어요.'; else timer = setTimeout(look, 4000) }
}
async function start() {
  if (asking.value) return
  asking.value = true; err.value = ''
  try { show(await app.startGoalsJob(id, { kind: 'reread' })); app.loadGoals(id) } catch (e) { err.value = e.message || '다시 읽기를 시작하지 못했어요. 잠시 뒤 다시 해 주세요.' } finally { asking.value = false }
}
// (the server says when it has stopped: until then stopping is what it says)
async function halt() { err.value = ''; try { show(await app.stopGoalsJob(id)) } catch (e) { err.value = e.message || '멈추지 못했어요. 잠시 뒤 다시 해 주세요.' } }
look()
onBeforeUnmount(() => { gone = true; clearTimeout(timer) })

const put = (keys) => props.lay(chosenOf(ops.value, keys))
function open() { looking.value = true; put(rows.value.map((x) => x.key)) }
const flip = (k) => put(props.held.includes(k) ? props.held.filter((x) => x !== k) : [...props.held, k])
function leave() { if (looking.value) put([]); putAway() }
defineExpose({ saved: () => { if (looking.value) putAway() } })
</script>

<template>
  <section class="rr" :class="{ rbx: job && (live || ready || job.status === 'failed') }" aria-label="자료 다시 읽기" data-test="goals-reread-box" :data-status="job?.status || ''">
    <template v-if="live">
      <p class="rhd" role="status"><span class="spin" aria-hidden="true" /><b>자료를 다시 읽고 있어요</b><small v-if="waited" data-no-i18n data-test="reread-since">{{ waited }}</small></p>
      <ol><li v-for="(x, n) in steps" :key="n" :class="x.state" data-test="reread-step" :data-state="x.state"><Icon v-if="x.state === 'done'" name="check" :size="13" /><i v-else aria-hidden="true" /><span data-no-i18n>{{ x.text }}</span></li></ol>
      <p class="rstp"><small>창을 닫아도 계속 읽어요. 다시 열면 이어서 볼 수 있어요.</small><button type="button" class="b press" :disabled="job.stopping" data-test="reread-halt" @click="halt">{{ job.stopping ? '멈추는 중이에요…' : '멈추기' }}</button></p>
    </template>
    <template v-else-if="ready">
      <p class="rhd"><span class="rsk" aria-hidden="true">✦</span><b v-if="rows.length" data-no-i18n data-test="reread-count">{{ en ? `${rows.length} found that the board does not have` : `보드에 없는 것 ${rows.length}가지를 찾았어요` }}</b><b v-else>보드에 새로 더할 것은 없어요</b>
        <span class="rbs"><button v-if="rows.length && !looking" type="button" class="b go press" :disabled="busy" data-test="reread-lay" @click="open">보드에서 미리 보기</button><button type="button" class="b press" :disabled="busy" data-test="reread-leave" @click="leave">{{ nothing ? '확인' : '치우기' }}</button></span></p>
      <p v-if="found.unread.length" class="note warn" data-test="reread-partial">자료를 다 읽지는 못해서 읽은 데까지만 찾았어요.</p>
      <template v-if="looking"><p class="note">뺄 것은 선택을 풀어 주세요. 「저장」을 누르면 고른 것만 보드에 남아요.</p>
        <ul class="rpk" data-test="reread-list"><li v-for="x in rows" :key="x.key"><label><input type="checkbox" :checked="held.includes(x.key)" :disabled="busy" data-test="reread-pick" @change="flip(x.key)" /><span data-no-i18n>{{ x.text }}</span></label>
          <small v-if="x.from" data-no-i18n>{{ placeText(x.from, en) }}</small><button v-if="canGo(x.from)" type="button" class="ln" @click="go(x.from)">원문 보기</button></li></ul></template>
      <ReadNotes :found="found" :board="board" :busy="busy" @ops="emit('ops', $event)" @milestone="emit('milestone')" />
    </template>
    <template v-else>
      <p v-if="job?.status === 'failed'" class="bad" role="alert" data-test="reread-fail" data-no-i18n>{{ job.error?.text }}</p>
      <p class="ridle"><button type="button" class="b press" :disabled="asking" data-test="reread-start" @click="start"><span v-if="asking" class="spin" /><Icon v-else name="refresh" :size="14" /><span>{{ job?.status === 'failed' ? '다시 하기' : '자료 다시 읽기' }}</span></button><small>새로 나온 대화와 문서에서 보드에 없는 것만 찾아요.</small></p>
    </template>
    <p v-if="err" class="bad" role="alert" data-test="reread-error">{{ err }}</p>
  </section>
</template>

<style scoped>
.rr { display: flex; flex-direction: column; gap: 6px; margin-bottom: 10px; }
.rbx { padding: 12px 14px; border: 1px solid var(--g-line); border-radius: 14px; }
.rhd, .ridle, .rstp { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 9px; margin: 0; font-size: 14px; }
.rhd b { font-weight: 600; }
.rhd .rsk { color: var(--g-ai); }
.rhd small, .ridle small, .rstp small { font-size: 12.5px; color: var(--g-soft); }
.rbs { display: flex; gap: 6px; margin-left: auto; }
ol { list-style: none; margin: 0; padding: 0 0 0 2px; display: flex; flex-direction: column; gap: 5px; font-size: 13.5px; }
ol li { display: flex; align-items: center; gap: 9px; color: var(--g-soft); overflow-wrap: anywhere; }
ol li > :first-child { flex: none; width: 12px; }
ol li > :last-child { min-width: 0; }
ol i { height: 12px; box-sizing: border-box; border: 2px solid var(--g-line); border-radius: 50%; }
ol .now { color: var(--text-primary); font-weight: 500; }
ol .now i { border-color: var(--text-primary); }
.rpk { list-style: none; margin: 0; padding: 0; max-height: 300px; overflow: auto; }
.rpk li { display: flex; flex-wrap: wrap; align-items: center; gap: 0 10px; padding: 5px 0; border-top: 1px solid var(--hairline); font-size: 13.5px; }
.rpk label { flex: 1 1 320px; min-width: 0; display: flex; align-items: flex-start; gap: 8px; min-height: 28px; padding-top: 4px; box-sizing: border-box; line-height: 1.45; cursor: pointer; overflow-wrap: anywhere; }
.rpk input { flex: none; margin: 2px 0 0; width: 16px; height: 16px; }
.rpk small { font-size: 12.5px; color: var(--g-soft); overflow-wrap: anywhere; }
@media (max-width: 760px) { .rbs { margin-left: 0; } .rpk label { min-height: 38px; } }
</style>
