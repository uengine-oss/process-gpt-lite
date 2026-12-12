<script setup>
// 프로젝트 이름 바꾸기 (2026-12-12 대시보드 · PO 피드백 — change multi-select-messages: 「프로젝트 제목은 산출물 버튼 누르면 수정할 수 있어야함. 혹은
// 왼편에 제목 목록에 나올때 길게 누르면 수정 가능하거나 (pc에선??)」 — spec project-room). Opened from the project's box under the 산출물 button
// (ArtifactStack.vue — 「이름 바꾸기」 beside the name) and from the project's row in the list (ProjectList.vue — held on a phone, right-clicked
// or its ⋯ on a computer: 「이름 바꾸기」 in its menu, RoomTrash.vue). Only the project's owner has it (the server checks: PATCH /threads/:id —
// lib/projectTitle.js rename). 저장 · Enter saves; 취소 · Esc · outside closes with nothing changed; the focus goes back where it was.
import { ref, computed, onMounted, nextTick } from 'vue'
import Icon from './Icon.vue'
import { useApp } from '../stores/app.js'
import { ro } from '../josa.js'

const app = useApp()
const ask = computed(() => app.projectRename)
const MAX = 40
const name = ref(String(ask.value?.title || ''))
const busy = ref(false)
const err = ref('')
const input = ref(null)
const from = ask.value?.from || null
const clean = (s) => String(s || '').replace(/\s+/g, ' ').trim()
const canSave = computed(() => !!clean(name.value) && clean(name.value) !== clean(ask.value?.title) && !busy.value)
function close() {
  app.projectRename = null
  if (from?.isConnected) from.focus?.({ preventScroll: true })
}
onMounted(async () => { await nextTick(); input.value?.focus(); input.value?.select() })
async function save() {
  if (!canSave.value) { if (!clean(name.value)) err.value = '프로젝트 이름을 적어 주세요.'; return }
  busy.value = true; err.value = ''
  try {
    const r = await app.renameProject(ask.value.id, clean(name.value))
    const t = r.thread?.title || clean(name.value)
    app.notice = { text: `프로젝트 이름을 「${t}」${ro(t)} 바꿨어요`, tone: 'ok' }
    close()
  } catch (e) { err.value = e.message || '이름을 바꾸지 못했어요. 다시 해 주세요.' } finally { busy.value = false }
}
</script>

<template>
  <Teleport to="body">
    <div class="veil" data-test="project-rename-veil" @click.self="close">
      <form class="sheet glass blur-in" role="dialog" aria-modal="true" aria-label="프로젝트 이름 바꾸기" data-test="project-rename" @submit.prevent="save" @keydown.esc.stop.prevent="close">
        <header>
          <span class="ic"><Icon name="edit" :size="17" /></span>
          <h2>프로젝트 이름 바꾸기</h2>
          <button type="button" class="x press" aria-label="닫기" data-test="project-rename-close" @click="close"><Icon name="close" :size="16" /></button>
        </header>
        <label class="fd"><span class="sr">새 이름</span>
          <input ref="input" v-model="name" :maxlength="MAX" autocomplete="off" enterkeyhint="done" data-test="project-rename-input" data-no-i18n :disabled="busy" @input="err = ''" />
        </label>
        <small class="hint">{{ [...name].length }} / {{ MAX }} · 목록 · 방 · 지식의 작업본 이름이 함께 바뀌어요</small>
        <p v-if="err" class="err" role="alert" data-test="project-rename-error">{{ err }}</p>
        <footer>
          <button type="button" class="sub press" data-test="project-rename-cancel" @click="close">취소</button>
          <button type="submit" class="go press" :disabled="!canSave" data-test="project-rename-save">{{ busy ? '바꾸는 중…' : '저장' }}</button>
        </footer>
      </form>
    </div>
  </Teleport>
</template>

<style scoped>
.veil { position: fixed; inset: 0; z-index: 210; background: rgba(0, 0, 0, .28); display: grid; place-items: center; padding: 16px; }
.sheet { width: min(420px, 100%); min-width: 0; box-sizing: border-box; border-radius: 24px; padding: 16px; display: flex; flex-direction: column; gap: 10px;
  background: var(--regular-solid-bg, var(--bubble-agent-bg)); box-shadow: var(--shadow-card); color: var(--text-primary); }
header { display: flex; align-items: center; gap: 10px; }
header h2 { flex: 1; margin: 0; font-size: 17px; font-weight: 600; }
.ic { width: 34px; height: 34px; border-radius: 12px; display: grid; place-items: center; background: var(--field-bg); flex: none; }
.x { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: var(--field-bg); color: var(--text-primary); flex: none; }
.fd input { width: 100%; box-sizing: border-box; height: 46px; border-radius: 14px; border: 1px solid rgba(127, 127, 127, .3); background: var(--field-bg); color: var(--text-primary); padding: 0 14px; font-size: 16px; outline: 0; }
.fd input:focus { border-color: var(--color-info, #2a78d6); }
.sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
.hint { font-size: 12px; color: var(--text-secondary); }
.err { margin: 0; color: var(--color-error, #c62828); font-size: 13px; }
footer { display: flex; justify-content: flex-end; gap: 8px; }
footer button { height: 42px; padding: 0 18px; border-radius: 21px; font-size: 15px; font-weight: 600; }
.go { background: var(--text-primary); color: var(--regular-solid-bg, #fff); }
.go:disabled { opacity: .45; }
.sub { background: rgba(127, 127, 127, .14); color: var(--text-primary); font-weight: 500; }
@media (max-width: 760px) {
  .veil { place-items: end stretch; padding: 0; }
  .sheet { width: 100%; border-radius: 24px 24px 0 0; padding: 16px 16px calc(14px + env(safe-area-inset-bottom, 0px)); }
}
</style>
