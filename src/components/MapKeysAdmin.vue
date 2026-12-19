<script setup>
// Settings › 시스템 설정 › 지도 키 (administrators — change android-nav-direct-route, server lib/mapKeys.js · routes/agenda.js /agenda/map-keys):
// the company's own keys for 바로 길 안내. Without the Kakao REST key the plans' 「길 안내」 searches the words as before. Write-only like the
// company's Google client (GoogleClientAdmin.vue): a saved key is never shown again — only 「저장됨」, replaced or removed.
// 2026-12-19 사용자 결정: 키는 회사마다 자기 키 — 회사 관리자 설정에 넣는다.
import { onMounted, ref } from 'vue'
import { api } from '../api.js'
import { bridgeOf } from '../androidAlarm.js'

const KEYS = [
  { id: 'kakaoRest', label: '카카오 REST API 키', hint: '장소 글로 정확한 곳(좌표)을 찾을 때 이 서버만 써요. 이 키가 있어야 바로 길 안내를 써요. 카카오 디벨로퍼스 앱의 「앱 키」에서 복사하고, 그 앱의 「카카오맵」 사용 설정을 켜요.' },
  { id: 'tmap', label: '티맵 앱 키', hint: 'SK open API 의 「TMAP 연동」 앱 키예요. 넣으면 길 안내 앱 목록에 티맵이 나와요. 티맵의 공식 길 안내 주소가 이 키를 담아 열리므로, 길 안내를 누른 사람의 휴대폰에 건네져요.' },
  { id: 'kakaoNative', label: '카카오 네이티브 앱 키', hint: '넣으면 길 안내 앱 목록에 카카오내비가 나와요. 휴대폰의 카카오 SDK 가 이 키로 카카오내비를 열므로, 길 안내를 누른 사람의 휴대폰에 건네져요. 같은 카카오 앱의 Android 플랫폼에 아래 패키지 이름과 키 해시를 등록해요.' },
]
const info = ref(null)
const vals = ref({ kakaoRest: '', tmap: '', kakaoNative: '' })
const busy = ref(false)
const err = ref('')
const saved = ref('')
// what 카카오내비 needs registered with the company's Kakao app (사용자 결정 2026-12-19 Q2 (가) — 관리 화면 안내): the package name and the key
// hash of the released app — Kakao's 「키 해시」 is the base64 of the signing certificate's SHA-1. Read from the release-signed APK
// (apksigner verify --print-certs ProcessGPT-Lite-android-0.3.0.apk — certificate SHA-256 DC:F0:83:75:…:2F:EC, SHA-1 ed62518d…a321e9);
// change it together with the release key. A debug build is signed with another key: inside the Android app this screen also shows that
// app's own hash (navKeyHash), and says when it is not the released one.
const pkg = 'org.uengine.pgptpro'
const RELEASE_KEY_HASH = '7WJRjZs46H47hzf4ak5KWjCjIek='
const keyHash = ref('')
try { keyHash.value = String(bridgeOf()?.navKeyHash?.() || '') } catch { keyHash.value = '' }

async function load() {
  err.value = ''
  try { info.value = await api('/agenda/map-keys') } catch (e) { err.value = e.message }
}
onMounted(load)

const canSave = () => Object.values(vals.value).some((v) => v.trim())
async function save() {
  busy.value = true
  err.value = ''
  try {
    const body = Object.fromEntries(Object.entries(vals.value).filter(([, v]) => v.trim()).map(([k, v]) => [k, v.trim()]))
    info.value = await api('/agenda/map-keys', { method: 'PUT', body })
    vals.value = { kakaoRest: '', tmap: '', kakaoNative: '' }
    saved.value = '저장했어요'
    setTimeout(() => { saved.value = '' }, 2000)
  } catch (e) { err.value = e.message } finally { busy.value = false }
}
async function remove(k) {
  if (!confirm(`${k.label}를 지울까요?`)) return
  busy.value = true
  err.value = ''
  try { info.value = await api(`/agenda/map-keys/${k.id}`, { method: 'DELETE' }) } catch (e) { err.value = e.message } finally { busy.value = false }
}
const when = (iso) => (iso ? new Date(iso).toLocaleDateString('ko-KR') : '')
</script>

