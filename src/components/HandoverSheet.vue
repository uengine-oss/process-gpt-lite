<script setup>
// 「이 폴더 맡기기」 (2026-12-07 휴대폰 녹화 — 「그 폴더 자체를 내가 이렇게 위임을 할 수 있어야겠지 이렇게 팀원에게」; spec openspec/changes/
// project-folder-view-handover specs/project-room 「하위 폴더를 맡긴다」, server lib/projectHandovers.js offer): someone of the project (its owner
// and the people in it, not me) and one line of what is asked. Sent, the room gets the handover's card (받기 · 거절 for the one it went to) and
// they a notice; once they take it, a sub-room of just that folder opens for them. One press of 「맡기기」 is one handover (its key).
// Opened from the chat composer (a folder dragged there and someone chipped by @ — Composer.vue, src/folderView.js folderSend: 2026-12-07 08:36
// 녹화) it comes filled in: that person picked (when they are someone of the project — else a line says so and nobody is picked), the words as
// what is asked. Still one press of 맡기기 — then the composer lets go of its words and chips (ask.sent). From a file of the project chipped
// with a person (2026-12-07 09:09 녹화 — 「사람과 폴더 이렇게 줘서」): the folder it is in, and a line naming the file (ask.file). Someone invited
// who has not accepted yet is not someone of the project: a line says they can be handed it once they accept, and nobody is picked
// (design 「수락 전인 사람」).
import { ref, computed, onMounted, nextTick } from 'vue'
import Icon from './Icon.vue'
import PersonAvatar from './PersonAvatar.vue'
import { useApp } from '../stores/app.js'
import { newKey } from '../projectForks.js'

