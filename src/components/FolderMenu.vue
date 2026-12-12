<script setup>
// A folder's menu in the folder view (FolderView.vue): held on a phone, right-clicked · Shift+F10 · its ⋯ on a computer — the same look as a
// file's (FileCardMenu.vue). 2026-12-07 휴대폰 녹화: 「그 폴더 자체를 내가 이렇게 위임을 할 수 있어야겠지 이렇게 팀원에게」.
//   열기            the folder's tiles
//   언급하기         the folder's chip in this room's composer — what dragging its tile onto it does on a computer; a phone and a tablet have
//                   no drag (2026-12-08 「여기도 사람처럼 언급하기 컨텍스트 메뉴를」 — the person's menu has it: PersonMenu.vue). With a person @ the
//                   message hands the folder to them, with nobody the AI is asked with its files (Composer.vue — src/folderView.js folderSend)
//   이 폴더 맡기기   the project's owner, or the person holding a folder it is in: someone of the project and a line of what is asked
//                   (HandoverSheet.vue — server lib/projectHandovers.js offer)
//   팀원에게 공유    a link to the folder in a 1:1 conversation (SharePicker.vue — server lib/projectFolderRef.js): the project's people open it
//                   at that folder, anyone else sees its name only (2026-12-07 08:36 녹화 — the file's menu has it: the folder's the same)
//   내려받기        the folder's files (its folders' too) as one zip, the folder at the top (FolderView.vue — src/artifactsZip.js); while it goes the
//                   item says so (dl: its state), and why when it could not
//   who has it      「문태오 님이 맡았어요 · 진행」, what was asked; 받기 (the one it was handed to, before it is answered) · 거두기 (the one who
//                   handed it, or the project's owner, before it is answered) · 하위 방 열기 (once taken: the working copy of just that folder)
import { ref, computed, onMounted, onBeforeUnmount, nextTick } from 'vue'
import Icon from './Icon.vue'
import { useApp } from '../stores/app.js'
import { menuKeys } from '../menuKeys.js'

// folder: {name, path, count} · from: where the focus goes back to (the tile, the ⋯ — none after a long press) · handed: the folder's open
// handover (GET /threads/:id/handovers — viewOf) or null · canHand: 「이 폴더 맡기기」 shows
const props = defineProps({ folder: Object, from: { type: Object, default: null }, handed: { type: Object, default: null }, canHand: Boolean, dl: { type: Object, default: null } })
const emit = defineEmits(['close', 'open', 'mention', 'hand', 'share', 'room', 'download'])
const app = useApp()
const sheet = ref(null)
const me = computed(() => String(app.me?.user?.id || ''))
const h = computed(() => props.handed)
// (받기 again: a handover taken whose working copy was never made — a server stopped midway — is the receiver's to press once more)
const mineToTake = computed(() => (h.value?.status === 'offered' || (h.value?.status === 'accepted' && !h.value.fork)) && String(h.value.to?.id) === me.value)
const mineToDecline = computed(() => h.value?.status === 'offered' && String(h.value.to?.id) === me.value)
const mineToCancel = computed(() => h.value?.status === 'offered' && (String(h.value.from?.id) === me.value || !!app.handoverCan?.owner))
const busy = ref(false)
const err = ref('')

let gone = false
onBeforeUnmount(() => { gone = true })
function close(back = false) {
  emit('close')
  if (back && props.from?.isConnected) props.from.focus?.({ preventScroll: true })
}
onMounted(async () => { await nextTick(); (sheet.value?.querySelector('[role="menuitem"]:not([disabled])') || sheet.value)?.focus?.() })
// 받기 → the sub-room of the folder opens (the store reads the forks again) · 거절 · 거두기 → the folder is no one's again
async function answer(action) {
  if (busy.value) return
  busy.value = true
  err.value = ''
  try {
    const r = await app.answerHandover(app.activeId, h.value.id, action)
    if (gone) return
    if (action === 'accept' && r?.fork?.conv) emit('room', r.fork.conv)
    else close(true)
  } catch (e) {
    if (!gone) err.value = e?.message || '처리하지 못했어요. 잠시 뒤 다시 해 주세요.'
  } finally { busy.value = false }
}
</script>

