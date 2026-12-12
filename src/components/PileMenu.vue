<script setup>
// The files' pile's own menu (2026-12-10 휴대폰 녹화: 「전체를 통으로 누르면 길게 눌렀을 때도 다운받기도 해야 해요」 — change artifacts-download-all,
// spec chat-artifacts 「산출물을 한꺼번에 zip 하나로 내려받는다」): the closed pile held on a phone, right-clicked · Shift+F10 on a computer
// (ArtifactStack.vue) — the same look and keys as a file's menu (FileCardMenu.vue · FolderMenu.vue).
//   펼치기 · 접기   what pressing the pile does
//   모두 공유       the share picker with all of them (as the box's 「모두 공유」)
//   모두 내려받기   all of them as one zip (src/artifactsZip.js — the pile says how it goes, beside it)
import { ref, onMounted, nextTick } from 'vue'
import Icon from './Icon.vue'
import { menuKeys } from '../menuKeys.js'

// caption: 「이 프로젝트의 산출물」 … · count: the files · open: the box is open now · from: where the focus goes back (none after a long press)
const props = defineProps({ caption: { type: String, default: '산출물' }, count: { type: Number, default: 0 }, open: Boolean, from: { type: Object, default: null } })
const emit = defineEmits(['close', 'toggle', 'share', 'download'])
const sheet = ref(null)
function close(back = false) {
  emit('close')
  if (back && props.from?.isConnected) props.from.focus?.({ preventScroll: true })
}
const pick = (what) => { emit(what); close() }
onMounted(async () => { await nextTick(); (sheet.value?.querySelector('[role="menuitem"]') || sheet.value)?.focus?.() })
</script>

<template>
  <Teleport to="body">
    <div class="veil" data-test="pile-menu-veil" @click.self="close(true)">
      <div ref="sheet" class="sheet glass blur-in" role="dialog" aria-modal="true" aria-label="산출물 메뉴" tabindex="-1" data-test="pile-menu" @keydown.esc.stop.prevent="close(true)">
        <header>
          <div class="hd">
            <h2>산출물</h2>
            <p class="sub">{{ caption }} {{ count }}개</p>
          </div>
          <button class="x press" aria-label="닫기" data-test="pile-menu-close" @click="close(true)"><Icon name="close" :size="17" /></button>
        </header>
        <div class="menu menu-scroll" role="menu" @keydown="menuKeys">
          <button class="mi press" role="menuitem" data-test="pile-menu-open" @click="pick('toggle')">
            <span class="ic"><Icon :name="open ? 'shrink' : 'expand'" :size="18" /></span>
            <span class="mt"><b>{{ open ? '접기' : '펼치기' }}</b><small>{{ open ? '펼친 산출물을 닫아요' : '산출물을 펼쳐서 봐요' }}</small></span>
          </button>
          <button class="mi press" role="menuitem" data-test="pile-menu-share" @click="pick('share')">
            <span class="ic"><Icon name="team" :size="18" /></span><span class="mt"><b>모두 공유</b><small>팀원을 골라 이 파일들을 보내요</small></span><Icon name="chevron" :size="14" />
          </button>
          <button class="mi press" role="menuitem" data-test="pile-menu-download" @click="pick('download')">
            <span class="ic"><Icon name="down" :size="18" /></span><span class="mt"><b>모두 내려받기</b><small>zip 파일 하나로 기기에 저장해요</small></span>
          </button>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* (a file's menu's look — FileCardMenu.vue · FolderMenu.vue: a dialog on a computer, a sheet from the bottom on a phone) */
.veil { position: fixed; inset: 0; z-index: 200; background: rgba(0, 0, 0, .28); display: grid; place-items: center; padding: 16px; }
.sheet { width: min(420px, 100%); min-width: 0; box-sizing: border-box; max-height: min(80vh, 640px); max-height: min(80dvh, 640px); overflow: auto; border-radius: 26px; padding: 16px 16px 14px;
  display: flex; flex-direction: column; gap: 8px; background: var(--regular-solid-bg, var(--bubble-agent-bg)); box-shadow: var(--shadow-card); color: var(--text-primary); }
.sheet:focus { outline: none; }
header { display: flex; align-items: flex-start; gap: 8px; }
.hd { flex: 1; min-width: 0; }
h2 { margin: 2px 0 0; font-size: 17px; font-weight: 600; }
.sub { margin: 3px 0 0; font-size: 12.5px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.x { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: var(--field-bg); flex: none; color: var(--text-primary); }
.menu { display: flex; flex-direction: column; gap: 2px; min-height: 0; }
.mi { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 7px 10px; border-radius: 16px; text-align: left; color: var(--text-primary); }
.mi:hover { background: var(--cell-bg, rgba(127, 127, 127, .1)); }
.ic { width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; flex: none; background: var(--field-bg); }
.mt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.mt b { font-size: 14.5px; font-weight: 600; overflow-wrap: anywhere; }
.mt small { font-size: 12px; color: var(--text-secondary); line-height: 1.35; overflow-wrap: anywhere; }
@media (max-width: 760px) {
  .veil { place-items: end stretch; padding: 0; }
  .sheet { width: 100%; max-height: 86vh; max-height: 86dvh; border-radius: 24px 24px 0 0; padding: 16px 16px calc(14px + env(safe-area-inset-bottom, 0px)); }
}
</style>
