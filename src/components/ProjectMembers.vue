<script setup>
// 프로젝트를 여럿이 (2026-12-04 녹화 — 「이 프로젝트는 나 혼자 소유하는게 아니라 여러 사람이 하는거지」 · 「이 자체가 하나의 단톡방이지」; spec
// openspec/specs/project-room 「프로젝트를 여럿이」, server lib/projectMembers.js): the people of a project, at the top of its room — their faces
// (the owner first, then who joined, then who is invited and has not answered: faded, 「초대함 · 수락 전」) and 「초대」. A phone shows three
// faces and +N. The faces open the people sheet (who is in, 빼기 · 나가기); 「초대」 opens the messenger's people picker (ProjectInviteSheet.vue).
// Once anyone else is in or invited, one short line under it says plainly what sharing the room means: what the AI brings into this room —
// whoever asked, from their own mail or drive too — everyone in it sees (spec 「방 사람 모두가 보는 것」; a person's own private file cards stay
// theirs: server lib/privateStore.js).
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import Icon from './Icon.vue'
import PersonAvatar from './PersonAvatar.vue'
import { useApp } from '../stores/app.js'

const props = defineProps({ thread: { type: Object, default: null } })
const app = useApp()
const data = ref(null)
const id = computed(() => (props.thread?.kind === 'project' ? props.thread.id : null))

async function load() {
  const at = id.value
  if (!at) { data.value = null; return }
  const r = await app.projectMembers(at).catch(() => null)
  if (id.value === at) data.value = r
}
watch(() => [id.value, app.membersTick[id.value] || 0], load, { immediate: true })

// a phone: three faces, then +N
const narrow = ref(false)
let mq = null
const onMq = () => { narrow.value = !!mq?.matches }
onMounted(() => { mq = window.matchMedia?.('(max-width: 760px)') || null; onMq(); mq?.addEventListener?.('change', onMq) })
onBeforeUnmount(() => mq?.removeEventListener?.('change', onMq))

const people = computed(() => {
  const d = data.value
  if (!d?.owner) return []
  return [{ ...d.owner, state: 'owner' }, ...d.members.filter((m) => m.state === 'accepted'), ...d.members.filter((m) => m.state === 'invited')]
})
const max = computed(() => (narrow.value ? 3 : 5))
const shown = computed(() => people.value.slice(0, max.value))
const more = computed(() => Math.max(0, people.value.length - shown.value.length))
const open = (step) => { if (id.value) app.projectInvite = { threadId: id.value, step } }
// (someone besides the owner: in, or invited)
const shared = computed(() => people.value.length > 1)
</script>

<template>
  <div v-if="id && data" class="pmw">
  <div class="pm" data-test="project-members" :data-count="people.length">
    <button class="faces press" :aria-label="`이 프로젝트의 사람들 ${people.length}명`" data-test="project-members-faces" @click="open('members')">
      <span v-for="p in shown" :key="p.id" class="f" :class="{ waiting: p.state === 'invited' }" :data-state="p.state" data-test="project-member-face"
        :data-person="p.id" :title="p.state === 'invited' ? '초대함 · 수락 전' : p.name">
        <PersonAvatar :id="p.id" :name="p.name" size="xs" />
      </span>
      <span v-if="more" class="more" data-test="project-members-more">+{{ more }}</span>
    </button>
    <button class="inv press" data-test="project-invite-btn" @click="open('pick')"><Icon name="plus" :size="14" /><span>초대</span></button>
  </div>
  <p v-if="shared" class="shared" data-test="project-members-shared">누가 맡겼든 AI가 이 방에 가져온 내용은, 각자의 메일 · 드라이브 · 브라우저 작업에서 가져온 것도 방 사람 모두가 봐요.</p>
  </div>
</template>

<style scoped>
/* one small pill at the right, above the room's bars: it scrolls away with the room's top (with the line under it) */
.pmw { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; margin: 0 0 10px; min-width: 0; max-width: 100%; }
.pm { display: flex; align-items: center; gap: 2px; width: fit-content; max-width: 100%; margin: 0 0 0 auto; padding: 3px; border-radius: 18px;
  background: var(--composer-bg); -webkit-backdrop-filter: blur(30px); backdrop-filter: blur(30px); box-shadow: 0 2px 10px rgba(0, 0, 0, .06); }
.faces { display: inline-flex; align-items: center; height: 28px; padding: 0 6px 0 4px; border-radius: 14px; color: var(--text-primary); }
.f { display: inline-flex; margin-left: -6px; border-radius: 50%; box-shadow: 0 0 0 2px var(--regular-solid-bg, #fff); }
.f:first-child { margin-left: 0; }
/* invited, not accepted yet */
.f.waiting { opacity: .45; }
.more { margin-left: 4px; font-size: 12px; font-weight: 600; color: var(--text-secondary); }
.inv { display: inline-flex; align-items: center; gap: 4px; height: 28px; padding: 0 11px 0 8px; border-radius: 14px; font-size: 13px; font-weight: 500;
  color: var(--text-primary); background: rgba(127, 127, 127, .14); }
@media (hover: hover) { .faces:hover, .inv:hover { background: rgba(127, 127, 127, .22); } }
/* what sharing the room means: small, at the right under the pill, wrapping on a phone */
.shared { max-width: min(440px, 100%); margin: 0; padding: 0 6px; font-size: 12px; line-height: 1.45; text-align: right; color: var(--text-secondary); overflow-wrap: anywhere; word-break: keep-all; }
</style>
