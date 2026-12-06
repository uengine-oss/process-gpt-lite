<script setup>
// 레인 시트(녹화 rec-1815 「스윔레인에 클릭해서 설정」 — 계약 contracts.md 「레인」): 한 역할(레인)의 일을 누가 하는지 · 에이전트 우선순위(끌어서
// 순서, 로컬 CLI 는 「지금 돌릴 수 있는 컴퓨터 n」) · 못 쓸 때(다음 순위로 바로 / n 분 기다린 뒤) · 템플릿 폴더 여러 개 · 범위(이 프로세스 /
// 회사 전체), 그리고 프로세스 전체 템플릿 폴더. BPMN 탭의 레인, 지도의 단계 패널 「일하는 방법」, 「운영 › 역할」에서 같은 시트가 열린다.
// role 이 비면 이 프로세스의 레인 목록(고르면 emit pick). 저장은 관리자(PUT /ontology/processes/:proc/lanes), 새 건부터 걸린다.
// 프로세스 안에서 열면 범위는 늘 「이 프로세스」로 시작한다(회사 기본을 따르는 레인도 — 저장하면 이 프로세스만의 설정). 회사 기본을 바꾸려면
// 「회사 전체」를 골라야 하고, 저장 전에 「회사 기본을 바꾸면 이 역할이 있는 모든 프로세스에 적용돼요」를 한 번 더 확인한다. 「이 설정 지우기」는
// 프로세스 안에서는 이 프로세스의 설정만 지운다(회사 기본은 그대로). 「기다리기」는 1분 이상을 적어야 저장되고, 「사람」으로 저장하면 에이전트
// 순서 · 기다리기는 보내지 않는다(레인이 에이전트를 부르지 않으니까).
// emits saved(lanesView) · pick(role)
import { ref, computed, watch, onMounted } from 'vue'
import { api } from '../../api.js'
import Icon from '../Icon.vue'
import { MODES, MODE_NONE_TIP, modeKo, fromKo, agentLabel, devicesOf, isLocal, agentProblem, moveItem, addableAgents, laneBadge } from './formal.js'

const props = defineProps({
  procKey: { type: String, default: '' },
  procName: { type: String, default: '' },
  role: { type: String, default: '' },
  admin: Boolean,
  call: { type: Function, default: null },
})
const emit = defineEmits(['saved', 'pick'])
const call = (...a) => (props.call || api)(...a)
// the map without a process (운영 › 역할 on 전체): only the company's default for the role
const company = computed(() => !props.procKey)
const procPath = computed(() => `/ontology/processes/${encodeURIComponent(props.procKey || '*')}/lanes`)

const view = ref(null) // {lanes, processFolders}
const catalog = ref(null)
const templates = ref(null) // template-marked folders
const loading = ref(true)
const err = ref('')
const note = ref('')
const busy = ref('')
const f = ref(null) // the form
const pf = ref([]) // process-wide template folders (role '*')

const lane = computed(() => view.value?.lanes?.find((l) => l.role === props.role) || null)
// (inside a process the sheet always starts on this process — the company's default changes only when 「회사 전체」 is chosen and confirmed)
const baseScope = computed(() => (company.value ? 'company' : 'process'))
const confirmCo = ref(false) // the save is waiting for 「회사 기본을 바꿀까요?」
function reset() {
  const l = lane.value || { mode: null, agents: [], waitMinutes: null, folders: [], from: null }
  f.value = { mode: l.mode || null, agents: l.mode === 'person' ? [] : [...(l.agents || [])], wait: l.mode !== 'person' && l.waitMinutes != null, waitMinutes: l.waitMinutes ?? 30, folders: [...(l.folders || [])],
    scope: baseScope.value }
  pf.value = [...(view.value?.processFolders || [])]
  confirmCo.value = false
}
async function load() {
  loading.value = true; err.value = ''
  // (회사 기본: 이 역할이 아직 회사 기본이 없어도 목록에 — ?role=)
  const path = company.value && props.role ? `${procPath.value}?role=${encodeURIComponent(props.role)}` : procPath.value
  try { view.value = await call(path) } catch (e) { err.value = e.message; view.value = { lanes: [], processFolders: [] } } finally { loading.value = false }
  reset()
}
watch(() => [props.procKey, props.role], () => { note.value = ''; load() }, { immediate: true })
onMounted(async () => {
  catalog.value = await call('/local-agents/catalog').catch(() => ({ local: [], server: [] }))
  const all = await call('/folders').catch(() => [])
  templates.value = (Array.isArray(all) ? all : all?.folders || []).filter((x) => x.settings?.template && (x.kind || 'managed') === 'managed')
})

