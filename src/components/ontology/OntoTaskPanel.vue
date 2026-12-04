<script setup>
// 일 하나: 메일 · 채팅에서 불린 다른 이름, 메일에 오간 양식, 일 정의(SKILL.md 모양, kind: task)와 고정.
// 정의 편집 · 양식에서 초안 · 고정은 관리자만. hideHeader: 바깥 틀(SidePanel)이 이름을 보일 때 이름 줄을 빼고 태그만.
// 방법 후보(v0.3 §10, OntoWays): 같은 일을 사람마다 다르게 하는 방법 — 고른 방법이 스킬이 되면 정의를 다시 불러온다.
// 순서(녹화 rec-1815 「중요한 건 얘에 대한 설정 · 실제 일을 어떻게 할 건지」): 일하는 방법(누가 · 에이전트 — 레인에서 / 이 일만 · 스킬 ·
// 템플릿 폴더) → 무조건 하는 일(고정)과 그 뜻 → 양식 → 체크포인트(완료 기준 — 목록 하나, OntoStepSettings) → AI 판단 · 근거 · 다른 이름 · 방법 후보 →
// 접힌 「일 정의 원문」(이 기기에 열림 상태 기억). 레인 설정은 레인 시트(OntoLaneSheet)에서 — emit lane(role).
// procKey: 지금 고른 프로세스(그 프로세스의 레인을 읽는다 — GET /ontology/processes/:proc/lanes). call: 개발용 가짜 응답(?mock=…)을 쓸 때.
// emits changed({kind:'definition'|'pin'|'skill'|'settings', ...}) · lane(role)
import { ref, computed, watch } from 'vue'
import { safeMarkdown } from '../../safeMarkdown.js'
import { api as realApi } from '../../api.js'
import { HOW_KO } from './fmt.js'
import OntoWhenReason from './OntoWhenReason.vue'
import OntoWays from './OntoWays.vue'
import OntoEvidence from './OntoEvidence.vue'
import OntoTaskAi from './OntoTaskAi.vue'
import OntoForms from './OntoForms.vue'
import OntoSkillView from './OntoSkillView.vue'
import OntoTaskAgent from './OntoTaskAgent.vue'
import OntoStepSettings from './OntoStepSettings.vue'
import Icon from '../Icon.vue'
import { ACT_KO, RUNNER_KO, AUTONOMY_KO, validFromOf, dayKo, EUL } from './ontoText.js'
import { modeKo, laneBadge, readOpen, writeOpen, stepRunner, laneOfTask } from './formal.js'

const props = defineProps({ taskKey: { type: String, required: true }, admin: Boolean, hideHeader: Boolean, procKey: { type: String, default: '' }, call: { type: Function, default: null } })
const emit = defineEmits(['changed', 'lane'])
const api = (...a) => (props.call || realApi)(...a)
const d = ref(null)
const err = ref('')
const loading = ref(true)
const mode = ref('view')
const text = ref('')
const note = ref('')
const busy = ref('')
const fields = ref('')
const allLabels = ref(false)
const pick = ref('')
// 스킬 열어 보기: {name} 또는 {format: {task, form}} · 이 일이 쓰는 양식(OntoForms 가 알려 준다 — 형식 규칙도 스킬로 열린다)
const skillOpen = ref(null)
const usedForm = ref('')

