<script setup>
import { ref, computed, watch, onBeforeUnmount } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import Icon from './Icon.vue'
import SkillSheet from './SkillSheet.vue'
import { servicesOf } from './skillMeta.js'
import { api } from '../api.js'
// 「＋ 스킬 추가」 (openspec/changes/folder-as-skill — the user, 2026-12-09: 「지금 어떻게 추가할 수 있는지.. UI 가 안보여」): a skill folder of
// this computer (where a folder can be picked) or a ZIP of one (a phone too — opened here, src/skillZip.js), shown in the dropped folder's
// preview as skills only (folders/FolderDropSheet.vue skill), or the chat's 「○○ 스킬 만들어줘」
import FolderDropSheet from './folders/FolderDropSheet.vue'
import { folders as F } from '../foldersApi.js'
import { compileRules, fromPicked } from '../folderDrop.js'
import { readZip } from '../skillZip.js'
import { useApp } from '../stores/app.js'

// 스킬: the tenant skills deepagents (and cli-agent) run — and my own private ones (a skill folder not installed for the company: server
// lib/folders/skills.js) — each with a short summary, the scheduled tasks that use it, and ways to schedule it or remove it.
const props = defineProps({ name: String })
const router = useRouter()
const route = useRoute()
const app = useApp()
const items = ref([])
const skill = ref(null)
const err = ref('')
const sheet = ref(false)
const presets = [
  { label: '매일 아침 8시', cron: '0 8 * * *' },
  { label: '하루 두 번(12·21시)', cron: '0 12,21 * * *' },
  { label: '평일 장중 매시', cron: '0 9-15 * * 1-5' },
  { label: '매주 월 9시', cron: '0 9 * * 1' },
]
const pick = ref(null)
const params = ref('')
const busy = ref(false)

async function load() {
  err.value = ''
  skill.value = null
  if (props.name) {
    try { skill.value = await api(`/skills/${encodeURIComponent(props.name)}`) } catch (e) { err.value = '스킬을 불러오지 못했어요. ' + e.message.slice(0, 100) }
  } else {
    // the installed ones (deepagents) and the skill folders I can see — my private ones are only there
    const [installed, mine] = await Promise.all([api('/skills').catch(() => []), F.skills().catch(() => [])])
    const byName = new Map(mine.map((m) => [m.name, m]))
    const list = installed.map((s) => ({ ...s, folder: byName.get(s.name)?.folder || null, needs: byName.get(s.name)?.needs || [], visibility: 'tenant' }))
    for (const m of mine) {
      if (list.some((s) => s.name === m.name)) continue
      list.push({ name: m.name, description: m.folder?.description || '', missions: [], folder: m.folder, needs: m.needs || [], visibility: m.visibility, mine: m.mine })
    }
    items.value = list
  }
}
// a private skill is not installed (no detail page from the agents' side): its folder opens
function openItem(s) {
  if (s.visibility === 'private' && s.folder?.slug) return router.push(`/folders/${s.folder.slug}`)
  router.push(`/settings/skills/${encodeURIComponent(s.name)}`)
}
const count = computed(() => items.value.length)

