<script setup>
// 프로젝트에서 찾아낸 흐름(2026-12-07 휴대폰 녹화 · change project-process-preview — 「여기서 식별된 프로세스를 미리 좀 볼 수 있어도 좋고 …
// 마이닝된 프로세스가 발견이 된다 같은 게 어딘가 나올 수 있겠지」; server lib/projectFlow.js, spec openspec/specs/project-room 「찾아낸 흐름」):
// the steps this project's events (milestones, people joining, forks and merges, handovers, folders handed on) went through, as the model
// grouped and named them and the mining code ordered them. A step: its name and who did it (주인 · 참여자 · AI · 일정), one after another.
// 「흐름도」 unfolds the BPMN (its own 「크게 보기」 for the whole screen); the owner keeps it as a template (「틀로 저장」 — the first step: saved,
// to start a next project from later). Too few events yet: how many more. Being found: a line that says so (the room hears projectFlow when
// it is there — and once, the first time, a chip in the room: 「이 프로젝트의 진행 흐름을 찾았어요」, whose 「흐름 보기」 brings this into view).
// Where it is: under the milestones, over the people — the right column's list (ArtifactList.vue, place 'list') or the pile's box
// (ArtifactStack.vue, place 'pile').
import { ref, computed, watch, nextTick, onBeforeUnmount } from 'vue'
import Icon from './Icon.vue'
import BpmnView from './BpmnView.vue'
import { useApp } from '../stores/app.js'

const props = defineProps({ thread: { type: Object, default: null }, place: { type: String, default: 'list' } })
const app = useApp()
const id = computed(() => (props.thread?.kind === 'project' ? props.thread.id : null))
const data = ref(null)
const busy = ref(false)
const err = ref('')
const big = ref(false)
const el = ref(null)
const lit = ref(false)
let retry = null
let tries = 0

async function load() {
  const at = id.value
  clearTimeout(retry)
  if (!at) { data.value = null; return }
  const r = await app.projectFlow(at).catch(() => null)
  if (id.value !== at) return
  data.value = r
  // (found in the background: the room hears projectFlow when it is there — a find that failed says nothing, so ask again a few times)
  if (r?.finding && tries < 4) { tries += 1; retry = setTimeout(load, 12000) }
}
watch(() => [id.value, app.flowTick[id.value] || 0], () => { tries = 0; load() }, { immediate: true })
watch(id, () => { big.value = false; err.value = '' })
onBeforeUnmount(() => clearTimeout(retry))

const flow = computed(() => data.value?.flow || null)
const steps = computed(() => flow.value?.steps || [])
const ROLE = { owner: '주인', member: '참여자', ai: 'AI', schedule: '일정' }
const roleText = (r) => ROLE[r] || ROLE.member
// (one text, so the English dictionary's pattern reads it whole)
const metaText = computed(() => `사건 ${flow.value?.count || 0}개에서 찾았어요${data.value?.finding ? ' · 다시 찾는 중…' : ''}`)

async function saveTemplate() {
  if (busy.value || !id.value) return
  busy.value = true
  err.value = ''
  try {
    await app.saveFlowTemplate(id.value)
    await load()
  } catch (e) { err.value = e.message || '저장하지 못했어요.' } finally { busy.value = false }
}

// 「흐름 보기」 on the room's chip (app.showProjectFlow — the box opens as for the milestones): brought into view and lit for a moment
watch(() => app.milestonesFocus, async (f) => {
  if (!f || f.part !== 'flow' || f.threadId !== id.value || Date.now() - (f.at || 0) > 3000) return
  await nextTick()
  // (the pile's box mounts this just now: the section is there once its first read has come — waited for, a few seconds at most)
  for (let i = 0; !el.value && i < 40; i++) await new Promise((r) => setTimeout(r, 100))
  setTimeout(() => {
    el.value?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
    lit.value = true
    setTimeout(() => { lit.value = false }, 2400)
  }, 300)
}, { immediate: true })
</script>

