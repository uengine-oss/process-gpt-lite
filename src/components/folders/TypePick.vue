<script setup>
// 유형 고르기 (openspec/changes/knowledge-types — 스펙 knowledge-types 「끌어다 놓아 새 지식으로 올리면 미리 보기에 유형이 보이고, 사람이 바꿀 수
// 있다」 · 「파일이 나중에 들어오는 등록은…」): what the preview's files are by their structure (src/knowledgeType.js typeOf — the same answer as
// the server's) said in one line, and 「지식 · 스킬 · 업무 키트」 to keep or change it. 「스킬」 only with a SKILL.md at the top. One part, three
// places: a dropped folder (FolderDropSheet), 「내 PC 폴더 올리기」 (SourceSheet) and the chat's 「폴더를 올릴까요?」 (PcProposalCard).
import { computed } from 'vue'
import FIcon from './FIcon.vue'
import { signalParts } from '../../knowledgeType.js'

const props = defineProps({
  judged: { type: Object, required: true },       // typeOf(…) → {type, signals, skillMd}
  modelValue: { type: String, default: 'knowledge' }, // 'knowledge' | 'skill' | 'kit'
  skillName: { type: String, default: '' },        // the top SKILL.md's skill name (its front matter's, or its folder's)
  files: { type: Number, default: 0 },             // a knowledge's evidence: its files
  inner: { type: Number, default: 0 },             // a kit's skills (said under 「업무 키트」 — used where its work starts)
  disabled: Boolean,
})
const emit = defineEmits(['update:modelValue'])
const HEAD = { kit: '업무 키트예요', skill: '스킬이에요', knowledge: '지식이에요' }
const ICON = { kit: 'branch', skill: 'agent', knowledge: 'folder' }
const OPTS = [{ v: 'knowledge', label: '지식' }, { v: 'skill', label: '스킬' }, { v: 'kit', label: '업무 키트' }]
// (each part its own text — the English page translates them one by one)
const parts = computed(() => {
  const j = props.judged || {}
  if (j.type === 'kit') return signalParts(j.signals)
  if (j.type === 'skill') return [`맨 위 SKILL.md(${props.skillName || j.skillMd || 'SKILL.md'})`]
  return props.files > 0 ? [`참고 파일 ${props.files.toLocaleString()}개`] : []
})
</script>

<template>
  <div class="tpk" data-test="type-pick" :data-judged="judged.type" :data-type="modelValue">
    <p class="ev" data-test="type-evidence">
      <span class="evi" :class="judged.type"><FIcon :name="ICON[judged.type] || 'folder'" :size="15" /></span>
      <span class="evt"><b>{{ HEAD[judged.type] || HEAD.knowledge }}</b><template v-if="parts.length"> — <template v-for="(x, i) in parts" :key="x">{{ i ? ' · ' : '' }}<span>{{ x }}</span></template></template></span>
    </p>
    <div class="opts" role="radiogroup" aria-label="유형">
      <button v-for="o in OPTS" :key="o.v" type="button" role="radio" class="opt press" :class="{ on: modelValue === o.v }" :aria-checked="modelValue === o.v"
        :disabled="disabled || (o.v === 'skill' && !judged.skillMd)" :data-test="`type-pick-${o.v}`" @click="emit('update:modelValue', o.v)">{{ o.label }}</button>
    </div>
    <p v-if="!judged.skillMd" class="why" data-test="type-pick-noskill">맨 위에 SKILL.md 가 있어야 스킬이 돼요</p>
    <p v-if="modelValue === 'kit' && inner > 0" class="why" data-test="type-pick-inner">키트 안의 스킬 {{ inner }}개 — 이 키트로 일할 때 쓰여요</p>
  </div>
</template>

<style scoped>
.tpk { display: flex; flex-direction: column; gap: 8px; padding: 12px 14px; border-radius: 16px; border: 1px solid var(--hairline); background: var(--cell-bg); min-width: 0; }
.ev { display: flex; align-items: flex-start; gap: 8px; margin: 0; font-size: 13.5px; line-height: 1.5; min-width: 0; }
.evt { min-width: 0; word-break: keep-all; overflow-wrap: anywhere; }
.evt b { font-weight: 600; }
.evi { flex: none; width: 24px; height: 24px; border-radius: 8px; display: grid; place-items: center; color: #fff; background: #e2a93b; }
.evi.kit { background: #6b4fc8; } .evi.skill { background: #7b5cd6; }
.opts { display: flex; flex-wrap: wrap; gap: 6px; }
.opt { height: 34px; padding: 0 16px; border-radius: 17px; font-size: 13.5px; font-weight: 500; border: 1.5px solid var(--hairline); background: var(--field-bg); color: var(--text-primary); white-space: nowrap; }
.opt.on { border-color: #2a78d6; box-shadow: 0 0 0 2px rgba(42 120 214 / .18); color: #1a56c4; }
.opt:disabled { opacity: .45; cursor: not-allowed; }
.why { margin: 0; font-size: 12.5px; color: var(--text-secondary); line-height: 1.5; word-break: keep-all; overflow-wrap: anywhere; }
:root[data-theme="dark"] .opt.on { border-color: #8cc1ff; color: #9cc7ff; }
</style>
