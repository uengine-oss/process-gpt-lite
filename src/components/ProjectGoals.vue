<script setup>
// 프로젝트 목표 — the panel's group (2026-12-26 change project-goals-alignment; server lib/projectGoals.js): how far the project is from what
// the next milestone wants, wire by wire — reached, to go, stuck (nothing on it moved for a while) — never a percentage. Between the principles
// and the milestones, in the right column's list (ArtifactList.vue, place 'list') or the pile's box (ArtifactStack.vue, place 'pile').
//   · the next milestone and its day, a strip with one segment a wire, the counts, then the wires still to go — the stuck ones first; one
//     pressed: the sheet on it (ProjectGoalsSheet.vue, mounted in App.vue: the pile's box puts itself away and the sheet stays)
//   · nothing set yet: the owner is offered the questions (「목표 정하기」), or the first set the AI found in the conversation (「살펴보기」)
//   · everyone of the project reads it; only the owner changes anything, and only in the sheet
// Its head folds it to one row — the counts (src/panelFolds.js, key goals).
import { computed, watch } from 'vue'
import Icon from './Icon.vue'
import { useApp } from '../stores/app.js'
import { isEnglish as en } from '../i18n/lang.js'
import { foldedOf } from '../panelFolds.js'
import { rowsOf, todoRows, metRows, segments, countsText, countsOf, rowWord, rowLabel, asksCount, isEmpty, rereadSeen, aboutText, msDay, msBadge } from '../goals.js'
import '../styles/goals.css'

const props = defineProps({ thread: { type: Object, default: null }, place: { type: String, default: 'list' } })
const emit = defineEmits(['go'])
const app = useApp()
const id = computed(() => (props.thread?.kind === 'project' ? props.thread.id : null))
const s = computed(() => app.goals[id.value] || null)
watch(() => [id.value, app.goalsTick[id.value] || 0, app.milestonesTick[id.value] || 0], () => { if (id.value) app.loadGoals(id.value) }, { immediate: true })

const empty = computed(() => isEmpty(s.value))
const owner = computed(() => !!s.value?.canEdit)
const rows = computed(() => rowsOf(s.value))
const todo = computed(() => todoRows(rows.value))
const met = computed(() => metRows(rows.value))
const strip = computed(() => segments(rows.value))
const next = computed(() => s.value?.next?.milestone || null)
const counts = computed(() => s.value?.next?.counts || countsOf(rows.value))
const asks = computed(() => asksCount(s.value))
const today = computed(() => s.value?.today)
const jobNow = computed(() => ({ queued: 'going', running: 'going', done: 'done', failed: 'failed' })[s.value?.job?.status] || '')
// (the goals are set and the material is being read again — or was, and what it found was not looked at yet)
const again = computed(() => (owner.value && !empty.value && s.value?.job?.kind === 'reread' && jobNow.value !== '' && !(jobNow.value !== 'going' && s.value.job.id === rereadSeen(id.value)) ? jobNow.value : ''))
// (stopped by the person: said as that, not as something that went wrong)
const halted = computed(() => s.value?.job?.status === 'failed' && s.value.job.error === 'stopped')
const about = computed(() => aboutText(s.value?.job, en))
const day = computed(() => msDay(next.value, { today: today.value, en }))
const badge = computed(() => msBadge(next.value, { today: today.value, en }))
const folded = computed(() => foldedOf('goals', { chosen: app.panelFolds.chosen, auto: props.place === 'list' ? app.panelAuto : [] }))
const bodyId = computed(() => `pgo-body-${props.place}-${id.value || ''}`)
const ICON = { stuck: 'alert', left: 'clock' }
function show(o = {}) { app.showGoals(id.value, o); emit('go') }
</script>

