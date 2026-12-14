// 드라이브 동기화 — Google 동의 화면을 다녀온 뒤 누르던 동작을 이어서 한다 (change drive-sync-done-feedback, 2026-12-14 PO 휴대폰 사진: 「Google을
// 연결했어요」만 뜨고 띠는 켜기 전 「구글 드라이브와 동기화」 그대로 — 같은 단추를 되풀이해 누르게 됨).
// 「동기화 켜기」 · 「지금 동기화」 · 「새 폴더로 다시 시작」이 Google 연결이나 「Drive 에 올리기 허용」이 없어 동의 화면으로 떠날 때(DriveSyncBand.vue),
// 어느 프로젝트에서 무엇을 누르던 중이었는지를 이 탭의 sessionStorage 에 적어 둔다 — 돌아오는 주소에는 query 가 실리지 않는다(server
// lib/googleAccount.js backPath: 경로만). 돌아온 화면의 GoogleBack.vue 가 「돌아왔다」(google=connected 또는 google_error=<code>)를 적으면, 그 프로젝트의
// 산출물 상자(휴대폰 · 좁은 화면은 더미의 상자 — ArtifactStack.vue, 넓은 화면은 오른쪽 목록 — ArtifactList.vue)가 열리고, 띠가 한 번 꺼내 시트를
// 열고 그 동작을 다시 한다. 이 탭에서만 · 15분 안에만 · 한 번만. 무엇을 하는지는 여전히 서버가 정한다(다시 누르는 것과 같은 요청).
import { ref } from 'vue'

const KEY = 'pgl-drive-sync-resume'
export const FRESH_MS = 15 * 60_000
export const ACTS = ['on', 'now', 'restart']
const store = () => { try { return window.sessionStorage } catch { return null } }
const fresh = (r) => !!(r && ACTS.includes(r.act) && typeof r.thread === 'string' && r.thread && Date.now() - Number(r.at) < FRESH_MS)
function read() {
  try { const r = JSON.parse(store()?.getItem(KEY) || 'null'); return fresh(r) ? r : null } catch { return null }
}
function write(r) {
  try { if (r) store()?.setItem(KEY, JSON.stringify(r)); else store()?.removeItem(KEY) } catch { /* private mode: nothing kept, nothing resumed */ }
}

// a page that opens without Google's answer in its address (google=connected · google_error=<code>) while a press is still waiting to be
// back: that round trip was left (the browser's back button on Google's screen, a closed tab) — let go of it, so that a later Google
// connection made for something else does not pick it up. The same when the browser brings this page back from its cache.
const fromGoogle = () => { try { const u = new URLSearchParams(window.location.search); return u.has('google') || u.has('google_error') } catch { return false } }
function settle() {
  const r = read()
  if (r && !r.back && !fromGoogle()) { write(null); return null }
  return r
}

// {thread, act, archive?, code (what sent the person to Google), at, back?: 'connected' | 'error:<code>'}
export const resume = ref(settle())
try { window.addEventListener('pageshow', (e) => { if (e.persisted) resume.value = settle() }) } catch { /* not a browser */ }

// before going to Google's screen: what was pressed, in which project
export function remember(thread, act, { archive, code = '' } = {}) {
  if (!ACTS.includes(act) || !thread) return
  resume.value = { thread: String(thread), act, ...(typeof archive === 'boolean' ? { archive } : {}), code: String(code || ''), at: Date.now() }
  write(resume.value)
}
// GoogleBack.vue: back on a page from Google's screen (how: 'connected', or the error code it came back with)
export function cameBack(how = 'connected') {
  const r = read()
  if (!r || r.back) return
  resume.value = { ...r, back: String(how) }
  write(resume.value)
}
export function forget() { resume.value = null; write(null) }
// is there something to pick up in this project (back from Google, still fresh)?
export const waiting = (thread) => {
  const r = resume.value
  return !!(thread && r?.back && r.thread === String(thread) && fresh(r))
}
// the band takes it once: → the record, or null
export function take(thread) {
  if (!waiting(thread)) return null
  const r = resume.value
  forget()
  return r
}
