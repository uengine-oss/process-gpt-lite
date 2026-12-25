<script setup>
// The bar of the picked files — in the composer's place while files are picked (ChatColumn.vue; change file-multi-select, spec
// file-multi-select): ×, 「N개 골랐어요」 (a status a screen reader reads), what pressing a file does now, and what to do with them — 새 프로젝트로 ·
// 프로젝트로 보내기 · 팀원에게 공유 · 내려받기, and with one picked its own menu (⋯). Held · right-clicked while picking, a file opens the same
// actions as a menu (「고른 파일 N개」 — 2026-12-11 녹화: 「여러 개를 선택한 다음에 이걸 길게 다시 눌러가지고 프로젝트로 전송한다든지 …」).
// Each action is what the app already does: the share picker of 「모두 공유」, the download of the file menu or the zip of 「모두 내려받기」, the
// confirm card of 「프로젝트로 시작」 (src/fileBatch.js), the person's projects (FileToProjectSheet.vue). Done, the picking ends; failed, it
// stays and says why here.
// 글도 (change multi-select-messages — 2026-12-12 「멀티셀렉트에는 파일이외에 생성된 글, 내가 쓴글 모두가 대상이 된다. 그걸 통으로 컨텍스트로 넘겨서
// 프로젝트를 만들거나 전달할 수 있는 것이다」): AI answers and a person's words are picked with the files. 새 프로젝트로 · 프로젝트로 보내기 · 팀원에게
// 공유 carry them all as one context, in the chat's order (server lib/pickedWords.js — the words as written, who wrote each; the files as
// copies); 내려받기 takes the files only (the words go with the context actions — the proposal's delegated judgment).
import { computed, ref, watch, nextTick, onMounted, onBeforeUnmount, markRaw } from 'vue'
import { useRouter } from 'vue-router'
import Icon from './Icon.vue'
import FileItemMenu from './FileItemMenu.vue'
import FileToProjectSheet from './FileToProjectSheet.vue'
import { useApp } from '../stores/app.js'
import { useTeam, shareable } from '../stores/team.js'
import { pick, endPick, pickedMsgs, viewKeyOf, keepOnly } from '../fileSelect.js'
import { abilities, canShare, canDownload, canProject, zipNameFor, isWords, pickedText } from '../fileSelectRules.js'
import { saveArtifact, useZipDownload, FAILED } from '../artifactsZip.js'
import { openArtifact } from '../artifacts.js'
import { startFilesProject } from '../fileBatch.js'
import { menuKeys } from '../menuKeys.js'
import { isEnglish } from '../i18n/lang.js'

