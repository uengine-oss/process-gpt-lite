<script setup>
// 프로젝트 산출물의 구글 드라이브 동기화 띠와 시트(server lib/driveSync.js — change artifacts-drive-sync, spec project-drive-sync). One line
// under the 「산출물」 head of the project's box (ArtifactStack.vue — the pile's box) and list (ArtifactList.vue — the right column): what the
// server says — 켜기 전 「구글 드라이브와 동기화」 · N분 전 맞춤 · 앞선 파일 N개 · 지금 동기화 · 맞추는 중 · 차례 · 멈춘 까닭 · 아카이브됨. Pressed:
// the sheet (account — its owner's only —, folder, 지금 동기화, 오래 바뀌지 않으면 아카이브, 아카이브 · 되살리기 · 동기화 끄기). Nothing here decides:
// every state and every 「may」 comes from the server; a button the server refuses says why.
import { ref, computed, watch, onMounted, onBeforeUnmount } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { api } from '../api.js'
import { connectWithCare } from '../googleConnect.js'
import Icon from './Icon.vue'

const props = defineProps({ thread: { type: Object, required: true }, place: { type: String, default: 'pile' } })
const emit = defineEmits(['open'])
const route = useRoute()
const router = useRouter()
const s = ref(null)
const sheet = ref(false)
const confirmArchive = ref(false)
const confirmOff = ref(false)
const busy = ref('')
const err = ref('')
const done = ref('')
const allowArchive = ref(true)
const id = computed(() => props.thread?.id)

const minutesAgo = (at) => {
  if (!at) return ''
  const m = Math.max(0, Math.round((Date.now() - new Date(at).getTime()) / 60000))
  return m < 1 ? '방금' : m < 60 ? `${m}분 전` : m < 1440 ? `${Math.round(m / 60)}시간 전` : `${Math.round(m / 1440)}일 전`
}
const day = (at) => { if (!at) return ''; const d = new Date(at); return `${d.getMonth() + 1}월 ${d.getDate()}일` }

// the band's one line and its kind (what the server said, in words)
const band = computed(() => {
  const x = s.value
  if (!x || x.available === false) return null
  if (!x.on) return x.can?.turnOn ? { kind: 'off', text: '구글 드라이브와 동기화' } : null
  if (x.state === 'archived') return { kind: 'archived', text: x.phase === 'restoring' ? '드라이브에서 되받는 중' : '아카이브됨 · 드라이브 사본으로 열어요' }
  if (x.phase === 'syncing' || x.phase === 'archiving') {
    const p = x.progress?.total ? ` · ${x.progress.done}/${x.progress.total}` : ''
    return { kind: 'busy', text: `${x.phase === 'archiving' ? '아카이브하는 중' : '맞추는 중'}${p}` }
  }
  if (x.phase === 'queued') return { kind: 'busy', text: `차례를 기다려요 · 앞에 ${x.queue}개` }
  if (x.phase === 'preparing') return { kind: 'busy', text: '준비 중' }
  if (x.stop) return { kind: 'stop', text: x.stop.message }
  if (x.ahead) return { kind: 'ahead', text: `드라이브보다 앞선 파일 ${x.ahead}개`, now: x.can?.now }
  if (x.driveChanged?.length) return { kind: 'ahead', text: `드라이브에서 바뀐 파일 ${x.driveChanged.length}개` }
  return { kind: 'ok', text: x.syncedAt ? `드라이브 · ${minutesAgo(x.syncedAt)} 맞춤` : '드라이브 · 준비 중' }
})
const busyPhase = computed(() => s.value && s.value.on && s.value.phase && s.value.phase !== 'idle')

async function load() {
  if (!id.value) return
  try { s.value = await api(`/threads/${id.value}/drive-sync`); err.value = '' } catch (e) { if (e.status !== 404) err.value = e.message }
  if (s.value?.archive) allowArchive.value = s.value.archive.ok
}
let poll = null
const arm = () => {
  clearTimeout(poll)
  poll = setTimeout(async () => { await load(); arm() }, busyPhase.value ? 2500 : sheet.value ? 15000 : 60000)
}
onMounted(async () => { await load(); arm(); if (route.query?.drive === '1') openSheet() })
onBeforeUnmount(() => clearTimeout(poll))
watch(id, async () => { s.value = null; sheet.value = false; await load(); arm() })
watch(busyPhase, arm)
watch(() => route.query?.drive, (v) => { if (v === '1') openSheet() })

