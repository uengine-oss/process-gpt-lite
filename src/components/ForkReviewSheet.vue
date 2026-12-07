<script setup>
// A working copy's changes in one sheet (spec openspec/changes/project-fork-thread specs/project-room, server lib/projectForks.js):
// - mode 'request' (its person, 「병합 요청」): the changed files and a line to say what it is → 「병합 요청 보내기」. Nothing changed: said, not sent.
// - mode 'review' (anyone of the project — from the room's request card, the sub-room's 「검토」, a notice): the changed files, a file's two
//   sides (where the copy left the project · the copy's), and for the project's owner 「병합」 · 「돌려보내기」 (with why). A request whose
//   copy changed after it was asked is said so (the merge is refused then too).
// - a conflict (the owner, 「충돌」): each file's side — 「프로젝트 것」 · 「작업본 것」 (both shown) — then 「이어서 병합」, or 「AI에게 맡기기」, or
//   「그만두기」 (back to the request; the project folder was never changed).
// - a handed folder's copy (openspec/changes/project-folder-view-handover): the files it changed outside its folder, said first. Its maker gets
//   「범위 밖 변경 되돌리기」 here (server lib/projectForks.js revertOutside) and may ask all the same — the request names them. The owner's
//   「병합」 keeps to the folder (it is off while they are there); 「범위 밖까지 병합…」 asks once more with the paths, then merges them too
//   (POST …/merge {includeOutOfScope: true} — 12-08 feedback). The folder's attributes file never goes in that way (outsideNever).
import { ref, computed, onMounted, nextTick } from 'vue'
import Icon from './Icon.vue'
import PersonAvatar from './PersonAvatar.vue'
import { useApp } from '../stores/app.js'
import { api } from '../api.js'
import { roleIn, stateText, stateTone } from '../projectForks.js'

const app = useApp()
const ask = app.forkReview
const threadId = ask?.threadId || null
const forkId = ask?.forkId || null
const mode = ref(ask?.mode || 'review')
const thread = computed(() => app.projects.find((p) => p.id === threadId) || null)
const meId = computed(() => app.me?.user?.id || null)
const data = ref(null)
const err = ref('')
const busy = ref('')
const note = ref('')
const back = ref(false)        // 「돌려보내기」: its why asked first
const wide = ref(false)        // 「범위 밖까지 병합…」: the paths shown once more, then 「범위 밖까지 병합」
const open = ref(null)         // the file whose two sides are shown: {path, binary, base, head} | conflict {path, project, fork}
const choices = ref({})        // conflict: path → 'project' | 'fork'
const fork = computed(() => data.value?.fork || null)
const who = computed(() => roleIn(fork.value, thread.value, meId.value))
// a conflict's sides are the owner's to pick (the server answers only them); anyone else sees the copy's changes and that it waits
const conflicted = computed(() => fork.value?.status === 'conflicted' && who.value.owner && !!data.value?.conflicts?.length)
const canMerge = computed(() => who.value.owner && (fork.value?.status === 'requested' || (fork.value?.status === 'working' && (who.value.creator || fork.value?.user?.left))))
const canReturn = computed(() => who.value.owner && fork.value?.status === 'requested' && !who.value.creator)
// 「범위 밖 변경 되돌리기」: the copy's maker (server may 'revert'), while it works or waits for its merge
const canRevert = computed(() => !!data.value?.outside?.length && who.value.creator && !fork.value?.user?.left && ['working', 'requested'].includes(fork.value?.status))
// 「범위 밖까지 병합…」: the owner, who may merge it, while it changed files outside its folder — none of them one that never goes in
const outsideN = computed(() => data.value?.outside?.length || 0)
const canWiden = computed(() => canMerge.value && outsideN.value > 0 && !data.value?.outsideNever?.length)
const allChosen = computed(() => (data.value?.conflicts || []).every((c) => choices.value[c.path]))
const CHANGE = { A: '새 파일', M: '고침', D: '지움' }
const sheet = ref(null)
const close = () => { app.forkReview = null }
const path = (p) => `/threads/${threadId}/forks/${forkId}${p}`
async function load() {
  err.value = ''
  try { data.value = await api(path('/review')) } catch (e) { err.value = e.message }
}
onMounted(async () => { await load(); await nextTick(); sheet.value?.focus?.() })
async function show(c) {
  if (open.value?.path === c.path) { open.value = null; return }
  try {
    open.value = conflicted.value ? { conflict: true, ...(await api(path(`/conflict?path=${encodeURIComponent(c.path)}`))) } : await api(path(`/diff?path=${encodeURIComponent(c.path)}`))
  } catch (e) { err.value = e.message }
}
// one action, then the sheet shows what it came to (or closes when there is nothing more to do here)
async function act(name, body = undefined, { closeAfter = false } = {}) {
  if (busy.value) return
  busy.value = name; err.value = ''
  try {
    const f = await api(path(`/${name}`), { method: 'POST', body })
    app.forkUpdated(threadId, f)
    if (closeAfter || ['merged', 'discarded'].includes(f.status)) { close(); return }
    back.value = false; wide.value = false
    await load()
    if (name === 'request' || name === 'return' || name === 'withdraw') close()
  } catch (e) { err.value = e.message || '하지 못했어요. 다시 눌러 주세요.' } finally { busy.value = '' }
}
const sendRequest = () => act('request', { note: note.value.trim() })
const doMerge = () => act('merge')
const doMergeWide = () => (wide.value ? act('merge', { includeOutOfScope: true }) : (wide.value = true, back.value = false))
const doReturn = () => (back.value ? act('return', { note: note.value.trim() }) : (back.value = true))
const doChoose = () => act('choose', { choices: choices.value })
const doAgent = () => act('agent')
const doAbort = () => act('abort')
const doRevert = () => act('revert-outside')
const head = computed(() => (mode.value === 'request' ? '병합 요청' : conflicted.value ? '충돌 풀기' : '작업본 검토'))
</script>

