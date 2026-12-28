<script setup>
// A checkpoint to add or change: its sentence, whose initiative, who, when. Gives back only what the person changed.
import { onMounted, ref } from 'vue'
import WhoField from './WhoField.vue'
import { useBoard } from './ctx.js'

const props = defineProps({ check: { type: Object, default: null }, initiative: { type: String, default: null } })
const emit = defineEmits(['done', 'cancel'])
const { whole } = useBoard()
const c = props.check
const f = ref({ text: c?.text || '', initiative: (c ? c.initiative : props.initiative) || '', assignee: c?.assignee ? { ...c.assignee } : null, starts: c?.starts || '', due: c?.due || '' })
const first = ref(null)
onMounted(() => first.value?.focus())
const who = (x) => (x?.userId ? { userId: x.userId } : x?.text?.trim() ? { text: x.text.trim() } : null)
function save() {
  const now = { text: f.value.text.trim(), initiative: f.value.initiative || null, assignee: who(f.value.assignee), starts: f.value.starts || null, due: f.value.due || null }
  const was = c ? { text: c.text, initiative: c.initiative || null, assignee: who(c.assignee), starts: c.starts || null, due: c.due || null } : {}
  emit('done', Object.fromEntries(Object.entries(now).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was[k] ?? null))))
}
</script>

<template>
  <form class="frm" data-test="board-check-form" @submit.prevent="save" @keydown.esc.stop.prevent="emit('cancel')">
    <label class="fl"><span>어떻게 되면 이룬 건가요?</span><textarea ref="first" v-model="f.text" maxlength="120" rows="2" required data-test="board-check-text" /></label>
    <div class="two">
      <label v-if="whole.initiatives.length" class="fl"><span>과제</span><select v-model="f.initiative" data-test="board-check-initiative"><option value="">모두 함께</option><option v-for="i in whole.initiatives" :key="i.id" :value="i.id" data-no-i18n>{{ i.title }}</option></select></label>
      <WhoField v-model="f.assignee" test="board-check-who" />
      <label class="fl"><span>시작하는 날</span><input v-model="f.starts" type="date" data-test="board-check-starts" /></label>
      <label class="fl"><span>끝내는 날</span><input v-model="f.due" type="date" data-test="board-check-due" /></label>
    </div>
    <div class="acts"><button type="button" class="b press" @click="emit('cancel')">취소</button><button type="submit" class="b go press" :disabled="!f.text.trim()" data-test="board-check-done">{{ check ? '고치기' : '더하기' }}</button></div>
  </form>
</template>