async function load() {
  loading.value = true; err.value = ''; note.value = ''; fields.value = ''
  try {
    d.value = await api(`/ontology/tasks/${encodeURIComponent(props.taskKey)}`)
    text.value = d.value.definition || ''
    pick.value = withFile.value[0]?.pick || ''
    mode.value = 'view'
  } catch (e) { err.value = e.message; d.value = null } finally { loading.value = false }
}
watch(() => props.taskKey, load, { immediate: true })
// 이 일의 레인(그 프로세스에서 이 일의 역할): 누가 · 에이전트 순서 · 템플릿 폴더
const lanes = ref(null)
async function loadLanes() {
  lanes.value = null
  if (!props.procKey) return
  try { lanes.value = await api(`/ontology/processes/${encodeURIComponent(props.procKey)}/lanes`) } catch { lanes.value = null }
}
watch(() => props.procKey, loadLanes, { immediate: true })
defineExpose({ reload: () => { load(); loadLanes() } })
const t = computed(() => d.value?.task || {})
const p = computed(() => d.value?.parsed || {})
// 일 이름과 똑같은 말은 「다른 이름」이 아니다. 개인 습관의 원래 말(act habit)은 회사 화면에 보이지 않는다(design-v0.3 §3.4)
const labels = computed(() => (d.value?.labels || []).filter((l) => l.raw && l.act !== 'habit' && l.raw.trim() !== String(d.value?.task?.key || '').trim()))
const shownLabels = computed(() => (allLabels.value ? labels.value : labels.value.slice(0, 3)))
// 메일 첨부 이름은 고객마다 달라(견적서_달빛커피.xlsx · 견적서_한빛치과.xlsx …) 같은 양식 파일이면 한 줄로 모은다.
// pick: 초안 만들기에 넘길 이름(서버 templates 의 name 중 하나)
const templates = computed(() => {
  const g = new Map()
  for (const x of d.value?.templates || []) {
    const k = x.file || x.name
    const cur = g.get(k)
    if (cur) { cur.seen += x.seen || 0; cur.variants += 1 } else g.set(k, { ...x, name: x.file ? x.file.split('/').pop() : x.name, pick: x.name, seen: x.seen || 0, variants: 1 })
  }
  return [...g.values()].sort((a, b) => b.seen - a.seen)
})
const allTpl = ref(false)
const shownTemplates = computed(() => (allTpl.value ? templates.value : templates.value.slice(0, 3)))
const withFile = computed(() => templates.value.filter((x) => x.file))
const hasDef = computed(() => !!(d.value?.definition || '').trim())
const dirty = computed(() => text.value !== (d.value?.definition || ''))
const kindOfFile = (type) => ({ xlsx: 'xls', docx: 'doc', hwpx: 'hwp', pptx: 'ppt' }[type] || 'etc')
// (raw HTML in it reads as text; only plain document elements reach the page — src/safeMarkdown.js)
const md = (s) => safeMarkdown(s, { html: 'text' })
const outName = (o) => (typeof o === 'string' ? o : [o.name, o.format].filter(Boolean).join(' · '))

async function draft() {
  busy.value = 'draft'; err.value = ''; note.value = ''
  try {
    const r = await api(`/ontology/tasks/${encodeURIComponent(props.taskKey)}/draft`, { method: 'POST', body: pick.value ? { template: pick.value } : {} })
    text.value = r.definition || ''
    fields.value = r.fields || ''
    mode.value = 'edit'
    note.value = r.template ? `「${r.template.file ? r.template.file.split('/').pop() : r.template.name}」에서 초안을 만들었어요. 저장해야 반영돼요.` : '양식 없이 일 이름과 앞뒤 일로 초안을 만들었어요. 저장해야 반영돼요.'
  } catch (e) { err.value = e.message } finally { busy.value = '' }
}
async function save() {
  busy.value = 'save'; err.value = ''
  try {
    d.value = await api(`/ontology/tasks/${encodeURIComponent(props.taskKey)}/definition`, { method: 'PUT', body: { definition: text.value } })
    text.value = d.value.definition || ''
    fields.value = ''
    mode.value = 'view'
    note.value = '저장했어요. 다음 스냅샷부터 이 정의로 실행해요.'
    emit('changed', { kind: 'definition', key: props.taskKey })
  } catch (e) { err.value = e.message } finally { busy.value = '' }
}

// 고정: 스위치를 바꾸면 이유 · 효력일을 묻고 적용한다
const pinOpen = ref(false)
const pinReason = ref('')
const pinDate = ref('')
const pinNote = ref('')
function togglePin() { pinOpen.value = !pinOpen.value; pinReason.value = ''; pinDate.value = ''; pinNote.value = '' }
async function applyPin() {
  busy.value = 'pin'; err.value = ''
  const pinned = !t.value.pinned
  const validFrom = validFromOf(pinDate.value)
  try {
    await api(`/ontology/tasks/${encodeURIComponent(props.taskKey)}/pin`, { method: 'POST', body: { pinned, ...(validFrom ? { validFrom } : {}), reason: pinReason.value.trim() } })
    pinOpen.value = false
    if (validFrom) pinNote.value = `${dayKo(pinDate.value)}부터 ${pinned ? '고정돼요' : '고정이 풀려요'}.`
    else { d.value = { ...d.value, task: { ...d.value.task, pinned } }; pinNote.value = pinned ? '고정했어요. 스냅샷이 이 일을 돌아가지 않아요.' : '고정을 풀었어요.' }
    emit('changed', { kind: 'pin', key: props.taskKey, pinned, validFrom: validFrom || null })
  } catch (e) { err.value = e.message } finally { busy.value = '' }
}
// a way became this task's skill: its definition now lists it
async function skilled(x) { await load(); note.value = ''; emit('changed', { kind: 'skill', key: props.taskKey, name: x.name }) }

