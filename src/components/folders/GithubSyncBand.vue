<script setup>
// 「GitHub 와 동기화」 폴더의 머리 띠 (server lib/folders/gitSync.js, change openspec/changes/folder-github-source):
//   등록 중 — 받는 단계 · 실패와 「다시 시도」
//   등록 확인 — 「한 번 가져오기」라면 뺐을 것(비밀 파일 · 링크 · 하위 저장소 · LFS …)의 수와 경로, 소유자의 「그래도 동기화」
//   동기화 — 소유자/저장소 · 브랜치 · 올릴 것 N · 받을 것 M · 마지막 동기화, 「GitHub 에서 받기」 · 「GitHub 로 올리기」(확인 창)
// 열 때 서버가 GitHub 의 끝을 본다(5분에 한 번 — 받지는 않는다).
import { ref, computed, onMounted, onBeforeUnmount, watch } from 'vue'
import Icon from '../Icon.vue'
import FIcon from './FIcon.vue'
import { folders as F, ago } from '../../foldersApi.js'
import { fmtSize } from './fileKind.js'

const props = defineProps({ folder: Object, slug: String })
const emit = defineEmits(['reload', 'say', 'removed'])
const fresh = ref(null)                 // GET …/github/status (the counts after GitHub's tip was looked at)
const o = computed(() => ({ ...(props.folder.origin || {}), ...(fresh.value && fresh.value.commit === props.folder.origin?.commit && fresh.value.state === props.folder.origin?.state ? fresh.value : {}) }))
const role = computed(() => props.folder.role)
const owner = computed(() => role.value === 'owner')
const busy = ref('')                    // 'pull' · 'consent' · 'snapshot' · 'relink' · 'retry'
const err = ref(null)                   // {message, needsToken, relink}
const registering = computed(() => o.value.running)
const review = computed(() => o.value.state === 'review' ? o.value.review : null)
const failedReg = computed(() => o.value.state === 'failed' && !o.value.commit)
const synced = computed(() => o.value.state === 'done' && !!o.value.commit)
const syncing = computed(() => ['pulling', 'pushing'].includes(o.value.sync?.state))

const STAGE = { queued: '차례를 기다리는 중', checking: '받은 파일을 살피는 중', saving: '지식에 넣는 중' }
const stageText = computed(() => {
  if (!registering.value) return ''
  if (o.value.state !== 'fetching') return STAGE[o.value.state] || '받는 중'
  const p = o.value.progress || {}
  const size = p.bytes ? ` · ${fmtSize(p.bytes)}` : ''
  return p.phase === 'receive' ? `GitHub 에서 받는 중 ${p.pct || 0}%${size}` : p.phase === 'deltas' ? `받은 것을 정리하는 중 ${p.pct || 0}%${size}` : 'GitHub 에 요청하는 중'
})
// what a snapshot would have left out, by kind (each a word of its own — the English page translates them)
const WORD = { name: '비밀 파일', shape: '열쇠 · 토큰이 든 파일', symlink: '링크', submodule: '하위 저장소', gitmodules: '.gitmodules', lfsconfig: '.lfsconfig', lfs: 'LFS 가리키는 글', large: '50MB 넘는 파일', path: 'git 제어 경로' }
const ORDER = ['name', 'shape', 'symlink', 'submodule', 'gitmodules', 'lfsconfig', 'lfs', 'large', 'path']
const parts = (notes) => ORDER.filter((k) => notes?.by?.[k]).map((k) => ({ k, word: WORD[k], n: notes.by[k] }))
const STATE = { synced: 'GitHub 과 같아요', ahead: 'GitHub 에 올릴 커밋이 있어요', behind: 'GitHub 에 새 커밋이 있어요', diverged: 'GitHub 과 이 지식이 따로 바뀌었어요', pulling: 'GitHub 에서 받는 중', pushing: 'GitHub 로 올리는 중' }
const bandState = computed(() => (registering.value ? 'registering' : review.value ? 'review' : failedReg.value ? 'failed' : o.value.band || 'synced'))
const stateText = computed(() => STATE[bandState.value] || '')
const behindText = computed(() => (o.value.behind == null ? (o.value.pending ? '받을 것 있음' : '받을 것 0') : `받을 것 ${o.value.behind}`))
const registrantName = computed(() => o.value.registrant?.name || '')

