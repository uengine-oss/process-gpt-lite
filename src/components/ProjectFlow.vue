<script setup>
// 프로젝트에서 찾아낸 흐름(2026-12-07 휴대폰 녹화 · change project-process-preview — 「여기서 식별된 프로세스를 미리 좀 볼 수 있어도 좋고」;
// server lib/projectFlow.js, spec openspec/specs/project-room 「찾아낸 흐름」): the steps this project went through — the work its agent did
// (as the process mining already records it) with its milestones, the people joining, forks and merges and handovers — in the order the
// company map's mining puts them. A step: its name and who did it (주인 · 참여자 · AI · 일정). 「흐름도」 unfolds the BPMN (the map case's
// diagram, with its own 「크게 보기」). The owner sends it to the company process map (「프로세스 지도로 보내기」 — the same as saying it in
// the room: the room gets that feature's card). Too few events yet: how many more. Nothing is stored: read again when the project moves (its
// milestones, its people, its forks, a message in its room).
// Where it is: under the milestones, over the people — the right column's list (ArtifactList.vue, place 'list') or the pile's box
// (ArtifactStack.vue, place 'pile').
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import Icon from './Icon.vue'
import BpmnView from './BpmnView.vue'
import { useApp } from '../stores/app.js'

const props = defineProps({ thread: { type: Object, default: null }, place: { type: String, default: 'list' } })
const app = useApp()
const id = computed(() => (props.thread?.kind === 'project' ? props.thread.id : null))
const data = ref(null)
const busy = ref(false)
const sent = ref(false)
const err = ref('')
const big = ref(false)
let soon = null
let asked = 0

// (the diagram's XML only while 「흐름도」 is open; a newer read wins over an older one still on its way)
async function load() {
  const at = id.value
  const n = ++asked
  if (!at) { data.value = null; return }
  const r = await app.projectFlow(at, { bpmn: big.value }).catch(() => null)
  if (n === asked && id.value === at) data.value = r
}
// (the project moved: its milestones, its people, its forks, or its room — read again once things settle)
const moved = computed(() => [app.milestonesTick[id.value] || 0, app.membersTick[id.value] || 0,
  (app.forks[id.value]?.forks || []).map((f) => f.status).join(','), (app.messages[id.value] || []).length].join('|'))
watch(id, () => { big.value = false; sent.value = false; err.value = ''; data.value = null; load() }, { immediate: true })
watch(big, (open) => { if (open && !data.value?.xml) load() })
watch(moved, () => { clearTimeout(soon); soon = setTimeout(load, 1500) })
onBeforeUnmount(() => clearTimeout(soon))

const found = computed(() => data.value?.state === 'found')
const steps = computed(() => (found.value ? data.value.steps || [] : []))
const ROLE = { owner: '주인', member: '참여자', ai: 'AI', schedule: '일정' }
const roleText = (r) => ROLE[r] || ROLE.member
// (one text, so the English dictionary's pattern reads it whole)
const metaText = computed(() => `사건 ${data.value?.count || 0}개에서 찾았어요`)

async function sendToMap() {
  if (busy.value || !id.value) return
  busy.value = true
  err.value = ''
  try {
    await app.sendFlowToMap(id.value)
    sent.value = true
  } catch (e) { err.value = e.message || '보내지 못했어요.' } finally { busy.value = false }
}
</script>

<template>
  <section v-if="id && data" class="pfl" :class="`at-${place}`" data-test="project-flow" :data-state="data.state" :data-place="place" aria-label="이 프로젝트에서 찾아낸 흐름">
    <div class="ph">
      <Icon name="branch" :size="15" class="hi" />
      <span class="pt">찾아낸 흐름</span><small v-if="steps.length" class="pn" data-test="flow-count">{{ steps.length }}</small>
      <span class="sp" />
      <button v-if="found" class="pb press" :aria-expanded="big" data-test="flow-open" @click="big = !big">{{ big ? '접기' : '흐름도' }}</button>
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
    <div v-if="big && found && data.xml" class="bp" data-test="flow-bpmn"><BpmnView :xml="data.xml" :big-xml="data.xmlWide" :height="280" /></div>
    <p v-if="found" class="meta" data-test="flow-meta">{{ metaText }}</p>
    <div v-if="found && data.canSend" class="acts">
      <small v-if="sent" class="tpl" data-test="flow-sent"><Icon name="check" :size="12" /> 보낸 결과는 대화방의 카드에 나와요</small>
      <span class="sp" />
      <button class="pb press" :disabled="busy" data-test="flow-send" @click="sendToMap">프로세스 지도로 보내기</button>
    </div>
    <p v-if="!found && data.need > 0" class="empty" data-test="flow-few">에이전트가 한 일 · 마일스톤 · 참여 · 포크 같은 사건이 {{ data.need }}개 더 쌓이면 흐름을 보여 드려요.</p>
    <p v-else-if="!found" class="empty" data-test="flow-few">에이전트가 한 일이나 참여 · 포크 · 인계처럼 다른 갈래의 사건이 더 있어야 흐름을 보여 드려요.</p>
    <small v-if="err" class="err" data-test="flow-error">{{ err }}</small>
  </section>
</template>

<style scoped>
/* a group of its own between the milestones and the people (the list's and the pile's box) */
.pfl { flex: none; display: flex; flex-direction: column; gap: 6px; min-width: 0; margin: 10px 2px 2px; padding-top: 10px; border-top: 1px solid var(--hairline, rgba(127, 127, 127, .2));
  border-radius: 4px; }
.at-pile { margin: 2px 0 8px; }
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