// ---------- 일하는 방법 ----------
// (검토 N6) 이 일이 도는 레인: 레인마다의 steps[](서버가 그 프로세스의 흐름 — 고친 역할 반영 — 으로 센 일)에서 일 키로, 없으면 역할 이름(없으면
// 「담당자」)으로 — 그래프의 역할만으로 찾으면 역할 없는 일 · 「역할 바꾸기」로 고친 일이 레인을 못 찾았다(formal.js laneOfTask)
const lane = computed(() => laneOfTask(lanes.value?.lanes || [], props.taskKey, t.value.role))
const laneRole = computed(() => lane.value?.role || t.value.role || '')
const laneB = computed(() => (lane.value ? laneBadge(lane.value) : null))
const procFolders = computed(() => lanes.value?.processFolders || [])
// 이 일만 따로 정함(일 정의 머리말 lane: own, 또는 agent: local:*)이면 그것이 레인보다 먼저 — 「이 일만 따로 정하기」 · 「레인 따르기」
// (PUT …/settings {lane:'own'|'follow'})
const ownAgent = computed(() => p.value.lane === 'own' || !!p.value.local)
async function setLane(v) {
  if (!props.admin || busy.value) return
  busy.value = 'lane'; err.value = ''
  try {
    const r = await api(`/ontology/tasks/${encodeURIComponent(props.taskKey)}/settings`, { method: 'PUT', body: { lane: v, ...(props.procKey ? { proc: props.procKey } : {}) } })
    if (r?.task) { d.value = r; text.value = r.definition || '' } else await load()
    loadLanes()
    emit('changed', { kind: 'settings', key: props.taskKey })
  } catch (e) { err.value = e.message } finally { busy.value = '' }
}
// 누가(이 일): 사람 / AI 초안 먼저 / AI 끝까지 — 실제로 돌 것(formal.js stepRunner: 서버가 주는 effectiveMode, 없으면 lanes.js 와 같은 풀이).
// 이 일이 레인을 따르고 그 레인(프로세스 · 회사)이 정해 두었으면 레인이 정한다 — 여기서는 바꾸지 않고(눌러도 돌지 않으니까) 「레인에서 정해요 —
// 레인 설정 열기」, 이 일만 다르게 하려면 「이 일만 따로 정하기」. 이 일이 스스로 정하거나 레인에 정한 것이 없으면 고른 것이 돈다(아래 setRunner).
const RUN3 = [{ key: 'person', ko: '사람' }, { key: 'draft', ko: 'AI 초안 먼저' }, { key: 'agent', ko: 'AI 끝까지' }]
// (what the server says this step runs as in this process: the settings answer's effective (PUT …/settings?proc=), else this step on its
// lane (GET …/lanes → lanes[].steps[{task, effectiveMode, from}]) — lanes.js effectiveFor · laneModes. 'mixed' is a lane's, never a step's)
const stepEff = computed(() => {
  const e = d.value?.effective?.task === props.taskKey && d.value.effective.proc === props.procKey ? d.value.effective : (lane.value?.steps || []).find((x) => x.task === props.taskKey)
  return e && e.effectiveMode && e.effectiveMode !== 'mixed' ? e : null
})
const runner = computed(() => stepRunner({ runner: p.value.runner, own: ownAgent.value || stepEff.value?.from === 'task', lane: lane.value, effective: stepEff.value?.effectiveMode || null }))
const run3 = computed(() => runner.value.mode)
const runFromLane = computed(() => runner.value.fromLane)
// (in a process, who does a step is first that process's own say — refine.js set_runner; a step moved from Classic or made by words carries
// one in its 새 프로세스 row — and only then its definition: so in a process the choice is kept as the process's say for this step (one row
// in 「고친 기록」, undone there); without a process, on the definition)
async function setRunner(k) {
  if (!props.admin || busy.value || k === run3.value || runFromLane.value) return
  busy.value = 'runner'; err.value = ''
  try {
    if (props.procKey) {
      const ko = RUN3.find((x) => x.key === k)?.ko || k
      await api('/ontology/edit/apply', { method: 'POST', body: { proc: props.procKey, words: `단계 패널에서 「${props.taskKey}」의 누가를 「${ko}」로`, ops: [{ op: 'set_runner', args: { task: props.taskKey, runner: k } }] } })
      await load()
    } else {
      const r = await api(`/ontology/tasks/${encodeURIComponent(props.taskKey)}/settings`, { method: 'PUT', body: { runner: k } })
      if (r?.task) { d.value = r; text.value = r.definition || '' } else await load()
    }
    await loadLanes()
    note.value = ''
    emit('changed', { kind: 'settings', key: props.taskKey })
  } catch (e) { err.value = e.message } finally { busy.value = '' }
}
function onSettings(view) {
  if (view?.task) { d.value = view; text.value = view.definition || '' }
  emit('changed', { kind: 'settings', key: props.taskKey })
}
const checkList = computed(() => p.value.checkpoints || [])
// 일 정의 원문: 접어 두고 이 기기에 기억
const defOpen = ref(readOpen('onto.taskDefOpen', false))
watch(defOpen, (v) => writeOpen('onto.taskDefOpen', v))
</script>

