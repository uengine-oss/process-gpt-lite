<script setup>
// The mail sheet's row of follow-up actions, beside the reply (2026-11-24 사용자: 「메일에 대해서 무조건 답장만 하지는 않는다. 그 회사에 대해서
// 추가적으로 알아볼 수 도 있고.. 기타 액션을 할 수 있어야 하는데... 채팅에 멘션해서 뭔가 후속 작업을 할 수 있어야하는디」 — spec mail-card-actions).
// The server says the row (lib/mailFollow.js): 「이 회사 알아보기」 · 「채팅에서 이어서」 · 「프로젝트로 시작」 · 「프로젝트에서 이어서」, then a few the
// judge picked for this mail (회의 잡기 · 제안서 초안 · ‘…’ 시작 · 폴더에 정리 …). 「대화방에 공유」 is on every row: its pill opens the room picker under
// the row (MailRoomShare.vue — nothing is posted before its 보내기). Any other pill only picks an action: what it will do is said under the row, and
// nothing runs, opens or is sent before that line's button (「프로젝트에서 이어서」: a project picked in its list). An agent action's run stays on
// the card — 「회사 알아본 결과 · 열기」 — while the sheet is closed too (the Home card says it).
// Going on somewhere (the chat, a project, a result), what covers it goes (2026-11-30 휴대폰 녹화: after 「채팅 열기」 the mailbox — the
// messenger's 메일 list — stayed over the chat, 「저기 화면이 닫히든지 해야 모바일에서는 특히 저게 가려지거든」): the sheet, Home on a phone, and a
// floating messenger (over the page on any screen; a messenger docked beside the page stays).
// 「프로젝트로 시작」 · 「프로젝트에서 이어서」 (the same recording: 「채팅으로 시작하기도 있지만 프로젝트를 시작할 수도 있거든」 · 「프로젝트 룸에서 해가지고
// 어떤 특정 프로젝트를 선택해서 들어갈 수도 있어」): the confirm card of 대화를 프로젝트로 made from this mail (server lib/chatProject.js
// offerFromMail — nothing is made before its 「만들기」), or one of the person's projects, picked here, opened with the mail as a chip in its composer.
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import Icon from './Icon.vue'
import { useApp } from '../stores/app.js'
import { useTeam } from '../stores/team.js'
import { mailItem } from '../fileDrag.js'
import { narrow } from '../viewport.js'
import { runLine, openRun } from '../mailFollow.js'
import { whenText } from '../threadList.js'

// atts: the mail's attachments as the sheet has them ({name, size, type}) — 「이 첨부로 묻기」 puts them in the chat (src/mailAttach.js)
const props = defineProps({ action: Object, atts: { type: Array, default: () => [] } })
const emit = defineEmits(['close', 'flow', 'files', 'ask', 'share'])
const app = useApp()
const team = useTeam()
const router = useRouter()
const route = useRoute()
const row = ref(null)
const picked = ref('')
const busy = ref('')
const err = ref('')
let alive = true
onBeforeUnmount(() => { alive = false })
// (the server could not say the row: the chat and the projects are still there — they need nothing of the row's server)
const FALLBACK = [
  { key: 'chat', do: 'chat', icon: 'chat', fixed: true, label: '채팅에서 이어서', go: '채팅 열기', says: '채팅 입력창에 이 메일을 멘션으로 붙여요. 할 일을 적어 보내면 에이전트가 메일을 읽고 해요.' },
  { key: 'project', do: 'project', icon: 'folder', fixed: true, label: '프로젝트로 시작', go: '카드 만들기', says: '이 메일로 시작할 프로젝트의 확인 카드를 채팅에 만들어요. 카드에서 확인하고 「만들기」를 눌러야 프로젝트가 생겨요.' },
  { key: 'inproject', do: 'inproject', icon: 'folder-move', fixed: true, label: '프로젝트에서 이어서', go: '프로젝트 고르기', says: '고른 프로젝트의 입력창에 이 메일을 멘션으로 붙여요. 할 일을 적어 보내면 그 프로젝트에서 에이전트가 메일을 읽고 해요.' },
]
onMounted(async () => {
  try { row.value = (await app.mailFollow(props.action.id)).actions } catch (e) { row.value = FALLBACK; console.warn('[mail follow]', e.message) }
})
// a run as the card says it now (its events come while the agent works), else as the row was told
const runOf = (x) => props.action?.source?.follow?.runs?.[x.key] || x.run || null
const cur = computed(() => (row.value || []).find((x) => x.key === picked.value) || null)
const curRun = computed(() => (cur.value ? runOf(cur.value) : null))
const lines = computed(() => (row.value || []).filter((x) => x.do === 'agent').map((x) => runOf(x)).filter(Boolean))
function pick(x) {
  err.value = ''
  // (the room picker says what it will do itself)
  if (x.do === 'share') { picked.value = ''; emit('share'); return }
  picked.value = picked.value === x.key ? '' : x.key
  if (picked.value && x.do === 'inproject') openProjects()
}

