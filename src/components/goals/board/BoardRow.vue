<script setup>
// A row opened: how far it is for every milestone (while planning: up to which level, picked from a list — the line without dragging), where each
// initiative is, and the row's name (the owner's to change).
import { computed, ref, watch } from 'vue'
import Icon from '../../Icon.vue'
import { useBoard } from './ctx.js'
import { against, dayOf, hasLine, levelName, lookOf, sortedMilestones, stillBehind } from '../../../goalsBoard.js'

const props = defineProps({ wire: { type: Object, required: true } })
const { b, whole, en, plan, owner, add, show, badge, of } = useBoard()
const w0 = computed(() => whole.value.wires.find((w) => w.id === props.wire.id))
const ms = computed(() => sortedMilestones(b.value).filter((m) => plan.value || hasLine(b.value, m)))
const want = (m) => b.value.targets[m.id]?.[props.wire.id] || 0
const word = (m) => { const a = against(b.value, props.wire, m.id); return !a ? (en ? 'Nothing asked' : '정하지 않음') : a.met ? (en ? 'Ready' : '갖춤') : en ? `${a.gap} to go` : `${a.gap}단계 남음` }
const name = ref('')
watch(() => props.wire.title, (t) => { name.value = t }, { immediate: true })
const rename = () => { if (!add({ op: 'rename_wire', wire: props.wire.id, title: name.value.trim() || null })) name.value = props.wire.title }
</script>

<template>
  <div class="lv" data-test="board-row-panel">
    <header><h5><span data-no-i18n>{{ wire.title }}</span></h5><span class="nav"><button type="button" class="ic press" aria-label="접기" data-test="board-row-close" @click="show(null)"><Icon name="close" :size="16" /></button></span></header>
    <form v-if="plan && owner" class="frm mv" @submit.prevent="rename"><label class="fl"><span>줄 이름</span><input v-model="name" maxlength="60" data-test="board-row-name" /></label><button type="submit" class="b press" :disabled="name.trim() === wire.title" data-test="board-row-rename">이름 바꾸기</button></form>
    <div class="cols">
      <section v-if="ms.length"><h6>마일스톤마다 도달할 단계</h6>
        <ul class="tg"><li v-for="m in ms" :key="m.id" data-test="board-row-target" :data-id="m.id"><i class="sw" :class="`lk${lookOf(b, m.id)}`" aria-hidden="true" /><span class="tn" data-no-i18n><b>{{ m.title }}</b><small>{{ dayOf(m.end || m.date, b, en) }}</small></span>
          <select v-if="plan" :value="want(m)" :aria-label="en ? `${m.title}: up to which level` : `${m.title}: 도달할 단계`" data-no-i18n @change="add({ op: 'set_target', milestone: m.id, wire: wire.id, level: Number($event.target.value) || null })"><option :value="0">{{ en ? 'Not set' : '정하지 않음' }}</option><option v-for="l in wire.levels" :key="l.id" :value="l.n">{{ l.n }}. {{ l.name }}</option></select>
          <span v-else class="tl" data-no-i18n><span v-if="want(m)">{{ levelName(wire, want(m), en) }}</span><small>{{ word(m) }}</small></span></li></ul></section>
      <section v-if="!of && w0.parts.some((p) => p.initiative)"><h6>과제별 현재 단계</h6>
        <ul class="tg"><li v-for="p in w0.parts" :key="p.initiative || ''" data-test="board-row-part"><i v-if="p.initiative" class="bdg" :style="{ '--c': badge(p.initiative).color }" aria-hidden="true">{{ badge(p.initiative).n }}</i><i v-else class="bdg all" aria-hidden="true"><Icon name="team" :size="11" /></i><span class="tn"><b v-if="p.initiative" data-no-i18n>{{ badge(p.initiative).title }}</b><b v-else>모두 함께</b></span>
          <span class="tl"><span data-no-i18n>{{ levelName(w0, p.level, en) }}</span><small v-if="p.finished">맡은 몫을 다 함</small><small v-else-if="p.initiative && stillBehind(w0).includes(p.initiative)" class="late">늦음</small></span></li></ul></section>
    </div>
  </div>
</template>