const app = useApp()
const ask = app.handoverSheet
const threadId = ask?.threadId || null
const path = ask?.path || ''
const me = computed(() => String(app.me?.user?.id || ''))
const people = ref(null)
const to = ref(null)
const note = ref(String(ask?.note || '').slice(0, 200))
// (from the composer: the person chipped by @ — not someone of the project, they cannot be picked)
const wanted = ask?.to ? String(ask.to) : null
const missed = ref('')
const why = ref('outside')
// (from a file chipped in the composer: its name — the folder handed is the one it is in)
const file = String(ask?.file || '')
const busy = ref(false)
const err = ref('')
// (the same press, sent again after a failure of the line: the same key — the server gives back the one it made)
const key = newKey()
const sheet = ref(null)
const close = () => { app.handoverSheet = null }
onMounted(async () => {
  await nextTick(); sheet.value?.focus?.()
  const d = await app.projectMembers(threadId).catch(() => null)
  // the project's owner and the people in it (an invitation not yet taken: not yet someone of the project) — not me
  const all = d?.owner ? [{ ...d.owner, owner: true }, ...(d.members || []).filter((m) => m.state === 'accepted')] : []
  people.value = all.filter((p) => String(p.id) !== me.value)
  if (wanted && people.value.some((p) => String(p.id) === wanted)) to.value = wanted
  else if (wanted && (d?.members || []).some((m) => m.state === 'invited' && String(m.id) === wanted)) {
    missed.value = `${ask?.toName || '고른 사람'}님은 아직 초대를 수락하지 않았어요. 수락하면 맡길 수 있어요.`
    why.value = 'invited'
  } else if (wanted) missed.value = `${ask?.toName || '고른 사람'}님은 이 프로젝트의 참여자가 아니에요. 먼저 초대하거나 아래에서 골라 주세요.`
  else if (people.value.length === 1) to.value = String(people.value[0].id)
})
async function send() {
  if (busy.value || !threadId || !to.value) return
  busy.value = true; err.value = ''
  try {
    await app.offerHandover(threadId, { path, to: to.value, note: note.value.trim(), key })
    ask?.sent?.()
    close()
  } catch (e) { err.value = e.message || '맡기지 못했어요. 다시 눌러 주세요.' } finally { busy.value = false }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="threadId" class="veil" data-test="handover-veil" @click.self="close">
      <div ref="sheet" class="sheet glass blur-in" role="dialog" aria-modal="true" aria-label="이 폴더 맡기기" tabindex="-1" data-test="handover-sheet" :data-path="path" @keydown.esc.stop.prevent="close">
        <header>
          <span class="ic"><Icon name="hand" :size="18" /></span>
          <div class="hd">
            <h2>이 폴더 맡기기</h2>
            <p class="sub"><Icon name="folder" :size="13" /> <span data-no-i18n>{{ path }}/</span></p>
            <p v-if="file" class="sub from" data-test="handover-from-file">끌어 온 「<span data-no-i18n>{{ file }}</span>」가 든 폴더예요</p>
          </div>
          <button class="x press" aria-label="닫기" data-test="handover-close" @click="close"><Icon name="close" :size="17" /></button>
        </header>
        <ul class="says">
          <li>받은 사람에게 하위 방이 열려요 · 그 방의 AI는 프로젝트 전체를 참고로 읽고 이 폴더만 고쳐요.</li>
          <li>돌려받을 때 이 폴더 밖이 바뀌어 있으면 병합되지 않아요.</li>
        </ul>
        <div class="pick" role="radiogroup" aria-label="맡을 사람" data-test="handover-people">
          <small>맡을 사람</small>
          <p v-if="!people" class="wait shimmer-text" role="status">참여자를 불러오는 중…</p>
          <p v-if="missed" class="none" role="status" data-test="handover-missed" :data-why="why">{{ missed }}</p>
          <p v-if="people && !people.length" class="none" role="status" data-test="handover-nobody">맡길 사람이 없어요. 먼저 이 프로젝트에 사람을 초대해 주세요.</p>
          <button v-for="p in people || []" :key="p.id" class="who press" role="radio" :aria-checked="to === String(p.id)" :class="{ on: to === String(p.id) }"
            data-test="handover-person" :data-user="p.id" @click="to = String(p.id)">
            <PersonAvatar :id="p.id" :name="p.name" size="sm" />
            <span class="nm" data-no-i18n>{{ p.name || p.email }}</span>
            <small v-if="p.owner" class="tag">주인</small>
            <Icon v-if="to === String(p.id)" name="check" :size="15" class="ck" />
          </button>
        </div>
        <label class="name">
          <small>부탁 한 줄</small>
          <input v-model="note" maxlength="200" placeholder="예: 이 폴더의 견적 근거를 이번 주 안에 채워 주세요" data-test="handover-note" @keydown.enter.prevent="send" />
        </label>
        <p v-if="err" class="err" role="alert" data-test="handover-error">{{ err }}</p>
        <footer>
          <button class="no press" data-test="handover-cancel" @click="close">취소</button>
          <button class="go press" :disabled="busy || !to" data-test="handover-send" @click="send"><Icon name="hand" :size="15" /> {{ busy ? '맡기는 중…' : '맡기기' }}</button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* (the fork sheet's look — ForkSheet.vue) */
.veil { position: fixed; inset: 0; z-index: 200; background: rgba(0, 0, 0, .28); display: grid; place-items: center; padding: 16px; }
.sheet { width: min(440px, 100%); min-width: 0; box-sizing: border-box; max-height: min(84vh, 640px); max-height: min(84dvh, 640px); overflow: auto; border-radius: 26px; padding: 16px 16px 14px;
  display: flex; flex-direction: column; gap: 12px; background: var(--regular-solid-bg, var(--bubble-agent-bg)); box-shadow: var(--shadow-card); color: var(--text-primary); }
.sheet:focus { outline: none; }
header { display: flex; align-items: flex-start; gap: 10px; }
.ic { width: 34px; height: 34px; border-radius: 17px; display: grid; place-items: center; background: var(--field-bg); flex: none; }
.hd { flex: 1; min-width: 0; }
h2 { margin: 2px 0 0; font-size: 17px; font-weight: 600; }
.sub { margin: 3px 0 0; display: flex; align-items: center; gap: 4px; font-size: 12.5px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.x { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: var(--field-bg); flex: none; color: var(--text-primary); }
.says { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--text-secondary); line-height: 1.45; }
.pick { display: flex; flex-direction: column; gap: 4px; }
.pick > small, .name small { font-size: 12px; color: var(--text-secondary); }
.who { display: flex; align-items: center; gap: 10px; width: 100%; min-height: 46px; padding: 6px 10px; border-radius: 14px; text-align: left; color: var(--text-primary); background: transparent; border: 1px solid transparent; }
.who:hover { background: var(--cell-bg, rgba(127, 127, 127, .1)); }
.who.on { background: var(--field-bg); border-color: var(--hairline, rgba(127, 127, 127, .3)); }
.nm { flex: 1; min-width: 0; font-size: 14.5px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tag { flex: none; font-size: 11px; padding: 2px 7px; border-radius: 8px; background: rgba(127, 127, 127, .16); color: var(--text-secondary); }
.ck { flex: none; color: var(--color-success); }
.wait, .none { margin: 6px 4px; font-size: 13px; color: var(--text-secondary); }
.name { display: flex; flex-direction: column; gap: 5px; }
.name input { height: 40px; padding: 0 12px; border-radius: 12px; border: 0; background: var(--field-bg); color: var(--text-primary); font-size: 14.5px; }
.err { margin: 0; color: var(--color-error, #c62828); font-size: 12.5px; overflow-wrap: anywhere; }
footer { display: flex; justify-content: flex-end; gap: 8px; }
.no { height: 40px; padding: 0 16px; border-radius: 20px; background: var(--field-bg); color: var(--text-primary); font-size: 14.5px; }
.go { display: inline-flex; align-items: center; gap: 6px; height: 40px; padding: 0 18px; border-radius: 20px; background: var(--text-primary); color: var(--ink-inverse, #fff); font-size: 14.5px; font-weight: 600; }
.go:disabled { opacity: .5; }
@media (max-width: 760px) {
  .veil { place-items: end stretch; padding: 0; }
  .sheet { width: 100%; max-height: 90vh; max-height: 90dvh; border-radius: 24px 24px 0 0; padding: 16px 16px calc(14px + env(safe-area-inset-bottom, 0px)); }
}
</style>