function openSheet() { sheet.value = true; done.value = ''; err.value = ''; emit('open'); load() }
function closeSheet() {
  sheet.value = false; confirmArchive.value = false; confirmOff.value = false
  if (route.query?.drive) { const { drive, ...rest } = route.query; router.replace({ query: rest }).catch(() => {}) }
}
async function act(what, path, { method = 'POST', body, say = '' } = {}) {
  busy.value = what; err.value = ''; done.value = ''
  try {
    s.value = await api(`/threads/${id.value}/drive-sync${path}`, { method, body })
    done.value = say
    arm()
    return true
  } catch (e) {
    // (no connection, or no upload scope yet: the same consent as the chat's chip — back to this screen)
    if (e.code === 'google_not_connected' || e.code === 'drive_upload_scope') {
      err.value = e.message
      const go = await connectWithCare(e.code === 'drive_upload_scope' ? { scopes: ['drive_upload'] } : { always: true }).catch((x) => { err.value = x.message; return false })
      if (go) return false
    } else err.value = e.message
    return false
  } finally { busy.value = '' }
}
const turnOn = () => act('on', '', { body: { archive: allowArchive.value }, say: '동기화를 켰어요. 드라이브에 폴더를 만들고 올리는 중이에요.' })
const syncNow = () => act('now', '/now', { say: '' })
const overwrite = () => act('overwrite', '/overwrite', { say: '다음 차례에 서버 판으로 덮어요.' })
const setAllow = (v) => act('allow', '', { body: { allowArchive: v } })
const postpone = () => act('postpone', '/postpone', { say: '바뀌지 않은 날을 처음부터 다시 세요.' })
const restart = () => act('restart', '/restart', { say: '새 드라이브 폴더로 다시 시작했어요.' })
const restore = () => act('restore', '/restore', { say: '드라이브에서 되받기 시작했어요.' })
async function archiveNow() { if (await act('archive', '/archive', { say: '아카이브를 시작했어요. 드라이브 사본을 대조한 뒤 아카이브해요.' })) confirmArchive.value = false }
async function turnOff() { if (await act('off', '', { method: 'DELETE', say: '동기화를 껐어요. 드라이브 폴더는 그대로예요.' })) confirmOff.value = false }
const fix = () => connectWithCare(s.value?.stop?.code === 'drive_upload_scope' ? { scopes: ['drive_upload'] } : { always: true }).catch((e) => { err.value = e.message })
const ownerFix = computed(() => s.value?.mine && ['google_not_connected', 'google_expired', 'drive_upload_scope', 'other_account'].includes(s.value?.stop?.code))
</script>