// 「프로젝트에서 이어서」: the person's projects, the newest first (searchable when the list is long)
const LONG = 6
const find = ref('')
const projLoading = ref(false)
const projects = computed(() => [...(app.projects || [])].sort((a, b) => new Date(b.updated_at || 0) - new Date(a.updated_at || 0)))
const shownProjects = computed(() => {
  const w = find.value.trim().toLowerCase()
  return w ? projects.value.filter((p) => String(p.title || '').toLowerCase().includes(w)) : projects.value
})
async function openProjects() {
  find.value = ''
  projLoading.value = !app.projects?.length
  try { await app.loadProjects() } catch (e) { console.warn('[mail follow] projects', e.message) }
  projLoading.value = false
}

// what covers the place the person goes on to goes away: the sheet, Home on a phone, a floating messenger (a docked one stays beside the page)
function uncover() {
  emit('close')
  if (narrow.value) app.dockOpen = false
  if (team.open && team.dockNow === 'float') team.open = false
}
async function toChat() {
  uncover()
  if (route.path !== '/chat') await router.push('/chat')
}
// the card brought into view in the chat (it comes live as well — 'message'; put in here at once when the event is slower)
async function showOffer(offer) {
  const list = app.messages[offer.thread_id]
  if (list && !list.some((m) => m.id === offer.id)) list.push(offer)
  let el = null
  for (let i = 0; i < 30 && !el; i++) { await nextTick(); el = document.querySelector(`.row[data-id="${offer.id}"]`); if (!el) await new Promise((ok) => setTimeout(ok, 60)) }
  el?.scrollIntoView({ block: 'center', behavior: 'smooth' })
}
async function toProject(p) {
  const item = mailItem(props.action)
  picked.value = ''
  uncover()
  await router.push(`/projects/${encodeURIComponent(p.id)}`)
  await app.mailToChat(item)
}

async function go(x, { again = false } = {}) {
  err.value = ''
  const item = mailItem(props.action)
  if (x.do === 'agent') {
    busy.value = x.key
    try { await app.runMailFollow(props.action.id, x.key, again); picked.value = '' } catch (e) { err.value = e.message }
    busy.value = ''
  } else if (x.do === 'chat') {
    // the AI chat with the mail as a chip in its composer — the person writes what to do next
    await toChat()
    await app.mailToChat(item)
  } else if (x.do === 'project') {
    // the confirm card in the chat (the model writes it: a few seconds) — the person checks it there and presses 「만들기」
    busy.value = x.key
    let offer = null
    try { offer = (await app.mailProjectOffer(props.action.id)).offer } catch (e) { err.value = e.message }
    busy.value = ''
    // (the sheet closed while the card was being written: the card is in the chat, and the person is left where they went)
    if (!offer || !alive) return
    picked.value = ''
    await toChat()
    await showOffer(offer)
  } else if (x.do === 'askatt') {
    // the AI chat with the mail and its attachments as chips (the sheet carries it out: it knows the files and their numbers); the names the
    // card kept stand in when the mail itself could not be read this time
    const list = props.atts.length ? props.atts : (props.action?.source?.follow?.atts || []).map((name) => ({ name }))
    picked.value = ''
    emit('ask', list.slice(0, 8).map((a, i) => ({ a, i })))
  } else if (x.do === 'flow') emit('flow', { proc: x.proc, task: x.task })
  else if (x.do === 'file') { picked.value = ''; emit('files') }
}
function open(r) { uncover(); openRun(app, router, r, { phone: narrow.value }) }
</script>