<template>
  <section v-if="id && s" class="pgo pgl-goals" :class="`at-${place}`" data-test="project-goals" :data-place="place" :data-owner="owner ? '1' : '0'" :data-empty="empty ? '1' : '0'" aria-label="이 프로젝트의 목표">
    <div class="ph">
      <button class="ftog press" data-test="goals-toggle" :aria-expanded="!folded" :aria-controls="bodyId" @click="app.setPanelFold('goals', !folded)">
        <Icon name="chevron" :size="12" class="fchev" :class="{ open: !folded }" />
        <Icon name="goal" :size="15" class="hi" />
        <span class="pt">목표</span><small v-if="!empty" class="pn" data-test="goals-count">{{ s.goals?.length || 0 }}</small>
        <small v-if="folded && next" class="fsum" data-no-i18n data-test="goals-summary">{{ countsText(counts, { en, short: true }) }}</small>
      </button>
      <span class="sp" />
      <button v-if="!folded && !empty" class="pb press" aria-haspopup="dialog" data-test="goals-open" @click="show()"><Icon name="expand" :size="13" /><span>전체 보기</span></button>
    </div>
    <div v-show="!folded" :id="bodyId" class="pbody" data-test="goals-body">
      <!-- nothing set yet -->
      <template v-if="empty">
        <!-- 「목표 정하기」 goes on behind, also with its window closed (server lib/projectGoalJobs.js) -->
        <button v-if="owner && jobNow && !(jobNow === 'failed' && s.draft)" class="found press" aria-haspopup="dialog" data-test="goals-job" :data-status="s.job.status" @click="show({ view: 'interview' })"><span v-if="jobNow === 'going'" class="spin" aria-hidden="true" /><Icon v-else-if="jobNow === 'failed'" :name="halted ? 'pause' : 'alert'" :size="14" /><span v-else class="spark" aria-hidden="true">✦</span><span class="ft" role="status"><span>{{ { going: '목표 초안을 준비하고 있어요…', failed: halted ? '목표 초안 만들기를 멈췄어요' : '목표 초안을 만들지 못했어요', done: '목표 초안이 준비됐어요' }[jobNow] }}</span><small v-if="jobNow === 'going' && about" data-no-i18n data-test="goals-job-about">{{ about }}</small></span><b>{{ { going: '보기', failed: halted ? '보기' : '까닭 보기', done: '살펴보기' }[jobNow] }}</b></button>
        <template v-else-if="owner && s.draft">
          <button class="found press" aria-haspopup="dialog" data-test="goals-draft" @click="show({ view: typeof s.draft === 'object' ? 'draft' : 'interview' })"><span class="spark" aria-hidden="true">✦</span><span class="ft">대화에서 목표 초안을 찾았어요</span><b>살펴보기</b></button>
          <button class="ln own" aria-haspopup="dialog" data-test="goals-start" @click="show({ view: 'interview' })">처음부터 정하기</button>
        </template>
        <template v-else>
          <p v-if="s.filling" class="none" role="status" data-test="goals-filling">대화에서 목표를 찾고 있어요…</p>
          <p v-else class="none" data-test="goals-empty">{{ owner ? '무엇을 이루려는 프로젝트인지 정하면, 어디까지 갖췄는지 여기에 보여요.' : '아직 정한 목표가 없어요. 주인이 정하면 여기에 보여요.' }}</p>
          <button v-if="owner" class="b go wide press" aria-haspopup="dialog" data-test="goals-start" @click="show({ view: 'interview' })">목표 정하기</button>
        </template>
      </template>
      <div v-else class="nx">
        <template v-if="next">
          <p class="nxt"><span class="nl">다음 마일스톤까지</span><b data-no-i18n data-test="goals-next">{{ day }} {{ next.title }}</b><small data-no-i18n data-test="goals-dday">{{ badge }}</small></p>
          <span class="pips" aria-hidden="true" data-test="goals-strip"><i v-for="x in strip" :key="x.id" :class="x.status" /></span>
          <p class="nxs" data-no-i18n data-test="goals-counts">{{ countsText(counts, { en }) }}</p>
          <button v-for="r in todo" :key="r.id" class="nr press" :class="r.status" aria-haspopup="dialog" :aria-label="rowLabel(r, en)" data-test="goals-row" :data-status="r.status" :data-wire="r.id" data-no-i18n @click="show({ wire: r.id })">
            <Icon :name="ICON[r.status]" :size="14" /><span class="nm"><b>{{ r.title }}</b><small>{{ en ? `to “${r.wantName}”` : `「${r.wantName}」까지` }}</small></span><em>{{ rowWord(r, en) }}</em></button>
          <p v-if="met.length" class="nxd"><Icon name="check" :size="13" /><span data-no-i18n data-test="goals-met">{{ en ? 'Reached' : '갖춤' }} · {{ met.map((r) => r.title).join(', ') }}</span></p>
        </template>
        <!-- (no milestone ahead wants a level: where each wire is, and why there is nothing to measure against) -->
        <template v-else>
          <p class="none" data-test="goals-no-next">앞으로 올 마일스톤에 맞춘 단계가 없어요. 지금 단계만 보여요.</p>
          <button v-for="r in rows" :key="r.id" class="nr press" aria-haspopup="dialog" :aria-label="rowLabel(r, en)" data-test="goals-row" :data-status="r.status" :data-wire="r.id" data-no-i18n @click="show({ wire: r.id })"><span class="nm"><b>{{ r.title }}</b></span><em>{{ r.levelName || (en ? 'Not started' : '첫 단계 전') }}</em></button>
        </template>
      </div>
      <button v-if="again" class="found press" aria-haspopup="dialog" data-test="goals-again-job" :data-status="s.job.status" @click="show()"><span v-if="again === 'going'" class="spin" aria-hidden="true" /><Icon v-else-if="again === 'failed'" :name="halted ? 'pause' : 'alert'" :size="14" /><span v-else class="spark" aria-hidden="true">✦</span><span class="ft" role="status"><span>{{ { going: '자료를 다시 읽고 있어요…', failed: halted ? '자료 다시 읽기를 멈췄어요' : '자료를 다시 읽지 못했어요', done: '자료를 다시 읽었어요' }[again] }}</span><small v-if="again === 'going' && about" data-no-i18n data-test="goals-job-about">{{ about }}</small></span><b>{{ { going: '보기', failed: halted ? '보기' : '까닭 보기', done: '찾은 것 보기' }[again] }}</b></button>
      <button v-if="!empty && asks" class="ask press" aria-haspopup="dialog" data-test="goals-asks" @click="show()"><span aria-hidden="true">✦</span><span data-no-i18n>{{ en ? `${asks} to confirm` : `확인할 것 ${asks}개` }}</span><small v-if="!owner">주인이 확인해요</small><Icon name="chevron" :size="12" class="go2" /></button>
    </div>
  </section>