<template>
  <Teleport to="body">
    <div v-if="threadId && forkId" class="veil" data-test="fork-review-veil" @click.self="close">
      <div ref="sheet" class="sheet glass blur-in" role="dialog" aria-modal="true" :aria-label="head" tabindex="-1" data-test="fork-review" :data-mode="mode" @keydown.esc.stop.prevent="close">
        <header>
          <span class="ic"><Icon name="branch" :size="18" /></span>
          <div class="hd">
            <h2>{{ head }}</h2>
            <p v-if="fork" class="sub"><span data-no-i18n>{{ fork.title }}</span> · <PersonAvatar :id="fork.user?.id" :name="fork.user?.name" size="xs" /> <span data-no-i18n>{{ fork.user?.name }}{{ fork.user?.left ? ' (나감)' : '' }}</span>
              · <i class="st" :class="stateTone(fork.status)" data-test="fork-review-state">{{ stateText(fork.status) }}</i></p>
          </div>
          <button class="x press" aria-label="닫기" data-test="fork-review-close" @click="close"><Icon name="close" :size="17" /></button>
        </header>

        <p v-if="!data && !err" class="wait shimmer-text">불러오는 중…</p>
        <template v-if="data">
          <p v-if="fork?.note && mode !== 'request'" class="quote" data-test="fork-review-note"><small>요청하며 남긴 말</small><span data-no-i18n>「{{ fork.note }}」</span></p>
          <p v-if="fork?.returned && fork.status === 'working'" class="quote" data-test="fork-review-returned"><small>돌려보낸 까닭</small><span data-no-i18n>「{{ fork.returned }}」</span></p>
          <p v-if="data.stale" class="warn" data-test="fork-review-stale">요청 뒤에 작업본이 바뀌었어요 · 다시 요청하면 병합할 수 있어요</p>
          <p v-if="fork?.status === 'conflicted' && !who.owner" class="warn" data-test="fork-review-conflict-wait">같은 파일을 서로 다르게 고쳐서 프로젝트 주인이 남길 쪽을 고르고 있어요</p>
          <!-- a handed folder's copy that changed files outside its folder: a merge keeps to the folder — its maker may put them back, or ask
               with them named; the owner may choose to merge them too (asked once more below) -->
          <div v-if="outsideN && !wide" class="warn outside" data-test="fork-review-outside" :data-who="mode === 'request' ? 'maker' : canMerge ? 'owner' : 'other'">
            <p v-if="mode === 'request'">맡은 폴더 밖에서 바꾼 파일이 {{ outsideN }}개 있어요. 병합 요청에 이 목록도 함께 보여요. 병합하는 사람이 고르면 함께 병합되고, 고르지 않으면 맡은 폴더만 병합돼요.</p>
            <p v-else-if="canMerge">맡은 폴더 밖에서 바꾼 파일이 {{ outsideN }}개 있어요. 「병합」은 맡은 폴더만 받아서, 이대로는 할 수 없어요.<template v-if="canWiden"> 함께 병합하려면 「범위 밖까지 병합」을 고르세요.</template></p>
            <p v-else>맡은 폴더 밖에서 바꾼 파일이 {{ outsideN }}개 있어요. 병합하는 사람이 고르면 함께 병합돼요.<template v-if="!canRevert"> 작업본을 만든 사람이 되돌릴 수도 있어요.</template></p>
            <ul><li v-for="o in data.outside" :key="o" data-no-i18n>{{ o }}</li></ul>
            <p v-if="data.outsideNever?.length" class="never" data-test="fork-review-outside-never">폴더의 속성 파일(<span data-no-i18n>{{ data.outsideNever.join(', ') }}</span>)은 함께 병합하지 않아요. 먼저 되돌려야 병합할 수 있어요.</p>
            <button v-if="canRevert" class="no press" :disabled="!!busy" data-test="fork-revert-outside" @click="doRevert"><Icon name="undo" :size="14" /> {{ busy === 'revert-outside' ? '되돌리는 중…' : '범위 밖 변경 되돌리기' }}</button>
          </div>
          <!-- 「범위 밖까지 병합…」, asked once more: the paths that go into the project folder with the folder's changes -->
          <div v-if="wide && canWiden" class="warn outside confirm" role="alertdialog" aria-label="범위 밖까지 병합" data-test="fork-merge-outside-confirm">
            <p><b>맡은 폴더(<span data-no-i18n>「{{ data.scope }}/」</span>) 밖의 변경 {{ outsideN }}개도 프로젝트 폴더에 들어가요</b></p>
            <ul><li v-for="o in data.outside" :key="o" data-no-i18n>{{ o }}</li></ul>
            <p class="small">병합하면 누가 몇 개를 함께 병합했는지 방에 남아요.</p>
          </div>
          <p v-if="conflicted" class="warn" data-test="fork-review-conflict">같은 파일을 서로 다르게 고쳤어요 — 파일마다 남길 쪽을 골라 주세요 · 프로젝트 폴더는 아직 그대로예요</p>

          <p class="cap">{{ conflicted ? `충돌 파일 ${data.conflicts.length}개` : `바뀐 파일 ${data.changes.length}개` }}<template v-if="!conflicted && data.behind"> · 프로젝트는 그 뒤로 {{ data.behind }}번 바뀌었어요</template></p>
          <p v-if="!conflicted && !data.changes.length" class="empty" data-test="fork-review-nothing">아직 바뀐 것이 없어요</p>
          <div class="files scroll">
            <template v-for="c in (conflicted ? data.conflicts : data.changes)" :key="c.path">
              <div class="file" :class="{ on: open?.path === c.path }" data-test="fork-review-file" :data-path="c.path">
                <button class="fn press" @click="show(c)">
                  <Icon name="doc" :size="15" /><span class="p" data-no-i18n>{{ c.path }}</span>
                  <small v-if="!conflicted">{{ CHANGE[c.change] || c.change }}<template v-if="c.add != null"> · +{{ c.add }} −{{ c.del }}</template></small>
                  <Icon name="chevron" :size="13" class="chev" />
                </button>
                <div v-if="conflicted" class="pick" role="radiogroup" :aria-label="`${c.path} 남길 쪽`">
                  <button class="side press" :class="{ on: choices[c.path] === 'project' }" role="radio" :aria-checked="choices[c.path] === 'project'" data-test="fork-pick-project" @click="choices = { ...choices, [c.path]: 'project' }">프로젝트 것</button>
                  <button class="side press" :class="{ on: choices[c.path] === 'fork' }" role="radio" :aria-checked="choices[c.path] === 'fork'" data-test="fork-pick-fork" @click="choices = { ...choices, [c.path]: 'fork' }">작업본 것</button>
                </div>
              </div>
              <div v-if="open?.path === c.path" class="sides" data-test="fork-review-sides">
                <p v-if="open.binary" class="empty">문서 · 그림 파일이라 내용을 나란히 보여 주지 않아요</p>
                <template v-else-if="open.conflict">
                  <div class="side-box"><small>프로젝트 것</small><pre data-no-i18n>{{ open.project }}</pre></div>
                  <div class="side-box"><small>작업본 것</small><pre data-no-i18n>{{ open.fork }}</pre></div>
                </template>
                <template v-else>
                  <div class="side-box"><small>포크할 때</small><pre data-no-i18n>{{ open.base || '(없음)' }}</pre></div>
                  <div class="side-box"><small>작업본</small><pre data-no-i18n>{{ open.head || '(지움)' }}</pre></div>
                </template>
              </div>
            </template>
          </div>

          <label v-if="mode === 'request' || back" class="name">
            <small>{{ back ? '돌려보내는 까닭' : '무엇을 바꿨는지 한 줄' }}</small>
            <input v-model="note" maxlength="200" :placeholder="back ? '예: 단가 근거를 넣어 주세요' : '예: 견적서 초안'" data-test="fork-review-input" @keydown.enter.prevent="back ? doReturn() : sendRequest()" />
          </label>
        </template>
        <p v-if="err" class="err" data-test="fork-review-error">{{ err }}</p>

        <footer v-if="data">
          <template v-if="mode === 'request'">
            <button class="no press" @click="close">취소</button>
            <button class="go press" :disabled="!!busy || !data.changes.length" data-test="fork-request-send" @click="sendRequest"><Icon name="up" :size="15" /> {{ busy ? '보내는 중…' : '병합 요청 보내기' }}</button>
          </template>
          <!-- a conflict: the owner may always stop it (back to the request) — the choices only while there is something to choose -->
          <template v-else-if="fork?.status === 'conflicted' && who.owner">
            <button class="no press" :disabled="!!busy" data-test="fork-abort" @click="doAbort">그만두기</button>
            <template v-if="conflicted">
              <button class="no press" :disabled="!!busy || data.conflicts.some((c) => c.binary)" data-test="fork-agent" @click="doAgent">{{ busy === 'agent' ? 'AI가 합치는 중…' : 'AI에게 맡기기' }}</button>
              <button class="go press" :disabled="!!busy || !allChosen" data-test="fork-choose" @click="doChoose"><Icon name="check" :size="15" /> 이어서 병합</button>
            </template>
          </template>
          <!-- 「범위 밖까지 병합…」 asked: 취소 · 범위 밖까지 병합 -->
          <template v-else-if="wide && canWiden">
            <button class="no press" :disabled="!!busy" data-test="fork-merge-outside-cancel" @click="wide = false">취소</button>
            <button class="go press" :disabled="!!busy || data.stale" data-test="fork-merge-outside-go" @click="doMergeWide"><Icon name="check" :size="15" /> {{ busy === 'merge' ? '병합하는 중…' : '범위 밖까지 병합' }}</button>
          </template>
          <template v-else-if="canMerge || canReturn">
            <button v-if="canReturn" class="no press" :disabled="!!busy" data-test="fork-return" @click="doReturn">{{ back ? '돌려보내기' : '돌려보내기…' }}</button>
            <button v-if="canWiden && !back" class="no press" :disabled="!!busy || data.stale" data-test="fork-merge-outside" @click="doMergeWide">범위 밖까지 병합…</button>
            <button v-if="canMerge" class="go press" :disabled="!!busy || data.stale || !data.changes.length || !!outsideN" data-test="fork-merge" @click="doMerge"><Icon name="check" :size="15" /> {{ busy === 'merge' ? '병합하는 중…' : '병합' }}</button>
          </template>
          <button v-else class="no press" @click="close">닫기</button>
        </footer>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.veil { position: fixed; inset: 0; z-index: 200; background: rgba(0, 0, 0, .28); display: grid; place-items: center; padding: 16px; }
