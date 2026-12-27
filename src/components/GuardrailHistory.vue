<script setup>
// A guardrail's change history (GuardrailGroup.vue — an item's, or the switch's above them): who, when, before → after, from the screen or the
// chat, and the words of it where this person may read them. history: 'loading' | {error} | {evidence, changes} (server lib/policy/guardrails.js changesOf)
import { useRouter } from 'vue-router'
import { isEnglish } from '../i18n/lang.js'

defineProps({ history: { type: [Object, String], required: true } })
const router = useRouter()
const loc = isEnglish ? 'en-US' : 'ko-KR'
const at = (t) => (t ? new Date(t).toLocaleString(loc, { month: 'long', day: 'numeric', weekday: 'short', hour: 'numeric', minute: '2-digit' }) : '')
const DEC = { allow: '허용', allow_audit: '기록', require_approval: '묻기', deny: '차단' }
const words = (s) => (s ? `${DEC[s.decide] || (s.enabled === false ? '꺼짐' : s.enabled === true ? '켜짐' : '—')}` : '—')
const siteWords = (s) => (s?.sites?.length ? s.sites.join(' · ') : '')
</script>

<template>
  <div class="hist" data-testid="guardrail-history">
    <small v-if="history === 'loading'" class="muted">불러오는 중</small>
    <small v-else-if="history.error" class="err">{{ history.error }}</small>
    <small v-else-if="!history.evidence" class="muted">변경 기록 테이블이 아직 없어요.</small>
    <small v-else-if="!history.changes.length" class="muted">아직 바꾼 적이 없어요. 기본값 그대로예요.</small>
    <ol v-else>
      <li v-for="c in history.changes" :key="c.id" data-testid="guardrail-change">
        <div class="who"><b data-no-i18n>{{ c.actor?.name || '—' }}</b> <span class="when">{{ at(c.at) }}</span> <span class="via" :class="c.via">{{ c.via === 'chat' ? '채팅' : '화면' }}</span></div>
        <div class="chg">
          <span class="chip" :class="c.before?.decide">{{ words(c.before) }}</span><span v-if="siteWords(c.before)" class="sw" data-no-i18n>{{ siteWords(c.before) }}</span>
          <span class="arrow">→</span>
          <span class="chip" :class="c.after?.decide">{{ words(c.after) }}</span><span v-if="siteWords(c.after)" class="sw" data-no-i18n>{{ siteWords(c.after) }}</span>
        </div>
        <q v-if="c.instruction" class="said" data-no-i18n data-testid="guardrail-change-said">{{ c.instruction }}</q>
        <small v-else-if="c.fromChat && !('instruction' in c)" class="muted">채팅에서 지시했어요. 지시한 말은 관리자만 볼 수 있어요.</small>
        <button v-if="c.link" class="lnk" data-testid="guardrail-change-link" @click="router.push(c.link)">지시한 메시지 보기 ›</button>
      </li>
    </ol>
  </div>
</template>

<style scoped>
.err { color: var(--color-error); font-size: 13px; margin: 4px 0; }
.muted { color: var(--text-tertiary); font-size: 12.5px; }
.lnk { background: none; border: 0; padding: 0; color: var(--text-secondary); text-decoration: underline; font-size: 13px; cursor: pointer; }
.chip { flex: none; font-size: 11.5px; padding: 1px 8px; border-radius: 9px; background: var(--field-bg); color: var(--text-secondary); white-space: nowrap; }
.chip.allow { color: var(--color-success); background: color-mix(in srgb, var(--color-success) 14%, transparent); }
.chip.allow_audit { color: var(--color-info); background: color-mix(in srgb, var(--color-info) 14%, transparent); }
.chip.require_approval { color: #d9822b; background: rgba(230 126 34 / .15); }
.chip.deny { color: var(--color-error); background: color-mix(in srgb, var(--color-error) 14%, transparent); }
.hist { margin-top: 8px; padding: 10px 12px; border-radius: 14px; background: var(--field-bg); }
.hist ol { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
.hist li { display: flex; flex-direction: column; gap: 3px; font-size: 12.5px; min-width: 0; }
.hist li .lnk { align-self: flex-start; font-size: 12.5px; }
.who { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; }
.who b { font-weight: 500; }
.when { color: var(--text-tertiary); }
.via { font-size: 11.5px; padding: 0 7px; border-radius: 8px; background: var(--cell-bg, rgba(127 127 127 / .12)); color: var(--text-secondary); }
.via.chat { color: var(--color-info); }
.chg { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 6px; }
.chg .sw { color: var(--text-secondary); font-size: 12px; overflow-wrap: anywhere; }
.chg .arrow { color: var(--text-tertiary); }
.said { display: block; padding: 6px 10px; border-left: 3px solid var(--hairline); color: var(--text-primary); font-size: 13px; line-height: 1.45; quotes: '「' '」'; overflow-wrap: anywhere; }
</style>