async function status() {
  if (!synced.value) return
  try { fresh.value = await F.githubStatus(props.slug) } catch { /* the band keeps what the folder said */ }
}
onMounted(status)
watch(() => props.folder.origin?.commit, status)
// (a pull runs behind the request: followed until it is over, then the folder's files again)
let poll = null
watch(syncing, (on) => {
  clearInterval(poll)
  if (on) poll = setInterval(async () => { await status(); if (!['pulling', 'pushing'].includes(fresh.value?.sync?.state)) { clearInterval(poll); fresh.value = null; emit('reload') } }, 1500)
}, { immediate: true })
onBeforeUnmount(() => clearInterval(poll))

const fail = (e) => { err.value = { message: e.message, needsToken: !!e.needsToken, relink: !!e.relink } }
async function pull() {
  if (busy.value) return
  busy.value = 'pull'; err.value = null
  try {
    const r = await F.githubPull(props.slug)
    emit('say', r.upToDate ? '이미 GitHub 의 최신 판이에요' : 'GitHub 에서 새 커밋을 받고 있어요')
    await status(); emit('reload')
  } catch (e) { fail(e); await status() } finally { busy.value = '' }
}
async function retry() {
  busy.value = 'retry'; err.value = null
  try { await F.githubPull(props.slug); emit('reload') } catch (e) { fail(e) } finally { busy.value = '' }
}
async function consent() {
  busy.value = 'consent'; err.value = null
  try { await F.githubConsent(props.slug, review.value.sha); emit('say', 'GitHub 와 동기화하는 지식으로 등록했어요'); emit('reload') } catch (e) { fail(e) } finally { busy.value = '' }
}
async function toSnapshot() {
  busy.value = 'snapshot'; err.value = null
  try { await F.githubToSnapshot(props.slug); emit('say', '한 번 가져오기로 바꿨어요 — 지금 판의 파일만 받아요'); emit('reload') } catch (e) { fail(e) } finally { busy.value = '' }
}
async function giveUp() {
  if (!confirm('이 지식을 지울까요? 아직 파일이 없어요.')) return
  try { await F.removeEmpty(props.slug); emit('removed') } catch (e) { fail(e) }
}
async function relink() {
  busy.value = 'relink'; err.value = null
  try {
    const r = await F.githubRelink(props.slug)
    emit('say', r.canPush === false ? '내 GitHub 연결로 바꿨어요 — 이 연결로는 받기만 돼요' : '내 GitHub 연결로 바꿨어요')
    emit('reload'); await status()
  } catch (e) { fail(e) } finally { busy.value = '' }
}

// ---------- 「GitHub 로 올리기」 confirm sheet ----------
const sheet = ref(null)        // the preview: {head, count, commits, files, authors, blocked, private, branch, full}
const sheetErr = ref(null)
const pushing = ref(false)
async function openPush() {
  if (busy.value) return
  busy.value = 'preview'; err.value = null
  try {
    const p = await F.githubPushPreview(props.slug)
    if (p.nothing) { emit('say', '올릴 것이 없어요 — GitHub 과 같아요'); await status(); return }
    sheet.value = p; sheetErr.value = null
  } catch (e) { fail(e); await status() } finally { busy.value = '' }
}
async function push() {
  pushing.value = true; sheetErr.value = null
  try {
    const r = await F.githubPush(props.slug, sheet.value.head)
    sheet.value = null
    emit('say', `GitHub 로 올렸어요 — 커밋 ${r.count}개`)
    emit('reload'); await status()
  } catch (e) { sheetErr.value = { message: e.message, needsToken: !!e.needsToken, paths: e.paths || null } } finally { pushing.value = false }
}
const publicNote = computed(() => (sheet.value?.private === false ? '공개 저장소예요 — 이 이름과 메일은 누구나 볼 수 있어요.' : sheet.value?.private ? '비공개 저장소예요 — 이 저장소를 볼 수 있는 사람에게 이 이름과 메일이 보여요.' : '이 저장소를 볼 수 있는 사람에게 이 이름과 메일이 보여요.'))
const blockedWord = { name: '비밀 파일', shape: '열쇠 · 토큰이 든 파일', large: '100MB 넘는 파일' }
</script>

