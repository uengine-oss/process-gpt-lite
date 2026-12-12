<script setup>
// 「개선 후보」 — a skill's improvement candidates (server lib/folders/skillForks.js candidates — change skill-fork-lifecycle): the forks of the
// people who refined it at work and the 반영 요청 from elsewhere (옛 후보 · 내 PC 노하우 · 원래 폴더에서 · 프로젝트에서), each with what it still changes, its
// runs, overlap with main. The skill's reviewers tick files across candidates and merge just those (「고른 파일 반영」 → MergeSheet); a
// candidate's person shares its outputs or not; a reviewer asks to see them.
import { computed, ref, watch } from 'vue'
import Avatar from '../folders/Avatar.vue'
import { folders as F, whoOf, ago } from '../../foldersApi.js'
import SkillOutputsSheet from './SkillOutputsSheet.vue'

const props = defineProps({ slug: String, data: Object, focus: String })
const emit = defineEmits(['merge', 'reload'])
const list = computed(() => props.data?.candidates || [])
const canMerge = computed(() => !!props.data?.canMerge)
const kindText = { fork: '내 fork', old: '옛 후보', pc: '내 PC 노하우', folder: '원래 지식에서', project: '프로젝트에서' }
const changeText = { A: '추가', M: '수정', D: '삭제' }
// ticked files: {candidateId: Set(paths)}
const ticks = ref({})
watch(list, (l) => {
  const keep = {}
  for (const c of l) keep[c.id] = new Set([...(ticks.value[c.id] || [])].filter((p) => c.files.some((f) => f.path === p)))
  ticks.value = keep
}, { immediate: true })
const tick = (c, p) => {
  const s = new Set(ticks.value[c.id] || [])
  s.has(p) ? s.delete(p) : s.add(p)
  ticks.value = { ...ticks.value, [c.id]: s }
}
const allOf = (c) => { ticks.value = { ...ticks.value, [c.id]: (ticks.value[c.id]?.size === c.files.length ? new Set() : new Set(c.files.map((f) => f.path))) } }
const chosen = computed(() => list.value.filter((c) => ticks.value[c.id]?.size))
const count = computed(() => chosen.value.reduce((n, c) => n + ticks.value[c.id].size, 0))
function merge() {
  const ids = chosen.value.map((c) => c.id)
  const picks = Object.fromEntries(chosen.value.map((c) => [c.id, [...ticks.value[c.id]]]))
  emit('merge', { ids, picks })
}
const busy = ref('')
const err = ref('')
async function act(id, fn) {
  busy.value = id; err.value = ''
  try { await fn(); emit('reload') } catch (e) { err.value = e.message } finally { busy.value = '' }
}
const share = (c, on) => act(c.id, () => F.shareOutputs(props.slug, c.id, on))
const ask = (c) => act(c.id, () => F.askOutputs(props.slug, c.id))
const decline = (c) => act(c.id, () => F.declineOutputs(props.slug, c.id))
const sheet = ref(null)
</script>

<template>
  <div class="sc" data-test="skill-candidates">
    <p class="lead">이 스킬을 쓰는 사람들이 일하면서 다듬은 판(내 fork)과 반영 요청이 여기에 저절로 모여요. {{ canMerge ? '반영할 파일을 골라 메인에 넣을 수 있어요. 고르지 않은 파일은 후보로 남아요.' : '반영은 작성자와 이 스킬을 쓰는 에이전트의 담당자가 해요.' }}</p>
    <p v-if="!list.length" class="none">아직 개선 후보가 없어요. 채팅에서 일하다가 「이 스킬 … 이렇게 다듬어」라고 하면 그 사람의 내 fork 가 생기고 여기에 올라와요.</p>
    <article v-for="c in list" :key="c.id" class="cd" :class="{ focus: focus === c.id }" :data-candidate="c.id" data-test="candidate">
      <header>
        <Avatar :who="whoOf({ id: c.by.id, name: c.by.name })" :size="26" />
        <b class="who">{{ c.by.name || '—' }}</b>
        <span class="kind" :class="c.kind">{{ kindText[c.kind] || c.kind }}</span>
        <span v-if="c.kind === 'fork' && c.use === false" class="kind off">메인 사용 중</span>
        <span class="sp" />
        <span class="when">{{ ago(c.at) }}</span>
      </header>
      <p v-if="c.summary" class="sum">{{ c.summary }}</p>
      <div class="meta">
        <span data-test="candidate-runs">실행 {{ c.runs.n }} · 끝남 {{ c.runs.done }} · 실패 {{ c.runs.failed }}</span>
        <span v-if="c.behind" class="warn" :title="c.behind.files.join(', ')">메인과 겹침 · {{ c.behind.files.length }}개</span>
      </div>
      <ul class="files">
        <li v-for="f in c.files" :key="f.path">
          <label :class="{ can: canMerge }">
            <input v-if="canMerge" type="checkbox" :checked="ticks[c.id]?.has(f.path)" :data-file="f.path" @change="tick(c, f.path)" />
            <code>{{ f.path }}</code><small>{{ changeText[f.change] || f.change }}<template v-if="!f.binary && (f.add || f.del)"> · +{{ f.add }} −{{ f.del }}</template></small>
          </label>
        </li>
      </ul>
      <button v-if="canMerge && c.files.length > 1" class="all press" @click="allOf(c)">{{ ticks[c.id]?.size === c.files.length ? '모두 풀기' : '모두 고르기' }}</button>
      <!-- the candidate's outputs: its person shares them (or not); a reviewer sees them while shared, else asks -->
      <div class="outs">
        <template v-if="c.mine">
          <div v-for="a in c.outputs.asks" :key="a.at" class="askcard" data-test="outputs-ask-card">
            <span><b>{{ a.name }}</b> 님이 결과물을 보고 싶어 해요</span>
            <button class="dark-btn sm press" :disabled="busy === c.id" data-test="outputs-share" @click="share(c, true)">함께 보이기</button>
            <button class="pill-btn sm press" :disabled="busy === c.id" data-test="outputs-decline" @click="decline(c)">지금은 안 함</button>
          </div>
          <label class="tg">
            <input type="checkbox" :checked="c.outputs.shared" :disabled="busy === c.id" data-test="outputs-toggle" @change="share(c, !c.outputs.shared)" />
            <span>결과물 함께 보이기<small>켜면 검토자(작성자 · 담당자)에게 이 후보로 돈 실행의 답 앞부분과 파일 이름이 보여요. 언제든 끌 수 있어요.</small></span>
          </label>
          <button class="link press" @click="sheet = c">내 결과물 보기</button>
        </template>
        <template v-else-if="c.outputs.canSee">
          <button class="pill-btn sm press" data-test="outputs-open" @click="sheet = c">결과물 보기</button>
        </template>
        <template v-else-if="canMerge">
          <span v-if="c.outputs.asked?.state === 'open'" class="asked" data-test="outputs-asked">결과물 보기를 요청했어요</span>
          <template v-else>
            <span v-if="c.outputs.asked?.state === 'declined'" class="asked">작업자가 지금은 보이지 않기로 했어요</span>
            <button class="pill-btn sm press" :disabled="busy === c.id" data-test="outputs-ask" @click="ask(c)">결과물 보기 요청</button>
          </template>
        </template>
      </div>
    </article>
    <p v-if="err" class="err">{{ err }}</p>
    <div v-if="canMerge && list.length" class="ft" :class="{ on: count }">
      <span>{{ count ? `${chosen.length}개 후보에서 파일 ${count}개를 골랐어요` : '반영할 파일을 골라 주세요' }}<small>겹치면 멈추고 어느 쪽을 쓸지 골라요</small></span>
      <button class="dark-btn press" :disabled="!count" data-test="candidates-merge" @click="merge">고른 파일 반영</button>
    </div>
    <SkillOutputsSheet v-if="sheet" :slug="slug" :candidate="sheet" @close="sheet = null" />
  </div>
