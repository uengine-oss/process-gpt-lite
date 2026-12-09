<script setup>
// 「'<스킬>' 스킬의 내 fork 에 담았어요」 — a refinement in chat went into the person's own fork of the skill (server lib/folders/work.js
// finishForkRun — change skill-fork-lifecycle): what this run changed, how many files the fork changes in all, that their next runs use it,
// 「메인으로 돌아가기」 (the fork stays a candidate) and the skill's candidates.
import { computed, ref } from 'vue'
import { useRouter } from 'vue-router'
import { folders as F } from '../../foldersApi.js'

const props = defineProps({ msg: Object })
const router = useRouter()
const c = computed(() => props.msg.content || {})
const use = ref(c.value.fork?.use !== false)
const busy = ref(false)
const err = ref('')
async function toggle() {
  busy.value = true; err.value = ''
  try { use.value = (await F.forkUse(c.value.folder, !use.value, c.value.variation)).use } catch (e) { err.value = e.message } finally { busy.value = false }
}
const names = computed(() => (c.value.files || []).map((f) => f.path?.split('/').pop()).join(', '))
// (one line of text: the English screen's dictionary reads it whole)
const filesLine = computed(() => (c.value.fork?.total ? `이번에 바뀐 파일: ${names.value} · 내 fork 전체 ${c.value.fork.total}개` : `이번에 바뀐 파일: ${names.value}`))
</script>

<template>
  <div class="sfc" data-test="skill-fork-card">
    <span class="h"><svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M6 4v10M6 20a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM6 8a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM18 10c0 4-6 3-12 6" /></svg>
      스킬 {{ c.skill }} · 내 fork</span>
    <b>'{{ c.skill }}' 스킬의 내 fork 에 담았어요</b>
    <small v-if="c.summary" class="sum">{{ c.summary }}</small>
    <span class="files">{{ filesLine }}</span>
    <span class="note">{{ use ? '다음 실행부터 내 fork 를 써요 · 메인은 스킬 주인이 반영할 때까지 그대로예요' : '메인을 쓰고 있어요 · 내 fork 는 개선 후보로 남아 있어요' }}</span>
    <span v-if="c.requested?.pr" class="req">{{ c.requested.self ? '개선 후보로 올렸어요' : `개선 후보로 올렸어요 · ${c.requested.to} 님 검토 대기` }}</span>
    <div class="btns">
      <button class="pill-btn press" :disabled="busy" data-test="fork-card-use" @click="toggle">{{ use ? '메인으로 돌아가기' : '내 fork 다시 쓰기' }}</button>
      <button class="link press" @click="router.push(c.url)">개선 후보 보기 →</button>
    </div>
    <p v-if="err" class="err">{{ err }}</p>
  </div>
</template>

<style scoped>
.sfc { display: flex; flex-direction: column; gap: 5px; padding: 14px 16px; border-radius: 18px; background: var(--cell-bg); border: 1px solid rgba(123 92 214 / .4); max-width: 520px; }
.h { display: flex; align-items: center; gap: 6px; font-size: 12.5px; color: var(--text-secondary); }
b { font-size: 15px; font-weight: 600; overflow-wrap: anywhere; }
.sum, .files, .note, .req { font-size: 13.5px; line-height: 1.5; color: var(--text-secondary); overflow-wrap: anywhere; }
.files { font-family: ui-monospace, Menlo, monospace; font-size: 12.5px; }
.req { color: #7b5cd6; }
.btns { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin-top: 4px; }
.pill-btn { height: 34px; padding: 0 14px; font-size: 13.5px; }
.link { font-size: 13px; color: var(--color-info); }
.err { margin: 0; color: var(--color-error); font-size: 13px; }
</style>