// what a save sends of the form: a lane people do calls no agent — no agent list, no waiting
const bodyOf = (x) => {
  const ai = x.mode === 'draft' || x.mode === 'complete' || x.mode == null
  return { mode: x.mode || null, agents: ai ? x.agents : [], waitMinutes: ai && x.wait ? Number(x.waitMinutes) || null : null, folders: x.folders.map((y) => y.folderId) }
}
const dirty = computed(() => {
  const l = lane.value
  if (!f.value) return false
  const was = { ...bodyOf({ mode: l?.mode || null, agents: l?.agents || [], wait: l?.waitMinutes != null, waitMinutes: l?.waitMinutes, folders: l?.folders || [] }), scope: baseScope.value }
  // (a lane that follows the company's default, opened in a process: saving it as it is would only copy it here — not a change)
  const now = { ...bodyOf(f.value), scope: f.value.scope }
  return JSON.stringify(was) !== JSON.stringify(now)
})
const pfDirty = computed(() => JSON.stringify((view.value?.processFolders || []).map((x) => x.folderId)) !== JSON.stringify(pf.value.map((x) => x.folderId)))
const aiMode = computed(() => f.value?.mode === 'draft' || f.value?.mode === 'complete')
const problem = computed(() => {
  if (!f.value || !aiMode.value) return ''
  if (!f.value.agents.length) return 'AI 가 맡는 레인이에요 — 에이전트를 하나 이상 넣어 주세요.'
  // (기다리기를 골랐는데 시간이 비면 「바로 넘김」으로 저장되던 것 — 적어야 저장)
  if (f.value.wait && !(Number(f.value.waitMinutes) >= 1)) return '기다릴 시간을 1분 이상으로 적어 주세요 — 기다리지 않으려면 「다음 순위로 바로 넘겨요」를 고르세요.'
  return agentProblem(f.value.agents)
})
const ro = computed(() => !props.admin || !!busy.value)

// ---------- 에이전트 순서 ----------
const adding = ref(false)
const canAdd = computed(() => addableAgents(f.value?.agents || [], catalog.value))
function addAgent(id) { if (id) f.value.agents = [...f.value.agents, id]; adding.value = false }
function removeAgent(i) { f.value.agents = f.value.agents.filter((_, j) => j !== i) }
const move = (i, d) => { f.value.agents = moveItem(f.value.agents, i, i + d) }
let dragFrom = -1
const dragOver = ref(-1)
function onDragStart(i, e) { dragFrom = i; e.dataTransfer.effectAllowed = 'move'; e.dataTransfer.setData('text/plain', String(i)) }
function onDrop(i) { if (dragFrom >= 0) f.value.agents = moveItem(f.value.agents, dragFrom, i); dragFrom = -1; dragOver.value = -1 }
const availText = (id) => {
  const n = devicesOf(id, catalog.value)
  if (n == null) return '서버'
  return n ? `지금 돌릴 수 있는 컴퓨터 ${n}대` : '지금 켜진 컴퓨터 없음'
}

// ---------- 템플릿 폴더 ----------
const picking = ref('') // '' | 'lane' | 'proc'
function toggleFolder(list, x) {
  const has = list.some((y) => y.folderId === x.id)
  return has ? list.filter((y) => y.folderId !== x.id) : [...list, { folderId: x.id, label: x.name }]
}
function pickFolder(x) {
  if (picking.value === 'proc') pf.value = toggleFolder(pf.value, x)
  else f.value.folders = toggleFolder(f.value.folders, x)
}
const chosenIds = computed(() => new Set((picking.value === 'proc' ? pf.value : f.value?.folders || []).map((x) => x.folderId)))