<template>
  <section class="tp" data-testid="onto-task-panel">
    <p v-if="loading && !d" class="muted pulse">불러오는 중…</p>
    <p v-else-if="!d && err" class="err">{{ err }}</p>
    <template v-else-if="d">
      <header class="hd">
        <template v-if="!hideHeader"><span class="badge">일</span>
        <h3>{{ t.name || t.key }}</h3></template>
        <div class="meta">
          <span v-if="t.role" class="tag">{{ t.role }}</span>
          <span v-if="p.runner" class="tag" :class="run3 === 'person' ? 'person' : 'agent'">{{ RUN3.find((r) => r.key === run3)?.ko }}</span>
          <span v-if="t.pinned" class="tag pin" data-testid="onto-task-pinned">고정</span>
          <span v-if="t.status === 'retired'" class="tag ret">은퇴함</span>
          <small v-if="t.n">{{ t.n }}번 나왔어요</small>
        </div>
      </header>

      <!-- 일하는 방법: 누가 · 에이전트(레인에서 / 이 일만) · 스킬 · 템플릿 폴더 -->
      <div class="sec how" data-testid="onto-task-how">
        <h4>일하는 방법</h4>
        <div class="hrow stack">
          <span class="hk">누가</span>
          <div class="seg3" role="radiogroup" aria-label="누가 해요" data-testid="onto-task-runner" :data-runner="run3" :data-from-lane="runFromLane ? '1' : '0'">
            <button v-for="r in RUN3" :key="r.key" role="radio" class="press" :aria-checked="run3 === r.key" :class="{ on: run3 === r.key }" :disabled="!admin || !!busy || runFromLane" :data-testid="`onto-task-runner-${r.key}`" @click="setRunner(r.key)">{{ r.ko }}</button>
          </div>
        </div>
        <small v-if="runFromLane" class="hint" data-testid="onto-task-runner-lane">레인에서 정해요 — <button class="lnk press" data-testid="onto-task-runner-lane-open" @click="emit('lane', laneRole)">레인 「{{ laneRole }}」 설정 열기</button><template v-if="admin"> · 이 일만 다르게 하려면 「이 일만 따로 정하기」</template></small>
        <div class="hrow top">
          <span class="hk">에이전트</span>
          <div class="hv">
            <template v-if="ownAgent">
              <span class="src own" data-testid="onto-task-lane-own">이 일만</span>
              <OntoTaskAgent :task-key="taskKey" :parsed="p" :admin="admin" :call="call" :proc-key="procKey" @saved="load(); loadLanes(); emit('changed', { kind: 'definition', key: taskKey })" />
              <small v-if="lane" class="hint">레인 「{{ laneRole }}」 설정보다 이것이 먼저예요.</small>
            </template>
            <template v-else>
              <span class="src">레인에서</span>
              <span v-if="laneB" class="lsum" data-testid="onto-task-lane-summary">{{ modeKo(lane.mode) }}<template v-if="laneB.agents"> · {{ laneB.agents }}</template></span>
              <span v-else class="lsum muted">{{ procKey ? '이 레인은 아직 정하지 않았어요 — 사람이 해요' : '프로세스를 고르면 그 레인 설정이 보여요' }}</span>
            </template>
            <span class="links">
              <button v-if="laneRole && procKey" class="lnk press" data-testid="onto-task-lane-open" @click="emit('lane', laneRole)">레인 「{{ laneRole }}」 설정</button>
              <button v-if="admin && !ownAgent" class="lnk press" :disabled="!!busy" data-testid="onto-task-own-agent" @click="setLane('own')">이 일만 따로 정하기</button>
              <button v-if="admin && ownAgent && p.lane === 'own'" class="lnk press" :disabled="!!busy" data-testid="onto-task-follow-lane" @click="setLane('follow')">레인 설정 따르기</button>
            </span>
          </div>
        </div>
        <!-- a skill opens: what it does (Lite's step skills), its SKILL.md (the company's), and the form's format rules (OntoSkillView) -->
        <div v-if="p.skills?.length || usedForm" class="hrow top">
          <span class="hk">스킬</span>
          <div class="chips">
            <button v-for="s in p.skills" :key="s" class="sk press" data-testid="onto-skill-chip" :data-skill="s" title="스킬 열어 보기" @click="skillOpen = { name: s }">{{ s }}</button>
            <button v-if="usedForm" class="sk fmt press" data-testid="onto-skill-chip" data-skill="format" :title="`「${usedForm}」 양식의 형식 규칙`" @click="skillOpen = { format: { task: taskKey, form: usedForm } }">형식 규칙 · {{ usedForm.replace(/\.[a-z0-9]+$/i, '') }}</button>
          </div>
        </div>
        <div v-if="procKey" class="hrow top">
          <span class="hk">템플릿 폴더</span>
          <div class="chips" data-testid="onto-task-folders">
            <span v-for="x in procFolders" :key="`p-${x.folderId}`" class="fchip" title="프로세스 전체"><Icon name="folder" :size="12" />{{ x.label }}</span>
            <span v-for="x in lane?.folders || []" :key="`l-${x.folderId}`" class="fchip"><Icon name="folder" :size="12" />{{ x.label }}</span>
            <small v-if="!procFolders.length && !(lane?.folders || []).length" class="muted sm">없음 — 레인 설정에서 더해요</small>
          </div>
        </div>
      </div>

      <!-- 무조건 하는 일(고정): 뜻을 한 줄로 -->
      <div class="pinrow sec" data-testid="onto-task-pin">
        <div class="pr">
          <div class="pt"><b>무조건 하는 일(고정)</b><small>{{ t.pinned ? '켜져 있어요 — 이 프로세스의 건은 늘 이 단계를 거쳐요. 지도가 돌아가는 길을 찾아도 건너뛰지 않아요.' : '켜면 확률이 낮아도 이 프로세스의 건은 늘 이 단계를 거쳐요(꼭 하는 단계).' }}</small></div>
          <button v-if="admin" class="sw press" role="switch" :aria-checked="!!t.pinned" :class="{ on: t.pinned, pending: pinOpen }" data-testid="onto-pin-toggle" @click="togglePin"><span /></button>
          <span v-else class="tag" :class="{ pin: t.pinned }">{{ t.pinned ? '고정' : '고정 아님' }}</span>
        </div>
        <div v-if="pinOpen" class="pinform">
          <OntoWhenReason v-model:reason="pinReason" v-model:date="pinDate" :placeholder="t.pinned ? '고정을 푸는 이유(선택)' : '고정하는 이유(선택)'" />
          <div class="btns">
            <button class="ghost press" :disabled="!!busy" @click="pinOpen = false">취소</button>
            <button class="go press" :disabled="!!busy" data-testid="onto-pin-apply" @click="applyPin">{{ busy === 'pin' ? '적용하는 중…' : t.pinned ? '고정 풀기' : '고정하기' }}</button>
          </div>
        </div>
        <small v-if="pinNote" class="ok" data-testid="onto-pin-note">{{ pinNote }}</small>
      </div>

      <!-- 메일에서 본 양식: 이 일이 쓰는 양식(정해 둔 · 자동), 어디서 왔는지, 이음오피스로 열기, 형식 규칙(OntoForms) -->
      <OntoForms :task-key="taskKey" :admin="admin" @loaded="(x) => (usedForm = x?.chosen?.name || '')" @changed="(e) => emit('changed', e)" />

      <!-- 체크포인트(완료 기준 — Definition of Done, Classic 의 checkpoints 와 같은 목록 하나) -->
      <OntoStepSettings :task-key="taskKey" :checkpoints="checkList" :over="p.checkpointsOver || 0" :admin="admin" :call="call" @saved="onSettings" />

      <!-- AI 판단: 맡길 수 있는지 · 사람이 꼭 해야 하는지(지도 색과 같은 말) -->
      <OntoTaskAi :task-key="taskKey" :admin="admin" @changed="emit('changed', { kind: 'candidate', key: taskKey })" />

      <!-- 근거: 이 일로 읽힌 메일 · 대화 하나하나 -->
      <OntoEvidence :task-key="taskKey" />

      <!-- 다른 이름 -->
      <div v-if="labels.length" class="sec">
        <h4>다른 이름 <small>메일 · 채팅에서 이렇게 불렸어요</small></h4>
        <ul class="labels">
          <li v-for="l in shownLabels" :key="l.raw">
            <q>{{ l.raw }}</q>
            <small>{{ ACT_KO[l.act] || l.act }}<template v-if="HOW_KO[l.how]"> · {{ HOW_KO[l.how] }}</template></small>
          </li>
        </ul>
        <button v-if="labels.length > 3" class="more press" @click="allLabels = !allLabels">{{ allLabels ? '접기' : `모두 보기 (${labels.length})` }}</button>
      </div>

      <!-- 일 정의 원문(접어 둠 — 이 기기에 기억) -->
      <div class="sec def" :class="{ shut: !defOpen }" data-testid="onto-task-def">
        <div class="dh">
          <button class="fold press" :aria-expanded="defOpen" data-testid="onto-task-def-toggle" @click="defOpen = !defOpen"><Icon name="chevron" :size="12" class="fchev" :class="{ open: defOpen }" /><h4>일 정의 원문</h4></button>
          <span v-if="admin && defOpen" class="seg">
            <button :class="{ on: mode === 'view' }" @click="mode = 'view'">보기</button>
            <button :class="{ on: mode === 'edit' }" data-testid="onto-def-edit" @click="mode = 'edit'">편집</button>
          </span>
        </div>

        <template v-if="!defOpen" />
        <template v-else-if="mode === 'view'">
          <template v-if="hasDef">
            <p v-if="p.description" class="desc">{{ p.description }}</p>
            <dl class="kv">
              <dt>하는 사람</dt><dd>{{ RUNNER_KO[p.runner] || '사람' }}<template v-if="p.runner === 'agent'"> · {{ AUTONOMY_KO[p.autonomy] || p.autonomy }}</template></dd>
              <template v-if="p.outputs?.length"><dt>내놓는 것</dt><dd><span v-for="(o, i) in p.outputs" :key="i" class="out">{{ outName(o) }}<small v-if="o.template"> · 양식 {{ o.template }}</small></span></dd></template>
            </dl>
            <div v-if="p.instruction" class="body md" v-html="md(p.instruction)" />
          </template>
          <p v-else class="muted">아직 정의가 없어요. 지금은 사람이 하는 일로 실행해요.<template v-if="admin && withFile.length"> 메일에 오간 양식으로 초안을 만들 수 있어요.</template></p>
          <button v-if="admin && !hasDef" class="go wide press" :disabled="!!busy" data-testid="onto-def-draft" @click="draft">{{ busy === 'draft' ? '초안 만드는 중…' : '양식에서 초안 만들기' }}</button>
        </template>

        <template v-else-if="mode === 'edit'">
          <div class="edtools">
            <select v-if="withFile.length > 1" v-model="pick" class="sel" aria-label="양식">
              <option v-for="x in withFile" :key="x.pick" :value="x.pick">{{ x.name }}</option>
            </select>
            <button class="ghost2 press" :disabled="!!busy" data-testid="onto-def-draft" @click="draft">{{ busy === 'draft' ? '초안 만드는 중…' : '양식에서 초안 만들기' }}</button>
          </div>
          <textarea v-model="text" class="ed" spellcheck="false" :placeholder="'---\nname: ' + taskKey + '\nkind: task\nrunner: person\n---\n\n## 하는 일\n1. '" data-testid="onto-def-text" />
          <details v-if="fields" class="fields"><summary>양식에서 읽은 칸</summary><pre>{{ fields }}</pre></details>
          <div class="btns">
            <button class="ghost press" :disabled="!!busy" @click="text = d.definition || ''; mode = 'view'; note = ''">취소</button>
            <button class="go press" :disabled="!!busy || !dirty || !text.trim()" data-testid="onto-def-save" @click="save">{{ busy === 'save' ? '저장하는 중…' : '저장' }}</button>
          </div>
        </template>
        <small v-if="note" class="ok" data-testid="onto-def-note">{{ note }}</small>
      </div>

      <!-- 방법 후보 -->
      <OntoWays :task-key="taskKey" :admin="admin" @skill="skilled" />
      <OntoSkillView v-if="skillOpen" :name="skillOpen.name || ''" :format="skillOpen.format || null" :admin="admin" @close="skillOpen = null" />
      <p v-if="err" class="err">{{ err }}</p>
      <small v-if="!admin && !hasDef" class="muted">일 정의는 관리자가 써요. 「{{ t.name || taskKey }}」{{ EUL(t.name || taskKey) }} 어떻게 할지 정해 두면 에이전트가 맡을 수 있어요.</small>
    </template>
  </section>
