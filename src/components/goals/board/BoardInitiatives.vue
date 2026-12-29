<script setup>
// 과제: while planning, all of them to change, add and take out; else the one picked — what it is, who leads it, when, where it was found
import { computed, ref } from 'vue'
import Icon from '../../Icon.vue'
import WhoField from './WhoField.vue'
import BoardSource from './BoardSource.vue'
import { useBoard } from './ctx.js'
import { newId, spanOf, whoOf } from '../../../goalsBoard.js'

const { b, whole, en, plan, add, badge, of } = useBoard()
const one = computed(() => whole.value.initiatives.find((i) => i.id === of.value) || null)
const full = computed(() => whole.value.initiatives.length >= (whole.value.limits?.initiatives || 12))
const editing = ref(null)      // an initiative's id, 'new', or null
const f = ref({}), was = ref({})
const who = (x) => (x?.userId ? { userId: x.userId } : x?.text?.trim() ? { text: x.text.trim() } : null)
const out = (x) => ({ title: (x.title || '').trim(), about: (x.about || '').trim() || null, lead: who(x.lead), starts: x.starts || null, due: x.due || null })
function edit(i) { editing.value = i?.id || 'new'; f.value = { title: i?.title || '', about: i?.about || '', lead: i?.lead ? { ...i.lead } : null, starts: i?.starts || '', due: i?.due || '' }; was.value = i ? out(i) : {} }
function save() {
  const now = Object.fromEntries(Object.entries(out(f.value)).filter(([k, v]) => JSON.stringify(v) !== JSON.stringify(was.value[k] ?? null)))
  if (!Object.keys(now).length || add(editing.value === 'new' ? { op: 'add_initiative', id: newId(), ...now } : { op: 'edit_initiative', initiative: editing.value, ...now })) editing.value = null
}
const focus = (e) => e?.focus?.()
const vFocus = { mounted: focus }
</script>

<template>
  <section v-if="plan" class="ins lv" data-test="board-initiatives">
    <ul v-if="whole.initiatives.length" class="tg"><li v-for="i in whole.initiatives" :key="i.id" :class="{ wide: editing === i.id }" data-test="board-initiative">
      <template v-if="editing !== i.id"><i class="bdg" :style="{ '--c': badge(i.id).color }" aria-hidden="true">{{ badge(i.id).n }}</i><span class="tn" data-no-i18n><b>{{ i.title }}</b><small>{{ [whoOf(i.lead, b), spanOf(i, b, en)].filter(Boolean).join(' · ') }}</small></span>
        <button type="button" class="ln" data-test="board-initiative-edit" @click="edit(i)">고치기</button><button type="button" class="ln del" data-test="board-initiative-remove" @click="add({ op: 'remove_initiative', initiative: i.id })">빼기</button></template>
      <form v-else class="frm" data-test="board-initiative-form" @submit.prevent="save" @keydown.esc.stop.prevent="editing = null">
        <label class="fl"><span>과제 이름</span><input v-model="f.title" v-focus maxlength="60" required data-test="board-initiative-title" /></label><label class="fl"><span>무엇을 하나요 · 선택</span><input v-model="f.about" maxlength="200" /></label>
        <div class="two"><WhoField v-model="f.lead" label="이끄는 사람" test="board-initiative-who" /><label class="fl"><span>시작하는 날</span><input v-model="f.starts" type="date" /></label><label class="fl"><span>끝내는 날</span><input v-model="f.due" type="date" data-test="board-initiative-due" /></label></div>
        <div class="acts"><button type="button" class="b press" @click="editing = null">취소</button><button type="submit" class="b go press" :disabled="!f.title.trim()" data-test="board-initiative-done">고치기</button></div></form></li></ul>
    <form v-if="editing === 'new'" class="frm" data-test="board-initiative-form" @submit.prevent="save" @keydown.esc.stop.prevent="editing = null">
      <label class="fl"><span>과제 이름</span><input v-model="f.title" v-focus maxlength="60" required data-test="board-initiative-title" /></label><label class="fl"><span>무엇을 하나요 · 선택</span><input v-model="f.about" maxlength="200" /></label>
      <div class="two"><WhoField v-model="f.lead" label="이끄는 사람" test="board-initiative-who" /><label class="fl"><span>시작하는 날</span><input v-model="f.starts" type="date" /></label><label class="fl"><span>끝내는 날</span><input v-model="f.due" type="date" data-test="board-initiative-due" /></label></div>
      <div class="acts"><button type="button" class="b press" @click="editing = null">취소</button><button type="submit" class="b go press" :disabled="!f.title.trim()" data-test="board-initiative-done">더하기</button></div></form>
    <button v-else type="button" class="b press" :disabled="full" data-test="board-initiative-add" @click="edit(null)"><Icon name="plus" :size="13" /><span>과제 더하기</span></button>
    <p class="q">과제를 빼도 확인할 것은 「모두 함께」로 남아요.</p>
  </section>
  <section v-else-if="one" class="ins lv" data-test="board-initiative-about">
    <p class="ab"><span v-if="one.about" data-no-i18n>{{ one.about }}</span></p>
    <p class="mt"><span v-if="whoOf(one.lead, b)" data-no-i18n>{{ whoOf(one.lead, b) }}</span><span v-if="spanOf(one, b)" data-no-i18n>{{ spanOf(one, b, en) }}</span></p>
    <BoardSource v-if="one.from" :ev="one.from" />
  </section>
</template>
