<script setup>
// A person's menu in a project's 「사람」 (ProjectMembers.vue): held on a phone, right-clicked · Shift+F10 on a computer — the same look as a
// folder's (FolderMenu.vue). 2026-12-07 09:09 녹화: 「사람이 이렇게 목록에 좀 있어야겠지 … 끌어다가 쭉 당기면」 — a computer drags the row onto the
// chat composer; a phone has no drag, so 「언급하기」 puts the same @ chip there (spec chat-artifacts 「사람을 끌어다 놓아 폴더와 함께 맡긴다」).
//   언급하기     their @ chip in this room's composer (Composer.vue — app.mentionPerson); with a folder (or a file) the message hands it
//   사람 목록    the people sheet (who is in, 빼기 · 나가기 — ProjectInviteSheet.vue)
import { ref, onMounted, nextTick } from 'vue'
import Icon from './Icon.vue'
import PersonAvatar from './PersonAvatar.vue'
import { menuKeys } from '../menuKeys.js'

// person: {id, name, state} · from: where the focus goes back to (the row — none after a long press)
const props = defineProps({ person: Object, from: { type: Object, default: null } })
const emit = defineEmits(['close', 'mention', 'people'])
const sheet = ref(null)
function close(back = false) {
  emit('close')
  if (back && props.from?.isConnected) props.from.focus?.({ preventScroll: true })
}
onMounted(async () => { await nextTick(); (sheet.value?.querySelector('[role="menuitem"]') || sheet.value)?.focus?.() })
</script>

<template>
  <Teleport to="body">
    <div class="veil" data-test="person-menu-veil" @click.self="close(true)">
      <div ref="sheet" class="sheet glass blur-in" role="dialog" aria-modal="true" aria-label="사람 메뉴" tabindex="-1" data-test="person-menu" :data-person="person.id"
        @keydown.esc.stop.prevent="close(true)">
        <header>
          <PersonAvatar :id="person.id" :name="person.name" size="sm" />
          <div class="hd">
            <h2 data-no-i18n>{{ person.name }}</h2>
            <p class="sub">{{ person.state === 'invited' ? '초대함 · 수락 전' : person.state === 'owner' ? '이 프로젝트의 주인' : '이 프로젝트의 참여자' }}</p>
          </div>
          <button class="x press" aria-label="닫기" data-test="person-menu-close" @click="close(true)"><Icon name="close" :size="17" /></button>
        </header>
        <div class="menu" role="menu" @keydown="menuKeys">
          <button class="mi press" role="menuitem" data-test="person-menu-mention" @click="emit('mention')">
            <span class="ic"><Icon name="at" :size="18" /></span>
            <span class="mt"><b>언급하기</b><small>입력창에 @<span data-no-i18n>{{ person.name }}</span>을 넣어요 · 폴더나 파일과 함께 보내면 그 폴더를 맡겨요</small></span>
          </button>
          <button class="mi press" role="menuitem" data-test="person-menu-people" @click="emit('people')">
            <span class="ic"><Icon name="team" :size="18" /></span><span class="mt"><b>사람 목록</b><small>함께하는 사람과 초대한 사람을 봐요</small></span><Icon name="chevron" :size="14" />
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* (a folder's menu's look — FolderMenu.vue: a dialog on a computer, a sheet from the bottom on a phone) */
.veil { position: fixed; inset: 0; z-index: 200; background: rgba(0, 0, 0, .28); display: grid; place-items: center; padding: 16px; }
.sheet { width: min(400px, 100%); min-width: 0; box-sizing: border-box; border-radius: 26px; padding: 16px 16px 14px; display: flex; flex-direction: column; gap: 8px;
  background: var(--regular-solid-bg, var(--bubble-agent-bg)); box-shadow: var(--shadow-card); color: var(--text-primary); }
.sheet:focus { outline: none; }
header { display: flex; align-items: center; gap: 10px; }
.hd { flex: 1; min-width: 0; }
h2 { margin: 0; font-size: 17px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sub { margin: 2px 0 0; font-size: 12.5px; color: var(--text-secondary); }
.x { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: var(--field-bg); flex: none; color: var(--text-primary); }
.menu { display: flex; flex-direction: column; gap: 2px; }
.mi { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 7px 10px; border-radius: 16px; text-align: left; color: var(--text-primary); }
.mi:hover { background: var(--cell-bg, rgba(127, 127, 127, .1)); }
.ic { width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; flex: none; background: var(--field-bg); }
.mt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.mt b { font-size: 14.5px; font-weight: 600; }
.mt small { font-size: 12px; color: var(--text-secondary); line-height: 1.35; overflow-wrap: anywhere; }
@media (max-width: 760px) {
  .veil { place-items: end stretch; padding: 0; }
  .sheet { width: 100%; border-radius: 24px 24px 0 0; padding: 16px 16px calc(14px + env(safe-area-inset-bottom, 0px)); }
}
</style>
