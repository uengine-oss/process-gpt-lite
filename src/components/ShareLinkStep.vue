<script setup>
// The file menu's 「다른 앱으로 보내기」 step (FileCardMenu.vue — 2026-12-11 휴대폰 녹화: 「팀원에게 공유도 있지만 이거를 그냥 카톡이나 이런 걸로 공유할 수도
// 있잖아 그러면 우리 플랫폼으로 끌어오는 효과가 있지」 — change openspec/changes/file-share-external-link, 스펙 file-share-link).
// Opening it asks the server for this file's link (the live one, else a new one — server lib/shareLinks.js): one link for whoever signs in, until
// its day or until it is turned off here. Then:
//   카톡 · 문자 · SNS 로 보내기   the phone's share sheet (navigator.share) with the link already here — a phone opens it only in the press itself;
//                                not offered where there is none (most computers, the desktop app — src/answerActions.js canShareOut)
//   링크 복사                     the words and the link on the clipboard
//   링크 끄기                     asked once; then 「새 링크 만들기」 makes another (the old one never opens again)
//   열어 본 사람                  who opened it, how many times — the sender's only
import { ref, computed, onMounted } from 'vue'
import Icon from './Icon.vue'
import { api } from '../api.js'
import { BASE } from '../base.js'
import { canShareOut } from '../answerActions.js'
import { sharePayload, copyText, shortUrl, absoluteUrl, untilText, viewerLine } from '../shareLink.js'

const props = defineProps({ msg: Object })
const link = ref(null)      // {id, url, path, expiresAt, created, name, text, viewers}
const state = ref('loading') // loading | ready | confirm | off | failed
const err = ref('')
const note = ref('')
const busy = ref(false)
const shareOut = canShareOut()
const url = computed(() => (link.value ? absoluteUrl(link.value, location.origin, BASE) : ''))
const full = computed(() => (link.value ? { ...link.value, url: url.value } : null))
const viewers = computed(() => link.value?.viewers || [])
let noteTimer = null
const say = (t) => { note.value = t; clearTimeout(noteTimer); noteTimer = setTimeout(() => { note.value = '' }, 2500) }

async function make() {
  state.value = 'loading'
  err.value = ''
  try {
    link.value = await api('/share-links', { method: 'POST', body: { messageId: props.msg?.id } })
    state.value = 'ready'
  } catch (e) {
    err.value = e?.message || '링크를 만들지 못했어요.'
    state.value = 'failed'
  }
}
onMounted(make)

function send() {
  if (!full.value) return
  err.value = ''
  // (the link is already here: handed over in the press itself — no await before navigator.share)
  navigator.share(sharePayload(full.value)).catch((e) => {
    if (e?.name === 'AbortError') return
    err.value = '다른 앱으로 보내지 못했어요. 「링크 복사」로 복사해 붙여 넣어 주세요.'
  })
}
async function copy() {
  if (!full.value) return
  err.value = ''
  try {
    await navigator.clipboard.writeText(copyText(full.value))
    say('링크를 복사했어요')
  } catch { err.value = '복사하지 못했어요. 주소를 길게 눌러 복사해 주세요.' }
}
async function turnOff() {
  if (busy.value || !link.value) return
  busy.value = true
  err.value = ''
  try {
    await api(`/share-links/${encodeURIComponent(link.value.id)}`, { method: 'DELETE' })
    state.value = 'off'
  } catch (e) { err.value = e?.message || '링크를 끄지 못했어요.' } finally { busy.value = false }
}
</script>