<template>
  <div v-if="band" class="dsb" :class="[place, band.kind]" data-test="drive-sync-band" :data-kind="band.kind" :data-state="s?.state || 'off'">
    <button class="line press" data-test="drive-sync-open" aria-haspopup="dialog" @click="openSheet">
      <Icon :name="band.kind === 'archived' ? 'folder' : band.kind === 'stop' ? 'alert' : band.kind === 'busy' ? 'refresh' : 'cloud'" :size="14" />
      <span class="bt" data-test="drive-sync-text">{{ band.text }}</span>
    </button>
    <button v-if="band.now" class="now press" data-test="drive-sync-now" :disabled="!!busy" @click.stop="syncNow">지금 동기화</button>
  </div>
  <Teleport to="body">
    <div v-if="sheet && s" class="dss-back" data-test="drive-sync-sheet-back" @click.self="closeSheet">
      <div class="dss" role="dialog" aria-modal="true" aria-label="구글 드라이브와 동기화" data-test="drive-sync-sheet">
        <header>
          <b>구글 드라이브와 동기화</b>
          <button class="x press" aria-label="닫기" data-test="drive-sync-close" @click="closeSheet"><Icon name="close" :size="16" /></button>
        </header>
        <!-- 켜기 전 -->
        <template v-if="!s.on">
          <p class="lead">이 프로젝트 폴더의 파일을 내 구글 드라이브의 새 폴더에 {{ s.everyMin || 60 }}분마다 맞춰 둬요. 서버에서 드라이브로 한 방향이고, 드라이브에서 고친 파일은 덮어쓰지 않아요. Lite 는 자기가 만든 폴더와 파일만 바꿔요.</p>
          <label class="opt" data-test="drive-sync-allow-archive">
            <input v-model="allowArchive" type="checkbox">
            <span><b>오래 바뀌지 않으면 아카이브</b><small>30일 동안 바뀐 것이 없으면 7일 전에 알린 뒤 아카이브해요. 드라이브 사본을 크기 · MD5 로 대조한 뒤에만 하고, 서버 사본은 30일 뒤 지워요. 언제든 되살릴 수 있고, 방에 말을 보내면 저절로 되살려요. 회사 Google 계정으로 켠 동기화에서만 해요.</small></span>
          </label>
          <div class="acts"><button class="pri press" data-test="drive-sync-turn-on" :disabled="!!busy" @click="turnOn">{{ busy === 'on' ? '켜는 중…' : '동기화 켜기' }}</button></div>
        </template>
        <template v-else>
          <dl class="facts">
            <dt>드라이브</dt>
            <dd data-test="drive-sync-account">{{ s.mine ? s.account : `${s.registrant?.name || ''}의 구글 드라이브` }}</dd>
            <dt>드라이브 폴더</dt>
            <dd><span data-no-i18n>{{ s.folder?.name }}</span> <a v-if="s.folder?.link" :href="s.folder.link" target="_blank" rel="noopener" data-test="drive-sync-link">드라이브에서 열기</a></dd>
            <dt>마지막으로 맞춘 때</dt>
            <dd data-test="drive-sync-synced">{{ s.syncedAt ? minutesAgo(s.syncedAt) : '아직 없어요' }}</dd>
          </dl>
          <p v-if="band.kind === 'stop'" class="warn" data-test="drive-sync-stop">{{ s.stop.message }}<template v-if="s.stop.accounts"> ({{ s.stop.accounts.started }} → {{ s.stop.accounts.now }})</template></p>
          <div v-if="ownerFix || s.can?.restart" class="acts">
            <button v-if="ownerFix" class="press" data-test="drive-sync-fix" @click="fix">{{ s.stop?.code === 'drive_upload_scope' ? 'Drive 에 올리기 허용' : s.stop?.code === 'other_account' ? '그 계정으로 다시 연결' : 'Google 연결(로그인한 계정으로)' }}</button>
            <button v-if="s.can?.restart || (s.mine && s.stop?.code === 'other_account')" class="press" data-test="drive-sync-restart" :disabled="!!busy" @click="restart">새 폴더로 다시 시작</button>
          </div>
          <template v-if="s.state === 'archived'">
            <p class="lead" data-test="drive-sync-archived">아카이브됨 · {{ day(s.archive?.archivedAt) }}. 산출물은 드라이브 사본으로 열어요.<template v-if="!s.archive?.purgedAt"> 서버 사본은 {{ day(s.archive?.purgeAt) }}에 지워요.</template></p>
            <p v-if="s.archive?.purgeTry?.line" class="warn" data-test="drive-sync-purge-try">드라이브 사본이 서버 사본과 달라요 — {{ s.archive.purgeTry.line }}</p>
          </template>
          <template v-else>
            <p v-if="s.ahead" class="row">드라이브보다 앞선 파일 {{ s.ahead }}개</p>
            <div v-if="s.driveChanged?.length" class="row" data-test="drive-sync-changed">
              <span>드라이브에서 바뀐 파일 {{ s.driveChanged.length }}개 — 덮어쓰지 않았어요</span>
              <ul data-no-i18n><li v-for="p in s.driveChanged.slice(0, 5)" :key="p">{{ p }}</li></ul>
              <button v-if="s.can?.overwrite" class="press" data-test="drive-sync-overwrite" :disabled="!!busy" @click="overwrite">서버 판으로 덮기</button>
            </div>
            <div v-if="s.tooBig?.length" class="row" data-test="drive-sync-too-big"><span>올리지 못한 파일 {{ s.tooBig.length }}개 · 50MB 를 넘어요</span>
              <ul data-no-i18n><li v-for="p in s.tooBig.slice(0, 5)" :key="p">{{ p }}</li></ul></div>
            <p v-if="s.fromDrive" class="row">드라이브에서 온 파일 {{ s.fromDrive }}개 — Lite 가 바꾸지 않아요</p>
            <div class="acts"><button v-if="s.can?.now" class="pri press" data-test="drive-sync-now-sheet" :disabled="!!busy || busyPhase" @click="syncNow">{{ busyPhase ? band.text : '지금 동기화' }}</button></div>
            <label v-if="s.owner" class="opt" data-test="drive-sync-allow-archive" :class="{ dim: !s.archive?.allowed }">
              <input type="checkbox" :checked="s.archive?.ok" :disabled="!s.archive?.allowed || !!busy" @change="setAllow($event.target.checked)">
              <span><b>오래 바뀌지 않으면 아카이브</b>
                <small v-if="!s.archive?.allowed">개인 Google 계정의 드라이브에만 남은 사본은 회사가 이어받을 수 없어서, 서버 사본을 지우는 아카이브는 회사 Google 계정으로 켠 동기화에서만 해요.</small>
                <small v-else-if="s.archive?.on" data-test="drive-sync-archive-on">{{ day(s.archive.on) }}에 아카이브돼요({{ s.archive.idle }}일째 바뀐 것이 없어요).</small>
                <small v-else-if="s.archive?.ok">{{ s.archive.idleDays }}일 동안 바뀐 것이 없으면 알린 뒤 아카이브해요.</small></span>
            </label>
            <p v-if="s.archive?.try?.line" class="warn" data-test="drive-sync-archive-try">아카이브하지 못했어요 — {{ s.archive.try.line }}</p>
          </template>
          <div v-if="s.owner" class="acts end">
            <button v-if="s.can?.postpone && s.archive?.ok && s.archive?.on" class="press" data-test="drive-sync-postpone" :disabled="!!busy" @click="postpone">미루기</button>
            <button v-if="s.can?.archive" class="press" data-test="drive-sync-archive" :disabled="!!busy" @click="confirmArchive = true">지금 아카이브</button>
            <button v-if="s.can?.restore" class="pri press" data-test="drive-sync-restore" :disabled="!!busy || busyPhase" @click="restore">되살리기</button>
            <button v-if="s.can?.off" class="ghost press" data-test="drive-sync-off" :disabled="!!busy" @click="confirmOff = true">동기화 끄기</button>
          </div>
        </template>
        <p v-if="done" class="ok" data-test="drive-sync-done">{{ done }}</p>
        <p v-if="err" class="err" data-test="drive-sync-error">{{ err }}</p>
        <!-- 아카이브 확인 창 -->
        <div v-if="confirmArchive" class="confirm" data-test="drive-sync-archive-confirm">
          <p><b>이 프로젝트를 아카이브할까요?</b></p>
          <ul>
            <li>산출물은 드라이브 폴더 「<span data-no-i18n>{{ s.folder?.name }}</span>」의 사본으로 열어요.</li>
            <li>서버 사본은 {{ s.archive?.graceDays || 30 }}일 뒤 지워요. 그전에 드라이브 사본을 다시 대조해요.</li>
            <li>방 · 대화 · 계획 · 마일스톤 · 사람은 그대로예요.</li>
            <li>프로젝트 폴더의 이력(커밋)은 드라이브에 남지 않아요.</li>
            <li>사본은 {{ s.mine ? s.account : `${s.registrant?.name || ''}의 구글 드라이브` }}에 있어요.</li>
          </ul>
          <div class="acts end">
            <button class="press" data-test="drive-sync-archive-cancel" @click="confirmArchive = false">취소</button>
            <button class="pri press" data-test="drive-sync-archive-go" :disabled="!!busy" @click="archiveNow">아카이브</button>
          </div>
        </div>
        <div v-if="confirmOff" class="confirm" data-test="drive-sync-off-confirm">
          <p><b>동기화를 끌까요?</b> 드라이브 폴더와 파일은 그대로 남아요.</p>
          <div class="acts end">
            <button class="press" @click="confirmOff = false">취소</button>
            <button class="pri press" data-test="drive-sync-off-go" :disabled="!!busy" @click="turnOff">끄기</button>
          </div>
        </div>
      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.dsb { display: flex; align-items: center; gap: 6px; margin: 4px 0 6px; min-width: 0; }
