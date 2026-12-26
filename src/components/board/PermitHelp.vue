<script setup>
// 「누가 할 수 있나요?」 — what can be done at this step, who may do it, why this person can't and what to do then (change process-board-case-flow,
// design.md D12). The rows are the server's (lib/boards/permits.js explainMay — the same table its own refusals read), for this person, now.
// Opened by its button (a press, Enter or Space) or by pressing a button that is off (open(action) — the panel at that action); Esc closes it and
// the focus goes back to what opened it. On a phone it is a sheet from the bottom.
import { ref, computed, nextTick, onMounted, onBeforeUnmount } from 'vue'
import { narrow } from '../../viewport.js'

const props = defineProps({ may: { type: Object, default: () => ({}) } })
const shown = ref(false)
const at = ref('')
const panel = ref(null)
const btn = ref(null)
let back = null
const rows = computed(() => Object.entries(props.may).filter(([, m]) => m?.label).map(([key, m]) => ({ key, ...m })))
const names = (m) => m.who.map((w) => ({ ...w, k: w.id || w.name }))

function open(action = '', from = null) {
  back = from || document.activeElement
  at.value = action
  shown.value = true
  nextTick(() => {
    const el = panel.value?.querySelector(action ? `[data-action="${CSS.escape(action)}"]` : '[data-help-head]') || panel.value
    el?.focus({ preventScroll: true })
    el?.scrollIntoView({ block: action ? 'center' : 'nearest' })
  })
}
function close() {
  if (!shown.value) return
  shown.value = false
  const to = back?.isConnected && back !== document.body ? back : btn.value
  back = null
  nextTick(() => to?.focus())
}
const toggle = () => (shown.value ? close() : open('', btn.value))
function onKey(e) {
  if (!shown.value) return
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close() }
  // (the sheet is over the page: Tab stays in it)
  else if (e.key === 'Tab' && narrow.value && panel.value) {
    const all = [...panel.value.querySelectorAll('button, [tabindex="0"]')], first = all[0], last = all.at(-1)
    if (e.shiftKey && (document.activeElement === first || !panel.value.contains(document.activeElement))) { e.preventDefault(); last?.focus() } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first?.focus() }
  }
}
onMounted(() => document.addEventListener('keydown', onKey, true))
onBeforeUnmount(() => document.removeEventListener('keydown', onKey, true))
defineExpose({ open, close })
</script>

<template>
  <div v-if="rows.length" class="ph">
    <button ref="btn" type="button" class="pb press" :aria-expanded="shown" aria-haspopup="dialog" data-testid="permit-help" @click="toggle">누가 할 수 있나요?</button>
    <Teleport to="body" :disabled="!narrow">
      <div v-if="shown" :class="{ veil: narrow }" @click.self="close">
        <section ref="panel" class="pp" :class="{ sheet: narrow, glass: !narrow }" role="dialog" :aria-modal="narrow ? 'true' : null" aria-label="누가 할 수 있나요?" tabindex="-1" data-testid="permit-panel">
          <header>
            <b data-help-head tabindex="-1">이 단계에서 할 수 있는 일</b>
            <button type="button" class="x press" aria-label="닫기" @click="close">✕</button>
          </header>
          <ul>
            <li v-for="m in rows" :key="m.key" tabindex="-1" :data-action="m.key" :data-ok="m.ok" :class="{ at: at === m.key }">
              <p class="r1"><b data-no-i18n>{{ m.label }}</b><span class="tag" :class="{ off: !m.ok }">{{ m.ok ? '할 수 있어요' : '지금은 할 수 없어요' }}</span></p>
              <p class="who">
                <template v-if="m.everyone">이 건을 볼 수 있는 사람 누구나</template>
                <template v-else-if="m.who.length"><span v-for="(p, i) in names(m)" :key="p.k"><template v-if="i"> · </template><b data-no-i18n>{{ p.name }}</b><template v-if="p.me">(나)</template> — <span data-no-i18n>{{ p.as }}</span></span></template>
                <template v-else>아직 아무도 없어요</template>
              </p>
              <p v-if="!m.ok" class="why" data-no-i18n>{{ [m.why, m.next].filter(Boolean).join(' ') }}</p>
            </li>
          </ul>
        </section>
      </div>
    </Teleport>
  </div>
</template>

<style scoped>
.ph { display: contents; }
.pb { align-self: flex-start; height: 34px; padding: 0 12px; border-radius: 17px; font-size: 13px; color: var(--text-secondary); text-decoration: underline; text-underline-offset: 3px; }
.pb:focus-visible { outline: 2px solid var(--ink); }
.pp { border-radius: 20px; padding: 12px 14px; display: flex; flex-direction: column; gap: 8px; outline: none; }
header { display: flex; align-items: center; justify-content: space-between; gap: 8px; font-size: 14px; }
header b { outline: none; }
.x { width: 32px; height: 32px; border-radius: 16px; font-size: 13px; color: var(--text-secondary); background: var(--button-bg); }
ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; }
/* (clear of the floating bars above and below) */
header b, li { scroll-margin: 110px 0 150px; }
li { padding: 9px 8px; border-top: 1px solid var(--hairline); border-radius: 0; outline: none; }
li.at { background: var(--field-bg); border-radius: 14px; border-top-color: transparent; box-shadow: inset 0 0 0 1.5px var(--ink); }
li p { margin: 0; font-size: 13.5px; line-height: 1.5; }
.r1 { display: flex; flex-wrap: wrap; align-items: center; gap: 2px 8px; }
.r1 b { font-weight: 600; font-size: 14px; }
.tag { font-size: 11.5px; padding: 1px 8px; border-radius: 9px; background: color-mix(in srgb, var(--color-success, #3bb98a) 18%, transparent); color: var(--text-primary); }
.tag.off { background: var(--button-bg); color: var(--text-secondary); }
.who { color: var(--text-secondary); }
.who b { font-weight: 500; color: var(--text-primary); }
.why { color: var(--text-primary); }
.veil { position: fixed; inset: 0; z-index: 220; background: rgba(0 0 0 / .35); display: flex; align-items: flex-end; }
.sheet { width: 100%; max-height: 78vh; overflow-y: auto; box-sizing: border-box; border-radius: 24px 24px 0 0; background: linear-gradient(var(--regular-solid-bg), var(--regular-solid-bg)), var(--bubble-agent-bg); padding: 16px 16px calc(16px + env(safe-area-inset-bottom)); }
</style>
