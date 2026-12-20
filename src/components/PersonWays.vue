<script setup>
// 다른 프로젝트에서 익힌 내 방식 (설정 › 습관 — change person-habits-across-projects, 2026-12-19): the skills my other projects do their work
// with (their principles' tools, and the browser skills my tasks keep finishing with) and the browser habits those projects learned. A new
// project reads them without my saying so — 「학습 노트북 만들어 줘」 goes the NotebookLM way my other projects made theirs; the project's own
// principles win where they differ. 「모든 프로젝트에 적용」 turns one off for every other project (server lib/personWays.js setAll — kept in my
// own memory; the projects they came from keep them as they are).
import { ref, onMounted } from 'vue'
import { api } from '../api.js'

const data = ref(null)
const busy = ref('')
const err = ref('')
async function load() { data.value = await api('/person/ways').catch(() => ({ kept: true, ways: [], habits: [] })) }
const keyOf = (x) => (x.skill ? `s:${x.skill}` : `h:${x.site}:${x.text}`)
async function toggle(x) {
  busy.value = keyOf(x)
  err.value = ''
  const all = !x.all
  try {
    await api('/person/ways', { method: 'PUT', body: x.skill ? { skill: x.skill, all } : { site: x.site, text: x.text, all } })
    x.all = all
  } catch (e) { err.value = e.message } finally { busy.value = '' }
}
const fromText = (w) => [w.projects ? `프로젝트 ${w.projects}곳` : '', w.uses ? `끝낸 작업 ${w.uses}번` : ''].filter(Boolean).join(' · ')
onMounted(load)
</script>

<template>
  <div v-if="data" class="list glass" data-test="person-ways">
    <div class="li head">
      <div class="main"><b>다른 프로젝트에서 익힌 내 방식</b><small>내 다른 프로젝트들이 일해 온 방식이에요. 새 프로젝트에서도 말하지 않아도 이 방식으로 해요. 그 프로젝트의 원칙이 다르면 원칙을 따라요.</small></div>
    </div>
    <p v-if="!data.ways.length && !data.habits.length" class="none" data-test="person-ways-none">아직 없어요 — 프로젝트의 원칙에 쓰는 도구가 생기거나 같은 스킬로 일을 여러 번 끝내면 여기에 보여요</p>
    <div v-for="w in data.ways" :key="keyOf(w)" class="li" :class="{ off: !w.all }" data-test="person-way-row" :data-skill="w.skill">
      <div class="main">
        <small class="kind">{{ w.kind === 'browser_skill' ? '브라우저 스킬' : '에이전트 스킬' }} · {{ fromText(w) }}</small>
        <b data-no-i18n>{{ w.label }}</b>
        <small v-if="w.hows.length" class="hows" data-no-i18n>{{ w.hows.join(' · ') }}</small>
        <small v-if="w.why" class="why" data-test="person-way-why"><span>왜</span> <span data-no-i18n>{{ w.why }}</span></small>
        <small v-if="w.how_to_apply" class="why" data-test="person-way-when"><span>언제 쓰나</span> <span data-no-i18n>{{ w.how_to_apply }}</span></small>
        <small v-if="w.from.length" class="from"><span>익힌 곳</span> <span data-no-i18n>{{ w.from.map((f) => f.title || '이름 없는 프로젝트').join(' · ') }}</span></small>
      </div>
      <label class="all">
        <span>모든 프로젝트에 적용</span>
        <button class="switch" :class="{ on: w.all }" role="switch" :aria-checked="w.all" :aria-label="`${w.label} — 모든 프로젝트에 적용`" :disabled="busy === keyOf(w)" data-test="person-way-all" @click="toggle(w)"><i /></button>
      </label>
    </div>
    <div v-for="h in data.habits" :key="keyOf(h)" class="li" :class="{ off: !h.all }" data-test="person-habit-row" :data-site="h.site">
      <div class="main">
        <small class="kind">브라우저 습관 · <span data-no-i18n>{{ h.site }}</span></small>
        <b data-no-i18n>{{ h.text }}</b>
        <small v-if="h.why" class="why" data-test="person-habit-why"><span>왜</span> <span data-no-i18n>{{ h.why }}</span></small>
        <small v-if="h.how_to_apply" class="why" data-test="person-habit-when"><span>언제 쓰나</span> <span data-no-i18n>{{ h.how_to_apply }}</span></small>
        <small class="from"><span>익힌 곳</span> <span data-no-i18n>{{ h.from.title || '이름 없는 프로젝트' }}</span></small>
      </div>
      <label class="all">
        <span>모든 프로젝트에 적용</span>
        <button class="switch" :class="{ on: h.all }" role="switch" :aria-checked="h.all" :aria-label="`${h.site} — 모든 프로젝트에 적용`" :disabled="busy === keyOf(h)" data-test="person-habit-all" @click="toggle(h)"><i /></button>
      </label>
    </div>
    <p v-if="data.kept === false" class="none">이 서버에는 끈 것을 저장할 곳이 없어요 — 모두 적용돼요</p>
    <p v-if="err" class="err">{{ err }}</p>
  </div>
</template>

<style scoped>
.list { width: 100%; border-radius: 24px; padding: 4px 22px; margin-bottom: 14px; display: flex; flex-direction: column; }
.li { display: flex; align-items: center; gap: 14px; padding: 16px 0; border-bottom: 1px solid var(--hairline); }
.li:last-child { border-bottom: 0; }
.li.off .main { opacity: .55; }
.main { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.main b { font-weight: 450; font-size: 16px; line-height: 1.45; overflow-wrap: anywhere; word-break: keep-all; }
.main small { color: var(--text-tertiary); font-size: 13px; line-height: 1.45; overflow-wrap: anywhere; }
.main .hows { color: var(--text-secondary); }
.kind { font-size: 12px; }
.main .why { color: var(--text-secondary); }
.all { display: flex; flex-direction: column; align-items: flex-end; gap: 6px; flex: none; cursor: pointer; }
.all span { color: var(--text-secondary); font-size: 12px; white-space: nowrap; }
.none { margin: 0; padding: 12px 0 16px; color: var(--text-tertiary); font-size: 14px; line-height: 1.5; }
.err { color: var(--danger, #c62828); font-size: 13px; margin: 4px 0 12px; }
.switch { width: 52px; height: 30px; border-radius: 9999px; background: var(--field-bg); position: relative; transition: background-color .25s; flex: none; }
.switch i { position: absolute; top: 3px; left: 3px; width: 24px; height: 24px; border-radius: 50%; background: #fff; box-shadow: 0 1px 4px rgba(0 0 0 / .25); transition: left .25s var(--spring); }
.switch.on { background: var(--ink); }
.switch.on i { left: 25px; }
.switch:disabled { opacity: .6; }
</style>