// the company's default changes every process with this role: asked once more before it is saved (inside a process)
const coWarn = computed(() => `회사 기본을 바꾸면 「${props.role}」 역할이 있는 모든 프로세스에 적용돼요(프로세스에서 따로 정한 것은 빼고).`)
async function save() {
  if (problem.value) { err.value = problem.value; return }
  if (!company.value && f.value.scope === 'company' && !confirmCo.value) { confirmCo.value = true; return }
  confirmCo.value = false
  busy.value = 'save'; err.value = ''; note.value = ''
  try {
    const b = bodyOf(f.value)
    const body = { role: props.role, scope: f.value.scope, ...(b.mode ? { mode: b.mode } : {}), agents: b.agents, waitMinutes: b.waitMinutes, folders: f.value.folders }
    view.value = await call(procPath.value, { method: 'PUT', body })
    reset()
    note.value = `저장했어요. ${body.scope === 'company' ? '이 역할이 나오는 모든 프로세스의 기본이에요 — ' : ''}새로 시작하는 건부터 이 설정으로 가요. 진행 중인 건은 시작할 때의 레인 그대로예요.`
    emit('saved', view.value)
  } catch (e) { err.value = e.message } finally { busy.value = '' }
}
// 지우기: 프로세스 안에서는 이 프로세스의 설정만(회사 기본은 「운영 › 역할」에서 프로세스 없이 열어 지운다), 회사 기본 시트에서는 회사 기본을
const canClear = computed(() => (company.value ? lane.value?.from === 'company' : lane.value?.from === 'process'))
async function clearIt() {
  busy.value = 'clear'; err.value = ''; note.value = ''
  try {
    view.value = await call(procPath.value, { method: 'PUT', body: { role: props.role, scope: company.value ? 'company' : 'process', clear: true } })
    reset()
    note.value = company.value ? '회사 기본을 지웠어요. 이 역할은 프로세스마다 정한 것을, 없으면 일 정의대로 해요.' : '이 프로세스의 설정을 지웠어요. 회사 기본이 있으면 그것을, 없으면 일 정의대로 해요.'
    emit('saved', view.value)
  } catch (e) { err.value = e.message } finally { busy.value = '' }
}
async function saveProcFolders() {
  busy.value = 'pf'; err.value = ''; note.value = ''
  try {
    view.value = await call(procPath.value, { method: 'PUT', body: { role: '*', scope: 'process', folders: pf.value } })
    reset()
    note.value = '프로세스 전체 템플릿 폴더를 저장했어요. 새 건의 작업 폴더 곁에 읽기 전용으로 붙어요.'
    emit('saved', view.value)
  } catch (e) { err.value = e.message } finally { busy.value = '' }
}
const badgeOf = (l) => laneBadge(l, catalog.value)
</script>

