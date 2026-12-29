<script setup>
// 프로젝트의 정보(원칙 · 마일스톤 · 목표)가 바뀌었다는 칩 (change project-goals-alignment). 칩의 행은 바뀐 기록을 가리키기만 한다(content.projectChange =
// { changeId } — server lib/projectStore.js): 글과 「되돌리기」는 그 기록에서 읽고(GET /threads/:id/project-changes — 되돌릴 수 있는 사람인지도 서버가 답한다),
// 그 모듈이 바뀌었다는 소식이 오면 다시 읽는다. 「되돌리기」는 모듈마다의 길로(목표 보드에 저장한 계획은 보드의 길로 — 맡은 사람도 되돌린다), 「… 보기」는 그 모듈의 화면으로.
import { computed, ref, watch } from 'vue'
import Icon from './Icon.vue'
import { useApp } from '../stores/app.js'
import { api } from '../api.js'
import { isEnglish } from '../i18n/lang.js'

const props = defineProps({ msg: { type: Object, required: true } })
const app = useApp()
const tid = computed(() => props.msg.thread_id)
const id = computed(() => props.msg.content?.projectChange?.changeId)
const change = computed(() => app.changes[id.value])
const goals = { test: 'goals', icon: 'goal', see: '목표 보기', open: () => app.showGoals(tid.value), undo: (body) => (change.value.kind === 'plan' ? app.revertBoard(tid.value, body) : app.revertGoals(tid.value, body)) }
const KINDS = {
  principles: { test: 'plan', icon: 'plan', see: '원칙 보기', open: () => { app.planOpen = tid.value }, undo: (body) => api(`/threads/${tid.value}/note/undo`, { method: 'POST', body }) },
  milestones: { test: 'milestone', icon: 'calendar', see: '마일스톤 보기', open: () => app.showMilestones(tid.value), undo: (body) => app.revertMilestone(tid.value, body) },
  goals, alphas: goals, stakeholders: goals,
}
const kind = computed(() => KINDS[change.value?.subject] || null)
const read = () => { if (id.value) app.readChange(tid.value, id.value) }
watch(() => [id.value, app.planTick[tid.value], app.milestonesTick[tid.value], app.goalsTick[tid.value], app.membersTick[tid.value]], read, { immediate: true })
// (not there to read — the room was taken away meanwhile, or no answer)
const gone = isEnglish ? "What changed in this project couldn't be read." : '바뀐 내용을 불러오지 못했어요.'

const busy = ref(false)
const err = ref('')
async function undo() {
  busy.value = true
  err.value = ''
  try { await kind.value.undo({ chipId: props.msg.id }) } catch (e) { err.value = e.message } finally { busy.value = false; read() }
}
// 「지금 반영하기」(server lib/projectNote.js offerApply): words kept as a principle only, with a document open or an output just made — they can run
// now. The state is on the chip's row (projectChange.apply), which comes back on the live line when the server takes it
const apply = computed(() => props.msg.content?.projectChange?.apply?.state)
async function applyNow() {
  busy.value = true
  err.value = ''
  try { await app.applyPlan(tid.value, props.msg.id) } catch (e) { err.value = e.message } finally { busy.value = false }
}
</script>

<template>
  <div class="chip" :data-testid="kind ? `${kind.test}-change` : 'project-change'" :aria-busy="change === undefined">
    <Icon :name="kind?.icon || 'check'" :size="16" />
    <span class="ct" :data-testid="kind ? `${kind.test}-change-text` : 'project-change-text'" data-no-i18n>{{ change ? change.text : change === null ? gone : '…' }}</span>
    <span v-if="kind" class="pacts">
      <small v-if="change.reverted" class="pdone" :data-testid="`${kind.test}-change-undone`">되돌렸어요</small>
      <!-- (the first fill of the principles is not taken back from its chip) -->
      <button v-else-if="change.revertable && change.kind !== 'backfill'" class="pbtn press" :disabled="busy" :data-testid="`${kind.test}-change-undo`" @click="undo">되돌리기</button>
      <button class="pbtn press" :data-testid="`${kind.test}-change-open`" @click="kind.open">{{ kind.see }}</button>
      <small v-if="apply === 'applied'" class="pdone" data-testid="plan-change-applied">반영을 시작했어요</small>
      <button v-else-if="apply === 'offered'" class="pbtn press pgo" :disabled="busy" data-testid="plan-change-apply" @click="applyNow">지금 반영하기</button>
    </span>
    <small v-if="err" class="aerr" role="alert">{{ err }}</small>
  </div>
</template>

<style scoped>
/* the same look as Message.vue's .chip.planchg */
.ct { flex: 1 1 180px; min-width: 0; word-break: keep-all; overflow-wrap: anywhere; line-height: 1.4; }
.chip > :deep(svg) { flex: none; }
.pacts { display: inline-flex; flex-wrap: wrap; gap: 6px; margin-left: auto; }
.pbtn { height: 28px; padding: 0 11px; border-radius: 14px; background: var(--cell-bg); color: var(--text-primary); font-size: 12.5px; white-space: nowrap; }
.pbtn:disabled { opacity: .5; }
.pbtn.pgo { background: var(--ink); color: var(--ink-inverse); font-weight: 600; }
.pdone { align-self: center; color: var(--text-tertiary); font-size: 12.5px; }
.aerr { flex-basis: 100%; margin: 0; font-size: 12.5px; color: var(--color-error); }
</style>
