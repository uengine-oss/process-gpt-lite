<script setup>
// 「＋ 스킬 추가」 (openspec/changes/folder-as-skill · skill-size-no-limit): a skill folder of this computer (where a folder can be picked) or a
// ZIP of one (a phone too — opened here, src/skillZip.js), shown in the dropped folder's preview as skills only (folders/FolderDropSheet.vue
// skill), or the chat's 「○○ 스킬 만들어줘」. One part, three places — 설정 › 스킬 (SkillList.vue), the folder list beside 「새 폴더」
// (FolderList.vue) and the folder screen's 「올리기 ▾ › 스킬 추가」 (FolderDetail.vue: button=false, its menu calls pickDir · pickZip · fromChat).
// What is picked becomes a skill folder of its own — never a file of the folder being looked at (that is 「폴더 올리기」's preview).
// The user (2026-12-10): 「스킬등록하는 버튼은 아직 반영이 안됐나? 폴더에 등록해서 등록하는 우회로만 반영된..」
import { ref, onBeforeUnmount } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import FolderDropSheet from './folders/FolderDropSheet.vue'
import { folders as F } from '../foldersApi.js'
import { compileRules, fromPicked } from '../folderDrop.js'
import { readZip, zipLimits } from '../skillZip.js'
import { useApp } from '../stores/app.js'

const props = defineProps({
  button: { type: Boolean, default: true },   // false: no button of its own (a menu elsewhere calls pickDir · pickZip · fromChat)
  variant: { type: String, default: 'dark' }, // 'dark' (설정 › 스킬) · 'pill' (the folder list's header)
})
// registered: {results, names} (FolderDropSheet's 'skills') · say: a line for the page to show (a ZIP it could not open …)
const emit = defineEmits(['registered', 'say'])
const router = useRouter()
const app = useApp()
// 「폴더 고르기」 where a folder can be picked (a computer's browser · the desktop app; not a phone's)
const canPickDir = typeof window !== 'undefined' && 'webkitdirectory' in HTMLInputElement.prototype && !!window.matchMedia?.('(hover: hover)').matches
const addMenu = ref(null)     // {x, y} — beside the button (a phone: from the bottom), in the page's body so no parent clips or moves it
const btn = ref(null)
const dirInput = ref(null)
const zipInput = ref(null)
const sheetScan = ref(null)    // {scan, rules} — the preview, as skills
const reading = ref('')
let rules = null
const rulesNow = async () => (rules ||= compileRules(await F.uploadRules()))
function choose(input) { addMenu.value = null; input?.click() }
const pickDir = () => choose(dirInput.value)
const pickZip = () => choose(zipInput.value)
async function pickedDir(e) {
  addMenu.value = null
  const list = [...(e.target.files || [])]
  e.target.value = ''
  if (!list.length) return
  try { const r = await rulesNow(); sheetScan.value = { scan: await fromPicked(list, r), rules: r } } catch (x) { emit('say', x.message) }
}
async function pickedZip(e) {
  addMenu.value = null
  const file = e.target.files?.[0]
  e.target.value = ''
  if (!file) return
  reading.value = 'ZIP 을 여는 중…'
  try { const r = await rulesNow(); sheetScan.value = { scan: await readZip(file, zipLimits(r.limits)), rules: r } } catch (x) { emit('say', x.message) } finally { reading.value = '' }
}
function fromChat() { addMenu.value = null; router.push('/chat').then(() => { app.prefill = '스킬 만들어줘 — 하는 일: ' }) }
function registered(r) { sheetScan.value = null; emit('registered', r) }
function openMenu() {
  const b = btn.value?.getBoundingClientRect()
  addMenu.value = b ? { x: Math.max(12, Math.min(window.innerWidth - 292, b.right - 280)), y: b.bottom + 6 } : { x: 12, y: 80 }
}
const toggle = () => (addMenu.value ? (addMenu.value = null) : openMenu())
const closeMenu = (e) => { if (addMenu.value && !e.target.closest?.('.addwrap, .skill-addmenu')) addMenu.value = null }
document.addEventListener('pointerdown', closeMenu)
onBeforeUnmount(() => document.removeEventListener('pointerdown', closeMenu))
defineExpose({ openMenu, pickDir, pickZip, fromChat, canPickDir })
</script>