// ---------- ＋ 스킬 추가 ----------
// 「폴더 고르기」 where a folder can be picked (a computer's browser · the desktop app; not a phone's)
const canPickDir = typeof window !== 'undefined' && 'webkitdirectory' in HTMLInputElement.prototype && !!window.matchMedia?.('(hover: hover)').matches
const addMenu = ref(false)
const dirInput = ref(null)
const zipInput = ref(null)
const sheetScan = ref(null)    // {scan, rules} — the preview, as skills
const reading = ref('')
const note = ref('')
let rules = null
const rulesNow = async () => (rules ||= compileRules(await F.uploadRules()))
function choose(input) { addMenu.value = false; input?.click() }
async function pickedDir(e) {
  const list = [...(e.target.files || [])]
  e.target.value = ''
  if (!list.length) return
  try { const r = await rulesNow(); sheetScan.value = { scan: await fromPicked(list, r), rules: r } } catch (x) { err.value = x.message }
}
async function pickedZip(e) {
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  reading.value = 'ZIP 을 여는 중…'
  try { const r = await rulesNow(); sheetScan.value = { scan: await readZip(file), rules: r } } catch (x) { err.value = x.message } finally { reading.value = '' }
}
function fromChat() { addMenu.value = false; router.push('/chat').then(() => { app.prefill = '스킬 만들어줘 — 하는 일: ' }) }
function registered(r) {
  sheetScan.value = null
  note.value = `스킬로 등록했어요 — ${r.names.join(', ')}`
  setTimeout(() => { note.value = '' }, 4000)
  load()
}
// (from a skill's 「○○ 스킬이 필요해요 › 폴더 · ZIP 올리기」: the menu opens)
watch(() => route.query.add, (v) => { if (v === '1' && !props.name) addMenu.value = true }, { immediate: true })
const closeMenu = (e) => { if (addMenu.value && !e.target.closest?.('.addwrap')) addMenu.value = false }
document.addEventListener('pointerdown', closeMenu)
onBeforeUnmount(() => document.removeEventListener('pointerdown', closeMenu))
watch(() => props.name, load, { immediate: true })

async function schedule() {
  let p = {}
  try { p = params.value.trim() ? JSON.parse(params.value) : {} } catch { err.value = '입력값은 JSON 형식이어야 해요.'; return }
  busy.value = true
  try {
    await api(`/skills/${encodeURIComponent(props.name)}/missions`, { method: 'POST', body: { cron: pick.value.cron, params: p } })
    pick.value = null
    params.value = ''
    await load()
  } finally { busy.value = false }
}
async function remove() {
  if (!confirm(`${props.name} 스킬을 삭제할까요? 이 스킬을 쓰는 예약 작업은 실패하게 됩니다.`)) return
  await api(`/skills/${encodeURIComponent(props.name)}`, { method: 'DELETE' })
  router.push('/settings/skills')
}
</script>

