<script setup>
// The project's working copies over its chat (spec openspec/changes/project-fork-thread specs/project-room, server lib/projectForks.js):
// - in the project's room: 「작업본 N개」 (the open ones — a tap lists them, each opens its sub-room; the finished ones folded) and 「포크하기」
//   (a working copy of the project as it is now — components/ForkSheet.vue asks first). Nothing when the project cannot fork (a template's,
//   a chosen shared folder's — the server's can.why says so in the list) and has none.
// - in a sub-room (/projects/:id/t/<its conv>): ‹ 프로젝트 · its name · whose · its state, what may be done next (projectForks.js
//   forkActions: 「병합 요청」 · 「요청 거두기」 · 「최신 내용 받기」 for its maker, 「검토」 · 「충돌 풀기」 · 「병합」 for the owner — the request, the
//   review and a conflict in components/ForkReviewSheet.vue), and 「버리기」 (its maker or the project's owner). It stands where the
//   sub-topics' bar does (that bar is not shown in a sub-room). On a phone the bar is one line — ‹ · its name and state · the one thing
//   to do next · ⋯ (the rest, 「버리기」 among them).
// - a handed folder's copy (openspec/changes/project-folder-view-handover): 「맡은 폴더 · <its folder>/」 under its name, and while it changed
//   files outside that folder, 「범위 밖 변경 되돌리기」 is its maker's next step (a merge keeps to the folder unless the owner chooses the
//   outside too — a request goes with them named).
import { ref, computed } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import PersonAvatar from './PersonAvatar.vue'
import { useApp } from '../stores/app.js'
import { api } from '../api.js'
import { topicPath } from '../projectTopics.js'
import { forkActions, forkRows, mayDiscard, stateText, stateTone } from '../projectForks.js'
import { narrow } from '../viewport.js'

const props = defineProps({ thread: { type: Object, required: true } })
const app = useApp()
const router = useRouter()
const meId = computed(() => app.me?.user?.id || null)
const data = computed(() => app.forks[props.thread.id] || null)
const rows = computed(() => forkRows(data.value?.forks || [], meId.value))
const fork = computed(() => app.forkNow)
const open = ref(false)
const showDone = ref(false)
const canFork = computed(() => !!data.value?.can?.fork)
const shown = computed(() => !!fork.value || (!!data.value?.ready && (canFork.value || rows.value.open.length > 0 || rows.value.done.length > 0)))
const go = (f) => { open.value = false; router.push(topicPath(props.thread.id, f?.conv || null)) }
const startFork = () => { open.value = false; app.forkSheet = { threadId: props.thread.id, from: null } }
const whose = (f) => (String(f.user?.id) === String(meId.value) ? '나' : f.user?.name || '') + (f.user?.left ? ' (나감)' : '')

// 「버리기」 in the sub-room: asked once more on the button itself
const asking = ref(false)
const busy = ref(false)
const err = ref('')
const said = ref('')
const canDiscard = computed(() => !!fork.value && mayDiscard(fork.value, props.thread, meId.value))
async function discard() {
  if (!asking.value) { asking.value = true; err.value = ''; said.value = ''; return }
  busy.value = true
  try { await app.discardFork(props.thread.id, fork.value.id); asking.value = false } catch (e) { err.value = e.message || '버리지 못했어요.' } finally { busy.value = false }
}
// the sub-room's next steps: a sheet for what needs looking at, at once for the rest
const actions = computed(() => forkActions(fork.value, props.thread, meId.value))
const more = ref(false)
const mainAct = computed(() => actions.value.find((a) => a.main) || null)
const restActs = computed(() => actions.value.filter((a) => !a.main))
const ICON = { pull: 'down', request: 'up', withdraw: 'undo', revert: 'undo', merge: 'check', review: 'eye', resolve: 'alert', changes: 'doc', abort: 'close' }
async function act(a) {
  if (busy.value) return
  err.value = ''; said.value = ''; asking.value = false; more.value = false
  const ids = [props.thread.id, fork.value.id]
  if (a.key === 'request') { app.forkReview = { threadId: ids[0], forkId: ids[1], mode: 'request' }; return }
  if (['merge', 'review', 'resolve', 'changes'].includes(a.key)) { app.forkReview = { threadId: ids[0], forkId: ids[1], mode: 'review' }; return }
  busy.value = true
  try {
    if (a.key === 'pull') said.value = (await app.pullFork(...ids)).already ? '이미 프로젝트의 최신 내용이에요' : '프로젝트의 최신 내용을 받았어요'
    if (a.key === 'withdraw') { await app.withdrawFork(...ids); said.value = '병합 요청을 거두었어요 · 이어서 작업할 수 있어요' }
    if (a.key === 'revert') {
      const n = (await app.revertOutside(...ids)).reverted || 0
      said.value = n ? `맡은 폴더 밖의 변경 ${n}개를 되돌렸어요 · 이제 맡은 폴더만 병합돼요` : '맡은 폴더 밖에 되돌릴 변경이 없어요'
    }
    if (a.key === 'abort') { app.forkUpdated(ids[0], await api(`/threads/${ids[0]}/forks/${ids[1]}/abort`, { method: 'POST' })); said.value = '병합을 그만두었어요 · 프로젝트 지식은 그대로예요' }
  } catch (e) { err.value = e.message || '하지 못했어요. 다시 눌러 주세요.' } finally { busy.value = false }
}
</script>

