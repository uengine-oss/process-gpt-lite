<script setup>
// 「포크하기」 asked once (spec openspec/changes/project-fork-thread specs/project-room 「포크하기」, server lib/projectForks.js create): a working
// copy of the project's folder as it is now, with a sub-room of its own — from a message of the room (its menu: AnswerShareSheet.vue) or
// from the room's bar (components/ForkBar.vue). One press of 「만들기」 is one working copy (its key); made, its sub-room opens.
import { ref, computed, onMounted, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import { useApp } from '../stores/app.js'
import { topicPath } from '../projectTopics.js'
import { newKey } from '../projectForks.js'

const app = useApp()
const router = useRouter()
const ask = app.forkSheet
const threadId = ask?.threadId || null
const from = ask?.from || null
const project = computed(() => app.projects.find((p) => p.id === threadId) || null)
const myName = computed(() => app.me?.user?.name || '')
const title = ref('')
const busy = ref(false)
const err = ref('')
// (the same press, sent again after a failure of the line: the same key — the server gives back the one it made)
const key = newKey()
const quote = computed(() => {
  // (markdown's marks out of the one-line quote — not `_`: file names keep theirs, 제안서_목차.md)
  const t = String(from?.text || '').replace(/[#*`>|]/g, '').replace(/\s+/g, ' ').trim()
  return t.length > 90 ? `${t.slice(0, 89)}…` : t
})
const sheet = ref(null)
const input = ref(null)
const close = () => { app.forkSheet = null }
onMounted(async () => { await nextTick(); (input.value || sheet.value)?.focus?.() })
async function make() {
  if (busy.value || !threadId) return
  busy.value = true; err.value = ''
  try {
    const f = await app.makeFork(threadId, { from: from?.id || null, title: title.value.trim(), key })
    close()
    router.push(topicPath(threadId, f.conv))
  } catch (e) { err.value = e.message || '작업본을 만들지 못했어요. 다시 눌러 주세요.' } finally { busy.value = false }
}
</script>

<template>
  <Teleport to="body">
    <div v-if="threadId" class="veil" data-test="fork-veil" @click.self="close">
      <div ref="sheet" class="sheet glass blur-in" role="dialog" aria-modal="true" aria-label="포크하기" tabindex="-1" data-test="fork-sheet" @keydown.esc.stop.prevent="close">
        <header>
          <span class="ic"><Icon name="branch" :size="18" /></span>
          <div class="hd">
            <h2>내 작업본 만들기</h2>
            <p class="sub"><span v-if="project?.title" data-no-i18n>{{ project.title }}</span><template v-else>프로젝트</template></p>
          </div>
          <button class="x press" aria-label="닫기" data-test="fork-close" @click="close"><Icon name="close" :size="17" /></button>
        </header>
        <p v-if="quote" class="from" data-test="fork-from"><small>포크한 지점</small><span data-no-i18n>「{{ quote }}」</span></p>
        <ul class="says">
          <li>프로젝트 지식의 지금 내용으로 내 작업본을 만들고, 따로 이야기할 하위 방이 열려요.</li>
          <li>하위 방에서 AI가 고친 파일은 작업본에만 쌓여요 · 프로젝트 지식은 병합할 때까지 그대로예요.</li>
          <li v-if="quote">하위 방의 첫 질문에는 포크한 지점까지의 프로젝트 대화가 참고로 함께 가요.</li>
        </ul>
        <label class="name">
          <small>작업본 이름</small>
          <input ref="input" v-model="title" maxlength="60" :placeholder="`${myName || '나'}의 작업본`" data-test="fork-title" @keydown.enter.prevent="make" />
        </label>
        <p v-if="err" class="err" data-test="fork-error">{{ err }}</p>
        <footer>
          <button class="no press" data-test="fork-cancel" @click="close">취소</button>
          <button class="go press" :disabled="busy" data-test="fork-make" @click="make"><Icon name="branch" :size="15" /> {{ busy ? '만드는 중…' : '만들기' }}</button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.veil { position: fixed; inset: 0; z-index: 200; background: rgba(0, 0, 0, .28); display: grid; place-items: center; padding: 16px; }
.sheet { width: min(440px, 100%); min-width: 0; box-sizing: border-box; max-height: min(80vh, 600px); max-height: min(80dvh, 600px); overflow: auto; border-radius: 26px; padding: 16px 16px 14px;
  display: flex; flex-direction: column; gap: 12px; background: var(--regular-solid-bg, var(--bubble-agent-bg)); box-shadow: var(--shadow-card); color: var(--text-primary); }
.sheet:focus { outline: none; }
header { display: flex; align-items: flex-start; gap: 10px; }
.ic { width: 34px; height: 34px; border-radius: 17px; display: grid; place-items: center; background: var(--field-bg); flex: none; }
.hd { flex: 1; min-width: 0; }
h2 { margin: 2px 0 0; font-size: 17px; font-weight: 600; }
.sub { margin: 3px 0 0; font-size: 12.5px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.x { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: var(--field-bg); flex: none; color: var(--text-primary); }
.from { margin: 0; display: flex; flex-direction: column; gap: 3px; padding: 10px 12px; border-radius: 14px; background: var(--field-bg); font-size: 13.5px; line-height: 1.45; }
.from small { font-size: 11.5px; color: var(--text-secondary); }
.says { margin: 0; padding-left: 18px; display: flex; flex-direction: column; gap: 4px; font-size: 13px; color: var(--text-secondary); line-height: 1.45; }
.name { display: flex; flex-direction: column; gap: 5px; }
.name small { font-size: 12px; color: var(--text-secondary); }
.name input { height: 40px; padding: 0 12px; border-radius: 12px; border: 0; background: var(--field-bg); color: var(--text-primary); font-size: 14.5px; }
.err { margin: 0; color: var(--color-error, #c62828); font-size: 12.5px; overflow-wrap: anywhere; }
footer { display: flex; justify-content: flex-end; gap: 8px; }
.no { height: 40px; padding: 0 16px; border-radius: 20px; background: var(--field-bg); color: var(--text-primary); font-size: 14.5px; }
.go { display: inline-flex; align-items: center; gap: 6px; height: 40px; padding: 0 18px; border-radius: 20px; background: var(--text-primary); color: var(--ink-inverse, #fff); font-size: 14.5px; font-weight: 600; }
.go:disabled { opacity: .6; }
@media (max-width: 760px) {
  .veil { place-items: end stretch; padding: 0; }
  .sheet { width: 100%; max-height: 86vh; max-height: 86dvh; border-radius: 24px 24px 0 0; padding: 16px 16px calc(14px + env(safe-area-inset-bottom, 0px)); }
}
</style>
