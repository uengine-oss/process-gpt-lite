<script setup>
// 프로젝트를 여럿이 (2026-12-04 녹화 — 「이 프로젝트는 나 혼자 소유하는게 아니라 여러 사람이 하는거지」 · 「이 자체가 하나의 단톡방이지」; spec
// openspec/specs/project-room 「프로젝트를 여럿이」, server lib/projectMembers.js): the people of a project — their faces (the owner first, then
// who joined, then who is invited and has not answered: faded, 「초대함 · 수락 전」), 「초대」, and 「대화방」 (the messenger's 「프로젝트 대화방」 —
// server lib/projectRoom.js) once someone besides the owner is in. The faces open the people sheet (who is in, 빼기 · 나가기); 「초대」 opens the
// messenger's people picker (ProjectInviteSheet.vue).
// Where it is (2026-12-05 — 장진영: 「참여자 목록은 산출물.원칙 아이콘 내에 같이 보이는게 좋겠고」): with the project's principles, in the same
// box — the right column's list (ArtifactList.vue, place 'list') or the pile by the composer opened (ArtifactStack.vue, place 'pile') — not a row
// over the room any more. Once anyone else is in or invited, one short line under it says plainly what sharing the room means: what the AI
// brings into this room — whoever asked, from their own mail or drive too — everyone in it sees (spec 「방 사람 모두가 보는 것」; a person's
// own private file cards stay theirs: server lib/privateStore.js).
// One row a person (2026-12-07 09:09 녹화 — 「사람이 이렇게 목록에 좀 있어야겠지 … 내가 끌어다가 쭉 당기면 … 사람과 폴더 이렇게 줘서」; spec
// chat-artifacts 「사람을 끌어다 놓아 폴더와 함께 맡긴다」): face · name · where they are (주인 · 참여 · 수락 전), the first MAX and 「N명 더 보기」.
// A row pressed opens the people sheet, as the faces did. On a computer a row (not mine) is dragged onto the chat composer — their @ chip
// (src/fileDrag.js person); held on a phone (right-clicked · Shift+F10 on a computer) it opens its menu — 「언급하기」 puts the same chip there
// (PersonMenu.vue).
import { ref, computed, watch, markRaw } from 'vue'
import Icon from './Icon.vue'
import PersonAvatar from './PersonAvatar.vue'
import PersonMenu from './PersonMenu.vue'
import { hold as vHold } from './holdMenu.js'
import { closeHint, touchOnly } from '../holdHint.js'
import { startPersonDrag } from '../fileDrag.js'
import { useApp } from '../stores/app.js'
import { useTeam } from '../stores/team.js'

const props = defineProps({ thread: { type: Object, default: null }, place: { type: String, default: 'list' } })
// room: 「대화방」 was pressed — the pile closes its box (the messenger comes up) · mention: 「언급하기」 — the pile puts its box away too (the
// composer is under it)
const emit = defineEmits(['room', 'mention'])
const app = useApp()
const team = useTeam()
const data = ref(null)
const id = computed(() => (props.thread?.kind === 'project' ? props.thread.id : null))

async function load() {
  const at = id.value
  if (!at) { data.value = null; return }
  const r = await app.projectMembers(at).catch(() => null)
  if (id.value === at) data.value = r
}
watch(() => [id.value, app.membersTick[id.value] || 0], load, { immediate: true })

const people = computed(() => {
  const d = data.value
  if (!d?.owner) return []
  return [{ ...d.owner, state: 'owner' }, ...d.members.filter((m) => m.state === 'accepted'), ...d.members.filter((m) => m.state === 'invited')]
})
// five rows, then 「N명 더 보기」 (opened: all of them, and 「접기」) — five fit the pile's box on a phone with the principles and the files
// still in sight (design 「사람 목록」)
const MAX = 5
const all = ref(false)
watch(id, () => { all.value = false })
const shown = computed(() => (all.value ? people.value : people.value.slice(0, MAX)))
const more = computed(() => Math.max(0, people.value.length - MAX))
const me = computed(() => String(app.me?.user?.id || ''))
const STATE = { owner: '주인', accepted: '참여', invited: '수락 전' }
const touch = touchOnly()
// someone else's row: dragged (a computer) or held (its menu) — mine opens the people sheet only
const other = (p) => String(p.id) !== me.value
const drag = (e, p) => startPersonDrag(e, { src: 'person', id: p.id, name: p.name || p.email || '', thread: id.value })
const menu = ref(null)
const focusBack = () => { const a = document.activeElement; return a && a !== document.body ? a : null }
const onHold = (p) => (other(p) ? (el, how) => { closeHint(); const from = how?.touch ? null : focusBack(); menu.value = { person: p, from: from ? markRaw(from) : null } } : null)
function mention() {
  const p = menu.value?.person
  menu.value = null
  if (!p || !id.value) return
  emit('mention')
  app.mentionPerson = { id: String(p.id), name: p.name || p.email || '', thread: id.value }
}
const inRoom = computed(() => people.value.filter((p) => p.state !== 'invited'))
const waiting = computed(() => people.value.length - inRoom.value.length)
const open = (step) => { if (id.value) app.projectInvite = { threadId: id.value, step } }
// (someone besides the owner: in, or invited)
const shared = computed(() => people.value.length > 1)
// the project's group room (the messenger's 「프로젝트 대화방」): once someone besides the owner has joined
const talk = () => { if (!id.value) return; emit('room'); team.openProjectRoom(id.value) }
</script>