const app = useApp()
const team = useTeam()
const router = useRouter()
const msgs = computed(() => (pick.on ? pickedMsgs() : []))
const n = computed(() => msgs.value.length)
const can = computed(() => abilities(msgs.value, { shareable }))
// what is picked, in a word: 파일 · 글 · 글 · 파일 (the bar's name, the menu's head)
const kindWord = computed(() => (!can.value.words ? '파일' : can.value.files ? '글 · 파일' : '글'))
// a message's words as its name in a list: its first line, short
const wordsName = (m) => { const t = String(m.content?.text || '').split('\n').map((l) => l.replace(/^#{1,6}\s*/, '').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').trim()).find(Boolean) || ''; return t.length > 30 ? `${t.slice(0, 29)}…` : t }
const nameOf = (m) => (isWords(m) ? `「${wordsName(m)}」` : m.content?.name || '')
const busy = ref('')            // the action going: project · share · download
const err = ref('')
const dl = useZipDownload()
let gone = false
onBeforeUnmount(() => { gone = true })

// another view (a room, a conversation, a sub-topic, a tab): the picking ends; a card gone from the page: out of it
watch(() => viewKeyOf(app), (k) => { if (pick.on && k !== pick.view) endPick('view') })
watch(() => (app.messages[app.activeId] || []).length, () => {
  if (!pick.on) return
  const here = new Set((app.messages[app.activeId] || []).map((m) => String(m.id)))
  // (a file kept out of my list on this device is still on the page — app.artifactCandidates, change artifact-list-remove)
  for (const x of app.artifactCandidates?.items || []) here.add(String(x.msg.id))
  keepOnly(here)
})
// (the bar going away with its column — another page: the picking does not stay behind)
onBeforeUnmount(() => { if (pick.on) endPick('view') })
// Esc: ends it — unless a dialog or a menu is open (it is theirs), or the files' box (it closes first)
function onKey(e) {
  if (e.key !== 'Escape' || !pick.on || pick.menu || sheet.value || one.value) return
  if (document.querySelector('[aria-modal="true"], [data-test="pile-box"]')) return
  e.preventDefault()
  endPick('esc')
}
onMounted(() => window.addEventListener('keydown', onKey))
onBeforeUnmount(() => window.removeEventListener('keydown', onKey))
watch(n, () => { err.value = '' })

// 새 프로젝트로: the confirm card (the same files again: the same card)
async function toNew() {
  if (busy.value || !can.value.project) return
  busy.value = 'project'; err.value = ''
  closeMenu()
  try {
    const list = msgs.value.filter(canProject)
    await startFilesProject(app, router, list)
    if (!gone) endPick('done')
  } catch (e) { if (!gone) err.value = e.message || '프로젝트 카드를 만들지 못했어요. 다시 눌러 주세요.' } finally { busy.value = '' }
}
// 프로젝트로 보내기: the person's projects (FileToProjectSheet.vue)
const sheet = ref(false)
function toProject() { if (busy.value || !can.value.project) return; closeMenu(); err.value = ''; sheet.value = true }
function sent(r) {
  sheet.value = false
  const f = r?.copied?.length || 0
  const w = r?.words || 0
  const what = [w ? `글 ${w}개` : '', f ? `파일 ${f}개` : ''].filter(Boolean).join(' · ')
  const left = r?.leftOut || ''
  app.notice = { text: what ? `「${r.project.title}」 프로젝트로 ${what}를 보냈어요${left ? ` · ${left}` : ''}` : left || '보낸 것이 없어요', tone: what ? 'ok' : 'warn' }
  endPick('done')
}
// 팀원에게 공유: the share picker of 「모두 공유」 with the ones it takes
function share() {
  if (busy.value || !can.value.share) return
  closeMenu()
  const list = msgs.value.filter((m) => canShare(m, shareable))
  const left = n.value - list.length
  team.startShare(list)
  if (left) app.notice = { text: `${left}개는 공유할 수 없어 뺐어요`, tone: 'warn' }
  endPick('done')
}
// 내려받기: one — the file menu's; more — one zip of them (the jobs of 「모두 내려받기」: their limits, turns and words)
async function download() {
  if (busy.value || !can.value.download) return
  closeMenu()
  const list = msgs.value.filter(canDownload)
  busy.value = 'download'; err.value = ''
  // (words picked too: they are not downloaded — said with the notice)
  const wordsLeft = can.value.words ? ' · 글은 빼고 파일만 받아요' : ''
  try {
    if (list.length === 1) {
      await saveArtifact(list[0])
      if (!gone) { app.notice = { text: `내려받았어요${wordsLeft}`, tone: 'ok' }; endPick('done') }
    } else {
      const ok = await dl.start({ ids: list.map((m) => m.id), name: zipNameFor(list.length, isEnglish) })
      if (gone) return
      if (ok) { app.notice = { text: `${dl.st.text || '내려받기를 시작했어요'}${wordsLeft}`, tone: 'ok' }; endPick('done') } else err.value = dl.st.text || FAILED
    }
  } catch (e) { if (!gone) err.value = e?.message || FAILED } finally { busy.value = '' }
}
const dlLabel = computed(() => (busy.value === 'download' ? (dl.st.button || '내려받는 중…') : '내려받기'))

// one picked: its own menu (a file's: 열기 · 언급하기 · 지식에 정리 …; an answer's or a person's words: their message menu — AnswerShareSheet.vue)
const one = ref(null)
function oneMenu(e) {
  closeMenu()
  const m = msgs.value[0]
  if (!m) return
  const from = e?.currentTarget || null
  if (isWords(m)) app.answerShare = { msg: m, step: 'menu', ...(m.role === 'user' ? { mine: true } : {}), ...(from ? { from: markRaw(from) } : {}) }
  else one.value = { msg: m, from }
}
const openOne = () => { const m = one.value?.msg; if (m) openArtifact(app, router, m) }

// the picked files' menu (held · right-clicked · ⋯ while picking — src/fileSelect.js holdFile · moreFile)
const menuEl = ref(null)
function closeMenu(back = false) {
  const from = pick.menu?.from
  pick.menu = null
  if (back && from?.isConnected) from.focus?.({ preventScroll: true })
}
watch(() => pick.menu, async (m) => {
  if (!m) return
  await nextTick()
  menuEl.value?.querySelector('[role="menuitem"]:not([aria-disabled="true"])')?.focus?.()
})
const stop = () => { closeMenu(); endPick('close') }
const say = (k) => (can.value[k] ? null : can.value.why[k])
</script>

<template>
  <div class="fsel glass" role="toolbar" :aria-label="`고른 ${kindWord}`" data-test="pick-bar" :data-count="n" :data-words="can.words || null">
    <div class="top">
      <button class="x press" aria-label="고르기 끝내기" title="고르기 끝내기" data-test="pick-close" @click="endPick('close')"><Icon name="close" :size="16" /></button>
      <div class="hd">
        <p class="n" role="status" aria-live="polite" data-test="pick-count">{{ n }}개 골랐어요</p>
        <small class="tip">글이나 파일을 누르면 더 고르거나 빼요</small>
      </div>
      <button v-if="n === 1" class="x press" :aria-label="can.words ? '이 글의 메뉴' : '이 파일의 메뉴'" :title="can.words ? '이 글의 메뉴' : '이 파일의 메뉴'" aria-haspopup="dialog" data-test="pick-more" @click="oneMenu"><Icon name="more" :size="16" /></button>
    </div>
    <div class="acts">
      <button class="act press" data-test="pick-new-project" :aria-disabled="!can.project || !!busy ? 'true' : null" :aria-busy="busy === 'project' ? 'true' : null" :title="say('project')" @click="toNew">
        <Icon name="plus" :size="18" /><span :class="{ 'shimmer-text': busy === 'project' }">{{ busy === 'project' ? '준비하는 중…' : '새 프로젝트로' }}</span>
      </button>
      <button class="act press" data-test="pick-to-project" :aria-disabled="!can.project || !!busy ? 'true' : null" :title="say('project')" aria-haspopup="dialog" @click="toProject">
        <Icon name="folder" :size="18" /><span>프로젝트로 보내기</span>
      </button>
      <button class="act press" data-test="pick-share" :aria-disabled="!can.share || !!busy ? 'true' : null" :title="say('share')" aria-haspopup="dialog" @click="share">
        <Icon name="team" :size="18" /><span>팀원에게 공유</span>
      </button>
      <button class="act press" data-test="pick-download" :aria-disabled="!can.download || !!busy ? 'true' : null" :aria-busy="busy === 'download' ? 'true' : null" :title="say('download')" @click="download">
        <Icon name="down" :size="18" /><span>{{ dlLabel }}</span>
      </button>
    </div>
    <p v-if="err" class="err" role="alert" data-test="pick-error">{{ err }}</p>
  </div>

  <!-- the picked files' menu: the same actions in words -->
  <Teleport to="body">
    <div v-if="pick.menu" class="fsveil" data-test="pick-menu-veil" @click.self="closeMenu(true)">
      <div ref="menuEl" class="fsmenu glass blur-in" role="dialog" aria-modal="true" :aria-label="`고른 ${kindWord} 메뉴`" tabindex="-1" data-test="pick-menu" @keydown.esc.stop.prevent="closeMenu(true)">
        <header>
          <div class="hd"><h2>고른 {{ kindWord }} {{ n }}개</h2><p v-if="can.words && can.files" class="kinds" data-test="pick-menu-kinds">{{ pickedText(msgs) }}</p><p class="sub" data-no-i18n>{{ msgs.map(nameOf).join(' · ') }}</p></div>
          <button class="x press" aria-label="닫기" data-test="pick-menu-close" @click="closeMenu(true)"><Icon name="close" :size="17" /></button>
        </header>
        <div class="menu menu-scroll" role="menu" @keydown="menuKeys">
          <button class="mi press" role="menuitem" data-test="pick-menu-new-project" :aria-disabled="!can.project ? 'true' : null" @click="toNew">
            <span class="ic"><Icon name="plus" :size="18" /></span><span class="mt"><b>새 프로젝트로 시작</b><small>{{ say('project') || (can.words ? '고른 글과 파일을 한 맥락으로 담아 새 프로젝트를 만들어요 · 만들기 전에 한 번 더 물어봐요' : '고른 파일을 담아 새 프로젝트를 만들어요 · 만들기 전에 한 번 더 물어봐요') }}</small></span>
          </button>
          <button class="mi press" role="menuitem" data-test="pick-menu-to-project" :aria-disabled="!can.project ? 'true' : null" @click="toProject">
            <span class="ic"><Icon name="folder" :size="18" /></span><span class="mt"><b>프로젝트로 보내기</b><small>{{ say('project') || (can.words ? '내 다른 프로젝트에 한 맥락으로 넣어요 · 글은 문서 하나로, 파일은 사본으로' : '내 다른 프로젝트에 사본을 넣어요') }}</small></span><Icon name="chevron" :size="14" />
          </button>
          <button class="mi press" role="menuitem" data-test="pick-menu-share" :aria-disabled="!can.share ? 'true' : null" @click="share">
            <span class="ic"><Icon name="team" :size="18" /></span><span class="mt"><b>팀원에게 공유</b><small>{{ say('share') || (can.words ? '팀원을 골라 고른 글과 파일을 차례대로 보내요' : '팀원을 골라 고른 파일을 보내요') }}</small></span><Icon name="chevron" :size="14" />
          </button>
          <button class="mi press" role="menuitem" data-test="pick-menu-download" :aria-disabled="!can.download ? 'true' : null" @click="download">
            <span class="ic"><Icon name="down" :size="18" /></span><span class="mt"><b>내려받기</b><small>{{ say('download') || (can.words ? '고른 파일만 저장해요 · 글은 빼요' : n > 1 ? '고른 파일을 zip 하나로 저장해요' : '이 파일을 기기에 저장해요') }}</small></span>
          </button>
          <button class="mi press" role="menuitem" data-test="pick-menu-stop" @click="stop">
            <span class="ic"><Icon name="close" :size="18" /></span><span class="mt"><b>고르기 끝내기</b><small>고른 것을 모두 풀어요</small></span>
          </button>
        </div>
      </div>
    </div>
  </Teleport>
  <FileItemMenu v-if="one" :msg="one.msg" :from="one.from" @close="one = null" @open="openOne" />
  <FileToProjectSheet v-if="sheet" :msgs="msgs.filter(canProject)" @close="sheet = false" @new="sheet = false; toNew()" @sent="sent" />
</template>

<style scoped>
/* in the composer's place (ChatColumn .foot): its width, over the files' pile and its box (z 8 · lifted 22) */
.fsel { position: relative; z-index: 30; width: 512px; max-width: calc(100vw - 32px); box-sizing: border-box; margin: 0 auto; border-radius: 22px; padding: 8px 10px;
  display: flex; align-items: center; gap: 8px; background: var(--regular-solid-bg, var(--bubble-agent-bg)); box-shadow: var(--shadow-card); color: var(--text-primary); }
.top { display: flex; align-items: center; gap: 8px; min-width: 0; flex: 1; }
.hd { flex: 1; min-width: 0; display: flex; flex-direction: column; }
.n { margin: 0; font-size: 14.5px; font-weight: 600; white-space: nowrap; }
.tip { font-size: 11.5px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.x { width: 34px; height: 34px; border-radius: 50%; display: grid; place-items: center; background: var(--field-bg); flex: none; color: var(--text-primary); }
.acts { display: flex; gap: 2px; flex: none; }
.act { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; min-width: 64px; height: 50px; padding: 4px 6px; border-radius: 14px; color: var(--text-primary); font-size: 11.5px; line-height: 1.2; text-align: center; }
.act:hover:not([aria-disabled="true"]) { background: var(--cell-bg, rgba(127, 127, 127, .1)); }
.act[aria-disabled="true"]:not([aria-busy="true"]) { opacity: .4; }
.act span { white-space: nowrap; }
.err { position: absolute; left: 12px; right: 12px; bottom: calc(100% + 6px); margin: 0; padding: 6px 10px; border-radius: 12px; background: var(--regular-solid-bg, #fff); box-shadow: var(--shadow-card);
  color: var(--color-error, #c62828); font-size: 12.5px; overflow-wrap: anywhere; }
/* a phone: two rows — ×, how many, the tip, ⋯; then the four actions, each as wide */
@media (max-width: 760px) {
  .fsel { flex-direction: column; align-items: stretch; gap: 4px; width: auto; max-width: none; margin: 0; padding: 8px 8px 6px; }
  .acts { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .act { min-width: 0; padding: 4px 2px; font-size: 11px; }
  .act span { white-space: normal; word-break: keep-all; overflow-wrap: anywhere; }
}

/* the picked files' menu — the file menu's look (FileCardMenu.vue) */
.fsveil { position: fixed; inset: 0; z-index: 200; background: rgba(0, 0, 0, .28); display: grid; place-items: center; padding: 16px; }
.fsmenu { width: min(420px, 100%); min-width: 0; box-sizing: border-box; max-height: min(80vh, 640px); max-height: min(80dvh, 640px); overflow: auto; border-radius: 26px; padding: 16px 16px 14px;
  display: flex; flex-direction: column; gap: 8px; background: var(--regular-solid-bg, var(--bubble-agent-bg)); box-shadow: var(--shadow-card); color: var(--text-primary); }
.fsmenu:focus { outline: none; }
.fsmenu header { display: flex; align-items: flex-start; gap: 8px; }
.fsmenu h2 { margin: 2px 0 0; font-size: 17px; font-weight: 600; }
.fsmenu .kinds { margin: 3px 0 0; font-size: 12.5px; font-weight: 600; color: var(--text-secondary); }
.fsmenu .sub { margin: 3px 0 0; font-size: 12.5px; color: var(--text-secondary); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.fsmenu .x { width: 32px; height: 32px; }
.menu { display: flex; flex-direction: column; gap: 2px; }
.mi { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 7px 10px; border-radius: 16px; text-align: left; color: var(--text-primary); }
.mi:hover:not([aria-disabled="true"]) { background: var(--cell-bg, rgba(127, 127, 127, .1)); }
.mi[aria-disabled="true"] { opacity: .5; }
.ic { width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; flex: none; background: var(--field-bg); }
.mt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.mt b { font-size: 14.5px; font-weight: 600; }
.mt small { font-size: 12px; color: var(--text-secondary); line-height: 1.35; overflow-wrap: anywhere; }
@media (max-width: 760px) {
  .fsveil { place-items: end stretch; padding: 0; }
  .fsmenu { width: 100%; max-height: 86vh; max-height: 86dvh; border-radius: 24px 24px 0 0; padding: 16px 16px calc(14px + env(safe-area-inset-bottom, 0px)); }
}
</style>