<template>
  <section class="follow" data-test="mail-follow">
    <div class="frow" role="toolbar" aria-label="이 메일로 할 일" data-test="follow-row">
      <span class="cap">이 메일로</span>
      <template v-if="row">
        <button v-for="x in row" :key="x.key" class="fpill press" :class="{ on: picked === x.key, fixed: x.fixed }" :data-test="`follow-${x.key}`" :data-do="x.do"
          :aria-pressed="picked === x.key" :title="x.says" @click="pick(x)">
          <Icon :name="x.icon || 'more'" :size="14" /><span>{{ x.label }}</span>
        </button>
      </template>
      <span v-else class="fpill wait shimmer-text" data-test="follow-loading">할 일을 고르는 중…</span>
    </div>
    <!-- what the picked action will do, and its one button -->
    <div v-if="cur" class="fsay" data-test="follow-say" :data-key="cur.key">
      <p>{{ cur.says }}</p>
      <!-- 「프로젝트에서 이어서」: the person's projects, the newest first — a press opens that one with the mail in its composer -->
      <div v-if="cur.do === 'inproject'" class="pj" data-test="follow-projects">
        <input v-if="projects.length > LONG" v-model="find" class="pfind" type="search" enterkeyhint="search" placeholder="프로젝트 찾기" aria-label="프로젝트 찾기" data-test="follow-project-find" />
        <div class="plist" role="list" aria-label="이어서 할 프로젝트">
          <button v-for="p in shownProjects" :key="p.id" class="pitem press" role="listitem" data-test="follow-project" :data-project="p.id" @click="toProject(p)">
            <Icon name="folder" :size="14" /><span class="pt" data-no-i18n>{{ p.title }}</span><small>{{ whenText(p.updated_at) }}</small><Icon name="chevron" :size="12" />
          </button>
          <p v-if="projLoading && !projects.length" class="pnone shimmer-text">프로젝트를 불러오는 중…</p>
          <p v-else-if="!projects.length" class="pnone" data-test="follow-project-none">아직 프로젝트가 없어요 · 「프로젝트로 시작」으로 만들 수 있어요</p>
          <p v-else-if="!shownProjects.length" class="pnone" data-test="follow-project-nomatch">맞는 프로젝트가 없어요</p>
        </div>
      </div>
      <div class="row">
        <button class="pill-btn sm" data-test="follow-cancel" @click="picked = ''">취소</button>
        <template v-if="curRun?.status === 'done'">
          <button class="pill-btn sm" data-test="follow-again" :disabled="!!busy" @click="go(cur, { again: true })">다시 하기</button>
          <button class="dark-btn sm" data-test="follow-open" @click="open(curRun)">결과 열기</button>
        </template>
        <button v-else-if="cur.do !== 'inproject'" class="dark-btn sm" data-test="follow-go" :disabled="!!busy || curRun?.status === 'running'" @click="go(cur, { again: curRun?.status === 'failed' })">
          {{ busy === cur.key ? (cur.do === 'project' ? '카드 만드는 중…' : '시작하는 중…') : curRun?.status === 'running' ? '하는 중…' : cur.go || '하기' }}
        </button>
      </div>
    </div>
    <!-- an agent action's run: where its result is (the conversation, the instance) -->
    <template v-for="r in lines" :key="r.key">
      <button v-if="r.status === 'done'" class="fnote press" data-test="follow-run" :data-key="r.key" data-status="done" @click="open(r)">
        <Icon name="check" :size="14" /><span>{{ runLine(r) }}</span><Icon name="chevron" :size="12" />
      </button>
      <p v-else class="fnote" :class="r.status" data-test="follow-run" :data-key="r.key" :data-status="r.status">
        <Icon :name="r.status === 'running' ? 'clock' : 'alert'" :size="14" /><span :class="{ 'shimmer-text': r.status === 'running' }">{{ runLine(r) }}</span>
      </p>
    </template>
    <p v-if="err" class="err" data-test="follow-error">{{ err }}</p>
  </section>