</template>

<style scoped>
.tp { word-break: keep-all; overflow-wrap: anywhere; display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.hd { display: flex; flex-direction: column; gap: 4px; }
.badge { font-size: 12px; color: var(--text-secondary); letter-spacing: .04em; }
h3 { margin: 0; font-size: 20px; font-weight: 600; line-height: 1.3; overflow-wrap: anywhere; }
h4 { margin: 0 0 8px; font-size: 13px; font-weight: 600; color: var(--text-secondary); }
h4 small { font-weight: 400; color: var(--text-tertiary); margin-left: 4px; }
.meta { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; font-size: 12.5px; color: var(--text-secondary); }
.tag { font-size: 12px; padding: 2px 9px; border-radius: 9999px; background: var(--field-bg); color: var(--text-primary); }
.tag.agent { background: color-mix(in srgb, #7c3aed 26%, transparent); }
.tag.pin { background: color-mix(in srgb, var(--color-info) 22%, transparent); color: var(--color-info); font-weight: 600; }
.tag.ret { color: var(--text-secondary); }
.sec { padding: 12px; border-radius: 16px; background: var(--cell-bg); min-width: 0; }
.muted { margin: 0; font-size: 13.5px; color: var(--text-secondary); line-height: 1.5; }
.err { margin: 0; font-size: 13px; color: var(--color-error); }
.ok { display: block; margin-top: 8px; font-size: 12.5px; color: var(--color-success); }

.pr { display: flex; align-items: center; gap: 12px; }
.pt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.pt b { font-size: 14px; font-weight: 600; }
.pt small { font-size: 12.5px; color: var(--text-secondary); line-height: 1.4; }
.sw { position: relative; flex: none; width: 46px; height: 28px; border-radius: 9999px; background: var(--field-bg); box-shadow: inset 0 0 0 1px var(--hairline); transition: background .2s; }
.sw span { position: absolute; top: 3px; left: 3px; width: 22px; height: 22px; border-radius: 50%; background: var(--text-primary); transition: translate .25s var(--spring); }
.sw.on { background: var(--color-info); } .sw.on span { translate: 18px 0; background: #fff; }
.sw.pending { box-shadow: inset 0 0 0 2px var(--color-info); }
.pinform { display: flex; flex-direction: column; gap: 8px; margin-top: 10px; }

.labels { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 8px; }
.labels li { display: flex; flex-direction: column; gap: 2px; }
.labels q { font-size: 13.5px; line-height: 1.45; quotes: '“' '”'; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; overflow-wrap: anywhere; }
.labels small { font-size: 11.5px; color: var(--text-tertiary); }
.more { margin-top: 6px; font-size: 12.5px; color: var(--color-info); }

.tpl { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 6px; }
.tpl li { display: flex; align-items: center; gap: 10px; min-width: 0; }
.tpl .tf { display: block; margin-top: 2px; color: var(--text-secondary); line-height: 1.45; white-space: normal; }
.fic { flex: none; width: 34px; height: 34px; border-radius: 9px; display: grid; place-items: center; font-size: 10px; font-weight: 700; color: #fff; background: #6b6b66; }
.fic.xls { background: #217346; } .fic.doc { background: #2b579a; } .fic.hwp { background: #1f6fd1; } .fic.ppt { background: #c43e1c; }
.tn { display: flex; flex-direction: column; min-width: 0; }
.tn b { font-size: 14px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tn small { font-size: 12px; color: var(--text-secondary); }

.dh { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 8px; }
.dh h4 { margin: 0; }
.def.shut .dh { margin-bottom: 0; }
.fold { display: inline-flex; align-items: center; gap: 6px; text-align: left; }
.fchev { opacity: .55; transition: rotate .2s; }
.fchev.open { rotate: 90deg; }
/* 일하는 방법 */
.how { display: flex; flex-direction: column; gap: 9px; }
.how h4 { margin: 0; }
.hrow { display: flex; align-items: center; gap: 10px; min-width: 0; }
.hrow.top { align-items: flex-start; }
.hrow.stack { flex-direction: column; align-items: stretch; gap: 5px; }
.hrow.stack .hk { width: auto; padding: 0; }
.hk { flex: none; width: 64px; font-size: 12.5px; color: var(--text-secondary); padding-top: 2px; }
.hv { flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.src { font-size: 11.5px; font-weight: 600; padding: 1px 8px; border-radius: 9999px; background: var(--field-bg); color: var(--text-secondary); }
.src.own { background: color-mix(in srgb, #7c3aed 22%, transparent); color: var(--text-primary); }
.lsum { font-size: 13.5px; line-height: 1.45; }
.lsum.muted { font-size: 12.5px; }
.links { display: flex; flex-wrap: wrap; gap: 4px 12px; }
.lnk { font-size: 12.5px; color: var(--color-info); text-decoration: underline; text-decoration-color: color-mix(in srgb, var(--color-info) 40%, transparent); text-underline-offset: 2px; }
.hint { font-size: 12px; color: var(--text-tertiary); line-height: 1.45; }
.muted.sm { font-size: 12px; }
.seg3 { display: grid; grid-template-columns: repeat(3, 1fr); padding: 3px; gap: 2px; border-radius: 13px; background: var(--field-bg); }
.seg3 button { min-height: 30px; padding: 0 4px; border-radius: 10px; font-size: 12.5px; color: var(--text-secondary); }
.seg3 button.on { background: var(--ink); color: var(--ink-inverse); font-weight: 600; }
.seg3 button:disabled:not(.on) { opacity: .6; cursor: default; }
.fchip { display: inline-flex; align-items: center; gap: 5px; height: 26px; padding: 0 10px; border-radius: 13px; font-size: 12.5px; background: color-mix(in srgb, #2f9e6e 14%, var(--field-bg)); box-shadow: inset 0 0 0 1px color-mix(in srgb, #2f9e6e 35%, transparent); }
.seg { display: inline-flex; padding: 2px; border-radius: 9999px; background: var(--field-bg); flex: none; }
.seg button { height: 26px; padding: 0 12px; border-radius: 9999px; font-size: 12px; color: var(--text-secondary); }
.seg button.on { background: var(--ink); color: var(--ink-inverse); }
.desc { margin: 0 0 10px; font-size: 14px; line-height: 1.5; }
.kv { display: grid; grid-template-columns: auto 1fr; gap: 6px 12px; margin: 0 0 10px; font-size: 13.5px; }
.kv dt { color: var(--text-secondary); white-space: nowrap; }
.kv dd { margin: 0; min-width: 0; overflow-wrap: anywhere; }
.chips { display: flex; flex-wrap: wrap; gap: 4px; }
.chips code { font: 12px ui-monospace, Menlo, monospace; padding: 2px 8px; border-radius: 9999px; background: var(--field-bg); }
.chips .sk { font: 12px ui-monospace, Menlo, monospace; padding: 2px 9px; border-radius: 9999px; background: var(--field-bg); box-shadow: inset 0 0 0 1px var(--hairline); color: var(--color-info); }
.chips .sk.fmt { font-family: inherit; color: var(--text-primary); }
.out { display: block; }
.out small { color: var(--text-tertiary); }
.cps { margin-bottom: 10px; }
.cl { display: block; font-size: 12.5px; color: var(--text-secondary); margin-bottom: 4px; }
.cps ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.cps li { position: relative; padding-left: 20px; font-size: 13.5px; line-height: 1.45; }
.cps li::before { content: ''; position: absolute; left: 3px; top: 4px; width: 9px; height: 5px; border-left: 2px solid var(--color-success); border-bottom: 2px solid var(--color-success); rotate: -45deg; }
.body { font-size: 13.5px; line-height: 1.55; border-top: 1px solid var(--hairline); padding-top: 8px; overflow-wrap: anywhere; }
.md :deep(h2), .md :deep(h3) { font-size: 13.5px; font-weight: 600; margin: .3em 0; }
.md :deep(p) { margin: 0 0 .4em; } .md :deep(ol), .md :deep(ul) { margin: 0; padding-left: 1.3em; }

.edtools { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.sel { flex: 1 1 140px; min-width: 0; height: 32px; padding: 0 8px; border-radius: 10px; border: 0; background: var(--field-bg); font-size: 13px; }
.ed { width: 100%; min-height: 260px; resize: vertical; padding: 10px 12px; border-radius: 12px; border: 0; outline: 0; background: var(--field-bg); font: 12.5px/1.55 ui-monospace, Menlo, monospace; color: var(--text-primary); tab-size: 2; }
.ed:focus { box-shadow: inset 0 0 0 1.5px var(--hairline); }
.fields { margin-top: 6px; font-size: 12.5px; color: var(--text-secondary); }
.fields summary { cursor: pointer; }
.fields pre { max-height: 160px; overflow: auto; margin: 6px 0 0; padding: 8px 10px; border-radius: 10px; background: var(--field-bg); font-size: 11.5px; white-space: pre-wrap; }
.btns { display: flex; justify-content: flex-end; gap: 6px; margin-top: 8px; }
.ghost { height: 34px; padding: 0 14px; border-radius: 9999px; font-size: 13.5px; color: var(--text-secondary); }
.ghost2 { height: 32px; padding: 0 14px; border-radius: 9999px; font-size: 13px; font-weight: 500; background: var(--field-bg); }
.go { height: 34px; padding: 0 16px; border-radius: 9999px; font-size: 13.5px; font-weight: 600; background: var(--ink); color: var(--ink-inverse); }
.go.wide { margin-top: 10px; }
.go:disabled, .ghost:disabled, .ghost2:disabled { opacity: .45; cursor: default; }
</style>