<template>
  <section v-if="id && data" class="pmg" :class="`at-${place}`" data-test="project-members" :data-count="people.length" :data-place="place" aria-label="이 프로젝트의 사람들">
    <div class="ph">
      <span class="pt">사람</span><small class="pn" data-test="project-members-count">{{ people.length }}</small>
      <span class="sp" />
      <button v-if="inRoom.length > 1" class="pb press" data-test="project-room-open" title="메시지의 「프로젝트 대화방」 — 이 프로젝트 사람들의 단체 대화방" @click="talk"><Icon name="chat" :size="14" /><span>대화방</span></button>
      <button class="pb press" data-test="project-invite-btn" @click="open('pick')"><Icon name="plus" :size="14" /><span>초대</span></button>
    </div>
    <!-- one row a person: pressed — the people sheet; dragged onto the composer (a computer) — their @ chip; held (a phone) — 「언급하기」 -->
    <div class="rows" role="list" :aria-label="`이 프로젝트의 사람들 ${people.length}명 — 누르면 사람 목록이 나와요`" data-test="project-members-faces">
      <div v-for="p in shown" :key="p.id" class="prow" role="listitem" :draggable="!touch && other(p)" data-test="project-member-face" :data-state="p.state" :data-person="p.id"
        :data-me="other(p) ? null : 'yes'" :title="p.state === 'invited' ? '초대함 · 수락 전' : p.name" @dragstart="drag($event, p)">
        <button v-hold="onHold(p)" data-hold-tap class="pr press" aria-keyshortcuts="Shift+F10" data-test="project-member-row-btn" @click="open('members')">
          <PersonAvatar :id="p.id" :name="p.name" size="xs" />
          <span class="nm" data-no-i18n>{{ p.name || p.email }}</span>
          <small v-if="!other(p)" class="me">나</small>
          <small class="st" data-test="project-member-state">{{ STATE[p.state] || '' }}</small>
        </button>
      </div>
    </div>
    <button v-if="more" class="morebtn press" :data-test="all ? 'project-members-less' : 'project-members-more'" @click="all = !all">
      {{ all ? '접기' : `${more}명 더 보기` }}
    </button>
    <p v-if="people.length > 1" class="tip" data-test="project-members-tip">{{ touch ? '길게 누르면 @언급해요 · 폴더와 함께 보내면 그 폴더를 맡겨요' : '입력창으로 끌어다 놓으면 @언급 · 폴더와 함께 보내면 그 폴더를 맡겨요' }}</p>
    <p v-if="shared" class="shared" data-test="project-members-shared">누가 맡겼든 AI가 이 방에 가져온 내용은, 각자의 메일 · 드라이브 · 브라우저 작업에서 가져온 것도 방 사람 모두가 봐요.</p>
    <PersonMenu v-if="menu" :person="menu.person" :from="menu.from" @close="menu = null" @mention="mention" @people="menu = null; open('members')" />
  </section>
</template>

<style scoped>
/* a group of its own between the principles and the files (the list's and the pile's box) */
.pmg { flex: none; display: flex; flex-direction: column; gap: 6px; min-width: 0; margin: 10px 2px 2px; padding-top: 10px; border-top: 1px solid var(--hairline, rgba(127, 127, 127, .2)); }
.at-pile { margin: 2px 0 8px; }
.pmg:first-child { margin-top: 0; padding-top: 0; border-top: 0; }
.ph { display: flex; align-items: center; gap: 6px; min-width: 0; padding: 0 4px; }
.pt { font-size: 14px; font-weight: 600; color: var(--text-primary); }
.at-list .pt { font-size: 15px; }
.pn { font-size: 12.5px; color: var(--text-tertiary); }
.sp { flex: 1; }
.pb { flex: none; display: inline-flex; align-items: center; gap: 3px; height: 28px; padding: 0 10px 0 8px; border-radius: 14px; font-size: 12.5px; font-weight: 500;
  color: var(--text-primary); background: rgba(127, 127, 127, .14); }
.rows { display: flex; flex-direction: column; gap: 1px; min-width: 0; padding: 3px; border-radius: 14px; background: var(--field-bg, rgba(127, 127, 127, .1)); }
.prow { min-width: 0; border-radius: 11px; }
.prow[draggable="true"] { cursor: grab; }
.pr { display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0; height: 32px; padding: 0 8px 0 5px; border-radius: 11px; text-align: left; color: var(--text-primary); }
.nm { min-width: 0; font-size: 13px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.me { flex: none; font-size: 11px; padding: 0 6px; border-radius: 7px; color: var(--text-secondary); background: rgba(127, 127, 127, .16); }
.st { flex: none; margin-left: auto; font-size: 11.5px; color: var(--text-tertiary); }
/* invited, not accepted yet */
.prow[data-state="invited"] { opacity: .55; }
.morebtn { align-self: flex-start; height: 26px; padding: 0 10px; border-radius: 13px; font-size: 12px; font-weight: 500; color: var(--text-secondary); background: rgba(127, 127, 127, .12); }
.tip { margin: 0; padding: 0 6px; font-size: 11.5px; line-height: 1.4; color: var(--text-tertiary); word-break: keep-all; overflow-wrap: anywhere; }
@media (hover: hover) { .pr:hover, .pb:hover, .morebtn:hover { background: rgba(127, 127, 127, .22); } }
/* what sharing the room means: small, under the people, wrapping */
.shared { margin: 0; padding: 0 6px; font-size: 12px; line-height: 1.45; color: var(--text-secondary); overflow-wrap: anywhere; word-break: keep-all; }
</style>