<template>
  <section class="ls" data-testid="onto-lane-sheet" :data-role="role">
    <p v-if="loading && !view" class="muted pulse">불러오는 중…</p>

    <!-- 레인 목록: 고르면 그 레인 -->
    <template v-else-if="!role">
      <p class="muted">{{ procName ? `「${procName}」의 레인(역할)마다 누가 하는지, 어떤 에이전트를 어떤 순서로 쓰는지, 어떤 템플릿 폴더를 보는지 정해요.` : '역할마다 누가 하는지 정해요.' }}</p>
      <button v-for="l in view?.lanes || []" :key="l.role" class="lrow press" data-testid="onto-lane-item" :data-role="l.role" @click="emit('pick', l.role)">
        <span class="ln"><b>{{ l.role }}<i v-if="l.extra" class="xtra">지도에 없는 역할</i></b><small>{{ modeKo(l.mode) }}<template v-if="badgeOf(l).agents"> · {{ badgeOf(l).agents }}</template><template v-if="l.folders?.length"> · 폴더 {{ l.folders.length }}</template></small></span>
        <span class="from" :class="{ none: !l.from }">{{ fromKo(l.from) }}</span>
        <Icon name="chevron" :size="13" />
      </button>
      <p v-if="!(view?.lanes || []).length" class="muted">이 프로세스에는 아직 역할이 없어요.</p>
    </template>

    <template v-else-if="f">
      <div class="head">
        <span class="from" :class="{ none: !lane?.from }" data-testid="onto-lane-from">{{ fromKo(lane?.from) }}</span>
        <span v-if="lane?.extra" class="from xtra" data-testid="onto-lane-extra" title="이 프로세스의 지도에는 이제 이 역할이 없어요 — 설정만 남아 있어요">지도에 없는 역할</span>
        <small class="muted">새로 시작하는 건부터 걸려요</small>
      </div>

      <!-- 누가 -->
      <div class="sec">
        <h4>누가 해요</h4>
        <div class="seg3" role="radiogroup" aria-label="누가 해요" data-testid="onto-lane-mode" :data-mode="f.mode">
          <button v-for="m in MODES" :key="m.key" role="radio" class="press" :aria-checked="f.mode === m.key" :class="{ on: f.mode === m.key }" :disabled="ro" :data-testid="`onto-lane-mode-${m.key}`" @click="f.mode = m.key; confirmCo = false">{{ m.ko }}</button>
        </div>
        <p class="tip">{{ MODES.find((m) => m.key === f.mode)?.tip || MODE_NONE_TIP }}</p>
      </div>

      <!-- 에이전트 우선순위 -->
      <div v-if="aiMode" class="sec">
        <h4>에이전트 우선순위 <small>위에서부터 — 담당자 컴퓨터에서 못 돌리면 다음 순위로</small></h4>
        <ol class="agents" data-testid="onto-lane-agents">
          <li v-for="(a, i) in f.agents" :key="a" class="ag" :class="{ over: dragOver === i, local: isLocal(a) }" :draggable="!ro" data-testid="onto-lane-agent" :data-agent="a"
            @dragstart="onDragStart(i, $event)" @dragover.prevent="dragOver = i" @dragleave="dragOver = -1" @drop.prevent="onDrop(i)" @dragend="dragOver = -1">
            <span class="grip" aria-hidden="true"><Icon name="grip" :size="14" /></span>
            <span class="no">{{ i + 1 }}</span>
            <span class="an"><b>{{ agentLabel(a, catalog) }}</b><small :class="{ off: devicesOf(a, catalog) === 0 }">{{ availText(a) }}</small></span>
            <span v-if="!ro" class="ops">
              <button class="ib press" :disabled="i === 0" aria-label="위로" @click="move(i, -1)"><Icon name="up" :size="12" /></button>
              <button class="ib press dn" :disabled="i === f.agents.length - 1" aria-label="아래로" @click="move(i, 1)"><Icon name="up" :size="12" /></button>
              <button class="ib press" aria-label="빼기" :data-testid="`onto-lane-agent-remove-${i}`" @click="removeAgent(i)"><Icon name="close" :size="12" /></button>
            </span>
          </li>
        </ol>
        <p v-if="!f.agents.length" class="muted sm">아직 고른 에이전트가 없어요.</p>
        <div v-if="!ro && canAdd.length" class="addrow">
          <button v-if="!adding" class="ghost2 press" data-testid="onto-lane-agent-add" @click="adding = true">＋ 에이전트 더하기</button>
          <div v-else class="addlist">
            <button v-for="id in canAdd" :key="id" class="opt press" :data-testid="`onto-lane-agent-opt`" :data-agent="id" @click="addAgent(id)">
              <b>{{ agentLabel(id, catalog) }}</b><small>{{ isLocal(id) ? '담당자 컴퓨터 · ' : '' }}{{ availText(id) }}</small>
            </button>
            <button class="lnk press" @click="adding = false">닫기</button>
          </div>
        </div>
        <p class="tip">deepagents · Claude Code (서버)는 2순위부터 둘 수 있어요.</p>
      </div>

      <!-- 못 쓸 때 -->
      <div v-if="aiMode" class="sec">
        <h4>앞 순위를 못 쓸 때</h4>
        <label class="rad"><input v-model="f.wait" type="radio" :value="false" :disabled="ro" data-testid="onto-lane-next-now" /> 다음 순위로 바로 넘겨요</label>
        <label class="rad"><input v-model="f.wait" type="radio" :value="true" :disabled="ro" data-testid="onto-lane-wait" /> 담당자 컴퓨터가 켜지길 기다렸다가 넘겨요</label>
        <label v-if="f.wait" class="rad sub">최대 <input v-model="f.waitMinutes" class="num" type="number" min="1" max="20160" :disabled="ro" aria-label="기다리는 시간(분)" data-testid="onto-lane-wait-min" /> 분</label>
      </div>

      <!-- 템플릿 폴더 -->
      <div class="sec">
        <h4>이 레인의 템플릿 폴더 <small>에이전트가 일할 때 읽기 전용으로 곁에 둬요</small></h4>
        <div class="chips" data-testid="onto-lane-folders">
          <span v-for="x in f.folders" :key="x.folderId" class="fchip"><Icon name="folder" :size="12" />{{ x.label }}
            <button v-if="!ro" class="x press" :aria-label="`${x.label} 빼기`" @click="f.folders = f.folders.filter((y) => y.folderId !== x.folderId)"><Icon name="close" :size="10" /></button></span>
          <button v-if="!ro" class="ghost2 sm press" data-testid="onto-lane-folder-add" @click="picking = picking === 'lane' ? '' : 'lane'">＋ 템플릿 폴더</button>
          <small v-if="!f.folders.length && ro" class="muted sm">없음</small>
        </div>
      </div>
      <div v-if="picking" class="picker" data-testid="onto-lane-folder-picker">
        <p v-if="templates && !templates.length" class="muted sm">템플릿으로 지정한 폴더가 없어요. 폴더 화면에서 「템플릿으로 지정」을 누르면 여기 나와요.</p>
        <button v-for="x in templates || []" :key="x.id" class="opt press" :class="{ on: chosenIds.has(x.id) }" data-testid="onto-lane-folder-opt" :data-folder="x.id" @click="pickFolder(x)">
          <span class="ck"><Icon v-if="chosenIds.has(x.id)" name="check" :size="12" /></span><b>{{ x.name }}</b><small>{{ x.description }}</small>
        </button>
        <button class="lnk press" @click="picking = ''">닫기</button>
      </div>

      <!-- 범위 -->
      <div v-if="!company" class="sec">
        <h4>이 설정을 쓰는 곳</h4>
        <div class="seg3 two" role="radiogroup" aria-label="범위" data-testid="onto-lane-scope" :data-scope="f.scope">
          <button role="radio" class="press" :aria-checked="f.scope === 'process'" :class="{ on: f.scope === 'process' }" :disabled="ro" data-testid="onto-lane-scope-process" @click="f.scope = 'process'; confirmCo = false">이 프로세스</button>
          <button role="radio" class="press" :aria-checked="f.scope === 'company'" :class="{ on: f.scope === 'company' }" :disabled="ro" data-testid="onto-lane-scope-company" @click="f.scope = 'company'">회사 전체</button>
        </div>
        <p class="tip">{{ f.scope === 'company' ? `「${role}」 역할이 나오는 모든 프로세스의 기본이 돼요. 프로세스에서 따로 정한 것이 먼저예요.` : lane?.from === 'company' ? '지금은 회사 기본을 따라요 — 저장하면 이 프로세스에만 따로 정해져요(회사 기본은 그대로).' : '이 프로세스의 이 레인에만 써요.' }}</p>
      </div>

      <p v-if="problem" class="warn" data-testid="onto-lane-problem">{{ problem }}</p>
      <!-- 회사 기본을 바꾸기 전에 한 번 더 -->
      <div v-if="confirmCo" class="warn confirm" data-testid="onto-lane-company-confirm">
        <span>{{ coWarn }}</span>
        <span class="cbtns">
          <button class="ghost press" :disabled="!!busy" data-testid="onto-lane-company-no" @click="confirmCo = false">그만두기</button>
          <button class="go press" :disabled="!!busy" data-testid="onto-lane-company-yes" @click="save">{{ busy === 'save' ? '저장하는 중…' : '회사 기본 바꾸기' }}</button>
        </span>
      </div>
      <div v-if="admin && !confirmCo" class="btns">
        <button v-if="canClear" class="lnk press" :disabled="!!busy" data-testid="onto-lane-clear" @click="clearIt">{{ busy === 'clear' ? '지우는 중…' : company ? '회사 기본 지우기' : '이 프로세스 설정 지우기' }}</button>
        <span class="sp" />
        <button class="ghost press" :disabled="!!busy || !dirty" @click="reset">되돌리기</button>
        <button class="go press" :disabled="!!busy || !dirty || !!problem" data-testid="onto-lane-save" @click="save">{{ busy === 'save' ? '저장하는 중…' : !company && f.scope === 'company' ? '회사 기본으로 저장' : '저장' }}</button>
      </div>
      <p v-else class="muted sm">레인 설정은 관리자가 바꿔요.</p>

      <!-- 프로세스 전체 템플릿 폴더 -->
      <div v-if="!company" class="sec whole" data-testid="onto-lane-proc-folders">
        <h4>프로세스 전체 템플릿 폴더 <small>{{ procName ? `「${procName}」의 모든 레인` : '모든 레인' }}이 함께 봐요</small></h4>
        <div class="chips">
          <span v-for="x in pf" :key="x.folderId" class="fchip"><Icon name="folder" :size="12" />{{ x.label }}
            <button v-if="!ro" class="x press" :aria-label="`${x.label} 빼기`" @click="pf = pf.filter((y) => y.folderId !== x.folderId)"><Icon name="close" :size="10" /></button></span>
          <button v-if="!ro" class="ghost2 sm press" data-testid="onto-lane-proc-folder-add" @click="picking = picking === 'proc' ? '' : 'proc'">＋ 템플릿 폴더</button>
          <small v-if="!pf.length && ro" class="muted sm">없음</small>
        </div>
        <div v-if="admin && pfDirty" class="btns"><button class="go press" :disabled="!!busy" data-testid="onto-lane-proc-folders-save" @click="saveProcFolders">{{ busy === 'pf' ? '저장하는 중…' : '프로세스 폴더 저장' }}</button></div>
      </div>
    </template>

    <p v-if="note" class="ok" data-testid="onto-lane-note">{{ note }}</p>
    <p v-if="err" class="err">{{ err }}</p>
  </section>