<template>
  <div class="banner ghbar ghsync glass" data-test="folder-sync" :data-state="bandState">
    <span class="ghic" :class="bandState"><FIcon :name="bandState === 'failed' ? 'warn' : 'sync'" :size="17" /></span>
    <span class="tt">
      <span class="l1"><b>GitHub 동기화</b><span class="dot"> · </span><a :href="o.web" target="_blank" rel="noopener noreferrer" data-no-i18n data-test="folder-sync-repo">{{ o.full }}</a><span class="dot"> · </span><a v-if="o.branchUrl" :href="o.branchUrl" target="_blank" rel="noopener noreferrer" data-test="folder-sync-branch">브랜치 <span data-no-i18n>{{ o.branch }}</span></a><template v-if="o.commit"><span class="dot"> · </span><a :href="o.commitUrl" target="_blank" rel="noopener noreferrer" data-test="folder-sync-commit" :title="o.commit"><code>{{ o.commit.slice(0, 7) }}</code></a></template><span v-if="o.private" class="dot"> · </span><span v-if="o.private">비공개</span></span>
      <!-- registering: the commit coming, one deep -->
      <small v-if="registering" class="prog" data-test="folder-sync-progress" role="status"><span class="spin" /> {{ stageText }}</small>
      <small v-else-if="failedReg" class="bad" data-test="folder-sync-reg-error">등록하지 못했어요 — {{ o.error }}</small>
      <small v-else-if="review" data-test="folder-sync-review-line">등록 전에 확인할 것이 있어요</small>
      <!-- synced: the counts and the last time -->
      <span v-else-if="synced" class="l2" data-test="folder-sync-status">
        <span class="st" :class="bandState" data-test="folder-sync-state"><span v-if="syncing" class="spin" /> {{ stateText }}</span>
        <span class="cnt" data-test="folder-sync-ahead">올릴 것 {{ o.ahead ?? 0 }}</span>
        <span class="cnt" data-test="folder-sync-behind">{{ behindText }}</span>
        <span v-if="o.last_sync" data-test="folder-sync-last">마지막 동기화 {{ ago(o.last_sync) }}</span>
        <span v-if="registrantName" class="who" data-test="folder-sync-registrant">{{ registrantName }} 님의 GitHub 연결</span>
      </span>
      <small v-if="synced && o.sync?.error && !syncing && !err" class="bad" data-test="folder-sync-last-error" role="alert">지난번 동기화 — {{ o.sync.error }}</small>
      <small v-if="err" class="bad" data-test="folder-sync-error" role="alert">{{ err.message }}<router-link v-if="err.needsToken" to="/settings/accounts" class="ghlink" data-test="folder-sync-connect">GitHub 연결하기</router-link><button v-if="err.relink && owner && o.may?.relink" class="ghlink" data-test="folder-sync-relink-inline" @click="relink">내 GitHub 연결로 바꾸기</button></small>
      <details v-if="synced && o.consent && o.notes?.total" class="left" data-test="folder-sync-notes">
        <summary><span>등록 때 확인한 것 {{ o.notes.total }}개</span> — <template v-for="(x, i) in parts(o.notes)" :key="x.k">{{ i ? ' · ' : '' }}<span>{{ x.word }}</span> {{ x.n }}</template></summary>
        <ul><li v-for="x in o.notes.paths" :key="x.path"><span data-no-i18n>{{ x.path }}</span> <small>{{ WORD[x.reason] || x.reason }}</small></li></ul>
      </details>
    </span>
    <span class="sp" />
    <template v-if="synced">
      <button v-if="o.may?.relink" class="tb press lite" data-test="folder-sync-relink" :disabled="!!busy" @click="relink">{{ busy === 'relink' ? '바꾸는 중…' : '내 GitHub 연결로 바꾸기' }}</button>
      <button v-if="o.may?.pull" class="tb press" data-test="folder-sync-pull" :disabled="!!busy || syncing" @click="pull">{{ busy === 'pull' ? '확인하는 중…' : 'GitHub 에서 받기' }}</button>
      <button v-if="o.may?.push" class="tb press dk" data-test="folder-sync-push" :disabled="!!busy || syncing" @click="openPush">{{ busy === 'preview' ? '확인하는 중…' : 'GitHub 로 올리기' }}</button>
    </template>
    <template v-else-if="failedReg && owner">
      <button class="tb press dk" data-test="folder-sync-retry" :disabled="!!busy" @click="retry">{{ busy === 'retry' ? '확인하는 중…' : '다시 시도' }}</button>
      <button class="tb press" data-test="folder-sync-to-snapshot" :disabled="!!busy" @click="toSnapshot">한 번 가져오기로 바꾸기</button>
      <button class="tb press" data-test="folder-sync-discard" @click="giveUp">지식 지우기</button>
    </template>

    <!-- what a snapshot would have left out: shown before anything goes in, an owner agrees -->
    <div v-if="review" class="rvbox" data-test="folder-sync-review">
      <p class="lead">이 저장소에는 「한 번 가져오기」라면 빼고 받았을 것이 있어요. 동기화 지식은 GitHub 과 같은 커밋을 쓰므로 이것들도 그대로 들어와요.</p>
      <div class="chips"><span v-for="x in parts(review.notes)" :key="x.k" class="chip" :class="x.k" :data-kind="x.k"><span>{{ x.word }}</span> <b>{{ x.n }}</b></span></div>
      <details class="paths" open data-test="folder-sync-review-paths">
        <summary>경로 {{ review.notes?.total }}개</summary>
        <ul><li v-for="x in review.notes?.paths || []" :key="x.path + x.reason"><span data-no-i18n>{{ x.path }}</span> <small>{{ WORD[x.reason] || x.reason }}</small></li></ul>
      </details>
      <p class="fine">에이전트가 받는 작업 사본에도 들어가요. 화면 · 찾기에서 가리는 것은 다음 단계예요. 원하지 않으면 「한 번 가져오기」로 바꾸면 이것들을 빼고 지금 판의 파일만 받아요.</p>
      <div v-if="owner" class="acts">
        <button class="dark-btn" data-test="folder-sync-consent" :disabled="!!busy" @click="consent">{{ busy === 'consent' ? '넣는 중…' : '그래도 동기화' }}</button>
        <button class="pill-btn" data-test="folder-sync-review-snapshot" :disabled="!!busy" @click="toSnapshot">한 번 가져오기로 바꾸기</button>
        <button class="pill-btn" data-test="folder-sync-review-discard" :disabled="!!busy" @click="giveUp">그만두기</button>
      </div>
      <p v-else class="fine" data-test="folder-sync-review-wait">지식 소유자가 확인하기를 기다리고 있어요.</p>
    </div>
  </div>

  <!-- 「GitHub 로 올리기」 — what goes, and whose names go with it -->
  <div v-if="sheet" class="veil" @click.self="!pushing && (sheet = null)">
    <div class="box glass" data-test="folder-sync-push-sheet" role="dialog" aria-label="GitHub 로 올리기">
      <header class="hd"><FIcon name="sync" :size="20" /><b>GitHub 로 올리기</b><span class="sp" /><button class="ic press" title="닫기" :disabled="pushing" @click="sheet = null"><Icon name="close" :size="16" /></button></header>
      <div class="body">
        <p class="lead" data-test="folder-sync-push-lead">{{ `커밋 ${sheet.count}개 · 파일 ${sheet.files}개를 ${sheet.full} 의 ${sheet.branch} 브랜치로 올려요.` }}</p>
        <h4>올라갈 커밋</h4>
        <ul class="commits" data-test="folder-sync-push-commits">
          <li v-for="c in sheet.commits" :key="c.sha"><code>{{ c.short }}</code><span class="subj" data-no-i18n>{{ c.subject }}</span><small data-no-i18n>{{ c.name }}</small></li>
          <li v-if="sheet.count > sheet.commits.length" class="more">그 밖에 {{ sheet.count - sheet.commits.length }}개</li>
        </ul>
        <h4>GitHub 에 남는 이름 · 메일</h4>
        <ul class="people" data-test="folder-sync-push-authors"><li v-for="a in sheet.authors" :key="a.name + a.email"><b data-no-i18n>{{ a.name }}</b> <span data-no-i18n>&lt;{{ a.email }}&gt;</span></li></ul>
        <p class="note" :class="{ warn: sheet.private === false }" data-test="folder-sync-push-public">{{ publicNote }}</p>
        <div v-if="sheet.blocked?.length" class="blocked" data-test="folder-sync-push-blocked" role="alert">
          <b>비밀로 보이는 파일이 있어 올릴 수 없어요</b>
          <ul><li v-for="x in sheet.blocked" :key="x.path"><span data-no-i18n>{{ x.path }}</span> <small>{{ blockedWord[x.reason] || x.reason }}</small></li></ul>
          <small>그 파일을 지우는 커밋을 더해도 이력에 남아요 — 그 커밋을 빼고 다시 만들어 주세요.</small>
        </div>
        <p v-if="sheetErr" class="bad" data-test="folder-sync-push-error" role="alert">{{ sheetErr.message }}<router-link v-if="sheetErr.needsToken" to="/settings/accounts" class="ghlink">GitHub 연결하기</router-link></p>
      </div>
      <footer class="ft">
        <span class="hint">강제로 올리지 않아요 — GitHub 이 받아 주지 않으면 까닭을 알려 드려요.</span>
        <button class="pill-btn" :disabled="pushing" @click="sheet = null">취소</button>
        <button class="dark-btn" data-test="folder-sync-push-go" :disabled="pushing || !!sheet.blocked?.length" @click="push">{{ pushing ? '올리는 중…' : '올리기' }}</button>
      </footer>
    </div>
  </div>
