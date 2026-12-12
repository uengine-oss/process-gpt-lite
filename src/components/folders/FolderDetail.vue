<script setup>
// 폴더 하나: 왼쪽은 기준본(main) 파일 트리·이력·색인, 오른쪽은 변형 목록과 일괄 반영.
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import { useRouter, useRoute } from 'vue-router'
// a file row is dragged like any file of the app (src/fileDrag.js): into a messenger conversation (a link), the AI chat, another folder;
// files of the app dropped here go into this folder (server lib/fileRefs.js dropInto)
import { startDrag, folderItem, dragKind, dragging as draggedItems, itemsOf, zoneWords } from '../../fileDrag.js'
import Icon from '../Icon.vue'
import FIcon from './FIcon.vue'
import Avatar from './Avatar.vue'
// reference slots (참조 자리 — server lib/folders/refs.js): other folders' material this folder only points at
import RefSheet from './RefSheet.vue'
import MergeSheet from './MergeSheet.vue'
import ShareSheet from './ShareSheet.vue'
import SeatPill from './SeatPill.vue'
// 「작업실」 — where to open it (variation seats P1): my variations of this folder (this PC in the desktop app, or the server workroom), a new
// one, main for editors (SeatSheet); a variation whose working copy is on this very computer says 「이 PC 에서」 (src/desktopSeats.js)
import SeatSheet from './SeatSheet.vue'
import { bridge as seatBridge, pcSeatOf, refreshPcSeats } from '../../desktopSeats.js'
// 에이전트 자산 · the computers that upload this folder (champion folders — src/desktopFolders.js, server lib/folders/kit.js · sources.js)
import KitTab from './KitTab.vue'
import { bridge as pcBridge, pcFolders, refreshPcFolders, pcFolderOf, stateText, stopped, whyText, reasonText } from '../../desktopFolders.js'
import { folders as F, whoOf, holderName, roleLabel, statusLabel, sourceLabel, indexLabel, ago, prLabel } from '../../foldersApi.js'
import { kindOf, kindLabel, baseName, fmtSize } from './fileKind.js'
// process lanes that read this item as their 업무 키트 (folder.lanes) — 「레인 키트」 until its owner makes it one (templateMark.js), and a
// kit's composition (에이전트 · 스킬 · 지침 · 참고 지식)
import { laneNames, kitGroupOf, KIT_GROUPS } from './templateMark.js'
// 유형 (openspec/changes/knowledge-types — 지식 · 스킬 · 업무 키트 are one item's type): ⋯ › 「유형」 and the bands change it in place
// (TypeChange.vue); the top SKILL.md is found by the files' names (src/knowledgeType.js — the server's rules)
import TypeChange, { placeText } from './TypeChange.vue'
import { typeOf, signalParts } from '../../knowledgeType.js'
// files another app shared (Android's share sheet), put in this folder after 「이 폴더에 넣기」 (components/ShareArrival.vue)
import { inbox } from '../../shareInbox.js'
// 「이 키트로 일 시작」 opens the new project (server lib/folders/templates.js)
import { useApp } from '../../stores/app.js'
// a folder of the computer dropped here or picked with 「폴더 올리기」: walked, previewed, then up once (src/folderDrop.js)
import FolderDropSheet from './FolderDropSheet.vue'
// 「스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?」 — a new SKILL.md in this plain folder, or the menu's 「스킬로 등록」 (server
// lib/folders/skillOffer.js)
import SkillOfferPanel from './SkillOfferPanel.vue'
// 「GitHub 와 동기화」 폴더의 띠 — 받기 · 올리기 · 등록 확인 (server lib/folders/gitSync.js)
import GithubSyncBand from './GithubSyncBand.vue'
// 「올리기 ▾ › 스킬 추가」 — the same part as 설정 › 스킬 · the folder list (openspec/changes/skill-size-no-limit): what is picked becomes a
// skill folder of its own, never a file of this folder (that is 「폴더 올리기」's preview), and that skill folder opens
import SkillAdd from '../SkillAdd.vue'
import { compileRules, entriesOf, walk, fromPicked } from '../../folderDrop.js'
// 휴지통 (server lib/folders/trash.js): a file or a sub-folder goes to this folder's trash (editors), the whole folder to the trash (its
// owner) — asked first in the page (ConfirmSheet), 「되살리기」 right after, and 「휴지통」 opens this folder's trash
import ConfirmSheet from './ConfirmSheet.vue'
import { trash as TRASH } from './trashApi.js'
// 스킬의 「개선 후보」 탭 (server lib/folders/skillForks.js — change skill-fork-lifecycle)
import SkillCandidates from '../skills/SkillCandidates.vue'

const props = defineProps({ slug: String })
const emit = defineEmits(['preview'])
const router = useRouter()
const route = useRoute()
const folder = ref(null)
// the work folder of an instance started from a mail (server lib/mailWork.js — settings.work)
const work = computed(() => folder.value?.settings?.work || null)
const files = ref([])
const err = ref('')
const tab = ref('files')
const showPast = ref(false)
const picked = ref([])
const merging = ref(null)       // {ids} or {integration}
const sharing = ref(false)
const choosing = ref(false)
if (seatBridge()) refreshPcSeats()
// commits only this PC had of a working copy of this folder that went (kept in the app 30 days — desktop runner/seats.js keepCommit): a line here
const pcKept = ref([])
const toast = ref('')
const closed = ref(new Set())
const uploading = ref('')
const dragging = ref(false)
const cand = ref(null)
const skill = ref(null)        // skill folders: author, visibility, agents & bosses, contributions, merge right, my fork
const cands = ref(null)        // skill folders: the improvement candidates ({candidates, canMerge, forks})
const offer = ref(null)        // a plain folder's skills being asked about ({ask, skills}) — or {all: true} from the menu's 「스킬로 등록」
const sharing2 = ref(false)
const fileInput = ref(null)
const dirInput = ref(null)
const dropSheet = ref(null)    // {scan, rules} — the preview of a folder from the computer
const scanning = ref('')       // 「폴더를 살피는 중…」 while a dropped folder is walked
// 「폴더 올리기」 where a folder can be picked (a computer's browser · the desktop app; not a phone's)
const canPickDir = typeof window !== 'undefined' && 'webkitdirectory' in HTMLInputElement.prototype && !!window.matchMedia?.('(hover: hover)').matches
// the folder's reference slots as I see them: ok (its files come with the tree, each with `ref`) · locked · dangling · trashed (its original
// folder is in the trash — server lib/folders/trash.js)
const refs = ref([])
const addingRef = ref(false)
const say = (t) => { toast.value = t; setTimeout(() => { if (toast.value === t) toast.value = '' }, 2800) }

const can = (need) => ({ viewer: 1, runner: 2, editor: 3, owner: 4 })[folder.value?.role] >= ({ viewer: 1, runner: 2, editor: 3, owner: 4 })[need]
const kit = ref([])
const sources = ref([])
const champion = computed(() => !!folder.value?.settings?.champion)
// a work kit (업무 키트 — server lib/folders/templates.js): {description, outputs, file} from its TEMPLATE.md, or null
const app = useApp()
const tpl = computed(() => folder.value?.template || null)
// a folder taken from GitHub (server lib/folders/gitImport.js): where it came from — repository · branch · commit —, its state while the
// files come, 「GitHub 에서 다시 받기」 (only while the folder is as the last import left it) and, when it failed, 「다시 시도」 · 「지우기」
const origin = computed(() => folder.value?.origin || null)
const pulling = ref(false)
// (why 「다시 받기」 did not take it — the folder changed since, the branch is gone, no access: kept in the band until the next press, a
// toast is gone before a sentence this long is read)
const pullErr = ref('')
const STAGE = { queued: '차례를 기다리는 중', checking: '받은 파일을 살피는 중', saving: '지식에 넣는 중' }
const stageText = computed(() => {
  const o = origin.value
  if (!o?.running) return ''
  if (o.state !== 'fetching') return STAGE[o.state] || '가져오는 중'
  const p = o.progress || {}
  const size = p.bytes ? ` · ${fmtSize(p.bytes)}` : ''
  return p.phase === 'receive' ? `GitHub 에서 받는 중 ${p.pct || 0}%${size}` : p.phase === 'deltas' ? `받은 것을 정리하는 중 ${p.pct || 0}%${size}` : 'GitHub 에 요청하는 중'
})
const leftWord = { symlink: '링크', submodule: '하위 저장소', gitmodules: '.gitmodules', lfsconfig: '.lfsconfig', path: 'git 제어 경로', name: '비밀 파일', large: '큰 파일', shape: '열쇠 · 토큰이 든 파일' }
// (each kind a word of its own — the English page translates the words)
const leftParts = computed(() => Object.entries(origin.value?.left?.by || {}).map(([k, n]) => ({ k, word: leftWord[k] || k, n })))
async function pullGithub() {
  if (pulling.value) return
  pulling.value = true
  pullErr.value = ''
  try {
    const r = await F.githubPull(props.slug)
    say(r.upToDate ? '이미 GitHub 의 최신 판이에요' : 'GitHub 에서 새 판을 받고 있어요')
    await load()
  } catch (e) { pullErr.value = e.message } finally { pulling.value = false }
}
async function discardImport() {
  if (!confirm('가져오지 못한 이 지식을 지울까요? 아직 파일이 없어요.')) return
  try { await F.removeEmpty(props.slug); router.push('/folders') } catch (e) { say(e.message) }
}
// a managed knowledge of its own (not a work folder, not a project's): what can be a work kit or a skill
const plain = computed(() => folder.value?.kind === 'managed' && !folder.value?.settings?.work && !folder.value?.settings?.project)
// its main is written as a knowledge item's: a managed one, and one whose type became a skill (its editors keep uploading and saving into it —
// openspec/changes/knowledge-types, user 12-12 (나); server folders/service.js writesAsKnowledge)
const writesMain = computed(() => folder.value?.kind === 'managed' || (folder.value?.kind === 'skill' && !!folder.value?.settings?.from_knowledge))
const mayTemplate = computed(() => plain.value && can('owner'))
// read as a kit by process lanes but not one: the band says which lanes, and the owner can make it one right there
const laneUse = computed(() => (folder.value?.kind === 'managed' && Array.isArray(folder.value?.lanes) && folder.value.lanes.length ? laneNames(folder.value.lanes) : ''))
const starting = ref(false)
// 「이 키트로 일 시작」: the project's name in the band itself (a browser prompt is not part of the page — nor of a recording)
const naming = ref(false)
const projectName = ref('')
const nameBox = ref(null)
async function askName() { naming.value = true; projectName.value = ''; await new Promise((r) => setTimeout(r)); nameBox.value?.focus() }
async function startFromTemplate() {
  const title = projectName.value.trim()
  if (!title) return
  starting.value = true
  try {
    const t = await F.startProject(props.slug, title)
    await app.loadProjects().catch(() => {})
    router.push(`/projects/${t.id}`)
  } catch (e) { say(e.message) } finally { starting.value = false }
}
// this computer's upload of this folder (only in the desktop app — its bridge's list(); no path)
const mine = computed(() => (folder.value && pcFolders.ready ? pcFolderOf(folder.value.id) : null))
const syncing = ref('')
async function load() {
  try {
    const [f, t, k, rs] = await Promise.all([F.get(props.slug), F.tree(props.slug), F.kit(props.slug).catch(() => []), F.refs(props.slug).catch(() => [])])
    folder.value = f; files.value = t; kit.value = k; refs.value = rs
    sources.value = f.settings?.champion ? await F.sources(props.slug).catch(() => []) : []
    if (pcBridge()?.list) refreshPcFolders()
    if (seatBridge()?.kept) pcKept.value = await seatBridge().kept(f.id).catch(() => [])
    if (f.kind === 'skill') [skill.value, cands.value] = await Promise.all([F.skillInfo(props.slug).catch(() => null), F.skillCandidates(props.slug).catch(() => null)])
    else { skill.value = null; cands.value = null }
    // (asked once per new SKILL.md; a band already open stays as it is — what was registered in it is said there)
    if (f.kind === 'managed' && !offer.value && can('editor')) {
      const o = await F.skillOffer(props.slug).catch(() => null)
      offer.value = o?.ask ? { all: false, n: o.skills.length, key: o.skills.map((x) => x.dir).join('|') } : null
    }
    picked.value = picked.value.filter((id) => f.variations.some((v) => v.id === id && v.status === 'ready'))
    if (f.kind === 'linked' && !cand.value) cand.value = await F.candidates(props.slug).catch(() => null)
  } catch (e) { err.value = e.message }
}
onMounted(() => {
  load()
  // a folder just made from a dropped one (FolderList dropDone): what is to be said about it, and its index a moment later
  const note = window.history.state?.dropNote
  if (note) { say(note); setTimeout(load, 1500); window.history.replaceState({ ...window.history.state, dropNote: null }, '') }
})
defineExpose({ load })
watch(() => props.slug, () => { folder.value = null; cand.value = null; offer.value = null; openedAt = Date.now(); load() })
// agents finish runs and cards get made in the background — and a new item's type is decided from its first content: keep the view fresh
// (main ahead of what its index read — server indexer.js index_state.head: an item just dropped, its files indexed a moment later, and with
// them its bands (a work kit's composition, 「스킬이 포함된 지식입니다」, the top SKILL.md's offer). Followed for two minutes from opening — an index
// that keeps failing is not polled for ever)
let openedAt = Date.now()
const indexBehind = computed(() => {
  const f = folder.value, h = f?.index_state?.head
  return !!(h && f.history?.[0]?.sha && f.history[0].sha !== h && Date.now() - openedAt < 120_000)
})
const busy = computed(() => folder.value && (folder.value.variations.some((v) => v.status === 'open') || folder.value.index_state?.state === 'indexing' || indexBehind.value || ['pending', 'running'].includes(folder.value.type_auto?.state)))
let poll = setInterval(() => { if (busy.value && !merging.value) load() }, 4000)
// (the files coming from GitHub: followed closely — the band's progress and the files as soon as they land)
const ghPoll = setInterval(() => { if (origin.value?.running) load() }, 1500)
onBeforeUnmount(() => { clearInterval(poll); clearInterval(ghPoll) })

// the folder's own files by folder; a slot is a row of its own where it is — a folder-like one among the folders (its files under it),
// a readable file slot among the files
const ownFiles = computed(() => files.value.filter((f) => !f.ref))
const slotFiles = (s) => files.value.filter((f) => f.ref?.id === s.id)
const tree = computed(() => {
  const dirs = new Map(), top = []
  for (const f of ownFiles.value) {
    const i = f.path.lastIndexOf('/')
    if (i < 0) { top.push(f); continue }
    const d = f.path.slice(0, i)
    if (!dirs.has(d)) dirs.set(d, [])
    dirs.get(d).push(f)
  }
  const fileSlot = (s) => s.state === 'ok' && s.type === 'file'
  const groups = [...[...dirs.entries()].map(([d, list]) => ({ key: `d:${d}`, d, list })), ...refs.value.filter((s) => !fileSlot(s)).map((s) => ({ key: `s:${s.id}`, d: s.slot, slot: s, list: slotFiles(s) }))]
  const rows = [...top.map((f) => ({ key: `f:${f.path}`, f })), ...refs.value.filter(fileSlot).map((s) => ({ key: `s:${s.id}`, slot: s, f: slotFiles(s)[0] || { path: s.slot, ref: { id: s.id } } }))]
  return { dirs: groups.sort((a, b) => a.d.localeCompare(b.d)), top: rows.sort((a, b) => (a.f?.path || '').localeCompare(b.f?.path || '')) }
})
// a slot's second words: where it points (for a reader of the original), or why it gives nothing
// (hidden: files of this folder a commit from elsewhere put under the slot — the slot wins, they show again when it goes)
const slotMeta = (s) => (s.state === 'locked' ? '볼 수 없는 자료' : s.state === 'dangling' ? '원본에서 찾을 수 없음' : s.state === 'trashed' ? '원본 지식이 휴지통에 있음'
  : `${s.from?.name || ''}${s.type === 'folder' ? '' : ` / ${s.from?.path || ''}`} · main 따라감`) + (s.hidden ? ` · 이 지식의 파일 ${s.hidden}개를 가림` : '')