<template>
  <!-- a sub-room: the way back, what it is, and what may be done here -->
  <div v-if="fork" class="fbar inside" :class="{ compact: narrow, scoped: !!fork.scope }" data-testid="fork-room-bar" :data-fork="fork.id" :data-state="fork.status">
    <button class="back press" data-testid="fork-back" aria-label="프로젝트로" title="프로젝트로" @click="go(null)"><Icon name="back" :size="16" /> <span class="lbl">프로젝트</span></button>
    <div class="cur">
      <b data-no-i18n><Icon name="branch" :size="14" /> {{ fork.title }}</b>
      <small><PersonAvatar :id="fork.user?.id" :name="fork.user?.name" size="xs" /> <span data-no-i18n>{{ whose(fork) }}</span> · <i class="st" :class="stateTone(fork.status)" data-testid="fork-state">{{ stateText(fork.status) }}</i>
        <template v-if="fork.changed != null"> · 바뀐 파일 {{ fork.changed }}개</template></small>
      <!-- a handed folder's copy: the folder it holds (and how many changes lie outside it) -->
      <small v-if="fork.scope" class="scope" data-testid="fork-scope" :data-scope="fork.scope"><Icon name="folder" :size="13" /> 맡은 폴더 · <span data-no-i18n>{{ fork.scope }}/</span>
        <em v-if="fork.outside > 0" data-testid="fork-outside">· 밖에서 바꾼 파일 {{ fork.outside }}개</em></small>
    </div>
    <div v-if="!narrow && (actions.length || canDiscard)" class="acts" data-testid="fork-actions">
      <button v-for="a in actions" :key="a.key" class="act press" :class="{ main: a.main }" :disabled="busy" :data-testid="`fork-act-${a.key}`" @click="act(a)">
        <Icon :name="ICON[a.key] || 'doc'" :size="15" /> <span>{{ a.text }}</span>
      </button>
      <button v-if="canDiscard" class="act press" :class="{ ask: asking }" :disabled="busy" data-testid="fork-discard" @click="discard">
        <Icon name="trash" :size="15" /> <span class="lbl">{{ asking ? '정말 버리기' : '버리기' }}</span>
      </button>
    </div>
    <!-- a phone: the next step, then ⋯ for the rest -->
    <div v-else-if="narrow && (actions.length || canDiscard)" class="acts" data-testid="fork-actions">
      <button v-if="mainAct" class="act main press" :disabled="busy" :data-testid="`fork-act-${mainAct.key}`" @click="act(mainAct)">{{ mainAct.text }}</button>
      <button v-if="restActs.length || canDiscard" class="act more press" :class="{ ask: asking }" :aria-expanded="more" aria-label="더 보기" data-testid="fork-more" @click="asking ? discard() : (more = !more)">
        <template v-if="asking"><Icon name="trash" :size="15" /> 정말 버리기</template><Icon v-else name="more" :size="16" />
      </button>
      <Transition name="fade">
        <div v-if="more" class="panel menu glass" data-testid="fork-more-menu" @click.stop>
          <button v-for="a in restActs" :key="a.key" class="row press" :disabled="busy" :data-testid="`fork-act-${a.key}`" @click="act(a)"><Icon :name="ICON[a.key] || 'doc'" :size="16" /> <span class="t">{{ a.text }}</span></button>
          <button v-if="canDiscard" class="row press" :disabled="busy" data-testid="fork-discard" @click="more = false; discard()"><Icon name="trash" :size="16" /> <span class="t">버리기</span></button>
        </div>
      </Transition>
    </div>
    <p v-if="asking && !err" class="note">작업본에서 바꾼 것은 프로젝트에 들어가지 않고, 이 대화는 읽기만 할 수 있게 남아요.</p>
    <p v-if="said && !err" class="note" data-testid="fork-said">{{ said }}</p>
    <p v-if="err" class="note err" data-testid="fork-error">{{ err }}</p>
  </div>

  <!-- the project's room: its working copies and 「포크하기」 -->
  <div v-else-if="shown" class="fbar" data-testid="fork-bar">
    <button v-if="rows.open.length || rows.done.length" class="pill press" data-testid="fork-list-pill" :aria-expanded="open" @click="open = !open">
      <Icon name="branch" :size="15" /> 작업본 {{ rows.open.length }}개
    </button>
    <button v-if="canFork" class="pill press" data-testid="fork-start" title="프로젝트 지식의 지금 내용으로 내 작업본을 만들어요" @click="startFork">
      <Icon name="plus" :size="15" /> 포크하기
    </button>
    <Transition name="fade">
      <div v-if="open" class="panel glass" data-testid="fork-panel" @click.stop>
        <p class="cap">이 프로젝트의 작업본 · 병합하기 전까지 프로젝트 지식은 그대로예요</p>
        <button v-for="f in rows.open" :key="f.id" class="row press" data-testid="fork-row" :data-fork="f.id" @click="go(f)">
          <PersonAvatar :id="f.user?.id" :name="f.user?.name" size="sm" />
          <span class="t"><b data-no-i18n>{{ f.title }}</b><small data-no-i18n>{{ whose(f) }}</small></span>
          <i class="st" :class="stateTone(f.status)">{{ stateText(f.status) }}</i>
          <Icon name="chevron" :size="14" />
        </button>
        <p v-if="!rows.open.length" class="cap">열린 작업본이 없어요</p>
        <button v-if="rows.done.length" class="row all press" data-testid="fork-done-toggle" :aria-expanded="showDone" @click="showDone = !showDone">끝난 작업본 {{ rows.done.length }}개 {{ showDone ? '▴' : '▾' }}</button>
        <template v-if="showDone">
          <button v-for="f in rows.done" :key="f.id" class="row done press" data-testid="fork-row-done" :data-fork="f.id" @click="go(f)">
            <PersonAvatar :id="f.user?.id" :name="f.user?.name" size="sm" />
            <span class="t"><b data-no-i18n>{{ f.title }}</b><small data-no-i18n>{{ whose(f) }}</small></span>
            <i class="st" :class="stateTone(f.status)">{{ stateText(f.status) }}</i>
          </button>
        </template>
        <p v-if="data?.can?.why" class="cap">{{ data.can.why }}</p>
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.fbar { position: relative; z-index: 6; display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 0 0 14px; }
.pill { display: inline-flex; align-items: center; gap: 6px; height: 34px; padding: 0 14px; border-radius: 17px; font-size: 13.5px; color: var(--text-primary); background: var(--composer-bg); -webkit-backdrop-filter: blur(30px); backdrop-filter: blur(30px); box-shadow: 0 2px 10px rgba(0, 0, 0, .06); }
/* a sub-room: a frosted strip pinned at the top of the chat, as one sub-topic's bar is (components/ConversationBar.vue) */
.fbar.inside { position: sticky; top: -24px; padding: 6px; border-radius: 22px; background: var(--regular-solid-bg, var(--composer-bg)); -webkit-backdrop-filter: blur(40px) saturate(1.4); backdrop-filter: blur(40px) saturate(1.4); box-shadow: 0 6px 24px rgba(0, 0, 0, .10); }
.back { display: inline-flex; align-items: center; gap: 4px; height: 34px; padding: 0 12px; border-radius: 17px; font-size: 13.5px; background: #1d1d1f; color: #fff; flex: none; }
:root:not([data-theme="light"]) .back { background: rgb(245 245 247); color: #1d1d1f; }
.cur { display: flex; flex-direction: column; min-width: 0; flex: 1; padding: 2px 6px; }
.cur b { display: inline-flex; align-items: center; gap: 5px; font-size: 14.5px; font-weight: 600; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.cur small { display: inline-flex; align-items: center; gap: 4px; color: var(--text-secondary); font-size: 12px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
/* a handed folder's bar (three lines — its name, its state, its folder): the buttons go under it before the lines are cut (PC) */
.fbar.inside.scoped:not(.compact) .cur { flex: 1 1 210px; }
.cur small.scope em { font-style: normal; color: var(--color-error, #c62828); }
.act { display: inline-flex; align-items: center; gap: 4px; height: 34px; padding: 0 12px; border-radius: 17px; font-size: 13px; color: var(--text-primary); background: rgba(127, 127, 127, .16); flex: none; }
.act.ask { background: var(--color-error, #c62828); color: #fff; }
.act.main { background: #1d1d1f; color: #fff; font-weight: 600; }
:root:not([data-theme="light"]) .act.main { background: rgb(245 245 247); color: #1d1d1f; }
.act:disabled { opacity: .55; }
.acts { display: flex; align-items: center; gap: 6px; flex: none; }
.note { flex-basis: 100%; margin: 2px 8px 2px; font-size: 12px; color: var(--text-secondary); }
.note.err { color: var(--color-error, #c62828); }
.st { font-style: normal; font-size: 11.5px; padding: 1px 8px; border-radius: 9999px; background: rgba(127, 127, 127, .16); color: var(--text-primary); flex: none; }
.st.ask { background: rgba(42, 120, 214, .18); }
.st.busy { background: rgba(230, 160, 40, .22); }
.st.warn { background: rgba(224, 97, 63, .22); }
.st.done { background: rgba(52, 168, 83, .2); }
.st.off { opacity: .7; }
.panel { position: absolute; top: 42px; left: 0; width: min(460px, 100%); max-height: 60vh; overflow: auto; border-radius: 20px; padding: 8px; box-shadow: 0 16px 48px rgba(0, 0, 0, .18); background: var(--regular-solid-bg, var(--regular-bg)); }
.cap { margin: 6px 10px 6px; font-size: 12.5px; color: var(--text-secondary); }
.row { display: flex; align-items: center; gap: 10px; width: 100%; text-align: left; padding: 8px 10px; border-radius: 14px; color: var(--text-primary); }
.row:hover { background: rgba(0, 0, 0, .05); }
.row .t { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.row .t b { font-size: 14px; font-weight: 500; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.row .t small { font-size: 12px; color: var(--text-secondary); }
.row.done { opacity: .75; }
.row.all { justify-content: center; font-size: 13px; color: var(--text-secondary); }
/* a phone: one line — ‹ alone, the name with its line under it, the next step, ⋯ (its menu under the bar, at the right) */
.fbar.compact { flex-wrap: nowrap; gap: 6px; padding: 4px; border-radius: 20px; }
.fbar.compact .back { width: 34px; padding: 0; justify-content: center; }
.fbar.compact .back .lbl { display: none; }
.fbar.compact .act { white-space: nowrap; padding: 0 11px; }
.fbar.compact .act.more:not(.ask) { width: 34px; padding: 0; justify-content: center; }
.fbar.compact .note { position: absolute; top: 100%; left: 8px; right: 8px; margin-top: 6px; padding: 6px 10px; border-radius: 12px; background: var(--regular-solid-bg, var(--composer-bg)); box-shadow: 0 4px 16px rgba(0, 0, 0, .08); }
.panel.menu { left: auto; right: 0; width: min(240px, calc(100vw - 32px)); }
.panel.menu .row :deep(svg) { flex: none; }
</style>
