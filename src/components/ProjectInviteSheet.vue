<script setup>
// 프로젝트에 사람 초대 · 이 프로젝트의 사람들 (server lib/projectMembers.js — spec openspec/specs/project-room 「프로젝트를 여럿이」). Opened from the
// faces and 「초대」 at the top of a project's room (ProjectMembers.vue) and from an answer's 공유 sheet (「이 프로젝트에 사람 초대」):
//   members  the owner and the people in it or invited (faded until they accept); the owner takes someone out (빼기 · 초대 취소), a member
//            leaves (나가기 — asked once more); 「사람 초대」
//   pick     the messenger's people picker (team/PeoplePicker.vue) — teammates not in the project yet, several at once
//   sent     「… 님께 초대를 보냈어요」 — each of them gets a card on Home and joins once they accept
// The one invited sees the room's earlier conversation and outputs too (said before inviting). An invitation a member sends gives no folder
// role — only the owner's does (said to a member here).
// Inviting is 함께 함 (the people work in this room with the same AI from now on) — not 인계 · 넘기기 (the work becomes someone else's) and
// not 답 공유 (one answer goes to a room): design docs/project-members/design.md.
import { ref, computed, onMounted, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import PersonAvatar from './PersonAvatar.vue'
import PeoplePicker from './team/PeoplePicker.vue'
import { useApp } from '../stores/app.js'
import { useTeam } from '../stores/team.js'

const app = useApp()
const team = useTeam()
const router = useRouter()
const threadId = computed(() => app.projectInvite?.threadId || null)
const step = ref(app.projectInvite?.step === 'pick' ? 'pick' : 'members')
const myId = computed(() => app.me?.user?.id || null)
const project = computed(() => app.projects.find((p) => p.id === threadId.value) || null)
const data = ref(null)
const people = ref(null)
const err = ref('')
const busy = ref('')
const sent = ref(null)
const asking = ref('')   // the row whose 나가기 · 빼기 waits for its second press
const sheet = ref(null)

const close = () => { app.projectInvite = null }
async function load() {
  try { data.value = await app.projectMembers(threadId.value) } catch (e) { err.value = e.message }
}
async function loadPeople() {
  people.value = null
  const d = await team.suggest('fast').catch(() => null)
  people.value = d ? [...d.frequent, ...d.rest] : []
}
onMounted(async () => {
  await load()
  if (step.value === 'pick') loadPeople()
  await nextTick()
  sheet.value?.focus?.()
})

const rows = computed(() => {
  const d = data.value
  if (!d?.owner) return []
  return [{ ...d.owner, state: 'owner' }, ...d.members.filter((m) => m.state === 'accepted'), ...d.members.filter((m) => m.state === 'invited')]
})
const mine = computed(() => !!data.value?.me?.mine)
const STATE = { owner: '주인', accepted: '함께해요', invited: '초대함 · 수락 전' }
const exclude = computed(() => [myId.value, ...rows.value.map((p) => p.id)].filter(Boolean))
const head = computed(() => (step.value === 'pick' ? '프로젝트에 사람 초대' : step.value === 'sent' ? '초대를 보냈어요' : '이 프로젝트의 사람들'))

function toPick() { step.value = 'pick'; err.value = ''; loadPeople() }
async function invite(ids) {
  if (busy.value) return
  busy.value = 'invite'; err.value = ''
  try {
    sent.value = await app.inviteToProject(threadId.value, ids)
    step.value = 'sent'
    load()
  } catch (e) { err.value = e.message } finally { busy.value = '' }
}
// who may take whom out: the owner anyone but themselves; a member only themselves (leaving)
const canOut = (p) => p.state !== 'owner' && (mine.value || p.id === myId.value)
const outLabel = (p) => (p.id === myId.value ? '나가기' : p.state === 'invited' ? '초대 취소' : '빼기')
async function out(p) {
  if (asking.value !== p.id) { asking.value = p.id; return }
  asking.value = ''
  busy.value = p.id; err.value = ''
  try {
    await app.removeProjectMember(threadId.value, p.id)
    if (p.id === myId.value) { close(); router.push('/projects'); return }
    await load()
  } catch (e) { err.value = e.message } finally { busy.value = '' }
}
const sentNames = computed(() => (sent.value?.invited || []).map((p) => p.name).filter(Boolean).join(', '))
const already = computed(() => (sent.value?.already || []).filter((p) => p.state === 'accepted').map((p) => p.name).join(', '))
const waiting = computed(() => (sent.value?.already || []).filter((p) => p.state === 'invited').map((p) => p.name).join(', '))
// (taken out by the owner: only the owner invites them again — server lib/projectMembers.js)
const removed = computed(() => (sent.value?.already || []).filter((p) => p.state === 'removed').map((p) => p.name).join(', '))
</script>

<template>
  <Teleport to="body">
    <div v-if="threadId" class="veil" data-test="project-invite-veil" @click.self="close">
      <div ref="sheet" class="sheet glass blur-in" role="dialog" aria-modal="true" aria-label="프로젝트의 사람들" tabindex="-1" data-test="project-invite-sheet" :data-step="step"
        @keydown.esc.stop.prevent="close">
        <header>
          <button v-if="step !== 'members'" class="x press" aria-label="뒤로" data-test="project-invite-back" @click="step = 'members'; err = ''"><Icon name="back" :size="17" /></button>
          <div class="hd">
            <h2>{{ head }}</h2>
            <p class="sub"><span v-if="project?.title" data-no-i18n>{{ project.title }}</span><template v-else>프로젝트</template></p>
          </div>
          <button class="x press" aria-label="닫기" data-test="project-invite-close" @click="close"><Icon name="close" :size="17" /></button>
        </header>

        <template v-if="step === 'members'">
          <p v-if="!data && !err" class="wait shimmer-text">불러오는 중…</p>
          <div v-else-if="data" class="list scroll">
            <div v-for="p in rows" :key="p.id" class="opt" :class="{ waiting: p.state === 'invited' }" data-test="project-member-row" :data-person="p.id" :data-state="p.state">
              <PersonAvatar :id="p.id" :name="p.name" size="sm" />
              <span class="nm"><b data-no-i18n>{{ p.name || p.email }}</b><small>{{ STATE[p.state] }}</small></span>
              <button v-if="canOut(p)" class="out press" :class="{ ask: asking === p.id }" :disabled="busy === p.id" data-test="project-member-out" @click="out(p)">
                {{ asking === p.id ? (p.id === myId ? '정말 나가기' : '정말 빼기') : outLabel(p) }}
              </button>
            </div>
          </div>
          <p class="says">초대한 사람은 수락하면 이 프로젝트의 대화를 함께 보고, 같은 AI 에게 일을 맡겨요. 원칙은 주인만 고쳐요.</p>
          <p class="says" data-test="project-invite-history">초대하면 이 프로젝트의 지난 대화 · 산출물도 함께 보여요.</p>
          <p v-if="data && !mine" class="says" data-test="project-invite-no-folder">내가 초대한 사람은 프로젝트 지식의 편집 권한은 받지 않아요 · 지식 권한은 주인이 초대할 때만 함께 가요.</p>
          <p v-if="err" class="err" data-test="project-invite-error">{{ err }}</p>
          <footer><button class="go press" data-test="project-invite-open-pick" @click="toPick"><Icon name="plus" :size="15" /> 사람 초대</button></footer>
        </template>

        <template v-else-if="step === 'pick'">
          <PeoplePicker class="pick" :people="people" :exclude="exclude" :busy="busy === 'invite'" title="프로젝트에 함께할 팀원 (여럿 고를 수 있어요)"
            confirm="초대하기" empty="초대할 수 있는 팀원이 없어요." @confirm="invite" @cancel="step = 'members'" />
          <p class="says" data-test="project-invite-history">초대하면 이 프로젝트의 지난 대화 · 산출물도 함께 보여요.</p>
          <p v-if="err" class="err" data-test="project-invite-error">{{ err }}</p>
        </template>

        <template v-else>
          <p v-if="sentNames" class="sent" data-test="project-invite-sent"><Icon name="check" :size="17" /><span>{{ sentNames }} 님께 초대를 보냈어요</span></p>
          <p v-if="already" class="says">{{ already }} 님은 이미 함께하고 있어요</p>
          <p v-if="waiting" class="says">{{ waiting }} 님은 초대를 받고 아직 수락 전이에요</p>
          <p v-if="removed" class="says" data-test="project-invite-removed">{{ removed }} 님은 프로젝트 주인만 다시 초대할 수 있어요</p>
          <p class="says">받는 사람의 홈에 초대 카드가 가요. 수락하면 이 프로젝트에 함께해요.</p>
          <footer><button class="go press" data-test="project-invite-done" @click="close">닫기</button></footer>
        </template>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.veil { position: fixed; inset: 0; z-index: 200; background: rgba(0, 0, 0, .28); display: grid; place-items: center; padding: 16px; }
.sheet { width: min(460px, 100%); min-width: 0; box-sizing: border-box; max-height: min(80vh, 640px); max-height: min(80dvh, 640px); border-radius: 26px; padding: 16px 16px 14px;
  display: flex; flex-direction: column; gap: 10px; background: var(--regular-solid-bg, var(--bubble-agent-bg)); box-shadow: var(--shadow-card); color: var(--text-primary); }
.sheet:focus { outline: none; }
header { display: flex; align-items: flex-start; gap: 8px; }
.hd { flex: 1; min-width: 0; }
h2 { margin: 2px 0 0; font-size: 17px; font-weight: 600; }
.sub { margin: 3px 0 0; font-size: 12.5px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.x { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: var(--field-bg); flex: none; color: var(--text-primary); }
.list { min-height: 60px; overflow: auto; display: flex; flex-direction: column; gap: 2px; }
.opt { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px; border-radius: 12px; box-sizing: border-box; }
.opt.waiting :deep(.pav) { opacity: .5; }
.nm { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.nm b { font-size: 14px; font-weight: 500; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nm small { font-size: 12px; color: var(--text-secondary); }
.out { flex: none; height: 30px; padding: 0 12px; border-radius: 15px; font-size: 13px; color: var(--text-primary); background: var(--field-bg); }
.out.ask { background: var(--color-error, #c62828); color: #fff; }
.pick { flex: 1; min-height: 240px; }
.says { margin: 0; font-size: 12.5px; color: var(--text-secondary); line-height: 1.45; }
.wait { font-size: 13px; color: var(--text-secondary); margin: 8px 4px; }
.err { margin: 0; color: var(--color-error, #c62828); font-size: 12.5px; overflow-wrap: anywhere; }
.sent { display: flex; align-items: center; gap: 6px; margin: 6px 2px; font-size: 14.5px; flex-wrap: wrap; }
.sent svg { color: var(--color-success); flex: none; }
footer { display: flex; justify-content: flex-end; gap: 8px; }
.go { display: inline-flex; align-items: center; gap: 4px; height: 40px; padding: 0 18px; border-radius: 20px; background: var(--text-primary); color: var(--ink-inverse, #fff); font-size: 14.5px; font-weight: 600; }
@media (max-width: 760px) {
  .veil { place-items: end stretch; padding: 0; }
  .sheet { width: 100%; max-height: 86vh; max-height: 86dvh; border-radius: 24px 24px 0 0; padding: 16px 16px calc(14px + env(safe-area-inset-bottom, 0px)); }
}
</style>
