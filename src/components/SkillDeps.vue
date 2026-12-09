<script setup>
// 다른 스킬을 부르는 스킬 (server lib/folders/skillDeps.js — the model's reading of a SKILL.md): each skill it calls and where that one is —
// beside it (registered together, checked), already there (회사 · 내 스킬), or nowhere: 「○○ 스킬이 필요해요」 with the ways to bring it —
// from this PC (the desktop's own agent, which proposes a skill of the PC: lib/localAgents/pcTools.js proposeSkill), a folder or a ZIP
// (설정 › 스킬 › ＋ 스킬 추가), or the chat (「○○ 스킬 만들어줘」). A reading that failed says 「확인 못 함」; registering still goes.
import { useRouter } from 'vue-router'
import { useApp } from '../stores/app.js'

const props = defineProps({
  deps: { type: Object, default: null },        // {state: 'ok' | 'unknown', calls: [{name, why, state, where}]} · null while it reads
  checked: { type: Object, default: null },     // Set of the names checked beside it (a 'here' one shows whether it goes along)
})
// away: one of the ways was taken — the page goes elsewhere (a sheet holding this closes)
const emit = defineEmits(['check', 'away'])
const router = useRouter()
const app = useApp()
function fromPc(name) {
  emit('away')
  router.push('/chat').then(() => { app.prefill = `내 PC 에 있는 「${name}」 스킬을 찾아서 Lite 에 등록해줘` })
}
function fromChat(name) {
  emit('away')
  router.push('/chat').then(() => { app.prefill = `「${name}」 스킬 만들어줘 — 하는 일: ` })
}
const upload = () => { emit('away'); router.push({ path: '/settings/skills', query: { add: '1' } }) }
</script>

<template>
  <div class="deps" data-test="skill-deps" :data-state="deps ? deps.state : 'reading'">
    <small v-if="!deps" class="reading"><span class="spin" /> 다른 스킬을 부르는지 확인하고 있어요…</small>
    <template v-else>
      <small v-if="deps.state === 'unknown'" class="unk" data-test="skill-deps-unknown">다른 스킬을 부르는지 확인하지 못했어요 — 등록은 할 수 있어요</small>
      <small v-else-if="!deps.calls.length" class="none" data-test="skill-deps-none">다른 스킬을 부르지 않아요</small>
      <div v-for="c in deps.calls" :key="c.name" class="dep" :class="c.state" data-test="skill-dep" :data-dep="c.name" :data-dep-state="c.state">
        <span class="dn">부르는 스킬 <b data-no-i18n>{{ c.name }}</b></span>
        <span v-if="c.state === 'here'" class="tag here">
          <label><input type="checkbox" :checked="checked?.has(c.name)" data-test="skill-dep-here" @change="emit('check', c.name, $event.target.checked)" /> 같은 폴더에 있어요 — 함께 등록해요</label>
        </span>
        <span v-else-if="c.state === 'have'" class="tag have" data-test="skill-dep-have">이미 있어요 · {{ c.where === 'mine' ? '내 스킬' : '회사 스킬' }}</span>
        <template v-else>
          <span class="tag miss" data-test="skill-dep-missing">「<span data-no-i18n>{{ c.name }}</span>」 스킬이 필요해요</span>
          <span class="ways">
            <button type="button" class="way press" data-test="skill-dep-pc" @click="fromPc(c.name)">내 PC 에서 가져오기</button>
            <button type="button" class="way press" data-test="skill-dep-upload" @click="upload">폴더 · ZIP 올리기</button>
            <button type="button" class="way press" data-test="skill-dep-chat" @click="fromChat(c.name)">채팅으로 만들기</button>
          </span>
        </template>
        <small v-if="c.why" class="why" data-no-i18n>“{{ c.why }}”</small>
      </div>
      <small v-if="deps.calls.some((c) => c.state === 'missing')" class="fine" data-test="skill-deps-missing-note">빠진 스킬이 있어도 등록할 수 있어요 — 스킬 목록에 「필요한 스킬 {{ deps.calls.filter((c) => c.state === 'missing').length }}개 없음」으로 표시돼요</small>
    </template>
  </div>
</template>

<style scoped>
.deps { display: flex; flex-direction: column; gap: 6px; margin-top: 6px; }
.reading, .none, .unk, .fine { font-size: 12.5px; color: var(--text-secondary); display: flex; align-items: center; gap: 6px; line-height: 1.5; }
.unk { color: #b4530b; }
.dep { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 8px; padding: 8px 10px; border-radius: 12px; background: var(--field-bg); font-size: 13px; }
.dn { min-width: 0; overflow-wrap: anywhere; }
.dn b { font-weight: 600; }
.tag { font-size: 12px; padding: 2px 9px; border-radius: 9999px; white-space: nowrap; }
.tag.here { background: rgba(42, 120, 214, .1); color: #2a78d6; }
.tag.here label { display: inline-flex; align-items: center; gap: 5px; cursor: pointer; }
.tag.have { background: rgba(40, 160, 90, .12); color: #1f8a4c; }
.tag.miss { background: rgba(255 160 60 / .16); color: #b4530b; white-space: normal; }
.ways { display: flex; flex-wrap: wrap; gap: 6px; flex-basis: 100%; }
.way { height: 30px; padding: 0 12px; border-radius: 15px; background: var(--button-bg); font-size: 12.5px; }
.why { flex-basis: 100%; color: var(--text-tertiary); font-size: 12px; overflow-wrap: anywhere; }
.spin { width: 12px; height: 12px; border-radius: 50%; border: 2px solid var(--hairline); border-top-color: var(--text-secondary); animation: spin 1s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }
:root[data-theme="dark"] .tag.here { color: #8cc1ff; background: rgba(140, 193, 255, .12); }
:root[data-theme="dark"] .tag.have { color: #7fd8a3; }
:root[data-theme="dark"] .tag.miss, :root[data-theme="dark"] .unk { color: #ffb870; }
</style>
