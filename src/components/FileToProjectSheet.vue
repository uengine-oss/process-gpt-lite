<script setup>
// 「프로젝트로 보내기」 of the picked files (FileSelectBar.vue — change file-multi-select, spec file-multi-select 「고른 파일을 내 프로젝트로
// 보낸다」, server lib/fileSend.js): 「새 프로젝트로」, then the person's own projects (newest first, a find box) — not the one on screen;
// picked, what happens in words: copies go into that project's room, the files stay where they are; the people who read that room (its
// invited and accepted members) are named, and a box to tick says it is seen (the server refuses without it — 409 confirm_members).
// Sent: the bar says where they went, and what was left out.
// 글도 (change multi-select-messages): picked words go with the files as one context — one document of the words in the chat's order (who wrote
// each) in the project's room, the files' copies after it (server lib/fileSend.js toProject · lib/pickedWords.js).
import { computed, ref, onMounted, nextTick } from 'vue'
import Icon from './Icon.vue'
import { useApp } from '../stores/app.js'
import { ro } from '../josa.js'
import { leftOutText, isWords, pickedText } from '../fileSelectRules.js'

const props = defineProps({ msgs: { type: Array, default: () => [] } })
const emit = defineEmits(['close', 'new', 'sent'])
const app = useApp()
const step = ref('pick')
const data = ref(null)
const loadErr = ref('')
const find = ref('')
const picked = ref(null)
const people = ref([])
const ok = ref(false)
const busy = ref(false)
const err = ref('')
const sheet = ref(null)
const here = computed(() => (app.active?.kind === 'project' ? String(app.activeId) : ''))
const projects = computed(() => {
  const all = (data.value?.projects || []).filter((p) => String(p.id) !== here.value)
  const w = find.value.trim().toLowerCase()
  // (plain text, to find a row in a long list — never a reading of what anyone means)
  return w ? all.filter((p) => String(p.title || '').toLowerCase().includes(w)) : all
})
// (a message in words: 「AI」 or 「나」 and its first line — the chat's order)
const firstLine = (m) => { const t = String(m.content?.text || '').split('\n').map((l) => l.replace(/^#{1,6}\s*/, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim()).find(Boolean) || ''; return t.length > 40 ? `${t.slice(0, 39)}…` : t }
const words = computed(() => props.msgs.some(isWords))
const names = computed(() => props.msgs.map((m) => (isWords(m) ? `${m.role === 'agent' ? 'AI' : m.content?.by?.name || '나'} · ${firstLine(m)}` : m.content?.name)).filter(Boolean))
const what = computed(() => pickedText(props.msgs))
const head = computed(() => (picked.value ? `「${picked.value.title}」${ro(picked.value.title)} ${words.value ? what.value : `파일 ${names.value.length}개`}를 보내요` : ''))
const whoText = computed(() => people.value.map((p) => p.name || '이름 없음').join(', '))
const canGo = computed(() => !!picked.value && !busy.value && (!people.value.length || ok.value))
async function load() {
  loadErr.value = ''
  try { data.value = await app.fileProjectTargets() } catch (e) { loadErr.value = e.message }
}
onMounted(() => { nextTick(() => sheet.value?.focus()); load() })
function choose(p) { picked.value = p; people.value = p.people || []; ok.value = false; err.value = ''; step.value = 'confirm'; nextTick(() => sheet.value?.focus()) }
function back() { step.value = 'pick'; err.value = ''; picked.value = null }
async function send() {
  if (!canGo.value) return
  busy.value = true; err.value = ''
  try {
    const r = await app.sendFilesToProject(props.msgs.map((m) => m.id), { project: picked.value.id, membersOk: ok.value })
    emit('sent', { ...r, leftOut: leftOutText(r.skipped || []) })
  } catch (e) {
    // people came into the project meanwhile: named now, and the box to tick
    if (e.code === 'confirm_members' && Array.isArray(e.members)) { people.value = e.members; ok.value = false }
    err.value = e.message
  } finally { busy.value = false }
}
</script>

<template>
  <Teleport to="body">
    <div class="veil" data-test="send-project-veil" @click.self="emit('close')">
      <div ref="sheet" class="sheet glass blur-in" role="dialog" aria-modal="true" aria-label="프로젝트로 보내기" tabindex="-1" data-test="send-project" :data-step="step" @keydown.esc.stop.prevent="emit('close')">
        <header>
          <button v-if="step === 'confirm'" class="x press" aria-label="뒤로" data-test="send-project-back" @click="back"><Icon name="back" :size="17" /></button>
          <div class="hd">
            <h2>{{ step === 'confirm' ? '보내기 전에 확인해 주세요' : '프로젝트로 보내기' }}</h2>
            <p class="sub">{{ words ? `고른 ${what}` : `고른 파일 ${names.length}개` }}</p>
          </div>
          <button class="x press" aria-label="닫기" data-test="send-project-close" @click="emit('close')"><Icon name="close" :size="17" /></button>
        </header>

        <template v-if="step === 'pick'">
          <button class="opt new press" data-test="send-project-new" @click="emit('new')">
            <span class="ic"><Icon name="plus" :size="17" /></span><span class="nm"><b>새 프로젝트로</b><small>{{ words ? '고른 글과 파일을 한 맥락으로 담아 새 프로젝트를 시작해요' : '고른 파일을 담아 새 프로젝트를 시작해요' }}</small></span>
          </button>
          <p v-if="loadErr" class="err" role="alert" data-test="send-project-load-error">{{ loadErr }}</p>
          <p v-else-if="!data" class="wait shimmer-text" role="status">프로젝트를 불러오는 중…</p>
          <template v-else>
            <label v-if="(data.projects || []).length > 6" class="find"><Icon name="search" :size="14" /><input v-model="find" placeholder="프로젝트 찾기" aria-label="프로젝트 찾기" autocomplete="off" data-test="send-project-find" /></label>
            <div class="list scroll" role="listbox" aria-label="보낼 프로젝트">
              <button v-for="p in projects" :key="p.id" class="opt press" role="option" aria-selected="false" data-test="send-project-option" :data-project="p.id" @click="choose(p)">
                <span class="ic"><Icon name="folder" :size="16" /></span>
                <span class="nm"><b data-no-i18n>{{ p.title || '제목 없는 프로젝트' }}</b><small v-if="p.people?.length">함께 보는 사람 {{ p.people.length }}명</small><small v-else>나만 보는 프로젝트</small></span>
              </button>
              <p v-if="!projects.length" class="none" data-test="send-project-none">{{ find.trim() ? `「${find.trim()}」와 맞는 프로젝트가 없어요.` : '보낼 다른 프로젝트가 없어요. 「새 프로젝트로」로 시작해 보세요.' }}</p>
            </div>
          </template>
        </template>

        <template v-else-if="step === 'confirm'">
          <p class="headline" data-test="send-project-head">{{ head }}</p>
          <ul class="files" data-test="send-project-files"><li v-for="(x, i) in names" :key="i" data-no-i18n>{{ x }}</li></ul>
          <p v-if="words" class="note" data-test="send-project-words-note">글은 차례대로 문서 하나(「고른 맥락」)로, 파일은 사본으로 들어가요 · 원래 자리의 것은 그대로 있어요</p>
          <p v-else class="note">프로젝트에는 사본이 들어가요 · 원래 파일은 이 자리에 그대로 있어요</p>
          <div v-if="people.length" class="people" data-test="send-project-people">
            <p><b data-no-i18n>{{ whoText }}</b></p>
            <p>{{ words ? '이 프로젝트를 함께 보는 사람이에요. 이 사람들도 고른 글과 파일을 보게 돼요.' : '이 프로젝트를 함께 보는 사람이에요. 이 사람들도 이 파일을 보게 돼요.' }}</p>
            <label class="ok"><input v-model="ok" type="checkbox" data-test="send-project-ok" /> 확인했어요</label>
          </div>
        </template>

        <p v-if="err" class="err" role="alert" data-test="send-project-error">{{ err }}</p>
        <footer v-if="step === 'confirm'">
          <button class="go press" :disabled="!canGo" data-test="send-project-go" @click="send">{{ busy ? '보내는 중…' : '보내기' }}</button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.veil { position: fixed; inset: 0; z-index: 200; background: rgba(0, 0, 0, .28); display: grid; place-items: center; padding: 16px; }
.sheet { width: min(440px, 100%); min-width: 0; box-sizing: border-box; max-height: min(80vh, 660px); max-height: min(80dvh, 660px); border-radius: 26px; padding: 16px 16px 14px;
  display: flex; flex-direction: column; gap: 10px; background: var(--regular-solid-bg, var(--bubble-agent-bg)); box-shadow: var(--shadow-card); color: var(--text-primary); }
.sheet:focus { outline: none; }
header { display: flex; align-items: flex-start; gap: 8px; }
.hd { flex: 1; min-width: 0; }
h2 { margin: 2px 0 0; font-size: 17px; font-weight: 600; }
.sub { margin: 3px 0 0; font-size: 12.5px; color: var(--text-secondary); }
.x { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: var(--field-bg); flex: none; color: var(--text-primary); }
.find { display: flex; align-items: center; gap: 6px; height: 38px; padding: 0 12px; border-radius: 12px; background: var(--field-bg); border: 1px solid var(--hairline); color: var(--text-secondary); }
.find input { flex: 1; min-width: 0; border: 0; background: transparent; outline: 0; color: var(--text-primary); font: inherit; font-size: 14px; }
.list { flex: 1; min-height: 80px; overflow: auto; display: flex; flex-direction: column; gap: 2px; }
.opt { display: flex; align-items: center; gap: 10px; width: 100%; padding: 8px; border-radius: 14px; text-align: left; color: var(--text-primary); }
.opt:hover { background: var(--cell-bg, rgba(127, 127, 127, .1)); }
.opt.new { border: 1px dashed var(--hairline); }
.ic { width: 34px; height: 34px; border-radius: 11px; display: grid; place-items: center; flex: none; background: var(--field-bg); }
.nm { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.nm b { font-size: 14px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.nm small { font-size: 12px; color: var(--text-secondary); }
.none, .wait { font-size: 13px; color: var(--text-secondary); margin: 8px 4px; }
.headline { margin: 0; font-size: 14.5px; font-weight: 600; overflow-wrap: anywhere; }
.files { margin: 0; padding: 8px 12px 8px 28px; border-radius: 14px; background: var(--cell-bg, rgba(127, 127, 127, .08)); font-size: 13px; line-height: 1.5; max-height: 140px; overflow: auto; overflow-wrap: anywhere; }
.note { margin: 0; font-size: 12.5px; color: var(--text-secondary); line-height: 1.45; }
.people { padding: 10px 12px; border-radius: 14px; border: 1px solid var(--hairline); font-size: 13px; line-height: 1.45; display: flex; flex-direction: column; gap: 4px; }
.people p { margin: 0; overflow-wrap: anywhere; }
.ok { display: inline-flex; align-items: center; gap: 6px; font-weight: 600; }
.err { margin: 0; color: var(--color-error, #c62828); font-size: 12.5px; overflow-wrap: anywhere; }
footer { display: flex; justify-content: flex-end; }
.go { height: 40px; padding: 0 20px; border-radius: 20px; background: var(--text-primary); color: var(--ink-inverse, #fff); font-size: 14.5px; font-weight: 600; }
.go:disabled { opacity: .45; }
@media (max-width: 760px) {
  .veil { place-items: end stretch; padding: 0; }
  .sheet { width: 100%; max-height: 86vh; max-height: 86dvh; border-radius: 24px 24px 0 0; padding: 16px 16px calc(14px + env(safe-area-inset-bottom, 0px)); }
}
</style>