<template>
  <div v-if="!name">
    <div class="caprow">
      <p class="cap" data-test="skill-list-cap">스킬 {{ count }}개 · 스킬 폴더나 ZIP 을 올리거나, 채팅에서 "○○ 스킬 만들어줘"라고 해서 추가해요.</p>
      <div class="addwrap">
        <button class="add press" data-test="skill-add" :aria-expanded="addMenu" aria-haspopup="menu" @click="addMenu = !addMenu"><Icon name="plus" :size="15" /> 스킬 추가</button>
        <div v-if="addMenu" class="addmenu glass" role="menu" data-test="skill-add-menu">
          <button v-if="canPickDir" class="mi press" role="menuitem" data-test="skill-add-folder" @click="choose(dirInput)"><b>폴더 고르기</b><small>SKILL.md 가 있는 스킬 폴더(여러 스킬이 있는 .claude/skills 도)</small></button>
          <button class="mi press" role="menuitem" data-test="skill-add-zip" @click="choose(zipInput)"><b>ZIP 고르기</b><small>스킬 폴더를 묶은 ZIP — 이 화면에서 풀어 확인해요</small></button>
          <button class="mi press" role="menuitem" data-test="skill-add-chat" @click="fromChat"><b>채팅으로 만들기</b><small>"○○ 스킬 만들어줘"라고 하면 초안을 만들어 드려요</small></button>
        </div>
      </div>
    </div>
    <input ref="dirInput" class="pick" type="file" webkitdirectory multiple tabindex="-1" aria-hidden="true" data-test="skill-add-dir-input" @change="pickedDir" />
    <input ref="zipInput" class="pick" type="file" accept=".zip,application/zip,application/x-zip-compressed" tabindex="-1" aria-hidden="true" data-test="skill-add-zip-input" @change="pickedZip" />
    <p v-if="reading" class="cap">{{ reading }}</p>
    <p v-if="note" class="ok" data-test="skill-add-done" role="status">{{ note }}</p>
    <p v-if="err" class="err" role="alert">{{ err }}</p>
    <div class="list glass">
      <button v-for="s in items" :key="s.name" class="li" data-test="skill-item" :data-skill="s.name" @click="openItem(s)">
        <div class="main">
          <b><span data-no-i18n>{{ s.name }}</span><span v-if="s.visibility === 'private'" class="tag" data-test="skill-item-private">내 스킬 · 비공개</span><span v-if="s.missions?.length" class="tag">예약 {{ s.missions.length }}</span><span v-if="s.needs?.length" class="tag need" data-test="skill-item-needs" :title="s.needs.map((n) => n.name).join(', ')">필요한 스킬 {{ s.needs.length }}개 없음</span></b>
          <small data-no-i18n>{{ s.description }}</small>
        </div>
        <Icon name="chevron" :size="16" />
      </button>
      <p v-if="!items.length" class="none">아직 스킬이 없어요 — 「＋ 스킬 추가」로 스킬 폴더나 ZIP 을 올려 보세요.</p>
    </div>
    <Teleport to="body">
      <FolderDropSheet v-if="sheetScan" :scan="sheetScan.scan" :rules="sheetScan.rules" mode="new" skill @close="sheetScan = null" @skills="registered" />
    </Teleport>
  </div>

  <div v-else class="detail">
    <p v-if="err" class="err">{{ err }}</p>
    <template v-if="skill">
      <h2 class="serif">{{ skill.name }}</h2>
      <p class="desc">{{ skill.description }}</p>
      <div class="meta">
        <span v-for="s in servicesOf(skill.tools)" :key="s" class="svc">{{ s }}</span>
        <span v-if="skill.stepCount" class="count">절차 {{ skill.stepCount }}단계</span>
      </div>

      <div class="list glass">
        <div v-if="skill.steps?.length" class="block">
          <p class="lab">절차</p>
          <ol class="steps"><li v-for="(s, i) in skill.steps" :key="i">{{ s }}</li></ol>
          <p v-if="skill.stepCount > skill.steps.length" class="lab">… 외 {{ skill.stepCount - skill.steps.length }}단계</p>
        </div>
        <div v-if="skill.tools?.length" class="block">
          <p class="lab">쓰는 도구</p>
          <div class="tools"><span v-for="t in skill.tools" :key="t">{{ t }}</span></div>
        </div>
        <button class="row" @click="sheet = true"><span>SKILL.md 전체 보기</span><Icon name="expand" :size="16" /></button>
      </div>

      <p class="cap">이 스킬을 쓰는 예약 작업</p>
      <div class="list glass">
        <button v-for="m in skill.missions" :key="m.id" class="row" @click="router.push('/settings/schedules')">
          <span>{{ m.name }}<span v-if="m.paused" class="tag">일시정지</span></span><small>{{ m.cron }}</small>
        </button>
        <p v-if="!skill.missions?.length" class="none">아직 없어요.</p>
      </div>
      <div class="chips">
        <button v-for="p in presets" :key="p.label" class="chip press" :class="{ on: pick === p }" @click="pick = pick === p ? null : p">{{ p.label }}</button>
      </div>
      <template v-if="pick">
        <textarea v-model="params" rows="2" placeholder='입력값(JSON) 예: {"channel":"@경제사냥꾼"}' />
        <button class="dark-btn" :disabled="busy" @click="schedule">{{ busy ? '등록하는 중…' : `${pick.label} 예약 만들기` }}</button>
      </template>
      <button class="pill-btn danger" @click="remove">스킬 삭제</button>
      <SkillSheet v-if="sheet" :skill="skill" @close="sheet = false" />
    </template>
  </div>
</template>