<template>
  <div class="link" data-test="share-link-step" :data-state="state">
    <p v-if="state === 'loading'" class="wait shimmer-text" role="status">링크를 만드는 중…</p>

    <template v-else-if="state === 'failed'">
      <p class="err" role="alert" data-test="share-link-error">{{ err }}</p>
      <button class="mi press" data-test="share-link-retry" @click="make"><span class="ic"><Icon name="refresh" :size="18" /></span><span class="mt"><b>다시 시도</b></span></button>
    </template>

    <template v-else-if="state === 'off'">
      <p class="done" role="status" data-test="share-link-off">링크를 껐어요. 이 링크로는 아무도 볼 수 없어요.</p>
      <button class="mi press" data-test="share-link-new" @click="make"><span class="ic"><Icon name="plus" :size="18" /></span><span class="mt"><b>새 링크 만들기</b><small>새 주소로 다시 30일 동안 열려요</small></span></button>
    </template>

    <template v-else>
      <div class="addr" data-test="share-link-addr">
        <span class="u" data-no-i18n :title="url">{{ shortUrl(url) }}</span>
        <small data-test="share-link-until">{{ untilText(link.expiresAt) }} · 로그인한 사람만 볼 수 있어요</small>
      </div>
      <div class="menu" role="menu">
        <button v-if="shareOut" class="mi press" role="menuitem" data-test="share-link-send" @click="send">
          <span class="ic"><Icon name="share" :size="18" /></span><span class="mt"><b>카톡 · 문자 · SNS 로 보내기</b><small>휴대폰의 공유 창에서 앱을 골라요</small></span>
        </button>
        <button class="mi press" role="menuitem" data-test="share-link-copy" @click="copy">
          <span class="ic"><Icon name="clip" :size="18" /></span><span class="mt"><b>링크 복사</b><small>글과 링크를 복사해 붙여 넣어요</small></span>
        </button>
        <button v-if="state === 'ready'" class="mi press" role="menuitem" data-test="share-link-turn-off" @click="state = 'confirm'">
          <span class="ic"><Icon name="close" :size="18" /></span><span class="mt"><b>링크 끄기</b><small>이 링크로는 더 볼 수 없게 해요</small></span>
        </button>
      </div>
      <div v-if="state === 'confirm'" class="confirm" role="alertdialog" aria-label="링크 끄기" data-test="share-link-confirm">
        <p>끌까요? 이 링크로는 아무도 볼 수 없게 돼요.</p>
        <div class="row">
          <button class="go press" data-test="share-link-confirm-off" :disabled="busy" @click="turnOff">{{ busy ? '끄는 중…' : '끄기' }}</button>
          <button class="ghost press" data-test="share-link-confirm-cancel" @click="state = 'ready'">취소</button>
        </div>
      </div>
      <p class="sec">열어 본 사람</p>
      <p v-if="!viewers.length" class="none" data-test="share-link-nobody">아직 열어 본 사람이 없어요</p>
      <ul v-else class="who" data-test="share-link-viewers">
        <li v-for="v in viewers" :key="v.id" data-test="share-link-viewer">
          <span class="av" aria-hidden="true">{{ String(v.name || v.email || '?').slice(0, 1) }}</span>
          <span class="mt"><b data-no-i18n>{{ v.name || v.email }}</b><small><span data-no-i18n>{{ v.email }}</span> · {{ viewerLine(v) }}</small></span>
        </li>
      </ul>
      <p class="hint">받은 사람은 로그인하면 지금 이 파일의 내용을 봐요. 누가 열었는지는 나만 봐요.</p>
      <p v-if="note" class="done" role="status" data-test="share-link-note">{{ note }}</p>
      <p v-if="err" class="err" role="alert" data-test="share-link-error">{{ err }}</p>
    </template>
  </div>
</template>

<style scoped>
.link { display: flex; flex-direction: column; gap: 6px; min-height: 0; overflow: auto; }
.addr { display: flex; flex-direction: column; gap: 3px; padding: 10px 12px; border-radius: 14px; background: var(--field-bg); }
.addr .u { font-size: 13.5px; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.addr small { font-size: 12px; color: var(--text-secondary); }
.menu { display: flex; flex-direction: column; gap: 2px; }
.mi { display: flex; align-items: center; gap: 12px; width: 100%; min-height: 52px; padding: 7px 10px; border-radius: 16px; text-align: left; color: var(--text-primary); }
.mi:hover { background: var(--cell-bg, rgba(127, 127, 127, .1)); }
.ic { width: 36px; height: 36px; border-radius: 12px; display: grid; place-items: center; flex: none; background: var(--field-bg); }
.mt { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
.mt b { font-size: 14.5px; font-weight: 600; overflow-wrap: anywhere; }
.mt small { font-size: 12px; color: var(--text-secondary); line-height: 1.35; overflow-wrap: anywhere; }
.sec { margin: 8px 10px 2px; font-size: 11.5px; font-weight: 600; color: var(--text-secondary); }
.none, .wait, .hint { font-size: 12.5px; color: var(--text-secondary); margin: 2px 10px; }
.who { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
.who li { display: flex; align-items: center; gap: 10px; padding: 4px 10px; }
.av { width: 30px; height: 30px; border-radius: 50%; display: grid; place-items: center; flex: none; background: var(--field-bg); font-size: 13px; font-weight: 600; }
.confirm { padding: 10px 12px; border-radius: 14px; background: var(--field-bg); display: flex; flex-direction: column; gap: 8px; }
.confirm p { margin: 0; font-size: 13.5px; }
.row { display: flex; gap: 8px; }
.go { height: 36px; padding: 0 16px; border-radius: 18px; background: var(--color-error, #c62828); color: #fff; font-size: 13.5px; font-weight: 600; }
.go:disabled { opacity: .5; }
.ghost { height: 36px; padding: 0 16px; border-radius: 18px; background: transparent; border: 1px solid var(--hairline); color: var(--text-primary); font-size: 13.5px; }
.done { margin: 2px 10px; font-size: 12.5px; color: var(--color-success); }
.err { margin: 2px 10px; color: var(--color-error, #c62828); font-size: 12.5px; overflow-wrap: anywhere; }
</style>
