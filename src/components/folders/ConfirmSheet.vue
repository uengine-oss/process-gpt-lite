<script setup>
// 한 번 더 묻는 창(휴지통으로 옮기기 · 지금 영구 삭제): 페이지 안의 창이라 녹화에도 남고, 휴대폰에서는 아래에서 올라온다.
// 브라우저의 confirm() 대신 — 무엇이 어떻게 되는지(누구에게서 사라지는지, 며칠 뒤 지워지는지, 되살릴 수 있는지)를 그대로 적는다.
import Icon from '../Icon.vue'

defineProps({
  title: String,
  lines: { type: Array, default: () => [] }, // the sentences under the title
  ok: { type: String, default: '확인' },
  danger: Boolean,
  busy: Boolean,
  error: String,
})
const emit = defineEmits(['ok', 'cancel'])
</script>

<template>
  <div class="cveil" data-test="confirm-sheet" @click.self="!busy && emit('cancel')">
    <div class="cbox glass" role="dialog" aria-modal="true" :aria-label="title">
      <header class="ch"><b>{{ title }}</b><span class="sp" /><button type="button" class="ic press" title="닫기" :disabled="busy" @click="emit('cancel')"><Icon name="close" :size="16" /></button></header>
      <div class="cb">
        <p v-for="(l, i) in lines" :key="i">{{ l }}</p>
        <p v-if="error" class="bad" role="alert">{{ error }}</p>
      </div>
      <footer class="cf">
        <button type="button" class="pill-btn" data-test="confirm-cancel" :disabled="busy" @click="emit('cancel')">취소</button>
        <button type="button" class="okb" :class="{ danger }" data-test="confirm-ok" :disabled="busy" @click="emit('ok')">{{ busy ? '하는 중…' : ok }}</button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.cveil { position: fixed; inset: 0; z-index: 60; background: rgba(20, 24, 32, .32); display: grid; place-items: center; padding: 24px; animation: fade-in .2s both; }
.cbox { width: min(480px, 100%); border-radius: 24px; overflow: hidden; box-shadow: 0 18px 60px rgba(0, 0, 0, .3); animation: pop-in .35s var(--spring) both; --regular-bg: var(--regular-solid-bg); background: var(--regular-solid-bg); }
.ch { display: flex; align-items: center; gap: 10px; min-height: 56px; padding: 8px 14px 8px 20px; border-bottom: 1px solid var(--hairline); font-size: 16px; }
.ch b { font-weight: 600; word-break: keep-all; overflow-wrap: anywhere; }
.sp { flex: 1; }
.ic { flex: none; width: 32px; height: 32px; border-radius: 16px; display: grid; place-items: center; background: var(--button-bg); }
.cb { padding: 14px 20px 6px; display: flex; flex-direction: column; gap: 8px; }
.cb p { margin: 0; font-size: 14px; line-height: 1.6; color: var(--text-primary); word-break: keep-all; overflow-wrap: anywhere; }
.cb p + p { color: var(--text-secondary); font-size: 13.5px; }
.cb .bad { color: var(--color-error); }
.cf { display: flex; justify-content: flex-end; gap: 10px; padding: 12px 16px 14px; }
.cf > * { height: 42px; padding: 0 18px; }
.okb { border-radius: 21px; font-size: 14.5px; font-weight: 600; background: var(--ink); color: var(--ink-inverse); }
.okb.danger { background: #c8372d; color: #fff; }
.okb:disabled { opacity: .6; }
@media (max-width: 560px) {
  .cveil { place-items: end stretch; padding: 0; }
  .cbox { width: 100%; border-radius: 22px 22px 0 0; padding-bottom: env(safe-area-inset-bottom); animation: sheet-up .28s var(--spring) both; }
  .cf > * { flex: 1; }
}
@keyframes sheet-up { from { transform: translateY(30px); opacity: 0; } to { transform: none; opacity: 1; } }
</style>