// a slot's file is of its original's kind (the slot's name need not carry the extension)
const kindOfRow = (f) => kindOf(f.source_path || f.path)
const inSlot = (s, f) => (f.path.startsWith(`${s.slot}/`) ? f.path.slice(s.slot.length + 1) : baseName(f.path))
// the slot's menu (⋯): 원본 열기 · 이름 바꾸기 · 참조 빼기 — beside the button on a wide screen, a sheet from the bottom on a phone
const menu = ref(null)  // {s, x, y}
const slotActs = (s) => [...(s.state !== 'locked' && s.from ? ['open'] : []), ...(can('editor') ? ['rename', 'remove'] : [])]
function openMenu(e, s) {
  const b = e.currentTarget.getBoundingClientRect()
  menu.value = { s, x: Math.max(12, Math.min(window.innerWidth - 232, b.right - 220)), y: Math.min(window.innerHeight - 180, b.bottom + 6) }
}
function openSource(s) {
  menu.value = null
  if (!s.from) return
  // (a file that is there opens in its folder; a gone one opens the folder)
  router.push(s.type === 'file' && s.state === 'ok' ? { path: `/folders/${s.from.slug}`, query: { file: s.from.path } } : `/folders/${s.from.slug}`)
}
async function renameSlot(s) {
  menu.value = null
  const name = prompt('자리 이름 (이 지식의 모든 구성원에게 보여요)', s.label)
  if (!name || name.trim() === s.label) return
  try { await F.renameRef(props.slug, s.id, { label: name.trim() }); await load(); say('자리 이름을 바꿨어요') } catch (e) { say(e.message) }
}
async function removeSlot(s) {
  menu.value = null
  if (!confirm(`참조 ‘${s.label}’를 뺄까요? 원본 지식의 자료는 그대로예요.`)) return
  try { await F.removeRef(props.slug, s.id); await load(); say('참조를 뺐어요 · 원본은 그대로예요') } catch (e) { say(e.message) }
}
async function askAccess(s) {
  try { await F.requestRefAccess(props.slug, s.id); s.requested = true; say('원본 지식의 주인에게 접근을 요청했어요') } catch (e) { say(e.message) }
}
// 「올리기 ▾」: 파일 올리기 · 폴더 올리기 · 참조 더하기 · 스킬 추가(skill: its three ways)
const upMenu = ref(null)  // {x, y, skill}
const adder = ref(null)
// (one way of 「스킬 추가」: the menu closes and the system's window opens from this same click)
function addSkill(way) { upMenu.value = null; adder.value?.[way]() }
async function skillAdded(r) {
  const first = Object.values(r.results || {}).find((x) => x.ok)?.out
  if (!first) return
  if (first.replaced) return router.push(`/folders/${first.slug}/v/${first.variation}`)
  const text = `스킬로 등록했어요 — ${r.names.join(', ')}`
  await router.push({ path: `/folders/${first.slug}`, state: { dropNote: text } })
  // (this same screen kept for the skill folder: its own word, not the state's)
  say(text)
}
function openUpMenu(e) {
  const b = e.currentTarget.getBoundingClientRect()
  upMenu.value = upMenu.value ? null : { x: Math.max(12, Math.min(window.innerWidth - 232, b.right - 220)), y: b.bottom + 6 }
}
function refAdded(r) { addingRef.value = false; load(); say(`‘${r.label}’를 참조로 더했어요`) }
function toggle(d) { const s = new Set(closed.value); s.has(d) ? s.delete(d) : s.add(d); closed.value = s }
const live = computed(() => (folder.value?.variations || []).filter((v) => ['open', 'ready', 'conflicted'].includes(v.status)))
const past = computed(() => (folder.value?.variations || []).filter((v) => ['merged', 'discarded'].includes(v.status)))
// a variation whose working copy is elsewhere (someone's workroom, a PC, an agent, moving — its seat: server lib/folders/seats.js) is
// merged after it comes back; my own server workroom is saved as it is and put away by the merge itself
const seatAway = (v) => !!v.seat?.place && !(v.seat.mine && v.seat.place === 'server' && v.seat.run === 'workroom' && v.seat.state === 'held')
function pick(v) {
  if (v.status !== 'ready' || seatAway(v)) return
  const s = new Set(picked.value)
  s.has(v.id) ? s.delete(v.id) : s.add(v.id)
  picked.value = folder.value.variations.filter((x) => s.has(x.id)).map((x) => x.id)
}
function preview(f) { emit('preview', { folder: folder.value, file: f, ref: 'main' }) }
// ⌘/Ctrl-click picks rows: dragging one of them drags them all (several files mentioned at once)
const sel = ref(new Set())
function clickRow(e, f) {
  if (e.metaKey || e.ctrlKey) { const s = new Set(sel.value); s.has(f.path) ? s.delete(f.path) : s.add(f.path); sel.value = s; return }
  sel.value = new Set()
  preview(f)
}
function dragRow(e, f) {
  const paths = sel.value.has(f.path) ? files.value.filter((x) => sel.value.has(x.path)) : [f]
  const commit = folder.value.history?.[0]?.sha || null
  startDrag(e, paths.map((x) => folderItem(folder.value, x, { commit })))
}
// files of the app dropped on this folder (a chat card, a received file, another folder's file): they go in, in my name
const pgl = ref(null)        // {words, ok} while such a drag is over the folder
const filedNote = ref(null)  // {text, file} — 「‘<폴더>’에 넣었어요 · 열기」
let pglDepth = 0
const fromHere = () => (draggedItems() || []).length > 0 && draggedItems().every((x) => x.src === 'folder' && x.slug === props.slug)
function onEnter(e) {
  const k = dragKind(e.dataTransfer?.types)
  if (k === 'files') { e.preventDefault(); dragging.value = can('editor'); return }
  if (k !== 'pgl' || fromHere()) return
  e.preventDefault(); pglDepth++
  const ok = can('editor') && writesMain.value
  pgl.value = { ok, words: ok ? zoneWords('folder') : !writesMain.value ? '이 지식에는 넣을 수 없어요' : '편집 권한이 있어야 이 지식에 넣을 수 있어요' }
}
function onOver(e) {
  const k = dragKind(e.dataTransfer?.types)
  if (k === 'files') { e.preventDefault(); dragging.value = can('editor'); return }
  if (k !== 'pgl' || fromHere()) return
  e.preventDefault()
  if (e.dataTransfer) e.dataTransfer.dropEffect = pgl.value?.ok ? 'copy' : 'none'
}
function onLeave(e) {
  const k = dragKind(e.dataTransfer?.types)
  if (k === 'files') { if (e.target === e.currentTarget) dragging.value = false; return }
  if (k === 'pgl' && --pglDepth <= 0) { pglDepth = 0; pgl.value = null }
}
async function onPglDrop(e) {
  const ok = pgl.value?.ok
  pglDepth = 0; pgl.value = null
  if (!ok) return say('편집 권한이 있어야 이 지식에 넣을 수 있어요.')
  const items = itemsOf(e)
  if (!items.length) return
  uploading.value = items.length > 1 ? `${items.length}개 넣는 중` : items[0].name
  try {
    const r = await F.drop(props.slug, items)
    const done = r.items.filter((x) => x.ok)
    const bad = r.items.filter((x) => !x.ok)
    await load()
    if (done.length) {
      const f = done[0].filed
      filedNote.value = { text: done.every((x) => x.filed?.already) ? `이미 ‘${folder.value.name}’에 있어요` : `‘${folder.value.name}’에 넣었어요`, path: f?.path, count: done.length }
      setTimeout(() => { if (filedNote.value?.path === f?.path) filedNote.value = null }, 9000)
    }
    if (bad.length) say(bad.map((x) => `${x.name || '파일'}: ${x.error}`).join(' · '))
  } catch (err2) { say(err2.message) } finally { uploading.value = '' }
}
const openFiled = () => { const f = files.value.find((x) => x.path === filedNote.value?.path); if (f) preview(f); filedNote.value = null }
// a 「권한 요청」 notice opens this folder with ?share=<who asked>: the 공유 sheet with that person picked
// — once: the request leaves the address as the sheet opens, and the watch reads plain values (it re-ran whenever load() replaced the
// folder, so the sheet could never be closed — PR #45 review)
const pickShare = ref('')
watch(() => (route.query.share && folder.value?.id ? `${route.query.share}:${folder.value.id}` : ''), (k) => {
  if (!k || !can('owner')) return
  pickShare.value = String(route.query.share)
  sharing.value = true
  const { share: _asked, ...rest } = route.query
  router.replace({ query: rest })
}, { immediate: true })

// files another app shared, after 「이 폴더에 넣기」 (components/ShareArrival.vue): this folder's own upload — the editor's right, the progress, 「올렸어요」
watch(() => (inbox.forFolder?.slug === props.slug && folder.value ? inbox.forFolder : null), (s) => {
  if (!s) return
  inbox.forFolder = null
  uploadFiles(s.files)
}, { immediate: true })
async function uploadFiles(list, dir = '') {
  if (!can('editor')) return say('올리려면 편집 권한이 필요해요.')
  let failed = 0
  for (const file of list) {
    const rel = (file.webkitRelativePath || '').trim() || (dir ? `${dir}/${file.name}` : file.name)
    uploading.value = rel
    try { await F.upload(props.slug, rel, file) } catch (e) { failed++; say(`${file.name}: ${e.message}`) }
  }
  uploading.value = ''
  await load()
  // (a refusal — a reference slot's name, say — stays on screen instead of 「올렸어요」)
  if (!failed) say('올렸어요 — 문서 카드는 잠시 뒤 생겨요')
}
function onDrop(e) {
  const k = dragKind(e.dataTransfer?.types)
  if (k === 'pgl') { if (pgl.value) { e.preventDefault(); onPglDrop(e) } return }
  e.preventDefault()
  dragging.value = false
  // (the entries are read now: a drop's items are gone once this returns) a folder among them: walked and previewed first
  const entries = entriesOf(e.dataTransfer)
  if (entries.some((x) => x.isDirectory)) return dropFolder(entries)
  if (e.dataTransfer?.files?.length) uploadFiles([...e.dataTransfer.files])
}
// a folder from the computer: the champion folders' rules (what stays here), the walk down, then the sheet
let rules = null
const rulesNow = async () => (rules ||= compileRules(await F.uploadRules()))
// (「그만두기」 on the note, or leaving the folder, stops the walk)
let walking = null
onBeforeUnmount(() => walking?.abort())
async function dropFolder(entries) {
  if (!can('editor') || !writesMain.value) return say(!writesMain.value ? '이 지식에는 올릴 수 없어요.' : '올리려면 편집 권한이 필요해요.')
  walking?.abort()
  const stop = (walking = new AbortController())
  scanning.value = '폴더를 살피는 중…'
  try {
    const r = await rulesNow()
    const scan = await walk(entries, r, { signal: stop.signal, onProgress: (n) => { scanning.value = `폴더를 살피는 중… 파일 ${n.toLocaleString()}개` } })
    if (!stop.signal.aborted) dropSheet.value = { scan, rules: r }
  } catch (e) { if (e.name !== 'AbortError') say(e.message) } finally { if (walking === stop) { walking = null; scanning.value = '' } }
}
const stopWalk = () => { walking?.abort(); walking = null; scanning.value = '' }
async function pickedDir(e) {
  const list = [...(e.target.files || [])]
  e.target.value = ''
  if (!list.length) return
  try { const r = await rulesNow(); dropSheet.value = { scan: await fromPicked(list, r), rules: r } } catch (err2) { say(err2.message) }
}
function pickedFiles(e) {
  const list = [...(e.target.files || [])]
  e.target.value = ''
  if (list.length) uploadFiles(list)
}
// (the server brings the folder's index up to date a moment after the last request: the list is read now and again shortly)
function dropDone(r) {
  dropSheet.value = null
  load()
  setTimeout(load, 1500)
  const bad = r.refused || []
  const n = Number(r.written || 0).toLocaleString()
  if (r.stopped) return say(`그만뒀어요 — 파일 ${n}개는 올라갔어요`)
  if (r.partial) return say(`파일 ${n}개를 올린 뒤 멈췄어요 — ${r.partial}`)
  say(`올렸어요 — 파일 ${n}개${bad.length ? ` · 서버가 받지 않은 것 ${bad.length}개(${bad.slice(0, 3).map((x) => `${x.path} ${reasonText(x.reason)}`).join(', ')})` : ''}${r.skills?.length ? ` · 스킬로 등록: ${r.skills.join(', ')}` : ''}${r.skillErrors?.length ? ` · 등록하지 못한 스킬: ${r.skillErrors[0]}` : ''}`)
}
// 「파일 올리기」 · 「폴더 올리기」: the system's file window, opened from the click itself — the inputs stay in the page whatever the
// menu or the tab row do (a menu item that closes does not take its input with it), out of sight rather than display:none
function choose(input) {
  upMenu.value = null
  if (!input) return say('이 지식에는 올릴 수 없어요.')
  input.click()
}
// ---- 휴지통 ----
const trashDays = computed(() => folder.value?.trash?.days ?? 30)
const keepWords = (d) => (d > 0 ? `${d}일 동안 휴지통에서 되살릴 수 있어요` : '휴지통에서 언제든 되살릴 수 있어요')
const asking = ref(null)      // {kind: 'file' | 'dir' | 'folder', path?, title, lines, ok, busy, error}
const canDelete = computed(() => can('editor') && folder.value?.kind !== 'linked')
const filesUnder = (d) => ownFiles.value.filter((x) => x.path.startsWith(`${d}/`)).length
function removeFile(f) {
  asking.value = { kind: 'file', path: f.path, title: `‘${baseName(f.path)}’ 을(를) 휴지통으로 옮길까요?`, ok: '휴지통으로',
    lines: [`${keepWords(trashDays.value)}.`, '지운 기록은 이 지식의 이력에 계속 남아요.'] }
}
function removeDir(d) {
  const n = filesUnder(d)
  asking.value = { kind: 'dir', path: d, title: `‘${d}’ 폴더를 휴지통으로 옮길까요?`, ok: '휴지통으로',
    lines: [`안에 든 파일 ${n}개(하위 폴더 포함)가 함께 옮겨져요. ${keepWords(trashDays.value)}.`, '지운 기록은 이 지식의 이력에 계속 남아요.'] }
}
async function removeFolder() {
  more.value = null
  const f = folder.value
  if (f.trash?.why) return say(f.trash.why)
  // (whether it may go now and what goes with it — other people's variations in progress, chat file cards filed into it — asked as the
  // sheet opens: server lib/folders/trash.js whyNotTrash · trashWarnings)
  let check
  try { check = await TRASH.checkFolder(props.slug) } catch (e) { return say(e.message) }
  if (check.why) return say(check.why)
  const people = f.members.filter((m) => m.type === 'user').length
  const days = check.days ?? trashDays.value
  asking.value = { kind: 'folder', title: `‘${f.name}’ 지식을 휴지통으로 옮길까요?`, ok: '휴지통으로',
    lines: [`구성원 ${people}명 모두의 목록 · 검색 · 에이전트에서 바로 사라져요.`,
      days > 0 ? `${days}일 동안 휴지통에서 구성원 · 설정 · 이력 그대로 되살릴 수 있고, 그 뒤에는 영구 삭제돼요.` : '휴지통에서 구성원 · 설정 · 이력 그대로 되살릴 수 있어요.',
      ...(f.kind === 'linked' ? ['연결형 지식이라 이 Lite 의 연결만 지워요 — 저장소는 그대로예요.'] : []),
      ...(check.warn || [])] }
}
const trashNote = ref(null)   // {text, id} — 「휴지통으로 옮겼어요 · 되살리기」
let noteTimer = null
async function confirmTrash() {
  const a = asking.value
  if (!a || a.busy) return
  a.busy = true; a.error = ''
  try {
    if (a.kind === 'folder') {
      await TRASH.trashFolder(props.slug)
      asking.value = null
      router.push({ path: '/folders', query: { tab: 'trash' } })
      return
    }
    const r = await TRASH.remove(props.slug, a.path)
    asking.value = null
    await load()
    trashNote.value = { text: `휴지통으로 옮겼어요 — ${r.trash.kind === 'dir' ? `‘${r.trash.path}’ 폴더 · 파일 ${r.trash.files}개` : `‘${baseName(r.trash.path)}’`}`, id: r.trash.id }
    clearTimeout(noteTimer); noteTimer = setTimeout(() => { trashNote.value = null }, 10000)
  } catch (e) { a.busy = false; a.error = e.message }
}
onBeforeUnmount(() => clearTimeout(noteTimer))
async function undoTrash() {
  const n = trashNote.value
  trashNote.value = null
  if (!n?.id) return
  try { const r = await TRASH.restoreItem(props.slug, n.id); await load(); say(r.beside ? `옆에 되살렸어요 — ‘${r.to}’` : `되살렸어요 — ‘${r.to}’`) } catch (e) { say(e.message) }
}
// 「⋯」 of the folder: 휴지통 (editors) · 폴더 지우기 (the owner — or why it can't go now)
const more = ref(null)  // {x, y}
function openMore(e) {
  const b = e.currentTarget.getBoundingClientRect()
  more.value = more.value ? null : { x: Math.max(12, Math.min(window.innerWidth - 252, b.right - 240)), y: b.bottom + 6 }
}
const openTrash = () => { more.value = null; router.push({ path: '/folders', query: { tab: 'trash', folder: props.slug } }) }
// 「스킬로 등록」: every SKILL.md in main, whether it was asked about or not
const registerSkills = () => { more.value = null; offer.value = { all: true, key: String(Date.now()) } }
function offerClosed(how) {
  offer.value = null
  if (how === 'never') say('이 지식은 등록할지 다시 묻지 않아요 — ⋯ › 「스킬로 등록」으로 언제든 등록할 수 있어요')
  else if (how === 'later') say('나중에 — ⋯ › 「스킬로 등록」으로 언제든 등록할 수 있어요')
  load()
}
async function newVariation() {
  const title = prompt('새 변형 이름', '내 수정안')
  if (!title) return
  try { const v = await F.newVariation(props.slug, { title }); router.push(`/folders/${props.slug}/v/${v.id}`) } catch (e) { say(e.message) }
}
async function importAll() {
  const names = cand.value.branches.filter((b) => !b.imported).map((b) => b.name)
  try { const out = await F.importBranches(props.slug, names); say(`변형 ${out.length}개를 가져왔어요 (저장소는 그대로예요)`); cand.value = await F.candidates(props.slug); load() } catch (e) { say(e.message) }
}
function merged(r) {
  const chose = !!merging.value?.picks
  merging.value = null
  picked.value = []
  load()
  if (r?.status === 'done') say(chose ? '고른 파일을 main 에 반영했어요 — 고르지 않은 파일은 후보로 남아요' : 'main 에 반영했어요')
}
// 「개선 후보」 opened from a notice (…?tab=candidates&c=<variation>) — the candidate it names is outlined
const focusCand = computed(() => String(route.query.c || ''))
watch(() => [route.query.tab, folder.value?.kind], ([t, k]) => { if (t === 'candidates' && k === 'skill') tab.value = 'candidates' }, { immediate: true })
// 「메인으로 돌아가기」 · 「내 fork 다시 쓰기」 (my fork of this skill — the band)
const forkBusy = ref(false)
async function toggleFork() {
  forkBusy.value = true
  try { const r = await F.forkUse(props.slug, !skill.value.fork.use, skill.value.fork.id); skill.value = { ...skill.value, fork: { ...skill.value.fork, use: r.use } }; say(r.use ? '다음 실행부터 내 fork 를 써요' : '다음 실행부터 메인을 써요 — 내 fork 는 개선 후보로 남아요') } catch (e) { say(e.message) } finally { forkBusy.value = false }
}
const isSkill = computed(() => folder.value?.kind === 'skill')
const canMerge = computed(() => (isSkill.value ? !!skill.value?.canMerge : can('editor')))