<template>
  <div class="addwrap" :class="{ headless: !button }">
    <template v-if="button">
      <button ref="btn" class="add press" :class="variant === 'pill' ? 'pill-btn pill' : 'dark'" data-test="skill-add" :aria-expanded="!!addMenu" aria-haspopup="menu" @click="toggle"><Icon name="plus" :size="15" /> 스킬 추가</button>
    </template>
    <Teleport to="body">
      <div v-if="addMenu" class="skill-addveil" @click.self="addMenu = null" />
      <div v-if="addMenu" class="skill-addmenu glass" role="menu" data-test="skill-add-menu" :style="{ left: `${addMenu.x}px`, top: `${addMenu.y}px` }">
        <button v-if="canPickDir" class="mi press" role="menuitem" data-test="skill-add-folder" @click="pickDir"><b>폴더 고르기</b><small>SKILL.md 가 있는 스킬 폴더(여러 스킬이 있는 .claude/skills 도)</small></button>
        <button class="mi press" role="menuitem" data-test="skill-add-zip" @click="pickZip"><b>ZIP 고르기</b><small>스킬 폴더를 묶은 ZIP — 이 화면에서 풀어 확인해요</small></button>
        <button class="mi press" role="menuitem" data-test="skill-add-chat" @click="fromChat"><b>채팅으로 만들기</b><small>"○○ 스킬 만들어줘"라고 하면 초안을 만들어 드려요</small></button>
      </div>
    </Teleport>
    <input ref="dirInput" class="pick" type="file" webkitdirectory multiple tabindex="-1" aria-hidden="true" data-test="skill-add-dir-input" @change="pickedDir" />
    <input ref="zipInput" class="pick" type="file" accept=".zip,application/zip,application/x-zip-compressed" tabindex="-1" aria-hidden="true" data-test="skill-add-zip-input" @change="pickedZip" />
    <span v-if="reading" class="reading" role="status">{{ reading }}</span>
    <Teleport to="body">
      <FolderDropSheet v-if="sheetScan" :scan="sheetScan.scan" :rules="sheetScan.rules" mode="new" skill @close="sheetScan = null" @skills="registered" />
    </Teleport>
  </div>
</template>

<style scoped>
.addwrap { position: relative; flex: none; }
.addwrap.headless { position: absolute; width: 0; height: 0; overflow: visible; }
.add { display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; }
.add.dark { height: 36px; padding: 0 14px; border-radius: 18px; font-size: 13.5px; background: var(--ink); color: var(--ink-inverse); }
.add.pill { height: 40px; font-size: 14px; gap: 6px; }
.skill-addveil { position: fixed; inset: 0; z-index: 45; }
.skill-addmenu { position: fixed; z-index: 46; width: 280px; border-radius: 18px; padding: 6px; display: flex; flex-direction: column; box-shadow: 0 12px 40px rgba(0, 0, 0, .18); --regular-bg: var(--regular-solid-bg); text-align: left; }
.skill-addmenu .mi { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: 10px 12px; border-radius: 12px; text-align: left; color: var(--text-primary); }
.skill-addmenu .mi:hover { background: var(--button-bg); }
.skill-addmenu .mi b { font-size: 14px; font-weight: 600; }
.skill-addmenu .mi small { font-size: 12px; color: var(--text-secondary); line-height: 1.45; }
.pick { position: fixed; left: -9999px; top: 0; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.reading { position: absolute; right: 0; top: calc(100% + 6px); white-space: nowrap; font-size: 12.5px; color: var(--text-secondary); }
/* a phone: the menu comes up from the bottom (the folder screen's menus do the same) */
@media (max-width: 760px) {
  .skill-addveil { background: rgba(20, 24, 32, .28); }
  .skill-addmenu { left: 0 !important; right: 0; top: auto !important; bottom: 0; width: auto; border-radius: 20px 20px 0 0; padding: 10px 10px calc(14px + env(safe-area-inset-bottom)); }
  .skill-addmenu .mi { min-height: 52px; }
}
</style>
