<script setup>
import { computed, ref, markRaw } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import Icon from './Icon.vue'
import PersonAvatar from './PersonAvatar.vue'
import { useApp } from '../stores/app.js'
import { whenText } from '../threadList.js'
import { topicPath, topicsShown } from '../projectTopics.js'
import { hold as vHold } from './holdMenu.js'
import { forkRows, stateText, stateTone } from '../projectForks.js'

// projects only: a process instance is a 루틴 of its own (components/RoutineList.vue, /routines)
// The open project's sub-topics sit under it, a level down (2026-11-25: 「하나의 프로젝트 내에서도 서브 레벨로 주제들이 자동 분류」 —
// src/projectTopics.js): a row narrows the project's chat to that sub-topic; the project's own row is the whole project again.
const app = useApp()
const router = useRouter()
const route = useRoute()
const topics = computed(() => (topicsShown(app.topicList, app.topicFilter) ? app.topicList : []))
// the open project's working copies a level down too (src/projectForks.js): the open ones — whose, its name, its state — and the finished
// ones folded under 「끝난 작업본 N」; a row opens its sub-room
const forks = computed(() => forkRows(app.forkList, app.me?.user?.id))
const doneOpen = ref(false)
const whose = (f) => (String(f.user?.id) === String(app.me?.user?.id) ? '나' : f.user?.name || '') + (f.user?.left ? ' (나감)' : '')
// 지우기 (2026-12-05 사용자 「프로젝트나 채팅 쓰레드를 삭제할 방법?」 — spec project-thread-delete, components/RoomTrash.vue): a row's 「…」 (a pointer
// on it), a right-click or a long press (a phone) opens its menu — 「삭제」 → confirm → the trash, with 「되돌리기」; 「휴지통」 under the list
const rectOf = (el) => { const r = el?.getBoundingClientRect?.(); return r ? { left: r.left, top: r.top, right: r.right, bottom: r.bottom } : null }
// Only a project's owner deletes it (the server deletes only one's own — lib/roomTrash.js): a project someone else owns and invited me
// into (p.member — server lib/projectMembers.js, the 「…님의 프로젝트」 badge) has 「프로젝트에서 나가기」 in the same menu instead of 「삭제」
const sharedWithMe = (p) => !!p.member
function openMenu(p, el, at) {
  const shared = sharedWithMe(p)
  // (이름 바꾸기 — its owner only, as 삭제: change multi-select-messages)
  const rename = shared ? null : () => { app.projectRename = { id: p.id, title: p.title || '', from: el && !at?.touch ? markRaw(el) : null } }
  app.trashMenu = { item: { type: 'project', id: p.id, title: p.title || '제목 없는 프로젝트', ...(shared ? { owner: p.owner?.name || '' } : {}) }, leave: shared, ...(rename ? { rename } : {}),
    touch: !!at?.touch, at: at && Number.isFinite(at.x) ? { x: at.x, y: at.y } : null, rect: !at || at.key ? rectOf(el) : null }
}
</script>

<template>
  <aside class="plist scroll">
    <button class="item new" :class="{ on: !route.params.id }" @click="router.push('/projects')">새 프로젝트</button>
    <TransitionGroup name="arc" tag="div" class="items">
      <div v-for="p in app.projects" :key="p.id" class="group">
        <div class="rowwrap">
          <!-- (held · right-clicked: the row's menu — 「삭제」, or 「프로젝트에서 나가기」 on someone else's project; a tap still opens the project) -->
          <button v-hold="(el, at) => openMenu(p, el, at)" data-hold-tap class="item" :class="{ on: app.activeId === p.id }" :data-project="p.id" @click="router.push(`/projects/${p.id}`)">
            {{ p.title }}
            <!-- a project someone invited me into (server lib/projectMembers.js): whose it is -->
            <span v-if="p.member && p.owner" class="badge shared" data-test="project-shared-badge" :data-owner="p.owner.id"><PersonAvatar :id="p.owner.id" :name="p.owner.name" size="xs" /><span>{{ p.owner.name }}님의 프로젝트</span></span>
            <span v-if="p.status === 'needs_input'" class="badge attn"><Icon name="alert" :size="14" /> 입력 필요</span>
            <span v-else-if="p.status === 'working'" class="badge"><span class="spin" /> 작업 중</span>
          </button>
          <button class="more press" data-testid="project-more" :aria-label="`「${p.title || '제목 없는 프로젝트'}」 메뉴`" title="메뉴" aria-haspopup="menu" @click="openMenu(p, $event.currentTarget, null)">
            <Icon name="more" :size="18" />
          </button>
        </div>
        <div v-if="app.activeId === p.id && topics.length" class="topics" data-testid="project-topics" aria-label="이 프로젝트의 주제">
          <button v-for="t in topics" :key="t.id" class="topic press" :class="{ on: app.topicFilter === t.id }" :aria-current="app.topicFilter === t.id ? 'true' : undefined"
            data-testid="project-topic" :data-conv="t.id" @click="router.push(topicPath(p.id, t.id))">
            <span class="tn">{{ t.title }}</span>
            <small class="tm">{{ whenText(t.updated_at) }} · {{ t.count }}</small>
          </button>
        </div>
        <div v-if="app.activeId === p.id && (forks.open.length || forks.done.length)" class="topics forks" data-testid="project-forks" aria-label="이 프로젝트의 작업본">
          <button v-for="f in forks.open" :key="f.id" class="topic press" :class="{ on: app.topicFilter === f.conv }" :aria-current="app.topicFilter === f.conv ? 'true' : undefined"
            data-testid="project-fork" :data-fork="f.id" @click="router.push(topicPath(p.id, f.conv))">
            <Icon name="branch" :size="14" class="fi" />
            <span class="tn" data-no-i18n>{{ f.title }}</span>
            <small class="tm" data-no-i18n>{{ whose(f) }} · <i class="st" :class="stateTone(f.status)">{{ stateText(f.status) }}</i></small>
          </button>
          <button v-if="forks.done.length" class="topic done press" data-testid="project-forks-done" :aria-expanded="doneOpen" @click="doneOpen = !doneOpen">
            <span class="tn">끝난 작업본 {{ forks.done.length }}</span><small class="tm">{{ doneOpen ? '▴' : '▾' }}</small>
          </button>
          <template v-if="doneOpen">
            <button v-for="f in forks.done" :key="f.id" class="topic done press" :class="{ on: app.topicFilter === f.conv }" data-testid="project-fork-done" :data-fork="f.id" @click="router.push(topicPath(p.id, f.conv))">
              <Icon name="branch" :size="14" class="fi" />
              <span class="tn" data-no-i18n>{{ f.title }}</span>
              <small class="tm" data-no-i18n>{{ whose(f) }} · {{ stateText(f.status) }}</small>
            </button>
          </template>
        </div>
      </div>
    </TransitionGroup>
    <button class="trashbtn press" data-testid="project-trash-open" @click="app.trashOpen = true"><Icon name="trash" :size="16" /> 휴지통</button>
  </aside>