// ---------- 유형 (openspec/changes/knowledge-types) ----------
const typeRules = ref(null)
onMounted(async () => { typeRules.value = await F.typeRules() })
const kitType = computed(() => plain.value && !!folder.value?.settings?.template)
// main's top SKILL.md, by the files' names (what 「유형을 스킬로 바꾸기」 needs first)
const topSkillMd = computed(() => typeOf(ownFiles.value.filter((f) => !f.path.includes('/')).map((f) => f.path), typeRules.value).skillMd)
// a skill's audience (결정 14): 'private' (its author's runs) · 'members' (and its members') · 'tenant' (the company's)
const audience = computed(() => skill.value?.audience || folder.value?.skill?.visibility || (skill.value?.visibility === 'tenant' ? 'tenant' : 'private'))
const audienceWord = computed(() => ({ tenant: '전사 공유 스킬', members: '구성원 공개' })[audience.value] || (skill.value?.mine ? '내 스킬' : '비공개 — 작성자만 실행'))
// the members whose agents use a 「구성원」 skill: who runs it or more, but me
const runners = computed(() => (folder.value?.members || []).filter((m) => m.type === 'user' && ['owner', 'editor', 'runner'].includes(m.role) && String(m.id) !== String(app.me?.user?.id || '')).length)
// ⋯ › 「유형」: what this item can become, and why not (said beside a choice that cannot be made — never a silent missing item)
const typeItems = computed(() => {
  const f = folder.value
  if (!f) return []
  const owner = f.role === 'owner'
  if (isSkill.value) {
    const why = !skill.value?.mine ? '지식으로 되돌리기는 스킬 작성자가 해요' : audience.value === 'tenant' ? '회사에 공유한 스킬은 지식으로 되돌리지 않아요' : ''
    return [{ to: 'knowledge', label: '지식으로 되돌리기', test: 'folder-type-knowledge', why }]
  }
  if (!plain.value) return []
  if (kitType.value) return [{ to: 'knowledge', label: '지식으로 바꾸기', test: 'folder-type-knowledge', why: owner ? '' : '유형은 소유자가 바꿔요' }]
  const offer = f.typeOffer?.problem ? { code: f.typeOffer.problem, message: f.typeOffer.message, places: f.typeOffer.places || [] } : null
  return [
    { to: 'kit', label: '업무 키트로 바꾸기', test: 'folder-type-kit', why: owner ? '' : '유형은 소유자가 바꿔요' },
    { to: 'skill', label: '유형을 스킬로 바꾸기', test: 'folder-type-skill', why: !owner ? '유형은 소유자가 바꿔요' : !topSkillMd.value ? '맨 위에 SKILL.md 가 있어야 스킬이 돼요' : '', note: offer?.message || '', problem: offer },
  ]
})
const typing = ref(null)       // {to, problem?} — TypeChange is open
function openType(it) {
  more.value = null
  if (it.why) return say(it.why)
  typing.value = { to: it.to, problem: it.problem || null }
}
async function typed() {
  const to = typing.value?.to
  const was = isSkill.value ? 'skill' : kitType.value ? 'kit' : 'knowledge'
  typing.value = null
  offer.value = null
  typeErr.value = null
  await load()
  say(to === 'kit' ? '업무 키트로 바꿨어요 — 「이 키트로 일 시작」으로 일을 시작할 수 있어요' : to === 'skill' ? '유형을 스킬로 바꿨어요 — 공개 범위: 구성원'
    : was === 'skill' ? '지식으로 되돌렸어요' : '지식으로 바꿨어요 — 이미 시작한 일의 작업 공간은 그대로예요')
}
// 「지식으로 두기」: its owner keeps it a knowledge — the offer and the bands are not shown again
async function keepKnowledge() {
  try { await F.keepKnowledge(props.slug); await load(); say('지식으로 둬요 — 유형을 다시 제안하지 않아요') } catch (e) { say(e.message) }
}
// the first content's type (type_auto — server applyFirst): being decided (only once content is in — before, the import · upload says
// where it is), decided (said once — 「스킬로 정했어요 …」 · 「업무 키트로 정했어요 …」, closed with ×), or not a skill after all (why, and
// 「유형을 스킬로 바꾸기」 again — another name right in the band when the name was taken)
const ta = computed(() => folder.value?.type_auto || null)
const deciding = computed(() => ['pending', 'running'].includes(ta.value?.state) && files.value.length > 0 && !origin.value?.running)
const seenKey = computed(() => `pgl.kt.typed:${props.slug}:${ta.value?.result || ''}`)
const seen = ref(0)            // (bumped when one is closed: the key is read again)
const typedNote = computed(() => {
  void seen.value
  const t = ta.value
  if (!t || t.state !== 'done' || t.error || !['skill', 'kit'].includes(t.result)) return null
  try { if (localStorage.getItem(seenKey.value)) return null } catch { /* private window: shown */ }
  if (t.result === 'skill' && isSkill.value) return { kind: 'skill', text: `스킬로 정했어요 — ${t.name || skill.value?.name || folder.value.name} · 공개 범위: 구성원`, sync: origin.value?.mode === 'sync', notes: t.notes || null }
  if (t.result === 'kit' && kitType.value) { const parts = signalParts(t.signals); return { kind: 'kit', text: parts.length ? `업무 키트로 정했어요 — ${parts.join(' · ')}` : '업무 키트로 정했어요' } }
  return null
})
function closeTyped() { try { localStorage.setItem(seenKey.value, '1') } catch { /* private window */ } seen.value++ }
const failBand = computed(() => (folder.value?.kind === 'managed' && !kitType.value && !folder.value?.type_kept && ta.value?.state === 'done' && ta.value.result === 'knowledge' && ta.value.error ? ta.value.error : null))
const otherName = ref('')
const typeErr = ref(null)      // a retry in the band that was refused: {message, code, places}
const typeBusy = ref(false)
async function retrySkill() {
  if (typeBusy.value || !otherName.value.trim()) return
  typeBusy.value = true
  try { await F.setType(props.slug, 'skill', otherName.value.trim()); otherName.value = ''; typeErr.value = null; offer.value = null; await load(); say('유형을 스킬로 바꿨어요 — 공개 범위: 구성원') } catch (e) { typeErr.value = { message: e.message, code: e.code || '', places: e.places || [] } } finally { typeBusy.value = false }
}
// the top SKILL.md's offer (typeOffer — server typeOfferFor): its owner may change it (or keep it a knowledge), an editor is told who does;
// a front matter that does not do is said and keeps 「유형을 스킬로 바꾸기」 off until it is fixed
const offerBand = computed(() => (folder.value?.kind === 'managed' && folder.value?.typeOffer && !failBand.value ? folder.value.typeOffer : null))
const offerBlocked = computed(() => ['no_skill_md', 'no_front', 'no_description', 'too_big', 'not_managed', 'kit'].includes(offerBand.value?.problem))
const offerProblem = computed(() => (offerBand.value?.problem ? { code: offerBand.value.problem, message: offerBand.value.message, places: offerBand.value.places || [] } : null))
// a work kit's composition (spec knowledge-types 「업무 키트는 구성을 나눠 보여 주고…」): its agent assets by group — up to three names each,
// each opens its file — and how many of its other files are reference knowledge; whether something in it runs by itself
const kitBand = computed(() => {
  if (!kitType.value) return null
  const groups = { agents: [], skills: [], guides: [] }
  const assets = new Set(), skillDirs = []
  for (const k of kit.value || []) {
    assets.add(k.path)
    const g = kitGroupOf(k.type)
    if (k.type === 'skill') skillDirs.push(k.path.split('/').slice(0, -1).join('/'))
    if (g) groups[g].push({ path: k.path, name: k.type === 'agent' ? String(k.name || baseName(k.path)).replace(/\.md$/i, '') : String(k.name || baseName(k.path)) })
  }
  const refsN = ownFiles.value.filter((f) => !assets.has(f.path) && !skillDirs.some((d) => d && f.path.startsWith(`${d}/`))).length
  return { parts: KIT_GROUPS.filter(([g]) => groups[g].length).map(([g, word]) => ({ g, word, n: groups[g].length, items: groups[g].slice(0, 3) })), refs: refsN, runs: (kit.value || []).some((k) => k.runs) }
})
// a skill's audience: its author moves it between 「비공개」 and 「구성원」 (once shared with the company it stays so); 「구성원」 asks once,
// saying how many members' agents will use it
const audAsk = ref(null)       // {lines, busy, error}
async function setAudience(a) {
  if (a === audience.value) return
  if (a === 'members') { audAsk.value = { lines: [...(runners.value ? [`구성원 ${runners.value}명의 에이전트가 이 스킬을 써요`] : []), '반영은 지금처럼 작성자 · 담당자만 해요'], busy: false, error: '' }; return }
  try { await F.setAudience(props.slug, 'private'); await load(); say('공개 범위를 「비공개」로 바꿨어요 — 구성원의 실행은 이 스킬을 쓰지 않아요') } catch (e) { say(e.message) }
}
async function confirmAudience() {
  const a = audAsk.value
  if (!a || a.busy) return
  a.busy = true; a.error = ''
  try { await F.setAudience(props.slug, 'members'); audAsk.value = null; await load(); say('공개 범위를 「구성원」으로 바꿨어요') } catch (e) { a.busy = false; a.error = e.message }
}
async function shareSkill() {
  sharing2.value = true
  try { await F.share(props.slug); say('전사에 공유했어요 — 이제 누구나 이 스킬을 쓰고 고칠 점을 제안할 수 있어요'); await load() } catch (e) { say(e.message) } finally { sharing2.value = false }
}
async function keepPrivate() { await F.keepPrivate(props.slug).catch(() => {}); skill.value = { ...skill.value, askShare: false } }
async function beBoss(a) { try { await F.setBoss(a.id); await load(); say(`${a.name} 의 담당자가 됐어요`) } catch (e) { say(e.message) } }
// a kit item opens like any file of main
function openKit(path) {
  const f = files.value.find((x) => x.path === path)
  if (f) preview(f)
  else emit('preview', { folder: folder.value, file: { path }, ref: 'main' })
}
async function onSource(a) {
  syncing.value = 'source'
  try { sources.value = a.remove ? await F.removeSource(props.slug, a.id) : await F.setSource(props.slug, a.id, a.state) } catch (e) { say(e.message) } finally { syncing.value = '' }
  refreshPcFolders()
}
// 「지금 올리기」: the app looks at the folder again and uploads what changed (its own rules, its own confirmation)
async function syncNow() {
  if (syncing.value) return
  syncing.value = 'push'
  try {
    const r = await pcBridge().syncNow(folder.value.id)
    syncing.value = ''
    if (r?.ok && r.changed === false) say('바뀐 것이 없어요')
    else if (r?.ok) { say(r.behind ? whyText('behind') : r.pushed?.files != null ? `올렸어요 — 파일 ${r.pushed.files.toLocaleString()}개` : '올렸어요'); await load() }
    else say(r?.paths?.length ? `${whyText(r.why)} — ${r.paths.map((p) => `${p.path}${p.line ? `:${p.line}` : ''} (${reasonText(p.reason)})`).join(', ')}` : whyText(r?.why))
  } catch (e) { say(e.message) } finally { syncing.value = ''; refreshPcFolders() }
}
const revealPc = () => pcBridge()?.reveal?.(folder.value.id)
const CTYPE = { CREATED: '만듦', MODIFIED: '고침', PROPOSAL_APPROVED: '제안 반영' }
const cardOf = (f) => f.card?.abstract
// (the folder's own index: what a slot holds is its original's, never copied in here)
const indexLines = computed(() => ownFiles.value.map((f) => `${f.path}  ·  ${fmtSize(Number(f.size))}${cardOf(f) ? '\n    └ ' + cardOf(f) : ''}`).join('\n'))
const ix = computed(() => folder.value?.index_state || {})
</script>

