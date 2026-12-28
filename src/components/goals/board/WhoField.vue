<script setup>
// 담당: someone of the project, or words (a team, a person outside it) → { userId } | { text } | null
import { computed, nextTick, ref } from 'vue'
import { useBoard } from './ctx.js'
import { whoOf } from '../../../goalsBoard.js'

const m = defineModel({ type: Object, default: null })
defineProps({ label: { type: String, default: '담당' }, test: { type: String, default: 'board-who' } })
const { b } = useBoard()
const known = computed(() => !!m.value?.userId && b.value.people.some((p) => p.id === m.value.userId))
const typing = ref(!!m.value && !known.value)
const words = ref(null)
const pick = computed({
  get: () => (typing.value ? '~' : m.value?.userId || ''),
  set: (v) => { typing.value = v === '~'; m.value = v === '~' ? { text: '' } : v ? { userId: v } : null; if (v === '~') nextTick(() => words.value?.focus()) },
})
</script>

<template>
  <span class="who"><label class="fl"><span>{{ label }}</span><select v-model="pick" :data-test="test"><option value="">정하지 않음</option><option v-for="p in b.people" :key="p.id" :value="p.id" data-no-i18n>{{ p.name }}</option><option value="~">직접 적기</option></select></label>
    <label v-if="typing" class="fl"><span>팀이나 사람 이름</span><input ref="words" :value="whoOf(m, b)" maxlength="40" :data-test="`${test}-text`" @input="m = { text: $event.target.value }" /></label></span>
</template>