</template>

<style scoped>
.sc { display: flex; flex-direction: column; gap: 12px; padding: 4px 2px 12px; }
.lead, .none { margin: 0; font-size: 13.5px; line-height: 1.55; color: var(--text-secondary); }
.cd { border: 1px solid var(--hairline); border-radius: 18px; padding: 12px 14px; display: flex; flex-direction: column; gap: 6px; background: var(--cell-bg); min-width: 0; }
.cd.focus { border-color: #7b5cd6; box-shadow: 0 0 0 2px rgba(123 92 214 / .25); }
header { display: flex; align-items: center; gap: 8px; min-width: 0; flex-wrap: wrap; }
.who { font-size: 14.5px; font-weight: 600; }
.kind { font-size: 11.5px; padding: 2px 8px; border-radius: 9999px; background: var(--field-bg); color: var(--text-secondary); }
.kind.fork { background: rgba(123 92 214 / .14); color: #7b5cd6; }
:root[data-theme="dark"] .kind.fork { color: #b9a6f2; }
.kind.off { background: var(--field-bg); }
.sp { flex: 1; }
.when { font-size: 12.5px; color: var(--text-secondary); }
.sum { margin: 0; font-size: 14px; line-height: 1.5; overflow-wrap: anywhere; }
.meta { display: flex; flex-wrap: wrap; gap: 10px; font-size: 12.5px; color: var(--text-secondary); }
.warn { color: var(--color-error); }
.files { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; }
.files label { display: flex; align-items: center; gap: 8px; font-size: 13px; min-width: 0; }
.files label.can { cursor: pointer; }
.files code { font-size: 12.5px; overflow-wrap: anywhere; }
.files small { color: var(--text-secondary); font-size: 12px; white-space: nowrap; }
.all { align-self: flex-start; font-size: 12.5px; color: var(--color-info); }
.outs { display: flex; flex-direction: column; gap: 6px; border-top: 1px solid var(--hairline); padding-top: 8px; }
.askcard { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; padding: 8px 10px; border-radius: 12px; background: rgba(123 92 214 / .1); font-size: 13.5px; }
.tg { display: flex; gap: 8px; align-items: flex-start; font-size: 13.5px; cursor: pointer; }
.tg small { display: block; color: var(--text-secondary); font-size: 12.5px; line-height: 1.45; }
.asked { font-size: 13px; color: var(--text-secondary); }
.sm { height: 32px; padding: 0 12px; font-size: 13px; align-self: flex-start; }
.dark-btn { background: var(--ink); color: var(--ink-inverse); }
:root[data-theme="dark"] .dark-btn { background: #f5f5f7; color: #1d1d1f; }
.link { align-self: flex-start; font-size: 13px; color: var(--color-info); }
.err { margin: 0; color: var(--color-error); font-size: 13px; }
.ft { position: sticky; bottom: 0; display: flex; align-items: center; gap: 12px; flex-wrap: wrap; padding: 10px 12px; border-radius: 16px; background: var(--bubble-agent-bg); box-shadow: var(--shadow-card); }
.ft span { flex: 1; min-width: 160px; font-size: 14px; display: flex; flex-direction: column; }
.ft small { font-size: 12px; color: var(--text-secondary); }
.ft .dark-btn { height: 38px; padding: 0 16px; }
/* (a phone: the pane is short — the bar goes right under the lead, in sight, instead of floating over the last candidate) */
@media (max-width: 760px) { .lead { order: -2; } .ft { position: static; order: -1; } }
</style>