<template>
  <Teleport to="body">
    <div class="veil" data-test="folder-menu-veil" @click.self="close(true)">
      <div ref="sheet" class="sheet glass blur-in" role="dialog" aria-modal="true" aria-label="폴더 메뉴" tabindex="-1" data-test="folder-menu" :data-path="folder.path"
        @keydown.esc.stop.prevent="close(true)">
        <header>
          <div class="hd">
            <h2>폴더</h2>
            <p class="sub"><span data-no-i18n>{{ folder.path }}/</span> · 파일 {{ folder.count }}개</p>
          </div>
          <button class="x press" aria-label="닫기" data-test="folder-menu-close" @click="close(true)"><Icon name="close" :size="17" /></button>
        </header>

        <div class="menu menu-scroll" role="menu" @keydown="menuKeys">
          <button class="mi press" role="menuitem" data-test="folder-menu-open" @click="emit('open')">
            <span class="ic"><Icon name="folder" :size="18" /></span><span class="mt"><b>열기</b><small>이 폴더의 파일을 봐요</small></span>
          </button>
          <!-- (what a send with the chip does: hands it with a person @ — when this person may hand it — else asks the AI with its files) -->
          <button class="mi press" role="menuitem" data-test="folder-menu-mention" @click="emit('mention')">
            <span class="ic"><Icon name="at" :size="18" /></span>
            <span class="mt"><b>언급하기</b><small>{{ canHand ? '입력창에 이 폴더를 넣어요 · @사람과 함께 보내면 맡겨요' : '입력창에 이 폴더를 넣어요 · 보내면 AI에게 이 폴더의 파일로 물어요' }}</small></span>
          </button>
          <button v-if="canHand" class="mi press" role="menuitem" data-test="folder-menu-hand" @click="emit('hand')">
            <span class="ic"><Icon name="hand" :size="18" /></span><span class="mt"><b>이 폴더 맡기기</b><small>참여자를 골라 이 폴더를 맡겨요 · 받은 사람은 하위 방에서 이 폴더만 고쳐요</small></span><Icon name="chevron" :size="14" />
          </button>
          <button class="mi press" role="menuitem" data-test="folder-menu-share" @click="emit('share')">
            <span class="ic"><Icon name="team" :size="18" /></span><span class="mt"><b>팀원에게 공유</b><small>팀원을 골라 이 폴더의 링크를 보내요 · 프로젝트 참여자만 열 수 있어요</small></span><Icon name="chevron" :size="14" />
          </button>
          <button class="mi press" role="menuitem" data-test="folder-menu-download" :aria-disabled="dl?.busy ? 'true' : null" @click="dl?.busy || emit('download')">
            <span class="ic"><Icon name="down" :size="18" /></span><span class="mt"><b>{{ dl?.busy ? dl.button : '내려받기' }}</b><small>이 폴더의 파일 {{ folder.count }}개를 zip 으로 받아요</small></span>
          </button>
          <template v-if="h">
            <div class="grp" role="group" aria-label="맡은 사람" data-test="folder-menu-handed" :data-stage="h.stage">
              <p class="sec" aria-hidden="true">맡은 사람</p>
              <div class="who">
                <span class="ic"><Icon name="hand" :size="18" /></span>
                <span class="mt"><b><span data-no-i18n>{{ h.to?.name }}</span> <template v-if="h.status === 'offered'">님에게 맡겼어요</template><template v-else>님이 맡았어요</template> · {{ h.stageText }}</b>
                  <small v-if="h.note">부탁 · <span data-no-i18n>「{{ h.note }}」</span></small><small v-else><span data-no-i18n>{{ h.from?.name }}</span> 님이 맡겼어요</small></span>
              </div>
              <button v-if="mineToTake" class="mi press" role="menuitem" data-test="folder-menu-accept" :aria-disabled="busy ? 'true' : null" @click="answer('accept')">
                <span class="ic ok"><Icon name="check" :size="18" /></span><span class="mt"><b>{{ busy ? '받는 중…' : '받기' }}</b><small>이 폴더를 맡은 하위 방이 열려요</small></span>
              </button>
              <button v-if="mineToDecline" class="mi press" role="menuitem" data-test="folder-menu-decline" :aria-disabled="busy ? 'true' : null" @click="answer('decline')">
                <span class="ic"><Icon name="close" :size="18" /></span><span class="mt"><b>거절</b><small>맡긴 사람에게 알려요 · 다시 아무도 맡지 않은 폴더가 돼요</small></span>
              </button>
              <button v-if="mineToCancel" class="mi press" role="menuitem" data-test="folder-menu-cancel" :aria-disabled="busy ? 'true' : null" @click="answer('cancel')">
                <span class="ic"><Icon name="undo" :size="18" /></span><span class="mt"><b>{{ busy ? '거두는 중…' : '맡기기 거두기' }}</b><small>아직 받기 전이에요 · 다시 아무도 맡지 않은 폴더가 돼요</small></span>
              </button>
              <button v-if="h.fork?.conv" class="mi press" role="menuitem" data-test="folder-menu-room" @click="emit('room', h.fork.conv)">
                <span class="ic"><Icon name="branch" :size="18" /></span><span class="mt"><b>하위 방 열기</b><small>이 폴더를 맡은 작업본의 방이에요</small></span><Icon name="chevron" :size="14" />
              </button>
            </div>
          </template>
        </div>
        <p v-if="err || dl?.kind === 'err'" class="err" role="alert" data-test="folder-menu-error">{{ err || dl.text }}</p>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