<template>
  <p class="cap">지도 키 · 바로 길 안내</p>
  <form class="list glass mka" data-testid="map-keys-admin" @submit.prevent="save">
    <div class="li col">
      <div class="main"><b>바로 길 안내</b><small>약속의 「길 안내」가 장소를 검색하는 대신, 찾은 곳으로 바로 길 안내를 열어요. 키는 이 회사 것만 쓰고, 저장한 키는 다시 보여 주지 않아요.</small></div>
      <small class="state" :class="info?.kakaoRest?.saved ? 'ok' : 'off'" data-testid="map-keys-state">{{ info?.kakaoRest?.saved ? '바로 길 안내를 쓰고 있어요' : '카카오 REST API 키가 없어 장소 검색으로 열어요' }}</small>
    </div>
    <div v-for="k in KEYS" :key="k.id" class="li col" :data-testid="`map-key-${k.id}`">
      <div class="main">
        <b>{{ k.label }}</b>
        <small>{{ k.hint }}</small>
      </div>
      <div class="kr">
        <small class="state" :class="info?.[k.id]?.saved ? 'ok' : 'off'" :data-testid="`map-key-${k.id}-state`">{{ info?.[k.id]?.saved ? `저장됨 · ${when(info[k.id].savedAt)}` : '없음' }}</small>
        <button v-if="info?.[k.id]?.saved" type="button" class="pill-btn sm danger" :disabled="busy" :data-testid="`map-key-${k.id}-remove`" @click="remove(k)">지우기</button>
      </div>
      <input v-model="vals[k.id]" class="in" type="password" :placeholder="info?.[k.id]?.saved ? `${k.label} (바꿀 때만)` : k.label" autocomplete="new-password" spellcheck="false" :aria-label="k.label" :data-testid="`map-key-${k.id}-input`" />
      <div v-if="k.id === 'kakaoNative'" class="reg" data-testid="map-key-register">
        <small>카카오 디벨로퍼스의 그 앱에서 Android 플랫폼을 등록하고 아래 두 값을 넣어요.</small>
        <small>패키지 이름 <code data-no-i18n>{{ pkg }}</code></small>
        <small>키 해시 <code data-no-i18n data-testid="map-key-hash-release">{{ RELEASE_KEY_HASH }}</code></small>
        <small v-if="keyHash" class="dim2">이 앱의 키 해시 <code data-no-i18n data-testid="map-key-hash">{{ keyHash }}</code><template v-if="keyHash !== RELEASE_KEY_HASH"> · 개발용(디버그) 앱이라 정식 앱과 달라요 — 이 앱으로 시험하려면 이것도 등록해요</template></small>
        <small v-else class="dim2" data-testid="map-key-hash-note">개발용(디버그) 앱은 키 해시가 달라요 — 그 앱에서 이 화면을 열면 보여요.</small>
      </div>
    </div>
    <div class="li col">
      <p v-if="err" class="ferr" data-testid="map-keys-error">{{ err }}</p>
      <div class="btns"><button class="dark-btn" :disabled="busy || !canSave()" data-testid="map-keys-save">{{ saved || '저장' }}</button></div>
    </div>
  </form>
</template>

<style scoped>
.cap { color: var(--text-secondary); font-size: 14px; margin: 0 0 18px; }
.list { width: 100%; border-radius: 24px; padding: 4px 22px; margin-bottom: 14px; display: flex; flex-direction: column; box-sizing: border-box; }
.li { display: flex; align-items: center; gap: 14px; padding: 18px 0; border-bottom: 1px solid var(--hairline); min-width: 0; }
.li:last-child { border-bottom: 0; }
.li.col { flex-direction: column; align-items: stretch; gap: 10px; }
.li .main { flex: 1; display: flex; flex-direction: column; gap: 3px; min-width: 0; }
.li b { font-weight: 450; font-size: 16px; }
.li small { color: var(--text-secondary); font-size: 14px; line-height: 1.45; overflow-wrap: anywhere; }
.kr { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.state.ok { color: #1f8a4c; }
.state.off { color: #c25400; }
.reg { display: flex; flex-direction: column; gap: 4px; }
.dim2 { color: var(--text-tertiary) !important; font-size: 13px !important; }
.reg code { padding: 2px 6px; border-radius: 6px; background: var(--cell-bg); font-size: 12.5px; overflow-wrap: anywhere; user-select: all; }
.pill-btn.sm { height: 34px; padding: 0 14px; font-size: 14px; display: inline-flex; align-items: center; gap: 6px; }
.in { width: 100%; box-sizing: border-box; height: 46px; border-radius: 9999px; border: 0; outline: 0; padding: 0 18px; background: var(--cell-bg); font-size: 15px; color: var(--text-primary); min-width: 0; }
.in::placeholder { color: var(--text-tertiary); }
.btns { display: flex; justify-content: flex-end; gap: 8px; }
.btns .dark-btn { border-radius: 14px; }
.danger { color: var(--color-error); }
.ferr { margin: 0; color: var(--color-error); font-size: 14px; }
:root[data-theme="dark"] .dark-btn { background: #f5f5f7; color: #1d1d1f; }
</style>
