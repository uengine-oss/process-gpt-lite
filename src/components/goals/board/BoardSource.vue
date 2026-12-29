<script setup>
// Where something was found: the document and its place (or the room, the mail), the very words, and the way there. What this person may not open is
// said so — never its name or its words (the server leaves those out).
import { computed } from 'vue'
import Icon from '../../Icon.vue'
import { useBoard } from './ctx.js'

const props = defineProps({ ev: { type: Object, required: true }, found: Boolean })
const { en, owner, source } = useBoard()
const shut = computed(() => props.ev.ownerOnly || props.ev.file === 'hidden')
const where = computed(() => { const e = props.ev; return e.name ? [e.name, e.place].filter(Boolean).join(' · ') : e.mail ? (en ? 'From the mail' : '받은 메일에서') : e.messageId ? (en ? 'From the conversation' : '대화에서') : e.place || '' })
const canGo = computed(() => !shut.value && !!(props.ev.messageId || props.ev.file || (props.ev.mail && owner.value)))
</script>

<template>
  <p v-if="shut" class="src shut" data-test="board-source-shut"><Icon name="lock" :size="13" /><span>{{ ev.mail ? '메일에서 찾았어요. 주인만 열 수 있어요.' : ev.file ? '이 문서를 열 수 있는 사람만 내용을 볼 수 있어요.' : '대화에서 찾았어요. 그 메시지는 주인만 볼 수 있어요.' }}</span></p>
  <div v-else class="src" :class="{ found }" data-test="board-source"><Icon :name="ev.mail ? 'mail' : ev.name ? 'doc' : 'chat'" :size="13" />
    <span class="st"><span class="sh"><span>{{ found ? '이루었다는 근거' : '찾은 곳' }}</span><b data-no-i18n>{{ where }}</b></span><q v-if="ev.text" data-no-i18n>{{ ev.text }}</q></span>
    <button v-if="canGo" type="button" class="ln" data-test="board-source-go" @click="source(ev)">원문 보기</button></div>
</template>