</template>

<style scoped>
.follow { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
/* one line that scrolls sideways when it is full (a phone): the last pill shows a little, cut — never squeezed */
.frow { display: flex; align-items: center; gap: 6px; overflow-x: auto; overscroll-behavior-x: contain; scrollbar-width: none; padding: 2px 0; min-width: 0;
  -webkit-mask-image: linear-gradient(90deg, #000 calc(100% - 18px), transparent); mask-image: linear-gradient(90deg, #000 calc(100% - 18px), transparent); padding-right: 18px; }
.frow::-webkit-scrollbar { display: none; }
.cap { flex: none; font-size: 12.5px; color: var(--text-secondary); margin-right: 2px; }
.fpill { flex: none; display: inline-flex; align-items: center; gap: 5px; height: 32px; padding: 0 12px; border-radius: 9999px; font-size: 13px; white-space: nowrap;
  color: var(--text-primary); background: var(--field-bg); border: 1px solid var(--hairline); }
.fpill > :deep(svg) { flex: none; color: var(--text-secondary); }
.fpill.fixed { background: var(--chip-bg); }
.fpill.on { background: #1d1d1f; color: #fff; border-color: #1d1d1f; }
.fpill.on > :deep(svg) { color: rgba(255 255 255 / .8); }
:root[data-theme="dark"] .fpill.on { background: #f5f5f7; color: #1d1d1f; border-color: #f5f5f7; }
:root[data-theme="dark"] .fpill.on > :deep(svg) { color: rgba(29 29 31 / .7); }
.fpill.wait { color: var(--text-secondary); }
.fsay { border-radius: 16px; padding: 10px 12px; background: var(--chip-bg); display: flex; flex-direction: column; gap: 6px; }
.fsay p { margin: 0; font-size: 13.5px; line-height: 1.55; overflow-wrap: anywhere; word-break: keep-all; }
.row { display: flex; justify-content: flex-end; flex-wrap: wrap; gap: 8px; }
.sm { height: 38px; }
.pill-btn:disabled, .dark-btn:disabled { opacity: .5; }
:root[data-theme="dark"] .dark-btn { background: #f5f5f7; color: #1d1d1f; }
.fnote { margin: 0; align-self: flex-start; display: inline-flex; align-items: center; gap: 6px; max-width: 100%; min-height: 30px; padding: 0 12px; border-radius: 9999px;
  font-size: 13px; color: var(--text-primary); background: var(--field-bg); text-align: left; }
.fnote > :deep(svg) { flex: none; color: var(--text-secondary); }
.fnote span { overflow-wrap: anywhere; }
.fnote.failed { color: #c2410c; }
.err { margin: 0; font-size: 13px; color: #c2410c; overflow-wrap: anywhere; }
/* 「프로젝트에서 이어서」: the picker — rows a finger can hit, a list that scrolls in itself when long */
.pj { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
.pfind { height: 38px; padding: 0 12px; border-radius: 12px; border: 1px solid var(--hairline); background: var(--field-bg); color: var(--text-primary); font-size: 14px; min-width: 0; }
.plist { display: flex; flex-direction: column; gap: 4px; max-height: 232px; overflow-y: auto; overscroll-behavior: contain; min-width: 0; }
.pitem { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 0 12px; border-radius: 12px; background: var(--field-bg); color: var(--text-primary); text-align: left; min-width: 0; }
.pitem > :deep(svg) { flex: none; color: var(--text-secondary); }
.pt { flex: 1; min-width: 0; font-size: 14px; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.pitem small { flex: none; font-size: 12px; color: var(--text-tertiary); }
.pnone { margin: 0; font-size: 13px; color: var(--text-secondary); }
</style>
