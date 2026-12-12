<script>
// a place that stands in the way of a type change, as people read it (the list's 「살펴보기」 says them too)
export function placeText(p) {
  const n = p?.name || ''
  // (what the asking person may not see comes counted, never named — server lib/folders/knowledgeType.js hiddenOf)
  if (p?.hidden) {
    switch (p.kind) {
      case 'ref': return `볼 수 없는 지식의 참조 자리 ${p.n}곳`
      case 'project': return `다른 사람의 프로젝트 ${p.n}개`
      case 'meeting': return `다른 사람의 회의 자료 ${p.n}개`
      default: return `다른 사람의 대화 ${p.n}개`
    }
  }
  switch (p?.kind) {
    case 'ref': return `지식 「${n}」의 참조 자리`
    case 'lane': return p.process ? `레인 「${n}」 · ${p.process}` : `레인 「${n}」`
    case 'chat': return `대화 「${n}」`
    case 'project': return `프로젝트 「${n}」`
    case 'meeting': return `회의 자료 「${n}」`
    case 'variation': return `열린 작업본 「${n}」`
    case 'fork': return `「${n}」의 내 fork`
    case 'request': return `반영 요청 「${n}」`
    case 'agent': return `에이전트 「${n}」`
    default: return n
  }
}
</script>