</template>

<style scoped>
/* a group of its own between the principles and the milestones (as ProjectMilestones.vue) */
.pgo { flex: none; display: flex; flex-direction: column; gap: 4px; min-width: 0; margin: 10px 2px 2px; padding-top: 10px; border-top: 1px solid var(--hairline); }
.at-pile { margin: 2px 0 8px; }
.pgo:first-child { margin-top: 0; padding-top: 0; border-top: 0; }
.ph { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 0 4px; }
.ftog { flex: 0 1 auto; min-width: 0; display: flex; align-items: center; gap: 6px; height: 28px; margin-left: -4px; padding: 0 8px 0 4px; border-radius: 14px; text-align: left; color: var(--text-primary); }
.fchev { flex: none; color: var(--text-tertiary); transition: rotate .2s; }
.fchev.open { rotate: 90deg; }
.hi { flex: none; color: var(--text-secondary); }
.pt { flex: none; font-size: 14px; font-weight: 600; white-space: nowrap; }
.at-list .pt { font-size: 15px; }
.pn { flex: none; font-size: 12.5px; color: var(--text-tertiary); }
.fsum { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: 12px; font-weight: 500; color: var(--text-secondary); }
.sp { flex: 1; }
.pb { flex: none; display: inline-flex; align-items: center; gap: 4px; height: 28px; padding: 0 10px 0 8px; border-radius: 14px; font-size: 12.5px; font-weight: 500; color: var(--text-primary); background: rgba(127, 127, 127, .14); }
@media (hover: hover) { .pb:hover, .ftog:hover { background: rgba(127, 127, 127, .22); } .nr:hover { background: rgba(127, 127, 127, .14); } }
.pbody { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.none { margin: 2px 6px 4px; font-size: 12.5px; line-height: 1.5; color: var(--g-soft); }
.nx { padding: 10px; border-radius: 16px; background: var(--field-bg); }
.nx .none { margin: 0 2px 6px; }
.nxt { margin: 0 2px 8px; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 1px 8px; align-items: baseline; font-size: 12px; color: var(--g-soft); }
.nxt .nl { grid-column: 1 / -1; }
.nxt b { font-size: 14px; font-weight: 600; line-height: 1.4; color: var(--text-primary); overflow-wrap: anywhere; }
.nxt small { font-size: 12.5px; font-weight: 600; font-variant-numeric: tabular-nums; }
.pips { display: flex; gap: 3px; margin: 0 2px; }
.pips i { flex: 1; height: 7px; border-radius: 4px; background: rgba(127, 127, 127, .34); }
.pips .met { background: var(--ink); }
.pips .stuck { background: var(--g-stuck-bead); }
.nxs { margin: 7px 2px 6px; font-size: 13px; font-weight: 600; color: var(--g-soft); }
.nr { width: 100%; display: flex; align-items: center; gap: 8px; min-height: 40px; padding: 4px 8px; border-radius: 12px; text-align: left; color: var(--text-primary); }
.nr > svg { flex: none; color: var(--g-soft); }
.nm { flex: 1; min-width: 0; }
.nm b { display: block; font-size: 13px; font-weight: 600; overflow-wrap: anywhere; }
.nm small { font-size: 12px; color: var(--g-soft); }
.nr em { flex: none; max-width: 50%; font-style: normal; font-size: 12px; font-weight: 600; color: var(--g-soft); text-align: right; }
.nr.stuck { background: var(--g-stuck-bg); }
.nr.stuck > svg, .nr.stuck em { color: var(--g-stuck); }
.nxd { display: flex; align-items: flex-start; gap: 6px; margin: 6px 8px 0; font-size: 12.5px; line-height: 1.45; color: var(--g-soft); }
.nxd svg { flex: none; margin-top: 2px; }
.ask, .found { display: flex; align-items: center; gap: 6px; min-height: 34px; padding: 4px 12px; border-radius: 17px; text-align: left; font-size: 13px; font-weight: 600; color: var(--g-ai); background: var(--g-ai-bg); }
.ask small { font-weight: 400; font-size: 12px; }
.ask .go2 { margin-left: auto; flex: none; }
.found { font-weight: 500; line-height: 1.4; color: var(--text-primary); padding: 9px 12px; }
.found .spark, .found b { flex: none; color: var(--g-ai); }
.found .ft { flex: 1; min-width: 0; }
.found .ft small { display: block; font-size: 12px; color: var(--g-soft); }
.own { align-self: flex-start; margin: 0 8px; font-size: 12.5px; }
@media (max-width: 760px) { .ftog, .pb { height: 34px; border-radius: 17px; } .nr { min-height: 46px; } .ask { min-height: 40px; border-radius: 20px; } }
</style>