</template>

<style scoped>
.ls { display: flex; flex-direction: column; gap: 10px; word-break: keep-all; overflow-wrap: anywhere; min-width: 0; }
.muted { margin: 0; font-size: 13px; color: var(--text-secondary); line-height: 1.5; }
.muted.sm, .sm { font-size: 12px; }
.err { margin: 0; font-size: 13px; color: var(--color-error); }
.ok { margin: 0; font-size: 12.5px; color: var(--color-success); line-height: 1.5; }
.warn.confirm { display: flex; flex-direction: column; gap: 8px; }
.cbtns { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
.warn { margin: 0; padding: 8px 11px; border-radius: 12px; font-size: 12.5px; line-height: 1.45; color: var(--text-primary); background: color-mix(in srgb, #e8590c 14%, transparent); box-shadow: inset 0 0 0 1px color-mix(in srgb, #e8590c 40%, transparent); }
.head { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
.from { font-size: 12px; padding: 2px 9px; border-radius: 9999px; background: color-mix(in srgb, var(--color-info) 18%, transparent); color: var(--text-primary); white-space: nowrap; }
.from.none { background: var(--field-bg); color: var(--text-secondary); }
.from.xtra, .xtra { background: color-mix(in srgb, #e8590c 16%, transparent); color: var(--text-primary); }
.ln .xtra { margin-left: 6px; font-style: normal; font-size: 11px; font-weight: 600; padding: 1px 7px; border-radius: 9999px; }
.sec { padding: 12px; border-radius: 16px; background: var(--cell-bg); display: flex; flex-direction: column; gap: 8px; min-width: 0; }
.sec.whole { margin-top: 4px; box-shadow: inset 0 0 0 1px var(--hairline); }
h4 { margin: 0; font-size: 13px; font-weight: 600; color: var(--text-secondary); }
h4 small { display: block; margin-top: 2px; font-weight: 400; font-size: 12px; color: var(--text-tertiary); }
.tip { margin: 0; font-size: 12px; line-height: 1.45; color: var(--text-tertiary); }
.seg3 { display: grid; grid-template-columns: repeat(3, 1fr); padding: 3px; gap: 2px; border-radius: 14px; background: var(--field-bg); }
.seg3.two { grid-template-columns: repeat(2, 1fr); }
.seg3 button { min-height: 32px; padding: 0 6px; border-radius: 11px; font-size: 13px; color: var(--text-secondary); }
.seg3 button.on { background: var(--ink); color: var(--ink-inverse); font-weight: 600; }
.seg3 button:disabled:not(.on) { opacity: .6; cursor: default; }
.agents { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 5px; }
.ag { display: flex; align-items: center; gap: 8px; padding: 7px 8px; border-radius: 12px; background: var(--field-bg); transition: box-shadow .15s, translate .15s; }
.ag[draggable="true"] { cursor: grab; }
.ag.over { box-shadow: inset 0 0 0 2px var(--color-info); }
.grip { color: var(--text-tertiary); display: grid; place-items: center; }
.no { flex: none; width: 20px; height: 20px; border-radius: 10px; display: grid; place-items: center; font-size: 11.5px; font-weight: 700; background: var(--ink); color: var(--ink-inverse); }
.an { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.an b { font-size: 13.5px; font-weight: 600; }
.an small { font-size: 11.5px; color: var(--text-secondary); }
.an small.off { color: #e8590c; }
.ops { display: flex; gap: 2px; flex: none; }
.ib { width: 24px; height: 24px; border-radius: 12px; display: grid; place-items: center; color: var(--text-secondary); }
.ib:hover:not(:disabled) { background: var(--button-bg); color: var(--text-primary); }
.ib:disabled { opacity: .3; cursor: default; }
.ib.dn :deep(svg) { rotate: 180deg; }
.rad.sub { padding-left: 24px; color: var(--text-secondary); }
.addrow { display: flex; flex-direction: column; gap: 6px; }
.addlist, .picker { display: flex; flex-direction: column; gap: 4px; }
.picker { padding: 8px; border-radius: 14px; background: var(--cell-bg); box-shadow: inset 0 0 0 1px var(--hairline); }
.opt { display: flex; align-items: baseline; gap: 8px; flex-wrap: wrap; padding: 7px 10px; border-radius: 10px; text-align: left; background: var(--field-bg); }
.opt b { font-size: 13px; font-weight: 600; }
.opt small { font-size: 11.5px; color: var(--text-secondary); }
.opt.on { box-shadow: inset 0 0 0 1.5px var(--color-info); }
.ck { width: 16px; height: 16px; border-radius: 5px; display: inline-grid; place-items: center; align-self: center; box-shadow: inset 0 0 0 1.5px var(--hairline); color: var(--color-info); }
.rad { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; font-size: 13px; line-height: 1.6; }
.num { width: 64px; height: 28px; padding: 0 8px; border-radius: 8px; border: 0; background: var(--field-bg); color: var(--text-primary); font: inherit; font-size: 13px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.fchip { display: inline-flex; align-items: center; gap: 5px; height: 28px; padding: 0 6px 0 10px; border-radius: 14px; font-size: 12.5px; background: color-mix(in srgb, #2f9e6e 14%, var(--field-bg)); box-shadow: inset 0 0 0 1px color-mix(in srgb, #2f9e6e 35%, transparent); }
.fchip .x { width: 18px; height: 18px; border-radius: 9px; display: grid; place-items: center; color: var(--text-secondary); }
.lrow { display: flex; align-items: center; gap: 10px; padding: 10px 12px; border-radius: 14px; background: var(--cell-bg); text-align: left; }
.ln { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.ln b { font-size: 14px; font-weight: 600; }
.ln small { font-size: 12px; color: var(--text-secondary); }
.btns { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.sp { flex: 1; }
.lnk { font-size: 12.5px; color: var(--text-secondary); text-decoration: underline; text-underline-offset: 2px; align-self: flex-start; }
.ghost { height: 34px; padding: 0 14px; border-radius: 9999px; font-size: 13.5px; color: var(--text-secondary); }
.ghost2 { height: 32px; padding: 0 14px; border-radius: 9999px; font-size: 13px; font-weight: 500; background: var(--field-bg); align-self: flex-start; }
.ghost2.sm { height: 28px; padding: 0 11px; font-size: 12.5px; }
.go { height: 34px; padding: 0 16px; border-radius: 9999px; font-size: 13.5px; font-weight: 600; background: var(--ink); color: var(--ink-inverse); }
.go:disabled, .ghost:disabled, .ghost2:disabled { opacity: .45; cursor: default; }
</style>