<script setup>
// 유형 바꾸기 — 한 번 더 묻는 창 (openspec/changes/knowledge-types — 스펙 knowledge-types 「등록한 뒤에도 사람이 유형을 바꿀 수 있다」, design 결정
// 4 · 5 · 13): the item's ⋯ › 「유형」 and its bands open it. The same item changes in place (POST /folders/:slug/type — server lib/folders/
// knowledgeType.js): 지식 → 업무 키트 · 스킬, 업무 키트 → 지식, 스킬 → 지식. What changes is said before (for a skill: 「스킬이 되면 달라지는
// 것」, and how many members' agents will use it); a refusal is said with its reason and the places that stand in its way (another
// knowledge's reference slot, a process lane, a chat · project · meeting it is attached to, an open working copy, a live fork …); a
// skill name that is taken (or one its front matter cannot give) asks for another name — SKILL.md is not changed.
import { ref, computed, onMounted, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../Icon.vue'
import { folders as F } from '../../foldersApi.js'
import { useApp } from '../../stores/app.js'

const props = defineProps({
  folder: { type: Object, required: true },    // {slug, name, kind, settings, members?}
  to: { type: String, required: true },        // 'skill' | 'kit' | 'knowledge'
  name: { type: String, default: '' },          // the skill's name — a taken one asks for another
  problem: { type: Object, default: null },     // a refusal already known ({code, message, places}) — the first content's, say
})
const emit = defineEmits(['done', 'cancel'])
const router = useRouter()
const app = useApp()
const from = computed(() => (props.folder.kind === 'skill' ? 'skill' : props.folder.settings?.template ? 'kit' : 'knowledge'))
const action = computed(() => (props.to === 'skill' ? 'skill' : props.to === 'kit' ? 'kit' : from.value === 'skill' ? 'unskill' : 'unkit'))
const busy = ref(false)
const error = ref(props.problem ? { message: props.problem.message || '', code: props.problem.code || '', places: props.problem.places || [], name: props.problem.name || '' } : null)
const asksName = computed(() => action.value === 'skill' && ['name_taken', 'bad_name'].includes(error.value?.code))
const other = ref('')
const nameBox = ref(null)
// the members whose agents will use it as a skill of 「구성원」: the people who run it or more, but me
const runners = computed(() => (props.folder.members || []).filter((m) => m.type === 'user' && ['owner', 'editor', 'runner'].includes(m.role) && String(m.id) !== String(app.me?.user?.id || '')).length)
const TITLE = { skill: '유형을 스킬로 바꿀까요?', kit: '업무 키트로 바꿀까요?', unkit: '지식으로 바꿀까요?', unskill: '지식으로 되돌릴까요?' }
const OK = { skill: '유형을 스킬로 바꾸기', kit: '업무 키트로 바꾸기', unkit: '지식으로 바꾸기', unskill: '지식으로 되돌리기' }
const lines = computed(() => {
  if (action.value === 'kit') return ['「이 키트로 일 시작」으로 일을 시작하면 프로젝트마다 전용 작업 공간이 생겨요 — 이 지식의 파일은 그대로예요', '하위 스킬을 등록할지 묻던 질문은 닫혀요', '「지식」 탭에서 빠지고 「업무 키트」 탭에 보여요']
  if (action.value === 'unkit') return ['이미 시작한 일의 작업 공간은 그대로예요', '「업무 키트」 탭에서 빠지고 「지식」 탭에 보여요']
  if (action.value === 'unskill') return ['같은 항목이 지식이 돼요 — 이력 · 구성원 · 변형은 그대로예요', '실행용 사본은 지우고, 스킬 이름은 다른 스킬이 쓸 수 있게 비워요', '되돌린 지식은 유형 제안에 다시 나오지 않아요']
  return ['같은 항목이 스킬이 돼요 — 이력 · 구성원 · 변형 · 원천 동기화는 그대로예요',
    '공개 범위는 「구성원」이에요 — 내가 작성자가 되고, 회사 공유는 스킬 화면의 「전사에 공유」로 해요',
    ...(runners.value ? [`구성원 ${runners.value}명의 에이전트가 이 스킬을 써요`] : []),
    'main 에 바로 쓰는 일(파일 올리기 · 편집기 저장 · GitHub 받기 · 내 PC 올리기)은 작성자 · 담당자만 해요 — 다른 사람은 변형으로 내요',
    '작업실 · PC 작업본 열기와 다른 지식의 참조 원본 되기는 하지 않아요',
    '하위 스킬을 등록할지 묻던 질문은 닫히고, 「지식」 탭에서 빠져 「스킬」 탭에 보여요']
})
// (and where a place opens, when it is something to open)
const placeLink = (p) => (p?.kind === 'ref' && p.slug ? `/folders/${p.slug}` : p?.kind === 'variation' && p.id ? `/folders/${props.folder.slug}/v/${p.id}` : null)
function go(p) { const to = placeLink(p); if (to) { emit('cancel'); router.push(to) } }
onMounted(async () => { if (asksName.value) { await nextTick(); nameBox.value?.focus() } })

async function ok() {
  if (busy.value) return
  if (asksName.value && !other.value.trim()) { nameBox.value?.focus(); return }
  busy.value = true
  try {
    const r = await F.setType(props.folder.slug, props.to === 'knowledge' ? 'knowledge' : props.to, asksName.value ? other.value.trim() : null)
    emit('done', r?.folder || null)
  } catch (e) {
    error.value = { message: e.message, code: e.code || '', places: e.places || [], name: e.skillName || '' }
    if (asksName.value) { await nextTick(); nameBox.value?.focus() }
  } finally { busy.value = false }
}
</script>

<template>
  <div class="tveil" data-test="type-change" :data-to="to" :data-action="action" @click.self="!busy && emit('cancel')">
    <div class="tbox glass" role="dialog" aria-modal="true" :aria-label="TITLE[action]">
      <header class="th"><b>{{ TITLE[action] }}</b><span class="sp" /><button type="button" class="ic press" title="닫기" :disabled="busy" @click="emit('cancel')"><Icon name="close" :size="16" /></button></header>
      <div class="tb">
        <p class="who" data-no-i18n>{{ folder.name }}</p>
        <div v-if="action === 'skill'" class="sec">스킬이 되면 달라지는 것</div>
        <ul class="ln" data-test="type-change-lines">
          <li v-for="(l, i) in lines" :key="i">{{ l }}</li>
        </ul>
        <div v-if="error" class="bad" role="alert" data-test="type-change-error" :data-code="error.code">
          <span>{{ error.message }}</span>
          <ul v-if="error.places?.length" class="places" data-test="type-change-places">
            <li v-for="(p, i) in error.places" :key="i" :data-kind="p.kind">
              <button v-if="placeLink(p)" type="button" class="plink press" @click="go(p)">{{ placeText(p) }}</button>
              <template v-else>{{ placeText(p) }}</template>
            </li>
          </ul>
        </div>
        <label v-if="asksName" class="nm" data-test="type-change-name">
          <span>다른 이름</span>
          <input ref="nameBox" v-model="other" maxlength="64" :placeholder="`예: ${(name || error?.name || 'my-skill')}-2`" :disabled="busy" @keydown.enter.prevent="ok" />
          <small>SKILL.md 는 바꾸지 않고, 이 이름으로 스킬을 불러요</small>
        </label>
      </div>
      <footer class="tf">
        <button type="button" class="pill-btn" data-test="type-change-cancel" :disabled="busy" @click="emit('cancel')">취소</button>
        <button type="button" class="okb" data-test="type-change-ok" :disabled="busy || (asksName && !other.trim())" @click="ok">{{ busy ? '바꾸는 중…' : OK[action] }}</button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.tveil { position: fixed; inset: 0; z-index: 60; background: rgba(20, 24, 32, .32); display: grid; place-items: center; padding: 24px; animation: fade-in .2s both; }
.tbox { width: min(520px, 100%); max-height: calc(100dvh - 48px); display: flex; flex-direction: column; border-radius: 24px; overflow: hidden; box-shadow: 0 18px 60px rgba(0, 0, 0, .3); animation: pop-in .35s var(--spring) both; --regular-bg: var(--regular-solid-bg); background: var(--regular-solid-bg); }
.th { display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 8px 14px 8px 20px; border-bottom: 1px solid var(--hairline); font-size: 16px; flex: none; }
.th b { font-weight: 600; word-break: keep-all; overflow-wrap: anywhere; }
.sp { flex: 1; }
.ic { flex: none; width: 32px; height: 32px; border-radius: 16px; display: grid; place-items: center; background: var(--button-bg); }
.tb { padding: 12px 20px 8px; display: flex; flex-direction: column; gap: 8px; overflow-y: auto; min-height: 0; }
.who { margin: 0; font-size: 14.5px; font-weight: 600; overflow-wrap: anywhere; }
.sec { font-size: 12.5px; color: var(--text-tertiary); margin-top: 2px; }
.ln { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; }
.ln li { font-size: 13.5px; line-height: 1.55; color: var(--text-secondary); word-break: keep-all; overflow-wrap: anywhere; }
.bad { display: flex; flex-direction: column; gap: 4px; padding: 10px 12px; border-radius: 12px; background: rgba(217 48 37 / .08); color: var(--color-error); font-size: 13.5px; line-height: 1.5; word-break: keep-all; overflow-wrap: anywhere; }
.places { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 2px; font-size: 13px; color: var(--text-primary); }
.plink { text-align: left; color: var(--color-info); text-decoration: underline; text-underline-offset: 3px; overflow-wrap: anywhere; }
.nm { display: flex; flex-direction: column; gap: 4px; font-size: 12.5px; color: var(--text-tertiary); }
.nm input { height: 40px; border-radius: 12px; border: 1px solid var(--hairline); background: var(--field-bg); padding: 0 12px; font-size: 14px; outline: 0; color: var(--text-primary); min-width: 0; }
.nm small { color: var(--text-secondary); font-size: 12px; }
.tf { display: flex; justify-content: flex-end; gap: 10px; padding: 12px 16px 14px; flex: none; }
.tf > * { height: 42px; padding: 0 18px; }
.okb { border-radius: 21px; font-size: 14.5px; font-weight: 600; background: var(--ink); color: var(--ink-inverse); white-space: nowrap; }
.okb:disabled { opacity: .6; }
@media (max-width: 560px) {
  .tveil { place-items: end stretch; padding: 0; }
  .tbox { width: 100%; max-height: 92dvh; border-radius: 22px 22px 0 0; padding-bottom: env(safe-area-inset-bottom); animation: sheet-up .28s var(--spring) both; }
  .tf > * { flex: 1; min-width: 0; }
  .okb { white-space: normal; }
}
@keyframes sheet-up { from { transform: translateY(30px); opacity: 0; } to { transform: none; opacity: 1; } }
</style>
