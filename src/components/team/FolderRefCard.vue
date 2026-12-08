<script setup>
// A folder of a project's files sent from its menu (「팀원에게 공유」 — 2026-12-07 08:36 녹화; server lib/projectFolderRef.js): a link, not a copy.
// The project's people open the project's room with its folder view at that folder (/projects/<id>?folder=<path> — MainView.vue); anyone
// else sees the folder's name and that only the project's people open it (the server gives them no project id or name).
import { computed } from 'vue'
import { useRouter } from 'vue-router'
import Icon from '../Icon.vue'
import { useTeam } from '../../stores/team.js'
import { useApp } from '../../stores/app.js'

const props = defineProps({ r: Object })
const team = useTeam()
const app = useApp()
const router = useRouter()
const can = computed(() => props.r.state?.card === 'open' && !!props.r.threadId)
async function open() {
  if (!can.value) return
  const to = { path: `/projects/${encodeURIComponent(props.r.threadId)}`, query: { folder: props.r.path } }
  const now = router.currentRoute.value
  // (pressed again where it already led — the same address, no route change: the folder is jumped to all the same)
  if (now.path === to.path && now.query.folder === props.r.path) {
    app.artifactView = 'folders'
    if (app.artifactsFolded) app.foldArtifacts(false)
    app.folderJump = { threadId: String(props.r.threadId), path: props.r.path, at: Date.now() }
  } else await router.push(to)
  if (team.dockNow === 'float') team.open = false
}
</script>

<template>
  <div class="dref" :class="{ off: !can }" data-test="folder-ref" :data-path="r.path" :data-state="can ? 'open' : 'noaccess'">
    <button class="dmain press" :disabled="!can" :title="can ? `${r.title} › ${r.path}/` : '프로젝트 참여자만 열 수 있어요'" data-test="folder-ref-open" @click="open">
      <span class="dic"><Icon name="folder" :size="16" /></span>
      <span class="meta">
        <b data-no-i18n>{{ r.name }}/</b>
        <small v-if="can"><span data-no-i18n>{{ r.title }}</span> · <span data-no-i18n>{{ r.path }}/</span></small>
        <small v-else data-no-i18n>{{ r.path }}/</small>
      </span>
      <span class="tag">폴더 링크</span>
    </button>
    <p v-if="!can" class="line warn" data-test="folder-ref-noaccess"><Icon name="lock" :size="13" /><span>이 프로젝트의 참여자만 열 수 있어요</span></p>
  </div>
</template>

<style scoped>
/* (a file mention's look — FileRefCard.vue) */
.dref { display: flex; flex-direction: column; gap: 4px; margin-top: 8px; padding: 6px; border-radius: 14px; background: rgba(127, 127, 127, .08); border: 1px solid rgba(47, 127, 216, .3); max-width: 100%; min-width: 0; }
.dmain { display: flex; align-items: center; gap: 9px; min-width: 0; padding: 2px; border-radius: 10px; text-align: left; color: var(--text-primary); }
.dmain:disabled { cursor: default; }
.dic { flex: none; width: 30px; height: 30px; border-radius: 8px; display: grid; place-items: center; color: #fff; background: #2f7fd8; }
.off .dic { background: #6b6b66; }
.meta { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.meta b { font-size: 13.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.meta small { font-size: 11.5px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tag { flex: none; font-size: 11px; font-weight: 600; padding: 2px 8px; border-radius: 8px; color: #2f7fd8; background: rgba(47, 127, 216, .12); }
.line { display: flex; align-items: center; gap: 6px; margin: 0; padding: 3px 6px 2px; font-size: 12px; line-height: 1.4; }
.line.warn { color: #b42318; }
:root:not([data-theme="light"]) .line.warn { color: #ffb4ab; }
</style>