<template>
  <div class="fd" data-test="folder-detail" @dragenter="onEnter" @dragover="onOver" @dragleave="onLeave" @drop="onDrop">
    <p v-if="err" class="missing">{{ err }}</p>
    <template v-else-if="folder">
      <div class="head">
        <button class="back press" title="지식 목록" @click="router.push('/folders')"><Icon name="back" :size="18" /></button>
        <span class="fic folder" :class="{ linked: folder.kind === 'linked', skill: isSkill }"><FIcon :name="folder.kind === 'linked' ? 'link' : isSkill ? 'agent' : 'folder'" :size="22" /></span>
        <div class="ttl">
          <h1><span class="hn">{{ folder.name }}</span> <span v-if="isSkill" class="kb" :class="audience" data-test="folder-skill-audience" :data-audience="audience">{{ audienceWord }}</span><span v-else-if="work" class="kb work" data-test="folder-work-badge">작업 지식</span><span v-else-if="tpl" class="kb tpl" data-test="folder-template-badge">업무 키트</span><span v-else-if="laneUse" class="kb tpl lane" data-test="folder-lane-template-badge">레인 키트</span></h1>
          <small v-if="isSkill">작성자 {{ skill?.author?.name || '—' }} · {{ canMerge ? '반영할 수 있어요' : '고칠 점은 변형으로 제안해요' }}</small>
          <small v-else>{{ folder.description }} · 내 권한 {{ roleLabel[folder.role] }}</small>
          <!-- a work folder (server lib/mailWork.js): back to the instance it belongs to -->
          <router-link v-if="work" class="wk" :to="`/routines/${encodeURIComponent(work.instId)}`" data-test="folder-work-inst"><Icon name="refresh" :size="13" /> 프로세스 · {{ work.inst || folder.name }}</router-link>
        </div>
        <span class="sp" />
        <button class="mem press" :title="folder.members.map((m) => `${m.name}(${roleLabel[m.role]})`).join(', ')" @click="sharing = true">
          <Avatar v-for="m in folder.members.slice(0, 6)" :key="m.type + m.id" :who="whoOf(m)" :size="30" />
        </button>
 <button v-if="!isSkill" class="pill-btn hbtn" @click="sharing = true"><FIcon name="people" :size="16" /> 공유</button>
        <button v-if="mayTemplate && !tpl && !laneUse" class="pill-btn hbtn" data-test="folder-template-on" title="이 키트로 일을 시작할 수 있게 해요" @click="openType({ to: 'kit' })"><FIcon name="branch" :size="16" /> 업무 키트로 바꾸기</button>
        <button v-if="can('runner') && folder.kind === 'managed'" class="pill-btn hbtn" data-test="folder-workroom" title="내 작업본 · main 을 어디서 열지 고르기" @click="choosing = true"><FIcon name="terminal" :size="16" /> 작업실</button>
        <button v-if="isSkill ? typeItems.length && can('editor') : can('editor') || can('owner')" class="pill-btn hbtn morebtn" data-test="folder-more" :title="isSkill ? '유형' : '유형 · 휴지통 · 지식 지우기'" :aria-expanded="!!more" @click="openMore"><FIcon name="more" :size="18" /><span class="mtx">더 보기</span></button>
      </div>

      <!-- a work kit: what it is for (TEMPLATE.md), what is in it (에이전트 · 스킬 · 지침 · 참고 지식), where a project's outputs stay, and
           「이 키트로 일 시작」 -->
      <div v-if="tpl" class="banner tplbar glass" data-test="folder-template">
        <FIcon name="branch" :size="18" />
        <span class="tt"><span class="l1"><b>업무 키트</b><span class="dot"> · </span><span data-test="folder-template-desc">{{ tpl.description || '일을 시작할 때 쓰는 업무 키트예요' }}</span></span>
          <span v-if="kitBand && (kitBand.parts.length || kitBand.refs)" class="kgs" data-test="folder-kit-groups">
            <span v-for="g in kitBand.parts" :key="g.g" class="kg" data-test="folder-kit-group" :data-group="g.g"><span class="kgn">{{ g.word }} {{ g.n }}</span><template v-for="it in g.items" :key="it.path"><span class="dot"> · </span><button type="button" class="kgi press" data-test="folder-kit-item" :data-path="it.path" @click="openKit(it.path)"><span data-no-i18n>{{ it.name }}</span></button></template></span>
            <span v-if="kitBand.refs" class="kg" data-test="folder-kit-group" data-group="refs"><span class="kgn">참고 지식 · 파일 {{ kitBand.refs.toLocaleString() }}개</span></span>
            <button v-if="kit.length" type="button" class="kgall press" data-test="folder-kit-all" @click="tab = 'kit'">모두 보기</button>
          </span>
          <small v-if="kitBand?.runs" class="kruns" data-test="folder-kit-runs"><FIcon name="terminal" :size="13" /> 실행되는 설정이 있어요</small>
          <small>프로젝트마다 전용 작업 공간이 생기고, 결과물은 그 프로젝트의 「{{ tpl.outputs }}/」에만 남아요 · 이 지식은 그대로예요</small><small v-if="laneUse" data-test="folder-template-lanes">프로세스 레인도 업무 키트로 읽어요 — {{ laneUse }}</small></span>
        <span class="sp" />
        <button v-if="mayTemplate" class="tb press" data-test="folder-template-off" @click="openType({ to: 'knowledge' })">지식으로 바꾸기</button>
        <form v-if="naming" class="tplname" data-test="folder-template-name" @submit.prevent="startFromTemplate">
          <input ref="nameBox" v-model="projectName" maxlength="60" placeholder="새 프로젝트 이름" aria-label="새 프로젝트 이름" @keydown.esc="naming = false" />
          <button class="dark-btn sm2" data-test="folder-template-go" :disabled="starting || !projectName.trim()">{{ starting ? '만드는 중…' : '시작' }}</button>
        </form>
        <button v-else-if="can('runner')" class="dark-btn sm2" data-test="folder-template-start" @click="askName">이 키트로 일 시작</button>
      </div>
      <!-- read as a work kit by process lanes (server lib/folders/laneUses.js) but not one: what that means, and the owner's 「업무 키트로 바꾸기」 -->
      <div v-else-if="laneUse && !work" class="banner tplbar lanebar glass" data-test="folder-lane-template">
        <FIcon name="branch" :size="18" />
        <span class="tt"><span class="l1"><b>레인 키트</b><span class="dot"> · </span><span data-test="folder-lane-template-who">프로세스 레인이 이 지식을 업무 키트로 읽어요 — {{ laneUse }}</span></span>
          <small>{{ mayTemplate ? '아직 업무 키트가 아니라 이 지식으로 일을 시작할 수는 없어요 · 「업무 키트로 바꾸기」하면 「업무 키트」 탭에 보여요' : '아직 업무 키트가 아니에요 — 유형은 지식 소유자가 바꿔요' }}</small></span>
        <span class="sp" />
        <button v-if="mayTemplate" class="dark-btn sm2" data-test="folder-lane-template-on" @click="openType({ to: 'kit' })">업무 키트로 바꾸기</button>
      </div>
      <!-- a folder taken from GitHub: repository · branch · commit, the files coming, 「다시 받기」 -->
      <GithubSyncBand v-if="origin?.mode === 'sync'" :folder="folder" :slug="slug" @reload="load" @say="say" @removed="router.push('/folders')" />
      <div v-else-if="origin" class="banner ghbar glass" data-test="folder-origin" :data-state="origin.state">
        <span class="ghic" :class="origin.state"><FIcon :name="origin.state === 'failed' ? 'warn' : 'fetch'" :size="17" /></span>
        <span class="tt">
          <span class="l1"><b>GitHub</b><span class="dot"> · </span><a :href="origin.web" target="_blank" rel="noopener noreferrer" data-no-i18n data-test="folder-origin-repo">{{ origin.full }}</a><span class="dot"> · </span><a v-if="origin.branchUrl" :href="origin.branchUrl" target="_blank" rel="noopener noreferrer" data-test="folder-origin-branch">브랜치 <span data-no-i18n>{{ origin.branch }}</span></a><template v-if="origin.commit"><span class="dot"> · </span><a :href="origin.commitUrl" target="_blank" rel="noopener noreferrer" data-test="folder-origin-commit" :title="origin.commit"><code>{{ origin.commit.slice(0, 7) }}</code></a></template><span v-if="origin.private" class="dot"> · </span><span v-if="origin.private">비공개</span></span>
          <small v-if="origin.running" class="prog" data-test="folder-origin-progress" role="status"><span class="spin" /> {{ stageText }}</small>
          <small v-else-if="origin.state === 'failed'" class="bad" data-test="folder-origin-error">가져오지 못했어요 — {{ origin.error }}</small>
          <small v-else data-test="folder-origin-done">{{ origin.at ? `${ago(origin.at)} 가져옴` : '' }} · 파일 {{ (origin.files || 0).toLocaleString() }}개{{ origin.lfs ? ` · LFS 파일 ${origin.lfs}개는 가리키는 글만` : '' }}</small>
          <small v-if="pullErr && !origin.running" class="bad" data-test="folder-origin-pull-error" role="alert">{{ pullErr }}</small>
          <details v-if="origin.left?.total && !origin.running" class="left" data-test="folder-origin-left">
            <summary><span>가져오지 않은 것 {{ origin.left.total }}개</span> — <template v-for="(x, i) in leftParts" :key="x.k">{{ i ? ' · ' : '' }}<span>{{ x.word }}</span> {{ x.n }}</template></summary>
            <ul><li v-for="x in origin.left.paths" :key="x.path"><span data-no-i18n>{{ x.path }}</span> <small>{{ leftWord[x.reason] || leftWord.shape }}</small></li></ul>
          </details>
        </span>
        <span class="sp" />
        <router-link v-if="origin.needsToken" class="tb press" to="/settings/accounts" data-test="folder-origin-connect">GitHub 연결하기</router-link>
        <button v-if="can('editor') && !origin.running" class="tb press" :class="{ dk: origin.state === 'failed' }" data-test="folder-origin-pull" :disabled="pulling" @click="pullGithub">{{ pulling ? '확인하는 중…' : origin.commit ? 'GitHub 에서 다시 받기' : '다시 시도' }}</button>
        <button v-if="origin.state === 'failed' && !origin.commit && can('owner')" class="tb press" data-test="folder-origin-discard" @click="discardImport">지식 지우기</button>
      </div>
      <!-- 유형: decided from the first content (being decided · decided · not a skill after all), and the top SKILL.md's offer -->
      <div v-if="deciding" class="banner typebar glass" data-test="folder-type-deciding" role="status"><span class="spin" /><span>내용을 보고 유형을 정하는 중…</span></div>
      <div v-if="typedNote" class="banner typebar ok glass" data-test="folder-typed" :data-kind="typedNote.kind" role="status">
        <FIcon :name="typedNote.kind === 'skill' ? 'agent' : 'branch'" :size="18" />
        <span class="tt"><b>{{ typedNote.text }}<span v-if="typedNote.sync"> · GitHub 와 계속 맞춰요</span></b>
          <small v-if="typedNote.notes?.scripts?.length" class="warnc" data-test="folder-typed-scripts">스크립트 · 실행 파일 {{ typedNote.notes.scripts.length }}개 — <span data-no-i18n>{{ typedNote.notes.scripts.slice(0, 4).join(', ') }}</span>{{ typedNote.notes.scripts.length > 4 ? ' …' : '' }} · 이 스킬을 쓰는 에이전트가 실행할 수 있어요</small>
          <small v-if="typedNote.notes?.runs?.length" class="warnc" data-test="folder-typed-runs">자동으로 실행하는 설정(front matter) — <span data-no-i18n>{{ typedNote.notes.runs.join(', ') }}</span></small></span>
        <span class="sp" />
        <button type="button" class="ic2 press" title="닫기" data-test="folder-typed-close" @click="closeTyped"><Icon name="close" :size="14" /></button>
      </div>
      <div v-if="failBand" class="banner typebar bad glass" data-test="folder-type-failed" :data-code="failBand.code">
        <FIcon name="warn" :size="18" />
        <span class="tt"><b>유형을 스킬로 바꾸지 못했어요 — {{ failBand.message }}</b>
          <small v-for="(p, i) in failBand.places || []" :key="i" data-test="folder-type-place">{{ placeText(p) }}</small>
          <small v-if="typeErr" class="bad" role="alert" data-test="folder-type-failed-error">{{ typeErr.message }}</small>
          <small v-for="(p, i) in typeErr?.places || []" :key="`e${i}`">{{ placeText(p) }}</small></span>
        <span class="sp" />
        <!-- (its owner: another name right here when the name was taken; else the change again — or keep it a knowledge, which closes the band) -->
        <button v-if="can('owner')" class="tb press" data-test="folder-type-failed-keep" @click="keepKnowledge">지식으로 두기</button>
        <form v-if="can('owner') && ['name_taken', 'bad_name'].includes(failBand.code)" class="tplname" data-test="folder-type-failed-rename" @submit.prevent="retrySkill">
          <input v-model="otherName" maxlength="64" placeholder="다른 이름" aria-label="다른 이름" data-test="folder-type-failed-name" />
          <button class="dark-btn sm2" data-test="folder-type-failed-go" :disabled="typeBusy || !otherName.trim()">{{ typeBusy ? '바꾸는 중…' : '유형을 스킬로 바꾸기' }}</button>
        </form>
        <button v-else-if="can('owner') && failBand.code !== 'no_skill_md'" class="dark-btn sm2" data-test="folder-type-failed-go" @click="openType({ to: 'skill', problem: failBand })">유형을 스킬로 바꾸기</button>
      </div>
      <div v-if="offerBand" class="banner typebar glass" data-test="folder-type-offer" :data-owner="offerBand.canChange ? '1' : '0'" :data-problem="offerBand.problem || ''">
        <FIcon name="agent" :size="18" />
        <span class="tt">
          <b v-if="offerBand.canChange">이 지식은 스킬 구조예요 — 유형을 스킬로 바꿀까요?</b>
          <template v-else><b>이 지식은 스킬 구조예요</b><small data-test="folder-type-offer-owner">유형은 소유자가 바꿔요</small></template>
          <small v-if="offerBand.canChange && offerBand.problem" class="bad" data-test="folder-type-offer-problem">{{ offerBand.message }}</small>
          <small v-for="(p, i) in offerBand.canChange ? offerBand.places || [] : []" :key="i">{{ placeText(p) }}</small></span>
        <span class="sp" />
        <template v-if="offerBand.canChange">
          <button class="tb press" data-test="folder-type-offer-keep" @click="keepKnowledge">지식으로 두기</button>
          <button class="dark-btn sm2" data-test="folder-type-offer-go" :disabled="offerBlocked" @click="openType({ to: 'skill', problem: offerProblem })">유형을 스킬로 바꾸기</button>
        </template>
      </div>
      <template v-if="can('editor') && writesMain">
        <input ref="fileInput" class="pick" type="file" multiple tabindex="-1" aria-hidden="true" data-test="folder-file-input" @change="pickedFiles($event)" />
        <input ref="dirInput" class="pick" type="file" webkitdirectory multiple tabindex="-1" aria-hidden="true" data-test="folder-dir-input" @change="pickedDir($event)" />
        <SkillAdd ref="adder" :button="false" @registered="skillAdded" @say="say" />
      </template>
      <div v-if="mine" class="pcbar glass" data-test="folder-pc-sync" :class="{ stop: stopped(mine.state) || mine.why }">
        <FIcon name="pc" :size="17" />
        <span class="pt"><b>이 PC 의 「{{ mine.label }}」 폴더와 연결됨</b><small class="meta"><span>{{ mine.why ? `멈춤 · ${whyText(mine.why)}` : stateText(mine.state) }}</span><span v-if="mine.lastPushedAt">{{ ago(mine.lastPushedAt) }} 올림</span></small></span>
        <button v-if="pcBridge()?.reveal" class="tb press" @click="revealPc">폴더 열기</button>
        <button class="tb press dk" data-test="folder-pc-sync-now" :disabled="!!syncing || mine.state === 'pushing'" @click="syncNow">{{ syncing === 'push' || mine.state === 'pushing' ? '올리는 중…' : '지금 올리기' }}</button>
      </div>
      <div v-if="pcKept.length" class="pcbar glass stop" data-test="folder-pc-kept" role="status">
        <FIcon name="pc" :size="17" />
        <span class="pt"><b>{{ `서버에 올라가지 않은 커밋 ${pcKept.length}개를 이 PC에 30일 동안 보관해요.` }}</b><small>이 지식의 작업본 터미널에서 git log --glob=refs/kept/ 명령어로 확인하고, 필요한 커밋은 git cherry-pick 명령어로 가져올 수 있어요.</small></span>
      </div>
      <div v-if="isSkill && skill?.visibility === 'private' && skill?.mine" class="banner ask glass" data-test="skill-share-band">
        <FIcon name="people" :size="18" />
        <span><b>이 스킬을 전사에 공유하시겠어요?</b> {{ audience === 'members' ? '지금은 나와 이 스킬의 구성원(실행 이상)의 에이전트가 써요.' : '지금은 나와 내 에이전트만 써요.' }} 공유하면 누구나 쓰고 고칠 점을 변형으로 제안할 수 있고, 반영은 나(작성자)와 이 스킬을 쓰는 에이전트의 담당자만 해요.</span>
        <!-- 공개 범위 「비공개」 ↔ 「구성원」 (its author; openspec/changes/knowledge-types 결정 14) -->
        <span class="aud" role="radiogroup" aria-label="공개 범위" data-test="skill-audience-switch">
          <button type="button" role="radio" class="press" :class="{ on: audience === 'private' }" :aria-checked="audience === 'private'" data-test="skill-audience-private" @click="setAudience('private')">비공개</button>
          <button type="button" role="radio" class="press" :class="{ on: audience === 'members' }" :aria-checked="audience === 'members'" data-test="skill-audience-members" @click="setAudience('members')">구성원</button>
        </span>
        <span class="sp" />
        <button class="dark-btn sm2" :disabled="sharing2" @click="shareSkill">{{ sharing2 ? '공유하는 중…' : '전사에 공유' }}</button>
        <button v-if="skill.askShare" class="tb press" @click="keepPrivate">나만 쓰기</button>
      </div>
      <div v-if="isSkill && skill?.fork" class="banner fork glass" data-test="fork-band">
        <FIcon name="branch" :size="18" />
        <span><b>{{ skill.fork.use ? '내 fork 사용 중' : '메인 사용 중' }}</b> <span>{{ skill.fork.behind ? `바뀐 파일 ${skill.fork.files}개 · 메인과 겹침` : `바뀐 파일 ${skill.fork.files}개` }}</span><small>{{ skill.fork.use ? '내 fork 는 나만 쓰는 이 스킬의 고친 판이에요(프로젝트의 「포크하기」와 달라요). 내 실행은 반영 전까지 내 fork 를 따라요.' : '내 fork 는 나만 쓰는 이 스킬의 고친 판이에요(프로젝트의 「포크하기」와 달라요). 내 fork 는 개선 후보로 남아 있어요.' }}</small></span>
        <span class="sp" />
        <button class="tb press" :disabled="forkBusy" data-test="fork-band-use" @click="toggleFork">{{ skill.fork.use ? '메인으로 돌아가기' : '내 fork 다시 쓰기' }}</button>
      </div>
      <!-- a plain folder with skills in it: 「스킬이 포함된 폴더입니다. 해당 스킬을 등록할까요?」 (or the menu's 「스킬로 등록」) -->
      <div v-if="offer && folder.kind === 'managed'" class="banner offerbar glass" data-test="folder-skill-offer">
        <SkillOfferPanel :key="`${offer.all ? 'all' : 'ask'}:${offer.key || ''}`" :slug="slug" :all="offer.all" place="band" @say="say" @changed="load" @closed="offerClosed" />
      </div>
      <div v-if="folder.kind === 'linked' && cand" class="banner glass">
        <FIcon name="branch" :size="18" />
        <span>이 저장소에 에이전트 브랜치 <b>{{ cand.branches.length }}개</b>와 작업 사본 <b>{{ cand.worktrees }}개</b>(디렉터리가 사라진 것 {{ cand.staleWorktrees }}개)가 있어요. 저장소는 건드리지 않고 목록만 보여 드려요.</span>
        <span class="sp" />
        <button v-if="cand.branches.some((b) => !b.imported) && can('editor')" class="tb press" @click="importAll">변형으로 가져오기</button>
      </div>

      <div class="cols">
        <section class="pane glass">
          <div class="ph">
            <div class="seg">
              <button :class="{ on: tab === 'files' }" @click="tab = 'files'">파일</button>
              <button :class="{ on: tab === 'history' }" @click="tab = 'history'">이력</button>
              <button :class="{ on: tab === 'index' }" @click="tab = 'index'">색인</button>
              <button v-if="isSkill" :class="{ on: tab === 'skill' }" @click="tab = 'skill'">스킬</button>
              <button v-if="isSkill" :class="{ on: tab === 'candidates' }" data-test="candidates-tab" @click="tab = 'candidates'">개선 후보<span v-if="cands?.candidates?.length" class="tc">{{ cands.candidates.length }}</span></button>
              <button v-if="champion || kit.length" :class="{ on: tab === 'kit' }" data-test="folder-kit-tab" @click="tab = 'kit'">에이전트 자산<span v-if="kit.length" class="tc">{{ kit.length }}</span></button>
            </div>
            <span class="ref"><FIcon name="branch" :size="14" /> {{ folder.default_branch }} · <code>{{ folder.history[0]?.short }}</code></span>
            <span class="sp" />
            <span v-if="uploading" class="up"><span class="spin" /> {{ uploading }}</span>
            <button v-if="tab === 'files' && can('editor') && writesMain" class="tb press" data-test="folder-add-menu" :aria-expanded="!!upMenu" @click="openUpMenu"><FIcon name="upload" :size="15" /> 올리기<span class="caret" aria-hidden="true">▾</span></button>
          </div>

          <div v-if="tab === 'files'" class="files scroll" :class="{ drag: dragging }">
            <div class="fr th"><span>이름</span><span>마지막 수정</span><span>크기</span></div>
            <template v-for="g in tree.dirs" :key="g.key">
              <!-- a reference slot shown like a folder: ↗ · 「참조」 · where it points (or why it gives nothing) · ⋯ -->
              <div v-if="g.slot" class="fr dir slot" :class="g.slot.state" data-test="folder-slot" :data-slot="g.slot.slot" :data-state="g.slot.state">
                <button class="fn press" :disabled="g.slot.state !== 'ok'" @click="toggle(g.d)">
                  <span class="tw">{{ g.slot.state === 'ok' ? (closed.has(g.d) ? '▸' : '▾') : '' }}</span>
                  <span class="si" :class="g.slot.state"><FIcon :name="g.slot.state === 'locked' ? 'lock' : g.slot.state === 'ok' ? 'folder' : 'warn'" :size="17" /><i v-if="g.slot.state === 'ok'" class="arr"><FIcon name="ref" :size="11" /></i></span>
                  <span class="sl"><span class="sn"><span class="nm">{{ g.slot.label }}</span><span class="rp" data-test="slot-pill">참조</span><span class="ra" aria-hidden="true"><FIcon name="ref" :size="13" /></span></span><small class="sm-meta">참조 · {{ slotMeta(g.slot) }}</small></span>
                </button>
                <span class="by meta" :title="slotMeta(g.slot)">{{ slotMeta(g.slot) }}</span>
                <span class="sz">
                  <template v-if="g.slot.state === 'ok'">{{ g.slot.count ?? g.list.length }}개</template>
                  <button v-else-if="g.slot.state === 'locked' && !g.slot.requested" class="ask press" data-test="slot-request" @click="askAccess(g.slot)">접근 요청</button>
                  <span v-else-if="g.slot.state === 'locked'" class="asked" data-test="slot-requested">요청했어요</span>
                  <button v-if="slotActs(g.slot).length" class="more press" title="참조 메뉴" data-test="slot-more" @click="openMenu($event, g.slot)"><FIcon name="more" :size="18" /></button>
                </span>
              </div>
              <div v-else class="fr dir" data-test="folder-dir" :data-dir="g.d">
                <button class="fn press" @click="toggle(g.d)"><span class="tw">{{ closed.has(g.d) ? '▸' : '▾' }}</span><FIcon name="folder" :size="17" /> <span class="nm">{{ g.d }}</span></button><span />
                <span class="sz">{{ g.list.length }}개<button v-if="canDelete" class="del" title="지식을 휴지통으로" data-test="folder-dir-delete" @click="removeDir(g.d)"><Icon name="trash" :size="14" /></button></span>
              </div>
              <template v-if="!closed.has(g.d)">
                <!-- a slot's files: read only here (no drag, no delete) — opened, they read the original -->
                <div v-for="f in g.list" :key="f.path" class="fr file" :class="{ sel: !g.slot && sel.has(f.path), reffile: !!g.slot }" :draggable="!g.slot" data-test="folder-file" :data-file="f.path" @dragstart="!g.slot && dragRow($event, f)">
                  <button class="fn in press" @click="g.slot ? preview(f) : clickRow($event, f)"><span class="fic sm" :class="kindOfRow(f)">{{ kindLabel[kindOfRow(f)] }}</span><span class="nm">{{ g.slot ? inSlot(g.slot, f) : baseName(f.path) }}</span><span v-if="f.has_card" class="cd" :title="cardOf(f)">카드</span></button>
                  <span class="by"><Avatar v-if="f.author" :who="whoOf({ name: f.author, id: f.author })" :size="20" /> {{ f.author }} · {{ ago(f.mtime) }}</span>
                  <span class="sz">{{ fmtSize(Number(f.size)) }}<button v-if="!g.slot && canDelete" class="del" title="휴지통으로" data-test="folder-file-delete" @click="removeFile(f)"><Icon name="trash" :size="14" /></button></span>
                </div>
                <!-- more than are listed here: the rest in the original folder -->
                <button v-if="g.slot && g.slot.count > g.list.length" class="fr file more-row press" data-test="slot-more-files" @click="openSource(g.slot)">
                  <span class="fn in"><span class="nm">… 외 {{ (g.slot.count - g.list.length).toLocaleString() }}개 · 원본 지식에서 보기</span></span><span /><span />
                </button>
              </template>
            </template>
            <template v-for="t in tree.top" :key="t.key">
              <!-- a readable file slot -->
              <div v-if="t.slot" class="fr file slot ok" data-test="folder-slot" :data-slot="t.slot.slot" data-state="ok">
                <button class="fn press" @click="preview(t.f)"><span class="fw"><span class="fic sm" :class="kindOfRow(t.f)">{{ kindLabel[kindOfRow(t.f)] }}</span><i class="arr"><FIcon name="ref" :size="11" /></i></span><span class="sl"><span class="sn"><span class="nm">{{ baseName(t.f.path) }}</span><span class="rp" data-test="slot-pill">참조</span><span class="ra" aria-hidden="true"><FIcon name="ref" :size="13" /></span></span><small class="sm-meta">참조 · {{ slotMeta(t.slot) }}</small></span></button>
                <span class="by meta" :title="slotMeta(t.slot)">{{ slotMeta(t.slot) }}</span>
                <span class="sz">{{ t.f.size != null ? fmtSize(Number(t.f.size)) : '' }}<button v-if="slotActs(t.slot).length" class="more press" title="참조 메뉴" data-test="slot-more" @click="openMenu($event, t.slot)"><FIcon name="more" :size="18" /></button></span>
              </div>
              <div v-else class="fr file" :class="{ sel: sel.has(t.f.path) }" draggable="true" data-test="folder-file" :data-file="t.f.path" @dragstart="dragRow($event, t.f)">
                <button class="fn press" @click="clickRow($event, t.f)"><span class="fic sm" :class="kindOf(t.f.path)">{{ kindLabel[kindOf(t.f.path)] }}</span><span class="nm">{{ baseName(t.f.path) }}</span><span v-if="t.f.has_card" class="cd" :title="cardOf(t.f)">카드</span></button>
                <span class="by"><Avatar v-if="t.f.author" :who="whoOf({ name: t.f.author, id: t.f.author })" :size="20" /> {{ t.f.author }} · {{ ago(t.f.mtime) }}</span>
                <span class="sz">{{ fmtSize(Number(t.f.size)) }}<button v-if="canDelete" class="del" title="휴지통으로" data-test="folder-file-delete" @click="removeFile(t.f)"><Icon name="trash" :size="14" /></button></span>
              </div>
            </template>
            <p v-if="!files.length && !refs.length" class="none">아직 파일이 없어요.</p>
            <p v-if="can('editor') && writesMain" class="drop" data-test="folder-drop-hint">파일이나 폴더를 여기로 끌어다 놓으면 main 에 올라가요 · 폴더는 올릴 내용을 먼저 확인해요 · 올린 사람과 시각이 이력에 남아요 · 파일을 대화방이나 채팅으로 끌어다 놓으면 링크로 멘션돼요(⌘/Ctrl 로 여럿 고르기)</p>
          </div>

          <div v-else-if="tab === 'history'" class="hist scroll">
            <div v-for="h in folder.history" :key="h.sha" class="hr">
              <code>{{ h.short }}</code><span class="hm">{{ h.msg }}</span><span class="by"><Avatar :who="whoOf({ name: h.name, id: h.name })" :size="20" /> {{ h.name }} · {{ ago(h.at) }}</span>
            </div>
          </div>

          <KitTab v-else-if="tab === 'kit'" :kit="kit" :sources="sources" :owner="folder.role === 'owner'" :busy="syncing" @open="openKit" @source="onSource" />

          <div v-else-if="tab === 'candidates'" class="idx scroll">
            <SkillCandidates :slug="folder.slug" :data="cands" :focus="focusCand" @reload="load" @merge="(m) => (merging = m)" />
          </div>

          <div v-else-if="tab === 'skill'" class="idx scroll">
            <dl class="sk">
              <dt>작성자</dt><dd>{{ skill?.author?.name || '—' }}</dd>
              <dt>공개 범위</dt><dd data-test="skill-audience-text">{{ audience === 'tenant' ? '전사 공유 — 누구나 쓰고 변형으로 제안해요' : audience === 'members' ? '구성원 공개 — 작성자와 이 스킬의 실행 이상 구성원의 에이전트가 써요' : '비공개 — 작성자와 작성자의 에이전트만 써요' }}</dd>
              <dt>반영</dt><dd>작성자, 그리고 이 스킬을 쓰는 에이전트의 담당자만 할 수 있어요{{ skill?.canMerge ? ' · 나도 할 수 있어요' : '' }}</dd>
              <dt>저장소</dt><dd>{{ skill?.mode === 'provider' ? 'process-gpt git 공급자' : '이 지식의 git (git 공급자 미연결)' }}</dd>
            </dl>
            <div class="sec">이 스킬을 쓰는 에이전트와 담당자</div>
            <div v-for="a in skill?.agents || []" :key="a.id" class="ar">
              <Avatar :who="whoOf({ id: a.id, name: a.name, type: 'agent', agent_type: a.agent_type })" :size="24" /><b>{{ a.name }}</b>
              <span class="sp" /><span class="bn">{{ a.boss_name ? `담당 ${a.boss_name}` : '담당자 없음' }}</span>
              <button v-if="!a.boss_id" class="tb press" @click="beBoss(a)">내가 담당할게요</button>
            </div>
            <p v-if="!skill?.agents?.length" class="none">이 스킬을 쓰도록 지정된 에이전트가 없어요.</p>
            <div class="sec">기여 기록</div>
            <div v-for="(c, i) in skill?.contributions || []" :key="i" class="ar">
              <Avatar :who="whoOf({ id: c.id, name: c.name })" :size="22" /><b>{{ c.name }}</b><span class="bn">{{ CTYPE[c.type] || c.type }} · {{ ago(c.created_at) }}</span>
            </div>
            <p v-if="!skill?.contributions?.length" class="none">아직 반영된 제안이 없어요.</p>
          </div>

          <div v-else class="idx scroll">
            <div class="ist">
              <span class="badge" :class="ix.state">{{ indexLabel[ix.state] || '색인 전' }}</span>
              <span>파일 {{ (ix.files || 0).toLocaleString() }}개 · 카드 {{ ix.cards || 0 }}개 · {{ fmtSize(ix.size || 0) }} · {{ ago(ix.at) }}{{ ix.fulltext ? ' · 본문 색인 켜짐' : '' }}</span>
            </div>
            <p v-if="ix.state === 'list'" class="exp">파일이 많고 코드가 대부분이라 <b>파일 목록만</b> 색인해요. 에이전트는 경로와 이름으로 찾고, 필요한 파일만 열어 읽어요.</p>
            <p v-else class="exp">문서마다 1~2문장 <b>문서 카드</b>를 만들어 두었어요. 에이전트는 아래 목록을 먼저 읽고 알맞은 파일을 골라 열어요. 문서가 200개를 넘거나 카드 목록이 길어지면(약 12k 토큰, 본문 5MB) <b>본문 색인</b>이 자동으로 켜져요.</p>
            <div class="sec">에이전트가 보는 목록</div>
            <pre class="cat">{{ indexLines }}</pre>
          </div>
            <Transition name="fade">
              <div v-if="pgl" class="pgldrop" :class="{ no: !pgl.ok }" data-test="folder-dropzone"><div><FIcon name="folder" :size="28" /><p>{{ pgl.words }}</p><small v-if="pgl.ok">‘{{ folder.name }}’ main 에 내 이름으로 들어가요</small></div></div>
            </Transition>
        </section>

        <section class="vars glass">
          <div class="vh">
            <b>변형</b><span class="cnt">{{ live.length }}</span>
            <span class="sp" />
            <button v-if="can('runner') && folder.kind === 'managed'" class="tb press" @click="newVariation"><FIcon name="branch" :size="15" /> 새 변형</button>
          </div>
          <div class="vl scroll">
            <div v-for="v in live" :key="v.id" class="vc" :class="{ sel: picked.includes(v.id) }">
              <button class="chk" :class="{ on: picked.includes(v.id) }" :disabled="v.status !== 'ready' || !canMerge || folder.kind === 'linked' || seatAway(v)" :title="seatAway(v) ? '작업본이 돌아온 뒤에 고를 수 있어요' : v.status === 'ready' ? '반영할 변형으로 고르기' : '실행이 끝나야 고를 수 있어요'" @click="pick(v)">
                <Icon v-if="picked.includes(v.id)" name="check" :size="14" />
              </button>
              <button class="vb press" @click="router.push(`/folders/${folder.slug}/v/${v.id}`)">
                <span class="vt"><b>{{ v.title }}</b><span class="st" :class="v.status"><span v-if="v.status === 'open' && v.worktree_path" class="spin" />{{ statusLabel[v.status] }}</span></span>
                <code class="br">{{ v.branch }}</code>
                <span class="vmeta">
                  <Avatar :who="whoOf({ id: v.holder_id, name: holderName(v), type: v.holder_type })" :size="20" /> {{ holderName(v) }}
                  <span class="src" :class="v.kind">{{ sourceLabel[v.kind] }}</span>
                  <SeatPill v-if="v.seat && folder.kind === 'managed'" :seat="v.seat" :here="v.seat.mine && v.seat.place === 'device' ? pcSeatOf(v.id) : null" compact />
                  <span class="ab" title="main 보다 앞선 커밋 / 뒤처진 커밋">↑{{ v.ahead }} ↓{{ v.behind }}</span>
                  <span class="when">{{ ago(v.updated_at) }}</span>
                </span>
                <span v-if="v.source?.pr_id" class="prb">반영 요청됨</span>
                <!-- sent from a project started from this template (server lib/folders/templates.js) -->
                <span v-else-if="v.source?.request" class="prb" data-test="variation-request-badge">반영 요청</span>
                <span v-if="v.change_card?.summary" class="from">{{ v.change_card.summary }}</span>
                <span v-else class="from">{{ v.source?.label }}</span>
              </button>
            </div>
            <p v-if="!live.length" class="none">진행 중인 변형이 없어요. 채팅에서 "{{ isSkill ? `${folder.name} 스킬을 … 고쳐줘` : `${folder.name} 지식의 … 고쳐줘` }}" 라고 하면 에이전트가 변형을 만들어 일해요.</p>
            <button v-if="past.length" class="past" @click="showPast = !showPast">{{ showPast ? '지난 변형 접기' : `지난 변형 ${past.length}개 (반영됨·버림)` }}</button>
            <template v-if="showPast">
              <div v-for="v in past" :key="v.id" class="vc past-c">
                <span class="chk ghost" />
                <button class="vb press" @click="router.push(`/folders/${folder.slug}/v/${v.id}`)">
                  <span class="vt"><b>{{ v.title }}</b><span class="st" :class="v.status">{{ statusLabel[v.status] }}</span></span>
                  <code class="br">{{ v.branch }}</code>
                </button>
              </div>
            </template>
          </div>
          <div v-if="folder.integration" class="vf on">
            <span>반영이 멈춰 있어요<small>충돌을 풀거나 그만둘 수 있어요</small></span>
            <button class="dark-btn" @click="merging = { integration: folder.integration }"><FIcon name="merge" :size="17" /> 이어서 하기</button>
          </div>
          <div v-else-if="isSkill && !canMerge" class="vf">
            <span>반영은 작성자·에이전트 담당자가 해요<small>변형을 열어 "반영 요청" 을 보내면 알림이 가요</small></span>
          </div>
          <div v-else class="vf" :class="{ on: picked.length }">
            <span>{{ picked.length ? `${picked.length}개 골랐어요` : '반영할 변형을 골라 주세요' }}<small>충돌이 나면 멈추고 알려 줘요</small></span>
            <button class="dark-btn" :disabled="!picked.length" @click="merging = { ids: picked }"><FIcon name="merge" :size="17" /> 일괄 반영</button>
          </div>
        </section>
      </div>

      <MergeSheet v-if="merging" :folder="folder" :ids="merging.ids" :picks="merging.picks" :integration="merging.integration" @close="merging = null; load()" @done="merged" />
      <ShareSheet v-if="sharing" :folder="folder" :pick="pickShare" @close="sharing = false; pickShare = ''; load()" />
      <SeatSheet v-if="choosing" :slug="folder.slug" :folder-name="folder.name" @close="choosing = false; load()" />
      <FolderDropSheet v-if="dropSheet" :scan="dropSheet.scan" :rules="dropSheet.rules" mode="into" :folder="folder" @close="dropSheet = null" @done="dropDone" />
      <RefSheet v-if="addingRef" :folder="folder" :taken="[...refs.map((r) => r.label), ...refs.map((r) => r.slot)]" @close="addingRef = false" @added="refAdded" />
      <!-- the menus: beside their button on a wide screen, a sheet from the bottom on a phone -->
      <div v-if="upMenu" class="mveil" @click.self="upMenu = null">
        <div class="pop glass" role="menu" :style="{ left: `${upMenu.x}px`, top: `${upMenu.y}px` }">
          <template v-if="!upMenu.skill">
            <button class="mi press" role="menuitem" data-test="folder-upload-files" @click="choose(fileInput)"><FIcon name="upload" :size="16" /> 파일 올리기</button>
            <button v-if="canPickDir" class="mi press" role="menuitem" data-test="folder-upload-dir" @click="choose(dirInput)"><FIcon name="folder" :size="16" /> 폴더 올리기<small>폴더째 — 안의 파일을 경로 그대로</small></button>
            <button class="mi press" role="menuitem" data-test="folder-add-ref" @click="upMenu = null; addingRef = true"><FIcon name="ref" :size="16" /> 참조 더하기<small>다른 지식 · 파일을 가리키기만 해요</small></button>
            <button class="mi press" role="menuitem" data-test="folder-add-skill" @click="upMenu = { ...upMenu, skill: true }"><FIcon name="kit" :size="16" /> 스킬 추가<small>스킬 폴더 · ZIP 을 스킬로 등록해요(이 지식에는 올라가지 않아요)</small></button>
          </template>
          <template v-else>
            <div class="mh" data-test="folder-add-skill-head">스킬 추가<small>고른 스킬은 따로 스킬로 등록돼요 — 이 지식에 파일로도 두려면 「폴더 올리기」</small></div>
            <button v-if="canPickDir" class="mi press" role="menuitem" data-test="folder-add-skill-folder" @click="addSkill('pickDir')"><FIcon name="folder" :size="16" /> 폴더 고르기<small>SKILL.md 가 있는 스킬 폴더(여러 스킬이 있는 .claude/skills 도)</small></button>
            <button class="mi press" role="menuitem" data-test="folder-add-skill-zip" @click="addSkill('pickZip')"><FIcon name="kit" :size="16" /> ZIP 고르기<small>스킬 폴더를 묶은 ZIP — 이 화면에서 풀어 확인해요</small></button>
            <button class="mi press" role="menuitem" data-test="folder-add-skill-chat" @click="addSkill('fromChat')"><FIcon name="chat" :size="16" /> 채팅으로 만들기<small>"○○ 스킬 만들어줘"라고 하면 초안을 만들어 드려요</small></button>
          </template>
        </div>
      </div>
      <div v-if="more" class="mveil" @click.self="more = null">
        <div class="pop glass more-pop" role="menu" data-test="folder-more-menu" :style="{ left: `${more.x}px`, top: `${more.y}px` }">
          <!-- 유형 (openspec/changes/knowledge-types): what this item can become — or why not -->
          <template v-if="typeItems.length">
            <div class="mh" data-test="folder-type-head">유형</div>
            <button v-for="it in typeItems" :key="it.to" class="mi press" role="menuitem" :data-test="it.test" :aria-disabled="!!it.why" :class="{ off: !!it.why }" @click="openType(it)">
              <FIcon :name="it.to === 'skill' ? 'agent' : it.to === 'kit' ? 'branch' : 'folder'" :size="16" /> {{ it.label }}<small v-if="it.why || it.note">{{ it.why || it.note }}</small>
            </button>
          </template>
          <button v-if="can('editor') && folder.kind === 'managed'" class="mi press" role="menuitem" data-test="folder-skill-register" @click="registerSkills"><FIcon name="kit" :size="16" /> 스킬로 등록<small>이 지식의 SKILL.md 를 찾아 스킬로 등록해요</small></button>
          <button v-if="can('editor') && !isSkill" class="mi press" role="menuitem" data-test="folder-open-trash" @click="openTrash"><Icon name="trash" :size="15" /> 이 지식의 휴지통<small>지운 파일 · 하위 폴더 — 미리 보기 · 되살리기</small></button>
          <button v-if="can('owner') && !isSkill" class="mi press danger" role="menuitem" data-test="folder-delete" :aria-disabled="!!folder.trash?.why" :class="{ off: !!folder.trash?.why }" @click="removeFolder">
            <Icon name="trash" :size="15" /> 지식 지우기<small>{{ folder.trash?.why || (trashDays > 0 ? `휴지통에 ${trashDays}일 · 되살릴 수 있어요` : '휴지통으로 · 되살릴 수 있어요') }}</small>
          </button>
        </div>
      </div>
      <ConfirmSheet v-if="asking" :title="asking.title" :lines="asking.lines" :ok="asking.ok" danger :busy="asking.busy" :error="asking.error" @ok="confirmTrash" @cancel="asking = null" />
      <ConfirmSheet v-if="audAsk" title="공개 범위를 「구성원」으로 바꿀까요?" :lines="audAsk.lines" ok="구성원으로 바꾸기" :busy="audAsk.busy" :error="audAsk.error" @ok="confirmAudience" @cancel="audAsk = null" />
      <TypeChange v-if="typing" :folder="folder" :to="typing.to" :name="skill?.name || folder.settings?.skill_name || ''" :problem="typing.problem" @done="typed" @cancel="typing = null" />
      <div v-if="menu" class="mveil" @click.self="menu = null">
        <div class="pop glass" role="menu" data-test="slot-menu" :style="{ left: `${menu.x}px`, top: `${menu.y}px` }">
          <div class="mh">{{ menu.s.label }}<small>참조 · {{ slotMeta(menu.s) }}</small></div>
          <button v-if="slotActs(menu.s).includes('open')" class="mi press" role="menuitem" data-test="slot-open-source" @click="openSource(menu.s)"><FIcon name="open" :size="16" /> 원본 열기</button>
          <button v-if="slotActs(menu.s).includes('rename')" class="mi press" role="menuitem" data-test="slot-rename" @click="renameSlot(menu.s)"><FIcon name="index" :size="16" /> 이름 바꾸기</button>
          <button v-if="slotActs(menu.s).includes('remove')" class="mi press danger" role="menuitem" data-test="slot-remove" @click="removeSlot(menu.s)"><Icon name="trash" :size="15" /> 참조 빼기<small>원본은 그대로예요</small></button>
        </div>
      </div>
    </template>
    <Transition name="fade"><div v-if="toast" class="toast" data-test="folder-toast">{{ toast }}</div></Transition>
    <Transition name="fade"><div v-if="scanning" class="toast scan" data-test="folder-scanning" role="status"><span class="spin" /> {{ scanning }}<button class="press" data-test="folder-scanning-stop" @click="stopWalk">그만두기</button></div></Transition>
    <Transition name="fade">
      <div v-if="trashNote" class="toast filed" data-test="folder-trash-note" role="status">
        <Icon name="trash" :size="15" /><span>{{ trashNote.text }}</span>
        <button class="press" data-test="folder-trash-undo" @click="undoTrash">되살리기</button>
      </div>
    </Transition>
    <Transition name="fade">
      <div v-if="filedNote" class="toast filed" data-test="folder-filed" role="status">
        <FIcon name="folder" :size="16" /><span>{{ filedNote.text }}{{ filedNote.count > 1 ? ` · ${filedNote.count}개` : '' }}</span>
        <button v-if="filedNote.path" class="press" data-test="folder-filed-open" @click="openFiled">열기</button>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.fd { position: absolute; inset: 0; display: flex; flex-direction: column; padding: 0 24px 16px; max-width: 1400px; margin: 0 auto; }
.missing { text-align: center; color: var(--text-secondary); margin-top: 80px; }
.head { display: flex; align-items: center; gap: 12px; margin: 0 0 14px; }
.back { flex: none; width: 40px; height: 40px; border-radius: 20px; display: grid; place-items: center; background: var(--button-bg); }
.ttl { display: flex; flex-direction: column; min-width: 0; }
/* a long name ends in "…" on one line (the skill badge stays whole); Korean never breaks inside a word */
h1 { display: flex; align-items: center; gap: 8px; min-width: 0; margin: 0; font-size: 24px; font-weight: 500; letter-spacing: -0.02em; }
h1 .hn { min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; word-break: keep-all; }
h1 .kb { flex: none; align-items: center; line-height: 1; }
.ttl small { color: var(--text-secondary); font-size: 13px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.sp { flex: 1; }
.mem { flex: none; display: flex; } .mem > * + * { margin-left: -8px; }
.hbtn { flex: none; white-space: nowrap; height: 40px; font-size: 14px; display: inline-flex; align-items: center; gap: 6px; }
.fic { flex: none; width: 44px; height: 44px; border-radius: 13px; display: grid; place-items: center; font-size: 10.5px; font-weight: 700; color: #fff; background: #6b6b66; }
.fic.sm { width: 28px; height: 28px; border-radius: 8px; font-size: 9px; }
.fic.folder { background: #e2a93b; } .fic.folder.linked { background: #4a5f9a; }
.fic.hwp { background: #1f6fd1; } .fic.doc { background: #2b579a; } .fic.xls { background: #217346; } .fic.ppt { background: #c43e1c; } .fic.pdf { background: #d93025; } .fic.cad { background: #0b6f88; } .fic.vec { background: #c2570c; } .fic.img { background: #7b3fbf; } .fic.snd { background: #0f8a5f; } .fic.vid { background: #b0223c; } .fic.md { background: #3d4f6b; } .fic.code { background: #2d333b; }
.banner.ask { border: 1px solid rgba(123 92 214 / .45); }
.banner.ask > button { flex: none; white-space: nowrap; }
.banner.fork { border: 1px solid rgba(123 92 214 / .45); }
.banner.fork small { display: block; color: var(--text-secondary); font-size: 12.5px; margin-top: 2px; }
.sm2 { height: 36px; padding: 0 16px; font-size: 13.5px; }
.kb { display: inline-flex; vertical-align: middle; height: 24px; padding: 0 10px; border-radius: 12px; font-size: 12px; font-weight: 500; background: rgba(150 240 176 / .2); color: var(--color-success); letter-spacing: 0; }
.kb.private { background: rgba(255 160 60 / .18); color: #e08a2c; }
/* a skill whose members run it too (openspec/changes/knowledge-types 결정 14) */
.kb.members { background: rgba(42 120 214 / .14); color: #2a78d6; }
:root[data-theme="dark"] .kb.members { color: #8cc1ff; }
/* a work kit's composition: groups that wrap, each a name or three that open their file, then 「모두 보기」 */
.kgs { display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 14px; margin-top: 2px; font-size: 13px; min-width: 0; }
.kg { display: inline-flex; flex-wrap: wrap; align-items: baseline; min-width: 0; color: var(--text-secondary); }
.kgn { color: var(--text-primary); font-weight: 500; }
.kgi { color: #6b4fc8; text-decoration: underline; text-decoration-color: rgba(124 92 214 / .35); text-underline-offset: 3px; overflow-wrap: anywhere; text-align: left; }
.kgall { font-size: 12.5px; font-weight: 600; color: var(--color-info); }
.kruns { display: inline-flex; align-items: center; gap: 4px; color: #c2570c !important; }
:root[data-theme="dark"] .kgi { color: #c3b2ff; }
:root[data-theme="dark"] .kruns { color: #ffb870 !important; }
/* 유형 bands: being decided · decided · not a skill after all · the top SKILL.md's offer */
.typebar { flex-wrap: wrap; box-shadow: inset 0 0 0 1px rgba(124 92 214 / .4); }
.typebar .tt { flex: 1 1 260px; display: flex; flex-direction: column; gap: 2px; min-width: 0; line-height: 1.45; word-break: keep-all; overflow-wrap: anywhere; }
.typebar .tt b { font-weight: 600; }
.typebar .tt small { color: var(--text-secondary); font-size: 12.5px; }
.typebar .tt small.bad { color: var(--color-error); }
.typebar .tt small.warnc { color: #c2570c; }
.typebar.ok { box-shadow: inset 0 0 0 1px rgba(40 160 90 / .45); }
.typebar.bad { box-shadow: inset 0 0 0 1px rgba(217 48 37 / .4); }
.typebar > .spin { color: var(--color-info); }
:root[data-theme="dark"] .typebar .tt small.warnc { color: #ffb870; }
.ic2 { flex: none; width: 28px; height: 28px; border-radius: 14px; display: grid; place-items: center; background: var(--button-bg); }
/* 공개 범위 「비공개」 · 「구성원」 */
.aud { flex: none; display: inline-flex; padding: 3px; border-radius: 9999px; background: var(--button-bg); }
.aud button { height: 30px; padding: 0 12px; border-radius: 15px; font-size: 12.5px; font-weight: 500; color: var(--text-secondary); white-space: nowrap; }
.aud button.on { background: var(--ink); color: var(--ink-inverse); }
.kb.work { background: rgba(226 169 59 / .2); color: #c98a1a; }
.kb.tpl { background: rgba(124 92 214 / .15); color: #6b4fc8; }
:root[data-theme="dark"] .kb.tpl { color: #c3b2ff; }
.tplbar .tt { display: flex; flex-direction: column; gap: 2px; min-width: 0; line-height: 1.45; }
.tplbar .tt small { color: var(--text-secondary); font-size: 12.5px; }
/* 「레인 키트」: read as a work kit by process lanes, not one — an outline of the kit's colour */
.banner.lanebar { box-shadow: inset 0 0 0 1px rgba(124 92 214 / .45); }
.kb.tpl.lane { background: transparent; box-shadow: inset 0 0 0 1px rgba(124 92 214 / .55); }
/* a folder taken from GitHub (server lib/folders/gitImport.js) */
.ghbar { flex-wrap: wrap; }
.ghbar .tt { flex: 1 1 320px; display: flex; flex-direction: column; gap: 2px; min-width: 0; line-height: 1.45; }
.ghbar .l1 { overflow-wrap: anywhere; }
.ghbar a { color: inherit; text-decoration: underline; text-decoration-color: var(--hairline); text-underline-offset: 3px; }
.ghbar a:hover { text-decoration-color: currentColor; }
.ghbar .tt small { color: var(--text-secondary); font-size: 12.5px; }
.ghbar .tt small.bad { color: var(--color-error); }
.ghbar .prog { display: inline-flex; align-items: center; gap: 6px; color: var(--color-info) !important; }
.ghbar .ghic { flex: none; width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; color: #fff; background: #24292f; }
.ghbar .ghic.failed { background: var(--color-error); }
.ghbar .left { font-size: 12.5px; color: var(--text-secondary); }
.ghbar .left summary { cursor: pointer; }
.ghbar .left ul { margin: 4px 0 0; padding-left: 18px; max-height: 140px; overflow: auto; }
.ghbar .left li small { color: var(--text-tertiary); }
.ghbar .tb.dk { background: var(--ink); color: var(--ink-inverse); }
:root[data-theme="dark"] .ghbar .ghic:not(.failed) { background: #3a414a; }
.tplname { display: flex; gap: 8px; align-items: center; flex: 0 1 340px; min-width: 0; }
.tplname input { flex: 1; min-width: 0; height: 36px; border-radius: 18px; border: 1px solid var(--hairline); background: var(--field-bg); padding: 0 14px; font-size: 14px; outline: 0; }
.wk { align-self: flex-start; display: inline-flex; align-items: center; gap: 4px; margin-top: 2px; font-size: 13px; color: var(--text-secondary); text-decoration: none; }
.wk:hover { color: var(--text-primary); }
.fic.folder.skill { background: #7b5cd6; }
dl.sk { display: grid; grid-template-columns: 90px 1fr; gap: 8px 12px; margin: 8px 6px; font-size: 13.5px; } dl.sk dt { color: var(--text-secondary); } dl.sk dd { margin: 0; }
.ar { display: flex; align-items: center; gap: 8px; padding: 8px 6px; border-bottom: 1px solid var(--hairline); font-size: 14px; } .ar b { font-weight: 500; }
.bn { font-size: 12.5px; color: var(--text-secondary); }
.prb { align-self: flex-start; height: 20px; padding: 0 8px; border-radius: 10px; font-size: 11px; display: inline-flex; align-items: center; background: rgba(123 92 214 / .2); color: #9b7cf0; }
.banner { display: flex; align-items: center; gap: 10px; padding: 10px 16px; border-radius: 16px; font-size: 13.5px; margin-bottom: 12px; }
.pcbar { display: flex; align-items: center; gap: 10px; padding: 8px 10px 8px 14px; border-radius: 16px; margin-bottom: 12px; color: #2a78d6; flex-wrap: wrap; }
.pcbar.stop { color: #e08a2c; }
.pt { flex: 1 1 220px; min-width: 0; display: flex; flex-direction: column; color: var(--text-primary); }
.pt b { font-size: 13.5px; font-weight: 500; } .pt small { font-size: 12.5px; color: var(--text-secondary); }
.pt .meta span + span::before { content: ' · '; }
.pcbar .tb.dk { background: var(--ink); color: var(--ink-inverse); }
.tc { margin-left: 6px; font-size: 11px; opacity: .75; }
:root[data-theme="dark"] .pcbar { color: #8cc1ff; }
:root[data-theme="dark"] .pcbar.stop { color: #ffb870; }
.cols { flex: 1; min-height: 0; display: grid; grid-template-columns: minmax(0, 1fr) 440px; gap: 14px; }
.pane, .vars { border-radius: 22px; display: flex; flex-direction: column; min-height: 0; overflow: hidden; }
.ph, .vh { display: flex; align-items: center; gap: 10px; height: 56px; padding: 0 12px 0 14px; border-bottom: 1px solid var(--hairline); flex: none; }
.seg { flex: none; display: flex; background: var(--button-bg); border-radius: 18px; padding: 3px; }
.seg button { flex: none; white-space: nowrap; height: 30px; padding: 0 14px; border-radius: 15px; font-size: 13.5px; color: var(--text-secondary); }
.seg button.on { background: var(--ink); color: var(--ink-inverse); }
.ref { display: inline-flex; align-items: center; gap: 4px; min-width: 0; white-space: nowrap; overflow: hidden; font-size: 12.5px; color: var(--text-secondary); }
.up { display: inline-flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--color-info); max-width: 220px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
code { font-family: "SF Mono", Menlo, monospace; font-size: 12px; }
.tb { height: 32px; padding: 0 12px; border-radius: 16px; font-size: 13px; font-weight: 500; background: var(--button-bg); display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; }
.files, .hist, .idx { flex: 1; min-height: 0; overflow-y: auto; padding: 6px 8px 14px; }
.fr.file.sel { background: rgba(42, 120, 214, .12); }
.fr.file[draggable="true"] { cursor: grab; }
section.pane { position: relative; }
.pgldrop { position: absolute; inset: 6px; z-index: 6; display: grid; place-items: center; border-radius: 18px; background: rgba(42, 120, 214, .1); border: 2.5px dashed rgba(42, 120, 214, .7); pointer-events: none; }
/* (the same card as the messenger's 「여기에 놓으면 …」, in both themes) */
.pgldrop div { text-align: center; color: #1a56c4; background: rgba(255, 255, 255, .94); padding: 16px 26px; border-radius: 18px; box-shadow: 0 8px 28px rgba(0, 0, 0, .14); }
.pgldrop p { margin: 6px 0 2px; font-size: 16px; font-weight: 600; }
.pgldrop small { font-size: 12px; color: #5b6472; }
.pgldrop.no { background: rgba(127, 127, 127, .08); border-color: rgba(127, 127, 127, .5); }
.pgldrop.no div { color: #4b5563; }
.toast.filed { display: inline-flex; align-items: center; gap: 8px; }
.toast.filed button { margin-left: 4px; padding: 3px 12px; border-radius: 10px; font-size: 13px; font-weight: 600; color: #fff; background: #2a78d6; }
.files.drag { outline: 2px dashed var(--color-info); outline-offset: -8px; border-radius: 18px; }
.fr { width: 100%; display: grid; grid-template-columns: minmax(0, 1fr) 190px 92px; align-items: center; gap: 10px; min-height: 42px; padding: 4px 10px; border-radius: 12px; text-align: left; font-size: 14px; }
.fr.th { min-height: 30px; font-size: 12px; color: var(--text-tertiary); }
.fr.file:hover, .fr.dir:hover { background: var(--cell-bg); }
.fn { display: flex; align-items: center; gap: 10px; min-width: 0; text-align: left; font-size: 14px; }
.fn.in { padding-left: 26px; }
.dir .fn { gap: 6px; font-weight: 500; color: var(--text-primary); }
.tw { width: 14px; color: var(--text-tertiary); font-size: 12px; }
.nm { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cd { flex: none; height: 20px; padding: 0 7px; border-radius: 10px; font-size: 11px; background: rgba(150 240 176 / .18); color: var(--color-success); display: inline-flex; align-items: center; }
.by { display: flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--text-secondary); white-space: nowrap; overflow: hidden; }
.sz { font-size: 12.5px; color: var(--text-secondary); text-align: right; display: flex; align-items: center; justify-content: flex-end; gap: 6px; }
.del { width: 24px; height: 24px; border-radius: 12px; display: grid; place-items: center; opacity: 0; color: var(--text-secondary); }
.fr.file:hover .del { opacity: 1; } .del:hover { background: var(--button-bg); color: var(--color-error); }
.none { font-size: 13.5px; color: var(--text-secondary); padding: 10px; margin: 0; line-height: 1.6; }
.drop { margin: 14px 10px 0; padding: 14px; border-radius: 14px; border: 1.5px dashed var(--hairline); font-size: 13px; color: var(--text-tertiary); text-align: center; }
.hr { display: grid; grid-template-columns: 76px 1fr auto; gap: 10px; align-items: center; padding: 10px; border-bottom: 1px solid var(--hairline); font-size: 14px; }
.hr code { color: var(--text-secondary); }
.ist { display: flex; align-items: center; gap: 10px; font-size: 13.5px; padding: 8px 6px; }
.badge { display: inline-flex; align-items: center; height: 24px; padding: 0 10px; border-radius: 12px; font-size: 12px; font-weight: 500; background: var(--button-bg); }
.badge.cards { background: rgba(150 240 176 / .2); color: var(--color-success); } .badge.indexing { color: var(--color-info); }
.exp { font-size: 14px; line-height: 1.65; margin: 4px 6px 4px; }
.sec { font-size: 12.5px; color: var(--text-tertiary); margin: 16px 6px 8px; letter-spacing: .04em; }
.cat { margin: 0 6px; padding: 14px; border-radius: 14px; background: var(--cell-bg); font: 12px/1.7 "SF Mono", Menlo, monospace; white-space: pre-wrap; color: var(--text-primary); }
.vh b { font-size: 15px; font-weight: 600; }
.cnt { height: 22px; min-width: 22px; padding: 0 7px; border-radius: 11px; background: var(--button-bg); font-size: 12px; display: grid; place-items: center; }
.vl { flex: 1; min-height: 0; overflow-y: auto; padding: 8px; display: flex; flex-direction: column; gap: 6px; }
.vc { display: flex; gap: 8px; align-items: flex-start; padding: 10px 10px 10px 8px; border-radius: 16px; border: 1px solid transparent; }
.vc:hover { background: var(--cell-bg); }
.vc.sel { background: var(--cell-bg); border-color: var(--color-info); }
.chk { flex: none; width: 22px; height: 22px; margin-top: 2px; border-radius: 7px; border: 1.5px solid var(--text-tertiary); display: grid; place-items: center; }
.chk.on { background: var(--color-info); border-color: var(--color-info); color: #fff; }
.chk:disabled { opacity: .3; cursor: not-allowed; }
.chk.ghost { border-color: transparent; }
.vb { flex: 1; min-width: 0; text-align: left; display: flex; flex-direction: column; gap: 4px; }
.vt { display: flex; align-items: center; gap: 8px; }
.vt b { font-weight: 500; font-size: 15px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.st { flex: none; display: inline-flex; align-items: center; gap: 5px; height: 22px; padding: 0 9px; border-radius: 11px; font-size: 11.5px; font-weight: 500; background: var(--button-bg); }
.st.ready { background: rgba(161 208 255 / .2); color: var(--color-info); }
.st.open { background: rgba(255 160 60 / .18); color: #e08a2c; }
.st.conflicted { background: #e0613f; color: #fff; }
.st.merged { background: rgba(150 240 176 / .18); color: var(--color-success); }
.br { color: var(--text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.vmeta { display: flex; align-items: center; gap: 6px; font-size: 12.5px; flex-wrap: wrap; }
.src { height: 20px; padding: 0 8px; border-radius: 10px; font-size: 11px; display: inline-flex; align-items: center; background: var(--button-bg); }
.src.run, .src.chat { color: #9b7cf0; } .src.instance { color: #e2a93b; } .src.person, .src.handover { color: var(--color-info); } .src.imported { color: #d97757; }
.ab { font-family: "SF Mono", Menlo, monospace; font-size: 11.5px; color: var(--text-secondary); }
.when { color: var(--text-tertiary); margin-left: auto; }
.from { font-size: 12.5px; color: var(--text-secondary); line-height: 1.45; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; }
.spin { width: 9px; height: 9px; border-radius: 9999px; border: 2px solid currentColor; border-right-color: transparent; animation: spin .8s linear infinite; }
.past { font-size: 13px; color: var(--text-secondary); padding: 8px 10px; text-align: left; }
.past-c { opacity: .6; }
.vf { display: flex; align-items: center; gap: 10px; padding: 12px 14px; border-top: 1px solid var(--hairline); flex: none; }
.vf span { flex: 1; display: flex; flex-direction: column; font-size: 14px; font-weight: 500; }
.vf small { font-size: 12px; color: var(--text-secondary); font-weight: 400; }
.vf .dark-btn { height: 44px; }
.dark-btn { background: var(--ink); color: var(--ink-inverse); }
.toast { position: fixed; left: 50%; bottom: 28px; translate: -50% 0; padding: 12px 18px; border-radius: 14px; background: #1d1d1f; color: #f5f5f7; font-size: 14px; z-index: 50; max-width: 90vw; }
/* reference slots: ↗ and a 「참조」 pill, where it points in the date column; locked · gone · taken ones muted */
.fr.slot { position: relative; }
.fr.slot .fn:disabled { cursor: default; opacity: 1; }
.si { position: relative; flex: none; display: grid; place-items: center; width: 17px; margin-right: 4px; color: var(--text-primary); }
.si.locked { color: var(--text-secondary); } .si.dangling, .si.trashed { color: #c27a12; }
.fw { position: relative; flex: none; display: grid; }
.fw .arr { position: absolute; right: -4px; bottom: -4px; width: 14px; height: 14px; border-radius: 7px; display: grid; place-items: center; background: #2a78d6; color: #fff; box-shadow: 0 0 0 1.5px var(--regular-solid-bg); }
.si .arr { position: absolute; right: -5px; bottom: -4px; width: 13px; height: 13px; border-radius: 7px; display: grid; place-items: center; background: #2a78d6; color: #fff; }
.sl { min-width: 0; display: flex; flex-direction: column; }
.sn { display: flex; align-items: center; gap: 6px; min-width: 0; }
.rp { flex: none; height: 20px; padding: 0 8px; border-radius: 10px; font-size: 11px; font-weight: 500; display: inline-flex; align-items: center; background: rgba(42, 120, 214, .14); color: #1f63b8; }
.slot.locked .rp, .slot.dangling .rp, .slot.trashed .rp { background: var(--button-bg); color: var(--text-secondary); }
.ra { display: none; color: #2a78d6; }
.sm-meta { display: none; font-size: 12px; color: var(--text-secondary); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.by.meta { display: block; text-overflow: ellipsis; color: var(--text-secondary); }
.slot.locked .nm, .slot.dangling .nm, .slot.trashed .nm { color: var(--text-secondary); }
.slot.dangling .by.meta, .slot.trashed .by.meta { color: #b06a0c; }
/* the folder's 「⋯」 menu: 폴더 지우기 that can't go now says why, muted */
.more-pop { width: 240px; }
.banner.offerbar { display: block; padding: 14px 16px; box-shadow: inset 0 0 0 1px rgba(42 120 214 / .35);
  /* a band of several skills on a low screen (1280×720): it scrolls inside, so 「등록」 · the one more check stay reachable (F-FSK-13) */
  flex: none; max-height: calc(100dvh - 200px); overflow-y: auto; overscroll-behavior: contain; }
.mi.off { opacity: .6; }
.morebtn { padding: 0 12px; }
.morebtn .mtx { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
.fr.dir .fn { min-width: 0; }
.fr.dir:hover .del { opacity: 1; }
.fr.reffile .fn.in { padding-left: 34px; }
.more-row .nm { color: var(--text-secondary); font-size: 13px; }
.caret { font-size: 10px; margin-left: -2px; opacity: .7; }
.more { flex: none; width: 28px; height: 28px; border-radius: 14px; display: grid; place-items: center; color: var(--text-secondary); }
.more:hover { background: var(--button-bg); color: var(--text-primary); }
button.ask { flex: none; height: 26px; padding: 0 10px; border-radius: 13px; font-size: 12px; font-weight: 500; background: var(--ink); color: var(--ink-inverse); white-space: nowrap; }
.asked { font-size: 12px; color: var(--text-secondary); white-space: nowrap; }
.mveil { position: fixed; inset: 0; z-index: 46; }
/* the system's file window opens from these (not display:none — kept in the page, out of sight) */
.pick { position: fixed; left: -9999px; top: 0; width: 1px; height: 1px; opacity: 0; pointer-events: none; }
.toast.scan { display: inline-flex; align-items: center; gap: 8px; }
.toast.scan button { margin-left: 4px; padding: 3px 12px; border-radius: 10px; font-size: 13px; font-weight: 600; color: #f5f5f7; background: rgba(255, 255, 255, .16); }
.pop { position: fixed; width: 220px; padding: 6px; border-radius: 16px; display: flex; flex-direction: column; gap: 2px; box-shadow: 0 12px 40px rgba(0, 0, 0, .22); --regular-bg: var(--regular-solid-bg); animation: pop-in .25s var(--spring) both; }
.mh { padding: 8px 10px 6px; font-size: 13.5px; font-weight: 600; display: flex; flex-direction: column; min-width: 0; overflow-wrap: anywhere; }
.mh small, .mi small { font-size: 11.5px; font-weight: 400; color: var(--text-secondary); }
.mi { display: grid; grid-template-columns: 20px 1fr; align-items: center; column-gap: 8px; min-height: 40px; padding: 6px 10px; border-radius: 11px; text-align: left; font-size: 14px; }
.mi small { grid-column: 2; }
@media (hover: hover) { .mi:hover { background: var(--cell-bg); } }
.mi.danger { color: var(--color-error); }
:root[data-theme="dark"] .rp { background: rgba(120, 175, 255, .2); color: #9cc7ff; }
:root[data-theme="dark"] .slot.locked .rp, :root[data-theme="dark"] .slot.dangling .rp, :root[data-theme="dark"] .slot.trashed .rp { background: var(--button-bg); color: var(--text-secondary); }
:root[data-theme="dark"] .si.dangling, :root[data-theme="dark"] .slot.dangling .by.meta, :root[data-theme="dark"] .si.trashed, :root[data-theme="dark"] .slot.trashed .by.meta { color: #f0b45a; }
:root[data-theme="dark"] .ra { color: #8cc1ff; }
@media (max-width: 1000px) { .cols { grid-template-columns: 1fr; overflow-y: auto; } .fd { overflow-y: auto; } }
/* phone (src/viewport.js): the title gets the first line, members and 공유·작업실 the next; the tab row
   scrolls sideways instead of wrapping; file rows drop the date column */
@media (max-width: 760px) {
  .fd { padding: 0 12px 12px; }
  .head { flex-wrap: wrap; gap: 6px 10px; margin-bottom: 12px; }
  .back { width: 36px; height: 36px; }
  .head > .fic { width: 36px; height: 36px; border-radius: 11px; }
  .ttl { flex: 1 1 0; }
  h1 { font-size: 20px; }
  .head > .sp { flex-basis: 100%; height: 0; }
  .mem { margin-right: auto; }
  .hbtn { height: 36px; font-size: 13.5px; }
  .banner { flex-wrap: wrap; padding: 10px 12px; }
  .pcbar { padding: 8px 10px; }
  .pcbar .tb { flex: 1; }
  .banner > span:not(.sp) { flex: 1 1 220px; word-break: keep-all; }
  .banner.ghbar > span.ghic { flex: none; align-self: flex-start; }
  .ghbar .tt { flex-basis: calc(100% - 48px); }
  .pane, .vars { border-radius: 18px; }
  .ph { gap: 8px; padding: 0 10px; overflow-x: auto; scrollbar-width: none; }
  .ph::-webkit-scrollbar { display: none; }
  .ph .ref { display: none; }
  .up { max-width: 120px; }
  .fr { grid-template-columns: minmax(0, 1fr) auto; padding: 4px 6px; }
  .fr > :nth-child(2) { display: none; }
  /* a slot: two lines — its name with ↗ (no pill words), then 「참조 · where it points」 */
  .fr.slot { min-height: 54px; }
  .slot .rp { display: none; }
  .slot.ok .ra { display: inline-flex; }
  .slot .sm-meta { display: block; }
  .slot.dangling .sm-meta, .slot.trashed .sm-meta { color: #b06a0c; }
  :root[data-theme="dark"] .slot.dangling .sm-meta, :root[data-theme="dark"] .slot.trashed .sm-meta { color: #f0b45a; }
  .fr.reffile .fn.in { padding-left: 22px; }
  /* the menus come up from the bottom */
  .pop { left: 0 !important; right: 0; top: auto !important; bottom: 0; width: auto; border-radius: 20px 20px 0 0; padding: 10px 10px calc(14px + env(safe-area-inset-bottom)); animation: sheet-up .28s var(--spring) both; }
  .mveil { background: rgba(20, 24, 32, .28); }
  .mi { min-height: 48px; font-size: 15px; }
  .fn.in { padding-left: 14px; }
  .del { opacity: .6; }
  .hr { grid-template-columns: 64px minmax(0, 1fr); row-gap: 4px; padding: 10px 6px; }
  .hr .hm { word-break: keep-all; overflow-wrap: anywhere; }
  .hr .by { grid-column: 2; }
  .ist { flex-wrap: wrap; }
  .none, .exp, .drop { word-break: keep-all; overflow-wrap: anywhere; }
  .cat { overflow-wrap: anywhere; }
  dl.sk { grid-template-columns: 76px 1fr; }
  .vc { padding: 10px 6px 10px 4px; }
  .vf span { word-break: keep-all; }
  .vf .dark-btn { flex: none; white-space: nowrap; }
}
@keyframes sheet-up { from { transform: translateY(30px); opacity: 0; } to { transform: none; opacity: 1; } }
/* (phone: the audience switch keeps its own width; a band's name form takes its own line) */
@media (max-width: 760px) {
  .banner > span.aud { flex: none; }
  .typebar .tplname { flex: 1 1 100%; }
  .kgs { gap: 2px 10px; }
}
</style>