</template>

<style scoped>
.plist { position: absolute; z-index: 5; top: 0; bottom: 0; left: 0; width: 420px; padding: 100px 40px 114px; }
.plist.mobile { width: auto; right: 0; padding: 88px 24px 112px; }
.plist.mobile .item { font-size: 22px; padding: 11px 0; }
/* between a phone and a wide page (a tablet): a slimmer column beside the chat (views/MainView.vue · src/leftColumn.js SLIM_W) */
.plist.slim { width: var(--slim-w, 300px); padding: 96px 24px 104px; }
.plist.slim .item { font-size: 21px; padding: 11px 0; }
.items { display: flex; flex-direction: column; }
.group { display: flex; flex-direction: column; }
.item { display: flex; flex-direction: column; align-items: flex-start; gap: 8px; text-align: left; font-size: 26px; line-height: 1.3; letter-spacing: -0.02em; color: var(--text-secondary); padding: 14px 0; transition: color .3s; }
.item:hover { color: var(--text-primary); }
.item.on { color: var(--text-primary); font-weight: 500; }
.new { margin-bottom: 14px; }
.rowwrap { position: relative; display: flex; flex-direction: column; }
/* 「…」 beside a row: shown when a pointer is on the row or the button has the keyboard's focus; a phone holds the row instead (the button stays
   for a screen reader and a keyboard, but takes no room and no touch — the thread list's 「프로젝트로 옮기기」 does the same, ThreadList.vue) */
.more { position: absolute; top: 12px; right: -6px; width: 34px; height: 34px; border-radius: 17px; display: grid; place-items: center; color: var(--text-primary);
  background: var(--regular-solid-bg, var(--button-bg)); box-shadow: var(--shadow-card, 0 2px 10px rgba(0, 0, 0, .12)); opacity: 0; transition: opacity .2s; }
.more:focus-visible { opacity: 1; }
@media (hover: hover) {
  .rowwrap:hover .more { opacity: 1; }
  .rowwrap .item { padding-right: 34px; }
}
@media (hover: none) {
  .more:not(:focus-visible) { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; border: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; pointer-events: none; }
}
@media (pointer: coarse) { .rowwrap .item { -webkit-user-select: none; user-select: none; -webkit-touch-callout: none; } }
.trashbtn { display: inline-flex; align-items: center; gap: 8px; margin-top: 22px; height: 36px; padding: 0 14px; border-radius: 18px; font-size: 14px; color: var(--text-secondary); background: var(--field-bg); }
.trashbtn:hover { color: var(--text-primary); }
.badge { display: inline-flex; align-items: center; gap: 6px; height: 28px; padding: 0 12px; border-radius: 9999px; font-size: 13px; font-weight: 500; letter-spacing: 0; background: var(--bubble-user-bg); color: var(--text-primary); }
.badge.attn { background: #e0613f; color: #fff; }
.badge.shared { gap: 5px; padding: 0 10px 0 4px; font-weight: 400; color: var(--text-secondary); }
.spin { width: 12px; height: 12px; border-radius: 9999px; border: 2px solid currentColor; border-right-color: transparent; animation: spin .8s linear infinite; }
/* a level down: the open project's sub-topics, indented under a thin line */
.topics { display: flex; flex-direction: column; gap: 2px; margin: -4px 0 10px 2px; padding-left: 14px; border-left: 2px solid var(--field-bg); }
.topic { display: flex; align-items: baseline; gap: 10px; min-width: 0; text-align: left; padding: 8px 12px; border-radius: 14px; color: var(--text-secondary); transition: color .3s, background-color .25s; }
.topic:hover { color: var(--text-primary); }
.topic.on { color: var(--text-primary); background: var(--field-bg); }
.tn { flex: 1; min-width: 0; font-size: 16px; line-height: 1.35; letter-spacing: -0.01em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.topic.on .tn { font-weight: 500; }
.tm { flex: none; font-size: 12px; color: var(--text-tertiary); }
/* the working copies under the sub-topics: a branch before each, the state as a small chip; the finished ones paler */
.forks .topic { align-items: center; }
.forks .fi { flex: none; color: var(--text-tertiary); }
.forks .done { opacity: .7; }
.st { font-style: normal; padding: 1px 7px; border-radius: 9999px; background: rgba(127, 127, 127, .16); color: var(--text-secondary); }
.st.ask { background: rgba(42, 120, 214, .18); color: var(--text-primary); }
.st.warn { background: rgba(224, 97, 63, .22); color: var(--text-primary); }
</style>
