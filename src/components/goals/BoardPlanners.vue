<script setup>
// 계획 관리: who may change the plan besides the project's owner (pro_project_planners — PUT /threads/:id/board/planners). The owner gives and takes it
// back, at once; everyone else is told what they may do here. It is the server that keeps it: this only shows it.
import { computed, ref } from 'vue'
import { useGoals } from './ctx.js'

const props = defineProps({ board: { type: Object, required: true }, busy: Boolean })
const { app, id, err: sheetErr } = useGoals()
const going = ref('')
const err = ref('')
const others = computed(() => props.board.people.slice(1))
const has = (p) => props.board.planners.includes(p.id)
const names = computed(() => others.value.filter(has).map((p) => p.name).join(', '))
async function flip(p) {
  if (going.value) return
  going.value = p.id; err.value = ''; sheetErr.value = ''
  try { await app.setPlanners(id, has(p) ? props.board.planners.filter((x) => x !== p.id) : [...props.board.planners, p.id]) } catch (e) {
    err.value = e.message || '바꾸지 못했어요'
    if (e.code === 'bad_person' || e.status === 403) app.loadBoard(id).catch(() => {})
  } finally { going.value = '' }
}
</script>

<template>
  <section class="bpl" aria-label="계획 관리" data-test="board-planners">
    <h4>계획 관리</h4>
    <template v-if="board.canEdit">
      <p class="note">맡은 사람은 마일스톤 선, 확인할 것, 단계의 설명, 과제를 고칠 수 있어요. 이루었다는 확인과 목표 · 줄 이름은 주인만 바꿀 수 있어요.</p>
      <ul v-if="others.length"><li v-for="p in others" :key="p.id"><label><input type="checkbox" :checked="has(p)" :disabled="!!going || busy" data-test="board-planner" :data-id="p.id" @click.prevent="flip(p)" /><span data-no-i18n>{{ p.name }}</span><span v-if="going === p.id" class="spin" aria-hidden="true" /></label></li></ul>
      <p v-else class="note" data-test="board-planners-none">이 프로젝트에 사람을 초대하면 맡길 수 있어요.</p>
    </template>
    <template v-else>
      <p class="note" data-test="board-my-part">{{ board.canPlan ? '계획 관리를 맡고 있어요. 이루었다는 확인은 주인이 해요.' : '주인이나 계획 관리를 맡은 사람이 고쳐요. 읽기만 할 수 있어요.' }}</p>
      <p v-if="names" class="note"><span>맡은 사람</span> <b data-no-i18n>{{ names }}</b></p>
    </template>
    <p v-if="err" class="bad" role="alert" data-test="board-planners-error">{{ err }}</p>
  </section>
</template>

<style scoped>
h4 { margin: 0 0 4px; font-size: 14.5px; font-weight: 600; }
ul { list-style: none; display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 6px 0 0; padding: 0; }
label { display: flex; align-items: center; gap: 8px; min-height: 32px; font-size: 14px; cursor: pointer; }
input { flex: none; width: 17px; height: 17px; accent-color: var(--ink); }
</style>