<style scoped>
.cap { color: var(--text-secondary); font-size: 14px; margin: 0 0 14px; }
.caprow { display: flex; align-items: flex-start; gap: 12px; }
.caprow .cap { flex: 1; min-width: 0; word-break: keep-all; }
.addwrap { position: relative; flex: none; }
.add { height: 36px; padding: 0 14px; border-radius: 18px; display: inline-flex; align-items: center; gap: 4px; font-size: 13.5px; background: var(--ink); color: var(--ink-inverse); }
.addmenu { position: absolute; right: 0; top: 42px; z-index: 5; width: 280px; border-radius: 18px; padding: 6px; display: flex; flex-direction: column; box-shadow: 0 12px 40px rgba(0, 0, 0, .18); --regular-bg: var(--regular-solid-bg); }
.addmenu .mi { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 10px 12px; border-radius: 12px; text-align: left; }
.addmenu .mi:hover { background: var(--button-bg); }
.addmenu .mi b { font-size: 14px; font-weight: 600; }
.addmenu .mi small { font-size: 12px; color: var(--text-secondary); line-height: 1.45; }
.pick { position: absolute; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.ok { color: #1f8a4c; font-size: 13.5px; margin: 0 0 12px; }
.tag.need { background: rgba(255 160 60 / .16); color: #b4530b; }
:root[data-theme="dark"] .tag.need { color: #ffb870; }
:root[data-theme="dark"] .ok { color: #7fd8a3; }
.list { border-radius: 24px; padding: 4px 22px; margin-bottom: 14px; display: flex; flex-direction: column; }
.li { display: flex; align-items: center; gap: 12px; padding: 16px 0; border-bottom: 1px solid var(--hairline); text-align: left; }
.li:last-child { border-bottom: 0; }
.main { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.main b { font-weight: 450; display: flex; flex-wrap: wrap; gap: 4px 8px; align-items: center; word-break: break-all; }
.main small { color: var(--text-secondary); font-size: 13px; line-height: 1.45; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.tag { font-size: 11.5px; padding: 2px 8px; border-radius: 9999px; background: var(--field-bg); color: var(--text-secondary); font-weight: 400; white-space: nowrap; word-break: keep-all; }
h2 { font-size: 28px; font-weight: 400; margin: 0 0 6px; word-break: break-all; }
.desc { margin: 0 0 10px; color: var(--text-secondary); font-size: 14.5px; line-height: 1.55; }
.meta { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; margin-bottom: 14px; }
.svc { font-size: 12.5px; padding: 3px 10px; border-radius: 9999px; background: var(--field-bg); }
.count { font-size: 12.5px; color: var(--text-secondary); }
.block { padding: 14px 0; border-bottom: 1px solid var(--hairline); }
.lab { margin: 0 0 6px; font-size: 12.5px; color: var(--text-secondary); }
.steps { margin: 0; padding-left: 1.3em; font-size: 14px; line-height: 1.55; }
.tools { display: flex; flex-wrap: wrap; gap: 5px; }
.tools span { font: 11.5px ui-monospace, Menlo, monospace; padding: 3px 8px; border-radius: 9999px; background: var(--field-bg); color: var(--text-secondary); }
.row { display: flex; justify-content: space-between; align-items: center; gap: 12px; padding: 14px 0; border-bottom: 1px solid var(--hairline); font-size: 15px; text-align: left; }
.row:last-child { border-bottom: 0; }
.row .tag { margin-left: 6px; }
.row small { color: var(--text-secondary); font-family: ui-monospace, Menlo, monospace; font-size: 12.5px; }
.none { margin: 14px 0; color: var(--text-secondary); font-size: 14px; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px; }
.chip { height: 34px; padding: 0 13px; border-radius: 9999px; background: var(--field-bg); font-size: 13.5px; }
.chip.on { background: var(--ink); color: var(--ink-inverse); }
textarea { width: 100%; box-sizing: border-box; border: 0; outline: 0; border-radius: 14px; padding: 10px 14px; background: var(--field-bg); font: 13px ui-monospace, Menlo, monospace; resize: vertical; margin-bottom: 8px; }
.dark-btn { height: 40px; margin-bottom: 18px; }
:root[data-theme="dark"] .dark-btn { background: #f5f5f7; color: #1d1d1f; }
.pill-btn { height: 38px; margin-top: 8px; }
.danger { color: var(--color-error); }
.err { color: var(--color-error); font-size: 13px; }
</style>