/* (a file's menu's look — FileCardMenu.vue: a dialog on a computer, a sheet from the bottom on a phone) */
.veil { position: fixed; inset: 0; z-index: 200; background: rgba(0, 0, 0, .28); display: grid; place-items: center; padding: 16px; }
.sheet { width: min(420px, 100%); min-width: 0; box-sizing: border-box; max-height: min(80vh, 640px); max-height: min(80dvh, 640px); overflow: auto; border-radius: 26px; padding: 16px 16px 14px;
  display: flex; flex-direction: column; gap: 8px; background: var(--regular-solid-bg, var(--bubble-agent-bg)); box-shadow: var(--shadow-card); color: var(--text-primary); }
.sheet:focus { outline: none; }
header { display: flex; align-items: flex-start; gap: 8px; }
.hd { flex: 1; min-width: 0; }
h2 { margin: 2px 0 0; font-size: 17px; font-weight: 600; }
.sub { margin: 3px 0 0; font-size: 12.5px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.x { width: 32px; height: 32px; border-radius: 50%; display: grid; place-items: center; background: var(--field-bg); flex: none; color: var(--text-primary); }
.menu, .grp { display: flex; flex-direction: column; gap: 2px; min-height: 0; }
.mi, .who { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 7px 10px; border-radius: 16px; text-align: left; color: var(--text-primary); }
.mi:hover:not([aria-disabled="true"]) { background: var(--cell-bg, rgba(127, 127, 127, .1)); }
.mi[aria-disabled="true"] { opacity: .6; }
.ic { width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; flex: none; background: var(--field-bg); }
.ic.ok { color: var(--color-success); }
.mt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.mt b { font-size: 14.5px; font-weight: 600; overflow-wrap: anywhere; }
.mt small { font-size: 12px; color: var(--text-secondary); line-height: 1.35; overflow-wrap: anywhere; }
.sec { margin: 8px 10px 2px; font-size: 11.5px; font-weight: 600; color: var(--text-secondary); }
.err { margin: 0; color: var(--color-error, #c62828); font-size: 12.5px; overflow-wrap: anywhere; }
@media (max-width: 760px) {
  .veil { place-items: end stretch; padding: 0; }
  .sheet { width: 100%; max-height: 86vh; max-height: 86dvh; border-radius: 24px 24px 0 0; padding: 16px 16px calc(14px + env(safe-area-inset-bottom, 0px)); }
}
</style>