.dsb .line { flex: 1; min-width: 0; display: flex; align-items: center; gap: 6px; border: 1px solid var(--hairline); background: var(--cell-bg); color: var(--text-secondary);
  border-radius: 10px; padding: 6px 10px; font: inherit; font-size: 12.5px; text-align: left; cursor: pointer; }
.dsb .bt { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.dsb.ahead .line, .dsb.stop .line { color: var(--color-attention, #FF4D00); }
.dsb.archived .line, .dsb.ok .line { color: var(--text-primary); }
.dsb .now { flex: none; border: 0; border-radius: 10px; padding: 6px 10px; font: inherit; font-size: 12.5px; background: var(--ink); color: var(--ink-inverse); cursor: pointer; }
.dss-back { position: fixed; inset: 0; z-index: 3000; background: rgba(0 0 0 / .35); display: flex; align-items: flex-end; justify-content: center; }
@media (min-width: 700px) { .dss-back { align-items: center; } }
.dss { width: min(480px, 100vw); max-height: 88vh; overflow: auto; background: var(--regular-solid-bg); color: var(--text-primary); border-radius: 16px 16px 0 0;
  padding: 14px 16px 18px; box-shadow: var(--shadow-card); -webkit-backdrop-filter: blur(30px); backdrop-filter: blur(30px); }
@media (min-width: 700px) { .dss { border-radius: 16px; } }
.dss header { display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; }
.dss .x { border: 0; background: transparent; color: inherit; cursor: pointer; }
.dss .lead, .dss .row { font-size: 13.5px; line-height: 1.55; margin: 8px 0; }
.dss .row ul { margin: 4px 0 6px 18px; padding: 0; font-size: 12.5px; color: var(--text-secondary); word-break: break-all; }
.dss .facts { display: grid; grid-template-columns: auto 1fr; gap: 4px 10px; font-size: 13px; margin: 6px 0 10px; }
.dss .facts dt { color: var(--text-secondary); }
.dss .facts dd { margin: 0; min-width: 0; word-break: break-all; }
.dss .facts a { color: var(--color-info); }
.dss .opt { display: flex; gap: 8px; align-items: flex-start; font-size: 13px; margin: 10px 0; }
.dss .opt small { display: block; color: var(--text-secondary); line-height: 1.5; margin-top: 2px; }
.dss .opt.dim b { color: var(--text-secondary); }
.dss .acts { display: flex; flex-wrap: wrap; gap: 8px; margin: 10px 0 2px; }
.dss .acts.end { justify-content: flex-end; }
.dss button.press { border: 1px solid var(--hairline); background: var(--button-bg); color: inherit; border-radius: 10px; padding: 8px 12px; font: inherit; font-size: 13px; cursor: pointer; }
.dss button.pri { background: var(--ink); border-color: var(--ink); color: var(--ink-inverse); }
.dss button.ghost { color: var(--text-secondary); }
.dss button:disabled { opacity: .55; cursor: default; }
.dss .warn { color: var(--color-attention, #FF4D00); font-size: 13px; }
.dss .err { color: var(--color-error); font-size: 13px; }
.dss .ok { color: var(--color-success); font-size: 13px; }
.dss .confirm { border-top: 1px solid var(--hairline); margin-top: 12px; padding-top: 10px; font-size: 13px; }
.dss .confirm ul { margin: 6px 0 6px 18px; padding: 0; line-height: 1.55; }
</style>
