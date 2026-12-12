<script setup>
// The composer's folder: on 새 프로젝트 the folder the project will work in (its own variation of it),
// in a chat the folder attached for reference (「+」 › 폴더 붙이기) — 「참고」, or 「변형 작업 중」 while a change
// asked of it waits in a variation. The list opens from the chip or from the composer's 「+」 menu (app.folderPicker — ComposerPlus.vue).
// 새 프로젝트 lists knowledge, skills and work kits alike, each with its type's icon, and 「전체 · 지식 · 스킬 · 업무 키트」 narrows it
// (openspec/changes/project-start-pick-types — src/projectPick.js): the one picked is linked the same way whatever its type (a kit: the
// project's own workspace of it — server lib/folders/templates.js).
import { ref, computed, watch, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import FIcon from './FIcon.vue'
import { useApp } from '../../stores/app.js'
import { folders as F } from '../../foldersApi.js'
import { TYPE_ICON } from '../../knowledgeType.js'
import { pickRows, rowsOfType, typeCounts, chipWord, audienceWord, PICK_TYPES } from '../../projectPick.js'

const app = useApp()
const router = useRouter()
const newProject = computed(() => app.mode === 'project' && !app.activeId && !app.instance)
const link = computed(() => (newProject.value ? null : app.active?.folder || null))
const chosen = computed(() => (newProject.value ? app.newProjectFolder : null))
const list = ref(null)
const skills = ref(null)
const loading = ref(false)
const error = ref('')
const naming = ref(false)
const newName = ref('')
const nameBox = ref(null)
const pickType = ref('all')
const opening = ref('')

// a project's item needs a role that may make a variation (and a skill, one who may use it — the skills list says who); a reference only
// reading: anything in the knowledge list (skills are not attached to a chat)
const rows = computed(() => (newProject.value ? pickRows(list.value, skills.value) : pickRows(list.value, null, { roles: null })))
const counts = computed(() => typeCounts(rows.value))
const shown = computed(() => (newProject.value ? rowsOfType(rows.value, pickType.value) : rows.value))
const EMPTY = { skill: '작업할 수 있는 스킬이 없어요.', kit: '작업할 수 있는 업무 키트가 없어요.' }

watch(() => app.folderPicker, async (open) => {
  if (!open) { naming.value = false; error.value = ''; return }
  loading.value = true
  // (the skills list on 새 프로젝트 only; when it cannot be read the knowledge list is still there)
  const asks = [F.list(), newProject.value ? F.skills().catch(() => []) : Promise.resolve(null)]
  try { [list.value, skills.value] = await Promise.all(asks) } catch (e) { error.value = e.message } finally { loading.value = false }
}, { immediate: true })
// leaving the screen closes the list
watch(() => [app.activeId, app.mode], () => { app.folderPicker = false })

async function pick(r) {
  error.value = ''
  if (newProject.value) {
    // (an installed skill no one opened yet: its item is made now, as the 「스킬」 tab makes it when opened)
    let slug = r.slug
    if (!slug && r.type === 'skill') {
      opening.value = r.key
      try { slug = await F.openSkill(r.skillName) } catch (e) { error.value = e.message; return } finally { opening.value = '' }
    }
    // (a kit: the project gets its own workspace of it — server lib/folders/templates.js)
    app.newProjectFolder = { id: r.id, slug, name: r.name, type: r.type, template: r.type === 'kit' }
    app.folderPicker = false
    return
  }
  try { await app.attachFolder(r.folder); app.folderPicker = false } catch (e) { error.value = e.message }
}
const chosenIcon = computed(() => (chosen.value?.type ? TYPE_ICON[chosen.value.type] : TYPE_ICON.knowledge) || 'folder')
const isOn = (r) => (r.id && (link.value?.id === r.id || chosen.value?.id === r.id)) || (!!r.slug && chosen.value?.slug === r.slug)
async function startNaming() { naming.value = true; await nextTick(); nameBox.value?.focus() }
function makeNew() {
  const n = newName.value.trim()
  if (!n) return
  if ((list.value || []).some((f) => f.name === n)) { error.value = '같은 이름의 지식이 이미 있어요.'; return }
  app.newProjectFolder = { newName: n, name: n }
  newName.value = ''
  app.folderPicker = false
}
async function remove() {
  if (newProject.value) { app.newProjectFolder = null; return }
  try { await app.detachFolder() } catch (e) { error.value = e.message }
}
function openVariation() { if (link.value?.working && link.value.variation?.url) router.push(link.value.variation.url) }
const roleText = { owner: '소유자', editor: '편집', runner: '실행', viewer: '보기' }
</script>

<template>
  <div class="fa">
    <!-- 새 프로젝트: pick the folder before starting -->
    <div v-if="newProject" class="chips">
      <span v-if="chosen" class="fchip glass-thin" data-testid="project-folder-chip" :data-type="chosen.type || 'knowledge'">
        <span class="cic" :class="`kt-${chosen.type || 'knowledge'}`"><FIcon :name="chosenIcon" :size="12" /></span><b data-no-i18n>{{ chosen.name }}</b><small>{{ chipWord(chosen) }}</small>
        <button class="x" aria-label="지식 빼기" @click="remove">×</button>
      </span>
      <button v-else class="fchip pick glass-thin press" data-testid="project-folder-pick" @click="app.folderPicker = !app.folderPicker">
        <FIcon name="folder" :size="15" /><span>지식 고르기</span><small>· 없어도 돼요</small>
      </button>
    </div>
    <!-- a chat's attached folder -->
    <div v-else-if="link?.mode === 'ref'" class="chips">
      <span class="fchip glass-thin" :class="{ working: link.working }" data-testid="chat-folder-chip">
        <button class="fname" :disabled="!link.working" :title="link.working ? '변형 보기' : link.name" @click="openVariation"><FIcon name="folder" :size="15" /><b data-no-i18n>{{ link.name }}</b></button>
        <small>{{ link.working ? '· 변형 작업 중' : '· 참고' }}</small>
        <button class="x" aria-label="지식 떼기" @click="remove">×</button>
      </span>
    </div>

    <Transition name="fade">
      <div v-if="app.folderPicker" class="picker glass" role="dialog" :aria-label="newProject ? '프로젝트 지식 고르기' : '지식 붙이기'" data-testid="folder-picker">
        <div class="ph">
          <b>{{ newProject ? '이 프로젝트가 작업할 지식' : '지식 붙이기' }}</b>
          <button class="x" aria-label="닫기" @click="app.folderPicker = false">×</button>
        </div>
        <p class="hint" data-test="picker-hint">{{ !newProject ? '에이전트가 이 지식을 읽어요. 바꿔 달라고 할 때만 변형을 만들어요.' : pickType === 'skill' || pickType === 'kit' ? '스킬 · 업무 키트는 일하는 방법으로 읽기만 해요. 결과물은 이 프로젝트에 남고, 고쳐 달라고 할 때만 변형으로 반영 요청이 돼요.' : '지식은 그 변형에서 작업하고 「반영」해야 원본에 들어가요. 스킬 · 업무 키트는 읽기만 하고 결과물은 이 프로젝트에 남아요.' }}</p>
        <!-- 유형 고르기: 전체 · 지식 · 스킬 · 업무 키트, each with its type's icon -->
        <div v-if="newProject" class="types" role="radiogroup" aria-label="유형" data-test="picker-types">
          <button v-for="t in PICK_TYPES" :key="t.v" type="button" role="radio" class="ty press" :class="{ on: pickType === t.v, none: !loading && !counts[t.v] }" :aria-checked="pickType === t.v"
            :data-test="`picker-type-${t.v}`" @click="pickType = t.v">
            <span v-if="t.v !== 'all'" class="tyi" :class="`kt-${t.v}`"><FIcon :name="TYPE_ICON[t.v]" :size="11" /></span>{{ t.label }}
          </button>
        </div>
        <div class="rows">
          <p v-if="loading" class="muted">불러오는 중…</p>
          <p v-else-if="!shown.length && !naming" class="muted" data-test="picker-empty">{{ !newProject ? '쓸 수 있는 지식이 없어요.' : EMPTY[pickType] || '작업할 수 있는 지식이 없어요. 새 지식을 만들어 보세요.' }}</p>
          <button v-for="r in shown" :key="r.key" class="row press" :class="{ on: isOn(r) }" data-test="picker-row" :data-type="r.type" :disabled="!!opening" @click="pick(r)">
            <span class="ric" :class="r.linked ? 'kt-linked' : `kt-${r.type}`"><FIcon :name="r.icon" :size="14" /></span>
            <span class="nm" data-no-i18n>{{ r.name }}</span>
            <small v-if="r.type === 'kit'" class="tplk" data-test="picker-template">업무 키트</small>
            <small v-else-if="r.type === 'skill'" class="skk" data-test="picker-skill">스킬</small>
            <small v-if="opening === r.key">여는 중…</small>
            <small v-else-if="r.type === 'skill'">{{ audienceWord(r) }}</small>
            <small v-else>{{ roleText[r.role] || r.role }}</small>
          </button>
        </div>
        <template v-if="newProject && (pickType === 'all' || pickType === 'knowledge')">
          <form v-if="naming" class="new" @submit.prevent="makeNew">
            <input ref="nameBox" v-model="newName" maxlength="80" placeholder="새 지식 이름" aria-label="새 지식 이름" />
            <button class="mk press" :disabled="!newName.trim()">만들기</button>
          </form>
          <button v-else class="row add press" data-testid="folder-new" @click="startNaming"><span class="plus">＋</span><span class="nm">새 지식</span></button>
        </template>
        <p v-if="error" class="err">{{ error }}</p>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.fa { position: static; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin: 0 0 8px; }
.fchip { display: inline-flex; align-items: center; gap: 6px; max-width: 100%; min-width: 0; height: 32px; padding: 0 6px 0 12px; border-radius: 16px; font-size: 13px; color: var(--text-primary); }
.fchip.pick { padding-right: 12px; color: var(--text-secondary); }
.fchip.pick:hover { color: var(--text-primary); }
.fchip b { font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; min-width: 0; max-width: 200px; }
.fchip small { color: var(--text-secondary); white-space: nowrap; flex: none; }
.fchip.working small { color: var(--color-info); }
.tplk { color: #6b4fc8; font-weight: 600; }
:root[data-theme="dark"] .tplk { color: #c3b2ff; }
.skk { color: #7b5cd6; font-weight: 600; }
:root[data-theme="dark"] .skk { color: #c9b8ff; }
/* a type's icon: the same icon and colour as the knowledge list's (지식 #e2a93b · 연결형 #4a5f9a · 스킬 #7b5cd6) and the type pick's (업무 키트 #6b4fc8) */
.ric, .cic, .tyi { flex: none; display: grid; place-items: center; color: #fff; background: #e2a93b; }
.ric { width: 26px; height: 26px; border-radius: 8px; }
.cic { width: 20px; height: 20px; border-radius: 6px; }
.tyi { width: 18px; height: 18px; border-radius: 5px; }
.kt-linked { background: #4a5f9a; } .kt-skill { background: #7b5cd6; } .kt-kit { background: #6b4fc8; }
.types { display: flex; gap: 6px; margin: 0 4px 8px; overflow-x: auto; scrollbar-width: none; flex: none; }
.types::-webkit-scrollbar { display: none; }
.ty { flex: none; display: inline-flex; align-items: center; gap: 5px; height: 32px; padding: 0 12px; border-radius: 16px; font-size: 13px; font-weight: 500; white-space: nowrap;
  border: 1.5px solid var(--hairline); background: var(--field-bg); color: var(--text-primary); }
.ty.on { border-color: #2a78d6; box-shadow: 0 0 0 2px rgba(42 120 214 / .18); color: #1a56c4; }
:root[data-theme="dark"] .ty.on { border-color: #8cc1ff; color: #9cc7ff; }
.ty.none:not(.on) { color: var(--text-tertiary); }
.fname { display: inline-flex; align-items: center; gap: 6px; min-width: 0; cursor: default; }
.fchip.working .fname { cursor: pointer; }
.x { width: 22px; height: 22px; flex: none; border-radius: 11px; color: var(--text-secondary); font-size: 16px; line-height: 20px; }
.x:hover { color: var(--text-primary); }
.picker { position: absolute; left: 0; right: 0; bottom: calc(100% + 10px); z-index: 30; border-radius: 20px; padding: 12px; box-shadow: var(--shadow-card); --regular-bg: var(--regular-solid-bg);
  max-height: min(420px, 55vh); display: flex; flex-direction: column; }
.ph { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 2px 4px 0 8px; font-size: 15px; }
.hint { margin: 4px 8px 8px; font-size: 12.5px; line-height: 1.45; color: var(--text-secondary); }
.rows { overflow-y: auto; min-height: 0; display: flex; flex-direction: column; gap: 2px; }
.row { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 44px; padding: 8px 10px; border-radius: 12px; text-align: left; font-size: 14.5px; color: var(--text-primary); }
.row:hover, .row.on { background: var(--cell-bg); }
.row:disabled { opacity: .6; }
.row .nm { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.row small { color: var(--text-tertiary); font-size: 12px; flex: none; }
.row.add { color: var(--text-secondary); margin-top: 4px; border-top: 1px solid var(--hairline); border-radius: 0 0 12px 12px; }
.plus { width: 17px; text-align: center; }
.new { display: flex; gap: 8px; margin-top: 6px; padding-top: 8px; border-top: 1px solid var(--hairline); }
.new input { flex: 1; min-width: 0; height: 40px; border-radius: 12px; border: 1px solid var(--hairline); background: var(--cell-bg); padding: 0 12px; font-size: 14.5px; outline: 0; }
.mk { height: 40px; padding: 0 16px; border-radius: 12px; background: #1d1d1f; color: #fff; font-size: 14px; flex: none; }
:root[data-theme="dark"] .mk { background: #f5f5f7; color: #1d1d1f; }
.mk:disabled { opacity: .45; }
.muted { margin: 8px; font-size: 13.5px; color: var(--text-secondary); }
.err { margin: 8px 8px 0; font-size: 13px; color: var(--color-error); }
</style>