<template>
  <section v-if="id && data" ref="el" class="pfl" :class="[`at-${place}`, { lit }]" data-test="project-flow" :data-state="data.state" :data-place="place" aria-label="이 프로젝트에서 찾아낸 흐름">
    <div class="ph">
      <Icon name="branch" :size="15" class="hi" />
      <span class="pt">찾아낸 흐름</span><small v-if="steps.length" class="pn" data-test="flow-count">{{ steps.length }}</small>
      <span class="sp" />
      <button v-if="flow" class="pb press" :aria-expanded="big" data-test="flow-open" @click="big = !big">{{ big ? '접기' : '흐름도' }}</button>
    </div>
    <ol v-if="steps.length" class="steps" data-test="flow-steps">
      <li v-for="(s, i) in steps" :key="s.key" class="st" :class="`r-${s.role}`" data-test="flow-step" :data-role="s.role" :data-key="s.key">
        <span class="sb">
          <span class="sn" data-no-i18n data-test="flow-step-name">{{ s.name }}</span>
          <small class="sr">{{ roleText(s.role) }}</small>
        </span>
        <Icon v-if="i < steps.length - 1" name="chevron" :size="11" class="arr" />
      </li>
    </ol>
    <div v-if="big && flow" class="bp" data-test="flow-bpmn"><BpmnView :xml="flow.xml" :big-xml="flow.xmlWide" :height="280" /></div>
    <p v-if="flow" class="meta" data-test="flow-meta">{{ metaText }}</p>
    <div v-if="flow && (data.canSave || data.template)" class="acts">
      <small v-if="data.template" class="tpl" data-test="flow-template"><Icon name="check" :size="12" /> 틀로 저장했어요</small>
      <span class="sp" />
      <button v-if="data.canSave" class="pb press" :disabled="busy" data-test="flow-save" @click="saveTemplate">{{ data.template ? '틀을 다시 저장' : '틀로 저장' }}</button>
    </div>
    <p v-if="!flow && data.state === 'finding'" class="empty" data-test="flow-finding">이 프로젝트의 사건에서 흐름을 찾고 있어요…</p>
    <p v-else-if="!flow && data.state === 'few' && data.need > 0" class="empty" data-test="flow-few">마일스톤 · 참여 · 포크 같은 사건이 {{ data.need }}개 더 쌓이면 흐름을 찾아 보여 드려요.</p>
    <p v-else-if="!flow && data.state === 'few'" class="empty" data-test="flow-few">마일스톤 말고도 참여 · 포크 · 인계 같은 다른 사건이 있어야 흐름을 찾아요.</p>
    <p v-else-if="!flow" class="empty" data-test="flow-rested">흐름을 아직 찾지 못했어요. 잠시 뒤에 다시 찾아요.</p>
    <small v-if="err" class="err" data-test="flow-error">{{ err }}</small>
  </section>
</template>

<style scoped>
/* a group of its own between the milestones and the people (the list's and the pile's box) */
.pfl { flex: none; display: flex; flex-direction: column; gap: 6px; min-width: 0; margin: 10px 2px 2px; padding-top: 10px; border-top: 1px solid var(--hairline, rgba(127, 127, 127, .2));
  border-radius: 4px; transition: background .4s; }
.at-pile { margin: 2px 0 8px; }
.pfl.lit { background: color-mix(in srgb, var(--color-info) 12%, transparent); }
.ph { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 0 4px; }
.hi { flex: none; color: var(--text-secondary); }
.pt { font-size: 14px; font-weight: 600; color: var(--text-primary); }
.at-list .pt { font-size: 15px; }
.pn { font-size: 12.5px; color: var(--text-tertiary); }
.sp { flex: 1; }
.pb { flex: none; display: inline-flex; align-items: center; gap: 3px; height: 28px; padding: 0 10px; border-radius: 14px; font-size: 12.5px; font-weight: 500;
  color: var(--text-primary); background: rgba(127, 127, 127, .14); }
.pb:disabled { opacity: .5; }
@media (hover: hover) { .pb:hover { background: rgba(127, 127, 127, .22); } }
/* the steps, one after another — they wrap on a narrow screen (never pushing the page sideways) */
.steps { list-style: none; margin: 0; padding: 0 4px; display: flex; flex-wrap: wrap; align-items: center; gap: 4px 2px; min-width: 0; }
.st { display: inline-flex; align-items: center; gap: 2px; min-width: 0; max-width: 100%; }
.sb { display: inline-flex; flex-direction: column; min-width: 0; max-width: 100%; padding: 4px 9px; border-radius: 10px; background: var(--field-bg, rgba(127, 127, 127, .1));
  border-left: 3px solid var(--text-tertiary); }
.sn { font-size: 12.5px; font-weight: 600; line-height: 1.3; color: var(--text-primary); overflow-wrap: anywhere; word-break: keep-all; }
.sr { font-size: 10.5px; line-height: 1.2; color: var(--text-secondary); }
.r-owner .sb { border-left-color: var(--color-info, #2f6fed); }
.r-member .sb { border-left-color: var(--color-success, #1f9d55); }
.r-ai .sb { border-left-color: #8b5cf6; }
.r-schedule .sb { border-left-color: var(--color-attention, #FF4D00); }
.arr { flex: none; color: var(--text-tertiary); }
.bp { min-width: 0; border-radius: 10px; overflow: hidden; background: var(--field-bg, rgba(127, 127, 127, .08)); }
.meta { margin: 0 6px; font-size: 11.5px; color: var(--text-tertiary); }
.acts { display: flex; align-items: center; gap: 6px; padding: 0 4px; min-width: 0; }
.tpl { display: inline-flex; align-items: center; gap: 3px; font-size: 11.5px; color: var(--text-secondary); }
.empty { margin: 0 6px; font-size: 12px; line-height: 1.45; color: var(--text-tertiary); word-break: keep-all; }
.err { margin: 0 6px; font-size: 12px; color: var(--color-error, #d33); }
</style>