</template>

<style scoped>
.banner { display: flex; align-items: center; gap: 10px; padding: 10px 16px; border-radius: 16px; font-size: 13.5px; margin-bottom: 12px; }
.ghbar { flex-wrap: wrap; }
.ghbar .tt { flex: 1 1 320px; display: flex; flex-direction: column; gap: 3px; min-width: 0; line-height: 1.45; }
.ghbar .l1 { overflow-wrap: anywhere; }
.ghbar a { color: inherit; text-decoration: underline; text-decoration-color: var(--hairline); text-underline-offset: 3px; }
.ghbar a:hover { text-decoration-color: currentColor; }
.ghbar .tt small { color: var(--text-secondary); font-size: 12.5px; }
.ghbar .tt small.bad { color: var(--color-error); }
.ghbar .prog { display: inline-flex; align-items: center; gap: 6px; color: var(--color-info) !important; }
.ghic { flex: none; width: 32px; height: 32px; border-radius: 10px; display: grid; place-items: center; color: #fff; background: #24292f; }
.ghic.failed { background: var(--color-error); }
.ghic.ahead, .ghic.pushing { background: #2a78d6; }
.ghic.behind, .ghic.pulling { background: #1f8a5b; }
.ghic.diverged, .ghic.review { background: #c77712; }
:root[data-theme="dark"] .ghic.synced, :root[data-theme="dark"] .ghic.registering { background: #3a414a; }
.l2 { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; font-size: 12.5px; color: var(--text-secondary); }
.l2 .st { font-weight: 600; color: var(--text-primary); }
.l2 .st.ahead { color: #2a78d6; } .l2 .st.behind { color: #1f8a5b; } .l2 .st.diverged { color: #c77712; }
:root[data-theme="dark"] .l2 .st.ahead { color: #8cc1ff; } :root[data-theme="dark"] .l2 .st.behind { color: #6fd3a2; } :root[data-theme="dark"] .l2 .st.diverged { color: #f0b35c; }
.l2 .cnt { padding: 1px 8px; border-radius: 9px; background: var(--cell-bg); color: var(--text-primary); font-variant-numeric: tabular-nums; }
.l2 .who { color: var(--text-tertiary); }
.ghlink { display: inline-block; margin-left: 8px; font-weight: 600; color: #2a78d6; background: none; padding: 0; font-size: inherit; text-decoration: none; }
:root[data-theme="dark"] .ghlink { color: #8cc1ff; }
.left { font-size: 12.5px; color: var(--text-secondary); }
.left summary { cursor: pointer; }
.left ul, .paths ul { margin: 4px 0 0; padding-left: 18px; max-height: 140px; overflow: auto; }
.left li small, .paths li small { color: var(--text-tertiary); }
.tb { height: 34px; padding: 0 14px; border-radius: 17px; font-size: 13px; background: var(--button-bg); white-space: nowrap; }
.tb.dk { background: var(--ink); color: var(--ink-inverse); }
.tb.lite { background: transparent; border: 1px solid var(--hairline); }
.tb:disabled { opacity: .45; }
.sp { flex: 1; }
.rvbox { flex: 1 1 100%; margin-top: 6px; padding: 12px 14px; border-radius: 14px; background: var(--cell-bg); border: 1px solid var(--hairline); }
.rvbox .lead { margin: 0 0 10px; font-size: 13.5px; line-height: 1.6; }
.chips { display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 8px; }
.chip { display: inline-flex; align-items: center; gap: 4px; height: 26px; padding: 0 10px; border-radius: 13px; font-size: 12.5px; background: rgba(199 119 18 / .13); color: #9a5a08; }
.chip.lfs, .chip.symlink, .chip.submodule, .chip.gitmodules { background: rgba(42 120 214 / .12); color: #1f63b5; }
:root[data-theme="dark"] .chip { color: #f0b35c; } :root[data-theme="dark"] .chip.lfs, :root[data-theme="dark"] .chip.symlink, :root[data-theme="dark"] .chip.submodule, :root[data-theme="dark"] .chip.gitmodules { color: #8cc1ff; }
.paths { font-size: 12.5px; color: var(--text-secondary); }
.paths summary { cursor: pointer; }
.fine { font-size: 12.5px; color: var(--text-secondary); line-height: 1.6; margin: 8px 0 0; }
.acts { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 10px; }
.acts button { height: 38px; }
.dark-btn { background: var(--ink); color: var(--ink-inverse); }
/* the confirm sheet */
.veil { position: fixed; inset: 0; z-index: 45; background: rgba(20, 24, 32, .3); display: grid; place-items: center; padding: 24px; animation: fade-in .2s both; }
.box { width: min(600px, 100%); max-height: calc(100vh - 48px); border-radius: 24px; display: flex; flex-direction: column; overflow: hidden; box-shadow: 0 18px 60px rgba(0, 0, 0, .3); animation: pop-in .4s var(--spring) both; --regular-bg: var(--regular-solid-bg); }
.hd { display: flex; align-items: center; gap: 10px; height: 58px; padding: 0 14px 0 20px; border-bottom: 1px solid var(--hairline); font-size: 16px; flex: none; }
.ic { width: 32px; height: 32px; border-radius: 16px; display: grid; place-items: center; background: var(--button-bg); }
.body { flex: 1; min-height: 0; padding: 16px 20px; overflow-y: auto; }
.body .lead { margin: 0 0 12px; font-size: 14.5px; line-height: 1.6; overflow-wrap: anywhere; }
.body h4 { margin: 14px 0 6px; font-size: 12.5px; font-weight: 600; color: var(--text-secondary); }
.commits, .people { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.commits li { display: flex; align-items: baseline; gap: 8px; padding: 7px 10px; border-radius: 10px; background: var(--cell-bg); font-size: 13.5px; min-width: 0; }
.commits code { flex: none; font-size: 12px; color: var(--text-tertiary); }
.commits .subj { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.commits small { flex: none; color: var(--text-secondary); }
.commits .more { color: var(--text-secondary); }
.people li { font-size: 13.5px; padding: 4px 2px; overflow-wrap: anywhere; } .people li span { color: var(--text-secondary); }
.note { margin: 10px 0 0; font-size: 13px; color: var(--text-secondary); }
.note.warn { color: #9a5a08; } :root[data-theme="dark"] .note.warn { color: #f0b35c; }
.blocked { margin-top: 12px; padding: 10px 12px; border-radius: 12px; background: rgba(217 48 37 / .1); color: var(--color-error); font-size: 13px; }
.blocked ul { margin: 6px 0; padding-left: 18px; } .blocked small { color: var(--text-secondary); }
.bad { font-size: 13px; color: var(--color-error); margin: 10px 0 0; }
.ft { display: flex; align-items: center; justify-content: flex-end; gap: 10px; padding: 12px 16px; border-top: 1px solid var(--hairline); flex: none; flex-wrap: wrap; }
.ft .hint { margin-right: auto; font-size: 12.5px; color: var(--text-secondary); flex: 1 1 200px; }
.ft .dark-btn, .ft .pill-btn { height: 42px; }
@media (max-width: 760px) {
  .ghbar { align-items: flex-start; }
  .ghbar .tb { flex: 1 1 auto; }
  .veil { padding: 12px; place-items: end center; }
  .box { max-height: calc(100vh - 24px); }
  .ft .hint { flex-basis: 100%; }
}
</style>