.sheet { width: min(560px, 100%); min-width: 0; box-sizing: border-box; max-height: min(86vh, 760px); max-height: min(86dvh, 760px); border-radius: 26px; padding: 16px 16px 14px;
  display: flex; flex-direction: column; gap: 10px; background: var(--regular-solid-bg, var(--bubble-agent-bg)); box-shadow: var(--shadow-card); color: var(--text-primary); }
.sheet:focus { outline: none; }
header { display: flex; align-items: flex-start; gap: 10px; }
.ic { width: 34px; height: 34px; border-radius: 17px; display: grid; place-items: center; background: var(--field-bg); flex: none; }
.hd { flex: 1; min-width: 0; }
h2 { margin: 2px 0 0; font-size: 17px; font-weight: 600; }
.sub { margin: 3px 0 0; display: flex; align-items: center; gap: 4px; flex-wrap: wrap; font-size: 12.5px; color: var(--text-secondary); }
.x { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: var(--field-bg); flex: none; color: var(--text-primary); }
.st { font-style: normal; font-size: 11.5px; padding: 1px 8px; border-radius: 9999px; background: rgba(127, 127, 127, .16); color: var(--text-primary); }
.st.ask { background: rgba(42, 120, 214, .18); } .st.warn { background: rgba(224, 97, 63, .22); } .st.done { background: rgba(52, 168, 83, .2); }
.quote { margin: 0; display: flex; flex-direction: column; gap: 2px; padding: 8px 12px; border-radius: 12px; background: var(--field-bg); font-size: 13.5px; }
.quote small { font-size: 11.5px; color: var(--text-secondary); }
.warn { margin: 0; padding: 8px 12px; border-radius: 12px; background: rgba(224, 97, 63, .14); font-size: 13px; line-height: 1.45; }
.warn.outside { display: flex; flex-direction: column; gap: 6px; }
.warn.outside p { margin: 0; }
.warn.outside ul { margin: 0; padding-left: 18px; font-size: 12.5px; overflow-wrap: anywhere; max-height: 110px; overflow: auto; }
.warn.outside .no { align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; height: 34px; font-size: 13px; }
.warn.outside .never, .warn.outside .small { font-size: 12.5px; color: var(--text-secondary); }
.warn.outside.confirm { background: rgba(224, 97, 63, .2); box-shadow: inset 0 0 0 1px rgba(224, 97, 63, .45); }
.warn.outside.confirm ul { max-height: 160px; }
.cap { margin: 2px 2px 0; font-size: 12.5px; color: var(--text-secondary); }
.empty { margin: 4px 2px; font-size: 13px; color: var(--text-secondary); }
.files { min-height: 0; overflow: auto; display: flex; flex-direction: column; gap: 4px; }
.file { display: flex; flex-direction: column; gap: 6px; padding: 4px; border-radius: 12px; }
.file.on { background: var(--field-bg); }
.fn { display: flex; align-items: center; gap: 8px; width: 100%; min-width: 0; padding: 6px 8px; border-radius: 10px; text-align: left; color: var(--text-primary); }
.fn .p { flex: 1; min-width: 0; font-size: 14px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fn small { flex: none; font-size: 12px; color: var(--text-secondary); }
.fn .chev { flex: none; color: var(--text-tertiary); }
.pick { display: flex; gap: 6px; padding: 0 8px 4px; }
.side { flex: 1; height: 32px; border-radius: 16px; font-size: 13px; background: var(--field-bg); color: var(--text-primary); }
.side.on { background: var(--text-primary); color: var(--ink-inverse, #fff); font-weight: 600; }
.sides { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 0 4px 6px; }
.side-box { min-width: 0; display: flex; flex-direction: column; gap: 3px; }
.side-box small { font-size: 11.5px; color: var(--text-secondary); }
.side-box pre { margin: 0; max-height: 220px; overflow: auto; padding: 8px; border-radius: 10px; background: var(--field-bg); font-size: 12px; line-height: 1.45; white-space: pre-wrap; overflow-wrap: anywhere; }
.name { display: flex; flex-direction: column; gap: 5px; }
.name small { font-size: 12px; color: var(--text-secondary); }
.name input { height: 40px; padding: 0 12px; border-radius: 12px; border: 0; background: var(--field-bg); color: var(--text-primary); font-size: 14.5px; }
.wait { font-size: 13px; color: var(--text-secondary); margin: 8px 4px; }
.err { margin: 0; color: var(--color-error, #c62828); font-size: 12.5px; overflow-wrap: anywhere; }
footer { display: flex; justify-content: flex-end; gap: 8px; flex-wrap: wrap; }
.no { height: 40px; padding: 0 16px; border-radius: 20px; background: var(--field-bg); color: var(--text-primary); font-size: 14px; }
.go { display: inline-flex; align-items: center; gap: 6px; height: 40px; padding: 0 18px; border-radius: 20px; background: var(--text-primary); color: var(--ink-inverse, #fff); font-size: 14.5px; font-weight: 600; }
.go:disabled, .no:disabled { opacity: .55; }
@media (max-width: 760px) {
  .veil { place-items: end stretch; padding: 0; }
  .sheet { width: 100%; max-height: 90vh; max-height: 90dvh; border-radius: 24px 24px 0 0; padding: 16px 16px calc(14px + env(safe-area-inset-bottom, 0px)); }
  .sides { grid-template-columns: 1fr; }
  /* (12-08: three buttons on a phone — 「범위 밖까지 병합…」 — wrap to a second row instead of breaking a label) */
  footer button { flex: 1 1 0; min-width: max-content; white-space: nowrap; justify-content: center; }
}
</style>
