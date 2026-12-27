<script setup>
// What a filled part was read from: where, the very words, and the way there — a message or a file's card in the room, or the mail
import { useGoals } from './ctx.js'
import { sourceText } from '../../goals.js'

defineProps({ ev: { type: Object, default: null } })
const { en, canGo, go } = useGoals()
</script>

<template>
  <p v-if="ev?.text" class="quote sl" data-test="goals-source" :data-kind="ev.kind"><span class="ev"><span aria-hidden="true">✦</span> <span data-no-i18n>{{ sourceText(ev, en) }}</span></span><span data-no-i18n>“{{ ev.text }}”</span>
    <button v-if="canGo(ev)" type="button" class="ln" data-test="goals-source-go" @click="go(ev)">원문 보기</button></p>
</template>

<style scoped>
.sl { margin: 4px 0 0; padding: 6px 10px; font-size: 12.5px; }
.ev { display: block; font-size: 12px; font-weight: 600; color: var(--g-ai); overflow-wrap: anywhere; }
.ln { margin-left: 8px; font-size: 12px; }
</style>
