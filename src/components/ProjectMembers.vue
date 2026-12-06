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
import { ref, computed, watch } from 'vue'
import Icon from './Icon.vue'
import PersonAvatar from './PersonAvatar.vue'
import { useApp } from '../stores/app.js'
import { useTeam } from '../stores/team.js'

const props = defineProps({ thread: { type: Object, default: null }, place: { type: String, default: 'list' } })
// room: 「대화방」 was pressed — the pile closes its box (the messenger comes up)
const emit = defineEmits(['room'])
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
// five faces, then +N (the box is as wide on a phone as on a computer)
const MAX = 5
const shown = computed(() => people.value.slice(0, MAX))
const more = computed(() => Math.max(0, people.value.length - shown.value.length))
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
    <button class="faces press" :aria-label="`이 프로젝트의 사람들 ${people.length}명 — 누르면 사람 목록이 나와요`" data-test="project-members-faces" @click="open('members')">
      <span class="fs">
        <span v-for="p in shown" :key="p.id" class="f" :class="{ waiting: p.state === 'invited' }" :data-state="p.state" data-test="project-member-face"
          :data-person="p.id" :title="p.state === 'invited' ? '초대함 · 수락 전' : p.name">
          <PersonAvatar :id="p.id" :name="p.name" size="xs" />
        </span>
        <span v-if="more" class="more" data-test="project-members-more">+{{ more }}</span>
      </span>
      <span class="who"><span data-no-i18n>{{ inRoom.map((p) => p.name).filter(Boolean).join(' · ') }}</span><template v-if="waiting"> · 수락 전 {{ waiting }}</template></span>
      <Icon name="chevron" :size="13" class="go" />
    </button>
    <p v-if="shared" class="shared" data-test="project-members-shared">누가 맡겼든 AI가 이 방에 가져온 내용은, 각자의 메일 · 드라이브 · 브라우저 작업에서 가져온 것도 방 사람 모두가 봐요.</p>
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
.faces { display: flex; align-items: center; gap: 8px; min-width: 0; width: 100%; padding: 7px 8px; border-radius: 14px; text-align: left; color: var(--text-primary);
  background: var(--field-bg, rgba(127, 127, 127, .1)); }
.fs { flex: none; display: inline-flex; align-items: center; padding-left: 2px; }
.f { display: inline-flex; margin-left: -6px; border-radius: 50%; box-shadow: 0 0 0 2px var(--regular-solid-bg, #fff); }
.f:first-child { margin-left: 0; }
/* invited, not accepted yet */
.f.waiting { opacity: .45; }
.more { margin-left: 4px; font-size: 12px; font-weight: 600; color: var(--text-secondary); }
.who { flex: 1; min-width: 0; font-size: 12.5px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.go { flex: none; color: var(--text-tertiary); }
@media (hover: hover) { .faces:hover, .pb:hover { background: rgba(127, 127, 127, .22); } }
/* what sharing the room means: small, under the people, wrapping */
.shared { margin: 0; padding: 0 6px; font-size: 12px; line-height: 1.45; color: var(--text-secondary); overflow-wrap: anywhere; word-break: keep-all; }
</style>
