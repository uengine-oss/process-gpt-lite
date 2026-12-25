<script setup>
import { computed } from 'vue'
import Icon from './Icon.vue'
import TaskCard from './TaskCard.vue'
import VaultCard from './VaultCard.vue'
import { useApp } from '../stores/app.js'
import { inlineCard } from '../inlineAnswer.js'

const app = useApp()
const all = computed(() => Object.values(app.messages).flat())
const msg = computed(() => all.value.find((m) => m.id === app.handoff))
// a pick-one question answered on the task card itself (src/inlineAnswer.js): the card says why, with its buttons — not again under it
const inline = computed(() => (msg.value ? inlineCard(app.messages[msg.value.thread_id] || [], msg.value) : null))
// a pending credential request for this task is surfaced right here
const vaultReq = computed(() => all.value.find((m) => m.kind === 'vault' && m.content.taskId === app.handoff && m.content.state === 'pending'))
</script>

<template>
  <div v-if="msg" class="handoff" :class="{ withVault: vaultReq }" @keydown.esc="app.handoff = null">
    <button class="x press" aria-label="닫기" @click="app.handoff = null"><Icon name="close" :size="20" /></button>
    <div class="wrap">
      <TaskCard :msg="msg" full />
      <p v-if="msg.content.reason && !inline" class="reason">{{ msg.content.reason }}</p>
    </div>
    <Transition name="fade"><div v-if="vaultReq" class="vault"><VaultCard :msg="vaultReq" /></div></Transition>
  </div>
</template>

<style scoped>
/* (no backdrop-filter: the live view under it changes about three times a second — a window-sized blur redone on every picture is what flickered, change browser-late-menu-flicker) */
/* (scrolls when the card is taller than the window: a file question answered under the screen — its list, 확인 · 취소 — must stay in reach
   on a laptop's 720 · 800 px height, change browser-current-output-picker) */
.handoff { position: absolute; inset: 0; z-index: 50; background: rgba(5 7 13 / .9); display: grid; place-items: center; overflow-y: auto; animation: fade-in .35s both; }
.wrap { animation: pop-in .45s var(--spring) both; }
/* (fixed: it stays in sight while the view scrolls) */
.x { position: fixed; z-index: 1; top: 16px; left: 16px; width: 48px; height: 48px; border-radius: 9999px; display: grid; place-items: center; background: rgba(255 255 255 / .92); color: #1d1d1f; }
.reason { text-align: center; color: rgba(245 245 247 / .7); font-size: 15px; line-height: 1.5; margin: 14px auto 0; padding: 0 16px; max-width: 640px; word-break: keep-all; }
.vault { position: absolute; right: 32px; bottom: 32px; width: 360px; animation: pop-in .45s var(--spring) both; }
/* a phone: the vault's card (save the login, fix a password, a code) goes under the screen and its reason, in the
   same scroll — at 390 it stood over the reason, partly off the screen */
@media (max-width: 760px) {
  .handoff.withVault { place-items: start center; align-content: start; overflow-y: auto; padding: 72px 0 24px; }
  .handoff.withVault .vault { position: static; width: calc(100vw - 32px); max-width: 360px; margin: 16px 0 0; justify-self: center; }
}
</style>
